/**
 * 01_TrendContinua.ts — CAPA 6 — NEXUS EUR/USD (scalping M5, 4–15 pips)
 *
 * Neurona de estrategia: CONTINUACIÓN DE TENDENCIA YA FORMADA.
 * Responde una sola pregunta: ¿hay una entrada ahora en una tendencia continua?
 * ¿BUY o SELL? ¿Dónde y por qué?
 *
 * Diseño: "NEXUS — Diseño de la neurona 01_trend_continua (Capa 6)".
 *
 * QUÉ HACE
 *   - Lee solo la salida de los orquestadores de Capa 5 que necesita
 *     (Trend, PullbackTrend, Structure, Reversion, Trigger, Risk, Volatility).
 *   - Evalúa compuertas en orden fijo. Sin votos, sin pesos.
 *   - Cada compuerta deja un registro en `checks` (valor, umbral, fuente).
 *
 * QUÉ NO HACE
 *   - No calcula SL, TP ni R:R (eso es K2). Verifica que exista espacio.
 *   - No inventa metadata: si falta un campo necesario → NOT_APPLICABLE con
 *     MISSING_CRITICAL_METADATA. Un valor null nunca se convierte en cero.
 *   - No conoce a K1 ni lo necesita.
 *   - No guarda estado entre ciclos. Síncrono, sin await.
 *
 * LIMITACIÓN CONOCIDA
 *   Los eventos CHoCH en `structure_state` vienen con `event_timestamp: null` y
 *   `source_bar_index: null` porque el motor productor no entrega antigüedad.
 *   Sin lector externo `config.isContraryChochRecent`, un array vacío confirma
 *   ausencia de CHoCH (`passed = true`), y un CHoCH contrario sin edad
 *   verificable queda en `passed = null` + aviso `CHOCH_CONTRARY_UNVERIFIED_AGE`.
 *
 * Todos los parámetros de DEFAULT_CONFIG son INICIALES y deben calibrarse.
 */

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA
// ═══════════════════════════════════════════════════════════════════════

export type ContinuityStatus = 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';

export type WaitingFor =
  | 'M5_REALIGN_WITH_M15'
  | 'PULLBACK_DEEPER'
  | 'PRICE_TO_LEVEL'
  | 'TRIGGER_CONFIRMATION'
  | 'TRIGGER_TIMING'
  | 'MICROSTRUCTURE_CLEAN'
  | 'VOLATILITY_RESOLVE';

export type NotApplicableReason =
  /** @deprecated Conservado por compatibilidad; 01 ya no veta por Risk. */
  | 'HOSTILE_ENVIRONMENT'
  | 'RANGE_CONTEXT'
  | 'DIRECTION_CONFLICT'
  | 'TREND_EXHAUSTED'
  | 'WEAK_TREND_FORCE'
  | 'REVERSION_ACTIVE_AGAINST'
  | 'CHOCH_AGAINST'
  | 'PROTECTED_LEVEL_BROKEN'
  | 'PULLBACK_BROKEN_DEEP'
  | 'NO_COMPLETED_IMPULSE'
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

export interface NeuronaContinuidadOutput {
  neuron_id: '01_trend_continua';
  status: ContinuityStatus;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'PULLBACK_RETEST' | 'CONTINUATION_DIRECT';
    why: string;
    reference_price: number;
    context: {
      h1: string;
      h1_subtype: string;
      m15: string;
      m5: string;
      table_row: number;
    };
    k2_references: {
      invalidation_price: number | null;
      limiting_wall_context: WallContext | null;
      free_space_pips: number | null;
      pullback_ratio: number | null;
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
export interface TrendContinuaInput {
  trend_state: unknown;
  pullback_trend_state: unknown;
  structure_state: unknown;
  reversion_state: unknown;
  trigger_state: unknown;
  volatility_state?: unknown;
}

export interface TrendContinuaConfig {
  /** Espacio libre mínimo hacia el muro más cercano, en pips. */
  minFreeSpacePips: number;
  /** Por debajo: todavía no hay retroceso utilizable. */
  retracementMin: number;
  /** Fin de la zona estándar de retroceso. */
  retracementStdMax: number;
  /** Fin de la zona profunda; por encima, la tendencia se da por rota. */
  retracementDeepMax: number;
  minTimingScore: number;
  /** fakeout, trampa de liquidez y manipulación deben ser menores. */
  maxMicrostructureRisk: number;
  /** Tolerancia de cercanía a un soporte/resistencia, en múltiplos de ATR. */
  levelToleranceAtr: number;
  /** Subtipos de H1 LATERAL que permiten operar. */
  operableH1LateralSubtypes: readonly string[];
  /** Con H1 LATERAL, fuerza DEBIL en M15/M5 bloquea (si no, solo aviso). */
  blockWeakForceWhenH1Lateral: boolean;
  /**
   * Lector del CHoCH contrario reciente. Devuelve true/false, o null si el
   * evento no es verificable. Sin lector, la compuerta queda no verificada.
   */
  isContraryChochRecent?: (
    events: unknown,
    d: 1 | -1,
    context: 'M15' | 'M5',
  ) => boolean | null;
}

export const DEFAULT_CONFIG: Readonly<TrendContinuaConfig> = Object.freeze({
  minFreeSpacePips: 3,
  retracementMin: 0.236,
  retracementStdMax: 0.618,
  retracementDeepMax: 0.786,
  minTimingScore: 0.45,
  maxMicrostructureRisk: 0.6,
  levelToleranceAtr: 1.0,
  // [REPARACIÓN 2026-12-01] MacroTrendCluster emite SIEMPRE 'INDETERMINADO' cuando H1 es LATERAL
  // (no clasifica subtipos). Sin 'INDETERMINADO' la fila 2 (H1 lateral + M15 y M5 en la misma
  // dirección) nunca podía activarse.
  operableH1LateralSubtypes: Object.freeze(['RANGO_OPERABLE', 'SALIENDO_DE_RANGO', 'INDETERMINADO']),
  blockWeakForceWhenH1Lateral: true,
});

// ═══════════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

const PIP = 10_000;
const DIRS = ['ALCISTA', 'BAJISTA', 'LATERAL'] as const;
const PHASES = ['INICIO', 'CONTINUACION', 'AGOTAMIENTO'] as const;
const FORCES = ['FUERTE', 'MODERADA', 'DEBIL'] as const;
const MACRO_EXHAUSTION = ['NINGUNO', 'BAJO', 'MEDIO', 'ALTO', 'CRITICO'] as const;
const REVERSAL_DIRS = ['NONE', 'BULLISH', 'BEARISH'] as const;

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

function notApplicable(t: Trace, reason: NotApplicableReason): NeuronaContinuidadOutput {
  return {
    neuron_id: '01_trend_continua',
    status: 'NOT_APPLICABLE',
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
): NeuronaContinuidadOutput {
  return {
    neuron_id: '01_trend_continua',
    status: 'SEEKING_ENTRY',
    entry: null,
    waiting_for: waiting,
    seeking_direction: direction,
    not_applicable_reason: null,
    checks: t.checks,
    warnings: t.warnings,
  };
}

const missing = (t: Trace, what: string): NeuronaContinuidadOutput => {
  t.add('DATA_MINIMUM', false, what, 'presente y válido', what);
  return notApplicable(t, 'MISSING_CRITICAL_METADATA');
};

// ═══════════════════════════════════════════════════════════════════════
// LECTURA VALIDADA DE LOS CONTRATOS
// ═══════════════════════════════════════════════════════════════════════

interface Timeframe {
  dir: Dir;
  phase: (typeof PHASES)[number];
  force: (typeof FORCES)[number];
  exhausted: boolean;
}

function readTimeframe(v: unknown): Timeframe | null {
  if (!isRec(v)) return null;
  if (!oneOf(DIRS, v.trend_direction)) return null;
  if (!oneOf(PHASES, v.trend_phase)) return null;
  if (!oneOf(FORCES, v.force_classification)) return null;
  if (typeof v.exhaustion_detected !== 'boolean') return null;
  return {
    dir: v.trend_direction,
    phase: v.trend_phase,
    force: v.force_classification,
    exhausted: v.exhaustion_detected,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// TABLA ESTÁNDAR DE TENDENCIAS (sección 3 del diseño)
// ═══════════════════════════════════════════════════════════════════════

type TableResult =
  | { kind: 'OPERABLE'; row: 1 | 2 }
  | { kind: 'WAIT'; row: 5 | 6 }
  | { kind: 'NO'; row: 3 | 4 | 7 | 8 | 9; reason: NotApplicableReason };

/** `d` es la dirección de M15. Las filas se espejan para el lado bajista. */
function classifyTable(
  h1: Dir,
  m15: Dir,
  m5: Dir,
  subtypeOperable: boolean,
): TableResult {
  if (m15 === 'LATERAL') return { kind: 'NO', row: 9, reason: 'RANGE_CONTEXT' };
  if (h1 !== 'LATERAL' && h1 !== m15) {
    return { kind: 'NO', row: 4, reason: 'DIRECTION_CONFLICT' };
  }
  if (m5 === m15) {
    if (h1 === m15) return { kind: 'OPERABLE', row: 1 };
    return subtypeOperable
      ? { kind: 'OPERABLE', row: 2 }
      : { kind: 'NO', row: 3, reason: 'RANGE_CONTEXT' };
  }
  if (m5 === 'LATERAL') {
    return h1 === m15
      ? { kind: 'WAIT', row: 6 }
      : { kind: 'NO', row: 8, reason: 'RANGE_CONTEXT' };
  }
  // M5 contra M15
  return h1 === m15
    ? { kind: 'WAIT', row: 5 }
    : { kind: 'NO', row: 7, reason: 'DIRECTION_CONFLICT' };
}

// ═══════════════════════════════════════════════════════════════════════
// NEURONA
// ═══════════════════════════════════════════════════════════════════════

export function evaluateTrendContinua(
  input: TrendContinuaInput,
  configOverrides: Partial<TrendContinuaConfig> = {},
): NeuronaContinuidadOutput {
  const cfg: TrendContinuaConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const t = new Trace();

  // ── 1. DATOS MÍNIMOS ───────────────────────────────────────────────────
  const { trend_state, pullback_trend_state, structure_state, reversion_state, trigger_state } = input ?? ({} as TrendContinuaInput);

  if (!isRec(trend_state)) return missing(t, 'trend_state');
  if (!isRec(pullback_trend_state)) return missing(t, 'pullback_trend_state');
  if (!isRec(structure_state)) return missing(t, 'structure_state');
  if (!isRec(reversion_state)) return missing(t, 'reversion_state');
  if (!isRec(trigger_state)) return missing(t, 'trigger_state');

  const macroRaw = trend_state.macro_h1;
  if (
    !isRec(macroRaw) ||
    !oneOf(DIRS, macroRaw.macro_trend_direction) ||
    typeof macroRaw.macro_lateral_subtype !== 'string' ||
    !oneOf(MACRO_EXHAUSTION, macroRaw.macro_exhaustion_level)
  ) {
    return missing(t, 'trend_state.macro_h1');
  }
  const h1 = macroRaw.macro_trend_direction;
  const h1Subtype = macroRaw.macro_lateral_subtype;
  const h1Exhaustion = macroRaw.macro_exhaustion_level;

  const m15 = readTimeframe(trend_state.tactical_m15);
  if (!m15) return missing(t, 'trend_state.tactical_m15');
  const m5 = readTimeframe(trend_state.operational_m5);
  const m5Raw = trend_state.operational_m5;
  if (!m5 || !isRec(m5Raw)) return missing(t, 'trend_state.operational_m5');
  const price = m5Raw.current_price;
  const atr = m5Raw.current_atr;
  if (!fin(price) || price <= 0 || !fin(atr) || atr <= 0) {
    return missing(t, 'trend_state.operational_m5.current_price/current_atr');
  }
  const atrPips = atr * PIP;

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

  // Integridad del snapshot:
  //   - Grupo tick/router: structure_state, reversion_state, trigger_state (snapshotId del pipeline).
  //   - Grupo M5: trend_state.snapshotId, operational_m5.snapshot_id y pullback_trend_state.snapshot_id
  //     coinciden entre sí ("M5-<ts>"). [REPARACIÓN 2026-12-01] trend_state ya no se compara con el
  //     grupo tick: TrendOrchestrator devuelve operational.snapshot_id, nunca el datoId del pipeline.
  const tickSnapshots = [
    structure_state.snapshotId,
    reversion_state.snapshotId,
    trigger_state.snapshotId,
  ];
  const tickOk = tickSnapshots.every((s) => typeof s === 'string' && s.trim().length > 0 && s === tickSnapshots[0]);
  const pbSnap = pullback_trend_state.snapshot_id;
  const m5Snap = m5Raw.snapshot_id;
  const m5SnapOk =
    typeof pbSnap === 'string' &&
    pbSnap.trim().length > 0 &&
    (typeof m5Snap !== 'string' || m5Snap === pbSnap) &&
    (typeof trend_state.snapshotId !== 'string' || trend_state.snapshotId === pbSnap);
  const snapshotsOk = tickOk && m5SnapOk;
  t.add(
    'SNAPSHOT_CONSISTENT',
    snapshotsOk,
    { tick: tickSnapshots, m5: { trend: trend_state.snapshotId ?? null, operational_m5: m5Snap ?? null, pullback: pbSnap } },
    'tick (structure/reversion/trigger) iguales entre sí; trend === operational_m5 === pullback',
    'orquestadores.snapshotId',
  );
  if (!snapshotsOk) t.warn('SNAPSHOT_MISMATCH');

  t.add('DATA_MINIMUM', true, 'completos', 'presentes y válidos', 'capa5');

  // ── 3. TABLA DE TENDENCIAS ─────────────────────────────────────────────
  const table = classifyTable(
    h1,
    m15.dir,
    m5.dir,
    cfgIncludes(cfg.operableH1LateralSubtypes, h1Subtype),
  );
  t.add(
    'TREND_TABLE',
    table.kind === 'OPERABLE' ? true : table.kind === 'WAIT' ? null : false,
    { h1, h1_subtype: h1Subtype, m15: m15.dir, m5: m5.dir, row: table.row },
    'fila operable',
    'trend_state.macro_h1/tactical_m15/operational_m5',
  );

  if (table.kind === 'NO') return notApplicable(t, table.reason);

  const d: 1 | -1 = m15.dir === 'ALCISTA' ? 1 : -1;
  const side: 'BUY' | 'SELL' = d === 1 ? 'BUY' : 'SELL';

  if (table.kind === 'WAIT') return seeking(t, ['M5_REALIGN_WITH_M15'], side);

  // ── 4. SALUD DE LA TENDENCIA ───────────────────────────────────────────
  const m15OnlyExhausted =
    (m15.exhausted || m15.phase === 'AGOTAMIENTO') &&
    !m5.exhausted &&
    m5.phase !== 'AGOTAMIENTO' &&
    h1Exhaustion !== 'CRITICO';
  const m5InicioOverridesM15Exhaustion =
    m15OnlyExhausted && m5.phase === 'INICIO' && m5.dir === m15.dir && m5.force !== 'DEBIL';
  const exhausted =
    m5.exhausted ||
    m5.phase === 'AGOTAMIENTO' ||
    h1Exhaustion === 'CRITICO' ||
    ((m15.exhausted || m15.phase === 'AGOTAMIENTO') && !m5InicioOverridesM15Exhaustion);
  t.add(
    'TREND_NOT_EXHAUSTED',
    !exhausted,
    {
      m15: { exhausted: m15.exhausted, phase: m15.phase },
      m5: { exhausted: m5.exhausted, phase: m5.phase },
      h1_exhaustion: h1Exhaustion,
    },
    'sin agotamiento (o solo M15 con M5 INICIO no DEBIL); H1 distinto de CRITICO',
    'trend_state',
  );
  if (exhausted) return notApplicable(t, 'TREND_EXHAUSTED');
  if (m5InicioOverridesM15Exhaustion) t.warn('M15_EXHAUSTION_OVERRIDE_BY_M5_INICIO');

  const weakM5 = m5.force === 'DEBIL';
  const weakM15 = m15.force === 'DEBIL';
  if (weakM5 || weakM15) {
    if (h1 === 'LATERAL' && cfg.blockWeakForceWhenH1Lateral && weakM5) {
      t.add('TREND_FORCE', false, { m15: m15.force, m5: m5.force }, 'M5 no DEBIL con H1 lateral', 'trend_state.force_classification');
      return notApplicable(t, 'WEAK_TREND_FORCE');
    }
    t.add('TREND_FORCE', true, { m15: m15.force, m5: m5.force }, weakM15 && !weakM5 ? 'M15 DEBIL tolerado con M5 activa: solo aviso' : 'H1 alineado: DEBIL solo aviso', 'trend_state.force_classification');
    t.warn(weakM15 && !weakM5 ? 'WEAK_M15_FORCE' : 'WEAK_FORCE');
  } else {
    t.add('TREND_FORCE', true, { m15: m15.force, m5: m5.force }, 'ninguna DEBIL', 'trend_state.force_classification');
  }

  // ── 5. REVERSIÓN EN CONTRA Y CHoCH CONTRARIO ───────────────────────────
  const contexts: ReadonlyArray<['M15' | 'M5', 'tactical' | 'operational']> = [
    ['M15', 'tactical'],
    ['M5', 'operational'],
  ];
  for (const [name, key] of contexts) {
    const c = reversion_state[key];
    if (c === null || c === undefined) {
      t.warn(`REVERSION_${name}_UNAVAILABLE`);
      t.add(`REVERSION_${name}`, null, null, 'sin evento contrario activo', `reversion_state.${key}`);
      continue;
    }
    if (
      !isRec(c) ||
      typeof c.eventActive !== 'boolean' ||
      !isRec(c.reversalEvent) ||
      !oneOf(REVERSAL_DIRS, c.reversalEvent.direction)
    ) {
      return missing(t, `reversion_state.${key}.reversalEvent`);
    }
    const rd = c.reversalEvent.direction;
    const isActive = c.eventActive;
    const contrary = isActive && ((d === 1 && rd === 'BEARISH') || (d === -1 && rd === 'BULLISH'));
    t.add(
      `REVERSION_${name}`,
      !contrary,
      { direction: rd, eventActive: isActive },
      'sin evento contrario activo a la tendencia',
      `reversion_state.${key}`,
    );
    if (contrary) return notApplicable(t, 'REVERSION_ACTIVE_AGAINST');
  }

  const chochSources: ReadonlyArray<['M15' | 'M5', 'tactical' | 'operational', string]> = [
    ['M15', 'tactical', 'tactical_choch_events'],
    ['M5', 'operational', 'operational_choch_events'],
  ];
  const contraryChochDir = d === 1 ? 'BEARISH' : 'BULLISH';
  for (const [name, key, field] of chochSources) {
    const ctx = structure_state[key];
    if (!isRec(ctx)) {
      t.warn(`STRUCTURE_${name}_UNAVAILABLE`);
      t.add(`CHOCH_${name}`, null, null, 'sin CHoCH contrario reciente', `structure_state.${key}.${field}`);
      continue;
    }
    const rawEvents = ctx[field];
    if (cfg.isContraryChochRecent) {
      const verdict = cfg.isContraryChochRecent(rawEvents, d, name);
      if (verdict === null) {
        t.warn('CHOCH_RECENCY_NOT_VERIFIED');
        t.add(`CHOCH_${name}`, null, 'no verificable por lector externo', 'sin CHoCH contrario reciente', `structure_state.${key}.${field}`);
        continue;
      }
      t.add(`CHOCH_${name}`, !verdict, verdict, 'sin CHoCH contrario reciente', `structure_state.${key}.${field}`);
      if (verdict) return notApplicable(t, 'CHOCH_AGAINST');
      continue;
    }

    if (!Array.isArray(rawEvents)) {
      t.warn('CHOCH_RECENCY_NOT_VERIFIED');
      t.add(`CHOCH_${name}`, null, 'campo no es array', 'sin CHoCH contrario reciente', `structure_state.${key}.${field}`);
      continue;
    }
    const hasContrary = rawEvents.some((ev) => isRec(ev) && ev.direction === contraryChochDir);
    if (!hasContrary) {
      t.add(`CHOCH_${name}`, true, rawEvents.length, 'sin CHoCH contrario en ventana', `structure_state.${key}.${field}`);
    } else {
      t.warn('CHOCH_CONTRARY_UNVERIFIED_AGE');
      t.add(`CHOCH_${name}`, null, { count: rawEvents.length, contrary: contraryChochDir }, 'CHoCH contrario sin timestamp/bar_index verificable', `structure_state.${key}.${field}`);
    }
  }

  // ── 6. PULLBACK: NIVEL PROTEGIDO Y PROFUNDIDAD ─────────────────────────
  const pbState = pullback_trend_state.pullback_state;
  if (pbState === 'NO_COMPLETED_IMPULSE') {
    t.add('PULLBACK_STATE', false, pbState, 'MEASURED', 'pullback_trend_state.pullback_state');
    return notApplicable(t, 'NO_COMPLETED_IMPULSE');
  }
  if (pbState !== 'MEASURED') {
    // NOT_APPLICABLE_LATERAL con M5 direccional contradice a Trend: dato inconsistente.
    return missing(t, 'pullback_trend_state.pullback_state');
  }
  t.add('PULLBACK_STATE', true, pbState, 'MEASURED', 'pullback_trend_state.pullback_state');

  const cur = pullback_trend_state.current_pullback;
  const prot = pullback_trend_state.protected_level;
  if (
    !isRec(cur) ||
    !fin(cur.retracement_ratio) ||
    cur.retracement_ratio < 0 ||
    typeof cur.price_beyond_extreme !== 'boolean'
  ) {
    return missing(t, 'pullback_trend_state.current_pullback');
  }
  if (!isRec(prot) || typeof prot.intact !== 'boolean' || !fin(prot.price) || !fin(prot.distance_pips)) {
    return missing(t, 'pullback_trend_state.protected_level');
  }
  const conf = pullback_trend_state.confirmed_pullback;
  let confirmedRatio = 0;
  if (conf !== null && conf !== undefined) {
    if (!isRec(conf) || !fin(conf.retracement_ratio) || conf.retracement_ratio < 0) {
      return missing(t, 'pullback_trend_state.confirmed_pullback');
    }
    confirmedRatio = conf.retracement_ratio;
  }

  const protectedOk = prot.intact && prot.distance_pips >= 0;
  t.add('PROTECTED_LEVEL', protectedOk, { intact: prot.intact, distance_pips: prot.distance_pips }, 'intacto y distancia ≥ 0', 'pullback_trend_state.protected_level');
  if (!protectedOk) return notApplicable(t, 'PROTECTED_LEVEL_BROKEN');

  const beyond = cur.price_beyond_extreme;
  const rRef = Math.max(cur.retracement_ratio, confirmedRatio);
  let pullbackBelowMin = false;

  if (beyond) {
    t.add('PULLBACK_DEPTH', true, { price_beyond_extreme: true }, 'continuación directa: sin retroceso que medir', 'pullback_trend_state.current_pullback');
    t.warn('EXTENDED_FROM_EXTREME');
  } else if (rRef > cfg.retracementDeepMax) {
    t.add('PULLBACK_DEPTH', false, rRef, `≤ ${cfg.retracementDeepMax}`, 'pullback_trend_state.current/confirmed_pullback');
    return notApplicable(t, 'PULLBACK_BROKEN_DEEP');
  } else if (rRef > cfg.retracementStdMax) {
    const deepOk = m15.force !== 'DEBIL';
    t.add('PULLBACK_DEPTH', deepOk, rRef, `zona profunda (${cfg.retracementStdMax}–${cfg.retracementDeepMax}) solo con M15 no DEBIL`, 'pullback_trend_state.current/confirmed_pullback');
    if (!deepOk) return notApplicable(t, 'PULLBACK_BROKEN_DEEP');
    t.warn('DEEP_PULLBACK');
  } else if (rRef < cfg.retracementMin) {
    pullbackBelowMin = true;
    t.add('PULLBACK_DEPTH', null, rRef, `≥ ${cfg.retracementMin}`, 'pullback_trend_state.current/confirmed_pullback');
  } else {
    t.add('PULLBACK_DEPTH', true, rRef, `${cfg.retracementMin}–${cfg.retracementStdMax}`, 'pullback_trend_state.current/confirmed_pullback');
  }

  // ── 7. ESPACIO LIBRE ───────────────────────────────────────────────────
  const spaceKeys: ReadonlyArray<[WallContext, string, string, string]> = [
    [
      'H1',
      'macro',
      d === 1 ? 'macro_upside_structural_space_pips' : 'macro_downside_structural_space_pips',
      d === 1 ? 'macro_upside_space_status' : 'macro_downside_space_status',
    ],
    [
      'M15',
      'tactical',
      d === 1 ? 'tactical_upside_structural_space_pips' : 'tactical_downside_structural_space_pips',
      d === 1 ? 'tactical_upside_space_status' : 'tactical_downside_space_status',
    ],
    [
      'M5',
      'operational',
      d === 1 ? 'operational_upside_structural_space_pips' : 'operational_downside_structural_space_pips',
      d === 1 ? 'operational_upside_space_status' : 'operational_downside_space_status',
    ],
  ];
  let freeSpace: number | null = null;
  let limiting: WallContext | null = null;
  let validSpaceContexts = 0;
  let openSkyContexts = 0;
  const spaces: Record<string, number | null> = {};
  for (const [name, key, field, statusField] of spaceKeys) {
    const ctx = structure_state[key];
    if (!isRec(ctx)) {
      spaces[name] = null;
      t.warn(`SPACE_${name}_UNAVAILABLE`);
      continue;
    }
    const v = ctx[field];
    const spaceStatus = ctx[statusField];
    if (fin(v) && v >= 0) {
      validSpaceContexts++;
      spaces[name] = v;
      // M5 no veta la entrada por espacio en Capa 6; K2 decide los muros operacionales.
      if (name !== 'M5' && (freeSpace === null || v < freeSpace)) {
        freeSpace = v;
        limiting = name;
      }
    } else if (v === null) {
      spaces[name] = null;
      if (spaceStatus === 'NO_OBSTACLE_DETECTED') {
        validSpaceContexts++;
        openSkyContexts++;
      } else if (spaceStatus === 'SR_DATA_MISSING') {
        t.warn(`SPACE_${name}_SR_MISSING`);
      } else {
        t.warn(`SPACE_${name}_UNAVAILABLE`);
      }
    } else if (v === undefined) {
      spaces[name] = null;
      t.warn(`SPACE_${name}_UNAVAILABLE`);
    } else {
      return missing(t, `structure_state.${key}.${field}`);
    }
  }
  if (freeSpace === null) {
    if (validSpaceContexts > 0 && (openSkyContexts > 0 || spaces.M5 !== null)) {
      t.warn('NO_LIMITING_WALL');
      t.add('FREE_SPACE', true, { ...spaces, limiting: null, status: 'NO_OBSTACLE_DETECTED' }, `sin muro limitante H1/M15 o ≥ ${cfg.minFreeSpacePips} pips`, `structure_state.*.${d === 1 ? 'upside' : 'downside'}_structural_space_pips`);
    } else {
      t.add('FREE_SPACE', null, { ...spaces, limiting: null }, `≥ ${cfg.minFreeSpacePips} pips (se requiere valor numérico o NO_OBSTACLE_DETECTED)`, `structure_state.*.${d === 1 ? 'upside' : 'downside'}_structural_space_pips`);
      return missing(t, 'structure_state.*_structural_space_pips (sin dato S/R válido)');
    }
  } else {
    const spaceOk = freeSpace >= cfg.minFreeSpacePips;
    t.add('FREE_SPACE', spaceOk, { ...spaces, limiting }, `≥ ${cfg.minFreeSpacePips} pips`, `structure_state.*.${d === 1 ? 'upside' : 'downside'}_structural_space_pips`);
    if (!spaceOk) return notApplicable(t, 'NO_SPACE_FOR_SCALP');
  }

  // ── ESCENARIO BASE VÁLIDO: confirmaciones (se acumulan todas) ──────────
  const waiting: WaitingFor[] = [];
  const addWaiting = (w: WaitingFor): void => {
    if (!waiting.includes(w)) waiting.push(w);
  };

  // Volatilidad
  const vol = isRec(input.volatility_state) ? input.volatility_state.tactical : undefined;
  if (isRec(vol) && typeof vol.volatility_state === 'string' && typeof vol.volatility_phase === 'string') {
    const unresolved = vol.volatility_state === 'COMPRESION' && vol.volatility_phase !== 'EXPANDING';
    t.add('VOLATILITY_RESOLVED', !unresolved, { state: vol.volatility_state, phase: vol.volatility_phase }, 'sin COMPRESION sin resolver', 'volatility_state.tactical');
    if (unresolved) addWaiting('VOLATILITY_RESOLVE');
  } else {
    t.warn('VOLATILITY_UNAVAILABLE');
    t.add('VOLATILITY_RESOLVED', null, null, 'sin COMPRESION sin resolver', 'volatility_state.tactical');
  }

  // Zona de pullback
  if (!beyond) {
    if (pullbackBelowMin) addWaiting('PULLBACK_DEEPER');
  }

  // Ubicación (solo motivo PULLBACK_RETEST)
  if (!beyond) {
    const distField = d === 1 ? 'distance_to_support_pips' : 'distance_to_resistance_pips';
    const dists: number[] = [];
    for (const key of ['operational', 'tactical'] as const) {
      const ctx = structure_state[key];
      const v = isRec(ctx) ? ctx[distField] : undefined;
      if (fin(v) && v >= 0) dists.push(v);
    }
    if (dists.length === 0) {
      t.warn('LOCATION_UNAVAILABLE');
      t.add('LEVEL_LOCATION', null, null, `≤ ${cfg.levelToleranceAtr} ATR`, `structure_state.*.${distField}`);
      addWaiting('PRICE_TO_LEVEL');
    } else {
      const nearest = Math.min(...dists);
      const tol = cfg.levelToleranceAtr * atrPips;
      const near = nearest <= tol;
      t.add('LEVEL_LOCATION', near, { nearest_pips: nearest, tolerance_pips: Number(tol.toFixed(2)) }, `≤ ${cfg.levelToleranceAtr} ATR`, `structure_state.*.${distField}`);
      if (!near) addWaiting('PRICE_TO_LEVEL');
    }
  }

  // Gatillo
  const expectedSide = d === 1 ? 'BULL' : 'BEAR';
  const expectedMicroDir = d === 1 ? 'ALCISTA' : 'BAJISTA';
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

  // Microestructura
  const microRisks = {
    fakeout_probability: micro.fakeout_probability,
    liquidity_trap_risk: micro.liquidity_trap_risk,
    manipulation_risk: micro.manipulation_risk,
  };
  const microOk = Object.values(microRisks).every((r) => r < cfg.maxMicrostructureRisk);
  t.add('MICROSTRUCTURE_CLEAN', microOk, microRisks, `todos < ${cfg.maxMicrostructureRisk}`, 'trigger_state.microstructure');
  if (!microOk) addWaiting('MICROSTRUCTURE_CLEAN');

  if (waiting.length > 0) return seeking(t, waiting, side);

  // ── ENTRY_FOUND ────────────────────────────────────────────────────────
  const motivo = beyond ? 'CONTINUATION_DIRECT' : 'PULLBACK_RETEST';
  const sideWord = d === 1 ? 'ALCISTA' : 'BAJISTA';
  const spaceText =
    freeSpace === null
      ? 'sin muros limitantes detectados'
      : `espacio libre de ${freeSpace} pips (límite: ${limiting})`;
  const why = beyond
    ? `Tendencia ${sideWord} (H1 ${h1}, M15 ${m15.dir}, M5 ${m5.dir}), precio por encima del último extremo confirmado, nivel protegido intacto en ${prot.price}, ${spaceText} y gatillo ${expectedSide} confirmado.`
    : `Tendencia ${sideWord} (H1 ${h1}, M15 ${m15.dir}, M5 ${m5.dir}), retroceso de ${(rRef * 100).toFixed(1)} % con nivel protegido intacto en ${prot.price}, precio junto a un nivel válido, ${spaceText} y gatillo ${expectedSide} confirmado con microestructura limpia.`;

  // Resolver invalidación estructural local para scalping: si prot.price quedó lejos en un tramo amplio
  // pero ya existe un pivote opuesto confirmado más reciente (LH en bajista / HL en alcista) a ≥ 1 ATR,
  // usar ese pivote para que N-GEO-04 y K2 evalúen el riesgo real del swing activo.
  let invalidationPrice = prot.price;
  const geomHist = isRec(m5Raw.geometry_history) ? m5Raw.geometry_history : null;
  const rawPivots = geomHist ? (d === -1 ? geomHist.ceilings : geomHist.floors) : null;
  if (Array.isArray(rawPivots)) {
    const validLabel = d === -1 ? 'LH' : 'HL';
    const protDist = Math.abs(prot.price - price);
    let bestDist = protDist;
    for (const pv of rawPivots) {
      if (!isRec(pv) || !fin(pv.price) || pv.label !== validLabel) continue;
      if (d === -1 ? pv.price <= price : pv.price >= price) continue;
      const dist = Math.abs(pv.price - price);
      if (dist >= atr && dist < bestDist) {
        bestDist = dist;
        invalidationPrice = pv.price;
      }
    }
    if (invalidationPrice !== prot.price) {
      t.warn('LOCAL_CONFIRMED_PIVOT_INVALIDATION');
    }
  }

  return {
    neuron_id: '01_trend_continua',
    status: 'ENTRY_FOUND',
    entry: {
      direction: side,
      motivo,
      why,
      reference_price: price,
      context: {
        h1,
        h1_subtype: h1Subtype,
        m15: m15.dir,
        m5: m5.dir,
        table_row: table.row,
      },
      k2_references: {
        invalidation_price: invalidationPrice,
        limiting_wall_context: limiting,
        free_space_pips: freeSpace,
        pullback_ratio: beyond ? null : rRef,
      },
    },
    waiting_for: [],
    seeking_direction: null,
    not_applicable_reason: null,
    checks: t.checks,
    warnings: t.warnings,
  };
}

function cfgIncludes(list: readonly string[], value: string): boolean {
  return list.includes(value);
}

export default evaluateTrendContinua;
