/**
 * N_GEO_02.ts — v3 CALIDAD PURA DE BARRERA SOBRE SELECTED_WALL (N-GEO-05)
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — NEURONA N-GEO-02: CALIDAD DE BARRERA (BQF)
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   Evaluar exclusivamente el Factor de Calidad de Barrera (BQF) del muro
 *   seleccionado por N-GEO-05 (`selected_wall`) usando sus atributos disponibles
 *   (strength, clasificación, toques, rechazos, confluencia y volumen/event_memory).
 *
 *   NO selecciona barreras, NO escanea arrays, NO calcula espacio propio
 *   ni fabrica fallback ATR * 3, NO juzga rupturas ni veta K1.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type { NeuronResponse, NeuronFamily, NeuronInterpretation } from '../types/NeuronResponse';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

export interface MarketEvent {
  event_type: string;
  price_level: number;
  direction: 'BULLISH' | 'BEARISH';
  bars_ago: number;
  status: 'ACTIVE' | 'CONFIRMED' | 'WEAKENED' | 'INVALIDATED';
}

export interface N_GEO_02_Input {
  selected_wall?: NGeo05FirstWall | null;
  structure_state?: unknown;
  path?: unknown;
  sovereignDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  c1_payload?: {
    atr_pips?: number | null;
    spread_pips?: number | null;
    volume_avg_20?: number | null;
    touch_map?: Array<{
      price: number;
      volume_avg: number | null;
    }> | null;
  } | null;
  current_price?: number | null;
  event_memory?: {
    events: MarketEvent[];
  } | null | undefined;
}

const QUESTION_ID = 'N-GEO-02';
const QUESTION_TEXT = '¿Cuál es la calidad estructural del muro seleccionado?';
const FAMILY: NeuronFamily = 'STRUCTURE';
const SOURCE_FIELD = 'ngeo05.selected_wall + c1_payload + event_memory';
const SOURCE_CONTEXT: 'M5' = 'M5';
const IS_MANDATORY = true;
const PIP_SIZE = 0.0001;

const SCORE_FAVORABLE = 0.70;
const SCORE_CONDITIONAL = 0.50;
const SCORE_NEUTRAL = 0.35;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function isValidNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function fin(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

function strengthClassScore(nativeClass: string | undefined): number | null {
  if (!nativeClass) return null;
  if (nativeClass === 'MAJOR' || nativeClass === 'STRONG') return 0.85;
  if (nativeClass === 'MODERATE') return 0.55;
  if (nativeClass === 'WEAK') return 0.30;
  return null;
}

export class NeuronaBarreraInmediata {
  public static evaluate(input: N_GEO_02_Input): NeuronResponse {
    const c = input?.c1_payload;
    const side = input?.sovereignDirection;

    if (!c) {
      return this.buildNotAvailable('CRITICAL_FIELD_MISSING', 'c1_payload ausente');
    }

    if (side !== 'BULLISH' && side !== 'BEARISH') {
      return this.buildNotAvailable('NO_SOVEREIGN_DIRECTION', 'Dirección soberana NEUTRAL: la barrera no tiene sentido sin dirección');
    }

    const rawAtr = c.atr_pips;
    if (!isValidNumber(rawAtr)) {
      return this.buildNotAvailable('C1_ATR_PIPS_INVALID', 'c1_payload.atr_pips ausente o inválido');
    }
    const atrPips = rawAtr;

    const rawSpread = c.spread_pips;
    if (!fin(rawSpread) || rawSpread < 0) {
      return this.buildNotAvailable('C1_SPREAD_PIPS_INVALID', 'c1_payload.spread_pips ausente o inválido');
    }

    const currentPrice = isValidNumber(input.current_price) ? input.current_price : null;
    if (currentPrice === null) {
      return this.buildNotAvailable('CURRENT_PRICE_MISSING', 'current_price ausente o inválido');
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

    const hasStrength = fin(wall.strength) && wall.strength >= 0 && wall.strength <= 1;
    const classFallback = strengthClassScore(wall.native_strength_class);
    const hasTouches = fin(wall.touches) && wall.touches >= 0;

    if (!hasStrength && classFallback === null && !hasTouches) {
      return this.buildNotAvailable('WALL_QUALITY_EVIDENCE_MISSING', 'selected_wall sin atributos suficientes para calcular BQF');
    }

    const wallPrice = (wall.zone_low + wall.zone_high) / 2;
    const atrPrice = atrPips * PIP_SIZE;
    const events = input.event_memory?.events ?? [];
    const relevantEvents = events.filter(
      e => Math.abs(e.price_level - wallPrice) <= atrPrice * 0.5 && e.bars_ago <= 25
    );

    const hasSweep = relevantEvents.some(e => e.event_type.includes('SWEEP') && e.status !== 'INVALIDATED');
    const rejections = fin(wall.rejections) ? wall.rejections : 0;
    const hasRejection =
      wall.observed_rejection === true ||
      rejections > 0 ||
      relevantEvents.some(e => e.event_type.includes('REJECTION') && e.status === 'CONFIRMED');

    const touches = fin(wall.touches) ? wall.touches : null;

    // 1. Mitigación / Toques / Rechazos
    let mitigationScore: number | null = null;
    if (hasSweep) {
      mitigationScore = 0.0;
    } else if (touches !== null) {
      if (hasRejection && touches >= 2 && touches <= 4) mitigationScore = 1.0;
      else if (touches >= 2 && touches <= 4) mitigationScore = 0.85;
      else if (hasRejection) mitigationScore = 0.70;
      else mitigationScore = 0.35;
    } else if (hasRejection) {
      mitigationScore = 0.70;
    }

    // 2. Confluencia + Volumen (opcional si hay evidencia)
    let volConfluenceScore: number | null = null;
    const hasConfluence = Array.isArray(wall.confluence_tf) && wall.confluence_tf.length > 0;
    const volBaseline = isValidNumber(c.volume_avg_20) ? c.volume_avg_20 : null;
    const touchMap = Array.isArray(c.touch_map) ? c.touch_map : [];
    const matchedTouch = touchMap.find(t => Math.abs(t.price - wallPrice) <= atrPrice * 0.5);

    if (volBaseline !== null && matchedTouch && isValidNumber(matchedTouch.volume_avg)) {
      const ratio = matchedTouch.volume_avg / volBaseline;
      volConfluenceScore = ratio > 2.0 ? 1.0 : ratio > 1.5 ? 0.70 : 0.35;
    } else if (hasConfluence) {
      volConfluenceScore = 0.65;
    }
    if (hasConfluence && volConfluenceScore !== null) {
      volConfluenceScore = Math.min(1.0, volConfluenceScore + 0.20);
    }

    // 3. Fuerza estructural disponible en selected_wall
    const strengthScore = hasStrength ? clamp01(wall.strength) : classFallback;

    // Renormalizar exclusivamente sobre evidencia realmente disponible (sin inventar piezas faltantes)
    let weightedSum = 0;
    let totalWeight = 0;
    if (strengthScore !== null) {
      weightedSum += strengthScore * 0.45;
      totalWeight += 0.45;
    }
    if (mitigationScore !== null) {
      weightedSum += mitigationScore * 0.35;
      totalWeight += 0.35;
    }
    if (volConfluenceScore !== null) {
      weightedSum += volConfluenceScore * 0.20;
      totalWeight += 0.20;
    }

    if (totalWeight <= 0) {
      return this.buildNotAvailable('WALL_QUALITY_EVIDENCE_MISSING', 'Sin evidencia ponderable de calidad del muro');
    }

    const bqf = clamp01(weightedSum / totalWeight);
    // Menor BQF (muro más débil) representa menor fricción antes de la barrera; solo informativo para buffer K2
    const barrierScore = clamp01(1 - bqf * 0.65);

    let interpretation: NeuronInterpretation;
    let confidence: number;
    const implications: string[] = ['SELECTED_WALL_BQF', `BARRIER_TF_${wall.primary_timeframe}`];

    if (hasSweep) implications.push('SWEEP_AT_BARRIER');
    if (hasConfluence) implications.push('MULTI_TF_CONFLUENCE');

    if (barrierScore >= SCORE_FAVORABLE) {
      interpretation = 'FAVORABLE';
      confidence = 0.85;
      implications.push('WEAK_OR_CLEAN_BARRIER');
    } else if (barrierScore >= SCORE_CONDITIONAL) {
      interpretation = 'CONDITIONAL';
      confidence = 0.75;
      implications.push('MODERATE_BARRIER');
    } else if (barrierScore >= SCORE_NEUTRAL) {
      interpretation = 'NEUTRAL';
      confidence = 0.65;
      implications.push('FIRM_BARRIER');
    } else {
      interpretation = 'ADVERSE';
      confidence = 0.80;
      implications.push('HARD_BARRIER');
    }

    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: Number(barrierScore.toFixed(4)),
      metadata: {
        barrier_quality_factor: Number(bqf.toFixed(4)),
        wall_ref: wall.wall_ref,
        barrier_timeframe: wall.primary_timeframe,
        wall_type: wall.wall_type,
        native_strength_class: wall.native_strength_class,
        touches,
        rejections: fin(wall.rejections) ? wall.rejections : null,
        confluence_tf: wall.confluence_tf ?? [],
        immediate_barrier_type: 'PIVOTE',
        barrier_price: Number(wallPrice.toFixed(5)),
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

export default NeuronaBarreraInmediata;
