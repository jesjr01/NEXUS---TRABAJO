import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  evaluateL01DefensaLimite,
  evaluateL01PostEntryPhaseB,
  resetL01DefensaLimiteMemory,
  type L01DefensaLimiteInput,
} from './L01_DefensaLimite';

interface BuildOpts {
  snap?: string;
  price?: number;
  atr?: number;
  candleClosed?: boolean;
  piso?: number;
  pisoZona?: [number, number];
  techo?: number;
  techoZona?: [number, number];
  estadoRegimen?: 'LATERALIDAD_PROTEGIDA' | 'TRANSICION_EN_DISPUTA' | 'REGIMEN_TENDENCIAL' | 'SIN_EPISODIO';
  episodioId?: string;
  h1Trend?: string;
  m15Trend?: string;
  m5Dir?: string;
  m5DirEr?: number;
  microDir?: string;
  microState?: 'CLEAR' | 'FORMING' | 'NEUTRAL';
  trigConfirmed?: boolean;
  trigDir?: string;
  exhaustion?: boolean;
  entryForce?: number;
  trigEr?: number;
  contCap?: number;
  timing?: number;
  fakeout?: number;
  trap?: number;
  manip?: number;
  env?: string;
  riskState?: string;
  macroBp?: Record<string, unknown> | null;
  opBp?: Record<string, unknown> | null;
  opObstaclesAbove?: Array<Record<string, unknown>>;
  opObstaclesBelow?: Array<Record<string, unknown>>;
  tacObstaclesAbove?: Array<Record<string, unknown>>;
  tacObstaclesBelow?: Array<Record<string, unknown>>;
  emEvents?: Array<Record<string, unknown>>;
  omitTrigger?: boolean;
}

function makeInput(o: BuildOpts = {}): L01DefensaLimiteInput {
  const piso = o.piso ?? 1.06626;
  const techo = o.techo ?? 1.07457;
  const pisoZona: [number, number] = o.pisoZona ?? [1.0660, 1.0666];
  const techoZona: [number, number] = o.techoZona ?? [1.0742, 1.0748];
  const midpoint = (piso + techo) / 2;

  return {
    candle_closed: o.candleClosed ?? true,
    lateral_context: {
      episodio_id: o.episodioId ?? 'LAT-H1-TEST-01',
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
      snapshotId: o.snap ?? 'M5-1',
      macro_h1: { macro_trend_direction: o.h1Trend ?? 'LATERAL' },
      tactical_m15: { trend_direction: o.m15Trend ?? 'BAJISTA' },
      operational_m5: {
        snapshot_id: o.snap ?? 'M5-1',
        current_price: o.price ?? 1.0668,
        current_atr: o.atr ?? 0.0003,
        trend_direction: 'BAJISTA',
      },
    },
    structure_state: {
      macro: {
        macro_breakout_pressure: o.macroBp ?? null,
        macro_obstacles_above: [],
        macro_obstacles_below: [],
      },
      tactical: {
        tactical_obstacles_above: o.tacObstaclesAbove ?? [],
        tactical_obstacles_below: o.tacObstaclesBelow ?? [],
      },
      operational: {
        breakout_pressure: o.opBp ?? { bearish_bos: false, bullish_bos: false },
        operational_obstacles_above: o.opObstaclesAbove ?? [],
        operational_obstacles_below: o.opObstaclesBelow ?? [],
      },
    },
    trigger_state: o.omitTrigger
      ? {}
      : {
          impulse: {
            exhaustion_detected: o.exhaustion ?? false,
            entry_force_score: o.entryForce ?? 0.52,
            efficiency_ratio: o.trigEr ?? 0.35,
            continuation_capacity: o.contCap ?? 0.62,
            remaining_potential_pips: 18,
            projected_run_pips: 20,
            trigger_data: {
              is_trigger_confirmed: o.trigConfirmed ?? true,
              micro_direction: o.trigDir ?? 'ALCISTA',
              micro_force_score: 0.72,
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
    direction_state: {
      macro: { direction: 'NEUTRAL' },
      operational: {
        direction: o.m5Dir ?? 'BEAR',
        directional_strength: { adx: 19 },
        directional_persistence: { efficiency_ratio: o.m5DirEr ?? 0.18 },
      },
      micro: {
        micro_direction: o.microDir ?? 'BULL',
        micro_directional_state: o.microState ?? 'CLEAR',
        micro_directional_score: 0.85,
        micro_efficiency_ratio: 0.55,
      },
    },
    risk_state: {
      environment_state: o.env ?? 'clean',
      risk_state: o.riskState ?? 'NORMAL',
    },
    event_memory: {
      events: o.emEvents ?? [],
    },
  };
}

const FLOOR_EM_REJ = {
  event_id: 'EVT-REJ-FLOOR-1',
  event_type: 'REJECTION_SUPPORT',
  price_level: 1.06635,
  bars_ago: 1,
  status: 'ACTIVE',
  zone_boundaries: { low: 1.0661, high: 1.0665 },
};

const CEILING_EM_REJ = {
  event_id: 'EVT-REJ-CEIL-1',
  event_type: 'REJECTION_RESISTANCE',
  price_level: 1.07445,
  bars_ago: 1,
  status: 'ACTIVE',
  zone_boundaries: { low: 1.07425, high: 1.07465 },
};

beforeEach(() => {
  resetL01DefensaLimiteMemory();
});

test('L01-01 REGIMEN_TENDENCIAL -> LATERAL_REGIME_NOT_ACTIVE', () => {
  const res = evaluateL01DefensaLimite(makeInput({ estadoRegimen: 'REGIMEN_TENDENCIAL' }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'LATERAL_REGIME_NOT_ACTIVE');
});

test('L01-02 Canal degenerado (piso_zona[1] >= techo_zona[0]) -> CHANNEL_TOO_COMPRESSED', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({ piso: 1.0660, pisoZona: [1.0658, 1.0672], techo: 1.0675, techoZona: [1.0670, 1.0678], price: 1.0665 }),
  );
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'CHANNEL_TOO_COMPRESSED');
});

test('L01-03 Precio en el centro del canal (50%) -> NOT_AT_CHANNEL_LIMIT', () => {
  const res = evaluateL01DefensaLimite(makeInput({ price: (1.06626 + 1.07457) / 2 }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'NOT_AT_CHANNEL_LIMIT');
});

test('L01-04 Canal estrecho (24p): pct=18% solo evalua FLOOR, pct=82% solo CEILING', () => {
  const floorRes = evaluateL01DefensaLimite(
    makeInput({ piso: 1.0660, pisoZona: [1.0659, 1.0661], techo: 1.0684, techoZona: [1.0683, 1.0685], price: 1.06643 }),
  );
  assert.equal(floorRes.seeking_direction, 'BUY');
  resetL01DefensaLimiteMemory();
  const ceilRes = evaluateL01DefensaLimite(
    makeInput({ piso: 1.0660, pisoZona: [1.0659, 1.0661], techo: 1.0684, techoZona: [1.0683, 1.0685], price: 1.06797, trigDir: 'BAJISTA', microDir: 'BEAR' }),
  );
  assert.equal(ceilRes.seeking_direction, 'SELL');
});

test('L01-05 Precio cerca sin tocar -> LIMIT_REJECTION; dentro de piso_zona sin recuperar -> ZONE_RECLAIM_INWARD', () => {
  const near = evaluateL01DefensaLimite(makeInput({ snap: 'M5-A', price: 1.0668 }));
  assert.equal(near.status, 'SEEKING_ENTRY');
  assert.ok(near.waiting_for.includes('LIMIT_REJECTION'));
  resetL01DefensaLimiteMemory();
  const inside = evaluateL01DefensaLimite(makeInput({ snap: 'M5-B', price: 1.06635 }));
  assert.equal(inside.status, 'SEEKING_ENTRY');
  assert.ok(inside.waiting_for.includes('ZONE_RECLAIM_INWARD'));
});

test('L01-06 Pausa bajista insuficiente (sube pero sigue <= piso_zona[1]) -> NO aprueba', () => {
  evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.0662 }));
  const res = evaluateL01DefensaLimite(makeInput({ snap: 'M5-2', price: 1.06645 }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('ZONE_RECLAIM_INWARD'));
});

test('L01-07 EventMemory en otro nivel (> 5p lejos del limite) se ignora', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0668,
      emEvents: [{ ...FLOOR_EM_REJ, price_level: 1.0685, zone_boundaries: { low: 1.0684, high: 1.0686 } }],
    }),
  );
  assert.equal(res.status, 'SEEKING_ENTRY');
});

test('L01-08 Caso estrella BUY: EM rechazo en piso + M15 BAJISTA + M5_DIR BEAR -> ENTRY_FOUND BUY + metadata no-ruptura', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      m15Trend: 'BAJISTA',
      m5Dir: 'BEAR',
      m5DirEr: 0.15,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_RES_1', price: 1.0682, zone_low: 1.0680, zone_high: 1.0683, strength: 0.72 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'DEFENSA_PISO_CONFIRMADA');
  assert.equal(res.entry?.direction, 'BUY');
  assert.equal(res.entry?.rejection_evidence.source, 'EVENT_MEMORY_REJECTION');
  assert.equal(res.entry?.context.m15_trend_relation, 'CONTRA');
  assert.equal(res.entry?.context.m5_dir_relation, 'CONTRA');
  assert.equal(res.entry?.k2_references.limiting_wall_context, 'M5');
  assert.equal(res.entry?.k2_references.free_space_pips, 11);
  assert.equal(res.entry?.wall_breakout_metadata.requires_wall_break_for_entry, false);
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.has_breakout_capability, false);
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_verdict, 'NO_POSEE_CAPACIDAD');
  assert.ok(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_blockers.includes('M5_DIR_NOT_ALIGNED_FOR_BREAKOUT'));
  assert.ok(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_blockers.includes('STRONG_HTF_WALL_AHEAD'));

  // Caso adicional: muro moderado (0.55) + fuerza suficiente pero M5_DIR aún en contra -> CAPACIDAD_CONDICIONAL (has=false)
  resetL01DefensaLimiteMemory();
  const cond = evaluateL01DefensaLimite(
    makeInput({
      snap: 'M5-COND',
      price: 1.0669,
      m15Trend: 'BAJISTA',
      m5Dir: 'BEAR',
      m5DirEr: 0.15,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_RES_MOD', price: 1.0682, zone_low: 1.0680, zone_high: 1.0683, strength: 0.55 }],
    }),
  );
  assert.equal(cond.status, 'ENTRY_FOUND');
  assert.equal(cond.entry?.wall_breakout_metadata.breakout_capability_assessment.has_breakout_capability, false);
  assert.equal(cond.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_verdict, 'CAPACIDAD_CONDICIONAL');
});

test('L01-09 Caso estrella SELL en techo + metadata capacidad favorable ante muro debil', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0739,
      m15Trend: 'ALCISTA',
      m5Dir: 'BEAR',
      m5DirEr: 0.35,
      trigDir: 'BAJISTA',
      microDir: 'BEAR',
      entryForce: 0.58,
      trigEr: 0.38,
      contCap: 0.65,
      fakeout: 0.1,
      trap: 0.1,
      emEvents: [CEILING_EM_REJ],
      opObstaclesBelow: [{ obstacle_ref: 'M5_SUP_1', price: 1.0725, zone_low: 1.0724, zone_high: 1.0727, strength: 0.42 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'DEFENSA_TECHO_CONFIRMADA');
  assert.equal(res.entry?.direction, 'SELL');
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.has_breakout_capability, true);
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_verdict, 'CAPACIDAD_FAVORABLE');
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.k2_tp_guidance, 'BREAKOUT_EXTENSION_PLAUSIBLE');
});

test('L01-10 Defensa geometrica pura (ZONE_RECLAIM_INWARD) sin EventMemory', () => {
  evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.06635 }));
  const res = evaluateL01DefensaLimite(makeInput({ snap: 'M5-2', price: 1.0669 }));
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.rejection_evidence.source, 'ZONE_RECLAIM_INWARD');
});

test('L01-11 breakout_pressure bearish_bos activo en FLOOR -> LIMIT_REJECTED_BREAKOUT', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.06635,
      macroBp: { bearish_bos: true },
    }),
  );
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'LIMIT_REJECTED_BREAKOUT');
});

test('L01-12 fakeout_probability > 0.35 -> SEEKING_ENTRY (MICROSTRUCTURE_CLEAN)', () => {
  const res = evaluateL01DefensaLimite(makeInput({ price: 1.0669, fakeout: 0.45, emEvents: [FLOOR_EM_REJ] }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('MICROSTRUCTURE_CLEAN'));
});

test('L01-13 Primer muro interior M5 < 5p delante -> NO_SPACE_FOR_SCALP', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_CLOSE', price: 1.06725, zone_low: 1.0672, zone_high: 1.0673, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'NO_SPACE_FOR_SCALP');
});

test('L01-14 Muro M15 a 11p se elige antes que midpoint a ~35p', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      emEvents: [FLOOR_EM_REJ],
      tacObstaclesAbove: [{ obstacle_ref: 'M15_R1', price: 1.0681, zone_low: 1.0680, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.k2_references.limiting_wall_context, 'M15');
  assert.equal(res.entry?.k2_references.limiting_wall_role, 'INTERNAL_M15');
  assert.equal(res.entry?.k2_references.target_reference_price, 1.0680);
  assert.equal(res.entry?.k2_references.free_space_pips, 11);
});

test('L01-15 Precio > 45% camino al midpoint -> CHASE_TOO_LATE', () => {
  // piso_zona[1]=1.0666, midpoint=1.070415 -> 45% = ~1.06832
  evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.0664 }));
  const res = evaluateL01DefensaLimite(makeInput({ snap: 'M5-2', price: 1.0688 }));
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'CHASE_TOO_LATE');
});

test('L01-16 Idempotencia, anti-duplicacion y expiracion ventana de 6 velas', () => {
  const r1 = evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.06635 }));
  assert.equal(r1.status, 'SEEKING_ENTRY');
  // Mismo snapshot no consume ventana
  const r1dup = evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.06635 }));
  assert.equal(r1dup.status, 'SEEKING_ENTRY');
  for (let i = 2; i <= 6; i++) {
    const ri = evaluateL01DefensaLimite(makeInput({ snap: `M5-${i}`, price: 1.06635 }));
    assert.equal(ri.status, 'SEEKING_ENTRY');
  }
  const r7 = evaluateL01DefensaLimite(makeInput({ snap: 'M5-7', price: 1.06635 }));
  assert.equal(r7.status, 'NOT_APPLICABLE');
  assert.equal(r7.not_applicable_reason, 'NO_RESOLUTION_IN_WINDOW');
});

test('L01-17 HOSTILE_ENVIRONMENT y MISSING_CRITICAL_METADATA fail-closed', () => {
  evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.06635 }));
  const host = evaluateL01DefensaLimite(makeInput({ snap: 'M5-2', price: 1.06635, env: 'hostile' }));
  assert.equal(host.not_applicable_reason, 'HOSTILE_ENVIRONMENT');

  const miss = evaluateL01DefensaLimite(makeInput({ snap: 'M5-3', omitTrigger: true }));
  assert.equal(miss.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('L01-18 candle_closed ausente o false -> MISSING_CRITICAL_METADATA', () => {
  const missing = makeInput({ snap: 'M5-CLOSED-MISSING' });
  missing.candle_closed = undefined;
  const missingRes = evaluateL01DefensaLimite(missing);
  assert.equal(missingRes.status, 'NOT_APPLICABLE');
  assert.equal(missingRes.not_applicable_reason, 'MISSING_CRITICAL_METADATA');

  const falseRes = evaluateL01DefensaLimite(makeInput({ snap: 'M5-CLOSED-FALSE', candleClosed: false }));
  assert.equal(falseRes.status, 'NOT_APPLICABLE');
  assert.equal(falseRes.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('L01-19 SIN_EPISODIO o fallback sin lateral_context no habilitan L01', () => {
  const unknownRegime = evaluateL01DefensaLimite(
    makeInput({ snap: 'M5-UNKNOWN-REGIME', estadoRegimen: 'SIN_EPISODIO' }),
  );
  assert.equal(unknownRegime.status, 'NOT_APPLICABLE');
  assert.equal(unknownRegime.not_applicable_reason, 'LATERAL_REGIME_NOT_ACTIVE');

  const fallback = makeInput({ snap: 'M5-NO-LATERAL-CONTEXT' });
  fallback.lateral_context = undefined;
  const structure = fallback.structure_state as Record<string, any>;
  structure.macro.macro_range_zones = [{
    range_ref: 'RANGE-FALLBACK-TEST',
    lower_bound: 1.06626,
    upper_bound: 1.07457,
    width_pips: 83.1,
  }];
  const fallbackRes = evaluateL01DefensaLimite(fallback);
  assert.equal(fallbackRes.status, 'NOT_APPLICABLE');
  assert.equal(fallbackRes.not_applicable_reason, 'LATERAL_REGIME_NOT_ACTIVE');

  const dispute = evaluateL01DefensaLimite(
    makeInput({ snap: 'M5-TRANSITION-ALLOWED', estadoRegimen: 'TRANSICION_EN_DISPUTA', price: 1.0668 }),
  );
  assert.equal(dispute.status, 'SEEKING_ENTRY');
  assert.equal(dispute.seeking_direction, 'BUY');
});

test('L01-20 snapshot repetido tras ENTRY_FOUND devuelve la misma salida sin reabrir ciclo', () => {
  const first = evaluateL01DefensaLimite(makeInput({
    snap: 'M5-ENTRY-IDEMPOTENT',
    price: 1.0669,
    emEvents: [FLOOR_EM_REJ],
  }));
  assert.equal(first.status, 'ENTRY_FOUND');

  const repeated = evaluateL01DefensaLimite(makeInput({
    snap: 'M5-ENTRY-IDEMPOTENT',
    price: 1.0700,
    omitTrigger: true,
  }));
  assert.strictEqual(repeated, first);
  assert.equal(repeated.entry?.direction, 'BUY');
});

test('L01-21 snapshot repetido tras NOT_APPLICABLE devuelve la misma salida', () => {
  const first = evaluateL01DefensaLimite(makeInput({
    snap: 'M5-NA-IDEMPOTENT',
    omitTrigger: true,
  }));
  assert.equal(first.status, 'NOT_APPLICABLE');

  const repeated = evaluateL01DefensaLimite(makeInput({ snap: 'M5-NA-IDEMPOTENT' }));
  assert.strictEqual(repeated, first);
  assert.equal(repeated.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('L01-22 Fase B causal estricta desde t+1 (no contamina con vela de entrada)', () => {
  const report = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0680,
    midpoint: 1.0704,
    subsequent_closes: [1.0672, 1.0675, 1.0681, 1.0679],
    macro_regime_state: 'LATERALIDAD_PROTEGIDA',
    m5_dir_aligned_later: true,
  });
  assert.equal(report.bars_observed_after_entry, 4);
  assert.equal(report.measurement_basis, 'CLOSE_ONLY');
  assert.equal(report.mae_6_pips, 0);
  assert.equal(report.mfe_6_pips, 12);
  assert.equal(report.reached_target_wall_ahead, true);
  assert.equal(report.local_rebound_invalidated, false);
  assert.equal(report.resolution, 'OBJETIVO_ALCANZADO');
});
