import assert from 'node:assert/strict';
import { test } from 'node:test';
import { K1_MasaEncefalica, STRATEGY_REGISTRY } from './K1_MasaEncefalica';
import { SistemaNerviosoCapa6 } from './SistemaNerviosoCapa6';
import type { NeuronResponse } from './types/NeuronResponse';

function makeStrategyResp(
  questionId: '01_trend_continua' | '02_reversion' | '03_pullback' | '04_rebote' | '05_ruptura' | 'L01_defensa_limite' | 'L02_recorrido_interior',
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE',
  opts: {
    direction?: 'BUY' | 'SELL';
    motivo?: string;
    reason?: string;
    waiting?: string[];
    seekingDir?: 'BUY' | 'SELL' | null;
    invalidationPrice?: number | null;
    freeSpacePips?: number | null;
    pullbackRatio?: number | null;
  } = {},
): NeuronResponse {
  const dir = opts.direction ?? 'BUY';
  const entry =
    status === 'ENTRY_FOUND'
      ? {
          direction: dir,
          motivo: opts.motivo ?? 'CONTINUATION_DIRECT',
          why: `Señal ${questionId} ${dir}`,
          reference_price: 1.1025,
          k2_references: {
            invalidation_price: opts.invalidationPrice ?? 1.1005,
            limiting_wall_context: 'M15',
            free_space_pips: opts.freeSpacePips ?? 12,
            ...(opts.pullbackRatio !== undefined ? { pullback_ratio: opts.pullbackRatio } : {}),
          },
        }
      : null;

  return {
    questionId,
    question: questionId,
    family: 'TACTICAL',
    value: status === 'ENTRY_FOUND' ? dir : status,
    interpretation:
      status === 'ENTRY_FOUND' ? 'FAVORABLE' : status === 'SEEKING_ENTRY' ? 'CONDITIONAL' : 'NOT_AVAILABLE',
    confidence: status === 'ENTRY_FOUND' ? 1 : status === 'SEEKING_ENTRY' ? 0.5 : 0,
    implications: [status],
    sourceField: 'capa5',
    sourceContext: 'M5',
    isMandatory: false,
    metadata: {
      neuron_id: questionId,
      status,
      entry,
      waiting_for: opts.waiting ?? [],
      seeking_direction: opts.seekingDir ?? null,
      not_applicable_reason: status === 'NOT_APPLICABLE' ? (opts.reason ?? 'NO_DATA') : null,
      checks: [],
      warnings: [],
    },
  };
}

test('K1-1 STRATEGY_REGISTRY registra 01_trend_continua..05_ruptura, L01_defensa_limite y L02_recorrido_interior', () => {
  assert.deepEqual(
    STRATEGY_REGISTRY.map((s) => s.id),
    ['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura', 'L01_defensa_limite', 'L02_recorrido_interior'],
  );
});

test('K1-1d Solo L02_recorrido_interior dispara BUY -> K1 emite BUY CONTINUATION DIRECT', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'DISABLED_BY_REGIME_GOVERNMENT' }),
    makeStrategyResp('L01_defensa_limite', 'NOT_APPLICABLE', { reason: 'NOT_AT_CHANNEL_LIMIT' }),
    makeStrategyResp('L02_recorrido_interior', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'H1_CORRIDOR_INTERIOR_DRIVE' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BULLISH');
  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-L02-BUY') as any;
  assert.equal(out.action, 'BUY');
  assert.equal(out.radarResult.selectedStrategy, 'L02_recorrido_interior');
  assert.equal(out.radarResult.candidate.phase, 'CONTINUATION');
  assert.equal(out.radarResult.candidate.mechanism, 'DIRECT');
});

test('K1-1c Solo 05_ruptura dispara BUY -> K1 emite BUY CONTINUATION DIRECT', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'NO_SPACE_FOR_SCALP' }),
    makeStrategyResp('02_reversion', 'NOT_APPLICABLE', { reason: 'NO_REVERSAL_EVENT' }),
    makeStrategyResp('03_pullback', 'NOT_APPLICABLE', { reason: 'NO_PULLBACK_EVENT' }),
    makeStrategyResp('04_rebote', 'NOT_APPLICABLE', { reason: 'NO_WATCHED_EVENT' }),
    makeStrategyResp('05_ruptura', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'WALL_BREAKOUT_CONTINUATION' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BULLISH');
  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-RUP-BUY') as any;
  assert.equal(out.action, 'BUY');
  assert.equal(out.radarResult.selectedStrategy, '05_ruptura');
  assert.equal(out.radarResult.candidate.phase, 'CONTINUATION');
  assert.equal(out.radarResult.candidate.mechanism, 'DIRECT');
});

test('K1-1b Solo 04_rebote dispara BUY -> K1 emite BUY CONTINUATION REBOUND', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'NO_TREND' }),
    makeStrategyResp('02_reversion', 'NOT_APPLICABLE', { reason: 'REVERSAL_FAILED_RESUMED' }),
    makeStrategyResp('03_pullback', 'NOT_APPLICABLE', { reason: 'NO_PULLBACK_EVENT' }),
    makeStrategyResp('04_rebote', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'REVERSAL_FAILED_RESUME' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BULLISH');
  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-REB-BUY') as any;
  assert.equal(out.action, 'BUY');
  assert.equal(out.radarResult.selectedStrategy, '04_rebote');
  assert.equal(out.radarResult.candidate.phase, 'CONTINUATION');
  assert.equal(out.radarResult.candidate.mechanism, 'REBOUND');
});

test('K1-2 Solo 02_reversion dispara SELL -> K1 emite SELL INITIATION STRUCTURAL_TRANSITION', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'RANGE_CONTEXT' }),
    makeStrategyResp('02_reversion', 'ENTRY_FOUND', { direction: 'SELL', motivo: 'REVERSAL_CONFIRMED' }),
    makeStrategyResp('03_pullback', 'NOT_APPLICABLE', { reason: 'NO_PULLBACK_EVENT' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BEARISH');

  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-REV-SELL') as any;
  assert.equal(out.action, 'SELL');
  assert.equal(out.conviction, 0.75);
  assert.equal(out.radarResult.confirmationLevel, 'NORMAL');
  assert.equal(out.radarResult.selectedStrategy, '02_reversion');
  assert.equal(out.radarResult.candidate.direction, 'SELL');
  assert.equal(out.radarResult.candidate.phase, 'INITIATION');
  assert.equal(out.radarResult.candidate.mechanism, 'STRUCTURAL_TRANSITION');
});

test('K1-3 Solo 03_pullback dispara BUY -> K1 emite BUY CONTINUATION PULLBACK', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'RANGE_CONTEXT' }),
    makeStrategyResp('02_reversion', 'NOT_APPLICABLE', { reason: 'NO_REVERSAL_EVENT' }),
    makeStrategyResp('03_pullback', 'ENTRY_FOUND', {
      direction: 'BUY',
      motivo: 'PULLBACK_AT_DESTINATION',
      pullbackRatio: 0.48,
      freeSpacePips: 9,
    }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BULLISH');

  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-PB-BUY') as any;
  assert.equal(out.action, 'BUY');
  assert.equal(out.tpAmbition, 'MEDIA');
  assert.equal(out.radarResult.selectedStrategy, '03_pullback');
  assert.equal(out.radarResult.candidate.phase, 'CONTINUATION');
  assert.equal(out.radarResult.candidate.mechanism, 'PULLBACK');
  assert.equal(out.radarResult.k2References.pullback_ratio, 0.48);
});

test('K1-4 Confluencia 01_trend_continua + 03_pullback mismo lado -> CONFLUENT 0.85', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'PULLBACK_RETEST' }),
    makeStrategyResp('02_reversion', 'NOT_APPLICABLE'),
    makeStrategyResp('03_pullback', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'PULLBACK_COMPLETED' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'BULLISH');

  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-CONF') as any;
  assert.equal(out.action, 'BUY');
  assert.equal(out.conviction, 0.85);
  assert.equal(out.radarResult.confirmationLevel, 'CONFLUENT');
  assert.deepEqual(out.radarResult.confluentStrategies, ['01_trend_continua', '03_pullback']);
});

test('K1-5 Conflicto BUY vs SELL entre neuronas -> HOLD HIGH_DISAGREEMENT y dirección soberana NEUTRAL', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE'),
    makeStrategyResp('02_reversion', 'ENTRY_FOUND', { direction: 'SELL', motivo: 'REVERSAL_EARLY' }),
    makeStrategyResp('03_pullback', 'ENTRY_FOUND', { direction: 'BUY', motivo: 'PULLBACK_COMPLETED' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'NEUTRAL');

  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-CONFLICT');
  assert.equal(out.action, 'HOLD');
  assert.equal(out.rejectCode, 'HIGH_DISAGREEMENT');
});

test('K1-6 Todas SEEKING_ENTRY / NOT_APPLICABLE -> HOLD sin falsos disparos', () => {
  const neuronas = [
    makeStrategyResp('01_trend_continua', 'NOT_APPLICABLE', { reason: 'RANGE_CONTEXT' }),
    makeStrategyResp('02_reversion', 'SEEKING_ENTRY', { seekingDir: 'SELL', waiting: ['TRIGGER_CONFIRMATION'] }),
    makeStrategyResp('03_pullback', 'NOT_APPLICABLE', { reason: 'NO_PULLBACK_EVENT' }),
  ];

  assert.equal(SistemaNerviosoCapa6.extraerDireccionSoberana(neuronas), 'NEUTRAL');

  const out = K1_MasaEncefalica.evaluate(neuronas, 'T-HOLD');
  assert.equal(out.action, 'HOLD');
  assert.equal(out.rejectCode, 'CONVICTION_TOO_LOW');
});
