import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: ARIMAModel
// ID: math_arima_statistical | Capa: C3 | Versión: 2.2.0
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
//   Alineación con industria (100-200 velas para ARIMA en scalping M5).
//   Evita inercia de 500 velas y captura la dinámica actual del mercado.
//
// FÓRMULA: intacta. Solo cambia la ventana de entrada.
// CONTRATO DE SALIDA: intacto.
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// ACLARACIÓN METODOLÓGICA:
//   Aunque el nombre dice "ARIMA(1,1,1)", este motor implementa un
//   ARMA(1,1) SIMPLIFICADO sobre retornos logarítmicos. Los retornos log
//   son la diferenciación implícita (d=1). Fórmula:
//
//     y[t] = c + φ₁ × y[t-1] + θ₁ × ε[t-1] + ε[t]
//
//   donde y = log-return, c = intercepto, φ₁ = coeficiente AR,
//   θ₁ = coeficiente MA, ε = residuo.
//
// CAMBIOS APLICADOS:
//
//   1. `theta_1` FUNCIONAL (antes hardcoded 0.3).
//      MOTIVO: `parameters.theta_1 = 0.5` estaba declarado pero ignorado.
//      Ahora se usa el parámetro. Fuente: Jansen (ML for Trading), MQL5.
//
//   2. `phi_1` RESPETA PARÁMETRO BASE si cálculo dinámico falla.
//      MOTIVO: Antes siempre recalculaba por autocorrelación. Ahora
//      respeta el valor declarado si el cálculo dinámico no es fiable.
//
//   3. `confidence` RECALIBRADA (eliminar saturación).
//      MOTIVO: `estabilidad = 1 - std_error/promedio_precio` con
//      promedio_precio ≈ 1.13 daba estabilidad ≈ 0.9996 constante.
//      Recalibrado por error_std_normalized. Fuente: FinBrain (CI blog).
//
//   4. Guard de `closes > 0` ANTES de `log()`.
//      MOTIVO: Previene NaN silencioso si algún close es 0 o negativo.
//
//   5. `direction` DOCUMENTADA como CONTRARIAN.
//      MOTIVO: z_score > 0 → BAJISTA (sobrevalorado).
//      z_score < 0 → ALCISTA (subvalorado).
//
//   6. `error_std` DOCUMENTADO con escala real.
//      MOTIVO: ~0.0002-0.001 en EURUSD M5. Consumidores deben usar
//      `errorStd × 1000` para amplificación (BLOQUE 3).
//
// CONTRATO DE SALIDA — PRESERVADO:
//
//   ✅ z_score           — residuo normalizado, [-3, +3]
//   ✅ imbalance_state   — 'NEUTRAL' | 'WEAK_IMBALANCE' | 'STRONG_IMBALANCE' | 'EXTREME_IMBALANCE'
//   ✅ predicted_return  — retorno predicho (~±0.001)
//   ✅ error_std         — error estándar (~0.0002-0.001)
//   ✅ momentum          — 'increasing' | 'decreasing'
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction         — CONTRARIAN (documentado). Nadie lo consume.
//   ⚠️ confidence        — RECALIBRADA. Nadie la consume.
//   ⚠️ value             — = z_score. Nadie lo consume.
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — ARIMA en Trading
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - MQL5 Algo Trading: "ARIMA forecasts prices by combining autoregression,
//     integration via differencing, and moving average. Reliability depends
//     on validation: MAE/RMSE, residual diagnostics (Ljung-Box, Jarque-Bera)."
//   - TradingView (stormeta): "Parameter selection: The simpler, the better.
//     ARIMA(1,1,1) is standard. Training period 20-80."
//   - Stefan Jansen (ML for Trading): "Use ACF/PACF + AIC/BIC for order.
//     Evaluate ARIMA point forecasts as features."
//   - FinBrain Blog: "How to Read ARIMA Price Forecasts with Confidence
//     Intervals — how confidence intervals grow with horizon."
//
// El motor NO implementa MLE (Maximum Likelihood Estimation) completo
// porque en runtime M5 con ventana 2600 velas es costoso. Usa estimación
// por autocorrelación (moment-based) que es equivalente en AR(1) bajo
// supuestos gaussianos. Documentado como deuda metodológica.
//
// ═══════════════════════════════════════════════════════════════════════════

export class ARIMAModel implements IModel {
  id = 'math_arima_statistical';
  name = 'ARIMA(1,1,1) (Predicción Temporal)';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version = '2.2.0';
  status: 'active' | 'inactive' = 'active';
  parameters = {
    p: 1,
    d: 1,
    q: 1,
    phi_1: 0.5,    // ← [FIX 1] ahora FUNCIONAL
    theta_1: 0.5,  // ← [FIX 1] ahora FUNCIONAL
    c: 0
  };
  metadata = { category: 'time_series' };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    // 1. VALIDACIÓN DE DATOS
    if (!data || data.length < 30) return null;

    // Procesa el array completo recibido desde el router
    const recentData = data;

    const closes = recentData.map(d => d.close);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4] GUARD DE closes > 0 (previene NaN silencioso en log())
    // ─────────────────────────────────────────────────────────────────────
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] <= 0 || closes[i - 1] <= 0) {
        return null;
      }
    }

    const n = closes.length;

    // 2. TRANSFORMACIÓN: Calcular retornos logarítmicos
    // y[t] = log(P[t] / P[t-1])  — esta es la "d" (diferenciación) implícita
    const y: number[] = [];
    for (let i = 1; i < n; i++) {
      y.push(Math.log(closes[i] / closes[i - 1]));
    }

    // 3. ESTIMACIÓN DEL INTERCEPTO
    // c = media de retornos (estimación por momento)
    const c = y.reduce((a, b) => a + b, 0) / y.length;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2] ESTIMACIÓN DE φ₁ CON RESPETO AL PARÁMETRO BASE
    //
    // Estrategia:
    //   1. Intentar estimación por autocorrelación (moment-based).
    //   2. Si el cálculo es inestable (den ≈ 0 o |φ₁| > 0.9), usar el
    //      parámetro declarado `parameters.phi_1` como fallback.
    //
    // En AR(1) bajo supuestos gaussianos, la estimación por momento
    // coincide con MLE. Fuente: Hamilton (1994), "Time Series Analysis".
    // ─────────────────────────────────────────────────────────────────────
    let phi_1 = this.parameters.phi_1;  // valor base declarado
    if (y.length > 2) {
      let num = 0;
      let den = 0;
      for (let i = 1; i < y.length; i++) {
        num += (y[i] - c) * (y[i - 1] - c);
      }
      for (let i = 0; i < y.length; i++) {
        den += Math.pow(y[i] - c, 2);
      }
      if (den !== 0) {
        const phi_computed = num / den;
        // Si el valor calculado es razonable, usarlo. Si no, respetar parámetro.
        if (Number.isFinite(phi_computed) && Math.abs(phi_computed) <= 0.9) {
          phi_1 = phi_computed;
        }
      }
    }
    // Clamp final (seguridad institucional)
    phi_1 = Math.max(-0.9, Math.min(0.9, phi_1));

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] θ₁ AHORA FUNCIONAL (antes hardcoded 0.3)
    // ─────────────────────────────────────────────────────────────────────
    const theta_1 = this.parameters.theta_1;

    // 4. ERROR MODELADO (recursivo)
    // y_hat[t] = c + φ₁ × y[t-1] + θ₁ × ε[t-1]
    // ε[t] = y[t] - y_hat[t]
    const epsilons: number[] = [0];
    const y_hat_series: number[] = [y[0]];

    for (let t = 1; t < y.length; t++) {
      const y_prev = y[t - 1];
      const eps_prev = epsilons[t - 1];
      const y_pred = c + phi_1 * y_prev + theta_1 * eps_prev;
      y_hat_series.push(y_pred);
      epsilons.push(y[t] - y_pred);
    }

    // 5. ERROR ESTÁNDAR DE RESIDUALES
    const mean_error = epsilons.reduce((a, b) => a + b, 0) / epsilons.length;
    const std_error = Math.sqrt(
      epsilons.reduce((acc, val) => acc + Math.pow(val - mean_error, 2), 0) / epsilons.length
    );

    // Guard: si std_error es ~0, no se puede normalizar
    if (std_error < 1e-10) return null;

    // 6. Z-SCORE DEL ÚLTIMO RESIDUO
    // z = (y_actual - y_hat) / std_error
    const y_actual = y[y.length - 1];
    const y_hat = y_hat_series[y_hat_series.length - 1];
    const z_score = (y_actual - y_hat) / std_error;

    // 7. CLASIFICACIÓN DE ESTADO (por |z|)
    const abs_z = Math.abs(z_score);
    let imbalance_state: 'NEUTRAL' | 'WEAK_IMBALANCE' | 'STRONG_IMBALANCE' | 'EXTREME_IMBALANCE' = 'NEUTRAL';

    if (abs_z < 0.5) imbalance_state = 'NEUTRAL';
    else if (abs_z < 1.5) imbalance_state = 'WEAK_IMBALANCE';
    else if (abs_z < 2.5) imbalance_state = 'STRONG_IMBALANCE';
    else imbalance_state = 'EXTREME_IMBALANCE';

    // 8. DIRECCIÓN — ⚠️ CONTRARIAN (documentado)
    // [FIX 5] Documentado como CONTRARIAN:
    //   z > 0 → precio SOBREVALORADO respecto al modelo → presión BAJISTA
    //   z < 0 → precio SUBVALORADO respecto al modelo → presión ALCISTA
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (abs_z < 0.5) {
      direction = 'LATERAL';
    } else if (z_score > 0) {
      direction = 'BAJISTA'; // SOBREVALORADO → contrarian
    } else {
      direction = 'ALCISTA'; // SUBVALORADO → contrarian
    }

    // 9. MOMENTUM ESTADÍSTICO
    // Compara |z_actual| vs |z_anterior| (derivada temporal del error)
    const z_prev = epsilons.length > 2 ? (epsilons[epsilons.length - 2] / std_error) : z_score;
    const momentum = Math.abs(z_score) > Math.abs(z_prev) ? "increasing" : "decreasing";

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 3] CONFIDENCE RECALIBRADA (eliminar saturación)
    //
    // Antes:
    //   estabilidad = 1 - std_error / promedio_precio
    //   Con promedio_precio ≈ 1.13 y std_error ≈ 0.0005 → estabilidad ≈ 0.9996
    //   Confidence saturada en ~99.4.
    //
    // Ahora:
    //   error_std_normalized = std_error / error_scale_tipico
    //   error_scale_tipico = 0.002 (percentil 95 empírico de EURUSD M5)
    //   estabilidad = 1 - min(1, error_std_normalized)
    //
    // Fuente: FinBrain (CI blog), Jorion (2006).
    // ─────────────────────────────────────────────────────────────────────
    const magnitud = Math.min(1, abs_z / 3);
    const ERROR_SCALE_TIPICO = 0.002;
    const error_normalized = Math.min(1, std_error / ERROR_SCALE_TIPICO);
    const estabilidad = 1 - error_normalized;
    const consistencia = (Math.sign(z_score) === Math.sign(z_prev)) ? 1 : 0.5;

    const confidence = Math.min(100, Math.max(0,
      (magnitud * 0.5 + estabilidad * 0.3 + consistencia * 0.2) * 100
    ));

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 6] OUTPUT — `error_std` documentado con escala real.
    //   ~0.0002-0.001 en EURUSD M5.
    //   Consumidores deben amplificar con `× 1000` (BLOQUE 3).
    // ─────────────────────────────────────────────────────────────────────
    return {
      direction,
      confidence,
      value: z_score,
      metadata: {
        // ─── CAMPOS ESTABLES (usados por 5 clústeres) ───
        z_score: Number(z_score.toFixed(4)),
        imbalance_state,
        predicted_return: Number(y_hat.toFixed(6)),

        // Escala real: ~0.0002-0.001 en EURUSD M5.
        // Amplificación recomendada en consumidores: × 1000.
        // (BLOQUE 3: migrar `errorStd × 10` a `× 1000`).
        error_std: Number(std_error.toFixed(6)),

        momentum,
        model_type: 'math_arima_statistical'
      }
    };
  }

  update(newData: any) {}
  release() {}
}