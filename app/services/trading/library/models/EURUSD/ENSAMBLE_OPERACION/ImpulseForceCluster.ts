/**
 * CLÚSTER: IMPULSE_FORCE_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION (M5 — Scalping 5–15 pips)
 *
 * RESPONSABILIDAD EXCLUSIVA:
 *   Evaluar la fuerza física de entrada, velocidad de ejecución, eficiencia real
 *   del desplazamiento (Kaufman ER + Sevcik FD), capacidad de continuación de
 *   tendencia, detección de desgaste/agotamiento y proyección cinemática de
 *   recorrido en pips apoyada en el pie de fuerza de la pierna actual.
 *
 * ARQUITECTURA (5 motores, cero solapamiento con DirectionalCluster):
 *   1. math_basic_orderflow_v1        — iniciativa inmediata, absorción y stop-hunt (20 velas M5)
 *   2. math_garch_volatility          — shock de volatilidad y ratio de expansión esperada (120 velas M5)
 *   3. math_momentum_inertia_v1       — anatomía de la pierna, pips, velocidad, overlap/pullback (60 velas M5)
 *   4. math_basic_efficiency_v1       — Kaufman ER, dimensión fractal Sevcik y racha DCS (21 velas M5)
 *   5. math_micro_momentum_trigger_v1 — confirmación y pips de las últimas 3 velas M5
 *
 * EXCLUSIONES POR DISEÑO:
 *   - No consume ninguno de los 5 motores de DirectionalCluster
 *     (math_hmm_regime_v2, math_orderflow_imbalance, math_basic_trend_base_v2,
 *      math_basic_zscore_v1, math_arima_statistical).
 *   - No consume permutation_entropy_v1 (pertenece a MarketQualityCluster).
 *   - No vuelve a sumar candle_pressure_index junto a market_initiative_score
 *     (CPI ya está incluido dentro de MIS en OrderFlowEngineV1).
 *   - No vuelve a sumar noise_index junto a efficiency_ratio (noise_index = 1 - ER).
 *   - No conserva RAM ni fabrica fallbacks ante datos faltantes.
 */

export type ImpulseSide = 'BULL' | 'BEAR' | 'NEUTRAL';
export type MicroTriggerDirection = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type GarchPhase = 'EXPANSION' | 'CONTRACTION' | 'STABLE';
export type ForceState =
  | 'FRESH_EXPANSION'
  | 'SUSTAINED_IMPULSE'
  | 'EXHAUSTION_WARNING'
  | 'CHOPPY_WEAK';

export interface ImpulseTriggerData {
  micro_direction: MicroTriggerDirection;
  micro_force_score: number;
  is_trigger_confirmed: boolean;
  micro_impulse_pips: number;
  body_ratio: number;
  alignment_ratio: number;
}

export interface ImpulseAnatomyData {
  impulse_leg_pips: number;
  impulse_bars: number;
  velocity_pips_per_bar: number;
  inertia_strength_score: number;
  is_bullish_leg: boolean | null;
  is_quality_impulse: boolean;
  is_degraded: boolean;
  garch_phase: GarchPhase;
  garch_volatility_z: number;
  quality_checks: {
    directional_pct: number;
    avg_overlap_pct: number;
    max_pullback_pct: number;
    relative_speed: number;
  };
}

export interface ImpulseForceClusterOutput {
  impulse_side: ImpulseSide;
  entry_force_score: number;
  execution_speed: number;
  efficiency_ratio: number;
  continuation_capacity: number;
  exhaustion_risk: number;
  exhaustion_detected: boolean;
  force_state: ForceState;
  is_impulse_ready: boolean;
  remaining_potential_pips: number;
  projected_run_pips: number;
  trigger_data: ImpulseTriggerData;
  impulse_data: ImpulseAnatomyData;
}

type Dict = Record<string, unknown>;

const ENGINE_IDS = {
  orderflow: 'math_basic_orderflow_v1',
  garch: 'math_garch_volatility',
  inertia: 'math_momentum_inertia_v1',
  efficiency: 'math_basic_efficiency_v1',
  micro: 'math_micro_momentum_trigger_v1',
} as const;

const IMPULSE_SIDE_THRESHOLD = 0.25;
const EXHAUSTION_DETECTED_THRESHOLD = 0.55;
const READY_ENTRY_FORCE_MIN = 0.45;
const READY_EFFICIENCY_MIN = 0.35;
const READY_CONTINUATION_MIN = 0.40;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isInRange(value: unknown, min: number, max: number): value is number {
  return isFiniteNumber(value) && value >= min && value <= max;
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isPositiveNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

function isValidEnum<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && allowed.includes(value as T);
}

function extractMetadata(predictions: Dict, engineId: string): Dict | null {
  const prediction = predictions[engineId];
  if (!isRecord(prediction) || !isRecord(prediction.metadata)) {
    return null;
  }
  if (prediction.metadata.model_type !== undefined && prediction.metadata.model_type !== engineId) {
    return null;
  }
  return prediction.metadata;
}

/**
 * Calcula el clúster unificado de Fuerza / Impulso / Continuación / Recorrido en M5.
 * Retorna `null` si falta algún motor obligatorio o si cualquier campo incumple contrato.
 */
export function calculateImpulseForceCluster(
  predictions: Record<string, unknown>,
): ImpulseForceClusterOutput | null {
  if (!isRecord(predictions)) return null;
  const input = predictions as Dict;

  // ── 0. EXTRACCIÓN Y VALIDACIÓN ESTRICTA (Missing > Fake) ────────────────
  const orderflow = extractMetadata(input, ENGINE_IDS.orderflow);
  const garch = extractMetadata(input, ENGINE_IDS.garch);
  const inertia = extractMetadata(input, ENGINE_IDS.inertia);
  const efficiency = extractMetadata(input, ENGINE_IDS.efficiency);
  const micro = extractMetadata(input, ENGINE_IDS.micro);

  if (!orderflow || !garch || !inertia || !efficiency || !micro) {
    return null;
  }

  // 0.1 OrderFlowEngineV1
  const marketInitiative = orderflow.market_initiative_score;
  const liquidityAbsorptionNorm = orderflow.liquidity_absorption_normalized;
  const stopHuntScore = orderflow.stop_hunt_score;

  if (
    !isInRange(marketInitiative, -1, 1) ||
    !isNonNegativeNumber(liquidityAbsorptionNorm) ||
    !isInRange(stopHuntScore, 0, 5)
  ) {
    return null;
  }

  // 0.2 GARCHModel (volatility_z puede ser null si std=0 -> abortar sin fabricar)
  const garchVolatility = garch.volatility;
  const garchForecast = garch.volatility_forecast;
  const garchVolZ = garch.volatility_z;
  const garchPhase = garch.phase;

  if (
    !isPositiveNumber(garchVolatility) ||
    !isPositiveNumber(garchForecast) ||
    !isFiniteNumber(garchVolZ) ||
    !isValidEnum(garchPhase, ['EXPANSION', 'CONTRACTION', 'STABLE'] as const)
  ) {
    return null;
  }

  // 0.3 MomentumInertiaEngineV1
  const inertiaScore = inertia.inertia_strength_score;
  const impulseLegPips = inertia.impulse_leg_pips;
  const impulseBars = inertia.impulse_bars;
  const velocityPipsPerBar = inertia.velocity_pips_per_bar;
  const isBullishLeg = inertia.is_bullish_leg;
  const isQualityImpulse = inertia.is_quality_impulse;
  const isDegraded = inertia.is_degraded;
  const qualityChecks = inertia.quality_checks;

  if (
    !isInRange(inertiaScore, 0, 1) ||
    !isNonNegativeNumber(impulseLegPips) ||
    !isNonNegativeInteger(impulseBars) ||
    !isNonNegativeNumber(velocityPipsPerBar) ||
    (isBullishLeg !== null && typeof isBullishLeg !== 'boolean') ||
    typeof isQualityImpulse !== 'boolean' ||
    typeof isDegraded !== 'boolean' ||
    (isDegraded && isQualityImpulse) ||
    !isRecord(qualityChecks)
  ) {
    return null;
  }

  const directionalPct = qualityChecks.directional_pct;
  const avgOverlapPct = qualityChecks.avg_overlap_pct;
  const maxPullbackPct = qualityChecks.max_pullback_pct;
  const relativeSpeed = qualityChecks.relative_speed;

  if (
    !isInRange(directionalPct, 0, 1) ||
    !isInRange(avgOverlapPct, 0, 1) ||
    !isNonNegativeNumber(maxPullbackPct) ||
    !isNonNegativeNumber(relativeSpeed)
  ) {
    return null;
  }

  // 0.4 MarketEfficiencyEngineV1
  const efficiencyRatio = efficiency.efficiency_ratio;
  const fractalDimension = efficiency.fractal_dimension;
  const directionalConsistency = efficiency.directional_consistency_score;

  if (
    !isInRange(efficiencyRatio, 0, 1) ||
    !isInRange(fractalDimension, 1, 2) ||
    !isInRange(directionalConsistency, -1, 1)
  ) {
    return null;
  }

  // 0.5 MicroMomentumTriggerEngineV1
  const microDirection = micro.micro_direction;
  const microForceScore = micro.micro_force_score;
  const isTriggerConfirmed = micro.is_trigger_confirmed;
  const microImpulsePips = micro.micro_impulse_pips;
  const bodyRatio = micro.body_ratio;
  const alignmentRatio = micro.alignment_ratio;

  if (
    !isValidEnum(microDirection, ['ALCISTA', 'BAJISTA', 'LATERAL'] as const) ||
    !isInRange(microForceScore, 0, 1) ||
    typeof isTriggerConfirmed !== 'boolean' ||
    !isNonNegativeNumber(microImpulsePips) ||
    !isInRange(bodyRatio, 0, 1) ||
    !isInRange(alignmentRatio, 0, 1)
  ) {
    return null;
  }

  // ── PASO 1: EMPUJE FÍSICO INMEDIATO (impulse_side) ──────────────────────
  const hasUsableLeg = !isDegraded && impulseBars >= 2 && typeof isBullishLeg === 'boolean';
  const legSign = hasUsableLeg ? (isBullishLeg ? 1 : -1) : 0;
  const microSign = microDirection === 'ALCISTA' ? 1 : microDirection === 'BAJISTA' ? -1 : 0;

  const impulseVector =
    (marketInitiative * 0.35) +
    (legSign * 0.30) +
    (microSign * 0.20) +
    (directionalConsistency * 0.15);

  let impulseSide: ImpulseSide = 'NEUTRAL';
  if (impulseVector >= IMPULSE_SIDE_THRESHOLD) {
    impulseSide = 'BULL';
  } else if (impulseVector <= -IMPULSE_SIDE_THRESHOLD) {
    impulseSide = 'BEAR';
  }

  // ── PASO 2: VELOCIDAD DE EJECUCIÓN (execution_speed) ────────────────────
  // Preserva la estructura no redundante: MIS + shock GARCH + inercia.
  const normInitiative = Math.abs(marketInitiative);
  const normVolShock = clamp01(garchVolZ / 2.0);
  const speedBase = (normInitiative * 0.50) + (normVolShock * 0.50);
  const inertiaMultiplier = 0.70 + (inertiaScore * 0.30);
  const executionSpeed = clamp01(speedBase * inertiaMultiplier);

  // ── PASO 3: ALINEACIÓN CINEMÁTICA LIMPIA (cleanPush) ────────────────────
  const microAligned =
    (impulseSide === 'BULL' && microDirection === 'ALCISTA') ||
    (impulseSide === 'BEAR' && microDirection === 'BAJISTA');

  let cleanPush = 0;
  if (impulseSide !== 'NEUTRAL') {
    const sideSign = impulseSide === 'BULL' ? 1 : -1;
    const triggerPush = !microAligned
      ? 0
      : (isTriggerConfirmed ? microForceScore : microForceScore * 0.50);

    let alignedCount = 0;
    if (Math.sign(marketInitiative) === sideSign && Math.abs(marketInitiative) >= 0.10) {
      alignedCount += 1;
    }
    if (hasUsableLeg && legSign === sideSign) {
      alignedCount += 1;
    }
    if (microAligned) {
      alignedCount += 1;
    }
    const alignmentScore = alignedCount / 3;

    cleanPush = clamp01(
      (efficiencyRatio * 0.40) +
      (triggerPush * 0.30) +
      (alignmentScore * 0.30),
    );
  }

  // ── PASO 4: FUERZA DE ENTRADA (entry_force_score) ───────────────────────
  // Media geométrica estricta: velocidad cero o empuje limpio cero => fuerza cero.
  const entryForceScore = impulseSide === 'NEUTRAL'
    ? 0
    : clamp01(Math.sqrt(executionSpeed * cleanPush));

  // ── PASO 5: DETECTOR CUANTITATIVO DE DESGASTE / AGOTAMIENTO ─────────────
  // 5.1 Absorción de liquidez + manipulación / mechas (hasta 0.30)
  const absorptionExcess = liquidityAbsorptionNorm > 2.0
    ? clamp((liquidityAbsorptionNorm - 2.0) / 2.0, 0, 1) * 0.20
    : 0;
  const stopHuntExcess = stopHuntScore > 1.5
    ? clamp((stopHuntScore - 1.5) / 2.0, 0, 1) * 0.15
    : 0;
  const absorptionPenalty = Math.min(0.30, absorptionExcess + stopHuntExcess);

  // 5.2 Desgaste estructural de la pierna (hasta 0.30; solo cuando la pierna no está degradada)
  let legWearPenalty = 0.15;
  if (!isDegraded && impulseBars >= 2) {
    const overlapPen = avgOverlapPct > 0.45
      ? clamp((avgOverlapPct - 0.45) / 0.35, 0, 1) * 0.12
      : 0;
    const pullbackPen = maxPullbackPct > 0.45
      ? clamp((maxPullbackPct - 0.45) / 0.35, 0, 1) * 0.12
      : 0;
    const directionalPen = directionalPct < 0.55
      ? clamp((0.55 - directionalPct) / 0.35, 0, 1) * 0.06
      : 0;
    legWearPenalty = Math.min(0.30, overlapPen + pullbackPen + directionalPen);
  }

  // 5.3 Pérdida de eficiencia KER y rugosidad fractal Sevcik (hasta 0.25)
  const erPen = efficiencyRatio < 0.35
    ? clamp((0.35 - efficiencyRatio) / 0.25, 0, 1) * 0.15
    : 0;
  const fdPen = fractalDimension > 1.55
    ? clamp((fractalDimension - 1.55) / 0.30, 0, 1) * 0.10
    : 0;
  const efficiencyWearPenalty = Math.min(0.25, erPen + fdPen);

  // 5.4 Clímax GARCH sin eficiencia o desaceleración en contracción (hasta 0.25)
  const climaxPen = (garchVolZ > 2.0 && efficiencyRatio < 0.40)
    ? clamp((garchVolZ - 2.0) / 1.5, 0.2, 1) * 0.25
    : 0;
  const contractionPen = (garchPhase === 'CONTRACTION' && relativeSpeed < 1.0)
    ? clamp((1.0 - relativeSpeed) / 0.6, 0.2, 1) * 0.15
    : 0;
  const garchClimaxPenalty = Math.min(0.25, climaxPen + contractionPen);

  const exhaustionRisk = clamp01(
    absorptionPenalty + legWearPenalty + efficiencyWearPenalty + garchClimaxPenalty,
  );
  const exhaustionDetected = exhaustionRisk >= EXHAUSTION_DETECTED_THRESHOLD;

  // ── PASO 6: CAPACIDAD DE CONTINUACIÓN Y ESTADO DEL IMPULSO ──────────────
  const garchSupport =
    garchPhase === 'EXPANSION' ? 1.0 :
    garchPhase === 'STABLE' ? 0.75 : 0.45;

  const qualityFactor = isDegraded
    ? 0.40
    : (isQualityImpulse ? 1.0 : 0.65);

  const continuationCapacity = clamp01(
    ((efficiencyRatio * 0.35) + (inertiaScore * 0.35) + (garchSupport * 0.30)) *
    qualityFactor *
    (1 - exhaustionRisk * 0.70),
  );

  let forceState: ForceState;
  if (exhaustionDetected) {
    forceState = 'EXHAUSTION_WARNING';
  } else if (efficiencyRatio < 0.30 || fractalDimension > 1.55 || entryForceScore < 0.30) {
    forceState = 'CHOPPY_WEAK';
  } else if (!isDegraded && impulseBars <= 6 && microAligned && isTriggerConfirmed && garchPhase === 'EXPANSION') {
    forceState = 'FRESH_EXPANSION';
  } else {
    forceState = 'SUSTAINED_IMPULSE';
  }

  // ── PASO 7: PROYECCIÓN CINEMÁTICA DE RECORRIDO EN PIPS ──────────────────
  const barPacePips = (velocityPipsPerBar * 0.65) + ((microImpulsePips / 3) * 0.35);
  const garchRatio = clamp(garchForecast / garchVolatility, 0.75, 1.35);

  const remainingPotentialPips = impulseSide === 'NEUTRAL'
    ? 0
    : Math.max(
        0,
        barPacePips * (1 + 2 * continuationCapacity) * (1 - exhaustionRisk) * garchRatio,
      );

  const projectedRunPips = impulseLegPips + remainingPotentialPips;

  // ── PASO 8: FILTRO ESTRICTO DE IMPULSO LISTO PARA ENTRADA ───────────────
  const isImpulseReady =
    impulseSide !== 'NEUTRAL' &&
    !isDegraded &&
    entryForceScore >= READY_ENTRY_FORCE_MIN &&
    efficiencyRatio >= READY_EFFICIENCY_MIN &&
    continuationCapacity >= READY_CONTINUATION_MIN &&
    !exhaustionDetected &&
    microAligned &&
    isTriggerConfirmed;

  const output: ImpulseForceClusterOutput = {
    impulse_side: impulseSide,
    entry_force_score: round4(entryForceScore),
    execution_speed: round4(executionSpeed),
    efficiency_ratio: round4(efficiencyRatio),
    continuation_capacity: round4(continuationCapacity),
    exhaustion_risk: round4(exhaustionRisk),
    exhaustion_detected: exhaustionDetected,
    force_state: forceState,
    is_impulse_ready: isImpulseReady,
    remaining_potential_pips: round1(remainingPotentialPips),
    projected_run_pips: round1(projectedRunPips),
    trigger_data: Object.freeze({
      micro_direction: microDirection,
      micro_force_score: round4(microForceScore),
      is_trigger_confirmed: isTriggerConfirmed,
      micro_impulse_pips: round1(microImpulsePips),
      body_ratio: round4(bodyRatio),
      alignment_ratio: round2(alignmentRatio),
    }),
    impulse_data: Object.freeze({
      impulse_leg_pips: round1(impulseLegPips),
      impulse_bars: impulseBars,
      velocity_pips_per_bar: round2(velocityPipsPerBar),
      inertia_strength_score: round4(inertiaScore),
      is_bullish_leg: isBullishLeg,
      is_quality_impulse: isQualityImpulse,
      is_degraded: isDegraded,
      garch_phase: garchPhase,
      garch_volatility_z: round4(garchVolZ),
      quality_checks: Object.freeze({
        directional_pct: round2(directionalPct),
        avg_overlap_pct: round2(avgOverlapPct),
        max_pullback_pct: round2(maxPullbackPct),
        relative_speed: round2(relativeSpeed),
      }),
    }),
  };

  const numericCheck = [
    output.entry_force_score,
    output.execution_speed,
    output.efficiency_ratio,
    output.continuation_capacity,
    output.exhaustion_risk,
    output.remaining_potential_pips,
    output.projected_run_pips,
  ];
  if (!numericCheck.every(Number.isFinite)) {
    return null;
  }

  return Object.freeze(output);
}
