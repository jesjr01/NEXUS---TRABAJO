/**
 * PathQueries.ts
 *
 * CONSULTAS POR RUTA Y PATRÓN
 * Permite buscar archivos por ruta, nombre o patrón glob.
 * Permite grep por regex dentro de un archivo o en todo el índice.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import { FileEntry }   from '../core/SourceCodeTypes';
import { FileIndexer } from '../core/FileIndexer';
import { FileReader }  from '../core/FileReader';

export class PathQueries {
  /**
   * Busca archivos cuya ruta relativa coincida con un patrón glob simplificado.
   * Soporta ** y *.
   * Ej: findByPattern('** /models/basicos/*.ts')
   */
  public static findByPattern(pattern: string): FileEntry[] {
    return FileIndexer.findByPattern(pattern);
  }

  /**
   * Busca un archivo por nombre exacto de archivo.
   * Ej: findByName('ZScoreEngineV1.ts')
   */
  public static findByName(fileName: string): FileEntry | null {
    return FileIndexer.findByFileName(fileName);
  }

  /**
   * Retorna la entrada del índice para una ruta absoluta exacta.
   */
  public static findByAbsolutePath(absolutePath: string): FileEntry | null {
    return FileIndexer.getByPath(absolutePath);
  }

  /**
   * Busca líneas que coincidan con el patrón en un archivo específico.
   * Retorna array de { line (1-indexed), text }.
   */
  public static grep(
    absolutePath: string,
    pattern:      RegExp
  ): Array<{ line: number; text: string }> {
    return FileReader.grep(absolutePath, pattern);
  }

  /**
   * Busca el patrón en TODOS los archivos indexados.
   * Retorna array de { file (relativePath), line, text }.
   */
  public static grepAll(
    pattern: RegExp
  ): Array<{ file: string; line: number; text: string }> {
    const results: Array<{ file: string; line: number; text: string }> = [];
    for (const entry of FileIndexer.getAll()) {
      const matches = FileReader.grep(entry.absolutePath, pattern);
      matches.forEach(m => results.push({
        file: entry.relativePath,
        line: m.line,
        text: m.text,
      }));
    }
    return results;
  }
}
