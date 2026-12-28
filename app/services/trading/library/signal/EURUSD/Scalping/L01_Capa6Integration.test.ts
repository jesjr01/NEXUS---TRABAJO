import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Capa6Pipeline } from './Capa6Pipeline';
import {
  gobiernoRegimenCapa6,
  MODO_GOBIERNO_CAPA6_VIGENTE,
  resolverFamiliaDeNeurona,
} from './GobiernoRegimenCapa6';
import { resetL01DefensaLimiteMemory } from './Neurons/index';
import type { Capa5Output } from './types/Capa6Contracts';

function makeLateralCapa5(opts: {
  snapshotId: string;
  currentPrice: number;
  candleClosed?: boolean;
  includeSecondWall?: boolean;
  includeFirstWall?: boolean;
  favorableBreakout?: boolean;
  h1Trend?: 'LATERAL' | 'ALCISTA' | 'BAJISTA';
  withMacroRange?: boolean;
}): Capa5Output {
  const px = opts.currentPrice;
  const includeFirstWall = opts.includeFirstWall !== false;
  const includeSecondWall = opts.includeSecondWall !== false;
  const favorable = opts.favorableBreakout === true;

  const firstWall = includeFirstWall
    ? {
        wall_ref: 'M5_RES_1.06760',
        wall_type: 'RESISTANCE' as const,
        primary_timeframe: 'M5' as const,
        price: 1.06760,
        zone_low: 1.06756,
        zone_high: 1.06764,
        distance_to_zone_pips: 6.6,
        strength: 0.45,
        wall_class: 'MODERATE' as const,
        rejection_count: 1,
        confluence_refs: [],
      }
    : null;

  const nextWall =
    includeFirstWall && includeSecondWall
      ? {
          wall_ref: 'M15_RES_1.06980',
          wall_type: 'RESISTANCE' as const,
          primary_timeframe: 'M15' as const,
          price: 1.06980,
          zone_low: 1.06975,
          zone_high: 1.06985,
          distance_to_zone_pips: 29.0,
          strength: 0.65,
          wall_class: 'STRONG' as const,
          rejection_count: 2,
          confluence_refs: [],
        }
      : null;

  const m5Resistances = [
    ...(firstWall
      ? [
          {
            level_ref: firstWall.wall_ref,
            type: 'RESISTANCE',
            timeframe: 'M5',
            price: firstWall.price,
            zone_low: firstWall.zone_low,
            zone_high: firstWall.zone_high,
            distance_from_current_price_pips: firstWall.distance_to_zone_pips,
            relative_position: 'ABOVE',
            strength: firstWall.strength,
            strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
            strength_class: 'MODERATE',
            strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
            touches: 3,
            rejections: 1,
            observed_rejection: true,
            status: 'ACTIVE',
            active_barrier: true,
          },
        ]
      : []),
    ...(nextWall
      ? [
          {
            level_ref: nextWall.wall_ref,
            type: 'RESISTANCE',
            timeframe: 'M15',
            price: nextWall.price,
            zone_low: nextWall.zone_low,
            zone_high: nextWall.zone_high,
            distance_from_current_price_pips: nextWall.distance_to_zone_pips,
            relative_position: 'ABOVE',
            strength: nextWall.strength,
            strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
            strength_class: 'MODERATE',
            strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
            touches: 3,
            rejections: 1,
            observed_rejection: true,
            status: 'ACTIVE',
            active_barrier: true,
          },
        ]
      : []),
  ];

  const macroRangeZones =
    opts.withMacroRange !== false
      ? [
          {
            range_ref: 'H1_RANGE_1.06650_1.07650',
            upper_bound: 1.07650,
            lower_bound: 1.06650,
            midpoint: 1.07150,
            width_pips: 100.0,
            upper_level_ref: 'RESISTANCE_H1_1.07650',
            lower_level_ref: 'SUPPORT_H1_1.06650',
          },
        ]
      : [];

  return {
    snapshotId: opts.snapshotId,
    candle_closed: opts.candleClosed ?? true,
    current_price: px,
    price_data: { open: px - 0.0002, high: px + 0.0001, low: px - 0.0003, close: px },
    c1_payload: {
      atr_absolute: 0.00045,
      atr_pips: 4.5,
      spread_pips: 0.6,
      min_sl_allowed_pips: 4.0,
      enrichedCandles: [
        { time: 1797400000, open: px - 0.0002, high: px + 0.0001, low: px - 0.0003, close: px, volume: 120, atr: 0.00045, volatility_z: 0.2 },
      ],
    } as any,
    trend: {
      snapshotId: opts.snapshotId,
      macro_h1: {
        macro_trend_direction: opts.h1Trend ?? 'LATERAL',
        macro_lateral_subtype: opts.h1Trend === 'ALCISTA' ? 'NO_APLICA' : 'RANGO_DEFINIDO',
        macro_trend_strength_class: 'MEDIA',
        macro_exhaustion_level: 'NINGUNO',
        macro_exhaustion_via: 'NINGUNO',
      },
      tactical_m15: {
        trend_direction: opts.h1Trend ?? 'LATERAL',
        trend_phase: 'CONTINUACION',
        force_classification: 'MODERADA',
      },
      operational_m5: {
        snapshot_id: opts.snapshotId,
        trend_direction: 'ALCISTA',
        trend_phase: 'CONTINUACION',
        force_classification: 'FUERTE',
        current_price: px,
        current_atr: 0.00045,
        candle_closed: opts.candleClosed ?? true,
      },
    } as any,
    pullback_trend: {
      status: 'READY',
      trend_direction: opts.h1Trend ?? 'LATERAL',
      pullback_active: false,
      pullback_phase: 'NONE',
      pullback_ratio: 0.35,
    } as any,
    reversion: {
      status: 'NEUTRAL',
      reversal_detected: false,
      exhaustion_level: 'NONE',
    } as any,
    pullback: {
      status: 'NONE',
    } as any,
    direction: {
      macro: { direction: 'BULL', directional_score: 0.5 },
      tactical: { direction: 'BULL', directional_score: 0.45, directional_persistence: { efficiency_ratio: 0.4 } },
      operational: {
        direction: 'BULL',
        directional_score: favorable ? 0.68 : 0.25,
        is_direction_clear: favorable,
        directional_strength: { adx: favorable ? 26 : 14 },
        directional_persistence: { efficiency_ratio: favorable ? 0.58 : 0.2 },
      },
      micro: {
        micro_direction: 'BULL',
        micro_directional_state: 'CLEAR',
        micro_directional_score: favorable ? 0.85 : 0.55,
        micro_efficiency_ratio: favorable ? 0.72 : 0.42,
        micro_directional_strength_class: favorable ? 'STRONG' : 'MODERATE',
      },
    } as any,
    trigger: {
      snapshotId: opts.snapshotId,
      impulse: {
        impulse_side: 'BULL',
        force_state: favorable ? 'STRONG_EXPANDING' : 'MODERATE_STEADY',
        entry_force_score: favorable ? 0.84 : 0.52,
        efficiency_ratio: favorable ? 0.7 : 0.35,
        exhaustion_detected: false,
        trigger_confirmed: true,
        trigger_direction: 'ALCISTA',
        trigger_strength: favorable ? 0.85 : 0.55,
        trigger_efficiency_ratio: favorable ? 0.7 : 0.35,
        continuation_capacity: favorable ? 0.78 : 0.28,
        exhaustion_risk: favorable ? 0.12 : 0.65,
        remaining_potential_pips: favorable ? 16.0 : 2.5,
        projected_run_pips: favorable ? 20.0 : 5.0,
        execution_speed: favorable ? 1.4 : 0.6,
        impulse_ready: true,
        is_impulse_ready: true,
        trigger_data: {
          is_trigger_confirmed: true,
          micro_direction: 'ALCISTA',
          micro_force_score: favorable ? 0.78 : 0.72,
          micro_impulse_pips: 2.5,
        },
        fakeout_probability: favorable ? 0.08 : 0.45,
        liquidity_trap_risk: favorable ? 0.08 : 0.45,
      },
      entryPrecision: {
        execution_timing_score: 0.8,
      },
      microstructure: {
        fakeout_probability: favorable ? 0.08 : 0.25,
        liquidity_trap_risk: favorable ? 0.08 : 0.25,
        manipulation_risk: 0.1,
      },
      timing: {
        timing_state: 'OPTIMAL',
        timing_score: 0.8,
      },
    } as any,
    risk: {
      risk_status: 'ALLOWED',
      stop_loss_pips: 6.0,
      max_allowed_risk_pips: 12.0,
    } as any,
    execution: {} as any,
    liquidity: {} as any,
    structure: {
      min_sl_allowed_pips: 4.0,
      bullish_path: {
        distance_to_first_resistance_pips: firstWall ? firstWall.distance_to_zone_pips : 30,
        sl_structural_pips: 6.0,
        tp1_micro_scalp_pips: 6.0,
        tp2_standard_scalp_pips: 14.0,
        nearest_resistance_price: firstWall ? firstWall.price : 1.07650,
        nearest_support_price: 1.06650,
      },
      bearish_path: {
        distance_to_first_support_pips: 4.0,
        sl_structural_pips: 6.0,
        tp1_micro_scalp_pips: 6.0,
        tp2_standard_scalp_pips: 14.0,
        nearest_support_price: 1.06650,
        nearest_resistance_price: 1.07650,
      },
      operational: {
        current_price: px,
        operational_obstacles_above: m5Resistances,
        operational_resistance_levels: firstWall ? [m5Resistances[0]] : [],
        operational_support_levels: [
          {
            level_ref: 'M5_SUP_1.06650',
            type: 'SUPPORT',
            timeframe: 'M5',
            price: 1.06650,
            zone_low: 1.06640,
            zone_high: 1.06665,
            distance_from_current_price_pips: 4.0,
            relative_position: 'BELOW',
            strength: 0.65,
            status: 'ACTIVE',
            active_barrier: true,
          },
        ],
      },
      tactical: {
        current_price: px,
        tactical_obstacles_above: nextWall ? [m5Resistances[m5Resistances.length - 1]] : [],
        tactical_resistance_levels: nextWall ? [m5Resistances[m5Resistances.length - 1]] : [],
        tactical_support_levels: [],
      },
      macro: {
        macro_range_zones: macroRangeZones,
        macro_support_levels: [
          {
            level_ref: 'SUPPORT_H1_1.06650',
            type: 'SUPPORT',
            price: 1.06650,
            zone_low: 1.06640,
            zone_high: 1.06675,
            strength: 0.72,
            relative_position: 'BELOW',
          },
        ],
        macro_resistance_levels: [
          {
            level_ref: 'RESISTANCE_H1_1.07650',
            type: 'RESISTANCE',
            price: 1.07650,
            zone_low: 1.07640,
            zone_high: 1.07660,
            strength: 0.72,
            relative_position: 'ABOVE',
          },
        ],
      },
    } as any,
    event_memory: {
      events: [
        {
          event_id: 'EVT-FLOOR-DEF-01',
          event_type: 'REJECTION_SUPPORT',
          status: 'ACTIVE',
          price_level: 1.06655,
          bars_ago: 1,
          zone_boundaries: { low: 1.06640, high: 1.06675 },
        },
      ],
    } as any,
    ngeo05_context: {
      snapshotId: opts.snapshotId,
      symbol: 'EURUSD',
      pipSize: 0.0001,
      structure: {
        m5: {
          timeframe: 'M5',
          symbol: 'EURUSD',
          candle_closed: true,
          bar_timestamp: 1797400000,
          current_price: px,
          data_quality: { support_resistance_timestamp: 'MATCHED' },
          operational_nearest_structural_resistance: firstWall
            ? {
                obstacle_ref: `OBSTACLE_${firstWall.wall_ref}`,
                obstacle_class: 'STRUCTURAL_LEVEL',
                source_type: 'RESISTANCE',
                price: firstWall.price,
                zone_low: firstWall.zone_low,
                zone_high: firstWall.zone_high,
                strength: firstWall.strength,
                strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
                distance_from_current_price_pips: firstWall.distance_to_zone_pips,
                source_level_ref: firstWall.wall_ref,
                source: 'SUPPORT_RESISTANCE_ENGINE',
              }
            : null,
          operational_resistance_levels: firstWall ? [m5Resistances[0]] : [],
          operational_support_levels: [],
          operational_upside_structural_space_pips: firstWall ? firstWall.distance_to_zone_pips : null,
          operational_upside_space_status: firstWall ? 'MEASURED' : 'NO_OBSTACLE_DETECTED',
        },
        m15: {
          timeframe: 'M15',
          symbol: 'EURUSD',
          candle_closed: true,
          current_price: px,
          data_quality: { support_resistance_timestamp: 'MATCHED' },
          tactical_resistance_levels: nextWall ? [m5Resistances[m5Resistances.length - 1]] : [],
          tactical_support_levels: [],
          tactical_upside_structural_space_pips: nextWall ? nextWall.distance_to_zone_pips : null,
          tactical_upside_space_status: nextWall ? 'MEASURED' : 'NO_OBSTACLE_DETECTED',
        },
        h1: {
          timeframe: 'H1',
          candle_closed_verified_by_caller: true,
          macro_structure_data_status: 'VALID',
          macro_structure_timestamp: 1797400000,
          macro_range_zones: macroRangeZones,
          macro_support_levels: [
            {
              level_ref: 'SUPPORT_H1_1.06650',
              type: 'SUPPORT',
              price: 1.06650,
              zone_low: 1.06640,
              zone_high: 1.06675,
              strength: 0.72,
              relative_position: 'BELOW',
            },
          ],
          macro_resistance_levels: [
            {
              level_ref: 'RESISTANCE_H1_1.07650',
              type: 'RESISTANCE',
              price: 1.07650,
              zone_low: 1.07640,
              zone_high: 1.07660,
              strength: 0.72,
              relative_position: 'ABOVE',
            },
          ],
        },
      },
      cae_m5: {
        atr_absolute: 0.00045,
        atr_pips: 4.5,
        spread_pips: 0.6,
        min_sl_allowed_pips: 4.0,
        enrichedCandles: [
          { time: 1797400000, open: px - 0.0002, high: px + 0.0001, low: px - 0.0003, close: px, volume: 120, atr: 0.00045, volatility_z: 0.2 },
        ],
      },
    } as any,
    narrador_global_context: {
      timestampIso: '2026-12-27T09:30:00.000Z',
      symbol: 'EURUSD',
      candles: {
        h1: { timeIso: '2026-12-27T09:00:00.000Z', open: 1.0666, high: 1.0671, low: 1.0665, close: px },
        m15: { timeIso: '2026-12-27T09:15:00.000Z', open: 1.0666, high: 1.0670, low: 1.06655, close: px },
        m5: { timeIso: '2026-12-27T09:25:00.000Z', open: 1.06665, high: 1.06695, low: 1.0666, close: px },
      },
    } as any,
  } as unknown as Capa5Output;
}

test('INT-L01-01 Gobierno activo vigente y familia LATERAL apaga 01..05 en LATERALIDAD_PROTEGIDA', () => {
  assert.equal(MODO_GOBIERNO_CAPA6_VIGENTE, 'GOBIERNO_ACTIVO');
  assert.equal(resolverFamiliaDeNeurona('L01_defensa_limite'), 'LATERAL');

  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  const c5 = makeLateralCapa5({
    snapshotId: 'INT-SNAP-01',
    currentPrice: 1.06690,
    favorableBreakout: true,
    includeFirstWall: true,
    includeSecondWall: true,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-01' });
  const neuronas = out.trail.neuronas ?? [];

  for (const trendId of ['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura']) {
    const n = neuronas.find(x => x.id === trendId);
    assert.ok(n, `Falta respuesta de ${trendId}`);
    assert.equal(n.nullReason, 'DISABLED_BY_REGIME_GOVERNMENT');
  }

  const l01 = neuronas.find(x => x.id === 'L01_defensa_limite');
  assert.ok(l01);
  assert.equal((l01.metadata as any)?.status, 'ENTRY_FOUND');
  assert.equal(
    ((l01.metadata as any)?.checks ?? []).some((c: any) => c.id === 'RISK_ENVIRONMENT'),
    false,
  );
  assert.equal(out.trail.k1Output?.action, 'BUY');
  assert.equal((l01.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'ROMPE');
  assert.equal((l01.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'SECOND_WALL');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L01_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'SECOND_WALL');
});

test('INT-L01-02 L01 rompe primer muro pero SIN segundo muro -> NO opera (NO_SECOND_WALL_AFTER_BREAKOUT, sin fallback)', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  const c5 = makeLateralCapa5({
    snapshotId: 'INT-SNAP-02',
    currentPrice: 1.06690,
    favorableBreakout: true,
    includeFirstWall: true,
    includeSecondWall: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-02' });
  const l01 = (out.trail.neuronas ?? []).find(x => x.id === 'L01_defensa_limite');
  assert.equal((l01?.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'ROMPE');
  assert.equal((l01?.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.equal(out.trail.rejectCode, 'NO_EXECUTABLE_WALL_AHEAD');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L01_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
});

test('INT-L01-03 L01 sin capacidad de ruptura (NO_ROMPE) -> selecciona FIRST_WALL', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  const c5 = makeLateralCapa5({
    snapshotId: 'INT-SNAP-03',
    currentPrice: 1.06690,
    favorableBreakout: false,
    includeFirstWall: true,
    includeSecondWall: true,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-03' });
  const l01 = (out.trail.neuronas ?? []).find(x => x.id === 'L01_defensa_limite');
  assert.equal((l01?.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'NO_ROMPE');
  assert.equal((l01?.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'FIRST_WALL');
  assert.equal(out.trail.k1Output?.action, 'BUY');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L01_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'NO_ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'FIRST_WALL');
});

test('INT-L01-04 L01 sin ningún muro estructural por delante -> REJECTED_GEOMETRY (NO_EXECUTABLE_WALL_AHEAD)', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  const c5 = makeLateralCapa5({
    snapshotId: 'INT-SNAP-04',
    currentPrice: 1.06690,
    favorableBreakout: false,
    includeFirstWall: false,
    includeSecondWall: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-04' });
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.equal(out.trail.rejectCode, 'NO_EXECUTABLE_WALL_AHEAD');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'NO_EXECUTABLE_WALL_AHEAD');
});

test('INT-L01-05 En REGIMEN_TENDENCIAL (sin episodio lateral) L01 queda apagada por gobierno y 01..05 corren normalmente', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  const c5 = makeLateralCapa5({
    snapshotId: 'INT-SNAP-05',
    currentPrice: 1.06690,
    h1Trend: 'ALCISTA',
    withMacroRange: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-05' });
  const neuronas = out.trail.neuronas ?? [];
  const l01 = neuronas.find(x => x.id === 'L01_defensa_limite');
  assert.ok(l01);
  assert.equal(l01.nullReason, 'DISABLED_BY_REGIME_GOVERNMENT');

  const n01 = neuronas.find(x => x.id === '01_trend_continua');
  assert.ok(n01);
  assert.notEqual(n01.nullReason, 'DISABLED_BY_REGIME_GOVERNMENT');
});
