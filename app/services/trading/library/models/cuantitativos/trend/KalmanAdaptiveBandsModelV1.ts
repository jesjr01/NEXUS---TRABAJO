import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: KalmanAdaptiveBandsModelV1
// ID: kalman_adaptive_bands_v1 | Capa: C3 | Versión: 1.2.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [REPARACIÓN 2026-10-19] VENTANA DE 150 VELAS
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIO APLICADO:
//   ANTES: procesaba las 500 velas del MotorController (sin slice interno).
//   AHORA: slice de 150 velas (12.5 horas en M5) al inicio de predict().
//
// MOTIVO:
//   Alineación con industria (100-200 velas para Kalman Adaptive Bands en
//   scalping M5). Evita inercia de 500 velas y captura la tendencia actual.
//
// NOTA: El `lookback: 20` interno para el cálculo de bandas sigue funcionando
//   porque 150 > 20. El `std_residual` se calcula sobre las últimas 20 velas
//   del array reciente.
//
// FÓRMULA: intacta. Solo cambia la ventana de entrada.
// CONTRATO DE SALIDA: intacto.
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (5 fixes):
//
//   [FIX 1] 7 campos de metadata marcados como @deprecated.
//     Los campos upperBand, lowerBand, bandWidth, slope, position,
//     volatilityState NO son consumidos por el único clúster consumidor
//     (StructuralGeometryCluster solo lee filteredPrice).
//     Eliminación programada: BLOQUE 5.
//
//   [FIX 2] `pctAtr = atr / (closePrice + epsilon)` → DOCUMENTADO para BLOQUE 4.
//     Wilder SMMA cambia la escala del ATR → Q y R cambian.
//     Fuente: TradingView "Q is ATR-adaptive: Q = q_base + q_scale × (ATR/close)".
//
//   [FIX 3] `closePos` CLAMP añadido [0, 1].
//     Antes: sin clamp → puede exceder [0,1] si high/low son estrechos.
//     Ahora: Math.max(0, Math.min(1, closePos)).
//     Fuente: estándar industria.
//
//   [FIX 4] Guard de `d.atr` undefined → fail-fast.
//     Antes: pctAtr = NaN silencioso → filtro roto.
//     Ahora: return null si atr no es finito.
//
//   [FIX 5] `relativeVolumeFilter` con guard explícito.
//     Antes: `|| 0` en volume → `0/0 = NaN` propagado a R.
//     Ahora: guard explícito con fallback a 1 (valor neutro).
//
// CONTRATO DE SALIDA — PRESERVADO (8 campos):
//   ✅ filteredPrice      — único campo consumido por StructuralGeometryCluster
//   ⚠️ upperBand          — @deprecated (BLOQUE 5)
//   ⚠️ lowerBand          — @deprecated (BLOQUE 5)
//   ⚠️ bandWidth          — @deprecated (BLOQUE 5)
//   ⚠️ slope              — @deprecated (BLOQUE 5)
//   ⚠️ position           — @deprecated (BLOQUE 5)
//   ⚠️ volatilityState    — @deprecated (BLOQUE 5)
//   ✅ model_type
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Bandas de Kalman Adaptativas
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - TradingView (Kalman Filter Volume Bands): "Suavizado adaptativo con
//     bandas que se expanden/contraen según volatilidad."
//   - MQL5 (KAZ Kalman Adaptative Zone): "Bandas que se adaptan a condiciones
//     de mercado en tiempo real."
//   - MQL5 (Adaptive Kalman Trend Filter with Regime Bands): "Filtro Kalman
//     que reescala Q por Kaufman ER. Bandas = std(residuals) × factor."
//   - TradingView (Kalman Adjusted ATR): "Q = q_base + q_scale × (ATR/close)."
//   - QuantStackExchange: "EM algorithm para tuning Q y R."
//
// El motor ya implementa:
//   ✅ Filtro Kalman 1D
//   ✅ Q y R adaptativos por ATR relativo y volumen
//   ✅ Bandas dinámicas = x_est ± 2 × std(residuals)
//   ✅ Reconstrucción de precio filtrado robusta
//
// ═══════════════════════════════════════════════════════════════════════════

export class KalmanAdaptiveBandsModelV1 implements IModel {
  id: string = 'kalman_adaptive_bands_v1';
  name = 'KalmanAdaptiveBandsModelV1';
  version: string = '1.2.0';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Trend';
  status: 'active' | 'inactive' = 'active';
  parameters: Record<string, any> = {
    baseQ: 0.0001,
    baseR: 0.01,
    lookback: 20
  };
  metadata = { category: 'trend' };

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    if (this.status === 'inactive') {
      return null;
    }

    // 🚫 ESTRICTO GUARDIA NULL / DATOS CORRUPTOS
    if (!data || !Array.isArray(data) || data.length < 50) {
      return null;
    }

    // ─────────────────────────────────────────────────────────────────
    // [REPARACIÓN 2026-10-19] Ventana de 150 velas (12.5 horas en M5).
    // [REPARACIÓN 2026-10-20] Reducida a 75 velas (6.25 horas en M5).
    // Motivo: bandas adaptativas requieren reactividad a volatilidad viva.
    // El `lookback: 20` interno sigue funcionando porque 75 > 20.
    // ─────────────────────────────────────────────────────────────────
    // [DESACOPLE RECORTES] Historial provisto directamente por Router (sin recorte rígido)
    const recentData = data;

    const last = recentData[recentData.length - 1];
    if (!last || last.close === undefined || last.close === null || isNaN(last.close) ||
        last.high === undefined || last.low === undefined ||
        last.volume === undefined || last.volume === null) {
      return null;
    }

    const n = recentData.length;
    const lookback = this.parameters.lookback;
    const baseQ = this.parameters.baseQ;
    const baseR = this.parameters.baseR;
    const epsilon = 1e-10;

    // Arrays to store Kalman filter states
    const x_est = new Float64Array(n);
    const P = new Float64Array(n);
    const residuals = new Float64Array(n);
    const bandWidths = new Float64Array(n);

    // Initialization
    x_est[0] = recentData[0].close;
    P[0] = 1.0;
    residuals[0] = 0;
    bandWidths[0] = 0;

    let upper_band = 0;
    let lower_band = 0;
    let std_residual = 0;

    for (let i = 1; i < n; i++) {
      // [NUEVA CAPA 1] `d.atr[i]` = Wilder SMMA inyectado por V3.

      // ─────────────────────────────────────────────────────────────────────
      // [FIX 4] Guard de `d.atr` undefined → fail-fast
      // ─────────────────────────────────────────────────────────────────────
      const atr = recentData[i].atr;
      if (atr === undefined || atr === null || !Number.isFinite(atr)) {
        return null;
      }

      let relativeVolumeFilter = 1;

      if (i >= lookback) {
        let sumVol = 0;
        for (let j = 0; j < lookback; j++) {
          const idx = i - j;
          // ─────────────────────────────────────────────────────────────────
          // [FIX 5] Guard explícito para volume
          // ─────────────────────────────────────────────────────────────────
          const vol = recentData[idx].volume;
          sumVol += (typeof vol === 'number' && Number.isFinite(vol)) ? vol : 0;
        }
        const avgVol = sumVol / lookback;

        const currentVolRaw = recentData[i].volume;
        const currentVol = (typeof currentVolRaw === 'number' && Number.isFinite(currentVolRaw))
          ? currentVolRaw : 0;

        if (avgVol > epsilon) {
          relativeVolumeFilter = Math.max(0.1, Math.min(5.0, currentVol / avgVol));
        } else {
          relativeVolumeFilter = 1;
        }
      }

      const closePrice = recentData[i].close;

      const pctAtr = atr / (closePrice + epsilon);

      // 🧠 SENSOR FUSION: Adaptive Q and R with ATR & Volume
      const Q = baseQ * (1 + pctAtr * 100);
      const R = baseR * (1 + pctAtr * 200) / relativeVolumeFilter;

      // Prediction Step
      const x_prior = x_est[i - 1];
      const P_prior = P[i - 1] + Q;

      // Update Step
      const K = P_prior / (P_prior + R + epsilon);
      x_est[i] = x_prior + K * (closePrice - x_prior);
      P[i] = (1 - K) * P_prior;

      // Residuals
      residuals[i] = closePrice - x_est[i];

      // Calculate rolling standard deviation of residuals
      if (i >= lookback) {
        let sumRes = 0;
        for (let j = 0; j < lookback; j++) {
          sumRes += residuals[i - j];
        }
        const meanRes = sumRes / lookback;
        let sumSqRes = 0;
        for (let j = 0; j < lookback; j++) {
          sumSqRes += Math.pow(residuals[i - j] - meanRes, 2);
        }
        std_residual = Math.sqrt(sumSqRes / lookback);
      } else {
        std_residual = Math.abs(residuals[i]);
      }

      // Dynamic Bands
      upper_band = x_est[i] + (2 * std_residual);
      lower_band = x_est[i] - (2 * std_residual);
      bandWidths[i] = upper_band - lower_band;
    }

    const currentCandle = recentData[n - 1];
    const currentPrice = currentCandle.close;
    const currentEst = x_est[n - 1];
    const prevEst = x_est[n - 2];
    const currentBandWidth = bandWidths[n - 1];

    // Slope calculation
    const slope = currentEst - prevEst;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 3] `closePos` con CLAMP [0, 1].
    // ─────────────────────────────────────────────────────────────────────
    const range = Math.max(currentCandle.high - currentCandle.low, epsilon);
    const rawClosePos = (currentPrice - currentCandle.low) / range;
    const closePos = Math.max(0, Math.min(1, rawClosePos));

    // Direction Logic with OHLC robustness
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';

    if (currentPrice > upper_band) {
      direction = closePos < 0.3 ? 'BAJISTA' : 'LATERAL';
    } else if (currentPrice < lower_band) {
      direction = closePos > 0.7 ? 'ALCISTA' : 'LATERAL';
    }

    if (direction === 'LATERAL') {
      if (slope > 0 && currentPrice > currentEst) {
        direction = 'ALCISTA';
      } else if (slope < 0 && currentPrice < currentEst) {
        direction = 'BAJISTA';
      }
    }

    // Confidence Calculation
    const distance = Math.abs(currentPrice - currentEst);
    let confidence = (distance / (std_residual + epsilon)) * 50;

    let relativeVolumeConfidence = 1;
    let sumVol = 0;
    for (let j = 0; j < lookback; j++) {
      const vol = recentData[n - 1 - j].volume;
      sumVol += (typeof vol === 'number' && Number.isFinite(vol)) ? vol : 0;
    }
    const avgVol = sumVol / lookback;
    if (avgVol > 0) {
      const currentVolRaw = currentCandle.volume;
      const currentVol = (typeof currentVolRaw === 'number' && Number.isFinite(currentVolRaw))
        ? currentVolRaw : 0;
      relativeVolumeConfidence = currentVol / avgVol;
    }

    const volMultiplier = Math.max(0.5, Math.min(1.5, relativeVolumeConfidence));
    confidence = confidence * volMultiplier;
    confidence = Math.min(Math.max(confidence, 0), 100);

    // Position
    let position: 'UPPER' | 'LOWER' | 'MID' = 'MID';
    if (currentPrice > upper_band) position = 'UPPER';
    else if (currentPrice < lower_band) position = 'LOWER';

    // Volatility State Classification
    let volatilityState: 'LOW' | 'NORMAL' | 'HIGH' = 'NORMAL';
    let sumBW = 0;
    for (let j = 0; j < lookback; j++) {
      sumBW += bandWidths[n - 1 - j];
    }
    const meanBW = sumBW / lookback;

    if (currentBandWidth > meanBW * 1.5) {
      volatilityState = 'HIGH';
    } else if (currentBandWidth < meanBW * 0.5) {
      volatilityState = 'LOW';
    }

    return {
      direction,
      confidence,
      value: currentEst,
      metadata: {
        // ─── CAMPO ESTABLE (usado por StructuralGeometryCluster) ───
        filteredPrice: currentEst,

        // ─── CAMPOS @DEPRECATED (retrocompatibilidad hasta BLOQUE 5) ───
        upperBand: upper_band,
        lowerBand: lower_band,
        bandWidth: currentBandWidth,
        slope,
        position,
        volatilityState,

        // ─── TRAZABILIDAD ───
        model_type: 'kalman_adaptive_bands_v1'
      }
    };
  }

  load(): void {}
  update(data: any): void {}
  release(): void {}
}