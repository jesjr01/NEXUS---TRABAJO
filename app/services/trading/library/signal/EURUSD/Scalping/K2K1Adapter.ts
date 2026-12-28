/**
 * K2K1Adapter.ts — Puente entre K1 (5 estrategias + N-GEO-01..04) y K2AdaptiveEngine v3.
 * Toma el muro soberano seleccionado por N-GEO-05 (`selectedWall`) y las salidas
 * efectivas de N-GEO-01..04, sin volver a buscar muros en Structure.
 */
import type {
  K2AdaptiveInput,
  K2ExecutionCosts,
  K2ProbabilityModel,
  K2WallInteraction,
  K2NeuronBundle,
  K2K1Candidate,
} from './K2AdaptiveEngine';
import type { NGeo05FirstWall } from './Neurons/NGeo05RuptureNeuron';

export interface C5PathLike {
  sl_structural_pips?: unknown;
  tp1_micro_scalp_pips?: unknown;
  tp2_standard_scalp_pips?: unknown;
  tp3_expansion_scalp_pips?: unknown;
}

export interface C5K2SourceLike {
  structure?: {
    bullish_path?: C5PathLike | null;
    bearish_path?: C5PathLike | null;
    min_sl_allowed_pips?: unknown;
  } | null;
  trend?: {
    operational_m5?: {
      current_price?: unknown;
    } | null;
  } | null;
  c1_payload?: {
    atr_pips?: unknown;
    spread_pips?: unknown;
    market_regime?: unknown;
    min_sl_allowed_pips?: unknown;
  } | null;
  current_price?: unknown;
  price_data?: { close?: unknown } | null;
}

export interface K2AdapterOptions {
  commissionRoundTripPips: number;
  slippageRoundTripPips: number;
  spreadEmbeddedInTargetDistances: boolean;
  spreadEmbeddedInStopDistances: boolean;
  spreadEmbeddedInWallDistance: boolean;
  horizonBars: number;
  selectedWall?: NGeo05FirstWall | null;
  wallInteraction?: K2WallInteraction | null;
  priceReference?: { entryReferencePrice: number; directionalWallPrice: number; pipSize: number } | null;
  model?: K2ProbabilityModel | null;
}

export type K2AdapterResult =
  | { ok: true; input: K2AdaptiveInput }
  | { ok: false; reason: string; details: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function getRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function getNeuronBundle(value: unknown): K2NeuronBundle | null {
  const r = getRecord(value);
  if (!r) return null;
  const required = ['N_GEO_01', 'N_GEO_02', 'N_GEO_03', 'N_GEO_04'];
  for (const key of required) {
    if (!getRecord(r[key])) return null;
  }
  return r as unknown as K2NeuronBundle;
}

function flattenFeatureValue(
  prefix: string,
  value: unknown,
  result: Record<string, string | number | boolean | null>,
  depth = 0,
): void {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
    result[prefix] = value;
    return;
  }
  if (depth >= 3) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean' || item === null) {
        result[`${prefix}[${index}]`] = item;
      } else if (isRecord(item)) {
        for (const [key, nested] of Object.entries(item)) {
          flattenFeatureValue(`${prefix}[${index}].${key}`, nested, result, depth + 1);
        }
      }
    });
    return;
  }
  if (isRecord(value)) {
    for (const [key, nested] of Object.entries(value)) {
      flattenFeatureValue(`${prefix}.${key}`, nested, result, depth + 1);
    }
  }
}

function toFeatures(neurons: Record<string, unknown>): Record<string, string | number | boolean | null> {
  const result: Record<string, string | number | boolean | null> = {};
  const names = [
    '01_trend_continua', '02_reversion', '03_pullback', '04_rebote', '05_ruptura',
    'L01_defensa_limite', 'L02_recorrido_interior',
    'N_GEO_01', 'N_GEO_02', 'N_GEO_03', 'N_GEO_04',
  ];
  for (const name of names) {
    const neuron = getRecord(neurons[name]);
    if (!neuron) continue;
    flattenFeatureValue(`${name}.value`, neuron.value, result);
    flattenFeatureValue(`${name}.metadata`, neuron.metadata ?? null, result);
    if (typeof neuron.interpretation === 'string') {
      result[`${name}.interpretation`] = neuron.interpretation;
    }
  }
  return result;
}

function deriveConservativeWallInteraction(neurons: K2NeuronBundle): K2WallInteraction {
  const eqhState = neurons.N_EQH_01?.value;
  if (eqhState === 'EQH_BROKEN_VALIDO' || eqhState === 'EQL_BROKEN_VALIDO') {
    return { state: 'BROKEN_UNCONFIRMED' };
  }
  return { state: 'UNKNOWN' };
}

export function adaptK1RadarResultToK2Input(
  k1Result: unknown,
  c5: C5K2SourceLike,
  options: K2AdapterOptions,
): K2AdapterResult {
  const errors: string[] = [];
  const k1 = getRecord(k1Result);
  if (!k1) return { ok: false, reason: 'K1_RESULT_INVALID', details: ['K1_RESULT_NOT_OBJECT'] };
  if (k1.status !== 'CANDIDATE') errors.push(`K1_STATUS_NOT_CANDIDATE_${String(k1.status)}`);

  const candidateRaw = getRecord(k1.candidate);
  if (!candidateRaw) errors.push('K1_CANDIDATE_MISSING');
  const neuronsRaw = getRecord(k1.report)?.neurons;
  const neurons = getNeuronBundle(neuronsRaw);
  if (!neurons) errors.push('K1_REPORT_NEURON_SNAPSHOT_MISSING_OR_GEO_INCOMPLETE');

  const direction = candidateRaw?.direction;
  const phase = candidateRaw?.phase;
  const mechanism = candidateRaw?.mechanism;
  const score = candidateRaw?.score;
  if (direction !== 'BUY' && direction !== 'SELL') errors.push('K1_DIRECTION_INVALID');
  if (k1.proposedAction !== direction) errors.push('K1_PROPOSED_ACTION_AND_CANDIDATE_DIRECTION_MISMATCH');
  if (phase !== 'CONTINUATION' && phase !== 'INITIATION') errors.push('K1_PHASE_INVALID');
  if (!['DIRECT', 'PULLBACK', 'REBOUND', 'STRUCTURAL_TRANSITION'].includes(String(mechanism))) errors.push('K1_MECHANISM_INVALID');
  if (!isFiniteNumber(score) || score < 0 || score > 100) errors.push('K1_SCORE_INVALID');

  const structure = c5?.structure;
  const c1 = c5?.c1_payload;
  if (!structure || !c1) errors.push('C5_STRUCTURE_OR_C1_PAYLOAD_MISSING');
  const isBuy = direction === 'BUY';
  const legacyPath = isBuy ? structure?.bullish_path : structure?.bearish_path;

  const selectedWall = options?.selectedWall ?? null;
  if (!selectedWall) {
    return {
      ok: false,
      reason: 'NO_EXECUTABLE_WALL_AHEAD',
      details: ['N_GEO_05_NO_SELECTED_WALL'],
    };
  }

  const geo01Meta = getRecord(neurons?.N_GEO_01?.metadata);
  const geo03Meta = getRecord(neurons?.N_GEO_03?.metadata);
  const geo04Meta = getRecord(neurons?.N_GEO_04?.metadata);

  const atrPips = c1?.atr_pips;
  const spreadPips = c1?.spread_pips;
  if (!isFiniteNumber(atrPips) || atrPips <= 0) errors.push('C1_ATR_PIPS_INVALID');
  if (!isFiniteNumber(spreadPips) || spreadPips < 0) errors.push('C1_SPREAD_PIPS_INVALID');

  const slStructuralPips = isFiniteNumber(geo04Meta?.sl_structural_pips) && geo04Meta.sl_structural_pips > 0
    ? geo04Meta.sl_structural_pips
    : (isFiniteNumber(legacyPath?.sl_structural_pips) && legacyPath.sl_structural_pips > 0 ? legacyPath.sl_structural_pips : null);
  if (slStructuralPips === null) errors.push('C5_STRUCTURAL_SL_INVALID');

  const rawMinSl = isFiniteNumber(c1?.min_sl_allowed_pips) && c1.min_sl_allowed_pips > 0
    ? c1.min_sl_allowed_pips
    : (isFiniteNumber(structure?.min_sl_allowed_pips) && structure.min_sl_allowed_pips > 0 ? structure.min_sl_allowed_pips : null);

  // Distancia soberana tomada exclusivamente desde selectedWall / N-GEO-01 (sin buscar muros en Structure).
  const expectedWallType = isBuy ? 'RESISTANCE' : 'SUPPORT';
  if (selectedWall.wall_type !== expectedWallType) {
    errors.push('SELECTED_WALL_DIRECTION_MISMATCH');
  }
  const geo01Gross = isFiniteNumber(geo01Meta?.distance_to_wall_gross_pips) && geo01Meta.distance_to_wall_gross_pips >= 0
    ? geo01Meta.distance_to_wall_gross_pips
    : null;
  const wallDirectGross = isFiniteNumber(selectedWall.distance_to_zone_pips) && selectedWall.distance_to_zone_pips >= 0
    ? selectedWall.distance_to_zone_pips
    : null;
  const resolvedWallGrossPips = geo01Gross ?? wallDirectGross;
  if (resolvedWallGrossPips === null) {
    errors.push(isBuy ? 'SELECTED_RESISTANCE_DISTANCE_INVALID' : 'SELECTED_SUPPORT_DISTANCE_INVALID');
  }

  // Targets: N-GEO-03
  const tp1 = isFiniteNumber(geo03Meta?.tp1_pips) && geo03Meta.tp1_pips > 0
    ? geo03Meta.tp1_pips
    : (isFiniteNumber(legacyPath?.tp1_micro_scalp_pips) && legacyPath.tp1_micro_scalp_pips > 0 ? legacyPath.tp1_micro_scalp_pips : null);
  const tp2 = isFiniteNumber(geo03Meta?.tp2_pips) && geo03Meta.tp2_pips > 0
    ? geo03Meta.tp2_pips
    : (isFiniteNumber(legacyPath?.tp2_standard_scalp_pips) && legacyPath.tp2_standard_scalp_pips > 0 ? legacyPath.tp2_standard_scalp_pips : null);
  const tp3 = isFiniteNumber(geo03Meta?.tp3_pips) && geo03Meta.tp3_pips > 0
    ? geo03Meta.tp3_pips
    : (isFiniteNumber(legacyPath?.tp3_expansion_scalp_pips) && legacyPath.tp3_expansion_scalp_pips > 0 ? legacyPath.tp3_expansion_scalp_pips : null);

  if (tp1 === null) errors.push('C5_TP1_INVALID');

  if (!options || !isFiniteNumber(options.commissionRoundTripPips) || options.commissionRoundTripPips < 0) errors.push('ROUND_TRIP_COMMISSION_INVALID');
  if (!options || !isFiniteNumber(options.slippageRoundTripPips) || options.slippageRoundTripPips < 0) errors.push('ROUND_TRIP_SLIPPAGE_INVALID');
  if (!Number.isInteger(options?.horizonBars) || options.horizonBars <= 0) errors.push('MODEL_HORIZON_INVALID');
  for (const flag of [
    options?.spreadEmbeddedInTargetDistances,
    options?.spreadEmbeddedInStopDistances,
    options?.spreadEmbeddedInWallDistance,
  ]) {
    if (typeof flag !== 'boolean') errors.push('SPREAD_BASIS_FLAG_MISSING');
  }

  if (errors.length) return { ok: false, reason: 'K1_TO_K2_ADAPTER_VALIDATION_FAILED', details: errors };

  const targets: Array<{ id: 'TP1' | 'TP2' | 'TP3'; distancePips: number }> = [
    { id: 'TP1', distancePips: tp1! },
  ];
  if (tp2 !== null) targets.push({ id: 'TP2', distancePips: tp2 });
  if (tp3 !== null) targets.push({ id: 'TP3', distancePips: tp3 });

  const currentPrice = isFiniteNumber(c5.current_price) && c5.current_price > 0
    ? c5.current_price
    : (isFiniteNumber(c5.trend?.operational_m5?.current_price) && c5.trend!.operational_m5!.current_price > 0
      ? c5.trend!.operational_m5!.current_price
      : (isFiniteNumber(c5.price_data?.close) && c5.price_data!.close > 0 ? c5.price_data!.close : null));

  const wallEdgePrice = isBuy ? selectedWall.zone_low : selectedWall.zone_high;
  const autoPriceReference = (!options.priceReference && currentPrice !== null && isFiniteNumber(wallEdgePrice) && wallEdgePrice > 0 && (isBuy ? wallEdgePrice > currentPrice : wallEdgePrice < currentPrice))
    ? { entryReferencePrice: currentPrice, directionalWallPrice: wallEdgePrice, pipSize: 0.0001 }
    : null;

  const candidate: K2K1Candidate = {
    status: 'CANDIDATE',
    direction: direction as 'BUY' | 'SELL',
    phase: phase as 'CONTINUATION' | 'INITIATION',
    mechanism: mechanism as 'DIRECT' | 'PULLBACK' | 'REBOUND' | 'STRUCTURAL_TRANSITION',
    score: score as number,
  };

  const neuronBundle = neurons as K2NeuronBundle;
  const costs: K2ExecutionCosts = {
    spreadPips: spreadPips as number,
    commissionRoundTripPips: options.commissionRoundTripPips,
    slippageRoundTripPips: options.slippageRoundTripPips,
    spreadEmbeddedInTargetDistances: options.spreadEmbeddedInTargetDistances,
    spreadEmbeddedInStopDistances: options.spreadEmbeddedInStopDistances,
    spreadEmbeddedInWallDistance: options.spreadEmbeddedInWallDistance,
  };

  const input: K2AdaptiveInput = {
    candidate,
    market: {
      atrPips: atrPips as number,
      costs,
      marketRegime: typeof c1?.market_regime === 'string' ? c1.market_regime : null,
      horizonBars: options.horizonBars,
    },
    structure: {
      slStructuralPips: slStructuralPips!,
      minSlAllowedPips: rawMinSl,
      nearestResistancePips: isBuy ? resolvedWallGrossPips : null,
      nearestSupportPips: !isBuy ? resolvedWallGrossPips : null,
      wallUnboundedInRange: false,
      selectedWallRef: selectedWall.wall_ref,
      priceReference: options.priceReference ?? autoPriceReference,
      targets,
    },
    neurons: neuronBundle,
    wallInteraction: options.wallInteraction ?? deriveConservativeWallInteraction(neuronBundle),
    model: options.model ?? null,
    neuronFeatures: toFeatures(neuronsRaw as Record<string, unknown>),
  };
  return { ok: true, input };
}
