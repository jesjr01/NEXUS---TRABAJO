import fs from 'fs';
import path from 'path';
import type { BlackboxStats, ParsedBlackboxEvent } from './route';
import {
  buildNeuronSummary,
  buildComboRankings,
  NEURON_META,
  type K1EvaluatedEvent,
  type K1NeuronCode,
  type K1NeuronSummary,
  type K1CombinationStat,
} from './K1OutcomeAnalyzer';
import { normalizeCanonicalDir, type CanonicalDir } from './ForensicNarrator';
import type { NGeo05NarratorEntry } from './NGeo05Narrator';

export type PeriodScale = 'daily' | 'weekly' | 'monthly';

export interface PeriodPairAlignmentStat {
  label: string;
  totalComparable: number;
  alignedDirectional: number;
  alignedPct: number;
  bothNeutral: number;
  conflicts: number;
  confirmedAligned?: number;
}

export interface PeriodAlignmentSummary {
  totalCycles: number;
  triggerVsMicro: PeriodPairAlignmentStat;
  h1TrendVsDir?: PeriodPairAlignmentStat;
  m15TrendVsDir: PeriodPairAlignmentStat;
  m5TrendVsDir: PeriodPairAlignmentStat;
}

export interface PeriodNGeo05Summary {
  totalEvaluated: number;
  rompeCount: number;
  noRompeCount: number;
  notAvailableCount: number;
  byWallTimeframe: { H1: number; M15: number; M5: number; NONE: number };
  exPost: {
    pending: number;
    rompeConfirmada: number;
    falsaRuptura: number;
    noRompeAcertado: number;
    frenoFalso: number;
    sinLlegada: number;
  };
  microNotes: {
    conjuntoAFavor: number;
    avisoFrenoContraMuro: number;
    microListaTriggerDebil: number;
  };
}

export interface PeriodK1Summary {
  totalK1Events: number;
  evaluatedEventsCount: number;
  global: K1NeuronSummary;
  byNeuron: Record<K1NeuronCode, K1NeuronSummary>;
  topWinningCombos: K1CombinationStat[];
  topLosingCombos: K1CombinationStat[];
}

export interface PeriodDeltaComparison {
  previousPeriodKey: string;
  previousLabel: string;
  decisionsDelta: number;
  approvalRateDelta: number;       // puntos porcentuales (ej. +2.4)
  k1EventsDelta: number;
  k1ProductivePctDelta: number;    // puntos porcentuales
  k1AvgMfeDelta: number | null;    // pips
  k1AvgMaeDelta: number | null;    // pips
  ngeo05RompeDelta: number;
  topRejectShift: string | null;   // código de rechazo que más varió
  trendVerdict: 'MEJORA' | 'DESMEJORA' | 'ESTABLE' | 'SIN_BASE';
  summaryText: string;
}

export interface DailyCompactDecision {
  tickKey: string;
  timestamp: number;
  status: 'APROBADA' | 'RECHAZADA' | 'ERROR';
  decisionLayer: 'K1' | 'K2' | 'C7' | 'TOTAL';
  session: 'LONDRES' | 'OVERLAP_NY_LDN' | 'NUEVA_YORK' | 'ASIA_OTRO';
  rejectCode?: string;
  rejectDetail?: string;
  blockingBlock?: string;
}

export interface DailyCompactAlignment {
  tickKey: string;
  timestamp: number;
  triggerDir: CanonicalDir;
  triggerConfirmed: boolean;
  microDir: CanonicalDir;
  h1Trend?: CanonicalDir;
  h1Dir?: CanonicalDir;
  m15Trend: CanonicalDir;
  m15Dir: CanonicalDir;
  m5Trend: CanonicalDir;
  m5Dir: CanonicalDir;
}

export interface DailyCompactNGeo05 {
  tickKey: string;
  timestamp: number;
  verdict: 'ROMPE' | 'NO_ROMPE' | 'NO_DISPONIBLE';
  wallTimeframe: 'H1' | 'M15' | 'M5' | 'NONE';
  exPostOutcome: string;
  microCategory: string;
}

export interface PeriodoStatsSnapshot {
  periodType: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  periodKey: string;
  label: string;
  startDate: string;
  endDate: string;
  daysIncluded: string[];
  updatedAt: number;
  decisions: BlackboxStats;
  k1: PeriodK1Summary;
  alignment: PeriodAlignmentSummary;
  ngeo05: PeriodNGeo05Summary;
  deltaVsPrevious: PeriodDeltaComparison | null;
}

interface StoredDailyBucket extends PeriodoStatsSnapshot {
  _records: {
    decisions: Record<string, DailyCompactDecision>;
    k1: Record<string, K1EvaluatedEvent>;
    alignment: Record<string, DailyCompactAlignment>;
    ngeo05: Record<string, DailyCompactNGeo05>;
  };
}

export interface PeriodIndexItem {
  periodKey: string;
  label: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  totalEvaluated: number;
  totalApproved: number;
  approvalRate: number;
  totalK1Events: number;
  k1ProductivePct: number;
  k1AvgMfePips: number | null;
  trendVerdict: 'MEJORA' | 'DESMEJORA' | 'ESTABLE' | 'SIN_BASE';
  updatedAt: number;
}

export interface PeriodStatisticsPayload {
  updatedAt: number;
  baseDir: string;
  currentKeys: {
    daily: string;
    weekly: string;
    monthly: string;
  };
  today: PeriodoStatsSnapshot | null;
  thisWeek: PeriodoStatsSnapshot | null;
  thisMonth: PeriodoStatsSnapshot | null;
  selected: PeriodoStatsSnapshot | null;
  available: {
    daily: PeriodIndexItem[];
    weekly: PeriodIndexItem[];
    monthly: PeriodIndexItem[];
  };
}

const REJECT_LABELS: Record<string, string> = {
  REJECT_NO_SPACE: 'Sin Espacio Geométrico (Muro Inmediato K2)',
  NO_SOVEREIGN_DIRECTION: 'Sin Dirección Soberana M5 (Neutral/Hold K1)',
  REJECT_TP_TOO_SMALL: 'Take Profit Insuficiente (< 2 pips K2)',
  CONVICTION_TOO_LOW: 'Sin Entrada en Estrategias C6 (0/3 en ENTRY_FOUND)',
  HIGH_DISAGREEMENT: 'Conflicto Simultáneo BUY vs SELL entre Estrategias (K1)',
  INVALID_NEURON_SNAPSHOT: 'Snapshot de Neuronas Inválido o Legado (K1)',
  INVALID_SNAPSHOT_HOLD: 'Snapshot de Neuronas Inválido o Legado (K1)',
  FRICTION_EXCEEDS_THRUST: 'Fricción Excede al Empuje (Conveniencia K1)',
  CLEAR_HAZARD_REVERSAL: 'Peligro Claro: Impulso Agotado vs Muro Inmediato (K1)',
  REJECTED_GEOMETRY: 'Rechazo por Barrera Geométrica K2',
  REJECT_REGIME: 'Régimen de Mercado No Favorable',
  REJECT_SPREAD: 'Spread Excesivo para Scalping',
  REJECT_VOLATILITY: 'Volatilidad Extrema o Insuficiente',
  REJECT_MOMENTUM: 'Agotamiento de Impulso / Inercia Débil',
  REJECT_RISK_CAPA8: 'Bloqueo Preventivo Capa 8 (Límite Riesgo)',
  REJECT_SESSION: 'Filtro de Horario / Fuera de Sesión',
  REJECT_SESSION_ASIA: 'Filtro Horario Soberano C1 (Bloqueo Nocturno Asia/Tokio)',
};

function humanizeReject(code: string): string {
  return REJECT_LABELS[code] || code;
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDayKeyUtc(tsMs: number): string {
  const d = new Date(tsMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * Devuelve la clave semanal ISO (Lunes = inicio de semana, Domingo = fin de semana).
 * Así, cada lunes cambia automáticamente de archivo semanal sin borrar semanas previas.
 */
export function getIsoWeekInfoUtc(tsMs: number): {
  weekKey: string;
  startDate: string;
  endDate: string;
  label: string;
} {
  const d = new Date(tsMs);
  const utcDayMidnight = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  // Lunes=1 .. Domingo=7
  const isoDay = utcDayMidnight.getUTCDay() === 0 ? 7 : utcDayMidnight.getUTCDay();

  const monday = new Date(utcDayMidnight);
  monday.setUTCDate(utcDayMidnight.getUTCDate() - (isoDay - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  // Jueves de la semana ISO determina el año ISO
  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay();
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));

  const diffDays = Math.round((monday.getTime() - week1Monday.getTime()) / 86_400_000);
  const weekNo = Math.floor(diffDays / 7) + 1;

  const weekKey = `${isoYear}-W${pad2(weekNo)}`;
  const startDate = getDayKeyUtc(monday.getTime());
  const endDate = getDayKeyUtc(sunday.getTime());
  return {
    weekKey,
    startDate,
    endDate,
    label: `Semana ${weekKey} (${startDate} a ${endDate})`,
  };
}

export function getMonthInfoUtc(tsMs: number): {
  monthKey: string;
  startDate: string;
  endDate: string;
  label: string;
} {
  const d = new Date(tsMs);
  const year = d.getUTCFullYear();
  const monthIdx = d.getUTCMonth();
  const monthKey = `${year}-${pad2(monthIdx + 1)}`;
  const lastDay = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const startDate = `${monthKey}-01`;
  const endDate = `${monthKey}-${pad2(lastDay)}`;
  return {
    monthKey,
    startDate,
    endDate,
    label: `Mes ${monthKey}`,
  };
}

export function dayKeyToTimestamp(dayKey: string): number {
  const parsed = Date.parse(`${dayKey}T12:00:00Z`);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function extractTickKeyFromId(idOrPath: string): string {
  const match = String(idOrPath || '').match(/(TICK-\d{8}-\d{6}-\d+)/);
  return match ? match[1] : String(idOrPath || '');
}

export function computeBlackboxStatsFromCompact(records: DailyCompactDecision[]): BlackboxStats {
  const total = records.length;
  const approved = records.filter(e => e.status === 'APROBADA').length;
  const rejected = records.filter(e => e.status === 'RECHAZADA').length;
  const k1RejectionsCount = records.filter(e => e.decisionLayer === 'K1').length;
  const k2RejectionsCount = records.filter(e => e.decisionLayer === 'K2').length;
  const c7RejectionsCount = records.filter(e => e.decisionLayer === 'C7').length;

  const codeCounts: Record<string, { count: number; sampleDetail: string }> = {};
  const blockCounts: Record<string, number> = {
    SPACE: 0,
    DIRECTION: 0,
    STRENGTH: 0,
    RISK: 0,
    CONTEXT: 0,
  };
  const sessions: Record<string, { total: number; approved: number; rejected: number; reasons: Record<string, number> }> = {
    LONDRES: { total: 0, approved: 0, rejected: 0, reasons: {} },
    OVERLAP_NY_LDN: { total: 0, approved: 0, rejected: 0, reasons: {} },
    NUEVA_YORK: { total: 0, approved: 0, rejected: 0, reasons: {} },
    ASIA_OTRO: { total: 0, approved: 0, rejected: 0, reasons: {} },
  };

  for (const ev of records) {
    const sName = ev.session || 'ASIA_OTRO';
    if (!sessions[sName]) {
      sessions[sName] = { total: 0, approved: 0, rejected: 0, reasons: {} };
    }
    sessions[sName].total++;

    if (ev.status === 'APROBADA') {
      sessions[sName].approved++;
    } else if (ev.status === 'RECHAZADA') {
      sessions[sName].rejected++;
      const code = ev.rejectCode || 'DESCONOCIDO';
      if (!codeCounts[code]) {
        codeCounts[code] = { count: 0, sampleDetail: ev.rejectDetail || '' };
      }
      codeCounts[code].count++;
      sessions[sName].reasons[code] = (sessions[sName].reasons[code] || 0) + 1;
      if (ev.blockingBlock && blockCounts[ev.blockingBlock] !== undefined) {
        blockCounts[ev.blockingBlock]++;
      }
    }
  }

  const rejectionRanking = Object.entries(codeCounts)
    .map(([code, item]) => ({
      code,
      label: humanizeReject(code),
      count: item.count,
      percentage: rejected > 0 ? Math.round((item.count / rejected) * 100) : 0,
      sampleDetail: item.sampleDetail,
    }))
    .sort((a, b) => b.count - a.count);

  const sessionBreakdown: Record<string, { total: number; approved: number; rejected: number; topRejectReason: string }> = {};
  for (const [sName, sData] of Object.entries(sessions)) {
    let topReason = 'N/A';
    let maxCount = 0;
    for (const [rCode, rCount] of Object.entries(sData.reasons)) {
      if (rCount > maxCount) {
        maxCount = rCount;
        topReason = humanizeReject(rCode);
      }
    }
    sessionBreakdown[sName] = {
      total: sData.total,
      approved: sData.approved,
      rejected: sData.rejected,
      topRejectReason: topReason,
    };
  }

  return {
    totalEvaluated: total,
    totalApproved: approved,
    totalRejected: rejected,
    approvalRate: total > 0 ? round1((approved / total) * 100) : 0,
    rejectionRate: total > 0 ? round1((rejected / total) * 100) : 0,
    k1RejectionsCount,
    k2RejectionsCount,
    c7RejectionsCount,
    rejectionRanking,
    sessionBreakdown,
    blockingBlocksRanking: blockCounts,
    lastUpdated: Date.now(),
  };
}

function computeK1PeriodSummary(k1Events: K1EvaluatedEvent[]): PeriodK1Summary {
  const sorted = [...k1Events].sort((a, b) => b.timestamp - a.timestamp);
  const global = buildNeuronSummary('GLOBAL_K1', 'Todas las Aprobaciones K1', sorted);
  const byNeuron = {} as Record<K1NeuronCode, K1NeuronSummary>;
  for (const cfg of NEURON_META) {
    const sub = sorted.filter(e => e.neurons.includes(cfg.code));
    byNeuron[cfg.code] = buildNeuronSummary(cfg.code, cfg.label, sub);
  }
  const { winners, losers } = buildComboRankings(sorted);
  return {
    totalK1Events: sorted.length,
    evaluatedEventsCount: sorted.filter(e => e.mfePips != null && e.barsTracked > 0).length,
    global,
    byNeuron,
    topWinningCombos: winners,
    topLosingCombos: losers,
  };
}

function computeAlignmentSummary(records: DailyCompactAlignment[]): PeriodAlignmentSummary {
  const evalPair = (
    label: string,
    getPair: (r: DailyCompactAlignment) => { a: CanonicalDir; b: CanonicalDir; confirmed?: boolean },
    trackConfirmed = false,
  ): PeriodPairAlignmentStat => {
    let totalComparable = 0;
    let alignedDirectional = 0;
    let bothNeutral = 0;
    let conflicts = 0;
    let confirmedAligned = 0;

    for (const r of records) {
      const { a, b, confirmed } = getPair(r);
      if (a === 'NONE' || b === 'NONE') continue;
      totalComparable++;
      if ((a === 'BULL' && b === 'BULL') || (a === 'BEAR' && b === 'BEAR')) {
        alignedDirectional++;
        if (trackConfirmed && confirmed) confirmedAligned++;
      } else if (a === 'NEUTRAL' && b === 'NEUTRAL') {
        bothNeutral++;
      } else if ((a === 'BULL' && b === 'BEAR') || (a === 'BEAR' && b === 'BULL')) {
        conflicts++;
      }
    }

    return {
      label,
      totalComparable,
      alignedDirectional,
      alignedPct: totalComparable > 0 ? Math.round((alignedDirectional / totalComparable) * 100) : 0,
      bothNeutral,
      conflicts,
      ...(trackConfirmed ? { confirmedAligned } : {}),
    };
  };

  return {
    totalCycles: records.length,
    triggerVsMicro: evalPair(
      'Trigger vs MicroDirección',
      r => ({ a: r.triggerDir, b: r.microDir, confirmed: r.triggerConfirmed }),
      true,
    ),
    h1TrendVsDir: evalPair('Trend 1H vs Dirección 1H', r => ({ a: r.h1Trend ?? 'NONE', b: r.h1Dir ?? 'NONE' })),
    m15TrendVsDir: evalPair('Trend 15M vs Dirección 15M', r => ({ a: r.m15Trend, b: r.m15Dir })),
    m5TrendVsDir: evalPair('Trend 5M vs Dirección 5M', r => ({ a: r.m5Trend, b: r.m5Dir })),
  };
}

function computeNGeo05Summary(records: DailyCompactNGeo05[]): PeriodNGeo05Summary {
  const byWallTimeframe = { H1: 0, M15: 0, M5: 0, NONE: 0 };
  const exPost = {
    pending: 0,
    rompeConfirmada: 0,
    falsaRuptura: 0,
    noRompeAcertado: 0,
    frenoFalso: 0,
    sinLlegada: 0,
  };
  const microNotes = {
    conjuntoAFavor: 0,
    avisoFrenoContraMuro: 0,
    microListaTriggerDebil: 0,
  };

  let rompeCount = 0;
  let noRompeCount = 0;
  let notAvailableCount = 0;

  for (const r of records) {
    if (r.verdict === 'ROMPE') rompeCount++;
    else if (r.verdict === 'NO_ROMPE') noRompeCount++;
    else notAvailableCount++;

    if (r.wallTimeframe === 'H1') byWallTimeframe.H1++;
    else if (r.wallTimeframe === 'M15') byWallTimeframe.M15++;
    else if (r.wallTimeframe === 'M5') byWallTimeframe.M5++;
    else byWallTimeframe.NONE++;

    switch (r.exPostOutcome) {
      case 'ROMPE_CONFIRMADA': exPost.rompeConfirmada++; break;
      case 'FALSA_RUPTURA': exPost.falsaRuptura++; break;
      case 'NO_ROMPE_ACERTADO': exPost.noRompeAcertado++; break;
      case 'FRENO_FALSO_ATRAVESO': exPost.frenoFalso++; break;
      case 'SIN_LLEGADA': exPost.sinLlegada++; break;
      case 'PENDIENTE': exPost.pending++; break;
    }

    if (r.microCategory === 'CONJUNTO_A_FAVOR') microNotes.conjuntoAFavor++;
    else if (r.microCategory === 'AVISO_FRENO_CONTRA_MURO') microNotes.avisoFrenoContraMuro++;
    else if (r.microCategory === 'MICRO_LISTA_TRIGGER_DEBIL') microNotes.microListaTriggerDebil++;
  }

  return {
    totalEvaluated: records.length,
    rompeCount,
    noRompeCount,
    notAvailableCount,
    byWallTimeframe,
    exPost,
    microNotes,
  };
}

function buildSnapshotFromCompactRecords(params: {
  periodType: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  periodKey: string;
  label: string;
  startDate: string;
  endDate: string;
  daysIncluded: string[];
  decisions: DailyCompactDecision[];
  k1: K1EvaluatedEvent[];
  alignment: DailyCompactAlignment[];
  ngeo05: DailyCompactNGeo05[];
}): PeriodoStatsSnapshot {
  return {
    periodType: params.periodType,
    periodKey: params.periodKey,
    label: params.label,
    startDate: params.startDate,
    endDate: params.endDate,
    daysIncluded: [...params.daysIncluded].sort(),
    updatedAt: Date.now(),
    decisions: computeBlackboxStatsFromCompact(params.decisions),
    k1: computeK1PeriodSummary(params.k1),
    alignment: computeAlignmentSummary(params.alignment),
    ngeo05: computeNGeo05Summary(params.ngeo05),
    deltaVsPrevious: null,
  };
}

export function computeDeltaComparison(
  current: PeriodoStatsSnapshot,
  previous: PeriodoStatsSnapshot | null,
): PeriodDeltaComparison | null {
  if (!previous) return null;

  const approvalRateDelta = round1(current.decisions.approvalRate - previous.decisions.approvalRate);
  const k1ProductivePctDelta = current.k1.global.productivePct - previous.k1.global.productivePct;
  const k1AvgMfeDelta =
    current.k1.global.avgMfePips != null && previous.k1.global.avgMfePips != null
      ? round2(current.k1.global.avgMfePips - previous.k1.global.avgMfePips)
      : null;
  const k1AvgMaeDelta =
    current.k1.global.avgMaePips != null && previous.k1.global.avgMaePips != null
      ? round2(current.k1.global.avgMaePips - previous.k1.global.avgMaePips)
      : null;

  // Buscar el código de rechazo con mayor variación absoluta en %
  const prevPctMap = new Map<string, number>();
  for (const r of previous.decisions.rejectionRanking) prevPctMap.set(r.code, r.percentage);
  const currPctMap = new Map<string, number>();
  for (const r of current.decisions.rejectionRanking) currPctMap.set(r.code, r.percentage);
  const allCodes = new Set([...prevPctMap.keys(), ...currPctMap.keys()]);

  let topShiftCode: string | null = null;
  let topShiftDelta = 0;
  for (const code of allCodes) {
    const diff = (currPctMap.get(code) ?? 0) - (prevPctMap.get(code) ?? 0);
    if (Math.abs(diff) > Math.abs(topShiftDelta)) {
      topShiftDelta = diff;
      topShiftCode = code;
    }
  }
  const topRejectShift =
    topShiftCode && Math.abs(topShiftDelta) >= 2
      ? `${topShiftCode} (${topShiftDelta > 0 ? '+' : ''}${topShiftDelta}%)`
      : null;

  let trendVerdict: PeriodDeltaComparison['trendVerdict'] = 'ESTABLE';
  if (current.k1.evaluatedEventsCount === 0 && previous.k1.evaluatedEventsCount === 0) {
    trendVerdict = 'SIN_BASE';
  } else {
    const score =
      (k1ProductivePctDelta >= 3 ? 1 : k1ProductivePctDelta <= -3 ? -1 : 0) +
      ((k1AvgMfeDelta ?? 0) >= 0.5 ? 1 : (k1AvgMfeDelta ?? 0) <= -0.5 ? -1 : 0) +
      ((k1AvgMaeDelta ?? 0) <= -0.5 ? 1 : (k1AvgMaeDelta ?? 0) >= 0.5 ? -1 : 0);
    if (score >= 1) trendVerdict = 'MEJORA';
    else if (score <= -1) trendVerdict = 'DESMEJORA';
  }

  const parts = [
    `vs ${previous.periodKey}:`,
    `Prod K1 ${k1ProductivePctDelta >= 0 ? '+' : ''}${k1ProductivePctDelta}%`,
    k1AvgMfeDelta != null ? `MFE ${k1AvgMfeDelta >= 0 ? '+' : ''}${k1AvgMfeDelta}p` : null,
    k1AvgMaeDelta != null ? `MAE ${k1AvgMaeDelta >= 0 ? '+' : ''}${k1AvgMaeDelta}p` : null,
    `Aprob ${approvalRateDelta >= 0 ? '+' : ''}${approvalRateDelta}%`,
  ].filter(Boolean);

  return {
    previousPeriodKey: previous.periodKey,
    previousLabel: previous.label,
    decisionsDelta: current.decisions.totalEvaluated - previous.decisions.totalEvaluated,
    approvalRateDelta,
    k1EventsDelta: current.k1.totalK1Events - previous.k1.totalK1Events,
    k1ProductivePctDelta,
    k1AvgMfeDelta,
    k1AvgMaeDelta,
    ngeo05RompeDelta: current.ngeo05.rompeCount - previous.ngeo05.rompeCount,
    topRejectShift,
    trendVerdict,
    summaryText: parts.join(' · '),
  };
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function toIndexItem(snap: PeriodoStatsSnapshot): PeriodIndexItem {
  return {
    periodKey: snap.periodKey,
    label: snap.label,
    startDate: snap.startDate,
    endDate: snap.endDate,
    daysCount: snap.daysIncluded.length,
    totalEvaluated: snap.decisions.totalEvaluated,
    totalApproved: snap.decisions.totalApproved,
    approvalRate: snap.decisions.approvalRate,
    totalK1Events: snap.k1.totalK1Events,
    k1ProductivePct: snap.k1.global.productivePct,
    k1AvgMfePips: snap.k1.global.avgMfePips,
    trendVerdict: snap.deltaVsPrevious?.trendVerdict ?? 'SIN_BASE',
    updatedAt: snap.updatedAt,
  };
}

const DECISION_LAYER_RANK: Record<string, number> = { TOTAL: 4, C7: 3, K2: 2, K1: 1 };

export async function processPeriodStatistics(params: {
  panelStorageDir: string;
  allEvents: ParsedBlackboxEvent[];
  k1Events: K1EvaluatedEvent[];
  narratorInputs: Array<{ tickKey: string; timestamp: number; forensic: any }>;
  ngeo05Entries: NGeo05NarratorEntry[];
  requestedScale?: PeriodScale | null;
  requestedKey?: string | null;
  nowMs?: number;
}): Promise<PeriodStatisticsPayload> {
  const statsBaseDir = path.join(params.panelStorageDir, 'estadisticas');
  const dailyDir = path.join(statsBaseDir, 'diario');
  const weeklyDir = path.join(statsBaseDir, 'semanal');
  const monthlyDir = path.join(statsBaseDir, 'mensual');
  const indexPath = path.join(statsBaseDir, 'indice_periodos.json');

  for (const dir of [statsBaseDir, dailyDir, weeklyDir, monthlyDir]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  const nowMs = params.nowMs ?? Date.now();
  const currentDailyKey = getDayKeyUtc(nowMs);
  const currentWeekKey = getIsoWeekInfoUtc(nowMs).weekKey;
  const currentMonthKey = getMonthInfoUtc(nowMs).monthKey;

  // 1) Agrupar en memoria los registros actuales por dayKey (en UTC)
  const incomingByDay = new Map<
    string,
    {
      decisions: Map<string, DailyCompactDecision>;
      k1: Map<string, K1EvaluatedEvent>;
      alignment: Map<string, DailyCompactAlignment>;
      ngeo05: Map<string, DailyCompactNGeo05>;
    }
  >();

  const ensureDayBucket = (dayKey: string) => {
    let b = incomingByDay.get(dayKey);
    if (!b) {
      b = {
        decisions: new Map(),
        k1: new Map(),
        alignment: new Map(),
        ngeo05: new Map(),
      };
      incomingByDay.set(dayKey, b);
    }
    return b;
  };

  for (const ev of params.allEvents) {
    if (!ev.timestamp || !Number.isFinite(ev.timestamp)) continue;
    const dk = getDayKeyUtc(ev.timestamp);
    const tk = extractTickKeyFromId(ev.id);
    const bucket = ensureDayBucket(dk);
    const prev = bucket.decisions.get(tk);
    if (!prev || (DECISION_LAYER_RANK[ev.decisionLayer] || 0) >= (DECISION_LAYER_RANK[prev.decisionLayer] || 0)) {
      bucket.decisions.set(tk, {
        tickKey: tk,
        timestamp: ev.timestamp,
        status: ev.status,
        decisionLayer: ev.decisionLayer,
        session: ev.session,
        rejectCode: ev.rejectCode,
        rejectDetail: ev.rejectDetail,
        blockingBlock: ev.blockingBlock,
      });
    }
  }

  for (const k1Ev of params.k1Events) {
    if (!k1Ev.timestamp || !Number.isFinite(k1Ev.timestamp)) continue;
    const dk = getDayKeyUtc(k1Ev.timestamp);
    const bucket = ensureDayBucket(dk);
    bucket.k1.set(k1Ev.tickKey, k1Ev);
  }

  for (const nIn of params.narratorInputs) {
    if (!nIn.timestamp || !Number.isFinite(nIn.timestamp) || !nIn.forensic) continue;
    const dk = getDayKeyUtc(nIn.timestamp);
    const bucket = ensureDayBucket(dk);
    const f = nIn.forensic;
    bucket.alignment.set(nIn.tickKey, {
      tickKey: nIn.tickKey,
      timestamp: nIn.timestamp,
      triggerDir: normalizeCanonicalDir(f.trigger?.microDirection || f.trigger?.impulseSide),
      triggerConfirmed: Boolean(f.trigger?.isTriggerConfirmed || f.trigger?.isImpulseReady),
      microDir: normalizeCanonicalDir(f.directions?.micro?.direction),
      h1Trend: normalizeCanonicalDir(f.trends?.h1?.direction),
      h1Dir: normalizeCanonicalDir(f.directions?.h1?.direction),
      m15Trend: normalizeCanonicalDir(f.trends?.m15?.direction),
      m15Dir: normalizeCanonicalDir(f.directions?.m15?.direction),
      m5Trend: normalizeCanonicalDir(f.trends?.m5?.direction),
      m5Dir: normalizeCanonicalDir(f.directions?.m5?.direction),
    });
  }

  for (const g5 of params.ngeo05Entries) {
    if (!g5.timestamp || !Number.isFinite(g5.timestamp)) continue;
    const dk = g5.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(g5.dateKey) ? g5.dateKey : getDayKeyUtc(g5.timestamp);
    const bucket = ensureDayBucket(dk);
    bucket.ngeo05.set(g5.tickKey, {
      tickKey: g5.tickKey,
      timestamp: g5.timestamp,
      verdict: g5.verdict === 'ROMPE' ? 'ROMPE' : g5.verdict === 'NO_ROMPE' ? 'NO_ROMPE' : 'NO_DISPONIBLE',
      wallTimeframe: g5.firstWall?.timeframe === 'H1' || g5.firstWall?.timeframe === 'M15' || g5.firstWall?.timeframe === 'M5'
        ? g5.firstWall.timeframe
        : 'NONE',
      exPostOutcome: g5.exPost?.outcome || 'PENDIENTE',
      microCategory: g5.microSample?.category || 'SIN_DATO_MICRO',
    });
  }

  // 2) Cargar todos los buckets diarios ya persistidos en disco para conservar historial completo
  const dailyBuckets = new Map<string, StoredDailyBucket>();
  try {
    const existingDailyFiles = fs.readdirSync(dailyDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
    for (const file of existingDailyFiles) {
      const parsed = readJsonSafe<StoredDailyBucket>(path.join(dailyDir, file));
      if (parsed && parsed.periodKey && parsed._records) {
        dailyBuckets.set(parsed.periodKey, parsed);
      }
    }
  } catch {
    // directorio vacío
  }

  // 3) Fusionar datos entrantes en sus respectivos días sin duplicar ni borrar ticks previos
  const dirtyDays = new Set<string>();
  for (const [dayKey, inc] of incomingByDay.entries()) {
    const existing = dailyBuckets.get(dayKey);
    const mergedDecisions: Record<string, DailyCompactDecision> = { ...(existing?._records?.decisions || {}) };
    const mergedK1: Record<string, K1EvaluatedEvent> = { ...(existing?._records?.k1 || {}) };
    const mergedAlignment: Record<string, DailyCompactAlignment> = { ...(existing?._records?.alignment || {}) };
    const mergedNGeo05: Record<string, DailyCompactNGeo05> = { ...(existing?._records?.ngeo05 || {}) };

    let changed = !existing;

    for (const [tk, dec] of inc.decisions.entries()) {
      const prev = mergedDecisions[tk];
      const rankNew = DECISION_LAYER_RANK[dec.decisionLayer] || 0;
      const rankPrev = prev ? DECISION_LAYER_RANK[prev.decisionLayer] || 0 : -1;
      if (!prev || rankNew > rankPrev || prev.status !== dec.status) {
        mergedDecisions[tk] = dec;
        changed = true;
      }
    }

    for (const [tk, k1Ev] of inc.k1.entries()) {
      const prev = mergedK1[tk];
      if (
        !prev ||
        prev.barsTracked !== k1Ev.barsTracked ||
        prev.mfePips !== k1Ev.mfePips ||
        prev.finalStatus !== k1Ev.finalStatus ||
        prev.decisionLayer !== k1Ev.decisionLayer
      ) {
        mergedK1[tk] = k1Ev;
        changed = true;
      }
    }

    for (const [tk, al] of inc.alignment.entries()) {
      const prev = mergedAlignment[tk];
      if (
        !prev ||
        prev.triggerDir !== al.triggerDir ||
        prev.triggerConfirmed !== al.triggerConfirmed ||
        prev.h1Trend !== al.h1Trend ||
        prev.h1Dir !== al.h1Dir
      ) {
        mergedAlignment[tk] = al;
        changed = true;
      }
    }

    if (existing && (!existing.alignment?.h1TrendVsDir || Object.values(mergedK1).some(k => !k.pillars?.dirH1))) {
      changed = true;
    }

    for (const [tk, g5] of inc.ngeo05.entries()) {
      const prev = mergedNGeo05[tk];
      if (!prev || prev.exPostOutcome !== g5.exPostOutcome || prev.verdict !== g5.verdict) {
        mergedNGeo05[tk] = g5;
        changed = true;
      }
    }

    if (changed) {
      const snap = buildSnapshotFromCompactRecords({
        periodType: 'DAILY',
        periodKey: dayKey,
        label: `Día ${dayKey}`,
        startDate: dayKey,
        endDate: dayKey,
        daysIncluded: [dayKey],
        decisions: Object.values(mergedDecisions),
        k1: Object.values(mergedK1),
        alignment: Object.values(mergedAlignment),
        ngeo05: Object.values(mergedNGeo05),
      });
      const stored: StoredDailyBucket = {
        ...snap,
        _records: {
          decisions: mergedDecisions,
          k1: mergedK1,
          alignment: mergedAlignment,
          ngeo05: mergedNGeo05,
        },
      };
      dailyBuckets.set(dayKey, stored);
      dirtyDays.add(dayKey);
    }
  }

  // Ordenar días cronológicamente para calcular deltas diarios
  const sortedDayKeys = Array.from(dailyBuckets.keys()).sort();
  for (let i = 0; i < sortedDayKeys.length; i++) {
    const dk = sortedDayKeys[i];
    const curr = dailyBuckets.get(dk)!;
    const prev = i > 0 ? dailyBuckets.get(sortedDayKeys[i - 1])! : null;
    const nextDelta = computeDeltaComparison(curr, prev);
    if (dirtyDays.has(dk) || JSON.stringify(curr.deltaVsPrevious) !== JSON.stringify(nextDelta)) {
      curr.deltaVsPrevious = nextDelta;
      dirtyDays.add(dk);
    }
  }

  for (const dk of dirtyDays) {
    const bucket = dailyBuckets.get(dk);
    if (!bucket) continue;
    try {
      await fs.promises.writeFile(path.join(dailyDir, `${dk}.json`), JSON.stringify(bucket, null, 2), 'utf8');
    } catch {
      // fail-silent
    }
  }

  // 4) Construir Semanales (Lunes–Domingo; cada lunes empieza desde 0 en archivo nuevo)
  const daysByWeek = new Map<string, { meta: ReturnType<typeof getIsoWeekInfoUtc>; dayKeys: string[] }>();
  for (const dk of sortedDayKeys) {
    const info = getIsoWeekInfoUtc(dayKeyToTimestamp(dk));
    const entry = daysByWeek.get(info.weekKey) || { meta: info, dayKeys: [] };
    entry.dayKeys.push(dk);
    daysByWeek.set(info.weekKey, entry);
  }

  const dirtyWeeks = new Set<string>();
  for (const dk of dirtyDays) {
    dirtyWeeks.add(getIsoWeekInfoUtc(dayKeyToTimestamp(dk)).weekKey);
  }

  const weeklySnapshots = new Map<string, PeriodoStatsSnapshot>();
  const sortedWeekKeys = Array.from(daysByWeek.keys()).sort();

  for (const wk of sortedWeekKeys) {
    const weekFile = path.join(weeklyDir, `${wk}.json`);
    const existingWeek = readJsonSafe<PeriodoStatsSnapshot>(weekFile);
    const { meta, dayKeys } = daysByWeek.get(wk)!;

    if (!existingWeek || dirtyWeeks.has(wk) || existingWeek.daysIncluded.length !== dayKeys.length || !existingWeek.alignment?.h1TrendVsDir) {
      const decs: DailyCompactDecision[] = [];
      const k1s: K1EvaluatedEvent[] = [];
      const als: DailyCompactAlignment[] = [];
      const g5s: DailyCompactNGeo05[] = [];

      for (const dk of dayKeys) {
        const db = dailyBuckets.get(dk);
        if (!db) continue;
        decs.push(...Object.values(db._records.decisions));
        k1s.push(...Object.values(db._records.k1));
        als.push(...Object.values(db._records.alignment));
        g5s.push(...Object.values(db._records.ngeo05));
      }

      const snap = buildSnapshotFromCompactRecords({
        periodType: 'WEEKLY',
        periodKey: wk,
        label: meta.label,
        startDate: meta.startDate,
        endDate: meta.endDate,
        daysIncluded: dayKeys,
        decisions: decs,
        k1: k1s,
        alignment: als,
        ngeo05: g5s,
      });
      weeklySnapshots.set(wk, snap);
      dirtyWeeks.add(wk);
    } else {
      weeklySnapshots.set(wk, existingWeek);
    }
  }

  for (let i = 0; i < sortedWeekKeys.length; i++) {
    const wk = sortedWeekKeys[i];
    const curr = weeklySnapshots.get(wk)!;
    const prev = i > 0 ? weeklySnapshots.get(sortedWeekKeys[i - 1])! : null;
    const nextDelta = computeDeltaComparison(curr, prev);
    if (dirtyWeeks.has(wk) || JSON.stringify(curr.deltaVsPrevious) !== JSON.stringify(nextDelta)) {
      curr.deltaVsPrevious = nextDelta;
      dirtyWeeks.add(wk);
    }
  }

  for (const wk of dirtyWeeks) {
    const snap = weeklySnapshots.get(wk);
    if (!snap) continue;
    try {
      await fs.promises.writeFile(path.join(weeklyDir, `${wk}.json`), JSON.stringify(snap, null, 2), 'utf8');
    } catch {
      // fail-silent
    }
  }

  // 5) Construir Mensuales (Acumulado continuo de todo el mes — no se reinicia los lunes)
  const daysByMonth = new Map<string, { meta: ReturnType<typeof getMonthInfoUtc>; dayKeys: string[] }>();
  for (const dk of sortedDayKeys) {
    const info = getMonthInfoUtc(dayKeyToTimestamp(dk));
    const entry = daysByMonth.get(info.monthKey) || { meta: info, dayKeys: [] };
    entry.dayKeys.push(dk);
    daysByMonth.set(info.monthKey, entry);
  }

  const dirtyMonths = new Set<string>();
  for (const dk of dirtyDays) {
    dirtyMonths.add(getMonthInfoUtc(dayKeyToTimestamp(dk)).monthKey);
  }

  const monthlySnapshots = new Map<string, PeriodoStatsSnapshot>();
  const sortedMonthKeys = Array.from(daysByMonth.keys()).sort();

  for (const mk of sortedMonthKeys) {
    const monthFile = path.join(monthlyDir, `${mk}.json`);
    const existingMonth = readJsonSafe<PeriodoStatsSnapshot>(monthFile);
    const { meta, dayKeys } = daysByMonth.get(mk)!;

    if (!existingMonth || dirtyMonths.has(mk) || existingMonth.daysIncluded.length !== dayKeys.length || !existingMonth.alignment?.h1TrendVsDir) {
      const decs: DailyCompactDecision[] = [];
      const k1s: K1EvaluatedEvent[] = [];
      const als: DailyCompactAlignment[] = [];
      const g5s: DailyCompactNGeo05[] = [];

      for (const dk of dayKeys) {
        const db = dailyBuckets.get(dk);
        if (!db) continue;
        decs.push(...Object.values(db._records.decisions));
        k1s.push(...Object.values(db._records.k1));
        als.push(...Object.values(db._records.alignment));
        g5s.push(...Object.values(db._records.ngeo05));
      }

      const snap = buildSnapshotFromCompactRecords({
        periodType: 'MONTHLY',
        periodKey: mk,
        label: meta.label,
        startDate: meta.startDate,
        endDate: meta.endDate,
        daysIncluded: dayKeys,
        decisions: decs,
        k1: k1s,
        alignment: als,
        ngeo05: g5s,
      });
      monthlySnapshots.set(mk, snap);
      dirtyMonths.add(mk);
    } else {
      monthlySnapshots.set(mk, existingMonth);
    }
  }

  for (let i = 0; i < sortedMonthKeys.length; i++) {
    const mk = sortedMonthKeys[i];
    const curr = monthlySnapshots.get(mk)!;
    const prev = i > 0 ? monthlySnapshots.get(sortedMonthKeys[i - 1])! : null;
    const nextDelta = computeDeltaComparison(curr, prev);
    if (dirtyMonths.has(mk) || JSON.stringify(curr.deltaVsPrevious) !== JSON.stringify(nextDelta)) {
      curr.deltaVsPrevious = nextDelta;
      dirtyMonths.add(mk);
    }
  }

  for (const mk of dirtyMonths) {
    const snap = monthlySnapshots.get(mk);
    if (!snap) continue;
    try {
      await fs.promises.writeFile(path.join(monthlyDir, `${mk}.json`), JSON.stringify(snap, null, 2), 'utf8');
    } catch {
      // fail-silent
    }
  }

  // 6) Limpiar _records antes de exponer snapshots hacia la UI
  const stripDailyRecords = (bucket: StoredDailyBucket | undefined | null): PeriodoStatsSnapshot | null => {
    if (!bucket) return null;
    const { _records: _, ...clean } = bucket;
    return clean;
  };

  const dailyList = [...sortedDayKeys]
    .reverse()
    .map(k => toIndexItem(dailyBuckets.get(k)!));
  const weeklyList = [...sortedWeekKeys]
    .reverse()
    .map(k => toIndexItem(weeklySnapshots.get(k)!));
  const monthlyList = [...sortedMonthKeys]
    .reverse()
    .map(k => toIndexItem(monthlySnapshots.get(k)!));

  // Guardar índice de periodos en disco
  if (dirtyDays.size > 0 || dirtyWeeks.size > 0 || dirtyMonths.size > 0 || !fs.existsSync(indexPath)) {
    try {
      await fs.promises.writeFile(
        indexPath,
        JSON.stringify(
          {
            updatedAt: Date.now(),
            currentKeys: { daily: currentDailyKey, weekly: currentWeekKey, monthly: currentMonthKey },
            available: { daily: dailyList, weekly: weeklyList, monthly: monthlyList },
          },
          null,
          2,
        ),
        'utf8',
      );
    } catch {
      // fail-silent
    }
  }

  // Resolver snapshots activos (si hoy aún no tiene ticks, usar snapshot vacío en 0 para hoy/esta semana/este mes o fallback limpio)
  const emptySnapshot = (
    periodType: 'DAILY' | 'WEEKLY' | 'MONTHLY',
    periodKey: string,
    label: string,
    startDate: string,
    endDate: string,
  ): PeriodoStatsSnapshot =>
    buildSnapshotFromCompactRecords({
      periodType,
      periodKey,
      label,
      startDate,
      endDate,
      daysIncluded: [],
      decisions: [],
      k1: [],
      alignment: [],
      ngeo05: [],
    });

  const todaySnap =
    stripDailyRecords(dailyBuckets.get(currentDailyKey)) ??
    emptySnapshot('DAILY', currentDailyKey, `Día ${currentDailyKey}`, currentDailyKey, currentDailyKey);

  const curWeekInfo = getIsoWeekInfoUtc(nowMs);
  const thisWeekSnap =
    weeklySnapshots.get(currentWeekKey) ??
    emptySnapshot('WEEKLY', currentWeekKey, curWeekInfo.label, curWeekInfo.startDate, curWeekInfo.endDate);

  const curMonthInfo = getMonthInfoUtc(nowMs);
  const thisMonthSnap =
    monthlySnapshots.get(currentMonthKey) ??
    emptySnapshot('MONTHLY', currentMonthKey, curMonthInfo.label, curMonthInfo.startDate, curMonthInfo.endDate);

  // Resolver periodo solicitado explícitamente desde UI
  let selected: PeriodoStatsSnapshot | null = null;
  if (params.requestedScale === 'daily') {
    const key = params.requestedKey || currentDailyKey;
    selected = stripDailyRecords(dailyBuckets.get(key)) ?? (key === currentDailyKey ? todaySnap : null);
  } else if (params.requestedScale === 'weekly') {
    const key = params.requestedKey || currentWeekKey;
    selected = weeklySnapshots.get(key) ?? (key === currentWeekKey ? thisWeekSnap : null);
  } else if (params.requestedScale === 'monthly') {
    const key = params.requestedKey || currentMonthKey;
    selected = monthlySnapshots.get(key) ?? (key === currentMonthKey ? thisMonthSnap : null);
  }

  return {
    updatedAt: Date.now(),
    baseDir: statsBaseDir,
    currentKeys: {
      daily: currentDailyKey,
      weekly: currentWeekKey,
      monthly: currentMonthKey,
    },
    today: todaySnap,
    thisWeek: thisWeekSnap,
    thisMonth: thisMonthSnap,
    selected,
    available: {
      daily: dailyList,
      weekly: weeklyList,
      monthly: monthlyList,
    },
  };
}
