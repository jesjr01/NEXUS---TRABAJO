/**
 * ClusterQueries.ts
 *
 * CONSULTAS DE ALTO NIVEL POR CLÚSTER (C4)
 * Indexa los 22 clústeres de Capa 4 por su nombre de archivo (no tienen model_type).
 * Detecta el nivel (MAYOR / MENOR / OPERACION) por la carpeta donde viven.
 *
 * [FASE 2 — 2026-10-13] Creación inicial.
 *   Motivo: la Source API original solo indexaba motores C2/C3 por model_type.
 *   Los clústeres C4 y orquestadores C5 quedaban invisibles para el auditor.
 */

import {
  FileEntry,
  ClusterStructure,
  FieldDefinition,
} from '../core/SourceCodeTypes';
import { FileIndexer }        from '../core/FileIndexer';
import { StructureExtractor } from '../core/StructureExtractor';

export class ClusterQueries {
  // Map: clusterName → FileEntry
  private static clusterMap: Map<string, FileEntry> = new Map();
  private static mapBuilt: boolean                  = false;

  /**
   * Construye el mapa clusterName → FileEntry escaneando las rutas de clústeres.
   * Detecta archivos que terminan en 'Cluster.ts' dentro de modelos advanced.
   * Llama al arrancar, después de FileIndexer.initialize().
   */
  public static buildClusterMap(): void {
    this.clusterMap.clear();

    // Patrón: todos los archivos *Cluster.ts en /models/advanced/
    const clusterFiles = FileIndexer.findByPattern('**/models/advanced/**/*Cluster.ts');

    for (const entry of clusterFiles) {
      // El nombre del clúster es el nombre del archivo sin la extensión .ts
      const clusterName = entry.fileName.replace('.ts', '');

      // Verificar que NO sea el router ni el organizer
      if (clusterName.includes('Router') || clusterName.includes('Organizer')) continue;

      this.clusterMap.set(clusterName, entry);
    }

    this.mapBuilt = true;
    console.log(`🔍 [SOURCE API] ClusterMap: ${this.clusterMap.size} clústeres detectados.`);
  }

  /**
   * Detecta el nivel del clúster por la carpeta donde vive.
   * ENSAMBLE_MAYOR       → 'C4_MAYOR'
   * ENSAMBLE_MENOR       → 'C4_MENOR'
   * ENSAMBLE_OPERACION   → 'C4_OPERACION'
   */
  private static detectLayer(entry: FileEntry): ClusterStructure['layer'] {
    const relPath = entry.relativePath.replace(/\\/g, '/');
    if (relPath.includes('ENSAMBLE_MAYOR'))     return 'C4_MAYOR';
    if (relPath.includes('ENSAMBLE_MENOR'))     return 'C4_MENOR';
    if (relPath.includes('ENSAMBLE_OPERACION')) return 'C4_OPERACION';
    return 'C4_OPERACION'; // fallback razonable
  }

  /**
   * Retorna la estructura completa de un clúster por su nombre.
   * Ej: getClusterByName('ExecutionVolatilityCluster')
   */
  public static getClusterByName(clusterName: string): ClusterStructure | null {
    if (!this.mapBuilt) this.buildClusterMap();

    const entry = this.clusterMap.get(clusterName);
    if (!entry) return null;

    const structure = StructureExtractor.extract(entry);
    if (!structure) return null;

    // La interface de salida es la que contiene 'Output', 'Metadata' o 'Result'
    const outputInterface = structure.interfaces.find(i =>
      i.name.includes('Output')   ||
      i.name.includes('Metadata') ||
      i.name.includes('Result')
    ) ?? null;

    const allFields: FieldDefinition[] = structure.interfaces.flatMap(i => i.fields);

    return {
      clusterName,
      absolutePath: entry.absolutePath,
      layer:        this.detectLayer(entry),
      outputs:      outputInterface,
      classes:      structure.classes,
      imports:      structure.imports,
      fields:       allFields,
    };
  }

  /**
   * Retorna todos los clústeres detectados en el índice.
   */
  public static getAllClusters(): ClusterStructure[] {
    if (!this.mapBuilt) this.buildClusterMap();
    const results: ClusterStructure[] = [];
    for (const clusterName of this.clusterMap.keys()) {
      const c = this.getClusterByName(clusterName);
      if (c) results.push(c);
    }
    return results;
  }

  /**
   * Retorna la definición de un campo específico de un clúster.
   * Ej: getFieldInfo('ExecutionVolatilityCluster', 'explosion_probability')
   */
  public static getFieldInfo(clusterName: string, fieldName: string): FieldDefinition | null {
    const cluster = this.getClusterByName(clusterName);
    if (!cluster) return null;
    return cluster.fields.find(f => f.name === fieldName) ?? null;
  }

  /**
   * Verifica si un clúster emite un campo con ese nombre.
   */
  public static hasField(clusterName: string, fieldName: string): boolean {
    return this.getFieldInfo(clusterName, fieldName) !== null;
  }

  public static clusterCount(): number {
    if (!this.mapBuilt) this.buildClusterMap();
    return this.clusterMap.size;
  }
}