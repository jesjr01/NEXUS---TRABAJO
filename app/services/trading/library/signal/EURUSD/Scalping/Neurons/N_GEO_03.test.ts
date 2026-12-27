import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NeuronaTPCandidatos } from './N_GEO_03';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

function makeWall(overrides: Partial<NGeo05FirstWall> = {}): NGeo05FirstWall {
  return {
    wall_ref: 'RESISTANCE_M5_1.0862',
    wall_type: 'RESISTANCE',
    primary_timeframe: 'M5',
    zone_low: 1.08615,
    zone_high: 1.08625,
    strength: 0.7,
    strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
    strength_quality: 'CALIBRATED',
    native_strength_class: 'STRONG',
    strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
    current_price: 1.0850,
    distance_to_zone_pips: 11.5,
    required_clearance_pips: 12.5,
    wall_distance_atr: 2.8,
    confluence_tf: [],
    confluence_refs: [],
    ...overrides,
  };
}

function makeInput(overrides: Record<string, any> = {}) {
  return {
    selected_wall: overrides.selected_wall !== undefined ? overrides.selected_wall : makeWall(overrides.wall),
    available_space_pips: overrides.available_space_pips,
    c1_payload: {
      atr_pips: 4.5,
      atr_ratio: 1.0,
      spread_pips: 0.5,
      equal_highs: [],
      equal_lows: [],
      ...overrides.c1_payload,
    },
    current_price: overrides.current_price ?? 1.0850,
    sl_pips: overrides.sl_pips !== undefined ? overrides.sl_pips : 3.0,
    sovereignDirection: overrides.sovereignDirection ?? ('BULLISH' as const),
  };
}

test('GEO3-1 Genera TP1/TP2/TP3 desde 3 pips netos dentro de selected_wall sin consultar Trigger', () => {
  const res = NeuronaTPCandidatos.evaluate(makeInput());
  assert.ok(['FAVORABLE', 'CONDITIONAL'].includes(res.interpretation));
  assert.equal(res.metadata?.tp_source, 'GENERATED_WITHIN_SELECTED_WALL');
  assert.equal(res.metadata?.wall_ref, 'RESISTANCE_M5_1.0862');
  // Minimo 3.0 netos + 0.8 costes = 3.8 gross; tope <= 11.5 (borde del muro)
  assert.ok(typeof res.metadata?.tp1_pips === 'number' && res.metadata.tp1_pips >= 3.8);
  assert.ok(typeof res.metadata?.tp2_pips === 'number' && res.metadata.tp2_pips > res.metadata.tp1_pips);
  assert.ok(typeof res.metadata?.tp3_pips === 'number' && res.metadata.tp3_pips <= 11.5);
  assert.ok(!res.implications.includes('HARD_WALL_NO_BREAKOUT_EVIDENCE'));
});

test('GEO3-2 Espejo SELL con muro SUPPORT nunca supera la distancia al muro', () => {
  const res = NeuronaTPCandidatos.evaluate(
    makeInput({
      sovereignDirection: 'BEARISH',
      current_price: 1.0850,
      wall: {
        wall_ref: 'SUPPORT_M15_1.0840',
        wall_type: 'SUPPORT',
        primary_timeframe: 'M15',
        zone_low: 1.0839,
        zone_high: 1.0841,
      },
    }),
  );
  // Borde cercano en SELL: 1.0850 - 1.0841 = 9.0 pips
  assert.ok((res.metadata?.tp1_pips ?? 0) >= 3.8);
  assert.ok((res.metadata?.tp3_pips ?? res.metadata?.tp2_pips ?? res.metadata?.tp1_pips ?? 0) <= 9.0);
});

test('GEO3-3 Detecta imán de liquidez EQH/EQL activo desde c1_payload', () => {
  const res = NeuronaTPCandidatos.evaluate(
    makeInput({
      c1_payload: {
        equal_highs: [{ price: 1.08535, touches: 3, status: 'ACTIVE' }],
      },
    }),
  );
  assert.equal(res.metadata?.tp1_is_magnet, true);
  assert.ok(res.implications.includes('LIQUIDITY_MAGNET_NEAR_TP1'));
});

test('GEO3-4 Sin selected_wall delante -> NOT_AVAILABLE (NO_SELECTED_WALL)', () => {
  const res = NeuronaTPCandidatos.evaluate(makeInput({ selected_wall: null }));
  assert.equal(res.interpretation, 'NOT_AVAILABLE');
  assert.equal(res.metadata, null);
  assert.ok(res.implications.includes('NO_SELECTED_WALL'));
});

test('GEO3-5 Fail-closed si faltan c1_payload o dirección NEUTRAL', () => {
  const noC1 = NeuronaTPCandidatos.evaluate({ ...makeInput(), c1_payload: null });
  assert.equal(noC1.interpretation, 'NOT_AVAILABLE');
  assert.equal(noC1.metadata, null);

  const neutral = NeuronaTPCandidatos.evaluate(makeInput({ sovereignDirection: 'NEUTRAL' }));
  assert.equal(neutral.interpretation, 'NOT_AVAILABLE');
  assert.equal(neutral.metadata, null);
});
