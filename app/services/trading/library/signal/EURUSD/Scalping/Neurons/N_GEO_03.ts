/**
 * N_GEO_03.ts — v4 GENERACIÓN PURA DE TP CANDIDATOS DENTRO DE SELECTED_WALL
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — NEURONA N-GEO-03: TP CANDIDATOS (BAND 3–15 PIPS NETOS)
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   1. Construir candidatos TP1 / TP2 / TP3 reales dentro del límite del muro
 *      seleccionado por N-GEO-05 (`selected_wall`), sin atravesarlo jamás.
 *   2. Banda unificada de scalping: 3.0 pips netos mínimo a 15.0 pips netos máximo.
 *   3. Detectar imanes EQH/EQL activos de c1_payload como dato informativo.
 *
 *   NO escanea arrays de structure_state, NO reevalúa ruptura con Trigger,
 *   NO consume breakout_pressure / tactical_breakout_probability / W_BREAKOUT,
 *   y NO veta por falta de ruptura del evento ya aprobado por K1.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type { NeuronResponse, NeuronFamily, NeuronInterpretation } from '../types/NeuronResponse';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

export interface EqualLiquidityLevel {
  price: number;
  touches?: number;
  status?: 'ACTIVE' | 'SWEPT' | string;
}

export interface N_GEO_03_Input {
  selected_wall?: NGeo05FirstWall | null;
  available_space_pips?: number | null;
  path?: {
    tp1_micro_scalp_pips?: number | null | undefined;
    tp2_standard_scalp_pips?: number | null | undefined;
    tp3_expansion_scalp_pips?: number | null | undefined;
    sl_structural_pips?: number | null | undefined;
  } | null;
  structure_state?: unknown;
  c1_payload: {
    atr_pips: number | null | undefined;
    atr_ratio?: number | null | undefined;
    spread_pips?: number | null | undefined;
    equal_highs?: EqualLiquidityLevel[] | null;
    equal_lows?: EqualLiquidityLevel[] | null;
  } | null | undefined;
  current_price?: number | null;
  sl_pips?: number | null;
  extra_costs_pips?: number | null;
  sovereignDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

const QUESTION_ID = 'N-GEO-03';
const QUESTION_TEXT = '¿Cuáles son los TP candidatos dentro del muro seleccionado?';
const FAMILY: NeuronFamily = 'STRUCTURE';
const SOURCE_FIELD = 'ngeo05.selected_wall + n_geo_04.sl + c1_payload(atr,spread,equal_highs/lows)';
const SOURCE_CONTEXT: 'M5' = 'M5';
const IS_MANDATORY = true;
const PIP_SIZE = 0.0001;

const MIN_SCALP_NET_PIPS = 3.0;
const MAX_SCALP_NET_PIPS = 15.0;
const DEFAULT_EXTRA_COSTS_PIPS = 0.3;
const LIQUIDITY_MAGNET_PROXIMITY_PIPS = 1.5;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function isValidNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function fin(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

function isNearEqualLiquidity(
  netTpPips: number,
  direction: 'BULLISH' | 'BEARISH',
  currentPrice: number | null,
  equalLevels: EqualLiquidityLevel[],
): boolean {
  if (currentPrice === null || equalLevels.length === 0) return false;
  const tpAbsPrice = direction === 'BULLISH'
    ? currentPrice + netTpPips * PIP_SIZE
    : currentPrice - netTpPips * PIP_SIZE;
  return equalLevels.some(eq =>
    eq &&
    isValidNumber(eq.price) &&
    eq.status !== 'SWEPT' &&
    Math.abs(tpAbsPrice - eq.price) / PIP_SIZE <= LIQUIDITY_MAGNET_PROXIMITY_PIPS
  );
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

export class NeuronaTPCandidatos {
  public static evaluate(input: N_GEO_03_Input): NeuronResponse {
    const c = input?.c1_payload;
    const side = input?.sovereignDirection;

    if (!c) {
      return this.buildNotAvailable('CRITICAL_FIELD_MISSING', 'c1_payload ausente');
    }
    if (side !== 'BULLISH' && side !== 'BEARISH') {
      return this.buildNotAvailable('NO_SOVEREIGN_DIRECTION', 'Dirección soberana NEUTRAL: los TP no tienen sentido sin dirección');
    }

    const wall = input?.selected_wall ?? null;
    if (!wall) {
      return this.buildNotAvailable('NO_SELECTED_WALL', 'N-GEO-05 no entregó muro seleccionado delante');
    }

    const expectedType = side === 'BULLISH' ? 'RESISTANCE' : 'SUPPORT';
    if (
      wall.wall_type !== expectedType ||
      !fin(wall.zone_low) ||
      !fin(wall.zone_high) ||
      wall.zone_low <= 0 ||
      wall.zone_high < wall.zone_low
    ) {
      return this.buildNotAvailable('SELECTED_WALL_INVALID', 'selected_wall inválido o inconsistente con sovereignDirection');
    }

    const atrPips = isValidNumber(c.atr_pips) ? c.atr_pips : null;
    const spreadPips = fin(c.spread_pips) && c.spread_pips >= 0 ? c.spread_pips : 0;
    const extraCostsPips = fin(input.extra_costs_pips) && input.extra_costs_pips >= 0
      ? input.extra_costs_pips
      : DEFAULT_EXTRA_COSTS_PIPS;
    const totalCosts = spreadPips + extraCostsPips;

    const currentPrice = isValidNumber(input.current_price) ? input.current_price : null;
    const slPips = isValidNumber(input.sl_pips)
      ? input.sl_pips
      : (isValidNumber(input.path?.sl_structural_pips) ? input.path!.sl_structural_pips! : null);

    // Límite bruto físico hasta el borde cercano de selected_wall
    const wallGrossDistancePips = currentPrice !== null
      ? (expectedType === 'RESISTANCE'
          ? Math.max(0, (wall.zone_low - currentPrice) / PIP_SIZE)
          : Math.max(0, (currentPrice - wall.zone_high) / PIP_SIZE))
      : Math.max(0, fin(wall.distance_to_zone_pips) ? wall.distance_to_zone_pips : 0);

    // Si viene available_space_pips (neto de spread desde GEO-01), su límite bruto equivale a available + spread
    const availableNetFromGeo01 = fin(input.available_space_pips) && input.available_space_pips >= 0
      ? input.available_space_pips + spreadPips
      : wallGrossDistancePips;

    const effectiveGrossCap = Math.min(
      wallGrossDistancePips,
      availableNetFromGeo01,
      MAX_SCALP_NET_PIPS + totalCosts,
    );

    const minGrossBand = MIN_SCALP_NET_PIPS + totalCosts;

    let tp1: number;
    let tp2: number | null = null;
    let tp3: number | null = null;

    if (effectiveGrossCap < minGrossBand) {
      tp1 = round2(Math.max(0, effectiveGrossCap));
    } else {
      // Construir escalera TP1 / TP2 / TP3 íntegramente dentro de [minGrossBand, effectiveGrossCap]
      tp1 = round2(minGrossBand);
      const span = effectiveGrossCap - tp1;
      if (span >= 2.0) {
        const mid = round2(tp1 + span * 0.5);
        const top = round2(effectiveGrossCap);
        tp2 = mid > tp1 + 0.4 ? mid : null;
        if (tp2 !== null && top >= tp2 + 0.5) {
          tp3 = top;
        } else if (tp2 === null && top >= tp1 + 0.8) {
          tp2 = top;
        }
      } else if (span >= 0.8) {
        tp2 = round2(effectiveGrossCap);
      }
    }

    const equalLevels = (side === 'BULLISH' ? c.equal_highs : c.equal_lows) ?? [];
    const evalTarget = (gross: number) => {
      const netTp = Math.max(0, gross - totalCosts);
      const rr = (slPips !== null && slPips > 0) ? netTp / (slPips + totalCosts) : null;
      const isMagnet = isNearEqualLiquidity(netTp, side, currentPrice, equalLevels);
      return { netTp, rr, isMagnet };
    };

    const e1 = evalTarget(tp1);
    const e2 = tp2 !== null ? evalTarget(tp2) : null;
    const e3 = tp3 !== null ? evalTarget(tp3) : null;

    const withinScalpMin = e1.netTp >= MIN_SCALP_NET_PIPS - 1e-6;
    const spaceCoverage = atrPips !== null && atrPips > 0 ? clamp01(effectiveGrossCap / (atrPips * 2)) : 0.7;
    const finalScore = withinScalpMin ? clamp01(0.55 + 0.45 * spaceCoverage) : 0.15;

    const implications: string[] = ['GENERATED_WITHIN_SELECTED_WALL', `WALL_TF_${wall.primary_timeframe}`];
    if (!withinScalpMin) {
      implications.push('SPACE_BELOW_MIN_3_PIPS');
    } else {
      implications.push('TP_WITHIN_3_15_PIPS');
    }
    if (e1.isMagnet) implications.push('LIQUIDITY_MAGNET_NEAR_TP1');

    let interpretation: NeuronInterpretation;
    let confidence: number;
    if (!withinScalpMin) {
      interpretation = 'ADVERSE';
      confidence = 0.85;
    } else if (tp3 !== null) {
      interpretation = 'FAVORABLE';
      confidence = 0.85;
      implications.push('TP_LADDER_FULL');
    } else if (tp2 !== null) {
      interpretation = 'CONDITIONAL';
      confidence = 0.75;
      implications.push('TP1_TP2_VIABLE');
    } else {
      interpretation = 'NEUTRAL';
      confidence = 0.65;
      implications.push('ONLY_TP1_VIABLE');
    }

    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: Number(finalScore.toFixed(4)),
      metadata: {
        tp1_pips: tp1,
        tp2_pips: tp2,
        tp3_pips: tp3,
        tp_source: 'GENERATED_WITHIN_SELECTED_WALL',
        wall_ref: wall.wall_ref,
        max_allowed_gross_pips: round2(effectiveGrossCap),
        tp1_rr: e1.rr !== null ? round2(e1.rr) : null,
        tp2_rr: e2 !== null && e2.rr !== null ? round2(e2.rr) : null,
        tp3_rr: e3 !== null && e3.rr !== null ? round2(e3.rr) : null,
        tp1_wall_rf: fin(wall.strength) ? Number(wall.strength.toFixed(4)) : null,
        tp2_wall_rf: e2 !== null && fin(wall.strength) ? Number(wall.strength.toFixed(4)) : null,
        tp3_wall_rf: e3 !== null && fin(wall.strength) ? Number(wall.strength.toFixed(4)) : null,
        tp1_is_magnet: e1.isMagnet,
        tp2_is_magnet: e2 !== null ? e2.isMagnet : null,
        tp3_is_magnet: e3 !== null ? e3.isMagnet : null,
      },
      interpretation,
      confidence: Number(confidence.toFixed(4)),
      implications,
      sourceField: SOURCE_FIELD,
      sourceContext: SOURCE_CONTEXT,
      isMandatory: IS_MANDATORY,
    };
  }

  private static buildNotAvailable(tag: string, reason: string): NeuronResponse {
    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: null,
      metadata: null,
      interpretation: 'NOT_AVAILABLE',
      confidence: 0,
      implications: ['CRITICAL_FIELD_MISSING', tag],
      sourceField: SOURCE_FIELD,
      sourceContext: SOURCE_CONTEXT,
      isMandatory: IS_MANDATORY,
      nullReason: reason,
    };
  }
}

export default NeuronaTPCandidatos;
