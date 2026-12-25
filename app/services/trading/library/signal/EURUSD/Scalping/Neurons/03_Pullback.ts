/**
 * 03_Pullback.ts — CAPA 6 — NEXUS EUR/USD (scalping M5, 4–15 pips)
 *
 * Neurona de estrategia: PULLBACK / RETROCESO EN TENDENCIA M5.
 * No recalcula impulsos, pivotes, profundidad, zonas S/R ni nivel protegido:
 * consume lo que detectaron TacticalPullbackCluster (M15) y
 * OperationalPullbackCluster (M5) a través de PullbackOrchestrator, valida
 * muros/riesgo/gatillo y propone BUY/SELL en dirección de `trend_direction`.
 *
 * PRINCIPIOS
 *   - M5 manda (`pullback_state.operational`): H1 y M15 en LATERAL o en contra
 *     NUNCA vetan a M5; solo informan contexto y entregan muros en
 *     StructureOrchestrator.
 *   - Los clústeres entregan `trend_direction` y `pullback_direction`: la
 *     entrada siempre va a favor de `trend_direction` (ALCISTA → BUY,
 *     BAJISTA → SELL), con invalidación en `protected_level.price` (HL/LH).
 *   - Decide por `pullback_event.phase` (no por `event_active`), ya que
 *     COMPLETED / INVALIDATED / EXPIRED salen como pulso de un ciclo en M5.
 *   - Memoria RAM temporal de oportunidad (máximo 2 nuevas velas M5 cerradas):
 *     solo retiene un evento `COMPLETED` que dejó de emitir el clúster mientras
 *     esperaba confirmación de entrada (gatillo/microestructura),
 *     validando siempre riesgo, muros y `current_price` vs nivel protegido.
 *   - Sin votos ni pesos; compuertas ordenadas; síncrona, sin await.
 */

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA
// ═══════════════════════════════════════════════════════════════════════

export type PullbackVerdict =
  | 'PULLBACK_COMPLETADO'
  | 'PULLBACK_EN_ZONA'
  | 'PULLBACK_EN_DESARROLLO'
  | 'PULLBACK_FALLIDO'
  | 'PULLBACK_EXPIRADO'
  | 'SIN_PULLBACK'
  | 'SOLO_M15_ESPERANDO_M5';

export type WaitingFor =
  | 'M5_REACTION'
  | 'PULLBACK_REACTION_OR_COMPLETION'
  | 'PULLBACK_THESIS'
  | 'DIRECTION_ALIGNMENT'
  | 'TRIGGER_CONFIRMATION'
  | 'TRIGGER_TIMING'
  | 'MICROSTRUCTURE_CLEAN';

export type NotApplicableReason =
  | 'NO_PULLBACK_EVENT'
  | 'PULLBACK_FAILED'
  | 'PULLBACK_FADED'
  | 'PROTECTED_LEVEL_BROKEN'
  | 'CHOCH_AGAINST_TREND'
  | 'M15_TREND_AGAINST'
  | 'M15_REVERSAL_AGAINST'
  | 'EVENT_STALE'
  /** @deprecated Conservado por compatibilidad; 03 ya no veta por Risk. */
  | 'HOSTILE_ENVIRONMENT'
  | 'NO_SPACE_FOR_SCALP'
  | 'MISSING_CRITICAL_METADATA';

export interface Check {
  id: string;
  /** null = no evaluado o no verificable por falta de dato. */
  passed: boolean | null;
  value: unknown;
  threshold: unknown;
  /** orquestador.campo */
  source: string;
}

export type WallContext = 'H1' | 'M15' | 'M5';

export interface NeuronaPullbackOutput {
  neuron_id: '03_pullback';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: PullbackVerdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'PULLBACK_COMPLETED' | 'PULLBACK_AT_DESTINATION';
    why: string;
    reference_price: number;
    zone: null | {
      side: 'SOPORTE' | 'RESISTENCIA';
      lower: number;
      upper: number;
      price: number;
      interaction: string;
    };
    event: {
      event_id: string;
      phase: string;
      completed: boolean;
      candles_tracked: number;
      first_detected_at: number;
      retracement: {
        current_extreme_price: number;
        depth_pips: number;
        depth_atr: number;
        depth_percent_of_impulse: number;
      };
      evidence: {
        continuation_rebreak: boolean;
        destination_rejection: boolean;
        protected_level_intact: boolean;
        choch_against_trend: boolean;
        bos_with_trend: boolean;
      };
    };
    context: {
      h1_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_trend_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_event_relation: 'MISMA_DIRECCION' | 'OPUESTA' | 'SIN_EVENTO' | 'SIN_DATO';
      relation_label: string | null;
    };
    audit: {
      entry_quality_score: number | null;
      efficiency_ratio: number | null;
      kalman_velocity: number | null;
      inertia_strength_score: number | null;
      is_quality_impulse: boolean | null;
    };
    k2_references: {
      invalidation_price: number;
      limiting_wall_context: WallContext | null;
      free_space_pips: number | null;
      pullback_ratio: number;
    };
  };
  waiting_for: WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: NotApplicableReason | null;
  checks: Check[];
  warnings: string[];
}

// ═══════════════════════════════════════════════════════════════════════
// ENTRADA Y CONFIGURACIÓN
// ═══════════════════════════════════════════════════════════════════════

export interface PullbackNeuronInput {
  pullback_state: unknown;
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  risk_state: unknown;
  direction_state?: unknown;
  reversion_state?: unknown;
}

export interface PullbackNeuronConfig {
  minTimingScore: number;
  /** fakeout, trampa de liquidez y manipulación deben ser menores. */
  maxMicrostructureRisk: number;
  /** Edad máxima (velas M5) para entrada temprana en AT_DESTINATION. */
  maxEventAgeCandlesEarly: number;
}

export const DEFAULT_CONFIG: Readonly<PullbackNeuronConfig> = Object.freeze({
  minTimingScore: 0.45,
  maxMicrostructureRisk: 0.6,
  maxEventAgeCandlesEarly: 8,
});

// ═══════════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

const DIRS = ['ALCISTA', 'BAJISTA', 'LATERAL'] as const;
const EVENT_TREND_DIRS = ['ALCISTA', 'BAJISTA'] as const;
const ENVIRONMENTS = ['clean', 'noisy', 'hostile'] as const;
const RISK_STATES = [
  'NORMAL',
  'SYSTEMIC_RISK_ELEVATED',
  'TOXIC_VOLATILITY',
  'CHAOTIC_NOISE',
  'HIGH_DRAWDOWN_RISK',
  'HIGH_OPPORTUNITY',
  'DEGRADED_ENVIRONMENT',
] as const;
const PHASES = [
  'NONE',
  'PENDING',
  'DETECTED',
  'DEVELOPING',
  'AT_DESTINATION',
  'COMPLETED',
  'INVALIDATED',
  'EXPIRED',
] as const;
const ALIVE_OR_RESOLVED_PHASES: readonly string[] = [
  'PENDING',
  'DETECTED',
  'DEVELOPING',
  'AT_DESTINATION',
  'COMPLETED',
];

type Dir = (typeof DIRS)[number];
type EventTrendDir = (typeof EVENT_TREND_DIRS)[number];
type Phase = (typeof PHASES)[number];

const isRec = (v: unknown): v is Rec =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

class Trace {
  readonly checks: Check[] = [];
  readonly warnings: string[] = [];
  add(id: string, passed: boolean | null, value: unknown, threshold: unknown, source: string): void {
    this.checks.push({ id, passed, value, threshold, source });
  }
  warn(w: string): void {
    if (!this.warnings.includes(w)) this.warnings.push(w);
  }
}

function notApplicable(
  t: Trace,
  reason: NotApplicableReason,
  verdict: PullbackVerdict,
): NeuronaPullbackOutput {
  return {
    neuron_id: '03_pullback',
    status: 'NOT_APPLICABLE',
    verdict,
    entry: null,
    waiting_for: [],
    seeking_direction: null,
    not_applicable_reason: reason,
    checks: t.checks,
    warnings: t.warnings,
  };
}

function seeking(
  t: Trace,
  waiting: WaitingFor[],
  direction: 'BUY' | 'SELL',
  verdict: PullbackVerdict,
): NeuronaPullbackOutput {
  return {
    neuron_id: '03_pullback',
    status: 'SEEKING_ENTRY',
    verdict,
    entry: null,
    waiting_for: waiting,
    seeking_direction: direction,
    not_applicable_reason: null,
    checks: t.checks,
    warnings: t.warnings,
  };
}

const missing = (t: Trace, what: string): NeuronaPullbackOutput => {
  t.add('DATA_MINIMUM', false, what, 'presente y válido', what);
  return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_PULLBACK');
};

// ═══════════════════════════════════════════════════════════════════════
// LECTURA VALIDADA DEL EVENTO Y MEMORIA POST-COMPLETED
// ═══════════════════════════════════════════════════════════════════════

interface PullbackEventRead {
  exists: boolean;
  eventId: string;
  phase: Phase;
  noEventReason: string | null;
  trendDirection: EventTrendDir | null;
  pullbackDirection: EventTrendDir | null;
  candlesTracked: number;
  firstDetectedAt: number;
  retracement: {
    currentExtremePrice: number;
    depthPips: number;
    depthAtr: number;
    depthPercentOfImpulse: number;
  };
  destination: {
    identified: boolean;
    type: 'SUPPORT' | 'RESISTANCE' | 'NONE';
    lower: number | null;
    upper: number | null;
    price: number | null;
    interaction: string;
  };
  protectedLevel: {
    type: 'HL' | 'LH';
    price: number;
    status: 'INTACT' | 'BROKEN';
  } | null;
  evidence: {
    continuationRebreak: boolean;
    destinationRejection: boolean;
    protectedLevelIntact: boolean;
    chochAgainstTrend: boolean;
    bosWithTrend: boolean;
    efficiencyRatio: number | null;
    kalmanVelocity: number | null;
    inertiaStrengthScore: number | null;
    isQualityImpulse: boolean | null;
  };
}

interface CompletedMemoryEntry {
  eventId: string;
  event: Rec;
  lastSnapshotId: string;
  remainingCandles: number;
  heldCandles: number;
}

const MAX_MEMORY_CANDLES = 2;
let completedMemory: CompletedMemoryEntry | null = null;
let closedCompleted: { eventId: string; snapshotId: string } | null = null;

/** Limpia la memoria RAM de oportunidad post-COMPLETED (uso en ciclo de vida y pruebas). */
export function resetPullbackOpportunityMemory(): void {
  completedMemory = null;
  closedCompleted = null;
}

function advanceCompletedMemory(snapshotId: string): boolean {
  const memory = completedMemory;
  if (!memory) return false;
  if (snapshotId === memory.lastSnapshotId) return true;
  if (memory.remainingCandles <= 0) return false;
  memory.remainingCandles -= 1;
  memory.heldCandles += 1;
  memory.lastSnapshotId = snapshotId;
  return true;
}

function withSuppressedOperationalEvent(input: PullbackNeuronInput, reason: string): PullbackNeuronInput {
  const pb = isRec(input.pullback_state) ? input.pullback_state : {};
  const op = isRec(pb.operational) ? pb.operational : {};
  return {
    ...input,
    pullback_state: {
      ...pb,
      operational: {
        ...op,
        status: 'NO_PULLBACK_DETECTED',
        pullback_detected: false,
        new_event_detected: false,
        event_active: false,
        event_resolved: false,
        pullback_event: {
          exists: false,
          event_id: 'NONE',
          phase: 'NONE',
          reason,
        },
      },
    },
  };
}

function withRestoredOperationalEvent(
  input: PullbackNeuronInput,
  memory: CompletedMemoryEntry,
): PullbackNeuronInput {
  const pb = isRec(input.pullback_state) ? input.pullback_state : {};
  const op = isRec(pb.operational) ? pb.operational : {};
  const rememberedEvent =
    memory.heldCandles > 0 && fin(memory.event.candles_tracked)
      ? { ...memory.event, candles_tracked: memory.event.candles_tracked + memory.heldCandles }
      : memory.event;

  return {
    ...input,
    pullback_state: {
      ...pb,
      operational: {
        ...op,
        pullback_event: rememberedEvent,
      },
    },
  };
}

function readPullbackEvent(ctx: unknown): PullbackEventRead | null {
  if (!isRec(ctx) || !isRec(ctx.pullback_event)) return null;
  const ev = ctx.pullback_event;
  if (typeof ev.exists !== 'boolean' || !oneOf(PHASES, ev.phase)) return null;

  if (!ev.exists) {
    if (ev.phase !== 'NONE' || typeof ev.reason !== 'string') return null;
    return {
      exists: false,
      eventId: 'NONE',
      phase: 'NONE',
      noEventReason: ev.reason,
      trendDirection: null,
      pullbackDirection: null,
      candlesTracked: 0,
      firstDetectedAt: 0,
      retracement: {
        currentExtremePrice: 0,
        depthPips: 0,
        depthAtr: 0,
        depthPercentOfImpulse: 0,
      },
      destination: {
        identified: false,
        type: 'NONE',
        lower: null,
        upper: null,
        price: null,
        interaction: 'NOT_APPLICABLE',
      },
      protectedLevel: null,
      evidence: {
        continuationRebreak: false,
        destinationRejection: false,
        protectedLevelIntact: false,
        chochAgainstTrend: false,
        bosWithTrend: false,
        efficiencyRatio: null,
        kalmanVelocity: null,
        inertiaStrengthScore: null,
        isQualityImpulse: null,
      },
    };
  }

  if (
    typeof ev.event_id !== 'string' ||
    ev.event_id.trim().length === 0 ||
    ev.phase === 'NONE' ||
    !oneOf(EVENT_TREND_DIRS, ev.trend_direction) ||
    !oneOf(EVENT_TREND_DIRS, ev.pullback_direction) ||
    !fin(ev.candles_tracked) ||
    !Number.isInteger(ev.candles_tracked) ||
    ev.candles_tracked < 0 ||
    !fin(ev.first_detected_at) ||
    ev.first_detected_at <= 0
  ) {
    return null;
  }

  const ret = ev.retracement;
  if (
    !isRec(ret) ||
    !fin(ret.current_extreme_price) ||
    ret.current_extreme_price <= 0 ||
    !fin(ret.depth_pips) ||
    ret.depth_pips < 0 ||
    !fin(ret.depth_atr) ||
    ret.depth_atr < 0 ||
    !fin(ret.depth_percent_of_impulse) ||
    ret.depth_percent_of_impulse < 0
  ) {
    return null;
  }

  const prot = ev.protected_level;
  if (
    !isRec(prot) ||
    (prot.type !== 'HL' && prot.type !== 'LH') ||
    !fin(prot.price) ||
    prot.price <= 0 ||
    (prot.status !== 'INTACT' && prot.status !== 'BROKEN')
  ) {
    return null;
  }

  const dest = ev.destination_zone;
  if (!isRec(dest) || typeof dest.interaction !== 'string') return null;
  const destIdentified = dest.availability === 'IDENTIFIED';
  const destType =
    dest.type === 'SUPPORT' || dest.type === 'RESISTANCE' || dest.type === 'NONE'
      ? dest.type
      : null;
  if (!destType) return null;
  if (destIdentified) {
    if (
      !fin(dest.lower) ||
      dest.lower <= 0 ||
      !fin(dest.upper) ||
      dest.upper <= 0 ||
      !fin(dest.price) ||
      dest.price <= 0 ||
      dest.lower > dest.upper
    ) {
      return null;
    }
  }

  const evd = ev.evidence;
  if (
    !isRec(evd) ||
    !isRec(evd.geometry) ||
    !isRec(evd.destination) ||
    !isRec(evd.structure) ||
    typeof evd.geometry.continuation_rebreak !== 'boolean' ||
    typeof evd.destination.rejection !== 'boolean' ||
    typeof evd.structure.protected_level_intact !== 'boolean' ||
    typeof evd.structure.choch_against_trend !== 'boolean' ||
    typeof evd.structure.bos_with_trend !== 'boolean'
  ) {
    return null;
  }

  const eff = isRec(evd.efficiency) ? evd.efficiency : null;
  const kal = isRec(evd.kalman) ? evd.kalman : null;
  const mom = isRec(evd.momentum_inertia) ? evd.momentum_inertia : null;

  return {
    exists: true,
    eventId: ev.event_id,
    phase: ev.phase,
    noEventReason: null,
    trendDirection: ev.trend_direction,
    pullbackDirection: ev.pullback_direction,
    candlesTracked: ev.candles_tracked,
    firstDetectedAt: ev.first_detected_at,
    retracement: {
      currentExtremePrice: ret.current_extreme_price,
      depthPips: ret.depth_pips,
      depthAtr: ret.depth_atr,
      depthPercentOfImpulse: ret.depth_percent_of_impulse,
    },
    destination: {
      identified: destIdentified,
      type: destType,
      lower: fin(dest.lower) ? dest.lower : null,
      upper: fin(dest.upper) ? dest.upper : null,
      price: fin(dest.price) ? dest.price : null,
      interaction: dest.interaction,
    },
    protectedLevel: {
      type: prot.type,
      price: prot.price,
      status: prot.status,
    },
    evidence: {
      continuationRebreak: evd.geometry.continuation_rebreak,
      destinationRejection: evd.destination.rejection,
      protectedLevelIntact: evd.structure.protected_level_intact,
      chochAgainstTrend: evd.structure.choch_against_trend,
      bosWithTrend: evd.structure.bos_with_trend,
      efficiencyRatio: eff && fin(eff.efficiency_ratio) ? eff.efficiency_ratio : null,
      kalmanVelocity: kal && fin(kal.velocity) ? kal.velocity : null,
      inertiaStrengthScore: mom && fin(mom.inertia_strength_score) ? mom.inertia_strength_score : null,
      isQualityImpulse: mom && typeof mom.is_quality_impulse === 'boolean' ? mom.is_quality_impulse : null,
    },
  };
}

const sideOf = (d: EventTrendDir): 'BUY' | 'SELL' => (d === 'ALCISTA' ? 'BUY' : 'SELL');

/**
 * Dirección efectiva de un evento de pullback M15 según su fase:
 * - Durante la fase correctiva (`DETECTED` / `DEVELOPING`), el movimiento táctico
 *   activo en curso va en `pullbackDirection`.
 * - En zona de destino (`AT_DESTINATION`), `PENDING` o `COMPLETED`, la dirección
 *   esperada/confirmada vuelve a ser `trendDirection`.
 */
function resolveM15ActiveDirection(m15: PullbackEventRead | null): EventTrendDir | null {
  if (!m15 || !m15.exists || !m15.trendDirection) return null;
  if ((m15.phase === 'DETECTED' || m15.phase === 'DEVELOPING') && m15.pullbackDirection) {
    return m15.pullbackDirection;
  }
  return m15.trendDirection;
}

const M15_REVERSAL_ACTIVE_PHASES: readonly string[] = ['DETECTED', 'DEVELOPING', 'CONFIRMED'];

function readM15ReversalState(
  reversionState: unknown,
  t: Trace,
): { direction: 'BULLISH' | 'BEARISH'; phase: string } | null {
  if (reversionState === null || reversionState === undefined) {
    t.warn('REVERSION_M15_UNAVAILABLE');
    return null;
  }
  if (!isRec(reversionState) || reversionState.tactical === null || reversionState.tactical === undefined) {
    t.warn('REVERSION_M15_UNAVAILABLE');
    return null;
  }
  const tac = reversionState.tactical;
  if (!isRec(tac) || !isRec(tac.reversalEvent)) {
    t.warn('REVERSION_M15_UNREADABLE');
    return null;
  }
  const ev = tac.reversalEvent;
  if (ev.direction !== 'BULLISH' && ev.direction !== 'BEARISH') return null;
  if (typeof ev.phase !== 'string' || !M15_REVERSAL_ACTIVE_PHASES.includes(ev.phase)) return null;
  return { direction: ev.direction, phase: ev.phase };
}

function relationTo(eventTrend: Dir, other: Dir): 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION' {
  if (other === 'LATERAL') return 'SIN_DIRECCION';
  return other === eventTrend ? 'A_FAVOR' : 'CONTRA';
}

function collectTickIds(input: PullbackNeuronInput): { ids: unknown[]; valid: boolean } {
  const pb = isRec(input.pullback_state) ? input.pullback_state : null;
  const st = isRec(input.structure_state) ? input.structure_state : null;
  const tr = isRec(input.trigger_state) ? input.trigger_state : null;
  const ids: unknown[] = [st?.snapshotId, pb?.snapshotId, tr?.snapshotId];
  if (input.reversion_state !== null && input.reversion_state !== undefined) {
    if (!isRec(input.reversion_state)) {
      return { ids: [...ids, undefined], valid: false };
    }
    ids.push(input.reversion_state.snapshotId);
  }
  const valid =
    ids.length >= 3 &&
    ids.every((s) => typeof s === 'string' && s.trim().length > 0 && s === ids[0]);
  return { ids, valid };
}

function isHostileRisk(riskState: Rec): boolean {
  return (
    riskState.environment_state === 'hostile' ||
    riskState.risk_state === 'SYSTEMIC_RISK_ELEVATED' ||
    riskState.risk_state === 'TOXIC_VOLATILITY'
  );
}

// ═══════════════════════════════════════════════════════════════════════
// NÚCLEO PURO DE EVALUACIÓN
// ═══════════════════════════════════════════════════════════════════════

function evaluatePullbackCore(
  input: PullbackNeuronInput,
  configOverrides: Partial<PullbackNeuronConfig> = {},
  fromMemory: boolean = false,
): NeuronaPullbackOutput {
  const cfg: PullbackNeuronConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const t = new Trace();

  const { pullback_state, trend_state, structure_state, trigger_state, risk_state } =
    input ?? ({} as PullbackNeuronInput);

  if (!isRec(pullback_state)) return missing(t, 'pullback_state');
  if (!isRec(risk_state)) return missing(t, 'risk_state');
  if (!oneOf(ENVIRONMENTS, risk_state.environment_state) || !oneOf(RISK_STATES, risk_state.risk_state)) {
    return missing(t, 'risk_state');
  }

  // ── 1. RIESGO (informativo; sin veto técnico) ─────────────────────────
  const hostile = isHostileRisk(risk_state);
  t.add(
    'RISK_ENVIRONMENT',
    null,
    { environment_state: risk_state.environment_state, risk_state: risk_state.risk_state },
    'informativo; Risk no veta la evaluación técnica',
    'risk_state',
  );
  if (hostile) t.warn('RISK_ENVIRONMENT_HOSTILE');

  // ── 2. EVENTO M5 Y CONTEXTO M15 ────────────────────────────────────────
  const m5 = readPullbackEvent(pullback_state.operational);
  if (!m5) return missing(t, 'pullback_state.operational');

  let m15: PullbackEventRead | null = null;
  if (pullback_state.tactical === null || pullback_state.tactical === undefined) {
    t.warn('PULLBACK_M15_UNAVAILABLE');
  } else {
    m15 = readPullbackEvent(pullback_state.tactical);
    if (!m15) t.warn('PULLBACK_M15_UNREADABLE');
  }

  const relationRaw = pullback_state.relation;
  const relationLabel =
    isRec(relationRaw) && typeof relationRaw.label === 'string' ? relationRaw.label : null;

  t.add(
    'PULLBACK_EVENT_M5',
    m5.exists ? true : null,
    {
      exists: m5.exists,
      phase: m5.phase,
      trend_direction: m5.trendDirection,
      reason: m5.noEventReason,
      from_memory: fromMemory,
    },
    'pullback_event.exists === true en M5',
    'pullback_state.operational.pullback_event',
  );

  if (!m5.exists || !m5.trendDirection || !m5.pullbackDirection || !m5.protectedLevel) {
    if (m15 && m15.exists && m15.trendDirection && ALIVE_OR_RESOLVED_PHASES.includes(m15.phase)) {
      const m15ActiveDir = resolveM15ActiveDirection(m15) ?? m15.trendDirection;
      const rawM15Trend =
        isRec(trend_state) &&
        isRec(trend_state.tactical_m15) &&
        oneOf(DIRS, trend_state.tactical_m15.trend_direction)
          ? trend_state.tactical_m15.trend_direction
          : null;
      if (rawM15Trend && rawM15Trend !== 'LATERAL' && m15ActiveDir !== rawM15Trend) {
        t.add(
          'M15_TREND_ALIGNMENT',
          false,
          { m15_trend: rawM15Trend, m15_active_direction: m15ActiveDir, m15_phase: m15.phase },
          'sin búsqueda contratendencia en M15 direccional',
          'trend_state.tactical_m15.trend_direction',
        );
        return notApplicable(t, 'M15_TREND_AGAINST', 'SIN_PULLBACK');
      }
      t.add(
        'PULLBACK_EVENT_M15',
        true,
        {
          phase: m15.phase,
          trend_direction: m15.trendDirection,
          pullback_direction: m15.pullbackDirection,
          active_direction: m15ActiveDir,
        },
        'evento M15 activo/reciente',
        'pullback_state.tactical.pullback_event',
      );
      return seeking(t, ['M5_REACTION'], sideOf(m15ActiveDir), 'SOLO_M15_ESPERANDO_M5');
    }
    if (m15 && m15.exists) t.warn(`PULLBACK_M15_EVENT_${m15.phase}`);
    return notApplicable(t, 'NO_PULLBACK_EVENT', 'SIN_PULLBACK');
  }

  // ── 3. VALIDACIÓN DE CONTEXTOS OBLIGATORIOS DE CAPA 5 ──────────────────
  if (!isRec(trend_state)) return missing(t, 'trend_state');
  if (!isRec(structure_state)) return missing(t, 'structure_state');
  if (!isRec(trigger_state)) return missing(t, 'trigger_state');

  const macroRaw = trend_state.macro_h1;
  if (!isRec(macroRaw) || !oneOf(DIRS, macroRaw.macro_trend_direction)) {
    return missing(t, 'trend_state.macro_h1');
  }
  const tacticalRaw = trend_state.tactical_m15;
  if (!isRec(tacticalRaw) || !oneOf(DIRS, tacticalRaw.trend_direction)) {
    return missing(t, 'trend_state.tactical_m15');
  }
  const operationalRaw = trend_state.operational_m5;
  if (!isRec(operationalRaw) || !fin(operationalRaw.current_price) || operationalRaw.current_price <= 0) {
    return missing(t, 'trend_state.operational_m5.current_price');
  }
  const h1Dir = macroRaw.macro_trend_direction;
  const m15Dir = tacticalRaw.trend_direction;
  const price = operationalRaw.current_price;

  const impulse = trigger_state.impulse;
  const entryPrecision = trigger_state.entryPrecision;
  const micro = trigger_state.microstructure;
  if (!isRec(impulse) || typeof impulse.is_impulse_ready !== 'boolean' || typeof impulse.impulse_side !== 'string') {
    return missing(t, 'trigger_state.impulse');
  }
  if (
    !isRec(entryPrecision) ||
    !fin(entryPrecision.execution_timing_score) ||
    entryPrecision.execution_timing_score < 0 ||
    entryPrecision.execution_timing_score > 1
  ) {
    return missing(t, 'trigger_state.entryPrecision.execution_timing_score ([0,1])');
  }
  if (
    !isRec(micro) ||
    !fin(micro.fakeout_probability) || micro.fakeout_probability < 0 || micro.fakeout_probability > 1 ||
    !fin(micro.liquidity_trap_risk) || micro.liquidity_trap_risk < 0 || micro.liquidity_trap_risk > 1 ||
    !fin(micro.manipulation_risk) || micro.manipulation_risk < 0 || micro.manipulation_risk > 1
  ) {
    return missing(t, 'trigger_state.microstructure');
  }

  const tick = collectTickIds(input);
  t.add(
    'SNAPSHOT_TICK_CONSISTENT',
    tick.valid,
    tick.ids,
    'mismo snapshotId en todos los contextos presentes',
    '*.snapshotId',
  );
  if (!tick.valid) {
    t.warn('SNAPSHOT_MISMATCH_TICK');
    return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_PULLBACK');
  }

  t.add('DATA_MINIMUM', true, 'completos', 'presentes y válidos', 'capa5');

  const side = sideOf(m5.trendDirection);

  // ── 4. FASE DEL PULLBACK (decidir por phase, no por event_active) ──────
  t.add(
    'EVENT_PHASE',
    m5.phase !== 'INVALIDATED' && m5.phase !== 'EXPIRED',
    m5.phase,
    'PENDING..COMPLETED (distinto de INVALIDATED / EXPIRED)',
    'pullback_state.operational.pullback_event.phase',
  );
  if (m5.phase === 'INVALIDATED') return notApplicable(t, 'PULLBACK_FAILED', 'PULLBACK_FALLIDO');
  if (m5.phase === 'EXPIRED') return notApplicable(t, 'PULLBACK_FADED', 'PULLBACK_EXPIRADO');

  // Jerarquía M15 sobre M5: no buscar pullback en contra de tendencia M15 direccional
  const m15TrendAligned = m15Dir === 'LATERAL' || m5.trendDirection === m15Dir;
  t.add(
    'M15_TREND_ALIGNMENT',
    m15TrendAligned,
    { m5_trend: m5.trendDirection, m15_trend: m15Dir },
    'alineado con M15 (o M15 LATERAL)',
    'trend_state.tactical_m15.trend_direction',
  );
  if (!m15TrendAligned) return notApplicable(t, 'M15_TREND_AGAINST', 'SIN_PULLBACK');

  // Un retroceso >= 100% destruyó el origen del impulso: no sigue como pullback
  const depthWithinImpulse = m5.retracement.depthPercentOfImpulse < 100;
  t.add(
    'PULLBACK_DEPTH_BOUND',
    depthWithinImpulse,
    m5.retracement.depthPercentOfImpulse,
    '< 100%',
    'pullback_state.operational.pullback_event.retracement.depth_percent_of_impulse',
  );
  if (!depthWithinImpulse) return notApplicable(t, 'PULLBACK_FAILED', 'PULLBACK_FALLIDO');

  if (m5.phase === 'PENDING' || m5.phase === 'DETECTED' || m5.phase === 'DEVELOPING') {
    return seeking(t, ['PULLBACK_REACTION_OR_COMPLETION'], side, 'PULLBACK_EN_DESARROLLO');
  }

  const completed = m5.phase === 'COMPLETED';
  const verdict: PullbackVerdict = completed ? 'PULLBACK_COMPLETADO' : 'PULLBACK_EN_ZONA';

  // ── 5. INTEGRIDAD ESTRUCTURAL Y COHERENCIA ─────────────────────────────
  const priceRespectsProtected =
    !fromMemory ||
    (m5.trendDirection === 'ALCISTA'
      ? price >= m5.protectedLevel.price
      : price <= m5.protectedLevel.price);
  const protectedOk =
    m5.protectedLevel.status === 'INTACT' &&
    m5.evidence.protectedLevelIntact &&
    priceRespectsProtected;

  t.add(
    'PROTECTED_LEVEL',
    protectedOk,
    {
      type: m5.protectedLevel.type,
      price: m5.protectedLevel.price,
      status: m5.protectedLevel.status,
      current_price: price,
      from_memory: fromMemory,
    },
    'INTACT y precio actual sin romper el nivel protegido',
    'pullback_state.operational.pullback_event.protected_level',
  );
  if (!protectedOk) return notApplicable(t, 'PROTECTED_LEVEL_BROKEN', verdict);

  const expectedProtType = m5.trendDirection === 'ALCISTA' ? 'HL' : 'LH';
  const expectedPullbackDir = m5.trendDirection === 'ALCISTA' ? 'BAJISTA' : 'ALCISTA';
  const expectedDestType = m5.trendDirection === 'ALCISTA' ? 'SUPPORT' : 'RESISTANCE';
  const coherent =
    m5.protectedLevel.type === expectedProtType &&
    m5.pullbackDirection === expectedPullbackDir &&
    (!m5.destination.identified || m5.destination.type === expectedDestType);

  t.add(
    'EVENT_COHERENCE',
    coherent,
    {
      trend_direction: m5.trendDirection,
      pullback_direction: m5.pullbackDirection,
      protected_type: m5.protectedLevel.type,
      destination_type: m5.destination.type,
    },
    'ALCISTA↔HL/SUPPORT/BAJISTA; BAJISTA↔LH/RESISTANCE/ALCISTA',
    'pullback_state.operational.pullback_event',
  );
  if (!coherent) {
    t.warn('EVENT_INCONSISTENT');
    return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_PULLBACK');
  }

  const noChochAgainst = !m5.evidence.chochAgainstTrend;
  t.add(
    'NO_CHOCH_AGAINST_TREND',
    noChochAgainst,
    m5.evidence.chochAgainstTrend,
    false,
    'pullback_state.operational.pullback_event.evidence.structure.choch_against_trend',
  );
  if (!noChochAgainst) return notApplicable(t, 'CHOCH_AGAINST_TREND', verdict);

  // Protección frente a reversión M15 activa en dirección contraria
  const m15Rev = readM15ReversalState(input.reversion_state, t);
  const revContraM15 =
    m15Rev !== null &&
    ((m5.trendDirection === 'ALCISTA' && m15Rev.direction === 'BEARISH') ||
      (m5.trendDirection === 'BAJISTA' && m15Rev.direction === 'BULLISH'));
  t.add(
    'M15_REVERSAL_ALIGNMENT',
    !revContraM15,
    m15Rev ?? 'NONE',
    'sin reversión M15 activa en contra',
    'reversion_state.tactical.reversalEvent',
  );
  if (revContraM15) return notApplicable(t, 'M15_REVERSAL_AGAINST', verdict);

  // ── 6. EDAD DEL EVENTO (solo entrada en AT_DESTINATION) ────────────────
  if (!completed) {
    const fresh = m5.candlesTracked <= cfg.maxEventAgeCandlesEarly;
    t.add(
      'EVENT_AGE',
      fresh,
      m5.candlesTracked,
      `≤ ${cfg.maxEventAgeCandlesEarly} velas`,
      'pullback_state.operational.pullback_event.candles_tracked',
    );
    if (!fresh) return notApplicable(t, 'EVENT_STALE', verdict);
  } else {
    t.add(
      'EVENT_AGE',
      true,
      m5.candlesTracked,
      'COMPLETED no se somete al tope temprano',
      'pullback_state.operational.pullback_event.candles_tracked',
    );
  }

  // ── 7. ESPACIO LIBRE (el único freno por HTF son los muros) ────────────
  const up = side === 'BUY';
  const spaceKeys: ReadonlyArray<[WallContext, string, string, string]> = [
    ['H1', 'macro', up ? 'macro_upside_structural_space_pips' : 'macro_downside_structural_space_pips', up ? 'macro_upside_space_status' : 'macro_downside_space_status'],
    ['M15', 'tactical', up ? 'tactical_upside_structural_space_pips' : 'tactical_downside_structural_space_pips', up ? 'tactical_upside_space_status' : 'tactical_downside_space_status'],
    ['M5', 'operational', up ? 'operational_upside_structural_space_pips' : 'operational_downside_structural_space_pips', up ? 'operational_upside_space_status' : 'operational_downside_space_status'],
  ];

  let freeSpace: number | null = null;
  let limiting: WallContext | null = null;
  let knownContexts = 0;
  const spaces: Record<string, number | null> = {};

  for (const [name, key, field, statusField] of spaceKeys) {
    const ctx = structure_state[key];
    if (!isRec(ctx)) return missing(t, `structure_state.${key}`);

    const rawStatus = ctx[statusField];
    const v = ctx[field];

    if (rawStatus === 'NO_OBSTACLE_DETECTED' && v === null) {
      spaces[name] = null;
      knownContexts += 1;
    } else if (rawStatus === 'MEASURED' && fin(v) && v >= 0) {
      spaces[name] = v;
      knownContexts += 1;
      // M5 no veta la entrada por espacio en Capa 6; K2 decide los muros operacionales.
      if (name !== 'M5' && (freeSpace === null || v < freeSpace)) {
        freeSpace = v;
        limiting = name;
      }
    } else if (rawStatus === 'SR_DATA_MISSING') {
      return missing(t, `structure_state.${key}.${statusField} (datos S/R ausentes)`);
    } else {
      return missing(t, `structure_state.${key}.${field}/${statusField} (estado y distancia incoherentes)`);
    }
  }

  if (knownContexts === 0) {
    return missing(t, 'structure_state.*_structural_space_pips (sin dato estructural en H1, M15 y M5)');
  }

  t.add(
    'FREE_SPACE',
    null,
    { ...spaces, limiting },
    'informativo; sin umbral de rechazo por distancia',
    `structure_state.*.${up ? 'upside' : 'downside'}_structural_space_pips`,
  );

  // ── ESCENARIO BASE VÁLIDO: confirmaciones (se acumulan todas) ──────────
  const waiting: WaitingFor[] = [];
  const addWaiting = (w: WaitingFor): void => {
    if (!waiting.includes(w)) waiting.push(w);
  };

  // 8. Tesis de reacción en zona / reanudación confirmada
  const m15EffectiveDir =
    m15 && m15.exists && ALIVE_OR_RESOLVED_PHASES.includes(m15.phase)
      ? resolveM15ActiveDirection(m15)
      : null;
  const m15CounterCorrecting =
    m15 !== null &&
    m15.exists &&
    (m15.phase === 'DETECTED' || m15.phase === 'DEVELOPING') &&
    m15EffectiveDir !== null &&
    m15EffectiveDir !== m5.trendDirection;

  if (!completed) {
    const thesis = m5.evidence.destinationRejection || m5.evidence.bosWithTrend;
    t.add(
      'PULLBACK_THESIS',
      thesis,
      { destinationRejection: m5.evidence.destinationRejection, bosWithTrend: m5.evidence.bosWithTrend },
      'destinationRejection o bosWithTrend',
      'pullback_state.operational.pullback_event.evidence',
    );
    if (!thesis) addWaiting('PULLBACK_THESIS');

    if (m15CounterCorrecting && m15) {
      t.add(
        'M15_PULLBACK_COUNTER_GUARD',
        false,
        { m15_phase: m15.phase, m15_active_direction: m15EffectiveDir, m5_trend: m5.trendDirection },
        'requiere M5 COMPLETED contra pullback M15 en desarrollo',
        'pullback_state.tactical.pullback_event',
      );
      addWaiting('PULLBACK_THESIS');
    }
  } else {
    t.add(
      'PULLBACK_THESIS',
      true,
      { continuation_rebreak: m5.evidence.continuationRebreak },
      'COMPLETED confirma reanudación',
      'pullback_state.operational.pullback_event.evidence.geometry.continuation_rebreak',
    );
    if (m15CounterCorrecting && m15) {
      t.warn('M15_PULLBACK_COUNTER_DEVELOPING');
      t.add(
        'M15_PULLBACK_COUNTER_GUARD',
        true,
        { m15_phase: m15.phase, m15_active_direction: m15EffectiveDir, m5_trend: m5.trendDirection },
        'M5 COMPLETED autorizado con aviso M15_PULLBACK_COUNTER_DEVELOPING',
        'pullback_state.tactical.pullback_event',
      );
    }
  }

  // 10. Gatillo M5
  const expectedSide = side === 'BUY' ? 'BULL' : 'BEAR';
  const expectedMicroDir = side === 'BUY' ? 'ALCISTA' : 'BAJISTA';
  const triggerData = isRec(impulse.trigger_data) ? impulse.trigger_data : null;
  const microConfirmed =
    triggerData?.is_trigger_confirmed === true &&
    triggerData?.micro_direction === expectedMicroDir &&
    impulse.exhaustion_detected !== true;
  const triggerReady =
    (impulse.is_impulse_ready === true && impulse.impulse_side === expectedSide) ||
    microConfirmed;
  t.add(
    'TRIGGER_IMPULSE',
    triggerReady,
    {
      is_impulse_ready: impulse.is_impulse_ready,
      impulse_side: impulse.impulse_side,
      is_trigger_confirmed: triggerData?.is_trigger_confirmed ?? null,
      micro_direction: triggerData?.micro_direction ?? null,
      exhaustion_detected: impulse.exhaustion_detected ?? null,
    },
    `is_impulse_ready (${expectedSide}) o trigger_data.is_trigger_confirmed (${expectedMicroDir}) sin exhaustion`,
    'trigger_state.impulse',
  );
  if (!triggerReady) addWaiting('TRIGGER_CONFIRMATION');

  const timing = entryPrecision.execution_timing_score;
  const timingOk = timing >= cfg.minTimingScore;
  t.add(
    'TRIGGER_TIMING',
    timingOk,
    timing,
    `≥ ${cfg.minTimingScore}`,
    'trigger_state.entryPrecision.execution_timing_score',
  );
  if (!timingOk) addWaiting('TRIGGER_TIMING');

  // 11. Microestructura
  const microRisks = {
    fakeout_probability: micro.fakeout_probability,
    liquidity_trap_risk: micro.liquidity_trap_risk,
    manipulation_risk: micro.manipulation_risk,
  };
  const microOk = Object.values(microRisks).every((r) => r < cfg.maxMicrostructureRisk);
  t.add(
    'MICROSTRUCTURE_CLEAN',
    microOk,
    microRisks,
    `todos < ${cfg.maxMicrostructureRisk}`,
    'trigger_state.microstructure',
  );
  if (!microOk) addWaiting('MICROSTRUCTURE_CLEAN');

  if (waiting.length > 0) return seeking(t, waiting, side, verdict);

  // ── ENTRY_FOUND ────────────────────────────────────────────────────────
  const eventTrend = m5.trendDirection;
  let m15EventRelation: 'MISMA_DIRECCION' | 'OPUESTA' | 'SIN_EVENTO' | 'SIN_DATO';
  if (!m15) m15EventRelation = 'SIN_DATO';
  else if (!m15EffectiveDir) {
    m15EventRelation = 'SIN_EVENTO';
  } else {
    m15EventRelation = m15EffectiveDir === m5.trendDirection ? 'MISMA_DIRECCION' : 'OPUESTA';
  }

  const zoneOut =
    m5.destination.identified && m5.destination.lower !== null && m5.destination.upper !== null && m5.destination.price !== null
      ? {
          side: (m5.destination.type === 'SUPPORT' ? 'SOPORTE' : 'RESISTENCIA') as 'SOPORTE' | 'RESISTENCIA',
          lower: m5.destination.lower,
          upper: m5.destination.upper,
          price: m5.destination.price,
          interaction: m5.destination.interaction,
        }
      : null;

  const why = completed
    ? `Pullback ${m5.trendDirection} COMPLETADO en M5 (profundidad ${m5.retracement.depthPips.toFixed(1)} pips / ${m5.retracement.depthPercentOfImpulse.toFixed(0)}%); nivel ${m5.protectedLevel.type} intacto en ${m5.protectedLevel.price}. ${spaceText(freeSpace, limiting)} y gatillo ${expectedSide} confirmado.`
    : `Pullback ${m5.trendDirection} en zona destino M5 (${m5.destination.interaction}, profundidad ${m5.retracement.depthPips.toFixed(1)} pips); nivel ${m5.protectedLevel.type} intacto en ${m5.protectedLevel.price}. ${spaceText(freeSpace, limiting)} y gatillo ${expectedSide} confirmado.`;

  return {
    neuron_id: '03_pullback',
    status: 'ENTRY_FOUND',
    verdict,
    entry: {
      direction: side,
      motivo: completed ? 'PULLBACK_COMPLETED' : 'PULLBACK_AT_DESTINATION',
      why,
      reference_price: price,
      zone: zoneOut,
      event: {
        event_id: m5.eventId,
        phase: m5.phase,
        completed,
        candles_tracked: m5.candlesTracked,
        first_detected_at: m5.firstDetectedAt,
        retracement: {
          current_extreme_price: m5.retracement.currentExtremePrice,
          depth_pips: m5.retracement.depthPips,
          depth_atr: m5.retracement.depthAtr,
          depth_percent_of_impulse: m5.retracement.depthPercentOfImpulse,
        },
        evidence: {
          continuation_rebreak: m5.evidence.continuationRebreak,
          destination_rejection: m5.evidence.destinationRejection,
          protected_level_intact: m5.evidence.protectedLevelIntact,
          choch_against_trend: m5.evidence.chochAgainstTrend,
          bos_with_trend: m5.evidence.bosWithTrend,
        },
      },
      context: {
        h1_relation: relationTo(eventTrend, h1Dir),
        m15_trend_relation: relationTo(eventTrend, m15Dir),
        m15_event_relation: m15EventRelation,
        relation_label: relationLabel,
      },
      audit: {
        entry_quality_score: fin(entryPrecision.entry_quality_score) ? entryPrecision.entry_quality_score : null,
        efficiency_ratio: m5.evidence.efficiencyRatio,
        kalman_velocity: m5.evidence.kalmanVelocity,
        inertia_strength_score: m5.evidence.inertiaStrengthScore,
        is_quality_impulse: m5.evidence.isQualityImpulse,
      },
      k2_references: {
        invalidation_price: m5.protectedLevel.price,
        limiting_wall_context: limiting,
        free_space_pips: freeSpace,
        pullback_ratio: Number((m5.retracement.depthPercentOfImpulse / 100).toFixed(4)),
      },
    },
    waiting_for: [],
    seeking_direction: null,
    not_applicable_reason: null,
    checks: t.checks,
    warnings: t.warnings,
  };
}

function spaceText(freeSpace: number | null, limiting: WallContext | null): string {
  return freeSpace === null
    ? 'Sin obstáculo estructural detectado'
    : `Espacio libre de ${freeSpace} pips (límite: ${limiting})`;
}

// ═══════════════════════════════════════════════════════════════════════
// PUNTO DE ENTRADA CON MEMORIA TEMPORAL POST-COMPLETED
// ═══════════════════════════════════════════════════════════════════════

/**
 * Evalúa la neurona manteniendo en RAM únicamente un evento `COMPLETED` del
 * clúster (máximo `MAX_MEMORY_CANDLES` velas M5 cerradas nuevas) después de
 * que el clúster deja de emitirlo, para dar tiempo a que gatillo/
 * microestructura consoliden. Toda la metadata restante se lee fresca del ciclo.
 */
export function evaluatePullback(
  input: PullbackNeuronInput,
  configOverrides: Partial<PullbackNeuronConfig> = {},
): NeuronaPullbackOutput {
  const safeInput = input ?? ({} as PullbackNeuronInput);
  const pullbackState = isRec(safeInput.pullback_state) ? safeInput.pullback_state : null;
  const currentSnapshotId =
    pullbackState && typeof pullbackState.snapshotId === 'string' && pullbackState.snapshotId.trim().length > 0
      ? pullbackState.snapshotId
      : null;
  const currentOperational = pullbackState ? pullbackState.operational : null;
  const liveRead = readPullbackEvent(currentOperational);
  const liveRawEvent =
    isRec(currentOperational) && isRec(currentOperational.pullback_event)
      ? currentOperational.pullback_event
      : null;
  const { valid: snapshotConsistent } = collectTickIds(safeInput);

  // Un evento nuevo del clúster reemplaza cualquier memoria/cierre de un evento previo.
  if (liveRead?.exists) {
    if (closedCompleted && closedCompleted.eventId !== liveRead.eventId) closedCompleted = null;
    if (completedMemory && completedMemory.eventId !== liveRead.eventId) completedMemory = null;
  }

  // Mismo COMPLETED ya cerrado, visto en OTRO snapshot: se suprime.
  let effectiveInput = safeInput;
  let suppressedByClose = false;
  if (
    liveRead?.exists &&
    liveRead.phase === 'COMPLETED' &&
    closedCompleted &&
    closedCompleted.eventId === liveRead.eventId &&
    currentSnapshotId !== null &&
    currentSnapshotId !== closedCompleted.snapshotId
  ) {
    effectiveInput = withSuppressedOperationalEvent(safeInput, 'OPPORTUNITY_ALREADY_CLOSED');
    suppressedByClose = true;
  }

  // Solo restauramos desde memoria cuando el clúster dejó de enviar evento (`exists: false`).
  let restoredFromMemory = false;
  let activeCompletedEventId: string | null =
    liveRead?.exists && liveRead.phase === 'COMPLETED' && !suppressedByClose
      ? liveRead.eventId
      : null;

  if (
    !suppressedByClose &&
    liveRead?.exists === false &&
    completedMemory &&
    snapshotConsistent &&
    currentSnapshotId !== null
  ) {
    if (advanceCompletedMemory(currentSnapshotId)) {
      effectiveInput = withRestoredOperationalEvent(safeInput, completedMemory);
      restoredFromMemory = true;
      activeCompletedEventId = completedMemory.eventId;
    } else {
      closedCompleted = { eventId: completedMemory.eventId, snapshotId: currentSnapshotId };
      completedMemory = null;
    }
  }

  const result = evaluatePullbackCore(effectiveInput, configOverrides, restoredFromMemory);

  if (result.status === 'ENTRY_FOUND') {
    if (activeCompletedEventId && currentSnapshotId) {
      closedCompleted = { eventId: activeCompletedEventId, snapshotId: currentSnapshotId };
      completedMemory = null;
    }
    return result;
  }

  if (result.status === 'NOT_APPLICABLE') {
    const terminalReasons: readonly NotApplicableReason[] = [
      'PULLBACK_FAILED',
      'PULLBACK_FADED',
      'PROTECTED_LEVEL_BROKEN',
      'CHOCH_AGAINST_TREND',
      'M15_REVERSAL_AGAINST',
      'HOSTILE_ENVIRONMENT',
      'NO_SPACE_FOR_SCALP',
    ];
    if (result.not_applicable_reason && terminalReasons.includes(result.not_applicable_reason)) {
      if (completedMemory) {
        if (currentSnapshotId) {
          closedCompleted = { eventId: completedMemory.eventId, snapshotId: currentSnapshotId };
        }
        completedMemory = null;
      }
    }
    return result;
  }

  // Solo guardamos en memoria cuando el clúster en vivo emitió `COMPLETED` y quedó en SEEKING_ENTRY.
  if (
    result.status === 'SEEKING_ENTRY' &&
    !restoredFromMemory &&
    liveRead?.exists &&
    liveRead.phase === 'COMPLETED' &&
    liveRawEvent &&
    currentSnapshotId &&
    snapshotConsistent &&
    !(closedCompleted && closedCompleted.eventId === liveRead.eventId)
  ) {
    completedMemory = {
      eventId: liveRead.eventId,
      event: liveRawEvent,
      lastSnapshotId: currentSnapshotId,
      remainingCandles: MAX_MEMORY_CANDLES,
      heldCandles: 0,
    };
  }

  return result;
}

export default evaluatePullback;