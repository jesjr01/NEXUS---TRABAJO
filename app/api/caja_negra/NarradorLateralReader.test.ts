import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadNarradorLateralPayload } from './NarradorLateralReader';
import {
  CajaNegraNarradorLateral,
  NarradorGlobalLateral,
  type NarradorGlobalLateralInput,
} from '../../services/trading/library/narradores_globales/index';

function makeSampleInput(px: number, ts: string): NarradorGlobalLateralInput {
  return {
    timestampIso: ts,
    symbol: 'EURUSD',
    currentPrice: px,
    macroStructure: {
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
    macroTrend: {
      macro_trend_direction: 'LATERAL',
      macro_lateral_subtype: 'INDETERMINADO',
      macro_trend_strength_class: 'BAJA',
    },
  };
}

test('NLR-01 Carpeta inexistente retorna available=false sin lanzar error', () => {
  const missingDir = path.join(os.tmpdir(), 'nexus-nonexistent-narrador-lat-99999');
  const res = loadNarradorLateralPayload({ baseDir: missingDir });
  assert.equal(res.available, false);
  assert.equal(res.estadoActual, null);
  assert.deepEqual(res.indiceEpisodios, []);
  assert.equal(res.episodioSeleccionado, null);
});

test('NLR-02 Lee estado, índice, episodio activo y bitácora resumen_dia.md correctamente', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-nlr-reader-'));
  try {
    const caja = new CajaNegraNarradorLateral(tmpDir);
    const narrador = new NarradorGlobalLateral({}, caja.cargarEstado());

    const r1 = narrador.evaluar(makeSampleInput(1.07150, '2026-12-23T09:00:00.000Z'));
    caja.registrarCiclo({
      estado: narrador.getEstadoPersistente(),
      output: r1.output,
      episodioCerradoReciente: r1.episodioCerradoReciente,
      episodioCerradoPostReinicio: r1.episodioCerradoPostReinicio,
      esHitoSignificativo: r1.esHitoSignificativo,
    });

    const payload = loadNarradorLateralPayload({ baseDir: tmpDir, modo: 'SOLO_OBSERVACION' });
    assert.equal(payload.available, true);
    assert.equal(payload.modo, 'SOLO_OBSERVACION');
    assert.equal(payload.estadoActual?.ultimo_estado_regimen, 'LATERALIDAD_PROTEGIDA');
    assert.equal(payload.indiceEpisodios.length, 1);
    assert.equal(payload.episodioSeleccionado?.episodio_id, 'LAT-H1-20261223-01');
    assert.deepEqual(payload.fechasDisponibles, ['2026-12-23']);
    assert.equal(payload.fechaSeleccionada, '2026-12-23');
    assert.ok(payload.resumenDiaMarkdown?.includes('LAT-H1-20261223-01'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
