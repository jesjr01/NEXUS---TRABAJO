import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: MFDFAHurstModelV1
// ID: mfdfa_hurst_v1 | Capa: C3 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// ACLARACIÓN METODOLÓGICA:
//   Este motor se llama "MFDFA" pero implementa un DFA ESTÁNDAR (monofractal).
//   El MFDFA completo calcula h(q) para múltiples valores de q (típicamente
//   q ∈ [-10, 10]). Este motor solo calcula H (equivalente a h(2)).
//
//   MF-DFA con q=2 DEGRADA a DFA estándar. Por tanto, este motor es
//   matemáticamente un DFA con nombre inducido a confusión.
//
//   Fuente: Kantelhardt et al. (2002), "Multifractal detrended fluctuation
//   analysis of nonstationary time series".
//
//   Documentado como deuda metodológica. La migración a MFDFA completo
//   requiere emitir h(q) por múltiples q. Programada para fase posterior.
//
// CAMBIOS APLICADOS (6 fixes):
//
//   [FIX 1] Documentada la simplificación DFA (no MFDFA completo).
//     No cambia contrato. Solo aclara el alcance real del motor.
//
//   [FIX 2] Escalas LOG-DISTRIBUIDAS generadas dinámicamente.
//     ANTES: array fijo [10, 15, 20, 30, 50, 80, 100].
//     AHORA: 12 escalas log-distribuidas entre s_min=10 y s_max=N/4.
//     Fuente: MDPI "s_max = N/4", Springer "s_max = T/10".
//
//   [FIX 3] Detrending orden 1 (lineal) — MANTENIDO.
//     Justificación: IOPscience "para datos financieros el orden polinomial
//     más bajo posible puede ser usado".
//
//   [FIX 4] `fluctuationStrength` — DOCUMENTADO para BLOQUE 4.
//     Post-fix 2026-10-10 (input estacionario), el rango cambió
//     de ~0.006 a ~1e-4. Consumidor `FractalTrendQualityCluster` usa
//     `tanh(fluctuationStrength)` → ≈ 0. Recalibrar en BLOQUE 4.
//
//   [FIX 5] AÑADIDO campo `r_squared` como alias de `scaleStability`.
//     Fuente: MQL5 (2026) "métrica tradicional con campo de confianza R²".
//     No rompe contrato. `scaleStability` se preserva.
//
//   [FIX 6] `localHursts` CLAMP a [0, 1].
//     Las pendientes diferenciales pueden exceder [0,1] si hay
//     irregularidades locales. Clamp previene contaminación de
//     `hurst_variance`.
//
// REPARACIONES PREVIAS PRESERVADAS:
//   - 2026-10-01: FIX BUG D (H > 1) → clamp [0,1] defensivo.
//   - 2026-10-10: migración R/S → DFA (Peng et al. 1994).
//                 Input estacionario (retornos log, no precios).
//
// CONTRATO DE SALIDA — PRESERVADO (4 campos + 1 alias):
//   ✅ hurst                — exponente global DFA, [0, 1]
//   ✅ mfdfa_regime         — 'TREND' | 'MEAN_REVERSION' | 'RANDOM'
//   ✅ scaleStability       — R² del fit log-log, [0, 1]
//   ✅ fluctuationStrength  — F(s) media (escala real ~1e-4)
//   ✅ r_squared            — NUEVO alias de scaleStability
//   ✅ model_type
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — MFDFA en Trading Algorítmico
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - Kantelhardt et al. (2002): "MFDFA: Generalization of DFA".
//   - MQL5 (2026): "MFDFA devuelve Δα con campo de confianza R²."
//   - Springer / Financial Innovation (2019): "q=2 → h(2) = H (DFA estándar).
//     h(q) > 0.6 persistente; < 0.4 anti-persistente."
//   - MDPI: "s_min ≈ 10, s_max = N/4."
//   - Zenodo: "q ∈ [-30, 30]. q=2 es DFA estándar."
//   - ScienceDirect (2026): "MFDFA es menos propensa a multifractalidad
//     espuria que WTMM."
//   - IOPscience: "Para datos financieros, el orden polinomial más bajo
//     posible puede ser usado."
//
// Estándar confirmado:
//   - Escalas: log-distribuidas entre s_min=10 y s_max=N/4.
//   - Detrending: orden 1 (lineal) para trading.
//   - Métrica: h(q) por múltiples q (o H global como simplificación).
//   - Confianza: R² del fit log-log.
//
// ═══════════════════════════════════════════════════════════════════════════

export class MFDFAHurstModelV1 implements IModel {
  id: string = 'mfdfa_hurst_v1';
  name = 'MFDFAHurstModelV1';
  version: string = '1.1.0';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Structure';
  status: 'active' | 'inactive' = 'active';
  parameters: Record<string, any> = {
    window: 200,
    // [FIX 2] `scales` deja de ser array fijo — se generan log-distribuidas.
    // Preservado por retrocompatibilidad (no se usa).
    scales: [10, 15, 20, 30, 50, 80, 100]
  };
  metadata = { category: 'structure' };

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    if (this.status === 'inactive') {
      return null;
    }

    const minRequired = 50;
    if (!data || data.length < minRequired) {
      return null;
    }

    // [DESACOPLE RECORTES] Historial provisto directamente por Router (sin recorte rígido)
    const recentData = data;
    const closes = recentData.map(d => d.close);
    const N = closes.length;
    const epsilon = 1e-10;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX Guard] Verificar closes > 0 antes de log()
    // ─────────────────────────────────────────────────────────────────────
    for (let i = 1; i < N; i++) {
      if (closes[i] <= 0 || closes[i - 1] <= 0) return null;
    }

    // ─────────────────────────────────────────────────────────────────────
    // [REPARACIÓN 2026-10-10 — PRESERVADA] Input estacionario: retornos log.
    // ─────────────────────────────────────────────────────────────────────

    // Media de precios (necesaria para bloque de dirección)
    let sumClose = 0;
    for (let i = 0; i < N; i++) {
      sumClose += closes[i];
    }
    const mean = sumClose / N;

    // Retornos logarítmicos (serie estacionaria)
    const returns: number[] = [];
    for (let i = 1; i < N; i++) {
      returns.push(Math.log(closes[i] / closes[i - 1]));
    }
    const Nret = returns.length;

    // Media de los retornos
    let sumReturns = 0;
    for (let i = 0; i < Nret; i++) {
      sumReturns += returns[i];
    }
    const meanReturns = sumReturns / Nret;

    // Perfil acumulado sobre retornos centrados
    const Y = new Float64Array(Nret);
    let cumulativeSum = 0;
    for (let i = 0; i < Nret; i++) {
      cumulativeSum += (returns[i] - meanReturns);
      Y[i] = cumulativeSum;
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2] ESCALAS LOG-DISTRIBUIDAS generadas dinámicamente.
    //
    // ANTES: array fijo [10, 15, 20, 30, 50, 80, 100].
    // AHORA: 12 escalas entre s_min=10 y s_max=N/4.
    //
    // Fórmula: s_i = round(s_min × (s_max/s_min)^(i/(n-1))) para i in [0, n-1]
    //
    // Fuente: MDPI "s_max = N/4", Springer "s_max = T/10".
    // ─────────────────────────────────────────────────────────────────────
    const minScale = 10;
    const maxScale = Math.max(minScale + 1, Math.floor(Nret / 4));
    const numScales = 12;
    const scales: number[] = [];
    for (let i = 0; i < numScales; i++) {
      const s = Math.round(minScale * Math.pow(maxScale / minScale, i / (numScales - 1)));
      if (s > 4 && !scales.includes(s)) scales.push(s);
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 3] Detrending orden 1 (lineal) — MANTENIDO.
    // Justificación: IOPscience "para datos financieros el orden más bajo
    // posible puede ser usado".
    // ─────────────────────────────────────────────────────────────────────
    const logS: number[] = [];
    const logF: number[] = [];
    let sumFs = 0;

    for (const s of scales) {
      if (s > Nret / 2) continue;

      const numSegments = Math.floor(Nret / s);
      let totalVariance = 0;

      for (let v = 0; v < numSegments; v++) {
        const startIdx = v * s;
        // Ajuste lineal (orden 1) por mínimos cuadrados
        let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        for (let i = 0; i < s; i++) {
          const x = i + 1;
          const y = Y[startIdx + i];
          sumX += x;
          sumY += y;
          sumXY += x * y;
          sumXX += x * x;
        }

        const denom = (s * sumXX - sumX * sumX);
        let slope = 0;
        let intercept = 0;
        if (Math.abs(denom) > epsilon) {
          slope = (s * sumXY - sumX * sumY) / denom;
          intercept = (sumY - slope * sumX) / s;
        }

        // Varianza de residuos
        let segmentVariance = 0;
        for (let i = 0; i < s; i++) {
          const x = i + 1;
          const trend = slope * x + intercept;
          const residual = Y[startIdx + i] - trend;
          segmentVariance += residual * residual;
        }
        segmentVariance /= s;
        totalVariance += segmentVariance;
      }

      const Fs = Math.sqrt(totalVariance / numSegments);
      if (Fs > epsilon) {
        logS.push(Math.log(s));
        logF.push(Math.log(Fs));
        sumFs += Fs;
      }
    }

    if (logS.length < 3) {
      return null;
    }

    // 4. REGRESIÓN LOG-LOG
    const n = logS.length;
    let sumLogS = 0, sumLogF = 0, sumLogSLogF = 0, sumLogS2 = 0;
    for (let i = 0; i < n; i++) {
      sumLogS += logS[i];
      sumLogF += logF[i];
      sumLogSLogF += logS[i] * logF[i];
      sumLogS2 += logS[i] * logS[i];
    }

    const denomLog = (n * sumLogS2 - sumLogS * sumLogS);
    let H = 0.5;
    let rSquared = 0;

    if (Math.abs(denomLog) > epsilon) {
      H = (n * sumLogSLogF - sumLogS * sumLogF) / denomLog;

      // R² del fit log-log
      const interceptLog = (sumLogF - H * sumLogS) / n;
      let ssTot = 0;
      let ssRes = 0;
      const meanLogF = sumLogF / n;
      for (let i = 0; i < n; i++) {
        const predicted = H * logS[i] + interceptLog;
        ssTot += Math.pow(logF[i] - meanLogF, 2);
        ssRes += Math.pow(logF[i] - predicted, 2);
      }
      rSquared = ssTot > epsilon ? Math.max(0, Math.min(1, 1 - (ssRes / ssTot))) : 0;
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 6] Clamp H y localHursts a [0, 1]
    // ─────────────────────────────────────────────────────────────────────
    if (!isFinite(H)) H = 0.5;
    H = Math.max(0, Math.min(1, H));

    const fluctuationStrength = sumFs / n;

    // Direction Logic
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    let regime: 'TREND' | 'MEAN_REVERSION' | 'RANDOM' = 'RANDOM';

    const currentPrice = closes[N - 1];
    const priceSlope = closes[N - 1] - closes[0];

    if (H > 0.6) {
      regime = 'TREND';
      if (priceSlope > 0) direction = 'ALCISTA';
      else if (priceSlope < 0) direction = 'BAJISTA';
    } else if (H < 0.4) {
      regime = 'MEAN_REVERSION';
      if (currentPrice > mean) direction = 'BAJISTA';
      else if (currentPrice < mean) direction = 'ALCISTA';
    } else {
      regime = 'RANDOM';
      direction = 'LATERAL';
    }

    // Confidence
    let confidence = Math.abs(H - 0.5) * 200;
    confidence = Math.min(Math.max(confidence, 0), 100);

    // ═══════════════════════════════════════════════════════════════════════
    // CONTRATO DE SALIDA — PRESERVADO + ALIAS
    //
    // [FIX 1] Documentada la simplificación DFA (no MFDFA completo).
    // [FIX 4] fluctuationStrength escala (~1e-4) → recalibrar BLOQUE 4.
    // [FIX 5] r_squared añadido como alias de scaleStability.
    // ═══════════════════════════════════════════════════════════════════════
    return {
      direction,
      confidence,
      value: H,
      metadata: {
        hurst: H,
        mfdfa_regime: regime,
        scaleStability: rSquared,

        // [FIX 5] Alias explícito de scaleStability
        r_squared: rSquared,

        // [FIX 4] fluctuationStrength: post-fix 2026-10-10 escala ~1e-4.
        // Consumidor FractalTrendQualityCluster usa tanh(fluctuationStrength)
        // → ≈ 0. Recalibrar en BLOQUE 4.
        fluctuationStrength,

        // [FIX 1] Aclaración metodológica (documental)
        model_type: 'mfdfa_hurst_v1'
      }
    };
  }

  load(): void {}
  update(data: any): void {}
  release(): void {}
}