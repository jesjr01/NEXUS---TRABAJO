// ========================================================================
// app/services/trading/library/risk/strategies/EURUSD/ScalpingRisk.ts
// ========================================================================
// MOTOR DE RIESGO PARA SCALPING (CONTEXTO 5M) — EUR/USD
//
// v2 — ADAPTADO A NUEVA C6-RISK
//
// CAMBIOS v1 → v2:
//   - liquidity_trap_risk → liquidity_rejection_risk (rename + recalibrar w37)
//   - market_volatility → risk_environment_state (rename semántico)
//
// RESPONSABILIDAD: sin cambios.
// Capa 7 NO decide BUY/SELL. NO modifica límites de C6.
// ========================================================================

import { Capa6ToCapa7Payload } from './EURUSD_RiskRouter';
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';

function rejectC7(
  traceId: string | undefined,
  rejectCode: string,
  rejectDetail: string,
  diagnosticData?: Record<string, any>
): null {
  console.warn(`[ScalpingRisk] RECHAZO C7: [${rejectCode}] ${rejectDetail}`);
  try {
    AgenteObservador.capturarRastro(
      'RECHAZADA',
      'EURUSD',
      'SCALPING',
      `RECHAZO-C7-${traceId || Date.now()}`,
      {
        traceId: traceId || `UNKNOWN-${Date.now()}`,
        symbol: 'EURUSD',
        style: 'SCALPING',
        layer: 'CAPA_7_DRE',
        rejectCode,
        rejectDetail,
        timestamp: Date.now(),
        metrics: diagnosticData || {}
      }
    );
  } catch {
    // Fail-silent: el ciclo operativo nunca se detiene
  }
  return null;
}

// ========================================================================
// CONTRATO DE ENTRADA
// ========================================================================

export interface ScalpingRiskInput {
  decision: Capa6ToCapa7Payload;
  riskSupport: any;

  account: {
    equity: number;
    leverage: number;
    tickValue: number;
    tickSize: number;
    volumeMin: number;
    volumeStep: number;
    volumeMax: number;
    stopLevel: number;
  };

  riskMode?: 'CONSERVADOR' | 'BALANCEADO' | 'AGRESIVO';
}

// ========================================================================
// CONTRATO OFICIAL DE SALIDA: CAPA 7 → CAPA 8
// ========================================================================

export interface ScalpingRiskOutput {
  symbol: string;
  action: 'BUY' | 'SELL';
  style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION';
  traceId: string;

  hardLimits: {
    slMinPips: number;
    slMaxPips: number;
    tpMinPips: number;
    tpMaxPips: number;
  };

  lotSize: number;
  slPips: number;
  tpPips: number;
  riskAmountUSD: number;
  leverage: number;
  allowedAdjustmentPips: number;
  expirationSeconds: number;
}

// ========================================================================
// HELPERS
// ========================================================================

function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function roundToStep(value: number, step: number): number {
  if (!isFinitePositive(step)) return value;
  const units = Math.floor(value / step);
  return units * step;
}

// ========================================================================
// PONDERACIONES DE RIESGO INSTITUCIONAL POR DEFECTO (BLINDAJE DEFENSIVO)
// ========================================================================

export const DEFAULT_RISK_WEIGHTS = {
  w30_scalpRisk: 1.0,
  w31_intraRisk: 1.5,
  w32_swingRisk: 2.0,
  w33_posRisk: 2.5,
  w34_consMod: 0.75,
  w35_agrMod: 1.25,
  w36_toxPen: 0.8,
  w37_trapPen: 0.5,
  w38_ddPen: 0.7,
  w39_noiseSl: 0.5,
  w40_fragSl: 0.5,
  w41_trapSl: 0.5,
};

// ========================================================================
// FUNCIÓN PRINCIPAL
// ========================================================================

export function ScalpingRisk(
  input: ScalpingRiskInput,
  rawWeights?: any
): ScalpingRiskOutput | null {
  const weights = { ...DEFAULT_RISK_WEIGHTS, ...(rawWeights || {}) };

  // ----------------------------------------------------------------------
  // 0. VALIDACIÓN ESTRUCTURAL
  // ----------------------------------------------------------------------

  if (!input || !input.decision || !input.account) {
    return rejectC7(undefined, 'INPUT_MISSING', 'Entrada inexistente en ScalpingRisk (decision o account nula)');
  }

  const { decision, account } = input;
  const riskMode = input.riskMode ?? 'BALANCEADO';

  // ----------------------------------------------------------------------
  // 1. VALIDACIÓN DEL ESTADO REAL DE CUENTA/BROKER
  // ----------------------------------------------------------------------

  const {
    equity,
    leverage,
    tickValue,
    tickSize,
    volumeMin,
    volumeStep,
    volumeMax,
    stopLevel,
  } = account;

  if (!isFinitePositive(equity)) {
    return rejectC7(decision?.traceId, 'INVALID_EQUITY', `Equity inválida: ${equity}`, { equity });
  }

  if (!isFinitePositive(leverage)) {
    return rejectC7(decision?.traceId, 'INVALID_LEVERAGE', `Leverage inválido: ${leverage}`, { leverage });
  }

  if (!isFinitePositive(tickValue)) {
    return rejectC7(decision?.traceId, 'INVALID_TICK_VALUE', `tickValue inválido: ${tickValue}`, { tickValue });
  }

  if (!isFinitePositive(tickSize)) {
    return rejectC7(decision?.traceId, 'INVALID_TICK_SIZE', `tickSize inválido: ${tickSize}`, { tickSize });
  }

  if (!isFinitePositive(volumeMin) ||
      !isFinitePositive(volumeStep) ||
      !isFinitePositive(volumeMax) ||
      volumeMin > volumeMax) {
    return rejectC7(decision?.traceId, 'INVALID_VOLUME_PARAMS', `Parámetros de volumen inválidos (min: ${volumeMin}, step: ${volumeStep}, max: ${volumeMax})`, { volumeMin, volumeStep, volumeMax });
  }

  if (!Number.isFinite(stopLevel) || stopLevel < 0) {
    return rejectC7(decision?.traceId, 'INVALID_STOP_LEVEL', `stopLevel inválido: ${stopLevel}`, { stopLevel });
  }

  // ----------------------------------------------------------------------
  // 2. LECTURA DE DECISIÓN
  //
  // NOTA v2:
  //   El contrato de decisión (Capa6ToCapa7Payload) debe exponer:
  //     - risk_modulators.liquidity_rejection_risk (rename desde liquidity_trap_risk)
  //     - lot_helpers.risk_environment_state (rename desde market_volatility)
  //
  //   Ese cambio de nombres debe aplicarse en EURUSD_RiskRouter.ts y en
  //   la definición del tipo Capa6ToCapa7Payload.
  // ----------------------------------------------------------------------

  const {
    action,
    symbol,
    style,
    technical_limits,
    risk_modulators,
    lot_helpers,
    traceId,
  } = decision;

  if (!action || !symbol || !style || !traceId ||
      !technical_limits || !risk_modulators || !lot_helpers) {
    return rejectC7(decision?.traceId, 'INCOMPLETE_DECISION_CONTRACT', 'Contrato de decisión incompleto en Capa 7', { decision });
  }

  const {
    sl_range_pips,
    tp_range_pips,
    recommended_rr,
  } = technical_limits;

  // ────────────────────────────────────────────────────────────────
  // CAMBIO v2 #1: liquidity_trap_risk → liquidity_rejection_risk
  // ────────────────────────────────────────────────────────────────
  const {
    confidence,
    market_toxicity,
    liquidity_rejection_risk,   // ← RENOMBRADO
    opportunity_score,
    trend_strength,
    market_alignment,
    drawdown_risk,
  } = risk_modulators;

  // ────────────────────────────────────────────────────────────────
  // CAMBIO v2 #2: market_volatility → risk_environment_state
  // ────────────────────────────────────────────────────────────────
  const {
    execution_noise,
    structural_fragility,
    risk_environment_state,     // ← RENOMBRADO
  } = lot_helpers;

  // ----------------------------------------------------------------------
  // 3. VALIDACIÓN DE RANGOS INMUTABLES
  // ----------------------------------------------------------------------

  if (
    !Number.isFinite(sl_range_pips.min) ||
    !Number.isFinite(sl_range_pips.max) ||
    !Number.isFinite(tp_range_pips.min) ||
    !Number.isFinite(tp_range_pips.max) ||
    sl_range_pips.min <= 0 ||
    tp_range_pips.min <= 0 ||
    sl_range_pips.min > sl_range_pips.max ||
    tp_range_pips.min > tp_range_pips.max
  ) {
    console.warn('[ScalpingRisk] Rangos técnicos inválidos.');
    return null;
  }

  const numericMetadata = [
    confidence,
    market_toxicity,
    liquidity_rejection_risk,   // ← actualizado
    opportunity_score,
    trend_strength,
    market_alignment,
    drawdown_risk,
    execution_noise,
    structural_fragility,
    recommended_rr,
  ];

  if (numericMetadata.some(value => !Number.isFinite(value))) {
    console.warn('[ScalpingRisk] Metadata numérica inválida.');
    return null;
  }

  // Los moduladores probabilísticos/normalizados se acotan para impedir
  // que un dato corrupto produzca un riesgo matemáticamente imposible.
  const c = clamp(confidence, 0, 1);
  const toxicity = clamp(market_toxicity, 0, 1);
  const trapRisk = clamp(liquidity_rejection_risk, 0, 1);   // ← actualizado
  const opportunity = clamp(opportunity_score, 0, 1);
  const trendStrength = clamp(Math.abs(trend_strength), 0, 1);
  const alignment = clamp(market_alignment, 0, 1);
  const drawdownRisk = clamp(drawdown_risk, 0, 1);
  const executionNoise = clamp(execution_noise, 0, 1);
  const fragility = clamp(structural_fragility, 0, 1);

  // ----------------------------------------------------------------------
  // 4. RIESGO BASE
  // ----------------------------------------------------------------------

  let baseRiskPercent: number;

  switch (style) {
    case 'SCALPING':
      baseRiskPercent = weights.w30_scalpRisk;
      break;

    case 'INTRADAY':
      baseRiskPercent = weights.w31_intraRisk;
      break;

    case 'SWING':
      baseRiskPercent = weights.w32_swingRisk;
      break;

    case 'POSITION':
      baseRiskPercent = weights.w33_posRisk;
      break;

    default:
      console.warn('[ScalpingRisk] Style no soportado.');
      return null;
  }

  switch (riskMode) {
    case 'CONSERVADOR':
      baseRiskPercent *= weights.w34_consMod;
      break;

    case 'BALANCEADO':
      break;

    case 'AGRESIVO':
      baseRiskPercent *= weights.w35_agrMod;
      break;
  }

  // ----------------------------------------------------------------------
  // 5. MODULACIÓN DEL RIESGO
  //
  // NOTA v2:
  //   w37_trapPen DEBE RECALIBRARSE.
  //   El campo recibido cambió de "solo trap" a "agregado trap+fakeout+sweep".
  //   Los valores serán mayores en promedio. El peso original penalizará
  //   con más fuerza de la que fue calibrada.
  //   Sugerencia: reducir w37_trapPen ~40% hasta nueva calibración con datos.
  // ----------------------------------------------------------------------

  let riskPercent = baseRiskPercent;

  riskPercent *= c;
  riskPercent *= (1 - toxicity * weights.w36_toxPen);
  riskPercent *= (1 - trapRisk * weights.w37_trapPen);   // ← recalibrar w37
  riskPercent *= (0.8 + opportunity * 0.4);
  riskPercent *= (0.9 + trendStrength * 0.2);
  riskPercent *= (0.8 + alignment * 0.4);
  riskPercent *= (1 - drawdownRisk * weights.w38_ddPen);

  riskPercent = clamp(riskPercent, 0.25, 3.0);

  // ----------------------------------------------------------------------
  // 6. SL ÓPTIMO DENTRO DEL RANGO DURO RECIBIDO
  // ----------------------------------------------------------------------

  const noiseFactor =
    executionNoise > 0.5
      ? (executionNoise - 0.5) * weights.w39_noiseSl
      : 0;

  const fragilityFactor =
    fragility > 0.6
      ? (fragility - 0.6) * weights.w40_fragSl
      : 0;

  const trapFactor =
    trapRisk > 0.5
      ? (trapRisk - 0.5) * weights.w41_trapSl
      : 0;

  let expansionFactor = Math.min(
    1,
    (noiseFactor * 0.4) +
    (fragilityFactor * 0.4) +
    (trapFactor * 0.2)
  );

  const strengthReduction =
    (trendStrength * 0.5) +
    (alignment * 0.5);

  expansionFactor = Math.max(
    0,
    expansionFactor - strengthReduction * 0.3
  );

  const slRange =
    sl_range_pips.max - sl_range_pips.min;

  let slPips = Math.round(
    sl_range_pips.min +
    (slRange * expansionFactor)
  );

  slPips = clamp(
    slPips,
    sl_range_pips.min,
    sl_range_pips.max
  );

  // ----------------------------------------------------------------------
  // 7. RESTRICCIÓN DEL BROKER PARA SL
  // ----------------------------------------------------------------------

  const pointsPerPip = 10;
  const brokerMinPips = Math.ceil(
    stopLevel / pointsPerPip
  );

  if (slPips < brokerMinPips) {
    if (brokerMinPips > sl_range_pips.max) {
      console.warn(
        '[ScalpingRisk] stopLevel del broker supera el SL máximo permitido.'
      );
      return null;
    }

    slPips = Math.max(slPips, brokerMinPips);
  }

  slPips = clamp(
    slPips,
    sl_range_pips.min,
    sl_range_pips.max
  );

  // ----------------------------------------------------------------------
  // 8. TP ÓPTIMO
  // ----------------------------------------------------------------------

  const safeRR = Math.max(0, recommended_rr);

  let tpPips = Math.round(
    slPips * safeRR
  );

  const confidenceBoost =
    c > 0.7
      ? (c - 0.7) * weights.w42_confTp
      : 0;

  const opportunityBoost =
    opportunity > 0.6
      ? (opportunity - 0.6) * 2.5
      : 0;

  let tpMultiplier =
    1 +
    (confidenceBoost * 0.3) +
    (opportunityBoost * 0.2);

  if (drawdownRisk > 0.5) {
    tpMultiplier *=
      1 - ((drawdownRisk - 0.5) * 0.5);
  }

  tpPips = Math.round(
    tpPips * tpMultiplier
  );

  tpPips = clamp(
    tpPips,
    tp_range_pips.min,
    tp_range_pips.max
  );

  // ----------------------------------------------------------------------
  // 9. RESTRICCIÓN DEL BROKER PARA TP
  // ----------------------------------------------------------------------

  if (tpPips < brokerMinPips) {
    if (brokerMinPips > tp_range_pips.max) {
      return rejectC7(traceId, 'STOP_LEVEL_EXCEEDS_TP_MAX', `stopLevel del broker (${brokerMinPips} pips) supera el TP máximo permitido (${tp_range_pips.max} pips)`, { brokerMinPips, tp_range_pips });
    }

    tpPips = Math.max(tpPips, brokerMinPips);
  }

  tpPips = clamp(
    tpPips,
    tp_range_pips.min,
    tp_range_pips.max
  );

  if (slPips <= 0 || tpPips <= 0) {
    return rejectC7(traceId, 'INVALID_SL_TP', `SL o TP calculados inválidos (slPips: ${slPips}, tpPips: ${tpPips})`, { slPips, tpPips, technical_limits });
  }

  // ----------------------------------------------------------------------
  // 10. CAPITAL DE RIESGO Y LOTE
  // ----------------------------------------------------------------------

  const riskAmountUSD =
    (equity * riskPercent) / 100;

  if (!Number.isFinite(riskAmountUSD) || riskAmountUSD <= 0) {
    return rejectC7(traceId, 'INVALID_RISK_AMOUNT', `riskAmountUSD inválido: ${riskAmountUSD}`, { equity, riskPercent });
  }

  const pipSizeEURUSD = 0.0001;
  const tickToPipFactor = Math.max(1, Math.round(pipSizeEURUSD / tickSize));
  const pipValuePerLot = tickValue * tickToPipFactor;

  let rawLotSize =
    riskAmountUSD /
    (slPips * pipValuePerLot);

  if (!Number.isFinite(rawLotSize) || rawLotSize <= 0) {
    return rejectC7(traceId, 'INVALID_RAW_LOT', `Lote bruto calculado inválido: ${rawLotSize}`, { riskAmountUSD, slPips, tickValue });
  }

  let lotSize = roundToStep(
    rawLotSize,
    volumeStep
  );

  if (lotSize < volumeMin) {
    return rejectC7(traceId, 'LOT_BELOW_MINIMUM', `Lote calculado ${lotSize} inferior al mínimo del broker ${volumeMin}`, { rawLotSize, lotSize, volumeMin, equity, riskAmountUSD, slPips });
  }

  lotSize = Math.min(
    lotSize,
    volumeMax
  );

  lotSize =
    Math.round(lotSize * 10000) / 10000;

  // ----------------------------------------------------------------------
  // 11. PARÁMETROS DE EJECUCIÓN
  //
  // CAMBIO v2 #2 (uso): la condición ahora lee risk_environment_state.
  // Los valores de comparación siguen siendo válidos porque los strings
  // ('TOXIC_VOLATILITY', 'CHAOTIC_NOISE', 'HIGH_DRAWDOWN_RISK') se
  // mantienen idénticos en el nuevo contrato.
  // ----------------------------------------------------------------------

  let allowedAdjustmentPips: number;
  let expirationSeconds: number;

  switch (style) {
    case 'SCALPING':
      allowedAdjustmentPips = 3;
      expirationSeconds = 30;
      break;

    case 'INTRADAY':
      allowedAdjustmentPips = 5;
      expirationSeconds = 60;
      break;

    case 'SWING':
      allowedAdjustmentPips = 8;
      expirationSeconds = 120;
      break;

    case 'POSITION':
      allowedAdjustmentPips = 10;
      expirationSeconds = 300;
      break;

    default:
      return rejectC7(traceId, 'UNSUPPORTED_STYLE', `Estilo no soportado en ScalpingRisk: ${style}`, { style });
  }

  if (
    risk_environment_state === 'TOXIC_VOLATILITY' ||
    risk_environment_state === 'CHAOTIC_NOISE'
  ) {
    allowedAdjustmentPips =
      Math.round(allowedAdjustmentPips * 1.5);

    expirationSeconds =
      Math.max(
        15,
        Math.round(expirationSeconds * 0.6)
      );

  } else if (
    risk_environment_state === 'HIGH_DRAWDOWN_RISK'
  ) {
    allowedAdjustmentPips =
      Math.round(allowedAdjustmentPips * 1.2);

    expirationSeconds =
      Math.max(
        20,
        Math.round(expirationSeconds * 0.8)
      );
  }

  // ----------------------------------------------------------------------
  // 12. SALIDA
  // ----------------------------------------------------------------------

  const output: ScalpingRiskOutput = {
    symbol,
    action,
    style,
    traceId,

    hardLimits: {
      slMinPips: sl_range_pips.min,
      slMaxPips: sl_range_pips.max,
      tpMinPips: tp_range_pips.min,
      tpMaxPips: tp_range_pips.max,
    },

    lotSize,
    slPips,
    tpPips,
    riskAmountUSD:
      Math.round(riskAmountUSD * 100) / 100,
    leverage,
    allowedAdjustmentPips,
    expirationSeconds,
  };

  // ----------------------------------------------------------------------
  // 13. VALIDACIÓN FINAL
  // ----------------------------------------------------------------------

  if (
    output.lotSize <= 0 ||
    output.slPips <= 0 ||
    output.tpPips <= 0 ||
    output.riskAmountUSD <= 0 ||
    output.hardLimits.slMinPips <= 0 ||
    output.hardLimits.slMaxPips < output.hardLimits.slMinPips ||
    output.hardLimits.tpMinPips <= 0 ||
    output.hardLimits.tpMaxPips < output.hardLimits.tpMinPips
  ) {
    return rejectC7(traceId, 'INCOHERENT_OUTPUT', 'Salida final incoherente en cotas duras o lote', { output });
  }

  return output;
}
