/**
 * StructureOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Solo organiza por contexto la metadata que entregan los clusters de estructura:
 *   H1  → MacroStructureCluster
 *   M15 → TacticalStructureCluster
 *   M5  → OperationalStructureCluster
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
 *   - No calcula, no filtra, no transforma, no rellena, no renombra.
 *   - No lee motores crudos. Solo salidas de clusters.
 *   - No guarda nada entre ciclos: cada ciclo reemplaza el anterior.
 *   - Si un cluster no entrega salida, su contexto queda en null.
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

// Ajustar las rutas si el archivo no queda junto a los clusters.
import type { MacroStructureClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_MAYOR/MacroStructureCluster';
import type { TacticalStructureOutput } from '../../../advanced/EURUSD/ENSAMBLE_MENOR/TacticalStructureCluster';
import type { OperationalStructureClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/OperationalStructureCluster';

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres reales del contrato de salida del cluster: si un
// nombre no existe en el cluster, TypeScript falla al compilar.
// Lo que no esté en la lista no se expone, pero queda guardado dentro.
// ═══════════════════════════════════════════════════════════════════════

// ── H1 — MacroStructureCluster ──────────────────────────────────────────

const MACRO_ANALYZED_KEYS = [
  'macro_support_strength',
  'macro_resistance_strength',
  'macro_support_levels',
  'macro_resistance_levels',
  'macro_nearest_supports',
  'macro_nearest_resistances',
  'macro_strongest_support',
  'macro_strongest_resistance',
  'macro_protected_highs',
  'macro_protected_lows',
  'macro_bos_events',
  'macro_choch_events',
  'macro_breakout_events',
  'macro_range_zones',
  'macro_compression_state',
  'macro_compression_score',
  'macro_breakout_pressure',
  'macro_obstacles_above',
  'macro_obstacles_below',
  'macro_nearest_obstacle_above',
  'macro_nearest_obstacle_below',
  'macro_upside_structural_space_pips',
  'macro_downside_structural_space_pips',
  'macro_upside_space_status',
  'macro_downside_space_status',
  'macro_nearest_structural_resistance',
  'macro_nearest_structural_support',
] as const;

// ── M15 — TacticalStructureCluster ──────────────────────────────────────

const TACTICAL_ANALYZED_KEYS = [
  'tactical_structure_state',
  'tactical_breakout_probability',
  'tactical_structure_bias',
  'tactical_market_condition',
  'market_structure_trend',
  'market_structure_state',
  'last_confirmed_swing_high',
  'last_confirmed_swing_low',
  'tactical_protected_highs',
  'tactical_protected_lows',
  'tactical_support_levels',
  'tactical_resistance_levels',
  'nearest_tactical_support',
  'nearest_tactical_resistance',
  'tactical_support_strength',
  'tactical_resistance_strength',
  'distance_to_support_pips',
  'distance_to_resistance_pips',
  'support_distance_status',
  'resistance_distance_status',
  'tactical_nearest_supports',
  'tactical_nearest_resistances',
  'tactical_strongest_support',
  'tactical_strongest_resistance',
  'tactical_obstacles_above',
  'tactical_obstacles_below',
  'tactical_nearest_obstacle_above',
  'tactical_nearest_obstacle_below',
  'tactical_upside_structural_space_pips',
  'tactical_downside_structural_space_pips',
  'tactical_upside_space_status',
  'tactical_downside_space_status',
  'tactical_nearest_structural_resistance',
  'tactical_nearest_structural_support',
  'tactical_range_bounds',
  'tactical_range_zones',
  'bos_events',
  'choch_events',
  'tactical_bos_events',
  'tactical_choch_events',
  'tactical_breakout_events',
  'tactical_compression_state',
  'tactical_compression_score',
  'tactical_expansion_momentum',
  'breakout_pressure',
] as const;

// ── M5 — OperationalStructureCluster ────────────────────────────────────

const OPERATIONAL_ANALYZED_KEYS = [
  'operational_structure_state',
  'operational_breakout_probability',
  'operational_structure_bias',
  'operational_market_condition',
  'market_structure_trend',
  'market_structure_state',
  'last_confirmed_swing_high',
  'last_confirmed_swing_low',
  'operational_protected_highs',
  'operational_protected_lows',
  'operational_support_levels',
  'operational_resistance_levels',
  'nearest_operational_support',
  'nearest_operational_resistance',
  'operational_support_strength',
  'operational_resistance_strength',
  'distance_to_support_pips',
  'distance_to_resistance_pips',
  'support_distance_status',
  'resistance_distance_status',
  'operational_nearest_supports',
  'operational_nearest_resistances',
  'operational_strongest_support',
  'operational_strongest_resistance',
  'operational_obstacles_above',
  'operational_obstacles_below',
  'operational_nearest_obstacle_above',
  'operational_nearest_obstacle_below',
  'operational_upside_structural_space_pips',
  'operational_downside_structural_space_pips',
  'operational_upside_space_status',
  'operational_downside_space_status',
  'operational_nearest_structural_resistance',
  'operational_nearest_structural_support',
  'operational_range_bounds',
  'operational_range_zones',
  'bos_events',
  'choch_events',
  'operational_bos_events',
  'operational_choch_events',
  'operational_breakout_events',
  'operational_compression_state',
  'operational_compression_score',
  'operational_expansion_momentum',
  'breakout_pressure',
] as const;

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por contexto (solo metadata analizada)
// ═══════════════════════════════════════════════════════════════════════

export type MacroAnalyzedMetadata = Pick<
  MacroStructureClusterOutput,
  (typeof MACRO_ANALYZED_KEYS)[number]
>;

export type TacticalAnalyzedMetadata = Pick<
  TacticalStructureOutput,
  (typeof TACTICAL_ANALYZED_KEYS)[number]
>;

export type OperationalAnalyzedMetadata = Pick<
  OperationalStructureClusterOutput,
  (typeof OPERATIONAL_ANALYZED_KEYS)[number]
>;

export interface StructureOrchestratorOutput {
  snapshotId: string;
  /** H1 */
  macro: MacroAnalyzedMetadata | null;
  /** M15 */
  tactical: TacticalAnalyzedMetadata | null;
  /** M5 */
  operational: OperationalAnalyzedMetadata | null;
}

export interface StructureOrchestratorInput {
  snapshotId: string;
  macro?: MacroStructureClusterOutput | null;
  tactical?: TacticalStructureOutput | null;
  operational?: OperationalStructureClusterOutput | null;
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

export class StructureOrchestrator {
  private static readonly instance = new StructureOrchestrator();

  public static orchestrate(input: StructureOrchestratorInput): StructureOrchestratorOutput {
    return this.instance.orchestrate(input);
  }

  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó:
   * analizada + contexto + auditoría + cualquier campo que el cluster agregue
   * en el futuro. Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    macro: MacroStructureClusterOutput | null;
    tactical: TacticalStructureOutput | null;
    operational: OperationalStructureClusterOutput | null;
  } = { macro: null, tactical: null, operational: null };

  public orchestrate(input: StructureOrchestratorInput): StructureOrchestratorOutput {
    const { snapshotId, macro, tactical, operational } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.macro = macro ?? null;
    this.inside.tactical = tactical ?? null;
    this.inside.operational = operational ?? null;

    // Solo la metadata analizada sale en el contrato de salida.
    return {
      snapshotId,
      macro: macro ? pickKeys(macro, MACRO_ANALYZED_KEYS) : null,
      tactical: tactical ? pickKeys(tactical, TACTICAL_ANALYZED_KEYS) : null,
      operational: operational ? pickKeys(operational, OPERATIONAL_ANALYZED_KEYS) : null,
    };
  }
}

export default StructureOrchestrator;
