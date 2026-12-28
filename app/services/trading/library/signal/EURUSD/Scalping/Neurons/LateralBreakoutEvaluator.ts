/**
 * LateralBreakoutEvaluator.ts — MOTOR PURO DE RUPTURA Y FASE B PARA NEURONAS LATERALES (L01 / L02)
 *
 * Responsabilidad única:
 *   1. Agrupar la geometría del muro objetivo por confluencia MTF real (solo por solapamiento).
 *   2. Evaluar Ruta A (espacio neto pre-muro) y Ruta B (expansión neta post-muro usando
 *      exclusivamente `remaining_potential_pips`, nunca `projected_run_pips`).
 *   3. Emitir el veredicto único y sin ambigüedad `breakout_verdict: 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE'`.
 *   4. Ejecutar Fase B causal post-entrada sobre `subsequent_closes` (estrictamente desde t + 1).
 *
 * Reglas invariables:
 *   - Sin `risk_state` ni vetos por riesgo.
 *   - Un muro H1 o rechazos históricos describen la barrera; nunca vetan automáticamente.
 *   - Sin costos completos o impulso no alineado -> `NOT_AVAILABLE` (nunca inventa costos 0).
 */

export type LateralBreakoutVerdict = 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE';

export type LateralPipelineWallSelection =
  | 'FIRST_WALL'
  | 'SECOND_WALL'
  | 'NO_SECOND_WALL_AFTER_BREAKOUT'
  | 'NO_EXECUTABLE_WALL_AHEAD';

export type LateralWallContext = 'H1' | 'M15' | 'M5';

export type LateralLimitingWallRole =
  | 'INTERNAL_M5'
  | 'INTERNAL_M15'
  | 'INTERNAL_H1'
  | 'MIDPOINT'
  | 'OPPOSITE_LIMIT';

export type LateralImpulseDirectionValidity =
  | 'ALINEADO'
  | 'NO_EVALUABLE_IMPULSO_EN_TRANSICION'
  | 'NO_DIRECTIONAL_IMPULSE'
  | 'NO_EVALUABLE_DATO_AUSENTE';

export type LateralBreakoutCapacityState =
  | 'NO_EVALUABLE'
  | 'CAPACIDAD_INSUFICIENTE'
  | 'CAPACIDAD_CONDICIONADA'
  | 'CAPACIDAD_FAVORABLE';

export type LateralBreakoutBlocker =
  | 'M5_DIR_NOT_ALIGNED_FOR_BREAKOUT'
  | 'LOW_ENTRY_FORCE'
  | 'LOW_EFFICIENCY_RATIO'
  | 'LOW_CONTINUATION_CAPACITY'
  | 'IMPULSE_EXHAUSTION_DETECTED'
  | 'HIGH_FAKEOUT_OR_TRAP_RISK'
  | 'IMPULSE_DIRECTION_NOT_ALIGNED'
  | 'IMPULSE_DIRECTION_NOT_AVAILABLE'
  | 'EXECUTION_COSTS_INCOMPLETE'
  | 'REMAINING_POTENTIAL_UNAVAILABLE'
  | 'POST_WALL_EXPANSION_INSUFFICIENT'
  | 'POST_WALL_EXPANSION_BELOW_MINIMUM'
  | 'M5_DIRECTION_PERSISTENCE_UNAVAILABLE'
  | 'ENTRY_FORCE_UNAVAILABLE'
  | 'TRIGGER_EFFICIENCY_UNAVAILABLE'
  | 'CONTINUATION_CAPACITY_UNAVAILABLE'
  | 'NO_STRUCTURAL_WALL_AHEAD';

export type LateralBreakoutMonitoringState =
  | 'NO_EVALUABLE_SIN_GEOMETRIA'
  | 'APROXIMACION'
  | 'PRUEBA_DE_ZONA'
  | 'INTENTO_DE_RUPTURA'
  | 'INTENTO_RECHAZADO'
  | 'ZONA_SUPERADA'
  | 'RETEST_PENDIENTE'
  | 'RETEST_CONFIRMADO'
  | 'RUPTURA_ACEPTADA'
  | 'RUPTURA_FALLIDA'
  | 'CONTINUIDAD_POSTERIOR';

export type LateralBreakoutAttemptState =
  | 'SIN_INTENTO'
  | 'INTENTO_EN_ZONA'
  | 'ZONA_SUPERADA'
  | 'RETEST_PENDIENTE'
  | 'RETEST_CONFIRMADO'
  | 'ACEPTADA'
  | 'RECHAZADA_ANTES_DE_SUPERAR'
  | 'FALLIDA_DESPUES_DE_SUPERAR'
  | 'CONTINUIDAD_POSTERIOR';

export interface LateralExecutionCostsInput {
  spread_pips?: number | null;
  commission_round_trip_pips?: number | null;
  slippage_round_trip_pips?: number | null;
}

export interface LateralObstacleCandidate {
  role: LateralLimitingWallRole;
  timeframe: LateralWallContext;
  wallType: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  levelRef: string | null;
  price: number;
  zoneLow: number;
  zoneHigh: number;
  strength: number | null;
  touches?: number | null;
  rejections?: number | null;
  observedRejection?: boolean | null;
  status?: string | null;
  edge: number;
  distPips: number;
}

export interface LateralGroupedWallGeometry {
  wall_id: string;
  role: LateralLimitingWallRole;
  wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  near_edge: number;
  far_edge: number;
  zone_width_pips: number;
  dist_to_near_pips: number;
  dist_to_far_pips: number;
  break_buffer_pips: number;
  required_break_distance_pips: number;
  confluent_timeframes: LateralWallContext[];
  source_refs: string[];
  max_strength: number | null;
  total_rejections: number | null;
  observed_rejection: boolean | null;
}

export interface LateralExpansionBreakoutEvaluation {
  cycle_id: string;
  snapshot_id: string;
  /** Veredicto único e inequívoco de la neurona para que el pipeline ejecute sin reinterpretar. */
  breakout_verdict: LateralBreakoutVerdict;
  /** Directiva final de muro emitida por la propia neurona para Capa6Pipeline/K2. */
  pipeline_wall_selection: LateralPipelineWallSelection;
  second_wall_available: boolean;
  second_wall_ref: string | null;
  removed_wall_refs: string[];
  /** remaining_potential_pips es magnitud cinemática de recorrido, NO una probabilidad calibrada. */
  is_calibrated_probability: false;
  impulse_direction_validity: LateralImpulseDirectionValidity;
  wall_geometry: LateralGroupedWallGeometry;
  execution_costs: {
    status: 'COMPLETE' | 'NO_EVALUABLE_SIN_COSTOS';
    total_cost_pips: number | null;
    spread_pips: number | null;
    commission_round_trip_pips: number | null;
    slippage_round_trip_pips: number | null;
  };
  /** Ruta A — recorrido aprovechable antes del borde cercano (no exige ruptura). */
  pre_wall_opportunity: {
    gross_space_pips: number;
    net_space_pips: number | null;
    viable_without_breakout: boolean | null;
  };
  /** Ruta B — proyección cinemática usando SOLO remaining_potential_pips (nunca projected_run_pips). */
  projected_post_wall_expansion: {
    remaining_potential_pips_raw: number | null;
    remaining_potential_pips_aligned: number | null;
    gross_post_wall_pips: number | null;
    net_post_wall_pips: number | null;
    exceeds_5p_post_wall: boolean | null;
  };
  breakout_capability: LateralBreakoutCapacityState;
  capability_reasons: LateralBreakoutBlocker[];
  k2_tp_guidance:
    | 'CAP_TP_BEFORE_WALL_AHEAD'
    | 'ALLOW_TEST_UP_TO_MIDPOINT'
    | 'BREAKOUT_EXTENSION_PLAUSIBLE';
  orderflow_quality_note: 'BROKER_TICK_VOLUME_AUXILIARY_ONLY';
  breakout_monitoring_state: LateralBreakoutMonitoringState;
  continuation_assessment: {
    reached_near_edge: boolean;
    entered_zone: boolean;
    cleared_far_edge_with_buffer: boolean;
    acceptance_closes_beyond: number;
    retest_observed: boolean;
    max_post_wall_pips: number;
    failed_after_clear: boolean;
    rejected_without_clear: boolean;
    attempt_count: number;
    rejected_attempt_count: number;
    failed_after_clear_count: number;
    latest_attempt_state: LateralBreakoutAttemptState;
    retest_confirmed: boolean;
    current_acceptance_streak: number;
  };
}

export interface LateralPostEntryPhaseBInput {
  cycle_id: string;
  direction: 'BUY' | 'SELL';
  reference_price: number;
  entry_snapshot_id: string;
  invalidation_price: number;
  target_reference_price: number;
  midpoint: number;
  /** Cierres M5 ESTRICTAMENTE posteriores a la vela de entrada (t + 1 ..). */
  subsequent_closes: number[];
  macro_regime_state?: string;
  m5_dir_aligned_later?: boolean;
  /** Geometría agrupada obligatoria: BUY far_edge >= near_edge; SELL far_edge <= near_edge. */
  wall_geometry: Pick<LateralGroupedWallGeometry, 'near_edge' | 'far_edge' | 'break_buffer_pips'>;
  total_cost_pips?: number | null;
  acceptance_closes_required?: number;
  post_wall_min_expansion_pips?: number;
  pip_size?: number;
}

export interface LateralPostEntryPhaseBReport {
  cycle_id: string;
  direction: 'BUY' | 'SELL';
  reference_price: number;
  entry_snapshot_id: string;
  bars_observed_after_entry: number;
  measurement_basis: 'CLOSE_ONLY';
  mfe_6_pips: number | null;
  mae_6_pips: number | null;
  mfe_12_pips: number | null;
  mae_12_pips: number | null;
  wall_zone_cleared: boolean;
  reached_midpoint: boolean;
  m5_dir_aligned_later: boolean;
  local_invalidated: boolean;
  macro_channel_broken: boolean;
  post_wall_cost_basis: 'NET_WITH_COSTS' | 'GROSS_NO_COSTS';
  breakout_monitoring_state: LateralBreakoutMonitoringState;
  continuation_assessment: LateralExpansionBreakoutEvaluation['continuation_assessment'];
  resolution:
    | 'EN_CURSO'
    | 'MURO_SUPERADO'
    | 'RUPTURA_FALLIDA'
    | 'RECHAZO_INVALIDADO'
    | 'SALIDA_MACRO_CANAL'
    | 'NO_EVALUABLE_GEOMETRIA';
}

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null;
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asBool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
}

function roundPips(v: number): number {
  return Number(v.toFixed(2));
}

function zonesOverlap(a: [number, number], b: [number, number]): boolean {
  return Math.max(a[0], b[0]) <= Math.min(a[1], b[1]);
}

function normalizeTriggerSide(raw: string | null): 'BULL' | 'BEAR' | 'NEUTRAL' | null {
  if (!raw) return null;
  const u = raw.toUpperCase();
  if (u === 'ALCISTA' || u === 'BULL' || u === 'BUY') return 'BULL';
  if (u === 'BAJISTA' || u === 'BEAR' || u === 'SELL') return 'BEAR';
  if (u === 'NEUTRAL' || u === 'LATERAL' || u === 'NONE') return 'NEUTRAL';
  return null;
}

export function buildLateralGroupedWallGeometry(params: {
  direction: 'BUY' | 'SELL';
  refPrice: number;
  wallAhead: LateralObstacleCandidate;
  excludedOriginZone: [number, number];
  opStruct: Rec | null;
  tacStruct: Rec | null;
  macroStruct: Rec | null;
  breakBufferPips: number;
  insideWallTolerancePips: number;
  wallMergeTolerancePips: number;
  pip: number;
}): LateralGroupedWallGeometry {
  const {
    direction,
    refPrice,
    wallAhead,
    excludedOriginZone,
    opStruct,
    tacStruct,
    macroStruct,
    breakBufferPips,
    insideWallTolerancePips,
    wallMergeTolerancePips,
    pip,
  } = params;
  const isBuy = direction === 'BUY';
  const mergeTol = wallMergeTolerancePips * pip;

  if (wallAhead.role === 'MIDPOINT') {
    const dist = roundPips(wallAhead.distPips);
    return {
      wall_id: `MIDPOINT:${wallAhead.price.toFixed(5)}`,
      role: 'MIDPOINT',
      wall_type: 'MIDPOINT',
      near_edge: wallAhead.price,
      far_edge: wallAhead.price,
      zone_width_pips: 0,
      dist_to_near_pips: dist,
      dist_to_far_pips: dist,
      break_buffer_pips: roundPips(breakBufferPips),
      required_break_distance_pips: roundPips(dist + breakBufferPips),
      confluent_timeframes: ['H1'],
      source_refs: wallAhead.levelRef ? [wallAhead.levelRef] : ['H1_CHANNEL_MIDPOINT'],
      max_strength: null,
      total_rejections: null,
      observed_rejection: null,
    };
  }

  const sameType: 'SUPPORT' | 'RESISTANCE' = isBuy ? 'RESISTANCE' : 'SUPPORT';
  const pool: LateralObstacleCandidate[] = [];

  const pushToPool = (raw: unknown, role: LateralLimitingWallRole, tf: LateralWallContext) => {
    const r = asRec(raw);
    if (!r) return;
    const status = asStr(r.status);
    if (status && status.toUpperCase() === 'BROKEN') return;
    const price = asNum(r.price);
    const zl = asNum(r.zone_low) ?? price;
    const zh = asNum(r.zone_high) ?? price;
    if (price === null || zl === null || zh === null) return;
    const zone: [number, number] = [Math.min(zl, zh), Math.max(zl, zh)];
    if (zonesOverlap(zone, excludedOriginZone)) return;
    const edge = isBuy ? zone[0] : zone[1];
    if (!(isBuy ? edge > refPrice - insideWallTolerancePips * pip : edge < refPrice + insideWallTolerancePips * pip)) {
      return;
    }
    pool.push({
      role,
      timeframe: tf,
      wallType: sameType,
      levelRef: asStr(r.source_level_ref) ?? asStr(r.level_ref) ?? asStr(r.obstacle_ref),
      price,
      zoneLow: zone[0],
      zoneHigh: zone[1],
      strength: asNum(r.strength),
      touches: asNum(r.touches),
      rejections: asNum(r.rejections),
      observedRejection: asBool(r.observed_rejection),
      status,
      edge,
      distPips: Math.max(0, (isBuy ? edge - refPrice : refPrice - edge) / pip),
    });
  };

  if (opStruct) {
    const listKey = isBuy ? 'operational_obstacles_above' : 'operational_obstacles_below';
    const lvKey = isBuy ? 'operational_resistance_levels' : 'operational_support_levels';
    const nearestKey = isBuy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
    for (const item of (Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_M5', 'M5');
    }
    for (const item of (Array.isArray(opStruct[lvKey]) ? (opStruct[lvKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_M5', 'M5');
    }
    pushToPool(opStruct[nearestKey], 'INTERNAL_M5', 'M5');
  }
  if (tacStruct) {
    const listKey = isBuy ? 'tactical_obstacles_above' : 'tactical_obstacles_below';
    const lvKey = isBuy ? 'tactical_resistance_levels' : 'tactical_support_levels';
    const nearestKey = isBuy ? 'tactical_nearest_structural_resistance' : 'tactical_nearest_structural_support';
    for (const item of (Array.isArray(tacStruct[listKey]) ? (tacStruct[listKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_M15', 'M15');
    }
    for (const item of (Array.isArray(tacStruct[lvKey]) ? (tacStruct[lvKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_M15', 'M15');
    }
    pushToPool(tacStruct[nearestKey], 'INTERNAL_M15', 'M15');
  }
  if (macroStruct) {
    const listKey = isBuy ? 'macro_obstacles_above' : 'macro_obstacles_below';
    const lvKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
    for (const item of (Array.isArray(macroStruct[listKey]) ? (macroStruct[listKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_H1', 'H1');
    }
    for (const item of (Array.isArray(macroStruct[lvKey]) ? (macroStruct[lvKey] as unknown[]) : [])) {
      pushToPool(item, 'INTERNAL_H1', 'H1');
    }
  }

  let groupLow = wallAhead.zoneLow;
  let groupHigh = wallAhead.zoneHigh;
  const members: LateralObstacleCandidate[] = [wallAhead];
  const usedIdx = new Set<number>();
  let expanded = true;

  while (expanded) {
    expanded = false;
    for (let i = 0; i < pool.length; i++) {
      if (usedIdx.has(i)) continue;
      const cand = pool[i];
      const overlapsOrTouches =
        Math.max(groupLow, cand.zoneLow) <= Math.min(groupHigh, cand.zoneHigh) + mergeTol;
      if (overlapsOrTouches) {
        usedIdx.add(i);
        members.push(cand);
        groupLow = Math.min(groupLow, cand.zoneLow);
        groupHigh = Math.max(groupHigh, cand.zoneHigh);
        expanded = true;
      }
    }
  }

  const nearEdge = isBuy ? groupLow : groupHigh;
  const farEdge = isBuy ? groupHigh : groupLow;
  const distNear = roundPips(Math.max(0, (isBuy ? nearEdge - refPrice : refPrice - nearEdge) / pip));
  const distFar = roundPips(Math.max(0, (isBuy ? farEdge - refPrice : refPrice - farEdge) / pip));
  const width = roundPips(Math.max(0, distFar - distNear));

  const tfOrder: LateralWallContext[] = ['M5', 'M15', 'H1'];
  const tfSet = new Set<LateralWallContext>(members.map((m) => m.timeframe));
  const confluentTfs = tfOrder.filter((t) => tfSet.has(t));

  const refs: string[] = [];
  const seenRefs = new Set<string>();
  let maxStrength: number | null = null;
  let totalRejections: number | null = null;
  let observedRejection: boolean | null = null;

  for (const m of members) {
    if (m.levelRef && !seenRefs.has(m.levelRef)) {
      seenRefs.add(m.levelRef);
      refs.push(m.levelRef);
    }
    if (m.strength != null) {
      maxStrength = maxStrength === null ? m.strength : Math.max(maxStrength, m.strength);
    }
    if (m.rejections != null) {
      totalRejections = (totalRejections ?? 0) + m.rejections;
    }
    if (m.observedRejection === true) observedRejection = true;
    else if (observedRejection === null && m.observedRejection === false) observedRejection = false;
  }

  return {
    wall_id: `${wallAhead.wallType}:${groupLow.toFixed(5)}-${groupHigh.toFixed(5)}`,
    role: wallAhead.role,
    wall_type: wallAhead.wallType,
    near_edge: nearEdge,
    far_edge: farEdge,
    zone_width_pips: width,
    dist_to_near_pips: distNear,
    dist_to_far_pips: distFar,
    break_buffer_pips: roundPips(breakBufferPips),
    required_break_distance_pips: roundPips(distFar + breakBufferPips),
    confluent_timeframes: confluentTfs,
    source_refs: refs,
    max_strength: maxStrength,
    total_rejections: totalRejections,
    observed_rejection: observedRejection,
  };
}

export function resolveLateralSecondWallCandidate(params: {
  direction: 'BUY' | 'SELL';
  wallGeometry: LateralGroupedWallGeometry;
  excludedOriginZone: [number, number];
  oppositeLimitZone?: [number, number] | null;
  opStruct: Rec | null;
  tacStruct: Rec | null;
  macroStruct: Rec | null;
  pip: number;
}): { available: boolean; levelRef: string | null } {
  const {
    direction,
    wallGeometry,
    excludedOriginZone,
    oppositeLimitZone,
    opStruct,
    tacStruct,
    macroStruct,
    pip,
  } = params;

  if (wallGeometry.role === 'MIDPOINT') {
    return { available: false, levelRef: null };
  }

  const isBuy = direction === 'BUY';
  const usedRefs = new Set(wallGeometry.source_refs);
  const candidates: Array<{ edge: number; ref: string | null }> = [];

  const checkRaw = (raw: unknown) => {
    const r = asRec(raw);
    if (!r) return;
    const status = asStr(r.status);
    if (status && status.toUpperCase() === 'BROKEN') return;
    const price = asNum(r.price);
    const zl = asNum(r.zone_low) ?? price;
    const zh = asNum(r.zone_high) ?? price;
    if (price === null || zl === null || zh === null) return;
    const zone: [number, number] = [Math.min(zl, zh), Math.max(zl, zh)];
    if (zonesOverlap(zone, excludedOriginZone)) return;
    if (oppositeLimitZone && zonesOverlap(zone, oppositeLimitZone)) return;
    const ref = asStr(r.source_level_ref) ?? asStr(r.level_ref) ?? asStr(r.obstacle_ref);
    if (ref && usedRefs.has(ref)) return;

    const nearEdge = isBuy ? zone[0] : zone[1];
    const beyondFirst = isBuy
      ? nearEdge > wallGeometry.far_edge + 0.05 * pip
      : nearEdge < wallGeometry.far_edge - 0.05 * pip;
    if (!beyondFirst) return;
    candidates.push({ edge: nearEdge, ref });
  };

  if (opStruct) {
    const listKey = isBuy ? 'operational_obstacles_above' : 'operational_obstacles_below';
    const lvKey = isBuy ? 'operational_resistance_levels' : 'operational_support_levels';
    const nearestKey = isBuy ? 'operational_nearest_structural_resistance' : 'operational_nearest_structural_support';
    for (const item of (Array.isArray(opStruct[listKey]) ? (opStruct[listKey] as unknown[]) : [])) checkRaw(item);
    for (const item of (Array.isArray(opStruct[lvKey]) ? (opStruct[lvKey] as unknown[]) : [])) checkRaw(item);
    checkRaw(opStruct[nearestKey]);
  }
  if (tacStruct) {
    const listKey = isBuy ? 'tactical_obstacles_above' : 'tactical_obstacles_below';
    const lvKey = isBuy ? 'tactical_resistance_levels' : 'tactical_support_levels';
    const nearestKey = isBuy ? 'tactical_nearest_structural_resistance' : 'tactical_nearest_structural_support';
    for (const item of (Array.isArray(tacStruct[listKey]) ? (tacStruct[listKey] as unknown[]) : [])) checkRaw(item);
    for (const item of (Array.isArray(tacStruct[lvKey]) ? (tacStruct[lvKey] as unknown[]) : [])) checkRaw(item);
    checkRaw(tacStruct[nearestKey]);
  }
  if (macroStruct) {
    const listKey = isBuy ? 'macro_obstacles_above' : 'macro_obstacles_below';
    const lvKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
    for (const item of (Array.isArray(macroStruct[listKey]) ? (macroStruct[listKey] as unknown[]) : [])) checkRaw(item);
    for (const item of (Array.isArray(macroStruct[lvKey]) ? (macroStruct[lvKey] as unknown[]) : [])) checkRaw(item);
  }

  if (candidates.length === 0) {
    return { available: false, levelRef: null };
  }
  candidates.sort((a, b) => (isBuy ? a.edge - b.edge : b.edge - a.edge));
  return { available: true, levelRef: candidates[0].ref };
}

export function deriveLateralWallSelectionDirective(params: {
  breakoutVerdict: LateralBreakoutVerdict;
  wallGeometry: Pick<LateralGroupedWallGeometry, 'role' | 'source_refs'>;
  secondWallAvailable: boolean;
  secondWallRef: string | null;
}): {
  pipeline_wall_selection: LateralPipelineWallSelection;
  second_wall_available: boolean;
  second_wall_ref: string | null;
  removed_wall_refs: string[];
} {
  const { breakoutVerdict, wallGeometry, secondWallAvailable, secondWallRef } = params;
  if (wallGeometry.role === 'MIDPOINT' || breakoutVerdict === 'NOT_AVAILABLE') {
    return {
      pipeline_wall_selection: 'NO_EXECUTABLE_WALL_AHEAD',
      second_wall_available: false,
      second_wall_ref: null,
      removed_wall_refs: [],
    };
  }
  if (breakoutVerdict === 'ROMPE') {
    const removed = [...wallGeometry.source_refs];
    if (secondWallAvailable) {
      return {
        pipeline_wall_selection: 'SECOND_WALL',
        second_wall_available: true,
        second_wall_ref: secondWallRef,
        removed_wall_refs: removed,
      };
    }
    return {
      pipeline_wall_selection: 'NO_SECOND_WALL_AFTER_BREAKOUT',
      second_wall_available: false,
      second_wall_ref: null,
      removed_wall_refs: removed,
    };
  }
  return {
    pipeline_wall_selection: 'FIRST_WALL',
    second_wall_available: secondWallAvailable,
    second_wall_ref: secondWallRef,
    removed_wall_refs: [],
  };
}

export function evaluateLateralExpansionBreakout(params: {
  cycleId: string;
  snapshotId: string;
  direction: 'BUY' | 'SELL';
  impulseSideRaw: unknown;
  remainingPotentialPipsRaw: number | null;
  wallGeometry: LateralGroupedWallGeometry;
  secondWallCandidate?: { available: boolean; levelRef: string | null };
  executionCosts?: LateralExecutionCostsInput;
  minSpacePips: number;
  postWallMinExpansionPips: number;
  entryForceScore: number | null;
  triggerEr: number | null;
  continuationCapacity: number | null;
  impulseExhausted: boolean;
  m5DirRelation: 'FAVOR' | 'CONTRA' | 'NEUTRAL';
  m5DirEr: number | null;
  fakeoutProb: number;
  liquidityTrapRisk: number;
}): LateralExpansionBreakoutEvaluation {
  const {
    cycleId,
    snapshotId,
    direction,
    impulseSideRaw,
    remainingPotentialPipsRaw,
    wallGeometry,
    secondWallCandidate,
    executionCosts,
    minSpacePips,
    postWallMinExpansionPips,
    entryForceScore,
    triggerEr,
    continuationCapacity,
    impulseExhausted,
    m5DirRelation,
    m5DirEr,
    fakeoutProb,
    liquidityTrapRisk,
  } = params;

  const expectedSide = direction === 'BUY' ? 'BULL' : 'BEAR';
  const sideNorm = normalizeTriggerSide(asStr(impulseSideRaw));
  let impulseValidity: LateralImpulseDirectionValidity;
  if (sideNorm === null) impulseValidity = 'NO_EVALUABLE_DATO_AUSENTE';
  else if (sideNorm === 'NEUTRAL') impulseValidity = 'NO_DIRECTIONAL_IMPULSE';
  else if (sideNorm === expectedSide) impulseValidity = 'ALINEADO';
  else impulseValidity = 'NO_EVALUABLE_IMPULSO_EN_TRANSICION';

  const spread = executionCosts ? asNum(executionCosts.spread_pips) : null;
  const comm = executionCosts ? asNum(executionCosts.commission_round_trip_pips) : null;
  const slip = executionCosts ? asNum(executionCosts.slippage_round_trip_pips) : null;
  const costsComplete =
    spread !== null && spread >= 0 &&
    comm !== null && comm >= 0 &&
    slip !== null && slip >= 0;
  const totalCost = costsComplete ? roundPips(spread! + comm! + slip!) : null;

  // Ruta A: espacio neto pre-muro (no exige ruptura)
  const grossPreWall = wallGeometry.dist_to_near_pips;
  const netPreWall = totalCost !== null ? roundPips(grossPreWall - totalCost) : null;
  const viableWithoutBreakout = netPreWall !== null ? netPreWall >= minSpacePips : null;

  // Ruta B: expansión futura direccional usando SOLO remaining_potential_pips (nunca projected_run_pips)
  const alignedRem =
    impulseValidity === 'ALINEADO' && remainingPotentialPipsRaw !== null
      ? roundPips(Math.max(0, remainingPotentialPipsRaw))
      : null;
  const grossPostWall =
    alignedRem !== null
      ? roundPips(alignedRem - wallGeometry.required_break_distance_pips)
      : null;
  const netPostWall =
    grossPostWall !== null && totalCost !== null
      ? roundPips(grossPostWall - totalCost)
      : null;
  const exceeds5p = netPostWall !== null ? netPostWall > postWallMinExpansionPips : null;

  const reasons: LateralBreakoutBlocker[] = [];
  if (impulseValidity === 'NO_EVALUABLE_IMPULSO_EN_TRANSICION') reasons.push('IMPULSE_DIRECTION_NOT_ALIGNED');
  else if (impulseValidity === 'NO_DIRECTIONAL_IMPULSE' || impulseValidity === 'NO_EVALUABLE_DATO_AUSENTE') {
    reasons.push('IMPULSE_DIRECTION_NOT_AVAILABLE');
  }
  if (!costsComplete) reasons.push('EXECUTION_COSTS_INCOMPLETE');
  if (remainingPotentialPipsRaw === null) reasons.push('REMAINING_POTENTIAL_UNAVAILABLE');
  if (impulseExhausted) reasons.push('IMPULSE_EXHAUSTION_DETECTED');
  if (m5DirRelation !== 'FAVOR') reasons.push('M5_DIR_NOT_ALIGNED_FOR_BREAKOUT');
  if (m5DirEr === null) reasons.push('M5_DIRECTION_PERSISTENCE_UNAVAILABLE');
  else if (m5DirEr < 0.25) reasons.push('LOW_EFFICIENCY_RATIO');
  if (entryForceScore === null) reasons.push('ENTRY_FORCE_UNAVAILABLE');
  else if (entryForceScore < 0.45) reasons.push('LOW_ENTRY_FORCE');
  if (triggerEr === null) reasons.push('TRIGGER_EFFICIENCY_UNAVAILABLE');
  else if (triggerEr < 0.30) reasons.push('LOW_EFFICIENCY_RATIO');
  if (continuationCapacity === null) reasons.push('CONTINUATION_CAPACITY_UNAVAILABLE');
  else if (continuationCapacity < 0.55) reasons.push('LOW_CONTINUATION_CAPACITY');
  if (fakeoutProb > 0.25 || liquidityTrapRisk >= 0.45) reasons.push('HIGH_FAKEOUT_OR_TRAP_RISK');

  let capability: LateralBreakoutCapacityState;
  let breakoutVerdict: LateralBreakoutVerdict;
  let k2Guidance: LateralExpansionBreakoutEvaluation['k2_tp_guidance'];

  if (wallGeometry.role === 'MIDPOINT') {
    capability = 'NO_EVALUABLE';
    breakoutVerdict = 'NOT_AVAILABLE';
    reasons.push('NO_STRUCTURAL_WALL_AHEAD');
    k2Guidance = 'ALLOW_TEST_UP_TO_MIDPOINT';
  } else if (impulseValidity !== 'ALINEADO' || alignedRem === null || totalCost === null || netPostWall === null) {
    capability = 'NO_EVALUABLE';
    breakoutVerdict = 'NOT_AVAILABLE';
    k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
  } else if (alignedRem <= wallGeometry.required_break_distance_pips || netPostWall <= 0) {
    capability = 'CAPACIDAD_INSUFICIENTE';
    breakoutVerdict = 'NO_ROMPE';
    reasons.push('POST_WALL_EXPANSION_INSUFFICIENT');
    k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
  } else {
    const cleanSupport =
      !impulseExhausted &&
      m5DirRelation === 'FAVOR' &&
      m5DirEr !== null && m5DirEr >= 0.25 &&
      entryForceScore !== null && entryForceScore >= 0.45 &&
      triggerEr !== null && triggerEr >= 0.30 &&
      continuationCapacity !== null && continuationCapacity >= 0.55 &&
      fakeoutProb <= 0.25 &&
      liquidityTrapRisk < 0.45;

    if (netPostWall > postWallMinExpansionPips && cleanSupport) {
      capability = 'CAPACIDAD_FAVORABLE';
      breakoutVerdict = 'ROMPE';
      k2Guidance = 'BREAKOUT_EXTENSION_PLAUSIBLE';
    } else {
      capability = 'CAPACIDAD_CONDICIONADA';
      breakoutVerdict = 'NO_ROMPE';
      if (netPostWall <= postWallMinExpansionPips) reasons.push('POST_WALL_EXPANSION_BELOW_MINIMUM');
      k2Guidance = 'CAP_TP_BEFORE_WALL_AHEAD';
    }
  }

  const wallDirective = deriveLateralWallSelectionDirective({
    breakoutVerdict,
    wallGeometry,
    secondWallAvailable: secondWallCandidate?.available === true,
    secondWallRef: secondWallCandidate?.levelRef ?? null,
  });

  return {
    cycle_id: cycleId,
    snapshot_id: snapshotId,
    breakout_verdict: breakoutVerdict,
    pipeline_wall_selection: wallDirective.pipeline_wall_selection,
    second_wall_available: wallDirective.second_wall_available,
    second_wall_ref: wallDirective.second_wall_ref,
    removed_wall_refs: wallDirective.removed_wall_refs,
    is_calibrated_probability: false,
    impulse_direction_validity: impulseValidity,
    wall_geometry: wallGeometry,
    execution_costs: {
      status: costsComplete ? 'COMPLETE' : 'NO_EVALUABLE_SIN_COSTOS',
      total_cost_pips: totalCost,
      spread_pips: spread,
      commission_round_trip_pips: comm,
      slippage_round_trip_pips: slip,
    },
    pre_wall_opportunity: {
      gross_space_pips: grossPreWall,
      net_space_pips: netPreWall,
      viable_without_breakout: viableWithoutBreakout,
    },
    projected_post_wall_expansion: {
      remaining_potential_pips_raw: remainingPotentialPipsRaw,
      remaining_potential_pips_aligned: alignedRem,
      gross_post_wall_pips: grossPostWall,
      net_post_wall_pips: netPostWall,
      exceeds_5p_post_wall: exceeds5p,
    },
    breakout_capability: capability,
    capability_reasons: [...new Set(reasons)],
    k2_tp_guidance: k2Guidance,
    orderflow_quality_note: 'BROKER_TICK_VOLUME_AUXILIARY_ONLY',
    breakout_monitoring_state: 'APROXIMACION',
    continuation_assessment: {
      reached_near_edge: false,
      entered_zone: false,
      cleared_far_edge_with_buffer: false,
      acceptance_closes_beyond: 0,
      retest_observed: false,
      max_post_wall_pips: 0,
      failed_after_clear: false,
      rejected_without_clear: false,
      attempt_count: 0,
      rejected_attempt_count: 0,
      failed_after_clear_count: 0,
      latest_attempt_state: 'SIN_INTENTO',
      retest_confirmed: false,
      current_acceptance_streak: 0,
    },
  };
}

export function evaluateLateralPostEntryPhaseB(
  input: LateralPostEntryPhaseBInput,
): LateralPostEntryPhaseBReport {
  const pip = input.pip_size && input.pip_size > 0 ? input.pip_size : 0.0001;
  const isBuy = input.direction === 'BUY';
  const closes = input.subsequent_closes.filter((c) => typeof c === 'number' && Number.isFinite(c));

  const calcHorizon = (horizon: number): { mfe: number | null; mae: number | null } => {
    if (closes.length === 0) return { mfe: null, mae: null };
    const slice = closes.slice(0, horizon);
    let maxFav = 0;
    let maxAdv = 0;
    for (const p of slice) {
      const fav = (isBuy ? p - input.reference_price : input.reference_price - p) / pip;
      const adv = (isBuy ? input.reference_price - p : p - input.reference_price) / pip;
      if (fav > maxFav) maxFav = fav;
      if (adv > maxAdv) maxAdv = adv;
    }
    return { mfe: roundPips(maxFav), mae: roundPips(maxAdv) };
  };

  const h6 = calcHorizon(6);
  const h12 = calcHorizon(12);
  let reachedMidpoint = false;
  let localInvalidated = false;

  const wall = input.wall_geometry as
    | Pick<LateralGroupedWallGeometry, 'near_edge' | 'far_edge' | 'break_buffer_pips'>
    | undefined;
  const geometryValid =
    wall !== undefined &&
    Number.isFinite(wall.near_edge) && wall.near_edge > 0 &&
    Number.isFinite(wall.far_edge) && wall.far_edge > 0 &&
    Number.isFinite(wall.break_buffer_pips) && wall.break_buffer_pips >= 0 &&
    (isBuy ? wall.far_edge >= wall.near_edge : wall.far_edge <= wall.near_edge);

  const acceptReqRaw = input.acceptance_closes_required ?? 2;
  const acceptReq = Number.isFinite(acceptReqRaw) ? Math.max(1, Math.floor(acceptReqRaw)) : 2;
  const postWallMinRaw = input.post_wall_min_expansion_pips ?? 5.0;
  const postWallMinPips = Number.isFinite(postWallMinRaw) && postWallMinRaw >= 0 ? postWallMinRaw : 5.0;
  const hasRealCost =
    typeof input.total_cost_pips === 'number' &&
    Number.isFinite(input.total_cost_pips) &&
    input.total_cost_pips >= 0;
  const costDeduction = hasRealCost ? input.total_cost_pips! : 0;

  let reachedNearEdge = false;
  let enteredZone = false;
  let clearedFarEdge = false;
  let acceptanceClosesBeyond = 0;
  let currentStreakBeyond = 0;
  let retestObserved = false;
  let retestConfirmed = false;
  let maxPostWallPips = 0;
  let failedAfterClearCount = 0;
  let rejectedWithoutClearCount = 0;
  let phase: 'IDLE' | 'PRE_CLEAR' | 'CLEARED' = 'IDLE';
  let latestAttemptState: LateralBreakoutAttemptState = 'SIN_INTENTO';
  let attemptCount = 0;
  let continuityAchieved = false;

  for (const p of closes) {
    if (isBuy) {
      if (p < input.invalidation_price) localInvalidated = true;
      if (p >= input.midpoint) reachedMidpoint = true;
    } else {
      if (p > input.invalidation_price) localInvalidated = true;
      if (p <= input.midpoint) reachedMidpoint = true;
    }
    if (!geometryValid || !wall) continue;

    const near = wall.near_edge;
    const far = wall.far_edge;
    const bufferPrice = wall.break_buffer_pips * pip;
    const touchedNear = isBuy ? p >= near : p <= near;
    const inWallZone = isBuy ? p > near && p <= far : p < near && p >= far;
    const beyondFarWithBuffer = isBuy ? p > far + bufferPrice : p < far - bufferPrice;
    const inRetestBandOutsideZone = isBuy
      ? p >= far && p <= far + bufferPrice
      : p <= far && p >= far - bufferPrice;
    const reenteredWallZone = isBuy ? p < far : p > far;

    if (touchedNear) reachedNearEdge = true;
    if (inWallZone) enteredZone = true;

    if (phase === 'IDLE') {
      if (inWallZone) {
        attemptCount += 1;
        continuityAchieved = false;
        phase = 'PRE_CLEAR';
        latestAttemptState = 'INTENTO_EN_ZONA';
      } else if (beyondFarWithBuffer) {
        attemptCount += 1;
        continuityAchieved = false;
        phase = 'CLEARED';
        clearedFarEdge = true;
        currentStreakBeyond = 1;
        acceptanceClosesBeyond = 1;
        const clearPostPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (clearPostPips > maxPostWallPips) maxPostWallPips = clearPostPips;
        latestAttemptState = acceptReq <= 1 ? 'ACEPTADA' : 'ZONA_SUPERADA';
      }
    } else if (phase === 'PRE_CLEAR') {
      if (beyondFarWithBuffer) {
        phase = 'CLEARED';
        clearedFarEdge = true;
        currentStreakBeyond = 1;
        acceptanceClosesBeyond = 1;
        const clearPostPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (clearPostPips > maxPostWallPips) maxPostWallPips = clearPostPips;
        latestAttemptState = acceptReq <= 1 ? 'ACEPTADA' : 'ZONA_SUPERADA';
      } else if ((touchedNear || enteredZone) && !inWallZone && (isBuy ? p < near : p > near)) {
        rejectedWithoutClearCount += 1;
        latestAttemptState = 'RECHAZADA_ANTES_DE_SUPERAR';
        phase = 'IDLE';
      } else {
        latestAttemptState = 'INTENTO_EN_ZONA';
      }
    } else {
      if (beyondFarWithBuffer) {
        currentStreakBeyond += 1;
        acceptanceClosesBeyond = currentStreakBeyond;
        if (latestAttemptState === 'RETEST_PENDIENTE') {
          retestConfirmed = true;
          latestAttemptState = 'RETEST_CONFIRMADO';
        }
        if (currentStreakBeyond >= acceptReq) {
          latestAttemptState = continuityAchieved ? 'CONTINUIDAD_POSTERIOR' : 'ACEPTADA';
        }

        const postPips = (isBuy ? (p - far) : (far - p)) / pip - costDeduction;
        if (postPips > maxPostWallPips) maxPostWallPips = postPips;

        if (
          !continuityAchieved &&
          latestAttemptState === 'ACEPTADA' &&
          currentStreakBeyond > acceptReq &&
          postPips > postWallMinPips &&
          hasRealCost
        ) {
          continuityAchieved = true;
          latestAttemptState = 'CONTINUIDAD_POSTERIOR';
        }
      } else if (inRetestBandOutsideZone) {
        retestObserved = true;
        currentStreakBeyond = 0;
        acceptanceClosesBeyond = 0;
        latestAttemptState = 'RETEST_PENDIENTE';
      } else if (reenteredWallZone) {
        failedAfterClearCount += 1;
        currentStreakBeyond = 0;
        acceptanceClosesBeyond = 0;
        latestAttemptState = 'FALLIDA_DESPUES_DE_SUPERAR';
        phase = 'IDLE';
      }
    }
  }

  const latestFailedAfterClear = latestAttemptState === 'FALLIDA_DESPUES_DE_SUPERAR';
  const latestRejectedWithoutClear = latestAttemptState === 'RECHAZADA_ANTES_DE_SUPERAR';
  let monitoringState: LateralBreakoutMonitoringState = 'NO_EVALUABLE_SIN_GEOMETRIA';

  if (geometryValid) {
    if (latestFailedAfterClear) monitoringState = 'RUPTURA_FALLIDA';
    else if (continuityAchieved || latestAttemptState === 'CONTINUIDAD_POSTERIOR') monitoringState = 'CONTINUIDAD_POSTERIOR';
    else if (latestAttemptState === 'ACEPTADA') monitoringState = 'RUPTURA_ACEPTADA';
    else if (latestAttemptState === 'RETEST_PENDIENTE') monitoringState = 'RETEST_PENDIENTE';
    else if (latestAttemptState === 'RETEST_CONFIRMADO') monitoringState = 'RETEST_CONFIRMADO';
    else if (latestAttemptState === 'ZONA_SUPERADA') monitoringState = 'ZONA_SUPERADA';
    else if (latestRejectedWithoutClear) monitoringState = 'INTENTO_RECHAZADO';
    else if (latestAttemptState === 'INTENTO_EN_ZONA') monitoringState = 'INTENTO_DE_RUPTURA';
    else if (reachedNearEdge) monitoringState = 'PRUEBA_DE_ZONA';
    else monitoringState = 'APROXIMACION';
  }

  const macroBroken = input.macro_regime_state === 'REGIMEN_TENDENCIAL';
  let resolution: LateralPostEntryPhaseBReport['resolution'] = 'EN_CURSO';
  if (macroBroken) resolution = 'SALIDA_MACRO_CANAL';
  else if (localInvalidated) resolution = 'RECHAZO_INVALIDADO';
  else if (!geometryValid) resolution = 'NO_EVALUABLE_GEOMETRIA';
  else if (latestFailedAfterClear) resolution = 'RUPTURA_FALLIDA';
  else if (
    latestAttemptState === 'ACEPTADA' ||
    latestAttemptState === 'CONTINUIDAD_POSTERIOR'
  ) {
    resolution = 'MURO_SUPERADO';
  }

  const wallZoneCleared = geometryValid && clearedFarEdge;

  return {
    cycle_id: input.cycle_id,
    direction: input.direction,
    reference_price: input.reference_price,
    entry_snapshot_id: input.entry_snapshot_id,
    bars_observed_after_entry: closes.length,
    measurement_basis: 'CLOSE_ONLY',
    mfe_6_pips: h6.mfe,
    mae_6_pips: h6.mae,
    mfe_12_pips: h12.mfe,
    mae_12_pips: h12.mae,
    wall_zone_cleared: wallZoneCleared,
    reached_midpoint: reachedMidpoint,
    m5_dir_aligned_later: Boolean(input.m5_dir_aligned_later),
    local_invalidated: localInvalidated,
    macro_channel_broken: macroBroken,
    post_wall_cost_basis: hasRealCost ? 'NET_WITH_COSTS' : 'GROSS_NO_COSTS',
    breakout_monitoring_state: monitoringState,
    continuation_assessment: {
      reached_near_edge: reachedNearEdge,
      entered_zone: enteredZone,
      cleared_far_edge_with_buffer: wallZoneCleared,
      acceptance_closes_beyond: acceptanceClosesBeyond,
      retest_observed: retestObserved,
      max_post_wall_pips: roundPips(maxPostWallPips),
      failed_after_clear: failedAfterClearCount > 0,
      rejected_without_clear: rejectedWithoutClearCount > 0,
      attempt_count: attemptCount,
      rejected_attempt_count: rejectedWithoutClearCount,
      failed_after_clear_count: failedAfterClearCount,
      latest_attempt_state: latestAttemptState,
      retest_confirmed: retestConfirmed,
      current_acceptance_streak: currentStreakBeyond,
    },
    resolution,
  };
}
