import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Capa6Pipeline } from './Capa6Pipeline';
import type { Capa5Output } from './types/Capa6Contracts';

function makeRealC5(overrides: Record<string, any> = {}): Capa5Output {
  const buy = overrides.buy !== false;
  const noWall = overrides.noWall === true;
  const price = 1.0850;
  const nearWallDistPips = overrides.nearWallDistPips ?? 14.5;
  const secondWallDistPips = overrides.secondWallDistPips ?? 22.0;

  const res1ZoneLow = price + nearWallDistPips * 0.0001;
  const res1ZoneHigh = res1ZoneLow + 0.0001;
  const res2ZoneLow = price + secondWallDistPips * 0.0001;
  const res2ZoneHigh = res2ZoneLow + 0.0001;

  const sup1ZoneHigh = price - nearWallDistPips * 0.0001;
  const sup1ZoneLow = sup1ZoneHigh - 0.0001;
  const sup2ZoneHigh = price - secondWallDistPips * 0.0001;
  const sup2ZoneLow = sup2ZoneHigh - 0.0001;

  const opResLevels = noWall
    ? []
    : (buy
      ? [
          {
            level_ref: overrides.wall1Ref ?? 'RES_M5_1',
            price: (res1ZoneLow + res1ZoneHigh) / 2,
            zone_low: res1ZoneLow,
            zone_high: res1ZoneHigh,
            type: 'RESISTANCE',
            timeframe: 'M5',
            touches: overrides.wallTouches ?? 3,
            rejections: 1,
            observed_rejection: true,
            strength: overrides.wallStrength ?? 0.5,
            strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
            strength_class: overrides.wallStrengthClass ?? 'MODERATE',
            strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
            status: 'ACTIVE',
            active_barrier: true,
          },
        ]
      : []);

  const opSupLevels = noWall
    ? []
    : (!buy
      ? [
          {
            level_ref: overrides.wall1Ref ?? 'SUP_M5_1',
            price: (sup1ZoneLow + sup1ZoneHigh) / 2,
            zone_low: sup1ZoneLow,
            zone_high: sup1ZoneHigh,
            type: 'SUPPORT',
            timeframe: 'M5',
            touches: overrides.wallTouches ?? 3,
            rejections: 1,
            observed_rejection: true,
            strength: overrides.wallStrength ?? 0.5,
            strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
            strength_class: overrides.wallStrengthClass ?? 'MODERATE',
            strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
            status: 'ACTIVE',
            active_barrier: true,
          },
        ]
      : []);

  const tacResLevels = (!noWall && buy && overrides.withSecondWall !== false)
    ? [
        {
          level_ref: 'RES_M15_2',
          price: (res2ZoneLow + res2ZoneHigh) / 2,
          zone_low: res2ZoneLow,
          zone_high: res2ZoneHigh,
          type: 'RESISTANCE',
          timeframe: 'M15',
          touches: 3,
          rejections: 1,
          observed_rejection: true,
          strength: 0.65,
          strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
          strength_class: 'MODERATE',
          strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
          status: 'ACTIVE',
          active_barrier: true,
        },
      ]
    : [];

  const tacSupLevels = (!noWall && !buy && overrides.withSecondWall !== false)
    ? [
        {
          level_ref: 'SUP_M15_2',
          price: (sup2ZoneLow + sup2ZoneHigh) / 2,
          zone_low: sup2ZoneLow,
          zone_high: sup2ZoneHigh,
          type: 'SUPPORT',
          timeframe: 'M15',
          touches: 3,
          rejections: 1,
          observed_rejection: true,
          strength: 0.65,
          strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
          strength_class: 'MODERATE',
          strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
          status: 'ACTIVE',
          active_barrier: true,
        },
      ]
    : [];

  const m5NearestRes = (!noWall && buy)
    ? {
        obstacle_ref: `OBSTACLE_${opResLevels[0].level_ref}`,
        obstacle_class: 'STRUCTURAL_LEVEL',
        source_type: 'RESISTANCE',
        price: opResLevels[0].price,
        zone_low: opResLevels[0].zone_low,
        zone_high: opResLevels[0].zone_high,
        strength: opResLevels[0].strength,
        strength_basis: opResLevels[0].strength_basis,
        distance_from_current_price_pips: nearWallDistPips,
        source_level_ref: opResLevels[0].level_ref,
        source: 'SUPPORT_RESISTANCE_ENGINE',
      }
    : null;

  const m5NearestSup = (!noWall && !buy)
    ? {
        obstacle_ref: `OBSTACLE_${opSupLevels[0].level_ref}`,
        obstacle_class: 'STRUCTURAL_LEVEL',
        source_type: 'SUPPORT',
        price: opSupLevels[0].price,
        zone_low: opSupLevels[0].zone_low,
        zone_high: opSupLevels[0].zone_high,
        strength: opSupLevels[0].strength,
        strength_basis: opSupLevels[0].strength_basis,
        distance_from_current_price_pips: nearWallDistPips,
        source_level_ref: opSupLevels[0].level_ref,
        source: 'SUPPORT_RESISTANCE_ENGINE',
      }
    : null;

  const invalidationFloor = overrides.slDistancePips
    ? price - overrides.slDistancePips * 0.0001
    : 1.0846;
  const invalidationCeiling = overrides.slDistancePips
    ? price + overrides.slDistancePips * 0.0001
    : 1.0854;

  const m5Struct = {
    timeframe: 'M5',
    symbol: 'EURUSD',
    candle_closed: true,
    bar_timestamp: 1797400000,
    current_price: price,
    data_quality: { support_resistance_timestamp: 'MATCHED' },
    operational_nearest_structural_resistance: m5NearestRes,
    operational_nearest_structural_support: m5NearestSup,
    operational_resistance_levels: opResLevels,
    operational_support_levels: opSupLevels,
    operational_protected_lows: [{ price: invalidationFloor }],
    operational_protected_highs: [{ price: invalidationCeiling }],
    operational_upside_structural_space_pips: noWall ? null : nearWallDistPips,
    operational_downside_structural_space_pips: noWall ? null : nearWallDistPips,
    operational_upside_space_status: noWall ? 'NO_OBSTACLE_DETECTED' : 'MEASURED',
    operational_downside_space_status: noWall ? 'NO_OBSTACLE_DETECTED' : 'MEASURED',
    distance_to_support_pips: buy ? 4 : nearWallDistPips,
    distance_to_resistance_pips: !buy ? 4 : nearWallDistPips,
    choch_events: [],
    bos_events: [],
    breakout_pressure: { resistance_breached: false, support_breached: false, bullish_bos: false, bearish_bos: false },
  };

  const m15Struct = {
    timeframe: 'M15',
    symbol: 'EURUSD',
    candle_closed: true,
    current_price: price,
    data_quality: { support_resistance_timestamp: 'MATCHED' },
    tactical_breakout_probability: 0.65,
    tactical_resistance_levels: tacResLevels,
    tactical_support_levels: tacSupLevels,
    tactical_upside_structural_space_pips: noWall ? null : secondWallDistPips,
    tactical_downside_structural_space_pips: noWall ? null : secondWallDistPips,
    tactical_upside_space_status: noWall ? 'NO_OBSTACLE_DETECTED' : 'MEASURED',
    tactical_downside_space_status: noWall ? 'NO_OBSTACLE_DETECTED' : 'MEASURED',
  };

  const h1Struct = {
    timeframe: 'H1',
    candle_closed_verified_by_caller: true,
    macro_structure_data_status: 'VALID',
    macro_structure_timestamp: 1797400000,
    macro_support_strength: 0.4,
    macro_resistance_strength: 0.4,
    macro_resistance_levels: [],
    macro_support_levels: [],
    macro_upside_structural_space_pips: 30,
    macro_downside_structural_space_pips: 30,
    macro_upside_space_status: 'MEASURED',
    macro_downside_space_status: 'MEASURED',
  };

  const impulseOverrides = overrides.impulse ?? {};
  const triggerObj = {
    snapshotId: 'SNAP-1',
    impulse: {
      is_impulse_ready: overrides.impulseReady ?? false,
      impulse_side: buy ? 'BULL' : 'BEAR',
      entry_force_score: overrides.entryForce ?? 0.60,
      efficiency_ratio: 0.65,
      continuation_capacity: 0.70,
      force_state: 'FRESH_EXPANSION',
      exhaustion_detected: false,
      remaining_potential_pips: overrides.remainingPotential ?? 20,
      trigger_data: {
        is_trigger_confirmed: true,
        micro_direction: buy ? 'ALCISTA' : 'BAJISTA',
        micro_force_score: 0.72,
        micro_impulse_pips: 2.5,
      },
      ...impulseOverrides,
    },
    entryPrecision: { execution_timing_score: 0.75, reversal_quality: 0.5 },
    microstructure: { fakeout_probability: 0.1, liquidity_trap_risk: 0.1, manipulation_risk: 0.1 },
  };

  const c1Obj = {
    atr_absolute: 0.00035,
    atr_pips: 3.5,
    atr_ratio: 1.0,
    volatility_z: 0.2,
    market_regime: 'TRENDING',
    spread_pips: 0.5,
    volume_avg_20: 100,
    is_volume_confirmation: overrides.volumeConfirmation ?? true,
    is_volume_divergence: false,
    churn_detected: false,
    enrichedCandles: [{ time: 1797400000, open: 1.0848, high: 1.0852, low: 1.0847, close: buy ? 1.0851 : 1.0847, volume: 120, atr: 0.00035, volatility_z: 0.2 }],
    touch_map: [],
    equal_highs: [],
    equal_lows: [],
    ...(overrides.c1_payload ?? {}),
  };

  return {
    snapshotId: 'SNAP-1',
    structure: { snapshotId: 'SNAP-1', macro: h1Struct, tactical: m15Struct, operational: m5Struct },
    trend: {
      snapshotId: 'SNAP-1',
      macro_h1: { macro_trend_direction: 'LATERAL', macro_lateral_subtype: 'INDETERMINADO', macro_exhaustion_level: 'NINGUNO' },
      tactical_m15: { trend_direction: buy ? 'ALCISTA' : 'BAJISTA', trend_phase: 'CONTINUACION', force_classification: 'FUERTE', exhaustion_detected: false },
      operational_m5: {
        snapshot_id: 'SNAP-1',
        current_price: price,
        current_atr: 0.00035,
        trend_direction: buy ? 'ALCISTA' : 'BAJISTA',
        trend_phase: 'CONTINUACION',
        force_classification: 'FUERTE',
        exhaustion_detected: false,
        geometry_history: { last_protected_floor: buy ? invalidationFloor : null, last_protected_ceiling: !buy ? invalidationCeiling : null },
        data_quality: { warnings: [] },
      },
    },
    pullback_trend: {
      snapshot_id: 'SNAP-1',
      snapshotId: 'SNAP-1',
      operational_trend: buy ? 'ALCISTA' : 'BAJISTA',
      trend_direction: buy ? 'ALCISTA' : 'BAJISTA',
      pullback_state: 'MEASURED',
      current_pullback: { retracement_ratio: 0.45, price_beyond_extreme: true },
      protected_level: { intact: true, price: buy ? invalidationFloor : invalidationCeiling, distance_pips: overrides.slDistancePips ?? 4.0 },
      confirmed_pullback: null,
      current_price: price,
      current_atr: 0.00035,
      atr: 0.00035,
    },
    pullback: { snapshotId: 'SNAP-1', tactical: { pullbackEvent: { direction: 'NONE', phase: 'NONE' } }, operational: { pullbackEvent: { direction: 'NONE', phase: 'NONE' } } },
    reversion: { snapshotId: 'SNAP-1', tactical: { eventActive: false, reversalEvent: { direction: 'NONE', phase: 'NONE' } }, operational: { eventActive: false, reversalEvent: { direction: 'NONE', phase: 'NONE' } } },
    direction: { snapshotId: 'SNAP-1', operational: { direction: buy ? 'BULL' : 'BEAR' } },
    trigger: triggerObj,
    risk: { environment_state: 'clean', risk_state: 'NORMAL' },
    volatility: { operational: { regime: 'NORMAL' } },
    c1_payload: c1Obj,
    current_price: price,
    event_memory: { events: [] },
    ngeo05_context: {
      snapshotId: 'SNAP-1',
      symbol: 'EURUSD',
      pipSize: 0.0001,
      structure: { m5: m5Struct, m15: m15Struct, h1: h1Struct },
      cae_m5: c1Obj,
    },
  } as any;
}

test('K2-E2E-1 BUY con N-GEO-05 NO_ROMPE -> las 4 GEO reciben mismo first_wall y K2 calcula rangos', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: true, impulseReady: false }), model: null, traceId: 'E2E-BUY-1' });
  assert.equal(out.trail.finalStatus, 'EMITTED', out.trail.rejectDetail);
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'FIRST_WALL');
  const g1 = out.trail.neuronas?.find(n => n.id === 'N-GEO-01')?.metadata;
  const g2 = out.trail.neuronas?.find(n => n.id === 'N-GEO-02')?.metadata;
  const g3 = out.trail.neuronas?.find(n => n.id === 'N-GEO-03')?.metadata;
  assert.equal(g1?.wall_ref, 'RES_M5_1');
  assert.equal(g2?.wall_ref, 'RES_M5_1');
  assert.equal(g3?.wall_ref, 'RES_M5_1');
  assert.ok((out.decision?.technical_limits.recommended_rr ?? 0) >= 1.5);
  assert.ok((out.decision?.technical_limits.tp_range_pips.min ?? 0) >= 3.0);
  assert.ok((out.decision?.technical_limits.tp_range_pips.max ?? 0) <= 15.8);
});

test('K2-E2E-2 SELL con N-GEO-05 NO_ROMPE -> las 4 GEO reciben mismo soporte y K2 aprueba', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: false, impulseReady: false }), model: null, traceId: 'E2E-SELL-1' });
  assert.equal(out.trail.finalStatus, 'EMITTED', out.trail.rejectDetail);
  assert.equal(out.decision?.action, 'SELL');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'FIRST_WALL');
  assert.equal(out.trail.neuronas?.find(n => n.id === 'N-GEO-01')?.metadata?.wall_ref, 'SUP_M5_1');
});

test('K2-E2E-3 N-GEO-05 ROMPE -> las 4 GEO reciben next_wall (RES_M15_2)', () => {
  const out = Capa6Pipeline.run({
    c5: makeRealC5({ buy: true, impulseReady: true, wallStrengthClass: 'WEAK', wallStrength: 0.3, entryForce: 0.70, remainingPotential: 25 }),
    model: null,
    traceId: 'E2E-ROMPE-1',
  });
  assert.equal(out.trail.finalStatus, 'EMITTED', out.trail.rejectDetail);
  assert.equal(out.trail.ngeo05Audit?.verdict, 'ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'SECOND_WALL');
  assert.equal(out.trail.neuronas?.find(n => n.id === 'N-GEO-01')?.metadata?.wall_ref, 'RES_M15_2');
  assert.equal(out.trail.neuronas?.find(n => n.id === 'N-GEO-02')?.metadata?.wall_ref, 'RES_M15_2');
  assert.equal(out.trail.neuronas?.find(n => n.id === 'N-GEO-03')?.metadata?.wall_ref, 'RES_M15_2');
});

test('K2-E2E-4 Sin muro delante (NO_FIRST_WALL_AHEAD) -> NO opera por seguridad (NO_EXECUTABLE_WALL_AHEAD)', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: true, noWall: true }), model: null, traceId: 'E2E-NOWALL' });
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.equal(out.trail.rejectCode, 'NO_EXECUTABLE_WALL_AHEAD');
});

test('K2-E2E-5 Muro a 5.0 pips brutos (< 5.5 pips útiles) -> rechazado sin inventar espacio detrás', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: true, nearWallDistPips: 5.0 }), model: null, traceId: 'E2E-TOO-CLOSE' });
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.ok(out.trail.rejectDetail?.includes('INSUFFICIENT_USEFUL_SPACE_BELOW_5.5_PIPS'), out.trail.rejectDetail);
});

test('K2-E2E-6 Muro permite >= 5.5 pips útiles (ej. 7.0 brutos) -> habilita TP desde 3.0 netos con RR >= 1.5', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: true, nearWallDistPips: 7.0, slDistancePips: 2.5 }), model: null, traceId: 'E2E-SHORT-OK' });
  assert.equal(out.trail.finalStatus, 'EMITTED', out.trail.rejectDetail);
  assert.ok((out.decision?.technical_limits.tp_range_pips.min ?? 0) >= 3.0);
  assert.ok((out.decision?.technical_limits.recommended_rr ?? 0) >= 1.5);
});

test('K2-E2E-7 Invalidación estructural a 15 pips -> NO infla ni rechaza, calcula SL proporcional dentro de <= 9 pips y RR >= 1.5', () => {
  const out = Capa6Pipeline.run({ c5: makeRealC5({ buy: true, nearWallDistPips: 12.0, slDistancePips: 15.0 }), model: null, traceId: 'E2E-WIDE-SL' });
  assert.equal(out.trail.finalStatus, 'EMITTED', out.trail.rejectDetail);
  assert.ok((out.decision?.technical_limits.sl_range_pips.max ?? 99) <= 9.0);
  assert.ok((out.decision?.technical_limits.recommended_rr ?? 0) >= 1.5);
});
