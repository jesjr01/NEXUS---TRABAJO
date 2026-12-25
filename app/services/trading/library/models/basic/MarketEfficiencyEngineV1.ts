import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

/**
 * MarketEfficiencyEngineV1 — reparación matemática, versión 1.3.0.
 *
 * Capa: C2 (motor matemático puro).
 * Identidad: medir eficiencia del recorrido, ruido complementario,
 * complejidad fractal de la trayectoria de cierres, balance direccional,
 * calidad matemática del recorrido, régimen de eficiencia y EVA.
 *
 * INDEPENDENCIA:
 * - No recibe ni consulta temporalidad, estrategia, estilo operativo o cluster.
 * - Cada ejecución analiza exclusivamente las series recibidas.
 * - window_period cuenta intervalos; por tanto requiere window_period + 1 puntos.
 *
 * PRINCIPIO DE REPARACIÓN:
 * - Se conserva ER de Kaufman y noise_index = 1 - ER.
 * - Se conserva la fórmula/ponderación de TQI.
 * - Se conserva el contrato y los umbrales originales de régimen, completando
 *   la rama que antes caía incorrectamente en CHOPPY MARKET.
 * - Se reemplaza la aproximación FD defectuosa por el estimador de Sevcik.
 * - DCS conserva su significado de racha consecutiva reciente, normalizada
 *   por todos los intervalos de la ventana; se elimina el divisor contextual de 3.
 * - EVA conserva su fórmula heredada: el piso 0.1 es una decisión heurística
 *   con efecto de saturación, no un error algebraico demostrado.
 */

export interface MarketEfficiencyInput {
  highs: number[];
  lows: number[];
  closes: number[];
  atr: number[];
  window_period?: number;
}

export interface MarketEfficiencyOutput {
  efficiency_ratio: number;
  noise_index: number;
  fractal_dimension: number;
  directional_consistency_score: number;
  trend_quality_index: number;
  regime_state: 'STRONG TREND' | 'WEAK TREND' | 'CHOPPY MARKET' | 'HIGH NOISE EXTREME';
  eva_score: number;
}

type MarketEfficiencyRegime = MarketEfficiencyOutput['regime_state'];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class MarketEfficiencyEngineV1 implements IModel {
  id = 'math_basic_efficiency_v1';
  name = 'Market Efficiency Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.3.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'complexity' };

  parameters = {
    window_period: 20,
  };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    const period = this.parameters.window_period;

    if (!Array.isArray(data) || !Number.isSafeInteger(period) || period < 2) {
      return null;
    }

    // P intervalos necesitan P+1 observaciones, incluida la observación actual.
    if (data.length < period + 1) return null;

    // Procesa el array completo recibido desde el router
    const recentData = data;
    if (recentData.some((candle) => candle === null || typeof candle !== 'object')) {
      return null;
    }

    const input: MarketEfficiencyInput = {
      highs: recentData.map((candle) => candle.high),
      lows: recentData.map((candle) => candle.low),
      closes: recentData.map((candle) => candle.close),
      // ATR procede de la entrada existente. No se fabrica un fallback.
      atr: recentData.map((candle) => candle.atr),
      window_period: period,
    };

    try {
      const output = MarketEfficiencyEngineV1.process(input);

      // Campo direccional genérico de IModel: describe el balance observado
      // en toda la ventana; no representa una señal ni una decisión operativa.
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.directional_consistency_score > 0.3) direction = 'ALCISTA';
      else if (output.directional_consistency_score < -0.3) direction = 'BAJISTA';

      // TQI es un score firmado, no una probabilidad. Un TQI negativo no puede
      // convertirse en confianza positiva mediante Math.abs().
      const confidence = clamp(output.trend_quality_index * 100, 0, 100);

      return {
        direction,
        confidence,
        value: output.trend_quality_index,
        metadata: {
          efficiency_ratio: output.efficiency_ratio,
          noise_index: output.noise_index,
          fractal_dimension: output.fractal_dimension,
          directional_consistency_score: output.directional_consistency_score,
          trend_quality_index: output.trend_quality_index,
          regime_state: output.regime_state,
          eva_score: output.eva_score,
          model_type: 'math_basic_efficiency_v1',
        },
      };
    } catch (error) {
      console.error('Error in MarketEfficiencyEngineV1 predict:', error);
      return null;
    }
  }

  update(_newData: any): void {}
  release(): void {}

  /**
   * Population z-score of the supplied ATR window.
   * The current observation is part of the window by design. A zero-variance
   * window has z=0 because no standardized deviation is defined within it and
   * there is no relative ATR expansion to add to EVA.
   */
  private static calculateZScore(data: number[], currentValue: number): number {
    if (data.length === 0) return 0;

    // Welford accumulation reduces cancellation versus sum(x^2)-mean^2.
    let mean = 0;
    let sumSquaredDeviations = 0;
    let count = 0;

    for (const value of data) {
      count += 1;
      const delta = value - mean;
      mean += delta / count;
      const deltaAfterMean = value - mean;
      sumSquaredDeviations += delta * deltaAfterMean;
    }

    const variance = sumSquaredDeviations / count; // población (ddof = 0)
    const standardDeviation = Math.sqrt(Math.max(0, variance));
    if (standardDeviation === 0) return 0;

    const zScore = (currentValue - mean) / standardDeviation;
    if (!Number.isFinite(zScore)) {
      throw new Error('MarketEfficiencyEngineV1 produced a non-finite ATR z-score');
    }
    return zScore;
  }

  /**
   * Sevcik waveform fractal-dimension estimator.
   * Closes are linearly normalized into a unit square (time, price).
   * D = 1 + ln(L) / ln(2 * (N - 1)), where L is normalized polyline length.
   * A constant series is a horizontal line and therefore returns D = 1.
   */
  private static calculateSevcikFractalDimension(closes: number[]): number {
    const pointCount = closes.length;
    const intervals = pointCount - 1;
    if (intervals < 1) {
      throw new Error('Fractal dimension requires at least two close observations');
    }

    let minClose = Number.POSITIVE_INFINITY;
    let maxClose = Number.NEGATIVE_INFINITY;
    for (const close of closes) {
      if (close < minClose) minClose = close;
      if (close > maxClose) maxClose = close;
    }

    const priceRange = maxClose - minClose;
    if (priceRange === 0) return 1;
    if (!Number.isFinite(priceRange) || priceRange < 0) {
      throw new Error('Invalid close range for fractal-dimension calculation');
    }

    const normalizedTimeStep = 1 / intervals;
    let curveLength = 0;

    for (let i = 1; i < pointCount; i++) {
      const normalizedPriceChange = (closes[i] - closes[i - 1]) / priceRange;
      curveLength += Math.hypot(normalizedTimeStep, normalizedPriceChange);
    }

    if (!Number.isFinite(curveLength) || curveLength < 1) {
      throw new Error('Invalid normalized curve length in fractal-dimension calculation');
    }

    const denominator = Math.log(2 * intervals);
    const dimension = 1 + Math.log(curveLength) / denominator;

    if (!Number.isFinite(dimension) || dimension < 1 - 1e-12 || dimension > 2 + 1e-12) {
      throw new Error('Sevcik fractal-dimension result is outside its theoretical range [1, 2]');
    }

    // Clamp only floating-point boundary noise, not substantive estimator output.
    return clamp(dimension, 1, 2);
  }

  /**
   * Validates the complete input used by process().
   * ATR is non-negative (zero is valid for a genuinely flat series); current
   * price/ATR values are never fabricated or silently replaced.
   */
  private static validateInput(input: MarketEfficiencyInput): number {
    if (input === null || typeof input !== 'object') {
      throw new Error('MarketEfficiencyEngineV1 input must be an object');
    }

    const { highs, lows, closes, atr } = input;
    const period = input.window_period ?? 20;

    if (!Array.isArray(highs) || !Array.isArray(lows) ||
        !Array.isArray(closes) || !Array.isArray(atr)) {
      throw new Error('MarketEfficiencyEngineV1 requires highs, lows, closes and atr arrays');
    }

    const length = closes.length;
    if (highs.length !== length || lows.length !== length || atr.length !== length) {
      throw new Error('MarketEfficiencyEngineV1 input arrays must have identical lengths');
    }

    if (!Number.isSafeInteger(period) || period < 2) {
      throw new Error('window_period must be an integer >= 2');
    }

    if (length < period + 1) {
      throw new Error(`Insufficient observations: ${period + 1} required for ${period} intervals`);
    }

    // Validar valores solo dentro de la ventana consumida; observaciones
    // anteriores que no participan en este cálculo no deben bloquearlo.
    const validationStart = length - (period + 1);
    for (let i = validationStart; i < length; i++) {
      const high = highs[i];
      const low = lows[i];
      const close = closes[i];
      const atrValue = atr[i];

      if (!isFiniteNumber(high) || !isFiniteNumber(low) ||
          !isFiniteNumber(close) || !isFiniteNumber(atrValue)) {
        throw new Error(`Non-finite or missing numeric input at index ${i}`);
      }
      if (high < low) {
        throw new Error(`high is below low at index ${i}`);
      }
      if (close < low || close > high) {
        throw new Error(`close is outside [low, high] at index ${i}`);
      }
      if (atrValue < 0) {
        throw new Error(`ATR must be non-negative at index ${i}`);
      }
    }

    return period;
  }

  static process(input: MarketEfficiencyInput): MarketEfficiencyOutput {
    const windowPeriod = this.validateInput(input);
    const { closes, atr } = input;

    // P intervalos = P+1 observaciones. La observación actual está incluida.
    const startIdx = closes.length - (windowPeriod + 1);
    const windowCloses = closes.slice(startIdx);
    const windowATR = atr.slice(startIdx);

    const currentClose = windowCloses[windowCloses.length - 1];
    const pastClose = windowCloses[0];
    const currentATR = windowATR[windowATR.length - 1];

    // 1. KAUFMAN EFFICIENCY RATIO: magnitud del desplazamiento neto / recorrido.
    const netChange = Math.abs(currentClose - pastClose);
    let totalAbsolutePath = 0;
    for (let i = 1; i < windowCloses.length; i++) {
      totalAbsolutePath += Math.abs(windowCloses[i] - windowCloses[i - 1]);
    }

    if (!Number.isFinite(netChange) || !Number.isFinite(totalAbsolutePath)) {
      throw new Error('Non-finite price displacement in efficiency-ratio calculation');
    }

    // Por desigualdad triangular, ER pertenece a [0,1]. clamp solo protege
    // frente a pequeñas desviaciones de coma flotante.
    const efficiency_ratio = totalAbsolutePath === 0
      ? 0
      : clamp(netChange / totalAbsolutePath, 0, 1);
    const noise_index = 1 - efficiency_ratio;

    // 2. FRACTAL DIMENSION: estimador de Sevcik sobre la trayectoria de cierres.
    // High/low se mantienen en la entrada para verificar integridad OHLC.
    const fractal_dimension = this.calculateSevcikFractalDimension(windowCloses);

    // 3. DIRECTIONAL CONSISTENCY SCORE (DCS).
    // Se conserva la semántica de la métrica original: longitud de la racha
    // consecutiva más reciente, con signo, como proporción de TODOS los
    // intervalos de la ventana. Una vela plana o una vela en sentido contrario
    // termina la racha. No es una confirmación de entrada de 3 velas.
    let consecutiveBullish = 0;
    let consecutiveBearish = 0;

    for (let i = windowCloses.length - 1; i > 0; i--) {
      const current = windowCloses[i];
      const previous = windowCloses[i - 1];

      if (current > previous) {
        if (consecutiveBearish > 0) break;
        consecutiveBullish += 1;
      } else if (current < previous) {
        if (consecutiveBullish > 0) break;
        consecutiveBearish += 1;
      } else {
        break;
      }
    }

    const dcsRaw = consecutiveBullish > 0
      ? consecutiveBullish / windowPeriod
      : consecutiveBearish > 0
        ? -(consecutiveBearish / windowPeriod)
        : 0;
    const directional_consistency_score = clamp(dcsRaw, -1, 1);

    // 4. TREND QUALITY INDEX: se conserva íntegra la fórmula original.
    // noise_index = 1 - efficiency_ratio; ambas variables no son independientes.
    const tqi_adjusted =
      (efficiency_ratio * 0.5) +
      (Math.abs(directional_consistency_score) * 0.3) -
      (noise_index * 0.2);
    const trend_quality_index = Math.tanh(tqi_adjusted);

    // 5. CLASIFICADOR: mismos umbrales originales, con cobertura completa.
    // ER > 0.7 pero TQI <= 0.5 era una rama sin clasificar que caía por defecto
    // en CHOPPY MARKET. Se asigna WEAK TREND: ER sigue indicando desplazamiento
    // eficiente, aunque el score compuesto no alcance el umbral fuerte.
    let regime_state: MarketEfficiencyRegime;

    if (fractal_dimension > 1.5 && efficiency_ratio < 0.3) {
      regime_state = 'HIGH NOISE EXTREME';
    } else if (efficiency_ratio > 0.7 && trend_quality_index > 0.5) {
      regime_state = 'STRONG TREND';
    } else if (efficiency_ratio >= 0.4) {
      regime_state = 'WEAK TREND';
    } else {
      regime_state = 'CHOPPY MARKET';
    }

    // 6. EFFICIENCY VOLATILITY ADJUSTMENT (EVA).
    // Se conserva la fórmula original para no cambiar su semántica:
    // EVA = ER / max(0.1, 1 + z_ATR), limitado a [0,1].
    // El piso 0.1 puede amplificar ER y hacer que EVA se sature en 1 cuando
    // z_ATR es suficientemente negativo. Es una limitación heurística que
    // requiere validación/calibración con series; no se sustituye sin evidencia
    // sobre la intención exacta de EVA.
    const z_atr = this.calculateZScore(windowATR, currentATR);
    const denominator = Math.max(0.1, 1 + z_atr);
    const eva_score = clamp(efficiency_ratio / denominator, 0, 1);

    const outputValues = [
      efficiency_ratio,
      noise_index,
      fractal_dimension,
      directional_consistency_score,
      trend_quality_index,
      eva_score,
    ];
    if (!outputValues.every(Number.isFinite)) {
      throw new Error('MarketEfficiencyEngineV1 produced a non-finite output');
    }

    return {
      efficiency_ratio,
      noise_index,
      fractal_dimension,
      directional_consistency_score,
      trend_quality_index,
      regime_state,
      eva_score,
    };
  }
}
