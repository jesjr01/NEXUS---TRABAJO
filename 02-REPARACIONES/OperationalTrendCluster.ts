import { ModelPrediction } from '../../../../core/interfaces';
import type { DirectionalClusterOutput } from './DirectionalCluster';
import type { ImpulseForceClusterOutput } from './ImpulseForceCluster';

// ============================================================================
// ENTRADA: CONTRATO DEL MOTOR DE GEOMETRÍA PURA (NO SE MODIFICA)
// Motor: math_basic_geometry_v1 — TrendGeometryEngineV1.ts
// Ventana M5: 48 velas (4 horas) — WINDOW_CONFIG L133
// Fractales simétricos 5-velas, confirmación a i+2 (10 min), sin repintado.
// Complementos opcionales M5 (Capa 2/4):
//   - math_basic_market_structure_v2 (150 velas = 12.5h: BOS / CHOCH / trend)
//   - DirectionalCluster + ImpulseForceCluster (flujo y empuje M5)
//   - Memoria entre velas cerradas para evitar latigazos y niveles rotos
// ============================================================================

export interface CandleGeometry {
  index: number;
  type: 'BULLISH' | 'BEARISH' | 'DOJI';
  body_size: number;
  upper_wick: number;
  lower_wick: number;
  total_range: number;
}

export interface PivotPoint {
  type: 'FLOOR' | 'CEILING';
  price: number;
  candle_index: number;
  confirmed_at_index: number;
  time: number;
}

export interface GeometryOutput {
  candles: CandleGeometry[];
  pivots: PivotPoint[];
  current_atr: number;
}

// ============================================================================
// SALIDA: CONTRATO OPERACIONAL M5
// Idéntico al táctico M15, solo cambia cluster_id y timeframe.
// ============================================================================

export interface LabeledPivot {
  price: number;
  candle_index: number;
  label: 'HH' | 'HL' | 'LH' | 'LL' | 'INITIAL';
}

export interface OperationalTrendClusterOutput {
  cluster_id: 'trend_cluster_m5';
  timeframe: 'M5';
  snapshot_id: string;
  current_price: number;
  current_atr: number;
  candles_analyzed: number;

  trend_direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  trend_phase: 'INICIO' | 'CONTINUACION' | 'AGOTAMIENTO';
  trend_age_candles: number;

  force_score: number;
  force_classification: 'FUERTE' | 'MODERADA' | 'DEBIL';

  exhaustion_detected: boolean;
  exhaustion_score: number;

  geometry_history: {
    floors: LabeledPivot[];
    ceilings: LabeledPivot[];
    last_protected_floor: number | null;
    last_protected_ceiling: number | null;
  };

  data_quality: {
    providers: { pure_geometry: true };
    warnings: string[];
  };
}

// ============================================================================
// TIPOS INTERNOS DEL CLUSTER
// ============================================================================

type PivotLabel = LabeledPivot['label'];
type TrendDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';

interface LabeledPivotState {
  pivot: PivotPoint;
  label: PivotLabel;
}

interface PriceLeg {
  from_index: number;
  to_index: number;
  size: number;
}

interface DirectionalLegs {
  impulses: PriceLeg[];
  pullbacks: PriceLeg[];
}

interface TrendCandidate {
  direction: 'ALCISTA' | 'BAJISTA';
  protected_level: LabeledPivotState;
  origin_index: number;
  latest_extreme_index: number;
  mode: 'STRUCTURAL' | 'EARLY_TRANSITION';
}

export interface OperationalTrendExternalSignals {
  directional?: DirectionalClusterOutput | null;
  impulseForce?: ImpulseForceClusterOutput | null;
}

export interface OperationalTrendContext {
  snapshotId: string;
  timeframe: 'M5';
  symbol: string;
  barTimestamp: number | string;
  candleClosed: boolean;
  currentPrice: number;
  externalSignals?: OperationalTrendExternalSignals | null;
}

export interface OperationalTrendMemory {
  lastBarTimestamp: number | string | null;
  lastDirection: TrendDirection;
  lastEntryMode: 'STRUCTURAL' | 'EARLY_TRANSITION' | 'NONE';
  protectedLevelKey: string | null;
  brokenLevelKeys: string[];
}

export function createOperationalTrendMemory(): OperationalTrendMemory {
  return {
    lastBarTimestamp: null,
    lastDirection: 'LATERAL',
    lastEntryMode: 'NONE',
    protectedLevelKey: null,
    brokenLevelKeys: [],
  };
}

interface MarketStructureSnapshot {
  trend: 'UPTREND' | 'DOWNTREND' | 'RANGE';
  bosEvents: string[];
  chochEvents: string[];
}

// ============================================================================
// GUARDS Y UTILIDADES
// ============================================================================

function isDict(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function nearlyEqual(a: number, b: number, atr: number): boolean {
  // [REPARACIÓN 2026-11-27] Tolerancia alineada con estándar EQH/EQL y SupportResistanceEngineV2 (0.1 * ATR).
  //   ANTES: atr * 1e-8 → funcionalmente cero; micro-ruido de spread (0.1-0.2 pips) creaba HH/LL falsos.
  //   AHORA: atr * 0.1 → en EURUSD M5 da ≈ 0.2-0.3 pips (banda de igualdad coherente con S/R).
  const tolerance = Math.max(1e-10, atr * 0.1);
  return Math.abs(a - b) <= tolerance;
}

// ============================================================================
// VALIDACIÓN DE VELAS
// ============================================================================

function validateCandles(value: unknown): value is CandleGeometry[] {
  if (!Array.isArray(value) || value.length < 5) return false;

  let previousIndex: number | null = null;
  const seenIndexes = new Set<number>();

  for (const raw of value) {
    if (!isDict(raw)) return false;

    const candle = raw as CandleGeometry;

    if (
      !Number.isInteger(candle.index) ||
      !['BULLISH', 'BEARISH', 'DOJI'].includes(candle.type) ||
      !finite(candle.body_size) ||
      !finite(candle.upper_wick) ||
      !finite(candle.lower_wick) ||
      !finite(candle.total_range) ||
      candle.body_size < 0 ||
      candle.upper_wick < 0 ||
      candle.lower_wick < 0 ||
      candle.total_range <= 0 ||
      candle.body_size > candle.total_range + 1e-10
    ) {
      return false;
    }

    if (seenIndexes.has(candle.index)) return false;
    if (previousIndex !== null && candle.index <= previousIndex) return false;

    seenIndexes.add(candle.index);
    previousIndex = candle.index;
  }

  return true;
}

// ============================================================================
// VALIDACIÓN CAUSAL DE PIVOTES
// ============================================================================

function validatePivots(
  rawPivots: unknown,
  candles: CandleGeometry[],
  warnings: Set<string>
): PivotPoint[] {
  if (!Array.isArray(rawPivots)) return [];

  const candleIndexes = new Set(candles.map(candle => candle.index));
  const lastCandleIndex = candles[candles.length - 1].index;
  const seen = new Set<string>();
  const valid: PivotPoint[] = [];

  for (const raw of rawPivots) {
    if (!isDict(raw)) {
      warnings.add('INVALID_PIVOT_IGNORED');
      continue;
    }

    const pivot = raw as PivotPoint;

    if (
      !['FLOOR', 'CEILING'].includes(pivot.type) ||
      !finite(pivot.price) ||
      pivot.price <= 0 ||
      !Number.isInteger(pivot.candle_index) ||
      !Number.isInteger(pivot.confirmed_at_index) ||
      !finite(pivot.time)
    ) {
      warnings.add('INVALID_PIVOT_IGNORED');
      continue;
    }

    if (
      !candleIndexes.has(pivot.candle_index) ||
      !candleIndexes.has(pivot.confirmed_at_index)
    ) {
      warnings.add('PIVOT_OUTSIDE_CANDLE_WINDOW_IGNORED');
      continue;
    }

    if (
      pivot.confirmed_at_index < pivot.candle_index ||
      pivot.confirmed_at_index > lastCandleIndex
    ) {
      warnings.add('UNCONFIRMED_OR_FUTURE_PIVOT_IGNORED');
      continue;
    }

    const key = `${pivot.type}:${pivot.candle_index}`;
    if (seen.has(key)) {
      warnings.add('DUPLICATE_PIVOT_IGNORED');
      continue;
    }

    seen.add(key);
    valid.push(pivot);
  }

  valid.sort((a, b) =>
    a.candle_index - b.candle_index ||
    a.time - b.time ||
    (a.type === 'FLOOR' ? -1 : 1)
  );

  return valid;
}

// ============================================================================
// ETIQUETADO DE PIVOTES: HH / HL / LH / LL
// ============================================================================

function labelPivotSeries(
  pivots: PivotPoint[],
  type: 'FLOOR' | 'CEILING',
  atr: number,
  warnings: Set<string>
): LabeledPivotState[] {
  const states: LabeledPivotState[] = [];
  let previousPivot: PivotPoint | null = null;

  for (const pivot of pivots) {
    if (pivot.type !== type) continue;

    if (previousPivot === null) {
      states.push({ pivot, label: 'INITIAL' });
      previousPivot = pivot;
      continue;
    }

    if (nearlyEqual(pivot.price, previousPivot.price, atr)) {
      warnings.add(type === 'FLOOR' ? 'EQUAL_FLOOR_OMITTED' : 'EQUAL_CEILING_OMITTED');
      continue;
    }

    const label: PivotLabel = type === 'FLOOR'
      ? (pivot.price > previousPivot.price ? 'HL' : 'LL')
      : (pivot.price > previousPivot.price ? 'HH' : 'LH');

    states.push({ pivot, label });
    previousPivot = pivot;
  }

  return states;
}

function toOutputPivots(states: LabeledPivotState[]): LabeledPivot[] {
  return states.map(state => ({
    price: state.pivot.price,
    candle_index: state.pivot.candle_index,
    label: state.label
  }));
}

function statesWithLabel(
  states: LabeledPivotState[],
  label: PivotLabel
): LabeledPivotState[] {
  return states.filter(state => state.label === label);
}

function pivotKey(pivot: PivotPoint): string {
  return `${pivot.type}:${pivot.time}:${pivot.price.toFixed(5)}`;
}

function readMarketStructure(predictions: Record<string, any>): MarketStructureSnapshot | null {
  const pred = predictions['math_basic_market_structure_v2'] as (ModelPrediction & { trend?: unknown }) | undefined;
  if (!pred || !isDict(pred.metadata)) return null;
  const meta = pred.metadata;
  const rawTrend = pred.trend ?? meta.trend;
  const trend: MarketStructureSnapshot['trend'] =
    rawTrend === 'UPTREND' || rawTrend === 'DOWNTREND' ? rawTrend : 'RANGE';
  const bosEvents = Array.isArray(meta.BOS_events)
    ? meta.BOS_events.filter((e: unknown): e is string => typeof e === 'string')
    : [];
  const chochEvents = Array.isArray(meta.CHOCH_events)
    ? meta.CHOCH_events.filter((e: unknown): e is string => typeof e === 'string')
    : [];
  return { trend, bosEvents, chochEvents };
}

function hasDirectionalBreakEvent(
  ms: MarketStructureSnapshot | null,
  direction: 'ALCISTA' | 'BAJISTA'
): boolean {
  if (!ms) return false;
  return direction === 'ALCISTA'
    ? ms.chochEvents.includes('CHOCH_BULLISH') || ms.bosEvents.includes('BOS_BULLISH')
    : ms.chochEvents.includes('CHOCH_BEARISH') || ms.bosEvents.includes('BOS_BEARISH');
}

function hasOppositeChoch(ms: MarketStructureSnapshot | null, direction: 'ALCISTA' | 'BAJISTA'): boolean {
  if (!ms) return false;
  return direction === 'ALCISTA'
    ? ms.chochEvents.includes('CHOCH_BEARISH') || ms.bosEvents.includes('BOS_BEARISH')
    : ms.chochEvents.includes('CHOCH_BULLISH') || ms.bosEvents.includes('BOS_BULLISH');
}

function hasDirectionalFlowConfirmation(
  external: OperationalTrendExternalSignals | null | undefined,
  direction: 'ALCISTA' | 'BAJISTA'
): boolean {
  const dir = external?.directional;
  if (!dir) return false;

  const expectedSide = direction === 'ALCISTA' ? 'BULL' : 'BEAR';
  const signedScore = dir.directional_score;
  const scoreAligned = finite(signedScore) &&
    (direction === 'ALCISTA' ? signedScore > 0 : signedScore < 0);
  const persistence = dir.directional_persistence?.classification;
  const exhaustion = dir.directional_exhaustion?.state;

  return (
    dir.direction === expectedSide &&
    scoreAligned &&
    dir.is_direction_clear === true &&
    (persistence === 'NORMAL' || persistence === 'HIGH') &&
    (exhaustion === 'NORMAL' || exhaustion === 'INICIO_AGOTAMIENTO')
  );
}

function hasImpulseFlowConfirmation(
  external: OperationalTrendExternalSignals | null | undefined,
  direction: 'ALCISTA' | 'BAJISTA'
): boolean {
  const imp = external?.impulseForce;
  if (!imp) return false;

  const expectedSide = direction === 'ALCISTA' ? 'BULL' : 'BEAR';
  const expectedMicro = direction === 'ALCISTA' ? 'ALCISTA' : 'BAJISTA';
  const usableForceState =
    imp.force_state === 'FRESH_EXPANSION' ||
    imp.force_state === 'SUSTAINED_IMPULSE';

  return (
    imp.impulse_side === expectedSide &&
    usableForceState &&
    imp.exhaustion_detected !== true &&
    finite(imp.entry_force_score) &&
    imp.entry_force_score >= 0.30 &&
    finite(imp.efficiency_ratio) &&
    imp.efficiency_ratio >= 0.30 &&
    imp.impulse_data?.is_degraded === false &&
    imp.trigger_data?.micro_direction === expectedMicro
  );
}

function hasFlowConfirmation(
  external: OperationalTrendExternalSignals | null | undefined,
  direction: 'ALCISTA' | 'BAJISTA'
): boolean {
  const oppositeDirection = direction === 'ALCISTA' ? 'BAJISTA' : 'ALCISTA';
  const directionalSupport = hasDirectionalFlowConfirmation(external, direction);
  const impulseSupport = hasImpulseFlowConfirmation(external, direction);
  const directionalConflict = hasDirectionalFlowConfirmation(external, oppositeDirection);
  const impulseConflict = hasImpulseFlowConfirmation(external, oppositeDirection);

  if (
    (directionalSupport && impulseConflict) ||
    (impulseSupport && directionalConflict)
  ) {
    return false;
  }

  return directionalSupport || impulseSupport;
}

function hasStrongOpposingFlow(
  external: OperationalTrendExternalSignals | null | undefined,
  direction: 'ALCISTA' | 'BAJISTA'
): boolean {
  const oppositeDirection = direction === 'ALCISTA' ? 'BAJISTA' : 'ALCISTA';
  return (
    hasDirectionalFlowConfirmation(external, oppositeDirection) &&
    hasImpulseFlowConfirmation(external, oppositeDirection)
  );
}

function hasPriorOppositeBreakEvidence(
  isBull: boolean,
  allFloors: LabeledPivotState[],
  allCeilings: LabeledPivotState[],
  anchor: LabeledPivotState,
  currentPrice: number,
  ms: MarketStructureSnapshot | null
): boolean {
  const brokenWarningEvent = ms
    ? (isBull ? ms.chochEvents.includes('CHOCH_BULLISH') : ms.chochEvents.includes('CHOCH_BEARISH'))
    : false;
  if (brokenWarningEvent) return true;

  if (isBull) {
    const ceilingsBeforeAnchor = allCeilings.filter(c => c.pivot.candle_index < anchor.pivot.candle_index);
    const prevCeiling = ceilingsBeforeAnchor.length > 0 ? ceilingsBeforeAnchor[ceilingsBeforeAnchor.length - 1] : null;
    if (!prevCeiling) return false;
    const brokeByPivot = allCeilings.some(
      c => c.pivot.candle_index > anchor.pivot.candle_index && c.pivot.price > prevCeiling.pivot.price
    );
    return brokeByPivot || currentPrice > prevCeiling.pivot.price;
  }

  const floorsBeforeAnchor = allFloors.filter(f => f.pivot.candle_index < anchor.pivot.candle_index);
  const prevFloor = floorsBeforeAnchor.length > 0 ? floorsBeforeAnchor[floorsBeforeAnchor.length - 1] : null;
  if (!prevFloor) return false;
  const brokeByPivot = allFloors.some(
    f => f.pivot.candle_index > anchor.pivot.candle_index && f.pivot.price < prevFloor.pivot.price
  );
  return brokeByPivot || currentPrice < prevFloor.pivot.price;
}

// ============================================================================
// IDENTIFICACIÓN DE TENDENCIA ESTRUCTURAL ACTUAL (VÍA A + VÍA B + HISTÉRESIS)
// ============================================================================

function findDirectionalCandidate(
  direction: 'ALCISTA' | 'BAJISTA',
  floors: LabeledPivotState[],
  ceilings: LabeledPivotState[],
  currentPrice: number,
  warnings: Set<string>,
  brokenSet: ReadonlySet<string>,
  newlyBroken: string[]
): TrendCandidate | null {
  const isBull = direction === 'ALCISTA';
  const extremes = statesWithLabel(isBull ? ceilings : floors, isBull ? 'HH' : 'LL');
  const protecteds = statesWithLabel(isBull ? floors : ceilings, isBull ? 'HL' : 'LH');
  const allExtremes = isBull ? ceilings : floors;
  const allProtecteds = isBull ? floors : ceilings;

  if (extremes.length < 1 || protecteds.length < 1) return null;

  const latestExtreme = extremes[extremes.length - 1];
  const protectedLevel = [...protecteds]
    .reverse()
    .find(state =>
      state.pivot.candle_index < latestExtreme.pivot.candle_index &&
      (isBull
        ? state.pivot.price < latestExtreme.pivot.price
        : state.pivot.price > latestExtreme.pivot.price)
    );

  if (!protectedLevel) return null;

  const latestProtected = protecteds[protecteds.length - 1];
  const effectiveProtected =
    latestProtected.pivot.candle_index > protectedLevel.pivot.candle_index
      ? latestProtected
      : protectedLevel;

  const levelBrokenByPivot = allProtecteds.some(state =>
    (state.pivot.candle_index > protectedLevel.pivot.candle_index &&
      (isBull
        ? state.pivot.price < protectedLevel.pivot.price
        : state.pivot.price > protectedLevel.pivot.price)) ||
    (state.pivot.candle_index > effectiveProtected.pivot.candle_index &&
      (isBull
        ? state.pivot.price < effectiveProtected.pivot.price
        : state.pivot.price > effectiveProtected.pivot.price))
  );

  // [ADAPTACIÓN M5-1/M5-2] <= / >= para compatibilidad con ReversalCluster (strict < / >)
  const levelBrokenByPrice = isBull
    ? currentPrice <= protectedLevel.pivot.price || currentPrice <= effectiveProtected.pivot.price
    : currentPrice >= protectedLevel.pivot.price || currentPrice >= effectiveProtected.pivot.price;

  const keyProtected = pivotKey(protectedLevel.pivot);
  const keyEffective = pivotKey(effectiveProtected.pivot);
  const levelAlreadyBrokenInMemory = brokenSet.has(keyProtected) || brokenSet.has(keyEffective);

  if (levelBrokenByPivot || levelBrokenByPrice || levelAlreadyBrokenInMemory) {
    if (levelBrokenByPivot || levelBrokenByPrice) {
      if (isBull
        ? (currentPrice <= protectedLevel.pivot.price || allProtecteds.some(s => s.pivot.candle_index > protectedLevel.pivot.candle_index && s.pivot.price < protectedLevel.pivot.price))
        : (currentPrice >= protectedLevel.pivot.price || allProtecteds.some(s => s.pivot.candle_index > protectedLevel.pivot.candle_index && s.pivot.price > protectedLevel.pivot.price))) {
        newlyBroken.push(keyProtected);
      }
      newlyBroken.push(keyEffective);
    }
    warnings.add(isBull ? 'BULLISH_PROTECTED_FLOOR_BROKEN' : 'BEARISH_PROTECTED_CEILING_BROKEN');
    return null;
  }

  const extremePos = allExtremes.indexOf(latestExtreme);
  const latestOppositeInSeries = allExtremes[allExtremes.length - 1];
  const canReportEffective =
    latestOppositeInSeries &&
    latestOppositeInSeries.pivot.candle_index > effectiveProtected.pivot.candle_index &&
    (isBull
      ? latestOppositeInSeries.pivot.price > effectiveProtected.pivot.price
      : latestOppositeInSeries.pivot.price < effectiveProtected.pivot.price);
  const reportedProtected = canReportEffective ? effectiveProtected : protectedLevel;

  const protectedPos = allProtecteds.indexOf(reportedProtected);
  const previousExtreme = extremePos > 0 ? allExtremes[extremePos - 1] : latestExtreme;
  const previousProtected = protectedPos > 0 ? allProtecteds[protectedPos - 1] : reportedProtected;

  const originIndex = Math.min(
    previousExtreme.pivot.candle_index,
    previousProtected.pivot.candle_index
  );

  return {
    direction,
    protected_level: reportedProtected,
    origin_index: originIndex,
    latest_extreme_index: latestExtreme.pivot.candle_index,
    mode: 'STRUCTURAL',
  };
}

function findEarlyTransitionCandidate(
  direction: 'ALCISTA' | 'BAJISTA',
  floors: LabeledPivotState[],
  ceilings: LabeledPivotState[],
  currentPrice: number,
  ms: MarketStructureSnapshot | null,
  external: OperationalTrendExternalSignals | null | undefined,
  brokenSet: ReadonlySet<string>,
  newlyBroken: string[],
  currentCandleIndex: number,
  warnings: Set<string>,
  retainedMode: boolean
): TrendCandidate | null {
  const isBull = direction === 'ALCISTA';
  const allProtecteds = isBull ? floors : ceilings;
  const allExtremes = isBull ? ceilings : floors;

  if (allProtecteds.length < 1 || allExtremes.length < 1) return null;

  // La transición temprana se apoya en el último nivel protegido confirmado.
  // No exige esperar a confirmar un nuevo fractal opuesto después de ese nivel.
  let anchor: LabeledPivotState | null = null;
  for (let i = allProtecteds.length - 1; i >= 0; i--) {
    const candidate = allProtecteds[i];
    const key = pivotKey(candidate.pivot);

    const brokenByLaterPivot = allProtecteds.some(
      later =>
        later.pivot.candle_index > candidate.pivot.candle_index &&
        (isBull ? later.pivot.price < candidate.pivot.price : later.pivot.price > candidate.pivot.price)
    );
    const brokenByPrice = isBull
      ? currentPrice <= candidate.pivot.price
      : currentPrice >= candidate.pivot.price;

    if (brokenByLaterPivot || brokenByPrice) {
      newlyBroken.push(key);
      if (i === allProtecteds.length - 1) return null;
      continue;
    }
    if (brokenSet.has(key)) {
      if (i === allProtecteds.length - 1) return null;
      continue;
    }

    anchor = candidate;
    break;
  }

  if (!anchor) return null;

  if (!retainedMode) {
    const localBreak = hasPriorOppositeBreakEvidence(
      isBull, floors, ceilings, anchor, currentPrice, ms
    );
    const marketStructureBreak =
      hasDirectionalBreakEvent(ms, direction) ||
      (direction === 'ALCISTA' ? ms?.trend === 'UPTREND' : ms?.trend === 'DOWNTREND');
    const flowOk = hasFlowConfirmation(external, direction);

    // Ruptura local real o evidencia direccional de MarketStructure + flujo fiable.
    if ((!localBreak && !marketStructureBreak) || !flowOk) {
      return null;
    }

    if (localBreak && !marketStructureBreak) {
      warnings.add('EARLY_TRANSITION_LOCAL_BREAK');
    }
  } else {
    // Un neutral o un giro débil no apaga el candidato mientras el nivel siga intacto.
    if (hasOppositeChoch(ms, direction) || hasStrongOpposingFlow(external, direction)) {
      return null;
    }
  }

  return {
    direction,
    protected_level: anchor,
    // Se conserva el origen estructural protegido para mantener la semántica histórica de edad.
    origin_index: anchor.pivot.candle_index,
    latest_extreme_index: currentCandleIndex,
    mode: 'EARLY_TRANSITION',
  };
}

// ============================================================================
// IMPULSOS Y RETROCESOS
// ============================================================================

function getDirectionalLegs(
  pivots: PivotPoint[],
  direction: 'ALCISTA' | 'BAJISTA'
): DirectionalLegs {
  const impulses: PriceLeg[] = [];
  const pullbacks: PriceLeg[] = [];

  for (let i = 0; i < pivots.length - 1; i++) {
    const a = pivots[i];
    const b = pivots[i + 1];

    if (direction === 'ALCISTA') {
      if (a.type === 'FLOOR' && b.type === 'CEILING' && b.price > a.price) {
        impulses.push({
          from_index: a.candle_index,
          to_index: b.candle_index,
          size: b.price - a.price
        });
      } else if (a.type === 'CEILING' && b.type === 'FLOOR' && a.price > b.price) {
        pullbacks.push({
          from_index: a.candle_index,
          to_index: b.candle_index,
          size: a.price - b.price
        });
      }
    } else {
      if (a.type === 'CEILING' && b.type === 'FLOOR' && a.price > b.price) {
        impulses.push({
          from_index: a.candle_index,
          to_index: b.candle_index,
          size: a.price - b.price
        });
      } else if (a.type === 'FLOOR' && b.type === 'CEILING' && b.price > a.price) {
        pullbacks.push({
          from_index: a.candle_index,
          to_index: b.candle_index,
          size: b.price - a.price
        });
      }
    }
  }

  return { impulses, pullbacks };
}

// ============================================================================
// EFICIENCIA DIRECCIONAL DE LOS CUERPOS
// ============================================================================

function calculateBodyDirectionalRatio(
  candles: CandleGeometry[],
  fromIndex: number,
  toIndex: number,
  direction: 'ALCISTA' | 'BAJISTA'
): number {
  let favorableBody = 0;
  let adverseBody = 0;

  for (const candle of candles) {
    if (candle.index < fromIndex || candle.index > toIndex) continue;
    if (candle.type === 'DOJI') continue;

    const favorable = direction === 'ALCISTA'
      ? candle.type === 'BULLISH'
      : candle.type === 'BEARISH';

    if (favorable) favorableBody += candle.body_size;
    else adverseBody += candle.body_size;
  }

  const total = favorableBody + adverseBody;
  if (total <= 0) return 0.5;

  return clamp01(favorableBody / total);
}

// ============================================================================
// FUERZA DE LA TENDENCIA ACTUAL
// ============================================================================

function calculateForce(
  candles: CandleGeometry[],
  pivots: PivotPoint[],
  atr: number,
  direction: 'ALCISTA' | 'BAJISTA'
): number {
  const { impulses, pullbacks } = getDirectionalLegs(pivots, direction);
  if (impulses.length === 0) return 0;

  const latestImpulse = impulses[impulses.length - 1];
  if (latestImpulse.size <= 0) return 0;

  const displacementScore = clamp01(
    latestImpulse.size / (latestImpulse.size + atr)
  );

  const bodyRatio = calculateBodyDirectionalRatio(
    candles,
    latestImpulse.from_index,
    latestImpulse.to_index,
    direction
  );

  const latestPullback = [...pullbacks]
    .reverse()
    .find(leg => leg.from_index >= latestImpulse.to_index);

  const pullbackRatio = latestPullback
    ? latestPullback.size / latestImpulse.size
    : 0;

  const retainedMove = 1 - clamp01(pullbackRatio);

  return clamp01(
    displacementScore * 0.45 +
    bodyRatio * 0.35 +
    retainedMove * 0.20
  );
}

function calculateEarlyTransitionForce(
  external: OperationalTrendExternalSignals | null | undefined,
  direction: 'ALCISTA' | 'BAJISTA'
): number {
  const dir = external?.directional;
  const imp = external?.impulseForce;

  const directionalAvailable = hasDirectionalFlowConfirmation(external, direction);
  const impulseAvailable = hasImpulseFlowConfirmation(external, direction);

  let directionalForce: number | null = null;
  if (directionalAvailable && dir) {
    const directionalScore = Math.abs(dir.directional_score);
    const adxScore = clamp01(dir.directional_strength.adx / 40);
    const persistenceScore = dir.directional_persistence.efficiency_ratio;
    directionalForce = clamp01(
      directionalScore * 0.35 +
      adxScore * 0.25 +
      persistenceScore * 0.40
    );
  }

  let impulseForce: number | null = null;
  if (impulseAvailable && imp) {
    impulseForce = clamp01(
      imp.entry_force_score * 0.45 +
      imp.continuation_capacity * 0.35 +
      (1 - clamp01(imp.exhaustion_risk)) * 0.20
    );
  }

  if (directionalForce !== null && impulseForce !== null) {
    return clamp01(directionalForce * 0.55 + impulseForce * 0.45);
  }
  return directionalForce ?? impulseForce ?? 0;
}

// ============================================================================
// AGOTAMIENTO DE LA TENDENCIA
// ============================================================================

function calculateExhaustion(
  pivots: PivotPoint[],
  direction: 'ALCISTA' | 'BAJISTA'
): { score: number; detected: boolean } {
  const { impulses, pullbacks } = getDirectionalLegs(pivots, direction);

  if (impulses.length < 2) return { score: 0, detected: false };

  const previousImpulse = impulses[impulses.length - 2];
  const latestImpulse = impulses[impulses.length - 1];

  if (previousImpulse.size <= 0 || latestImpulse.size <= 0) {
    return { score: 0, detected: false };
  }

  const previousPullback = [...pullbacks]
    .reverse()
    .find(leg =>
      leg.from_index >= previousImpulse.to_index &&
      leg.to_index <= latestImpulse.from_index
    );

  const latestPullback = [...pullbacks]
    .reverse()
    .find(leg => leg.from_index >= latestImpulse.to_index);

  if (!previousPullback || !latestPullback) {
    return { score: 0, detected: false };
  }

  const impulseCompression = clamp01(
    1 - latestImpulse.size / previousImpulse.size
  );

  const previousRetracementRatio =
    previousPullback.size / previousImpulse.size;

  const latestRetracementRatio =
    latestPullback.size / latestImpulse.size;

  const pullbackExpansion = clamp01(
    latestRetracementRatio - previousRetracementRatio
  );

  const score = clamp01(
    impulseCompression * 0.6 +
    pullbackExpansion * 0.4
  );

  const detected =
    score >= 0.5 &&
    impulseCompression >= 0.3 &&
    pullbackExpansion >= 0.2;

  return { score, detected };
}

// ============================================================================
// CLUSTER DE TENDENCIA OPERACIONAL M5
// ÚNICA RESPONSABILIDAD: describir la tendencia M5 actualmente establecida.
//
// Adaptaciones vs TacticalTrendCluster (M15):
//   1. cluster_id → 'trend_cluster_m5', timeframe → 'M5'
//   2. snapshotId determinístico por vela (no Date.now())
//   3. currentPrice OBLIGATORIO > 0, sin fallback : 1.0
//   4. Protected level: <= / >= (no < / >) para compat con ReversalCluster
//   5. trend_phase INICIO: impulses.length <= 2 || trendAge <= 20
//   6. Warning PARTIAL_M5_GEOMETRY_WINDOW si candles < 48 (4h)
// ============================================================================

export class OperationalTrendGeometryCluster {
  public static processWithMemory(
    predictions: Record<string, any>,
    context: OperationalTrendContext,
    memory: OperationalTrendMemory
  ): { output: OperationalTrendClusterOutput | null; nextMemory: OperationalTrendMemory } {
    // ------------------------------------------------------------------------
    // 1. VALIDACIÓN DE CONTEXTO Y SNAPSHOT
    // ------------------------------------------------------------------------

    if (
      !isDict(predictions) ||
      !isDict(context) ||
      typeof context.symbol !== 'string' ||
      (typeof context.barTimestamp !== 'string' && !finite(context.barTimestamp)) ||
      typeof context.snapshotId !== 'string' ||
      context.snapshotId.trim().length === 0 ||
      !finite(context.currentPrice) ||
      // [ADAPTACIÓN M5-3] currentPrice OBLIGATORIO > 0, sin fallback
      context.currentPrice <= 0
    ) {
      return { output: null, nextMemory: memory };
    }

    const geomPred = predictions['math_basic_geometry_v1'] as ModelPrediction | undefined;
    if (!geomPred || !isDict(geomPred.metadata)) return { output: null, nextMemory: memory };

    const geom = geomPred.metadata as unknown as GeometryOutput;

    // ------------------------------------------------------------------------
    // 2. VALIDACIÓN DE GEOMETRÍA
    // ------------------------------------------------------------------------

    if (
      !validateCandles(geom.candles) ||
      !Array.isArray(geom.pivots) ||
      !finite(geom.current_atr) ||
      geom.current_atr <= 0
    ) {
      return { output: null, nextMemory: memory };
    }

    const candles = geom.candles;
    const atr = geom.current_atr;
    const currentPrice = context.currentPrice;
    const lastCandleIndex = candles[candles.length - 1].index;
    const warnings = new Set<string>();

    // [ADAPTACIÓN M5-6] Warning si ventana incompleta (< 48 velas M5 = 4h)
    if (candles.length < 48) {
      warnings.add('PARTIAL_M5_GEOMETRY_WINDOW');
    }

    // ------------------------------------------------------------------------
    // 3. VALIDACIÓN CAUSAL DE PIVOTES (UNA SOLA EJECUCIÓN)
    // ------------------------------------------------------------------------

    const pivots = validatePivots(geom.pivots, candles, warnings);
    const validFloors = pivots.filter(pivot => pivot.type === 'FLOOR');
    const validCeilings = pivots.filter(pivot => pivot.type === 'CEILING');

    if (validFloors.length < 2 || validCeilings.length < 2) return { output: null, nextMemory: memory };

    const rewindDetected =
      typeof context.barTimestamp === 'number' &&
      typeof memory.lastBarTimestamp === 'number' &&
      context.barTimestamp < memory.lastBarTimestamp;
    const activeMemory = rewindDetected ? createOperationalTrendMemory() : memory;
    const activePivotKeys = new Set(pivots.map(pivotKey));
    const brokenSet = new Set(activeMemory.brokenLevelKeys.filter(k => activePivotKeys.has(k)));
    const newlyBroken: string[] = [];

    // ------------------------------------------------------------------------
    // 4. RECONSTRUCCIÓN DE HH / HL / LH / LL
    // ------------------------------------------------------------------------

    const floorStates = labelPivotSeries(
      pivots,
      'FLOOR',
      atr,
      warnings
    );

    const ceilingStates = labelPivotSeries(
      pivots,
      'CEILING',
      atr,
      warnings
    );

    const floors = toOutputPivots(floorStates);
    const ceilings = toOutputPivots(ceilingStates);

    // ------------------------------------------------------------------------
    // 5. DIAGNÓSTICO DE LA TENDENCIA ACTUAL (VÍA A + VÍA B + HISTÉRESIS)
    // ------------------------------------------------------------------------

    const ms = readMarketStructure(predictions);
    const external = context.externalSignals ?? null;

    const bullishCandidate = findDirectionalCandidate(
      'ALCISTA',
      floorStates,
      ceilingStates,
      currentPrice,
      warnings,
      brokenSet,
      newlyBroken
    );

    const bearishCandidate = findDirectionalCandidate(
      'BAJISTA',
      floorStates,
      ceilingStates,
      currentPrice,
      warnings,
      brokenSet,
      newlyBroken
    );

    let direction: TrendDirection = 'LATERAL';
    let activeCandidate: TrendCandidate | null = null;

    if (bullishCandidate && bearishCandidate) {
      warnings.add('CONFLICTING_DIRECTIONAL_STRUCTURES');
      if (bullishCandidate.latest_extreme_index > bearishCandidate.latest_extreme_index) {
        direction = 'ALCISTA';
        activeCandidate = bullishCandidate;
      } else if (bearishCandidate.latest_extreme_index > bullishCandidate.latest_extreme_index) {
        direction = 'BAJISTA';
        activeCandidate = bearishCandidate;
      }
    } else if (bullishCandidate) {
      direction = 'ALCISTA';
      activeCandidate = bullishCandidate;
    } else if (bearishCandidate) {
      direction = 'BAJISTA';
      activeCandidate = bearishCandidate;
    } else {
      const earlyBull = findEarlyTransitionCandidate(
        'ALCISTA',
        floorStates,
        ceilingStates,
        currentPrice,
        ms,
        external,
        brokenSet,
        newlyBroken,
        lastCandleIndex,
        warnings,
        false
      );
      const earlyBear = findEarlyTransitionCandidate(
        'BAJISTA',
        floorStates,
        ceilingStates,
        currentPrice,
        ms,
        external,
        brokenSet,
        newlyBroken,
        lastCandleIndex,
        warnings,
        false
      );

      if (earlyBull && earlyBear) {
        warnings.add('CONFLICTING_EARLY_TRANSITIONS');
        warnings.add('NO_CLEAR_ESTABLISHED_DIRECTIONAL_TREND');
      } else if (earlyBull) {
        direction = 'ALCISTA';
        activeCandidate = earlyBull;
        warnings.add('EARLY_TRANSITION_TREND_ALCISTA');
      } else if (earlyBear) {
        direction = 'BAJISTA';
        activeCandidate = earlyBear;
        warnings.add('EARLY_TRANSITION_TREND_BAJISTA');
      } else if (
        activeMemory.lastEntryMode === 'EARLY_TRANSITION' &&
        (activeMemory.lastDirection === 'ALCISTA' || activeMemory.lastDirection === 'BAJISTA') &&
        activeMemory.protectedLevelKey &&
        activePivotKeys.has(activeMemory.protectedLevelKey)
      ) {
        const retained = findEarlyTransitionCandidate(
          activeMemory.lastDirection,
          floorStates,
          ceilingStates,
          currentPrice,
          ms,
          external,
          brokenSet,
          newlyBroken,
          lastCandleIndex,
          warnings,
          true
        );
        if (retained && pivotKey(retained.protected_level.pivot) === activeMemory.protectedLevelKey) {
          direction = retained.direction;
          activeCandidate = retained;
          warnings.add(
            retained.direction === 'ALCISTA'
              ? 'EARLY_TRANSITION_RETAINED_ALCISTA'
              : 'EARLY_TRANSITION_RETAINED_BAJISTA'
          );
        } else {
          warnings.add('NO_CLEAR_ESTABLISHED_DIRECTIONAL_TREND');
        }
      } else {
        warnings.add('NO_CLEAR_ESTABLISHED_DIRECTIONAL_TREND');
      }
    }

    for (const key of newlyBroken) {
      brokenSet.add(key);
    }
    const isNewBar = activeMemory.lastBarTimestamp !== context.barTimestamp;
    const nextMemory: OperationalTrendMemory = isNewBar
      ? {
          lastBarTimestamp: context.barTimestamp,
          lastDirection: direction,
          lastEntryMode: activeCandidate ? activeCandidate.mode : 'NONE',
          protectedLevelKey: activeCandidate ? pivotKey(activeCandidate.protected_level.pivot) : null,
          brokenLevelKeys: Array.from(brokenSet),
        }
      : activeMemory;

    // ------------------------------------------------------------------------
    // 6. EDAD OBSERVADA DE LA ESTRUCTURA ACTUAL
    // ------------------------------------------------------------------------

    const trendAge = activeCandidate
      ? Math.max(0, lastCandleIndex - activeCandidate.origin_index)
      : 0;

    // ------------------------------------------------------------------------
    // 7. FUERZA DE LA TENDENCIA
    // ------------------------------------------------------------------------

    let forceScore = 0;

    if (direction === 'ALCISTA' || direction === 'BAJISTA') {
      forceScore = calculateForce(
        candles,
        pivots,
        atr,
        direction
      );

      // EARLY_TRANSITION aún puede no tener una nueva pata fractal confirmada.
      // En ese caso, la fuerza transitoria se estima con las métricas ya producidas
      // por Direction e ImpulseForce, sin alterar la fórmula estructural consolidada.
      if (activeCandidate?.mode === 'EARLY_TRANSITION') {
        forceScore = Math.max(
          forceScore,
          calculateEarlyTransitionForce(external, direction)
        );
      }
    }

    let forceClassification: OperationalTrendClusterOutput['force_classification'] = 'DEBIL';

    if (forceScore > 0.7) {
      forceClassification = 'FUERTE';
    } else if (forceScore >= 0.4) {
      forceClassification = 'MODERADA';
    }

    // ------------------------------------------------------------------------
    // 8. AGOTAMIENTO DE LA TENDENCIA EXISTENTE
    // ------------------------------------------------------------------------

    let exhaustionScore = 0;
    let exhaustionDetected = false;

    if (direction === 'ALCISTA' || direction === 'BAJISTA') {
      const exhaustion = calculateExhaustion(pivots, direction);
      exhaustionScore = exhaustion.score;
      exhaustionDetected = exhaustion.detected;
    }

    if (exhaustionDetected) {
      warnings.add('TREND_EXHAUSTION_DETECTED');
    }

    // ------------------------------------------------------------------------
    // 9. FASE DE LA TENDENCIA
    // [ADAPTACIÓN M5-5] INICIO real: estructura recién formada
    //   - impulses.length <= 2: solo tiene 1-2 patas, aún temprano
    //   - trendAge <= 20: menos de ~1h40min de estructura M5
    // Si hay agotamiento → AGOTAMIENTO prevalece sobre INICIO.
    // ------------------------------------------------------------------------

    let phase: OperationalTrendClusterOutput['trend_phase'];

    if (exhaustionDetected) {
      phase = 'AGOTAMIENTO';
    } else if (
      activeCandidate &&
      (direction === 'ALCISTA' || direction === 'BAJISTA')
    ) {
      const originIdx = activeCandidate.origin_index;
      const candidatePivots = pivots.filter(p => p.candle_index >= originIdx);
      const { impulses } = getDirectionalLegs(candidatePivots, direction);
      if (impulses.length <= 2 || trendAge <= 20) {
        phase = 'INICIO';
      } else {
        phase = 'CONTINUACION';
      }
    } else {
      phase = 'CONTINUACION';
    }

    if (direction === 'LATERAL') {
      warnings.add('TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE');
    }

    // ------------------------------------------------------------------------
    // 10. SALIDA: CONTRATO OPERACIONAL M5
    // ------------------------------------------------------------------------

    return {
      output: {
        cluster_id: 'trend_cluster_m5',
        timeframe: 'M5',
        snapshot_id: context.snapshotId,
        current_price: currentPrice,
        current_atr: atr,
        candles_analyzed: candles.length,

        trend_direction: direction,
        trend_phase: phase,
        trend_age_candles: trendAge,

        force_score: Number(forceScore.toFixed(4)),
        force_classification: forceClassification,

        exhaustion_detected: exhaustionDetected,
        exhaustion_score: Number(exhaustionScore.toFixed(4)),

        geometry_history: {
          floors,
          ceilings,
          last_protected_floor:
            direction === 'ALCISTA' && activeCandidate
              ? activeCandidate.protected_level.pivot.price
              : null,
          last_protected_ceiling:
            direction === 'BAJISTA' && activeCandidate
              ? activeCandidate.protected_level.pivot.price
              : null
        },

        data_quality: {
          providers: { pure_geometry: true },
          warnings: Array.from(warnings)
        }
      },
      nextMemory,
    };
  }

  public static process(
    predictions: Record<string, any>,
    context: Omit<OperationalTrendContext, 'timeframe' | 'candleClosed'> & {
      timeframe?: 'M5';
      candleClosed?: boolean;
    }
  ): OperationalTrendClusterOutput | null {
    return this.processWithMemory(
      predictions,
      {
        symbol: context.symbol,
        barTimestamp: context.barTimestamp,
        snapshotId: context.snapshotId,
        currentPrice: context.currentPrice,
        timeframe: 'M5',
        candleClosed: context.candleClosed ?? true,
        externalSignals: context.externalSignals ?? null,
      },
      createOperationalTrendMemory()
    ).output;
  }
}

// ============================================================================
// FUNCIÓN WRAPPER — INTERFAZ ESTÁNDAR PARA EL ROUTER
// ============================================================================

export function evaluateOperationalTrendCluster(
  predictions: Record<string, any>,
  context: OperationalTrendContext,
  memory: OperationalTrendMemory
): { output: OperationalTrendClusterOutput | null; nextMemory: OperationalTrendMemory } {
  if (!finite(context?.currentPrice) || context.currentPrice <= 0) {
    return { output: null, nextMemory: memory };
  }
  return OperationalTrendGeometryCluster.processWithMemory(predictions, context, memory);
}

export function calculateOperationalTrendCluster(
  predictions: Record<string, any>,
  context: {
    snapshotId: string;
    timeframe: 'M5';
    symbol: string;
    barTimestamp: number | string;
    candleClosed: boolean;
    currentPrice: number;
    externalSignals?: OperationalTrendExternalSignals | null;
  }
): OperationalTrendClusterOutput | null {
  // [ADAPTACIÓN M5-3] currentPrice OBLIGATORIO, sin fallback a 1.0
  if (!finite(context.currentPrice) || context.currentPrice <= 0) {
    return null;
  }

  return OperationalTrendGeometryCluster.processWithMemory(
    predictions,
    {
      symbol: context.symbol,
      barTimestamp: context.barTimestamp,
      snapshotId: context.snapshotId,
      currentPrice: context.currentPrice,
      timeframe: 'M5',
      candleClosed: context.candleClosed,
      externalSignals: context.externalSignals ?? null,
    },
    createOperationalTrendMemory()
  ).output;
}
