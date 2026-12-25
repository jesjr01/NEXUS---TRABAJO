import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  evaluateNGeo05,
  toK2NGeo05Envelope,
  type NGeo05C4Level,
  type NGeo05Input,
  type NGeo05MicroDirectionInput,
} from './NGeo05RuptureNeuron';

function makeLevel(overrides: Partial<NGeo05C4Level> = {}): NGeo05C4Level {
  return {
    level_ref: 'RESISTANCE_M5_1.0697',
    timeframe: 'M5',
    type: 'RESISTANCE',
    price: 1.0697,
    zone_low: 1.06944,
    zone_high: 1.06988,
    strength: 0.62,
    strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
    strength_quality: 'PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED',
    strength_class: 'MODERATE',
    strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
    touches: 3,
    rejections: 1,
    observed_rejection: true,
    status: 'TESTED',
    active_barrier: true,
    ...overrides,
  };
}

function makeMicroDir(
  overrides: Partial<NGeo05MicroDirectionInput> = {},
): NGeo05MicroDirectionInput {
  return {
    micro_direction: 'BULL',
    micro_directional_state: 'CLEAR',
    micro_directional_score: 0.80,
    micro_directional_strength_score: 0.80,
    micro_directional_strength_class: 'STRONG',
    micro_efficiency_ratio: 0.72,
    micro_persistence: 0.66,
    micro_directional_consistency: 0.66,
    micro_directional_run: 2,
    ...overrides,
  };
}

function makeBaseInput(overrides: {
  snapshotId?: string;
  currentPrice?: number;
  atrPips?: number;
  m5Levels?: NGeo05C4Level[];
  m15Levels?: NGeo05C4Level[];
  h1Levels?: NGeo05C4Level[];
  nearestM5?: NGeo05Input['structure']['m5']['operational_nearest_structural_resistance'];
  impulse?: Partial<NonNullable<NGeo05Input['trigger']['impulse']>>;
  triggerData?: Partial<NonNullable<NonNullable<NGeo05Input['trigger']['impulse']>['trigger_data']>>;
  cae?: Partial<NGeo05Input['cae']['m5']>;
  microDirection?: NGeo05MicroDirectionInput | null;
} = {}): NGeo05Input {
  const snapshotId = overrides.snapshotId ?? 'TICK-TEST-001';
  const currentPrice = overrides.currentPrice ?? 1.0695;
  const atrPips = overrides.atrPips ?? 4.11;
  const atrAbs = atrPips * 0.0001;
  const m5Levels = overrides.m5Levels ?? [];
  const nearestM5 = overrides.nearestM5 !== undefined
    ? overrides.nearestM5
    : m5Levels.length > 0
      ? {
          obstacle_ref: `M5_OBSTACLE_${m5Levels[0].level_ref}`,
          obstacle_class: 'STRUCTURAL_LEVEL',
          source_type: m5Levels[0].type,
          price: m5Levels[0].price,
          zone_low: m5Levels[0].zone_low,
          zone_high: m5Levels[0].zone_high,
          strength: m5Levels[0].strength ?? 0.6,
          strength_basis: m5Levels[0].strength_basis ?? null,
          distance_from_current_price_pips: Math.max(0, (m5Levels[0].zone_low - currentPrice) / 0.0001),
          source_level_ref: m5Levels[0].level_ref,
          source: 'SUPPORT_RESISTANCE_ENGINE',
        }
      : null;

  return {
    snapshotId,
    symbol: 'EURUSD',
    pipSize: 0.0001,
    structure: {
      m5: {
        timeframe: 'M5',
        symbol: 'EURUSD',
        candle_closed: true,
        bar_timestamp: 1797846000,
        current_price: currentPrice,
        data_quality: { support_resistance_timestamp: 'MATCHED' },
        operational_nearest_structural_resistance: nearestM5,
        operational_nearest_structural_support: null,
        operational_resistance_levels: m5Levels,
        operational_support_levels: [],
      },
      m15: overrides.m15Levels
        ? {
            timeframe: 'M15',
            symbol: 'EURUSD',
            candle_closed: true,
            current_price: currentPrice,
            data_quality: { support_resistance_timestamp: 'MATCHED' },
            tactical_resistance_levels: overrides.m15Levels,
            tactical_support_levels: [],
          }
        : null,
      h1: overrides.h1Levels
        ? {
            timeframe: 'H1',
            candle_closed_verified_by_caller: true,
            macro_structure_data_status: 'VALID',
            macro_structure_timestamp: 1797843600,
            macro_resistance_levels: overrides.h1Levels,
            macro_support_levels: [],
          }
        : null,
    },
    trigger: {
      snapshotId,
      impulse: {
        impulse_side: 'BULL',
        is_impulse_ready: false,
        entry_force_score: 0.55,
        efficiency_ratio: 0.40,
        continuation_capacity: 0.22,
        force_state: 'SUSTAINED_IMPULSE',
        exhaustion_detected: false,
        exhaustion_risk: 0.15,
        remaining_potential_pips: 2.5,
        ...overrides.impulse,
        trigger_data: {
          is_trigger_confirmed: true,
          micro_direction: 'ALCISTA',
          micro_force_score: 0.72,
          micro_impulse_pips: 4.5,
          ...overrides.triggerData,
        },
      },
    },
    cae: {
      m5: {
        atr_absolute: atrAbs,
        atr_pips: atrPips,
        is_volume_confirmation: false,
        is_volume_divergence: false,
        churn_detected: false,
        market_regime: 'TRANSITION',
        enrichedCandles: [
          {
            time: 1797846000,
            open: currentPrice - 0.00025,
            high: currentPrice + 0.00005,
            low: currentPrice - 0.00028,
            close: currentPrice,
            volume: 380,
            atr: atrAbs,
            volatility_z: 0.9,
          },
        ],
        ...overrides.cae,
      },
    },
    micro_direction: overrides.microDirection === undefined ? makeMicroDir() : overrides.microDirection,
  };
}

test('Replay 20261221-054459-000010: recupera ROMPE pre-ruptura sin continuation_capacity >= 0.40 ni is_volume_confirmation', () => {
  const m15Near = makeLevel({
    level_ref: 'RESISTANCE_5_P132_1.06922',
    timeframe: 'M15',
    price: 1.06922,
    zone_low: 1.06879157,
    zone_high: 1.06964843,
    strength: 0.698451,
    strength_class: 'MAJOR',
    touches: 4,
    rejections: 3,
  });
  const m5Next = makeLevel({
    level_ref: 'RESISTANCE_4_P143_1.06966',
    timeframe: 'M5',
    price: 1.06988377,
    zone_low: 1.06943623,
    zone_high: 1.06988377,
    strength: 0.626556,
    strength_class: 'STRONG',
    touches: 2,
    rejections: 1,
  });

  const out = evaluateNGeo05(makeBaseInput({
    snapshotId: 'TICK-20261221-054459-000010',
    currentPrice: 1.06950,
    atrPips: 4.11,
    m5Levels: [m5Next],
    m15Levels: [m15Near],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: false,
      entry_force_score: 0.61,
      efficiency_ratio: 0.40,
      continuation_capacity: 0.18,
      force_state: 'SUSTAINED_IMPULSE',
      remaining_potential_pips: 1.5,
    },
    triggerData: {
      is_trigger_confirmed: true,
      micro_direction: 'ALCISTA',
      micro_force_score: 0.79,
      micro_impulse_pips: 5.0,
    },
    microDirection: makeMicroDir({
      micro_direction: 'BULL',
      micro_directional_state: 'CLEAR',
      micro_directional_score: 0.80,
      micro_directional_strength_score: 0.80,
      micro_directional_run: 2,
    }),
  }));

  assert.equal(out.verdict, 'ROMPE');
  assert.equal(out.first_wall?.wall_ref, 'RESISTANCE_5_P132_1.06922');
  assert.equal(out.next_wall?.wall_ref, 'RESISTANCE_4_P143_1.06966');
  assert.equal(out.micro_direction_evidence?.micro_dir_aligned_clear, true);
  assert.equal(out.micro_direction_evidence?.effective_reach_pips, 5.0);
});

test('Replay 20261221-054959-000012: resuelve dirección BULL por concordancia cuando impulse_side=NEUTRAL y entrega muro a K2', () => {
  const m15Near = makeLevel({
    level_ref: 'RESISTANCE_5_P132_1.06922',
    timeframe: 'M15',
    price: 1.06922,
    zone_low: 1.06879157,
    zone_high: 1.06964843,
    strength: 0.698451,
    strength_class: 'MAJOR',
    touches: 4,
    rejections: 3,
  });
  const m5Next = makeLevel({
    level_ref: 'RESISTANCE_4_P142_1.06966',
    timeframe: 'M5',
    price: 1.06988051,
    zone_low: 1.06943949,
    zone_high: 1.06988051,
    strength: 0.62682,
    strength_class: 'STRONG',
    touches: 2,
    rejections: 1,
  });
  const m15Far = makeLevel({
    level_ref: 'RESISTANCE_1_P11_1.07123',
    timeframe: 'M15',
    price: 1.07123,
    zone_low: 1.07089157,
    zone_high: 1.07156843,
    strength: 0.595199,
    strength_class: 'STRONG',
    touches: 8,
    rejections: 2,
  });

  const out = evaluateNGeo05(makeBaseInput({
    snapshotId: 'TICK-20261221-054959-000012',
    currentPrice: 1.06944,
    atrPips: 4.18,
    m5Levels: [m5Next],
    m15Levels: [m15Near, m15Far],
    impulse: {
      impulse_side: 'NEUTRAL',
      is_impulse_ready: false,
      entry_force_score: 0,
      efficiency_ratio: 0.4741,
      continuation_capacity: 0.1413,
      force_state: 'CHOPPY_WEAK',
      remaining_potential_pips: 0,
    },
    triggerData: {
      is_trigger_confirmed: true,
      micro_direction: 'ALCISTA',
      micro_force_score: 0.7314,
      micro_impulse_pips: 5.7,
    },
    cae: {
      enrichedCandles: [
        {
          time: 1797846300,
          open: 1.06950,
          high: 1.06978,
          low: 1.06943,
          close: 1.06944,
          volume: 388,
          atr: 0.000418,
          volatility_z: 0.9,
        },
      ],
    },
    microDirection: makeMicroDir({
      micro_direction: 'BULL',
      micro_directional_state: 'CLEAR',
      micro_directional_score: 0.8638,
      micro_directional_strength_score: 0.8638,
      micro_efficiency_ratio: 0.8261,
      micro_directional_run: 0,
    }),
  }));

  assert.equal(out.verdict, 'ROMPE');
  assert.equal(out.micro_direction_evidence?.direction_source, 'TRIGGER_MICRO_CONCORDANCE');
  assert.equal(out.first_wall?.wall_ref, 'RESISTANCE_5_P132_1.06922');
  assert.equal(out.next_wall?.wall_ref, 'RESISTANCE_4_P142_1.06966');
  assert.equal(toK2NGeo05Envelope(out).interpretation, 'FAVORABLE');
});

test('Replay 20261221-060959-000018: rompe muro M15 MODERATE de 0.89p y salta al siguiente muro', () => {
  const m15Near = makeLevel({
    level_ref: 'RESISTANCE_5_P131_1.06902',
    timeframe: 'M15',
    price: 1.06897,
    zone_low: 1.06828121,
    zone_high: 1.06965879,
    strength: 0.574,
    strength_class: 'MODERATE',
    touches: 7,
    rejections: 2,
  });
  const m15Next = makeLevel({
    level_ref: 'RESISTANCE_1_P9_1.07123',
    timeframe: 'M15',
    price: 1.07123,
    zone_low: 1.07088,
    zone_high: 1.07158,
    strength: 0.594,
    strength_class: 'STRONG',
    touches: 8,
    rejections: 2,
  });

  const out = evaluateNGeo05(makeBaseInput({
    snapshotId: 'TICK-20261221-060959-000018',
    currentPrice: 1.06957,
    atrPips: 4.19,
    m5Levels: [],
    m15Levels: [m15Near, m15Next],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: false,
      entry_force_score: 0.5173,
      efficiency_ratio: 0.3871,
      continuation_capacity: 0.2179,
      force_state: 'SUSTAINED_IMPULSE',
      remaining_potential_pips: 2.2,
    },
    triggerData: {
      is_trigger_confirmed: true,
      micro_direction: 'ALCISTA',
      micro_force_score: 0.675,
      micro_impulse_pips: 4.1,
    },
    microDirection: makeMicroDir({
      micro_direction: 'BULL',
      micro_directional_state: 'CLEAR',
      micro_directional_score: 0.7188,
      micro_directional_strength_score: 0.7188,
      micro_efficiency_ratio: 0.6508,
      micro_directional_run: 1,
    }),
  }));

  assert.equal(out.verdict, 'ROMPE');
  assert.equal(out.first_wall?.wall_ref, 'RESISTANCE_5_P131_1.06902');
  assert.equal(out.next_wall?.wall_ref, 'RESISTANCE_1_P9_1.07123');
});

test('Replay 20261221-064001-000026: conserva rechazo correcto contra M15 MAJOR lejano cuando MicroDirección está NEUTRAL', () => {
  const m15Major = makeLevel({
    level_ref: 'RESISTANCE_1_P8_1.07123',
    timeframe: 'M15',
    price: 1.07123,
    zone_low: 1.07087961,
    zone_high: 1.07158039,
    strength: 0.5933,
    strength_class: 'MAJOR',
    touches: 8,
    rejections: 2,
  });

  const out = evaluateNGeo05(makeBaseInput({
    snapshotId: 'TICK-20261221-064001-000026',
    currentPrice: 1.07040,
    atrPips: 4.14,
    m5Levels: [],
    m15Levels: [m15Major],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: false,
      entry_force_score: 0.5275,
      efficiency_ratio: 0.358,
      continuation_capacity: 0.2286,
      force_state: 'SUSTAINED_IMPULSE',
      remaining_potential_pips: 4.0,
    },
    triggerData: {
      is_trigger_confirmed: true,
      micro_direction: 'ALCISTA',
      micro_force_score: 0.6909,
      micro_impulse_pips: 3.8,
    },
    microDirection: makeMicroDir({
      micro_direction: 'NEUTRAL',
      micro_directional_state: 'NEUTRAL',
      micro_directional_score: 0.6066,
      micro_directional_strength_score: 0.6066,
      micro_efficiency_ratio: 0.4318,
    }),
  }));

  assert.equal(out.verdict, 'NO_ROMPE');
  assert.equal(out.first_wall?.wall_ref, 'RESISTANCE_1_P8_1.07123');
});

test('Contradicción Trigger BULL vs MicroDirección BEAR nunca fuerza ROMPE', () => {
  const m5Weak = makeLevel({ strength_class: 'WEAK', strength: 0.35, touches: 1, rejections: 0 });
  const out = evaluateNGeo05(makeBaseInput({
    m5Levels: [m5Weak],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: true,
      entry_force_score: 0.72,
      efficiency_ratio: 0.62,
      continuation_capacity: 0.55,
      remaining_potential_pips: 8.0,
    },
    microDirection: makeMicroDir({
      micro_direction: 'BEAR',
      micro_directional_state: 'CLEAR',
      micro_directional_score: -0.62,
      micro_directional_strength_score: 0.62,
    }),
  }));

  assert.equal(out.verdict, 'NO_ROMPE');
  assert.ok(out.reason_codes.includes('MICRO_DIRECTION_CONTRADICTS_TRIGGER'));
});

test('Protección H1 fuerte lejano: conserva NO_ROMPE si remaining_potential_pips no cubre 1.25x del bloque H1', () => {
  const h1Major = makeLevel({
    level_ref: 'RESISTANCE_6_P273_1.07457',
    timeframe: 'H1',
    price: 1.07020,
    zone_low: 1.06995,
    zone_high: 1.07045,
    strength: 0.72,
    strength_class: 'MAJOR',
    touches: 4,
    rejections: 2,
  });

  const out = evaluateNGeo05(makeBaseInput({
    currentPrice: 1.06950,
    atrPips: 8.5,
    h1Levels: [h1Major],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: true,
      entry_force_score: 0.72,
      efficiency_ratio: 0.58,
      continuation_capacity: 0.30,
      remaining_potential_pips: 8.0, // < 9.5 * 1.25 = 11.875
    },
    triggerData: {
      is_trigger_confirmed: true,
      micro_direction: 'ALCISTA',
      micro_force_score: 0.80,
      micro_impulse_pips: 10.0,
    },
    microDirection: makeMicroDir({ micro_direction: 'BULL', micro_directional_state: 'CLEAR' }),
  }));

  assert.equal(out.verdict, 'NO_ROMPE');
  assert.ok(out.reason_codes.includes('STRONG_VS_STRONG_TIEBREAK_FAILED'));
});

test('Retrocompatibilidad: impulse_ready=true sin micro_direction sigue funcionando y churn en muro frena', () => {
  const m5Weak = makeLevel({
    zone_low: 1.06955,
    zone_high: 1.06975,
    strength_class: 'WEAK',
    strength: 0.3,
  });

  const ok = evaluateNGeo05(makeBaseInput({
    currentPrice: 1.06950,
    m5Levels: [m5Weak],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: true,
      entry_force_score: 0.50,
      efficiency_ratio: 0.42,
      continuation_capacity: 0.28,
      remaining_potential_pips: 5.0,
    },
    microDirection: null,
  }));
  assert.equal(ok.verdict, 'ROMPE');

  const blockedByChurn = evaluateNGeo05(makeBaseInput({
    currentPrice: 1.06950,
    m5Levels: [m5Weak],
    impulse: {
      impulse_side: 'BULL',
      is_impulse_ready: true,
      entry_force_score: 0.50,
      efficiency_ratio: 0.42,
      continuation_capacity: 0.28,
      remaining_potential_pips: 5.0,
    },
    cae: { churn_detected: true },
    microDirection: null,
  }));
  assert.equal(blockedByChurn.verdict, 'NO_ROMPE');
  assert.ok(blockedByChurn.reason_codes.includes('CHURN_AT_WALL'));
});
