/**
 * K1_MasaEncefalica.ts — CAPA 6 — ÁRBITRO DE NEURONAS DE ESTRATEGIA
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 *
 * PRINCIPIOS DE ARQUITECTURA:
 *   1. K1 NO analiza mercado ni suma pesos abstractos sobre métricas sueltas.
 *   2. K1 recibe las salidas de las neuronas de estrategia (hoy: 01_trend_continua;
 *      extensible en STRATEGY_REGISTRY conforme se agreguen nuevas neuronas).
 *   3. Cero promedios:
 *        - NOT_APPLICABLE no resta ni baja la confianza.
 *        - 0 ENTRY_FOUND → HOLD (reportando qué esperan las que están en SEEKING_ENTRY).
 *        - 1 ENTRY_FOUND → CONFIRMATION: 'NORMAL' (señal válida, nunca considerada baja).
 *        - 2+ ENTRY_FOUND en la misma dirección → CONFIRMATION: 'CONFLUENT'.
 *   4. Contingencia ante discrepancia: si dos estrategias disparan BUY y SELL
 *      simultáneamente, K1 emite HOLD (HIGH_DISAGREEMENT / STRATEGY_CONFLICT).
 *   5. Traduce la estrategia ganadora al contrato esperado por K2AdaptiveEngine
 *      (direction, phase, mechanism, tpAmbition, k2References + N-GEO-01..04).
 */

import type { NeuronResponse as SystemNeuronResponse } from './types/NeuronResponse';
import type {
  K1Output,
  K1RejectCode,
  K1Trail,
  TPAmbition,
} from './types/K1Types';
import type { NeuronaContinuidadOutput } from './Neurons/01_TrendContinua';
import type { NeuronaReversionOutput } from './Neurons/02_Reversion';
import type { NeuronaPullbackOutput } from './Neurons/03_Pullback';
import type { NeuronaReboteOutput } from './Neurons/04_Rebote';
import type { NeuronaRupturaOutput } from './Neurons/05_Ruptura';

// ═══════════════════════════════════════════════════════════════════════════════
// REGISTRO EXTENSIBLE DE ESTRATEGIAS
// Para agregar futuras neuronas (ruptura, rebote, etc.),
// añadir su definición aquí sin reescribir la lógica base de K1.
// ═══════════════════════════════════════════════════════════════════════════════

export type K2Phase = 'CONTINUATION' | 'INITIATION';
export type K2Mechanism = 'DIRECT' | 'PULLBACK' | 'REBOUND' | 'STRUCTURAL_TRANSITION';
export type ConfirmationLevel = 'NORMAL' | 'CONFLUENT';

export interface StrategyDefinition {
  readonly id: string;
  readonly label: string;
  readonly defaultPhase: K2Phase;
  /** Menor número = mayor prioridad de desempate si hay confluencia. */
  readonly priority: number;
}

export const STRATEGY_REGISTRY: readonly StrategyDefinition[] = Object.freeze([
  {
    id: '01_trend_continua',
    label: 'Continuidad de Tendencia',
    defaultPhase: 'CONTINUATION',
    priority: 1,
  },
  {
    id: '02_reversion',
    label: 'Reversión',
    defaultPhase: 'INITIATION',
    priority: 2,
  },
  {
    id: '03_pullback',
    label: 'Pullback (Retroceso M5)',
    defaultPhase: 'CONTINUATION',
    priority: 3,
  },
  {
    id: '04_rebote',
    label: 'Rebote / Retoma de Tendencia',
    defaultPhase: 'CONTINUATION',
    priority: 4,
  },
  {
    id: '05_ruptura',
    label: 'Ruptura de Muro en Tendencia',
    defaultPhase: 'CONTINUATION',
    priority: 5,
  },
  {
    id: 'L01_defensa_limite',
    label: 'Defensa de Límite H1 (Lateral)',
    defaultPhase: 'INITIATION',
    priority: 6,
  },
  {
    id: 'L02_recorrido_interior',
    label: 'Recorrido Interior de Canal H1 (Lateral)',
    defaultPhase: 'CONTINUATION',
    priority: 7,
  },
]);

// ═══════════════════════════════════════════════════════════════════════════════
// TIPOS INTERNOS DEL ÁRBITRO
// ═══════════════════════════════════════════════════════════════════════════════

interface ParsedEntry {
  strategy: StrategyDefinition;
  direction: 'BUY' | 'SELL';
  motivo: string;
  why: string;
  referencePrice: number;
  freeSpacePips: number | null;
  invalidationPrice: number | null;
  limitingWallContext: string | null;
  pullbackRatio: number | null;
  warnings: string[];
}

interface ParsedSeeking {
  strategy: StrategyDefinition;
  seekingDirection: 'BUY' | 'SELL' | null;
  waitingFor: string[];
}

interface ParsedNotApplicable {
  strategy: StrategyDefinition;
  reason: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function mapMechanism(motivo: string): K2Mechanism {
  switch (motivo) {
    case 'PULLBACK_RETEST':
    case 'PULLBACK_COMPLETED':
    case 'PULLBACK_AT_DESTINATION':
      return 'PULLBACK';
    case 'CONTINUATION_DIRECT':
    case 'WALL_BREAKOUT_CONTINUATION':
    case 'H1_CORRIDOR_INTERIOR_DRIVE':
      return 'DIRECT';
    case 'RANGE_BOUNCE':
    case 'REVERSAL_FAILED_RESUME':
    case 'H1_LIMIT_DEFENSE_INWARD':
      return 'REBOUND';
    case 'EXHAUSTION_REVERSAL':
    case 'REVERSAL_CONFIRMED':
    case 'REVERSAL_EARLY':
      return 'STRUCTURAL_TRANSITION';
    default:
      return 'DIRECT';
  }
}

function resolveTpAmbition(freeSpacePips: number | null): TPAmbition {
  if (freeSpacePips === null || freeSpacePips >= 15) return 'LARGA';
  if (freeSpacePips >= 8) return 'MEDIA';
  return 'CORTA';
}

function buildReportNeurons(neuronas: SystemNeuronResponse[]): Record<string, SystemNeuronResponse> {
  const map: Record<string, SystemNeuronResponse> = {};
  for (const n of neuronas) {
    map[n.questionId.replace(/-/g, '_')] = n;
  }
  return map;
}

function buildEmptyBlocks(): K1Trail['blocks'] {
  const empty = (
    blockName: K1Trail['blocks'][keyof K1Trail['blocks']]['blockName'],
    verdict: string,
    contributing: string[],
  ) => ({
    blockName,
    status: (contributing.length > 0 ? 'RESOLVED' : 'NOT_AVAILABLE') as 'RESOLVED' | 'NOT_AVAILABLE',
    verdict,
    confidence: contributing.length > 0 ? 1 : 0,
    contributingNeurons: contributing,
    missingNeurons: [],
    notes: [],
  });

  return {
    direction: empty('DIRECTION', 'Resuelto por neuronas de estrategia', []),
    strength: empty('STRENGTH', 'Resuelto por neuronas de estrategia', []),
    risk: empty('RISK', 'Resuelto por neuronas de estrategia', []),
    context: empty('CONTEXT', 'Resuelto por neuronas de estrategia', []),
    space: empty('SPACE', 'Resuelto por neuronas de estrategia', []),
  };
}

function parseStrategyResponses(neuronas: SystemNeuronResponse[]) {
  const entriesFound: ParsedEntry[] = [];
  const seeking: ParsedSeeking[] = [];
  const notApplicable: ParsedNotApplicable[] = [];

  for (const def of STRATEGY_REGISTRY) {
    const resp = neuronas.find((n) => n.questionId === def.id);
    if (!resp || !resp.metadata || typeof resp.metadata !== 'object') {
      continue;
    }

    const meta = resp.metadata as Partial<
      NeuronaContinuidadOutput | NeuronaReversionOutput | NeuronaPullbackOutput | NeuronaReboteOutput | NeuronaRupturaOutput
    >;

    if (meta.status === 'ENTRY_FOUND' && meta.entry) {
      const k2Refs = meta.entry.k2_references as {
        free_space_pips?: number | null;
        invalidation_price?: number | null;
        limiting_wall_context?: string | null;
        pullback_ratio?: number | null;
      } | undefined;
      entriesFound.push({
        strategy: def,
        direction: meta.entry.direction,
        motivo: meta.entry.motivo,
        why: meta.entry.why,
        referencePrice: meta.entry.reference_price,
        freeSpacePips: k2Refs?.free_space_pips ?? null,
        invalidationPrice: k2Refs?.invalidation_price ?? null,
        limitingWallContext: k2Refs?.limiting_wall_context ?? null,
        pullbackRatio: k2Refs?.pullback_ratio ?? null,
        warnings: Array.isArray(meta.warnings) ? meta.warnings : [],
      });
    } else if (meta.status === 'SEEKING_ENTRY') {
      seeking.push({
        strategy: def,
        seekingDirection: meta.seeking_direction ?? null,
        waitingFor: Array.isArray(meta.waiting_for) ? meta.waiting_for : [],
      });
    } else if (meta.status === 'NOT_APPLICABLE') {
      notApplicable.push({
        strategy: def,
        reason: meta.not_applicable_reason ?? 'UNKNOWN',
      });
    }
  }

  return { entriesFound, seeking, notApplicable };
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLASE PRINCIPAL K1_MasaEncefalica
// ═══════════════════════════════════════════════════════════════════════════════

export class K1_MasaEncefalica {
  public static evaluate(
    neuronas: SystemNeuronResponse[],
    traceId: string = '',
  ): K1Output {
    const now = Date.now();
    const { entriesFound, seeking, notApplicable } = parseStrategyResponses(neuronas);
    const reportNeurons = buildReportNeurons(neuronas);

    const seekingNotes = seeking.map(
      (s) => `${s.strategy.id} (${s.seekingDirection ?? 'NEUTRAL'}): esperando [${s.waitingFor.join(', ')}]`,
    );
    const naNotes = notApplicable.map(
      (na) => `${na.strategy.id}: ${na.reason}`,
    );

    const baseCounts = {
      decisionId: traceId,
      timestamp: now,
      neuronsEvaluated: neuronas.length,
      neuronsFavorable: entriesFound.length,
      neuronsNeutral: 0,
      neuronsAdverse: 0,
      neuronsConditional: seeking.length,
      neuronsNotAvailable: notApplicable.length,
      blocks: buildEmptyBlocks(),
    };

    // ── CASO 1: NINGUNA ESTRATEGIA ENCONTRÓ ENTRADA → HOLD ────────────────
    if (entriesFound.length === 0) {
      const allMissing =
        notApplicable.length > 0 &&
        seeking.length === 0 &&
        notApplicable.every((n) => n.reason === 'MISSING_CRITICAL_METADATA');

      const rejectCode: K1RejectCode = allMissing
        ? 'ESSENTIAL_DATA_MISSING'
        : 'CONVICTION_TOO_LOW';

      const narrative =
        seeking.length > 0
          ? `HOLD K1 [SEEKING]: ${seekingNotes.join(' | ')}`
          : notApplicable.length > 0
            ? `HOLD K1 [NOT_APPLICABLE]: ${naNotes.join(' | ')}`
            : 'HOLD K1: Sin neuronas de estrategia evaluadas.';

      const radarResult = {
        status: 'HOLD' as const,
        reason: rejectCode,
        proposedAction: null,
        candidate: null,
        report: {
          neurons: reportNeurons,
          seeking: seekingNotes,
          notApplicable: naNotes,
          resolution: narrative,
        },
        k2References: null,
      };

      const trail: K1Trail & { radarResult: typeof radarResult } = {
        ...baseCounts,
        narrative,
        supportingFactors: [],
        opposingFactors: naNotes,
        contradictions: [],
        rawConviction: 0,
        regimePenalty: 0,
        disagreementPenalty: 0,
        finalConviction: 0,
        rejectCode,
        watchCondition: seekingNotes.join(' | ') || undefined,
        radarResult,
      };

      const out: any = {
        action: 'HOLD',
        rejectCode,
        tpAmbition: null,
        trail,
        radarResult,
      };
      return out as K1Output;
    }

    // ── CASO 2: PLAN DE CONTINGENCIA ANTE CONFLICTO BUY vs SELL ───────────
    const hasBuy = entriesFound.some((e) => e.direction === 'BUY');
    const hasSell = entriesFound.some((e) => e.direction === 'SELL');

    if (hasBuy && hasSell) {
      const conflictDetails = entriesFound.map(
        (e) => `${e.strategy.id} → ${e.direction} (${e.motivo})`,
      );
      const narrative = `HOLD K1 [STRATEGY_CONFLICT]: Discrepancia simultánea BUY vs SELL (${conflictDetails.join(' vs ')}).`;

      const radarResult = {
        status: 'HOLD' as const,
        reason: 'STRATEGY_CONFLICT',
        proposedAction: null,
        candidate: null,
        report: {
          neurons: reportNeurons,
          seeking: seekingNotes,
          notApplicable: naNotes,
          resolution: narrative,
        },
        k2References: null,
      };

      const trail: K1Trail & { radarResult: typeof radarResult } = {
        ...baseCounts,
        narrative,
        supportingFactors: [],
        opposingFactors: conflictDetails,
        contradictions: conflictDetails,
        rawConviction: 0,
        regimePenalty: 0,
        disagreementPenalty: 1,
        finalConviction: 0,
        rejectCode: 'HIGH_DISAGREEMENT',
        radarResult,
      };

      const out: any = {
        action: 'HOLD',
        rejectCode: 'HIGH_DISAGREEMENT' as K1RejectCode,
        tpAmbition: null,
        trail,
        radarResult,
      };
      return out as K1Output;
    }

    // ── CASO 3: UNA O MÁS ESTRATEGIAS COINCIDEN EN LA MISMA DIRECCIÓN ─────
    const ordered = [...entriesFound].sort((a, b) => a.strategy.priority - b.strategy.priority);
    const winner = ordered[0];
    const confirmationLevel: ConfirmationLevel =
      entriesFound.length >= 2 ? 'CONFLUENT' : 'NORMAL';

    // 1 sola señal = NORMAL (0.75); 2+ coincidentes = CONFLUENT (bono sin promediar)
    const conviction = Number(
      Math.min(1, 0.75 + (entriesFound.length - 1) * 0.1).toFixed(4),
    );
    const tpAmbition = resolveTpAmbition(winner.freeSpacePips);
    const mechanism = mapMechanism(winner.motivo);
    const phase = winner.strategy.defaultPhase;

    const confluentIds = entriesFound.map((e) => e.strategy.id);
    const narrative =
      confirmationLevel === 'CONFLUENT'
        ? `${winner.direction} K1 [CONFLUENT x${entriesFound.length}: ${confluentIds.join(' + ')}] — ${winner.why}`
        : `${winner.direction} K1 [NORMAL: ${winner.strategy.id}] — ${winner.why}`;

    const k2References = {
      invalidation_price: winner.invalidationPrice,
      limiting_wall_context: winner.limitingWallContext,
      free_space_pips: winner.freeSpacePips,
      pullback_ratio: winner.pullbackRatio,
    };

    const radarResult = {
      status: 'CANDIDATE' as const,
      proposedAction: winner.direction,
      confirmationLevel,
      selectedStrategy: winner.strategy.id,
      confluentStrategies: confluentIds,
      candidate: {
        direction: winner.direction,
        phase,
        mechanism,
        score: Math.round(conviction * 100),
      },
      report: {
        neurons: reportNeurons,
        seeking: seekingNotes,
        notApplicable: naNotes,
        resolution: narrative,
      },
      k2References,
    };

    const trail: K1Trail & { radarResult: typeof radarResult } = {
      ...baseCounts,
      narrative,
      supportingFactors: entriesFound.map((e) => `${e.strategy.id}: ${e.why}`),
      opposingFactors: winner.warnings,
      contradictions: [],
      rawConviction: conviction,
      regimePenalty: 0,
      disagreementPenalty: 0,
      finalConviction: conviction,
      radarResult,
    };

    const out: any = {
      action: winner.direction,
      conviction,
      tpAmbition,
      trail,
      radarResult,
    };
    return out as K1Output;
  }
}

export default K1_MasaEncefalica;
