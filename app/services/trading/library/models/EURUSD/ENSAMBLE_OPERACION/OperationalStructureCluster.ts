/**
 * NEXUS EUR/USD — OPERATIONAL STRUCTURE CLUSTER M5
 * ENSAMBLE OPERACION / CAPA 4
 * Version: 2.2.0
 *
 * PURPOSE
 *   Describe the M5 price structure and its actual support/resistance walls.
 *   This cluster complements OperationalTrendCluster M5:
 *     - OperationalTrendCluster describes trend behaviour and evolution via geometry.
 *     - OperationalStructureCluster describes price geometry, levels, protection,
 *       break conditions, structural obstacles and available space in pips.
 *
 * TIMEFRAME POLICY
 *   - This cluster consumes M5 predictions only.
 *   - It never reads H1 or M15 predictions.
 *
 * REQUIRED PRODUCERS — CONTRACTOS VERIFICADOS
 *   C1 OPERACION / M5 (contexto explícito del llamador):
 *     último close M5, atr_absolute y timestamp.
 *   math_basic_market_structure_v2 (M5: 150 velas = 12.5h):
 *     prediction.trend, prediction.market_state,
 *     metadata.structure_type, BOS_events, CHOCH_events,
 *     swing_highs_enriched[], swing_lows_enriched[] ({index, price, type}).
 *   math_basic_sr_v2 v2.3.0 (M5: 75 velas):
 *     metadata.support_levels[], resistance_levels[] y sus métricas geométricas.
 *     No exporta current_price/current_atr/current_timestamp.
 *   math_garch_volatility v2.2.0 (CONTEXT ONLY):
 *     volatility, volatility_z, garch_regime, phase, volatility_forecast.
 *   math_basic_bollinger_v1 (OPCIONAL):
 *     vci, emi, regime_state. Si falta, la compresión queda INDETERMINATE.
 *
 * ZERO OVERLAP WITH DirectionalCluster / ImpulseForceCluster / OperationalReversalCluster:
 *   - DirectionalCluster uses: hmm_regime, orderflow_imbalance, trend_base, zscore, arima → DIRECTION
 *   - ImpulseForceCluster uses: orderflow_v1, garch, momentum_inertia, efficiency, micro_momentum → FORCE
 *   - OperationalReversalCluster owns: reversal detection, protected swing break & geometric sequence → REVERSAL
 *   - This cluster uses: market_structure_v2, sr_v2 + garch (CONTEXT ONLY) → STRUCTURE, S/R & SPACE
 */

export type OperationalStructureState =
  | 'HEALTHY_TREND'
  | 'HEALTHY_CONSOLIDATION'
  | 'WEAK_CONSOLIDATION'
  | 'BREAKOUT_IMMINENT'
  | 'POST_BREAKOUT'
  | 'INDETERMINATE';

export type OperationalStructureBias = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type OperationalMarketCondition =
  | 'TRENDING'
  | 'RANGE'
  | 'CONSOLIDATION'
  | 'TRANSITION'
  | 'INDETERMINATE';

export type OperationalLevelStatus =
  | 'ACTIVE'
  | 'TESTED'
  | 'BROKEN'
  | 'INDETERMINATE';

export type OperationalLevelSide = 'SUPPORT' | 'RESISTANCE';

export interface OperationalStructureContext {
  timeframe: 'M5';
  symbol: string;
  barTimestamp: string | number;
  candleClosed: boolean;
  /** Último close de C1 OPERACION/M5. */
  currentPrice: number;
  /** atr_absolute de C1 OPERACION/M5. */
  currentATR: number;
}

interface Dict {
  [key: string]: any;
}

interface SwingReference {
  index: number;
  price: number;
  /** MarketStructureEngineV2 no exporta timestamp/prominence en estos swings. */
  timestamp: number | null;
  prominence_atr: number | null;
  strength_basis: 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE';
}

export type OperationalStrengthClass = 'WEAK' | 'MODERATE' | 'STRONG' | 'MAJOR' | 'UNCLASSIFIED';
export type OperationalStrengthClassBasis = 'RELATIVE_QUARTILE_CURRENT_CYCLE' | 'NO_NUMERIC_STRENGTH';
export type OperationalStructureDataStatus = 'VALID' | 'PARTIAL' | 'INSUFFICIENT' | 'INVALID';
export type OperationalCompressionState = 'NONE' | 'LOW' | 'MODERATE' | 'HIGH' | 'INDETERMINATE';

export interface OperationalSRStrengthComponents {
  pivot_quality: number;
  interaction_quality: number;
  rejection_quality: number;
  geometry_quality: number;
  freshness_quality: number;
}

export interface OperationalSRLevel {
  level_ref: string;
  timeframe: 'M5';
  type: OperationalLevelSide;
  price: number;
  zone_low: number;
  zone_high: number;

  // Geometric structural score supplied by SupportResistanceEngineV2 v2.3.0.
  strength: number;
  strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1';
  strength_components: OperationalSRStrengthComponents;
  strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED';
  /** Clasificación relativa entre los niveles M5 del ciclo actual. */
  strength_class: OperationalStrengthClass;
  strength_class_basis: OperationalStrengthClassBasis;
  strength_percentile: number | null;
  /** Expediente estructural M5 del nivel; no incluye liquidez ni FVG. */
  analysis: OperationalStructureLevelAnalysis;

  pivot_count: number;
  pivot_indices: number[];
  origin_index: number;
  last_pivot_index: number;
  origin_timestamp: number | null;
  last_pivot_timestamp: number | null;

  touches: number;
  rejections: number;
  rejection_rate: number | null;
  last_interaction_index: number | null;
  last_interaction_timestamp: number | null;

  distance_from_current_price: number;
  distance_atr: number;
  relative_position: 'BELOW' | 'ABOVE' | 'AT_PRICE';
  status: OperationalLevelStatus;

  // Derived from the actual zone edge and the current M5 close.
  distance_to_zone_price: number;
  distance_to_zone_pips: number;
  distance_to_zone_atr: number;
  active_barrier: boolean;
  observed_rejection: boolean;
}

export interface OperationalStructureObstacle {
  obstacle_ref: string;
  obstacle_class: 'STRUCTURAL_LEVEL';
  source_type: OperationalLevelSide;
  /** Borde de la zona que el precio debe atravesar en ese sentido. */
  price: number;
  zone_low: number;
  zone_high: number;
  strength: number;
  strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1';
  distance_from_current_price_pips: number;
  source_level_ref: string;
  source: 'SUPPORT_RESISTANCE_ENGINE';
}

export interface OperationalLevelEvidence {
  evidence_ref: string;
  category: 'SWING_HIGH' | 'SWING_LOW' | 'PROTECTED_HIGH' | 'PROTECTED_LOW' | 'BOS' | 'CHOCH' | 'STRUCTURAL_BREAKOUT';
  source: 'MARKET_STRUCTURE_ENGINE' | 'SUPPORT_RESISTANCE_ENGINE';
  producer_type: string | null;
  price: number;
  zone_low: number;
  zone_high: number;
  distance_from_level_pips: number;
  relation: 'OVERLAPPING' | 'GEOMETRICALLY_ADJACENT' | 'SEPARATE';
  timestamp: number | null;
  source_bar_index: number | null;
  strength: number | null;
  evidence_basis: string;
}

export interface OperationalStructureLevelAnalysis {
  analysis_status: 'COMPLETE' | 'INSUFFICIENT';
  structural: {
    related_swings: OperationalLevelEvidence[];
    related_protected_levels: OperationalLevelEvidence[];
    related_bos: OperationalLevelEvidence[];
    related_choch: OperationalLevelEvidence[];
    related_breakouts: OperationalLevelEvidence[];
    source_status: 'EVIDENCE_FOUND' | 'NO_RELATED_EVIDENCE' | 'UNAVAILABLE';
  };
  nearest_references_by_category: OperationalLevelEvidence[];
  related_structural_evidence_count: number;
}

export interface OperationalProtectedSwing {
  swing_ref: string;
  symbol: 'EURUSD';
  timeframe: 'M5';
  type: 'HIGH' | 'LOW';
  price: number;
  origin_index: number;
  origin_timestamp: null;
  strength: null;
  strength_basis: 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE';
  protection_status: 'PROTECTED' | 'THREATENED';
  protection_basis: string;
  source: 'MARKET_STRUCTURE_ENGINE';
}

export interface OperationalStructureEvent {
  event_ref: string;
  event_type: 'BOS' | 'CHOCH' | 'STRUCTURAL_BREAKOUT';
  direction: 'BULLISH' | 'BEARISH' | 'UNKNOWN';
  level_price: number | null;
  level_ref: string | null;
  event_timestamp: number | null;
  source_bar_index: number | null;
  confirmation: 'PRODUCER_REPORTED';
  evidence: string;
  source: 'MARKET_STRUCTURE_ENGINE' | 'SUPPORT_RESISTANCE_ENGINE';
}

export interface OperationalRangeZone {
  range_ref: string;
  upper_bound: number;
  lower_bound: number;
  midpoint: number;
  width_pips: number;
  upper_level_ref: string | null;
  lower_level_ref: string | null;
  evidence: string;
  source: 'MARKET_STRUCTURE_ENGINE';
}

export interface OperationalBreakoutPressure {
  state:
    | 'NO_BREAKOUT_EVIDENCE'
    | 'APPROACHING_RESISTANCE'
    | 'APPROACHING_SUPPORT'
    | 'COMPRESSION_NEAR_RESISTANCE'
    | 'COMPRESSION_NEAR_SUPPORT'
    | 'COMPRESSION_INSIDE_RANGE'
    | 'BULLISH_BOS_DETECTED'
    | 'BEARISH_BOS_DETECTED'
    | 'RESISTANCE_BREACHED_WAITING_BOS'
    | 'SUPPORT_BREACHED_WAITING_BOS'
    | 'BULLISH_BOS_AND_RESISTANCE_BREACH'
    | 'BEARISH_BOS_AND_SUPPORT_BREACH'
    | 'CONFLICTING_BREAKOUT_EVIDENCE';

  possible_direction: 'UP' | 'DOWN' | 'BOTH' | 'NONE';
  nearest_boundary: 'RESISTANCE' | 'SUPPORT' | 'BOTH' | 'NONE';
  boundary_distance_atr: number | null;
  proximity_threshold_atr: number;

  volatility_compression: boolean;
  bullish_bos: boolean;
  bearish_bos: boolean;
  resistance_breached: boolean;
  support_breached: boolean;
  bullish_evidence_count: number;
  bearish_evidence_count: number;
  evidence_count_max: number;
  evidence_score: number;
  score_semantics: 'EVIDENCE_COUNT_NOT_CALIBRATED_PROBABILITY';
}

export interface OperationalStructureClusterOutput {
  operational_structure_state: OperationalStructureState;
  operational_breakout_probability: number;

  // Cobertura de fuentes y estado de datos (no calidad predictiva).
  operational_structure_quality: number;
  operational_structure_data_status: OperationalStructureDataStatus;
  operational_level_analysis_count: number;
  operational_level_structural_evidence_count: number;
  operational_level_analysis_scope: 'CURRENT_CYCLE_ONLY';

  timeframe: 'M5';
  symbol: string;
  bar_timestamp: string | number;
  candle_closed: true;
  current_price: number;
  current_atr: number;
  operational_structure_bias: OperationalStructureBias;
  operational_market_condition: OperationalMarketCondition;
  market_structure_trend: 'UPTREND' | 'DOWNTREND' | 'RANGE';
  market_structure_state: string;

  last_confirmed_swing_high: SwingReference | null;
  last_confirmed_swing_low: SwingReference | null;
  operational_protected_highs: OperationalProtectedSwing[];
  operational_protected_lows: OperationalProtectedSwing[];

  operational_support_levels: OperationalSRLevel[];
  operational_resistance_levels: OperationalSRLevel[];
  nearest_operational_support: OperationalSRLevel | null;
  nearest_operational_resistance: OperationalSRLevel | null;
  operational_support_strength: number | null;
  operational_resistance_strength: number | null;
  operational_level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED';
  distance_to_support_pips: number | null;
  distance_to_resistance_pips: number | null;
  support_distance_status: 'MEASURED' | 'NO_ACTIVE_LEVEL' | 'SR_DATA_MISSING';
  resistance_distance_status: 'MEASURED' | 'NO_ACTIVE_LEVEL' | 'SR_DATA_MISSING';

  operational_nearest_supports: OperationalSRLevel[];
  operational_nearest_resistances: OperationalSRLevel[];
  operational_strongest_support: OperationalSRLevel | null;
  operational_strongest_resistance: OperationalSRLevel | null;
  operational_obstacles_above: OperationalStructureObstacle[];
  operational_obstacles_below: OperationalStructureObstacle[];
  operational_nearest_obstacle_above: OperationalStructureObstacle | null;
  operational_nearest_obstacle_below: OperationalStructureObstacle | null;
  operational_upside_structural_space_pips: number | null;
  operational_downside_structural_space_pips: number | null;
  operational_upside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  operational_downside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  operational_nearest_structural_resistance: OperationalStructureObstacle | null;
  operational_nearest_structural_support: OperationalStructureObstacle | null;

  operational_range_bounds: {
    lower_zone_low: number;
    lower_zone_high: number;
    upper_zone_low: number;
    upper_zone_high: number;
  } | null;
  operational_range_zones: OperationalRangeZone[];

  bos_events: string[];
  choch_events: string[];
  operational_bos_events: OperationalStructureEvent[];
  operational_choch_events: OperationalStructureEvent[];
  operational_breakout_events: OperationalStructureEvent[];

  operational_compression_state: OperationalCompressionState;
  operational_compression_score: number | null;
  /** EMI original de Bollinger; solo cuando Bollinger y GARCH indican expansión. */
  operational_expansion_momentum: number | null;
  operational_volatility_context: {
    regime: string;
    volatility: number;
    volatility_z: number | null;
    volatility_forecast: number;
    stress: boolean;
    compression: boolean;
  };
  breakout_pressure: OperationalBreakoutPressure;

  data_quality: {
    providers: {
      market_structure: true;
      support_resistance: true;
      garch: true;
      bollinger: boolean;
    };
    support_level_count: number;
    resistance_level_count: number;
    analysis_windows_bars: {
      market_structure: 150;
      support_resistance: 75;
    };
    support_resistance_timestamp:
      | 'MATCHED'
      | 'NOT_VERIFIABLE_PROVIDER_TIMESTAMP_MISSING';
    level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED';
    same_m5_series_required: true;
    same_m5_series_verification: 'NOT_EXPORTED_BY_PRODUCER_METADATA';
    support_resistance_timestamp_scope: 'NOT_EXPORTED_BY_PRODUCER';
  };
}

// ============================================================================
// CONSTANTES Y HELPERS
// ============================================================================

const IDS = {
  marketStructure: 'math_basic_market_structure_v2',
  supportResistance: 'math_basic_sr_v2',
  garch: 'math_garch_volatility',
  bollinger: 'math_basic_bollinger_v1',
} as const;

const EURUSD_PIP_SIZE = 0.0001;
const MARKET_STRUCTURE_SOURCE_WINDOW = 150;
const SUPPORT_RESISTANCE_SOURCE_WINDOW = 75;
const BREAKOUT_PROXIMITY_ATR = 1.0;
const MAX_NEAREST_LEVELS_PER_SIDE = 5;

const GARCH_REGIMES = new Set([
  'EXTREME_VOLATILITY',
  'HIGH_VOLATILITY',
  'LOW_VOLATILITY',
  'SQUEEZE',
  'NORMAL',
  'UNCLASSIFIED',
]);

const SR_STATUSES = new Set<OperationalLevelStatus>([
  'ACTIVE', 'TESTED', 'BROKEN', 'INDETERMINATE',
]);

function isDict(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function finitePositive(value: unknown): value is number {
  return finite(value) && value > 0;
}

function inRange(value: unknown, min: number, max: number): value is number {
  return finite(value) && value >= min && value <= max;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function getPrediction(predictions: Dict, id: string): Dict | null {
  const prediction = predictions[id];
  return isDict(prediction) ? prediction : null;
}

function getMetadata(prediction: Dict | null, expectedId: string): Dict | null {
  if (!prediction || !isDict(prediction.metadata)) return null;
  if (prediction.metadata.model_type !== expectedId) return null;
  return prediction.metadata;
}

function normalizeTimestamp(value: string | number): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Normalize Unix seconds and milliseconds to milliseconds.
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validateSwingArray(value: unknown, expectedType: 'HIGH' | 'LOW'): SwingReference[] | null {
  if (!Array.isArray(value)) return null;
  const result: SwingReference[] = [];
  for (const item of value) {
    if (!isDict(item)) return null;
    // Contrato real de MarketStructureEngineV2: { index, price, type }.
    if (!Number.isInteger(item.index) || item.index < 0) return null;
    if (!finitePositive(item.price) || item.type !== expectedType) return null;
    result.push({
      index: item.index,
      price: item.price,
      timestamp: null,
      prominence_atr: null,
      strength_basis: 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE',
    });
  }
  return result.sort((a, b) => a.index - b.index);
}

function validateSRSLevel(
  raw: unknown,
  expectedType: OperationalLevelSide,
  currentPrice: number,
  currentATR: number,
): OperationalSRLevel | null {
  if (!isDict(raw)) return null;
  if (typeof raw.level_ref !== 'string' || raw.level_ref.length === 0) return null;
  if (raw.type !== expectedType) return null;
  if (!finitePositive(raw.price) || !finitePositive(raw.zone_low) || !finitePositive(raw.zone_high)) return null;
  if (raw.zone_low > raw.price || raw.price > raw.zone_high || raw.zone_low > raw.zone_high) return null;
  if (!inRange(raw.strength, 0, 1)) return null;
  if (raw.strength_basis !== 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1') return null;
  if (!isDict(raw.strength_components)) return null;
  const strengthComponents: OperationalSRStrengthComponents = {
    pivot_quality: raw.strength_components.pivot_quality,
    interaction_quality: raw.strength_components.interaction_quality,
    rejection_quality: raw.strength_components.rejection_quality,
    geometry_quality: raw.strength_components.geometry_quality,
    freshness_quality: raw.strength_components.freshness_quality,
  };
  if (!Object.values(strengthComponents).every(value => inRange(value, 0, 1))) return null;
  if (!Number.isInteger(raw.pivot_count) || raw.pivot_count < 1) return null;
  if (!Array.isArray(raw.pivot_indices) || !raw.pivot_indices.every((x: unknown) => Number.isInteger(x) && (x as number) >= 0)) return null;
  if (!Number.isInteger(raw.origin_index) || raw.origin_index < 0) return null;
  if (!Number.isInteger(raw.last_pivot_index) || raw.last_pivot_index < 0) return null;
  if (!Number.isInteger(raw.touches) || raw.touches < 0) return null;
  if (!Number.isInteger(raw.rejections) || raw.rejections < 0 || raw.rejections > raw.touches) return null;
  if (raw.origin_timestamp !== null && !finite(raw.origin_timestamp)) return null;
  if (raw.last_pivot_timestamp !== null && !finite(raw.last_pivot_timestamp)) return null;
  if (raw.last_interaction_index !== null && (!Number.isInteger(raw.last_interaction_index) || raw.last_interaction_index < 0)) return null;
  if (raw.last_interaction_timestamp !== null && !finite(raw.last_interaction_timestamp)) return null;
  if (!finite(raw.distance_from_current_price) || raw.distance_from_current_price < 0) return null;
  if (!finite(raw.distance_atr) || raw.distance_atr < 0) return null;
  if (!['BELOW', 'ABOVE', 'AT_PRICE'].includes(raw.relative_position)) return null;
  if (!SR_STATUSES.has(raw.status)) return null;

  const distanceToZone = currentPrice < raw.zone_low
    ? raw.zone_low - currentPrice
    : currentPrice > raw.zone_high
      ? currentPrice - raw.zone_high
      : 0;

  const activeBarrier = raw.status === 'ACTIVE' || raw.status === 'TESTED';

  return {
    level_ref: raw.level_ref,
    timeframe: 'M5',
    type: expectedType,
    price: raw.price,
    zone_low: raw.zone_low,
    zone_high: raw.zone_high,
    strength: raw.strength,
    strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
    strength_components: strengthComponents,
    strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED',
    strength_class: 'UNCLASSIFIED',
    strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
    strength_percentile: null,
    analysis: emptyLevelAnalysis(),
    pivot_count: raw.pivot_count,
    pivot_indices: [...raw.pivot_indices],
    origin_index: raw.origin_index,
    last_pivot_index: raw.last_pivot_index,
    origin_timestamp: raw.origin_timestamp,
    last_pivot_timestamp: raw.last_pivot_timestamp,
    touches: raw.touches,
    rejections: raw.rejections,
    rejection_rate: raw.touches > 0 ? raw.rejections / raw.touches : null,
    last_interaction_index: raw.last_interaction_index,
    last_interaction_timestamp: raw.last_interaction_timestamp,
    distance_from_current_price: raw.distance_from_current_price,
    distance_atr: raw.distance_atr,
    relative_position: raw.relative_position,
    status: raw.status,
    distance_to_zone_price: distanceToZone,
    distance_to_zone_pips: distanceToZone / EURUSD_PIP_SIZE,
    distance_to_zone_atr: distanceToZone / currentATR,
    active_barrier: activeBarrier,
    observed_rejection: raw.rejections > 0,
  };
}

function emptyLevelAnalysis(): OperationalStructureLevelAnalysis {
  return {
    analysis_status: 'INSUFFICIENT',
    structural: {
      related_swings: [],
      related_protected_levels: [],
      related_bos: [],
      related_choch: [],
      related_breakouts: [],
      source_status: 'UNAVAILABLE',
    },
    nearest_references_by_category: [],
    related_structural_evidence_count: 0,
  };
}

function applyRelativeStrengthClasses(levels: OperationalSRLevel[]): void {
  const values = levels.map(level => level.strength).filter(finite).sort((a, b) => a - b);
  const count = values.length;
  for (const level of levels) {
    if (count === 0) {
      level.strength_class = 'UNCLASSIFIED';
      level.strength_class_basis = 'NO_NUMERIC_STRENGTH';
      level.strength_percentile = null;
      continue;
    }
    let less = 0;
    let equal = 0;
    for (const value of values) {
      if (value < level.strength) less++;
      else if (value === level.strength) equal++;
    }
    const percentile = (less + equal / 2) / count;
    level.strength_percentile = Number(percentile.toFixed(4));
    level.strength_class_basis = 'RELATIVE_QUARTILE_CURRENT_CYCLE';
    if (percentile <= 0.25) level.strength_class = 'WEAK';
    else if (percentile <= 0.50) level.strength_class = 'MODERATE';
    else if (percentile <= 0.75) level.strength_class = 'STRONG';
    else level.strength_class = 'MAJOR';
  }
}

function mapStructuralEvents(
  eventNames: string[],
  eventType: 'BOS' | 'CHOCH',
  lastSwingHigh: number | null,
  lastSwingLow: number | null,
): OperationalStructureEvent[] {
  return eventNames.map((name, index) => {
    const bullish = name.endsWith('BULLISH');
    const bearish = name.endsWith('BEARISH');
    const direction: OperationalStructureEvent['direction'] = bullish
      ? 'BULLISH' : bearish ? 'BEARISH' : 'UNKNOWN';
    const levelPrice = bullish ? lastSwingHigh : bearish ? lastSwingLow : null;
    return {
      event_ref: `${eventType}_${name}_${index + 1}`,
      event_type: eventType,
      direction,
      level_price: finite(levelPrice) ? levelPrice : null,
      level_ref: null,
      event_timestamp: null,
      source_bar_index: null,
      confirmation: 'PRODUCER_REPORTED',
      evidence: `${name}; referencia asociada al último swing correspondiente. El productor no entrega timestamp ni índice del evento.`,
      source: 'MARKET_STRUCTURE_ENGINE',
    };
  });
}

function buildProtectedSwings(
  trend: unknown,
  swingHighs: SwingReference[],
  swingLows: SwingReference[],
  chochEvents: string[],
): { highs: OperationalProtectedSwing[]; lows: OperationalProtectedSwing[] } {
  const highs: OperationalProtectedSwing[] = [];
  const lows: OperationalProtectedSwing[] = [];
  if (trend === 'UPTREND' && swingLows.length > 0) {
    const pivot = swingLows[swingLows.length - 1];
    const threatened = chochEvents.includes('CHOCH_BEARISH');
    lows.push({
      swing_ref: `M5_PROTECTED_LOW_${pivot.index}_${pivot.price}`,
      symbol: 'EURUSD', timeframe: 'M5', type: 'LOW', price: pivot.price,
      origin_index: pivot.index, origin_timestamp: null, strength: null,
      strength_basis: 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE',
      protection_status: threatened ? 'THREATENED' : 'PROTECTED',
      protection_basis: threatened
        ? 'Último swing low del tramo estructural alcista; MarketStructure informó CHOCH_BEARISH.'
        : 'Último swing low del tramo estructural alcista; no se informó CHOCH_BEARISH.',
      source: 'MARKET_STRUCTURE_ENGINE',
    });
  }
  if (trend === 'DOWNTREND' && swingHighs.length > 0) {
    const pivot = swingHighs[swingHighs.length - 1];
    const threatened = chochEvents.includes('CHOCH_BULLISH');
    highs.push({
      swing_ref: `M5_PROTECTED_HIGH_${pivot.index}_${pivot.price}`,
      symbol: 'EURUSD', timeframe: 'M5', type: 'HIGH', price: pivot.price,
      origin_index: pivot.index, origin_timestamp: null, strength: null,
      strength_basis: 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE',
      protection_status: threatened ? 'THREATENED' : 'PROTECTED',
      protection_basis: threatened
        ? 'Último swing high del tramo estructural bajista; MarketStructure informó CHOCH_BULLISH.'
        : 'Último swing high del tramo estructural bajista; no se informó CHOCH_BULLISH.',
      source: 'MARKET_STRUCTURE_ENGINE',
    });
  }
  return { highs, lows };
}

function buildBreakoutEvents(sr: Dict): OperationalStructureEvent[] {
  if (sr.level_behavior !== 'BREAK') return [];
  if (sr.break_direction !== 'UP' && sr.break_direction !== 'DOWN') return [];
  return [{
    event_ref: `M5_SR_BREAK_${sr.break_direction}`,
    event_type: 'STRUCTURAL_BREAKOUT',
    direction: sr.break_direction === 'UP' ? 'BULLISH' : 'BEARISH',
    level_price: null,
    level_ref: null,
    event_timestamp: null,
    source_bar_index: null,
    confirmation: 'PRODUCER_REPORTED',
    evidence: `SupportResistanceEngineV2 reportó level_behavior=BREAK y break_direction=${sr.break_direction}; no exporta el nivel exacto ni el índice/timestamp del evento.`,
    source: 'SUPPORT_RESISTANCE_ENGINE',
  }];
}

interface OperationalSpatialEvidence {
  evidence_ref: string;
  category: OperationalLevelEvidence['category'];
  source: OperationalLevelEvidence['source'];
  producer_type: string | null;
  price: number;
  zone_low: number;
  zone_high: number;
  timestamp: number | null;
  source_bar_index: number | null;
  strength: number | null;
  evidence_basis: string;
}

function relateEvidenceToLevel(
  level: OperationalSRLevel,
  evidence: OperationalSpatialEvidence,
): OperationalLevelEvidence {
  const overlaps = level.zone_low <= evidence.zone_high && level.zone_high >= evidence.zone_low;
  let gap = 0;
  if (evidence.zone_low > level.zone_high) gap = evidence.zone_low - level.zone_high;
  else if (level.zone_low > evidence.zone_high) gap = level.zone_low - evidence.zone_high;
  const combinedHalfWidth = (
    (level.zone_high - level.zone_low) + (evidence.zone_high - evidence.zone_low)
  ) / 2;
  const relation: OperationalLevelEvidence['relation'] = overlaps
    ? 'OVERLAPPING'
    : gap <= combinedHalfWidth && combinedHalfWidth > 0
      ? 'GEOMETRICALLY_ADJACENT' : 'SEPARATE';
  return {
    evidence_ref: evidence.evidence_ref, category: evidence.category,
    source: evidence.source, producer_type: evidence.producer_type,
    price: evidence.price, zone_low: evidence.zone_low, zone_high: evidence.zone_high,
    distance_from_level_pips: gap / EURUSD_PIP_SIZE, relation,
    timestamp: evidence.timestamp, source_bar_index: evidence.source_bar_index,
    strength: evidence.strength, evidence_basis: evidence.evidence_basis,
  };
}

function buildLevelAnalysis(
  level: OperationalSRLevel,
  evidence: OperationalSpatialEvidence[],
): OperationalStructureLevelAnalysis {
  const related = evidence.map(item => relateEvidenceToLevel(level, item))
    .sort((a, b) => a.distance_from_level_pips - b.distance_from_level_pips);
  const nearestByCategory = new Map<OperationalLevelEvidence['category'], OperationalLevelEvidence>();
  for (const item of related) {
    const previous = nearestByCategory.get(item.category);
    if (!previous || item.distance_from_level_pips < previous.distance_from_level_pips) {
      nearestByCategory.set(item.category, item);
    }
  }
  const structural = related.filter(item => item.relation !== 'SEPARATE');
  const relatedSwings = structural.filter(item => item.category === 'SWING_HIGH' || item.category === 'SWING_LOW');
  const relatedProtected = structural.filter(item => item.category === 'PROTECTED_HIGH' || item.category === 'PROTECTED_LOW');
  const relatedBos = structural.filter(item => item.category === 'BOS');
  const relatedChoch = structural.filter(item => item.category === 'CHOCH');
  const relatedBreakouts = structural.filter(item => item.category === 'STRUCTURAL_BREAKOUT');
  const relatedCount = relatedSwings.length + relatedProtected.length + relatedBos.length
    + relatedChoch.length + relatedBreakouts.length;
  return {
    analysis_status: 'COMPLETE',
    structural: {
      related_swings: relatedSwings,
      related_protected_levels: relatedProtected,
      related_bos: relatedBos,
      related_choch: relatedChoch,
      related_breakouts: relatedBreakouts,
      source_status: relatedCount > 0 ? 'EVIDENCE_FOUND' : 'NO_RELATED_EVIDENCE',
    },
    nearest_references_by_category: [...nearestByCategory.values()]
      .sort((a, b) => a.distance_from_level_pips - b.distance_from_level_pips),
    related_structural_evidence_count: relatedCount,
  };
}

function buildRangeZones(
  isRange: boolean,
  swingHighs: SwingReference[],
  swingLows: SwingReference[],
  resistanceLevels: OperationalSRLevel[],
  supportLevels: OperationalSRLevel[],
  marketState: string,
): OperationalRangeZone[] {
  if (!isRange || swingHighs.length === 0 || swingLows.length === 0) return [];
  const upper = Math.max(...swingHighs.map(item => item.price));
  const lower = Math.min(...swingLows.map(item => item.price));
  if (!finite(upper) || !finite(lower) || upper <= lower) return [];
  const upperLevel = resistanceLevels.reduce<OperationalSRLevel | null>((best, item) =>
    !best || Math.abs(item.price - upper) < Math.abs(best.price - upper) ? item : best, null);
  const lowerLevel = supportLevels.reduce<OperationalSRLevel | null>((best, item) =>
    !best || Math.abs(item.price - lower) < Math.abs(best.price - lower) ? item : best, null);
  return [{
    range_ref: `M5_RANGE_${lower}_${upper}`,
    upper_bound: upper, lower_bound: lower, midpoint: (upper + lower) / 2,
    width_pips: (upper - lower) / EURUSD_PIP_SIZE,
    upper_level_ref: upperLevel?.level_ref ?? null,
    lower_level_ref: lowerLevel?.level_ref ?? null,
    evidence: `MarketStructureEngineV2 informó ${marketState}; límites derivados de los swings M5 de su ventana actual.`,
    source: 'MARKET_STRUCTURE_ENGINE',
  }];
}

function findNearestSupport(levels: OperationalSRLevel[], currentPrice: number): OperationalSRLevel | null {
  const candidates = levels.filter(level =>
    level.active_barrier && level.zone_low <= currentPrice,
  );
  candidates.sort((a, b) => a.distance_to_zone_price - b.distance_to_zone_price);
  return candidates[0] ?? null;
}

function findNearestResistance(levels: OperationalSRLevel[], currentPrice: number): OperationalSRLevel | null {
  const candidates = levels.filter(level =>
    level.active_barrier && level.zone_high >= currentPrice,
  );
  candidates.sort((a, b) => a.distance_to_zone_price - b.distance_to_zone_price);
  return candidates[0] ?? null;
}

function isPriceInsideZone(price: number, zoneLow: number, zoneHigh: number): boolean {
  return price >= zoneLow && price <= zoneHigh;
}

function distanceToZonePrice(price: number, zoneLow: number, zoneHigh: number): number {
  if (price < zoneLow) return zoneLow - price;
  if (price > zoneHigh) return price - zoneHigh;
  return 0;
}

function selectNearestLevels(
  levels: OperationalSRLevel[],
  side: OperationalLevelSide,
  currentPrice: number,
): OperationalSRLevel[] {
  return levels
    .filter(level => {
      if (!level.active_barrier || level.status === 'BROKEN') return false;
      const inside = isPriceInsideZone(currentPrice, level.zone_low, level.zone_high);
      if (side === 'SUPPORT') return level.zone_high < currentPrice || inside;
      return level.zone_low > currentPrice || inside;
    })
    .sort((a, b) =>
      distanceToZonePrice(currentPrice, a.zone_low, a.zone_high)
      - distanceToZonePrice(currentPrice, b.zone_low, b.zone_high)
    )
    .slice(0, MAX_NEAREST_LEVELS_PER_SIDE);
}

function selectStrongestLevel(levels: OperationalSRLevel[]): OperationalSRLevel | null {
  return levels
    .filter(level => level.active_barrier && level.status !== 'BROKEN')
    .sort((a, b) => b.strength - a.strength)[0] ?? null;
}

function makeStructuralObstacle(
  level: OperationalSRLevel,
  currentPrice: number,
): { side: 'ABOVE' | 'BELOW'; obstacle: OperationalStructureObstacle } | null {
  if (!level.active_barrier || level.status === 'BROKEN') return null;

  let side: 'ABOVE' | 'BELOW';
  let obstaclePrice: number;
  let distance: number;

  if (level.zone_low > currentPrice) {
    side = 'ABOVE';
    obstaclePrice = level.zone_low;
    distance = (level.zone_low - currentPrice) / EURUSD_PIP_SIZE;
  } else if (level.zone_high < currentPrice) {
    side = 'BELOW';
    obstaclePrice = level.zone_high;
    distance = (currentPrice - level.zone_high) / EURUSD_PIP_SIZE;
  } else if (level.type === 'RESISTANCE') {
    side = 'ABOVE';
    obstaclePrice = level.zone_high;
    distance = Math.max(0, (level.zone_high - currentPrice) / EURUSD_PIP_SIZE);
  } else {
    side = 'BELOW';
    obstaclePrice = level.zone_low;
    distance = Math.max(0, (currentPrice - level.zone_low) / EURUSD_PIP_SIZE);
  }

  return {
    side,
    obstacle: {
      obstacle_ref: `M5_OBSTACLE_${level.level_ref}`,
      obstacle_class: 'STRUCTURAL_LEVEL',
      source_type: level.type,
      price: obstaclePrice,
      zone_low: level.zone_low,
      zone_high: level.zone_high,
      strength: level.strength,
      strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
      distance_from_current_price_pips: distance,
      source_level_ref: level.level_ref,
      source: 'SUPPORT_RESISTANCE_ENGINE',
    },
  };
}

function buildStructuralObstacles(
  supportLevels: OperationalSRLevel[],
  resistanceLevels: OperationalSRLevel[],
  currentPrice: number,
): {
  above: OperationalStructureObstacle[];
  below: OperationalStructureObstacle[];
} {
  const above: OperationalStructureObstacle[] = [];
  const below: OperationalStructureObstacle[] = [];

  for (const level of [...supportLevels, ...resistanceLevels]) {
    const mapped = makeStructuralObstacle(level, currentPrice);
    if (!mapped) continue;
    if (mapped.side === 'ABOVE') above.push(mapped.obstacle);
    else below.push(mapped.obstacle);
  }

  above.sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips);
  below.sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips);
  return { above, below };
}

function countTrue(values: boolean[]): number {
  return values.reduce((count, value) => count + (value ? 1 : 0), 0);
}

function mapBias(value: unknown): OperationalStructureBias | null {
  if (value === 'UPTREND') return 'ALCISTA';
  if (value === 'DOWNTREND') return 'BAJISTA';
  if (value === 'RANGE') return 'LATERAL';
  return null;
}

function buildBreakoutPressure(args: {
  nearestSupport: OperationalSRLevel | null;
  nearestResistance: OperationalSRLevel | null;
  garchRegime: string;
  bullishBOS: boolean;
  bearishBOS: boolean;
  resistanceBreached: boolean;
  supportBreached: boolean;
}): OperationalBreakoutPressure {
  const compression = args.garchRegime === 'SQUEEZE';
  const resistanceNear = args.nearestResistance !== null
    && args.nearestResistance.distance_to_zone_atr <= BREAKOUT_PROXIMITY_ATR;
  const supportNear = args.nearestSupport !== null
    && args.nearestSupport.distance_to_zone_atr <= BREAKOUT_PROXIMITY_ATR;
  const bullishFlags = [
    compression && resistanceNear,
    args.bullishBOS,
    args.resistanceBreached,
  ];
  const bearishFlags = [
    compression && supportNear,
    args.bearishBOS,
    args.supportBreached,
  ];
  const bullishCount = countTrue(bullishFlags);
  const bearishCount = countTrue(bearishFlags);
  const maxCount = Math.max(bullishCount, bearishCount);
  const score = maxCount / 3;

  let direction: OperationalBreakoutPressure['possible_direction'] = 'NONE';
  if (args.bullishBOS || args.resistanceBreached) direction = 'UP';
  if (args.bearishBOS || args.supportBreached) direction = direction === 'UP' ? 'BOTH' : 'DOWN';
  if (direction === 'NONE' && compression && (resistanceNear || supportNear)) {
    if (resistanceNear && supportNear) {
      const upDistance = args.nearestResistance!.distance_to_zone_atr;
      const downDistance = args.nearestSupport!.distance_to_zone_atr;
      direction = Math.abs(upDistance - downDistance) < 1e-9
        ? 'BOTH'
        : upDistance < downDistance ? 'UP' : 'DOWN';
    } else {
      direction = resistanceNear ? 'UP' : 'DOWN';
    }
  }
  if (direction === 'NONE' && bullishCount > bearishCount) direction = 'UP';
  if (direction === 'NONE' && bearishCount > bullishCount) direction = 'DOWN';
  if (direction === 'NONE' && bullishCount > 0 && bearishCount > 0) direction = 'BOTH';

  let state: OperationalBreakoutPressure['state'] = 'NO_BREAKOUT_EVIDENCE';
  if (args.bullishBOS && args.resistanceBreached && args.bearishBOS && args.supportBreached) {
    state = 'CONFLICTING_BREAKOUT_EVIDENCE';
  } else if (args.bullishBOS && args.resistanceBreached) {
    state = 'BULLISH_BOS_AND_RESISTANCE_BREACH';
  } else if (args.bearishBOS && args.supportBreached) {
    state = 'BEARISH_BOS_AND_SUPPORT_BREACH';
  } else if (args.bullishBOS) {
    state = 'BULLISH_BOS_DETECTED';
  } else if (args.bearishBOS) {
    state = 'BEARISH_BOS_DETECTED';
  } else if (args.resistanceBreached) {
    state = 'RESISTANCE_BREACHED_WAITING_BOS';
  } else if (args.supportBreached) {
    state = 'SUPPORT_BREACHED_WAITING_BOS';
  } else if (compression && resistanceNear && supportNear) {
    state = 'COMPRESSION_INSIDE_RANGE';
  } else if (compression && resistanceNear) {
    state = 'COMPRESSION_NEAR_RESISTANCE';
  } else if (compression && supportNear) {
    state = 'COMPRESSION_NEAR_SUPPORT';
  } else if (resistanceNear) {
    state = 'APPROACHING_RESISTANCE';
  } else if (supportNear) {
    state = 'APPROACHING_SUPPORT';
  }

  let nearestBoundary: OperationalBreakoutPressure['nearest_boundary'] = 'NONE';
  let boundaryDistance: number | null = null;
  if (resistanceNear && supportNear) {
    nearestBoundary = 'BOTH';
    boundaryDistance = Math.min(
      args.nearestResistance!.distance_to_zone_atr,
      args.nearestSupport!.distance_to_zone_atr,
    );
  } else if (resistanceNear) {
    nearestBoundary = 'RESISTANCE';
    boundaryDistance = args.nearestResistance!.distance_to_zone_atr;
  } else if (supportNear) {
    nearestBoundary = 'SUPPORT';
    boundaryDistance = args.nearestSupport!.distance_to_zone_atr;
  } else if (direction === 'UP' && args.nearestResistance) {
    nearestBoundary = 'RESISTANCE';
    boundaryDistance = args.nearestResistance.distance_to_zone_atr;
  } else if (direction === 'DOWN' && args.nearestSupport) {
    nearestBoundary = 'SUPPORT';
    boundaryDistance = args.nearestSupport.distance_to_zone_atr;
  }

  return {
    state,
    possible_direction: direction,
    nearest_boundary: nearestBoundary,
    boundary_distance_atr: boundaryDistance,
    proximity_threshold_atr: BREAKOUT_PROXIMITY_ATR,
    volatility_compression: compression,
    bullish_bos: args.bullishBOS,
    bearish_bos: args.bearishBOS,
    resistance_breached: args.resistanceBreached,
    support_breached: args.supportBreached,
    bullish_evidence_count: bullishCount,
    bearish_evidence_count: bearishCount,
    evidence_count_max: 3,
    evidence_score: clamp01(score),
    score_semantics: 'EVIDENCE_COUNT_NOT_CALIBRATED_PROBABILITY',
  };
}

/**
 * Calculate the M5 operational price structure from producer outputs.
 * Return null when a required contract is absent, malformed, or misaligned.
 */
export function calculateOperationalStructureCluster(
  predictions: Record<string, unknown>,
  context: OperationalStructureContext,
): OperationalStructureClusterOutput | null {
  if (
    !isDict(predictions) ||
    !context ||
    context.timeframe !== 'M5' ||
    context.candleClosed !== true ||
    typeof context.symbol !== 'string' ||
    !['EURUSD', 'EUR/USD'].includes(context.symbol.replace(/\s/g, '').toUpperCase()) ||
    !finitePositive(context.currentPrice) ||
    !finitePositive(context.currentATR)
  ) return null;

  const contextTimestamp = normalizeTimestamp(context.barTimestamp);
  if (contextTimestamp === null) return null;

  const structurePred = getPrediction(predictions, IDS.marketStructure);
  const srPred = getPrediction(predictions, IDS.supportResistance);
  const garchPred = getPrediction(predictions, IDS.garch);

  const structure = getMetadata(structurePred, IDS.marketStructure);
  const sr = getMetadata(srPred, IDS.supportResistance);
  const garch = getMetadata(garchPred, IDS.garch);

  if (!structurePred || !srPred || !garchPred ||
      !structure || !sr || !garch) return null;

  const bias = mapBias(structurePred.trend);
  const marketState = structurePred.market_state ?? structure.structure_type;
  const bosEvents = structure.BOS_events;
  const chochEvents = structure.CHOCH_events;
  const swingHighs = validateSwingArray(structure.swing_highs_enriched, 'HIGH');
  const swingLows = validateSwingArray(structure.swing_lows_enriched, 'LOW');

  if (
    bias === null || typeof marketState !== 'string' ||
    !Array.isArray(bosEvents) || !bosEvents.every(x => typeof x === 'string') ||
    !Array.isArray(chochEvents) || !chochEvents.every(x => typeof x === 'string') ||
    swingHighs === null || swingLows === null ||
    swingHighs.length < 1 || swingLows.length < 1
  ) return null;

  const currentPrice = context.currentPrice;
  const currentATR = context.currentATR;
  const srTimestampRaw = sr.current_timestamp;
  const srTimestamp =
    typeof srTimestampRaw === 'number' || typeof srTimestampRaw === 'string'
      ? normalizeTimestamp(srTimestampRaw)
      : null;
  if (srTimestamp !== null && srTimestamp !== contextTimestamp) return null;
  const srTimestampQuality: OperationalStructureClusterOutput['data_quality']['support_resistance_timestamp'] =
    srTimestamp === contextTimestamp
      ? 'MATCHED'
      : 'NOT_VERIFIABLE_PROVIDER_TIMESTAMP_MISSING';

  if (!Array.isArray(sr.support_levels) || !Array.isArray(sr.resistance_levels)) return null;
  const supportLevels: OperationalSRLevel[] = [];
  const resistanceLevels: OperationalSRLevel[] = [];

  for (const raw of sr.support_levels) {
    const level = validateSRSLevel(raw, 'SUPPORT', currentPrice, currentATR);
    if (!level) return null;
    supportLevels.push(level);
  }
  for (const raw of sr.resistance_levels) {
    const level = validateSRSLevel(raw, 'RESISTANCE', currentPrice, currentATR);
    if (!level) return null;
    resistanceLevels.push(level);
  }

  supportLevels.sort((a, b) => a.distance_to_zone_price - b.distance_to_zone_price);
  resistanceLevels.sort((a, b) => a.distance_to_zone_price - b.distance_to_zone_price);
  applyRelativeStrengthClasses(
    [...supportLevels, ...resistanceLevels].filter(level => level.status !== 'BROKEN'),
  );

  const nearestSupport = findNearestSupport(supportLevels, currentPrice);
  const nearestResistance = findNearestResistance(resistanceLevels, currentPrice);

  const nearestSupports = selectNearestLevels(supportLevels, 'SUPPORT', currentPrice);
  const nearestResistances = selectNearestLevels(resistanceLevels, 'RESISTANCE', currentPrice);
  const strongestSupport = selectStrongestLevel(supportLevels);
  const strongestResistance = selectStrongestLevel(resistanceLevels);
  const structuralObstacles = buildStructuralObstacles(
    supportLevels,
    resistanceLevels,
    currentPrice,
  );
  const nearestObstacleAbove = structuralObstacles.above[0] ?? null;
  const nearestObstacleBelow = structuralObstacles.below[0] ?? null;

  const volatility = garch.volatility;
  const volatilityZ = garch.volatility_z;
  const volatilityForecast = garch.volatility_forecast;
  const garchRegime = garch.garch_regime;
  const garchPhase = garch.phase;
  if (
    !finitePositive(volatility) ||
    (volatilityZ !== null && !finite(volatilityZ)) ||
    !finitePositive(volatilityForecast) ||
    typeof garchRegime !== 'string' || !GARCH_REGIMES.has(garchRegime) ||
    !['EXPANSION', 'CONTRACTION', 'STABLE'].includes(garchPhase)
  ) return null;

  const bollingerPresent = Object.prototype.hasOwnProperty.call(predictions, IDS.bollinger);
  const bollingerPred = getPrediction(predictions as Dict, IDS.bollinger);
  const bollinger = getMetadata(bollingerPred, IDS.bollinger);
  const bollingerShapeValid = !!bollinger
    && ['SQUEEZE', 'NORMAL', 'EXPANSION', 'EXTREME EXPANSION'].includes(bollinger.regime_state)
    && finite(bollinger.vci)
    && finite(bollinger.emi);
  const compressionState: OperationalCompressionState = !bollingerShapeValid
    ? 'INDETERMINATE'
    : bollinger!.regime_state === 'SQUEEZE' ? 'HIGH' : 'NONE';
  const compressionScore = bollingerShapeValid ? bollinger!.vci as number : null;
  const bollingerExpanding = bollingerShapeValid
    && (bollinger!.regime_state === 'EXPANSION' || bollinger!.regime_state === 'EXTREME EXPANSION');
  const expansionMomentum = bollingerExpanding && garchPhase === 'EXPANSION'
    ? bollinger!.emi as number
    : null;

  const lastSwingHigh = swingHighs[swingHighs.length - 1];
  const lastSwingLow = swingLows[swingLows.length - 1];
  const lastSwingHighPrice = lastSwingHigh?.price ?? null;
  const lastSwingLowPrice = lastSwingLow?.price ?? null;
  const operationalBosEvents = mapStructuralEvents(bosEvents, 'BOS', lastSwingHighPrice, lastSwingLowPrice);
  const operationalChochEvents = mapStructuralEvents(chochEvents, 'CHOCH', lastSwingHighPrice, lastSwingLowPrice);
  const protectedSwings = buildProtectedSwings(structurePred.trend, swingHighs, swingLows, chochEvents);

  const resistanceBreached = resistanceLevels.some(level =>
    level.status === 'BROKEN' && currentPrice > level.zone_high,
  );
  const supportBreached = supportLevels.some(level =>
    level.status === 'BROKEN' && currentPrice < level.zone_low,
  );
  const bullishBOS = bosEvents.includes('BOS_BULLISH');
  const bearishBOS = bosEvents.includes('BOS_BEARISH');

  const operationalBreakoutEvents = buildBreakoutEvents(sr);
  const spatialEvidence: OperationalSpatialEvidence[] = [];
  const addSwingEvidence = (items: SwingReference[], category: 'SWING_HIGH' | 'SWING_LOW') => {
    for (const item of items) spatialEvidence.push({
      evidence_ref: `M5_${category}_${item.index}_${item.price}`,
      category, source: 'MARKET_STRUCTURE_ENGINE', producer_type: category,
      price: item.price, zone_low: item.price, zone_high: item.price,
      timestamp: null, source_bar_index: item.index, strength: null,
      evidence_basis: 'Swing {index,price,type} reportado por MarketStructureEngineV2; el productor no informa timestamp ni prominencia.',
    });
  };
  addSwingEvidence(swingHighs, 'SWING_HIGH');
  addSwingEvidence(swingLows, 'SWING_LOW');
  for (const item of [...protectedSwings.highs, ...protectedSwings.lows]) spatialEvidence.push({
    evidence_ref: item.swing_ref,
    category: item.type === 'HIGH' ? 'PROTECTED_HIGH' : 'PROTECTED_LOW',
    source: 'MARKET_STRUCTURE_ENGINE', producer_type: item.protection_status,
    price: item.price, zone_low: item.price, zone_high: item.price,
    timestamp: null, source_bar_index: item.origin_index, strength: null,
    evidence_basis: item.protection_basis,
  });
  const addEventEvidence = (items: OperationalStructureEvent[]) => {
    for (const item of items) {
      if (item.level_price === null) continue;
      spatialEvidence.push({
        evidence_ref: item.event_ref,
        category: item.event_type === 'BOS' ? 'BOS'
          : item.event_type === 'CHOCH' ? 'CHOCH' : 'STRUCTURAL_BREAKOUT',
        source: item.source, producer_type: item.direction,
        price: item.level_price, zone_low: item.level_price, zone_high: item.level_price,
        timestamp: item.event_timestamp, source_bar_index: item.source_bar_index,
        strength: null, evidence_basis: item.evidence,
      });
    }
  };
  addEventEvidence(operationalBosEvents);
  addEventEvidence(operationalChochEvents);
  addEventEvidence(operationalBreakoutEvents);
  for (const level of [...supportLevels, ...resistanceLevels]) {
    level.analysis = buildLevelAnalysis(level, spatialEvidence);
  }

  const breakoutPressure = buildBreakoutPressure({
    nearestSupport,
    nearestResistance,
    garchRegime,
    bullishBOS,
    bearishBOS,
    resistanceBreached,
    supportBreached,
  });

  const isRange = bias === 'LATERAL' || marketState === 'RANGE' || marketState === 'MANIPULATION / RANGE';
  const isManipulationRange = marketState === 'MANIPULATION / RANGE';
  const bullishPostBreakout = bullishBOS && resistanceBreached;
  const bearishPostBreakout = bearishBOS && supportBreached;
  const postBreakout = bullishPostBreakout || bearishPostBreakout;
  const compressionNearBoundary = breakoutPressure.state === 'COMPRESSION_NEAR_RESISTANCE'
    || breakoutPressure.state === 'COMPRESSION_NEAR_SUPPORT'
    || breakoutPressure.state === 'COMPRESSION_INSIDE_RANGE';
  let structureState: OperationalStructureState;
  if (postBreakout) {
    structureState = 'POST_BREAKOUT';
  } else if (compressionNearBoundary) {
    structureState = 'BREAKOUT_IMMINENT';
  } else if (isRange) {
    structureState = isManipulationRange ? 'WEAK_CONSOLIDATION' : 'HEALTHY_CONSOLIDATION';
  } else {
    structureState = 'HEALTHY_TREND';
  }

  let marketCondition: OperationalMarketCondition;
  if (isRange) marketCondition = isManipulationRange ? 'CONSOLIDATION' : 'RANGE';
  else marketCondition = 'TRENDING';

  const rangeBounds = isRange && nearestSupport && nearestResistance
    && nearestSupport.zone_high < nearestResistance.zone_low
    ? {
        lower_zone_low: nearestSupport.zone_low,
        lower_zone_high: nearestSupport.zone_high,
        upper_zone_low: nearestResistance.zone_low,
        upper_zone_high: nearestResistance.zone_high,
      }
    : null;

  const volatilityStress = garchRegime === 'HIGH_VOLATILITY' || garchRegime === 'EXTREME_VOLATILITY';
  const volatilityCompression = garchRegime === 'SQUEEZE';
  const rangeZones = buildRangeZones(
    isRange, swingHighs, swingLows, resistanceLevels, supportLevels, marketState,
  );
  const nearestStructuralResistance = structuralObstacles.above
    .filter(item => item.source_type === 'RESISTANCE')[0] ?? null;
  const nearestStructuralSupport = structuralObstacles.below
    .filter(item => item.source_type === 'SUPPORT')[0] ?? null;
  const structureDataStatus: OperationalStructureDataStatus = !bollingerPresent
    ? 'PARTIAL'
    : bollingerShapeValid ? 'VALID' : 'INVALID';
  const levelAnalysisCount = supportLevels.length + resistanceLevels.length;
  const levelStructuralEvidenceCount = [...supportLevels, ...resistanceLevels]
    .reduce((sum, level) => sum + level.analysis.related_structural_evidence_count, 0);

  const output: OperationalStructureClusterOutput = {
    operational_structure_state: structureState,
    operational_breakout_probability: breakoutPressure.evidence_score,
    operational_structure_quality: 1,
    operational_structure_data_status: structureDataStatus,
    operational_level_analysis_count: levelAnalysisCount,
    operational_level_structural_evidence_count: levelStructuralEvidenceCount,
    operational_level_analysis_scope: 'CURRENT_CYCLE_ONLY',

    timeframe: 'M5',
    symbol: context.symbol,
    bar_timestamp: context.barTimestamp,
    candle_closed: true,
    current_price: currentPrice,
    current_atr: currentATR,
    operational_structure_bias: bias,
    operational_market_condition: marketCondition,
    market_structure_trend: structurePred.trend as 'UPTREND' | 'DOWNTREND' | 'RANGE',
    market_structure_state: marketState,

    last_confirmed_swing_high: lastSwingHigh,
    last_confirmed_swing_low: lastSwingLow,
    operational_protected_highs: protectedSwings.highs,
    operational_protected_lows: protectedSwings.lows,

    operational_support_levels: supportLevels,
    operational_resistance_levels: resistanceLevels,
    nearest_operational_support: nearestSupport,
    nearest_operational_resistance: nearestResistance,
    operational_support_strength: nearestSupport?.strength ?? null,
    operational_resistance_strength: nearestResistance?.strength ?? null,
    operational_level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED',
    distance_to_support_pips: nearestSupport?.distance_to_zone_pips ?? null,
    distance_to_resistance_pips: nearestResistance?.distance_to_zone_pips ?? null,
    support_distance_status: nearestSupport
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_ACTIVE_LEVEL' : 'SR_DATA_MISSING',
    resistance_distance_status: nearestResistance
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_ACTIVE_LEVEL' : 'SR_DATA_MISSING',

    operational_nearest_supports: nearestSupports,
    operational_nearest_resistances: nearestResistances,
    operational_strongest_support: strongestSupport,
    operational_strongest_resistance: strongestResistance,
    operational_obstacles_above: structuralObstacles.above,
    operational_obstacles_below: structuralObstacles.below,
    operational_nearest_obstacle_above: nearestObstacleAbove,
    operational_nearest_obstacle_below: nearestObstacleBelow,
    operational_upside_structural_space_pips:
      nearestStructuralResistance?.distance_from_current_price_pips ?? null,
    operational_downside_structural_space_pips:
      nearestStructuralSupport?.distance_from_current_price_pips ?? null,
    operational_upside_space_status: nearestStructuralResistance
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING',
    operational_downside_space_status: nearestStructuralSupport
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING',
    operational_nearest_structural_resistance: nearestStructuralResistance,
    operational_nearest_structural_support: nearestStructuralSupport,

    operational_range_bounds: rangeBounds,
    operational_range_zones: rangeZones,

    bos_events: [...bosEvents],
    choch_events: [...chochEvents],
    operational_bos_events: operationalBosEvents,
    operational_choch_events: operationalChochEvents,
    operational_breakout_events: operationalBreakoutEvents,
    operational_compression_state: compressionState,
    operational_compression_score: compressionScore,
    operational_expansion_momentum: expansionMomentum,

    operational_volatility_context: {
      regime: garchRegime,
      volatility,
      volatility_z: volatilityZ,
      volatility_forecast: volatilityForecast,
      stress: volatilityStress,
      compression: volatilityCompression,
    },
    breakout_pressure: breakoutPressure,

    data_quality: {
      providers: {
        market_structure: true,
        support_resistance: true,
        garch: true,
        bollinger: bollingerShapeValid,
      },
      support_level_count: supportLevels.length,
      resistance_level_count: resistanceLevels.length,
      analysis_windows_bars: {
        market_structure: MARKET_STRUCTURE_SOURCE_WINDOW,
        support_resistance: SUPPORT_RESISTANCE_SOURCE_WINDOW,
      },
      support_resistance_timestamp: srTimestampQuality,
      level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED',
      same_m5_series_required: true,
      same_m5_series_verification: 'NOT_EXPORTED_BY_PRODUCER_METADATA',
      support_resistance_timestamp_scope: 'NOT_EXPORTED_BY_PRODUCER',
    },
  };

  const activeLevels = [...supportLevels, ...resistanceLevels].filter(level => level.status !== 'BROKEN');
  if (
    !inRange(output.operational_breakout_probability, 0, 1) ||
    !inRange(output.operational_structure_quality, 0, 1) ||
    !finite(output.current_price) ||
    !finite(output.current_atr) ||
    !supportLevels.every(level => inRange(level.strength, 0, 1)) ||
    !resistanceLevels.every(level => inRange(level.strength, 0, 1)) ||
    !activeLevels.every(level => inRange(level.strength_percentile, 0, 1))
  ) return null;

  return Object.freeze(output);
}
