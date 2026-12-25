import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction,
} from '../../core/interfaces';

/**
 * TrendChannelEngineV1
 * Capa 2 — motor geométrico básico.
 * ID: math_basic_trend_channel_v1
 *
 * RESPONSABILIDAD ÚNICA
 * Construir un canal paralelo a partir de tres pivotes estructurales
 * confirmados: dos pivotes de la línea base y un pivote intermedio que fija
 * el desplazamiento de la paralela.
 *
 * NO HACE
 * - No clasifica tendencia de mercado.
 * - No calcula fuerza, momentum, agotamiento, ruptura operativa ni señales.
 * - No usa ATR, EMA, volumen, GARCH ni indicadores derivados.
 * - No conoce símbolo, estrategia ni consumidor.
 * - No guarda memoria entre ejecuciones.
 *
 * ENTRADA REAL DE NEXUS
 * predict(data) recibe el array de velas cerradas que entrega el router.
 * La estructura mínima utilizada es { time, open, high, low, close }.
 * `time` es UNIX en segundos (fuente MT5). Los campos adicionales de C1/C0
 * se ignoran. El motor NO vuelve a retirar la última vela: Capa 0 ya entrega
 * el store analítico sin vela viva.
 *
 * CAUSALIDAD
 * Un pivote se confirma únicamente cuando existen `pivot_right` velas
 * cerradas posteriores al extremo (o al final de una meseta). El timestamp
 * del pivote y el timestamp de confirmación se publican por separado.
 *
 * CONTINUIDAD
 * La clase no conserva estado. Un propietario externo de RAM puede pasar
 * `previousChannel` en el segundo argumento para mantener exactamente los
 * mismos tres pivotes entre ciclos. Sin ese contexto, el motor reconstruye
 * determinísticamente el canal con la ventana recibida.
 *
 * DESPACHO MULTI-TEMPORAL
 * C2/C3 decide qué serie cerrada entrega y en qué ejecución: M5, M15 o H1.
 * El mismo motor se invoca independientemente para cada serie; nunca mezcla
 * temporalidades, selecciona ventanas ni recorta data. La correlación temporal
 * pertenece al router. El contexto opcional solo etiqueta timeframe/snapshotId
 * y puede transportar la referencia externa del canal para continuidad.
 * Si el router no entrega timeframe, queda null: el motor no lo adivina a
 * partir de intervalos, que pueden alterarse por huecos de sesión/mercado.
 */

export type ChannelTimeframe = 'M5' | 'M15' | 'H1';
export type ChannelOrientation =
  | 'ASCENDENTE'
  | 'DESCENDENTE'
  | 'NEUTRO'
  | 'INDETERMINADO';
export type ChannelStatus = 'AVAILABLE' | 'INSUFFICIENT_DATA';
export type ChannelBaseLineKind = 'FLOOR' | 'ROOF';

export interface PivotAnchor {
  price: number;
  /** Índice relativo a la ventana recibida en esta ejecución. */
  bar_index: number;
  /** UNIX seconds, igual a candle.time. */
  timestamp: number;
  /** Índice de la vela cerrada que confirmó el pivote. */
  confirmation_bar_index: number;
  /** UNIX seconds de la vela de confirmación. */
  confirmation_timestamp: number;
}

export interface ChannelCoordinates {
  floor_price: number;
  roof_price: number;
  midline_price: number;
}

export interface ChannelPoint {
  /** Índice de barra relativo a la ventana actual; puede ser negativo si el origen quedó fuera de ella. */
  bar_index: number;
  /** UNIX seconds. La proyección puede no tener timestamp determinista. */
  timestamp: number | null;
  price: number;
}

export interface ChannelLine {
  origin: ChannelPoint;
  current: ChannelPoint;
  projection: ChannelPoint;
}

export interface ChannelChartGeometry {
  draw_mode: 'PARALLEL_CHANNEL';
  floor_line: ChannelLine;
  roof_line: ChannelLine;
  midline: ChannelLine;
  evaluated_close: ChannelPoint;
}

export interface ChannelEvaluation {
  bar_index: number;
  timestamp: number;
  close_price: number;
}

export interface ChannelOrigin extends ChannelCoordinates {
  bar_index: number;
  timestamp: number;
}

export interface ChannelTrajectory {
  bars_from_origin: number;
  elapsed_time_ms: number;
  base_line_displacement_pips: number;
}

export interface ChannelCurrent extends ChannelCoordinates {
  width_pips: number;
  distance_to_roof_pips: number;
  distance_to_floor_pips: number;
  /** No se limita a [0, 1]. */
  relative_position_pct: number;
}

export interface ChannelProjection extends ChannelCoordinates {
  bars_ahead: number;
  target_bar_index: number;
  /** UNIX seconds; null solo si no se puede estimar la cadencia. */
  target_timestamp: number | null;
}

export interface ChannelAnchors {
  base_pivot_1: PivotAnchor;
  base_pivot_2: PivotAnchor;
  parallel_pivot: PivotAnchor;
}

export interface ChannelCommonMetadata {
  /** null si la geometría no está disponible. */
  channel_id: string | null;
  /** Temporalidad declarada por el router; null si no fue transmitida. */
  timeframe: ChannelTimeframe | null;
  /** No aparece en el OHLCV de MT5; llega desde el contexto externo. */
  snapshotId: string | null;
  status: ChannelStatus;
  orientation: ChannelOrientation;
  evaluation: ChannelEvaluation;
  pip_size: number;
  model_type: 'math_basic_trend_channel_v1';
  /** Explica por qué no se pudo construir geometría. */
  unavailable_reason: string | null;
  /** Indica si los tres pivotes se detectaron ahora o proceden de RAM externa. */
  geometry_source: 'DETECTED' | 'EXTERNAL_LOCK' | null;
  /** Señala si el contexto de procedencia llegó completo. */
  execution_context_status: 'COMPLETE' | 'PARTIAL';
}

export interface AvailableTrendChannelMetadata extends ChannelCommonMetadata {
  channel_id: string;
  status: 'AVAILABLE';
  orientation: Exclude<ChannelOrientation, 'INDETERMINADO'>;
  available_from: {
    bar_index: number;
    timestamp: number;
  };
  base_line_kind: ChannelBaseLineKind;
  origin: ChannelOrigin;
  trajectory: ChannelTrajectory;
  current: ChannelCurrent;
  projection: ChannelProjection;
  slope_pips_per_bar: number;
  anchors: ChannelAnchors;
  chart_geometry: ChannelChartGeometry;
  unavailable_reason: null;
  geometry_source: 'DETECTED' | 'EXTERNAL_LOCK';
}

export interface InsufficientTrendChannelMetadata extends ChannelCommonMetadata {
  channel_id: null;
  status: 'INSUFFICIENT_DATA';
  orientation: 'INDETERMINADO';
  available_from: null;
  base_line_kind: null;
  origin: null;
  trajectory: null;
  current: null;
  projection: null;
  slope_pips_per_bar: null;
  anchors: null;
  chart_geometry: null;
  geometry_source: null;
  unavailable_reason: string;
}

export type TrendChannelMetadata =
  | AvailableTrendChannelMetadata
  | InsufficientTrendChannelMetadata;

/**
 * Contexto opcional suministrado por el propietario externo del ciclo/RAM.
 * No se almacena dentro de la instancia del motor.
 */
export interface TrendChannelExecutionContext {
  timeframe?: ChannelTimeframe;
  snapshotId?: string;
  projectionBars?: number;
  previousChannel?: AvailableTrendChannelMetadata;
  /**
   * Solo se usa si la vela de evaluación anterior ya salió de la ventana
   * recibida y, por tanto, no puede localizarse por timestamp.
   */
  barsSincePreviousEvaluation?: number;
}

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface InternalPivot {
  price: number;
  bar_index: number;
  timestamp: number;
  confirmation_bar_index: number;
  confirmation_timestamp: number;
}

interface ChannelCandidate {
  anchors: ChannelAnchors;
  base_line_kind: ChannelBaseLineKind;
  orientation: Exclude<ChannelOrientation, 'INDETERMINADO'>;
  available_from: { bar_index: number; timestamp: number };
  slope_price_per_bar: number;
  offset_price: number;
  width_price: number;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function median(values: number[]): number | null {
  if (values.length === 0 || !values.every(Number.isFinite)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function mapCandle(raw: any): Candle | null {
  if (raw === null || typeof raw !== 'object') return null;

  const { time, open, high, low, close } = raw;
  if (
    !isFiniteNumber(time) || !Number.isSafeInteger(time) || time <= 0 ||
    ![open, high, low, close].every(isFiniteNumber) ||
    open <= 0 || high <= 0 || low <= 0 || close <= 0 ||
    high < low ||
    high < Math.max(open, close) ||
    low > Math.min(open, close)
  ) {
    return null;
  }

  return { time, open, high, low, close };
}

function inferBarIntervalSeconds(candles: Candle[]): number | null {
  if (candles.length < 2) return null;
  const recent = candles.slice(-31);
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    const delta = recent[i].time - recent[i - 1].time;
    if (delta > 0) intervals.push(delta);
  }
  const value = median(intervals);
  return value !== null && value > 0 ? value : null;
}

function detectFractalPivots(
  candles: Candle[],
  leftBars: number,
  rightBars: number,
): { highs: InternalPivot[]; lows: InternalPivot[] } {
  const highs: InternalPivot[] = [];
  const lows: InternalPivot[] = [];
  const count = candles.length;

  // Detecta mesetas consecutivas y las representa mediante su barra central.
  // La confirmación se sitúa rightBars velas cerradas después del final.
  let start = 0;
  while (start < count) {
    let end = start;
    while (end + 1 < count && candles[end + 1].high === candles[start].high) end++;

    if (start >= leftBars && end + rightBars < count) {
      const level = candles[start].high;
      let isPivot = true;
      for (let j = start - leftBars; j < start; j++) {
        if (candles[j].high >= level) { isPivot = false; break; }
      }
      if (isPivot) {
        for (let j = end + 1; j <= end + rightBars; j++) {
          if (candles[j].high >= level) { isPivot = false; break; }
        }
      }
      if (isPivot) {
        const pivotIndex = Math.floor((start + end) / 2);
        const confirmationIndex = end + rightBars;
        highs.push({
          price: level,
          bar_index: pivotIndex,
          timestamp: candles[pivotIndex].time,
          confirmation_bar_index: confirmationIndex,
          confirmation_timestamp: candles[confirmationIndex].time,
        });
      }
    }
    start = end + 1;
  }

  start = 0;
  while (start < count) {
    let end = start;
    while (end + 1 < count && candles[end + 1].low === candles[start].low) end++;

    if (start >= leftBars && end + rightBars < count) {
      const level = candles[start].low;
      let isPivot = true;
      for (let j = start - leftBars; j < start; j++) {
        if (candles[j].low <= level) { isPivot = false; break; }
      }
      if (isPivot) {
        for (let j = end + 1; j <= end + rightBars; j++) {
          if (candles[j].low <= level) { isPivot = false; break; }
        }
      }
      if (isPivot) {
        const pivotIndex = Math.floor((start + end) / 2);
        const confirmationIndex = end + rightBars;
        lows.push({
          price: level,
          bar_index: pivotIndex,
          timestamp: candles[pivotIndex].time,
          confirmation_bar_index: confirmationIndex,
          confirmation_timestamp: candles[confirmationIndex].time,
        });
      }
    }
    start = end + 1;
  }

  return { highs, lows };
}

function toPivotAnchor(pivot: InternalPivot): PivotAnchor {
  return {
    price: pivot.price,
    bar_index: pivot.bar_index,
    timestamp: pivot.timestamp,
    confirmation_bar_index: pivot.confirmation_bar_index,
    confirmation_timestamp: pivot.confirmation_timestamp,
  };
}

function linePriceAt(base: PivotAnchor, slopePricePerBar: number, barIndex: number): number {
  return base.price + slopePricePerBar * (barIndex - base.bar_index);
}

function makeCandidate(
  base1: InternalPivot,
  base2: InternalPivot,
  parallel: InternalPivot,
  baseLineKind: ChannelBaseLineKind,
  pipSize: number,
  neutralSlopeEpsilonPips: number,
): ChannelCandidate | null {
  const barSpan = base2.bar_index - base1.bar_index;
  if (barSpan <= 0) return null;

  const slopePricePerBar = (base2.price - base1.price) / barSpan;
  const slopePipsPerBar = slopePricePerBar / pipSize;
  if (!Number.isFinite(slopePipsPerBar)) return null;

  let orientation: Exclude<ChannelOrientation, 'INDETERMINADO'>;
  if (Math.abs(slopePipsPerBar) <= neutralSlopeEpsilonPips) {
    orientation = 'NEUTRO';
  } else {
    orientation = slopePipsPerBar > 0 ? 'ASCENDENTE' : 'DESCENDENTE';
  }

  const baseAtParallel = linePriceAt(toPivotAnchor(base1), slopePricePerBar, parallel.bar_index);
  const offsetPrice = parallel.price - baseAtParallel;
  if (!Number.isFinite(offsetPrice)) return null;

  // La paralela debe quedar al lado opuesto de la línea base. No se invierten
  // bandas ni se fuerza una anchura positiva si la geometría no lo permite.
  if (baseLineKind === 'FLOOR' && offsetPrice <= 0) return null;
  if (baseLineKind === 'ROOF' && offsetPrice >= 0) return null;

  const widthPrice = Math.abs(offsetPrice);
  if (!Number.isFinite(widthPrice) || widthPrice <= pipSize * 1e-6) return null;

  const anchors: ChannelAnchors = {
    base_pivot_1: toPivotAnchor(base1),
    base_pivot_2: toPivotAnchor(base2),
    parallel_pivot: toPivotAnchor(parallel),
  };
  const availablePivot = [base1, base2, parallel].reduce((latest, item) =>
    item.confirmation_bar_index > latest.confirmation_bar_index ? item : latest
  );

  return {
    anchors,
    base_line_kind: baseLineKind,
    orientation,
    available_from: {
      bar_index: availablePivot.confirmation_bar_index,
      timestamp: availablePivot.confirmation_timestamp,
    },
    slope_price_per_bar: slopePricePerBar,
    offset_price: offsetPrice,
    width_price: widthPrice,
  };
}

function latestPairCandidate(
  basePivots: InternalPivot[],
  parallelPivots: InternalPivot[],
  baseLineKind: ChannelBaseLineKind,
  relation: 'ASCENDING' | 'DESCENDING' | 'FLAT',
  pipSize: number,
  neutralSlopeEpsilonPips: number,
): ChannelCandidate | null {
  // Recorre desde el par más reciente hacia atrás. Se usan pivotes adyacentes
  // de la misma familia, evitando saltar selectivamente un swing contradictorio.
  for (let second = basePivots.length - 1; second >= 1; second--) {
    const firstPivot = basePivots[second - 1];
    const secondPivot = basePivots[second];
    const span = secondPivot.bar_index - firstPivot.bar_index;
    if (span <= 0) continue;

    const slopePips = ((secondPivot.price - firstPivot.price) / span) / pipSize;
    const isAscending = slopePips > neutralSlopeEpsilonPips;
    const isDescending = slopePips < -neutralSlopeEpsilonPips;
    const isFlat = Math.abs(slopePips) <= neutralSlopeEpsilonPips;

    if (
      (relation === 'ASCENDING' && !isAscending) ||
      (relation === 'DESCENDING' && !isDescending) ||
      (relation === 'FLAT' && !isFlat)
    ) continue;

    const between = parallelPivots.filter(p =>
      p.bar_index > firstPivot.bar_index && p.bar_index < secondPivot.bar_index
    );
    if (between.length === 0) continue;

    const parallel = baseLineKind === 'FLOOR'
      ? between.reduce((best, p) => p.price > best.price ? p : best)
      : between.reduce((best, p) => p.price < best.price ? p : best);

    const candidate = makeCandidate(
      firstPivot,
      secondPivot,
      parallel,
      baseLineKind,
      pipSize,
      neutralSlopeEpsilonPips,
    );
    if (candidate) return candidate;
  }
  return null;
}

function chooseCandidate(
  candidates: ChannelCandidate[],
  evaluationBarIndex: number,
): ChannelCandidate | null | 'AMBIGUOUS' {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    if (b.available_from.bar_index !== a.available_from.bar_index) {
      return b.available_from.bar_index - a.available_from.bar_index;
    }
    return b.anchors.base_pivot_2.bar_index - a.anchors.base_pivot_2.bar_index;
  });

  const best = sorted[0];
  const tied = sorted.filter(item =>
    item.available_from.bar_index === best.available_from.bar_index &&
    item.anchors.base_pivot_2.bar_index === best.anchors.base_pivot_2.bar_index
  );
  const orientations = new Set(tied.map(item => item.orientation));
  if (orientations.size > 1) return 'AMBIGUOUS';

  const neutralFloor = tied.find(item =>
    item.orientation === 'NEUTRO' && item.base_line_kind === 'FLOOR'
  );
  const neutralRoof = tied.find(item =>
    item.orientation === 'NEUTRO' && item.base_line_kind === 'ROOF'
  );

  if (neutralFloor && neutralRoof) {
    // En un canal horizontal ambas construcciones pueden describir las mismas
    // dos bandas. Si coinciden geométricamente, se elige FLOOR como convención
    // determinista. Si no coinciden, los datos no determinan un único canal.
    const floorCandidateCoordinates = computeCoordinates(neutralFloor, evaluationBarIndex);
    const roofCandidateCoordinates = computeCoordinates(neutralRoof, evaluationBarIndex);
    const boundaryDifferences = [
      floorCandidateCoordinates.floor_price - roofCandidateCoordinates.floor_price,
      floorCandidateCoordinates.roof_price - roofCandidateCoordinates.roof_price,
    ];
    if (boundaryDifferences.every(value => Math.abs(value) <= 1e-10)) return neutralFloor;
    return 'AMBIGUOUS';
  }

  return best;
}

function shiftAnchor(anchor: PivotAnchor, delta: number): PivotAnchor {
  return {
    ...anchor,
    bar_index: anchor.bar_index + delta,
    confirmation_bar_index: anchor.confirmation_bar_index + delta,
  };
}

function restorePreviousCandidate(
  previous: AvailableTrendChannelMetadata,
  candles: Candle[],
  timeframe: ChannelTimeframe | null,
  barsSincePreviousEvaluation?: number,
  pipSize?: number,
): ChannelCandidate | null {
  if (timeframe && previous.timeframe && timeframe !== previous.timeframe) return null;
  if (pipSize !== undefined && Math.abs(previous.pip_size - pipSize) > 1e-12) return null;

  const previousEvaluationIndex = candles.findIndex(c => c.time === previous.evaluation.timestamp);
  let shiftedPreviousEvaluationIndex: number;
  if (previousEvaluationIndex >= 0) {
    shiftedPreviousEvaluationIndex = previousEvaluationIndex;
  } else if (
    Number.isSafeInteger(barsSincePreviousEvaluation) &&
    (barsSincePreviousEvaluation as number) >= 0
  ) {
    shiftedPreviousEvaluationIndex = candles.length - 1 - (barsSincePreviousEvaluation as number);
    if (shiftedPreviousEvaluationIndex < 0 || shiftedPreviousEvaluationIndex >= candles.length) return null;
  } else {
    return null;
  }

  const shift = shiftedPreviousEvaluationIndex - previous.evaluation.bar_index;
  const anchors: ChannelAnchors = {
    base_pivot_1: shiftAnchor(previous.anchors.base_pivot_1, shift),
    base_pivot_2: shiftAnchor(previous.anchors.base_pivot_2, shift),
    parallel_pivot: shiftAnchor(previous.anchors.parallel_pivot, shift),
  };

  const span = anchors.base_pivot_2.bar_index - anchors.base_pivot_1.bar_index;
  if (span <= 0) return null;
  const slopePricePerBar =
    (anchors.base_pivot_2.price - anchors.base_pivot_1.price) / span;
  const offsetPrice = anchors.parallel_pivot.price - linePriceAt(
    anchors.base_pivot_1,
    slopePricePerBar,
    anchors.parallel_pivot.bar_index,
  );
  if (!Number.isFinite(slopePricePerBar) || !Number.isFinite(offsetPrice)) return null;
  if (previous.base_line_kind === 'FLOOR' && offsetPrice <= 0) return null;
  if (previous.base_line_kind === 'ROOF' && offsetPrice >= 0) return null;

  return {
    anchors,
    base_line_kind: previous.base_line_kind,
    orientation: previous.orientation,
    available_from: {
      bar_index: previous.available_from.bar_index + shift,
      timestamp: previous.available_from.timestamp,
    },
    slope_price_per_bar: slopePricePerBar,
    offset_price: offsetPrice,
    width_price: Math.abs(offsetPrice),
  };
}

function computeCoordinates(
  candidate: ChannelCandidate,
  barIndex: number,
): ChannelCoordinates {
  const base = linePriceAt(
    candidate.anchors.base_pivot_1,
    candidate.slope_price_per_bar,
    barIndex,
  );
  let floor: number;
  let roof: number;
  if (candidate.base_line_kind === 'FLOOR') {
    floor = base;
    roof = base + candidate.offset_price;
  } else {
    roof = base;
    floor = base + candidate.offset_price;
  }
  return {
    floor_price: floor,
    roof_price: roof,
    midline_price: (floor + roof) / 2,
  };
}

function createChannelId(
  timeframe: ChannelTimeframe | null,
  anchors: ChannelAnchors,
): string {
  const tf = timeframe ?? 'TF_UNRESOLVED';
  return [
    'TCV1',
    tf,
    anchors.base_pivot_1.timestamp,
    anchors.base_pivot_2.timestamp,
    anchors.parallel_pivot.timestamp,
  ].join(':');
}

export class TrendChannelEngineV1 implements IModel {
  id = 'math_basic_trend_channel_v1';
  name = 'Trend Channel Geometry Engine V1';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'geometry' };

  parameters = {
    /** Fractal clásico: dos velas cerradas a cada lado del extremo. */
    pivot_left: 2,
    pivot_right: 2,
    /** EURUSD: un pip equivale a 0.0001. Configurable sin acoplar el motor a TF/estrategia. */
    pip_size: 0.0001,
    /** Tolerancia numérica para llamar horizontal a una recta; no es umbral de tendencia. */
    neutral_slope_epsilon_pips_per_bar: 1e-9,
    /** Horizonte geométrico por defecto, modificable desde el contexto externo. */
    projection_bars: 20,
  };

  load(): void {}

  /**
   * El router entrega una sola serie cerrada por ejecución: predict(candles).
   * Para que la salida conserve la correlación M5/M15/H1 y snapshotId, C2/C3
   * puede adjuntar contexto de procedencia en el segundo argumento. Ese
   * contexto no selecciona ni modifica las velas recibidas. La referencia
   * previousChannel solo restaura los anclajes custodiados por RAM externa.
   */
  predict(
    data: any[],
    context?: TrendChannelExecutionContext,
  ): ModelPrediction | null {
    if (!Array.isArray(data)) return null;

    const left = this.parameters.pivot_left;
    const right = this.parameters.pivot_right;
    const pipSize = this.parameters.pip_size;
    const neutralEpsilon = this.parameters.neutral_slope_epsilon_pips_per_bar;
    const projectionBars = context?.projectionBars ?? this.parameters.projection_bars;

    if (
      !isPositiveInteger(left) ||
      !isPositiveInteger(right) ||
      !isFiniteNumber(pipSize) || pipSize <= 0 ||
      !isFiniteNumber(neutralEpsilon) || neutralEpsilon < 0 ||
      !isPositiveInteger(projectionBars)
    ) {
      return null;
    }

    if (data.length === 0) return null;

    const candles: Candle[] = [];
    for (let i = 0; i < data.length; i++) {
      const candle = mapCandle(data[i]);
      if (!candle) return null;
      if (i > 0 && candle.time <= candles[i - 1].time) return null;
      candles.push(candle);
    }

    const lastIndex = candles.length - 1;
    // El timeframe se conserva desde el despacho C2/C3. No se infiere de
    // timestamps: fines de semana, sesiones y huecos pueden falsear la cadencia.
    const timeframe = context?.timeframe ?? null;
    const snapshotId = typeof context?.snapshotId === 'string' && context.snapshotId.trim().length > 0
      ? context.snapshotId
      : null;
    const intervalSeconds = inferBarIntervalSeconds(candles);
    const executionContextStatus = timeframe && snapshotId ? 'COMPLETE' : 'PARTIAL';

    if (candles.length < left + right + 3) {
      return this.buildInsufficient(
        candles,
        timeframe,
        snapshotId,
        pipSize,
        'INSUFFICIENT_HISTORY_FOR_PIVOT_CONFIRMATION',
        executionContextStatus,
      );
    }

    let candidate: ChannelCandidate | null = null;
    let geometrySource: 'DETECTED' | 'EXTERNAL_LOCK' | null = null;

    // La referencia externa tiene prioridad: el motor no cambia el origen
    // del canal cada cinco minutos ni aplica por sí mismo una regla de ruptura.
    if (context?.previousChannel) {
      candidate = restorePreviousCandidate(
        context.previousChannel,
        candles,
        timeframe,
        context.barsSincePreviousEvaluation,
        pipSize,
      );
      if (candidate) geometrySource = 'EXTERNAL_LOCK';
    }

    if (!candidate) {
      const pivots = detectFractalPivots(candles, left, right);
      const discovered: ChannelCandidate[] = [];

      const ascending = latestPairCandidate(
        pivots.lows, pivots.highs, 'FLOOR', 'ASCENDING', pipSize, neutralEpsilon,
      );
      const descending = latestPairCandidate(
        pivots.highs, pivots.lows, 'ROOF', 'DESCENDING', pipSize, neutralEpsilon,
      );
      const neutralFloor = latestPairCandidate(
        pivots.lows, pivots.highs, 'FLOOR', 'FLAT', pipSize, neutralEpsilon,
      );
      const neutralRoof = latestPairCandidate(
        pivots.highs, pivots.lows, 'ROOF', 'FLAT', pipSize, neutralEpsilon,
      );

      for (const item of [ascending, descending, neutralFloor, neutralRoof]) {
        if (item) discovered.push(item);
      }

      const selected = chooseCandidate(discovered, lastIndex);
      if (selected === 'AMBIGUOUS') {
        return this.buildInsufficient(
          candles,
          timeframe,
          snapshotId,
          pipSize,
          'AMBIGUOUS_STRUCTURAL_CHANNEL_CANDIDATES',
          executionContextStatus,
        );
      }
      candidate = selected;
      if (candidate) geometrySource = 'DETECTED';
    }

    if (!candidate) {
      const pivots = detectFractalPivots(candles, left, right);
      return this.buildInsufficient(
        candles,
        timeframe,
        snapshotId,
        pipSize,
        `THREE_CONFIRMED_PIVOTS_NOT_AVAILABLE (highs=${pivots.highs.length}, lows=${pivots.lows.length})`,
        executionContextStatus,
      );
    }

    return this.buildAvailable(
      candles,
      candidate,
      timeframe,
      snapshotId,
      pipSize,
      projectionBars,
      intervalSeconds,
      geometrySource ?? 'DETECTED',
      executionContextStatus,
    );
  }

  update(_newData: any): void {
    // Motor puro: no conserva histórico ni estado de canal.
  }

  release(): void {
    // No hay recursos ni estado interno que liberar.
  }

  private buildInsufficient(
    candles: Candle[],
    timeframe: ChannelTimeframe | null,
    snapshotId: string | null,
    pipSize: number,
    reason: string,
    executionContextStatus: 'COMPLETE' | 'PARTIAL',
  ): ModelPrediction {
    const lastIndex = candles.length - 1;
    const last = candles[lastIndex];
    const metadata: InsufficientTrendChannelMetadata = {
      channel_id: null,
      timeframe,
      snapshotId,
      status: 'INSUFFICIENT_DATA',
      orientation: 'INDETERMINADO',
      evaluation: {
        bar_index: lastIndex,
        timestamp: last.time,
        close_price: last.close,
      },
      pip_size: pipSize,
      model_type: 'math_basic_trend_channel_v1',
      unavailable_reason: reason,
      geometry_source: null,
      execution_context_status: executionContextStatus,
      available_from: null,
      base_line_kind: null,
      origin: null,
      trajectory: null,
      current: null,
      projection: null,
      slope_pips_per_bar: null,
      anchors: null,
      chart_geometry: null,
    };

    return {
      // Adaptador neutro requerido por el contrato genérico IModel.
      // No representa dirección de mercado, confianza ni señal operativa.
      direction: 'LATERAL',
      confidence: 0,
      value: 0,
      metadata,
    } as ModelPrediction;
  }

  private buildAvailable(
    candles: Candle[],
    candidate: ChannelCandidate,
    timeframe: ChannelTimeframe | null,
    snapshotId: string | null,
    pipSize: number,
    projectionBars: number,
    intervalSeconds: number | null,
    geometrySource: 'DETECTED' | 'EXTERNAL_LOCK',
    executionContextStatus: 'COMPLETE' | 'PARTIAL',
  ): ModelPrediction {
    const lastIndex = candles.length - 1;
    const last = candles[lastIndex];
    const targetIndex = lastIndex + projectionBars;
    const originIndex = candidate.anchors.base_pivot_1.bar_index;
    const originTime = candidate.anchors.base_pivot_1.timestamp;
    const baseSlopePips = candidate.slope_price_per_bar / pipSize;

    const originCoordinates = computeCoordinates(candidate, originIndex);
    const currentCoordinates = computeCoordinates(candidate, lastIndex);
    const projectionCoordinates = computeCoordinates(candidate, targetIndex);

    const widthPips =
      (currentCoordinates.roof_price - currentCoordinates.floor_price) / pipSize;
    const distanceToRoof =
      (currentCoordinates.roof_price - last.close) / pipSize;
    const distanceToFloor =
      (last.close - currentCoordinates.floor_price) / pipSize;
    const relativePosition =
      (last.close - currentCoordinates.floor_price) /
      (currentCoordinates.roof_price - currentCoordinates.floor_price);

    const barsFromOrigin = lastIndex - originIndex;
    const elapsedTimeMs = (last.time - originTime) * 1000;
    const baseOriginPrice = candidate.anchors.base_pivot_1.price;
    const baseCurrentPrice = candidate.base_line_kind === 'FLOOR'
      ? currentCoordinates.floor_price
      : currentCoordinates.roof_price;
    const baseDisplacementPips = (baseCurrentPrice - baseOriginPrice) / pipSize;
    const targetTimestamp = intervalSeconds !== null
      ? last.time + intervalSeconds * projectionBars
      : null;

    const finiteOutputs = [
      ...Object.values(originCoordinates),
      ...Object.values(currentCoordinates),
      ...Object.values(projectionCoordinates),
      widthPips,
      distanceToRoof,
      distanceToFloor,
      relativePosition,
      baseSlopePips,
      barsFromOrigin,
      elapsedTimeMs,
      baseDisplacementPips,
    ];
    if (!finiteOutputs.every(Number.isFinite) || widthPips <= 0 || barsFromOrigin < 0) {
      // No se emite una geometría parcial ni se sustituyen resultados inválidos.
      return this.buildInsufficient(
        candles,
        timeframe,
        snapshotId,
        pipSize,
        'NON_FINITE_OR_DEGENERATE_CHANNEL_GEOMETRY',
        executionContextStatus,
      );
    }

    const p1 = candidate.anchors.base_pivot_1;
    const baseAtOrigin = candidate.base_line_kind === 'FLOOR'
      ? originCoordinates.floor_price
      : originCoordinates.roof_price;
    const floorOrigin = {
      bar_index: originIndex,
      timestamp: originTime,
      price: originCoordinates.floor_price,
    };
    const roofOrigin = {
      bar_index: originIndex,
      timestamp: originTime,
      price: originCoordinates.roof_price,
    };
    const midOrigin = {
      bar_index: originIndex,
      timestamp: originTime,
      price: originCoordinates.midline_price,
    };

    const floorCurrent = {
      bar_index: lastIndex,
      timestamp: last.time,
      price: currentCoordinates.floor_price,
    };
    const roofCurrent = {
      bar_index: lastIndex,
      timestamp: last.time,
      price: currentCoordinates.roof_price,
    };
    const midCurrent = {
      bar_index: lastIndex,
      timestamp: last.time,
      price: currentCoordinates.midline_price,
    };

    const floorProjection = {
      bar_index: targetIndex,
      timestamp: targetTimestamp,
      price: projectionCoordinates.floor_price,
    };
    const roofProjection = {
      bar_index: targetIndex,
      timestamp: targetTimestamp,
      price: projectionCoordinates.roof_price,
    };
    const midProjection = {
      bar_index: targetIndex,
      timestamp: targetTimestamp,
      price: projectionCoordinates.midline_price,
    };

    const chartGeometry: ChannelChartGeometry = {
      draw_mode: 'PARALLEL_CHANNEL',
      floor_line: {
        origin: floorOrigin,
        current: floorCurrent,
        projection: floorProjection,
      },
      roof_line: {
        origin: roofOrigin,
        current: roofCurrent,
        projection: roofProjection,
      },
      midline: {
        origin: midOrigin,
        current: midCurrent,
        projection: midProjection,
      },
      evaluated_close: {
        bar_index: lastIndex,
        timestamp: last.time,
        price: last.close,
      },
    };

    const channelId = createChannelId(timeframe, candidate.anchors);
    const metadata: AvailableTrendChannelMetadata = {
      channel_id: channelId,
      timeframe,
      snapshotId,
      status: 'AVAILABLE',
      orientation: candidate.orientation,
      evaluation: {
        bar_index: lastIndex,
        timestamp: last.time,
        close_price: last.close,
      },
      pip_size: pipSize,
      model_type: 'math_basic_trend_channel_v1',
      unavailable_reason: null,
      geometry_source: geometrySource,
      execution_context_status: executionContextStatus,
      available_from: candidate.available_from,
      base_line_kind: candidate.base_line_kind,
      origin: {
        bar_index: originIndex,
        timestamp: originTime,
        ...originCoordinates,
      },
      trajectory: {
        bars_from_origin: barsFromOrigin,
        elapsed_time_ms: elapsedTimeMs,
        base_line_displacement_pips: baseDisplacementPips,
      },
      current: {
        ...currentCoordinates,
        width_pips: widthPips,
        distance_to_roof_pips: distanceToRoof,
        distance_to_floor_pips: distanceToFloor,
        relative_position_pct: relativePosition,
      },
      projection: {
        ...projectionCoordinates,
        bars_ahead: projectionBars,
        target_bar_index: targetIndex,
        target_timestamp: targetTimestamp,
      },
      slope_pips_per_bar: baseSlopePips,
      anchors: candidate.anchors,
      chart_geometry: chartGeometry,
    };

    // Protege la coherencia del eje vertical sin redondear precios.
    if (
      !(metadata.current.roof_price > metadata.current.floor_price) ||
      !(metadata.origin.roof_price > metadata.origin.floor_price) ||
      !(metadata.projection.roof_price > metadata.projection.floor_price) ||
      !Number.isFinite(baseAtOrigin) ||
      p1.timestamp !== originTime
    ) {
      return this.buildInsufficient(
        candles,
        timeframe,
        snapshotId,
        pipSize,
        'CHANNEL_BOUNDS_INTEGRITY_FAILURE',
        executionContextStatus,
      );
    }

    return {
      // Campos genéricos neutrales exigidos por IModel. El consumidor debe
      // leer exclusivamente metadata para obtener geometría; estos campos
      // no expresan dirección de mercado ni confianza estadística.
      direction: 'LATERAL',
      confidence: 0,
      value: 0,
      metadata,
    } as ModelPrediction;
  }
}

export default TrendChannelEngineV1;
