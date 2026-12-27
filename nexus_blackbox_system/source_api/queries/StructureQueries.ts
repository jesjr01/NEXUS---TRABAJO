/**
 * StructureQueries.ts
 *
 * CONSULTAS ESTRUCTURALES SOBRE EL AST
 * Permite consultar interfaces, campos y consumidores de cualquier archivo .ts.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import {
  FileEntry,
  FileStructure,
  InterfaceDefinition,
  FieldDefinition,
} from '../core/SourceCodeTypes';
import { FileIndexer }        from '../core/FileIndexer';
import { StructureExtractor } from '../core/StructureExtractor';

export class StructureQueries {
  /**
   * Retorna la estructura AST completa de un archivo por ruta absoluta.
   */
  public static getStructure(absolutePath: string): FileStructure | null {
    const entry = FileIndexer.getByPath(absolutePath);
    if (!entry) return null;
    return StructureExtractor.extract(entry);
  }

  /**
   * Retorna una interface específica de un archivo por su nombre.
   * Ej: getInterface('/path/ZScoreEngineV1.ts', 'ZScoreOutput')
   */
  public static getInterface(
    absolutePath:  string,
    interfaceName: string
  ): InterfaceDefinition | null {
    const structure = this.getStructure(absolutePath);
    if (!structure) return null;
    return structure.interfaces.find(i => i.name === interfaceName) ?? null;
  }

  /**
   * Verifica si un archivo contiene un campo con ese nombre en alguna interface.
   */
  public static hasField(absolutePath: string, fieldName: string): boolean {
    const structure = this.getStructure(absolutePath);
    if (!structure) return false;
    return structure.interfaces.some(i => i.fields.some(f => f.name === fieldName));
  }

  /**
   * Retorna la definición de un campo buscando en todas las interfaces del archivo.
   * Retorna null si no se encuentra.
   */
  public static getFieldDefinition(
    absolutePath: string,
    fieldName:    string
  ): FieldDefinition | null {
    const structure = this.getStructure(absolutePath);
    if (!structure) return null;
    for (const iface of structure.interfaces) {
      const field = iface.fields.find(f => f.name === fieldName);
      if (field) return field;
    }
    return null;
  }

  /**
   * Encuentra todos los archivos que importan el módulo indicado.
   * Busca por nombre de archivo (sin extensión) en todos los imports indexados.
   * Ej: findImporters('ZScoreEngineV1') → archivos que lo consumen
   */
  public static findImporters(targetFileName: string): FileEntry[] {
    const baseName = targetFileName.replace('.ts', '');
    const results:  FileEntry[] = [];

    for (const entry of FileIndexer.getAll()) {
      const structure = StructureExtractor.extract(entry);
      if (!structure) continue;
      const imports = structure.imports.some(imp =>
        imp.moduleSpecifier.includes(baseName)
      );
      if (imports) results.push(entry);
    }
    return results;
  }
}
