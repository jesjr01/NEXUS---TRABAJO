import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  evaluateL02RecorridoInterior,
  evaluateL02PostEntryPhaseB,
  resetL02RecorridoInteriorMemory,
  type L02RecorridoInteriorInput,
} from './L02_RecorridoInterior';

function makeInput(
  o: Partial<{
    snap: string;
    candleClosed: boolean;
    episodioId: string | null;
    estadoRegimen: string;
    piso: number;
    techo: number;
    pisoZona: [number, number];
    techoZona: [number, number];
    price: number;
    atr: number;
    h1Trend: string;
    m5Trend: string;
    m5TrendPhase: string;
    m5TrendExhausted: boolean;
    m5Dir: string;
    m5Er: number;
    m5Adx: number;
    m15Dir: string;
    m15Er: number;
    h1Dir: string;
    microDir: string;
    microState: string;
    trigConfirmed: boolean;
    trigDir: string;
    exhaustion: boolean;
    timing: number;
    fakeout: number;
    trap: number;
    manip: number;
    opObstaclesAbove: unknown[];
    opObstaclesBelow: unknown[];
    tacObstaclesAbove: unknown[];
    tacObstaclesBelow: unknown[];
    macroObstaclesAbove: unknown[];
    macroObstaclesBelow: unknown[];
    geomFloors: unknown[];
    geomCeilings: unknown[];
    lastProtectedFloor: number | null;
    lastProtectedCeiling: number | null;
    protectedLows: unknown[];
    protectedHighs: unknown[];
    nearestSupport: unknown;
    nearestResistance: unknown;
    pullbackPhase: string;
    omitTrigger: boolean;
    omitCanal: boolean;
    impulseSide: string;
    remainingPotentialPips: number | null;
    entryForceScore: number | null;
    triggerEr: number | null;
    continuationCapacity: number | null;
    executionCosts: {
      spread_pips?: number | null;
      commission_round_trip_pips?: number | null;
      slippage_round_trip_pips?: number | null;
    } | null;
  }> = {},
): L02RecorridoInteriorInput {
  const piso = o.piso ?? 1.0665;
  const techo = o.techo ?? 1.0765;
  const pisoZona = o.pisoZona ?? [1.0663, 1.0667];
  const techoZona = o.techoZona ?? [1.0763, 1.0767];
  const midpoint = (piso + techo) / 2;

  return {
    candle_closed: o.candleClosed === undefined ? true : o.candleClosed,
    lateral_context: o.omitCanal
      ? null
      : {
          episodio_id: o.episodioId === undefined ? 'LAT-H1-TEST-02' : o.episodioId,
          estado_regimen: o.estadoRegimen ?? 'LATERALIDAD_PROTEGIDA',
          canal_h1: {
            piso_precio: piso,
            piso_zona: pisoZona,
            piso_level_ref: 'SUP_H1_FLOOR',
            techo_precio: techo,
            techo_zona: techoZona,
            techo_level_ref: 'RES_H1_CEILING',
            midpoint,
            ancho_pips: Number(((techo - piso) / 0.0001).toFixed(2)),
          },
        },
    trend_state: {
      snapshotId: o.snap ?? 'M5-L02-1',
      macro_h1: { macro_trend_direction: o.h1Trend ?? 'LATERAL' },
      tactical_m15: { trend_direction: 'LATERAL' },
      operational_m5: {
        snapshot_id: o.snap ?? 'M5-L02-1',
        current_price: o.price ?? 1.0700, // 35% del canal [1.0665..1.0765]
        current_atr: o.atr ?? 0.0004,
        trend_direction: o.m5Trend ?? 'ALCISTA',
        trend_phase: o.m5TrendPhase ?? 'CONTINUACION',
        exhaustion_detected: o.m5TrendExhausted ?? false,
        geometry_history: {
          floors: o.geomFloors ?? [{ label: 'HL', price: 1.0694 }],
          ceilings: o.geomCeilings ?? [{ label: 'LH', price: 1.0736 }],
          last_protected_floor: o.lastProtectedFloor === undefined ? 1.0685 : o.lastProtectedFloor,
          last_protected_ceiling: o.lastProtectedCeiling === undefined ? 1.0745 : o.lastProtectedCeiling,
        },
      },
    },
    structure_state: {
      macro: {
        macro_obstacles_above: o.macroObstaclesAbove ?? [],
        macro_obstacles_below: o.macroObstaclesBelow ?? [],
      },
      tactical: {
        tactical_obstacles_above: o.tacObstaclesAbove ?? [
          {
            obstacle_ref: 'M15_RES_1.07120',
            price: 1.0712,
            zone_low: 1.0712,
            zone_high: 1.0714,
            strength: 0.6,
            status: 'ACTIVE',
          },
        ],
        tactical_obstacles_below: o.tacObstaclesBelow ?? [
          {
            obstacle_ref: 'M15_SUP_1.07180',
            price: 1.0718,
            zone_low: 1.0716,
            zone_high: 1.0718,
            strength: 0.6,
            status: 'ACTIVE',
          },
        ],
      },
      operational: {
        breakout_pressure: { bearish_bos: false, bullish_bos: false },
        operational_obstacles_above: o.opObstaclesAbove ?? [],
        operational_obstacles_below: o.opObstaclesBelow ?? [],
        operational_protected_lows: o.protectedLows ?? [{ price: 1.0688 }],
        operational_protected_highs: o.protectedHighs ?? [{ price: 1.0742 }],
        operational_nearest_structural_support: o.nearestSupport ?? {
          level_ref: 'M5_SUP_NEAR',
          price: 1.0689,
          zone_low: 1.0687,
          zone_high: 1.0691,
        },
        operational_nearest_structural_resistance:
          o.nearestResistance === undefined
            ? {
                level_ref: 'M5_RES_NEAR',
                price: 1.0741,
                zone_low: 1.0739,
                zone_high: 1.0743,
              }
            : o.nearestResistance,
      },
    },
    trigger_state: o.omitTrigger
      ? {}
      : {
          impulse: {
            impulse_side: o.impulseSide === undefined ? 'BULL' : o.impulseSide,
            exhaustion_detected: o.exhaustion ?? false,
            entry_force_score: o.entryForceScore === undefined ? 0.72 : o.entryForceScore,
            efficiency_ratio: o.triggerEr === undefined ? 0.55 : o.triggerEr,
            continuation_capacity: o.continuationCapacity === undefined ? 0.72 : o.continuationCapacity,
            remaining_potential_pips: o.remainingPotentialPips === undefined ? 24.0 : o.remainingPotentialPips,
            projected_run_pips: 40.0,
            trigger_data: {
              is_trigger_confirmed: o.trigConfirmed ?? true,
              micro_direction: o.trigDir ?? 'ALCISTA',
            },
          },
          entryPrecision: {
            execution_timing_score: o.timing ?? 0.8,
          },
          microstructure: {
            fakeout_probability: o.fakeout ?? 0.1,
            liquidity_trap_risk: o.trap ?? 0.1,
            manipulation_risk: o.manip ?? 0.1,
          },
        },
    execution_costs:
      o.executionCosts === undefined
        ? { spread_pips: 0.6, commission_round_trip_pips: 0.2, slippage_round_trip_pips: 0.1 }
        : o.executionCosts ?? undefined,
    direction_state: {
      macro: { direction: o.h1Dir ?? 'NEUTRAL' },
      tactical: {
        direction: o.m15Dir ?? 'BULL',
        directional_persistence: { efficiency_ratio: o.m15Er ?? 0.4 },
      },
      operational: {
        direction: o.m5Dir ?? 'BULL',
        directional_strength: { adx: o.m5Adx ?? 22 },
        directional_persistence: { efficiency_ratio: o.m5Er ?? 0.35 },
      },
      micro: {
        micro_direction: o.microDir ?? 'BULL',
        micro_directional_state: o.microState ?? 'CLEAR',
        micro_directional_score: 0.85,
        micro_efficiency_ratio: 0.55,
      },
    },
    pullback_state: o.pullbackPhase
      ? { operational: { pullback_event: { phase: o.pullbackPhase } } }
      : null,
  };
}

beforeEach(() => {
  resetL02RecorridoInteriorMemory();
});

test('L02-01 REGIMEN_TENDENCIAL o SIN_EPISODIO -> NOT_APPLICABLE / LATERAL_REGIME_NOT_ACTIVE', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ estadoRegimen: 'REGIMEN_TENDENCIAL' }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'LATERAL_REGIME_NOT_ACTIVE');

  const sinEp = evaluateL02RecorridoInterior(makeInput({ snap: 'M5-L02-1B', estadoRegimen: 'SIN_EPISODIO' }));
  assert.equal(sinEp.status, 'NOT_APPLICABLE');
  assert.equal(sinEp.not_applicable_reason, 'LATERAL_REGIME_NOT_ACTIVE');
});

test('L02-02 Canal comprimido (piso_zona[1] >= techo_zona[0] o ancho < 12p) -> CHANNEL_TOO_COMPRESSED', () => {
  const overlap = evaluateL02RecorridoInterior(
    makeInput({ piso: 1.0665, techo: 1.0680, pisoZona: [1.0662, 1.0675], techoZona: [1.0674, 1.0683], price: 1.0672 }),
  );
  assert.equal(overlap.status, 'NOT_APPLICABLE');
  assert.equal(overlap.not_applicable_reason, 'CHANNEL_TOO_COMPRESSED');

  const narrow = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'M5-L02-2B',
      piso: 1.0665,
      techo: 1.0675,
      pisoZona: [1.0664, 1.0666],
      techoZona: [1.0674, 1.0676],
      price: 1.0670,
    }),
  );
  assert.equal(narrow.status, 'NOT_APPLICABLE');
  assert.equal(narrow.not_applicable_reason, 'CHANNEL_TOO_COMPRESSED');
});

test('L02-03 Precio en pct_canal <= 20% o dentro de piso_zona -> IN_LIMIT_ZONE_OWNED_BY_L01', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0683 })); // 18%
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'IN_LIMIT_ZONE_OWNED_BY_L01');

  const inZone = evaluateL02RecorridoInterior(makeInput({ snap: 'M5-L02-3B', price: 1.0667 }));
  assert.equal(inZone.status, 'NOT_APPLICABLE');
  assert.equal(inZone.not_applicable_reason, 'IN_LIMIT_ZONE_OWNED_BY_L01');
});

test('L02-04 Precio en pct_canal >= 80% o dentro de techo_zona -> IN_LIMIT_ZONE_OWNED_BY_L01', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0748 })); // 83%
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'IN_LIMIT_ZONE_OWNED_BY_L01');

  const inZone = evaluateL02RecorridoInterior(makeInput({ snap: 'M5-L02-4B', price: 1.0763 }));
  assert.equal(inZone.status, 'NOT_APPLICABLE');
  assert.equal(inZone.not_applicable_reason, 'IN_LIMIT_ZONE_OWNED_BY_L01');
});

test('L02-05 Precio fuera de piso_zona[0] o techo_zona[1] -> CHANNEL_BROKEN_OUTSIDE', () => {
  const below = evaluateL02RecorridoInterior(makeInput({ price: 1.0661 }));
  assert.equal(below.status, 'NOT_APPLICABLE');
  assert.equal(below.not_applicable_reason, 'CHANNEL_BROKEN_OUTSIDE');

  const above = evaluateL02RecorridoInterior(makeInput({ snap: 'M5-L02-5B', price: 1.0769 }));
  assert.equal(above.status, 'NOT_APPLICABLE');
  assert.equal(above.not_applicable_reason, 'CHANNEL_BROKEN_OUTSIDE');
});

test('L02-06 Interior (50%) + M5_DIR = NEUTRAL -> NO_DIRECTIONAL_DRIVE', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0715, m5Dir: 'NEUTRAL' }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'NO_DIRECTIONAL_DRIVE');
});

test('L02-07 Interior + M5_DIR BULL con ER = 0.18 (< 0.25) aunque MICRO CLEAR + TRIGGER CONFIRMED -> SEEKING_ENTRY (M5_DIR_EFFICIENCY)', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({ price: 1.0700, m5Dir: 'BULL', m5Er: 0.18, microState: 'CLEAR', trigConfirmed: true }),
  );
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('M5_DIR_EFFICIENCY'));
  assert.equal(res.seeking_direction, 'BUY');
});

test('L02-08 Interior + M5_DIR BULL (ER=0.35) + M15_DIR BEAR opuesta -> M15_DIRECTION_OPPOSED', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0700, m5Dir: 'BULL', m5Er: 0.35, m15Dir: 'BEAR' }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'M15_DIRECTION_OPPOSED');
});

test('L02-09 Interior + M5_DIR BULL (ER=0.35) + M15_DIR NEUTRAL (config por defecto) -> SEEKING_ENTRY (M15_DIRECTION_ALIGNED)', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0700, m5Dir: 'BULL', m5Er: 0.35, m15Dir: 'NEUTRAL' }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('M15_DIRECTION_ALIGNED'));
});

test('L02-10 Mismo caso con allowM15NeutralWithM5Trend: true y M5_TREND = ALCISTA -> ENTRY_FOUND BUY', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({ price: 1.0700, m5Dir: 'BULL', m5Er: 0.35, m15Dir: 'NEUTRAL', m5Trend: 'ALCISTA' }),
    { allowM15NeutralWithM5Trend: true },
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.direction, 'BUY');
  assert.equal(res.entry?.drive_evidence.alignment_tier, 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL');
});

test('L02-11 Caso estrella BUY en 35% del canal hacia muro M15 a 12p -> ENTRY_FOUND BUY', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      price: 1.0700,
      m5Dir: 'BULL',
      m5Er: 0.35,
      m15Dir: 'BULL',
      m5Trend: 'ALCISTA',
      microDir: 'BULL',
      microState: 'CLEAR',
      trigConfirmed: true,
      trigDir: 'ALCISTA',
      pullbackPhase: 'CONFIRMED',
    }),
  );
  assert.equal(res.neuron_id, 'L02_recorrido_interior');
  assert.equal(res.familia, 'LATERAL');
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'RECORRIDO_INTERIOR_ALCISTA_CONFIRMADO');
  assert.equal(res.entry?.direction, 'BUY');
  assert.equal(res.entry?.motivo, 'H1_CORRIDOR_INTERIOR_DRIVE');
  assert.equal(res.entry?.drive_evidence.alignment_tier, 'M5_ER_PLUS_M15_DIR');
  assert.equal(res.entry?.drive_evidence.pullback_context_present, true);
  assert.equal(res.entry?.target_barrier.role, 'INTERNAL_M15');
  assert.equal(res.entry?.k2_references.free_space_pips, 12);
});

test('L02-12 Caso estrella SELL simetrico en 65% hacia soporte M15 a 12p -> ENTRY_FOUND SELL', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      price: 1.0730, // 65% del canal [1.0665..1.0765], soporte M15 abajo en 1.0718 -> 12p
      m5Dir: 'BEAR',
      m5Er: 0.36,
      m15Dir: 'BEAR',
      m5Trend: 'BAJISTA',
      microDir: 'BEAR',
      microState: 'CLEAR',
      trigConfirmed: true,
      trigDir: 'BAJISTA',
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'RECORRIDO_INTERIOR_BAJISTA_CONFIRMADO');
  assert.equal(res.entry?.direction, 'SELL');
  assert.equal(res.entry?.target_barrier.role, 'INTERNAL_M15');
  assert.equal(res.entry?.k2_references.free_space_pips, 12);
});

test('L02-13 M5_TREND = LATERAL con requireM5TrendAligned: true -> SEEKING_ENTRY (M5_TREND_ALIGNMENT)', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0700, m5Trend: 'LATERAL' }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('M5_TREND_ALIGNMENT'));
});

test('L02-14 Primer obstaculo interior a < 5.0p -> NOT_APPLICABLE / NO_SPACE_FOR_SCALP', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      price: 1.0700,
      opObstaclesAbove: [
        { obstacle_ref: 'M5_RES_CLOSE', price: 1.0704, zone_low: 1.07035, zone_high: 1.07045, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'NO_SPACE_FOR_SCALP');
});

test('L02-15 fakeout_probability = 0.40 (> 0.35) -> SEEKING_ENTRY (MICROSTRUCTURE_CLEAN)', () => {
  const res = evaluateL02RecorridoInterior(makeInput({ price: 1.0700, fakeout: 0.40 }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('MICROSTRUCTURE_CLEAN'));
});

test('L02-16 TRANSICION_EN_DISPUTA con precio aun en 40% opera normalmente', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      price: 1.0705,
      estadoRegimen: 'TRANSICION_EN_DISPUTA',
      tacObstaclesAbove: [
        { obstacle_ref: 'M15_RES_1.07190', price: 1.0719, zone_low: 1.0719, zone_high: 1.0721, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.channel_context.estado_regimen, 'TRANSICION_EN_DISPUTA');
});

test('L02-17 candle_closed ausente o false (o trigger faltante) -> fail-closed MISSING_CRITICAL_METADATA (sin risk_state)', () => {
  const unclosed = evaluateL02RecorridoInterior(makeInput({ candleClosed: false }));
  assert.equal(unclosed.status, 'NOT_APPLICABLE');
  assert.equal(unclosed.not_applicable_reason, 'MISSING_CRITICAL_METADATA');

  const noFlagInput = makeInput({ snap: 'M5-L02-17B' });
  delete noFlagInput.candle_closed;
  const noFlag = evaluateL02RecorridoInterior(noFlagInput);
  assert.equal(noFlag.status, 'NOT_APPLICABLE');
  assert.equal(noFlag.not_applicable_reason, 'MISSING_CRITICAL_METADATA');

  const noTrig = evaluateL02RecorridoInterior(makeInput({ snap: 'M5-L02-17C', omitTrigger: true }));
  assert.equal(noTrig.status, 'NOT_APPLICABLE');
  assert.equal(noTrig.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('L02-18 invalidation_price prefiere pivote HL/LH valido (>= 0.5 ATR) sobre nivel protegido mas lejano', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      price: 1.0700,
      atr: 0.0004,
      geomFloors: [
        { label: 'HL', price: 1.0699 }, // < 0.5 ATR (1p < 2p), descartado
        { label: 'HL', price: 1.0695 }, // 5p >= 2p, elegido antes que last_protected_floor 1.0685
      ],
      lastProtectedFloor: 1.0685,
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.k2_references.invalidation_source, 'GEOMETRY_HISTORY_PIVOT');
  assert.equal(res.entry?.k2_references.invalidation_price, 1.0695);
});

test('L02-19 Idempotencia por snapshotId repetido, anti-duplicacion en mismo tramo sin retroceso y rearme con retroceso >= 4p', () => {
  // 1. Vela SEEKING en S1
  const w1 = evaluateL02RecorridoInterior(makeInput({ snap: 'S1', price: 1.0700, trigConfirmed: false }));
  assert.equal(w1.status, 'SEEKING_ENTRY');

  // 2. Repetición exacta S1 -> idempotente, no incrementa candlesWatched
  const w1Dup = evaluateL02RecorridoInterior(makeInput({ snap: 'S1', price: 1.0700, trigConfirmed: false }));
  assert.equal(w1Dup.status, 'SEEKING_ENTRY');

  // 3. S2 confirma entrada (candlesWatched debe ser 2, no 3)
  const ok = evaluateL02RecorridoInterior(makeInput({ snap: 'S2', price: 1.0700, trigConfirmed: true }));
  assert.equal(ok.status, 'ENTRY_FOUND');
  assert.equal(ok.entry?.drive_evidence.candles_watched, 2);

  // 4. S3 avanza +4.5p a favor hacia la MISMA barrera (no retrocedió en contra) -> EVENT_ALREADY_HANDLED
  const dupForward = evaluateL02RecorridoInterior(makeInput({ snap: 'S3', price: 1.07045, trigConfirmed: true }));
  assert.equal(dupForward.status, 'NOT_APPLICABLE');
  assert.equal(dupForward.not_applicable_reason, 'EVENT_ALREADY_HANDLED');

  // 5. S4 retrocede 4.2p en contra desde lastClose (1.0700 -> 1.06958) -> rearma nuevo ciclo
  const rearmed = evaluateL02RecorridoInterior(makeInput({ snap: 'S4', price: 1.06958, trigConfirmed: true }));
  assert.equal(rearmed.status, 'ENTRY_FOUND');
});

test('L02-20 Expiracion de vigilancia tras 6 velas sin confirmacion -> NO_RESOLUTION_IN_WINDOW', () => {
  for (let i = 1; i <= 6; i++) {
    const r = evaluateL02RecorridoInterior(makeInput({ snap: `W-${i}`, price: 1.0700, trigConfirmed: false }));
    assert.equal(r.status, 'SEEKING_ENTRY');
  }
  const expired = evaluateL02RecorridoInterior(makeInput({ snap: 'W-7', price: 1.0700, trigConfirmed: false }));
  assert.equal(expired.status, 'NOT_APPLICABLE');
  assert.equal(expired.not_applicable_reason, 'NO_RESOLUTION_IN_WINDOW');
  assert.equal(expired.verdict, 'SIN_RESOLUCION');
});

test('L02-21 Etapa 2 breakout_verdict === ROMPE cuando Ruta B supera 5p netos post-muro con soporte limpio', () => {
  const res = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-1',
      price: 1.0700,
      remainingPotentialPips: 25.0,
      entryForceScore: 0.80,
      triggerEr: 0.60,
      continuationCapacity: 0.75,
      m5Er: 0.38,
      fakeout: 0.10,
      trap: 0.10,
      nearestResistance: null,
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.expansion_breakout_evaluation.breakout_verdict, 'ROMPE');
  assert.equal(res.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
  assert.equal(res.entry?.expansion_breakout_evaluation.breakout_capability, 'CAPACIDAD_FAVORABLE');
  assert.equal(res.entry?.expansion_breakout_evaluation.projected_post_wall_expansion.exceeds_5p_post_wall, true);

  resetL02RecorridoInteriorMemory();
  const withSecond = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-1B',
      price: 1.0700,
      remainingPotentialPips: 25.0,
      entryForceScore: 0.80,
      triggerEr: 0.60,
      continuationCapacity: 0.75,
      m5Er: 0.38,
      fakeout: 0.10,
      trap: 0.10,
      tacObstaclesAbove: [
        { obstacle_ref: 'M15_RES_1.07120', price: 1.0712, zone_low: 1.0712, zone_high: 1.0714, strength: 0.6, status: 'ACTIVE' },
        { obstacle_ref: 'M15_RES_1.07320', price: 1.0732, zone_low: 1.0731, zone_high: 1.0733, strength: 0.6, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(withSecond.status, 'ENTRY_FOUND');
  assert.equal(withSecond.entry?.expansion_breakout_evaluation.breakout_verdict, 'ROMPE');
  assert.equal(withSecond.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'SECOND_WALL');
  assert.equal(withSecond.entry?.expansion_breakout_evaluation.second_wall_ref, 'M15_RES_1.07320');
});

test('L02-22 Etapa 2 breakout_verdict === NO_ROMPE cuando tiene datos validos pero no alcanza capacidad o expansion > 5p', () => {
  const lowRem = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-2A',
      price: 1.0700,
      remainingPotentialPips: 6.0,
      entryForceScore: 0.80,
      triggerEr: 0.60,
      continuationCapacity: 0.75,
    }),
  );
  assert.equal(lowRem.status, 'ENTRY_FOUND');
  assert.equal(lowRem.entry?.expansion_breakout_evaluation.breakout_verdict, 'NO_ROMPE');
  assert.equal(lowRem.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'FIRST_WALL');
  assert.equal(lowRem.entry?.expansion_breakout_evaluation.breakout_capability, 'CAPACIDAD_INSUFICIENTE');

  resetL02RecorridoInteriorMemory();
  const weakSupport = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-2B',
      price: 1.0700,
      remainingPotentialPips: 25.0,
      entryForceScore: 0.35, // < 0.45 -> soporte insuficiente aunque haya potencial
      triggerEr: 0.60,
      continuationCapacity: 0.75,
    }),
  );
  assert.equal(weakSupport.status, 'ENTRY_FOUND');
  assert.equal(weakSupport.entry?.expansion_breakout_evaluation.breakout_verdict, 'NO_ROMPE');
  assert.equal(weakSupport.entry?.expansion_breakout_evaluation.breakout_capability, 'CAPACIDAD_CONDICIONADA');
});

test('L02-23 Etapa 2 breakout_verdict === NOT_AVAILABLE ante costos incompletos, MIDPOINT o impulso en transicion', () => {
  const noCosts = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-3A',
      price: 1.0700,
      executionCosts: { spread_pips: 0.6 }, // faltan commission/slippage
    }),
  );
  assert.equal(noCosts.status, 'ENTRY_FOUND');
  assert.equal(noCosts.entry?.expansion_breakout_evaluation.breakout_verdict, 'NOT_AVAILABLE');
  assert.equal(noCosts.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'NO_EXECUTABLE_WALL_AHEAD');
  assert.equal(noCosts.entry?.expansion_breakout_evaluation.execution_costs.status, 'NO_EVALUABLE_SIN_COSTOS');

  resetL02RecorridoInteriorMemory();
  const oppImpulse = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-3B',
      price: 1.0700,
      impulseSide: 'BEAR', // opuesto a BUY -> impulso en transicion
    }),
  );
  assert.equal(oppImpulse.status, 'ENTRY_FOUND');
  assert.equal(oppImpulse.entry?.expansion_breakout_evaluation.breakout_verdict, 'NOT_AVAILABLE');

  resetL02RecorridoInteriorMemory();
  const onlyMidpoint = evaluateL02RecorridoInterior(
    makeInput({
      snap: 'L02-BRK-3C',
      price: 1.0700,
      tacObstaclesAbove: [],
      nearestResistance: null,
    }),
  );
  assert.equal(onlyMidpoint.status, 'ENTRY_FOUND');
  assert.equal(onlyMidpoint.entry?.target_barrier.role, 'MIDPOINT');
  assert.equal(onlyMidpoint.entry?.expansion_breakout_evaluation.breakout_verdict, 'NOT_AVAILABLE');
});

test('L02-24 Fase B causal de L02 detecta ZONA_SUPERADA, RUPTURA_ACEPTADA, CONTINUIDAD_POSTERIOR y RUPTURA_FALLIDA', () => {
  const accepted = evaluateL02PostEntryPhaseB({
    cycle_id: 'CC-L02-B1',
    direction: 'BUY',
    reference_price: 1.0700,
    entry_snapshot_id: 'SNAP-L02-B1',
    invalidation_price: 1.0694,
    target_reference_price: 1.0712,
    midpoint: 1.0715,
    subsequent_closes: [1.0713, 1.0716, 1.0717, 1.0721], // far_edge=1.0714 + 1p=1.0715 -> supera y continua >5p
    wall_geometry: { near_edge: 1.0712, far_edge: 1.0714, break_buffer_pips: 1.0 },
    total_cost_pips: 0.9,
  });
  assert.equal(accepted.wall_zone_cleared, true);
  assert.equal(accepted.breakout_monitoring_state, 'CONTINUIDAD_POSTERIOR');
  assert.equal(accepted.resolution, 'MURO_SUPERADO');

  const failed = evaluateL02PostEntryPhaseB({
    cycle_id: 'CC-L02-B2',
    direction: 'BUY',
    reference_price: 1.0700,
    entry_snapshot_id: 'SNAP-L02-B2',
    invalidation_price: 1.0694,
    target_reference_price: 1.0712,
    midpoint: 1.0715,
    subsequent_closes: [1.0716, 1.0711], // supera y reingresa dentro de [1.0712..1.0714] -> fallo
    wall_geometry: { near_edge: 1.0712, far_edge: 1.0714, break_buffer_pips: 1.0 },
    total_cost_pips: 0.9,
  });
  assert.equal(failed.wall_zone_cleared, true);
  assert.equal(failed.breakout_monitoring_state, 'RUPTURA_FALLIDA');
  assert.equal(failed.resolution, 'RUPTURA_FALLIDA');
});
