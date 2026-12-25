/**
 * NEXUS EUR/USD — MACRO TREND GEOMETRY CLUSTER H1
 * ENSAMBLE MAYOR
 *
 * Adaptación directa del esqueleto TacticalTrendGeometryCluster M15.
 * MISMA geometría, MISMO etiquetado HH/HL/LH/LL, MISMA identificación de
 * tendencia, MISMA fuerza y MISMO agotamiento. La temporalidad de entrada es H1
 * y la ventana operativa de este nivel es de 72 velas H1 cerradas.
 *
 * Responsabilidad única: describir la tendencia H1 actualmente establecida.
 * No detecta ni confirma reversiones, no usa un cluster compañero, no decide
 * dirección operacional M5, entradas, permisos, SL, TP, RR ni ejecución.
 *
 * PureGeometryEngine es externo y se consume desde la predicción existente
 * `math_basic_geometry_v1`. Este archivo NO ejecuta ni modifica el motor.
 */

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
// CONTRATO PÚBLICO H1 — SE CONSERVA EL CONTRATO FINAL EXISTENTE
// ============================================================================

export type MacroTrendDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type MacroLateralSubtype =
  | 'RANGO_OPERABLE'
  | 'CAOTICO'
  | 'COMPRESION_PRE_RUPTURA'
  | 'SALIENDO_DE_RANGO'
  | 'NO_APLICA'
  | 'INDETERMINADO';
export type MacroTrendStrengthClass = 'BAJA' | 'MEDIA' | 'ALTA';
export type MacroExhaustionLevel = 'NINGUNO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';
export type MacroExhaustionVia = 'MOMENTUM' | 'ESTRUCTURA' | 'AMBOS' | 'NINGUNO';

/**
 * Contrato final de cinco campos de MacroTrendCluster_H1_Contrato_Final.ts.
 * Los scores geométricos se calculan internamente y se convierten a estas
 * clasificaciones. No se amplía la salida pública.
 */
export interface MacroTrendOutput {
  macro_trend_direction: MacroTrendDirection;
  macro_lateral_subtype: MacroLateralSubtype;
  macro_trend_strength_class: MacroTrendStrengthClass;
  macro_exhaustion_level: MacroExhaustionLevel;
  macro_exhaustion_via: MacroExhaustionVia;
}

/** Mismo contexto que usa TacticalTrendGeometryCluster, tomado de H1. */
export interface MacroTrendContext {
  symbol: string;
  barTimestamp: string | number;
  snapshotId: string;
  currentPrice: number;
}

const EXPECTED_H1_CANDLES = 72;
const GEOMETRY_MODEL_ID = 'math_basic_geometry_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validTimestamp(value: string | number): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  return typeof value === 'string' && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

function classifyMacroStrength(score: number): MacroTrendStrengthClass {
  if (score < 0.35) return 'BAJA';
  if (score < 0.65) return 'MEDIA';
  return 'ALTA';
}

function classifyMacroExhaustion(score: number): MacroExhaustionLevel {
  if (score < 0.15) return 'NINGUNO';
  if (score < 0.35) return 'BAJO';
  if (score < 0.60) return 'MEDIO';
  if (score < 0.80) return 'ALTO';
  return 'CRITICO';
}

interface LabeledPivot {
  price: number;
  candle_index: number;
  label: 'HH' | 'HL' | 'LH' | 'LL' | 'INITIAL';
}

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
  // Tolerancia mínima para evitar que ruido de punto flotante cree HH/HL falsos.
  const tolerance = Math.max(1e-10, atr * 1e-8);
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
// MACRO TREND GEOMETRY CLUSTER H1
// ÚNICA RESPONSABILIDAD: describir la tendencia H1 actualmente establecida.
// ============================================================================

export class MacroTrendGeometryCluster {
  public static process(
    predictions: Record<string, unknown>,
    context: MacroTrendContext
  ): MacroTrendOutput | null {
    // 1. CONTEXTO: solo H1, snapshot identificado y vela cerrada.
    if (
      !isRecord(predictions) ||
      !context ||
      typeof context.symbol !== 'string' || context.symbol.trim().length === 0 ||
      typeof context.snapshotId !== 'string' || context.snapshotId.trim().length === 0 ||
      !validTimestamp(context.barTimestamp) ||
      !finite(context.currentPrice) || context.currentPrice <= 0
    ) {
      return null;
    }

    // 2. CONSUMIR LA MISMA SALIDA GEOMÉTRICA YA CALCULADA PARA H1.
    const geometryPrediction = predictions[GEOMETRY_MODEL_ID];
    if (!isRecord(geometryPrediction) || !isRecord(geometryPrediction.metadata)) return null;
    const geom = geometryPrediction.metadata as unknown as GeometryOutput;

    if (
      !validateCandles(geom.candles) ||
      geom.candles.length !== EXPECTED_H1_CANDLES ||
      !Array.isArray(geom.pivots) ||
      !finite(geom.current_atr) || geom.current_atr <= 0
    ) {
      return null;
    }

    const candles = geom.candles;
    const atr = geom.current_atr;
    const currentPrice = context.currentPrice;
    const lastCandleIndex = candles[candles.length - 1].index;
    const warnings = new Set<string>();

    // 3. VALIDACIÓN CAUSAL DE PIVOTES — misma función que M15.
    const pivots = validatePivots(geom.pivots, candles, warnings);
    const validFloors = pivots.filter(pivot => pivot.type === 'FLOOR');
    const validCeilings = pivots.filter(pivot => pivot.type === 'CEILING');

    if (validFloors.length < 2 || validCeilings.length < 2) return null;

    // 4. RECONSTRUCCIÓN HH / HL / LH / LL — mismo algoritmo que M15.
    const floorStates = labelPivotSeries(pivots, 'FLOOR', atr, warnings);
    const ceilingStates = labelPivotSeries(pivots, 'CEILING', atr, warnings);

    // 5. TENDENCIA ESTRUCTURAL ACTUAL — mismo algoritmo que M15.
    const bullishCandidate = findBullishCandidate(
      floorStates, ceilingStates, currentPrice, warnings
    );
    const bearishCandidate = findBearishCandidate(
      floorStates, ceilingStates, currentPrice, warnings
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

    // 6. FUERZA — misma fórmula geométrica del táctico; umbrales de clase
    //    conforme al contrato macro H1.
    let forceScore = 0;
    if (direction === 'ALCISTA' || direction === 'BAJISTA') {
      forceScore = calculateForce(candles, pivots, atr, direction);
    }
    const strengthClass = classifyMacroStrength(forceScore);

    // 7. AGOTAMIENTO — misma comparación de impulsos/retrocesos del táctico.
    let exhaustionScore = 0;
    let exhaustionDetected = false;
    if (direction === 'ALCISTA' || direction === 'BAJISTA') {
      const exhaustion = calculateExhaustion(pivots, direction);
      exhaustionScore = exhaustion.score;
      exhaustionDetected = exhaustion.detected;
    }
    if (exhaustionDetected) warnings.add('TREND_EXHAUSTION_DETECTED');

    // La contracción de impulsos y expansión de retrocesos representa
    // deterioro del momentum direccional medido geométricamente. No se declara
    // ESTRUCTURA porque este algoritmo no confirma una ruptura del swing.
    const exhaustionVia: MacroExhaustionVia = exhaustionScore >= 0.15
      ? 'MOMENTUM'
      : 'NINGUNO';

    const output: MacroTrendOutput = {
      macro_trend_direction: direction,
      macro_lateral_subtype: direction === 'LATERAL' ? 'INDETERMINADO' : 'NO_APLICA',
      macro_trend_strength_class: strengthClass,
      macro_exhaustion_level: classifyMacroExhaustion(exhaustionScore),
      macro_exhaustion_via: exhaustionVia
    };

    // 8. CONSISTENCIA CONTRACTUAL FINAL.
    if (
      (output.macro_trend_direction === 'LATERAL' && output.macro_lateral_subtype === 'NO_APLICA') ||
      (output.macro_trend_direction !== 'LATERAL' && output.macro_lateral_subtype !== 'NO_APLICA') ||
      ((output.macro_exhaustion_level === 'ALTO' || output.macro_exhaustion_level === 'CRITICO') &&
        output.macro_exhaustion_via === 'NINGUNO')
    ) {
      return null;
    }

    // Para mantener la responsabilidad única, el score, la edad y los pivotes
    // se calculan internamente; la salida pública conserva el contrato H1.
    void lastCandleIndex;
    void activeCandidate;
    void exhaustionDetected;
    void warnings;

    return Object.freeze(output);
  }
}

/**
 * Punto de entrada con el nombre funcional del MacroTrendCluster existente.
 * Mantiene una llamada simple; el contexto debe corresponder al último cierre H1.
 */
export function calculateMacroTrendCluster(
  predictions: Record<string, unknown>,
  context: MacroTrendContext
): MacroTrendOutput | null {
  return MacroTrendGeometryCluster.process(predictions, context);
}
