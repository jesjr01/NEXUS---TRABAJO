/**
 * NEXUS K2 v3 — ADAPTIVE GEOMETRIC & DYNAMIC TP ENGINE
 * EURUSD / M5
 *
 * Core engine, deliberately decoupled from project-specific K2Types/Capa5Contracts.
 * A thin project adapter maps the real C5, K1 and NeuronResponse contracts into
 * K2AdaptiveInput. This avoids guessing interfaces that were not supplied.
 *
 * Responsibilities:
 * - Validate geometry and consistency across C5 and N-GEO-01..04.
 * - Validate contextual SL without multiplying GEO-04 adjustments twice.
 * - Generate structural TP1/TP2/TP3 and optional learned target candidates.
 * - Select a target using calibrated first-passage probabilities and net EV.
 * - Remain OBSERVE_ONLY when no approved probability model is available.
 * - Supervise an open position by issuing recommendations only; C8 executes.
 * - Label replay outcomes conservatively, including same-candle ambiguity.
 *
 * Important:
 * - BQF is never converted into a probability.
 * - Liquidity-magnet metadata is informational by default, not an automatic veto.
 * - A weak wall is not crossed without an accepted-break/retest event and a
 *   verified next-wall distance.
 * - No broker order is placed or modified by this module.
 */

// -----------------------------------------------------------------------------
// 1. Public contracts
// -----------------------------------------------------------------------------

export type K2Side = 'BUY' | 'SELL';
export type K2Phase = 'CONTINUATION' | 'INITIATION';
export type K2Mechanism = 'DIRECT' | 'PULLBACK' | 'REBOUND' | 'STRUCTURAL_TRANSITION';

export type K2WallState =
  | 'UNKNOWN'
  | 'APPROACHING'
  | 'TESTING'
  | 'REJECTED'
  | 'BROKEN_UNCONFIRMED'
  | 'BREAK_ACCEPTED'
  | 'RETEST_HELD'
  | 'SWEEP_RECLAIM';

export type K2DecisionStatus =
  | 'APPROVED'
  | 'OBSERVE_ONLY_MODEL_MISSING'
  | 'OBSERVE_ONLY_MODEL_NOT_APPROVED'
  | 'REJECTED_GEOMETRY'
  | 'REJECTED_EXPECTANCY'
  | 'RECALCULATION_REQUIRED'
  | 'INVALID_INPUT';

export type K2ModelMode = 'CALIBRATED_TRIPLE_OUTCOME' | 'CALIBRATED_BINARY_CONSERVATIVE';

export interface K2K1Candidate {
  status: 'CANDIDATE';
  direction: K2Side;
  phase: K2Phase;
  mechanism: K2Mechanism;
  score: number;
  scoreThreshold?: number;
  /** Optional legacy preference. It never overrides EV optimisation. */
  preferredTargetId?: 'TP1' | 'TP2' | 'TP3' | null;
}

export interface K2NeuronEnvelope<TValue = unknown> {
  value: TValue;
  interpretation?: 'FAVORABLE' | 'NEUTRAL' | 'ADVERSE' | 'CONDITIONAL' | 'NOT_AVAILABLE' | string;
  metadata?: Record<string, unknown> | null;
}

export interface K2NeuronBundle {
  N_GEO_01?: K2NeuronEnvelope<string> | null;
  N_GEO_02?: K2NeuronEnvelope<number> | null;
  N_GEO_03?: K2NeuronEnvelope<number> | null;
  N_GEO_04?: K2NeuronEnvelope<number | null> | null;
  N_TOUCH_01?: K2NeuronEnvelope<string> | null;
  N_EQH_01?: K2NeuronEnvelope<string> | null;
  N_REV_01?: K2NeuronEnvelope<string> | null;
  N_TREND_01?: K2NeuronEnvelope<string> | null;
  /** Additional K1 features are preserved for the model without hard coupling. */
  [key: string]: K2NeuronEnvelope<unknown> | null | undefined;
}

export interface K2ExecutionCosts {
  spreadPips: number;
  commissionRoundTripPips: number;
  slippageRoundTripPips: number;
  /** True when target distances already use executable Bid/Ask prices. */
  spreadEmbeddedInTargetDistances: boolean;
  /** True when SL distances already use executable Bid/Ask prices. */
  spreadEmbeddedInStopDistances: boolean;
  /** True when C5 wall distances already use executable Bid/Ask prices. */
  spreadEmbeddedInWallDistance: boolean;
}

export interface K2MarketContext {
  atrPips: number;
  costs: K2ExecutionCosts;
  marketRegime?: string | null;
  /** Maximum M5 bars used by the probability model's first-passage forecast. */
  horizonBars: number;
  /** Optional feature timestamp; stale or mismatched snapshots should be rejected upstream. */
  snapshotTimestamp?: number | null;
}

export interface K2StructuralTarget {
  id: 'TP1' | 'TP2' | 'TP3';
  distancePips: number;
}

export interface K2StructureContext {
  slStructuralPips: number;
  minSlAllowedPips: number | null;
  nearestResistancePips: number | null;
  nearestSupportPips: number | null;
  /** True when N-GEO-01/StructureOrchestrator report no solid wall in range. */
  wallUnboundedInRange?: boolean;
  /** Sovereign wall reference from N-GEO-05. */
  selectedWallRef?: string | null;
  /** The three geometric targets already calculated by C5/M1 or N-GEO-03. */
  targets: readonly K2StructuralTarget[];
  /** Optional absolute-price cross-check from C5/level producer. */
  priceReference?: { entryReferencePrice: number; directionalWallPrice: number; pipSize: number } | null;
}

export interface K2WallInteraction {
  state: K2WallState;
  /** Required to move beyond a broken/accepted wall. Never inferred from BQF alone. */
  nextWallDistancePips?: number | null;
  /** True only when C5 and GEO references in this snapshot describe the post-break wall. */
  referencesUpdatedAfterBreak?: boolean;
  barsAgo?: number | null;
  evidenceId?: string | null;
}

export interface K2ModelCalibration {
  outOfSampleValidated: boolean;
  productionApproved: boolean;
  brierScore: number;
  baselineBrierScore: number;
  validationSamples: number;
  ece?: number | null;
  trainedAt?: string | null;
}

export interface K2ModelFeatures {
  side: K2Side;
  phase: K2Phase;
  mechanism: K2Mechanism;
  candidateScore: number;
  atrPips: number;
  spreadPips: number;
  commissionRoundTripPips: number;
  slippageRoundTripPips: number;
  slPips: number;
  freeSpacePips: number;
  wallState: K2WallState;
  wallStrength: number | null;
  barrierQualityFactor: number | null;
  marketRegime: string | null;
  geo01IsFallback: boolean;
  geo03MagnetByTarget: Record<string, boolean | null>;
  geo03WallRfByTarget: Record<string, number | null>;
  neuronFeatures: Record<string, string | number | boolean | null>;
}

export interface K2LearnedTargetSuggestion {
  id: string;
  distancePips: number;
  quantile: number;
  supportSamples: number;
}

export interface K2TargetPrediction {
  /** Probability target is reached before SL within the stated horizon. */
  pTpFirst: number;
  /** Probability SL is reached before target within the stated horizon. */
  pSlFirst: number;
  /** Probability neither barrier is reached during the horizon. */
  pTimeout: number;
  /** Expected net pips conditional on timeout; must include execution costs. */
  expectedTimeoutNetPips: number;
  expectedResolutionBars?: number | null;
}

export interface K2ProbabilityModel {
  version: string;
  mode: K2ModelMode;
  calibration: K2ModelCalibration;
  /** Optional empirically learned MFE target quantiles. */
  suggestTargets?(features: K2ModelFeatures): readonly K2LearnedTargetSuggestion[];
  predictOutcomes(
    features: K2ModelFeatures,
    targets: readonly K2TargetForModel[],
    horizonBars: number,
  ): Readonly<Record<string, K2TargetPrediction>> | null;
}

export interface K2TargetForModel {
  id: string;
  grossTargetPips: number;
  netTargetPips: number;
  stopPips: number;
  netRR: number;
}

export interface K2AdaptiveInput {
  candidate: K2K1Candidate;
  market: K2MarketContext;
  structure: K2StructureContext;
  neurons: K2NeuronBundle;
  wallInteraction?: K2WallInteraction | null;
  model?: K2ProbabilityModel | null;
  /** Optional model features from the full 21-neuron K1 report. */
  neuronFeatures?: Record<string, string | number | boolean | null>;
}

export interface K2AdaptiveConfig {
  minNetTargetPips: number;
  maxNetTargetPips: number;
  minUsefulSpacePips: number;
  minNetRR: number;
  minNetEVPips: number;
  maxAbsoluteSlPips: number;
  minWallBufferPips: number;
  maxWallBufferPips: number;
  wallBufferAtrFraction: number;
  wallBufferSpreadFraction: number;
  wallHardnessBufferFraction: number;
  rejectedWallBufferMultiplier: number;
  testingWallBufferMultiplier: number;
  geometryDiscrepancyTolerancePips: number;
  maxProbabilitySumError: number;
  minModelValidationSamples: number;
  maxBrierScore: number;
  minLearnedTargetSupport: number;
  targetDedupTolerancePips: number;
  wallPriceDistanceTolerancePips: number;
  tieBreakEvTolerancePips: number;
  geo03RrDiscrepancyTolerance: number;
  allowBinaryConservativeModel: boolean;
  allowGeometryOnlyLiveApproval: boolean;
}

/** Defaults are initial engineering parameters, not empirically optimised values. */
export const DEFAULT_K2_ADAPTIVE_CONFIG: Readonly<K2AdaptiveConfig> = Object.freeze({
  minNetTargetPips: 3.0,
  maxNetTargetPips: 15.0,
  minUsefulSpacePips: 5.5,
  minNetRR: 1.5,
  minNetEVPips: 0.0,
  maxAbsoluteSlPips: 9.0,
  minWallBufferPips: 0.20,
  maxWallBufferPips: 1.50,
  wallBufferAtrFraction: 0.04,
  wallBufferSpreadFraction: 0.25,
  wallHardnessBufferFraction: 0.45,
  rejectedWallBufferMultiplier: 1.25,
  testingWallBufferMultiplier: 1.10,
  geometryDiscrepancyTolerancePips: 1.0,
  maxProbabilitySumError: 0.01,
  minModelValidationSamples: 50,
  maxBrierScore: 0.25,
  minLearnedTargetSupport: 30,
  targetDedupTolerancePips: 0.10,
  wallPriceDistanceTolerancePips: 0.30,
  tieBreakEvTolerancePips: 0.05,
  geo03RrDiscrepancyTolerance: 0.25,
  allowBinaryConservativeModel: true,
  allowGeometryOnlyLiveApproval: true,
});

export interface K2WallAnalysis {
  state: K2WallState;
  rawDistancePips: number;
  zoneWidthPips: number;
  dynamicBufferPips: number;
  c5NetSpacePips: number;
  geo01NetSpacePips: number | null;
  geo02NetSpacePips: number | null;
  usefulNetSpacePips: number;
  effectiveFreeSpacePips: number;
  selectedWallSource: 'C5' | 'GEO01' | 'GEO02' | 'CONSERVATIVE_MIN' | 'UNBOUNDED_IN_RANGE';
  priceLevelCheck: 'VERIFIED' | 'UNAVAILABLE' | 'MISMATCH';
  priceDerivedDistancePips: number | null;
  discrepancyPips: number | null;
  nextWallUsed: boolean;
  reasons: string[];
  warnings: string[];
}

export interface K2StopAnalysis {
  structuralPips: number;
  brokerMinimumPips: number;
  volatilityMinimumPips: number;
  geo04Pips: number | null;
  finalPips: number;
  recommendation: 'KEEP_AS_IS' | 'WIDEN_SL' | 'RECALCULATE' | null;
  reasons: string[];
  warnings: string[];
}

export interface K2TargetEvaluation {
  id: string;
  source: 'C5_STRUCTURAL' | 'LEARNED_MFE_QUANTILE';
  rawGrossTargetPips: number;
  clippedGrossTargetPips: number;
  netTargetPips: number;
  slPips: number;
  netRiskPips: number;
  netRR: number;
  geometryValid: boolean;
  probability: K2TargetPrediction | null;
  expectedNetValuePips: number | null;
  selected: boolean;
  reasons: string[];
  warnings: string[];
}

export interface K2AdaptiveResult {
  engine: 'NEXUS_K2_ADAPTIVE_GEOMETRIC_ENGINE';
  version: '3.0.0';
  status: K2DecisionStatus;
  executionAllowed: boolean;
  side: K2Side;
  phase: K2Phase;
  mechanism: K2Mechanism;
  selectedTargetId: string | null;
  technicalLimits: {
    slRangePips: { min: number; max: number } | null;
    tpRangePips: { min: number; max: number } | null;
    recommendedSLPips?: number | null;
    recommendedTPNetPips?: number | null;
    recommendedNetRR: number | null;
  };
  costs: {
    spreadPips: number;
    commissionRoundTripPips: number;
    slippageRoundTripPips: number;
    totalRoundTripPips: number;
    spreadEmbeddedInTargetDistances: boolean;
  };
  stop: K2StopAnalysis | null;
  wall: K2WallAnalysis | null;
  targets: K2TargetEvaluation[];
  model: {
    available: boolean;
    approved: boolean;
    version: string | null;
    mode: K2ModelMode | null;
    brierScore: number | null;
    reasons: string[];
  };
  reasons: string[];
  warnings: string[];
  evaluatedAt: string;
}

// -----------------------------------------------------------------------------
// 2. Internal helpers and validation
// -----------------------------------------------------------------------------

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function positive(value: unknown): value is number {
  return finite(value) && value > 0;
}

function nonNegative(value: unknown): value is number {
  return finite(value) && value >= 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function metadata(neuron: K2NeuronEnvelope<unknown> | null | undefined): Record<string, unknown> | null {
  return neuron?.metadata && typeof neuron.metadata === 'object' ? neuron.metadata : null;
}

function numericMeta(meta: Record<string, unknown> | null, key: string): number | null {
  const value = meta?.[key];
  return finite(value) ? value : null;
}

function boolMeta(meta: Record<string, unknown> | null, key: string): boolean | null {
  const value = meta?.[key];
  return typeof value === 'boolean' ? value : null;
}

function stringMeta(meta: Record<string, unknown> | null, key: string): string | null {
  const value = meta?.[key];
  return typeof value === 'string' ? value : null;
}

function validateInput(input: K2AdaptiveInput): string[] {
  const errors: string[] = [];
  if (!input || !input.candidate) return ['K1_CANDIDATE_MISSING'];
  if (input.candidate.status !== 'CANDIDATE') errors.push('K1_CANDIDATE_NOT_ACTIONABLE');
  if (!['BUY', 'SELL'].includes(input.candidate.direction)) errors.push('K1_DIRECTION_INVALID');
  if (!['CONTINUATION', 'INITIATION'].includes(input.candidate.phase)) errors.push('K1_PHASE_INVALID');
  if (!['DIRECT', 'PULLBACK', 'REBOUND', 'STRUCTURAL_TRANSITION'].includes(input.candidate.mechanism)) errors.push('K1_MECHANISM_INVALID');
  if (!finite(input.candidate.score) || input.candidate.score < 0 || input.candidate.score > 100) errors.push('K1_SCORE_INVALID');

  if (!positive(input.market?.atrPips)) errors.push('ATR_PIPS_MISSING_OR_INVALID');
  if (!nonNegative(input.market?.costs?.spreadPips)) errors.push('SPREAD_PIPS_MISSING_OR_INVALID');
  if (!nonNegative(input.market?.costs?.commissionRoundTripPips)) errors.push('COMMISSION_PIPS_MISSING_OR_INVALID');
  if (!nonNegative(input.market?.costs?.slippageRoundTripPips)) errors.push('SLIPPAGE_PIPS_MISSING_OR_INVALID');
  if (typeof input.market?.costs?.spreadEmbeddedInTargetDistances !== 'boolean') errors.push('TARGET_SPREAD_BASIS_UNDECLARED');
  if (typeof input.market?.costs?.spreadEmbeddedInStopDistances !== 'boolean') errors.push('STOP_SPREAD_BASIS_UNDECLARED');
  if (typeof input.market?.costs?.spreadEmbeddedInWallDistance !== 'boolean') errors.push('WALL_SPREAD_BASIS_UNDECLARED');
  if (!Number.isInteger(input.market?.horizonBars) || input.market.horizonBars <= 0) errors.push('HORIZON_BARS_MISSING_OR_INVALID');

  if (!positive(input.structure?.slStructuralPips)) errors.push('STRUCTURAL_SL_MISSING_OR_INVALID');
  if (
    input.structure?.minSlAllowedPips !== null &&
    input.structure?.minSlAllowedPips !== undefined &&
    !positive(input.structure.minSlAllowedPips)
  ) {
    errors.push('MINIMUM_SL_MISSING_OR_INVALID');
  }
  if (!Array.isArray(input.structure?.targets)) errors.push('STRUCTURAL_TARGETS_MISSING');
  if (input.structure?.targets?.some(t => !positive(t.distancePips))) errors.push('STRUCTURAL_TARGET_INVALID');

  const wall = input.candidate.direction === 'BUY'
    ? input.structure?.nearestResistancePips
    : input.structure?.nearestSupportPips;
  if (!input.structure?.wallUnboundedInRange && !nonNegative(wall)) {
    errors.push('DIRECTIONAL_WALL_DISTANCE_MISSING_OR_INVALID');
  }

  const g1 = metadata(input.neurons?.N_GEO_01);
  const zoneWidth = numericMeta(g1, 'zone_width_pips');
  if (zoneWidth === null || zoneWidth < 0) errors.push('GEO01_ZONE_WIDTH_MISSING_OR_INVALID');

  const priceReference = input.structure?.priceReference;
  if (priceReference) {
    if (!positive(priceReference.entryReferencePrice)
        || !positive(priceReference.directionalWallPrice)
        || !positive(priceReference.pipSize)) {
      errors.push('ABSOLUTE_WALL_PRICE_REFERENCE_PARTIAL_OR_INVALID');
    } else {
      const isCorrectSide = input.candidate.direction === 'BUY'
        ? priceReference.directionalWallPrice > priceReference.entryReferencePrice
        : priceReference.directionalWallPrice < priceReference.entryReferencePrice;
      if (!isCorrectSide) errors.push('ABSOLUTE_WALL_PRICE_ON_WRONG_SIDE');
    }
  }

  return errors;
}

function isModelApproved(
  model: K2ProbabilityModel | null | undefined,
  config: K2AdaptiveConfig,
): { approved: boolean; reasons: string[] } {
  if (!model) return { approved: false, reasons: ['PROBABILITY_MODEL_MISSING'] };
  const c = model.calibration;
  const reasons: string[] = [];
  if (!model.version) reasons.push('MODEL_VERSION_MISSING');
  if (!c || c.outOfSampleValidated !== true) reasons.push('MODEL_NOT_VALIDATED_OUT_OF_SAMPLE');
  if (c?.productionApproved !== true) reasons.push('MODEL_NOT_PRODUCTION_APPROVED');
  if (!finite(c?.brierScore) || c.brierScore >= config.maxBrierScore) reasons.push('MODEL_BRIER_ABOVE_LIMIT_OR_MISSING');
  if (!finite(c?.baselineBrierScore) || (finite(c?.brierScore) && c.brierScore >= c.baselineBrierScore)) reasons.push('MODEL_DOES_NOT_BEAT_BASELINE');
  if (!finite(c?.validationSamples) || c.validationSamples < config.minModelValidationSamples) reasons.push('MODEL_VALIDATION_SAMPLE_TOO_SMALL');
  if (model.mode === 'CALIBRATED_BINARY_CONSERVATIVE' && !config.allowBinaryConservativeModel) reasons.push('BINARY_MODEL_MODE_DISABLED');
  return { approved: reasons.length === 0, reasons };
}

export function validateK2ModelApproval(
  model: K2ProbabilityModel | null | undefined,
  configOverrides: Partial<K2AdaptiveConfig> = {},
): { approved: boolean; reasons: string[] } {
  const config: K2AdaptiveConfig = { ...DEFAULT_K2_ADAPTIVE_CONFIG, ...configOverrides, allowGeometryOnlyLiveApproval: false };
  return isModelApproved(model, config);
}

function roundTripCosts(market: K2MarketContext): number {
  const costs = market?.costs;
  if (!costs) return 0;
  const spread = costs.spreadEmbeddedInTargetDistances ? 0 : (finite(costs.spreadPips) ? costs.spreadPips : 0);
  const commission = finite(costs.commissionRoundTripPips) ? costs.commissionRoundTripPips : 0;
  const slippage = finite(costs.slippageRoundTripPips) ? costs.slippageRoundTripPips : 0;
  return spread + commission + slippage;
}

// -----------------------------------------------------------------------------
// 3. Dynamic wall analyser
// -----------------------------------------------------------------------------

function analyseWall(input: K2AdaptiveInput, config: K2AdaptiveConfig): K2WallAnalysis {
  const geo01 = metadata(input.neurons.N_GEO_01);
  const geo02 = metadata(input.neurons.N_GEO_02);
  const side = input.candidate.direction;
  const rawC5Distance = side === 'BUY'
    ? input.structure.nearestResistancePips
    : input.structure.nearestSupportPips;
  const zoneWidth = numericMeta(geo01, 'zone_width_pips') ?? 0;
  const geo01Gross = numericMeta(geo01, 'distance_to_wall_gross_pips');
  const geo01Space = numericMeta(geo01, 'real_space_pips');
  const wallStrengthRaw = numericMeta(geo01, 'wall_strength');
  const bqfRaw = numericMeta(geo02, 'barrier_quality_factor');
  const wallStrength = wallStrengthRaw !== null && wallStrengthRaw >= 0 && wallStrengthRaw <= 1 ? wallStrengthRaw : null;
  const bqf = bqfRaw !== null && bqfRaw >= 0 && bqfRaw <= 1 ? bqfRaw : null;
  const state = input.wallInteraction?.state ?? 'UNKNOWN';
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (geo01Space === null && !nonNegative(rawC5Distance)) {
    return {
      state,
      rawDistancePips: 0,
      zoneWidthPips: round2(zoneWidth),
      dynamicBufferPips: 0,
      c5NetSpacePips: 0,
      geo01NetSpacePips: null,
      geo02NetSpacePips: null,
      usefulNetSpacePips: 0,
      effectiveFreeSpacePips: 0,
      selectedWallSource: 'GEO01',
      priceLevelCheck: 'UNAVAILABLE',
      priceDerivedDistancePips: null,
      discrepancyPips: null,
      nextWallUsed: false,
      reasons: ['NO_EXECUTABLE_WALL_AHEAD'],
      warnings: ['NO_SELECTED_WALL_SPACE_AVAILABLE'],
    };
  }

  const effectiveRawDistance = geo01Gross ?? rawC5Distance ?? 0;
  const priceReference = input.structure.priceReference ?? null;
  const priceDerivedDistance = priceReference
    ? Math.abs(priceReference.directionalWallPrice - priceReference.entryReferencePrice) / priceReference.pipSize
    : null;
  const priceDistanceMismatch = priceDerivedDistance !== null
    && Math.abs(priceDerivedDistance - effectiveRawDistance) > Math.max(config.wallPriceDistanceTolerancePips, 0.5);
  const priceLevelCheck: K2WallAnalysis['priceLevelCheck'] = priceReference
    ? (priceDistanceMismatch ? 'MISMATCH' : 'VERIFIED')
    : 'UNAVAILABLE';
  if (priceDistanceMismatch && priceDerivedDistance !== null) {
    warnings.push(`ABSOLUTE_WALL_PRICE_DISTANCE_MISMATCH_GEO01_${round2(effectiveRawDistance)}_PRICE_${round2(priceDerivedDistance)}`);
  }

  // Margen de seguridad acotado únicamente desde BQF de GEO-02 (respaldo wall_strength de GEO-01)
  const hardnessForBuffer = bqf ?? wallStrength ?? 0;
  const baseBuffer = Math.max(
    config.minWallBufferPips,
    input.market.atrPips * config.wallBufferAtrFraction,
    input.market.costs.spreadPips * config.wallBufferSpreadFraction,
  );
  let stateMultiplier = 1;
  if (state === 'REJECTED') stateMultiplier = config.rejectedWallBufferMultiplier;
  if (state === 'TESTING' || state === 'BROKEN_UNCONFIRMED') stateMultiplier = config.testingWallBufferMultiplier;
  const dynamicBuffer = clamp(
    baseBuffer * (1 + hardnessForBuffer * config.wallHardnessBufferFraction) * stateMultiplier,
    config.minWallBufferPips,
    config.maxWallBufferPips,
  );

  // GEO-01 ya descontó spread en real_space_pips (D_bruta - spread); no descontar spread otra vez.
  const postSpreadSpace = geo01Space !== null
    ? geo01Space
    : Math.max(0, effectiveRawDistance - (input.market.costs.spreadEmbeddedInWallDistance ? 0 : input.market.costs.spreadPips));

  const executionExtras = input.market.costs.commissionRoundTripPips + input.market.costs.slippageRoundTripPips;
  const usefulNetSpace = Math.max(0, postSpreadSpace - dynamicBuffer - executionExtras);
  const totalCosts = roundTripCosts(input.market);
  // Tope bruto equivalente al espacio útil neto antes del muro + costes de objetivo
  const maxGrossTargetSpace = usefulNetSpace > 0 ? usefulNetSpace + totalCosts : 0;

  if (wallStrength === null) warnings.push('GEO01_WALL_STRENGTH_MISSING_OR_OUT_OF_RANGE');
  if (bqf === null) warnings.push('GEO02_BQF_MISSING_OR_OUT_OF_RANGE');
  if (usefulNetSpace < config.minUsefulSpacePips) {
    reasons.push(`INSUFFICIENT_USEFUL_SPACE_BELOW_${config.minUsefulSpacePips}_PIPS`);
  }

  return {
    state,
    rawDistancePips: round2(effectiveRawDistance),
    zoneWidthPips: round2(zoneWidth),
    dynamicBufferPips: round2(dynamicBuffer),
    c5NetSpacePips: round2(postSpreadSpace),
    geo01NetSpacePips: geo01Space !== null ? round2(geo01Space) : null,
    geo02NetSpacePips: null,
    usefulNetSpacePips: round2(usefulNetSpace),
    effectiveFreeSpacePips: round2(maxGrossTargetSpace),
    selectedWallSource: 'GEO01',
    priceLevelCheck,
    priceDerivedDistancePips: priceDerivedDistance === null ? null : round2(priceDerivedDistance),
    discrepancyPips: null,
    nextWallUsed: false,
    reasons,
    warnings,
  };
}

// -----------------------------------------------------------------------------
// 4. Contextual SL reference — sin multiplicador ATR ni veto RECALCULATE
// -----------------------------------------------------------------------------

function analyseStop(input: K2AdaptiveInput, config: K2AdaptiveConfig): K2StopAnalysis | null {
  const geo04 = metadata(input.neurons.N_GEO_04);
  const geo04PipsRaw = numericMeta(geo04, 'sl_structural_pips') ?? numericMeta(geo04, 'sl_final_pips');
  const geo04Pips = geo04PipsRaw !== null && geo04PipsRaw > 0 ? geo04PipsRaw : null;
  const spreadForBroker = input.market.costs.spreadEmbeddedInStopDistances ? 0 : input.market.costs.spreadPips;
  const hasBrokerMin = positive(input.structure.minSlAllowedPips);
  const brokerMinimum = hasBrokerMin ? input.structure.minSlAllowedPips! + spreadForBroker : 0;
  const structural = geo04Pips ?? input.structure.slStructuralPips;
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (!hasBrokerMin) warnings.push('BROKER_MIN_SL_UNAVAILABLE');

  const finalPips = Math.max(structural, brokerMinimum, 0.5);
  if (finalPips > config.maxAbsoluteSlPips) {
    warnings.push(`STRUCTURAL_SL_${round2(finalPips)}_EXCEEDS_MAX_${config.maxAbsoluteSlPips}; PROPORTIONAL_SCALPING_SL_SOUGHT`);
  } else {
    reasons.push('GEO04_STRUCTURAL_SL_ACCEPTED');
  }

  return {
    structuralPips: round2(structural),
    brokerMinimumPips: round2(brokerMinimum),
    volatilityMinimumPips: 0,
    geo04Pips: geo04Pips === null ? null : round2(geo04Pips),
    finalPips: round2(finalPips),
    recommendation: 'KEEP_AS_IS',
    reasons,
    warnings,
  };
}

// -----------------------------------------------------------------------------
// 5. TP candidate generator, model validation and EV optimiser
// -----------------------------------------------------------------------------

interface InternalCandidate {
  id: string;
  source: 'C5_STRUCTURAL' | 'LEARNED_MFE_QUANTILE';
  rawGross: number;
  clippedGross: number;
  netTarget: number;
  slPips: number;
  slMin: number;
  slMax: number;
  netRisk: number;
  netRR: number;
  geometryValid: boolean;
  reasons: string[];
  warnings: string[];
}

function modelFeatures(input: K2AdaptiveInput, wall: K2WallAnalysis, stop: K2StopAnalysis): K2ModelFeatures {
  const g1 = metadata(input.neurons.N_GEO_01);
  const g2 = metadata(input.neurons.N_GEO_02);
  const g3 = metadata(input.neurons.N_GEO_03);
  const wallStrengthRaw = numericMeta(g1, 'wall_strength');
  const bqfRaw = numericMeta(g2, 'barrier_quality_factor');
  const magnetByTarget: Record<string, boolean | null> = {
    TP1: boolMeta(g3, 'tp1_is_magnet'),
    TP2: boolMeta(g3, 'tp2_is_magnet'),
    TP3: boolMeta(g3, 'tp3_is_magnet'),
  };
  return {
    side: input.candidate.direction,
    phase: input.candidate.phase,
    mechanism: input.candidate.mechanism,
    candidateScore: input.candidate.score,
    atrPips: input.market.atrPips,
    spreadPips: input.market.costs.spreadPips,
    commissionRoundTripPips: input.market.costs.commissionRoundTripPips,
    slippageRoundTripPips: input.market.costs.slippageRoundTripPips,
    slPips: stop.finalPips,
    freeSpacePips: wall.effectiveFreeSpacePips,
    wallState: wall.state,
    wallStrength: wallStrengthRaw !== null && wallStrengthRaw >= 0 && wallStrengthRaw <= 1 ? wallStrengthRaw : null,
    barrierQualityFactor: bqfRaw !== null && bqfRaw >= 0 && bqfRaw <= 1 ? bqfRaw : null,
    marketRegime: input.market.marketRegime ?? null,
    geo01IsFallback: boolMeta(g1, 'is_fallback') === true,
    geo03MagnetByTarget: magnetByTarget,
    geo03WallRfByTarget: {
      TP1: numericMeta(g3, 'tp1_wall_rf'),
      TP2: numericMeta(g3, 'tp2_wall_rf'),
      TP3: numericMeta(g3, 'tp3_wall_rf'),
    },
    neuronFeatures: input.neuronFeatures ?? {},
  };
}

function riskRoundTripCosts(market: K2MarketContext): number {
  const costs = market?.costs;
  if (!costs) return 0;
  const spread = costs.spreadEmbeddedInStopDistances ? 0 : (finite(costs.spreadPips) ? costs.spreadPips : 0);
  const commission = finite(costs.commissionRoundTripPips) ? costs.commissionRoundTripPips : 0;
  const slippage = finite(costs.slippageRoundTripPips) ? costs.slippageRoundTripPips : 0;
  return spread + commission + slippage;
}

function generateCandidates(
  input: K2AdaptiveInput,
  wall: K2WallAnalysis,
  stop: K2StopAnalysis,
  config: K2AdaptiveConfig,
  allowLearnedTargets: boolean,
): InternalCandidate[] {
  const totalCosts = roundTripCosts(input.market);
  const riskCosts = riskRoundTripCosts(input.market);
  const slMinFloor = Math.max(0.5, stop.brokerMinimumPips);
  const candidates: Array<{ id: string; source: InternalCandidate['source']; distance: number }> = [];
  const seen = new Set<string>();

  for (const t of input.structure.targets) {
    if (!positive(t.distancePips)) continue;
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    candidates.push({ id: t.id, source: 'C5_STRUCTURAL', distance: t.distancePips });
  }

  // Asegurar que el techo real disponible (TP máximo alcanzable) forme parte del rango dinámico si no estaba representado
  const maxReachableGross = wall.effectiveFreeSpacePips;
  if (positive(maxReachableGross)) {
    const maxCappedGross = round2(Math.min(maxReachableGross, config.maxNetTargetPips + totalCosts));
    const dupMax = candidates.some(c => Math.abs(c.distance - maxCappedGross) <= config.targetDedupTolerancePips);
    if (!dupMax && maxCappedGross >= config.minNetTargetPips + totalCosts) {
      candidates.push({ id: 'TP_WALL_CAP', source: 'C5_STRUCTURAL', distance: maxCappedGross });
    }
  }

  if (allowLearnedTargets && input.model?.suggestTargets) {
    try {
      const features = modelFeatures(input, wall, stop);
      for (const learned of input.model.suggestTargets(features)) {
        if (!learned || !positive(learned.distancePips)) continue;
        if (!finite(learned.quantile) || learned.quantile <= 0 || learned.quantile >= 1) continue;
        if (!finite(learned.supportSamples) || learned.supportSamples < config.minLearnedTargetSupport) continue;
        const id = learned.id?.trim();
        if (!id || seen.has(id)) continue;
        const duplicateDistance = candidates.some(existing =>
          Math.abs(existing.distance - learned.distancePips) <= config.targetDedupTolerancePips,
        );
        if (duplicateDistance) continue;
        seen.add(id);
        candidates.push({ id, source: 'LEARNED_MFE_QUANTILE', distance: learned.distancePips });
      }
    } catch {
      // Suggestions are optional; a failed suggestion provider must not corrupt geometry.
    }
  }

  return candidates.map(candidate => {
    const reasons: string[] = [];
    const warnings: string[] = [];
    const clippedGross = round2(Math.min(candidate.distance, wall.effectiveFreeSpacePips));
    const netTarget = round2(Math.max(0, clippedGross - totalCosts));
    if (clippedGross < candidate.distance) reasons.push('TARGET_CLIPPED_TO_VERIFIED_FREE_SPACE');

    const g3 = metadata(input.neurons.N_GEO_03);
    const magnetKey = candidate.id === 'TP1' ? 'tp1_is_magnet' : candidate.id === 'TP2' ? 'tp2_is_magnet' : candidate.id === 'TP3' ? 'tp3_is_magnet' : null;
    if (magnetKey && boolMeta(g3, magnetKey) === true) warnings.push('LIQUIDITY_MAGNET_FLAG_INFORMATIONAL; NOT_AUTO_BLOCKED');

    // SL dinámico proporcional dentro de [SL_broker, min(9, TP_neto / 1.5 - costes de riesgo)]
    const slMaxForTarget = round2(Math.min(config.maxAbsoluteSlPips, (netTarget / config.minNetRR) - riskCosts));
    const slMinForTarget = round2(slMinFloor);
    const canFitSl = slMaxForTarget >= slMinForTarget;
    const slForTarget = canFitSl
      ? round2(clamp(stop.finalPips, slMinForTarget, slMaxForTarget))
      : round2(Math.max(slMinForTarget, Math.min(stop.finalPips, config.maxAbsoluteSlPips)));

    if (canFitSl && stop.finalPips > slMaxForTarget) {
      reasons.push('SL_CAPPED_TO_SCALPING_RR_LIMIT');
    }

    const netRisk = round2(slForTarget + riskCosts);
    const netRR = netRisk > 0 ? round2(netTarget / netRisk) : Number.NaN;

    const withinNetBand = netTarget >= config.minNetTargetPips && netTarget <= config.maxNetTargetPips;
    const rrOk = finite(netRR) && netRR >= config.minNetRR - 1e-2;
    const geometryValid = finite(wall.usefulNetSpacePips)
      && wall.usefulNetSpacePips >= config.minUsefulSpacePips
      && clippedGross > 0
      && withinNetBand
      && canFitSl
      && rrOk
      && slForTarget <= config.maxAbsoluteSlPips;

    if (!withinNetBand) reasons.push(`NET_TARGET_OUTSIDE_${config.minNetTargetPips}_${config.maxNetTargetPips}_PIPS`);
    if (!canFitSl || !rrOk) reasons.push(`NET_RR_BELOW_${config.minNetRR}`);
    if (!finite(wall.usefulNetSpacePips) || wall.usefulNetSpacePips < config.minUsefulSpacePips) {
      reasons.push(`INSUFFICIENT_USEFUL_SPACE_BELOW_${config.minUsefulSpacePips}_PIPS`);
    }
    return {
      id: candidate.id,
      source: candidate.source,
      rawGross: candidate.distance,
      clippedGross,
      netTarget,
      slPips: slForTarget,
      slMin: slMinForTarget,
      slMax: Math.max(slMinForTarget, slMaxForTarget),
      netRisk,
      netRR,
      geometryValid,
      reasons,
      warnings,
    };
  });
}

function validPrediction(
  prediction: K2TargetPrediction | undefined,
  config: K2AdaptiveConfig,
): boolean {
  if (!prediction) return false;
  const values = [prediction.pTpFirst, prediction.pSlFirst, prediction.pTimeout];
  if (values.some(v => !finite(v) || v < 0 || v > 1)) return false;
  if (!finite(prediction.expectedTimeoutNetPips)) return false;
  const sum = prediction.pTpFirst + prediction.pSlFirst + prediction.pTimeout;
  if (Math.abs(sum - 1) > config.maxProbabilitySumError) return false;
  if (prediction.expectedResolutionBars !== undefined && prediction.expectedResolutionBars !== null
      && (!finite(prediction.expectedResolutionBars) || prediction.expectedResolutionBars < 0)) return false;
  return true;
}

function normalizePrediction(prediction: K2TargetPrediction): K2TargetPrediction {
  const total = prediction.pTpFirst + prediction.pSlFirst + prediction.pTimeout;
  return {
    ...prediction,
    pTpFirst: prediction.pTpFirst / total,
    pSlFirst: prediction.pSlFirst / total,
    pTimeout: prediction.pTimeout / total,
  };
}

function makeEV(
  prediction: K2TargetPrediction,
  target: InternalCandidate,
): number {
  const netWin = target.netTarget;
  const netLoss = target.netRisk;
  return prediction.pTpFirst * netWin
    - prediction.pSlFirst * netLoss
    + prediction.pTimeout * prediction.expectedTimeoutNetPips;
}

function validateConfig(config: K2AdaptiveConfig): string[] {
  const errors: string[] = [];
  if (!positive(config.minNetTargetPips) || !positive(config.maxNetTargetPips) || config.minNetTargetPips > config.maxNetTargetPips) errors.push('CONFIG_NET_TARGET_BAND_INVALID');
  if (!positive(config.minUsefulSpacePips)) errors.push('CONFIG_MIN_USEFUL_SPACE_INVALID');
  if (!positive(config.minNetRR)) errors.push('CONFIG_MIN_NET_RR_INVALID');
  if (!finite(config.minNetEVPips)) errors.push('CONFIG_MIN_NET_EV_INVALID');
  if (!positive(config.maxAbsoluteSlPips)) errors.push('CONFIG_MAX_SL_INVALID');
  if (!nonNegative(config.minWallBufferPips) || !positive(config.maxWallBufferPips) || config.minWallBufferPips > config.maxWallBufferPips) errors.push('CONFIG_WALL_BUFFER_RANGE_INVALID');
  if (!nonNegative(config.wallBufferAtrFraction) || !nonNegative(config.wallBufferSpreadFraction) || !nonNegative(config.wallHardnessBufferFraction)) errors.push('CONFIG_WALL_BUFFER_MULTIPLIERS_INVALID');
  if (!positive(config.geometryDiscrepancyTolerancePips) || !positive(config.maxProbabilitySumError)) errors.push('CONFIG_VALIDATION_TOLERANCES_INVALID');
  if (!Number.isInteger(config.minModelValidationSamples) || config.minModelValidationSamples < 1) errors.push('CONFIG_MODEL_SAMPLE_FLOOR_INVALID');
  if (!finite(config.maxBrierScore) || config.maxBrierScore <= 0 || config.maxBrierScore >= 1) errors.push('CONFIG_BRIER_THRESHOLD_INVALID');
  if (!Number.isInteger(config.minLearnedTargetSupport) || config.minLearnedTargetSupport < 1) errors.push('CONFIG_LEARNED_TARGET_SUPPORT_INVALID');
  if (!nonNegative(config.targetDedupTolerancePips) || !nonNegative(config.tieBreakEvTolerancePips) || !nonNegative(config.geo03RrDiscrepancyTolerance) || !positive(config.wallPriceDistanceTolerancePips)) errors.push('CONFIG_COMPARISON_TOLERANCES_INVALID');
  return errors;
}

// -----------------------------------------------------------------------------
// 6. Main K2 evaluation
// -----------------------------------------------------------------------------

export class K2AdaptiveEngine {
  public static evaluate(
    input: K2AdaptiveInput,
    configOverrides: Partial<K2AdaptiveConfig> = {},
  ): K2AdaptiveResult {
    const config: K2AdaptiveConfig = { ...DEFAULT_K2_ADAPTIVE_CONFIG, ...configOverrides };
    const side = input?.candidate?.direction ?? 'BUY';
    const phase = input?.candidate?.phase ?? 'CONTINUATION';
    const mechanism = input?.candidate?.mechanism ?? 'DIRECT';
    const costsTotal = input?.market ? roundTripCosts(input.market) : 0;
    const base: Omit<K2AdaptiveResult, 'status' | 'executionAllowed' | 'stop' | 'wall' | 'targets' | 'model' | 'selectedTargetId' | 'technicalLimits' | 'reasons' | 'warnings'> = {
      engine: 'NEXUS_K2_ADAPTIVE_GEOMETRIC_ENGINE',
      version: '3.0.0',
      side,
      phase,
      mechanism,
      costs: {
        spreadPips: input?.market?.costs?.spreadPips ?? 0,
        commissionRoundTripPips: input?.market?.costs?.commissionRoundTripPips ?? 0,
        slippageRoundTripPips: input?.market?.costs?.slippageRoundTripPips ?? 0,
        totalRoundTripPips: costsTotal,
        spreadEmbeddedInTargetDistances: input?.market?.costs?.spreadEmbeddedInTargetDistances ?? false,
      },
      evaluatedAt: new Date().toISOString(),
    };

    const configErrors = validateConfig(config);
    const errors = [...configErrors, ...validateInput(input)];
    if (errors.length) {
      return {
        ...base,
        status: 'INVALID_INPUT',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: null, tpRangePips: null, recommendedNetRR: null },
        stop: null,
        wall: null,
        targets: [],
        model: { available: !!input?.model, approved: false, version: input?.model?.version ?? null, mode: input?.model?.mode ?? null, brierScore: input?.model?.calibration?.brierScore ?? null, reasons: ['INPUT_VALIDATION_FAILED'] },
        reasons: errors,
        warnings: [],
      };
    }

    const modelGate = isModelApproved(input.model, config);
    const modelInfo = {
      available: !!input.model,
      approved: modelGate.approved,
      version: input.model?.version ?? null,
      mode: input.model?.mode ?? null,
      brierScore: input.model?.calibration?.brierScore ?? null,
      reasons: modelGate.reasons,
    };

    const stop = analyseStop(input, config);
    if (!stop) {
      return {
        ...base,
        status: 'INVALID_INPUT',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: null, tpRangePips: null, recommendedNetRR: null },
        stop: null,
        wall: null,
        targets: [],
        model: modelInfo,
        reasons: ['STOP_ANALYSIS_FAILED'],
        warnings: [],
      };
    }

    const wall = analyseWall(input, config);
    if (!finite(wall.usefulNetSpacePips) || wall.usefulNetSpacePips < config.minUsefulSpacePips) {
      return {
        ...base,
        status: 'REJECTED_GEOMETRY',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: stop.finalPips, max: stop.finalPips }, tpRangePips: null, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop,
        wall,
        targets: [],
        model: modelInfo,
        reasons: wall.reasons.length ? wall.reasons : [`INSUFFICIENT_USEFUL_SPACE_BELOW_${config.minUsefulSpacePips}_PIPS`],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }

    const internalCandidates = generateCandidates(input, wall, stop, config, modelGate.approved);
    const targetEvaluations: K2TargetEvaluation[] = internalCandidates.map(c => ({
      id: c.id,
      source: c.source,
      rawGrossTargetPips: round2(c.rawGross),
      clippedGrossTargetPips: round2(c.clippedGross),
      netTargetPips: round2(c.netTarget),
      slPips: c.slPips,
      netRiskPips: round2(c.netRisk),
      netRR: finite(c.netRR) ? round2(c.netRR) : 0,
      geometryValid: c.geometryValid,
      probability: null,
      expectedNetValuePips: null,
      selected: false,
      reasons: [...c.reasons],
      warnings: [...c.warnings],
    }));

    const geometricallyValid = internalCandidates.filter(c => c.geometryValid);
    if (!geometricallyValid.length) {
      return {
        ...base,
        status: 'REJECTED_GEOMETRY',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: stop.finalPips, max: stop.finalPips }, tpRangePips: null, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop,
        wall,
        targets: targetEvaluations,
        model: modelInfo,
        reasons: ['NO_VIABLE_SL_TP_COMBINATION_IN_SPACE', ...internalCandidates.flatMap(c => c.reasons)],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }

    const minValidSl = Math.min(...geometricallyValid.map(c => c.slMin));
    const maxValidSl = Math.max(...geometricallyValid.map(c => c.slMax));
    const minValidGross = Math.min(...geometricallyValid.map(c => c.clippedGross));
    const maxValidGross = Math.max(...geometricallyValid.map(c => c.clippedGross));

    if (!modelGate.approved || !input.model) {
      if (config.allowGeometryOnlyLiveApproval === true) {
        const chosenGeom = geometricallyValid[0];
        const finalStop = { ...stop, finalPips: chosenGeom.slPips };
        const selectedEval = targetEvaluations.find(t => t.id === chosenGeom.id);
        if (selectedEval) selectedEval.selected = true;
        return {
          ...base,
          status: 'APPROVED',
          executionAllowed: true,
          selectedTargetId: chosenGeom.id,
          technicalLimits: {
            slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) },
            tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) },
            recommendedSLPips: round2(chosenGeom.slPips),
            recommendedTPNetPips: round2(chosenGeom.netTarget),
            recommendedNetRR: round2(chosenGeom.netRR),
          },
          stop: finalStop,
          wall,
          targets: targetEvaluations,
          model: modelInfo,
          reasons: [
            'GEOMETRY_ONLY_LIVE_APPROVAL',
            'GEOMETRY_ONLY_NO_PROBABILITY_MODEL',
            'GEOMETRY_VALIDATED',
            'DYNAMIC_SL_TP_RANGES_COMPUTED',
            `NET_RR_${round2(chosenGeom.netRR)}`,
            ...chosenGeom.reasons,
            ...wall.reasons,
            ...stop.reasons,
          ],
          warnings: [...stop.warnings, ...wall.warnings],
        };
      }

      const noModelStatus: K2DecisionStatus = input.model ? 'OBSERVE_ONLY_MODEL_NOT_APPROVED' : 'OBSERVE_ONLY_MODEL_MISSING';
      return {
        ...base,
        status: noModelStatus,
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) }, tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) }, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop,
        wall,
        targets: targetEvaluations,
        model: modelInfo,
        reasons: ['GEOMETRY_VALID_BUT_NO_PRODUCTION_APPROVED_PROBABILITY_MODEL', ...modelGate.reasons],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }

    const features = modelFeatures(input, wall, stop);
    const modelTargets: K2TargetForModel[] = geometricallyValid.map(c => ({
      id: c.id,
      grossTargetPips: round2(c.clippedGross),
      netTargetPips: round2(c.netTarget),
      stopPips: c.slPips,
      netRR: round2(c.netRR),
    }));

    let predictions: Readonly<Record<string, K2TargetPrediction>> | null = null;
    try {
      predictions = input.model.predictOutcomes(features, modelTargets, input.market.horizonBars);
    } catch {
      predictions = null;
    }

    if (!predictions) {
      return {
        ...base,
        status: 'OBSERVE_ONLY_MODEL_NOT_APPROVED',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) }, tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) }, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop,
        wall,
        targets: targetEvaluations,
        model: { ...modelInfo, approved: false, reasons: [...modelInfo.reasons, 'MODEL_PREDICTION_FAILED'] },
        reasons: ['MODEL_PREDICTION_FAILED; NO_BQF_OR_OTHER_PROBABILITY_PROXY_ALLOWED'],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }

    const eligible: Array<{ internal: InternalCandidate; prediction: K2TargetPrediction; ev: number }> = [];
    let validProbabilityCount = 0;
    for (const internal of geometricallyValid) {
      const rawPrediction = predictions[internal.id];
      if (!rawPrediction || !validPrediction(rawPrediction, config)
          || (rawPrediction.expectedResolutionBars !== undefined
            && rawPrediction.expectedResolutionBars !== null
            && rawPrediction.expectedResolutionBars > input.market.horizonBars)) {
        const output = targetEvaluations.find(t => t.id === internal.id);
        output?.warnings.push('MODEL_PREDICTION_MISSING_INVALID_OR_OUTSIDE_HORIZON');
        continue;
      }
      const prediction = normalizePrediction(rawPrediction);
      validProbabilityCount += 1;
      const ev = makeEV(prediction, internal);
      const output = targetEvaluations.find(t => t.id === internal.id);
      if (output) {
        output.probability = prediction;
        output.expectedNetValuePips = round2(ev);
      }
      if (ev > config.minNetEVPips) eligible.push({ internal, prediction, ev });
      else output?.reasons.push(`NET_EV_NOT_ABOVE_${config.minNetEVPips}`);
    }

    if (!eligible.length) {
      const noValidPredictions = validProbabilityCount === 0;
      return {
        ...base,
        status: noValidPredictions ? 'OBSERVE_ONLY_MODEL_NOT_APPROVED' : 'REJECTED_EXPECTANCY',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) }, tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) }, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop,
        wall,
        targets: targetEvaluations,
        model: noValidPredictions
          ? { ...modelInfo, approved: false, reasons: [...modelInfo.reasons, 'NO_VALID_TARGET_PREDICTIONS'] }
          : modelInfo,
        reasons: noValidPredictions
          ? ['NO_VALID_TARGET_PREDICTIONS; GEOMETRY_ONLY_OBSERVATION; DO_NOT_FALL_BACK_TO_BQF_PROXY']
          : ['NO_GEOMETRIC_TARGET_WITH_POSITIVE_NET_EV'],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }

    // Primary objective: maximum net EV. Expected time is a tie-breaker only.
    eligible.sort((a, b) => {
      const evDiff = b.ev - a.ev;
      if (Math.abs(evDiff) > config.tieBreakEvTolerancePips) return evDiff;
      const aBars = a.prediction.expectedResolutionBars ?? Number.POSITIVE_INFINITY;
      const bBars = b.prediction.expectedResolutionBars ?? Number.POSITIVE_INFINITY;
      return aBars - bBars;
    });
    const chosen = eligible[0];
    if (!chosen) {
      return {
        ...base,
        status: 'OBSERVE_ONLY_MODEL_NOT_APPROVED',
        executionAllowed: false,
        selectedTargetId: null,
        technicalLimits: { slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) }, tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) }, recommendedSLPips: null, recommendedTPNetPips: null, recommendedNetRR: null },
        stop, wall, targets: targetEvaluations, model: modelInfo,
        reasons: ['OPTIMIZER_RETURNED_NO_SELECTED_CANDIDATE'],
        warnings: [...stop.warnings, ...wall.warnings],
      };
    }
    const selected = targetEvaluations.find(t => t.id === chosen.internal.id);
    if (selected) selected.selected = true;
    const finalStop = { ...stop, finalPips: chosen.internal.slPips };

    const reasons = [
      'GEOMETRY_VALIDATED',
      'DYNAMIC_SL_TP_RANGES_COMPUTED',
      'TP_SELECTED_BY_MAXIMUM_CALIBRATED_NET_EV',
      `NET_EV_${round2(chosen.ev)}PIPS`,
      `NET_RR_${round2(chosen.internal.netRR)}`,
      ...chosen.internal.reasons,
    ];
    if (input.candidate.preferredTargetId && input.candidate.preferredTargetId !== chosen.internal.id) {
      reasons.push(`K1_TARGET_PREFERENCE_OVERRIDDEN_BY_NET_EV_${chosen.internal.id}`);
    }

    return {
      ...base,
      status: 'APPROVED',
      executionAllowed: true,
      selectedTargetId: chosen.internal.id,
      technicalLimits: {
        slRangePips: { min: round2(minValidSl), max: round2(maxValidSl) },
        tpRangePips: { min: round2(minValidGross), max: round2(maxValidGross) },
        recommendedSLPips: round2(chosen.internal.slPips),
        recommendedTPNetPips: round2(chosen.internal.netTarget),
        recommendedNetRR: round2(chosen.internal.netRR),
      },
      stop: finalStop,
      wall,
      targets: targetEvaluations,
      model: modelInfo,
      reasons: [...reasons, ...wall.reasons, ...stop.reasons],
      warnings: [...stop.warnings, ...wall.warnings],
    };
  }
}

// -----------------------------------------------------------------------------
// 7. Dynamic TP supervisor — recommendation only; C8 performs order changes
// -----------------------------------------------------------------------------

export interface K2SupervisorCandidate {
  id: string;
  targetPips: number;
  netEVPips: number;
  netRR: number;
  geometryValid: boolean;
  modelApproved: boolean;
}

export interface K2OpenPositionSnapshot {
  side: K2Side;
  currentTargetId: string;
  currentTargetPips: number;
  currentTargetNetEVPips: number;
  currentFavourablePips: number;
  candidates: readonly K2SupervisorCandidate[];
  wallState: K2WallState;
  nextWallDistancePips: number | null;
  now: number;
  lastTargetRevisionAt: number | null;
}

export interface K2SupervisorConfig {
  minRevisionIntervalMs: number;
  minEvImprovementPips: number;
  minTargetChangePips: number;
  minTargetRemainingPips: number;
}

export const DEFAULT_K2_SUPERVISOR_CONFIG: Readonly<K2SupervisorConfig> = Object.freeze({
  minRevisionIntervalMs: 60_000,
  minEvImprovementPips: 0.25,
  minTargetChangePips: 0.50,
  minTargetRemainingPips: 0.50,
});

export interface K2SupervisorRecommendation {
  action: 'KEEP' | 'REDUCE_TP' | 'EXTEND_TP' | 'REVIEW_EXIT' | 'NO_CHANGE';
  currentTargetId: string;
  proposedTargetId: string | null;
  proposedTargetPips: number | null;
  reason: string;
  requiresC8Approval: true;
  stopModification: 'NOT_ALLOWED';
}

export function superviseDynamicTP(
  position: K2OpenPositionSnapshot,
  configOverrides: Partial<K2SupervisorConfig> = {},
): K2SupervisorRecommendation {
  const config = { ...DEFAULT_K2_SUPERVISOR_CONFIG, ...configOverrides };
  const keep = (reason: string): K2SupervisorRecommendation => ({
    action: 'KEEP',
    currentTargetId: position.currentTargetId,
    proposedTargetId: null,
    proposedTargetPips: null,
    reason,
    requiresC8Approval: true,
    stopModification: 'NOT_ALLOWED',
  });

  if (!finite(position.now) || !finite(position.currentTargetPips) || !finite(position.currentTargetNetEVPips)) {
    return keep('POSITION_SNAPSHOT_INVALID');
  }
  if (position.lastTargetRevisionAt !== null
      && position.now - position.lastTargetRevisionAt < config.minRevisionIntervalMs) {
    return keep('REVISION_COOLDOWN_ACTIVE');
  }
  if (finite(position.currentFavourablePips) && position.currentFavourablePips >= position.currentTargetPips) {
    return keep('CURRENT_TARGET_ALREADY_REACHED_OR_CROSSED');
  }

  const valid = position.candidates.filter(c =>
    c.geometryValid && c.modelApproved && positive(c.targetPips) && finite(c.netEVPips) && finite(c.netRR)
  );
  const best = valid.reduce<K2SupervisorCandidate | null>((bestSoFar, candidate) => {
    if (!bestSoFar || candidate.netEVPips > bestSoFar.netEVPips) return candidate;
    return bestSoFar;
  }, null);

  if (!best) {
    if (position.currentTargetNetEVPips <= 0) {
      return {
        action: 'REVIEW_EXIT',
        currentTargetId: position.currentTargetId,
        proposedTargetId: null,
        proposedTargetPips: null,
        reason: 'CURRENT_TARGET_NET_EV_NON_POSITIVE; REQUEST_C8_EXIT_REVIEW',
        requiresC8Approval: true,
        stopModification: 'NOT_ALLOWED',
      };
    }
    return keep('NO_APPROVED_GEOMETRIC_ALTERNATIVE');
  }

  const improvement = best.netEVPips - position.currentTargetNetEVPips;
  const deltaTarget = best.targetPips - position.currentTargetPips;
  if (Math.abs(deltaTarget) < config.minTargetChangePips || improvement < config.minEvImprovementPips) {
    return keep('NO_MATERIAL_EV_IMPROVEMENT');
  }

  if (deltaTarget > 0) {
    const breakAccepted = position.wallState === 'BREAK_ACCEPTED' || position.wallState === 'RETEST_HELD';
    if (!breakAccepted) return keep('TP_EXTENSION_REQUIRES_ACCEPTED_BREAK_OR_RETEST');
    const maxTargetFromEntry = finite(position.currentFavourablePips)
      ? position.currentFavourablePips + (position.nextWallDistancePips ?? 0) - config.minTargetRemainingPips
      : Number.NaN;
    if (!positive(position.nextWallDistancePips) || !finite(maxTargetFromEntry)
        || best.targetPips > maxTargetFromEntry) {
      return keep('TP_EXTENSION_EXCEEDS_VERIFIED_NEXT_WALL_SPACE');
    }
    return {
      action: 'EXTEND_TP',
      currentTargetId: position.currentTargetId,
      proposedTargetId: best.id,
      proposedTargetPips: round2(best.targetPips),
      reason: `ACCEPTED_BREAK_AND_NET_EV_IMPROVEMENT_${round2(improvement)}PIPS`,
      requiresC8Approval: true,
      stopModification: 'NOT_ALLOWED',
    };
  }

  if (finite(position.currentFavourablePips)
      && best.targetPips <= position.currentFavourablePips + config.minTargetRemainingPips) {
    return {
      action: 'REVIEW_EXIT',
      currentTargetId: position.currentTargetId,
      proposedTargetId: null,
      proposedTargetPips: null,
      reason: 'NEARER_TARGET_ALREADY_REACHED_OR_TOO_CLOSE; REQUEST_C8_EXIT_REVIEW',
      requiresC8Approval: true,
      stopModification: 'NOT_ALLOWED',
    };
  }

  return {
    action: 'REDUCE_TP',
    currentTargetId: position.currentTargetId,
    proposedTargetId: best.id,
    proposedTargetPips: round2(best.targetPips),
    reason: `GEOMETRY_OR_EXPECTANCY_FAVOURS_NEARER_TARGET_${round2(improvement)}PIPS`,
    requiresC8Approval: true,
    stopModification: 'NOT_ALLOWED',
  };
}

// -----------------------------------------------------------------------------
// 8. Replay labelling — separate TP/SL/time and mark same-candle ambiguity
// -----------------------------------------------------------------------------

export interface K2ReplayCandle {
  timestamp: number;
  /** Maximum favourable excursion from entry, in pips, signed for the trade side. */
  favourableHighPips: number;
  /** Maximum adverse excursion from entry, in pips, as a positive distance. */
  adverseHighPips: number;
  /** Signed unrealised P/L from entry at candle close, before costs. */
  closePips: number;
}

export type K2ReplayOutcome = 'TP_FIRST' | 'SL_FIRST' | 'TIMEOUT' | 'AMBIGUOUS_SAME_CANDLE' | 'NO_DATA';

export interface K2ReplayLabel {
  outcome: K2ReplayOutcome;
  barsToOutcome: number | null;
  favourableExcursionPips: number | null;
  adverseExcursionPips: number | null;
  realisedNetPips: number | null;
  usableForSupervisedTraining: boolean;
  reason: string;
}

export function labelK2CandidateOutcome(args: {
  targetPips: number;
  stopPips: number;
  roundTripCostsPips: number;
  candles: readonly K2ReplayCandle[];
}): K2ReplayLabel {
  if (!positive(args.targetPips) || !positive(args.stopPips)
      || !nonNegative(args.roundTripCostsPips) || !Array.isArray(args.candles) || args.candles.length === 0) {
    return {
      outcome: 'NO_DATA', barsToOutcome: null,
      favourableExcursionPips: null, adverseExcursionPips: null,
      realisedNetPips: null, usableForSupervisedTraining: false,
      reason: 'INVALID_OR_EMPTY_REPLAY_INPUT',
    };
  }

  let mfe = 0;
  let mae = 0;
  for (let i = 0; i < args.candles.length; i += 1) {
    const candle = args.candles[i];
    if (![candle.timestamp, candle.favourableHighPips, candle.adverseHighPips, candle.closePips].every(finite)
        || candle.favourableHighPips < 0 || candle.adverseHighPips < 0) {
      return {
        outcome: 'NO_DATA', barsToOutcome: null,
        favourableExcursionPips: null, adverseExcursionPips: null,
        realisedNetPips: null, usableForSupervisedTraining: false,
        reason: `INVALID_CANDLE_${i}`,
      };
    }
    mfe = Math.max(mfe, candle.favourableHighPips);
    mae = Math.max(mae, candle.adverseHighPips);
    const tpHit = candle.favourableHighPips >= args.targetPips;
    const slHit = candle.adverseHighPips >= args.stopPips;

    if (tpHit && slHit) {
      return {
        outcome: 'AMBIGUOUS_SAME_CANDLE', barsToOutcome: i + 1,
        favourableExcursionPips: round2(mfe), adverseExcursionPips: round2(mae),
        realisedNetPips: null, usableForSupervisedTraining: false,
        reason: 'TP_AND_SL_TOUCHED_WITHIN_SAME_M5_CANDLE; NEED_TICK_OR_LOWER_TIMEFRAME_ORDERING',
      };
    }
    if (tpHit) {
      return {
        outcome: 'TP_FIRST', barsToOutcome: i + 1,
        favourableExcursionPips: round2(mfe), adverseExcursionPips: round2(mae),
        realisedNetPips: round2(args.targetPips - args.roundTripCostsPips),
        usableForSupervisedTraining: true,
        reason: 'TP_REACHED_BEFORE_SL',
      };
    }
    if (slHit) {
      return {
        outcome: 'SL_FIRST', barsToOutcome: i + 1,
        favourableExcursionPips: round2(mfe), adverseExcursionPips: round2(mae),
        realisedNetPips: round2(-args.stopPips - args.roundTripCostsPips),
        usableForSupervisedTraining: true,
        reason: 'SL_REACHED_BEFORE_TP',
      };
    }
  }

  const last = args.candles[args.candles.length - 1];
  return {
    outcome: 'TIMEOUT', barsToOutcome: args.candles.length,
    favourableExcursionPips: round2(mfe), adverseExcursionPips: round2(mae),
    realisedNetPips: round2(last.closePips - args.roundTripCostsPips),
    usableForSupervisedTraining: true,
    reason: 'HORIZON_EXPIRED_WITHOUT_TP_OR_SL',
  };
}

export interface K2TrainingCandidateRecord {
  candidateId: string;
  targetPips: number;
  stopPips: number;
  label: K2ReplayLabel;
}

export interface K2LearningSnapshot {
  schemaVersion: 'K2_ADAPTIVE_REPLAY_V1';
  snapshotId: string;
  timestamp: number;
  side: K2Side;
  phase: K2Phase;
  mechanism: K2Mechanism;
  candidateScore: number;
  features: K2ModelFeatures;
  spreadPips: number;
  commissionRoundTripPips: number;
  slippageRoundTripPips: number;
  candidates: K2TrainingCandidateRecord[];
  selectedTargetId: string | null;
  modelVersionAtDecision: string | null;
}

/**
 * Creates replay labels for all target candidates (counterfactual ladder).
 * Candles must be ordered oldest to newest and use signed favourable/adverse
 * excursion values relative to the same executable entry price.
 */
export function buildK2CounterfactualLabels(args: {
  candidates: readonly { id: string; targetPips: number; stopPips: number }[];
  roundTripCostsPips: number;
  candles: readonly K2ReplayCandle[];
}): K2TrainingCandidateRecord[] {
  return args.candidates.map(candidate => ({
    candidateId: candidate.id,
    targetPips: candidate.targetPips,
    stopPips: candidate.stopPips,
    label: labelK2CandidateOutcome({
      targetPips: candidate.targetPips,
      stopPips: candidate.stopPips,
      roundTripCostsPips: args.roundTripCostsPips,
      candles: args.candles,
    }),
  }));
}

// -----------------------------------------------------------------------------
// 9. Legacy model adapter contract (explicit semantics required)
// -----------------------------------------------------------------------------

export function createK2LearningSnapshot(args: {
  snapshotId: string;
  timestamp: number;
  input: K2AdaptiveInput;
  result: K2AdaptiveResult;
  candles: readonly K2ReplayCandle[];
}): K2LearningSnapshot | null {
  if (!args.snapshotId || !finite(args.timestamp) || !args.result.wall || !args.result.stop) return null;
  const features = modelFeatures(args.input, args.result.wall, args.result.stop);
  const geometricCandidates = args.result.targets
    .filter(target => target.geometryValid && positive(target.clippedGrossTargetPips))
    .map(target => ({
      id: target.id,
      targetPips: target.clippedGrossTargetPips,
      stopPips: target.slPips,
    }));
  if (!geometricCandidates.length) return null;
  return {
    schemaVersion: 'K2_ADAPTIVE_REPLAY_V1',
    snapshotId: args.snapshotId,
    timestamp: args.timestamp,
    side: args.input.candidate.direction,
    phase: args.input.candidate.phase,
    mechanism: args.input.candidate.mechanism,
    candidateScore: args.input.candidate.score,
    features,
    spreadPips: args.result.costs.spreadPips,
    commissionRoundTripPips: args.result.costs.commissionRoundTripPips,
    slippageRoundTripPips: args.result.costs.slippageRoundTripPips,
    candidates: buildK2CounterfactualLabels({
      candidates: geometricCandidates,
      roundTripCostsPips: args.result.costs.totalRoundTripPips,
      candles: args.candles,
    }),
    selectedTargetId: args.result.selectedTargetId,
    modelVersionAtDecision: args.result.model.version,
  };
}

export interface LegacyCalibratedTPPredictor {
  version: string;
  predictCalibratedTP(
    c6Input: unknown,
    side: 1 | -1,
    activationM5: number,
    targets: Record<'TP1' | 'TP2' | 'TP3', number>,
    slPips: number,
  ): Record<'TP1' | 'TP2' | 'TP3', number> | null;
}

/**
 * Adapter for the existing binary predictCalibratedTP interface.
 * Must only be enabled after inspecting the trainer and confirming that its
 * probability means P(TP reached before SL within the same horizon). All
 * non-TP outcomes are conservatively treated as SL (no timeout credit).
 * This is deliberately not wired automatically to the existing model.
 */
export function adaptLegacyBinaryTPPredictor(args: {
  predictor: LegacyCalibratedTPPredictor;
  c6Input: unknown;
  side: K2Side;
  activationM5: number;
  targetDistances: Record<'TP1' | 'TP2' | 'TP3', number>;
  slPips: number;
  semanticsConfirmedByTrainerAudit: boolean;
  calibration: K2ModelCalibration;
}): K2ProbabilityModel | null {
  if (!args.semanticsConfirmedByTrainerAudit) return null;

  return {
    version: args.predictor.version,
    mode: 'CALIBRATED_BINARY_CONSERVATIVE',
    calibration: args.calibration,
    predictOutcomes: (_features, targets) => {
      const targetDistances = { ...args.targetDistances };
      for (const target of targets) {
        if (target.id === 'TP1' || target.id === 'TP2' || target.id === 'TP3') {
          targetDistances[target.id] = target.grossTargetPips;
        }
      }
      const legacyPredictions = args.predictor.predictCalibratedTP(
        args.c6Input,
        args.side === 'BUY' ? 1 : -1,
        args.activationM5,
        targetDistances,
        args.slPips,
      );
      if (!legacyPredictions) return null;
      const result: Record<string, K2TargetPrediction> = {};
      for (const target of targets) {
        if (target.id !== 'TP1' && target.id !== 'TP2' && target.id !== 'TP3') continue;
        const probability = legacyPredictions[target.id];
        if (!finite(probability) || probability < 0 || probability > 1) continue;
        result[target.id] = {
          pTpFirst: probability,
          pSlFirst: 1 - probability,
          pTimeout: 0,
          expectedTimeoutNetPips: 0,
          expectedResolutionBars: null,
        };
      }
      return result;
    },
  };
}

export default K2AdaptiveEngine;
