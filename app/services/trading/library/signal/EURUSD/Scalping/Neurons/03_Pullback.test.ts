import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  evaluatePullback,
  resetPullbackOpportunityMemory,
  DEFAULT_CONFIG,
  type PullbackNeuronInput,
} from './03_Pullback';

type Dir = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
type Phase =
  | 'NONE'
  | 'PENDING'
  | 'DETECTED'
  | 'DEVELOPING'
  | 'AT_DESTINATION'
  | 'COMPLETED'
  | 'INVALIDATED'
  | 'EXPIRED';

interface Overrides {
  snapshotId?: string;
  eventId?: string;
  m5Exists?: boolean;
  m5Phase?: Phase;
  m5Trend?: 'ALCISTA' | 'BAJISTA';
  m5Candles?: number;
  m5Rejection?: boolean;
  m5BosWith?: boolean;
  m5ChochAgainst?: boolean;
  m5ContinuationRebreak?: boolean;
  m5ProtStatus?: 'INTACT' | 'BROKEN';
  m5DepthPct?: number;
  m5DestIdentified?: boolean;
  m15Exists?: boolean;
  m15Phase?: Phase;
  m15Trend?: 'ALCISTA' | 'BAJISTA';
  m15Null?: boolean;
  h1Dir?: Dir;
  m15Dir?: Dir;
  currentPrice?: number;
  spaceH1?: number | null;
  spaceM15?: number | null;
  spaceM5?: number | null;
  statusH1?: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  statusM15?: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  statusM5?: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  impulseReady?: boolean;
  impulseSide?: string;
  timing?: number;
  fakeout?: number;
  env?: 'clean' | 'noisy' | 'hostile';
  riskState?: string;
  dirOp?: 'BULL' | 'BEAR' | 'NEUTRAL' | null;
  dirMissing?: boolean;
  dirSnapshotId?: string;
  triggerSnapshotId?: string;
  m15RevDir?: 'NONE' | 'BULLISH' | 'BEARISH';
  m15RevPhase?: string;
}

function makePullbackCtx(
  exists: boolean,
  phase: Phase,
  trend: 'ALCISTA' | 'BAJISTA',
  o: Overrides,
  isM15 = false,
) {
  if (!exists) {
    return {
      status: 'NO_PULLBACK_DETECTED',
      pullback_detected: false,
      new_event_detected: false,
      event_active: false,
      event_resolved: false,
      pullback_event: {
        exists: false,
        event_id: 'NONE',
        phase: 'NONE',
        reason: 'NO_COUNTERTREND_MOVEMENT',
      },
      source_status: {
        geometry: 'VALID',
        trend_reference: 'VALID',
        support_resistance: 'AVAILABLE_WITH_LEVELS',
        market_structure: 'AVAILABLE',
        efficiency: 'AVAILABLE',
        kalman: 'AVAILABLE',
        momentum_inertia: 'AVAILABLE',
      },
    };
  }

  const bullish = trend === 'ALCISTA';
  const pbDir = bullish ? 'BAJISTA' : 'ALCISTA';
  const protStatus = isM15 ? 'INTACT' : (o.m5ProtStatus ?? 'INTACT');
  const destIdentified = o.m5DestIdentified ?? true;

  return {
    status: `PULLBACK_${phase}`,
    pullback_detected: phase !== 'PENDING',
    new_event_detected: false,
    event_active: !['COMPLETED', 'INVALIDATED', 'EXPIRED'].includes(phase),
    event_resolved: ['COMPLETED', 'INVALIDATED', 'EXPIRED'].includes(phase),
    pullback_event: {
      exists: true,
      event_id: isM15 ? 'M15:PB:1' : (o.eventId ?? 'M5:PB:1'),
      phase,
      trend_direction: trend,
      pullback_direction: pbDir,
      impulse: {
        origin_pivot_type: bullish ? 'CEILING' : 'FLOOR',
        origin_price: bullish ? 1.105 : 1.095,
        origin_timestamp: 1700000000,
        origin_index: 10,
        start_price: 1.1,
        start_timestamp: 1699999000,
        impulse_range: 0.005,
        impulse_range_pips: 50,
      },
      origin_zone: {
        availability: 'NOT_IDENTIFIED',
        zone_ref: 'NONE',
        type: 'NONE',
        lower: null,
        upper: null,
        price: null,
      },
      retracement: {
        current_extreme_price: bullish ? 1.1025 : 1.0975,
        current_extreme_timestamp: 1700000600,
        depth_price: 0.0025,
        depth_pips: 25,
        depth_atr: 1.5,
        depth_percent_of_impulse: isM15 ? 50 : (o.m5DepthPct ?? 50),
      },
      destination_zone: destIdentified
        ? {
            availability: 'IDENTIFIED',
            zone_ref: 'Z1',
            type: bullish ? 'SUPPORT' : 'RESISTANCE',
            lower: bullish ? 1.102 : 1.097,
            upper: bullish ? 1.103 : 1.098,
            price: bullish ? 1.1025 : 1.0975,
            distance_pips: 0,
            interaction: (o.m5Rejection ?? true) ? 'REJECTED' : 'TOUCHED',
          }
        : {
            availability: 'NOT_IDENTIFIED',
            zone_ref: 'NONE',
            type: 'NONE',
            lower: null,
            upper: null,
            price: null,
            distance_pips: null,
            interaction: 'NOT_APPLICABLE',
          },
      protected_level: {
        type: bullish ? 'HL' : 'LH',
        price: bullish ? 1.1005 : 1.0995,
        status: protStatus,
        break_timestamp: protStatus === 'BROKEN' ? 1700000900 : null,
      },
      first_detected_at: 1700000300,
      last_updated_at: 1700000600,
      candles_tracked: isM15 ? 2 : (o.m5Candles ?? 3),
      evidence: {
        geometry: {
          impulse_identified: true,
          countertrend_movement_identified: true,
          confirmed_corrective_pivot_identified: true,
          continuation_rebreak: isM15 ? false : (o.m5ContinuationRebreak ?? phase === 'COMPLETED'),
        },
        destination: {
          zone_identified: destIdentified,
          zone_interaction: destIdentified,
          rejection: isM15 ? true : (o.m5Rejection ?? true),
        },
        structure: {
          protected_level_intact: protStatus === 'INTACT',
          choch_against_trend: isM15 ? false : (o.m5ChochAgainst ?? false),
          bos_with_trend: isM15 ? false : (o.m5BosWith ?? false),
        },
        efficiency: {
          availability: 'AVAILABLE',
          efficiency_ratio: 0.62,
          directional_consistency_score: 0.7,
          trend_quality_index: 0.68,
        },
        kalman: {
          availability: 'AVAILABLE',
          velocity: bullish ? 0.0002 : -0.0002,
          acceleration: 0.00001,
        },
        momentum_inertia: {
          availability: 'AVAILABLE',
          inertia_strength_score: 0.74,
          velocity_pips_per_bar: 4.5,
          max_pullback_pct: 50,
          is_quality_impulse: true,
          is_degraded: false,
        },
      },
      invalidation_reason: phase === 'INVALIDATED' ? 'PROTECTED_LEVEL_BROKEN' : 'NONE',
      resolution_reason: 'ok',
    },
    source_status: {
      geometry: 'VALID',
      trend_reference: 'VALID',
      support_resistance: destIdentified ? 'AVAILABLE_WITH_LEVELS' : 'AVAILABLE_EMPTY',
      market_structure: 'AVAILABLE',
      efficiency: 'AVAILABLE',
      kalman: 'AVAILABLE',
      momentum_inertia: 'AVAILABLE',
    },
  };
}

function makeInput(o: Overrides = {}): PullbackNeuronInput {
  const sid = o.snapshotId ?? 'S1';
  const m5Trend = o.m5Trend ?? 'ALCISTA';
  const m5Exists = o.m5Exists ?? true;
  const m5Phase = o.m5Phase ?? 'COMPLETED';
  const m15Exists = o.m15Exists ?? false;
  const m15Phase = o.m15Phase ?? 'DEVELOPING';
  const m15Trend = o.m15Trend ?? m5Trend;
  const sideDefault = m5Trend === 'ALCISTA' ? 'BULL' : 'BEAR';

  const tactical = o.m15Null ? null : makePullbackCtx(m15Exists, m15Phase, m15Trend, o, true);
  const operational = makePullbackCtx(m5Exists, m5Phase, m5Trend, o, false);

  return {
    pullback_state: {
      snapshotId: sid,
      tactical,
      operational,
      relation: {
        label: m5Exists && m15Exists ? 'M5_PRIMERO' : m5Exists ? 'SOLO_M5' : 'SIN_PULLBACK',
      },
    },
    trend_state: {
      macro_h1: { macro_trend_direction: o.h1Dir ?? 'LATERAL' },
      tactical_m15: { trend_direction: o.m15Dir ?? 'LATERAL' },
      operational_m5: { current_price: o.currentPrice ?? 1.1032 },
    },
    structure_state: {
      snapshotId: sid,
      macro: {
        macro_upside_structural_space_pips: o.spaceH1 !== undefined ? o.spaceH1 : 22,
        macro_downside_structural_space_pips: o.spaceH1 !== undefined ? o.spaceH1 : 22,
        macro_upside_space_status: o.statusH1 ?? 'MEASURED',
        macro_downside_space_status: o.statusH1 ?? 'MEASURED',
      },
      tactical: {
        tactical_upside_structural_space_pips: o.spaceM15 !== undefined ? o.spaceM15 : 16,
        tactical_downside_structural_space_pips: o.spaceM15 !== undefined ? o.spaceM15 : 16,
        tactical_upside_space_status: o.statusM15 ?? 'MEASURED',
        tactical_downside_space_status: o.statusM15 ?? 'MEASURED',
      },
      operational: {
        operational_upside_structural_space_pips: o.spaceM5 !== undefined ? o.spaceM5 : 12,
        operational_downside_structural_space_pips: o.spaceM5 !== undefined ? o.spaceM5 : 12,
        operational_upside_space_status: o.statusM5 ?? 'MEASURED',
        operational_downside_space_status: o.statusM5 ?? 'MEASURED',
      },
    },
    trigger_state: {
      snapshotId: o.triggerSnapshotId ?? sid,
      impulse: {
        is_impulse_ready: o.impulseReady ?? true,
        impulse_side: o.impulseSide ?? sideDefault,
      },
      entryPrecision: {
        execution_timing_score: o.timing ?? 0.72,
        entry_quality_score: 0.76,
      },
      microstructure: {
        fakeout_probability: o.fakeout ?? 0.2,
        liquidity_trap_risk: 0.2,
        manipulation_risk: 0.2,
      },
    },
    risk_state: {
      environment_state: o.env ?? 'clean',
      risk_state: o.riskState ?? 'NORMAL',
    },
    direction_state: o.dirMissing
      ? undefined
      : {
          snapshotId: o.dirSnapshotId ?? sid,
          operational: { direction: o.dirOp ?? sideDefault },
        },
    reversion_state: o.m15RevDir
      ? {
          snapshotId: sid,
          tactical: {
            reversalEvent: {
              direction: o.m15RevDir,
              phase: o.m15RevPhase ?? 'DEVELOPING',
            },
          },
        }
      : undefined,
  };
}

beforeEach(() => {
  resetPullbackOpportunityMemory();
});

test('P1 H1 y M15 en LATERAL NO bloquean a M5 COMPLETED ALCISTA -> ENTRY_FOUND BUY', () => {
  const res = evaluatePullback(makeInput({ h1Dir: 'LATERAL', m15Dir: 'LATERAL', m5Phase: 'COMPLETED', m5Trend: 'ALCISTA' }));
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'PULLBACK_COMPLETADO');
  assert.equal(res.entry?.direction, 'BUY');
  assert.equal(res.entry?.motivo, 'PULLBACK_COMPLETED');
  assert.equal(res.entry?.context.h1_relation, 'SIN_DIRECCION');
  assert.equal(res.entry?.context.m15_trend_relation, 'SIN_DIRECCION');
  assert.equal(res.entry?.k2_references.invalidation_price, 1.1005);
  assert.equal(res.entry?.k2_references.pullback_ratio, 0.5);
});

test('P2 H1 en CONTRA no bloquea si M15 es LATERAL; M15 direccional en CONTRA sí bloquea con M15_TREND_AGAINST', () => {
  const res = evaluatePullback(makeInput({ h1Dir: 'ALCISTA', m15Dir: 'LATERAL', m5Trend: 'BAJISTA', m5Phase: 'COMPLETED' }));
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.direction, 'SELL');
  assert.equal(res.entry?.context.h1_relation, 'CONTRA');
  assert.equal(res.entry?.context.m15_trend_relation, 'SIN_DIRECCION');
  assert.equal(res.entry?.k2_references.invalidation_price, 1.0995);

  const blocked = evaluatePullback(makeInput({ h1Dir: 'ALCISTA', m15Dir: 'ALCISTA', m5Trend: 'BAJISTA', m5Phase: 'COMPLETED' }));
  assert.equal(blocked.status, 'NOT_APPLICABLE');
  assert.equal(blocked.not_applicable_reason, 'M15_TREND_AGAINST');
});

test('P3 Muro cercano H1/M15/M5 informa en FREE_SPACE y delega decisión geométrica a K2 (sin NO_SPACE_FOR_SCALP)', () => {
  const h1Near = evaluatePullback(makeInput({ m5Phase: 'COMPLETED', spaceH1: 2.5, spaceM15: 8, spaceM5: 1.2 }));
  assert.equal(h1Near.status, 'ENTRY_FOUND');
  assert.equal(h1Near.entry?.k2_references.limiting_wall_context, 'H1');
  assert.equal(h1Near.entry?.k2_references.free_space_pips, 2.5);
  const spaceCheck = h1Near.checks.find(c => c.id === 'FREE_SPACE');
  assert.equal(spaceCheck?.passed, null);
});

test('P4 NO_OBSTACLE_DETECTED en los tres niveles permite entrada sin error de falta de datos', () => {
  const res = evaluatePullback(
    makeInput({
      spaceH1: null,
      spaceM15: null,
      spaceM5: null,
      statusH1: 'NO_OBSTACLE_DETECTED',
      statusM15: 'NO_OBSTACLE_DETECTED',
      statusM5: 'NO_OBSTACLE_DETECTED',
    }),
  );
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.entry?.k2_references.free_space_pips, null);
});

test('P5 SR_DATA_MISSING o estado/distancia incoherentes devuelven MISSING_CRITICAL_METADATA', () => {
  const res = evaluatePullback(
    makeInput({
      spaceH1: null,
      spaceM15: null,
      spaceM5: null,
      statusH1: 'SR_DATA_MISSING',
      statusM15: 'SR_DATA_MISSING',
      statusM5: 'SR_DATA_MISSING',
    }),
  );
  assert.equal(res.status, 'NOT_APPLICABLE');
  assert.equal(res.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('P6 AT_DESTINATION con rechazo en zona y edad válida -> ENTRY_FOUND PULLBACK_AT_DESTINATION', () => {
  const res = evaluatePullback(makeInput({ m5Phase: 'AT_DESTINATION', m5Rejection: true, m5Candles: 4 }));
  assert.equal(res.status, 'ENTRY_FOUND');
  assert.equal(res.verdict, 'PULLBACK_EN_ZONA');
  assert.equal(res.entry?.motivo, 'PULLBACK_AT_DESTINATION');
});

test('P7 AT_DESTINATION sin rechazo ni BOS a favor -> SEEKING_ENTRY PULLBACK_THESIS', () => {
  const res = evaluatePullback(makeInput({ m5Phase: 'AT_DESTINATION', m5Rejection: false, m5BosWith: false }));
  assert.equal(res.status, 'SEEKING_ENTRY');
  assert.ok(res.waiting_for.includes('PULLBACK_THESIS'));
});

test('P8 AT_DESTINATION viejo (> maxEventAgeCandlesEarly) -> EVENT_STALE; COMPLETED viejo sigue válido', () => {
  const stale = evaluatePullback(makeInput({ m5Phase: 'AT_DESTINATION', m5Candles: DEFAULT_CONFIG.maxEventAgeCandlesEarly + 1 }));
  assert.equal(stale.status, 'NOT_APPLICABLE');
  assert.equal(stale.not_applicable_reason, 'EVENT_STALE');

  const comp = evaluatePullback(makeInput({ eventId: 'M5:PB:OLD', m5Phase: 'COMPLETED', m5Candles: DEFAULT_CONFIG.maxEventAgeCandlesEarly + 5 }));
  assert.equal(comp.status, 'ENTRY_FOUND');
});

test('P9 PENDING / DETECTED / DEVELOPING -> SEEKING_ENTRY PULLBACK_REACTION_OR_COMPLETION', () => {
  for (const ph of ['PENDING', 'DETECTED', 'DEVELOPING'] as const) {
    const res = evaluatePullback(makeInput({ m5Phase: ph }));
    assert.equal(res.status, 'SEEKING_ENTRY');
    assert.equal(res.verdict, 'PULLBACK_EN_DESARROLLO');
    assert.deepEqual(res.waiting_for, ['PULLBACK_REACTION_OR_COMPLETION']);
  }
});

test('P10 INVALIDATED -> PULLBACK_FAILED; EXPIRED -> PULLBACK_FADED; CHoCH en contra -> CHOCH_AGAINST_TREND', () => {
  const inv = evaluatePullback(makeInput({ m5Phase: 'INVALIDATED' }));
  assert.equal(inv.not_applicable_reason, 'PULLBACK_FAILED');
  assert.equal(inv.verdict, 'PULLBACK_FALLIDO');

  const exp = evaluatePullback(makeInput({ m5Phase: 'EXPIRED' }));
  assert.equal(exp.not_applicable_reason, 'PULLBACK_FADED');
  assert.equal(exp.verdict, 'PULLBACK_EXPIRADO');

  const choch = evaluatePullback(makeInput({ m5Phase: 'AT_DESTINATION', m5ChochAgainst: true }));
  assert.equal(choch.not_applicable_reason, 'CHOCH_AGAINST_TREND');
});

test('P11 Riesgo hostil / SYSTEMIC_RISK_ELEVATED ya NO bloquea (solo informativo) y seeking_direction sigue fase M15', () => {
  // M15 BAJISTA en DEVELOPING está corrigiendo ALCISTA -> espera reacción BUY mientras corrige
  const waitM5Dev = evaluatePullback(makeInput({ m5Exists: false, m15Exists: true, m15Phase: 'DEVELOPING', m15Trend: 'BAJISTA' }));
  assert.equal(waitM5Dev.status, 'SEEKING_ENTRY');
  assert.equal(waitM5Dev.verdict, 'SOLO_M15_ESPERANDO_M5');
  assert.equal(waitM5Dev.seeking_direction, 'BUY');

  // M15 BAJISTA en AT_DESTINATION o COMPLETED espera reanudación bajista -> SELL
  const waitM5Dest = evaluatePullback(makeInput({ m5Exists: false, m15Exists: true, m15Phase: 'AT_DESTINATION', m15Trend: 'BAJISTA' }));
  assert.equal(waitM5Dest.status, 'SEEKING_ENTRY');
  assert.equal(waitM5Dest.seeking_direction, 'SELL');

  const hostileM15 = evaluatePullback(
    makeInput({ m5Exists: false, m15Exists: true, m15Phase: 'DEVELOPING', env: 'hostile' }),
  );
  assert.equal(hostileM15.status, 'SEEKING_ENTRY');
  assert.equal(hostileM15.verdict, 'SOLO_M15_ESPERANDO_M5');
  assert.ok(hostileM15.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
  assert.equal(hostileM15.checks.find((c) => c.id === 'RISK_ENVIRONMENT')?.passed, null);

  const systemic = evaluatePullback(makeInput({ riskState: 'SYSTEMIC_RISK_ELEVATED' }));
  assert.equal(systemic.status, 'ENTRY_FOUND');
  assert.ok(systemic.warnings.includes('RISK_ENVIRONMENT_HOSTILE'));
});

test('P12 direction_state ausente NO bloquea (manda Trigger); snapshotId distinto rechaza; M15 null avisa sin bloquear', () => {
  const m15Null = evaluatePullback(makeInput({ m15Null: true }));
  assert.equal(m15Null.status, 'ENTRY_FOUND');
  assert.ok(m15Null.warnings.includes('PULLBACK_M15_UNAVAILABLE'));

  const noDir = evaluatePullback(makeInput({ dirMissing: true, eventId: 'M5:PB:2' }));
  assert.equal(noDir.status, 'ENTRY_FOUND');
  assert.ok(!noDir.waiting_for.includes('DIRECTION_ALIGNMENT'));

  const mismatch = evaluatePullback(makeInput({ triggerSnapshotId: 'OTHER', eventId: 'M5:PB:3' }));
  assert.equal(mismatch.status, 'NOT_APPLICABLE');
  assert.equal(mismatch.not_applicable_reason, 'MISSING_CRITICAL_METADATA');
});

test('P13 Memoria post-COMPLETED: conserva evento 1-2 velas si faltaba gatillo y dispara al consolidar; no reabre tras cierre', () => {
  // Vela 1: clúster emite COMPLETED pero gatillo aún no listo → SEEKING_ENTRY (guarda en memoria)
  const r1 = evaluatePullback(makeInput({ snapshotId: 'S1', eventId: 'M5:PB:MEM', m5Phase: 'COMPLETED', impulseReady: false }));
  assert.equal(r1.status, 'SEEKING_ENTRY');
  assert.ok(r1.waiting_for.includes('TRIGGER_CONFIRMATION'));

  // Vela 2: clúster ya dejó de enviar el evento (NO_PULLBACK_DETECTED), pero gatillo consolida → ENTRY_FOUND
  const r2 = evaluatePullback(makeInput({ snapshotId: 'S2', m5Exists: false, impulseReady: true }));
  assert.equal(r2.status, 'ENTRY_FOUND');
  assert.equal(r2.entry?.motivo, 'PULLBACK_COMPLETED');
  assert.equal(r2.entry?.event.event_id, 'M5:PB:MEM');

  // Vela 3: aunque se repitiera o no hubiera evento, ya no reabre la misma oportunidad
  const r3 = evaluatePullback(makeInput({ snapshotId: 'S3', eventId: 'M5:PB:MEM', m5Phase: 'COMPLETED', impulseReady: true }));
  assert.equal(r3.status, 'NOT_APPLICABLE');
  assert.equal(r3.not_applicable_reason, 'NO_PULLBACK_EVENT');
});

test('P14 Memoria post-COMPLETED expira tras 2 velas sin gatillo y NO dispara si el precio rompió protected_level', () => {
  // Caso A: expira tras 2 velas nuevas (S2 y S3 esperan, S4 ya venció)
  const a1 = evaluatePullback(makeInput({ snapshotId: 'S1', eventId: 'M5:PB:EXP', m5Phase: 'COMPLETED', impulseReady: false }));
  assert.equal(a1.status, 'SEEKING_ENTRY');
  const a2 = evaluatePullback(makeInput({ snapshotId: 'S2', m5Exists: false, impulseReady: false }));
  assert.equal(a2.status, 'SEEKING_ENTRY');
  const a3 = evaluatePullback(makeInput({ snapshotId: 'S3', m5Exists: false, impulseReady: false }));
  assert.equal(a3.status, 'SEEKING_ENTRY');
  const a4 = evaluatePullback(makeInput({ snapshotId: 'S4', m5Exists: false, impulseReady: true }));
  assert.equal(a4.status, 'NOT_APPLICABLE');
  assert.equal(a4.not_applicable_reason, 'NO_PULLBACK_EVENT');

  // Caso B: ruptura de protected_level (HL = 1.1005) en vela 2 invalida la memoria aunque haya gatillo
  resetPullbackOpportunityMemory();
  const b1 = evaluatePullback(makeInput({ snapshotId: 'S10', eventId: 'M5:PB:BRK', m5Phase: 'COMPLETED', impulseReady: false }));
  assert.equal(b1.status, 'SEEKING_ENTRY');
  const b2 = evaluatePullback(makeInput({ snapshotId: 'S11', m5Exists: false, currentPrice: 1.0998, impulseReady: true }));
  assert.equal(b2.status, 'NOT_APPLICABLE');
  assert.equal(b2.not_applicable_reason, 'PROTECTED_LEVEL_BROKEN');
});

test('P15 AT_DESTINATION durante varias velas NO gasta memoria y NO bloquea el COMPLETED posterior del mismo event_id', () => {
  const e1 = evaluatePullback(makeInput({ snapshotId: 'S1', eventId: 'M5:PB:CONT', m5Phase: 'AT_DESTINATION', m5Rejection: false, m5BosWith: false }));
  assert.equal(e1.status, 'SEEKING_ENTRY');
  const e2 = evaluatePullback(makeInput({ snapshotId: 'S2', eventId: 'M5:PB:CONT', m5Phase: 'AT_DESTINATION', m5Rejection: true, impulseReady: true }));
  assert.equal(e2.status, 'ENTRY_FOUND');
  assert.equal(e2.entry?.motivo, 'PULLBACK_AT_DESTINATION');

  // En vela 3 el mismo evento pasa a COMPLETED sin gatillo, y en vela 4 consolida desde memoria
  const e3 = evaluatePullback(makeInput({ snapshotId: 'S3', eventId: 'M5:PB:CONT', m5Phase: 'COMPLETED', impulseReady: false }));
  assert.equal(e3.status, 'SEEKING_ENTRY');
  const e4 = evaluatePullback(makeInput({ snapshotId: 'S4', m5Exists: false, impulseReady: true }));
  assert.equal(e4.status, 'ENTRY_FOUND');
  assert.equal(e4.entry?.motivo, 'PULLBACK_COMPLETED');
});

test('P16 m15_event_relation usa pullbackDirection durante DEVELOPING y trendDirection en AT_DESTINATION/COMPLETED', () => {
  // M15 ALCISTA en DEVELOPING (pullback BAJISTA) + M5 BAJISTA COMPLETED (con M15 LATERAL) -> MISMA_DIRECCION con movimiento activo M15
  const devMatch = evaluatePullback(
    makeInput({
      eventId: 'M5:PB:P16A',
      m5Trend: 'BAJISTA',
      m5Phase: 'COMPLETED',
      m15Exists: true,
      m15Trend: 'ALCISTA',
      m15Phase: 'DEVELOPING',
      m15Dir: 'LATERAL',
    }),
  );
  assert.equal(devMatch.status, 'ENTRY_FOUND');
  assert.equal(devMatch.entry?.context.m15_event_relation, 'MISMA_DIRECCION');

  // M15 ALCISTA en AT_DESTINATION (esperando rebote ALCISTA) + M5 ALCISTA COMPLETED -> MISMA_DIRECCION
  const destMatch = evaluatePullback(
    makeInput({
      eventId: 'M5:PB:P16B',
      m5Trend: 'ALCISTA',
      m5Phase: 'COMPLETED',
      m15Exists: true,
      m15Trend: 'ALCISTA',
      m15Phase: 'AT_DESTINATION',
      m15Dir: 'ALCISTA',
    }),
  );
  assert.equal(destMatch.status, 'ENTRY_FOUND');
  assert.equal(destMatch.entry?.context.m15_event_relation, 'MISMA_DIRECCION');
});

test('P17 Protección M15: reversión M15 activa en contra -> M15_REVERSAL_AGAINST; pullback M15 DEVELOPING exige M5 COMPLETED', () => {
  // 1) Reversión M15 BEARISH activa bloquea pullback ALCISTA M5 y limpia memoria
  const revBlocked = evaluatePullback(
    makeInput({
      snapshotId: 'R1',
      m5Trend: 'ALCISTA',
      m5Phase: 'COMPLETED',
      m15RevDir: 'BEARISH',
      m15RevPhase: 'DEVELOPING',
    }),
  );
  assert.equal(revBlocked.status, 'NOT_APPLICABLE');
  assert.equal(revBlocked.not_applicable_reason, 'M15_REVERSAL_AGAINST');

  // 2) Reversión M15 BULLISH a favor NO bloquea pullback ALCISTA M5
  const revAligned = evaluatePullback(
    makeInput({
      snapshotId: 'R2',
      eventId: 'M5:PB:ALN',
      m5Trend: 'ALCISTA',
      m5Phase: 'COMPLETED',
      m15RevDir: 'BULLISH',
      m15RevPhase: 'CONFIRMED',
    }),
  );
  assert.equal(revAligned.status, 'ENTRY_FOUND');

  // 3) Pullback M15 BAJISTA en DEVELOPING (corrigiendo ALCISTA) frena entrada temprana AT_DESTINATION SELL,
  // pero sí autoriza COMPLETED SELL con aviso M15_PULLBACK_COUNTER_DEVELOPING
  const earlyBlocked = evaluatePullback(
    makeInput({
      snapshotId: 'R3',
      eventId: 'M5:PB:GUARD',
      m5Trend: 'BAJISTA',
      m5Phase: 'AT_DESTINATION',
      m5Rejection: true,
      m15Exists: true,
      m15Trend: 'BAJISTA',
      m15Phase: 'DEVELOPING',
      m15Dir: 'BAJISTA',
    }),
  );
  assert.equal(earlyBlocked.status, 'SEEKING_ENTRY');
  assert.ok(earlyBlocked.waiting_for.includes('PULLBACK_THESIS'));

  const completedAllowed = evaluatePullback(
    makeInput({
      snapshotId: 'R4',
      eventId: 'M5:PB:GUARD',
      m5Trend: 'BAJISTA',
      m5Phase: 'COMPLETED',
      m15Exists: true,
      m15Trend: 'BAJISTA',
      m15Phase: 'DEVELOPING',
      m15Dir: 'BAJISTA',
    }),
  );
  assert.equal(completedAllowed.status, 'ENTRY_FOUND');
  assert.ok(completedAllowed.warnings.includes('M15_PULLBACK_COUNTER_DEVELOPING'));
});

test('P18 Regresión 2026-12-08: M15 BAJISTA bloquea pullback/solo-M15 BUY y profundidad >= 100% invalida evento', () => {
  const counterM5 = evaluatePullback(
    makeInput({ m5Trend: 'ALCISTA', m5Phase: 'AT_DESTINATION', m15Dir: 'BAJISTA' }),
  );
  assert.equal(counterM5.status, 'NOT_APPLICABLE');
  assert.equal(counterM5.not_applicable_reason, 'M15_TREND_AGAINST');

  const counterSoloM15 = evaluatePullback(
    makeInput({ m5Exists: false, m15Exists: true, m15Phase: 'DETECTED', m15Trend: 'BAJISTA', m15Dir: 'BAJISTA' }),
  );
  assert.equal(counterSoloM15.status, 'NOT_APPLICABLE');
  assert.equal(counterSoloM15.not_applicable_reason, 'M15_TREND_AGAINST');

  const overRetraced = evaluatePullback(
    makeInput({ m5Trend: 'ALCISTA', m5Phase: 'AT_DESTINATION', m15Dir: 'LATERAL', m5DepthPct: 134.88 }),
  );
  assert.equal(overRetraced.status, 'NOT_APPLICABLE');
  assert.equal(overRetraced.not_applicable_reason, 'PULLBACK_FAILED');
});
