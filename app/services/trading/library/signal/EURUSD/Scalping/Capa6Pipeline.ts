/**
 * Capa6Pipeline.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — PIPELINE ORQUESTADOR (EL CABLE DEL CEREBRO)
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   Orquestar el flujo completo de Capa 6:
 *     1. Recibir Capa5Output (consolidado de M1-M4 + C1)
 *     2. Ejecutar las 16 neuronas vía SistemaNerviosoCapa6
 *     3. Filtrar 14 para K1 y ejecutar K1 (dirección y juicio de conveniencia)
 *     4. Si K1 emite BUY/SELL → filtrar 4 GEO para K2 y ejecutar K2 (geometría)
 *     5. Emitir Capa6TechnicalDecision + PipelineTrail unificado
 *
 * REGLAS:
 *   ✅ Orden estricto: colector → K1 → (si BUY/SELL) → K2
 *   ✅ Aislamiento: si una neurona falla, las demás siguen
 *   ✅ Short-circuit: si K1 HOLD → NO se ejecuta K2
 *   ✅ Fail-closed: si Capa5Output inválido → reject inmediato
 *   ✅ Trail unificado: K1 y K2 se combinan en PipelineTrail con expediente completo
 *   ❌ NO escribe en Caja Negra (eso lo hace el wrapper)
 *   ❌ NO calcula nada (delega en K1 y K2)
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type {
  Capa5Output,
  Capa6Result,
  Capa6TechnicalDecision,
} from './types/Capa6Contracts';
import type { CalibratedTPProbabilityModel } from './types/Capa6Model';
import type { NeuronResponse } from './types/NeuronResponse';
import type { K1Output } from './types/K1Types';
import type { K2Output } from './types/K2Types';
import type {
  PipelineTrail,
  PipelineStatus,
  PipelineNeuronError,
  PipelineNeuronSummary,
  NGeo05PipelineAudit,
} from './types/PipelineTrail';
import type { NGeo05FirstWall, NGeo05Output } from './Neurons/NGeo05RuptureNeuron';

import { SistemaNerviosoCapa6 } from './SistemaNerviosoCapa6';
import { K1_MasaEncefalica } from './K1_MasaEncefalica';
import { K2AdaptiveEngine } from './K2AdaptiveEngine';
import { adaptK1RadarResultToK2Input } from './K2K1Adapter';
import {
  gobiernoRegimenCapa6,
  resolverFamiliaDeNeurona,
} from './GobiernoRegimenCapa6';

// ═══════════════════════════════════════════════════════════════════════════════
// TIPOS DE ENTRADA / SALIDA
// ═══════════════════════════════════════════════════════════════════════════════

export interface Capa6PipelineInput {
  c5: Capa5Output | null | undefined;
  model: CalibratedTPProbabilityModel | null | undefined;
  traceId: string;
}

export interface Capa6PipelineOutput {
  decision: Capa6Result;
  trail: PipelineTrail;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function validateC5(c5: Capa5Output | null | undefined): { ok: boolean; reason: string } {
  if (!c5 || typeof c5 !== 'object') return { ok: false, reason: 'c5 null o no es objeto' };
  if (!c5.structure || typeof c5.structure !== 'object') return { ok: false, reason: 'c5.structure ausente' };
  if (!c5.trend || typeof c5.trend !== 'object') return { ok: false, reason: 'c5.trend ausente' };
  if (!c5.pullback_trend || typeof c5.pullback_trend !== 'object') return { ok: false, reason: 'c5.pullback_trend ausente' };
  if (!c5.reversion || typeof c5.reversion !== 'object') return { ok: false, reason: 'c5.reversion ausente' };
  if (!c5.trigger || typeof c5.trigger !== 'object') return { ok: false, reason: 'c5.trigger ausente' };
  if (!c5.risk || typeof c5.risk !== 'object') return { ok: false, reason: 'c5.risk ausente' };
  if (!c5.c1_payload || typeof c5.c1_payload !== 'object') return { ok: false, reason: 'c5.c1_payload ausente' };
  return { ok: true, reason: '' };
}

function summarizeNeurons(neuronas: NeuronResponse[]): PipelineNeuronSummary[] {
  return neuronas.map(n => ({
    id: n.questionId,
    interpretation: n.interpretation,
    value: n.value,
    confidence: n.confidence,
    implications: n.implications,
    ...(n.nullReason !== undefined ? { nullReason: n.nullReason } : {}),
    ...(n.metadata !== undefined ? { metadata: n.metadata } : {}),
  }));
}

function toClusterLevelFromNGeo05Wall(wall: NGeo05FirstWall): Record<string, any> {
  return {
    level_ref: wall.wall_ref,
    timeframe: wall.primary_timeframe,
    type: wall.wall_type,
    price: (wall.zone_low + wall.zone_high) / 2,
    zone_low: wall.zone_low,
    zone_high: wall.zone_high,
    strength: wall.strength,
    strength_basis: wall.strength_basis,
    strength_quality: wall.strength_quality,
    strength_class: wall.native_strength_class,
    strength_class_basis: wall.strength_class_basis,
    status: 'TESTED',
    active_barrier: true,
    distance_pips: wall.distance_to_zone_pips,
    distance_from_current_price_pips: wall.distance_to_zone_pips,
  };
}

/**
 * Construye una copia inmutable de c5.structure tomando directamente el muro
 * seleccionado desde N-GEO-05 (first_wall si NO_ROMPE, next_wall si ROMPE),
 * sin buscar otros muros en Structure.
 */
function buildSelectedWallCapa5(
  c5: Capa5Output,
  side: 'BUY' | 'SELL',
  selectedWall: NGeo05FirstWall
): Capa5Output {
  const struct = c5.structure as Record<string, any>;
  if (!struct || typeof struct !== 'object') {
    return c5;
  }

  const isBuy = side === 'BUY';
  const opKey = isBuy ? 'operational_resistance_levels' : 'operational_support_levels';
  const tacKey = isBuy ? 'tactical_resistance_levels' : 'tactical_support_levels';
  const macKey = isBuy ? 'macro_resistance_levels' : 'macro_support_levels';
  const expectedType = isBuy ? 'RESISTANCE' : 'SUPPORT';
  const tf = selectedWall.primary_timeframe;

  const findExisting = (list: unknown): Record<string, any> | null => {
    if (!Array.isArray(list)) return null;
    const found = list.find((l: any) => l && l.level_ref === selectedWall.wall_ref);
    return found && typeof found === 'object' ? found : null;
  };

  const levelObj =
    (tf === 'M5' ? findExisting(struct.operational?.[opKey]) : null) ??
    (tf === 'M15' ? findExisting(struct.tactical?.[tacKey]) : null) ??
    (tf === 'H1' ? findExisting(struct.macro?.[macKey]) : null) ??
    toClusterLevelFromNGeo05Wall(selectedWall);

  const nextStructure: Record<string, any> = { ...struct };
  if (struct.operational) {
    nextStructure.operational = {
      ...struct.operational,
      [opKey]: tf === 'M5' ? [levelObj] : [],
    };
  }
  if (struct.tactical) {
    nextStructure.tactical = {
      ...struct.tactical,
      [tacKey]: tf === 'M15' ? [levelObj] : [],
    };
  }
  if (struct.macro) {
    nextStructure.macro = {
      ...struct.macro,
      [macKey]: tf === 'H1' ? [levelObj] : [],
    };
  }
  if (Array.isArray(struct.tagged_levels)) {
    nextStructure.tagged_levels = [
      ...struct.tagged_levels.filter((l: any) => !l || l.type !== expectedType),
      levelObj,
    ];
  }

  return { ...c5, structure: nextStructure };
}

function emptyTrail(
  traceId: string,
  start: number,
  finalStatus: PipelineStatus,
  rejectCode: string,
  rejectDetail: string,
  neuronErrors: PipelineNeuronError[] = [],
): PipelineTrail {
  return {
    traceId,
    timestamp: start,
    finalStatus,
    neuronsExecuted: 0,
    neuronErrors,
    neuronas: [],
    k1Output: null,
    k2Output: null,
    rejectCode,
    rejectDetail,
    durationMs: Date.now() - start,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE ORQUESTADOR
// ═══════════════════════════════════════════════════════════════════════════════

export class Capa6Pipeline {

  public static run(input: Capa6PipelineInput): Capa6PipelineOutput {
    const start = Date.now();
    const { c5, model, traceId } = input;

    // ── PASO 0: Validar Capa5Output (fail-closed) ────────────────────
    const validation = validateC5(c5);
    if (!validation.ok) {
      const trail = emptyTrail(traceId, start, 'INPUT_INVALID', 'INPUT_INVALID', validation.reason);
      return { decision: null, trail };
    }

    const validC5 = c5 as Capa5Output;
    const neuronErrors: PipelineNeuronError[] = [];

    // ── PASO 0B: Gobierno de Régimen Lateral (NarradorGlobalLateral) ─
    const preRegimenObservador = gobiernoRegimenCapa6.antesDeNeuronas(validC5);

    // ── PASO 1: Ejecutar colector de neuronas con gobierno de familia ─
    const commissionRoundTripPips = 0.2;
    const slippageRoundTripPips = 0.1;
    let neuronas: NeuronResponse[] = [];
    try {
      const permiteEjecutar = preRegimenObservador
        ? preRegimenObservador.permiteEjecutarNeurona
        : (neuronId: string) => resolverFamiliaDeNeurona(neuronId) === 'TREND';

      neuronas = SistemaNerviosoCapa6.evaluarTodas(validC5, {
        lateral_context: preRegimenObservador?.output ?? null,
        execution_costs: {
          spread_pips:
            typeof (validC5.c1_payload as any)?.spread_pips === 'number'
              ? (validC5.c1_payload as any).spread_pips
              : undefined,
          commission_round_trip_pips: commissionRoundTripPips,
          slippage_round_trip_pips: slippageRoundTripPips,
        },
        candle_closed:
          typeof (validC5 as any).candle_closed === 'boolean'
            ? (validC5 as any).candle_closed
            : typeof (validC5.trend?.operational_m5 as any)?.candle_closed === 'boolean'
              ? (validC5.trend?.operational_m5 as any).candle_closed
              : undefined,
        permiteEjecutarNeurona: permiteEjecutar,
      });
    } catch (e) {
      neuronErrors.push({ questionId: 'COLECTOR', error: String(e) });
      const trail = emptyTrail(
        traceId, start, 'HOLD_K1', 'COLECTOR_EXCEPTION',
        `Colector lanzó excepción: ${String(e)}`, neuronErrors
      );
      return { decision: null, trail };
    }

    // Resumen forense serializable completo de las neuronas (incluye metadata/traza de análisis y rechazo)
    const neuronasSummary: PipelineNeuronSummary[] = summarizeNeurons(neuronas);

    const ngeo05Resp = neuronas.find(r => r.questionId === 'N-GEO-05');
    const ngeo05Out = (ngeo05Resp?.metadata as NGeo05Output | undefined) ?? null;
    const baseNgeo05Audit: NGeo05PipelineAudit = {
      snapshotId:
        ngeo05Out?.snapshotId ??
        String((validC5 as any).ngeo05_context?.snapshotId ?? (validC5 as any).snapshotId ?? traceId),
      assessment_status: ngeo05Out?.assessment_status ?? 'NOT_AVAILABLE',
      verdict: ngeo05Out?.verdict ?? 'NOT_AVAILABLE',
      wallSelection: 'NOT_APPLICABLE_K1_HOLD',
      k1Action: null,
      firstWallRef: ngeo05Out?.first_wall?.wall_ref ?? null,
      removedRefs: [],
      output: ngeo05Out as unknown as Record<string, any> | null,
    };

    // ── PASO 2: Filtrar 14 neuronas para K1 y ejecutar K1 ───────────
    const respuestasK1 = SistemaNerviosoCapa6.filtrarParaK1(neuronas);
    let k1Output: K1Output;
    try {
      k1Output = K1_MasaEncefalica.evaluate(respuestasK1, traceId);
    } catch (e) {
      neuronErrors.push({ questionId: 'K1', error: String(e) });
      const trail: PipelineTrail = {
        traceId, timestamp: start,
        finalStatus: 'HOLD_K1',
        neuronsExecuted: neuronas.length,
        neuronErrors,
        neuronas: neuronasSummary,
        k1Output: null,
        k2Output: null,
        ngeo05Audit: baseNgeo05Audit,
        rejectCode: 'K1_EXCEPTION',
        rejectDetail: `K1 lanzó excepción: ${String(e)}`,
        durationMs: Date.now() - start,
      };
      return { decision: null, trail };
    }

    // Registrar observación comparativa en carpeta propia del Narrador Global (fail-silent)
    gobiernoRegimenCapa6.despuesDeNeuronas({
      pre: preRegimenObservador,
      respuestasEstrategia: neuronas.filter(r => !r.questionId.startsWith('N-GEO-')),
      k1Output,
    });

    // ── PASO 3: Si K1 dice HOLD → short-circuit (K2 NO se ejecuta) ──
    if (k1Output.action === 'HOLD') {
      const trail: PipelineTrail = {
        traceId, timestamp: start,
        finalStatus: 'HOLD_K1',
        neuronsExecuted: neuronas.length,
        neuronErrors,
        neuronas: neuronasSummary,
        k1Output,
        k2Output: null,
        ngeo05Audit: { ...baseNgeo05Audit, k1Action: 'HOLD' },
        rejectCode: k1Output.rejectCode,
        rejectDetail: k1Output.trail.narrative,
        durationMs: Date.now() - start,
      };
      return { decision: null, trail };
    }

    // ── PASO 3B: Selección de muro 1 o 2 (L01/L02 autorizadas o N-GEO-05) ──
    let effectiveNeurons = neuronas;
    let wallSelection: NGeo05PipelineAudit['wallSelection'] = 'FIRST_WALL';
    let breakoutAuthority: NGeo05PipelineAudit['breakoutAuthority'] = 'N_GEO_05';
    let removedRefs: string[] = [];
    let auditVerdict: NGeo05PipelineAudit['verdict'] = baseNgeo05Audit.verdict;
    let auditAssessmentStatus: NGeo05PipelineAudit['assessment_status'] = baseNgeo05Audit.assessment_status;
    let auditOutput: Record<string, any> | null = baseNgeo05Audit.output;

    const expectedWallType = k1Output.action === 'BUY' ? 'RESISTANCE' : 'SUPPORT';
    const firstWall =
      ngeo05Out?.first_wall && ngeo05Out.first_wall.wall_type === expectedWallType
        ? ngeo05Out.first_wall
        : null;
    const nextWall =
      ngeo05Out?.next_wall && ngeo05Out.next_wall.wall_type === expectedWallType
        ? ngeo05Out.next_wall
        : null;

    const selectedStrategyId = (k1Output as any).radarResult?.selectedStrategy as string | undefined;
    let selectedWall: NGeo05FirstWall | null = null;

    if (selectedStrategyId === 'L01_defensa_limite' || selectedStrategyId === 'L02_recorrido_interior') {
      breakoutAuthority =
        selectedStrategyId === 'L01_defensa_limite'
          ? 'L01_EXPANSION_BREAKOUT'
          : 'L02_EXPANSION_BREAKOUT';
      const latResp = neuronas.find(r => r.questionId === selectedStrategyId);
      const evalBreakout = (latResp?.metadata as any)?.entry?.expansion_breakout_evaluation ?? null;
      const wallRole = evalBreakout?.wall_geometry?.role;
      const rawVerdict = evalBreakout?.breakout_verdict as
        | 'ROMPE'
        | 'NO_ROMPE'
        | 'NOT_AVAILABLE'
        | undefined;
      const rawSelection = evalBreakout?.pipeline_wall_selection as
        | 'FIRST_WALL'
        | 'SECOND_WALL'
        | 'NO_SECOND_WALL_AFTER_BREAKOUT'
        | 'NO_EXECUTABLE_WALL_AHEAD'
        | undefined;

      auditVerdict =
        rawVerdict === 'ROMPE' || rawVerdict === 'NO_ROMPE' || rawVerdict === 'NOT_AVAILABLE'
          ? rawVerdict
          : 'NOT_AVAILABLE';
      auditAssessmentStatus = auditVerdict === 'NOT_AVAILABLE' ? 'NOT_AVAILABLE' : 'COMPLETE';
      auditOutput = evalBreakout;

      if (
        !firstWall ||
        wallRole === 'MIDPOINT' ||
        auditVerdict === 'NOT_AVAILABLE' ||
        rawSelection === 'NO_EXECUTABLE_WALL_AHEAD'
      ) {
        selectedWall = null;
        wallSelection = 'NO_EXECUTABLE_WALL_AHEAD';
      } else if (rawSelection === 'SECOND_WALL' || auditVerdict === 'ROMPE') {
        removedRefs = [
          `${firstWall.primary_timeframe}:${firstWall.wall_ref}`,
          ...(firstWall.confluence_refs ?? []),
        ];
        if (rawSelection === 'NO_SECOND_WALL_AFTER_BREAKOUT' || !nextWall) {
          // Regla estricta: si rompe pero no hay segundo muro, no opera (sin fallback a FIRST_WALL)
          selectedWall = null;
          wallSelection = 'NO_SECOND_WALL_AFTER_BREAKOUT';
        } else {
          selectedWall = nextWall;
          wallSelection = 'SECOND_WALL';
        }
      } else {
        selectedWall = firstWall;
        wallSelection = 'FIRST_WALL';
      }
    } else if (ngeo05Out?.verdict === 'ROMPE' && firstWall) {
      removedRefs = [
        `${firstWall.primary_timeframe}:${firstWall.wall_ref}`,
        ...(firstWall.confluence_refs ?? []),
      ];
      if (nextWall) {
        selectedWall = nextWall;
        wallSelection = 'SECOND_WALL';
      } else {
        selectedWall = firstWall;
        wallSelection = 'FALLBACK_FIRST_WALL_NO_SECOND';
      }
    } else if (ngeo05Out?.verdict === 'NO_ROMPE' && firstWall) {
      selectedWall = firstWall;
      wallSelection = 'FIRST_WALL';
    } else if (!firstWall) {
      wallSelection = 'NO_EXECUTABLE_WALL_AHEAD';
    }

    const c5ForGeo = selectedWall
      ? buildSelectedWallCapa5(validC5, k1Output.action, selectedWall)
      : validC5;
    const strategyNeurons = neuronas.filter(
      r => !r.questionId.startsWith('N-GEO-')
    );
    const geoForSelectedWall = SistemaNerviosoCapa6.evaluarGeoConEstructura(
      c5ForGeo,
      strategyNeurons,
      k1Output.action,
      selectedWall
    );
    const geoMap = new Map(geoForSelectedWall.map(g => [g.questionId, g]));
    effectiveNeurons = neuronas.map(n => geoMap.get(n.questionId) ?? n);

    const effectiveSummary = summarizeNeurons(effectiveNeurons);
    const ngeo05Audit: NGeo05PipelineAudit = {
      ...baseNgeo05Audit,
      assessment_status: auditAssessmentStatus,
      verdict: auditVerdict,
      wallSelection,
      breakoutAuthority,
      k1Action: k1Output.action,
      removedRefs,
      output: auditOutput,
    };

    // ── PASO 4: K1 emitió BUY/SELL → ejecutar K2 v3 Adaptive ─────────
    let k2Output: K2Output;
    try {
      const effectiveNeuronsMap = Object.fromEntries(
        effectiveNeurons.map(n => [n.questionId.replace(/-/g, '_'), n])
      );
      const rawRadar = (k1Output as any).radarResult;
      const k1RadarResult = rawRadar
        ? {
            ...rawRadar,
            report: {
              ...(rawRadar.report ?? {}),
              neurons: {
                ...(rawRadar.report?.neurons ?? {}),
                ...effectiveNeuronsMap,
              },
            },
          }
        : {
            status: 'CANDIDATE',
            proposedAction: k1Output.action,
            candidate: {
              direction: k1Output.action,
              phase: 'CONTINUATION',
              mechanism: 'DIRECT',
              score: ((k1Output as any).conviction ?? 0.8) * 100,
            },
            report: {
              neurons: effectiveNeuronsMap,
            },
          };

      const adapted = adaptK1RadarResultToK2Input(k1RadarResult, c5ForGeo as any, {
        commissionRoundTripPips,
        slippageRoundTripPips,
        spreadEmbeddedInTargetDistances: false,
        spreadEmbeddedInStopDistances: false,
        spreadEmbeddedInWallDistance: true,
        horizonBars: 12,
        selectedWall,
        model: (model as any) ?? null,
      });

      if (!adapted.ok) {
        const trail: PipelineTrail = {
          traceId, timestamp: start,
          finalStatus: 'REJECTED_GEOMETRY',
          neuronsExecuted: effectiveNeurons.length,
          neuronErrors,
          neuronas: effectiveSummary,
          k1Output,
          k2Output: null,
          ngeo05Audit,
          rejectCode: adapted.reason,
          rejectDetail: adapted.details.join(' | '),
          durationMs: Date.now() - start,
        };
        return { decision: null, trail };
      }

      const k2Result = K2AdaptiveEngine.evaluate(adapted.input, {
        allowGeometryOnlyLiveApproval: !model,
      });

      const k2Limits = (k2Result.technicalLimits.slRangePips && k2Result.technicalLimits.tpRangePips) ? {
        sl_range_pips: k2Result.technicalLimits.slRangePips,
        tp_range_pips: k2Result.technicalLimits.tpRangePips,
        recommended_rr: k2Result.technicalLimits.recommendedNetRR ?? 1.5,
      } : undefined;

      k2Output = {
        status: (k2Result.executionAllowed && k2Result.status === 'APPROVED') ? 'OK' : ('REJECT_' + k2Result.status) as any,
        technical_limits: k2Limits,
        isProvisional: false,
        requiresAudit: false,
        trail: {
          timestamp: Date.now(),
          side: k2Result.side,
          selectedPath: k2Result.side === 'BUY' ? 'bullish' : 'bearish',
          slStructural: k2Result.stop?.structuralPips ?? null,
          slMinimum: k2Result.stop?.brokerMinimumPips ?? null,
          slFinal: k2Result.stop?.finalPips ?? null,
          tpCandidates: k2Result.targets.map(t => ({
            id: t.id as any,
            targetPips: t.clippedGrossTargetPips,
            stopPips: t.slPips,
            probability: t.probability?.pTpFirst ?? null,
            rr: t.netRR,
            evGrossPips: t.expectedNetValuePips,
            geometryValid: t.geometryValid,
            reasons: t.reasons,
          })),
          selectedTarget: k2Result.selectedTargetId as any,
          modelAvailable: k2Result.model.available,
          modelVersion: k2Result.model.version,
          isProvisional: false,
          requiresAudit: false,
          reasons: k2Result.reasons,
          calibration: {
            is_provisional: false,
            raw_projected_pips: null,
            wall_distance: k2Result.wall?.rawDistancePips ?? null,
            wall_clipping_applied: false,
            final_tp: k2Result.technicalLimits.recommendedTPNetPips ?? k2Result.technicalLimits.tpRangePips?.max ?? null,
            final_sl: k2Result.technicalLimits.recommendedSLPips ?? k2Result.stop?.finalPips ?? k2Result.technicalLimits.slRangePips?.max ?? null,
            final_rr: k2Result.technicalLimits.recommendedNetRR ?? null,
          },
        },
      };

      const isApproved = k2Result.executionAllowed && k2Result.status === 'APPROVED';

      if (isApproved && k2Output.technical_limits) {
        const finalStatus: PipelineStatus = 'EMITTED';

        const trail: PipelineTrail = {
          traceId, timestamp: start,
          finalStatus,
          neuronsExecuted: effectiveNeurons.length,
          neuronErrors,
          neuronas: effectiveSummary,
          k1Output,
          k2Output,
          ngeo05Audit,
          durationMs: Date.now() - start,
        };

        const decision: Capa6TechnicalDecision = {
          action: k1Output.action,
          symbol: 'EURUSD',
          technical_limits: k2Output.technical_limits,
          style: 'SCALPING',
          trail,
        };

        return { decision, trail };
      }

      // ── PASO 6: K2 rechazó o está en OBSERVE_ONLY ───────────────────
      const trail: PipelineTrail = {
        traceId, timestamp: start,
        finalStatus: 'REJECTED_GEOMETRY',
        neuronsExecuted: effectiveNeurons.length,
        neuronErrors,
        neuronas: effectiveSummary,
        k1Output,
        k2Output,
        ngeo05Audit,
        rejectCode: k2Result.status,
        rejectDetail: k2Result.reasons.join(' | ') || 'Rechazado por K2AdaptiveEngine',
        durationMs: Date.now() - start,
      };
      return { decision: null, trail };

    } catch (e) {
      neuronErrors.push({ questionId: 'K2', error: String(e) });
      const trail: PipelineTrail = {
        traceId, timestamp: start,
        finalStatus: 'REJECTED_GEOMETRY',
        neuronsExecuted: effectiveNeurons.length,
        neuronErrors,
        neuronas: effectiveSummary,
        k1Output,
        k2Output: null,
        ngeo05Audit,
        rejectCode: 'K2_EXCEPTION',
        rejectDetail: `K2AdaptiveEngine lanzó excepción: ${String(e)}`,
        durationMs: Date.now() - start,
      };
      return { decision: null, trail };
    }
  }
}

export default Capa6Pipeline;
