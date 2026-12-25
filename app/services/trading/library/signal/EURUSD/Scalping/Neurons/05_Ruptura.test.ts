import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { evaluateRuptura, resetRupturaMemory, type RupturaConfig } from './05_Ruptura';

type Wall = { price: number; zone_low: number; zone_high: number; strength: number; distance_from_current_price_pips: number; source_level_ref: string } | null;

interface O {
  snap?: string;
  price?: number;
  atr?: number;
  m5Trend?: string;
  m15Trend?: string;
  h1?: string;
  /** undefined = muro por defecto según la dirección; null = sin muro. */
  wall?: Wall | 'ABSENT' | 'BAD';
  buy?: boolean;
  bp?: Record<string, unknown> | null;
  impulseReady?: boolean;
  direction?: string | null;
  timing?: number;
  fakeout?: number;
  env?: string;
  riskState?: string;
  m15Up?: number;
  m15Down?: number;
  exhaustion?: boolean;
  trendExhaustion?: boolean;
  partner?: unknown;
}

const WALL_BUY: Wall = {
  price: 1.0852, zone_low: 1.085, zone_high: 1.0852, strength: 0.8, distance_from_current_price_pips: 2, source_level_ref: 'R1',
};
const WALL_SELL: Wall = {
  price: 1.083, zone_low: 1.083, zone_high: 1.0832, strength: 0.8, distance_from_current_price_pips: 2, source_level_ref: 'S1',
};

const BUY_PRESS = [1.08485, 1.0849, 1.08488];
const SELL_PRESS = [1.08325, 1.0832, 1.08322];

function build(o: O = {}) {
  const buy = o.buy ?? true;
  const trend = o.m5Trend ?? (buy ? 'ALCISTA' : 'BAJISTA');
  const sid = o.snap ?? 'S1';
  const defaultWall = buy ? WALL_BUY : WALL_SELL;
  const wallVal = o.wall === undefined ? defaultWall : o.wall;
  const op: Record<string, unknown> = {
    operational_upside_structural_space_pips: 12,
    operational_downside_structural_space_pips: 12,
    operational_upside_space_status: 'MEASURED',
    operational_downside_space_status: 'MEASURED',
    choch_events: [],
    bos_events: [],
    breakout_pressure: o.bp === undefined ? { resistance_breached: false, support_breached: false, bullish_bos: false, bearish_bos: false, state: 'NEUTRAL' } : o.bp,
  };
  const key = buy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
  if (wallVal === 'BAD') op[key] = { zone_low: 'x' };
  else if (wallVal !== 'ABSENT') op[key] = wallVal;
  return {
    trend_state: {
      snapshotId: 'M5-100',
      macro_h1: { macro_trend_direction: o.h1 ?? 'LATERAL' },
      tactical_m15: { trend_direction: o.m15Trend ?? 'LATERAL' },
      operational_m5: {
        current_price: o.price ?? BUY_PRESS[0],
        current_atr: o.atr ?? 0.0004,
        trend_direction: trend,
        exhaustion_detected: o.trendExhaustion,
      },
    },
    structure_state: {
      snapshotId: sid,
      macro: {
        macro_upside_structural_space_pips: 20, macro_downside_structural_space_pips: 20,
        macro_upside_space_status: 'MEASURED', macro_downside_space_status: 'MEASURED',
      },
      tactical: {
        tactical_upside_structural_space_pips: o.m15Up ?? 15,
        tactical_downside_structural_space_pips: o.m15Down ?? 15,
        tactical_upside_space_status: 'MEASURED', tactical_downside_space_status: 'MEASURED',
      },
      operational: op,
    },
    trigger_state: {
      snapshotId: sid,
      impulse: { is_impulse_ready: o.impulseReady ?? true, impulse_side: buy ? 'BULL' : 'BEAR', exhaustion_detected: o.exhaustion },
      entryPrecision: { execution_timing_score: o.timing ?? 0.7 },
      microstructure: { fakeout_probability: o.fakeout ?? 0.2, liquidity_trap_risk: 0.2, manipulation_risk: 0.1 },
    },
    risk_state: { environment_state: o.env ?? 'clean', risk_state: o.riskState ?? 'NORMAL' },
    direction_state: o.direction === null ? undefined : { operational: { direction: o.direction ?? (buy ? 'BULL' : 'BEAR') } },
    partner_pullback: o.partner,
  };
}

const run = (o: O = {}, cfg: Partial<RupturaConfig> = {}) => evaluateRuptura(build(o), cfg);

/** Tres velas de presión (S1..S3). */
function press3(buy = true, extra: O = {}) {
  const prices = buy ? BUY_PRESS : SELL_PRESS;
  return prices.map((p, i) => run({ snap: `S${i + 1}`, price: p, buy, ...extra }));
}

beforeEach(() => resetRupturaMemory());

test('P1 Sin muro adelante: NO_WALL_AHEAD', () => {
  const r = run({ wall: null });
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'NO_WALL_AHEAD');
});

test('P2 Muro lejano: NO_PRESSURE y sin memoria', () => {
  const r = run({ price: 1.084 });
  assert.equal(r.not_applicable_reason, 'NO_PRESSURE');
  // Sin lock: una ruptura posterior sin muro en lista no se interpreta.
  const r2 = run({ snap: 'S2', price: 1.0853, wall: null });
  assert.equal(r2.not_applicable_reason, 'NO_WALL_AHEAD');
});

test('P3 Presionando el muro: SEEKING esperando WALL_BREAK (BUY)', () => {
  const [r1, r2, r3] = press3();
  for (const r of [r1, r2, r3]) {
    assert.equal(r.status, 'SEEKING_ENTRY');
    assert.equal(r.verdict, 'EN_PRESION');
    assert.deepEqual(r.waiting_for, ['WALL_BREAK']);
    assert.equal(r.seeking_direction, 'BUY');
  }
});

test('P4 BUY: 2 cierres más allá tras presión -> ENTRY_FOUND; el muro roto desaparece de la lista y se recuerda su zona', () => {
  press3();
  const b1 = run({ snap: 'S4', price: 1.0853, wall: null });
  assert.equal(b1.status, 'SEEKING_ENTRY');
  assert.deepEqual(b1.waiting_for, ['BREAK_CONFIRMATION']);
  const b2 = run({ snap: 'S5', price: 1.0854, wall: null, h1: 'ALCISTA', m15Trend: 'LATERAL' });
  assert.equal(b2.status, 'ENTRY_FOUND');
  assert.equal(b2.verdict, 'RUPTURA_CONFIRMADA');
  assert.equal(b2.entry?.direction, 'BUY');
  assert.equal(b2.entry?.motivo, 'WALL_BREAKOUT_CONTINUATION');
  assert.equal(b2.entry?.reference_price, 1.0854);
  assert.deepEqual(b2.entry?.wall, { side: 'RESISTENCIA', zone_low: 1.085, zone_high: 1.0852, strength: 0.8 });
  assert.equal(b2.entry?.press.press_count, 3);
  assert.equal(b2.entry?.press.break_closes, 2);
  assert.equal(b2.entry?.press.watch_candle, 5);
  assert.equal(b2.entry?.k2_references.invalidation_price, 1.085);
  assert.equal(b2.entry?.context.h1_relation, 'A_FAVOR');
  assert.equal(b2.entry?.context.m15_trend_relation, 'SIN_DIRECCION');
  assert.equal(b2.entry?.context.ref_source, 'M5');
});

test('P5 SELL: espejo con soporte', () => {
  press3(false);
  const b1 = run({ snap: 'S4', price: 1.0829, buy: false, wall: null });
  assert.deepEqual(b1.waiting_for, ['BREAK_CONFIRMATION']);
  const b2 = run({ snap: 'S5', price: 1.0828, buy: false, wall: null });
  assert.equal(b2.status, 'ENTRY_FOUND');
  assert.equal(b2.entry?.direction, 'SELL');
  assert.equal(b2.entry?.wall.side, 'SOPORTE');
  assert.equal(b2.entry?.k2_references.invalidation_price, 1.0832);
});

test('P6 Un cierre más allá con confirmación estructural independiente -> ENTRY_FOUND', () => {
  press3();
  const r = run({
    snap: 'S4', price: 1.0853, wall: null,
    bp: { resistance_breached: true, support_breached: false, bullish_bos: false, bearish_bos: false, state: 'BREAKOUT_BULLISH' },
  });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.press.break_closes, 1);
  assert.equal(r.entry?.audit.structural_break_confirmed, true);
  assert.equal(r.entry?.audit.breakout_pressure_state, 'BREAKOUT_BULLISH');
});

test('P7 Un cierre más allá sin confirmación: espera BREAK_CONFIRMATION', () => {
  press3();
  const r = run({ snap: 'S4', price: 1.0853, wall: null });
  assert.equal(r.status, 'SEEKING_ENTRY');
  assert.equal(r.verdict, 'EN_PRESION');
  assert.deepEqual(r.waiting_for, ['BREAK_CONFIRMATION']);
});

test('P8 Cierre de vuelta dentro reinicia la ruptura; 2 fallos -> WALL_REJECTED y luego EVENT_ALREADY_HANDLED', () => {
  press3();
  assert.deepEqual(run({ snap: 'S4', price: 1.0853 }).waiting_for, ['BREAK_CONFIRMATION']);
  const back = run({ snap: 'S5', price: 1.0851 });
  assert.equal(back.status, 'SEEKING_ENTRY');
  assert.deepEqual(back.waiting_for, ['WALL_BREAK']);
  assert.deepEqual(run({ snap: 'S6', price: 1.0853 }).waiting_for, ['BREAK_CONFIRMATION']);
  const rej = run({ snap: 'S7', price: 1.0851 });
  assert.equal(rej.status, 'NOT_APPLICABLE');
  assert.equal(rej.not_applicable_reason, 'WALL_REJECTED');
  assert.equal(rej.verdict, 'RECHAZADA');
  const again = run({ snap: 'S8', price: 1.0851 });
  assert.equal(again.not_applicable_reason, 'EVENT_ALREADY_HANDLED');
});

test('P9 Retroceso de 1 ATR desde el borde cercano -> WALL_REJECTED (terminal)', () => {
  run({ snap: 'S1', price: 1.08485 });
  const r = run({ snap: 'S2', price: 1.0845 });
  assert.equal(r.not_applicable_reason, 'WALL_REJECTED');
  assert.equal(run({ snap: 'S3', price: 1.0849 }).not_applicable_reason, 'EVENT_ALREADY_HANDLED');
});

test('P10 Ruptura sin tiempo de presión suficiente: NO_PRESSURE', () => {
  run({ snap: 'S1', price: 1.08485 });
  run({ snap: 'S2', price: 1.0853, wall: null });
  const r = run({ snap: 'S3', price: 1.0854, wall: null });
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'NO_PRESSURE');
});

test('P11 Ventana: vela 12 aún vigila, la 13 -> NO_RESOLUTION_IN_WINDOW y no se reabre', () => {
  for (let i = 1; i <= 12; i++) {
    const r = run({ snap: `S${i}`, price: 1.0849 });
    assert.equal(r.status, 'SEEKING_ENTRY', `S${i}`);
  }
  const r13 = run({ snap: 'S13', price: 1.0849 });
  assert.equal(r13.not_applicable_reason, 'NO_RESOLUTION_IN_WINDOW');
  assert.equal(r13.verdict, 'SIN_RESOLUCION');
  assert.equal(run({ snap: 'S14', price: 1.0849 }).not_applicable_reason, 'EVENT_ALREADY_HANDLED');
});

test('P12 No perseguir: ruptura lejana -> CHASE_TOO_LATE', () => {
  press3();
  const r = run({
    snap: 'S4', price: 1.0865, wall: null,
    bp: { resistance_breached: true, support_breached: false, bullish_bos: false, bearish_bos: false, state: 'BREAKOUT_BULLISH' },
  });
  assert.equal(r.not_applicable_reason, 'CHASE_TOO_LATE');
  assert.equal(r.verdict, 'RUPTURA_CONFIRMADA');
});

test('P13 Espacio reducido tras el muro (M15 a 1 pip) no veta -> ENTRY_FOUND e informa referencia a K2', () => {
  press3();
  run({ snap: 'S4', price: 1.0853, wall: null, m15Up: 1 });
  const r = run({ snap: 'S5', price: 1.0854, wall: null, m15Up: 1 });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.k2_references.free_space_pips, 1);
  assert.equal(r.entry?.k2_references.limiting_wall_context, 'M15');
});

test('P14 M5 LATERAL usa M15 como referencia (aviso); ambas LATERAL -> NO_TREND_REFERENCE', () => {
  const r = run({ snap: 'S1', m5Trend: 'LATERAL', m15Trend: 'ALCISTA' });
  assert.equal(r.status, 'SEEKING_ENTRY');
  assert.equal(r.seeking_direction, 'BUY');
  assert.ok(r.warnings.includes('REF_FROM_M15'));
  resetRupturaMemory();
  const n = run({ snap: 'S1', m5Trend: 'LATERAL', m15Trend: 'LATERAL' });
  assert.equal(n.not_applicable_reason, 'NO_TREND_REFERENCE');
});

test('P14b Entrada con referencia M15 informa ref_source M15', () => {
  const o: O = { m5Trend: 'LATERAL', m15Trend: 'ALCISTA' };
  press3(true, o);
  run({ snap: 'S4', price: 1.0853, wall: null, ...o });
  const r = run({ snap: 'S5', price: 1.0854, wall: null, ...o });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.context.ref_source, 'M15');
});

test('P15 Tendencia en contra del muro vigilado -> TREND_AGAINST y limpia el lock', () => {
  run({ snap: 'S1', price: 1.08485 });
  const r = run({ snap: 'S2', price: 1.0849, m5Trend: 'BAJISTA', buy: false, wall: null });
  assert.equal(r.not_applicable_reason, 'TREND_AGAINST');
  const r3 = run({ snap: 'S3', price: 1.0849 });
  assert.equal(r3.status, 'SEEKING_ENTRY');
  assert.equal(r3.waiting_for[0], 'WALL_BREAK');
});

test('P16 Ruptura confirmada pero faltan confirmaciones: espera y entra en la vela siguiente', () => {
  press3();
  run({ snap: 'S4', price: 1.0853, wall: null, impulseReady: false });
  const w = run({ snap: 'S5', price: 1.0854, wall: null, impulseReady: false });
  assert.equal(w.status, 'SEEKING_ENTRY');
  assert.equal(w.verdict, 'RUPTURA_CONFIRMADA');
  assert.deepEqual(w.waiting_for, ['TRIGGER_CONFIRMATION']);
  const e = run({ snap: 'S6', price: 1.0854, wall: null });
  assert.equal(e.status, 'ENTRY_FOUND');
  assert.equal(e.entry?.press.watch_candle, 6);
});

test('P17 Entorno hostil / SYSTEMIC_RISK_ELEVATED es informativo y NO borra el lock de presión', () => {
  run({ snap: 'S1', price: 1.08485 });
  const h = run({ snap: 'S2', price: 1.0849, env: 'hostile' });
  assert.equal(h.status, 'SEEKING_ENTRY');
  assert.ok(h.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
  assert.equal(h.checks.find((c) => c.id === 'RISK_ENVIRONMENT')?.passed, null);
  const s = run({ snap: 'S3', price: 1.0849, riskState: 'SYSTEMIC_RISK_ELEVATED' });
  assert.equal(s.status, 'SEEKING_ENTRY');
  assert.ok(s.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
  run({ snap: 'S4', price: 1.0853, wall: null });
  const r = run({ snap: 'S5', price: 1.0854, wall: null });
  assert.equal(r.status, 'ENTRY_FOUND'); // el lock de S1-S3 se conservó intacto
});

test('P18 La misma snapshot repetida no cuenta vela', () => {
  const cfg = { minPressCandles: 2 };
  run({ snap: 'S1', price: 1.08485 }, cfg);
  run({ snap: 'S1', price: 1.08485 }, cfg);
  run({ snap: 'S1', price: 1.08485 }, cfg);
  run({ snap: 'S2', price: 1.0849 }, cfg);
  run({ snap: 'S3', price: 1.0853, wall: null }, cfg);
  const r = run({ snap: 'S4', price: 1.0854, wall: null }, cfg);
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.press.press_count, 2);
  assert.equal(r.entry?.press.watch_candle, 4);
});

test('P19 Si 03 ya entró en la misma dirección: EVENT_ALREADY_HANDLED; en dirección opuesta se ignora', () => {
  const same = run({ snap: 'S1', price: 1.08485, partner: { status: 'ENTRY_FOUND', entry: { direction: 'BUY' } } });
  assert.equal(same.not_applicable_reason, 'EVENT_ALREADY_HANDLED');
  assert.equal(run({ snap: 'S2', price: 1.0849 }).not_applicable_reason, 'EVENT_ALREADY_HANDLED');
  resetRupturaMemory();
  const opp = run({ snap: 'S1', price: 1.08485, partner: { status: 'ENTRY_FOUND', entry: { direction: 'SELL' } } });
  assert.equal(opp.status, 'SEEKING_ENTRY');
});

test('P20 Muro nuevo (otra zona) sustituye al bloqueado mientras no se rompió', () => {
  run({ snap: 'S1', price: 1.08485 });
  // El motor S/R regenera el muro más abajo (zona distinta, sin solape) y el precio no rompió el anterior.
  const wallB: Wall = { price: 1.0848, zone_low: 1.0846, zone_high: 1.0848, strength: 0.7, distance_from_current_price_pips: 1, source_level_ref: 'R2' };
  const r = run({ snap: 'S2', price: 1.0845, wall: wallB });
  assert.ok(r.warnings.includes('WALL_REPLACED'));
  assert.equal(r.status, 'SEEKING_ENTRY');
  assert.ok(r.checks.some((c) => c.id === 'WALL_PRESSURE'));
});

test('P21 Con el muro ya roto, un obstáculo siguiente más lejano NO sustituye el lock', () => {
  press3();
  run({ snap: 'S4', price: 1.0853, wall: null });
  const next: Wall = { price: 1.09, zone_low: 1.0898, zone_high: 1.09, strength: 0.5, distance_from_current_price_pips: 45, source_level_ref: 'R9' };
  const r = run({ snap: 'S5', price: 1.0854, wall: next });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.wall.zone_high, 1.0852);
});

test('P22 reset limpia la memoria', () => {
  run({ snap: 'S1', price: 1.08485 });
  resetRupturaMemory();
  const r = run({ snap: 'S2', price: 1.0853, wall: null });
  assert.equal(r.not_applicable_reason, 'NO_WALL_AHEAD');
});

test('P23 Metadata ausente no toca la memoria', () => {
  const cfg = { minPressCandles: 2 };
  run({ snap: 'S1', price: 1.08485 }, cfg);
  const bad = evaluateRuptura({ ...build({ snap: 'S2' }), trend_state: undefined }, cfg);
  assert.equal(bad.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  run({ snap: 'S2', price: 1.0849 }, cfg);
  run({ snap: 'S3', price: 1.0853, wall: null }, cfg);
  const r = run({ snap: 'S4', price: 1.0854, wall: null }, cfg);
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.press.press_count, 2);
});

test('P24 EXTENDED_MOVE_RISK como aviso, no bloquea', () => {
  const o: O = { trendExhaustion: true };
  press3(true, o);
  run({ snap: 'S4', price: 1.0853, wall: null, ...o });
  const r = run({ snap: 'S5', price: 1.0854, wall: null, ...o });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.ok(r.warnings.includes('EXTENDED_MOVE_RISK'));
  assert.equal(r.entry?.audit.exhaustion_detected, true);
});

test('P25 Snapshots de Structure y Trigger distintos -> MISSING_CRITICAL_METADATA', () => {
  const inp = build({ snap: 'S1' });
  inp.trigger_state.snapshotId = 'OTRO';
  const r = evaluateRuptura(inp);
  assert.equal(r.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  assert.ok(r.warnings.includes('SNAPSHOT_MISMATCH_TICK'));
});

test('P26 Campo de muro ausente o con forma inválida -> MISSING_CRITICAL_METADATA', () => {
  assert.equal(run({ wall: 'ABSENT' }).not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  assert.equal(run({ wall: 'BAD' }).not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('P27 Microestructura sucia y timing bajo dejan la entrada esperando', () => {
  press3();
  run({ snap: 'S4', price: 1.0853, wall: null });
  const r = run({ snap: 'S5', price: 1.0854, wall: null, fakeout: 0.9, timing: 0.1 });
  assert.equal(r.status, 'SEEKING_ENTRY');
  assert.deepEqual(r.waiting_for, ['TRIGGER_TIMING', 'MICROSTRUCTURE_CLEAN']);
});

test('P28 Sin dirección M5: no bloquea ni espera DIRECTION_ALIGNMENT -> ENTRY_FOUND', () => {
  press3();
  run({ snap: 'S4', price: 1.0853, wall: null });
  const r = run({ snap: 'S5', price: 1.0854, wall: null, direction: null });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.deepEqual(r.waiting_for, []);
});

test('P29 Una entrada no se repite: tras ENTRY_FOUND el mismo muro queda cerrado', () => {
  press3();
  run({ snap: 'S4', price: 1.0853 });
  assert.equal(run({ snap: 'S5', price: 1.0854 }).status, 'ENTRY_FOUND');
  assert.equal(run({ snap: 'S6', price: 1.0855 }).not_applicable_reason, 'EVENT_ALREADY_HANDLED');
});

test('P30 Regresión 2026-12-08: M5 ALCISTA vs M15 BAJISTA bloquea ruptura BUY con TREND_AGAINST', () => {
  const r = run({ snap: 'S1', m5Trend: 'ALCISTA', m15Trend: 'BAJISTA' });
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'TREND_AGAINST');
});

test('P31 Ruptura rápida limpia: 1 cierre espera BREAK_CONFIRMATION; 2 cierres con structural_break=true -> ENTRY_FOUND', () => {
  const bpSell = { resistance_breached: false, support_breached: true, bullish_bos: false, bearish_bos: false, state: 'BREAKOUT_BEARISH' };
  const s1 = run({ snap: 'S1', buy: false, m5Trend: 'LATERAL', m15Trend: 'BAJISTA', price: 1.08325, bp: bpSell });
  assert.equal(s1.status, 'SEEKING_ENTRY');
  const s2 = run({ snap: 'S2', buy: false, m5Trend: 'LATERAL', m15Trend: 'BAJISTA', price: 1.0829, wall: null, bp: bpSell });
  assert.equal(s2.status, 'SEEKING_ENTRY');
  assert.deepEqual(s2.waiting_for, ['BREAK_CONFIRMATION']);
  const s3 = run({ snap: 'S3', buy: false, m5Trend: 'LATERAL', m15Trend: 'BAJISTA', price: 1.08285, wall: null, bp: bpSell });
  assert.equal(s3.status, 'ENTRY_FOUND');
  assert.equal(s3.entry?.direction, 'SELL');
  assert.equal(s3.entry?.press.press_count, 1);
  assert.equal(s3.entry?.press.break_closes, 2);
  assert.ok(s3.warnings.includes('FAST_CLEAN_BREAKOUT'));
});

test('P32 Vela impulsiva limpia (1.0–1.75 ATR con structural_break=true) no cae en CHASE_TOO_LATE', () => {
  press3(); // atr = 0.0004, far = 1.0852
  run({ snap: 'S4', price: 1.0853, wall: null });
  // 1.0858 está a 1.50 ATR (> 1.0 maxChaseAtr, <= 1.75 impulseBreakMaxChaseAtr) con structural_break=true
  const r = run({
    snap: 'S5',
    price: 1.0858,
    wall: null,
    bp: { resistance_breached: true, support_breached: false, bullish_bos: true, bearish_bos: false, state: 'BREAKOUT_BULLISH' },
  });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.ok(r.warnings.includes('IMPULSE_CHASE_EXTENDED'));
});

test('P33 REF_FROM_M15 con Direction en contra o NEUTRAL no bloquea cuando Trigger confirma', () => {
  const baseOpts: O = { buy: false, m5Trend: 'LATERAL', m15Trend: 'BAJISTA' };
  press3(false, baseOpts);
  run({ snap: 'S4', price: 1.0829, wall: null, ...baseOpts });

  // Direction en contra ('BULL') ya no bloquea cuando Trigger confirma
  const opp = run({ snap: 'S5', price: 1.08285, wall: null, direction: 'BULL', ...baseOpts });
  assert.equal(opp.status, 'ENTRY_FOUND');
  assert.equal(opp.entry?.direction, 'SELL');

  // Con direction NEUTRAL + micro_direction BAJISTA confirmado -> ENTRY_FOUND
  resetRupturaMemory();
  press3(false, baseOpts);
  run({ snap: 'S4', price: 1.0829, wall: null, ...baseOpts });
  const r = evaluateRuptura({
    ...build({ snap: 'S5', price: 1.08285, wall: null, direction: 'NEUTRAL', ...baseOpts }),
    trigger_state: {
      snapshotId: 'S5',
      impulse: {
        is_impulse_ready: false,
        impulse_side: 'BEAR',
        exhaustion_detected: false,
        trigger_data: { is_trigger_confirmed: true, micro_direction: 'BAJISTA' },
      },
      entryPrecision: { execution_timing_score: 0.8 },
      microstructure: { fakeout_probability: 0.1, liquidity_trap_risk: 0.1, manipulation_risk: 0.1 },
    },
  });
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.direction, 'SELL');
});
