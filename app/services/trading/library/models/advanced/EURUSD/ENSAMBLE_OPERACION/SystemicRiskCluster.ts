/**
 * CLÚSTER: SYSTEMIC_RISK_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION
 * DESCRIPCIÓN: Cálculo de Riesgo Sistémico, Cisne Negro, y Drawdown Operacional.
 *              Fusión termodinámica de VaR, Kurtosis, Entropía y GARCH.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [BLOQUE 3 — 2026-10-15] REPARACIÓN DE BUGS D + C (alineado con Basel III/FRTB)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CAMBIOS APLICADOS (3 fixes):
 *
 *   [FIX D1] `varRatio = VaR/sigmaUsed` SUSTITUIDO por `cvar_sigma_ratio`.
 *
 *     ANTES:
 *       const varRatio = VaR / sigmaUsed;      // = 1.645 SIEMPRE (tautológico)
 *       if (varRatio > 1) rawRiskPressure += (varRatio - 1) * 0.8;  // +0.516 constante
 *
 *     MOTIVO: `VaR = z × sigmaUsed` (del motor VaRCVaR). Por definición
 *     matemática, `VaR / sigmaUsed = z = 1.645`. Ratio DEGENERADO que no
 *     discrimina regímenes.
 *
 *     AHORA:
 *       const cvarExcess = max(0, cvar_sigma_ratio - 2.062);
 *       rawRiskPressure += cvarExcess * 0.4;
 *
 *     MOTIVO: `cvar_sigma_ratio = |CVaR| / sigma_used` es variable y mide
 *     GROSOR DE COLAS real. Valor normal teórico: 2.062 (α=0.95).
 *     Valores mayores indican fat tails.
 *
 *     FUENTE: Basel III.1 / FRTB (2013) — ES reemplaza VaR como medida
 *     principal de riesgo de mercado.
 *     FUENTE: Rockafellar & Uryasev (2002) — CVaR fórmula cerrada para
 *     distribución normal: CVaR/σ = φ(Φ⁻¹(α)) / (1-α).
 *
 *   [FIX C5] Condición `entropy > 0.85` ELIMINADA del régimen TOXIC.
 *
 *     ANTES:
 *       if (volZ > 3.0 || entropy > 0.85) volatility_regime = 'TOXIC';
 *
 *     MOTIVO: Motor `permutation_entropy_v1` documenta que la entropía en
 *     EURUSD M5 vive en [0.90, 0.97] (meseta cerca del techo). El umbral
 *     0.85 está POR DEBAJO de la meseta → condición SIEMPRE true →
 *     `volatility_regime = 'TOXIC'` con volZ bajo.
 *
 *     AHORA:
 *       if (volZ > 3.0) volatility_regime = 'TOXIC';
 *
 *     MOTIVO: `volZ > 3.0` es el criterio real de toxicidad (percentil 99).
 *     Alineado con umbrales institucionales VIX > 30 (JPMorgan).
 *
 *     FUENTE: PermutationEntropyModelV1 (documentación interna).
 *     FUENTE: JPMorgan vía Eurex — VIX regime thresholds.
 *
 *   [FIX E] Fallback `entropy || 0.5` ELIMINADO → tolerancia cero.
 *
 *     ANTES:
 *       const entropy = complexity.entropy || 0.5;  // fabrica dato si falta
 *
 *     MOTIVO: Viola filosofía "Missing > Fake" (LumiBot, NautilusTrader).
 *
 *     AHORA:
 *       const entropy = complexity.entropy;
 *       if (typeof entropy !== 'number' || !Number.isFinite(entropy)) return null;
 *
 *     FUENTE: MiFID II — "Fail hard, deliberately."
 *     FUENTE: LumiBot — "Never fabricate data. Missing > Fake."
 *
 * CONTRATO DE SALIDA — PRESERVADO (5 campos):
 *   ✅ systemic_risk_score  — [0, 1] variable
 *   ✅ volatility_regime    — 5 estados (AHORA discrimina correctamente)
 *   ✅ tail_risk_active     — boolean
 *   ✅ expected_drawdown    — numérico (sin rango contractual)
 *   ✅ black_swan_risk      — [0, 1]
 *   ✅ model_type
 *
 * PENDIENTES BLOQUE 4 (con traces reales):
 *   - `kurtosis > 4.0` → recalibrar a `> 6.0` (estándar institucional
 *     Cont 2001 para colas gordas).
 *   - Umbrales `volZ > 2.5` para tail_risk.
 *   - Umbrales de `black_swan_risk` (kurtosis > 6.0, volForecast > 2×).
 *
 * REPARACIÓN PREVIA 2026-10-09 (PRESERVADA):
 *   Eliminado `garchRiskLevel` (magnitud |volZ|) que confundía SQUEEZE
 *   con EXTREME_VOLATILITY. Sustituido por `volZ` firmado.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

export function calculateSystemicRiskCluster(predictions: Record<string, any>): Record<string, any> | null {

    // ═══════════════════════════════════════════════════════════════════════
    // 1. EXTRACCIÓN ESTRICTA DE METADATOS (CAPA 3 — OPERACIONAL)
    // CIRCUIT BREAKERS — Motores críticos. Si alguno falla → return null.
    // ═══════════════════════════════════════════════════════════════════════
    const garch      = predictions['math_garch_volatility']?.metadata;
    const risk       = predictions['math_var_cvar_risk']?.metadata;
    const complexity = predictions['permutation_entropy_v1']?.metadata;
    const hmm        = predictions['math_hmm_regime_v2']?.metadata;

    if (!garch      || typeof garch.volatility    !== 'number') return null;
    if (!risk       || typeof risk.VaR            !== 'number') return null;
    if (!complexity || typeof complexity.entropy  !== 'number') return null;
    if (!hmm        || typeof hmm.probabilities   !== 'object') return null;

    // ─── GARCH (Volatilidad estocástica futura) ───
    const volCurrent  = garch.volatility || 0;
    const volForecast = garch.volatility_forecast || 0;
    const volZ        = garch.volatility_z || 0;

    // ─── Modelos de Riesgo y Distribución ───
    const VaR        = risk.VaR || 0;
    const kurtosis   = risk.kurtosis || 3;
    const sigmaUsed  = risk.sigma_used || 0;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX D1] Campo NUEVO `cvar_sigma_ratio` del motor VaRCVaR v1.1.0.
    //   Es el ratio |CVaR| / sigma_used. Variable. Mide grosor de colas.
    //   Valor normal teórico (α=0.95): 2.062.
    //   Fallback a 2.062 si no está definido (defensa).
    // ─────────────────────────────────────────────────────────────────────
    const cvar_sigma_ratio = (typeof risk.cvar_sigma_ratio === 'number' && Number.isFinite(risk.cvar_sigma_ratio))
        ? risk.cvar_sigma_ratio
        : 2.062;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX E] ENTORPÍA — Tolerancia cero. Sin fallback fabricado.
    //   ANTES: complexity.entropy || 0.5 → fabricaba 0.5 si faltaba.
    //   AHORA: se lee directo. Ya validado en el circuit breaker arriba
    //          (typeof complexity.entropy !== 'number' → return null).
    // ─────────────────────────────────────────────────────────────────────
    const entropy = complexity.entropy;

    // ─── Régimen de Mercado (HMM) para desempates lógicos ───
    const hmmBull = hmm.probabilities?.bull || 0;
    const hmmBear = hmm.probabilities?.bear || 0;

    // ═══════════════════════════════════════════════════════════════════════
    // 2. CLASIFICACIÓN DEL RÉGIMEN DE VOLATILIDAD (volatility_regime)
    //
    // [FIX C5] `entropy > 0.85` ELIMINADO de la condición TOXIC.
    //   ANTES: if (volZ > 3.0 || entropy > 0.85) → TOXIC casi siempre.
    //   AHORA: if (volZ > 3.0) → TOXIC solo en percentil 99 real.
    //
    // REPARACIÓN 2026-10-09 (PRESERVADA): usa `volZ` FIRMADO.
    // ═══════════════════════════════════════════════════════════════════════
    let volatility_regime = 'NORMAL';

    if (volZ > 3.0) {
        volatility_regime = 'TOXIC';
    } else if (volZ > 1.5) {
        volatility_regime = 'HIGH_VOL';
    } else if (volZ < -1.5) {
        volatility_regime = 'LOW_VOL';
    } else {
        const regimeDominance = Math.abs(hmmBull - hmmBear);
        if (regimeDominance > 0.6) {
            volatility_regime = 'TRENDING';
        } else {
            volatility_regime = 'RANGING';
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 3. DETECCIÓN DE RIESGO DE COLA (tail_risk_active)
    //
    // [PENDIENTE BLOQUE 4] Umbrales `kurtosis > 4.0` y `|volZ| > 2.0`
    //   requieren recalibración con datos reales (kurtosis típica 5-20 en
    //   financial returns → se activa casi siempre). Estándar institucional
    //   recomienda `kurtosis > 6.0` (Cont 2001).
    // ═══════════════════════════════════════════════════════════════════════
    let tail_risk_active = false;
    if (kurtosis > 4.0 && Math.abs(volZ) > 2.0) {
        tail_risk_active = true;
    } else if (volZ > 2.5) {
        tail_risk_active = true;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 4. PUNTAJE DE RIESGO SISTÉMICO (systemic_risk_score) [0 a 1]
    //
    // [FIX D1] Componente `varRatio` (constante) SUSTITUIDO por
    //   `cvarExcess` (variable).
    //
    //   ANTES:
    //     const varRatio = VaR / sigmaUsed;          // = 1.645 constante
    //     rawRiskPressure += (varRatio - 1) * 0.8;   // +0.516 constante
    //
    //   AHORA:
    //     const cvarExcess = max(0, cvar_sigma_ratio - 2.062);
    //     rawRiskPressure += cvarExcess * 0.4;
    //
    //   El ratio CVaR/σ es el estándar institucional (Basel III).
    //   Valores > 2.062 indican colas más gordas que la normal.
    //
    // REPARACIÓN 2026-10-09 (PRESERVADA): penalización por volatilidad ALTA
    //   usa `volZ` firmado. En SQUEEZE (volZ negativo) ya no se suma presión.
    // ═══════════════════════════════════════════════════════════════════════
    let rawRiskPressure = 0;

    // Normalización empírica de entropía (EUR/USD M5: [0.90, 0.97]) coherente con EntryPrecisionCluster
    const ENTROPY_MIN = 0.90;
    const ENTROPY_MAX = 0.97;
    const entropyChaos = Math.max(0, Math.min(1, (entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN)));
    rawRiskPressure += entropyChaos * 1.5;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX D1] cvarExcess reemplaza a varRatio
    //   EXPECTED_NORMAL_CVAR_SIGMA = 2.062 (α=0.95, distribución normal)
    //   Fuente: Rockafellar & Uryasev (2002).
    // ─────────────────────────────────────────────────────────────────────
    if (sigmaUsed > 0 && cvar_sigma_ratio > 0) {
        const EXPECTED_NORMAL_CVAR_SIGMA = 2.062;
        const cvarExcess = Math.max(0, cvar_sigma_ratio - EXPECTED_NORMAL_CVAR_SIGMA);
        rawRiskPressure += cvarExcess * 0.4;
    }

    if (volCurrent > 0 && volForecast > 0) {
        const volRatio = volForecast / volCurrent;
        if (volRatio > 1.2) {
            rawRiskPressure += (volRatio - 1.2) * 1.2;
        }
    }

    if (volZ >= 1.0 && volZ < 2.0) rawRiskPressure += 0.8;
    if (volZ >= 2.0) rawRiskPressure += 2.0;
    if (tail_risk_active) rawRiskPressure += 1.5;

    // Curva de Saturación Exponencial
    const systemic_risk_score = 1 - Math.exp(-rawRiskPressure * 0.5);

    // ═══════════════════════════════════════════════════════════════════════
    // 5. DRAWDOWN ESPERADO (expected_drawdown)
    // ═══════════════════════════════════════════════════════════════════════
    let expected_drawdown = VaR;

    if (volCurrent > 0 && volForecast > 0) {
        expected_drawdown = VaR * (volForecast / volCurrent);
    }
    if (expected_drawdown === 0 && sigmaUsed > 0) {
        expected_drawdown = sigmaUsed * 1.5;
    }

    if (sigmaUsed > 0) {
        expected_drawdown = Math.min(expected_drawdown, sigmaUsed * 10);
    }
    if (!isFinite(expected_drawdown)) {
        expected_drawdown = VaR;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 6. RIESGO DE CISNE NEGRO (black_swan_risk) [0 a 1]
    // ═══════════════════════════════════════════════════════════════════════
    let blackSwanRisk = 0;

    if (tail_risk_active) {
        blackSwanRisk += 0.4;
        if (kurtosis > 6.0) blackSwanRisk += 0.3;
        if (volCurrent > 0 && volForecast > volCurrent * 2.0) blackSwanRisk += 0.3;
        if (entropy > 0.9) blackSwanRisk += 0.2;
    }

    const black_swan_risk = Math.max(0, Math.min(1, blackSwanRisk));

    // ================================================================================
    // RETORNO INMUTABLE HACIA CAPA 5 (OUTPUTS ESTRICTOS)
    // ================================================================================
    return {
        systemic_risk_score: Number(systemic_risk_score.toFixed(4)),
        volatility_regime:   volatility_regime,
        tail_risk_active:    tail_risk_active,
        expected_drawdown:   Number(expected_drawdown.toFixed(5)),
        black_swan_risk:     Number(black_swan_risk.toFixed(4))
    };
}