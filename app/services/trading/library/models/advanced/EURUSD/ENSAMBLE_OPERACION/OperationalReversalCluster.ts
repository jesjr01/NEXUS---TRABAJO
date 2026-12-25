/**
 * OPERATIONAL REVERSAL CLUSTER — NEXUS EURUSD / C4 — M5
 * ENSAMBLE OPERACION / CAPA 4
 * Adaptado del esqueleto de TacticalReversalCluster M15 + adaptador M5 encapsulado.
 *
 * Responsabilidades:
 * - Trabaja en pareja con OperationalTrendCluster (M5) sobre el MISMO snapshotId y
 *   el MISMO output de math_basic_geometry_v1.
 * - Detecta hipótesis de reversión en el nivel que SOSTIENE la estructura M5 previa:
 *   SOPORTE (HL) tras tendencia ALCISTA, RESISTENCIA (LH) tras tendencia BAJISTA.
 *   El nivel de descanso (resistencia en alcista, soporte en bajista) NO se usa para
 *   detectar giros: ahí el precio solo retrocede y la tendencia sigue.
 * - Normaliza distancias y desplazamientos mediante ATR (M5).
 * - Mantiene memoria RAM persistente entre velas cerradas M5 (OperationalReversalMemory).
 * - Confirma reversión / posible inicio de nueva tendencia solo tras cierre más allá
 *   del swing protegido de OperationalTrendCluster y secuencia geométrica posterior:
 *   LH->LL (giro bajista) o HL->HH (giro alcista), con avance mínimo ATR.
 *
 * Correcciones aplicadas vs integración MENOR:
 * 1. isDegraded lee `miMeta.is_degraded` real (no `!is_quality_impulse`).
 * 2. directional_consistency_score usa `Math.abs(...)` porque MarketEfficiencyEngineV1
 *    emite valores con signo [-1, +1] (evita saturar tendencias bajistas).
 * 3. Cero fabricación de ceros (`?? 0`) ni `Date.now()` en snapshotId.
 * 4. Archivo 100% independiente en ENSAMBLE_OPERACION (sin importar ENSAMBLE_MENOR).
 */

import type { ModelPrediction } from '../../../../core/interfaces';
import type { OperationalTrendClusterOutput } from './OperationalTrendCluster';

export type ReversalTimeframe = 'M5';
export type ReversalDirection = 'BULLISH' | 'BEARISH' | 'NONE';
export type ReversalZoneType = 'SUPPORT' | 'RESISTANCE';
export type ReversalMarketRegime = 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION';

// ============================================================================
// CONTRATOS DE ENTRADA (GEOMETRÍA + TENDENCIA M5 + MOTORES)
// ============================================================================

export interface OperationalPureGeometryCandle {
  index: number;
  type: 'BULLISH' | 'BEARISH' | 'DOJI';
  body_size: number;
  upper_wick: number;
  lower_wick: number;
  total_range: number;
}

export interface OperationalPureGeometryPivot {
  type: 'FLOOR' | 'CEILING';
  price: number;
  candle_index: number;
  confirmed_at_index: number;
  time: number;
}

export interface OperationalPureGeometryOutput {
  candles: OperationalPureGeometryCandle[];
  pivots: OperationalPureGeometryPivot[];
  current_atr: number;
}

export interface OperationalGeometrySnapshotInput {
  snapshotId: string;
  timeframe: ReversalTimeframe;
  output: OperationalPureGeometryOutput;
}

export interface OperationalTrendReferenceInput {
  snapshot_id: string;
  timeframe: ReversalTimeframe;
  trend_direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  geometry_history: {
    last_protected_floor: number | null;
    last_protected_ceiling: number | null;
  };
}

export type OperationalReversalPhase =
  | 'DETECTED'
  | 'DEVELOPING'
  | 'CONFIRMED'
  | 'INVALIDATED'
  | 'EXPIRED';

export type OperationalReversalOutcome =
  | 'NONE'
  | 'UNRESOLVED'
  | 'REVERSAL_CONFIRMED'
  | 'CONTINUATION'
  | 'FAILED_REVERSAL';

export type OperationalEvidenceSource =
  | 'C1_CONTEXT_ADAPTATION_V3'
  | 'math_basic_sr_v2'
  | 'math_basic_market_structure_v2'
  | 'math_momentum_inertia_v1'
  | 'math_basic_zscore_v1'
  | 'math_basic_bollinger_v1'
  | 'math_basic_efficiency_v1'
  | 'math_kalman_trend_v2'
  | 'CLOSED_CANDLE_OHLC';

export interface OperationalStructuralZone {
  zoneRef: string;
  type: ReversalZoneType;
  lower: number;
  upper: number;
  status: 'ACTIVE' | 'TESTED' | 'BROKEN' | 'INDETERMINATE';
  timeframe: ReversalTimeframe;
  sourceTimestamp?: number;
}

export interface OperationalReversalC1Context {
  atrAbsolute: number;
  atrRatio: number;
  volatilityZ: number;
  volatilityAnomaly: boolean;
  marketRegime: ReversalMarketRegime;
  marketRegimeConfidence: number;
  volumeRatio?: number;
  volumeZScore?: number;
  isVolumeConfirmation?: boolean;
  isVolumeDivergence?: boolean;
  isVolumeSpike?: boolean;
  churnDetected?: boolean;
}

export interface OperationalReversalInput {
  snapshotId: string;
  timestamp: number;
  timeframe: ReversalTimeframe;

  candle: {
    open: number;
    high: number;
    low: number;
    close: number;
    time: number;
  };

  geometry: OperationalGeometrySnapshotInput;
  trendReference: OperationalTrendReferenceInput;
  c1: OperationalReversalC1Context;
  structuralZones: OperationalStructuralZone[];

  marketStructure: {
    chochEvents: Array<{ direction: ReversalDirection; timestamp: number; level?: number }>;
    bosEvents: Array<{ direction: ReversalDirection; timestamp: number; level?: number }>;
    sweepHigh: boolean;
    sweepLow: boolean;
  };

  momentumInertia: {
    impulseDirection: ReversalDirection;
    inertiaStrengthScore: number;
    velocityPipsPerBar: number;
    maxPullbackPct: number;
    isQualityImpulse: boolean;
    isDegraded: boolean;
  };

  zscore: { zPrice: number; zAtr: number };
  bollinger: { percentB: number; meanReversionPressureScore: number };
  efficiency: {
    efficiencyRatio: number;
    directionalConsistencyScore: number;
    trendQualityIndex: number;
  };
  kalman: { velocity: number; acceleration: number };
}

// ============================================================================
// CONTRATOS DE SALIDA Y MEMORIA RAM
// ============================================================================

export interface OperationalReversalEvidence {
  structuralLocation: boolean;
  overextension: boolean;
  momentumExhaustion: boolean;
  /** Presión direccional contra el nivel protegido; no representa rechazo por mecha. */
  pricePressure: boolean;
  pressureScore: number;
  /** @deprecated Alias de compatibilidad de pricePressure para consumidores existentes. */
  priceRejection: boolean;
  structuralConfirmation: boolean;
  extensionScore: number;
  exhaustionScore: number;
  /** @deprecated Alias de compatibilidad de pressureScore. */
  rejectionScore: number;
  zoneDistanceAtr: number;
  volumeQualityModifier: number;
  sources: OperationalEvidenceSource[];
}

export interface OperationalEnvironmentalSnapshot {
  atrAbsolute: number;
  atrRatio: number;
  volatilityZ: number;
  volatilityAnomaly: boolean;
  marketRegime: ReversalMarketRegime;
  marketRegimeConfidence: number;
  volumeQualityModifier: number;
}

export interface OperationalReversalEventMemory {
  eventId: string;
  zoneRef: string;
  zoneType: ReversalZoneType;
  zoneLower: number;
  zoneUpper: number;
  timeframe: ReversalTimeframe;
  direction: Exclude<ReversalDirection, 'NONE'>;
  priorDirection: Exclude<ReversalDirection, 'NONE'>;
  phase: OperationalReversalPhase;
  outcome: OperationalReversalOutcome;
  firstDetectedAt: number;
  lastUpdatedAt: number;
  lastSnapshotId: string;
  candlesTracked: number;
  referenceClose: number;
  previousClose: number;
  favorableExtreme: number;
  invalidationLevel: number;
  invalidationBuffer: number;
  confirmationThresholdAtr: number;
  protectedLevel?: number;
  referenceSwingLevel?: number;
  protectedBreakAt?: number;
  rearmArmed?: boolean;
  initialEvidence: OperationalReversalEvidence;
  latestEvidence: OperationalReversalEvidence;
  initialEnvironment: OperationalEnvironmentalSnapshot;
  latestEnvironment: OperationalEnvironmentalSnapshot;
  evidenceHistory: Array<{
    timestamp: number;
    snapshotId: string;
    evidence: OperationalReversalEvidence;
    close: number;
    environment: OperationalEnvironmentalSnapshot;
  }>;
  resolutionReason: string;
}

export interface OperationalReversalMemory {
  version: 2;
  activeEvents: Record<string, OperationalReversalEventMemory>;
  resolvedEvents: OperationalReversalEventMemory[];
  lastSnapshotByTimeframe: Partial<Record<ReversalTimeframe, string>>;
  lastTimestampByTimeframe?: Partial<Record<ReversalTimeframe, number>>;
  // [GAP I — 2026-11-27] Últimos eventos estructurales vistos por timeframe
  // para evitar falsos positivos por re-emisión consecutiva del mismo string CHOCH/BOS.
  lastStructuralEventsByTimeframe?: Partial<Record<ReversalTimeframe, {
    choch: string[];
    bos: string[];
  }>>;
  sequence: number;
}

export interface OperationalReversalClusterOutput {
  clusterId: 'OPERATIONAL_REVERSAL_CLUSTER';
  snapshotId: string;
  timestamp: number;
  timeframe: ReversalTimeframe;
  reversalDetected: boolean;
  newEventDetected: boolean;
  eventActive: boolean;
  detectionStatus:
    | 'NO_REVERSAL_DETECTED'
    | 'REVERSAL_EVENT_ACTIVE'
    | 'REVERSAL_EVENT_RESOLVED';
  reversalEvent: {
    eventId: string;
    direction: Exclude<ReversalDirection, 'NONE'>;
    phase: OperationalReversalPhase;
    outcome: OperationalReversalOutcome;
    zoneRef: string;
    zoneType: ReversalZoneType;
    zoneLower: number;
    zoneUpper: number;
    firstDetectedAt: number;
    lastUpdatedAt: number;
    candlesTracked: number;
    invalidationLevel: number;
    invalidationBuffer: number;
  } | {
    eventId: 'NONE';
    direction: 'NONE';
    phase: 'NONE';
    outcome: 'NONE';
    zoneRef: 'NONE';
    zoneType: 'NONE';
    zoneLower: 0;
    zoneUpper: 0;
    firstDetectedAt: 0;
    lastUpdatedAt: 0;
    candlesTracked: 0;
    invalidationLevel: 0;
    invalidationBuffer: 0;
  };
  evidence: OperationalReversalEvidence;
  environment: OperationalEnvironmentalSnapshot;
  evolution: {
    previousDirection: ReversalDirection;
    currentDirection: ReversalDirection;
    reactionPersisting: boolean;
    contraryEvidence: boolean;
    resolutionReason: string;
  };
  evidenceSummary: string;
}

export interface OperationalReversalClusterResult {
  output: OperationalReversalClusterOutput;
  nextMemory: OperationalReversalMemory;
}

export interface OperationalReversalClusterConfig {
  maxTrackingCandles: number;
  baseInvalidationAtr: number;
  minInvalidationAtr: number;
  maxInvalidationAtr: number;
  volatilityInvalidationSensitivity: number;
  anomalyInvalidationIncrement: number;
  baseConfirmationAtr: number;
  trendingConfirmationIncrement: number;
  randomConfirmationIncrement: number;
  meanRevertingConfirmationReduction: number;
  minRegimeConfidence: number;
  minInitialEvidenceScore: number;
  minExtensionScore: number;
  minExhaustionScore: number;
  /** @deprecated Nombre histórico; el umbral se aplica a pressureScore. */
  minRejectionScore: number;
  minConfirmationProgressAtr: number;
  maxResolvedEvents: number;
}

// ============================================================================
// CONSTANTES Y UTILIDADES
// ============================================================================

const NONE_EVENT: OperationalReversalClusterOutput['reversalEvent'] = {
  eventId: 'NONE', direction: 'NONE', phase: 'NONE', outcome: 'NONE',
  zoneRef: 'NONE', zoneType: 'NONE', zoneLower: 0, zoneUpper: 0,
  firstDetectedAt: 0, lastUpdatedAt: 0, candlesTracked: 0,
  invalidationLevel: 0, invalidationBuffer: 0,
};

const NONE_EVIDENCE: OperationalReversalEvidence = {
  structuralLocation: false, overextension: false, momentumExhaustion: false,
  pricePressure: false, pressureScore: 0,
  priceRejection: false, structuralConfirmation: false,
  extensionScore: 0, exhaustionScore: 0, rejectionScore: 0,
  zoneDistanceAtr: 0, volumeQualityModifier: 0, sources: [],
};

const DEFAULT_CONFIG: OperationalReversalClusterConfig = {
  maxTrackingCandles: 12,
  baseInvalidationAtr: 0.20,
  minInvalidationAtr: 0.10,
  maxInvalidationAtr: 0.80,
  volatilityInvalidationSensitivity: 0.15,
  anomalyInvalidationIncrement: 0.10,
  baseConfirmationAtr: 0.25,
  trendingConfirmationIncrement: 0.15,
  randomConfirmationIncrement: 0.20,
  meanRevertingConfirmationReduction: 0.05,
  minRegimeConfidence: 0.50,
  minInitialEvidenceScore: 2, // Conteo entero de evidencias independientes (0-3). Mínimo 2 de 3.
  minExtensionScore: 0.45,
  minExhaustionScore: 0.40,
  minRejectionScore: 0.45,
  minConfirmationProgressAtr: 0.15,
  maxResolvedEvents: 50,
};

function isDict(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function opposite(direction: ReversalDirection): ReversalDirection {
  return direction === 'BULLISH' ? 'BEARISH' :
    direction === 'BEARISH' ? 'BULLISH' : 'NONE';
}

function cloneEvidence(e: OperationalReversalEvidence): OperationalReversalEvidence {
  return { ...e, sources: [...e.sources] };
}

function cloneEvent(e: OperationalReversalEventMemory): OperationalReversalEventMemory {
  return {
    ...e,
    initialEvidence: cloneEvidence(e.initialEvidence),
    latestEvidence: cloneEvidence(e.latestEvidence),
    initialEnvironment: { ...e.initialEnvironment },
    latestEnvironment: { ...e.latestEnvironment },
    evidenceHistory: e.evidenceHistory.map(h => ({
      ...h, evidence: cloneEvidence(h.evidence), environment: { ...h.environment },
    })),
  };
}

function cloneLastStructuralEvents(
  source: OperationalReversalMemory['lastStructuralEventsByTimeframe'],
): NonNullable<OperationalReversalMemory['lastStructuralEventsByTimeframe']> {
  const result: NonNullable<OperationalReversalMemory['lastStructuralEventsByTimeframe']> = {};
  if (!source) return result;
  for (const [k, v] of Object.entries(source)) {
    if (v) {
      result[k as ReversalTimeframe] = { choch: [...v.choch], bos: [...v.bos] };
    }
  }
  return result;
}

function cloneMemory(memory: OperationalReversalMemory): OperationalReversalMemory {
  return {
    version: 2,
    activeEvents: Object.fromEntries(
      Object.entries(memory.activeEvents).map(([k, v]) => [k, cloneEvent(v)]),
    ),
    resolvedEvents: (memory.resolvedEvents ?? []).map(cloneEvent),
    lastSnapshotByTimeframe: { ...memory.lastSnapshotByTimeframe },
    lastTimestampByTimeframe: { ...(memory.lastTimestampByTimeframe ?? {}) },
    lastStructuralEventsByTimeframe: cloneLastStructuralEvents(memory.lastStructuralEventsByTimeframe),
    sequence: memory.sequence,
  };
}

export function createOperationalReversalMemory(): OperationalReversalMemory {
  return {
    version: 2,
    activeEvents: {},
    resolvedEvents: [],
    lastSnapshotByTimeframe: {},
    lastTimestampByTimeframe: {},
    lastStructuralEventsByTimeframe: {},
    sequence: 0,
  };
}

// ============================================================================
// VALIDACIÓN DE ENTRADAS
// ============================================================================

function validateGeometrySnapshot(
  geometrySnapshot: OperationalGeometrySnapshotInput,
  expectedSnapshotId: string,
  expectedTimeframe: ReversalTimeframe,
  candleTime: number,
): void {
  if (
    !geometrySnapshot ||
    geometrySnapshot.snapshotId !== expectedSnapshotId ||
    geometrySnapshot.timeframe !== expectedTimeframe
  ) {
    throw new Error('OPERATIONAL_REVERSAL_GEOMETRY_SNAPSHOT_MISMATCH');
  }

  const geometry = geometrySnapshot.output;
  if (
    !geometry ||
    !Array.isArray(geometry.candles) ||
    geometry.candles.length < 5 ||
    !Array.isArray(geometry.pivots) ||
    !finite(geometry.current_atr) ||
    geometry.current_atr <= 0
  ) {
    throw new Error('OPERATIONAL_REVERSAL_INVALID_GEOMETRY_OUTPUT');
  }

  const candleIndexes = new Set<number>();
  let previousIndex = Number.NEGATIVE_INFINITY;
  for (const candle of geometry.candles) {
    if (
      !candle ||
      !Number.isInteger(candle.index) ||
      candle.index <= previousIndex ||
      !['BULLISH', 'BEARISH', 'DOJI'].includes(candle.type) ||
      !finite(candle.body_size) || candle.body_size < 0 ||
      !finite(candle.upper_wick) || candle.upper_wick < 0 ||
      !finite(candle.lower_wick) || candle.lower_wick < 0 ||
      !finite(candle.total_range) || candle.total_range <= 0 ||
      candle.body_size > candle.total_range + 1e-10 ||
      candle.upper_wick > candle.total_range + 1e-10 ||
      candle.lower_wick > candle.total_range + 1e-10
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_GEOMETRY_CANDLE');
    }
    candleIndexes.add(candle.index);
    previousIndex = candle.index;
  }

  const lastCandleIndex = geometry.candles[geometry.candles.length - 1].index;
  const seenPivots = new Set<string>();
  for (const pivot of geometry.pivots) {
    if (
      !pivot ||
      !['FLOOR', 'CEILING'].includes(pivot.type) ||
      !finite(pivot.price) || pivot.price <= 0 ||
      !Number.isInteger(pivot.candle_index) ||
      !Number.isInteger(pivot.confirmed_at_index) ||
      !finite(pivot.time)
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_GEOMETRY_PIVOT');
    }

    if (
      !candleIndexes.has(pivot.candle_index) ||
      !candleIndexes.has(pivot.confirmed_at_index) ||
      pivot.confirmed_at_index < pivot.candle_index + 2 ||
      pivot.confirmed_at_index > lastCandleIndex ||
      pivot.time > candleTime
    ) {
      throw new Error('OPERATIONAL_REVERSAL_GEOMETRY_PIVOT_NOT_CAUSALLY_CONFIRMED');
    }

    const pivotKey = `${pivot.type}:${pivot.candle_index}`;
    if (seenPivots.has(pivotKey)) {
      throw new Error('OPERATIONAL_REVERSAL_DUPLICATE_GEOMETRY_PIVOT');
    }
    seenPivots.add(pivotKey);
  }
}

function validateTrendReference(
  trend: OperationalTrendReferenceInput,
  geometry: OperationalPureGeometryOutput,
  expectedSnapshotId: string,
  expectedTimeframe: ReversalTimeframe,
  currentPrice: number,
): void {
  if (
    !trend ||
    trend.snapshot_id !== expectedSnapshotId ||
    trend.timeframe !== expectedTimeframe
  ) {
    throw new Error('OPERATIONAL_REVERSAL_TREND_REFERENCE_SNAPSHOT_MISMATCH');
  }

  const floor = trend.geometry_history?.last_protected_floor;
  const ceiling = trend.geometry_history?.last_protected_ceiling;
  const tolerance = Math.max(1e-10, geometry.current_atr * 1e-8);
  const hasPivot = (type: 'FLOOR' | 'CEILING', level: number) =>
    geometry.pivots.some(p => p.type === type && Math.abs(p.price - level) <= tolerance);

  if (trend.trend_direction === 'ALCISTA') {
    const protectedPivot = typeof floor === 'number'
      ? [...geometry.pivots].reverse().find(p => p.type === 'FLOOR' && Math.abs(p.price - floor) <= tolerance)
      : undefined;
    const latestCeiling = [...geometry.pivots].reverse().find(p => p.type === 'CEILING');
    if (
      typeof floor !== 'number' || !finite(floor) || floor <= 0 || ceiling !== null ||
      !hasPivot('FLOOR', floor) || currentPrice <= floor ||
      !protectedPivot || !latestCeiling || latestCeiling.candle_index <= protectedPivot.candle_index ||
      latestCeiling.price <= floor
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_BULLISH_TREND_REFERENCE');
    }
    return;
  }

  if (trend.trend_direction === 'BAJISTA') {
    const protectedPivot = typeof ceiling === 'number'
      ? [...geometry.pivots].reverse().find(p => p.type === 'CEILING' && Math.abs(p.price - ceiling) <= tolerance)
      : undefined;
    const latestFloor = [...geometry.pivots].reverse().find(p => p.type === 'FLOOR');
    if (
      typeof ceiling !== 'number' || !finite(ceiling) || ceiling <= 0 || floor !== null ||
      !hasPivot('CEILING', ceiling) || currentPrice >= ceiling ||
      !protectedPivot || !latestFloor || latestFloor.candle_index <= protectedPivot.candle_index ||
      latestFloor.price >= ceiling
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_BEARISH_TREND_REFERENCE');
    }
    return;
  }

  if (trend.trend_direction === 'LATERAL') {
    if (floor !== null || ceiling !== null) {
      throw new Error('OPERATIONAL_REVERSAL_LATERAL_TREND_HAS_PROTECTED_LEVEL');
    }
    return;
  }

  throw new Error('OPERATIONAL_REVERSAL_INVALID_TREND_DIRECTION');
}

function validateInput(input: OperationalReversalInput): void {
  const c = input?.candle;
  const prices = c ? [c.open, c.high, c.low, c.close] : [];
  if (
    !input || typeof input.snapshotId !== 'string' || input.snapshotId.trim().length === 0 ||
    input.timeframe !== 'M5' ||
    !finite(input.timestamp) || !c ||
    !finite(c.time) || input.timestamp !== c.time ||
    !prices.every(finite) || c.low <= 0 || c.open <= 0 || c.close <= 0 ||
    c.high < c.low || c.high < Math.max(c.open, c.close) ||
    c.low > Math.min(c.open, c.close)
  ) {
    throw new Error('OPERATIONAL_REVERSAL_INVALID_CANDLE_OR_CONTEXT');
  }

  validateGeometrySnapshot(input.geometry, input.snapshotId, input.timeframe, c.time);
  validateTrendReference(
    input.trendReference,
    input.geometry.output,
    input.snapshotId,
    input.timeframe,
    c.close,
  );

  const required = [
    input.c1?.atrAbsolute, input.c1?.atrRatio, input.c1?.volatilityZ,
    input.c1?.marketRegimeConfidence, input.zscore?.zPrice, input.zscore?.zAtr,
    input.bollinger?.percentB, input.bollinger?.meanReversionPressureScore,
    input.momentumInertia?.inertiaStrengthScore,
    input.momentumInertia?.velocityPipsPerBar,
    input.momentumInertia?.maxPullbackPct,
    input.efficiency?.efficiencyRatio,
    input.efficiency?.directionalConsistencyScore,
    input.efficiency?.trendQualityIndex,
    input.kalman?.velocity, input.kalman?.acceleration,
  ];
  if (
    !required.every(finite) || input.c1.atrAbsolute <= 0 || input.c1.atrRatio < 0 ||
    typeof input.c1.volatilityAnomaly !== 'boolean' ||
    !['TRENDING', 'MEAN_REVERTING', 'RANDOM', 'TRANSITION'].includes(input.c1.marketRegime) ||
    !['BULLISH', 'BEARISH', 'NONE'].includes(input.momentumInertia.impulseDirection) ||
    typeof input.momentumInertia.isQualityImpulse !== 'boolean' ||
    typeof input.momentumInertia.isDegraded !== 'boolean'
  ) {
    throw new Error('OPERATIONAL_REVERSAL_INVALID_NUMERIC_METADATA');
  }

  if (!Array.isArray(input.structuralZones) || !Array.isArray(input.marketStructure?.chochEvents) ||
      !Array.isArray(input.marketStructure?.bosEvents) ||
      typeof input.marketStructure.sweepHigh !== 'boolean' ||
      typeof input.marketStructure.sweepLow !== 'boolean') {
    throw new Error('OPERATIONAL_REVERSAL_INVALID_PROVIDER_CONTRACT');
  }

  for (const z of input.structuralZones) {
    if (
      !z?.zoneRef || !finite(z.lower) || !finite(z.upper) || z.lower > z.upper ||
      !['SUPPORT', 'RESISTANCE'].includes(z.type) ||
      !['ACTIVE', 'TESTED', 'BROKEN', 'INDETERMINATE'].includes(z.status) ||
      z.timeframe !== input.timeframe ||
      (z.sourceTimestamp !== undefined && (!finite(z.sourceTimestamp) || z.sourceTimestamp > c.time))
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_STRUCTURAL_ZONE');
    }
  }

  for (const event of [...input.marketStructure.chochEvents, ...input.marketStructure.bosEvents]) {
    if (
      !event || !['BULLISH', 'BEARISH', 'NONE'].includes(event.direction) ||
      !finite(event.timestamp) || event.timestamp > c.time ||
      (event.level !== undefined && (!finite(event.level) || event.level <= 0))
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_OR_FUTURE_MARKET_STRUCTURE_EVENT');
    }
  }
}

// ============================================================================
// CONTEXTO Y EVALUACIÓN DE EVIDENCIA
// ============================================================================

function environmentOf(input: OperationalReversalInput): OperationalEnvironmentalSnapshot {
  const c1 = input.c1;
  let volumeQualityModifier = 0;
  if (c1.isVolumeConfirmation) volumeQualityModifier += 0.10;
  if (c1.churnDetected) volumeQualityModifier += 0.05;
  if (c1.isVolumeDivergence) volumeQualityModifier -= 0.05;
  return {
    atrAbsolute: c1.atrAbsolute,
    atrRatio: c1.atrRatio,
    volatilityZ: c1.volatilityZ,
    volatilityAnomaly: c1.volatilityAnomaly,
    marketRegime: c1.marketRegime,
    marketRegimeConfidence: clamp01(c1.marketRegimeConfidence),
    volumeQualityModifier: clamp(volumeQualityModifier, -0.10, 0.15),
  };
}

function priorDirection(input: OperationalReversalInput): ReversalDirection {
  if (input.trendReference.trend_direction === 'ALCISTA') return 'BULLISH';
  if (input.trendReference.trend_direction === 'BAJISTA') return 'BEARISH';
  return 'NONE';
}

function zoneIsCoherent(zone: OperationalStructuralZone, prior: ReversalDirection): boolean {
  // [REPARACIÓN 2026-12-02] LADO CORREGIDO. La hipótesis de reversión vive en el nivel que SOSTIENE
  // la estructura, no en el nivel de descanso:
  //   tendencia ALCISTA → SOPORTE (HL); tendencia BAJISTA → RESISTENCIA (LH).
  // ANTES estaba invertido (ALCISTA→RESISTENCIA, BAJISTA→SOPORTE) y trataba cada pausa como giro.
  return (zone.type === 'SUPPORT' && prior === 'BULLISH') ||
    (zone.type === 'RESISTANCE' && prior === 'BEARISH');
}

function selectZone(
  input: OperationalReversalInput,
  prior: ReversalDirection,
): OperationalStructuralZone | undefined {
  const c = input.candle;
  const atr = input.c1.atrAbsolute;
  const protectedLevel = prior === 'BULLISH'
    ? input.trendReference.geometry_history.last_protected_floor
    : prior === 'BEARISH'
      ? input.trendReference.geometry_history.last_protected_ceiling
      : null;
  if (typeof protectedLevel !== 'number' || !finite(protectedLevel)) return undefined;
  const levelTolerance = Math.max(1e-10, atr * 1e-8);
  const candidates = input.structuralZones.filter(z => {
    if ((z.status !== 'ACTIVE' && z.status !== 'TESTED') || z.timeframe !== input.timeframe ||
        !zoneIsCoherent(z, prior) ||
        protectedLevel < z.lower - levelTolerance || protectedLevel > z.upper + levelTolerance) return false;
    const intersects = c.low <= z.upper && c.high >= z.lower;
    const distance = c.close < z.lower ? z.lower - c.close :
      c.close > z.upper ? c.close - z.upper : 0;
    return intersects || distance / atr <= 0.15;
  });
  if (!candidates.length) return undefined;
  return candidates.sort((a, b) => {
    const da = c.close < a.lower ? a.lower - c.close :
      c.close > a.upper ? c.close - a.upper : 0;
    const db = c.close < b.lower ? b.lower - c.close :
      c.close > b.upper ? c.close - b.upper : 0;
    return da - db || (a.upper - a.lower) - (b.upper - b.lower);
  })[0];
}

function regimeConfirmationThreshold(
  env: OperationalEnvironmentalSnapshot,
  cfg: OperationalReversalClusterConfig,
): number {
  const confident = env.marketRegimeConfidence >= cfg.minRegimeConfidence;
  let threshold = cfg.baseConfirmationAtr;
  if (confident && env.marketRegime === 'TRENDING') {
    threshold += cfg.trendingConfirmationIncrement;
  } else if (confident && env.marketRegime === 'RANDOM') {
    threshold += cfg.randomConfirmationIncrement;
  } else if (confident && env.marketRegime === 'MEAN_REVERTING') {
    threshold -= cfg.meanRevertingConfirmationReduction;
  }
  if (env.volatilityAnomaly) threshold += 0.05;
  return Math.max(cfg.minConfirmationProgressAtr, threshold);
}

function invalidationBufferAtr(
  env: OperationalEnvironmentalSnapshot,
  cfg: OperationalReversalClusterConfig,
): number {
  const relativeVolatility = Math.max(0, env.atrRatio - 1);
  const raw = cfg.baseInvalidationAtr +
    cfg.volatilityInvalidationSensitivity * relativeVolatility +
    (env.volatilityAnomaly ? cfg.anomalyInvalidationIncrement : 0);
  return clamp(raw, cfg.minInvalidationAtr, cfg.maxInvalidationAtr);
}

function evaluateEvidence(
  input: OperationalReversalInput,
  zone: OperationalStructuralZone,
  prior: ReversalDirection,
  cfg: OperationalReversalClusterConfig,
  afterTimestamp = Number.NEGATIVE_INFINITY,
): OperationalReversalEvidence {
  const c = input.candle;
  const atr = input.c1.atrAbsolute;
  const range = Math.max(c.high - c.low, Number.EPSILON);
  const closeLocation = clamp01((c.close - c.low) / range);
  const bodyRatio = Math.abs(c.close - c.open) / range;
  const upperWickRatio = (c.high - Math.max(c.open, c.close)) / range;
  const lowerWickRatio = (Math.min(c.open, c.close) - c.low) / range;

  const zoneDistance = c.close < zone.lower ? zone.lower - c.close :
    c.close > zone.upper ? c.close - zone.upper : 0;
  const zoneDistanceAtr = zoneDistance / atr;
  const structuralLocation = zoneDistanceAtr <= 0.15;

  const zComponent = clamp01((Math.abs(input.zscore.zPrice) - 0.75) / 1.75);
  const bbComponent = input.bollinger.percentB <= 0.5
    ? clamp01((0.5 - input.bollinger.percentB) / 0.5)
    : clamp01((input.bollinger.percentB - 0.5) / 0.5);
  const mrComponent = clamp01(input.bollinger.meanReversionPressureScore);
  const extensionScore = clamp01(
    0.40 * zComponent + 0.35 * bbComponent + 0.25 * mrComponent,
  );

  const priorAccelerationAgainst =
    (prior === 'BULLISH' && input.kalman.acceleration < 0) ||
    (prior === 'BEARISH' && input.kalman.acceleration > 0);
  const impulseDegradation =
    input.momentumInertia.isDegraded || !input.momentumInertia.isQualityImpulse;
  const lowEfficiency = clamp01((0.50 - input.efficiency.efficiencyRatio) / 0.50);
  // [FIX M5-2] MarketEfficiencyEngineV1 emite directional_consistency_score con signo [-1, +1].
  // Se toma Math.abs para evaluar pérdida de consistencia de manera simétrica en alcista y bajista.
  const absConsistency = Math.abs(input.efficiency.directionalConsistencyScore);
  const lowConsistency = clamp01((0.60 - absConsistency) / 0.60);
  const exhaustionScore = clamp01(
    0.40 * (impulseDegradation ? 1 : 0) +
    0.25 * lowEfficiency +
    0.20 * lowConsistency +
    0.15 * (priorAccelerationAgainst ? 1 : 0),
  );

  // La señal mide PRESIÓN direccional contra el swing protegido, no rechazo por mecha.
  // Tendencia alcista: vela bajista presiona SOPORTE; bajista: vela alcista presiona RESISTENCIA.
  const bearishPressure = zone.type === 'SUPPORT' &&
    c.close < c.open && closeLocation <= 0.40 && c.low <= zone.upper;
  const bullishPressure = zone.type === 'RESISTANCE' &&
    c.close > c.open && closeLocation >= 0.60 && c.high >= zone.lower;
  const pressureShape = bearishPressure || bullishPressure;
  const pressureScore = clamp01(
    0.50 * (pressureShape ? 1 : 0) +
    0.25 * clamp01((bodyRatio - 0.10) / 0.40) +
    0.25 * clamp01((0.50 - zoneDistanceAtr) / 0.50),
  );

  const oppositeDirection = opposite(prior);
  const isFreshStructuralEvent = (event: { direction: ReversalDirection; timestamp: number }) =>
    event.direction === oppositeDirection &&
    event.timestamp > afterTimestamp &&
    event.timestamp <= c.time;
  const structuralConfirmation =
    input.marketStructure.chochEvents.some(isFreshStructuralEvent) ||
    input.marketStructure.bosEvents.some(isFreshStructuralEvent);

  const sources: OperationalEvidenceSource[] = ['C1_CONTEXT_ADAPTATION_V3', 'math_basic_sr_v2'];
  if (extensionScore > 0) sources.push('math_basic_zscore_v1', 'math_basic_bollinger_v1');
  if (exhaustionScore > 0) sources.push(
    'math_momentum_inertia_v1', 'math_basic_efficiency_v1', 'math_kalman_trend_v2',
  );
  if (structuralConfirmation) sources.push('math_basic_market_structure_v2');
  if (pressureShape) sources.push('CLOSED_CANDLE_OHLC');

  const env = environmentOf(input);
  const volumeAdjustedPressure = clamp01(pressureScore + env.volumeQualityModifier);

  return {
    structuralLocation,
    overextension: extensionScore >= cfg.minExtensionScore,
    momentumExhaustion: exhaustionScore >= cfg.minExhaustionScore,
    pricePressure: pressureShape && volumeAdjustedPressure >= cfg.minRejectionScore,
    pressureScore: volumeAdjustedPressure,
    // Alias heredados: mantienen compatibilidad con el contrato que consume C6.
    priceRejection: pressureShape && volumeAdjustedPressure >= cfg.minRejectionScore,
    structuralConfirmation,
    extensionScore,
    exhaustionScore,
    rejectionScore: volumeAdjustedPressure,
    zoneDistanceAtr,
    volumeQualityModifier: env.volumeQualityModifier,
    sources: [...new Set(sources)],
  };
}

// ============================================================================
// GESTIÓN DE EVENTOS Y CONFIRMACIÓN GEOMÉTRICA
// ============================================================================

function eventKey(timeframe: ReversalTimeframe, zoneRef: string): string {
  return `${timeframe}::${zoneRef}`;
}

function makeEventId(memory: OperationalReversalMemory, input: OperationalReversalInput): string {
  memory.sequence += 1;
  return `REV_${input.timeframe}_${input.candle.time}_${memory.sequence}`;
}

function getReferenceLevels(input: OperationalReversalInput, prior: ReversalDirection): {
  protectedLevel: number;
  referenceSwingLevel: number;
} | undefined {
  const pivots = [...input.geometry.output.pivots].sort((a, b) =>
    a.candle_index - b.candle_index,
  );
  if (prior === 'BULLISH') {
    const protectedLevel = input.trendReference.geometry_history.last_protected_floor;
    const protectedPivot = [...pivots].reverse().find(p =>
      p.type === 'FLOOR' && typeof protectedLevel === 'number' &&
      Math.abs(p.price - protectedLevel) <= Math.max(1e-10, input.geometry.output.current_atr * 1e-8),
    );
    const latestCeiling = [...pivots].reverse().find(p => p.type === 'CEILING');
    if (
      typeof protectedLevel !== 'number' || !protectedPivot || !latestCeiling ||
      latestCeiling.candle_index <= protectedPivot.candle_index || latestCeiling.price <= protectedLevel
    ) return undefined;
    return { protectedLevel, referenceSwingLevel: latestCeiling.price };
  }
  if (prior === 'BEARISH') {
    const protectedLevel = input.trendReference.geometry_history.last_protected_ceiling;
    const protectedPivot = [...pivots].reverse().find(p =>
      p.type === 'CEILING' && typeof protectedLevel === 'number' &&
      Math.abs(p.price - protectedLevel) <= Math.max(1e-10, input.geometry.output.current_atr * 1e-8),
    );
    const latestFloor = [...pivots].reverse().find(p => p.type === 'FLOOR');
    if (
      typeof protectedLevel !== 'number' || !protectedPivot || !latestFloor ||
      latestFloor.candle_index <= protectedPivot.candle_index || latestFloor.price >= protectedLevel
    ) return undefined;
    return { protectedLevel, referenceSwingLevel: latestFloor.price };
  }
  return undefined;
}

function hasProtectedSwingBreak(event: OperationalReversalEventMemory, input: OperationalReversalInput): boolean {
  if (typeof event.protectedLevel !== 'number' || !finite(event.protectedLevel)) return false;
  const buffer = Math.max(input.c1.atrAbsolute * 0.05, Number.EPSILON);
  return event.direction === 'BEARISH'
    ? input.candle.close < event.protectedLevel - buffer
    : input.candle.close > event.protectedLevel + buffer;
}

function hasProtectedSwingRecovery(event: OperationalReversalEventMemory, input: OperationalReversalInput): boolean {
  if (typeof event.protectedLevel !== 'number' || !finite(event.protectedLevel)) return false;
  const buffer = Math.max(input.c1.atrAbsolute * 0.05, Number.EPSILON);
  return event.direction === 'BEARISH'
    ? input.candle.close > event.protectedLevel + buffer
    : input.candle.close < event.protectedLevel - buffer;
}

function hasGeometricReversalSequence(
  event: OperationalReversalEventMemory,
  input: OperationalReversalInput,
): boolean {
  if (
    typeof event.protectedLevel !== 'number' ||
    typeof event.referenceSwingLevel !== 'number' ||
    typeof event.protectedBreakAt !== 'number'
  ) return false;

  const pivots = input.geometry.output.pivots
    .filter(p => p.time > event.protectedBreakAt! && p.time <= input.candle.time)
    .sort((a, b) => a.candle_index - b.candle_index);
  const tolerance = Math.max(1e-10, input.geometry.output.current_atr * 1e-8);

  if (event.direction === 'BEARISH') {
    const lowerHigh = pivots.find(p =>
      p.type === 'CEILING' && p.price < event.referenceSwingLevel! - tolerance,
    );
    if (!lowerHigh) return false;
    return pivots.some(p =>
      p.type === 'FLOOR' &&
      p.candle_index > lowerHigh.candle_index &&
      p.price < event.protectedLevel! - tolerance,
    );
  }

  const higherLow = pivots.find(p =>
    p.type === 'FLOOR' && p.price > event.referenceSwingLevel! + tolerance,
  );
  if (!higherLow) return false;
  return pivots.some(p =>
    p.type === 'CEILING' &&
    p.candle_index > higherLow.candle_index &&
    p.price > event.protectedLevel! + tolerance,
  );
}

function zonesEquivalent(
  event: OperationalReversalEventMemory,
  zone: OperationalStructuralZone,
  atr: number,
): boolean {
  if (event.timeframe !== zone.timeframe || event.zoneType !== zone.type) return false;
  if (event.zoneRef === zone.zoneRef) return true;
  const overlap = Math.max(0, Math.min(event.zoneUpper, zone.upper) - Math.max(event.zoneLower, zone.lower));
  const minWidth = Math.min(event.zoneUpper - event.zoneLower, zone.upper - zone.lower);
  const centerDistance = Math.abs(
    (event.zoneLower + event.zoneUpper) / 2 - (zone.lower + zone.upper) / 2,
  );
  return (minWidth > 0 && overlap / minWidth >= 0.5) || centerDistance <= atr * 0.10;
}

function findEquivalentZone(
  event: OperationalReversalEventMemory,
  zones: OperationalStructuralZone[],
  atr: number,
): OperationalStructuralZone | undefined {
  return zones.find(z => zonesEquivalent(event, z, atr));
}

function updateResolvedRearmState(memory: OperationalReversalMemory, input: OperationalReversalInput): void {
  const atr = input.c1.atrAbsolute;
  for (const event of memory.resolvedEvents) {
    if (event.timeframe !== input.timeframe || event.rearmArmed) continue;
    const zone = findEquivalentZone(event, input.structuralZones, atr);
    const lower = zone?.lower ?? event.zoneLower;
    const upper = zone?.upper ?? event.zoneUpper;
    const distance = input.candle.close < lower ? lower - input.candle.close
      : input.candle.close > upper ? input.candle.close - upper : 0;
    if (distance / atr >= 1) event.rearmArmed = true;
  }
}

function hasUnarmedResolvedZone(
  memory: OperationalReversalMemory,
  zone: OperationalStructuralZone,
  timeframe: ReversalTimeframe,
  atr: number,
): boolean {
  return memory.resolvedEvents.some(event =>
    event.timeframe === timeframe &&
    zonesEquivalent(event, zone, atr) &&
    !event.rearmArmed,
  );
}

function createEvent(
  memory: OperationalReversalMemory,
  input: OperationalReversalInput,
  zone: OperationalStructuralZone,
  prior: ReversalDirection,
  evidence: OperationalReversalEvidence,
  cfg: OperationalReversalClusterConfig,
): OperationalReversalEventMemory | undefined {
  const direction = opposite(prior);
  if (direction === 'NONE' || !evidence.structuralLocation) return undefined;

  const independentEvidenceCount = [
    evidence.overextension,
    evidence.momentumExhaustion,
    evidence.pricePressure,
  ].filter(Boolean).length;
  if (independentEvidenceCount < 2 || independentEvidenceCount < cfg.minInitialEvidenceScore) {
    return undefined;
  }

  const referenceLevels = getReferenceLevels(input, prior);
  if (!referenceLevels) return undefined;

  const env = environmentOf(input);
  const bufferAtr = invalidationBufferAtr(env, cfg);
  const invalidationBuffer = bufferAtr * env.atrAbsolute;
  // [REPARACIÓN 2026-12-02] Invalidación invertida junto con la zona: evento BEARISH en SOPORTE se
  // invalida al recuperar el soporte (+buffer); evento BULLISH en RESISTENCIA al perderse (-buffer).
  const invalidationLevel = zone.type === 'SUPPORT'
    ? zone.upper + invalidationBuffer
    : zone.lower - invalidationBuffer;
  const initialExtreme = direction === 'BEARISH' ? input.candle.low : input.candle.high;

  return {
    eventId: makeEventId(memory, input),
    zoneRef: zone.zoneRef,
    zoneType: zone.type,
    zoneLower: zone.lower,
    zoneUpper: zone.upper,
    timeframe: input.timeframe,
    direction,
    priorDirection: prior as Exclude<ReversalDirection, 'NONE'>,
    phase: 'DETECTED',
    outcome: 'UNRESOLVED',
    firstDetectedAt: input.candle.time,
    lastUpdatedAt: input.candle.time,
    lastSnapshotId: input.snapshotId,
    candlesTracked: 1,
    referenceClose: input.candle.close,
    previousClose: input.candle.close,
    favorableExtreme: initialExtreme,
    invalidationLevel,
    invalidationBuffer,
    confirmationThresholdAtr: regimeConfirmationThreshold(env, cfg),
    protectedLevel: referenceLevels.protectedLevel,
    referenceSwingLevel: referenceLevels.referenceSwingLevel,
    protectedBreakAt: undefined,
    rearmArmed: false,
    initialEvidence: cloneEvidence(evidence),
    latestEvidence: cloneEvidence(evidence),
    initialEnvironment: env,
    latestEnvironment: { ...env },
    evidenceHistory: [{
      timestamp: input.candle.time, snapshotId: input.snapshotId,
      evidence: cloneEvidence(evidence), close: input.candle.close,
      environment: { ...env },
    }],
    resolutionReason: 'Hipótesis M5 detectada; pendiente de ruptura y secuencia geométrica posterior.',
  };
}

function updateEvent(
  event: OperationalReversalEventMemory,
  input: OperationalReversalInput,
  evidence: OperationalReversalEvidence,
  cfg: OperationalReversalClusterConfig,
): void {
  if (event.lastSnapshotId === input.snapshotId) return;

  const c = input.candle;
  const env = environmentOf(input);
  event.candlesTracked += 1;
  event.lastUpdatedAt = c.time;
  event.lastSnapshotId = input.snapshotId;
  event.previousClose = c.close;
  event.latestEvidence = cloneEvidence(evidence);
  event.latestEnvironment = env;
  event.evidenceHistory.push({
    timestamp: c.time, snapshotId: input.snapshotId,
    evidence: cloneEvidence(evidence), close: c.close, environment: { ...env },
  });
  if (event.evidenceHistory.length > 25) {
    event.evidenceHistory.splice(1, event.evidenceHistory.length - 25);
  }

  if (event.direction === 'BEARISH') {
    event.favorableExtreme = Math.min(event.favorableExtreme, c.low);
  } else {
    event.favorableExtreme = Math.max(event.favorableExtreme, c.high);
  }

  const currentBuffer = invalidationBufferAtr(env, cfg) * env.atrAbsolute;
  event.invalidationBuffer = currentBuffer;
  event.invalidationLevel = event.zoneType === 'SUPPORT'
    ? event.zoneUpper + currentBuffer
    : event.zoneLower - currentBuffer;

  const zoneInvalidated = event.direction === 'BEARISH'
    ? c.close > event.invalidationLevel
    : c.close < event.invalidationLevel;
  if (zoneInvalidated) {
    event.phase = 'INVALIDATED';
    event.outcome = 'CONTINUATION';
    event.resolutionReason = 'Cierre M5 más allá del margen ATR de invalidación de la zona.';
    return;
  }

  if (typeof event.protectedLevel !== 'number' ||
      typeof event.referenceSwingLevel !== 'number') {
    event.phase = 'DEVELOPING';
    event.outcome = 'UNRESOLVED';
    event.resolutionReason = 'Evento legado sin referencia de swing protegido; no confirmable geométricamente.';
  } else {
    if (!event.protectedBreakAt && hasProtectedSwingBreak(event, input)) {
      event.protectedBreakAt = c.time;
      event.resolutionReason = 'Cierre M5 confirmado más allá del swing protegido; esperando estructura contraria posterior.';
    } else if (event.protectedBreakAt && hasProtectedSwingRecovery(event, input)) {
      event.phase = 'INVALIDATED';
      event.outcome = 'CONTINUATION';
      event.resolutionReason = 'Falsa ruptura: el precio M5 recuperó el swing protegido antes de formar estructura contraria.';
      return;
    }

    const progress = event.direction === 'BEARISH'
      ? (event.referenceClose - c.close) / env.atrAbsolute
      : (c.close - event.referenceClose) / env.atrAbsolute;
    const geometricSequence = hasGeometricReversalSequence(event, input);
    const enoughDisplacement = progress >= event.confirmationThresholdAtr;

    if (event.protectedBreakAt && geometricSequence && enoughDisplacement) {
      event.phase = 'CONFIRMED';
      event.outcome = 'REVERSAL_CONFIRMED';
      event.resolutionReason = event.direction === 'BEARISH'
        ? `Reversión bajista M5 confirmada: ruptura del HL protegido, LH y LL posteriores; avance ${progress.toFixed(3)} ATR.`
        : `Reversión alcista M5 confirmada: ruptura del LH protegido, HL y HH posteriores; avance ${progress.toFixed(3)} ATR.`;
      return;
    }

    const structuralProviderEvidence = evidence.structuralConfirmation;
    const hasDevelopment =
      !!event.protectedBreakAt || evidence.momentumExhaustion ||
      evidence.pricePressure || progress > 0 || structuralProviderEvidence;

    if (hasDevelopment) {
      event.phase = 'DEVELOPING';
      event.outcome = 'UNRESOLVED';
      if (event.protectedBreakAt && !geometricSequence) {
        event.resolutionReason = 'Swing protegido roto por cierre M5; falta la secuencia geométrica contraria confirmada.';
      } else if (geometricSequence && !enoughDisplacement) {
        event.resolutionReason = 'Secuencia geométrica contraria observada en M5; desplazamiento ATR aún insuficiente.';
      } else if (structuralProviderEvidence) {
        event.resolutionReason = 'CHOCH/BOS aporta evidencia auxiliar; no confirma sin ruptura protegida y secuencia geométrica.';
      } else if (!event.protectedBreakAt) {
        event.resolutionReason = 'Hipótesis M5 en seguimiento; el swing protegido permanece intacto.';
      }
    }
  }

  if (event.candlesTracked >= cfg.maxTrackingCandles) {
    event.phase = 'EXPIRED';
    event.outcome = 'FAILED_REVERSAL';
    event.resolutionReason = 'Horizonte máximo M5 alcanzado sin confirmación geométrica ni invalidación.';
  }
}

function toOutputEvent(event: OperationalReversalEventMemory): OperationalReversalClusterOutput['reversalEvent'] {
  return {
    eventId: event.eventId, direction: event.direction, phase: event.phase,
    outcome: event.outcome, zoneRef: event.zoneRef, zoneType: event.zoneType,
    zoneLower: event.zoneLower, zoneUpper: event.zoneUpper,
    firstDetectedAt: event.firstDetectedAt, lastUpdatedAt: event.lastUpdatedAt,
    candlesTracked: event.candlesTracked,
    invalidationLevel: event.invalidationLevel,
    invalidationBuffer: event.invalidationBuffer,
  };
}

// ============================================================================
// CLASE PRINCIPAL DEL CLÚSTER
// ============================================================================

export class OperationalReversalCluster {
  public static readonly ID = 'OPERATIONAL_REVERSAL_CLUSTER' as const;
  private readonly config: OperationalReversalClusterConfig;

  constructor(config: Partial<OperationalReversalClusterConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.validateConfig();
  }

  private validateConfig(): void {
    const c = this.config;
    const numeric = [
      c.baseInvalidationAtr, c.minInvalidationAtr, c.maxInvalidationAtr,
      c.volatilityInvalidationSensitivity, c.anomalyInvalidationIncrement,
      c.baseConfirmationAtr, c.trendingConfirmationIncrement,
      c.randomConfirmationIncrement, c.meanRevertingConfirmationReduction,
      c.minRegimeConfidence, c.minInitialEvidenceScore, c.minExtensionScore,
      c.minExhaustionScore, c.minRejectionScore, c.minConfirmationProgressAtr,
    ];
    const scoresInUnitInterval = [
      c.minRegimeConfidence, c.minExtensionScore, c.minExhaustionScore,
      c.minRejectionScore,
    ];
    if (
      !Number.isInteger(c.maxTrackingCandles) || c.maxTrackingCandles < 2 ||
      !Number.isInteger(c.maxResolvedEvents) || c.maxResolvedEvents < 1 ||
      !numeric.every(finite) ||
      c.minInvalidationAtr <= 0 ||
      c.maxInvalidationAtr < c.minInvalidationAtr ||
      c.baseInvalidationAtr < 0 ||
      c.volatilityInvalidationSensitivity < 0 ||
      c.anomalyInvalidationIncrement < 0 ||
      c.baseConfirmationAtr <= 0 ||
      c.trendingConfirmationIncrement < 0 ||
      c.randomConfirmationIncrement < 0 ||
      c.meanRevertingConfirmationReduction < 0 ||
      c.meanRevertingConfirmationReduction >= c.baseConfirmationAtr ||
      !Number.isInteger(c.minInitialEvidenceScore) ||
      c.minInitialEvidenceScore < 0 || c.minInitialEvidenceScore > 3 ||
      !scoresInUnitInterval.every(value => value >= 0 && value <= 1) ||
      c.minConfirmationProgressAtr <= 0
    ) {
      throw new Error('OPERATIONAL_REVERSAL_INVALID_CONFIG');
    }
  }

  public evaluate(
    input: OperationalReversalInput,
    currentMemory: OperationalReversalMemory,
  ): OperationalReversalClusterResult {
    validateInput(input);
    if (currentMemory.version !== 2) {
      throw new Error('OPERATIONAL_REVERSAL_MEMORY_VERSION_MISMATCH');
    }

    const memory = cloneMemory(currentMemory);
    const lastTimestamp = memory.lastTimestampByTimeframe?.[input.timeframe];

    if (memory.lastSnapshotByTimeframe[input.timeframe] === input.snapshotId) {
      const sameSnapshotEvents = [
        ...Object.values(memory.activeEvents),
        ...memory.resolvedEvents,
      ].filter(e => e.timeframe === input.timeframe && e.lastSnapshotId === input.snapshotId);
      const existing = sameSnapshotEvents.sort((a, b) => b.lastUpdatedAt - a.lastUpdatedAt)[0];
      const resolved = !!existing && ['CONFIRMED', 'INVALIDATED', 'EXPIRED'].includes(existing.phase);
      return this.buildResult(
        input, memory, existing, false, resolved,
        existing?.resolutionReason ?? 'Snapshot M5 ya procesado; no se actualizó la memoria.',
      );
    }

    if (lastTimestamp !== undefined && input.candle.time <= lastTimestamp) {
      throw new Error('OPERATIONAL_REVERSAL_NON_MONOTONIC_CLOSED_SNAPSHOT');
    }

    let selectedEvent: OperationalReversalEventMemory | undefined;
    const events = Object.entries(memory.activeEvents).filter(([, e]) => e.timeframe === input.timeframe);

    for (const [key, event] of events) {
      const matchingZone = findEquivalentZone(event, input.structuralZones, input.c1.atrAbsolute);
      const zone: OperationalStructuralZone = matchingZone ?? {
        zoneRef: event.zoneRef,
        type: event.zoneType,
        lower: event.zoneLower,
        upper: event.zoneUpper,
        status: 'INDETERMINATE',
        timeframe: event.timeframe,
      };
      const evidence = evaluateEvidence(
        input, zone, event.priorDirection, this.config, event.lastUpdatedAt,
      );
      updateEvent(event, input, evidence, this.config);

      if (['CONFIRMED', 'INVALIDATED', 'EXPIRED'].includes(event.phase)) {
        delete memory.activeEvents[key];
        const alreadyResolved = memory.resolvedEvents.some(e => e.eventId === event.eventId);
        if (!alreadyResolved) memory.resolvedEvents.push(cloneEvent(event));
      }
      if (!selectedEvent || event.lastUpdatedAt >= selectedEvent.lastUpdatedAt) {
        selectedEvent = event;
      }
    }

    updateResolvedRearmState(memory, input);

    const prior = priorDirection(input);
    const zone = selectZone(input, prior);
    let newEventDetected = false;

    if (zone) {
      const equivalentActive = Object.values(memory.activeEvents).some(event =>
        event.timeframe === input.timeframe &&
        zonesEquivalent(event, zone, input.c1.atrAbsolute),
      );
      const blockedByResolved = hasUnarmedResolvedZone(
        memory, zone, input.timeframe, input.c1.atrAbsolute,
      );
      if (!equivalentActive && !blockedByResolved) {
        const evidence = evaluateEvidence(
          input, zone, prior, this.config,
          input.candle.time - Math.max(1e-9, Math.abs(input.candle.time) * Number.EPSILON * 2),
        );
        const event = createEvent(memory, input, zone, prior, evidence, this.config);
        if (event) {
          memory.activeEvents[eventKey(input.timeframe, event.zoneRef)] = event;
          selectedEvent = event;
          newEventDetected = true;
          for (const resolved of memory.resolvedEvents) {
            if (zonesEquivalent(resolved, zone, input.c1.atrAbsolute)) {
              resolved.rearmArmed = false;
            }
          }
        }
      }
    }

    memory.resolvedEvents = this.config.maxResolvedEvents === 0
      ? []
      : memory.resolvedEvents.slice(-this.config.maxResolvedEvents);
    memory.lastSnapshotByTimeframe[input.timeframe] = input.snapshotId;
    memory.lastTimestampByTimeframe = {
      ...(memory.lastTimestampByTimeframe ?? {}),
      [input.timeframe]: input.candle.time,
    };

    const resolvedThisCycle = selectedEvent &&
      ['CONFIRMED', 'INVALIDATED', 'EXPIRED'].includes(selectedEvent.phase);
    const summary = selectedEvent?.resolutionReason ??
      (zone ? 'Zona S/R M5 elegible, pero evidencia inicial insuficiente o rearme pendiente.' :
        prior === 'NONE'
          ? 'NO_REVERSAL_DETECTED: no existe tendencia estructural M5 previa direccional.'
          : 'NO_REVERSAL_DETECTED: no hay interacción con zona S/R M5 coherente.');
    return this.buildResult(
      input, memory, selectedEvent, newEventDetected,
      !!resolvedThisCycle, summary,
    );
  }

  private buildResult(
    input: OperationalReversalInput,
    memory: OperationalReversalMemory,
    event: OperationalReversalEventMemory | undefined,
    newEventDetected: boolean,
    resolved: boolean,
    summary: string,
  ): OperationalReversalClusterResult {
    const active = !!event &&
      !['CONFIRMED', 'INVALIDATED', 'EXPIRED'].includes(event.phase);
    const output: OperationalReversalClusterOutput = {
      clusterId: OperationalReversalCluster.ID,
      snapshotId: input.snapshotId,
      timestamp: input.timestamp,
      timeframe: input.timeframe,
      reversalDetected: !!event,
      newEventDetected,
      eventActive: active,
      detectionStatus: !event ? 'NO_REVERSAL_DETECTED' :
        resolved ? 'REVERSAL_EVENT_RESOLVED' : 'REVERSAL_EVENT_ACTIVE',
      reversalEvent: event ? toOutputEvent(event) : NONE_EVENT,
      evidence: event ? cloneEvidence(event.latestEvidence) : NONE_EVIDENCE,
      environment: event ? { ...event.latestEnvironment } : environmentOf(input),
      evolution: {
        previousDirection: event?.priorDirection ?? 'NONE',
        currentDirection: event?.direction ?? 'NONE',
        reactionPersisting: active && !!event?.latestEvidence.pricePressure,
        contraryEvidence: !!event && event.phase === 'INVALIDATED',
        resolutionReason: summary,
      },
      evidenceSummary: summary,
    };
    return { output, nextMemory: memory };
  }
}

// ============================================================================
// ADAPTADOR ENCAPSULADO PARA EL ROUTER M5 (SIN FABRICACIÓN DE CEROS)
// ============================================================================

export interface OperationalReversalEvaluateContext {
  snapshotId: string;
  timestamp: number;
  candle: {
    open: number;
    high: number;
    low: number;
    close: number;
    time: number;
  } | null;
  atrAbsolute?: number | null;
  marketRegime?: unknown;
  trendReference: OperationalTrendClusterOutput | null | undefined;
}

/**
 * Transforma los eventos string emitidos por MarketStructureEngineV2
 * ('CHOCH_BULLISH' | 'CHOCH_BEARISH' | 'BOS_BULLISH' | 'BOS_BEARISH')
 * al contrato estructural con dirección y timestamp de confirmación en este ciclo.
 * El campo opcional `level` se omite al no venir informado por el motor.
 */
function parseStructuralEvents(
  raw: unknown,
  prefix: 'CHOCH' | 'BOS',
  confirmationTimestamp: number,
): Array<{ direction: ReversalDirection; timestamp: number; level?: number }> {
  if (!Array.isArray(raw)) return [];
  const result: Array<{ direction: ReversalDirection; timestamp: number }> = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const upper = entry.toUpperCase().trim();
    if (upper === `${prefix}_BULLISH`) {
      result.push({ direction: 'BULLISH', timestamp: confirmationTimestamp });
    } else if (upper === `${prefix}_BEARISH`) {
      result.push({ direction: 'BEARISH', timestamp: confirmationTimestamp });
    }
  }
  return result;
}

export function evaluateOperationalReversalCluster(
  clusterInstance: OperationalReversalCluster,
  predictions: Record<string, ModelPrediction>,
  context: OperationalReversalEvaluateContext,
  memory: OperationalReversalMemory,
): { output: OperationalReversalClusterOutput | null; nextMemory: OperationalReversalMemory } {
  if (
    !clusterInstance ||
    !isDict(predictions) ||
    !context ||
    typeof context.snapshotId !== 'string' ||
    context.snapshotId.trim().length === 0 ||
    !finite(context.timestamp) ||
    context.timestamp <= 0 ||
    !context.candle ||
    !context.trendReference ||
    context.trendReference.timeframe !== 'M5' ||
    context.trendReference.snapshot_id !== context.snapshotId
  ) {
    return { output: null, nextMemory: memory };
  }

  const c = context.candle;
  if (
    !finite(c.open) || !finite(c.high) || !finite(c.low) || !finite(c.close) ||
    !finite(c.time) || c.time !== context.timestamp ||
    c.low <= 0 || c.open <= 0 || c.close <= 0 || c.high < c.low
  ) {
    return { output: null, nextMemory: memory };
  }

  const geomMeta = predictions['math_basic_geometry_v1']?.metadata;
  const srMeta = predictions['math_basic_sr_v2']?.metadata;
  const msMeta = predictions['math_basic_market_structure_v2']?.metadata;
  const miMeta = predictions['math_momentum_inertia_v1']?.metadata;
  const zsMeta = predictions['math_basic_zscore_v1']?.metadata;
  const bbMeta = predictions['math_basic_bollinger_v1']?.metadata;
  const efMeta = predictions['math_basic_efficiency_v1']?.metadata;
  const kmMeta = predictions['math_kalman_trend_v2']?.metadata;
  const garchMeta = predictions['math_garch_volatility']?.metadata;
  const ofiMeta = predictions['math_orderflow_imbalance']?.metadata;

  if (
    !isDict(geomMeta) || !isDict(srMeta) || !isDict(msMeta) || !isDict(miMeta) ||
    !isDict(zsMeta) || !isDict(bbMeta) || !isDict(efMeta) || !isDict(kmMeta) ||
    !isDict(garchMeta) || !isDict(ofiMeta)
  ) {
    return { output: null, nextMemory: memory };
  }

  // [FIX M5-3] Cero fabricación `?? 0`: todos los números requeridos deben ser finitos reales.
  const requiredNumbers = [
    geomMeta.current_atr,
    miMeta.inertia_strength_score,
    miMeta.velocity_pips_per_bar,
    miMeta.quality_checks?.max_pullback_pct,
    zsMeta.z_price,
    zsMeta.z_atr,
    bbMeta.percent_b,
    bbMeta.mean_reversion_pressure_score,
    efMeta.efficiency_ratio,
    efMeta.directional_consistency_score,
    efMeta.trend_quality_index,
    kmMeta.velocity,
    kmMeta.acceleration,
    garchMeta.volatility,
    garchMeta.volatility_forecast,
    ofiMeta.imbalance,
  ];
  if (
    !requiredNumbers.every(finite) ||
    typeof miMeta.is_quality_impulse !== 'boolean' ||
    typeof miMeta.is_degraded !== 'boolean' ||
    typeof ofiMeta.exhaustion_flag !== 'boolean' ||
    typeof ofiMeta.accumulation_flag !== 'boolean' ||
    typeof ofiMeta.distribution_flag !== 'boolean'
  ) {
    return { output: null, nextMemory: memory };
  }

  const garchForecast = Number(garchMeta.volatility_forecast);
  if (garchForecast <= 0) {
    return { output: null, nextMemory: memory };
  }
  const atrRatio = Number(garchMeta.volatility) / garchForecast;
  if (!finite(atrRatio) || atrRatio < 0) {
    return { output: null, nextMemory: memory };
  }

  const atrAbs = finite(context.atrAbsolute) && context.atrAbsolute > 0
    ? context.atrAbsolute
    : Number(geomMeta.current_atr);
  if (!finite(atrAbs) || atrAbs <= 0) {
    return { output: null, nextMemory: memory };
  }

  // [Issue E + Gap M + Gap K — 2026-11-27]
  // Sin fabricación de 'TRANSITION': TemporalOrganizer_Capa40 declara marketRegime?: string.
  // Si falta o llega un valor desconocido, se aborta honestamente en lugar de inventar régimen.
  // Si en runtime aparecen abortos frecuentes por ausencia de marketRegime, debe corregirse
  // la emisión en TemporalOrganizer_Capa40 antes de considerar un fallback.
  const rawRegime = context.marketRegime;
  if (
    typeof rawRegime !== 'string' ||
    (rawRegime !== 'TRENDING' && rawRegime !== 'MEAN_REVERTING' &&
     rawRegime !== 'RANDOM' && rawRegime !== 'TRANSITION')
  ) {
    return { output: null, nextMemory: memory };
  }
  const marketRegime: ReversalMarketRegime = rawRegime;

  const rawSrLevels: any[] = [
    ...(Array.isArray(srMeta.support_levels) ? srMeta.support_levels : []),
    ...(Array.isArray(srMeta.resistance_levels) ? srMeta.resistance_levels : []),
  ];
  const structuralZones: OperationalStructuralZone[] = [];
  for (const lvl of rawSrLevels) {
    if (
      !isDict(lvl) ||
      typeof lvl.level_ref !== 'string' || lvl.level_ref.length === 0 ||
      (lvl.type !== 'SUPPORT' && lvl.type !== 'RESISTANCE') ||
      !finite(lvl.zone_low) || !finite(lvl.zone_high) || lvl.zone_low > lvl.zone_high ||
      !['ACTIVE', 'TESTED', 'BROKEN', 'INDETERMINATE'].includes(lvl.status)
    ) {
      continue;
    }
    const rawTs = finite(lvl.last_interaction_timestamp)
      ? lvl.last_interaction_timestamp
      : (finite(lvl.last_pivot_timestamp) ? lvl.last_pivot_timestamp : undefined);
    structuralZones.push({
      zoneRef: lvl.level_ref,
      type: lvl.type,
      lower: lvl.zone_low,
      upper: lvl.zone_high,
      status: lvl.status,
      timeframe: 'M5',
      sourceTimestamp: rawTs !== undefined && rawTs <= c.time ? rawTs : undefined,
    });
  }

  const sweepsRecent: any[] = Array.isArray(msMeta.sweeps_recent) ? msMeta.sweeps_recent : [];

  // [GAP I — 2026-11-27] Diff de eventos estructurales vs ciclo anterior.
  // MarketStructureEngineV2 emite CHOCH/BOS como strings sin timestamp mientras
  // persista el quiebre sin nuevo swing confirmado; solo pasan los recién aparecidos.
  const currentChoch = Array.isArray(msMeta.CHOCH_events)
    ? [...new Set(
        (msMeta.CHOCH_events as unknown[])
          .filter((e): e is string => typeof e === 'string')
          .map(e => e.toUpperCase().trim()),
      )]
    : [];
  const currentBos = Array.isArray(msMeta.BOS_events)
    ? [...new Set(
        (msMeta.BOS_events as unknown[])
          .filter((e): e is string => typeof e === 'string')
          .map(e => e.toUpperCase().trim()),
      )]
    : [];

  const prevStructural = memory.lastStructuralEventsByTimeframe?.['M5'] ?? { choch: [], bos: [] };
  const newChoch = currentChoch.filter(e => !prevStructural.choch.includes(e));
  const newBos = currentBos.filter(e => !prevStructural.bos.includes(e));

  const workingMemory: OperationalReversalMemory = {
    ...memory,
    lastStructuralEventsByTimeframe: {
      ...(memory.lastStructuralEventsByTimeframe ?? {}),
      M5: { choch: currentChoch, bos: currentBos },
    },
  };

  const inertiaScore = Number(miMeta.inertia_strength_score);
  const impulseDirection: ReversalDirection =
    inertiaScore === 0 || typeof miMeta.is_bullish_leg !== 'boolean'
      ? 'NONE'
      : (miMeta.is_bullish_leg ? 'BULLISH' : 'BEARISH');

  const input: OperationalReversalInput = {
    snapshotId: context.snapshotId,
    timestamp: context.timestamp,
    timeframe: 'M5',
    candle: c,
    geometry: {
      snapshotId: context.snapshotId,
      timeframe: 'M5',
      output: geomMeta as OperationalPureGeometryOutput,
    },
    trendReference: {
      snapshot_id: context.trendReference.snapshot_id,
      timeframe: context.trendReference.timeframe,
      trend_direction: context.trendReference.trend_direction,
      geometry_history: {
        last_protected_floor: context.trendReference.geometry_history.last_protected_floor,
        last_protected_ceiling: context.trendReference.geometry_history.last_protected_ceiling,
      },
    },
    c1: {
      atrAbsolute: atrAbs,
      // [Issue A.1 — 2026-11-27] Proxy adimensional de expansión/compresión de volatilidad
      // derivado de GARCH (volatility / volatility_forecast), NO ATR_actual / ATR_medio literal.
      // Valor > 1 = volatilidad expandiéndose; < 1 = comprimiéndose.
      atrRatio,
      volatilityZ: Number(zsMeta.z_atr),
      // [Issue A.2 — 2026-11-27] Coherente con EXTREME_VOLATILITY de GARCHModel.ts (L218).
      volatilityAnomaly: Number(zsMeta.z_atr) > 2.0,
      marketRegime,
      // TemporalOrganizer_Capa40 no emite confianza de régimen.
      // 0.0 se usa como sentinel conservador para no activar ajustes por confianza no medida.
      marketRegimeConfidence: 0.0,
      // [Issue C + Gap J — 2026-11-27] Proxies de presión/mecha de velas (Forex OTC).
      // NO miden flujo institucional real ni volumen de order book.
      // Tanto math_orderflow_imbalance como math_garch_volatility ya son obligatorios
      // en clústeres previos de OPERACION, por lo que no añaden fragilidad operativa.
      isVolumeConfirmation: Math.abs(Number(ofiMeta.imbalance)) > 0.3,
      churnDetected: Boolean(ofiMeta.exhaustion_flag),
      isVolumeDivergence: Boolean(ofiMeta.accumulation_flag || ofiMeta.distribution_flag),
    },
    structuralZones,
    marketStructure: {
      chochEvents: parseStructuralEvents(newChoch, 'CHOCH', context.timestamp),
      bosEvents: parseStructuralEvents(newBos, 'BOS', context.timestamp),
      sweepHigh: sweepsRecent.some((s) => s?.type === 'SWEEP_HIGH'),
      sweepLow: sweepsRecent.some((s) => s?.type === 'SWEEP_LOW'),
    },
    momentumInertia: {
      impulseDirection,
      inertiaStrengthScore: inertiaScore,
      velocityPipsPerBar: Number(miMeta.velocity_pips_per_bar),
      maxPullbackPct: Number(miMeta.quality_checks.max_pullback_pct),
      isQualityImpulse: Boolean(miMeta.is_quality_impulse),
      // [FIX M5-1] Lee is_degraded real de MomentumInertiaEngineV1, no !is_quality_impulse.
      isDegraded: Boolean(miMeta.is_degraded),
    },
    zscore: {
      zPrice: Number(zsMeta.z_price),
      zAtr: Number(zsMeta.z_atr),
    },
    bollinger: {
      percentB: Number(bbMeta.percent_b),
      meanReversionPressureScore: Number(bbMeta.mean_reversion_pressure_score),
    },
    efficiency: {
      efficiencyRatio: Number(efMeta.efficiency_ratio),
      directionalConsistencyScore: Number(efMeta.directional_consistency_score),
      trendQualityIndex: Number(efMeta.trend_quality_index),
    },
    kalman: {
      velocity: Number(kmMeta.velocity),
      acceleration: Number(kmMeta.acceleration),
    },
  };

  try {
    const result = clusterInstance.evaluate(input, workingMemory);
    return { output: result.output, nextMemory: result.nextMemory };
  } catch (err) {
    console.warn('[C4] OperationalReversalCluster omitido en este ciclo:', err);
    return { output: null, nextMemory: memory };
  }
}
