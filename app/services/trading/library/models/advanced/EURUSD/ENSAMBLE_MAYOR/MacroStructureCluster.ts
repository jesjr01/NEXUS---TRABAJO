/**
 * MACRO_STRUCTURE_CLUSTER — EUR/USD — H1
 *
 * RESPONSABILIDAD:
 *   - Componer metadata de MarketStructureEngineV2 y SupportResistanceEngineV2.
 *   - Analizar individualmente cada soporte y resistencia.
 *   - Relacionar cada S/R con evidencias de estructura de mercado H1.
 *   - Calcular espacio estructural exclusivamente con soportes y resistencias.
 *   - No determina ni emite una tendencia oficial.
 *   - No atribuye actividad, intención o intervención institucional.
 *   - No incorpora liquidez inferida, volumen, FVG ni evidencia procedente de
 *     LiquidityMapEngineV1.
 *   - No implementa memoria persistente ni estado interno entre ciclos.
 *
 * FUENTES PRINCIPALES:
 *   math_basic_market_structure_v2
 *   math_basic_sr_v2
 *
 * FUENTES AUXILIARES OPCIONALES:
 *   math_basic_bollinger_v1
 *   math_garch_volatility
 *
 * REFERENCIA DE PRECIO/TIEMPO:
 *   - Precio: current_price de S/R; si falta, reconstrucción coherente desde
 *     sus propios niveles/distancias; después cierre de la última vela H1
 *     cerrada entregada por el llamador.
 *   - Tiempo: current_timestamp de S/R o timestamp de esa vela H1.
 *   - No se usan precios ni tiempos de otra temporalidad.
 *
 * FUERZA:
 *   - strength y strength_basis se conservan exactamente desde S/R.
 *   - La fuerza de math_basic_sr_v2 v2.3.0 es GEOMETRIC_STRUCTURAL_EVIDENCE_V1
 *     y no utiliza volumen.
 *   - WEAK/MODERATE/STRONG/MAJOR son clases relativas entre los S/R numéricos
 *     del ciclo H1 actual; no son probabilidades ni fuerza absoluta.
 *
 * MEMORIA:
 *   - Los expedientes se generan en cada llamada y describen CURRENT_CYCLE_ONLY.
 *   - No se conservan expedientes, contadores ni estados entre ciclos.
 */

export type MacroStructureDataStatus =
  | 'VALID'
  | 'PARTIAL'
  | 'INSUFFICIENT'
  | 'INVALID';

/** Estados compatibles con SupportResistanceEngineV2 v2.3.0. */
export type MacroStructureLevelStatus =
  | 'ACTIVE'
  | 'TESTED'
  | 'BROKEN'
  | 'INDETERMINATE';

export type MacroStrengthClass =
  | 'WEAK'
  | 'MODERATE'
  | 'STRONG'
  | 'MAJOR'
  | 'UNCLASSIFIED';

export type MacroStrengthClassBasis =
  | 'RELATIVE_QUARTILE_CURRENT_CYCLE'
  | 'NO_NUMERIC_STRENGTH';

export type MacroEvidenceRelation =
  | 'OVERLAPPING'
  | 'GEOMETRICALLY_ADJACENT'
  | 'SEPARATE';

export type MacroEvidenceCategory =
  | 'SWING_HIGH'
  | 'SWING_LOW'
  | 'PROTECTED_HIGH'
  | 'PROTECTED_LOW'
  | 'BOS'
  | 'CHOCH'
  | 'STRUCTURAL_BREAKOUT';

export interface MacroLevelEvidence {
  evidence_ref: string;
  category: MacroEvidenceCategory;
  source: 'MARKET_STRUCTURE_ENGINE';
  producer_type: string | null;
  price: number;
  zone_low: number;
  zone_high: number;
  distance_from_level_pips: number;
  relation: MacroEvidenceRelation;
  timestamp: number | null;
  source_bar_index: number | null;
  strength: number | null;
  evidence_basis: string;
}

/**
 * Expediente estructural calculado para un único S/R en el ciclo actual.
 * COMPLETE significa que MarketStructure pudo evaluarse; no exige encontrar
 * evidencias relacionadas.
 */
export interface MacroStructureLevelAnalysis {
  analysis_status: 'COMPLETE' | 'INSUFFICIENT';
  structural: {
    related_swings: MacroLevelEvidence[];
    related_protected_levels: MacroLevelEvidence[];
    related_bos: MacroLevelEvidence[];
    related_choch: MacroLevelEvidence[];
    related_breakouts: MacroLevelEvidence[];
    source_status: 'EVIDENCE_FOUND' | 'NO_RELATED_EVIDENCE' | 'UNAVAILABLE';
  };
  /** Incluye la referencia más cercana de cada categoría, también si es SEPARATE. */
  nearest_references_by_category: MacroLevelEvidence[];
  related_structural_evidence_count: number;
}

export interface MacroStrengthComponents {
  pivot_quality: number;
  interaction_quality: number;
  rejection_quality: number;
  geometry_quality: number;
  freshness_quality: number;
}

/**
 * Nivel S/R canónico del ciclo. level_ref identifica el nivel dentro de la
 * salida actual, no garantiza identidad histórica entre ciclos.
 */
export interface MacroStructureLevel {
  level_ref: string;
  symbol: 'EURUSD';
  timeframe: 'H1';
  type: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zone_low: number;
  zone_high: number;

  /** Puntuación original de SupportResistanceEngineV2; no se recalcula en C4. */
  strength: number | null;
  strength_class: MacroStrengthClass;
  strength_class_basis: MacroStrengthClassBasis;
  strength_percentile: number | null;
  strength_basis: string;
  /** Componentes originales de la fuerza geométrica entregados por S/R. */
  strength_components: MacroStrengthComponents | null;

  origin_index: number | null;
  last_pivot_index: number | null;
  pivot_indices: number[];
  origin_timestamp: number | null;
  last_pivot_timestamp: number | null;
  last_interaction_index: number | null;
  last_interaction_timestamp: number | null;

  pivot_count: number | null;
  touches: number | null;
  rejections: number | null;
  distance_from_current_price_pips: number | null;
  distance_atr: number | null;
  relative_position: 'BELOW' | 'ABOVE' | 'AT_PRICE' | 'UNKNOWN';
  status: MacroStructureLevelStatus;
  source: 'SUPPORT_RESISTANCE_ENGINE';
  analysis: MacroStructureLevelAnalysis;
}

/** Fuerza = prominencia geométrica local normalizada por ATR, según el productor. */
export interface MacroProtectedSwing {
  swing_ref: string;
  symbol: 'EURUSD';
  timeframe: 'H1';
  type: 'HIGH' | 'LOW';
  price: number;
  origin_index: number | null;
  origin_timestamp: number | null;
  strength: number | null;
  strength_basis: string;
  protection_status: 'PROTECTED' | 'THREATENED';
  protection_basis: string;
  source: 'MARKET_STRUCTURE_ENGINE';
}

export interface MacroStructureEvent {
  event_ref: string;
  event_type: 'BOS' | 'CHOCH' | 'STRUCTURAL_BREAKOUT';
  direction: 'BULLISH' | 'BEARISH' | 'UNKNOWN';
  level_price: number | null;
  level_ref: string | null;
  event_timestamp: number | null;
  source_bar_index: number | null;
  confirmation: 'PRODUCER_REPORTED' | 'NOT_AVAILABLE';
  evidence: string;
  source: 'MARKET_STRUCTURE_ENGINE';
}

export interface MacroRangeZone {
  range_ref: string;
  upper_bound: number;
  lower_bound: number;
  midpoint: number;
  width_pips: number;
  upper_level_ref: string | null;
  lower_level_ref: string | null;
  evidence: string;
  source: 'MARKET_STRUCTURE_ENGINE';
}

/** Obstáculos construidos exclusivamente desde S/R. */
export interface MacroStructureObstacle {
  obstacle_ref: string;
  obstacle_class: 'STRUCTURAL_LEVEL';
  source_type: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zone_low: number;
  zone_high: number;
  strength: number | null;
  strength_basis: string;
  distance_from_current_price_pips: number;
  source_level_ref: string;
  source: 'SUPPORT_RESISTANCE_ENGINE';
}

export interface MacroStructureClusterOutput {
  /** Cobertura de las dos fuentes principales, no calidad predictiva. */
  macro_structure_quality: number;
  macro_support_strength: number | null;
  macro_resistance_strength: number | null;

  /** Colecciones canónicas: deduplicar por level_ref si se combinan. */
  macro_support_levels: MacroStructureLevel[];
  macro_resistance_levels: MacroStructureLevel[];
  /** Subconjuntos ordenados; no representan niveles nuevos. */
  macro_nearest_supports: MacroStructureLevel[];
  macro_nearest_resistances: MacroStructureLevel[];
  macro_strongest_support: MacroStructureLevel | null;
  macro_strongest_resistance: MacroStructureLevel | null;

  macro_protected_highs: MacroProtectedSwing[];
  macro_protected_lows: MacroProtectedSwing[];

  macro_bos_events: MacroStructureEvent[];
  macro_choch_events: MacroStructureEvent[];
  macro_breakout_events: MacroStructureEvent[];

  macro_range_zones: MacroRangeZone[];
  macro_compression_state: 'NONE' | 'LOW' | 'MODERATE' | 'HIGH' | 'INDETERMINATE';
  /** VCI original de Bollinger; conserva su escala firmada. */
  macro_compression_score: number | null;
  /** EMI original; no es probabilidad ni dirección. */
  macro_breakout_pressure: number | null;

  /** Los obstáculos de esta salida son únicamente niveles S/R. */
  macro_obstacles_above: MacroStructureObstacle[];
  macro_obstacles_below: MacroStructureObstacle[];
  macro_nearest_obstacle_above: MacroStructureObstacle | null;
  macro_nearest_obstacle_below: MacroStructureObstacle | null;

  /** Espacio estructural calculado exclusivamente con S/R. */
  macro_upside_structural_space_pips: number | null;
  macro_downside_structural_space_pips: number | null;
  macro_upside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  macro_downside_space_status: 'MEASURED' | 'NO_OBSTACLE_DETECTED' | 'SR_DATA_MISSING';
  macro_nearest_structural_resistance: MacroStructureObstacle | null;
  macro_nearest_structural_support: MacroStructureObstacle | null;

  macro_structure_timestamp: number | null;
  macro_structure_data_status: MacroStructureDataStatus;
  macro_level_analysis_count: number;
  macro_level_structural_evidence_count: number;
  macro_level_analysis_scope: 'CURRENT_CYCLE_ONLY';
}

/** Contexto H1 suministrado por C4. Solo velas cerradas H1. */
export interface MacroStructureClusterContext {
  candles?: unknown[];
}

interface SpatialEvidenceInput {
  evidence_ref: string;
  category: MacroEvidenceCategory;
  producer_type: string | null;
  price: number;
  zone_low: number;
  zone_high: number;
  timestamp: number | null;
  source_bar_index: number | null;
  strength: number | null;
  evidence_basis: string;
}

const EURUSD_PIP_SIZE = 0.0001;
const MAX_NEAREST_LEVELS_PER_SIDE = 5;

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function finiteOrNull(value: unknown): number | null {
  return finite(value) ? value : null;
}

function firstFinite(...values: unknown[]): number | null {
  for (const value of values) {
    if (finite(value)) return value;
  }
  return null;
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return null;
}

function normalizeTimestamp(value: unknown): number | null {
  if (finite(value) && value > 0) return value > 1e12 ? value / 1000 : value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed / 1000 : null;
  }
  return null;
}

function arrayOfRecords(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function getLastClosedCandleContext(candles: unknown[] | undefined): {
  close: number | null;
  timestamp: number | null;
} {
  if (!Array.isArray(candles) || candles.length === 0) {
    return { close: null, timestamp: null };
  }
  const last = candles[candles.length - 1];
  if (!isRecord(last)) return { close: null, timestamp: null };
  return {
    close: finite(last.close) && last.close > 0 ? last.close : null,
    timestamp: normalizeTimestamp(last.time ?? last.timestamp),
  };
}

function rawDistancePips(raw: Record<string, any>): number | null {
  if (finite(raw.distance_from_current_price_pips)) {
    return Math.abs(raw.distance_from_current_price_pips);
  }
  if (finite(raw.distance_from_current_price)) {
    return Math.abs(raw.distance_from_current_price) / EURUSD_PIP_SIZE;
  }
  return null;
}

/**
 * Reconstruye current_price solo desde niveles S/R y sus distancias/posiciones.
 * Las candidatas deben converger en la misma referencia; si no convergen, no
 * se fabrica un precio y se utiliza, posteriormente, el cierre H1 disponible.
 */
function deriveCurrentPriceFromSr(sr: Record<string, any> | null): number | null {
  if (!sr) return null;
  const sourceLevels = [
    ...arrayOfRecords(sr.support_levels),
    ...arrayOfRecords(sr.resistance_levels),
  ];
  const candidates: number[] = [];

  for (const level of sourceLevels) {
    if (!finite(level.price) || level.price <= 0) continue;
    const side = level.relative_position;
    const distancePrice = finite(level.distance_from_current_price)
      ? Math.abs(level.distance_from_current_price)
      : finite(level.distance_from_current_price_pips)
        ? Math.abs(level.distance_from_current_price_pips) * EURUSD_PIP_SIZE
        : null;

    if (side === 'AT_PRICE') {
      if (distancePrice !== null && distancePrice > EURUSD_PIP_SIZE * 0.1) continue;
      candidates.push(level.price);
    } else if (distancePrice !== null && side === 'BELOW') {
      candidates.push(level.price + distancePrice);
    } else if (distancePrice !== null && side === 'ABOVE') {
      candidates.push(level.price - distancePrice);
    }
  }

  if (candidates.length === 0) return null;
  const ordered = [...candidates].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 === 0
    ? (ordered[middle - 1] + ordered[middle]) / 2
    : ordered[middle];
  const maxDeviation = Math.max(...ordered.map(value => Math.abs(value - median)));
  if (maxDeviation > EURUSD_PIP_SIZE * 0.1) return null;
  return median;
}

function isPriceInsideZone(price: number, zoneLow: number, zoneHigh: number): boolean {
  return price >= zoneLow && price <= zoneHigh;
}

function distanceToZonePips(price: number, zoneLow: number, zoneHigh: number): number {
  if (isPriceInsideZone(price, zoneLow, zoneHigh)) return 0;
  if (price < zoneLow) return (zoneLow - price) / EURUSD_PIP_SIZE;
  return (price - zoneHigh) / EURUSD_PIP_SIZE;
}

function levelStatus(value: unknown): MacroStructureLevelStatus {
  if (value === 'ACTIVE' || value === 'TESTED' || value === 'BROKEN') return value;
  return 'INDETERMINATE';
}

function emptyLevelAnalysis(available: boolean): MacroStructureLevelAnalysis {
  return {
    analysis_status: available ? 'COMPLETE' : 'INSUFFICIENT',
    structural: {
      related_swings: [],
      related_protected_levels: [],
      related_bos: [],
      related_choch: [],
      related_breakouts: [],
      source_status: available ? 'NO_RELATED_EVIDENCE' : 'UNAVAILABLE',
    },
    nearest_references_by_category: [],
    related_structural_evidence_count: 0,
  };
}

function mapStrengthComponents(raw: unknown): MacroStrengthComponents | null {
  if (!isRecord(raw)) return null;
  const keys: Array<keyof MacroStrengthComponents> = [
    'pivot_quality',
    'interaction_quality',
    'rejection_quality',
    'geometry_quality',
    'freshness_quality',
  ];
  if (!keys.every(key => finite(raw[key]))) return null;
  return {
    pivot_quality: raw.pivot_quality,
    interaction_quality: raw.interaction_quality,
    rejection_quality: raw.rejection_quality,
    geometry_quality: raw.geometry_quality,
    freshness_quality: raw.freshness_quality,
  };
}

function mapSrLevel(
  raw: Record<string, any>,
  expectedType: 'SUPPORT' | 'RESISTANCE',
  currentPrice: number | null,
  marketAvailable: boolean,
): MacroStructureLevel | null {
  if (!finite(raw.price) || raw.price <= 0) return null;
  const zoneLow = finite(raw.zone_low) ? raw.zone_low : raw.price;
  const zoneHigh = finite(raw.zone_high) ? raw.zone_high : raw.price;
  if (zoneLow > zoneHigh) return null;

  const producerDistancePips = rawDistancePips(raw);
  const distancePrice = currentPrice !== null
    ? Math.abs(currentPrice - raw.price)
    : producerDistancePips !== null ? producerDistancePips * EURUSD_PIP_SIZE : null;

  const relativePosition: MacroStructureLevel['relative_position'] = currentPrice === null
    ? raw.relative_position === 'ABOVE' || raw.relative_position === 'BELOW' || raw.relative_position === 'AT_PRICE'
      ? raw.relative_position
      : 'UNKNOWN'
    : raw.price < currentPrice ? 'BELOW' : raw.price > currentPrice ? 'ABOVE' : 'AT_PRICE';

  const pivotIndices = Array.isArray(raw.pivot_indices)
    ? raw.pivot_indices.filter(finite)
    : [];

  return {
    level_ref: firstString(raw.level_ref) ?? `${expectedType}_UNREFERENCED_${raw.price}`,
    symbol: 'EURUSD',
    timeframe: 'H1',
    type: expectedType,
    price: raw.price,
    zone_low: zoneLow,
    zone_high: zoneHigh,
    strength: finite(raw.strength) ? raw.strength : null,
    strength_class: 'UNCLASSIFIED',
    strength_class_basis: finite(raw.strength) ? 'RELATIVE_QUARTILE_CURRENT_CYCLE' : 'NO_NUMERIC_STRENGTH',
    strength_percentile: null,
    strength_basis: firstString(raw.strength_basis) ?? 'NOT_SPECIFIED_BY_PRODUCER',
    strength_components: mapStrengthComponents(raw.strength_components),
    origin_index: finite(raw.origin_index) ? raw.origin_index : null,
    last_pivot_index: finite(raw.last_pivot_index) ? raw.last_pivot_index : null,
    pivot_indices: pivotIndices,
    origin_timestamp: normalizeTimestamp(raw.origin_timestamp),
    last_pivot_timestamp: normalizeTimestamp(raw.last_pivot_timestamp),
    last_interaction_index: finite(raw.last_interaction_index) ? raw.last_interaction_index : null,
    last_interaction_timestamp: normalizeTimestamp(raw.last_interaction_timestamp),
    pivot_count: finite(raw.pivot_count) ? raw.pivot_count : null,
    touches: finite(raw.touches) ? raw.touches : null,
    rejections: finite(raw.rejections) ? raw.rejections : null,
    distance_from_current_price_pips: distancePrice === null
      ? (producerDistancePips ?? null)
      : distancePrice / EURUSD_PIP_SIZE,
    distance_atr: finite(raw.distance_atr) ? raw.distance_atr : null,
    relative_position: relativePosition,
    status: levelStatus(raw.status),
    source: 'SUPPORT_RESISTANCE_ENGINE',
    analysis: emptyLevelAnalysis(marketAvailable),
  };
}

/**
 * Clasifica por cuartiles relativos del conjunto S/R numérico de ESTE ciclo.
 * La puntuación y strength_basis originales no se alteran.
 */
function applyRelativeStrengthClasses(levels: MacroStructureLevel[]): void {
  const values = levels
    .map(level => level.strength)
    .filter((value): value is number => finite(value))
    .sort((a, b) => a - b);
  const count = values.length;

  for (const level of levels) {
    if (level.strength === null || count === 0) {
      level.strength_class = 'UNCLASSIFIED';
      level.strength_class_basis = 'NO_NUMERIC_STRENGTH';
      level.strength_percentile = null;
      continue;
    }

    let less = 0;
    let equal = 0;
    for (const value of values) {
      if (value < level.strength) less += 1;
      else if (value === level.strength) equal += 1;
    }
    const percentile = (less + equal / 2) / count;
    level.strength_percentile = Number(percentile.toFixed(4));
    level.strength_class_basis = 'RELATIVE_QUARTILE_CURRENT_CYCLE';

    if (count > 1 && values.every(value => value === values[0])) {
      level.strength_class = 'MODERATE';
    } else if (percentile <= 0.25) {
      level.strength_class = 'WEAK';
    } else if (percentile <= 0.50) {
      level.strength_class = 'MODERATE';
    } else if (percentile <= 0.75) {
      level.strength_class = 'STRONG';
    } else {
      level.strength_class = 'MAJOR';
    }
  }
}

function makeObstacleFromLevel(
  level: MacroStructureLevel,
  currentPrice: number | null,
): { side: 'ABOVE' | 'BELOW'; obstacle: MacroStructureObstacle } | null {
  if (level.status === 'BROKEN') return null;

  let side: 'ABOVE' | 'BELOW';
  let distance: number | null = null;
  let obstaclePrice = level.price;

  if (currentPrice !== null) {
    if (level.zone_low > currentPrice) {
      side = 'ABOVE';
      obstaclePrice = level.zone_low;
      distance = (level.zone_low - currentPrice) / EURUSD_PIP_SIZE;
    } else if (level.zone_high < currentPrice) {
      side = 'BELOW';
      obstaclePrice = level.zone_high;
      distance = (currentPrice - level.zone_high) / EURUSD_PIP_SIZE;
    } else if (level.type === 'RESISTANCE') {
      // Si el precio ya superó el núcleo de la resistencia, quedó atravesada detrás y su borde superior no frena el avance.
      if (currentPrice > level.price) return null;
      // Si el precio está dentro de una resistencia sin cruzar su núcleo, su borde superior es la barrera a superar al alza.
      side = 'ABOVE';
      obstaclePrice = level.zone_high;
      distance = Math.max(0, (level.zone_high - currentPrice) / EURUSD_PIP_SIZE);
    } else {
      // Si el precio ya perforó el núcleo del soporte, quedó atravesado detrás y su borde inferior no frena la caída.
      if (currentPrice < level.price) return null;
      // Si el precio está dentro de un soporte sin cruzar su núcleo, su borde inferior es la barrera a atravesar a la baja.
      side = 'BELOW';
      obstaclePrice = level.zone_low;
      distance = Math.max(0, (currentPrice - level.zone_low) / EURUSD_PIP_SIZE);
    }
  } else {
    if (level.relative_position === 'ABOVE') side = 'ABOVE';
    else if (level.relative_position === 'BELOW') side = 'BELOW';
    else return null;
    distance = level.distance_from_current_price_pips;
  }

  if (distance === null || !Number.isFinite(distance) || distance < 0) return null;
  return {
    side,
    obstacle: {
      obstacle_ref: `OBSTACLE_${level.level_ref}`,
      obstacle_class: 'STRUCTURAL_LEVEL',
      source_type: level.type,
      price: obstaclePrice,
      zone_low: level.zone_low,
      zone_high: level.zone_high,
      strength: level.strength,
      strength_basis: level.strength_basis,
      distance_from_current_price_pips: distance,
      source_level_ref: level.level_ref,
      source: 'SUPPORT_RESISTANCE_ENGINE',
    },
  };
}

function mapStructuralEvents(
  eventNames: string[],
  eventType: 'BOS' | 'CHOCH',
  lastSwingHigh: number | null,
  lastSwingLow: number | null,
): MacroStructureEvent[] {
  return eventNames.map((name, index) => {
    const bullish = name.endsWith('BULLISH');
    const bearish = name.endsWith('BEARISH');
    const direction: MacroStructureEvent['direction'] = bullish
      ? 'BULLISH'
      : bearish ? 'BEARISH' : 'UNKNOWN';
    const levelPrice = bullish ? lastSwingHigh : bearish ? lastSwingLow : null;
    return {
      event_ref: `${eventType}_${name}_${index + 1}`,
      event_type: eventType,
      direction,
      level_price: finite(levelPrice) ? levelPrice : null,
      level_ref: null,
      // El contrato recibido contiene el nombre del evento, no su timestamp.
      event_timestamp: null,
      source_bar_index: null,
      confirmation: 'PRODUCER_REPORTED',
      evidence: `${name}; precio de referencia asociado al último swing correspondiente. No se dispone de timestamp ni índice del evento.`,
      source: 'MARKET_STRUCTURE_ENGINE',
    };
  });
}

function buildProtectedSwings(
  trend: unknown,
  swingHighs: Record<string, any>[],
  swingLows: Record<string, any>[],
  chochEvents: string[],
): { highs: MacroProtectedSwing[]; lows: MacroProtectedSwing[] } {
  const highs: MacroProtectedSwing[] = [];
  const lows: MacroProtectedSwing[] = [];

  // Conserva la interpretación previa del clúster. Se documenta como
  // inferencia del clúster, no como estado nativo confirmado por el motor.
  if (trend === 'UPTREND' && swingLows.length > 0) {
    const pivot = swingLows[swingLows.length - 1];
    if (finite(pivot.price)) {
      const threatened = chochEvents.includes('CHOCH_BEARISH');
      lows.push({
        swing_ref: `PROTECTED_LOW_${pivot.index ?? 'NA'}_${pivot.price}`,
        symbol: 'EURUSD',
        timeframe: 'H1',
        type: 'LOW',
        price: pivot.price,
        origin_index: finite(pivot.index) ? pivot.index : null,
        origin_timestamp: normalizeTimestamp(pivot.timestamp),
        strength: finiteOrNull(pivot.prominence_atr),
        strength_basis: firstString(pivot.strength_basis) ?? 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE',
        protection_status: threatened ? 'THREATENED' : 'PROTECTED',
        protection_basis: threatened
          ? 'Inferencia del clúster: último swing low del tramo alcista; se informó CHOCH_BEARISH.'
          : 'Inferencia del clúster: último swing low del tramo alcista; no se informó CHOCH_BEARISH.',
        source: 'MARKET_STRUCTURE_ENGINE',
      });
    }
  }

  if (trend === 'DOWNTREND' && swingHighs.length > 0) {
    const pivot = swingHighs[swingHighs.length - 1];
    if (finite(pivot.price)) {
      const threatened = chochEvents.includes('CHOCH_BULLISH');
      highs.push({
        swing_ref: `PROTECTED_HIGH_${pivot.index ?? 'NA'}_${pivot.price}`,
        symbol: 'EURUSD',
        timeframe: 'H1',
        type: 'HIGH',
        price: pivot.price,
        origin_index: finite(pivot.index) ? pivot.index : null,
        origin_timestamp: normalizeTimestamp(pivot.timestamp),
        strength: finiteOrNull(pivot.prominence_atr),
        strength_basis: firstString(pivot.strength_basis) ?? 'NOT_PROVIDED_BY_MARKET_STRUCTURE_ENGINE',
        protection_status: threatened ? 'THREATENED' : 'PROTECTED',
        protection_basis: threatened
          ? 'Inferencia del clúster: último swing high del tramo bajista; se informó CHOCH_BULLISH.'
          : 'Inferencia del clúster: último swing high del tramo bajista; no se informó CHOCH_BULLISH.',
        source: 'MARKET_STRUCTURE_ENGINE',
      });
    }
  }
  return { highs, lows };
}

function normalizedZone(raw: Record<string, any>, fallbackPrice?: number): {
  price: number;
  zoneLow: number;
  zoneHigh: number;
} | null {
  const explicitLow = firstFinite(raw.zone_low, raw.zoneLow, raw.bottomPrice, raw.lower_bound, raw.low);
  const explicitHigh = firstFinite(raw.zone_high, raw.zoneHigh, raw.topPrice, raw.upper_bound, raw.high);
  const explicitPrice = firstFinite(
    raw.priceLevel,
    raw.price_level,
    raw.price,
    raw.levelPrice,
    raw.level_price,
    raw.midpoint,
    raw.center,
    raw.value,
    fallbackPrice,
  );
  const zoneLow = explicitLow ?? explicitPrice;
  const zoneHigh = explicitHigh ?? explicitPrice;
  const price = explicitPrice ?? (zoneLow !== null && zoneHigh !== null ? (zoneLow + zoneHigh) / 2 : null);
  if (price === null || zoneLow === null || zoneHigh === null || zoneLow > zoneHigh) return null;
  return { price, zoneLow, zoneHigh };
}

function makeSpatialEvidence(args: {
  ref: string;
  category: MacroEvidenceCategory;
  raw: Record<string, any>;
  fallbackPrice?: number;
  basis: string;
}): SpatialEvidenceInput | null {
  const zone = normalizedZone(args.raw, args.fallbackPrice);
  if (!zone) return null;
  const index = firstFinite(args.raw.index, args.raw.source_bar_index, args.raw.bar_index);
  return {
    evidence_ref: args.ref,
    category: args.category,
    producer_type: firstString(args.raw.type, args.raw.event_type, args.raw.zone_type, args.raw.kind),
    price: zone.price,
    zone_low: zone.zoneLow,
    zone_high: zone.zoneHigh,
    timestamp: normalizeTimestamp(args.raw.timestamp ?? args.raw.time ?? args.raw.event_timestamp),
    source_bar_index: index,
    strength: finite(args.raw.strength) ? args.raw.strength : null,
    evidence_basis: args.basis,
  };
}

function collectMarketEvidence(args: {
  market: Record<string, any> | null;
  swingHighs: Record<string, any>[];
  swingLows: Record<string, any>[];
  protectedHighs: MacroProtectedSwing[];
  protectedLows: MacroProtectedSwing[];
  bosEvents: MacroStructureEvent[];
  chochEvents: MacroStructureEvent[];
  breakoutEvents: MacroStructureEvent[];
}): SpatialEvidenceInput[] {
  if (!args.market) return [];
  const result: SpatialEvidenceInput[] = [];

  args.swingHighs.forEach((raw, index) => {
    const evidence = makeSpatialEvidence({
      ref: `MS_SWING_HIGH_${raw.index ?? index}_${raw.price ?? 'NA'}`,
      category: 'SWING_HIGH',
      raw,
      basis: 'Swing high reportado por MarketStructureEngineV2.',
    });
    if (evidence) result.push(evidence);
  });

  args.swingLows.forEach((raw, index) => {
    const evidence = makeSpatialEvidence({
      ref: `MS_SWING_LOW_${raw.index ?? index}_${raw.price ?? 'NA'}`,
      category: 'SWING_LOW',
      raw,
      basis: 'Swing low reportado por MarketStructureEngineV2.',
    });
    if (evidence) result.push(evidence);
  });

  args.protectedHighs.forEach(item => {
    const evidence = makeSpatialEvidence({
      ref: item.swing_ref,
      category: 'PROTECTED_HIGH',
      raw: {
        price: item.price,
        timestamp: item.origin_timestamp,
        index: item.origin_index,
        strength: item.strength,
        type: item.protection_status,
      },
      basis: item.protection_basis,
    });
    if (evidence) result.push(evidence);
  });

  args.protectedLows.forEach(item => {
    const evidence = makeSpatialEvidence({
      ref: item.swing_ref,
      category: 'PROTECTED_LOW',
      raw: {
        price: item.price,
        timestamp: item.origin_timestamp,
        index: item.origin_index,
        strength: item.strength,
        type: item.protection_status,
      },
      basis: item.protection_basis,
    });
    if (evidence) result.push(evidence);
  });

  const addEvents = (events: MacroStructureEvent[], category: MacroEvidenceCategory) => {
    events.forEach(event => {
      if (event.level_price === null) return;
      const evidence = makeSpatialEvidence({
        ref: event.event_ref,
        category,
        raw: {
          price: event.level_price,
          timestamp: event.event_timestamp,
          index: event.source_bar_index,
          type: event.direction,
        },
        basis: `${event.evidence} Asociación espacial basada en level_price; no se inventa timestamp.`,
      });
      if (evidence) result.push(evidence);
    });
  };

  addEvents(args.bosEvents, 'BOS');
  addEvents(args.chochEvents, 'CHOCH');
  addEvents(args.breakoutEvents, 'STRUCTURAL_BREAKOUT');
  return result;
}

function relateEvidenceToLevel(
  level: MacroStructureLevel,
  evidence: SpatialEvidenceInput,
): MacroLevelEvidence {
  const overlaps = level.zone_low <= evidence.zone_high && level.zone_high >= evidence.zone_low;
  let gap = 0;
  if (evidence.zone_low > level.zone_high) gap = evidence.zone_low - level.zone_high;
  else if (level.zone_low > evidence.zone_high) gap = level.zone_low - evidence.zone_high;

  // Se conserva el criterio geométrico del clúster original: adyacencia cuando
  // el espacio entre zonas no supera la mitad del ancho combinado.
  const combinedHalfWidth = (
    (level.zone_high - level.zone_low) +
    (evidence.zone_high - evidence.zone_low)
  ) / 2;
  const relation: MacroEvidenceRelation = overlaps
    ? 'OVERLAPPING'
    : gap <= combinedHalfWidth && combinedHalfWidth > 0
      ? 'GEOMETRICALLY_ADJACENT'
      : 'SEPARATE';

  return {
    evidence_ref: evidence.evidence_ref,
    category: evidence.category,
    source: 'MARKET_STRUCTURE_ENGINE',
    producer_type: evidence.producer_type,
    price: evidence.price,
    zone_low: evidence.zone_low,
    zone_high: evidence.zone_high,
    distance_from_level_pips: gap / EURUSD_PIP_SIZE,
    relation,
    timestamp: evidence.timestamp,
    source_bar_index: evidence.source_bar_index,
    strength: evidence.strength,
    evidence_basis: evidence.evidence_basis,
  };
}

function classifyStructuralEvidence(
  evidence: MacroLevelEvidence[],
): MacroLevelEvidence[] {
  return evidence.filter(item => item.relation !== 'SEPARATE');
}

function analyzeIndividualLevel(args: {
  level: MacroStructureLevel;
  marketEvidence: SpatialEvidenceInput[];
  marketAvailable: boolean;
}): MacroStructureLevelAnalysis {
  const related = args.marketEvidence
    .map(item => relateEvidenceToLevel(args.level, item))
    .sort((a, b) => a.distance_from_level_pips - b.distance_from_level_pips);

  const nearestByCategory = new Map<MacroEvidenceCategory, MacroLevelEvidence>();
  for (const item of related) {
    const previous = nearestByCategory.get(item.category);
    if (!previous || item.distance_from_level_pips < previous.distance_from_level_pips) {
      nearestByCategory.set(item.category, item);
    }
  }
  const nearestReferences = [...nearestByCategory.values()]
    .sort((a, b) => a.distance_from_level_pips - b.distance_from_level_pips);

  const structural = classifyStructuralEvidence(related);
  const relatedSwings = structural.filter(item =>
    item.category === 'SWING_HIGH' || item.category === 'SWING_LOW');
  const relatedProtected = structural.filter(item =>
    item.category === 'PROTECTED_HIGH' || item.category === 'PROTECTED_LOW');
  const relatedBos = structural.filter(item => item.category === 'BOS');
  const relatedChoch = structural.filter(item => item.category === 'CHOCH');
  const relatedBreakouts = structural.filter(item => item.category === 'STRUCTURAL_BREAKOUT');

  const relatedCount = relatedSwings.length
    + relatedProtected.length
    + relatedBos.length
    + relatedChoch.length
    + relatedBreakouts.length;

  return {
    analysis_status: args.marketAvailable ? 'COMPLETE' : 'INSUFFICIENT',
    structural: {
      related_swings: relatedSwings,
      related_protected_levels: relatedProtected,
      related_bos: relatedBos,
      related_choch: relatedChoch,
      related_breakouts: relatedBreakouts,
      source_status: !args.marketAvailable
        ? 'UNAVAILABLE'
        : relatedCount > 0 ? 'EVIDENCE_FOUND' : 'NO_RELATED_EVIDENCE',
    },
    nearest_references_by_category: nearestReferences,
    related_structural_evidence_count: relatedCount,
  };
}

/** Calcula la salida estructural H1. Toda la evidencia se recalcula en cada llamada. */
export function calculateMacroStructureCluster(
  predictions: Record<string, any>,
  context?: MacroStructureClusterContext,
): MacroStructureClusterOutput | null {
  if (!isRecord(predictions)) return null;

  const srFull = predictions['math_basic_sr_v2'];
  const msFull = predictions['math_basic_market_structure_v2'];
  const sr = isRecord(srFull?.metadata) ? srFull.metadata : null;
  const market = isRecord(msFull?.metadata) ? msFull.metadata : null;

  // Auxiliares opcionales. Su ausencia no invalida el análisis estructural.
  const bollingerFull = predictions['math_basic_bollinger_v1'];
  const garchFull = predictions['math_garch_volatility'];
  const bollinger = isRecord(bollingerFull?.metadata) ? bollingerFull.metadata : null;
  const garch = isRecord(garchFull?.metadata) ? garchFull.metadata : null;
  const candleContext = getLastClosedCandleContext(context?.candles);

  const srShapeValid = !!sr
    && Array.isArray(sr.support_levels)
    && Array.isArray(sr.resistance_levels);
  const msShapeValid = !!market
    && Array.isArray(market.swing_highs_enriched)
    && Array.isArray(market.swing_lows_enriched)
    && Array.isArray(market.BOS_events)
    && Array.isArray(market.CHOCH_events);

  const validSourceCount = [srShapeValid, msShapeValid].filter(Boolean).length;
  const currentPrice = sr && finite(sr.current_price) && sr.current_price > 0
    ? sr.current_price
    : deriveCurrentPriceFromSr(sr) ?? candleContext.close;
  const currentTimestamp = normalizeTimestamp(sr?.current_timestamp) ?? candleContext.timestamp;

  const supportLevels = srShapeValid
    ? arrayOfRecords(sr!.support_levels)
        .map(item => mapSrLevel(item, 'SUPPORT', currentPrice, msShapeValid))
        .filter((item): item is MacroStructureLevel => item !== null && item.status !== 'BROKEN')
    : [];
  const resistanceLevels = srShapeValid
    ? arrayOfRecords(sr!.resistance_levels)
        .map(item => mapSrLevel(item, 'RESISTANCE', currentPrice, msShapeValid))
        .filter((item): item is MacroStructureLevel => item !== null && item.status !== 'BROKEN')
    : [];

  applyRelativeStrengthClasses([...supportLevels, ...resistanceLevels]);

  const nearestSupports = supportLevels
    .filter(level => currentPrice === null
      ? level.relative_position === 'BELOW'
      : level.zone_high < currentPrice || isPriceInsideZone(currentPrice, level.zone_low, level.zone_high))
    .sort((a, b) => {
      const da = currentPrice === null
        ? (a.distance_from_current_price_pips ?? Infinity)
        : distanceToZonePips(currentPrice, a.zone_low, a.zone_high);
      const db = currentPrice === null
        ? (b.distance_from_current_price_pips ?? Infinity)
        : distanceToZonePips(currentPrice, b.zone_low, b.zone_high);
      return da - db;
    })
    .slice(0, MAX_NEAREST_LEVELS_PER_SIDE);

  const nearestResistances = resistanceLevels
    .filter(level => currentPrice === null
      ? level.relative_position === 'ABOVE'
      : level.zone_low > currentPrice || isPriceInsideZone(currentPrice, level.zone_low, level.zone_high))
    .sort((a, b) => {
      const da = currentPrice === null
        ? (a.distance_from_current_price_pips ?? Infinity)
        : distanceToZonePips(currentPrice, a.zone_low, a.zone_high);
      const db = currentPrice === null
        ? (b.distance_from_current_price_pips ?? Infinity)
        : distanceToZonePips(currentPrice, b.zone_low, b.zone_high);
      return da - db;
    })
    .slice(0, MAX_NEAREST_LEVELS_PER_SIDE);

  const strongestSupport = supportLevels
    .filter(level => level.strength !== null)
    .sort((a, b) => (b.strength ?? -Infinity) - (a.strength ?? -Infinity))[0] ?? null;
  const strongestResistance = resistanceLevels
    .filter(level => level.strength !== null)
    .sort((a, b) => (b.strength ?? -Infinity) - (a.strength ?? -Infinity))[0] ?? null;
  const macroSupportStrength = strongestSupport?.strength ?? null;
  const macroResistanceStrength = strongestResistance?.strength ?? null;

  const marketTrend = typeof msFull?.trend === 'string'
    ? msFull.trend
    : typeof market?.trend === 'string' ? market.trend : null;
  const swingHighs = market ? arrayOfRecords(market.swing_highs_enriched) : [];
  const swingLows = market ? arrayOfRecords(market.swing_lows_enriched) : [];
  const bosNames = market ? stringArray(market.BOS_events) : [];
  const chochNames = market ? stringArray(market.CHOCH_events) : [];

  const lastSwingHigh = swingHighs.length > 0 && finite(swingHighs[swingHighs.length - 1].price)
    ? swingHighs[swingHighs.length - 1].price
    : null;
  const lastSwingLow = swingLows.length > 0 && finite(swingLows[swingLows.length - 1].price)
    ? swingLows[swingLows.length - 1].price
    : null;

  const bosEvents = mapStructuralEvents(bosNames, 'BOS', lastSwingHigh, lastSwingLow);
  const chochEvents = mapStructuralEvents(chochNames, 'CHOCH', lastSwingHigh, lastSwingLow);
  const producerBreakouts = market ? stringArray(market.breakout_events) : [];
  const breakoutEvents = producerBreakouts
    .map((name, index) => {
      const bullish = name.endsWith('BULLISH');
      const bearish = name.endsWith('BEARISH');
      const direction: MacroStructureEvent['direction'] = bullish
        ? 'BULLISH'
        : bearish ? 'BEARISH' : 'UNKNOWN';
      const levelPrice = bullish ? lastSwingHigh : bearish ? lastSwingLow : null;
      return {
        event_ref: `BREAKOUT_${name}_${index + 1}`,
        event_type: 'STRUCTURAL_BREAKOUT' as const,
        direction,
        level_price: finite(levelPrice) ? levelPrice : null,
        level_ref: null,
        event_timestamp: null,
        source_bar_index: null,
        confirmation: 'PRODUCER_REPORTED' as const,
        evidence: `${name}; breakouts explícitos reportados por MarketStructureEngineV2. No se dispone de timestamp ni índice del evento.`,
        source: 'MARKET_STRUCTURE_ENGINE' as const,
      };
    });

  const protectedSwings = buildProtectedSwings(marketTrend, swingHighs, swingLows, chochNames);
  const marketEvidence = collectMarketEvidence({
    market,
    swingHighs,
    swingLows,
    protectedHighs: protectedSwings.highs,
    protectedLows: protectedSwings.lows,
    bosEvents,
    chochEvents,
    breakoutEvents,
  });

  for (const level of [...supportLevels, ...resistanceLevels]) {
    level.analysis = analyzeIndividualLevel({
      level,
      marketEvidence,
      marketAvailable: msShapeValid,
    });
  }

  // Bollinger/GARCH siguen siendo opcionales y sus métricas se mantienen
  // separadas. No participan en fuerza S/R ni en la cobertura de fuentes base.
  const bollingerRegimes = ['SQUEEZE', 'NORMAL', 'EXPANSION', 'EXTREME EXPANSION'];
  const bollingerShapeValid = !!bollinger
    && typeof bollinger.regime_state === 'string'
    && bollingerRegimes.includes(bollinger.regime_state)
    && finite(bollinger.vci)
    && finite(bollinger.emi);
  const garchRegimes = [
    'EXTREME_VOLATILITY', 'HIGH_VOLATILITY', 'LOW_VOLATILITY', 'SQUEEZE', 'NORMAL', 'UNCLASSIFIED',
  ];
  const garchPhases = ['EXPANSION', 'CONTRACTION', 'STABLE'];
  const garchShapeValid = !!garch
    && finite(garch.volatility)
    && finite(garch.volatility_forecast)
    && typeof garch.garch_regime === 'string'
    && garchRegimes.includes(garch.garch_regime)
    && typeof garch.phase === 'string'
    && garchPhases.includes(garch.phase)
    && (garch.volatility_z === null || finite(garch.volatility_z));

  const macroCompressionState: MacroStructureClusterOutput['macro_compression_state'] =
    !bollingerShapeValid
      ? 'INDETERMINATE'
      : bollinger!.regime_state === 'SQUEEZE' ? 'HIGH' : 'NONE';
  const macroCompressionScore = bollingerShapeValid ? bollinger!.vci as number : null;
  const bollingerExpanding = bollingerShapeValid
    && (bollinger!.regime_state === 'EXPANSION' || bollinger!.regime_state === 'EXTREME EXPANSION');
  const macroBreakoutPressure = bollingerExpanding && garchShapeValid && garch!.phase === 'EXPANSION'
    ? bollinger!.emi as number
    : null;

  const marketState = typeof msFull?.market_state === 'string'
    ? msFull.market_state
    : typeof market?.structure_type === 'string' ? market.structure_type : '';
  const isRange = marketTrend === 'RANGE'
    || marketState === 'RANGE'
    || marketState === 'MANIPULATION / RANGE';
  const rangeZones: MacroRangeZone[] = [];

  if (isRange && swingHighs.length > 0 && swingLows.length > 0) {
    const validHighPrices = swingHighs.map(item => item.price).filter(finite);
    const validLowPrices = swingLows.map(item => item.price).filter(finite);
    if (validHighPrices.length > 0 && validLowPrices.length > 0) {
      const upper = Math.max(...validHighPrices);
      const lower = Math.min(...validLowPrices);
      if (upper > lower) {
        const upperLevel = resistanceLevels.reduce<MacroStructureLevel | null>((best, item) =>
          !best || Math.abs(item.price - upper) < Math.abs(best.price - upper) ? item : best, null);
        const lowerLevel = supportLevels.reduce<MacroStructureLevel | null>((best, item) =>
          !best || Math.abs(item.price - lower) < Math.abs(best.price - lower) ? item : best, null);
        rangeZones.push({
          range_ref: `H1_RANGE_${lower}_${upper}`,
          upper_bound: upper,
          lower_bound: lower,
          midpoint: (upper + lower) / 2,
          width_pips: (upper - lower) / EURUSD_PIP_SIZE,
          upper_level_ref: upperLevel?.level_ref ?? null,
          lower_level_ref: lowerLevel?.level_ref ?? null,
          evidence: `MarketStructureEngineV2 informó ${marketTrend ?? marketState}; límites derivados de swings H1 de su ventana actual.`,
          source: 'MARKET_STRUCTURE_ENGINE',
        });
      }
    }
  }

  // Obstáculos: solo S/R. No se consulta LiquidityMap ni se construyen
  // sustitutos a partir de pools, equal highs/lows, sweeps o FVG.
  const obstaclesAbove: MacroStructureObstacle[] = [];
  const obstaclesBelow: MacroStructureObstacle[] = [];
  for (const level of [...supportLevels, ...resistanceLevels]) {
    const mapped = makeObstacleFromLevel(level, currentPrice);
    if (!mapped) continue;
    if (mapped.side === 'ABOVE') obstaclesAbove.push(mapped.obstacle);
    else obstaclesBelow.push(mapped.obstacle);
  }

  obstaclesAbove.sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips);
  obstaclesBelow.sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips);
  const nearestObstacleAbove = obstaclesAbove[0] ?? null;
  const nearestObstacleBelow = obstaclesBelow[0] ?? null;

  const nearestStructuralResistance = obstaclesAbove
    .filter(item => item.source_type === 'RESISTANCE')
    .sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips)[0] ?? null;
  const nearestStructuralSupport = obstaclesBelow
    .filter(item => item.source_type === 'SUPPORT')
    .sort((a, b) => a.distance_from_current_price_pips - b.distance_from_current_price_pips)[0] ?? null;
  const upsideSpace = nearestStructuralResistance?.distance_from_current_price_pips ?? null;
  const downsideSpace = nearestStructuralSupport?.distance_from_current_price_pips ?? null;
  const hasSRLevels = srShapeValid && (supportLevels.length + resistanceLevels.length > 0);
  const upsideSpaceStatus = upsideSpace !== null
    ? 'MEASURED'
    : hasSRLevels ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING';
  const downsideSpaceStatus = downsideSpace !== null
    ? 'MEASURED'
    : hasSRLevels ? 'NO_OBSTACLE_DETECTED' : 'SR_DATA_MISSING';

  const coreAvailable = srShapeValid && msShapeValid;
  const malformedPresentSource = (!!sr && !srShapeValid) || (!!market && !msShapeValid);
  const dataStatus: MacroStructureDataStatus = malformedPresentSource
    ? 'INVALID'
    : !coreAvailable
      ? 'INSUFFICIENT'
      : currentPrice !== null && currentTimestamp !== null ? 'VALID' : 'PARTIAL';

  const totalLevels = supportLevels.length + resistanceLevels.length;
  const structuralEvidenceCount = [...supportLevels, ...resistanceLevels]
    .reduce((sum, level) => sum + level.analysis.related_structural_evidence_count, 0);

  return {
    // Cobertura de las dos fuentes base (S/R y MarketStructure).
    macro_structure_quality: Number((validSourceCount / 2).toFixed(4)),
    macro_support_strength: macroSupportStrength,
    macro_resistance_strength: macroResistanceStrength,

    macro_support_levels: supportLevels,
    macro_resistance_levels: resistanceLevels,
    macro_nearest_supports: nearestSupports,
    macro_nearest_resistances: nearestResistances,
    macro_strongest_support: strongestSupport,
    macro_strongest_resistance: strongestResistance,

    macro_protected_highs: protectedSwings.highs,
    macro_protected_lows: protectedSwings.lows,

    macro_bos_events: bosEvents,
    macro_choch_events: chochEvents,
    macro_breakout_events: breakoutEvents,

    macro_range_zones: rangeZones,
    macro_compression_state: macroCompressionState,
    macro_compression_score: macroCompressionScore,
    macro_breakout_pressure: macroBreakoutPressure,

    macro_obstacles_above: obstaclesAbove,
    macro_obstacles_below: obstaclesBelow,
    macro_nearest_obstacle_above: nearestObstacleAbove,
    macro_nearest_obstacle_below: nearestObstacleBelow,

    macro_upside_structural_space_pips: upsideSpace,
    macro_downside_structural_space_pips: downsideSpace,
    macro_upside_space_status: upsideSpaceStatus,
    macro_downside_space_status: downsideSpaceStatus,
    macro_nearest_structural_resistance: nearestStructuralResistance,
    macro_nearest_structural_support: nearestStructuralSupport,

    macro_structure_timestamp: currentTimestamp,
    macro_structure_data_status: dataStatus,
    macro_level_analysis_count: totalLevels,
    macro_level_structural_evidence_count: structuralEvidenceCount,
    macro_level_analysis_scope: 'CURRENT_CYCLE_ONLY',
  };
}
