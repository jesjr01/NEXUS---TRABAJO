/**
 * OrchestratorQueries.ts
 *
 * CONSULTAS DE ALTO NIVEL POR ORQUESTADOR (C5)
 * Indexa los 6 orquestadores de Capa 5 por su nombre de archivo.
 * Los orquestadores NO tienen model_type — se detectan por patrón de ruta.
 *
 * [FASE 2 — 2026-10-13] Creación inicial.
 *   Motivo: la Source API original solo indexaba motores C2/C3 por model_type.
 *   Los orquestadores C5 quedaban invisibles para el auditor.
 *
 * ORQUESTADORES ESPERADOS (6):
 *   - ExecutionOrchestrator
 *   - LiquidityOrchestrator
 *   - RiskOrchestrator
 *   - StructureOrchestrator
 *   - TrendOrchestrator
 *   - DirectionOrchestrator
 */

import {
  FileEntry,
  OrchestratorStructure,
  FieldDefinition,
} from '../core/SourceCodeTypes';
import { FileIndexer }        from '../core/FileIndexer';
import { StructureExtractor } from '../core/StructureExtractor';

export class OrchestratorQueries {
  // Map: orchestratorName → FileEntry
  private static orchestratorMap: Map<string, FileEntry> = new Map();
  private static mapBuilt: boolean                       = false;

  /**
   * Construye el mapa orchestratorName → FileEntry escaneando las rutas de orquestadores.
   * Detecta archivos que terminan en 'Orchestrator.ts' dentro de modelos combined.
   * Llama al arrancar, después de FileIndexer.initialize().
   */
  public static buildOrchestratorMap(): void {
    this.orchestratorMap.clear();

    // Patrón: todos los archivos *Orchestrator.ts en /models/combined/
    const orchestratorFiles = FileIndexer.findByPattern('**/models/combined/**/*Orchestrator.ts');

    for (const entry of orchestratorFiles) {
      // El nombre del orquestador es el nombre del archivo sin la extensión .ts
      const orchestratorName = entry.fileName.replace('.ts', '');

      // Verificar que NO sea el router ni el organizer
      if (orchestratorName.includes('Router') || orchestratorName.includes('Organizer')) continue;

      this.orchestratorMap.set(orchestratorName, entry);
    }

    this.mapBuilt = true;
    console.log(`🔍 [SOURCE API] OrchestratorMap: ${this.orchestratorMap.size} orquestadores detectados.`);
  }

  /**
   * Detecta el estilo del orquestador por la carpeta donde vive.
   * /scalping/   → 'C5_SCALPING'
   * /intraday/   → 'C5_INTRADAY'
   * /swing/      → 'C5_SWING'
   * /position/   → 'C5_POSITION'
   */
  private static detectLayer(entry: FileEntry): OrchestratorStructure['layer'] {
    const relPath = entry.relativePath.replace(/\\/g, '/');
    if (relPath.includes('/scalping/'))  return 'C5_SCALPING';
    if (relPath.includes('/intraday/'))  return 'C5_INTRADAY';
    if (relPath.includes('/swing/'))     return 'C5_SWING';
    if (relPath.includes('/position/'))  return 'C5_POSITION';
    return 'C5_SCALPING'; // fallback razonable
  }

  /**
   * Retorna la estructura completa de un orquestador por su nombre.
   * Ej: getOrchestratorByName('StructureOrchestrator')
   */
  public static getOrchestratorByName(orchestratorName: string): OrchestratorStructure | null {
    if (!this.mapBuilt) this.buildOrchestratorMap();

    const entry = this.orchestratorMap.get(orchestratorName);
    if (!entry) return null;

    const structure = StructureExtractor.extract(entry);
    if (!structure) return null;

    // La interface de salida es la que contiene 'Output', 'Metadata' o 'Result'
    const outputInterface = structure.interfaces.find(i =>
      i.name.includes('Output')   ||
      i.name.includes('Metadata') ||
      i.name.includes('Result')
    ) ?? null;

    // Los métodos principales de un orquestador son analyze() o execute()
    const allMethods = structure.classes.flatMap(c => c.methods);

    const allFields: FieldDefinition[] = structure.interfaces.flatMap(i => i.fields);

    return {
      orchestratorName,
      absolutePath: entry.absolutePath,
      layer:        this.detectLayer(entry),
      outputs:      outputInterface,
      classes:      structure.classes,
      methods:      allMethods,
      imports:      structure.imports,
      fields:       allFields,
    };
  }

  /**
   * Retorna todos los orquestadores detectados en el índice.
   */
  public static getAllOrchestrators(): OrchestratorStructure[] {
    if (!this.mapBuilt) this.buildOrchestratorMap();
    const results: OrchestratorStructure[] = [];
    for (const orchestratorName of this.orchestratorMap.keys()) {
      const o = this.getOrchestratorByName(orchestratorName);
      if (o) results.push(o);
    }
    return results;
  }

  /**
   * Retorna la definición de un campo específico de un orquestador.
   * Ej: getFieldInfo('StructureOrchestrator', 'structural_score')
   */
  public static getFieldInfo(orchestratorName: string, fieldName: string): FieldDefinition | null {
    const orchestrator = this.getOrchestratorByName(orchestratorName);
    if (!orchestrator) return null;
    return orchestrator.fields.find(f => f.name === fieldName) ?? null;
  }

  /**
   * Verifica si un orquestador emite un campo con ese nombre.
   */
  public static hasField(orchestratorName: string, fieldName: string): boolean {
    return this.getFieldInfo(orchestratorName, fieldName) !== null;
  }

  public static orchestratorCount(): number {
    if (!this.mapBuilt) this.buildOrchestratorMap();
    return this.orchestratorMap.size;
  }
}