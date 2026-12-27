import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  FAMILIAS_NEURONAS_CAPA6,
  GobiernoRegimenCapa6,
  resolverFamiliaDeNeurona,
} from './GobiernoRegimenCapa6';
import type { Capa5Output } from './types/Capa6Contracts';
import type { NeuronResponse } from './types/NeuronResponse';

function makeCapa5Mock(currentPrice: number): Capa5Output {
  return {
    structure: {} as any,
    execution: {} as any,
    trend: {
      macro_h1: {
        macro_trend_direction: 'BAJISTA',
        macro_lateral_subtype: 'NO_APLICA',
        macro_trend_strength_class: 'MEDIA',
        macro_exhaustion_level: 'NINGUNO',
        macro_exhaustion_via: 'NINGUNO',
      },
      tactical_m15: { trend_direction: 'LATERAL', trend_phase: 'CONTINUACION', force_classification: 'DEBIL' },
      operational_m5: {
        trend_direction: 'ALCISTA',
        trend_phase: 'INICIO',
        force_classification: 'MODERADA',
        current_price: currentPrice,
      },
    } as any,
    direction: {
      tactical: { direction: 'BULL', directional_score: 0.12, directional_persistence: { efficiency_ratio: 0.13 } },
      operational: { direction: 'BULL', directional_score: 0.32, directional_persistence: { efficiency_ratio: 0.31 } },
      micro: { micro_direction: 'BULL', micro_directional_state: 'CLEAR', micro_directional_score: 1.0 },
    } as any,
    trigger: {
      impulse: { impulse_side: 'NEUTRAL', force_state: 'CHOPPY_WEAK', entry_force_score: 0 },
    } as any,
    liquidity: {} as any,
    risk: {} as any,
    c1_payload: undefined,
    snapshotId: 'TICK-TEST-001',
    ngeo05_context: {
      snapshotId: 'TICK-TEST-001',
      symbol: 'EURUSD',
      pipSize: 0.0001,
      structure: {
        h1: {
          macro_range_zones: [
            {
              range_ref: 'H1_RANGE_1.06626_1.07787',
              upper_bound: 1.07787,
              lower_bound: 1.06626,
              midpoint: 1.072065,
              width_pips: 116.1,
              upper_level_ref: 'RESISTANCE_5_P161_1.07787',
              lower_level_ref: 'SUPPORT_7_P183_1.06650',
            },
          ],
          macro_support_levels: [
            {
              level_ref: 'SUPPORT_8_P269_1.06746',
              type: 'SUPPORT',
              price: 1.06746,
              zone_low: 1.06702,
              zone_high: 1.06790,
              strength: 0.64,
              relative_position: 'BELOW',
            },
            {
              level_ref: 'SUPPORT_7_P183_1.06650',
              type: 'SUPPORT',
              price: 1.06650,
              zone_low: 1.06580,
              zone_high: 1.06735,
              strength: 0.66,
              relative_position: 'BELOW',
            },
          ],
          macro_resistance_levels: [
            {
              level_ref: 'RESISTANCE_5_P161_1.07787',
              type: 'RESISTANCE',
              price: 1.07787,
              zone_low: 1.07740,
              zone_high: 1.07830,
              strength: 0.55,
              relative_position: 'ABOVE',
            },
          ],
        },
      },
    },
    narrador_global_context: {
      timestampIso: '2026-12-23T16:35:00.000Z',
      symbol: 'EURUSD',
      candles: {
        h1: { timeIso: '2026-12-23T16:00:00.000Z', open: 1.06724, high: 1.06756, low: 1.06668, close: 1.06741 },
        m15: { timeIso: '2026-12-23T16:15:00.000Z', open: 1.06721, high: 1.06745, low: 1.06710, close: 1.06741 },
        m5: { timeIso: '2026-12-23T16:30:00.000Z', open: 1.06730, high: 1.06746, low: 1.06725, close: 1.06741 },
      },
    },
  };
}

test('GR-01 Clasifica explícitamente las 5 neuronas actuales en familia TREND y L01/L02 en LATERAL', () => {
  assert.deepEqual([...FAMILIAS_NEURONAS_CAPA6.TREND], [
    '01_trend_continua',
    '02_reversion',
    '03_pullback',
    '04_rebote',
    '05_ruptura',
  ]);
  assert.deepEqual([...FAMILIAS_NEURONAS_CAPA6.LATERAL], ['L01_defensa_limite', 'L02_recorrido_interior']);
  assert.equal(resolverFamiliaDeNeurona('03_pullback'), 'TREND');
  assert.equal(resolverFamiliaDeNeurona('L01_defensa_limite'), 'LATERAL');
  assert.equal(resolverFamiliaDeNeurona('L02_recorrido_interior'), 'LATERAL');
});

test('GR-02 Modo SOLO_OBSERVACION no bloquea neuronas y registra discrepancia cuando 03_pullback dispara en LATERALIDAD_PROTEGIDA', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-gobierno-obs-'));
  try {
    const gov = new GobiernoRegimenCapa6({ modo: 'SOLO_OBSERVACION', baseDir: tmpDir });
    const c5 = makeCapa5Mock(1.06741);

    const pre = gov.antesDeNeuronas(c5);
    assert.ok(pre);
    assert.equal(pre.modo, 'SOLO_OBSERVACION');
    assert.equal(pre.output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
    assert.deepEqual(pre.familiasRecomendadasPorObservador, ['LATERAL']);
    assert.ok(pre.neuronasApagadasPorObservador.includes('03_pullback'));
    // En SOLO_OBSERVACION no bloquea la ejecución real
    assert.equal(pre.permiteEjecutarNeurona('03_pullback'), true);
    assert.equal(pre.permiteEjecutarNeurona('01_trend_continua'), true);

    const respuestasMock: NeuronResponse[] = [
      {
        questionId: '03_pullback',
        interpretation: 'FAVORABLE',
        value: 'BUY',
        confidence: 1,
        implications: ['ENTRY_FOUND'],
        metadata: { status: 'ENTRY_FOUND', entry: { direction: 'BUY', motivo: 'PULLBACK_AT_DESTINATION' } },
      } as any,
      {
        questionId: 'N-GEO-05',
        interpretation: 'FAVORABLE',
        value: 'ROMPE',
        confidence: 1,
        implications: [],
        metadata: { verdict: 'ROMPE' },
      } as any,
    ];

    const post = gov.despuesDeNeuronas({
      pre,
      respuestasEstrategia: respuestasMock,
      k1Output: { action: 'BUY' } as any,
    });

    assert.ok(post);
    assert.equal(post.discrepanciaDetectada, true);
    assert.ok(post.comparativaObservador?.includes('03_pullback=ENTRY_FOUND(BUY)'));
    assert.ok(post.comparativaObservador?.includes('FAMILIA TREND APAGADA'));
    // Nunca incluye N-GEO-05 en decisiones observadas
    assert.equal(
      post.regimenObservador.decisiones_neuronas_activas.some(d => d.neuron_id === 'N-GEO-05'),
      false,
    );

    const md = fs.readFileSync(path.join(tmpDir, 'diario', '2026-12-23', 'resumen_dia.md'), 'utf8');
    assert.ok(md.includes('Comparativa Sistema vs Observador'));
    assert.ok(md.includes('03_pullback=ENTRY_FOUND(BUY)'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GR-03 Modo GOBIERNO_ACTIVO enciende solo LATERAL en LATERALIDAD_PROTEGIDA y ambas familias en TRANSICION_EN_DISPUTA', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-gobierno-act-'));
  try {
    const gov = new GobiernoRegimenCapa6({ modo: 'GOBIERNO_ACTIVO', baseDir: tmpDir });
    const c5 = makeCapa5Mock(1.06741);

    // Ciclo 1: LATERALIDAD_PROTEGIDA -> solo LATERAL habilitada
    const preLat = gov.antesDeNeuronas(c5);
    assert.ok(preLat);
    assert.equal(preLat.modo, 'GOBIERNO_ACTIVO');
    assert.equal(preLat.output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
    assert.deepEqual(preLat.familiasRecomendadasPorObservador, ['LATERAL']);
    assert.equal(preLat.permiteEjecutarNeurona('L01_defensa_limite'), true);
    assert.equal(preLat.permiteEjecutarNeurona('L02_recorrido_interior'), true);
    assert.equal(preLat.permiteEjecutarNeurona('01_trend_continua'), false);
    assert.equal(preLat.permiteEjecutarNeurona('03_pullback'), false);
    assert.equal(preLat.permiteEjecutarNeurona('05_ruptura'), false);

    // Ciclo 2: Ruptura de muro interno SUPPORT_8_P269_1.06746 -> TRANSICION_EN_DISPUTA -> ambas familias habilitadas
    const c5Disputa = makeCapa5Mock(1.06690);
    (c5Disputa as any).snapshotId = 'TICK-TEST-002';
    (c5Disputa as any).ngeo05_context.snapshotId = 'TICK-TEST-002';
    (c5Disputa as any).ngeo05_context.structure.h1.macro_support_levels = [
      {
        level_ref: 'SUPPORT_7_P183_1.06650',
        type: 'SUPPORT',
        price: 1.06650,
        zone_low: 1.06580,
        zone_high: 1.06735,
        strength: 0.66,
        relative_position: 'BELOW',
      },
    ];
    (c5Disputa as any).narrador_global_context.timestampIso = '2026-12-23T16:40:00.000Z';
    (c5Disputa as any).narrador_global_context.candles.m15 = {
      timeIso: '2026-12-23T16:30:00.000Z',
      open: 1.06741,
      high: 1.06745,
      low: 1.06685,
      close: 1.06690,
    };
    const preDisputa = gov.antesDeNeuronas(c5Disputa);
    assert.ok(preDisputa);
    assert.equal(preDisputa.output.estado_regimen, 'TRANSICION_EN_DISPUTA');
    assert.deepEqual(preDisputa.familiasRecomendadasPorObservador, ['LATERAL', 'TREND']);
    assert.equal(preDisputa.permiteEjecutarNeurona('L01_defensa_limite'), true);
    assert.equal(preDisputa.permiteEjecutarNeurona('L02_recorrido_interior'), true);
    assert.equal(preDisputa.permiteEjecutarNeurona('01_trend_continua'), true);
    assert.equal(preDisputa.permiteEjecutarNeurona('03_pullback'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
