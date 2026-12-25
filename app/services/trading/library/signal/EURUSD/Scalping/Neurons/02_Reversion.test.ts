import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  evaluateReversion,
  resetReversionOpportunityMemory,
  type ReversionInput,
} from './02_Reversion';

type EventDirection = 'NONE' | 'BULLISH' | 'BEARISH';
type EventPhase = 'NONE' | 'DETECTED' | 'DEVELOPING' | 'CONFIRMED' | 'INVALIDATED' | 'EXPIRED';
type TrendDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';

interface EventOptions {
  direction?: EventDirection;
  phase?: EventPhase;
  eventId?: string;
  candlesTracked?: number;
  thesis?: boolean;
}

interface InputOptions {
  snapshotId?: string;
  event?: EventOptions;
  m15Event?: EventOptions;
  h1Trend?: TrendDirection;
  m15Trend?: TrendDirection;
  m5Trend?: TrendDirection;
  m5ForceScore?: number | null;
  m5ForceClassification?: string | null;
  m5ExhaustionDetected?: boolean | null;
  m5ExhaustionScore?: number | null;
  h1Space?: number | null;
  m15Space?: number | null;
  m5Space?: number | null;
  triggerReady?: boolean;
  triggerSide?: 'BULL' | 'BEAR' | 'NEUTRAL';
  triggerConfirmed?: boolean;
  microDirection?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  triggerExhaustion?: boolean;
  timing?: number;
  fakeout?: number;
  liquidityTrap?: number;
  manipulation?: number;
  environment?: 'clean' | 'noisy' | 'hostile';
  riskState?: string;
  direction?: 'BULL' | 'BEAR' | 'NEUTRAL' | null;
  currentPrice?: number;
  mismatchStructureSnapshot?: string;
}

function makeEvent(options: EventOptions = {}) {
  const direction = options.direction ?? 'BULLISH';
  const phase = options.phase ?? 'CONFIRMED';
  if (direction === 'NONE') {
    return {
      eventId: 'NONE',
      direction: 'NONE' as const,
      phase: 'NONE' as const,
    };
  }

  return {
    eventId: options.eventId ?? 'REV-M5-1',
    direction,
    phase,
    zoneType: direction === 'BULLISH' ? 'RESISTANCE' : 'SUPPORT',
    zoneLower: 1.0848,
    zoneUpper: 1.0850,
    candlesTracked: options.candlesTracked ?? 4,
    firstDetectedAt: 1_700_000_000,
    invalidationLevel: direction === 'BULLISH' ? 1.0830 : 1.0870,
  };
}

function makeEventContext(options: EventOptions = {}) {
  const event = makeEvent(options);
  if (event.direction === 'NONE') {
    return {
      reversalEvent: event,
      evidence: {},
      evolution: { reactionPersisting: false },
    };
  }

  return {
    reversalEvent: event,
    evidence: {
      structuralLocation: true,
      overextension: true,
      momentumExhaustion: options.thesis ?? true,
      pricePressure: true,
      structuralConfirmation: options.thesis ?? true,
      extensionScore: 0.72,
      exhaustionScore: 0.68,
      pressureScore: 0.74,
      zoneDistanceAtr: 0.08,
    },
    evolution: { reactionPersisting: true },
  };
}

function makeInput(options: InputOptions = {}): ReversionInput {
  const snapshotId = options.snapshotId ?? 'S1';
  const event = options.event ?? { direction: 'BULLISH', phase: 'CONFIRMED' };
  const eventDirection = event.direction ?? 'BULLISH';
  const defaultSide = eventDirection === 'BEARISH' ? 'BEAR' : 'BULL';
  const structureSnapshotId = options.mismatchStructureSnapshot ?? snapshotId;

  const input: ReversionInput = {
    reversion_state: {
      snapshotId,
      operational: makeEventContext(event),
      tactical: makeEventContext(options.m15Event ?? { direction: 'NONE', phase: 'NONE' }),
      relation: { label: 'M5_PRIMERO' },
    },
    trend_state: {
      snapshotId,
      macro_h1: { macro_trend_direction: options.h1Trend ?? 'LATERAL' },
      tactical_m15: { trend_direction: options.m15Trend ?? 'LATERAL' },
      operational_m5: {
        current_price: options.currentPrice ?? (eventDirection === 'BEARISH' ? 1.0847 : 1.0851),
        current_atr: 0.0005,
        trend_direction: options.m5Trend ?? 'ALCISTA',
        force_score: options.m5ForceScore === undefined ? 0.71 : options.m5ForceScore,
        force_classification: options.m5ForceClassification === undefined ? 'MODERADA' : options.m5ForceClassification,
        exhaustion_detected: options.m5ExhaustionDetected === undefined ? false : options.m5ExhaustionDetected,
        exhaustion_score: options.m5ExhaustionScore === undefined ? 0.22 : options.m5ExhaustionScore,
      },
    },
    structure_state: {
      snapshotId: structureSnapshotId,
      macro: {
        macro_upside_structural_space_pips: options.h1Space === undefined ? 12 : options.h1Space,
        macro_downside_structural_space_pips: options.h1Space === undefined ? 12 : options.h1Space,
      },
      tactical: {
        tactical_upside_structural_space_pips: options.m15Space === undefined ? 10 : options.m15Space,
        tactical_downside_structural_space_pips: options.m15Space === undefined ? 10 : options.m15Space,
      },
      operational: {
        operational_upside_structural_space_pips: options.m5Space === undefined ? 8 : options.m5Space,
        operational_downside_structural_space_pips: options.m5Space === undefined ? 8 : options.m5Space,
      },
    },
    trigger_state: {
      snapshotId,
      impulse: {
        is_impulse_ready: options.triggerReady ?? true,
        impulse_side: options.triggerSide ?? defaultSide,
        exhaustion_detected: options.triggerExhaustion ?? false,
        trigger_data: {
          is_trigger_confirmed: options.triggerConfirmed ?? false,
          micro_direction: options.microDirection ?? (defaultSide === 'BULL' ? 'ALCISTA' : 'BAJISTA'),
        },
      },
      entryPrecision: {
        execution_timing_score: options.timing ?? 0.72,
        reversal_quality: 0.81,
      },
      microstructure: {
        fakeout_probability: options.fakeout ?? 0.15,
        liquidity_trap_risk: options.liquidityTrap ?? 0.12,
        manipulation_risk: options.manipulation ?? 0.10,
        absorption_detected: 0.34,
      },
    },
    risk_state: {
      environment_state: options.environment ?? 'clean',
      risk_state: options.riskState ?? 'NORMAL',
    },
  };

  if (options.direction !== null && options.direction !== undefined) {
    input.direction_state = { operational: { direction: options.direction } };
  }
  return input;
}

function run(options: InputOptions = {}, config: Record<string, number> = {}) {
  return evaluateReversion(makeInput(options), config);
}

beforeEach(() => resetReversionOpportunityMemory());

test('R02-01 Direction ausente o contraria no bloquea una reversión M5 con Trigger válido', () => {
  const withoutDirection = run({ direction: null });
  assert.equal(withoutDirection.status, 'ENTRY_FOUND');
  assert.equal(withoutDirection.entry?.direction, 'BUY');
  assert.ok(!withoutDirection.waiting_for.includes('DIRECTION_ALIGNMENT'));
  assert.ok(!withoutDirection.checks.some((check) => check.id === 'DIRECTION_M5'));
  assert.ok(!withoutDirection.warnings.includes('DIRECTION_UNAVAILABLE'));

  const oppositeDirection = run({ direction: 'BEAR' });
  assert.equal(oppositeDirection.status, 'ENTRY_FOUND');
  assert.equal(oppositeDirection.entry?.direction, 'BUY');
});

test('R02-02 Trend M15 contrario sin reversión M15 viva bloquea con M15_TREND_AGAINST; con reversión M15 a favor permite ENTRY_FOUND', () => {
  const blocked = run({ m15Trend: 'BAJISTA' });
  assert.equal(blocked.status, 'NOT_APPLICABLE');
  assert.equal(blocked.not_applicable_reason, 'M15_TREND_AGAINST');
  const trendCheck = blocked.checks.find((check) => check.id === 'M15_TREND_ALIGNMENT');
  assert.equal(trendCheck?.passed, false);

  const allowedWithM15Rev = run({
    m15Trend: 'BAJISTA',
    m15Event: { direction: 'BULLISH', phase: 'DEVELOPING', eventId: 'REV-M15-SAME' },
  });
  assert.equal(allowedWithM15Rev.status, 'ENTRY_FOUND');
  assert.equal(allowedWithM15Rev.entry?.direction, 'BUY');
  assert.equal(allowedWithM15Rev.entry?.context.m15_trend_relation, 'CONTRA');
});

test('R02-03 Una reversión M15 activa contraria conserva su veto', () => {
  const result = run({
    m15Trend: 'BAJISTA',
    m15Event: { direction: 'BEARISH', phase: 'DEVELOPING', eventId: 'REV-M15-OPPOSITE' },
  });
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'M15_REVERSAL_AGAINST');
});

test('R02-04 Un muro H1/M15 a menos de 3 pips se informa y no veta; K2 references se conservan', () => {
  const result = run({ h1Space: 1.2, m15Space: 2.1, m5Space: 0.4 }, { minFreeSpacePips: 99 });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.equal(result.entry?.k2_references.invalidation_price, 1.0830);
  assert.equal(result.entry?.k2_references.limiting_wall_context, 'H1');
  assert.equal(result.entry?.k2_references.free_space_pips, 1.2);

  const spaceCheck = result.checks.find((check) => check.id === 'FREE_SPACE');
  assert.ok(spaceCheck);
  assert.equal(spaceCheck?.passed, null);
  assert.deepEqual(spaceCheck?.value, { H1: 1.2, M15: 2.1, M5: 0.4, limiting: 'H1' });
  assert.ok(!result.checks.some((check) => check.passed === false && check.id === 'FREE_SPACE'));
});

test('R02-05 Trend M5 queda registrado como telemetría y aparece en entry.audit', () => {
  const result = run({
    m5ForceScore: 0.29,
    m5ForceClassification: 'DEBIL',
    m5ExhaustionDetected: true,
    m5ExhaustionScore: 0.83,
  });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.deepEqual(result.entry?.audit.trend_m5, {
    force_score: 0.29,
    force_classification: 'DEBIL',
    exhaustion_detected: true,
    exhaustion_score: 0.83,
  });
  const trendCheck = result.checks.find((check) => check.id === 'TREND_M5_OBSERVATION');
  assert.ok(trendCheck);
  assert.equal(trendCheck?.passed, null);
  assert.deepEqual(trendCheck?.value, result.entry?.audit.trend_m5);
});

test('R02-06 La falta de campos observacionales de Trend M5 no bloquea la entrada', () => {
  const result = run({
    m5ForceScore: null,
    m5ForceClassification: null,
    m5ExhaustionDetected: null,
    m5ExhaustionScore: null,
  });
  assert.equal(result.status, 'ENTRY_FOUND');
  assert.deepEqual(result.entry?.audit.trend_m5, {
    force_score: null,
    force_classification: null,
    exhaustion_detected: null,
    exhaustion_score: null,
  });
});

test('R02-07 Los dos ciclos adicionales conservan solo el evento CONFIRMED y leen Trend M5/Trigger nuevos', () => {
  const first = evaluateReversion(makeInput({
    snapshotId: 'S1',
    event: { direction: 'BULLISH', phase: 'CONFIRMED', eventId: 'REV-M5-MEM', candlesTracked: 5 },
    triggerReady: false,
    m5ForceScore: 0.22,
    m5ForceClassification: 'DEBIL',
    m5ExhaustionDetected: true,
    m5ExhaustionScore: 0.91,
  }));
  assert.equal(first.status, 'SEEKING_ENTRY');
  assert.deepEqual(first.waiting_for, ['TRIGGER_CONFIRMATION']);
  const firstTrend = first.checks.find((check) => check.id === 'TREND_M5_OBSERVATION');
  assert.equal((firstTrend?.value as { force_score: number }).force_score, 0.22);

  const second = evaluateReversion(makeInput({
    snapshotId: 'S2',
    event: { direction: 'NONE', phase: 'NONE' },
    triggerReady: false,
    m5ForceScore: 0.54,
    m5ForceClassification: 'MODERADA',
    m5ExhaustionDetected: false,
    m5ExhaustionScore: 0.31,
  }));
  assert.equal(second.status, 'SEEKING_ENTRY');
  assert.deepEqual(second.waiting_for, ['TRIGGER_CONFIRMATION']);
  const secondTrend = second.checks.find((check) => check.id === 'TREND_M5_OBSERVATION');
  assert.equal((secondTrend?.value as { force_score: number }).force_score, 0.54);
  assert.equal((secondTrend?.value as { exhaustion_detected: boolean }).exhaustion_detected, false);

  const third = evaluateReversion(makeInput({
    snapshotId: 'S3',
    event: { direction: 'NONE', phase: 'NONE' },
    triggerReady: true,
    m5ForceScore: 0.88,
    m5ForceClassification: 'FUERTE',
    m5ExhaustionDetected: false,
    m5ExhaustionScore: 0.08,
  }));
  assert.equal(third.status, 'ENTRY_FOUND');
  assert.equal(third.entry?.event.candles_tracked, 7);
  assert.deepEqual(third.entry?.audit.trend_m5, {
    force_score: 0.88,
    force_classification: 'FUERTE',
    exhaustion_detected: false,
    exhaustion_score: 0.08,
  });
});

test('R02-08 La memoria no extiende el evento más allá de los dos ciclos adicionales', () => {
  const first = evaluateReversion(makeInput({
    snapshotId: 'S1',
    event: { direction: 'BULLISH', phase: 'CONFIRMED', eventId: 'REV-M5-LIMIT', candlesTracked: 3 },
    triggerReady: false,
  }));
  assert.equal(first.status, 'SEEKING_ENTRY');

  const second = evaluateReversion(makeInput({ snapshotId: 'S2', event: { direction: 'NONE', phase: 'NONE' }, triggerReady: false }));
  assert.equal(second.status, 'SEEKING_ENTRY');
  const third = evaluateReversion(makeInput({ snapshotId: 'S3', event: { direction: 'NONE', phase: 'NONE' }, triggerReady: false }));
  assert.equal(third.status, 'SEEKING_ENTRY');
  const fourth = evaluateReversion(makeInput({ snapshotId: 'S4', event: { direction: 'NONE', phase: 'NONE' }, triggerReady: false }));
  assert.equal(fourth.status, 'NOT_APPLICABLE');
  assert.equal(fourth.not_applicable_reason, 'NO_REVERSAL_EVENT');
});

test('R02-09 Risk hostil no veta (queda informativo); mantiene tesis temprana, Trigger, timing y microestructura', () => {
  const hostile = run({ environment: 'hostile' });
  assert.equal(hostile.status, 'ENTRY_FOUND');
  assert.ok(hostile.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
  assert.equal(hostile.checks.find((c) => c.id === 'RISK_ENVIRONMENT')?.passed, null);

  const noThesis = run({ event: { direction: 'BULLISH', phase: 'DEVELOPING', thesis: false } });
  assert.equal(noThesis.status, 'SEEKING_ENTRY');
  assert.ok(noThesis.waiting_for.includes('REVERSAL_THESIS'));

  const entryConditions = run({ timing: 0.2, fakeout: 0.9, triggerReady: false });
  assert.equal(entryConditions.status, 'SEEKING_ENTRY');
  assert.ok(entryConditions.waiting_for.includes('TRIGGER_CONFIRMATION'));
  assert.ok(entryConditions.waiting_for.includes('MICROSTRUCTURE_CLEAN'));
  assert.ok(!entryConditions.waiting_for.includes('DIRECTION_ALIGNMENT'));
});

test('R02-10 INVALIDATED, EXPIRED y falta de integridad del snapshot conservan sus resultados', () => {
  const invalidated = run({ event: { direction: 'BULLISH', phase: 'INVALIDATED' } });
  assert.equal(invalidated.status, 'NOT_APPLICABLE');
  assert.equal(invalidated.not_applicable_reason, 'REVERSAL_FAILED_RESUMED');

  const expired = run({ event: { direction: 'BULLISH', phase: 'EXPIRED' } });
  assert.equal(expired.status, 'NOT_APPLICABLE');
  assert.equal(expired.not_applicable_reason, 'REVERSAL_FADED');

  const mismatch = run({ mismatchStructureSnapshot: 'S2' });
  assert.equal(mismatch.status, 'NOT_APPLICABLE');
  assert.equal(mismatch.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
  assert.ok(mismatch.warnings.includes('SNAPSHOT_MISMATCH_TICK'));
});


test('R02-11 Si las tres fuentes de espacio no tienen medición, conserva MISSING_CRITICAL_METADATA', () => {
  const input = makeInput({ h1Space: null, m15Space: null, m5Space: null });
  const result = evaluateReversion(input);
  assert.equal(result.status, 'NOT_APPLICABLE');
  assert.equal(result.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('R02-12 No aprueba entrada antes o dentro del muro de reversión; exige cierre fuera de la zona', () => {
  const insideSupport = run({
    event: { direction: 'BEARISH', phase: 'DETECTED' },
    currentPrice: 1.0849,
  });
  assert.equal(insideSupport.status, 'SEEKING_ENTRY');
  assert.ok(insideSupport.waiting_for.includes('WALL_BREAK'));
  assert.equal(insideSupport.checks.find((c) => c.id === 'WALL_BREAK')?.passed, false);

  const atLowerEdge = run({
    event: { direction: 'BEARISH', phase: 'DEVELOPING' },
    currentPrice: 1.0848,
  });
  assert.equal(atLowerEdge.status, 'SEEKING_ENTRY');
  assert.ok(atLowerEdge.waiting_for.includes('WALL_BREAK'));

  const belowSupport = run({
    event: { direction: 'BEARISH', phase: 'DEVELOPING' },
    currentPrice: 1.0847,
  });
  assert.equal(belowSupport.status, 'ENTRY_FOUND');
  assert.equal(belowSupport.entry?.direction, 'SELL');

  const insideResistance = run({
    event: { direction: 'BULLISH', phase: 'DETECTED' },
    currentPrice: 1.0850,
  });
  assert.equal(insideResistance.status, 'SEEKING_ENTRY');
  assert.ok(insideResistance.waiting_for.includes('WALL_BREAK'));

  const aboveResistance = run({
    event: { direction: 'BULLISH', phase: 'DEVELOPING' },
    currentPrice: 1.0851,
  });
  assert.equal(aboveResistance.status, 'ENTRY_FOUND');
  assert.equal(aboveResistance.entry?.direction, 'BUY');
});
