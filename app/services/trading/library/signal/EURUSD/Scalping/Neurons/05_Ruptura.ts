/**
 * 05_Ruptura.ts — CAPA 6 — NEXUS EUR/USD (scalping M5, 4–15 pips)
 *
 * Neurona de estrategia: RUPTURA DE MURO A FAVOR DE LA TENDENCIA.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * QUÉ ES Y DÓNDE ENCAJA
 * ════════════════════════════════════════════════════════════════════════════
 * Pareja de 03_Pullback. En tendencia, el precio llega a un muro (resistencia si
 * la tendencia es alcista, soporte si es bajista) y se queda chocando varias
 * velas M5. 02/03 se retiran ANTES del muro (NO_SPACE_FOR_SCALP) o su evento
 * caduca sin entrada; el precio queda oscilando contra el muro. Hay tres salidas:
 *
 *   RUPTURA_CONFIRMADA  El muro se rompe (cierres más allá + confirmación) y la
 *                       tendencia continúa. 05 ENTRA a favor de la tendencia.
 *                       Es el ÚNICO caso en que 05 entra.
 *   RECHAZADA           El precio retrocede desde el muro o falla la ruptura
 *                       varias veces. 05 se retira (esa rama es de pullback,
 *                       reversión o rebote).
 *   SIN_RESOLUCION      Sigue pegado al muro sin definirse hasta agotar la
 *                       ventana de vigilancia. 05 se retira.
 *
 * El tiempo chocando es información (el muro ya enmarca la decisión) pero NO
 * prueba que vaya a romper: 05 no apuesta, espera el cierre más allá del muro.
 *
 * Dirección de entrada = dirección de la tendencia:
 *   tendencia ALCISTA → muro = resistencia por encima → BUY al romperla
 *   tendencia BAJISTA → muro = soporte por debajo     → SELL al romperlo
 * (la neurona solo propone BUY/SELL con motivos y referencias; K1 juzga y K2
 * calcula SL/TP/RR).
 *
 * Diseño: proyecto NEXUS, doc `claude/05_Ruptura_DISENO.md`.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * DECISIONES TOMADAS (las 3 abiertas del diseño; el usuario no las respondió,
 * se usaron los valores recomendados — cambiarlas es cuestión de config/código)
 * ════════════════════════════════════════════════════════════════════════════
 *  1. 05 DETECTA LA PRESIÓN POR SÍ MISMA. No espera a 03: con 03 no se ve el caso
 *     "03 no vio ningún evento". La salida de 03 (`partner_pullback`) es OPCIONAL
 *     y solo sirve para no duplicar: si 03 ya entró en la misma dirección, 05
 *     cierra el muro (EVENT_ALREADY_HANDLED).
 *  2. M5 LATERAL → se toma la tendencia M15 como referencia (aviso REF_FROM_M15).
 *     Si ambas son LATERAL → NOT_APPLICABLE NO_TREND_REFERENCE.
 *  3. SIN RETEST: no se exige volver a probar el muro roto (los expertos lo ven
 *     opcional; retrasa y empeora el precio).
 *
 * ════════════════════════════════════════════════════════════════════════════
 * ACTIVACIÓN
 * ════════════════════════════════════════════════════════════════════════════
 * Sin lock de muro: lee el obstáculo M5 del lado de la tendencia
 * (operational_nearest_structural_resistance / _support). Si el cierre está a
 * ≤ pressAtr·ATR del borde cercano (o dentro de la zona) → bloquea el muro
 * (esa vela es la 1 de la ventana). Muro lejano → NO_PRESSURE sin memoria.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * FÓRMULAS (solo cierres P; ATR de M5)
 * ════════════════════════════════════════════════════════════════════════════
 *  BUY (resistencia):  N = zone_low (borde cercano) · F = zone_high (borde lejano)
 *  SELL (soporte):     N = zone_high                · F = zone_low
 *  presión   : |P llega| a ≤ pressAtr·ATR de N, o dentro de la zona, sin haber
 *              cerrado más allá. Cada vela nueva que lo cumple suma pressCount.
 *  ruptura   : P ≥ F + bufferAtr·ATR (BUY) / P ≤ F − bufferAtr·ATR (SELL).
 *              Cierres consecutivos más allá = breakCloses. Si el cierre vuelve
 *              dentro: breakCloses = 0 y failedBreaks += 1.
 *  confirmada: pressCount ≥ minPressCandles y (breakCloses ≥ confirmCloses, o
 *              breakCloses ≥ 1 con confirmación estructural independiente:
 *              resistance_breached / bullish_bos (BUY) · support_breached /
 *              bearish_bos (SELL) en breakout_pressure).
 *  rechazo   : P se aleja ≥ rejectAtr·ATR de N en contra, o failedBreaks ≥
 *              maxFailedBreaks. Terminal.
 *  perseguir : |P − F| ≤ maxChaseAtr·ATR, si no CHASE_TOO_LATE. Terminal.
 *  espacio   : H1/M15/M5 solo aportan información disponible; no vetan. K2 evalúa
 *              los muros posteriores y la viabilidad geométrica de la operación.
 *  confirmaciones: dirección M5 alineada, gatillo (impulso o micro-trigger sin
 *              agotamiento), timing ≥ minTimingScore, microestructura baja.
 *  aviso EXTENDED_MOVE_RISK si la tendencia M5 reporta exhaustion_detected (sin
 *              umbral numérico en las fuentes: solo aviso).
 *  ventana   : más de maxWatchCandles velas desde el bloqueo → SIN_RESOLUCION.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * HECHOS VERIFICADOS QUE CONDICIONAN EL DISEÑO
 * ════════════════════════════════════════════════════════════════════════════
 *  - Cada snapshotId nuevo es una vela M5 CERRADA (OperationalStructureCluster
 *    solo emite con candle_closed = true). Misma snapshot repetida no cuenta vela.
 *  - Los niveles rotos DESAPARECEN de la lista de obstáculos: por eso el muro se
 *    bloquea y se recuerda su zona. Con el muro ya roto el cluster reporta el
 *    espacio hasta el siguiente obstáculo.
 *  - Identidad del muro entre ciclos: solapamiento de zona (± zoneMatchAtr·ATR),
 *    no se fía de source_level_ref.
 *  - No hay máximos/mínimos de vela ni volumen: no se juzgan mechas ni cuerpos.
 *  - M5 declara tendencia con 1 HH + 1 HL (más sensible); M15 exige 2 + 2.
 *  - H1/M15/M5 no vetan por espacio: esa metadata es informativa; K2 evalúa los
 *    muros posteriores y la viabilidad geométrica de la operación.
 *  - Regla de entorno hostil igual que 03: environment hostile,
 *    SYSTEMIC_RISK_ELEVATED o TOXIC_VOLATILITY.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * MEMORIA (RAM de módulo, como 02/03/04)
 * ════════════════════════════════════════════════════════════════════════════
 *  - Un muro a la vez. Un muro nuevo (otra zona) sustituye al bloqueado si el
 *    precio aún no lo rompió.
 *  - Muro resuelto (entrada, rechazo, ventana, perseguir, 03 entró) queda en
 *    `closed` y no se reabre mientras siga siendo el mismo muro.
 *  - Entorno hostil o pérdida de la referencia de tendencia borran el lock.
 *  - `resetRupturaMemory()` limpia todo (arranque, replay, pruebas).
 *  - Si el replay retrocede en el tiempo sin reiniciar memoria, la neurona no lo
 *    detecta: debe llamarse a `resetRupturaMemory()`.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * INTEGRACIÓN Y LIMITACIONES
 * ════════════════════════════════════════════════════════════════════════════
 *  - Llamar después de 03 si se pasa `partner_pullback` (opcional).
 *  - Capa6Pipeline / SistemaNerviosoCapa6 hoy ejecutan las 16 neuronas antiguas:
 *    el cableado de las neuronas nuevas queda pendiente.
 *  - TacticalStructureCluster y MacroStructureCluster no estaban disponibles al
 *    diseñar: de M15/H1 solo se usan los pips de espacio libre.
 *  - Si el motor S/R regenera niveles con zonas distintas entre ciclos, el muro
 *    se vería como uno nuevo y reiniciaría la cuenta.
 *  - K1 deberá resolver contradicciones con las entradas de rebote desde el muro.
 *
 * Todos los parámetros de DEFAULT_CONFIG son INICIALES y deben calibrarse:
 * ninguna fuente de expertos da número de velas ni múltiplos de ATR.
 * Síncrona, sin await. Sin inventar metadata: dato crítico de la señal ausente →
 * MISSING_CRITICAL_METADATA (Missing > Fake). El espacio no es dato crítico.
 */

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA
// ═══════════════════════════════════════════════════════════════════════

export type RupturaVerdict =
  | 'RUPTURA_CONFIRMADA'
  | 'EN_PRESION'
  | 'RECHAZADA'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO';

export type WaitingFor =
  | 'WALL_BREAK'
  | 'BREAK_CONFIRMATION'
  /** @deprecated Conservado por compatibilidad; 05 ya no usa Direction. */
  | 'DIRECTION_ALIGNMENT'
  | 'TRIGGER_CONFIRMATION'
  | 'TRIGGER_TIMING'
  | 'MICROSTRUCTURE_CLEAN';

export type NotApplicableReason =
  | 'NO_WALL_AHEAD'
  | 'NO_PRESSURE'
  | 'NO_TREND_REFERENCE'
  | 'TREND_AGAINST'
  | 'WALL_REJECTED'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'CHASE_TOO_LATE'
  /** @deprecated Retenido por compatibilidad; 05_Ruptura ya no emite este veto. */
  | 'NO_SPACE_FOR_SCALP'
  | 'EVENT_ALREADY_HANDLED'
  /** @deprecated Conservado por compatibilidad; 05 ya no veta por Risk. */
  | 'HOSTILE_ENVIRONMENT'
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

export interface NeuronaRupturaOutput {
  neuron_id: '05_ruptura';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: RupturaVerdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'WALL_BREAKOUT_CONTINUATION';
    why: string;
    reference_price: number;
    wall: { side: 'RESISTENCIA' | 'SOPORTE'; zone_low: number; zone_high: number; strength: number | null };
    press: {
      press_count: number;
      break_closes: number;
      failed_breaks: number;
      watch_candle: number;
      watch_candles_max: number;
    };
    context: {
      h1_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      m15_trend_relation: 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION';
      ref_source: 'M5' | 'M15';
    };
    audit: {
      breakout_pressure_state: string | null;
      structural_break_confirmed: boolean | null;
      exhaustion_detected: boolean | null;
    };
    k2_references: {
      /** Borde cercano del muro: volver dentro = ruptura fallida. */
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
export interface RupturaInput {
  trend_state: unknown;
  structure_state: unknown;
  trigger_state: unknown;
  risk_state: unknown;
  direction_state?: unknown;
  /** Salida de 03_Pullback del mismo ciclo (opcional; solo evita duplicar). */
  partner_pullback?: unknown;
}

export interface RupturaConfig {
  /** Distancia máxima (ATR) al borde cercano para contar una vela como presión. */
  pressAtr: number;
  minPressCandles: number;
  /** Margen (ATR) más allá del borde lejano para contar un cierre como ruptura. */
  bufferAtr: number;
  confirmCloses: number;
  maxFailedBreaks: number;
  /** Retroceso (ATR) desde el borde cercano que da el muro por rechazado. */
  rejectAtr: number;
  /** Distancia máxima (ATR) desde el borde lejano para aún entrar. */
  maxChaseAtr: number;
  /** Tolerancia ampliada (ATR) solo si la ruptura es impulsiva limpia (estructura confirmada y sin agotamiento). */
  impulseBreakMaxChaseAtr: number;
  /** Velas M5 cerradas de vigilancia desde el bloqueo (la del bloqueo es la 1). */
  maxWatchCandles: number;
  /** Tolerancia (ATR) para reconocer el mismo muro entre ciclos. */
  zoneMatchAtr: number;
  /** @deprecated Retenido por compatibilidad; no se usa como umbral de entrada. */
  minFreeSpacePips: number;
  minTimingScore: number;
  /** fakeout, trampa de liquidez y manipulación deben ser menores. */
  maxMicrostructureRisk: number;
}

export const DEFAULT_CONFIG: Readonly<RupturaConfig> = Object.freeze({
  pressAtr: 0.5,
  minPressCandles: 3,
  bufferAtr: 0.1,
  confirmCloses: 2,
  maxFailedBreaks: 2,
  rejectAtr: 1.0,
  maxChaseAtr: 1.0,
  impulseBreakMaxChaseAtr: 1.75,
  maxWatchCandles: 12,
  zoneMatchAtr: 0.25,
  minFreeSpacePips: 3, // @deprecated: sin efecto operativo en 05_Ruptura.
  minTimingScore: 0.45,
  maxMicrostructureRisk: 0.6,
});

// ═══════════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════════

type Rec = Record<string, unknown>;

const DIRS = ['ALCISTA', 'BAJISTA', 'LATERAL'] as const;
const ENVIRONMENTS = ['clean', 'noisy', 'hostile'] as const;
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

function notApplicable(t: Trace, reason: NotApplicableReason, verdict: RupturaVerdict): NeuronaRupturaOutput {
  return {
    neuron_id: '05_ruptura',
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
  verdict: RupturaVerdict,
): NeuronaRupturaOutput {
  return {
    neuron_id: '05_ruptura',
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

const missing = (t: Trace, what: string): NeuronaRupturaOutput => {
  t.add('DATA_MINIMUM', false, what, 'presente y válido', what);
  return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_EVENTO');
};

function relationTo(trend: Dir, other: Dir): 'A_FAVOR' | 'CONTRA' | 'SIN_DIRECCION' {
  if (other === 'LATERAL') return 'SIN_DIRECCION';
  return other === trend ? 'A_FAVOR' : 'CONTRA';
}

// ═══════════════════════════════════════════════════════════════════════
// MURO: LECTURA VALIDADA
// ═══════════════════════════════════════════════════════════════════════

interface Wall {
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
}

/** undefined = campo ausente (dato faltante) · null = sin muro · Wall = muro válido · 'BAD' = forma inválida. */
function readWall(raw: unknown): Wall | null | undefined | 'BAD' {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (!isRec(raw)) return 'BAD';
  if (!fin(raw.zone_low) || !fin(raw.zone_high) || raw.zone_low <= 0 || raw.zone_high <= 0 || raw.zone_low > raw.zone_high) {
    return 'BAD';
  }
  return {
    zoneLow: raw.zone_low,
    zoneHigh: raw.zone_high,
    strength: fin(raw.strength) ? raw.strength : null,
  };
}

const overlaps = (a: Wall, b: { zoneLow: number; zoneHigh: number }, tol: number): boolean =>
  a.zoneLow <= b.zoneHigh + tol && b.zoneLow <= a.zoneHigh + tol;

// ═══════════════════════════════════════════════════════════════════════
// MEMORIA RAM
// ═══════════════════════════════════════════════════════════════════════

interface Lock {
  side: 'BUY' | 'SELL';
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  /** Velas observadas desde el bloqueo (la del bloqueo es la 1). */
  watch: number;
  pressCount: number;
  breakCloses: number;
  failedBreaks: number;
  lastSnapshotId: string;
}

let lock: Lock | null = null;
let closedWall: { side: 'BUY' | 'SELL'; zoneLow: number; zoneHigh: number; snapshotId: string } | null = null;

/** Limpia la memoria RAM de 05 (arranque, ciclo de vida, replay y pruebas). */
export function resetRupturaMemory(): void {
  lock = null;
  closedWall = null;
}

function closeLock(snapshotId: string): void {
  if (lock) {
    closedWall = { side: lock.side, zoneLow: lock.zoneLow, zoneHigh: lock.zoneHigh, snapshotId };
  }
  lock = null;
}

// ═══════════════════════════════════════════════════════════════════════
// NEURONA
// ═══════════════════════════════════════════════════════════════════════

export function evaluateRuptura(
  input: RupturaInput,
  configOverrides: Partial<RupturaConfig> = {},
): NeuronaRupturaOutput {
  const cfg: RupturaConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  const t = new Trace();

  // ── 1. DATOS MÍNIMOS (sin tocar memoria) ───────────────────────────────
  const safe = input ?? ({} as RupturaInput);
  const { trend_state, structure_state, trigger_state, risk_state } = safe;

  if (!isRec(trend_state)) return missing(t, 'trend_state');
  if (!isRec(structure_state)) return missing(t, 'structure_state');
  if (!isRec(trigger_state)) return missing(t, 'trigger_state');
  if (!isRec(risk_state)) return missing(t, 'risk_state');

  const tickIds = [structure_state.snapshotId, trigger_state.snapshotId];
  const tickOk = tickIds.every((s) => typeof s === 'string' && s.trim().length > 0 && s === tickIds[0]);
  t.add('SNAPSHOT_TICK_CONSISTENT', tickOk, tickIds, 'Structure y Trigger iguales y no vacíos', '*.snapshotId');
  if (!tickOk) {
    t.warn('SNAPSHOT_MISMATCH_TICK');
    return notApplicable(t, 'MISSING_CRITICAL_METADATA', 'SIN_EVENTO');
  }
  const sid = tickIds[0] as string;

  const macroRaw = trend_state.macro_h1;
  if (!isRec(macroRaw) || !oneOf(DIRS, macroRaw.macro_trend_direction)) return missing(t, 'trend_state.macro_h1');
  const tacticalRaw = trend_state.tactical_m15;
  if (!isRec(tacticalRaw) || !oneOf(DIRS, tacticalRaw.trend_direction)) return missing(t, 'trend_state.tactical_m15');
  const opRaw = trend_state.operational_m5;
  if (
    !isRec(opRaw) ||
    !fin(opRaw.current_price) ||
    opRaw.current_price <= 0 ||
    !fin(opRaw.current_atr) ||
    opRaw.current_atr <= 0 ||
    !oneOf(DIRS, opRaw.trend_direction)
  ) {
    return missing(t, 'trend_state.operational_m5 (current_price, current_atr, trend_direction)');
  }
  const h1Dir = macroRaw.macro_trend_direction;
  const m15Dir = tacticalRaw.trend_direction;
  const m5Dir = opRaw.trend_direction;
  const price = opRaw.current_price;
  const atr = opRaw.current_atr;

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
  const opStructure = structure_state.operational;
  if (!isRec(opStructure)) return missing(t, 'structure_state.operational');
  t.add('DATA_MINIMUM', true, 'completos', 'presentes y válidos', 'capa5');

  // ── 2. RIESGO (informativo; sin veto técnico ni borrado de lock) ───────
  const hostile =
    risk_state.environment_state === 'hostile' ||
    risk_state.risk_state === 'SYSTEMIC_RISK_ELEVATED' ||
    risk_state.risk_state === 'TOXIC_VOLATILITY';
  t.add(
    'RISK_ENVIRONMENT',
    null,
    { environment_state: risk_state.environment_state, risk_state: risk_state.risk_state },
    'informativo; Risk no veta ni borra memoria técnica',
    'risk_state',
  );
  if (hostile) t.warn('RISK_ENVIRONMENT_HOSTILE');

  // ── 3. DIRECCIÓN DE REFERENCIA ─────────────────────────────────────────
  // Jerarquía M15 sobre M5: si ambos tienen dirección y se contradicen, veta ruptura contratendencia
  if (m15Dir !== 'LATERAL' && m5Dir !== 'LATERAL' && m5Dir !== m15Dir) {
    t.add(
      'M15_TREND_ALIGNMENT',
      false,
      { m5: m5Dir, m15: m15Dir },
      'M5 alineado con M15 (o uno LATERAL)',
      'trend_state.operational_m5 / tactical_m15',
    );
    lock = null;
    return notApplicable(t, 'TREND_AGAINST', 'SIN_EVENTO');
  }
  let refDir: Dir = m5Dir;
  let refSource: 'M5' | 'M15' = 'M5';
  if (m5Dir === 'LATERAL' && m15Dir !== 'LATERAL') {
    refDir = m15Dir;
    refSource = 'M15';
    t.warn('REF_FROM_M15');
  }
  t.add(
    'TREND_REFERENCE',
    refDir !== 'LATERAL',
    { m5: m5Dir, m15: m15Dir, used: refDir, source: refSource },
    'tendencia M5 ALCISTA/BAJISTA (o M15 si M5 es LATERAL)',
    'trend_state.operational_m5 / tactical_m15',
  );
  if (refDir === 'LATERAL') {
    lock = null;
    return notApplicable(t, 'NO_TREND_REFERENCE', 'SIN_EVENTO');
  }
  const side: 'BUY' | 'SELL' = refDir === 'ALCISTA' ? 'BUY' : 'SELL';
  const up = side === 'BUY';

  if (lock && lock.side !== side) {
    t.add('TREND_VS_WALL', false, { lock_side: lock.side, trend_side: side }, 'tendencia a favor del muro vigilado', 'trend_state');
    lock = null;
    return notApplicable(t, 'TREND_AGAINST', 'SIN_EVENTO');
  }

  // ── 4. MURO DEL LADO DE LA TENDENCIA ───────────────────────────────────
  const wallKey = up ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
  const wallRead = readWall(opStructure[wallKey]);
  if (wallRead === undefined) return missing(t, `structure_state.operational.${wallKey}`);
  if (wallRead === 'BAD') return missing(t, `structure_state.operational.${wallKey} (forma inválida)`);
  const tol = cfg.zoneMatchAtr * atr;

  // 03 ya entró en la misma dirección: se cierra el muro y no se duplica.
  const partner = safe.partner_pullback;
  if (isRec(partner) && partner.status === 'ENTRY_FOUND') {
    const pe = partner.entry;
    const partnerDir = isRec(pe) ? pe.direction : undefined;
    t.add('PARTNER_PULLBACK', partnerDir === side ? false : null, { status: 'ENTRY_FOUND', direction: partnerDir ?? null }, '03 no entró en la misma dirección', 'partner_pullback');
    if (partnerDir === side) {
      if (lock) closeLock(sid);
      else if (wallRead) closedWall = { side, zoneLow: wallRead.zoneLow, zoneHigh: wallRead.zoneHigh, snapshotId: sid };
      return notApplicable(t, 'EVENT_ALREADY_HANDLED', 'SIN_EVENTO');
    }
  }

  // Muro cerrado antes: no se reabre mientras sea el mismo.
  if (closedWall && closedWall.side === side && wallRead && overlaps(wallRead, closedWall, tol)) {
    t.add('WALL_HANDLED', false, { zone: [closedWall.zoneLow, closedWall.zoneHigh] }, 'muro no resuelto antes', 'memoria 05');
    return notApplicable(t, 'EVENT_ALREADY_HANDLED', 'SIN_EVENTO');
  }
  if (closedWall && (closedWall.side !== side || (wallRead && !overlaps(wallRead, closedWall, tol)))) {
    closedWall = null;
  }

  const nearOf = (w: { zoneLow: number; zoneHigh: number }): number => (up ? w.zoneLow : w.zoneHigh);
  const farOf = (w: { zoneLow: number; zoneHigh: number }): number => (up ? w.zoneHigh : w.zoneLow);
  const beyondOf = (w: { zoneLow: number; zoneHigh: number }, p: number): boolean =>
    up ? p >= farOf(w) + cfg.bufferAtr * atr : p <= farOf(w) - cfg.bufferAtr * atr;
  /** ATR a favor de la dirección medido desde el borde cercano (negativo = antes del muro). */
  const throughNear = (w: { zoneLow: number; zoneHigh: number }, p: number): number =>
    (up ? p - nearOf(w) : nearOf(w) - p) / atr;

  // Sustitución del muro bloqueado por uno nuevo (solo si aún no se rompió).
  if (lock && wallRead && !overlaps(wallRead, lock, tol) && lock.breakCloses === 0 && !beyondOf(lock, price)) {
    t.warn('WALL_REPLACED');
    lock = null;
  }

  // ── 5. BLOQUEO DEL MURO / ACTUALIZACIÓN POR VELA ───────────────────────
  if (!lock) {
    if (wallRead === null) {
      t.add('WALL_AHEAD', false, null, 'obstáculo M5 en la dirección de la tendencia', `structure_state.operational.${wallKey}`);
      return notApplicable(t, 'NO_WALL_AHEAD', 'SIN_EVENTO');
    }
    const dist = -throughNear(wallRead, price); // ATR que faltan para el borde cercano
    const pressing = dist <= cfg.pressAtr && !beyondOf(wallRead, price);
    t.add(
      'WALL_PRESSURE',
      pressing,
      { distance_to_near_edge_atr: Number(dist.toFixed(3)), zone: [wallRead.zoneLow, wallRead.zoneHigh] },
      `≤ ${cfg.pressAtr} ATR del borde cercano o dentro de la zona`,
      `structure_state.operational.${wallKey}`,
    );
    if (!pressing) return notApplicable(t, 'NO_PRESSURE', 'SIN_EVENTO');
    lock = {
      side,
      zoneLow: wallRead.zoneLow,
      zoneHigh: wallRead.zoneHigh,
      strength: wallRead.strength,
      watch: 1,
      pressCount: 1,
      breakCloses: 0,
      failedBreaks: 0,
      lastSnapshotId: sid,
    };
  } else {
    // Refresco de la zona si el muro sigue en la lista.
    if (wallRead && overlaps(wallRead, lock, tol)) {
      lock.zoneLow = wallRead.zoneLow;
      lock.zoneHigh = wallRead.zoneHigh;
      lock.strength = wallRead.strength;
    }
    if (lock.lastSnapshotId !== sid) {
      lock.watch += 1;
      lock.lastSnapshotId = sid;
      if (beyondOf(lock, price)) {
        lock.breakCloses += 1;
      } else {
        if (lock.breakCloses > 0) {
          lock.breakCloses = 0;
          lock.failedBreaks += 1;
        }
        if (-throughNear(lock, price) <= cfg.pressAtr) lock.pressCount += 1;
      }
    }
  }

  const L: Lock = lock;
  const nearEdge = nearOf(L);
  const farEdge = farOf(L);

  // ── 6. RECHAZO (terminal) ──────────────────────────────────────────────
  const retreatAtr = -throughNear(L, price) ; // positivo = por debajo del borde cercano (BUY)
  const rejectedByRetreat = retreatAtr >= cfg.rejectAtr;
  const rejectedByFails = L.failedBreaks >= cfg.maxFailedBreaks;
  t.add(
    'WALL_REJECTION',
    !(rejectedByRetreat || rejectedByFails),
    { retreat_atr: Number(retreatAtr.toFixed(3)), failed_breaks: L.failedBreaks },
    `retroceso < ${cfg.rejectAtr} ATR y fallos < ${cfg.maxFailedBreaks}`,
    'memoria 05 / trend_state.operational_m5',
  );
  if (rejectedByRetreat || rejectedByFails) {
    closeLock(sid);
    return notApplicable(t, 'WALL_REJECTED', 'RECHAZADA');
  }

  // ── 7. VENTANA ─────────────────────────────────────────────────────────
  const inWindow = L.watch <= cfg.maxWatchCandles;
  t.add('WATCH_WINDOW', inWindow, { watch: L.watch, press_count: L.pressCount, break_closes: L.breakCloses }, `≤ ${cfg.maxWatchCandles} velas`, 'memoria 05');
  if (!inWindow) {
    closeLock(sid);
    return notApplicable(t, 'NO_RESOLUTION_IN_WINDOW', 'SIN_RESOLUCION');
  }

  // ── 8. RUPTURA CONFIRMADA ──────────────────────────────────────────────
  const bp = isRec(opStructure.breakout_pressure) ? opStructure.breakout_pressure : null;
  if (!bp) t.warn('BREAKOUT_PRESSURE_UNAVAILABLE');
  const structBreak: boolean | null = bp
    ? up
      ? bp.resistance_breached === true || bp.bullish_bos === true
      : bp.support_breached === true || bp.bearish_bos === true
    : null;
  const bpState = bp && typeof bp.state === 'string' ? bp.state : null;

  const pressMet = L.pressCount >= cfg.minPressCandles;
  const fastCleanBreakOk = structBreak === true && L.breakCloses >= cfg.confirmCloses;
  const pressOk = pressMet || fastCleanBreakOk;
  const breakConfirmed = pressMet
    ? L.breakCloses >= cfg.confirmCloses || (L.breakCloses >= 1 && structBreak === true)
    : L.breakCloses >= cfg.confirmCloses;
  t.add(
    'WALL_BREAK',
    breakConfirmed,
    { break_closes: L.breakCloses, structural_break: structBreak, near: nearEdge, far: farEdge, price },
    `≥ ${cfg.confirmCloses} cierres más allá de ${farEdge} (+${cfg.bufferAtr} ATR) o 1 cierre con confirmación estructural`,
    'trend_state.operational_m5.current_price / structure_state.operational.breakout_pressure',
  );

  if (!breakConfirmed) {
    const waitingFor: WaitingFor = L.breakCloses >= 1 ? 'BREAK_CONFIRMATION' : 'WALL_BREAK';
    return seeking(t, [waitingFor], side, 'EN_PRESION');
  }
  if (fastCleanBreakOk && !pressMet) {
    t.warn('FAST_CLEAN_BREAKOUT');
  }
  t.add(
    'PRESS_TIME',
    pressOk,
    L.pressCount,
    `≥ ${cfg.minPressCandles} velas presionando (o ≥ ${cfg.confirmCloses} cierres con ruptura estructural)`,
    'memoria 05',
  );
  if (!pressOk) return notApplicable(t, 'NO_PRESSURE', 'SIN_EVENTO');

  const verdict: RupturaVerdict = 'RUPTURA_CONFIRMADA';

  // ── 9. NO PERSEGUIR ────────────────────────────────────────────────────
  const exhaustedPreCheck = opRaw.exhaustion_detected === true;
  const allowImpulseChase =
    structBreak === true && !exhaustedPreCheck && (pressMet || L.breakCloses >= 1);
  const effectiveMaxChaseAtr = allowImpulseChase
    ? Math.max(cfg.maxChaseAtr, cfg.impulseBreakMaxChaseAtr)
    : cfg.maxChaseAtr;
  const chaseAtr = Math.abs(price - farEdge) / atr;
  const chaseOk = chaseAtr <= effectiveMaxChaseAtr;
  t.add('CHASE_LIMIT', chaseOk, Number(chaseAtr.toFixed(3)), `≤ ${effectiveMaxChaseAtr} ATR`, 'trend_state.operational_m5.current_atr');
  if (!chaseOk) {
    closeLock(sid);
    return notApplicable(t, 'CHASE_TOO_LATE', verdict);
  }
  if (chaseAtr > cfg.maxChaseAtr) t.warn('IMPULSE_CHASE_EXTENDED');

  // ── 10. ESPACIO ESTRUCTURAL (INFORMATIVO; SIN VETO) ────────────────────
  const spaceKeys: ReadonlyArray<[WallContext, string, string, string]> = [
    ['H1', 'macro', up ? 'macro_upside_structural_space_pips' : 'macro_downside_structural_space_pips', up ? 'macro_upside_space_status' : 'macro_downside_space_status'],
    ['M15', 'tactical', up ? 'tactical_upside_structural_space_pips' : 'tactical_downside_structural_space_pips', up ? 'tactical_upside_space_status' : 'tactical_downside_space_status'],
    ['M5', 'operational', up ? 'operational_upside_structural_space_pips' : 'operational_downside_structural_space_pips', up ? 'operational_upside_space_status' : 'operational_downside_space_status'],
  ];
  let freeSpace: number | null = null;
  let limiting: WallContext | null = null;
  let known = 0;
  const spaces: Record<string, number | null> = {};
  for (const [name, key, field, statusField] of spaceKeys) {
    const ctx = structure_state[key];
    if (!isRec(ctx)) {
      spaces[name] = null;
      t.warn(`SPACE_${name}_UNAVAILABLE`);
      continue;
    }
    const st = ctx[statusField];
    const v = ctx[field];
    if (st === 'NO_OBSTACLE_DETECTED' && v === null) {
      spaces[name] = null;
      known += 1;
    } else if (st === 'MEASURED' && fin(v) && v >= 0) {
      spaces[name] = v;
      known += 1;
      // El dato se conserva; solo H1/M15 informan el contexto limitante a K2.
      // Ningún timeframe puede vetar la ruptura por distancia disponible.
      if (name !== 'M5' && (freeSpace === null || v < freeSpace)) {
        freeSpace = v;
        limiting = name;
      }
    } else {
      spaces[name] = null;
      if (st === 'SR_DATA_MISSING') {
        t.warn(`SPACE_${name}_DATA_MISSING`);
      } else if (st === 'MEASURED' || st === 'NO_OBSTACLE_DETECTED') {
        t.warn(`SPACE_${name}_INVALID`);
      } else {
        t.warn(`SPACE_${name}_UNAVAILABLE`);
      }
    }
  }
  if (known === 0) t.warn('FREE_SPACE_UNAVAILABLE');
  t.add(
    'FREE_SPACE',
    null,
    { ...spaces, limiting },
    'informativo; sin umbral de veto; K2 evalúa la geometría posterior',
    `structure_state.*.${up ? 'upside' : 'downside'}_structural_space_pips`,
  );

  // ── 11. CONFIRMACIONES (se acumulan todas) ─────────────────────────────
  const waiting: WaitingFor[] = [];
  const addWaiting = (x: WaitingFor): void => {
    if (!waiting.includes(x)) waiting.push(x);
  };

  const expectedDirection = up ? 'BULL' : 'BEAR';
  const expectedMicroDir = up ? 'ALCISTA' : 'BAJISTA';
  const triggerData = isRec(impulse.trigger_data) ? impulse.trigger_data : null;
  const microConfirmed =
    triggerData?.is_trigger_confirmed === true &&
    triggerData?.micro_direction === expectedMicroDir &&
    impulse.exhaustion_detected !== true;
  const triggerReady =
    (impulse.is_impulse_ready === true && impulse.impulse_side === expectedDirection) || microConfirmed;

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
    `is_impulse_ready (${expectedDirection}) o trigger_data.is_trigger_confirmed (${expectedMicroDir}) sin exhaustion`,
    'trigger_state.impulse',
  );
  if (!triggerReady) addWaiting('TRIGGER_CONFIRMATION');

  const timing = entryPrecision.execution_timing_score;
  const timingOk = timing >= cfg.minTimingScore;
  t.add('TRIGGER_TIMING', timingOk, timing, `≥ ${cfg.minTimingScore}`, 'trigger_state.entryPrecision.execution_timing_score');
  if (!timingOk) addWaiting('TRIGGER_TIMING');

  const microRisks = {
    fakeout_probability: micro.fakeout_probability,
    liquidity_trap_risk: micro.liquidity_trap_risk,
    manipulation_risk: micro.manipulation_risk,
  };
  const microOk = Object.values(microRisks).every((r) => r < cfg.maxMicrostructureRisk);
  t.add('MICROSTRUCTURE_CLEAN', microOk, microRisks, `todos < ${cfg.maxMicrostructureRisk}`, 'trigger_state.microstructure');
  if (!microOk) addWaiting('MICROSTRUCTURE_CLEAN');

  const exhausted = typeof opRaw.exhaustion_detected === 'boolean' ? opRaw.exhaustion_detected : null;
  if (exhausted === true) t.warn('EXTENDED_MOVE_RISK');

  if (waiting.length > 0) return seeking(t, waiting, side, verdict);

  // ── ENTRY_FOUND ────────────────────────────────────────────────────────
  const wallSide = up ? 'RESISTENCIA' : 'SOPORTE';
  const spaceText =
    freeSpace === null ? 'Sin distancia limitante H1/M15 disponible para informar' : `Espacio libre de ${freeSpace} pips (límite: ${limiting})`;
  const why =
    `Ruptura ${up ? 'alcista' : 'bajista'} de ${wallSide.toLowerCase()} (${L.zoneLow}–${L.zoneHigh}) tras ${L.pressCount} velas de presión: ` +
    `${L.breakCloses} cierre(s) más allá de ${farEdge} (último ${price}, vela ${L.watch} de ${cfg.maxWatchCandles}). ` +
    `Continúa la tendencia ${refDir.toLowerCase()}; ${spaceText}, gatillo ${expectedDirection} confirmado. ` +
    `Pierde validez si el precio vuelve a ${nearEdge}.`;

  const output: NeuronaRupturaOutput = {
    neuron_id: '05_ruptura',
    status: 'ENTRY_FOUND',
    verdict,
    entry: {
      direction: side,
      motivo: 'WALL_BREAKOUT_CONTINUATION',
      why,
      reference_price: price,
      wall: { side: wallSide, zone_low: L.zoneLow, zone_high: L.zoneHigh, strength: L.strength },
      press: {
        press_count: L.pressCount,
        break_closes: L.breakCloses,
        failed_breaks: L.failedBreaks,
        watch_candle: L.watch,
        watch_candles_max: cfg.maxWatchCandles,
      },
      context: {
        h1_relation: relationTo(refDir, h1Dir),
        m15_trend_relation: relationTo(refDir, m15Dir),
        ref_source: refSource,
      },
      audit: {
        breakout_pressure_state: bpState,
        structural_break_confirmed: structBreak,
        exhaustion_detected: exhausted,
      },
      k2_references: {
        invalidation_price: nearEdge,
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
  closeLock(sid);
  return output;
}

export default evaluateRuptura;
