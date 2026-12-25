import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DirectionalClusterOutput } from './DirectionalCluster';
import {
  calculateOperationalTrendCluster,
  createOperationalTrendMemory,
  evaluateOperationalTrendCluster,
} from './OperationalTrendCluster';
import { OrchestratorPullbackTrend } from '../../../combined/EURUSD/scalping/OrchestratorPullbackTrend';
import { TrendOrchestrator } from '../../../combined/EURUSD/scalping/TrendOrchestrator';
import { WINDOW_CONFIG } from '../../../../context/EURUSD_CAE_C2_C3';

function makeCandles(count = 48) {
  return Array.from({ length: count }, (_, index) => ({
    index,
    type: index % 2 === 0 ? 'BULLISH' : 'BEARISH',
    body_size: 0.0003,
    upper_wick: 0.0001,
    lower_wick: 0.0001,
    total_range: 0.0005,
  }));
}

function makePredictions(
  pivots: Array<{ type: 'FLOOR' | 'CEILING'; price: number; candle_index: number; time?: number }>,
  candleCount = 48,
) {
  return {
    math_basic_geometry_v1: {
      direction: 'LATERAL',
      confidence: 100,
      value: 0,
      metadata: {
        candles: makeCandles(candleCount),
        pivots: pivots.map((p) => ({
          type: p.type,
          price: p.price,
          candle_index: p.candle_index,
          confirmed_at_index: p.candle_index + 2,
          time: p.time ?? 1796370000 + p.candle_index * 300,
        })),
        current_atr: 0.0004,
      },
    },
  };
}

function evalM5(
  pivots: Array<{ type: 'FLOOR' | 'CEILING'; price: number; candle_index: number }>,
  currentPrice: number,
  candleCount = 48,
) {
  return calculateOperationalTrendCluster(makePredictions(pivots, candleCount), {
    snapshotId: 'M5-TEST-1',
    timeframe: 'M5',
    symbol: 'EURUSD',
    barTimestamp: 1796384400,
    candleClosed: true,
    currentPrice,
  });
}

test('T1 WINDOW_CONFIG M5 usa 48 velas manteniendo M15=96 y H1=72', () => {
  assert.equal(WINDOW_CONFIG.math_basic_geometry_v1.M5, 48);
  assert.equal(WINDOW_CONFIG.math_basic_geometry_v1.M15, 96);
  assert.equal(WINDOW_CONFIG.math_basic_geometry_v1.H1, 72);
});

test('T2 1 ciclo alcista protegido (INITIAL→HL→HH) activa ALCISTA INICIO sin warning de ventana con 48 velas', () => {
  const res = evalM5(
    [
      { type: 'FLOOR', price: 1.08, candle_index: 5 },
      { type: 'CEILING', price: 1.081, candle_index: 10 },
      { type: 'FLOOR', price: 1.0804, candle_index: 15 }, // HL protegido
      { type: 'CEILING', price: 1.0816, candle_index: 22 }, // primer HH
    ],
    1.0812,
    48,
  );
  assert.ok(res);
  assert.equal(res.trend_direction, 'ALCISTA');
  assert.equal(res.trend_phase, 'INICIO');
  assert.equal(res.geometry_history.last_protected_floor, 1.0804);
  assert.equal(res.geometry_history.last_protected_ceiling, null);
  assert.ok(!res.data_quality.warnings.includes('PARTIAL_M5_GEOMETRY_WINDOW'));
});

test('T3 Ruptura del HL protegido anula ALCISTA a LATERAL; primer LH+LL posterior activa BAJISTA INICIO', () => {
  const broken = evalM5(
    [
      { type: 'FLOOR', price: 1.08, candle_index: 5 },
      { type: 'CEILING', price: 1.081, candle_index: 10 },
      { type: 'FLOOR', price: 1.0804, candle_index: 15 }, // HL
      { type: 'CEILING', price: 1.0816, candle_index: 22 }, // HH
      { type: 'FLOOR', price: 1.0798, candle_index: 28 }, // primer LL (rompe HL, sin LH aún)
    ],
    1.0802,
    48,
  );
  assert.ok(broken);
  assert.equal(broken.trend_direction, 'LATERAL');

  const bearish = evalM5(
    [
      { type: 'FLOOR', price: 1.08, candle_index: 5 },
      { type: 'CEILING', price: 1.081, candle_index: 10 },
      { type: 'FLOOR', price: 1.0804, candle_index: 15 },
      { type: 'CEILING', price: 1.0816, candle_index: 22 },
      { type: 'FLOOR', price: 1.0798, candle_index: 28 }, // LL #1
      { type: 'CEILING', price: 1.0809, candle_index: 33 }, // LH protegido
      { type: 'FLOOR', price: 1.079, candle_index: 39 }, // LL #2 bajo LH -> primer ciclo bajista protegido
    ],
    1.0795,
    48,
  );
  assert.ok(bearish);
  assert.equal(bearish.trend_direction, 'BAJISTA');
  assert.equal(bearish.trend_phase, 'INICIO');
  assert.equal(bearish.geometry_history.last_protected_ceiling, 1.0809);
  assert.equal(bearish.geometry_history.last_protected_floor, null);
});

test('T4 Primer ciclo bajista directo (CEILING INITIAL → FLOOR → LH → LL) activa BAJISTA', () => {
  const res = evalM5(
    [
      { type: 'CEILING', price: 1.082, candle_index: 4 },
      { type: 'FLOOR', price: 1.0808, candle_index: 10 },
      { type: 'CEILING', price: 1.0815, candle_index: 16 }, // LH protegido
      { type: 'FLOOR', price: 1.0801, candle_index: 24 }, // LL
    ],
    1.0805,
    48,
  );
  assert.ok(res);
  assert.equal(res.trend_direction, 'BAJISTA');
  assert.equal(res.geometry_history.last_protected_ceiling, 1.0815);
});

test('T5 Rango sin LH ni HH intacto se mantiene LATERAL (sin falsos giros por ruido)', () => {
  const res = evalM5(
    [
      { type: 'FLOOR', price: 1.08, candle_index: 6 },
      { type: 'CEILING', price: 1.0812, candle_index: 12 },
      { type: 'FLOOR', price: 1.0805, candle_index: 18 },
      { type: 'CEILING', price: 1.0816, candle_index: 24 }, // HH pero aún sin romper o con currentPrice bajo HL
    ],
    1.0803,
    48,
  );
  assert.ok(res);
  assert.equal(res.trend_direction, 'LATERAL');
});

test('T6 Ruptura de un HL más reciente posterior al HH (caso real 2026-12-08) invalida ALCISTA de inmediato', () => {
  const res = evalM5(
    [
      { type: 'FLOOR', price: 1.08459, candle_index: 19 },   // INITIAL
      { type: 'FLOOR', price: 1.08463, candle_index: 24 },   // HL previo al HH
      { type: 'CEILING', price: 1.08538, candle_index: 26 },
      { type: 'CEILING', price: 1.08584, candle_index: 30 }, // HH
      { type: 'FLOOR', price: 1.08504, candle_index: 33 },   // HL posterior al HH
      { type: 'FLOOR', price: 1.08499, candle_index: 37 },   // LL rompe HL 1.08504 antes de llegar a 1.08463
    ],
    1.08475,
    48,
  );
  assert.ok(res);
  assert.equal(res.trend_direction, 'LATERAL');
  assert.ok(res.data_quality.warnings.includes('BULLISH_PROTECTED_FLOOR_BROKEN'));
});

function makeMarketStructure(
  trend: 'UPTREND' | 'DOWNTREND' | 'RANGE',
  chochEvents: string[] = [],
  bosEvents: string[] = [],
) {
  return {
    direction: 'LATERAL' as const,
    confidence: 80,
    value: 0.5,
    trend,
    metadata: {
      BOS_events: bosEvents,
      CHOCH_events: chochEvents,
      model_type: 'math_basic_market_structure_v2',
    },
  };
}

function makeDirectional(direction: 'BULL' | 'BEAR' | 'NEUTRAL'): DirectionalClusterOutput {
  return {
    cluster_id: 'direction_cluster_m5',
    timeframe: 'M5',
    snapshot_id: 'M5-TEST-1',
    symbol: 'EURUSD',
    bar_timestamp: 1796729700,
    candle_closed: true,
    current_price: 1.08475,
    candles_analyzed: 40,
    direction,
    directional_score: direction === 'BEAR' ? -0.4 : direction === 'BULL' ? 0.4 : 0.02,
    is_direction_clear: direction !== 'NEUTRAL',
    directional_movement: {
      plus_di: direction === 'BULL' ? 28 : 12,
      minus_di: direction === 'BEAR' ? 28 : 12,
    },
    directional_strength: {
      adx: direction === 'NEUTRAL' ? 12 : 26,
      classification: direction === 'NEUTRAL' ? 'WEAK' : 'STRONG',
    },
    directional_persistence: {
      efficiency_ratio: direction === 'NEUTRAL' ? 0.15 : 0.55,
      classification: direction === 'NEUTRAL' ? 'LOW' : 'NORMAL',
    },
    directional_exhaustion: {
      state: 'NORMAL',
    },
    source: {
      motor_id: 'math_basic_directional_movement_v1',
      motor_version: '1.0.0',
      window: 40,
    },
    data_quality: {
      warnings: [],
    },
  };
}

function makeImpulse(side: 'BULL' | 'BEAR' | 'NEUTRAL', micro: 'ALCISTA' | 'BAJISTA' | 'LATERAL', exhaustion = false) {
  return {
    impulse_side: side,
    entry_force_score: side === 'NEUTRAL' ? 0 : 0.6,
    execution_speed: 0.5,
    efficiency_ratio: 0.6,
    continuation_capacity: 0.6,
    exhaustion_risk: exhaustion ? 0.7 : 0.1,
    exhaustion_detected: exhaustion,
    force_state: 'SUSTAINED_IMPULSE' as const,
    is_impulse_ready: false,
    remaining_potential_pips: 5,
    projected_run_pips: 12,
    trigger_data: {
      micro_direction: micro,
      micro_force_score: 0.7,
      is_trigger_confirmed: micro !== 'LATERAL',
      micro_impulse_pips: 3,
      body_ratio: 0.7,
      alignment_ratio: 0.8,
    },
    impulse_data: {
      impulse_leg_pips: 7,
      impulse_bars: 3,
      velocity_pips_per_bar: 2.3,
      inertia_strength_score: 0.6,
      is_bullish_leg: side === 'BULL' ? true : side === 'BEAR' ? false : null,
      is_quality_impulse: true,
      is_degraded: false,
      garch_phase: 'EXPANSION' as const,
      garch_volatility_z: 1.0,
      quality_checks: { directional_pct: 0.75, avg_overlap_pct: 0.2, max_pullback_pct: 0.2, relative_speed: 1.1 },
    },
  };
}

test('T7 Transición temprana bajista (caso 2026-12-08 07:35-07:40): HH+LL+CHOCH+flujo activa BAJISTA INICIO en vela 3-4', () => {
  const preds = {
    ...makePredictions([
      { type: 'FLOOR', price: 1.08463, candle_index: 26 },
      { type: 'CEILING', price: 1.08538, candle_index: 23 },
      { type: 'CEILING', price: 1.08584, candle_index: 32 }, // HH de giro
      { type: 'FLOOR', price: 1.08504, candle_index: 35 },   // HL
      { type: 'FLOOR', price: 1.08499, candle_index: 39 },   // LL rompe HL sin LH previo
    ]),
    math_basic_market_structure_v2: makeMarketStructure('UPTREND', ['CHOCH_BEARISH']),
  };

  const res = calculateOperationalTrendCluster(preds, {
    snapshotId: 'M5-1796729700',
    timeframe: 'M5',
    symbol: 'EURUSD',
    barTimestamp: 1796729700,
    candleClosed: true,
    currentPrice: 1.08475,
    externalSignals: {
      directional: makeDirectional('BEAR'),
      impulseForce: makeImpulse('BEAR', 'BAJISTA'),
    },
  });

  assert.ok(res);
  assert.equal(res.trend_direction, 'BAJISTA');
  assert.equal(res.trend_phase, 'INICIO');
  assert.equal(res.geometry_history.last_protected_ceiling, 1.08584);
  assert.equal(res.geometry_history.last_protected_floor, null);
  assert.ok(res.data_quality.warnings.includes('EARLY_TRANSITION_TREND_BAJISTA'));
});

test('T8 Compatibilidad downstream: T7 pasa OrchestratorPullbackTrend y TrendOrchestrator C5 sin fallar', () => {
  const preds = {
    ...makePredictions([
      { type: 'FLOOR', price: 1.08463, candle_index: 26 },
      { type: 'CEILING', price: 1.08538, candle_index: 23 },
      { type: 'CEILING', price: 1.08584, candle_index: 32 },
      { type: 'FLOOR', price: 1.08504, candle_index: 35 },
      { type: 'FLOOR', price: 1.08499, candle_index: 39 },
    ]),
    math_basic_market_structure_v2: makeMarketStructure('UPTREND', ['CHOCH_BEARISH']),
  };

  const opTrend = calculateOperationalTrendCluster(preds, {
    snapshotId: 'M5-1796729700',
    timeframe: 'M5',
    symbol: 'EURUSD',
    barTimestamp: 1796729700,
    candleClosed: true,
    currentPrice: 1.08475,
    externalSignals: { directional: makeDirectional('BEAR'), impulseForce: makeImpulse('BEAR', 'BAJISTA') },
  });
  assert.ok(opTrend);

  const pbTrend = OrchestratorPullbackTrend.orchestrate({
    snapshotId: 'M5-1796729700',
    operationalTrend: opTrend,
  });
  assert.ok(pbTrend);
  assert.equal(pbTrend.reference_direction, 'BAJISTA');
  assert.equal(pbTrend.protected_level?.price, 1.08584);

  const c5 = TrendOrchestrator.orchestrate({
    macro_trend: {
      macro_trend_direction: 'LATERAL',
      macro_lateral_subtype: 'INDETERMINADO',
      macro_trend_strength_class: 'BAJA',
      macro_exhaustion_level: 'NINGUNO',
      macro_exhaustion_via: 'NINGUNO',
    },
    tactical_trend: {
      ...opTrend,
      cluster_id: 'trend_cluster_m15',
      timeframe: 'M15',
    },
    operational_trend: opTrend,
  });
  assert.ok(c5);
  assert.equal(c5.operational_m5.trend_direction, 'BAJISTA');
  assert.equal(c5.alignment.operational_vs_tactical, 'M5_ALINEADO_M15');
});

test('T9 Transición temprana alcista con Directional NEUTRAL pero ImpulseForce+micro+CHOCH_BULLISH', () => {
  const preds = {
    ...makePredictions([
      { type: 'FLOOR', price: 1.0856, candle_index: 14 },
      { type: 'CEILING', price: 1.0865, candle_index: 20 },
      { type: 'FLOOR', price: 1.085, candle_index: 28 },   // LL de giro
      { type: 'CEILING', price: 1.0858, candle_index: 33 }, // LH
      { type: 'CEILING', price: 1.0861, candle_index: 39 }, // HH rompe LH sin HL previo
    ]),
    math_basic_market_structure_v2: makeMarketStructure('DOWNTREND', ['CHOCH_BULLISH']),
  };

  const res = calculateOperationalTrendCluster(preds, {
    snapshotId: 'M5-TEST-BULL-EARLY',
    timeframe: 'M5',
    symbol: 'EURUSD',
    barTimestamp: 1796750000,
    candleClosed: true,
    currentPrice: 1.0863,
    externalSignals: {
      directional: makeDirectional('NEUTRAL'),
      impulseForce: makeImpulse('BULL', 'ALCISTA'),
    },
  });

  assert.ok(res);
  assert.equal(res.trend_direction, 'ALCISTA');
  assert.equal(res.trend_phase, 'INICIO');
  assert.equal(res.geometry_history.last_protected_floor, 1.085);
  assert.ok(res.data_quality.warnings.includes('EARLY_TRANSITION_TREND_ALCISTA'));
});

test('T10 Histéresis anti-latigazo (caso 15:21->15:25->15:30->15:35): nivel roto en t1 NO resucita BAJISTA en t2', () => {
  let mem = createOperationalTrendMemory();
  const basePivots = [
    { type: 'CEILING' as const, price: 1.08756, candle_index: 12, time: 1796750000 },
    { type: 'FLOOR' as const, price: 1.08692, candle_index: 14, time: 1796750600 },
    { type: 'FLOOR' as const, price: 1.08657, candle_index: 22, time: 1796753000 },
    { type: 'CEILING' as const, price: 1.08701, candle_index: 32, time: 1796756000 },
    { type: 'FLOOR' as const, price: 1.08599, candle_index: 38, time: 1796757800 },
    { type: 'CEILING' as const, price: 1.08657, candle_index: 43, time: 1796759300 }, // LH protegido
  ];

  // t1 (15:21): BAJISTA válido con 1.08657
  const r1 = evaluateOperationalTrendCluster(
    makePredictions(basePivots),
    { snapshotId: 'M5-1', timeframe: 'M5', symbol: 'EURUSD', barTimestamp: 1000, candleClosed: true, currentPrice: 1.0864 },
    mem,
  );
  mem = r1.nextMemory;
  assert.equal(r1.output?.trend_direction, 'BAJISTA');

  // t2 (15:25): precio cierra arriba de 1.08657 (1.08662) -> rompe nivel y queda LATERAL
  const r2 = evaluateOperationalTrendCluster(
    makePredictions(basePivots.map(p => ({ ...p, candle_index: p.candle_index - 1 }))),
    { snapshotId: 'M5-2', timeframe: 'M5', symbol: 'EURUSD', barTimestamp: 1300, candleClosed: true, currentPrice: 1.08662 },
    mem,
  );
  mem = r2.nextMemory;
  assert.equal(r2.output?.trend_direction, 'LATERAL');

  // t3 (15:30): precio retrocede leve por debajo de 1.08657 (1.08651) antes del HH -> NO debe resucitar BAJISTA
  const r3 = evaluateOperationalTrendCluster(
    makePredictions(basePivots.map(p => ({ ...p, candle_index: p.candle_index - 2 }))),
    { snapshotId: 'M5-3', timeframe: 'M5', symbol: 'EURUSD', barTimestamp: 1600, candleClosed: true, currentPrice: 1.08651 },
    mem,
  );
  assert.equal(r3.output?.trend_direction, 'LATERAL');
});

test('T11 Histéresis retiene EARLY_TRANSITION durante pausa/pullback si el nivel sigue intacto y no hay CHOCH contrario', () => {
  let mem = createOperationalTrendMemory();
  const pivots = [
    { type: 'FLOOR' as const, price: 1.08463, candle_index: 26, time: 1796726000 },
    { type: 'CEILING' as const, price: 1.08538, candle_index: 23, time: 1796725100 },
    { type: 'CEILING' as const, price: 1.08584, candle_index: 32, time: 1796727800 },
    { type: 'FLOOR' as const, price: 1.08504, candle_index: 35, time: 1796728700 },
    { type: 'FLOOR' as const, price: 1.08499, candle_index: 39, time: 1796729900 },
  ];

  // Bar 1: activa BAJISTA por EARLY_TRANSITION
  const r1 = evaluateOperationalTrendCluster(
    { ...makePredictions(pivots), math_basic_market_structure_v2: makeMarketStructure('UPTREND', ['CHOCH_BEARISH']) },
    {
      snapshotId: 'M5-1', timeframe: 'M5', symbol: 'EURUSD', barTimestamp: 2000, candleClosed: true, currentPrice: 1.08475,
      externalSignals: { directional: makeDirectional('BEAR'), impulseForce: makeImpulse('BEAR', 'BAJISTA') },
    },
    mem,
  );
  mem = r1.nextMemory;
  assert.equal(r1.output?.trend_direction, 'BAJISTA');

  // Bar 2: pausa micro (micro ALCISTA, directional NEUTRAL, sin CHOCH_BULLISH) con 1.08584 aún intacto -> retiene BAJISTA
  const r2 = evaluateOperationalTrendCluster(
    { ...makePredictions(pivots.map(p => ({ ...p, candle_index: p.candle_index - 1 }))), math_basic_market_structure_v2: makeMarketStructure('RANGE', []) },
    {
      snapshotId: 'M5-2', timeframe: 'M5', symbol: 'EURUSD', barTimestamp: 2300, candleClosed: true, currentPrice: 1.0849,
      externalSignals: { directional: makeDirectional('NEUTRAL'), impulseForce: makeImpulse('NEUTRAL', 'ALCISTA') },
    },
    mem,
  );
  assert.equal(r2.output?.trend_direction, 'BAJISTA');
  assert.ok(r2.output?.data_quality.warnings.includes('EARLY_TRANSITION_RETAINED_BAJISTA'));
});

test('T12 Rango con market_structure RANGE y sin CHOCH/BOS se mantiene LATERAL aunque haya flujo momentáneo', () => {
  const preds = {
    ...makePredictions([
      { type: 'FLOOR', price: 1.08463, candle_index: 26 },
      { type: 'CEILING', price: 1.08538, candle_index: 23 },
      { type: 'CEILING', price: 1.08584, candle_index: 32 },
      { type: 'FLOOR', price: 1.08504, candle_index: 35 },
      { type: 'FLOOR', price: 1.08499, candle_index: 39 },
    ]),
    math_basic_market_structure_v2: makeMarketStructure('RANGE', []),
  };

  const res = calculateOperationalTrendCluster(preds, {
    snapshotId: 'M5-RANGE',
    timeframe: 'M5',
    symbol: 'EURUSD',
    barTimestamp: 1796729700,
    candleClosed: true,
    currentPrice: 1.08475,
    externalSignals: { directional: makeDirectional('BEAR'), impulseForce: makeImpulse('BEAR', 'BAJISTA') },
  });
  assert.ok(res);
  assert.equal(res.trend_direction, 'LATERAL');
});

test('T13 HL posterior al último HH aún sin nuevo techo conserva como reportado el HL anterior para no romper OperationalReversalCluster', () => {
  const res = evalM5(
    [
      { type: 'FLOOR', price: 1.08459, candle_index: 27 },
      { type: 'CEILING', price: 1.08538, candle_index: 31 },
      { type: 'FLOOR', price: 1.08463, candle_index: 34 },   // HL previo al HH
      { type: 'CEILING', price: 1.08584, candle_index: 40 }, // último HH
      { type: 'FLOOR', price: 1.08504, candle_index: 43 },   // nuevo HL posterior al HH aún sin techo posterior
    ],
    1.08549,
    48,
  );
  assert.ok(res);
  assert.equal(res.trend_direction, 'ALCISTA');
  assert.equal(res.geometry_history.last_protected_floor, 1.08463);
});
