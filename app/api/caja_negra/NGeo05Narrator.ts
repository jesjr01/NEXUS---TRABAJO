import fs from 'fs';
import path from 'path';
import { normalizeCanonicalDir, sortTicksChronologically, type CanonicalDir } from './ForensicNarrator';

export type NGeo05ExPostOutcome =
  | 'PENDIENTE'
  | 'ROMPE_CONFIRMADA'
  | 'FALSA_RUPTURA'
  | 'NO_ROMPE_ACERTADO'
  | 'FRENO_FALSO_ATRAVESO'
  | 'SIN_LLEGADA'
  | 'SIN_MURO_EVALUABLE';

export type MicroTriggerSampleCategory =
  | 'CONJUNTO_A_FAVOR'
  | 'AVISO_FRENO_CONTRA_MURO'
  | 'MICRO_LISTA_TRIGGER_DEBIL'
  | 'SIN_DATO_MICRO';

export interface NGeo05WallDetail {
  wallRef: string;
  wallType: string;
  timeframe: 'M5' | 'M15' | 'H1' | string;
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

export interface NGeo05GeoK2Bridge {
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
}

export interface NGeo05MicroSample {
  category: MicroTriggerSampleCategory;
  noteText: string;
  microDirection: CanonicalDir;
  microState: string | null;
  microScore: number | null;
  microStrengthClass: string | null;
  microStrengthScore: number | null;
  microConsistency: number | null;
  microRun: number | null;
  dir5m: CanonicalDir;
  dir5mScore: number | null;
  dir5mClear: boolean | null;
  dir5mEr: number | null;
  dir15m: CanonicalDir;
  dir15mScore: number | null;
  dir15mAdx: number | null;
  dir1h?: CanonicalDir;
  dir1hScore?: number | null;
  dir1hClear?: boolean | null;
  dir1hAdx?: number | null;
  trend1h?: CanonicalDir;
}

export interface NGeo05ExPostResult {
  outcome: NGeo05ExPostOutcome;
  windowCandlesChecked: number;
  touchedWall: boolean;
  crossedFarEdge: boolean;
  maxFavorablePrice: number | null;
  maxAdversePrice: number | null;
  resolvedAtTick: string | null;
  summaryText: string;
}

export interface NGeo05NarratorEntry {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  dateKey: string;
  session: string;
  price: number | null;
  assessmentStatus: string;
  verdict: 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE' | string;
  reasonCodes: string[];
  whyText: string;
  impulseClass: string | null;
  wallClass: string | null;
  isCriticalIntactHigherWall: boolean;
  removedRefs: string[];
  firstWall: NGeo05WallDetail | null;
  nextWall: NGeo05WallDetail | null;
  bridge: NGeo05GeoK2Bridge;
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
  microSample: NGeo05MicroSample;
  exPost: NGeo05ExPostResult;
  verdictSummary: string | null;
  appliedExPostToLedger?: boolean;
}

export interface NGeo05WallLedgerEntry {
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
  lastMicroNote: MicroTriggerSampleCategory;
  lastDirectionsSummary: string;
}

export interface NGeo05DateSummary {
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
}

export interface NGeo05NarratorSummary {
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
}

export interface NGeo05NarratorPayload {
  updatedAt: number;
  jsonPath: string;
  bitacoraPath: string;
  totalStoredEntries: number;
  visibleEntriesCount: number;
  summary: NGeo05NarratorSummary;
  byDate: NGeo05DateSummary[];
  wallLedger: NGeo05WallLedgerEntry[];
  entries: NGeo05NarratorEntry[];
}

export interface NGeo05NarratorInputTick {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  dateKey: string;
  session: string;
  candle: { open: number | null; high: number | null; low: number | null; close: number | null } | null;
  ngeo05Trace: any | null;
  directions: {
    macro?: any | null;
    macroTrend?: any | null;
    tactical: any | null;
    operational: any | null;
    micro: any | null;
  };
  geo01Meta: any | null;
  k2Summary: {
    status: string | null;
    wallDistance: number | null;
    slMin: number | null;
    slMax: number | null;
    tpMin: number | null;
    tpMax: number | null;
    recommendedRR: number | null;
    finalTp: number | null;
    finalSl: number | null;
  } | null;
  verdictSummary: string | null;
}

interface CandlePoint {
  tickKey: string;
  timestamp: number;
  high: number | null;
  low: number | null;
  close: number | null;
}

interface PersistedNGeo05Book {
  version: number;
  processedTicks: string[];
  summary: NGeo05NarratorSummary;
  byDate: Record<string, NGeo05DateSummary>;
  wallLedger: Record<string, NGeo05WallLedgerEntry>;
  candles: CandlePoint[];
  entries: NGeo05NarratorEntry[];
}

const EX_POST_WINDOW = 6;
const MAX_STORED_ENTRIES = 2000;
const MAX_VISIBLE_ENTRIES = 50;
const MAX_CANDLES_STORED = 2500;
const MAX_BITACORA_ENTRIES = 300;
const MAX_PROCESSED_KEYS = 4000;

function numOrNull(v: unknown, decimals?: number): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return decimals != null ? Number(v.toFixed(decimals)) : v;
}

function createEmptyMicroBucket() {
  return { total: 0, rompeConfirmada: 0, falsaRuptura: 0, noRompeAcertado: 0, frenoFalso: 0 };
}

function createDefaultBook(): PersistedNGeo05Book {
  return {
    version: 1,
    processedTicks: [],
    summary: {
      totalEvaluated: 0,
      rompeCount: 0,
      noRompeCount: 0,
      notAvailableCount: 0,
      byWallTimeframe: { H1: 0, M15: 0, M5: 0, NONE: 0 },
      exPost: {
        pending: 0,
        rompeConfirmada: 0,
        falsaRuptura: 0,
        noRompeAcertado: 0,
        frenoFalso: 0,
        sinLlegada: 0,
      },
      criticalIntactHigherWallCount: 0,
      microComparison: {
        conjuntoAFavor: createEmptyMicroBucket(),
        avisoFrenoContraMuro: createEmptyMicroBucket(),
        microListaTriggerDebil: createEmptyMicroBucket(),
        sinDatoMicro: 0,
      },
    },
    byDate: {},
    wallLedger: {},
    candles: [],
    entries: [],
  };
}

function mapWallDescriptor(raw: any, fallbackClass: string | null): NGeo05WallDetail | null {
  if (!raw || typeof raw !== 'object') return null;
  const zoneLow = numOrNull(raw.zone_low, 5);
  const zoneHigh = numOrNull(raw.zone_high, 5);
  if (zoneLow == null || zoneHigh == null) return null;
  return {
    wallRef: String(raw.wall_ref || 'UNKNOWN'),
    wallType: String(raw.wall_type || 'UNKNOWN'),
    timeframe: String(raw.primary_timeframe || 'M5'),
    zoneLow,
    zoneHigh,
    currentPrice: numOrNull(raw.current_price, 5),
    distancePips: numOrNull(raw.distance_to_zone_pips, 2),
    requiredClearancePips: numOrNull(raw.required_clearance_pips, 2),
    wallDistanceAtr: numOrNull(raw.wall_distance_atr, 2),
    strength: numOrNull(raw.strength, 3),
    nativeStrengthClass: raw.native_strength_class ? String(raw.native_strength_class) : null,
    wallClass: fallbackClass,
    confluenceTf: Array.isArray(raw.confluence_tf) ? raw.confluence_tf.map(String) : [],
    confluenceRefs: Array.isArray(raw.confluence_refs) ? raw.confluence_refs.map(String) : [],
    touches: typeof raw.touches === 'number' ? raw.touches : null,
    rejections: typeof raw.rejections === 'number' ? raw.rejections : null,
    observedRejection: typeof raw.observed_rejection === 'boolean' ? raw.observed_rejection : null,
  };
}

function explainReasonCodes(
  verdict: string,
  reasonCodes: string[],
  reasoning: string | null,
  firstWall: NGeo05WallDetail | null,
  nextWall: NGeo05WallDetail | null,
  trig: any,
  env: any,
): string {
  const code = reasonCodes[0] || '';
  const m1Label = firstWall
    ? `[${firstWall.timeframe}] ${firstWall.wallRef} (dist=${firstWall.distancePips ?? '?'}p, req=${firstWall.requiredClearancePips ?? '?'}p, clase=${firstWall.wallClass ?? firstWall.nativeStrengthClass ?? '?'})`
    : 'sin muro';

  switch (code) {
    case 'NO_FIRST_WALL_AHEAD':
      return 'NOT_AVAILABLE: no hay ningún muro activo delante del precio en M5, M15 ni H1.';
    case 'TRIGGER_DIRECTION_NEUTRAL_OR_INVALID':
      return 'NOT_AVAILABLE: Trigger marcó dirección NEUTRAL; N-GEO-05 no tiene dirección de ataque para buscar muro.';
    case 'IMPULSE_NOT_READY':
      return `NO_ROMPE (Compuerta 1): is_impulse_ready=false frente a ${m1Label}. Fuerza=${numOrNull(trig?.entry_force_score, 2) ?? '?'}, ER=${numOrNull(trig?.efficiency_ratio, 2) ?? '?'}, Cont=${numOrNull(trig?.continuation_capacity, 2) ?? '?'}, estado=${trig?.force_state ?? '?'}.`;
    case 'MICRO_TRIGGER_NOT_CONFIRMED':
      return `NO_ROMPE (Compuerta 1): is_trigger_confirmed=false frente a ${m1Label} (micro=${trig?.micro_direction ?? '?'}, fuerzaMicro=${numOrNull(trig?.micro_force_score, 2) ?? '?'}).`;
    case 'IMPULSE_DIRECTION_MISMATCH':
    case 'MICRO_DIRECTION_MISMATCH':
      return `NO_ROMPE (Compuerta 1): contradicción direccional entre impulse_side (${trig?.impulse_side ?? '?'}) y micro_direction (${trig?.micro_direction ?? '?'}).`;
    case 'IMPULSE_FORCE_STATE_NOT_ACTIVE':
      return `NO_ROMPE (Compuerta 1): force_state=${trig?.force_state ?? '?'} no está en FRESH_EXPANSION ni SUSTAINED_IMPULSE.`;
    case 'INSUFFICIENT_POTENTIAL_PIPS':
      return `NO_ROMPE (Compuerta 2): potencial restante (${numOrNull(trig?.remaining_potential_pips, 1) ?? '?'}p) es menor que el espesor requerido para cruzar el muro (${firstWall?.requiredClearancePips ?? '?'}p).`;
    case 'CHURN_AT_WALL':
      return `NO_ROMPE (Compuerta 3): absorción/churn detectado junto al muro (${firstWall?.distancePips ?? '?'}p <= 0.5 ATR).`;
    case 'WEAK_IMPULSE':
      return `NO_ROMPE: impulso clasificado WEAK frente a ${m1Label}.`;
    case 'MODERATE_IMPULSE_VS_STRONG_WALL':
      return `NO_ROMPE: impulso MODERATE insuficiente contra muro STRONG (${m1Label}).`;
    case 'MODERATE_VS_MODERATE_TIEBREAK_FAILED':
      return `NO_ROMPE: empate MODERATE vs MODERATE rechazado (volAligned=${String(env?.volume_confirmation_aligned)}, distATR=${firstWall?.wallDistanceAtr ?? '?'}).`;
    case 'STRONG_VS_STRONG_TIEBREAK_FAILED':
      return `NO_ROMPE: empate STRONG vs STRONG rechazado (requiere reserva >=1.25x, dist<=1.2 ATR y volAligned=true).`;
    case 'MODERATE_IMPULSE_VS_WEAK_WALL':
    case 'MODERATE_VS_MODERATE_TIEBREAK_PASSED':
    case 'STRONG_IMPULSE_VS_WEAK_OR_MODERATE_WALL':
    case 'STRONG_VS_STRONG_TIEBREAK_PASSED':
      return `ROMPE (${code}): supera ${m1Label} y promueve ${nextWall ? `[${nextWall.timeframe}] ${nextWall.wallRef} a ${nextWall.distancePips ?? '?'}p` : 'sin segundo muro delante'}.`;
    default:
      return reasoning || `${verdict}: ${code || 'SIN_CODIGO'}`;
  }
}

function buildBridge(
  verdict: string,
  wallSelection: string | null,
  k1Action: string | null,
  firstWall: NGeo05WallDetail | null,
  nextWall: NGeo05WallDetail | null,
  geo01Meta: any | null,
  k2: NGeo05NarratorInputTick['k2Summary'],
): NGeo05GeoK2Bridge {
  const selectedFromNGeo =
    verdict === 'ROMPE' && wallSelection === 'NEXT_WALL' && nextWall
      ? nextWall
      : firstWall;

  const geo01WallRef = geo01Meta?.wall_ref ? String(geo01Meta.wall_ref) : null;
  const geo01Tf = geo01Meta?.wall_timeframe ? String(geo01Meta.wall_timeframe) : null;
  const geo01Real = numOrNull(geo01Meta?.real_space_pips, 2);
  const geo01Gross = numOrNull(geo01Meta?.distance_to_wall_gross_pips, 2);
  const geo01Fallback = typeof geo01Meta?.is_fallback === 'boolean' ? geo01Meta.is_fallback : null;

  const selectedWallRef = geo01WallRef ?? selectedFromNGeo?.wallRef ?? null;
  const selectedWallTimeframe = geo01Tf ?? selectedFromNGeo?.timeframe ?? null;
  const selectedWallDistancePips = geo01Gross ?? selectedFromNGeo?.distancePips ?? null;

  const parts: string[] = [];
  if (firstWall) {
    parts.push(`Muro #1 [${firstWall.timeframe}] ${firstWall.wallRef}: ${firstWall.distancePips ?? '?'}p`);
  } else {
    parts.push('Muro #1: ninguno');
  }

  if (verdict === 'ROMPE') {
    if (nextWall) {
      parts.push(`ROMPE ➔ Muro #2 [${nextWall.timeframe}] ${nextWall.wallRef}: ${nextWall.distancePips ?? '?'}p`);
    } else {
      parts.push(`ROMPE ➔ Sin Muro #2 (${wallSelection || 'SIN_SIGUIENTE'})`);
    }
  } else {
    parts.push(`${verdict}${wallSelection ? ` (${wallSelection})` : ''}`);
  }

  if (geo01Real != null) {
    parts.push(`GEO-01 útil: ${geo01Real}p${geo01Fallback ? ' [FALLBACK]' : ''}`);
  }
  if (k2?.status) {
    const tpStr = k2.tpMin != null && k2.tpMax != null ? `TP ${k2.tpMin}–${k2.tpMax}p` : k2.finalTp != null ? `TP ${k2.finalTp}p` : '';
    const slStr = k2.slMin != null && k2.slMax != null ? `SL ${k2.slMin}–${k2.slMax}p` : k2.finalSl != null ? `SL ${k2.finalSl}p` : '';
    parts.push(`K2 [${k2.status}] ${[slStr, tpStr, k2.wallDistance != null ? `muro=${k2.wallDistance}p` : ''].filter(Boolean).join(' · ')}`);
  }

  return {
    wallSelectionForGeo: wallSelection,
    k1Action,
    selectedWallRef,
    selectedWallTimeframe,
    selectedWallDistancePips,
    geo01RealSpacePips: geo01Real,
    geo01GrossDistancePips: geo01Gross,
    geo01IsFallback: geo01Fallback,
    k2Status: k2?.status ?? null,
    k2WallDistancePips: numOrNull(k2?.wallDistance, 2),
    k2TpMinPips: numOrNull(k2?.tpMin, 2),
    k2TpMaxPips: numOrNull(k2?.tpMax, 2),
    k2SlMinPips: numOrNull(k2?.slMin, 2),
    k2SlMaxPips: numOrNull(k2?.slMax, 2),
    k2RecommendedRR: numOrNull(k2?.recommendedRR, 2),
    k2FinalTpPips: numOrNull(k2?.finalTp, 2),
    k2FinalSlPips: numOrNull(k2?.finalSl, 2),
    bridgeText: parts.join(' | '),
  };
}

function buildMicroSample(
  verdict: string,
  reasonCodes: string[],
  trig: any,
  dirs: NGeo05NarratorInputTick['directions'],
): NGeo05MicroSample {
  const op = dirs.operational || null;
  const tac = dirs.tactical || null;
  const mac = dirs.macro || null;
  const macTrend = dirs.macroTrend || null;
  const mic = dirs.micro || null;

  const microDir = normalizeCanonicalDir(mic?.micro_direction);
  const microState = mic?.micro_directional_state ? String(mic.micro_directional_state) : null;
  const microScore = numOrNull(mic?.micro_directional_score, 2);
  const microStrengthScore = numOrNull(mic?.micro_directional_strength_score, 2);
  const microStrengthClass = mic?.micro_directional_strength_class ? String(mic.micro_directional_strength_class) : null;
  const microConsistency = numOrNull(mic?.micro_directional_consistency, 2);
  const microRun = typeof mic?.micro_directional_run === 'number' ? mic.micro_directional_run : null;

  const dir5m = normalizeCanonicalDir(typeof op?.direction === 'string' ? op.direction : null);
  const dir5mScore = numOrNull(op?.directional_score, 2);
  const dir5mClear = typeof op?.is_direction_clear === 'boolean' ? op.is_direction_clear : null;
  const dir5mEr = numOrNull(op?.directional_persistence?.efficiency_ratio, 2);

  const dir15m = normalizeCanonicalDir(typeof tac?.direction === 'string' ? tac.direction : tac?.direction?.value);
  const dir15mScore = numOrNull(tac?.directional_score, 2);
  const dir15mAdx = numOrNull(tac?.directional_strength?.adx, 1);

  const dir1h = normalizeCanonicalDir(typeof mac?.direction === 'string' ? mac.direction : null);
  const dir1hScore = numOrNull(mac?.directional_score, 2);
  const dir1hClear = typeof mac?.is_direction_clear === 'boolean' ? mac.is_direction_clear : null;
  const dir1hAdx = numOrNull(mac?.directional_strength?.adx, 1);
  const trend1h = normalizeCanonicalDir(typeof macTrend?.macro_trend_direction === 'string' ? macTrend.macro_trend_direction : null);

  const trigCanon = normalizeCanonicalDir(trig?.impulse_side);
  let category: MicroTriggerSampleCategory = 'SIN_DATO_MICRO';
  let noteText = 'Sin metadata de MicroDirección en la traza C5 de este tick.';

  if (microDir !== 'NONE') {
    const isGate1Hold = reasonCodes.some(c =>
      c === 'IMPULSE_NOT_READY' ||
      c === 'MICRO_TRIGGER_NOT_CONFIRMED' ||
      c === 'WEAK_IMPULSE' ||
      c === 'IMPULSE_FORCE_STATE_NOT_ACTIVE',
    );
    const sameSide = (trigCanon === 'BULL' || trigCanon === 'BEAR') && microDir === trigCanon;
    const oppositeMicro =
      (trigCanon === 'BULL' && microDir === 'BEAR') ||
      (trigCanon === 'BEAR' && microDir === 'BULL');
    const opposite5m =
      (trigCanon === 'BULL' && dir5m === 'BEAR') ||
      (trigCanon === 'BEAR' && dir5m === 'BULL');

    const h1Tag = (trend1h !== 'NONE' || dir1h !== 'NONE')
      ? ` · 1H(T:${trend1h}/D:${dir1h}${dir1hScore != null ? `:${dir1hScore}` : ''})`
      : '';
    const microMetaStr = `Micro ${microDir} [${microState ?? '?'}, sc=${microScore ?? '?'}, fz=${microStrengthClass ?? '?'}, run=${microRun ?? '?'}] · Dir5M ${dir5m}${dir5mScore != null ? `(${dir5mScore})` : ''} · Dir15M ${dir15m}${h1Tag}`;

    if (sameSide && microState === 'CLEAR' && isGate1Hold) {
      category = 'MICRO_LISTA_TRIGGER_DEBIL';
      noteText = `Muestra: MicroDirección ya estaba CLEAR ${microDir} hacia el muro mientras Trigger frenó (${reasonCodes[0] || verdict}). ${microMetaStr}`;
    } else if (sameSide && (microState === 'CLEAR' || verdict === 'ROMPE')) {
      category = 'CONJUNTO_A_FAVOR';
      noteText = `Muestra: Trigger (${trigCanon}) y MicroDirección (${microDir} ${microState}) alineados en conjunto${dir5m === trigCanon ? ' con respaldo de Dir 5M' : ''}. ${microMetaStr}`;
    } else if ((trigCanon === 'BULL' || trigCanon === 'BEAR') && (oppositeMicro || opposite5m || microDir === 'NEUTRAL' || microState === 'FORMING')) {
      category = 'AVISO_FRENO_CONTRA_MURO';
      noteText = `Muestra: Trigger apuntaba ${trigCanon} hacia el muro, pero ${oppositeMicro ? `Micro iba OPUESTA (${microDir})` : opposite5m ? `Dir 5M iba OPUESTA (${dir5m})` : `Micro seguía ${microDir}/${microState ?? 'NEUTRAL'}`} — habría avisado frenar/no romper. ${microMetaStr}`;
    } else {
      category = 'AVISO_FRENO_CONTRA_MURO';
      noteText = `Muestra: Sin empuje direccional conjunto hacia muro (${trigCanon} vs Micro ${microDir}). ${microMetaStr}`;
    }
  }

  return {
    category,
    noteText,
    microDirection: microDir,
    microState,
    microScore,
    microStrengthClass,
    microStrengthScore,
    microConsistency,
    microRun,
    dir5m,
    dir5mScore,
    dir5mClear,
    dir5mEr,
    dir15m,
    dir15mScore,
    dir15mAdx,
    dir1h,
    dir1hScore,
    dir1hClear,
    dir1hAdx,
    trend1h,
  };
}

function evaluateExPostForEntry(
  entry: NGeo05NarratorEntry,
  allCandlesSorted: CandlePoint[],
  indexByTickKey: Map<string, number>,
): NGeo05ExPostResult {
  const fw = entry.firstWall;
  const side = normalizeCanonicalDir(entry.triggerEvidence.impulseSide);
  if (!fw || (side !== 'BULL' && side !== 'BEAR')) {
    return {
      outcome: 'SIN_MURO_EVALUABLE',
      windowCandlesChecked: 0,
      touchedWall: false,
      crossedFarEdge: false,
      maxFavorablePrice: null,
      maxAdversePrice: null,
      resolvedAtTick: entry.tickKey,
      summaryText: 'Sin muro o dirección evaluable.',
    };
  }

  const startIdx = indexByTickKey.get(entry.tickKey);
  if (startIdx == null) return entry.exPost;

  const future = allCandlesSorted.slice(startIdx + 1, startIdx + 1 + EX_POST_WINDOW);
  if (future.length === 0) {
    return {
      outcome: 'PENDIENTE',
      windowCandlesChecked: 0,
      touchedWall: false,
      crossedFarEdge: false,
      maxFavorablePrice: null,
      maxAdversePrice: null,
      resolvedAtTick: null,
      summaryText: `Esperando hasta ${EX_POST_WINDOW} velas M5 posteriores para verificar muro.`,
    };
  }

  let touched = false;
  let crossed = false;
  let resolvedAt: string | null = null;
  let maxFav: number | null = null;
  let maxAdv: number | null = null;

  for (const c of future) {
    const hi = c.high ?? c.close;
    const lo = c.low ?? c.close;
    const cl = c.close;
    if (hi != null && lo != null) {
      if (side === 'BULL') {
        maxFav = maxFav == null ? hi : Math.max(maxFav, hi);
        maxAdv = maxAdv == null ? lo : Math.min(maxAdv, lo);
        if (hi >= fw.zoneLow) touched = true;
        if (cl != null && cl > fw.zoneHigh) {
          crossed = true;
          resolvedAt = c.tickKey;
          break;
        }
      } else {
        maxFav = maxFav == null ? lo : Math.min(maxFav, lo);
        maxAdv = maxAdv == null ? hi : Math.max(maxAdv, hi);
        if (lo <= fw.zoneHigh) touched = true;
        if (cl != null && cl < fw.zoneLow) {
          crossed = true;
          resolvedAt = c.tickKey;
          break;
        }
      }
    }
  }

  const lastChecked = future[future.length - 1]?.tickKey || null;
  if (crossed) {
    const outcome: NGeo05ExPostOutcome =
      entry.verdict === 'ROMPE' ? 'ROMPE_CONFIRMADA' : 'FRENO_FALSO_ATRAVESO';
    return {
      outcome,
      windowCandlesChecked: future.length,
      touchedWall: true,
      crossedFarEdge: true,
      maxFavorablePrice: numOrNull(maxFav, 5),
      maxAdversePrice: numOrNull(maxAdv, 5),
      resolvedAtTick: resolvedAt,
      summaryText:
        outcome === 'ROMPE_CONFIRMADA'
          ? `Acertó ROMPE: cerró más allá del borde lejano del muro en ${resolvedAt}.`
          : `Freno falso: dijo ${entry.verdict}, pero el precio atravesó el muro en ${resolvedAt}.`,
    };
  }

  if (future.length < EX_POST_WINDOW) {
    return {
      outcome: 'PENDIENTE',
      windowCandlesChecked: future.length,
      touchedWall: touched,
      crossedFarEdge: false,
      maxFavorablePrice: numOrNull(maxFav, 5),
      maxAdversePrice: numOrNull(maxAdv, 5),
      resolvedAtTick: null,
      summaryText: `Verificando (${future.length}/${EX_POST_WINDOW} velas M5): ${touched ? 'tocó zona, aún sin cruce' : 'sin llegada aún al muro'}.`,
    };
  }

  if (touched) {
    const outcome: NGeo05ExPostOutcome =
      entry.verdict === 'ROMPE' ? 'FALSA_RUPTURA' : 'NO_ROMPE_ACERTADO';
    return {
      outcome,
      windowCandlesChecked: future.length,
      touchedWall: true,
      crossedFarEdge: false,
      maxFavorablePrice: numOrNull(maxFav, 5),
      maxAdversePrice: numOrNull(maxAdv, 5),
      resolvedAtTick: lastChecked,
      summaryText:
        outcome === 'FALSA_RUPTURA'
          ? `Falsa ruptura: dijo ROMPE, tocó zona pero rebotó sin cerrar más allá en ${EX_POST_WINDOW} velas.`
          : `Acertó NO_ROMPE: el precio llegó a la zona y el muro frenó/rechazó el movimiento en ${EX_POST_WINDOW} velas.`,
    };
  }

  return {
    outcome: 'SIN_LLEGADA',
    windowCandlesChecked: future.length,
    touchedWall: false,
    crossedFarEdge: false,
    maxFavorablePrice: numOrNull(maxFav, 5),
    maxAdversePrice: numOrNull(maxAdv, 5),
    resolvedAtTick: lastChecked,
    summaryText: `Precio no alcanzó el borde cercano del muro dentro de ${EX_POST_WINDOW} velas M5.`,
  };
}

function applyExPostStats(book: PersistedNGeo05Book, entry: NGeo05NarratorEntry): void {
  const out = entry.exPost.outcome;
  if (out === 'PENDIENTE' || entry.appliedExPostToLedger) return;
  entry.appliedExPostToLedger = true;

  const ex = book.summary.exPost;
  if (out === 'ROMPE_CONFIRMADA') ex.rompeConfirmada += 1;
  else if (out === 'FALSA_RUPTURA') ex.falsaRuptura += 1;
  else if (out === 'NO_ROMPE_ACERTADO') ex.noRompeAcertado += 1;
  else if (out === 'FRENO_FALSO_ATRAVESO') ex.frenoFalso += 1;
  else if (out === 'SIN_LLEGADA') ex.sinLlegada += 1;

  const ds = book.byDate[entry.dateKey];
  if (ds) {
    if (out === 'ROMPE_CONFIRMADA') ds.rompeConfirmada += 1;
    else if (out === 'FALSA_RUPTURA') ds.falsaRuptura += 1;
    else if (out === 'NO_ROMPE_ACERTADO') ds.noRompeAcertado += 1;
    else if (out === 'FRENO_FALSO_ATRAVESO') ds.frenoFalso += 1;
  }

  const mc = book.summary.microComparison;
  const bucket =
    entry.microSample.category === 'CONJUNTO_A_FAVOR'
      ? mc.conjuntoAFavor
      : entry.microSample.category === 'AVISO_FRENO_CONTRA_MURO'
        ? mc.avisoFrenoContraMuro
        : entry.microSample.category === 'MICRO_LISTA_TRIGGER_DEBIL'
          ? mc.microListaTriggerDebil
          : null;
  if (bucket) {
    if (out === 'ROMPE_CONFIRMADA') bucket.rompeConfirmada += 1;
    else if (out === 'FALSA_RUPTURA') bucket.falsaRuptura += 1;
    else if (out === 'NO_ROMPE_ACERTADO') bucket.noRompeAcertado += 1;
    else if (out === 'FRENO_FALSO_ATRAVESO') bucket.frenoFalso += 1;
  }

  if (entry.firstWall) {
    const wallKey = `${entry.firstWall.timeframe}:${entry.firstWall.wallRef}`;
    const wl = book.wallLedger[wallKey];
    if (wl) {
      if (out === 'ROMPE_CONFIRMADA') wl.observedBreaks += 1;
      else if (out === 'FALSA_RUPTURA') {
        wl.observedBounces += 1;
        wl.falseBreakouts += 1;
      } else if (out === 'NO_ROMPE_ACERTADO') wl.observedBounces += 1;
      else if (out === 'FRENO_FALSO_ATRAVESO') {
        wl.observedBreaks += 1;
        wl.missedBreakouts += 1;
      }
    }
  }
}

function buildBitacoraMarkdown(
  book: PersistedNGeo05Book,
  wallLedgerSorted: NGeo05WallLedgerEntry[],
  byDateSorted: NGeo05DateSummary[],
): string {
  const s = book.summary;
  const lines: string[] = [
    '# BITÁCORA DEL AGENTE NARRADOR N-GEO-05 — NEXUS EURUSD SCALPING',
    '',
    'Registro forense permanente en disco: evaluación de muros (M1/M2), salto hacia GEO-01/K2, choque con Trigger/C1, verificación ex-post en 6 velas M5 y muestra observacional de MicroDirección.',
    '',
    '## 1. Resumen Global Acumulado',
    `- **Ticks N-GEO-05 evaluados:** ${s.totalEvaluated} | **ROMPE:** ${s.rompeCount} | **NO_ROMPE:** ${s.noRompeCount} | **NOT_AVAILABLE:** ${s.notAvailableCount}`,
    `- **Muros por temporalidad:** H1=${s.byWallTimeframe.H1} | M15=${s.byWallTimeframe.M15} | M5=${s.byWallTimeframe.M5} | Sin muro=${s.byWallTimeframe.NONE}`,
    `- **Verificación ex-post (6 velas M5):** ROMPE confirmada=${s.exPost.rompeConfirmada} | Falsa ruptura=${s.exPost.falsaRuptura} | NO_ROMPE acertado=${s.exPost.noRompeAcertado} | Freno falso (atravesó)=${s.exPost.frenoFalso} | Sin llegada=${s.exPost.sinLlegada} | Pendientes=${s.exPost.pending}`,
    `- **Choque contra muro H1/M15 fuerte e intacto ("Hormiga vs Elefante"):** ${s.criticalIntactHigherWallCount}`,
    `- **Muestra MicroDirección + Trigger:** Conjunto a favor=${s.microComparison.conjuntoAFavor.total} (rompeOK=${s.microComparison.conjuntoAFavor.rompeConfirmada}, falsaRup=${s.microComparison.conjuntoAFavor.falsaRuptura}) | Aviso freno=${s.microComparison.avisoFrenoContraMuro.total} (noRompeOK=${s.microComparison.avisoFrenoContraMuro.noRompeAcertado}, falsaRupEvitada=${s.microComparison.avisoFrenoContraMuro.falsaRuptura}) | Micro lista / Trigger débil=${s.microComparison.microListaTriggerDebil.total}`,
    '',
    '## 2. Resumen por Día y Sesión',
  ];

  for (const d of byDateSorted.slice(0, 30)) {
    const sessStr = Object.entries(d.sessions).map(([k, v]) => `${k}:${v}`).join(', ');
    lines.push(
      `- **${d.dateKey}:** Total=${d.total} (ROMPE=${d.rompe}, NO_ROMPE=${d.noRompe}, N/A=${d.notAvailable}) | Ex-post: R_OK=${d.rompeConfirmada}, F_RUP=${d.falsaRuptura}, NR_OK=${d.noRompeAcertado}, F_FRENO=${d.frenoFalso} | Sesiones: [${sessStr}]`,
    );
  }

  lines.push('', '## 3. Libro de Muros H1 / M15 / M5 Bajo Asedio (Top 30)');
  for (const w of wallLedgerSorted.slice(0, 30)) {
    lines.push(
      `- **[${w.timeframe}] ${w.wallRef}** (${w.wallType}, ${w.zoneLow.toFixed(5)}–${w.zoneHigh.toFixed(5)}, f=${w.lastStrength ?? '?'}, clase=${w.lastWallClass ?? w.lastNativeClass ?? '?'}) · Enfrentado=${w.timesFaced} · ROMPE=${w.rompeVerdicts} / NO_ROMPE=${w.noRompeVerdicts} · C4(toques=${w.c4Touches ?? '?'}, rechazos=${w.c4Rejections ?? '?'}) · Real(rebotes=${w.observedBounces}, rupturas=${w.observedBreaks}, falsasRup=${w.falseBreakouts}) · Último=${w.lastSeenTick}`,
    );
  }

  lines.push('', `## 4. Bitácora Ciclo por Ciclo (Últimos ${Math.min(book.entries.length, MAX_BITACORA_ENTRIES)})`, '');
  for (const e of book.entries.slice(0, MAX_BITACORA_ENTRIES)) {
    const tUtc = e.timestampIso.slice(0, 19).replace('T', ' ');
    lines.push(`### [${tUtc} UTC | ${e.session}] ${e.tickKey} | PX: ${e.price != null ? e.price.toFixed(5) : 'N/A'} | ${e.verdict} (${e.exPost.outcome})`);
    lines.push(`- **Por qué N-GEO-05:** ${e.whyText}`);
    lines.push(`- **Puente M1 ➔ M2 ➔ GEO-01 / K2:** ${e.bridge.bridgeText}`);
    lines.push(
      `- **Trigger & C1:** side=${e.triggerEvidence.impulseSide ?? '?'} | state=${e.triggerEvidence.forceState ?? '?'} | force=${e.triggerEvidence.entryForceScore ?? '?'} | ER=${e.triggerEvidence.efficiencyRatio ?? '?'} | cont=${e.triggerEvidence.continuationCapacity ?? '?'} | rem=${e.triggerEvidence.remainingPotentialPips ?? '?'}p | microTrig=${e.triggerEvidence.microDirection ?? '?'}(${e.triggerEvidence.microForceScore ?? '?'}, ${e.triggerEvidence.microImpulsePips ?? '?'}p) | ATR=${e.environment.atrPips ?? '?'}p | reg=${e.environment.marketRegime ?? '?'} | volAligned=${String(e.environment.volumeConfirmationAligned)} | churn=${String(e.environment.churnDetected)}`,
    );
    lines.push(`- **Nota Muestra MicroDirección:** ${e.microSample.noteText}`);
    lines.push(`- **Seguimiento Ex-Post:** ${e.exPost.summaryText}`);
    lines.push('');
  }

  return lines.join('\n');
}

export async function processNGeo05Narrator(
  panelStorageDir: string,
  inputs: NGeo05NarratorInputTick[],
): Promise<NGeo05NarratorPayload> {
  const bookFile = path.join(panelStorageDir, 'ngeo05_narrador.json');
  const bitacoraFile = path.join(panelStorageDir, 'ngeo05_bitacora.md');

  let book = createDefaultBook();
  try {
    if (fs.existsSync(bookFile)) {
      const raw = await fs.promises.readFile(bookFile, 'utf8');
      if (raw && raw[0] !== '\0') {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.entries) && parsed.summary && parsed.wallLedger) {
          book = parsed;
        }
      }
    }
  } catch {
    book = createDefaultBook();
  }

  const seenTicks = new Set<string>(book.processedTicks || []);
  const candleMap = new Map<string, CandlePoint>();
  for (const c of book.candles || []) {
    if (c?.tickKey) candleMap.set(c.tickKey, c);
  }

  const sortedInputs = sortTicksChronologically(inputs);
  for (const inp of sortedInputs) {
    if (inp.candle && (inp.candle.close != null || inp.candle.high != null || inp.candle.low != null)) {
      candleMap.set(inp.tickKey, {
        tickKey: inp.tickKey,
        timestamp: inp.timestamp,
        high: numOrNull(inp.candle.high ?? inp.candle.close, 5),
        low: numOrNull(inp.candle.low ?? inp.candle.close, 5),
        close: numOrNull(inp.candle.close, 5),
      });
    }
  }

  const allCandlesSorted = sortTicksChronologically(Array.from(candleMap.values()));
  const candleIndexMap = new Map<string, number>();
  allCandlesSorted.forEach((c, idx) => candleIndexMap.set(c.tickKey, idx));

  const inputByTick = new Map<string, NGeo05NarratorInputTick>();
  for (const inp of sortedInputs) {
    inputByTick.set(inp.tickKey, inp);
  }

  let backfilledH1 = false;
  for (const existingEntry of book.entries) {
    if (existingEntry.microSample && existingEntry.microSample.dir1h === undefined) {
      const inp = inputByTick.get(existingEntry.tickKey);
      if (inp?.directions?.macro || inp?.directions?.macroTrend) {
        const mac = inp.directions.macro;
        const macTrend = inp.directions.macroTrend;
        existingEntry.microSample.dir1h = normalizeCanonicalDir(typeof mac?.direction === 'string' ? mac.direction : null);
        existingEntry.microSample.dir1hScore = numOrNull(mac?.directional_score, 2);
        existingEntry.microSample.dir1hClear = typeof mac?.is_direction_clear === 'boolean' ? mac.is_direction_clear : null;
        existingEntry.microSample.dir1hAdx = numOrNull(mac?.directional_strength?.adx, 1);
        existingEntry.microSample.trend1h = normalizeCanonicalDir(typeof macTrend?.macro_trend_direction === 'string' ? macTrend.macro_trend_direction : null);
        backfilledH1 = true;
      }
    }
  }

  let addedCount = 0;
  for (const inp of sortedInputs) {
    if (!inp.ngeo05Trace || seenTicks.has(inp.tickKey)) continue;

    const tr = inp.ngeo05Trace;
    const out = tr.output && typeof tr.output === 'object' ? tr.output : tr;
    const verdict = String(tr.verdict || out.verdict || 'NOT_AVAILABLE');
    const assessmentStatus = String(tr.assessment_status || out.assessment_status || 'NOT_AVAILABLE');
    const reasonCodes: string[] = Array.isArray(out.reason_codes) ? out.reason_codes.map(String) : [];
    const wallClass = out.wall_class ? String(out.wall_class) : null;
    const impulseClass = out.impulse_class ? String(out.impulse_class) : null;

    const firstWall = mapWallDescriptor(out.first_wall, wallClass);
    const nextWall = mapWallDescriptor(out.next_wall, null);

    const trig = out.trigger_evidence || {};
    const env = out.environmental_evidence || {};

    const isCriticalIntactHigherWall = Boolean(
      firstWall &&
      (firstWall.timeframe === 'H1' ||
        (firstWall.timeframe === 'M15' && (wallClass === 'STRONG' || firstWall.nativeStrengthClass === 'MAJOR'))) &&
      (firstWall.rejections ?? 0) <= 1,
    );

    const bridge = buildBridge(
      verdict,
      tr.wall_selection_for_geo ?? null,
      tr.k1_action ?? null,
      firstWall,
      nextWall,
      inp.geo01Meta,
      inp.k2Summary,
    );

    const microSample = buildMicroSample(verdict, reasonCodes, trig, inp.directions);
    const whyText = explainReasonCodes(verdict, reasonCodes, out.reasoning ?? null, firstWall, nextWall, trig, env);

    const price =
      firstWall?.currentPrice ??
      numOrNull(inp.candle?.close, 5);

    const entry: NGeo05NarratorEntry = {
      tickKey: inp.tickKey,
      timestamp: inp.timestamp,
      timestampIso: inp.timestampIso,
      dateKey: inp.dateKey,
      session: inp.session,
      price,
      assessmentStatus,
      verdict,
      reasonCodes,
      whyText,
      impulseClass,
      wallClass,
      isCriticalIntactHigherWall,
      removedRefs: Array.isArray(tr.removed_refs) ? tr.removed_refs.map(String) : [],
      firstWall,
      nextWall,
      bridge,
      triggerEvidence: {
        impulseSide: trig.impulse_side ?? null,
        isImpulseReady: typeof trig.is_impulse_ready === 'boolean' ? trig.is_impulse_ready : null,
        isTriggerConfirmed: typeof trig.is_trigger_confirmed === 'boolean' ? trig.is_trigger_confirmed : null,
        forceState: trig.force_state ?? null,
        entryForceScore: numOrNull(trig.entry_force_score, 2),
        efficiencyRatio: numOrNull(trig.efficiency_ratio, 2),
        continuationCapacity: numOrNull(trig.continuation_capacity, 2),
        exhaustionDetected: typeof trig.exhaustion_detected === 'boolean' ? trig.exhaustion_detected : null,
        remainingPotentialPips: numOrNull(trig.remaining_potential_pips, 1),
        microDirection: trig.micro_direction ?? null,
        microForceScore: numOrNull(trig.micro_force_score, 2),
        microImpulsePips: numOrNull(trig.micro_impulse_pips, 1),
      },
      environment: {
        atrPips: numOrNull(env.atr_pips, 2),
        wallDistanceAtr: numOrNull(env.wall_distance_atr, 2),
        marketRegime: env.market_regime ?? null,
        volatilityZ: numOrNull(env.volatility_z, 2),
        volatilityAnomaly: typeof env.volatility_anomaly === 'boolean' ? env.volatility_anomaly : null,
        isVolumeConfirmation: typeof env.is_volume_confirmation === 'boolean' ? env.is_volume_confirmation : null,
        volumeConfirmationAligned: typeof env.volume_confirmation_aligned === 'boolean' ? env.volume_confirmation_aligned : null,
        isVolumeDivergence: typeof env.is_volume_divergence === 'boolean' ? env.is_volume_divergence : null,
        churnDetected: typeof env.churn_detected === 'boolean' ? env.churn_detected : null,
      },
      microSample,
      exPost: {
        outcome: 'PENDIENTE',
        windowCandlesChecked: 0,
        touchedWall: false,
        crossedFarEdge: false,
        maxFavorablePrice: null,
        maxAdversePrice: null,
        resolvedAtTick: null,
        summaryText: `Esperando hasta ${EX_POST_WINDOW} velas M5 posteriores.`,
      },
      verdictSummary: inp.verdictSummary,
      appliedExPostToLedger: false,
    };

    // Summary counters
    book.summary.totalEvaluated += 1;
    if (verdict === 'ROMPE') book.summary.rompeCount += 1;
    else if (verdict === 'NO_ROMPE') book.summary.noRompeCount += 1;
    else book.summary.notAvailableCount += 1;

    if (!firstWall) book.summary.byWallTimeframe.NONE += 1;
    else if (firstWall.timeframe === 'H1') book.summary.byWallTimeframe.H1 += 1;
    else if (firstWall.timeframe === 'M15') book.summary.byWallTimeframe.M15 += 1;
    else book.summary.byWallTimeframe.M5 += 1;

    if (isCriticalIntactHigherWall) book.summary.criticalIntactHigherWallCount += 1;

    if (microSample.category === 'CONJUNTO_A_FAVOR') book.summary.microComparison.conjuntoAFavor.total += 1;
    else if (microSample.category === 'AVISO_FRENO_CONTRA_MURO') book.summary.microComparison.avisoFrenoContraMuro.total += 1;
    else if (microSample.category === 'MICRO_LISTA_TRIGGER_DEBIL') book.summary.microComparison.microListaTriggerDebil.total += 1;
    else book.summary.microComparison.sinDatoMicro += 1;

    // ByDate counters
    if (!book.byDate[inp.dateKey]) {
      book.byDate[inp.dateKey] = {
        dateKey: inp.dateKey,
        total: 0,
        rompe: 0,
        noRompe: 0,
        notAvailable: 0,
        rompeConfirmada: 0,
        falsaRuptura: 0,
        noRompeAcertado: 0,
        frenoFalso: 0,
        sessions: {},
      };
    }
    const ds = book.byDate[inp.dateKey];
    ds.total += 1;
    if (verdict === 'ROMPE') ds.rompe += 1;
    else if (verdict === 'NO_ROMPE') ds.noRompe += 1;
    else ds.notAvailable += 1;
    ds.sessions[inp.session] = (ds.sessions[inp.session] || 0) + 1;

    // Wall Ledger
    if (firstWall) {
      const wallKey = `${firstWall.timeframe}:${firstWall.wallRef}`;
      const existing = book.wallLedger[wallKey];
      const dirSum = `Micro:${microSample.microDirection} | 5M:${microSample.dir5m} | 15M:${microSample.dir15m} | 1H:T=${microSample.trend1h ?? 'NONE'}/D=${microSample.dir1h ?? 'NONE'}`;
      if (!existing) {
        book.wallLedger[wallKey] = {
          wallKey,
          wallRef: firstWall.wallRef,
          timeframe: firstWall.timeframe,
          wallType: firstWall.wallType,
          zoneLow: firstWall.zoneLow,
          zoneHigh: firstWall.zoneHigh,
          lastStrength: firstWall.strength,
          lastNativeClass: firstWall.nativeStrengthClass,
          lastWallClass: firstWall.wallClass,
          timesFaced: 1,
          rompeVerdicts: verdict === 'ROMPE' ? 1 : 0,
          noRompeVerdicts: verdict === 'NO_ROMPE' ? 1 : 0,
          c4Touches: firstWall.touches,
          c4Rejections: firstWall.rejections,
          observedBounces: 0,
          observedBreaks: 0,
          falseBreakouts: 0,
          missedBreakouts: 0,
          firstSeenIso: inp.timestampIso,
          lastSeenIso: inp.timestampIso,
          lastSeenTick: inp.tickKey,
          lastVerdict: verdict,
          lastDistancePips: firstWall.distancePips,
          lastMicroNote: microSample.category,
          lastDirectionsSummary: dirSum,
        };
      } else {
        existing.zoneLow = firstWall.zoneLow;
        existing.zoneHigh = firstWall.zoneHigh;
        existing.lastStrength = firstWall.strength ?? existing.lastStrength;
        existing.lastNativeClass = firstWall.nativeStrengthClass ?? existing.lastNativeClass;
        existing.lastWallClass = firstWall.wallClass ?? existing.lastWallClass;
        existing.timesFaced += 1;
        if (verdict === 'ROMPE') existing.rompeVerdicts += 1;
        else if (verdict === 'NO_ROMPE') existing.noRompeVerdicts += 1;
        existing.c4Touches = firstWall.touches ?? existing.c4Touches;
        existing.c4Rejections = firstWall.rejections ?? existing.c4Rejections;
        existing.lastSeenIso = inp.timestampIso;
        existing.lastSeenTick = inp.tickKey;
        existing.lastVerdict = verdict;
        existing.lastDistancePips = firstWall.distancePips;
        existing.lastMicroNote = microSample.category;
        existing.lastDirectionsSummary = dirSum;
      }
    }

    book.entries.unshift(entry);
    seenTicks.add(inp.tickKey);
    addedCount += 1;
  }

  // Re-evaluar entradas PENDIENTE frente a velas nuevas
  let resolvedCount = 0;
  let pendingCount = 0;
  for (const entry of book.entries) {
    if (entry.exPost.outcome === 'PENDIENTE') {
      const updated = evaluateExPostForEntry(entry, allCandlesSorted, candleIndexMap);
      entry.exPost = updated;
      if (updated.outcome === 'PENDIENTE') {
        pendingCount += 1;
      } else {
        applyExPostStats(book, entry);
        resolvedCount += 1;
      }
    }
  }
  book.summary.exPost.pending = pendingCount;

  const tfOrder: Record<string, number> = { H1: 0, M15: 1, M5: 2 };
  const wallLedgerSorted = Object.values(book.wallLedger).sort(
    (a, b) =>
      (tfOrder[a.timeframe] ?? 3) - (tfOrder[b.timeframe] ?? 3) ||
      b.timesFaced - a.timesFaced ||
      b.lastSeenIso.localeCompare(a.lastSeenIso),
  );
  const byDateSorted = Object.values(book.byDate).sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const needWrite = addedCount > 0 || resolvedCount > 0 || backfilledH1 || !fs.existsSync(bookFile) || !fs.existsSync(bitacoraFile);
  if (needWrite) {
    book.entries = book.entries.slice(0, MAX_STORED_ENTRIES);
    book.candles = allCandlesSorted.slice(-MAX_CANDLES_STORED);
    book.processedTicks = Array.from(seenTicks).slice(-MAX_PROCESSED_KEYS);

    try {
      if (!fs.existsSync(panelStorageDir)) fs.mkdirSync(panelStorageDir, { recursive: true });
      await fs.promises.writeFile(bookFile, JSON.stringify(book, null, 2), 'utf8');
      await fs.promises.writeFile(bitacoraFile, buildBitacoraMarkdown(book, wallLedgerSorted, byDateSorted), 'utf8');
    } catch {
      // Fail-silent
    }
  }

  return {
    updatedAt: Date.now(),
    jsonPath: bookFile,
    bitacoraPath: bitacoraFile,
    totalStoredEntries: book.entries.length,
    visibleEntriesCount: Math.min(book.entries.length, MAX_VISIBLE_ENTRIES),
    summary: book.summary,
    byDate: byDateSorted.slice(0, 30),
    wallLedger: wallLedgerSorted.slice(0, 100),
    entries: book.entries.slice(0, MAX_VISIBLE_ENTRIES),
  };
}
