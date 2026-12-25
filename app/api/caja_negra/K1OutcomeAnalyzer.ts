import fs from 'fs';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';
import { normalizeCanonicalDir, type CanonicalDir } from './ForensicNarrator';
import type { ParsedBlackboxEvent } from './route';

export type K1NeuronCode = 'N-01' | 'N-02' | 'N-03' | 'N-04' | 'N-05';
export type PillarStance = 'FAVOR' | 'CONTRA' | 'LATERAL' | 'SIN_DATO';
export type K1PillarKey = 'trendH1' | 'dirH1' | 'trendM15' | 'trendM5' | 'dirM15' | 'dirM5' | 'dirMicro' | 'trigger';
export type K1MoveOutcome = 'EXITO_25P' | 'BUENA' | 'PRODUCTIVA' | 'CORTA' | 'PERDEDORA' | 'EN_CURSO' | 'SIN_VELAS';
export type K1TrackEndReason = 'HIT_25P' | 'REVERSED' | 'TIMEOUT_48V' | 'ACTIVE' | 'NO_BARS';

export interface K1PillarStat {
  key: K1PillarKey;
  label: string;
  totalWithData: number;
  favorCount: number;
  contraCount: number;
  lateralCount: number;
  favorPct: number;
  contraPct: number;
  lateralPct: number;
  avgMfeWhenFavor: number | null;
  avgMfeWhenContra: number | null;
  avgMfeWhenLateral: number | null;
  winRateFavorPct: number | null;   // >= 5 pips
  winRateContraPct: number | null;  // >= 5 pips
}

export interface K1ScaleBuckets {
  b0_5: number;     // < 5p
  b5_10: number;    // 5..9.9p
  b10_15: number;   // 10..14.9p
  b15_20: number;   // 15..19.9p
  b20_25: number;   // >= 20p (hasta techo 25p+)
}

export interface K1NeuronSummary {
  code: K1NeuronCode | 'GLOBAL_K1';
  label: string;
  totalK1Approved: number;
  executedFinal: number;
  blockedK2C7: number;
  evaluatedWithBars: number;
  productiveCount: number; // >= 5 pips
  goodCount: number;       // >= 10 pips
  hit25Count: number;      // >= 25 pips
  productivePct: number;
  avgMfePips: number | null;
  avgMaePips: number | null;
  avgMfeExecuted: number | null;
  avgMfeBlocked: number | null;
  scaleBuckets: K1ScaleBuckets;
  pillars: Record<K1PillarKey, K1PillarStat>;
}

export interface K1CombinationStat {
  signature: string;
  shortLabel: string;
  count: number;
  productiveCount: number;
  winRatePct: number;
  avgMfePips: number;
  avgMaePips: number;
  contraPillars: string[];
  neurons: string[];
}

export interface K1EvaluatedEvent {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  action: 'BUY' | 'SELL';
  neurons: K1NeuronCode[];
  primaryNeuron: K1NeuronCode | null;
  finalStatus: 'APROBADA' | 'RECHAZADA' | 'ERROR';
  decisionLayer: 'K1' | 'K2' | 'C7' | 'TOTAL';
  verdictLabel: string;
  entryPrice: number | null;
  entryBarTime: number | null;
  pillars: Record<K1PillarKey, { stance: PillarStance; raw: string }>;
  comboSignature: string;
  comboShort: string;
  mfePips: number | null;     // limitado a 25.0p para escala uniforme
  rawMfePips: number | null;  // MFE real observado sin recorte
  maePips: number | null;
  netEndPips: number | null;
  barsTracked: number;
  barsToPeak: number | null;
  endReason: K1TrackEndReason;
  outcome: K1MoveOutcome;
}

export interface K1OutcomeAnalysisPayload {
  updatedAt: number;
  documentPath: string;
  jsonPath: string;
  capTargetPips: number;
  maxFollowBars: number;
  totalK1Events: number;
  evaluatedEventsCount: number;
  global: K1NeuronSummary;
  byNeuron: Record<K1NeuronCode, K1NeuronSummary>;
  topWinningCombos: K1CombinationStat[];
  topLosingCombos: K1CombinationStat[];
  events: K1EvaluatedEvent[];
}

interface OhlcvM5Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

const CAP_TARGET_PIPS = 25.0;
const REVERSE_STOP_PIPS = 10.0;
const MAX_FOLLOW_BARS = 48; // 4h en M5

export const NEURON_META: Array<{ id: string; code: K1NeuronCode; label: string }> = [
  { id: '01_trend_continua', code: 'N-01', label: '01 Trend Continua' },
  { id: '02_reversion', code: 'N-02', label: '02 Reversión' },
  { id: '03_pullback', code: 'N-03', label: '03 Pullback' },
  { id: '04_rebote', code: 'N-04', label: '04 Rebote' },
  { id: '05_ruptura', code: 'N-05', label: '05 Ruptura' },
];

const PILLAR_DEFS: Array<{ key: K1PillarKey; label: string; short: string }> = [
  { key: 'trendH1', label: 'Trend H1', short: 'TH1' },
  { key: 'dirH1', label: 'Dirección 1H', short: 'DH1' },
  { key: 'trendM15', label: 'Trend M15', short: 'T15' },
  { key: 'trendM5', label: 'Trend M5', short: 'T5' },
  { key: 'dirM15', label: 'Dirección 15M', short: 'D15' },
  { key: 'dirM5', label: 'Dirección 5M', short: 'D5' },
  { key: 'dirMicro', label: 'MicroDir M5', short: 'MIC' },
  { key: 'trigger', label: 'Trigger M5', short: 'TRG' },
];

function extractTickKey(str: string): string {
  const m = str.match(/TICK-\d{8}-\d{6}-\d+/);
  return m ? m[0] : str;
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function isK1ApprovedEvent(ev: ParsedBlackboxEvent): boolean {
  if (!ev || (ev.action !== 'BUY' && ev.action !== 'SELL')) return false;
  if (ev.status === 'APROBADA') return true;
  if (ev.decisionLayer === 'K2' || ev.decisionLayer === 'C7' || ev.decisionLayer === 'TOTAL') return true;
  if (typeof ev.k1Status === 'string' && ev.k1Status.toUpperCase().startsWith('APROBADA')) return true;
  return false;
}

function extractWinningNeurons(ev: ParsedBlackboxEvent): K1NeuronCode[] {
  const found: K1NeuronCode[] = [];
  const list = ev.c6_neuronas || ev.neuronas;
  if (Array.isArray(list)) {
    for (const n of list) {
      const id = String(n?.id || n?.questionId || '');
      const cfg = NEURON_META.find(m => m.id === id);
      if (!cfg) continue;
      const imps: string[] = Array.isArray(n?.implications) ? n.implications : [];
      if (n?.metadata?.status === 'ENTRY_FOUND' || n?.value === 'ENTRY_FOUND' || imps.includes('ENTRY_FOUND')) {
        if (!found.includes(cfg.code)) found.push(cfg.code);
      }
    }
  }
  if (found.length === 0 && typeof ev.approvalReason === 'string') {
    for (const cfg of NEURON_META) {
      if (ev.approvalReason.includes(cfg.id) && !found.includes(cfg.code)) {
        found.push(cfg.code);
      }
    }
  }
  if (found.length === 0 && ev.k1Output?.radarResult?.selectedStrategy) {
    const sel = String(ev.k1Output.radarResult.selectedStrategy);
    const cfg = NEURON_META.find(m => m.id === sel);
    if (cfg) found.push(cfg.code);
  }
  return found;
}

function evalStance(rawDir: string | null | undefined, want: 'BULL' | 'BEAR'): PillarStance {
  const c: CanonicalDir = normalizeCanonicalDir(rawDir);
  if (c === 'NONE') return 'SIN_DATO';
  if (c === 'NEUTRAL') return 'LATERAL';
  return c === want ? 'FAVOR' : 'CONTRA';
}

function extractPillars(
  ev: ParsedBlackboxEvent,
  action: 'BUY' | 'SELL',
): Record<K1PillarKey, { stance: PillarStance; raw: string }> {
  const want: 'BULL' | 'BEAR' = action === 'BUY' ? 'BULL' : 'BEAR';
  const f = ev.forensic;
  const h1Raw = f?.trends?.h1?.direction ?? 'N/A';
  const d1Raw = f?.directions?.h1?.direction ?? 'N/A';
  const m15Raw = f?.trends?.m15?.direction ?? 'N/A';
  const m5Raw = f?.trends?.m5?.direction ?? 'N/A';
  const d15Raw = f?.directions?.m15?.direction ?? 'N/A';
  const d5Raw = f?.directions?.m5?.direction ?? 'N/A';
  const microRaw = f?.directions?.micro?.direction ?? 'N/A';

  const trigDirRaw = f?.trigger?.microDirection || f?.trigger?.impulseSide || 'N/A';
  const trigConf = Boolean(f?.trigger?.isTriggerConfirmed || f?.trigger?.isImpulseReady);
  const trigBaseStance = evalStance(trigDirRaw, want);
  const trigLabel = f?.trigger ? `${trigDirRaw}${trigConf ? ' (OK)' : ' (sin conf)'}` : 'N/A';

  return {
    trendH1: { stance: evalStance(h1Raw, want), raw: String(h1Raw) },
    dirH1: { stance: evalStance(d1Raw, want), raw: String(d1Raw) },
    trendM15: { stance: evalStance(m15Raw, want), raw: String(m15Raw) },
    trendM5: { stance: evalStance(m5Raw, want), raw: String(m5Raw) },
    dirM15: { stance: evalStance(d15Raw, want), raw: String(d15Raw) },
    dirM5: { stance: evalStance(d5Raw, want), raw: String(d5Raw) },
    dirMicro: { stance: evalStance(microRaw, want), raw: String(microRaw) },
    trigger: { stance: trigBaseStance, raw: trigLabel },
  };
}

function loadM5Bars(panelStorageDir: string): OhlcvM5Bar[] {
  const byTime = new Map<number, OhlcvM5Bar>();
  const addList = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const r of list) {
      let t = Number((r as any)?.time ?? (r as any)?.timestamp ?? 0);
      if (t > 1e11) t = Math.floor(t / 1000);
      const open = Number((r as any)?.open);
      const high = Number((r as any)?.high);
      const low = Number((r as any)?.low);
      const close = Number((r as any)?.close);
      if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(close) || close <= 0) continue;
      byTime.set(t, {
        time: t,
        open: Number.isFinite(open) ? open : close,
        high: Number.isFinite(high) ? Math.max(high, Number.isFinite(open) ? open : close, close) : close,
        low: Number.isFinite(low) ? Math.min(low, Number.isFinite(open) ? open : close, close) : close,
        close,
      });
    }
  };

  // 1. Fuente secundaria: archivos MT5-RAW-M5 más recientes en CAJA_NEGRA (contienen buffer de ~2600 velas reales)
  try {
    const scalpingDir = nexusPath('CAJA_NEGRA', 'EURUSD', 'SCALPING');
    if (fs.existsSync(scalpingDir)) {
      const days = fs.readdirSync(scalpingDir).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      for (const d of days.slice(-7)) {
        const apDir = path.join(scalpingDir, d, 'APROBADA');
        if (!fs.existsSync(apDir)) continue;
        const raws = fs.readdirSync(apDir).filter(f => f.includes('MT5-RAW-M5') && f.endsWith('.json')).sort();
        if (raws.length === 0) continue;
        const lastRaw = JSON.parse(fs.readFileSync(path.join(apDir, raws[raws.length - 1]), 'utf8'));
        addList(lastRaw?.trace);
      }
    }
  } catch {
    // continuar con siguientes fuentes
  }

  // 2. Fuente archivada: secciones diarias 24h de trend_direccion/daily y estado acumulado
  try {
    const tdDaily = path.join(panelStorageDir, 'trend_direccion', 'daily');
    if (fs.existsSync(tdDaily)) {
      for (const f of fs.readdirSync(tdDaily).filter(x => x.endsWith('.json')).sort()) {
        const j = JSON.parse(fs.readFileSync(path.join(tdDaily, f), 'utf8'));
        addList(j?.candlesByTf?.M5);
      }
    }
    const tdState = path.join(panelStorageDir, 'trend_direccion', 'trend_dir_state.json');
    if (fs.existsSync(tdState)) {
      const j = JSON.parse(fs.readFileSync(tdState, 'utf8'));
      addList(j?.candlesByTf?.M5);
    }
  } catch {
    // continuar
  }

  // 3. Fuente viva prioritaria: mercado_velas/ohlcv_store.json
  try {
    const file = nexusPath('mercado_velas', 'ohlcv_store.json');
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      addList(raw?.['EURUSD:M5']);
    }
  } catch {
    // fail-silent
  }

  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function findEntryBarIdx(bars: OhlcvM5Bar[], ev: ParsedBlackboxEvent, c5Trace?: any): number {
  if (bars.length === 0) return -1;
  let targetTime: number | null = null;

  const snapId = c5Trace?.trend_state?.operational_m5?.snapshot_id ?? c5Trace?.trend_state?.snapshotId;
  if (typeof snapId === 'string') {
    const m = snapId.match(/M5-(\d{9,13})/);
    if (m) {
      const n = Number(m[1]);
      targetTime = n > 1e11 ? Math.floor(n / 1000) : n;
    }
  }
  if (targetTime == null && Number.isFinite(ev.timestamp) && ev.timestamp > 0) {
    const sec = ev.timestamp > 1e11 ? Math.floor(ev.timestamp / 1000) : Math.floor(ev.timestamp);
    targetTime = Math.floor(sec / 300) * 300;
  }
  if (targetTime == null) return -1;

  // Búsqueda binaria de la barra exacta o la barra inmediatamente anterior dentro de +-300s
  let lo = 0;
  let hi = bars.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time === targetTime) return mid;
    if (bars[mid].time < targetTime) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best >= 0 && Math.abs(targetTime - bars[best].time) <= 300) return best;
  if (best + 1 < bars.length && Math.abs(bars[best + 1].time - targetTime) <= 300) return best + 1;
  return -1;
}

function measureExcursionUntilStopOr25(
  bars: OhlcvM5Bar[],
  entryIdx: number,
  entryPrice: number,
  action: 'BUY' | 'SELL',
): {
  mfePips: number | null;
  rawMfePips: number | null;
  maePips: number | null;
  netEndPips: number | null;
  barsTracked: number;
  barsToPeak: number | null;
  endReason: K1TrackEndReason;
  outcome: K1MoveOutcome;
} {
  if (entryIdx < 0 || entryIdx >= bars.length) {
    return {
      mfePips: null,
      rawMfePips: null,
      maePips: null,
      netEndPips: null,
      barsTracked: 0,
      barsToPeak: null,
      endReason: 'NO_BARS',
      outcome: 'SIN_VELAS',
    };
  }

  let rawMfe = 0;
  let mae = 0;
  let barsTracked = 0;
  let barsToPeak: number | null = null;
  let lastNet = 0;
  let endReason: K1TrackEndReason = 'ACTIVE';

  for (let k = 1; k <= MAX_FOLLOW_BARS && entryIdx + k < bars.length; k++) {
    const b = bars[entryIdx + k];
    barsTracked = k;

    const fav = action === 'BUY' ? (b.high - entryPrice) * 10000 : (entryPrice - b.low) * 10000;
    const adv = action === 'BUY' ? (entryPrice - b.low) * 10000 : (b.high - entryPrice) * 10000;
    lastNet = action === 'BUY' ? (b.close - entryPrice) * 10000 : (entryPrice - b.close) * 10000;

    if (fav > rawMfe) {
      rawMfe = fav;
      barsToPeak = k;
    }
    if (adv > mae) mae = adv;

    // 1. Alcanzó la meta de +25 pips
    if (rawMfe >= CAP_TARGET_PIPS) {
      endReason = 'HIT_25P';
      break;
    }

    // 2. Movimiento terminado por giro contrario claro:
    //    - Retroceso directo >= 10p sin haber superado +5p
    //    - O retroceso >= 10p desde el pico logrado si ya había avanzado >= 5p
    const drawdownFromPeak = rawMfe - lastNet;
    if ((mae >= REVERSE_STOP_PIPS && rawMfe < 5) || (rawMfe >= 5 && drawdownFromPeak >= REVERSE_STOP_PIPS)) {
      endReason = 'REVERSED';
      break;
    }

    if (k === MAX_FOLLOW_BARS) {
      endReason = 'TIMEOUT_48V';
    }
  }

  if (barsTracked === 0) {
    return {
      mfePips: 0,
      rawMfePips: 0,
      maePips: 0,
      netEndPips: 0,
      barsTracked: 0,
      barsToPeak: null,
      endReason: 'ACTIVE',
      outcome: 'EN_CURSO',
    };
  }

  const cappedMfe = Math.min(CAP_TARGET_PIPS, Math.max(0, rawMfe));
  let outcome: K1MoveOutcome = 'EN_CURSO';
  if (endReason === 'ACTIVE' && barsTracked < 3 && cappedMfe < 5) {
    outcome = 'EN_CURSO';
  } else if (cappedMfe >= 20) {
    outcome = 'EXITO_25P';
  } else if (cappedMfe >= 10) {
    outcome = 'BUENA';
  } else if (cappedMfe >= 5) {
    outcome = 'PRODUCTIVA';
  } else if (cappedMfe >= 2 && mae < REVERSE_STOP_PIPS) {
    outcome = 'CORTA';
  } else {
    outcome = 'PERDEDORA';
  }

  return {
    mfePips: round1(cappedMfe),
    rawMfePips: round1(Math.max(0, rawMfe)),
    maePips: round1(Math.max(0, mae)),
    netEndPips: round1(lastNet),
    barsTracked,
    barsToPeak,
    endReason,
    outcome,
  };
}

export function buildNeuronSummary(
  code: K1NeuronCode | 'GLOBAL_K1',
  label: string,
  events: K1EvaluatedEvent[],
): K1NeuronSummary {
  const executed = events.filter(e => e.finalStatus === 'APROBADA');
  const blocked = events.filter(e => e.finalStatus !== 'APROBADA');
  const withBars = events.filter(e => e.mfePips != null && e.barsTracked > 0);
  const execBars = executed.filter(e => e.mfePips != null && e.barsTracked > 0);
  const blkBars = blocked.filter(e => e.mfePips != null && e.barsTracked > 0);

  const productive = withBars.filter(e => (e.mfePips ?? 0) >= 5);
  const good = withBars.filter(e => (e.mfePips ?? 0) >= 10);
  const hit25 = withBars.filter(e => (e.mfePips ?? 0) >= 25);

  const avg = (arr: number[]) => (arr.length > 0 ? round2(arr.reduce((s, v) => s + v, 0) / arr.length) : null);

  const buckets: K1ScaleBuckets = { b0_5: 0, b5_10: 0, b10_15: 0, b15_20: 0, b20_25: 0 };
  for (const ev of withBars) {
    const m = ev.mfePips ?? 0;
    if (m >= 20) buckets.b20_25++;
    else if (m >= 15) buckets.b15_20++;
    else if (m >= 10) buckets.b10_15++;
    else if (m >= 5) buckets.b5_10++;
    else buckets.b0_5++;
  }

  const pillars = {} as Record<K1PillarKey, K1PillarStat>;
  for (const def of PILLAR_DEFS) {
    const getStance = (e: K1EvaluatedEvent): PillarStance => e.pillars?.[def.key]?.stance ?? 'SIN_DATO';
    const comparable = events.filter(e => getStance(e) !== 'SIN_DATO');
    const fav = comparable.filter(e => getStance(e) === 'FAVOR');
    const con = comparable.filter(e => getStance(e) === 'CONTRA');
    const lat = comparable.filter(e => getStance(e) === 'LATERAL');

    const favBars = fav.filter(e => e.mfePips != null && e.barsTracked > 0);
    const conBars = con.filter(e => e.mfePips != null && e.barsTracked > 0);
    const latBars = lat.filter(e => e.mfePips != null && e.barsTracked > 0);

    const n = comparable.length;
    pillars[def.key] = {
      key: def.key,
      label: def.label,
      totalWithData: n,
      favorCount: fav.length,
      contraCount: con.length,
      lateralCount: lat.length,
      favorPct: n > 0 ? Math.round((fav.length / n) * 100) : 0,
      contraPct: n > 0 ? Math.round((con.length / n) * 100) : 0,
      lateralPct: n > 0 ? Math.round((lat.length / n) * 100) : 0,
      avgMfeWhenFavor: avg(favBars.map(e => e.mfePips!)),
      avgMfeWhenContra: avg(conBars.map(e => e.mfePips!)),
      avgMfeWhenLateral: avg(latBars.map(e => e.mfePips!)),
      winRateFavorPct: favBars.length > 0 ? Math.round((favBars.filter(e => e.mfePips! >= 5).length / favBars.length) * 100) : null,
      winRateContraPct: conBars.length > 0 ? Math.round((conBars.filter(e => e.mfePips! >= 5).length / conBars.length) * 100) : null,
    };
  }

  return {
    code,
    label,
    totalK1Approved: events.length,
    executedFinal: executed.length,
    blockedK2C7: blocked.length,
    evaluatedWithBars: withBars.length,
    productiveCount: productive.length,
    goodCount: good.length,
    hit25Count: hit25.length,
    productivePct: withBars.length > 0 ? Math.round((productive.length / withBars.length) * 100) : 0,
    avgMfePips: avg(withBars.map(e => e.mfePips!)),
    avgMaePips: avg(withBars.map(e => e.maePips ?? 0)),
    avgMfeExecuted: avg(execBars.map(e => e.mfePips!)),
    avgMfeBlocked: avg(blkBars.map(e => e.mfePips!)),
    scaleBuckets: buckets,
    pillars,
  };
}

export function buildComboRankings(events: K1EvaluatedEvent[]): {
  winners: K1CombinationStat[];
  losers: K1CombinationStat[];
} {
  const groups = new Map<string, K1EvaluatedEvent[]>();
  for (const ev of events) {
    if (ev.mfePips == null || ev.barsTracked === 0) continue;
    const list = groups.get(ev.comboSignature) || [];
    list.push(ev);
    groups.set(ev.comboSignature, list);
  }

  const allStats: K1CombinationStat[] = [];
  for (const [sig, list] of groups.entries()) {
    const prod = list.filter(e => (e.mfePips ?? 0) >= 5).length;
    const avgMfe = round2(list.reduce((s, e) => s + (e.mfePips ?? 0), 0) / list.length);
    const avgMae = round2(list.reduce((s, e) => s + (e.maePips ?? 0), 0) / list.length);
    const contraPillars = PILLAR_DEFS
      .filter(d => list[0].pillars?.[d.key]?.stance === 'CONTRA')
      .map(d => d.label);
    const neurons = Array.from(new Set(list.flatMap(e => e.neurons)));
    allStats.push({
      signature: sig,
      shortLabel: list[0].comboShort,
      count: list.length,
      productiveCount: prod,
      winRatePct: Math.round((prod / list.length) * 100),
      avgMfePips: avgMfe,
      avgMaePips: avgMae,
      contraPillars,
      neurons,
    });
  }

  const winners = [...allStats]
    .filter(c => c.avgMfePips >= 5 || c.winRatePct >= 50)
    .sort((a, b) => b.winRatePct - a.winRatePct || b.avgMfePips - a.avgMfePips || b.count - a.count)
    .slice(0, 6);

  const losers = [...allStats]
    .filter(c => c.winRatePct < 60 || c.avgMaePips > c.avgMfePips)
    .sort((a, b) => a.winRatePct - b.winRatePct || a.avgMfePips - b.avgMfePips || b.avgMaePips - a.avgMaePips)
    .slice(0, 6);

  return { winners, losers };
}

function buildMarkdownReport(payload: K1OutcomeAnalysisPayload): string {
  const g = payload.global;
  const lines: string[] = [
    '# EVALUACIÓN POST-K1: NEURONAS, PILARES A FAVOR Y RECORRIDO HASTA 25 PIPS',
    '',
    `- **Actualizado:** ${new Date(payload.updatedAt).toISOString()}`,
    `- **Eventos aprobados por K1 auditados:** **${payload.totalK1Events}** (con seguimiento de velas: ${payload.evaluatedEventsCount})`,
    `- **Resumen Global K1:** Productivas (>=5p): **${g.productiveCount}/${g.evaluatedWithBars} (${g.productivePct}%)** · Buenas (>=10p): **${g.goodCount}** · Meta 25p: **${g.hit25Count}** · MFE medio: **${g.avgMfePips ?? 'N/A'}p** · MAE medio: **${g.avgMaePips ?? 'N/A'}p**`,
    `- **Ejecutadas (APROBADA) vs Frenadas (K2/C7):** Ejecutadas=${g.executedFinal} (MFE medio ${g.avgMfeExecuted ?? 'N/A'}p) | Frenadas K2/C7=${g.blockedK2C7} (MFE medio ${g.avgMfeBlocked ?? 'N/A'}p)`,
    '',
    '## 1. Presencia de Pilares en Eventos K1 (Global)',
  ];

  for (const def of PILLAR_DEFS) {
    const p = g.pillars[def.key];
    lines.push(
      `- **${p.label}:** Favor **${p.favorPct}%** (${p.favorCount}/${p.totalWithData}, MFE=${p.avgMfeWhenFavor ?? 'N/A'}p) · Contra **${p.contraPct}%** (${p.contraCount}, MFE=${p.avgMfeWhenContra ?? 'N/A'}p) · Lateral **${p.lateralPct}%** (${p.lateralCount}, MFE=${p.avgMfeWhenLateral ?? 'N/A'}p)`,
    );
  }

  lines.push('', '## 2. Desglose por Neurona (`N-01`..`N-05`)');
  for (const cfg of NEURON_META) {
    const ns = payload.byNeuron[cfg.code];
    lines.push(
      `- **${cfg.code} (${cfg.label}):** ${ns.totalK1Approved} K1 | ${ns.productiveCount}/${ns.evaluatedWithBars} >=5p (${ns.productivePct}%) | MFE=${ns.avgMfePips ?? 'N/A'}p | MAE=${ns.avgMaePips ?? 'N/A'}p | T5M favor=${ns.pillars.trendM5.favorPct}% | T15M favor=${ns.pillars.trendM15.favorPct}% | TH1 favor=${ns.pillars.trendH1.favorPct}% | DH1 favor=${ns.pillars.dirH1.favorPct}% | D15M favor=${ns.pillars.dirM15.favorPct}% | D5M favor=${ns.pillars.dirM5.favorPct}%`,
    );
  }

  lines.push('', '## 3. Top Combinaciones Ganadoras');
  for (const c of payload.topWinningCombos) {
    lines.push(`- **${c.shortLabel}** — ${c.productiveCount}/${c.count} (${c.winRatePct}%) · MFE=${c.avgMfePips}p · MAE=${c.avgMaePips}p`);
  }

  lines.push('', '## 4. Top Combinaciones Perdedoras / Débiles');
  for (const c of payload.topLosingCombos) {
    lines.push(`- **${c.shortLabel}** — ${c.productiveCount}/${c.count} (${c.winRatePct}%) · MFE=${c.avgMfePips}p · MAE=${c.avgMaePips}p · En contra: ${c.contraPillars.join(', ') || 'ninguno'}`);
  }

  lines.push('', '## 5. Últimos Eventos K1 Evaluados');
  for (const ev of payload.events.slice(0, 60)) {
    lines.push(
      `- **${ev.timestampIso.slice(0, 19).replace('T', ' ')} UTC** | ${ev.neurons.join('+')} **${ev.action}** | ${ev.finalStatus} (${ev.decisionLayer}) | MFE=**+${ev.mfePips ?? '?'}p** (real ${ev.rawMfePips ?? '?'}p) / MAE=-${ev.maePips ?? '?'}p (${ev.outcome}) | ${ev.comboShort}`,
    );
  }

  return lines.join('\n');
}

export async function processK1OutcomeAnalysis(
  panelStorageDir: string,
  approvedEvents: ParsedBlackboxEvent[],
  allEvents: ParsedBlackboxEvent[],
  c5TraceByTick?: Map<string, any>,
): Promise<K1OutcomeAnalysisPayload> {
  const jsonPath = path.join(panelStorageDir, 'k1_evaluacion_eventos.json');
  const mdPath = path.join(panelStorageDir, 'k1_evaluacion_eventos.md');

  // Unificar todos los eventos aprobados por K1 sin duplicados por tickKey
  const byTick = new Map<string, ParsedBlackboxEvent>();
  const ingest = (ev: ParsedBlackboxEvent) => {
    if (!isK1ApprovedEvent(ev)) return;
    const tk = extractTickKey(ev.id);
    const prev = byTick.get(tk);
    if (!prev) {
      byTick.set(tk, ev);
    } else {
      // Conservar forensic completo y el veredicto más avanzado (TOTAL/C7 > K2 > K1)
      const rank = { TOTAL: 4, C7: 3, K2: 2, K1: 1 } as const;
      const keepNew = (rank[ev.decisionLayer] || 0) >= (rank[prev.decisionLayer] || 0);
      byTick.set(tk, {
        ...(keepNew ? ev : prev),
        forensic: (keepNew ? ev.forensic : prev.forensic) || prev.forensic || ev.forensic || null,
        c6_neuronas: ev.c6_neuronas || prev.c6_neuronas,
      });
    }
  };

  for (const ev of approvedEvents) ingest(ev);
  for (const ev of allEvents) ingest(ev);

  const m5Bars = loadM5Bars(panelStorageDir);
  const evaluated: K1EvaluatedEvent[] = [];

  for (const [tk, ev] of byTick.entries()) {
    const action = ev.action === 'SELL' ? 'SELL' : 'BUY';
    const neurons = extractWinningNeurons(ev);
    const pillars = extractPillars(ev, action);
    const c5Trace = c5TraceByTick?.get(tk);

    const barIdx = findEntryBarIdx(m5Bars, ev, c5Trace);
    const barEntry = barIdx >= 0 ? m5Bars[barIdx] : null;
    const entryPrice =
      ev.forensic?.market?.currentPrice ??
      (typeof c5Trace?.current_price === 'number' ? c5Trace.current_price : null) ??
      barEntry?.close ??
      null;

    const ex =
      entryPrice != null && barIdx >= 0
        ? measureExcursionUntilStopOr25(m5Bars, barIdx, entryPrice, action)
        : {
            mfePips: null,
            rawMfePips: null,
            maePips: null,
            netEndPips: null,
            barsTracked: 0,
            barsToPeak: null,
            endReason: 'NO_BARS' as K1TrackEndReason,
            outcome: 'SIN_VELAS' as K1MoveOutcome,
          };

    const sigParts = PILLAR_DEFS.map(d => `${d.key}:${pillars[d.key].stance}`);
    const shortParts = PILLAR_DEFS.map(d => {
      const st = pillars[d.key].stance;
      const tag = st === 'FAVOR' ? '✓' : st === 'CONTRA' ? '✕' : st === 'LATERAL' ? '~' : '?';
      return `${d.short}:${tag}`;
    });

    evaluated.push({
      tickKey: tk,
      timestamp: ev.timestamp,
      timestampIso: ev.timestampIso,
      action,
      neurons,
      primaryNeuron: neurons[0] ?? null,
      finalStatus: ev.status,
      decisionLayer: ev.decisionLayer,
      verdictLabel: ev.verdictLabel,
      entryPrice,
      entryBarTime: barEntry?.time ?? null,
      pillars,
      comboSignature: sigParts.join('|'),
      comboShort: shortParts.join(' '),
      mfePips: ex.mfePips,
      rawMfePips: ex.rawMfePips,
      maePips: ex.maePips,
      netEndPips: ex.netEndPips,
      barsTracked: ex.barsTracked,
      barsToPeak: ex.barsToPeak,
      endReason: ex.endReason,
      outcome: ex.outcome,
    });
  }

  evaluated.sort((a, b) => b.timestamp - a.timestamp);

  const global = buildNeuronSummary('GLOBAL_K1', 'Todas las Aprobaciones K1', evaluated);
  const byNeuron = {} as Record<K1NeuronCode, K1NeuronSummary>;
  for (const cfg of NEURON_META) {
    const sub = evaluated.filter(e => e.neurons.includes(cfg.code));
    byNeuron[cfg.code] = buildNeuronSummary(cfg.code, cfg.label, sub);
  }

  const { winners, losers } = buildComboRankings(evaluated);

  const payload: K1OutcomeAnalysisPayload = {
    updatedAt: Date.now(),
    documentPath: mdPath,
    jsonPath,
    capTargetPips: CAP_TARGET_PIPS,
    maxFollowBars: MAX_FOLLOW_BARS,
    totalK1Events: evaluated.length,
    evaluatedEventsCount: evaluated.filter(e => e.mfePips != null && e.barsTracked > 0).length,
    global,
    byNeuron,
    topWinningCombos: winners,
    topLosingCombos: losers,
    events: evaluated,
  };

  try {
    if (!fs.existsSync(panelStorageDir)) fs.mkdirSync(panelStorageDir, { recursive: true });
    await fs.promises.writeFile(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
    await fs.promises.writeFile(mdPath, buildMarkdownReport(payload), 'utf8');
  } catch {
    // Fail-silent persistence
  }

  return payload;
}
