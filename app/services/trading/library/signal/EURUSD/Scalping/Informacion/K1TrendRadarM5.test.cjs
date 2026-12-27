const test = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluateK1TrendRadarM5,
} = require('../dist/K1TrendRadarM5.js');

const response = (value, interpretation = 'FAVORABLE', metadata = null) => ({
  value,
  interpretation,
  metadata,
});

function makeBaseSnapshot() {
  const geo01 = response('HAY_ESPACIO_SUFICIENTE', 'FAVORABLE', {
    real_space_pips: 9,
    real_space_atr: 1.2,
    wall_strength: 0.4,
    wall_type: 'PIVOTE',
    wall_status: 'ACTIVE',
    entry_precision_pips: 1.1,
    spread_pips: 0.8,
    zone_width_pips: 0.5,
    is_fallback: false,
  });
  const geo02 = response(0.75, 'FAVORABLE', {
    barrier_quality_factor: 0.75,
    real_space_pips: 9,
    real_space_atr: 1.2,
    immediate_barrier_type: 'PIVOTE',
  });
  const geo03 = response(0.82, 'FAVORABLE', {
    tp1_rr: 1.5,
    tp2_rr: 2,
    tp3_rr: 2.5,
    tp1_wall_rf: 0.7,
    tp2_wall_rf: 0.6,
    tp3_wall_rf: 0.5,
    tp1_is_magnet: true,
    tp2_is_magnet: false,
    tp3_is_magnet: false,
  });
  const geo04 = response(0.8, 'FAVORABLE', {
    base_score: 0.75,
    adjusted_score: 0.8,
    sl_final_pips: 5,
    sl_structural_pips: 4.5,
    sl_broker_real_pips: 5,
    sl_volatilidad_pips: 4.8,
    was_bumped: false,
    atr_prop_score: 0.8,
    tp1_score: 0.7,
    sl_inside_sr_zone: false,
    sweep_near_sl: false,
    nearest_protecting_level: null,
    macro_wall_hardness: 0.4,
    volatility_z: 0.2,
    atr_ratio: 1.1,
    market_regime: 'TRENDING',
    tactical_reversal_risk: 0.2,
    sl_recommendation: 'KEEP_AS_IS',
  });

  return {
    N_DIR_01: response('BULLISH', 'FAVORABLE', {
      movement_direction: 'BULLISH',
      movement_strength: 'FUERTE',
      force_potential: 'ALTO',
      trigger_timing: 'ÓPTIMO',
      movement_strength_score: 0.9,
      regime_multiplier: 1,
    }),
    N_DIR_02: response('UNION_FRESCA', 'FAVORABLE', {
      union_state: 'UNION_FRESCA',
      union_direction: 'BULLISH',
      m15_force: 0.8,
      h1_force: 0.7,
      direction_acceleration: 0.2,
      direction_continuity: 0.8,
      direction_conflict: 0.1,
      has_recent_aligned_event: true,
      entry_quality_grade: 'A',
      quality_reason: 'aligned',
    }),
    N_TREND_01: response('CONFLUENCIA_TOTAL', 'FAVORABLE', {
      state: 'CONFLUENCIA_TOTAL',
      trend_state: 'TRENDING',
      m5_direction: 'BULLISH',
      m15_direction: 'BULLISH',
      h1_direction: 'BULLISH',
      is_pullback: false,
      is_range: false,
      mss_confirmed: true,
      mss_type: 'BOS',
      is_exhausted: false,
    }),
    N_KIN_01: response(1.4, 'FAVORABLE', {
      impact_type: 'PORRA_INSTITUCIONAL',
      inferred_from_numeric: false,
      consistency_checked: true,
    }),
    N_KIN_02: response(0.82, 'FAVORABLE', {
      components: {
        trigger_quality: 0.8,
        entry_precision: 0.8,
        timing: 0.8,
        snr: 0.8,
        flow: 0.8,
      },
    }),
    N_VOL_01: response('CONFIRMACION_FUERTE', 'FAVORABLE', {
      volume_ratio: 2.1,
      volume_current: 210,
      volume_avg_20: 100,
      is_churn: false,
      is_divergence: false,
      candle_body_ratio: 0.7,
      signal: 'CONFIRMACION_FUERTE',
      fakeout_probability: 0.1,
      is_fakeout_risk: false,
      is_prev_candle_divergence: false,
      manipulation_risk: 0.1,
      liquidity_trap_risk: 0.1,
    }),
    N_RISK_01: response(0.2, 'FAVORABLE', {
      market_toxicity: 0.1,
      liquidity_rejection_risk: 0.1,
      trap_risk: 0.2,
    }),
    N_LIQ_01: response(0.75, 'FAVORABLE', null),
    N_REV_01: response('NINGUNO', 'NEUTRAL', {
      event_type: 'NONE',
      direction: null,
      event_price_level: null,
      event_distance_pips: null,
      event_distance_atr: null,
      event_bars_ago: null,
      event_strength: null,
      event_strength_score: 0,
      mss_confirms: false,
      volume_confirms: false,
      event_memory_status: null,
      trend_exhaustion: 'LOW',
      tactical_reversal_risk: 0.1,
      cycle_turning_score: 0.1,
      is_new_transition: false,
      raw_event_type: 'NONE',
    }),
    N_MEM_01: response('MEMORIA_LIMPIA', 'FAVORABLE', {
      active_events_count: 0,
      bullish_events_count: 0,
      bearish_events_count: 0,
      has_conflict: false,
      newest_event_bars_ago: null,
      newest_event_type: null,
      memory_state: 'CLEAN',
    }),
    N_REV_SETUP_01: response('NINGUNO', 'NEUTRAL', {
      sequence_steps: {
        sweep: false,
        choch: false,
        volume: false,
        htf: false,
        price_location: false,
      },
      steps_confirmed: 0,
      max_steps: 5,
      sweep_event_type: 'NONE',
      sweep_direction: 'NONE',
      sweep_strength: 0,
      sweep_bars_ago: 0,
      choch_event_type: 'NONE',
      choch_direction: 'NONE',
      choch_strength: 0,
      choch_bars_ago: 0,
      setup_direction: 'BEARISH',
      volume_confirmed: false,
      volume_reason: 'none',
      htf_aligned: false,
      htf_reason: 'none',
      price_location_favorable: false,
      price_location_reason: 'none',
      regime: null,
      sovereign_direction: 'BULLISH',
    }),
    N_CYC_01: response(0.85, 'FAVORABLE', null),
    N_CYC_02: response(0.2, 'FAVORABLE', {
      cycle_turning_score: 0.1,
      climax_probability: 0.1,
      fatigue_state: 'LOW',
    }),
    N_CYC_03: response(0.2, 'FAVORABLE', null),
    N_CYC_04: response('DISCOUNT', 'FAVORABLE', null),
    N_EQH_01: response('NINGUNO', 'NOT_AVAILABLE', null),
    N_TOUCH_01: response('SIN_NIVEL_CERCANO', 'NOT_AVAILABLE', null),
    N_GEO_01: geo01,
    N_GEO_02: geo02,
    N_GEO_03: geo03,
    N_GEO_04: geo04,
  };
}

function makeHighConvictionBearishInitiation(snapshot) {
  snapshot.N_TREND_01 = response('AGOTAMIENTO_M5', 'ADVERSE', {
    state: 'AGOTAMIENTO_M5',
    trend_state: 'TERMINAL',
    m5_direction: 'BULLISH',
    m15_direction: 'NEUTRAL',
    h1_direction: 'NEUTRAL',
    is_pullback: false,
    is_range: false,
    mss_confirmed: true,
    mss_type: 'CHoCH',
    is_exhausted: true,
  });
  snapshot.N_CYC_02 = response(0.8, 'ADVERSE', {
    cycle_turning_score: 0.8,
    climax_probability: 0.8,
    fatigue_state: 'HIGH',
  });
  snapshot.N_CYC_04 = response('PREMIUM', 'FAVORABLE', null);
  snapshot.N_KIN_02 = response(0.82, 'FAVORABLE', {});
  snapshot.N_VOL_01 = response('CONFIRMACION_FUERTE', 'FAVORABLE', {
    volume_ratio: 2.1,
    volume_current: 210,
    volume_avg_20: 100,
    is_churn: false,
    is_divergence: false,
    candle_body_ratio: 0.7,
    signal: 'CONFIRMACION_FUERTE',
    fakeout_probability: 0.1,
    is_fakeout_risk: false,
    is_prev_candle_divergence: false,
    manipulation_risk: 0.1,
    liquidity_trap_risk: 0.1,
  });
  snapshot.N_REV_01 = response('REVERSION', 'FAVORABLE', {
    event_type: 'CHOCH_BEARISH',
    direction: 'BEARISH',
    event_price_level: 1.08,
    event_distance_pips: 0.5,
    event_distance_atr: 0.1,
    event_bars_ago: 1,
    event_strength: 'FUERTE',
    event_strength_score: 0.9,
    mss_confirms: true,
    volume_confirms: true,
    event_memory_status: 'ACTIVE',
    trend_exhaustion: 'HIGH',
    tactical_reversal_risk: 0.1,
    cycle_turning_score: 0.9,
    is_new_transition: true,
    raw_event_type: 'CHOCH_BEARISH',
  });
  snapshot.N_MEM_01 = response('MEMORIA_ACTIVA', 'NEUTRAL', {
    active_events_count: 3,
    bullish_events_count: 1,
    bearish_events_count: 2,
    has_conflict: false,
    newest_event_bars_ago: 1,
    newest_event_type: 'CHOCH_BEARISH',
    memory_state: 'ACTIVE',
  });
  snapshot.N_REV_SETUP_01 = response('HIGH_CONVICTION_REVERSAL', 'FAVORABLE', {
    sequence_steps: {
      sweep: true,
      choch: true,
      volume: true,
      htf: true,
      price_location: true,
    },
    steps_confirmed: 5,
    max_steps: 5,
    sweep_event_type: 'EQH_SWEPT_VALIDO',
    sweep_direction: 'BEARISH',
    sweep_strength: 0.8,
    sweep_bars_ago: 2,
    choch_event_type: 'CHOCH_BEARISH',
    choch_direction: 'BEARISH',
    choch_strength: 0.8,
    choch_bars_ago: 1,
    setup_direction: 'BEARISH',
    volume_confirmed: true,
    volume_reason: 'strong',
    htf_aligned: true,
    htf_reason: 'neutral_allowed',
    price_location_favorable: true,
    price_location_reason: 'premium',
    regime: 'TRANSITION',
    sovereign_direction: 'BULLISH',
  });
}

test('continuación directa: candidato BUY aunque EQH/TOUCH no estén disponibles', () => {
  const snapshot = makeBaseSnapshot();
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.equal(result.proposedAction, 'BUY');
  assert.equal(result.candidate.phase, 'CONTINUATION');
  assert.equal(result.candidate.mechanism, 'DIRECT');
  assert.equal(result.report.continuation.status, 'CANDIDATE');
});

test('los resultados GEO se transmiten intactos y no bloquean K1', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_GEO_01 = response('SIN_ESPACIO', 'ADVERSE', snapshot.N_GEO_01.metadata);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.strictEqual(result.k2References.N_GEO_01, snapshot.N_GEO_01);
  assert.strictEqual(result.k2References.N_GEO_03, snapshot.N_GEO_03);
});

test('DIVERGENCIA de volumen invalida la continuación', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_VOL_01 = response('DIVERGENCIA', 'ADVERSE', { ...snapshot.N_VOL_01.metadata, signal: 'DIVERGENCIA' });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.status, 'CANDIDATE');
  assert.ok(result.report.continuation.failedGates.includes('N_VOL_01_DIVERGENCE'));
});

test('N-DIR-02 adversa es contexto, no veto de dirección M5', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_DIR_02 = response('UNION_DEBIL', 'ADVERSE', snapshot.N_DIR_02.metadata);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.ok(result.candidate.warnings.includes('HTF_CONTEXT_ADVERSE_NO_DIRECTIONAL_VETO'));
});

test('N-RISK-01 adversa penaliza A, pero no la veta automáticamente', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_RISK_01 = response(0.7, 'ADVERSE', snapshot.N_RISK_01.metadata);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.equal(result.report.continuation.score.penalty, 8);
});

test('mercado no operable por N-CYC-01 produce HOLD', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_CYC_01 = response(0.3, 'ADVERSE', null);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'HOLD');
  assert.equal(result.reason, 'MARKET_NOT_OPERABLE');
});

test('inicio de nueva tendencia: dirección de setup prevalece sobre dirección anterior M5', () => {
  const snapshot = makeBaseSnapshot();
  makeHighConvictionBearishInitiation(snapshot);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.equal(result.proposedAction, 'SELL');
  assert.equal(result.candidate.phase, 'INITIATION');
  assert.equal(result.candidate.mechanism, 'STRUCTURAL_TRANSITION');
});

test('N-REV-SETUP-01 con menos de cinco pasos no autoriza inicio', () => {
  const snapshot = makeBaseSnapshot();
  makeHighConvictionBearishInitiation(snapshot);
  snapshot.N_REV_SETUP_01.metadata.sequence_steps.sweep = false;
  snapshot.N_REV_SETUP_01.metadata.steps_confirmed = 4;
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.status, 'CANDIDATE');
  assert.ok(result.report.initiation.failedGates.includes('N_REV_SETUP_NOT_ALL_FIVE_STEPS_CONFIRMED'));
});

test('MEMORIA_ACTIVA no bloquea la transición de alta convicción', () => {
  const snapshot = makeBaseSnapshot();
  makeHighConvictionBearishInitiation(snapshot);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.ok(result.candidate.warnings.includes('ACTIVE_EVENT_MEMORY_ACCEPTED_FOR_TRANSITION'));
});

test('MEMORIA_CONFLICTIVA sí bloquea la ruta de inicio', () => {
  const snapshot = makeBaseSnapshot();
  makeHighConvictionBearishInitiation(snapshot);
  snapshot.N_MEM_01 = response('MEMORIA_CONFLICTIVA', 'ADVERSE', {
    active_events_count: 4,
    bullish_events_count: 2,
    bearish_events_count: 2,
    has_conflict: true,
    newest_event_bars_ago: 0,
    newest_event_type: 'CONFLICT',
    memory_state: 'CONFLICTIVE',
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.status, 'CANDIDATE');
  assert.ok(result.report.initiation.failedGates.includes('N_MEM_01_CONFLICTIVE_MEMORY'));
});

test('rebote contrario a dirección M5 no se etiqueta como continuación', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_REV_01 = response('REBOTE', 'FAVORABLE', {
    event_type: 'REJECTION_RESISTANCE',
    direction: 'BEARISH',
    event_price_level: 1.09,
    event_distance_pips: 1,
    event_distance_atr: 0.2,
    event_bars_ago: 1,
    event_strength: 'MEDIA',
    event_strength_score: 0.7,
    mss_confirms: false,
    volume_confirms: false,
    event_memory_status: 'ACTIVE',
    trend_exhaustion: 'LOW',
    tactical_reversal_risk: 0.2,
    cycle_turning_score: 0.2,
    is_new_transition: false,
    raw_event_type: 'REJECTION_RESISTANCE',
  });
  snapshot.N_TOUCH_01 = response('RESISTENCIA_FRESCA_VALIDADA', 'FAVORABLE', {
    level_type: 'RESISTANCE',
    level_price: 1.09,
    distance_pips: 1,
    touches: 2,
    last_touch_bars_ago: 1,
    volume_avg: 100,
    state: 'FRESH',
    combined_state: 'RESISTENCIA_FRESCA_VALIDADA',
    is_equal_high: false,
    is_equal_low: false,
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.report.continuation.status, 'CANDIDATE');
  assert.ok(result.report.continuation.failedGates.includes('REBOUND_DIRECTION_MISMATCH'));
});

test('snapshot con score fuera de rango es rechazado de forma identificable', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_KIN_02 = response(1.4, 'FAVORABLE', {});
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'HOLD');
  assert.equal(result.reason, 'INVALID_NEURON_SNAPSHOT');
  assert.ok(result.report.diagnostics.includes('OUT_OF_RANGE_N_KIN_02'));
});

test('pullback sin espacio K2 permanece como candidato técnico y se transmite a K2', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_TREND_01 = response('PULLBACK_SIN_ESPACIO_K2', 'CONDITIONAL', {
    state: 'PULLBACK_SIN_ESPACIO_K2',
    trend_state: 'TRENDING',
    m5_direction: 'BULLISH',
    is_pullback: true,
    is_range: false,
    mss_confirmed: false,
    mss_type: 'NONE',
    is_exhausted: false,
  });
  snapshot.N_GEO_01 = response('SIN_ESPACIO', 'ADVERSE', {
    real_space_pips: 1,
    real_space_atr: 0.1,
    wall_strength: 0.9,
    wall_type: 'RESISTANCE',
    wall_status: 'ACTIVE',
    entry_precision_pips: 0.5,
    spread_pips: 0.8,
    zone_width_pips: 0.5,
    is_fallback: false,
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.report.continuation.status, 'CANDIDATE');
  assert.equal(result.report.continuation.mechanism, 'PULLBACK');
  assert.equal(result.k2References.N_GEO_01.value, 'SIN_ESPACIO');
});

test('rebote a favor de la tendencia se clasifica como mecanismo REBOUND', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_TREND_01 = response('PULLBACK_CON_ESPACIO_K2_VIABLE', 'FAVORABLE', {
    state: 'PULLBACK_CON_ESPACIO_K2_VIABLE',
    trend_state: 'TRENDING',
    m5_direction: 'BULLISH',
    is_pullback: true,
    is_range: false,
    mss_confirmed: false,
    mss_type: 'NONE',
    is_exhausted: false,
  });
  snapshot.N_REV_01 = response('REBOTE', 'FAVORABLE', {
    event_type: 'REJECTION_SUPPORT',
    direction: 'BULLISH',
    event_price_level: 1.08,
    event_distance_pips: 0.4,
    event_distance_atr: 0.1,
    event_bars_ago: 0,
    event_strength: 'FUERTE',
    event_strength_score: 0.9,
    mss_confirms: false,
    volume_confirms: true,
    event_memory_status: 'ACTIVE',
    trend_exhaustion: 'LOW',
    tactical_reversal_risk: 0.1,
    cycle_turning_score: 0.1,
    is_new_transition: false,
    raw_event_type: 'REJECTION_SUPPORT',
  });
  snapshot.N_TOUCH_01 = response('SOPORTE_FRESCO_VALIDADO', 'FAVORABLE', {
    level_type: 'SUPPORT',
    level_price: 1.08,
    distance_pips: 0.4,
    touches: 2,
    last_touch_bars_ago: 0,
    volume_avg: 110,
    state: 'FRESH',
    combined_state: 'SOPORTE_FRESCO_VALIDADO',
    is_equal_high: false,
    is_equal_low: false,
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'CANDIDATE');
  assert.equal(result.candidate.mechanism, 'REBOUND');
});

test('N-KIN-02 value e interpretation incoherentes impiden enviar candidato', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_KIN_02 = response(0.82, 'CONDITIONAL', {});
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.status, 'CANDIDATE');
  assert.ok(result.report.continuation.failedGates.includes('N_KIN_02_SCORE_INTERPRETATION_MISMATCH'));
});

test('inicio de nueva tendencia es rechazado si N-RISK-01 está ADVERSE', () => {
  const snapshot = makeBaseSnapshot();
  makeHighConvictionBearishInitiation(snapshot);
  snapshot.N_RISK_01 = response(0.7, 'ADVERSE', snapshot.N_RISK_01.metadata);
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.notEqual(result.status, 'CANDIDATE');
  assert.ok(result.report.initiation.failedGates.includes('N_RISK_01_ADVERSE_FOR_INITIATION'));
});

test('FORMING_SETUP mantiene el radar en WATCH y no autoriza entrada', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_TREND_01 = response('POSIBLE_CAMBIO_TENDENCIA', 'CONDITIONAL', {
    state: 'POSIBLE_CAMBIO_TENDENCIA',
    trend_state: 'TERMINAL',
    m5_direction: 'BULLISH',
    is_pullback: false,
    is_range: false,
    mss_confirmed: true,
    mss_type: 'CHoCH',
    is_exhausted: true,
  });
  snapshot.N_CYC_02 = response(0.75, 'ADVERSE', {
    cycle_turning_score: 0.8,
    climax_probability: 0.7,
    fatigue_state: 'HIGH',
  });
  snapshot.N_REV_SETUP_01 = response('FORMING_SETUP', 'CONDITIONAL', {
    ...snapshot.N_REV_SETUP_01.metadata,
    setup_direction: 'BEARISH',
  });
  snapshot.N_REV_01 = response('GIRO', 'ADVERSE', {
    ...snapshot.N_REV_01.metadata,
    event_type: 'CHOCH_BEARISH',
    direction: 'BEARISH',
    is_new_transition: true,
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.status, 'WATCH');
  assert.equal(result.proposedAction, null);
  assert.equal(result.reason, 'WATCH_TRANSITION');
});

test('fakeout risk de N-VOL-01 penaliza A y bloquea B', () => {
  const snapshot = makeBaseSnapshot();
  snapshot.N_VOL_01 = response('CONFIRMACION_FUERTE', 'FAVORABLE', {
    ...snapshot.N_VOL_01.metadata,
    is_fakeout_risk: true,
  });
  const result = evaluateK1TrendRadarM5(snapshot);
  assert.equal(result.report.continuation.score.penalty, 5);
  assert.ok(result.report.continuation.warnings.includes('N_VOL_01_FAKEOUT_RISK_PENALTY_APPLIED'));

  makeHighConvictionBearishInitiation(snapshot);
  snapshot.N_VOL_01.metadata.is_fakeout_risk = true;
  const initiation = evaluateK1TrendRadarM5(snapshot);
  assert.ok(initiation.report.initiation.failedGates.includes('N_VOL_01_FAKEOUT_RISK_BLOCKS_INITIATION'));
});
