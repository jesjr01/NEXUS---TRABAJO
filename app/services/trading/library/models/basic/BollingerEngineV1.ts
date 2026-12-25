import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// [ADAPTACIÓN NUEVA CAPA 1 — 2026-10-15]
// ----------------------------------------------------------------------------
// Cambio en el ATR de entrada:
//   ANTES: d.atr = TR-1 (fabricado inline por TradingPipeline)
//   AHORA: d.atr = Wilder SMMA (14) calculado por ContextAdaptationEngineV3
//
// Consecuencia numérica:
//   - En mercado normal: ATR ≈ igual. Sin cambio apreciable.
//   - En velas con spike: ATR más suave → emi más grande → posible salto
//     de clasificación (EXPANSION → EXTREME EXPANSION).
//
// Umbrales marcados [FASE 7] requieren recalibración con datos reales de Caja Negra.
//
// Matiz del motor: intacto. Fórmulas: intactas. Solo cambia el input ATR.
// ============================================================================

export interface BollingerInput {
  closes: number[];
  atr: number[];
  window_period?: number;
  k_multiplier?: number;
}

export interface BollingerOutput {
  upper_band: number;
  lower_band: number;
  middle_band: number;
  band_width: number;
  z_bb: number;
  percent_b: number;
  vci: number;
  emi: number;
  regime_state: 'SQUEEZE' | 'NORMAL' | 'EXPANSION' | 'EXTREME EXPANSION';
  mean_reversion_pressure_score: number;
}

export class BollingerEngineV1 implements IModel {
  id = 'math_basic_bollinger_v1';
  name = 'Bollinger Band Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volatility' };
  parameters = {
    window_period: 20,
    k_multiplier: 2.0
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length < this.parameters.window_period * 2) return null;

    const closes = data.map(d => d.close);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    // Fallback eliminado. Si falta, el dato es null (bloqueo por Tolerancia Cero en V3).
    const atr = data.map(d => d.atr);

    const input: BollingerInput = {
      closes,
      atr,
      window_period: this.parameters.window_period,
      k_multiplier: this.parameters.k_multiplier
    };

    try {
      const output = BollingerEngineV1.process(input);

      // [FASE 1 — LEY DE AMPUTACIÓN Y ESPECIALIZACIÓN]
      // BollingerEngineV1 es la autoridad ÚNICA de compresión/expansión geométrica.
      // PROHIBIDO votar por z_bb (ZScoreEngineV1 ya lo hace — eso era clonación matemática).
      // SQUEEZE o NORMAL = mercado lateral comprimido → LATERAL. El motor se abstiene de opinar.
      // EXPANSION o EXTREME EXPANSION = rompimiento físico confirmado → votar la dirección real.
      // La dirección del rompimiento la da percent_b:
      //   percent_b > 0.5 → precio rompió hacia la banda superior → ALCISTA.
      //   percent_b < 0.5 → precio rompió hacia la banda inferior → BAJISTA.
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.regime_state === 'EXPANSION' || output.regime_state === 'EXTREME EXPANSION') {
        if (output.percent_b > 0.5) direction = 'ALCISTA';
        else direction = 'BAJISTA';
      }
      // regime_state === 'SQUEEZE' o 'NORMAL' → direction permanece 'LATERAL'. El motor no opina.

      // La confianza solo se activa en EXPANSION/EXTREME EXPANSION.
      // EMI (Expansion Momentum Index) mide la velocidad del rompimiento.
      // VCI (Volatility Compression Index) mide qué tan severa fue la compresión previa.
      // [FASE 7] El multiplicador `× 10` de emi fue calibrado sobre TR-1.
      //           Con Wilder SMMA el rango de emi cambia → revisar calibración.
      const isExpanding = output.regime_state === 'EXPANSION' || output.regime_state === 'EXTREME EXPANSION';
      const expansionFactor = isExpanding
        ? Math.min(1, Math.abs(output.emi) * 10 + output.vci * 0.5)
        : 0;
      const confidence = Math.max(0, expansionFactor * 100);

      return {
        direction,
        confidence: Math.min(100, confidence),
        value: output.mean_reversion_pressure_score,
        metadata: {
          ...output,
          model_type: 'math_basic_bollinger_v1'
        }
      };
    } catch (error) {
      console.error("Error in BollingerEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: BollingerInput): BollingerOutput {
    const {
      closes,
      atr,
      window_period = 20,
      k_multiplier = 2.0
    } = input;

    const n = closes.length;
    const bandWidths: number[] = [];

    let currentMiddle = 0;
    let currentUpper = 0;
    let currentLower = 0;
    let currentStdDev = 0;
    let prevBandWidth = 0;

    // 1. BOLLINGER BASE & 2. BAND WIDTH
    // Calculamos las bandas para los últimos 'window_period' periodos para poder obtener la media del BandWidth
    for (let i = n - window_period; i < n; i++) {
      if (i < window_period - 1) continue;

      const slice = closes.slice(i - window_period + 1, i + 1);
      const mean = slice.reduce((a, b) => a + b, 0) / window_period;
      const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / window_period;
      const stdDev = Math.sqrt(variance);

      const upper = mean + (k_multiplier * stdDev);
      const lower = mean - (k_multiplier * stdDev);
      const bw = mean === 0 ? 0 : (upper - lower) / mean;

      bandWidths.push(bw);

      if (i === n - 2) {
        prevBandWidth = bw;
      }
      if (i === n - 1) {
        currentMiddle = mean;
        currentUpper = upper;
        currentLower = lower;
        currentStdDev = stdDev;
      }
    }

    const currentClose = closes[n - 1];
    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3. NO fabricado inline.
    const currentATR = atr[n - 1];
    const currentBandWidth = bandWidths[bandWidths.length - 1] || 0;

    // 3. BOLLINGER Z-SCORE
    const z_bb = currentStdDev === 0 ? 0 : (currentClose - currentMiddle) / currentStdDev;

    // 4. PERCENT B (%B)
    const percent_b = (currentUpper - currentLower) === 0 ? 0.5 : (currentClose - currentLower) / (currentUpper - currentLower);

    // 5. VOLATILITY COMPRESSION INDEX (VCI)
    const meanBandWidth = bandWidths.length > 0 ? bandWidths.reduce((a, b) => a + b, 0) / bandWidths.length : 1;
    const vci = meanBandWidth === 0 ? 0 : 1 - (currentBandWidth / meanBandWidth);

    // 6. EXPANSION MOMENTUM INDEX (EMI)
    // [FASE 7] El umbral de clasificación está calibrado sobre la escala de TR-1.
    //           Con Wilder SMMA, la escala cambia → revisar calibración.
    const emi = (currentBandWidth - prevBandWidth) / currentATR;

    // 7. REGIME CLASSIFIER (VOLATILIDAD)
    // [FASE 7] El umbral `emi > 0.05` requiere recalibración con datos reales.
    //           Wilder SMMA produce valores de emi distintos a TR-1 en velas con spike.
    let bollinger_regime_state: 'SQUEEZE' | 'NORMAL' | 'EXPANSION' | 'EXTREME EXPANSION' = 'NORMAL';

    if (emi > 0.05) { // [FASE 7] Umbral a recalibrar
      bollinger_regime_state = 'EXTREME EXPANSION';
    } else if (currentBandWidth > prevBandWidth) {
      bollinger_regime_state = 'EXPANSION';
    } else if (vci > 0.3 && currentBandWidth < meanBandWidth) {
      bollinger_regime_state = 'SQUEEZE';
    }

    // 8. MEAN REVERSION PRESSURE SCORE (MRP)
    const bandWidth_normalized = meanBandWidth === 0 ? 1 : currentBandWidth / meanBandWidth;
    const distance_to_middle = currentClose - currentMiddle;

    // [FASE 7] El peso 0.2 del componente `dist/ATR` fue calibrado sobre TR-1.
    //           Con Wilder SMMA el ratio cambia → revisar calibración.
    const mrp_raw = (Math.abs(z_bb) * 0.5) + ((1 - bandWidth_normalized) * 0.3) + ((Math.abs(distance_to_middle) / currentATR) * 0.2);
    const mean_reversion_pressure_score = Math.tanh(mrp_raw);

    return {
      upper_band: currentUpper,
      lower_band: currentLower,
      middle_band: currentMiddle,
      band_width: currentBandWidth,
      z_bb,
      percent_b,
      vci,
      emi,
      regime_state: bollinger_regime_state,
      mean_reversion_pressure_score
    };
  }
}