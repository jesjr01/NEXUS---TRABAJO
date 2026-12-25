/**
 * ORQUESTADOR 4: RISK_ORCHESTRATOR
 * MERCADO: EUR/USD
 * CAPA: CAPA 5 (SÍNTESIS DE CONTEXTO)
 *
 * VERSIÓN: v3 — 2026-11-30
 * ESTADO: APTO PARA PRODUCCIÓN (FIX BUG-C + BUG-E aplicados)
 *
 * Reparación v3 (sobre v2):
 *  - MeanReversion opcional, tratamiento consistente: si el objeto llega sin
 *    mean_reversion_pressure_score (o con {}), se considera incompleto:
 *    drawdown_probability = null y rev_bonus = 0, en lugar de anular todo el
 *    orquestador. Un valor presente pero inválido (tipo o rango) sigue
 *    devolviendo null (fail-closed). Sin cambios cuando MeanReversion es null
 *    o llega completo.
 *  - Solo documentación: se retira la mención a reversion_velocity (no existe
 *    en RiskState) y se añaden notas de lectura (ver más abajo). Ninguna
 *    fórmula ni peso cambió.
 *
 * NOTAS DE LECTURA PARA QUIEN CONSUMA RiskState (v3, sin cambios de cálculo)
 *  - risk_reward_environment: el contrato dice [-1, 1], pero el rango efectivo
 *    es [-0.75, +0.65] porque raw_rre ∈ [-1.5, +1.3] se divide entre 2.
 *  - market_toxicity: sin régimen TOXIC ni chaos_detected no supera 0.3
 *    (chaos_factor 0.3); en TOXIC arranca en 0.5. Se lee mejor como señal de
 *    régimen que como gradiente continuo.
 *  - black_swan_probability, drawdown_probability y tail_risk son scores
 *    heurísticos con pesos fijos, no probabilidades calibradas.
 *  - Usa execution_noise_level, execution_volatility_quality y
 *    execution_confidence_index de ExecutionVolatilityCluster, que también
 *    salen por VolatilityOrchestrator (sección operational): no son evidencia
 *    independiente entre sí.
 *  - La salida no incluye snapshotId.
 *
 * Reparación v2 (sobre v1):
 *  BUG-C — raw_rre: systemic_risk_score se restaba a pleno peso (1.0), forzando
 *          RRE estructuralmente negativo incluso en mercados limpios.
 *          Evidencia forense (TICK-20261001-133504-000007):
 *            tradeability=0.1064 → (−0.7872)
 *            systemic=0.6107 → (−0.6107)
 *            rev_bonus=0.2553
 *            raw_rre = −1.1426 → RRE = −0.5713 (coincide con trace)
 *          Fix: systemic_risk_score se reduce a factor 0.5. Ya está reflejado
 *          en opportunity_score, risk_confidence y market_toxicity; contarlo
 *          a pleno peso era doble contabilización.
 *
 *  BUG-E — market_toxicity: dos correcciones.
 *          (1) chaos_factor: la condición chaos_detected (TRANSITION+hurst∈[0.4,0.6])
 *              es rarísima en M5. Resultado: factor fijo en 0.3 y base_toxicity
 *              colapsada. El régimen TOXIC merece factor 1.0.
 *          (2) Floor duro: max(base, 0.6) devolvía SIEMPRE 0.6 en TOXIC porque
 *              base casi nunca superaba 0.15. Floor proporcional preserva
 *              variabilidad entre TOXIC marginal y TOXIC severo.
 *          Evidencia forense (TICK-20261001-133504-000007):
 *            noise=0.366, systemic=0.6107, chaos_detected=false
 *            base=0.366×0.6107×0.3 = 0.0670 → max(0.0670, 0.6) = 0.6 (fijo)
 *          Fix: chaos_factor = 1.0 en TOXIC, floor = 0.5 + base×0.3.
 *
 * Reparación v1 (previos):
 *  - Nulidad en drawdown_probability (MeanReversion ausente/incompleto → null).
 *  - risk_reward_environment SIEMPRE number (rev_bonus=0 si falta MRP).
 *  - Passthrough sin rango contractual para expected_drawdown y reversion_velocity.
 *  - Comentarios de bloque 5 corregidos (RETORNO, no RETORNO INMUTABLE).
 *
 * ─────────────────────────────────────────────────────────────────────
 * CALIBRACIÓN INTERNA — PESOS FIJOS
 * Congelados a nivel profundo (Object.freeze). Validados al cargar el módulo.
 * Si alguien edita los pesos manualmente y deja valores inválidos, el módulo
 * lo detecta y rechaza todas las peticiones sin ejecutar fórmulas.
 * ─────────────────────────────────────────────────────────────────────
 *
 * CAMPOS QUE PUEDEN LLEGAR COMO null LEGÍTIMAMENTE EN RiskState:
 *   - drawdown_probability  (requiere clúster opcional MeanReversion completo)
 *
 * CAMPOS QUE SIEMPRE SON number EN RiskState:
 *   - risk_reward_environment (calculable con metadata obligatoria)
 *   - todos los demás (12 campos)
 */

// ═════════════════════════════════════════════════════════════════════
// CALIBRACIÓN INTERNA
// ═════════════════════════════════════════════════════════════════════

interface RiskWeights {
  w08_blackSwan: number;
  w09_noiseCrit: number;
  w10_oppQual:   number;
  w11_oppVol:    number;
  w12_oppTail:   number;
  w13_oppNoise:  number;
  w14_ddRisk:    number;
  w15_oppHigh:   number;
}

const RISK_WEIGHTS: RiskWeights = Object.freeze({
  w08_blackSwan: 0.65,
  w09_noiseCrit: 0.60,
  w10_oppQual:   0.30,
  w11_oppVol:    0.25,
  w12_oppTail:   0.25,
  w13_oppNoise:  0.20,
  w14_ddRisk:    0.60,
  w15_oppHigh:   0.75,
});

function validateRiskWeights(w: RiskWeights): boolean {
  const allWeights: number[] = [
    w.w08_blackSwan,
    w.w09_noiseCrit,
    w.w10_oppQual,
    w.w11_oppVol,
    w.w12_oppTail,
    w.w13_oppNoise,
    w.w14_ddRisk,
    w.w15_oppHigh,
  ];

  for (const weight of allWeights) {
    if (!Number.isFinite(weight)) return false;
    if (weight < 0 || weight > 1) return false;
  }

  const opportunitySum =
    w.w10_oppQual +
    w.w11_oppVol +
    w.w12_oppTail +
    w.w13_oppNoise;

  const CALIBRATION_SUM_TOLERANCE = 1e-6;

  if (Math.abs(opportunitySum - 1) > CALIBRATION_SUM_TOLERANCE) return false;

  return true;
}

const RISK_WEIGHTS_VALID: boolean = validateRiskWeights(RISK_WEIGHTS);

// ═════════════════════════════════════════════════════════════════════
// TIPOS DE CONTRATO
// ═════════════════════════════════════════════════════════════════════

export type RiskStateLabel =
  | 'NORMAL'
  | 'SYSTEMIC_RISK_ELEVATED'
  | 'TOXIC_VOLATILITY'
  | 'CHAOTIC_NOISE'
  | 'HIGH_DRAWDOWN_RISK'
  | 'HIGH_OPPORTUNITY'
  | 'DEGRADED_ENVIRONMENT';

export type VolatilityRegime =
  | 'TOXIC'
  | 'HIGH_VOL'
  | 'LOW_VOL'
  | 'TRENDING'
  | 'RANGING'
  | 'NORMAL';

export interface RiskState {
  risk_state: RiskStateLabel;
  market_quality: number;
  market_noise: number;
  market_toxicity: number;
  tail_risk: number;
  black_swan_probability: number;
  chaos_proxy_level: number;
  drawdown_probability: number | null;
  expected_drawdown: number;
  signal_quality: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  environment_state: 'clean' | 'noisy' | 'hostile';
  /** Contrato [-1, 1]; rango efectivo [-0.75, +0.65]. */
  risk_reward_environment: number;
  opportunity_score: number;
  risk_confidence: number;
}

// ═════════════════════════════════════════════════════════════════════
// PIPELINE
// ═════════════════════════════════════════════════════════════════════

export function executeRiskOrchestrator(
  systemicRisk: Record<string, unknown> | null,
  executionVolatility: Record<string, unknown> | null,
  marketQuality: Record<string, unknown> | null,
  meanReversion: Record<string, unknown> | null
): RiskState | null {

  if (!RISK_WEIGHTS_VALID) return null;

  const weights = RISK_WEIGHTS;

  // ═══════════════════════════════════════════════════════════════════
  // BLOQUE 1 — CIRCUIT BREAKER NIVEL 1
  // ═══════════════════════════════════════════════════════════════════
  if (!systemicRisk || !marketQuality) return null;
  if (!executionVolatility) return null;

  // ═══════════════════════════════════════════════════════════════════
  // BLOQUE 2 — EXTRACCIÓN ESTRICTA
  // ═══════════════════════════════════════════════════════════════════

  const _srs_raw = systemicRisk.systemic_risk_score;
  if (typeof _srs_raw !== 'number' || !Number.isFinite(_srs_raw)) return null;
  if (_srs_raw < 0 || _srs_raw > 1) return null;
  const systemic_risk_score: number = _srs_raw;

  const _vr_raw = systemicRisk.volatility_regime;
  if (
    _vr_raw !== 'TOXIC' && _vr_raw !== 'HIGH_VOL' && _vr_raw !== 'LOW_VOL' &&
    _vr_raw !== 'TRENDING' && _vr_raw !== 'RANGING' && _vr_raw !== 'NORMAL'
  ) return null;
  const volatility_regime: VolatilityRegime = _vr_raw;

  const _tra_raw = systemicRisk.tail_risk_active;
  if (typeof _tra_raw !== 'boolean') return null;
  const tail_risk_active: boolean = _tra_raw;

  const _ed_raw = systemicRisk.expected_drawdown;
  if (typeof _ed_raw !== 'number' || !Number.isFinite(_ed_raw)) return null;
  const expected_drawdown: number = _ed_raw;

  const _bsr_raw = systemicRisk.black_swan_risk;
  if (typeof _bsr_raw !== 'number' || !Number.isFinite(_bsr_raw)) return null;
  if (_bsr_raw < 0 || _bsr_raw > 1) return null;
  const black_swan_risk: number = _bsr_raw;

  const _mqs_raw = marketQuality.market_quality_score;
  if (typeof _mqs_raw !== 'number' || !Number.isFinite(_mqs_raw)) return null;
  if (_mqs_raw < 0 || _mqs_raw > 1) return null;
  const market_quality_score: number = _mqs_raw;

  const _it_raw = marketQuality.market_operability;
  if (typeof _it_raw !== 'boolean') return null;
  const is_tradeable: boolean = _it_raw;

  const _cd_raw = marketQuality.chaos_detected;
  if (typeof _cd_raw !== 'boolean') return null;
  const chaos_detected: boolean = _cd_raw;

  const _ts_raw = marketQuality.tradeability_score;
  if (typeof _ts_raw !== 'number' || !Number.isFinite(_ts_raw)) return null;
  if (_ts_raw < 0 || _ts_raw > 1) return null;
  const tradeability_score: number = _ts_raw;

  let signal_quality: 'HIGH' | 'MEDIUM' | 'LOW' | null = null;
  const _sq_raw = marketQuality.signal_quality;
  if (_sq_raw !== null && _sq_raw !== undefined) {
    if (_sq_raw !== 'HIGH' && _sq_raw !== 'MEDIUM' && _sq_raw !== 'LOW') return null;
    signal_quality = _sq_raw;
  }

  const _enl_raw = executionVolatility.execution_noise_level;
  if (typeof _enl_raw !== 'number' || !Number.isFinite(_enl_raw)) return null;
  if (_enl_raw < 0 || _enl_raw > 1) return null;
  const execution_noise_level: number = _enl_raw;

  const _evq_raw = executionVolatility.execution_volatility_quality;
  if (typeof _evq_raw !== 'number' || !Number.isFinite(_evq_raw)) return null;
  if (_evq_raw < 0 || _evq_raw > 1) return null;
  const execution_volatility_quality: number = _evq_raw;

  const _eci_raw = executionVolatility.execution_confidence_index;
  if (typeof _eci_raw !== 'number' || !Number.isFinite(_eci_raw)) return null;
  if (_eci_raw < 0 || _eci_raw > 1) return null;
  const execution_confidence_index: number = _eci_raw;

  let mrp_score: number | null = null;
  if (meanReversion) {
    const _mrp_raw = meanReversion.mean_reversion_pressure_score;
    // v3: ausente/null = MeanReversion incompleto → drawdown_probability null y
    // rev_bonus 0 (igual que correction_risk y exhaustion_probability). Un valor
    // presente pero inválido (tipo o rango) sigue anulando el orquestador.
    if (_mrp_raw !== null && _mrp_raw !== undefined) {
      if (typeof _mrp_raw !== 'number' || !Number.isFinite(_mrp_raw)) return null;
      if (_mrp_raw < 0 || _mrp_raw > 1) return null;
      mrp_score = _mrp_raw;
    }
  }

  let correction_risk: number | null = null;
  if (meanReversion) {
    const _cr_raw = meanReversion.correction_risk;
    if (_cr_raw !== null && _cr_raw !== undefined) {
      if (typeof _cr_raw !== 'number' || !Number.isFinite(_cr_raw)) return null;
      if (_cr_raw < 0 || _cr_raw > 1) return null;
      correction_risk = _cr_raw;
    }
  }

  let exhaustion_prob: number | null = null;
  if (meanReversion) {
    const _ep_raw = meanReversion.exhaustion_probability;
    if (_ep_raw !== null && _ep_raw !== undefined) {
      if (typeof _ep_raw !== 'number' || !Number.isFinite(_ep_raw)) return null;
      if (_ep_raw < 0 || _ep_raw > 1) return null;
      exhaustion_prob = _ep_raw;
    }
  }

  let deviation_extreme: boolean | null = null;
  if (meanReversion) {
    const _de_raw = meanReversion.deviation_extreme;
    if (_de_raw !== null && _de_raw !== undefined) {
      if (typeof _de_raw !== 'boolean') return null;
      deviation_extreme = _de_raw;
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // BLOQUE 3 — MATEMÁTICA DE FUSIÓN
  // ═══════════════════════════════════════════════════════════════════

  const noise_exec = execution_noise_level;
  const noise_market = 1 - market_quality_score;
  const systemic_amp = 1 + systemic_risk_score * 0.3;

  const market_noise = Math.max(0, Math.min(1,
    (noise_exec * 0.5 + noise_market * 0.5) * systemic_amp
  ));

  // ─────────────────────────────────────────────────────────────────
  // BUG-E FIX (2026-10-01):
  //   chaos_factor anterior: chaos_detected ? 1.0 : 0.3 → factor casi
  //   siempre 0.3 porque chaos_detected requiere TRANSITION + hurst∈[0.4,0.6].
  //   El régimen TOXIC (entropy>0.85, kurtosis>4) merece el mismo peso 1.0.
  //
  //   Floor anterior: max(base, 0.6) → SIEMPRE 0.6 en TOXIC porque base
  //   raramente superaba 0.15. Floor proporcional preserva variabilidad.
  //
  //   Evidencia forense (TICK-20261001-133504-000007):
  //     noise=0.366, systemic=0.6107, chaos_detected=false
  //     base = 0.366 × 0.6107 × 0.3 = 0.0670 → max(0.0670, 0.6) = 0.6 (fijo)
  //   Ahora: factor=1.0 (TOXIC), base=0.2236, floor=0.567, resultado=0.567.
  // ─────────────────────────────────────────────────────────────────
  const chaos_factor = (chaos_detected || volatility_regime === 'TOXIC') ? 1.0 : 0.3;

  const base_toxicity = Math.max(0, Math.min(1,
    noise_exec * systemic_risk_score * chaos_factor
  ));

  const market_toxicity = (volatility_regime === 'TOXIC')
    ? Math.max(base_toxicity, 0.5 + base_toxicity * 0.3)
    : base_toxicity;

  const tail_risk = tail_risk_active
    ? Math.min(1, Math.max(0.6, systemic_risk_score))
    : systemic_risk_score * 0.4;

  const black_swan_probability = black_swan_risk;

  const chaos_proxy_level = Math.max(0, Math.min(1,
    (1 - market_quality_score) * 0.6 +
    systemic_risk_score * 0.4
  ));

  let drawdown_probability: number | null;
  if (meanReversion) {
    if (mrp_score === null || correction_risk === null || exhaustion_prob === null) {
      drawdown_probability = null;
    } else {
      drawdown_probability = Math.max(0, Math.min(1,
        mrp_score * 0.40 +
        correction_risk * 0.35 +
        exhaustion_prob * 0.25
      ));
    }
  } else {
    drawdown_probability = null;
  }

  let environment_state: 'clean' | 'noisy' | 'hostile';

  if (black_swan_risk > weights.w08_blackSwan || tail_risk_active) {
    environment_state = 'hostile';
  } else if (
    chaos_detected ||
    volatility_regime === 'TOXIC' ||
    execution_noise_level > weights.w09_noiseCrit ||
    deviation_extreme === true
  ) {
    environment_state = 'noisy';
  } else if (!is_tradeable) {
    environment_state = 'noisy';
  } else {
    environment_state = 'clean';
  }

  const opportunity_score = Math.max(0, Math.min(1,
    market_quality_score * weights.w10_oppQual +
    execution_volatility_quality * weights.w11_oppVol +
    (1 - tail_risk) * weights.w12_oppTail +
    (1 - execution_noise_level) * weights.w13_oppNoise
  ));

  const rev_bonus: number =
    (mrp_score !== null)
      ? Math.max(0, Math.min(0.3, (1 - mrp_score) * 0.3))
      : 0;

  // ─────────────────────────────────────────────────────────────────
  // BUG-C FIX (2026-10-01):
  //   El systemic_risk_score se restaba a pleno peso (factor 1.0),
  //   forzando RRE estructuralmente negativo incluso en mercados limpios.
  //   Ese score YA está reflejado en opportunity_score, risk_confidence
  //   y market_toxicity; contarlo a pleno peso era doble contabilización.
  //
  //   Evidencia forense (TICK-20261001-133504-000007):
  //     tradeability=0.1064 → (−0.7872)
  //     systemic=0.6107 → (−0.6107)
  //     rev_bonus=0.2553
  //     raw_rre = −1.1426 → RRE = −0.5713 (coincide con trace)
  //   Con factor 0.5: raw_rre = −0.8373 → RRE = −0.4187 (sigue negativo
  //   porque el tick es genuinamente malo — honesto).
  // ─────────────────────────────────────────────────────────────────
  const raw_rre =
    (tradeability_score * 2 - 1) -
    systemic_risk_score * 0.5 +
    rev_bonus;

  const risk_reward_environment = Math.max(-1, Math.min(1, raw_rre / 2));

  const risk_confidence = Math.max(0, Math.min(1,
    market_quality_score * 0.40 +
    execution_confidence_index * 0.40 +
    (1 - systemic_risk_score) * 0.20
  ));

  // ═══════════════════════════════════════════════════════════════════
  // BLOQUE 4 — MAPEO DE ESTADO DINÁMICO
  // ═══════════════════════════════════════════════════════════════════
  let risk_state: RiskStateLabel = 'NORMAL';

  if (environment_state === 'hostile') {
    risk_state = 'SYSTEMIC_RISK_ELEVATED';
  } else if (volatility_regime === 'TOXIC') {
    risk_state = 'TOXIC_VOLATILITY';
  } else if (chaos_detected) {
    risk_state = 'CHAOTIC_NOISE';
  } else if (drawdown_probability !== null && drawdown_probability > weights.w14_ddRisk) {
    risk_state = 'HIGH_DRAWDOWN_RISK';
  } else if (opportunity_score > weights.w15_oppHigh && environment_state === 'clean') {
    risk_state = 'HIGH_OPPORTUNITY';
  } else if (environment_state === 'noisy') {
    risk_state = 'DEGRADED_ENVIRONMENT';
  }

  // ═══════════════════════════════════════════════════════════════════
  // BLOQUE 5 — RETORNO
  // ═══════════════════════════════════════════════════════════════════
  return {
    risk_state,

    market_quality: Number(market_quality_score.toFixed(4)),
    market_noise: Number(market_noise.toFixed(4)),
    market_toxicity: Number(market_toxicity.toFixed(4)),

    tail_risk: Number(tail_risk.toFixed(4)),
    black_swan_probability: Number(black_swan_probability.toFixed(4)),
    chaos_proxy_level: Number(chaos_proxy_level.toFixed(4)),

    drawdown_probability: drawdown_probability === null
      ? null
      : Number(drawdown_probability.toFixed(4)),

    expected_drawdown: Number(expected_drawdown.toFixed(5)),

      signal_quality,
    environment_state,

    risk_reward_environment: Number(risk_reward_environment.toFixed(4)),

    opportunity_score: Number(opportunity_score.toFixed(4)),
    risk_confidence: Number(risk_confidence.toFixed(4))
  };
}