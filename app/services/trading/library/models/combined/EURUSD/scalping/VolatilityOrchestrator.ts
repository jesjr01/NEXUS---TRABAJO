/**
 * VolatilityOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Organiza por contexto la metadata de volatilidad que entregan los clusters:
 *   H1  → MacroVolatilityCluster     (calculateMacroVolatilityCluster)
 *   M15 → TacticalVolatilityCluster  (calculateTacticalVolatilityCluster)
 *   M5  → ExecutionVolatilityCluster (calculateExecutionVolatilityCluster)
 *
 * QUÉ HACE
 *   - Recibe la salida COMPLETA de cada cluster y la conserva dentro, tal cual
 *     llegó. Privada.
 *   - El contrato de salida, ordenado por contexto, expone la metadata
 *     analizada con el mismo nombre y el mismo valor del cluster. En estos tres
 *     clusters todos los campos de salida son metadata analizada (no entregan
 *     snapshotId, timestamp ni procedencia), así que se exponen todos.
 *   - Añade un bloque `alignment`, APARTE de los contextos y propio del
 *     orquestador (como `alignment` en TrendOrchestrator): describe si el
 *     estado y la fase de volatilidad de M15 coinciden con los de H1. Solo
 *     compara Macro y Tactical, que comparten vocabulario.
 *
 * QUÉ NO HACE
 *   - No decide nada sobre entrada, salida ni riesgo.
 *   - No calcula, no filtra, no transforma, no rellena, no renombra la
 *     metadata de los contextos.
 *   - No normaliza escalas: la sigma de Macro va en unidades de retorno, la
 *     amplitud de Tactical en pips y los índices de Execution de 0 a 1.
 *   - No convierte la sigma de H1 a pips ni combina Macro, Tactical y Execution
 *     en un puntaje de volatilidad.
 *   - No interpreta `explosion_direction` de Execution: puede chocar con el
 *     pilar de Dirección y eso se decide después, en capa 6.
 *   - No reaplica la penalización de HMM: Execution ya la aplica en su calidad
 *     y su confianza.
 *   - No guarda nada entre ciclos: cada ciclo reemplaza el anterior.
 *   - Si un cluster no entrega salida, su contexto queda en null.
 *
 * NOTAS SOBRE LOS CLUSTERS
 *   - Los tres devuelven `Record<string, any> | null`, sin tipo ni auditoría.
 *     Por eso el contrato de cada contexto se declara aquí.
 *   - `volatility_z` / `macro_volatility_z` en null significa "no disponible",
 *     nunca cero. Se conserva como null.
 *   - `scenario_dispersion_pips` (Tactical) corresponde a 50 velas, no a la
 *     próxima vela M15.
 *   - Se asume que ExecutionVolatilityCluster corre en M5 (el archivo indica
 *     "M5 / M15"); por eso su contexto se llama `operational`.
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

// ═══════════════════════════════════════════════════════════════════════
// VOCABULARIOS DE LOS CLUSTERS (tal cual los emiten)
// ═══════════════════════════════════════════════════════════════════════

export type VolatilityState =
  | 'COMPRESION'
  | 'NORMAL'
  | 'EXPANSION'
  | 'EXTREMA'
  | 'UNCLASSIFIED';

export type VolatilityPhase =
  | 'EXPANDING'
  | 'CONTRACTING'
  | 'STABLE'
  | 'UNCLASSIFIED';

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO POR CONTEXTO — nombres reales de cada cluster
// ═══════════════════════════════════════════════════════════════════════

/** H1 — MacroVolatilityCluster */
export interface MacroVolatilityMetadata {
  macro_volatility_state: VolatilityState;
  macro_volatility_phase: VolatilityPhase;
  /** null = Z-score no disponible (nunca cero). */
  macro_volatility_z: number | null;
  /** Sigma condicional H1, en unidades de retorno (no pips). */
  macro_volatility_h1: number;
  /** Sigma pronosticada para la próxima vela H1, en unidades de retorno. */
  macro_volatility_forecast_h1: number;
}

/** M15 — TacticalVolatilityCluster */
export interface TacticalVolatilityMetadata {
  volatility_state: VolatilityState;
  volatility_phase: VolatilityPhase;
  forecast_1sigma_pips: number;
  amplitude_state: 'INSUFICIENTE' | 'VIABLE' | 'ALTA' | 'EXTREMA';
  amplitude_horizon: string;
  /** null = Z-score no disponible (nunca cero). */
  volatility_z: number | null;
  entropy_context: 'TREND' | 'RANGE' | 'TRANSITION' | null;
  /** Dispersión p90-p10 de Monte Carlo a 50 velas, no la próxima vela. */
  scenario_dispersion_pips: number | null;
}

/** M5 — ExecutionVolatilityCluster */
export interface OperationalVolatilityMetadata {
  execution_noise_level: number;
  execution_volatility_quality: number;
  explosion_probability: number;
  explosion_direction: 'ALCISTA' | 'BAJISTA' | 'NEUTRAL';
  execution_confidence_index: number;
}

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres de las interfaces de arriba: si un nombre no
// existe en la interfaz, TypeScript falla al compilar.
// ═══════════════════════════════════════════════════════════════════════

const MACRO_ANALYZED_KEYS = [
  'macro_volatility_state',
  'macro_volatility_phase',
  'macro_volatility_z',
  'macro_volatility_h1',
  'macro_volatility_forecast_h1',
] as const satisfies readonly (keyof MacroVolatilityMetadata)[];

const TACTICAL_ANALYZED_KEYS = [
  'volatility_state',
  'volatility_phase',
  'forecast_1sigma_pips',
  'amplitude_state',
  'amplitude_horizon',
  'volatility_z',
  'entropy_context',
  'scenario_dispersion_pips',
] as const satisfies readonly (keyof TacticalVolatilityMetadata)[];

const OPERATIONAL_ANALYZED_KEYS = [
  'execution_noise_level',
  'execution_volatility_quality',
  'explosion_probability',
  'explosion_direction',
  'execution_confidence_index',
] as const satisfies readonly (keyof OperationalVolatilityMetadata)[];

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por contexto + bloque de alineación
// ═══════════════════════════════════════════════════════════════════════

/**
 * Relación del NIVEL de volatilidad de M15 frente al de H1.
 * Cada estado es relativo a la historia de su propia temporalidad; la
 * comparación solo describe. Orden: COMPRESION < NORMAL < EXPANSION < EXTREMA.
 */
export type TacticalMacroLevelRelation =
  | 'M15_IGUAL_H1'
  | 'M15_MAYOR_H1'
  | 'M15_MENOR_H1'
  | 'M15_SIN_REFERENCIA_H1';

/** Relación de la FASE de volatilidad de M15 frente a la de H1. */
export type TacticalMacroPhaseRelation =
  | 'M15_MISMA_FASE_H1'
  | 'M15_FASE_DISTINTA_H1'
  | 'M15_SIN_REFERENCIA_H1';

export interface VolatilityOrchestratorOutput {
  snapshotId: string;
  /** H1 */
  macro: MacroVolatilityMetadata | null;
  /** M15 */
  tactical: TacticalVolatilityMetadata | null;
  /** M5 (ExecutionVolatilityCluster) */
  operational: OperationalVolatilityMetadata | null;
  /** Análisis propio del orquestador, separado de los contextos. */
  alignment: {
    tactical_vs_macro_level: TacticalMacroLevelRelation;
    tactical_vs_macro_phase: TacticalMacroPhaseRelation;
  };
}

export interface VolatilityOrchestratorInput {
  snapshotId: string;
  macro?: Record<string, any> | null;
  tactical?: Record<string, any> | null;
  operational?: Record<string, any> | null;
}

// ═══════════════════════════════════════════════════════════════════════
// UTILIDAD: copia solo las claves pedidas, con el mismo valor.
// Si el cluster no trae una clave, no se agrega nada.
// ═══════════════════════════════════════════════════════════════════════

function pickKeys<T extends object, K extends keyof T & string>(
  source: Record<string, any>,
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
// BLOQUE DE ALINEACIÓN — Macro (H1) vs Tactical (M15)
// ═══════════════════════════════════════════════════════════════════════

const LEVEL_ORDER: Record<string, number> = {
  COMPRESION: 0,
  NORMAL: 1,
  EXPANSION: 2,
  EXTREMA: 3,
};

const KNOWN_PHASES = new Set<string>(['EXPANDING', 'CONTRACTING', 'STABLE']);

function levelRelation(
  macroState: unknown,
  tacticalState: unknown,
): TacticalMacroLevelRelation {
  const macroLevel = typeof macroState === 'string' ? LEVEL_ORDER[macroState] : undefined;
  const tacticalLevel = typeof tacticalState === 'string' ? LEVEL_ORDER[tacticalState] : undefined;
  if (macroLevel === undefined || tacticalLevel === undefined) return 'M15_SIN_REFERENCIA_H1';
  if (tacticalLevel === macroLevel) return 'M15_IGUAL_H1';
  return tacticalLevel > macroLevel ? 'M15_MAYOR_H1' : 'M15_MENOR_H1';
}

function phaseRelation(
  macroPhase: unknown,
  tacticalPhase: unknown,
): TacticalMacroPhaseRelation {
  if (
    typeof macroPhase !== 'string' || !KNOWN_PHASES.has(macroPhase) ||
    typeof tacticalPhase !== 'string' || !KNOWN_PHASES.has(tacticalPhase)
  ) {
    return 'M15_SIN_REFERENCIA_H1';
  }
  return macroPhase === tacticalPhase ? 'M15_MISMA_FASE_H1' : 'M15_FASE_DISTINTA_H1';
}

// ═══════════════════════════════════════════════════════════════════════
// ORQUESTADOR
// ═══════════════════════════════════════════════════════════════════════

export class VolatilityOrchestrator {
  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó.
   * Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    macro: Record<string, any> | null;
    tactical: Record<string, any> | null;
    operational: Record<string, any> | null;
  } = { macro: null, tactical: null, operational: null };

  public orchestrate(input: VolatilityOrchestratorInput): VolatilityOrchestratorOutput {
    const { snapshotId, macro, tactical, operational } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.macro = macro ?? null;
    this.inside.tactical = tactical ?? null;
    this.inside.operational = operational ?? null;

    return {
      snapshotId,
      // Solo la metadata analizada sale en cada contexto.
      macro: macro
        ? (pickKeys<MacroVolatilityMetadata, keyof MacroVolatilityMetadata>(
            macro,
            MACRO_ANALYZED_KEYS,
          ) as MacroVolatilityMetadata)
        : null,
      tactical: tactical
        ? (pickKeys<TacticalVolatilityMetadata, keyof TacticalVolatilityMetadata>(
            tactical,
            TACTICAL_ANALYZED_KEYS,
          ) as TacticalVolatilityMetadata)
        : null,
      operational: operational
        ? (pickKeys<OperationalVolatilityMetadata, keyof OperationalVolatilityMetadata>(
            operational,
            OPERATIONAL_ANALYZED_KEYS,
          ) as OperationalVolatilityMetadata)
        : null,
      // Análisis propio del orquestador, a partir de las salidas de este ciclo.
      alignment: {
        tactical_vs_macro_level: levelRelation(
          macro?.macro_volatility_state,
          tactical?.volatility_state,
        ),
        tactical_vs_macro_phase: phaseRelation(
          macro?.macro_volatility_phase,
          tactical?.volatility_phase,
        ),
      },
    };
  }
}

export default VolatilityOrchestrator;
