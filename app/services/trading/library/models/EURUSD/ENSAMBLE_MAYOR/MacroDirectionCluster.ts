/**
 * NEXUS EUR/USD — MACRO DIRECTION CLUSTER H1
 * Capa: C4 (cluster consumidor de metadata C2/C3).
 *
 * Responsabilidad exclusiva:
 *   Construir una observación direccional macro H1 desde el productor único
 *   math_basic_directional_movement_v1.
 *
 * No calcula indicadores, no lee velas, no reconstruye tendencia estructural,
 * no combina motores, no vota, no estima confianza y no decide BUY/SELL.
 * Trend permanece como especialidad geométrica independiente.
 *
 * Función pura: sin estado entre ciclos, sin Date.now(), sin await y sin
 * mutación de predictions ni de la metadata del productor.
 */

export type DirectionalBias = 'BULL' | 'BEAR' | 'NEUTRAL';
export type DirectionalStrengthClass = 'WEAK' | 'NORMAL' | 'STRONG';
export type DirectionalPersistenceClass = 'LOW' | 'NORMAL' | 'HIGH';
export type DirectionalExhaustionState =
  | 'NORMAL'
  | 'INICIO_AGOTAMIENTO'
  | 'AGOTAMIENTO';

export interface MacroDirectionClusterContext {
  snapshotId: string;
  timeframe: 'H1';
  symbol: string;
  barTimestamp: string | number;
  candleClosed: boolean;
  currentPrice: number;
}

export interface MacroDirectionClusterOutput {
  cluster_id: 'direction_cluster_h1';
  timeframe: 'H1';

  snapshot_id: string;
  symbol: string;
  bar_timestamp: string | number;
  candle_closed: true;

  current_price: number;
  candles_analyzed: number;

  direction: DirectionalBias;
  directional_score: number;
  is_direction_clear: boolean;

  directional_movement: {
    plus_di: number;
    minus_di: number;
  };

  directional_strength: {
    adx: number;
    classification: DirectionalStrengthClass;
  };

  directional_persistence: {
    efficiency_ratio: number;
    classification: DirectionalPersistenceClass;
  };

  directional_exhaustion: {
    state: DirectionalExhaustionState;
  };

  source: {
    motor_id: 'math_basic_directional_movement_v1';
    motor_version: string;
    window: number;
  };

  data_quality: {
    warnings: string[];
  };
}

type Dict = Record<string, unknown>;

const MOTOR_ID = 'math_basic_directional_movement_v1' as const;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function inRange(value: unknown, min: number, max: number): value is number {
  return isFiniteNumber(value) && value >= min && value <= max;
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

function isTimestampValid(value: unknown): value is string | number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  return Number.isFinite(Date.parse(value));
}

function isDirection(value: unknown): value is DirectionalBias {
  return value === 'BULL' || value === 'BEAR' || value === 'NEUTRAL';
}

function isStrengthClass(value: unknown): value is DirectionalStrengthClass {
  return value === 'WEAK' || value === 'NORMAL' || value === 'STRONG';
}

function isPersistenceClass(value: unknown): value is DirectionalPersistenceClass {
  return value === 'LOW' || value === 'NORMAL' || value === 'HIGH';
}

function isExhaustionState(value: unknown): value is DirectionalExhaustionState {
  return value === 'NORMAL' || value === 'INICIO_AGOTAMIENTO' || value === 'AGOTAMIENTO';
}

function expectedLegacyDirection(direction: DirectionalBias): string {
  if (direction === 'BULL') return 'ALCISTA';
  if (direction === 'BEAR') return 'BAJISTA';
  return 'LATERAL';
}

interface ValidatedProducer {
  direction: DirectionalBias;
  directionalScore: number;
  isDirectionClear: boolean;
  plusDI: number;
  minusDI: number;
  adx: number;
  strengthClass: DirectionalStrengthClass;
  efficiencyRatio: number;
  persistenceClass: DirectionalPersistenceClass;
  exhaustionState: DirectionalExhaustionState;
  candlesAnalyzed: number;
  window: number;
  modelVersion: string;
  warnings: string[];
}

/**
 * Validates and reads only the producer's public metadata. It deliberately
 * does not recalculate DMI, ADX, ER, exhaustion, or the direction itself.
 */
function readProducer(predictions: Dict): ValidatedProducer | null {
  const prediction = predictions[MOTOR_ID];
  if (!isRecord(prediction) || !isRecord(prediction.metadata)) return null;

  const metadata = prediction.metadata;
  if (metadata.model_type !== MOTOR_ID) return null;
  if (typeof metadata.model_version !== 'string' || metadata.model_version.trim() === '') return null;
  if (prediction.direction !== 'ALCISTA' && prediction.direction !== 'BAJISTA' && prediction.direction !== 'LATERAL') {
    return null;
  }

  const direction = metadata.direction;
  const directionalScore = metadata.directional_score;
  const isDirectionClear = metadata.is_direction_clear;
  const movement = metadata.directional_movement;
  const strength = metadata.directional_strength;
  const persistence = metadata.directional_persistence;
  const exhaustion = metadata.directional_exhaustion;
  const quality = metadata.data_quality;
  const parameters = metadata.parameter_values;

  if (
    !isDirection(direction) ||
    !inRange(directionalScore, -1, 1) ||
    typeof isDirectionClear !== 'boolean' ||
    !isRecord(movement) ||
    !isRecord(strength) ||
    !isRecord(persistence) ||
    !isRecord(exhaustion) ||
    !isRecord(quality) ||
    !isRecord(parameters)
  ) return null;

  const plusDI = movement.plus_di;
  const minusDI = movement.minus_di;
  const adx = strength.adx;
  const strengthClass = strength.classification;
  const efficiencyRatio = persistence.efficiency_ratio;
  const persistenceClass = persistence.classification;
  const exhaustionState = exhaustion.state;
  const candlesAnalyzed = metadata.candles_analyzed;
  const window = metadata.window;
  const neutralThreshold = parameters.neutral_score_threshold;
  const warnings = quality.warnings;

  if (
    !inRange(plusDI, 0, 100) ||
    !inRange(minusDI, 0, 100) ||
    !inRange(adx, 0, 100) ||
    !isStrengthClass(strengthClass) ||
    !inRange(efficiencyRatio, 0, 1) ||
    !isPersistenceClass(persistenceClass) ||
    !isExhaustionState(exhaustionState) ||
    !isPositiveInteger(candlesAnalyzed) ||
    !isPositiveInteger(window) ||
    candlesAnalyzed !== window ||
    !inRange(neutralThreshold, 0, 1) ||
    !Array.isArray(warnings) ||
    !warnings.every(item => typeof item === 'string')
  ) return null;

  // Coherence checks only: the motor remains the sole calculator/classifier.
  const expectedDirection: DirectionalBias = directionalScore > neutralThreshold
    ? 'BULL'
    : directionalScore < -neutralThreshold
      ? 'BEAR'
      : 'NEUTRAL';

  if (direction !== expectedDirection) return null;
  if (prediction.direction !== expectedLegacyDirection(direction)) return null;
  if (direction === 'BULL' && directionalScore <= 0) return null;
  if (direction === 'BEAR' && directionalScore >= 0) return null;
  if (direction === 'NEUTRAL' && directionalScore !== 0 && Math.abs(directionalScore) > neutralThreshold) return null;
  if (isDirectionClear && (direction === 'NEUTRAL' || persistenceClass === 'LOW')) return null;

  return {
    direction,
    directionalScore,
    isDirectionClear,
    plusDI,
    minusDI,
    adx,
    strengthClass,
    efficiencyRatio,
    persistenceClass,
    exhaustionState,
    candlesAnalyzed,
    window,
    modelVersion: metadata.model_version,
    warnings: [...warnings],
  };
}

/**
 * Builds the H1 MacroDirectionCluster output from the one specialized motor.
 * Returns null for an invalid/unfinished candle context or invalid producer.
 */
export function calculateMacroDirectionCluster(
  predictions: Record<string, unknown>,
  context: MacroDirectionClusterContext,
): MacroDirectionClusterOutput | null {
  if (
    !isRecord(predictions) ||
    !context ||
    typeof context.snapshotId !== 'string' || context.snapshotId.trim().length === 0 ||
    context.timeframe !== 'H1' ||
    context.candleClosed !== true ||
    typeof context.symbol !== 'string' || context.symbol.trim().length === 0 ||
    !isTimestampValid(context.barTimestamp) ||
    !isFiniteNumber(context.currentPrice) || context.currentPrice <= 0
  ) return null;

  const producer = readProducer(predictions);
  if (!producer) return null;

  const output: MacroDirectionClusterOutput = {
    cluster_id: 'direction_cluster_h1',
    timeframe: 'H1',
    snapshot_id: context.snapshotId,
    symbol: context.symbol,
    bar_timestamp: context.barTimestamp,
    candle_closed: true,
    current_price: context.currentPrice,
    candles_analyzed: producer.candlesAnalyzed,
    direction: producer.direction,
    directional_score: producer.directionalScore,
    is_direction_clear: producer.isDirectionClear,
    directional_movement: Object.freeze({
      plus_di: producer.plusDI,
      minus_di: producer.minusDI,
    }),
    directional_strength: Object.freeze({
      adx: producer.adx,
      classification: producer.strengthClass,
    }),
    directional_persistence: Object.freeze({
      efficiency_ratio: producer.efficiencyRatio,
      classification: producer.persistenceClass,
    }),
    directional_exhaustion: Object.freeze({ state: producer.exhaustionState }),
    source: Object.freeze({
      motor_id: MOTOR_ID,
      motor_version: producer.modelVersion,
      window: producer.window,
    }),
    data_quality: Object.freeze({ warnings: Object.freeze(producer.warnings) as unknown as string[] }),
  };

  return Object.freeze(output);
}
