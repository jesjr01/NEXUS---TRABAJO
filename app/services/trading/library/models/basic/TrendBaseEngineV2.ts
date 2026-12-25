import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// MOTOR: TrendBaseEngineV2
// ID: math_basic_trend_base_v2 | Capa: C2 | Versión: 2.2.0
//
// IDENTIDAD MATEMÁTICA PRESERVADA
// - Calcula EMA rápida, media y lenta.
// - Clasifica la alineación de esas tres EMA.
// - Calcula sus cambios de una observación, normalizados por ATR actual.
// - Combina las pendientes en un score firmado y acotado.
// - Mide la persistencia de la clasificación de alineación actual.
//
// INDEPENDENCIA
// Este motor no recibe ni utiliza temporalidad, estrategia, instrumento,
// régimen estratégico ni instrucciones de consumidores. Cada ejecución
// procesa exclusivamente la serie que recibe.
//
// CAMBIOS 2.2.0
// 1. Conservada la inicialización EMA por primer cierre: es una convención
//    válida (también utilizada por TradingView), no un error matemático.
// 2. Conservada la ventana de 100 observaciones de predict(): es un número
//    de barras, no una referencia a minutos/horas ni una especialización TF.
// 3. Validación de series, longitudes, valores, ATR y parámetros.
// 4. Consistencia calculada únicamente cuando existe la ventana completa y
//    con denominador exactamente igual al número de barras evaluadas.
// 5. Conservadas las fórmulas, pesos, etiquetas y campos existentes del motor.
//
// NOTAS DE INTERPRETACIÓN MATEMÁTICA
// - `range` conserva la definición operativa original: EMA no ordenadas en
//   disposición estrictamente alcista ni estrictamente bajista. Por sí sola,
//   esta condición no demuestra un régimen lateral estadístico.
// - `trend_strength` es un score heurístico firmado, no una probabilidad.
// - `confidence` es el score heurístico heredado del adaptador IModel; no es
//   una probabilidad calibrada ni modifica las magnitudes de metadata.
// - Los pesos 0.5/0.3/0.2 se conservan; son coeficientes heurísticos, no una
//   constante matemática universal.
// ============================================================================

export interface TrendBaseInput {
  closes: number[];
  atr: number[];
  fast_period?: number;
  mid_period?: number;
  slow_period?: number;
  consistency_window?: number;
}

export interface TrendBaseOutput {
  trend_direction: 'bullish' | 'bearish' | 'range';
  trend_strength: number;
  slope_fast: number;
  slope_mid: number;
  slope_slow: number;
  compression_score: number;       // Conservado por compatibilidad.
  distance_from_trend: number;      // Conservado por compatibilidad.
  trend_consistency: number;
}

export class TrendBaseEngineV2 implements IModel {
  id = 'math_basic_trend_base_v2';
  name = 'Trend Base Engine V2';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.2.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'trend' };

  parameters = {
    fast_period: 9,
    mid_period: 21,
    slow_period: 50,
    consistency_window: 10,
  };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data)) return null;

    try {
      const { fast_period, mid_period, slow_period, consistency_window } = this.parameters;
      const minimumRequired = TrendBaseEngineV2.getMinimumRequiredBars(
        fast_period,
        mid_period,
        slow_period,
        consistency_window,
      );

      if (data.length < minimumRequired) return null;

      // Procesa el array completo recibido desde el router
      const recentData = data;
      const closes: number[] = new Array(recentData.length);
      const atr: number[] = new Array(recentData.length);

      for (let i = 0; i < recentData.length; i++) {
        const candle = recentData[i];
        if (candle === null || typeof candle !== 'object') return null;
        closes[i] = candle.close;
        atr[i] = candle.atr;
      }

      const output = TrendBaseEngineV2.process({
        closes,
        atr,
        fast_period,
        mid_period,
        slow_period,
        consistency_window,
      });

      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
      switch (output.trend_direction) {
        case 'bullish':
          direction = 'ALCISTA';
          break;
        case 'bearish':
          direction = 'BAJISTA';
          break;
        default:
          direction = 'LATERAL';
      }

      // Compatibilidad con el contrato genérico IModel.
      // Este valor es heurístico y no representa una probabilidad calibrada.
      const strengthFactor = Math.abs(output.trend_strength);
      const consistencyFactor = output.trend_consistency;
      let confidence = direction === 'LATERAL'
        ? (1 - strengthFactor) * 100
        : ((strengthFactor * 0.6) + (consistencyFactor * 0.4)) * 100;

      confidence = Math.max(0, Math.min(100, confidence));

      return {
        direction,
        confidence,
        value: output.trend_strength,
        metadata: {
          trend_direction: output.trend_direction,
          trend_strength: output.trend_strength,
          slope_fast: output.slope_fast,
          slope_mid: output.slope_mid,
          slope_slow: output.slope_slow,
          trend_consistency: output.trend_consistency,
          compression_score: output.compression_score,
          distance_from_trend: output.distance_from_trend,
          model_type: 'math_basic_trend_base_v2',
        },
      };
    } catch (error) {
      console.error('Error in TrendBaseEngineV2.predict:', error);
      return null;
    }
  }

  update(_newData: any): void {}
  release(): void {}

  private static getMinimumRequiredBars(
    fastPeriod: number,
    midPeriod: number,
    slowPeriod: number,
    consistencyWindow: number,
  ): number {
    if (
      !Number.isSafeInteger(fastPeriod) ||
      !Number.isSafeInteger(midPeriod) ||
      !Number.isSafeInteger(slowPeriod) ||
      !Number.isSafeInteger(consistencyWindow) ||
      fastPeriod < 1 ||
      midPeriod <= fastPeriod ||
      slowPeriod <= midPeriod ||
      consistencyWindow < 1
    ) {
      throw new Error('Invalid TrendBaseEngineV2 parameters');
    }

    // Con inicialización por primer cierre, la EMA existe desde el primer dato.
    // Se requieren slowPeriod + 1 para la pendiente (actual y anterior),
    // y consistencyWindow observaciones completas para la consistencia.
    return Math.max(slowPeriod + 1, consistencyWindow);
  }

  private static calculateEMA(data: number[], period: number): number[] {
    const ema = new Array<number>(data.length);
    const alpha = 2 / (period + 1);

    // Se conserva la convención original de inicializar con el primer cierre.
    // Esta es una convención EMA válida; no se sustituye por SMA porque eso
    // cambiaría la semilla y los valores históricos sin existir un error aquí.
    let currentEMA = data[0];
    ema[0] = currentEMA;

    for (let i = 1; i < data.length; i++) {
      currentEMA = (data[i] - currentEMA) * alpha + currentEMA;
      if (!Number.isFinite(currentEMA)) {
        throw new Error(`Non-finite EMA value for period ${period} at index ${i}`);
      }
      ema[i] = currentEMA;
    }

    return ema;
  }

  private static classifyAlignment(
    fast: number,
    mid: number,
    slow: number,
  ): 'bullish' | 'bearish' | 'range' {
    if (fast > mid && mid > slow) return 'bullish';
    if (fast < mid && mid < slow) return 'bearish';
    return 'range';
  }

  static process(input: TrendBaseInput): TrendBaseOutput {
    if (input === null || typeof input !== 'object') {
      throw new Error('TrendBaseEngineV2 input must be an object');
    }

    const {
      closes,
      atr,
      fast_period = 9,
      mid_period = 21,
      slow_period = 50,
      consistency_window = 10,
    } = input;

    if (!Array.isArray(closes) || !Array.isArray(atr)) {
      throw new Error('closes and atr must be arrays');
    }
    if (closes.length !== atr.length) {
      throw new Error('closes and atr must have identical lengths');
    }

    const minimumRequired = TrendBaseEngineV2.getMinimumRequiredBars(
      fast_period,
      mid_period,
      slow_period,
      consistency_window,
    );
    if (closes.length < minimumRequired) {
      throw new Error(
        `Insufficient data: requires at least ${minimumRequired} bars, received ${closes.length}`,
      );
    }

    for (let i = 0; i < closes.length; i++) {
      if (!Number.isFinite(closes[i])) {
        throw new Error(`Invalid close at index ${i}`);
      }
      if (!Number.isFinite(atr[i]) || atr[i] < 0) {
        throw new Error(`Invalid ATR at index ${i}`);
      }
    }

    const currentIdx = closes.length - 1;
    const currentClose = closes[currentIdx];
    const currentATR = atr[currentIdx];

    // Las magnitudes normalizadas requieren ATR estrictamente positivo.
    if (!(currentATR > 0)) {
      throw new Error('Current ATR must be finite and greater than zero');
    }

    const fastEMA = this.calculateEMA(closes, fast_period);
    const midEMA = this.calculateEMA(closes, mid_period);
    const slowEMA = this.calculateEMA(closes, slow_period);

    const currentFast = fastEMA[currentIdx];
    const currentMid = midEMA[currentIdx];
    const currentSlow = slowEMA[currentIdx];
    const pastFast = fastEMA[currentIdx - 1];
    const pastMid = midEMA[currentIdx - 1];
    const pastSlow = slowEMA[currentIdx - 1];

    const requiredValues = [
      currentFast,
      currentMid,
      currentSlow,
      pastFast,
      pastMid,
      pastSlow,
    ];
    if (!requiredValues.every(Number.isFinite)) {
      throw new Error('EMA values are not sufficiently initialized');
    }

    const trend_direction = this.classifyAlignment(
      currentFast,
      currentMid,
      currentSlow,
    );

    // Diferencia de una observación, normalizada por el ATR de la observación actual.
    const slope_fast = (currentFast - pastFast) / currentATR;
    const slope_mid = (currentMid - pastMid) / currentATR;
    const slope_slow = (currentSlow - pastSlow) / currentATR;

    // Se preserva la combinación original: coeficientes 0.5 / 0.3 / 0.2.
    const rawTrendStrength =
      (slope_fast * 0.5) +
      (slope_mid * 0.3) +
      (slope_slow * 0.2);
    const trend_strength = Math.tanh(rawTrendStrength);

    // Ratios originales conservados; ambos requieren ATR actual > 0.
    const compression_score = Math.abs(currentFast - currentSlow) / currentATR;
    const distance_from_trend = (currentClose - currentSlow) / currentATR;

    // Persistencia de la clasificación de alineación actual en una ventana completa.
    const startIdx = currentIdx - consistency_window + 1;
    let consistentBars = 0;

    for (let i = startIdx; i <= currentIdx; i++) {
      const barDirection = this.classifyAlignment(
        fastEMA[i],
        midEMA[i],
        slowEMA[i],
      );
      if (barDirection === trend_direction) consistentBars++;
    }

    const trend_consistency = consistentBars / consistency_window;

    const outputValues = [
      trend_strength,
      slope_fast,
      slope_mid,
      slope_slow,
      compression_score,
      distance_from_trend,
      trend_consistency,
    ];
    if (!outputValues.every(Number.isFinite)) {
      throw new Error('TrendBaseEngineV2 produced a non-finite output');
    }

    return {
      trend_direction,
      trend_strength,
      slope_fast,
      slope_mid,
      slope_slow,
      compression_score,
      distance_from_trend,
      trend_consistency,
    };
  }
}
