// ========================================================================
// app/services/trading/library/signal/strategies/EURUSD/PositionEngine.ts
// ========================================================================
// MONOLITO DECISIONAL PARA POSITION EN EURUSD (CONTEXTO 4H)
// Basado en el diseño de Pipeline Secuencial Deliberativo (4 etapas).
// Entrada: Capa5Output (5 Orquestadores)
// Salida: Capa6ToCapa7Payload | null
//
// 🔧 REPARACIÓN APLICADA (2026-08-10):
//   - Correcciones técnicas de auditoría aplicadas (let -> const, variables muertas, normalización).
//   - Ajustes de umbrales para estilo Position (máxima tolerancia, largo plazo).
// 🔧 REPARACIÓN APLICADA (2026-08-26):
//   - Inyección de Trazabilidad Forense Capa 6 (Caja Negra) en todos los retornos nulos.
// ========================================================================

import { AgenteObservador } from '../../../../../../nexus_blackbox_system/AgenteObservador';

export type Capa5Output = Record<string, any>;

// ========================================================================
// CONTRATO DE SALIDA DE CAPA 6 → CAPA 7
// ========================================================================
export interface Capa6ToCapa7Payload {
  action: 'BUY' | 'SELL';
  symbol: string;
  style: 'POSITION'; // Estilo fijo para este motor
  traceId: string;

  technical_limits: {
    sl_range_pips: { min: number; max: number; };
    tp_range_pips: { min: number; max: number; };
    recommended_rr: number;
  };

  risk_modulators: {
    confidence: number;
    market_toxicity: number;
    liquidity_trap_risk: number;
    opportunity_score: number;
    trend_strength: number;
    market_alignment: number;
    drawdown_risk: number;
  };

  lot_helpers: {
    execution_noise: number;
    structural_fragility: number;
    market_volatility: 'NORMAL' | 'TOXIC_VOLATILITY' | 'HIGH_DRAWDOWN_RISK' | 
                       'CHAOTIC_NOISE' | 'SYSTEMIC_BLOCK' | 'DEGRADED_ENVIRONMENT' | 
                       'HIGH_OPPORTUNITY';
  };
}

export function EURUSD_PositionEngine(input: Capa5Output, traceId?: string): Capa6ToCapa7Payload | null {
  const id = traceId || Date.now();

  // ================================================================
  // ETAPA 1: ANÁLISIS DEL CARÁCTER DEL MERCADO
  // ================================================================
  if (input.risk.tradeability === 'NO') {
    AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${id}`, { reason: 'Tradeability === NO', data: input });
    return null; 
  }

  const toxicity = input.risk.market_toxicity;
  const noise = input.risk.market_noise;
  const trapRisk = input.liquidity.liquidity_trap_probability;

  let marketCharacter: 'CLEAN' | 'NOISY' | 'TOXIC' | 'TRAP_RISK' = 'CLEAN';

  // Umbrales extremadamente tolerantes para Position
  if (toxicity > 0.85) {
    AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: `Toxicidad > 0.85 (${toxicity})`, data: input });
    return null; 
  } else if (toxicity > 0.7 || noise > 0.85) {
    marketCharacter = 'NOISY';
  } else if (trapRisk > 0.8) {
    marketCharacter = 'TRAP_RISK';
  } else {
    marketCharacter = 'CLEAN';
  }

  // ================================================================
  // ETAPA 2: DETERMINACIÓN DEL CONTEXTO DIRECCIONAL
  // ================================================================
  const trendDir = input.trend.trend_direction;
  const expectedDir = input.trend.expected_direction;
  const alignment = input.trend.market_alignment;
  const instBias = input.liquidity.institutional_bias;
  const instStrength = input.liquidity.institutional_strength;

  let primaryBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
  let confidenceDirection = 0.5;

  if (trendDir === expectedDir && trendDir !== 'range' && trendDir !== 'neutral') {
    primaryBias = trendDir === 'bullish' ? 'BULLISH' : 'BEARISH';
    confidenceDirection = alignment;
  } else if (trendDir === 'range' && expectedDir === 'neutral') {
    primaryBias = 'NEUTRAL';
    confidenceDirection = 0.3;
  } else {
    // Position: umbral institucional muy bajo (0.5) y alta ponderación
    if (instStrength > 0.5 && (instBias === 'bullish' || instBias === 'bearish')) {
      primaryBias = instBias === 'bullish' ? 'BULLISH' : 'BEARISH';
      confidenceDirection = 0.5 + (instStrength - 0.5) * 0.8;
    } else {
      AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: 'Falta fuerza institucional a favor', data: input });
      return null;
    }
  }

  // Ajuste por carácter (penalización casi nula)
  if (marketCharacter === 'NOISY') {
    confidenceDirection *= 0.95;
    if (primaryBias !== 'NEUTRAL' && confidenceDirection < 0.25) {
      primaryBias = 'NEUTRAL';
      confidenceDirection = 0.2;
    }
  } else if (marketCharacter === 'TRAP_RISK') {
    if (confidenceDirection < 0.45) {
      AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: 'Trampa de liquidez con baja dirección', data: input });
      return null;
    }
  }

  if (primaryBias === 'NEUTRAL') {
    AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: 'Sesgo Primario NEUTRAL', data: input });
    return null;
  }

  // ================================================================
  // ETAPA 3: CÁLCULO DE LA ARQUITECTURA DE LA OPERACIÓN
  // ================================================================
  const execNoise = input.execution.execution_noise;
  const structuralFragility = input.structure.structural_fragility;
  const volatilityState = input.risk.risk_state;
  const recommendedRR = input.execution.recommended_rr;

  const elevatedVolatility =
    volatilityState === 'TOXIC_VOLATILITY' ||
    volatilityState === 'HIGH_DRAWDOWN_RISK' ||
    volatilityState === 'CHAOTIC_NOISE';

  // Rango SL extremadamente amplio (±20)
  const baseSL = input.execution.optimal_stop_range;
  let slMin = baseSL - 20;
  let slMax = baseSL + 20;

  // Expansión por ruido/fragilidad (casi irrelevante)
  if (execNoise > 0.8 || structuralFragility > 0.85) {
    const expansion = 1 + (execNoise * 0.08) + (structuralFragility * 0.04);
    slMin = Math.round(slMin * expansion);
    slMax = Math.round(slMax * expansion);
  }

  // Expansión por volatilidad (mínima: 1.05)
  if (elevatedVolatility) {
    const expansion = 1.05;
    slMin = Math.round(slMin * expansion);
    slMax = Math.round(slMax * expansion);
  }

  // Rango TP extremadamente amplio (±30)
  const baseTP = input.execution.optimal_target_range;
  let tpMin = baseTP - 30;
  let tpMax = baseTP + 30;

  if (elevatedVolatility) {
    tpMin = Math.round(tpMin * 1.03);
    tpMax = Math.round(tpMax * 1.03);
  }

  // Mínimos más altos de todos
  slMin = Math.max(slMin, 50);
  slMax = Math.max(slMax, slMin + 20);
  tpMin = Math.max(tpMin, 100);
  tpMax = Math.max(tpMax, tpMin + 40);

  // RR prácticamente no penalizado (0.98)
  let finalRR = recommendedRR;
  if (marketCharacter === 'NOISY' || elevatedVolatility) {
    finalRR = Math.max(1.5, finalRR * 0.98);
  }

  // ================================================================
  // ETAPA 4: DECISIÓN DE EJECUCIÓN FINAL
  // ================================================================
  // Peso máximo a la tendencia (45%)
  const confidence =
    (input.trend.trend_confidence * 0.45) +
    (input.execution.execution_confidence * 0.15) +
    (input.liquidity.liquidity_confidence * 0.20) +
    (input.risk.risk_confidence * 0.15) +
    (input.structure.structure_confidence * 0.05);

  // Normalización matemática
  const normalizedExecNoise = Math.min(1, Math.max(0, execNoise));
  const noisePenalty = 1 - (normalizedExecNoise * 0.1); // Penalización mínima (0.1)

  const finalConfidence = Math.min(1, confidence * noisePenalty);

  // Umbral mínimo de confianza: 0.30
  if (finalConfidence < 0.30) {
    AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: `Confianza Final baja (${finalConfidence})`, data: input });
    return null;
  }

  let action: 'BUY' | 'SELL' | null = null;
  if (primaryBias === 'BULLISH') {
    action = 'BUY';
  } else if (primaryBias === 'BEARISH') {
    action = 'SELL';
  } else {
    AgenteObservador.capturarRastro('RECHAZADA', 'EURUSD', 'POSITION', `RECHAZO-C6-${input.traceId || Date.now()}`, { reason: 'Acción indeterminada', data: input });
    return null;
  }

  // ================================================================
  // CONSTRUCCIÓN DEL PAYLOAD DE SALIDA
  // ================================================================
  let mappedVolatility: Capa6ToCapa7Payload['lot_helpers']['market_volatility'];
  switch (volatilityState) {
    case 'TOXIC_VOLATILITY':
      mappedVolatility = 'TOXIC_VOLATILITY';
      break;
    case 'HIGH_DRAWDOWN_RISK':
      mappedVolatility = 'HIGH_DRAWDOWN_RISK';
      break;
    case 'CHAOTIC_NOISE':
      mappedVolatility = 'CHAOTIC_NOISE';
      break;
    case 'SYSTEMIC_BLOCK':
      mappedVolatility = 'SYSTEMIC_BLOCK';
      break;
    case 'DEGRADED_ENVIRONMENT':
      mappedVolatility = 'DEGRADED_ENVIRONMENT';
      break;
    case 'HIGH_OPPORTUNITY':
      mappedVolatility = 'HIGH_OPPORTUNITY';
      break;
    default:
      mappedVolatility = 'NORMAL';
  }

  const payload: Capa6ToCapa7Payload = {
    action: action,
    symbol: 'EURUSD',
    style: 'POSITION',
    traceId: input.traceId || `TRACE-C6-${Date.now()}`,
    technical_limits: {
      sl_range_pips: { min: slMin, max: slMax },
      tp_range_pips: { min: tpMin, max: tpMax },
      recommended_rr: finalRR,
    },
    risk_modulators: {
      confidence: finalConfidence,
      market_toxicity: input.risk.market_toxicity,
      liquidity_trap_risk: input.liquidity.liquidity_trap_probability,
      opportunity_score: input.risk.opportunity_score,
      trend_strength: input.trend.trend_strength,
      market_alignment: input.trend.market_alignment,
      drawdown_risk: input.risk.drawdown_probability,
    },
    lot_helpers: {
      execution_noise: input.execution.execution_noise,
      structural_fragility: input.structure.structural_fragility,
      market_volatility: mappedVolatility,
    }
  };

  return payload;
}
