import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  CajaNegraNarradorLateral,
  NarradorGlobalLateral,
  type MacroStructureInput,
  type NarradorGlobalLateralInput,
} from './index';

function buildRangeStructure23Dic(opts: {
  includeInternalSupport106746?: boolean;
  includeRangeZone?: boolean;
  px?: number;
} = {}): MacroStructureInput {
  const {
    includeInternalSupport106746 = true,
    includeRangeZone = true,
    px = 1.06844,
  } = opts;

  const supports = [
    ...(includeInternalSupport106746
      ? [
          {
            level_ref: 'SUPPORT_8_P269_1.06746',
            type: 'SUPPORT' as const,
            price: 1.06746,
            zone_low: 1.06702,
            zone_high: 1.06790,
            strength: 0.64,
            relative_position: (px >= 1.06702 ? 'BELOW' : 'ABOVE') as 'BELOW' | 'ABOVE',
          },
        ]
      : []),
    {
      level_ref: 'SUPPORT_7_P183_1.06650',
      type: 'SUPPORT' as const,
      price: 1.06650,
      zone_low: 1.06580,
      zone_high: 1.06735,
      strength: 0.66,
      relative_position: 'BELOW' as const,
    },
  ];

  const resistances = [
    {
      level_ref: 'RESISTANCE_7_P253_1.07190',
      type: 'RESISTANCE' as const,
      price: 1.07190,
      zone_low: 1.07140,
      zone_high: 1.07240,
      strength: 0.64,
      relative_position: 'ABOVE' as const,
    },
    {
      level_ref: 'RESISTANCE_5_P161_1.07787',
      type: 'RESISTANCE' as const,
      price: 1.07787,
      zone_low: 1.07740,
      zone_high: 1.07830,
      strength: 0.55,
      relative_position: 'ABOVE' as const,
    },
  ];

  return {
    macro_range_zones: includeRangeZone
      ? [
          {
            range_ref: 'H1_RANGE_1.06626_1.07787',
            upper_bound: 1.07787,
            lower_bound: 1.06626,
            midpoint: 1.072065,
            width_pips: 116.1,
            upper_level_ref: 'RESISTANCE_5_P161_1.07787',
            lower_level_ref: 'SUPPORT_7_P183_1.06650',
          },
        ]
      : [],
    macro_support_levels: supports,
    macro_resistance_levels: resistances,
  };
}

function makeInput(overrides: Partial<NarradorGlobalLateralInput> = {}): NarradorGlobalLateralInput {
  const px = overrides.currentPrice ?? 1.07220;
  return {
    timestampIso: '2026-12-23T09:00:00.000Z',
    symbol: 'EURUSD',
    currentPrice: px,
    macroStructure: buildRangeStructure23Dic({ px }),
    macroTrend: {
      macro_trend_direction: 'LATERAL',
      macro_lateral_subtype: 'INDETERMINADO',
      macro_trend_strength_class: 'BAJA',
      macro_exhaustion_level: 'NINGUNO',
    },
    tacticalTrend: {
      trend_direction: 'LATERAL',
      trend_phase: 'CONTINUACION',
      force_classification: 'DEBIL',
    },
    operationalTrend: {
      trend_direction: 'LATERAL',
      trend_phase: 'CONTINUACION',
      force_classification: 'DEBIL',
    },
    direction: {
      m15: { direction: 'NEUTRAL', directional_score: -0.05, efficiency_ratio: 0.08 },
      m5: { direction: 'NEUTRAL', directional_score: -0.04, efficiency_ratio: 0.12 },
      micro: { micro_direction: 'NEUTRAL', micro_directional_state: 'NEUTRAL', micro_directional_score: 0.0 },
    },
    ...overrides,
  };
}

test('NL-01 Inicia episodio lateral H1, congela canal y desactiva familia tendencial', () => {
  const narrador = new NarradorGlobalLateral();
  const { output, esHitoSignificativo } = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T09:00:00.000Z',
      currentPrice: 1.07210,
    }),
  );

  assert.equal(esHitoSignificativo, true);
  assert.match(output.episodio_id ?? '', /^LAT-H1-20261223-01$/);
  assert.equal(output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
  assert.deepEqual(output.familias_habilitadas, ['LATERAL']);
  assert.equal(output.canal_h1?.piso_precio, 1.06626);
  assert.equal(output.canal_h1?.techo_precio, 1.07787);
  assert.ok(Math.abs((output.canal_h1?.midpoint ?? 0) - 1.072065) < 1e-6);
  assert.ok(output.alertas.includes('INICIO_LATERALIDAD_H1'));
});

test('NL-02 Cambio de Trend H1 a BAJISTA arriba del midpoint se clasifica como RECORRIDO_INTERNO sin romper lateralidad', () => {
  const narrador = new NarradorGlobalLateral();
  narrador.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.07350 }));

  const { output } = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T10:00:00.000Z',
      currentPrice: 1.07310, // MITAD_SUPERIOR (> 1.072065)
      macroTrend: {
        macro_trend_direction: 'BAJISTA',
        macro_lateral_subtype: 'NO_APLICA',
        macro_trend_strength_class: 'MEDIA',
        macro_exhaustion_level: 'NINGUNO',
      },
    }),
  );

  assert.equal(output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
  assert.equal(output.sub_estado, 'RECORRIDO_INTERNO');
  assert.deepEqual(output.familias_habilitadas, ['LATERAL']);
  assert.equal(output.ubicacion_precio?.mitad_canal, 'MITAD_SUPERIOR');
  assert.ok(output.lectura_pilares.cambio_h1_detectado?.includes('LATERAL -> BAJISTA'));
  assert.ok(output.alertas.includes('H1_CAMBIO_A_BAJISTA_INTERNO_EN_MITAD_SUPERIOR'));
});

test('NL-03 Precio debajo de midpoint y cerca de muro H1 con H1 BAJISTA emite ALERTA_ATAQUE_MURO y mantiene canal aunque parpadee range_zones', () => {
  const narrador = new NarradorGlobalLateral();
  narrador.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.07200 }));

  const { output } = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T11:30:00.000Z',
      currentPrice: 1.06810, // Debajo de midpoint (1.072065) y ~2p sobre muro interno 1.06746 (zona_high 1.06790)
      macroStructure: buildRangeStructure23Dic({ includeRangeZone: false, px: 1.06810 }),
      macroTrend: {
        macro_trend_direction: 'BAJISTA',
        macro_lateral_subtype: 'NO_APLICA',
        macro_trend_strength_class: 'ALTA',
      },
      direction: {
        m15: { direction: 'BEAR', directional_score: -0.22, efficiency_ratio: 0.25 },
        m5: { direction: 'BEAR', directional_score: -0.25, efficiency_ratio: 0.30 },
        micro: { micro_direction: 'BEAR', micro_directional_state: 'CLEAR', micro_directional_score: -0.9 },
      },
    }),
  );

  assert.equal(output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
  assert.equal(output.sub_estado, 'ALERTA_ATAQUE_MURO');
  assert.deepEqual(output.familias_habilitadas, ['LATERAL']);
  assert.equal(output.canal_h1?.muro_interno_vigilado?.level_ref, 'SUPPORT_8_P269_1.06746');
  assert.ok(output.alertas.includes('ALERTA_ATAQUE_MURO_H1'));
});

test('NL-04 Ruptura de muro interno 1.06746 abre TRANSICION_EN_DISPUTA con ambas familias activas y consulta neuronas activas (nunca N-GEO-05)', () => {
  const narrador = new NarradorGlobalLateral();
  narrador.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.06850 }));

  // Ataque y ruptura de muro interno 1.06746 [1.06702 - 1.06790]: precio 1.06672 dentro de frontera 1.06580-1.06735
  const { output } = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:00:00.000Z',
      currentPrice: 1.06672,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06672 }),
      macroTrend: {
        macro_trend_direction: 'BAJISTA',
        macro_trend_strength_class: 'MEDIA',
      },
      candles: {
        m15: { timeIso: '2026-12-23T13:45:00.000Z', open: 1.06758, high: 1.06760, low: 1.06666, close: 1.06672 },
      },
      activeNeuronDecisions: [
        { neuron_id: '01_trend_continua', familia: 'TREND', status: 'SEEKING_ENTRY', direction: 'SELL', motivo: 'PRICE_TO_LEVEL' },
        { neuron_id: 'N-GEO-05', familia: 'TREND', status: 'NO_ROMPE', direction: 'SELL', motivo: 'DEBE_IGNORARSE' },
      ],
    }),
  );

  assert.equal(output.estado_regimen, 'TRANSICION_EN_DISPUTA');
  assert.equal(output.sub_estado, 'ATACANDO_FRONTERA_FINAL');
  assert.deepEqual(output.familias_habilitadas, ['LATERAL', 'TREND']);
  assert.ok(output.alertas.includes('MURO_INTERNO_ROTO'));
  assert.equal(output.decisiones_neuronas_activas.length, 1);
  assert.equal(output.decisiones_neuronas_activas[0]?.neuron_id, '01_trend_continua');
});

test('NL-05 Precio 1.06641 dentro de zona frontera [1.06580-1.06735] no confirma salida tendencial; rechazo y retorno vuelve a PROTEGIDA', () => {
  const narrador = new NarradorGlobalLateral();
  narrador.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.06850 }));

  // Pasa a EN_DISPUTA tras romper 1.06746
  narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:00:00.000Z',
      currentPrice: 1.06641,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06641 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'MEDIA' },
      candles: {
        m15: { timeIso: '2026-12-23T13:45:00.000Z', open: 1.06758, high: 1.06760, low: 1.06635, close: 1.06641 },
      },
      direction: {
        m15: { direction: 'BEAR', directional_score: -0.40, efficiency_ratio: 0.35 },
        m5: { direction: 'BEAR', directional_score: -0.35, efficiency_ratio: 0.30 },
      },
    }),
  );

  // Siguiente vela: sigue dentro de zona [1.06580-1.06735] -> NO debe pasar a REGIMEN_TENDENCIAL
  const stillDispute = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:15:00.000Z',
      currentPrice: 1.06605,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06605 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'MEDIA' },
      candles: {
        m15: { timeIso: '2026-12-23T14:00:00.000Z', open: 1.06641, high: 1.06660, low: 1.06595, close: 1.06605 },
      },
    }),
  );
  assert.equal(stillDispute.output.estado_regimen, 'TRANSICION_EN_DISPUTA');

  // Rechazo y recuperación limpia por encima del muro interno roto 1.06790 -> vuelve a LATERALIDAD_PROTEGIDA
  const reclaimed = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T15:00:00.000Z',
      currentPrice: 1.06830,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: true, px: 1.06830 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'BAJA' },
      candles: {
        m15: { timeIso: '2026-12-23T14:45:00.000Z', open: 1.06690, high: 1.06840, low: 1.06680, close: 1.06830 },
      },
    }),
  );
  assert.equal(reclaimed.output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
  assert.equal(reclaimed.output.sub_estado, 'RECHAZO_Y_RETORNO');
  assert.deepEqual(reclaimed.output.familias_habilitadas, ['LATERAL']);
  assert.ok(reclaimed.output.alertas.includes('RECHAZO_EN_FRONTERA'));
});

test('NL-06 Salida confirmada debajo de 1.06580 con 2 cierres M15 + H1 BAJISTA + Dirección BEAR cierra episodio en REGIMEN_TENDENCIAL', () => {
  const narrador = new NarradorGlobalLateral();
  narrador.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.06850 }));

  // Paso 1: rompe muro interno -> EN_DISPUTA
  narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:00:00.000Z',
      currentPrice: 1.06650,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06650 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'ALTA' },
      candles: {
        m15: { timeIso: '2026-12-23T13:45:00.000Z', open: 1.06750, high: 1.06755, low: 1.06640, close: 1.06650 },
      },
    }),
  );

  // Paso 2: primer cierre M15 fuera de zona (< 1.06580) aún espera segundo cierre M15 o cierre H1
  const firstOut = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:15:00.000Z',
      currentPrice: 1.06550,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06550 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'ALTA' },
      candles: {
        m15: { timeIso: '2026-12-23T14:00:00.000Z', open: 1.06650, high: 1.06655, low: 1.06540, close: 1.06550 },
      },
      direction: {
        m15: { direction: 'BEAR', directional_score: -0.45, efficiency_ratio: 0.40 },
        m5: { direction: 'BEAR', directional_score: -0.50, efficiency_ratio: 0.42 },
      },
    }),
  );
  assert.equal(firstOut.output.estado_regimen, 'TRANSICION_EN_DISPUTA');
  assert.equal(firstOut.output.sub_estado, 'ROMPIO_FRONTERA_SIN_CONSOLIDAR');

  // Paso 3: segundo cierre M15 consecutivo fuera (< 1.06580) confirma REGIMEN_TENDENCIAL
  const confirmed = narrador.evaluar(
    makeInput({
      timestampIso: '2026-12-23T14:30:00.000Z',
      currentPrice: 1.06510,
      macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06510 }),
      macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'ALTA' },
      candles: {
        m15: { timeIso: '2026-12-23T14:15:00.000Z', open: 1.06550, high: 1.06560, low: 1.06500, close: 1.06510 },
      },
      direction: {
        m15: { direction: 'BEAR', directional_score: -0.52, efficiency_ratio: 0.46 },
        m5: { direction: 'BEAR', directional_score: -0.55, efficiency_ratio: 0.48 },
      },
    }),
  );
  assert.equal(confirmed.output.estado_regimen, 'REGIMEN_TENDENCIAL');
  assert.equal(confirmed.output.sub_estado, 'SALIDA_CONFIRMADA');
  assert.deepEqual(confirmed.output.familias_habilitadas, ['TREND']);
  assert.equal(confirmed.episodioCerradoReciente?.motivo_cierre, 'SALIDA_BAJISTA_CONFIRMADA');
});

test('NL-07 Persiste episodio, estado activo, índice y resumen_dia.md en carpeta propia de Caja Negra sin mezclar logs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-narrador-lat-'));
  try {
    const caja = new CajaNegraNarradorLateral(tmpDir);
    const narrador = new NarradorGlobalLateral({}, caja.cargarEstado());

    const step1 = narrador.evaluar(
      makeInput({
        timestampIso: '2026-12-23T09:00:00.000Z',
        currentPrice: 1.06850,
      }),
    );
    caja.registrarCiclo({
      estado: narrador.getEstadoPersistente(),
      output: step1.output,
      episodioCerradoReciente: step1.episodioCerradoReciente,
      esHitoSignificativo: step1.esHitoSignificativo,
    });

    assert.equal(fs.existsSync(path.join(tmpDir, 'estado_activo.json')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'indice_episodios.json')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'diario', '2026-12-23', 'resumen_dia.md')), true);
    assert.equal(
      fs.existsSync(path.join(tmpDir, 'diario', '2026-12-23', 'episodios', 'LAT-H1-20261223-01.json')),
      true,
    );

    // Simular reinicio recargando desde disco aún dentro de la frontera [1.06580-1.06735] tras romper muro interno
    const narradorReiniciado = new NarradorGlobalLateral({}, caja.cargarEstado());
    const step2 = narradorReiniciado.evaluar(
      makeInput({
        timestampIso: '2026-12-23T14:00:00.000Z',
        currentPrice: 1.06660,
        macroStructure: buildRangeStructure23Dic({ includeInternalSupport106746: false, px: 1.06660 }),
        macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'ALTA' },
        candles: {
          h1: { timeIso: '2026-12-23T13:00:00.000Z', open: 1.06760, high: 1.06780, low: 1.06650, close: 1.06660 },
          m15: { timeIso: '2026-12-23T13:45:00.000Z', open: 1.06750, high: 1.06755, low: 1.06650, close: 1.06660 },
        },
        direction: {
          m15: { direction: 'BEAR', directional_score: -0.45, efficiency_ratio: 0.38 },
        },
      }),
    );
    assert.equal(step2.output.estado_regimen, 'TRANSICION_EN_DISPUTA');
    assert.equal(step2.output.episodio_id, 'LAT-H1-20261223-01');

    const indice = caja.cargarIndice();
    assert.equal(indice.length, 1);
    assert.equal(indice[0]?.episodio_id, 'LAT-H1-20261223-01');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('NL-08 Reconciliación post-reinicio: si el precio sigue dentro de muros protegidos, retoma el episodio y emite VERIFICACION_POST_REINICIO', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-narrador-reboot-ok-'));
  try {
    const caja = new CajaNegraNarradorLateral(tmpDir);
    const n1 = new NarradorGlobalLateral({}, caja.cargarEstado());
    const r1 = n1.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.07100 }));
    caja.registrarCiclo({
      estado: n1.getEstadoPersistente(),
      output: r1.output,
      episodioCerradoReciente: r1.episodioCerradoReciente,
      episodioCerradoPostReinicio: r1.episodioCerradoPostReinicio,
      esHitoSignificativo: r1.esHitoSignificativo,
    });

    // Simular apagón y reinicio 2 horas después con el precio todavía dentro del rango [1.06626-1.07787]
    const n2 = new NarradorGlobalLateral({}, caja.cargarEstado());
    const r2 = n2.evaluar(
      makeInput({
        timestampIso: '2026-12-23T11:00:00.000Z',
        currentPrice: 1.06840,
        macroStructure: buildRangeStructure23Dic({ includeRangeZone: false, px: 1.06840 }),
      }),
    );

    assert.equal(r2.episodioCerradoPostReinicio, null);
    assert.equal(r2.output.episodio_id, 'LAT-H1-20261223-01');
    assert.equal(r2.output.estado_regimen, 'LATERALIDAD_PROTEGIDA');
    assert.ok(r2.output.alertas.includes('VERIFICACION_POST_REINICIO'));
    assert.ok(r2.output.narrativa_humana.includes('Verificación post-reinicio'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('NL-09 Reconciliación post-reinicio: si durante el corte el precio rompió la lateralidad, cierra el episodio previo en disco', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-narrador-reboot-break-'));
  try {
    const caja = new CajaNegraNarradorLateral(tmpDir);
    const n1 = new NarradorGlobalLateral({}, caja.cargarEstado());
    const r1 = n1.evaluar(makeInput({ timestampIso: '2026-12-23T09:00:00.000Z', currentPrice: 1.07100 }));
    caja.registrarCiclo({
      estado: n1.getEstadoPersistente(),
      output: r1.output,
      episodioCerradoReciente: r1.episodioCerradoReciente,
      episodioCerradoPostReinicio: r1.episodioCerradoPostReinicio,
      esHitoSignificativo: r1.esHitoSignificativo,
    });

    // Reinicio tras corte: el precio ya cerró H1 por debajo de 1.06580 (fuera de frontera) y sin nuevo range_zones
    const n2 = new NarradorGlobalLateral({}, caja.cargarEstado());
    const r2 = n2.evaluar(
      makeInput({
        timestampIso: '2026-12-23T15:00:00.000Z',
        currentPrice: 1.06420,
        macroStructure: buildRangeStructure23Dic({ includeRangeZone: false, includeInternalSupport106746: false, px: 1.06420 }),
        macroTrend: { macro_trend_direction: 'BAJISTA', macro_trend_strength_class: 'ALTA' },
        candles: {
          h1: { timeIso: '2026-12-23T14:00:00.000Z', open: 1.06640, high: 1.06650, low: 1.06410, close: 1.06420 },
        },
      }),
    );

    assert.ok(r2.episodioCerradoPostReinicio);
    assert.equal(r2.episodioCerradoPostReinicio?.episodio_id, 'LAT-H1-20261223-01');
    assert.equal(r2.episodioCerradoPostReinicio?.motivo_cierre, 'CIERRE_TRAS_REINICIO_SALIDA_BAJISTA');
    assert.equal(r2.output.estado_regimen, 'REGIMEN_TENDENCIAL');
    assert.equal(r2.output.episodio_id, null);

    caja.registrarCiclo({
      estado: n2.getEstadoPersistente(),
      output: r2.output,
      episodioCerradoReciente: r2.episodioCerradoReciente,
      episodioCerradoPostReinicio: r2.episodioCerradoPostReinicio,
      esHitoSignificativo: r2.esHitoSignificativo,
    });

    const indice = caja.cargarIndice();
    assert.equal(indice.length, 1);
    assert.equal(indice[0]?.motivo_cierre, 'CIERRE_TRAS_REINICIO_SALIDA_BAJISTA');
    assert.equal(caja.cargarEstado()?.episodio_activo, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
