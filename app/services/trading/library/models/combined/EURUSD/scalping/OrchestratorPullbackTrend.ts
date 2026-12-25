/**
 * ============================================================================
 * OrchestratorPullbackTrend.ts — CAPA 5 (COMPLEMENTO DE TREND) — NEXUS EUR/USD
 * ============================================================================
 *
 * QUÉ ES:
 *   Orquestador complementario y auxiliar de TrendOrchestrator. No reemplaza
 *   ni modifica a TrendOrchestrator: recibe directamente la salida de
 *   OperationalTrendCluster (M5) y entrega un bloque independiente de medición
 *   de retroceso (pullback) hacia Capa 6 (`pullback_trend_state`).
 *
 * PARA QUÉ ES:
 *   OperationalTrendCluster usa la profundidad del retroceso de forma interna
 *   (para force_score y agotamiento), pero no la expone ni mide la corrección
 *   en curso desde el último extremo confirmado hasta el precio actual.
 *   Este orquestador expone esa regla métrica para que las neuronas de Capa 6
 *   tengan presente cuánto ha retrocedido el precio respecto al último impulso.
 *
 * CÓMO SE USA EN CAPA 6:
 *   - Rebotes / Continuación de tendencia:
 *     Verificar `pullback_state === 'MEASURED'`. Usar `current_pullback`
 *     (`retracement_ratio`, `depth_pips`, `depth_atr`, `price_beyond_extreme`,
 *     `bars_since_extreme`) para saber si el precio realmente retrocedió o si
 *     ya superó el extremo, y `protected_level` (`intact`, `distance_pips`)
 *     para comprobar si el nivel que sostiene la tendencia M5 sigue vivo.
 *   - Reversiones:
 *     Complementa a ReversionOrchestrator mostrando si una corrección apenas
 *     comienza sobre el último impulso o si ya comprometió `protected_level`.
 *   - Geometría / Riesgo (K2):
 *     `depth_pips` indica la distancia al último extremo (`extreme_price`) y
 *     `protected_level.distance_pips` la distancia al nivel de invalidación M5.
 *   - Nunca decide entradas, dirección, SL, TP ni clasifica "sano/profundo":
 *     solo entrega la medición objetiva del retroceso.
 * ============================================================================
 */

/**
 * CLÚSTER: OPERATIONAL_PULLBACK_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION (M5)
 *
 * RESPONSABILIDAD EXCLUSIVA
 *   Medir qué tan profundo es el retroceso (pullback) de la tendencia M5 con
 *   respecto a su último impulso, incluida la corrección que está en curso.
 *   Solo MIDE: no clasifica el retroceso como "sano" o "profundo", no decide
 *   entrada, no calcula precio de entrada, SL, TP ni RR (eso es de K2) y no
 *   concluye si es continuación o reversión (eso lo leen las neuronas).
 *
 * FUENTE ÚNICA
 *   La salida de OperationalTrendCluster (M5) del mismo ciclo: sus pivotes
 *   etiquetados (geometry_history), su dirección, el precio actual y el ATR.
 *   No lee motores crudos.
 *
 * POR QUÉ EXISTE
 *   OperationalTrendCluster calcula el retroceso del último tramo, pero solo
 *   lo usa dentro de force_score y del agotamiento, y no lo expone. Además solo
 *   conoce pivotes fractales ya confirmados (con retraso de 2 velas), así que
 *   la corrección en curso no aparece en su salida.
 *
 * DEFINICIONES (iguales a las de OperationalTrendCluster)
 *   - Impulso: tramo a favor de la tendencia entre dos pivotes consecutivos de
 *     tipo distinto (ALCISTA: FLOOR→CEILING; BAJISTA: CEILING→FLOOR).
 *   - Retroceso: el tramo contrario entre pivotes consecutivos.
 *   - Último impulso: el último de esos tramos; su fin es el "extremo".
 *   - retracement_ratio = profundidad / tamaño del impulso (puede superar 1).
 *
 * LIMITACIONES CONOCIDAS
 *   - Usa los pivotes etiquetados de la salida de Trend, que omiten pivotes
 *     casi iguales. Su retroceso previo puede diferir ligeramente del cálculo
 *     interno de Trend.
 *   - Si el precio ya superó el último extremo confirmado, puede existir un
 *     extremo nuevo aún sin confirmar: se marca price_beyond_extreme y la
 *     profundidad se informa como 0.
 *   - bars_since_extreme solo se calcula si el llamador entrega
 *     `lastCandleIndex` (índice de la última vela, en el mismo sistema de
 *     índices que los pivotes de Trend). Si no, queda null: no se inventa.
 *   - pips = diferencia de precio × 10,000 (EUR/USD).
 *
 * ESTADOS
 *   MEASURED                 hay dirección e impulso completado: se mide.
 *   NOT_APPLICABLE_LATERAL   Trend es LATERAL: no hay tendencia que retroceda.
 *   NO_COMPLETED_IMPULSE     hay dirección, pero aún no hay un impulso completo.
 *   (null)                   entrada inválida: sin dato, distinto de "no aplica".
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono, sin memoria entre ciclos, sin fabricar datos.
 */

// Ajustar la ruta si el archivo no queda junto a OperationalTrendCluster.
import type { OperationalTrendClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/OperationalTrendCluster';

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA
// ═══════════════════════════════════════════════════════════════════════

export type PullbackState =
  | 'MEASURED'
  | 'NOT_APPLICABLE_LATERAL'
  | 'NO_COMPLETED_IMPULSE';

export interface PullbackImpulse {
  from_price: number;
  to_price: number;
  size_pips: number;
  size_atr: number;
  from_candle_index: number;
  to_candle_index: number;
}

export interface CurrentPullback {
  /** Fin del último impulso (último extremo confirmado). */
  extreme_price: number;
  /** Del extremo al precio actual; 0 si el precio superó el extremo. */
  depth_pips: number;
  depth_atr: number;
  /** depth / tamaño del último impulso. Puede superar 1. */
  retracement_ratio: number;
  /** El precio ya superó el último extremo confirmado (puede haber extremo nuevo sin confirmar). */
  price_beyond_extreme: boolean;
  /** null si el llamador no entregó lastCandleIndex. */
  bars_since_extreme: number | null;
}

export interface ConfirmedPullback {
  /** Fin del retroceso ya confirmado tras el último impulso. */
  end_price: number;
  depth_pips: number;
  retracement_ratio: number;
}

export interface PreviousPullback {
  /** Retroceso completado antes del último impulso / impulso previo. */
  retracement_ratio: number;
}

export interface PullbackProtectedLevel {
  price: number;
  /** Del precio actual al nivel protegido, en pips; negativo si ya lo perdió. */
  distance_pips: number;
  intact: boolean;
}

export interface OperationalPullbackClusterOutput {
  cluster_id: 'pullback_cluster_m5';
  timeframe: 'M5';
  /** snapshot_id de la salida de Trend usada. */
  snapshot_id: string;
  pullback_state: PullbackState;
  reference_direction: 'ALCISTA' | 'BAJISTA' | 'NONE';
  last_impulse: PullbackImpulse | null;
  current_pullback: CurrentPullback | null;
  confirmed_pullback: ConfirmedPullback | null;
  previous_pullback: PreviousPullback | null;
  protected_level: PullbackProtectedLevel | null;
  warnings: string[];
}

export interface OperationalPullbackContext {
  /** Si se entrega y no coincide con el snapshot_id de Trend, devuelve null. */
  expectedSnapshotId?: string;
  /** Índice de la última vela (mismo sistema de índices que los pivotes de Trend). */
  lastCandleIndex?: number;
}

// ═══════════════════════════════════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════════════════════════════════

const EURUSD_PIP_FACTOR = 10_000;

function isDict(v: unknown): v is Record<string, any> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round4(v: number): number {
  return Number(v.toFixed(4));
}

interface Pv {
  type: 'FLOOR' | 'CEILING';
  price: number;
  candle_index: number;
}

interface Leg {
  from: Pv;
  to: Pv;
  size: number;
}

/** Une pisos y techos etiquetados en una sola serie ordenada por vela. null si algún pivote es inválido. */
function mergePivots(history: Record<string, any>): Pv[] | null {
  const { floors, ceilings } = history;
  if (!Array.isArray(floors) || !Array.isArray(ceilings)) return null;

  const out: Pv[] = [];
  const push = (raw: unknown, type: Pv['type']): boolean => {
    if (!isDict(raw)) return false;
    if (!finite(raw.price) || raw.price <= 0) return false;
    if (!Number.isInteger(raw.candle_index) || raw.candle_index < 0) return false;
    out.push({ type, price: raw.price, candle_index: raw.candle_index });
    return true;
  };

  for (const f of floors) if (!push(f, 'FLOOR')) return null;
  for (const c of ceilings) if (!push(c, 'CEILING')) return null;

  out.sort((a, b) => a.candle_index - b.candle_index);
  return out;
}

function getLegs(pivots: Pv[], direction: 'ALCISTA' | 'BAJISTA') {
  const impulses: Leg[] = [];
  const pullbacks: Leg[] = [];

  for (let i = 0; i < pivots.length - 1; i++) {
    const a = pivots[i];
    const b = pivots[i + 1];

    if (direction === 'ALCISTA') {
      if (a.type === 'FLOOR' && b.type === 'CEILING' && b.price > a.price) {
        impulses.push({ from: a, to: b, size: b.price - a.price });
      } else if (a.type === 'CEILING' && b.type === 'FLOOR' && a.price > b.price) {
        pullbacks.push({ from: a, to: b, size: a.price - b.price });
      }
    } else {
      if (a.type === 'CEILING' && b.type === 'FLOOR' && a.price > b.price) {
        impulses.push({ from: a, to: b, size: a.price - b.price });
      } else if (a.type === 'FLOOR' && b.type === 'CEILING' && b.price > a.price) {
        pullbacks.push({ from: a, to: b, size: b.price - a.price });
      }
    }
  }

  return { impulses, pullbacks };
}

function lastWhere<T>(items: T[], predicate: (item: T) => boolean): T | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) return items[i];
  }
  return undefined;
}

// ═══════════════════════════════════════════════════════════════════════
// CÁLCULO
// ═══════════════════════════════════════════════════════════════════════

export function calculateOperationalPullbackCluster(
  trend: OperationalTrendClusterOutput | null | undefined,
  context?: OperationalPullbackContext,
): OperationalPullbackClusterOutput | null {
  // ── 1. VALIDACIÓN DE LA ENTRADA (solo los campos que se usan) ───────────
  if (!isDict(trend)) return null;
  if (trend.cluster_id !== 'trend_cluster_m5' || trend.timeframe !== 'M5') return null;
  if (typeof trend.snapshot_id !== 'string' || trend.snapshot_id.trim() === '') return null;
  if (!finite(trend.current_price) || trend.current_price <= 0) return null;
  if (!finite(trend.current_atr) || trend.current_atr <= 0) return null;
  if (!['ALCISTA', 'BAJISTA', 'LATERAL'].includes(trend.trend_direction)) return null;
  if (!isDict(trend.geometry_history)) return null;

  if (
    context?.expectedSnapshotId !== undefined &&
    context.expectedSnapshotId !== trend.snapshot_id
  ) {
    return null;
  }

  const pivots = mergePivots(trend.geometry_history);
  if (pivots === null) return null;

  const price = trend.current_price;
  const atr = trend.current_atr;
  const direction = trend.trend_direction;
  const warnings: string[] = [];

  const base = {
    cluster_id: 'pullback_cluster_m5' as const,
    timeframe: 'M5' as const,
    snapshot_id: trend.snapshot_id,
  };

  // ── 2. SIN TENDENCIA DIRECCIONAL ─────────────────────────────────────────
  if (direction === 'LATERAL') {
    return Object.freeze({
      ...base,
      pullback_state: 'NOT_APPLICABLE_LATERAL' as const,
      reference_direction: 'NONE' as const,
      last_impulse: null,
      current_pullback: null,
      confirmed_pullback: null,
      previous_pullback: null,
      protected_level: null,
      warnings: Object.freeze(warnings) as string[],
    });
  }

  // ── 3. NIVEL PROTEGIDO (no depende del impulso) ──────────────────────────
  const protectedRaw =
    direction === 'ALCISTA'
      ? trend.geometry_history.last_protected_floor
      : trend.geometry_history.last_protected_ceiling;

  let protected_level: PullbackProtectedLevel | null = null;
  if (finite(protectedRaw) && protectedRaw > 0) {
    const distance =
      direction === 'ALCISTA' ? price - protectedRaw : protectedRaw - price;
    const distancePips = distance * EURUSD_PIP_FACTOR;
    protected_level = Object.freeze({
      price: protectedRaw,
      distance_pips: round1(distancePips),
      intact: distance > 0,
    });
  }

  // ── 4. TRAMOS: IMPULSOS Y RETROCESOS ─────────────────────────────────────
  const { impulses, pullbacks } = getLegs(pivots, direction);
  const latestImpulse = impulses[impulses.length - 1];

  if (!latestImpulse || latestImpulse.size <= 0) {
    return Object.freeze({
      ...base,
      pullback_state: 'NO_COMPLETED_IMPULSE' as const,
      reference_direction: direction,
      last_impulse: null,
      current_pullback: null,
      confirmed_pullback: null,
      previous_pullback: null,
      protected_level,
      warnings: Object.freeze(warnings) as string[],
    });
  }

  // ── 5. ÚLTIMO IMPULSO ────────────────────────────────────────────────────
  const last_impulse: PullbackImpulse = Object.freeze({
    from_price: latestImpulse.from.price,
    to_price: latestImpulse.to.price,
    size_pips: round1(latestImpulse.size * EURUSD_PIP_FACTOR),
    size_atr: round4(latestImpulse.size / atr),
    from_candle_index: latestImpulse.from.candle_index,
    to_candle_index: latestImpulse.to.candle_index,
  });

  // ── 6. CORRECCIÓN EN CURSO: del extremo al precio actual ─────────────────
  const extremePrice = latestImpulse.to.price;
  const rawDepth =
    direction === 'ALCISTA' ? extremePrice - price : price - extremePrice;
  const beyond = rawDepth <= 0;
  const depth = beyond ? 0 : rawDepth;

  if (beyond) warnings.push('PRICE_BEYOND_LAST_CONFIRMED_EXTREME');

  let barsSinceExtreme: number | null = null;
  if (
    context?.lastCandleIndex !== undefined &&
    Number.isInteger(context.lastCandleIndex) &&
    context.lastCandleIndex >= latestImpulse.to.candle_index
  ) {
    barsSinceExtreme = context.lastCandleIndex - latestImpulse.to.candle_index;
  } else {
    warnings.push('BARS_SINCE_EXTREME_UNAVAILABLE');
  }

  const current_pullback: CurrentPullback = Object.freeze({
    extreme_price: extremePrice,
    depth_pips: round1(depth * EURUSD_PIP_FACTOR),
    depth_atr: round4(depth / atr),
    retracement_ratio: round4(depth / latestImpulse.size),
    price_beyond_extreme: beyond,
    bars_since_extreme: barsSinceExtreme,
  });

  // ── 7. RETROCESO YA CONFIRMADO TRAS EL ÚLTIMO IMPULSO ────────────────────
  const latestPullback = lastWhere(
    pullbacks,
    leg => leg.from.candle_index >= latestImpulse.to.candle_index,
  );

  const confirmed_pullback: ConfirmedPullback | null = latestPullback
    ? Object.freeze({
        end_price: latestPullback.to.price,
        depth_pips: round1(latestPullback.size * EURUSD_PIP_FACTOR),
        retracement_ratio: round4(latestPullback.size / latestImpulse.size),
      })
    : null;

  // ── 8. RETROCESO PREVIO (mismo criterio que el agotamiento de Trend) ─────
  let previous_pullback: PreviousPullback | null = null;
  const previousImpulse = impulses[impulses.length - 2];
  if (previousImpulse && previousImpulse.size > 0) {
    const previousPullback = lastWhere(
      pullbacks,
      leg =>
        leg.from.candle_index >= previousImpulse.to.candle_index &&
        leg.to.candle_index <= latestImpulse.from.candle_index,
    );
    if (previousPullback) {
      previous_pullback = Object.freeze({
        retracement_ratio: round4(previousPullback.size / previousImpulse.size),
      });
    }
  }

  return Object.freeze({
    ...base,
    pullback_state: 'MEASURED' as const,
    reference_direction: direction,
    last_impulse,
    current_pullback,
    confirmed_pullback,
    previous_pullback,
    protected_level,
    warnings: Object.freeze(warnings) as string[],
  });
}

// ═══════════════════════════════════════════════════════════════════════
// ORQUESTADOR CAPA 5 (PUERTA DE PASO PARA CAPA 6)
// ═══════════════════════════════════════════════════════════════════════

export interface OrchestratorPullbackTrendInput {
  snapshotId: string;
  operationalTrend?: OperationalTrendClusterOutput | null;
}

export class OrchestratorPullbackTrend {
  public static orchestrate(
    input: OrchestratorPullbackTrendInput,
  ): OperationalPullbackClusterOutput | null {
    const { operationalTrend } = input;
    if (!operationalTrend) return null;

    const lastCandleIndex =
      typeof operationalTrend.candles_analyzed === 'number' &&
      Number.isInteger(operationalTrend.candles_analyzed) &&
      operationalTrend.candles_analyzed > 0
        ? operationalTrend.candles_analyzed - 1
        : undefined;

    return calculateOperationalPullbackCluster(operationalTrend, {
      lastCandleIndex,
    });
  }
}

export default OrchestratorPullbackTrend;
