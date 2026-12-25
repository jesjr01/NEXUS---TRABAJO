import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction,
} from '../../core/interfaces';

/**
 * DirectionalMovementEngineV1
 *
 * Capa: C2 (motor matemático puro).
 * ID: math_basic_directional_movement_v1
 *
 * Mide exclusivamente:
 *   - Dominancia direccional mediante Wilder +DI / -DI.
 *   - Fuerza direccional mediante Wilder ADX.
 *   - Persistencia/eficiencia mediante Kaufman ER.
 *   - Deterioro direccional mediante evolución histórica de ADX, spread DI y ER.
 *
 * No consume timeframe, symbol, mercado, estilo, régimen, estructura, volumen,
 * otros motores ni estado externo. Cada llamada procesa solo las velas recibidas.
 * El Router entrega la ventana mediante WINDOW_CONFIG.
 *
 * IMPORTANTE SOBRE CALIBRACIÓN:
 * Los períodos 14/14/20 y los umbrales de clasificación incluidos abajo son
 * defaults iniciales explícitos y configurables. No son umbrales calibrados
 * para EURUSD ni una aprobación de producción. Deben validarse fuera de muestra.
 *
 * ModelPrediction conserva el campo genérico `confidence` por compatibilidad
 * con IModel. No se calcula confianza probabilística ni score de confianza:
 * se fija en 0 y la fuente explicita confidence_semantics = NOT_CALCULATED.
 */

export type DirectionalMovementBias = 'BULL' | 'BEAR' | 'NEUTRAL';
export type DirectionalStrengthClass = 'WEAK' | 'NORMAL' | 'STRONG';
export type DirectionalPersistenceClass = 'LOW' | 'NORMAL' | 'HIGH';
export type DirectionalExhaustionState =
  | 'NORMAL'
  | 'INICIO_AGOTAMIENTO'
  | 'AGOTAMIENTO';

export interface DirectionalMovementCandle {
  high: number;
  low: number;
  close: number;
}

export interface DirectionalMovementConfig {
  /** Wilder period used for +DM, -DM and True Range smoothing. */
  dmi_period: number;
  /** Wilder smoothing period applied to DX to produce ADX. */
  adx_period: number;
  /** Kaufman ER interval count; requires er_period + 1 closes. */
  er_period: number;
  /** |directional_score| at or below this value is NEUTRAL. */
  neutral_score_threshold: number;
  /** ADX below this boundary is WEAK. */
  adx_weak_max: number;
  /** ADX below this boundary, but >= adx_weak_max, is NORMAL. */
  adx_normal_max: number;
  /** ER below this value is LOW. */
  er_low_max: number;
  /** ER below this value, but >= er_low_max, is NORMAL. */
  er_normal_max: number;
  /** Number of completed intervals used for exhaustion comparison. */
  exhaustion_lookback_bars: number;
  /** Minimum relative deterioration used by the provisional exhaustion rule. */
  exhaustion_min_relative_drop: number;
}

export interface DirectionalMovementSeriesPoint {
  plus_di: number | null;
  minus_di: number | null;
  dx: number | null;
  adx: number | null;
  efficiency_ratio: number | null;
  directional_score: number | null;
}

export interface DirectionalMovementDiagnostics {
  adx_reference: number;
  adx_relative_drop: number;
  adx_down_steps: number;
  di_spread_reference: number;
  di_spread_current: number;
  di_spread_relative_drop: number;
  er_reference: number;
  er_current: number;
  er_relative_drop: number;
  same_directional_dominance: boolean;
  exhaustion_lookback_bars: number;
  exhaustion_min_relative_drop: number;
  calibration_status: 'PROVISIONAL_DEFAULTS_NOT_CALIBRATED';
}

export interface DirectionalMovementOutput {
  direction: DirectionalMovementBias;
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
  diagnostics: DirectionalMovementDiagnostics;
  data_quality: { warnings: string[] };
  candles_analyzed: number;
  window: number;
}

interface DmiSeries {
  plusDI: Array<number | null>;
  minusDI: Array<number | null>;
  dx: Array<number | null>;
  adx: Array<number | null>;
}

const DEFAULT_CONFIG: DirectionalMovementConfig = {
  dmi_period: 14,
  adx_period: 14,
  er_period: 20,
  neutral_score_threshold: 0.10,
  adx_weak_max: 20,
  adx_normal_max: 25,
  er_low_max: 0.30,
  er_normal_max: 0.60,
  exhaustion_lookback_bars: 3,
  exhaustion_min_relative_drop: 0.10,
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

function validateConfig(config: DirectionalMovementConfig): void {
  const integerParams: Array<[string, number, number]> = [
    ['dmi_period', config.dmi_period, 2],
    ['adx_period', config.adx_period, 2],
    ['er_period', config.er_period, 2],
    ['exhaustion_lookback_bars', config.exhaustion_lookback_bars, 2],
  ];
  for (const [name, value, minimum] of integerParams) {
    if (!Number.isSafeInteger(value) || value < minimum) {
      throw new Error(`${name} must be a safe integer >= ${minimum}`);
    }
  }

  if (!isFiniteNumber(config.neutral_score_threshold) ||
      config.neutral_score_threshold < 0 || config.neutral_score_threshold >= 1) {
    throw new Error('neutral_score_threshold must be in [0, 1)');
  }
  if (!isFiniteNumber(config.adx_weak_max) ||
      !isFiniteNumber(config.adx_normal_max) ||
      config.adx_weak_max < 0 || config.adx_normal_max <= config.adx_weak_max) {
    throw new Error('ADX classification boundaries are invalid');
  }
  if (!isFiniteNumber(config.er_low_max) ||
      !isFiniteNumber(config.er_normal_max) ||
      config.er_low_max < 0 || config.er_normal_max > 1 ||
      config.er_normal_max <= config.er_low_max) {
    throw new Error('ER classification boundaries are invalid');
  }
  if (!isFiniteNumber(config.exhaustion_min_relative_drop) ||
      config.exhaustion_min_relative_drop <= 0 ||
      config.exhaustion_min_relative_drop >= 1) {
    throw new Error('exhaustion_min_relative_drop must be in (0, 1)');
  }
}

function validateCandles(candles: DirectionalMovementCandle[]): void {
  if (!Array.isArray(candles)) {
    throw new Error('DirectionalMovementEngineV1 requires a candle array');
  }

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    if (!candle || typeof candle !== 'object') {
      throw new Error(`Invalid candle object at index ${i}`);
    }
    if (!isFiniteNumber(candle.high) ||
        !isFiniteNumber(candle.low) ||
        !isFiniteNumber(candle.close)) {
      throw new Error(`Missing or non-finite high/low/close at index ${i}`);
    }
    if (candle.high < candle.low) {
      throw new Error(`high is below low at index ${i}`);
    }
    if (candle.close < candle.low || candle.close > candle.high) {
      throw new Error(`close is outside [low, high] at index ${i}`);
    }
  }
}

function requiredBars(config: DirectionalMovementConfig): number {
  // First ADX is available at candle index dmi_period + adx_period - 1.
  // Exhaustion needs `lookback` subsequent intervals for a valid comparison.
  const adxAndExhaustion =
    config.dmi_period + config.adx_period + config.exhaustion_lookback_bars;
  const erAndExhaustion = config.er_period + config.exhaustion_lookback_bars + 1;
  return Math.max(adxAndExhaustion, erAndExhaustion);
}

/**
 * Wilder DMI/ADX.
 *
 * Seed:
 *   smoothed(+DM), smoothed(-DM), smoothed(TR) = sum of first n movements.
 * Recurrence:
 *   S_t = S_(t-1) - S_(t-1)/n + X_t
 * DX:
 *   100 * abs(+DI - -DI) / (+DI + -DI)
 * ADX seed:
 *   arithmetic mean of the first `adx_period` valid DX values.
 * ADX recurrence:
 *   (previous_ADX * (n - 1) + current_DX) / n
 */
function calculateDmiSeries(
  candles: DirectionalMovementCandle[],
  dmiPeriod: number,
  adxPeriod: number,
): DmiSeries {
  const length = candles.length;
  const plusDI: Array<number | null> = Array(length).fill(null);
  const minusDI: Array<number | null> = Array(length).fill(null);
  const dx: Array<number | null> = Array(length).fill(null);
  const adx: Array<number | null> = Array(length).fill(null);

  const plusDM: number[] = Array(length).fill(0);
  const minusDM: number[] = Array(length).fill(0);
  const trueRange: number[] = Array(length).fill(0);

  for (let i = 1; i < length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    const upMove = current.high - previous.high;
    const downMove = previous.low - current.low;

    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;

    trueRange[i] = Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close),
    );
  }

  if (length <= dmiPeriod) return { plusDI, minusDI, dx, adx };

  let smoothedPlusDM = 0;
  let smoothedMinusDM = 0;
  let smoothedTR = 0;

  for (let i = 1; i <= dmiPeriod; i++) {
    smoothedPlusDM += plusDM[i];
    smoothedMinusDM += minusDM[i];
    smoothedTR += trueRange[i];
  }

  const setDiAndDx = (index: number): void => {
    if (smoothedTR <= 0) {
      plusDI[index] = 0;
      minusDI[index] = 0;
      dx[index] = 0;
      return;
    }

    const pdi = 100 * smoothedPlusDM / smoothedTR;
    const mdi = 100 * smoothedMinusDM / smoothedTR;
    const denominator = pdi + mdi;
    plusDI[index] = pdi;
    minusDI[index] = mdi;
    dx[index] = denominator > 0
      ? 100 * Math.abs(pdi - mdi) / denominator
      : 0;
  };

  // First valid DI/DX point is at candle index dmi_period.
  setDiAndDx(dmiPeriod);

  for (let i = dmiPeriod + 1; i < length; i++) {
    smoothedPlusDM = smoothedPlusDM - (smoothedPlusDM / dmiPeriod) + plusDM[i];
    smoothedMinusDM = smoothedMinusDM - (smoothedMinusDM / dmiPeriod) + minusDM[i];
    smoothedTR = smoothedTR - (smoothedTR / dmiPeriod) + trueRange[i];
    setDiAndDx(i);
  }

  // The first ADX requires `adx_period` valid DX observations.
  const firstAdxIndex = dmiPeriod + adxPeriod - 1;
  if (firstAdxIndex >= length) return { plusDI, minusDI, dx, adx };

  let initialDxSum = 0;
  for (let i = dmiPeriod; i <= firstAdxIndex; i++) {
    const value = dx[i];
    if (value === null || !Number.isFinite(value)) {
      throw new Error(`Invalid DX while seeding ADX at index ${i}`);
    }
    initialDxSum += value;
  }

  adx[firstAdxIndex] = initialDxSum / adxPeriod;

  for (let i = firstAdxIndex + 1; i < length; i++) {
    const previousAdx = adx[i - 1];
    const currentDx = dx[i];
    if (previousAdx === null || currentDx === null) {
      throw new Error(`ADX recurrence has missing input at index ${i}`);
    }
    adx[i] = ((previousAdx * (adxPeriod - 1)) + currentDx) / adxPeriod;
  }

  return { plusDI, minusDI, dx, adx };
}

function calculateEfficiencySeries(
  closes: number[],
  period: number,
): Array<number | null> {
  const result: Array<number | null> = Array(closes.length).fill(null);

  for (let end = period; end < closes.length; end++) {
    const start = end - period;
    const netChange = Math.abs(closes[end] - closes[start]);
    let totalPath = 0;
    for (let i = start + 1; i <= end; i++) {
      totalPath += Math.abs(closes[i] - closes[i - 1]);
    }

    // A perfectly flat path has no directional displacement: ER is 0, not 1.
    result[end] = totalPath === 0
      ? 0
      : clamp(netChange / totalPath, 0, 1);
  }

  return result;
}

function calculateSignedDirectionalScore(
  plusDI: number,
  minusDI: number,
): number {
  const denominator = plusDI + minusDI;
  if (denominator <= 0) return 0;
  return clamp((plusDI - minusDI) / denominator, -1, 1);
}

function classifyStrength(adx: number, config: DirectionalMovementConfig): DirectionalStrengthClass {
  if (adx < config.adx_weak_max) return 'WEAK';
  if (adx < config.adx_normal_max) return 'NORMAL';
  return 'STRONG';
}

function classifyPersistence(
  er: number,
  config: DirectionalMovementConfig,
): DirectionalPersistenceClass {
  if (er < config.er_low_max) return 'LOW';
  if (er < config.er_normal_max) return 'NORMAL';
  return 'HIGH';
}

function relativeDrop(reference: number, current: number): number {
  if (reference <= 0) return 0;
  return clamp((reference - current) / reference, 0, 1);
}

function detectExhaustion(
  series: DmiSeries,
  erSeries: Array<number | null>,
  config: DirectionalMovementConfig,
): {
  state: DirectionalExhaustionState;
  diagnostics: DirectionalMovementDiagnostics;
} {
  const currentIndex = series.adx.length - 1;
  const referenceIndex = currentIndex - config.exhaustion_lookback_bars;

  const currentAdx = series.adx[currentIndex];
  const referenceAdx = series.adx[referenceIndex];
  const currentPlusDI = series.plusDI[currentIndex];
  const currentMinusDI = series.minusDI[currentIndex];
  const referencePlusDI = series.plusDI[referenceIndex];
  const referenceMinusDI = series.minusDI[referenceIndex];
  const currentER = erSeries[currentIndex];
  const referenceER = erSeries[referenceIndex];

  if (
    currentAdx === null || referenceAdx === null ||
    currentPlusDI === null || currentMinusDI === null ||
    referencePlusDI === null || referenceMinusDI === null ||
    currentER === null || referenceER === null
  ) {
    throw new Error('Insufficient directional history for exhaustion diagnostics');
  }

  const adxDrop = relativeDrop(referenceAdx, currentAdx);
  const referenceSpread = Math.abs(referencePlusDI - referenceMinusDI);
  const currentSpread = Math.abs(currentPlusDI - currentMinusDI);
  const diSpreadDrop = relativeDrop(referenceSpread, currentSpread);
  const erDrop = relativeDrop(referenceER, currentER);

  let adxDownSteps = 0;
  for (let i = referenceIndex + 1; i <= currentIndex; i++) {
    const previous = series.adx[i - 1];
    const current = series.adx[i];
    if (previous !== null && current !== null && current < previous) {
      adxDownSteps += 1;
    }
  }

  // Exhaustion describes deterioration of the same dominant side. A DI sign
  // crossover is a directional transition, not exhaustion of the new side.
  const currentScore = calculateSignedDirectionalScore(currentPlusDI, currentMinusDI);
  const expectedSign = Math.sign(currentScore);
  let sameDominance = expectedSign !== 0;
  for (let i = referenceIndex; i <= currentIndex; i++) {
    const pdi = series.plusDI[i];
    const mdi = series.minusDI[i];
    if (pdi === null || mdi === null) {
      sameDominance = false;
      break;
    }
    const score = calculateSignedDirectionalScore(pdi, mdi);
    if (Math.sign(score) !== expectedSign || Math.abs(score) <= 0) {
      sameDominance = false;
      break;
    }
  }

  const requiredDownSteps = Math.ceil(config.exhaustion_lookback_bars * 2 / 3);
  const sustainedAdxDecline =
    adxDownSteps >= requiredDownSteps &&
    adxDrop >= config.exhaustion_min_relative_drop;
  const diDeterioration = diSpreadDrop >= config.exhaustion_min_relative_drop;
  const erDeterioration = erDrop >= config.exhaustion_min_relative_drop;

  let state: DirectionalExhaustionState = 'NORMAL';
  if (sameDominance && sustainedAdxDecline && diDeterioration && erDeterioration) {
    state = 'AGOTAMIENTO';
  } else if (
    sameDominance && sustainedAdxDecline &&
    (diDeterioration || erDeterioration)
  ) {
    state = 'INICIO_AGOTAMIENTO';
  }

  return {
    state,
    diagnostics: {
      adx_reference: roundTo(referenceAdx),
      adx_relative_drop: roundTo(adxDrop),
      adx_down_steps: adxDownSteps,
      di_spread_reference: roundTo(referenceSpread),
      di_spread_current: roundTo(currentSpread),
      di_spread_relative_drop: roundTo(diSpreadDrop),
      er_reference: roundTo(referenceER),
      er_current: roundTo(currentER),
      er_relative_drop: roundTo(erDrop),
      same_directional_dominance: sameDominance,
      exhaustion_lookback_bars: config.exhaustion_lookback_bars,
      exhaustion_min_relative_drop: config.exhaustion_min_relative_drop,
      calibration_status: 'PROVISIONAL_DEFAULTS_NOT_CALIBRATED',
    },
  };
}

export class DirectionalMovementEngineV1 implements IModel {
  id = 'math_basic_directional_movement_v1';
  name = 'Directional Movement Engine V1';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'directional_movement' };

  parameters: DirectionalMovementConfig = { ...DEFAULT_CONFIG };

  load(): void {}
  update(_newData: any): void {}
  release(): void {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data)) return null;

    try {
      const required = requiredBars(this.parameters);
      if (data.length < required) return null;

      const candles: DirectionalMovementCandle[] = data.map((candle, index) => {
        if (!candle || typeof candle !== 'object') {
          throw new Error(`Invalid candle object at index ${index}`);
        }
        return {
          high: candle.high,
          low: candle.low,
          close: candle.close,
        };
      });

      const output = DirectionalMovementEngineV1.process(candles, this.parameters);
      if (!output) return null;

      const legacyDirection = output.direction === 'BULL'
        ? 'ALCISTA'
        : output.direction === 'BEAR'
          ? 'BAJISTA'
          : 'LATERAL';

      return {
        direction: legacyDirection,
        // IModel compatibility only. No confidence/probability is calculated.
        confidence: 0,
        value: output.directional_score,
        metadata: {
          direction: output.direction,
          directional_score: output.directional_score,
          is_direction_clear: output.is_direction_clear,
          directional_movement: output.directional_movement,
          directional_strength: output.directional_strength,
          directional_persistence: output.directional_persistence,
          directional_exhaustion: output.directional_exhaustion,
          diagnostics: output.diagnostics,
          data_quality: output.data_quality,
          candles_analyzed: output.candles_analyzed,
          window: output.window,
          model_type: this.id,
          model_version: this.version,
          confidence_semantics: 'NOT_CALCULATED_NO_PROBABILITY',
          parameter_values: { ...this.parameters },
        },
      } as ModelPrediction;
    } catch (_error) {
      // Fail closed: malformed input or invalid parameters do not yield a signal.
      return null;
    }
  }

  /**
   * Deterministic, stateless calculation entry point used by tests and audits.
   * Input candles must be ordered oldest -> newest and already closed upstream.
   */
  static process(
    candles: DirectionalMovementCandle[],
    config: DirectionalMovementConfig = DEFAULT_CONFIG,
  ): DirectionalMovementOutput | null {
    validateConfig(config);
    validateCandles(candles);

    const minimum = requiredBars(config);
    if (candles.length < minimum) return null;

    const closes = candles.map(candle => candle.close);
    const dmi = calculateDmiSeries(candles, config.dmi_period, config.adx_period);
    const erSeries = calculateEfficiencySeries(closes, config.er_period);

    const lastIndex = candles.length - 1;
    const plusDI = dmi.plusDI[lastIndex];
    const minusDI = dmi.minusDI[lastIndex];
    const adx = dmi.adx[lastIndex];
    const efficiencyRatio = erSeries[lastIndex];

    if (plusDI === null || minusDI === null || adx === null || efficiencyRatio === null) {
      return null;
    }

    const directionalScore = calculateSignedDirectionalScore(plusDI, minusDI);
    let direction: DirectionalMovementBias = 'NEUTRAL';
    if (directionalScore > config.neutral_score_threshold) direction = 'BULL';
    else if (directionalScore < -config.neutral_score_threshold) direction = 'BEAR';

    const directionalStrength = classifyStrength(adx, config);
    const directionalPersistence = classifyPersistence(efficiencyRatio, config);

    // Clarity depends on direct DI dominance and non-low path efficiency.
    // ADX remains an independent strength dimension and is not a direction vote.
    const isDirectionClear =
      direction !== 'NEUTRAL' &&
      directionalPersistence !== 'LOW';

    const exhaustion = detectExhaustion(dmi, erSeries, config);

    const numericValues = [
      plusDI,
      minusDI,
      adx,
      efficiencyRatio,
      directionalScore,
      exhaustion.diagnostics.adx_relative_drop,
      exhaustion.diagnostics.di_spread_relative_drop,
      exhaustion.diagnostics.er_relative_drop,
    ];
    if (!numericValues.every(Number.isFinite)) return null;

    return Object.freeze({
      direction,
      directional_score: roundTo(directionalScore),
      is_direction_clear: isDirectionClear,
      directional_movement: Object.freeze({
        plus_di: roundTo(plusDI),
        minus_di: roundTo(minusDI),
      }),
      directional_strength: Object.freeze({
        adx: roundTo(adx),
        classification: directionalStrength,
      }),
      directional_persistence: Object.freeze({
        efficiency_ratio: roundTo(efficiencyRatio),
        classification: directionalPersistence,
      }),
      directional_exhaustion: Object.freeze({ state: exhaustion.state }),
      diagnostics: Object.freeze(exhaustion.diagnostics),
      data_quality: Object.freeze({
        warnings: Object.freeze([
          'PROVISIONAL_CLASSIFICATION_THRESHOLDS_NOT_CALIBRATED',
          'IModel_CONFIDENCE_FIELD_NOT_CALCULATED',
        ]) as unknown as string[],
      }),
      candles_analyzed: candles.length,
      window: candles.length,
    });
  }
}

export { DirectionalMovementEngineV1 as DirectionalMovementEngine };
