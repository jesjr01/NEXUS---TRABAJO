import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  Archive,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  ShieldAlert,
  Activity,
  Layers,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Search,
  Filter,
  Flame,
  Globe,
  Sparkles,
  Info,
  Brain,
  Copy,
  Check,
  ShieldCheck,
  GitCompare,
  Calendar,
  TrendingUp,
  TrendingDown
} from 'lucide-react';
import { TrendDirectionTab } from './TrendDirectionTab';
import type { TrendDirectionPayload } from '@/app/api/caja_negra/TrendDirectionNarrator';
import { K1OutcomePanel } from './K1OutcomePanel';
import type { K1OutcomeAnalysisPayload } from '@/app/api/caja_negra/K1OutcomeAnalyzer';
import type {
  PeriodScale,
  PeriodStatisticsPayload,
  PeriodoStatsSnapshot,
} from '@/app/api/caja_negra/PeriodPartitioner';
import { NarradorLateralTab } from './NarradorLateralTab';
import type { NarradorLateralDashboardPayload } from '@/app/api/caja_negra/NarradorLateralReader';

export interface WallSnapshot {
  ref: string;
  timeframe: 'M5' | 'M15' | 'H1';
  side: 'RESISTANCE' | 'SUPPORT';
  price: number;
  zoneLow: number;
  zoneHigh: number;
  distancePips: number;
  strength: number | null;
  status: string;
}

export interface TickForensicSnapshot {
  market: {
    currentPrice: number | null;
    atrPips: number | null;
    spreadPips: number | null;
    marketRegime: string | null;
    volatilityZ: number | null;
  };
  trends: {
    h1: {
      direction: string;
      strengthClass: string | null;
      exhaustionLevel: string | null;
      lateralSubtype: string | null;
    };
    m15: {
      direction: string;
      phase: string | null;
      forceScore: number | null;
      forceClass: string | null;
      ageCandles: number | null;
      exhausted: boolean | null;
    };
    m5: {
      direction: string;
      phase: string | null;
      forceScore: number | null;
      forceClass: string | null;
      ageCandles: number | null;
      exhausted: boolean | null;
    };
  };
  directions: {
    h1?: {
      direction: string;
      score: number | null;
      clear: boolean | null;
      strengthClass: string | null;
      strengthValue: number | null;
      persistenceClass: string | null;
      er: number | null;
      exhaustion: string | null;
    };
    m15: {
      direction: string;
      score: number | null;
      clear: boolean | null;
      strengthClass: string | null;
      strengthValue: number | null;
      persistenceClass: string | null;
      er: number | null;
      exhaustion: string | null;
    };
    m5: {
      direction: string;
      score: number | null;
      clear: boolean | null;
      strengthClass: string | null;
      strengthValue: number | null;
      persistenceClass: string | null;
      er: number | null;
      exhaustion: string | null;
    };
    micro: {
      direction: string;
      state: string | null;
      score: number | null;
      strengthScore: number | null;
      strengthClass: string | null;
      consistency: number | null;
      run: number | null;
      roc: number | null;
    } | null;
  };
  trigger: {
    impulseSide: string | null;
    forceState: string | null;
    entryForceScore: number | null;
    efficiencyRatio: number | null;
    continuationCapacity: number | null;
    isImpulseReady: boolean | null;
    remainingPotentialPips: number | null;
    projectedRunPips: number | null;
    microDirection: string | null;
    microForceScore: number | null;
    isTriggerConfirmed: boolean | null;
    alignmentRatio: number | null;
    timingScore: number | null;
    entryQualityScore: number | null;
    fakeoutProb: number | null;
    trapRisk: number | null;
  };
  walls: {
    above: WallSnapshot[];
    below: WallSnapshot[];
    h1: {
      nearestSupport: WallSnapshot | null;
      nearestResistance: WallSnapshot | null;
      supportDistPips: number | null;
      resistanceDistPips: number | null;
      corridorPips: number | null;
    };
  };
  ngeo05: {
    verdict: string;
    assessmentStatus: string | null;
    wallSelection: string | null;
    k1Action: string | null;
    firstWallRef: string | null;
    removedRefs: string[];
    reasonCodes: string[];
    firstWall: {
      ref: string | null;
      timeframe: string | null;
      distancePips: number | null;
      strength: number | null;
      zoneLow: number | null;
      zoneHigh: number | null;
    } | null;
    nextWall: {
      ref: string | null;
      timeframe: string | null;
      distancePips: number | null;
      strength: number | null;
      zoneLow: number | null;
      zoneHigh: number | null;
    } | null;
  } | null;
  strategyHighlights: {
    reversion: {
      status: string;
      direction: string | null;
      motivo: string | null;
      wallSide: string | null;
      zoneLower: number | null;
      zoneUpper: number | null;
      phase: string | null;
      confirmed: boolean | null;
      candlesTracked: number | null;
      clusterPhase: string | null;
      clusterDir: string | null;
      clusterZoneRef: string | null;
    } | null;
    ruptura: {
      status: string;
      direction: string | null;
      wallSide: string | null;
      zoneLow: number | null;
      zoneHigh: number | null;
      wallStrength: number | null;
      pressCount: number | null;
      breakCloses: number | null;
      failedBreaks: number | null;
      watchCandle: number | null;
      refSource: string | null;
    } | null;
    rebote: {
      status: string;
      direction: string | null;
      levelSide: string | null;
      levelPrice: number | null;
      zoneLower: number | null;
      zoneUpper: number | null;
      eventType: string | null;
      barsAgo: number | null;
      strength: number | null;
      displacementAtr: number | null;
      activeReboundsCount: number;
      activeLevels: Array<{
        eventId: string;
        type: string;
        price: number | null;
        status: string | null;
        barsAgo: number | null;
      }>;
    } | null;
    pullback: {
      status: string;
      direction: string | null;
      clusterPhase: string | null;
      clusterM15Phase: string | null;
      zoneRef: string | null;
    } | null;
  };
}

export interface ParsedBlackboxEvent {
  id: string;
  status: 'APROBADA' | 'RECHAZADA' | 'ERROR';
  decisionLayer: 'K1' | 'K2' | 'C7' | 'TOTAL';
  verdictLabel: string;
  timestamp: number;
  timestampIso: string;
  session: 'LONDRES' | 'OVERLAP_NY_LDN' | 'NUEVA_YORK' | 'ASIA_OTRO';
  symbol: string;
  style: string;
  action?: 'BUY' | 'SELL' | 'HOLD';
  conviction?: number | null;
  k1Status?: string;
  k2Status?: string;
  rejectCode?: string;
  rejectDetail?: string;
  finalStatus?: string;
  blockingBlock?: string;
  narrative?: string | null;
  marketRegime?: string;
  regimeConfidence?: number | null;
  volatilityZ?: number | null;
  atrPips?: number | null;
  approvalReason?: string;
  // Detalle Forense Integral (Capa 6 Neuronas, K1 Análisis, K1 Filtros y K2 Agrimensura)
  c6_neuronas?: any;
  c6_k1_analisis?: any;
  c6_k1_filtros?: any;
  c6_k2_agrimensura?: any;
  neuronas?: any;
  pilares?: any;
  tesis?: any;
  conveniencia?: any;
  k1Output?: any;
  k2Output?: any;
  forensic?: TickForensicSnapshot | null;
}

export interface BlackboxStats {
  totalEvaluated: number;
  totalApproved: number;
  totalRejected: number;
  approvalRate: number;
  rejectionRate: number;
  k1RejectionsCount: number;
  k2RejectionsCount: number;
  c7RejectionsCount: number;
  rejectionRanking: Array<{
    code: string;
    label: string;
    count: number;
    percentage: number;
    sampleDetail: string;
  }>;
  sessionBreakdown: Record<string, {
    total: number;
    approved: number;
    rejected: number;
    topRejectReason: string;
  }>;
  blockingBlocksRanking: Record<string, number>;
  lastUpdated: number;
}

type FilterType = 'ALL' | 'APROBADAS' | 'RECHAZOS_K1' | 'RECHAZOS_K2';
type DashboardTab = 'DECISIONS' | 'CLUSTERS' | 'APPROVED' | 'NGEO05' | 'TREND_DIR' | 'NARRADOR_LATERAL';
type ClusterFilterType = 'ALL' | 'PULLBACK' | 'REVERSION' | 'NEURON_REJECTED' | 'NEURON_SEEKING' | 'NEURON_APPROVED';
type NGeo05FilterType = 'ALL' | 'ROMPE' | 'NO_ROMPE' | 'H1' | 'M15' | 'K1_ACTIVE' | 'EXPOST_ALERTS' | 'MICRO_WARN';

interface NGeo05WallDetail {
  wallRef: string;
  wallType: string;
  timeframe: string;
  zoneLow: number;
  zoneHigh: number;
  currentPrice: number | null;
  distancePips: number | null;
  requiredClearancePips: number | null;
  wallDistanceAtr: number | null;
  strength: number | null;
  nativeStrengthClass: string | null;
  wallClass: string | null;
  confluenceTf: string[];
  confluenceRefs: string[];
  touches: number | null;
  rejections: number | null;
  observedRejection: boolean | null;
}

interface NGeo05NarratorEntry {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  dateKey: string;
  session: string;
  price: number | null;
  assessmentStatus: string;
  verdict: string;
  reasonCodes: string[];
  whyText: string;
  impulseClass: string | null;
  wallClass: string | null;
  isCriticalIntactHigherWall: boolean;
  removedRefs: string[];
  firstWall: NGeo05WallDetail | null;
  nextWall: NGeo05WallDetail | null;
  bridge: {
    wallSelectionForGeo: string | null;
    k1Action: string | null;
    selectedWallRef: string | null;
    selectedWallTimeframe: string | null;
    selectedWallDistancePips: number | null;
    geo01RealSpacePips: number | null;
    geo01GrossDistancePips: number | null;
    geo01IsFallback: boolean | null;
    k2Status: string | null;
    k2WallDistancePips: number | null;
    k2TpMinPips: number | null;
    k2TpMaxPips: number | null;
    k2SlMinPips: number | null;
    k2SlMaxPips: number | null;
    k2RecommendedRR: number | null;
    k2FinalTpPips: number | null;
    k2FinalSlPips: number | null;
    bridgeText: string;
  };
  triggerEvidence: {
    impulseSide: string | null;
    isImpulseReady: boolean | null;
    isTriggerConfirmed: boolean | null;
    forceState: string | null;
    entryForceScore: number | null;
    efficiencyRatio: number | null;
    continuationCapacity: number | null;
    exhaustionDetected: boolean | null;
    remainingPotentialPips: number | null;
    microDirection: string | null;
    microForceScore: number | null;
    microImpulsePips: number | null;
  };
  environment: {
    atrPips: number | null;
    wallDistanceAtr: number | null;
    marketRegime: string | null;
    volatilityZ: number | null;
    volatilityAnomaly: boolean | null;
    isVolumeConfirmation: boolean | null;
    volumeConfirmationAligned: boolean | null;
    isVolumeDivergence: boolean | null;
    churnDetected: boolean | null;
  };
  microSample: {
    category: 'CONJUNTO_A_FAVOR' | 'AVISO_FRENO_CONTRA_MURO' | 'MICRO_LISTA_TRIGGER_DEBIL' | 'SIN_DATO_MICRO';
    noteText: string;
    microDirection: string;
    microState: string | null;
    microScore: number | null;
    microStrengthClass: string | null;
    microStrengthScore: number | null;
    microConsistency: number | null;
    microRun: number | null;
    dir5m: string;
    dir5mScore: number | null;
    dir5mClear: boolean | null;
    dir5mEr: number | null;
    dir15m: string;
    dir15mScore: number | null;
    dir15mAdx: number | null;
  };
  exPost: {
    outcome: string;
    windowCandlesChecked: number;
    touchedWall: boolean;
    crossedFarEdge: boolean;
    maxFavorablePrice: number | null;
    maxAdversePrice: number | null;
    resolvedAtTick: string | null;
    summaryText: string;
  };
  verdictSummary: string | null;
}

interface NGeo05WallLedgerEntry {
  wallKey: string;
  wallRef: string;
  timeframe: string;
  wallType: string;
  zoneLow: number;
  zoneHigh: number;
  lastStrength: number | null;
  lastNativeClass: string | null;
  lastWallClass: string | null;
  timesFaced: number;
  rompeVerdicts: number;
  noRompeVerdicts: number;
  c4Touches: number | null;
  c4Rejections: number | null;
  observedBounces: number;
  observedBreaks: number;
  falseBreakouts: number;
  missedBreakouts: number;
  firstSeenIso: string;
  lastSeenIso: string;
  lastSeenTick: string;
  lastVerdict: string;
  lastDistancePips: number | null;
  lastMicroNote: string;
  lastDirectionsSummary: string;
}

interface NGeo05NarratorPayload {
  updatedAt: number;
  jsonPath: string;
  bitacoraPath: string;
  totalStoredEntries: number;
  visibleEntriesCount: number;
  summary: {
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
    criticalIntactHigherWallCount: number;
    microComparison: {
      conjuntoAFavor: { total: number; rompeConfirmada: number; falsaRuptura: number; noRompeAcertado: number; frenoFalso: number };
      avisoFrenoContraMuro: { total: number; rompeConfirmada: number; falsaRuptura: number; noRompeAcertado: number; frenoFalso: number };
      microListaTriggerDebil: { total: number; rompeConfirmada: number; falsaRuptura: number; noRompeAcertado: number; frenoFalso: number };
      sinDatoMicro: number;
    };
  };
  byDate: Array<{
    dateKey: string;
    total: number;
    rompe: number;
    noRompe: number;
    notAvailable: number;
    rompeConfirmada: number;
    falsaRuptura: number;
    noRompeAcertado: number;
    frenoFalso: number;
    sessions: Record<string, number>;
  }>;
  wallLedger: NGeo05WallLedgerEntry[];
  entries: NGeo05NarratorEntry[];
}
const PAGE_SIZE = 100;

function PaginationBar({
  totalItems,
  page,
  onPageChange,
  accent = 'indigo',
}: {
  totalItems: number;
  page: number;
  onPageChange: (p: number) => void;
  accent?: 'indigo' | 'cyan' | 'emerald';
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (totalItems === 0) return null;
  const start = (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(totalItems, page * PAGE_SIZE);
  const activeCls =
    accent === 'cyan'
      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-500/50'
      : accent === 'emerald'
      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50'
      : 'bg-indigo-500/25 text-indigo-200 border-indigo-500/50';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-white/5 bg-white/[0.01] text-xs font-mono">
      <span className="text-slate-400">
        Mostrando <strong className="text-white">{start}–{end}</strong> de <strong className="text-white">{totalItems}</strong> señales (100 por hoja)
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <button
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-2.5 py-1 rounded border border-white/10 bg-black/40 text-slate-300 disabled:opacity-40 hover:bg-white/5"
        >
          Anterior
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`px-2.5 py-1 rounded border transition-colors ${
              p === page ? activeCls : 'border-white/10 bg-black/40 text-slate-400 hover:text-white'
            }`}
          >
            Hoja {p}
          </button>
        ))}
        <button
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-2.5 py-1 rounded border border-white/10 bg-black/40 text-slate-300 disabled:opacity-40 hover:bg-white/5"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}

export interface LiveNeuronStatus {
  id: string;
  label: string;
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE' | 'UNKNOWN';
  direction: string;
  verdict: string;
  waitingFor: string[];
  reason: string | null;
}

export interface LiveCycleStatus {
  tickKey: string;
  timestampIso: string;
  symbol: string;
  style: string;
  currentPrice: number | null;
  timeframes: {
    h1: string;
    m15: string;
    m5: string;
  };
  neurons: LiveNeuronStatus[];
  forensic?: TickForensicSnapshot | null;
}

function dirBadgeClasses(val: string | null | undefined): string {
  const v = (val || '').toUpperCase();
  if (v === 'ALCISTA' || v === 'BULL' || v === 'BUY' || v === 'BULLISH') {
    return 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300';
  }
  if (v === 'BAJISTA' || v === 'BEAR' || v === 'SELL' || v === 'BEARISH') {
    return 'bg-rose-950/60 border-rose-500/40 text-rose-300';
  }
  return 'bg-amber-950/40 border-amber-500/30 text-amber-300';
}

function formatForensicText(tickId: string, f: TickForensicSnapshot): string {
  const lines = [
    `TICK: ${tickId} | PX: ${f.market.currentPrice ?? 'N/A'} | ATR: ${f.market.atrPips ?? '?'}p | Spread: ${f.market.spreadPips ?? '?'}p | Regime: ${f.market.marketRegime ?? '?'} (z=${f.market.volatilityZ ?? '?'})`,
    `TREND -> H1:${f.trends.h1.direction}(${f.trends.h1.strengthClass ?? '?'}) | M15:${f.trends.m15.direction}(${f.trends.m15.phase ?? '?'}/${f.trends.m15.forceClass ?? '?'}:${f.trends.m15.forceScore ?? '?'}) | M5:${f.trends.m5.direction}(${f.trends.m5.phase ?? '?'}/${f.trends.m5.forceClass ?? '?'}:${f.trends.m5.forceScore ?? '?'})`,
    `DIRECTION -> ${f.directions.h1 ? `H1:${f.directions.h1.direction}(sc=${f.directions.h1.score ?? '?'},str=${f.directions.h1.strengthClass ?? '?'},ER=${f.directions.h1.er ?? '?'}) | ` : ''}M15:${f.directions.m15.direction}(sc=${f.directions.m15.score ?? '?'},str=${f.directions.m15.strengthClass ?? '?'},ER=${f.directions.m15.er ?? '?'}) | M5:${f.directions.m5.direction}(sc=${f.directions.m5.score ?? '?'},str=${f.directions.m5.strengthClass ?? '?'},ER=${f.directions.m5.er ?? '?'}) | MICRO:${f.directions.micro ? `${f.directions.micro.direction}[${f.directions.micro.state}](sc=${f.directions.micro.score},str=${f.directions.micro.strengthClass})` : 'N/A'}`,
    `TRIGGER -> side=${f.trigger.impulseSide ?? '?'} state=${f.trigger.forceState ?? '?'} force=${f.trigger.entryForceScore ?? '?'} impReady=${f.trigger.isImpulseReady} trigConf=${f.trigger.isTriggerConfirmed}(${f.trigger.microDirection ?? '?'}:${f.trigger.microForceScore ?? '?'}) remPips=${f.trigger.remainingPotentialPips ?? '?'} proj=${f.trigger.projectedRunPips ?? '?'}`,
    `MUROS SUP(3) -> ${f.walls.above.map(w => `${w.timeframe}:${w.price}(+${w.distancePips}p,f=${w.strength ?? '?'})`).join(' | ') || 'NINGUNO'}`,
    `MUROS INF(3) -> ${f.walls.below.map(w => `${w.timeframe}:${w.price}(-${w.distancePips}p,f=${w.strength ?? '?'})`).join(' | ') || 'NINGUNO'}`,
    `H1 CORREDOR -> Sup=${f.walls.h1.nearestSupport?.price ?? 'N/A'}(${f.walls.h1.supportDistPips ?? '?'}p) | Res=${f.walls.h1.nearestResistance?.price ?? 'N/A'}(${f.walls.h1.resistanceDistPips ?? '?'}p) | Distancia total=${f.walls.h1.corridorPips ?? '?'}p`,
    `N-GEO-05 -> ${f.ngeo05 ? `${f.ngeo05.verdict} sel=${f.ngeo05.wallSelection} fw=${f.ngeo05.firstWall?.timeframe ?? '?'}:${f.ngeo05.firstWall?.ref ?? 'null'}(${f.ngeo05.firstWall?.distancePips ?? '?'}p) nw=${f.ngeo05.nextWall?.ref ?? 'null'} removed=[${f.ngeo05.removedRefs.join(',')}]` : 'SIN DATO'}`,
  ];
  return lines.join('\n');
}

function ForensicRadarPanel({
  forensic,
  compact = false,
}: {
  forensic: TickForensicSnapshot;
  compact?: boolean;
}) {
  const { market, trends, directions, trigger, walls, ngeo05, strategyHighlights } = forensic;

  return (
    <div className="space-y-3">
      {/* Contexto de Mercado Operativo */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono bg-black/40 px-3 py-2 rounded-lg border border-white/5">
        <span className="text-slate-400">Precio: <strong className="text-white">{market.currentPrice != null ? market.currentPrice.toFixed(5) : 'N/A'}</strong></span>
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">ATR: <strong className="text-cyan-300">{market.atrPips != null ? `${market.atrPips}p` : 'N/A'}</strong></span>
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">Spread: <strong className="text-slate-200">{market.spreadPips != null ? `${market.spreadPips}p` : 'N/A'}</strong></span>
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">Régimen: <strong className="text-indigo-300">{market.marketRegime || 'N/A'}</strong></span>
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">Vol Z: <strong className="text-amber-300">{market.volatilityZ != null ? market.volatilityZ : 'N/A'}</strong></span>
      </div>

      {/* Grid Principal: Tendencia + Dirección + Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        {/* 1. Tendencia 1H / 15M / 5M con fuerza */}
        <div className="p-2.5 rounded-lg border border-white/10 bg-black/35 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Tendencia Geométrica (1H · 15M · 5M)
          </div>
          <div className="space-y-1 text-[11px] font-mono">
            <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(trends.h1.direction)}`}>
              <span><strong>H1:</strong> {trends.h1.direction}</span>
              <span className="text-[10px] opacity-90">Fuerza: {trends.h1.strengthClass || 'N/A'} · Agot: {trends.h1.exhaustionLevel || 'N/A'}</span>
            </div>
            <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(trends.m15.direction)}`}>
              <span><strong>M15:</strong> {trends.m15.direction} {trends.m15.phase ? `(${trends.m15.phase})` : ''}</span>
              <span className="text-[10px] opacity-90">{trends.m15.forceClass || 'N/A'}{trends.m15.forceScore != null ? ` (${trends.m15.forceScore})` : ''}</span>
            </div>
            <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(trends.m5.direction)}`}>
              <span><strong>M5:</strong> {trends.m5.direction} {trends.m5.phase ? `(${trends.m5.phase})` : ''}</span>
              <span className="text-[10px] opacity-90">{trends.m5.forceClass || 'N/A'}{trends.m5.forceScore != null ? ` (${trends.m5.forceScore})` : ''}{trends.m5.ageCandles != null ? ` · ${trends.m5.ageCandles}v` : ''}</span>
            </div>
          </div>
        </div>

        {/* 2. Dirección 1H / 15M / 5M / Micro con fuerza */}
        <div className="p-2.5 rounded-lg border border-cyan-500/20 bg-cyan-950/10 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
            Dirección Actual (1H · 15M · 5M · Micro)
          </div>
          <div className="space-y-1 text-[11px] font-mono">
            {directions.h1 && (
              <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(directions.h1.direction)}`}>
                <span><strong>1H:</strong> {directions.h1.direction}{directions.h1.clear ? ' ✓' : ''}</span>
                <span className="text-[10px] opacity-90">
                  {directions.h1.strengthClass || 'N/A'}{directions.h1.score != null ? ` · sc:${directions.h1.score}` : ''}{directions.h1.er != null ? ` · ER:${directions.h1.er}` : ''}
                </span>
              </div>
            )}
            <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(directions.m15.direction)}`}>
              <span><strong>15M:</strong> {directions.m15.direction}{directions.m15.clear ? ' ✓' : ''}</span>
              <span className="text-[10px] opacity-90">
                {directions.m15.strengthClass || 'N/A'}{directions.m15.score != null ? ` · sc:${directions.m15.score}` : ''}{directions.m15.er != null ? ` · ER:${directions.m15.er}` : ''}
              </span>
            </div>
            <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(directions.m5.direction)}`}>
              <span><strong>5M:</strong> {directions.m5.direction}{directions.m5.clear ? ' ✓' : ''}</span>
              <span className="text-[10px] opacity-90">
                {directions.m5.strengthClass || 'N/A'}{directions.m5.score != null ? ` · sc:${directions.m5.score}` : ''}{directions.m5.er != null ? ` · ER:${directions.m5.er}` : ''}
              </span>
            </div>
            {directions.micro ? (
              <div className={`px-2 py-1 rounded border flex items-center justify-between ${dirBadgeClasses(directions.micro.direction)}`}>
                <span><strong>Micro:</strong> {directions.micro.direction} ({directions.micro.state || '?'})</span>
                <span className="text-[10px] opacity-90">
                  {directions.micro.strengthClass || 'N/A'}{directions.micro.score != null ? ` · sc:${directions.micro.score}` : ''}{directions.micro.run != null ? ` · r:${directions.micro.run}` : ''}
                </span>
              </div>
            ) : (
              <div className="px-2 py-1 rounded border border-white/10 bg-black/30 text-slate-500 text-[10px]">
                Micro M5: pendiente de nuevo ciclo C5
              </div>
            )}
          </div>
        </div>

        {/* 3. Trigger Actual */}
        <div className="p-2.5 rounded-lg border border-indigo-500/20 bg-indigo-950/10 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 flex items-center justify-between">
            <span>Trigger Actual (M5)</span>
            <span className={`px-1.5 py-0.5 rounded text-[9px] border ${trigger.isTriggerConfirmed || trigger.isImpulseReady ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-800 border-white/10 text-slate-400'}`}>
              {trigger.isImpulseReady ? 'IMPULSE READY' : trigger.isTriggerConfirmed ? 'TRIGGER CONF' : 'SIN GATILLO'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              Impulso: <strong className="text-white">{trigger.impulseSide || 'N/A'}</strong> ({trigger.entryForceScore ?? '?'})
            </div>
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              Estado: <strong className="text-cyan-300">{trigger.forceState || 'N/A'}</strong>
            </div>
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              Micro: <strong className="text-white">{trigger.microDirection || 'N/A'}</strong> ({trigger.microForceScore ?? '?'})
            </div>
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              Potencial: <strong className="text-amber-300">{trigger.remainingPotentialPips ?? '?'}p</strong> / {trigger.projectedRunPips ?? '?'}p
            </div>
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              ER / Timing: <strong className="text-slate-200">{trigger.efficiencyRatio ?? '?'}</strong> / <strong>{trigger.timingScore ?? '?'}</strong>
            </div>
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5">
              Fake / Trap: <strong className="text-rose-300">{trigger.fakeoutProb ?? '?'}</strong> / <strong>{trigger.trapRisk ?? '?'}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Mapa Visual de Muros Cercanos (3 arriba + Precio + 3 abajo) + Bloque H1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        <div className="lg:col-span-2 p-2.5 rounded-lg border border-white/10 bg-black/35 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Muros Cercanos al Precio (3 Superiores / Precio / 3 Inferiores)</span>
            <span className="font-mono text-white">PX: {market.currentPrice != null ? market.currentPrice.toFixed(5) : 'N/A'}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] font-mono">
            {/* Resistencias arriba */}
            <div className="space-y-1">
              <div className="text-rose-300/90 uppercase font-semibold">▲ 3 Resistencias Superiores</div>
              {walls.above.length === 0 ? (
                <div className="text-slate-500 bg-black/30 px-2 py-1 rounded border border-white/5">Sin resistencias activas arriba</div>
              ) : (
                walls.above.map((w, i) => (
                  <div key={w.ref + i} className="bg-rose-950/20 border border-rose-500/25 px-2 py-1 rounded flex items-center justify-between gap-2">
                    <span className="truncate text-rose-200">
                      <strong className="text-rose-300">[{w.timeframe}]</strong> {w.price.toFixed(5)} <span className="text-slate-400">({w.zoneLow.toFixed(5)}–{w.zoneHigh.toFixed(5)})</span>
                    </span>
                    <span className="shrink-0 text-amber-300">+{w.distancePips}p · f:{w.strength ?? '?'}</span>
                  </div>
                ))
              )}
            </div>
            {/* Soportes abajo */}
            <div className="space-y-1">
              <div className="text-emerald-300/90 uppercase font-semibold">▼ 3 Soportes Inferiores</div>
              {walls.below.length === 0 ? (
                <div className="text-slate-500 bg-black/30 px-2 py-1 rounded border border-white/5">Sin soportes activos abajo</div>
              ) : (
                walls.below.map((w, i) => (
                  <div key={w.ref + i} className="bg-emerald-950/20 border border-emerald-500/25 px-2 py-1 rounded flex items-center justify-between gap-2">
                    <span className="truncate text-emerald-200">
                      <strong className="text-emerald-300">[{w.timeframe}]</strong> {w.price.toFixed(5)} <span className="text-slate-400">({w.zoneLow.toFixed(5)}–{w.zoneHigh.toFixed(5)})</span>
                    </span>
                    <span className="shrink-0 text-amber-300">-{w.distancePips}p · f:{w.strength ?? '?'}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Corredor H1 + N-GEO-05 */}
        <div className="p-2.5 rounded-lg border border-purple-500/20 bg-purple-950/10 space-y-1.5 text-[10px] font-mono">
          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
            Muros 1H y Selector N-GEO-05
          </div>
          <div className="bg-black/35 px-2 py-1.5 rounded border border-white/5 space-y-0.5">
            <div className="flex justify-between">
              <span className="text-rose-300">Res H1:</span>
              <span className="text-white">{walls.h1.nearestResistance ? `${walls.h1.nearestResistance.price.toFixed(5)} (+${walls.h1.resistanceDistPips ?? '?'}p)` : 'Sin muro arriba'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-300">Sup H1:</span>
              <span className="text-white">{walls.h1.nearestSupport ? `${walls.h1.nearestSupport.price.toFixed(5)} (-${walls.h1.supportDistPips ?? '?'}p)` : 'Sin muro abajo'}</span>
            </div>
            <div className="flex justify-between border-t border-white/5 pt-0.5 mt-0.5">
              <span className="text-slate-400">Distancia Sup↔Res 1H:</span>
              <strong className="text-cyan-300">{walls.h1.corridorPips != null ? `${walls.h1.corridorPips} pips` : 'N/A'}</strong>
            </div>
          </div>

          {ngeo05 ? (
            <div className="bg-black/35 px-2 py-1.5 rounded border border-purple-500/25 space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="text-purple-300 font-bold">N-GEO-05: {ngeo05.verdict}</span>
                <span className="text-slate-400">{ngeo05.wallSelection || 'N/A'}</span>
              </div>
              <div className="text-slate-300 truncate" title={ngeo05.firstWall?.ref || ''}>
                M1: {ngeo05.firstWall ? `[${ngeo05.firstWall.timeframe}] ${ngeo05.firstWall.ref} (${ngeo05.firstWall.distancePips ?? '?'}p)` : 'null'}
              </div>
              <div className="text-slate-400 truncate" title={ngeo05.nextWall?.ref || ''}>
                M2: {ngeo05.nextWall ? `[${ngeo05.nextWall.timeframe}] ${ngeo05.nextWall.ref} (${ngeo05.nextWall.distancePips ?? '?'}p)` : 'null'}
              </div>
              {ngeo05.removedRefs.length > 0 && (
                <div className="text-amber-300 truncate" title={ngeo05.removedRefs.join(', ')}>
                  Rotos/Descartados: {ngeo05.removedRefs.join(', ')}
                </div>
              )}
              {ngeo05.reasonCodes.length > 0 && (
                <div className="text-slate-400 truncate">Motivos: {ngeo05.reasonCodes.join(', ')}</div>
              )}
            </div>
          ) : (
            <div className="bg-black/30 px-2 py-1 rounded border border-white/5 text-slate-500">
              Sin rastro N-GEO-05 para este tick
            </div>
          )}
        </div>
      </div>

      {/* Hitos de Eventos Especiales (solo en vista detallada o cuando hay actividad relevante) */}
      {!compact && (strategyHighlights.reversion || strategyHighlights.ruptura || strategyHighlights.rebote) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[10px] font-mono">
          {strategyHighlights.reversion && (
            <div className="p-2 rounded-lg border border-cyan-500/20 bg-black/35 space-y-0.5">
              <div className="text-cyan-300 font-bold uppercase">02 Reversión — Muro / Evento</div>
              <div>Estado: <strong className="text-white">{strategyHighlights.reversion.status}</strong> {strategyHighlights.reversion.direction ? `(${strategyHighlights.reversion.direction})` : ''}</div>
              {strategyHighlights.reversion.wallSide && (
                <div>Muro roto: <strong className="text-amber-300">{strategyHighlights.reversion.wallSide}</strong> [{strategyHighlights.reversion.zoneLower ?? '?'}–{strategyHighlights.reversion.zoneUpper ?? '?'}]</div>
              )}
              {strategyHighlights.reversion.clusterPhase && (
                <div className="text-slate-400">Clúster: {strategyHighlights.reversion.clusterPhase} ({strategyHighlights.reversion.clusterDir}) · {strategyHighlights.reversion.clusterZoneRef || 'sin ref'}</div>
              )}
            </div>
          )}
          {strategyHighlights.ruptura && (
            <div className="p-2 rounded-lg border border-amber-500/20 bg-black/35 space-y-0.5">
              <div className="text-amber-300 font-bold uppercase">05 Ruptura — Resistencia/Soporte</div>
              <div>Estado: <strong className="text-white">{strategyHighlights.ruptura.status}</strong> {strategyHighlights.ruptura.direction ? `(${strategyHighlights.ruptura.direction})` : ''}</div>
              {strategyHighlights.ruptura.wallSide && (
                <div>Muro: <strong className="text-amber-200">{strategyHighlights.ruptura.wallSide}</strong> [{strategyHighlights.ruptura.zoneLow ?? '?'}–{strategyHighlights.ruptura.zoneHigh ?? '?'}] (f:{strategyHighlights.ruptura.wallStrength ?? '?'})</div>
              )}
              {strategyHighlights.ruptura.pressCount != null && (
                <div className="text-slate-400">Presiones: {strategyHighlights.ruptura.pressCount} · Cierres: {strategyHighlights.ruptura.breakCloses ?? 0} · Fallos: {strategyHighlights.ruptura.failedBreaks ?? 0}</div>
              )}
            </div>
          )}
          {strategyHighlights.rebote && (
            <div className="p-2 rounded-lg border border-emerald-500/20 bg-black/35 space-y-0.5">
              <div className="text-emerald-300 font-bold uppercase">04 Rebote — Memoria de Rebotes</div>
              <div>Estado: <strong className="text-white">{strategyHighlights.rebote.status}</strong> · Activos: <strong className="text-cyan-300">{strategyHighlights.rebote.activeReboundsCount}</strong></div>
              {strategyHighlights.rebote.levelPrice != null && (
                <div>Nivel rebote: <strong className="text-emerald-300">{strategyHighlights.rebote.levelSide} {strategyHighlights.rebote.levelPrice}</strong> (hace {strategyHighlights.rebote.barsAgo ?? '?'}v · {strategyHighlights.rebote.displacementAtr ?? '?'} ATR)</div>
              )}
              {strategyHighlights.rebote.activeLevels.length > 0 && (
                <div className="text-slate-400 truncate" title={strategyHighlights.rebote.activeLevels.map(l => `${l.type}@${l.price}(${l.barsAgo}v)`).join(' | ')}>
                  Zonas: {strategyHighlights.rebote.activeLevels.map(l => `${l.price ?? '?'}(${l.barsAgo ?? '?'}v)`).join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface ClusterSideSummary {
  totalClusterEvents: number;
  m5ActionableCount: number;
  uniqueEvents: number;
  uniqueSeekingEvents: number;
  uniqueApprovedEvents: number;
  neuronApproved: number;
  neuronSeeking: number;
  neuronRejected: number;
  finalApproved: number;
  partnerStats?: {
    id: string;
    approved: number;
    seeking: number;
    rejected: number;
  };
  byPhase: Record<string, number>;
  topNeuronReasons: Array<{ reason: string; count: number }>;
}

export interface ClusterAuditTicket {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  session: 'LONDRES' | 'OVERLAP_NY_LDN' | 'NUEVA_YORK' | 'ASIA_OTRO';
  symbol: string;
  style: string;
  currentPrice: number | null;
  clusterType: 'PULLBACK' | 'REVERSION' | 'AMBOS';
  pullback: {
    eventId: string;
    phase: string;
    m15Phase: string;
    direction: string;
    status: string;
    zoneRef: string;
  } | null;
  reversion: {
    eventId: string;
    phase: string;
    m15Phase: string;
    direction: string;
    zoneType: string;
    zoneRef: string;
    status: string;
  } | null;
  neuronPullback: {
    status: string;
    verdict: string;
    reason: string;
    implications: string[];
    checks: any[];
  } | null;
  neuronRuptura: {
    status: string;
    verdict: string;
    reason: string;
    implications: string[];
    checks: any[];
  } | null;
  neuronReversion: {
    status: string;
    verdict: string;
    reason: string;
    implications: string[];
    checks: any[];
  } | null;
  neuronRebote: {
    status: string;
    verdict: string;
    reason: string;
    implications: string[];
    checks: any[];
  } | null;
  finalVerdict: {
    status: string;
    decisionLayer: string;
    action: string;
    rejectCode: string | null;
    rejectDetail: string | null;
  } | null;
}

export interface PairAlignmentCounter {
  label: string;
  totalComparable: number;
  alignedDirectional: number;
  bothNeutral: number;
  conflicts: number;
  confirmedAligned?: number;
  currentStreak: number;
  lastRelation: string;
}

export interface PillarCounters {
  totalCyclesTracked: number;
  triggerVsMicro: PairAlignmentCounter;
  h1TrendVsDir?: PairAlignmentCounter;
  m15TrendVsDir: PairAlignmentCounter;
  m5TrendVsDir: PairAlignmentCounter;
}

export interface ActiveStateSpan {
  key: string;
  label: string;
  currentValue: string;
  startedTick: string;
  startedIso: string;
  startedPrice: number | null;
  cyclesActive: number;
}

export interface NarratorCycleEntry {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  price: number | null;
  hasTransition: boolean;
  triggerMicroAligned: boolean;
  headline: string;
  changes: string[];
  continuations: string[];
  snapshot: {
    h1Trend: string;
    m15Trend: string;
    m5Trend: string;
    h1Dir?: string;
    m15Dir: string;
    m5Dir: string;
    microDir: string;
    microState: string | null;
    triggerDir: string;
    triggerConfirmed: boolean;
    activeNeurons: string[];
    ngeo05: string | null;
    verdict: string | null;
  };
}

export interface ForensicNarratorPayload {
  updatedAt: number;
  documentPath: string;
  counters: PillarCounters;
  activeSpans: Record<string, ActiveStateSpan>;
  entries: NarratorCycleEntry[];
}

export interface ClusterAuditPayload {
  totalC5Ticks: number;
  pullback: ClusterSideSummary;
  reversion: ClusterSideSummary;
  events: ClusterAuditTicket[];
}

export function BlackboxDashboard() {
  const [events, setEvents] = useState<ParsedBlackboxEvent[]>([]);
  const [approvedEvents, setApprovedEvents] = useState<ParsedBlackboxEvent[]>([]);
  const [stats, setStats] = useState<BlackboxStats | null>(null);
  const [clusterAudit, setClusterAudit] = useState<ClusterAuditPayload | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveCycleStatus | null>(null);
  const [narrator, setNarrator] = useState<ForensicNarratorPayload | null>(null);
  const [narratorFilter, setNarratorFilter] = useState<'ALL' | 'TRANSITIONS' | 'TRIGGER_MICRO'>('ALL');
  const [narratorCopied, setNarratorCopied] = useState(false);
  const [ngeo05Narrator, setNGeo05Narrator] = useState<NGeo05NarratorPayload | null>(null);
  const [ngeoFilter, setNGeoFilter] = useState<NGeo05FilterType>('ALL');
  const [ngeoSearch, setNGeoSearch] = useState('');
  const [ngeoCopied, setNGeoCopied] = useState(false);
  const [trendDirection, setTrendDirection] = useState<TrendDirectionPayload | null>(null);
  const [k1OutcomeAnalysis, setK1OutcomeAnalysis] = useState<K1OutcomeAnalysisPayload | null>(null);
  const [periodStatistics, setPeriodStatistics] = useState<PeriodStatisticsPayload | null>(null);
  const [periodScale, setPeriodScale] = useState<PeriodScale>('weekly');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('CURRENT');
  const [historicalPeriodSnap, setHistoricalPeriodSnap] = useState<PeriodoStatsSnapshot | null>(null);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [tdDate, setTdDate] = useState<string>('RECENT');
  const [tdLoading, setTdLoading] = useState(false);
  const tdDateRef = useRef<string>('RECENT');
  const [narradorLateral, setNarradorLateral] = useState<NarradorLateralDashboardPayload | null>(null);
  const [latEpisodeId, setLatEpisodeId] = useState<string>('ACTIVE');
  const [latDate, setLatDate] = useState<string>('');
  const [latLoading, setLatLoading] = useState(false);
  const latEpisodeIdRef = useRef<string>('ACTIVE');
  const latDateRef = useRef<string>('');
  const [activeTab, setActiveTab] = useState<DashboardTab>('DECISIONS');
  const [trendTabMounted, setTrendTabMounted] = useState(false);
  const [decisionsPage, setDecisionsPage] = useState(1);
  const [clustersPage, setClustersPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const [clusterFilter, setClusterFilter] = useState<ClusterFilterType>('ALL');
  const [clusterSearch, setClusterSearch] = useState('');
  const [expandedClusterTick, setExpandedClusterTick] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [selectedSession, setSelectedSession] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyForensic = (tickId: string, forensic: TickForensicSnapshot | null | undefined) => {
    if (!forensic || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(formatForensicText(tickId, forensic)).then(() => {
      setCopiedId(tickId);
      setTimeout(() => setCopiedId(prev => prev === tickId ? null : prev), 2000);
    }).catch(() => {});
  };

  useEffect(() => {
    setLoading(true);

    // Carga inicial rápida vía JSON
    fetch('/api/caja_negra?format=json')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setEvents(data.recentEvents || []);
          setApprovedEvents(data.approvedEvents || []);
          setStats(data.stats || null);
          if (data.clusterAudit) setClusterAudit(data.clusterAudit);
          if (data.liveStatus) setLiveStatus(data.liveStatus);
          if (data.narrator) setNarrator(data.narrator);
          if (data.ngeo05Narrator) setNGeo05Narrator(data.ngeo05Narrator);
          if (data.trendDirection && tdDateRef.current === 'RECENT') setTrendDirection(data.trendDirection);
          if (data.k1OutcomeAnalysis) setK1OutcomeAnalysis(data.k1OutcomeAnalysis);
          if (data.periodStatistics) setPeriodStatistics(data.periodStatistics);
          if (data.narradorLateral && latEpisodeIdRef.current === 'ACTIVE' && !latDateRef.current) {
            setNarradorLateral(data.narradorLateral);
          }
          setLoading(false);
        }
      })
      .catch(() => {
        // Fallback al SSE
      });

    // Conexión Pasiva SSE (tiempo real continuo)
    const eventSource = new EventSource('/api/caja_negra');

    eventSource.onmessage = (event) => {
      try {
        const json = JSON.parse(event.data);
        if (json.success) {
          setEvents(json.recentEvents || []);
          setApprovedEvents(json.approvedEvents || []);
          setStats(json.stats || null);
          if (json.clusterAudit) setClusterAudit(json.clusterAudit);
          if (json.liveStatus) setLiveStatus(json.liveStatus);
          if (json.narrator) setNarrator(json.narrator);
          if (json.ngeo05Narrator) setNGeo05Narrator(json.ngeo05Narrator);
          if (json.trendDirection && tdDateRef.current === 'RECENT') setTrendDirection(json.trendDirection);
          if (json.k1OutcomeAnalysis) setK1OutcomeAnalysis(json.k1OutcomeAnalysis);
          if (json.periodStatistics) setPeriodStatistics(json.periodStatistics);
          if (json.narradorLateral && latEpisodeIdRef.current === 'ACTIVE' && !latDateRef.current) {
            setNarradorLateral(json.narradorLateral);
          }
          setLoading(false);
        }
      } catch (e) {
        console.error('Error procesando SSE Caja Negra:', e);
      }
    };

    eventSource.onerror = () => {
      setLoading(false);
    };

    return () => {
      eventSource.close();
    };
  }, []);

  const formatDate = (ts: number) => {
    if (!ts) return 'N/A';
    const date = new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + 
           ' (' + date.toLocaleDateString([], { day: '2-digit', month: 'short' }) + ')';
  };

  const filteredEvents = useMemo(() => {
    return events.filter(item => {
      if (filter === 'APROBADAS' && item.status !== 'APROBADA') return false;
      if (filter === 'RECHAZOS_K1' && item.decisionLayer !== 'K1') return false;
      if (filter === 'RECHAZOS_K2' && item.decisionLayer !== 'K2') return false;
      if (selectedSession !== 'ALL' && item.session !== selectedSession) return false;

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchSymbol = item.symbol.toLowerCase().includes(q);
        const matchCode = (item.rejectCode || '').toLowerCase().includes(q);
        const matchDetail = (item.rejectDetail || '').toLowerCase().includes(q);
        const matchNarrative = (item.narrative || '').toLowerCase().includes(q);
        const matchId = item.id.toLowerCase().includes(q);
        const matchVerdict = (item.verdictLabel || '').toLowerCase().includes(q);
        if (!matchSymbol && !matchCode && !matchDetail && !matchNarrative && !matchId && !matchVerdict) {
          return false;
        }
      }
      return true;
    });
  }, [events, filter, selectedSession, searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedId(prev => prev === id ? null : id);
  };

  const filteredClusterEvents = useMemo(() => {
    const list = clusterAudit?.events || [];
    return list.filter(ev => {
      if (clusterFilter === 'PULLBACK' && ev.clusterType === 'REVERSION') return false;
      if (clusterFilter === 'REVERSION' && ev.clusterType === 'PULLBACK') return false;
      const pbSt = ev.neuronPullback?.status;
      const ruSt = ev.neuronRuptura?.status;
      const rvSt = ev.neuronReversion?.status;
      const rbSt = ev.neuronRebote?.status;
      const statuses = [pbSt, ruSt, rvSt, rbSt];
      if (clusterFilter === 'NEURON_REJECTED' && !statuses.includes('NOT_APPLICABLE')) return false;
      if (clusterFilter === 'NEURON_SEEKING' && !statuses.includes('SEEKING_ENTRY')) return false;
      if (clusterFilter === 'NEURON_APPROVED' && !statuses.includes('ENTRY_FOUND')) return false;

      if (clusterSearch.trim() !== '') {
        const q = clusterSearch.toLowerCase();
        const hay = [
          ev.tickKey,
          ev.pullback?.eventId || '',
          ev.pullback?.phase || '',
          ev.reversion?.eventId || '',
          ev.reversion?.phase || '',
          ev.neuronPullback?.reason || '',
          ev.neuronRuptura?.reason || '',
          ev.neuronReversion?.reason || '',
          ev.neuronRebote?.reason || '',
          ev.finalVerdict?.rejectCode || '',
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clusterAudit, clusterFilter, clusterSearch]);

  const totalClusterTickets = (clusterAudit?.pullback.totalClusterEvents ?? 0) + (clusterAudit?.reversion.totalClusterEvents ?? 0);

  const pagedEvents = useMemo(() => {
    const start = (decisionsPage - 1) * PAGE_SIZE;
    return filteredEvents.slice(start, start + PAGE_SIZE);
  }, [filteredEvents, decisionsPage]);

  const pagedClusterEvents = useMemo(() => {
    const start = (clustersPage - 1) * PAGE_SIZE;
    return filteredClusterEvents.slice(start, start + PAGE_SIZE);
  }, [filteredClusterEvents, clustersPage]);

  const pagedApprovedEvents = useMemo(() => {
    const start = (approvedPage - 1) * PAGE_SIZE;
    return approvedEvents.slice(start, start + PAGE_SIZE);
  }, [approvedEvents, approvedPage]);

  const filteredNarratorEntries = useMemo(() => {
    const list = narrator?.entries || [];
    if (narratorFilter === 'TRANSITIONS') return list.filter(e => e.hasTransition);
    if (narratorFilter === 'TRIGGER_MICRO') return list.filter(e => e.triggerMicroAligned);
    return list;
  }, [narrator, narratorFilter]);

  const handleCopyNarrator = () => {
    if (!narrator || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const text = filteredNarratorEntries
      .slice(0, 80)
      .map(e => `[${e.timestampIso.slice(0, 19).replace('T', ' ')}] ${e.tickKey} (${e.price != null ? e.price.toFixed(5) : 'N/A'}) -> ${e.headline}`)
      .join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setNarratorCopied(true);
      setTimeout(() => setNarratorCopied(false), 2000);
    }).catch(() => {});
  };

  const filteredNGeoEntries = useMemo(() => {
    const list = ngeo05Narrator?.entries || [];
    const q = ngeoSearch.trim().toLowerCase();
    return list.filter(e => {
      if (ngeoFilter === 'ROMPE' && e.verdict !== 'ROMPE') return false;
      if (ngeoFilter === 'NO_ROMPE' && e.verdict !== 'NO_ROMPE') return false;
      if (ngeoFilter === 'H1' && e.firstWall?.timeframe !== 'H1') return false;
      if (ngeoFilter === 'M15' && e.firstWall?.timeframe !== 'M15') return false;
      if (ngeoFilter === 'K1_ACTIVE' && e.bridge.k1Action !== 'BUY' && e.bridge.k1Action !== 'SELL') return false;
      if (ngeoFilter === 'EXPOST_ALERTS' && e.exPost.outcome !== 'FALSA_RUPTURA' && e.exPost.outcome !== 'FRENO_FALSO_ATRAVESO') return false;
      if (ngeoFilter === 'MICRO_WARN' && e.microSample.category !== 'AVISO_FRENO_CONTRA_MURO' && e.microSample.category !== 'MICRO_LISTA_TRIGGER_DEBIL') return false;
      if (q) {
        const hay = [
          e.tickKey,
          e.firstWall?.wallRef || '',
          e.nextWall?.wallRef || '',
          e.whyText,
          e.microSample.noteText,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ngeo05Narrator, ngeoFilter, ngeoSearch]);

  const handleCopyNGeo05 = () => {
    if (!ngeo05Narrator || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const text = filteredNGeoEntries
      .map(e => [
        `[${e.timestampIso.slice(0, 19).replace('T', ' ')}] ${e.tickKey} | PX=${e.price != null ? e.price.toFixed(5) : 'N/A'} | ${e.verdict} (${e.exPost.outcome})`,
        `  Motivo: ${e.whyText}`,
        `  Puente: ${e.bridge.bridgeText}`,
        `  MicroMuestra: ${e.microSample.noteText}`,
        `  ExPost: ${e.exPost.summaryText}`,
      ].join('\n'))
      .join('\n\n');
    navigator.clipboard.writeText(text).then(() => {
      setNGeoCopied(true);
      setTimeout(() => setNGeoCopied(false), 2000);
    }).catch(() => {});
  };

  const handleSelectPeriod = (nextScale: PeriodScale, nextKey: string = 'CURRENT') => {
    setPeriodScale(nextScale);
    setSelectedPeriodKey(nextKey);
    if (nextKey === 'CURRENT') {
      setHistoricalPeriodSnap(null);
      return;
    }
    setPeriodLoading(true);
    fetch(`/api/caja_negra?format=json&period=${encodeURIComponent(nextScale)}&periodKey=${encodeURIComponent(nextKey)}`)
      .then(r => r.json())
      .then(d => {
        if (d.success && d.periodStatistics) {
          setPeriodStatistics(d.periodStatistics);
          setHistoricalPeriodSnap(d.periodStatistics.selected || null);
        }
      })
      .catch(() => {})
      .finally(() => setPeriodLoading(false));
  };

  const activePeriodSnapshot = useMemo<PeriodoStatsSnapshot | null>(() => {
    if (!periodStatistics) return null;
    if (selectedPeriodKey !== 'CURRENT' && historicalPeriodSnap?.periodKey === selectedPeriodKey) {
      return historicalPeriodSnap;
    }
    if (periodScale === 'daily') return periodStatistics.today;
    if (periodScale === 'monthly') return periodStatistics.thisMonth;
    return periodStatistics.thisWeek;
  }, [periodStatistics, periodScale, selectedPeriodKey, historicalPeriodSnap]);

  const availablePeriodsForScale = useMemo(() => {
    if (!periodStatistics) return [];
    return periodStatistics.available[periodScale] || [];
  }, [periodStatistics, periodScale]);

  const handleSelectTdDate = (nextDate: string) => {
    setTdDate(nextDate);
    tdDateRef.current = nextDate;
    setTdLoading(true);
    const qs = nextDate === 'RECENT' ? '/api/caja_negra?format=json' : `/api/caja_negra?format=json&tdDate=${encodeURIComponent(nextDate)}`;
    fetch(qs)
      .then(r => r.json())
      .then(d => {
        if (d.success && d.trendDirection) {
          setTrendDirection(d.trendDirection);
        }
      })
      .catch(() => {})
      .finally(() => setTdLoading(false));
  };

  const fetchNarradorLateralSelection = (nextEpisodeId: string, nextDate: string) => {
    setLatLoading(true);
    const params = new URLSearchParams({ format: 'json' });
    if (nextEpisodeId && nextEpisodeId !== 'ACTIVE') params.set('latEpisodeId', nextEpisodeId);
    if (nextDate) params.set('latDate', nextDate);
    fetch(`/api/caja_negra?${params.toString()}`)
      .then(r => r.json())
      .then(d => {
        if (d.success && d.narradorLateral) {
          setNarradorLateral(d.narradorLateral);
        }
      })
      .catch(() => {})
      .finally(() => setLatLoading(false));
  };

  const handleSelectLatEpisode = (nextEpisodeId: string) => {
    setLatEpisodeId(nextEpisodeId);
    latEpisodeIdRef.current = nextEpisodeId;
    fetchNarradorLateralSelection(nextEpisodeId, latDateRef.current);
  };

  const handleSelectLatDate = (nextDate: string) => {
    setLatDate(nextDate);
    latDateRef.current = nextDate;
    fetchNarradorLateralSelection(latEpisodeIdRef.current, nextDate);
  };

  useEffect(() => { setDecisionsPage(1); }, [filter, selectedSession, searchQuery]);
  useEffect(() => { setClustersPage(1); }, [clusterFilter, clusterSearch]);

  return (
    <div className="space-y-6 pb-12 w-full">
      {/* ── Encabezado Principal ───────────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-white/5 pb-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-indigo-500/20 to-purple-500/10 border border-indigo-500/30 rounded-xl">
              <Archive className="text-indigo-400" size={24} />
            </div>
            CAJA NEGRA FORENSE
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono">
              TRAZABILIDAD K1 ➔ K2 ➔ C7
            </span>
          </h2>
          <p className="text-slate-400 mt-1 text-sm">
            Auditoría de decisiones soberanas 1:1 por tick. Veredicto secuencial: Capa 6 (3 Estrategias + 4 Geo ➔ K1 Consenso ➔ K2 Geometría) ➔ C7 (Riesgo).
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400 text-xs font-mono">
          <Activity size={14} className={loading ? "animate-pulse opacity-50" : "animate-pulse"} />
          {loading ? "Sincronizando..." : "Vigilancia Forense Activa"}
        </div>
      </div>

      {/* ── Pestañas de Navegación del Panel ─────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button
          onClick={() => setActiveTab('DECISIONS')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'DECISIONS'
              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <Layers size={14} />
          Decisiones Soberanas (K1 ➔ K2 ➔ C7)
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">{stats?.totalEvaluated ?? 0}</span>
        </button>
        <button
          onClick={() => setActiveTab('CLUSTERS')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'CLUSTERS'
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <Brain size={14} />
          Auditoría Clústeres (Pullback & Reversión C5 ➔ C6)
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">{totalClusterTickets}</span>
        </button>
        <button
          onClick={() => setActiveTab('APPROVED')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'APPROVED'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <CheckCircle size={14} />
          Aprobados por Neuronas (Fecha y Hora)
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">{approvedEvents.length}</span>
        </button>
        <button
          onClick={() => setActiveTab('NGEO05')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'NGEO05'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <ShieldAlert size={14} />
          N-GEO-05 (Rupturas y Muros)
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">
            {ngeo05Narrator ? `${ngeo05Narrator.visibleEntriesCount}/${ngeo05Narrator.summary.totalEvaluated}` : 0}
          </span>
        </button>
        <button
          onClick={() => {
            setTrendTabMounted(true);
            setActiveTab('TREND_DIR');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'TREND_DIR'
              ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <GitCompare size={14} />
          Tendencia &amp; Dirección (Gráfico 24H)
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">
            {trendDirection ? `${trendDirection.availableDates.length}d` : '0d'}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('NARRADOR_LATERAL')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            activeTab === 'NARRADOR_LATERAL'
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
              : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
          }`}
        >
          <ShieldCheck size={14} />
          Narrador Lateral H1
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">
            {narradorLateral?.available
              ? `${narradorLateral.estadoActual?.ultimo_estado_regimen?.replace('LATERALIDAD_', '').replace('TRANSICION_EN_', '').replace('REGIMEN_', '') ?? 'OBS'} · ${narradorLateral.indiceEpisodios.length}`
              : '0'}
          </span>
        </button>
      </div>

      {(trendTabMounted || activeTab === 'TREND_DIR') && (
        <div className={activeTab === 'TREND_DIR' ? 'block' : 'hidden'}>
          <TrendDirectionTab
            data={trendDirection}
            selectedDate={tdDate}
            onSelectDate={handleSelectTdDate}
            loadingDate={tdLoading}
          />
        </div>
      )}

      {activeTab === 'NARRADOR_LATERAL' ? (
        <NarradorLateralTab
          data={narradorLateral}
          selectedEpisodeId={latEpisodeId}
          selectedDate={latDate}
          onSelectEpisode={handleSelectLatEpisode}
          onSelectDate={handleSelectLatDate}
          loading={latLoading}
        />
      ) : activeTab === 'TREND_DIR' ? null : activeTab === 'APPROVED' ? (
        <div className="rounded-xl border border-emerald-500/20 bg-black/40 overflow-hidden">
          <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                <CheckCircle size={16} />
                HISTORIAL PERMANENTE DE SEÑALES APROBADAS POR NEURONAS (NUNCA SE BORRAN)
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Todas las señales donde al menos una neurona (01_trend_continua, 02_reversion, 03_pullback, 04_rebote, 05_ruptura) emitió ENTRY_FOUND con fecha y hora exacta.
              </div>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-300">
              Total Aprobados por Neuronas: {approvedEvents.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-white/5 uppercase text-slate-400 border-b border-white/5">
                <tr>
                  <th className="px-4 py-3">Fecha y Hora Exacta</th>
                  <th className="px-4 py-3">Ticket ID / Par</th>
                  <th className="px-4 py-3">Dirección Neurona &amp; Veredicto Posterior</th>
                  <th className="px-4 py-3">Neurona(s) que Aprobaron (ENTRY_FOUND)</th>
                  <th className="px-4 py-3 text-center">Convicción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedApprovedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      Aún no hay señales aprobadas registradas en disco.
                    </td>
                  </tr>
                ) : (
                  pagedApprovedEvents.map((ap) => (
                    <tr key={ap.id} className="hover:bg-emerald-950/10 transition-colors">
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        <div className="text-emerald-300 font-semibold">{formatDate(ap.timestamp)}</div>
                        <div className="text-[10px] text-slate-500">{ap.timestampIso}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <div className="text-white font-semibold">{ap.symbol} ({ap.style})</div>
                        <div className="text-[10px] text-slate-400">{ap.id}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className={`px-2 py-0.5 rounded font-bold border ${
                          ap.action === 'BUY'
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                            : 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                        }`}>
                          {ap.action || 'BUY'}
                        </span>
                        <span className="ml-2 text-[11px] text-slate-400">{ap.verdictLabel}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200">
                        {ap.approvalReason || ap.narrative || 'Aprobada K1 + K2'}
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-emerald-400">
                        {ap.conviction != null ? `${ap.conviction}%` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar totalItems={approvedEvents.length} page={approvedPage} onPageChange={setApprovedPage} accent="emerald" />
        </div>
      ) : activeTab === 'NGEO05' ? (
        <div className="space-y-6">
          {/* ── Bloque 1: Diagnóstico y Precisión N-GEO-05 ────────── */}
          <div className="p-4 rounded-xl border border-amber-500/25 bg-black/50 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <ShieldAlert size={16} />
                  NARRADOR FORENSE N-GEO-05 (MUROS H1/M15/M5 · PUENTE GEO/K2 · MUESTRA MICRODIRECCIÓN)
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5 break-all">
                  Libro permanente en disco: {ngeo05Narrator?.bitacoraPath || 'panel_caja_negra/ngeo05_bitacora.md'} · Guardados: {ngeo05Narrator?.totalStoredEntries ?? 0} · Visibles: {ngeo05Narrator?.visibleEntriesCount ?? 0} (máx 50)
                </div>
              </div>
              <button
                onClick={handleCopyNGeo05}
                className="px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-mono flex items-center gap-1.5"
              >
                {ngeoCopied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                {ngeoCopied ? 'Copiado' : 'Copiar Bitácora N-GEO-05'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Veredictos & Temporalidad Muro</div>
                <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
                  <div className="p-1.5 rounded bg-emerald-950/30 border border-emerald-500/20">
                    <span className="block text-[9px] text-slate-400">ROMPE</span>
                    <span className="text-sm font-bold text-emerald-300">{ngeo05Narrator?.summary.rompeCount ?? 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-rose-950/30 border border-rose-500/20">
                    <span className="block text-[9px] text-slate-400">NO_ROMPE</span>
                    <span className="text-sm font-bold text-rose-300">{ngeo05Narrator?.summary.noRompeCount ?? 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-slate-900/60 border border-white/10">
                    <span className="block text-[9px] text-slate-400">N/A</span>
                    <span className="text-sm font-bold text-slate-300">{ngeo05Narrator?.summary.notAvailableCount ?? 0}</span>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-400 pt-1">
                  H1: <strong className="text-white">{ngeo05Narrator?.summary.byWallTimeframe.H1 ?? 0}</strong> · M15: <strong className="text-white">{ngeo05Narrator?.summary.byWallTimeframe.M15 ?? 0}</strong> · M5: <strong className="text-white">{ngeo05Narrator?.summary.byWallTimeframe.M5 ?? 0}</strong> · Sin: <strong className="text-slate-300">{ngeo05Narrator?.summary.byWallTimeframe.NONE ?? 0}</strong>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">Verificación Ex-Post (6 velas M5)</div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                  <div className="px-2 py-1 rounded bg-emerald-950/25 border border-emerald-500/20 text-emerald-300">
                    ROMPE OK: <strong>{ngeo05Narrator?.summary.exPost.rompeConfirmada ?? 0}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-rose-950/25 border border-rose-500/20 text-rose-300">
                    Falsa Rup: <strong>{ngeo05Narrator?.summary.exPost.falsaRuptura ?? 0}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-cyan-950/25 border border-cyan-500/20 text-cyan-300">
                    NO_ROMPE OK: <strong>{ngeo05Narrator?.summary.exPost.noRompeAcertado ?? 0}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-amber-950/25 border border-amber-500/20 text-amber-300">
                    Freno Falso: <strong>{ngeo05Narrator?.summary.exPost.frenoFalso ?? 0}</strong>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Sin llegada: <strong className="text-slate-200">{ngeo05Narrator?.summary.exPost.sinLlegada ?? 0}</strong> · Pendientes: <strong className="text-amber-300">{ngeo05Narrator?.summary.exPost.pending ?? 0}</strong>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-indigo-500/20 bg-indigo-950/10 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Muestra: MicroDirección + Trigger</div>
                <div className="space-y-1 text-[11px] font-mono">
                  <div className="text-emerald-300">
                    Conjunto a favor: <strong>{ngeo05Narrator?.summary.microComparison.conjuntoAFavor.total ?? 0}</strong>{' '}
                    <span className="text-slate-400">(R_OK:{ngeo05Narrator?.summary.microComparison.conjuntoAFavor.rompeConfirmada ?? 0} · F_Rup:{ngeo05Narrator?.summary.microComparison.conjuntoAFavor.falsaRuptura ?? 0})</span>
                  </div>
                  <div className="text-amber-300">
                    Aviso freno: <strong>{ngeo05Narrator?.summary.microComparison.avisoFrenoContraMuro.total ?? 0}</strong>{' '}
                    <span className="text-slate-400">(NR_OK:{ngeo05Narrator?.summary.microComparison.avisoFrenoContraMuro.noRompeAcertado ?? 0} · F_Freno:{ngeo05Narrator?.summary.microComparison.avisoFrenoContraMuro.frenoFalso ?? 0})</span>
                  </div>
                  <div className="text-cyan-300">
                    Micro lista / Trig débil: <strong>{ngeo05Narrator?.summary.microComparison.microListaTriggerDebil.total ?? 0}</strong>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-rose-500/20 bg-rose-950/10 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">M5 vs Muros H1/M15 & Sesiones</div>
                <div className="text-[11px] font-mono text-slate-200">
                  Muros H1/M15 intactos enfrentados (≤1 rechazo):{' '}
                  <strong className="text-rose-300 text-sm">{ngeo05Narrator?.summary.criticalIntactHigherWallCount ?? 0}</strong>
                </div>
                <div className="text-[10px] font-mono text-slate-400 space-y-0.5 max-h-14 overflow-y-auto">
                  {(ngeo05Narrator?.byDate || []).slice(0, 3).map(d => (
                    <div key={d.dateKey}>
                      <strong className="text-slate-200">{d.dateKey}:</strong> {d.total} ev (R:{d.rompe} / NR:{d.noRompe})
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Bloque 2: Libro de Muros Bajo Asedio (H1 / M15 / M5) ── */}
          <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
            <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers size={15} className="text-amber-300" />
                  Libro Acumulado de Muros (H1 · M15 · M5) — Rechazos, Rupturas y Falsas Rupturas
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Memoria permanente en disco por wall_ref para identificar muros H1/M15 intactos vs. muros ya desgastados por múltiples rechazos.
                </div>
              </div>
              <span className="text-xs font-mono text-slate-400">
                Muros registrados: {ngeo05Narrator?.wallLedger.length ?? 0}
              </span>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-950/95">
                  <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider">
                    <th className="px-3 py-2.5">TF / Muro</th>
                    <th className="px-3 py-2.5">Zona & Fuerza</th>
                    <th className="px-3 py-2.5 text-center">Enfrentado</th>
                    <th className="px-3 py-2.5 text-center">ROMPE / NO</th>
                    <th className="px-3 py-2.5 text-center">C4 (Toques/Rech)</th>
                    <th className="px-3 py-2.5 text-center">Ex-Post (Rebotes / Roto / Falsas)</th>
                    <th className="px-3 py-2.5">Última Muestra Micro/Dir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono">
                  {(ngeo05Narrator?.wallLedger || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Sin muros registrados en N-GEO-05 todavía.
                      </td>
                    </tr>
                  ) : (
                    (ngeo05Narrator?.wallLedger || []).slice(0, 40).map((w) => (
                      <tr key={w.wallKey} className="hover:bg-white/[0.03]">
                        <td className="px-3 py-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1.5 ${
                            w.timeframe === 'H1' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                            w.timeframe === 'M15' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' :
                            'bg-slate-500/20 text-slate-300 border border-white/10'
                          }`}>{w.timeframe}</span>
                          <span className="text-white font-semibold">{w.wallRef}</span>
                          <span className="block text-[10px] text-slate-400">{w.wallType} · {w.lastSeenTick}</span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-300">
                          {w.zoneLow.toFixed(5)}–{w.zoneHigh.toFixed(5)}
                          <span className="block text-[10px] text-slate-400">
                            f={w.lastStrength ?? '?'} · {w.lastWallClass ?? w.lastNativeClass ?? '?'} · dist={w.lastDistancePips ?? '?'}p
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center text-white font-bold">{w.timesFaced}</td>
                        <td className="px-3 py-2 text-center">
                          <span className="text-emerald-300">{w.rompeVerdicts}</span> / <span className="text-rose-300">{w.noRompeVerdicts}</span>
                        </td>
                        <td className="px-3 py-2 text-center text-slate-300">
                          {w.c4Touches ?? '?'} / <strong className="text-amber-300">{w.c4Rejections ?? '?'}</strong>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span className="text-cyan-300">{w.observedBounces}</span> /{' '}
                          <span className="text-emerald-300">{w.observedBreaks}</span> /{' '}
                          <span className="text-rose-300">{w.falseBreakouts}</span>
                        </td>
                        <td className="px-3 py-2 text-[10px] text-slate-300">
                          <span className="block text-indigo-300">{w.lastMicroNote}</span>
                          <span className="text-slate-400">{w.lastDirectionsSummary}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Bloque 3: Últimos 50 Ticks Visibles de N-GEO-05 ─────── */}
          <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
            <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">
                  Registro Ciclo a Ciclo N-GEO-05 (Últimos {ngeo05Narrator?.visibleEntriesCount ?? 0} Ticks Visibles de {ngeo05Narrator?.totalStoredEntries ?? 0} guardados)
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Cada entrada detalla el porqué de N-GEO-05, puente Muro 1 ➔ Muro 2 / GEO-01 / K2, métricas de Trigger/C1, verificación en 6 velas y muestra de MicroDirección.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { key: 'ALL', label: 'Todos (50)' },
                  { key: 'ROMPE', label: 'ROMPE' },
                  { key: 'NO_ROMPE', label: 'NO_ROMPE' },
                  { key: 'H1', label: 'Muro H1' },
                  { key: 'M15', label: 'Muro M15' },
                  { key: 'K1_ACTIVE', label: 'K1 BUY/SELL' },
                  { key: 'EXPOST_ALERTS', label: 'Falsas/Fallos' },
                  { key: 'MICRO_WARN', label: 'Aviso Micro' },
                ] as const).map(f => (
                  <button
                    key={f.key}
                    onClick={() => setNGeoFilter(f.key)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border ${
                      ngeoFilter === f.key
                        ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                        : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <input
                  type="text"
                  value={ngeoSearch}
                  onChange={e => setNGeoSearch(e.target.value)}
                  placeholder="Filtrar tick / wall_ref..."
                  className="px-2.5 py-1 rounded bg-black/50 border border-white/10 text-xs text-white placeholder-slate-500 font-mono"
                />
              </div>
            </div>

            <div className="divide-y divide-white/5">
              {filteredNGeoEntries.length === 0 ? (
                <div className="p-10 text-center text-slate-500 text-sm">
                  No hay ciclos de N-GEO-05 que coincidan con el filtro actual.
                </div>
              ) : (
                filteredNGeoEntries.map((e) => {
                  const isRompe = e.verdict === 'ROMPE';
                  const isNoRompe = e.verdict === 'NO_ROMPE';
                  const exBadgeCls =
                    e.exPost.outcome === 'ROMPE_CONFIRMADA' || e.exPost.outcome === 'NO_ROMPE_ACERTADO'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : e.exPost.outcome === 'FALSA_RUPTURA' || e.exPost.outcome === 'FRENO_FALSO_ATRAVESO'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-amber-500/10 text-amber-300 border-amber-500/25';

                  return (
                    <div key={e.tickKey} className="p-4 space-y-2.5 hover:bg-white/[0.02]">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-slate-400">{e.timestampIso.slice(0, 19).replace('T', ' ')} UTC</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300 text-[10px]">{e.session}</span>
                          <span className="text-white font-bold">{e.tickKey}</span>
                          <span className="text-cyan-300">PX {e.price != null ? e.price.toFixed(5) : 'N/A'}</span>
                          <span className={`px-2 py-0.5 rounded border font-bold ${
                            isRompe ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                            isNoRompe ? 'bg-rose-500/20 text-rose-300 border-rose-500/40' :
                            'bg-slate-800 text-slate-300 border-white/10'
                          }`}>{e.verdict}</span>
                          {e.bridge.k1Action && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px]">
                              K1: {e.bridge.k1Action}
                            </span>
                          )}
                          {e.isCriticalIntactHigherWall && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40 text-[10px]">
                              M5 vs Muro {e.firstWall?.timeframe} Intacto
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${exBadgeCls}`}>
                          {e.exPost.outcome}
                        </span>
                      </div>

                      <div className="text-xs font-mono text-amber-200 bg-amber-950/15 border border-amber-500/20 rounded px-2.5 py-1.5">
                        <strong>Por qué:</strong> {e.whyText}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 text-[11px] font-mono">
                        <div className="p-2.5 rounded bg-black/50 border border-white/10 space-y-1">
                          <div className="text-slate-400 uppercase text-[10px] font-bold">Muros & Puente GEO-01 / K2</div>
                          <div className="text-cyan-200">{e.bridge.bridgeText}</div>
                          {e.firstWall && (
                            <div className="text-slate-300">
                              M1 [{e.firstWall.timeframe}] {e.firstWall.wallRef}: zona {e.firstWall.zoneLow.toFixed(5)}–{e.firstWall.zoneHigh.toFixed(5)} · f={e.firstWall.strength ?? '?'} ({e.wallClass ?? e.firstWall.nativeStrengthClass ?? '?'}) · toques={e.firstWall.touches ?? '?'} rechazos={e.firstWall.rejections ?? '?'} · dist={e.firstWall.distancePips ?? '?'}p / req={e.firstWall.requiredClearancePips ?? '?'}p ({e.firstWall.wallDistanceAtr ?? '?'} ATR)
                              {e.firstWall.confluenceTf.length > 0 ? ` · confluencia=[${e.firstWall.confluenceTf.join(',')}]` : ''}
                            </div>
                          )}
                          {e.nextWall && (
                            <div className="text-slate-400">
                              M2 [{e.nextWall.timeframe}] {e.nextWall.wallRef}: dist={e.nextWall.distancePips ?? '?'}p · req={e.nextWall.requiredClearancePips ?? '?'}p · f={e.nextWall.strength ?? '?'}
                            </div>
                          )}
                        </div>

                        <div className="p-2.5 rounded bg-black/50 border border-white/10 space-y-1">
                          <div className="text-slate-400 uppercase text-[10px] font-bold">Trigger + C1 + Muestra MicroDirección</div>
                          <div className="text-slate-200">
                            Trig: {e.triggerEvidence.impulseSide ?? '?'} · {e.triggerEvidence.forceState ?? '?'} · ready={String(e.triggerEvidence.isImpulseReady)} · conf={String(e.triggerEvidence.isTriggerConfirmed)} · fz={e.triggerEvidence.entryForceScore ?? '?'} · ER={e.triggerEvidence.efficiencyRatio ?? '?'} · cont={e.triggerEvidence.continuationCapacity ?? '?'} · rem={e.triggerEvidence.remainingPotentialPips ?? '?'}p · microTrig={e.triggerEvidence.microDirection ?? '?'}(fz={e.triggerEvidence.microForceScore ?? '?'}, {e.triggerEvidence.microImpulsePips ?? '?'}p)
                          </div>
                          <div className="text-slate-400">
                            C1: ATR={e.environment.atrPips ?? '?'}p · reg={e.environment.marketRegime ?? '?'} · volAlign={String(e.environment.volumeConfirmationAligned)} · volDiv={String(e.environment.isVolumeDivergence)} · churn={String(e.environment.churnDetected)}
                          </div>
                          <div className={`px-2 py-1 rounded border ${
                            e.microSample.category === 'CONJUNTO_A_FAVOR'
                              ? 'bg-emerald-950/25 border-emerald-500/25 text-emerald-200'
                              : e.microSample.category === 'AVISO_FRENO_CONTRA_MURO' || e.microSample.category === 'MICRO_LISTA_TRIGGER_DEBIL'
                                ? 'bg-amber-950/25 border-amber-500/25 text-amber-200'
                                : 'bg-slate-900/40 border-white/10 text-slate-400'
                          }`}>
                            {e.microSample.noteText}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] font-mono text-slate-300">
                        <strong className="text-slate-400">Ex-post:</strong> {e.exPost.summaryText}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : activeTab === 'CLUSTERS' ? (
        <div className="space-y-6">
          {/* ── Resumen Comparativo Clúster C5 vs Neuronas C6 ───────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                key: 'pullback',
                title: 'CLÚSTER PULLBACK (C5) ➔ 03_pullback + 05_ruptura (C6)',
                data: clusterAudit?.pullback,
                accent: 'border-cyan-500/30 bg-cyan-950/15',
                badge: 'text-cyan-300',
              },
              {
                key: 'reversion',
                title: 'CLÚSTER REVERSIÓN (C5) ➔ 02_reversion + 04_rebote (C6)',
                data: clusterAudit?.reversion,
                accent: 'border-fuchsia-500/30 bg-fuchsia-950/15',
                badge: 'text-fuchsia-300',
              },
            ].map((card) => (
              <div key={card.key} className={`p-4 rounded-xl border space-y-3 ${card.accent}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className={`text-xs font-bold uppercase tracking-wider ${card.badge}`}>{card.title}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Ticks C5: {clusterAudit?.totalC5Ticks ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono">
                  <div className="bg-black/40 p-2 rounded border border-white/5">
                    <span className="block text-[9px] text-slate-400 uppercase">Ticks Clúster</span>
                    <span className="text-lg font-bold text-white">{card.data?.totalClusterEvents ?? 0}</span>
                  </div>
                  <div className="bg-black/40 p-2 rounded border border-white/5">
                    <span className="block text-[9px] text-slate-400 uppercase">Eventos Únicos</span>
                    <span className="text-lg font-bold text-cyan-300">{card.data?.uniqueEvents ?? 0}</span>
                  </div>
                  <div className="bg-black/40 p-2 rounded border border-white/5">
                    <span className="block text-[9px] text-slate-400 uppercase">Listos M5</span>
                    <span className="text-lg font-bold text-indigo-300">{card.data?.m5ActionableCount ?? 0}</span>
                  </div>
                  <div className="bg-black/40 p-2 rounded border border-emerald-500/20">
                    <span className="block text-[9px] text-emerald-400 uppercase">Aprobó Neurona</span>
                    <span className="text-lg font-bold text-emerald-400">{card.data?.neuronApproved ?? 0}</span>
                  </div>
                  <div className="bg-black/40 p-2 rounded border border-amber-500/20" title="Cada vela M5 en fase DETECTED/DEVELOPING cuenta 1 tick en espera mientras el evento único sigue abierto">
                    <span className="block text-[9px] text-amber-400 uppercase">En Espera (Ticks)</span>
                    <span className="text-lg font-bold text-amber-400">{card.data?.neuronSeeking ?? 0}</span>
                    <span className="block text-[9px] text-amber-300/70">{card.data?.uniqueSeekingEvents ?? 0} ev. únicos</span>
                  </div>
                  <div className="bg-black/40 p-2 rounded border border-rose-500/20">
                    <span className="block text-[9px] text-rose-400 uppercase">Rechazó Neurona</span>
                    <span className="text-lg font-bold text-rose-400">{card.data?.neuronRejected ?? 0}</span>
                  </div>
                </div>
                {card.data?.partnerStats && (
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono bg-black/30 px-2.5 py-1.5 rounded border border-white/5 text-slate-300">
                    <span className="text-slate-400 uppercase">Neurona asociada <strong className="text-white">{card.data.partnerStats.id}</strong>:</span>
                    <span className="text-emerald-400">Aprobó: <strong>{card.data.partnerStats.approved}</strong></span>
                    <span className="text-amber-400">Espera: <strong>{card.data.partnerStats.seeking}</strong></span>
                    <span className="text-rose-400">No aplica: <strong>{card.data.partnerStats.rejected}</strong></span>
                  </div>
                )}
                {card.data && card.data.topNeuronReasons.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase font-semibold text-slate-400">Principales Frenos/Rechazos en Neurona:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {card.data.topNeuronReasons.map((r, i) => (
                        <span key={i} className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/50 border border-white/10 text-slate-300">
                          {r.reason}: <strong className="text-amber-300">{r.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ── Filtros y Buscador de Tickets de Clúster ──────────── */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-black/40 p-3 rounded-xl border border-white/5">
            <div className="flex flex-wrap gap-1.5">
              {([
                ['ALL', 'Todos'],
                ['PULLBACK', 'Solo Pullback'],
                ['REVERSION', 'Solo Reversión'],
                ['NEURON_REJECTED', 'Rechazados Neurona'],
                ['NEURON_SEEKING', 'En Espera'],
                ['NEURON_APPROVED', 'Aprobados Neurona'],
              ] as Array<[ClusterFilterType, string]>).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setClusterFilter(val)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    clusterFilter === val
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-black/40 text-slate-400 border-white/5 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={clusterSearch}
                onChange={(e) => setClusterSearch(e.target.value)}
                placeholder="Buscar tick, eventId, fase o motivo..."
                className="w-full pl-8 pr-3 py-1.5 bg-black/60 border border-white/10 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          {/* ── Tabla de Tickets Aprobados por Clúster C5 ─────────── */}
          <div className="rounded-xl border border-white/5 bg-black/40 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Tick / Hora</th>
                    <th className="px-4 py-3">Clúster C5 Aprobado</th>
                    <th className="px-4 py-3">Decisión Neurona C6</th>
                    <th className="px-4 py-3">Veredicto Final (K1/K2)</th>
                    <th className="px-4 py-3 text-right">Auditar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {filteredClusterEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No hay tickets de eventos de clúster con los filtros actuales.
                      </td>
                    </tr>
                  ) : (
                    pagedClusterEvents.map((ev) => {
                      const isOpen = expandedClusterTick === ev.tickKey;
                      return (
                        <React.Fragment key={ev.tickKey}>
                          <tr
                            onClick={() => setExpandedClusterTick(isOpen ? null : ev.tickKey)}
                            className="hover:bg-white/[0.02] cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-mono text-white font-semibold">{ev.tickKey}</div>
                              <div className="text-[11px] text-slate-400">{formatDate(ev.timestamp)}</div>
                              {ev.currentPrice != null && (
                                <div className="text-[10px] font-mono text-slate-500">px: {ev.currentPrice.toFixed(5)}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 space-y-1">
                              {ev.pullback && (
                                <div className="text-[11px] font-mono">
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 mr-1.5">PULLBACK</span>
                                  <span className="text-white font-semibold">{ev.pullback.phase}</span>
                                  <span className="text-slate-400"> ({ev.pullback.direction} | M15:{ev.pullback.m15Phase})</span>
                                </div>
                              )}
                              {ev.reversion && (
                                <div className="text-[11px] font-mono">
                                  <span className="px-1.5 py-0.5 rounded bg-fuchsia-950/60 text-fuchsia-300 border border-fuchsia-500/30 mr-1.5">REVERSIÓN</span>
                                  <span className="text-white font-semibold">{ev.reversion.phase}</span>
                                  <span className="text-slate-400"> ({ev.reversion.direction} en {ev.reversion.zoneType})</span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 space-y-1 font-mono text-[11px]">
                              {ev.neuronPullback && (
                                <div>
                                  <span className={
                                    ev.neuronPullback.status === 'ENTRY_FOUND' ? 'text-emerald-400 font-bold' :
                                    ev.neuronPullback.status === 'SEEKING_ENTRY' ? 'text-amber-300' : 'text-rose-400'
                                  }>
                                    03_pullback: {ev.neuronPullback.status}
                                  </span>
                                  <span className="text-slate-400"> — {ev.neuronPullback.reason}</span>
                                </div>
                              )}
                              {ev.neuronRuptura && (
                                <div>
                                  <span className={
                                    ev.neuronRuptura.status === 'ENTRY_FOUND' ? 'text-emerald-400 font-bold' :
                                    ev.neuronRuptura.status === 'SEEKING_ENTRY' ? 'text-amber-300' : 'text-slate-400'
                                  }>
                                    05_ruptura: {ev.neuronRuptura.status}
                                  </span>
                                  <span className="text-slate-400"> — {ev.neuronRuptura.reason}</span>
                                </div>
                              )}
                              {ev.neuronReversion && (
                                <div>
                                  <span className={
                                    ev.neuronReversion.status === 'ENTRY_FOUND' ? 'text-emerald-400 font-bold' :
                                    ev.neuronReversion.status === 'SEEKING_ENTRY' ? 'text-amber-300' : 'text-rose-400'
                                  }>
                                    02_reversion: {ev.neuronReversion.status}
                                  </span>
                                  <span className="text-slate-400"> — {ev.neuronReversion.reason}</span>
                                </div>
                              )}
                              {ev.neuronRebote && (
                                <div>
                                  <span className={
                                    ev.neuronRebote.status === 'ENTRY_FOUND' ? 'text-emerald-400 font-bold' :
                                    ev.neuronRebote.status === 'SEEKING_ENTRY' ? 'text-amber-300' : 'text-slate-400'
                                  }>
                                    04_rebote: {ev.neuronRebote.status}
                                  </span>
                                  <span className="text-slate-400"> — {ev.neuronRebote.reason}</span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px]">
                              {ev.finalVerdict ? (
                                <span className={
                                  ev.finalVerdict.status === 'APROBADA' ? 'text-emerald-400 font-bold' : 'text-amber-300'
                                }>
                                  {ev.finalVerdict.status} ({ev.finalVerdict.decisionLayer}: {ev.finalVerdict.rejectCode || ev.finalVerdict.action})
                                </span>
                              ) : (
                                <span className="text-slate-500">Sin ticket C6/C7 (rotado o pendiente)</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {isOpen ? <ChevronUp size={16} className="inline text-slate-400" /> : <ChevronDown size={16} className="inline text-slate-400" />}
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-slate-950/70">
                              <td colSpan={5} className="p-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
                                  {ev.pullback && (
                                    <div className="p-3 rounded-lg border border-cyan-500/20 bg-black/40 space-y-1.5">
                                      <div className="text-cyan-300 font-bold">Detalle Clúster Pullback ({ev.pullback.eventId})</div>
                                      <div className="text-slate-300">Fase M5: {ev.pullback.phase} | Fase M15: {ev.pullback.m15Phase} | Tendencia: {ev.pullback.direction} | Zona: {ev.pullback.zoneRef}</div>
                                      {ev.neuronPullback && (
                                        <div className="pt-1 border-t border-white/10 space-y-1">
                                          <div className="text-slate-200">03_pullback: <strong>{ev.neuronPullback.status}</strong> ({ev.neuronPullback.verdict}) — {ev.neuronPullback.reason}</div>
                                          {ev.neuronPullback.checks.map((ck, idx) => (
                                            <div key={idx} className={ck.passed === true ? 'text-emerald-300/80' : ck.passed === false ? 'text-rose-300' : 'text-slate-400'}>
                                              {ck.passed === true ? '✓' : ck.passed === false ? '✕' : '•'} {ck.name}: {typeof ck.actual === 'object' ? JSON.stringify(ck.actual) : String(ck.actual ?? 'null')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {ev.neuronRuptura && (
                                        <div className="pt-1 border-t border-white/10 space-y-1">
                                          <div className="text-slate-200">05_ruptura: <strong>{ev.neuronRuptura.status}</strong> ({ev.neuronRuptura.verdict}) — {ev.neuronRuptura.reason}</div>
                                          {ev.neuronRuptura.checks.map((ck, idx) => (
                                            <div key={idx} className={ck.passed === true ? 'text-emerald-300/80' : ck.passed === false ? 'text-rose-300' : 'text-slate-400'}>
                                              {ck.passed === true ? '✓' : ck.passed === false ? '✕' : '•'} {ck.name}: {typeof ck.actual === 'object' ? JSON.stringify(ck.actual) : String(ck.actual ?? 'null')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  {ev.reversion && (
                                    <div className="p-3 rounded-lg border border-fuchsia-500/20 bg-black/40 space-y-1.5">
                                      <div className="text-fuchsia-300 font-bold">Detalle Clúster Reversión ({ev.reversion.eventId})</div>
                                      <div className="text-slate-300">Fase M5: {ev.reversion.phase} | Fase M15: {ev.reversion.m15Phase} | Giro: {ev.reversion.direction} | Zona: {ev.reversion.zoneType} ({ev.reversion.zoneRef})</div>
                                      {ev.neuronReversion && (
                                        <div className="pt-1 border-t border-white/10 space-y-1">
                                          <div className="text-slate-200">02_reversion: <strong>{ev.neuronReversion.status}</strong> ({ev.neuronReversion.verdict}) — {ev.neuronReversion.reason}</div>
                                          {ev.neuronReversion.checks.map((ck, idx) => (
                                            <div key={idx} className={ck.passed === true ? 'text-emerald-300/80' : ck.passed === false ? 'text-rose-300' : 'text-slate-400'}>
                                              {ck.passed === true ? '✓' : ck.passed === false ? '✕' : '•'} {ck.name}: {typeof ck.actual === 'object' ? JSON.stringify(ck.actual) : String(ck.actual ?? 'null')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {ev.neuronRebote && (
                                        <div className="pt-1 border-t border-white/10 space-y-1">
                                          <div className="text-slate-200">04_rebote: <strong>{ev.neuronRebote.status}</strong> ({ev.neuronRebote.verdict}) — {ev.neuronRebote.reason}</div>
                                          {ev.neuronRebote.checks.map((ck, idx) => (
                                            <div key={idx} className={ck.passed === true ? 'text-emerald-300/80' : ck.passed === false ? 'text-rose-300' : 'text-slate-400'}>
                                              {ck.passed === true ? '✓' : ck.passed === false ? '✕' : '•'} {ck.name}: {typeof ck.actual === 'object' ? JSON.stringify(ck.actual) : String(ck.actual ?? 'null')}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar totalItems={filteredClusterEvents.length} page={clustersPage} onPageChange={setClustersPage} accent="cyan" />
          </div>
        </div>
      ) : (
      <>
      {/* ── Estado en Vivo (Último Ciclo M5): Tendencias H1/M15/M5 y 5 Neuronas ── */}
      {liveStatus && (
        <div className="p-4 rounded-xl border border-white/10 bg-black/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                Estado en Vivo (Último Ciclo M5)
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {liveStatus.symbol} · {liveStatus.style}
                {liveStatus.currentPrice != null ? ` · px ${liveStatus.currentPrice.toFixed(5)}` : ''}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {liveStatus.tickKey || 'N/A'}
            </span>
          </div>

          {/* Tendencias por Temporalidad (fallback si aún no hay forensic) */}
          {liveStatus.forensic ? (
            <ForensicRadarPanel forensic={liveStatus.forensic} compact={true} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                Tendencia Actual:
              </span>
              {([
                { tf: 'H1', val: liveStatus.timeframes.h1 },
                { tf: 'M15', val: liveStatus.timeframes.m15 },
                { tf: 'M5', val: liveStatus.timeframes.m5 },
              ]).map(({ tf, val }) => (
                <span key={tf} className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold ${dirBadgeClasses(val)}`}>
                  {tf}: {val}
                </span>
              ))}
            </div>
          )}

          {/* Estado de las 5 Neuronas de Estrategia */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {liveStatus.neurons.map((n) => {
              const isEntry = n.status === 'ENTRY_FOUND';
              const isSeeking = n.status === 'SEEKING_ENTRY';
              const cardCls = isEntry
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                : isSeeking
                ? 'bg-amber-950/35 border-amber-500/45 text-amber-200'
                : 'bg-white/[0.02] border-white/10 text-slate-400 opacity-75';
              const badgeCls = isEntry
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : isSeeking
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-slate-800/70 text-slate-400 border-white/10';
              const badgeLabel = isEntry ? 'ACTIVA' : isSeeking ? 'EN ESPERA' : 'APAGADA';
              return (
                <div key={n.id} className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1.5 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold truncate">{n.label}</span>
                    <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 flex items-center gap-1 ${badgeCls}`}>
                      {isSeeking && <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />}
                      {badgeLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono truncate">
                    {n.direction && n.direction !== 'NONE' ? (
                      <span className={n.direction === 'BUY' ? 'text-emerald-300 font-bold' : n.direction === 'SELL' ? 'text-rose-300 font-bold' : 'text-slate-300'}>
                        Dir: {n.direction}
                      </span>
                    ) : (
                      <span className="text-slate-500">Sin dirección activa</span>
                    )}
                  </div>
                  {(n.waitingFor.length > 0 || n.reason) && (
                    <div className="text-[10px] font-mono text-slate-300/80 truncate" title={n.waitingFor.length > 0 ? n.waitingFor.join(' | ') : (n.reason || '')}>
                      {n.waitingFor.length > 0 ? `Falta: ${n.waitingFor.join(', ')}` : n.reason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Rectángulo de Contadores de Alineación de Pilares ──────── */}
      {narrator && (
        <div className="p-4 rounded-xl border border-cyan-500/25 bg-black/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-cyan-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Contador de Alineación de Pilares (Compatibilidad Acumulada)
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Ciclos auditados: <strong className="text-white">{narrator.counters.totalCyclesTracked}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              { id: 'tm', data: narrator.counters.triggerVsMicro, accent: 'border-indigo-500/30 bg-indigo-950/15', titleCls: 'text-indigo-300', isTM: true },
              ...(narrator.counters.h1TrendVsDir ? [{ id: 'h1', data: narrator.counters.h1TrendVsDir, accent: 'border-sky-500/30 bg-sky-950/15', titleCls: 'text-sky-300', isTM: false }] : []),
              { id: 'm15', data: narrator.counters.m15TrendVsDir, accent: 'border-cyan-500/30 bg-cyan-950/15', titleCls: 'text-cyan-300', isTM: false },
              { id: 'm5', data: narrator.counters.m5TrendVsDir, accent: 'border-emerald-500/30 bg-emerald-950/15', titleCls: 'text-emerald-300', isTM: false },
            ]).map(({ id, data, accent, titleCls, isTM }) => {
              const pct = data.totalComparable > 0
                ? Math.round((data.alignedDirectional / data.totalComparable) * 100)
                : 0;
              const relUp = data.lastRelation.startsWith('ALINEADOS');
              const relConflict = data.lastRelation.startsWith('CONFLICTO');
              const badgeCls = relUp
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : relConflict
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'bg-slate-800 text-slate-300 border-white/10';
              return (
                <div key={id} className={`p-3 rounded-lg border space-y-2 ${accent}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${titleCls}`}>{data.label}</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${badgeCls}`}>
                      {data.lastRelation}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between font-mono">
                    <div>
                      <span className="text-2xl font-bold text-white">{data.alignedDirectional}</span>
                      <span className="text-xs text-slate-400 ml-1">veces misma dir.</span>
                    </div>
                    <span className="text-xs text-cyan-300 font-bold">
                      {pct}% <span className="text-slate-500 font-normal">de {data.totalComparable}</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                    {isTM ? (
                      <span>Confirmados juntos: <strong className="text-emerald-300">{data.confirmedAligned ?? 0}</strong></span>
                    ) : (
                      <span>Ambos lateral: <strong className="text-amber-300">{data.bothNeutral}</strong></span>
                    )}
                    <span>Conflictos: <strong className="text-rose-300">{data.conflicts}</strong></span>
                    <span>Racha: <strong className="text-white">{data.currentStreak}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Evaluación Post-K1: Neuronas, Pilares a Favor y Recorrido (hasta 25p) ── */}
      <K1OutcomePanel data={k1OutcomeAnalysis} />

      {/* ── Pantalla del Narrador Forense (Bitácora Continua de Inicios/Cambios/Estado) ── */}
      {narrator && (
        <div className="p-4 rounded-xl border border-indigo-500/25 bg-black/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2.5">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
                <Brain size={15} className="text-indigo-400" />
                Narrador Forense en Vivo (Registro Ciclo por Ciclo)
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate max-w-2xl" title={narrator.documentPath}>
                Documento propio guardado en disco: <span className="text-slate-300">{narrator.documentPath}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'ALL', label: `Todos (${narrator.entries.length})` },
                { id: 'TRANSITIONS', label: `Cambios / Hitos (${narrator.entries.filter(e => e.hasTransition).length})` },
                { id: 'TRIGGER_MICRO', label: `Trigger+Micro (${narrator.entries.filter(e => e.triggerMicroAligned).length})` },
              ] as const).map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setNarratorFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                    narratorFilter === tab.id
                      ? 'bg-indigo-500/25 text-indigo-200 border-indigo-500/50'
                      : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                onClick={handleCopyNarrator}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 text-[11px] font-mono"
              >
                {narratorCopied ? <Check size={12} /> : <Copy size={12} />}
                {narratorCopied ? 'Copiado' : 'Copiar Bitácora'}
              </button>
            </div>
          </div>

          {/* Tiras de Vigencia Actual (Desde cuándo inició cada Tendencia y Dirección) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[10px] font-mono">
            {['trend_h1', 'dir_h1', 'trend_m15', 'trend_m5', 'dir_m15', 'dir_m5', 'dir_micro'].map(k => {
              const span = narrator.activeSpans[k];
              if (!span) return null;
              return (
                <div key={k} className={`p-2 rounded-lg border ${dirBadgeClasses(span.currentValue.split(' ')[0])}`}>
                  <div className="text-[9px] uppercase opacity-75">{span.label}</div>
                  <div className="font-bold text-xs truncate">{span.currentValue}</div>
                  <div className="text-[9px] opacity-85 mt-0.5">
                    {span.cyclesActive} ciclos · desde {span.startedIso.slice(11, 16)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lista Narrada Ciclo por Ciclo */}
          <div className="max-h-72 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {filteredNarratorEntries.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500 font-mono">
                Sin entradas para el filtro seleccionado.
              </div>
            ) : (
              filteredNarratorEntries.slice(0, 120).map((entry) => (
                <div
                  key={entry.tickKey}
                  className={`p-2.5 rounded-lg border text-xs font-mono space-y-1 ${
                    entry.triggerMicroAligned
                      ? 'border-emerald-500/35 bg-emerald-950/15'
                      : entry.hasTransition
                      ? 'border-amber-500/35 bg-amber-950/15'
                      : 'border-white/5 bg-black/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="text-white font-bold">{formatDate(entry.timestamp)}</span>
                      <span>{entry.tickKey}</span>
                      {entry.price != null && <span className="text-cyan-300">px {entry.price.toFixed(5)}</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {entry.snapshot.ngeo05 && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-950/50 border border-purple-500/30 text-purple-300">
                          GEO-05: {entry.snapshot.ngeo05}
                        </span>
                      )}
                      {entry.snapshot.verdict && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/10 text-slate-300">
                          {entry.snapshot.verdict}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-100 leading-snug">{entry.headline}</div>
                  {entry.changes.length > 0 && (
                    <div className="text-[10px] text-amber-300/95">
                      <strong>Eventos/Cambios:</strong> {entry.changes.join(' · ')}
                    </div>
                  )}
                  {entry.continuations.length > 0 && (
                    <div className="text-[10px] text-slate-400 truncate" title={entry.continuations.join(' | ')}>
                      <strong>Continúan:</strong> {entry.continuations.join(' | ')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── Estadística Evolutiva por Periodo (Diaria · Semanal Lunes · Mensual) ── */}
      {periodStatistics && (
        <div className="p-4 rounded-xl border border-emerald-500/25 bg-black/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                <Calendar size={15} className="text-emerald-400" />
                Estadística Separada y Evolutiva (Diaria · Semanal Lunes · Mensual)
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                La semanal reinicia en 0 cada lunes conservando semanas previas; la mensual acumula todo el mes continuo.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'daily', label: `Hoy (${periodStatistics.currentKeys.daily})` },
                { id: 'weekly', label: `Semana (${periodStatistics.currentKeys.weekly})` },
                { id: 'monthly', label: `Mes (${periodStatistics.currentKeys.monthly})` },
              ] as const).map(tab => (
                <button
                  key={tab.id}
                  onClick={() => handleSelectPeriod(tab.id, 'CURRENT')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono border transition-colors ${
                    periodScale === tab.id && selectedPeriodKey === 'CURRENT'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50 font-bold'
                      : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <select
                value={selectedPeriodKey}
                onChange={(e) => handleSelectPeriod(periodScale, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-black/70 text-slate-200 border border-white/15 focus:outline-none focus:border-emerald-500/50"
              >
                <option value="CURRENT">Periodo Actual ({periodScale === 'daily' ? periodStatistics.currentKeys.daily : periodScale === 'weekly' ? periodStatistics.currentKeys.weekly : periodStatistics.currentKeys.monthly})</option>
                {availablePeriodsForScale.map(item => (
                  <option key={item.periodKey} value={item.periodKey}>
                    {item.periodKey} · {item.totalEvaluated} dec · K1 {item.k1ProductivePct}%
                  </option>
                ))}
              </select>
            </div>
          </div>

          {periodLoading ? (
            <div className="text-xs font-mono text-slate-400 py-4 text-center">Cargando periodo guardado...</div>
          ) : activePeriodSnapshot ? (
            <div className="space-y-3">
              {/* Cabecera del periodo + Comparativa vs periodo anterior */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono bg-white/[0.02] px-3 py-2 rounded-lg border border-white/5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-white font-bold">{activePeriodSnapshot.label}</span>
                  <span className="text-slate-400">
                    ({activePeriodSnapshot.daysIncluded.length} {activePeriodSnapshot.daysIncluded.length === 1 ? 'día' : 'días'} con datos)
                  </span>
                </div>
                {activePeriodSnapshot.deltaVsPrevious ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold flex items-center gap-1 ${
                      activePeriodSnapshot.deltaVsPrevious.trendVerdict === 'MEJORA'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : activePeriodSnapshot.deltaVsPrevious.trendVerdict === 'DESMEJORA'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : 'bg-slate-800 text-slate-300 border-white/10'
                    }`}>
                      {activePeriodSnapshot.deltaVsPrevious.trendVerdict === 'MEJORA' ? <TrendingUp size={12} /> : activePeriodSnapshot.deltaVsPrevious.trendVerdict === 'DESMEJORA' ? <TrendingDown size={12} /> : null}
                      {activePeriodSnapshot.deltaVsPrevious.trendVerdict}
                    </span>
                    <span className="text-[11px] text-slate-300">{activePeriodSnapshot.deltaVsPrevious.summaryText}</span>
                    {activePeriodSnapshot.deltaVsPrevious.topRejectShift && (
                      <span className="text-[10px] text-amber-300">Rechazo: {activePeriodSnapshot.deltaVsPrevious.topRejectShift}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500">Primer periodo registrado en esta escala (sin base previa aún)</span>
                )}
              </div>

              {/* 4 bloques del periodo */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1">
                  <div className="text-[10px] uppercase text-slate-400">Decisiones del Periodo</div>
                  <div className="text-lg font-bold text-white">
                    {activePeriodSnapshot.decisions.totalEvaluated} <span className="text-xs font-normal text-slate-400">ticks</span>
                  </div>
                  <div className="text-[11px] text-emerald-300">
                    Aprobadas: <strong>{activePeriodSnapshot.decisions.totalApproved}</strong> ({activePeriodSnapshot.decisions.approvalRate}%)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Vetos: K1={activePeriodSnapshot.decisions.k1RejectionsCount} · K2={activePeriodSnapshot.decisions.k2RejectionsCount} · C7={activePeriodSnapshot.decisions.c7RejectionsCount}
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-cyan-500/20 bg-cyan-950/10 space-y-1">
                  <div className="text-[10px] uppercase text-cyan-300">Productividad K1 (hasta 25p)</div>
                  <div className="text-lg font-bold text-white">
                    {activePeriodSnapshot.k1.global.productivePct}% <span className="text-xs font-normal text-slate-400">(&gt;=5p: {activePeriodSnapshot.k1.global.productiveCount}/{activePeriodSnapshot.k1.global.evaluatedWithBars})</span>
                  </div>
                  <div className="text-[11px] text-cyan-200">
                    MFE medio: <strong>{activePeriodSnapshot.k1.global.avgMfePips ?? 'N/A'}p</strong> · MAE: <strong>{activePeriodSnapshot.k1.global.avgMaePips ?? 'N/A'}p</strong>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    K1 aprobadas={activePeriodSnapshot.k1.totalK1Events} · &gt;=10p={activePeriodSnapshot.k1.global.goodCount} · 25p={activePeriodSnapshot.k1.global.hit25Count}
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-indigo-500/20 bg-indigo-950/10 space-y-1">
                  <div className="text-[10px] uppercase text-indigo-300">Alineación de Pilares</div>
                  {activePeriodSnapshot.alignment.h1TrendVsDir && (
                    <div className="text-[11px] text-slate-200">
                      1H Trend+Dir: <strong className="text-sky-300">{activePeriodSnapshot.alignment.h1TrendVsDir.alignedPct}%</strong> (conf: {activePeriodSnapshot.alignment.h1TrendVsDir.conflicts})
                    </div>
                  )}
                  <div className="text-[11px] text-slate-200">
                    Trigger+Micro: <strong className="text-indigo-300">{activePeriodSnapshot.alignment.triggerVsMicro.alignedPct}%</strong> ({activePeriodSnapshot.alignment.triggerVsMicro.alignedDirectional}/{activePeriodSnapshot.alignment.triggerVsMicro.totalComparable})
                  </div>
                  <div className="text-[11px] text-slate-200">
                    15M Trend+Dir: <strong className="text-cyan-300">{activePeriodSnapshot.alignment.m15TrendVsDir.alignedPct}%</strong> (conf: {activePeriodSnapshot.alignment.m15TrendVsDir.conflicts})
                  </div>
                  <div className="text-[11px] text-slate-200">
                    5M Trend+Dir: <strong className="text-emerald-300">{activePeriodSnapshot.alignment.m5TrendVsDir.alignedPct}%</strong> (conf: {activePeriodSnapshot.alignment.m5TrendVsDir.conflicts})
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-amber-500/20 bg-amber-950/10 space-y-1">
                  <div className="text-[10px] uppercase text-amber-300">N-GEO-05 Muros en Periodo</div>
                  <div className="text-[11px] text-slate-200">
                    ROMPE: <strong className="text-emerald-300">{activePeriodSnapshot.ngeo05.rompeCount}</strong> · NO_ROMPE: <strong className="text-rose-300">{activePeriodSnapshot.ngeo05.noRompeCount}</strong>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    ExPost OK: <strong>{activePeriodSnapshot.ngeo05.exPost.rompeConfirmada + activePeriodSnapshot.ngeo05.exPost.noRompeAcertado}</strong> · Falsas: <strong className="text-rose-300">{activePeriodSnapshot.ngeo05.exPost.falsaRuptura + activePeriodSnapshot.ngeo05.exPost.frenoFalso}</strong>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Micro a favor={activePeriodSnapshot.ngeo05.microNotes.conjuntoAFavor} · Aviso freno={activePeriodSnapshot.ngeo05.microNotes.avisoFrenoContraMuro}
                  </div>
                </div>
              </div>

              {/* Tira evolutiva rápida de semanas/meses previos */}
              {availablePeriodsForScale.length > 0 && (
                <div className="pt-2 border-t border-white/5">
                  <div className="text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                    Comparativa Histórica ({periodScale === 'daily' ? 'Últimos Días' : periodScale === 'weekly' ? 'Semanas (Lun–Dom)' : 'Meses Acumulados'}) — clic para inspeccionar:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availablePeriodsForScale.slice(0, 8).map(item => {
                      const isSel =
                        selectedPeriodKey === item.periodKey ||
                        (selectedPeriodKey === 'CURRENT' && item.periodKey === activePeriodSnapshot.periodKey);
                      return (
                        <button
                          key={item.periodKey}
                          onClick={() => handleSelectPeriod(periodScale, item.periodKey)}
                          className={`px-2 py-1 rounded border text-[10px] font-mono transition-colors ${
                            isSel
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                              : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="font-bold">{item.periodKey}</span> · {item.totalEvaluated}t · K1:{item.k1ProductivePct}% · MFE:{item.k1AvgMfePips ?? '?'}p
                          {item.trendVerdict !== 'SIN_BASE' && (
                            <span className={`ml-1 ${
                              item.trendVerdict === 'MEJORA' ? 'text-emerald-400' : item.trendVerdict === 'DESMEJORA' ? 'text-rose-400' : 'text-slate-400'
                            }`}>
                              [{item.trendVerdict}]
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ── Tarjetas de Resumen Ejecutivo (Métricas Rápidas) ──────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Evaluaciones */}
        <div className="p-4 rounded-xl border bg-black/40 border-white/5 flex flex-col justify-between">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            <Layers size={14} className="text-slate-400" />
            Decisiones Únicas
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white font-mono">
              {stats?.totalEvaluated ?? 0}
            </span>
            <span className="text-xs text-slate-500">ticks auditados</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Trazabilidad limpia sin ruidos C0-C5</div>
        </div>

        {/* Aprobadas Totales */}
        <button
          onClick={() => setFilter(filter === 'APROBADAS' ? 'ALL' : 'APROBADAS')}
          className={`p-4 rounded-xl border text-left transition-all ${
            filter === 'APROBADAS'
              ? 'bg-emerald-950/40 border-emerald-500/50 shadow-lg shadow-emerald-950/30'
              : 'bg-black/40 border-white/5 hover:border-emerald-500/30 hover:bg-emerald-950/10'
          }`}
        >
          <div className="text-emerald-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            <CheckCircle size={14} />
            Aprobación Total
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-400 font-mono">
              {stats?.totalApproved ?? 0}
            </span>
            <span className="text-xs text-emerald-500/70 font-mono">
              ({stats?.approvalRate ?? 0}%)
            </span>
          </div>
          <div className="mt-2 text-xs text-emerald-400/80">K1 + K2 Aprobadas simultáneamente</div>
        </button>

        {/* Rechazos K1 */}
        <button
          onClick={() => setFilter(filter === 'RECHAZOS_K1' ? 'ALL' : 'RECHAZOS_K1')}
          className={`p-4 rounded-xl border text-left transition-all ${
            filter === 'RECHAZOS_K1'
              ? 'bg-amber-950/40 border-amber-500/50 shadow-lg shadow-amber-950/30'
              : 'bg-black/40 border-white/5 hover:border-amber-500/30 hover:bg-amber-950/10'
          }`}
        >
          <div className="text-amber-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            <Brain size={14} />
            Rechazos K1
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-400 font-mono">
              {stats?.k1RejectionsCount ?? 0}
            </span>
            <span className="text-xs text-amber-500/70 font-mono">
              ({stats?.totalEvaluated ? Math.round(((stats.k1RejectionsCount || 0) / stats.totalEvaluated) * 100) : 0}%)
            </span>
          </div>
          <div className="mt-2 text-xs text-amber-400/80">Dirección Neutral o Convicción &lt; 40%</div>
        </button>

        {/* Rechazos K2 */}
        <button
          onClick={() => setFilter(filter === 'RECHAZOS_K2' ? 'ALL' : 'RECHAZOS_K2')}
          className={`p-4 rounded-xl border text-left transition-all ${
            filter === 'RECHAZOS_K2'
              ? 'bg-purple-950/40 border-purple-500/50 shadow-lg shadow-purple-950/30'
              : 'bg-black/40 border-white/5 hover:border-purple-500/30 hover:bg-purple-950/10'
          }`}
        >
          <div className="text-purple-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            <Layers size={14} />
            Rechazos K2
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-purple-400 font-mono">
              {stats?.k2RejectionsCount ?? 0}
            </span>
            <span className="text-xs text-purple-400/80 font-mono">
              ({stats?.totalEvaluated ? Math.round(((stats.k2RejectionsCount || 0) / stats.totalEvaluated) * 100) : 0}%)
            </span>
          </div>
          <div className="mt-2 text-xs text-purple-300">Muro Inmediato o TP Insuficiente</div>
        </button>
      </div>

      {/* ── Sección Intermedia: Ranking y Matriz de Horarios ──────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel Izquierdo: Top Causas de Rechazo */}
        <div className="bg-black/40 border border-white/5 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 size={16} className="text-amber-400" />
              Ranking de Razones de Rechazo (K1 y K2)
            </h3>
            <span className="text-xs text-slate-500 font-mono">Filtros Cuánticos Activos</span>
          </div>

          <div className="space-y-4 flex-1">
            {(!stats?.rejectionRanking || stats.rejectionRanking.length === 0) ? (
              <div className="text-center py-8 text-slate-500 text-xs italic">
                No hay rechazos registrados en las decisiones auditadas.
              </div>
            ) : (
              stats.rejectionRanking.map((rank, idx) => {
                const isK2 = rank.code.includes('SPACE') || rank.code.includes('TP_TOO_SMALL') || rank.code.includes('GEOMETRY');
                const isK1 = rank.code.includes('DIRECTION') || rank.code.includes('CONVICTION');

                return (
                  <div key={rank.code} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-bold ${
                          isK2 ? 'text-purple-400' : (isK1 ? 'text-amber-400' : 'text-slate-400')
                        }`}>
                          #{idx + 1}
                        </span>
                        <span className="text-slate-200 font-medium">{rank.label}</span>
                      </div>
                      <span className="font-mono text-slate-400">
                        {rank.count} ({rank.percentage}%)
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, Math.max(5, rank.percentage))}%` }}
                        className={`h-full rounded-full transition-all duration-500 ${
                          isK2 ? 'bg-gradient-to-r from-purple-500 to-indigo-500' : 'bg-gradient-to-r from-amber-500 to-red-500'
                        }`}
                      />
                    </div>

                    {rank.sampleDetail && (
                      <div className="text-[11px] text-slate-500 italic truncate font-mono">
                        Ej: {rank.sampleDetail}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Panel Derecho: Matriz por Sesión de Mercado */}
        <div className="bg-black/40 border border-white/5 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Globe size={16} className="text-blue-400" />
              Comportamiento por Sesión de Mercado
            </h3>
            <span className="text-xs text-slate-500">Horarios UTC</span>
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            {[
              { id: 'LONDRES', label: 'Londres', hours: '07:00 - 12:00 UTC' },
              { id: 'OVERLAP_NY_LDN', label: 'Overlap NY-LDN', hours: '12:00 - 16:00 UTC' },
              { id: 'NUEVA_YORK', label: 'Nueva York', hours: '16:00 - 21:00 UTC' },
              { id: 'ASIA_OTRO', label: 'Asia / Otros', hours: '21:00 - 07:00 UTC' },
            ].map(sess => {
              const data = stats?.sessionBreakdown?.[sess.id] || { total: 0, approved: 0, rejected: 0, topRejectReason: 'N/A' };
              const isSelected = selectedSession === sess.id;

              return (
                <button
                  key={sess.id}
                  onClick={() => setSelectedSession(isSelected ? 'ALL' : sess.id)}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    isSelected
                      ? 'bg-blue-950/40 border-blue-500/60 shadow-md shadow-blue-950/30'
                      : 'bg-white/[0.02] border-white/5 hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{sess.label}</span>
                    <span className="text-[10px] text-slate-500 font-mono">{sess.hours}</span>
                  </div>

                  <div className="mt-2 text-xs font-mono text-slate-300">
                    Total: <strong className="text-white">{data.total}</strong>{' '}
                    <span className="text-emerald-400 text-[11px]">({data.approved} apr</span> /{' '}
                    <span className="text-amber-400 text-[11px]">{data.rejected} rech)</span>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-400 truncate">
                    <span className="text-slate-500">Causa común: </span>
                    <span className="text-slate-300 font-medium">{data.topRejectReason}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Registro Forense: Últimos 100 Eventos Soberanos ──────── */}
      <div className="bg-black/40 border border-white/5 rounded-xl overflow-hidden shadow-xl">
        {/* Barra de Filtros y Búsqueda */}
        <div className="p-4 border-b border-white/5 bg-white/[0.01] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Filter size={14} />
              Filtrar:
            </span>
            <button
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === 'ALL' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white bg-black/30'
              }`}
            >
              Todos ({events.length})
            </button>
            <button
              onClick={() => setFilter('APROBADAS')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === 'APROBADAS' ? 'bg-emerald-600 text-white' : 'text-emerald-400/80 hover:text-emerald-300 bg-emerald-950/20'
              }`}
            >
              Aprobación Total ({events.filter(e => e.status === 'APROBADA').length})
            </button>
            <button
              onClick={() => setFilter('RECHAZOS_K1')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === 'RECHAZOS_K1' ? 'bg-amber-600 text-white' : 'text-amber-400/80 hover:text-amber-300 bg-amber-950/20'
              }`}
            >
              Rechazos K1 ({events.filter(e => e.decisionLayer === 'K1').length})
            </button>
            <button
              onClick={() => setFilter('RECHAZOS_K2')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === 'RECHAZOS_K2' ? 'bg-purple-600 text-white' : 'text-purple-400/80 hover:text-purple-300 bg-purple-950/20'
              }`}
            >
              Rechazos K2 ({events.filter(e => e.decisionLayer === 'K2').length})
            </button>

            {selectedSession !== 'ALL' && (
              <span className="ml-2 text-xs px-2 py-0.5 rounded bg-blue-500/20 border border-blue-500/40 text-blue-300 flex items-center gap-1">
                Sesión: {selectedSession}
                <button onClick={() => setSelectedSession('ALL')} className="hover:text-white ml-1">✕</button>
              </span>
            )}
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Buscar por par, razón o ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-black/30 border border-white/10 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 w-64"
            />
          </div>
        </div>

        {/* Tabla de Registros */}
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-white/5 text-xs uppercase text-slate-400 sticky top-0 backdrop-blur-md z-10 border-b border-white/5">
              <tr>
                <th className="px-4 py-3 font-medium">Hora / Sesión</th>
                <th className="px-4 py-3 font-medium">Activo & Estilo</th>
                <th className="px-4 py-3 font-medium">Veredicto Soberano</th>
                <th className="px-4 py-3 font-medium">Razón del Sistema (Causa Soberana)</th>
                <th className="px-4 py-3 font-medium text-center">Convicción</th>
                <th className="px-4 py-3 font-medium text-right">Detalle</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/5">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500 text-xs">
                    No se encontraron decisiones soberanas que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                pagedEvents.map((item) => {
                  const isApproved = item.status === 'APROBADA';
                  const isExpanded = expandedId === item.id;

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => toggleExpand(item.id)}
                        className={`hover:bg-white/[0.03] transition-colors cursor-pointer ${
                          isExpanded ? 'bg-white/[0.04]' : ''
                        }`}
                      >
                        {/* 1. Hora / Sesión */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 text-white font-mono text-xs">
                              <Clock size={12} className="text-slate-400" />
                              {formatDate(item.timestamp)}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {item.session.replace('_', ' ')}
                            </span>
                          </div>
                        </td>

                        {/* 2. Activo & Estilo */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-xs">{item.symbol}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                              {item.style}
                            </span>
                          </div>
                        </td>

                        {/* 3. Veredicto Soberano (K1 vs K2 vs C7 vs TOTAL) */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isApproved ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              <CheckCircle size={12} />
                              {item.decisionLayer === 'TOTAL' ? 'APROBADA TOTAL MT5' : 'APROBADA K1+K2'} {item.action && `(${item.action})`}
                            </span>
                          ) : item.decisionLayer === 'K2' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                              <Layers size={12} />
                              RECHAZO K2 (GEOMETRÍA)
                            </span>
                          ) : item.decisionLayer === 'C7' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                              <ShieldAlert size={12} />
                              RECHAZO C7 (RIESGO)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              <Brain size={12} />
                              RECHAZO K1 (DIRECCIÓN)
                            </span>
                          )}
                        </td>

                        {/* 4. Razón del Sistema (Causa Soberana) */}
                        <td className="px-4 py-3">
                          {isApproved ? (
                            <div className="text-xs text-slate-300">
                              <span className="text-emerald-300 font-medium">{item.approvalReason}</span>
                            </div>
                          ) : item.decisionLayer === 'K2' ? (
                            <div className="flex flex-col gap-0.5">
                              <div className="text-xs font-semibold text-purple-300 flex items-center gap-1.5">
                                <Layers size={12} className="text-purple-400 shrink-0" />
                                {item.rejectCode}
                              </div>
                              <div className="text-xs text-slate-300 font-mono truncate max-w-md">
                                {item.rejectDetail}
                              </div>
                              <div className="text-[11px] text-emerald-400/80 font-mono">
                                ✓ K1 validó: {item.k1Status}
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-0.5">
                              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                                <AlertTriangle size={12} className="text-amber-400 shrink-0" />
                                {item.rejectCode}
                              </div>
                              <div className="text-xs text-slate-300 font-mono truncate max-w-md">
                                {item.rejectDetail}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                ✕ K2: No evaluado (parada por K1)
                              </div>
                            </div>
                          )}
                        </td>

                        {/* 5. Convicción */}
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          {item.conviction != null ? (
                            <div className="inline-flex flex-col items-center">
                              <span className={`text-xs font-mono font-bold ${
                                isApproved ? 'text-emerald-400' : (item.decisionLayer === 'K2' ? 'text-purple-400' : 'text-amber-400')
                              }`}>
                                {item.conviction}%
                              </span>
                              <div className="w-12 h-1 bg-slate-800 rounded-full overflow-hidden mt-1">
                                <div
                                  className={`h-full ${
                                    isApproved ? 'bg-emerald-500' : (item.decisionLayer === 'K2' ? 'bg-purple-500' : 'bg-amber-500')
                                  }`}
                                  style={{ width: `${item.conviction}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-600 text-xs">—</span>
                          )}
                        </td>

                        {/* 6. Botón Detalle */}
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(item.id);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </td>
                      </tr>

                      {/* Fila Desplegable: Detalle Forense Completo */}
                      {isExpanded && (
                        <tr className="bg-slate-950/60 border-t border-b border-indigo-500/20">
                          <td colSpan={6} className="p-4">
                            <div className="bg-black/50 border border-white/5 rounded-xl p-4 space-y-4">
                              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                                <div className="text-xs font-bold text-indigo-400 flex items-center gap-2">
                                  <Sparkles size={14} />
                                  TRAZABILIDAD SECUENCIAL DEL TICK (K1 ➔ K2 ➔ C7)
                                </div>
                                <div className="flex items-center gap-2">
                                  {item.forensic && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopyForensic(item.id, item.forensic);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 text-[10px] font-mono transition-colors"
                                    >
                                      {copiedId === item.id ? <Check size={11} /> : <Copy size={11} />}
                                      {copiedId === item.id ? 'Copiado' : 'Copiar Resumen Forense'}
                                    </button>
                                  )}
                                  <span className="text-[11px] font-mono text-slate-500">ID: {item.id}</span>
                                </div>
                              </div>

                              {/* Radiografía C5 + Dirección + Muros + Trigger + Eventos Muro/Rebote del Tick */}
                              {item.forensic && (
                                <ForensicRadarPanel forensic={item.forensic} compact={false} />
                              )}

                              {/* Pipeline de 3 Pasos */}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                {/* Paso 1: K1 */}
                                <div className={`p-3 rounded-lg border ${
                                  item.decisionLayer === 'K1'
                                    ? 'bg-amber-950/20 border-amber-500/40 text-amber-300'
                                    : 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                                }`}>
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                      1. K1 Masa Encefálica
                                    </span>
                                    <Brain size={14} />
                                  </div>
                                  <div className="mt-1 font-mono font-bold text-xs">
                                    {item.k1Status || 'N/A'}
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {(item.c6_neuronas || item.neuronas)?.length || 7} Neuronas C6 (Consenso de 3 Estrategias)
                                  </div>
                                </div>

                                {/* Paso 2: K2 */}
                                <div className={`p-3 rounded-lg border ${
                                  item.decisionLayer === 'K2'
                                    ? 'bg-purple-950/20 border-purple-500/40 text-purple-300'
                                    : item.decisionLayer === 'K1'
                                    ? 'bg-black/30 border-white/5 text-slate-500'
                                    : 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                                }`}>
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                      2. K2 Geometría
                                    </span>
                                    <Layers size={14} />
                                  </div>
                                  <div className="mt-1 font-mono font-bold text-xs truncate">
                                    {item.k2Status || 'N/A'}
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    4 Neuronas Geométricas (Muros, Liquidez, TP/SL)
                                  </div>
                                </div>

                                {/* Paso 3: C7 */}
                                <div className={`p-3 rounded-lg border ${
                                  item.decisionLayer === 'TOTAL'
                                    ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                                    : item.decisionLayer === 'C7'
                                    ? 'bg-blue-950/30 border-blue-500/40 text-blue-300'
                                    : 'bg-black/30 border-white/5 text-slate-500'
                                }`}>
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                      3. C7 Gestión de Riesgo
                                    </span>
                                    <ShieldCheck size={14} />
                                  </div>
                                  <div className="mt-1 font-mono font-bold text-xs">
                                    {item.decisionLayer === 'TOTAL'
                                      ? 'APROBADA PARA EJECUCIÓN MT5'
                                      : item.decisionLayer === 'C7'
                                      ? 'VETADA POR RIESGO/BROKER (DRE)'
                                      : item.status === 'APROBADA'
                                      ? 'PENDIENTE EVALUACIÓN C7'
                                      : 'NO EVALUADA (VETO PREVIO K1/K2)'}
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    DRE, Exposición de Cuenta y Dispatch
                                  </div>
                                </div>
                              </div>

                              {/* Narrativa Cuántica */}
                              {item.narrative ? (
                                <div>
                                  <div className="text-[11px] uppercase font-semibold text-slate-400 tracking-wider mb-1">
                                    Narrativa Cuántica (Veredicto):
                                  </div>
                                  <p className="text-xs text-slate-200 bg-black/40 p-3 rounded-lg border border-white/5 leading-relaxed font-mono">
                                    {item.narrative}
                                  </p>
                                </div>
                              ) : (
                                <div className="text-xs text-slate-500 italic flex items-center gap-2">
                                  <Info size={14} />
                                  Decisión registrada bajo el protocolo determinista de 9 capas.
                                </div>
                              )}

                              {/* 1. Alerta de Filtro K1 (Peligro Claro / Suicidio Detectado) */}
                              {(item.c6_k1_filtros?.activo || item.rejectCode === 'CLEAR_HAZARD_REVERSAL') && (
                                <div className="bg-rose-950/30 p-3 rounded-lg border border-rose-500/50 space-y-1.5">
                                  <div className="flex items-center gap-2 text-rose-400 font-bold text-xs uppercase tracking-wider">
                                    <ShieldAlert size={14} className="text-rose-400" />
                                    Escudo Preventivo K1 Activado: CLEAR_HAZARD_REVERSAL
                                  </div>
                                  <p className="text-xs text-rose-200 font-mono">
                                    {item.c6_k1_filtros?.detalle || item.rejectDetail || 'Impulso débil/agotado contra señal activa de giro o muro inmediato en la cara.'}
                                  </p>
                                  {item.c6_k1_filtros?.factoresDetonantes?.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-1">
                                      {item.c6_k1_filtros.factoresDetonantes.map((f: string, idx: number) => (
                                        <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-rose-900/60 text-rose-200 font-mono border border-rose-700/40">
                                          ⚠ {f}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* 2. Desglose de K1: Consenso Nuevo o 5 Bloques Legado */}
                              {(item.c6_k1_analisis?.blocks || item.k1Output?.trail?.blocks) ? (() => {
                                const b = item.c6_k1_analisis?.blocks || item.k1Output?.trail?.blocks;
                                return (
                                  <div className="bg-white/[0.02] p-3 rounded-lg border border-white/5 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] uppercase font-semibold text-indigo-400 tracking-wider">
                                        Lóbulo Derecho: 5 Bloques Tácticos de K1 (Legado)
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-400">
                                        Ambición TP: <strong className="text-amber-300">{item.c6_k1_analisis?.tpAmbition || item.k1Output?.tpAmbition || 'CORTA'}</strong>
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px] font-mono">
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">1. Dirección M5</span>
                                        <span className={b.direction?.verdict === 'BUY' ? 'text-emerald-400 font-bold' : (b.direction?.verdict === 'SELL' ? 'text-rose-400 font-bold' : 'text-slate-400')}>
                                          {b.direction?.verdict || 'NEUTRAL'}
                                        </span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">2. Fuerza (40%)</span>
                                        <span className={b.strength?.verdict === 'FUERTE' ? 'text-emerald-400 font-bold' : (b.strength?.verdict === 'MODERADA' ? 'text-cyan-300 font-bold' : 'text-amber-400')}>
                                          {b.strength?.verdict || 'N/A'}
                                        </span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">3. Contexto (30%)</span>
                                        <span className={b.context?.verdict === 'LIMPIO' ? 'text-emerald-400 font-bold' : (b.context?.verdict === 'NORMAL' ? 'text-slate-300' : 'text-rose-400')}>
                                          {b.context?.verdict || 'N/A'}
                                        </span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">4. Espacio (20%)</span>
                                        <span className={b.space?.verdict === 'AMPLIO' ? 'text-emerald-400 font-bold' : (b.space?.verdict === 'MODERADO' ? 'text-slate-300' : 'text-amber-400')}>
                                          {b.space?.verdict || 'N/A'}
                                        </span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">5. Riesgo (10%)</span>
                                        <span className={b.risk?.verdict === 'BAJO' ? 'text-emerald-400 font-bold' : (b.risk?.verdict === 'MODERADO' ? 'text-slate-300' : 'text-rose-400')}>
                                          {b.risk?.verdict || 'N/A'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })() : (item.c6_k1_analisis || item.k1Output) && (() => {
                                const k1Trail = item.k1Output?.trail || {};
                                const radar = item.k1Output?.radarResult || k1Trail.radarResult || {};
                                const supp: string[] = item.c6_k1_analisis?.supportingFactors || k1Trail.supportingFactors || [];
                                const opp: string[] = item.c6_k1_analisis?.opposingFactors || k1Trail.opposingFactors || [];
                                const seeking: string[] = radar?.report?.seeking || [];
                                const naList: string[] = radar?.report?.notApplicable || [];
                                return (
                                  <div className="bg-white/[0.02] p-3 rounded-lg border border-indigo-500/20 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] uppercase font-semibold text-indigo-400 tracking-wider">
                                        K1 Consenso de Estrategias (Sin Re-puntuación)
                                      </span>
                                      <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
                                        <span>Acción: <strong className={item.action === 'BUY' ? 'text-emerald-400' : item.action === 'SELL' ? 'text-rose-400' : 'text-amber-300'}>{item.action || 'HOLD'}</strong></span>
                                        <span>Razón: <strong className="text-slate-200">{radar?.reason || item.rejectCode || 'OK'}</strong></span>
                                        <span>Ambición TP: <strong className="text-amber-300">{item.c6_k1_analisis?.tpAmbition || item.k1Output?.tpAmbition || 'N/A'}</strong></span>
                                      </div>
                                    </div>
                                    {supp.length > 0 && (
                                      <div className="space-y-1">
                                        <div className="text-[10px] uppercase text-emerald-400 font-semibold">Estrategias a Favor (ENTRY_FOUND):</div>
                                        <div className="flex flex-wrap gap-1.5">
                                          {supp.map((s, idx) => (
                                            <span key={idx} className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-500/30">
                                              ✓ {s}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                    {(opp.length > 0 || seeking.length > 0 || naList.length > 0) && (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] font-mono">
                                        {(seeking.length > 0 || opp.length > 0) && (
                                          <div className="bg-black/30 p-2 rounded border border-amber-500/20 space-y-1">
                                            <span className="text-amber-300 uppercase font-semibold block">Esperando Confirmación / Frenos:</span>
                                            {(seeking.length > 0 ? seeking : opp).map((txt, idx) => (
                                              <div key={idx} className="text-slate-300">• {txt}</div>
                                            ))}
                                          </div>
                                        )}
                                        {naList.length > 0 && (
                                          <div className="bg-black/30 p-2 rounded border border-white/10 space-y-1">
                                            <span className="text-slate-400 uppercase font-semibold block">No Aplicables:</span>
                                            {naList.map((txt, idx) => (
                                              <div key={idx} className="text-slate-400">• {txt}</div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* 3. Agrimensura Geométrica K2 (Lóbulo Izquierdo) */}
                              {(item.c6_k2_agrimensura || item.k2Output) && (() => {
                                const k2 = item.c6_k2_agrimensura || item.k2Output;
                                const cal = item.k2Output?.trail?.calibration || {};
                                const wallDist = k2.wallDistance ?? cal.wall_distance ?? null;
                                const sl = k2.slFinal ?? cal.final_sl ?? item.k2Output?.trail?.slFinal;
                                const tp = k2.finalTP ?? cal.final_tp ?? null;
                                const rr = k2.finalRR ?? cal.final_rr ?? null;
                                const statusK2 = k2.status || item.k2Output?.status;

                                return (
                                  <div className="bg-white/[0.02] p-3 rounded-lg border border-purple-500/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] uppercase font-semibold text-purple-300 tracking-wider">
                                        Lóbulo Izquierdo: Agrimensura y Geometría K2
                                      </span>
                                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                                        statusK2?.startsWith('OK') ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40' : 'bg-purple-950/60 text-purple-300 border border-purple-500/40'
                                      }`}>
                                        Estado: <strong>{statusK2 || 'N/A'}</strong>
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px] font-mono">
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">Muro Inmediato</span>
                                        <span className="text-purple-300 font-bold">{wallDist != null ? `${Number(wallDist).toFixed(1)} pips` : 'Despejado'}</span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">Buffer Recorte</span>
                                        <span className="text-slate-300 font-bold">-0.8 pips</span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">TP Final</span>
                                        <span className="text-emerald-400 font-bold">{tp != null ? `${Number(tp).toFixed(1)} pips` : 'N/A'}</span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">SL Estructural</span>
                                        <span className="text-rose-400 font-bold">{sl != null ? `${Number(sl).toFixed(1)} pips` : 'N/A'}</span>
                                      </div>
                                      <div className="bg-black/30 p-2 rounded border border-white/5">
                                        <span className="text-slate-500 block text-[9px] uppercase">Ratio R:R</span>
                                        <span className="text-cyan-300 font-bold">{rr != null ? `1:${Number(rr).toFixed(2)}` : 'N/A'}</span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* 4. Detalle Completo de las Neuronas C6 (5 Estrategias + 4 Geométricas) */}
                              {(item.c6_neuronas || item.neuronas) && Array.isArray(item.c6_neuronas || item.neuronas) && (() => {
                                const allNeurons: any[] = item.c6_neuronas || item.neuronas;
                                const strategyIds = new Set(['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura']);
                                const strategies = allNeurons.filter(n => strategyIds.has(n.id || n.questionId));
                                const others = allNeurons.filter(n => !strategyIds.has(n.id || n.questionId));

                                return (
                                  <div className="bg-white/[0.02] p-3 rounded-lg border border-white/5 space-y-3">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] uppercase font-semibold text-slate-300 tracking-wider">
                                        Capa 6 — Radiografía Completa ({allNeurons.length} Neuronas)
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500">
                                        Estrategias: {strategies.length} | Geométricas/Sensores: {others.length}
                                      </span>
                                    </div>

                                    {strategies.length > 0 && (
                                      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-3">
                                        {strategies.map((n: any, idx: number) => {
                                          const meta = n.metadata || {};
                                          const statusStr = meta.status || n.value || n.interpretation || 'NOT_APPLICABLE';
                                          const verdictStr = meta.verdict || n.nullReason || '';
                                          const waitingFor: string[] = Array.isArray(meta.waiting_for) ? meta.waiting_for : [];
                                          const missingFields: string[] = Array.isArray(meta.missing_fields) ? meta.missing_fields : [];
                                          const checks: any[] = Array.isArray(meta.trace?.checks) ? meta.trace.checks : [];
                                          const warnings: string[] = Array.isArray(meta.trace?.warnings) ? meta.trace.warnings : [];
                                          const notAppReason = meta.not_applicable_reason || n.nullReason;
                                          const entryInfo = meta.entry;

                                          const cardBorder =
                                            statusStr === 'ENTRY_FOUND' ? 'border-emerald-500/40 bg-emerald-950/15' :
                                            statusStr === 'SEEKING_ENTRY' ? 'border-amber-500/40 bg-amber-950/15' :
                                            'border-white/10 bg-black/40';
                                          const badgeClass =
                                            statusStr === 'ENTRY_FOUND' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                                            statusStr === 'SEEKING_ENTRY' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' :
                                            'bg-slate-800 text-slate-400 border-slate-700';

                                          return (
                                            <div key={idx} className={`p-3 rounded-lg border space-y-2 ${cardBorder}`}>
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="font-mono font-bold text-xs text-white">{n.id || n.questionId}</span>
                                                <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${badgeClass}`}>
                                                  {statusStr}
                                                </span>
                                              </div>

                                              {verdictStr && (
                                                <div className="text-[11px] font-mono text-slate-300">
                                                  Veredicto: <strong className="text-white">{verdictStr}</strong>
                                                </div>
                                              )}

                                              {entryInfo && (
                                                <div className="text-[11px] font-mono px-2 py-1 rounded bg-emerald-950/50 border border-emerald-500/30 text-emerald-300">
                                                  Entrada: <strong>{entryInfo.direction}</strong> ({entryInfo.motivo})
                                                </div>
                                              )}

                                              {notAppReason && (
                                                <div className="text-[10px] font-mono px-2 py-1 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                                                  Descarte: {notAppReason}
                                                </div>
                                              )}

                                              {waitingFor.length > 0 && (
                                                <div className="flex flex-wrap gap-1">
                                                  {waitingFor.map((w, wIdx) => (
                                                    <span key={wIdx} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/30">
                                                      ⏳ {w}
                                                    </span>
                                                  ))}
                                                </div>
                                              )}

                                              {missingFields.length > 0 && (
                                                <div className="text-[10px] font-mono text-rose-300">
                                                  Faltan campos: {missingFields.join(', ')}
                                                </div>
                                              )}

                                              {warnings.length > 0 && (
                                                <div className="text-[10px] font-mono text-amber-300/80">
                                                  ⚠ {warnings.join(' | ')}
                                                </div>
                                              )}

                                              {checks.length > 0 ? (
                                                <div className="pt-1 border-t border-white/5 space-y-1 max-h-52 overflow-y-auto pr-1">
                                                  {checks.map((ck, cIdx) => {
                                                    const ok = ck.passed === true;
                                                    const fail = ck.passed === false;
                                                    const icon = ok ? '✓' : fail ? '✕' : '•';
                                                    const rowColor = ok ? 'text-emerald-300/90' : fail ? 'text-rose-300 font-semibold' : 'text-slate-400';
                                                    const ckName = ck.id ?? ck.name ?? 'CHECK';
                                                    const ckActual = ck.value !== undefined ? ck.value : ck.actual;
                                                    const ckExpected = ck.threshold !== undefined ? ck.threshold : ck.expected;
                                                    const actualTxt = typeof ckActual === 'object' && ckActual !== null
                                                      ? JSON.stringify(ckActual)
                                                      : String(ckActual ?? 'null');
                                                    return (
                                                      <div key={cIdx} className={`text-[10px] font-mono leading-snug ${rowColor}`}>
                                                        <span>{icon} {ckName}: </span>
                                                        <span className="text-slate-300 break-all">{actualTxt}</span>
                                                        {ckExpected != null && <span className="text-slate-500"> (esp: {typeof ckExpected === 'object' ? JSON.stringify(ckExpected) : String(ckExpected)})</span>}
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              ) : (
                                                <div className="text-[10px] font-mono text-slate-500">
                                                  Implicaciones: {Array.isArray(n.implications) ? n.implications.join(', ') : 'N/A'}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {others.length > 0 && (
                                      <div className="space-y-1.5">
                                        <div className="text-[10px] uppercase font-semibold text-slate-400">
                                          Neuronas Geométricas / Auxiliares ({others.length})
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                                          {others.map((n: any, idx: number) => {
                                            const interp = n.interpretation || 'NEUTRAL';
                                            const colorClass =
                                              interp === 'FAVORABLE' ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40' :
                                              interp === 'ADVERSE' ? 'bg-rose-950/60 text-rose-300 border-rose-500/40' :
                                              interp === 'CONDITIONAL' ? 'bg-amber-950/60 text-amber-300 border-amber-500/40' :
                                              'bg-slate-900 text-slate-400 border-slate-700/40';
                                            const detailText = n.nullReason || (Array.isArray(n.implications) ? n.implications.join(', ') : '');
                                            return (
                                              <div key={idx} className={`px-2 py-1 rounded border flex items-center gap-1.5 ${colorClass}`} title={detailText}>
                                                <span className="font-bold">{n.id || n.questionId}</span>
                                                <span className="text-[9px] opacity-85">
                                                  {n.value != null ? String(n.value) : interp}
                                                </span>
                                                {detailText && <span className="text-[9px] opacity-60">[{detailText}]</span>}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1 text-xs">
                                <div className="bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                                  <span className="text-slate-500 text-[10px] uppercase block">Sesión UTC:</span>
                                  <span className="text-white font-mono font-medium">{item.session}</span>
                                </div>
                                <div className="bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                                  <span className="text-slate-500 text-[10px] uppercase block">Veredicto Soberano:</span>
                                  <span className={`font-mono font-medium ${
                                    item.decisionLayer === 'TOTAL' ? 'text-emerald-400' : (item.decisionLayer === 'K2' ? 'text-purple-400' : 'text-amber-400')
                                  }`}>
                                    {item.verdictLabel || item.status}
                                  </span>
                                </div>
                                <div className="bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                                  <span className="text-slate-500 text-[10px] uppercase block">Bloque Responsable:</span>
                                  <span className="text-amber-400 font-mono font-medium">{item.blockingBlock || (item.decisionLayer === 'K2' ? 'SPACE / GEOMETRY' : 'N/A')}</span>
                                </div>
                                <div className="bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                                  <span className="text-slate-500 text-[10px] uppercase block">Timestamp Iso:</span>
                                  <span className="text-slate-300 font-mono text-[11px] truncate block">{item.timestampIso}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar totalItems={filteredEvents.length} page={decisionsPage} onPageChange={setDecisionsPage} accent="indigo" />
      </div>
      </>
      )}
    </div>
  );
}
