/**
 * FileReader.ts
 *
 * LECTURA FÍSICA DE ARCHIVOS .ts
 * Lee el contenido de un archivo del disco, calcula su hash SHA-256
 * y devuelve el contenido con sus líneas indexadas.
 * Sin caché — siempre lee del disco actual.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import * as fs   from 'fs';
import * as crypto from 'crypto';

export interface FileContent {
  absolutePath: string;
  content:      string;
  lines:        string[];
  hash:         string;
  sizeBytes:    number;
}

export class FileReader {
  /**
   * Lee el archivo y devuelve contenido completo con hash.
   * Retorna null si el archivo no existe o no puede leerse.
   */
  public static read(absolutePath: string): FileContent | null {
    try {
      const buffer  = fs.readFileSync(absolutePath);
      const content = buffer.toString('utf-8');
      const hash    = crypto.createHash('sha256').update(buffer).digest('hex');
      const lines   = content.split('\n');
      return {
        absolutePath,
        content,
        lines,
        hash,
        sizeBytes: buffer.length,
      };
    } catch {
      return null;
    }
  }

  /**
   * Calcula solo el hash sin leer el contenido completo.
   * Más rápido para verificación de integridad.
   */
  public static computeHash(absolutePath: string): string | null {
    try {
      const buffer = fs.readFileSync(absolutePath);
      return crypto.createHash('sha256').update(buffer).digest('hex');
    } catch {
      return null;
    }
  }

  /**
   * Busca todas las líneas del archivo que coincidan con el patrón.
   * Retorna array de { line (1-indexed), text }.
   */
  public static grep(
    absolutePath: string,
    pattern: RegExp
  ): Array<{ line: number; text: string }> {
    const fc = this.read(absolutePath);
    if (!fc) return [];

    const results: Array<{ line: number; text: string }> = [];
    fc.lines.forEach((text, idx) => {
      if (pattern.test(text)) {
        results.push({ line: idx + 1, text: text.trim() });
      }
    });
    return results;
  }
}
