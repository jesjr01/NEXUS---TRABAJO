import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// [ADAPTACIÓN NUEVA CAPA 1 — 2026-10-15]
// ----------------------------------------------------------------------------
// Cambio en el ATR de entrada:
//   ANTES: d.atr = TR-1 (fabricado inline por TradingPipeline)
//   AHORA: d.atr = Wilder SMMA (14) calculado por ContextAdaptationEngineV3
//
// IMPACTO CRÍTICO EN ESTE MOTOR:
//   Este motor usa ATR en 8 umbrales diferentes. Todos expresados como
//   múltiplos de ATR (0.3, 0.5, 1.0). Con Wilder SMMA la escala del ATR
//   cambia → los múltiplos pueden requerir recalibración.
//
// Umbrales marcados [FASE 7] requieren recalibración con datos reales de Caja Negra.
//
// Matiz del motor: intacto. Fórmulas: intactas. Solo cambia el input ATR.
// ============================================================================

export interface FibonacciRoundInput {
  highs: number[];
  lows: number[];
  closes: number[];
  atr: number[];
  lookback_window?: number;
}

export interface FibonacciRoundOutput {
  fib_levels: number[];
  extension_levels: number[];
  nearest_fib_level: number;
  nearest_round_level: number;
  confluence_detected: boolean;
  zone_strength: number;
  distance_to_zone: number;
  in_reaction_zone: boolean;
  zone_type: 'premium' | 'discount' | 'neutral';
}

export class FibonacciRoundEngineV2 implements IModel {
  id = 'math_basic_fibonacci_round_v2';
  name = 'Fibonacci / Round Levels Engine V2 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'structure' };
  parameters = {
    lookback_window: 100
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length < this.parameters.lookback_window) return null;

    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    // Fallback eliminado. Si falta, V3 aborta el ciclo por Tolerancia Cero.
    const atr = data.map(d => d.atr);

    const input: FibonacciRoundInput = {
      highs,
      lows,
      closes,
      atr,
      lookback_window: this.parameters.lookback_window
    };

    try {
      const output = FibonacciRoundEngineV2.process(input);

      let confidence = 0;
      if (output.in_reaction_zone) {
        confidence = output.zone_strength * 100;
      }

      return {
        direction: 'LATERAL',
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.zone_strength,
        metadata: {
          ...output,
          model_type: 'math_basic_fibonacci_round_v2'
        }
      };
    } catch (error) {
      console.error("Error in FibonacciRoundEngineV2 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  private static getRoundStep(price: number): number {
    if (price < 2) return 0.0050;
    if (price < 200) return 0.5;
    if (price < 20000) return 50;
    return 500;
  }

  private static sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
  }

  static process(input: FibonacciRoundInput): FibonacciRoundOutput {
    const { highs, lows, closes, atr, lookback_window = 100 } = input;

    const len = closes.length;
    if (len < lookback_window) {
      throw new Error("Not enough data for FibonacciRoundEngineV2");
    }

    const currentIdx = len - 1;
    const currentPrice = closes[currentIdx];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3. NO fabricado inline.
    const currentATR = atr[currentIdx];

    // 1. Detección de Swing Real
    let swingHigh = -Infinity;
    let swingLow = Infinity;
    let highIdx = -1;
    let lowIdx = -1;

    const startIdx = Math.max(0, currentIdx - lookback_window);
    for (let i = startIdx; i <= currentIdx; i++) {
      if (highs[i] > swingHigh) {
        swingHigh = highs[i];
        highIdx = i;
      }
      if (lows[i] < swingLow) {
        swingLow = lows[i];
        lowIdx = i;
      }
    }

    const range = swingHigh - swingLow;
    if (range === 0) {
      return this.getEmptyOutput(currentPrice);
    }

    const isBullishSwing = lowIdx < highIdx;

    // 2. Niveles Fibonacci Clave
    const fibRatios = [0.236, 0.382, 0.5, 0.618, 0.786];
    const fib_levels: number[] = [];

    if (isBullishSwing) {
      for (const ratio of fibRatios) {
        fib_levels.push(swingHigh - ratio * range);
      }
    } else {
      for (const ratio of fibRatios) {
        fib_levels.push(swingLow + ratio * range);
      }
    }

    // 3. Extensiones
    const extRatios = [0.272, 0.618, 1.0];
    const extension_levels: number[] = [];

    if (isBullishSwing) {
      for (const ratio of extRatios) {
        extension_levels.push(swingHigh + ratio * range);
      }
    } else {
      for (const ratio of extRatios) {
        extension_levels.push(swingLow - ratio * range);
      }
    }

    // 4. Round Numbers
    const step = this.getRoundStep(currentPrice);
    const nearest_round_level = Math.round(currentPrice / step) * step;

    let nearest_fib_level = fib_levels[0];
    let minFibDist = Math.abs(currentPrice - fib_levels[0]);

    for (let i = 1; i < fib_levels.length; i++) {
      const dist = Math.abs(currentPrice - fib_levels[i]);
      if (dist < minFibDist) {
        minFibDist = dist;
        nearest_fib_level = fib_levels[i];
      }
    }

    // 5. Confluencia Institucional
    // [FASE 7] Umbral `ATR × 0.3` requiere recalibración con Wilder SMMA.
    const confluenceDist = Math.abs(nearest_fib_level - nearest_round_level);
    const confluence_detected = confluenceDist < currentATR * 0.3;

    // 6. Distancia Normalizada
    const activeLevel = confluence_detected ? (nearest_fib_level + nearest_round_level) / 2 : nearest_fib_level;
    // [FASE 7] La distancia normalizada cambia de escala con Wilder SMMA.
    const distance_to_zone = (currentPrice - activeLevel) / currentATR;

    // 8. Zona Activa
    // [FASE 7] Umbral `ATR × 0.5` requiere recalibración.
    const in_reaction_zone = Math.abs(currentPrice - activeLevel) < currentATR * 0.5;

    // 7. Zone Strength Score
    // [FASE 7] Umbrales `ATR × 0.5` y `ATR × 1.0` requieren recalibración.
    let fibWeight = 0;
    if (Math.abs(currentPrice - nearest_fib_level) < currentATR * 0.5) fibWeight = 1;
    else if (Math.abs(currentPrice - nearest_fib_level) < currentATR) fibWeight = 0.5;

    let roundWeight = 0;
    if (Math.abs(currentPrice - nearest_round_level) < currentATR * 0.5) roundWeight = 1;
    else if (Math.abs(currentPrice - nearest_round_level) < currentATR) roundWeight = 0.5;

    const confluenceWeight = confluence_detected ? 1 : 0;

    const rawScore = (fibWeight * 0.5) + (roundWeight * 0.3) + (confluenceWeight * 0.2);
    const zone_strength = this.sigmoid((rawScore - 0.5) * 10);

    // 9. Zone Type (Premium / Discount / Neutral)
    // [FASE 7] Umbral `midPoint ± ATR × 1.0` requiere recalibración.
    let zone_type: 'premium' | 'discount' | 'neutral' = 'neutral';
    const midPoint = swingLow + range * 0.5;

    if (currentPrice > midPoint + currentATR) {
      zone_type = 'premium';
    } else if (currentPrice < midPoint - currentATR) {
      zone_type = 'discount';
    }

    return {
      fib_levels,
      extension_levels,
      nearest_fib_level,
      nearest_round_level,
      confluence_detected,
      zone_strength,
      distance_to_zone,
      in_reaction_zone,
      zone_type
    };
  }

  private static getEmptyOutput(price: number): FibonacciRoundOutput {
    return {
      fib_levels: [],
      extension_levels: [],
      nearest_fib_level: price,
      nearest_round_level: price,
      confluence_detected: false,
      zone_strength: 0,
      distance_to_zone: 0,
      in_reaction_zone: false,
      zone_type: 'neutral'
    };
  }
}