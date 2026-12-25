/**
 * PullbackOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Organiza por contexto la metadata de retroceso (pullback) que entregan los clusters:
 *   M15 → TacticalPullbackCluster    (TacticalPullbackClusterOutput)
 *   M5  → OperationalPullbackCluster (OperationalPullbackClusterOutput)
 *
 * H1 no tiene contexto de pullback: el orquestador solo lleva M15 y M5.
 *
 * QUÉ HACE
 *   - Recibe la salida COMPLETA de cada cluster y la conserva dentro, tal cual
 *     llegó (analizada, cabecera, auditoría y cualquier campo futuro). Privada.
 *   - El contrato de salida, ordenado por contexto (`tactical` M15 y
 *     `operational` M5), expone ÚNICAMENTE la metadata analizada, con el mismo
 *     nombre y el mismo valor del cluster.
 *   - Todo lo que no está en las listas de metadata analizada queda dentro,
 *     sin exponerse.
 *   - Añade un bloque `relation`, APARTE de los contextos y propio del
 *     orquestador (como en ReversionOrchestrator): describe hechos verificables
 *     entre M5 y M15 a partir de las salidas del ciclo actual (quién tiene
 *     evento, si las direcciones coinciden, quién se detectó primero). No
 *     modifica ni se mezcla con la metadata de los clusters.
 *
 * QUÉ NO HACE
 *   - No decide si hay entrada, continuación o salida: eso lo deciden las
 *     neuronas de Capa 6 que consuman esta metadata.
 *   - No asigna confianza ni califica calidad del retroceso. `relation` solo
 *     describe hechos verificables.
 *   - No calcula, no filtra, no transforma, no rellena, no renombra la
 *     metadata de los contextos.
 *   - No lee motores crudos. Solo salidas de clusters.
 *   - No guarda historial entre ciclos: cada ciclo reemplaza el anterior. El
 *     cluster M15 repite su último estado en cada ciclo M5 (mismo snapshotId
 *     hasta que cierre otra vela M15), así que basta con las salidas actuales.
 *   - Si un cluster no entrega salida, su contexto queda en null.
 *
 * TIEMPO DE DETECCIÓN ("quién llegó primero")
 *   `pullback_event.first_detected_at` es `context.timestamp` (`candle.time`) de
 *   la vela cerrada donde se detectó el evento (hora de apertura en segundos
 *   Unix). Para comparar el momento real de detección en cierre:
 *       closeTime = toSeconds(first_detected_at) + duración de la vela (M5: 300 s, M15: 900 s)
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

import type { TacticalPullbackClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_MENOR/TacticalPullbackCluster';
import type { OperationalPullbackClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/OperationalPullbackCluster';

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres reales del contrato de salida del cluster: si un
// nombre no existe en el cluster, TypeScript falla al compilar.
// Quedan dentro: cluster_id, snapshot_id, timestamp, timeframe,
// analysis_status y warnings.
// ═══════════════════════════════════════════════════════════════════════

// ── M15 — TacticalPullbackCluster ───────────────────────────────────────
const TACTICAL_ANALYZED_KEYS = [
  'status',
  'pullback_detected',
  'new_event_detected',
  'event_active',
  'event_resolved',
  'pullback_event',
  'source_status',
] as const;

// ── M5 — OperationalPullbackCluster ─────────────────────────────────────
const OPERATIONAL_ANALYZED_KEYS = [
  'status',
  'pullback_detected',
  'new_event_detected',
  'event_active',
  'event_resolved',
  'pullback_event',
  'source_status',
] as const;

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por contexto + bloque de relación
// ═══════════════════════════════════════════════════════════════════════

export type TacticalPullbackMetadata = Pick<
  TacticalPullbackClusterOutput,
  (typeof TACTICAL_ANALYZED_KEYS)[number]
>;

export type OperationalPullbackMetadata = Pick<
  OperationalPullbackClusterOutput,
  (typeof OPERATIONAL_ANALYZED_KEYS)[number]
>;

/**
 * Descripción de la relación entre los eventos de M5 y M15. Solo hechos.
 *
 *   SIN_DATOS             ningún cluster entregó salida utilizable
 *   M5_SIN_SALIDA         M5 no entregó salida utilizable
 *   M15_SIN_SALIDA        M15 no entregó salida utilizable
 *   SIN_PULLBACK          ambos entregaron salida y ninguno tiene evento
 *   SOLO_M5               solo M5 tiene evento
 *   SOLO_M15              solo M15 tiene evento
 *   M5_PRIMERO            ambos con evento, misma dirección de pullback, M5 se detectó antes
 *   M15_PRIMERO           ambos con evento, misma dirección de pullback, M15 se detectó antes
 *   SIMULTANEO            ambos con evento, misma dirección de pullback, mismo cierre
 *   DIRECCIONES_OPUESTAS  ambos con evento, direcciones de pullback distintas
 *
 * "Tiene evento" = el cluster entrega `pullback_event.exists === true`
 * (activo, pendiente o resuelto en ese ciclo). La fase de cada uno va aparte.
 */
export type PullbackRelationLabel =
  | 'SIN_DATOS'
  | 'M5_SIN_SALIDA'
  | 'M15_SIN_SALIDA'
  | 'SIN_PULLBACK'
  | 'SOLO_M5'
  | 'SOLO_M15'
  | 'M5_PRIMERO'
  | 'M15_PRIMERO'
  | 'SIMULTANEO'
  | 'DIRECCIONES_OPUESTAS';

export interface PullbackRelation {
  label: PullbackRelationLabel;
  /** Si coinciden `pullback_direction` entre M5 y M15. null si no hay evento en ambos contextos. */
  directionsMatch: boolean | null;
  /** Si coinciden `trend_direction` padre entre M5 y M15. null si no hay evento en ambos contextos. */
  trendDirectionsMatch: boolean | null;
  /** Quién se detectó primero. null si no hay evento en ambos o si fue simultáneo. */
  firstContext: 'M5' | 'M15' | null;
  /** Diferencia en segundos entre los cierres de detección. null si no hay evento en ambos. */
  detectionGapSeconds: number | null;
  /** Fase del evento M15 copiada del cluster. null si M15 no entregó salida utilizable. */
  tacticalPhase: TacticalPullbackClusterOutput['pullback_event']['phase'] | null;
  /** Fase del evento M5 copiada del cluster. null si M5 no entregó salida utilizable. */
  operationalPhase: OperationalPullbackClusterOutput['pullback_event']['phase'] | null;
  /** Cierre de la vela de detección M15, en segundos. null si no tiene evento. */
  tacticalDetectedCloseTime: number | null;
  /** Cierre de la vela de detección M5, en segundos. null si no tiene evento. */
  operationalDetectedCloseTime: number | null;
}

export interface PullbackOrchestratorOutput {
  snapshotId: string;
  /** M15 */
  tactical: TacticalPullbackMetadata | null;
  /** M5 */
  operational: OperationalPullbackMetadata | null;
  /** Análisis propio del orquestador, separado de los contextos. */
  relation: PullbackRelation;
}

export interface PullbackOrchestratorInput {
  snapshotId: string;
  tactical?: TacticalPullbackClusterOutput | null;
  operational?: OperationalPullbackClusterOutput | null;
}

// ═══════════════════════════════════════════════════════════════════════
// UTILIDAD: copia solo las claves pedidas, con el mismo valor.
// Si el cluster no trae una clave, no se agrega nada.
// ═══════════════════════════════════════════════════════════════════════

function pickKeys<T extends object, K extends keyof T>(
  source: T,
  keys: readonly K[],
): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) {
    if (key in source) {
      out[key] = source[key];
    }
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════════════
// BLOQUE DE RELACIÓN — lectura de cada contexto y etiqueta
// ═══════════════════════════════════════════════════════════════════════

type RelationContext = 'M5' | 'M15';

/** Duración de la vela en segundos, por contexto. */
const CANDLE_SECONDS: Record<RelationContext, number> = { M5: 300, M15: 900 };

/** Forma mínima que comparten las salidas de ambos clusters. */
interface PullbackOutputLike {
  timeframe: string;
  pullback_event:
    | {
        exists: false;
        phase: string;
      }
    | {
        exists: true;
        phase: string;
        trend_direction: string;
        pullback_direction: string;
        first_detected_at: number;
      };
}

type ContextReading<P> =
  | { hasEvent: false; phase: P }
  | {
      hasEvent: true;
      phase: P;
      pullbackDirection: 'ALCISTA' | 'BAJISTA';
      trendDirection: 'ALCISTA' | 'BAJISTA';
      /** Cierre de la vela de detección, en segundos. */
      closeTime: number;
    };

/** Pasa a segundos un tiempo que podría venir en milisegundos (>= 1e12). */
function toSeconds(value: number): number {
  return value >= 1_000_000_000_000 ? value / 1000 : value;
}

function isDirectional(dir: string): dir is 'ALCISTA' | 'BAJISTA' {
  return dir === 'ALCISTA' || dir === 'BAJISTA';
}

/**
 * Lee un contexto para el bloque de relación.
 * Devuelve null si la salida no es utilizable para describir la relación:
 * no hay salida, el timeframe no corresponde al contexto, o el evento trae
 * direcciones o tiempo inválidos. Esto solo afecta a `relation`: la metadata
 * del contexto se expone igual, sin tocarla.
 */
function readContext<P extends string>(
  output: (PullbackOutputLike & { pullback_event: { phase: P } }) | null,
  context: RelationContext,
): ContextReading<P> | null {
  if (!output || output.timeframe !== context) return null;
  const event = output.pullback_event;
  if (!event) return null;

  if (!event.exists) {
    return { hasEvent: false, phase: event.phase };
  }
  if (!isDirectional(event.pullback_direction) || !isDirectional(event.trend_direction)) {
    return null;
  }
  if (!Number.isFinite(event.first_detected_at) || event.first_detected_at <= 0) {
    return null;
  }

  return {
    hasEvent: true,
    phase: event.phase,
    pullbackDirection: event.pullback_direction,
    trendDirection: event.trend_direction,
    closeTime: toSeconds(event.first_detected_at) + CANDLE_SECONDS[context],
  };
}

function buildRelation(
  tactical: ContextReading<TacticalPullbackClusterOutput['pullback_event']['phase']> | null,
  operational: ContextReading<OperationalPullbackClusterOutput['pullback_event']['phase']> | null,
): PullbackRelation {
  const base = {
    directionsMatch: null,
    trendDirectionsMatch: null,
    firstContext: null,
    detectionGapSeconds: null,
    tacticalPhase: tactical ? tactical.phase : null,
    operationalPhase: operational ? operational.phase : null,
    tacticalDetectedCloseTime: tactical && tactical.hasEvent ? tactical.closeTime : null,
    operationalDetectedCloseTime: operational && operational.hasEvent ? operational.closeTime : null,
  } satisfies Omit<PullbackRelation, 'label'>;

  if (!tactical && !operational) return { ...base, label: 'SIN_DATOS' };
  if (!operational) return { ...base, label: 'M5_SIN_SALIDA' };
  if (!tactical) return { ...base, label: 'M15_SIN_SALIDA' };

  if (!tactical.hasEvent && !operational.hasEvent) return { ...base, label: 'SIN_PULLBACK' };
  if (operational.hasEvent && !tactical.hasEvent) return { ...base, label: 'SOLO_M5' };
  if (tactical.hasEvent && !operational.hasEvent) return { ...base, label: 'SOLO_M15' };

  // Ambos contextos tienen evento.
  if (!tactical.hasEvent || !operational.hasEvent) {
    return { ...base, label: 'SIN_DATOS' };
  }

  const directionsMatch = tactical.pullbackDirection === operational.pullbackDirection;
  const trendDirectionsMatch = tactical.trendDirection === operational.trendDirection;
  const gap = Math.abs(tactical.closeTime - operational.closeTime);
  const firstContext: 'M5' | 'M15' | null =
    gap === 0 ? null : operational.closeTime < tactical.closeTime ? 'M5' : 'M15';

  const withBoth = {
    ...base,
    directionsMatch,
    trendDirectionsMatch,
    firstContext,
    detectionGapSeconds: gap,
  };

  if (!directionsMatch) return { ...withBoth, label: 'DIRECCIONES_OPUESTAS' };
  if (firstContext === null) return { ...withBoth, label: 'SIMULTANEO' };
  return { ...withBoth, label: firstContext === 'M5' ? 'M5_PRIMERO' : 'M15_PRIMERO' };
}

// ═══════════════════════════════════════════════════════════════════════
// ORQUESTADOR
// ═══════════════════════════════════════════════════════════════════════

export class PullbackOrchestrator {
  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó:
   * analizada + cabecera + auditoría + cualquier campo futuro.
   * Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    tactical: TacticalPullbackClusterOutput | null;
    operational: OperationalPullbackClusterOutput | null;
  } = { tactical: null, operational: null };

  private static readonly instance = new PullbackOrchestrator();

  public static orchestrate(input: PullbackOrchestratorInput): PullbackOrchestratorOutput {
    return this.instance._orchestrate(input);
  }

  public _orchestrate(input: PullbackOrchestratorInput): PullbackOrchestratorOutput {
    const { snapshotId, tactical, operational } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.tactical = tactical ?? null;
    this.inside.operational = operational ?? null;

    return {
      snapshotId,
      // Solo la metadata analizada sale ordenada por temporalidad.
      tactical: tactical ? pickKeys(tactical, TACTICAL_ANALYZED_KEYS) : null,
      operational: operational ? pickKeys(operational, OPERATIONAL_ANALYZED_KEYS) : null,
      // Análisis propio del orquestador, a partir de las salidas de este ciclo.
      relation: buildRelation(
        readContext(tactical ?? null, 'M15'),
        readContext(operational ?? null, 'M5'),
      ),
    };
  }
}

export default PullbackOrchestrator;
