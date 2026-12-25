/**
 * NEXUS EUR/USD — MICRO DIRECTION CLUSTER M5
 * Capa: C4
 * Cluster consumidor exclusivo de MicroCandleDirectionEngine.
 *
 * Función:
 *   Validar, organizar y exponer la orientación microdireccional calculada
 *   por C2/C3 para que C5 pueda transportarla junto a Trigger.
 *
 * Límites estrictos:
 *   - No calcula ROC, ER, persistencia, score ni fuerza.
 *   - No lee velas ni consulta otros motores.
 *   - No consume ni modifica Trigger o Direction normal.
 *   - No decide BUY/SELL/NO OPERAR.
 *   - No guarda memoria, no usa Date.now(), no usa await.
 *   - No modifica predictions ni la metadata del productor.
 *
 * Productor real auditado:
 *   id actual en MicroCandleDirectionEngine.ts:
 *   math_micro_candle_direction_v1
 *
 * CONTRATO CON FUERZA:
 *   Requiere micro_directional_strength_score y
 *   micro_directional_strength_class del motor. El fuente actual v1.0.0
 *   todavía no emite esos campos; por tanto, el cluster rechazará ese output
 *   hasta que el motor sea actualizado a la versión contractual 1.1.0.
 */

export type MicroDirection = 'BULL' | 'BEAR' | 'NEUTRAL';
export type MicroDirectionState = 'CLEAR' | 'FORMING' | 'NEUTRAL';
export type MicroDirectionStrengthClass = 'WEAK' | 'NORMAL' | 'STRONG';

export interface MicroDirectionClusterContext {
  snapshotId: string;
  timeframe: 'M5';
  symbol: string;
  barTimestamp: string | number;
  candleClosed: boolean;
  currentPrice: number;
}

export interface MicroDirectionClusterOutput {
  cluster_id: 'micro_direction_cluster_m5';
  timeframe: 'M5';

  /** Snapshot original, copiado sin transformación. */
  snapshot_id: string;
  symbol: string;
  bar_timestamp: string | number;
  candle_closed: true;
  current_price: number;

  /** Lectura principal que utilizarán los consumidores. */
  micro_direction: MicroDirection;
  micro_directional_state: MicroDirectionState;
  micro_directional_score: number;

  /** Fuerza de la orientación, distinta de la fuerza del Trigger. */
  micro_directional_strength_score: number;
  micro_directional_strength_class: MicroDirectionStrengthClass;

  /** Evidencia matemática, copiada del productor. */
  micro_roc: number;
  micro_roc_atr_score: number;
  micro_efficiency_ratio: number;
  micro_persistence: number;
  micro_directional_consistency: number;
  micro_directional_run: number;
  candles_analyzed: number;

  source: {
    motor_id: 'math_micro_candle_direction_v1';
    motor_version: string;
    window: number;
    window_provenance: {
      source: 'MODEL_PARAMETERS';
      configured_window_size: number;
      processed_candles: number;
      intervals: number;
    };
    calibration_status: string;
  };

  data_quality: {
    is_degraded: boolean;
    warnings: string[];
  };
}

type Dict = Record<string, unknown>;

const MOTOR_ID = 'math_micro_candle_direction_v1' as const;
const MIN_WINDOW_SIZE = 4;
const STRENGTH_SCORE_TOLERANCE = 1e-8;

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
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function isTimestampValid(value: unknown): value is string | number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  return Number.isFinite(Date.parse(value));
}

function isDirection(value: unknown): value is MicroDirection {
  return value === 'BULL' || value === 'BEAR' || value === 'NEUTRAL';
}

function isState(value: unknown): value is MicroDirectionState {
  return value === 'CLEAR' || value === 'FORMING' || value === 'NEUTRAL';
}

function isStrengthClass(value: unknown): value is MicroDirectionStrengthClass {
  return value === 'WEAK' || value === 'NORMAL' || value === 'STRONG';
}

function expectedLegacyDirection(direction: MicroDirection): 'ALCISTA' | 'BAJISTA' | 'LATERAL' {
  if (direction === 'BULL') return 'ALCISTA';
  if (direction === 'BEAR') return 'BAJISTA';
  return 'LATERAL';
}

interface ValidatedProducer {
  direction: MicroDirection;
  state: MicroDirectionState;
  score: number;
  strengthScore: number;
  strengthClass: MicroDirectionStrengthClass;
  roc: number;
  rocAtrScore: number;
  efficiencyRatio: number;
  persistence: number;
  consistency: number;
  directionalRun: number;
  candlesAnalyzed: number;
  window: number;
  windowProvenance: {
    source: 'MODEL_PARAMETERS';
    configured_window_size: number;
    processed_candles: number;
    intervals: number;
  };
  modelVersion: string;
  calibrationStatus: string;
  isDegraded: boolean;
  warnings: string[];
}

/**
 * Lee únicamente la metadata pública del productor y valida su contrato.
 * No reproduce ni recalcula las fórmulas del motor.
 */
function readProducer(predictions: Dict): ValidatedProducer | null {
  const prediction = predictions[MOTOR_ID];
  if (!isRecord(prediction) || !isRecord(prediction.metadata)) return null;

  const metadata = prediction.metadata;
  if (metadata.model_type !== MOTOR_ID) return null;
  if (typeof metadata.model_version !== 'string' || metadata.model_version.trim() === '') return null;
  if (
    prediction.direction !== 'ALCISTA' &&
    prediction.direction !== 'BAJISTA' &&
    prediction.direction !== 'LATERAL'
  ) return null;

  const direction = metadata.micro_direction;
  const state = metadata.micro_directional_state;
  const score = metadata.micro_directional_score;
  const strengthScore = metadata.micro_directional_strength_score;
  const strengthClass = metadata.micro_directional_strength_class;
  const roc = metadata.micro_roc;
  const rocAtrScore = metadata.micro_roc_atr_score;
  const efficiencyRatio = metadata.micro_efficiency_ratio;
  const persistence = metadata.micro_persistence;
  const consistency = metadata.micro_directional_consistency;
  const directionalRun = metadata.micro_directional_run;
  const candlesAnalyzed = metadata.candles_analyzed;
  const provenance = metadata.window_provenance;
  const parameters = metadata.parameter_values;
  const calibrationStatus = metadata.calibration_status;
  const isDegraded = metadata.is_degraded;
  const warnings = metadata.warnings;

  if (
    !isDirection(direction) ||
    !isState(state) ||
    !inRange(score, -1, 1) ||
    !inRange(strengthScore, 0, 1) ||
    !isStrengthClass(strengthClass) ||
    !isFiniteNumber(roc) ||
    !inRange(rocAtrScore, -1, 1) ||
    !inRange(efficiencyRatio, -1, 1) ||
    !inRange(persistence, -1, 1) ||
    !inRange(consistency, 0, 1) ||
    !Number.isSafeInteger(directionalRun) ||
    (directionalRun as number) < 0 ||
    !isPositiveInteger(candlesAnalyzed) ||
    !isRecord(provenance) ||
    !isRecord(parameters) ||
    typeof calibrationStatus !== 'string' || calibrationStatus.trim() === '' ||
    typeof isDegraded !== 'boolean' ||
    !Array.isArray(warnings) ||
    !warnings.every(item => typeof item === 'string')
  ) return null;

  const configuredWindow = provenance.configured_window_size;
  const processedCandles = provenance.processed_candles;
  const intervals = provenance.intervals;
  const parameterWindow = parameters.window_size;

  if (
    provenance.source !== 'MODEL_PARAMETERS' ||
    !isPositiveInteger(configuredWindow) ||
    configuredWindow < MIN_WINDOW_SIZE ||
    !isPositiveInteger(processedCandles) ||
    !isPositiveInteger(intervals) ||
    !isPositiveInteger(parameterWindow) ||
    parameterWindow !== configuredWindow ||
    processedCandles !== configuredWindow ||
    candlesAnalyzed !== configuredWindow ||
    intervals !== configuredWindow - 1 ||
    (directionalRun as number) > intervals
  ) return null;

  // Consistencia entre dirección categórica y estado del motor.
  if (state === 'CLEAR') {
    if (direction === 'BULL' && score <= 0) return null;
    if (direction === 'BEAR' && score >= 0) return null;
    if (direction === 'NEUTRAL') return null;
  } else if (direction !== 'NEUTRAL') {
    // FORMING y NEUTRAL nunca se elevan a BULL/BEAR por el clúster.
    return null;
  }

  if (state === 'FORMING' && score === 0) return null;

  // La fuerza v1.1.0 se define en el motor como abs(score). El clúster
  // comprueba coherencia, pero no calcula ni clasifica la fuerza.
  if (Math.abs(strengthScore - Math.abs(score)) > STRENGTH_SCORE_TOLERANCE) return null;

  const expectedDirection = expectedLegacyDirection(direction);
  if (prediction.direction !== expectedDirection) return null;

  return {
    direction,
    state,
    score,
    strengthScore,
    strengthClass,
    roc,
    rocAtrScore,
    efficiencyRatio,
    persistence,
    consistency,
    directionalRun: directionalRun as number,
    candlesAnalyzed,
    window: configuredWindow,
    windowProvenance: {
      source: 'MODEL_PARAMETERS',
      configured_window_size: configuredWindow,
      processed_candles: processedCandles,
      intervals,
    },
    modelVersion: metadata.model_version,
    calibrationStatus,
    isDegraded,
    warnings: [...warnings],
  };
}

/**
 * Construye el contrato C4 desde el único productor autorizado.
 * Devuelve null si el contexto o la metadata no cumplen el contrato.
 */
export function calculateMicroDirectionCluster(
  predictions: Record<string, unknown>,
  context: MicroDirectionClusterContext,
): MicroDirectionClusterOutput | null {
  if (
    !isRecord(predictions) ||
    !context ||
    typeof context.snapshotId !== 'string' || context.snapshotId.trim() === '' ||
    context.timeframe !== 'M5' ||
    context.candleClosed !== true ||
    typeof context.symbol !== 'string' || context.symbol.trim() === '' ||
    !isTimestampValid(context.barTimestamp) ||
    !isFiniteNumber(context.currentPrice) || context.currentPrice <= 0
  ) return null;

  const producer = readProducer(predictions);
  if (!producer) return null;

  const output: MicroDirectionClusterOutput = {
    cluster_id: 'micro_direction_cluster_m5',
    timeframe: 'M5',
    snapshot_id: context.snapshotId,
    symbol: context.symbol,
    bar_timestamp: context.barTimestamp,
    candle_closed: true,
    current_price: context.currentPrice,

    micro_direction: producer.direction,
    micro_directional_state: producer.state,
    micro_directional_score: producer.score,
    micro_directional_strength_score: producer.strengthScore,
    micro_directional_strength_class: producer.strengthClass,

    micro_roc: producer.roc,
    micro_roc_atr_score: producer.rocAtrScore,
    micro_efficiency_ratio: producer.efficiencyRatio,
    micro_persistence: producer.persistence,
    micro_directional_consistency: producer.consistency,
    micro_directional_run: producer.directionalRun,
    candles_analyzed: producer.candlesAnalyzed,

    source: Object.freeze({
      motor_id: MOTOR_ID,
      motor_version: producer.modelVersion,
      window: producer.window,
      window_provenance: Object.freeze({ ...producer.windowProvenance }),
      calibration_status: producer.calibrationStatus,
    }),
    data_quality: Object.freeze({
      is_degraded: producer.isDegraded,
      warnings: Object.freeze(producer.warnings) as unknown as string[],
    }),
  };

  return Object.freeze(output);
}
