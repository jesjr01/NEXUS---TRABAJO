/**
 * L02_RecorridoInterior.ts — CAPA 6 — FAMILIA LATERAL — NEXUS EUR/USD (M5 dentro de canal H1 lateral)
 *
 * FASE A — EVALUACIÓN DEL EVENTO (RECORRIDO INTERIOR DEL CANAL)
 *   Detecta desplazamientos direccionales limpios que nacen y se desarrollan dentro del
 *   corredor H1 lateral (BUY o SELL), avanzando hacia la siguiente barrera estructural
 *   (INTERNAL_M5, INTERNAL_M15, INTERNAL_H1, MIDPOINT u OPPOSITE_LIMIT), sin exigir
 *   toque ni rechazo previo en techo o piso H1.
 *
 * SEPARACIÓN ESTRICTA CON L01_DefensaLimite
 *   - L01 es dueña exclusiva de los bordes del canal (<=20%, >=80%, o dentro de piso_zona/techo_zona).
 *   - L02 opera estrictamente en el interior: 20% < pct_canal < 80% y piso_zona[1] < px < techo_zona[0].
 *
 * SIN RISK_STATE NI VETO DE RIESGO
 *   - Al igual que 01..05, esta neurona evalúa únicamente la técnica del evento.
 *   - NO recibe ni evalúa `risk_state` ni emite `HOSTILE_ENVIRONMENT`.
 *
 * ALCANCE ACTUAL
 *   - Fase A: detección y aprobación del evento en el corredor interior H1.
 *   - Etapa 2: evaluación propia de ruptura sobre `target_barrier` con veredicto único
 *     `breakout_verdict: 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE'` (sin ambigüedad, sin N-GEO-05).
 *   - Fase B: evaluación causal posterior (`evaluateL02PostEntryPhaseB`) desde t + 1.
 */

import {
  buildLateralGroupedWallGeometry,
  evaluateLateralExpansionBreakout,
  evaluateLateralPostEntryPhaseB,
  resolveLateralSecondWallCandidate,
  type LateralBreakoutVerdict,
  type LateralExecutionCostsInput,
  type LateralExpansionBreakoutEvaluation,
  type LateralGroupedWallGeometry,
  type LateralPipelineWallSelection,
  type LateralPostEntryPhaseBInput,
  type LateralPostEntryPhaseBReport,
} from './LateralBreakoutEvaluator';

export type L02BreakoutVerdict = LateralBreakoutVerdict;
export type L02PipelineWallSelection = LateralPipelineWallSelection;
export type L02ExecutionCostsInput = LateralExecutionCostsInput;
export type L02GroupedWallGeometry = LateralGroupedWallGeometry;
export type L02ExpansionBreakoutEvaluation = LateralExpansionBreakoutEvaluation;
export type L02PostEntryPhaseBInput = LateralPostEntryPhaseBInput;
export type L02PostEntryPhaseBReport = LateralPostEntryPhaseBReport;

// ═══════════════════════════════════════════════════════════════════════════════
// CONTRATOS DE ENTRADA / SALIDA Y CONFIGURACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

export type L02RegimenEstado =
  | 'LATERALIDAD_PROTEGIDA'
  | 'TRANSICION_EN_DISPUTA'
  | 'REGIMEN_TENDENCIAL'
  | 'SIN_EPISODIO';

export type L02Verdict =
  | 'RECORRIDO_INTERIOR_ALCISTA_CONFIRMADO'
  | 'RECORRIDO_INTERIOR_BAJISTA_CONFIRMADO'
  | 'EN_VIGILANCIA_RECORRIDO_INTERIOR'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO_INTERIOR';

export type L02WaitingFor =
  | 'M5_DIR_EFFICIENCY'
  | 'M15_DIRECTION_ALIGNED'
  | 'M5_TREND_ALIGNMENT'
  | 'TRIGGER_CONFIRMATION'
  | 'MICRO_DIRECTION_ALIGNED'
  | 'MICROSTRUCTURE_CLEAN';

export type L02NotApplicableReason =
  | 'LATERAL_REGIME_NOT_ACTIVE'
  | 'CHANNEL_TOO_COMPRESSED'
  | 'CHANNEL_BROKEN_OUTSIDE'
  | 'IN_LIMIT_ZONE_OWNED_BY_L01'
  | 'NO_DIRECTIONAL_DRIVE'
  | 'M15_DIRECTION_OPPOSED'
  | 'M5_TREND_OPPOSED'
  | 'NO_SPACE_FOR_SCALP'
  | 'CHASE_TOO_LATE'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'EVENT_ALREADY_HANDLED'
  | 'MISSING_CRITICAL_METADATA';

export type L02WallContext = 'H1' | 'M15' | 'M5';

export type L02LimitingWallRole =
  | 'INTERNAL_M5'
  | 'INTERNAL_M15'
  | 'INTERNAL_H1'
  | 'MIDPOINT'
  | 'OPPOSITE_LIMIT';

export interface L02Check {
  id: string;
  passed: boolean | null;
  value: unknown;
  threshold: unknown;
  source: string;
}

export interface L02RecorridoInteriorInput {
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  direction_state: unknown;
  lateral_context?: unknown;
  pullback_state?: unknown;
  execution_costs?: LateralExecutionCostsInput;
  candle_closed?: boolean;
  pip_size?: number;
}

export interface L02RecorridoInteriorConfig {
  minChannelWidthPips: number;
  interiorMinPct: number;
  interiorMaxPct: number;
  minM5EfficiencyRatio: number;
  allowM15NeutralWithM5Trend: boolean;
  requireM5TrendAligned: boolean;
  minFreeSpacePips: number;
  maxLegChaseFraction: number;
  maxInteriorWatchCandles: number;
  rearmRetracePips: number;
  minTimingScore: number;
  maxFakeoutProbability: number;
  maxMicrostructureRisk: number;
  allowedMicroStates: readonly ('CLEAR' | 'FORMING')[];
  insideWallTolerancePips: number;
  minPivotInvalidationAtr: number;
  fallbackZoneHalfWidthPips: number;
  breakBufferAtr: number;
  wallMergeTolerancePips: number;
  postWallMinExpansionPips: number;
  acceptanceClosesRequired: number;
  pipSize: number;
}

export const DEFAULT_CONFIG: Readonly<L02RecorridoInteriorConfig> = Object.freeze({
  minChannelWidthPips: 12.0,
  interiorMinPct: 20,
  interiorMaxPct: 80,
  minM5EfficiencyRatio: 0.25,
  allowM15NeutralWithM5Trend: false,
  requireM5TrendAligned: true,
  minFreeSpacePips: 5.0,
  maxLegChaseFraction: 0.60,
  maxInteriorWatchCandles: 6,
  rearmRetracePips: 4.0,
  minTimingScore: 0.45,
  maxFakeoutProbability: 0.35,
  maxMicrostructureRisk: 0.60,
  allowedMicroStates: Object.freeze(['CLEAR'] as const),
  insideWallTolerancePips: 0.5,
  minPivotInvalidationAtr: 0.5,
  fallbackZoneHalfWidthPips: 3.0,
  breakBufferAtr: 0.25,
  wallMergeTolerancePips: 0.5,
  postWallMinExpansionPips: 5.0,
  acceptanceClosesRequired: 2,
  pipSize: 0.0001,
});

export interface NeuronaL02RecorridoInteriorOutput {
  neuron_id: 'L02_recorrido_interior';
  familia: 'LATERAL';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: L02Verdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'H1_CORRIDOR_INTERIOR_DRIVE';
    why: string;
    reference_price: number;
    corridor_cycle_id: string;
    channel_context: {
      episodio_id: string | null;
      estado_regimen: 'LATERALIDAD_PROTEGIDA' | 'TRANSICION_EN_DISPUTA';
      pct_canal: number;
      mitad_canal: 'MITAD_SUPERIOR' | 'MITAD_INFERIOR' | 'CENTRO';
      piso_zona: [number, number];
      techo_zona: [number, number];
      midpoint: number;
      ancho_pips: number;
      dist_piso_zona_pips: number;
      dist_techo_zona_pips: number;
      dist_midpoint_pips: number;
    };
    drive_evidence: {
      alignment_tier: 'M5_ER_PLUS_M15_DIR' | 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL';
      m5_dir: 'BULL' | 'BEAR';
      m5_dir_er: number;
      m5_dir_adx: number | null;
      m15_dir: 'BULL' | 'BEAR' | 'NEUTRAL';
      m15_dir_er: number | null;
      m5_trend: string;
      m5_trend_phase: string | null;
      h1_dir: string | null;
      h1_trend: string | null;
      micro_state: 'CLEAR' | 'FORMING';
      pullback_context_present: boolean;
      candles_watched: number;
    };
    target_barrier: {
      role: L02LimitingWallRole;
      timeframe: L02WallContext;
      wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
      level_ref: string | null;
      price: number;
      zone_low: number;
      zone_high: number;
      distance_pips: number;
      distance_atr: number;
    };
    k2_references: {
      invalidation_price: number;
      invalidation_source:
        | 'GEOMETRY_HISTORY_PIVOT'
        | 'PROTECTED_LEVEL'
        | 'NEAREST_STRUCTURAL_LEVEL'
        | 'CHANNEL_LIMIT_ZONE';
      target_reference_price: number;
      free_space_pips: number;
      limiting_wall_context: L02WallContext;
      limiting_wall_role: L02LimitingWallRole;
    };
    expansion_breakout_evaluation: L02ExpansionBreakoutEvaluation;
  };
  waiting_for: L02WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: L02NotApplicableReason | null;
  checks: L02Check[];
  warnings: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// MEMORIA EXPLÍCITA DE CICLO EN RAM DEL MÓDULO (CON RESET EXPLÍCITO)
// ═══════════════════════════════════════════════════════════════════════════════

interface L02CorridorWatchState {
  corridorCycleId: string;
  episodioId: string | null;
  direction: 'BUY' | 'SELL';
  targetBarrierKey: string;
  firstSnapshotId: string;
  lastSnapshotId: string;
  candlesWatched: number;
  originPrice: number;
  lastClose: number;
  sawDriveResetAfterClose: boolean;
  lastOutput: NeuronaL02RecorridoInteriorOutput | null;
}

interface L02ClosedCycle {
  corridorCycleId: string;
  episodioId: string | null;
  direction: 'BUY' | 'SELL';
  targetBarrierKey: string;
  lastClose: number;
  sawDriveResetAfterClose: boolean;
  awaitingRearm: boolean;
}

interface L02ModuleState {
  watch: L02CorridorWatchState | null;
  closed: L02ClosedCycle | null;
  lastGlobalSnapshotId: string | null;
  lastGlobalOutput: NeuronaL02RecorridoInteriorOutput | null;
}

const moduleState: L02ModuleState = {
  watch: null,
  closed: null,
  lastGlobalSnapshotId: null,
  lastGlobalOutput: null,
};

export function resetL02RecorridoInteriorMemory(): void {
  moduleState.watch = null;
  moduleState.closed = null;
  moduleState.lastGlobalSnapshotId = null;
  moduleState.lastGlobalOutput = null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// UTILIDADES SEGURAS
// ═══════════════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : null;
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asBool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
}

function roundPips(v: number): number {
  return Number(v.toFixed(2));
}

function zonesOverlap(a: [number, number], b: [number, number]): boolean {
  return Math.max(a[0], b[0]) <= Math.min(a[1], b[1]);
}

function makeOutput(params: {
  status: NeuronaL02RecorridoInteriorOutput['status'];
  verdict: L02Verdict;
  entry?: NeuronaL02RecorridoInteriorOutput['entry'];
  waitingFor?: L02WaitingFor[];
  seekingDirection?: 'BUY' | 'SELL' | null;
  reason?: L02NotApplicableReason | null;
  checks: L02Check[];
  warnings?: string[];
}): NeuronaL02RecorridoInteriorOutput {
  return {
    neuron_id: 'L02_recorrido_interior',
    familia: 'LATERAL',
    status: params.status,
    verdict: params.verdict,
    entry: params.entry ?? null,
    waiting_for: params.waitingFor ?? [],
    seeking_direction: params.seekingDirection ?? null,
    not_applicable_reason: params.reason ?? null,
    checks: params.checks,
    warnings: params.warnings ?? [],
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESOLUCIÓN DE CANAL H1, DIRECCIÓN Y OBSTÁCULOS
// ═══════════════════════════════════════════════════════════════════════════════

interface ObstacleCandidate {
  role: L02LimitingWallRole;
  timeframe: L02WallContext;
  wallType: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  levelRef: string | null;
  price: number;
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  touches?: number | null;
  rejections?: number | null;
  observedRejection?: boolean | null;
  status?: string | null;
  edge: number;
  distPips: number;
}

interface ResolvedChannel {
  episodioId: string | null;
  estadoRegimen: L02RegimenEstado;
  techoPrecio: number;
  techoZona: [number, number];
  techoLevelRef: string | null;
  pisoPrecio: number;
  pisoZona: [number, number];
  pisoLevelRef: string | null;
  midpoint: number;
  anchoPips: number;
  muroInternoSuperior: ObstacleCandidate | null;
  muroInternoInferior: ObstacleCandidate | null;
}

function parseRegimen(raw: unknown): L02RegimenEstado {
  const s = asStr(raw);
  if (
    s === 'LATERALIDAD_PROTEGIDA' ||
    s === 'TRANSICION_EN_DISPUTA' ||
    s === 'REGIMEN_TENDENCIAL' ||
    s === 'SIN_EPISODIO'
  ) {
    return s;
  }
  return 'SIN_EPISODIO';
}

function parseZonaTuple(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const a = asNum(v[0]);
  const b = asNum(v[1]);
  if (a === null || b === null) return null;
  return [Math.min(a, b), Math.max(a, b)];
}

function resolveZoneFromLevels(
  targetPrice: number,
  levelRef: string | null,
  levels: unknown,
  halfFallbackPrice: number,
): { zona: [number, number]; resolvedRef: string | null } {
  const arr = Array.isArray(levels) ? levels : [];
  let matched: Rec | null = null;
  if (levelRef) {
    for (const item of arr) {
      const r = asRec(item);
      if (r && asStr(r.level_ref) === levelRef) {
        matched = r;
        break;
      }
    }
  }
  if (!matched) {
    let bestDist = Number.POSITIVE_INFINITY;
    for (const item of arr) {
      const r = asRec(item);
      const p = r ? asNum(r.price) : null;
      if (r && p !== null) {
        const d = Math.abs(p - targetPrice);
        if (d < bestDist && d <= halfFallbackPrice * 4) {
          bestDist = d;
          matched = r;
        }
      }
    }
  }
  if (matched) {
    const zl = asNum(matched.zone_low);
    const zh = asNum(matched.zone_high);
    if (zl !== null && zh !== null) {
      return {
        zona: [Math.min(zl, zh), Math.max(zl, zh)],
        resolvedRef: asStr(matched.level_ref) ?? levelRef,
      };
    }
  }
  return {
    zona: [targetPrice - halfFallbackPrice, targetPrice + halfFallbackPrice],
    resolvedRef: levelRef,
  };
}

function resolveChannel(
  lateralCtx: Rec | null,
  macroStruct: Rec | null,
  cfg: L02RecorridoInteriorConfig,
  pip: number,
): ResolvedChannel | null {
  const halfFallback = cfg.fallbackZoneHalfWidthPips * pip;

  // Prioridad 1: `lateral_context` (NarradorGlobalLateralOutput / futuro MapaEspacialLateral)
  if (lateralCtx) {
    const canal = asRec(lateralCtx.canal_h1) ?? asRec(lateralCtx.canal);
    const tp = canal ? asNum(canal.techo_precio) : null;
    const pp = canal ? asNum(canal.piso_precio) : null;
    const tz = canal ? parseZonaTuple(canal.techo_zona) : null;
    const pz = canal ? parseZonaTuple(canal.piso_zona) : null;
    if (canal && tp !== null && pp !== null && tz && pz && tp > pp) {
      const mid = asNum(canal.midpoint) ?? (tp + pp) / 2;
      const ancho = asNum(canal.ancho_pips) ?? (tp - pp) / pip;
      const estadoReg = parseRegimen(lateralCtx.estado_regimen);

      const parseAuxWall = (rawWall: unknown, wallType: 'SUPPORT' | 'RESISTANCE'): ObstacleCandidate | null => {
        const w = asRec(rawWall);
        const wp = w ? asNum(w.price) : null;
        const wz = w ? parseZonaTuple(w.zona) : null;
        if (!w || wp === null || !wz) return null;
        return {
          role: 'INTERNAL_H1',
          timeframe: 'H1',
          wallType,
          levelRef: asStr(w.level_ref),
          price: wp,
          zoneLow: wz[0],
          zoneHigh: wz[1],
          strength: asNum(w.strength),
          edge: wallType === 'RESISTANCE' ? wz[0] : wz[1],
          distPips: 0,
        };
      };

      return {
        episodioId: asStr(lateralCtx.episodio_id),
        estadoRegimen: estadoReg,
        techoPrecio: tp,
        techoZona: tz,
        techoLevelRef: asStr(canal.techo_level_ref),
        pisoPrecio: pp,
        pisoZona: pz,
        pisoLevelRef: asStr(canal.piso_level_ref),
        midpoint: mid,
        anchoPips: roundPips(ancho),
        muroInternoSuperior: parseAuxWall(lateralCtx.muro_interno_superior ?? canal.muro_interno_superior, 'RESISTANCE'),
        muroInternoInferior: parseAuxWall(lateralCtx.muro_interno_inferior ?? canal.muro_interno_inferior, 'SUPPORT'),
      };
    }
  }

  // Prioridad 2: Respaldo explícito desde `structure_state.macro.macro_range_zones[0]`
  const ranges = macroStruct && Array.isArray(macroStruct.macro_range_zones) ? macroStruct.macro_range_zones : [];
  if (ranges.length === 0) return null;
  const r0 = asRec(ranges[0]);
  if (!r0) return null;
  const upper = asNum(r0.upper_bound);
  const lower = asNum(r0.lower_bound);
  if (upper === null || lower === null || upper <= lower) return null;

  const techo = resolveZoneFromLevels(upper, asStr(r0.upper_level_ref), macroStruct?.macro_resistance_levels, halfFallback);
  const piso = resolveZoneFromLevels(lower, asStr(r0.lower_level_ref), macroStruct?.macro_support_levels, halfFallback);
  const mid = asNum(r0.midpoint) ?? (upper + lower) / 2;
  const ancho = asNum(r0.width_pips) ?? (upper - lower) / pip;

  return {
    episodioId: asStr(r0.range_ref),
    estadoRegimen: lateralCtx ? parseRegimen(lateralCtx.estado_regimen) : 'SIN_EPISODIO',
    techoPrecio: upper,
    techoZona: techo.zona,
    techoLevelRef: techo.resolvedRef,
    pisoPrecio: lower,
    pisoZona: piso.zona,
    pisoLevelRef: piso.resolvedRef,
    midpoint: mid,
    anchoPips: roundPips(ancho),
    muroInternoSuperior: null,
    muroInternoInferior: null,
  };
}

function normalizeTriggerSide(raw: string | null): 'BULL' | 'BEAR' | 'NEUTRAL' | null {
  if (!raw) return null;
  const u = raw.toUpperCase();
  if (u === 'ALCISTA' || u === 'BULL' || u === 'BULLISH' || u === 'BUY') return 'BULL';
  if (u === 'BAJISTA' || u === 'BEAR' || u === 'BEARISH' || u === 'SELL') return 'BEAR';
  if (u === 'NEUTRAL' || u === 'LATERAL') return 'NEUTRAL';
  return null;
}

function normalizeSimpleDir(raw: unknown): 'BULL' | 'BEAR' | 'NEUTRAL' | null {
  const s = asStr(raw);
  if (!s) return null;
  const u = s.toUpperCase();
  if (u === 'BULL' || u === 'ALCISTA' || u === 'BULLISH' || u === 'BUY') return 'BULL';
  if (u === 'BEAR' || u === 'BAJISTA' || u === 'BEARISH' || u === 'SELL') return 'BEAR';
  if (u === 'NEUTRAL' || u === 'LATERAL') return 'NEUTRAL';
  return null;
}

function normalizeTrendDir(raw: unknown): 'ALCISTA' | 'BAJISTA' | 'LATERAL' | null {
  const s = asStr(raw);
  if (!s) return null;
  const u = s.toUpperCase();
  if (u === 'ALCISTA' || u === 'BULL' || u === 'BULLISH') return 'ALCISTA';
  if (u === 'BAJISTA' || u === 'BEAR' || u === 'BEARISH') return 'BAJISTA';
  if (u === 'LATERAL' || u === 'NEUTRAL') return 'LATERAL';
  return null;
}

function collectForwardBarriers(params: {
  direction: 'BUY' | 'SELL';
  refPrice: number;
  canal: ResolvedChannel;
  opStruct: Rec | null;
  tacStruct: Rec | null;
  macroStruct: Rec | null;
  cfg: L02RecorridoInteriorConfig;
  pip: number;
}): ObstacleCandidate {
  const { direction, refPrice, canal, opStruct, tacStruct, macroStruct, cfg, pip } = params;
  const isBuy = direction === 'BUY';
  const originLimitZone = isBuy ? canal.pisoZona : canal.techoZona;
  const tolPrice = cfg.insideWallTolerancePips * pip;
  const candidates: ObstacleCandidate[] = [];

  const pushLevel = (
    raw: unknown,
    role: L02LimitingWallRole,
    timeframe: L02WallContext,
    wallType: 'SUPPORT' | 'RESISTANCE',
  ) => {
    const r = asRec(raw);
    if (!r) return;
    const status = asStr(r.status);
    if (status && status.toUpperCase() === 'BROKEN') return;
    const price = asNum(r.price);
    const zl = asNum(r.zone_low) ?? price;
    const zh = asNum(r.zone_high) ?? price;
    if (zl === null || zh === null || price === null) return;
    const zone: [number, number] = [Math.min(zl, zh), Math.max(zl, zh)];
    if (zonesOverlap(zone, originLimitZone)) return;

    const edge = isBuy ? zone[0] : zone[1];
    const ahead = isBuy ? edge > refPrice - tolPrice : edge < refPrice + tolPrice;
    if (!ahead) return;
    const distPips = Math.max(0, (isBuy ? edge - refPrice : refPrice - edge) / pip);
    candidates.push({
      role,
      timeframe,
      wallType,
      levelRef: asStr(r.source_level_ref) ?? asStr(r.level_ref) ?? asStr(r.obstacle_ref),
      price,
      zoneLow: zone[0],
      zoneHigh: zone[1],
      strength: asNum(r.strength),
      touches: asNum(r.touches),
      rejections: asNum(r.rejections),
      observedRejection: asBool(r.observed_rejection),
      status,
      edge,
      distPips,
    });
  };

  const wantType: 'SUPPORT' | 'RESISTANCE' = isBuy ? 'RESISTANCE' : 'SUPPORT';
  if (opStruct) {
    const listKey = isBuy ? 'operational_obstacles_above' : 'operational_obstacles_below';
    const lvKey = isBuy ? 'operational_resistance_levels' : 'operational_support_levels';
    const nearestKey = isBuy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
    for (const item of (Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_M5', 'M5', wantType);
    }
    for (const item of (Array.isArray(opStruct[lvKey]) ? (opStruct[lvKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_M5', 'M5', wantType);
    }
    pushLevel(opStruct[nearestKey], 'INTERNAL_M5', 'M5', wantType);
  }
  if (tacStruct) {
    const listKey = isBuy ? 'tactical_obstacles_above' : 'tactical_obstacles_below';
    const lvKey = isBuy ? 'tactical_resistance_levels' : 'tactical_support_levels';
    const nearestKey = isBuy ? 'tactical_nearest_structural_resistance' : 'tactical_nearest_structural_support';
    for (const item of (Array.isArray(tacStruct[listKey]) ? (tacStruct[listKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_M15', 'M15', wantType);
    }
    for (const item of (Array.isArray(tacStruct[lvKey]) ? (tacStruct[lvKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_M15', 'M15', wantType);
    }
    pushLevel(tacStruct[nearestKey], 'INTERNAL_M15', 'M15', wantType);
  }
  if (macroStruct) {
    const listKey = isBuy ? 'macro_obstacles_above' : 'macro_obstacles_below';
    const lvKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
    for (const item of (Array.isArray(macroStruct[listKey]) ? (macroStruct[listKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_H1', 'H1', wantType);
    }
    for (const item of (Array.isArray(macroStruct[lvKey]) ? (macroStruct[lvKey] as unknown[]) : [])) {
      pushLevel(item, 'INTERNAL_H1', 'H1', wantType);
    }
  }

  const auxH1 = isBuy ? canal.muroInternoSuperior : canal.muroInternoInferior;
  if (auxH1) {
    pushLevel(
      {
        level_ref: auxH1.levelRef,
        price: auxH1.price,
        zone_low: auxH1.zoneLow,
        zone_high: auxH1.zoneHigh,
        strength: auxH1.strength,
      },
      'INTERNAL_H1',
      'H1',
      wantType,
    );
  }

  // Midpoint solo si el precio todavía está antes del midpoint en la dirección del movimiento
  const midAhead = isBuy ? canal.midpoint > refPrice : canal.midpoint < refPrice;
  if (midAhead) {
    candidates.push({
      role: 'MIDPOINT',
      timeframe: 'H1',
      wallType: 'MIDPOINT',
      levelRef: 'H1_CHANNEL_MIDPOINT',
      price: canal.midpoint,
      zoneLow: canal.midpoint,
      zoneHigh: canal.midpoint,
      strength: null,
      edge: canal.midpoint,
      distPips: Math.max(0, (isBuy ? canal.midpoint - refPrice : refPrice - canal.midpoint) / pip),
    });
  }

  // Límite opuesto del canal H1
  const oppZone = isBuy ? canal.techoZona : canal.pisoZona;
  const oppEdge = isBuy ? oppZone[0] : oppZone[1];
  candidates.push({
    role: 'OPPOSITE_LIMIT',
    timeframe: 'H1',
    wallType: wantType,
    levelRef: isBuy ? canal.techoLevelRef : canal.pisoLevelRef,
    price: isBuy ? canal.techoPrecio : canal.pisoPrecio,
    zoneLow: oppZone[0],
    zoneHigh: oppZone[1],
    strength: null,
    edge: oppEdge,
    distPips: Math.max(0, (isBuy ? oppEdge - refPrice : refPrice - oppEdge) / pip),
  });

  const tfRank: Record<L02WallContext, number> = { H1: 3, M15: 2, M5: 1 };
  candidates.sort((a, b) => {
    const dd = a.distPips - b.distPips;
    if (Math.abs(dd) > 0.01) return dd;
    // A igualdad de distancia, priorizar muro estructural real sobre MIDPOINT y mayor timeframe
    if (a.role === 'MIDPOINT' && b.role !== 'MIDPOINT') return 1;
    if (b.role === 'MIDPOINT' && a.role !== 'MIDPOINT') return -1;
    const tr = tfRank[b.timeframe] - tfRank[a.timeframe];
    if (tr !== 0) return tr;
    return (b.strength ?? 0) - (a.strength ?? 0);
  });

  return candidates[0];
}

function resolveInvalidation(params: {
  direction: 'BUY' | 'SELL';
  currentPrice: number;
  currentAtr: number;
  m5T: Rec;
  opStruct: Rec | null;
  canal: ResolvedChannel;
  cfg: L02RecorridoInteriorConfig;
}): {
  price: number;
  source:
    | 'GEOMETRY_HISTORY_PIVOT'
    | 'PROTECTED_LEVEL'
    | 'NEAREST_STRUCTURAL_LEVEL'
    | 'CHANNEL_LIMIT_ZONE';
} | null {
  const { direction, currentPrice, currentAtr, m5T, opStruct, canal, cfg } = params;
  const isBuy = direction === 'BUY';
  const minPivotDist = cfg.minPivotInvalidationAtr * currentAtr;

  // 1. Pivote M5 confirmado opuesto más reciente (floors HL en BUY, ceilings LH en SELL)
  const geomHist = asRec(m5T.geometry_history);
  const pivots = geomHist ? (isBuy ? geomHist.floors : geomHist.ceilings) : null;
  if (Array.isArray(pivots)) {
    const wantedLabel = isBuy ? 'HL' : 'LH';
    let bestPivot: number | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const item of pivots) {
      const pv = asRec(item);
      const px = pv ? asNum(pv.price) : null;
      const lbl = pv ? asStr(pv.label)?.toUpperCase() : null;
      if (px === null || lbl !== wantedLabel) continue;
      if (isBuy ? px >= currentPrice : px <= currentPrice) continue;
      const d = Math.abs(currentPrice - px);
      if (d >= minPivotDist && d < bestDist) {
        bestDist = d;
        bestPivot = px;
      }
    }
    if (bestPivot !== null) {
      return { price: bestPivot, source: 'GEOMETRY_HISTORY_PIVOT' };
    }
  }

  // 2. Nivel protegido estructural M5 (operational_protected_lows/highs + last_protected_floor/ceiling)
  const protectedCandidates: number[] = [];
  if (opStruct) {
    const listKey = isBuy ? 'operational_protected_lows' : 'operational_protected_highs';
    const arr = Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [];
    for (const item of arr) {
      const r = asRec(item);
      const px = r ? asNum(r.price) : null;
      if (px !== null && px > 0 && (isBuy ? px < currentPrice : px > currentPrice)) {
        protectedCandidates.push(px);
      }
    }
  }
  const lastProt = geomHist
    ? asNum(isBuy ? geomHist.last_protected_floor : geomHist.last_protected_ceiling)
    : null;
  if (lastProt !== null && lastProt > 0 && (isBuy ? lastProt < currentPrice : lastProt > currentPrice)) {
    protectedCandidates.push(lastProt);
  }
  if (protectedCandidates.length > 0) {
    const chosen = isBuy ? Math.max(...protectedCandidates) : Math.min(...protectedCandidates);
    return { price: chosen, source: 'PROTECTED_LEVEL' };
  }

  // 3. Respaldo estructural inmediato detrás del precio
  if (opStruct) {
    const nearest = asRec(
      isBuy ? opStruct.operational_nearest_structural_support : opStruct.operational_nearest_structural_resistance,
    );
    const zl = nearest ? asNum(nearest.zone_low) : null;
    const zh = nearest ? asNum(nearest.zone_high) : null;
    const np = nearest ? asNum(nearest.price) : null;
    const candidate = isBuy ? (zl ?? np) : (zh ?? np);
    if (candidate !== null && candidate > 0 && (isBuy ? candidate < currentPrice : candidate > currentPrice)) {
      return { price: candidate, source: 'NEAREST_STRUCTURAL_LEVEL' };
    }
  }

  // 4. Borde del canal detrás del precio
  const fallback = isBuy ? canal.pisoZona[0] : canal.techoZona[1];
  if (isBuy ? fallback < currentPrice : fallback > currentPrice) {
    return { price: fallback, source: 'CHANNEL_LIMIT_ZONE' };
  }

  return null;
}

function resolveOriginBehindForAntiChase(params: {
  direction: 'BUY' | 'SELL';
  currentPrice: number;
  opStruct: Rec | null;
  canal: ResolvedChannel;
  invalidationSource:
    | 'GEOMETRY_HISTORY_PIVOT'
    | 'PROTECTED_LEVEL'
    | 'NEAREST_STRUCTURAL_LEVEL'
    | 'CHANNEL_LIMIT_ZONE';
  invalidationPrice: number;
  targetRole: L02LimitingWallRole;
}): number | null {
  const { direction, currentPrice, opStruct, canal, invalidationSource, invalidationPrice, targetRole } = params;
  const isBuy = direction === 'BUY';

  // Prioridad 1: pivote estructural/protegido real o nivel estructural detrás del precio
  if (invalidationSource !== 'CHANNEL_LIMIT_ZONE') {
    return invalidationPrice;
  }

  // Prioridad 2: muro estructural detrás presente en opStruct
  if (opStruct) {
    const behind = asRec(
      isBuy ? opStruct.operational_nearest_structural_support : opStruct.operational_nearest_structural_resistance,
    );
    const behindPx = behind ? asNum(behind.price) : null;
    if (behindPx !== null && (isBuy ? behindPx < currentPrice : behindPx > currentPrice)) {
      return behindPx;
    }
  }

  // Prioridad 3: si cruzó midpoint rumbo al límite opuesto
  const pastMidpoint = isBuy ? currentPrice > canal.midpoint : currentPrice < canal.midpoint;
  if (pastMidpoint) {
    return canal.midpoint;
  }

  // Prioridad 4: si apunta directo a OPPOSITE_LIMIT, medir contra borde de inicio interior (20% / 80%)
  if (targetRole === 'OPPOSITE_LIMIT') {
    const span = canal.techoPrecio - canal.pisoPrecio;
    const entryBorder = isBuy
      ? Math.max(canal.pisoZona[1], canal.pisoPrecio + span * 0.2)
      : Math.min(canal.techoZona[0], canal.techoPrecio - span * 0.2);
    if (isBuy ? entryBorder < currentPrice : entryBorder > currentPrice) {
      return entryBorder;
    }
  }

  return null;
}

function hasPullbackContext(pullbackState: unknown): boolean {
  const pb = asRec(pullbackState);
  if (!pb) return false;
  const op = asRec(pb.operational);
  const opEv = op ? asRec(op.pullback_event ?? op.pullbackEvent) : null;
  const phase = asStr(opEv?.phase ?? pb.status)?.toUpperCase();
  return Boolean(phase && phase !== 'NONE' && phase !== 'INACTIVE');
}

// ═══════════════════════════════════════════════════════════════════════════════
// FUNCIÓN PRINCIPAL — FASE A (EVALUACIÓN DEL EVENTO INTERIOR)
// ═══════════════════════════════════════════════════════════════════════════════

function evaluateL02Uncached(
  input: L02RecorridoInteriorInput,
  configOverrides: Partial<L02RecorridoInteriorConfig> = {},
): NeuronaL02RecorridoInteriorOutput {
  const cfg: L02RecorridoInteriorConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const pip = input.pip_size && input.pip_size > 0 ? input.pip_size : cfg.pipSize;
  const checks: L02Check[] = [];
  const warnings: string[] = [];

  // ── 1. DATA_INTEGRITY (fail-closed, sin risk_state)
  const tr = asRec(input.trend_state);
  const m5T = tr ? asRec(tr.operational_m5) : null;
  const m15T = tr ? asRec(tr.tactical_m15) : null;
  const h1T = tr ? asRec(tr.macro_h1) : null;
  const st = asRec(input.structure_state);
  const macroStruct = st ? asRec(st.macro) : null;
  const tacStruct = st ? asRec(st.tactical) : null;
  const opStruct = st ? asRec(st.operational) : null;
  const tg = asRec(input.trigger_state);
  const imp = tg ? asRec(tg.impulse) : null;
  const td = imp ? asRec(imp.trigger_data) : null;
  const ep = tg ? asRec(tg.entryPrecision) : null;
  const ms = tg ? asRec(tg.microstructure) : null;
  const ds = asRec(input.direction_state);
  const dOp = ds ? asRec(ds.operational) : null;
  const dTac = ds ? asRec(ds.tactical) : null;
  const dMac = ds ? asRec(ds.macro) : null;
  const dMicro = ds ? asRec(ds.micro) : null;
  const lateralCtx = asRec(input.lateral_context);

  const snapshotId = asStr(m5T?.snapshot_id) ?? asStr(tr?.snapshotId);
  const currentPrice = m5T ? asNum(m5T.current_price) : null;
  const currentAtr = m5T ? asNum(m5T.current_atr) : null;
  const candleClosed = input.candle_closed === true;

  const m5Dir = normalizeSimpleDir(dOp?.direction);
  const dOpPers = dOp ? asRec(dOp.directional_persistence) : null;
  const dOpStr = dOp ? asRec(dOp.directional_strength) : null;
  const m5Er = dOpPers ? asNum(dOpPers.efficiency_ratio) : null;
  const m5Adx = dOpStr ? asNum(dOpStr.adx) : null;

  const m15Dir = normalizeSimpleDir(dTac?.direction);
  const dTacPers = dTac ? asRec(dTac.directional_persistence) : null;
  const m15Er = dTacPers ? asNum(dTacPers.efficiency_ratio) : null;

  const m5TrendDir = normalizeTrendDir(m5T?.trend_direction);
  const m5TrendPhase = m5T ? asStr(m5T.trend_phase) : null;
  const m5TrendExhausted = m5T ? asBool(m5T.exhaustion_detected) : null;

  const exhaustionDetected = imp ? asBool(imp.exhaustion_detected) : null;
  const isTriggerConfirmed = td ? asBool(td.is_trigger_confirmed) : null;
  const trigMicroDirNorm = normalizeTriggerSide(td ? asStr(td.micro_direction) : null);
  const timingScore = ep ? asNum(ep.execution_timing_score) : null;
  const fakeoutProb = ms ? asNum(ms.fakeout_probability) : null;
  const trapRisk = ms ? asNum(ms.liquidity_trap_risk) : null;
  const manipRisk = ms ? asNum(ms.manipulation_risk) : null;
  const microDirNorm = normalizeTriggerSide(dMicro ? asStr(dMicro.micro_direction) : null);
  const microStateRaw = dMicro ? asStr(dMicro.micro_directional_state)?.toUpperCase() : null;
  const microState: 'CLEAR' | 'FORMING' | 'NEUTRAL' | null =
    microStateRaw === 'CLEAR' || microStateRaw === 'FORMING' || microStateRaw === 'NEUTRAL'
      ? microStateRaw
      : null;

  const canal = resolveChannel(lateralCtx, macroStruct, cfg, pip);

  const integrityOk =
    Boolean(snapshotId) &&
    candleClosed &&
    currentPrice !== null && currentPrice > 0 &&
    currentAtr !== null && currentAtr > 0 &&
    canal !== null &&
    m5Dir !== null &&
    m5Er !== null &&
    m15Dir !== null &&
    m5TrendDir !== null &&
    exhaustionDetected !== null &&
    isTriggerConfirmed !== null &&
    trigMicroDirNorm !== null &&
    timingScore !== null &&
    fakeoutProb !== null &&
    trapRisk !== null &&
    manipRisk !== null &&
    microDirNorm !== null &&
    microState !== null;

  checks.push({
    id: 'DATA_INTEGRITY',
    passed: integrityOk,
    value: {
      snapshotId,
      candleClosed,
      hasPrice: currentPrice !== null,
      hasAtr: currentAtr !== null,
      hasChannel: canal !== null,
      hasM5Dir: m5Dir !== null && m5Er !== null,
      hasM15Dir: m15Dir !== null,
      hasM5Trend: m5TrendDir !== null,
      hasTrigger: isTriggerConfirmed !== null && exhaustionDetected !== null && trigMicroDirNorm !== null,
      hasTiming: timingScore !== null,
      hasMicrostructure: fakeoutProb !== null && trapRisk !== null && manipRisk !== null,
      hasMicro: microDirNorm !== null && microState !== null,
    },
    threshold: 'ALL_REQUIRED_CLOSED_FIELDS_PRESENT',
    source: 'capa5 + lateral_context',
  });

  if (!integrityOk || !snapshotId || currentPrice === null || currentAtr === null || !canal) {
    return makeOutput({
      status: 'NOT_APPLICABLE',
      verdict: 'SIN_EVENTO_INTERIOR',
      reason: 'MISSING_CRITICAL_METADATA',
      checks,
      warnings,
    });
  }

  // Idempotencia global por snapshotId
  if (moduleState.lastGlobalSnapshotId === snapshotId && moduleState.lastGlobalOutput) {
    return moduleState.lastGlobalOutput;
  }

  const updateGlobal = (out: NeuronaL02RecorridoInteriorOutput): NeuronaL02RecorridoInteriorOutput => {
    moduleState.lastGlobalSnapshotId = snapshotId;
    moduleState.lastGlobalOutput = out;
    return out;
  };

  // Verificar si hubo reinicio de empuje o retroceso en contra tras ciclo cerrado
  if (moduleState.closed && moduleState.closed.awaitingRearm) {
    const driveResetNow = m5Dir === 'NEUTRAL' || m5Er! < cfg.minM5EfficiencyRatio;
    if (driveResetNow) {
      moduleState.closed.sawDriveResetAfterClose = true;
    }
    const retraceAgainstPips =
      moduleState.closed.direction === 'BUY'
        ? (moduleState.closed.lastClose - currentPrice) / pip
        : (currentPrice - moduleState.closed.lastClose) / pip;
    const rearmOk =
      moduleState.closed.episodioId !== canal.episodioId ||
      retraceAgainstPips >= cfg.rearmRetracePips ||
      (moduleState.closed.sawDriveResetAfterClose && !driveResetNow);
    if (rearmOk) {
      moduleState.closed = { ...moduleState.closed, awaitingRearm: false };
    }
  }

  // ── 2. LATERAL_REGIME_ACTIVE & CANAL COMPRIMIDO
  const compressed = canal.anchoPips < cfg.minChannelWidthPips || canal.pisoZona[1] >= canal.techoZona[0];
  if (compressed) {
    moduleState.watch = null;
    checks.push({
      id: 'LATERAL_REGIME_ACTIVE',
      passed: false,
      value: { anchoPips: canal.anchoPips, pisoHigh: canal.pisoZona[1], techoLow: canal.techoZona[0] },
      threshold: `ancho >= ${cfg.minChannelWidthPips}p & piso_zona[1] < techo_zona[0]`,
      source: 'lateral_context/macro_range_zones',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'CHANNEL_TOO_COMPRESSED',
        checks,
        warnings,
      }),
    );
  }

  const regimeActive =
    canal.estadoRegimen === 'LATERALIDAD_PROTEGIDA' ||
    canal.estadoRegimen === 'TRANSICION_EN_DISPUTA';
  if (!regimeActive) {
    moduleState.watch = null;
    checks.push({
      id: 'LATERAL_REGIME_ACTIVE',
      passed: false,
      value: canal.estadoRegimen,
      threshold: 'LATERALIDAD_PROTEGIDA | TRANSICION_EN_DISPUTA',
      source: 'lateral_context.estado_regimen',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'LATERAL_REGIME_NOT_ACTIVE',
        checks,
        warnings,
      }),
    );
  }

  checks.push({
    id: 'LATERAL_REGIME_ACTIVE',
    passed: true,
    value: { estadoRegimen: canal.estadoRegimen, anchoPips: canal.anchoPips },
    threshold: 'LATERALIDAD_PROTEGIDA | TRANSICION_EN_DISPUTA',
    source: 'lateral_context',
  });

  // ── 3. INTERIOR_CORRIDOR_LOCATION (partición disjunta con L01)
  const span = Math.max(pip, canal.techoPrecio - canal.pisoPrecio);
  const pctCanal = Number((((currentPrice - canal.pisoPrecio) / span) * 100).toFixed(2));
  const distPisoPips = currentPrice <= canal.pisoZona[1] ? 0 : (currentPrice - canal.pisoZona[1]) / pip;
  const distTechoPips = currentPrice >= canal.techoZona[0] ? 0 : (canal.techoZona[0] - currentPrice) / pip;
  const distMidpointPips = Math.abs(currentPrice - canal.midpoint) / pip;

  const brokenOutside = currentPrice < canal.pisoZona[0] || currentPrice > canal.techoZona[1];
  if (brokenOutside) {
    moduleState.watch = null;
    checks.push({
      id: 'INTERIOR_CORRIDOR_LOCATION',
      passed: false,
      value: { currentPrice, pisoLow: canal.pisoZona[0], techoHigh: canal.techoZona[1] },
      threshold: 'INSIDE_CHANNEL_LIMIT_ZONES',
      source: 'canal_h1',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'CHANNEL_BROKEN_OUTSIDE',
        checks,
        warnings,
      }),
    );
  }

  const inLimitZone =
    pctCanal <= cfg.interiorMinPct ||
    pctCanal >= cfg.interiorMaxPct ||
    currentPrice <= canal.pisoZona[1] ||
    currentPrice >= canal.techoZona[0];

  if (inLimitZone) {
    moduleState.watch = null;
    checks.push({
      id: 'INTERIOR_CORRIDOR_LOCATION',
      passed: false,
      value: { pctCanal, currentPrice, pisoHigh: canal.pisoZona[1], techoLow: canal.techoZona[0] },
      threshold: `${cfg.interiorMinPct}% < pct_canal < ${cfg.interiorMaxPct}% & strictly inside limit zones`,
      source: 'canal_h1',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'IN_LIMIT_ZONE_OWNED_BY_L01',
        checks,
        warnings,
      }),
    );
  }

  checks.push({
    id: 'INTERIOR_CORRIDOR_LOCATION',
    passed: true,
    value: {
      pctCanal,
      distPisoPips: roundPips(distPisoPips),
      distTechoPips: roundPips(distTechoPips),
    },
    threshold: `${cfg.interiorMinPct}% < pct_canal < ${cfg.interiorMaxPct}%`,
    source: 'canal_h1',
  });

  // ── 4. M5_DIRECTION_AND_ER
  if (m5Dir === 'NEUTRAL') {
    moduleState.watch = null;
    checks.push({
      id: 'M5_DIRECTION_AND_ER',
      passed: false,
      value: { m5Dir, m5Er },
      threshold: `direction in [BULL, BEAR] & ER >= ${cfg.minM5EfficiencyRatio}`,
      source: 'direction_state.operational',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'NO_DIRECTIONAL_DRIVE',
        checks,
        warnings,
      }),
    );
  }

  const direction: 'BUY' | 'SELL' = m5Dir === 'BULL' ? 'BUY' : 'SELL';
  const expectedM5Trend: 'ALCISTA' | 'BAJISTA' = direction === 'BUY' ? 'ALCISTA' : 'BAJISTA';
  const m5ErOk = m5Er! >= cfg.minM5EfficiencyRatio;

  checks.push({
    id: 'M5_DIRECTION_AND_ER',
    passed: m5ErOk,
    value: { m5Dir, m5Er, m5Adx },
    threshold: `ER >= ${cfg.minM5EfficiencyRatio}`,
    source: 'direction_state.operational',
  });

  // ── 5. M15_DIRECTION_ALIGNMENT
  let alignmentTier: 'M5_ER_PLUS_M15_DIR' | 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL' = 'M5_ER_PLUS_M15_DIR';
  if (m15Dir !== m5Dir && m15Dir !== 'NEUTRAL') {
    moduleState.watch = null;
    checks.push({
      id: 'M15_DIRECTION_ALIGNMENT',
      passed: false,
      value: { m5Dir, m15Dir },
      threshold: `m15_dir === ${m5Dir}`,
      source: 'direction_state.tactical',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'M15_DIRECTION_OPPOSED',
        checks,
        warnings,
      }),
    );
  }

  const m15ViaNeutralAllowed =
    m15Dir === 'NEUTRAL' &&
    cfg.allowM15NeutralWithM5Trend &&
    m5TrendDir === expectedM5Trend &&
    m5TrendExhausted !== true;
  if (m15ViaNeutralAllowed) {
    alignmentTier = 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL';
  }
  const m15AlignedOk = m15Dir === m5Dir || m15ViaNeutralAllowed;

  checks.push({
    id: 'M15_DIRECTION_ALIGNMENT',
    passed: m15AlignedOk,
    value: { m5Dir, m15Dir, m15Er, alignmentTier },
    threshold: cfg.allowM15NeutralWithM5Trend
      ? `m15_dir === ${m5Dir} || (NEUTRAL & M5_TREND=${expectedM5Trend})`
      : `m15_dir === ${m5Dir}`,
    source: 'direction_state.tactical',
  });

  // ── 6. M5_TREND_STRUCTURE_SUPPORT
  if (m5TrendDir !== expectedM5Trend && m5TrendDir !== 'LATERAL') {
    moduleState.watch = null;
    checks.push({
      id: 'M5_TREND_STRUCTURE_SUPPORT',
      passed: false,
      value: { m5TrendDir, m5TrendExhausted },
      threshold: `m5_trend === ${expectedM5Trend}`,
      source: 'trend_state.operational_m5',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'M5_TREND_OPPOSED',
        checks,
        warnings,
      }),
    );
  }

  const m5TrendOk =
    !cfg.requireM5TrendAligned ||
    (m5TrendDir === expectedM5Trend && m5TrendExhausted !== true);

  checks.push({
    id: 'M5_TREND_STRUCTURE_SUPPORT',
    passed: m5TrendOk,
    value: { m5TrendDir, m5TrendPhase, m5TrendExhausted },
    threshold: cfg.requireM5TrendAligned ? `m5_trend === ${expectedM5Trend} & !exhausted` : 'OPTIONAL',
    source: 'trend_state.operational_m5',
  });

  // ── 7. ANTI_BREAKOUT_CONFLICT_INTO_OPPOSITE_LIMIT
  const distOppLimit = direction === 'BUY' ? distTechoPips : distPisoPips;
  const opBp = opStruct ? asRec(opStruct.breakout_pressure) : null;
  const oppositeSpaceOk = distOppLimit >= cfg.minFreeSpacePips;
  checks.push({
    id: 'ANTI_BREAKOUT_CONFLICT_INTO_OPPOSITE_LIMIT',
    passed: oppositeSpaceOk,
    value: {
      distToOppositeLimitPips: roundPips(distOppLimit),
      opBreakoutPressure: opBp,
    },
    threshold: `dist_opposite_limit >= ${cfg.minFreeSpacePips}p`,
    source: 'canal_h1 + structure_state.operational',
  });
  if (!oppositeSpaceOk) {
    moduleState.watch = null;
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'NO_SPACE_FOR_SCALP',
        checks,
        warnings,
      }),
    );
  }

  // ── 8. FREE_SPACE_TO_NEXT_BARRIER & ANTI_CHASE
  const targetBarrier = collectForwardBarriers({
    direction,
    refPrice: currentPrice,
    canal,
    opStruct,
    tacStruct,
    macroStruct,
    cfg,
    pip,
  });
  const freeSpacePips = roundPips(targetBarrier.distPips);
  const targetBarrierKey =
    targetBarrier.levelRef ?? `${targetBarrier.role}_${targetBarrier.price.toFixed(5)}`;

  if (freeSpacePips < cfg.minFreeSpacePips) {
    moduleState.watch = null;
    checks.push({
      id: 'FREE_SPACE_TO_NEXT_BARRIER',
      passed: false,
      value: {
        freeSpacePips,
        role: targetBarrier.role,
        levelRef: targetBarrier.levelRef,
        edge: targetBarrier.edge,
      },
      threshold: `>= ${cfg.minFreeSpacePips}p`,
      source: 'structure_state + canal_h1',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'NO_SPACE_FOR_SCALP',
        checks,
        warnings,
      }),
    );
  }

  const invalidation = resolveInvalidation({
    direction,
    currentPrice,
    currentAtr,
    m5T: m5T!,
    opStruct,
    canal,
    cfg,
  });
  if (!invalidation) {
    moduleState.watch = null;
    checks.push({
      id: 'INVALIDATION_RESOLUTION',
      passed: false,
      value: null,
      threshold: 'VALID_STRUCTURAL_INVALIDATION_SIDE',
      source: 'geometry_history + operational_structure + canal_h1',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'MISSING_CRITICAL_METADATA',
        checks,
        warnings,
      }),
    );
  }

  const originBehind = resolveOriginBehindForAntiChase({
    direction,
    currentPrice,
    opStruct,
    canal,
    invalidationSource: invalidation.source,
    invalidationPrice: invalidation.price,
    targetRole: targetBarrier.role,
  });

  let legChaseFrac = 0;
  let chaseTooLate = false;
  if (originBehind !== null) {
    const traveled = direction === 'BUY'
      ? Math.max(0, currentPrice - originBehind)
      : Math.max(0, originBehind - currentPrice);
    const remaining = Math.max(0, targetBarrier.distPips * pip);
    legChaseFrac = traveled / Math.max(pip, traveled + remaining);
    chaseTooLate = legChaseFrac > cfg.maxLegChaseFraction;
  }

  checks.push({
    id: 'FREE_SPACE_TO_NEXT_BARRIER',
    passed: !chaseTooLate,
    value: {
      freeSpacePips,
      role: targetBarrier.role,
      levelRef: targetBarrier.levelRef,
      legChaseFrac: roundPips(legChaseFrac),
      invalidationPrice: invalidation.price,
      invalidationSource: invalidation.source,
    },
    threshold: `space >= ${cfg.minFreeSpacePips}p & legChaseFrac <= ${cfg.maxLegChaseFraction}`,
    source: 'structure_state + canal_h1',
  });

  if (chaseTooLate) {
    moduleState.watch = null;
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'CHASE_TOO_LATE',
        checks,
        warnings,
      }),
    );
  }

  // ── 9 & 10. TRIGGER_AND_MICRO_CONFIRMATION + MICROSTRUCTURE_CLEAN
  const expectedTrigDir = direction === 'BUY' ? 'BULL' : 'BEAR';
  const trigAligned =
    isTriggerConfirmed === true &&
    trigMicroDirNorm === expectedTrigDir &&
    exhaustionDetected === false &&
    timingScore! >= cfg.minTimingScore;

  const allowedMicro = cfg.allowedMicroStates.includes(
    microState as 'CLEAR' | 'FORMING',
  );
  const microAligned = microDirNorm === expectedTrigDir && allowedMicro;

  const microClean =
    fakeoutProb! <= cfg.maxFakeoutProbability &&
    trapRisk! < cfg.maxMicrostructureRisk &&
    manipRisk! < cfg.maxMicrostructureRisk;

  checks.push({
    id: 'TRIGGER_AND_MICRO_CONFIRMATION',
    passed: trigAligned && microAligned,
    value: {
      isTriggerConfirmed,
      trigMicroDirNorm,
      exhaustionDetected,
      timingScore,
      microDirNorm,
      microState,
    },
    threshold: `trig=${expectedTrigDir}&conf&!exh&timing>=${cfg.minTimingScore} | micro=${expectedTrigDir}&${cfg.allowedMicroStates.join('/')}`,
    source: 'trigger_state + direction_state.micro',
  });

  checks.push({
    id: 'MICROSTRUCTURE_CLEAN',
    passed: microClean,
    value: { fakeoutProb, trapRisk, manipRisk },
    threshold: `fakeout<=${cfg.maxFakeoutProbability} & trap/manip<${cfg.maxMicrostructureRisk}`,
    source: 'trigger_state.microstructure',
  });

  // ── 11. CORRIDOR_CYCLE_ANTI_DUPLICATION
  if (
    !moduleState.watch &&
    moduleState.closed &&
    moduleState.closed.awaitingRearm &&
    moduleState.closed.episodioId === canal.episodioId &&
    moduleState.closed.direction === direction &&
    moduleState.closed.targetBarrierKey === targetBarrierKey
  ) {
    checks.push({
      id: 'CORRIDOR_CYCLE_ANTI_DUPLICATION',
      passed: false,
      value: {
        closedCycleId: moduleState.closed.corridorCycleId,
        targetBarrierKey,
      },
      threshold: `rearmRetrace >= ${cfg.rearmRetracePips}p or new direction/barrier/episode`,
      source: 'L02_module_state',
    });
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_EVENTO_INTERIOR',
        reason: 'EVENT_ALREADY_HANDLED',
        checks,
        warnings,
      }),
    );
  }

  // Crear o avanzar vigilancia explícita del tramo interior
  let watch = moduleState.watch;
  if (
    !watch ||
    watch.episodioId !== canal.episodioId ||
    watch.direction !== direction ||
    watch.targetBarrierKey !== targetBarrierKey
  ) {
    watch = {
      corridorCycleId: `${canal.episodioId ?? 'NO_EP'}|${direction}|${targetBarrierKey}|${snapshotId}`,
      episodioId: canal.episodioId,
      direction,
      targetBarrierKey,
      firstSnapshotId: snapshotId,
      lastSnapshotId: snapshotId,
      candlesWatched: 1,
      originPrice: currentPrice,
      lastClose: currentPrice,
      sawDriveResetAfterClose: false,
      lastOutput: null,
    };
  } else {
    watch.candlesWatched += 1;
    watch.lastSnapshotId = snapshotId;
    watch.lastClose = currentPrice;
  }
  moduleState.watch = watch;

  // Expiración de ventana máxima de vigilancia (vela > maxInteriorWatchCandles)
  if (watch.candlesWatched > cfg.maxInteriorWatchCandles) {
    checks.push({
      id: 'WATCH_WINDOW',
      passed: false,
      value: watch.candlesWatched,
      threshold: `<= ${cfg.maxInteriorWatchCandles}`,
      source: 'L02_module_state',
    });
    moduleState.closed = {
      corridorCycleId: watch.corridorCycleId,
      episodioId: canal.episodioId,
      direction,
      targetBarrierKey,
      lastClose: currentPrice,
      sawDriveResetAfterClose: false,
      awaitingRearm: true,
    };
    moduleState.watch = null;
    return updateGlobal(
      makeOutput({
        status: 'NOT_APPLICABLE',
        verdict: 'SIN_RESOLUCION',
        reason: 'NO_RESOLUTION_IN_WINDOW',
        checks,
        warnings,
      }),
    );
  }

  // Si falta alguna confirmación técnica/de empuje -> SEEKING_ENTRY
  const waiting: L02WaitingFor[] = [];
  if (!m5ErOk) waiting.push('M5_DIR_EFFICIENCY');
  if (!m15AlignedOk) waiting.push('M15_DIRECTION_ALIGNED');
  if (!m5TrendOk) waiting.push('M5_TREND_ALIGNMENT');
  if (!trigAligned) waiting.push('TRIGGER_CONFIRMATION');
  if (!microAligned) waiting.push('MICRO_DIRECTION_ALIGNED');
  if (!microClean) waiting.push('MICROSTRUCTURE_CLEAN');

  if (waiting.length > 0) {
    const out = makeOutput({
      status: 'SEEKING_ENTRY',
      verdict: 'EN_VIGILANCIA_RECORRIDO_INTERIOR',
      waitingFor: waiting,
      seekingDirection: direction,
      checks,
      warnings,
    });
    watch.lastOutput = out;
    return updateGlobal(out);
  }

  checks.push({
    id: 'CORRIDOR_CYCLE_ANTI_DUPLICATION',
    passed: true,
    value: { corridorCycleId: watch.corridorCycleId, candlesWatched: watch.candlesWatched },
    threshold: 'NEW_OR_REARMED_CORRIDOR_CYCLE',
    source: 'L02_module_state',
  });

  // ── ENTRY_FOUND: cerrar ciclo y devolver contrato completo de Fase A
  const mitadCanal: 'MITAD_SUPERIOR' | 'MITAD_INFERIOR' | 'CENTRO' =
    pctCanal > 50 ? 'MITAD_SUPERIOR' : pctCanal < 50 ? 'MITAD_INFERIOR' : 'CENTRO';

  const h1Dir = normalizeSimpleDir(dMac?.direction);
  const h1TrendStr = asStr(h1T?.macro_trend_direction);
  const corridorCycleId = watch.corridorCycleId;
  const candlesWatched = watch.candlesWatched;

  moduleState.closed = {
    corridorCycleId,
    episodioId: canal.episodioId,
    direction,
    targetBarrierKey,
    lastClose: currentPrice,
    sawDriveResetAfterClose: false,
    awaitingRearm: true,
  };
  moduleState.watch = null;

  const verdict: L02Verdict =
    direction === 'BUY'
      ? 'RECORRIDO_INTERIOR_ALCISTA_CONFIRMADO'
      : 'RECORRIDO_INTERIOR_BAJISTA_CONFIRMADO';

  const atrPips = currentAtr / pip;
  const groupedWall = buildLateralGroupedWallGeometry({
    direction,
    refPrice: currentPrice,
    wallAhead: targetBarrier,
    excludedOriginZone: direction === 'BUY' ? canal.pisoZona : canal.techoZona,
    opStruct,
    tacStruct,
    macroStruct,
    breakBufferPips: (cfg.breakBufferAtr * currentAtr) / pip,
    insideWallTolerancePips: cfg.insideWallTolerancePips,
    wallMergeTolerancePips: cfg.wallMergeTolerancePips,
    pip,
  });

  const secondWallCandidate = resolveLateralSecondWallCandidate({
    direction,
    wallGeometry: groupedWall,
    excludedOriginZone: direction === 'BUY' ? canal.pisoZona : canal.techoZona,
    oppositeLimitZone: direction === 'BUY' ? canal.techoZona : canal.pisoZona,
    opStruct,
    tacStruct,
    macroStruct,
    pip,
  });

  const expansionBreakoutEval = evaluateLateralExpansionBreakout({
    cycleId: corridorCycleId,
    snapshotId,
    direction,
    impulseSideRaw: imp ? imp.impulse_side : null,
    remainingPotentialPipsRaw: imp ? asNum(imp.remaining_potential_pips) : null,
    wallGeometry: groupedWall,
    secondWallCandidate,
    executionCosts: input.execution_costs,
    minSpacePips: cfg.minFreeSpacePips,
    postWallMinExpansionPips: cfg.postWallMinExpansionPips,
    entryForceScore: imp ? asNum(imp.entry_force_score) : null,
    triggerEr: imp ? asNum(imp.efficiency_ratio) : null,
    continuationCapacity: imp ? asNum(imp.continuation_capacity) : null,
    impulseExhausted: exhaustionDetected!,
    m5DirRelation: 'FAVOR',
    m5DirEr: m5Er,
    fakeoutProb: fakeoutProb!,
    liquidityTrapRisk: trapRisk!,
  });

  const out = makeOutput({
    status: 'ENTRY_FOUND',
    verdict,
    entry: {
      direction,
      motivo: 'H1_CORRIDOR_INTERIOR_DRIVE',
      why: `Recorrido interior ${direction} en canal H1 (${pctCanal}%): M5_DIR=${m5Dir} (ER=${roundPips(m5Er!)}), M15_DIR=${m15Dir}, M5_TREND=${m5TrendDir}, espacio=${freeSpacePips}p hasta ${targetBarrier.role}.`,
      reference_price: currentPrice,
      corridor_cycle_id: corridorCycleId,
      channel_context: {
        episodio_id: canal.episodioId,
        estado_regimen: canal.estadoRegimen as 'LATERALIDAD_PROTEGIDA' | 'TRANSICION_EN_DISPUTA',
        pct_canal: pctCanal,
        mitad_canal: mitadCanal,
        piso_zona: canal.pisoZona,
        techo_zona: canal.techoZona,
        midpoint: canal.midpoint,
        ancho_pips: canal.anchoPips,
        dist_piso_zona_pips: roundPips(distPisoPips),
        dist_techo_zona_pips: roundPips(distTechoPips),
        dist_midpoint_pips: roundPips(distMidpointPips),
      },
      drive_evidence: {
        alignment_tier: alignmentTier,
        m5_dir: m5Dir,
        m5_dir_er: m5Er!,
        m5_dir_adx: m5Adx,
        m15_dir: m15Dir,
        m15_dir_er: m15Er,
        m5_trend: m5TrendDir!,
        m5_trend_phase: m5TrendPhase,
        h1_dir: h1Dir,
        h1_trend: h1TrendStr,
        micro_state: microState as 'CLEAR' | 'FORMING',
        pullback_context_present: hasPullbackContext(input.pullback_state),
        candles_watched: candlesWatched,
      },
      target_barrier: {
        role: targetBarrier.role,
        timeframe: targetBarrier.timeframe,
        wall_type: targetBarrier.wallType,
        level_ref: targetBarrier.levelRef,
        price: targetBarrier.price,
        zone_low: targetBarrier.zoneLow,
        zone_high: targetBarrier.zoneHigh,
        distance_pips: freeSpacePips,
        distance_atr: roundPips(freeSpacePips / Math.max(0.1, atrPips)),
      },
      k2_references: {
        invalidation_price: invalidation.price,
        invalidation_source: invalidation.source,
        target_reference_price: targetBarrier.edge,
        free_space_pips: freeSpacePips,
        limiting_wall_context: targetBarrier.timeframe,
        limiting_wall_role: targetBarrier.role,
      },
      expansion_breakout_evaluation: expansionBreakoutEval,
    },
    checks,
    warnings,
  });

  return updateGlobal(out);
}

export function evaluateL02RecorridoInterior(
  input: L02RecorridoInteriorInput,
  configOverrides: Partial<L02RecorridoInteriorConfig> = {},
): NeuronaL02RecorridoInteriorOutput {
  return evaluateL02Uncached(input, configOverrides);
}

export function evaluateL02PostEntryPhaseB(
  input: L02PostEntryPhaseBInput,
): L02PostEntryPhaseBReport {
  return evaluateLateralPostEntryPhaseB(input);
}
