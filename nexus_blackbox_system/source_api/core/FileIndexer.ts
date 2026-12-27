/**
 * FileIndexer.ts
 *
 * ESCÁNER DE FILESYSTEM — ÍNDICE DE ARCHIVOS .ts
 * Escanea las rutas configuradas al arrancar el sistema.
 * Construye un Map<absolutePath, FileEntry> con hash SHA-256 por archivo.
 * Se ejecuta UNA SOLA VEZ al arrancar. No en cada ciclo de auditoría.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import * as fs     from 'fs';
import * as path   from 'path';
import * as crypto from 'crypto';
import { FileEntry }       from './SourceCodeTypes';
import { SourceApiConfig } from '../config/SourceApiConfig';

export class FileIndexer {
  private static index:       Map<string, FileEntry> = new Map();
  private static initialized: boolean                = false;

  /**
   * Punto de entrada único. Escanea todas las rutas configuradas.
   * Llama solo al arrancar el servidor, nunca durante un ciclo de trading.
   */
  public static initialize(): void {
    this.index.clear();
    this.initialized = false;

    for (const scanPath of SourceApiConfig.scanPaths) {
      const absDir = path.join(SourceApiConfig.rootDir, scanPath);
      if (fs.existsSync(absDir)) {
        this.scanDir(absDir);
      }
    }

    this.initialized = true;
    console.log(`📚 [SOURCE API] FileIndexer: ${this.index.size} archivos .ts indexados.`);
  }

  /**
   * Escaneo recursivo de un directorio.
   * Excluye carpetas y archivos que coincidan con excludePatterns.
   */
  private static scanDir(dirPath: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      // Excluir por patrón
      if (SourceApiConfig.excludePatterns.some(p => fullPath.includes(p))) continue;

      if (entry.isDirectory()) {
        this.scanDir(fullPath);
        continue;
      }

      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(SourceApiConfig.fileExtension)) continue;
      if (entry.name.endsWith(SourceApiConfig.excludeExtension))  continue;

      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > SourceApiConfig.maxFileSizeBytes) continue;

        const buffer = fs.readFileSync(fullPath);
        const hash   = crypto.createHash('sha256').update(buffer).digest('hex');

        const fileEntry: FileEntry = {
          absolutePath: fullPath,
          relativePath: path.relative(SourceApiConfig.rootDir, fullPath),
          fileName:     entry.name,
          sizeBytes:    stat.size,
          lastModified: stat.mtimeMs,
          hash,
        };
        this.index.set(fullPath, fileEntry);
      } catch {
        // Archivo inaccesible — se ignora
      }
    }
  }

  // ── QUERIES DEL ÍNDICE ───────────────────────────────────────────────────────

  public static getAll(): FileEntry[] {
    return Array.from(this.index.values());
  }

  public static getByPath(absolutePath: string): FileEntry | null {
    return this.index.get(absolutePath) ?? null;
  }

  /**
   * Busca archivos cuya ruta relativa coincida con un patrón glob simplificado.
   * Soporta ** (cualquier segmento) y * (dentro de un segmento).
   */
  public static findByPattern(pattern: string): FileEntry[] {
    const regexStr = pattern
      .replace(/\*\*/g, '<<MULTI>>')
      .replace(/\*/g,   '[^/\\\\]*')
      .replace(/<<MULTI>>/g, '.*');
    const regex = new RegExp(regexStr);
    return Array.from(this.index.values()).filter(e =>
      regex.test(e.relativePath.replace(/\\/g, '/'))
    );
  }

  public static findByFileName(fileName: string): FileEntry | null {
    return Array.from(this.index.values()).find(e => e.fileName === fileName) ?? null;
  }

  public static isInitialized(): boolean {
    return this.initialized;
  }

  public static count(): number {
    return this.index.size;
  }
}
