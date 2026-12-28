import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateTrendContinua } from './01_TrendContinua';

function buildInput(overrides: {
  m5Dir?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  m5Phase?: 'INICIO' | 'CONTINUACION' | 'AGOTAMIENTO';
  m5Force?: 'FUERTE' | 'MODERADA' | 'DEBIL';
  m5Exh?: boolean;
  m15Dir?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  m15Phase?: 'INICIO' | 'CONTINUACION' | 'AGOTAMIENTO';
  m15Force?: 'FUERTE' | 'MODERADA' | 'DEBIL';
  m15Exh?: boolean;
  h1Dir?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  h1Exh?: 'NINGUNO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';
  price?: number;
  protPrice?: number;
  ceilings?: Array<{ price: number; label: string }>;
  floors?: Array<{ price: number; label: string }>;
} = {}) {
  const m5Dir = overrides.m5Dir ?? 'BAJISTA';
  const m15Dir = overrides.m15Dir ?? 'BAJISTA';
  const price = overrides.price ?? 1.08369;
  const sell = m15Dir === 'BAJISTA';

  return {
    trend_state: {
      snapshotId: 'M5-100',
      macro_h1: {
        macro_trend_direction: overrides.h1Dir ?? 'LATERAL',
        macro_lateral_subtype: 'INDETERMINADO',
        macro_exhaustion_level: overrides.h1Exh ?? 'NINGUNO',
      },
      tactical_m15: {
        trend_direction: m15Dir,
        trend_phase: overrides.m15Phase ?? 'CONTINUACION',
        force_classification: overrides.m15Force ?? 'FUERTE',
        exhaustion_detected: overrides.m15Exh ?? false,
      },
      operational_m5: {
        snapshot_id: 'M5-100',
        current_price: price,
        current_atr: 0.00035,
        trend_direction: m5Dir,
        trend_phase: overrides.m5Phase ?? 'INICIO',
        force_classification: overrides.m5Force ?? 'MODERADA',
        exhaustion_detected: overrides.m5Exh ?? false,
        geometry_history: {
          ceilings: overrides.ceilings ?? [],
          floors: overrides.floors ?? [],
        },
      },
    },
    pullback_trend_state: {
      snapshot_id: 'M5-100',
      pullback_state: 'MEASURED',
      current_pullback: { retracement_ratio: 0, price_beyond_extreme: true },
      confirmed_pullback: null,
      protected_level: {
        intact: true,
        price: overrides.protPrice ?? (sell ? 1.08584 : 1.0820),
        distance_pips: 18,
      },
    },
    structure_state: {
      snapshotId: 'S1',
      macro: {
        macro_upside_structural_space_pips: 25,
        macro_downside_structural_space_pips: 25,
        macro_upside_space_status: 'MEASURED',
        macro_downside_space_status: 'MEASURED',
      },
      tactical: {
        tactical_upside_structural_space_pips: 12,
        tactical_downside_structural_space_pips: 12,
        tactical_upside_space_status: 'MEASURED',
        tactical_downside_space_status: 'MEASURED',
        tactical_choch_events: [],
      },
      operational: {
        operational_upside_structural_space_pips: 12,
        operational_downside_structural_space_pips: 12,
        operational_upside_space_status: 'MEASURED',
        operational_downside_space_status: 'MEASURED',
        operational_choch_events: [],
        distance_to_resistance_pips: 5,
        distance_to_support_pips: 5,
      },
    },
    reversion_state: {
      snapshotId: 'S1',
      tactical: { eventActive: false, reversalEvent: { direction: 'NONE' } },
      operational: { eventActive: false, reversalEvent: { direction: 'NONE' } },
    },
    trigger_state: {
      snapshotId: 'S1',
      impulse: {
        is_impulse_ready: true,
        impulse_side: sell ? 'BEAR' : 'BULL',
        exhaustion_detected: false,
        trigger_data: { is_trigger_confirmed: true, micro_direction: sell ? 'BAJISTA' : 'ALCISTA' },
      },
      entryPrecision: { execution_timing_score: 0.9 },
      microstructure: { fakeout_probability: 0.1, liquidity_trap_risk: 0.1, manipulation_risk: 0.1 },
    },
    risk_state: { environment_state: 'clean', risk_state: 'NORMAL' },
    volatility_state: { tactical: { volatility_state: 'NORMAL', volatility_phase: 'NORMAL' } },
  };
}

test('C1 M5 agotado sigue vetado con TREND_EXHAUSTED', () => {
  const r = evaluateTrendContinua(buildInput({ m5Phase: 'AGOTAMIENTO', m5Exh: true }));
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'TREND_EXHAUSTED');
});

test('C2 M15 agotado con M5 CONTINUACION (sin INICIO) sigue vetado con TREND_EXHAUSTED', () => {
  const r = evaluateTrendContinua(buildInput({ m15Phase: 'AGOTAMIENTO', m15Exh: true, m5Phase: 'CONTINUACION' }));
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'TREND_EXHAUSTED');
});

test('C3 M15 agotado y DEBIL con H1 LATERAL es superado cuando M5 está INICIO y MODERADA', () => {
  const r = evaluateTrendContinua(
    buildInput({
      h1Dir: 'LATERAL',
      m15Dir: 'BAJISTA',
      m15Phase: 'AGOTAMIENTO',
      m15Exh: true,
      m15Force: 'DEBIL',
      m5Dir: 'BAJISTA',
      m5Phase: 'INICIO',
      m5Exh: false,
      m5Force: 'MODERADA',
    }),
  );
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.direction, 'SELL');
  assert.ok(r.warnings.includes('M15_EXHAUSTION_OVERRIDE_BY_M5_INICIO'));
  assert.ok(r.warnings.includes('WEAK_M15_FORCE'));
});

test('C4 M5 DEBIL con H1 LATERAL sigue bloqueado con WEAK_TREND_FORCE', () => {
  const r = evaluateTrendContinua(
    buildInput({
      h1Dir: 'LATERAL',
      m15Force: 'FUERTE',
      m5Phase: 'INICIO',
      m5Force: 'DEBIL',
    }),
  );
  assert.equal(r.status, 'NOT_APPLICABLE');
  assert.equal(r.not_applicable_reason, 'WEAK_TREND_FORCE');
});

test('C5 Resuelve invalidación local en pivote LH confirmado (>= 1 ATR) e ignora HH o pivotes < 1 ATR', () => {
  const r = evaluateTrendContinua(
    buildInput({
      price: 1.08369,
      protPrice: 1.08584,
      ceilings: [
        { price: 1.08584, label: 'HH' },
        { price: 1.08441, label: 'LH' },
        { price: 1.08380, label: 'LH' }, // 1.1 pips < 1 ATR (3.5) -> ignorado
      ],
    }),
  );
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.k2_references.invalidation_price, 1.08441);
  assert.ok(r.warnings.includes('LOCAL_CONFIRMED_PIVOT_INVALIDATION'));
});

test('C6 Opera sin risk_state ni veto HOSTILE_ENVIRONMENT', () => {
  const inputWithoutRisk = buildInput();
  delete (inputWithoutRisk as any).risk_state;
  const r = evaluateTrendContinua(inputWithoutRisk);
  assert.equal(r.status, 'ENTRY_FOUND');
  assert.equal(r.entry?.direction, 'SELL');
  assert.ok(!r.checks.some(c => c.id === 'RISK_ENVIRONMENT'));
});
