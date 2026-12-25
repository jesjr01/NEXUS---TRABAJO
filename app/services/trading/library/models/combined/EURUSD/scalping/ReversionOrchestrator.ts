/**
 * ReversionOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Organiza por contexto la metadata de reversión que entregan los clusters:
 *   M15 → TacticalReversalCluster    (ReversalClusterOutput)
 *   M5  → OperationalReversalCluster (OperationalReversalClusterOutput)
 *
 * H1 no tiene contexto de reversión: el orquestador solo lleva M15 y M5.
 *
 * QUÉ HACE
 *   - Recibe la salida COMPLETA de cada cluster y la conserva dentro, tal cual
 *     llegó (analizada, auditoría y cualquier campo nuevo). Privada.
 *   - El contrato de salida, ordenado por contexto, expone ÚNICAMENTE la
 *     metadata analizada, con el mismo nombre y el mismo valor del cluster.
 *   - Todo lo que no está en las listas de metadata analizada queda dentro,
 *     sin exponerse.
 *   - Añade un bloque `relation`, APARTE de los contextos y propio del
 *     orquestador (como `alignment` en TrendOrchestrator): describe hechos
 *     verificables entre M5 y M15 a partir de las salidas del ciclo actual
 *     (quién tiene evento, si las direcciones coinciden, quién se detectó
 *     primero). No modifica ni se mezcla con la metadata de los clusters.
 *
 * QUÉ NO HACE
 *   - No decide si la reversión es cierta ni si hay entrada o salida: eso lo
 *     deciden las neuronas de capa 6 con el resto de la información.
 *   - No asigna confianza (baja, media, alta) ni interpreta el significado de
 *     cada caso. La etiqueta de `relation` solo describe.
 *   - No calcula, no filtra, no transforma, no rellena, no renombra la
 *     metadata de los contextos.
 *   - No lee motores crudos. Solo salidas de clusters.
 *   - No guarda nada entre ciclos: cada ciclo reemplaza el anterior. El
 *     cluster M15 repite su último estado en cada ciclo M5 (mismo snapshotId
 *     hasta que cierre otra vela M15), así que basta con las salidas actuales.
 *   - Si un cluster no entrega salida, su contexto queda en null.
 *
 * TIEMPO DE DETECCIÓN ("quién llegó primero")
 *   `reversalEvent.firstDetectedAt` es `candle.time` de la vela donde se
 *   detectó el evento, y `candle.time` es la hora de APERTURA de la vela, en
 *   SEGUNDOS (Unix, formato nativo de MT5). Una vela solo se detecta al cerrar,
 *   así que el momento real de detección es la hora de cierre:
 *       closeTime = firstDetectedAt + duración de la vela (M5: 300 s, M15: 900 s)
 *   Comparar `firstDetectedAt` sin sumar la duración haría parecer que M15
 *   llegó antes cuando ambos se detectaron a la vez en el mismo cierre.
 *   Si algún valor llegara en milisegundos (>= 1e12), se pasa a segundos.
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

// Ajustar las rutas si el archivo no queda junto a los clusters.
import type { ReversalClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_MENOR/TacticalReversalCluster';
import type { OperationalReversalClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/OperationalReversalCluster';

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres reales del contrato de salida del cluster: si un
// nombre no existe en el cluster, TypeScript falla al compilar.
// Lo que no esté en la lista no se expone, pero queda guardado dentro.
// ═══════════════════════════════════════════════════════════════════════

// ── M15 — TacticalReversalCluster ───────────────────────────────────────
// Quedan dentro: clusterId, snapshotId, timestamp y timeframe.

const TACTICAL_ANALYZED_KEYS = [
  'reversalDetected',
  'newEventDetected',
  'eventActive',
  'detectionStatus',
  'reversalEvent',
  'evidence',
  'environment',
  'evolution',
  'evidenceSummary',
] as const;

// ── M5 — OperationalReversalCluster ─────────────────────────────────────
// Quedan dentro: clusterId, snapshotId, timestamp y timeframe.

const OPERATIONAL_ANALYZED_KEYS = [
  'reversalDetected',
  'newEventDetected',
  'eventActive',
  'detectionStatus',
  'reversalEvent',
  'evidence',
  'environment',
  'evolution',
  'evidenceSummary',
] as const;

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por contexto + bloque de relación
// ═══════════════════════════════════════════════════════════════════════

export type TacticalReversalMetadata = Pick<
  ReversalClusterOutput,
  (typeof TACTICAL_ANALYZED_KEYS)[number]
>;

export type OperationalReversalMetadata = Pick<
  OperationalReversalClusterOutput,
  (typeof OPERATIONAL_ANALYZED_KEYS)[number]
>;

/**
 * Descripción de la relación entre los eventos de M5 y M15. Solo hechos.
 *
 *   SIN_DATOS             ningún cluster entregó salida utilizable
 *   M5_SIN_SALIDA         M5 no entregó salida utilizable
 *   M15_SIN_SALIDA        M15 no entregó salida utilizable
 *   SIN_REVERSION         ambos entregaron salida y ninguno tiene evento
 *   SOLO_M5               solo M5 tiene evento
 *   SOLO_M15              solo M15 tiene evento
 *   M5_PRIMERO            ambos con evento, misma dirección, M5 se detectó antes
 *   M15_PRIMERO           ambos con evento, misma dirección, M15 se detectó antes
 *   SIMULTANEO            ambos con evento, misma dirección, mismo cierre
 *   DIRECCIONES_OPUESTAS  ambos con evento, direcciones distintas
 *
 * "Tiene evento" = el cluster entrega un reversalEvent distinto de NONE
 * (activo, o resuelto en ese ciclo). La fase de cada uno va aparte.
 */
export type ReversalRelationLabel =
  | 'SIN_DATOS'
  | 'M5_SIN_SALIDA'
  | 'M15_SIN_SALIDA'
  | 'SIN_REVERSION'
  | 'SOLO_M5'
  | 'SOLO_M15'
  | 'M5_PRIMERO'
  | 'M15_PRIMERO'
  | 'SIMULTANEO'
  | 'DIRECCIONES_OPUESTAS';

export interface ReversalRelation {
  label: ReversalRelationLabel;
  /** null si no hay evento en ambos contextos. */
  directionsMatch: boolean | null;
  /** Quién se detectó primero. null si no hay evento en ambos o si fue simultáneo. */
  firstContext: 'M5' | 'M15' | null;
  /** Diferencia en segundos entre los cierres de detección. null si no hay evento en ambos. */
  detectionGapSeconds: number | null;
  /** Fase del evento M15 copiada del cluster. null si M15 no entregó salida utilizable. */
  tacticalPhase: ReversalClusterOutput['reversalEvent']['phase'] | null;
  /** Fase del evento M5 copiada del cluster. null si M5 no entregó salida utilizable. */
  operationalPhase: OperationalReversalClusterOutput['reversalEvent']['phase'] | null;
  /** Cierre de la vela de detección M15, en segundos. null si no tiene evento. */
  tacticalDetectedCloseTime: number | null;
  /** Cierre de la vela de detección M5, en segundos. null si no tiene evento. */
  operationalDetectedCloseTime: number | null;
}

export interface ReversalOrchestratorOutput {
  snapshotId: string;
  /** M15 */
  tactical: TacticalReversalMetadata | null;
  /** M5 */
  operational: OperationalReversalMetadata | null;
  /** Análisis propio del orquestador, separado de los contextos. */
  relation: ReversalRelation;
}

export interface ReversalOrchestratorInput {
  snapshotId: string;
  tactical?: ReversalClusterOutput | null;
  operational?: OperationalReversalClusterOutput | null;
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
interface ReversalOutputLike {
  timeframe: string;
  reversalEvent: {
    direction: string;
    phase: string;
    firstDetectedAt: number;
  };
}

type ContextReading<P> =
  | { hasEvent: false; phase: P }
  | {
      hasEvent: true;
      phase: P;
      direction: 'BULLISH' | 'BEARISH';
      /** Cierre de la vela de detección, en segundos. */
      closeTime: number;
    };

/** Pasa a segundos un tiempo que podría venir en milisegundos (>= 1e12). */
function toSeconds(value: number): number {
  return value >= 1_000_000_000_000 ? value / 1000 : value;
}

/**
 * Lee un contexto para el bloque de relación.
 * Devuelve null si la salida no es utilizable para describir la relación:
 * no hay salida, el timeframe no corresponde al contexto, o el evento trae
 * una dirección o un tiempo inválidos. Esto solo afecta a `relation`: la
 * metadata del contexto se expone igual, sin tocarla.
 */
function readContext<P extends string>(
  output: (ReversalOutputLike & { reversalEvent: { phase: P } }) | null,
  context: RelationContext,
): ContextReading<P> | null {
  if (!output || output.timeframe !== context) return null;
  const event = output.reversalEvent;
  if (!event) return null;

  if (event.direction === 'NONE') {
    return { hasEvent: false, phase: event.phase };
  }
  if (event.direction !== 'BULLISH' && event.direction !== 'BEARISH') return null;
  if (!Number.isFinite(event.firstDetectedAt) || event.firstDetectedAt <= 0) return null;

  return {
    hasEvent: true,
    phase: event.phase,
    direction: event.direction,
    closeTime: toSeconds(event.firstDetectedAt) + CANDLE_SECONDS[context],
  };
}

function buildRelation(
  tactical: ContextReading<ReversalClusterOutput['reversalEvent']['phase']> | null,
  operational: ContextReading<OperationalReversalClusterOutput['reversalEvent']['phase']> | null,
): ReversalRelation {
  const base = {
    directionsMatch: null,
    firstContext: null,
    detectionGapSeconds: null,
    tacticalPhase: tactical ? tactical.phase : null,
    operationalPhase: operational ? operational.phase : null,
    tacticalDetectedCloseTime: tactical && tactical.hasEvent ? tactical.closeTime : null,
    operationalDetectedCloseTime: operational && operational.hasEvent ? operational.closeTime : null,
  } satisfies Omit<ReversalRelation, 'label'>;

  if (!tactical && !operational) return { ...base, label: 'SIN_DATOS' };
  if (!operational) return { ...base, label: 'M5_SIN_SALIDA' };
  if (!tactical) return { ...base, label: 'M15_SIN_SALIDA' };

  if (!tactical.hasEvent && !operational.hasEvent) return { ...base, label: 'SIN_REVERSION' };
  if (operational.hasEvent && !tactical.hasEvent) return { ...base, label: 'SOLO_M5' };
  if (tactical.hasEvent && !operational.hasEvent) return { ...base, label: 'SOLO_M15' };

  // Ambos contextos tienen evento.
  if (!tactical.hasEvent || !operational.hasEvent) {
    // Inalcanzable: ayuda a TypeScript a estrechar los tipos.
    return { ...base, label: 'SIN_DATOS' };
  }

  const directionsMatch = tactical.direction === operational.direction;
  const gap = Math.abs(tactical.closeTime - operational.closeTime);
  const firstContext: 'M5' | 'M15' | null =
    gap === 0 ? null : operational.closeTime < tactical.closeTime ? 'M5' : 'M15';

  const withBoth = {
    ...base,
    directionsMatch,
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

export class ReversionOrchestrator {
  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó:
   * analizada + auditoría + cualquier campo que el cluster agregue en el
   * futuro. Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    tactical: ReversalClusterOutput | null;
    operational: OperationalReversalClusterOutput | null;
  } = { tactical: null, operational: null };

  private static readonly instance = new ReversionOrchestrator();

  public static orchestrate(input: ReversalOrchestratorInput): ReversalOrchestratorOutput {
    return this.instance._orchestrate(input);
  }

  public _orchestrate(input: ReversalOrchestratorInput): ReversalOrchestratorOutput {
    const { snapshotId, tactical, operational } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.tactical = tactical ?? null;
    this.inside.operational = operational ?? null;

    return {
      snapshotId,
      // Solo la metadata analizada sale en cada contexto.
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

export default ReversionOrchestrator;
