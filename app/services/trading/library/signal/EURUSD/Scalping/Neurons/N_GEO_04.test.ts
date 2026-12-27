import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NeuronaSLMinimo } from './N_GEO_04';

function makeInput(overrides: Record<string, any> = {}) {
  return {
    structure_state: {
      operational: {
        operational_protected_lows: [{ price: 1.0844 }],
        operational_protected_highs: [{ price: 1.0856 }],
      },
      ...overrides.structure_state,
    },
    trend_state: {
      operational_m5: {
        current_price: 1.0850,
        geometry_history: { last_protected_floor: 1.0843, last_protected_ceiling: 1.0857 },
      },
      ...overrides.trend_state,
    },
    c1_payload: {
      atr_pips: 4,
      spread_pips: 0.5,
      ...overrides.c1_payload,
    },
    event_memory: overrides.event_memory ?? { events: [] },
    current_price: overrides.current_price ?? 1.0850,
    invalidation_price: overrides.invalidation_price !== undefined ? overrides.invalidation_price : 1.0845,
    sovereignDirection: overrides.sovereignDirection ?? ('BULLISH' as const),
  };
}

test('GEO4-1 Calcula SL estructural desde invalidation_price de K1 sin multiplicar por ATR (BUY)', () => {
  const res = NeuronaSLMinimo.evaluate(
    makeInput({
      invalidation_price: 1.0847, // 3.0 pips aunque ATR sea 4.0
      c1_payload: { atr_pips: 4.0, spread_pips: 0.5 },
    }),
  );
  assert.equal(res.interpretation, 'FAVORABLE');
  assert.equal(res.metadata?.sl_structural_pips, 3);
  assert.equal(res.metadata?.sl_final_pips, 3);
  assert.equal(res.metadata?.sl_basis, 'K1_INVALIDATION');
  assert.equal(res.metadata?.sl_broker_min_pips, null);
  assert.equal(res.metadata?.sl_recommendation, 'KEEP_AS_IS');
});

test('GEO4-2 Fallback a swing protegido cuando no hay invalidation_price (SELL)', () => {
  const res = NeuronaSLMinimo.evaluate(
    makeInput({
      sovereignDirection: 'BEARISH',
      invalidation_price: null,
    }),
  );
  assert.equal(res.metadata?.sl_basis, 'PROTECTED_LEVEL');
  assert.equal(res.metadata?.sl_structural_pips, 6);
  assert.equal(res.metadata?.sl_final_pips, 6);
});

test('GEO4-3 Aplica min_sl_allowed_pips del broker cuando está disponible', () => {
  const res = NeuronaSLMinimo.evaluate(
    makeInput({
      c1_payload: { min_sl_allowed_pips: 6, spread_pips: 0.5 },
    }),
  );
  assert.equal(res.metadata?.sl_broker_min_pips, 6.5);
  assert.equal(res.metadata?.sl_final_pips, 6.5);
  assert.equal(res.metadata?.was_bumped, true);
});

test('GEO4-4 Detecta SWEEP_NEAR_SL sin emitir WIDEN_SL ni RECALCULATE', () => {
  const res = NeuronaSLMinimo.evaluate(
    makeInput({
      event_memory: {
        events: [
          { event_type: 'SWEEP_LOW', price_level: 1.0845, direction: 'BULLISH', bars_ago: 4, status: 'ACTIVE' },
        ],
      },
    }),
  );
  assert.equal(res.metadata?.sweep_near_sl, true);
  assert.equal(res.metadata?.sl_recommendation, 'KEEP_AS_IS');
});

test('GEO4-5 Fail-closed cuando falta spread_pips o dirección NEUTRAL', () => {
  const noSpread = NeuronaSLMinimo.evaluate(makeInput({ c1_payload: { spread_pips: null } }));
  assert.equal(noSpread.interpretation, 'NOT_AVAILABLE');
  assert.equal(noSpread.metadata, null);

  const neutral = NeuronaSLMinimo.evaluate(makeInput({ sovereignDirection: 'NEUTRAL' }));
  assert.equal(neutral.interpretation, 'NOT_AVAILABLE');
  assert.equal(neutral.metadata, null);
});
