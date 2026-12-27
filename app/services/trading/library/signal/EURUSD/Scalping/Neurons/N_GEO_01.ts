/**
 * ═══════════════════════════════════════════════════════════════════════════
 * N-GEO-01 — MEDICIÓN PURA DE ESPACIO OPERATIVO SOBRE SELECTED_WALL (N-GEO-05)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   Medir exclusivamente la distancia bruta al borde cercano del muro
 *   seleccionado por N-GEO-05 (`selected_wall`) y calcular `real_space_pips`:
 *     D_bruta = distancia del precio al borde cercano de la zona
 *       - BUY  (RESISTANCE): max(0, zone_low - current_price) / PIP_SIZE
 *       - SELL (SUPPORT):    max(0, current_price - zone_high) / PIP_SIZE
 *     real_space_pips = max(0, D_bruta - spread_pips)
 *
 *   NO recorre arrays de structure_state, NO filtra muros por RF/SWEEP,
 *   NO juzga rupturas y NO fabrica espacio artificial ATR * 3.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import type { NeuronResponse } from '../types/NeuronResponse';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

export interface N_GEO_01_Input {
  selected_wall?: NGeo05FirstWall | null;
  structure_state?: unknown;
  event_memory?: unknown;
  c1_payload: {
    atr_pips: number | null | undefined;
    spread_pips: number | null | undefined;
  } | null | undefined;
  current_price?: number | null | undefined;
  sovereignDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

const QUESTION_ID = 'N-GEO-01';
const QUESTION_TEXT = '¿Cuál es el espacio real hasta el muro seleccionado por N-GEO-05?';
const FAMILY = 'STRUCTURE';
const PIP_SIZE = 0.0001;
const MIN_USEFUL_SPACE_PIPS = 5.5;

function safeNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function fin(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export class NeuronaEspacioOperativo {
  public static evaluate(input: N_GEO_01_Input): NeuronResponse {
    const c1 = input?.c1_payload;
    const currentPrice = safeNum(input?.current_price, 0);
    const direction = input?.sovereignDirection;

    if (
      !c1 ||
      currentPrice <= 0 ||
      direction === 'NEUTRAL' ||
      safeNum(c1.atr_pips) <= 0 ||
      c1.spread_pips === null ||
      c1.spread_pips === undefined ||
      !Number.isFinite(c1.spread_pips) ||
      c1.spread_pips < 0
    ) {
      return this.buildNotAvailable('CRITICAL_FIELD_MISSING: C1, atr_pips, spread_pips, current_price o dirección neutral');
    }

    const wall = input?.selected_wall ?? null;
    if (!wall) {
      return {
        questionId: QUESTION_ID,
        question: QUESTION_TEXT,
        family: FAMILY,
        value: 'SIN_ESPACIO',
        metadata: null,
        interpretation: 'ADVERSE',
        confidence: 0,
        implications: ['NO_EXECUTABLE_WALL_AHEAD'],
        sourceField: 'ngeo05.selected_wall + c1_payload',
        sourceContext: 'M5',
        isMandatory: true,
        nullReason: 'NO_SELECTED_WALL',
      };
    }

    const expectedType = direction === 'BULLISH' ? 'RESISTANCE' : 'SUPPORT';
    if (
      wall.wall_type !== expectedType ||
      !fin(wall.zone_low) ||
      !fin(wall.zone_high) ||
      wall.zone_low <= 0 ||
      wall.zone_high < wall.zone_low
    ) {
      return this.buildNotAvailable('SELECTED_WALL_INVALID_OR_DIRECTION_MISMATCH');
    }

    const atrPips = safeNum(c1.atr_pips);
    const spreadPips = c1.spread_pips;

    // D_bruta medida hasta el borde cercano de la zona (no se descuenta zone_width_pips nuevamente).
    const grossDistancePips = expectedType === 'RESISTANCE'
      ? Math.max(0, (wall.zone_low - currentPrice) / PIP_SIZE)
      : Math.max(0, (currentPrice - wall.zone_high) / PIP_SIZE);

    const realSpacePips = Math.max(0, grossDistancePips - spreadPips);
    const zoneWidthPips = Math.max(0, (wall.zone_high - wall.zone_low) / PIP_SIZE);
    const wallPrice = (wall.zone_low + wall.zone_high) / 2;
    const spaceInAtr = realSpacePips / atrPips;
    const wallStrength = fin(wall.strength) ? Math.min(1, Math.max(0, wall.strength)) : null;

    let interpretation: 'FAVORABLE' | 'ADVERSE' | 'NEUTRAL' | 'CONDITIONAL';
    let viabilityForK1: 'HAY_ESPACIO_SUFICIENTE' | 'ESPACIO_LIMITADO' | 'SIN_ESPACIO';
    const implications: string[] = [`WALL_TF_${wall.primary_timeframe}`];

    if (realSpacePips <= 0) {
      interpretation = 'ADVERSE';
      viabilityForK1 = 'SIN_ESPACIO';
      implications.push('SIN_ESPACIO_REAL', 'WALL_TOO_CLOSE');
    } else if (realSpacePips < MIN_USEFUL_SPACE_PIPS) {
      interpretation = 'ADVERSE';
      viabilityForK1 = 'ESPACIO_LIMITADO';
      implications.push('ESPACIO_LIMITADO', 'BELOW_MIN_5_5_PIPS');
    } else if (realSpacePips < 8.0) {
      interpretation = 'CONDITIONAL';
      viabilityForK1 = 'HAY_ESPACIO_SUFICIENTE';
      implications.push('ESPACIO_ACEPTABLE');
    } else {
      interpretation = 'FAVORABLE';
      viabilityForK1 = 'HAY_ESPACIO_SUFICIENTE';
      implications.push('ESPACIO_AMPLIO');
    }

    const metadata = {
      wall_ref: wall.wall_ref,
      wall_price: Number(wallPrice.toFixed(5)),
      wall_zone_low: wall.zone_low,
      wall_zone_high: wall.zone_high,
      wall_type: wall.wall_type,
      wall_timeframe: wall.primary_timeframe,
      distance_to_wall_gross_pips: Number(grossDistancePips.toFixed(2)),
      real_space_pips: Number(realSpacePips.toFixed(2)),
      real_space_atr: Number(spaceInAtr.toFixed(2)),
      wall_strength: wallStrength !== null ? Number(wallStrength.toFixed(4)) : null,
      spread_pips: Number(spreadPips.toFixed(2)),
      zone_width_pips: Number(zoneWidthPips.toFixed(2)),
      is_fallback: false,
    };

    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: viabilityForK1,
      metadata,
      interpretation,
      confidence: wallStrength !== null ? Number((0.50 + wallStrength * 0.50).toFixed(4)) : 0.70,
      implications,
      sourceField: 'ngeo05.selected_wall + c1_payload',
      sourceContext: 'M5',
      isMandatory: true,
    };
  }

  private static buildNotAvailable(reason: string): NeuronResponse {
    return {
      questionId: QUESTION_ID,
      question: QUESTION_TEXT,
      family: FAMILY,
      value: 'SIN_ESPACIO',
      metadata: null,
      interpretation: 'NOT_AVAILABLE',
      confidence: 0,
      implications: ['CRITICAL_FIELD_MISSING'],
      sourceField: 'ngeo05.selected_wall + c1_payload',
      sourceContext: 'M5',
      isMandatory: true,
      nullReason: reason,
    };
  }
}

export default NeuronaEspacioOperativo;
