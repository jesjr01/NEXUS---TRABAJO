/**
 * OperationalPullbackCluster.ts — NEXUS C4 — M5
 *
 * Pullback detector: consumes raw C2/C3 predictions and the same-timeframe
 * protected-trend reference. It does not consume C5 orchestrator output.
 *
 * Core sources:
 *   - math_basic_geometry_v1: candles, confirmed pivots, current_atr.
 *   - OperationalTrendCluster: trend_direction and protected HL/LH.
 * Supporting sources:
 *   - math_basic_sr_v2: destination zones (SUPPORT in bullish trend,
 *     RESISTANCE in bearish trend).
 *   - math_basic_market_structure_v2: fresh CHOCH/BOS evidence.
 * Optional sources:
 *   - math_basic_efficiency_v1, math_kalman_trend_v2,
 *     math_momentum_inertia_v1.
 *
 * Excluded: Z-Score, Bollinger, GARCH, Order Flow Imbalance and tick volume.
 *
 * NULL semantics:
 *   - null means the required geometry/trend/candle contract is absent,
 *     corrupted, or snapshot-inconsistent, so a valid analysis is impossible.
 *   - a valid analysis with no pullback always returns NO_PULLBACK_DETECTED.
 *
 * Memory is internal RAM, advanced once per new closed candle/snapshot.
 */

export type OperationalPullbackTrendDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type OperationalPullbackDirection = 'ALCISTA' | 'BAJISTA';
export type OperationalPullbackPhase =
  | 'PENDING'
  | 'DETECTED'
  | 'DEVELOPING'
  | 'AT_DESTINATION'
  | 'COMPLETED'
  | 'INVALIDATED'
  | 'EXPIRED';

export type OperationalPullbackStatus =
  | 'NO_PULLBACK_DETECTED'
  | 'PULLBACK_PENDING'
  | 'PULLBACK_DETECTED'
  | 'PULLBACK_DEVELOPING'
  | 'PULLBACK_AT_DESTINATION'
  | 'PULLBACK_COMPLETED'
  | 'PULLBACK_INVALIDATED'
  | 'PULLBACK_EXPIRED';

export type OperationalPullbackNoEventReason =
  | 'NO_DIRECTIONAL_TREND'
  | 'NO_CONFIRMED_IMPULSE'
  | 'NO_COUNTERTREND_MOVEMENT'
  | 'PROTECTED_LEVEL_ALREADY_BROKEN';

export type OperationalPullbackInvalidationReason =
  | 'PROTECTED_LEVEL_BROKEN'
  | 'STRUCTURAL_CONFLICT';

export interface OperationalPullbackCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  time: number;
}

export interface OperationalPullbackGeometryCandle {
  index: number;
  type: 'BULLISH' | 'BEARISH' | 'DOJI';
  body_size: number;
  upper_wick: number;
  lower_wick: number;
  total_range: number;
}

export interface OperationalPullbackPivot {
  type: 'FLOOR' | 'CEILING';
  price: number;
  candle_index: number;
  confirmed_at_index: number;
  time: number;
}

export interface OperationalPullbackGeometry {
  candles: OperationalPullbackGeometryCandle[];
  pivots: OperationalPullbackPivot[];
  current_atr: number;
}

export interface OperationalPullbackTrendReference {
  snapshot_id: string;
  timeframe: 'M5';
  trend_direction: OperationalPullbackTrendDirection;
  geometry_history: {
    last_protected_floor: number | null;
    last_protected_ceiling: number | null;
  };
}

export interface OperationalPullbackSRLevel {
  level_ref: string;
  type: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zone_low: number;
  zone_high: number;
  status: 'ACTIVE' | 'TESTED' | 'BROKEN' | 'INDETERMINATE';
  last_pivot_timestamp?: number | null;
  last_interaction_timestamp?: number | null;
  strength?: number;
  touches?: number;
  rejections?: number;
}

export interface OperationalPullbackOriginZone {
  availability: 'IDENTIFIED' | 'NOT_IDENTIFIED';
  zone_ref: string | 'NONE';
  type: 'RESISTANCE' | 'SUPPORT' | 'NONE';
  lower: number | null;
  upper: number | null;
  price: number | null;
}

export interface OperationalPullbackDestination {
  availability: 'IDENTIFIED' | 'NOT_IDENTIFIED';
  zone_ref: string | 'NONE';
  type: 'SUPPORT' | 'RESISTANCE' | 'NONE';
  lower: number | null;
  upper: number | null;
  price: number | null;
  distance_pips: number | null;
  interaction:
    | 'NOT_REACHED'
    | 'APPROACHING'
    | 'TOUCHED'
    | 'REJECTED'
    | 'NOT_APPLICABLE';
}

export interface OperationalPullbackEvidence {
  geometry: {
    impulse_identified: boolean;
    countertrend_movement_identified: boolean;
    confirmed_corrective_pivot_identified: boolean;
    continuation_rebreak: boolean;
  };
  destination: {
    zone_identified: boolean;
    zone_interaction: boolean;
    rejection: boolean;
  };
  structure: {
    protected_level_intact: boolean;
    choch_against_trend: boolean;
    bos_with_trend: boolean;
  };
  efficiency: {
    availability: 'AVAILABLE' | 'UNAVAILABLE';
    efficiency_ratio: number | null;
    directional_consistency_score: number | null;
    trend_quality_index: number | null;
  };
  kalman: {
    availability: 'AVAILABLE' | 'UNAVAILABLE';
    velocity: number | null;
    acceleration: number | null;
  };
  momentum_inertia: {
    availability: 'AVAILABLE' | 'UNAVAILABLE';
    inertia_strength_score: number | null;
    velocity_pips_per_bar: number | null;
    max_pullback_pct: number | null;
    is_quality_impulse: boolean | null;
    is_degraded: boolean | null;
  };
}

export interface OperationalPullbackEvent {
  exists: true;
  event_id: string;
  phase: OperationalPullbackPhase;
  trend_direction: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>;
  pullback_direction: OperationalPullbackDirection;
  impulse: {
    origin_pivot_type: 'FLOOR' | 'CEILING';
    origin_price: number;
    origin_timestamp: number;
    origin_index: number;
    start_price: number;
    start_timestamp: number;
    impulse_range: number;
    impulse_range_pips: number;
  };
  origin_zone: OperationalPullbackOriginZone;
  retracement: {
    current_extreme_price: number;
    current_extreme_timestamp: number;
    depth_price: number;
    depth_pips: number;
    depth_atr: number;
    depth_percent_of_impulse: number;
  };
  destination_zone: OperationalPullbackDestination;
  protected_level: {
    type: 'HL' | 'LH';
    price: number;
    status: 'INTACT' | 'BROKEN';
    break_timestamp: number | null;
  };
  first_detected_at: number;
  last_updated_at: number;
  candles_tracked: number;
  evidence: OperationalPullbackEvidence;
  invalidation_reason: OperationalPullbackInvalidationReason | 'NONE';
  resolution_reason: string;
}

export interface OperationalPullbackNoEvent {
  exists: false;
  event_id: 'NONE';
  phase: 'NONE';
  reason: OperationalPullbackNoEventReason;
}

export interface OperationalPullbackSourceStatus {
  geometry: 'VALID';
  trend_reference: 'VALID';
  support_resistance: 'AVAILABLE_WITH_LEVELS' | 'AVAILABLE_EMPTY' | 'UNAVAILABLE';
  market_structure: 'AVAILABLE' | 'UNAVAILABLE';
  efficiency: 'AVAILABLE' | 'UNAVAILABLE';
  kalman: 'AVAILABLE' | 'UNAVAILABLE';
  momentum_inertia: 'AVAILABLE' | 'UNAVAILABLE';
}

export interface OperationalPullbackClusterOutput {
  cluster_id: 'OPERATIONAL_PULLBACK_CLUSTER';
  snapshot_id: string;
  timestamp: number;
  timeframe: 'M5';
  analysis_status: 'ANALYZED';
  status: OperationalPullbackStatus;
  pullback_detected: boolean;
  new_event_detected: boolean;
  event_active: boolean;
  event_resolved: boolean;
  pullback_event: OperationalPullbackEvent | OperationalPullbackNoEvent;
  source_status: OperationalPullbackSourceStatus;
  warnings: string[];
}

export interface OperationalPullbackClusterConfig {
  /** Initial threshold; requires historical calibration. */
  min_retracement_atr: number;
  /** Initial distance used only to label a zone as APPROACHING. */
  destination_proximity_atr: number;
  /** Initial maximum closed candles before EXPIRED. */
  max_tracking_candles: number;
  /** Number of resolved events retained in RAM for duplicate/rearm control. */
  max_resolved_events: number;
}

export const OperationalPULLBACK_DEFAULT_CONFIG: Readonly<OperationalPullbackClusterConfig> = Object.freeze({
  min_retracement_atr: 0.15,
  destination_proximity_atr: 0.15,
  max_tracking_candles: 12,
  max_resolved_events: 50,
});

interface OperationalPullbackMotorEvidence {
  efficiency: { availability: 'AVAILABLE' | 'UNAVAILABLE'; efficiency_ratio: number | null; directional_consistency_score: number | null; trend_quality_index: number | null };
  kalman: { availability: 'AVAILABLE' | 'UNAVAILABLE'; velocity: number | null; acceleration: number | null };
  momentum_inertia: { availability: 'AVAILABLE' | 'UNAVAILABLE'; inertia_strength_score: number | null; velocity_pips_per_bar: number | null; max_pullback_pct: number | null; is_quality_impulse: boolean | null; is_degraded: boolean | null };
}

interface OperationalPullbackEventMemory extends OperationalPullbackEvent {
  timeframe: 'M5';
  last_snapshot_id: string;
  detection_emitted: boolean;
  origin_pivot_price: number;
  /** Internal-only candle that established the current pullback extreme. */
  extreme_candle?: OperationalPullbackCandle;
  destination_level: OperationalPullbackSRLevel | null;
  evidence_history: Array<{ timestamp: number; snapshot_id: string; depth_pips: number; depth_atr: number; close: number; phase: OperationalPullbackPhase }>;
  last_choch_events: string[];
  last_bos_events: string[];
}

export interface OperationalPullbackClusterMemory {
  version: 1;
  active_events: Record<string, OperationalPullbackEventMemory>;
  resolved_events: OperationalPullbackEventMemory[];
  last_snapshot_by_timeframe: Partial<Record<'M5', string>>;
  last_timestamp_by_timeframe: Partial<Record<'M5', number>>;
  last_output_by_timeframe: Partial<Record<'M5', OperationalPullbackClusterOutput>>;
  last_structural_events_by_timeframe: Partial<Record<'M5', { choch: string[]; bos: string[] }>>;
  sequence: number;
}

export interface OperationalPullbackEvaluationContext {
  snapshotId: string;
  timeframe: 'M5';
  timestamp: number;
  candleClosed: boolean;
  candle: OperationalPullbackCandle | null;
  trendReference: OperationalPullbackTrendReference | null | undefined;
}

export interface OperationalPullbackClusterResult {
  output: OperationalPullbackClusterOutput | null;
  nextMemory: OperationalPullbackClusterMemory;
}

const PIP_SIZE_EURUSD = 0.0001;
const TERMINAL_PHASES: readonly OperationalPullbackPhase[] = ['COMPLETED', 'INVALIDATED', 'EXPIRED'];

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readMetadata(prediction: unknown): Record<string, any> | null {
  if (!isRecord(prediction) || !isRecord(prediction.metadata)) return null;
  return prediction.metadata;
}

function cloneEvent(event: OperationalPullbackEventMemory): OperationalPullbackEventMemory {
  return {
    ...event,
    impulse: { ...event.impulse },
    retracement: { ...event.retracement },
    destination_zone: { ...event.destination_zone },
    origin_zone: { ...event.origin_zone },
    protected_level: { ...event.protected_level },
    evidence: {
      geometry: { ...event.evidence.geometry },
      destination: { ...event.evidence.destination },
      structure: { ...event.evidence.structure },
      efficiency: { ...event.evidence.efficiency },
      kalman: { ...event.evidence.kalman },
      momentum_inertia: { ...event.evidence.momentum_inertia },
    },
    extreme_candle: event.extreme_candle ? { ...event.extreme_candle } : undefined,
    destination_level: event.destination_level ? { ...event.destination_level } : null,
    evidence_history: event.evidence_history.map(item => ({ ...item })),
    last_choch_events: [...event.last_choch_events],
    last_bos_events: [...event.last_bos_events],
  };
}

function cloneMemory(memory: OperationalPullbackClusterMemory): OperationalPullbackClusterMemory {
  return {
    version: 1,
    active_events: Object.fromEntries(Object.entries(memory.active_events).map(([key, event]) => [key, cloneEvent(event)])),
    resolved_events: memory.resolved_events.map(cloneEvent),
    last_snapshot_by_timeframe: { ...memory.last_snapshot_by_timeframe },
    last_timestamp_by_timeframe: { ...memory.last_timestamp_by_timeframe },
    last_output_by_timeframe: memory.last_output_by_timeframe ? { ...memory.last_output_by_timeframe } : {},
    last_structural_events_by_timeframe: memory.last_structural_events_by_timeframe?.['M5']
      ? { 'M5': {
          choch: [...memory.last_structural_events_by_timeframe['M5']!.choch],
          bos: [...memory.last_structural_events_by_timeframe['M5']!.bos],
        } }
      : {},
    sequence: memory.sequence,
  };
}

export function createOperationalPullbackClusterMemory(): OperationalPullbackClusterMemory {
  return {
    version: 1,
    active_events: {},
    resolved_events: [],
    last_snapshot_by_timeframe: {},
    last_timestamp_by_timeframe: {},
    last_output_by_timeframe: {},
    last_structural_events_by_timeframe: {},
    sequence: 0,
  };
}

function validateGeometry(raw: unknown): raw is OperationalPullbackGeometry {
  if (!isRecord(raw) || !Array.isArray(raw.candles) || !Array.isArray(raw.pivots) || !finite(raw.current_atr) || raw.current_atr <= 0) return false;
  if (raw.candles.length < 1) return false;
  for (const candle of raw.candles) {
    if (!isRecord(candle) || !finite(candle.index) || !Number.isInteger(candle.index) ||
      !['BULLISH', 'BEARISH', 'DOJI'].includes(candle.type) ||
      !finite(candle.body_size) || candle.body_size < 0 ||
      !finite(candle.upper_wick) || candle.upper_wick < 0 ||
      !finite(candle.lower_wick) || candle.lower_wick < 0 ||
      !finite(candle.total_range) || candle.total_range < 0) return false;
  }
  for (const pivot of raw.pivots) {
    if (!isRecord(pivot) || !['FLOOR', 'CEILING'].includes(pivot.type) ||
      !finite(pivot.price) || pivot.price <= 0 ||
      !finite(pivot.candle_index) || !Number.isInteger(pivot.candle_index) ||
      !finite(pivot.confirmed_at_index) || !Number.isInteger(pivot.confirmed_at_index) ||
      !finite(pivot.time) || pivot.time <= 0) return false;
  }
  return true;
}

function validateCandle(candle: unknown, timestamp: number): candle is OperationalPullbackCandle {
  if (!isRecord(candle)) return false;
  return finite(candle.open) && candle.open > 0 &&
    finite(candle.high) && candle.high > 0 &&
    finite(candle.low) && candle.low > 0 &&
    finite(candle.close) && candle.close > 0 &&
    finite(candle.time) && candle.time === timestamp &&
    candle.high >= Math.max(candle.open, candle.close, candle.low) &&
    candle.low <= Math.min(candle.open, candle.close, candle.high);
}

function validateTrendReference(
  reference: unknown,
  snapshotId: string,
): reference is OperationalPullbackTrendReference {
  if (!isRecord(reference) || reference.snapshot_id !== snapshotId || reference.timeframe !== 'M5') return false;
  if (!['ALCISTA', 'BAJISTA', 'LATERAL'].includes(reference.trend_direction)) return false;
  if (!isRecord(reference.geometry_history)) return false;
  const floor = reference.geometry_history.last_protected_floor;
  const ceiling = reference.geometry_history.last_protected_ceiling;
  if (floor !== null && !finite(floor)) return false;
  if (ceiling !== null && !finite(ceiling)) return false;
  if (reference.trend_direction === 'ALCISTA' && (!finite(floor) || floor <= 0)) return false;
  if (reference.trend_direction === 'BAJISTA' && (!finite(ceiling) || ceiling <= 0)) return false;
  return true;
}

function mapSrLevels(meta: Record<string, any> | null): { levels: OperationalPullbackSRLevel[]; source: OperationalPullbackSourceStatus['support_resistance'] } {
  if (!meta || !Array.isArray(meta.support_levels) || !Array.isArray(meta.resistance_levels)) {
    return { levels: [], source: 'UNAVAILABLE' };
  }
  const rawLevels = [...meta.support_levels, ...meta.resistance_levels];
  const levels: OperationalPullbackSRLevel[] = [];
  for (const raw of [...meta.support_levels, ...meta.resistance_levels]) {
    if (!isRecord(raw) || typeof raw.level_ref !== 'string' || raw.level_ref.trim() === '' ||
      (raw.type !== 'SUPPORT' && raw.type !== 'RESISTANCE') ||
      !finite(raw.price) || raw.price <= 0 || !finite(raw.zone_low) || !finite(raw.zone_high) ||
      raw.zone_low > raw.zone_high ||
      !['ACTIVE', 'TESTED', 'BROKEN', 'INDETERMINATE'].includes(raw.status)) continue;
    levels.push({
      level_ref: raw.level_ref,
      type: raw.type,
      price: raw.price,
      zone_low: raw.zone_low,
      zone_high: raw.zone_high,
      status: raw.status,
      last_pivot_timestamp: finite(raw.last_pivot_timestamp) ? raw.last_pivot_timestamp : null,
      last_interaction_timestamp: finite(raw.last_interaction_timestamp) ? raw.last_interaction_timestamp : null,
      strength: finite(raw.strength) ? raw.strength : undefined,
      touches: finite(raw.touches) ? raw.touches : undefined,
      rejections: finite(raw.rejections) ? raw.rejections : undefined,
    });
  }
  const allEntriesValid = levels.length === rawLevels.length;
  const source = rawLevels.length === 0
    ? 'AVAILABLE_EMPTY'
    : allEntriesValid
      ? 'AVAILABLE_WITH_LEVELS'
      : 'UNAVAILABLE';
  return { levels, source };
}

function freshStructuralEvents(
  meta: Record<string, any> | null,
  previous: { choch: string[]; bos: string[] },
): { choch: string[]; bos: string[]; available: boolean } {
  if (!meta || !Array.isArray(meta.CHOCH_events) || !Array.isArray(meta.BOS_events)) {
    return { choch: [], bos: [], available: false };
  }
  const choch = meta.CHOCH_events.filter((x: unknown): x is string => typeof x === 'string');
  const bos = meta.BOS_events.filter((x: unknown): x is string => typeof x === 'string');
  return {
    choch: choch.filter((event: string) => !previous.choch.includes(event)),
    bos: bos.filter((event: string) => !previous.bos.includes(event)),
    available: true,
  };
}

function readOptionalEvidence(predictions: Record<string, unknown>): OperationalPullbackMotorEvidence {
  const efficiency = readMetadata(predictions['math_basic_efficiency_v1']);
  const kalman = readMetadata(predictions['math_kalman_trend_v2']);
  const momentum = readMetadata(predictions['math_momentum_inertia_v1']);

  const efficiencyValid = !!efficiency && finite(efficiency.efficiency_ratio) &&
    finite(efficiency.directional_consistency_score) && finite(efficiency.trend_quality_index);
  const kalmanValid = !!kalman && finite(kalman.velocity) && finite(kalman.acceleration);
  const momentumValid = !!momentum && finite(momentum.inertia_strength_score) &&
    finite(momentum.velocity_pips_per_bar) && finite(momentum.quality_checks?.max_pullback_pct) &&
    typeof momentum.is_quality_impulse === 'boolean' && typeof momentum.is_degraded === 'boolean';

  return {
    efficiency: {
      availability: efficiencyValid ? 'AVAILABLE' : 'UNAVAILABLE',
      efficiency_ratio: efficiencyValid ? efficiency!.efficiency_ratio : null,
      directional_consistency_score: efficiencyValid ? efficiency!.directional_consistency_score : null,
      trend_quality_index: efficiencyValid ? efficiency!.trend_quality_index : null,
    },
    kalman: {
      availability: kalmanValid ? 'AVAILABLE' : 'UNAVAILABLE',
      velocity: kalmanValid ? kalman!.velocity : null,
      acceleration: kalmanValid ? kalman!.acceleration : null,
    },
    momentum_inertia: {
      availability: momentumValid ? 'AVAILABLE' : 'UNAVAILABLE',
      inertia_strength_score: momentumValid ? momentum!.inertia_strength_score : null,
      velocity_pips_per_bar: momentumValid ? momentum!.velocity_pips_per_bar : null,
      max_pullback_pct: momentumValid ? momentum!.quality_checks.max_pullback_pct : null,
      is_quality_impulse: momentumValid ? momentum!.is_quality_impulse : null,
      is_degraded: momentumValid ? momentum!.is_degraded : null,
    },
  };
}

function findImpulse(
  pivots: OperationalPullbackPivot[],
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
  currentIndex: number,
): { origin: OperationalPullbackPivot; start: OperationalPullbackPivot } | null {
  const confirmed = pivots
    .filter(p => p.confirmed_at_index <= currentIndex && p.candle_index < currentIndex)
    .sort((a, b) => a.candle_index - b.candle_index);

  const expectedOrigin = trend === 'ALCISTA' ? 'CEILING' : 'FLOOR';
  const expectedStart = trend === 'ALCISTA' ? 'FLOOR' : 'CEILING';

  for (let i = confirmed.length - 1; i >= 0; i--) {
    const origin = confirmed[i];
    if (origin.type !== expectedOrigin) continue;

    // First locate the preceding same-direction pivot. The impulse start
    // must be the opposing pivot formed after that pivot, not an older one
    // that would incorrectly pair a recent correction with a stale impulse.
    let previousOriginIndex = -1;
    for (let j = i - 1; j >= 0; j--) {
      if (confirmed[j].type === expectedOrigin) {
        previousOriginIndex = j;
        break;
      }
    }

    let startIndex = -1;
    for (let j = i - 1; j > previousOriginIndex; j--) {
      if (confirmed[j].type === expectedStart) {
        startIndex = j;
        break;
      }
    }
    if (startIndex < 0) continue;

    const start = confirmed[startIndex];
    const impulseRange = trend === 'ALCISTA'
      ? origin.price - start.price
      : start.price - origin.price;
    if (impulseRange <= 0) continue;

    if (previousOriginIndex >= 0) {
      const previousOrigin = confirmed[previousOriginIndex];
      const originProgress = trend === 'ALCISTA'
        ? origin.price > previousOrigin.price
        : origin.price < previousOrigin.price;
      if (!originProgress) continue;

      let previousStartIndex = -1;
      for (let j = previousOriginIndex - 1; j >= 0; j--) {
        if (confirmed[j].type === expectedStart) {
          previousStartIndex = j;
          break;
        }
      }
      if (previousStartIndex >= 0) {
        const previousStart = confirmed[previousStartIndex];
        const startProgress = trend === 'ALCISTA'
          ? start.price > previousStart.price
          : start.price < previousStart.price;
        if (!startProgress) continue;
      }
    }

    return { origin, start };
  }
  return null;
}

function selectOriginZone(
  levels: OperationalPullbackSRLevel[],
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
  originPrice: number,
  atr: number,
  proximityAtr: number,
): OperationalPullbackOriginZone {
  const wanted = trend === 'ALCISTA' ? 'RESISTANCE' : 'SUPPORT';
  const candidates = levels.filter(level => level.type === wanted &&
    (level.status === 'ACTIVE' || level.status === 'TESTED'));
  candidates.sort((a, b) => {
    const da = originPrice < a.zone_low ? a.zone_low - originPrice
      : originPrice > a.zone_high ? originPrice - a.zone_high : 0;
    const db = originPrice < b.zone_low ? b.zone_low - originPrice
      : originPrice > b.zone_high ? originPrice - b.zone_high : 0;
    return da - db;
  });
  const level = candidates[0];
  if (!level) return { availability: 'NOT_IDENTIFIED', zone_ref: 'NONE', type: 'NONE', lower: null, upper: null, price: null };
  const distance = originPrice < level.zone_low ? level.zone_low - originPrice
    : originPrice > level.zone_high ? originPrice - level.zone_high : 0;
  if (distance / atr > proximityAtr) return { availability: 'NOT_IDENTIFIED', zone_ref: 'NONE', type: 'NONE', lower: null, upper: null, price: null };
  return { availability: 'IDENTIFIED', zone_ref: level.level_ref, type: level.type,
    lower: level.zone_low, upper: level.zone_high, price: level.price };
}

function selectDestination(
  levels: OperationalPullbackSRLevel[],
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
  originPrice: number,
  protectedPrice: number,
  currentExtreme: number,
): OperationalPullbackSRLevel | null {
  const wanted = trend === 'ALCISTA' ? 'SUPPORT' : 'RESISTANCE';
  const candidates = levels.filter(level =>
    level.type === wanted && (level.status === 'ACTIVE' || level.status === 'TESTED') &&
    (trend === 'ALCISTA'
      ? level.price < originPrice && level.zone_high >= protectedPrice
      : level.price > originPrice && level.zone_low <= protectedPrice),
  );
  candidates.sort((a, b) => {
    const da = currentExtreme < a.zone_low ? a.zone_low - currentExtreme
      : currentExtreme > a.zone_high ? currentExtreme - a.zone_high : 0;
    const db = currentExtreme < b.zone_low ? b.zone_low - currentExtreme
      : currentExtreme > b.zone_high ? currentExtreme - b.zone_high : 0;
    return da - db;
  });
  return candidates[0] ?? null;
}

function destinationState(
  level: OperationalPullbackSRLevel | null,
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
  candle: OperationalPullbackCandle,
  atr: number,
  proximityAtr: number,
): OperationalPullbackDestination {
  if (!level) {
    return {
      availability: 'NOT_IDENTIFIED', zone_ref: 'NONE', type: 'NONE',
      lower: null, upper: null, price: null, distance_pips: null,
      interaction: 'NOT_APPLICABLE',
    };
  }
  const distance = candle.close < level.zone_low ? level.zone_low - candle.close
    : candle.close > level.zone_high ? candle.close - level.zone_high : 0;
  const touched = candle.low <= level.zone_high && candle.high >= level.zone_low;
  const body = Math.abs(candle.close - candle.open);
  const lowerWick = Math.min(candle.open, candle.close) - candle.low;
  const upperWick = candle.high - Math.max(candle.open, candle.close);
  const rejected = touched && (trend === 'ALCISTA'
    ? candle.close > candle.open && lowerWick > body
    : candle.close < candle.open && upperWick > body);
  const interaction = rejected ? 'REJECTED'
    : touched ? 'TOUCHED'
    : distance / atr <= proximityAtr ? 'APPROACHING'
    : 'NOT_REACHED';
  return {
    availability: 'IDENTIFIED',
    zone_ref: level.level_ref,
    type: level.type,
    lower: level.zone_low,
    upper: level.zone_high,
    price: level.price,
    distance_pips: distance / PIP_SIZE_EURUSD,
    interaction,
  };
}

function findCorrectivePivotBreak(
  pivots: OperationalPullbackPivot[],
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
  originTimestamp: number,
  currentIndex: number,
  close: number,
): { pivot: OperationalPullbackPivot | null; confirmed: boolean } {
  const correctionType = trend === 'ALCISTA' ? 'CEILING' : 'FLOOR';
  // Timestamps remain stable when the router rolls its fixed-size window.
  const candidates = pivots.filter(p => p.type === correctionType &&
    p.time > originTimestamp && p.confirmed_at_index <= currentIndex)
    .sort((a, b) => b.time - a.time);
  const pivot = candidates[0] ?? null;
  const confirmed = !!pivot && (trend === 'ALCISTA' ? close > pivot.price : close < pivot.price);
  return { pivot, confirmed };
}

/**
 * Fast M5 continuation confirmation.
 * A closed candle must move in the primary-trend direction and close beyond
 * the real-body boundary of the candle that established the pullback extreme.
 * It uses no intrabar wick crossing and introduces no arbitrary ATR threshold.
 */
function findFastContinuationBreak(
  extremeCandle: OperationalPullbackCandle | undefined,
  currentCandle: OperationalPullbackCandle,
  trend: Exclude<OperationalPullbackTrendDirection, 'LATERAL'>,
): boolean {
  if (!extremeCandle || currentCandle.time <= extremeCandle.time) return false;

  const body = Math.abs(currentCandle.close - currentCandle.open);
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const directionalBodyDominant = body > upperWick && body > lowerWick;
  if (!directionalBodyDominant) return false;

  return trend === 'ALCISTA'
    ? currentCandle.close > currentCandle.open &&
      currentCandle.close > Math.max(extremeCandle.open, extremeCandle.close)
    : currentCandle.close < currentCandle.open &&
      currentCandle.close < Math.min(extremeCandle.open, extremeCandle.close);
}

function buildEvidence(
  impulseIdentified: boolean,
  countertrend: boolean,
  correctionPivotIdentified: boolean,
  continuationBreak: boolean,
  destination: OperationalPullbackDestination,
  protectedIntact: boolean,
  chochAgainstTrend: boolean,
  bosWithTrend: boolean,
  optional: OperationalPullbackMotorEvidence,
): OperationalPullbackEvidence {
  return {
    geometry: {
      impulse_identified: impulseIdentified,
      countertrend_movement_identified: countertrend,
      confirmed_corrective_pivot_identified: correctionPivotIdentified,
      continuation_rebreak: continuationBreak,
    },
    destination: {
      zone_identified: destination.availability === 'IDENTIFIED',
      zone_interaction: destination.interaction === 'TOUCHED' || destination.interaction === 'REJECTED',
      rejection: destination.interaction === 'REJECTED',
    },
    structure: {
      protected_level_intact: protectedIntact,
      choch_against_trend: chochAgainstTrend,
      bos_with_trend: bosWithTrend,
    },
    efficiency: { ...optional.efficiency },
    kalman: { ...optional.kalman },
    momentum_inertia: { ...optional.momentum_inertia },
  };
}

function outputStatus(phase: OperationalPullbackPhase): OperationalPullbackStatus {
  switch (phase) {
    case 'PENDING': return 'PULLBACK_PENDING';
    case 'DETECTED': return 'PULLBACK_DETECTED';
    case 'DEVELOPING': return 'PULLBACK_DEVELOPING';
    case 'AT_DESTINATION': return 'PULLBACK_AT_DESTINATION';
    case 'COMPLETED': return 'PULLBACK_COMPLETED';
    case 'INVALIDATED': return 'PULLBACK_INVALIDATED';
    case 'EXPIRED': return 'PULLBACK_EXPIRED';
  }
}


function noEventOutput(
  snapshotId: string,
  timestamp: number,
  reason: OperationalPullbackNoEventReason,
  sourceStatus: OperationalPullbackSourceStatus,
  warnings: string[],
): OperationalPullbackClusterOutput {
  return {
    cluster_id: 'OPERATIONAL_PULLBACK_CLUSTER', snapshot_id: snapshotId, timestamp,
    timeframe: 'M5', analysis_status: 'ANALYZED',
    status: 'NO_PULLBACK_DETECTED', pullback_detected: false,
    new_event_detected: false, event_active: false, event_resolved: false,
    pullback_event: { exists: false, event_id: 'NONE', phase: 'NONE', reason },
    source_status: sourceStatus, warnings,
  };
}

export class OperationalPullbackCluster {
  public static readonly ID = 'OPERATIONAL_PULLBACK_CLUSTER' as const;
  private readonly config: OperationalPullbackClusterConfig;

  constructor(config: Partial<OperationalPullbackClusterConfig> = {}) {
    this.config = { ...OperationalPULLBACK_DEFAULT_CONFIG, ...config };
    const c = this.config;
    if (!finite(c.min_retracement_atr) || c.min_retracement_atr <= 0 ||
      !finite(c.destination_proximity_atr) || c.destination_proximity_atr < 0 ||
      !Number.isInteger(c.max_tracking_candles) || c.max_tracking_candles < 2 ||
      !Number.isInteger(c.max_resolved_events) || c.max_resolved_events < 1) {
      throw new Error('OPERATIONAL_PULLBACK_CLUSTER_INVALID_CONFIG');
    }
  }

  public evaluate(
    predictions: Record<string, unknown>,
    context: OperationalPullbackEvaluationContext,
    currentMemory: OperationalPullbackClusterMemory,
  ): OperationalPullbackClusterResult {
    if (!context || !isRecord(predictions) ||
      typeof context.snapshotId !== 'string' || context.snapshotId.trim() === '' ||
      context.timeframe !== 'M5' || context.candleClosed !== true ||
      !finite(context.timestamp) || context.timestamp <= 0 ||
      !validateCandle(context.candle, context.timestamp) ||
      !validateTrendReference(context.trendReference, context.snapshotId) ||
      !currentMemory || currentMemory.version !== 1 ||
      !isRecord(currentMemory.active_events) || !Array.isArray(currentMemory.resolved_events) ||
      !isRecord(currentMemory.last_snapshot_by_timeframe)) {
      return { output: null, nextMemory: currentMemory };
    }

    const geometryMeta = readMetadata(predictions['math_basic_geometry_v1']);
    if (!validateGeometry(geometryMeta)) return { output: null, nextMemory: currentMemory };

    const memory = cloneMemory(currentMemory);
    if (memory.last_snapshot_by_timeframe['M5'] === context.snapshotId) {
      return {
        output: memory.last_output_by_timeframe['M5'] ?? null,
        nextMemory: currentMemory,
      };
    }
    const lastTimestamp = memory.last_timestamp_by_timeframe['M5'];
    if (lastTimestamp !== undefined && context.timestamp <= lastTimestamp) {
      return { output: null, nextMemory: currentMemory };
    }

    const srMeta = readMetadata(predictions['math_basic_sr_v2']);
    const sr = mapSrLevels(srMeta);
    const msMeta = readMetadata(predictions['math_basic_market_structure_v2']);
    const previousStructural = memory.last_structural_events_by_timeframe['M5'] ?? { choch: [], bos: [] };
    const structural = freshStructuralEvents(msMeta, previousStructural);
    const optional = readOptionalEvidence(predictions);

    const sourceStatus: OperationalPullbackSourceStatus = {
      geometry: 'VALID',
      trend_reference: 'VALID',
      support_resistance: sr.source,
      market_structure: structural.available ? 'AVAILABLE' : 'UNAVAILABLE',
      efficiency: optional.efficiency.availability,
      kalman: optional.kalman.availability,
      momentum_inertia: optional.momentum_inertia.availability,
    };
    const warnings: string[] = [];
    if (sr.source === 'UNAVAILABLE') warnings.push('SUPPORT_RESISTANCE_METADATA_UNAVAILABLE');
    if (!structural.available) warnings.push('MARKET_STRUCTURE_METADATA_UNAVAILABLE');
    if (optional.efficiency.availability === 'UNAVAILABLE') warnings.push('EFFICIENCY_METADATA_UNAVAILABLE');
    if (optional.kalman.availability === 'UNAVAILABLE') warnings.push('KALMAN_METADATA_UNAVAILABLE');
    if (optional.momentum_inertia.availability === 'UNAVAILABLE') warnings.push('MOMENTUM_INERTIA_METADATA_UNAVAILABLE');

    const trend = context.trendReference.trend_direction;
    const currentIndex = geometryMeta.candles[geometryMeta.candles.length - 1].index;
    const activeEvents = Object.entries(memory.active_events)
      .filter(([, event]) => event.timeframe === 'M5')
      .map(([, event]) => event)
      .sort((a, b) => b.last_updated_at - a.last_updated_at);

    let selected = activeEvents[0] ? cloneEvent(activeEvents[0]) : undefined;
    let newEventDetected = false;
    let terminalEvent: OperationalPullbackEventMemory | undefined;

    // ---------------------------------------------------------------------
    // 1. Continuidad: primero se actualiza un evento guardado en RAM.
    // No depende de que su pivote de origen siga dentro de la ventana móvil.
    // ---------------------------------------------------------------------
    if (selected) {
      selected.last_updated_at = context.timestamp;
      selected.last_snapshot_id = context.snapshotId;
      selected.candles_tracked += 1;

      const activeTrend = trend === 'LATERAL' ? null : trend;
      const storedProtectedBroken = selected.trend_direction === 'ALCISTA'
        ? context.candle.close < selected.protected_level.price
        : context.candle.close > selected.protected_level.price;
      if (storedProtectedBroken) {
        selected.phase = 'INVALIDATED';
        selected.invalidation_reason = 'PROTECTED_LEVEL_BROKEN';
        selected.protected_level.status = 'BROKEN';
        selected.protected_level.break_timestamp = context.timestamp;
        selected.resolution_reason = selected.trend_direction === 'ALCISTA'
          ? 'Cierre por debajo del HL protegido: el movimiento deja de ser un retroceso válido.'
          : 'Cierre por encima del LH protegido: el movimiento deja de ser un retroceso válido.';
      } else if (!activeTrend || selected.trend_direction !== activeTrend) {
        selected.phase = 'INVALIDATED';
        selected.invalidation_reason = 'STRUCTURAL_CONFLICT';
        // A lateral/opposite trend reference is a conflict, not proof that
        // the stored HL/LH price itself was breached by a candle close.
        selected.resolution_reason = 'La tendencia principal dejó de conservar la dirección del evento en seguimiento.';
      } else {
        const previousExtreme = selected.retracement.current_extreme_price;
        const madeNewExtreme = activeTrend === 'ALCISTA'
          ? context.candle.low < previousExtreme
          : context.candle.high > previousExtreme;
        if (madeNewExtreme) {
          selected.retracement.current_extreme_price = activeTrend === 'ALCISTA'
            ? context.candle.low
            : context.candle.high;
          selected.retracement.current_extreme_timestamp = context.timestamp;
          selected.extreme_candle = { ...context.candle };
        } else if (!selected.extreme_candle) {
          // Compatibility with a RAM event created before the internal field existed.
          selected.extreme_candle = { ...context.candle };
        }

        const depth = activeTrend === 'ALCISTA'
          ? selected.impulse.origin_price - selected.retracement.current_extreme_price
          : selected.retracement.current_extreme_price - selected.impulse.origin_price;
        const nonNegativeDepth = Math.max(0, depth);
        selected.retracement.depth_price = nonNegativeDepth;
        selected.retracement.depth_pips = nonNegativeDepth / PIP_SIZE_EURUSD;
        selected.retracement.depth_atr = nonNegativeDepth / geometryMeta.current_atr;
        selected.retracement.depth_percent_of_impulse = selected.impulse.impulse_range > 0
          ? (nonNegativeDepth / selected.impulse.impulse_range) * 100
          : 0;

        const storedDestination = selected.destination_level;
        const latestStoredDestination = storedDestination
          ? sr.levels.find(level => level.level_ref === storedDestination.level_ref) ?? storedDestination
          : null;
        const destinationWasReached = selected.phase === 'AT_DESTINATION' ||
          selected.destination_zone.interaction === 'TOUCHED' ||
          selected.destination_zone.interaction === 'REJECTED';
        const destinationLevel = destinationWasReached && latestStoredDestination?.status !== 'BROKEN'
          ? latestStoredDestination
          : selectDestination(
              sr.levels, activeTrend, selected.impulse.origin_price,
              selected.protected_level.price, selected.retracement.current_extreme_price,
            );
        selected.destination_level = destinationLevel;
        selected.destination_zone = destinationState(
          destinationLevel, activeTrend, context.candle,
          geometryMeta.current_atr, this.config.destination_proximity_atr,
        );

        const protectedPrice = selected.protected_level.price;
        const protectedBroken = activeTrend === 'ALCISTA'
          ? context.candle.close < protectedPrice
          : context.candle.close > protectedPrice;
        const correctionBreak = findCorrectivePivotBreak(
          geometryMeta.pivots, activeTrend, selected.impulse.origin_timestamp,
          currentIndex, context.candle.close,
        );
        const chochAgainst = structural.choch.some(event =>
          activeTrend === 'ALCISTA' ? event === 'CHOCH_BEARISH' : event === 'CHOCH_BULLISH',
        );
        const bosWith = structural.bos.some(event =>
          activeTrend === 'ALCISTA' ? event === 'BOS_BULLISH' : event === 'BOS_BEARISH',
        );

        const destinationTouched = selected.destination_zone.interaction === 'TOUCHED' ||
          selected.destination_zone.interaction === 'REJECTED';
        const pullbackQualified = selected.detection_emitted ||
          selected.retracement.depth_atr >= this.config.min_retracement_atr ||
          destinationTouched;
        const fastContinuationBreak = findFastContinuationBreak(
          selected.extreme_candle, context.candle, activeTrend,
        );
        const continuationConfirmed = pullbackQualified &&
          (fastContinuationBreak || correctionBreak.confirmed);

        selected.evidence = buildEvidence(
          true, nonNegativeDepth > 0, !!correctionBreak.pivot,
          fastContinuationBreak || correctionBreak.confirmed,
          selected.destination_zone, !protectedBroken,
          chochAgainst, bosWith, optional,
        );

        if (protectedBroken) {
          selected.phase = 'INVALIDATED';
          selected.invalidation_reason = 'PROTECTED_LEVEL_BROKEN';
          selected.protected_level.status = 'BROKEN';
          selected.protected_level.break_timestamp = context.timestamp;
          selected.resolution_reason = activeTrend === 'ALCISTA'
            ? 'Cierre por debajo del HL protegido: el movimiento deja de ser un retroceso válido.'
            : 'Cierre por encima del LH protegido: el movimiento deja de ser un retroceso válido.';
        } else if (continuationConfirmed) {
          if (!selected.detection_emitted) {
            selected.detection_emitted = true;
            newEventDetected = true;
          }
          selected.phase = 'COMPLETED';
          selected.invalidation_reason = 'NONE';
          selected.resolution_reason = fastContinuationBreak
            ? (activeTrend === 'ALCISTA'
                ? 'Cierre M5 alcista por encima del cuerpo de la vela que fijó el mínimo del retroceso; reanudación rápida confirmada.'
                : 'Cierre M5 bajista por debajo del cuerpo de la vela que fijó el máximo del retroceso; reanudación rápida confirmada.')
            : 'El cierre superó el último pivote correctivo confirmado en dirección de la tendencia principal.';
        } else if (selected.candles_tracked >= this.config.max_tracking_candles) {
          selected.phase = 'EXPIRED';
          selected.invalidation_reason = 'NONE';
          selected.resolution_reason = 'Se alcanzó el horizonte máximo sin reanudación ni ruptura del nivel protegido.';
        } else if (pullbackQualified) {
          if (!selected.detection_emitted) {
            selected.detection_emitted = true;
            newEventDetected = true;
          }
          if (selected.phase === 'PENDING') {
            selected.phase = destinationTouched ? 'AT_DESTINATION' : 'DETECTED';
            selected.resolution_reason = 'La profundidad mínima o la llegada a la zona de destino confirmó la detección.';
          } else if (selected.phase === 'AT_DESTINATION' || destinationTouched) {
            selected.phase = 'AT_DESTINATION';
            selected.resolution_reason = 'El precio alcanzó la zona de destino; se mantiene el seguimiento de la reacción.';
          } else {
            selected.phase = 'DEVELOPING';
            selected.resolution_reason = 'El retroceso continúa; el nivel protegido permanece intacto.';
          }
        } else if (selected.phase === 'PENDING') {
          selected.resolution_reason = 'Movimiento correctivo en observación; todavía no alcanza el criterio inicial de detección.';
        } else {
          selected.phase = 'DEVELOPING';
          selected.resolution_reason = 'El retroceso continúa; el nivel protegido permanece intacto.';
        }
      }

      selected.evidence_history.push({
        timestamp: context.timestamp,
        snapshot_id: context.snapshotId,
        depth_pips: selected.retracement.depth_pips,
        depth_atr: selected.retracement.depth_atr,
        close: context.candle.close,
        phase: selected.phase,
      });
      selected.evidence_history = selected.evidence_history.slice(-this.config.max_tracking_candles);
      if (structural.available && msMeta) {
        selected.last_choch_events = (msMeta.CHOCH_events as string[]).filter((x: unknown): x is string => typeof x === 'string');
        selected.last_bos_events = (msMeta.BOS_events as string[]).filter((x: unknown): x is string => typeof x === 'string');
      }

      if (TERMINAL_PHASES.includes(selected.phase)) {
        delete memory.active_events[selected.event_id];
        memory.resolved_events.push(cloneEvent(selected));
        memory.resolved_events = memory.resolved_events.slice(-this.config.max_resolved_events);
        terminalEvent = selected;
      } else {
        memory.active_events[selected.event_id] = selected;
      }
    } else {
      // -------------------------------------------------------------------
      // 2. Detección inicial: geometría pura + nivel protegido compartido.
      // -------------------------------------------------------------------
      if (trend === 'LATERAL') {
        const output = noEventOutput(context.snapshotId, context.timestamp, 'NO_DIRECTIONAL_TREND', sourceStatus, warnings);
        this.commitCycle(memory, context, output, structural, msMeta);
        return { output, nextMemory: memory };
      }

      const activeTrend = trend as Exclude<OperationalPullbackTrendDirection, 'LATERAL'>;
      const impulse = findImpulse(geometryMeta.pivots, activeTrend, currentIndex);
      if (!impulse) {
        const output = noEventOutput(context.snapshotId, context.timestamp, 'NO_CONFIRMED_IMPULSE', sourceStatus, warnings);
        this.commitCycle(memory, context, output, structural, msMeta);
        return { output, nextMemory: memory };
      }

      const protectedPrice = (activeTrend === 'ALCISTA'
        ? context.trendReference.geometry_history.last_protected_floor
        : context.trendReference.geometry_history.last_protected_ceiling) as number;
      const protectedType = activeTrend === 'ALCISTA' ? 'HL' : 'LH';
      const protectedAlreadyBroken = activeTrend === 'ALCISTA'
        ? context.candle.close < protectedPrice
        : context.candle.close > protectedPrice;
      if (protectedAlreadyBroken) {
        warnings.push('PULLBACK_CANDIDATE_REJECTED_PROTECTED_LEVEL_ALREADY_BROKEN');
        const output = noEventOutput(context.snapshotId, context.timestamp, 'PROTECTED_LEVEL_ALREADY_BROKEN', sourceStatus, warnings);
        this.commitCycle(memory, context, output, structural, msMeta);
        return { output, nextMemory: memory };
      }

      const origin = impulse.origin;
      const startPivot = impulse.start;
      const rawExtreme = activeTrend === 'ALCISTA' ? context.candle.low : context.candle.high;
      const depth = activeTrend === 'ALCISTA' ? origin.price - rawExtreme : rawExtreme - origin.price;
      const depthAtr = Math.max(0, depth) / geometryMeta.current_atr;
      const lastGeometryCandle = geometryMeta.candles[geometryMeta.candles.length - 1];
      const countertrendCandle = activeTrend === 'ALCISTA'
        ? lastGeometryCandle.type === 'BEARISH'
        : lastGeometryCandle.type === 'BULLISH';
      const candidateExists = depth > 0 && (countertrendCandle || depthAtr >= this.config.min_retracement_atr);
      const resolvedSameOrigin = memory.resolved_events.some(event =>
        event.trend_direction === activeTrend &&
        event.impulse.origin_timestamp === origin.time &&
        event.impulse.origin_price === origin.price,
      );

      if (!candidateExists || resolvedSameOrigin) {
        const output = noEventOutput(context.snapshotId, context.timestamp, 'NO_COUNTERTREND_MOVEMENT', sourceStatus, warnings);
        this.commitCycle(memory, context, output, structural, msMeta);
        return { output, nextMemory: memory };
      }

      const impulseRange = activeTrend === 'ALCISTA'
        ? origin.price - startPivot.price
        : startPivot.price - origin.price;
      const currentExtreme = activeTrend === 'ALCISTA'
        ? Math.min(origin.price, rawExtreme)
        : Math.max(origin.price, rawExtreme);
      const originZone = selectOriginZone(
        sr.levels, activeTrend, origin.price, geometryMeta.current_atr,
        this.config.destination_proximity_atr,
      );
      const destinationLevel = selectDestination(
        sr.levels, activeTrend, origin.price, protectedPrice, currentExtreme,
      );
      const destination = destinationState(
        destinationLevel, activeTrend, context.candle, geometryMeta.current_atr,
        this.config.destination_proximity_atr,
      );
      const detected = depthAtr >= this.config.min_retracement_atr ||
        destination.interaction === 'TOUCHED' || destination.interaction === 'REJECTED';
      const chochAgainst = structural.choch.some(event =>
        activeTrend === 'ALCISTA' ? event === 'CHOCH_BEARISH' : event === 'CHOCH_BULLISH',
      );
      const bosWith = structural.bos.some(event =>
        activeTrend === 'ALCISTA' ? event === 'BOS_BULLISH' : event === 'BOS_BEARISH',
      );
      const correctionBreak = findCorrectivePivotBreak(
        geometryMeta.pivots, activeTrend, origin.time, currentIndex, context.candle.close,
      );
      const pullbackDirection: OperationalPullbackDirection = activeTrend === 'ALCISTA' ? 'BAJISTA' : 'ALCISTA';
      const eventId = `M5:PB:${origin.time}:${++memory.sequence}`;
      const phase: OperationalPullbackPhase = !detected ? 'PENDING'
        : (destination.interaction === 'TOUCHED' || destination.interaction === 'REJECTED')
          ? 'AT_DESTINATION'
          : 'DETECTED';
      const depthPips = Math.max(0, depth) / PIP_SIZE_EURUSD;
      const event: OperationalPullbackEventMemory = {
        exists: true,
        event_id: eventId,
        timeframe: 'M5',
        phase,
        trend_direction: activeTrend,
        pullback_direction: pullbackDirection,
        impulse: {
          origin_pivot_type: origin.type,
          origin_price: origin.price,
          origin_timestamp: origin.time,
          origin_index: origin.candle_index,
          start_price: startPivot.price,
          start_timestamp: startPivot.time,
          impulse_range: impulseRange,
          impulse_range_pips: impulseRange / PIP_SIZE_EURUSD,
        },
        origin_zone: originZone,
        retracement: {
          current_extreme_price: currentExtreme,
          current_extreme_timestamp: context.timestamp,
          depth_price: Math.max(0, depth),
          depth_pips: depthPips,
          depth_atr: depthAtr,
          depth_percent_of_impulse: impulseRange > 0 ? (Math.max(0, depth) / impulseRange) * 100 : 0,
        },
        destination_zone: destination,
        protected_level: { type: protectedType, price: protectedPrice, status: 'INTACT', break_timestamp: null },
        first_detected_at: context.timestamp,
        last_updated_at: context.timestamp,
        candles_tracked: 1,
        evidence: buildEvidence(
          true, true, !!correctionBreak.pivot, correctionBreak.confirmed,
          destination, true, chochAgainst, bosWith, optional,
        ),
        invalidation_reason: 'NONE',
        resolution_reason: detected
          ? 'La profundidad mínima o la llegada a la zona de destino confirmó la detección.'
          : 'Movimiento correctivo inicial en observación; todavía no alcanza el criterio de detección.',
        last_snapshot_id: context.snapshotId,
        detection_emitted: detected,
        origin_pivot_price: origin.price,
        extreme_candle: { ...context.candle },
        destination_level: destinationLevel ? { ...destinationLevel } : null,
        evidence_history: [{
          timestamp: context.timestamp, snapshot_id: context.snapshotId,
          depth_pips: depthPips, depth_atr: depthAtr, close: context.candle.close, phase,
        }],
        last_choch_events: structural.available && msMeta
          ? (msMeta.CHOCH_events as string[]).filter((x: unknown): x is string => typeof x === 'string') : [],
        last_bos_events: structural.available && msMeta
          ? (msMeta.BOS_events as string[]).filter((x: unknown): x is string => typeof x === 'string') : [],
      };
      memory.active_events[eventId] = event;
      selected = event;
      newEventDetected = detected;
    }

    const outputEvent = terminalEvent ?? selected;
    let output: OperationalPullbackClusterOutput;
    if (!outputEvent) {
      output = noEventOutput(context.snapshotId, context.timestamp, 'NO_COUNTERTREND_MOVEMENT', sourceStatus, warnings);
    } else {
      const resolved = TERMINAL_PHASES.includes(outputEvent.phase);
      output = {
        cluster_id: 'OPERATIONAL_PULLBACK_CLUSTER',
        snapshot_id: context.snapshotId,
        timestamp: context.timestamp,
        timeframe: 'M5',
        analysis_status: 'ANALYZED',
        status: outputStatus(outputEvent.phase),
        pullback_detected: outputEvent.detection_emitted,
        new_event_detected: newEventDetected,
        event_active: !resolved,
        event_resolved: resolved,
        pullback_event: {
          exists: true,
          event_id: outputEvent.event_id,
          phase: outputEvent.phase,
          trend_direction: outputEvent.trend_direction,
          pullback_direction: outputEvent.pullback_direction,
          impulse: { ...outputEvent.impulse },
          origin_zone: { ...outputEvent.origin_zone },
          retracement: { ...outputEvent.retracement },
          destination_zone: { ...outputEvent.destination_zone },
          protected_level: { ...outputEvent.protected_level },
          first_detected_at: outputEvent.first_detected_at,
          last_updated_at: outputEvent.last_updated_at,
          candles_tracked: outputEvent.candles_tracked,
          evidence: outputEvent.evidence,
          invalidation_reason: outputEvent.invalidation_reason,
          resolution_reason: outputEvent.resolution_reason,
        },
        source_status: sourceStatus,
        warnings,
      };
    }

    this.commitCycle(memory, context, output, structural, msMeta);
    return { output, nextMemory: memory };
  }

  private commitCycle(
    memory: OperationalPullbackClusterMemory,
    context: OperationalPullbackEvaluationContext,
    output: OperationalPullbackClusterOutput,
    structural: { choch: string[]; bos: string[]; available: boolean },
    msMeta: Record<string, any> | null,
  ): void {
    memory.last_snapshot_by_timeframe['M5'] = context.snapshotId;
    memory.last_timestamp_by_timeframe['M5'] = context.timestamp;
    memory.last_output_by_timeframe['M5'] = output;
    if (structural.available && msMeta) {
      memory.last_structural_events_by_timeframe['M5'] = {
        choch: (msMeta.CHOCH_events as string[]).filter((x: unknown): x is string => typeof x === 'string'),
        bos: (msMeta.BOS_events as string[]).filter((x: unknown): x is string => typeof x === 'string'),
      };
    }
  }
}

export function evaluateOperationalPullbackCluster(
  clusterInstance: OperationalPullbackCluster,
  predictions: Record<string, unknown>,
  context: OperationalPullbackEvaluationContext,
  memory: OperationalPullbackClusterMemory,
): OperationalPullbackClusterResult {
  if (!clusterInstance) return { output: null, nextMemory: memory };
  return clusterInstance.evaluate(predictions, context, memory);
}
