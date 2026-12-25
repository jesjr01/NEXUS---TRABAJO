// ========================================================================
// app/services/trading/library/risk/strategies/EURUSD/PositionRisk.ts
// ========================================================================
// MOTOR DE RIESGO PARA POSITION (CONTEXTO 4H) — EUR/USD
// Basado en Pipeline Secuencial de 5 etapas.
//
// ENTRADA:
//   - decision: Capa6ToCapa7Payload (acción, límites, moduladores, ayudantes, traceId)
//   - account: Objeto unificado que el Router debe ensamblar desde:
//              Account State (equity, leverage) + Broker Params (tickSize, stopLevel, volumeMin, etc.)
//   - riskMode (opcional): CONSERVADOR | BALANCEADO | AGRESIVO
//
// SALIDA:
//   - PositionRiskOutput (Capa7ToCapa8Payload) o null si se aborta.
//
// RESPONSABILIDAD ÚNICA:
//   Calcular el riesgo monetario (lote, SL/TP exactos, expiración)
//   basándose en la decisión de Capa 6 y los datos reales de la cuenta.
//   NO tiene conexiones a MT5, NO decide dirección, NO incluye NQCL.
//   El Router superior debe capturar el null y abortar el pipeline.
//
// 🔧 REPARACIONES APLICADAS (2026-08-11):
//   1. traceId sincronizado en contrato de entrada y extracción.
//   2. Validación de TP contra stopLevel (Points vs Pips).
//   3. Ajustes paramétricos para estilo Position (4H):
//      - baseRiskPercent: 3.0 (vs 2.5 en Swing)
//      - allowedAdjustmentPips base: 10 (vs 8)
//      - expirationSeconds base: 300 (vs 120)
// ========================================================================

import { Capa6ToCapa7Payload } from './EURUSD_RiskRouter';

// ========================================================================
// CONTRATO DE ENTRADA (METADATA DISPONIBLE PARA CAPA 7)
// ========================================================================

export interface PositionRiskInput {
  // ─── 1. Decisión de Capa 6 (inmutable) ───
  decision: Capa6ToCapa7Payload;

  // ─── 2. Datos de la cuenta (ENSAMBLADOS POR EL ROUTER) ───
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

  // ─── 3. Contexto adicional ───
  riskMode?: 'CONSERVADOR' | 'BALANCEADO' | 'AGRESIVO';
}

// ========================================================================
// CONTRATO DE SALIDA (CAPA 7 → CAPA 8)
// ========================================================================

export interface PositionRiskOutput {
  // ─── 1. Inmutable desde Capa 6 ───
  symbol: string;
  action: 'BUY' | 'SELL';
  style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION';
  traceId: string;

  // ─── 2. Límites duros ───
  hardLimits: {
    slMinPips: number;
    slMaxPips: number;
    tpMinPips: number;
    tpMaxPips: number;
  };

  // ─── 3. Cálculos de Capa 7 ───
  lotSize: number;
  slPips: number;
  tpPips: number;
  riskAmountUSD: number;
  leverage: number;
  allowedAdjustmentPips: number;
  expirationSeconds: number;
}

// ========================================================================
// FUNCIÓN PRINCIPAL (PIPELINE SECUENCIAL DE 5 ETAPAS)
// ========================================================================

export function PositionRisk(input: PositionRiskInput): PositionRiskOutput | null {

  const { decision, account, riskMode = 'BALANCEADO' } = input;

  // ── Validación de entrada mínima ──
  if (!decision || !account || account.equity <= 0) {
    console.warn('[PositionRisk] ⛔ Datos de entrada inválidos (decision o account nulos/equity cero).');
    return null;
  }

  // ── Extraer metadata de Capa 6 ──
  const { action, symbol, style, technical_limits, risk_modulators, lot_helpers, traceId } = decision;
  const { sl_range_pips, tp_range_pips, recommended_rr } = technical_limits;
  const { confidence, market_toxicity, liquidity_rejection_risk: liquidity_trap_risk, opportunity_score, trend_strength, market_alignment, drawdown_risk } = risk_modulators;
  const { execution_noise, structural_fragility, risk_environment_state: market_volatility } = lot_helpers;

  const { equity, leverage, tickValue, tickSize, volumeMin, volumeStep, volumeMax, stopLevel } = account;

  // ========================================================================
  // ETAPA 1 — ANÁLISIS DE RIESGO BASE (riskPercent)
  // ========================================================================

  let baseRiskPercent: number;
  switch (style) {
    case 'SCALPING': baseRiskPercent = 1.0; break;
    case 'INTRADAY': baseRiskPercent = 1.8; break;
    case 'SWING':    baseRiskPercent = 2.5; break;
    case 'POSITION': baseRiskPercent = 3.0; break; // ← Ajustado para Position (máximo)
    default:         baseRiskPercent = 1.5; break;
  }

  if (riskMode === 'CONSERVADOR') baseRiskPercent *= 0.75;
  else if (riskMode === 'AGRESIVO') baseRiskPercent *= 1.25;

  let riskPercent = baseRiskPercent;
  riskPercent *= confidence;
  riskPercent *= (1 - market_toxicity * 0.8);
  riskPercent *= (1 - liquidity_trap_risk * 0.5);
  riskPercent *= (0.8 + (opportunity_score * 0.4));
  riskPercent *= (0.9 + (Math.abs(trend_strength) * 0.2));
  riskPercent *= (0.8 + (market_alignment * 0.4));
  riskPercent *= (1 - drawdown_risk * 0.7);

  riskPercent = Math.min(Math.max(riskPercent, 0.25), 3.0);

  // ========================================================================
  // ETAPA 2 — SELECCIÓN DE SL Y TP ÓPTIMOS (slPips, tpPips)
  // ========================================================================

  let slPips = sl_range_pips.min;

  const noiseFactor = execution_noise > 0.5 ? (execution_noise - 0.5) * 2 : 0;
  const fragilityFactor = structural_fragility > 0.6 ? (structural_fragility - 0.6) * 2.5 : 0;
  const trapFactor = liquidity_trap_risk > 0.5 ? (liquidity_trap_risk - 0.5) * 2 : 0;

  let expansionFactor = Math.min(1, (noiseFactor * 0.4) + (fragilityFactor * 0.4) + (trapFactor * 0.2));
  const strengthReduction = (Math.abs(trend_strength) * 0.5) + (market_alignment * 0.5);
  expansionFactor = Math.max(0, expansionFactor - strengthReduction * 0.3);

  const slRange = sl_range_pips.max - sl_range_pips.min;
  slPips = Math.round(sl_range_pips.min + (slRange * expansionFactor));
  slPips = Math.min(Math.max(slPips, sl_range_pips.min), sl_range_pips.max);

  // --- Validación de SL contra stopLevel (Points vs Pips) ---
  const pointsPerPip = 10;
  const slPipsInPoints = slPips * pointsPerPip;
  const stopLevelInPoints = stopLevel;

  if (slPipsInPoints < stopLevelInPoints) {
    const minSLPips = Math.ceil(stopLevelInPoints / pointsPerPip);
    if (minSLPips > sl_range_pips.max) {
      console.warn('[PositionRisk] ⛔ SL mínimo requerido por broker supera el límite estructural máximo. Abortando.');
      return null;
    }
    slPips = Math.max(slPips, minSLPips);
  }

  // --- Calcular TP óptimo ---
  let tpPips = Math.round(slPips * recommended_rr);
  const confidenceBoost = confidence > 0.7 ? (confidence - 0.7) * 2 : 0;
  const oppBoost = opportunity_score > 0.6 ? (opportunity_score - 0.6) * 2.5 : 0;
  let tpMultiplier = 1 + (confidenceBoost * 0.3) + (oppBoost * 0.2);
  if (drawdown_risk > 0.5) {
    tpMultiplier *= (1 - (drawdown_risk - 0.5) * 0.5);
  }
  tpPips = Math.round(tpPips * tpMultiplier);
  tpPips = Math.min(Math.max(tpPips, tp_range_pips.min), tp_range_pips.max);

  // --- Validación de TP contra stopLevel ---
  const tpPipsInPoints = tpPips * pointsPerPip;
  if (tpPipsInPoints < stopLevelInPoints) {
    const minTPPips = Math.ceil(stopLevelInPoints / pointsPerPip);
    if (minTPPips > tp_range_pips.max) {
      console.warn('[PositionRisk] ⛔ TP mínimo requerido por broker supera el límite estructural máximo. Abortando.');
      return null;
    }
    tpPips = Math.max(tpPips, minTPPips);
  }

  if (slPips <= 0) {
    console.warn('[PositionRisk] ⛔ SL calculado es 0 o negativo. Abortando.');
    return null;
  }

  // ========================================================================
  // ETAPA 3 — CÁLCULO DEL LOTE (lotSize)
  // ========================================================================

  const riskAmountUSD = (equity * riskPercent) / 100;
  let lotSize = riskAmountUSD / (slPips * tickValue);
  const inverse = 1 / volumeStep;
  lotSize = Math.floor(lotSize * inverse) / inverse;

  if (lotSize < volumeMin) {
    console.warn('[PositionRisk] ⛔ Lote calculado menor que volumeMin. Abortando.');
    return null;
  }
  if (lotSize > volumeMax) lotSize = volumeMax;
  lotSize = Math.round(lotSize * 10000) / 10000;

  // ========================================================================
  // ETAPA 4 — PARÁMETROS DE EJECUCIÓN
  // ========================================================================

  let allowedAdjustmentPips: number;
  switch (style) {
    case 'SCALPING': allowedAdjustmentPips = 3; break;
    case 'INTRADAY': allowedAdjustmentPips = 5; break;
    case 'SWING':    allowedAdjustmentPips = 8; break;
    case 'POSITION': allowedAdjustmentPips = 10; break; // ← Ajustado para Position
    default:         allowedAdjustmentPips = 5; break;
  }
  if (market_volatility === 'TOXIC_VOLATILITY' || market_volatility === 'CHAOTIC_NOISE') {
    allowedAdjustmentPips = Math.round(allowedAdjustmentPips * 1.5);
  } else if (market_volatility === 'HIGH_DRAWDOWN_RISK') {
    allowedAdjustmentPips = Math.round(allowedAdjustmentPips * 1.2);
  }

  let expirationSeconds: number;
  switch (style) {
    case 'SCALPING': expirationSeconds = 30; break;
    case 'INTRADAY': expirationSeconds = 60; break;
    case 'SWING':    expirationSeconds = 120; break;
    case 'POSITION': expirationSeconds = 300; break; // ← Ajustado para Position
    default:         expirationSeconds = 60; break;
  }
  if (market_volatility === 'TOXIC_VOLATILITY' || market_volatility === 'CHAOTIC_NOISE') {
    expirationSeconds = Math.max(15, Math.round(expirationSeconds * 0.6));
  } else if (market_volatility === 'HIGH_DRAWDOWN_RISK') {
    expirationSeconds = Math.max(20, Math.round(expirationSeconds * 0.8));
  }

  // ========================================================================
  // ETAPA 5 — ENSAMBLAJE DEL PAYLOAD DE SALIDA
  // ========================================================================

  const output: PositionRiskOutput = {
    symbol,
    action,
    style: 'POSITION', // ← Estilo fijo para este motor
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
    riskAmountUSD: Math.round(riskAmountUSD * 100) / 100,
    leverage,
    allowedAdjustmentPips,
    expirationSeconds,
  };

  if (output.lotSize <= 0 || output.slPips <= 0 || output.tpPips <= 0) {
    console.warn('[PositionRisk] ⛔ Salida inválida (lote o SL/TP cero). Abortando.');
    return null;
  }

  return output;
}
