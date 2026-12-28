import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Capa6Pipeline } from './Capa6Pipeline';
import { gobiernoRegimenCapa6, resolverFamiliaDeNeurona } from './GobiernoRegimenCapa6';
import { resetL01DefensaLimiteMemory, resetL02RecorridoInteriorMemory } from './Neurons/index';
import type { Capa5Output } from './types/Capa6Contracts';

function makeInteriorLateralCapa5(opts: {
  snapshotId: string;
  currentPrice?: number;
  includeFirstWall?: boolean;
  includeSecondWall?: boolean;
  favorableImpulse?: boolean;
  h1Trend?: 'LATERAL' | 'ALCISTA' | 'BAJISTA';
  withMacroRange?: boolean;
}): Capa5Output {
  const px = opts.currentPrice ?? 1.0700; // 35% de [1.06650..1.07650], fuera de bandas 0..20 / 80..100
  const includeFirstWall = opts.includeFirstWall !== false;
  const includeSecondWall = opts.includeSecondWall !== false;
  const favorable = opts.favorableImpulse !== false;

  const firstWall = includeFirstWall
    ? {
        wall_ref: 'M5_RES_1.07100',
        wall_type: 'RESISTANCE' as const,
        primary_timeframe: 'M5' as const,
        price: 1.0710,
        zone_low: 1.07096,
        zone_high: 1.07104,
        distance_to_zone_pips: 9.6,
        strength: favorable ? 0.3 : 0.5,
        wall_class: favorable ? ('WEAK' as const) : ('MODERATE' as const),
        strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
        strength_class: favorable ? 'WEAK' : 'MODERATE',
        strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
        touches: 3,
        rejections: 1,
        observed_rejection: true,
        status: 'ACTIVE',
        active_barrier: true,
      }
    : null;

  const nextWall =
    includeFirstWall && includeSecondWall
      ? {
          wall_ref: 'M15_RES_1.07320',
          wall_type: 'RESISTANCE' as const,
          primary_timeframe: 'M15' as const,
          price: 1.0732,
          zone_low: 1.07315,
          zone_high: 1.07325,
          distance_to_zone_pips: 31.5,
          strength: 0.65,
          wall_class: 'STRONG' as const,
          strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
          strength_class: 'MODERATE',
          strength_class_basis: 'RELATIVE_QUARTILE_CURRENT_CYCLE',
          touches: 3,
          rejections: 1,
          observed_rejection: true,
          status: 'ACTIVE',
          active_barrier: true,
        }
      : null;

  const m5Resistances = firstWall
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
          strength_basis: firstWall.strength_basis,
          strength_class: firstWall.strength_class,
          strength_class_basis: firstWall.strength_class_basis,
          touches: firstWall.touches,
          rejections: firstWall.rejections,
          observed_rejection: firstWall.observed_rejection,
          status: 'ACTIVE',
          active_barrier: true,
        },
      ]
    : [];

  const m15Resistances = nextWall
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
          strength_basis: nextWall.strength_basis,
          strength_class: nextWall.strength_class,
          strength_class_basis: nextWall.strength_class_basis,
          touches: nextWall.touches,
          rejections: nextWall.rejections,
          observed_rejection: nextWall.observed_rejection,
          status: 'ACTIVE',
          active_barrier: true,
        },
      ]
    : [];

  const macroRangeZones =
    opts.withMacroRange !== false
      ? [
          {
            range_ref: 'H1_RANGE_1.06650_1.07650',
            upper_bound: 1.0765,
            lower_bound: 1.0665,
            midpoint: 1.0715,
            width_pips: 100.0,
            upper_level_ref: 'RESISTANCE_H1_1.07650',
            lower_level_ref: 'SUPPORT_H1_1.06650',
          },
        ]
      : [];

  return {
    snapshotId: opts.snapshotId,
    candle_closed: true,
    current_price: px,
    price_data: { open: px - 0.0002, high: px + 0.0001, low: px - 0.0003, close: px },
    c1_payload: {
      atr_absolute: 0.00045,
      atr_pips: 4.5,
      spread_pips: 0.6,
      min_sl_allowed_pips: 4.0,
      volume_avg_20: 100,
      is_volume_confirmation: true,
      is_volume_divergence: false,
      churn_detected: false,
      enrichedCandles: [
        {
          time: 1797400000,
          open: px - 0.0002,
          high: px + 0.0001,
          low: px - 0.0003,
          close: px,
          volume: 120,
          atr: 0.00045,
          volatility_z: 0.2,
        },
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
        exhaustion_detected: false,
        current_price: px,
        current_atr: 0.00045,
        candle_closed: true,
        geometry_history: {
          floors: [{ label: 'HL', price: 1.0694 }],
          ceilings: [{ label: 'LH', price: 1.0736 }],
          last_protected_floor: 1.0690,
          last_protected_ceiling: 1.0740,
        },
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
      operational: { pullback_event: { phase: 'CONFIRMED' } },
    } as any,
    direction: {
      macro: { direction: 'BULL', directional_score: 0.5 },
      tactical: {
        direction: 'BULL',
        directional_score: 0.55,
        directional_persistence: { efficiency_ratio: 0.42 },
      },
      operational: {
        direction: 'BULL',
        directional_score: 0.65,
        is_direction_clear: true,
        directional_strength: { adx: 24 },
        directional_persistence: { efficiency_ratio: 0.38 },
      },
      micro: {
        micro_direction: 'BULL',
        micro_directional_state: 'CLEAR',
        micro_directional_score: 0.85,
        micro_efficiency_ratio: 0.65,
        micro_directional_strength_class: 'STRONG',
      },
    } as any,
    trigger: {
      snapshotId: opts.snapshotId,
      impulse: {
        impulse_side: 'BULL',
        force_state: favorable ? 'FRESH_EXPANSION' : 'MODERATE_STEADY',
        entry_force_score: favorable ? 0.84 : 0.45,
        efficiency_ratio: favorable ? 0.7 : 0.35,
        exhaustion_detected: false,
        trigger_confirmed: true,
        trigger_direction: 'ALCISTA',
        trigger_strength: favorable ? 0.85 : 0.5,
        trigger_efficiency_ratio: favorable ? 0.7 : 0.35,
        continuation_capacity: favorable ? 0.78 : 0.25,
        exhaustion_risk: favorable ? 0.12 : 0.65,
        remaining_potential_pips: favorable ? 25.0 : 4.0,
        projected_run_pips: favorable ? 30.0 : 6.0,
        execution_speed: favorable ? 1.4 : 0.6,
        impulse_ready: favorable,
        is_impulse_ready: favorable,
        trigger_data: {
          is_trigger_confirmed: true,
          micro_direction: 'ALCISTA',
          micro_force_score: 0.72,
          micro_impulse_pips: 2.5,
        },
      },
      entryPrecision: {
        execution_timing_score: 0.8,
      },
      microstructure: {
        fakeout_probability: 0.1,
        liquidity_trap_risk: 0.1,
        manipulation_risk: 0.1,
      },
    } as any,
    risk: {
      environment_state: 'clean',
      risk_state: 'NORMAL',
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
        nearest_resistance_price: firstWall ? firstWall.price : 1.0765,
        nearest_support_price: 1.0665,
      },
      bearish_path: {
        distance_to_first_support_pips: 10.0,
        sl_structural_pips: 6.0,
        tp1_micro_scalp_pips: 6.0,
        tp2_standard_scalp_pips: 14.0,
        nearest_support_price: 1.0665,
        nearest_resistance_price: 1.0765,
      },
      operational: {
        current_price: px,
        operational_obstacles_above: m5Resistances,
        operational_resistance_levels: m5Resistances,
        operational_support_levels: [
          {
            level_ref: 'M5_SUP_1.06900',
            type: 'SUPPORT',
            timeframe: 'M5',
            price: 1.069,
            zone_low: 1.06895,
            zone_high: 1.06905,
            distance_from_current_price_pips: 9.5,
            relative_position: 'BELOW',
            strength: 0.65,
            status: 'ACTIVE',
            active_barrier: true,
          },
        ],
      },
      tactical: {
        current_price: px,
        tactical_obstacles_above: m15Resistances,
        tactical_resistance_levels: m15Resistances,
        tactical_support_levels: [],
      },
      macro: {
        macro_range_zones: macroRangeZones,
        macro_support_levels: [
          {
            level_ref: 'SUPPORT_H1_1.06650',
            type: 'SUPPORT',
            price: 1.0665,
            zone_low: 1.0664,
            zone_high: 1.06675,
            strength: 0.72,
            relative_position: 'BELOW',
          },
        ],
        macro_resistance_levels: [
          {
            level_ref: 'RESISTANCE_H1_1.07650',
            type: 'RESISTANCE',
            price: 1.0765,
            zone_low: 1.0764,
            zone_high: 1.0766,
            strength: 0.72,
            relative_position: 'ABOVE',
          },
        ],
      },
    } as any,
    event_memory: { events: [] } as any,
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
                strength_basis: firstWall.strength_basis,
                distance_from_current_price_pips: firstWall.distance_to_zone_pips,
                source_level_ref: firstWall.wall_ref,
                source: 'SUPPORT_RESISTANCE_ENGINE',
              }
            : null,
          operational_resistance_levels: m5Resistances,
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
          tactical_resistance_levels: m15Resistances,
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
              price: 1.0665,
              zone_low: 1.0664,
              zone_high: 1.06675,
              strength: 0.72,
              relative_position: 'BELOW',
            },
          ],
          macro_resistance_levels: [
            {
              level_ref: 'RESISTANCE_H1_1.07650',
              type: 'RESISTANCE',
              price: 1.0765,
              zone_low: 1.0764,
              zone_high: 1.0766,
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
        volume_avg_20: 100,
        is_volume_confirmation: true,
        is_volume_divergence: false,
        churn_detected: false,
        enrichedCandles: [
          {
            time: 1797400000,
            open: px - 0.0002,
            high: px + 0.0001,
            low: px - 0.0003,
            close: px,
            volume: 120,
            atr: 0.00045,
            volatility_z: 0.2,
          },
        ],
      },
    } as any,
    narrador_global_context: {
      timestampIso: '2026-12-27T11:30:00.000Z',
      symbol: 'EURUSD',
      candles: {
        h1: { timeIso: '2026-12-27T11:00:00.000Z', open: 1.0695, high: 1.0702, low: 1.0692, close: px },
        m15: { timeIso: '2026-12-27T11:15:00.000Z', open: 1.0696, high: 1.0701, low: 1.0695, close: px },
        m5: { timeIso: '2026-12-27T11:25:00.000Z', open: 1.0698, high: 1.0701, low: 1.0697, close: px },
      },
    } as any,
  } as unknown as Capa5Output;
}

test('INT-L02-01 En LATERALIDAD_PROTEGIDA interior (35%), 01..05 apagadas, L01 fuera de borde y L02 decide NO_ROMPE propio (sin N-GEO-05) -> FIRST_WALL', () => {
  assert.equal(resolverFamiliaDeNeurona('L02_recorrido_interior'), 'LATERAL');
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  resetL02RecorridoInteriorMemory();

  const c5 = makeInteriorLateralCapa5({
    snapshotId: 'INT-L02-SNAP-01',
    favorableImpulse: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-L02-01' });
  const neuronas = out.trail.neuronas ?? [];

  for (const trendId of ['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura']) {
    const n = neuronas.find(x => x.id === trendId);
    assert.ok(n, `Falta respuesta de ${trendId}`);
    assert.equal(n.nullReason, 'DISABLED_BY_REGIME_GOVERNMENT');
  }

  const l01 = neuronas.find(x => x.id === 'L01_defensa_limite');
  assert.ok(l01);
  assert.equal((l01.metadata as any)?.not_applicable_reason, 'NOT_AT_CHANNEL_LIMIT');

  const l02 = neuronas.find(x => x.id === 'L02_recorrido_interior');
  assert.ok(l02);
  assert.equal((l02.metadata as any)?.status, 'ENTRY_FOUND');
  assert.equal((l02.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'NO_ROMPE');
  assert.equal((l02.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'FIRST_WALL');
  assert.equal(out.trail.k1Output?.action, 'BUY');
  assert.equal((out.trail.k1Output as any)?.radarResult?.selectedStrategy, 'L02_recorrido_interior');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L02_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'NO_ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'FIRST_WALL');
});

test('INT-L02-02 L02 emite ROMPE propio con nextWall -> selecciona SECOND_WALL sin N-GEO-05', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  resetL02RecorridoInteriorMemory();

  const c5 = makeInteriorLateralCapa5({
    snapshotId: 'INT-L02-SNAP-02',
    favorableImpulse: true,
    includeFirstWall: true,
    includeSecondWall: true,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-L02-02' });
  const l02 = (out.trail.neuronas ?? []).find(x => x.id === 'L02_recorrido_interior');
  assert.equal((l02?.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'ROMPE');
  assert.equal((l02?.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'SECOND_WALL');
  assert.equal(out.trail.k1Output?.action, 'BUY');
  assert.equal((out.trail.k1Output as any)?.radarResult?.selectedStrategy, 'L02_recorrido_interior');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L02_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'SECOND_WALL');
});

test('INT-L02-02B L02 emite ROMPE pero no existe segundo muro -> NO_SECOND_WALL_AFTER_BREAKOUT (no retrocede a FIRST_WALL)', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  resetL02RecorridoInteriorMemory();

  const c5 = makeInteriorLateralCapa5({
    snapshotId: 'INT-L02-SNAP-02B',
    favorableImpulse: true,
    includeFirstWall: true,
    includeSecondWall: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-L02-02B' });
  const l02 = (out.trail.neuronas ?? []).find(x => x.id === 'L02_recorrido_interior');
  assert.equal((l02?.metadata as any)?.entry?.expansion_breakout_evaluation?.breakout_verdict, 'ROMPE');
  assert.equal((l02?.metadata as any)?.entry?.expansion_breakout_evaluation?.pipeline_wall_selection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.equal(out.trail.rejectCode, 'NO_EXECUTABLE_WALL_AHEAD');
  assert.equal(out.trail.ngeo05Audit?.breakoutAuthority, 'L02_EXPANSION_BREAKOUT');
  assert.equal(out.trail.ngeo05Audit?.verdict, 'ROMPE');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'NO_SECOND_WALL_AFTER_BREAKOUT');
});

test('INT-L02-03 L02 sin muro estructural por delante (solo MIDPOINT) -> REJECTED_GEOMETRY / NO_EXECUTABLE_WALL_AHEAD', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  resetL02RecorridoInteriorMemory();

  const c5 = makeInteriorLateralCapa5({
    snapshotId: 'INT-L02-SNAP-03',
    includeFirstWall: false,
    includeSecondWall: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-L02-03' });
  assert.equal(out.decision, null);
  assert.equal(out.trail.finalStatus, 'REJECTED_GEOMETRY');
  assert.equal(out.trail.rejectCode, 'NO_EXECUTABLE_WALL_AHEAD');
  assert.equal(out.trail.ngeo05Audit?.wallSelection, 'NO_EXECUTABLE_WALL_AHEAD');
});

test('INT-L02-04 En REGIMEN_TENDENCIAL (sin episodio lateral) L02 queda apagada por gobierno', () => {
  gobiernoRegimenCapa6.reset();
  resetL01DefensaLimiteMemory();
  resetL02RecorridoInteriorMemory();

  const c5 = makeInteriorLateralCapa5({
    snapshotId: 'INT-L02-SNAP-04',
    h1Trend: 'ALCISTA',
    withMacroRange: false,
  });

  const out = Capa6Pipeline.run({ c5, model: null, traceId: 'TRACE-INT-L02-04' });
  const neuronas = out.trail.neuronas ?? [];
  const l02 = neuronas.find(x => x.id === 'L02_recorrido_interior');
  assert.ok(l02);
  assert.equal(l02.nullReason, 'DISABLED_BY_REGIME_GOVERNMENT');
});
