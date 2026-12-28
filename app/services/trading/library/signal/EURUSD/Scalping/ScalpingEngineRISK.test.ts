import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EURUSD_ScalpingEngineRISK } from './ScalpingEngineRISK';

function makeCurrentCapa5(overrides: Record<string, any> = {}): any {
  return {
    execution: null,
    liquidity: null,
    risk: {
      risk_state: 'NORMAL',
      market_quality: 0.78,
      market_noise: 0.22,
      market_toxicity: 0.15,
      tail_risk: 0.1,
      black_swan_probability: 0.05,
      chaos_proxy_level: 0.1,
      drawdown_probability: 0.18,
      expected_drawdown: 3.2,
      signal_quality: 'HIGH',
      environment_state: 'clean',
      risk_reward_environment: 0.4,
      opportunity_score: 0.75,
      risk_confidence: 0.82,
      ...(overrides.risk ?? {}),
    },
    structure: {
      macro: { macro_support_strength: 0.6, macro_resistance_strength: 0.55 },
      tactical: { tactical_breakout_probability: 0.65 },
      operational: {
        operational_structure_state: 'TRENDING',
        operational_structure_quality: 0.75,
        operational_support_strength: 0.7,
        operational_resistance_strength: 0.65,
        operational_upside_structural_space_pips: 14,
        operational_resistance_levels: [{ price: 1.0865 }],
        operational_support_levels: [{ price: 1.0842 }],
        choch_events: [],
        breakout_pressure: { resistance_breached: false, support_breached: false, volatility_compression: false },
      },
    },
    trend: {
      macro_h1: { macro_trend_direction: 'ALCISTA' },
      tactical_m15: { trend_direction: 'ALCISTA', trend_phase: 'CONTINUACION', force_classification: 'FUERTE', exhaustion_detected: false },
      operational_m5: { trend_direction: 'ALCISTA', trend_phase: 'CONTINUACION', force_classification: 'FUERTE', exhaustion_detected: false },
    },
    direction: {
      operational: { direction: 'BULL' },
    },
    trigger: {
      impulse: { is_impulse_ready: true, impulse_side: 'BULL', exhaustion_detected: false },
      entryPrecision: { execution_timing_score: 0.76 },
      microstructure: { fakeout_probability: 0.12, liquidity_trap_risk: 0.15, manipulation_risk: 0.1, absorption_detected: 0.4 },
    },
    volatility: {
      macro: { macro_volatility_state: 'NORMAL' },
      tactical: { volatility_state: 'NORMAL', explosion_direction: 'ALCISTA' },
    },
    reversion: {
      tactical: { eventActive: false },
      operational: { eventActive: false },
    },
  };
}

test('RISK-1 Devuelve Capa6RiskSupport completo con metadata actual (sin execution ni liquidity)', () => {
  const res = EURUSD_ScalpingEngineRISK(makeCurrentCapa5(), 'TRACE-RISK-1');
  assert.ok(res !== null);
  assert.equal(res?.risk_environment_state, 'NORMAL');
  assert.equal(res?.confidence, 0.82);
  assert.equal(res?.confidence_tier, 'HIGH');
  assert.equal(res?.market_toxicity, 0.15);
  assert.equal(res?.opportunity_score, 0.75);
  assert.equal(res?.market_alignment, 0.9);
  assert.equal(res?.extended_metadata.risk_signal_quality, 'HIGH');
  assert.equal(res?.extended_metadata.liquidity_quality_raw, null);
});

test('RISK-2 Mapea TOXIC_VOLATILITY y SYSTEMIC_RISK_ELEVATED correctamente', () => {
  const toxic = EURUSD_ScalpingEngineRISK(makeCurrentCapa5({ risk: { risk_state: 'TOXIC_VOLATILITY' } }), 'TRACE-RISK-2');
  assert.equal(toxic?.risk_environment_state, 'TOXIC_VOLATILITY');

  const blocked = EURUSD_ScalpingEngineRISK(makeCurrentCapa5({ risk: { risk_state: 'SYSTEMIC_RISK_ELEVATED' } }), 'TRACE-RISK-3');
  assert.equal(blocked?.risk_environment_state, 'SYSTEMIC_BLOCK');
});

test('RISK-3 Fail-closed si falta traceId o risk_state completo', () => {
  assert.equal(EURUSD_ScalpingEngineRISK(makeCurrentCapa5(), ''), null);
  assert.equal(EURUSD_ScalpingEngineRISK({ ...makeCurrentCapa5(), risk: null }, 'T-4'), null);
});
