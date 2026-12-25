import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NeuronaBarreraInmediata } from './N_GEO_02';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

function makeWall(overrides: Partial<NGeo05FirstWall> = {}): NGeo05FirstWall {
  return {
    wall_ref: 'RESISTANCE_M5_1.0858',
    wall_type: 'RESISTANCE',
    primary_timeframe: 'M5',
    zone_low: 1.08575,
    zone_high: 1.08585,
    strength: 0.75,
    strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
    strength_quality: 'CALIBRATED',
    native_strength_class: 'STRONG',
    strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
    current_price: 1.0850,
    distance_to_zone_pips: 7.5,
    required_clearance_pips: 8.5,
    wall_distance_atr: 2.1,
    confluence_tf: ['M15'],
    confluence_refs: ['M15:RESISTANCE_M15_1.0858'],
    touches: 3,
    rejections: 1,
    observed_rejection: true,
    ...overrides,
  };
}

function makeInput(overrides: Record<string, any> = {}) {
  return {
    selected_wall: overrides.selected_wall !== undefined ? overrides.selected_wall : makeWall(overrides.wall),
    c1_payload: {
      atr_pips: 4,
      spread_pips: 0.5,
      volume_avg_20: 100,
      touch_map: [{ price: 1.0858, volume_avg: 220 }],
      ...overrides.c1_payload,
    },
    current_price: overrides.current_price !== undefined ? overrides.current_price : 1.0850,
    event_memory: overrides.event_memory ?? { events: [] },
    sovereignDirection: overrides.sovereignDirection ?? ('BULLISH' as const),
  };
}

test('GEO2-1 Evalúa BQF exclusivamente sobre selected_wall', () => {
  const res = NeuronaBarreraInmediata.evaluate(makeInput());
  assert.notEqual(res.interpretation, 'NOT_AVAILABLE');
  assert.equal(res.metadata?.wall_ref, 'RESISTANCE_M5_1.0858');
  assert.equal(res.metadata?.barrier_timeframe, 'M5');
  assert.ok((res.metadata?.barrier_quality_factor ?? 0) > 0.7);
});

test('GEO2-2 Sin selected_wall -> NOT_AVAILABLE (sin inventar espacio ATR x3)', () => {
  const res = NeuronaBarreraInmediata.evaluate(makeInput({ selected_wall: null }));
  assert.equal(res.interpretation, 'NOT_AVAILABLE');
  assert.equal(res.metadata, null);
  assert.ok(res.implications.includes('NO_SELECTED_WALL'));
});

test('GEO2-3 SWEEP cerca de selected_wall reduce BQF', () => {
  const clean = NeuronaBarreraInmediata.evaluate(makeInput());
  const swept = NeuronaBarreraInmediata.evaluate(
    makeInput({
      event_memory: {
        events: [{ event_type: 'SWEEP_HIGH', price_level: 1.0858, direction: 'BULLISH', bars_ago: 3, status: 'ACTIVE' }],
      },
    }),
  );
  assert.ok((swept.metadata?.barrier_quality_factor ?? 1) < (clean.metadata?.barrier_quality_factor ?? 0));
});

test('GEO2-4 Fail-closed si falta current_price, spread_pips o dirección NEUTRAL', () => {
  const noPrice = NeuronaBarreraInmediata.evaluate(makeInput({ current_price: null }));
  assert.equal(noPrice.interpretation, 'NOT_AVAILABLE');
  assert.equal(noPrice.metadata, null);

  const neutral = NeuronaBarreraInmediata.evaluate(makeInput({ sovereignDirection: 'NEUTRAL' }));
  assert.equal(neutral.interpretation, 'NOT_AVAILABLE');
  assert.equal(neutral.metadata, null);
});
