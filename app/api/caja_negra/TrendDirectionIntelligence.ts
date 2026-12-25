import fs from 'fs';
import path from 'path';
import type { CanonicalDir } from './ForensicNarrator';
import type { TDCandleTrendDirPoint, TDTimeframe } from './TrendDirectionNarrator';

export type TDPillarId =
  | 'TREND_H1'
  | 'TREND_M15'
  | 'TREND_M5'
  | 'DIR_H1'
  | 'DIR_M15'
  | 'DIR_M5'
  | 'MICRO_M5';

export type TDPipBucket = '<3p' | '3-5p' | '6-9p' | '10-13p' | '>=15p';

export type TDCouplingStatus =
  | 'EXPANSION_FUERTE'
  | 'ACOPLADO_SIGUIENDO'
  | 'DENTRO_EN_RETROCESO'
  | 'DESACOPLADO_EN_CONTRA'
  | 'NUNCA_LA_SIGUIO'
  | 'RUIDO_CORTO'
  | 'EN_EVALUACION';

export interface TDLivePillarSnapshot {
  pillar: TDPillarId;
  label: string;
  timeframe: TDTimeframe;
  kind: 'TREND' | 'DIRECTION' | 'MICRO';
  directionRaw: string;
  canonical: CanonicalDir;
  phaseOrState: string | null;
  strengthClass: string | null;
  score: number | null;
  adx: number | null;
  er: number | null;
  clear: boolean | null;
  exhausted: boolean | null;
  exhaustionLabel: string | null;
  ageCandles: number | null;
  run: number | null;
  source: 'C5_LIVE' | 'MOTOR_REPLAY';
  isDiagnosticOnly: boolean;
  timeIso: string | null;
  close: number | null;
}

export interface TDLiveBoard {
  updatedIso: string | null;
  currentPrice: number | null;
  trendLine: {
    h1: TDLivePillarSnapshot | null;
    m15: TDLivePillarSnapshot | null;
    m5: TDLivePillarSnapshot | null;
  };
  directionLine: {
    h1: TDLivePillarSnapshot | null;
    m15: TDLivePillarSnapshot | null;
    m5: TDLivePillarSnapshot | null;
    micro: TDLivePillarSnapshot | null;
  };
  contrasts: {
    h1Relation: string;
    m15Relation: string;
    m5Relation: string;
    microVsDir5m: string;
    alignedBullCount: number;
    alignedBearCount: number;
    neutralCount: number;
    dominantBias: CanonicalDir;
    h1RegimeNote: string;
  };
}

export interface TDPillarEventRecord {
  eventId: string;
  pillar: TDPillarId;
  label: string;
  kind: 'TREND' | 'DIRECTION' | 'MICRO';
  timeframe: TDTimeframe;
  bias: 'BULL' | 'BEAR';
  dateKey: string;
  status: 'ACTIVE' | 'CLOSED';
  startTime: number;
  startIso: string;
  startPrice: number;
  endTime: number | null;
  endIso: string | null;
  endPrice: number | null;
  closeReason: 'OPPOSITE_FLIP' | 'TO_NEUTRAL' | 'ACTIVE';
  durationNativeBars: number;
  durationMinutes: number;
  strengthClass: string | null;
  score: number | null;
  adx: number | null;
  er: number | null;
  clear: boolean | null;
  exhausted: boolean | null;
  exhaustionLabel: string | null;
  phaseOrState: string | null;
  /** Retraso previo a la detección respecto al origen del swing reciente */
  preMovePips: number;
  barsFromSwingOrigin: number;
  /** Seguimiento frente al precio tras detectar */
  mfePips: number;
  maePips: number;
  netPips: number;
  coupled: boolean;
  barsToCoupleNative: number | null;
  timeToCoupleMin: number | null;
  barsToPeakNative: number | null;
  peakPrice: number;
  peakIso: string;
  couplingStatus: TDCouplingStatus;
  pipBucket: TDPipBucket;
}

export interface TDPipBucketCounts {
  lt3p: number;
  p3_5: number;
  p6_9: number;
  p10_13: number;
  gte15p: number;
}

export interface TDStrengthBreakdownItem {
  strengthGroup: string;
  count: number;
  avgMfePips: number | null;
  usable6pPct: number;
  avgDurationMin: number | null;
}

export interface TDIndividualPillarStats {
  pillar: TDPillarId;
  label: string;
  timeframe: TDTimeframe;
  kind: 'TREND' | 'DIRECTION' | 'MICRO';
  totalEvents: number;
  activeCount: number;
  closedCount: number;
  coupledCount: number;
  neverFollowedCount: number;
  neverFollowedPct: number;
  usable3pPct: number;
  usable6pPct: number;
  strong10pPct: number;
  avgMfePips: number | null;
  medianMfePips: number | null;
  avgMaePips: number | null;
  avgNetPips: number | null;
  avgDurationMin: number | null;
  avgDurationNativeBars: number | null;
  avgPreMovePips: number | null;
  avgTimeToCoupleMin: number | null;
  buckets: TDPipBucketCounts;
  byStrength: TDStrengthBreakdownItem[];
  exhaustedAvgMfePips: number | null;
  normalAvgMfePips: number | null;
}

export interface TDReactionWaveStep {
  pillar: TDPillarId;
  label: string;
  timeframe: TDTimeframe;
  offsetMin: number;
  offsetM5Bars: number;
  price: number;
  timeIso: string;
  mfeAtTurnPips: number;
}

export interface TDReactionWave {
  waveId: string;
  dateKey: string;
  bias: 'BULL' | 'BEAR';
  leaderPillar: TDPillarId;
  leaderLabel: string;
  startTime: number;
  startIso: string;
  startPrice: number;
  maxPipsInWave: number;
  durationMin: number;
  steps: TDReactionWaveStep[];
}

export interface TDPillarSpeedStat {
  pillar: TDPillarId;
  label: string;
  timeframe: TDTimeframe;
  appearancesInWaves: number;
  timesLedWave: number;
  ledWavePct: number;
  avgDelayFromLeaderMin: number | null;
  avgDelayFromLeaderM5Bars: number | null;
  medianDelayMin: number | null;
}

export interface TDComboEpisodeRecord {
  comboId: string;
  dateKey: string;
  startTime: number;
  startIso: string;
  endTime: number | null;
  endIso: string | null;
  bias: 'BULL' | 'BEAR';
  pillars: TDPillarId[];
  comboKey: string;
  comboLabel: string;
  pillarCount: number;
  h1Regime: 'A_FAVOR_H1' | 'CONTRA_H1' | 'EN_LATERAL_H1';
  startPrice: number;
  durationM5Bars: number;
  durationMin: number;
  mfePips: number;
  maePips: number;
  netPips: number;
  pipBucket: TDPipBucket;
}

export interface TDComboSummaryRow {
  key: string;
  label: string;
  pillarCount: number;
  eventsCount: number;
  usable3pPct: number;
  usable6pPct: number;
  strong10pPct: number;
  avgMfePips: number;
  medianMfePips: number;
  avgMaePips: number;
  avgDurationMin: number;
  buckets: TDPipBucketCounts;
  bullCount: number;
  bearCount: number;
  lateralH1Count: number;
  withH1Count: number;
}

export interface TDDivergenceEvent {
  id: string;
  dateKey: string;
  time: number;
  timeIso: string;
  scope: 'H1_TREND_VS_DIR' | 'H1_VS_M15_M5';
  subtype: string;
  h1TrendDir: string;
  h1TrendStrength: string | null;
  h1TrendExhaustion: string | null;
  h1DirBias: string;
  h1DirScore: number | null;
  h1DirAdx: number | null;
  h1DirEr: number | null;
  h1DirClear: boolean | null;
  lowerTfBias: CanonicalDir;
  startPrice: number;
  pipsTowardDirOrLower: number;
  pipsTowardTrendOrH1: number;
  winner: 'DIR_DOMINA' | 'TREND_DOMINA' | 'LOWER_TF_DOMINA' | 'H1_DOMINA' | 'LATERAL_EMPATE';
}

export interface TDDivergenceGroupStat {
  scope: 'H1_TREND_VS_DIR' | 'H1_VS_M15_M5';
  subtype: string;
  label: string;
  totalCases: number;
  dirOrLowerWon: number;
  trendOrH1Won: number;
  tieLateral: number;
  dirOrLowerWinPct: number;
  trendOrH1WinPct: number;
  avgPipsDirOrLower: number | null;
  avgPipsTrendOrH1: number | null;
  dominantInsight: string;
}

export interface TDReversalEvent {
  id: string;
  dateKey: string;
  swingTime: number;
  swingIso: string;
  swingPrice: number;
  newBias: 'BULL' | 'BEAR';
  maxRunPips: number;
  barsToMaxRun: number;
  stateAtSwing: Record<TDPillarId, CanonicalDir>;
  /** Cuántas velas M5 tardó cada pilar en alinearse a newBias (0 = ya estaba o giró en vela 0; null = >12v / nunca) */
  reactionLagBars: Record<TDPillarId, number | null>;
  firstFastReactors: string[];
  slowLaggards: string[];
  signatureAtSwing: string;
}

export interface TDReversalPillarLagStat {
  pillar: TDPillarId;
  label: string;
  detectedWithin12vCount: number;
  totalReversals: number;
  detectedPct: number;
  avgLagM5Bars: number | null;
  medianLagM5Bars: number | null;
  within3BarsPct: number;
}

export interface TDReversalSignatureStat {
  signature: string;
  count: number;
  avgRunPips: number;
  avgMicroLagBars: number | null;
  avgDir5mLagBars: number | null;
  avgTrend5mLagBars: number | null;
}

export interface TDDailyIntelArchiveItem {
  dateKey: string;
  jsonPath: string;
  pillarEventsCount: number;
  usableEventsCount: number;
  comboEpisodesCount: number;
  divergencesCount: number;
  reversalsCount: number;
}

export interface TrendDirectionIntelligencePayload {
  updatedAt: number;
  timeframeScope: string;
  liveBoard: TDLiveBoard;
  activePillarTrackers: TDPillarEventRecord[];
  recentPillarEvents: TDPillarEventRecord[];
  individualStats: TDIndividualPillarStats[];
  speedStats: TDPillarSpeedStat[];
  recentReactionWaves: TDReactionWave[];
  tierStats: TDComboSummaryRow[];
  comboStats: TDComboSummaryRow[];
  recentComboEpisodes: TDComboEpisodeRecord[];
  divergenceStats: TDDivergenceGroupStat[];
  recentDivergences: TDDivergenceEvent[];
  reversalLagStats: TDReversalPillarLagStat[];
  topReversalSignatures: TDReversalSignatureStat[];
  recentReversals: TDReversalEvent[];
  dailyIntelArchives: TDDailyIntelArchiveItem[];
}

export interface DailyIntelPersistedFile {
  version: number;
  dateKey: string;
  updatedAt: number;
  summary: {
    pillarEventsCount: number;
    usableEventsCount: number;
    comboEpisodesCount: number;
    divergencesCount: number;
    reversalsCount: number;
  };
  pillarEvents: TDPillarEventRecord[];
  comboEpisodes: TDComboEpisodeRecord[];
  reactionWaves: TDReactionWave[];
  divergences: TDDivergenceEvent[];
  reversals: TDReversalEvent[];
}

interface PillarMetaDef {
  id: TDPillarId;
  label: string;
  timeframe: TDTimeframe;
  kind: 'TREND' | 'DIRECTION' | 'MICRO';
  tfSeconds: number;
}

const PILLAR_DEFS: PillarMetaDef[] = [
  { id: 'TREND_H1', label: 'Trend 1H', timeframe: 'H1', kind: 'TREND', tfSeconds: 3600 },
  { id: 'DIR_H1', label: 'Dir 1H', timeframe: 'H1', kind: 'DIRECTION', tfSeconds: 3600 },
  { id: 'TREND_M15', label: 'Trend 15M', timeframe: 'M15', kind: 'TREND', tfSeconds: 900 },
  { id: 'DIR_M15', label: 'Dir 15M', timeframe: 'M15', kind: 'DIRECTION', tfSeconds: 900 },
  { id: 'TREND_M5', label: 'Trend 5M', timeframe: 'M5', kind: 'TREND', tfSeconds: 300 },
  { id: 'DIR_M5', label: 'Dir 5M', timeframe: 'M5', kind: 'DIRECTION', tfSeconds: 300 },
  { id: 'MICRO_M5', label: 'Micro M5', timeframe: 'M5', kind: 'MICRO', tfSeconds: 300 },
];

const PIP_SCALE = 10000;
const COUPLE_THRESHOLD_PIPS = 3.0;
const INTEL_VERSION = 1;

function r1(n: number): number {
  return Number(n.toFixed(1));
}

function r2(n: number): number {
  return Number(n.toFixed(2));
}

function avgOrNull(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return r1(nums.reduce((s, v) => s + v, 0) / nums.length);
}

function medianOrNull(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return r1(sorted[mid]);
  return r1((sorted[mid - 1] + sorted[mid]) / 2);
}

function classifyPipBucket(mfePips: number): TDPipBucket {
  if (mfePips >= 15) return '>=15p';
  if (mfePips >= 10) return '10-13p';
  if (mfePips >= 6) return '6-9p';
  if (mfePips >= 3) return '3-5p';
  return '<3p';
}

function emptyBuckets(): TDPipBucketCounts {
  return { lt3p: 0, p3_5: 0, p6_9: 0, p10_13: 0, gte15p: 0 };
}

function incrementBucket(b: TDPipBucketCounts, mfePips: number): void {
  if (mfePips >= 15) b.gte15p += 1;
  else if (mfePips >= 10) b.p10_13 += 1;
  else if (mfePips >= 6) b.p6_9 += 1;
  else if (mfePips >= 3) b.p3_5 += 1;
  else b.lt3p += 1;
}

function readPillarPoint(pt: TDCandleTrendDirPoint, def: PillarMetaDef): TDLivePillarSnapshot {
  if (def.kind === 'TREND') {
    return {
      pillar: def.id,
      label: def.label,
      timeframe: def.timeframe,
      kind: 'TREND',
      directionRaw: pt.trend.direction,
      canonical: pt.trend.canonical,
      phaseOrState: pt.trend.phase,
      strengthClass: pt.trend.forceClass,
      score: pt.trend.forceScore,
      adx: null,
      er: null,
      clear: null,
      exhausted: pt.trend.exhausted,
      exhaustionLabel: pt.trend.exhaustionLevel ?? (pt.trend.exhausted ? 'AGOTADO' : 'NORMAL'),
      ageCandles: pt.trend.ageCandles,
      run: null,
      source: pt.source,
      isDiagnosticOnly: false,
      timeIso: pt.timeIso,
      close: pt.close,
    };
  }
  if (def.kind === 'DIRECTION') {
    const exh = pt.direction.exhaustion;
    const isExh = exh === 'AGOTAMIENTO' || exh === 'INICIO_AGOTAMIENTO';
    return {
      pillar: def.id,
      label: def.label,
      timeframe: def.timeframe,
      kind: 'DIRECTION',
      directionRaw: pt.direction.bias,
      canonical: pt.direction.canonical,
      phaseOrState: pt.direction.persistenceClass,
      strengthClass: pt.direction.strengthClass,
      score: pt.direction.score,
      adx: pt.direction.adx,
      er: pt.direction.er,
      clear: pt.direction.clear,
      exhausted: exh ? isExh : null,
      exhaustionLabel: exh ?? null,
      ageCandles: null,
      run: null,
      source: pt.source,
      isDiagnosticOnly: pt.direction.isDiagnosticOnly,
      timeIso: pt.timeIso,
      close: pt.close,
    };
  }
  const mic = pt.micro;
  return {
    pillar: def.id,
    label: def.label,
    timeframe: def.timeframe,
    kind: 'MICRO',
    directionRaw: mic?.bias ?? 'N/A',
    canonical: mic?.canonical ?? 'NONE',
    phaseOrState: mic?.state ?? null,
    strengthClass: mic?.strengthClass ?? null,
    score: mic?.score ?? null,
    adx: null,
    er: null,
    clear: mic?.state === 'CLEAR' ? true : mic ? false : null,
    exhausted: null,
    exhaustionLabel: null,
    ageCandles: null,
    run: mic?.run ?? null,
    source: pt.source,
    isDiagnosticOnly: false,
    timeIso: pt.timeIso,
    close: pt.close,
  };
}

function pairRelText(a: CanonicalDir, b: CanonicalDir): string {
  if (a === 'NONE' || b === 'NONE') return 'SIN_DATO';
  if ((a === 'BULL' || a === 'BEAR') && a === b) return `ALINEADOS (${a})`;
  if ((a === 'BULL' && b === 'BEAR') || (a === 'BEAR' && b === 'BULL')) return `CONFLICTO (${a} vs ${b})`;
  if (a === 'NEUTRAL' && b === 'NEUTRAL') return 'AMBOS_NEUTRAL';
  return `DESFASADOS (${a} / ${b})`;
}

export function buildLiveBoard(candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>): TDLiveBoard {
  const lastOf = (tf: TDTimeframe): TDCandleTrendDirPoint | null => {
    const arr = candlesByTf[tf] || [];
    return arr.length > 0 ? arr[arr.length - 1] : null;
  };

  const lastH1 = lastOf('H1');
  const lastM15 = lastOf('M15');
  const lastM5 = lastOf('M5');

  const tH1 = lastH1 ? readPillarPoint(lastH1, PILLAR_DEFS[0]) : null;
  const dH1 = lastH1 ? readPillarPoint(lastH1, PILLAR_DEFS[1]) : null;
  const tM15 = lastM15 ? readPillarPoint(lastM15, PILLAR_DEFS[2]) : null;
  const dM15 = lastM15 ? readPillarPoint(lastM15, PILLAR_DEFS[3]) : null;
  const tM5 = lastM5 ? readPillarPoint(lastM5, PILLAR_DEFS[4]) : null;
  const dM5 = lastM5 ? readPillarPoint(lastM5, PILLAR_DEFS[5]) : null;
  const mic = lastM5 ? readPillarPoint(lastM5, PILLAR_DEFS[6]) : null;

  const all = [tH1, dH1, tM15, dM15, tM5, dM5, mic].filter((x): x is TDLivePillarSnapshot => x !== null);
  let bull = 0;
  let bear = 0;
  let neu = 0;
  for (const p of all) {
    if (p.canonical === 'BULL') bull += 1;
    else if (p.canonical === 'BEAR') bear += 1;
    else neu += 1;
  }

  const dominantBias: CanonicalDir =
    bull > bear && bull >= 2 ? 'BULL' : bear > bull && bear >= 2 ? 'BEAR' : 'NEUTRAL';

  let h1RegimeNote = 'Sin datos H1';
  if (tH1 && dH1) {
    if (tH1.canonical === 'NEUTRAL' && (dH1.canonical === 'BULL' || dH1.canonical === 'BEAR')) {
      h1RegimeNote = `H1 Trend LATERAL (${tH1.phaseOrState ?? 'RANGO'}), pero Dir 1H apunta ${dH1.canonical}${dH1.clear ? ' CLEAR' : ''}`;
    } else if ((tH1.canonical === 'BULL' && dH1.canonical === 'BEAR') || (tH1.canonical === 'BEAR' && dH1.canonical === 'BULL')) {
      h1RegimeNote = `DIVERGENCIA 1H: Trend ${tH1.directionRaw} vs Dir ${dH1.directionRaw}`;
    } else if (tH1.canonical === dH1.canonical && tH1.canonical !== 'NEUTRAL') {
      h1RegimeNote = `1H UNÁNIME en ${dH1.canonical} (${tH1.strengthClass ?? '?'}/${dH1.strengthClass ?? '?'})`;
    } else {
      h1RegimeNote = `1H en equilibrio (${tH1.directionRaw} / ${dH1.directionRaw})`;
    }
  }

  return {
    updatedIso: lastM5?.timeIso ?? lastM15?.timeIso ?? lastH1?.timeIso ?? null,
    currentPrice: lastM5?.close ?? lastM15?.close ?? lastH1?.close ?? null,
    trendLine: { h1: tH1, m15: tM15, m5: tM5 },
    directionLine: { h1: dH1, m15: dM15, m5: dM5, micro: mic },
    contrasts: {
      h1Relation: pairRelText(tH1?.canonical ?? 'NONE', dH1?.canonical ?? 'NONE'),
      m15Relation: pairRelText(tM15?.canonical ?? 'NONE', dM15?.canonical ?? 'NONE'),
      m5Relation: pairRelText(tM5?.canonical ?? 'NONE', dM5?.canonical ?? 'NONE'),
      microVsDir5m: pairRelText(mic?.canonical ?? 'NONE', dM5?.canonical ?? 'NONE'),
      alignedBullCount: bull,
      alignedBearCount: bear,
      neutralCount: neu,
      dominantBias,
      h1RegimeNote,
    },
  };
}

function binarySearchAfter(arr: TDCandleTrendDirPoint[], minTimeExclusive: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = arr.length;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].time > minTimeExclusive) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

/**
 * Extrae todos los eventos direccionales de un pilar específico (desde que nace BULL/BEAR
 * hasta que cambia o culmina) y los evalúa contra las velas reales de precio.
 */
function extractPillarEvents(
  def: PillarMetaDef,
  nativeBars: TDCandleTrendDirPoint[],
  m5Bars: TDCandleTrendDirPoint[],
): TDPillarEventRecord[] {
  if (nativeBars.length === 0) return [];
  const sortedNative = [...nativeBars].sort((a, b) => a.time - b.time);
  const sortedM5 = [...m5Bars].sort((a, b) => a.time - b.time);

  const snaps = sortedNative.map(b => readPillarPoint(b, def));
  const events: TDPillarEventRecord[] = [];

  let i = 0;
  while (i < sortedNative.length) {
    const curBias = snaps[i].canonical;
    if (curBias !== 'BULL' && curBias !== 'BEAR') {
      i += 1;
      continue;
    }

    const startIdx = i;
    let endIdx = i;
    while (endIdx + 1 < sortedNative.length && snaps[endIdx + 1].canonical === curBias) {
      endIdx += 1;
    }

    const isLastBar = endIdx === sortedNative.length - 1;
    const closeIdx = isLastBar ? endIdx : endIdx + 1;
    const status: 'ACTIVE' | 'CLOSED' = isLastBar ? 'ACTIVE' : 'CLOSED';
    const nextBias = isLastBar ? 'NONE' : snaps[closeIdx].canonical;
    const closeReason: TDPillarEventRecord['closeReason'] =
      status === 'ACTIVE'
        ? 'ACTIVE'
        : nextBias === 'NEUTRAL' || nextBias === 'NONE'
          ? 'TO_NEUTRAL'
          : 'OPPOSITE_FLIP';

    const startBar = sortedNative[startIdx];
    const startSnap = snaps[startIdx];
    const endBar = sortedNative[closeIdx];
    const startPrice = startBar.close;

    // 1. Retraso pre-detección: origen del swing hasta 12 velas nativas atrás
    let originIdx = startIdx;
    const lookbackStart = Math.max(0, startIdx - 12);
    for (let k = startIdx; k >= lookbackStart; k--) {
      if (k < startIdx && snaps[k].canonical !== 'NEUTRAL' && snaps[k].canonical !== curBias && k < startIdx - 1) {
        // Cortar si encontramos el tramo contrario previo más allá de su vela de giro
        break;
      }
      if (curBias === 'BULL') {
        if (sortedNative[k].low < sortedNative[originIdx].low) originIdx = k;
      } else {
        if (sortedNative[k].high > sortedNative[originIdx].high) originIdx = k;
      }
    }
    const originExtremePrice = curBias === 'BULL' ? sortedNative[originIdx].low : sortedNative[originIdx].high;
    const preMovePips = Math.max(
      0,
      r1((curBias === 'BULL' ? startPrice - originExtremePrice : originExtremePrice - startPrice) * PIP_SCALE),
    );
    const barsFromSwingOrigin = startIdx - originIdx;

    // 2. Seguimiento posterior frente al precio (sin lookahead):
    // En el momento de cierre de startBar (startBar.time + def.tfSeconds), observamos las velas siguientes
    const effectiveStartCloseTime = startBar.time + def.tfSeconds;
    const effectiveEndTime = status === 'CLOSED' ? endBar.time + def.tfSeconds : Number.MAX_SAFE_INTEGER;

    let mfePips = 0;
    let maePips = 0;
    let coupled = false;
    let barsToCoupleNative: number | null = null;
    let timeToCoupleMin: number | null = null;
    let barsToPeakNative: number | null = null;
    let peakPrice = startPrice;
    let peakIso = startBar.timeIso;

    // Barras nativas posteriores al arranque
    const nativeTrackEndIdx = status === 'CLOSED' ? closeIdx : sortedNative.length - 1;
    let prevCoupledTime: number | null = null;

    for (let k = startIdx + 1; k <= nativeTrackEndIdx; k++) {
      const nb = sortedNative[k];
      const fav = curBias === 'BULL' ? (nb.high - startPrice) * PIP_SCALE : (startPrice - nb.low) * PIP_SCALE;
      const adv = curBias === 'BULL' ? (startPrice - nb.low) * PIP_SCALE : (nb.high - startPrice) * PIP_SCALE;
      if (fav > mfePips) {
        mfePips = fav;
        barsToPeakNative = k - startIdx;
        peakPrice = curBias === 'BULL' ? nb.high : nb.low;
        peakIso = nb.timeIso;
      }
      if (adv > maePips) maePips = adv;
      if (!coupled && fav >= COUPLE_THRESHOLD_PIPS) {
        coupled = true;
        barsToCoupleNative = k - startIdx;
        prevCoupledTime = nb.time + def.tfSeconds;
        timeToCoupleMin = Math.max(1, Math.round(((k - startIdx) * def.tfSeconds) / 60));
      }
    }

    // Refinar MFE/MAE y tiempo exacto de acoplamiento con M5 si cubre el intervalo
    if (sortedM5.length > 0 && def.timeframe !== 'M5') {
      const m5StartIdx = binarySearchAfter(sortedM5, effectiveStartCloseTime - 300);
      if (m5StartIdx < sortedM5.length) {
        let foundCoupledM5 = false;
        for (let m = m5StartIdx; m < sortedM5.length; m++) {
          const mb = sortedM5[m];
          if (status === 'CLOSED' && mb.time + 300 > effectiveEndTime) break;
          const fav = curBias === 'BULL' ? (mb.high - startPrice) * PIP_SCALE : (startPrice - mb.low) * PIP_SCALE;
          const adv = curBias === 'BULL' ? (startPrice - mb.low) * PIP_SCALE : (mb.high - startPrice) * PIP_SCALE;
          if (fav > mfePips) {
            mfePips = fav;
            peakPrice = curBias === 'BULL' ? mb.high : mb.low;
            peakIso = mb.timeIso;
            barsToPeakNative = Math.max(1, Math.ceil((mb.time + 300 - effectiveStartCloseTime) / def.tfSeconds));
          }
          if (adv > maePips) maePips = adv;
          if (!foundCoupledM5 && fav >= COUPLE_THRESHOLD_PIPS) {
            foundCoupledM5 = true;
            coupled = true;
            const mins = Math.max(1, Math.round((mb.time + 300 - effectiveStartCloseTime) / 60));
            timeToCoupleMin = timeToCoupleMin == null ? mins : Math.min(timeToCoupleMin, mins);
            if (barsToCoupleNative == null) {
              barsToCoupleNative = Math.max(1, Math.ceil(mins / (def.tfSeconds / 60)));
            }
          }
        }
      }
    } else if (def.timeframe === 'M5' && prevCoupledTime != null) {
      // Ya calculado con exactitud M5
    }

    const latestRefPrice =
      status === 'CLOSED'
        ? endBar.close
        : (sortedM5.length > 0 && sortedM5[sortedM5.length - 1].time >= endBar.time
            ? sortedM5[sortedM5.length - 1].close
            : endBar.close);

    // Si es ACTIVE en la última vela H1/M15 y aún no hubo otra vela nativa siguiente, revisar M5 dentro del periodo actual
    if (status === 'ACTIVE' && startIdx === sortedNative.length - 1 && sortedM5.length > 0 && def.timeframe !== 'M5') {
      const m5InsideIdx = binarySearchAfter(sortedM5, startBar.time);
      for (let m = m5InsideIdx; m < sortedM5.length; m++) {
        const mb = sortedM5[m];
        const fav = curBias === 'BULL' ? (mb.high - startPrice) * PIP_SCALE : (startPrice - mb.low) * PIP_SCALE;
        const adv = curBias === 'BULL' ? (startPrice - mb.low) * PIP_SCALE : (mb.high - startPrice) * PIP_SCALE;
        if (fav > mfePips) {
          mfePips = fav;
          peakPrice = curBias === 'BULL' ? mb.high : mb.low;
          peakIso = mb.timeIso;
        }
        if (adv > maePips) maePips = adv;
        if (!coupled && fav >= COUPLE_THRESHOLD_PIPS) {
          coupled = true;
          timeToCoupleMin = Math.max(1, Math.round((mb.time - startBar.time) / 60));
          barsToCoupleNative = 1;
        }
      }
    }

    const mfeR = Math.max(0, r1(mfePips));
    const maeR = Math.max(0, r1(maePips));
    const netPips = r1((curBias === 'BULL' ? latestRefPrice - startPrice : startPrice - latestRefPrice) * PIP_SCALE);

    const durationNativeBars = (endIdx - startIdx) + 1;
    const durationMinutes =
      status === 'CLOSED'
        ? Math.max(Math.round(def.tfSeconds / 60), Math.round((endBar.time - startBar.time) / 60))
        : Math.max(Math.round(def.tfSeconds / 60), durationNativeBars * Math.round(def.tfSeconds / 60));

    let couplingStatus: TDCouplingStatus = 'EN_EVALUACION';
    if (status === 'ACTIVE') {
      if (durationNativeBars <= 1 && mfeR < COUPLE_THRESHOLD_PIPS && maeR < COUPLE_THRESHOLD_PIPS) {
        couplingStatus = 'EN_EVALUACION';
      } else if (mfeR >= 10.0 && netPips >= 2.0) {
        couplingStatus = 'EXPANSION_FUERTE';
      } else if (coupled && netPips >= 0) {
        couplingStatus = 'ACOPLADO_SIGUIENDO';
      } else if (coupled && netPips < 0 && maeR < Math.max(6.0, mfeR)) {
        couplingStatus = 'DENTRO_EN_RETROCESO';
      } else if (maeR >= COUPLE_THRESHOLD_PIPS && netPips <= -2.0) {
        couplingStatus = 'DESACOPLADO_EN_CONTRA';
      } else {
        couplingStatus = 'EN_EVALUACION';
      }
    } else {
      if (!coupled && maeR >= COUPLE_THRESHOLD_PIPS) {
        couplingStatus = 'NUNCA_LA_SIGUIO';
      } else if (!coupled) {
        couplingStatus = 'RUIDO_CORTO';
      } else if (mfeR >= 10.0) {
        couplingStatus = 'EXPANSION_FUERTE';
      } else {
        couplingStatus = 'ACOPLADO_SIGUIENDO';
      }
    }

    events.push({
      eventId: `${def.id}_${curBias}_${startBar.time}`,
      pillar: def.id,
      label: def.label,
      kind: def.kind,
      timeframe: def.timeframe,
      bias: curBias,
      dateKey: startBar.dateKey,
      status,
      startTime: startBar.time,
      startIso: startBar.timeIso,
      startPrice,
      endTime: status === 'CLOSED' ? endBar.time : null,
      endIso: status === 'CLOSED' ? endBar.timeIso : null,
      endPrice: status === 'CLOSED' ? endBar.close : null,
      closeReason,
      durationNativeBars,
      durationMinutes,
      strengthClass: startSnap.strengthClass,
      score: startSnap.score,
      adx: startSnap.adx,
      er: startSnap.er,
      clear: startSnap.clear,
      exhausted: startSnap.exhausted,
      exhaustionLabel: startSnap.exhaustionLabel,
      phaseOrState: startSnap.phaseOrState,
      preMovePips,
      barsFromSwingOrigin,
      mfePips: mfeR,
      maePips: maeR,
      netPips,
      coupled,
      barsToCoupleNative,
      timeToCoupleMin,
      barsToPeakNative,
      peakPrice,
      peakIso,
      couplingStatus,
      pipBucket: classifyPipBucket(mfeR),
    });

    i = endIdx + 1;
  }

  return events;
}

function summarizeIndividualPillar(def: PillarMetaDef, events: TDPillarEventRecord[]): TDIndividualPillarStats {
  const buckets = emptyBuckets();
  const activeCount = events.filter(e => e.status === 'ACTIVE').length;
  const closedCount = events.length - activeCount;
  const coupledCount = events.filter(e => e.coupled).length;
  const neverFollowedCount = events.filter(e => e.couplingStatus === 'NUNCA_LA_SIGUIO').length;

  const usable3pCount = events.filter(e => e.mfePips >= 3.0).length;
  const usable6pCount = events.filter(e => e.mfePips >= 6.0).length;
  const strong10pCount = events.filter(e => e.mfePips >= 10.0).length;

  const mfeArr: number[] = [];
  const maeArr: number[] = [];
  const netArr: number[] = [];
  const durMinArr: number[] = [];
  const durBarsArr: number[] = [];
  const preArr: number[] = [];
  const coupleTimeArr: number[] = [];
  const exhMfe: number[] = [];
  const normMfe: number[] = [];

  const byStrMap = new Map<string, TDPillarEventRecord[]>();

  for (const e of events) {
    incrementBucket(buckets, e.mfePips);
    mfeArr.push(e.mfePips);
    maeArr.push(e.maePips);
    netArr.push(e.netPips);
    durMinArr.push(e.durationMinutes);
    durBarsArr.push(e.durationNativeBars);
    preArr.push(e.preMovePips);
    if (e.timeToCoupleMin != null) coupleTimeArr.push(e.timeToCoupleMin);

    if (e.exhausted === true) exhMfe.push(e.mfePips);
    else if (e.exhausted === false) normMfe.push(e.mfePips);

    const strKey = e.strengthClass || 'SIN_CLASE';
    const arr = byStrMap.get(strKey) || [];
    arr.push(e);
    byStrMap.set(strKey, arr);
  }

  const byStrength: TDStrengthBreakdownItem[] = [];
  for (const [strengthGroup, list] of byStrMap.entries()) {
    byStrength.push({
      strengthGroup,
      count: list.length,
      avgMfePips: avgOrNull(list.map(x => x.mfePips)),
      usable6pPct: list.length > 0 ? Math.round((list.filter(x => x.mfePips >= 6.0).length / list.length) * 100) : 0,
      avgDurationMin: avgOrNull(list.map(x => x.durationMinutes)),
    });
  }
  byStrength.sort((a, b) => b.count - a.count);

  const n = events.length;
  return {
    pillar: def.id,
    label: def.label,
    timeframe: def.timeframe,
    kind: def.kind,
    totalEvents: n,
    activeCount,
    closedCount,
    coupledCount,
    neverFollowedCount,
    neverFollowedPct: n > 0 ? Math.round((neverFollowedCount / n) * 100) : 0,
    usable3pPct: n > 0 ? Math.round((usable3pCount / n) * 100) : 0,
    usable6pPct: n > 0 ? Math.round((usable6pCount / n) * 100) : 0,
    strong10pPct: n > 0 ? Math.round((strong10pCount / n) * 100) : 0,
    avgMfePips: avgOrNull(mfeArr),
    medianMfePips: medianOrNull(mfeArr),
    avgMaePips: avgOrNull(maeArr),
    avgNetPips: avgOrNull(netArr),
    avgDurationMin: avgOrNull(durMinArr),
    avgDurationNativeBars: avgOrNull(durBarsArr),
    avgPreMovePips: avgOrNull(preArr),
    avgTimeToCoupleMin: avgOrNull(coupleTimeArr),
    buckets,
    byStrength,
    exhaustedAvgMfePips: avgOrNull(exhMfe),
    normalAvgMfePips: avgOrNull(normMfe),
  };
}

/**
 * Agrupa los eventos de los 7 pilares en "olas de reacción" por dirección (BULL/BEAR)
 * usando el timestamp efectivo de cierre de cada vela (para comparar 5M vs 15M vs 1H sin desfases artificiales).
 */
function buildReactionWaves(
  allEvents: TDPillarEventRecord[],
): { waves: TDReactionWave[]; speedStats: TDPillarSpeedStat[] } {
  const defById = new Map<TDPillarId, PillarMetaDef>(PILLAR_DEFS.map(d => [d.id, d]));

  type NormAct = {
    ev: TDPillarEventRecord;
    effectiveTime: number;
    effectiveIso: string;
  };

  const activations: NormAct[] = allEvents.map(ev => {
    const def = defById.get(ev.pillar)!;
    const effTime = ev.startTime + def.tfSeconds;
    return {
      ev,
      effectiveTime: effTime,
      effectiveIso: new Date(effTime * 1000).toISOString(),
    };
  }).sort((a, b) => a.effectiveTime - b.effectiveTime || (defById.get(a.ev.pillar)!.tfSeconds - defById.get(b.ev.pillar)!.tfSeconds));

  const WAVE_MAX_SPAN_SEC = 3 * 3600;
  const waves: TDReactionWave[] = [];
  const activeWaveByBias: Record<'BULL' | 'BEAR', TDReactionWave | null> = { BULL: null, BEAR: null };

  for (const act of activations) {
    const { ev, effectiveTime, effectiveIso } = act;
    const oppBias = ev.bias === 'BULL' ? 'BEAR' : 'BULL';
    // Un flip rápido de M5/M15 cierra la ola contraria solo si la nueva ola empieza con pilar rápido
    if (ev.timeframe === 'M5' && activeWaveByBias[oppBias]) {
      activeWaveByBias[oppBias] = null;
    }

    let wave = activeWaveByBias[ev.bias];
    const expired = wave != null && (effectiveTime - wave.startTime > WAVE_MAX_SPAN_SEC || wave.steps.some(s => s.pillar === ev.pillar));

    if (!wave || expired) {
      wave = {
        waveId: `WAVE_${ev.bias}_${effectiveTime}`,
        dateKey: effectiveIso.slice(0, 10),
        bias: ev.bias,
        leaderPillar: ev.pillar,
        leaderLabel: ev.label,
        startTime: effectiveTime,
        startIso: effectiveIso,
        startPrice: ev.startPrice,
        maxPipsInWave: ev.mfePips,
        durationMin: ev.durationMinutes,
        steps: [
          {
            pillar: ev.pillar,
            label: ev.label,
            timeframe: ev.timeframe,
            offsetMin: 0,
            offsetM5Bars: 0,
            price: ev.startPrice,
            timeIso: effectiveIso,
            mfeAtTurnPips: ev.mfePips,
          },
        ],
      };
      waves.push(wave);
      activeWaveByBias[ev.bias] = wave;
    } else {
      const offsetMin = Math.max(0, Math.round((effectiveTime - wave.startTime) / 60));
      const offsetM5Bars = Math.round(offsetMin / 5);
      wave.steps.push({
        pillar: ev.pillar,
        label: ev.label,
        timeframe: ev.timeframe,
        offsetMin,
        offsetM5Bars,
        price: ev.startPrice,
        timeIso: effectiveIso,
        mfeAtTurnPips: ev.mfePips,
      });
      wave.maxPipsInWave = Math.max(wave.maxPipsInWave, ev.mfePips);
      wave.durationMin = Math.max(wave.durationMin, offsetMin + ev.durationMinutes);
    }
  }

  // Solo considerar olas con >= 2 pilares reaccionando para estadísticas de latencia entre pilares
  const multiWaves = waves.filter(w => w.steps.length >= 2);
  const speedStats: TDPillarSpeedStat[] = PILLAR_DEFS.map(def => {
    const delaysMin: number[] = [];
    const delaysBars: number[] = [];
    let ledCount = 0;

    for (const w of multiWaves) {
      const step = w.steps.find(s => s.pillar === def.id);
      if (!step) continue;
      if (w.leaderPillar === def.id) ledCount += 1;
      delaysMin.push(step.offsetMin);
      delaysBars.push(step.offsetM5Bars);
    }

    const totalApp = delaysMin.length;
    return {
      pillar: def.id,
      label: def.label,
      timeframe: def.timeframe,
      appearancesInWaves: totalApp,
      timesLedWave: ledCount,
      ledWavePct: totalApp > 0 ? Math.round((ledCount / totalApp) * 100) : 0,
      avgDelayFromLeaderMin: avgOrNull(delaysMin),
      avgDelayFromLeaderM5Bars: avgOrNull(delaysBars),
      medianDelayMin: medianOrNull(delaysMin),
    };
  });

  return { waves, speedStats };
}

interface M5GridRow {
  m5: TDCandleTrendDirPoint;
  m15: TDCandleTrendDirPoint | null;
  h1: TDCandleTrendDirPoint | null;
  states: Record<TDPillarId, CanonicalDir>;
}

/**
 * Construye una grilla M5 causalmente alineada con las últimas velas cerradas M15 y H1
 * vigentes al cierre de cada vela M5.
 */
function buildCausalM5Grid(candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>): M5GridRow[] {
  const m5List = [...(candlesByTf.M5 || [])].sort((a, b) => a.time - b.time);
  const m15List = [...(candlesByTf.M15 || [])].sort((a, b) => a.time - b.time);
  const h1List = [...(candlesByTf.H1 || [])].sort((a, b) => a.time - b.time);

  let m15Ptr = -1;
  let h1Ptr = -1;
  const rows: M5GridRow[] = [];

  for (const m5 of m5List) {
    const m5CloseTime = m5.time + 300;
    // Una vela M15 está disponible al mismo instante si su hora de cierre <= m5CloseTime (o si es la vela actual abierta con timestamp <= m5.time)
    while (m15Ptr + 1 < m15List.length && m15List[m15Ptr + 1].time <= m5.time) {
      m15Ptr += 1;
    }
    while (h1Ptr + 1 < h1List.length && h1List[h1Ptr + 1].time <= m5.time) {
      h1Ptr += 1;
    }

    const m15 = m15Ptr >= 0 ? m15List[m15Ptr] : null;
    const h1 = h1Ptr >= 0 ? h1List[h1Ptr] : null;

    // Verificación causal estricta para barras históricas cerradas: si M15/H1 corresponde a la barra aún abierta, aún sirve en vivo si es el último bloque
    const states: Record<TDPillarId, CanonicalDir> = {
      TREND_H1: h1?.trend.canonical ?? 'NONE',
      DIR_H1: h1?.direction.canonical ?? 'NONE',
      TREND_M15: m15?.trend.canonical ?? 'NONE',
      DIR_M15: m15?.direction.canonical ?? 'NONE',
      TREND_M5: m5.trend.canonical,
      DIR_M5: m5.direction.canonical,
      MICRO_M5: m5.micro?.canonical ?? 'NONE',
    };

    // Guard against unused var warning if needed
    void m5CloseTime;

    rows.push({ m5, m15, h1, states });
  }

  return rows;
}

const COMBO_TRACK_MAX_M5_BARS = 36; // 3 horas

/**
 * Evalúa combinaciones 1 vs 2 vs 3+ pilares en el grid causal M5.
 * Cada cambio en el conjunto exacto de pilares activos a favor de `bias` abre un episodio combinado
 * (sin duplicar velas repetidas mientras la misma combinación sigue vigente).
 */
function buildComboAnalysis(grid: M5GridRow[]): {
  episodes: TDComboEpisodeRecord[];
  tierStats: TDComboSummaryRow[];
  comboStats: TDComboSummaryRow[];
} {
  if (grid.length < 2) {
    return { episodes: [], tierStats: [], comboStats: [] };
  }

  const labelMap = new Map<TDPillarId, string>(PILLAR_DEFS.map(d => [d.id, d.label]));
  const episodes: TDComboEpisodeRecord[] = [];

  for (const bias of ['BULL', 'BEAR'] as const) {
    let prevSig = '';

    for (let i = 0; i < grid.length; i++) {
      const row = grid[i];
      const activePillars = PILLAR_DEFS.filter(d => row.states[d.id] === bias).map(d => d.id);
      if (activePillars.length === 0) {
        prevSig = '';
        continue;
      }

      const sig = activePillars.join('+');
      if (sig === prevSig) {
        continue; // Misma combinación sigue en curso; no duplicar conteo
      }
      prevSig = sig;

      // Medir vida real de esta combinación hasta que cambie o hasta 36 velas M5
      let endIdx = i;
      while (endIdx + 1 < grid.length && endIdx + 1 - i < COMBO_TRACK_MAX_M5_BARS) {
        const nextSig = PILLAR_DEFS.filter(d => grid[endIdx + 1].states[d.id] === bias)
          .map(d => d.id)
          .join('+');
        if (nextSig !== sig) break;
        endIdx += 1;
      }

      const startPrice = row.m5.close;
      let mfe = 0;
      let mae = 0;
      const trackUntil = Math.min(grid.length - 1, Math.max(endIdx + 1, i + 12), i + COMBO_TRACK_MAX_M5_BARS);

      for (let k = i + 1; k <= trackUntil; k++) {
        const b = grid[k].m5;
        const fav = bias === 'BULL' ? (b.high - startPrice) * PIP_SCALE : (startPrice - b.low) * PIP_SCALE;
        const adv = bias === 'BULL' ? (startPrice - b.low) * PIP_SCALE : (b.high - startPrice) * PIP_SCALE;
        if (fav > mfe) mfe = fav;
        if (adv > mae) mae = adv;
        // Cortar seguimiento tras terminar el tramo si cae fuerte en contra
        if (k > endIdx && adv >= 10.0) break;
      }

      const closeRow = grid[Math.min(grid.length - 1, endIdx + (endIdx + 1 < grid.length ? 1 : 0))];
      const netPips = r1((bias === 'BULL' ? closeRow.m5.close - startPrice : startPrice - closeRow.m5.close) * PIP_SCALE);
      const mfeR = Math.max(0, r1(mfe));
      const maeR = Math.max(0, r1(mae));

      const h1T = row.states.TREND_H1;
      const h1D = row.states.DIR_H1;
      let h1Regime: TDComboEpisodeRecord['h1Regime'] = 'EN_LATERAL_H1';
      if (h1T === bias || h1D === bias) {
        h1Regime = 'A_FAVOR_H1';
      } else if ((h1T !== 'NONE' && h1T !== 'NEUTRAL' && h1T !== bias) || (h1D !== 'NONE' && h1D !== 'NEUTRAL' && h1D !== bias)) {
        h1Regime = 'CONTRA_H1';
      }

      const durBars = (endIdx - i) + 1;
      episodes.push({
        comboId: `CMB_${bias}_${sig}_${row.m5.time}`,
        dateKey: row.m5.dateKey,
        startTime: row.m5.time,
        startIso: row.m5.timeIso,
        endTime: endIdx < grid.length - 1 ? grid[endIdx + 1].m5.time : null,
        endIso: endIdx < grid.length - 1 ? grid[endIdx + 1].m5.timeIso : null,
        bias,
        pillars: activePillars,
        comboKey: sig,
        comboLabel: activePillars.map(p => labelMap.get(p) ?? p).join(' + '),
        pillarCount: activePillars.length,
        h1Regime,
        startPrice,
        durationM5Bars: durBars,
        durationMin: durBars * 5,
        mfePips: mfeR,
        maePips: maeR,
        netPips,
        pipBucket: classifyPipBucket(mfeR),
      });
    }
  }

  const summarizeGroup = (key: string, label: string, pillarCount: number, list: TDComboEpisodeRecord[]): TDComboSummaryRow => {
    const buckets = emptyBuckets();
    for (const e of list) incrementBucket(buckets, e.mfePips);
    const n = list.length;
    return {
      key,
      label,
      pillarCount,
      eventsCount: n,
      usable3pPct: n > 0 ? Math.round((list.filter(x => x.mfePips >= 3).length / n) * 100) : 0,
      usable6pPct: n > 0 ? Math.round((list.filter(x => x.mfePips >= 6).length / n) * 100) : 0,
      strong10pPct: n > 0 ? Math.round((list.filter(x => x.mfePips >= 10).length / n) * 100) : 0,
      avgMfePips: avgOrNull(list.map(x => x.mfePips)) ?? 0,
      medianMfePips: medianOrNull(list.map(x => x.mfePips)) ?? 0,
      avgMaePips: avgOrNull(list.map(x => x.maePips)) ?? 0,
      avgDurationMin: avgOrNull(list.map(x => x.durationMin)) ?? 0,
      buckets,
      bullCount: list.filter(x => x.bias === 'BULL').length,
      bearCount: list.filter(x => x.bias === 'BEAR').length,
      lateralH1Count: list.filter(x => x.h1Regime === 'EN_LATERAL_H1').length,
      withH1Count: list.filter(x => x.h1Regime === 'A_FAVOR_H1').length,
    };
  };

  // 1. Resumen por cardinalidad: 1 pilar solo vs 2 conjuntos vs 3 conjuntos vs 4+ conjuntos
  const tierStats: TDComboSummaryRow[] = [
    { key: 'TIER_1', label: '1 Pilar Solo (Individual)', count: 1, filter: (e: TDComboEpisodeRecord) => e.pillarCount === 1 },
    { key: 'TIER_2', label: '2 Pilares Alineados', count: 2, filter: (e: TDComboEpisodeRecord) => e.pillarCount === 2 },
    { key: 'TIER_3', label: '3 Pilares Alineados', count: 3, filter: (e: TDComboEpisodeRecord) => e.pillarCount === 3 },
    { key: 'TIER_4P', label: '4+ Pilares Alineados (Confluencia)', count: 4, filter: (e: TDComboEpisodeRecord) => e.pillarCount >= 4 },
  ]
    .map(t => summarizeGroup(t.key, t.label, t.count, episodes.filter(t.filter)))
    .filter(row => row.eventsCount > 0);

  // 2. Agrupación por combinaciones exactas (top combinaciones más frecuentes y de mayor calidad)
  const byKey = new Map<string, TDComboEpisodeRecord[]>();
  for (const ep of episodes) {
    const arr = byKey.get(ep.comboKey) || [];
    arr.push(ep);
    byKey.set(ep.comboKey, arr);
  }

  const comboStats: TDComboSummaryRow[] = Array.from(byKey.entries())
    .map(([key, list]) => summarizeGroup(key, list[0].comboLabel, list[0].pillarCount, list))
    .sort((a, b) => b.usable6pPct - a.usable6pPct || b.avgMfePips - a.avgMfePips || b.eventsCount - a.eventsCount)
    .slice(0, 24);

  return { episodes, tierStats, comboStats };
}

/**
 * Analiza divergencias entre Trend 1H vs Dir 1H y entre 1H vs 15M/5M para saber quién domina.
 */
function buildDivergenceAnalysis(
  candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>,
  grid: M5GridRow[],
): { events: TDDivergenceEvent[]; stats: TDDivergenceGroupStat[] } {
  const h1List = [...(candlesByTf.H1 || [])].sort((a, b) => a.time - b.time);
  const events: TDDivergenceEvent[] = [];

  // 1. Trend 1H vs Dir 1H sobre barras H1 (agrupando tramos consecutivos de divergencia)
  let prevH1DivKey = '';
  for (let i = 0; i < h1List.length - 1; i++) {
    const h = h1List[i];
    const tC = h.trend.canonical;
    const dC = h.direction.canonical;
    if (tC === 'NONE' || dC === 'NONE' || tC === dC || (tC === 'NEUTRAL' && dC === 'NEUTRAL')) {
      prevH1DivKey = '';
      continue;
    }

    let subtype = '';
    if ((tC === 'BULL' && dC === 'BEAR') || (tC === 'BEAR' && dC === 'BULL')) {
      subtype = 'H1_CONFLICTO_OPUESTO';
    } else if (tC === 'NEUTRAL' && (dC === 'BULL' || dC === 'BEAR')) {
      subtype = h.direction.clear ? 'H1_TREND_LATERAL_VS_DIR_CLEAR' : 'H1_TREND_LATERAL_VS_DIR_DEBO';
    } else {
      subtype = 'H1_TREND_ACTIVO_VS_DIR_NEUTRAL';
    }

    const divKey = `${subtype}|${tC}|${dC}`;
    if (divKey === prevH1DivKey) continue;
    prevH1DivKey = divKey;

    const startPx = h.close;
    const evalEnd = Math.min(h1List.length - 1, i + 6);
    let maxBull = 0;
    let maxBear = 0;
    for (let k = i + 1; k <= evalEnd; k++) {
      maxBull = Math.max(maxBull, (h1List[k].high - startPx) * PIP_SCALE);
      maxBear = Math.max(maxBear, (startPx - h1List[k].low) * PIP_SCALE);
    }

    const pipsDir = dC === 'BULL' ? r1(maxBull) : dC === 'BEAR' ? r1(maxBear) : r1(Math.max(maxBull, maxBear));
    const pipsTrend = tC === 'BULL' ? r1(maxBull) : tC === 'BEAR' ? r1(maxBear) : r1(Math.min(maxBull, maxBear));

    let winner: TDDivergenceEvent['winner'] = 'LATERAL_EMPATE';
    if (dC === 'BULL' || dC === 'BEAR') {
      const opp = dC === 'BULL' ? maxBear : maxBull;
      if (pipsDir >= 6.0 && pipsDir > opp + 2.0) winner = 'DIR_DOMINA';
      else if (opp >= 6.0 && opp > pipsDir + 2.0) winner = 'TREND_DOMINA';
    } else if (tC === 'BULL' || tC === 'BEAR') {
      const dirSide = tC === 'BULL' ? maxBull : maxBear;
      const oppSide = tC === 'BULL' ? maxBear : maxBull;
      if (dirSide >= 6.0 && dirSide > oppSide + 2.0) winner = 'TREND_DOMINA';
      else if (oppSide >= 6.0 && oppSide > dirSide + 2.0) winner = 'DIR_DOMINA';
    }

    events.push({
      id: `DIV_H1_${h.time}`,
      dateKey: h.dateKey,
      time: h.time,
      timeIso: h.timeIso,
      scope: 'H1_TREND_VS_DIR',
      subtype,
      h1TrendDir: h.trend.direction,
      h1TrendStrength: h.trend.forceClass,
      h1TrendExhaustion: h.trend.exhaustionLevel ?? (h.trend.exhausted ? 'AGOTADO' : 'NORMAL'),
      h1DirBias: h.direction.bias,
      h1DirScore: h.direction.score,
      h1DirAdx: h.direction.adx,
      h1DirEr: h.direction.er,
      h1DirClear: h.direction.clear,
      lowerTfBias: 'NONE',
      startPrice: startPx,
      pipsTowardDirOrLower: pipsDir,
      pipsTowardTrendOrH1: pipsTrend,
      winner,
    });
  }

  // 2. 1H vs 15M/5M sobre el grid M5 (cuando M15+M5 están alineados vs H1 opuesto o lateral)
  let prevCrossKey = '';
  for (let i = 0; i < grid.length - 2; i++) {
    const row = grid[i];
    const s = row.states;
    const m5Bias = s.DIR_M5 === s.TREND_M5 && (s.DIR_M5 === 'BULL' || s.DIR_M5 === 'BEAR') ? s.DIR_M5 : 'NONE';
    const m15Bias = s.DIR_M15 === s.TREND_M15 && (s.DIR_M15 === 'BULL' || s.DIR_M15 === 'BEAR') ? s.DIR_M15 : (s.DIR_M15 === 'BULL' || s.DIR_M15 === 'BEAR' ? s.DIR_M15 : 'NONE');
    if (m5Bias === 'NONE' || m15Bias !== m5Bias) {
      prevCrossKey = '';
      continue;
    }

    const h1Op = s.TREND_H1;
    const h1D = s.DIR_H1;
    let subtype = '';
    if ((h1Op === 'BULL' || h1Op === 'BEAR') && h1Op !== m5Bias) {
      subtype = 'CONTRA_TREND_H1';
    } else if (h1Op === 'NEUTRAL' && h1D !== m5Bias) {
      subtype = h1D === 'NEUTRAL' ? 'EN_H1_LATERAL' : 'CONTRA_DIR_H1';
    } else {
      prevCrossKey = '';
      continue;
    }

    const key = `${subtype}|${m5Bias}`;
    if (key === prevCrossKey) continue;
    prevCrossKey = key;

    const startPx = row.m5.close;
    const endIdx = Math.min(grid.length - 1, i + 18); // 90 min
    let maxFavor = 0;
    let maxContra = 0;
    for (let k = i + 1; k <= endIdx; k++) {
      const b = grid[k].m5;
      const fav = m5Bias === 'BULL' ? (b.high - startPx) * PIP_SCALE : (startPx - b.low) * PIP_SCALE;
      const con = m5Bias === 'BULL' ? (startPx - b.low) * PIP_SCALE : (b.high - startPx) * PIP_SCALE;
      if (fav > maxFavor) maxFavor = fav;
      if (con > maxContra) maxContra = con;
    }

    const pLow = r1(maxFavor);
    const pH1 = r1(maxContra);
    const winner: TDDivergenceEvent['winner'] =
      pLow >= 6.0 && pLow > pH1 + 2.0 ? 'LOWER_TF_DOMINA' : pH1 >= 6.0 && pH1 > pLow + 2.0 ? 'H1_DOMINA' : 'LATERAL_EMPATE';

    events.push({
      id: `DIV_CROSS_${row.m5.time}`,
      dateKey: row.m5.dateKey,
      time: row.m5.time,
      timeIso: row.m5.timeIso,
      scope: 'H1_VS_M15_M5',
      subtype,
      h1TrendDir: row.h1?.trend.direction ?? 'N/A',
      h1TrendStrength: row.h1?.trend.forceClass ?? null,
      h1TrendExhaustion: row.h1?.trend.exhaustionLevel ?? null,
      h1DirBias: row.h1?.direction.bias ?? 'N/A',
      h1DirScore: row.h1?.direction.score ?? null,
      h1DirAdx: row.h1?.direction.adx ?? null,
      h1DirEr: row.h1?.direction.er ?? null,
      h1DirClear: row.h1?.direction.clear ?? null,
      lowerTfBias: m5Bias,
      startPrice: startPx,
      pipsTowardDirOrLower: pLow,
      pipsTowardTrendOrH1: pH1,
      winner,
    });
  }

  const SUBTYPE_LABELS: Record<string, string> = {
    H1_CONFLICTO_OPUESTO: 'Trend 1H vs Dir 1H en direcciones opuestas (BULL vs BEAR)',
    H1_TREND_LATERAL_VS_DIR_CLEAR: 'Trend 1H LATERAL vs Dir 1H CLEAR activa',
    H1_TREND_LATERAL_VS_DIR_DEBO: 'Trend 1H LATERAL vs Dir 1H débil (sin clear)',
    H1_TREND_ACTIVO_VS_DIR_NEUTRAL: 'Trend 1H direccional mientras Dir 1H pasó a NEUTRAL',
    CONTRA_TREND_H1: '15M+5M atacan EN CONTRA de Trend 1H',
    CONTRA_DIR_H1: '15M+5M atacan EN CONTRA de Dir 1H (Trend 1H lateral)',
    EN_H1_LATERAL: '15M+5M toman dirección dentro de 1H LATERAL',
  };

  const groups = new Map<string, TDDivergenceEvent[]>();
  for (const ev of events) {
    const k = `${ev.scope}|${ev.subtype}`;
    const arr = groups.get(k) || [];
    arr.push(ev);
    groups.set(k, arr);
  }

  const stats: TDDivergenceGroupStat[] = [];
  for (const [k, list] of groups.entries()) {
    const [scope, subtype] = k.split('|') as ['H1_TREND_VS_DIR' | 'H1_VS_M15_M5', string];
    const dirLow = list.filter(x => x.winner === 'DIR_DOMINA' || x.winner === 'LOWER_TF_DOMINA').length;
    const trH1 = list.filter(x => x.winner === 'TREND_DOMINA' || x.winner === 'H1_DOMINA').length;
    const tie = list.length - dirLow - trH1;
    const avgDL = avgOrNull(list.map(x => x.pipsTowardDirOrLower));
    const avgTH = avgOrNull(list.map(x => x.pipsTowardTrendOrH1));

    const label = SUBTYPE_LABELS[subtype] || subtype;
    let dominantInsight = 'Muestra equilibrada entre ambos bandos';
    if (scope === 'H1_TREND_VS_DIR') {
      dominantInsight =
        dirLow > trH1
          ? `Dir 1H suele anticipar/dominar (${dirLow}/${list.length}, prom +${avgDL ?? 0}p)`
          : trH1 > dirLow
            ? `Trend 1H impone freno/dirección (${trH1}/${list.length})`
            : `Fuerzas en rango contenido (${tie}/${list.length} lateral)`;
    } else {
      dominantInsight =
        dirLow > trH1
          ? `15M+5M logran recorrido (${dirLow}/${list.length}, prom +${avgDL ?? 0}p)`
          : `1H frena/revierte a 15M+5M (${trH1}/${list.length})`;
    }

    stats.push({
      scope,
      subtype,
      label,
      totalCases: list.length,
      dirOrLowerWon: dirLow,
      trendOrH1Won: trH1,
      tieLateral: tie,
      dirOrLowerWinPct: list.length > 0 ? Math.round((dirLow / list.length) * 100) : 0,
      trendOrH1WinPct: list.length > 0 ? Math.round((trH1 / list.length) * 100) : 0,
      avgPipsDirOrLower: avgDL,
      avgPipsTrendOrH1: avgTH,
      dominantInsight,
    });
  }

  return { events, stats };
}

/**
 * Escanea giros reales del precio (>= 8.0 pips en M5) y mide exactamente cuántas velas M5
 * tardó en reaccionar cada pilar (ciclo 0..12) + la firma del sistema al inicio del giro.
 */
function buildReversalPatternAnalysis(grid: M5GridRow[]): {
  reversals: TDReversalEvent[];
  lagStats: TDReversalPillarLagStat[];
  topSignatures: TDReversalSignatureStat[];
} {
  if (grid.length < 15) {
    return { reversals: [], lagStats: [], topSignatures: [] };
  }

  const MIN_SWING_PIPS = 8.0;
  const LOOK_PIVOT = 3; // 3 velas a cada lado en M5 (15m por lado)
  const MAX_LAG_SEARCH = 12;

  const reversals: TDReversalEvent[] = [];
  let lastAcceptedIdx = -99;

  for (let i = LOOK_PIVOT; i < grid.length - 6; i++) {
    if (i - lastAcceptedIdx < 6) continue;
    const center = grid[i].m5;

    let isPivotLow = true;
    let isPivotHigh = true;
    for (let j = i - LOOK_PIVOT; j <= Math.min(grid.length - 1, i + LOOK_PIVOT); j++) {
      if (j === i) continue;
      if (grid[j].m5.low <= center.low) isPivotLow = false;
      if (grid[j].m5.high >= center.high) isPivotHigh = false;
    }
    if (!isPivotLow && !isPivotHigh) continue;

    const newBias: 'BULL' | 'BEAR' = isPivotLow ? 'BULL' : 'BEAR';
    const swingPrice = newBias === 'BULL' ? center.low : center.high;

    // Medir hasta 24 velas M5 adelante cuánto recorrió realmente ese giro antes de caer bajo su extremo
    let maxRun = 0;
    let barsToMax = 0;
    const fwdEnd = Math.min(grid.length - 1, i + 24);
    for (let k = i + 1; k <= fwdEnd; k++) {
      const b = grid[k].m5;
      const run = newBias === 'BULL' ? (b.high - swingPrice) * PIP_SCALE : (swingPrice - b.low) * PIP_SCALE;
      const broken = newBias === 'BULL' ? b.low < swingPrice - 0.00015 : b.high > swingPrice + 0.00015;
      if (run > maxRun) {
        maxRun = run;
        barsToMax = k - i;
      }
      if (broken && maxRun < MIN_SWING_PIPS) break;
    }

    if (maxRun < MIN_SWING_PIPS) continue;
    lastAcceptedIdx = i;

    const stateAtSwing = { ...grid[i].states };
    const reactionLagBars = {} as Record<TDPillarId, number | null>;
    const fast: string[] = [];
    const slow: string[] = [];

    for (const def of PILLAR_DEFS) {
      let lag: number | null = null;
      const searchEnd = Math.min(grid.length - 1, i + MAX_LAG_SEARCH);
      for (let k = i; k <= searchEnd; k++) {
        if (grid[k].states[def.id] === newBias) {
          lag = k - i;
          break;
        }
      }
      reactionLagBars[def.id] = lag;
      if (lag != null && lag <= 2) fast.push(`${def.label}(+${lag}v)`);
      else if (lag == null || lag >= 5) slow.push(`${def.label}(${lag != null ? `+${lag}v` : '>12v'})`);
    }

    const sigParts = [
      `Mic:${stateAtSwing.MICRO_M5}`,
      `D5:${stateAtSwing.DIR_M5}`,
      `T5:${stateAtSwing.TREND_M5}`,
      `D15:${stateAtSwing.DIR_M15}`,
      `T15:${stateAtSwing.TREND_M15}`,
      `H1:${stateAtSwing.TREND_H1}/${stateAtSwing.DIR_H1}`,
    ];

    reversals.push({
      id: `REV_${newBias}_${center.time}`,
      dateKey: center.dateKey,
      swingTime: center.time,
      swingIso: center.timeIso,
      swingPrice,
      newBias,
      maxRunPips: r1(maxRun),
      barsToMaxRun: barsToMax,
      stateAtSwing,
      reactionLagBars,
      firstFastReactors: fast,
      slowLaggards: slow,
      signatureAtSwing: sigParts.join(' · '),
    });
  }

  const lagStats: TDReversalPillarLagStat[] = PILLAR_DEFS.map(def => {
    const lags = reversals
      .map(rv => rv.reactionLagBars[def.id])
      .filter((v): v is number => v !== null);
    const within3 = lags.filter(v => v <= 3).length;
    return {
      pillar: def.id,
      label: def.label,
      detectedWithin12vCount: lags.length,
      totalReversals: reversals.length,
      detectedPct: reversals.length > 0 ? Math.round((lags.length / reversals.length) * 100) : 0,
      avgLagM5Bars: avgOrNull(lags),
      medianLagM5Bars: medianOrNull(lags),
      within3BarsPct: reversals.length > 0 ? Math.round((within3 / reversals.length) * 100) : 0,
    };
  });

  const sigMap = new Map<string, TDReversalEvent[]>();
  for (const rv of reversals) {
    const arr = sigMap.get(rv.signatureAtSwing) || [];
    arr.push(rv);
    sigMap.set(rv.signatureAtSwing, arr);
  }
  const topSignatures: TDReversalSignatureStat[] = Array.from(sigMap.entries())
    .map(([signature, list]) => {
      const avgMic = avgOrNull(list.map(x => x.reactionLagBars.MICRO_M5).filter((v): v is number => v !== null));
      const avgD5 = avgOrNull(list.map(x => x.reactionLagBars.DIR_M5).filter((v): v is number => v !== null));
      const avgT5 = avgOrNull(list.map(x => x.reactionLagBars.TREND_M5).filter((v): v is number => v !== null));
      return {
        signature,
        count: list.length,
        avgRunPips: avgOrNull(list.map(x => x.maxRunPips)) ?? 0,
        avgMicroLagBars: avgMic,
        avgDir5mLagBars: avgD5,
        avgTrend5mLagBars: avgT5,
      };
    })
    .sort((a, b) => b.count - a.count || b.avgRunPips - a.avgRunPips)
    .slice(0, 12);

  return { reversals, lagStats, topSignatures };
}

/**
 * Punto de entrada principal del Motor de Inteligencia Trend & Dirección.
 * Puede ejecutarse sobre la ventana viva completa (`RECENT`) o una fecha diaria (`YYYY-MM-DD`).
 */
export function computeTrendDirectionIntelligence(params: {
  candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>;
  liveCandlesByTf?: Record<TDTimeframe, TDCandleTrendDirPoint[]>;
  scopeLabel?: string;
  dailyIntelArchives?: TDDailyIntelArchiveItem[];
}): TrendDirectionIntelligencePayload {
  const { candlesByTf, liveCandlesByTf, scopeLabel = 'VENTANA_RECIENTE', dailyIntelArchives = [] } = params;

  const liveBoard = buildLiveBoard(liveCandlesByTf ?? candlesByTf);
  const m5Bars = candlesByTf.M5 || [];

  const allPillarEvents: TDPillarEventRecord[] = [];
  const individualStats: TDIndividualPillarStats[] = [];

  for (const def of PILLAR_DEFS) {
    const native = candlesByTf[def.timeframe] || [];
    const evs = extractPillarEvents(def, native, m5Bars);
    allPillarEvents.push(...evs);
    individualStats.push(summarizeIndividualPillar(def, evs));
  }

  const activePillarTrackers = allPillarEvents
    .filter(e => e.status === 'ACTIVE')
    .sort((a, b) => PILLAR_DEFS.findIndex(d => d.id === a.pillar) - PILLAR_DEFS.findIndex(d => d.id === b.pillar));

  const recentPillarEvents = [...allPillarEvents]
    .sort((a, b) => b.startTime - a.startTime)
    .slice(0, 150);

  const { waves, speedStats } = buildReactionWaves(allPillarEvents);
  const grid = buildCausalM5Grid(candlesByTf);
  const { episodes: comboEpisodes, tierStats, comboStats } = buildComboAnalysis(grid);
  const { events: divEvents, stats: divergenceStats } = buildDivergenceAnalysis(candlesByTf, grid);
  const { reversals, lagStats: reversalLagStats, topSignatures: topReversalSignatures } = buildReversalPatternAnalysis(grid);

  return {
    updatedAt: Date.now(),
    timeframeScope: scopeLabel,
    liveBoard,
    activePillarTrackers,
    recentPillarEvents,
    individualStats,
    speedStats,
    recentReactionWaves: [...waves].sort((a, b) => b.startTime - a.startTime).slice(0, 40),
    tierStats,
    comboStats,
    recentComboEpisodes: [...comboEpisodes].sort((a, b) => b.startTime - a.startTime).slice(0, 120),
    divergenceStats,
    recentDivergences: [...divEvents].sort((a, b) => b.time - a.time).slice(0, 80),
    reversalLagStats,
    topReversalSignatures,
    recentReversals: [...reversals].sort((a, b) => b.swingTime - a.swingTime).slice(0, 30),
    dailyIntelArchives,
  };
}

/**
 * Persiste el registro diario estructurado de eventos individuales, combinaciones,
 * olas de reacción, divergencias y reversiones en `trend_direccion/daily/trend_dir_intel_YYYY-MM-DD.json`.
 */
export async function persistDailyIntelligenceFile(
  dailyDir: string,
  dateKey: string,
  dayCandlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>,
): Promise<TDDailyIntelArchiveItem | null> {
  try {
    if (!fs.existsSync(dailyDir)) fs.mkdirSync(dailyDir, { recursive: true });
    const intel = computeTrendDirectionIntelligence({
      candlesByTf: dayCandlesByTf,
      scopeLabel: dateKey,
    });

    const allEvForDay = PILLAR_DEFS.flatMap(def =>
      extractPillarEvents(def, dayCandlesByTf[def.timeframe] || [], dayCandlesByTf.M5 || []),
    ).sort((a, b) => b.startTime - a.startTime);

    const fileObj: DailyIntelPersistedFile = {
      version: INTEL_VERSION,
      dateKey,
      updatedAt: Date.now(),
      summary: {
        pillarEventsCount: allEvForDay.length,
        usableEventsCount: allEvForDay.filter(e => e.mfePips >= 3.0).length,
        comboEpisodesCount: intel.recentComboEpisodes.length,
        divergencesCount: intel.recentDivergences.length,
        reversalsCount: intel.recentReversals.length,
      },
      pillarEvents: allEvForDay,
      comboEpisodes: intel.recentComboEpisodes,
      reactionWaves: intel.recentReactionWaves,
      divergences: intel.recentDivergences,
      reversals: intel.recentReversals,
    };

    const jsonPath = path.join(dailyDir, `trend_dir_intel_${dateKey}.json`);
    await fs.promises.writeFile(jsonPath, JSON.stringify(fileObj, null, 2), 'utf8');

    return {
      dateKey,
      jsonPath,
      pillarEventsCount: fileObj.summary.pillarEventsCount,
      usableEventsCount: fileObj.summary.usableEventsCount,
      comboEpisodesCount: fileObj.summary.comboEpisodesCount,
      divergencesCount: fileObj.summary.divergencesCount,
      reversalsCount: fileObj.summary.reversalsCount,
    };
  } catch {
    return null;
  }
}

export function listDailyIntelArchives(dailyDir: string): TDDailyIntelArchiveItem[] {
  if (!fs.existsSync(dailyDir)) return [];
  const items: TDDailyIntelArchiveItem[] = [];
  try {
    const files = fs.readdirSync(dailyDir).filter(f => /^trend_dir_intel_\d{4}-\d{2}-\d{2}\.json$/.test(f));
    for (const f of files) {
      const fp = path.join(dailyDir, f);
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8')) as DailyIntelPersistedFile;
        if (parsed?.dateKey && parsed?.summary) {
          items.push({
            dateKey: parsed.dateKey,
            jsonPath: fp,
            pillarEventsCount: parsed.summary.pillarEventsCount ?? 0,
            usableEventsCount: parsed.summary.usableEventsCount ?? 0,
            comboEpisodesCount: parsed.summary.comboEpisodesCount ?? 0,
            divergencesCount: parsed.summary.divergencesCount ?? 0,
            reversalsCount: parsed.summary.reversalsCount ?? 0,
          });
        }
      } catch {
        // ignore corrupt
      }
    }
  } catch {
    return [];
  }
  return items.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}
