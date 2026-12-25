import fs from 'fs';
import path from 'path';
import { getNexusDataDir } from '@/app/lib/nexus-paths';

// ==============================================================================
// 💻 NEXUS LOCAL STORE SERVICE (SISTEMA CERRADO DE PC)
// ==============================================================================
// Esta clase convierte el disco duro de la PC en la base de datos principal.
// Crea carpetas automáticamente, guarda configuraciones y protege las señales vivas.
// Es inmune a caídas de internet y reinicios.
// ==============================================================================

export class LocalStoreService {
  private static readonly DATA_DIR = getNexusDataDir();
  private static readonly DIRS = {
    RISK: path.join(LocalStoreService.DATA_DIR, 'gestion_riesgo'),
    CONFIG: path.join(LocalStoreService.DATA_DIR, 'configuracion'),
    DASHBOARD: path.join(LocalStoreService.DATA_DIR, 'dashboard_activos'),
    AUDIT: path.join(LocalStoreService.DATA_DIR, 'auditoria_historica'),
    MARKET: path.join(LocalStoreService.DATA_DIR, 'mercado_velas'),
    REPAIRS: path.join(LocalStoreService.DATA_DIR, 'registro_reparaciones')
  };

  /**
   * Asegura que toda la estructura de carpetas exista en el disco duro.
   * Se ejecuta automáticamente al iniciar Node.js.
   */
  public static initialize(): void {
    if (!fs.existsSync(this.DATA_DIR)) {
      fs.mkdirSync(this.DATA_DIR, { recursive: true });
      console.log(`[LOCAL STORE] Bóveda principal creada en: ${this.DATA_DIR}`);
    }

    Object.entries(this.DIRS).forEach(([key, dirPath]) => {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`[LOCAL STORE] Carpeta autónoma lista: ${key}`);
      }
    });
  }

  /**
   * Guarda información en formato JSON en cualquier carpeta designada.
   */
  public static saveJSON(folder: keyof typeof this.DIRS, filename: string, data: any): void {
    try {
      const filePath = path.join(this.DIRS[folder], `${filename}.json`);
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[LOCAL STORE ERROR] No se pudo guardar ${filename} en ${folder}:`, error);
    }
  }

  /**
   * Lee información en formato JSON desde el disco duro.
   */
  public static loadJSON(folder: keyof typeof this.DIRS, filename: string): any | null {
    const filePath = path.join(this.DIRS[folder], `${filename}.json`);
    try {
      if (fs.existsSync(filePath)) {
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        const trimmed = fileContent.trim();
        return trimmed.length > 0 ? JSON.parse(trimmed) : null;
      }
      return null;
    } catch (error) {
      console.warn(`[LOCAL STORE AUTO-CLEANUP] Archivo corrupto detectado en ${folder} (${filename}). Borrando para reiniciar ciclo...`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return null;
    }
  }

  /**
   * Borra un archivo específico (Ej: cuando una señal se cierra).
   */
  public static deleteFile(folder: keyof typeof this.DIRS, filename: string): void {
    try {
      const filePath = path.join(this.DIRS[folder], `${filename}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      console.error(`[LOCAL STORE ERROR] No se pudo borrar ${filename} en ${folder}:`, error);
    }
  }

  /**
   * Registra oficialmente cualquier reparación o cambio en la arquitectura del sistema por parte de la IA.
   * Útil como memoria a largo plazo para futuras reparaciones.
   */
  public static logRepair(title: string, details: string): void {
    const timestamp = Date.now();
    const dateStr = new Date(timestamp).toISOString().replace(/[:.]/g, '-');
    const logData = {
      timestamp,
      date: new Date(timestamp).toLocaleString(),
      title,
      details,
      systemStatus: 'STABLE'
    };
    this.saveJSON('REPAIRS', `REPAIR_${dateStr}`, logData);
    console.log(`[LOCAL STORE] Bitácora de reparación guardada: ${title}`);
  }


  /**
   * Lee todos los archivos de una carpeta (Ej: recuperar todas las señales vivas al reiniciar)
   */
  public static loadAllFromFolder(folder: keyof typeof this.DIRS): any[] {
    try {
      const dirPath = this.DIRS[folder];
      const files = fs.readdirSync(dirPath).filter(file => file.endsWith('.json'));
      const results: any[] = [];
      
      files.forEach(file => {
        const filePath = path.join(dirPath, file);
        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const trimmed = content.trim();
          if (trimmed.length > 0) {
            results.push(JSON.parse(trimmed));
          }
        } catch (parseError) {
          console.warn(`[LOCAL STORE AUTO-CLEANUP] Archivo corrupto detectado en carpeta ${folder} (${file}). Borrando para reiniciar ciclo...`);
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }
      });
      
      return results;
    } catch (error) {
      console.error(`[LOCAL STORE ERROR] Fallo al acceder a la carpeta ${folder}:`, error);
      return [];
    }
  }
}

// Autoejecutable al importar: Node.js construirá su casa si no existe.
LocalStoreService.initialize();
