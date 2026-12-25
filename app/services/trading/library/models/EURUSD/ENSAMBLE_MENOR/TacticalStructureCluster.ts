import { TacticalStructureState } from '../../../../core/TacticalStructureState';

/**
 * NEXUS EUR/USD — TACTICAL STRUCTURE CLUSTER M15
 * ENSAMBLE MENOR / CAPA 4
 * Version: 2.2.0
 *
 * PURPOSE
 *   Describe the M15 price structure and its actual support/resistance walls.
 *   This cluster complements TacticalTrendCluster M15:
 *     - TacticalTrendCluster describes trend behaviour and evolution.
 *     - TacticalStructureCluster describes price geometry, levels, protection,
 *       break conditions and structural deterioration.
 *
 * TIMEFRAME POLICY
 *   - This cluster consumes M15 predictions only.
 *   - It never reads H1 or M5 predictions.
 *   - M5 remains the operational directional authority in Nexus.
 *
 * REQUIRED PRODUCERS — CONTRACTOS VERIFICADOS
 *   C1 MENOR / M15 (contexto explícito del llamador):
 *     último enrichedCandles[].close, caeMenor.atr_absolute y .time.
 *   math_basic_market_structure_v2:
 *     prediction.trend, prediction.market_state,
 *     metadata.structure_type, BOS_events, CHOCH_events,
 *     swing_highs_enriched[], swing_lows_enriched[] ({index, price, type}).
 *   math_basic_sr_v2 v2.3.0:
 *     metadata.support_levels[], resistance_levels[] y sus métricas geométricas.
 *     No exporta current_price/current_atr/current_timestamp.
 *   math_garch_volatility v2.2.0:
 *     volatility, volatility_z, garch_regime, phase, volatility_forecast.
 *   math_basic_bollinger_v1 (OPCIONAL):
 *     vci, emi, regime_state. Si falta, la compresión queda INDETERMINATE.
 *
 * ZERO OVERLAP WITH TacticalReversalCluster:
 *   - TacticalReversalCluster owns: reversal detection, protected swing break & geometric sequence → REVERSAL
 *   - This cluster uses: market_structure_v2, sr_v2 + garch (CONTEXT ONLY) → STRUCTURE, S/R & SPACE
 *
 * SEMANTIC SAFEGUARDS
 *   - S/R levels and their prices come from SupportResistanceEngineV2.
 *   - MarketStructure supplies swings, BOS and CHOCH.
 *   - This cluster does not invent levels or persistent level history.
 *   - SupportResistanceEngineV2 statuses are preserved exactly:
 *       ACTIVE | TESTED | BROKEN | INDETERMINATE.
 *     RETESTED / FLIPPED / INVALIDATED require the separate persistent
 *     SupportResistanceOrchestrator; they are not fabricated here.
 *   - H1 structural skeleton is preserved at M15: S/R, relative strength classes,
 *     per-level structural evidence, protected swings, rich BOS/CHOCH/breakout
 *     events, range zones, compression metrics, obstacles and structural space.
 *   - Every calculation uses M15 producers and the M15 C1 candle only.
 *   - No H1/M5 data or LiquidityMapEngineV1 producer is imported.
 *   - S/R levels, zones, pivots, contacts, rejections, strength and status
 *     come from math_basic_sr_v2 using geometric structural evidence only.
 *   - This cluster does not consume volume, OrderFlow or liquidity metadata.
 *   - Scores are evidence scores, not calibrated probabilities.
 *   - GARCH extreme volatility is stress context, not automatic reversal.
 *   - Monte Carlo percentiles are deliberately not used as S/R levels.
 */

/**
 * AVISOS IMPORTANTES — INTERPRETACIÓN OBLIGATORIA
 *
 * AVISO 1 — RESISTANCE_BREACHED_WAITING_BOS
 * Significa: UNA RESISTENCIA ANTERIOR YA FUE ROTA Y SUPERADA POR EL PRECIO,
 * PERO TODAVÍA NO EXISTE CONFIRMACIÓN BOS ALCISTA.
 *
 * NO significa que la resistencia más cercana esté rota.
 *
 * AVISO 2 — boundary_distance_atr = 0
 * Significa: EL PRECIO ESTÁ DENTRO DE LA ZONA DE LA RESISTENCIA
 * MÁS CERCANA. LA ESTÁ PENETRANDO, PERO TODAVÍA NO HA SUPERADO
 * SU LÍMITE SUPERIOR (zone_high).
 *
 * NO significa que la resistencia inmediata esté rota.
 *
 * DISTINCIÓN FUNDAMENTAL:
 * EL AVISO 1 HABLA DE UNA RESISTENCIA ANTERIOR.
 * EL AVISO 2 HABLA DE LA RESISTENCIA ACTUAL MÁS CERCANA.
 *
 * SON DOS NIVELES DIFERENTES. NUNCA DEBEN INTERPRETARSE COMO
 * SI DESCRIBIERAN LA MISMA RESISTENCIA.
 */

export type TacticalStructureBias = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type TacticalMarketCondition =
  | 'TRENDING'
  | 'RANGE'
  | 'CONSOLIDATION'
  | 'TRANSITION'
  | 'INDETERMINATE';

export type TacticalLevelStatus =
  | 'ACTIVE'
  | 'TESTED'
  | 'BROKEN'
  | 'INDETERMINATE';

export type TacticalLevelSide = 'SUPPORT' | 'RESISTANCE';

export interface TacticalStructureContext {
  timeframe: 'M15';
  symbol: string;
  barTimestamp: string | number;
  candleClosed: boolean;
  /** Último enrichedCandles[].close de C1 MENOR/M15. */
  currentPrice: number;
  /** caeMenor.atr_absolute de C1 MENOR/M15. */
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

export type TacticalStrengthClass = 'WEAK' | 'MODERATE' | 'STRONG' | 'MAJOR' | 'UNCLASSIFIED';
export type TacticalStrengthClassBasis = 'RELATIVE_QUARTILE_CURRENT_CYCLE' | 'NO_NUMERIC_STRENGTH';
export type TacticalStructureDataStatus = 'VALID' | 'PARTIAL' | 'INSUFFICIENT' | 'INVALID';
export type TacticalCompressionState = 'NONE' | 'LOW' | 'MODERATE' | 'HIGH' | 'INDETERMINATE';

export interface TacticalSRStrengthComponents {
  pivot_quality: number;
  interaction_quality: number;
  rejection_quality: number;
  geometry_quality: number;
  freshness_quality: number;
}

export interface TacticalSRLevel {
  level_ref: string;
  timeframe: 'M15';
  type: TacticalLevelSide;
  price: number;
  zone_low: number;
  zone_high: number;

  // Geometric structural score supplied by SupportResistanceEngineV2 v2.3.0.
  strength: number;
  strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1';
  strength_components: TacticalSRStrengthComponents;
  strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED';
  /** Clasificación relativa entre los niveles M15 del ciclo actual. */
  strength_class: TacticalStrengthClass;
  strength_class_basis: TacticalStrengthClassBasis;
  strength_percentile: number | null;
  /** Expediente estructural M15 del nivel; no incluye liquidez ni FVG. */
  analysis: TacticalStructureLevelAnalysis;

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
  status: TacticalLevelStatus;

  // Derived from the actual zone edge and the current M15 close.
  distance_to_zone_price: number;
  distance_to_zone_pips: number;
  distance_to_zone_atr: number;
  active_barrier: boolean;
  observed_rejection: boolean;
}

export interface TacticalStructureObstacle {
  obstacle_ref: string;
  obstacle_class: 'STRUCTURAL_LEVEL';
  source_type: TacticalLevelSide;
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

export interface TacticalLevelEvidence {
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

export interface TacticalStructureLevelAnalysis {
  analysis_status: 'COMPLETE' | 'INSUFFICIENT';
  structural: {
    related_swings: TacticalLevelEvidence[];
    related_protected_levels: TacticalLevelEvidence[];
    related_bos: TacticalLevelEvidence[];
    related_choch: TacticalLevelEvidence[];
    related_breakouts: TacticalLevelEvidence[];
    source_status: 'EVIDENCE_FOUND' | 'NO_RELATED_EVIDENCE' | 'UNAVAILABLE';
  };
  nearest_references_by_category: TacticalLevelEvidence[];
  related_structural_evidence_count: number;
}

export interface TacticalProtectedSwing {
  swing_ref: string;
  symbol: 'EURUSD';
  timeframe: 'M15';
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

export interface TacticalStructureEvent {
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

export interface TacticalRangeZone {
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

export interface TacticalBreakoutPressure {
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

export interface TacticalStructureOutput {
  // Existing C5-compatible contract. The numeric aliases are evidence scores,
  // not statistically calibrated probabilities.
  tactical_structure_state: TacticalStructureState;
  tactical_breakout_probability: number;

  // Cobertura de fuentes y estado de datos (no calidad predictiva).
  tactical_structure_quality: number;
  tactical_structure_data_status: TacticalStructureDataStatus;
  tactical_level_analysis_count: number;
  tactical_level_structural_evidence_count: number;
  tactical_level_analysis_scope: 'CURRENT_CYCLE_ONLY';

  // Explicit structural identity.
  timeframe: 'M15';
  symbol: string;
  bar_timestamp: string | number;
  candle_closed: true;
  current_price: number;
  current_atr: number;
  tactical_structure_bias: TacticalStructureBias;
  tactical_market_condition: TacticalMarketCondition;
  market_structure_trend: 'UPTREND' | 'DOWNTREND' | 'RANGE';
  market_structure_state: string;
  // Confirmed swing geometry.
  last_confirmed_swing_high: SwingReference | null;
  last_confirmed_swing_low: SwingReference | null;
  tactical_protected_highs: TacticalProtectedSwing[];
  tactical_protected_lows: TacticalProtectedSwing[];

  // Actual M15 support/resistance walls from SupportResistanceEngineV2.
  tactical_support_levels: TacticalSRLevel[];
  tactical_resistance_levels: TacticalSRLevel[];
  nearest_tactical_support: TacticalSRLevel | null;
  nearest_tactical_resistance: TacticalSRLevel | null;
  tactical_support_strength: number | null;
  tactical_resistance_strength: number | null;
  tactical_level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED';
  distance_to_support_pips: number | null;
  distance_to_resistance_pips: number | null;
  support_distance_status: 'MEASURED' | 'NO_ACTIVE_LEVEL' | 'SR_DATA_MISSING';
  resistance_distance_status: 'MEASURED' | 'NO_ACTIVE_LEVEL' | 'SR_DATA_MISSING';

  // H1-style M15 enrichment: no new producer and no timeframe mixing.
  tactical_nearest_supports: TacticalSRLevel[];
  tactical_nearest_resistances: TacticalSRLevel[];
  // Highest geometric structural score per side.
  tactical_strongest_support: TacticalSRLevel | null;
  tactical_strongest_resistance: TacticalSRLevel | null;
  tactical_obstacles_above: TacticalStructureObstacle[];
  tactical_obstacles_below: TacticalStructureObstacle[];
  tactical_nearest_obstacle_above: TacticalStructureObstacle | null;
  tactical_nearest_obstacle_below: TacticalStructureObstacle | null;
  tactical_upside_structural_space_pips: number | null;
  tactical_downside_structural_space_pips: number | null;
  tactical_upside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  tactical_downside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  tactical_nearest_structural_resistance: TacticalStructureObstacle | null;
  tactical_nearest_structural_support: TacticalStructureObstacle | null;

  // Valid only when MarketStructure says RANGE and both boundary levels exist.
  tactical_range_bounds: {
    lower_zone_low: number;
    lower_zone_high: number;
    upper_zone_low: number;
    upper_zone_high: number;
  } | null;
  tactical_range_zones: TacticalRangeZone[];

  // Se conservan las cadenas originales y se añaden eventos estructurados.
  bos_events: string[];
  choch_events: string[];
  tactical_bos_events: TacticalStructureEvent[];
  tactical_choch_events: TacticalStructureEvent[];
  tactical_breakout_events: TacticalStructureEvent[];

  tactical_compression_state: TacticalCompressionState;
  tactical_compression_score: number | null;
  /** EMI original de Bollinger; solo cuando Bollinger y GARCH indican expansión. */
  tactical_expansion_momentum: number | null;
  tactical_volatility_context: {
    regime: string;
    volatility: number;
    volatility_z: number | null;
    volatility_forecast: number;
    stress: boolean;
    compression: boolean;
  };
  breakout_pressure: TacticalBreakoutPressure;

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
    same_m15_series_required: true;
    same_m15_series_verification: 'NOT_EXPORTED_BY_PRODUCER_METADATA';
    support_resistance_timestamp_scope: 'NOT_EXPORTED_BY_PRODUCER';
  };
}

const IDS = {
  marketStructure: 'math_basic_market_structure_v2',
  supportResistance: 'math_basic_sr_v2',
  garch: 'math_garch_volatility',
  bollinger: 'math_basic_bollinger_v1',
} as const;

const EURUSD_PIP_SIZE = 0.0001;
// M15 analysis-window contract: MarketStructure slices 150 internally;
// SupportResistance receives the configured 75-bar window from the router.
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

const SR_STATUSES = new Set<TacticalLevelStatus>([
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
  expectedType: TacticalLevelSide,
  currentPrice: number,
  currentATR: number,
): TacticalSRLevel | null {
  if (!isDict(raw)) return null;
  if (typeof raw.level_ref !== 'string' || raw.level_ref.length === 0) return null;
  if (raw.type !== expectedType) return null;
  if (!finitePositive(raw.price) || !finitePositive(raw.zone_low) || !finitePositive(raw.zone_high)) return null;
  if (raw.zone_low > raw.price || raw.price > raw.zone_high || raw.zone_low > raw.zone_high) return null;
  if (!inRange(raw.strength, 0, 1)) return null;
  if (raw.strength_basis !== 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1') return null;
  if (!isDict(raw.strength_components)) return null;
  const strengthComponents: TacticalSRStrengthComponents = {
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
    timeframe: 'M15',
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

function emptyLevelAnalysis(): TacticalStructureLevelAnalysis {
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

function applyRelativeStrengthClasses(levels: TacticalSRLevel[]): void {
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
): TacticalStructureEvent[] {
  return eventNames.map((name, index) => {
    const bullish = name.endsWith('BULLISH');
    const bearish = name.endsWith('BEARISH');
    const direction: TacticalStructureEvent['direction'] = bullish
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
): { highs: TacticalProtectedSwing[]; lows: TacticalProtectedSwing[] } {
  const highs: TacticalProtectedSwing[] = [];
  const lows: TacticalProtectedSwing[] = [];
  if (trend === 'UPTREND' && swingLows.length > 0) {
    const pivot = swingLows[swingLows.length - 1];
    const threatened = chochEvents.includes('CHOCH_BEARISH');
    lows.push({
      swing_ref: `M15_PROTECTED_LOW_${pivot.index}_${pivot.price}`,
      symbol: 'EURUSD', timeframe: 'M15', type: 'LOW', price: pivot.price,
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
      swing_ref: `M15_PROTECTED_HIGH_${pivot.index}_${pivot.price}`,
      symbol: 'EURUSD', timeframe: 'M15', type: 'HIGH', price: pivot.price,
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

function buildBreakoutEvents(sr: Dict): TacticalStructureEvent[] {
  // SupportResistanceEngineV2 solo declara un evento de ruptura actual mediante
  // level_behavior + break_direction. No se transforma status=BROKEN en evento.
  if (sr.level_behavior !== 'BREAK') return [];
  if (sr.break_direction !== 'UP' && sr.break_direction !== 'DOWN') return [];
  return [{
    event_ref: `M15_SR_BREAK_${sr.break_direction}`,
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

interface TacticalSpatialEvidence {
  evidence_ref: string;
  category: TacticalLevelEvidence['category'];
  source: TacticalLevelEvidence['source'];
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
  level: TacticalSRLevel,
  evidence: TacticalSpatialEvidence,
): TacticalLevelEvidence {
  const overlaps = level.zone_low <= evidence.zone_high && level.zone_high >= evidence.zone_low;
  let gap = 0;
  if (evidence.zone_low > level.zone_high) gap = evidence.zone_low - level.zone_high;
  else if (level.zone_low > evidence.zone_high) gap = level.zone_low - evidence.zone_high;
  const combinedHalfWidth = (
    (level.zone_high - level.zone_low) + (evidence.zone_high - evidence.zone_low)
  ) / 2;
  const relation: TacticalLevelEvidence['relation'] = overlaps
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
  level: TacticalSRLevel,
  evidence: TacticalSpatialEvidence[],
): TacticalStructureLevelAnalysis {
  const related = evidence.map(item => relateEvidenceToLevel(level, item))
    .sort((a, b) => a.distance_from_level_pips - b.distance_from_level_pips);
  const nearestByCategory = new Map<TacticalLevelEvidence['category'], TacticalLevelEvidence>();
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
  resistanceLevels: TacticalSRLevel[],
  supportLevels: TacticalSRLevel[],
  marketState: string,
): TacticalRangeZone[] {
  if (!isRange || swingHighs.length === 0 || swingLows.length === 0) return [];
  const upper = Math.max(...swingHighs.map(item => item.price));
  const lower = Math.min(...swingLows.map(item => item.price));
  if (!finite(upper) || !finite(lower) || upper <= lower) return [];
  const upperLevel = resistanceLevels.reduce<TacticalSRLevel | null>((best, item) =>
    !best || Math.abs(item.price - upper) < Math.abs(best.price - upper) ? item : best, null);
  const lowerLevel = supportLevels.reduce<TacticalSRLevel | null>((best, item) =>
    !best || Math.abs(item.price - lower) < Math.abs(best.price - lower) ? item : best, null);
  return [{
    range_ref: `M15_RANGE_${lower}_${upper}`,
    upper_bound: upper, lower_bound: lower, midpoint: (upper + lower) / 2,
    width_pips: (upper - lower) / EURUSD_PIP_SIZE,
    upper_level_ref: upperLevel?.level_ref ?? null,
    lower_level_ref: lowerLevel?.level_ref ?? null,
    evidence: `MarketStructureEngineV2 informó ${marketState}; límites derivados de los swings M15 de su ventana actual.`,
    source: 'MARKET_STRUCTURE_ENGINE',
  }];
}

function findNearestSupport(levels: TacticalSRLevel[], currentPrice: number): TacticalSRLevel | null {
  const candidates = levels.filter(level =>
    level.active_barrier && level.zone_low <= currentPrice,
  );
  candidates.sort((a, b) => a.distance_to_zone_price - b.distance_to_zone_price);
  return candidates[0] ?? null;
}

function findNearestResistance(levels: TacticalSRLevel[], currentPrice: number): TacticalSRLevel | null {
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
  levels: TacticalSRLevel[],
  side: TacticalLevelSide,
  currentPrice: number,
): TacticalSRLevel[] {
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

function selectStrongestLevel(levels: TacticalSRLevel[]): TacticalSRLevel | null {
  return levels
    .filter(level => level.active_barrier && level.status !== 'BROKEN')
    .sort((a, b) => b.strength - a.strength)[0] ?? null;
}

function makeStructuralObstacle(
  level: TacticalSRLevel,
  currentPrice: number,
): { side: 'ABOVE' | 'BELOW'; obstacle: TacticalStructureObstacle } | null {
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
    // Si el cierre ya superó el núcleo de la resistencia, no contar su borde de salida como obstáculo frontal.
    if (currentPrice > level.price) return null;
    // Si el cierre está dentro de una resistencia, su borde superior es
    // la barrera que debe superar para salir de la zona al alza.
    side = 'ABOVE';
    obstaclePrice = level.zone_high;
    distance = Math.max(0, (level.zone_high - currentPrice) / EURUSD_PIP_SIZE);
  } else {
    // Si el cierre ya perforó el núcleo del soporte, no contar su borde de salida como obstáculo frontal.
    if (currentPrice < level.price) return null;
    // Si el cierre está dentro de un soporte, su borde inferior es
    // la barrera que debe atravesar para salir de la zona a la baja.
    side = 'BELOW';
    obstaclePrice = level.zone_low;
    distance = Math.max(0, (currentPrice - level.zone_low) / EURUSD_PIP_SIZE);
  }

  return {
    side,
    obstacle: {
      obstacle_ref: `M15_OBSTACLE_${level.level_ref}`,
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
  supportLevels: TacticalSRLevel[],
  resistanceLevels: TacticalSRLevel[],
  currentPrice: number,
): {
  above: TacticalStructureObstacle[];
  below: TacticalStructureObstacle[];
} {
  const above: TacticalStructureObstacle[] = [];
  const below: TacticalStructureObstacle[] = [];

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

function mapBias(value: unknown): TacticalStructureBias | null {
  if (value === 'UPTREND') return 'ALCISTA';
  if (value === 'DOWNTREND') return 'BAJISTA';
  if (value === 'RANGE') return 'LATERAL';
  return null;
}

function buildBreakoutPressure(args: {
  nearestSupport: TacticalSRLevel | null;
  nearestResistance: TacticalSRLevel | null;
  garchRegime: string;
  bullishBOS: boolean;
  bearishBOS: boolean;
  resistanceBreached: boolean;
  supportBreached: boolean;
}): TacticalBreakoutPressure {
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

  let direction: TacticalBreakoutPressure['possible_direction'] = 'NONE';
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

  let state: TacticalBreakoutPressure['state'] = 'NO_BREAKOUT_EVIDENCE';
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

  let nearestBoundary: TacticalBreakoutPressure['nearest_boundary'] = 'NONE';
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
 * Calculate the M15 tactical price structure from four producer outputs.
 * Return null when a required contract is absent, malformed, or misaligned.
 */
export function calculateTacticalStructureCluster(
  predictions: Record<string, unknown>,
  context: TacticalStructureContext,
): TacticalStructureOutput | null {
  if (
    !isDict(predictions) ||
    !context ||
    context.timeframe !== 'M15' ||
    context.candleClosed !== true ||
    typeof context.symbol !== 'string' ||
    !['EURUSD', 'EUR/USD'].includes(context.symbol.replace(/\s/g, '').toUpperCase()) ||
    !finitePositive(context.currentPrice) ||
    !finitePositive(context.currentATR)
  ) return null;

  const contextTimestamp = normalizeTimestamp(context.barTimestamp);
  if (contextTimestamp === null) return null;

  // 1. Resolve the exact current producer IDs and model_type contracts.
  const structurePred = getPrediction(predictions, IDS.marketStructure);
  const srPred = getPrediction(predictions, IDS.supportResistance);
  const garchPred = getPrediction(predictions, IDS.garch);

  const structure = getMetadata(structurePred, IDS.marketStructure);
  const sr = getMetadata(srPred, IDS.supportResistance);
  const garch = getMetadata(garchPred, IDS.garch);

  if (!structurePred || !srPred || !garchPred ||
      !structure || !sr || !garch) return null;

  // 2. MarketStructure: direction is in prediction.trend, not prediction.direction.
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

  // 3. SupportResistance: actual price zones and their producer-supplied metrics.
  // C1 MENOR/M15 es la autoridad de precio, ATR y tiempo del ciclo.
  // SupportResistanceEngineV2 exporta current_timestamp en metadata cuando recibe timestamps.
  const currentPrice = context.currentPrice;
  const currentATR = context.currentATR;
  const srTimestampRaw = sr.current_timestamp;
  const srTimestamp =
    typeof srTimestampRaw === 'number' || typeof srTimestampRaw === 'string'
      ? normalizeTimestamp(srTimestampRaw)
      : null;
  if (srTimestamp !== null && srTimestamp !== contextTimestamp) return null;
  const srTimestampQuality: TacticalStructureOutput['data_quality']['support_resistance_timestamp'] =
    srTimestamp === contextTimestamp
      ? 'MATCHED'
      : 'NOT_VERIFIABLE_PROVIDER_TIMESTAMP_MISSING';

  if (!Array.isArray(sr.support_levels) || !Array.isArray(sr.resistance_levels)) return null;
  const supportLevels: TacticalSRLevel[] = [];
  const resistanceLevels: TacticalSRLevel[] = [];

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

  // H1-style structural enrichment recalculated exclusively from M15 levels.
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

  // 4. GARCH v2.2.0: nombres reales del productor.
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

  // 5. Bollinger M15 es auxiliar opcional; VCI/EMI se conservan originales.
  const bollingerPresent = Object.prototype.hasOwnProperty.call(predictions, IDS.bollinger);
  const bollingerPred = getPrediction(predictions as Dict, IDS.bollinger);
  const bollinger = getMetadata(bollingerPred, IDS.bollinger);
  const bollingerShapeValid = !!bollinger
    && ['SQUEEZE', 'NORMAL', 'EXPANSION', 'EXTREME EXPANSION'].includes(bollinger.regime_state)
    && finite(bollinger.vci)
    && finite(bollinger.emi);
  const compressionState: TacticalCompressionState = !bollingerShapeValid
    ? 'INDETERMINATE'
    : bollinger!.regime_state === 'SQUEEZE' ? 'HIGH' : 'NONE';
  const compressionScore = bollingerShapeValid ? bollinger!.vci as number : null;
  const bollingerExpanding = bollingerShapeValid
    && (bollinger!.regime_state === 'EXPANSION' || bollinger!.regime_state === 'EXTREME EXPANSION');
  const expansionMomentum = bollingerExpanding && garchPhase === 'EXPANSION'
    ? bollinger!.emi as number
    : null;

  // 6. H1 structural skeleton, recalculated only from M15 evidence.
  const lastSwingHigh = swingHighs[swingHighs.length - 1];
  const lastSwingLow = swingLows[swingLows.length - 1];
  const lastSwingHighPrice = lastSwingHigh?.price ?? null;
  const lastSwingLowPrice = lastSwingLow?.price ?? null;
  const tacticalBosEvents = mapStructuralEvents(bosEvents, 'BOS', lastSwingHighPrice, lastSwingLowPrice);
  const tacticalChochEvents = mapStructuralEvents(chochEvents, 'CHOCH', lastSwingHighPrice, lastSwingLowPrice);
  const protectedSwings = buildProtectedSwings(structurePred.trend, swingHighs, swingLows, chochEvents);

  // 8. Actual S/R break evidence. A level remains in its source array/history;
  //    a BROKEN source status is not deleted or relabelled as FLIPPED here.
  const resistanceBreached = resistanceLevels.some(level =>
    level.status === 'BROKEN' && currentPrice > level.zone_high,
  );
  const supportBreached = supportLevels.some(level =>
    level.status === 'BROKEN' && currentPrice < level.zone_low,
  );
  const bullishBOS = bosEvents.includes('BOS_BULLISH');
  const bearishBOS = bosEvents.includes('BOS_BEARISH');

  const tacticalBreakoutEvents = buildBreakoutEvents(sr);
  const spatialEvidence: TacticalSpatialEvidence[] = [];
  const addSwingEvidence = (items: SwingReference[], category: 'SWING_HIGH' | 'SWING_LOW') => {
    for (const item of items) spatialEvidence.push({
      evidence_ref: `M15_${category}_${item.index}_${item.price}`,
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
  const addEventEvidence = (items: TacticalStructureEvent[]) => {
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
  addEventEvidence(tacticalBosEvents);
  addEventEvidence(tacticalChochEvents);
  addEventEvidence(tacticalBreakoutEvents);
  for (const level of [...supportLevels, ...resistanceLevels]) {
    level.analysis = buildLevelAnalysis(level, spatialEvidence);
  }

  // 9. Breakout evidence: compression + boundary proximity + price structure.
  const breakoutPressure = buildBreakoutPressure({
    nearestSupport,
    nearestResistance,
    garchRegime,
    bullishBOS,
    bearishBOS,
    resistanceBreached,
    supportBreached,
  });

  // 8. State classification (sin diagnóstico de reversión — dominio exclusivo de TacticalReversalCluster).
  const isRange = bias === 'LATERAL' || marketState === 'RANGE' || marketState === 'MANIPULATION / RANGE';
  const isManipulationRange = marketState === 'MANIPULATION / RANGE';
  const bullishPostBreakout = bullishBOS && resistanceBreached;
  const bearishPostBreakout = bearishBOS && supportBreached;
  const postBreakout = bullishPostBreakout || bearishPostBreakout;
  const compressionNearBoundary = breakoutPressure.state === 'COMPRESSION_NEAR_RESISTANCE'
    || breakoutPressure.state === 'COMPRESSION_NEAR_SUPPORT'
    || breakoutPressure.state === 'COMPRESSION_INSIDE_RANGE';
  let structureState: TacticalStructureState;
  if (postBreakout) {
    structureState = 'POST_BREAKOUT' as TacticalStructureState;
  } else if (compressionNearBoundary) {
    structureState = 'BREAKOUT_IMMINENT' as TacticalStructureState;
  } else if (isRange) {
    structureState = isManipulationRange
      ? 'WEAK_CONSOLIDATION' as TacticalStructureState
      : 'HEALTHY_CONSOLIDATION' as TacticalStructureState;
  } else {
    structureState = 'HEALTHY_TREND' as TacticalStructureState;
  }

  let marketCondition: TacticalMarketCondition;
  if (isRange) marketCondition = isManipulationRange ? 'CONSOLIDATION' : 'RANGE';
  else marketCondition = 'TRENDING';

  // 9. Range bounds only come from actual nearest M15 support and resistance.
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
  const structureDataStatus: TacticalStructureDataStatus = !bollingerPresent
    ? 'PARTIAL'
    : bollingerShapeValid ? 'VALID' : 'INVALID';
  const levelAnalysisCount = supportLevels.length + resistanceLevels.length;
  const levelStructuralEvidenceCount = [...supportLevels, ...resistanceLevels]
    .reduce((sum, level) => sum + level.analysis.related_structural_evidence_count, 0);

  const output: TacticalStructureOutput = {
    // C5-compatible legacy fields.
    tactical_structure_state: structureState,
    tactical_breakout_probability: breakoutPressure.evidence_score,
    tactical_structure_quality: 1,
    tactical_structure_data_status: structureDataStatus,
    tactical_level_analysis_count: levelAnalysisCount,
    tactical_level_structural_evidence_count: levelStructuralEvidenceCount,
    tactical_level_analysis_scope: 'CURRENT_CYCLE_ONLY',

    timeframe: 'M15',
    symbol: context.symbol,
    bar_timestamp: context.barTimestamp,
    candle_closed: true,
    current_price: currentPrice,
    current_atr: currentATR,
    tactical_structure_bias: bias,
    tactical_market_condition: marketCondition,
    market_structure_trend: structurePred.trend as 'UPTREND' | 'DOWNTREND' | 'RANGE',
    market_structure_state: marketState,

    last_confirmed_swing_high: lastSwingHigh,
    last_confirmed_swing_low: lastSwingLow,
    tactical_protected_highs: protectedSwings.highs,
    tactical_protected_lows: protectedSwings.lows,

    tactical_support_levels: supportLevels,
    tactical_resistance_levels: resistanceLevels,
    nearest_tactical_support: nearestSupport,
    nearest_tactical_resistance: nearestResistance,
    tactical_support_strength: nearestSupport?.strength ?? null,
    tactical_resistance_strength: nearestResistance?.strength ?? null,
    tactical_level_strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED',
    distance_to_support_pips: nearestSupport?.distance_to_zone_pips ?? null,
    distance_to_resistance_pips: nearestResistance?.distance_to_zone_pips ?? null,
    support_distance_status: nearestSupport
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_ACTIVE_LEVEL' : 'SR_DATA_MISSING',
    resistance_distance_status: nearestResistance
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_ACTIVE_LEVEL' : 'SR_DATA_MISSING',

    tactical_nearest_supports: nearestSupports,
    tactical_nearest_resistances: nearestResistances,
    tactical_strongest_support: strongestSupport,
    tactical_strongest_resistance: strongestResistance,
    tactical_obstacles_above: structuralObstacles.above,
    tactical_obstacles_below: structuralObstacles.below,
    tactical_nearest_obstacle_above: nearestObstacleAbove,
    tactical_nearest_obstacle_below: nearestObstacleBelow,
    tactical_upside_structural_space_pips:
      nearestStructuralResistance?.distance_from_current_price_pips ?? null,
    tactical_downside_structural_space_pips:
      nearestStructuralSupport?.distance_from_current_price_pips ?? null,
    tactical_upside_space_status: nearestStructuralResistance
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING',
    tactical_downside_space_status: nearestStructuralSupport
      ? 'MEASURED'
      : supportLevels.length + resistanceLevels.length > 0 ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING',
    tactical_nearest_structural_resistance: nearestStructuralResistance,
    tactical_nearest_structural_support: nearestStructuralSupport,

    tactical_range_bounds: rangeBounds,
    tactical_range_zones: rangeZones,

    bos_events: [...bosEvents],
    choch_events: [...chochEvents],
    tactical_bos_events: tacticalBosEvents,
    tactical_choch_events: tacticalChochEvents,
    tactical_breakout_events: tacticalBreakoutEvents,
    tactical_compression_state: compressionState,
    tactical_compression_score: compressionScore,
    tactical_expansion_momentum: expansionMomentum,

    tactical_volatility_context: {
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
      same_m15_series_required: true,
      same_m15_series_verification: 'NOT_EXPORTED_BY_PRODUCER_METADATA',
      support_resistance_timestamp_scope: 'NOT_EXPORTED_BY_PRODUCER',
    },
  };

  // Defensive validation of public normalized scores.
  const activeLevels = [...supportLevels, ...resistanceLevels].filter(level => level.status !== 'BROKEN');
  if (
    !inRange(output.tactical_breakout_probability, 0, 1) ||
    !inRange(output.tactical_structure_quality, 0, 1) ||
    !finite(output.current_price) ||
    !finite(output.current_atr) ||
    !supportLevels.every(level => inRange(level.strength, 0, 1)) ||
    !resistanceLevels.every(level => inRange(level.strength, 0, 1)) ||
    !activeLevels.every(level => inRange(level.strength_percentile, 0, 1))
  ) return null;

  return Object.freeze(output);
}
