/**
 * TriggerOrchestrator.ts — CAPA 5 — NEXUS EUR/USD
 *
 * Solo organiza por cluster la metadata de gatillo y calidad de entrada que
 * entregan los clusters operacionales (M5):
 *   impulse         → ImpulseForceCluster     (ImpulseForceClusterOutput)
 *   entryPrecision  → EntryPrecisionCluster   (calculateEntryPrecisionCluster)
 *   microstructure  → MicrostructureCluster   (calculateMicrostructureCluster)
 *
 * QUÉ HACE
 *   - Recibe la salida COMPLETA de cada cluster y la conserva dentro, tal cual
 *     llegó. Privada.
 *   - El contrato de salida, ordenado por cluster, expone ÚNICAMENTE la
 *     metadata analizada, con el mismo nombre y el mismo valor del cluster. En
 *     estos tres clusters todos los campos de salida son metadata analizada
 *     (no entregan snapshotId, timestamp ni procedencia), así que se exponen
 *     todos, incluidos los objetos anidados trigger_data e impulse_data.
 *
 * QUÉ NO HACE
 *   - No decide si hay entrada, ni su dirección, ni su momento: eso lo deciden
 *     las neuronas de capa 6 y K1. No es una autorización de compra ni de venta.
 *   - No calcula precio de entrada, SL, TP ni RR: eso es geometría de K2.
 *   - No calcula, no filtra, no transforma, no rellena, no renombra.
 *   - No traduce vocabularios ni escalas.
 *   - No añade un bloque de relación entre clusters: miden cosas distintas
 *     (lado del impulso, calidad de la entrada, fricción) y no comparten
 *     vocabulario comparable.
 *   - No lee motores crudos. Solo salidas de clusters.
 *   - No guarda nada entre ciclos: cada ciclo reemplaza el anterior.
 *   - Si un cluster no entrega salida, su sección queda en null.
 *
 * NOTAS SOBRE LOS CLUSTERS (para quien consuma esta salida)
 *   - ImpulseForce es el único candidato explícito a gatillo:
 *     `is_impulse_ready` exige lado definido, impulso no degradado,
 *     entry_force_score >= 0.45, efficiency_ratio >= 0.35,
 *     continuation_capacity >= 0.40, sin agotamiento, microtrigger alineado y
 *     confirmado. Es una condición de candidatura, no una orden.
 *   - Dentro de ImpulseForce conviven dos vocabularios de lado: `impulse_side`
 *     (BULL / BEAR / NEUTRAL) y `trigger_data.micro_direction`
 *     (ALCISTA / BAJISTA / LATERAL). No se traducen.
 *   - EntryPrecision no entrega dirección ni precio. Sus advertencias:
 *     `breakout_quality` y `reversal_quality` deben leerse por separado según
 *     el tipo de setup; `entry_quality_score` es sqrt(max(breakout, reversal) ×
 *     timing), así que un valor alto puede venir solo de reversal_quality y no
 *     debe usarse aislado como confirmación de continuación tendencial.
 *   - Microstructure entrega scores continuos de 0 a 1, aunque dos nombres
 *     digan "detected" o "probability": no son booleanos. Mide fricción de
 *     ticks y presión de velas en Forex OTC; no observa flujo institucional.
 *   - Los tres clusters comparten motores: GARCH (los tres), orderflow
 *     (ImpulseForce y Microstructure usan `liquidity_absorption_normalized`;
 *     EntryPrecision usa el orderflow de imbalance), entropía y z-score
 *     (EntryPrecision y Microstructure). Sus valores no son evidencia
 *     independiente entre sí, y el régimen GARCH tampoco lo es frente al
 *     VolatilityOrchestrator.
 *   - Se asume que los tres clusters corren en M5 (ImpulseForce lo declara;
 *     EntryPrecision y Microstructure indican "M5 / M15").
 *
 * REGLAS DEL SISTEMA
 *   - Síncrono: sin await.
 *   - snapshotId pasa intacto.
 */

// Ajustar las rutas si el archivo no queda junto a los clusters.
import type { ImpulseForceClusterOutput } from '../../../advanced/EURUSD/ENSAMBLE_OPERACION/ImpulseForceCluster';

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE EntryPrecision y Microstructure
// Ambos clusters devuelven `Record<string, any> | null`, sin tipo: el contrato
// de cada uno se declara aquí con los nombres reales de su salida.
// ═══════════════════════════════════════════════════════════════════════

/** EntryPrecisionCluster — 4 campos, todos de 0 a 1. */
export interface EntryPrecisionMetadata {
  /** sqrt(max(breakout_quality, reversal_quality) × execution_timing_score). No usar aislado. */
  entry_quality_score: number;
  breakout_quality: number;
  reversal_quality: number;
  execution_timing_score: number;
}

/** MicrostructureCluster — 4 scores continuos de 0 a 1 (no son booleanos). */
export interface MicrostructureMetadata {
  fakeout_probability: number;
  manipulation_risk: number;
  absorption_detected: number;
  liquidity_trap_risk: number;
}

// ═══════════════════════════════════════════════════════════════════════
// METADATA ANALIZADA QUE SE EXPONE, POR CLUSTER
// Cada lista usa nombres reales del contrato de salida del cluster: si un
// nombre no existe, TypeScript falla al compilar.
// ═══════════════════════════════════════════════════════════════════════

const IMPULSE_ANALYZED_KEYS = [
  'impulse_side',
  'entry_force_score',
  'execution_speed',
  'efficiency_ratio',
  'continuation_capacity',
  'exhaustion_risk',
  'exhaustion_detected',
  'force_state',
  'is_impulse_ready',
  'remaining_potential_pips',
  'projected_run_pips',
  'trigger_data',
  'impulse_data',
] as const satisfies readonly (keyof ImpulseForceClusterOutput)[];

const ENTRY_PRECISION_ANALYZED_KEYS = [
  'entry_quality_score',
  'breakout_quality',
  'reversal_quality',
  'execution_timing_score',
] as const satisfies readonly (keyof EntryPrecisionMetadata)[];

const MICROSTRUCTURE_ANALYZED_KEYS = [
  'fakeout_probability',
  'manipulation_risk',
  'absorption_detected',
  'liquidity_trap_risk',
] as const satisfies readonly (keyof MicrostructureMetadata)[];

// ═══════════════════════════════════════════════════════════════════════
// CONTRATO DE SALIDA — ordenado por cluster (solo metadata analizada)
// ═══════════════════════════════════════════════════════════════════════

export type ImpulseMetadata = Pick<
  ImpulseForceClusterOutput,
  (typeof IMPULSE_ANALYZED_KEYS)[number]
>;

export interface TriggerOrchestratorOutput {
  snapshotId: string;
  /** ImpulseForceCluster — candidato a gatillo y fuerza del impulso. */
  impulse: ImpulseMetadata | null;
  /** EntryPrecisionCluster — calidad y timing de la entrada. */
  entryPrecision: EntryPrecisionMetadata | null;
  /** MicrostructureCluster — fricción y riesgos microestructurales. */
  microstructure: MicrostructureMetadata | null;
}

export interface TriggerOrchestratorInput {
  snapshotId: string;
  impulse?: ImpulseForceClusterOutput | null;
  entryPrecision?: Record<string, any> | null;
  microstructure?: Record<string, any> | null;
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
// ORQUESTADOR
// ═══════════════════════════════════════════════════════════════════════

export class TriggerOrchestrator {
  /**
   * Salida COMPLETA de cada cluster del ciclo actual, tal cual llegó.
   * Privada: no se expone. Nada se descarta ni se copia.
   */
  private readonly inside: {
    impulse: ImpulseForceClusterOutput | null;
    entryPrecision: Record<string, any> | null;
    microstructure: Record<string, any> | null;
  } = { impulse: null, entryPrecision: null, microstructure: null };

  public orchestrate(input: TriggerOrchestratorInput): TriggerOrchestratorOutput {
    const { snapshotId, impulse, entryPrecision, microstructure } = input;

    // La salida completa del ciclo anterior se reemplaza por la del ciclo actual.
    this.inside.impulse = impulse ?? null;
    this.inside.entryPrecision = entryPrecision ?? null;
    this.inside.microstructure = microstructure ?? null;

    // Solo la metadata analizada sale en el contrato de salida.
    return {
      snapshotId,
      impulse: impulse
        ? pickKeys<ImpulseForceClusterOutput, (typeof IMPULSE_ANALYZED_KEYS)[number]>(
            impulse,
            IMPULSE_ANALYZED_KEYS,
          )
        : null,
      entryPrecision: entryPrecision
        ? (pickKeys<EntryPrecisionMetadata, keyof EntryPrecisionMetadata>(
            entryPrecision,
            ENTRY_PRECISION_ANALYZED_KEYS,
          ) as EntryPrecisionMetadata)
        : null,
      microstructure: microstructure
        ? (pickKeys<MicrostructureMetadata, keyof MicrostructureMetadata>(
            microstructure,
            MICROSTRUCTURE_ANALYZED_KEYS,
          ) as MicrostructureMetadata)
        : null,
    };
  }
}

export default TriggerOrchestrator;
