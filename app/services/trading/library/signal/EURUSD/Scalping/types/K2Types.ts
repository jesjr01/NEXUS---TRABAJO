/**
 * K2Types.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * Tipos de entrada/salida de K2 (Geometría — Lóbulo Izquierdo).
 * ═══════════════════════════════════════════════════════════════════════════════
 */

export type TargetId = 'TP1' | 'TP2' | 'TP3';

export interface TargetCandidate {
  id: TargetId;
  targetPips: number;
  stopPips: number;
  probability: number | null;
  rr: number;
  evGrossPips: number | null;
  geometryValid: boolean;
  reasons: string[];
}

export type K2Status =
  | 'OK'
  | 'OK_WITH_FLOOR'
  | 'STOP_GEOMETRY_NULL'
  | 'REJECT_FLOOR_RR_INSUFFICIENT'
  | 'REJECT_SL_TOO_WIDE'
  | 'REJECT_NO_SPACE'
  | 'REJECT_TP_TOO_SMALL';

export interface K2TechnicalLimits {
  sl_range_pips: { min: number; max: number };
  tp_range_pips: { min: number; max: number };
  recommended_rr: number;
}

/**
 * Metadata de calibración para auto-entrenamiento del modelo TP.
 * La Caja Negra acumula estas muestras para llegar a las 400 necesarias.
 */
export interface K2CalibrationMetadata {
  is_provisional: boolean;
  raw_projected_pips: number | null;
  wall_distance: number | null;
  wall_clipping_applied: boolean;
  final_tp: number | null;
  final_sl: number | null;
  final_rr: number | null;
}

export interface K2Trail {
  timestamp: number;
  side: 'BUY' | 'SELL';
  selectedPath: 'bullish' | 'bearish';

  slStructural: number | null;
  slMinimum: number | null;
  slFinal: number | null;

  tpCandidates: TargetCandidate[];
  selectedTarget: TargetId | null;

  modelAvailable: boolean;
  modelVersion: string | null;

  isProvisional: boolean;
  requiresAudit: boolean;

  reasons: string[];

  // [INTEGRACIÓN 2026-11-03] Metadata de calibración para auto-entrenamiento
  calibration: K2CalibrationMetadata;
}

export interface K2Output {
  status: K2Status;
  technical_limits?: K2TechnicalLimits;
  isProvisional: boolean;
  requiresAudit: boolean;
  trail: K2Trail;
}