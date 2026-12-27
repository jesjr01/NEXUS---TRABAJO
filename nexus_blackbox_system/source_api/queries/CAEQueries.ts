/**
 * CAEQueries.ts
 *
 * CONSULTAS DE ALTO NIVEL POR CAPA 1 (CAE — Context Adaptation Engine)
 * Indexa el CAE (ContextAdaptationEngineV3.ts) como componente auditable.
 * El CAE NO tiene model_type — se detecta por nombre de archivo.
 *
 * [FASE 2 — 2026-10-13] Creación inicial.
 *   Motivo: la Source API original solo indexaba motores C2/C3 por model_type.
 *   El CAE (Capa 1) quedaba sin punto de consulta explícito.
 *
 * [FASE 2 — 2026-10-13] FILTRO DE VERSIONES LEGACY
 *   Evidencia: existen ContextAdaptationEngineV2.ts (legacy) y
 *   ContextAdaptationEngineV3.ts (activo, importado en TradingPipeline.ts).
 *   Solo V3 está activo en producción. V1 y V2 se excluyen del índice
 *   para que el auditor no confunda CAEs inactivos con el CAE real.
 *   NO se borra ningún archivo — solo se ignora en el índice.
 */

import {
  FileEntry,
  CAEStructure,
  FieldDefinition,
} from '../core/SourceCodeTypes';
import { FileIndexer }        from '../core/FileIndexer';
import { StructureExtractor } from '../core/StructureExtractor';

export class CAEQueries {
  // Map: caeName → FileEntry
  private static caeMap: Map<string, FileEntry> = new Map();
  private static mapBuilt: boolean              = false;

  /**
   * Construye el mapa caeName → FileEntry escaneando las rutas de contexto.
   * Detecta archivos que contienen 'ContextAdaptationEngine' en el nombre.
   * Llama al arrancar, después de FileIndexer.initialize().
   *
   * [FASE 2 — 2026-10-13] Filtro legacy: solo se indexa V3 (versión activa).
   * V1 y V2 quedan excluidos del índice (no se borran, solo se ignoran).
   */
  public static buildCAEMap(): void {
    this.caeMap.clear();

    // Patrón: archivos ContextAdaptationEngine*.ts
    const caeFiles = FileIndexer.findByPattern('**/ContextAdaptationEngine*.ts');

    for (const entry of caeFiles) {
      const caeName = entry.fileName.replace('.ts', '');

      // [FASE 2 — 2026-10-13] Excluir versiones legacy.
      // Solo V3 está activo en TradingPipeline.ts (import verificable).
      // V1 y V2 son código histórico sin uso en producción.
      if (caeName.includes('V1') || caeName.includes('V2')) {
        console.log(`ℹ️ [SOURCE API] CAE legacy ignorado: ${caeName} (no activo en producción)`);
        continue;
      }

      this.caeMap.set(caeName, entry);
    }

    this.mapBuilt = true;
    console.log(`🔍 [SOURCE API] CAEMap: ${this.caeMap.size} CAE activo(s) detectado(s).`);
  }

  /**
   * Retorna la estructura completa del CAE por su nombre.
   * Ej: getCAEByName('ContextAdaptationEngineV3')
   */
  public static getCAEByName(caeName: string): CAEStructure | null {
    if (!this.mapBuilt) this.buildCAEMap();

    const entry = this.caeMap.get(caeName);
    if (!entry) return null;

    const structure = StructureExtractor.extract(entry);
    if (!structure) return null;

    // La interface de salida del CAE es ContextAdaptationOutputV3
    const outputInterface = structure.interfaces.find(i =>
      i.name.includes('Output')   ||
      i.name.includes('Metadata') ||
      i.name.includes('Result')   ||
      i.name.includes('Context')
    ) ?? null;

    // Métodos principales del CAE (process, etc.)
    const allMethods = structure.classes.flatMap(c => c.methods);

    const allFields: FieldDefinition[] = structure.interfaces.flatMap(i => i.fields);

    return {
      caeName,
      absolutePath: entry.absolutePath,
      layer:        'C1',
      outputs:      outputInterface,
      classes:      structure.classes,
      methods:      allMethods,
      imports:      structure.imports,
      fields:       allFields,
    };
  }

  /**
   * Retorna el CAE principal del sistema (por convención V3).
   * Ej: getMainCAE() → ContextAdaptationEngineV3
   */
  public static getMainCAE(): CAEStructure | null {
    if (!this.mapBuilt) this.buildCAEMap();
    // Buscar por nombre V3 primero (versión activa)
    const v3Entry = Array.from(this.caeMap.keys()).find(k => k.includes('V3'));
    if (v3Entry) return this.getCAEByName(v3Entry);
    // Fallback: el primero disponible (no debería ocurrir tras el filtro)
    const firstKey = this.caeMap.keys().next().value;
    if (firstKey) return this.getCAEByName(firstKey);
    return null;
  }

  /**
   * Retorna todos los CAE detectados en el índice.
   */
  public static getAllCAEs(): CAEStructure[] {
    if (!this.mapBuilt) this.buildCAEMap();
    const results: CAEStructure[] = [];
    for (const caeName of this.caeMap.keys()) {
      const c = this.getCAEByName(caeName);
      if (c) results.push(c);
    }
    return results;
  }

  /**
   * Retorna la definición de un campo específico del CAE.
   * Ej: getFieldInfo('ContextAdaptationEngineV3', 'atr')
   */
  public static getFieldInfo(caeName: string, fieldName: string): FieldDefinition | null {
    const cae = this.getCAEByName(caeName);
    if (!cae) return null;
    return cae.fields.find(f => f.name === fieldName) ?? null;
  }

  /**
   * Verifica si el CAE emite un campo con ese nombre.
   */
  public static hasField(caeName: string, fieldName: string): boolean {
    return this.getFieldInfo(caeName, fieldName) !== null;
  }

  public static caeCount(): number {
    if (!this.mapBuilt) this.buildCAEMap();
    return this.caeMap.size;
  }
}