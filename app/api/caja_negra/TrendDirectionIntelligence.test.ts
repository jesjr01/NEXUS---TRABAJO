import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TDCandleTrendDirPoint, TDTimeframe } from './TrendDirectionNarrator';
import {
  computeTrendDirectionIntelligence,
  persistDailyIntelligenceFile,
  listDailyIntelArchives,
} from './TrendDirectionIntelligence';

function makePoint(opts: {
  tf: TDTimeframe;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  trend?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  trendClass?: string;
  trendExh?: boolean;
  dir?: 'BULL' | 'BEAR' | 'NEUTRAL';
  dirScore?: number;
  dirClear?: boolean;
  dirAdx?: number;
  dirExh?: string | null;
  micro?: 'BULL' | 'BEAR' | 'NEUTRAL' | null;
}): TDCandleTrendDirPoint {
  const iso = new Date(opts.time * 1000).toISOString();
  const dateKey = iso.slice(0, 10);
  const tr = opts.trend ?? 'LATERAL';
  const trCan: 'BULL' | 'BEAR' | 'NEUTRAL' | 'NONE' =
    tr === 'ALCISTA' ? 'BULL' : tr === 'BAJISTA' ? 'BEAR' : 'NEUTRAL';
  const d = opts.dir ?? 'NEUTRAL';
  const dCan: 'BULL' | 'BEAR' | 'NEUTRAL' | 'NONE' =
    d === 'BULL' ? 'BULL' : d === 'BEAR' ? 'BEAR' : 'NEUTRAL';
  const mic = opts.micro === undefined ? null : opts.micro;
  const micCan: 'BULL' | 'BEAR' | 'NEUTRAL' | 'NONE' =
    mic === 'BULL' ? 'BULL' : mic === 'BEAR' ? 'BEAR' : mic === 'NEUTRAL' ? 'NEUTRAL' : 'NONE';

  const isTrDir = trCan === 'BULL' || trCan === 'BEAR';
  const isDDir = dCan === 'BULL' || dCan === 'BEAR';
  const relation =
    isTrDir && isDDir
      ? trCan === dCan
        ? 'ALINEADOS'
        : 'CONFLICTO'
      : isTrDir
        ? 'DESFASADO_SOLO_TREND'
        : isDDir
          ? 'DESFASADO_SOLO_DIR'
          : 'AMBOS_NEUTRAL';

  return {
    time: opts.time,
    timeIso: iso,
    dateKey,
    timeframe: opts.tf,
    source: 'C5_LIVE',
    open: opts.open,
    high: opts.high,
    low: opts.low,
    close: opts.close,
    volume: 100,
    trend: {
      direction: tr,
      canonical: trCan,
      phase: tr === 'LATERAL' ? 'CONSOLIDATION' : 'IMPULSE',
      forceClass: opts.trendClass ?? (tr === 'LATERAL' ? 'LATERAL_LOW' : 'STRONG'),
      forceScore: tr === 'LATERAL' ? 20 : 78,
      ageCandles: 3,
      exhausted: opts.trendExh ?? false,
      exhaustionLevel: opts.trendExh ? 'HIGH' : 'NONE',
    },
    direction: {
      bias: d,
      canonical: dCan,
      score: opts.dirScore ?? (d === 'NEUTRAL' ? 0 : 0.72),
      clear: opts.dirClear ?? (d !== 'NEUTRAL'),
      strengthClass: d === 'NEUTRAL' ? 'FLAT' : 'STRONG',
      adx: opts.dirAdx ?? 26,
      er: 0.45,
      persistenceClass: 'STABLE',
      exhaustion: opts.dirExh ?? null,
      isDiagnosticOnly: false,
    },
    micro:
      opts.tf === 'M5' && mic !== null
        ? {
            bias: mic,
            canonical: micCan,
            state: mic === 'NEUTRAL' ? 'FLAT' : 'IMPULSE',
            score: mic === 'NEUTRAL' ? 0 : 0.8,
            strengthClass: mic === 'NEUTRAL' ? 'LOW' : 'HIGH',
            run: mic === 'NEUTRAL' ? 0 : 2,
          }
        : null,
    relation,
  };
}

async function runTests() {
  const baseSec = Math.floor(Date.parse('2026-12-24T12:00:00Z') / 1000);
  const m5: TDCandleTrendDirPoint[] = [];
  const m15: TDCandleTrendDirPoint[] = [];
  const h1: TDCandleTrendDirPoint[] = [];

  // Construir escenario realista de 36 velas M5 (3 horas), 12 velas M15, 3 velas H1:
  // Tramo 1 (bars 0..9): Caída de 1.1020 -> 1.1000 (pivot low en bar 8)
  //   - Trend H1 = BAJISTA (divergiendo luego vs Dir H1 BULL para probar divergencia)
  //   - Dir H1 = BULL (clara) desde bar 6+
  // Tramo 2 (bars 10..29): Fuerte giro alcista (+16 pips, de 1.1000 a 1.1016):
  //   - Micro M5 gira BULL en bar 9 (+1 vela desde pivot 8)
  //   - Dir M5 gira BULL en bar 10 (+2 velas)
  //   - Trend M5 gira ALCISTA en bar 12 (+4 velas)
  //   - Dir M15 gira BULL en bar 11
  //   - Trend M15 gira ALCISTA en bar 15
  // Tramo 3 (bars 30..35): Se mantiene lateral/fuerte arriba (1.1014) para verificar activos vs cerrados
  const prices: Array<{ o: number; h: number; l: number; c: number }> = [];
  let px = 1.1018;
  for (let i = 0; i < 36; i++) {
    if (i < 8) {
      const o = px;
      const c = Number((px - 0.00022).toFixed(5));
      prices.push({ o, h: Number((o + 0.00005).toFixed(5)), l: Number((c - 0.00004).toFixed(5)), c });
      px = c;
    } else if (i === 8) {
      // Pivot low claro (~1.0998)
      const o = px;
      const c = 1.1000;
      prices.push({ o, h: o + 0.00004, l: 1.0998, c });
      px = c;
    } else if (i >= 9 && i <= 26) {
      // Rally sostenido hasta ~1.1016 (+18 pips sobre pivot 1.0998)
      const step = 0.0001;
      const o = px;
      const c = Number((px + step).toFixed(5));
      prices.push({ o, h: Number((c + 0.00006).toFixed(5)), l: Number((o - 0.00003).toFixed(5)), c });
      px = c;
    } else {
      const o = px;
      const c = Number((px - 0.00002).toFixed(5));
      prices.push({ o, h: Number((o + 0.00004).toFixed(5)), l: Number((c - 0.00004).toFixed(5)), c });
      px = c;
    }
  }

  for (let i = 0; i < 36; i++) {
    const t = baseSec + i * 300;
    const p = prices[i];
    const micro = i >= 9 ? 'BULL' : i <= 6 ? 'BEAR' : 'NEUTRAL';
    const dir5 = i >= 10 ? 'BULL' : i <= 7 ? 'BEAR' : 'NEUTRAL';
    const trend5 = i >= 12 ? 'ALCISTA' : i <= 8 ? 'BAJISTA' : 'LATERAL';
    m5.push(
      makePoint({
        tf: 'M5',
        time: t,
        open: p.o,
        high: p.h,
        low: p.l,
        close: p.c,
        trend: trend5,
        dir: dir5,
        micro,
      }),
    );
  }

  for (let j = 0; j < 12; j++) {
    const slice = prices.slice(j * 3, j * 3 + 3);
    const t = baseSec + j * 900;
    const dir15 = j >= 3 ? 'BULL' : 'BEAR';
    const trend15 = j >= 5 ? 'ALCISTA' : j <= 2 ? 'BAJISTA' : 'LATERAL';
    m15.push(
      makePoint({
        tf: 'M15',
        time: t,
        open: slice[0].o,
        high: Math.max(...slice.map(x => x.h)),
        low: Math.min(...slice.map(x => x.l)),
        close: slice[slice.length - 1].c,
        trend: trend15,
        dir: dir15,
      }),
    );
  }

  // H1: barra 0 BAJISTA/BULL (divergencia opuesta al giro), barra 1 LATERAL/BULL, barra 2 ALCISTA/BULL mientras M5/M15 suben fuerte
  const h1Count = Math.floor(m5.length / 12);
  for (let h = 0; h < h1Count; h++) {
    const slice = prices.slice(h * 12, h * 12 + 12);
    const t = baseSec + h * 3600;
    const trendH1 = h === 0 ? 'BAJISTA' : 'LATERAL';
    const dirH1 = 'BULL';
    h1.push(
      makePoint({
        tf: 'H1',
        time: t,
        open: slice[0].o,
        high: Math.max(...slice.map(x => x.h)),
        low: Math.min(...slice.map(x => x.l)),
        close: slice[slice.length - 1].c,
        trend: trendH1,
        dir: dirH1,
        dirClear: true,
        dirScore: 0.85,
      }),
    );
  }

  const candlesByTf = { H1: h1, M15: m15, M5: m5 };
  const payload = computeTrendDirectionIntelligence({
    candlesByTf,
    scopeLabel: 'TEST_SUITE',
  });

  // 1. Live Board
  assert.equal(payload.liveBoard.trendLine.h1?.directionRaw, 'LATERAL');
  assert.equal(payload.liveBoard.directionLine.h1?.directionRaw, 'BULL');
  assert.equal(payload.liveBoard.trendLine.m5?.directionRaw, 'ALCISTA');
  assert.equal(payload.liveBoard.directionLine.micro?.directionRaw, 'BULL');
  assert.ok(payload.liveBoard.contrasts.alignedBullCount >= 5, 'Debe contar >=5 pilares BULL en vivo');
  assert.equal(payload.liveBoard.contrasts.dominantBias, 'BULL');

  // 2. Trackers activos y eventos individuales
  assert.ok(payload.activePillarTrackers.length >= 5, 'Debe haber trackers activos en cola');
  const m5DirStats = payload.individualStats.find(s => s.pillar === 'DIR_M5');
  assert.ok(m5DirStats && m5DirStats.totalEvents >= 2, 'DIR_M5 debe detectar tramo BEAR inicial + BULL');
  const bullDirM5 = payload.recentPillarEvents.find(
    e => e.pillar === 'DIR_M5' && e.bias === 'BULL',
  );
  assert.ok(bullDirM5, 'Debe existir evento DIR_M5 BULL');
  assert.ok(bullDirM5.mfePips >= 12, `DIR_M5 BULL debe medir MFE >= 12p (obtuvo ${bullDirM5.mfePips})`);
  assert.equal(bullDirM5.coupled, true);
  assert.ok(
    bullDirM5.pipBucket === '10-13p' || bullDirM5.pipBucket === '>=15p',
    `Bucket esperado fuerte, fue ${bullDirM5.pipBucket}`,
  );

  // 3. Olas de reacción y velocidad de liderazgo
  assert.ok(payload.recentReactionWaves.length >= 1, 'Debe agrupar ola alcista de múltiples pilares');
  const bullWave = payload.recentReactionWaves.find(w => w.bias === 'BULL');
  assert.ok(bullWave, 'Debe existir ola BULL');
  assert.ok(bullWave.steps.length >= 3, 'La ola BULL debe enlazar >=3 pilares');
  const microSpeed = payload.speedStats.find(s => s.pillar === 'MICRO_M5');
  assert.ok(microSpeed && microSpeed.appearancesInWaves >= 1);

  // 4. Combinaciones 1 vs 2 vs 3+
  assert.ok(payload.tierStats.length >= 2, 'Debe generar comparativa por tiers');
  const multiTier = payload.tierStats.find(t => t.pillarCount >= 3);
  assert.ok(multiTier && multiTier.avgMfePips >= 10, 'Combo 3+ debe mostrar mayor recorrido');

  // 5. Divergencias (Trend H1 BAJISTA vs Dir H1 BULL en hora 1 + M15/M5 contra Trend H1)
  assert.ok(payload.divergenceStats.length >= 1, 'Debe detectar divergencias H1/LowerTF');
  const h1Opp = payload.recentDivergences.find(
    d => d.scope === 'H1_TREND_VS_DIR' && d.subtype === 'H1_CONFLICTO_OPUESTO',
  );
  assert.ok(h1Opp, 'Debe detectar conflicto opuesto Trend 1H BAJISTA vs Dir 1H BULL');
  assert.equal(h1Opp.winner, 'DIR_DOMINA', 'En el rally alcista Dir 1H BULL debe resultar ganadora');

  // 6. Reversiones (>=8p) y lag en velas M5
  assert.ok(payload.recentReversals.length >= 1, 'Debe detectar pivot alcista >= 8p');
  const bullRev = payload.recentReversals.find(r => r.newBias === 'BULL');
  assert.ok(bullRev, 'Debe detectar reversión alcista en bar 8');
  assert.ok(bullRev.maxRunPips >= 15, `Recorrido de reversión esperado >= 15p, fue ${bullRev.maxRunPips}`);
  assert.equal(bullRev.reactionLagBars.MICRO_M5, 1, 'Micro 5M debe reaccionar en +1 vela');
  assert.equal(bullRev.reactionLagBars.DIR_M5, 2, 'Dir 5M debe reaccionar en +2 velas');
  assert.equal(bullRev.reactionLagBars.TREND_M5, 4, 'Trend 5M debe reaccionar en +4 velas');

  // 7. Persistencia diaria en archivos separados
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-intel-test-'));
  try {
    const saved = await persistDailyIntelligenceFile(tmpDir, '2026-12-24', candlesByTf);
    assert.ok(saved, 'Debe guardar archivo diario trend_dir_intel_2026-12-24.json');
    assert.ok(fs.existsSync(saved.jsonPath), 'Archivo persistido debe existir en disco');
    const archives = listDailyIntelArchives(tmpDir);
    assert.equal(archives.length, 1);
    assert.equal(archives[0].dateKey, '2026-12-24');
    assert.ok(archives[0].pillarEventsCount > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('TrendDirectionIntelligence.test.ts: ALL 7 SECTIONS PASSED');
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
