/**
 * PipelineTrail.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * Trail unificado de Capa 6 para auditoría forense.
 * Une las salidas de K1 y K2 en un único expediente que se registra en Caja Negra.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type { K1Output } from './K1Types';
import type { K2Output } from './K2Types';

export type PipelineStatus =
  | 'EMITTED'                    // K1 emitió y K2 construyó con modelo calibrado
  | 'EMITTED_WITH_FLOOR'         // K1 emitió y K2 construyó con piso fijo (modelo null)
  | 'HOLD_K1'                    // K1 rechazó legítimamente (dirección, convicción, toxicidad)
  | 'REJECTED_GEOMETRY'          // K1 emitió pero K2 paró por null crítico o RR insuficiente
  | 'INPUT_INVALID';             // Capa5Output corrupto o incompleto

export interface PipelineNeuronError {
  questionId: string;
  error: string;
}

export interface PipelineNeuronSummary {
  id: string;
  interpretation: string;
  value: any;
  confidence: number;
  implications: string[];
  nullReason?: string;
  metadata?: Record<string, any> | null;
}

export interface NGeo05PipelineAudit {
  snapshotId: string;
  assessment_status: 'COMPLETE' | 'NOT_AVAILABLE';
  verdict: 'ROMPE' | 'NO_ROMPE' | 'NOT_AVAILABLE';
  wallSelection:
    | 'FIRST_WALL'
    | 'SECOND_WALL'
    | 'FALLBACK_FIRST_WALL_NO_SECOND'
    | 'NO_SECOND_WALL_AFTER_BREAKOUT'
    | 'NO_EXECUTABLE_WALL_AHEAD'
    | 'NOT_APPLICABLE_K1_HOLD';
  breakoutAuthority?: 'N_GEO_05' | 'L01_EXPANSION_BREAKOUT' | 'L02_EXPANSION_BREAKOUT';
  k1Action: 'BUY' | 'SELL' | 'HOLD' | null;
  firstWallRef: string | null;
  removedRefs: string[];
  output: Record<string, any> | null;
}

export interface PipelineTrail {
  traceId: string;
  timestamp: number;
  finalStatus: PipelineStatus;

  // Ejecución de neuronas
  neuronsExecuted: number;
  neuronErrors: PipelineNeuronError[];
  neuronas?: PipelineNeuronSummary[];

  // Salidas por capa
  k1Output: K1Output | null;
  k2Output: K2Output | null;
  ngeo05Audit?: NGeo05PipelineAudit | null;

  // Motivo de rechazo (si aplica)
  rejectCode?: string;
  rejectDetail?: string;

  // Métricas
  durationMs: number;
}
