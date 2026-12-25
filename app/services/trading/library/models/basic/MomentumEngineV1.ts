import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// MOTOR: MomentumEngineV1
// ID: math_basic_momentum_v1 | Capa: C2 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (4 fixes):
//
//   [FIX 1] Guard de `d.atr` undefined → fail-fast.
//     ANTES: roc_normalized, slope_normalized, momentum_acceleration = NaN
//            si atr[currentIdx] era undefined. Todo el score roto.
//     AHORA: return null inmediato.
//
//   [FIX 2] Clamps `±3` DOCUMENTADOS para BLOQUE 4.
//     Los clamps asumen escala TR-1. Wilder SMMA cambia la escala de
//     roc_normalized, slope_normalized y momentum_acceleration.
//     Recalibrar en BLOQUE 4 post-Wilder SMMA.
//
//   [FIX 3] `direction`, `confidence`, `value` raíz — @deprecated (BLOQUE 5).
//     Nadie los consume (header del motor lo indica: "Su output no alimenta
//     clústeres documentados").
//
//   [FIX 4] Algoritmo de divergencia — DOCUMENTADO.
//     Usa comparación de mitades (reciente vs anterior) para detectar
//     divergencias. Es una aproximación simplificada. La industria usa
//     pivotes confirmados (PyPI rsi-divergence-detector). No es bug,
//     es deuda metodológica menor.
//
// REPARACIONES PREVIAS PRESERVADAS:
//   - 2026-10-15: Adaptación a Wilder SMMA desde V3.
//
// CONTRATO DE SALIDA — PRESERVADO (6 campos):
//   ✅ rsi_normalized             — (RSI - 50) / 50, [-1, +1]
//   ✅ roc_normalized             — ROC / ATR, escala Wilder
//   ✅ slope_normalized           — slope / ATR, escala Wilder
//   ✅ momentum_acceleration      — ΔROC / ATR, escala Wilder
//   ✅ divergence_type            — 'bullish' | 'bearish' | 'none'
//   ✅ momentum_strength_score    — tanh(score_raw × 2), [-1, +1]
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction                  — @deprecated (BLOQUE 5)
//   ⚠️ confidence                 — @deprecated (BLOQUE 5)
//   ⚠️ value                      — @deprecated (BLOQUE 5)
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Momentum en Trading Algorítmico
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - Wilder (1978): "New Concepts in Technical Trading Systems" — RSI
//     con suavizado SMMA (α = 1/N).
//   - TradingView (Volatility-Adjusted ROC): "VA-ROC divide cada cambio
//     de precio por el ATR, creando una lectura adimensional."
//   - StockCharts: "Normalized-ROC pone el rendimiento en múltiplos de ATR."
//   - TradingView (Tanh Clamped Momentum): "tanh transformation que clamps
//     raw momentum en rango acotado."
//   - PyPI (rsi-divergence-detector): "Wilder-style RSI, robust peak finding,
//     deterministic monotonic pivot pairing."
//
// Estándar confirmado:
//   - RSI: Wilder smoothing (α = 1/N). ✅ Correcto en el motor.
//   - ROC normalizado: ROC / ATR. ✅ Correcto en el motor.
//   - Momentum strength: tanh(score). ✅ Correcto en el motor.
//   - Clamps: dependen de escala ATR. ⚠️ Requiere BLOQUE 4.
//
// ═══════════════════════════════════════════════════════════════════════════

export interface MomentumInput {
  highs: number[];
  lows: number[];
  closes: number[];
  atr: number[];
  rsi_period?: number;
  roc_period?: number;
  slope_period?: number;
  divergence_lookback?: number;
}

export interface MomentumOutput {
  rsi_normalized: number;
  roc_normalized: number;
  slope_normalized: number;
  momentum_acceleration: number;
  divergence_type: 'bullish' | 'bearish' | 'none';
  momentum_strength_score: number;
}

export class MomentumEngineV1 implements IModel {
  id = 'math_basic_momentum_v1';
  name = 'Momentum Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'trend' };
  parameters = {
    rsi_period: 14,
    roc_period: 12,
    slope_period: 14,
    divergence_lookback: 20
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    const requiredLen = Math.max(
      this.parameters.rsi_period,
      this.parameters.roc_period,
      this.parameters.slope_period,
      this.parameters.divergence_lookback
    ) * 2;

    if (!data || data.length < requiredLen) return null;

    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    const atr = data.map(d => d.atr);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] Guard de `d.atr` undefined → fail-fast
    // ─────────────────────────────────────────────────────────────────────
    const currentATR = atr[data.length - 1];
    if (currentATR === undefined || currentATR === null || !Number.isFinite(currentATR) || currentATR <= 0) {
      return null;
    }

    const input: MomentumInput = {
      highs,
      lows,
      closes,
      atr,
      rsi_period: this.parameters.rsi_period,
      roc_period: this.parameters.roc_period,
      slope_period: this.parameters.slope_period,
      divergence_lookback: this.parameters.divergence_lookback
    };

    try {
      const output = MomentumEngineV1.process(input);

      // ─────────────────────────────────────────────────────────────────────
      // [FIX 3] `direction`, `confidence`, `value` raíz — @deprecated
      //   Nadie los consume. Eliminación programada: BLOQUE 5.
      // ─────────────────────────────────────────────────────────────────────
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.momentum_strength_score > 0.3) direction = 'ALCISTA';
      else if (output.momentum_strength_score < -0.3) direction = 'BAJISTA';

      const confidence = Math.abs(output.momentum_strength_score) * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.momentum_strength_score,
        metadata: {
          ...output,
          model_type: 'math_basic_momentum_v1'
        }
      };
    } catch (error) {
      console.error("Error in MomentumEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // FUNCIONES MATEMÁTICAS PURAS
  // ==========================================

  private static calculateRSIArray(closes: number[], period: number): number[] {
    const rsi: number[] = new Array(closes.length).fill(50);
    if (closes.length < period + 1) return rsi;

    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff >= 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;

      // [VERIFICADO] Wilder's smoothing: α = 1/N. ✅ Correcto.
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      if (avgLoss === 0) {
        rsi[i] = 100;
      } else {
        const rs = avgGain / avgLoss;
        rsi[i] = 100 - (100 / (1 + rs));
      }
    }

    return rsi;
  }

  private static calculateROCArray(closes: number[], period: number): number[] {
    const roc: number[] = new Array(closes.length).fill(0);
    for (let i = period; i < closes.length; i++) {
      // [NOTA] ROC como diferencia absoluta de precio (no porcentual).
      // Se normaliza por ATR en el proceso principal → VA-ROC.
      roc[i] = closes[i] - closes[i - period];
    }
    return roc;
  }

  private static calculateLinearSlope(data: number[]): number {
    const n = data.length;
    if (n < 2) return 0;

    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += data[i];
      sumXY += i * data[i];
      sumX2 += i * i;
    }

    const denominator = (n * sumX2 - sumX * sumX);
    if (denominator === 0) return 0;

    return (n * sumXY - sumX * sumY) / denominator;
  }

  private static detectDivergence(
    prices: number[],
    indicator: number[],
    lookback: number
  ): 'bullish' | 'bearish' | 'none' {
    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4] DOCUMENTADO: algoritmo simplificado por comparación de mitades.
    //   La industria usa pivotes confirmados (PyPI rsi-divergence-detector).
    //   Este método es una aproximación rápida. No es bug.
    // ─────────────────────────────────────────────────────────────────────
    const n = prices.length;
    if (n < lookback) return 'none';

    const half = Math.floor(lookback / 2);
    const recentPrices = prices.slice(n - half, n);
    const olderPrices = prices.slice(n - lookback, n - half);

    const recentInd = indicator.slice(n - half, n);
    const olderInd = indicator.slice(n - lookback, n - half);

    const recentPriceLow = Math.min(...recentPrices);
    const olderPriceLow = Math.min(...olderPrices);
    const recentPriceHigh = Math.max(...recentPrices);
    const olderPriceHigh = Math.max(...olderPrices);

    const recentIndLow = Math.min(...recentInd);
    const olderIndLow = Math.min(...olderInd);
    const recentIndHigh = Math.max(...recentInd);
    const olderIndHigh = Math.max(...olderInd);

    if (recentPriceLow < olderPriceLow && recentIndLow > olderIndLow) {
      return 'bullish';
    }

    if (recentPriceHigh > olderPriceHigh && recentIndHigh < olderIndHigh) {
      return 'bearish';
    }

    return 'none';
  }

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: MomentumInput): MomentumOutput {
    const {
      closes,
      atr,
      rsi_period = 14,
      roc_period = 12,
      slope_period = 14,
      divergence_lookback = 20
    } = input;

    const currentIdx = closes.length - 1;

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3.
    const currentATR = atr[currentIdx];

    // 1. RSI NORMALIZADO — [NOTA] No usa ATR.
    const rsiArray = this.calculateRSIArray(closes, rsi_period);
    const currentRSI = rsiArray[currentIdx];
    const rsi_normalized = (currentRSI - 50) / 50;

    // 2. RATE OF CHANGE (ROC) NORMALIZADO
    // [FASE 7 - BLOQUE 4] roc_normalized = ROC / ATR. Wilder SMMA cambia escala.
    const rocArray = this.calculateROCArray(closes, roc_period);
    const currentROC = rocArray[currentIdx];
    const roc_normalized = currentROC / currentATR;

    // 3. MOMENTUM SLOPE
    // [FASE 7 - BLOQUE 4] slope_normalized = slope / ATR. Wilder SMMA cambia escala.
    const recentCloses = closes.slice(currentIdx - slope_period + 1, currentIdx + 1);
    const rawSlope = this.calculateLinearSlope(recentCloses);
    const slope_normalized = rawSlope / currentATR;

    // 4. ACELERACIÓN DEL MOMENTUM
    // [FASE 7 - BLOQUE 4] momentum_acceleration = ΔROC / ATR. Wilder SMMA cambia escala.
    const prevROC = rocArray[currentIdx - 1] || 0;
    const rawAcceleration = currentROC - prevROC;
    const momentum_acceleration = rawAcceleration / currentATR;

    // 5. DIVERGENCIAS — [NOTA] No usan ATR.
    const rsiDiv = this.detectDivergence(closes, rsiArray, divergence_lookback);
    const rocDiv = this.detectDivergence(closes, rocArray, divergence_lookback);

    let divergence_type: 'bullish' | 'bearish' | 'none' = 'none';
    if (rsiDiv === 'bullish' || rocDiv === 'bullish') divergence_type = 'bullish';
    else if (rsiDiv === 'bearish' || rocDiv === 'bearish') divergence_type = 'bearish';

    // 6. MOMENTUM STRENGTH SCORE
    const w_rsi = 0.3;
    const w_roc = 0.3;
    const w_slope = 0.2;
    const w_accel = 0.2;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2] Clamps `±3` DOCUMENTADOS para BLOQUE 4.
    //   Los clamps asumen escala TR-1. Wilder SMMA cambia la escala de
    //   roc_normalized, slope_normalized y momentum_acceleration.
    //   Fuente: TradingView "Tanh Clamped Momentum Oscillator".
    // ─────────────────────────────────────────────────────────────────────
    const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

    const score_raw =
      (w_rsi * rsi_normalized) +
      (w_roc * clamp(roc_normalized, -3, 3) / 3) +
      (w_slope * clamp(slope_normalized, -3, 3) / 3) +
      (w_accel * clamp(momentum_acceleration, -3, 3) / 3);

    const momentum_strength_score = Math.tanh(score_raw * 2);

    return {
      rsi_normalized,
      roc_normalized,
      slope_normalized,
      momentum_acceleration,
      divergence_type,
      momentum_strength_score
    };
  }
}