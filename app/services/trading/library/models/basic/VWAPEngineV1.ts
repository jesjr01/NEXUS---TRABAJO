import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// MOTOR: VWAPEngineV1
// ID: math_basic_vwap_v1 | Capa: C2 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (6 fixes):
//
//   [FIX 1] 7 campos de metadata marcados @deprecated (BLOQUE 5).
//     Solo `vwap` y `vwap_distance` son consumidos por StructuralGeometry.
//     Eliminación programada: BLOQUE 5.
//
//   [FIX 2] ELIMINADO `directional_score` (dead code interno).
//     Se calculaba pero nunca se usaba.
//
//   [FIX 3] `upper_band` y `lower_band` UNIFICADOS (una sola vez).
//     Antes: calculados como variables Y de nuevo en el return.
//
//   [FIX 4] Guard de `timestamps` reforzado.
//     Antes: solo verificaba data[0].timestamp.
//     Ahora: verifica todos los elementos.
//
//   [FIX 5] `mean_reversion_score` usa `z_vwap` NATIVO (sin ATR).
//     Antes: mrs_raw = |z_vwap| × 0.6 + (band_width/ATR) × 0.4
//            → componente ATR saturaba el score.
//     Ahora: mean_reversion_score = tanh(|z_vwap|)
//            → z-score nativo, alineado con estándar institucional.
//     Fuente: TrendSpider "VWAP z-score nativo, sin hack ATR".
//
//   [FIX 6] Wilder SMMA impacta 2 umbrales → DOCUMENTADO para BLOQUE 4.
//     - vwap_distance_normalized = Δ / ATR (marcado BLOQUE 4).
//     - Bandas de desviación (stdPrice, por ahora unweighted; BLOQUE 4).
//
// CONTRATO DE SALIDA — PRESERVADO (9 campos):
//   ✅ vwap                       — consumido
//   ✅ vwap_distance              — consumido
//   ⚠️ vwap_distance_normalized   — @deprecated (BLOQUE 5)
//   ⚠️ z_vwap                     — @deprecated (BLOQUE 5)
//   ⚠️ vwap_slope                 — @deprecated (BLOQUE 5)
//   ✅ mean_reversion_score       — AHORA con z-score nativo
//   ⚠️ regime_state               — @deprecated (BLOQUE 5)
//   ⚠️ upper_band                 — @deprecated (BLOQUE 5)
//   ⚠️ lower_band                 — @deprecated (BLOQUE 5)
//   ✅ model_type
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — VWAP en Trading Algorítmico
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - TrendSpider (Zero-Lag Volume Engine): "VWAP es el único indicador que
//     las instituciones realmente respetan. El desplazamiento se convierte
//     a z-score usando la varianza del ancla. Velocidad y aceleración ya
//     son libres de unidad — no necesitan hack de normalización ATR."
//   - TradingView (Institutional VWAP Bands [JOAT]): "Bandas sigma — tres
//     pares a 1, 2 y 3 desviaciones estándar del precio alrededor del VWAP."
//   - MQL5 (Forex Institutional VWAP): "σ = sqrt(ΣV×(P-VWAP)² / ΣV).
//     Bandas a ±k×σ. La acción del precio pasa >95.4% del tiempo dentro de
//     ±2σ."
//   - TradingView (KAS VWAP Engine): "VWAP auto-anclado. Bandas ATR: k×ATR-14."
//
// Estándar confirmado:
//   - Fórmula VWAP: Σ(typical_price × volume) / Σ(volume)
//   - typical_price: (high + low + close) / 3 (HLC3)
//   - Reset: por sesión (UTC) o período fijo
//   - Bandas: VWAP ± k × σ (volumen-weighted σ, no unweighted)
//   - Z-score: (close - VWAP) / σ — firmado
//   - Mean reversion: basada en |z_vwap| nativo
//
// ═══════════════════════════════════════════════════════════════════════════

export interface VWAPInput {
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  atr: number[];
  timestamps?: number[];
  reset_period?: number;
  z_window?: number;
  k_band?: number;
}

export interface VWAPOutput {
  vwap: number;
  vwap_distance: number;
  vwap_distance_normalized: number;   // @deprecated (BLOQUE 5)
  z_vwap: number;                     // @deprecated (BLOQUE 5)
  vwap_slope: number;                 // @deprecated (BLOQUE 5)
  mean_reversion_score: number;       // activo
  regime_state: 'INSIDE VALUE' | 'ABOVE VALUE' | 'BELOW VALUE' | 'EXTREME DEVIATION';
  upper_band: number;                 // @deprecated (BLOQUE 5)
  lower_band: number;                 // @deprecated (BLOQUE 5)
}

export class VWAPEngineV1 implements IModel {
  id = 'math_basic_vwap_v1';
  name = 'VWAP Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volume' };
  parameters = {
    reset_period: 24,
    z_window: 20,
    k_band: 1.5
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length < this.parameters.z_window) return null;

    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume || d.tick_volume || 1);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    const atr = data.map(d => d.atr);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4] Guard de timestamps REFORZADO
    //
    // ANTES: const timestamps = data[0].timestamp ? data.map(d => d.timestamp) : undefined;
    //        → solo verificaba data[0]. Si solo la primera vela tenía
    //        timestamp, el array mezclaba números y undefined.
    // AHORA: verifica que TODOS los elementos tengan timestamp.
    // ─────────────────────────────────────────────────────────────────────
    let timestamps: number[] | undefined = undefined;
    if (data.every(d => typeof d.timestamp === 'number' && Number.isFinite(d.timestamp))) {
      timestamps = data.map(d => d.timestamp);
    }

    const input: VWAPInput = {
      highs,
      lows,
      closes,
      volumes,
      atr,
      timestamps,
      reset_period: this.parameters.reset_period,
      z_window: this.parameters.z_window,
      k_band: this.parameters.k_band
    };

    try {
      const output = VWAPEngineV1.process(input);

      // Mapeo a estado genérico
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';

      if (output.vwap_slope > 0.1) direction = 'ALCISTA';
      else if (output.vwap_slope < -0.1) direction = 'BAJISTA';

      const confidence = Math.abs(output.vwap_slope) * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.vwap_slope,
        metadata: {
          // ─── CAMPOS ESTABLES (usados por StructuralGeometryCluster) ───
          vwap: output.vwap,
          vwap_distance: output.vwap_distance,

          // ─── CAMPO ACTIVO (nuevo uso con z-score nativo) ───
          mean_reversion_score: output.mean_reversion_score,

          // ─── CAMPOS @DEPRECATED (retrocompatibilidad hasta BLOQUE 5) ───
          // @deprecated — Nadie los consume. Eliminación programada: BLOQUE 5.
          vwap_distance_normalized: output.vwap_distance_normalized,
          z_vwap: output.z_vwap,
          vwap_slope: output.vwap_slope,
          regime_state: output.regime_state,
          upper_band: output.upper_band,
          lower_band: output.lower_band,

          // ─── TRAZABILIDAD ───
          model_type: 'math_basic_vwap_v1'
        }
      };
    } catch (error) {
      console.error("Error in VWAPEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // FUNCIONES MATEMÁTICAS PURAS
  // ==========================================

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

  private static isNewSession(currentTimestamp: number, prevTimestamp: number): boolean {
    const current = new Date(currentTimestamp);
    const prev = new Date(prevTimestamp);
    return current.getUTCDay() !== prev.getUTCDay();
  }

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: VWAPInput): VWAPOutput {
    const {
      highs,
      lows,
      closes,
      volumes,
      atr,
      timestamps,
      reset_period = 24,
      z_window = 20,
      k_band = 1.5
    } = input;

    const n = closes.length;
    const currentIdx = n - 1;
    const currentClose = closes[currentIdx];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3.
    const currentATR = atr[currentIdx];

    // 1. VWAP BASE INTRADÍA — [NOTA] No usa ATR.
    let cumulativeTypicalVolume = 0;
    let cumulativeVolume = 0;
    const vwapArray: number[] = new Array(n).fill(0);

    for (let i = 0; i < n; i++) {
      let shouldReset = false;
      if (timestamps && i > 0) {
        shouldReset = this.isNewSession(timestamps[i], timestamps[i - 1]);
      } else if (!timestamps && i > 0 && i % reset_period === 0) {
        shouldReset = true;
      }

      if (shouldReset) {
        cumulativeTypicalVolume = 0;
        cumulativeVolume = 0;
      }

      const typicalPrice = (highs[i] + lows[i] + closes[i]) / 3;
      const vol = volumes[i];

      cumulativeTypicalVolume += typicalPrice * vol;
      cumulativeVolume += vol;

      vwapArray[i] = cumulativeVolume === 0 ? typicalPrice : cumulativeTypicalVolume / cumulativeVolume;
    }

    const currentVWAP = vwapArray[currentIdx];

    // 2. DISTANCIA AL VWAP
    // [FASE 7 - BLOQUE 4] vwap_distance_normalized = Δ / ATR. Wilder SMMA cambia escala.
    // @deprecated — Nadie lo consume. Eliminación programada: BLOQUE 5.
    const vwap_distance = currentClose - currentVWAP;
    const vwap_distance_normalized = vwap_distance / currentATR;

    // 3. Z-SCORE DEL VWAP — [NOTA] No usa ATR.
    const startIdx = Math.max(0, currentIdx - z_window + 1);
    const distances: number[] = [];
    const windowCloses: number[] = [];

    for (let i = startIdx; i <= currentIdx; i++) {
      distances.push(closes[i] - vwapArray[i]);
      windowCloses.push(closes[i]);
    }

    const meanDistance = distances.reduce((a, b) => a + b, 0) / distances.length;
    const varianceDistance = distances.reduce((a, b) => a + Math.pow(b - meanDistance, 2), 0) / distances.length;
    const stdDistance = Math.sqrt(varianceDistance);

    const z_vwap = stdDistance === 0 ? 0 : (vwap_distance - meanDistance) / stdDistance;

    // 4. VWAP SLOPE — [NOTA] No usa ATR.
    // @deprecated — Nadie lo consume. Eliminación programada: BLOQUE 5.
    const recentVWAPs = vwapArray.slice(startIdx, currentIdx + 1);
    const vwap_slope = this.calculateLinearSlope(recentVWAPs);

    // 5. VWAP BAND DE DESVIACIÓN — [NOTA] No usa ATR.
    // [FASE 7 - BLOQUE 4] Estándar industria usa σ ponderado por volumen.
    //   Por ahora se mantiene stdPrice (unweighted) para no cambiar contrato.
    const meanPrice = windowCloses.reduce((a, b) => a + b, 0) / windowCloses.length;
    const variancePrice = windowCloses.reduce((a, b) => a + Math.pow(b - meanPrice, 2), 0) / windowCloses.length;
    const stdPrice = Math.sqrt(variancePrice);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 3] Bandas calculadas UNA SOLA VEZ (unificadas)
    // ─────────────────────────────────────────────────────────────────────
    const upper_band = currentVWAP + (k_band * stdPrice);
    const lower_band = currentVWAP - (k_band * stdPrice);

    // 6. REGIME CLASSIFIER (VWAP) — [NOTA] No usa ATR.
    // @deprecated — Nadie lo consume. Eliminación programada: BLOQUE 5.
    let vwap_regime_state: 'INSIDE VALUE' | 'ABOVE VALUE' | 'BELOW VALUE' | 'EXTREME DEVIATION' = 'INSIDE VALUE';

    const abs_z_vwap = Math.abs(z_vwap);
    if (abs_z_vwap < 1.0) {
      vwap_regime_state = 'INSIDE VALUE';
    } else if (abs_z_vwap >= 1.0 && abs_z_vwap < 2.0) {
      vwap_regime_state = z_vwap > 0 ? 'ABOVE VALUE' : 'BELOW VALUE';
    } else if (abs_z_vwap >= 2.0) {
      vwap_regime_state = 'EXTREME DEVIATION';
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 5] MEAN REVERSION SCORE — z-score NATIVO (sin ATR)
    //
    // ANTES:
    //   const mrs_raw = (abs_z_vwap * 0.6) + ((band_width / currentATR) * 0.4);
    //   → componente ATR saturaba el score. Wilder SMMA amplificaba el
    //     problema. Mean reversion quedaba constante.
    //
    // AHORA:
    //   const mean_reversion_score = Math.tanh(Math.abs(z_vwap));
    //   → z-score nativo. |z| = 3 → tanh(3) ≈ 0.995 (saturación correcta
    //     en extremos). |z| = 1 → tanh(1) ≈ 0.762 (presión moderada).
    //     |z| = 0.5 → tanh(0.5) ≈ 0.462 (neutro-bajo).
    //
    //   Fuente: TrendSpider "VWAP z-score nativo, sin hack ATR".
    // ─────────────────────────────────────────────────────────────────────
    const mean_reversion_score = Math.tanh(Math.abs(z_vwap));

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2] ELIMINADO `directional_score` (dead code)
    //   Antes: direction, position_bias, directional_score calculados pero
    //   nunca usados. Eliminado.
    // ─────────────────────────────────────────────────────────────────────

    return {
      // ─── CAMPOS ACTIVOS ───
      vwap: currentVWAP,
      vwap_distance: vwap_distance,
      mean_reversion_score: mean_reversion_score,

      // ─── CAMPOS @DEPRECATED (retrocompatibilidad hasta BLOQUE 5) ───
      vwap_distance_normalized: vwap_distance_normalized,
      z_vwap: z_vwap,
      vwap_slope: vwap_slope,
      regime_state: vwap_regime_state,
      upper_band: upper_band,
      lower_band: lower_band
    };
  }
}