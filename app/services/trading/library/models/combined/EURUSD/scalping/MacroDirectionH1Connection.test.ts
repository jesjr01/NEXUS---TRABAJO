import test from 'node:test';
import assert from 'node:assert/strict';
import { WINDOW_CONFIG } from '../../../../context/EURUSD_CAE_C2_C3';
import { DirectionalMovementEngineV1 } from '../../../basic/DirectionalMovementEngineV1';
import { EURUSD_ClusterRouter } from '../../../advanced/EURUSD/EURUSD_ClusterRouter';
import { DirectionOrchestrator } from './DirectionOrchestrator';
import { EURUSD_OrquestadorRouter } from '../EURUSD_OrquestadorRouter';

function buildH1Candles(count: number, startClose = 1.065) {
  const baseTime = 1798000000;
  return Array.from({ length: count }, (_, idx) => {
    const close = Number((startClose + idx * 0.00025).toFixed(5));
    return {
      time: baseTime + idx * 3600,
      open: Number((close - 0.0001).toFixed(5)),
      high: Number((close + 0.0002).toFixed(5)),
      low: Number((close - 0.0002).toFixed(5)),
      close,
      volume: 1000 + idx,
    };
  });
}

test('H1-DIR-01 WINDOW_CONFIG habilita H1:40 para math_basic_directional_movement_v1', () => {
  assert.equal(WINDOW_CONFIG.math_basic_directional_movement_v1.H1, 40);
});

test('H1-DIR-02 ClusterRouter MAYOR -> MacroDirectionCluster -> DirectionOrchestrator entrega macro H1', () => {
  const h1Candles = buildH1Candles(40);
  const engine = new DirectionalMovementEngineV1();
  const dirPred = engine.predict(h1Candles);
  assert.ok(dirPred, 'DirectionalMovementEngineV1 debe producir predicción con 40 velas H1');

  const fakeOk = { direction: 'ALCISTA' as const, confidence: 0.5, value: 0.5, metadata: {} };
  const mayorOut = EURUSD_ClusterRouter.route(
    {
      signalCount: 5,
      timeframe: 'H1',
      candles: h1Candles,
      predictions: {
        math_basic_directional_movement_v1: dirPred,
        math_basic_geometry_v1: {
          direction: 'ALCISTA',
          confidence: 0.5,
          value: 0.5,
          metadata: {
            trend_direction: 'ALCISTA',
            trend_phase: 'CONTINUACION',
            force_classification: 'MODERADA',
            force_score: 0.6,
          },
        },
        math_basic_market_structure_v2: fakeOk,
        math_basic_sr_v2: fakeOk,
        math_garch_volatility: fakeOk,
      },
    },
    'MAYOR',
  );

  assert.ok(mayorOut, 'EURUSD_ClusterRouter.route MAYOR debe devolver resultado');
  assert.ok(mayorOut.macro_direction, 'macro_direction debe generarse en nivel MAYOR');
  assert.equal(mayorOut.macro_direction.cluster_id, 'direction_cluster_h1');
  assert.equal(mayorOut.macro_direction.timeframe, 'H1');
  assert.equal(mayorOut.macro_direction.direction, 'BULL');

  const orchOut = DirectionOrchestrator.orchestrate({
    snapshotId: 'H1-TEST-1',
    macro: mayorOut.macro_direction,
    tactical: null,
    operational: null,
    micro: null,
  });

  assert.ok(orchOut.macro, 'DirectionOrchestrator debe exponer macro');
  assert.equal(orchOut.macro.direction, 'BULL');
  assert.ok(orchOut.macro.directional_strength.adx >= 0);

  const routed = EURUSD_OrquestadorRouter.route(
    {
      macro_direction: mayorOut.macro_direction,
      tactical_direction: {
        direction: 'BULL',
        directional_score: 0.4,
        is_direction_clear: true,
        directional_movement: { plus_di: 25, minus_di: 12 },
        directional_strength: { adx: 24, classification: 'NORMAL' },
        directional_persistence: { efficiency_ratio: 0.5, classification: 'NORMAL' },
        directional_exhaustion: { state: 'NORMAL' },
      },
      directional: {
        direction: 'BULL',
        directional_score: 0.5,
        is_direction_clear: true,
        directional_movement: { plus_di: 28, minus_di: 10 },
        directional_strength: { adx: 26, classification: 'STRONG' },
        directional_persistence: { efficiency_ratio: 0.65, classification: 'HIGH' },
        directional_exhaustion: { state: 'NORMAL' },
      },
    },
    'SCALPING',
    'TRENDING',
    0.8,
    1.0,
    0.2,
    4.5,
    0.8,
    null,
    null,
    null,
    null,
    null,
    'H1-TEST-2',
  );

  assert.ok(routed?.direction_state, 'EURUSD_OrquestadorRouter.route debe producir direction_state');
  assert.equal(routed.direction_state.macro?.direction, 'BULL');
  assert.equal(routed.direction_state.tactical?.direction, 'BULL');
  assert.equal(routed.direction_state.operational?.direction, 'BULL');
});

test('H1-DIR-03 DirectionOrchestrator devuelve macro: null si no se entrega macro_direction', () => {
  const out = DirectionOrchestrator.orchestrate({
    snapshotId: 'H1-TEST-NULL',
    tactical: null,
    operational: null,
    micro: null,
  });
  assert.equal(out.macro, null);
});
