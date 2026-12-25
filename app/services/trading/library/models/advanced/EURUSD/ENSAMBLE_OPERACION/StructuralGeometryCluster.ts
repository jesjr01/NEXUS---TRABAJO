/**
 * StructuralGeometryCluster.ts
 * CAPA 4 — CLÚSTER DE GEOMETRÍA ESTRUCTURAL
 *
 * NATURALEZA:
 *   - NO ANALIZA mercado.
 *   - NO DECIDE dirección.
 *   - NO VETA.
 *   - SÍ VALIDA razonabilidad de los datos antes de emitir.
 *
 * FUNCIÓN:
 *   Recibir geometría de motores Capa 2/3.
 *   Filtrar outliers y duplicados.
 *   Convertir precios a pips usando precio de referencia + pip factor.
 *   Fusionar por proximidad FVG + Pivote + Fibo + VWAP (Muro Confluente).
 *   Emitir geometría ordenada de más cercano a más lejano.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [INTEGRACIÓN 2026-10-30] Los 3 metadatos del documento AA. CAPA 5
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CAMBIOS APLICADOS (5 brechas cerradas):
 *
 *   [FIX-G1] fibonacci_range_pct REAL (antes hardcoded 0.70/0.30/0.50).
 *     Fórmula: (precioActual − swingLow) / (swingHigh − swingLow), clamp [0,1].
 *
 *   [FIX-G2] mitigated REAL (antes hardcoded false).
 *     Un FVG está mitigado si el precio actual ya atravesó su borde de origen:
 *       BULLISH_FVG mitigado si precio <= bottomPrice
 *       BEARISH_FVG mitigado si precio >= topPrice
 *
 *   [FIX-G3] vwap_distance_pips y vwap_deviation_atr FIRMADOS.
 *     Positivo si precio > VWAP, negativo si precio < VWAP.
 *     Usa vwap.vwap_distance del motor cuando está disponible.
 *
 *   [FIX-G4] Fusión por proximidad entre FVG + Pivotes + Fibo + VWAP.
 *     Todos los niveles se fusionan en el mismo pipeline dedupeByProximity.
 *     Cada muro fusionado recibe `confluence_sources` (qué motores aportaron).
 *
 *   [FIX-G5] is_unmapped_ath + confluence_density_score EMITIDOS.
 *     is_unmapped_ath: true cuando el precio supera todos los pivotes y FVGs,
 *       y se usa la proyección ATR como resistencia/soporte.
 *     confluence_density_score: [0,1] densidad del muro más denso.
 *
 * CONTRATO DE SALIDA — PRESERVADO + 3 BLOQUES NUEVOS:
 *   ✅ current_price_reference, pip_factor
 *   ✅ support_prices[], support_pips[], nearest_support_price, nearest_support_pips
 *   ✅ resistance_prices[], resistance_pips[], nearest_resistance_price, nearest_resistance_pips
 *   ✅ liquidity_pool_prices[], liquidity_pool_pips[]
 *   ✅ available_liquidity_space_pips, structural_reach_pips
 *   ✅ nearest_fvg_pips, active_fvg_barriers[]  ← BLOQUE A
 *   ✅ price_location_zone, fibonacci_range_pct  ← BLOQUE B
 *   ✅ vwap_distance_pips, vwap_deviation_atr    ← BLOQUE C
 *   ✅ is_unmapped_ath                            ← FAIL-SAFE
 *   ✅ confluence_density_score                   ← FUSIÓN
 *   ✅ data_quality (7 flags)
 *
 * CONSUMIDORES:
 *   - StructureOrchestrator (reescrito C5 Módulo 1)
 *   - LiquidityOrchestrator (consume available_liquidity_space_pips)
 */

// ============================================================================
// INTERFAZ DE SALIDA
// ============================================================================

export interface StructuralGeometryOutput {
  // ── EXISTENTES (PRESERVADOS) ──
  current_price_reference: number | null;
  pip_factor: number;

  support_prices: number[];
  support_pips: number[];
  nearest_support_price: number | null;
  nearest_support_pips: number | null;

  resistance_prices: number[];
  resistance_pips: number[];
  nearest_resistance_price: number | null;
  nearest_resistance_pips: number | null;

  liquidity_pool_prices: number[];
  liquidity_pool_pips: number[];

  available_liquidity_space_pips: number | null;
  structural_reach_pips: number | null;

  // ── BLOQUE A: FVG ──
  nearest_fvg_pips: number | null;
  active_fvg_barriers: {
    distance_pips: number;
    price_level: number;
    fvg_type: 'BULLISH_FVG' | 'BEARISH_FVG';
    mitigated: boolean;
  }[];

  // ── BLOQUE B: Premium / Discount ──
   price_location_zone: 'PREMIUM_EXTREMO' | 'PREMIUM' | 'EQUILIBRIO' | 'DISCOUNT' | 'DISCOUNT_EXTREMO' | null;
  fibonacci_range_pct: number | null;

  // ── BLOQUE C: VWAP / POC ──
  vwap_distance_pips: number | null;
  vwap_deviation_atr: number | null;

  // ── FAIL-SAFE ──
  is_unmapped_ath: boolean;

  // ── FUSIÓN ──
  confluence_density_score: number;

  // ── CALIDAD ──
  data_quality: {
    market_structure_active: boolean;
    liquidity_map_active: boolean;
    sr_engine_active: boolean;
    vwap_active: boolean;
    fibonacci_active: boolean;
    kalman_bands_active: boolean;
        montecarlo_active: boolean;
  };

  // ── BLOQUE D: MSS (Market Structure Shift) ──
  mss_detected: boolean;
  mss_type: 'BULLISH' | 'BEARISH' | 'NONE';

  // ── [METADATA PASS-THROUGH math_basic_sr_v2] ──
  nearest_support_strength: number | null;
  nearest_resistance_strength: number | null;
  sr_level_behavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
  sr_rejection_signal: number | null;
  sr_zone_width_pips: number | null;

  // ── [ESTRUCTURA DE MERCADO DE C2] ──
  market_state: 'STRONG_UPTREND' | 'STRONG_DOWNTREND' | 'MANIPULATION / RANGE' | 'RANGE' | null;
  structure_trend: 'UPTREND' | 'DOWNTREND' | 'RANGE' | null;
  bos_events: string[];
  choch_events: string[];
  swing_highs: number[];
  swing_lows: number[];
}

// ============================================================================
// CONSTANTES DE HIGIENE
// ============================================================================

const MAX_DISTANCE_ATR_MULTIPLIER = 15.0;
const DEDUPE_ATR_MULTIPLIER = 0.1;
const FALLBACK_MAX_DISTANCE_PIPS = 200;
const FALLBACK_DEDUPE_TOLERANCE_PIPS = 0.5;
const MAX_DISTANCE_CLAMP_MIN = 30;
const MAX_DISTANCE_CLAMP_MAX = 200;
const DEDUPE_CLAMP_MIN = 0.3;
const DEDUPE_CLAMP_MAX = 2.0;

// Failsafe ATR para proyección de muros en ATH
const ATH_PROJECTION_ATR_MULTIPLIER = 1.5;

// Zonas Premium/Discount (Equiti/ICT)
const FIB_PREMIUM_EXTREMO = 0.80;
const FIB_PREMIUM = 0.62;
const FIB_DISCOUNT = 0.38;
const FIB_DISCOUNT_EXTREMO = 0.20;

// ============================================================================
// HELPERS
// ============================================================================

function computeAdaptiveThresholds(
  currentATR: number | null,
  pipFactor: number
): { maxDistancePips: number; dedupeTolerancePips: number } {
  if (currentATR !== null && Number.isFinite(currentATR) && currentATR > 0 && pipFactor > 0) {
    const atrPips = currentATR / pipFactor;
    const maxDist = Math.max(
      MAX_DISTANCE_CLAMP_MIN,
      Math.min(MAX_DISTANCE_CLAMP_MAX, MAX_DISTANCE_ATR_MULTIPLIER * atrPips)
    );
    const dedupe = Math.max(
      DEDUPE_CLAMP_MIN,
      Math.min(DEDUPE_CLAMP_MAX, DEDUPE_ATR_MULTIPLIER * atrPips)
    );
    return { maxDistancePips: maxDist, dedupeTolerancePips: dedupe };
  }
  return {
    maxDistancePips: FALLBACK_MAX_DISTANCE_PIPS,
    dedupeTolerancePips: FALLBACK_DEDUPE_TOLERANCE_PIPS
  };
}

function computeReasonableDistancePips(
  price: number,
  referencePrice: number,
  pipFactor: number,
  maxDistancePips: number
): number | null {
  if (!Number.isFinite(price)) return null;
  if (!Number.isFinite(referencePrice)) return null;
  if (!Number.isFinite(pipFactor) || pipFactor <= 0) return null;

  const distancePips = Math.abs(price - referencePrice) / pipFactor;
  if (distancePips <= 0) return null;
  if (distancePips > maxDistancePips) return null;
  return distancePips;
}

interface LevelCandidate {
  price: number;
  source: 'PIVOT' | 'FVG' | 'FIBO' | 'VWAP' | 'SR_PIVOT' | 'LIQUIDITY';
  fvg_type?: 'BULLISH' | 'BEARISH';
  fvg_mitigated?: boolean;
  fvg_top?: number;
  fvg_bottom?: number;
}

interface DeduplicatedWall {
  price: number;                    // precio promedio de los niveles fusionados
  sources: LevelCandidate[];        // niveles originales que coincidieron
  source_types: Set<string>;        // {PIVOT, FVG, FIBO, VWAP, ...}
  confluence_count: number;         // cantidad de niveles fusionados
  has_fvg: boolean;
  fvg_mitigated: boolean;
}

function dedupeByProximityWithSource(
  candidates: LevelCandidate[],
  pipFactor: number,
  dedupeTolerancePips: number
): DeduplicatedWall[] {
  if (candidates.length === 0) return [];

  const toleranceInPrice = dedupeTolerancePips * pipFactor;
  const sorted = [...candidates].sort((a, b) => a.price - b.price);

  const walls: DeduplicatedWall[] = [];
  let currentGroup: LevelCandidate[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const lastPrice = currentGroup[currentGroup.length - 1].price;
    if (Math.abs(sorted[i].price - lastPrice) <= toleranceInPrice) {
      currentGroup.push(sorted[i]);
    } else {
      walls.push(buildWallFromGroup(currentGroup));
      currentGroup = [sorted[i]];
    }
  }
  if (currentGroup.length > 0) walls.push(buildWallFromGroup(currentGroup));

  return walls;
}

function buildWallFromGroup(group: LevelCandidate[]): DeduplicatedWall {
  const avgPrice = group.reduce((sum, c) => sum + c.price, 0) / group.length;
  const sourceTypes = new Set(group.map(c => c.source));
  const hasFvg = group.some(c => c.source === 'FVG');
  // Un FVG está mitigado si TODOS los FVGs del grupo están mitigados
  const fvgCandidates = group.filter(c => c.source === 'FVG');
  const fvgMitigated = fvgCandidates.length > 0
    ? fvgCandidates.every(c => c.fvg_mitigated === true)
    : false;

  return {
    price: avgPrice,
    sources: group,
    source_types: sourceTypes,
    confluence_count: group.length,
    has_fvg: hasFvg,
    fvg_mitigated: fvgMitigated
  };
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

export function calculateStructuralGeometryCluster(
  predictions: Record<string, any>,
  pipFactor: number = 0.0001,
  currentATR: number | null = null
): StructuralGeometryOutput | null {

  // 1. EXTRACCIÓN ESTRICTA
  const marketStructure = predictions['math_basic_market_structure_v2']?.metadata ?? null;
  const liquidityMap    = predictions['math_basic_liquidity_map_v1']?.metadata ?? null;
  const srEngine        = predictions['math_basic_sr_v2']?.metadata ?? null;
  const vwap            = predictions['math_basic_vwap_v1']?.metadata ?? null;
  const fibonacciRound  = predictions['math_basic_fibonacci_round_v2']?.metadata ?? null;
  const kalmanBands     = predictions['kalman_adaptive_bands_v1']?.metadata ?? null;
  const monteCarlo      = predictions['math_montecarlo_risk']?.metadata ?? null;

  // 2. CIRCUIT BREAKER
  if (!marketStructure && !liquidityMap && !srEngine) {
    console.warn('[StructuralGeometryCluster] Sin motores geométricos. Abortando.');
    return null;
  }

  // 3. UMBRALES ATR-ADAPTATIVOS
  const { maxDistancePips, dedupeTolerancePips } = computeAdaptiveThresholds(currentATR, pipFactor);

  // 4. PRECIO DE REFERENCIA
  let currentPriceReference: number | null = null;

  if (vwap && Number.isFinite(vwap.vwap) && Number.isFinite(vwap.vwap_distance)) {
    currentPriceReference = Number((vwap.vwap + vwap.vwap_distance).toFixed(5));
  } else if (kalmanBands && Number.isFinite(kalmanBands.filteredPrice)) {
    currentPriceReference = kalmanBands.filteredPrice;
  } else if (vwap && Number.isFinite(vwap.vwap)) {
    currentPriceReference = vwap.vwap;
  }

  // 5. EXTRACCIÓN DE GEOMETRÍA CRUDA
  const srSupport: number | null =
    srEngine && Number.isFinite(srEngine.nearest_support) ? srEngine.nearest_support : null;
  const srResistance: number | null =
    srEngine && Number.isFinite(srEngine.nearest_resistance) ? srEngine.nearest_resistance : null;

  const swingHighs: number[] = Array.isArray(marketStructure?.swing_highs)
    ? marketStructure.swing_highs.filter((v: any) => Number.isFinite(v))
    : [];
  const swingLows: number[] = Array.isArray(marketStructure?.swing_lows)
    ? marketStructure.swing_lows.filter((v: any) => Number.isFinite(v))
    : [];

  const liquidityPoolPrices: number[] = Array.isArray(liquidityMap?.liquidity_pool_zones)
    ? liquidityMap.liquidity_pool_zones
        .map((z: any) => z?.priceLevel)
        .filter((v: any) => Number.isFinite(v))
    : [];

  // 6. CONSTRUCCIÓN DE CANDIDATOS (FUSIÓN 4 ORÍGENES)

  const candidates: LevelCandidate[] = [];

  // 6.A — Swing highs → candidatos de resistencia
  if (currentPriceReference !== null) {
    swingHighs.forEach(h => {
      if (h > currentPriceReference) {
        const dist = computeReasonableDistancePips(h, currentPriceReference, pipFactor, maxDistancePips);
        if (dist !== null) candidates.push({ price: h, source: 'PIVOT' });
      }
    });

    // 6.B — Swing lows → candidatos de soporte
    swingLows.forEach(l => {
      if (l < currentPriceReference) {
        const dist = computeReasonableDistancePips(l, currentPriceReference, pipFactor, maxDistancePips);
        if (dist !== null) candidates.push({ price: l, source: 'PIVOT' });
      }
    });

    // 6.C — Liquidity pools
    liquidityPoolPrices.forEach(p => {
      const dist = computeReasonableDistancePips(p, currentPriceReference, pipFactor, maxDistancePips);
      if (dist !== null) candidates.push({ price: p, source: 'LIQUIDITY' });
    });

    // 6.D — SR engine (pivotes)
    if (srSupport !== null) {
      const dist = computeReasonableDistancePips(srSupport, currentPriceReference, pipFactor, maxDistancePips);
      if (dist !== null) candidates.push({ price: srSupport, source: 'SR_PIVOT' });
    }
    if (srResistance !== null) {
      const dist = computeReasonableDistancePips(srResistance, currentPriceReference, pipFactor, maxDistancePips);
      if (dist !== null) candidates.push({ price: srResistance, source: 'SR_PIVOT' });
    }
  }

  // 7. FVG — BLOQUE A + integración en candidatos
  const rawFvgs: any[] = Array.isArray(liquidityMap?.fair_value_gaps) ? liquidityMap.fair_value_gaps : [];
  const fvgLevels: LevelCandidate[] = [];

  if (currentPriceReference !== null) {
    for (const fvg of rawFvgs) {
      const isBullish = fvg.type === 'BULLISH';
      const targetPrice = isBullish ? fvg.bottomPrice : fvg.topPrice;
      if (!Number.isFinite(targetPrice)) continue;

      const dist = computeReasonableDistancePips(targetPrice, currentPriceReference, pipFactor, maxDistancePips);
      if (dist === null) continue;

      // [FIX-G2] mitigated REAL
      const mitigated = isBullish
        ? currentPriceReference <= fvg.bottomPrice
        : currentPriceReference >= fvg.topPrice;

      fvgLevels.push({
        price: targetPrice,
        source: 'FVG',
        fvg_type: isBullish ? 'BULLISH' : 'BEARISH',
        fvg_mitigated: mitigated,
        fvg_top: fvg.topPrice,
        fvg_bottom: fvg.bottomPrice
      });
    }
  }

  // Añadir FVGs al pool de candidatos para fusión
  candidates.push(...fvgLevels);

  // 8. FIBO — BLOQUE B + integración en candidatos
  const fibLevels: LevelCandidate[] = [];
  if (fibonacciRound && Array.isArray(fibonacciRound.fib_levels) && currentPriceReference !== null) {
    for (const fibPrice of fibonacciRound.fib_levels) {
      if (!Number.isFinite(fibPrice)) continue;
      const dist = computeReasonableDistancePips(fibPrice, currentPriceReference, pipFactor, maxDistancePips);
      if (dist === null) continue;
      fibLevels.push({ price: fibPrice, source: 'FIBO' });
    }
  }
  candidates.push(...fibLevels);

  // 9. VWAP — BLOQUE C + integración en candidatos
  if (vwap && Number.isFinite(vwap.vwap) && currentPriceReference !== null) {
    const dist = computeReasonableDistancePips(vwap.vwap, currentPriceReference, pipFactor, maxDistancePips);
    if (dist !== null) {
      candidates.push({ price: vwap.vwap, source: 'VWAP' });
    }
  }

  // 10. DEDUPLICACIÓN CON FUENTES (BLOQUE G4)
  const allWalls = dedupeByProximityWithSource(candidates, pipFactor, dedupeTolerancePips);

  // 11. CLASIFICAR EN SOPORTES Y RESISTENCIAS
  const supportWalls: DeduplicatedWall[] = [];
  const resistanceWalls: DeduplicatedWall[] = [];

  if (currentPriceReference !== null) {
    for (const wall of allWalls) {
      if (wall.price < currentPriceReference) supportWalls.push(wall);
      else if (wall.price > currentPriceReference) resistanceWalls.push(wall);
    }
  } else {
    // Sin precio de referencia, todo va a ambos lados
    supportWalls.push(...allWalls);
    resistanceWalls.push(...allWalls);
  }

  // 12. ORDENAR POR CERCANÍA
  const sortByProximity = (walls: DeduplicatedWall[]) => {
    if (currentPriceReference !== null) {
      walls.sort((a, b) =>
        Math.abs(a.price - currentPriceReference) - Math.abs(b.price - currentPriceReference));
    } else {
      walls.sort((a, b) => a.price - b.price);
    }
  };
  sortByProximity(supportWalls);
  sortByProximity(resistanceWalls);

  // 13. CONVERTIR A PIPS
  const toPips = (price: number): number | null => {
    if (currentPriceReference === null) return null;
    return Number((Math.abs(price - currentPriceReference) / pipFactor).toFixed(1));
  };

  const supportPips = currentPriceReference !== null
    ? supportWalls.map(w => toPips(w.price)).filter((v): v is number => v !== null)
    : [];
  const resistancePips = currentPriceReference !== null
    ? resistanceWalls.map(w => toPips(w.price)).filter((v): v is number => v !== null)
    : [];

  const supportPrices = supportWalls.map(w => w.price);
  const resistancePrices = resistanceWalls.map(w => w.price);

  // 14. BLOQUE A — FVG OUTPUT
  const activeFvgBarriers: StructuralGeometryOutput['active_fvg_barriers'] = [];
  if (currentPriceReference !== null) {
    for (const fvgLevel of fvgLevels) {
      const dist = computeReasonableDistancePips(fvgLevel.price, currentPriceReference, pipFactor, maxDistancePips);
      if (dist === null) continue;
      activeFvgBarriers.push({
        distance_pips: Number(dist.toFixed(1)),
        price_level: fvgLevel.price,
        fvg_type: fvgLevel.fvg_type === 'BULLISH' ? 'BULLISH_FVG' : 'BEARISH_FVG',
        mitigated: fvgLevel.fvg_mitigated === true
      });
    }
    activeFvgBarriers.sort((a, b) => a.distance_pips - b.distance_pips);
  }
  const nearestFvgPips = activeFvgBarriers.length > 0 ? activeFvgBarriers[0].distance_pips : null;

    // 15. BLOQUE B — Premium / Discount (FIX-G1)
  // CONVENCIÓN: null = no se presentó la condición especial en esta vela.
  // null NO es error. Es ausencia de cálculo premium/discount.
  let priceLocationZone: StructuralGeometryOutput['price_location_zone'] = null;
  let fibonacciRangePct: number | null = null;

  if (swingHighs.length > 0 && swingLows.length > 0 && currentPriceReference !== null) {
    const swingHigh = Math.max(...swingHighs);
    const swingLow = Math.min(...swingLows);
    const range = swingHigh - swingLow;

    if (range > 0) {
      // [FIX-G1] fibonacci_range_pct REAL
      fibonacciRangePct = Math.max(0, Math.min(1,
        (currentPriceReference - swingLow) / range
      ));

      // Clasificación por zonas (Equiti/ICT)
      if (fibonacciRangePct >= FIB_PREMIUM_EXTREMO) priceLocationZone = 'PREMIUM_EXTREMO';
      else if (fibonacciRangePct >= FIB_PREMIUM) priceLocationZone = 'PREMIUM';
      else if (fibonacciRangePct <= FIB_DISCOUNT_EXTREMO) priceLocationZone = 'DISCOUNT_EXTREMO';
      else if (fibonacciRangePct <= FIB_DISCOUNT) priceLocationZone = 'DISCOUNT';
      else priceLocationZone = 'EQUILIBRIO';
    }
  }

  // 16. BLOQUE C — VWAP FIRMADO (FIX-G3)
  let vwapDistancePips: number | null = null;
  let vwapDeviationAtr: number | null = null;

  if (vwap && Number.isFinite(vwap.vwap) && currentPriceReference !== null) {
    // [FIX-G3] Distancia FIRMADA (positiva si precio > VWAP)
    const signedVwapDistance = (currentPriceReference - vwap.vwap) / pipFactor;
    vwapDistancePips = Number(signedVwapDistance.toFixed(1));

    const effectiveAtr = (currentATR !== null && currentATR > 0) ? currentATR : (5.0 * pipFactor);
    vwapDeviationAtr = Number((Math.abs(currentPriceReference - vwap.vwap) / effectiveAtr).toFixed(2));
  }

  // 17. FAIL-SAFE — is_unmapped_ath (FIX-G5)
  let isUnmappedAth = false;
  let nearestSupportPrice: number | null = supportWalls.length > 0 ? supportWalls[0].price : null;
  let nearestResistancePrice: number | null = resistanceWalls.length > 0 ? resistanceWalls[0].price : null;
  let nearestSupportPips = nearestSupportPrice !== null ? toPips(nearestSupportPrice) : null;
  let nearestResistancePips = nearestResistancePrice !== null ? toPips(nearestResistancePrice) : null;

  const atrUsed = (currentATR !== null && currentATR > 0) ? currentATR : (5.0 * pipFactor);

  // Failsafe de resistencia
  if (nearestResistancePrice === null && currentPriceReference !== null) {
    isUnmappedAth = true;
    // Buscar FVG superior
    const fvgAbove = activeFvgBarriers.find(b => b.price_level > currentPriceReference);
    if (fvgAbove) {
      nearestResistancePrice = fvgAbove.price_level;
      nearestResistancePips = fvgAbove.distance_pips;
    } else {
      // Proyección ATR (1.5 × ATR)
      nearestResistancePrice = Number((currentPriceReference + (ATH_PROJECTION_ATR_MULTIPLIER * atrUsed)).toFixed(5));
      nearestResistancePips = Number(((ATH_PROJECTION_ATR_MULTIPLIER * atrUsed) / pipFactor).toFixed(1));
    }
  }

  // Failsafe de soporte
  if (nearestSupportPrice === null && currentPriceReference !== null) {
    isUnmappedAth = true;
    const fvgBelow = activeFvgBarriers.find(b => b.price_level < currentPriceReference);
    if (fvgBelow) {
      nearestSupportPrice = fvgBelow.price_level;
      nearestSupportPips = fvgBelow.distance_pips;
    } else {
      nearestSupportPrice = Number((currentPriceReference - (ATH_PROJECTION_ATR_MULTIPLIER * atrUsed)).toFixed(5));
      nearestSupportPips = Number(((ATH_PROJECTION_ATR_MULTIPLIER * atrUsed) / pipFactor).toFixed(1));
    }
  }

  // 18. DISPONIBLE LIQUIDITY SPACE
  let availableLiquiditySpacePips: number | null = null;
  const spaceCandidates: number[] = [];
  if (nearestSupportPips !== null) spaceCandidates.push(nearestSupportPips);
  if (nearestResistancePips !== null) spaceCandidates.push(nearestResistancePips);
  if (spaceCandidates.length > 0) {
    availableLiquiditySpacePips = Math.min(...spaceCandidates);
  }

  // 19. STRUCTURAL REACH (percentil 95)
  let structuralReachPips: number | null = null;
  const allDistances = [...supportPips, ...resistancePips];
  if (allDistances.length > 0) {
    const sortedDist = [...allDistances].sort((a, b) => a - b);
    const p95Index = Math.min(sortedDist.length - 1, Math.floor(sortedDist.length * 0.95));
    structuralReachPips = sortedDist[p95Index];
  }

  // 20. LIQUIDITY POOL PIPS
  const liquidityPoolPips = currentPriceReference !== null
    ? liquidityPoolPrices.map(toPips).filter((v): v is number => v !== null)
    : [];

  // 21. CONFLUENCE DENSITY SCORE (FIX-G5)
  // Densidad = cuántas fuentes coincidieron en el muro más denso / 4 fuentes posibles
  let confluenceDensityScore = 0;
  const allWallsForDensity = [...supportWalls, ...resistanceWalls];
  if (allWallsForDensity.length > 0 && currentPriceReference !== null) {
    // Buscar el muro más cercano al precio actual
    let nearestWallDensity = 0;
    for (const wall of allWallsForDensity) {
      const dist = Math.abs(wall.price - currentPriceReference) / pipFactor;
      if (dist <= dedupeTolerancePips * 10) {
        // Normalizar por 4 (fuentes posibles: PIVOT, FVG, FIBO, VWAP)
        const density = Math.min(1, wall.source_types.size / 4);
        if (density > nearestWallDensity) nearestWallDensity = density;
      }
    }
    confluenceDensityScore = Number(nearestWallDensity.toFixed(4));
  }

  // 22. DATA QUALITY
  const dataQuality = {
    market_structure_active: marketStructure !== null,
    liquidity_map_active: liquidityMap !== null,
    sr_engine_active: srEngine !== null,
    vwap_active: vwap !== null,
    fibonacci_active: fibonacciRound !== null,
    kalman_bands_active: kalmanBands !== null,
    montecarlo_active: monteCarlo !== null,
  };

  // 22.5 — MSS (Market Structure Shift) — ICT/SMC
  const mssResult = ((): { detected: boolean; type: 'BULLISH' | 'BEARISH' | 'NONE' } => {
    const chochEvents = Array.isArray(marketStructure?.CHOCH_events)
      ? marketStructure.CHOCH_events
      : [];
    if (chochEvents.length === 0) return { detected: false, type: 'NONE' };

    const sweeps = Array.isArray(liquidityMap?.liquidity_sweeps)
      ? liquidityMap.liquidity_sweeps
      : [];
    const recentSweeps = sweeps.slice(-10);

    const bullishFvgs = activeFvgBarriers.filter(b => b.fvg_type === 'BULLISH_FVG' && !b.mitigated);
    const bearishFvgs = activeFvgBarriers.filter(b => b.fvg_type === 'BEARISH_FVG' && !b.mitigated);

    for (const choch of chochEvents) {
      const isBullish = choch === 'CHOCH_BULLISH';
      const isBearish = choch === 'CHOCH_BEARISH';
      if (!isBullish && !isBearish) continue;

      const hasSweep = recentSweeps.some((s: any) =>
        isBullish ? s.type === 'SWEEP_LOW' : s.type === 'SWEEP_HIGH'
      );
      if (!hasSweep) continue;

      const hasFvg = isBullish ? bullishFvgs.length > 0 : bearishFvgs.length > 0;
      if (!hasFvg) continue;

      return { detected: true, type: isBullish ? 'BULLISH' : 'BEARISH' };
    }

    return { detected: false, type: 'NONE' };
  })();

  // 23. RETURN
  return {
    current_price_reference: currentPriceReference,
    pip_factor: pipFactor,

    support_prices: supportPrices,
    support_pips: supportPips,
    nearest_support_price: nearestSupportPrice,
    nearest_support_pips: nearestSupportPips,

    resistance_prices: resistancePrices,
    resistance_pips: resistancePips,
    nearest_resistance_price: nearestResistancePrice,
    nearest_resistance_pips: nearestResistancePips,

    liquidity_pool_prices: liquidityPoolPrices,
    liquidity_pool_pips: liquidityPoolPips,

    available_liquidity_space_pips: availableLiquiditySpacePips,
    structural_reach_pips: structuralReachPips,

    nearest_fvg_pips: nearestFvgPips,
    active_fvg_barriers: activeFvgBarriers,

    price_location_zone: priceLocationZone,
    fibonacci_range_pct: fibonacciRangePct === null ? null : Number(fibonacciRangePct.toFixed(4)),

    vwap_distance_pips: vwapDistancePips,
    vwap_deviation_atr: vwapDeviationAtr,

    is_unmapped_ath: isUnmappedAth,
    confluence_density_score: confluenceDensityScore,

        data_quality: dataQuality,

    // ── BLOQUE D: MSS ──
    mss_detected: mssResult.detected,
    mss_type: mssResult.type,

    // ── [METADATA PASS-THROUGH math_basic_sr_v2] ──
    nearest_support_strength: srEngine && typeof srEngine.support_strength === 'number' && Number.isFinite(srEngine.support_strength)
      ? Number(srEngine.support_strength.toFixed(4))
      : null,
    nearest_resistance_strength: srEngine && typeof srEngine.resistance_strength === 'number' && Number.isFinite(srEngine.resistance_strength)
      ? Number(srEngine.resistance_strength.toFixed(4))
      : null,
    sr_level_behavior: (srEngine?.level_behavior === 'HOLD' || srEngine?.level_behavior === 'BREAK' || srEngine?.level_behavior === 'FAKE_BREAK')
      ? srEngine.level_behavior
      : null,
    sr_rejection_signal: srEngine && typeof srEngine.rejection_signal === 'number' && Number.isFinite(srEngine.rejection_signal)
      ? Number(srEngine.rejection_signal.toFixed(4))
      : null,
    sr_zone_width_pips: (srEngine && typeof srEngine.zone_width === 'number' && Number.isFinite(srEngine.zone_width))
      ? Number((srEngine.zone_width / pipFactor).toFixed(2))
      : null,

    // ── [ESTRUCTURA DE MERCADO DE C2] ──
    market_state: (marketStructure?.structure_type || predictions['math_basic_market_structure_v2']?.market_state) ?? null,
    structure_trend: predictions['math_basic_market_structure_v2']?.trend ?? null,
    bos_events: Array.isArray(marketStructure?.BOS_events) ? marketStructure.BOS_events : [],
    choch_events: Array.isArray(marketStructure?.CHOCH_events) ? marketStructure.CHOCH_events : [],
    swing_highs: Array.isArray(marketStructure?.swing_highs) ? marketStructure.swing_highs : [],
    swing_lows: Array.isArray(marketStructure?.swing_lows) ? marketStructure.swing_lows : [],
  };
}