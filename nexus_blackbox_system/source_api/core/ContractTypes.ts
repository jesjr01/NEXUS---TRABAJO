/**
 * ContractTypes.ts
 *
 * TIPOS E INTERFACES DEL SISTEMA DE CONTRATOS DECLARADOS
 * Definiciones para los 4 archivos JSON (cae, motors, clusters, orchestrators).
 *
 * [FASE 3 — 2026-10-13] Creación inicial. Sistema híbrido (contratos + runtime).
 *
 * DISEÑO:
 *   - FieldContract: describe UN campo (semántica, rango, fórmula).
 *   - ComponentContract: describe UN componente completo (motor, cae, clúster, orquestador).
 *   - ContractRegistry: mapa en memoria con los 59 componentes indexados.
 *
 * Reglas:
 *   - Todos los campos de FieldContract son OPCIONALES excepto `type`.
 *     Motivo: cada contrato JSON declara diferentes campos según el componente.
 *   - El campo `raw` preserva el objeto JSON original completo para auditoría forense.
 */

// ── CAPAS SOPORTADAS ─────────────────────────────────────────────────────────
export type ContractLayer = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

// ── TIPO DE COMPONENTE ───────────────────────────────────────────────────────
export type ComponentKind = 'motor' | 'cae' | 'cluster' | 'orchestrator';

// ── CAMPO INDIVIDUAL DEL CONTRATO ────────────────────────────────────────────
export interface FieldContract {
  /** Tipo declarado: 'number' | 'string' | 'boolean' | 'object' | 'array<number>' | 'array<string>' | etc. */
  type: string;

  /** TRUE si el campo puede ser negativo por diseño (Z-Scores, tanh, deltas). */
  signed?: boolean;

  /** TRUE si el campo debe ser estrictamente positivo (ATR, spread, variance). */
  positiveOnly?: boolean;

  /** TRUE si el campo puede ser null. */
  nullable?: boolean;

  /** Rango [min, max]. max puede ser null para "sin techo". */
  range?: [number, number | null];

  /** Valores posibles si es enum (string o number). */
  enumValues?: Array<string | number | boolean | null>;

  /** Fórmula declarada del cálculo. */
  formula?: string;

  /** Descripción semántica. */
  semantic?: string;

  /** TRUE si el campo existe solo para telemetría (no funcional). */
  telemetryOnly?: boolean;

  /** TRUE si el campo NO es consumido por nadie (cable al vacío). */
  notConsumed?: boolean;

  /** Lista de consumidores (si está documentado). */
  consumedBy?: any[];

  /** TRUE si es un campo array (no escalar). */
  isArrayField?: boolean;

  /** TRUE si está marcado como no-estándar (fuera de convención). */
  nonStandard?: boolean;

  /** TRUE si está marcado como uncertain (el propio contrato duda). */
  uncertain?: boolean;

  /** TRUE si el campo tiene un fallback hardcodeado ambiguo. */
  ambiguousFallback?: boolean;

  /** Nota forense libre. */
  forensicNote?: string;

  /** Campos adicionales desconocidos: preservados por flexibilidad. */
  [key: string]: any;
}

// ── COMPONENTE COMPLETO ──────────────────────────────────────────────────────
export interface ComponentContract {
  /** ID único del componente (modelType, clusterId, caeId, orchestratorId). */
  id: string;

  /** Tipo de componente. */
  kind: ComponentKind;

  /** Nombre del archivo fuente .ts. */
  sourceFile: string;

  /** Capa donde vive (C1, C2, C3, C4, C5). */
  layer: string;

  /** Versión declarada (opcional). */
  version?: string;

  /** Ensamble (solo clústeres): ENSAMBLE_MAYOR | ENSAMBLE_MENOR | ENSAMBLE_OPERACION. */
  assemblage?: string;

  /** Timeframes (solo clústeres). */
  timeframes?: string[];

  /** Mercado (solo EURUSD en este sistema). */
  market?: string;

  /** Campos raíz (nivel ModelPrediction: direction, confidence, value). */
  fieldsRoot?: Record<string, FieldContract>;

  /** Campos de metadata (nivel prediction.metadata). */
  fieldsMetadata?: Record<string, FieldContract>;

  /** Campos de adjusted_params (solo CAE). */
  fieldsAdjustedParams?: Record<string, FieldContract>;

  /** Dependencias declaradas (motores requeridos, etc.). */
  dependencies?: any;

  /** Reparaciones históricas documentadas. */
  repairs?: any[];

  /** Notas, caveats, alertas, deuda técnica. */
  notes?: any;

  /** Objeto JSON original COMPLETO. Nunca se modifica. */
  raw: any;
}

// ── REGISTRO UNIFICADO ───────────────────────────────────────────────────────
export interface ContractRegistry {
  /** 30 motores C2+C3 (id = model_type). */
  motors: Map<string, ComponentContract>;

  /** 22 clústeres C4 (id = cluster_id). */
  clusters: Map<string, ComponentContract>;

  /** 6 orquestadores C5 (id = orchestrator_id). */
  orchestrators: Map<string, ComponentContract>;

  /** 1 CAE C1 (id = cae_id). */
  caes: Map<string, ComponentContract>;

  /** Metadata de carga. */
  loadSummary: {
    loadedAt: string;
    motorsCount: number;
    clustersCount: number;
    orchestratorsCount: number;
    caesCount: number;
    totalComponents: number;
  };
}

// ── SEMÁNTICA DE CAMPO (LOOKUP RESULT) ───────────────────────────────────────
export interface FieldSemantics {
  exists: boolean;
  signed: boolean;
  positiveOnly: boolean;
  nullable: boolean;
  range?: [number, number | null];
  enumValues?: Array<string | number | boolean | null>;
  formula?: string;
  semantic?: string;
  telemetryOnly: boolean;
  notConsumed: boolean;
  contract: FieldContract | null;
}