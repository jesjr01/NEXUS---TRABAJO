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
  macroBp?: Record<string, unknown> | null;
  opBp?: Record<string, unknown> | null;
  opObstaclesAbove?: Array<Record<string, unknown>>;
  opObstaclesBelow?: Array<Record<string, unknown>>;
  tacObstaclesAbove?: Array<Record<string, unknown>>;
  tacObstaclesBelow?: Array<Record<string, unknown>>;
  macroObstaclesAbove?: Array<Record<string, unknown>>;
  emEvents?: Array<Record<string, unknown>>;
  impulseSide?: string | null;
  remPot?: number | null;
  projRun?: number | null;
  executionCosts?: L01DefensaLimiteInput['execution_costs'];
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
    execution_costs: o.executionCosts,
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
        macro_obstacles_above: o.macroObstaclesAbove ?? [],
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
            impulse_side: o.impulseSide === undefined ? 'BULL' : o.impulseSide,
            exhaustion_detected: o.exhaustion ?? false,
            entry_force_score: o.entryForce ?? 0.52,
            efficiency_ratio: o.trigEr ?? 0.35,
            continuation_capacity: o.contCap ?? 0.62,
            remaining_potential_pips: o.remPot === undefined ? 18 : o.remPot,
            projected_run_pips: o.projRun === undefined ? 20 : o.projRun,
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

const STD_COSTS = { spread_pips: 0.8, commission_round_trip_pips: 0.5, slippage_round_trip_pips: 0.2 }; // 1.5p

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

test('L01-08 Caso estrella BUY: EM rechazo en piso + M15 BAJISTA + M5_DIR BEAR -> ENTRY_FOUND BUY + autoridad unica', () => {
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
  // Sin costos reales -> autoridad unica devuelve NO_EVALUABLE (adaptador NO degrada a NO_POSEE_CAPACIDAD)
  assert.equal(res.entry?.wall_breakout_metadata.requires_wall_break_for_entry, false);
  assert.equal(res.entry?.expansion_breakout_evaluation.breakout_capability, 'NO_EVALUABLE');
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.has_breakout_capability, false);
  assert.equal(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_verdict, 'NO_EVALUABLE');
  assert.ok(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_blockers.includes('M5_DIR_NOT_ALIGNED_FOR_BREAKOUT'));
  assert.ok(res.entry?.wall_breakout_metadata.breakout_capability_assessment.capability_blockers.includes('EXECUTION_COSTS_INCOMPLETE'));

  // Caso adicional: con costos completos y muro moderado pero M5_DIR en contra -> CAPACIDAD_CONDICIONADA / CAPACIDAD_CONDICIONAL
  resetL01DefensaLimiteMemory();
  const cond = evaluateL01DefensaLimite(
    makeInput({
      snap: 'M5-COND',
      price: 1.0669,
      m15Trend: 'BAJISTA',
      m5Dir: 'BEAR',
      m5DirEr: 0.15,
      remPot: 22,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_RES_MOD', price: 1.0682, zone_low: 1.0680, zone_high: 1.0683, strength: 0.55 }],
    }),
  );
  assert.equal(cond.status, 'ENTRY_FOUND');
  assert.equal(cond.entry?.expansion_breakout_evaluation.breakout_capability, 'CAPACIDAD_CONDICIONADA');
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
      impulseSide: 'BEAR',
      remPot: 24,
      trigDir: 'BAJISTA',
      microDir: 'BEAR',
      entryForce: 0.58,
      trigEr: 0.38,
      contCap: 0.65,
      fakeout: 0.1,
      trap: 0.1,
      executionCosts: STD_COSTS,
      emEvents: [CEILING_EM_REJ],
      opObstaclesBelow: [{ obstacle_ref: 'M5_SUP_1', price: 1.0725, zone_low: 1.0724, zone_high: 1.0727, strength: 0.42 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'DEFENSA_TECHO_CONFIRMADA');
  assert.equal(res.entry?.direction, 'SELL');
  assert.equal(res.entry?.expansion_breakout_evaluation.breakout_capability, 'CAPACIDAD_FAVORABLE');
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

test('L01-17 Opera sin risk_state ni veto HOSTILE_ENVIRONMENT y mantiene MISSING_CRITICAL_METADATA fail-closed', () => {
  const w1 = evaluateL01DefensaLimite(makeInput({ snap: 'M5-1', price: 1.06635 }));
  assert.equal(w1.status, 'SEEKING_ENTRY');

  const ok = evaluateL01DefensaLimite(
    makeInput({
      snap: 'M5-2',
      price: 1.0669,
      m15Trend: 'BAJISTA',
      m5Dir: 'BEAR',
      emEvents: [FLOOR_EM_REJ],
      executionCosts: STD_COSTS,
    }),
  );
  assert.equal(ok.status, 'ENTRY_FOUND');
  assert.equal(ok.checks.some(c => c.id === 'RISK_ENVIRONMENT'), false);

  const miss = evaluateL01DefensaLimite(makeInput({ snap: 'M5-3', omitTrigger: true }));
  assert.equal(miss.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('L01-18 Fase B causal estricta desde t+1 (no contamina con vela de entrada)', () => {
  const report = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0680,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0680, break_buffer_pips: 0.5 },
    subsequent_closes: [1.0672, 1.0675, 1.0681, 1.0679],
    macro_regime_state: 'LATERALIDAD_PROTEGIDA',
    m5_dir_aligned_later: true,
  });
  assert.equal(report.bars_observed_after_entry, 4);
  assert.equal(report.mae_6_pips, 0);
  assert.equal(report.mfe_6_pips, 12);
  // 1.0681 > 1.0680 + 0.00005 => supero far+buffer, pero luego 1.0679 reentro en la zona => RUPTURA_FALLIDA
  assert.equal(report.wall_zone_cleared, true);
  assert.equal(report.reached_target_wall_ahead, true);
  assert.equal(report.local_rebound_invalidated, false);
  assert.equal(report.breakout_monitoring_state, 'RUPTURA_FALLIDA');
  assert.equal(report.resolution, 'RUPTURA_FALLIDA');
});

// ═══════════════════════════════════════════════════════════════════════════════
// PRUEBAS ANEXO v4 — T01..T19 (RUTAS A/B, MURO AGRUPADO MTF Y VERIFICACIÓN)
// ═══════════════════════════════════════════════════════════════════════════════

test('T01 impulse_side opuesto en rebote temprano BUY -> NO_EVALUABLE_IMPULSO_EN_TRANSICION (no veta ENTRY_FOUND)', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BEAR',
      remPot: 14,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.is_calibrated_probability, false);
  assert.equal(ev.impulse_direction_validity, 'NO_EVALUABLE_IMPULSO_EN_TRANSICION');
  assert.equal(ev.breakout_capability, 'NO_EVALUABLE');
  assert.equal(ev.projected_post_wall_expansion.remaining_potential_pips_aligned, null);
});

test('T02 impulse_side NEUTRAL -> NO_DIRECTIONAL_IMPULSE y breakout_capability NO_EVALUABLE', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'NEUTRAL',
      remPot: 0,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry!.expansion_breakout_evaluation.impulse_direction_validity, 'NO_DIRECTIONAL_IMPULSE');
  assert.equal(res.entry!.expansion_breakout_evaluation.breakout_capability, 'NO_EVALUABLE');
});

test('T03 Ruta B usa SOLO remaining_potential_pips (8p), NUNCA projected_run_pips (20p)', () => {
  // price=1.0669, muro=[1.0679, 1.0682] -> D_lejano=13p, B_ruptura=0.75p (0.25*3p) -> req=13.75p
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      remPot: 8,
      projRun: 20,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.projected_post_wall_expansion.remaining_potential_pips_aligned, 8);
  assert.equal(ev.breakout_capability, 'CAPACIDAD_INSUFICIENTE');
  assert.ok((ev.projected_post_wall_expansion.gross_post_wall_pips ?? 0) < 0);
});

test('T04 Costos incompletos -> NO_EVALUABLE_SIN_COSTOS y net_* en null (no asume 0)', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      remPot: 25,
      executionCosts: { spread_pips: 0.8, commission_round_trip_pips: null, slippage_round_trip_pips: 0.2 },
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.execution_costs.status, 'NO_EVALUABLE_SIN_COSTOS');
  assert.equal(ev.pre_wall_opportunity.net_space_pips, null);
  assert.equal(ev.projected_post_wall_expansion.net_post_wall_pips, null);
  assert.equal(ev.breakout_capability, 'NO_EVALUABLE');
});

test('T05 Ruta A viable aunque Ruta B sea CAPACIDAD_INSUFICIENTE -> CAP_TP_BEFORE_WALL_AHEAD', () => {
  // D_cercano=10p, net_space=8.5p >= 5p | D_lejano=14p + 0.75p = 14.75p > remPot=11p
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      remPot: 11,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0681, zone_low: 1.0679, zone_high: 1.0683, strength: 0.5 }],
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.pre_wall_opportunity.viable_without_breakout, true);
  assert.equal(ev.breakout_capability, 'CAPACIDAD_INSUFICIENTE');
  assert.equal(ev.k2_tp_guidance, 'CAP_TP_BEFORE_WALL_AHEAD');
});

test('T06 Ruta B supera far_edge + buffer pero net_post_wall_pips <= 5p -> CAPACIDAD_CONDICIONADA', () => {
  // D_lejano=13p + 0.75p = 13.75p; cost=1.5p; remPot=18p -> net=2.75p <= 5p
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      m5Dir: 'BULL',
      m5DirEr: 0.35,
      remPot: 18,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.5 }],
    }),
  );
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.breakout_capability, 'CAPACIDAD_CONDICIONADA');
  assert.equal(ev.projected_post_wall_expansion.exceeds_5p_post_wall, false);
});

test('T07 Ruta B favorable incluso ante muro H1 si supera > 5p netos con soporte limpio', () => {
  // D_lejano=13p + 0.75p = 13.75p; cost=1.5p; remPot=22p -> net=6.75p > 5p
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      m5Dir: 'BULL',
      m5DirEr: 0.35,
      remPot: 22,
      entryForce: 0.6,
      trigEr: 0.4,
      contCap: 0.7,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      macroObstaclesAbove: [{ obstacle_ref: 'H1_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0682, strength: 0.8 }],
    }),
  );
  const ev = res.entry!.expansion_breakout_evaluation;
  assert.equal(ev.breakout_capability, 'CAPACIDAD_FAVORABLE');
  assert.equal(ev.projected_post_wall_expansion.exceeds_5p_post_wall, true);
  assert.equal(ev.k2_tp_guidance, 'BREAKOUT_EXTENSION_PLAUSIBLE');
});

test('T08 Agrupacion MTF solo por solapamiento real (muros separados 3p NO se fusionan)', () => {
  const res = evaluateL01DefensaLimite(
    makeInput({
      price: 1.0669,
      impulseSide: 'BULL',
      remPot: 18,
      executionCosts: STD_COSTS,
      emEvents: [FLOOR_EM_REJ],
      opObstaclesAbove: [{ obstacle_ref: 'M5_R1', price: 1.0680, zone_low: 1.0679, zone_high: 1.0681, strength: 0.5 }],
      tacObstaclesAbove: [
        { obstacle_ref: 'M15_OVERLAP', price: 1.0682, zone_low: 1.06805, zone_high: 1.0683, strength: 0.6 },
        { obstacle_ref: 'M15_SEPARATE', price: 1.0688, zone_low: 1.0686, zone_high: 1.0689, strength: 0.7 },
      ],
    }),
  );
  const wg = res.entry!.expansion_breakout_evaluation.wall_geometry;
  assert.deepEqual(wg.confluent_timeframes, ['M5', 'M15']);
  assert.deepEqual(wg.source_refs, ['M5_R1', 'M15_OVERLAP']);
  assert.equal(wg.near_edge, 1.0679);
  assert.equal(wg.far_edge, 1.0683);
  assert.equal(wg.zone_width_pips, 4);
});

test('T09 INTENTO_RECHAZADO (entra en zona y retrocede sin cerrar > far_edge + buffer)', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.0675, 1.0681, 1.0674],
  });
  assert.equal(r.breakout_monitoring_state, 'INTENTO_RECHAZADO');
  assert.equal(r.continuation_assessment.rejected_without_clear, true);
  assert.equal(r.continuation_assessment.failed_after_clear, false);
});

test('T10 ZONA_SUPERADA -> RUPTURA_FALLIDA (cierra fuera > far_edge + buffer y regresa <= far_edge)', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.0680, 1.06835, 1.0681],
  });
  assert.equal(r.breakout_monitoring_state, 'RUPTURA_FALLIDA');
  assert.equal(r.continuation_assessment.cleared_far_edge_with_buffer, true);
  assert.equal(r.continuation_assessment.failed_after_clear, true);
});

test('T11 ZONA_SUPERADA -> RUPTURA_ACEPTADA sin retest (2 cierres consecutivos fuera)', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.0685],
  });
  assert.equal(r.breakout_monitoring_state, 'RUPTURA_ACEPTADA');
  assert.equal(r.continuation_assessment.acceptance_closes_beyond, 2);
});

test('T12 CONTINUIDAD_POSTERIOR (> 5p netos despues de far_edge en velas t+1..)', () => {
  // far_edge=1.0682, cost=1.5p, close=1.0689 -> post = 7 - 1.5 = 5.5p > 5p
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.0685, 1.0689],
  });
  assert.equal(r.post_wall_cost_basis, 'NET_WITH_COSTS');
  assert.equal(r.breakout_monitoring_state, 'CONTINUIDAD_POSTERIOR');
  assert.equal(r.continuation_assessment.latest_attempt_state, 'CONTINUIDAD_POSTERIOR');
  assert.equal(r.continuation_assessment.max_post_wall_pips, 5.5);
});

// ═══════════════════════════════════════════════════════════════════════════════
// PRUEBAS T13..T19 (GEOMETRÍA OBLIGATORIA, RETEST, REINTENTOS Y BUGS SUTILES)
// ═══════════════════════════════════════════════════════════════════════════════

test('T13 Geometria ausente o mal orientada en Fase B -> NO_EVALUABLE_SIN_GEOMETRIA', () => {
  const missing = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: undefined as any,
    total_cost_pips: 1.5,
    subsequent_closes: [1.0685],
  });
  assert.equal(missing.breakout_monitoring_state, 'NO_EVALUABLE_SIN_GEOMETRIA');
  assert.equal(missing.resolution, 'NO_EVALUABLE_GEOMETRIA');
  assert.equal(missing.wall_zone_cleared, false);

  const inverted = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0685, far_edge: 1.0680, break_buffer_pips: 0.5 },
    subsequent_closes: [1.0686],
  });
  assert.equal(inverted.breakout_monitoring_state, 'NO_EVALUABLE_SIN_GEOMETRIA');
  assert.equal(inverted.wall_zone_cleared, false);
});

test('T14 Retest en banda [far_edge, far_edge+buffer] y confirmacion posterior', () => {
  const pending = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.06825],
  });
  assert.equal(pending.breakout_monitoring_state, 'RETEST_PENDIENTE');
  assert.equal(pending.continuation_assessment.retest_observed, true);
  assert.equal(pending.continuation_assessment.retest_confirmed, false);

  const confirmed = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.06825, 1.0684],
  });
  assert.equal(confirmed.breakout_monitoring_state, 'RETEST_CONFIRMADO');
  assert.equal(confirmed.continuation_assessment.retest_observed, true);
  assert.equal(confirmed.continuation_assessment.retest_confirmed, true);
});

test('T15 Fallo tras superar seguido de nuevo intento aceptado (precedencia del ultimo intento)', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.0681, 1.0684, 1.0685],
  });
  assert.equal(r.breakout_monitoring_state, 'RUPTURA_ACEPTADA');
  assert.equal(r.resolution, 'MURO_SUPERADO');
  assert.equal(r.continuation_assessment.attempt_count, 2);
  assert.equal(r.continuation_assessment.failed_after_clear_count, 1);
  assert.equal(r.continuation_assessment.failed_after_clear, true);
  assert.equal(r.continuation_assessment.current_acceptance_streak, 2);
});

test('T16 Prueba exclusiva de near_edge (sin penetrar zona) NO marca wall_zone_cleared', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.0679, 1.0675],
  });
  assert.equal(r.breakout_monitoring_state, 'PRUEBA_DE_ZONA');
  assert.equal(r.wall_zone_cleared, false);
  assert.equal(r.reached_target_wall_ahead, false);
  assert.equal(r.continuation_assessment.entered_zone, false);
});

test('T17 Simetria SELL en Fase B y aceptacion configurable', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|CEILING|M5-2',
    direction: 'SELL',
    reference_price: 1.0739,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0748,
    target_reference_price: 1.0728,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0728, far_edge: 1.0725, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    acceptance_closes_required: 3,
    subsequent_closes: [1.07235, 1.0722, 1.0720],
  });
  assert.equal(r.wall_zone_cleared, true);
  assert.equal(r.breakout_monitoring_state, 'RUPTURA_ACEPTADA');
  assert.equal(r.continuation_assessment.acceptance_closes_beyond, 3);
  assert.equal(r.resolution, 'MURO_SUPERADO');
});

test('T18 Bug sutil 1: max_post_wall_pips se registra en la misma vela que rompe (IDLE y PRE_CLEAR)', () => {
  const fromIdle = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    acceptance_closes_required: 1,
    subsequent_closes: [1.0689],
  });
  assert.equal(fromIdle.breakout_monitoring_state, 'RUPTURA_ACEPTADA');
  assert.equal(fromIdle.continuation_assessment.max_post_wall_pips, 5.5);

  const fromPreClear = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    acceptance_closes_required: 1,
    subsequent_closes: [1.0680, 1.0689],
  });
  assert.equal(fromPreClear.breakout_monitoring_state, 'RUPTURA_ACEPTADA');
  assert.equal(fromPreClear.continuation_assessment.max_post_wall_pips, 5.5);
});

test('T19 Bug sutil 2: CONTINUIDAD_POSTERIOR no se sobrescribe a ACEPTADA en retroceso leve fuera de buffer', () => {
  const r = evaluateL01PostEntryPhaseB({
    touch_cycle_id: 'LAT-1|FLOOR|M5-2',
    direction: 'BUY',
    reference_price: 1.0669,
    entry_snapshot_id: 'M5-2',
    invalidation_price: 1.0660,
    target_reference_price: 1.0679,
    midpoint: 1.0704,
    wall_geometry: { near_edge: 1.0679, far_edge: 1.0682, break_buffer_pips: 0.75 },
    total_cost_pips: 1.5,
    subsequent_closes: [1.06835, 1.0685, 1.0689, 1.0685],
  });
  assert.equal(r.breakout_monitoring_state, 'CONTINUIDAD_POSTERIOR');
  assert.equal(r.continuation_assessment.latest_attempt_state, 'CONTINUIDAD_POSTERIOR');
  assert.equal(r.continuation_assessment.max_post_wall_pips, 5.5);
});

test('T20 L01 emite breakout_verdict y pipeline_wall_selection directos sin ambiguedad (ROMPE -> SECOND_WALL / NO_SECOND_WALL_AFTER_BREAKOUT, NO_ROMPE -> FIRST_WALL, NOT_AVAILABLE -> NO_EXECUTABLE_WALL_AHEAD)', () => {
  // 1) ROMPE con segundo muro -> SECOND_WALL
  const resWithSecond = evaluateL01DefensaLimite(
    makeInput({
      snap: 'T20-1',
      price: 1.0669,
      emEvents: [
        { event_id: 'EM-T20-1', event_type: 'REJECTION_SUPPORT', status: 'ACTIVE', price_level: 1.06655, bars_ago: 1 },
      ],
      executionCosts: { spread_pips: 0.6, commission_round_trip_pips: 0.2, slippage_round_trip_pips: 0.1 },
      impulseSide: 'BULL',
      remPot: 25.0,
      entryForce: 0.85,
      trigEr: 0.65,
      contCap: 0.78,
      m5Dir: 'BULL',
      m5DirEr: 0.42,
      fakeout: 0.08,
      trap: 0.08,
      opObstaclesAbove: [
        { level_ref: 'M5_RES_1', price: 1.0676, zone_low: 1.06756, zone_high: 1.06764, strength: 0.4, status: 'ACTIVE' },
      ],
      tacObstaclesAbove: [
        { level_ref: 'M15_RES_2', price: 1.0695, zone_low: 1.06945, zone_high: 1.06955, strength: 0.6, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(resWithSecond.status, 'ENTRY_FOUND');
  assert.equal(resWithSecond.entry?.expansion_breakout_evaluation.breakout_verdict, 'ROMPE');
  assert.equal(resWithSecond.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'SECOND_WALL');
  assert.equal(resWithSecond.entry?.expansion_breakout_evaluation.second_wall_available, true);
  assert.equal(resWithSecond.entry?.expansion_breakout_evaluation.second_wall_ref, 'M15_RES_2');

  // 2) ROMPE sin segundo muro -> NO_SECOND_WALL_AFTER_BREAKOUT
  resetL01DefensaLimiteMemory();
  const resNoSecond = evaluateL01DefensaLimite(
    makeInput({
      snap: 'T20-2',
      price: 1.0669,
      emEvents: [
        { event_id: 'EM-T20-2', event_type: 'REJECTION_SUPPORT', status: 'ACTIVE', price_level: 1.06655, bars_ago: 1 },
      ],
      executionCosts: { spread_pips: 0.6, commission_round_trip_pips: 0.2, slippage_round_trip_pips: 0.1 },
      impulseSide: 'BULL',
      remPot: 25.0,
      entryForce: 0.85,
      trigEr: 0.65,
      contCap: 0.78,
      m5Dir: 'BULL',
      m5DirEr: 0.42,
      fakeout: 0.08,
      trap: 0.08,
      opObstaclesAbove: [
        { level_ref: 'M5_RES_1', price: 1.0676, zone_low: 1.06756, zone_high: 1.06764, strength: 0.4, status: 'ACTIVE' },
      ],
      tacObstaclesAbove: [],
    }),
  );
  assert.equal(resNoSecond.status, 'ENTRY_FOUND');
  assert.equal(resNoSecond.entry?.expansion_breakout_evaluation.breakout_verdict, 'ROMPE');
  assert.equal(resNoSecond.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
  assert.equal(resNoSecond.entry?.expansion_breakout_evaluation.second_wall_available, false);

  // 3) NO_ROMPE -> FIRST_WALL
  resetL01DefensaLimiteMemory();
  const resNoBreak = evaluateL01DefensaLimite(
    makeInput({
      snap: 'T20-3',
      price: 1.0669,
      emEvents: [
        { event_id: 'EM-T20-3', event_type: 'REJECTION_SUPPORT', status: 'ACTIVE', price_level: 1.06655, bars_ago: 1 },
      ],
      executionCosts: { spread_pips: 0.6, commission_round_trip_pips: 0.2, slippage_round_trip_pips: 0.1 },
      impulseSide: 'BULL',
      remPot: 2.5,
      opObstaclesAbove: [
        { level_ref: 'M5_RES_1', price: 1.0676, zone_low: 1.06756, zone_high: 1.06764, strength: 0.4, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(resNoBreak.status, 'ENTRY_FOUND');
  assert.equal(resNoBreak.entry?.expansion_breakout_evaluation.breakout_verdict, 'NO_ROMPE');
  assert.equal(resNoBreak.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'FIRST_WALL');

  // 4) NOT_AVAILABLE -> NO_EXECUTABLE_WALL_AHEAD
  resetL01DefensaLimiteMemory();
  const resNotAvail = evaluateL01DefensaLimite(
    makeInput({
      snap: 'T20-4',
      price: 1.0669,
      emEvents: [
        { event_id: 'EM-T20-4', event_type: 'REJECTION_SUPPORT', status: 'ACTIVE', price_level: 1.06655, bars_ago: 1 },
      ],
      executionCosts: { spread_pips: 0.6 }, // costos incompletos -> NOT_AVAILABLE
      opObstaclesAbove: [
        { level_ref: 'M5_RES_1', price: 1.0676, zone_low: 1.06756, zone_high: 1.06764, strength: 0.4, status: 'ACTIVE' },
      ],
    }),
  );
  assert.equal(resNotAvail.status, 'ENTRY_FOUND');
  assert.equal(resNotAvail.entry?.expansion_breakout_evaluation.breakout_verdict, 'NOT_AVAILABLE');
  assert.equal(resNotAvail.entry?.expansion_breakout_evaluation.pipeline_wall_selection, 'NO_EXECUTABLE_WALL_AHEAD');
});
