/**
 * Capa6Model.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — MODELO MATEMÁTICO TP + CONFIGURACIÓN SOBERANA
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * RESPONSABILIDAD:
 *   Contiene toda la lógica matemática del modelo de probabilidad TP calibrado:
 *   configuración, feature engineering, entrenamiento logístico, calibración
 *   isotónica, serialización y activación M5.
 *
 *   Este archivo reemplaza definitivamente la dependencia de ScalpingEngine.ts
 *   para todos los módulos de Scalping/ y consumidores externos.
 *
 * IMPORTA DE:
 *   ./Capa6Contracts — contratos de entrada/salida soberanos de Capa 6
 *
 * NO IMPORTA DE:
 *   ScalpingEngine.ts (archivo zombie eliminado)
 * ═══════════════════════════════════════════════════════════════════════════════
 */

// ─── Tipos base re-exportados desde contratos soberanos ──────────────────────
export type {
  Side,
  TargetId,
  Capa6InputPayload,
  Capa6TechnicalDecision,
  Capa6Result,
  StandardizedC1Payload,
  StructureGeometricState,
  KineticMomentumState,
  CycleDiscountState,
  MacroDirectionalState,
  Capa5Output,
  StructureOrchestratorOutput,
  ExecutionOrchestratorOutput,
  TrendState,
  LiquidityOrchestratorOutput,
  RiskState,
} from './Capa6Contracts';

import type {
  Side,
  TargetId,
  Capa6InputPayload,
} from './Capa6Contracts';

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 1 — CONFIGURACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

export interface Capa6ActivationWeights {
  readonly trigger: number;
  readonly entry: number;
  readonly timing: number;
  readonly alignedFlow: number;
  readonly impulseMass: number;
  readonly signalToNoise: number;
}

export interface Capa6Configuration {
  readonly activationWeights: Capa6ActivationWeights;
  readonly minRR: number;
  readonly wallBufferPips: number;
  readonly breakoutThreshold: number;
  readonly minActivationThreshold: number;
  readonly I_ref: number;
  readonly Q10: number;
  readonly Q90: number;
  readonly maxBreakableWallHardness: number;
  readonly counterTrendMaximumTarget: 'TP1';
  readonly unmappedAthPolicy: 'PATH_PROJECTION_ONLY';
  readonly probabilityHorizonM5Bars: number;
  readonly minimumCalibrationSamples: number;
  readonly minimumTrainingSamplesPerTarget: number;
  readonly minimumValidationSamplesPerTarget: number;
}

export const CAPA6_CONFIG: Capa6Configuration = Object.freeze({
  activationWeights: Object.freeze({
    trigger: 0.25,
    entry: 0.20,
    timing: 0.15,
    alignedFlow: 0.15,
    impulseMass: 0.15,
    signalToNoise: 0.10
  }),
  minRR: 1.25,
  wallBufferPips: 1.0,
  breakoutThreshold: 0.65,
  minActivationThreshold: 0.70,
  I_ref: 1.50,
  Q10: 0.50,
  Q90: 3.00,
  maxBreakableWallHardness: 0.35,
  counterTrendMaximumTarget: 'TP1',
  unmappedAthPolicy: 'PATH_PROJECTION_ONLY',
  probabilityHorizonM5Bars: 12,
  minimumCalibrationSamples: 60,
  minimumTrainingSamplesPerTarget: 100,
  minimumValidationSamplesPerTarget: 50
});

export function validateCapa6Configuration(config: Capa6Configuration): void {
  const weights = Object.values(config.activationWeights);
  if (weights.length !== 6 || weights.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error('CAPA6_CONFIG_INVALID_ACTIVATION_WEIGHTS');
  }
  if (Math.abs(weights.reduce((sum, value) => sum + value, 0) - 1) > 1e-12) {
    throw new Error('CAPA6_CONFIG_ACTIVATION_WEIGHTS_MUST_SUM_TO_ONE');
  }
  const positive = [
    config.minRR,
    config.I_ref,
    config.Q90 - config.Q10,
    config.probabilityHorizonM5Bars,
    config.minimumCalibrationSamples,
    config.minimumTrainingSamplesPerTarget,
    config.minimumValidationSamplesPerTarget
  ];
  if (positive.some(value => !Number.isFinite(value) || value <= 0)) {
    throw new Error('CAPA6_CONFIG_INVALID_POSITIVE_PARAMETER');
  }
  if (!Number.isFinite(config.wallBufferPips) || config.wallBufferPips < 0) {
    throw new Error('CAPA6_CONFIG_INVALID_WALL_BUFFER');
  }
  for (const value of [config.breakoutThreshold, config.minActivationThreshold, config.maxBreakableWallHardness]) {
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error('CAPA6_CONFIG_INVALID_UNIT_INTERVAL_PARAMETER');
    }
  }
  if (config.unmappedAthPolicy !== 'PATH_PROJECTION_ONLY') {
    throw new Error('CAPA6_CONFIG_INVALID_ATH_POLICY');
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 2 — CONSTANTES Y CONTRATOS DEL MODELO TP
// ═══════════════════════════════════════════════════════════════════════════════

export const TP_FEATURE_SCHEMA_VERSION = 'nexus-eurusd-c6-tp-features-v2';
export const TP_MODEL_VERSION = 'nexus-eurusd-scalping-tp-logistic-v2';
export const TP_CALIBRATION_VERSION = 'isotonic-pava-v1';

export interface TPFeatureVector {
  readonly keys: readonly string[];
  readonly values: readonly number[];
}

export interface IsotonicCalibrator {
  readonly upperBounds: readonly number[];
  readonly values: readonly number[];
}

export interface LogisticHeadArtifact {
  readonly weights: readonly number[];
  readonly intercept: number;
  readonly means: readonly number[];
  readonly scales: readonly number[];
  readonly calibrator: IsotonicCalibrator;
  readonly trainingSamples: number;
  readonly calibrationSamples: number;
  readonly validationSamples: number;
  readonly validationBrier: number;
}

export interface TPModelArtifact {
  readonly status: 'CALIBRATED';
  readonly schemaVersion: typeof TP_FEATURE_SCHEMA_VERSION;
  readonly modelVersion: typeof TP_MODEL_VERSION;
  readonly calibrationVersion: typeof TP_CALIBRATION_VERSION;
  readonly trainedThroughTimestamp: number;
  readonly featureKeys: readonly string[];
  readonly heads: Readonly<Record<TargetId, LogisticHeadArtifact>>;
}

export interface TPProbabilitySet {
  readonly TP1: number;
  readonly TP2: number;
  readonly TP3: number;
  readonly modelVersion: string;
  readonly calibrationVersion: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 3 — HELPERS MATEMÁTICOS PRIVADOS
// ═══════════════════════════════════════════════════════════════════════════════

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function sigmoid(value: number): number {
  if (value >= 0) {
    const z = Math.exp(-value);
    return 1 / (1 + z);
  }
  const z = Math.exp(value);
  return z / (1 + z);
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 4 — FEATURES (M1–M4/C1 → vector determinista)
// ═══════════════════════════════════════════════════════════════════════════════

function c1Buckets(payload: object, bucketCount = 32): Map<string, number> {
  const sums = new Array<number>(bucketCount).fill(0);
  const counts = new Array<number>(bucketCount).fill(0);
  const visited = new WeakSet<object>();

  const visit = (value: unknown, path: string, depth: number): void => {
    if (value === null || value === undefined || depth > 8) return;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return;
      const bucket = hashString(path) % bucketCount;
      sums[bucket] += Math.tanh(value);
      counts[bucket] += 1;
      return;
    }
    if (typeof value === 'boolean') {
      const bucket = hashString(path) % bucketCount;
      sums[bucket] += value ? 1 : -1;
      counts[bucket] += 1;
      return;
    }
    if (typeof value === 'string') {
      const bucket = hashString(path) % bucketCount;
      const encoded = (hashString(value) % 2001) / 1000 - 1;
      sums[bucket] += encoded;
      counts[bucket] += 1;
      return;
    }
    if (typeof value !== 'object') return;
    if (visited.has(value)) throw new Error('C1_PAYLOAD_CYCLIC_REFERENCE');
    visited.add(value);
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`, depth + 1));
    } else {
      const record = value as Record<string, unknown>;
      Object.keys(record).sort().forEach(key => visit(record[key], `${path}.${key}`, depth + 1));
    }
    visited.delete(value);
  };

  visit(payload, 'c1', 0);
  const result = new Map<string, number>();
  for (let index = 0; index < bucketCount; index += 1) {
    const suffix = String(index).padStart(2, '0');
    result.set(`c1_bucket_${suffix}_sum`, sums[index]);
    result.set(`c1_bucket_${suffix}_count`, counts[index]);
  }
  return result;
}

export function buildTPFeatureVector(
  input: Capa6InputPayload,
  side: Side,
  target: TargetId,
  activationM5: number,
  targetPips: number,
  stopPips: number,
  config: Capa6Configuration
): TPFeatureVector {
  if (!finite(activationM5) || !finite(targetPips) || !finite(stopPips) || targetPips <= 0 || stopPips <= 0) {
    throw new Error('TP_FEATURES_INVALID_DECISION_GEOMETRY');
  }
  if (input.c1_payload === null || typeof input.c1_payload !== 'object') {
    throw new Error('TP_FEATURES_C1_PAYLOAD_INVALID');
  }

  const values = new Map<string, number>();
  const add = (key: string, value: number): void => {
    if (!Number.isFinite(value)) throw new Error(`TP_FEATURE_NON_FINITE:${key}`);
    values.set(key, value);
  };
  const addOptional = (key: string, value: number | null): void => {
    if (value === null) { add(key, 0); add(`${key}__present`, 0); return; }
    if (!finite(value)) throw new Error(`TP_FEATURE_NON_FINITE:${key}`);
    add(key, value); add(`${key}__present`, 1);
  };
  const addBoolean = (key: string, value: boolean): void => add(key, value ? 1 : 0);
  const addNullableBoolean = (key: string, value: boolean | null): void => {
    if (value === null) { add(key, 0); add(`${key}__present`, 0); }
    else { add(key, value ? 1 : 0); add(`${key}__present`, 1); }
  };
  const oneHot = (prefix: string, value: string, options: readonly string[]): void => {
    options.forEach(option => add(`${prefix}_${option}`, value === option ? 1 : 0));
  };

  const m1 = input.structure_state;
  const m2 = input.execution_state;
  const m3 = input.trend_state;
  const m4 = input.direction_state;
  const selectedPath = side === 1 ? m1.bullish_path : m1.bearish_path;
  const wallDistance = side === 1 ? m1.nearest_resistance_pips : m1.nearest_support_pips;
  const flowAligned = Math.max(0, side * m2.orderflow_pressure_score);

  add('side', side);
  add('activation_m5', activationM5);
  add('target_index', target === 'TP1' ? 1 / 3 : target === 'TP2' ? 2 / 3 : 1);
  add('target_pips_scaled', targetPips / 20);
  add('stop_pips_scaled', stopPips / 20);
  add('reward_risk_ratio', targetPips / stopPips);
  add('flow_aligned', flowAligned);
  add('flow_opposed', Math.max(0, -side * m2.orderflow_pressure_score));
  add('impulse_mass_normalized', clamp(m2.impulse_mass_atr / config.I_ref));
  add('snr_normalized', clamp((m2.signal_to_noise_ratio - config.Q10) / (config.Q90 - config.Q10)));
  add('speed_acceleration_scaled', Math.tanh(m2.speed_acceleration_ratio));
  add('trigger_quality', m2.candle_trigger_quality);
  add('entry_quality', m2.entry_quality_score);
  add('execution_timing', m2.execution_timing_score);
  add('fakeout_probability', m2.fakeout_probability);
  add('liquidity_trap_risk', m2.liquidity_trap_risk);
  add('manipulation_risk', m2.manipulation_risk);
  add('absorption_detected', m2.absorption_detected);
  addBoolean('solid_breakout_candle', m2.is_solid_breakout_candle);
  addBoolean('can_break_minor_walls', m2.can_break_minor_walls);
  oneHot('impact_type', m2.impact_type, ['PORRA_INSTITUCIONAL', 'MARTILLO_RETAIL', 'INERCIA_NEUTRA']);
  oneHot('kinetic_phase', m2.kinetic_phase, ['SQUEEZE', 'EXPANSION_ACTIVA', 'DESACELERACION']);
  oneHot('cargo_freshness', m2.cargo_freshness, ['CALIDAD_SUPREMA', 'COMIDA_BUENA_NORMAL', 'CARGA_PICHE_DANADA']);

  add('wall_distance_scaled', wallDistance / 20);
  add('macro_wall_hardness', m1.macro_wall_hardness);
  addOptional('tactical_breakout_probability', m1.tactical_breakout_probability);
  addOptional('tactical_reversal_risk', m1.tactical_reversal_risk);
  add('confluence_density', m1.confluence_density_score);
  addOptional('institutional_absorption_risk', m1.institutional_absorption_risk);
  addOptional('institutional_pressure_scaled', m1.institutional_pressure === null ? null : Math.tanh(m1.institutional_pressure));
  addOptional('macro_liquidity_bias_hash', m1.macro_liquidity_bias === null ? null : ((hashString(m1.macro_liquidity_bias) % 2001) / 1000 - 1));
  add('sweep_probability', m1.sweep_probability);
  addBoolean('unmapped_ath', m1.is_unmapped_ath);
  add('delta_gap_next_wall_scaled', selectedPath.delta_gap_next_wall_pips / 20);
  oneHot('barrier', selectedPath.immediate_barrier_type === null ? 'NONE' : selectedPath.immediate_barrier_type, ['NONE', 'FVG', 'PIVOTE']);

  add('cycle_turning_score', m3.cycle_turning_score);
  add('tradeability_score', m3.tradeability_score);
  add('mean_reversion_pressure', m3.mean_reversion_pressure_score);
  add('phase_strength', m3.phase_strength);
  add('cycle_confidence', m3.cycle_confidence);
  add('trade_life_expectancy', m3.trade_life_expectancy);
  oneHot('trigger_cycle_compatibility', m3.trigger_cycle_compatibility, ['FRESH_EXPANSION_CANDLE', 'MADURE_TREND_CANDLE', 'CLIMAX_EXHAUSTION_CANDLE']);
  add('market_toxicity', m3.market_toxicity_level);
  addBoolean('tail_risk_expansion', m3.tail_risk_expansion);
  add('macro_volatility_expansion_risk', m3.macro_volatility_expansion_risk);
  addOptional('fibonacci_range_pct', m3.fibonacci_range_pct);
  add('vwap_deviation_atr_scaled', Math.tanh(m3.vwap_deviation_atr));
  addBoolean('safe_for_expansion', m3.is_safe_for_expansion);
  addBoolean('climax_reversal_risk', m3.is_climax_reversal_risk);
  addBoolean('fragile_trend', m3.fragile_trend_detected);
  addBoolean('volatility_squeeze_active', m3.volatility_squeeze_active);
  addBoolean('chaos_detected', m3.chaos_detected);
  oneHot('trend_exhaustion', m3.trend_exhaustion_risk, ['FRESCO', 'MADURO', 'AGOTAMIENTO_EXTREMO']);
  oneHot('cycle_phase', m3.cycle_phase, ['ACCUMULATION', 'MARKUP', 'DISTRIBUTION', 'MARKDOWN', 'TRANSITION']);
  oneHot('price_location', m3.price_location_zone === null ? 'NONE' : m3.price_location_zone, ['NONE', 'PREMIUM_EXTREMO', 'PREMIUM', 'EQUILIBRIO', 'DISCOUNT', 'DISCOUNT_EXTREMO']);
  oneHot('macro_volatility', m3.macro_volatility_state, ['COMPRESION', 'NORMAL', 'EXPANSION', 'EXTREMA']);

  add('net_directional_vector_aligned', side * m4.net_directional_vector);
  add('consensus_strength', m4.consensus_strength_score);
  add('operational_conviction', m4.operational_conviction);
  add('tactical_momentum_strength', m4.tactical_momentum_strength);
  add('macro_trend_strength', m4.macro_trend_strength);
  addBoolean('counter_trend_scalp', m4.is_counter_trend_scalp);
  addBoolean('m5_m15_concurrence', m4.m5_m15_concurrence);
  addBoolean('m5_h1_concurrence', m4.m5_h1_concurrence);
  addNullableBoolean('flow_direction_alignment', m4.flow_direction_alignment);
  oneHot('dominant_direction', m4.dominant_direction, ['BULLISH', 'BEARISH', 'NEUTRAL']);
  oneHot('htf_alignment', m4.htf_alignment, ['ALIGNED', 'DIVERGENT', 'NEUTRAL']);

  for (const [key, value] of c1Buckets(input.c1_payload)) add(key, value);

  const keys = Array.from(values.keys()).sort();
  return Object.freeze({
    keys: Object.freeze(keys),
    values: Object.freeze(keys.map(key => values.get(key) as number))
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 5 — CALIBRADOR ISOTÓNICO + PREDICCIÓN DEL MODELO
// ═══════════════════════════════════════════════════════════════════════════════

function calibrate(raw: number, calibrator: IsotonicCalibrator): number | null {
  if (!finite(raw) || raw < 0 || raw > 1) return null;
  if (calibrator.upperBounds.length === 0 || calibrator.upperBounds.length !== calibrator.values.length) return null;
  for (let index = 0; index < calibrator.upperBounds.length; index += 1) {
    const upper = calibrator.upperBounds[index];
    const value = calibrator.values[index];
    if (!finite(upper) || !finite(value) || upper < 0 || upper > 1 || value < 0 || value > 1) return null;
    if (raw <= upper) return value;
  }
  const last = calibrator.values[calibrator.values.length - 1];
  return finite(last) ? clamp(last) : null;
}

function standardized(values: readonly number[], head: LogisticHeadArtifact): number[] | null {
  if (values.length !== head.weights.length || values.length !== head.means.length || values.length !== head.scales.length) return null;
  const result: number[] = [];
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    const mean = head.means[index];
    const scale = head.scales[index];
    if (!finite(value) || !finite(mean) || !finite(scale) || scale <= 0) return null;
    result.push(clamp((value - mean) / scale, -8, 8));
  }
  return result;
}

export function validateTPModelArtifact(artifact: TPModelArtifact | null): artifact is TPModelArtifact {
  if (artifact === null || typeof artifact !== 'object' || artifact.status !== 'CALIBRATED') return false;
  if (artifact.schemaVersion !== TP_FEATURE_SCHEMA_VERSION || artifact.modelVersion !== TP_MODEL_VERSION || artifact.calibrationVersion !== TP_CALIBRATION_VERSION) return false;
  if (!finite(artifact.trainedThroughTimestamp) || !Array.isArray(artifact.featureKeys) || artifact.featureKeys.length === 0) return false;
  if (artifact.featureKeys.some(key => typeof key !== 'string') || new Set(artifact.featureKeys).size !== artifact.featureKeys.length) return false;
  if (artifact.heads === null || typeof artifact.heads !== 'object') return false;
  const targets: readonly TargetId[] = ['TP1', 'TP2', 'TP3'];
  for (const target of targets) {
    const head = artifact.heads[target];
    if (!head || !finite(head.intercept) || !Array.isArray(head.weights) || !Array.isArray(head.means) || !Array.isArray(head.scales)) return false;
    if (head.weights.length !== artifact.featureKeys.length || head.means.length !== artifact.featureKeys.length || head.scales.length !== artifact.featureKeys.length) return false;
    if (head.weights.some(value => !finite(value)) || head.means.some(value => !finite(value)) || head.scales.some(value => !finite(value) || value <= 0)) return false;
    if (head.calibrator === null || typeof head.calibrator !== 'object' || !Array.isArray(head.calibrator.upperBounds) || !Array.isArray(head.calibrator.values)) return false;
    if (head.calibrator.upperBounds.length < 2 || head.calibrator.upperBounds.length !== head.calibrator.values.length) return false;
    for (let index = 0; index < head.calibrator.upperBounds.length; index += 1) {
      if (!finite(head.calibrator.upperBounds[index]) || !finite(head.calibrator.values[index])) return false;
      if (head.calibrator.upperBounds[index] < 0 || head.calibrator.upperBounds[index] > 1 || head.calibrator.values[index] < 0 || head.calibrator.values[index] > 1) return false;
      if (index > 0 && (head.calibrator.upperBounds[index] < head.calibrator.upperBounds[index - 1] || head.calibrator.values[index] < head.calibrator.values[index - 1])) return false;
    }
    if (!Number.isInteger(head.trainingSamples) || head.trainingSamples < 1 || !Number.isInteger(head.calibrationSamples) || head.calibrationSamples < 1 || !Number.isInteger(head.validationSamples) || head.validationSamples < 1) return false;
    if (!finite(head.validationBrier) || head.validationBrier < 0 || head.validationBrier > 1) return false;
  }
  return true;
}

export function parseTPModelArtifact(value: unknown): TPModelArtifact | null {
  if (value === null || typeof value !== 'object') return null;
  const candidate = value as TPModelArtifact;
  return validateTPModelArtifact(candidate) ? candidate : null;
}

function predictHead(vector: TPFeatureVector, head: LogisticHeadArtifact): number | null {
  const normalized = standardized(vector.values, head);
  if (normalized === null) return null;
  let linear = head.intercept;
  for (let index = 0; index < normalized.length; index += 1) linear += normalized[index] * head.weights[index];
  if (!finite(linear)) return null;
  return calibrate(sigmoid(linear), head.calibrator);
}

function decreasingPava(values: readonly number[]): number[] {
  const blocks: Array<{sum: number; count: number}> = values.map(value => ({sum: clamp(value), count: 1}));
  let index = 0;
  while (index < blocks.length - 1) {
    const left = blocks[index];
    const right = blocks[index + 1];
    if (left.sum / left.count >= right.sum / right.count) {
      index += 1;
    } else {
      blocks.splice(index, 2, {sum: left.sum + right.sum, count: left.count + right.count});
      if (index > 0) index -= 1;
    }
  }
  const result: number[] = [];
  for (const block of blocks) {
    const mean = block.sum / block.count;
    for (let count = 0; count < block.count; count += 1) result.push(mean);
  }
  return result;
}

export class CalibratedTPProbabilityModel {
  constructor(private readonly artifact: TPModelArtifact | null, private readonly config: Capa6Configuration) {}

  get version(): string | null {
    return validateTPModelArtifact(this.artifact) ? this.artifact.modelVersion : null;
  }

  get calibrationVersion(): string | null {
    return validateTPModelArtifact(this.artifact) ? this.artifact.calibrationVersion : null;
  }

  predictCalibratedTP(
    input: Capa6InputPayload,
    side: Side,
    activationM5: number,
    targets: Readonly<Record<TargetId, number>>,
    stopPips: number
  ): TPProbabilitySet | null {
    if (!validateTPModelArtifact(this.artifact)) return null;
    const artifact = this.artifact;
    const targetIds: readonly TargetId[] = ['TP1', 'TP2', 'TP3'];
    const predictions: number[] = [];

    try {
      for (const target of targetIds) {
        const vector = buildTPFeatureVector(input, side, target, activationM5, targets[target], stopPips, this.config);
        if (vector.keys.length !== artifact.featureKeys.length || vector.keys.some((key, index) => key !== artifact.featureKeys[index])) return null;
        const prediction = predictHead(vector, artifact.heads[target]);
        if (prediction === null) return null;
        predictions.push(prediction);
      }
    } catch {
      return null;
    }

    const monotonic = decreasingPava(predictions);
    if (monotonic.length !== 3 || monotonic.some(value => !finite(value) || value < 0 || value > 1)) return null;
    if (!(monotonic[0] >= monotonic[1] && monotonic[1] >= monotonic[2])) return null;

    return Object.freeze({
      TP1: monotonic[0],
      TP2: monotonic[1],
      TP3: monotonic[2],
      modelVersion: artifact.modelVersion,
      calibrationVersion: artifact.calibrationVersion
    });
  }
}

export function fitIsotonicCalibrator(rawPredictions: readonly number[], labels: readonly number[]): IsotonicCalibrator {
  if (rawPredictions.length !== labels.length || rawPredictions.length < 2) throw new Error('ISOTONIC_INVALID_SAMPLE_SET');
  const pairs = rawPredictions.map((prediction, index) => {
    const label = labels[index];
    if (!finite(prediction) || prediction < 0 || prediction > 1 || (label !== 0 && label !== 1)) throw new Error('ISOTONIC_INVALID_SAMPLE');
    return {prediction, label};
  }).sort((a, b) => a.prediction - b.prediction);

  const grouped: Array<{prediction: number; sum: number; count: number}> = [];
  for (const pair of pairs) {
    const last = grouped[grouped.length - 1];
    if (last && Math.abs(last.prediction - pair.prediction) < 1e-9) {
      last.sum += pair.label;
      last.count += 1;
    } else {
      grouped.push({prediction: pair.prediction, sum: pair.label, count: 1});
    }
  }

  const blocks: Array<{sum: number; count: number; upper: number}> = [];
  for (const group of grouped) {
    blocks.push({sum: group.sum, count: group.count, upper: group.prediction});
    let cursor = blocks.length - 1;
    while (cursor > 0) {
      const previous = blocks[cursor - 1];
      const current = blocks[cursor];
      if (previous.sum / previous.count <= current.sum / current.count) break;
      blocks.splice(cursor - 1, 2, {
        sum: previous.sum + current.sum,
        count: previous.count + current.count,
        upper: current.upper
      });
      cursor -= 1;
    }
  }

  return Object.freeze({
    upperBounds: Object.freeze(blocks.map(block => block.upper)),
    values: Object.freeze(blocks.map(block => clamp(block.sum / block.count)))
  });
}

export function rawLogisticProbability(
  vector: TPFeatureVector,
  head: Pick<LogisticHeadArtifact, 'weights' | 'intercept' | 'means' | 'scales'>
): number {
  const normalized = standardized(vector.values, head as LogisticHeadArtifact);
  if (normalized === null) throw new Error('LOGISTIC_FEATURE_SHAPE_MISMATCH');
  let linear = head.intercept;
  for (let index = 0; index < normalized.length; index += 1) linear += normalized[index] * head.weights[index];
  if (!finite(linear)) throw new Error('LOGISTIC_NON_FINITE_OUTPUT');
  return sigmoid(linear);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 6 — TRIPLE BARRERA Y ENTRENAMIENTO
// ═══════════════════════════════════════════════════════════════════════════════

export interface M5TrainingCandle {
  readonly timestamp: number;
  readonly high: number;
  readonly low: number;
}

export interface TripleBarrierLabels {
  readonly TP1: boolean | null;
  readonly TP2: boolean | null;
  readonly TP3: boolean | null;
}

export interface TPTrainingRow {
  readonly timestamp: number;
  readonly input: Capa6InputPayload;
  readonly side: Side;
  readonly activationM5: number;
  readonly targetPips: Readonly<Record<TargetId, number>>;
  readonly stopPips: number;
  readonly labels: TripleBarrierLabels;
}

export interface TripleBarrierRequest {
  readonly candles: readonly M5TrainingCandle[];
  readonly side: Side;
  readonly entryPrice: number;
  readonly pipSize: number;
  readonly targetPips: Readonly<Record<TargetId, number>>;
  readonly stopPips: number;
  readonly maximumBars: number;
}

export type TPTrainingResult =
  | { readonly status: 'CALIBRATED'; readonly artifact: TPModelArtifact }
  | { readonly status: 'INSUFFICIENT_OR_INVALID_DATA'; readonly reason: string };

interface PreparedRow {
  readonly timestamp: number;
  readonly vector: readonly number[];
  readonly keys: readonly string[];
  readonly label: 0 | 1;
}

interface Standardization {
  readonly means: number[];
  readonly scales: number[];
}

interface LogisticFit {
  readonly weights: number[];
  readonly intercept: number;
  readonly standardization: Standardization;
}

export interface TPReplayRecord {
  readonly timestamp: number;
  readonly input: Capa6InputPayload;
  readonly side: Side;
  readonly activationM5: number;
  readonly entryPrice: number;
  readonly pipSize: number;
  readonly targetPips: Readonly<Record<TargetId, number>>;
  readonly stopPips: number;
  readonly candles: readonly M5TrainingCandle[];
}

export function labelTripleBarrier(request: TripleBarrierRequest): TripleBarrierLabels {
  const {candles, side, entryPrice, pipSize, targetPips, stopPips, maximumBars} = request;
  if (!finite(entryPrice) || entryPrice <= 0 || !finite(pipSize) || pipSize <= 0 || !finite(stopPips) || stopPips <= 0) {
    throw new Error('TRIPLE_BARRIER_INVALID_PRICE_OR_DISTANCE');
  }
  if (!Number.isInteger(maximumBars) || maximumBars <= 0 || candles.length === 0) {
    throw new Error('TRIPLE_BARRIER_INVALID_HORIZON');
  }
  for (let index = 0; index < candles.length; index += 1) {
    const candle = candles[index];
    if (!finite(candle.timestamp) || !finite(candle.high) || !finite(candle.low) || candle.high < candle.low) {
      throw new Error('TRIPLE_BARRIER_INVALID_CANDLE');
    }
    if (index > 0 && candle.timestamp <= candles[index - 1].timestamp) {
      throw new Error('TRIPLE_BARRIER_CANDLES_NOT_STRICTLY_CHRONOLOGICAL');
    }
  }

  const targetIds: readonly TargetId[] = ['TP1', 'TP2', 'TP3'];
  const labels: Partial<Record<TargetId, boolean | null>> = {};
  for (const target of targetIds) {
    const distance = targetPips[target];
    if (!finite(distance) || distance <= 0) throw new Error(`TRIPLE_BARRIER_INVALID_${target}`);
    const targetPrice = entryPrice + side * distance * pipSize;
    const stopPrice = entryPrice - side * stopPips * pipSize;
    let resolved: boolean | null = null;

    for (const candle of candles.slice(0, maximumBars)) {
      const targetTouched = side === 1 ? candle.high >= targetPrice : candle.low <= targetPrice;
      const stopTouched = side === 1 ? candle.low <= stopPrice : candle.high >= stopPrice;
      if (targetTouched && stopTouched) { resolved = false; break; }
      if (stopTouched) { resolved = false; break; }
      if (targetTouched) { resolved = true; break; }
    }
    labels[target] = resolved;
  }

  return Object.freeze({
    TP1: labels.TP1 as boolean | null,
    TP2: labels.TP2 as boolean | null,
    TP3: labels.TP3 as boolean | null
  });
}

function meanAndScale(rows: readonly PreparedRow[], featureCount: number): Standardization {
  const means = new Array<number>(featureCount).fill(0);
  const scales = new Array<number>(featureCount).fill(1);
  for (const row of rows) {
    for (let index = 0; index < featureCount; index += 1) means[index] += row.vector[index];
  }
  for (let index = 0; index < featureCount; index += 1) means[index] /= rows.length;
  for (const row of rows) {
    for (let index = 0; index < featureCount; index += 1) {
      const difference = row.vector[index] - means[index];
      scales[index] += difference * difference;
    }
  }
  for (let index = 0; index < featureCount; index += 1) {
    const variance = scales[index] / rows.length - 1 / rows.length;
    const standardDeviation = Math.sqrt(Math.max(0, variance));
    scales[index] = standardDeviation > 1e-8 ? standardDeviation : 1;
  }
  return {means, scales};
}

function standardize(vector: readonly number[], stats: Standardization): number[] {
  return vector.map((value, index) => clamp((value - stats.means[index]) / stats.scales[index], -8, 8));
}

function fitLogisticRegression(rows: readonly PreparedRow[]): LogisticFit {
  if (rows.length === 0) throw new Error('LOGISTIC_EMPTY_TRAINING_SET');
  const featureCount = rows[0].vector.length;
  const stats = meanAndScale(rows, featureCount);
  const standardizedRows = rows.map(row => standardize(row.vector, stats));
  const weights = new Array<number>(featureCount).fill(0);
  let intercept = 0;
  const iterations = 1200;
  const learningRate = 0.035;
  const l2 = 0.001;

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const gradient = new Array<number>(featureCount).fill(0);
    let interceptGradient = 0;
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const vector = standardizedRows[rowIndex];
      let linear = intercept;
      for (let feature = 0; feature < featureCount; feature += 1) linear += weights[feature] * vector[feature];
      const error = sigmoid(linear) - rows[rowIndex].label;
      interceptGradient += error;
      for (let feature = 0; feature < featureCount; feature += 1) gradient[feature] += error * vector[feature];
    }
    const divisor = rows.length;
    intercept -= learningRate * interceptGradient / divisor;
    for (let feature = 0; feature < featureCount; feature += 1) {
      const regularizedGradient = gradient[feature] / divisor + l2 * weights[feature];
      weights[feature] -= learningRate * regularizedGradient;
    }
  }

  if (weights.some(value => !finite(value)) || !finite(intercept)) throw new Error('LOGISTIC_TRAINING_NON_FINITE_PARAMETER');
  return {weights, intercept, standardization: stats};
}

function rawPrediction(row: PreparedRow, fit: LogisticFit): number {
  const vector = standardize(row.vector, fit.standardization);
  let linear = fit.intercept;
  for (let index = 0; index < vector.length; index += 1) linear += vector[index] * fit.weights[index];
  return sigmoid(linear);
}

function brierScore(rows: readonly PreparedRow[], fit: LogisticFit, calibrator: IsotonicCalibrator): number {
  let sum = 0;
  for (const row of rows) {
    const raw = rawPrediction(row, fit);
    let calibrated = calibrator.values[calibrator.values.length - 1];
    for (let index = 0; index < calibrator.upperBounds.length; index += 1) {
      if (raw <= calibrator.upperBounds[index]) { calibrated = calibrator.values[index]; break; }
    }
    const difference = calibrated - row.label;
    sum += difference * difference;
  }
  return sum / rows.length;
}

function countClass(rows: readonly PreparedRow[], label: 0 | 1): number {
  return rows.filter(row => row.label === label).length;
}

export function trainCalibratedTPModel(
  dataset: readonly TPTrainingRow[],
  config: Capa6Configuration
): TPTrainingResult {
  try {
    if (dataset.length < 400) {
      return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'MINIMUM_400_CHRONOLOGICAL_SNAPSHOTS_REQUIRED'};
    }

    const ordered = [...dataset].sort((a, b) => a.timestamp - b.timestamp);
    for (let index = 0; index < ordered.length; index += 1) {
      const row = ordered[index];
      if (!finite(row.timestamp) || !finite(row.activationM5) || row.activationM5 < 0 || row.activationM5 > 1 || !finite(row.stopPips) || row.stopPips <= 0) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'INVALID_TRAINING_ROW'};
      }
      if (index > 0 && row.timestamp === ordered[index - 1].timestamp) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'DUPLICATE_SNAPSHOT_TIMESTAMP'};
      }
      const p1 = row.labels.TP1;
      const p2 = row.labels.TP2;
      const p3 = row.labels.TP3;
      if ((p1 !== null && p2 !== null && p2 && !p1) || (p2 !== null && p3 !== null && p3 && !p2)) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'TRIPLE_BARRIER_LABELS_VIOLATE_TP_MONOTONICITY'};
      }
    }

    const trainEnd = Math.floor(ordered.length * 0.70);
    const calibrationEnd = Math.floor(ordered.length * 0.85);
    const isMs = ordered[0]?.timestamp > 1e11;
    const purgeHorizon = (config.probabilityHorizonM5Bars || 12) * 300 * (isMs ? 1000 : 1);
    const trainRows = ordered.slice(0, trainEnd);
    const lastTrainTimestamp = trainRows[trainRows.length - 1]?.timestamp ?? 0;
    const calibrationRows = ordered
      .slice(trainEnd, calibrationEnd)
      .filter(row => row.timestamp >= lastTrainTimestamp + purgeHorizon);
    const lastCalibrationTimestamp = calibrationRows[calibrationRows.length - 1]?.timestamp ?? (ordered[calibrationEnd - 1]?.timestamp ?? 0);
    const validationRows = ordered
      .slice(calibrationEnd)
      .filter(row => row.timestamp >= lastCalibrationTimestamp + purgeHorizon);

    if (trainRows.length < config.minimumTrainingSamplesPerTarget || calibrationRows.length < config.minimumCalibrationSamples || validationRows.length < config.minimumValidationSamplesPerTarget) {
      return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'CHRONOLOGICAL_SPLIT_BELOW_CONFIGURED_SAMPLE_MINIMUM'};
    }

    const targetIds: readonly TargetId[] = ['TP1', 'TP2', 'TP3'];
    const heads: Partial<Record<TargetId, LogisticHeadArtifact>> = {};
    let canonicalFeatureKeys: readonly string[] | null = null;
    const trainedThroughTimestamp = trainRows[trainRows.length - 1].timestamp;

    for (const target of targetIds) {
      const prepare = (row: TPTrainingRow): PreparedRow | null => {
        const label = row.labels[target];
        if (label === null) return null;
        const vector = buildTPFeatureVector(row.input, row.side, target, row.activationM5, row.targetPips[target], row.stopPips, config);
        if (canonicalFeatureKeys === null) canonicalFeatureKeys = vector.keys;
        if (vector.keys.length !== canonicalFeatureKeys.length || vector.keys.some((key, index) => key !== canonicalFeatureKeys?.[index])) {
          throw new Error('TRAINING_FEATURE_SCHEMA_CHANGED');
        }
        return {timestamp: row.timestamp, vector: vector.values, keys: vector.keys, label: label ? 1 : 0};
      };

      const train = trainRows.map(prepare).filter((row): row is PreparedRow => row !== null);
      const calibration = calibrationRows.map(prepare).filter((row): row is PreparedRow => row !== null);
      const validation = validationRows.map(prepare).filter((row): row is PreparedRow => row !== null);

      if (train.length < config.minimumTrainingSamplesPerTarget || calibration.length < config.minimumCalibrationSamples || validation.length < config.minimumValidationSamplesPerTarget) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: `${target}_PARTITION_SAMPLE_MINIMUM_NOT_MET`};
      }
      if (countClass(calibration, 0) < 10 || countClass(calibration, 1) < 10) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: `${target}_CALIBRATION_REQUIRES_AT_LEAST_10_POSITIVE_AND_10_NEGATIVE_LABELS`};
      }

      const fit = fitLogisticRegression(train);
      const rawCalibration = calibration.map(row => rawPrediction(row, fit));
      const calibrationLabels = calibration.map(row => row.label);
      const isotonic = fitIsotonicCalibrator(rawCalibration, calibrationLabels);
      const validationBrier = brierScore(validation, fit, isotonic);
      if (!finite(validationBrier) || validationBrier > 0.25) {
        return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: `${target}_VALIDATION_BRIER_ABOVE_0_25`};
      }

      heads[target] = Object.freeze({
        weights: Object.freeze([...fit.weights]),
        intercept: fit.intercept,
        means: Object.freeze([...fit.standardization.means]),
        scales: Object.freeze([...fit.standardization.scales]),
        calibrator: isotonic,
        trainingSamples: train.length,
        calibrationSamples: calibration.length,
        validationSamples: validation.length,
        validationBrier
      });
    }

    if (canonicalFeatureKeys === null || heads.TP1 === undefined || heads.TP2 === undefined || heads.TP3 === undefined) {
      return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: 'MODEL_HEAD_CONSTRUCTION_FAILED'};
    }

    const artifact: TPModelArtifact = Object.freeze({
      status: 'CALIBRATED',
      schemaVersion: TP_FEATURE_SCHEMA_VERSION,
      modelVersion: TP_MODEL_VERSION,
      calibrationVersion: TP_CALIBRATION_VERSION,
      trainedThroughTimestamp,
      featureKeys: Object.freeze([...canonicalFeatureKeys]),
      heads: Object.freeze({TP1: heads.TP1, TP2: heads.TP2, TP3: heads.TP3})
    });
    return {status: 'CALIBRATED', artifact};
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN_TRAINING_ERROR';
    return {status: 'INSUFFICIENT_OR_INVALID_DATA', reason: message};
  }
}

export function trainTPModelFromReplay(
  replay: readonly TPReplayRecord[],
  config: Capa6Configuration = CAPA6_CONFIG
): TPTrainingResult {
  const targetIds: readonly TargetId[] = ['TP1', 'TP2', 'TP3'];
  const validRecords = replay.filter(record => {
    if (!record || !record.targetPips) return false;
    if (!finite(record.entryPrice) || record.entryPrice <= 0) return false;
    if (!finite(record.stopPips) || record.stopPips <= 0) return false;
    if (!finite(record.pipSize) || record.pipSize <= 0) return false;
    for (const target of targetIds) {
      const d = record.targetPips[target];
      if (!finite(d) || d <= 0) return false;
    }
    return true;
  });

  const rows: TPTrainingRow[] = [];
  for (const record of validRecords) {
    try {
      const labels = labelTripleBarrier({
        candles: record.candles,
        side: record.side,
        entryPrice: record.entryPrice,
        pipSize: record.pipSize,
        targetPips: record.targetPips,
        stopPips: record.stopPips,
        maximumBars: config.probabilityHorizonM5Bars
      });
      rows.push({
        timestamp: record.timestamp,
        input: record.input,
        side: record.side,
        activationM5: record.activationM5,
        targetPips: record.targetPips,
        stopPips: record.stopPips,
        labels
      });
    } catch {
      // Ignorar muestra corrupta individual sin abortar el entrenamiento
    }
  }

  return trainCalibratedTPModel(rows, config);
}

export function serializeTPModelArtifact(artifact: TPModelArtifact): string {
  return `${JSON.stringify(artifact, null, 2)}\n`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECCIÓN 7 — ACTIVACIÓN M5
// ═══════════════════════════════════════════════════════════════════════════════

export function getM5Side(kineticBias: string): Side | null {
  if (kineticBias === 'BULLISH') return 1;
  if (kineticBias === 'BEARISH') return -1;
  return null;
}

export function calculateM5Activation(
  input: Capa6InputPayload,
  side: Side,
  config: Capa6Configuration = CAPA6_CONFIG
): number | null {
  const execution = input.execution_state;
  if (!execution) return null;

  if (
    typeof execution.candle_trigger_quality !== 'number' || !finite(execution.candle_trigger_quality) ||
    typeof (execution as any).entry_quality_score !== 'number' || !finite((execution as any).entry_quality_score) ||
    typeof (execution as any).execution_timing_score !== 'number' || !finite((execution as any).execution_timing_score) ||
    typeof execution.orderflow_pressure_score !== 'number' || !finite(execution.orderflow_pressure_score) ||
    typeof execution.impulse_mass_atr !== 'number' || !finite(execution.impulse_mass_atr) ||
    typeof execution.signal_to_noise_ratio !== 'number' || !finite(execution.signal_to_noise_ratio)
  ) {
    return null;
  }

  const qTrigger = clamp(execution.candle_trigger_quality);
  const qEntry = clamp((execution as any).entry_quality_score);
  const qTiming = clamp((execution as any).execution_timing_score);
  const orderflow = Math.max(-1, Math.min(1, execution.orderflow_pressure_score));
  const impulseMass = Math.max(0, execution.impulse_mass_atr);
  const snr = Math.max(0, execution.signal_to_noise_ratio);

  const flowAligned = Math.max(0, side * orderflow);
  const impulseNormalized = clamp(impulseMass / config.I_ref);
  const snrNormalized = clamp((snr - config.Q10) / (config.Q90 - config.Q10));
  const weights = config.activationWeights;
  const activation =
    weights.trigger * qTrigger +
    weights.entry * qEntry +
    weights.timing * qTiming +
    weights.alignedFlow * flowAligned +
    weights.impulseMass * impulseNormalized +
    weights.signalToNoise * snrNormalized;
  return finite(activation) ? clamp(activation) : null;
}
