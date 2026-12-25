import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// [ADAPTACIÓN NUEVA CAPA 1 — 2026-10-15]
// ----------------------------------------------------------------------------
// CAMBIO ESTRUCTURAL EN ESTE MOTOR:
//   ANTES: El motor recalculaba TR + ATR (EMA de TR) internamente.
//   AHORA: Consume `d.atr` (Wilder SMMA 14) inyectado por ContextAdaptationEngineV3.
//
// MOTIVO:
//   El informe CAPA1 documentó este motor como uno de los 4 que recalculaban
//   TR internamente, generando fórmulas paralelas de ATR en el sistema.
//   Con la nueva Capa 1 que emite `d.atr` unificado, este motor debe dejar
//   de recalcular y consumir la fuente única.
//
// IMPACTO EN ESTE MOTOR:
//   - `atr[]` ahora viene de `d.atr` (Wilder SMMA) en lugar de EMA(TR, 14) interno.
//   - `atrSma = SMA(atr, 50)` sigue calculándose internamente (no lo provee V3).
//   - `volatilityRatio`, `expansion_score`, `acceleration` cambian de escala
//     numérica (Wilder SMMA ≠ EMA(TR, 14)). Umbrales [FASE 7].
//   - `efficiency` sigue usando `tr[]` interno (no es ATR, es TR por vela).
//     Se conserva el cálculo interno de TR solo para este uso.
//
// DEUDA TÉCNICA:
//   - Emite `atrArray` (array completo). Posiblemente no consumido por clústeres.
//     Revisar en fase de limpieza.
//
// Umbrales marcados [FASE 7] requieren recalibración con datos reales.
//
// Matiz del motor: intacto. Fórmulas: intactas. Solo cambia la fuente del ATR.
// ============================================================================

export interface VolatilityBaseInput {
  highs: number[];
  lows: number[];
  closes: number[];
  atr: number[];           // [NUEVO] ATR unificado inyectado por V3
  tr: number[];            // [NUEVO] TR por vela (necesario para `efficiency`)
  atr_period?: number;
  sma_period?: number;
  efficiency_period?: number;
  cluster_window?: number;
}

export interface VolatilityBaseOutput {
  atr: number;
  volatility_regime: 'high' | 'normal' | 'low';
  volatility_score: number;
  expansion_score: number;
  acceleration: number;
  efficiency: number;
  clustering: number;
  volatility_state: 'expanding' | 'contracting' | 'stable';
  atrArray?: number[];
}

export class VolatilityBaseEngineV2 implements IModel {
  id = 'math_basic_volatility_base_v2';
  name = 'Volatility Base Engine V2 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volatility' };
  parameters = {
    atr_period: 14,
    sma_period: 50,
    efficiency_period: 14,
    cluster_window: 20
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    const requiredLen = Math.max(
      this.parameters.atr_period,
      this.parameters.sma_period,
      this.parameters.efficiency_period,
      this.parameters.cluster_window
    ) + 2;

    if (!data || data.length < requiredLen) return null;

    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);

    // [NUEVA CAPA 1] `d.atr` = Wilder SMMA inyectado por V3. Fuente única.
    const atr = data.map(d => d.atr);

    // [NUEVA CAPA 1] `tr[]` se conserva INTERNAMENTE porque `efficiency` lo necesita
    // por vela (no es un ATR suavizado, es el TR crudo de cada vela).
    const tr: number[] = [highs[0] - lows[0]];
    for (let i = 1; i < closes.length; i++) {
      const hl = highs[i] - lows[i];
      const hc = Math.abs(highs[i] - closes[i - 1]);
      const lc = Math.abs(lows[i] - closes[i - 1]);
      tr.push(Math.max(hl, hc, lc));
    }

    const input: VolatilityBaseInput = {
      highs,
      lows,
      closes,
      atr,
      tr,
      atr_period: this.parameters.atr_period,
      sma_period: this.parameters.sma_period,
      efficiency_period: this.parameters.efficiency_period,
      cluster_window: this.parameters.cluster_window
    };

    try {
      const output = VolatilityBaseEngineV2.process(input);

      let confidence = Math.abs(output.volatility_score) * 100;
      confidence = confidence * 0.7 + (output.efficiency * 100) * 0.3;

      return {
        direction: 'LATERAL',
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.volatility_score,
        metadata: {
          ...output,
          model_type: 'math_basic_volatility_base_v2'
        }
      };
    } catch (error) {
      console.error("Error in VolatilityBaseEngineV2 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  private static calculateSMA(data: number[], period: number): number[] {
    const sma: number[] = [];
    for (let i = 0; i < data.length; i++) {
      if (i < period - 1) {
        sma.push(data[i]);
        continue;
      }
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += data[i - j];
      }
      sma.push(sum / period);
    }
    return sma;
  }

  private static calculateVariance(data: number[], window: number): number[] {
    const variance: number[] = [];
    for (let i = 0; i < data.length; i++) {
      if (i < window - 1) {
        variance.push(0);
        continue;
      }
      let sum = 0;
      for (let j = 0; j < window; j++) {
        sum += data[i - j];
      }
      const mean = sum / window;
      let sumSq = 0;
      for (let j = 0; j < window; j++) {
        sumSq += Math.pow(data[i - j] - mean, 2);
      }
      variance.push(sumSq / window);
    }
    return variance;
  }

  static process(input: VolatilityBaseInput): VolatilityBaseOutput {
    const {
      highs,
      lows,
      closes,
      atr,
      tr,
      sma_period = 50,
      efficiency_period = 14,
      cluster_window = 20
    } = input;

    const len = closes.length;

    // [NUEVA CAPA 1] `atr[]` viene de V3 (Wilder SMMA). NO se recalcula internamente.
    // [NUEVA CAPA 1] `tr[]` sigue siendo interno (necesario para `efficiency`).

    // 1. ATR SMA — calculada sobre el ATR inyectado por V3
    // [FASE 7] `SMA(atr, 50)` ahora se calcula sobre Wilder SMMA.
    //          La distribución de la SMA cambia respecto a EMA(TR,14) original.
    const atrSma = this.calculateSMA(atr, sma_period);

    const currentIdx = len - 1;
    const currentATR = atr[currentIdx];
    const prevATR = atr[currentIdx - 1];
    const prev2ATR = atr[currentIdx - 2];

    const currentATRSma = atrSma[currentIdx];

    // [FASE 7] `volatilityRatio = ATR / SMA(ATR, 50)`. Wilder SMMA cambia escala.
    const volatilityRatio = currentATR / (currentATRSma || 0.0001);

    // [FASE 7] Umbrales `> 1.2` y `< 0.8` calibrados sobre EMA(TR, 14).
    //          Wilder SMMA cambia la distribución → recalibrar.
    let volatility_regime: 'high' | 'normal' | 'low' = 'normal';
    if (volatilityRatio > 1.2) volatility_regime = 'high';
    else if (volatilityRatio < 0.8) volatility_regime = 'low';

    // 4. Expansión / Contracción
    // [FASE 7] `expansion_score = ΔATR / ATR`. Wilder SMMA cambia escala.
    const volatilityExpansion = currentATR - prevATR;
    const expansion_score = volatilityExpansion / (currentATR || 0.0001);

    // 5. Volatility Pressure (Acceleration)
    // [FASE 7] `acceleration = Δ²ATR`. Wilder SMMA cambia escala.
    const acceleration = (currentATR - prevATR) - (prevATR - prev2ATR);

    // 6. Range Efficiency
    // [NOTA] Usa `tr[]` interno (TR por vela), no el ATR suavizado. Sin cambio.
    const netMove = Math.abs(closes[currentIdx] - closes[currentIdx - efficiency_period]);
    let totalRange = 0;
    for (let i = 0; i < efficiency_period; i++) {
      totalRange += tr[currentIdx - i];
    }
    const efficiency = totalRange === 0 ? 0 : netMove / totalRange;

    // 7. Volatility Clustering
    // [FASE 7] `var(atr, 20)`. Wilder SMMA cambia escala → recalibrar.
    const varianceArr = this.calculateVariance(atr, cluster_window);
    const clustering = varianceArr[currentIdx];

    // 8. Normalización Final
    // [FASE 7] `rawScore` incluye `acceleration / currentATR × 0.1`.
    //          Wilder SMMA cambia escala → revisar pesos.
    const w1 = 0.4, w2 = 0.3, w3 = 0.1, w4 = 0.2;
    const normRatio = volatilityRatio - 1;
    const rawScore = (w1 * normRatio) + (w2 * expansion_score) + (w3 * (acceleration / currentATR)) + (w4 * efficiency);
    const volatility_score = Math.tanh(rawScore);

    // 9. Volatility State
    // [FASE 7] Umbrales `> 0.05` y `< -0.05` calibrados sobre EMA(TR, 14).
    //          Wilder SMMA cambia escala → recalibrar.
    let volatility_state: 'expanding' | 'contracting' | 'stable' = 'stable';
    if (expansion_score > 0.05) volatility_state = 'expanding';
    else if (expansion_score < -0.05) volatility_state = 'contracting';

    return {
      atr: currentATR,
      volatility_regime,
      volatility_score,
      expansion_score,
      acceleration,
      efficiency,
      clustering,
      volatility_state,
      // [DEUDA TÉCNICA] Array completo de ATR. Posiblemente no consumido.
      // Revisar en fase de limpieza.
      atrArray: atr
    };
  }
}