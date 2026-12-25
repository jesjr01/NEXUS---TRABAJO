import { ModelPrediction } from '../../../../core/interfaces';

// ============================================================================
// ENTRADA: CONTRATO DEL MOTOR DE GEOMETRÍA PURA (NO SE MODIFICA)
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
// SALIDA: CONTRATO ORIGINAL (SE CONSERVA SIN CAMBIOS)
// ============================================================================

export interface LabeledPivot {
  price: number;
  candle_index: number;
  label: 'HH' | 'HL' | 'LH' | 'LL' | 'INITIAL';
}

export interface TrendClusterOutput {
  cluster_id: 'trend_cluster_m15';
  timeframe: 'M15';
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
  latest_extreme: LabeledPivotState;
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
  //   ANTES: atr * 1e-8 → en EURUSD M15 (ATR ≈ 0.0005) daba 5e-12, funcionalmente cero.
  //          Etiquetaba HH/LH pivotes que el mercado trata como Equal Highs / Equal Lows.
  //   AHORA: atr * 0.1 → en EURUSD M15 da ≈ 0.5 pips (banda de igualdad típica del par).
  //          Cualquier pivote dentro de esa banda se omite (no recibe HH/HL/LH/LL).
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
// Se ejecuta una sola vez. El motor geométrico no se modifica.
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

    // Tanto la vela del pivote como su vela de confirmación deben
    // pertenecer al snapshot analizado.
    if (
      !candleIndexes.has(pivot.candle_index) ||
      !candleIndexes.has(pivot.confirmed_at_index)
    ) {
      warnings.add('PIVOT_OUTSIDE_CANDLE_WINDOW_IGNORED');
      continue;
    }

    // Nunca utilizar un pivote antes de su confirmación ni uno futuro.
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

  // Orden determinista, sin alterar los índices originales del motor.
  valid.sort((a, b) =>
    a.candle_index - b.candle_index ||
    a.time - b.time ||
    (a.type === 'FLOOR' ? -1 : 1)
  );

  return valid;
}

// ============================================================================
// ETIQUETADO DE PIVOTES: HH / HL / LH / LL
// Los iguales se omiten porque el contrato original no define etiqueta EQUAL.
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
      // No se inventa HH/HL/LH/LL para un precio igual.
      // El último pivote distinto continúa siendo la referencia.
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

// ============================================================================
// IDENTIFICACIÓN DE TENDENCIA ESTRUCTURAL ACTUAL
// Una tendencia se considera establecida cuando existen dos progresiones
// de máximos y mínimos y el último nivel protegido permanece intacto.
// Si el nivel protegido se rompe, este cluster no declara la tendencia opuesta:
// devuelve LATERAL y deja la evaluación del posible cambio al otro cluster.
// ============================================================================

function findBullishCandidate(
  floors: LabeledPivotState[],
  ceilings: LabeledPivotState[],
  currentPrice: number,
  warnings: Set<string>
): TrendCandidate | null {
  const higherHighs = statesWithLabel(ceilings, 'HH');
  const higherLows = statesWithLabel(floors, 'HL');

  if (higherHighs.length < 2 || higherLows.length < 2) return null;

  const previousHH = higherHighs[higherHighs.length - 2];
  const latestHH = higherHighs[higherHighs.length - 1];

  const lowsBeforeLatestHH = higherLows.filter(
    state => state.pivot.candle_index < latestHH.pivot.candle_index
  );

  if (lowsBeforeLatestHH.length < 2) return null;

  // El HL protegido es el último HL formado entre el HH anterior
  // y el HH más reciente.
  const protectedFloor = [...higherLows]
    .reverse()
    .find(state =>
      state.pivot.candle_index > previousHH.pivot.candle_index &&
      state.pivot.candle_index < latestHH.pivot.candle_index
    );

  if (!protectedFloor) return null;

  // Solo invalida la estructura un suelo posterior que perfore el precio
  // del HL protegido. Una etiqueta LL respecto a otro suelo no basta.
  const floorActuallyBroken = floors.some(state =>
    state.pivot.candle_index > protectedFloor.pivot.candle_index &&
    state.pivot.price < protectedFloor.pivot.price
  );

  if (floorActuallyBroken || currentPrice < protectedFloor.pivot.price) {
    warnings.add('BULLISH_PROTECTED_FLOOR_BROKEN');
    return null;
  }

  const originIndex = Math.min(
    previousHH.pivot.candle_index,
    lowsBeforeLatestHH[lowsBeforeLatestHH.length - 2].pivot.candle_index
  );

  return {
    direction: 'ALCISTA',
    protected_level: protectedFloor,
    origin_index: originIndex,
    latest_extreme: latestHH
  };
}

function findBearishCandidate(
  floors: LabeledPivotState[],
  ceilings: LabeledPivotState[],
  currentPrice: number,
  warnings: Set<string>
): TrendCandidate | null {
  const lowerLows = statesWithLabel(floors, 'LL');
  const lowerHighs = statesWithLabel(ceilings, 'LH');

  if (lowerLows.length < 2 || lowerHighs.length < 2) return null;

  const previousLL = lowerLows[lowerLows.length - 2];
  const latestLL = lowerLows[lowerLows.length - 1];

  const highsBeforeLatestLL = lowerHighs.filter(
    state => state.pivot.candle_index < latestLL.pivot.candle_index
  );

  if (highsBeforeLatestLL.length < 2) return null;

  // El LH protegido es el último LH formado entre el LL anterior
  // y el LL más reciente.
  const protectedCeiling = [...lowerHighs]
    .reverse()
    .find(state =>
      state.pivot.candle_index > previousLL.pivot.candle_index &&
      state.pivot.candle_index < latestLL.pivot.candle_index
    );

  if (!protectedCeiling) return null;

  // Solo invalida la estructura un techo posterior que supere el precio
  // del LH protegido. Una etiqueta HH respecto a otro techo no basta.
  const ceilingActuallyBroken = ceilings.some(state =>
    state.pivot.candle_index > protectedCeiling.pivot.candle_index &&
    state.pivot.price > protectedCeiling.pivot.price
  );

  if (ceilingActuallyBroken || currentPrice > protectedCeiling.pivot.price) {
    warnings.add('BEARISH_PROTECTED_CEILING_BROKEN');
    return null;
  }

  const originIndex = Math.min(
    previousLL.pivot.candle_index,
    highsBeforeLatestLL[highsBeforeLatestLL.length - 2].pivot.candle_index
  );

  return {
    direction: 'BAJISTA',
    protected_level: protectedCeiling,
    origin_index: originIndex,
    latest_extreme: latestLL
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

// ============================================================================
// AGOTAMIENTO DE LA TENDENCIA
// Exige contracción del impulso y aumento relativo del retroceso.
// No detecta ni confirma una reversión.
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

  // Sin una corrección entre los dos impulsos y otra posterior al último,
  // no hay comparación suficiente para declarar agotamiento.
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
// CLUSTER DE TENDENCIA TÁCTICA M15
// ÚNICA RESPONSABILIDAD: describir la tendencia M15 actualmente establecida.
// ============================================================================

export class TacticalTrendGeometryCluster {
  public static process(
    predictions: Record<string, any>,
    context: {
      symbol: string;
      barTimestamp: number | string;
      snapshotId: string;
      currentPrice: number;
    }
  ): TrendClusterOutput | null {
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
      context.currentPrice <= 0
    ) {
      return null;
    }

    const geomPred = predictions['math_basic_geometry_v1'] as ModelPrediction | undefined;
    if (!geomPred || !isDict(geomPred.metadata)) return null;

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
      return null;
    }

    const candles = geom.candles;
    const atr = geom.current_atr;
    const currentPrice = context.currentPrice;
    const lastCandleIndex = candles[candles.length - 1].index;
    const warnings = new Set<string>();

    // ------------------------------------------------------------------------
    // 3. VALIDACIÓN CAUSAL DE PIVOTES (UNA SOLA EJECUCIÓN)
    // ------------------------------------------------------------------------

    const pivots = validatePivots(geom.pivots, candles, warnings);
    const validFloors = pivots.filter(pivot => pivot.type === 'FLOOR');
    const validCeilings = pivots.filter(pivot => pivot.type === 'CEILING');

    if (validFloors.length < 2 || validCeilings.length < 2) return null;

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
    // 5. DIAGNÓSTICO DE LA TENDENCIA ACTUAL
    // ------------------------------------------------------------------------

    const bullishCandidate = findBullishCandidate(
      floorStates,
      ceilingStates,
      currentPrice,
      warnings
    );

    const bearishCandidate = findBearishCandidate(
      floorStates,
      ceilingStates,
      currentPrice,
      warnings
    );

    let direction: TrendDirection = 'LATERAL';
    let activeCandidate: TrendCandidate | null = null;

    if (bullishCandidate && bearishCandidate) {
      warnings.add('CONFLICTING_DIRECTIONAL_STRUCTURES');
    } else if (bullishCandidate) {
      direction = 'ALCISTA';
      activeCandidate = bullishCandidate;
    } else if (bearishCandidate) {
      direction = 'BAJISTA';
      activeCandidate = bearishCandidate;
    } else {
      warnings.add('NO_CLEAR_ESTABLISHED_DIRECTIONAL_TREND');
    }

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
    }

    let forceClassification: TrendClusterOutput['force_classification'] = 'DEBIL';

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

    // Este cluster no emite INICIO ni evalúa posibles reversiones.
    // El contrato original no tiene una fase LATERAL; en ese caso se usa
    // CONTINUACION como valor neutral de compatibilidad y se deja advertencia.
    const phase: TrendClusterOutput['trend_phase'] =
      exhaustionDetected ? 'AGOTAMIENTO' : 'CONTINUACION';

    if (direction === 'LATERAL') {
      warnings.add('TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE');
    }

    // ------------------------------------------------------------------------
    // 9. SALIDA: CONTRATO ORIGINAL, SIN CAMPOS NUEVOS
    // ------------------------------------------------------------------------

    return {
      cluster_id: 'trend_cluster_m15',
      timeframe: 'M15',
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
    };
  }
}

export function calculateTacticalTrendCluster(
  predictions: Record<string, any>,
  context: {
    snapshotId: string;
    timeframe: 'M15';
    symbol: string;
    barTimestamp: number | string;
    candleClosed: boolean;
    currentPrice?: number;
  }
): TrendClusterOutput | null {
  const geomPred = predictions['math_basic_geometry_v1'] as ModelPrediction | undefined;
  const geom = geomPred?.metadata as GeometryOutput | undefined;
  const resolvedPrice = context.currentPrice && context.currentPrice > 0
    ? context.currentPrice
    : (geom?.pivots && geom.pivots.length > 0 ? geom.pivots[geom.pivots.length - 1].price : 1.0);

  return TacticalTrendGeometryCluster.process(predictions, {
    symbol: context.symbol,
    barTimestamp: context.barTimestamp,
    snapshotId: context.snapshotId,
    currentPrice: resolvedPrice
  });
}
