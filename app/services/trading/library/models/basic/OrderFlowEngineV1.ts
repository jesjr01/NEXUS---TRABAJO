import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// MOTOR: OrderFlowEngineV1
// ID: math_basic_orderflow_v1 | Capa: C2 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (6 fixes):
//
//   [FIX 1] Campos NORMALIZADOS AÑADIDOS (aditivos).
//     ANTES: `volume_aggression_index`, `buy_volume_proxy`,
//            `sell_volume_proxy`, `liquidity_absorption_index`
//            sin normalizar (escala broker).
//     AHORA: campos `*_normalized` añadidos. Los originales se preservan
//            por contrato.
//     Fuente: TradingView "OFI: normaliza delta por volumen total".
//
//   [FIX 2] `stop_hunt_score` con CLAMP [0, 5].
//     ANTES: sin clamp → podía exceder 5 en velas con spike.
//     AHORA: clamp a [0, 5].
//     Fuente: industria usa clamps para scores normalizados.
//
//   [FIX 3] `flow_regime` — DOCUMENTADO como campo sin consumidores.
//     6 estados emitidos. Nadie los lee. Preservado por compatibilidad.
//
//   [FIX 4] `direction` raíz — @deprecated (BLOQUE 5).
//     Nadie lo consume.
//
//   [FIX 5] Wilder SMMA impacta `stop_hunt_score` y `mis_raw`
//     → DOCUMENTADO para BLOQUE 4.
//
//   [FIX 6] Nombres heredados en consumidores — DOCUMENTADOS.
//     Los clústeres llaman `velocity` a `market_initiative_score` y
//     `acceleration` a `candle_pressure_index`. Documentado en el header.
//
// REPARACIONES PREVIAS PRESERVADAS:
//   - FASE 6: Extirpado `|| 1` del fallback de volumen (volumen obligatorio).
//   - 2026-10-15: Adaptación a Wilder SMMA desde V3.
//
// CONTRATO DE SALIDA — PRESERVADO + 4 ADITIVOS:
//   ✅ candle_pressure_index        — CPI = (close-open)/range, [-1,+1]
//   ✅ volume_aggression_index      — VAI sin normalizar
//   ✅ buy_volume_proxy             — BVP sin normalizar
//   ✅ sell_volume_proxy            — SVP sin normalizar
//   ✅ order_imbalance_score        — OIS = (BVP-SVP)/(BVP+SVP)
//   ✅ liquidity_absorption_index   — LAI sin normalizar
//   ✅ stop_hunt_score              — AHORA clamped [0, 5]
//   ✅ market_initiative_score      — MIS = tanh(...), [-1,+1]
//   ✅ flow_regime                  — 6 estados (nadie lo lee)
//   ➕ volume_aggression_normalized — NUEVO
//   ➕ buy_volume_normalized        — NUEVO
//   ➕ sell_volume_normalized       — NUEVO
//   ➕ liquidity_absorption_normalized — NUEVO
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction                    — @deprecated (BLOQUE 5)
//   ✅ confidence                   — |MIS| × 100
//   ✅ value                        — = market_initiative_score
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Order Flow Engine
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - TradingView (OFI Regime Engine): "Estima delta desde bar data usando
//     el método clásico: buying pressure proporcional a qué tan cerca está
//     el cierre del high."
//   - GoCharting: "Bar Delta = net buy vs. sell volume."
//   - Bookmap: "Absorción: volumen alto + rango pequeño."
//   - MQL5 (DRX OrderFlux): "Delta = net aggression."
//   - Cont, Kukanov & Stoikov (2014): "OFI = predictor significativo."
//
// Estándar confirmado:
//   - Delta proxy: (close - low) / range × volume.
//   - Absorción: volumen alto + rango pequeño.
//   - Stop hunt: wick rompe nivel + cierre dentro.
//   - Iniciativa: delta + desplazamiento.
//
// ═══════════════════════════════════════════════════════════════════════════

export interface OrderFlowInput {
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  atr: number[];
  window_period?: number;
}

export type FlowRegime = 'AGGRESSIVE BUYING' | 'AGGRESSIVE SELLING' | 'ABSORPTION ZONE' | 'DISTRIBUTION ZONE' | 'NEUTRAL FLOW' | 'MANIPULATION ZONE';

export interface OrderFlowOutput {
  candle_pressure_index: number;
  volume_aggression_index: number;
  buy_volume_proxy: number;
  sell_volume_proxy: number;
  order_imbalance_score: number;
  liquidity_absorption_index: number;
  stop_hunt_score: number;
  market_initiative_score: number;
  flow_regime: FlowRegime;
  // ─── [FIX 1] CAMPOS ADITIVOS NORMALIZADOS ───
  volume_aggression_normalized: number;
  buy_volume_normalized: number;
  sell_volume_normalized: number;
  liquidity_absorption_normalized: number;
}

export class OrderFlowEngineV1 implements IModel {
  id = 'math_basic_orderflow_v1';
  name = 'Order Flow Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volume' };
  parameters = {
    window_period: 20
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length === 0) return null;

    const opens = data.map(d => d.open);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);
    // [FASE 6 — TOLERANCIA CERO] `|| 1` extirpado. Pipeline garantiza volumen real.
    const volumes = data.map(d => d.volume || d.tick_volume);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    const atr = data.map(d => d.atr);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX Guard] Verificar que atr esté definido
    // ─────────────────────────────────────────────────────────────────────
    const currentATR = atr[data.length - 1];
    if (currentATR === undefined || currentATR === null || !Number.isFinite(currentATR) || currentATR <= 0) {
      return null;
    }

    const input: OrderFlowInput = {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      window_period: this.parameters.window_period
    };

    try {
      const output = OrderFlowEngineV1.process(input);

      // ─────────────────────────────────────────────────────────────────────
      // [FIX 4] `direction` raíz — @deprecated (BLOQUE 5).
      //   Nadie lo consume. Se preserva por retrocompatibilidad.
      // ─────────────────────────────────────────────────────────────────────
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.market_initiative_score > 0.3) direction = 'ALCISTA';
      else if (output.market_initiative_score < -0.3) direction = 'BAJISTA';

      const confidence = Math.abs(output.market_initiative_score) * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.market_initiative_score,
        metadata: {
          ...output,
          model_type: 'math_basic_orderflow_v1'
        }
      };
    } catch (error) {
      console.error("Error in OrderFlowEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: OrderFlowInput): OrderFlowOutput {
    const {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      window_period = 20
    } = input;

    const n = closes.length;
    const currentIdx = n - 1;

    const currentOpen = opens[currentIdx];
    const currentHigh = highs[currentIdx];
    const currentLow = lows[currentIdx];
    const currentClose = closes[currentIdx];
    const currentVolume = volumes[currentIdx];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3.
    const currentATR = atr[currentIdx];

    const range = currentHigh - currentLow;

    // 1. CANDLE PRESSURE INDEX (CPI) — [NOTA] No usa ATR.
    const candle_pressure_index = range === 0 ? 0 : (currentClose - currentOpen) / range;

    // 2. VOLUME AGGRESSION INDEX (VAI) — [NOTA] No usa ATR.
    const volume_aggression_index = currentVolume * Math.abs(candle_pressure_index);

    // 3. BUY/SELL VOLUME PROXY (BSVP) — [NOTA] No usa ATR.
    let buy_volume_proxy = 0;
    let sell_volume_proxy = 0;

    if (range === 0) {
      buy_volume_proxy = currentVolume / 2;
      sell_volume_proxy = currentVolume / 2;
    } else {
      buy_volume_proxy = currentVolume * ((currentClose - currentLow) / range);
      sell_volume_proxy = currentVolume * ((currentHigh - currentClose) / range);
    }

    // 4. ORDER IMBALANCE SCORE (OIS) — [NOTA] No usa ATR.
    const total_bs_volume = buy_volume_proxy + sell_volume_proxy;
    const order_imbalance_score = total_bs_volume === 0 ? 0 : (buy_volume_proxy - sell_volume_proxy) / total_bs_volume;

    // 5. LIQUIDITY ABSORPTION INDEX (LAI) — [NOTA] No usa ATR.
    const epsilon = 0.00001;
    const liquidity_absorption_index = currentVolume / (range + epsilon);

    // ─────────────────────────────────────────────────────────────────────
    // 6. STOP HUNT DETECTION (SHD)
    //
    // [FIX 2] `stop_hunt_score` con CLAMP [0, 5].
    //   ANTES: sin clamp → podía exceder 5 en velas con spike.
    //   AHORA: clamp a [0, 5].
    //
    // [FASE 7 - BLOQUE 4] Wilder SMMA cambia escala del ATR.
    //   El umbral `stop_hunt_score > 1.5` para MANIPULATION ZONE se
    //   recalibrará en BLOQUE 4.
    // ─────────────────────────────────────────────────────────────────────
    const wickSize = range - Math.abs(currentClose - currentOpen);
    const raw_stop_hunt_score = (wickSize / currentATR) * (1 - Math.abs(candle_pressure_index));
    const stop_hunt_score = Math.max(0, Math.min(5, raw_stop_hunt_score));

    // 7. MARKET INITIATIVE SCORE (MIS)
    const startIdx = Math.max(0, currentIdx - window_period + 1);
    const recentVolumes = volumes.slice(startIdx, currentIdx + 1);
    const meanVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
    const vai_normalized = meanVolume === 0 ? 0 : volume_aggression_index / meanVolume;

    // [FASE 7 - BLOQUE 4] `mis_raw` incluye `(1 - stop_hunt_score) × 0.1`.
    //   Wilder SMMA cambia escala de SHD → recalibrar pesos en BLOQUE 4.
    const mis_raw = (order_imbalance_score * 0.4) + (candle_pressure_index * 0.3) + (vai_normalized * 0.2) + ((1 - stop_hunt_score) * 0.1);
    const market_initiative_score = Math.tanh(mis_raw);

    // ─────────────────────────────────────────────────────────────────────
    // 8. FLOW REGIME CLASSIFIER — [FIX 3] Documentado
    //   6 estados emitidos. Nadie los consume (verificado en FASE 1).
    //   Preservado por compatibilidad con contrato.
    // ─────────────────────────────────────────────────────────────────────
    let flow_regime: FlowRegime = 'NEUTRAL FLOW';

    const recentRanges = highs.slice(startIdx, currentIdx + 1).map((h, i) => h - lows[startIdx + i]);
    const recentLAIs = recentVolumes.map((v, i) => v / (recentRanges[i] + epsilon));
    const meanLAI = recentLAIs.reduce((a, b) => a + b, 0) / recentLAIs.length;

    // [FASE 7 - BLOQUE 4] Umbral `stop_hunt_score > 1.5`. Wilder SMMA cambia escala.
    if (stop_hunt_score > 1.5) {
      flow_regime = 'MANIPULATION ZONE';
    } else if (liquidity_absorption_index > meanLAI * 2.0 && Math.abs(candle_pressure_index) < 0.3) {
      if (order_imbalance_score < 0) {
        flow_regime = 'DISTRIBUTION ZONE';
      } else {
        flow_regime = 'ABSORPTION ZONE';
      }
    } else if (market_initiative_score > 0.6) {
      flow_regime = 'AGGRESSIVE BUYING';
    } else if (market_initiative_score < -0.6) {
      flow_regime = 'AGGRESSIVE SELLING';
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] CAMPOS NORMALIZADOS (aditivos)
    //
    // VAI, BVP, SVP, LAI tienen escala dependiente del broker.
    // Se añaden versiones normalizadas para permitir comparación cross-asset.
    //
    //   - volume_aggression_normalized = VAI / meanVolume
    //   - buy_volume_normalized = BVP / (BVP + SVP)
    //   - sell_volume_normalized = SVP / (BVP + SVP)
    //   - liquidity_absorption_normalized = LAI / meanLAI
    //
    // Fuente: TradingView "OFI: normaliza delta por volumen total".
    // ─────────────────────────────────────────────────────────────────────
    const volume_aggression_normalized = meanVolume === 0 ? 0 : volume_aggression_index / meanVolume;
    const buy_volume_normalized = total_bs_volume === 0 ? 0.5 : buy_volume_proxy / total_bs_volume;
    const sell_volume_normalized = total_bs_volume === 0 ? 0.5 : sell_volume_proxy / total_bs_volume;
    const liquidity_absorption_normalized = meanLAI === 0 ? 0 : liquidity_absorption_index / meanLAI;

    return {
      // ─── CAMPOS ESTABLES (usados por 4 clústeres) ───
      candle_pressure_index,
      volume_aggression_index,
      buy_volume_proxy,
      sell_volume_proxy,
      order_imbalance_score,
      liquidity_absorption_index,
      stop_hunt_score,                // AHORA clamped [0, 5]
      market_initiative_score,
      flow_regime,

      // ─── CAMPOS ADITIVOS NORMALIZADOS ───
      // [FIX 1] Comparables cross-asset.
      volume_aggression_normalized,
      buy_volume_normalized,
      sell_volume_normalized,
      liquidity_absorption_normalized
    };
  }
}