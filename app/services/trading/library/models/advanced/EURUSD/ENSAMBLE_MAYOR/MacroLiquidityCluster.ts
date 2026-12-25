/**
 * ============================================================================
 * AVISO DE CIERRE Y RESTRICCIÓN ABSOLUTA DE USO — LIQUIDEZ MACRO H1
 * ============================================================================
 * ESTE CLÚSTER QUEDA CERRADO Y SU USO ESTÁ PROHIBIDO.
 * - NO interpreta liquidez ni volumen institucional real, aunque sus métricas
 *   intenten representarlo o aproximarlo.
 * - El broker NO posee capacidad para entregar liquidez ni volumen
 *   institucional global (OTC / profundidad agregada real).
 * - El clúster usurpa un criterio que no puede medir de forma global.
 * - NO será tomado en análisis ni podrá ser usado por ningún módulo o
 *   consumidor mientras este aviso permanezca en el archivo.
 * - ÚNICAMENTE cuando este aviso sea retirado desaparecerá la restricción
 *   y podrá volver a utilizarse; mientras permanezca aquí, su uso es nulo.
 * ============================================================================
 *
 * ============================================================================
 * MACRO_LIQUIDITY_CLUSTER — EUR/USD — ENSAMBLE MAYOR H1
 * Version: 3.0.0
 * ============================================================================
 *
 * RESPONSABILIDAD
 * --------------
 * Construir una lectura macro, descriptiva y trazable de las referencias de
 * liquidez INFERIDA y de los eventos de precio que LiquidityMapEngineV1
 * reporta desde el feed del broker para la ventana H1 procesada.
 *
 * Este clúster publica SOLAMENTE DOS metadatas:
 *   1. macro_observed_liquidity_snapshot
 *   2. macro_observed_liquidity_events
 *
 * FUENTES
 * ------
 * PRINCIPAL:
 *   math_basic_liquidity_map_v1
 *
 * SECUNDARIAS / CONTEXTO:
 *   math_orderflow_imbalance   — proxy OHLCV acumulado en 20 velas.
 *   math_basic_orderflow_v1    — proxies OHLCV de la vela actual y su ventana.
 *
 * LÍMITES EPISTÉMICOS OBLIGATORIOS
 * --------------------------------
 * - Estas referencias proceden del feed del broker; no son liquidez global OTC.
 * - No representan órdenes institucionales, profundidad agregada ni intención.
 * - Tick volume / volume del broker representa actividad del feed observado.
 * - Order Flow usa aproximaciones derivadas de OHLCV; no es bid/ask delta real.
 * - Un sweep es el patrón geométrico reportado por el productor; no confirma
 *   ejecución de stops, participantes ni una trampa institucional.
 * - Coincidencias entre los tres productores NO son tres fuentes independientes:
 *   trabajan sobre el mismo feed y parte de sus cálculos puede solaparse.
 * - liquidity_heat_index y price_attraction_field se conservan como diagnósticos
 *   originales del productor; no son una validación externa ni una probabilidad.
 * - No se genera BUY/SELL, tendencia, institutional_pressure, absorption
 *   probability ni un sesgo direccional del precio.
 *
 * PRINCIPIO DE ANÁLISIS
 * --------------------
 * Concentrar la salida no significa perder las referencias originales:
 * el snapshot conserva zonas tipadas, recuentos, geometría y Order Flow como
 * contexto; la segunda metadata conserva eventos y trazabilidad disponible.
 * No se suman fuerzas heterogéneas ni se cuentan dos veces las mismas zonas.
 *
 * TEMPORALIDAD Y CICLO
 * -------------------
 * - Este archivo corresponde exclusivamente a ENSAMBLE MAYOR H1.
 * - No incorpora M15/M5 ni mantiene estado entre ciclos.
 * - referencePrice, atr y observedAt deben llegar en context desde el llamador
 *   C4 y corresponder al mismo snapshot H1 de velas cerradas.
 * - observedAt se conserva en unidades nativas del timestamp suministrado;
 *   este clúster no convierte segundos/milisegundos ni fabrica fechas.
 * - No crea, modifica ni reemplaza snapshotId. La envoltura de trazabilidad
 *   C0→C8 debe conservar el snapshotId original fuera de estas dos metadatas.
 * - Sin observedAt, referencePrice o ATR, la salida puede existir como PARTIAL;
 *   las distancias o el tiempo no disponibles permanecen null.
 *
 * REUTILIZACIÓN Y EXCLUSIONES DEL CÓDIGO ANTERIOR
 * -----------------------------------------------
 * Se reutilizan las operaciones válidas: validación numérica, extracción de
 * precios, clasificación ABOVE/BELOW, distancias pips/ATR, selección por lado,
 * lectura de sweeps y lectura de Order Flow.
 *
 * Se eliminan: sumStrength, calculateTargetBias, institutional_pressure,
 * liquidity_bias, absorption_probability, liquidityPressureScore y cualquier
 * puntuación sintética que mezcle unidades o se presente como fuerza institucional.
 *
 * NOTAS SOBRE EL PRODUCTOR ACTUAL (LiquidityMapEngineV1 v1.1.0)
 * -------------------------------------------------------------
 * - window_period por defecto: 50 velas.
 * - swing_length por defecto: 5.
 * - tolerancia de clustering del productor: ATR × 0.1.
 * - POOL_HIGH/LOW: agrupación de 3 o más swings.
 * - EQUAL_HIGH/LOW: agrupación de exactamente 2 swings.
 * - tactical_zones es una representación duplicada de las zonas fuente: NO se
 *   vuelve a contar como una segunda observación.
 * - volume_cluster_zones usa volume > 2×media y rango < 0.8×ATR; se etiqueta
 *   actividad del broker, NO pool de liquidez.
 * - el sweep scan actual revisa las últimas 10 velas de la entrada del productor.
 * - el índice de un sweep pertenece al array entregado a predict(), no es un
 *   índice histórico global ni un ID de vela universal.
 *
 * CRITERIO DE CONCENTRACIÓN DEL CLÚSTER
 * ------------------------------------
 * Para describir proximidad entre referencias de distintas categorías, se usa
 * una agrupación geométrica cuyo ancho máximo es 0.1 ATR H1, heredado de la
 * tolerancia de clustering declarada por LiquidityMapEngineV1.
 * Esta agrupación NO añade fuerza, NO implica independencia estadística y NO
 * equivale a confirmación institucional. Solo identifica referencias cercanas.
 *
 * CONTRATO DE CONSUMO
 * ------------------
 * - snapshot: fotografía del mapa H1 observado en este ciclo; no es memoria.
 * - events: eventos reportados por el productor en su ventana de detección.
 * - No interpretar ausencia en el snapshot como inexistencia global.
 * - No interpretar [] como ausencia permanente; significa sin elementos
 *   reportados en la ventana actual.
 * - No interpretar producer_strength como una fuerza comparable entre tipos.
 * - No usar Order Flow para confirmar institucionalmente una zona.
 * - Los niveles estructurales y los muros S/R siguen siendo responsabilidad de
 *   MacroStructureCluster; este clúster no sustituye su geometría.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// TIPOS DE ENTRADA
// ---------------------------------------------------------------------------

type Dict = Record<string, any>;

type ZoneSide = 'ABOVE' | 'BELOW' | 'AT_PRICE' | 'UNKNOWN';

type LiquidityReferenceType =
  | 'POOL_HIGH'
  | 'POOL_LOW'
  | 'EQUAL_HIGH'
  | 'EQUAL_LOW';

type LiquidityMapRegime =
  | 'ACCUMULATION ZONE'
  | 'DISTRIBUTION ZONE'
  | 'LIQUIDITY RUN ZONE'
  | 'CLEAN TREND ZONE'
  | 'LOW INTEREST ZONE';

/**
 * Contexto ya utilizado por el clúster anterior, con `observedAt` aditivo.
 * C4 debe suministrar observedAt desde la última vela H1 cerrada del mismo
 * snapshot. Si el llamador todavía no lo entrega, permanece null.
 */
export interface MacroLiquidityClusterContext {
  referencePrice?: number | null;
  atr?: number | null;
  timeframe?: string;
  observedAt?: number | null;
}

// ---------------------------------------------------------------------------
// CONTRATO PÚBLICO — SOLO DOS CAMPOS EN LA SALIDA DEL CLÚSTER
// ---------------------------------------------------------------------------

export interface MacroLiquidityReference {
  reference_id: string;
  reference_type: LiquidityReferenceType;
  price: number;
  side: ZoneSide;
  distance_pips: number | null;
  distance_atr: number | null;
  /**
   * Valor original de LiquidityMapEngineV1. Para EQUAL suele ser 2;
   * para POOL representa el recuento de swings agrupados. No es probabilidad.
   */
  producer_strength: number | null;
  strength_semantics: 'SWING_COUNT';
  source: 'math_basic_liquidity_map_v1';
}

export interface MacroLiquidityGeometricConcentration {
  concentration_ref: string;
  side: ZoneSide;
  lower_price: number;
  upper_price: number;
  width_pips: number;
  width_atr: number | null;
  reference_ids: string[];
  reference_types: LiquidityReferenceType[];
  reference_count: number;
  relationship: 'ATR_BASED_GEOMETRIC_PROXIMITY_ONLY';
  /** Tolerancia heredada del productor: 0.1 ATR. */
  tolerance_atr: 0.1;
}

export interface MacroBrokerActivityZone {
  zone_ref: string;
  price: number;
  side: ZoneSide;
  distance_pips: number | null;
  distance_atr: number | null;
  /** strength del productor = volumen de esa vela / volumen medio de ventana. */
  relative_volume_ratio: number | null;
  detection_basis: 'VOLUME_GT_2X_MEAN_AND_RANGE_LT_0_8_ATR';
  interpretation: 'BROKER_FEED_ACTIVITY_NOT_LIQUIDITY_POOL';
  source: 'math_basic_liquidity_map_v1';
}

export interface MacroObservedLiquiditySnapshot {
  schema_version: '1.0.0';
  scope: {
    market: 'EURUSD';
    timeframe: 'H1';
    source_scope: 'BROKER_FEED';
  };
  observation: {
    /** Timestamp original del llamador; unidad nativa, sin conversión. */
    observed_at: number | null;
    reference_price: number | null;
    reference_atr: number | null;
    timestamp_unit: 'CALLER_NATIVE_UNVERIFIED';
  };
  data_status: 'COMPLETE' | 'PARTIAL';
  reference_status: 'REFERENCES_PRESENT' | 'NO_REFERENCES_REPORTED';
  source_coverage: {
    liquidity_map: 'AVAILABLE';
    orderflow_imbalance: 'AVAILABLE' | 'UNAVAILABLE';
    orderflow_engine: 'AVAILABLE' | 'UNAVAILABLE';
  };
  missing_context: Array<'OBSERVED_AT' | 'REFERENCE_PRICE' | 'ATR'>;
  liquidity_references: MacroLiquidityReference[];
  concentration_summary: {
    above: {
      reference_count: number;
      pool_count: number;
      equal_high_count: number;
      reference_ids: string[];
    };
    below: {
      reference_count: number;
      pool_count: number;
      equal_low_count: number;
      reference_ids: string[];
    };
    at_price_count: number;
    unknown_side_count: number;
    /** Grupos geométricos; no son fuerza ni confirmaciones independientes. */
    geometric_concentrations: MacroLiquidityGeometricConcentration[];
  };
  broker_activity_zones: MacroBrokerActivityZone[];
  orderflow_context: {
    imbalance_20_bars: {
      imbalance: number | null;
      buy_pressure: number | null;
      sell_pressure: number | null;
      accumulation_flag: boolean | null;
      distribution_flag: boolean | null;
      exhaustion_flag: boolean | null;
      /** El productor analiza 20 velas OHLCV del feed. */
      window_bars: 20;
      interpretation: 'BROKER_OHLCV_ACTIVITY_PROXY';
    };
    current_bar_activity: {
      candle_pressure_index: number | null;
      order_imbalance_score: number | null;
      volume_aggression_normalized: number | null;
      buy_volume_normalized: number | null;
      sell_volume_normalized: number | null;
      liquidity_absorption_normalized: number | null;
      market_initiative_score: number | null;
      /** Nombre original del productor conservado, pero solo como proxy geométrico. */
      stop_hunt_score: number | null;
      interpretation: 'CURRENT_BROKER_OHLCV_ACTIVITY_PROXIES';
    };
    cross_window_relation: 'SAME_SIGN' | 'OPPOSITE_SIGN' | 'NEUTRAL' | 'UNAVAILABLE';
    independence: 'SAME_BROKER_FEED_NOT_INDEPENDENT_CONFIRMATION';
  };
  producer_diagnostics: {
    liquidity_heat_index: number | null;
    liquidity_heat_index_semantics: 'PRODUCER_COUNT_WEIGHTED_HEURISTIC';
    price_attraction_field: number | null;
    price_attraction_field_semantics: 'POSITIVE_ZONE_PROXIMITY_AGGREGATE_NOT_DIRECTIONAL';
    regime_state: LiquidityMapRegime | null;
    regime_state_semantics: 'PRODUCER_HEURISTIC_NOT_INSTITUTIONAL_ACCUMULATION_OR_DISTRIBUTION';
    interpretation: 'RAW_PRODUCER_DIAGNOSTICS_NOT_INSTITUTIONAL_VALIDATION';
  };
}

export interface MacroObservedLiquidityEvent {
  event_ref: string;
  event_type: 'SWEEP_HIGH' | 'SWEEP_LOW';
  swept_level: number;
  source_bar_index: number;
  /** Timestamp exacto reportado por LiquidityMap; puede ser null. */
  event_timestamp: number | null;
  timestamp_status: 'AVAILABLE' | 'UNAVAILABLE';
  /**
   * Swing(s) candidatos reconstruidos por igualdad exacta de nivel, tipo y
   * condición swing.index < event.index. No se finge que el productor haya
   * entregado un anchor ID.
   */
  candidate_anchor_swing_indices: number[];
  anchor_mapping_status: 'MATCHED_BY_LEVEL_AND_TYPE' | 'NOT_EXPOSED_BY_PRODUCER';
  /** Referencias del snapshot cercanas dentro de la tolerancia 0.1 ATR. */
  related_reference_ids: string[];
  association_basis: 'SAME_SIDE_AND_WITHIN_0_1_ATR' | 'NO_ASSOCIATION';
  evidence_basis:
    | 'HIGH_PENETRATION_AND_CLOSE_BELOW'
    | 'LOW_PENETRATION_AND_CLOSE_ABOVE';
  interpretation: 'BROKER_FEED_PRICE_PATTERN_NOT_CONFIRMED_ORDER_EXECUTION';
  source: 'math_basic_liquidity_map_v1';
  /** Si el productor emitió duplicados del mismo evento para swings del mismo nivel. */
  producer_occurrence_count: number;
}

export interface MacroObservedLiquidityEvents {
  schema_version: '1.0.0';
  scope: {
    market: 'EURUSD';
    timeframe: 'H1';
    source_scope: 'BROKER_FEED';
  };
  observation: {
    observed_at: number | null;
    timestamp_unit: 'CALLER_NATIVE_UNVERIFIED';
  };
  data_status: 'EVENTS_REPORTED' | 'NO_EVENTS_REPORTED' | 'PARTIAL_TIMESTAMP';
  detection_scope: {
    liquidity_map_window_bars: 50;
    sweep_scan_recent_bars: 10;
    index_semantics: 'INDEX_WITHIN_PRODUCER_INPUT_ARRAY';
  };
  events: MacroObservedLiquidityEvent[];
}

export interface MacroLiquidityClusterOutput {
  macro_observed_liquidity_snapshot: MacroObservedLiquiditySnapshot;
  macro_observed_liquidity_events: MacroObservedLiquidityEvents;
}

// ---------------------------------------------------------------------------
// CONSTANTES — ALINEADAS CON LiquidityMapEngineV1 REVISADO
// ---------------------------------------------------------------------------

const EURUSD_PIP_SIZE = 0.0001;
const PRICE_TOLERANCE = 1e-8;
const PRODUCER_CLUSTER_TOLERANCE_ATR = 0.1;
const PRODUCER_WINDOW_BARS = 50;
const PRODUCER_SWEEP_SCAN_BARS = 10;
const ORDERFLOW_IMBALANCE_WINDOW_BARS = 20;

// ---------------------------------------------------------------------------
// UTILIDADES DE VALIDACIÓN
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function finiteOrNull(value: unknown): number | null {
  return isFiniteNumber(value) ? value : null;
}

function booleanOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function validArray(value: unknown): Dict[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function round(value: number, decimals = 8): number {
  return Number(value.toFixed(decimals));
}

function getMetadata(prediction: unknown): Dict | null {
  if (!isRecord(prediction) || !isRecord(prediction.metadata)) return null;
  return prediction.metadata;
}

function getPrice(item: unknown, preferredFields: string[]): number | null {
  if (!isRecord(item)) return null;
  for (const field of preferredFields) {
    if (isFiniteNumber(item[field]) && item[field] > 0) return item[field];
  }
  return null;
}

function getZoneSide(price: number, referencePrice: number | null): ZoneSide {
  if (referencePrice === null) return 'UNKNOWN';
  const delta = price - referencePrice;
  if (Math.abs(delta) <= PRICE_TOLERANCE) return 'AT_PRICE';
  return delta > 0 ? 'ABOVE' : 'BELOW';
}

function calculateDistancePips(price: number, referencePrice: number | null): number | null {
  if (referencePrice === null) return null;
  return round(Math.abs(price - referencePrice) / EURUSD_PIP_SIZE, 4);
}

function calculateDistanceAtr(price: number, referencePrice: number | null, atr: number | null): number | null {
  if (referencePrice === null || atr === null || atr <= 0) return null;
  return round(Math.abs(price - referencePrice) / atr, 6);
}

function normalizeLiquidityReferenceType(value: unknown): LiquidityReferenceType | null {
  if (
    value === 'POOL_HIGH' || value === 'POOL_LOW' ||
    value === 'EQUAL_HIGH' || value === 'EQUAL_LOW'
  ) return value;
  return null;
}

function isHighReference(type: LiquidityReferenceType): boolean {
  return type === 'POOL_HIGH' || type === 'EQUAL_HIGH';
}

function isLowReference(type: LiquidityReferenceType): boolean {
  return type === 'POOL_LOW' || type === 'EQUAL_LOW';
}

function normalizeLiquidityRegime(value: unknown): LiquidityMapRegime | null {
  if (
    value === 'ACCUMULATION ZONE' ||
    value === 'DISTRIBUTION ZONE' ||
    value === 'LIQUIDITY RUN ZONE' ||
    value === 'CLEAN TREND ZONE' ||
    value === 'LOW INTEREST ZONE'
  ) return value;
  return null;
}

// ---------------------------------------------------------------------------
// BLOQUE 1 — EXTRACCIÓN Y VALIDACIÓN DE FUENTES
// ---------------------------------------------------------------------------

interface SourceBundle {
  liquidityMap: Dict;
  orderflowImbalance: Dict | null;
  orderflowEngine: Dict | null;
}

function extractSources(predictions: unknown): SourceBundle | null {
  if (!isRecord(predictions)) return null;

  const liquidityMap = getMetadata(predictions['math_basic_liquidity_map_v1']);
  if (liquidityMap === null) return null;

  // LiquidityMap es la fuente indispensable. No se debe convertir una
  // metadata truncada/malformada en un snapshot válido con arrays vacíos.
  const requiredArrays = [
    'swing_highs',
    'swing_lows',
    'liquidity_pool_zones',
    'equal_highs',
    'equal_lows',
    'liquidity_sweeps',
    'volume_cluster_zones'
  ];
  if (!requiredArrays.every(field => Array.isArray(liquidityMap[field]))) {
    return null;
  }

  const imbalanceCandidate = getMetadata(predictions['math_orderflow_imbalance']);
  const orderflowCandidate = getMetadata(predictions['math_basic_orderflow_v1']);

  // Considerar disponible una fuente secundaria solo si conserva los campos
  // nucleares de su contrato. Los demás campos se validan individualmente y
  // pueden quedar null sin invalidar toda la fuente.
  const orderflowImbalance = imbalanceCandidate !== null &&
    isFiniteNumber(imbalanceCandidate.imbalance) &&
    isFiniteNumber(imbalanceCandidate.buy_pressure) &&
    isFiniteNumber(imbalanceCandidate.sell_pressure)
      ? imbalanceCandidate
      : null;

  const orderflowEngine = orderflowCandidate !== null &&
    isFiniteNumber(orderflowCandidate.candle_pressure_index) &&
    isFiniteNumber(orderflowCandidate.order_imbalance_score)
      ? orderflowCandidate
      : null;

  return { liquidityMap, orderflowImbalance, orderflowEngine };
}

// ---------------------------------------------------------------------------
// BLOQUE 2 — NORMALIZACIÓN DE REFERENCIAS CANÓNICAS
// ---------------------------------------------------------------------------

function buildLiquidityReferences(
  liquidityMap: Dict,
  referencePrice: number | null,
  atr: number | null
): MacroLiquidityReference[] {
  const sourceGroups: Array<{ sourceField: string; expectedType: LiquidityReferenceType }> = [
    { sourceField: 'liquidity_pool_zones', expectedType: 'POOL_HIGH' },
    { sourceField: 'liquidity_pool_zones', expectedType: 'POOL_LOW' },
    { sourceField: 'equal_highs', expectedType: 'EQUAL_HIGH' },
    { sourceField: 'equal_lows', expectedType: 'EQUAL_LOW' }
  ];

  const references: MacroLiquidityReference[] = [];

  for (const group of sourceGroups) {
    for (const raw of validArray(liquidityMap[group.sourceField])) {
      const type = normalizeLiquidityReferenceType(raw.type);
      const price = getPrice(raw, ['priceLevel']);
      if (type === null || type !== group.expectedType || price === null) continue;

      const producerStrength = isFiniteNumber(raw.strength) && raw.strength >= 0
        ? raw.strength
        : null;

      const referenceId = `${group.sourceField}:${type}:${round(price, 8)}`;
      const candidate: MacroLiquidityReference = {
        reference_id: referenceId,
        reference_type: type,
        price: round(price, 8),
        side: getZoneSide(price, referencePrice),
        distance_pips: calculateDistancePips(price, referencePrice),
        distance_atr: calculateDistanceAtr(price, referencePrice, atr),
        producer_strength: producerStrength,
        strength_semantics: 'SWING_COUNT',
        source: 'math_basic_liquidity_map_v1'
      };

      // El mismo productor puede repetir una referencia idéntica. Se elimina
      // solo el duplicado exacto de misma categoría/precio; NO se fusionan
      // POOL y EQUAL ni se vuelve a contar tactical_zones.
      const duplicate = references.some(existing =>
        existing.reference_type === candidate.reference_type &&
        Math.abs(existing.price - candidate.price) <= PRICE_TOLERANCE
      );
      if (!duplicate) references.push(candidate);
    }
  }

  return references.sort((a, b) => a.price - b.price);
}

// ---------------------------------------------------------------------------
// BLOQUE 3 — DISTRIBUCIÓN Y CONCENTRACIONES GEOMÉTRICAS
// ---------------------------------------------------------------------------

function buildGeometricConcentrations(
  references: MacroLiquidityReference[],
  atr: number | null
): MacroLiquidityGeometricConcentration[] {
  if (atr === null || atr <= 0 || references.length < 2) return [];

  const tolerancePrice = atr * PRODUCER_CLUSTER_TOLERANCE_ATR;
  const groups: MacroLiquidityReference[][] = [];

  for (const side of ['ABOVE', 'BELOW', 'AT_PRICE'] as const) {
    const sideReferences = references
      .filter(reference => reference.side === side)
      .slice()
      .sort((a, b) => a.price - b.price);

    let currentGroup: MacroLiquidityReference[] = [];

    for (const reference of sideReferences) {
      if (currentGroup.length === 0) {
        currentGroup.push(reference);
        continue;
      }

      const lower = currentGroup[0].price;
      // Se mide el ancho total del grupo, no solo la distancia al último
      // miembro; así se evita la agrupación en cadena de zonas muy dispersas.
      if (reference.price - lower <= tolerancePrice) {
        currentGroup.push(reference);
      } else {
        if (currentGroup.length >= 2) groups.push(currentGroup);
        currentGroup = [reference];
      }
    }

    if (currentGroup.length >= 2) groups.push(currentGroup);
  }

  return groups.map((group, index) => {
    const prices = group.map(item => item.price);
    const lower = Math.min(...prices);
    const upper = Math.max(...prices);
    const side = group[0].side;
    const types = Array.from(new Set(group.map(item => item.reference_type)));

    return {
      concentration_ref: `H1_GEO_CONCENTRATION_${side}_${index + 1}_${round(lower, 8)}_${round(upper, 8)}`,
      side,
      lower_price: round(lower, 8),
      upper_price: round(upper, 8),
      width_pips: round((upper - lower) / EURUSD_PIP_SIZE, 4),
      width_atr: round((upper - lower) / atr, 6),
      reference_ids: group.map(item => item.reference_id),
      reference_types: types,
      reference_count: group.length,
      relationship: 'ATR_BASED_GEOMETRIC_PROXIMITY_ONLY',
      tolerance_atr: PRODUCER_CLUSTER_TOLERANCE_ATR
    };
  });
}

function buildConcentrationSummary(
  references: MacroLiquidityReference[],
  atr: number | null
): MacroObservedLiquiditySnapshot['concentration_summary'] {
  const above = references.filter(item => item.side === 'ABOVE');
  const below = references.filter(item => item.side === 'BELOW');

  return {
    above: {
      reference_count: above.length,
      pool_count: above.filter(item => item.reference_type === 'POOL_HIGH').length,
      equal_high_count: above.filter(item => item.reference_type === 'EQUAL_HIGH').length,
      reference_ids: above.map(item => item.reference_id)
    },
    below: {
      reference_count: below.length,
      pool_count: below.filter(item => item.reference_type === 'POOL_LOW').length,
      equal_low_count: below.filter(item => item.reference_type === 'EQUAL_LOW').length,
      reference_ids: below.map(item => item.reference_id)
    },
    at_price_count: references.filter(item => item.side === 'AT_PRICE').length,
    unknown_side_count: references.filter(item => item.side === 'UNKNOWN').length,
    geometric_concentrations: buildGeometricConcentrations(references, atr)
  };
}

// ---------------------------------------------------------------------------
// BLOQUE 4 — ZONAS DE ACTIVIDAD DEL BROKER (NO POOLS)
// ---------------------------------------------------------------------------

function buildBrokerActivityZones(
  liquidityMap: Dict,
  referencePrice: number | null,
  atr: number | null
): MacroBrokerActivityZone[] {
  return validArray(liquidityMap.volume_cluster_zones)
    .map((zone, index) => {
      const price = getPrice(zone, ['priceLevel']);
      if (price === null) return null;

      return {
        zone_ref: `BROKER_VOLUME_CLUSTER_${index + 1}_${round(price, 8)}`,
        price: round(price, 8),
        side: getZoneSide(price, referencePrice),
        distance_pips: calculateDistancePips(price, referencePrice),
        distance_atr: calculateDistanceAtr(price, referencePrice, atr),
        relative_volume_ratio: isFiniteNumber(zone.strength) && zone.strength >= 0
          ? round(zone.strength, 6)
          : null,
        detection_basis: 'VOLUME_GT_2X_MEAN_AND_RANGE_LT_0_8_ATR',
        interpretation: 'BROKER_FEED_ACTIVITY_NOT_LIQUIDITY_POOL',
        source: 'math_basic_liquidity_map_v1'
      } satisfies MacroBrokerActivityZone;
    })
    .filter((zone): zone is MacroBrokerActivityZone => zone !== null);
}

// ---------------------------------------------------------------------------
// BLOQUE 5 — ORDER FLOW COMO CONTEXTO DEL MISMO FEED
// ---------------------------------------------------------------------------

function compareSigns(
  accumulatedImbalance: number | null,
  currentBarImbalance: number | null
): MacroObservedLiquiditySnapshot['orderflow_context']['cross_window_relation'] {
  if (accumulatedImbalance === null || currentBarImbalance === null) {
    return 'UNAVAILABLE';
  }
  if (accumulatedImbalance === 0 || currentBarImbalance === 0) return 'NEUTRAL';
  return Math.sign(accumulatedImbalance) === Math.sign(currentBarImbalance)
    ? 'SAME_SIGN'
    : 'OPPOSITE_SIGN';
}

function buildOrderflowContext(
  imbalance: Dict | null,
  orderflow: Dict | null
): MacroObservedLiquiditySnapshot['orderflow_context'] {
  const imbalance20 = finiteOrNull(imbalance?.imbalance);
  const currentBarImbalance = finiteOrNull(orderflow?.order_imbalance_score);

  return {
    imbalance_20_bars: {
      imbalance: imbalance20,
      buy_pressure: finiteOrNull(imbalance?.buy_pressure),
      sell_pressure: finiteOrNull(imbalance?.sell_pressure),
      accumulation_flag: booleanOrNull(imbalance?.accumulation_flag),
      distribution_flag: booleanOrNull(imbalance?.distribution_flag),
      exhaustion_flag: booleanOrNull(imbalance?.exhaustion_flag),
      window_bars: ORDERFLOW_IMBALANCE_WINDOW_BARS,
      interpretation: 'BROKER_OHLCV_ACTIVITY_PROXY'
    },
    current_bar_activity: {
      candle_pressure_index: finiteOrNull(orderflow?.candle_pressure_index),
      order_imbalance_score: currentBarImbalance,
      volume_aggression_normalized: finiteOrNull(orderflow?.volume_aggression_normalized),
      buy_volume_normalized: finiteOrNull(orderflow?.buy_volume_normalized),
      sell_volume_normalized: finiteOrNull(orderflow?.sell_volume_normalized),
      liquidity_absorption_normalized: finiteOrNull(orderflow?.liquidity_absorption_normalized),
      market_initiative_score: finiteOrNull(orderflow?.market_initiative_score),
      stop_hunt_score: finiteOrNull(orderflow?.stop_hunt_score),
      interpretation: 'CURRENT_BROKER_OHLCV_ACTIVITY_PROXIES'
    },
    cross_window_relation: compareSigns(imbalance20, currentBarImbalance),
    independence: 'SAME_BROKER_FEED_NOT_INDEPENDENT_CONFIRMATION'
  };
}

// ---------------------------------------------------------------------------
// BLOQUE 6 — EVENTOS: DEDUPLICACIÓN SIN PERDER SU TRAZABILIDAD
// ---------------------------------------------------------------------------

interface SweepCandidate {
  eventType: 'SWEEP_HIGH' | 'SWEEP_LOW';
  sweptLevel: number;
  sourceBarIndex: number;
  timestamp: number | null;
  occurrences: number;
}

function normalizeSweeps(liquidityMap: Dict): SweepCandidate[] {
  const grouped = new Map<string, SweepCandidate>();

  for (const raw of validArray(liquidityMap.liquidity_sweeps)) {
    if (raw.type !== 'SWEEP_HIGH' && raw.type !== 'SWEEP_LOW') continue;

    const sweptLevel = getPrice(raw, ['sweptLevel']);
    if (sweptLevel === null || !isFiniteNumber(raw.index) || raw.index < 0) continue;

    const sourceBarIndex = Math.trunc(raw.index);
    const timestamp = finiteOrNull(raw.timestamp);
    const key = `${raw.type}:${sourceBarIndex}:${round(sweptLevel, 8)}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.occurrences += 1;
      // Si una copia trae timestamp y otra no, conservar el timestamp disponible.
      if (existing.timestamp === null && timestamp !== null) existing.timestamp = timestamp;
    } else {
      grouped.set(key, {
        eventType: raw.type,
        sweptLevel: round(sweptLevel, 8),
        sourceBarIndex,
        timestamp,
        occurrences: 1
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) =>
    a.sourceBarIndex - b.sourceBarIndex || a.sweptLevel - b.sweptLevel
  );
}

function findCandidateAnchorSwingIndices(
  event: SweepCandidate,
  liquidityMap: Dict
): number[] {
  const swingArray = event.eventType === 'SWEEP_HIGH'
    ? validArray(liquidityMap.swing_highs)
    : validArray(liquidityMap.swing_lows);

  return swingArray
    .filter(swing =>
      isFiniteNumber(swing.index) &&
      swing.index < event.sourceBarIndex &&
      isFiniteNumber(swing.price) &&
      Math.abs(swing.price - event.sweptLevel) <= PRICE_TOLERANCE
    )
    .map(swing => Math.trunc(swing.index));
}

function findRelatedReferenceIds(
  event: SweepCandidate,
  references: MacroLiquidityReference[],
  atr: number | null
): string[] {
  if (atr === null || atr <= 0) return [];
  const tolerancePrice = atr * PRODUCER_CLUSTER_TOLERANCE_ATR;
  const isHighSweep = event.eventType === 'SWEEP_HIGH';

  return references
    .filter(reference => {
      const correctSideType = isHighSweep
        ? isHighReference(reference.reference_type)
        : isLowReference(reference.reference_type);
      return correctSideType &&
        Math.abs(reference.price - event.sweptLevel) <= tolerancePrice;
    })
    .map(reference => reference.reference_id);
}

function buildObservedEvents(
  liquidityMap: Dict,
  references: MacroLiquidityReference[],
  observedAt: number | null,
  atr: number | null
): MacroObservedLiquidityEvents {
  const normalizedSweeps = normalizeSweeps(liquidityMap);

  const events: MacroObservedLiquidityEvent[] = normalizedSweeps.map((event, index) => {
    const candidateAnchorIndices = findCandidateAnchorSwingIndices(event, liquidityMap);
    const relatedReferenceIds = findRelatedReferenceIds(event, references, atr);
    const isHigh = event.eventType === 'SWEEP_HIGH';

    return {
      event_ref: `H1_${event.eventType}_${event.sourceBarIndex}_${round(event.sweptLevel, 8)}_${index + 1}`,
      event_type: event.eventType,
      swept_level: event.sweptLevel,
      source_bar_index: event.sourceBarIndex,
      event_timestamp: event.timestamp,
      timestamp_status: event.timestamp === null ? 'UNAVAILABLE' : 'AVAILABLE',
      candidate_anchor_swing_indices: candidateAnchorIndices,
      anchor_mapping_status: candidateAnchorIndices.length > 0
        ? 'MATCHED_BY_LEVEL_AND_TYPE'
        : 'NOT_EXPOSED_BY_PRODUCER',
      related_reference_ids: relatedReferenceIds,
      association_basis: relatedReferenceIds.length > 0
        ? 'SAME_SIDE_AND_WITHIN_0_1_ATR'
        : 'NO_ASSOCIATION',
      evidence_basis: isHigh
        ? 'HIGH_PENETRATION_AND_CLOSE_BELOW'
        : 'LOW_PENETRATION_AND_CLOSE_ABOVE',
      interpretation: 'BROKER_FEED_PRICE_PATTERN_NOT_CONFIRMED_ORDER_EXECUTION',
      source: 'math_basic_liquidity_map_v1',
      producer_occurrence_count: event.occurrences
    };
  });

  const anyMissingTimestamp = events.some(event => event.event_timestamp === null);
  const dataStatus: MacroObservedLiquidityEvents['data_status'] = events.length === 0
    ? 'NO_EVENTS_REPORTED'
    : anyMissingTimestamp
      ? 'PARTIAL_TIMESTAMP'
      : 'EVENTS_REPORTED';

  return {
    schema_version: '1.0.0',
    scope: {
      market: 'EURUSD',
      timeframe: 'H1',
      source_scope: 'BROKER_FEED'
    },
    observation: {
      observed_at: observedAt,
      timestamp_unit: 'CALLER_NATIVE_UNVERIFIED'
    },
    data_status: dataStatus,
    detection_scope: {
      liquidity_map_window_bars: PRODUCER_WINDOW_BARS,
      sweep_scan_recent_bars: PRODUCER_SWEEP_SCAN_BARS,
      index_semantics: 'INDEX_WITHIN_PRODUCER_INPUT_ARRAY'
    },
    events
  };
}

// ---------------------------------------------------------------------------
// BLOQUE 7 — COMPOSICIÓN DE LAS DOS METADATAS
// ---------------------------------------------------------------------------

function collectMissingContext(context: MacroLiquidityClusterContext): MacroObservedLiquiditySnapshot['missing_context'] {
  const missing: MacroObservedLiquiditySnapshot['missing_context'] = [];
  if (!isFiniteNumber(context.observedAt)) missing.push('OBSERVED_AT');
  if (!isFiniteNumber(context.referencePrice) || context.referencePrice <= 0) missing.push('REFERENCE_PRICE');
  if (!isFiniteNumber(context.atr) || context.atr <= 0) missing.push('ATR');
  return missing;
}

function buildSnapshot(
  sources: SourceBundle,
  context: MacroLiquidityClusterContext
): MacroObservedLiquiditySnapshot {
  const referencePrice = isFiniteNumber(context.referencePrice) && context.referencePrice > 0
    ? context.referencePrice
    : null;
  const atr = isFiniteNumber(context.atr) && context.atr > 0
    ? context.atr
    : null;
  const observedAt = finiteOrNull(context.observedAt);
  const missingContext = collectMissingContext(context);

  const references = buildLiquidityReferences(sources.liquidityMap, referencePrice, atr);
  const orderflowAvailable = sources.orderflowImbalance !== null;
  const orderflowEngineAvailable = sources.orderflowEngine !== null;

  const hasAllSources = orderflowAvailable && orderflowEngineAvailable;
  const dataStatus: MacroObservedLiquiditySnapshot['data_status'] =
    missingContext.length === 0 && hasAllSources ? 'COMPLETE' : 'PARTIAL';

  return {
    schema_version: '1.0.0',
    scope: {
      market: 'EURUSD',
      timeframe: 'H1',
      source_scope: 'BROKER_FEED'
    },
    observation: {
      observed_at: observedAt,
      reference_price: referencePrice !== null ? round(referencePrice, 8) : null,
      reference_atr: atr !== null ? round(atr, 8) : null,
      timestamp_unit: 'CALLER_NATIVE_UNVERIFIED'
    },
    data_status: dataStatus,
    reference_status: references.length > 0 ? 'REFERENCES_PRESENT' : 'NO_REFERENCES_REPORTED',
    source_coverage: {
      liquidity_map: 'AVAILABLE',
      orderflow_imbalance: orderflowAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
      orderflow_engine: orderflowEngineAvailable ? 'AVAILABLE' : 'UNAVAILABLE'
    },
    missing_context: missingContext,
    liquidity_references: references,
    concentration_summary: buildConcentrationSummary(references, atr),
    broker_activity_zones: buildBrokerActivityZones(sources.liquidityMap, referencePrice, atr),
    orderflow_context: buildOrderflowContext(sources.orderflowImbalance, sources.orderflowEngine),
    producer_diagnostics: {
      liquidity_heat_index: finiteOrNull(sources.liquidityMap.liquidity_heat_index),
      liquidity_heat_index_semantics: 'PRODUCER_COUNT_WEIGHTED_HEURISTIC',
      price_attraction_field: finiteOrNull(sources.liquidityMap.price_attraction_field),
      price_attraction_field_semantics: 'POSITIVE_ZONE_PROXIMITY_AGGREGATE_NOT_DIRECTIONAL',
      regime_state: normalizeLiquidityRegime(sources.liquidityMap.regime_state),
      regime_state_semantics: 'PRODUCER_HEURISTIC_NOT_INSTITUTIONAL_ACCUMULATION_OR_DISTRIBUTION',
      interpretation: 'RAW_PRODUCER_DIAGNOSTICS_NOT_INSTITUTIONAL_VALIDATION'
    }
  };
}

/**
 * Calcula MACRO_LIQUIDITY_CLUSTER H1.
 *
 * Contrato de entrada:
 *   predictions['math_basic_liquidity_map_v1'].metadata  — obligatorio.
 *   predictions['math_orderflow_imbalance'].metadata     — opcional.
 *   predictions['math_basic_orderflow_v1'].metadata      — opcional.
 *
 * Contexto recomendado desde C4:
 *   referencePrice — cierre/referencia de la última vela H1 cerrada.
 *   atr            — ATR H1 vigente del mismo snapshot.
 *   observedAt     — timestamp de esa vela H1 cerrada (sin convertir unidades).
 *   timeframe      — 'H1'.
 *
 * No recibe ni crea memoria. No modifica predictions. No altera snapshotId.
 * Si falta la fuente principal LiquidityMap, retorna null: no inventa un mapa.
 */
export function calculateMacroLiquidityCluster(
  predictions: Record<string, any>,
  context: MacroLiquidityClusterContext = {}
): MacroLiquidityClusterOutput | null {
  const sources = extractSources(predictions);
  if (sources === null) return null;

  // Este módulo es exclusivamente MAYOR H1. Si C4 declara otro timeframe,
  // se rechaza la entrada para evitar etiquetar datos M15/M5 como H1.
  if (context.timeframe !== undefined && context.timeframe !== 'H1') {
    return null;
  }

  const snapshot = buildSnapshot(sources, context);
  const events = buildObservedEvents(
    sources.liquidityMap,
    snapshot.liquidity_references,
    snapshot.observation.observed_at,
    snapshot.observation.reference_atr
  );

  return {
    macro_observed_liquidity_snapshot: snapshot,
    macro_observed_liquidity_events: events
  };
}
