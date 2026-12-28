/**
 * L01_DefensaLimite.ts — CAPA 6 — FAMILIA LATERAL — NEXUS EUR/USD (M5 dentro de canal H1 lateral)
 *
 * FASE A — EVENTO ORIGINAL
 *   Detecta la defensa del piso/techo H1 y aprueba BUY/SELL hacia el interior.
 *   La evaluación posterior de ruptura NO veta ni reescribe ENTRY_FOUND.
 *
 * ETAPA 2 — EVALUACIÓN DEL MISMO EVENTO
 *   buildGroupedWallGeometry() agrupa el primer obstáculo como zona completa,
 *   conservando confluencias y referencias M5/M15/H1.
 *   evaluateL01ExpansionBreakout() calcula dos rutas independientes:
 *     A) espacio neto hasta near_edge; no exige ruptura;
 *     B) expansión neta después de far_edge + buffer.
 *   Solo utiliza remaining_potential_pips si impulse_side coincide con L01.direction.
 *   projected_run_pips contiene el tramo ya consumido y NUNCA es potencial futuro.
 *
 * AUTORIDAD ÚNICA
 *   expansion_breakout_evaluation es la única autoridad de capacidad, razones y guía K2.
 *   wall_breakout_metadata se conserva como contrato heredado/compatibilidad y debe
 *   copiar la evaluación canónica; no puede contener reglas ni vetos independientes.
 *
 * FASE B — VERIFICACIÓN POSTERIOR
 *   - Solo cierres M5 posteriores a entry_snapshot_id (t+1 en adelante).
 *   - wall_geometry es obligatorio: near_edge, far_edge y break_buffer_pips.
 *   - Tocar near_edge significa PRUEBA_DE_ZONA, nunca objetivo ni ruptura.
 *   - La zona se supera con cierre más allá de far_edge + buffer.
 *   - La aceptación requiere cierres consecutivos más allá del buffer.
 *   - Retest: regreso al buffer sin reentrar en la zona; no equivale a fallo.
 *   - Fallo tras ruptura: cierre que reingresa en la zona ya superada.
 *   - Se permiten intentos posteriores y se conservan los contadores históricos.
 *   - CONTINUIDAD_POSTERIOR requiere aceptación previa y >5 pips netos posteriores,
 *     con costes completos disponibles.
 *
 * LÍMITES Y DATOS
 *   - remaining_potential_pips es una estimación cinemática, NO una probabilidad.
 *   - OrderFlow/tick-volume de broker es auxiliar; no confirma ruptura por sí solo.
 *   - Costes ausentes no equivalen a cero: el neto queda NO EVALUABLE.
 *   - Fuerza/rechazos/temporalidad del muro son contexto, no veto automático por H1.
 *   - Motores y clusters siguen puros; no se añade memoria dentro de ellos.
 *   - El responsable externo debe conservar touch_cycle_id, snapshot_id, muro y cierres
 *     posteriores para alimentar Fase B. Las funciones de esta neurona son síncronas.
 *   - Este archivo sigue autónomo: no implica integración automática en Capa 6.
 *
 * NOTAS DE MANTENIMIENTO PARA FUTURAS IA
 *   - No mezclar la defensa original con la predicción de ruptura.
 *   - NO_EVALUABLE/CAPACIDAD_INSUFICIENTE de ruptura no rechaza ENTRY_FOUND.
 *   - reached_target_wall_ahead es alias histórico de wall_zone_cleared: requiere
 *     superar far_edge + buffer; tocar near_edge no lo activa.
 *   - retest_observed no significa fallo; consultar retest_confirmed y latest_attempt_state.
 *   - Revisar DEFAULT_CONFIG, T01..T19 y L01_DefensaLimite_PLAN_MEJORAS_ETAPA2.md
 *     antes de cambiar fórmulas, umbrales o semántica de estados.
 */

import {
  deriveLateralWallSelectionDirective,
  resolveLateralSecondWallCandidate,
  type LateralBreakoutVerdict,
  type LateralPipelineWallSelection,
} from './LateralBreakoutEvaluator';

export type L01BreakoutVerdict = LateralBreakoutVerdict;
export type L01PipelineWallSelection = LateralPipelineWallSelection;

// ═══════════════════════════════════════════════════════════════════════════════
// CONTRATOS DE SALIDA — FASE A ORIGINAL + ETAPA 2 (ANEXO v4)
// ═══════════════════════════════════════════════════════════════════════════════

export type L01Verdict =
  | 'DEFENSA_PISO_CONFIRMADA'
  | 'DEFENSA_TECHO_CONFIRMADA'
  | 'EN_VIGILANCIA_LIMITE'
  | 'LIMITE_ROTO'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO_LIMITE';

export type L01WaitingFor =
  | 'LIMIT_REJECTION'
  | 'ZONE_RECLAIM_INWARD'
  | 'TRIGGER_CONFIRMATION'
  | 'MICRO_DIRECTION_INWARD'
  | 'MICROSTRUCTURE_CLEAN';

export type L01NotApplicableReason =
  | 'LATERAL_REGIME_NOT_ACTIVE'
  | 'CHANNEL_TOO_COMPRESSED'
  | 'AMBIGUOUS_CHANNEL_CENTER'
  | 'CHANNEL_BROKEN_OUTSIDE'
  | 'NOT_AT_CHANNEL_LIMIT'
  | 'CHASE_TOO_LATE'
  | 'NO_SPACE_FOR_SCALP'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'LIMIT_REJECTED_BREAKOUT'
  | 'EVENT_ALREADY_HANDLED'
  | 'MISSING_CRITICAL_METADATA';

export type L01WallContext = 'H1' | 'M15' | 'M5';

export type L01LimitingWallRole =
  | 'INTERNAL_M5'
  | 'INTERNAL_M15'
  | 'INTERNAL_H1'
  | 'MIDPOINT'
  | 'OPPOSITE_LIMIT';

export type L01RegimenEstado =
  | 'LATERALIDAD_PROTEGIDA'
  | 'TRANSICION_EN_DISPUTA'
  | 'REGIMEN_TENDENCIAL'
  | 'SIN_EPISODIO';

/**
 * Razones diagnósticas de la evaluación canónica.
 * Los literales STRONG_HTF_WALL_AHEAD, WALL_HAS_REJECTION_HISTORY y
 * LATERAL_OPPOSITE_BORDER_CAP se conservan por compatibilidad de tipos antiguos;
 * la evaluación canónica actual no los emite como vetos automáticos.
 */
export type L01BreakoutBlocker =
  | 'STRONG_HTF_WALL_AHEAD'
  | 'WALL_HAS_REJECTION_HISTORY'
  | 'M5_DIR_NOT_ALIGNED_FOR_BREAKOUT'
  | 'LOW_ENTRY_FORCE'
  | 'LOW_EFFICIENCY_RATIO'
  | 'LOW_CONTINUATION_CAPACITY'
  | 'IMPULSE_EXHAUSTION_DETECTED'
  | 'HIGH_FAKEOUT_OR_TRAP_RISK'
  | 'LATERAL_OPPOSITE_BORDER_CAP'
  | 'IMPULSE_DIRECTION_NOT_ALIGNED'
  | 'IMPULSE_DIRECTION_NOT_AVAILABLE'
  | 'EXECUTION_COSTS_INCOMPLETE'
  | 'REMAINING_POTENTIAL_UNAVAILABLE'
  | 'POST_WALL_EXPANSION_INSUFFICIENT'
  | 'POST_WALL_EXPANSION_BELOW_MINIMUM'
  | 'M5_DIRECTION_PERSISTENCE_UNAVAILABLE'
  | 'ENTRY_FORCE_UNAVAILABLE'
  | 'TRIGGER_EFFICIENCY_UNAVAILABLE'
  | 'CONTINUATION_CAPACITY_UNAVAILABLE'
  | 'NO_STRUCTURAL_WALL_AHEAD';

/**
 * @deprecated Compatibilidad solamente. Capacidad, bloqueadores y guía K2 se copian
 * de expansion_breakout_evaluation. No añadir aquí una segunda lógica de decisión.
 */
export interface L01WallBreakoutMetadata {
  /** L01 entra por rechazo en espacio libre interior, no apostando por ruptura de frontera. */
  requires_wall_break_for_entry: false;
  defended_wall: {
    side: 'FLOOR' | 'CEILING';
    wall_type: 'SUPPORT' | 'RESISTANCE';
    timeframe: 'H1';
    level_ref: string | null;
    zone_low: number;
    zone_high: number;
    invalidation_price: number;
    breakout_pressure_against: boolean;
  };
  wall_ahead: {
    exists: boolean;
    role: L01LimitingWallRole;
    timeframe: L01WallContext;
    wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
    level_ref: string | null;
    price: number;
    zone_low: number;
    zone_high: number;
    strength: number | null;
    touches: number | null;
    rejections: number | null;
    observed_rejection: boolean | null;
    status: string | null;
    distance_pips: number;
    distance_atr: number;
    near_edge: number;
    far_edge: number;
    zone_width_pips: number;
    dist_to_far_pips: number;
    confluent_timeframes: L01WallContext[];
    source_refs: string[];
  };
  breakout_capability_assessment: {
    evaluates_wall_ahead: boolean;
    has_breakout_capability: boolean;
    capability_verdict:
      | 'NO_POSEE_CAPACIDAD'
      | 'CAPACIDAD_CONDICIONAL'
      | 'CAPACIDAD_FAVORABLE'
      | 'NO_EVALUABLE'
      | 'NO_APLICA_ESPACIO_ABIERTO';
    capability_blockers: L01BreakoutBlocker[];
    k2_tp_guidance:
      | 'CAP_TP_BEFORE_WALL_AHEAD'
      | 'ALLOW_TEST_UP_TO_MIDPOINT'
      | 'BREAKOUT_EXTENSION_PLAUSIBLE';
    evidence_snapshot: {
      entry_force_score: number | null;
      trigger_efficiency_ratio: number | null;
      continuation_capacity: number | null;
      remaining_potential_pips: number | null;
      projected_run_pips: number | null;
      micro_force_score: number | null;
      micro_directional_score: number | null;
      micro_efficiency_ratio: number | null;
      m5_dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
      m5_dir_er: number | null;
      m5_dir_adx: number | null;
      h1_dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
      fakeout_probability: number;
      liquidity_trap_risk: number;
      atr_pips: number;
      impulse_side: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
      impulse_direction_validity: L01ImpulseDirectionValidity;
    };
  };
}

export type L01ImpulseDirectionValidity =
  | 'ALINEADO'
  | 'NO_EVALUABLE_IMPULSO_EN_TRANSICION'
  | 'NO_DIRECTIONAL_IMPULSE'
  | 'NO_EVALUABLE_DATO_AUSENTE';

export type L01BreakoutCapacityState =
  | 'NO_EVALUABLE'
  | 'CAPACIDAD_INSUFICIENTE'
  | 'CAPACIDAD_CONDICIONADA'
  | 'CAPACIDAD_FAVORABLE';

export type L01BreakoutMonitoringState =
  | 'NO_EVALUABLE_SIN_GEOMETRIA'
  | 'APROXIMACION'
  | 'PRUEBA_DE_ZONA'
  | 'INTENTO_DE_RUPTURA'
  | 'INTENTO_RECHAZADO'
  | 'ZONA_SUPERADA'
  | 'RETEST_PENDIENTE'
  | 'RETEST_CONFIRMADO'
  | 'RUPTURA_ACEPTADA'
  | 'RUPTURA_FALLIDA'
  | 'CONTINUIDAD_POSTERIOR';

export type L01BreakoutAttemptState =
  | 'SIN_INTENTO'
  | 'INTENTO_EN_ZONA'
  | 'ZONA_SUPERADA'
  | 'RETEST_PENDIENTE'
  | 'RETEST_CONFIRMADO'
  | 'ACEPTADA'
  | 'RECHAZADA_ANTES_DE_SUPERAR'
  | 'FALLIDA_DESPUES_DE_SUPERAR'
  | 'CONTINUIDAD_POSTERIOR';

export interface L01GroupedWallGeometry {
  wall_id: string;
  role: L01LimitingWallRole;
  wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  near_edge: number;
  far_edge: number;
  zone_width_pips: number;
  dist_to_near_pips: number;
  dist_to_far_pips: number;
  break_buffer_pips: number;
  required_break_distance_pips: number;
  confluent_timeframes: L01WallContext[];
  source_refs: string[];
  max_strength: number | null;
  total_rejections: number | null;
  observed_rejection: boolean | null;
}

export interface L01ExecutionCostsInput {
  spread_pips?: number | null;
  commission_round_trip_pips?: number | null;
  slippage_round_trip_pips?: number | null;
}

export interface L01ExpansionBreakoutEvaluation {
  touch_cycle_id: string;
  snapshot_id: string;
  /** Veredicto único e inequívoco de L01: ROMPE / NO_ROMPE / NOT_AVAILABLE. */
  breakout_verdict: L01BreakoutVerdict;
  /** Directiva exacta de selección de muro para Capa6Pipeline/K2 sin interpretación externa. */
  pipeline_wall_selection: L01PipelineWallSelection;
  second_wall_available: boolean;
  second_wall_ref: string | null;
  removed_wall_refs: string[];
  /** remaining_potential_pips es una magnitud cinemática de recorrido, NO una probabilidad calibrada. */
  is_calibrated_probability: false;
  impulse_direction_validity: L01ImpulseDirectionValidity;
  wall_geometry: L01GroupedWallGeometry;
  execution_costs: {
    status: 'COMPLETE' | 'NO_EVALUABLE_SIN_COSTOS';
    total_cost_pips: number | null;
    spread_pips: number | null;
    commission_round_trip_pips: number | null;
    slippage_round_trip_pips: number | null;
  };
  /** Ruta A — recorrido aprovechable antes del borde cercano (no exige ruptura). */
  pre_wall_opportunity: {
    gross_space_pips: number;
    net_space_pips: number | null;
    viable_without_breakout: boolean | null;
  };
  /** Ruta B — proyección cinemática usando SOLO remaining_potential_pips (nunca projected_run_pips). */
  projected_post_wall_expansion: {
    remaining_potential_pips_raw: number | null;
    remaining_potential_pips_aligned: number | null;
    gross_post_wall_pips: number | null;
    net_post_wall_pips: number | null;
    exceeds_5p_post_wall: boolean | null;
  };
  breakout_capability: L01BreakoutCapacityState;
  /** Motivos diagnósticos de la misma evaluación que produce breakout_capability. */
  capability_reasons: L01BreakoutBlocker[];
  k2_tp_guidance:
    | 'CAP_TP_BEFORE_WALL_AHEAD'
    | 'ALLOW_TEST_UP_TO_MIDPOINT'
    | 'BREAKOUT_EXTENSION_PLAUSIBLE';
  orderflow_quality_note: 'BROKER_TICK_VOLUME_AUXILIARY_ONLY';
  breakout_monitoring_state: L01BreakoutMonitoringState;
  continuation_assessment: {
    reached_near_edge: boolean;
    entered_zone: boolean;
    cleared_far_edge_with_buffer: boolean;
    acceptance_closes_beyond: number;
    retest_observed: boolean;
    max_post_wall_pips: number;
    failed_after_clear: boolean;
    rejected_without_clear: boolean;
    /** Intentos de ruptura iniciados en toda la secuencia recibida. */
    attempt_count: number;
    /** Intentos que entraron en la zona y retrocedieron antes de superarla. */
    rejected_attempt_count: number;
    /** Intentos que cruzaron far_edge+buffer y luego reingresaron en la zona. */
    failed_after_clear_count: number;
    /** Estado del último intento, aunque existan fallos anteriores en el historial. */
    latest_attempt_state: L01BreakoutAttemptState;
    /** Hubo retest y después el cierre volvió a salir más allá del buffer. */
    retest_confirmed: boolean;
    /** Número de cierres consecutivos actuales más allá de far_edge+buffer. */
    current_acceptance_streak: number;
  };
}

export interface L01Check {
  id: string;
  passed: boolean | null;
  value: unknown;
  threshold: unknown;
  source: string;
}

export interface NeuronaL01DefensaLimiteOutput {
  neuron_id: 'L01_defensa_limite';
  familia: 'LATERAL';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: L01Verdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'H1_LIMIT_DEFENSE_INWARD';
    why: string;
    reference_price: number;
    touch_cycle_id: string;
    channel_context: {
      episodio_id: string | null;
      estado_regimen: L01RegimenEstado;
      limit_side: 'FLOOR' | 'CEILING';
      limit_zone: [number, number];
      midpoint: number;
      pct_canal: number;
      dist_limit_pips: number;
      dist_midpoint_pips: number;
      next_internal_wall_ref: string | null;
      next_internal_wall_dist_pips: number | null;
    };
    rejection_evidence: {
      source:
        | 'EVENT_MEMORY_REJECTION'
        | 'ZONE_RECLAIM_INWARD'
        | 'EVENT_MEMORY_AND_ZONE_RECLAIM';
      event_memory_id: string | null;
      event_memory_bars_ago: number | null;
      candles_watched: number;
    };
    context: {
      h1_trend: string;
      h1_direction: string | null;
      m15_trend_relation: 'FAVOR' | 'CONTRA' | 'LATERAL';
      m5_dir_relation: 'FAVOR' | 'CONTRA' | 'NEUTRAL';
      m5_dir_er: number | null;
      micro_state: 'CLEAR' | 'FORMING' | 'NEUTRAL';
      trigger_fakeout_prob: number;
    };
    k2_references: {
      invalidation_price: number;
      target_reference_price: number;
      free_space_pips: number;
      free_inward_space_pips: number;
      limiting_wall_context: L01WallContext | null;
      limiting_wall_role: L01LimitingWallRole;
    };
    wall_breakout_metadata: L01WallBreakoutMetadata;
    expansion_breakout_evaluation: L01ExpansionBreakoutEvaluation;
  };
  waiting_for: L01WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: L01NotApplicableReason | null;
  checks: L01Check[];
  warnings: string[];
}

export interface L01PostEntryPhaseBInput {
  touch_cycle_id: string;
  direction: 'BUY' | 'SELL';
  reference_price: number;
  entry_snapshot_id: string;
  invalidation_price: number;
  /** Referencia de TP pre-muro para compatibilidad/K2. Nunca se usa para declarar ruptura. */
  target_reference_price: number;
  midpoint: number;
  /** Cierres M5 ESTRICTAMENTE posteriores a la vela de entrada (empiezan en t + 1). */
  subsequent_closes: number[];
  /** Estado actual del régimen lateral H1, si está disponible. */
  macro_regime_state?: L01RegimenEstado;
  /** Si Dirección M5 llegó a alinearse en velas posteriores. */
  m5_dir_aligned_later?: boolean;
  /**
   * Geometría agrupada OBLIGATORIA. BUY: near_edge <= far_edge.
   * SELL: near_edge >= far_edge. Ausencia/invalidez => NO_EVALUABLE_SIN_GEOMETRIA.
   */
  wall_geometry: Pick<L01GroupedWallGeometry, 'near_edge' | 'far_edge' | 'break_buffer_pips'>;
  /** Costo total de ejecución en pips (si está completo) para evaluar > 5p netos post-muro. */
  total_cost_pips?: number | null;
  /** Cierres consecutivos más allá de far_edge para aceptar ruptura sin exigir retest (defecto: 2). */
  acceptance_closes_required?: number;
  /** Umbral de expansión neta posterior al borde lejano (defecto: 5.0p). */
  post_wall_min_expansion_pips?: number;
  pip_size?: number;
}

export interface L01PostEntryPhaseBReport {
  touch_cycle_id: string;
  direction: 'BUY' | 'SELL';
  reference_price: number;
  entry_snapshot_id: string;
  bars_observed_after_entry: number;
  /** MFE/MAE derived from subsequent M5 closes only; no intrabar high/low. */
  measurement_basis: 'CLOSE_ONLY';
  mfe_6_pips: number | null;
  mae_6_pips: number | null;
  mfe_12_pips: number | null;
  mae_12_pips: number | null;
  /** true si al menos un intento cruzó far_edge + buffer; no implica aceptación vigente. */
  wall_zone_cleared: boolean;
  /** @deprecated Alias de wall_zone_cleared; tocar near_edge no lo activa. */
  reached_target_wall_ahead: boolean;
  reached_midpoint: boolean;
  m5_dir_aligned_later: boolean;
  local_rebound_invalidated: boolean;
  macro_channel_broken: boolean;
  /** Seguimiento v4 sobre zona completa del primer muro. */
  post_wall_cost_basis: 'NET_WITH_COSTS' | 'GROSS_NO_COSTS';
  breakout_monitoring_state: L01BreakoutMonitoringState;
  continuation_assessment: L01ExpansionBreakoutEvaluation['continuation_assessment'];
  resolution:
    | 'EN_CURSO'
    | 'MURO_SUPERADO'
    | 'RUPTURA_FALLIDA'
    | 'RECHAZO_INVALIDADO'
    | 'SALIDA_MACRO_CANAL'
    | 'NO_EVALUABLE_GEOMETRIA';
}

export interface L01DefensaLimiteInput {
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  direction_state: unknown;
  event_memory?: unknown;
  /** Contexto opcional de `NarradorGlobalLateralOutput` / futuro `MapaEspacialLateral`. */
  lateral_context?: unknown;
  /** Costos reales de ejecución en pips (nunca se asume 0 si faltan). */
  execution_costs?: L01ExecutionCostsInput;
  /** Indicador explícito si el caller conoce `candle_closed` de M5. */
  candle_closed?: boolean;
  pip_size?: number;
}

export interface L01DefensaLimiteConfig {
  minChannelWidthPips: number;
  limitBandPct: number;
  maxLimitDistancePips: number;
  zoneTouchMemoryBars: number;
  maxLimitWatchCandles: number;
  maxEventMemoryBarsAgo: number;
  limitMatchTolerancePips: number;
  rearmSeparationPips: number;
  maxChaseMidpointFraction: number;
  minInwardSpacePips: number;
  minTimingScore: number;
  maxFakeoutProbability: number;
  maxMicrostructureRisk: number;
  breakBufferAtr: number;
  wallMergeTolerancePips: number;
  postWallMinExpansionPips: number;
  acceptanceClosesRequired: number;
  fallbackZoneHalfWidthPips: number;
  insideWallTolerancePips: number;
  pipSize: number;
}

export const DEFAULT_CONFIG: Readonly<L01DefensaLimiteConfig> = Object.freeze({
  minChannelWidthPips: 12.0,
  limitBandPct: 20,
  maxLimitDistancePips: 18.0,
  zoneTouchMemoryBars: 3,
  maxLimitWatchCandles: 6,
  maxEventMemoryBarsAgo: 3,
  limitMatchTolerancePips: 5.0,
  rearmSeparationPips: 4.0,
  maxChaseMidpointFraction: 0.45,
  minInwardSpacePips: 5.0,
  minTimingScore: 0.45,
  maxFakeoutProbability: 0.35,
  maxMicrostructureRisk: 0.60,
  breakBufferAtr: 0.25,
  wallMergeTolerancePips: 0.5,
  postWallMinExpansionPips: 5.0,
  acceptanceClosesRequired: 2,
  fallbackZoneHalfWidthPips: 3.0,
  insideWallTolerancePips: 0.5,
  pipSize: 0.0001,
});

// ═══════════════════════════════════════════════════════════════════════════════
// MEMORIA DE CICLO EN RAM DEL MÓDULO (CON RESET EXPLÍCITO)
// ═══════════════════════════════════════════════════════════════════════════════

interface L01TouchWatchState {
  touchCycleId: string;
  episodioId: string | null;
  limitSide: 'FLOOR' | 'CEILING';
  firstTouchSnapshotId: string;
  lastSnapshotId: string;
  candlesWatched: number;
  lastZoneTouchCandle: number | null;
  touchedZoneAtLeastOnce: boolean;
  extremeTestClose: number;
  lastClose: number | null;
  lastOutput: NeuronaL01DefensaLimiteOutput | null;
}

interface L01ClosedCycle {
  touchCycleId: string;
  limitSide: 'FLOOR' | 'CEILING';
  episodioId: string | null;
  linkedEventMemoryId: string | null;
  awaitingRearmSeparation: boolean;
}

interface L01ModuleState {
  watch: L01TouchWatchState | null;
  closed: L01ClosedCycle | null;
  lastGlobalSnapshotId: string | null;
  lastGlobalClose: number | null;
  lastGlobalOutput: NeuronaL01DefensaLimiteOutput | null;
}

const moduleState: L01ModuleState = {
  watch: null,
  closed: null,
  lastGlobalSnapshotId: null,
  lastGlobalClose: null,
  lastGlobalOutput: null,
};

export function resetL01DefensaLimiteMemory(): void {
  moduleState.watch = null;
  moduleState.closed = null;
  moduleState.lastGlobalSnapshotId = null;
  moduleState.lastGlobalClose = null;
  moduleState.lastGlobalOutput = null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// UTILIDADES SEGURAS
// ═══════════════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : null;
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asBool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
}

function roundPips(v: number): number {
  return Number(v.toFixed(2));
}

function makeOutput(params: {
  status: NeuronaL01DefensaLimiteOutput['status'];
  verdict: L01Verdict;
  entry?: NeuronaL01DefensaLimiteOutput['entry'];
  waitingFor?: L01WaitingFor[];
  seekingDirection?: 'BUY' | 'SELL' | null;
  reason?: L01NotApplicableReason | null;
  checks: L01Check[];
  warnings?: string[];
}): NeuronaL01DefensaLimiteOutput {
  return {
    neuron_id: 'L01_defensa_limite',
    familia: 'LATERAL',
    status: params.status,
    verdict: params.verdict,
    entry: params.entry ?? null,
    waiting_for: params.waitingFor ?? [],
    seeking_direction: params.seekingDirection ?? null,
    not_applicable_reason: params.reason ?? null,
    checks: params.checks,
    warnings: params.warnings ?? [],
  };
}

interface ResolvedChannel {
  episodioId: string | null;
  estadoRegimen: L01RegimenEstado;
  techoPrecio: number;
  techoZona: [number, number];
  techoLevelRef: string | null;
  pisoPrecio: number;
  pisoZona: [number, number];
  pisoLevelRef: string | null;
  midpoint: number;
  anchoPips: number;
  muroInternoSuperior: ObstacleCandidate | null;
  muroInternoInferior: ObstacleCandidate | null;
}

interface ObstacleCandidate {
  role: L01LimitingWallRole;
  timeframe: L01WallContext;
  wallType: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  levelRef: string | null;
  price: number;
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  touches: number | null;
  rejections: number | null;
  observedRejection: boolean | null;
  status: string | null;
  edge: number;
  distPips: number;
}

function zonesOverlap(a: [number, number], b: [number, number]): boolean {
  return Math.max(a[0], b[0]) <= Math.min(a[1], b[1]);
}

function resolveZoneFromLevels(
  targetPrice: number,
  levelRef: string | null,
  levels: unknown,
  halfFallbackPrice: number,
): { zona: [number, number]; resolvedRef: string | null } {
  const arr = Array.isArray(levels) ? levels : [];
  let matched: Rec | null = null;
  if (levelRef) {
    for (const item of arr) {
      const r = asRec(item);
      if (r && asStr(r.level_ref) === levelRef) {
        matched = r;
        break;
      }
    }
  }
  if (!matched) {
    let bestDist = Number.POSITIVE_INFINITY;
    for (const item of arr) {
      const r = asRec(item);
      const p = r ? asNum(r.price) : null;
      if (r && p !== null) {
        const d = Math.abs(p - targetPrice);
        if (d < bestDist && d <= halfFallbackPrice * 4) {
          bestDist = d;
          matched = r;
        }
      }
    }
  }
  if (matched) {
    const zl = asNum(matched.zone_low);
    const zh = asNum(matched.zone_high);
    if (zl !== null && zh !== null) {
      return {
        zona: [Math.min(zl, zh), Math.max(zl, zh)],
        resolvedRef: asStr(matched.level_ref) ?? levelRef,
      };
    }
  }
  return {
    zona: [targetPrice - halfFallbackPrice, targetPrice + halfFallbackPrice],
    resolvedRef: levelRef,
  };
}

function parseRegimen(raw: unknown): L01RegimenEstado {
  const s = asStr(raw);
  if (
    s === 'LATERALIDAD_PROTEGIDA' ||
    s === 'TRANSICION_EN_DISPUTA' ||
    s === 'REGIMEN_TENDENCIAL' ||
    s === 'SIN_EPISODIO'
  ) {
    return s;
  }
  return 'SIN_EPISODIO';
}

function parseZonaTuple(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const a = asNum(v[0]);
  const b = asNum(v[1]);
  if (a === null || b === null) return null;
  return [Math.min(a, b), Math.max(a, b)];
}

function resolveChannel(
  lateralCtx: Rec | null,
  macroStruct: Rec | null,
  cfg: L01DefensaLimiteConfig,
  pip: number,
): ResolvedChannel | null {
  const halfFallback = cfg.fallbackZoneHalfWidthPips * pip;

  // Prioridad 1: `lateral_context` (NarradorGlobalLateralOutput / futuro MapaEspacialLateral)
  if (lateralCtx) {
    const canal = asRec(lateralCtx.canal_h1) ?? asRec(lateralCtx.canal);
    const tp = canal ? asNum(canal.techo_precio) : null;
    const pp = canal ? asNum(canal.piso_precio) : null;
    const tz = canal ? parseZonaTuple(canal.techo_zona) : null;
    const pz = canal ? parseZonaTuple(canal.piso_zona) : null;
    if (canal && tp !== null && pp !== null && tz && pz && tp > pp) {
      const mid = asNum(canal.midpoint) ?? (tp + pp) / 2;
      const ancho = asNum(canal.ancho_pips) ?? (tp - pp) / pip;
      const estadoReg = parseRegimen(lateralCtx.estado_regimen);
      const parseAuxWall = (rawWall: unknown, wallType: 'SUPPORT' | 'RESISTANCE'): ObstacleCandidate | null => {
        const w = asRec(rawWall);
        const wp = w ? asNum(w.price) : null;
        const wz = w ? parseZonaTuple(w.zona) : null;
        if (!w || wp === null || !wz) return null;
        return {
          role: 'INTERNAL_H1',
          timeframe: 'H1',
          wallType,
          levelRef: asStr(w.level_ref),
          price: wp,
          zoneLow: wz[0],
          zoneHigh: wz[1],
          strength: asNum(w.strength),
          touches: asNum(w.touches),
          rejections: asNum(w.rejections),
          observedRejection: asBool(w.observed_rejection),
          status: asStr(w.estado) ?? asStr(w.status),
          edge: wallType === 'RESISTANCE' ? wz[0] : wz[1],
          distPips: 0,
        };
      };
      return {
        episodioId: asStr(lateralCtx.episodio_id),
        estadoRegimen: estadoReg,
        techoPrecio: tp,
        techoZona: tz,
        techoLevelRef: asStr(canal.techo_level_ref),
        pisoPrecio: pp,
        pisoZona: pz,
        pisoLevelRef: asStr(canal.piso_level_ref),
        midpoint: mid,
        anchoPips: roundPips(ancho),
        muroInternoSuperior: parseAuxWall(lateralCtx.muro_interno_superior ?? canal.muro_interno_superior, 'RESISTANCE'),
        muroInternoInferior: parseAuxWall(lateralCtx.muro_interno_inferior ?? canal.muro_interno_inferior, 'SUPPORT'),
      };
    }
  }

  // Prioridad 2: Respaldo explícito desde `structure_state.macro.macro_range_zones[0]`
  const ranges = macroStruct && Array.isArray(macroStruct.macro_range_zones) ? macroStruct.macro_range_zones : [];
  if (ranges.length === 0) return null;
  const r0 = asRec(ranges[0]);
  if (!r0) return null;
  const upper = asNum(r0.upper_bound);
  const lower = asNum(r0.lower_bound);
  if (upper === null || lower === null || upper <= lower) return null;

  const techo = resolveZoneFromLevels(upper, asStr(r0.upper_level_ref), macroStruct?.macro_resistance_levels, halfFallback);
  const piso = resolveZoneFromLevels(lower, asStr(r0.lower_level_ref), macroStruct?.macro_support_levels, halfFallback);
  const mid = asNum(r0.midpoint) ?? (upper + lower) / 2;
  const ancho = asNum(r0.width_pips) ?? (upper - lower) / pip;

  return {
    episodioId: asStr(r0.range_ref),
    estadoRegimen: lateralCtx ? parseRegimen(lateralCtx.estado_regimen) : 'SIN_EPISODIO',
    techoPrecio: upper,
    techoZona: techo.zona,
    techoLevelRef: techo.resolvedRef,
    pisoPrecio: lower,
    pisoZona: piso.zona,
    pisoLevelRef: piso.resolvedRef,
    midpoint: mid,
    anchoPips: roundPips(ancho),
    muroInternoSuperior: null,
    muroInternoInferior: null,
  };
}

function normalizeTriggerSide(raw: string | null): 'BULL' | 'BEAR' | 'NEUTRAL' | null {
  if (!raw) return null;
  const u = raw.toUpperCase();
  if (u === 'ALCISTA' || u === 'BULL' || u === 'BULLISH' || u === 'BUY') return 'BULL';
  if (u === 'BAJISTA' || u === 'BEAR' || u === 'BEARISH' || u === 'SELL') return 'BEAR';
  if (u === 'NEUTRAL' || u === 'LATERAL') return 'NEUTRAL';
  return null;
}

function normalizeSimpleDir(raw: unknown): 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A' {
  const s = asStr(raw);
  if (!s) return 'N/A';
  const u = s.toUpperCase();
  if (u === 'BULL' || u === 'ALCISTA' || u === 'BULLISH' || u === 'BUY') return 'BULL';
  if (u === 'BEAR' || u === 'BAJISTA' || u === 'BEARISH' || u === 'SELL') return 'BEAR';
  if (u === 'NEUTRAL' || u === 'LATERAL') return 'NEUTRAL';
  return 'N/A';
}

function findMatchingRejectionEvent(
  eventMemory: unknown,
  side: 'FLOOR' | 'CEILING',
  defendedZone: [number, number],
  cfg: L01DefensaLimiteConfig,
  pip: number,
): { eventId: string; barsAgo: number } | null {
  const emRec = asRec(eventMemory);
  const events = emRec && Array.isArray(emRec.events) ? emRec.events : [];
  const wantedType = side === 'FLOOR' ? 'REJECTION_SUPPORT' : 'REJECTION_RESISTANCE';

  let best: { eventId: string; barsAgo: number } | null = null;
  for (const item of events) {
    const ev = asRec(item);
    if (!ev) continue;
    const type = asStr(ev.event_type)?.toUpperCase();
    if (type !== wantedType) continue;
    const status = asStr(ev.status)?.toUpperCase() ?? 'ACTIVE';
    if (status === 'INVALIDATED' || status === 'EXPIRED') continue;
    const barsAgo = asNum(ev.bars_ago);
    if (barsAgo === null || barsAgo < 0 || barsAgo > cfg.maxEventMemoryBarsAgo) continue;
    const eventId = asStr(ev.event_id);
    if (!eventId) continue;

    const pxLv = asNum(ev.price_level);
    const zb = asRec(ev.zone_boundaries);
    const evLow = (zb ? asNum(zb.low) : null) ?? pxLv;
    const evHigh = (zb ? asNum(zb.high) : null) ?? pxLv;
    if (evLow === null || evHigh === null) continue;
    const evZone: [number, number] = [Math.min(evLow, evHigh), Math.max(evLow, evHigh)];

    const overlaps = zonesOverlap(evZone, defendedZone);
    const gapPips = overlaps
      ? 0
      : Math.min(Math.abs(evZone[1] - defendedZone[0]), Math.abs(evZone[0] - defendedZone[1])) / pip;
    if (gapPips <= cfg.limitMatchTolerancePips) {
      if (!best || barsAgo < best.barsAgo) {
        best = { eventId, barsAgo };
      }
    }
  }
  return best;
}

function collectInwardObstacles(params: {
  direction: 'BUY' | 'SELL';
  refPrice: number;
  canal: ResolvedChannel;
  opStruct: Rec | null;
  tacStruct: Rec | null;
  macroStruct: Rec | null;
  cfg: L01DefensaLimiteConfig;
  pip: number;
}): ObstacleCandidate {
  const { direction, refPrice, canal, opStruct, tacStruct, macroStruct, cfg, pip } = params;
  const isBuy = direction === 'BUY';
  const defendedZone = isBuy ? canal.pisoZona : canal.techoZona;
  const tolPrice = cfg.insideWallTolerancePips * pip;
  const candidates: ObstacleCandidate[] = [];

  const pushLevel = (
    raw: unknown,
    role: L01LimitingWallRole,
    timeframe: L01WallContext,
    wallType: 'SUPPORT' | 'RESISTANCE',
  ) => {
    const r = asRec(raw);
    if (!r) return;
    const status = asStr(r.status);
    if (status && status.toUpperCase() === 'BROKEN') return;
    const price = asNum(r.price);
    const zl = asNum(r.zone_low) ?? price;
    const zh = asNum(r.zone_high) ?? price;
    if (zl === null || zh === null || price === null) return;
    const zone: [number, number] = [Math.min(zl, zh), Math.max(zl, zh)];
    // Excluir la propia zona límite defendida
    if (zonesOverlap(zone, defendedZone)) return;

    const edge = isBuy ? zone[0] : zone[1];
    const ahead = isBuy ? edge > refPrice - tolPrice : edge < refPrice + tolPrice;
    if (!ahead) return;
    const distPips = Math.max(0, (isBuy ? edge - refPrice : refPrice - edge) / pip);
    candidates.push({
      role,
      timeframe,
      wallType,
      levelRef: asStr(r.source_level_ref) ?? asStr(r.level_ref) ?? asStr(r.obstacle_ref),
      price,
      zoneLow: zone[0],
      zoneHigh: zone[1],
      strength: asNum(r.strength),
      touches: asNum(r.touches),
      rejections: asNum(r.rejections),
      observedRejection: asBool(r.observed_rejection),
      status,
      edge,
      distPips,
    });
  };

  const wantType: 'SUPPORT' | 'RESISTANCE' = isBuy ? 'RESISTANCE' : 'SUPPORT';
  if (opStruct) {
    const listKey = isBuy ? 'operational_obstacles_above' : 'operational_obstacles_below';
    const nearestKey = isBuy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
    const arr = Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [];
    for (const item of arr) pushLevel(item, 'INTERNAL_M5', 'M5', wantType);
    pushLevel(opStruct[nearestKey], 'INTERNAL_M5', 'M5', wantType);
  }
  if (tacStruct) {
    const listKey = isBuy ? 'tactical_obstacles_above' : 'tactical_obstacles_below';
    const nearestKey = isBuy ? 'tactical_nearest_structural_resistance' : 'tactical_nearest_structural_support';
    const arr = Array.isArray(tacStruct[listKey]) ? (tacStruct[listKey] as unknown[]) : [];
    for (const item of arr) pushLevel(item, 'INTERNAL_M15', 'M15', wantType);
    pushLevel(tacStruct[nearestKey], 'INTERNAL_M15', 'M15', wantType);
  }
  if (macroStruct) {
    const listKey = isBuy ? 'macro_obstacles_above' : 'macro_obstacles_below';
    const lvKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
    const arr = Array.isArray(macroStruct[listKey]) ? (macroStruct[listKey] as unknown[]) : [];
    for (const item of arr) pushLevel(item, 'INTERNAL_H1', 'H1', wantType);
    const lvs = Array.isArray(macroStruct[lvKey]) ? (macroStruct[lvKey] as unknown[]) : [];
    for (const item of lvs) pushLevel(item, 'INTERNAL_H1', 'H1', wantType);
  }

  const auxH1 = isBuy ? canal.muroInternoSuperior : canal.muroInternoInferior;
  if (auxH1) {
    pushLevel(
      {
        level_ref: auxH1.levelRef,
        price: auxH1.price,
        zone_low: auxH1.zoneLow,
        zone_high: auxH1.zoneHigh,
        strength: auxH1.strength,
        touches: auxH1.touches,
        rejections: auxH1.rejections,
        observed_rejection: auxH1.observedRejection,
        status: auxH1.status,
      },
      'INTERNAL_H1',
      'H1',
      wantType,
    );
  }

  // Referencia estructural: Midpoint del canal H1
  const midAhead = isBuy ? canal.midpoint > refPrice : canal.midpoint < refPrice;
  if (midAhead) {
    candidates.push({
      role: 'MIDPOINT',
      timeframe: 'H1',
      wallType: 'MIDPOINT',
      levelRef: 'H1_CHANNEL_MIDPOINT',
      price: canal.midpoint,
      zoneLow: canal.midpoint,
      zoneHigh: canal.midpoint,
      strength: null,
      touches: null,
      rejections: null,
      observedRejection: null,
      status: 'REFERENCE',
      edge: canal.midpoint,
      distPips: Math.max(0, (isBuy ? canal.midpoint - refPrice : refPrice - canal.midpoint) / pip),
    });
  }

  // Límite opuesto del canal H1 (respaldo final garantizado)
  const oppZone = isBuy ? canal.techoZona : canal.pisoZona;
  const oppEdge = isBuy ? oppZone[0] : oppZone[1];
  candidates.push({
    role: 'OPPOSITE_LIMIT',
    timeframe: 'H1',
    wallType: wantType,
    levelRef: isBuy ? canal.techoLevelRef : canal.pisoLevelRef,
    price: isBuy ? canal.techoPrecio : canal.pisoPrecio,
    zoneLow: oppZone[0],
    zoneHigh: oppZone[1],
    strength: null,
    touches: null,
    rejections: null,
    observedRejection: null,
    status: 'ACTIVE',
    edge: oppEdge,
    distPips: Math.max(0, (isBuy ? oppEdge - refPrice : refPrice - oppEdge) / pip),
  });

  const tfRank: Record<L01WallContext, number> = { H1: 3, M15: 2, M5: 1 };
  candidates.sort((a, b) => {
    const dd = a.distPips - b.distPips;
    if (Math.abs(dd) > 0.01) return dd;
    const tr = tfRank[b.timeframe] - tfRank[a.timeframe];
    if (tr !== 0) return tr;
    return (b.strength ?? 0) - (a.strength ?? 0);
  });

  return candidates[0];
}

/**
 * Agrupa el primer obstáculo estructural con cualquier otra barrera de la misma orientación
 * cuya zona se solape o diste <= `wallMergeTolerancePips`. Las barreras con separación real
 * permanecen como obstáculos consecutivos separados.
 */
function buildGroupedWallGeometry(params: {
  direction: 'BUY' | 'SELL';
  refPrice: number;
  wallAhead: ObstacleCandidate;
  canal: ResolvedChannel;
  opStruct: Rec | null;
  tacStruct: Rec | null;
  macroStruct: Rec | null;
  breakBufferPips: number;
  cfg: L01DefensaLimiteConfig;
  pip: number;
}): L01GroupedWallGeometry {
  const { direction, refPrice, wallAhead, canal, opStruct, tacStruct, macroStruct, breakBufferPips, cfg, pip } = params;
  const isBuy = direction === 'BUY';
  const mergeTol = cfg.wallMergeTolerancePips * pip;

  if (wallAhead.role === 'MIDPOINT') {
    const distNear = roundPips(Math.max(0, (isBuy ? wallAhead.price - refPrice : refPrice - wallAhead.price) / pip));
    return {
      wall_id: `MIDPOINT:${wallAhead.price.toFixed(5)}`,
      role: 'MIDPOINT',
      wall_type: 'MIDPOINT',
      near_edge: wallAhead.price,
      far_edge: wallAhead.price,
      zone_width_pips: 0,
      dist_to_near_pips: distNear,
      dist_to_far_pips: distNear,
      break_buffer_pips: roundPips(breakBufferPips),
      required_break_distance_pips: roundPips(distNear + breakBufferPips),
      confluent_timeframes: ['H1'],
      source_refs: wallAhead.levelRef ? [wallAhead.levelRef] : ['H1_CHANNEL_MIDPOINT'],
      max_strength: null,
      total_rejections: null,
      observed_rejection: null,
    };
  }

  const defendedZone = isBuy ? canal.pisoZona : canal.techoZona;
  const sameType: 'SUPPORT' | 'RESISTANCE' = isBuy ? 'RESISTANCE' : 'SUPPORT';
  const pool: ObstacleCandidate[] = [];

  const pushToPool = (raw: unknown, role: L01LimitingWallRole, tf: L01WallContext) => {
    const r = asRec(raw);
    if (!r) return;
    const status = asStr(r.status);
    if (status && status.toUpperCase() === 'BROKEN') return;
    const price = asNum(r.price);
    const zl = asNum(r.zone_low) ?? price;
    const zh = asNum(r.zone_high) ?? price;
    if (price === null || zl === null || zh === null) return;
    const zone: [number, number] = [Math.min(zl, zh), Math.max(zl, zh)];
    if (zonesOverlap(zone, defendedZone)) return;
    const edge = isBuy ? zone[0] : zone[1];
    if (!(isBuy ? edge > refPrice - cfg.insideWallTolerancePips * pip : edge < refPrice + cfg.insideWallTolerancePips * pip)) return;
    pool.push({
      role,
      timeframe: tf,
      wallType: sameType,
      levelRef: asStr(r.source_level_ref) ?? asStr(r.level_ref) ?? asStr(r.obstacle_ref),
      price,
      zoneLow: zone[0],
      zoneHigh: zone[1],
      strength: asNum(r.strength),
      touches: asNum(r.touches),
      rejections: asNum(r.rejections),
      observedRejection: asBool(r.observed_rejection),
      status,
      edge,
      distPips: Math.max(0, (isBuy ? edge - refPrice : refPrice - edge) / pip),
    });
  };

  if (opStruct) {
    const listKey = isBuy ? 'operational_obstacles_above' : 'operational_obstacles_below';
    const nearestKey = isBuy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
    for (const item of (Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [])) pushToPool(item, 'INTERNAL_M5', 'M5');
    pushToPool(opStruct[nearestKey], 'INTERNAL_M5', 'M5');
  }
  if (tacStruct) {
    const listKey = isBuy ? 'tactical_obstacles_above' : 'tactical_obstacles_below';
    const nearestKey = isBuy ? 'tactical_nearest_structural_resistance' : 'tactical_nearest_structural_support';
    for (const item of (Array.isArray(tacStruct[listKey]) ? (tacStruct[listKey] as unknown[]) : [])) pushToPool(item, 'INTERNAL_M15', 'M15');
    pushToPool(tacStruct[nearestKey], 'INTERNAL_M15', 'M15');
  }
  if (macroStruct) {
    const listKey = isBuy ? 'macro_obstacles_above' : 'macro_obstacles_below';
    const lvKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
    for (const item of (Array.isArray(macroStruct[listKey]) ? (macroStruct[listKey] as unknown[]) : [])) pushToPool(item, 'INTERNAL_H1', 'H1');
    for (const item of (Array.isArray(macroStruct[lvKey]) ? (macroStruct[lvKey] as unknown[]) : [])) pushToPool(item, 'INTERNAL_H1', 'H1');
  }

  let groupLow = wallAhead.zoneLow;
  let groupHigh = wallAhead.zoneHigh;
  const members: ObstacleCandidate[] = [wallAhead];
  const usedIdx = new Set<number>();
  let expanded = true;

  while (expanded) {
    expanded = false;
    for (let i = 0; i < pool.length; i++) {
      if (usedIdx.has(i)) continue;
      const cand = pool[i];
      const overlapsOrTouches =
        Math.max(groupLow, cand.zoneLow) <= Math.min(groupHigh, cand.zoneHigh) + mergeTol;
      if (overlapsOrTouches) {
        usedIdx.add(i);
        members.push(cand);
        groupLow = Math.min(groupLow, cand.zoneLow);
        groupHigh = Math.max(groupHigh, cand.zoneHigh);
        expanded = true;
      }
    }
  }

  const nearEdge = isBuy ? groupLow : groupHigh;
  const farEdge = isBuy ? groupHigh : groupLow;
  const distNear = roundPips(Math.max(0, (isBuy ? nearEdge - refPrice : refPrice - nearEdge) / pip));
  const distFar = roundPips(Math.max(0, (isBuy ? farEdge - refPrice : refPrice - farEdge) / pip));
  const width = roundPips(Math.max(0, distFar - distNear));

  const tfOrder: L01WallContext[] = ['M5', 'M15', 'H1'];
  const tfSet = new Set<L01WallContext>(members.map((m) => m.timeframe));
  const confluentTfs = tfOrder.filter((t) => tfSet.has(t));

  const refs: string[] = [];
  const seenRefs = new Set<string>();
  let maxStrength: number | null = null;
  let totalRejections: number | null = null;
  let observedRejection: boolean | null = null;

  for (const m of members) {
    if (m.levelRef && !seenRefs.has(m.levelRef)) {
      seenRefs.add(m.levelRef);
      refs.push(m.levelRef);
    }
    if (m.strength !== null) {
      maxStrength = maxStrength === null ? m.strength : Math.max(maxStrength, m.strength);
    }
    if (m.rejections !== null) {
      totalRejections = (totalRejections ?? 0) + m.rejections;
    }
    if (m.observedRejection === true) observedRejection = true;
    else if (observedRejection === null && m.observedRejection === false) observedRejection = false;
  }

  return {
    wall_id: `${wallAhead.wallType}:${groupLow.toFixed(5)}-${groupHigh.toFixed(5)}`,
    role: wallAhead.role,
    wall_type: wallAhead.wallType,
    near_edge: nearEdge,
    far_edge: farEdge,
    zone_width_pips: width,
    dist_to_near_pips: distNear,
    dist_to_far_pips: distFar,
    break_buffer_pips: roundPips(breakBufferPips),
    required_break_distance_pips: roundPips(distFar + breakBufferPips),
    confluent_timeframes: confluentTfs,
    source_refs: refs,
    max_strength: maxStrength,
    total_rejections: totalRejections,
    observed_rejection: observedRejection,
  };
}

/**
 * Anexo v4 — Evaluación pura de expansión y capacidad de ruptura (Rutas A y B).
 * No veta ni modifica la aprobación original (`ENTRY_FOUND`) de `L01_DefensaLimite`.
 */
export function evaluateL01ExpansionBreakout(params: {
  touchCycleId: string;
  snapshotId: string;
  direction: 'BUY' | 'SELL';
  impulseSideRaw: unknown;
  remainingPotentialPipsRaw: number | null;
  wallGeometry: L01GroupedWallGeometry;
  secondWallCandidate?: { available: boolean; levelRef: string | null };
  executionCosts?: L01ExecutionCostsInput;
  minInwardSpacePips: number;
  postWallMinExpansionPips: number;
  entryForceScore: number | null;
  triggerEr: number | null;
  continuationCapacity: number | null;
  impulseExhausted: boolean;
  m5DirRelation: 'FAVOR' | 'CONTRA' | 'NEUTRAL';
  m5DirEr: number | null;
  fakeoutProb: number;
  liquidityTrapRisk: number;
}): L01ExpansionBreakoutEvaluation {
  const {
    touchCycleId, snapshotId, direction, impulseSideRaw, remainingPotentialPipsRaw,
    wallGeometry, secondWallCandidate, executionCosts, minInwardSpacePips, postWallMinExpansionPips,
    entryForceScore, triggerEr, continuationCapacity, impulseExhausted,
    m5DirRelation, m5DirEr, fakeoutProb, liquidityTrapRisk,
  } = params;

  const expectedSide = direction === 'BUY' ? 'BULL' : 'BEAR';
  const sideNorm = normalizeTriggerSide(asStr(impulseSideRaw));
  let impulseValidity: L01ImpulseDirectionValidity;
  if (sideNorm === null) impulseValidity = 'NO_EVALUABLE_DATO_AUSENTE';
  else if (sideNorm === 'NEUTRAL') impulseValidity = 'NO_DIRECTIONAL_IMPULSE';
  else if (sideNorm === expectedSide) impulseValidity = 'ALINEADO';
  else impulseValidity = 'NO_EVALUABLE_IMPULSO_EN_TRANSICION';

  const spread = executionCosts ? asNum(executionCosts.spread_pips) : null;
  const comm = executionCosts ? asNum(executionCosts.commission_round_trip_pips) : null;
  const slip = executionCosts ? asNum(executionCosts.slippage_round_trip_pips) : null;
  const costsComplete =
    spread !== null && spread >= 0 &&
    comm !== null && comm >= 0 &&
    slip !== null && slip >= 0;
  const totalCost = costsComplete ? roundPips(spread! + comm! + slip!) : null;

  // Ruta A: espacio geométrico antes del borde cercano. No condiciona la aprobación L01.
  const grossPreWall = wallGeometry.dist_to_near_pips;
  const netPreWall = totalCost !== null ? roundPips(grossPreWall - totalCost) : null;
  const viableWithoutBreakout = netPreWall !== null ? netPreWall >= minInwardSpacePips : null;

  // Ruta B: expansión futura direccional. Nunca usar projected_run_pips porque incluye la pierna consumida.
  const alignedRem =
    impulseValidity === 'ALINEADO' && remainingPotentialPipsRaw !== null
      ? roundPips(Math.max(0, remainingPotentialPipsRaw))
      : null;
  const grossPostWall =
    alignedRem !== null
      ? roundPips(alignedRem - wallGeometry.required_break_distance_pips)
      : null;
  const netPostWall =
    grossPostWall !== null && totalCost !== null
      ? roundPips(grossPostWall - totalCost)
      : null;
  const exceeds5p =
    netPostWall !== null ? netPostWall > postWallMinExpansionPips : null;

  const reasons: L01BreakoutBlocker[] = [];
  if (impulseValidity === 'NO_EVALUABLE_IMPULSO_EN_TRANSICION') reasons.push('IMPULSE_DIRECTION_NOT_ALIGNED');
  else if (impulseValidity === 'NO_DIRECTIONAL_IMPULSE' || impulseValidity === 'NO_EVALUABLE_DATO_AUSENTE') {
    reasons.push('IMPULSE_DIRECTION_NOT_AVAILABLE');
  }
  if (!costsComplete) reasons.push('EXECUTION_COSTS_INCOMPLETE');
  if (remainingPotentialPipsRaw === null) reasons.push('REMAINING_POTENTIAL_UNAVAILABLE');
  if (impulseExhausted) reasons.push('IMPULSE_EXHAUSTION_DETECTED');
  if (m5DirRelation !== 'FAVOR') reasons.push('M5_DIR_NOT_ALIGNED_FOR_BREAKOUT');
  if (m5DirEr === null) reasons.push('M5_DIRECTION_PERSISTENCE_UNAVAILABLE');
  else if (m5DirEr < 0.25) reasons.push('LOW_EFFICIENCY_RATIO');
  if (entryForceScore === null) reasons.push('ENTRY_FORCE_UNAVAILABLE');
  else if (entryForceScore < 0.45) reasons.push('LOW_ENTRY_FORCE');
  if (triggerEr === null) reasons.push('TRIGGER_EFFICIENCY_UNAVAILABLE');
  else if (triggerEr < 0.30) reasons.push('LOW_EFFICIENCY_RATIO');
  if (continuationCapacity === null) reasons.push('CONTINUATION_CAPACITY_UNAVAILABLE');
  else if (continuationCapacity < 0.55) reasons.push('LOW_CONTINUATION_CAPACITY');
  if (fakeoutProb > 0.25 || liquidityTrapRisk >= 0.45) reasons.push('HIGH_FAKEOUT_OR_TRAP_RISK');

  let capability: L01BreakoutCapacityState;
  let k2Guidance: L01ExpansionBreakoutEvaluation['k2_tp_guidance'];

  if (wallGeometry.role === 'MIDPOINT') {
    capability = 'NO_EVALUABLE';
    reasons.push('NO_STRUCTURAL_WALL_AHEAD');
    k2Guidance = 'ALLOW_TEST_UP_TO_MIDPOINT';
  } else if (impulseValidity !== 'ALINEADO' || alignedRem === null || totalCost === null || netPostWall === null) {
    capability = 'NO_EVALUABLE';
    k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
  } else if (alignedRem <= wallGeometry.required_break_distance_pips || netPostWall <= 0) {
    capability = 'CAPACIDAD_INSUFICIENTE';
    reasons.push('POST_WALL_EXPANSION_INSUFFICIENT');
    k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
  } else {
    const cleanSupport =
      !impulseExhausted &&
      m5DirRelation === 'FAVOR' &&
      m5DirEr !== null && m5DirEr >= 0.25 &&
      entryForceScore !== null && entryForceScore >= 0.45 &&
      triggerEr !== null && triggerEr >= 0.30 &&
      continuationCapacity !== null && continuationCapacity >= 0.55 &&
      fakeoutProb <= 0.25 &&
      liquidityTrapRisk < 0.45;

    if (netPostWall > postWallMinExpansionPips && cleanSupport) {
      capability = 'CAPACIDAD_FAVORABLE';
      k2Guidance = 'BREAKOUT_EXTENSION_PLAUSIBLE';
    } else {
      capability = 'CAPACIDAD_CONDICIONADA';
      if (netPostWall <= postWallMinExpansionPips) reasons.push('POST_WALL_EXPANSION_BELOW_MINIMUM');
      k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
    }
  }

  const breakoutVerdict: L01BreakoutVerdict =
    capability === 'CAPACIDAD_FAVORABLE'
      ? 'ROMPE'
      : capability === 'NO_EVALUABLE'
        ? 'NOT_AVAILABLE'
        : 'NO_ROMPE';

  const wallDirective = deriveLateralWallSelectionDirective({
    breakoutVerdict,
    wallGeometry,
    secondWallAvailable: secondWallCandidate?.available === true,
    secondWallRef: secondWallCandidate?.levelRef ?? null,
  });

  return {
    touch_cycle_id: touchCycleId,
    snapshot_id: snapshotId,
    breakout_verdict: breakoutVerdict,
    pipeline_wall_selection: wallDirective.pipeline_wall_selection,
    second_wall_available: wallDirective.second_wall_available,
    second_wall_ref: wallDirective.second_wall_ref,
    removed_wall_refs: wallDirective.removed_wall_refs,
    is_calibrated_probability: false,
    impulse_direction_validity: impulseValidity,
    wall_geometry: wallGeometry,
    execution_costs: {
      status: costsComplete ? 'COMPLETE' : 'NO_EVALUABLE_SIN_COSTOS',
      total_cost_pips: totalCost,
      spread_pips: spread,
      commission_round_trip_pips: comm,
      slippage_round_trip_pips: slip,
    },
    pre_wall_opportunity: {
      gross_space_pips: grossPreWall,
      net_space_pips: netPreWall,
      viable_without_breakout: viableWithoutBreakout,
    },
    projected_post_wall_expansion: {
      remaining_potential_pips_raw: remainingPotentialPipsRaw,
      remaining_potential_pips_aligned: alignedRem,
      gross_post_wall_pips: grossPostWall,
      net_post_wall_pips: netPostWall,
      exceeds_5p_post_wall: exceeds5p,
    },
    breakout_capability: capability,
    capability_reasons: [...new Set(reasons)],
    k2_tp_guidance: k2Guidance,
    orderflow_quality_note: 'BROKER_TICK_VOLUME_AUXILIARY_ONLY',
    breakout_monitoring_state: 'APROXIMACION',
    continuation_assessment: {
      reached_near_edge: false,
      entered_zone: false,
      cleared_far_edge_with_buffer: false,
      acceptance_closes_beyond: 0,
      retest_observed: false,
      max_post_wall_pips: 0,
      failed_after_clear: false,
      rejected_without_clear: false,
      attempt_count: 0,
      rejected_attempt_count: 0,
      failed_after_clear_count: 0,
      latest_attempt_state: 'SIN_INTENTO',
      retest_confirmed: false,
      current_acceptance_streak: 0,
    },
  };
}

function buildBreakoutMetadata(params: {
  side: 'FLOOR' | 'CEILING';
  canal: ResolvedChannel;
  invalidationPrice: number;
  breakoutPressureAgainst: boolean;
  wallAhead: ObstacleCandidate;
  wallGeometry: L01GroupedWallGeometry;
  expansionEvaluation: L01ExpansionBreakoutEvaluation;
  atrPips: number;
  entryForceScore: number | null;
  triggerEr: number | null;
  continuationCapacity: number | null;
  remainingPotentialPips: number | null;
  projectedRunPips: number | null;
  microForceScore: number | null;
  microDirectionalScore: number | null;
  microEr: number | null;
  impulseSideRaw: unknown;
  m5Dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
  m5DirEr: number | null;
  m5DirAdx: number | null;
  h1Dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
  fakeoutProb: number;
  liquidityTrapRisk: number;
}): L01WallBreakoutMetadata {
  const {
    side, canal, invalidationPrice, breakoutPressureAgainst, wallAhead,
    wallGeometry, expansionEvaluation, atrPips, entryForceScore, triggerEr,
    continuationCapacity, remainingPotentialPips, projectedRunPips,
    microForceScore, microDirectionalScore, microEr, impulseSideRaw,
    m5Dir, m5DirEr, m5DirAdx, h1Dir, fakeoutProb, liquidityTrapRisk,
  } = params;

  const isStructuralWall = wallAhead.role !== 'MIDPOINT';
  const defendedZone = side === 'FLOOR' ? canal.pisoZona : canal.techoZona;
  const canonicalCapacity = expansionEvaluation.breakout_capability;
  const legacyVerdict: L01WallBreakoutMetadata['breakout_capability_assessment']['capability_verdict'] =
    !isStructuralWall
      ? 'NO_APLICA_ESPACIO_ABIERTO'
      : canonicalCapacity === 'CAPACIDAD_FAVORABLE'
        ? 'CAPACIDAD_FAVORABLE'
        : canonicalCapacity === 'CAPACIDAD_CONDICIONADA'
          ? 'CAPACIDAD_CONDICIONAL'
          : canonicalCapacity === 'CAPACIDAD_INSUFICIENTE'
            ? 'NO_POSEE_CAPACIDAD'
            : 'NO_EVALUABLE';

  const normalizedImpulse = normalizeTriggerSide(asStr(impulseSideRaw)) ?? 'N/A';
  const distAtr = atrPips > 0 ? roundPips(wallGeometry.dist_to_near_pips / atrPips) : 0;

  return {
    requires_wall_break_for_entry: false,
    defended_wall: {
      side,
      wall_type: side === 'FLOOR' ? 'SUPPORT' : 'RESISTANCE',
      timeframe: 'H1',
      level_ref: side === 'FLOOR' ? canal.pisoLevelRef : canal.techoLevelRef,
      zone_low: defendedZone[0],
      zone_high: defendedZone[1],
      invalidation_price: invalidationPrice,
      breakout_pressure_against: breakoutPressureAgainst,
    },
    wall_ahead: {
      exists: isStructuralWall,
      role: wallAhead.role,
      timeframe: wallAhead.timeframe,
      wall_type: wallAhead.wallType,
      level_ref: wallAhead.levelRef,
      price: wallAhead.price,
      zone_low: Math.min(wallGeometry.near_edge, wallGeometry.far_edge),
      zone_high: Math.max(wallGeometry.near_edge, wallGeometry.far_edge),
      strength: wallGeometry.max_strength,
      touches: wallAhead.touches,
      rejections: wallGeometry.total_rejections,
      observed_rejection: wallGeometry.observed_rejection,
      status: wallAhead.status,
      distance_pips: wallGeometry.dist_to_near_pips,
      distance_atr: distAtr,
      near_edge: wallGeometry.near_edge,
      far_edge: wallGeometry.far_edge,
      zone_width_pips: wallGeometry.zone_width_pips,
      dist_to_far_pips: wallGeometry.dist_to_far_pips,
      confluent_timeframes: wallGeometry.confluent_timeframes,
      source_refs: wallGeometry.source_refs,
    },
    breakout_capability_assessment: {
      evaluates_wall_ahead: isStructuralWall,
      has_breakout_capability: isStructuralWall && canonicalCapacity === 'CAPACIDAD_FAVORABLE',
      capability_verdict: legacyVerdict,
      capability_blockers: expansionEvaluation.capability_reasons,
      k2_tp_guidance: expansionEvaluation.k2_tp_guidance,
      evidence_snapshot: {
        entry_force_score: entryForceScore,
        trigger_efficiency_ratio: triggerEr,
        continuation_capacity: continuationCapacity,
        remaining_potential_pips: remainingPotentialPips,
        projected_run_pips: projectedRunPips,
        micro_force_score: microForceScore,
        micro_directional_score: microDirectionalScore,
        micro_efficiency_ratio: microEr,
        m5_dir: m5Dir,
        m5_dir_er: m5DirEr,
        m5_dir_adx: m5DirAdx,
        h1_dir: h1Dir,
        fakeout_probability: fakeoutProb,
        liquidity_trap_risk: liquidityTrapRisk,
        atr_pips: roundPips(atrPips),
        impulse_side: normalizedImpulse,
        impulse_direction_validity: expansionEvaluation.impulse_direction_validity,
      },
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// FUNCIÓN PRINCIPAL — FASE A (DETECCIÓN Y APROBACIÓN ORIGINAL)
// ═══════════════════════════════════════════════════════════════════════════════

function evaluateL01DefensaLimiteUncached(
  input: L01DefensaLimiteInput,
  configOverrides: Partial<L01DefensaLimiteConfig> = {},
): NeuronaL01DefensaLimiteOutput {
  const cfg: L01DefensaLimiteConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const pip = input.pip_size && input.pip_size > 0 ? input.pip_size : cfg.pipSize;
  const checks: L01Check[] = [];
  const warnings: string[] = [];

  // ── 1. DATA_INTEGRITY (validación estricta — sin valores faltantes permisivos)
  const tr = asRec(input.trend_state);
  const m5T = tr ? asRec(tr.operational_m5) : null;
  const m15T = tr ? asRec(tr.tactical_m15) : null;
  const h1T = tr ? asRec(tr.macro_h1) : null;
  const st = asRec(input.structure_state);
  const macroStruct = st ? asRec(st.macro) : null;
  const tacStruct = st ? asRec(st.tactical) : null;
  const opStruct = st ? asRec(st.operational) : null;
  const tg = asRec(input.trigger_state);
  const imp = tg ? asRec(tg.impulse) : null;
  const td = imp ? asRec(imp.trigger_data) : null;
  const ep = tg ? asRec(tg.entryPrecision) : null;
  const ms = tg ? asRec(tg.microstructure) : null;
  const ds = asRec(input.direction_state);
  const dMicro = ds ? asRec(ds.micro) : null;
  const dOp = ds ? asRec(ds.operational) : null;
  const dMac = ds ? asRec(ds.macro) : null;
  const lateralCtx = asRec(input.lateral_context);

  const snapshotId = asStr(m5T?.snapshot_id) ?? asStr(tr?.snapshotId);
  const currentPrice = m5T ? asNum(m5T.current_price) : null;
  const currentAtr = m5T ? asNum(m5T.current_atr) : null;
  const candleClosed = input.candle_closed === true;

  const exhaustionDetected = imp ? asBool(imp.exhaustion_detected) : null;
  const isTriggerConfirmed = td ? asBool(td.is_trigger_confirmed) : null;
  const trigMicroDirNorm = normalizeTriggerSide(td ? asStr(td.micro_direction) : null);
  const timingScore = ep ? asNum(ep.execution_timing_score) : null;
  const fakeoutProb = ms ? asNum(ms.fakeout_probability) : null;
  const trapRisk = ms ? asNum(ms.liquidity_trap_risk) : null;
  const manipRisk = ms ? asNum(ms.manipulation_risk) : null;
  const microDirRaw = dMicro ? asStr(dMicro.micro_direction) : null;
  const microDirNorm = normalizeTriggerSide(microDirRaw);
  const microStateRaw = dMicro ? asStr(dMicro.micro_directional_state)?.toUpperCase() : null;
  const microState: 'CLEAR' | 'FORMING' | 'NEUTRAL' | null =
    microStateRaw === 'CLEAR' || microStateRaw === 'FORMING' || microStateRaw === 'NEUTRAL'
      ? microStateRaw
      : null;

  const canal = resolveChannel(lateralCtx, macroStruct, cfg, pip);

  const integrityOk =
    Boolean(snapshotId) &&
    candleClosed &&
    currentPrice !== null && currentPrice > 0 &&
    currentAtr !== null && currentAtr > 0 &&
    canal !== null &&
    exhaustionDetected !== null &&
    isTriggerConfirmed !== null &&
    trigMicroDirNorm !== null &&
    timingScore !== null &&
    fakeoutProb !== null &&
    trapRisk !== null &&
    manipRisk !== null &&
    microDirNorm !== null &&
    microState !== null;

  checks.push({
    id: 'DATA_INTEGRITY',
    passed: integrityOk,
    value: {
      snapshotId,
      candleClosed,
      hasPrice: currentPrice !== null,
      hasAtr: currentAtr !== null,
      hasChannel: canal !== null,
      hasTrigger: isTriggerConfirmed !== null && exhaustionDetected !== null && trigMicroDirNorm !== null,
      hasTiming: timingScore !== null,
      hasMicrostructure: fakeoutProb !== null && trapRisk !== null && manipRisk !== null,
      hasMicro: microDirNorm !== null && microState !== null,
    },
    threshold: 'ALL_REQUIRED_CLOSED_FIELDS_PRESENT',
    source: 'capa5 + lateral_context',
  });

  if (!integrityOk || !snapshotId || currentPrice === null || currentAtr === null || !canal) {
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'MISSING_CRITICAL_METADATA',
      checks,
      warnings,
    });
  }

  // Idempotencia por mismo snapshotId en vigilancia activa
  const prevGlobalClose = moduleState.lastGlobalClose;
  if (moduleState.watch && moduleState.watch.lastSnapshotId === snapshotId && moduleState.watch.lastOutput) {
    return moduleState.watch.lastOutput;
  }

  const updateGlobal = () => {
    moduleState.lastGlobalSnapshotId = snapshotId;
    moduleState.lastGlobalClose = currentPrice;
  };

  // ── 2. LATERAL_REGIME_ACTIVE & CANAL VÁLIDO
  const compressed = canal.anchoPips < cfg.minChannelWidthPips || canal.pisoZona[1] >= canal.techoZona[0];
  if (compressed) {
    moduleState.watch = null;
    updateGlobal();
    checks.push({
      id: 'LATERAL_REGIME_ACTIVE',
      passed: false,
      value: { anchoPips: canal.anchoPips, pisoHigh: canal.pisoZona[1], techoLow: canal.techoZona[0] },
      threshold: `ancho >= ${cfg.minChannelWidthPips}p & piso_zona[1] < techo_zona[0]`,
      source: 'lateral_context/macro_range_zones',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'CHANNEL_TOO_COMPRESSED',
      checks,
      warnings,
    });
  }

  const regimeActive =
    canal.estadoRegimen === 'LATERALIDAD_PROTEGIDA' ||
    canal.estadoRegimen === 'TRANSICION_EN_DISPUTA';
  if (!regimeActive) {
    moduleState.watch = null;
    updateGlobal();
    checks.push({
      id: 'LATERAL_REGIME_ACTIVE',
      passed: false,
      value: canal.estadoRegimen,
      threshold: '!= REGIMEN_TENDENCIAL',
      source: 'lateral_context.estado_regimen',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'LATERAL_REGIME_NOT_ACTIVE',
      checks,
      warnings,
    });
  }

  const breakMargin = cfg.breakBufferAtr * currentAtr;
  const fueraPiso = currentPrice < canal.pisoZona[0] - breakMargin;
  const fueraTecho = currentPrice > canal.techoZona[1] + breakMargin;
  if (fueraPiso || fueraTecho) {
    moduleState.watch = null;
    moduleState.closed = null;
    updateGlobal();
    checks.push({
      id: 'LATERAL_REGIME_ACTIVE',
      passed: false,
      value: { currentPrice, fueraPiso, fueraTecho, breakMargin },
      threshold: 'INSIDE_CHANNEL_OUTER_BUFFER',
      source: 'trend_state.operational_m5.current_price vs canal_h1',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'LIMITE_ROTO',
      reason: 'CHANNEL_BROKEN_OUTSIDE',
      checks,
      warnings,
    });
  }
  checks.push({
    id: 'LATERAL_REGIME_ACTIVE',
    passed: true,
    value: { estadoRegimen: canal.estadoRegimen, anchoPips: canal.anchoPips },
    threshold: 'ACTIVE_AND_CONTAINED',
    source: 'lateral_context + macro_range_zones',
  });

  // ── 4. LIMIT_ZONE_PROXIMITY_AND_SIDE (desempate inequívoco)
  const span = Math.max(pip, canal.techoPrecio - canal.pisoPrecio);
  const pctCanal = Number((((currentPrice - canal.pisoPrecio) / span) * 100).toFixed(2));
  const distPisoPips = currentPrice <= canal.pisoZona[1] ? 0 : (currentPrice - canal.pisoZona[1]) / pip;
  const distTechoPips = currentPrice >= canal.techoZona[0] ? 0 : (canal.techoZona[0] - currentPrice) / pip;
  const distMidpointPips = Math.abs(currentPrice - canal.midpoint) / pip;

  const inFloorZone = currentPrice >= canal.pisoZona[0] - breakMargin && currentPrice <= canal.pisoZona[1];
  const inCeilingZone = currentPrice >= canal.techoZona[0] && currentPrice <= canal.techoZona[1] + breakMargin;
  const inFloorProx = inFloorZone || (pctCanal <= cfg.limitBandPct && distPisoPips <= cfg.maxLimitDistancePips);
  const inCeilingProx = inCeilingZone || (pctCanal >= 100 - cfg.limitBandPct && distTechoPips <= cfg.maxLimitDistancePips);

  // Verificar rearme si había un ciclo cerrado esperando separación
  if (moduleState.closed && moduleState.closed.awaitingRearmSeparation) {
    const sepOk =
      moduleState.closed.episodioId !== canal.episodioId ||
      (moduleState.closed.limitSide === 'FLOOR'
        ? distPisoPips >= cfg.rearmSeparationPips || pctCanal > 50
        : distTechoPips >= cfg.rearmSeparationPips || pctCanal < 50);
    if (sepOk) {
      moduleState.closed = { ...moduleState.closed, awaitingRearmSeparation: false };
    }
  }

  let candidateSide: 'FLOOR' | 'CEILING' | null = null;
  if (moduleState.watch && moduleState.watch.episodioId === canal.episodioId) {
    candidateSide = moduleState.watch.limitSide;
  } else if (pctCanal < 50) {
    candidateSide = inFloorProx ? 'FLOOR' : null;
  } else if (pctCanal > 50) {
    candidateSide = inCeilingProx ? 'CEILING' : null;
  } else {
    if (inFloorProx && !inCeilingProx) candidateSide = 'FLOOR';
    else if (inCeilingProx && !inFloorProx) candidateSide = 'CEILING';
    else if (inFloorProx && inCeilingProx) {
      if (distPisoPips < distTechoPips) candidateSide = 'FLOOR';
      else if (distTechoPips < distPisoPips) candidateSide = 'CEILING';
      else {
        updateGlobal();
        checks.push({
          id: 'LIMIT_ZONE_PROXIMITY_AND_SIDE',
          passed: false,
          value: { pctCanal, distPisoPips: roundPips(distPisoPips), distTechoPips: roundPips(distTechoPips) },
          threshold: 'STRICT_SIDE_SELECTION',
          source: 'canal_h1',
        });
        return makeOutput({
          status: 'NOT_APPLICABLE',
          verdict: 'SIN_EVENTO_LIMITE',
          reason: 'AMBIGUOUS_CHANNEL_CENTER',
          checks,
          warnings,
        });
      }
    }
  }

  if (!candidateSide) {
    moduleState.watch = null;
    updateGlobal();
    checks.push({
      id: 'LIMIT_ZONE_PROXIMITY_AND_SIDE',
      passed: false,
      value: { pctCanal, distPisoPips: roundPips(distPisoPips), distTechoPips: roundPips(distTechoPips) },
      threshold: `pct <= ${cfg.limitBandPct}% or >= ${100 - cfg.limitBandPct}% & dist <= ${cfg.maxLimitDistancePips}p`,
      source: 'canal_h1',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'NOT_AT_CHANNEL_LIMIT',
      checks,
      warnings,
    });
  }

  const direction: 'BUY' | 'SELL' = candidateSide === 'FLOOR' ? 'BUY' : 'SELL';
  const defendedZone = candidateSide === 'FLOOR' ? canal.pisoZona : canal.techoZona;
  const distLimitPips = candidateSide === 'FLOOR' ? distPisoPips : distTechoPips;
  const inZoneNow = candidateSide === 'FLOOR' ? inFloorZone : inCeilingZone;

  // Bloqueo anti-duplicación si mismo ciclo/borde aún no se separó >= rearmSeparationPips
  if (
    !moduleState.watch &&
    moduleState.closed &&
    moduleState.closed.awaitingRearmSeparation &&
    moduleState.closed.episodioId === canal.episodioId &&
    moduleState.closed.limitSide === candidateSide
  ) {
    updateGlobal();
    checks.push({
      id: 'ANTI_DUPLICATION',
      passed: false,
      value: { closedCycleId: moduleState.closed.touchCycleId, distLimitPips: roundPips(distLimitPips) },
      threshold: `rearmSeparationPips >= ${cfg.rearmSeparationPips}`,
      source: 'L01_module_state',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'EVENT_ALREADY_HANDLED',
      checks,
      warnings,
    });
  }

  // Crear o avanzar el ciclo de vigilancia explícito
  let watch = moduleState.watch;
  const prevCloseForCompare = watch ? watch.lastClose : prevGlobalClose;
  if (!watch || watch.episodioId !== canal.episodioId || watch.limitSide !== candidateSide) {
    watch = {
      touchCycleId: `${canal.episodioId ?? 'NO_EP'}|${candidateSide}|${snapshotId}`,
      episodioId: canal.episodioId,
      limitSide: candidateSide,
      firstTouchSnapshotId: snapshotId,
      lastSnapshotId: snapshotId,
      candlesWatched: 1,
      lastZoneTouchCandle: inZoneNow ? 1 : null,
      touchedZoneAtLeastOnce: inZoneNow,
      extremeTestClose: currentPrice,
      lastClose: currentPrice,
      lastOutput: null,
    };
  } else {
    watch.candlesWatched += 1;
    watch.lastSnapshotId = snapshotId;
    if (inZoneNow) {
      watch.touchedZoneAtLeastOnce = true;
      watch.lastZoneTouchCandle = watch.candlesWatched;
    }
    watch.extremeTestClose =
      candidateSide === 'FLOOR'
        ? Math.min(watch.extremeTestClose, currentPrice)
        : Math.max(watch.extremeTestClose, currentPrice);
    watch.lastClose = currentPrice;
  }
  moduleState.watch = watch;

  const closeCycle = (reason: L01NotApplicableReason, verdict: L01Verdict, linkedEvId: string | null = null) => {
    moduleState.closed = {
      touchCycleId: watch!.touchCycleId,
      limitSide: candidateSide!,
      episodioId: canal.episodioId,
      linkedEventMemoryId: linkedEvId,
      awaitingRearmSeparation: true,
    };
    moduleState.watch = null;
    updateGlobal();
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict,
      reason,
      checks,
      warnings,
    });
  };

  checks.push({
    id: 'LIMIT_ZONE_PROXIMITY_AND_SIDE',
    passed: true,
    value: {
      limitSide: candidateSide,
      direction,
      pctCanal,
      distLimitPips: roundPips(distLimitPips),
      candlesWatched: watch.candlesWatched,
      touchCycleId: watch.touchCycleId,
    },
    threshold: `pct<=${cfg.limitBandPct}%/>=${100 - cfg.limitBandPct}% & dist<=${cfg.maxLimitDistancePips}p`,
    source: 'canal_h1',
  });

  // Expiración de ventana máxima de vigilancia (vela > maxLimitWatchCandles)
  if (watch.candlesWatched > cfg.maxLimitWatchCandles) {
    checks.push({
      id: 'WATCH_WINDOW',
      passed: false,
      value: watch.candlesWatched,
      threshold: `<= ${cfg.maxLimitWatchCandles}`,
      source: 'L01_module_state',
    });
    return closeCycle('NO_RESOLUTION_IN_WINDOW', 'SIN_RESOLUCION');
  }

  // ── 5. NO_CHASE_INTO_MIDPOINT
  const chaseDenom =
    candidateSide === 'FLOOR'
      ? Math.max(pip, canal.midpoint - canal.pisoZona[1])
      : Math.max(pip, canal.techoZona[0] - canal.midpoint);
  const chaseFrac =
    candidateSide === 'FLOOR'
      ? currentPrice <= canal.pisoZona[1]
        ? 0
        : (currentPrice - canal.pisoZona[1]) / chaseDenom
      : currentPrice >= canal.techoZona[0]
        ? 0
        : (canal.techoZona[0] - currentPrice) / chaseDenom;
  const crossedMidpoint = candidateSide === 'FLOOR' ? currentPrice >= canal.midpoint : currentPrice <= canal.midpoint;
  const chaseTooLate = crossedMidpoint || chaseFrac > cfg.maxChaseMidpointFraction;

  checks.push({
    id: 'NO_CHASE_INTO_MIDPOINT',
    passed: !chaseTooLate,
    value: { chaseFrac: roundPips(chaseFrac), crossedMidpoint },
    threshold: `<= ${cfg.maxChaseMidpointFraction}`,
    source: 'canal_h1.midpoint',
  });
  if (chaseTooLate) {
    return closeCycle('CHASE_TOO_LATE', 'SIN_RESOLUCION');
  }

  // ── 6. LIMIT_REJECTION_EVIDENCE (Descarte de ruptura + Evidencia A / Evidencia B endurecida)
  const macroBp = macroStruct ? asRec(macroStruct.macro_breakout_pressure) : null;
  const opBp = opStruct ? asRec(opStruct.breakout_pressure) : null;
  const breakoutAgainst =
    candidateSide === 'FLOOR'
      ? macroBp?.bearish_bos === true || (opBp?.bearish_bos === true && currentPrice <= canal.pisoZona[1])
      : macroBp?.bullish_bos === true || (opBp?.bullish_bos === true && currentPrice >= canal.techoZona[0]);

  if (breakoutAgainst) {
    checks.push({
      id: 'BREAKOUT_PRESSURE_AGAINST',
      passed: false,
      value: { macroBp, opBp, currentPrice },
      threshold: 'NO_BOS_AGAINST_DEFENDED_LIMIT',
      source: 'structure_state.macro/operational.breakout_pressure',
    });
    return closeCycle('LIMIT_REJECTED_BREAKOUT', 'LIMITE_ROTO');
  }

  const emMatch = findMatchingRejectionEvent(input.event_memory, candidateSide, defendedZone, cfg, pip);
  if (emMatch && moduleState.closed?.linkedEventMemoryId === emMatch.eventId) {
    updateGlobal();
    checks.push({
      id: 'ANTI_DUPLICATION',
      passed: false,
      value: { eventMemoryId: emMatch.eventId },
      threshold: 'NEW_EVENT_MEMORY_ID',
      source: 'event_memory',
    });
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_LIMITE',
      reason: 'EVENT_ALREADY_HANDLED',
      checks,
      warnings,
    });
  }

  const touchFresh =
    watch.touchedZoneAtLeastOnce &&
    watch.lastZoneTouchCandle !== null &&
    watch.candlesWatched - watch.lastZoneTouchCandle <= cfg.zoneTouchMemoryBars;
  const reclaimedInnerBorder =
    candidateSide === 'FLOOR' ? currentPrice > canal.pisoZona[1] : currentPrice < canal.techoZona[0];
  const closeMovedInward =
    prevCloseForCompare !== null &&
    (candidateSide === 'FLOOR' ? currentPrice > prevCloseForCompare : currentPrice < prevCloseForCompare);
  const hasZoneReclaim = touchFresh && reclaimedInnerBorder && closeMovedInward;

  const hasDefenseEvidence = Boolean(emMatch) || hasZoneReclaim;
  const evidenceSource:
    | 'EVENT_MEMORY_REJECTION'
    | 'ZONE_RECLAIM_INWARD'
    | 'EVENT_MEMORY_AND_ZONE_RECLAIM'
    | null =
    emMatch && hasZoneReclaim
      ? 'EVENT_MEMORY_AND_ZONE_RECLAIM'
      : emMatch
        ? 'EVENT_MEMORY_REJECTION'
        : hasZoneReclaim
          ? 'ZONE_RECLAIM_INWARD'
          : null;

  checks.push({
    id: 'LIMIT_REJECTION_EVIDENCE',
    passed: hasDefenseEvidence,
    value: {
      evidenceSource,
      eventMemory: emMatch,
      touchFresh,
      reclaimedInnerBorder,
      closeMovedInward,
      prevCloseForCompare,
    },
    threshold: 'EVENT_MEMORY_REJECTION || (touchFresh && reclaimedInnerBorder && closeMovedInward)',
    source: 'event_memory + operational_m5.current_price',
  });

  if (!hasDefenseEvidence) {
    const waiting: L01WaitingFor[] = watch.touchedZoneAtLeastOnce && !reclaimedInnerBorder
      ? ['ZONE_RECLAIM_INWARD']
      : ['LIMIT_REJECTION'];
    updateGlobal();
    const out = makeOutput({
      status: 'SEEKING_ENTRY',
      verdict: 'EN_VIGILANCIA_LIMITE',
      waitingFor: waiting,
      seekingDirection: direction,
      checks,
      warnings,
    });
    watch.lastOutput = out;
    return out;
  }

  // ── 7. INWARD_SPACE_AND_REFERENCES_CHECK
  const wallAhead = collectInwardObstacles({
    direction,
    refPrice: currentPrice,
    canal,
    opStruct,
    tacStruct,
    macroStruct,
    cfg,
    pip,
  });
  const freeSpacePips = roundPips(wallAhead.distPips);
  const spaceOk = freeSpacePips >= cfg.minInwardSpacePips;
  const invalidationPrice =
    candidateSide === 'FLOOR'
      ? Math.min(canal.pisoZona[0], watch.extremeTestClose)
      : Math.max(canal.techoZona[1], watch.extremeTestClose);

  checks.push({
    id: 'INWARD_SPACE_CHECK',
    passed: spaceOk,
    value: {
      freeSpacePips,
      wallAheadRole: wallAhead.role,
      wallAheadRef: wallAhead.levelRef,
      wallAheadTimeframe: wallAhead.timeframe,
      targetReferencePrice: wallAhead.edge,
    },
    threshold: `>= ${cfg.minInwardSpacePips}p`,
    source: 'structure_state + canal_h1',
  });
  if (!spaceOk) {
    return closeCycle('NO_SPACE_FOR_SCALP', 'SIN_EVENTO_LIMITE', emMatch?.eventId ?? null);
  }

  // ── 8. INWARD_TRIGGER_AND_MICRO (autoridad explícita)
  const expectedTrigDir = direction === 'BUY' ? 'BULL' : 'BEAR';
  const trigAligned =
    isTriggerConfirmed === true &&
    trigMicroDirNorm === expectedTrigDir &&
    exhaustionDetected === false &&
    timingScore! >= cfg.minTimingScore;

  const microAligned =
    microDirNorm === expectedTrigDir &&
    (microState === 'CLEAR' || (microState === 'FORMING' && Boolean(emMatch)));

  const microClean =
    fakeoutProb! <= cfg.maxFakeoutProbability &&
    trapRisk! < cfg.maxMicrostructureRisk &&
    manipRisk! < cfg.maxMicrostructureRisk;

  checks.push({
    id: 'INWARD_TRIGGER_AND_MICRO',
    passed: trigAligned && microAligned && microClean,
    value: {
      isTriggerConfirmed,
      trigMicroDirNorm,
      exhaustionDetected,
      timingScore,
      microDirNorm,
      microState,
      fakeoutProb,
      trapRisk,
      manipRisk,
    },
    threshold: `trig=${expectedTrigDir}&conf&!exh&timing>=${cfg.minTimingScore} | micro=${expectedTrigDir}&CLEAR(or FORMING+EM) | fake<=${cfg.maxFakeoutProbability}`,
    source: 'trigger_state + direction_state.micro',
  });

  if (!trigAligned || !microAligned || !microClean) {
    const waiting: L01WaitingFor[] = [];
    if (!trigAligned) waiting.push('TRIGGER_CONFIRMATION');
    if (!microAligned) waiting.push('MICRO_DIRECTION_INWARD');
    if (!microClean) waiting.push('MICROSTRUCTURE_CLEAN');
    updateGlobal();
    const out = makeOutput({
      status: 'SEEKING_ENTRY',
      verdict: 'EN_VIGILANCIA_LIMITE',
      waitingFor: waiting,
      seekingDirection: direction,
      checks,
      warnings,
    });
    watch.lastOutput = out;
    return out;
  }

  // ── 9. Contexto informativo (M15_TREND y M5_DIR NO vetan Fase A)
  const h1TrendStr = asStr(h1T?.macro_trend_direction) ?? 'N/A';
  const m15TrendStr = asStr(m15T?.trend_direction) ?? 'LATERAL';
  const m15TrendRelation: 'FAVOR' | 'CONTRA' | 'LATERAL' =
    m15TrendStr === 'ALCISTA'
      ? direction === 'BUY'
        ? 'FAVOR'
        : 'CONTRA'
      : m15TrendStr === 'BAJISTA'
        ? direction === 'SELL'
          ? 'FAVOR'
          : 'CONTRA'
        : 'LATERAL';

  const m5Dir = normalizeSimpleDir(dOp?.direction);
  const m5DirRelation: 'FAVOR' | 'CONTRA' | 'NEUTRAL' =
    m5Dir === 'BULL'
      ? direction === 'BUY'
        ? 'FAVOR'
        : 'CONTRA'
      : m5Dir === 'BEAR'
        ? direction === 'SELL'
          ? 'FAVOR'
          : 'CONTRA'
        : 'NEUTRAL';

  const m5DirPers = dOp ? asRec(dOp.directional_persistence) : null;
  const m5DirStr = dOp ? asRec(dOp.directional_strength) : null;
  const m5DirEr = m5DirPers ? asNum(m5DirPers.efficiency_ratio) : null;
  const m5DirAdx = m5DirStr ? asNum(m5DirStr.adx) : null;
  const h1Dir = normalizeSimpleDir(dMac?.direction);

  if (m15TrendRelation === 'CONTRA') warnings.push('M15_TREND_AGAINST_INFO_ONLY');
  if (m5DirRelation === 'CONTRA') warnings.push('M5_DIR_NOT_TURNED_YET_INFO_ONLY');

  const touchCycleId = watch.touchCycleId;
  const candlesWatched = watch.candlesWatched;

  const groupedWall = buildGroupedWallGeometry({
    direction,
    refPrice: currentPrice,
    wallAhead,
    canal,
    opStruct,
    tacStruct,
    macroStruct,
    breakBufferPips: (cfg.breakBufferAtr * currentAtr) / pip,
    cfg,
    pip,
  });

  const secondWallCandidate = resolveLateralSecondWallCandidate({
    direction,
    wallGeometry: groupedWall,
    excludedOriginZone: defendedZone,
    oppositeLimitZone: direction === 'BUY' ? canal.techoZona : canal.pisoZona,
    opStruct,
    tacStruct,
    macroStruct,
    pip,
  });

  const expansionBreakoutEval = evaluateL01ExpansionBreakout({
    touchCycleId,
    snapshotId,
    direction,
    impulseSideRaw: imp ? imp.impulse_side : null,
    remainingPotentialPipsRaw: imp ? asNum(imp.remaining_potential_pips) : null,
    wallGeometry: groupedWall,
    secondWallCandidate,
    executionCosts: input.execution_costs,
    minInwardSpacePips: cfg.minInwardSpacePips,
    postWallMinExpansionPips: cfg.postWallMinExpansionPips,
    entryForceScore: imp ? asNum(imp.entry_force_score) : null,
    triggerEr: imp ? asNum(imp.efficiency_ratio) : null,
    continuationCapacity: imp ? asNum(imp.continuation_capacity) : null,
    impulseExhausted: exhaustionDetected!,
    m5DirRelation,
    m5DirEr,
    fakeoutProb: fakeoutProb!,
    liquidityTrapRisk: trapRisk!,
  });

  // Vista heredada: veredicto, razones y guía salen exclusivamente de expansionBreakoutEval.
  const breakoutMeta = buildBreakoutMetadata({
    side: candidateSide,
    canal,
    invalidationPrice,
    breakoutPressureAgainst: false,
    wallAhead,
    wallGeometry: groupedWall,
    expansionEvaluation: expansionBreakoutEval,
    atrPips: currentAtr / pip,
    entryForceScore: imp ? asNum(imp.entry_force_score) : null,
    triggerEr: imp ? asNum(imp.efficiency_ratio) : null,
    continuationCapacity: imp ? asNum(imp.continuation_capacity) : null,
    remainingPotentialPips: imp ? asNum(imp.remaining_potential_pips) : null,
    projectedRunPips: imp ? asNum(imp.projected_run_pips) : null,
    microForceScore: td ? asNum(td.micro_force_score) : null,
    microDirectionalScore: dMicro ? asNum(dMicro.micro_directional_score) : null,
    microEr: dMicro ? asNum(dMicro.micro_efficiency_ratio) : null,
    impulseSideRaw: imp ? imp.impulse_side : null,
    m5Dir,
    m5DirEr,
    m5DirAdx,
    h1Dir,
    fakeoutProb: fakeoutProb!,
    liquidityTrapRisk: trapRisk!,
  });

  // Cerrar ciclo tras emitir ENTRY_FOUND (anti-duplicación hasta separación >= rearmSeparationPips)
  moduleState.closed = {
    touchCycleId,
    limitSide: candidateSide,
    episodioId: canal.episodioId,
    linkedEventMemoryId: emMatch?.eventId ?? null,
    awaitingRearmSeparation: true,
  };
  moduleState.watch = null;
  updateGlobal();

  const verdict: L01Verdict =
    candidateSide === 'FLOOR' ? 'DEFENSA_PISO_CONFIRMADA' : 'DEFENSA_TECHO_CONFIRMADA';

  return makeOutput({
    status: 'ENTRY_FOUND',
    verdict,
    entry: {
      direction,
      motivo: 'H1_LIMIT_DEFENSE_INWARD',
      why: `Defensa de ${candidateSide === 'FLOOR' ? 'piso' : 'techo'} H1 (${evidenceSource}) con gatillo y micro hacia el interior; espacio libre=${freeSpacePips}p hasta ${wallAhead.role}.`,
      reference_price: currentPrice,
      touch_cycle_id: touchCycleId,
      channel_context: {
        episodio_id: canal.episodioId,
        estado_regimen: canal.estadoRegimen,
        limit_side: candidateSide,
        limit_zone: defendedZone,
        midpoint: canal.midpoint,
        pct_canal: pctCanal,
        dist_limit_pips: roundPips(distLimitPips),
        dist_midpoint_pips: roundPips(distMidpointPips),
        next_internal_wall_ref: wallAhead.role !== 'MIDPOINT' ? wallAhead.levelRef : null,
        next_internal_wall_dist_pips: wallAhead.role !== 'MIDPOINT' ? freeSpacePips : null,
      },
      rejection_evidence: {
        source: evidenceSource!,
        event_memory_id: emMatch?.eventId ?? null,
        event_memory_bars_ago: emMatch?.barsAgo ?? null,
        candles_watched: candlesWatched,
      },
      context: {
        h1_trend: h1TrendStr,
        h1_direction: h1Dir !== 'N/A' ? h1Dir : null,
        m15_trend_relation: m15TrendRelation,
        m5_dir_relation: m5DirRelation,
        m5_dir_er: m5DirEr,
        micro_state: microState!,
        trigger_fakeout_prob: fakeoutProb!,
      },
      k2_references: {
        invalidation_price: invalidationPrice,
        target_reference_price: wallAhead.edge,
        free_space_pips: freeSpacePips,
        free_inward_space_pips: freeSpacePips,
        limiting_wall_context: wallAhead.timeframe,
        limiting_wall_role: wallAhead.role,
      },
      wall_breakout_metadata: breakoutMeta,
      expansion_breakout_evaluation: expansionBreakoutEval,
    },
    checks,
    warnings,
  });
}

/**
 * Envoltorio idempotente: el mismo snapshotId devuelve exactamente la salida
 * previamente calculada, sin volver a consumir vigilancia ni alterar ciclos.
 */
export function evaluateL01DefensaLimite(
  input: L01DefensaLimiteInput,
  configOverrides: Partial<L01DefensaLimiteConfig> = {},
): NeuronaL01DefensaLimiteOutput {
  const trend = asRec(input.trend_state);
  const operationalM5 = trend ? asRec(trend.operational_m5) : null;
  const snapshotId = asStr(operationalM5?.snapshot_id) ?? asStr(trend?.snapshotId);

  if (
    snapshotId &&
    moduleState.lastGlobalSnapshotId === snapshotId &&
    moduleState.lastGlobalOutput !== null
  ) {
    return moduleState.lastGlobalOutput;
  }

  const output = evaluateL01DefensaLimiteUncached(input, configOverrides);
  if (snapshotId && output.not_applicable_reason !== 'MISSING_CRITICAL_METADATA') {
    moduleState.lastGlobalSnapshotId = snapshotId;
    const currentPrice = operationalM5 ? asNum(operationalM5.current_price) : null;
    if (currentPrice !== null) moduleState.lastGlobalClose = currentPrice;
    moduleState.lastGlobalOutput = output;
  }
  return output;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FASE B — EVALUACIÓN POSTERIOR CAUSAL (EMPIEZA ESTRICTAMENTE EN t + 1)
// ═══════════════════════════════════════════════════════════════════════════════

export function evaluateL01PostEntryPhaseB(input: L01PostEntryPhaseBInput): L01PostEntryPhaseBReport {
  const pip = input.pip_size && input.pip_size > 0 ? input.pip_size : 0.0001;
  const isBuy = input.direction === 'BUY';
  const closes = input.subsequent_closes.filter((c) => typeof c === 'number' && Number.isFinite(c));

  const calcHorizon = (horizon: number): { mfe: number | null; mae: number | null } => {
    if (closes.length === 0) return { mfe: null, mae: null };
    const slice = closes.slice(0, horizon);
    let maxFav = 0;
    let maxAdv = 0;
    for (const p of slice) {
      const fav = ((isBuy ? p - input.reference_price : input.reference_price - p) / pip);
      const adv = ((isBuy ? input.reference_price - p : p - input.reference_price) / pip);
      if (fav > maxFav) maxFav = fav;
      if (adv > maxAdv) maxAdv = adv;
    }
    return { mfe: roundPips(maxFav), mae: roundPips(maxAdv) };
  };

  const h6 = calcHorizon(6);
  const h12 = calcHorizon(12);
  let reachedMidpoint = false;
  let localInvalidated = false;

  // La geometría es obligatoria en el contrato; esta validación protege también llamadas JS sin tipado.
  const wall = input.wall_geometry as
    | Pick<L01GroupedWallGeometry, 'near_edge' | 'far_edge' | 'break_buffer_pips'>
    | undefined;
  const geometryValid =
    wall !== undefined &&
    Number.isFinite(wall.near_edge) && wall.near_edge > 0 &&
    Number.isFinite(wall.far_edge) && wall.far_edge > 0 &&
    Number.isFinite(wall.break_buffer_pips) && wall.break_buffer_pips >= 0 &&
    (isBuy ? wall.far_edge >= wall.near_edge : wall.far_edge <= wall.near_edge);

  const acceptReqRaw = input.acceptance_closes_required ?? 2;
  const acceptReq = Number.isFinite(acceptReqRaw) ? Math.max(1, Math.floor(acceptReqRaw)) : 2;
  const postWallMinRaw = input.post_wall_min_expansion_pips ?? 5.0;
  const postWallMinPips = Number.isFinite(postWallMinRaw) && postWallMinRaw >= 0 ? postWallMinRaw : 5.0;
  const hasRealCost =
    typeof input.total_cost_pips === 'number' &&
    Number.isFinite(input.total_cost_pips) &&
    input.total_cost_pips >= 0;
  const costDeduction = hasRealCost ? input.total_cost_pips! : 0;

  let reachedNearEdge = false;
  let enteredZone = false;
  let clearedFarEdge = false;
  let acceptanceClosesBeyond = 0;
  let currentStreakBeyond = 0;
  let retestObserved = false;
  let retestConfirmed = false;
  let maxPostWallPips = 0;
  let failedAfterClearCount = 0;
  let rejectedWithoutClearCount = 0;
  let phase: 'IDLE' | 'PRE_CLEAR' | 'CLEARED' = 'IDLE';
  let latestAttemptState: L01BreakoutAttemptState = 'SIN_INTENTO';
  let attemptCount = 0;
  let continuityAchieved = false;

  for (const p of closes) {
    if (isBuy) {
      if (p < input.invalidation_price) localInvalidated = true;
      if (p >= input.midpoint) reachedMidpoint = true;
    } else {
      if (p > input.invalidation_price) localInvalidated = true;
      if (p <= input.midpoint) reachedMidpoint = true;
    }
    if (!geometryValid || !wall) continue;

    const near = wall.near_edge;
    const far = wall.far_edge;
    const bufferPrice = wall.break_buffer_pips * pip;
    const touchedNear = isBuy ? p >= near : p <= near;
    // La igualdad en near_edge es PRUEBA; entrar en la zona exige penetración estricta.
    const inWallZone = isBuy ? p > near && p <= far : p < near && p >= far;
    const beyondFarWithBuffer = isBuy ? p > far + bufferPrice : p < far - bufferPrice;
    const inRetestBandOutsideZone = isBuy
      ? p >= far && p <= far + bufferPrice
      : p <= far && p >= far - bufferPrice;
    const reenteredWallZone = isBuy ? p < far : p > far;

    if (touchedNear) reachedNearEdge = true;
    if (inWallZone) enteredZone = true;

    if (phase === 'IDLE') {
      if (inWallZone) {
        attemptCount += 1;
        continuityAchieved = false;
        phase = 'PRE_CLEAR';
        latestAttemptState = 'INTENTO_EN_ZONA';
      } else if (beyondFarWithBuffer) {
        attemptCount += 1;
        continuityAchieved = false;
        phase = 'CLEARED';
        clearedFarEdge = true;
        currentStreakBeyond = 1;
        acceptanceClosesBeyond = 1;
        const clearPostPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (clearPostPips > maxPostWallPips) maxPostWallPips = clearPostPips;
        latestAttemptState = acceptReq <= 1 ? 'ACEPTADA' : 'ZONA_SUPERADA';
      }
    } else if (phase === 'PRE_CLEAR') {
      if (beyondFarWithBuffer) {
        phase = 'CLEARED';
        clearedFarEdge = true;
        currentStreakBeyond = 1;
        acceptanceClosesBeyond = 1;
        const clearPostPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (clearPostPips > maxPostWallPips) maxPostWallPips = clearPostPips;
        latestAttemptState = acceptReq <= 1 ? 'ACEPTADA' : 'ZONA_SUPERADA';
      } else if ((touchedNear || enteredZone) && !inWallZone && (isBuy ? p < near : p > near)) {
        rejectedWithoutClearCount += 1;
        latestAttemptState = 'RECHAZADA_ANTES_DE_SUPERAR';
        phase = 'IDLE';
      } else {
        latestAttemptState = 'INTENTO_EN_ZONA';
      }
    } else {
      // Después de clear: los cierres que vuelven al buffer son retest; reentrar en la zona es fallo.
      if (beyondFarWithBuffer) {
        currentStreakBeyond += 1;
        acceptanceClosesBeyond = currentStreakBeyond;
        if (latestAttemptState === 'RETEST_PENDIENTE') {
          retestConfirmed = true;
          latestAttemptState = 'RETEST_CONFIRMADO';
        }
        if (currentStreakBeyond >= acceptReq) {
          latestAttemptState = continuityAchieved ? 'CONTINUIDAD_POSTERIOR' : 'ACEPTADA';
        }

        const postPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (postPips > maxPostWallPips) maxPostWallPips = postPips;

        // Continuidad solo después de que una vela anterior haya completado aceptación.
        if (
          !continuityAchieved &&
          latestAttemptState === 'ACEPTADA' &&
          currentStreakBeyond > acceptReq &&
          postPips > postWallMinPips &&
          hasRealCost
        ) {
          continuityAchieved = true;
          latestAttemptState = 'CONTINUIDAD_POSTERIOR';
        }
      } else if (inRetestBandOutsideZone) {
        retestObserved = true;
        currentStreakBeyond = 0;
        acceptanceClosesBeyond = 0;
        latestAttemptState = 'RETEST_PENDIENTE';
      } else if (reenteredWallZone) {
        failedAfterClearCount += 1;
        currentStreakBeyond = 0;
        acceptanceClosesBeyond = 0;
        latestAttemptState = 'FALLIDA_DESPUES_DE_SUPERAR';
        phase = 'IDLE';
      }
    }
  }

  const latestFailedAfterClear = latestAttemptState === 'FALLIDA_DESPUES_DE_SUPERAR';
  const latestRejectedWithoutClear = latestAttemptState === 'RECHAZADA_ANTES_DE_SUPERAR';
  let monitoringState: L01BreakoutMonitoringState = 'NO_EVALUABLE_SIN_GEOMETRIA';

  if (geometryValid) {
    if (latestFailedAfterClear) monitoringState = 'RUPTURA_FALLIDA';
    else if (continuityAchieved || latestAttemptState === 'CONTINUIDAD_POSTERIOR') monitoringState = 'CONTINUIDAD_POSTERIOR';
    else if (latestAttemptState === 'ACEPTADA') monitoringState = 'RUPTURA_ACEPTADA';
    else if (latestAttemptState === 'RETEST_PENDIENTE') monitoringState = 'RETEST_PENDIENTE';
    else if (latestAttemptState === 'RETEST_CONFIRMADO') monitoringState = 'RETEST_CONFIRMADO';
    else if (latestAttemptState === 'ZONA_SUPERADA') monitoringState = 'ZONA_SUPERADA';
    else if (latestRejectedWithoutClear) monitoringState = 'INTENTO_RECHAZADO';
    else if (latestAttemptState === 'INTENTO_EN_ZONA') monitoringState = 'INTENTO_DE_RUPTURA';
    else if (reachedNearEdge) monitoringState = 'PRUEBA_DE_ZONA';
    else monitoringState = 'APROXIMACION';
  }

  const macroBroken = input.macro_regime_state === 'REGIMEN_TENDENCIAL';
  let resolution: L01PostEntryPhaseBReport['resolution'] = 'EN_CURSO';
  if (macroBroken) resolution = 'SALIDA_MACRO_CANAL';
  else if (localInvalidated) resolution = 'RECHAZO_INVALIDADO';
  else if (!geometryValid) resolution = 'NO_EVALUABLE_GEOMETRIA';
  else if (latestFailedAfterClear) resolution = 'RUPTURA_FALLIDA';
  else if (
    latestAttemptState === 'ACEPTADA' ||
    latestAttemptState === 'CONTINUIDAD_POSTERIOR'
  ) resolution = 'MURO_SUPERADO';

  const wallZoneCleared = geometryValid && clearedFarEdge;

  return {
    touch_cycle_id: input.touch_cycle_id,
    direction: input.direction,
    reference_price: input.reference_price,
    entry_snapshot_id: input.entry_snapshot_id,
    bars_observed_after_entry: closes.length,
    measurement_basis: 'CLOSE_ONLY',
    mfe_6_pips: h6.mfe,
    mae_6_pips: h6.mae,
    mfe_12_pips: h12.mfe,
    mae_12_pips: h12.mae,
    wall_zone_cleared: wallZoneCleared,
    reached_target_wall_ahead: wallZoneCleared,
    reached_midpoint: reachedMidpoint,
    m5_dir_aligned_later: Boolean(input.m5_dir_aligned_later),
    local_rebound_invalidated: localInvalidated,
    macro_channel_broken: macroBroken,
    post_wall_cost_basis: hasRealCost ? 'NET_WITH_COSTS' : 'GROSS_NO_COSTS',
    breakout_monitoring_state: monitoringState,
    continuation_assessment: {
      reached_near_edge: reachedNearEdge,
      entered_zone: enteredZone,
      cleared_far_edge_with_buffer: wallZoneCleared,
      acceptance_closes_beyond: acceptanceClosesBeyond,
      retest_observed: retestObserved,
      max_post_wall_pips: roundPips(maxPostWallPips),
      failed_after_clear: failedAfterClearCount > 0,
      rejected_without_clear: rejectedWithoutClearCount > 0,
      attempt_count: attemptCount,
      rejected_attempt_count: rejectedWithoutClearCount,
      failed_after_clear_count: failedAfterClearCount,
      latest_attempt_state: latestAttemptState,
      retest_confirmed: retestConfirmed,
      current_acceptance_streak: currentStreakBeyond,
    },
    resolution,
  };
}
