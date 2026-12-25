import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NeuronaEspacioOperativo } from './N_GEO_01';
import type { NGeo05FirstWall } from './NGeo05RuptureNeuron';

function makeWall(overrides: Partial<NGeo05FirstWall> = {}): NGeo05FirstWall {
  return {
    wall_ref: 'RESISTANCE_M5_1.0860',
    wall_type: 'RESISTANCE',
    primary_timeframe: 'M5',
    zone_low: 1.0859,
    zone_high: 1.0861,
    strength: 0.7,
    strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
    strength_quality: 'CALIBRATED',
    native_strength_class: 'MODERATE',
    strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
    current_price: 1.0850,
    distance_to_zone_pips: 9.0,
    required_clearance_pips: 11.0,
    wall_distance_atr: 2.2,
    confluence_tf: [],
    confluence_refs: [],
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
      atr_pips: 5,
      spread_pips: 0.5,
      ...overrides.c1_payload,
    },
    current_price: overrides.current_price ?? 1.0850,
    sovereignDirection: overrides.sovereignDirection ?? ('BULLISH' as const),
  };
}

test('GEO1-1 Mide D_bruta al borde cercano menos spread (sin descontar zone_width_pips)', () => {
  const res = NeuronaEspacioOperativo.evaluate(makeInput());
  assert.equal(res.interpretation, 'FAVORABLE');
  assert.equal(res.value, 'HAY_ESPACIO_SUFICIENTE');
  // 1.0859 - 1.0850 = 9.0 pips brutos - 0.5 spread = 8.5 pips netos
  assert.equal(res.metadata?.distance_to_wall_gross_pips, 9);
  assert.equal(res.metadata?.real_space_pips, 8.5);
  assert.equal(res.metadata?.zone_width_pips, 2);
  assert.equal(res.metadata?.wall_ref, 'RESISTANCE_M5_1.0860');
  assert.equal(res.metadata?.is_fallback, false);
});

test('GEO1-2 Mide muro débil/sin confluencia exactamente igual sin descartar ni usar ATR x3', () => {
  const res = NeuronaEspacioOperativo.evaluate(
    makeInput({
      wall: { wall_ref: 'WEAK_M5_1.0854', zone_low: 1.08535, zone_high: 1.08545, strength: 0.2, native_strength_class: 'WEAK', touches: 1 },
    }),
  );
  // 1.08535 - 1.0850 = 3.5 brutos - 0.5 spread = 3.0 < 5.5 -> ESPACIO_LIMITADO (sin fallback ATR x3)
  assert.equal(res.value, 'ESPACIO_LIMITADO');
  assert.equal(res.interpretation, 'ADVERSE');
  assert.equal(res.metadata?.is_fallback, false);
  assert.equal(res.metadata?.real_space_pips, 3);
  assert.ok(res.implications.includes('BELOW_MIN_5_5_PIPS'));
});

test('GEO1-3 Muro en SELL mide distancia desde current_price hasta zone_high', () => {
  const res = NeuronaEspacioOperativo.evaluate(
    makeInput({
      sovereignDirection: 'BEARISH',
      current_price: 1.0848,
      wall: {
        wall_ref: 'SUPPORT_H1_1.0840',
        wall_type: 'SUPPORT',
        primary_timeframe: 'H1',
        zone_low: 1.0839,
        zone_high: 1.0841,
      },
    }),
  );
  // 1.0848 - 1.0841 = 7.0 pips brutos - 0.5 spread = 6.5 pips
  assert.equal(res.metadata?.distance_to_wall_gross_pips, 7);
  assert.equal(res.metadata?.real_space_pips, 6.5);
  assert.equal(res.metadata?.wall_timeframe, 'H1');
  assert.equal(res.value, 'HAY_ESPACIO_SUFICIENTE');
});

test('GEO1-4 Sin selected_wall delante -> SIN_ESPACIO con NO_EXECUTABLE_WALL_AHEAD (sin ATR x3)', () => {
  const res = NeuronaEspacioOperativo.evaluate(makeInput({ selected_wall: null }));
  assert.equal(res.value, 'SIN_ESPACIO');
  assert.equal(res.interpretation, 'ADVERSE');
  assert.equal(res.metadata, null);
  assert.ok(res.implications.includes('NO_EXECUTABLE_WALL_AHEAD'));
});

test('GEO1-5 Fail-closed cuando falta spread_pips o dirección NEUTRAL', () => {
  const noSpread = NeuronaEspacioOperativo.evaluate(makeInput({ c1_payload: { spread_pips: null } }));
  assert.equal(noSpread.interpretation, 'NOT_AVAILABLE');
  assert.equal(noSpread.metadata, null);

  const neutral = NeuronaEspacioOperativo.evaluate(makeInput({ sovereignDirection: 'NEUTRAL' }));
  assert.equal(neutral.interpretation, 'NOT_AVAILABLE');
  assert.equal(neutral.metadata, null);
});
