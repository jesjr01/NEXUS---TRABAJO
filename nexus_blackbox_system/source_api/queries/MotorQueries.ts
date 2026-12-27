/**
 * MotorQueries.ts
 *
 * CONSULTAS DE ALTO NIVEL POR MOTOR
 * Permite consultar motores por su model_type ID.
 * Construye un Map<motorId, FileEntry> al inicializar, basado en el model_type
 * extraído por el StructureExtractor de cada archivo .ts.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import {
  FileEntry,
  MotorStructure,
  FieldDefinition,
} from '../core/SourceCodeTypes';
import { FileIndexer }        from '../core/FileIndexer';
import { StructureExtractor } from '../core/StructureExtractor';

export class MotorQueries {
  // Map: model_type → FileEntry
  private static motorMap: Map<string, FileEntry> = new Map();
  private static mapBuilt: boolean                = false;

  /**
   * Construye el mapa model_type → FileEntry escaneando todos los archivos indexados.
   * Llama al arrancar, después de FileIndexer.initialize().
   */
  public static buildMotorMap(): void {
    this.motorMap.clear();

    for (const entry of FileIndexer.getAll()) {
      const structure = StructureExtractor.extract(entry);
      if (structure?.modelType) {
        this.motorMap.set(structure.modelType, entry);
      }
    }

    this.mapBuilt = true;
    console.log(`🔍 [SOURCE API] MotorMap: ${this.motorMap.size} motores detectados por model_type.`);
  }

  /**
   * Retorna la estructura completa de un motor por su motorId (= model_type).
   * Ej: getMotorById('math_basic_zscore_v1')
   */
  public static getMotorById(motorId: string): MotorStructure | null {
    if (!this.mapBuilt) this.buildMotorMap();

    const entry = this.motorMap.get(motorId);
    if (!entry) return null;

    const structure = StructureExtractor.extract(entry);
    if (!structure) return null;

    // La interface de salida es la que incluye 'Output', 'Metadata' o 'Result' en su nombre
    const outputInterface = structure.interfaces.find(i =>
      i.name.includes('Output')   ||
      i.name.includes('Metadata') ||
      i.name.includes('Result')
    ) ?? null;

    const allFields: FieldDefinition[] = structure.interfaces.flatMap(i => i.fields);

    return {
      motorId,
      absolutePath:    entry.absolutePath,
      modelType:       structure.modelType,
      outputInterface,
      classes:         structure.classes,
      interfaces:      structure.interfaces,
      imports:         structure.imports,
      fields:          allFields,
    };
  }

  /**
   * Retorna todos los motores detectados en el índice.
   */
  public static getAllMotors(): MotorStructure[] {
    if (!this.mapBuilt) this.buildMotorMap();
    const results: MotorStructure[] = [];
    for (const motorId of this.motorMap.keys()) {
      const m = this.getMotorById(motorId);
      if (m) results.push(m);
    }
    return results;
  }

  /**
   * Retorna la definición de un campo específico de un motor.
   * Ej: getFieldInfo('math_basic_zscore_v1', 'z_atr')
   * → { name: 'z_atr', isSigned: true, isZScore: true, ... }
   */
  public static getFieldInfo(motorId: string, fieldName: string): FieldDefinition | null {
    const motor = this.getMotorById(motorId);
    if (!motor) return null;
    return motor.fields.find(f => f.name === fieldName) ?? null;
  }

  /**
   * Verifica si un motor emite un campo con ese nombre.
   * Ej: hasField('math_hmm_regime_v2', 'hmm_regime') → true
   */
  public static hasField(motorId: string, fieldName: string): boolean {
    return this.getFieldInfo(motorId, fieldName) !== null;
  }

  public static motorCount(): number {
    if (!this.mapBuilt) this.buildMotorMap();
    return this.motorMap.size;
  }
}
