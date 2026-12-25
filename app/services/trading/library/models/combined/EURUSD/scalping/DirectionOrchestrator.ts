/**
 * DirectionOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Solo organiza por contexto la metadata de dirección que entregan los clusters:
 *   M15      → TacticalDirectionCluster   (DirectionClusterM15Output)
 *   M5       → DirectionalCluster         (DirectionalClusterOutput)
 *   M5 micro → MicroDirectionCluster      (MicroDirectionClusterOutput)
 *
 * H1 no tiene contexto de dirección: es demasiado lenta para un scalping M5 de
 * 5 a 15 pips. Su aporte a este sistema es la estructura (StructureOrchestrator).
 *
 * QUÉ HACE
 *   - Recibe la salida COMPLETA de cada cluster y la conserva dentro, tal cual
 *     llegó (analizada, contexto, auditoría y cualquier campo nuevo). Privada.
 *   - El contrato de salida, ordenado por contexto, expone ÚNICAMENTE la
 *     metadata analizada, con el mismo nombre y el mismo valor del cluster.
 *   - Todo lo que no está en las listas de metadata analizada queda dentro,
 *     sin exponerse.
 *
 * QUÉ NO HACE
 *   - No analiza si la dirección es cierta: eso se mezcla con otros sistemas y
 *     se decide después.
 *   - No calcula, no filtra, no transforma, no rellena, no renombra.
 *   - No traduce vocabularios ni normaliza escalas.
 *   - No lee motores crudos. Solo salidas de clusters.
 *   - No guarda nada entre ciclos: cada ciclo reemplaza el anterior.
 *   - Si un cluster no entrega salida, su contexto queda en null.
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

// Ajustar las rutas si el archivo no queda junto a los clusters.
import type { DirectionClusterM15Output } from '../../../advanced/EURUSD/ENSAMBLE_MENOR/TacticalDirectionCluster';
import type { DirectionalClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/DirectionalCluster';
import type { MicroDirectionClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/MicroDirectionCluster';

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres reales del contrato de salida del cluster: si un
// nombre no existe en el cluster, TypeScript falla al compilar.
// Lo que no esté en la lista no se expone, pero queda guardado dentro.
// ═══════════════════════════════════════════════════════════════════════

// ── M15 — TacticalDirectionCluster ──────────────────────────────────────
// Quedan dentro: cluster_id, timeframe, snapshot_id, symbol, bar_timestamp,
// candle_closed, current_price, candles_analyzed, source y data_quality.

const TACTICAL_ANALYZED_KEYS = [
  'direction',
  'directional_score',
  'is_direction_clear',
  'directional_movement',
  'directional_strength',
  'directional_persistence',
  'directional_exhaustion',
] as const;

// ── M5 — DirectionalCluster ─────────────────────────────────────────────
// Quedan dentro: cluster_id, timeframe, snapshot_id, symbol, bar_timestamp,
// candle_closed, current_price, candles_analyzed, source y data_quality.

const OPERATIONAL_ANALYZED_KEYS = [
  'direction',
  'directional_score',
  'is_direction_clear',
  'directional_movement',
  'directional_strength',
  'directional_persistence',
  'directional_exhaustion',
] as const;

// ── M5 micro — MicroDirectionCluster ────────────────────────────────────
// Quedan dentro: cluster_id, timeframe, snapshot_id, symbol, bar_timestamp,
// candle_closed, current_price, candles_analyzed, source y data_quality.

const MICRO_ANALYZED_KEYS = [
  'micro_direction',
  'micro_directional_state',
  'micro_directional_score',
  'micro_directional_strength_score',
  'micro_directional_strength_class',
  'micro_roc',
  'micro_roc_atr_score',
  'micro_efficiency_ratio',
  'micro_persistence',
  'micro_directional_consistency',
  'micro_directional_run',
] as const;

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por contexto (solo metadata analizada)
// ═══════════════════════════════════════════════════════════════════════

const MACRO_ANALYZED_KEYS = [
  'direction',
  'directional_score',
  'is_direction_clear',
  'directional_movement',
  'directional_strength',
  'directional_persistence',
  'directional_exhaustion',
] as const;

type MacroDirectionClusterOutput =
  import('../../../advanced/EURUSD/ENSAMBLE_MAYOR/MacroDirectionCluster').MacroDirectionClusterOutput;

export type MacroDirectionMetadata = Pick<
  MacroDirectionClusterOutput,
  (typeof MACRO_ANALYZED_KEYS)[number]
>;

export type TacticalDirectionMetadata = Pick<
  DirectionClusterM15Output,
  (typeof TACTICAL_ANALYZED_KEYS)[number]
>;

export type OperationalDirectionMetadata = Pick<
  DirectionalClusterOutput,
  (typeof OPERATIONAL_ANALYZED_KEYS)[number]
>;

export type MicroDirectionMetadata = Pick<
  MicroDirectionClusterOutput,
  (typeof MICRO_ANALYZED_KEYS)[number]
>;

export interface DirectionOrchestratorOutput {
  snapshotId: string;
  /** H1 */
  macro: MacroDirectionMetadata | null;
  /** M15 */
  tactical: TacticalDirectionMetadata | null;
  /** M5 */
  operational: OperationalDirectionMetadata | null;
  /** M5 micro */
  micro: MicroDirectionMetadata | null;
}

export interface DirectionOrchestratorInput {
  snapshotId: string;
  macro?: MacroDirectionClusterOutput | null;
  tactical?: DirectionClusterM15Output | null;
  operational?: DirectionalClusterOutput | null;
  micro?: MicroDirectionClusterOutput | null;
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
// ORQUESTADOR
// ═══════════════════════════════════════════════════════════════════════

export class DirectionOrchestrator {
  private static readonly instance = new DirectionOrchestrator();

  public static orchestrate(input: DirectionOrchestratorInput): DirectionOrchestratorOutput {
    return this.instance.orchestrate(input);
  }

  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó:
   * analizada + contexto + auditoría + cualquier campo que el cluster agregue
   * en el futuro. Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    macro: MacroDirectionClusterOutput | null;
    tactical: DirectionClusterM15Output | null;
    operational: DirectionalClusterOutput | null;
    micro: MicroDirectionClusterOutput | null;
  } = { macro: null, tactical: null, operational: null, micro: null };

  public orchestrate(input: DirectionOrchestratorInput): DirectionOrchestratorOutput {
    const { snapshotId, macro, tactical, operational, micro } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.macro = macro ?? null;
    this.inside.tactical = tactical ?? null;
    this.inside.operational = operational ?? null;
    this.inside.micro = micro ?? null;

    // Solo la metadata analizada sale en el contrato de salida.
    return {
      snapshotId,
      macro: macro ? pickKeys(macro, MACRO_ANALYZED_KEYS) : null,
      tactical: tactical ? pickKeys(tactical, TACTICAL_ANALYZED_KEYS) : null,
      operational: operational ? pickKeys(operational, OPERATIONAL_ANALYZED_KEYS) : null,
      micro: micro ? pickKeys(micro, MICRO_ANALYZED_KEYS) : null,
    };
  }
}

export default DirectionOrchestrator;
