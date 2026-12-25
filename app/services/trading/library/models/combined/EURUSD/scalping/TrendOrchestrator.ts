// ============================================================================
// TREND ORCHESTRATOR — IMPLEMENTACIÓN BLINDADA (FAIL-CLOSED ESTRICTO)
// CAPA 5: Árbitro de Alineación Top-Down
// ============================================================================

// ============================================================================
// TIPOS E INTERFACES REALES
// ============================================================================

export type TrendDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';

export type TacticalMacroRelation =
  | 'M15_ALINEADO_H1'
  | 'M15_CONTRA_H1'
  | 'M15_SIN_DIRECCION'
  | 'M15_SIN_REFERENCIA_H1';

export type OperationalTacticalRelation =
  | 'M5_ALINEADO_M15'
  | 'M5_CONTRA_M15'
  | 'M5_SIN_DIRECCION'
  | 'M5_SIN_REFERENCIA_M15';

export type OperationalMacroRelation =
  | 'M5_ALINEADO_H1'
  | 'M5_CONTRA_H1'
  | 'M5_SIN_DIRECCION'
  | 'M5_SIN_REFERENCIA_H1';

export interface MacroTrendMetadata {
  macro_trend_direction: TrendDirection;
  macro_lateral_subtype:
    | 'RANGO_OPERABLE' | 'CAOTICO' | 'COMPRESION_PRE_RUPTURA'
    | 'SALIENDO_DE_RANGO' | 'NO_APLICA' | 'INDETERMINADO';
  macro_trend_strength_class: 'BAJA' | 'MEDIA' | 'ALTA';
  macro_exhaustion_level: 'NINGUNO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';
  macro_exhaustion_via: 'MOMENTUM' | 'ESTRUCTURA' | 'AMBOS' | 'NINGUNO';
}

export interface LabeledPivot {
  price: number;
  candle_index: number;
  label: 'HH' | 'HL' | 'LH' | 'LL' | 'INITIAL';
}

// Contrato Real M15 (Idéntico a M5 en estructura, extraído de TacticalTrendCluster.ts)
export interface TacticalTrendMetadata {
  cluster_id: 'trend_cluster_m15';
  timeframe: 'M15';
  snapshot_id: string;
  current_price: number;
  current_atr: number;
  candles_analyzed: number;
  trend_direction: TrendDirection;
  trend_phase: 'INICIO' | 'CONTINUACION' | 'AGOTAMIENTO';
  trend_age_candles: number;
  force_score: number;
  force_classification: 'FUERTE' | 'MODERADA' | 'DEBIL';
  exhaustion_detected: boolean;
  exhaustion_score: number;
  geometry_history: {
    floors: LabeledPivot[];
    ceilings: LabeledPivot[];
    last_protected_floor: number | null;
    last_protected_ceiling: number | null;
  };
  data_quality: {
    providers: { pure_geometry: true };
    warnings: string[];
  };
}

// Contrato Real M5 (Idéntico a M15)
export interface OperationalTrendMetadata {
  cluster_id: 'trend_cluster_m5';
  timeframe: 'M5';
  snapshot_id: string;
  current_price: number;
  current_atr: number;
  candles_analyzed: number;
  trend_direction: TrendDirection;
  trend_phase: 'INICIO' | 'CONTINUACION' | 'AGOTAMIENTO';
  trend_age_candles: number;
  force_score: number;
  force_classification: 'FUERTE' | 'MODERADA' | 'DEBIL';
  exhaustion_detected: boolean;
  exhaustion_score: number;
  geometry_history: {
    floors: LabeledPivot[];
    ceilings: LabeledPivot[];
    last_protected_floor: number | null;
    last_protected_ceiling: number | null;
  };
  data_quality: {
    providers: { pure_geometry: true };
    warnings: string[];
  };
}

export interface TrendOrchestratorOutput {
  snapshotId: string;
  symbol: string;
  macro_h1: MacroTrendMetadata;
  tactical_m15: TacticalTrendMetadata;
  operational_m5: OperationalTrendMetadata;
  alignment: {
    tactical_vs_macro: TacticalMacroRelation;
    operational_vs_tactical: OperationalTacticalRelation;
    operational_vs_macro: OperationalMacroRelation;
  };
}

// ============================================================================
// HELPERS DE VALIDACIÓN ESTRICTA (FAIL-CLOSED)
// ============================================================================

const VALID_DIRECTIONS = new Set<string>(['ALCISTA', 'BAJISTA', 'LATERAL']);
const VALID_MACRO_LATERAL = new Set<string>(['RANGO_OPERABLE', 'CAOTICO', 'COMPRESION_PRE_RUPTURA', 'SALIENDO_DE_RANGO', 'NO_APLICA', 'INDETERMINADO']);
const VALID_STRENGTH_CLASS = new Set<string>(['BAJA', 'MEDIA', 'ALTA']);
const VALID_MACRO_EXHAUSTION = new Set<string>(['NINGUNO', 'BAJO', 'MEDIO', 'ALTO', 'CRITICO']);
const VALID_MACRO_VIA = new Set<string>(['MOMENTUM', 'ESTRUCTURA', 'AMBOS', 'NINGUNO']);
const VALID_M5_PHASE = new Set<string>(['INICIO', 'CONTINUACION', 'AGOTAMIENTO']);
const VALID_M5_FORCE = new Set<string>(['FUERTE', 'MODERADA', 'DEBIL']);
const VALID_PIVOT_LABELS = new Set<string>(['HH', 'HL', 'LH', 'LL', 'INITIAL']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isNonNegativeInteger(v: unknown): v is number {
  return isValidNumber(v) && Number.isInteger(v) && v >= 0;
}

function isPositiveInteger(v: unknown): v is number {
  return isValidNumber(v) && Number.isInteger(v) && v > 0;
}

function isPositiveNumber(v: unknown): v is number {
  return isValidNumber(v) && v > 0;
}

// ============================================================================
// VALIDADORES POR CLÚSTER
// ============================================================================

function validateMacroTrend(m: unknown): m is MacroTrendMetadata {
  if (!isRecord(m)) return false;
  return (
    isValidString(m.macro_trend_direction) && VALID_DIRECTIONS.has(m.macro_trend_direction) &&
    isValidString(m.macro_lateral_subtype) && VALID_MACRO_LATERAL.has(m.macro_lateral_subtype) &&
    isValidString(m.macro_trend_strength_class) && VALID_STRENGTH_CLASS.has(m.macro_trend_strength_class) &&
    isValidString(m.macro_exhaustion_level) && VALID_MACRO_EXHAUSTION.has(m.macro_exhaustion_level) &&
    isValidString(m.macro_exhaustion_via) && VALID_MACRO_VIA.has(m.macro_exhaustion_via)
  );
}

function validatePivot(p: unknown): p is LabeledPivot {
  if (!isRecord(p)) return false;
  return (
    isPositiveNumber(p.price) &&
    isNonNegativeInteger(p.candle_index) &&
    isValidString(p.label) && VALID_PIVOT_LABELS.has(p.label)
  );
}

function validateTrendGeometry(geometry: unknown): boolean {
  if (!isRecord(geometry)) return false;
  return (
    Array.isArray(geometry.floors) && geometry.floors.every(validatePivot) &&
    Array.isArray(geometry.ceilings) && geometry.ceilings.every(validatePivot) &&
    (geometry.last_protected_floor === null || isPositiveNumber(geometry.last_protected_floor)) &&
    (geometry.last_protected_ceiling === null || isPositiveNumber(geometry.last_protected_ceiling))
  );
}

function validateTrendDataQuality(quality: unknown): boolean {
  if (!isRecord(quality) || !isRecord(quality.providers)) return false;
  return (
    quality.providers.pure_geometry === true &&
    Array.isArray(quality.warnings) && quality.warnings.every((w: unknown) => typeof w === 'string')
  );
}

// Validador M15 (Contrato REAL)
function validateTacticalTrend(t: unknown): t is TacticalTrendMetadata {
  if (!isRecord(t)) return false;
  if (t.cluster_id !== 'trend_cluster_m15' || t.timeframe !== 'M15') return false;

  return (
    isValidString(t.snapshot_id) &&
    isPositiveNumber(t.current_price) && isPositiveNumber(t.current_atr) && isPositiveInteger(t.candles_analyzed) &&
    isValidString(t.trend_direction) && VALID_DIRECTIONS.has(t.trend_direction) &&
    isValidString(t.trend_phase) && VALID_M5_PHASE.has(t.trend_phase) &&
    isNonNegativeInteger(t.trend_age_candles) &&
    isValidNumber(t.force_score) &&
    isValidString(t.force_classification) && VALID_M5_FORCE.has(t.force_classification) &&
    typeof t.exhaustion_detected === 'boolean' &&
    isValidNumber(t.exhaustion_score) &&
    validateTrendGeometry(t.geometry_history) &&
    validateTrendDataQuality(t.data_quality)
  );
}

// Validador M5 (Contrato REAL)
function validateOperationalTrend(o: unknown): o is OperationalTrendMetadata {
  if (!isRecord(o)) return false;
  if (o.cluster_id !== 'trend_cluster_m5' || o.timeframe !== 'M5') return false;

  return (
    isValidString(o.snapshot_id) &&
    isPositiveNumber(o.current_price) && isPositiveNumber(o.current_atr) && isPositiveInteger(o.candles_analyzed) &&
    isValidString(o.trend_direction) && VALID_DIRECTIONS.has(o.trend_direction) &&
    isValidString(o.trend_phase) && VALID_M5_PHASE.has(o.trend_phase) &&
    isNonNegativeInteger(o.trend_age_candles) &&
    isValidNumber(o.force_score) &&
    isValidString(o.force_classification) && VALID_M5_FORCE.has(o.force_classification) &&
    typeof o.exhaustion_detected === 'boolean' &&
    isValidNumber(o.exhaustion_score) &&
    validateTrendGeometry(o.geometry_history) &&
    validateTrendDataQuality(o.data_quality)
  );
}

// ============================================================================
// CLASE ORQUESTADORA
// ============================================================================

export class TrendOrchestrator {
  public static orchestrate(
    clusterResults: unknown,
    expectedSnapshotId?: string
  ): TrendOrchestratorOutput | null {
    
    // FASE 1: Validación de entrada base
    if (!isRecord(clusterResults) || (expectedSnapshotId !== undefined && !isValidString(expectedSnapshotId))) {
      console.warn('[TrendOrchestrator] Abortado: Bundle o SnapshotId esperado inválido.');
      return null;
    }

    // FASE 2: Extracción
    const macro = clusterResults.macro_trend;
    const tactical = clusterResults.tactical_trend;
    const operational = clusterResults.operational_trend;

    // FASE 3: Validación estricta de cada clúster
    if (!validateMacroTrend(macro)) {
      console.warn('[TrendOrchestrator] Abortado: Metadata de MacroTrend H1 inválida.');
      return null;
    }
    if (!validateTacticalTrend(tactical)) {
      console.warn('[TrendOrchestrator] Abortado: Metadata de TacticalTrend M15 inválida.');
      return null;
    }
    if (!validateOperationalTrend(operational)) {
      console.warn('[TrendOrchestrator] Abortado: Metadata de OperationalTrend M5 inválida.');
      return null;
    }

    // FASE 4: Integridad del Snapshot (solo si el caller lo provee explícitamente)
    if (expectedSnapshotId !== undefined && operational.snapshot_id !== expectedSnapshotId) {
      console.warn(`[TrendOrchestrator] Abortado: Snapshot M5 (${operational.snapshot_id}) != Esperado (${expectedSnapshotId}).`);
      return null;
    }

    // FASE 5: Cálculo de Alineación (Matriz Top-Down)
    const dirH1 = macro.macro_trend_direction;
    const dirM15 = tactical.trend_direction;
    const dirM5 = operational.trend_direction;

    // M15 vs H1
    let tactical_vs_macro: TacticalMacroRelation;
    if (dirM15 === 'LATERAL') tactical_vs_macro = 'M15_SIN_DIRECCION';
    else if (dirH1 === 'LATERAL') tactical_vs_macro = 'M15_SIN_REFERENCIA_H1';
    else if (dirM15 === dirH1) tactical_vs_macro = 'M15_ALINEADO_H1';
    else tactical_vs_macro = 'M15_CONTRA_H1';

    // M5 vs M15
    let operational_vs_tactical: OperationalTacticalRelation;
    if (dirM5 === 'LATERAL') operational_vs_tactical = 'M5_SIN_DIRECCION';
    else if (dirM15 === 'LATERAL') operational_vs_tactical = 'M5_SIN_REFERENCIA_M15';
    else if (dirM5 === dirM15) operational_vs_tactical = 'M5_ALINEADO_M15';
    else operational_vs_tactical = 'M5_CONTRA_M15';

    // M5 vs H1 (Regla de Oro)
    let operational_vs_macro: OperationalMacroRelation;
    if (dirM5 === 'LATERAL') operational_vs_macro = 'M5_SIN_DIRECCION';
    else if (dirH1 === 'LATERAL') operational_vs_macro = 'M5_SIN_REFERENCIA_H1';
    else if (dirM5 === dirH1) operational_vs_macro = 'M5_ALINEADO_H1';
    else operational_vs_macro = 'M5_CONTRA_H1';

    // FASE 6: Construcción del Payload
    return {
      snapshotId: operational.snapshot_id,
      symbol: 'EURUSD',

      macro_h1: {
        macro_trend_direction: dirH1,
        macro_lateral_subtype: macro.macro_lateral_subtype,
        macro_trend_strength_class: macro.macro_trend_strength_class,
        macro_exhaustion_level: macro.macro_exhaustion_level,
        macro_exhaustion_via: macro.macro_exhaustion_via,
      },

      tactical_m15: {
        cluster_id: 'trend_cluster_m15',
        timeframe: 'M15',
        snapshot_id: tactical.snapshot_id,
        current_price: tactical.current_price,
        current_atr: tactical.current_atr,
        candles_analyzed: tactical.candles_analyzed,
        trend_direction: dirM15,
        trend_phase: tactical.trend_phase,
        trend_age_candles: tactical.trend_age_candles,
        force_score: tactical.force_score,
        force_classification: tactical.force_classification,
        exhaustion_detected: tactical.exhaustion_detected,
        exhaustion_score: tactical.exhaustion_score,
        geometry_history: tactical.geometry_history,
        data_quality: tactical.data_quality,
      },

      operational_m5: {
        cluster_id: 'trend_cluster_m5',
        timeframe: 'M5',
        snapshot_id: operational.snapshot_id,
        current_price: operational.current_price,
        current_atr: operational.current_atr,
        candles_analyzed: operational.candles_analyzed,
        trend_direction: dirM5,
        trend_phase: operational.trend_phase,
        trend_age_candles: operational.trend_age_candles,
        force_score: operational.force_score,
        force_classification: operational.force_classification,
        exhaustion_detected: operational.exhaustion_detected,
        exhaustion_score: operational.exhaustion_score,
        geometry_history: operational.geometry_history,
        data_quality: operational.data_quality,
      },

      alignment: {
        tactical_vs_macro,
        operational_vs_tactical,
        operational_vs_macro,
      },
    };
  }
}