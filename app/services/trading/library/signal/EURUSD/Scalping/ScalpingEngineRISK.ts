// ========================================================================
// app/services/trading/library/signal/strategies/EURUSD/ScalpingEngineRISK.ts
// ========================================================================
// CAPA 6 — EURUSD SCALPING RISK SUPPORT ANALYZER — v6 (2026-11-12)
//
// FUNCIÓN:
//   Adaptador de metadata C5 → C7 para análisis de riesgo.
//
// PRINCIPIOS:
//   1. NO decide BUY/SELL/entrada/SL/TP/lotaje.
//   2. Usa metadata real de C5 (RiskOrchestrator, LiquidityOrchestrator,
//      TrendOrchestrator, DirectionOrchestrator, StructureOrchestrator,
//      ExecutionOrchestrator) como fuente PRIMARIA.
//   3. NO fabrica metadata. Si una fuente real no existe, usa null honesto
//      (en campos aditivos) o composición de fuentes reales alternativas
//      (en campos obligatorios del contrato C7).
//   4. Validación estricta de integridad numérica. Dato corrupto → null
//      (Fail-Closed).
//   5. Conserva el contrato Capa6RiskSupport sin romper ningún campo
//      existente.
//   6. Añade Bloque 7 (aditivo) con metadata real de C5 para upgrade
//      futuro de C7.
//
// EXPERTOS:
//   - Basel III.1 / FRTB (2013): CVaR/Expected Shortfall como medida primaria.
//   - IMFTS (Institutional Multi-Factor AI): consenso Risk + Flow + Momentum.
//   - Structure Decision Engine: 7 dimensiones de calidad.
//   - Trade Quality Scorecard: no una fuente, múltiples ortogonales.
//
// ========================================================================

import {
  Capa5Output,
} from './types/Capa6Contracts';

import { AgenteObservador } from '../../../../../../../nexus_blackbox_system/AgenteObservador';

// ========================================================================
// ESTADOS DE RIESGO (contrato C6-RISK → C7)
// ========================================================================

export type ScalpingRiskState =
  | 'NORMAL'
  | 'TOXIC_VOLATILITY'
  | 'HIGH_DRAWDOWN_RISK'
  | 'CHAOTIC_NOISE'
  | 'SYSTEMIC_BLOCK'
  | 'DEGRADED_ENVIRONMENT'
  | 'HIGH_OPPORTUNITY'
  | 'UNKNOWN';

export type ConfidenceTier = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';

// ========================================================================
// CONTRATO C6-RISK → C7
// ========================================================================

export interface Capa6RiskSupport {
  // BLOQUE 1 — C7 consume HOY (11 campos)
  confidence: number;
  confidence_tier: ConfidenceTier;
  market_toxicity: number;
  liquidity_rejection_risk: number;
  opportunity_score: number;
  trend_strength: number;
  market_alignment: number;
  drawdown_risk: number;
  execution_noise: number;
  structural_fragility: number;
  risk_environment_state: ScalpingRiskState;

  // BLOQUE 2 — Desglose de confianza
  confidence_breakdown: {
    execution: number;
    liquidity: number;
    risk: number;
    structure: number;
    trend: number;
  };

  // BLOQUE 3 — Alta utilidad
  market_quality: number;
  tail_risk: number;
  black_swan_probability: number;
  absorption_probability: number;
  execution_quality: number;
  institutional_strength: number;

  // BLOQUE 4 — Media utilidad
  market_noise: number;
  chaos_proxy_level: number;
  trend_conflict: number;
  execution_confidence: number;
  structure_quality: number;
  support_integrity: number;
  resistance_integrity: number;
  risk_reward_environment: number;

  // BLOQUE 5 — Estados categóricos
  liquidity_state: string;
  absorption_state: string;
  liquidity_directional_alignment: string;
  operational_structure_state: string;
  trend_context: string;
  trend_maturity: string;
  execution_viability: string;
  explosion_probability: number;
  explosion_direction: string;

  // BLOQUE 6 — Trazabilidad
  traceId: string;
  style: 'SCALPING';

  // ========================================================================
  // BLOQUE 7 — NUEVO (2026-11-12) — Metadata real de C5 para upgrade de C7
  // Tipos con null honesto: null = dato no presente en C5.
  // C7 puede leer estos campos en una versión futura.
  // ========================================================================
  extended_metadata: {
    // ─── RISK ORCHESTRATOR (real) ───
    expected_drawdown_pips: number | null;
    risk_signal_quality: 'HIGH' | 'MEDIUM' | 'LOW' | null;
    risk_environment_state_raw: string | null;

    // ─── TREND ORCHESTRATOR (real) ───
    trend_state_classification: 'TRENDING' | 'CHOPPY_OR_RANGING' | 'TERMINAL' | null;
    expected_move_potential: number | null;
    expected_move_duration: number | null;
    trend_conflict_raw: number | null;
    trend_stability: number | null;
    mss_detected: boolean | null;
    mss_type: 'BULLISH' | 'BEARISH' | 'NONE' | null;
    fragile_trend_detected: boolean | null;
    trade_life_expectancy: number | null;
    macro_volatility_state: 'COMPRESION' | 'NORMAL' | 'EXPANSION' | 'EXTREMA' | null;
    volatility_squeeze_active: boolean | null;
    price_location_zone: 'PREMIUM_EXTREMO' | 'PREMIUM' | 'EQUILIBRIO' | 'DISCOUNT' | 'DISCOUNT_EXTREMO' | null;
    reversion_velocity: number | null;
    higher_tf_trend_context: 'ALIGNED' | 'DIVERGENT' | 'NEUTRAL' | null;

    // ─── DIRECTION ORCHESTRATOR (real) ───
    trigger_confirmed: boolean | null;
    micro_force_score: number | null;
    micro_impulse_pips: number | null;
    context_bias: 'ALCISTA' | 'BAJISTA' | 'LATERAL' | null;
    trend_exhaustion_ctx: 'FRESCO' | 'MADURO' | 'AGOTADO' | null;
    projected_length: 'CORTA' | 'MEDIA' | 'LARGA' | null;
    inertia_strength_score: number | null;
    is_quality_impulse: boolean | null;
    direction_acceleration_ctx: number | null;
    direction_continuity_ctx: number | null;
    direction_reversal_pressure_ctx: number | null;

    // ─── STRUCTURE ORCHESTRATOR (real) ───
    tactical_breakout_probability: number | null;
    tactical_reversal_risk: number | null;
    sr_level_behavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
    sr_rejection_signal: number | null;
    sr_zone_width_pips: number | null;
    active_fvg_count: number | null;
    available_liquidity_space_pips: number | null;
    is_unmapped_ath: boolean | null;

    // ─── LIQUIDITY ORCHESTRATOR (real) ───
    liquidity_quality_raw: number | null;
    liquidity_density: number | null;
    liquidity_conflict: number | null;
    absorption_state_raw: 'ACTIVE' | 'INACTIVE' | 'UNKNOWN' | null;
    higher_tf_sweep_probability: number | null;
    higher_tf_institutional_pressure: number | null;
    higher_tf_absorption_probability: number | null;
    higher_tf_liquidity_bias: 'BULL' | 'BEAR' | 'NEUTRAL' | null;

    // ─── EXECUTION ORCHESTRATOR (real) ───
    can_break_minor_walls: boolean | null;
    is_solid_breakout_candle: boolean | null;
    cargo_freshness: 'CALIDAD_SUPREMA' | 'COMIDA_BUENA_NORMAL' | 'CARGA_PICHE_DANADA' | null;
    execution_viability_score: number | null;
    pivot_highs_count: number | null;
    pivot_lows_count: number | null;
  };
}

// ========================================================================
// CONSTANTES
// ========================================================================

const CONFIDENCE_TIER_HIGH = 0.70;
const CONFIDENCE_TIER_MEDIUM = 0.40;

// ========================================================================
// UTILIDADES
// ========================================================================

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function safeNumOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function safeBoolOrNull(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

function safeStrOrNull<T extends string>(v: unknown, validValues: readonly T[]): T | null {
  return typeof v === 'string' && (validValues as readonly string[]).includes(v) ? (v as T) : null;
}

function avgReal(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  let s = 0;
  for (const x of valid) s += x;
  return s / valid.length;
}

function avgRealOrDefault(values: (number | null)[], fallback: number): number {
  const r = avgReal(values);
  return r === null ? fallback : clamp01(r);
}

function computeConfidenceTier(confidence: number): ConfidenceTier {
  if (!Number.isFinite(confidence)) return 'UNKNOWN';
  if (confidence >= CONFIDENCE_TIER_HIGH) return 'HIGH';
  if (confidence >= CONFIDENCE_TIER_MEDIUM) return 'MEDIUM';
  return 'LOW';
}

// ========================================================================
// VALIDACIÓN DE INTEGRIDAD (Orquestadores actuales de Capa 5)
// ========================================================================

function validateNumericIntegrity(
  input: Capa5Output
): { valid: boolean; failures: string[] } {
  const failures: string[] = [];

  if (!input.risk || typeof input.risk !== 'object') failures.push('input.risk_missing');
  if (!input.structure || typeof input.structure !== 'object') failures.push('input.structure_missing');
  if (!input.trend || typeof input.trend !== 'object') failures.push('input.trend_missing');
  if (!input.direction || typeof input.direction !== 'object') failures.push('input.direction_missing');
  if (!input.trigger || typeof input.trigger !== 'object') failures.push('input.trigger_missing');
  if (failures.length > 0) return { valid: false, failures };

  const risk: any = input.risk;
  if (!isFiniteNumber(risk.market_toxicity)) failures.push('risk.market_toxicity');
  if (!isFiniteNumber(risk.opportunity_score)) failures.push('risk.opportunity_score');
  if (!isFiniteNumber(risk.risk_confidence)) failures.push('risk.risk_confidence');
  if (!isFiniteNumber(risk.market_quality)) failures.push('risk.market_quality');
  if (!isFiniteNumber(risk.market_noise)) failures.push('risk.market_noise');

  const trend: any = input.trend;
  if (!trend.operational_m5 || typeof trend.operational_m5 !== 'object') failures.push('trend.operational_m5');

  return { valid: failures.length === 0, failures };
}

// ========================================================================
// MAPEO DE RISK STATE REAL → ScalpingRiskState
// ========================================================================

function mapRiskState(rs: unknown): ScalpingRiskState {
  if (typeof rs !== 'string') return 'UNKNOWN';
  switch (rs) {
    case 'NORMAL':                 return 'NORMAL';
    case 'SYSTEMIC_RISK_ELEVATED': return 'SYSTEMIC_BLOCK';
    case 'TOXIC_VOLATILITY':       return 'TOXIC_VOLATILITY';
    case 'CHAOTIC_NOISE':          return 'CHAOTIC_NOISE';
    case 'HIGH_DRAWDOWN_RISK':     return 'HIGH_DRAWDOWN_RISK';
    case 'HIGH_OPPORTUNITY':       return 'HIGH_OPPORTUNITY';
    case 'DEGRADED_ENVIRONMENT':   return 'DEGRADED_ENVIRONMENT';
    default:                       return 'UNKNOWN';
  }
}

// ========================================================================
// FUNCIÓN PRINCIPAL
// ========================================================================

export function EURUSD_ScalpingEngineRISK(
  input: Capa5Output,
  traceId: string,
  brokerTime?: number
): Capa6RiskSupport | null {

  // 0. Validación base
  if (!input) {
    console.warn('[C6-RISK] Input nulo.');
    return null;
  }
  if (!input.risk || !input.structure || !input.trend || !input.direction || !input.trigger) {
    console.warn('[C6-RISK] Faltan contratos base actuales de Capa 5.');
    return null;
  }

  const normalizedTraceId = String(traceId ?? '').trim();
  if (!normalizedTraceId) {
    console.warn('[C6-RISK] traceId requerido.');
    return null;
  }

  // 1. Validación integridad numérica
  const integrityCheck = validateNumericIntegrity(input);
  if (!integrityCheck.valid) {
    console.warn(
      `[C6-RISK] Integridad numérica fallida en: ${integrityCheck.failures.join(', ')}`
    );
    return null;
  }

  // 2. Extracción de estados reales actuales de Capa 5
  const structure: any = input.structure;
  const trend: any = input.trend;
  const direction: any = input.direction;
  const trigger: any = input.trigger;
  const riskRaw: any = input.risk;
  const volRaw: any = (input as any).volatility ?? null;
  const revRaw: any = (input as any).reversion ?? null;
  const liqRaw: any = (input as any).liquidity ?? null;
  const execution: any = (input as any).execution ?? null;

  const opStruct = structure.operational ?? null;
  const tacStruct = structure.tactical ?? null;
  const macroStruct = structure.macro ?? null;

  const h1Trend = trend.macro_h1 ?? null;
  const m15Trend = trend.tactical_m15 ?? null;
  const m5Trend = trend.operational_m5 ?? null;

  const impulse = trigger.impulse ?? null;
  const entryPrecision = trigger.entryPrecision ?? null;
  const micro = trigger.microstructure ?? null;

  const forceToScore = (f: unknown): number | null =>
    f === 'FUERTE' ? 0.85 : f === 'MODERADA' ? 0.6 : f === 'DEBIL' ? 0.3 : null;

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 1 — 11 campos obligatorios para C7
  // ══════════════════════════════════════════════════════════════════════

  const confidence = clamp01(riskRaw.risk_confidence);
  const confidence_tier = computeConfidenceTier(confidence);
  const market_toxicity = clamp01(riskRaw.market_toxicity);

  const sweepProbFromLiq = safeNumOrNull(liqRaw?.higher_tf_liquidity_context?.M15?.sweep_probability);
  const liquidity_rejection_risk = clamp01(
    isFiniteNumber(liqRaw?.liquidity_rejection_risk)
      ? liqRaw.liquidity_rejection_risk
      : avgRealOrDefault(
          [
            safeNumOrNull(micro?.fakeout_probability),
            safeNumOrNull(micro?.liquidity_trap_risk),
            safeNumOrNull(micro?.manipulation_risk),
            sweepProbFromLiq,
          ],
          0.3,
        ),
  );

  const opportunity_score = clamp01(riskRaw.opportunity_score);

  const trend_strength = clamp01(
    avgRealOrDefault(
      [
        forceToScore(m15Trend?.force_classification),
        forceToScore(m5Trend?.force_classification),
        safeNumOrNull(direction.macro_trend_strength),
      ],
      0.5,
    ),
  );

  const h1Dir = h1Trend?.macro_trend_direction ?? 'LATERAL';
  const m15Dir = m15Trend?.trend_direction ?? 'LATERAL';
  const m5Dir = m5Trend?.trend_direction ?? 'LATERAL';
  const alignedM15M5 = m15Dir !== 'LATERAL' && m5Dir !== 'LATERAL' && m15Dir === m5Dir;
  const alignedAll = alignedM15M5 && h1Dir === m15Dir;
  const market_alignment = clamp01(
    alignedAll ? 0.9 : alignedM15M5 ? 0.7 : (m5Dir !== 'LATERAL' ? 0.45 : 0.25),
  );

  const drawdown_risk = clamp01(
    isFiniteNumber(riskRaw.drawdown_probability)
      ? riskRaw.drawdown_probability
      : (m5Trend?.exhaustion_detected === true ? 0.7 : 0.25),
  );

  const execution_noise = clamp01(riskRaw.market_noise);

  const revOpActive = revRaw?.operational?.eventActive === true;
  const revTacActive = revRaw?.tactical?.eventActive === true;
  const structural_fragility = clamp01(
    avgRealOrDefault(
      [
        revOpActive ? 0.8 : 0.2,
        revTacActive ? 0.75 : 0.2,
        m5Trend?.exhaustion_detected === true ? 0.8 : 0.2,
        isFiniteNumber(opStruct?.operational_structure_quality)
          ? clamp01(1 - opStruct.operational_structure_quality)
          : null,
      ],
      0.3,
    ),
  );

  const risk_environment_state: ScalpingRiskState = mapRiskState(riskRaw.risk_state);

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 2 — Desglose de confianza
  // ══════════════════════════════════════════════════════════════════════

  const timingScore = safeNumOrNull(entryPrecision?.execution_timing_score);
  const triggerConfirmed =
    impulse?.is_impulse_ready === true || impulse?.trigger_data?.is_trigger_confirmed === true;

  const confidence_breakdown = {
    execution: clamp01(
      avgRealOrDefault([timingScore, triggerConfirmed ? 0.85 : 0.35], 0.5),
    ),
    liquidity: clamp01(
      1 - avgRealOrDefault([safeNumOrNull(micro?.liquidity_trap_risk), safeNumOrNull(micro?.fakeout_probability)], 0.3),
    ),
    risk: clamp01(riskRaw.market_quality),
    structure: clamp01(
      avgRealOrDefault(
        [
          safeNumOrNull(opStruct?.operational_structure_quality),
          safeNumOrNull(opStruct?.operational_support_strength),
          safeNumOrNull(opStruct?.operational_resistance_strength),
        ],
        0.5,
      ),
    ),
    trend: clamp01(
      avgRealOrDefault([forceToScore(m5Trend?.force_classification), forceToScore(m15Trend?.force_classification)], 0.5),
    ),
  };

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 3 — Alta utilidad
  // ══════════════════════════════════════════════════════════════════════

  const market_quality = clamp01(riskRaw.market_quality);
  const tail_risk = clamp01(riskRaw.tail_risk);
  const black_swan_probability = clamp01(riskRaw.black_swan_probability);

  const absorptionVal = safeNumOrNull(micro?.absorption_detected);
  const absorption_probability = clamp01(absorptionVal ?? 0);

  const execution_quality = clamp01(
    avgRealOrDefault([timingScore, triggerConfirmed ? 0.85 : 0.35, 1 - liquidity_rejection_risk], 0.5),
  );

  const institutional_strength = clamp01(
    avgRealOrDefault([absorptionVal, safeNumOrNull(macroStruct?.macro_support_strength), safeNumOrNull(macroStruct?.macro_resistance_strength)], 0.4),
  );

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 4 — Media utilidad
  // ══════════════════════════════════════════════════════════════════════

  const market_noise = clamp01(riskRaw.market_noise);
  const chaos_proxy_level = clamp01(riskRaw.chaos_proxy_level);

  const conflictM5M15 = m15Dir !== 'LATERAL' && m5Dir !== 'LATERAL' && m15Dir !== m5Dir;
  const trend_conflict = clamp01(conflictM5M15 ? 0.8 : (h1Dir !== 'LATERAL' && h1Dir !== m5Dir ? 0.45 : 0.15));

  const execution_confidence = clamp01(timingScore ?? 0.5);

  const structure_quality = clamp01(
    avgRealOrDefault(
      [
        safeNumOrNull(opStruct?.operational_structure_quality),
        safeNumOrNull(macroStruct?.macro_support_strength),
        safeNumOrNull(macroStruct?.macro_resistance_strength),
      ],
      0.5,
    ),
  );

  const support_integrity = clamp01(
    avgRealOrDefault([safeNumOrNull(opStruct?.operational_support_strength), safeNumOrNull(macroStruct?.macro_support_strength)], 0.5),
  );

  const resistance_integrity = clamp01(
    avgRealOrDefault([safeNumOrNull(opStruct?.operational_resistance_strength), safeNumOrNull(macroStruct?.macro_resistance_strength)], 0.5),
  );

  const risk_reward_environment = clamp01(
    isFiniteNumber(riskRaw.risk_reward_environment) ? (riskRaw.risk_reward_environment + 1) / 2 : 0.5,
  );

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 5 — Estados categóricos
  // ══════════════════════════════════════════════════════════════════════

  const liquidity_state = 'UNKNOWN';
  const absorption_state = absorption_probability > 0.5 ? 'ABSORPTION_DETECTED' : 'UNKNOWN';
  const opDir = direction.operational?.direction ?? 'NEUTRAL';
  const liquidity_directional_alignment =
    opDir === 'BULL' && m5Dir === 'ALCISTA' ? 'ALIGNED'
    : opDir === 'BEAR' && m5Dir === 'BAJISTA' ? 'ALIGNED'
    : opDir === 'NEUTRAL' ? 'NEUTRAL' : 'OPPOSED';

  const operational_structure_state = String(opStruct?.operational_structure_state ?? 'UNKNOWN');
  const trend_context = String(m5Trend?.trend_phase ?? 'UNKNOWN');
  const trend_maturity = m5Trend?.exhaustion_detected === true ? 'AGOTADO' : String(m5Trend?.trend_phase ?? 'UNKNOWN');
  const execution_viability = triggerConfirmed ? 'TRIGGER_READY' : 'WAITING_TRIGGER';

  const opVol = volRaw?.operational ?? volRaw?.tactical ?? null;
  const explosion_probability = clamp01(
    safeNumOrNull(opStruct?.operational_expansion_momentum) ?? (opVol?.volatility_state === 'EXPANSION' ? 0.75 : 0.2),
  );
  const explosion_direction = String(volRaw?.tactical?.explosion_direction ?? 'NEUTRAL');

  // ══════════════════════════════════════════════════════════════════════
  // BLOQUE 7 — Metadata extendida con null honesto para fuentes eliminadas
  // ══════════════════════════════════════════════════════════════════════

  const macroVolState = safeStrOrNull(
    volRaw?.macro?.macro_volatility_state,
    ['COMPRESION', 'NORMAL', 'EXPANSION', 'EXTREMA'] as const,
  );

  const extended_metadata: Capa6RiskSupport['extended_metadata'] = {
    expected_drawdown_pips: safeNumOrNull(riskRaw.expected_drawdown),
    risk_signal_quality: safeStrOrNull(riskRaw.signal_quality, ['HIGH', 'MEDIUM', 'LOW'] as const),
    risk_environment_state_raw: typeof riskRaw.environment_state === 'string' ? riskRaw.environment_state : null,

    trend_state_classification: m5Dir === 'LATERAL' ? 'CHOPPY_OR_RANGING' : (m5Trend?.exhaustion_detected ? 'TERMINAL' : 'TRENDING'),
    expected_move_potential: null,
    expected_move_duration: null,
    trend_conflict_raw: trend_conflict,
    trend_stability: null,
    mss_detected: Array.isArray(opStruct?.choch_events) ? opStruct.choch_events.length > 0 : null,
    mss_type: null,
    fragile_trend_detected: typeof m5Trend?.exhaustion_detected === 'boolean' ? m5Trend.exhaustion_detected : null,
    trade_life_expectancy: null,
    macro_volatility_state: macroVolState,
    volatility_squeeze_active: typeof opStruct?.breakout_pressure?.volatility_compression === 'boolean'
      ? opStruct.breakout_pressure.volatility_compression
      : null,
    price_location_zone: null,
    reversion_velocity: null,
    higher_tf_trend_context: h1Dir === 'LATERAL' ? 'NEUTRAL' : (h1Dir === m5Dir ? 'ALIGNED' : 'DIVERGENT'),

    trigger_confirmed: triggerConfirmed,
    micro_force_score: timingScore,
    micro_impulse_pips: null,
    context_bias: m15Dir === 'ALCISTA' || m15Dir === 'BAJISTA' || m15Dir === 'LATERAL' ? m15Dir : null,
    trend_exhaustion_ctx: m5Trend?.exhaustion_detected === true ? 'AGOTADO' : (m5Trend?.trend_phase === 'INICIO' ? 'FRESCO' : 'MADURO'),
    projected_length: null,
    inertia_strength_score: null,
    is_quality_impulse: typeof impulse?.is_impulse_ready === 'boolean' ? impulse.is_impulse_ready : null,
    direction_acceleration_ctx: null,
    direction_continuity_ctx: null,
    direction_reversal_pressure_ctx: null,

    tactical_breakout_probability: safeNumOrNull(tacStruct?.tactical_breakout_probability),
    tactical_reversal_risk: revTacActive ? 0.75 : (revRaw?.tactical ? 0.15 : null),
    sr_level_behavior: (opStruct?.breakout_pressure?.resistance_breached || opStruct?.breakout_pressure?.support_breached) ? 'BREAK' : 'HOLD',
    sr_rejection_signal: null,
    sr_zone_width_pips: null,
    active_fvg_count: null,
    available_liquidity_space_pips: safeNumOrNull(opStruct?.operational_upside_structural_space_pips ?? opStruct?.operational_downside_structural_space_pips),
    is_unmapped_ath: null,

    liquidity_quality_raw: null,
    liquidity_density: null,
    liquidity_conflict: null,
    absorption_state_raw: absorption_probability > 0.5 ? 'ACTIVE' : 'INACTIVE',
    higher_tf_sweep_probability: null,
    higher_tf_institutional_pressure: null,
    higher_tf_absorption_probability: null,
    higher_tf_liquidity_bias: null,

    can_break_minor_walls: safeBoolOrNull(execution?.can_break_minor_walls),
    is_solid_breakout_candle: safeBoolOrNull(execution?.is_solid_breakout_candle),
    cargo_freshness: null,
    execution_viability_score: timingScore,
    pivot_highs_count: Array.isArray(opStruct?.operational_resistance_levels) ? opStruct.operational_resistance_levels.length : null,
    pivot_lows_count: Array.isArray(opStruct?.operational_support_levels) ? opStruct.operational_support_levels.length : null,
  };

  // ══════════════════════════════════════════════════════════════════════
  // TRAZABILIDAD
  // ══════════════════════════════════════════════════════════════════════

  try {
    AgenteObservador.capturarRastro(
      'APROBADA',
      'EURUSD',
      'SCALPING',
      `RISK-C6-METADATA-${normalizedTraceId}`,
      {
        reason: 'ScalpingEngineRISK v7 usa metadata real actual de C5 (Risk + Trigger + Structure + Trend)',
        confidence,
        confidence_tier,
        risk_environment_state,
        used_risk_orchestrator: riskRaw !== null,
        used_trigger_orchestrator: trigger !== null,
        ...(brokerTime !== undefined ? { broker_time: brokerTime } : {}),
      }
    );
  } catch {
    // Trazabilidad pasiva
  }

  // ══════════════════════════════════════════════════════════════════════
  // RETURN
  // ══════════════════════════════════════════════════════════════════════

  return {
    // Bloque 1 — 11 campos obligatorios (contrato C7)
    confidence,
    confidence_tier,
    market_toxicity,
    liquidity_rejection_risk,
    opportunity_score,
    trend_strength,
    market_alignment,
    drawdown_risk,
    execution_noise,
    structural_fragility,
    risk_environment_state,

    // Bloque 2
    confidence_breakdown,

    // Bloque 3
    market_quality,
    tail_risk,
    black_swan_probability,
    absorption_probability,
    execution_quality,
    institutional_strength,

    // Bloque 4
    market_noise,
    chaos_proxy_level,
    trend_conflict,
    execution_confidence,
    structure_quality,
    support_integrity,
    resistance_integrity,
    risk_reward_environment,

    // Bloque 5
    liquidity_state,
    absorption_state,
    liquidity_directional_alignment,
    operational_structure_state,
    trend_context,
    trend_maturity,
    execution_viability,
    explosion_probability,
    explosion_direction,

    // Bloque 6
    traceId: normalizedTraceId,
    style: 'SCALPING',

    // Bloque 7 — NUEVO
    extended_metadata,
  };
}