import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { nexusPath } from '@/app/lib/nexus-paths';

export class AuditLogger {
  private static queue: string[] = [];
  private static readonly MAX_QUEUE_SIZE = 1000;
  private static isWriting = false;
  private static readonly LOG_DIR = nexusPath('auditoria_historica');
  private static readonly CURRENT_LOG_FILE = path.join(AuditLogger.LOG_DIR, 'telemetry_audit.ndjson');

  public static enqueue(data: any): void {
    if (this.queue.length >= this.MAX_QUEUE_SIZE) {
      this.queue.shift(); // Evitar desbordamiento de RAM
    }
    
    // Convertir a NDJSON (una línea)
    this.queue.push(JSON.stringify({ timestamp: Date.now(), ...data }) + '\n');
    
    // Iniciar escritura asíncrona si no está escribiendo
    if (!this.isWriting) {
      this.flushQueue();
    }
  }

  private static async flushQueue(): Promise<void> {
    if (this.queue.length === 0) {
      this.isWriting = false;
      return;
    }

    this.isWriting = true;
    
    // Asegurar que el directorio exista
    if (!fs.existsSync(this.LOG_DIR)) {
      fs.mkdirSync(this.LOG_DIR, { recursive: true });
    }

    // Tomar el lote actual
    const batch = this.queue.splice(0, this.queue.length);
    const content = batch.join('');

    try {
      // Append-Only File (NDJSON)
      await fs.promises.appendFile(this.CURRENT_LOG_FILE, content, 'utf8');
      
      // Chequear rotación
      await this.rotateIfNecessary();
    } catch (e) {
      console.error('[AuditLogger] Fallo al escribir NDJSON:', e);
    } finally {
      // Continuar si quedaron elementos encolados durante la escritura
      setImmediate(() => this.flushQueue());
    }
  }

  private static async rotateIfNecessary(): Promise<void> {
    try {
      if (!fs.existsSync(this.CURRENT_LOG_FILE)) return;
      
      const stats = await fs.promises.stat(this.CURRENT_LOG_FILE);
      const MAX_SIZE_MB = 100; // 100MB por archivo antes de comprimir
      
      if (stats.size > MAX_SIZE_MB * 1024 * 1024) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const rotatedName = `telemetry_audit_${timestamp}.ndjson`;
        const rotatedPath = path.join(this.LOG_DIR, rotatedName);
        
        // Renombrar actual
        await fs.promises.rename(this.CURRENT_LOG_FILE, rotatedPath);
        
        // Comprimir en GZIP
        const gzip = zlib.createGzip();
        const input = fs.createReadStream(rotatedPath);
        const output = fs.createWriteStream(`${rotatedPath}.gz`);
        
        input.pipe(gzip).pipe(output).on('finish', () => {
          // Eliminar el archivo NDJSON original rotado (dejando solo el .gz)
          fs.unlink(rotatedPath, () => {});
        });
      }
      
      // TTL Limpieza de 7 días
      await this.cleanupOldLogs();
    } catch (e) {
      console.error('[AuditLogger] Fallo en rotación:', e);
    }
  }

  private static async cleanupOldLogs(): Promise<void> {
    try {
      const files = await fs.promises.readdir(this.LOG_DIR);
      const now = Date.now();
      const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días
      
      for (const file of files) {
        if (!file.startsWith('telemetry_audit')) continue;
        const filePath = path.join(this.LOG_DIR, file);
        const stats = await fs.promises.stat(filePath);
        if (now - stats.mtimeMs > TTL_MS) {
          await fs.promises.unlink(filePath);
        }
      }
    } catch (e) {
      // Silencio
    }
  }
}
