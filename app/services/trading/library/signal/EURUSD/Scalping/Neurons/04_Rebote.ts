/**
 * 04_Rebote.ts — CAPA 6 — NEXUS EUR/USD — M5
 *
 * Neurona autónoma de rebote y continuación de tendencia.
 *
 * RESPONSABILIDAD EXCLUSIVA
 * -------------------------
 * Consume los eventos REJECTION_SUPPORT y REJECTION_RESISTANCE entregados
 * por EventMemoryEngine dentro de event_memory. Evalúa si la reacción del
 * precio en ese nivel continúa la tendencia existente y si la continuación
 * tiene condiciones suficientes para una entrada.
 *
 * DIRECCIONES DEL FENÓMENO
 * -----------------------
 * - REJECTION_SUPPORT + contexto alcista + continuación alcista -> BUY.
 * - REJECTION_RESISTANCE + contexto bajista + continuación bajista -> SELL.
 *
 * INDEPENDENCIA
 * -------------
 * - Su activación procede exclusivamente de los rechazos registrados por Pipeline.
 * - No recibe salidas ni autorizaciones de otras neuronas.
 * - No interpreta eventos estructurales ajenos a REJECTION_SUPPORT / RESISTANCE.
 * - No crea ni calcula un contador de rebotes. Consume los MarketEvent que
 *   realmente entrega EventMemoryEngine.
 *
 * EVIDENCIA DE EVENT MEMORY
 * -------------------------
 * EventMemoryEngine entrega MarketEvent con event_id, event_type, price_level,
 * direction, bars_ago, status, strength, volume_ratio, zone_boundaries,
 * resolution y candle_time. El snapshot no entrega un contador acumulado de
 * toques/rechazos. La neurona conserva esos campos tal como llegan y no
 * inventa un conteo.
 *
 * SEGUIMIENTO
 * -----------
 * bars_ago es la edad real del evento en velas M5 cerradas. La ventana de
 * evaluación permite el evento de origen y hasta dos cierres posteriores.
 * No se mantiene una segunda cuenta de rebotes ni una memoria paralela de
 * eventos. Solo se conserva la identidad de eventos que ya produjeron entrada
 * para impedir repetir la misma operación.
 *
 * FUENTES DE ANÁLISIS
 * ------------------
 * - Event Memory: identidad y evidencia del rechazo en soporte/resistencia.
 * - Trend: contexto H1/M15/M5 y dirección de la tendencia que se pretende
 *   continuar. M5 es el contexto operativo.
 * - Structure: comportamiento del nivel y geometría disponible.
 * - Direction: contexto direccional de apoyo; no es una compuerta autónoma.
 * - Trigger: impulso M5 confirmado, fuerza, velocidad, eficiencia,
 *   continuación y agotamiento.
 * - Execution: READY / WAIT y calidad de ejecución.
 * - Risk: entorno y estado de riesgo.
 * - Liquidity: se conserva como contexto informativo; no se convierte en
 *   evidencia institucional ni en un veto independiente.
 *
 * Síncrona. Sin await. No altera EventMemoryEngine, C4, C5 ni otras neuronas.
 */

// ============================================================================
// CONTRATO DE SALIDA
// ============================================================================

export type ReboteVerdict =
  | 'REBOTE_CONTINUACION'
  | 'EN_VIGILANCIA'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO';

export type WaitingFor =
  | 'PRICE_DEPARTURE'
  | 'M5_TREND_ALIGNMENT'
  | 'TRIGGER_CONFIRMATION'
  | 'TRIGGER_TIMING'
  | 'EXECUTION_READINESS'
  | 'MICROSTRUCTURE_CLEAN';

export type NotApplicableReason =
  | 'NO_REBOUND_EVENT'
  | 'REBOUND_EVENT_STALE'
  | 'REBOUND_EVENT_INVALIDATED'
  | 'EVENT_ALREADY_HANDLED'
  | 'M15_TREND_AGAINST'
  | 'LEVEL_BROKEN'
  /** @deprecated Conservado por compatibilidad; 04 ya no veta por Risk. */
  | 'HOSTILE_ENVIRONMENT'
  | 'MISSING_CRITICAL_METADATA';

export interface Check {
  id: string;
  /** null = informativo/no evaluable; no equivale a false. */
  passed: boolean | null;
  value: unknown;
  threshold: unknown;
  source: string;
}

export type WallContext = 'H1' | 'M15' | 'M5';

export interface NeuronaReboteOutput {
  neuron_id: '04_rebote';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: ReboteVerdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'REBOUND_CONTINUATION';
    why: string;
    reference_price: number;
    level: {
      side: 'SOPORTE' | 'RESISTENCIA';
      price: number;
      zone_lower: number;
      zone_upper: number;
    };
    event: {
      event_id: string;
      event_type: 'REJECTION_SUPPORT' | 'REJECTION_RESISTANCE';
      direction: 'BULLISH' | 'BEARISH';
      status: 'ACTIVE' | 'CONFIRMED' | 'WEAKENED';
      resolution: 'PENDING' | 'REJECTED';
      bars_ago: number;
      candle_time: number;
      strength: number;
      volume_ratio: number;
      zone_boundaries: { high: number; low: number };
      displacement_atr: number;
    };
    context: {
      trend_direction: 'ALCISTA' | 'BAJISTA';
      h1_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_trend_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      direction_orchestrator: 'ALIGNED' | 'DIVERGENT' | 'NEUTRAL' | 'UNAVAILABLE';
      structure_level_behavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
      trend_state: string | null;
      trend_stability: number | null;
      trend_exhaustion_risk: string | null;
    };
    audit: {
      sr_rejection_signal: number | null;
      impulse_side: string;
      is_impulse_ready: boolean;
      entry_force_score: number | null;
      execution_speed: number | null;
      efficiency_ratio: number | null;
      continuation_capacity: number | null;
      exhaustion_detected: boolean | null;
      execution_timing_score: number;
      microstructure: {
        fakeout_probability: number;
        liquidity_trap_risk: number;
        manipulation_risk: number;
        absorption_detected: number | null;
      };
      execution: {
        execution_viability: 'READY' | 'WAIT';
        execution_force: number;
        execution_speed: number;
        execution_volatility_quality: number;
        execution_noise_level: number;
        explosion_probability: number;
        explosion_direction: string;
        execution_quality: number;
        execution_continuity: number;
        execution_confidence: number;
        execution_conflict: number;
      };
      risk: {
        environment_state: string;
        risk_state: string;
        market_quality: number | null;
        market_noise: number | null;
        opportunity_score: number | null;
      };
      direction: {
        dominant_direction: string | null;
        m15_direction: string | null;
        consensus_strength_score: number | null;
      };
      liquidity: Record<string, unknown> | null;
    };
    k2_references: {
      /** Borde opuesto de la zona; su pérdida invalida el rebote. */
      invalidation_price: number;
      limiting_wall_context: WallContext | null;
      free_space_pips: number | null;
    };
  };
  waiting_for: WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: NotApplicableReason | null;
  checks: Check[];
  warnings: string[];
}

// ============================================================================
// ENTRADA Y CONFIGURACIÓN
// ============================================================================

/**
 * Paquete de datos para 04. event_memory es el snapshot que TradingPipeline
 * adjunta a orchestratorResults antes de enviar el contexto a Capa 6.
 * El contrato no contiene entradas de otras neuronas: el evento propio llega
 * directamente en event_memory.
 */
export interface ReboteInput {
  event_memory: unknown;
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  risk_state: unknown;
  execution_state: unknown;
  direction_state?: unknown;
  liquidity_state?: unknown;
  /** OHLC de la última vela cerrada, adjuntado por TradingPipeline. */
  price_data?: unknown;
  pair?: string;
  style?: string;
  snapshotId?: string;
}

export interface ReboteConfig {
  /** Edad máxima del rechazo: evento y hasta dos velas M5 posteriores. */
  maxEventAgeCandles: number;
  minTimingScore: number;
  /** Riesgos de microestructura deben ser estrictamente inferiores. */
  maxMicrostructureRisk: number;
}

export const DEFAULT_CONFIG: Readonly<ReboteConfig> = Object.freeze({
  maxEventAgeCandles: 2,
  minTimingScore: 0.45,
  maxMicrostructureRisk: 0.6,
});

// ============================================================================
// UTILIDADES
// ============================================================================

type Rec = Record<string, unknown>;
type TrendDir = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
type EventDir = 'BULLISH' | 'BEARISH';
type ReboundEventType = 'REJECTION_SUPPORT' | 'REJECTION_RESISTANCE';

const DIRS = ['ALCISTA', 'BAJISTA', 'LATERAL'] as const;
const ACTIVE_EVENT_STATUSES = ['ACTIVE', 'CONFIRMED', 'WEAKENED'] as const;
const DEAD_EVENT_STATUSES = ['EXPIRED', 'INVALIDATED'] as const;
const REBOUND_TYPES = ['REJECTION_SUPPORT', 'REJECTION_RESISTANCE'] as const;

const isRec = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const fin = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

class Trace {
  readonly checks: Check[] = [];
  readonly warnings: string[] = [];

  add(
    id: string,
    passed: boolean | null,
    value: unknown,
    threshold: unknown,
    source: string,
  ): void {
    this.checks.push({ id, passed, value, threshold, source });
  }

  warn(value: string): void {
    if (!this.warnings.includes(value)) this.warnings.push(value);
  }
}

function notApplicable(
  trace: Trace,
  reason: NotApplicableReason,
  verdict: ReboteVerdict = 'SIN_EVENTO',
): NeuronaReboteOutput {
  return {
    neuron_id: '04_rebote',
    status: 'NOT_APPLICABLE',
    verdict,
    entry: null,
    waiting_for: [],
    seeking_direction: null,
    not_applicable_reason: reason,
    checks: trace.checks,
    warnings: trace.warnings,
  };
}

function seeking(
  trace: Trace,
  waiting: WaitingFor[],
  direction: 'BUY' | 'SELL',
): NeuronaReboteOutput {
  return {
    neuron_id: '04_rebote',
    status: 'SEEKING_ENTRY',
    verdict: 'EN_VIGILANCIA',
    entry: null,
    waiting_for: [...new Set(waiting)],
    seeking_direction: direction,
    not_applicable_reason: null,
    checks: trace.checks,
    warnings: trace.warnings,
  };
}

function missing(trace: Trace, field: string): NeuronaReboteOutput {
  trace.add('DATA_MINIMUM', false, field, 'presente y válido', field);
  return notApplicable(trace, 'MISSING_CRITICAL_METADATA');
}

function relationTo(expected: TrendDir, actual: TrendDir): 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION' {
  if (actual === 'LATERAL') return 'SIN_DIRECCION';
  return expected === actual ? 'A_FAVOR' : 'CONTRA';
}

// ============================================================================
// EVENT MEMORY — LECTURA DEL CONTRATO REAL EventMemoryTypes.ts
// ============================================================================

interface ReboundEventRead {
  eventId: string;
  eventType: ReboundEventType;
  direction: EventDir;
  priceLevel: number;
  barsAgo: number;
  status: 'ACTIVE' | 'CONFIRMED' | 'WEAKENED';
  strength: number;
  volumeRatio: number;
  zoneHigh: number;
  zoneLow: number;
  resolution: 'PENDING' | 'REJECTED';
  candleTime: number;
}

function readReboundEvent(value: unknown): ReboundEventRead | null {
  if (!isRec(value)) return null;
  if (!oneOf(REBOUND_TYPES, value.event_type)) return null;
  if (!oneOf(['BULLISH', 'BEARISH'] as const, value.direction)) return null;
  if (!oneOf(ACTIVE_EVENT_STATUSES, value.status)) return null;
  if (value.resolution !== 'PENDING' && value.resolution !== 'REJECTED') return null;
  if (
    !fin(value.price_level) || value.price_level <= 0 ||
    !fin(value.bars_ago) || !Number.isInteger(value.bars_ago) || value.bars_ago < 0 ||
    !fin(value.strength) || !fin(value.volume_ratio) ||
    !fin(value.candle_time) || value.candle_time <= 0 ||
    !isRec(value.zone_boundaries) ||
    !fin(value.zone_boundaries.high) || !fin(value.zone_boundaries.low) ||
    value.zone_boundaries.high < value.zone_boundaries.low
  ) {
    return null;
  }

  const coherent =
    (value.event_type === 'REJECTION_SUPPORT' && value.direction === 'BULLISH') ||
    (value.event_type === 'REJECTION_RESISTANCE' && value.direction === 'BEARISH');
  if (!coherent) return null;

  const eventId = typeof value.event_id === 'string' && value.event_id.trim().length > 0
    ? value.event_id
    : null;
  if (!eventId) return null;

  return {
    eventId,
    eventType: value.event_type,
    direction: value.direction,
    priceLevel: value.price_level,
    barsAgo: value.bars_ago,
    status: value.status,
    strength: clamp01(value.strength),
    volumeRatio: value.volume_ratio,
    zoneHigh: value.zone_boundaries.high,
    zoneLow: value.zone_boundaries.low,
    resolution: value.resolution,
    candleTime: value.candle_time,
  };
}

function eventIsDead(value: unknown): boolean {
  return isRec(value) && (
    oneOf(DEAD_EVENT_STATUSES, value.status) ||
    value.resolution === 'BROKEN' ||
    value.resolution === 'CHOP'
  );
}

// ============================================================================
// MEMORIA DE DEDUPLICACIÓN — NO CUENTA REBOTES
// ============================================================================

const MAX_CLOSED_EVENT_IDS = 80;
const closedEventIds = new Set<string>();

/** Limpia únicamente la deduplicación de entradas (útil en ciclo de vida/pruebas). */
export function resetReboteMemory(): void {
  closedEventIds.clear();
}

function markEventHandled(eventId: string): void {
  closedEventIds.add(eventId);
  while (closedEventIds.size > MAX_CLOSED_EVENT_IDS) {
    const oldest = closedEventIds.values().next().value as string | undefined;
    if (!oldest) break;
    closedEventIds.delete(oldest);
  }
}

// ============================================================================
// LECTURA DE CONTEXTO M5 / M15 / H1
// ============================================================================

interface TrendContextRead {
  h1: TrendDir;
  m15: TrendDir;
  m5: TrendDir;
  price: number;
  atr: number;
  trendStateLabel: string | null;
  trendStability: number | null;
  trendExhaustion: string | null;
}

function readTrendContext(value: unknown): TrendContextRead | null {
  if (!isRec(value)) return null;
  const h1 = value.macro_h1;
  const m15 = value.tactical_m15;
  const m5 = value.operational_m5;
  if (!isRec(h1) || !oneOf(DIRS, h1.macro_trend_direction)) return null;
  if (!isRec(m15) || !oneOf(DIRS, m15.trend_direction)) return null;
  if (
    !isRec(m5) ||
    !oneOf(DIRS, m5.trend_direction) ||
    !fin(m5.current_price) || m5.current_price <= 0 ||
    !fin(m5.current_atr) || m5.current_atr <= 0
  ) return null;

  return {
    h1: h1.macro_trend_direction,
    m15: m15.trend_direction,
    m5: m5.trend_direction,
    price: m5.current_price,
    atr: m5.current_atr,
    trendStateLabel: typeof value.trend_state === 'string' ? value.trend_state : null,
    trendStability: fin(value.trend_stability) ? value.trend_stability : null,
    trendExhaustion: typeof value.trend_exhaustion_risk === 'string'
      ? value.trend_exhaustion_risk
      : null,
  };
}

function readDirectionContext(value: unknown): {
  dominant: string | null;
  m15: string | null;
  consensus: number | null;
  alignment: 'ALIGNED' | 'DIVERGENT' | 'NEUTRAL' | 'UNAVAILABLE';
} {
  if (!isRec(value)) {
    return { dominant: null, m15: null, consensus: null, alignment: 'UNAVAILABLE' };
  }
  const dominant = typeof value.dominant_direction === 'string' ? value.dominant_direction : null;
  const m15 = typeof value.m15_direction === 'string' ? value.m15_direction : null;
  const consensus = fin(value.consensus_strength_score) ? value.consensus_strength_score : null;

  if (dominant === null) {
    return { dominant, m15, consensus, alignment: 'UNAVAILABLE' };
  }
  const normalized = dominant.toUpperCase();
  const aligned = normalized === 'BULLISH' || normalized === 'ALCISTA'
    ? true
    : normalized === 'BEARISH' || normalized === 'BAJISTA'
      ? false
      : null;
  return {
    dominant,
    m15,
    consensus,
    alignment: aligned === null ? 'NEUTRAL' : aligned ? 'ALIGNED' : 'DIVERGENT',
  };
}

// ============================================================================
// STRUCTURE — NIVEL / RECHAZO / ESPACIO GEOMÉTRICO
// ============================================================================

interface StructureRead {
  levelBehavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
  rejectionSignal: number | null;
  supportTouches: number | null;
  resistanceTouches: number | null;
  freeSpace: number | null;
  limitingWall: WallContext | null;
}

function firstRecord(...values: unknown[]): Rec | null {
  for (const value of values) if (isRec(value)) return value;
  return null;
}

function readStructure(
  value: unknown,
  direction: 'BUY' | 'SELL',
  eventLevel: number,
  atr: number,
): StructureRead {
  if (!isRec(value)) {
    return {
      levelBehavior: null,
      rejectionSignal: null,
      supportTouches: null,
      resistanceTouches: null,
      freeSpace: null,
      limitingWall: null,
    };
  }

  const containers = [
    isRec(value.geometry) ? value.geometry : null,
    isRec(value.operational) ? value.operational : null,
    value,
  ].filter((item): item is Rec => item !== null);
  const firstValue = (field: string): unknown => {
    for (const container of containers) {
      const candidate = container[field];
      if (candidate !== undefined && candidate !== null) return candidate;
    }
    return null;
  };

  const rawBehavior = firstValue('sr_level_behavior');
  const levelBehavior = oneOf(['HOLD', 'BREAK', 'FAKE_BREAK'] as const, rawBehavior)
    ? rawBehavior
    : null;
  const rawRejection = firstValue('sr_rejection_signal');
  const rejectionSignal = fin(rawRejection) ? rawRejection : null;

  const tagged = containers
    .map((container) => container.tagged_levels)
    .find((candidate) => Array.isArray(candidate)) as unknown[] | undefined;
  const matchingLevels = (tagged ?? []).filter((item) => {
    if (!isRec(item) || !fin(item.price)) return false;
    const expectedType = direction === 'BUY' ? 'SUPPORT' : 'RESISTANCE';
    return item.type === expectedType && Math.abs(item.price - eventLevel) <= 0.3 * atr;
  });
  const matchingTouchValues = matchingLevels
    .filter((item): item is Rec => isRec(item) && fin(item.touches) && item.touches >= 0)
    .map((item) => item.touches as number);
  const matchingTouches = matchingTouchValues.length > 0 ? Math.max(...matchingTouchValues) : null;
  const supportTouches = direction === 'BUY' ? matchingTouches : null;
  const resistanceTouches = direction === 'SELL' ? matchingTouches : null;

  const side = direction === 'BUY' ? 'upside' : 'downside';
  const contexts: Array<[WallContext, Rec | null, string]> = [
    ['H1', isRec(value.macro) ? value.macro : null, `macro_${side}_structural_space_pips`],
    ['M15', isRec(value.tactical) ? value.tactical : null, `tactical_${side}_structural_space_pips`],
    ['M5', isRec(value.operational) ? value.operational : null, `operational_${side}_structural_space_pips`],
  ];
  let freeSpace: number | null = null;
  let limitingWall: WallContext | null = null;
  for (const [wall, ctx, field] of contexts) {
    const candidate = ctx?.[field];
    if (fin(candidate) && candidate >= 0 && (freeSpace === null || candidate < freeSpace)) {
      freeSpace = candidate;
      limitingWall = wall;
    }
  }

  // Contrato físico de StructureOrchestrator: geometry.bullish_path /
  // bearish_path contienen el delta al siguiente muro en pips.
  if (freeSpace === null) {
    const geometry = isRec(value.geometry) ? value.geometry : null;
    const path = geometry?.[direction === 'BUY' ? 'bullish_path' : 'bearish_path'];
    if (isRec(path) && fin(path.delta_gap_next_wall_pips) && path.delta_gap_next_wall_pips >= 0) {
      freeSpace = path.delta_gap_next_wall_pips;
      limitingWall = 'M5';
    }
  }

  return {
    levelBehavior,
    rejectionSignal,
    supportTouches,
    resistanceTouches,
    freeSpace,
    limitingWall,
  };
}

// ============================================================================
// TRIGGER / MICROESTRUCTURA / EJECUCIÓN / RIESGO
// ============================================================================

interface TriggerRead {
  impulse: Rec;
  entryPrecision: Rec;
  microstructure: Rec;
  expectedImpulseSide: 'BULL' | 'BEAR';
  expectedMicroDirection: 'ALCISTA' | 'BAJISTA';
  triggerReady: boolean;
  timing: number;
  microRisks: {
    fakeout: number;
    liquidityTrap: number;
    manipulation: number;
  };
}

function readTrigger(value: unknown, side: 'BUY' | 'SELL'): TriggerRead | null {
  if (!isRec(value) || typeof value.snapshotId !== 'string' || value.snapshotId.trim().length === 0) return null;
  const impulse = value.impulse;
  const entryPrecision = value.entryPrecision;
  const microstructure = value.microstructure;
  if (!isRec(impulse) || typeof impulse.is_impulse_ready !== 'boolean' || typeof impulse.impulse_side !== 'string') return null;
  if (!isRec(entryPrecision) || !fin(entryPrecision.execution_timing_score)) return null;
  if (
    !isRec(microstructure) ||
    !fin(microstructure.fakeout_probability) ||
    !fin(microstructure.liquidity_trap_risk) ||
    !fin(microstructure.manipulation_risk)
  ) return null;

  const expectedImpulseSide = side === 'BUY' ? 'BULL' : 'BEAR';
  const expectedMicroDirection = side === 'BUY' ? 'ALCISTA' : 'BAJISTA';
  const microTriggerData = isRec(impulse.trigger_data) ? impulse.trigger_data : null;
  const nestedDirection = microTriggerData?.micro_direction;
  const nestedConfirmed = microTriggerData?.is_trigger_confirmed;
  const nestedConflicts =
    (typeof nestedDirection === 'string' && nestedDirection !== expectedMicroDirection) ||
    (nestedConfirmed === false);
  const triggerReady =
    impulse.is_impulse_ready === true &&
    impulse.impulse_side === expectedImpulseSide &&
    impulse.exhaustion_detected !== true &&
    !nestedConflicts;

  return {
    impulse,
    entryPrecision,
    microstructure,
    expectedImpulseSide,
    expectedMicroDirection,
    triggerReady,
    timing: entryPrecision.execution_timing_score,
    microRisks: {
      fakeout: microstructure.fakeout_probability,
      liquidityTrap: microstructure.liquidity_trap_risk,
      manipulation: microstructure.manipulation_risk,
    },
  };
}

function readExecution(value: unknown): {
  viability: 'READY' | 'WAIT';
  force: number;
  speed: number;
  volatilityQuality: number;
  noise: number;
  explosionProbability: number;
  explosionDirection: string;
  quality: number;
  continuity: number;
  confidence: number;
  conflict: number;
} | null {
  if (!isRec(value) || !oneOf(['READY', 'WAIT'] as const, value.execution_viability)) return null;
  const numericFields = [
    value.execution_force,
    value.execution_speed,
    value.execution_volatility_quality,
    value.execution_noise_level,
    value.explosion_probability,
    value.execution_continuity,
    value.execution_quality,
    value.execution_confidence,
    value.execution_conflict,
  ];
  if (!numericFields.every(fin) || typeof value.explosion_direction !== 'string') return null;
  return {
    viability: value.execution_viability,
    force: value.execution_force as number,
    speed: value.execution_speed as number,
    volatilityQuality: value.execution_volatility_quality as number,
    noise: value.execution_noise_level as number,
    explosionProbability: value.explosion_probability as number,
    explosionDirection: value.explosion_direction,
    quality: value.execution_quality as number,
    continuity: value.execution_continuity as number,
    confidence: value.execution_confidence as number,
    conflict: value.execution_conflict as number,
  };
}

function readRisk(value: unknown): {
  environment: string;
  state: string;
  tradeability: string | null;
  marketQuality: number | null;
  marketNoise: number | null;
  opportunity: number | null;
} | null {
  if (!isRec(value) || typeof value.environment_state !== 'string' || typeof value.risk_state !== 'string') return null;
  return {
    environment: value.environment_state,
    state: value.risk_state,
    tradeability: typeof value.tradeability === 'string' ? value.tradeability : null,
    marketQuality: fin(value.market_quality) ? value.market_quality : null,
    marketNoise: fin(value.market_noise) ? value.market_noise : null,
    opportunity: fin(value.opportunity_score) ? value.opportunity_score : null,
  };
}

function readLiquidity(value: unknown): Record<string, unknown> | null {
  if (!isRec(value)) return null;
  // Copia superficial para auditoría; no interpreta proxies como volumen institucional.
  const result: Record<string, unknown> = {};
  for (const key of [
    'liquidity_state',
    'liquidity_bias',
    'liquidity_pressure',
    'liquidity_balance',
    'absorption_probability',
    'liquidity_trap_probability',
    'fakeout_probability',
    'liquidity_confidence',
  ]) {
    if (Object.prototype.hasOwnProperty.call(value, key)) result[key] = value[key];
  }
  return result;
}

// ============================================================================
// NEURONA
// ============================================================================

export function evaluateRebote(
  input: ReboteInput,
  configOverrides: Partial<ReboteConfig> = {},
): NeuronaReboteOutput {
  const cfg: ReboteConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const trace = new Trace();
  const safe = input ?? ({} as ReboteInput);

  // ── 1. FUENTES MÍNIMAS ──────────────────────────────────────────────────
  if (!isRec(safe.event_memory)) return missing(trace, 'event_memory');
  const memory = safe.event_memory;
  if (!Array.isArray(memory.events) || !fin(memory.updated_at) || memory.updated_at <= 0) {
    return missing(trace, 'event_memory.events / event_memory.updated_at');
  }
  if (typeof memory.pair !== 'string' || typeof memory.style !== 'string') {
    return missing(trace, 'event_memory.pair / event_memory.style');
  }
  if (!oneOf(['SCALPING', 'INTRADAY'] as const, memory.style)) {
    return missing(trace, 'event_memory.style (SCALPING | INTRADAY)');
  }
  if (safe.pair && safe.pair !== memory.pair) return missing(trace, 'event_memory.pair no coincide con el par activo');
  if (safe.style && safe.style !== memory.style) return missing(trace, 'event_memory.style no coincide con el estilo activo');

  const trend = readTrendContext(safe.trend_state);
  if (!trend) return missing(trace, 'trend_state.macro_h1 / tactical_m15 / operational_m5');
  if (!isRec(safe.structure_state)) return missing(trace, 'structure_state');
  if (!isRec(safe.trigger_state)) return missing(trace, 'trigger_state');
  if (!isRec(safe.risk_state)) return missing(trace, 'risk_state');

  const risk = readRisk(safe.risk_state);
  if (!risk) return missing(trace, 'risk_state.environment_state / risk_state');

  const triggerSnapshotId = typeof safe.trigger_state.snapshotId === 'string'
    ? safe.trigger_state.snapshotId
    : null;
  const structureSnapshotId = typeof safe.structure_state.snapshotId === 'string'
    ? safe.structure_state.snapshotId
    : null;
  const snapshotId = safe.snapshotId ?? triggerSnapshotId;
  if (
    !triggerSnapshotId || triggerSnapshotId.trim().length === 0 ||
    !structureSnapshotId || structureSnapshotId.trim().length === 0 ||
    structureSnapshotId !== triggerSnapshotId ||
    (typeof snapshotId === 'string' && snapshotId !== triggerSnapshotId)
  ) {
    trace.add(
      'SNAPSHOT_TICK_CONSISTENT',
      false,
      { structure: structureSnapshotId, trigger: triggerSnapshotId, input: safe.snapshotId ?? null },
      'mismo snapshotId M5, no vacío',
      '*.snapshotId',
    );
    trace.warn('SNAPSHOT_MISMATCH_TICK');
    return notApplicable(trace, 'MISSING_CRITICAL_METADATA');
  }
  trace.add(
    'SNAPSHOT_TICK_CONSISTENT',
    true,
    { structure: structureSnapshotId, trigger: triggerSnapshotId },
    'mismo snapshotId M5, no vacío',
    '*.snapshotId',
  );

  // EventMemory no tiene snapshotId; su timestamp se coteja con la vela si
  // TradingPipeline incluyó price_data.time. No se fabrica una identidad.
  if (isRec(safe.price_data) && fin(safe.price_data.time) && safe.price_data.time > 0) {
    const timeMatches = safe.price_data.time === memory.updated_at;
    trace.add('EVENT_MEMORY_CANDLE_TIME', timeMatches, {
      event_memory_updated_at: memory.updated_at,
      price_data_time: safe.price_data.time,
    }, 'mismo timestamp de vela cerrada', 'event_memory.updated_at / price_data.time');
    if (!timeMatches) {
      trace.warn('EVENT_MEMORY_CANDLE_TIME_MISMATCH');
      return notApplicable(trace, 'MISSING_CRITICAL_METADATA');
    }
  } else {
    trace.add('EVENT_MEMORY_CANDLE_TIME', null, memory.updated_at, 'cotejo opcional si price_data.time existe', 'event_memory.updated_at');
  }

  trace.add('DATA_MINIMUM', true, 'event_memory + Trend + Structure + Trigger + Risk', 'presentes y válidos', 'Capa 5 / EventMemoryEngine');

  // ── 2. LOCALIZAR EL EVENTO PROPIO DE 04 ────────────────────────────────
  const allEvents = memory.events as unknown[];
  const rawReboundEvents = allEvents.filter((item) => isRec(item) && oneOf(REBOUND_TYPES, item.event_type));
  const malformedCount = rawReboundEvents.filter((item) => readReboundEvent(item) === null && !eventIsDead(item)).length;
  if (malformedCount > 0) {
    trace.warn('REBOUND_EVENT_METADATA_MALFORMED');
  }

  const parsedEvents = rawReboundEvents
    .map(readReboundEvent)
    .filter((event): event is ReboundEventRead => event !== null);
  const liveEvents = parsedEvents
    .filter((event) => event.barsAgo <= cfg.maxEventAgeCandles)
    .sort((a, b) => a.barsAgo - b.barsAgo || b.candleTime - a.candleTime || b.strength - a.strength);

  trace.add(
    'PIPELINE_REBOUND_EVENTS',
    liveEvents.length > 0,
    {
      matching_events: rawReboundEvents.length,
      usable_recent_events: liveEvents.length,
      event_memory_records: allEvents.length,
      max_age_candles: cfg.maxEventAgeCandles,
    },
    'REJECTION_SUPPORT / REJECTION_RESISTANCE, estado vivo, edad ≤ ventana',
    'event_memory.events',
  );

  if (liveEvents.length === 0) {
    const newestRelevant = [...rawReboundEvents]
      .filter((event) => isRec(event))
      .sort((a, b) => {
        const at = fin((a as Rec).candle_time) ? (a as Rec).candle_time as number : 0;
        const bt = fin((b as Rec).candle_time) ? (b as Rec).candle_time as number : 0;
        return bt - at;
      })[0];
    if (newestRelevant && isRec(newestRelevant) && eventIsDead(newestRelevant)) {
      const broken = newestRelevant.status === 'INVALIDATED' || newestRelevant.resolution === 'BROKEN';
      trace.add('REBOUND_EVENT_LIFECYCLE', false, {
        status: newestRelevant.status ?? null,
        resolution: newestRelevant.resolution ?? null,
      }, 'evento activo y no roto', 'event_memory.events[]');
      return notApplicable(trace, broken ? 'REBOUND_EVENT_INVALIDATED' : 'REBOUND_EVENT_STALE', 'SIN_RESOLUCION');
    }
    if (newestRelevant && isRec(newestRelevant) && fin(newestRelevant.bars_ago) && newestRelevant.bars_ago > cfg.maxEventAgeCandles) {
      trace.add('REBOUND_EVENT_FRESHNESS', false, newestRelevant.bars_ago, `≤ ${cfg.maxEventAgeCandles} velas M5 cerradas`, 'event_memory.events[].bars_ago');
      return notApplicable(trace, 'REBOUND_EVENT_STALE', 'SIN_RESOLUCION');
    }
    if (rawReboundEvents.length > 0 && malformedCount > 0) {
      return missing(trace, 'event_memory.events[] (evento de rechazo inválido)');
    }
    return notApplicable(trace, 'NO_REBOUND_EVENT', 'SIN_EVENTO');
  }

  // Solo se permite evaluar el rebote que continúa la tendencia M5 vigente.
  // No se consulta una segunda estrategia para escogerlo.
  const expectedTrendByM5: TrendDir | null = trend.m5 === 'LATERAL' ? null : trend.m5;
  const candidate = expectedTrendByM5 === 'ALCISTA'
    ? liveEvents.find((event) => event.eventType === 'REJECTION_SUPPORT' && event.direction === 'BULLISH')
    : expectedTrendByM5 === 'BAJISTA'
      ? liveEvents.find((event) => event.eventType === 'REJECTION_RESISTANCE' && event.direction === 'BEARISH')
      : undefined;

  if (!candidate) {
    const direction = liveEvents[0].eventType === 'REJECTION_SUPPORT' ? 'BUY' : 'SELL';
    trace.add(
      'M5_TREND_ALIGNMENT',
      false,
      { m5_trend: trend.m5, candidate_events: liveEvents.map((event) => event.eventType) },
      'REJECTION_SUPPORT con M5 ALCISTA o REJECTION_RESISTANCE con M5 BAJISTA',
      'trend_state.operational_m5.trend_direction / event_memory.events[].event_type',
    );
    if (trend.m5 === 'LATERAL') return seeking(trace, ['M5_TREND_ALIGNMENT'], direction);
    return notApplicable(trace, 'NO_REBOUND_EVENT', 'SIN_EVENTO');
  }

  const event = candidate;
  const side: 'BUY' | 'SELL' = event.eventType === 'REJECTION_SUPPORT' ? 'BUY' : 'SELL';
  const trendDirection: 'ALCISTA' | 'BAJISTA' = side === 'BUY' ? 'ALCISTA' : 'BAJISTA';
  const levelSide = side === 'BUY' ? 'SOPORTE' : 'RESISTENCIA';

  if (closedEventIds.has(event.eventId)) {
    trace.add('EVENT_ALREADY_HANDLED', false, event.eventId, 'event_id sin entrada previa', 'memoria de deduplicación 04');
    return notApplicable(trace, 'EVENT_ALREADY_HANDLED', 'SIN_EVENTO');
  }

  trace.add('REBOUND_EVENT_COHERENCE', true, {
    event_type: event.eventType,
    direction: event.direction,
    level: event.priceLevel,
    zone: { high: event.zoneHigh, low: event.zoneLow },
  }, 'support=BULLISH→BUY; resistance=BEARISH→SELL', 'event_memory.events[]');
  trace.add('REBOUND_EVENT_AGE', true, event.barsAgo, `≤ ${cfg.maxEventAgeCandles} velas M5 cerradas`, 'event_memory.events[].bars_ago');
  trace.add('REBOUND_EVENT_STATUS', true, { status: event.status, resolution: event.resolution }, 'ACTIVE / CONFIRMED / WEAKENED, no roto ni expirado', 'event_memory.events[]');

  // ── 3. RIESGO GENERAL (informativo; sin veto técnico) ──────────────────
  const hostile =
    risk.environment === 'hostile' ||
    ['TOXIC_VOLATILITY', 'SYSTEMIC_BLOCK', 'SYSTEMIC_RISK_ELEVATED'].includes(risk.state) ||
    risk.tradeability === 'NO';
  trace.add('RISK_ENVIRONMENT', null, {
    environment_state: risk.environment,
    risk_state: risk.state,
    tradeability: risk.tradeability,
  }, 'informativo; Risk no veta la evaluación técnica', 'risk_state');
  if (hostile) trace.warn('RISK_ENVIRONMENT_HOSTILE');

  // ── 4. CONTEXTO DE TENDENCIA ───────────────────────────────────────────
  const m15Aligned = trend.m15 === trendDirection || trend.m15 === 'LATERAL';
  trace.add('M15_TREND_ALIGNMENT', m15Aligned, {
    expected: trendDirection,
    m15_trend: trend.m15,
  }, `${trendDirection} o LATERAL como contexto táctico`, 'trend_state.tactical_m15.trend_direction');
  if (!m15Aligned) return notApplicable(trace, 'M15_TREND_AGAINST', 'SIN_EVENTO');

  const m5Aligned = trend.m5 === trendDirection;
  trace.add('M5_TREND_ALIGNMENT', m5Aligned, {
    expected: trendDirection,
    m5_trend: trend.m5,
  }, trendDirection, 'trend_state.operational_m5.trend_direction');

  const h1Relation = relationTo(trendDirection, trend.h1);
  const m15Relation = relationTo(trendDirection, trend.m15);
  trace.add('H1_TREND_CONTEXT', null, { direction: trend.h1, relation: h1Relation }, 'informativo; no es un veto autónomo', 'trend_state.macro_h1.macro_trend_direction');

  const directionContext = readDirectionContext(safe.direction_state);
  trace.add('DIRECTION_CONTEXT', null, {
    dominant_direction: directionContext.dominant,
    m15_direction: directionContext.m15,
    consensus_strength_score: directionContext.consensus,
    relation: directionContext.alignment,
  }, 'contexto direccional informativo; la neurona no delega su decisión', 'direction_state');
  if (directionContext.alignment === 'UNAVAILABLE') trace.warn('DIRECTION_CONTEXT_UNAVAILABLE');
  else if (directionContext.alignment === 'DIVERGENT') trace.warn('DIRECTION_CONTEXT_DIVERGENT');

  // ── 5. COMPORTAMIENTO REAL DEL NIVEL Y DESPLAZAMIENTO ───────────────────
  const structure = readStructure(safe.structure_state, side, event.priceLevel, trend.atr);
  const structureLevelOk = structure.levelBehavior === null
    ? null
    : structure.levelBehavior !== 'BREAK';
  trace.add('STRUCTURE_LEVEL_BEHAVIOR', structureLevelOk, {
    sr_level_behavior: structure.levelBehavior,
    sr_rejection_signal: structure.rejectionSignal,
    matching_support_touches: structure.supportTouches,
    matching_resistance_touches: structure.resistanceTouches,
  }, 'el nivel no debe estar en BREAK; los campos ausentes permanecen desconocidos', 'structure_state.geometry / tagged_levels');
  if (structure.levelBehavior === 'BREAK') {
    return notApplicable(trace, 'LEVEL_BROKEN', 'SIN_RESOLUCION');
  }
  if (structure.levelBehavior === null) trace.warn('STRUCTURE_LEVEL_BEHAVIOR_UNAVAILABLE');
  if (structure.rejectionSignal === null) trace.warn('STRUCTURE_REJECTION_SIGNAL_UNAVAILABLE');

  const rawPrice = isRec(safe.price_data) && fin(safe.price_data.close)
    ? safe.price_data.close
    : trend.price;
  const signedDisplacement = side === 'BUY'
    ? rawPrice - event.priceLevel
    : event.priceLevel - rawPrice;
  const displacementAtr = signedDisplacement / trend.atr;
  const priceDeparted = signedDisplacement > 0;
  trace.add('PRICE_DEPARTURE_FROM_LEVEL', priceDeparted, {
    current_price: rawPrice,
    price_level: event.priceLevel,
    displacement_atr: Number(displacementAtr.toFixed(4)),
  }, side === 'BUY' ? 'close > support price_level' : 'close < resistance price_level', 'price_data.close / trend_state.operational_m5.current_price / event_memory.events[].price_level');

  const waiting: WaitingFor[] = [];
  if (!priceDeparted) waiting.push('PRICE_DEPARTURE');
  if (!m5Aligned) waiting.push('M5_TREND_ALIGNMENT');

  // ── 6. TRIGGER — confirmación del impulso M5 del rebote ────────────────
  const trigger = readTrigger(safe.trigger_state, side);
  if (!trigger) return missing(trace, 'trigger_state.impulse / entryPrecision / microstructure');

  trace.add('TRIGGER_IMPULSE', trigger.triggerReady, {
    is_impulse_ready: trigger.impulse.is_impulse_ready,
    impulse_side: trigger.impulse.impulse_side,
    expected_impulse_side: trigger.expectedImpulseSide,
    micro_direction: isRec(trigger.impulse.trigger_data) ? trigger.impulse.trigger_data.micro_direction ?? null : null,
    micro_trigger_confirmed: isRec(trigger.impulse.trigger_data) ? trigger.impulse.trigger_data.is_trigger_confirmed ?? null : null,
    entry_force_score: fin(trigger.impulse.entry_force_score) ? trigger.impulse.entry_force_score : null,
    execution_speed: fin(trigger.impulse.execution_speed) ? trigger.impulse.execution_speed : null,
    efficiency_ratio: fin(trigger.impulse.efficiency_ratio) ? trigger.impulse.efficiency_ratio : null,
    continuation_capacity: fin(trigger.impulse.continuation_capacity) ? trigger.impulse.continuation_capacity : null,
    exhaustion_detected: trigger.impulse.exhaustion_detected ?? null,
  }, `is_impulse_ready=true, impulse_side=${trigger.expectedImpulseSide}, sin agotamiento ni contradicción micro`, 'trigger_state.impulse');
  if (!trigger.triggerReady) waiting.push('TRIGGER_CONFIRMATION');

  const timingOk = trigger.timing >= cfg.minTimingScore;
  trace.add('TRIGGER_TIMING', timingOk, trigger.timing, `≥ ${cfg.minTimingScore}`, 'trigger_state.entryPrecision.execution_timing_score');
  if (!timingOk) waiting.push('TRIGGER_TIMING');

  const microOk = Object.values(trigger.microRisks).every((riskValue) => riskValue < cfg.maxMicrostructureRisk);
  trace.add('MICROSTRUCTURE_CLEAN', microOk, trigger.microRisks, `todos < ${cfg.maxMicrostructureRisk}`, 'trigger_state.microstructure');
  if (!microOk) waiting.push('MICROSTRUCTURE_CLEAN');

  // ── 7. EJECUCIÓN — READY / WAIT según el contrato real de C5 ────────────
  const execution = readExecution(safe.execution_state);
  if (!execution) return missing(trace, 'execution_state (contrato ExecutionOrchestrator incompleto)');
  const executionReady = execution.viability === 'READY';
  trace.add('EXECUTION_VIABILITY', executionReady, {
    execution_viability: execution.viability,
    execution_force: execution.force,
    execution_speed: execution.speed,
    execution_volatility_quality: execution.volatilityQuality,
    execution_noise_level: execution.noise,
    explosion_probability: execution.explosionProbability,
    explosion_direction: execution.explosionDirection,
    execution_quality: execution.quality,
    execution_continuity: execution.continuity,
    execution_confidence: execution.confidence,
    execution_conflict: execution.conflict,
  }, 'READY', 'execution_state');
  if (!executionReady) waiting.push('EXECUTION_READINESS');

  // ── 8. LIQUIDITY — solo contexto auditable, no veto institucional ──────
  const liquidity = readLiquidity(safe.liquidity_state);
  trace.add('LIQUIDITY_CONTEXT', null, liquidity, 'informativo; no se interpreta proxy como volumen institucional', 'liquidity_state');
  if (liquidity === null) trace.warn('LIQUIDITY_CONTEXT_UNAVAILABLE');

  if (waiting.length > 0) {
    return seeking(trace, waiting, side);
  }

  // ── ENTRY_FOUND ────────────────────────────────────────────────────────
  const invalidationPrice = side === 'BUY' ? event.zoneLow : event.zoneHigh;
  const spaceText = structure.freeSpace === null
    ? 'espacio estructural no disponible'
    : `espacio geométrico disponible ${structure.freeSpace} pips`;
  const why =
    `EventMemory registró ${event.eventType} en ${levelSide.toLowerCase()} ${event.priceLevel}. ` +
    `El precio ${rawPrice} se desplazó ${Number(displacementAtr.toFixed(3))} ATR a favor de la tendencia ${trendDirection.toLowerCase()}; ` +
    `M5 está alineado, Trigger confirma ${trigger.expectedImpulseSide}, Execution ${execution.viability ?? 'no informado'} y Risk ${risk.state}. ` +
    `${spaceText}.`;

  const output: NeuronaReboteOutput = {
    neuron_id: '04_rebote',
    status: 'ENTRY_FOUND',
    verdict: 'REBOTE_CONTINUACION',
    entry: {
      direction: side,
      motivo: 'REBOUND_CONTINUATION',
      why,
      reference_price: rawPrice,
      level: {
        side: levelSide,
        price: event.priceLevel,
        zone_lower: event.zoneLow,
        zone_upper: event.zoneHigh,
      },
      event: {
        event_id: event.eventId,
        event_type: event.eventType,
        direction: event.direction,
        status: event.status,
        resolution: event.resolution,
        bars_ago: event.barsAgo,
        candle_time: event.candleTime,
        strength: event.strength,
        volume_ratio: event.volumeRatio,
        zone_boundaries: { high: event.zoneHigh, low: event.zoneLow },
        displacement_atr: Number(displacementAtr.toFixed(4)),
      },
      context: {
        trend_direction: trendDirection,
        h1_relation: h1Relation,
        m15_trend_relation: m15Relation,
        direction_orchestrator: directionContext.alignment,
        structure_level_behavior: structure.levelBehavior,
        trend_state: trend.trendStateLabel,
        trend_stability: trend.trendStability,
        trend_exhaustion_risk: trend.trendExhaustion,
      },
      audit: {
        sr_rejection_signal: structure.rejectionSignal,
        impulse_side: String(trigger.impulse.impulse_side),
        is_impulse_ready: trigger.impulse.is_impulse_ready === true,
        entry_force_score: fin(trigger.impulse.entry_force_score) ? trigger.impulse.entry_force_score : null,
        execution_speed: fin(trigger.impulse.execution_speed) ? trigger.impulse.execution_speed : null,
        efficiency_ratio: fin(trigger.impulse.efficiency_ratio) ? trigger.impulse.efficiency_ratio : null,
        continuation_capacity: fin(trigger.impulse.continuation_capacity) ? trigger.impulse.continuation_capacity : null,
        exhaustion_detected: typeof trigger.impulse.exhaustion_detected === 'boolean' ? trigger.impulse.exhaustion_detected : null,
        execution_timing_score: trigger.timing,
        microstructure: {
          fakeout_probability: trigger.microRisks.fakeout,
          liquidity_trap_risk: trigger.microRisks.liquidityTrap,
          manipulation_risk: trigger.microRisks.manipulation,
          absorption_detected: fin(trigger.microstructure.absorption_detected) ? trigger.microstructure.absorption_detected : null,
        },
        execution: {
          execution_viability: execution.viability,
          execution_force: execution.force,
          execution_speed: execution.speed,
          execution_volatility_quality: execution.volatilityQuality,
          execution_noise_level: execution.noise,
          explosion_probability: execution.explosionProbability,
          explosion_direction: execution.explosionDirection,
          execution_quality: execution.quality,
          execution_continuity: execution.continuity,
          execution_confidence: execution.confidence,
          execution_conflict: execution.conflict,
        },
        risk: {
          environment_state: risk.environment,
          risk_state: risk.state,
          market_quality: risk.marketQuality,
          market_noise: risk.marketNoise,
          opportunity_score: risk.opportunity,
        },
        direction: {
          dominant_direction: directionContext.dominant,
          m15_direction: directionContext.m15,
          consensus_strength_score: directionContext.consensus,
        },
        liquidity,
      },
      k2_references: {
        invalidation_price: invalidationPrice,
        limiting_wall_context: structure.limitingWall,
        free_space_pips: structure.freeSpace,
      },
    },
    waiting_for: [],
    seeking_direction: null,
    not_applicable_reason: null,
    checks: trace.checks,
    warnings: trace.warnings,
  };

  markEventHandled(event.eventId);
  return output;
}

export default evaluateRebote;
