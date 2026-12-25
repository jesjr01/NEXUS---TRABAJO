import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  evaluateRebote,
  resetReboteMemory,
  DEFAULT_CONFIG,
  type ReboteInput,
} from './04_Rebote';

const CANDLE_TIME = 1_700_000_000;

interface Overrides {
  eventType?: 'REJECTION_SUPPORT' | 'REJECTION_RESISTANCE' | 'SWEEP_LOW';
  eventDirection?: 'BULLISH' | 'BEARISH';
  barsAgo?: number;
  status?: 'ACTIVE' | 'CONFIRMED' | 'WEAKENED' | 'INVALIDATED' | 'EXPIRED';
  resolution?: 'PENDING' | 'REJECTED' | 'BROKEN' | 'CHOP';
  trendM5?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  trendM15?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  trendH1?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  price?: number;
  structureBehavior?: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
  impulseReady?: boolean;
  impulseSide?: string;
  microDirection?: string;
  microConfirmed?: boolean;
  timing?: number;
  fakeout?: number;
  executionViability?: 'READY' | 'WAIT';
  riskState?: string;
  environment?: string;
  tradeability?: string;
  snapshotId?: string;
  memoryPair?: string;
  direction?: unknown;
}

function makeInput(overrides: Overrides = {}): ReboteInput {
  const support = overrides.eventType !== 'REJECTION_RESISTANCE';
  const eventType = overrides.eventType ?? (support ? 'REJECTION_SUPPORT' : 'REJECTION_RESISTANCE');
  const eventDirection = overrides.eventDirection ?? (support ? 'BULLISH' : 'BEARISH');
  const priceLevel = support ? 1.1000 : 1.2000;
  const zoneHigh = support ? 1.1003 : 1.2003;
  const zoneLow = support ? 1.0997 : 1.1997;
  const expectedPrice = overrides.price ?? (support ? 1.1006 : 1.1994);
  const trendM5 = overrides.trendM5 ?? (support ? 'ALCISTA' : 'BAJISTA');
  const trendM15 = overrides.trendM15 ?? (support ? 'ALCISTA' : 'BAJISTA');
  const trendH1 = overrides.trendH1 ?? (support ? 'ALCISTA' : 'BAJISTA');
  const snapshotId = overrides.snapshotId ?? 'S1';

  const event = {
    event_id: `EVT-${eventType}-${CANDLE_TIME}`,
    event_type: eventType,
    price_level: priceLevel,
    direction: eventDirection,
    bars_ago: overrides.barsAgo ?? 0,
    status: overrides.status ?? 'ACTIVE',
    strength: 0.82,
    volume_ratio: 1.25,
    zone_boundaries: { high: zoneHigh, low: zoneLow },
    resolution: overrides.resolution ?? 'PENDING',
    candle_time: CANDLE_TIME,
  };

  const input: ReboteInput = {
    event_memory: {
      pair: overrides.memoryPair ?? 'EURUSD',
      style: 'SCALPING',
      updated_at: CANDLE_TIME + ((overrides.barsAgo ?? 0) * 300),
      events: [event],
    },
    trend_state: {
      macro_h1: { macro_trend_direction: trendH1 },
      tactical_m15: { trend_direction: trendM15 },
      operational_m5: {
        current_price: expectedPrice,
        current_atr: 0.001,
        trend_direction: trendM5,
      },
      trend_state: 'TRENDING',
      trend_stability: 0.82,
      trend_exhaustion_risk: 'FRESCO',
    },
    structure_state: {
      snapshotId,
      macro: {
        macro_upside_structural_space_pips: 18,
        macro_downside_structural_space_pips: 17,
      },
      tactical: {
        tactical_upside_structural_space_pips: 12,
        tactical_downside_structural_space_pips: 11,
      },
      operational: {
        operational_upside_structural_space_pips: 8,
        operational_downside_structural_space_pips: 7,
      },
      geometry: {
        sr_level_behavior: overrides.structureBehavior === undefined ? 'HOLD' : overrides.structureBehavior,
        sr_rejection_signal: 0.76,
        tagged_levels: [
          { price: priceLevel, type: support ? 'SUPPORT' : 'RESISTANCE', touches: 2 },
        ],
      },
    },
    trigger_state: {
      snapshotId,
      impulse: {
        is_impulse_ready: overrides.impulseReady ?? true,
        impulse_side: overrides.impulseSide ?? (support ? 'BULL' : 'BEAR'),
        entry_force_score: 0.78,
        execution_speed: 0.75,
        efficiency_ratio: 0.72,
        continuation_capacity: 0.74,
        exhaustion_detected: false,
        trigger_data: {
          is_trigger_confirmed: overrides.microConfirmed ?? true,
          micro_direction: overrides.microDirection ?? (support ? 'ALCISTA' : 'BAJISTA'),
        },
      },
      entryPrecision: { execution_timing_score: overrides.timing ?? 0.72 },
      microstructure: {
        fakeout_probability: overrides.fakeout ?? 0.18,
        liquidity_trap_risk: 0.20,
        manipulation_risk: 0.15,
        absorption_detected: 0.20,
      },
    },
    risk_state: {
      environment_state: overrides.environment ?? 'clean',
      risk_state: overrides.riskState ?? 'NORMAL',
      tradeability: overrides.tradeability ?? 'YES',
      market_quality: 0.83,
      market_noise: 0.12,
      opportunity_score: 0.75,
    },
    direction_state: overrides.direction ?? {
      dominant_direction: support ? 'BULLISH' : 'BEARISH',
      m15_direction: support ? 'BULLISH' : 'BEARISH',
      consensus_strength_score: 0.78,
    },
    liquidity_state: {
      liquidity_state: 'NORMAL',
      liquidity_pressure: 0.2,
      liquidity_trap_probability: 0.2,
    },
    price_data: { open: support ? 1.1001 : 1.1999, high: expectedPrice, low: priceLevel, close: expectedPrice, time: CANDLE_TIME + ((overrides.barsAgo ?? 0) * 300) },
    pair: 'EURUSD',
    style: 'SCALPING',
    snapshotId,
    execution_state: {
      execution_viability: overrides.executionViability ?? 'READY',
      execution_force: 0.78,
      execution_speed: 0.75,
      execution_volatility_quality: 0.8,
      execution_noise_level: 0.12,
      explosion_probability: 0.18,
      explosion_direction: support ? 'BULLISH' : 'BEARISH',
      execution_quality: 0.78,
      execution_continuity: 0.76,
      execution_confidence: 0.81,
      execution_conflict: 0.08,
    },
  };
  return input;
}

function run(overrides: Overrides = {}) {
  resetReboteMemory();
  return evaluateRebote(makeInput(overrides));
}

test('B1 soporte en contexto alcista: evento REJECTION_SUPPORT confirmado como BUY autónomo', () => {
  const result = run();
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.equal(result.verdict, 'REBOTE_CONTINUACION');
  assert.equal(result.entry?.direction, 'BUY');
  assert.equal(result.entry?.motivo, 'REBOUND_CONTINUATION');
  assert.equal(result.entry?.event.event_type, 'REJECTION_SUPPORT');
  assert.equal(result.entry?.event.direction, 'BULLISH');
  assert.ok(result.checks.some((check) => check.id === 'TRIGGER_IMPULSE' && check.passed === true));
});

test('B2 resistencia en contexto bajista: evento REJECTION_RESISTANCE confirmado como SELL', () => {
  const result = run({ eventType: 'REJECTION_RESISTANCE' });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.equal(result.entry?.direction, 'SELL');
  assert.equal(result.entry?.event.event_type, 'REJECTION_RESISTANCE');
  assert.equal(result.entry?.event.direction, 'BEARISH');
});

test('B3 no necesita reversion_state ni partner para evaluar el rebote', () => {
  const input = makeInput();
  assert.equal('reversion_state' in input, false);
  assert.equal('partner' in input, false);
  const result = evaluateRebote(input);
  assert.equal(result.status, 'ENTRY_FOUND');
});

test('B4 sin eventos de rechazo propios no hay fenómeno que evaluar', () => {
  const input = makeInput();
  (input.event_memory as any).events = [];
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'NO_REBOUND_EVENT');
});

test('B5 otros eventos de memoria (SWEEP) no se confunden con un rebote', () => {
  const input = makeInput({ eventType: 'SWEEP_LOW' });
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'NO_REBOUND_EVENT');
});

test('B6 evento con edad mayor a dos velas M5 termina el seguimiento', () => {
  const result = run({ barsAgo: 3 });
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'REBOUND_EVENT_STALE');
  assert.equal(DEFAULT_CONFIG.maxEventAgeCandles, 2);
});

test('B7 evento invalidado o roto no se convierte en entrada de rebote', () => {
  const input = makeInput({ status: 'INVALIDATED', resolution: 'BROKEN' });
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'REBOUND_EVENT_INVALIDATED');
});

test('B8 el cierre que no se ha separado del nivel mantiene seguimiento sin entrada', () => {
  const result = run({ price: 1.1000 });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('PRICE_DEPARTURE'));
});

test('B9 tendencia M5 lateral no se fuerza a BUY/SELL: espera alineación', () => {
  const result = run({ trendM5: 'LATERAL' });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('M5_TREND_ALIGNMENT'));
});

test('B10 estructura informa BREAK: el rechazo queda invalidado', () => {
  const result = run({ structureBehavior: 'BREAK' });
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'LEVEL_BROKEN');
});

test('B11 Trigger no listo o de lado contrario no confirma continuación', () => {
  const result = run({ impulseReady: false, impulseSide: 'BEAR', microDirection: 'BAJISTA', microConfirmed: true });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('TRIGGER_CONFIRMATION'));
});

test('B12 timing por debajo del umbral mantiene seguimiento', () => {
  const result = run({ timing: 0.30 });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('TRIGGER_TIMING'));
});

test('B13 microestructura adversa mantiene seguimiento', () => {
  const result = run({ fakeout: 0.75 });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('MICROSTRUCTURE_CLEAN'));
});

test('B14 Execution WAIT no se transforma en entrada', () => {
  const result = run({ executionViability: 'WAIT' });
  assert.equal(result.status, 'SEEKING_ENTRY');
  assert.ok(result.waiting_for.includes('EXECUTION_READINESS'));
});

test('B15 riesgo tóxico / hostil queda informativo y no veta el rebote', () => {
  const result = run({ riskState: 'TOXIC_VOLATILITY' });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.ok(result.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
  assert.equal(result.checks.find((c) => c.id === 'RISK_ENVIRONMENT')?.passed, null);
});

test('B16 M15 contrario conserva el veto contextual, sin consultar otra neurona', () => {
  const result = run({ trendM15: 'BAJISTA' });
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'M15_TREND_AGAINST');
});

test('B17 Direction divergente es solo contexto y no bloquea por sí mismo', () => {
  const result = run({ direction: { dominant_direction: 'BEARISH', m15_direction: 'BEARISH', consensus_strength_score: 0.6 } });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.ok(result.warnings.includes('DIRECTION_CONTEXT_DIVERGENT'));
});

test('B18 snapshot Structure/Trigger distinto se rechaza por integridad', () => {
  resetReboteMemory();
  const input = makeInput();
  (input.structure_state as any).snapshotId = 'S2';
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  assert.ok(result.warnings.includes('SNAPSHOT_MISMATCH_TICK'));
});

test('B19 pareja de memoria distinta se rechaza', () => {
  const result = run({ memoryPair: 'GBPUSD' });
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('B20 la misma identidad de evento no puede producir dos entradas', () => {
  resetReboteMemory();
  const input = makeInput();
  const first = evaluateRebote(input);
  const second = evaluateRebote(input);
  assert.equal(first.status, 'ENTRY_FOUND');
  assert.equal(second.status, 'NOT_APPLICABLE');
  assert.equal(second.not_applicable_reason, 'EVENT_ALREADY_HANDLED');
});


test('B21 evento de rechazo con tipo y dirección incoherentes no se acepta como rebote', () => {
  resetReboteMemory();
  const input = makeInput({ eventType: 'REJECTION_SUPPORT', eventDirection: 'BEARISH' });
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  assert.ok(result.warnings.includes('REBOUND_EVENT_METADATA_MALFORMED'));
});

test('B22 Execution ausente no se rellena ni se considera READY', () => {
  resetReboteMemory();
  const input = makeInput();
  (input as any).execution_state = null;
  const result = evaluateRebote(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});
