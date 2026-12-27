/**
 * 02_Reversion.ts — CAPA 6 — NEXUS EUR/USD (scalping M5, 4–15 pips)
 *
 * Neurona de estrategia: REVERSIÓN (la tendencia anterior murió).
 * No detecta reversiones: recibe lo que detectaron TacticalReversalCluster (M15)
 * y OperationalReversalCluster (M5) a través del ReversionOrchestrator, da el
 * VEREDICTO y, si procede, propone BUY/SELL con el detalle que K1 necesita.
 *
 * Diseño: "NEXUS — Diseño de la neurona 02_reversion (Capa 6)".
 *
 * PRINCIPIOS
 *   - M5 manda: la entrada sale del evento de M5. Un evento solo de M15 hace
 *     ESPERAR a que M5 hable.
 *   - Entradas rápidas: se puede entrar al inicio de la reversión (DETECTED /
 *     DEVELOPING) si hay tesis de agotamiento; CONFIRMED también entra.
 *   - H1 y M15 Trend aportan contexto; no vetan la entrada M5 por alineación.
 *   - Structure informa distancias a muros; K2 realiza la evaluación geométrica.
 *   - Trend M5 (fuerza/agotamiento) se registra como telemetría, nunca como filtro.
 *   - Sin votos ni pesos: compuertas en orden, cada una deja su registro.
 *   - Sin inventar metadata: dato crítico ausente → MISSING_CRITICAL_METADATA.
 *   - Síncrona, sin await. Solo conserva temporalmente el evento CONFIRMED si
 *     el clúster deja de emitirlo mientras la neurona espera confirmación.
 *
 * HECHOS DEL CLUSTER QUE CONDICIONAN LA NEURONA
 *   - Los eventos resueltos (CONFIRMED / INVALIDATED / EXPIRED) salen UN solo
 *     ciclo en M5 (el cluster M15 repite su último estado hasta cerrar otra
 *     vela M15). Por eso FALLIDA / DESVANECIDA / CONFIRMADA son pulsos.
 *   - `eventActive` es false en CONFIRMED: la neurona decide por `phase`.
 *   - El cluster no expone nivel protegido, extremo de referencia ni
 *     desplazamiento: "ya es tarde" solo se acota por edad en velas y espacio.
 *   - C4 no dispone de una confianza de régimen medida: reporta 0.0. La neurona
 *     no usa esa confianza para alterar el veredicto.
 *   - La evidencia canónica de presión es `pricePressure` / `pressureScore`;
 *     `priceRejection` / `rejectionScore` se conservan en C4 solo como alias.
 *
 * Todos los parámetros de DEFAULT_CONFIG son INICIALES y deben calibrarse.
 */

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA
// ═══════════════════════════════════════════════════════════════════════

export type ReversalVerdict =
  | 'REVERSION_CONFIRMADA'
  | 'REVERSION_EN_CURSO'
  | 'REVERSION_FALLIDA'
  | 'REVERSION_DESVANECIDA'
  | 'SIN_REVERSION'
  | 'SOLO_M15_ESPERANDO_M5';

export type WaitingFor =
  | 'M5_REACTION'
  | 'REVERSAL_THESIS'
  | 'WALL_BREAK'
  | 'DIRECTION_ALIGNMENT' // @deprecated: conservado para compatibilidad; 02 ya no espera Direction.
  | 'TRIGGER_CONFIRMATION'
  | 'TRIGGER_TIMING'
  | 'MICROSTRUCTURE_CLEAN';

export type NotApplicableReason =
  | 'NO_REVERSAL_EVENT'
  | 'REVERSAL_FAILED_RESUMED'
  | 'REVERSAL_FADED'
  | 'M15_TREND_AGAINST'
  | 'M15_REVERSAL_AGAINST'
  | 'EVENT_STALE'
  /** @deprecated Conservado por compatibilidad; 02 ya no veta por Risk. */
  | 'HOSTILE_ENVIRONMENT'
  | 'NO_SPACE_FOR_SCALP' // @deprecated: conservado para compatibilidad; proximidad de muro ya no veta.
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

export interface NeuronaReversionOutput {
  neuron_id: '02_reversion';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: ReversalVerdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'REVERSAL_CONFIRMED' | 'REVERSAL_EARLY';
    why: string;
    reference_price: number;
    level: { side: 'SOPORTE' | 'RESISTENCIA'; zone_lower: number; zone_upper: number };
    event: {
      phase: string;
      confirmed: boolean;
      candles_tracked: number;
      first_detected_at: number;
      invalidation_level: number;
      evidence: Record<string, boolean | number>;
    };
    context: {
      h1_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_trend_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_event_relation: 'MISMA_DIRECCION' | 'OPUESTA' | 'SIN_EVENTO' | 'SIN_DATO';
      relation_label: string | null;
      m15_pullback_confluence?: boolean;
    };
    /** Datos informados para K1, no usados como compuerta. */
    audit: {
      reversal_quality: number | null;
      absorption_detected: number | null;
      reaction_persisting: boolean | null;
      trend_m5: {
        force_score: number | null;
        force_classification: 'FUERTE' | 'MODERADA' | 'DEBIL' | null;
        exhaustion_detected: boolean | null;
        exhaustion_score: number | null;
      };
    };
    k2_references: {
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

// ═══════════════════════════════════════════════════════════════════════
// ENTRADA Y CONFIGURACIÓN
// ═══════════════════════════════════════════════════════════════════════

/** Salidas de Capa 5. Se validan en tiempo de ejecución: llegan como unknown. */
export interface ReversionInput {
  reversion_state: unknown;
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  risk_state: unknown;
  direction_state?: unknown;
  pullback_state?: unknown;
}

export interface ReversionConfig {
  /** @deprecated Se conserva por compatibilidad; la neurona ya no veta por distancia al muro. */
  minFreeSpacePips: number;
  minTimingScore: number;
  /** fakeout, trampa de liquidez y manipulación deben ser menores. */
  maxMicrostructureRisk: number;
  /** Edad máxima (velas M5 seguidas) de un evento en curso para entrada temprana. */
  maxEventAgeCandlesEarly: number;
}

export const DEFAULT_CONFIG: Readonly<ReversionConfig> = Object.freeze({
  minFreeSpacePips: 3, // @deprecated: compatibilidad de configuración; no se utiliza como veto.
  minTimingScore: 0.45,
  maxMicrostructureRisk: 0.6,
  maxEventAgeCandlesEarly: 6,
});

// ═══════════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

const DIRS = ['ALCISTA', 'BAJISTA', 'LATERAL'] as const;
const TREND_FORCE_CLASSIFICATIONS = ['FUERTE', 'MODERADA', 'DEBIL'] as const;
const ENVIRONMENTS = ['clean', 'noisy', 'hostile'] as const;
const EVENT_DIRS = ['NONE', 'BULLISH', 'BEARISH'] as const;
const PHASES = ['NONE', 'DETECTED', 'DEVELOPING', 'CONFIRMED', 'INVALIDATED', 'EXPIRED'] as const;
const ALIVE_PHASES: readonly string[] = ['DETECTED', 'DEVELOPING', 'CONFIRMED'];
const ZONE_TYPES = ['SUPPORT', 'RESISTANCE'] as const;

type Dir = (typeof DIRS)[number];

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
  verdict: ReversalVerdict,
): NeuronaReversionOutput {
  return {
    neuron_id: '02_reversion',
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
  verdict: ReversalVerdict,
): NeuronaReversionOutput {
  return {
    neuron_id: '02_reversion',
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

const missing = (t: Trace, what: string): NeuronaReversionOutput => {
  t.add('DATA_MINIMUM', false, what, 'presente y válido', what);
  return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_REVERSION');
};

// ═══════════════════════════════════════════════════════════════════════
// LECTURA VALIDADA DEL EVENTO DE REVERSIÓN
// ═══════════════════════════════════════════════════════════════════════

type EventDirection = (typeof EVENT_DIRS)[number];
type Phase = (typeof PHASES)[number];

interface EventRead {
  eventId: string;
  direction: EventDirection;
  phase: Phase;
  /** Solo si direction !== 'NONE'. */
  zoneType: (typeof ZONE_TYPES)[number] | null;
  zoneLower: number;
  zoneUpper: number;
  candlesTracked: number;
  firstDetectedAt: number;
  invalidationLevel: number;
  evidence: Record<string, boolean | number>;
  reactionPersisting: boolean | null;
}

const EVIDENCE_BOOLS = [
  'structuralLocation',
  'overextension',
  'momentumExhaustion',
  'pricePressure',
  'structuralConfirmation',
] as const;
const EVIDENCE_SCORES = ['extensionScore', 'exhaustionScore', 'pressureScore', 'zoneDistanceAtr'] as const;

interface ConfirmedReversalMemoryEntry {
  eventId: string;
  operationalContext: Rec;
  lastSnapshotId: string;
  remainingCandles: number;
  heldCandles: number;
}

const MAX_MEMORY_CANDLES = 2;
let confirmedMemory: ConfirmedReversalMemoryEntry | null = null;
let closedConfirmed: { eventId: string; snapshotId: string } | null = null;

/** Limpia la memoria RAM de oportunidad post-CONFIRMED (uso en ciclo de vida y pruebas). */
export function resetReversionOpportunityMemory(): void {
  confirmedMemory = null;
  closedConfirmed = null;
}

function advanceConfirmedMemory(snapshotId: string): boolean {
  const memory = confirmedMemory;
  if (!memory) return false;
  if (snapshotId === memory.lastSnapshotId) return true;
  if (memory.remainingCandles <= 0) return false;
  memory.remainingCandles -= 1;
  memory.heldCandles += 1;
  memory.lastSnapshotId = snapshotId;
  return true;
}

function withSuppressedOperationalReversal(input: ReversionInput): ReversionInput {
  const rev = isRec(input.reversion_state) ? input.reversion_state : {};
  return {
    ...input,
    reversion_state: {
      ...rev,
      operational: {
        eventActive: false,
        detectionStatus: 'NO_REVERSAL_DETECTED',
        reversalEvent: { eventId: 'NONE', direction: 'NONE', phase: 'NONE' },
        evidence: {},
        evolution: { reactionPersisting: false },
      },
    },
  };
}

function withRestoredOperationalReversal(
  input: ReversionInput,
  memory: ConfirmedReversalMemoryEntry,
): ReversionInput {
  const rev = isRec(input.reversion_state) ? input.reversion_state : {};
  const savedCtx = memory.operationalContext;
  const savedEv = isRec(savedCtx.reversalEvent) ? savedCtx.reversalEvent : {};
  const restoredEv =
    memory.heldCandles > 0 && fin(savedEv.candlesTracked)
      ? { ...savedEv, candlesTracked: savedEv.candlesTracked + memory.heldCandles }
      : savedEv;

  return {
    ...input,
    reversion_state: {
      ...rev,
      operational: {
        ...savedCtx,
        reversalEvent: restoredEv,
      },
    },
  };
}

function isTickSnapshotConsistent(input: ReversionInput): { snapshotId: string | null; valid: boolean } {
  const rev = isRec(input.reversion_state) ? input.reversion_state : null;
  const st = isRec(input.structure_state) ? input.structure_state : null;
  const tr = isRec(input.trigger_state) ? input.trigger_state : null;
  const revId = rev && typeof rev.snapshotId === 'string' && rev.snapshotId.trim().length > 0 ? rev.snapshotId : null;
  const ids = [st?.snapshotId, revId, tr?.snapshotId];
  const valid = ids.every((s) => typeof s === 'string' && s.trim().length > 0 && s === ids[0]);
  return { snapshotId: revId, valid };
}

/** null = salida no utilizable (forma inválida). */
function readEvent(ctx: unknown): EventRead | null {
  if (!isRec(ctx) || !isRec(ctx.reversalEvent)) return null;
  const ev = ctx.reversalEvent;
  if (!oneOf(EVENT_DIRS, ev.direction) || !oneOf(PHASES, ev.phase)) return null;

  const base = {
    eventId: 'NONE',
    zoneType: null,
    zoneLower: 0,
    zoneUpper: 0,
    candlesTracked: 0,
    firstDetectedAt: 0,
    invalidationLevel: 0,
    evidence: {} as Record<string, boolean | number>,
    reactionPersisting: null as boolean | null,
  };
  if (ev.direction === 'NONE') {
    if (ev.phase !== 'NONE') return null;
    return { direction: 'NONE', phase: ev.phase, ...base };
  }
  // Un evento direccional nunca puede tener fase NONE.
  if (ev.phase === 'NONE') return null;

  if (
    !oneOf(ZONE_TYPES, ev.zoneType) ||
    !fin(ev.zoneLower) ||
    !fin(ev.zoneUpper) ||
    !fin(ev.candlesTracked) ||
    ev.candlesTracked < 0 ||
    !fin(ev.firstDetectedAt) ||
    !fin(ev.invalidationLevel)
  ) {
    return null;
  }
  if (!isRec(ctx.evidence)) return null;
  const evidence: Record<string, boolean | number> = {};
  for (const k of EVIDENCE_BOOLS) {
    const v = k === 'pricePressure'
      ? (Object.prototype.hasOwnProperty.call(ctx.evidence, 'pricePressure')
          ? ctx.evidence.pricePressure
          : ctx.evidence.priceRejection)
      : ctx.evidence[k];
    if (typeof v !== 'boolean') return null;
    evidence[k] = v;
  }
  for (const k of EVIDENCE_SCORES) {
    const v = k === 'pressureScore'
      ? (Object.prototype.hasOwnProperty.call(ctx.evidence, 'pressureScore')
          ? ctx.evidence.pressureScore
          : ctx.evidence.rejectionScore)
      : ctx.evidence[k];
    if (!fin(v)) return null;
    evidence[k] = v;
  }
  // Alias de lectura para consumidores históricos del objeto de evidencia.
  evidence.priceRejection = evidence.pricePressure;
  evidence.rejectionScore = evidence.pressureScore;
  const evolution = ctx.evolution;
  const rp = isRec(evolution) && typeof evolution.reactionPersisting === 'boolean'
    ? evolution.reactionPersisting
    : null;
  const eventId =
    typeof ev.eventId === 'string' && ev.eventId.trim().length > 0
      ? ev.eventId
      : `${ev.direction}:${ev.zoneType}:${ev.firstDetectedAt}`;

  return {
    eventId,
    direction: ev.direction,
    phase: ev.phase,
    zoneType: ev.zoneType,
    zoneLower: ev.zoneLower,
    zoneUpper: ev.zoneUpper,
    candlesTracked: ev.candlesTracked,
    firstDetectedAt: ev.firstDetectedAt,
    invalidationLevel: ev.invalidationLevel,
    evidence,
    reactionPersisting: rp,
  };
}

const sideOf = (d: EventDirection): 'BUY' | 'SELL' => (d === 'BULLISH' ? 'BUY' : 'SELL');
const trendWordOf = (d: EventDirection): Dir => (d === 'BULLISH' ? 'ALCISTA' : 'BAJISTA');

function relationTo(eventTrend: Dir, other: Dir): 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION' {
  if (other === 'LATERAL') return 'SIN_DIRECCION';
  return other === eventTrend ? 'A_FAVOR' : 'CONTRA';
}

// ═══════════════════════════════════════════════════════════════════════
// NEURONA
// ═══════════════════════════════════════════════════════════════════════

function evaluateReversionCore(
  input: ReversionInput,
  configOverrides: Partial<ReversionConfig> = {},
  fromMemory: boolean = false,
): NeuronaReversionOutput {
  const cfg: ReversionConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const t = new Trace();

  // ── 1. DATOS MÍNIMOS ───────────────────────────────────────────────────
  const { reversion_state, trend_state, structure_state, trigger_state, risk_state } =
    input ?? ({} as ReversionInput);

  if (!isRec(reversion_state)) return missing(t, 'reversion_state');
  if (!isRec(trend_state)) return missing(t, 'trend_state');
  if (!isRec(structure_state)) return missing(t, 'structure_state');
  if (!isRec(trigger_state)) return missing(t, 'trigger_state');
  if (!isRec(risk_state)) return missing(t, 'risk_state');

  // M5 manda: su contexto de reversión es obligatorio.
  const m5 = readEvent(reversion_state.operational);
  if (!m5) return missing(t, 'reversion_state.operational');

  // M15 es contexto: ausente o ilegible = aviso, no bloqueo.
  let m15: EventRead | null = null;
  if (reversion_state.tactical === null || reversion_state.tactical === undefined) {
    t.warn('REVERSION_M15_UNAVAILABLE');
  } else {
    m15 = readEvent(reversion_state.tactical);
    if (!m15) t.warn('REVERSION_M15_UNREADABLE');
  }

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
  // Observación viva de Trend M5. Los campos opcionales ausentes se registran
  // como null: esta metadata nunca es requisito ni condición de ejecución.
  const trendM5Audit = {
    force_score: fin(operationalRaw.force_score) ? operationalRaw.force_score : null,
    force_classification: oneOf(TREND_FORCE_CLASSIFICATIONS, operationalRaw.force_classification)
      ? operationalRaw.force_classification
      : null,
    exhaustion_detected: typeof operationalRaw.exhaustion_detected === 'boolean'
      ? operationalRaw.exhaustion_detected
      : null,
    exhaustion_score: fin(operationalRaw.exhaustion_score) ? operationalRaw.exhaustion_score : null,
  };

  if (!oneOf(ENVIRONMENTS, risk_state.environment_state) || typeof risk_state.risk_state !== 'string') {
    return missing(t, 'risk_state');
  }

  const impulse = trigger_state.impulse;
  const entryPrecision = trigger_state.entryPrecision;
  const micro = trigger_state.microstructure;
  if (!isRec(impulse) || typeof impulse.is_impulse_ready !== 'boolean' || typeof impulse.impulse_side !== 'string') {
    return missing(t, 'trigger_state.impulse');
  }
  if (!isRec(entryPrecision) || !fin(entryPrecision.execution_timing_score)) {
    return missing(t, 'trigger_state.entryPrecision');
  }
  if (
    !isRec(micro) ||
    !fin(micro.fakeout_probability) ||
    !fin(micro.liquidity_trap_risk) ||
    !fin(micro.manipulation_risk)
  ) {
    return missing(t, 'trigger_state.microstructure');
  }

  // Integridad del snapshot del tick (Structure, Reversion, Trigger): aviso.
  const tickIds = [structure_state.snapshotId, reversion_state.snapshotId, trigger_state.snapshotId];
  const tickOk = tickIds.every((s) => typeof s === 'string' && s === tickIds[0]);
  t.add('SNAPSHOT_TICK_CONSISTENT', tickOk, tickIds, 'Structure, Reversion y Trigger iguales', '*.snapshotId');
  if (!tickOk) {
    t.warn('SNAPSHOT_MISMATCH_TICK');
    return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_REVERSION');
  }

  t.add('DATA_MINIMUM', true, 'completos', 'presentes y válidos', 'capa5');
  t.add(
    'TREND_M5_OBSERVATION',
    null,
    trendM5Audit,
    'solo telemetría; no condiciona ni veta la entrada',
    'trend_state.operational_m5',
  );

  // ── 2. RIESGO (informativo; sin veto técnico) ─────────────────────────
  const hostile =
    risk_state.environment_state === 'hostile' ||
    risk_state.risk_state === 'SYSTEMIC_RISK_ELEVATED' ||
    risk_state.risk_state === 'TOXIC_VOLATILITY';
  t.add(
    'RISK_ENVIRONMENT',
    null,
    { environment_state: risk_state.environment_state, risk_state: risk_state.risk_state },
    'informativo; Risk no veta la evaluación técnica',
    'risk_state',
  );
  if (hostile) t.warn('RISK_ENVIRONMENT_HOSTILE');

  // ── 3. EVENTO (M5 manda) ───────────────────────────────────────────────
  const relationRaw = reversion_state.relation;
  const relationLabel =
    isRec(relationRaw) && typeof relationRaw.label === 'string' ? relationRaw.label : null;

  t.add(
    'REVERSAL_EVENT_M5',
    m5.direction !== 'NONE' ? true : null,
    { direction: m5.direction, phase: m5.phase },
    'evento M5 distinto de NONE',
    'reversion_state.operational.reversalEvent',
  );

  if (m5.direction === 'NONE') {
    if (m15 && m15.direction !== 'NONE' && ALIVE_PHASES.includes(m15.phase)) {
      t.add('REVERSAL_EVENT_M15', true, { direction: m15.direction, phase: m15.phase }, 'evento M15 en curso', 'reversion_state.tactical.reversalEvent');
      return seeking(t, ['M5_REACTION'], sideOf(m15.direction), 'SOLO_M15_ESPERANDO_M5');
    }
    if (m15 && m15.direction !== 'NONE') t.warn(`REVERSION_M15_EVENT_${m15.phase}`);
    return notApplicable(t, 'NO_REVERSAL_EVENT', 'SIN_REVERSION');
  }

  const side = sideOf(m5.direction);

  // ── 4. FASE: ¿SIGUE VIVO EL GIRO? ──────────────────────────────────────
  t.add(
    'EVENT_PHASE',
    m5.phase !== 'INVALIDATED' && m5.phase !== 'EXPIRED',
    m5.phase,
    'DETECTED, DEVELOPING o CONFIRMED',
    'reversion_state.operational.reversalEvent.phase',
  );
  if (m5.phase === 'INVALIDATED') return notApplicable(t, 'REVERSAL_FAILED_RESUMED', 'REVERSION_FALLIDA');
  if (m5.phase === 'EXPIRED') return notApplicable(t, 'REVERSAL_FADED', 'REVERSION_DESVANECIDA');

  const confirmed = m5.phase === 'CONFIRMED';
  const verdict: ReversalVerdict = confirmed ? 'REVERSION_CONFIRMADA' : 'REVERSION_EN_CURSO';

  if (fromMemory) {
    const invalidatedInMemory =
      m5.direction === 'BEARISH'
        ? price > m5.invalidationLevel
        : price < m5.invalidationLevel;
    t.add(
      'MEMORY_INVALIDATION_LEVEL',
      !invalidatedInMemory,
      { current_price: price, invalidationLevel: m5.invalidationLevel, direction: m5.direction },
      m5.direction === 'BEARISH' ? 'current_price ≤ invalidationLevel' : 'current_price ≥ invalidationLevel',
      'reversion_state.operational.reversalEvent.invalidationLevel',
    );
    if (invalidatedInMemory) return notApplicable(t, 'REVERSAL_FAILED_RESUMED', 'REVERSION_FALLIDA');
  }

  // ── 5. COHERENCIA: BEARISH ↔ SUPPORT (ruptura soporte alcista), BULLISH ↔ RESISTANCE (ruptura resistencia bajista)
  const coherent =
    (m5.direction === 'BEARISH' && m5.zoneType === 'SUPPORT') ||
    (m5.direction === 'BULLISH' && m5.zoneType === 'RESISTANCE');
  t.add(
    'EVENT_COHERENCE',
    coherent,
    { direction: m5.direction, zoneType: m5.zoneType },
    'BEARISH con SUPPORT; BULLISH con RESISTANCE (contrato OperationalReversalCluster)',
    'reversion_state.operational.reversalEvent',
  );
  if (!coherent) {
    t.warn('EVENT_INCONSISTENT');
    return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_REVERSION');
  }

  // ── 6. EDAD DEL EVENTO (solo entrada temprana) ─────────────────────────
  if (!confirmed) {
    const fresh = m5.candlesTracked <= cfg.maxEventAgeCandlesEarly;
    t.add('EVENT_AGE', fresh, m5.candlesTracked, `≤ ${cfg.maxEventAgeCandlesEarly} velas`, 'reversion_state.operational.reversalEvent.candlesTracked');
    if (!fresh) return notApplicable(t, 'EVENT_STALE', verdict);
  } else {
    t.add('EVENT_AGE', true, m5.candlesTracked, 'CONFIRMED no se somete al tope', 'reversion_state.operational.reversalEvent.candlesTracked');
  }

  // Único veto M15 permitido: una reversión activa en dirección contraria.
  // Trend M15 es geometría/contexto y no condiciona la entrada M5.
  const m15RevContra =
    m15 !== null &&
    m15.direction !== 'NONE' &&
    ALIVE_PHASES.includes(m15.phase) &&
    m15.direction !== m5.direction;
  t.add(
    'M15_REVERSAL_ALIGNMENT',
    !m15RevContra,
    m15 && m15.direction !== 'NONE'
      ? { direction: m15.direction, phase: m15.phase, opposing_m5: m15RevContra }
      : 'NONE',
    'sin reversión M15 viva en dirección contraria',
    'reversion_state.tactical.reversalEvent',
  );
  if (m15RevContra) {
    t.warn('M15_REVERSAL_OPPOSITE_CONTEXT');
    return notApplicable(t, 'M15_REVERSAL_AGAINST', verdict);
  }

  // Jerarquía M15 sobre M5: no operar reversión M5 contra Trend M15 direccional
  // salvo que M15 tenga reversión viva en la misma dirección.
  const expectedM15Dir = trendWordOf(m5.direction);
  const m15RevSameDirAlive =
    m15 !== null &&
    m15.direction === m5.direction &&
    ALIVE_PHASES.includes(m15.phase);
  const m15Aligned =
    m15Dir === 'LATERAL' ||
    expectedM15Dir === m15Dir ||
    m15RevSameDirAlive;
  t.add(
    'M15_TREND_ALIGNMENT',
    m15Aligned,
    { m15_trend: m15Dir, m5_reversal: m5.direction, m15_reversal_same_dir: m15RevSameDirAlive },
    'M15 LATERAL, a favor de M5, o con reversión M15 viva en la misma dirección',
    'trend_state.tactical_m15.trend_direction',
  );
  if (!m15Aligned) {
    return notApplicable(t, 'M15_TREND_AGAINST', verdict);
  }

  // Confluencia opcional: Pullback M15 en AT_DESTINATION/COMPLETED en la misma dirección que el giro M5
  let hasPullbackContext = false;
  let m15PullbackConfluence = false;
  if (isRec(input.pullback_state) && isRec(input.pullback_state.tactical) && isRec(input.pullback_state.tactical.pullback_event)) {
    hasPullbackContext = true;
    const pbTac = input.pullback_state.tactical.pullback_event;
    m15PullbackConfluence =
      pbTac.exists === true &&
      (pbTac.phase === 'AT_DESTINATION' || pbTac.phase === 'COMPLETED') &&
      pbTac.trend_direction === expectedM15Dir;
    t.add(
      'M15_PULLBACK_CONFLUENCE',
      m15PullbackConfluence,
      { exists: pbTac.exists ?? null, phase: pbTac.phase ?? null, trend_direction: pbTac.trend_direction ?? null, expected: expectedM15Dir },
      'Pullback M15 en AT_DESTINATION/COMPLETED a favor del giro M5',
      'pullback_state.tactical.pullback_event',
    );
  }

  // ── 7. ESPACIO LIBRE ───────────────────────────────────────────────────
  // Campo null = el cluster no detecta obstáculo en esa dirección. Un contexto
  // sin registro es dato faltante. Los tres campos en null NO prueban que no
  // haya muro (también ocurre sin niveles S/R): Missing > Fake.
  const up = side === 'BUY';
  const spaceKeys: ReadonlyArray<[WallContext, string, string]> = [
    ['H1', 'macro', up ? 'macro_upside_structural_space_pips' : 'macro_downside_structural_space_pips'],
    ['M15', 'tactical', up ? 'tactical_upside_structural_space_pips' : 'tactical_downside_structural_space_pips'],
    ['M5', 'operational', up ? 'operational_upside_structural_space_pips' : 'operational_downside_structural_space_pips'],
  ];
  let freeSpace: number | null = null;
  let limiting: WallContext | null = null;
  let anyNumericSpace = false;
  const spaces: Record<string, number | null> = {};
  for (const [name, key, field] of spaceKeys) {
    const ctx = structure_state[key];
    if (!isRec(ctx)) return missing(t, `structure_state.${key}`);
    const v = ctx[field];
    if (v === null) {
      spaces[name] = null;
    } else if (fin(v) && v >= 0) {
      anyNumericSpace = true;
      spaces[name] = v;
      // M5 no veta la entrada por espacio en Capa 6; K2 decide los muros operacionales.
      if (name !== 'M5' && (freeSpace === null || v < freeSpace)) {
        freeSpace = v;
        limiting = name;
      }
    } else {
      return missing(t, `structure_state.${key}.${field}`);
    }
  }
  if (!anyNumericSpace) return missing(t, 'structure_state.*_structural_space_pips (null en H1, M15 y M5)');
  // La distancia se informa; la neurona no juzga si el muro puede atravesarse.
  // K2 dispone de la geometría completa y decide la viabilidad del recorrido.
  t.add(
    'FREE_SPACE',
    null,
    { ...spaces, limiting },
    'informativo; sin umbral de veto; K2 evalúa la geometría',
    `structure_state.*.${up ? 'upside' : 'downside'}_structural_space_pips`,
  );

  // ── ESCENARIO BASE VÁLIDO: confirmaciones (se acumulan todas) ──────────
  const waiting: WaitingFor[] = [];
  const addWaiting = (w: WaitingFor): void => {
    if (!waiting.includes(w)) waiting.push(w);
  };

  // 7b. Cruce efectivo del muro: no aprobar reversión antes o dentro de la zona S/R.
  const wallBroken = side === 'SELL' ? price < m5.zoneLower : price > m5.zoneUpper;
  t.add(
    'WALL_BREAK',
    wallBroken,
    { current_price: price, zoneLower: m5.zoneLower, zoneUpper: m5.zoneUpper, direction: m5.direction },
    side === 'SELL' ? 'current_price < zoneLower' : 'current_price > zoneUpper',
    'reversion_state.operational.reversalEvent',
  );
  if (!wallBroken) addWaiting('WALL_BREAK');

  // 8. Tesis de agotamiento (solo entrada temprana)
  if (!confirmed) {
    const thesis = m5.evidence.momentumExhaustion === true || m5.evidence.structuralConfirmation === true;
    t.add(
      'EXHAUSTION_THESIS',
      thesis,
      { momentumExhaustion: m5.evidence.momentumExhaustion, structuralConfirmation: m5.evidence.structuralConfirmation },
      'momentumExhaustion o structuralConfirmation',
      'reversion_state.operational.evidence',
    );
    if (!thesis) addWaiting('REVERSAL_THESIS');
  } else {
    t.add('EXHAUSTION_THESIS', true, 'CONFIRMED', 'no aplica en CONFIRMED', 'reversion_state.operational.reversalEvent.phase');
  }

  // 9. Gatillo: el impulso operativo se evalúa mediante Trigger, no Direction.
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
  t.add('TRIGGER_TIMING', timingOk, timing, `≥ ${cfg.minTimingScore}`, 'trigger_state.entryPrecision.execution_timing_score');
  if (!timingOk) addWaiting('TRIGGER_TIMING');

  // 10. Microestructura
  const microRisks = {
    fakeout_probability: micro.fakeout_probability,
    liquidity_trap_risk: micro.liquidity_trap_risk,
    manipulation_risk: micro.manipulation_risk,
  };
  const microOk = Object.values(microRisks).every((r) => r < cfg.maxMicrostructureRisk);
  t.add('MICROSTRUCTURE_CLEAN', microOk, microRisks, `todos < ${cfg.maxMicrostructureRisk}`, 'trigger_state.microstructure');
  if (!microOk) addWaiting('MICROSTRUCTURE_CLEAN');

  if (waiting.length > 0) return seeking(t, waiting, side, verdict);

  // ── ENTRY_FOUND ────────────────────────────────────────────────────────
  const eventTrend = trendWordOf(m5.direction);
  const levelSide = m5.zoneType === 'SUPPORT' ? 'SOPORTE' : 'RESISTENCIA';

  let m15EventRelation: 'MISMA_DIRECCION' | 'OPUESTA' | 'SIN_EVENTO' | 'SIN_DATO';
  if (!m15) m15EventRelation = 'SIN_DATO';
  else if (m15.direction === 'NONE' || !ALIVE_PHASES.includes(m15.phase)) m15EventRelation = 'SIN_EVENTO';
  else m15EventRelation = m15.direction === m5.direction ? 'MISMA_DIRECCION' : 'OPUESTA';

  const why = confirmed
    ? `Reversión ${m5.direction} CONFIRMADA en M5 sobre ${levelSide.toLowerCase()} (${m5.zoneLower}–${m5.zoneUpper}); invalida en ${m5.invalidationLevel}. ${spaceText(freeSpace, limiting)} y gatillo ${expectedSide} confirmado.`
    : `Inicio de reversión ${m5.direction} en M5 sobre ${levelSide.toLowerCase()} (${m5.zoneLower}–${m5.zoneUpper}), fase ${m5.phase} con ${m5.candlesTracked} vela(s) de seguimiento y tesis de agotamiento; aún sin confirmar, invalida en ${m5.invalidationLevel}. ${spaceText(freeSpace, limiting)} y gatillo ${expectedSide} confirmado.`;

  return {
    neuron_id: '02_reversion',
    status: 'ENTRY_FOUND',
    verdict,
    entry: {
      direction: side,
      motivo: confirmed ? 'REVERSAL_CONFIRMED' : 'REVERSAL_EARLY',
      why,
      reference_price: price,
      level: { side: levelSide, zone_lower: m5.zoneLower, zone_upper: m5.zoneUpper },
      event: {
        phase: m5.phase,
        confirmed,
        candles_tracked: m5.candlesTracked,
        first_detected_at: m5.firstDetectedAt,
        invalidation_level: m5.invalidationLevel,
        evidence: m5.evidence,
      },
      context: {
        h1_relation: relationTo(eventTrend, h1Dir),
        m15_trend_relation: relationTo(eventTrend, m15Dir),
        m15_event_relation: m15EventRelation,
        relation_label: relationLabel,
        ...(hasPullbackContext ? { m15_pullback_confluence: m15PullbackConfluence } : {}),
      },
      audit: {
        reversal_quality: fin(entryPrecision.reversal_quality) ? entryPrecision.reversal_quality : null,
        absorption_detected: fin(micro.absorption_detected) ? micro.absorption_detected : null,
        reaction_persisting: m5.reactionPersisting,
        trend_m5: trendM5Audit,
      },
      k2_references: {
        invalidation_price: m5.invalidationLevel,
        limiting_wall_context: limiting,
        free_space_pips: freeSpace,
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

/**
 * Envuelve `evaluateReversionCore` con una memoria RAM temporal acotada
 * (máximo 2 velas M5 cerradas nuevas) únicamente para un evento `CONFIRMED`
 * que dejó de emitir el clúster mientras esperaba confirmación de gatillo
 * o microestructura. Toda la demás metadata se lee fresca del ciclo.
 */
export function evaluateReversion(
  input: ReversionInput,
  configOverrides: Partial<ReversionConfig> = {},
): NeuronaReversionOutput {
  const safeInput = input ?? ({} as ReversionInput);
  const revState = isRec(safeInput.reversion_state) ? safeInput.reversion_state : null;
  const currentOperational = revState ? revState.operational : null;
  const liveRead = readEvent(currentOperational);
  const tick = isTickSnapshotConsistent(safeInput);
  if (!tick.valid) {
    const trace = new Trace();
    trace.add(
      'SNAPSHOT_TICK_CONSISTENT',
      false,
      'Structure, Reversion y Trigger no comparten snapshotId válido',
      'mismo snapshotId no vacío',
      '*.snapshotId',
    );
    trace.warn('SNAPSHOT_MISMATCH_TICK');
    return notApplicable(trace, 'MISSING_CRITICAL_METADATA', 'SIN_REVERSION');
  }

  if (liveRead && liveRead.direction !== 'NONE' && closedConfirmed && closedConfirmed.eventId !== liveRead.eventId) {
    if (confirmedMemory && confirmedMemory.eventId !== liveRead.eventId) {
      confirmedMemory = null;
    }
    closedConfirmed = null;
  } else if (liveRead && liveRead.direction !== 'NONE' && confirmedMemory && confirmedMemory.eventId !== liveRead.eventId) {
    confirmedMemory = null;
  }

  let effectiveInput = safeInput;
  let suppressedByClose = false;
  if (
    liveRead &&
    liveRead.direction !== 'NONE' &&
    liveRead.phase === 'CONFIRMED' &&
    closedConfirmed &&
    closedConfirmed.eventId === liveRead.eventId &&
    tick.snapshotId !== null &&
    tick.snapshotId !== closedConfirmed.snapshotId
  ) {
    effectiveInput = withSuppressedOperationalReversal(safeInput);
    suppressedByClose = true;
  }

  let restoredFromMemory = false;
  let activeConfirmedEventId: string | null =
    liveRead && liveRead.direction !== 'NONE' && liveRead.phase === 'CONFIRMED' && !suppressedByClose
      ? liveRead.eventId
      : null;

  if (
    !suppressedByClose &&
    liveRead?.direction === 'NONE' &&
    confirmedMemory &&
    tick.valid &&
    tick.snapshotId !== null
  ) {
    if (advanceConfirmedMemory(tick.snapshotId)) {
      effectiveInput = withRestoredOperationalReversal(safeInput, confirmedMemory);
      restoredFromMemory = true;
      activeConfirmedEventId = confirmedMemory.eventId;
    } else {
      closedConfirmed = { eventId: confirmedMemory.eventId, snapshotId: tick.snapshotId };
      confirmedMemory = null;
    }
  }

  const result = evaluateReversionCore(effectiveInput, configOverrides, restoredFromMemory);

  if (result.status === 'ENTRY_FOUND') {
    if (activeConfirmedEventId && tick.snapshotId) {
      closedConfirmed = { eventId: activeConfirmedEventId, snapshotId: tick.snapshotId };
      confirmedMemory = null;
    }
    return result;
  }

  if (result.status === 'NOT_APPLICABLE') {
    const terminalReasons: readonly NotApplicableReason[] = [
      'REVERSAL_FAILED_RESUMED',
      'REVERSAL_FADED',
      'M15_REVERSAL_AGAINST',
      'EVENT_STALE',
      'HOSTILE_ENVIRONMENT',
    ];
    if (result.not_applicable_reason && terminalReasons.includes(result.not_applicable_reason)) {
      if (confirmedMemory) {
        if (tick.snapshotId) {
          closedConfirmed = { eventId: confirmedMemory.eventId, snapshotId: tick.snapshotId };
        }
        confirmedMemory = null;
      }
    }
    return result;
  }

  if (
    result.status === 'SEEKING_ENTRY' &&
    !restoredFromMemory &&
    liveRead &&
    liveRead.direction !== 'NONE' &&
    liveRead.phase === 'CONFIRMED' &&
    isRec(currentOperational) &&
    tick.valid &&
    tick.snapshotId !== null
  ) {
    confirmedMemory = {
      eventId: liveRead.eventId,
      operationalContext: currentOperational,
      lastSnapshotId: tick.snapshotId,
      remainingCandles: MAX_MEMORY_CANDLES,
      heldCandles: 0,
    };
  }

  return result;
}

export default evaluateReversion;
