import fs from 'fs';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';
import { TrendGeometryEngineV1 } from '@/app/services/trading/library/models/basic/TrendGeometryEngineV1';
import { DirectionalMovementEngineV1 } from '@/app/services/trading/library/models/basic/DirectionalMovementEngineV1';
import { MicroCandleDirectionEngine } from '@/app/services/trading/library/models/basic/MicroCandleDirectionEngine';
import { SupportResistanceEngineV2, type SupportResistanceLevel } from '@/app/services/trading/library/models/basic/SupportResistanceEngineV2';
import { calculateMacroTrendCluster } from '@/app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_MAYOR/MacroTrendCluster';
import { calculateMacroDirectionCluster } from '@/app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_MAYOR/MacroDirectionCluster';
import { calculateTacticalTrendCluster } from '@/app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_MENOR/TacticalTrendCluster';
import {
  createOperationalTrendMemory,
  evaluateOperationalTrendCluster,
  type OperationalTrendMemory,
} from '@/app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalTrendCluster';
import { calculateDirectionalCluster } from '@/app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_OPERACION/DirectionalCluster';
import { normalizeCanonicalDir, type CanonicalDir } from './ForensicNarrator';

export type TDTimeframe = 'H1' | 'M15' | 'M5';

export interface TDSRLevelSnapshot {
  ref: string;
  timeframe: TDTimeframe;
  side: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  status: string;
  touches: number | null;
  rejections: number | null;
}

export interface TDSRReaction {
  levelRef: string;
  timeframe: TDTimeframe;
  side: 'SUPPORT' | 'RESISTANCE';
  reactionType: 'WALL_REJECTION' | 'WALL_TOUCH' | 'WALL_BREAK';
  levelPrice: number;
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  text: string;
}

export type TDEventNeuronCode = 'N-01' | 'N-02' | 'N-03' | 'N-04' | 'N-05';
export type TDEventLifecycleState = 'START' | 'PENDING' | 'APPROVED' | 'OFF';
export type TDEventDirection = 'BUY' | 'SELL' | 'NEUTRAL';

export interface TDTickNeuronRawState {
  neuron: TDEventNeuronCode;
  active: boolean;
  approved: boolean;
  direction: TDEventDirection;
  clusterPhase: string | null;
  waitReason: string | null;
  sourceLabel: string;
}

export interface TDTickStrategyInput {
  tickKey: string;
  barTimeM5: number;
  verdictSummary: string | null;
  items: TDTickNeuronRawState[];
}

export interface TDCandleStrategyEvent {
  neuron: TDEventNeuronCode;
  state: TDEventLifecycleState;
  direction: TDEventDirection;
  clusterPhase: string | null;
  pendingBars: number;
  waitReason: string | null;
  verdictSummary: string | null;
  detail: string;
}

export interface TDCandleTrendDirPoint {
  time: number; // epoch seconds
  timeIso: string;
  dateKey: string;
  timeframe: TDTimeframe;
  source: 'C5_LIVE' | 'MOTOR_REPLAY';
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trend: {
    direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' | 'N/A';
    canonical: CanonicalDir;
    phase: string | null;
    forceClass: string | null;
    forceScore: number | null;
    ageCandles: number | null;
    exhausted: boolean | null;
    exhaustionLevel: string | null;
  };
  direction: {
    bias: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
    canonical: CanonicalDir;
    score: number | null;
    clear: boolean | null;
    strengthClass: string | null;
    adx: number | null;
    er: number | null;
    persistenceClass: string | null;
    exhaustion: string | null;
    isDiagnosticOnly: boolean;
  };
  micro: {
    bias: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
    canonical: CanonicalDir;
    state: string | null;
    score: number | null;
    strengthClass: string | null;
    run: number | null;
  } | null;
  relation: 'ALINEADOS' | 'CONFLICTO' | 'DESFASADO_SOLO_TREND' | 'DESFASADO_SOLO_DIR' | 'AMBOS_NEUTRAL';
  srOwnLevels?: TDSRLevelSnapshot[];
  srReactions?: TDSRReaction[];
  strategyEvents?: TDCandleStrategyEvent[];
}

export interface TDGapInfo {
  timeframe: TDTimeframe;
  fromTime: number;
  toTime: number;
  fromIso: string;
  toIso: string;
  missingMinutes: number;
  missingBarsApprox: number;
  text: string;
}

export type TDNarratorEventType =
  | 'TREND_START'
  | 'TREND_CHANGE'
  | 'TREND_END'
  | 'DIR_CHANGE'
  | 'MICRO_CHANGE'
  | 'ALIGN_CONVERGENCE'
  | 'SR_TOUCH_REACTION'
  | 'SR_BREAK'
  | 'EVENT_START'
  | 'EVENT_APPROVED'
  | 'EVENT_OFF'
  | 'LAG_NOTE'
  | 'GAP_RESUME'
  | 'CONTINUATION';

export interface TDNarratorEvent {
  id: string;
  timeframe: TDTimeframe;
  time: number;
  timeIso: string;
  dateKey: string;
  price: number;
  type: TDNarratorEventType;
  headline: string;
  detail: string;
  lagCandles: number | null;
  trendLabel: string;
  dirLabel: string;
  microLabel: string | null;
}

export interface TDTfSummary {
  timeframe: TDTimeframe;
  candlesCount: number;
  fromIso: string | null;
  toIso: string | null;
  trendCounts: { ALCISTA: number; BAJISTA: number; LATERAL: number };
  dirCounts: { BULL: number; BEAR: number; NEUTRAL: number };
  alignedCount: number;
  conflictCount: number;
  desfasadoSoloTrendCount: number;
  desfasadoSoloDirCount: number;
  bothNeutralCount: number;
  alignmentPct: number;
  avgLagCandles: number | null;
  gapsCount: number;
  srReactionCount?: number;
  srBreakCount?: number;
  eventStartCount?: number;
  eventApprovedCount?: number;
  eventOffCount?: number;
}

export interface TDDaySectionSummary {
  dateKey: string;
  fromIso: string | null;
  toIso: string | null;
  totalCandles: number;
  byTf: Record<TDTimeframe, TDTfSummary>;
  gaps: TDGapInfo[];
  eventsCount: number;
  jsonPath: string;
  mdPath: string;
}

export interface TrendDirectionPayload {
  updatedAt: number;
  archiveDir: string;
  availableDates: string[];
  selectedDate: string; // 'RECENT' o 'YYYY-MM-DD'
  candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>;
  narratorEvents: TDNarratorEvent[];
  dailySummaries: TDDaySectionSummary[];
  currentSection: TDDaySectionSummary | null;
}

export interface LiveC5BarMapEntry {
  barTime: number;
  trend: TDCandleTrendDirPoint['trend'] | null;
  direction: TDCandleTrendDirPoint['direction'] | null;
  micro: TDCandleTrendDirPoint['micro'] | null;
  srLevels?: TDSRLevelSnapshot[] | null;
}

export interface LiveC5SnapshotsByTf {
  H1: Map<number, LiveC5BarMapEntry>;
  M15: Map<number, LiveC5BarMapEntry>;
  M5: Map<number, LiveC5BarMapEntry>;
}

interface RawCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PersistedTDDayFile {
  version: number;
  dateKey: string;
  summary: TDDaySectionSummary;
  candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>;
  narratorEvents: TDNarratorEvent[];
}

interface PersistedTDState {
  version: number;
  lastOhlcvMtimeMs: number;
  lastLiveC5Count: number;
  lastStratCount?: number;
  lastProcessedTimeByTf: Record<TDTimeframe, number>;
  candlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]>;
  narratorEvents: TDNarratorEvent[];
  dailySummaries: Record<string, TDDaySectionSummary>;
}

const MAX_STATE_BARS: Record<TDTimeframe, number> = {
  H1: 300,
  M15: 480,
  M5: 720,
};
const MAX_VISIBLE_CHART_BARS: Record<TDTimeframe, number> = {
  H1: 168,  // ~7 días
  M15: 288, // ~3 días
  M5: 432,  // ~1.5 días
};
const INITIAL_REPLAY_BARS: Record<TDTimeframe, number> = {
  H1: 192,  // ~8 días
  M15: 320, // ~3.3 días
  M5: 480,  // ~1.6 días
};
const TF_SECONDS: Record<TDTimeframe, number> = {
  H1: 3600,
  M15: 900,
  M5: 300,
};
const GEOM_WINDOW: Record<TDTimeframe, number> = {
  H1: 72,
  M15: 96,
  M5: 48,
};
const SR_WINDOW: Record<TDTimeframe, number> = {
  H1: 300,
  M15: 200,
  M5: 150,
};
const DIR_WINDOW = 40;
const MICRO_WINDOW = 4;
const CURRENT_STATE_VERSION = 4;

let cachedQuickKey = '';
let cachedPayload: TrendDirectionPayload | null = null;

function roundNum(v: unknown, decimals: number): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Number(v.toFixed(decimals));
}

function normalizeOhlcvArray(raw: unknown): RawCandle[] {
  if (!Array.isArray(raw)) return [];
  const byTime = new Map<number, RawCandle>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const tRaw = Number((item as any).time);
    const t = tRaw > 1e11 ? Math.floor(tRaw / 1000) : Math.floor(tRaw);
    const open = Number((item as any).open);
    const high = Number((item as any).high);
    const low = Number((item as any).low);
    const close = Number((item as any).close);
    const volume = Number((item as any).volume ?? (item as any).tick_volume ?? 0);
    if (
      !Number.isFinite(t) || t <= 0 ||
      !Number.isFinite(open) || open <= 0 ||
      !Number.isFinite(high) || high <= 0 ||
      !Number.isFinite(low) || low <= 0 ||
      !Number.isFinite(close) || close <= 0
    ) continue;
    byTime.set(t, {
      time: t,
      open,
      high: Math.max(high, open, close, low),
      low: Math.min(low, open, close, high),
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    });
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function computeWilderAtrSeries(candles: RawCandle[], period = 14): number[] {
  const atr: number[] = new Array(candles.length).fill(0.0001);
  if (candles.length === 0) return atr;
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      trs.push(Math.max(1e-5, c.high - c.low));
    } else {
      const prevClose = candles[i - 1].close;
      const tr = Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose),
      );
      trs.push(Math.max(1e-5, tr));
    }
  }

  let running = trs[0];
  for (let i = 0; i < candles.length; i++) {
    if (i < period) {
      let sum = 0;
      for (let j = 0; j <= i; j++) sum += trs[j];
      running = sum / (i + 1);
    } else {
      running = (running * (period - 1) + trs[i]) / period;
    }
    atr[i] = Math.max(1e-5, running);
  }
  return atr;
}

function computeRelation(trendCanon: CanonicalDir, dirCanon: CanonicalDir): TDCandleTrendDirPoint['relation'] {
  if ((trendCanon === 'BULL' || trendCanon === 'BEAR') && trendCanon === dirCanon) return 'ALINEADOS';
  if ((trendCanon === 'BULL' && dirCanon === 'BEAR') || (trendCanon === 'BEAR' && dirCanon === 'BULL')) return 'CONFLICTO';
  if (trendCanon === 'BULL' || trendCanon === 'BEAR') return 'DESFASADO_SOLO_TREND';
  if (dirCanon === 'BULL' || dirCanon === 'BEAR') return 'DESFASADO_SOLO_DIR';
  return 'AMBOS_NEUTRAL';
}

function normalizeSrLevelsList(
  supArr: unknown,
  resArr: unknown,
  tf: TDTimeframe,
  currentPrice: number,
): TDSRLevelSnapshot[] {
  const mapOne = (raw: any, fallbackSide: 'SUPPORT' | 'RESISTANCE'): TDSRLevelSnapshot | null => {
    if (!raw || typeof raw !== 'object') return null;
    const status = String(raw.status || 'TESTED').toUpperCase();
    if (status === 'BROKEN') return null;
    const price = roundNum(Number(raw.price), 5);
    const zoneLow = roundNum(Number(raw.zone_low ?? raw.price), 5);
    const zoneHigh = roundNum(Number(raw.zone_high ?? raw.price), 5);
    if (price == null || zoneLow == null || zoneHigh == null || price <= 0) return null;
    const sideRaw = String(raw.type || raw.side || fallbackSide).toUpperCase();
    const side: 'SUPPORT' | 'RESISTANCE' = sideRaw === 'RESISTANCE' ? 'RESISTANCE' : 'SUPPORT';
    return {
      ref: String(raw.level_ref || raw.ref || `${tf}_${side}_${price.toFixed(5)}`),
      timeframe: tf,
      side,
      price,
      zoneLow: Math.min(zoneLow, zoneHigh),
      zoneHigh: Math.max(zoneLow, zoneHigh),
      strength: roundNum(raw.strength, 3),
      status,
      touches: typeof raw.touches === 'number' ? raw.touches : null,
      rejections: typeof raw.rejections === 'number' ? raw.rejections : null,
    };
  };

  const supports = (Array.isArray(supArr) ? supArr : [])
    .map(item => mapOne(item, 'SUPPORT'))
    .filter((x): x is TDSRLevelSnapshot => x !== null)
    .sort((a, b) => Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice))
    .slice(0, 5);

  const resistances = (Array.isArray(resArr) ? resArr : [])
    .map(item => mapOne(item, 'RESISTANCE'))
    .filter((x): x is TDSRLevelSnapshot => x !== null)
    .sort((a, b) => Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice))
    .slice(0, 5);

  return [...resistances, ...supports];
}

function computeSliceVolatilityZ(atrSlice: number[]): number {
  if (atrSlice.length < 2) return 0;
  const mean = atrSlice.reduce((s, v) => s + v, 0) / atrSlice.length;
  let variance = 0;
  for (const v of atrSlice) {
    const d = v - mean;
    variance += d * d;
  }
  const std = Math.sqrt(variance / atrSlice.length);
  if (!Number.isFinite(std) || std <= 1e-12) return 0;
  const z = (atrSlice[atrSlice.length - 1] - mean) / std;
  return Number.isFinite(z) ? Math.max(-5, Math.min(5, z)) : 0;
}

function extractLiveC5Snapshots(
  c5MetaByTick: Map<string, { trace: any; timestamp: number; timestampIso: string }>,
): LiveC5SnapshotsByTf {
  const out: LiveC5SnapshotsByTf = {
    H1: new Map(),
    M15: new Map(),
    M5: new Map(),
  };

  const parseSnapTs = (snapId: unknown): number | null => {
    if (typeof snapId !== 'string') return null;
    const m = snapId.match(/^(?:M5|M15|H1)-(\d{9,13})$/);
    if (!m) return null;
    const n = Number(m[1]);
    return n > 1e11 ? Math.floor(n / 1000) : n;
  };

  for (const meta of c5MetaByTick.values()) {
    const tr = meta.trace || {};
    const tsState = tr.trend_state || {};
    const dsState = tr.direction_state || {};
    const stState = tr.structure_state || {};

    // M5
    const m5T = tsState.operational_m5 || null;
    const m5D = dsState.operational || null;
    const m5Micro = dsState.micro || null;
    const m5Struct = stState.operational || null;
    const m5BarTime = parseSnapTs(m5T?.snapshot_id) ?? parseSnapTs(tsState.snapshotId);
    if (m5BarTime) {
      const tDir = String(m5T?.trend_direction || 'N/A');
      const dBias = typeof m5D?.direction === 'string' ? String(m5D.direction) : 'N/A';
      const m5Price = Number(m5T?.current_price ?? tr.current_price ?? 1);
      const m5Sr = m5Struct
        ? normalizeSrLevelsList(m5Struct.operational_support_levels, m5Struct.operational_resistance_levels, 'M5', m5Price)
        : null;
      out.M5.set(m5BarTime, {
        barTime: m5BarTime,
        trend: m5T ? {
          direction: (tDir === 'ALCISTA' || tDir === 'BAJISTA' || tDir === 'LATERAL') ? tDir : 'N/A',
          canonical: normalizeCanonicalDir(tDir),
          phase: m5T.trend_phase ?? null,
          forceClass: m5T.force_classification ?? null,
          forceScore: roundNum(m5T.force_score, 2),
          ageCandles: typeof m5T.trend_age_candles === 'number' ? m5T.trend_age_candles : null,
          exhausted: typeof m5T.exhaustion_detected === 'boolean' ? m5T.exhaustion_detected : null,
          exhaustionLevel: null,
        } : null,
        direction: m5D ? {
          bias: (dBias === 'BULL' || dBias === 'BEAR' || dBias === 'NEUTRAL') ? dBias : 'N/A',
          canonical: normalizeCanonicalDir(dBias),
          score: roundNum(m5D.directional_score, 2),
          clear: typeof m5D.is_direction_clear === 'boolean' ? m5D.is_direction_clear : null,
          strengthClass: m5D.directional_strength?.classification ?? null,
          adx: roundNum(m5D.directional_strength?.adx, 1),
          er: roundNum(m5D.directional_persistence?.efficiency_ratio, 2),
          persistenceClass: m5D.directional_persistence?.classification ?? null,
          exhaustion: m5D.directional_exhaustion?.state ?? null,
          isDiagnosticOnly: false,
        } : null,
        micro: m5Micro ? {
          bias: (m5Micro.micro_direction === 'BULL' || m5Micro.micro_direction === 'BEAR' || m5Micro.micro_direction === 'NEUTRAL')
            ? m5Micro.micro_direction
            : 'N/A',
          canonical: normalizeCanonicalDir(m5Micro.micro_direction),
          state: m5Micro.micro_directional_state ?? null,
          score: roundNum(m5Micro.micro_directional_score, 2),
          strengthClass: m5Micro.micro_directional_strength_class ?? null,
          run: typeof m5Micro.micro_directional_run === 'number' ? m5Micro.micro_directional_run : null,
        } : null,
        srLevels: m5Sr && m5Sr.length > 0 ? m5Sr : null,
      });
    }

    // M15
    const m15T = tsState.tactical_m15 || null;
    const m15D = dsState.tactical || null;
    const m15Struct = stState.tactical || null;
    const m15BarTime = parseSnapTs(m15T?.snapshot_id);
    if (m15BarTime) {
      const tDir = String(m15T?.trend_direction || 'N/A');
      const dBias = typeof m15D?.direction === 'string' ? String(m15D.direction) : 'N/A';
      const m15Price = Number(m15T?.current_price ?? tr.current_price ?? 1);
      const m15Sr = m15Struct
        ? normalizeSrLevelsList(m15Struct.tactical_support_levels, m15Struct.tactical_resistance_levels, 'M15', m15Price)
        : null;
      out.M15.set(m15BarTime, {
        barTime: m15BarTime,
        trend: m15T ? {
          direction: (tDir === 'ALCISTA' || tDir === 'BAJISTA' || tDir === 'LATERAL') ? tDir : 'N/A',
          canonical: normalizeCanonicalDir(tDir),
          phase: m15T.trend_phase ?? null,
          forceClass: m15T.force_classification ?? null,
          forceScore: roundNum(m15T.force_score, 2),
          ageCandles: typeof m15T.trend_age_candles === 'number' ? m15T.trend_age_candles : null,
          exhausted: typeof m15T.exhaustion_detected === 'boolean' ? m15T.exhaustion_detected : null,
          exhaustionLevel: null,
        } : null,
        direction: m15D ? {
          bias: (dBias === 'BULL' || dBias === 'BEAR' || dBias === 'NEUTRAL') ? dBias : 'N/A',
          canonical: normalizeCanonicalDir(dBias),
          score: roundNum(m15D.directional_score, 2),
          clear: typeof m15D.is_direction_clear === 'boolean' ? m15D.is_direction_clear : null,
          strengthClass: m15D.directional_strength?.classification ?? null,
          adx: roundNum(m15D.directional_strength?.adx, 1),
          er: roundNum(m15D.directional_persistence?.efficiency_ratio, 2),
          persistenceClass: m15D.directional_persistence?.classification ?? null,
          exhaustion: m15D.directional_exhaustion?.state ?? null,
          isDiagnosticOnly: false,
        } : null,
        micro: null,
        srLevels: m15Sr && m15Sr.length > 0 ? m15Sr : null,
      });
    }

    // H1 (macro_h1 Trend + macro Direction en vivo)
    const h1T = tsState.macro_h1 || null;
    const h1D = dsState.macro || null;
    const h1Struct = stState.macro || null;
    const ngH1Ts = parseSnapTs(
      tr.narrador_global_context?.candles?.h1?.timeIso
        ? `H1-${Math.floor(Date.parse(tr.narrador_global_context.candles.h1.timeIso) / 1000)}`
        : null,
    );
    const h1BarTime = ngH1Ts
      ? Math.floor(ngH1Ts / 3600) * 3600
      : (m5BarTime ? Math.floor(m5BarTime / 3600) * 3600 : null);
    if ((h1T || h1D) && h1BarTime) {
      const tDir = String(h1T?.macro_trend_direction || 'N/A');
      const dBias = typeof h1D?.direction === 'string' ? String(h1D.direction) : 'N/A';
      const h1Price = Number(tr.current_price ?? 1);
      const h1Sr = h1Struct
        ? normalizeSrLevelsList(h1Struct.macro_support_levels, h1Struct.macro_resistance_levels, 'H1', h1Price)
        : null;
      out.H1.set(h1BarTime, {
        barTime: h1BarTime,
        trend: h1T ? {
          direction: (tDir === 'ALCISTA' || tDir === 'BAJISTA' || tDir === 'LATERAL') ? tDir : 'N/A',
          canonical: normalizeCanonicalDir(tDir),
          phase: h1T.macro_lateral_subtype && h1T.macro_lateral_subtype !== 'NO_APLICA' ? h1T.macro_lateral_subtype : null,
          forceClass: h1T.macro_trend_strength_class ?? null,
          forceScore: null,
          ageCandles: null,
          exhausted: h1T.macro_exhaustion_level && h1T.macro_exhaustion_level !== 'NINGUNO' ? true : false,
          exhaustionLevel: h1T.macro_exhaustion_level ?? null,
        } : null,
        direction: h1D ? {
          bias: (dBias === 'BULL' || dBias === 'BEAR' || dBias === 'NEUTRAL') ? dBias : 'N/A',
          canonical: normalizeCanonicalDir(dBias),
          score: roundNum(h1D.directional_score, 2),
          clear: typeof h1D.is_direction_clear === 'boolean' ? h1D.is_direction_clear : null,
          strengthClass: h1D.directional_strength?.classification ?? null,
          adx: roundNum(h1D.directional_strength?.adx, 1),
          er: roundNum(h1D.directional_persistence?.efficiency_ratio, 2),
          persistenceClass: h1D.directional_persistence?.classification ?? null,
          exhaustion: h1D.directional_exhaustion?.state ?? null,
          isDiagnosticOnly: false,
        } : null,
        micro: null,
        srLevels: h1Sr && h1Sr.length > 0 ? h1Sr : null,
      });
    }
  }

  return out;
}

function evaluateTimeframeCandles(
  tf: TDTimeframe,
  candles: RawCandle[],
  startEvalIdx: number,
  liveMap: Map<number, LiveC5BarMapEntry>,
): TDCandleTrendDirPoint[] {
  if (candles.length === 0) return [];
  const atrSeries = computeWilderAtrSeries(candles, 14);
  const geomEngine = new TrendGeometryEngineV1();
  const dirEngine = new DirectionalMovementEngineV1();
  const microEngine = new MicroCandleDirectionEngine();
  const geomWin = GEOM_WINDOW[tf];

  let opMemory: OperationalTrendMemory = createOperationalTrendMemory();
  // Warm up OperationalTrendMemory ligeramente antes de startEvalIdx para consistencia de histéresis
  const warmFrom = tf === 'M5' ? Math.max(geomWin, startEvalIdx - 24) : startEvalIdx;

  const points: TDCandleTrendDirPoint[] = [];

  for (let i = Math.max(0, warmFrom); i < candles.length; i++) {
    const c = candles[i];
    const iso = new Date(c.time * 1000).toISOString();
    const dateKey = iso.slice(0, 10);
    const live = liveMap.get(c.time) || null;

    // 1. Evaluar Dirección (M5, M15 y H1; replay de H1 usa MacroDirectionCluster y marca isDiagnosticOnly si no viene de C5_LIVE)
    const dirSliceStart = Math.max(0, i - DIR_WINDOW + 1);
    const dirSlice = candles.slice(dirSliceStart, i + 1);
    const dirPred = dirSlice.length >= DIR_WINDOW ? dirEngine.predict(dirSlice) : null;
    let dirMeta: any = dirPred?.metadata || null;
    if (tf === 'H1' && dirPred) {
      const macDirOut = calculateMacroDirectionCluster(
        { math_basic_directional_movement_v1: dirPred },
        {
          snapshotId: `H1-${c.time}`,
          symbol: 'EURUSD',
          timeframe: 'H1',
          barTimestamp: c.time,
          candleClosed: true,
          currentPrice: c.close,
        },
      );
      if (macDirOut) dirMeta = macDirOut;
    }

    let directionPoint: TDCandleTrendDirPoint['direction'];
    if (live?.direction) {
      directionPoint = live.direction;
    } else if (dirMeta) {
      const bias = String(dirMeta.direction || 'NEUTRAL');
      directionPoint = {
        bias: (bias === 'BULL' || bias === 'BEAR' || bias === 'NEUTRAL') ? bias : 'N/A',
        canonical: normalizeCanonicalDir(bias),
        score: roundNum(dirMeta.directional_score, 2),
        clear: typeof dirMeta.is_direction_clear === 'boolean' ? dirMeta.is_direction_clear : null,
        strengthClass: dirMeta.directional_strength?.classification ?? null,
        adx: roundNum(dirMeta.directional_strength?.adx, 1),
        er: roundNum(dirMeta.directional_persistence?.efficiency_ratio, 2),
        persistenceClass: dirMeta.directional_persistence?.classification ?? null,
        exhaustion: dirMeta.directional_exhaustion?.state ?? null,
        isDiagnosticOnly: tf === 'H1',
      };
    } else {
      directionPoint = {
        bias: 'N/A',
        canonical: 'NONE',
        score: null,
        clear: null,
        strengthClass: null,
        adx: null,
        er: null,
        persistenceClass: null,
        exhaustion: null,
        isDiagnosticOnly: tf === 'H1',
      };
    }

    // 2. Evaluar MicroDirección (solo M5)
    let microPoint: TDCandleTrendDirPoint['micro'] = null;
    if (tf === 'M5') {
      if (live?.micro) {
        microPoint = live.micro;
      } else if (i + 1 >= MICRO_WINDOW) {
        const mSlice = candles.slice(i - MICRO_WINDOW + 1, i + 1).map((mc, offset) => ({
          ...mc,
          atr: atrSeries[i - MICRO_WINDOW + 1 + offset],
        }));
        const mPred = microEngine.predict(mSlice);
        const mMeta: any = mPred?.metadata || null;
        if (mMeta) {
          const mb = String(mMeta.micro_direction || 'NEUTRAL');
          microPoint = {
            bias: (mb === 'BULL' || mb === 'BEAR' || mb === 'NEUTRAL') ? mb : 'N/A',
            canonical: normalizeCanonicalDir(mb),
            state: mMeta.micro_directional_state ?? null,
            score: roundNum(mMeta.micro_directional_score, 2),
            strengthClass: mMeta.micro_directional_strength_class ?? null,
            run: typeof mMeta.micro_directional_run === 'number' ? mMeta.micro_directional_run : null,
          };
        }
      }
    }

    // 3. Evaluar Geometría + Trend Cluster
    const gStart = Math.max(0, i - geomWin + 1);
    const gSlice = candles.slice(gStart, i + 1).map((gc, offset) => ({
      ...gc,
      atr: atrSeries[gStart + offset],
    }));
    const gPred = gSlice.length >= 10 ? geomEngine.predict(gSlice) : null;

    let trendPoint: TDCandleTrendDirPoint['trend'] = {
      direction: 'N/A',
      canonical: 'NONE',
      phase: null,
      forceClass: null,
      forceScore: null,
      ageCandles: null,
      exhausted: null,
      exhaustionLevel: null,
    };

    if (tf === 'M5' && gPred) {
      const dirClusterOut = dirPred
        ? calculateDirectionalCluster(
            { math_basic_directional_movement_v1: dirPred },
            {
              snapshotId: `M5-${c.time}`,
              timeframe: 'M5',
              symbol: 'EURUSD',
              barTimestamp: c.time,
              candleClosed: true,
              currentPrice: c.close,
            },
          )
        : null;
      const opEval = evaluateOperationalTrendCluster(
        { math_basic_geometry_v1: gPred },
        {
          snapshotId: `M5-${c.time}`,
          timeframe: 'M5',
          symbol: 'EURUSD',
          barTimestamp: c.time,
          candleClosed: true,
          currentPrice: c.close,
          externalSignals: dirClusterOut ? { directional: dirClusterOut } : null,
        },
        opMemory,
      );
      opMemory = opEval.nextMemory;
      if (opEval.output) {
        trendPoint = {
          direction: opEval.output.trend_direction,
          canonical: normalizeCanonicalDir(opEval.output.trend_direction),
          phase: opEval.output.trend_phase,
          forceClass: opEval.output.force_classification,
          forceScore: roundNum(opEval.output.force_score, 2),
          ageCandles: opEval.output.trend_age_candles,
          exhausted: opEval.output.exhaustion_detected,
          exhaustionLevel: null,
        };
      }
    } else if (tf === 'M15' && gPred) {
      const tacOut = calculateTacticalTrendCluster(
        { math_basic_geometry_v1: gPred },
        {
          snapshotId: `M15-${c.time}`,
          timeframe: 'M15',
          symbol: 'EURUSD',
          barTimestamp: c.time,
          candleClosed: true,
          currentPrice: c.close,
        },
      );
      if (tacOut) {
        trendPoint = {
          direction: tacOut.trend_direction,
          canonical: normalizeCanonicalDir(tacOut.trend_direction),
          phase: tacOut.trend_phase,
          forceClass: tacOut.force_classification,
          forceScore: roundNum(tacOut.force_score, 2),
          ageCandles: tacOut.trend_age_candles,
          exhausted: tacOut.exhaustion_detected,
          exhaustionLevel: null,
        };
      }
    } else if (tf === 'H1' && gPred) {
      const macOut = calculateMacroTrendCluster(
        { math_basic_geometry_v1: gPred },
        {
          snapshotId: `H1-${c.time}`,
          symbol: 'EURUSD',
          barTimestamp: c.time,
          currentPrice: c.close,
        },
      );
      if (macOut) {
        trendPoint = {
          direction: macOut.macro_trend_direction,
          canonical: normalizeCanonicalDir(macOut.macro_trend_direction),
          phase: macOut.macro_lateral_subtype !== 'NO_APLICA' ? macOut.macro_lateral_subtype : null,
          forceClass: macOut.macro_trend_strength_class,
          forceScore: null,
          ageCandles: null,
          exhausted: macOut.macro_exhaustion_level !== 'NINGUNO',
          exhaustionLevel: macOut.macro_exhaustion_level,
        };
      }
    }

    // Preferir Trend vivo de C5 si existe para esta vela cerrada
    if (live?.trend) {
      trendPoint = live.trend;
    }

    if (i < startEvalIdx) continue;

    // 4. Evaluar Soportes y Resistencias reales (C5_LIVE o SupportResistanceEngineV2 con ventana oficial)
    let srOwnLevels: TDSRLevelSnapshot[] = [];
    if (live?.srLevels && live.srLevels.length > 0) {
      srOwnLevels = live.srLevels;
    } else {
      const srWin = SR_WINDOW[tf];
      const srStart = Math.max(0, i - srWin + 1);
      const srSlice = candles.slice(srStart, i + 1);
      const srAtr = atrSeries.slice(srStart, i + 1);
      if (srSlice.length >= 10) {
        try {
          const srOut = SupportResistanceEngineV2.process({
            opens: srSlice.map(x => x.open),
            highs: srSlice.map(x => x.high),
            lows: srSlice.map(x => x.low),
            closes: srSlice.map(x => x.close),
            atr: srAtr,
            volatility_z: computeSliceVolatilityZ(srAtr),
            timestamps: srSlice.map(x => x.time),
          });
          srOwnLevels = normalizeSrLevelsList(srOut.support_levels, srOut.resistance_levels, tf, c.close);
        } catch {
          srOwnLevels = [];
        }
      }
    }

    points.push({
      time: c.time,
      timeIso: iso,
      dateKey,
      timeframe: tf,
      source: live ? 'C5_LIVE' : 'MOTOR_REPLAY',
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
      trend: trendPoint,
      direction: directionPoint,
      micro: microPoint,
      relation: computeRelation(trendPoint.canonical, directionPoint.canonical),
      srOwnLevels,
      srReactions: [],
      strategyEvents: [],
    });
  }

  return points;
}

const STRATEGY_CODES: TDEventNeuronCode[] = ['N-01', 'N-02', 'N-03', 'N-04', 'N-05'];

function dirArrow(d: TDEventDirection): string {
  return d === 'BUY' ? '▲' : d === 'SELL' ? '▼' : '•';
}

function buildStrategyLifecycleByM5Time(
  m5Points: TDCandleTrendDirPoint[],
  tickStrategyByTick?: Map<string, TDTickStrategyInput>,
): Map<number, TDCandleStrategyEvent[]> {
  const result = new Map<number, TDCandleStrategyEvent[]>();
  if (!tickStrategyByTick || tickStrategyByTick.size === 0 || m5Points.length === 0) return result;

  // Último snapshot por barTimeM5 (conservando aprobaciones si ocurrieron dentro de la misma vela 5m)
  const rawByBarTime = new Map<number, TDTickStrategyInput>();
  for (const inp of tickStrategyByTick.values()) {
    if (!inp || !Number.isFinite(inp.barTimeM5) || inp.barTimeM5 <= 0) continue;
    const prev = rawByBarTime.get(inp.barTimeM5);
    if (!prev) {
      rawByBarTime.set(inp.barTimeM5, inp);
    } else {
      const mergedItems: TDTickNeuronRawState[] = STRATEGY_CODES.map((code) => {
        const a = prev.items.find(x => x.neuron === code);
        const b = inp.items.find(x => x.neuron === code);
        if (!b) return a || { neuron: code, active: false, approved: false, direction: 'NEUTRAL', clusterPhase: null, waitReason: null, sourceLabel: 'NONE' };
        if (!a) return b;
        if (b.approved || !a.approved) {
          return {
            neuron: code,
            active: a.active || b.active,
            approved: a.approved || b.approved,
            direction: b.direction !== 'NEUTRAL' ? b.direction : a.direction,
            clusterPhase: b.clusterPhase || a.clusterPhase,
            waitReason: b.waitReason || a.waitReason,
            sourceLabel: b.active ? b.sourceLabel : a.sourceLabel,
          };
        }
        return a;
      });
      rawByBarTime.set(inp.barTimeM5, {
        tickKey: inp.tickKey,
        barTimeM5: inp.barTimeM5,
        verdictSummary: inp.verdictSummary || prev.verdictSummary,
        items: mergedItems,
      });
    }
  }

  const tracker = new Map<TDEventNeuronCode, {
    wasActive: boolean;
    wasApproved: boolean;
    pendingBars: number;
    direction: TDEventDirection;
  }>();
  for (const code of STRATEGY_CODES) {
    tracker.set(code, { wasActive: false, wasApproved: false, pendingBars: 0, direction: 'NEUTRAL' });
  }

  const sortedM5 = [...m5Points].sort((a, b) => a.time - b.time);
  for (const pt of sortedM5) {
    const barSnap = rawByBarTime.get(pt.time);
    if (!barSnap) continue; // Sin traza de neurona/clúster en esta vela: mantener estado previo sin inventar OFF

    const candleEvents: TDCandleStrategyEvent[] = [];
    for (const code of STRATEGY_CODES) {
      const cur = barSnap.items.find(x => x.neuron === code) || {
        neuron: code,
        active: false,
        approved: false,
        direction: 'NEUTRAL' as TDEventDirection,
        clusterPhase: null,
        waitReason: null,
        sourceLabel: 'NONE',
      };
      const st = tracker.get(code)!;

      if (cur.approved) {
        const nextPending = st.wasActive ? st.pendingBars + 1 : 0;
        const dir = cur.direction !== 'NEUTRAL' ? cur.direction : st.direction;
        const vTxt = barSnap.verdictSummary ? ` · Decisión: ${barSnap.verdictSummary}` : '';
        candleEvents.push({
          neuron: code,
          state: 'APPROVED',
          direction: dir,
          clusterPhase: cur.clusterPhase,
          pendingBars: nextPending,
          waitReason: cur.waitReason,
          verdictSummary: barSnap.verdictSummary,
          detail: `OK ${code} ${dirArrow(dir)} (ENTRY_FOUND tras ${nextPending}v en espera${cur.clusterPhase ? `, fase ${cur.clusterPhase}` : ''})${vTxt}`,
        });
        st.wasActive = true;
        st.wasApproved = true;
        st.pendingBars = nextPending;
        st.direction = dir;
      } else if (cur.active) {
        const dir = cur.direction !== 'NEUTRAL' ? cur.direction : st.direction;
        if (!st.wasActive) {
          candleEvents.push({
            neuron: code,
            state: 'START',
            direction: dir,
            clusterPhase: cur.clusterPhase,
            pendingBars: 0,
            waitReason: cur.waitReason,
            verdictSummary: null,
            detail: `INICIO ${code} ${dirArrow(dir)} (${cur.sourceLabel}${cur.clusterPhase ? ` · ${cur.clusterPhase}` : ''}${cur.waitReason ? ` · espera: ${cur.waitReason}` : ''})`,
          });
          st.wasActive = true;
          st.wasApproved = false;
          st.pendingBars = 0;
          st.direction = dir;
        } else {
          const nextPending = st.pendingBars + 1;
          candleEvents.push({
            neuron: code,
            state: 'PENDING',
            direction: dir,
            clusterPhase: cur.clusterPhase,
            pendingBars: nextPending,
            waitReason: cur.waitReason,
            verdictSummary: null,
            detail: `ESP ${code} ${dirArrow(dir)} (${nextPending}v pendiente${cur.waitReason ? `: ${cur.waitReason}` : ''})`,
          });
          st.wasActive = true;
          st.wasApproved = false;
          st.pendingBars = nextPending;
          st.direction = dir;
        }
      } else if (st.wasActive) {
        candleEvents.push({
          neuron: code,
          state: 'OFF',
          direction: st.direction,
          clusterPhase: null,
          pendingBars: st.pendingBars,
          waitReason: null,
          verdictSummary: null,
          detail: `OFF ${code} ${dirArrow(st.direction)} (se apagó tras ${st.pendingBars + 1}v${st.wasApproved ? ', hubo aprobación previa' : ', sin entrada'})`,
        });
        st.wasActive = false;
        st.wasApproved = false;
        st.pendingBars = 0;
        st.direction = 'NEUTRAL';
      }
    }
    if (candleEvents.length > 0) {
      result.set(pt.time, candleEvents);
    }
  }

  return result;
}

function projectStrategyEventsToPoints(
  points: TDCandleTrendDirPoint[],
  tf: TDTimeframe,
  eventsByM5Time: Map<number, TDCandleStrategyEvent[]>,
): void {
  if (points.length === 0 || eventsByM5Time.size === 0) return;

  if (tf === 'M5') {
    for (const pt of points) {
      const evs = eventsByM5Time.get(pt.time);
      if (evs) pt.strategyEvents = evs;
    }
    return;
  }

  const tfSec = TF_SECONDS[tf];
  const priorityRank: Record<TDEventLifecycleState, number> = {
    APPROVED: 4,
    START: 3,
    OFF: 2,
    PENDING: 1,
  };

  const bucketMap = new Map<number, Map<TDEventNeuronCode, TDCandleStrategyEvent>>();
  for (const [m5Time, evList] of eventsByM5Time.entries()) {
    const parentBarTime = Math.floor(m5Time / tfSec) * tfSec;
    let byNeuron = bucketMap.get(parentBarTime);
    if (!byNeuron) {
      byNeuron = new Map();
      bucketMap.set(parentBarTime, byNeuron);
    }
    for (const ev of evList) {
      const existing = byNeuron.get(ev.neuron);
      if (!existing || priorityRank[ev.state] > priorityRank[existing.state]) {
        byNeuron.set(ev.neuron, ev);
      } else if (existing && priorityRank[ev.state] === priorityRank[existing.state] && ev.pendingBars >= existing.pendingBars) {
        byNeuron.set(ev.neuron, ev);
      }
    }
  }

  for (const pt of points) {
    const byNeuron = bucketMap.get(pt.time);
    pt.strategyEvents = byNeuron ? Array.from(byNeuron.values()) : [];
  }
}

function formatDurationMinutes(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function detectCandleSrReactions(
  candle: TDCandleTrendDirPoint,
  prevClose: number | null,
  activeLevels: TDSRLevelSnapshot[],
): TDSRReaction[] {
  const reactions: TDSRReaction[] = [];
  const seenLevelKeys = new Set<string>();

  for (const lvl of activeLevels) {
    if (lvl.status === 'BROKEN') continue;
    const key = `${lvl.timeframe}:${lvl.side}:${lvl.price.toFixed(5)}`;
    if (seenLevelKeys.has(key)) continue;

    if (lvl.side === 'SUPPORT') {
      if (prevClose != null && prevClose >= lvl.zoneLow && candle.close < lvl.zoneLow) {
        seenLevelKeys.add(key);
        reactions.push({
          levelRef: lvl.ref,
          timeframe: lvl.timeframe,
          side: 'SUPPORT',
          reactionType: 'WALL_BREAK',
          levelPrice: lvl.price,
          zoneLow: lvl.zoneLow,
          zoneHigh: lvl.zoneHigh,
          strength: lvl.strength,
          text: `Rompió soporte [${lvl.timeframe}] ${lvl.price.toFixed(5)} (cierre ${candle.close.toFixed(5)} < ${lvl.zoneLow.toFixed(5)})`,
        });
      } else if (candle.low <= lvl.zoneHigh && candle.close >= lvl.zoneLow) {
        const isRejection = candle.close >= lvl.zoneHigh;
        seenLevelKeys.add(key);
        reactions.push({
          levelRef: lvl.ref,
          timeframe: lvl.timeframe,
          side: 'SUPPORT',
          reactionType: isRejection ? 'WALL_REJECTION' : 'WALL_TOUCH',
          levelPrice: lvl.price,
          zoneLow: lvl.zoneLow,
          zoneHigh: lvl.zoneHigh,
          strength: lvl.strength,
          text: `${isRejection ? 'Rechazó' : 'Tocó'} soporte [${lvl.timeframe}] ${lvl.price.toFixed(5)} (zona ${lvl.zoneLow.toFixed(5)}–${lvl.zoneHigh.toFixed(5)})`,
        });
      }
    } else {
      if (prevClose != null && prevClose <= lvl.zoneHigh && candle.close > lvl.zoneHigh) {
        seenLevelKeys.add(key);
        reactions.push({
          levelRef: lvl.ref,
          timeframe: lvl.timeframe,
          side: 'RESISTANCE',
          reactionType: 'WALL_BREAK',
          levelPrice: lvl.price,
          zoneLow: lvl.zoneLow,
          zoneHigh: lvl.zoneHigh,
          strength: lvl.strength,
          text: `Rompió resistencia [${lvl.timeframe}] ${lvl.price.toFixed(5)} (cierre ${candle.close.toFixed(5)} > ${lvl.zoneHigh.toFixed(5)})`,
        });
      } else if (candle.high >= lvl.zoneLow && candle.close <= lvl.zoneHigh) {
        const isRejection = candle.close <= lvl.zoneLow;
        seenLevelKeys.add(key);
        reactions.push({
          levelRef: lvl.ref,
          timeframe: lvl.timeframe,
          side: 'RESISTANCE',
          reactionType: isRejection ? 'WALL_REJECTION' : 'WALL_TOUCH',
          levelPrice: lvl.price,
          zoneLow: lvl.zoneLow,
          zoneHigh: lvl.zoneHigh,
          strength: lvl.strength,
          text: `${isRejection ? 'Rechazó' : 'Tocó'} resistencia [${lvl.timeframe}] ${lvl.price.toFixed(5)} (zona ${lvl.zoneLow.toFixed(5)}–${lvl.zoneHigh.toFixed(5)})`,
        });
      }
    }
  }

  const tfRank: Record<string, number> = { H1: 0, M15: 1, M5: 2 };
  const reactRank: Record<string, number> = { WALL_BREAK: 0, WALL_REJECTION: 1, WALL_TOUCH: 2 };
  return reactions.sort(
    (a, b) =>
      (tfRank[a.timeframe] ?? 3) - (tfRank[b.timeframe] ?? 3) ||
      (reactRank[a.reactionType] ?? 3) - (reactRank[b.reactionType] ?? 3),
  );
}

function analyzeTfNarratorAndStats(
  tf: TDTimeframe,
  sortedPoints: TDCandleTrendDirPoint[],
  allPointsByTf?: Record<TDTimeframe, TDCandleTrendDirPoint[]>,
): {
  summary: TDTfSummary;
  gaps: TDGapInfo[];
  events: TDNarratorEvent[];
} {
  const stepSec = TF_SECONDS[tf];
  const trendCounts = { ALCISTA: 0, BAJISTA: 0, LATERAL: 0 };
  const dirCounts = { BULL: 0, BEAR: 0, NEUTRAL: 0 };
  let alignedCount = 0;
  let conflictCount = 0;
  let desfasadoSoloTrendCount = 0;
  let desfasadoSoloDirCount = 0;
  let bothNeutralCount = 0;
  let srReactionCount = 0;
  let srBreakCount = 0;
  let eventStartCount = 0;
  let eventApprovedCount = 0;
  let eventOffCount = 0;

  const gaps: TDGapInfo[] = [];
  const events: TDNarratorEvent[] = [];
  const lagSamples: number[] = [];

  let prevTrend: CanonicalDir | null = null;
  let prevDir: CanonicalDir | null = null;
  let prevMicro: CanonicalDir | null = null;
  let trendStreak = 0;
  let dirStreak = 0;
  let lastTrendTurnIdx: { idx: number; dir: CanonicalDir; time: number } | null = null;
  let lastDirTurnIdx: { idx: number; dir: CanonicalDir; time: number } | null = null;
  let lastSrContext: { idx: number; text: string } | null = null;

  // Punteros cronológicos por TF para leer los muros H1/M15/M5 vigentes en cada vela p.time
  const h1List = allPointsByTf?.H1 || [];
  const m15List = allPointsByTf?.M15 || [];
  const m5List = allPointsByTf?.M5 || [];
  let h1Ptr = -1;
  let m15Ptr = -1;
  let m5Ptr = -1;

  for (let i = 0; i < sortedPoints.length; i++) {
    const p = sortedPoints[i];
    const prevClose = i > 0 ? sortedPoints[i - 1].close : null;

    while (h1Ptr + 1 < h1List.length && h1List[h1Ptr + 1].time <= p.time) h1Ptr += 1;
    while (m15Ptr + 1 < m15List.length && m15List[m15Ptr + 1].time <= p.time) m15Ptr += 1;
    while (m5Ptr + 1 < m5List.length && m5List[m5Ptr + 1].time <= p.time) m5Ptr += 1;

    const combinedActiveSr: TDSRLevelSnapshot[] = [];
    if (h1Ptr >= 0 && Array.isArray(h1List[h1Ptr].srOwnLevels)) combinedActiveSr.push(...(h1List[h1Ptr].srOwnLevels || []));
    if (m15Ptr >= 0 && Array.isArray(m15List[m15Ptr].srOwnLevels)) combinedActiveSr.push(...(m15List[m15Ptr].srOwnLevels || []));
    if (m5Ptr >= 0 && Array.isArray(m5List[m5Ptr].srOwnLevels)) combinedActiveSr.push(...(m5List[m5Ptr].srOwnLevels || []));
    if (combinedActiveSr.length === 0 && Array.isArray(p.srOwnLevels)) {
      combinedActiveSr.push(...p.srOwnLevels);
    }

    const reactions = detectCandleSrReactions(p, prevClose, combinedActiveSr);
    p.srReactions = reactions.slice(0, 4);

    if (p.trend.direction === 'ALCISTA') trendCounts.ALCISTA += 1;
    else if (p.trend.direction === 'BAJISTA') trendCounts.BAJISTA += 1;
    else if (p.trend.direction === 'LATERAL') trendCounts.LATERAL += 1;

    if (p.direction.bias === 'BULL') dirCounts.BULL += 1;
    else if (p.direction.bias === 'BEAR') dirCounts.BEAR += 1;
    else if (p.direction.bias === 'NEUTRAL') dirCounts.NEUTRAL += 1;

    if (p.relation === 'ALINEADOS') alignedCount += 1;
    else if (p.relation === 'CONFLICTO') conflictCount += 1;
    else if (p.relation === 'DESFASADO_SOLO_TREND') desfasadoSoloTrendCount += 1;
    else if (p.relation === 'DESFASADO_SOLO_DIR') desfasadoSoloDirCount += 1;
    else bothNeutralCount += 1;

    const trendLabel = `${p.trend.direction}${p.trend.phase ? ` (${p.trend.phase})` : ''}${p.trend.forceClass ? ` [${p.trend.forceClass}]` : ''}`;
    const dirLabel = `${p.direction.bias}${p.direction.score != null ? ` (${p.direction.score})` : ''}${p.direction.strengthClass ? ` [${p.direction.strengthClass}]` : ''}${p.direction.isDiagnosticOnly ? ' *Diag' : ''}`;
    const microLabel = p.micro ? `${p.micro.bias}${p.micro.state ? `[${p.micro.state}]` : ''}` : null;

    // 0. Reacciones contra Soportes/Resistencias (H1 / M15 / M5)
    for (const r of p.srReactions.slice(0, 2)) {
      if (r.reactionType === 'WALL_BREAK') srBreakCount += 1;
      else srReactionCount += 1;
      lastSrContext = { idx: i, text: r.text };
      events.push({
        id: `${tf}-SR-${r.reactionType}-${r.timeframe}-${p.time}-${r.levelRef}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: r.reactionType === 'WALL_BREAK' ? 'SR_BREAK' : 'SR_TOUCH_REACTION',
        headline: `[${tf}] ${r.text}`,
        detail: `Nivel ${r.levelRef} (f=${r.strength ?? '?'}) · Estado en vela: Trend=${trendLabel} · Dir=${dirLabel}${microLabel ? ` · Micro=${microLabel}` : ''}.`,
        lagCandles: null,
        trendLabel,
        dirLabel,
        microLabel,
      });
    }

    const recentSrNote =
      lastSrContext && i - lastSrContext.idx <= 3
        ? ` · Contexto S/R (${i - lastSrContext.idx === 0 ? 'misma vela' : `hace ${i - lastSrContext.idx}v`}): ${lastSrContext.text}`
        : '';

    // 1. Detectar brecha (falta de horas / apagado / fin de semana)
    if (i > 0) {
      const diffSec = p.time - sortedPoints[i - 1].time;
      if (diffSec > stepSec * 1.5) {
        const missingMinutes = Math.round((diffSec - stepSec) / 60);
        const missingBarsApprox = Math.max(1, Math.round(diffSec / stepSec) - 1);
        const fromIso = sortedPoints[i - 1].timeIso;
        const toIso = p.timeIso;
        const gapText = `${tf}: Brecha de ${formatDurationMinutes(missingMinutes)} (~${missingBarsApprox} velas ausentes) entre ${fromIso.slice(11, 16)} y ${toIso.slice(11, 16)} UTC — análisis reanudado normalmente.`;
        gaps.push({
          timeframe: tf,
          fromTime: sortedPoints[i - 1].time,
          toTime: p.time,
          fromIso,
          toIso,
          missingMinutes,
          missingBarsApprox,
          text: gapText,
        });
        events.push({
          id: `${tf}-GAP-${p.time}`,
          timeframe: tf,
          time: p.time,
          timeIso: p.timeIso,
          dateKey: p.dateKey,
          price: p.close,
          type: 'GAP_RESUME',
          headline: `[${tf}] Brecha detectada (${formatDurationMinutes(missingMinutes)}) — Reanuda Trend=${p.trend.direction} | Dir=${p.direction.bias}`,
          detail: gapText,
          lagCandles: null,
          trendLabel,
          dirLabel,
          microLabel,
        });
      }
    }

    const tCanon = p.trend.canonical;
    const dCanon = p.direction.canonical;
    const mCanon = p.micro?.canonical ?? null;

    // 2. Inicio o cambio de Trend
    if (prevTrend === null) {
      trendStreak = 1;
      events.push({
        id: `${tf}-TSTART-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: 'TREND_START',
        headline: `[${tf}] INICIO registro Trend ${p.trend.direction} @ ${p.close.toFixed(5)}`,
        detail: `Inicio de serie observada en ${p.timeIso.slice(0, 19).replace('T', ' ')} UTC: Trend=${trendLabel}, Dir=${dirLabel}${microLabel ? `, Micro=${microLabel}` : ''}.`,
        lagCandles: null,
        trendLabel,
        dirLabel,
        microLabel,
      });
    } else if (tCanon !== prevTrend) {
      const endedType: TDNarratorEventType = tCanon === 'NEUTRAL' ? 'TREND_END' : 'TREND_CHANGE';
      let lagNote: number | null = null;
      let lagText = '';
      if ((tCanon === 'BULL' || tCanon === 'BEAR') && lastDirTurnIdx && lastDirTurnIdx.dir === tCanon) {
        const diff = i - lastDirTurnIdx.idx;
        if (diff >= 0 && diff <= 25) {
          lagNote = diff;
          lagSamples.push(diff);
          lagText = diff === 0
            ? ' (en la MISMA vela que Dirección)'
            : ` (${diff} vela(s) DESPUÉS que Dirección girara a ${dCanon})`;
        }
      }
      lastTrendTurnIdx = { idx: i, dir: tCanon, time: p.time };
      events.push({
        id: `${tf}-TCHG-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: endedType,
        headline: `[${tf}] Trend ${sortedPoints[i - 1].trend.direction} (${trendStreak}v) ➔ ${p.trend.direction}${lagText}`,
        detail: `Cierre de tramo previo (${trendStreak} velas). Nuevo Trend=${trendLabel} | Dir=${dirLabel}${microLabel ? ` | Micro=${microLabel}` : ''}.${recentSrNote}`,
        lagCandles: lagNote,
        trendLabel,
        dirLabel,
        microLabel,
      });
      trendStreak = 1;
    } else {
      trendStreak += 1;
      // Reportar hitos de continuación cada 12 velas en M5/M15 o 6 en H1 para saber que sigue estable
      const milestone = tf === 'H1' ? 6 : 12;
      if (trendStreak > 1 && trendStreak % milestone === 0) {
        events.push({
          id: `${tf}-CONT-${p.time}`,
          timeframe: tf,
          time: p.time,
          timeIso: p.timeIso,
          dateKey: p.dateKey,
          price: p.close,
          type: 'CONTINUATION',
          headline: `[${tf}] Continuación Trend ${p.trend.direction} (${trendStreak} velas) · Dir=${p.direction.bias}`,
          detail: `Trend=${trendLabel} se sostiene (${trendStreak} velas seguidas). Dirección=${dirLabel} (${dirStreak}v). Relación: ${p.relation}.`,
          lagCandles: null,
          trendLabel,
          dirLabel,
          microLabel,
        });
      }
    }

    // 3. Cambio de Dirección
    if (prevDir === null) {
      dirStreak = 1;
    } else if (dCanon !== prevDir) {
      let lagNote: number | null = null;
      let lagText = '';
      if ((dCanon === 'BULL' || dCanon === 'BEAR') && lastTrendTurnIdx && lastTrendTurnIdx.dir === dCanon) {
        const diff = i - lastTrendTurnIdx.idx;
        if (diff > 0 && diff <= 25) {
          lagNote = -diff; // negativo indica que Dir giró después de Trend
          lagText = ` (${diff} vela(s) DESPUÉS de Trend)`;
        }
      } else if ((dCanon === 'BULL' || dCanon === 'BEAR') && tCanon === 'NEUTRAL') {
        lagText = ' (Dirección toma delantera mientras Trend sigue LATERAL)';
      } else if ((prevDir === 'BULL' || prevDir === 'BEAR') && dCanon === 'NEUTRAL' && (tCanon === 'BULL' || tCanon === 'BEAR')) {
        lagText = ` (Dirección pasó a NEUTRAL tras ${dirStreak}v mientras Trend sigue ${p.trend.direction})`;
      }
      lastDirTurnIdx = { idx: i, dir: dCanon, time: p.time };
      events.push({
        id: `${tf}-DCHG-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: 'DIR_CHANGE',
        headline: `[${tf}] Dirección ${sortedPoints[i - 1].direction.bias} (${dirStreak}v) ➔ ${p.direction.bias}${lagText}`,
        detail: `Nuevo sesgo Dirección=${dirLabel} frente a Trend=${trendLabel} · Relación actual: ${p.relation}.${recentSrNote}`,
        lagCandles: lagNote,
        trendLabel,
        dirLabel,
        microLabel,
      });
      dirStreak = 1;
    } else {
      dirStreak += 1;
    }

    // 4. Convergencia clara en puntos clave (cuando ambos pasan a ALINEADOS tras no estarlo)
    if (i > 0 && p.relation === 'ALINEADOS' && sortedPoints[i - 1].relation !== 'ALINEADOS') {
      events.push({
        id: `${tf}-ALIGN-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: 'ALIGN_CONVERGENCE',
        headline: `[${tf}] CONVERGENCIA Trend + Dirección en ${p.direction.bias} @ ${p.close.toFixed(5)}`,
        detail: `Ambos pilares se alinean en ${p.direction.bias}: Trend=${trendLabel} + Dir=${dirLabel}${microLabel ? ` + Micro=${microLabel}` : ''}.`,
        lagCandles: null,
        trendLabel,
        dirLabel,
        microLabel,
      });
    }

    // 5. Cambio de MicroDirección en M5
    if (tf === 'M5' && mCanon !== null && prevMicro !== null && mCanon !== prevMicro && (mCanon === 'BULL' || mCanon === 'BEAR')) {
      events.push({
        id: `${tf}-MCHG-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: 'MICRO_CHANGE',
        headline: `[M5] MicroDirección giró a ${microLabel} (Trend=${p.trend.direction}, Dir5M=${p.direction.bias})`,
        detail: `MicroM5=${microLabel} · Trend=${trendLabel} · Dir5M=${dirLabel}.`,
        lagCandles: null,
        trendLabel,
        dirLabel,
        microLabel,
      });
    }

    // 6. Ciclo de vida de Eventos de Estrategia (N-01..N-05: START, APPROVED, OFF)
    for (const sev of p.strategyEvents || []) {
      if (sev.state === 'PENDING') continue;
      if (sev.state === 'START') eventStartCount += 1;
      else if (sev.state === 'APPROVED') eventApprovedCount += 1;
      else if (sev.state === 'OFF') eventOffCount += 1;

      const evType: TDNarratorEventType =
        sev.state === 'APPROVED' ? 'EVENT_APPROVED' : sev.state === 'START' ? 'EVENT_START' : 'EVENT_OFF';
      const arrow = dirArrow(sev.direction);
      const srCtx = p.srReactions && p.srReactions.length > 0 ? ` · S/R: ${p.srReactions[0].text}` : recentSrNote;
      events.push({
        id: `${tf}-EV-${sev.state}-${sev.neuron}-${p.time}`,
        timeframe: tf,
        time: p.time,
        timeIso: p.timeIso,
        dateKey: p.dateKey,
        price: p.close,
        type: evType,
        headline: `[${tf}] ${sev.state === 'START' ? 'INICIO' : sev.state === 'APPROVED' ? 'APROBÓ' : 'APAGÓ'} ${sev.neuron} ${arrow} @ ${p.close.toFixed(5)}`,
        detail: `${sev.detail} | Trend=${trendLabel} · Dir=${dirLabel}${microLabel ? ` · Micro=${microLabel}` : ''}${srCtx}`,
        lagCandles: null,
        trendLabel,
        dirLabel,
        microLabel,
      });
    }

    prevTrend = tCanon;
    prevDir = dCanon;
    prevMicro = mCanon;
  }

  const total = sortedPoints.length;
  const avgLagCandles = lagSamples.length > 0
    ? Number((lagSamples.reduce((a, b) => a + b, 0) / lagSamples.length).toFixed(1))
    : null;

  return {
    summary: {
      timeframe: tf,
      candlesCount: total,
      fromIso: total > 0 ? sortedPoints[0].timeIso : null,
      toIso: total > 0 ? sortedPoints[total - 1].timeIso : null,
      trendCounts,
      dirCounts,
      alignedCount,
      conflictCount,
      desfasadoSoloTrendCount,
      desfasadoSoloDirCount,
      bothNeutralCount,
      alignmentPct: total > 0 ? Number(((alignedCount / total) * 100).toFixed(1)) : 0,
      avgLagCandles,
      gapsCount: gaps.length,
      srReactionCount,
      srBreakCount,
      eventStartCount,
      eventApprovedCount,
      eventOffCount,
    },
    gaps,
    events,
  };
}

function buildDayMarkdown(day: PersistedTDDayFile): string {
  const s = day.summary;
  const lines: string[] = [
    `# SECCIÓN 24H TREND & DIRECCIÓN + S/R — ${day.dateKey} (NEXUS EURUSD)`,
    '',
    `- **Cobertura del día:** ${s.fromIso ?? 'N/A'} ➔ ${s.toIso ?? 'N/A'} · Total velas analizadas: **${s.totalCandles}**`,
    '',
    '## 1. Resumen por Temporalidad',
  ];

  for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
    const b = s.byTf[tf];
    lines.push(
      `- **${tf}:** ${b.candlesCount} velas (${b.fromIso?.slice(11, 16) ?? '?'}–${b.toIso?.slice(11, 16) ?? '?'} UTC) · Trend(ALC:${b.trendCounts.ALCISTA}, BAJ:${b.trendCounts.BAJISTA}, LAT:${b.trendCounts.LATERAL}) · Dir(BULL:${b.dirCounts.BULL}, BEAR:${b.dirCounts.BEAR}, NEU:${b.dirCounts.NEUTRAL}) · Alineados: **${b.alignedCount}** (${b.alignmentPct}%) · Conflictos: ${b.conflictCount} · S/R Reacciones: ${b.srReactionCount ?? 0} / Rupturas: ${b.srBreakCount ?? 0} · Eventos: ${b.eventStartCount ?? 0} ini / ${b.eventApprovedCount ?? 0} ok / ${b.eventOffCount ?? 0} off · Desfase medio: ${b.avgLagCandles != null ? `${b.avgLagCandles} velas` : 'N/A'} · Brechas: ${b.gapsCount}`,
    );
  }

  lines.push('', '## 2. Brechas / Horas Faltantes Detectadas');
  if (s.gaps.length === 0) {
    lines.push('- Sin brechas detectadas en las velas registradas de este día.');
  } else {
    for (const g of s.gaps) lines.push(`- ${g.text}`);
  }

  lines.push('', '## 3. Narración Cronológica (Trend, Dirección y Reacciones en Muros S/R)');
  const orderedEvents = [...day.narratorEvents].sort((a, b) => a.time - b.time);
  for (const ev of orderedEvents.slice(-300)) {
    lines.push(`- **[${ev.timeIso.slice(11, 19)} UTC] ${ev.headline}** — ${ev.detail}`);
  }

  lines.push('', '## 4. Registro Vela a Vela M5 / M15 / H1 (Últimas velas de cada marco)');
  for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
    const rows = day.candlesByTf[tf].slice(-48);
    lines.push('', `### ${tf} (${rows.length} velas mostradas de ${day.candlesByTf[tf].length})`);
    for (const r of rows) {
      const microTxt = r.micro ? ` | Micro=${r.micro.bias}[${r.micro.state ?? '?'}]` : '';
      const srTxt = r.srReactions && r.srReactions.length > 0 ? ` | S/R=${r.srReactions.map(x => x.text).join('; ')}` : '';
      const evTxt = r.strategyEvents && r.strategyEvents.length > 0 ? ` | EV=${r.strategyEvents.map(e => `${e.state}:${e.neuron}${dirArrow(e.direction)}`).join(',')}` : '';
      lines.push(
        `- ${r.timeIso.slice(11, 16)} | PX=${r.close.toFixed(5)} | Trend=${r.trend.direction}(${r.trend.phase ?? '-'}, ${r.trend.forceClass ?? '-'}, age=${r.trend.ageCandles ?? '-'}) | Dir=${r.direction.bias}(sc=${r.direction.score ?? '?'}, ADX=${r.direction.adx ?? '?'}, ER=${r.direction.er ?? '?'})${microTxt} | ${r.relation}${srTxt}${evTxt} [${r.source}]`,
      );
    }
  }

  return lines.join('\n');
}

function createEmptyTfSummary(tf: TDTimeframe): TDTfSummary {
  return {
    timeframe: tf,
    candlesCount: 0,
    fromIso: null,
    toIso: null,
    trendCounts: { ALCISTA: 0, BAJISTA: 0, LATERAL: 0 },
    dirCounts: { BULL: 0, BEAR: 0, NEUTRAL: 0 },
    alignedCount: 0,
    conflictCount: 0,
    desfasadoSoloTrendCount: 0,
    desfasadoSoloDirCount: 0,
    bothNeutralCount: 0,
    alignmentPct: 0,
    avgLagCandles: null,
    gapsCount: 0,
    srReactionCount: 0,
    srBreakCount: 0,
    eventStartCount: 0,
    eventApprovedCount: 0,
    eventOffCount: 0,
  };
}

export async function processTrendDirectionNarrator(
  panelStorageDir: string,
  c5MetaByTick: Map<string, { trace: any; timestamp: number; timestampIso: string }>,
  requestedDate?: string | null,
  tickStrategyByTick?: Map<string, TDTickStrategyInput>,
): Promise<TrendDirectionPayload> {
  const archiveDir = path.join(panelStorageDir, 'trend_direccion');
  const dailyDir = path.join(archiveDir, 'daily');
  const stateFile = path.join(archiveDir, 'trend_dir_state.json');
  const ohlcvFile = nexusPath('mercado_velas', 'ohlcv_store.json');

  let ohlcvMtimeMs = 0;
  try {
    if (fs.existsSync(ohlcvFile)) {
      ohlcvMtimeMs = fs.statSync(ohlcvFile).mtimeMs;
    }
  } catch {
    ohlcvMtimeMs = 0;
  }

  const stratCount = tickStrategyByTick ? tickStrategyByTick.size : 0;
  const quickKey = `v${CURRENT_STATE_VERSION}|${ohlcvMtimeMs}|${c5MetaByTick.size}|${stratCount}|${requestedDate || 'RECENT'}`;
  if (cachedPayload && cachedQuickKey === quickKey && fs.existsSync(stateFile)) {
    return cachedPayload;
  }

  // Cargar estado previo persistido
  let state: PersistedTDState = {
    version: CURRENT_STATE_VERSION,
    lastOhlcvMtimeMs: 0,
    lastLiveC5Count: 0,
    lastProcessedTimeByTf: { H1: 0, M15: 0, M5: 0 },
    candlesByTf: { H1: [], M15: [], M5: [] },
    narratorEvents: [],
    dailySummaries: {},
  };

  try {
    if (fs.existsSync(stateFile)) {
      const raw = await fs.promises.readFile(stateFile, 'utf8');
      if (raw && raw[0] !== '\0') {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.candlesByTf && parsed.dailySummaries) {
          state = parsed;
        }
      }
    }
  } catch {
    // Reconstruir limpio si archivo corrupto
  }

  const stateVersionMismatch = state.version !== CURRENT_STATE_VERSION;

  // Si se pide una fecha histórica específica guardada en daily/ (ya migrada a CURRENT_STATE_VERSION)
  if (requestedDate && requestedDate !== 'RECENT' && !stateVersionMismatch) {
    const reqJson = path.join(dailyDir, `trend_dir_${requestedDate}.json`);
    if (fs.existsSync(reqJson)) {
      try {
        const dayObj: PersistedTDDayFile = JSON.parse(await fs.promises.readFile(reqJson, 'utf8'));
        if (dayObj?.version === CURRENT_STATE_VERSION) {
          const allDaily = Object.values(state.dailySummaries).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
          return {
            updatedAt: Date.now(),
            archiveDir: dailyDir,
            availableDates: allDaily.map(d => d.dateKey),
            selectedDate: requestedDate,
            candlesByTf: dayObj.candlesByTf,
            narratorEvents: [...dayObj.narratorEvents].sort((a, b) => b.time - a.time).slice(0, 300),
            dailySummaries: allDaily.slice(0, 30),
            currentSection: dayObj.summary,
          };
        }
      } catch {
        // continuar con carga normal
      }
    }
  }

  const needRecompute =
    stateVersionMismatch ||
    state.candlesByTf.M5.length === 0 ||
    state.lastOhlcvMtimeMs !== ohlcvMtimeMs ||
    state.lastLiveC5Count !== c5MetaByTick.size ||
    (state.lastStratCount || 0) !== stratCount;

  if (needRecompute && fs.existsSync(ohlcvFile)) {
    try {
      const ohlcvRaw = JSON.parse(await fs.promises.readFile(ohlcvFile, 'utf8'));
      const liveByTf = extractLiveC5Snapshots(c5MetaByTick);

      const rawMap: Record<TDTimeframe, RawCandle[]> = {
        H1: normalizeOhlcvArray(ohlcvRaw?.['EURUSD:H1']),
        M15: normalizeOhlcvArray(ohlcvRaw?.['EURUSD:M15']),
        M5: normalizeOhlcvArray(ohlcvRaw?.['EURUSD:M5']),
      };

      const changedDates = new Set<string>();

      for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
        const allRaw = rawMap[tf];
        if (allRaw.length === 0) continue;

        const existingMap = new Map<number, TDCandleTrendDirPoint>();
        for (const p of state.candlesByTf[tf] || []) {
          existingMap.set(p.time, p);
        }

        const lastSavedTime = state.lastProcessedTimeByTf[tf] || 0;
        let firstDirtyIdx = -1;

        if (existingMap.size === 0 || stateVersionMismatch) {
          firstDirtyIdx = Math.max(0, allRaw.length - INITIAL_REPLAY_BARS[tf]);
        } else {
          // Recalcular desde cualquier barra >= última guardada (por vela abierta actualizada)
          // o cualquier barra que ahora tenga traza C5_LIVE nueva y antes fuera MOTOR_REPLAY
          for (let i = Math.max(0, allRaw.length - INITIAL_REPLAY_BARS[tf]); i < allRaw.length; i++) {
            const t = allRaw[i].time;
            const prev = existingMap.get(t);
            const liveEntry = liveByTf[tf].get(t);
            const hasNewLive = Boolean(liveEntry) && prev?.source !== 'C5_LIVE';
            const staleDiagFlag = Boolean(
              tf === 'H1' &&
              liveEntry?.direction &&
              liveEntry.direction.isDiagnosticOnly === false &&
              prev?.direction?.isDiagnosticOnly === true,
            );
            const missingSr = prev != null && prev.srOwnLevels === undefined;
            if (!prev || t >= lastSavedTime || hasNewLive || staleDiagFlag || missingSr || prev.close !== allRaw[i].close) {
              firstDirtyIdx = i;
              break;
            }
          }
        }

        if (firstDirtyIdx >= 0) {
          const computed = evaluateTimeframeCandles(tf, allRaw, firstDirtyIdx, liveByTf[tf]);
          for (const pt of computed) {
            existingMap.set(pt.time, pt);
            changedDates.add(pt.dateKey);
          }
          const merged = Array.from(existingMap.values()).sort((a, b) => a.time - b.time);
          state.candlesByTf[tf] = merged.slice(-MAX_STATE_BARS[tf]);
          state.lastProcessedTimeByTf[tf] = merged.length > 0 ? merged[merged.length - 1].time : 0;
        }
      }

      // Proyectar ciclo de vida de eventos (N-01..N-05) a M5, M15 y H1
      if (tickStrategyByTick && tickStrategyByTick.size > 0) {
        const eventsByM5Time = buildStrategyLifecycleByM5Time(state.candlesByTf.M5, tickStrategyByTick);
        if (eventsByM5Time.size > 0) {
          for (const tf of ['M5', 'M15', 'H1'] as TDTimeframe[]) {
            projectStrategyEventsToPoints(state.candlesByTf[tf], tf, eventsByM5Time);
            for (const pt of state.candlesByTf[tf]) {
              if (pt.strategyEvents && pt.strategyEvents.length > 0) changedDates.add(pt.dateKey);
            }
          }
        }
      }

      // Analizar narrador global y actualizar secciones de 24 horas en disco para fechas tocadas
      const allNarratorEvents: TDNarratorEvent[] = [];
      for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
        const res = analyzeTfNarratorAndStats(tf, state.candlesByTf[tf], state.candlesByTf);
        allNarratorEvents.push(...res.events);
      }
      state.narratorEvents = allNarratorEvents.sort((a, b) => b.time - a.time).slice(0, 600);

      // Agrupar por fecha (sección 24h) y persistir archivos daily/YYYY-MM-DD.{json,md}
      if (!fs.existsSync(dailyDir)) fs.mkdirSync(dailyDir, { recursive: true });

      const allDatesSet = new Set<string>(changedDates);
      for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
        for (const p of state.candlesByTf[tf]) allDatesSet.add(p.dateKey);
      }

      for (const dateKey of allDatesSet) {
        const dayJsonPath = path.join(dailyDir, `trend_dir_${dateKey}.json`);
        const dayMdPath = path.join(dailyDir, `trend_dir_${dateKey}.md`);

        // Leer archivo previo si existe para conservar barras previas y verificar versión
        const dayCandlesByTf: Record<TDTimeframe, TDCandleTrendDirPoint[]> = { H1: [], M15: [], M5: [] };
        let prevDayCandles: Record<TDTimeframe, TDCandleTrendDirPoint[]> | null = null;
        let prevDayVersion = 0;
        if (fs.existsSync(dayJsonPath)) {
          try {
            const prevDay = JSON.parse(await fs.promises.readFile(dayJsonPath, 'utf8'));
            if (prevDay?.candlesByTf) prevDayCandles = prevDay.candlesByTf;
            prevDayVersion = Number(prevDay?.version ?? 1);
          } catch {
            prevDayCandles = null;
          }
        }

        if (
          !changedDates.has(dateKey) &&
          prevDayVersion === CURRENT_STATE_VERSION &&
          fs.existsSync(dayJsonPath) &&
          state.dailySummaries[dateKey]
        ) {
          continue;
        }

        for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
          const map = new Map<number, TDCandleTrendDirPoint>();
          for (const oldPt of prevDayCandles?.[tf] || []) map.set(oldPt.time, oldPt);
          for (const curPt of state.candlesByTf[tf]) {
            if (curPt.dateKey === dateKey) map.set(curPt.time, curPt);
          }
          dayCandlesByTf[tf] = Array.from(map.values()).sort((a, b) => a.time - b.time);
        }

        const dayByTf: Record<TDTimeframe, TDTfSummary> = {
          H1: createEmptyTfSummary('H1'),
          M15: createEmptyTfSummary('M15'),
          M5: createEmptyTfSummary('M5'),
        };
        const dayGaps: TDGapInfo[] = [];
        const dayEvents: TDNarratorEvent[] = [];

        let minIso: string | null = null;
        let maxIso: string | null = null;
        let totalCandles = 0;

        for (const tf of ['H1', 'M15', 'M5'] as TDTimeframe[]) {
          const pts = dayCandlesByTf[tf];
          const analyzed = analyzeTfNarratorAndStats(tf, pts, dayCandlesByTf);
          dayByTf[tf] = analyzed.summary;
          dayGaps.push(...analyzed.gaps);
          dayEvents.push(...analyzed.events);
          totalCandles += pts.length;
          if (analyzed.summary.fromIso && (!minIso || analyzed.summary.fromIso < minIso)) minIso = analyzed.summary.fromIso;
          if (analyzed.summary.toIso && (!maxIso || analyzed.summary.toIso > maxIso)) maxIso = analyzed.summary.toIso;
        }

        const summary: TDDaySectionSummary = {
          dateKey,
          fromIso: minIso,
          toIso: maxIso,
          totalCandles,
          byTf: dayByTf,
          gaps: dayGaps.sort((a, b) => a.fromTime - b.fromTime),
          eventsCount: dayEvents.length,
          jsonPath: dayJsonPath,
          mdPath: dayMdPath,
        };

        const dayFileObj: PersistedTDDayFile = {
          version: CURRENT_STATE_VERSION,
          dateKey,
          summary,
          candlesByTf: dayCandlesByTf,
          narratorEvents: dayEvents.sort((a, b) => b.time - a.time),
        };

        state.dailySummaries[dateKey] = summary;
        await fs.promises.writeFile(dayJsonPath, JSON.stringify(dayFileObj, null, 2), 'utf8');
        await fs.promises.writeFile(dayMdPath, buildDayMarkdown(dayFileObj), 'utf8');
      }

      state.version = CURRENT_STATE_VERSION;
      state.lastOhlcvMtimeMs = ohlcvMtimeMs;
      state.lastLiveC5Count = c5MetaByTick.size;
      state.lastStratCount = stratCount;
      if (!fs.existsSync(archiveDir)) fs.mkdirSync(archiveDir, { recursive: true });
      await fs.promises.writeFile(stateFile, JSON.stringify(state), 'utf8');
    } catch {
      // Fail-silent
    }
  }

  const allDaily = Object.values(state.dailySummaries).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const payload: TrendDirectionPayload = {
    updatedAt: Date.now(),
    archiveDir: dailyDir,
    availableDates: allDaily.map(d => d.dateKey),
    selectedDate: 'RECENT',
    candlesByTf: {
      H1: state.candlesByTf.H1.slice(-MAX_VISIBLE_CHART_BARS.H1),
      M15: state.candlesByTf.M15.slice(-MAX_VISIBLE_CHART_BARS.M15),
      M5: state.candlesByTf.M5.slice(-MAX_VISIBLE_CHART_BARS.M5),
    },
    narratorEvents: state.narratorEvents.slice(0, 300),
    dailySummaries: allDaily.slice(0, 30),
    currentSection: allDaily[0] || null,
  };

  cachedQuickKey = quickKey;
  cachedPayload = payload;
  return payload;
}
