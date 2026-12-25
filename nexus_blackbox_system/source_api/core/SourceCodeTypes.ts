/**
 * SourceCodeTypes.ts
 *
 * TIPOS E INTERFACES DEL SISTEMA SOURCE CODE API
 * Define los contratos de datos que fluyen por toda la source_api.
 * Solo tipos. Sin lógica. Sin dependencias externas.
 *
 * [FASE 1 — 2026-10-13] Creación inicial. Sistema aislado sin conexión a audit_global.
 *
 * [FASE 2 — 2026-10-13] EXTENSIÓN — Tipos para C1, C4 y C5
 *   Motivo: la Source API original solo indexaba motores C2/C3 por model_type.
 *   Los clústeres C4, orquestadores C5 y el CAE C1 quedaban invisibles.
 *   Se añaden 3 tipos nuevos:
 *     - ClusterStructure       (para los 22 clústeres de C4)
 *     - OrchestratorStructure  (para los 6 orquestadores de C5)
 *     - CAEStructure           (para el CAE de C1)
 *   Los tipos existentes (FileEntry, FieldDefinition, InterfaceDefinition,
 *   MethodDefinition, ClassDefinition, ImportDefinition, FileStructure,
 *   MotorStructure) se mantienen SIN CAMBIOS.
 */

// ── ENTRADA: ARCHIVO EN DISCO ────────────────────────────────────────────────

export interface FileEntry {
  absolutePath:  string;
  relativePath:  string;
  fileName:      string;
  sizeBytes:     number;
  lastModified:  number;
  hash:          string; // SHA-256 del contenido binario
}

// ── CAMPO DE INTERFAZ EXTRAÍDO DEL AST ──────────────────────────────────────

export interface FieldDefinition {
  name:           string;
  type:           string;
  optional:       boolean;
  isSigned:       boolean; // Puede ser negativo (ej: Z-Score)
  isPositiveOnly: boolean; // Debe ser > 0 (ej: ATR, spread)
  isProbability:  boolean; // Debe estar en [0, 1]
  isZScore:       boolean; // Es un Z-Score transformado
  sourceLine:     number;
}

// ── INTERFACE EXTRAÍDA DEL AST ───────────────────────────────────────────────

export interface InterfaceDefinition {
  name:       string;
  fields:     FieldDefinition[];
  sourceLine: number;
  sourceFile: string;
}

// ── MÉTODO DE CLASE EXTRAÍDO DEL AST ────────────────────────────────────────

export interface MethodDefinition {
  name:        string;
  returnType:  string;
  parameters:  string[];
  sourceLine:  number;
}

// ── CLASE EXTRAÍDA DEL AST ───────────────────────────────────────────────────

export interface ClassDefinition {
  name:       string;
  methods:    MethodDefinition[];
  sourceLine: number;
  sourceFile: string;
}

// ── IMPORT EXTRAÍDO DEL AST ──────────────────────────────────────────────────

export interface ImportDefinition {
  moduleSpecifier: string;
  namedImports:    string[];
  sourceLine:      number;
}

// ── ESTRUCTURA COMPLETA DE UN ARCHIVO .ts ───────────────────────────────────

export interface FileStructure {
  entry:      FileEntry;
  interfaces: InterfaceDefinition[];
  classes:    ClassDefinition[];
  imports:    ImportDefinition[];
  modelType:  string | null; // Valor de model_type si existe en el archivo
}

// ── ESTRUCTURA DE ALTO NIVEL: MOTOR (C2 / C3) ───────────────────────────────

export interface MotorStructure {
  motorId:         string;
  absolutePath:    string;
  modelType:       string | null;
  outputInterface: InterfaceDefinition | null; // La interface *Output o *Metadata
  classes:         ClassDefinition[];
  interfaces:      InterfaceDefinition[];
  imports:         ImportDefinition[];
  fields:          FieldDefinition[]; // Todos los campos de todas las interfaces
}

// ═══════════════════════════════════════════════════════════════════════════
// [FASE 2 — 2026-10-13] NUEVOS TIPOS PARA C1, C4 Y C5
// ═══════════════════════════════════════════════════════════════════════════

// ── ESTRUCTURA DE ALTO NIVEL: CLÚSTER (C4) ──────────────────────────────────

/**
 * Clúster de Capa 4 (MAYOR / MENOR / OPERACION).
 * No tiene model_type — se identifica por el nombre del archivo.
 * Ejemplos: MacroTrendCluster, TacticalLiquidityCluster, ExecutionVolatilityCluster.
 */
export interface ClusterStructure {
  clusterName:  string;
  absolutePath: string;
  layer:        'C4_MAYOR' | 'C4_MENOR' | 'C4_OPERACION';
  outputs:      InterfaceDefinition | null;
  classes:      ClassDefinition[];
  imports:      ImportDefinition[];
  fields:       FieldDefinition[];
}

// ── ESTRUCTURA DE ALTO NIVEL: ORQUESTADOR (C5) ──────────────────────────────

/**
 * Orquestador de Capa 5 (SCALPING / INTRADAY / SWING / POSITION).
 * No tiene model_type — se identifica por el nombre del archivo.
 * Ejemplos: ExecutionOrchestrator, LiquidityOrchestrator, StructureOrchestrator.
 */
export interface OrchestratorStructure {
  orchestratorName: string;
  absolutePath:     string;
  layer:            'C5_SCALPING' | 'C5_INTRADAY' | 'C5_SWING' | 'C5_POSITION';
  outputs:          InterfaceDefinition | null;
  classes:          ClassDefinition[];
  methods:          MethodDefinition[];
  imports:          ImportDefinition[];
  fields:           FieldDefinition[];
}

// ── ESTRUCTURA DE ALTO NIVEL: CAE (C1) ──────────────────────────────────────

/**
 * CAE (Context Adaptation Engine) de Capa 1.
 * No tiene model_type — se identifica por el nombre del archivo.
 * Ejemplo: ContextAdaptationEngineV3.
 */
export interface CAEStructure {
  caeName:      string;
  absolutePath: string;
  layer:        'C1';
  outputs:      InterfaceDefinition | null;
  classes:      ClassDefinition[];
  methods:      MethodDefinition[];
  imports:      ImportDefinition[];
  fields:       FieldDefinition[];
}