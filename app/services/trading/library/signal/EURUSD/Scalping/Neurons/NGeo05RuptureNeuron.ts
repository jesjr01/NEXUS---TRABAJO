/**
 * N-GEO-05 — Evaluador de capacidad de ruptura del primer muro.
 *
 * Capa: C6
 * Familia: STRUCTURE
 * Ejecución: síncrona, pura, sin memoria.
 *
 * Responsabilidad única:
 * confrontar el movimiento M5 aprobado por Trigger con el primer muro estructural
 * más cercano delante del precio (M5, M15 o H1) entregado por C4, utilizando C1 como contexto ambiental.
 *
 * No detecta eventos, no modifica C4/Trigger/C1, no confirma una ruptura física,
 * no sustituye K2 y no envía órdenes.
 */

export type NGeo05Verdict = 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE';
export type NGeo05Direction = 'BULL' | 'BEAR';
export type NGeo05WallType = 'RESISTANCE' | 'SUPPORT';
export type NGeo05ForceClass = 'WEAK' | 'MODERATE' | 'STRONG';
export type NGeo05WallClass = 'WEAK' | 'MODERATE' | 'STRONG';
export type NGeo05Timeframe = 'M5' | 'M15' | 'H1';

export interface NGeo05C4Level {
  level_ref: string;
  timeframe: NGeo05Timeframe;
  type: NGeo05WallType;
  price: number;
  zone_low: number;
  zone_high: number;
  strength: number | null;
  strength_basis?: string | null;
  strength_quality?: string | null;
  strength_class: 'WEAK' | 'MODERATE' | 'STRONG' | 'MAJOR' | 'UNCLASSIFIED';
  strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE' | 'NO_NUMERIC_STRENGTH' | string;
  strength_percentile?: number | null;
  touches?: number | null;
  rejections?: number | null;
  observed_rejection?: boolean | null;
  status: 'ACTIVE' | 'TESTED' | 'BROKEN' | 'INDETERMINATE' | string;
  active_barrier?: boolean | null;
}

export interface NGeo05M5Obstacle {
  obstacle_ref: string;
  obstacle_class: 'STRUCTURAL_LEVEL' | string;
  source_type: NGeo05WallType;
  price: number;
  zone_low: number;
  zone_high: number;
  strength: number;
  strength_basis?: string | null;
  distance_from_current_price_pips: number;
  source_level_ref: string;
  source: string;
}

export interface NGeo05M5Structure {
  timeframe: 'M5';
  symbol: string;
  candle_closed: boolean;
  bar_timestamp: string | number;
  current_price: number;
  data_quality: {
    support_resistance_timestamp: 'MATCHED' | 'NOT_VERIFIABLE_PROVIDER_TIMESTAMP_MISSING' | string;
  };
  operational_nearest_structural_resistance: NGeo05M5Obstacle | null;
  operational_nearest_structural_support: NGeo05M5Obstacle | null;
  operational_resistance_levels: NGeo05C4Level[];
  operational_support_levels: NGeo05C4Level[];
}

export interface NGeo05M15Structure {
  timeframe: 'M15';
  symbol: string;
  candle_closed: boolean;
  current_price: number;
  data_quality?: {
    support_resistance_timestamp?: string | null;
  } | null;
  tactical_resistance_levels: NGeo05C4Level[];
  tactical_support_levels: NGeo05C4Level[];
}

export interface NGeo05H1Structure {
  timeframe: 'H1';
  candle_closed_verified_by_caller: boolean;
  macro_structure_data_status: 'VALID' | 'PARTIAL' | 'INSUFFICIENT' | 'INVALID' | string;
  macro_structure_timestamp: number | null;
  macro_resistance_levels: NGeo05C4Level[];
  macro_support_levels: NGeo05C4Level[];
}

export interface NGeo05StructureInput {
  m5: NGeo05M5Structure;
  m15?: NGeo05M15Structure | null;
  h1?: NGeo05H1Structure | null;
}

export interface NGeo05EnrichedCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  atr: number;
  volatility_z: number;
}

/** Campos C1 consumidos por N-GEO-05. Los campos restantes de CAE V3 no se transforman. */
export interface NGeo05C1M5 {
  atr_absolute: number;
  atr_pips: number;
  volatility_z?: number | null;
  volatility_anomaly?: boolean | null;
  atr_ratio?: number | null;
  market_regime?: 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION' | null;
  market_regime_confidence?: number | null;
  volume_ratio?: number | null;
  volume_z_score?: number | null;
  is_volume_confirmation: boolean | null;
  is_volume_divergence: boolean | null;
  churn_detected: boolean | null;
  enrichedCandles: NGeo05EnrichedCandle[];
}

export interface NGeo05C1Input {
  m5: NGeo05C1M5;
  m15?: unknown | null;
  h1?: unknown | null;
}

export type NGeo05DirectionSource =
  | 'IMPULSE_SIDE'
  | 'TRIGGER_MICRO_CONCORDANCE'
  | 'NONE';

export interface NGeo05MicroDirectionInput {
  snapshot_id?: string | null;
  micro_direction: 'BULL' | 'BEAR' | 'NEUTRAL' | string;
  micro_directional_state: 'CLEAR' | 'FORMING' | 'NEUTRAL' | string;
  micro_directional_score: number;
  micro_directional_strength_score: number;
  micro_directional_strength_class?: 'WEAK' | 'NORMAL' | 'STRONG' | string | null;
  micro_efficiency_ratio?: number | null;
  micro_persistence?: number | null;
  micro_directional_consistency?: number | null;
  micro_directional_run?: number | null;
}

export interface NGeo05ImpulseInput {
  impulse_side: 'BULL' | 'BEAR' | 'NEUTRAL' | string;
  is_impulse_ready: boolean | null;
  entry_force_score: number | null;
  efficiency_ratio: number | null;
  continuation_capacity: number | null;
  force_state: 'FRESH_EXPANSION' | 'SUSTAINED_IMPULSE' | 'EXHAUSTION_WARNING' | 'CHOPPY_WEAK' | string | null;
  exhaustion_detected: boolean | null;
  exhaustion_risk?: number | null;
  remaining_potential_pips: number | null;
  trigger_data: {
    is_trigger_confirmed: boolean | null;
    micro_direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' | string | null;
    micro_force_score: number | null;
    micro_impulse_pips: number | null;
  } | null;
}

export interface NGeo05TriggerInput {
  snapshotId: string;
  impulse: NGeo05ImpulseInput | null;
}

export interface NGeo05Input {
  snapshotId: string;
  symbol: string;
  pipSize: number;
  structure: NGeo05StructureInput;
  trigger: NGeo05TriggerInput;
  cae: NGeo05C1Input;
  micro_direction?: NGeo05MicroDirectionInput | null;
}

export interface NGeo05FirstWall {
  wall_ref: string;
  wall_type: NGeo05WallType;
  primary_timeframe: NGeo05Timeframe;
  zone_low: number;
  zone_high: number;
  strength: number;
  strength_basis: string | null;
  strength_quality: string | null;
  native_strength_class: string;
  strength_class_basis: string;
  current_price: number;
  distance_to_zone_pips: number;
  required_clearance_pips: number;
  wall_distance_atr: number;
  confluence_tf: NGeo05Timeframe[];
  confluence_refs: string[];
  touches?: number | null;
  rejections?: number | null;
  observed_rejection?: boolean | null;
}

export interface NGeo05Output {
  neuron_id: 'N-GEO-05';
  contract_version: '2.0.0';
  snapshotId: string;
  assessment_status: 'COMPLETE' | 'NOT_AVAILABLE';
  verdict: NGeo05Verdict;
  reason_codes: string[];
  reasoning: string;
  first_wall: NGeo05FirstWall | null;
  next_wall: NGeo05FirstWall | null;
  impulse_class: NGeo05ForceClass | null;
  wall_class: NGeo05WallClass | null;
  trigger_evidence: {
    impulse_side: string | null;
    is_impulse_ready: boolean | null;
    is_trigger_confirmed: boolean | null;
    micro_direction: string | null;
    entry_force_score: number | null;
    efficiency_ratio: number | null;
    continuation_capacity: number | null;
    force_state: string | null;
    exhaustion_detected: boolean | null;
    remaining_potential_pips: number | null;
    micro_force_score: number | null;
    micro_impulse_pips: number | null;
  };
  environmental_evidence: {
    atr_absolute: number | null;
    atr_pips: number | null;
    wall_distance_atr: number | null;
    is_volume_confirmation: boolean | null;
    volume_confirmation_aligned: boolean;
    is_volume_divergence: boolean | null;
    churn_detected: boolean | null;
    market_regime: string | null;
    volatility_z: number | null;
    volatility_anomaly: boolean | null;
  };
  micro_direction_evidence?: NGeo05MicroDirectionEvidence | null;
}

export interface NGeo05MicroDirectionEvidence {
  direction_source: NGeo05DirectionSource;
  micro_direction: string | null;
  micro_directional_state: string | null;
  micro_directional_score: number | null;
  micro_directional_strength_score: number | null;
  micro_directional_strength_class: string | null;
  micro_efficiency_ratio: number | null;
  micro_dir_aligned_clear: boolean;
  micro_dir_contradicts: boolean;
  effective_reach_pips: number | null;
}

export interface NGeo05K2Envelope {
  value: NGeo05Verdict;
  interpretation: 'FAVORABLE' | 'ADVERSE' | 'NOT_AVAILABLE';
  metadata: Record<string, unknown>;
}

const ACTIVE_LEVEL_STATUSES = new Set(['ACTIVE', 'TESTED']);
const ACTIVE_FORCE_STATES = new Set(['FRESH_EXPANSION', 'SUSTAINED_IMPULSE']);
const RELATIVE_CLASS_BASIS = 'RELATIVE_QUARTILE_CURRENT_CYCLE';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function positive(value: unknown): value is number {
  return finite(value) && value > 0;
}

function unit(value: unknown): value is number {
  return finite(value) && value >= 0 && value <= 1;
}

interface NormalizedMicroDirection {
  present: boolean;
  direction: NGeo05Direction | 'NEUTRAL' | null;
  state: string | null;
  score: number | null;
  strengthScore: number | null;
  strengthClass: string | null;
  efficiencyRatio: number | null;
}

function normalizeMicroDirectionInput(
  raw: NGeo05MicroDirectionInput | null | undefined,
): NormalizedMicroDirection {
  if (!isRecord(raw)) {
    return {
      present: false,
      direction: null,
      state: null,
      score: null,
      strengthScore: null,
      strengthClass: null,
      efficiencyRatio: null,
    };
  }
  const rawDir = typeof raw.micro_direction === 'string' ? raw.micro_direction : null;
  const direction = rawDir === 'BULL' || rawDir === 'BEAR' || rawDir === 'NEUTRAL' ? rawDir : null;
  return {
    present: true,
    direction,
    state: typeof raw.micro_directional_state === 'string' ? raw.micro_directional_state : null,
    score: finite(raw.micro_directional_score) ? raw.micro_directional_score : null,
    strengthScore: finite(raw.micro_directional_strength_score) ? raw.micro_directional_strength_score : null,
    strengthClass: typeof raw.micro_directional_strength_class === 'string'
      ? raw.micro_directional_strength_class
      : null,
    efficiencyRatio: finite(raw.micro_efficiency_ratio) ? raw.micro_efficiency_ratio : null,
  };
}

function mapTriggerMicroToDirection(raw: unknown): NGeo05Direction | null {
  if (raw === 'ALCISTA') return 'BULL';
  if (raw === 'BAJISTA') return 'BEAR';
  return null;
}

function buildMicroDirectionEvidence(
  directionSource: NGeo05DirectionSource,
  microDir: NormalizedMicroDirection,
  microDirAlignedClear: boolean,
  microDirContradicts: boolean,
  effectiveReachPips: number | null,
): NGeo05MicroDirectionEvidence {
  return {
    direction_source: directionSource,
    micro_direction: microDir.direction,
    micro_directional_state: microDir.state,
    micro_directional_score: microDir.score,
    micro_directional_strength_score: microDir.strengthScore,
    micro_directional_strength_class: microDir.strengthClass,
    micro_efficiency_ratio: microDir.efficiencyRatio,
    micro_dir_aligned_clear: microDirAlignedClear,
    micro_dir_contradicts: microDirContradicts,
    effective_reach_pips: effectiveReachPips,
  };
}

function notAvailable(
  input: NGeo05Input,
  reason: string,
  microDirEvidence?: NGeo05MicroDirectionEvidence | null,
): NGeo05Output {
  const microDir = normalizeMicroDirectionInput(input?.micro_direction);
  return {
    neuron_id: 'N-GEO-05',
    contract_version: '2.0.0',
    snapshotId: typeof input?.snapshotId === 'string' ? input.snapshotId : '',
    assessment_status: 'NOT_AVAILABLE',
    verdict: 'NOT_AVAILABLE',
    reason_codes: [reason],
    reasoning: `NOT_AVAILABLE: ${reason}. No se ha fabricado ningún dato faltante.`,
    first_wall: null,
    next_wall: null,
    impulse_class: null,
    wall_class: null,
    trigger_evidence: {
      impulse_side: null,
      is_impulse_ready: null,
      is_trigger_confirmed: null,
      micro_direction: null,
      entry_force_score: null,
      efficiency_ratio: null,
      continuation_capacity: null,
      force_state: null,
      exhaustion_detected: null,
      remaining_potential_pips: null,
      micro_force_score: null,
      micro_impulse_pips: null,
    },
    environmental_evidence: {
      atr_absolute: null,
      atr_pips: null,
      wall_distance_atr: null,
      is_volume_confirmation: null,
      volume_confirmation_aligned: false,
      is_volume_divergence: null,
      churn_detected: null,
      market_regime: null,
      volatility_z: null,
      volatility_anomaly: null,
    },
    micro_direction_evidence: microDirEvidence ?? buildMicroDirectionEvidence('NONE', microDir, false, false, null),
  };
}

function noRupture(
  input: NGeo05Input,
  reason: string,
  wall: NGeo05FirstWall | null,
  nextWall: NGeo05FirstWall | null,
  forceClass: NGeo05ForceClass | null,
  wallClass: NGeo05WallClass | null,
  triggerEvidence: NGeo05Output['trigger_evidence'],
  environmentalEvidence: NGeo05Output['environmental_evidence'],
  microDirEvidence?: NGeo05MicroDirectionEvidence | null,
): NGeo05Output {
  return {
    neuron_id: 'N-GEO-05',
    contract_version: '2.0.0',
    snapshotId: input.snapshotId,
    assessment_status: 'COMPLETE',
    verdict: 'NO_ROMPE',
    reason_codes: [reason],
    reasoning: `NO_ROMPE: ${reason}.`,
    first_wall: wall,
    next_wall: nextWall,
    impulse_class: forceClass,
    wall_class: wallClass,
    trigger_evidence: triggerEvidence,
    environmental_evidence: environmentalEvidence,
    micro_direction_evidence: microDirEvidence ?? null,
  };
}

function classRank(value: NGeo05WallClass): number {
  return value === 'WEAK' ? 0 : value === 'MODERATE' ? 1 : 2;
}

function raiseWallClass(
  current: NGeo05WallClass,
  minimum: NGeo05WallClass,
): NGeo05WallClass {
  return classRank(current) >= classRank(minimum) ? current : minimum;
}

function mapNativeWallClass(level: NGeo05C4Level): NGeo05WallClass | null {
  if (level.strength_class_basis !== RELATIVE_CLASS_BASIS) return null;
  if (level.strength_class === 'WEAK') return 'WEAK';
  if (level.strength_class === 'MODERATE') return 'MODERATE';
  if (level.strength_class === 'STRONG' || level.strength_class === 'MAJOR') return 'STRONG';
  return null;
}

function zoneGap(aLow: number, aHigh: number, bLow: number, bHigh: number): number {
  if (aHigh < bLow) return bLow - aHigh;
  if (bHigh < aLow) return aLow - bHigh;
  return 0;
}

function eligibleMtfLevel(
  level: NGeo05C4Level,
  expectedType: NGeo05WallType,
  symbol: string | undefined,
): boolean {
  return level.type === expectedType
    && ACTIVE_LEVEL_STATUSES.has(String(level.status).toUpperCase())
    && (symbol === undefined || symbol === '' || (level as NGeo05C4Level & { symbol?: string }).symbol === undefined
      || (level as NGeo05C4Level & { symbol?: string }).symbol === symbol)
    && finite(level.zone_low)
    && finite(level.zone_high)
    && level.zone_low > 0
    && level.zone_high >= level.zone_low;
}

function isValidM15Structure(
  m15: NGeo05M15Structure | null | undefined,
  symbol: string,
): m15 is NGeo05M15Structure {
  return Boolean(m15
    && m15.timeframe === 'M15'
    && m15.symbol === symbol
    && m15.candle_closed === true
    && m15.data_quality?.support_resistance_timestamp === 'MATCHED'
    && Array.isArray(m15.tactical_resistance_levels)
    && Array.isArray(m15.tactical_support_levels));
}

function isValidH1Structure(
  h1: NGeo05H1Structure | null | undefined,
): h1 is NGeo05H1Structure {
  return Boolean(h1
    && h1.timeframe === 'H1'
    && h1.candle_closed_verified_by_caller === true
    && h1.macro_structure_data_status === 'VALID'
    && positive(h1.macro_structure_timestamp)
    && Array.isArray(h1.macro_resistance_levels)
    && Array.isArray(h1.macro_support_levels));
}

function matchingConfluentLevels(
  levels: NGeo05C4Level[],
  expectedType: NGeo05WallType,
  symbol: string,
  primaryWallRef: string,
  wallLow: number,
  wallHigh: number,
  tolerance: number,
): NGeo05C4Level[] {
  return levels.filter(level => level.level_ref !== primaryWallRef
    && eligibleMtfLevel(level, expectedType, symbol)
    && level.active_barrier !== false
    && zoneGap(wallLow, wallHigh, level.zone_low, level.zone_high) <= tolerance);
}

function findConfluence(
  input: NGeo05Input,
  direction: NGeo05Direction,
  primaryTimeframe: NGeo05Timeframe,
  primaryWallRef: string,
  wallLow: number,
  wallHigh: number,
  atrAbsolute: number,
): { timeframes: NGeo05Timeframe[]; refs: string[]; minimumClass: NGeo05WallClass | null } {
  const expectedType: NGeo05WallType = direction === 'BULL' ? 'RESISTANCE' : 'SUPPORT';
  const tolerance = 0.25 * atrAbsolute;
  const timeframes: NGeo05Timeframe[] = [];
  const refs: string[] = [];
  let minimumClass: NGeo05WallClass | null = null;

  const m5 = input.structure.m5;
  if (primaryTimeframe !== 'M5' && m5) {
    const levels = direction === 'BULL' ? m5.operational_resistance_levels : m5.operational_support_levels;
    const matches = matchingConfluentLevels(levels, expectedType, input.symbol, primaryWallRef, wallLow, wallHigh, tolerance);
    if (matches.length > 0) {
      timeframes.push('M5');
      refs.push(...matches.map(level => `M5:${level.level_ref}`));
    }
  }

  const m15 = input.structure.m15;
  if (primaryTimeframe !== 'M15' && isValidM15Structure(m15, input.symbol)) {
    const levels = direction === 'BULL' ? m15.tactical_resistance_levels : m15.tactical_support_levels;
    const matches = matchingConfluentLevels(levels, expectedType, input.symbol, primaryWallRef, wallLow, wallHigh, tolerance);
    if (matches.length > 0) {
      timeframes.push('M15');
      refs.push(...matches.map(level => `M15:${level.level_ref}`));
      minimumClass = 'MODERATE';
    }
  }

  const h1 = input.structure.h1;
  if (primaryTimeframe !== 'H1' && isValidH1Structure(h1)) {
    const levels = direction === 'BULL' ? h1.macro_resistance_levels : h1.macro_support_levels;
    const matches = matchingConfluentLevels(levels, expectedType, input.symbol, primaryWallRef, wallLow, wallHigh, tolerance);
    if (matches.length > 0) {
      timeframes.push('H1');
      refs.push(...matches.map(level => `H1:${level.level_ref}`));
      if (matches.some(level => finite(level.touches) && level.touches >= 2)) {
        minimumClass = 'STRONG';
      }
    }
  }

  return { timeframes, refs, minimumClass };
}

function readTriggerEvidence(impulse: NGeo05ImpulseInput): NGeo05Output['trigger_evidence'] {
  return {
    impulse_side: typeof impulse.impulse_side === 'string' ? impulse.impulse_side : null,
    is_impulse_ready: impulse.is_impulse_ready,
    is_trigger_confirmed: impulse.trigger_data?.is_trigger_confirmed ?? null,
    micro_direction: impulse.trigger_data?.micro_direction ?? null,
    entry_force_score: finite(impulse.entry_force_score) ? impulse.entry_force_score : null,
    efficiency_ratio: finite(impulse.efficiency_ratio) ? impulse.efficiency_ratio : null,
    continuation_capacity: finite(impulse.continuation_capacity) ? impulse.continuation_capacity : null,
    force_state: impulse.force_state,
    exhaustion_detected: impulse.exhaustion_detected,
    remaining_potential_pips: finite(impulse.remaining_potential_pips)
      ? impulse.remaining_potential_pips : null,
    micro_force_score: finite(impulse.trigger_data?.micro_force_score)
      ? impulse.trigger_data.micro_force_score : null,
    micro_impulse_pips: finite(impulse.trigger_data?.micro_impulse_pips)
      ? impulse.trigger_data.micro_impulse_pips : null,
  };
}

function readEnvironmentalEvidence(
  c1: NGeo05C1M5,
  wallDistanceAtr: number | null,
  volumeAligned: boolean,
): NGeo05Output['environmental_evidence'] {
  return {
    atr_absolute: c1.atr_absolute,
    atr_pips: c1.atr_pips,
    wall_distance_atr: wallDistanceAtr,
    is_volume_confirmation: c1.is_volume_confirmation,
    volume_confirmation_aligned: volumeAligned,
    is_volume_divergence: c1.is_volume_divergence,
    churn_detected: c1.churn_detected,
    market_regime: c1.market_regime ?? null,
    volatility_z: finite(c1.volatility_z) ? c1.volatility_z : null,
    volatility_anomaly: c1.volatility_anomaly ?? null,
  };
}

function isLastCandleDirectional(
  c1: NGeo05C1M5,
  direction: NGeo05Direction,
): boolean {
  if (!Array.isArray(c1.enrichedCandles) || c1.enrichedCandles.length === 0) return false;
  const last = c1.enrichedCandles[c1.enrichedCandles.length - 1];
  if (!last || !finite(last.open) || !finite(last.close)) return false;
  return direction === 'BULL' ? last.close > last.open : last.close < last.open;
}

function isVolumeConfirmationAligned(
  c1: NGeo05C1M5,
  direction: NGeo05Direction,
): boolean {
  return c1.is_volume_confirmation === true && isLastCandleDirectional(c1, direction);
}

function classifyImpulse(
  impulse: NGeo05ImpulseInput,
  c1: NGeo05C1M5,
  directionSource: NGeo05DirectionSource,
  microDir: NormalizedMicroDirection,
): NGeo05ForceClass {
  const volumeDivergenceClear = c1.is_volume_divergence === false;

  if (directionSource === 'TRIGGER_MICRO_CONCORDANCE') {
    const microForce = impulse.trigger_data?.micro_force_score ?? 0;
    const microStrength = microDir.strengthScore ?? 0;
    const microEr = microDir.efficiencyRatio ?? 0;
    if (volumeDivergenceClear && microForce >= 0.72 && microStrength >= 0.80 && microEr >= 0.70) {
      return 'STRONG';
    }
    if (microForce >= 0.65 && microStrength >= 0.65) {
      return 'MODERATE';
    }
    return 'WEAK';
  }

  const force = impulse.entry_force_score!;
  const continuation = impulse.continuation_capacity!;
  const efficiency = impulse.efficiency_ratio!;
  const state = String(impulse.force_state);

  if (volumeDivergenceClear && force >= 0.65) return 'STRONG';
  if (volumeDivergenceClear
    && force >= 0.55
    && continuation >= 0.65
    && efficiency >= 0.55
    && state === 'FRESH_EXPANSION') return 'STRONG';
  if (force >= 0.45) return 'MODERATE';
  return 'WEAK';
}

function classifyFirstWall(
  input: NGeo05Input,
  direction: NGeo05Direction,
  primaryTimeframe: NGeo05Timeframe,
  wallLow: number,
  wallHigh: number,
  primaryLevel: NGeo05C4Level,
  atrAbsolute: number,
): { wallClass: NGeo05WallClass | null; confluence: ReturnType<typeof findConfluence> } {
  let wallClass = mapNativeWallClass(primaryLevel);
  const confluence = findConfluence(
    input,
    direction,
    primaryTimeframe,
    primaryLevel.level_ref,
    wallLow,
    wallHigh,
    atrAbsolute,
  );
  if (confluence.minimumClass !== null) {
    wallClass = wallClass === null
      ? confluence.minimumClass
      : raiseWallClass(wallClass, confluence.minimumClass);
  }
  return { wallClass, confluence };
}

interface WallCandidate {
  timeframe: NGeo05Timeframe;
  tfRank: number;
  level: NGeo05C4Level;
  zoneLow: number;
  zoneHigh: number;
  strength: number;
  strengthBasis: string | null;
  distanceToZonePrice: number;
  requiredPrice: number;
}

function isLevelAheadOfPrice(
  level: NGeo05C4Level,
  direction: NGeo05Direction,
  currentPrice: number,
): boolean {
  return direction === 'BULL'
    ? level.zone_high > currentPrice
    : level.zone_low < currentPrice;
}

function buildWallCandidate(
  timeframe: NGeo05Timeframe,
  tfRank: number,
  level: NGeo05C4Level,
  zoneLow: number,
  zoneHigh: number,
  strength: number,
  strengthBasis: string | null,
  direction: NGeo05Direction,
  currentPrice: number,
): WallCandidate {
  const distanceToZonePrice = direction === 'BULL'
    ? Math.max(0, zoneLow - currentPrice)
    : Math.max(0, currentPrice - zoneHigh);
  const requiredPrice = direction === 'BULL'
    ? Math.max(0, zoneHigh - currentPrice)
    : Math.max(0, currentPrice - zoneLow);
  return {
    timeframe,
    tfRank,
    level,
    zoneLow,
    zoneHigh,
    strength,
    strengthBasis,
    distanceToZonePrice,
    requiredPrice,
  };
}

function collectMtfCandidates(
  timeframe: 'M15' | 'H1',
  tfRank: number,
  levels: NGeo05C4Level[],
  wallType: NGeo05WallType,
  symbol: string,
  direction: NGeo05Direction,
  currentPrice: number,
  candidates: WallCandidate[],
): void {
  for (const level of levels) {
    if (!eligibleMtfLevel(level, wallType, symbol)) continue;
    if (level.active_barrier === false) continue;
    if (!unit(level.strength)) continue;
    if (!isLevelAheadOfPrice(level, direction, currentPrice)) continue;
    candidates.push(buildWallCandidate(
      timeframe,
      tfRank,
      level,
      level.zone_low,
      level.zone_high,
      level.strength,
      level.strength_basis ?? null,
      direction,
      currentPrice,
    ));
  }
}

function validateBase(input: NGeo05Input): string | null {
  if (!isRecord(input)) return 'INPUT_MISSING';
  if (typeof input.snapshotId !== 'string' || input.snapshotId.trim() === '') return 'SNAPSHOT_ID_MISSING';
  if (typeof input.symbol !== 'string' || input.symbol.trim() === '') return 'SYMBOL_MISSING';
  if (!positive(input.pipSize)) return 'PIP_SIZE_INVALID';
  if (!input.structure?.m5) return 'C4_M5_MISSING';
  if (input.structure.m5.timeframe !== 'M5') return 'C4_M5_TIMEFRAME_MISMATCH';
  if (input.structure.m5.symbol !== input.symbol) return 'C4_M5_SYMBOL_MISMATCH';
  if (input.structure.m5.candle_closed !== true) return 'C4_M5_CANDLE_NOT_CLOSED';
  if (input.structure.m5.data_quality?.support_resistance_timestamp !== 'MATCHED') {
    return 'C4_M5_SR_TIMESTAMP_NOT_MATCHED';
  }
  if (!positive(input.structure.m5.current_price)) return 'C4_M5_CURRENT_PRICE_INVALID';
  if (!input.trigger) return 'TRIGGER_OUTPUT_MISSING';
  if (input.trigger.snapshotId !== input.snapshotId) return 'TRIGGER_SNAPSHOT_ID_MISMATCH';
  if (!input.trigger.impulse) return 'TRIGGER_IMPULSE_MISSING';
  if (!input.cae?.m5) return 'C1_M5_MISSING';
  if (!positive(input.cae.m5.atr_absolute) || !positive(input.cae.m5.atr_pips)) {
    return 'C1_M5_ATR_INVALID';
  }
  const derivedPipSize = input.cae.m5.atr_absolute / input.cae.m5.atr_pips;
  const pipTolerance = Math.max(1e-12, input.pipSize * 1e-8);
  if (Math.abs(derivedPipSize - input.pipSize) > pipTolerance) {
    return 'PIP_SIZE_C1_MISMATCH';
  }
  if (!Array.isArray(input.structure.m5.operational_resistance_levels)
    || !Array.isArray(input.structure.m5.operational_support_levels)) {
    return 'C4_M5_LEVEL_COLLECTIONS_MISSING';
  }
  return null;
}

/** Evalúa la capacidad del impulso M5 frente al primer muro puro de C4. */
export function evaluateNGeo05(input: NGeo05Input): NGeo05Output {
  const baseError = validateBase(input);
  if (baseError) return notAvailable(input, baseError);

  const impulse = input.trigger.impulse!;
  const microDir = normalizeMicroDirectionInput(input.micro_direction);
  const triggerMicroSide = mapTriggerMicroToDirection(impulse.trigger_data?.micro_direction);

  let direction: NGeo05Direction | null = impulse.impulse_side === 'BULL'
    ? 'BULL'
    : impulse.impulse_side === 'BEAR' ? 'BEAR' : null;
  let directionSource: NGeo05DirectionSource = direction ? 'IMPULSE_SIDE' : 'NONE';

  if (direction === null && impulse.impulse_side === 'NEUTRAL') {
    const triggerRescued =
      impulse.trigger_data?.is_trigger_confirmed === true
      && triggerMicroSide !== null
      && finite(impulse.trigger_data.micro_force_score)
      && impulse.trigger_data.micro_force_score >= 0.60
      && finite(impulse.trigger_data.micro_impulse_pips)
      && impulse.trigger_data.micro_impulse_pips >= 1.5;
    const microRescued =
      microDir.present
      && microDir.state === 'CLEAR'
      && microDir.direction === triggerMicroSide
      && finite(microDir.strengthScore)
      && microDir.strengthScore >= 0.65;
    if (triggerRescued && microRescued) {
      direction = triggerMicroSide;
      directionSource = 'TRIGGER_MICRO_CONCORDANCE';
    }
  }

  if (direction === null) {
    return notAvailable(
      input,
      'TRIGGER_DIRECTION_NEUTRAL_OR_INVALID',
      buildMicroDirectionEvidence('NONE', microDir, false, false, null),
    );
  }

  const microDirClearAligned =
    microDir.present && microDir.direction === direction && microDir.state === 'CLEAR';
  const microDirContradicts =
    microDir.present && (microDir.direction === 'BULL' || microDir.direction === 'BEAR')
    && microDir.direction !== direction;
  const baseMicroEvidence = buildMicroDirectionEvidence(
    directionSource,
    microDir,
    microDirClearAligned,
    microDirContradicts,
    null,
  );

  const m5 = input.structure.m5;
  const c1 = input.cae.m5;
  const wallType: NGeo05WallType = direction === 'BULL' ? 'RESISTANCE' : 'SUPPORT';
  const currentPrice = m5.current_price;
  const obstacle = direction === 'BULL'
    ? m5.operational_nearest_structural_resistance
    : m5.operational_nearest_structural_support;

  const candidates: WallCandidate[] = [];

  if (obstacle !== null) {
    if (!obstacle || obstacle.source_type !== wallType
      || obstacle.obstacle_class !== 'STRUCTURAL_LEVEL'
      || !obstacle.source_level_ref) {
      return notAvailable(input, 'C4_FIRST_WALL_CONTRACT_INVALID');
    }
    if (!finite(obstacle.zone_low) || !finite(obstacle.zone_high)
      || obstacle.zone_low <= 0 || obstacle.zone_high < obstacle.zone_low
      || !unit(obstacle.strength)) {
      return notAvailable(input, 'C4_FIRST_WALL_GEOMETRY_OR_STRENGTH_INVALID');
    }

    const m5Levels = direction === 'BULL'
      ? m5.operational_resistance_levels
      : m5.operational_support_levels;
    const primaryLevel = m5Levels.find(level => level.level_ref === obstacle.source_level_ref);
    if (!primaryLevel
      || primaryLevel.type !== wallType
      || !ACTIVE_LEVEL_STATUSES.has(String(primaryLevel.status).toUpperCase())
      || primaryLevel.active_barrier !== true
      || primaryLevel.strength !== obstacle.strength
      || primaryLevel.zone_low !== obstacle.zone_low
      || primaryLevel.zone_high !== obstacle.zone_high) {
      return notAvailable(input, 'C4_FIRST_WALL_LEVEL_REFERENCE_OR_CLASS_INVALID');
    }

    candidates.push(buildWallCandidate(
      'M5',
      0,
      primaryLevel,
      obstacle.zone_low,
      obstacle.zone_high,
      obstacle.strength,
      obstacle.strength_basis ?? primaryLevel.strength_basis ?? null,
      direction,
      currentPrice,
    ));
  }

  const m15 = input.structure.m15;
  if (isValidM15Structure(m15, input.symbol)) {
    collectMtfCandidates(
      'M15',
      1,
      direction === 'BULL' ? m15.tactical_resistance_levels : m15.tactical_support_levels,
      wallType,
      input.symbol,
      direction,
      currentPrice,
      candidates,
    );
  }

  const h1 = input.structure.h1;
  if (isValidH1Structure(h1)) {
    collectMtfCandidates(
      'H1',
      2,
      direction === 'BULL' ? h1.macro_resistance_levels : h1.macro_support_levels,
      wallType,
      input.symbol,
      direction,
      currentPrice,
      candidates,
    );
  }

  if (candidates.length === 0) {
    const triggerEvidence = readTriggerEvidence(impulse);
    const env = readEnvironmentalEvidence(c1, null, false);
    return {
      neuron_id: 'N-GEO-05',
      contract_version: '2.0.0',
      snapshotId: input.snapshotId,
      assessment_status: 'NOT_AVAILABLE',
      verdict: 'NOT_AVAILABLE',
      reason_codes: ['NO_FIRST_WALL_AHEAD'],
      reasoning: `NOT_AVAILABLE: C4 no entrega ningún muro ${wallType} activo delante del precio M5 en dirección ${direction} en M5, M15 ni H1.`,
      first_wall: null,
      next_wall: null,
      impulse_class: null,
      wall_class: null,
      trigger_evidence: triggerEvidence,
      environmental_evidence: env,
      micro_direction_evidence: baseMicroEvidence,
    };
  }

  candidates.sort((a, b) =>
    a.distanceToZonePrice - b.distanceToZonePrice
    || a.requiredPrice - b.requiredPrice
    || a.tfRank - b.tfRank
  );

  const buildWallDescriptor = (candidate: WallCandidate): {
    descriptor: NGeo05FirstWall;
    wallClass: NGeo05WallClass | null;
  } => {
    const lvl = candidate.level;
    const distPips = candidate.distanceToZonePrice / input.pipSize;
    const reqPips = candidate.requiredPrice / input.pipSize;
    const distAtr = reqPips / c1.atr_pips;
    const classified = classifyFirstWall(
      input,
      direction,
      candidate.timeframe,
      candidate.zoneLow,
      candidate.zoneHigh,
      lvl,
      c1.atr_absolute,
    );
    return {
      wallClass: classified.wallClass,
      descriptor: {
        wall_ref: lvl.level_ref,
        wall_type: wallType,
        primary_timeframe: candidate.timeframe,
        zone_low: candidate.zoneLow,
        zone_high: candidate.zoneHigh,
        strength: candidate.strength,
        strength_basis: candidate.strengthBasis,
        strength_quality: lvl.strength_quality ?? null,
        native_strength_class: lvl.strength_class,
        strength_class_basis: lvl.strength_class_basis,
        current_price: currentPrice,
        distance_to_zone_pips: distPips,
        required_clearance_pips: reqPips,
        wall_distance_atr: distAtr,
        confluence_tf: classified.confluence.timeframes,
        confluence_refs: classified.confluence.refs,
        touches: finite(lvl.touches) ? lvl.touches : null,
        rejections: finite(lvl.rejections) ? lvl.rejections : null,
        observed_rejection: typeof lvl.observed_rejection === 'boolean' ? lvl.observed_rejection : null,
      },
    };
  };

  const selected = candidates[0];
  const distanceToZonePips = selected.distanceToZonePrice / input.pipSize;
  const requiredClearancePips = selected.requiredPrice / input.pipSize;
  const wallDistanceAtr = requiredClearancePips / c1.atr_pips;

  const builtFirst = buildWallDescriptor(selected);
  if (builtFirst.wallClass === null) {
    return notAvailable(input, 'C4_FIRST_WALL_STRENGTH_CLASS_UNAVAILABLE');
  }
  const firstWall = builtFirst.descriptor;

  const nextCandidate = candidates.length > 1 ? candidates[1] : null;
  const builtNext = nextCandidate ? buildWallDescriptor(nextCandidate) : null;
  const nextWall: NGeo05FirstWall | null = builtNext ? builtNext.descriptor : null;

  const triggerEvidence = readTriggerEvidence(impulse);
  const volumeAligned = isVolumeConfirmationAligned(c1, direction);
  const env = readEnvironmentalEvidence(c1, wallDistanceAtr, volumeAligned);

  const micro = impulse.trigger_data;
  if (!micro) return notAvailable(input, 'TRIGGER_DATA_MISSING', baseMicroEvidence);
  if (micro.is_trigger_confirmed === false) {
    return noRupture(input, 'MICRO_TRIGGER_NOT_CONFIRMED', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  if (micro.is_trigger_confirmed !== true) return notAvailable(input, 'MICRO_TRIGGER_CONFIRMATION_UNAVAILABLE', baseMicroEvidence);

  if (directionSource === 'IMPULSE_SIDE' && impulse.impulse_side !== direction) {
    return noRupture(input, 'IMPULSE_DIRECTION_MISMATCH', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  const expectedMicroDirection = direction === 'BULL' ? 'ALCISTA' : 'BAJISTA';
  if (micro.micro_direction !== expectedMicroDirection) {
    return noRupture(input, 'MICRO_DIRECTION_MISMATCH', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  if (microDirContradicts) {
    return noRupture(input, 'MICRO_DIRECTION_CONTRADICTS_TRIGGER', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  if (!unit(micro.micro_force_score) || !finite(micro.micro_impulse_pips)) {
    return notAvailable(input, 'MICRO_TRIGGER_METRICS_INVALID', baseMicroEvidence);
  }
  if (micro.micro_force_score < 0.60 || micro.micro_impulse_pips < 1.5) {
    return notAvailable(input, 'MICRO_TRIGGER_FLAG_CONTRADICTS_SOURCE_THRESHOLDS', baseMicroEvidence);
  }

  if (impulse.exhaustion_detected === true) {
    return impulse.is_impulse_ready === true
      ? notAvailable(input, 'IMPULSE_READY_CONTRADICTS_EXHAUSTION', baseMicroEvidence)
      : noRupture(input, 'IMPULSE_EXHAUSTED', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  if (impulse.exhaustion_detected !== false) {
    return notAvailable(input, 'EXHAUSTION_STATE_UNAVAILABLE', baseMicroEvidence);
  }
  if (finite(impulse.exhaustion_risk) && impulse.exhaustion_risk > 0.35) {
    return noRupture(input, 'IMPULSE_EXHAUSTION_RISK_HIGH', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }
  if (typeof impulse.force_state !== 'string' || impulse.force_state === '') {
    return notAvailable(input, 'FORCE_STATE_UNAVAILABLE', baseMicroEvidence);
  }
  if (!unit(impulse.entry_force_score)
    || !unit(impulse.efficiency_ratio)
    || !unit(impulse.continuation_capacity)) {
    return notAvailable(input, 'TRIGGER_FORCE_METRICS_INVALID', baseMicroEvidence);
  }
  if (!finite(impulse.remaining_potential_pips) || impulse.remaining_potential_pips < 0) {
    return notAvailable(input, 'REMAINING_POTENTIAL_INVALID', baseMicroEvidence);
  }

  // Compuerta 1: impulso listo clásico (sin veto ciego de continuation_capacity)
  // o vía anticipada pre-ruptura por concordancia real entre Trigger y MicroDirección CLEAR.
  const triggerReadyPath =
    impulse.is_impulse_ready === true
    && ACTIVE_FORCE_STATES.has(impulse.force_state)
    && impulse.entry_force_score >= 0.45
    && impulse.efficiency_ratio >= 0.35;

  if (impulse.is_impulse_ready === true && (impulse.entry_force_score < 0.45 || impulse.efficiency_ratio < 0.35)) {
    return notAvailable(input, 'IMPULSE_READY_CONTRADICTS_SOURCE_THRESHOLDS', baseMicroEvidence);
  }

  const preBreakoutImpulsePath =
    directionSource === 'IMPULSE_SIDE'
    && microDirClearAligned
    && ACTIVE_FORCE_STATES.has(impulse.force_state)
    && impulse.entry_force_score >= 0.48
    && impulse.efficiency_ratio >= 0.35
    && c1.is_volume_divergence === false;

  const preBreakoutConcordancePath =
    directionSource === 'TRIGGER_MICRO_CONCORDANCE'
    && microDirClearAligned
    && finite(microDir.strengthScore) && microDir.strengthScore >= 0.70
    && finite(microDir.efficiencyRatio) && microDir.efficiencyRatio >= 0.60
    && micro.micro_force_score >= 0.68
    && micro.micro_impulse_pips >= 3.0
    && c1.is_volume_divergence === false;

  if (!triggerReadyPath && !preBreakoutImpulsePath && !preBreakoutConcordancePath) {
    if (impulse.is_impulse_ready === null || impulse.is_impulse_ready === undefined) {
      return notAvailable(input, 'IS_IMPULSE_READY_UNAVAILABLE', baseMicroEvidence);
    }
    const rejectCode = directionSource === 'IMPULSE_SIDE' && !ACTIVE_FORCE_STATES.has(impulse.force_state)
      ? 'IMPULSE_FORCE_STATE_NOT_ACTIVE'
      : 'IMPULSE_NOT_READY';
    return noRupture(input, rejectCode, firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, baseMicroEvidence);
  }

  const canUseMicroReach = microDirClearAligned && micro.is_trigger_confirmed === true && c1.is_volume_divergence === false;
  const effectiveReachPips = canUseMicroReach
    ? Math.max(impulse.remaining_potential_pips, micro.micro_impulse_pips)
    : impulse.remaining_potential_pips;
  const microEvidence = buildMicroDirectionEvidence(
    directionSource,
    microDir,
    microDirClearAligned,
    microDirContradicts,
    effectiveReachPips,
  );

  // Compuerta 2: el alcance efectivo (potencial proyectado o microimpulso alineado con MicroDir CLEAR)
  // debe cubrir la distancia hasta el borde exterior del muro.
  if (effectiveReachPips < requiredClearancePips) {
    return noRupture(input, 'INSUFFICIENT_POTENTIAL_PIPS', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, microEvidence);
  }

  // Compuerta 3: churn solo se interpreta como contrario cuando el precio está junto al muro.
  if (c1.churn_detected === true && distanceToZonePips <= 0.5 * c1.atr_pips) {
    return noRupture(input, 'CHURN_AT_WALL', firstWall, nextWall, null, builtFirst.wallClass, triggerEvidence, env, microEvidence);
  }

  const forceClass = classifyImpulse(impulse, c1, directionSource, microDir);
  const wallClass = builtFirst.wallClass;
  const volumeClear = c1.is_volume_divergence === false && (isLastCandleDirectional(c1, direction) || microDirClearAligned);
  const bonusReasons = volumeAligned ? ['VOLUME_CONFIRMATION_BONUS'] : [];
  const isNearWall = requiredClearancePips <= 2.5 || distanceToZonePips <= 1.0;

  if (forceClass === 'WEAK') {
    return noRupture(input, 'WEAK_IMPULSE', firstWall, nextWall, forceClass, wallClass, triggerEvidence, env, microEvidence);
  }
  if (forceClass === 'MODERATE' && wallClass === 'STRONG') {
    const nearExitStrongBreak =
      firstWall.primary_timeframe !== 'H1'
      && distanceToZonePips === 0
      && requiredClearancePips <= 2.0
      && microDirClearAligned
      && micro.micro_force_score >= 0.75
      && effectiveReachPips >= requiredClearancePips * 2.0
      && volumeClear;
    if (nearExitStrongBreak) {
      return {
        neuron_id: 'N-GEO-05', contract_version: '2.0.0', snapshotId: input.snapshotId,
        assessment_status: 'COMPLETE', verdict: 'ROMPE',
        reason_codes: ['MODERATE_NEAR_EXIT_WITH_MICRO_CLEAR_PASSED', ...bonusReasons],
        reasoning: 'ROMPE: precio dentro del borde de salida del muro (<= 2.0p) con empuje micro fuerte y MicroDirección CLEAR coincidente.',
        first_wall: firstWall, next_wall: nextWall, impulse_class: forceClass, wall_class: wallClass,
        trigger_evidence: triggerEvidence, environmental_evidence: env, micro_direction_evidence: microEvidence,
      };
    }
    return noRupture(input, 'MODERATE_IMPULSE_VS_STRONG_WALL', firstWall, nextWall, forceClass, wallClass, triggerEvidence, env, microEvidence);
  }
  if (forceClass === 'MODERATE' && wallClass === 'WEAK') {
    return {
      neuron_id: 'N-GEO-05', contract_version: '2.0.0', snapshotId: input.snapshotId,
      assessment_status: 'COMPLETE', verdict: 'ROMPE', reason_codes: ['MODERATE_IMPULSE_VS_WEAK_WALL', ...bonusReasons],
      reasoning: 'ROMPE: Trigger presenta impulso MODERATE activo y alineado; C4 clasifica el primer muro como WEAK.',
      first_wall: firstWall, next_wall: nextWall, impulse_class: forceClass, wall_class: wallClass,
      trigger_evidence: triggerEvidence, environmental_evidence: env, micro_direction_evidence: microEvidence,
    };
  }
  if (forceClass === 'MODERATE' && wallClass === 'MODERATE') {
    if (volumeClear && wallDistanceAtr <= 1.0 && (microDirClearAligned || volumeAligned)
      && (isNearWall || effectiveReachPips >= requiredClearancePips)) {
      return {
        neuron_id: 'N-GEO-05', contract_version: '2.0.0', snapshotId: input.snapshotId,
        assessment_status: 'COMPLETE', verdict: 'ROMPE',
        reason_codes: ['MODERATE_VS_MODERATE_TIEBREAK_PASSED', ...bonusReasons],
        reasoning: 'ROMPE: desempate MODERATE/MODERATE aprobado sin divergencia de volumen, distancia <= 1.0 ATR y concordancia MicroDirección/Trigger.',
        first_wall: firstWall, next_wall: nextWall, impulse_class: forceClass, wall_class: wallClass,
        trigger_evidence: triggerEvidence, environmental_evidence: env, micro_direction_evidence: microEvidence,
      };
    }
    return noRupture(input, 'MODERATE_VS_MODERATE_TIEBREAK_FAILED', firstWall, nextWall, forceClass, wallClass, triggerEvidence, env, microEvidence);
  }
  if (forceClass === 'STRONG' && (wallClass === 'WEAK' || wallClass === 'MODERATE')) {
    return {
      neuron_id: 'N-GEO-05', contract_version: '2.0.0', snapshotId: input.snapshotId,
      assessment_status: 'COMPLETE', verdict: 'ROMPE', reason_codes: ['STRONG_IMPULSE_VS_WEAK_OR_MODERATE_WALL', ...bonusReasons],
      reasoning: 'ROMPE: Trigger presenta impulso STRONG activo y alineado frente a un primer muro WEAK/MODERATE.',
      first_wall: firstWall, next_wall: nextWall, impulse_class: forceClass, wall_class: wallClass,
      trigger_evidence: triggerEvidence, environmental_evidence: env, micro_direction_evidence: microEvidence,
    };
  }
  if (forceClass === 'STRONG' && wallClass === 'STRONG') {
    const isHeavyDistantWall =
      firstWall.primary_timeframe === 'H1'
      || (firstWall.primary_timeframe === 'M15'
        && firstWall.native_strength_class === 'MAJOR'
        && distanceToZonePips > 1.5
        && (firstWall.rejections ?? 0) >= 2);
    const manageableDistance = wallDistanceAtr <= 1.2;
    const passed = isHeavyDistantWall
      ? (microDirClearAligned
        && impulse.remaining_potential_pips >= requiredClearancePips * 1.25
        && manageableDistance
        && volumeClear
        && (volumeAligned || micro.micro_force_score >= 0.75))
      : (volumeClear
        && manageableDistance
        && (microDirClearAligned || volumeAligned)
        && (effectiveReachPips >= requiredClearancePips * 1.15
          || (requiredClearancePips <= 2.5 && microDirClearAligned && micro.micro_force_score >= 0.72)));
    if (passed) {
      return {
        neuron_id: 'N-GEO-05', contract_version: '2.0.0', snapshotId: input.snapshotId,
        assessment_status: 'COMPLETE', verdict: 'ROMPE', reason_codes: ['STRONG_VS_STRONG_TIEBREAK_PASSED', ...bonusReasons],
        reasoning: 'ROMPE: desempate STRONG/STRONG aprobado con alcance efectivo suficiente, distancia <= 1.2 ATR y sin divergencia de volumen.',
        first_wall: firstWall, next_wall: nextWall, impulse_class: forceClass, wall_class: wallClass,
        trigger_evidence: triggerEvidence, environmental_evidence: env, micro_direction_evidence: microEvidence,
      };
    }
    return noRupture(input, 'STRONG_VS_STRONG_TIEBREAK_FAILED', firstWall, nextWall, forceClass, wallClass, triggerEvidence, env, microEvidence);
  }

  return notAvailable(input, 'UNHANDLED_CLASSIFICATION_COMBINATION', microEvidence);
}

/** Envelope estructuralmente compatible con K2NeuronEnvelope; transporta, no altera K2. */
export function toK2NGeo05Envelope(output: NGeo05Output): NGeo05K2Envelope {
  const interpretation = output.verdict === 'ROMPE'
    ? 'FAVORABLE'
    : output.verdict === 'NO_ROMPE' ? 'ADVERSE' : 'NOT_AVAILABLE';
  return {
    value: output.verdict,
    interpretation,
    metadata: {
      neuron_id: output.neuron_id,
      contract_version: output.contract_version,
      snapshotId: output.snapshotId,
      reason_codes: [...output.reason_codes],
      reasoning: output.reasoning,
      first_wall: output.first_wall,
      next_wall: output.next_wall,
      impulse_class: output.impulse_class,
      wall_class: output.wall_class,
      trigger_evidence: output.trigger_evidence,
      environmental_evidence: output.environmental_evidence,
      micro_direction_evidence: output.micro_direction_evidence ?? null,
    },
  };
}
