import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction,
} from '../../core/interfaces';

/**
 * MicroCandleDirectionEngine
 *
 * Capa: C2/C3 — motor matemático puro.
 * ID: math_micro_candle_direction_v1
 * Temporalidad de aplicación: M5.
 *
 * RESPONSABILIDAD:
 *   Identificar la orientación dominante de un movimiento micro en una
 *   ventana ligeramente mayor que la del MicroMomentumTriggerEngineV1.
 *   Conserva la orientación ante una vela contraria aislada, sin medir fuerza
 *   de gatillo ni decidir una entrada.
 *
 * INDEPENDENCIA:
 *   - No consume Trigger, Direction normal, HMM, Order Flow ni otros motores.
 *   - No guarda memoria entre llamadas.
 *   - No conoce mercado, símbolo, timeframe ni estilo dentro del cálculo.
 *   - Recibe velas C1 ya cerradas y enriquecidas desde el flujo superior.
 *
 * CALIBRACIÓN:
 *   Los defaults son provisionales. No son umbrales calibrados para EURUSD.
 *   La ventana se suministra mediante parámetros del motor, mapeados desde
 *   WINDOW_CONFIG por la capa de configuración/router.
 */

export type MicroCandleDirection = 'BULL' | 'BEAR' | 'NEUTRAL';
export type MicroCandleDirectionState = 'CLEAR' | 'FORMING' | 'NEUTRAL';
export type MicroCandleDirectionStrengthClass = 'WEAK' | 'NORMAL' | 'STRONG';

export interface MicroCandleDirectionCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  atr: number;
}

export interface MicroCandleDirectionConfig {
  /** Number of closed candles in the micro window; default 4, minimum 4. */
  window_size: number;
  /** Absolute signed score required for CLEAR direction. */
  clear_score_threshold: number;
  /** Absolute signed score required to report FORMING orientation. */
  forming_score_threshold: number;
  /** Minimum |net displacement / current ATR| for CLEAR direction. */
  clear_roc_atr_threshold: number;
  /** Minimum |signed ER| for CLEAR direction. */
  clear_efficiency_threshold: number;
  /** Minimum fraction of intervals aligned with the net direction. */
  min_directional_consistency: number;
  /** Strength score strictly below this boundary is WEAK. */
  strength_weak_max: number;
  /** Strength score strictly below this boundary, and >= strength_weak_max, is NORMAL. */
  strength_normal_max: number;
}

export interface MicroCandleDirectionOutput {
  micro_direction: MicroCandleDirection;
  micro_directional_state: MicroCandleDirectionState;
  micro_directional_score: number;
  /** Magnitude of micro_directional_score in [0, 1], distinct from Trigger micro_force_score. */
  micro_directional_strength_score: number;
  micro_directional_strength_class: MicroCandleDirectionStrengthClass;
  /** Simple signed ROC in percent, not a probability. */
  micro_roc: number;
  /** Signed net displacement normalized by the last candle ATR, clipped to [-1, 1]. */
  micro_roc_atr_score: number;
  /** Signed Kaufman-style efficiency ratio in [-1, 1]. */
  micro_efficiency_ratio: number;
  /** Signed longest consecutive run of the net direction, normalized to [-1, 1]. */
  micro_persistence: number;
  /** Fraction of all close-to-close intervals aligned with the net direction. */
  micro_directional_consistency: number;
  /** Number of latest consecutive intervals aligned with the net direction. */
  micro_directional_run: number;
  candles_analyzed: number;
  window_provenance: {
    source: 'MODEL_PARAMETERS';
    configured_window_size: number;
    processed_candles: number;
    intervals: number;
  };
  is_degraded: boolean;
  warnings: string[];
}

const DEFAULT_CONFIG: MicroCandleDirectionConfig = {
  window_size: 4,
  clear_score_threshold: 0.30,
  forming_score_threshold: 0.18,
  clear_roc_atr_threshold: 0.15,
  clear_efficiency_threshold: 0.25,
  min_directional_consistency: 2 / 3,
  strength_weak_max: 0.25,
  strength_normal_max: 0.60,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals = 8): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function validateConfig(config: MicroCandleDirectionConfig): void {
  if (!config || typeof config !== 'object') {
    throw new Error('MicroCandleDirectionEngine requires a configuration object');
  }
  if (!Number.isSafeInteger(config.window_size) || config.window_size < 4) {
    throw new Error('window_size must be a safe integer >= 4');
  }
  if (!isFiniteNumber(config.clear_score_threshold) ||
      config.clear_score_threshold <= 0 || config.clear_score_threshold > 1) {
    throw new Error('clear_score_threshold must be in (0, 1]');
  }
  if (!isFiniteNumber(config.forming_score_threshold) ||
      config.forming_score_threshold < 0 ||
      config.forming_score_threshold >= config.clear_score_threshold) {
    throw new Error('forming_score_threshold must be >= 0 and below clear_score_threshold');
  }
  if (!isFiniteNumber(config.clear_roc_atr_threshold) ||
      config.clear_roc_atr_threshold <= 0 || config.clear_roc_atr_threshold > 1) {
    throw new Error('clear_roc_atr_threshold must be in (0, 1]');
  }
  if (!isFiniteNumber(config.clear_efficiency_threshold) ||
      config.clear_efficiency_threshold <= 0 || config.clear_efficiency_threshold > 1) {
    throw new Error('clear_efficiency_threshold must be in (0, 1]');
  }
  if (!isFiniteNumber(config.min_directional_consistency) ||
      config.min_directional_consistency <= 0 ||
      config.min_directional_consistency > 1) {
    throw new Error('min_directional_consistency must be in (0, 1]');
  }
  if (!isFiniteNumber(config.strength_weak_max) ||
      !isFiniteNumber(config.strength_normal_max) ||
      config.strength_weak_max <= 0 ||
      config.strength_normal_max <= config.strength_weak_max ||
      config.strength_normal_max > 1) {
    throw new Error('strength classification boundaries must satisfy 0 < strength_weak_max < strength_normal_max <= 1');
  }
}

function validateCandles(candles: MicroCandleDirectionCandle[]): void {
  if (!Array.isArray(candles)) {
    throw new Error('MicroCandleDirectionEngine requires a candle array');
  }

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    if (!candle || typeof candle !== 'object') {
      throw new Error(`Invalid candle object at index ${i}`);
    }

    const values = [candle.open, candle.high, candle.low, candle.close, candle.atr];
    if (!values.every(isFiniteNumber)) {
      throw new Error(`Missing or non-finite OHLC/ATR at index ${i}`);
    }
    if (candle.open <= 0 || candle.close <= 0) {
      throw new Error(`open and close must be positive at index ${i}`);
    }
    if (candle.atr <= 0) {
      throw new Error(`ATR must be positive at index ${i}`);
    }
    if (candle.high < candle.low ||
        candle.high < Math.max(candle.open, candle.close) ||
        candle.low > Math.min(candle.open, candle.close)) {
      throw new Error(`Invalid OHLC geometry at index ${i}`);
    }
  }
}

function calculateLongestRun(signs: number[], dominantSign: number): number {
  if (dominantSign === 0) return 0;
  let longest = 0;
  let current = 0;
  for (const sign of signs) {
    if (sign === dominantSign) {
      current += 1;
      if (current > longest) longest = current;
    } else {
      current = 0;
    }
  }
  return longest;
}

function calculateTrailingRun(signs: number[], dominantSign: number): number {
  if (dominantSign === 0) return 0;
  let run = 0;
  for (let i = signs.length - 1; i >= 0; i--) {
    if (signs[i] !== dominantSign) break;
    run += 1;
  }
  return run;
}

function determineState(
  score: number,
  rocAtrScore: number,
  signedEfficiency: number,
  consistency: number,
  config: MicroCandleDirectionConfig,
): MicroCandleDirectionState {
  const scoreMagnitude = Math.abs(score);
  const scoreSign = Math.sign(score);
  const sameSign =
    scoreSign !== 0 &&
    Math.sign(rocAtrScore) === scoreSign &&
    Math.sign(signedEfficiency) === scoreSign;

  const isClear =
    scoreMagnitude >= config.clear_score_threshold &&
    Math.abs(rocAtrScore) >= config.clear_roc_atr_threshold &&
    Math.abs(signedEfficiency) >= config.clear_efficiency_threshold &&
    consistency >= config.min_directional_consistency &&
    sameSign;

  if (isClear) return 'CLEAR';

  const isForming =
    scoreMagnitude >= config.forming_score_threshold &&
    consistency >= config.min_directional_consistency &&
    sameSign;

  return isForming ? 'FORMING' : 'NEUTRAL';
}

function classifyStrength(
  strengthScore: number,
  config: MicroCandleDirectionConfig,
): MicroCandleDirectionStrengthClass {
  if (strengthScore < config.strength_weak_max) return 'WEAK';
  if (strengthScore < config.strength_normal_max) return 'NORMAL';
  return 'STRONG';
}

export class MicroCandleDirectionEngine implements IModel {
  id = 'math_micro_candle_direction_v1';
  name = 'Micro Candle Direction Engine V1';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'micro_direction' };

  parameters: MicroCandleDirectionConfig = { ...DEFAULT_CONFIG };

  load(): void {}
  update(_newData: any): void {}
  release(): void {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data)) return null;

    try {
      const output = MicroCandleDirectionEngine.process(data as MicroCandleDirectionCandle[], this.parameters);
      if (!output) return null;

      const legacyDirection = output.micro_direction === 'BULL'
        ? 'ALCISTA'
        : output.micro_direction === 'BEAR'
          ? 'BAJISTA'
          : 'LATERAL';

      return {
        direction: legacyDirection,
        // IModel compatibility only. This motor does not calculate probability.
        confidence: 0,
        value: output.micro_directional_score,
        metadata: {
          ...output,
          model_type: this.id,
          model_version: this.version,
          confidence_semantics: 'NOT_CALCULATED_NO_PROBABILITY',
          parameter_values: { ...this.parameters },
          calibration_status: 'PROVISIONAL_DEFAULTS_NOT_CALIBRATED',
        },
      } as ModelPrediction;
    } catch (_error) {
      // Fail closed: malformed input/configuration never produces a direction.
      return null;
    }
  }

  /**
   * Deterministic, stateless entry point for tests and audits.
   * Candles must be ordered oldest -> newest and already closed upstream.
   * If more data arrives than configured, only the latest configured window
   * is evaluated; earlier observations do not affect the result.
   */
  static process(
    data: MicroCandleDirectionCandle[],
    config: MicroCandleDirectionConfig = DEFAULT_CONFIG,
  ): MicroCandleDirectionOutput | null {
    validateConfig(config);
    if (!Array.isArray(data) || data.length < config.window_size) return null;

    const window = data.slice(-config.window_size);
    validateCandles(window);

    const firstClose = window[0].close;
    const lastClose = window[window.length - 1].close;
    const currentAtr = window[window.length - 1].atr;
    const netChange = lastClose - firstClose;
    const intervalCount = window.length - 1;

    const closeChanges: number[] = [];
    let totalPath = 0;
    for (let i = 1; i < window.length; i++) {
      const change = window[i].close - window[i - 1].close;
      closeChanges.push(change);
      totalPath += Math.abs(change);
    }

    // A fully flat close path carries no directional efficiency: assign the
    // neutral value 0 explicitly rather than generating NaN from 0 / 0.
    const signedEfficiency = totalPath === 0 ? 0 : clamp(netChange / totalPath, -1, 1);
    const rocPercent = (netChange / firstClose) * 100;
    const rocAtrScore = clamp(netChange / currentAtr, -1, 1);
    const dominantSign = Math.sign(netChange);
    const intervalSigns = closeChanges.map(change => Math.sign(change));

    const alignedIntervals = dominantSign === 0
      ? 0
      : intervalSigns.filter(sign => sign === dominantSign).length;
    const consistency = alignedIntervals / intervalCount;
    const longestRun = calculateLongestRun(intervalSigns, dominantSign);
    const trailingRun = calculateTrailingRun(intervalSigns, dominantSign);
    const persistence = dominantSign === 0
      ? 0
      : dominantSign * (longestRun / intervalCount);

    // ROC (40%) + signed ER (40%) + directional persistence (20%).
    const score = clamp(
      (0.40 * rocAtrScore) +
      (0.40 * signedEfficiency) +
      (0.20 * persistence),
      -1,
      1,
    );

    const directionalState = determineState(
      score,
      rocAtrScore,
      signedEfficiency,
      consistency,
      config,
    );

    const direction: MicroCandleDirection = directionalState === 'CLEAR'
      ? (score > 0 ? 'BULL' : 'BEAR')
      : 'NEUTRAL';

    const roundedScore = roundTo(score);
    const strengthScore = roundTo(Math.abs(roundedScore));
    const strengthClass = classifyStrength(strengthScore, config);

    const warnings = [
      'PROVISIONAL_THRESHOLDS_NOT_CALIBRATED_FOR_EURUSD',
      'WINDOW_SIZE_MUST_BE_MAPPED_FROM_WINDOW_CONFIG',
    ];
    if (totalPath === 0) warnings.push('FLAT_CLOSE_PATH_ER_DEFINED_AS_NEUTRAL_ZERO');

    const numericValues = [
      rocPercent,
      rocAtrScore,
      signedEfficiency,
      consistency,
      persistence,
      roundedScore,
      strengthScore,
    ];
    if (!numericValues.every(Number.isFinite)) return null;

    return Object.freeze({
      micro_direction: direction,
      micro_directional_state: directionalState,
      micro_directional_score: roundedScore,
      micro_directional_strength_score: strengthScore,
      micro_directional_strength_class: strengthClass,
      micro_roc: roundTo(rocPercent, 8),
      micro_roc_atr_score: roundTo(rocAtrScore),
      micro_efficiency_ratio: roundTo(signedEfficiency),
      micro_persistence: roundTo(persistence),
      micro_directional_consistency: roundTo(consistency),
      micro_directional_run: trailingRun,
      candles_analyzed: window.length,
      window_provenance: Object.freeze({
        source: 'MODEL_PARAMETERS' as const,
        configured_window_size: config.window_size,
        processed_candles: window.length,
        intervals: intervalCount,
      }),
      is_degraded: false,
      warnings: Object.freeze(warnings) as unknown as string[],
    });
  }
}

export { MicroCandleDirectionEngine as MicroDirectionEngine };
