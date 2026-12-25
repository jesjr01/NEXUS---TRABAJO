/**
 * N_GEO_04.ts — v4 REFERENCIA PURA DE PROTECCIÓN SL (SIN INFLACIÓN ATR NI RECALCULATE)
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — NEURONA N-GEO-04: REFERENCIA DE PROTECCIÓN SL
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * FUENTES REALES:
 *  - SL estructural base:
 *      1) invalidation_price emitido por la estrategia ganadora (01..05) + current_price
 *      2) Fallback: operational_protected_lows/highs (StructureOrchestrator) o
 *         last_protected_floor/ceiling (TrendOrchestrator)
 *      3) Compatibilidad: path.sl_structural_pips si llega explícito
 *  - Broker / C1: min_sl_allowed_pips + spread_pips (opcional; sin inventar valores).
 *
 * SIN multiplicadores ATR automáticos, SIN amplificadores que inflen el SL,
 * y SIN emisión de RECALCULATE para vetar K1/K2.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type { NeuronResponse, NeuronFamily, NeuronInterpretation } from '../types/NeuronResponse';

export interface MarketEvent {
  event_type: string;
  price_level: number;
  direction: 'BULLISH' | 'BEARISH';
  bars_ago: number;
  status: 'ACTIVE' | 'CONFIRMED' | 'WEAKENED' | 'INVALIDATED';
}

export interface N_GEO_04_Input {
  path?: {
    sl_structural_pips?: number | null | undefined;
    tp1_micro_scalp_pips?: number | null | undefined;
  } | null;
  structure_state: {
    min_sl_allowed_pips?: number | null | undefined;
    operational?: {
      operational_protected_lows?: Array<{ price?: number }> | null;
      operational_protected_highs?: Array<{ price?: number }> | null;
    } | null;
  } | null | undefined;
  trend_state?: {
    operational_m5?: {
      current_price?: number | null;
      geometry_history?: {
        last_protected_floor?: number | null;
        last_protected_ceiling?: number | null;
      } | null;
    } | null;
  } | null;
  reversion_state?: unknown;
  c1_payload: {
    atr_pips?: number | null | undefined;
    spread_pips?: number | null | undefined;
    min_sl_allowed_pips?: number | null;
  } | null | undefined;
  event_memory?: {
    events: MarketEvent[];
  } | null;
  current_price?: number | null;
  invalidation_price?: number | null;
  tp1_pips?: number | null;
  sovereignDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

const QUESTION_ID = 'N-GEO-04';
const QUESTION_TEXT = '¿Cuál es la referencia estructural de protección SL?';
const FAMILY: NeuronFamily = 'STRUCTURE';
const SOURCE_FIELD = 'k1.invalidation_price + protected_levels + c1_payload';
const SOURCE_CONTEXT: 'M5' = 'M5';
const IS_MANDATORY = true;
const PIP_SIZE = 0.0001;
const SWEEP_PROXIMITY_ATR = 0.30;

function isValidNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function fin(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

export class NeuronaSLMinimo {
  public static evaluate(input: N_GEO_04_Input): NeuronResponse {
    const p = input?.path;
    const s = input?.structure_state;
    const c = input?.c1_payload;
    const side = input?.sovereignDirection;

    if (!s || !c) {
      return this.buildNotAvailable('CRITICAL_FIELD_MISSING: structure_state o c1_payload ausentes');
    }
    if (side !== 'BULLISH' && side !== 'BEARISH') {
      return this.buildNotAvailable('NO_SOVEREIGN_DIRECTION: el SL no tiene sentido sin dirección');
    }

    const rawSpread = c.spread_pips;
    if (!fin(rawSpread) || rawSpread < 0) {
      return this.buildNotAvailable('SPREAD_PIPS_MISSING: sin spread real no se puede calcular SL protegido');
    }
    const spreadPips = rawSpread;
    const atrPips = isValidNumber(c.atr_pips) ? c.atr_pips : null;

    const currentPrice = isValidNumber(input.current_price)
      ? input.current_price
      : isValidNumber(input.trend_state?.operational_m5?.current_price)
        ? input.trend_state!.operational_m5!.current_price!
        : null;

    let slPriceAbsolute: number | null = null;
    let slStructural: number | null = isValidNumber(p?.sl_structural_pips) ? p!.sl_structural_pips! : null;
    let slBasis: 'K1_INVALIDATION' | 'PROTECTED_LEVEL' | 'PATH_EXPLICIT' = 'PATH_EXPLICIT';

    // 1. Prioridad: invalidation_price entregado por la estrategia aprobada por K1
    if (isValidNumber(input.invalidation_price) && currentPrice !== null) {
      const validSide = side === 'BULLISH'
        ? input.invalidation_price < currentPrice
        : input.invalidation_price > currentPrice;
      if (validSide) {
        slPriceAbsolute = input.invalidation_price;
        slStructural = Math.abs(currentPrice - input.invalidation_price) / PIP_SIZE;
        slBasis = 'K1_INVALIDATION';
      }
    }

    // 2. Fallback: swing protegido más cercano
    if (slStructural === null && currentPrice !== null) {
      const protectedCandidates: number[] = [];
      if (side === 'BULLISH') {
        for (const item of s.operational?.operational_protected_lows ?? []) {
          if (isValidNumber(item?.price) && item.price < currentPrice) protectedCandidates.push(item.price);
        }
        const floor = input.trend_state?.operational_m5?.geometry_history?.last_protected_floor;
        if (isValidNumber(floor) && floor < currentPrice) protectedCandidates.push(floor);
        if (protectedCandidates.length > 0) {
          slPriceAbsolute = Math.max(...protectedCandidates);
          slStructural = (currentPrice - slPriceAbsolute) / PIP_SIZE;
          slBasis = 'PROTECTED_LEVEL';
        }
      } else {
        for (const item of s.operational?.operational_protected_highs ?? []) {
          if (isValidNumber(item?.price) && item.price > currentPrice) protectedCandidates.push(item.price);
        }
        const ceiling = input.trend_state?.operational_m5?.geometry_history?.last_protected_ceiling;
        if (isValidNumber(ceiling) && ceiling > currentPrice) protectedCandidates.push(ceiling);
        if (protectedCandidates.length > 0) {
          slPriceAbsolute = Math.min(...protectedCandidates);
          slStructural = (slPriceAbsolute - currentPrice) / PIP_SIZE;
          slBasis = 'PROTECTED_LEVEL';
        }
      }
    }

    if (slStructural !== null && slPriceAbsolute === null && currentPrice !== null) {
      slPriceAbsolute = side === 'BULLISH'
        ? currentPrice - slStructural * PIP_SIZE
        : currentPrice + slStructural * PIP_SIZE;
    }

    if (!isValidNumber(slStructural)) {
      return this.buildNotAvailable('SL_STRUCTURAL_UNKNOWN: sin invalidation_price, swing protegido ni sl_structural_pips');
    }

    // 3. Mínimo real exigido por el broker (opcional)
    const rawMinBroker = isValidNumber(c.min_sl_allowed_pips)
      ? c.min_sl_allowed_pips
      : isValidNumber(s.min_sl_allowed_pips)
        ? s.min_sl_allowed_pips
        : null;
    const slBrokerMin = rawMinBroker !== null ? rawMinBroker + spreadPips : null;

    // Sin multiplicador ATR ni amplificadores inflantes
    const slFinal = slBrokerMin !== null ? Math.max(slStructural, slBrokerMin) : slStructural;
    const wasBumped = slStructural < slFinal;

    const events = input?.event_memory?.events ?? [];
    const sweepThreshold = atrPips !== null ? atrPips * SWEEP_PROXIMITY_ATR : null;
    const sweepNearSl = (sweepThreshold !== null && events.length > 0 && slPriceAbsolute !== null)
      ? events.some(e =>
          (e.event_type === 'SWEEP_HIGH' || e.event_type === 'SWEEP_LOW') &&
          Math.abs(e.price_level - slPriceAbsolute) <= sweepThreshold * PIP_SIZE &&
          e.bars_ago <= 25 &&
          e.status !== 'INVALIDATED'
        )
      : false;

    const implications: string[] = [];
    if (slBrokerMin === null) implications.push('BROKER_MIN_SL_UNAVAILABLE');
    if (wasBumped) implications.push('SL_BROKER_FLOOR_APPLIED');
    else implications.push('SL_FROM_STRUCTURE');
    if (sweepNearSl) implications.push('SWEEP_NEAR_SL');
    implications.push(`SL_STRUCTURAL_${slStructural.toFixed(2)}_PIPS`);
    implications.push(side === 'BULLISH' ? 'SL_BELOW_ENTRY' : 'SL_ABOVE_ENTRY');

    const interpretation: NeuronInterpretation = slStructural <= 9.0 ? 'FAVORABLE' : 'CONDITIONAL';
    const score = slStructural <= 9.0 ? 0.90 : 0.65;

    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: Number(score.toFixed(4)),
      metadata: {
        invalidation_price: slPriceAbsolute,
        sl_structural_pips: Number(slStructural.toFixed(2)),
        sl_broker_min_pips: slBrokerMin !== null ? Number(slBrokerMin.toFixed(2)) : null,
        sl_broker_real_pips: slBrokerMin !== null ? Number(slBrokerMin.toFixed(2)) : null,
        sl_final_pips: Number(slFinal.toFixed(2)),
        sl_price_absolute: slPriceAbsolute,
        sl_basis: slBasis,
        was_bumped: wasBumped,
        sweep_near_sl: sweepNearSl,
        sl_recommendation: 'KEEP_AS_IS',
      },
      interpretation,
      confidence: 0.85,
      implications,
      sourceField: SOURCE_FIELD,
      sourceContext: SOURCE_CONTEXT,
      isMandatory: IS_MANDATORY,
    };
  }

  private static buildNotAvailable(reason: string): NeuronResponse {
    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: null,
      metadata: null,
      interpretation: 'NOT_AVAILABLE',
      confidence: 0,
      implications: ['NOT_AVAILABLE_HONEST', reason],
      sourceField: SOURCE_FIELD,
      sourceContext: SOURCE_CONTEXT,
      isMandatory: IS_MANDATORY,
      nullReason: reason,
    };
  }
}

export default NeuronaSLMinimo;
