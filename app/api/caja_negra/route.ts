import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';
import {
  processForensicNarrator,
  type ForensicNarratorPayload,
  type NarratorInputTick,
} from './ForensicNarrator';
import {
  processNGeo05Narrator,
  type NGeo05NarratorPayload,
  type NGeo05NarratorInputTick,
} from './NGeo05Narrator';
import {
  processTrendDirectionNarrator,
  type TrendDirectionPayload,
  type TDTickStrategyInput,
  type TDTickNeuronRawState,
  type TDEventNeuronCode,
  type TDEventDirection,
} from './TrendDirectionNarrator';
import {
  processK1OutcomeAnalysis,
  type K1OutcomeAnalysisPayload,
} from './K1OutcomeAnalyzer';
import {
  processPeriodStatistics,
  type PeriodScale,
  type PeriodStatisticsPayload,
} from './PeriodPartitioner';
import {
  loadNarradorLateralPayload,
  type NarradorLateralDashboardPayload,
} from './NarradorLateralReader';
import { MODO_GOBIERNO_CAPA6_VIGENTE } from '@/app/services/trading/library/narradores_globales/contratos/NarradorGlobalTypes';

export const dynamic = 'force-dynamic';

const DATA_DIR = nexusPath('CAJA_NEGRA');
const NARRADOR_LATERAL_DIR = nexusPath('CAJA_NEGRA', 'narradores_globales', 'lateralidad');
const PANEL_STORAGE_DIR = nexusPath('CAJA_NEGRA', 'panel_caja_negra');
const APPROVED_NEURONS_FILE = path.join(PANEL_STORAGE_DIR, 'aprobados_neuronas.json');
const DECISIONS_BOOK_FILE = path.join(PANEL_STORAGE_DIR, 'libro_decisiones.json');
const CLUSTERS_BOOK_FILE = path.join(PANEL_STORAGE_DIR, 'libro_clusters.json');
const MAX_BOOK_TICKS = 500;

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
  // Detalle específico por Capa (K1 vs K2 vs C7)
  k1Status?: string;
  k2Status?: string;
  // Específico para Rechazos
  rejectCode?: string;
  rejectDetail?: string;
  finalStatus?: string;
  blockingBlock?: string;
  narrative?: string | null;
  // Específico para Aprobaciones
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

export interface ClusterAuditPayload {
  totalC5Ticks: number;
  pullback: ClusterSideSummary;
  reversion: ClusterSideSummary;
  events: ClusterAuditTicket[];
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

/**
 * Clasifica la sesión de mercado según la hora UTC del trade
 */
function inferSessionFromTime(timestampMs: number): 'LONDRES' | 'OVERLAP_NY_LDN' | 'NUEVA_YORK' | 'ASIA_OTRO' {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'ASIA_OTRO';
  const hourUTC = new Date(timestampMs).getUTCHours();
  if (hourUTC >= 12 && hourUTC < 16) return 'OVERLAP_NY_LDN';
  if (hourUTC >= 7 && hourUTC < 12) return 'LONDRES';
  if (hourUTC >= 16 && hourUTC < 21) return 'NUEVA_YORK';
  return 'ASIA_OTRO';
}

/**
 * Mapeo de códigos crudos a etiquetas humanas en español
 */
function humanizeRejectCode(code: string): string {
  const map: Record<string, string> = {
    'REJECT_NO_SPACE': 'Sin Espacio Geométrico (Muro Inmediato K2)',
    'NO_SOVEREIGN_DIRECTION': 'Sin Dirección Soberana M5 (Neutral/Hold K1)',
    'REJECT_TP_TOO_SMALL': 'Take Profit Insuficiente (< 2 pips K2)',
    'CONVICTION_TOO_LOW': 'Sin Entrada en Estrategias C6 (0/3 en ENTRY_FOUND)',
    'HIGH_DISAGREEMENT': 'Conflicto Simultáneo BUY vs SELL entre Estrategias (K1)',
    'INVALID_NEURON_SNAPSHOT': 'Snapshot de Neuronas Inválido o Legado (K1)',
    'INVALID_SNAPSHOT_HOLD': 'Snapshot de Neuronas Inválido o Legado (K1)',
    'FRICTION_EXCEEDS_THRUST': 'Fricción Excede al Empuje (Conveniencia K1)',
    'CLEAR_HAZARD_REVERSAL': 'Peligro Claro: Impulso Agotado vs Muro Inmediato (K1)',
    'REJECTED_GEOMETRY': 'Rechazo por Barrera Geométrica K2',
    'REJECT_REGIME': 'Régimen de Mercado No Favorable',
    'REJECT_SPREAD': 'Spread Excesivo para Scalping',
    'REJECT_VOLATILITY': 'Volatilidad Extrema o Insuficiente',
    'REJECT_MOMENTUM': 'Agotamiento de Impulso / Inercia Débil',
    'REJECT_RISK_CAPA8': 'Bloqueo Preventivo Capa 8 (Límite Riesgo)',
    'REJECT_SESSION': 'Filtro de Horario / Fuera de Sesión',
    'REJECT_SESSION_ASIA': 'Filtro Horario Soberano C1 (Bloqueo Nocturno Asia/Tokio)',
  };
  return map[code] || code;
}

/**
 * Escanea SOLO archivos de decisión soberana final (Capa 6 y Capa 7).
 * Ignora deliberadamente toda la telemetría intermedia de Capa 0 a Capa 5
 * (C1-BLOQUEADOR, C1-OFICIAL, C2C3, CAPA0, TRACE-C4, TRACE-C5, METADATA, RAW),
 * así como carpetas de sistema como SYS, _AUDIT o panel_caja_negra.
 */
async function scanSignalFiles(baseDir: string): Promise<{
  decisionFiles: string[];
  c5Files: string[];
  neuronFiles: string[];
  ngeo05Files: string[];
}> {
  const decisionFiles: string[] = [];
  const c5Files: string[] = [];
  const neuronFiles: string[] = [];
  const ngeo05Files: string[] = [];
  if (!fs.existsSync(baseDir)) return { decisionFiles, c5Files, neuronFiles, ngeo05Files };

  const topLevel = await fs.promises.readdir(baseDir, { withFileTypes: true });

  for (const entry of topLevel) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('_') || entry.name.startsWith('.') || entry.name === 'SYS' || entry.name === 'panel_caja_negra') {
      continue;
    }

    const symbolDir = path.join(baseDir, entry.name);
    try {
      const styles = await fs.promises.readdir(symbolDir, { withFileTypes: true });
      for (const styleEntry of styles) {
        if (!styleEntry.isDirectory()) continue;
        const styleDir = path.join(symbolDir, styleEntry.name);

        const dates = await fs.promises.readdir(styleDir, { withFileTypes: true });
        for (const dateEntry of dates) {
          if (!dateEntry.isDirectory()) continue;
          const dateDir = path.join(styleDir, dateEntry.name);

          const states = await fs.promises.readdir(dateDir, { withFileTypes: true });
          for (const stateEntry of states) {
            if (!stateEntry.isDirectory()) continue;
            const stateDir = path.join(dateDir, stateEntry.name);

            const files = await fs.promises.readdir(stateDir);
            for (const f of files) {
              if (!f.endsWith('.json')) continue;

              if (f.includes('TRACE-C5-ORQUESTADOR')) {
                c5Files.push(path.join(stateDir, f));
                continue;
              }
              if (f.includes('NEURONAS-C6')) {
                neuronFiles.push(path.join(stateDir, f));
                continue;
              }
              if (f.includes('N-GEO-05')) {
                ngeo05Files.push(path.join(stateDir, f));
                continue;
              }

              // FILTRO ESTRICTO: Solo archivos de decisiones de Capa 6 (K1 & K2) y Capa 7 (Riesgo)
              const isDecisionFile =
                (f.includes('TRACE-C6') || f.includes('TRACE-C7') || f.includes('RECHAZO-C6') || f.includes('RECHAZO-C7')) &&
                !f.includes('BLOQUEADOR') &&
                !f.includes('OFICIAL') &&
                !f.includes('C2C3') &&
                !f.includes('CAPA0') &&
                !f.includes('TRACE-C4') &&
                !f.includes('TRACE-C5') &&
                !f.includes('METADATA') &&
                !f.includes('RAW');

              if (isDecisionFile) {
                decisionFiles.push(path.join(stateDir, f));
              }
            }
          }
        }
      }
    } catch {
      // Continuar con los demás directorios si hay error de I/O
    }
  }

  return { decisionFiles, c5Files, neuronFiles, ngeo05Files };
}

/**
 * Parsea y normaliza un archivo de decisión de la Caja Negra con trazabilidad K1 -> K2 -> C7
 */
function parseFile(filepath: string, content: string, mtimeMs: number): ParsedBlackboxEvent | null {
  try {
    const raw = JSON.parse(content);
    const parts = filepath.split(path.sep);
    const filename = path.basename(filepath);

    let symbol = 'UNKNOWN';
    let style = 'UNKNOWN';

    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === 'CAJA_NEGRA' && i + 1 < parts.length) {
        symbol = parts[i + 1] || 'UNKNOWN';
        if (i + 2 < parts.length) style = parts[i + 2] || 'UNKNOWN';
        break;
      }
    }

    const folderState = parts[parts.length - 2]?.toUpperCase() || '';
    const rawStatus = (raw.status || folderState).toUpperCase();

    let status: 'APROBADA' | 'RECHAZADA' | 'ERROR' = 'RECHAZADA';
    if (rawStatus.includes('APROB') || folderState.includes('APROB') || filename.includes('TRACE-')) {
      status = 'APROBADA';
    } else if (rawStatus.includes('ERROR') || folderState.includes('ERROR')) {
      status = 'ERROR';
    } else {
      status = 'RECHAZADA';
    }

    // Timestamp de máxima precisión
    let ts = mtimeMs;
    if (raw.blackbox_timestamp) {
      const parsed = Date.parse(raw.blackbox_timestamp);
      if (!isNaN(parsed)) ts = parsed;
    } else if (raw.trace?.k1Output?.trail?.timestamp) {
      ts = raw.trace.k1Output.trail.timestamp;
    } else if (raw.timestamp) {
      ts = typeof raw.timestamp === 'number' ? raw.timestamp : Date.parse(raw.timestamp);
    }

    const session = inferSessionFromTime(ts);
    const trace = raw.trace || {};
    const k1 = trace.k1Output || {};
    const k2 = trace.k2Output || null;

    let decisionLayer: 'K1' | 'K2' | 'C7' | 'TOTAL' = 'K1';
    let verdictLabel = '';
    let k1Status = '';
    let k2Status = '';

    const event: ParsedBlackboxEvent = {
      id: raw.id || trace.traceId || path.basename(filepath, '.json'),
      status,
      decisionLayer: 'K1',
      verdictLabel: '',
      timestamp: ts,
      timestampIso: new Date(ts).toISOString(),
      session,
      symbol,
      style,
    };

    if (status === 'APROBADA') {
      const isC7 = filename.includes('TRACE-C7') || raw.id?.includes('C7');
      decisionLayer = isC7 ? 'TOTAL' : 'K2';
      verdictLabel = isC7 ? 'APROBACIÓN TOTAL MT5 (K1 + K2 + C7)' : 'APROBADA K1+K2 (PENDIENTE C7)';

      event.action = trace.action || k1.action || 'BUY';
      event.conviction = trace.market_regime_confidence ? Math.round(trace.market_regime_confidence * 100) : (k1.conviction ? Math.round(k1.conviction * 100) : 85);
      event.marketRegime = trace.market_regime || 'RANDOM';
      event.regimeConfidence = event.conviction;
      event.volatilityZ = trace.volatility_z != null ? Number(Number(trace.volatility_z).toFixed(2)) : null;
      event.atrPips = trace.atr_pips != null ? Number(Number(trace.atr_pips).toFixed(1)) : null;

      k1Status = `APROBADA (${event.action} ${event.conviction}%)`;
      k2Status = 'APROBADA (GEOMETRÍA Y TP/SL VÁLIDOS)';
      
      const k2Agri = trace.c6_k2_agrimensura;
      const k1Ana = trace.c6_k1_analisis;
      const tpAmb = k1Ana?.tpAmbition || k1.tpAmbition || 'CORTA';
      const finalTp = k2Agri?.finalTP ?? k2?.trail?.calibration?.final_tp ?? k2?.tp_pips;
      const finalSl = k2Agri?.slFinal ?? k2?.trail?.calibration?.final_sl ?? k2?.sl_pips;
      const wallDist = k2Agri?.wallDistance ?? k2?.trail?.calibration?.wall_distance;

      if (finalTp != null && finalSl != null) {
        event.approvalReason = `K1: ${event.action} (${event.conviction}% | Ambición ${tpAmb}) | K2: SL ${finalSl}p / TP ${finalTp}p (Muro: ${wallDist != null ? wallDist + 'p' : 'libre'})`;
      } else {
        event.approvalReason = `K1: ${event.action} (${event.conviction}% | Ambición ${tpAmb}) | K2: Espacio libre y límites técnicos aprobados`;
      }
      event.narrative = k1.trail?.narrative || trace.narrative || null;
    } else if (status === 'RECHAZADA') {
      const rejectCode = trace.rejectCode || trace.finalStatus || 'RECHAZO_GENERAL';
      event.rejectCode = rejectCode;
      event.rejectDetail = trace.rejectDetail || trace.blockReason || 'Decisión de parada por control cuántico';
      event.finalStatus = trace.finalStatus || 'REJECTED';

      event.action = k1.action || 'HOLD';
      event.conviction = k1.conviction != null ? Math.round(k1.conviction * 100) : null;

      const trail = k1.trail || {};
      event.narrative = trail.narrative || trace.rejectDetail || null;

      // Determinar qué bloque o motivo frenó en Capa 6 (soporte nuevo K1 + legado 5 bloques)
      if (trail.blocks) {
        const blocks = trail.blocks;
        if (blocks.space?.verdict === 'SIN_ESPACIO') event.blockingBlock = 'SPACE';
        else if (blocks.direction?.verdict === 'NEUTRAL' || blocks.direction?.verdict === 'HOLD') event.blockingBlock = 'DIRECTION';
        else if (blocks.strength?.verdict === 'DEBIL' || blocks.strength?.verdict === 'AGOTADA') event.blockingBlock = 'STRENGTH';
        else if (blocks.risk?.verdict === 'ALTO') event.blockingBlock = 'RISK';
        else if (blocks.context?.verdict === 'SUCIO') event.blockingBlock = 'CONTEXT';
      } else {
        const rawNeurons = trace.c6_neuronas || trace.neuronas || [];
        const stratImps = Array.isArray(rawNeurons)
          ? rawNeurons
              .filter((n: any) => ['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura'].includes(n?.id))
              .flatMap((n: any) => Array.isArray(n?.implications) ? n.implications : [])
          : [];
        if (stratImps.includes('TRIGGER_CONFIRMATION')) event.blockingBlock = 'STRENGTH';
        else if (stratImps.includes('NO_SPACE_FOR_SCALP')) event.blockingBlock = 'SPACE';
        else if (stratImps.includes('DIRECTION_ALIGNMENT') || stratImps.includes('DIRECTION_CONFLICT')) event.blockingBlock = 'DIRECTION';
        else if (stratImps.includes('HOSTILE_ENVIRONMENT')) event.blockingBlock = 'RISK';
        else if (stratImps.includes('RANGE_CONTEXT') || stratImps.includes('SOLO_M15_ESPERANDO_M5')) event.blockingBlock = 'CONTEXT';
      }

      const isK2Reject = 
        filename.includes('RECHAZO-C6-K2') ||
        rejectCode === 'REJECT_NO_SPACE' || 
        rejectCode === 'REJECT_TP_TOO_SMALL' || 
        rejectCode === 'REJECTED_GEOMETRY' ||
        Boolean(k2 && typeof k2.status === 'string' && k2.status.startsWith('REJECT'));

      const isC7Reject = 
        filename.includes('RECHAZO-C7') || 
        rejectCode.includes('RISK_CAPA7') || 
        rejectCode.includes('RISK_CAPA8');

      if (isK2Reject) {
        decisionLayer = 'K2';
        verdictLabel = 'RECHAZADA POR K2 (GEOMETRÍA)';
        const act = k1.action || 'BUY';
        const convStr = event.conviction ? ` ${event.conviction}%` : '';
        k1Status = `APROBADA (${act}${convStr})`;
        k2Status = rejectCode === 'REJECT_NO_SPACE'
          ? 'RECHAZO: MURO INMEDIATO (SIN ESPACIO)'
          : (rejectCode === 'REJECT_TP_TOO_SMALL' ? 'RECHAZO: TP INSUFICIENTE (< 2 PIPS)' : humanizeRejectCode(rejectCode));
      } else if (isC7Reject) {
        decisionLayer = 'C7';
        verdictLabel = 'RECHAZADA POR CAPA 7 (RIESGO)';
        k1Status = 'APROBADA';
        k2Status = 'APROBADA';
      } else if (rejectCode === 'CLEAR_HAZARD_REVERSAL') {
        decisionLayer = 'K1';
        verdictLabel = 'RECHAZADA POR K1 (FILTRO: PELIGRO CLARO)';
        k1Status = `RECHAZO: PELIGRO CLARO (${event.rejectDetail || 'Impulso débil contra giro/muro'})`;
        k2Status = 'NO EVALUADO (FRENO PREVENTIVO K1)';
      } else {
        decisionLayer = 'K1';
        verdictLabel = 'RECHAZADA POR K1 (SIN ENTRADA / CONSENSO)';
        k1Status = rejectCode === 'CONVICTION_TOO_LOW'
          ? 'HOLD: SIN ENTRY_FOUND EN ESTRATEGIAS (0/5)'
          : rejectCode === 'HIGH_DISAGREEMENT'
          ? 'HOLD: CONFLICTO BUY vs SELL ENTRE ESTRATEGIAS'
          : (rejectCode === 'INVALID_NEURON_SNAPSHOT' || rejectCode === 'INVALID_SNAPSHOT_HOLD')
          ? 'HOLD: SNAPSHOT LEGADO O INVÁLIDO'
          : (rejectCode === 'NO_SOVEREIGN_DIRECTION' ? 'RECHAZO: SIN DIRECCIÓN (HOLD M5)' : humanizeRejectCode(rejectCode));
        k2Status = 'NO EVALUADO (VETO PREVIO K1)';
      }
    }

    event.decisionLayer = decisionLayer;
    event.verdictLabel = verdictLabel;
    event.k1Status = k1Status;
    event.k2Status = k2Status;
    event.c6_neuronas = trace.c6_neuronas || trace.neuronas || null;
    event.c6_k1_analisis = trace.c6_k1_analisis || null;
    event.c6_k1_filtros = trace.c6_k1_filtros || null;
    event.c6_k2_agrimensura = trace.c6_k2_agrimensura || null;
    event.neuronas = event.c6_neuronas;
    event.pilares = trace.pilares || trace.k1Output?.trail?.tesis?.pilares || null;
    event.tesis = trace.tesis || trace.k1Output?.trail?.tesis || null;
    event.conveniencia = trace.conveniencia || trace.k1Output?.trail?.conveniencia || null;
    event.k1Output = trace.k1Output || null;
    event.k2Output = trace.k2Output || null;

    return event;
  } catch {
    return null;
  }
}

/**
 * Calcula estadísticas avanzadas y almacena el resultado en panel_caja_negra/
 */
function computeAndSaveStats(events: ParsedBlackboxEvent[]): BlackboxStats {
  const total = events.length;
  const approved = events.filter(e => e.status === 'APROBADA').length;
  const rejected = events.filter(e => e.status === 'RECHAZADA').length;

  const k1RejectionsCount = events.filter(e => e.decisionLayer === 'K1').length;
  const k2RejectionsCount = events.filter(e => e.decisionLayer === 'K2').length;
  const c7RejectionsCount = events.filter(e => e.decisionLayer === 'C7').length;

  // 1. Ranking de rechazos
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

  for (const ev of events) {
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
      label: humanizeRejectCode(code),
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
        topReason = humanizeRejectCode(rCode);
      }
    }
    sessionBreakdown[sName] = {
      total: sData.total,
      approved: sData.approved,
      rejected: sData.rejected,
      topRejectReason: topReason,
    };
  }

  const stats: BlackboxStats = {
    totalEvaluated: total,
    totalApproved: approved,
    totalRejected: rejected,
    approvalRate: total > 0 ? Number(((approved / total) * 100).toFixed(1)) : 0,
    rejectionRate: total > 0 ? Number(((rejected / total) * 100).toFixed(1)) : 0,
    k1RejectionsCount,
    k2RejectionsCount,
    c7RejectionsCount,
    rejectionRanking,
    sessionBreakdown,
    blockingBlocksRanking: blockCounts,
    lastUpdated: Date.now(),
  };

  // Guardar en panel_caja_negra (fail-silent)
  try {
    if (!fs.existsSync(PANEL_STORAGE_DIR)) {
      fs.mkdirSync(PANEL_STORAGE_DIR, { recursive: true });
    }
    const targetFile = path.join(PANEL_STORAGE_DIR, 'metricas_consolidadas.json');
    fs.promises.writeFile(targetFile, JSON.stringify(stats, null, 2), 'utf-8').catch(() => {});
  } catch {
    // Fail-silent
  }

  return stats;
}

async function statAndSortRecent(filepaths: string[], limit: number): Promise<Array<{ filepath: string; stat: fs.Stats }>> {
  const fileStats = await Promise.all(
    filepaths.map(async (filepath) => {
      try {
        const stat = await fs.promises.stat(filepath);
        return { filepath, stat };
      } catch {
        return null;
      }
    })
  );
  return fileStats
    .filter((f): f is { filepath: string; stat: fs.Stats } => f !== null)
    .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
    .slice(0, limit);
}

function extractTickKey(filepath: string, fallbackId: string): string {
  const match = filepath.match(/(TICK-\d+-\d+-\d+|SEQ-\d+)/);
  return match ? match[1] : fallbackId;
}

function extractSymbolStyleFromPath(filepath: string): { symbol: string; style: string } {
  const parts = filepath.split(path.sep);
  let symbol = 'UNKNOWN';
  let style = 'UNKNOWN';
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === 'CAJA_NEGRA' && i + 1 < parts.length) {
      symbol = parts[i + 1] || 'UNKNOWN';
      if (i + 2 < parts.length) style = parts[i + 2] || 'UNKNOWN';
      break;
    }
  }
  return { symbol, style };
}

function extractNeuronOutcome(neurons: any[], targetId: string): ClusterAuditTicket['neuronPullback'] {
  if (!Array.isArray(neurons)) return null;
  const n = neurons.find((item: any) => (item?.id || item?.questionId) === targetId);
  if (!n) return null;
  const meta = n.metadata || {};
  const imps: string[] = Array.isArray(n.implications) ? n.implications : [];
  const status = meta.status || (n.value === 'ENTRY_FOUND' || imps.includes('ENTRY_FOUND')
    ? 'ENTRY_FOUND'
    : n.interpretation === 'CONDITIONAL' || n.value === 'SEEKING_ENTRY'
      ? 'SEEKING_ENTRY'
      : 'NOT_APPLICABLE');
  const verdict = meta.verdict || String(n.value ?? status);
  const waitingFor: string[] = Array.isArray(meta.waiting_for) ? meta.waiting_for : [];
  const reason = meta.not_applicable_reason
    || n.nullReason
    || (waitingFor.length > 0 ? waitingFor.join(', ') : '')
    || imps.filter(i => !['SEEKING_ENTRY', 'NOT_APPLICABLE', 'ENTRY_FOUND', verdict].includes(i)).join(', ')
    || status;
  const checks = Array.isArray(meta.trace?.checks) ? meta.trace.checks : [];
  return { status, verdict, reason, implications: imps, checks };
}

function numOrNull(v: unknown, decimals?: number): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return decimals != null ? Number(v.toFixed(decimals)) : v;
}

async function readJsonFileSafe(filepath: string): Promise<any | null> {
  try {
    const content = await fs.promises.readFile(filepath, 'utf8');
    if (!content || content[0] === '\0') return null;
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function saveBookFileAsync(targetFile: string, data: unknown): void {
  try {
    if (!fs.existsSync(PANEL_STORAGE_DIR)) {
      fs.mkdirSync(PANEL_STORAGE_DIR, { recursive: true });
    }
    fs.promises.writeFile(targetFile, JSON.stringify(data, null, 2), 'utf-8').catch(() => {});
  } catch {
    // Fail-silent
  }
}

function extractWallsFromStructure(
  structureState: any,
  currentPrice: number | null,
): TickForensicSnapshot['walls'] {
  const empty: TickForensicSnapshot['walls'] = {
    above: [],
    below: [],
    h1: { nearestSupport: null, nearestResistance: null, supportDistPips: null, resistanceDistPips: null, corridorPips: null },
  };
  if (!structureState || typeof structureState !== 'object' || currentPrice == null || !Number.isFinite(currentPrice)) {
    return empty;
  }

  const aboveAll: WallSnapshot[] = [];
  const belowAll: WallSnapshot[] = [];
  const h1Sups: WallSnapshot[] = [];
  const h1Ress: WallSnapshot[] = [];

  const contexts: Array<{ tf: 'M5' | 'M15' | 'H1'; ctx: any; supKey: string; resKey: string }> = [
    { tf: 'M5', ctx: structureState.operational, supKey: 'operational_support_levels', resKey: 'operational_resistance_levels' },
    { tf: 'M15', ctx: structureState.tactical, supKey: 'tactical_support_levels', resKey: 'tactical_resistance_levels' },
    { tf: 'H1', ctx: structureState.macro, supKey: 'macro_support_levels', resKey: 'macro_resistance_levels' },
  ];

  for (const { tf, ctx, supKey, resKey } of contexts) {
    if (!ctx || typeof ctx !== 'object') continue;

    const rawRes = Array.isArray(ctx[resKey]) ? ctx[resKey] : [];
    for (const w of rawRes) {
      if (!w || typeof w.price !== 'number' || !Number.isFinite(w.price)) continue;
      const st = String(w.status || 'TESTED').toUpperCase();
      if (st === 'BROKEN') continue;
      const zLow = typeof w.zone_low === 'number' ? w.zone_low : w.price;
      const zHigh = typeof w.zone_high === 'number' ? w.zone_high : w.price;
      if (zHigh < currentPrice && w.price < currentPrice) continue;
      const distPips = Number((Math.max(0, zLow - currentPrice) * 10000).toFixed(1));
      const snap: WallSnapshot = {
        ref: String(w.level_ref || `${tf}_RES_${w.price.toFixed(5)}`),
        timeframe: tf,
        side: 'RESISTANCE',
        price: Number(w.price.toFixed(5)),
        zoneLow: Number(zLow.toFixed(5)),
        zoneHigh: Number(zHigh.toFixed(5)),
        distancePips: distPips,
        strength: numOrNull(w.strength, 3),
        status: st,
      };
      aboveAll.push(snap);
      if (tf === 'H1') h1Ress.push(snap);
    }

    const rawSup = Array.isArray(ctx[supKey]) ? ctx[supKey] : [];
    for (const w of rawSup) {
      if (!w || typeof w.price !== 'number' || !Number.isFinite(w.price)) continue;
      const st = String(w.status || 'TESTED').toUpperCase();
      if (st === 'BROKEN') continue;
      const zLow = typeof w.zone_low === 'number' ? w.zone_low : w.price;
      const zHigh = typeof w.zone_high === 'number' ? w.zone_high : w.price;
      if (zLow > currentPrice && w.price > currentPrice) continue;
      const distPips = Number((Math.max(0, currentPrice - zHigh) * 10000).toFixed(1));
      const snap: WallSnapshot = {
        ref: String(w.level_ref || `${tf}_SUP_${w.price.toFixed(5)}`),
        timeframe: tf,
        side: 'SUPPORT',
        price: Number(w.price.toFixed(5)),
        zoneLow: Number(zLow.toFixed(5)),
        zoneHigh: Number(zHigh.toFixed(5)),
        distancePips: distPips,
        strength: numOrNull(w.strength, 3),
        status: st,
      };
      belowAll.push(snap);
      if (tf === 'H1') h1Sups.push(snap);
    }
  }

  aboveAll.sort((a, b) => a.distancePips - b.distancePips || a.price - b.price);
  belowAll.sort((a, b) => a.distancePips - b.distancePips || b.price - a.price);
  h1Ress.sort((a, b) => a.distancePips - b.distancePips);
  h1Sups.sort((a, b) => a.distancePips - b.distancePips);

  const nearH1Sup = h1Sups[0] ?? null;
  const nearH1Res = h1Ress[0] ?? null;
  const supDist = nearH1Sup
    ? nearH1Sup.distancePips
    : numOrNull(structureState.macro?.macro_downside_structural_space_pips, 1);
  const resDist = nearH1Res
    ? nearH1Res.distancePips
    : numOrNull(structureState.macro?.macro_upside_structural_space_pips, 1);
  const corridorPips =
    nearH1Sup && nearH1Res
      ? Number(((nearH1Res.zoneLow - nearH1Sup.zoneHigh) * 10000).toFixed(1))
      : supDist != null && resDist != null
      ? Number((supDist + resDist).toFixed(1))
      : null;

  return {
    above: aboveAll.slice(0, 3),
    below: belowAll.slice(0, 3),
    h1: {
      nearestSupport: nearH1Sup,
      nearestResistance: nearH1Res,
      supportDistPips: supDist,
      resistanceDistPips: resDist,
      corridorPips,
    },
  };
}

function extractNGeo05Snapshot(ngeo05Trace: any): TickForensicSnapshot['ngeo05'] {
  if (!ngeo05Trace || typeof ngeo05Trace !== 'object') return null;
  const out = ngeo05Trace.output || ngeo05Trace;
  const fw = out?.first_wall || null;
  const nw = out?.next_wall || null;
  return {
    verdict: String(ngeo05Trace.verdict || out?.verdict || 'N/A'),
    assessmentStatus: ngeo05Trace.assessment_status || out?.assessment_status || null,
    wallSelection: ngeo05Trace.wall_selection_for_geo || null,
    k1Action: ngeo05Trace.k1_action || null,
    firstWallRef: ngeo05Trace.first_wall_ref || fw?.wall_ref || null,
    removedRefs: Array.isArray(ngeo05Trace.removed_refs) ? ngeo05Trace.removed_refs : [],
    reasonCodes: Array.isArray(out?.reason_codes) ? out.reason_codes : [],
    firstWall: fw
      ? {
          ref: fw.wall_ref || null,
          timeframe: fw.primary_timeframe || fw.timeframe || null,
          distancePips: numOrNull(fw.distance_to_zone_pips ?? fw.distance_pips, 1),
          strength: numOrNull(fw.strength, 3),
          zoneLow: numOrNull(fw.zone_low, 5),
          zoneHigh: numOrNull(fw.zone_high, 5),
        }
      : null,
    nextWall: nw
      ? {
          ref: nw.wall_ref || null,
          timeframe: nw.primary_timeframe || nw.timeframe || null,
          distancePips: numOrNull(nw.distance_to_zone_pips ?? nw.distance_pips, 1),
          strength: numOrNull(nw.strength, 3),
          zoneLow: numOrNull(nw.zone_low, 5),
          zoneHigh: numOrNull(nw.zone_high, 5),
        }
      : null,
  };
}

function extractStrategyHighlights(
  c5Trace: any,
  neuronsList: any[],
): TickForensicSnapshot['strategyHighlights'] {
  const findMeta = (id: string) => {
    if (!Array.isArray(neuronsList)) return null;
    const n = neuronsList.find((item: any) => (item?.id || item?.questionId) === id);
    return n?.metadata || null;
  };

  // 02_reversion + cluster reversion
  const m02 = findMeta('02_reversion');
  const rvOp = c5Trace?.reversion_state?.operational;
  const rvTac = c5Trace?.reversion_state?.tactical;
  const rvEv = rvOp?.eventActive ? rvOp.reversalEvent : rvTac?.eventActive ? rvTac.reversalEvent : (rvOp?.reversalEvent || rvTac?.reversalEvent);
  const rvEntry = m02?.entry;
  const reversion =
    m02 || rvEv
      ? {
          status: m02?.status || 'N/A',
          direction: rvEntry?.direction || m02?.seeking_direction || null,
          motivo: rvEntry?.motivo || m02?.not_applicable_reason || null,
          wallSide: rvEntry?.level?.side || rvEv?.zoneType || null,
          zoneLower: numOrNull(rvEntry?.level?.zone_lower, 5),
          zoneUpper: numOrNull(rvEntry?.level?.zone_upper, 5),
          phase: rvEntry?.event?.phase || rvEv?.phase || null,
          confirmed: typeof rvEntry?.event?.confirmed === 'boolean' ? rvEntry.event.confirmed : null,
          candlesTracked: numOrNull(rvEntry?.event?.candles_tracked),
          clusterPhase: rvEv?.phase && rvEv.phase !== 'NONE' ? rvEv.phase : null,
          clusterDir: rvEv?.direction && rvEv.direction !== 'NONE' ? rvEv.direction : null,
          clusterZoneRef: rvEv?.zoneRef || null,
        }
      : null;

  // 05_ruptura
  const m05 = findMeta('05_ruptura');
  const rEntry = m05?.entry;
  const rChecks: any[] = Array.isArray(m05?.checks) ? m05.checks : [];
  const findCheck05 = (id: string) => rChecks.find((c: any) => (c?.id || c?.key) === id)?.value;
  const chkWallBreak = findCheck05('WALL_BREAK');
  const chkWatch = findCheck05('WATCH_WINDOW');
  const chkReject = findCheck05('WALL_REJECTION');
  const rupturaDir = rEntry?.direction || m05?.seeking_direction || null;
  const ruptura = m05
    ? {
        status: m05.status || 'N/A',
        direction: rupturaDir,
        wallSide: rEntry?.wall?.side || (chkWallBreak ? (rupturaDir === 'BUY' ? 'RESISTENCIA' : rupturaDir === 'SELL' ? 'SOPORTE' : null) : null),
        zoneLow: numOrNull(rEntry?.wall?.zone_low ?? chkWallBreak?.near, 5),
        zoneHigh: numOrNull(rEntry?.wall?.zone_high ?? chkWallBreak?.far, 5),
        wallStrength: numOrNull(rEntry?.wall?.strength, 3),
        pressCount: numOrNull(rEntry?.press?.press_count ?? chkWatch?.press_count),
        breakCloses: numOrNull(rEntry?.press?.break_closes ?? chkWallBreak?.break_closes ?? chkWatch?.break_closes),
        failedBreaks: numOrNull(rEntry?.press?.failed_breaks ?? chkReject?.failed_breaks),
        watchCandle: numOrNull(rEntry?.press?.watch_candle ?? chkWatch?.watch),
        refSource: rEntry?.context?.ref_source || null,
      }
    : null;

  // 04_rebote + event_memory
  const m04 = findMeta('04_rebote');
  const rbEntry = m04?.entry;
  const rawEvents: any[] = Array.isArray(c5Trace?.event_memory?.events) ? c5Trace.event_memory.events : [];
  const reboundEvents = rawEvents.filter((e: any) => String(e?.event_type || '').startsWith('REJECTION_'));
  const activeLevels = reboundEvents.slice(0, 4).map((e: any) => ({
    eventId: String(e.event_id || ''),
    type: String(e.event_type || ''),
    price: numOrNull(e.price_level, 5),
    status: e.status || null,
    barsAgo: numOrNull(e.bars_ago),
  }));
  const rebote =
    m04 || reboundEvents.length > 0
      ? {
          status: m04?.status || 'N/A',
          direction: rbEntry?.direction || m04?.seeking_direction || null,
          levelSide: rbEntry?.level?.side || null,
          levelPrice: numOrNull(rbEntry?.level?.price, 5),
          zoneLower: numOrNull(rbEntry?.level?.zone_lower, 5),
          zoneUpper: numOrNull(rbEntry?.level?.zone_upper, 5),
          eventType: rbEntry?.event?.event_type || null,
          barsAgo: numOrNull(rbEntry?.event?.bars_ago),
          strength: numOrNull(rbEntry?.event?.strength, 2),
          displacementAtr: numOrNull(rbEntry?.event?.displacement_atr, 2),
          activeReboundsCount: reboundEvents.length,
          activeLevels,
        }
      : null;

  // 03_pullback
  const m03 = findMeta('03_pullback');
  const pbOpEv = c5Trace?.pullback_state?.operational?.pullback_event;
  const pbTacEv = c5Trace?.pullback_state?.tactical?.pullback_event;
  const pullback =
    m03 || pbOpEv?.exists || pbTacEv?.exists
      ? {
          status: m03?.status || 'N/A',
          direction: m03?.entry?.direction || m03?.seeking_direction || pbOpEv?.trend_direction || null,
          clusterPhase: pbOpEv?.exists ? pbOpEv.phase : null,
          clusterM15Phase: pbTacEv?.exists ? pbTacEv.phase : null,
          zoneRef: pbOpEv?.destination_zone?.zone_ref || pbOpEv?.origin_zone?.zone_ref || null,
        }
      : null;

  return { reversion, ruptura, rebote, pullback };
}

function buildForensicSnapshot(
  c5Trace: any | null,
  ngeo05Trace: any | null,
  neuronsList: any[],
): TickForensicSnapshot | null {
  if (!c5Trace && !ngeo05Trace) return null;

  const currentPrice = numOrNull(c5Trace?.current_price, 5);
  const c1 = c5Trace?.c1_payload || {};
  const tr = c5Trace?.trend_state || {};
  const h1T = tr.macro_h1 || {};
  const m15T = tr.tactical_m15 || {};
  const m5T = tr.operational_m5 || {};

  // Direction state (soporte contrato nuevo y legado)
  const ds = c5Trace?.direction_state || {};
  const d1 = ds.macro || {};
  const d15 = ds.tactical || {};
  const d5 = ds.operational || {};
  const dMicro = ds.micro || null;

  const d1Dir = typeof d1.direction === 'string' ? d1.direction : 'N/A';
  const d1Score = numOrNull(d1.directional_score, 2);
  const d1Clear = typeof d1.is_direction_clear === 'boolean' ? d1.is_direction_clear : null;
  const d1StrengthClass = d1.directional_strength?.classification || null;
  const d1StrengthVal = numOrNull(d1.directional_strength?.adx, 1);
  const d1PersistenceClass = d1.directional_persistence?.classification || null;
  const d1Er = numOrNull(d1.directional_persistence?.efficiency_ratio, 2);
  const d1Exh = d1.directional_exhaustion?.state || null;

  const d15Dir = typeof d15.direction === 'string'
    ? d15.direction
    : d15.direction?.value || 'N/A';
  const d15Score = numOrNull(d15.directional_score, 2);
  const d15Clear = typeof d15.is_direction_clear === 'boolean'
    ? d15.is_direction_clear
    : (d15.direction?.state === 'DIRECCIONAL' ? true : null);
  const d15StrengthClass = d15.directional_strength?.classification || d15.direction?.strength || null;
  const d15StrengthVal = numOrNull(d15.directional_strength?.adx ?? d15.estimation?.confidence, 1);
  const d15PersistenceClass = d15.directional_persistence?.classification || null;
  const d15Er = numOrNull(d15.directional_persistence?.efficiency_ratio, 2);
  const d15Exh = d15.directional_exhaustion?.state || null;

  const d5Dir = typeof d5.direction === 'string' ? d5.direction : 'N/A';
  const d5Score = numOrNull(d5.directional_score, 2);
  const d5Clear = typeof d5.is_direction_clear === 'boolean' ? d5.is_direction_clear : null;
  const d5StrengthClass = d5.directional_strength?.classification || null;
  const d5StrengthVal = numOrNull(d5.directional_strength?.adx ?? d5.direction_confidence, 1);
  const d5PersistenceClass = d5.directional_persistence?.classification || null;
  const d5Er = numOrNull(d5.directional_persistence?.efficiency_ratio, 2);
  const d5Exh = d5.directional_exhaustion?.state || null;

  const microSnap = dMicro
    ? {
        direction: String(dMicro.micro_direction || 'NEUTRAL'),
        state: dMicro.micro_directional_state || null,
        score: numOrNull(dMicro.micro_directional_score, 2),
        strengthScore: numOrNull(dMicro.micro_directional_strength_score, 2),
        strengthClass: dMicro.micro_directional_strength_class || null,
        consistency: numOrNull(dMicro.micro_directional_consistency, 2),
        run: numOrNull(dMicro.micro_directional_run),
        roc: numOrNull(dMicro.micro_roc, 4),
      }
    : null;

  // Trigger state
  const imp = c5Trace?.trigger_state?.impulse || {};
  const td = imp.trigger_data || {};
  const ep = c5Trace?.trigger_state?.entryPrecision || {};
  const ms = c5Trace?.trigger_state?.microstructure || {};

  return {
    market: {
      currentPrice,
      atrPips: numOrNull(c1.atr_pips, 1),
      spreadPips: numOrNull(c1.spread_pips, 2),
      marketRegime: c1.market_regime || null,
      volatilityZ: numOrNull(c1.volatility_z, 2),
    },
    trends: {
      h1: {
        direction: h1T.macro_trend_direction || 'N/A',
        strengthClass: h1T.macro_trend_strength_class || null,
        exhaustionLevel: h1T.macro_exhaustion_level || null,
        lateralSubtype: h1T.macro_lateral_subtype || null,
      },
      m15: {
        direction: m15T.trend_direction || 'N/A',
        phase: m15T.trend_phase || null,
        forceScore: numOrNull(m15T.force_score, 2),
        forceClass: m15T.force_classification || null,
        ageCandles: numOrNull(m15T.trend_age_candles),
        exhausted: typeof m15T.exhaustion_detected === 'boolean' ? m15T.exhaustion_detected : null,
      },
      m5: {
        direction: m5T.trend_direction || 'N/A',
        phase: m5T.trend_phase || null,
        forceScore: numOrNull(m5T.force_score, 2),
        forceClass: m5T.force_classification || null,
        ageCandles: numOrNull(m5T.trend_age_candles),
        exhausted: typeof m5T.exhaustion_detected === 'boolean' ? m5T.exhaustion_detected : null,
      },
    },
    directions: {
      h1: {
        direction: d1Dir,
        score: d1Score,
        clear: d1Clear,
        strengthClass: d1StrengthClass,
        strengthValue: d1StrengthVal,
        persistenceClass: d1PersistenceClass,
        er: d1Er,
        exhaustion: d1Exh,
      },
      m15: {
        direction: d15Dir,
        score: d15Score,
        clear: d15Clear,
        strengthClass: d15StrengthClass,
        strengthValue: d15StrengthVal,
        persistenceClass: d15PersistenceClass,
        er: d15Er,
        exhaustion: d15Exh,
      },
      m5: {
        direction: d5Dir,
        score: d5Score,
        clear: d5Clear,
        strengthClass: d5StrengthClass,
        strengthValue: d5StrengthVal,
        persistenceClass: d5PersistenceClass,
        er: d5Er,
        exhaustion: d5Exh,
      },
      micro: microSnap,
    },
    trigger: {
      impulseSide: imp.impulse_side || null,
      forceState: imp.force_state || null,
      entryForceScore: numOrNull(imp.entry_force_score, 2),
      efficiencyRatio: numOrNull(imp.efficiency_ratio, 2),
      continuationCapacity: numOrNull(imp.continuation_capacity, 2),
      isImpulseReady: typeof imp.is_impulse_ready === 'boolean' ? imp.is_impulse_ready : null,
      remainingPotentialPips: numOrNull(imp.remaining_potential_pips, 1),
      projectedRunPips: numOrNull(imp.projected_run_pips, 1),
      microDirection: td.micro_direction || null,
      microForceScore: numOrNull(td.micro_force_score, 2),
      isTriggerConfirmed: typeof td.is_trigger_confirmed === 'boolean' ? td.is_trigger_confirmed : null,
      alignmentRatio: numOrNull(td.alignment_ratio, 2),
      timingScore: numOrNull(ep.execution_timing_score, 2),
      entryQualityScore: numOrNull(ep.entry_quality_score, 2),
      fakeoutProb: numOrNull(ms.fakeout_probability, 2),
      trapRisk: numOrNull(ms.liquidity_trap_risk, 2),
    },
    walls: extractWallsFromStructure(c5Trace?.structure_state, currentPrice),
    ngeo05: extractNGeo05Snapshot(ngeo05Trace),
    strategyHighlights: extractStrategyHighlights(c5Trace, neuronsList),
  };
}

async function buildClusterAudit(
  c5Files: Array<{ filepath: string; stat: fs.Stats }>,
  neuronFiles: Array<{ filepath: string; stat: fs.Stats }>,
  tickMap: Map<string, ParsedBlackboxEvent>,
): Promise<{
  payload: ClusterAuditPayload;
  neuronByTick: Map<string, any[]>;
  c5TraceByTick: Map<string, any>;
  c5MetaByTick: Map<string, { trace: any; timestamp: number; timestampIso: string }>;
}> {
  // Mapa auxiliar de NEURONAS-C6 por tickKey (inmune a la rotación de RECHAZADA/)
  const neuronByTick = new Map<string, any[]>();
  for (const item of neuronFiles) {
    const parsed = await readJsonFileSafe(item.filepath);
    const list = parsed?.trace?.neuronas || parsed?.neuronas;
    if (Array.isArray(list)) {
      const key = extractTickKey(item.filepath, parsed?.id || '');
      if (key && !neuronByTick.has(key)) neuronByTick.set(key, list);
    }
  }

  // Cargar libro persistente de clústeres para que la rotación de 40 en RECHAZADA/ no borre eventos ni finalVerdict
  const persistedClusterMap = new Map<string, ClusterAuditTicket>();
  let persistedTotalC5 = 0;
  const savedClusterBook = await readJsonFileSafe(CLUSTERS_BOOK_FILE);
  if (savedClusterBook && Array.isArray(savedClusterBook.events)) {
    persistedTotalC5 = typeof savedClusterBook.totalC5Ticks === 'number' ? savedClusterBook.totalC5Ticks : 0;
    for (const ev of savedClusterBook.events) {
      if (ev?.tickKey) persistedClusterMap.set(ev.tickKey, ev);
    }
  }
  const prevClusterCount = persistedClusterMap.size;

  const c5TraceByTick = new Map<string, any>();
  const c5MetaByTick = new Map<string, { trace: any; timestamp: number; timestampIso: string }>();
  let scannedC5Ticks = 0;

  for (const item of c5Files) {
    const raw = await readJsonFileSafe(item.filepath);
    const trace = raw?.trace || raw;
    if (!trace || typeof trace !== 'object') continue;
    scannedC5Ticks++;

    let ts = item.stat.mtimeMs;
    if (raw.blackbox_timestamp) {
      const p = Date.parse(raw.blackbox_timestamp);
      if (!isNaN(p)) ts = p;
    }

    const tickKey = extractTickKey(item.filepath, raw?.id || path.basename(item.filepath, '.json'));
    if (tickKey && !c5TraceByTick.has(tickKey)) {
      c5TraceByTick.set(tickKey, trace);
      c5MetaByTick.set(tickKey, {
        trace,
        timestamp: ts,
        timestampIso: raw.blackbox_timestamp || new Date(ts).toISOString(),
      });
    }

    const { symbol, style } = extractSymbolStyleFromPath(item.filepath);

    // Pullback C5
    const pbOp = trace.pullback_state?.operational;
    const pbTac = trace.pullback_state?.tactical;
    const pbOpEv = pbOp?.pullback_event;
    const pbTacEv = pbTac?.pullback_event;
    const pbOpPhase = pbOpEv?.exists && pbOpEv?.phase && pbOpEv.phase !== 'NONE' ? pbOpEv.phase : null;
    const pbTacPhase = pbTacEv?.exists && pbTacEv?.phase && pbTacEv.phase !== 'NONE' ? pbTacEv.phase : null;
    const hasPb = Boolean(pbOpPhase || pbTacPhase);

    // Reversion C5
    const rvOp = trace.reversion_state?.operational;
    const rvTac = trace.reversion_state?.tactical;
    const rvOpEv = rvOp?.reversalEvent;
    const rvTacEv = rvTac?.reversalEvent;
    const rvOpPhase = rvOpEv?.phase && rvOpEv.phase !== 'NONE' && rvOpEv.direction !== 'NONE' ? rvOpEv.phase : null;
    const rvTacPhase = rvTacEv?.phase && rvTacEv.phase !== 'NONE' && rvTacEv.direction !== 'NONE' ? rvTacEv.phase : null;
    const hasRv = Boolean(rvOpPhase || rvTacPhase);

    if (!hasPb && !hasRv) continue;

    const decisionEv = tickMap.get(tickKey) || null;
    const prevSaved = persistedClusterMap.get(tickKey);
    const neuronsList = decisionEv?.c6_neuronas || decisionEv?.neuronas || neuronByTick.get(tickKey) || [];
    const neuronPullback = hasPb ? extractNeuronOutcome(neuronsList, '03_pullback') : null;
    const neuronRuptura = hasPb ? extractNeuronOutcome(neuronsList, '05_ruptura') : null;
    const neuronReversion = hasRv ? extractNeuronOutcome(neuronsList, '02_reversion') : null;
    const neuronRebote = hasRv ? extractNeuronOutcome(neuronsList, '04_rebote') : null;

    let pbTicket: ClusterAuditTicket['pullback'] = null;
    if (hasPb) {
      const activeEv = pbOpPhase ? pbOpEv : pbTacEv;
      const effectivePhase = pbOpPhase || `M15:${pbTacPhase}`;
      pbTicket = {
        eventId: activeEv?.event_id || 'N/A',
        phase: pbOpPhase || 'NONE',
        m15Phase: pbTacPhase || 'NONE',
        direction: activeEv?.trend_direction || 'NONE',
        status: pbOp?.status || pbTac?.status || effectivePhase,
        zoneRef: activeEv?.destination_zone?.zone_ref || activeEv?.origin_zone?.zone_ref || 'N/A',
      };
    }

    let rvTicket: ClusterAuditTicket['reversion'] = null;
    if (hasRv) {
      const activeEv = rvOpPhase ? rvOpEv : rvTacEv;
      const effectivePhase = rvOpPhase || `M15:${rvTacPhase}`;
      rvTicket = {
        eventId: activeEv?.eventId || 'N/A',
        phase: rvOpPhase || 'NONE',
        m15Phase: rvTacPhase || 'NONE',
        direction: activeEv?.direction || 'NONE',
        zoneType: activeEv?.zoneType || 'NONE',
        zoneRef: activeEv?.zoneRef || 'N/A',
        status: rvOp?.detectionStatus || rvTac?.detectionStatus || effectivePhase,
      };
    }

    const computedVerdict = decisionEv
      ? {
          status: decisionEv.status,
          decisionLayer: decisionEv.decisionLayer,
          action: decisionEv.action || 'HOLD',
          rejectCode: decisionEv.rejectCode || null,
          rejectDetail: decisionEv.rejectDetail || null,
        }
      : prevSaved?.finalVerdict || null;

    persistedClusterMap.set(tickKey, {
      tickKey,
      timestamp: ts,
      timestampIso: new Date(ts).toISOString(),
      session: inferSessionFromTime(ts),
      symbol,
      style,
      currentPrice: typeof trace.current_price === 'number' ? trace.current_price : prevSaved?.currentPrice ?? null,
      clusterType: hasPb && hasRv ? 'AMBOS' : hasPb ? 'PULLBACK' : 'REVERSION',
      pullback: pbTicket,
      reversion: rvTicket,
      neuronPullback: neuronPullback ?? prevSaved?.neuronPullback ?? null,
      neuronRuptura: neuronRuptura ?? prevSaved?.neuronRuptura ?? null,
      neuronReversion: neuronReversion ?? prevSaved?.neuronReversion ?? null,
      neuronRebote: neuronRebote ?? prevSaved?.neuronRebote ?? null,
      finalVerdict: computedVerdict,
    });
  }

  const allClusterEvents = Array.from(persistedClusterMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, MAX_BOOK_TICKS);

  // Recalcular métricas acumuladas sobre el libro completo de clústeres (inmune a rotación)
  const pbUniqueIds = new Set<string>();
  const rvUniqueIds = new Set<string>();
  const pbUniqueSeekingIds = new Set<string>();
  const pbUniqueApprovedIds = new Set<string>();
  const rvUniqueSeekingIds = new Set<string>();
  const rvUniqueApprovedIds = new Set<string>();
  const pbByPhase: Record<string, number> = {};
  const rvByPhase: Record<string, number> = {};
  const pbReasons: Record<string, number> = {};
  const rvReasons: Record<string, number> = {};

  const pbStats: ClusterSideSummary = {
    totalClusterEvents: 0, m5ActionableCount: 0, uniqueEvents: 0,
    uniqueSeekingEvents: 0, uniqueApprovedEvents: 0,
    neuronApproved: 0, neuronSeeking: 0, neuronRejected: 0, finalApproved: 0,
    partnerStats: { id: '05_ruptura', approved: 0, seeking: 0, rejected: 0 },
    byPhase: pbByPhase, topNeuronReasons: [],
  };
  const rvStats: ClusterSideSummary = {
    totalClusterEvents: 0, m5ActionableCount: 0, uniqueEvents: 0,
    uniqueSeekingEvents: 0, uniqueApprovedEvents: 0,
    neuronApproved: 0, neuronSeeking: 0, neuronRejected: 0, finalApproved: 0,
    partnerStats: { id: '04_rebote', approved: 0, seeking: 0, rejected: 0 },
    byPhase: rvByPhase, topNeuronReasons: [],
  };

  for (const ev of allClusterEvents) {
    if (ev.pullback) {
      const effectivePhase = ev.pullback.phase !== 'NONE' ? ev.pullback.phase : `M15:${ev.pullback.m15Phase}`;
      pbStats.totalClusterEvents++;
      if (ev.pullback.phase === 'COMPLETED' || ev.pullback.phase === 'AT_DESTINATION') pbStats.m5ActionableCount++;
      const evId = ev.pullback.eventId !== 'N/A' ? ev.pullback.eventId : '';
      if (evId) pbUniqueIds.add(evId);
      pbByPhase[effectivePhase] = (pbByPhase[effectivePhase] || 0) + 1;

      if (ev.neuronPullback) {
        if (ev.neuronPullback.status === 'ENTRY_FOUND') {
          pbStats.neuronApproved++;
          if (evId) pbUniqueApprovedIds.add(evId);
        } else if (ev.neuronPullback.status === 'SEEKING_ENTRY') {
          pbStats.neuronSeeking++;
          if (evId) pbUniqueSeekingIds.add(evId);
          pbReasons[ev.neuronPullback.reason] = (pbReasons[ev.neuronPullback.reason] || 0) + 1;
        } else {
          pbStats.neuronRejected++;
          pbReasons[ev.neuronPullback.reason] = (pbReasons[ev.neuronPullback.reason] || 0) + 1;
        }
      }
      if (ev.neuronRuptura && pbStats.partnerStats) {
        if (ev.neuronRuptura.status === 'ENTRY_FOUND') {
          pbStats.partnerStats.approved++;
          if (evId) pbUniqueApprovedIds.add(evId);
        } else if (ev.neuronRuptura.status === 'SEEKING_ENTRY') {
          pbStats.partnerStats.seeking++;
          if (evId) pbUniqueSeekingIds.add(evId);
        } else {
          pbStats.partnerStats.rejected++;
        }
      }
      if (ev.finalVerdict?.status === 'APROBADA') pbStats.finalApproved++;
    }

    if (ev.reversion) {
      const effectivePhase = ev.reversion.phase !== 'NONE' ? ev.reversion.phase : `M15:${ev.reversion.m15Phase}`;
      rvStats.totalClusterEvents++;
      if (ev.reversion.phase === 'CONFIRMED' || ev.reversion.phase === 'DEVELOPING') rvStats.m5ActionableCount++;
      const evId = ev.reversion.eventId !== 'N/A' ? ev.reversion.eventId : '';
      if (evId) rvUniqueIds.add(evId);
      rvByPhase[effectivePhase] = (rvByPhase[effectivePhase] || 0) + 1;

      if (ev.neuronReversion) {
        if (ev.neuronReversion.status === 'ENTRY_FOUND') {
          rvStats.neuronApproved++;
          if (evId) rvUniqueApprovedIds.add(evId);
        } else if (ev.neuronReversion.status === 'SEEKING_ENTRY') {
          rvStats.neuronSeeking++;
          if (evId) rvUniqueSeekingIds.add(evId);
          rvReasons[ev.neuronReversion.reason] = (rvReasons[ev.neuronReversion.reason] || 0) + 1;
        } else {
          rvStats.neuronRejected++;
          rvReasons[ev.neuronReversion.reason] = (rvReasons[ev.neuronReversion.reason] || 0) + 1;
        }
      }
      if (ev.neuronRebote && rvStats.partnerStats) {
        if (ev.neuronRebote.status === 'ENTRY_FOUND') {
          rvStats.partnerStats.approved++;
          if (evId) rvUniqueApprovedIds.add(evId);
        } else if (ev.neuronRebote.status === 'SEEKING_ENTRY') {
          rvStats.partnerStats.seeking++;
          if (evId) rvUniqueSeekingIds.add(evId);
        } else {
          rvStats.partnerStats.rejected++;
        }
      }
      if (ev.finalVerdict?.status === 'APROBADA') rvStats.finalApproved++;
    }
  }

  pbStats.uniqueEvents = pbUniqueIds.size;
  pbStats.uniqueSeekingEvents = pbUniqueSeekingIds.size;
  pbStats.uniqueApprovedEvents = pbUniqueApprovedIds.size;
  rvStats.uniqueEvents = rvUniqueIds.size;
  rvStats.uniqueSeekingEvents = rvUniqueSeekingIds.size;
  rvStats.uniqueApprovedEvents = rvUniqueApprovedIds.size;
  pbStats.topNeuronReasons = Object.entries(pbReasons)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  rvStats.topNeuronReasons = Object.entries(rvReasons)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const totalC5Ticks = Math.max(scannedC5Ticks, persistedTotalC5);
  const payload: ClusterAuditPayload = {
    totalC5Ticks,
    pullback: pbStats,
    reversion: rvStats,
    events: allClusterEvents,
  };

  if (allClusterEvents.length > 0 && (allClusterEvents.length !== prevClusterCount || !fs.existsSync(CLUSTERS_BOOK_FILE))) {
    saveBookFileAsync(CLUSTERS_BOOK_FILE, payload);
  }

  return { payload, neuronByTick, c5TraceByTick, c5MetaByTick };
}

/**
 * Lee los archivos de señal, deduplica por tick para garantizar trazabilidad 1:1,
 * devuelve hasta 500 registros recientes + TODOS los aprobados (sin borrar nunca) + auditoría de clústeres C5.
 */
async function loadBlackboxPayload(
  tdDate?: string | null,
  periodScale?: PeriodScale | null,
  periodKey?: string | null,
  latEpisodeId?: string | null,
  latDate?: string | null,
) {
  const { decisionFiles, c5Files, neuronFiles, ngeo05Files } = await scanSignalFiles(DATA_DIR);

  // Todos los archivos APROBADA (TRACE-C6 / TRACE-C7) se leen siempre completos para no perder ningún aprobado histórico
  const approvedFilepaths = decisionFiles.filter(fp =>
    fp.toUpperCase().includes(`${path.sep}APROBADA${path.sep}`) || path.basename(fp).includes('TRACE-')
  );
  const recentDecisionSet = new Set<string>(approvedFilepaths);
  const [recentDecisions, recentC5, recentNeurons, recentNGeo05] = await Promise.all([
    statAndSortRecent(decisionFiles, 1500),
    statAndSortRecent(c5Files, 1500),
    statAndSortRecent(neuronFiles, 1500),
    statAndSortRecent(ngeo05Files, 1500),
  ]);
  const approvedStats = await statAndSortRecent(
    approvedFilepaths.filter(fp => !recentDecisions.some(r => r.filepath === fp)),
    approvedFilepaths.length,
  );
  const filesToRead = [...recentDecisions, ...approvedStats].filter(item => {
    if (!recentDecisionSet.has(item.filepath) && item.filepath.includes('TRACE-')) return false;
    return true;
  });

  // 0) Cargar Libro Persistente de 500 Decisiones (protege contra la rotación de 40 archivos en RECHAZADA/)
  const tickMap = new Map<string, ParsedBlackboxEvent>();
  const savedBook = await readJsonFileSafe(DECISIONS_BOOK_FILE);
  if (Array.isArray(savedBook)) {
    for (const saved of savedBook) {
      if (saved?.id) {
        const k = extractTickKey(saved.id, saved.id);
        tickMap.set(k, saved);
      }
    }
  }
  const prevBookCount = tickMap.size;
  let bookUpdated = false;

  for (const item of filesToRead) {
    try {
      const content = await fs.promises.readFile(item.filepath, 'utf8');
      const event = parseFile(item.filepath, content, item.stat.mtimeMs);
      if (!event) continue;

      const tickKey = extractTickKey(item.filepath, event.id);

      if (!tickMap.has(tickKey)) {
        tickMap.set(tickKey, event);
        bookUpdated = true;
      } else {
        // Priorizar veredicto final de C7 (Aprobación final MT5 o Veto C7) sobre C6 preliminar, conservando forensic previo si existe
        const existing = tickMap.get(tickKey)!;
        if (item.filepath.includes('TRACE-C7') || item.filepath.includes('RECHAZO-C7')) {
          tickMap.set(tickKey, { ...event, forensic: existing.forensic ?? event.forensic });
          bookUpdated = true;
        } else if (existing.decisionLayer !== 'TOTAL' && existing.decisionLayer !== 'C7') {
          tickMap.set(tickKey, { ...event, forensic: existing.forensic ?? event.forensic });
        }
      }
    } catch {
      continue;
    }
  }

  // Indexar archivos N-GEO-05 por tickKey para lectura selectiva
  const ngeo05PathByTick = new Map<string, string>();
  for (const item of recentNGeo05) {
    const key = extractTickKey(item.filepath, '');
    if (key && !ngeo05PathByTick.has(key)) {
      ngeo05PathByTick.set(key, item.filepath);
    }
  }

  // Construir auditoría de clústeres + obtener mapas C5/Neuronas en una sola lectura
  const clusterResult = await buildClusterAudit(recentC5, recentNeurons, tickMap);
  const clusterAudit = clusterResult.payload;
  const { neuronByTick, c5TraceByTick, c5MetaByTick } = clusterResult;

  // Enriquecer los ticks del libro con la fotografía forense (C5 + N-GEO-05 + Neuronas)
  const ngeo05Cache = new Map<string, any>();
  const getNGeo05Trace = async (tickKey: string) => {
    if (ngeo05Cache.has(tickKey)) return ngeo05Cache.get(tickKey);
    const p = ngeo05PathByTick.get(tickKey);
    if (!p) {
      ngeo05Cache.set(tickKey, null);
      return null;
    }
    const raw = await readJsonFileSafe(p);
    const tr = raw?.trace || raw || null;
    ngeo05Cache.set(tickKey, tr);
    return tr;
  };

  // Ordenar eventos y conservar ventana de libro de hasta 500 recientes (+ cualquier APROBADA histórica)
  const sortedBook = Array.from(tickMap.values()).sort((a, b) => b.timestamp - a.timestamp);
  const bookToKeep: ParsedBlackboxEvent[] = [];
  const keptKeys = new Set<string>();
  for (const ev of sortedBook) {
    if (bookToKeep.length < MAX_BOOK_TICKS || ev.status === 'APROBADA') {
      const tk = extractTickKey(ev.id, ev.id);
      if (
        !ev.forensic ||
        !ev.forensic.ngeo05 ||
        !ev.forensic.directions?.h1 ||
        (ev.forensic.ngeo05.firstWall && !ev.forensic.ngeo05.firstWall.timeframe)
      ) {
        const c5t = c5TraceByTick.get(tk) || null;
        const g5t = await getNGeo05Trace(tk);
        const nList = ev.c6_neuronas || ev.neuronas || neuronByTick.get(tk) || [];
        const snap = buildForensicSnapshot(c5t, g5t, nList);
        if (snap) {
          ev.forensic = snap;
          bookUpdated = true;
        }
      }
      bookToKeep.push(ev);
      keptKeys.add(tk);
    }
  }

  const allEvents = bookToKeep;
  const stats = computeAndSaveStats(allEvents);

  if (allEvents.length > 0 && (bookUpdated || allEvents.length !== prevBookCount || !fs.existsSync(DECISIONS_BOOK_FILE))) {
    saveBookFileAsync(DECISIONS_BOOK_FILE, allEvents);
  }

  // Hasta 500 señales recientes (paginadas de 100 en 100 en UI) + TODOS los aprobados por NEURONAS (ENTRY_FOUND)
  const recentEvents = allEvents.slice(0, MAX_BOOK_TICKS);
  const strategySet = new Set(['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura']);
  const neuronApprovedMap = new Map<string, ParsedBlackboxEvent>();

  // 0) Cargar histórico permanente propio del Dashboard en panel_caja_negra/aprobados_neuronas.json
  const savedApproved = await readJsonFileSafe(APPROVED_NEURONS_FILE);
  if (Array.isArray(savedApproved)) {
    for (const item of savedApproved) {
      if (item?.id) neuronApprovedMap.set(item.id, item);
    }
  }
  const prevApprovedCount = neuronApprovedMap.size;
  let approvedUpdated = false;

  // 1) Revisar archivos permanentes NEURONAS-C6-* (no se rotan en RECHAZADA/) SIN borrar metadata previa de K1/K2 si RECHAZADA ya rotó
  for (const item of recentNeurons) {
    const parsed = await readJsonFileSafe(item.filepath);
    const list = parsed?.trace?.neuronas || parsed?.neuronas;
    if (!Array.isArray(list)) continue;

    const winners = list.filter((n: any) =>
      strategySet.has(n?.id || n?.questionId) &&
      (n?.metadata?.status === 'ENTRY_FOUND' || n?.value === 'ENTRY_FOUND' || (Array.isArray(n?.implications) && n.implications.includes('ENTRY_FOUND')))
    );
    if (winners.length === 0) continue;

    const tickKey = extractTickKey(item.filepath, parsed?.id || path.basename(item.filepath, '.json'));
    const existing = neuronApprovedMap.get(tickKey);
    const linked = tickMap.get(tickKey);
    const { symbol, style } = extractSymbolStyleFromPath(item.filepath);
    let ts = item.stat.mtimeMs;
    if (parsed.blackbox_timestamp) {
      const p = Date.parse(parsed.blackbox_timestamp);
      if (!isNaN(p)) ts = p;
    }
    const firstEntry = winners[0]?.metadata?.entry;
    const neuronSummary = winners
      .map((w: any) => `${w.id || w.questionId}: ${w.metadata?.entry?.direction || w.value || 'ENTRY_FOUND'} (${w.metadata?.entry?.motivo || w.metadata?.verdict || 'ENTRY_FOUND'})`)
      .join(' | ');

    const basePrev = linked || existing || null;
    if (!existing) approvedUpdated = true;
    const forensic = existing?.forensic || linked?.forensic || buildForensicSnapshot(c5TraceByTick.get(tickKey) || null, await getNGeo05Trace(tickKey), list);
    if (forensic && !existing?.forensic) approvedUpdated = true;

    neuronApprovedMap.set(tickKey, {
      ...(existing || {}),
      ...(linked || {}),
      id: tickKey,
      status: basePrev?.status || 'APROBADA',
      decisionLayer: basePrev?.decisionLayer || 'K1',
      verdictLabel: linked
        ? `${linked.status} (${linked.decisionLayer}: ${linked.rejectCode || linked.action})`
        : existing?.verdictLabel || 'APROBADA POR NEURONA (ENTRY_FOUND)',
      timestamp: ts,
      timestampIso: new Date(ts).toISOString(),
      session: inferSessionFromTime(ts),
      symbol: basePrev?.symbol || symbol,
      style: basePrev?.style || style,
      action: firstEntry?.direction || basePrev?.action || 'BUY',
      conviction: basePrev?.conviction ?? 75,
      approvalReason: neuronSummary,
      c6_neuronas: list,
      neuronas: list,
      forensic,
    });
  }

  // 2) Complementar si algún evento en tickMap tuvo ENTRY_FOUND en neuronas pero no estuvo en recentNeurons
  for (const ev of allEvents) {
    const tickKey = extractTickKey(ev.id, ev.id);
    if (neuronApprovedMap.has(tickKey)) continue;
    const list = ev.c6_neuronas || ev.neuronas;
    if (!Array.isArray(list)) continue;
    const winners = list.filter((n: any) =>
      strategySet.has(n?.id || n?.questionId) &&
      (n?.metadata?.status === 'ENTRY_FOUND' || n?.value === 'ENTRY_FOUND' || (Array.isArray(n?.implications) && n.implications.includes('ENTRY_FOUND')))
    );
    if (winners.length > 0) {
      const neuronSummary = winners
        .map((w: any) => `${w.id || w.questionId}: ${w.metadata?.entry?.direction || w.value || 'ENTRY_FOUND'} (${w.metadata?.entry?.motivo || w.metadata?.verdict || 'ENTRY_FOUND'})`)
        .join(' | ');
      neuronApprovedMap.set(tickKey, { ...ev, id: tickKey, approvalReason: neuronSummary });
      approvedUpdated = true;
    }
  }

  const approvedEvents = Array.from(neuronApprovedMap.values()).sort((a, b) => b.timestamp - a.timestamp);

  // Persistir permanentemente en panel_caja_negra/aprobados_neuronas.json
  if (approvedEvents.length > 0 && (approvedUpdated || neuronApprovedMap.size > prevApprovedCount || !fs.existsSync(APPROVED_NEURONS_FILE))) {
    saveBookFileAsync(APPROVED_NEURONS_FILE, approvedEvents);
  }

  // Construir Estado en Vivo del último ciclo M5 (tendencias H1/M15/M5, dirección, muros, trigger y 5 neuronas)
  let liveStatus: LiveCycleStatus | null = null;
  try {
    let h1Trend = 'N/A';
    let m15Trend = 'N/A';
    let m5Trend = 'N/A';
    let liveTickKey = '';
    let liveTimestampIso = '';
    let liveSymbol = 'EURUSD';
    let liveStyle = 'SCALPING';
    let livePrice: number | null = null;
    let liveC5Trace: any = null;

    if (recentC5.length > 0) {
      const c5File = recentC5[0];
      liveTickKey = extractTickKey(c5File.filepath, path.basename(c5File.filepath, '.json'));
      const c5Raw = await readJsonFileSafe(c5File.filepath);
      liveC5Trace = c5Raw?.trace || c5TraceByTick.get(liveTickKey) || null;
      const meta = extractSymbolStyleFromPath(c5File.filepath);
      liveSymbol = meta.symbol;
      liveStyle = meta.style;
      liveTimestampIso = c5Raw?.blackbox_timestamp || new Date(c5File.stat.mtimeMs).toISOString();
      livePrice = typeof liveC5Trace?.current_price === 'number' ? liveC5Trace.current_price : null;
      h1Trend = liveC5Trace?.trend_state?.macro_h1?.macro_trend_direction || 'N/A';
      m15Trend = liveC5Trace?.trend_state?.tactical_m15?.trend_direction || 'N/A';
      m5Trend = liveC5Trace?.trend_state?.operational_m5?.trend_direction || 'N/A';
    }

    let rawNeuronList: any[] = [];
    if (recentNeurons.length > 0) {
      const nFile = recentNeurons[0];
      const nRaw = await readJsonFileSafe(nFile.filepath);
      const list = nRaw?.trace?.neuronas || nRaw?.neuronas;
      if (Array.isArray(list)) rawNeuronList = list;
      if (!liveTickKey) {
        liveTickKey = extractTickKey(nFile.filepath, nRaw?.id || path.basename(nFile.filepath, '.json'));
        const meta = extractSymbolStyleFromPath(nFile.filepath);
        liveSymbol = meta.symbol;
        liveStyle = meta.style;
        liveTimestampIso = nRaw?.blackbox_timestamp || new Date(nFile.stat.mtimeMs).toISOString();
      }
      // Fallback de tendencias desde TREND_TABLE en 01_trend_continua si C5 no estaba disponible
      if (h1Trend === 'N/A' || m15Trend === 'N/A' || m5Trend === 'N/A') {
        const n01 = rawNeuronList.find((n: any) => (n?.id || n?.questionId) === '01_trend_continua');
        const trendCheck = Array.isArray(n01?.metadata?.checks)
          ? n01.metadata.checks.find((c: any) => (c?.id || c?.key) === 'TREND_TABLE')
          : null;
        if (trendCheck?.value) {
          if (h1Trend === 'N/A' && trendCheck.value.h1) h1Trend = trendCheck.value.h1;
          if (m15Trend === 'N/A' && trendCheck.value.m15) m15Trend = trendCheck.value.m15;
          if (m5Trend === 'N/A' && trendCheck.value.m5) m5Trend = trendCheck.value.m5;
        }
      }
    }

    const liveNGeo05Trace = liveTickKey ? await getNGeo05Trace(liveTickKey) : null;
    const liveNeuronsForTick = liveTickKey && neuronByTick.has(liveTickKey) ? neuronByTick.get(liveTickKey)! : rawNeuronList;
    const liveForensic = buildForensicSnapshot(liveC5Trace, liveNGeo05Trace, liveNeuronsForTick);

    const STRATEGY_DEFS: Array<{ id: string; label: string }> = [
      { id: '01_trend_continua', label: '01 Trend Continua' },
      { id: '02_reversion', label: '02 Reversión' },
      { id: '03_pullback', label: '03 Pullback' },
      { id: '04_rebote', label: '04 Rebote' },
      { id: '05_ruptura', label: '05 Ruptura' },
    ];

    const liveNeurons: LiveNeuronStatus[] = STRATEGY_DEFS.map(def => {
      const found = rawNeuronList.find((n: any) => (n?.id || n?.questionId) === def.id);
      if (!found) {
        return {
          id: def.id,
          label: def.label,
          status: 'UNKNOWN',
          direction: 'NONE',
          verdict: 'SIN DATOS',
          waitingFor: [],
          reason: null,
        };
      }
      const meta = found.metadata || {};
      const st = (meta.status || found.value || 'UNKNOWN') as LiveNeuronStatus['status'];
      const dir = meta.entry?.direction || meta.seeking_direction || 'NONE';
      const waitingFor = Array.isArray(meta.waiting_for) ? meta.waiting_for : [];
      const reason = meta.entry?.motivo || meta.not_applicable_reason || (waitingFor.length > 0 ? waitingFor.join(', ') : null);
      return {
        id: def.id,
        label: def.label,
        status: st,
        direction: dir,
        verdict: meta.verdict || st,
        waitingFor,
        reason,
      };
    });

    if (liveTickKey || rawNeuronList.length > 0) {
      liveStatus = {
        tickKey: liveTickKey,
        timestampIso: liveTimestampIso,
        symbol: liveSymbol,
        style: liveStyle,
        currentPrice: livePrice,
        timeframes: { h1: h1Trend, m15: m15Trend, m5: m5Trend },
        neurons: liveNeurons,
        forensic: liveForensic,
      };
    }
  } catch {
    // Fail-silent
  }

  // Construir Narrador Forense + Contadores de Pilares (módulo separado ForensicNarrator.ts)
  // y Narrador dedicado de N-GEO-05 (módulo separado NGeo05Narrator.ts)
  const strategyIdsNarrator = new Set(['01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura']);
  const narratorInputs: NarratorInputTick[] = [];
  const ngeo05Inputs: NGeo05NarratorInputTick[] = [];
  const seenNGeoKeys = new Set<string>();

  for (const [tk, meta] of c5MetaByTick.entries()) {
    seenNGeoKeys.add(tk);
    const linked = tickMap.get(tk);
    const nList = linked?.c6_neuronas || linked?.neuronas || neuronByTick.get(tk) || [];
    const ngeo05Trace = await getNGeo05Trace(tk);
    const forensicSnap =
      (linked?.forensic?.directions?.h1 ? linked.forensic : null) ||
      buildForensicSnapshot(meta.trace, ngeo05Trace, nList) ||
      linked?.forensic ||
      null;

    const activeNeurons = Array.isArray(nList)
      ? nList
          .filter((n: any) => strategyIdsNarrator.has(n?.id || n?.questionId) && (n?.metadata?.status === 'ENTRY_FOUND' || n?.value === 'ENTRY_FOUND'))
          .map((n: any) => `${n.id || n.questionId}:${n?.metadata?.entry?.direction || ''}`)
      : [];
    const verdictSummary = linked
      ? `${linked.status} (${linked.decisionLayer}${linked.rejectCode ? ':' + linked.rejectCode : linked.action ? ':' + linked.action : ''})`
      : null;

    if (forensicSnap) {
      narratorInputs.push({
        tickKey: tk,
        timestamp: meta.timestamp,
        timestampIso: meta.timestampIso,
        forensic: forensicSnap,
        activeNeurons,
        verdictSummary,
      });
    }

    const pd = meta.trace?.price_data;
    const cp = numOrNull(meta.trace?.current_price) ?? numOrNull(pd?.close);
    const candle = cp != null || pd
      ? {
          open: numOrNull(pd?.open) ?? cp,
          high: numOrNull(pd?.high) ?? cp,
          low: numOrNull(pd?.low) ?? cp,
          close: numOrNull(pd?.close) ?? cp,
        }
      : null;

    const geo01Node = Array.isArray(nList) ? nList.find((n: any) => (n?.id || n?.questionId) === 'N-GEO-01') : null;
    const ngeo05Node = Array.isArray(nList) ? nList.find((n: any) => (n?.id || n?.questionId) === 'N-GEO-05') : null;
    const resolvedNGeo05 = ngeo05Trace || (ngeo05Node?.metadata ? { output: ngeo05Node.metadata, verdict: ngeo05Node.value } : null);

    const k2Agri = linked?.c6_k2_agrimensura || null;
    const k2Raw = linked?.k2Output || null;
    const k2Tech = k2Agri?.technical_limits || k2Raw?.technical_limits || null;
    const k2Summary = (k2Agri || k2Raw)
      ? {
          status: k2Agri?.status ?? k2Raw?.status ?? null,
          wallDistance: numOrNull(k2Agri?.wallDistance ?? k2Raw?.trail?.calibration?.wall_distance, 2),
          slMin: numOrNull(k2Tech?.sl_range_pips?.min, 2),
          slMax: numOrNull(k2Tech?.sl_range_pips?.max, 2),
          tpMin: numOrNull(k2Tech?.tp_range_pips?.min, 2),
          tpMax: numOrNull(k2Tech?.tp_range_pips?.max, 2),
          recommendedRR: numOrNull(k2Tech?.recommended_rr ?? k2Agri?.finalRR ?? k2Raw?.trail?.calibration?.final_rr, 2),
          finalTp: numOrNull(k2Agri?.finalTP ?? k2Raw?.trail?.calibration?.final_tp, 2),
          finalSl: numOrNull(k2Agri?.slFinal ?? k2Agri?.finalSL ?? k2Raw?.trail?.calibration?.final_sl, 2),
        }
      : null;

    const ds = meta.trace?.direction_state || {};
    ngeo05Inputs.push({
      tickKey: tk,
      timestamp: meta.timestamp,
      timestampIso: meta.timestampIso,
      dateKey: meta.timestampIso.slice(0, 10),
      session: inferSessionFromTime(meta.timestamp),
      candle,
      ngeo05Trace: resolvedNGeo05,
      directions: {
        macro: ds.macro ?? null,
        macroTrend: meta.trace?.trend_state?.macro_h1 ?? null,
        tactical: ds.tactical ?? null,
        operational: ds.operational ?? null,
        micro: ds.micro ?? null,
      },
      geo01Meta: geo01Node?.metadata ?? null,
      k2Summary,
      verdictSummary,
    });
  }

  for (const [tk, fp] of ngeo05PathByTick.entries()) {
    if (seenNGeoKeys.has(tk)) continue;
    const raw = await readJsonFileSafe(fp);
    const ngeo05Trace = raw?.trace || raw || null;
    if (!ngeo05Trace) continue;
    const ts = raw?.blackbox_timestamp ? Date.parse(raw.blackbox_timestamp) : Date.now();
    const validTs = Number.isFinite(ts) ? ts : Date.now();
    const tsIso = new Date(validTs).toISOString();
    const linked = tickMap.get(tk);
    const nList = linked?.c6_neuronas || linked?.neuronas || neuronByTick.get(tk) || [];
    const geo01Node = Array.isArray(nList) ? nList.find((n: any) => (n?.id || n?.questionId) === 'N-GEO-01') : null;
    const px = numOrNull(ngeo05Trace?.output?.first_wall?.current_price);
    ngeo05Inputs.push({
      tickKey: tk,
      timestamp: validTs,
      timestampIso: tsIso,
      dateKey: tsIso.slice(0, 10),
      session: inferSessionFromTime(validTs),
      candle: px != null ? { open: px, high: px, low: px, close: px } : null,
      ngeo05Trace,
      directions: { macro: null, macroTrend: null, tactical: null, operational: null, micro: null },
      geo01Meta: geo01Node?.metadata ?? null,
      k2Summary: null,
      verdictSummary: linked ? `${linked.status} (${linked.decisionLayer})` : null,
    });
  }

  let narrator: ForensicNarratorPayload | null = null;
  try {
    narrator = await processForensicNarrator(PANEL_STORAGE_DIR, narratorInputs);
  } catch {
    narrator = null;
  }

  let ngeo05Narrator: NGeo05NarratorPayload | null = null;
  try {
    ngeo05Narrator = await processNGeo05Narrator(PANEL_STORAGE_DIR, ngeo05Inputs);
  } catch {
    ngeo05Narrator = null;
  }

  const tickStrategyByTick = new Map<string, TDTickStrategyInput>();
  const normEvDir = (v: unknown): TDEventDirection => {
    const s = String(v || '').toUpperCase();
    if (s === 'BUY' || s === 'ALCISTA' || s === 'BULL' || s.includes('_UP') || s.includes('SUPPORT')) return 'BUY';
    if (s === 'SELL' || s === 'BAJISTA' || s === 'BEAR' || s.includes('_DOWN') || s.includes('RESISTANCE')) return 'SELL';
    return 'NEUTRAL';
  };
  const parseSnapTsM5 = (trObj: any, fallbackMs: number): number => {
    const rawId = trObj?.trend_state?.operational_m5?.snapshot_id ?? trObj?.trend_state?.snapshotId;
    if (typeof rawId === 'string') {
      const m = rawId.match(/^M5-(\d{9,13})$/);
      if (m) {
        const n = Number(m[1]);
        return n > 1e11 ? Math.floor(n / 1000) : n;
      }
    }
    const sec = fallbackMs > 1e11 ? Math.floor(fallbackMs / 1000) : Math.floor(fallbackMs);
    return Math.floor(sec / 300) * 300;
  };
  const neuronMapCfg: Array<{ id: string; code: TDEventNeuronCode }> = [
    { id: '01_trend_continua', code: 'N-01' },
    { id: '02_reversion', code: 'N-02' },
    { id: '03_pullback', code: 'N-03' },
    { id: '04_rebote', code: 'N-04' },
    { id: '05_ruptura', code: 'N-05' },
  ];

  for (const [tk, meta] of c5MetaByTick.entries()) {
    const tr = meta.trace || {};
    const linked = tickMap.get(tk);
    const nList: any[] = linked?.c6_neuronas || linked?.neuronas || neuronByTick.get(tk) || [];
    const barTimeM5 = parseSnapTsM5(tr, meta.timestamp);
    const verdictSummary = linked
      ? `${linked.status} (${linked.decisionLayer}${linked.rejectCode ? ':' + linked.rejectCode : linked.action ? ':' + linked.action : ''})`
      : null;

    const rvOp = tr?.reversion_state?.operational;
    const rvTac = tr?.reversion_state?.tactical;
    const rvEv = rvOp?.eventActive ? rvOp.reversalEvent : rvTac?.eventActive ? rvTac.reversalEvent : null;
    const pbOpEv = tr?.pullback_state?.operational?.pullback_event;
    const pbTacEv = tr?.pullback_state?.tactical?.pullback_event;
    const rawMemEvents: any[] = Array.isArray(tr?.event_memory?.events) ? tr.event_memory.events : [];
    const activeReb = rawMemEvents.find((e: any) => String(e?.event_type || '').startsWith('REJECTION_') && (e?.status === 'ACTIVE' || Number(e?.bars_ago ?? 99) <= 2));

    const items: TDTickNeuronRawState[] = neuronMapCfg.map(({ id, code }) => {
      const node = Array.isArray(nList) ? nList.find((n: any) => (n?.id || n?.questionId) === id) : null;
      const nMeta = node?.metadata || {};
      const outcome = node ? extractNeuronOutcome(nList, id) : null;
      const nApproved = outcome?.status === 'ENTRY_FOUND';
      const nSeeking = outcome?.status === 'SEEKING_ENTRY';

      let clusterActive = false;
      let clusterPhase: string | null = null;
      let clusterDir: TDEventDirection = 'NEUTRAL';

      if (code === 'N-02' && rvEv && (rvOp?.eventActive || rvTac?.eventActive)) {
        clusterActive = true;
        clusterPhase = rvEv.phase && rvEv.phase !== 'NONE' ? String(rvEv.phase) : 'CLUSTER_ACTIVE';
        clusterDir = normEvDir(rvEv.direction);
      } else if (code === 'N-03' && (pbOpEv?.exists || pbTacEv?.exists)) {
        const pb = pbOpEv?.exists ? pbOpEv : pbTacEv;
        clusterActive = true;
        clusterPhase = pb?.phase ? String(pb.phase) : 'CLUSTER_ACTIVE';
        clusterDir = normEvDir(pb?.trend_direction);
      } else if (code === 'N-04' && activeReb) {
        clusterActive = true;
        clusterPhase = String(activeReb.event_type || 'REJECTION');
        clusterDir = normEvDir(activeReb.event_type);
      }

      const neuronDir = normEvDir(nMeta?.entry?.direction || nMeta?.seeking_direction || nMeta?.direction);
      const dir: TDEventDirection = neuronDir !== 'NEUTRAL' ? neuronDir : clusterDir;
      const waitReason = outcome && !nApproved && outcome.reason && outcome.reason !== 'NOT_APPLICABLE'
        ? outcome.reason.slice(0, 70)
        : null;
      const sourceLabel = (nSeeking || nApproved) && clusterActive
        ? 'CLUSTER+NEURONA'
        : clusterActive
          ? 'CLUSTER'
          : (nSeeking || nApproved)
            ? 'NEURONA'
            : 'NONE';

      return {
        neuron: code,
        active: Boolean(nSeeking || nApproved || clusterActive),
        approved: Boolean(nApproved),
        direction: dir,
        clusterPhase,
        waitReason,
        sourceLabel,
      };
    });

    tickStrategyByTick.set(tk, {
      tickKey: tk,
      barTimeM5,
      verdictSummary,
      items,
    });
  }

  let trendDirection: TrendDirectionPayload | null = null;
  try {
    trendDirection = await processTrendDirectionNarrator(PANEL_STORAGE_DIR, c5MetaByTick, tdDate, tickStrategyByTick);
  } catch {
    trendDirection = null;
  }

  let k1OutcomeAnalysis: K1OutcomeAnalysisPayload | null = null;
  try {
    k1OutcomeAnalysis = await processK1OutcomeAnalysis(PANEL_STORAGE_DIR, approvedEvents, allEvents, c5TraceByTick);
  } catch {
    k1OutcomeAnalysis = null;
  }

  let periodStatistics: PeriodStatisticsPayload | null = null;
  try {
    periodStatistics = await processPeriodStatistics({
      panelStorageDir: PANEL_STORAGE_DIR,
      allEvents,
      k1Events: k1OutcomeAnalysis?.events || [],
      narratorInputs,
      ngeo05Entries: ngeo05Narrator?.entries || [],
      requestedScale: periodScale ?? null,
      requestedKey: periodKey ?? null,
    });
  } catch {
    periodStatistics = null;
  }

  let narradorLateral: NarradorLateralDashboardPayload | null = null;
  try {
    narradorLateral = loadNarradorLateralPayload({
      baseDir: NARRADOR_LATERAL_DIR,
      selectedEpisodeId: latEpisodeId,
      selectedDate: latDate,
      modo: MODO_GOBIERNO_CAPA6_VIGENTE,
    });
  } catch {
    narradorLateral = null;
  }

  return {
    success: true,
    stats,
    recentEvents,
    approvedEvents,
    clusterAudit,
    liveStatus,
    narrator,
    ngeo05Narrator,
    trendDirection,
    k1OutcomeAnalysis,
    periodStatistics,
    narradorLateral,
    hash: [
      ...filesToRead.slice(0, 20).map(f => f.filepath + f.stat.mtimeMs),
      ...recentC5.slice(0, 15).map(f => f.filepath + f.stat.mtimeMs),
      ...recentNeurons.slice(0, 5).map(f => f.filepath + f.stat.mtimeMs),
      ...recentNGeo05.slice(0, 5).map(f => f.filepath + f.stat.mtimeMs),
      String(trendDirection?.candlesByTf?.M5?.slice(-1)[0]?.time ?? 0),
      String(trendDirection?.candlesByTf?.M5?.slice(-1)[0]?.close ?? 0),
      String(narradorLateral?.estadoActual?.ultimo_timestamp_iso ?? ''),
      String(narradorLateral?.indiceEpisodios.length ?? 0),
      String(narradorLateral?.episodioSeleccionado?.hitos.length ?? 0),
    ].join('|'),
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const tdDate = url.searchParams.get('tdDate');
  const rawPeriod = url.searchParams.get('period');
  const periodScale: PeriodScale | null =
    rawPeriod === 'daily' || rawPeriod === 'weekly' || rawPeriod === 'monthly' ? rawPeriod : null;
  const periodKey = url.searchParams.get('periodKey');
  const latEpisodeId = url.searchParams.get('latEpisodeId');
  const latDate = url.searchParams.get('latDate');

  // Soporte para petición JSON estándar rápida
  if (url.searchParams.get('format') === 'json') {
    try {
      const payload = await loadBlackboxPayload(tdDate, periodScale, periodKey, latEpisodeId, latDate);
      return NextResponse.json(payload);
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
  }

  // Soporte para conexión SSE en tiempo real
  const encoder = new TextEncoder();
  let isActive = true;

  req.signal.addEventListener('abort', () => { isActive = false; });

  const stream = new ReadableStream({
    async start(controller) {
      let lastHash = '';

      while (isActive) {
        try {
          const payload = await loadBlackboxPayload();

          if (payload.hash !== lastHash) {
            lastHash = payload.hash;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          }
        } catch {
          // Fail-silent
        }

        // Intervalo de sondeo pasivo
        await new Promise(resolve => setTimeout(resolve, 2500));
      }
      controller.close();
    }
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}
