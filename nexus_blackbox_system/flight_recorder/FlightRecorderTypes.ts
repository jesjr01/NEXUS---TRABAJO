/**
 * FlightRecorderTypes.ts
 *
 * Definiciones de tipos estrictos para la Grabadora de Vuelo Cuantitativa (QFR v4.0).
 * Diseñado específicamente para auditoría de alta densidad (100-500+ velas) con IAs.
 * Cubre el espectro íntegro de Capa 0 a Capa 7 y métricas comerciales MT5.
 */

export interface C0Candle {
  time: string | number; // Timestamp de la barra en MT5
  open: number;          // Precio de apertura
  high: number;          // Precio máximo
  low: number;           // Precio mínimo
  close: number;         // Precio de cierre / precio en evaluación
  volume?: number;       // Volumen de ticks

  // Métricas geométricas de vela calculadas en pips
  body_p?: number;       // Tamaño del cuerpo en pips
  upper_wick_p?: number; // Mecha superior en pips
  lower_wick_p?: number; // Mecha inferior en pips
  body_dir?: 'BULLISH' | 'BEARISH' | 'DOJI';
  spread_p?: number;     // Spread al momento de la vela

  // Contexto multitemporal de marcos superior e inferior
  mayor_bias?: string;   // Sesgo en temporalidad MAYOR (ej. H1)
  menor_bias?: string;   // Sesgo en temporalidad MENOR (ej. M1)
}

export interface C1Harvest {
  atr?: number;          // Tamaño real de la vela en pips (atr_pips legacy)
  atr_p?: number;        // Tamaño real de la vela en pips (v4.0)
  vol_z?: number;        // Z-score de volatilidad robusto (MAD)
  ratio?: number;        // Ratio de compresión/expansión (atr_ratio)
  regime?: string;       // Régimen de mercado oficial (TRENDING, RANGING, etc.)
  conf?: number;         // Confianza estadística del régimen [0.0, 1.0]
}

export interface C2C3EnginesSummary {
  mom_score?: number;    // Score agregado de Momentum e Inercia
  liq_score?: number;    // Score agregado de Liquidez y Volumen
  eff_score?: number;    // Score de Eficiencia y Ruido de Mercado
  trend_score?: number;  // Score de Tendencia y Soporte/Resistencia
}

export interface C4ClustersSummary {
  cluster_bias?: string; // Sesgo dominante de los clústeres
  agreement?: string;    // Nivel de acuerdo ('HIGH' | 'MODERATE' | 'CONFLICT')
  mayor_align?: boolean; // Alineación confirmada con marco mayor
}

export interface C5Landscape {
  // Espacios estructurales libres (pips) H1 / M15 / M5
  space?: {
    h1: [number | null, number | null];
    m15: [number | null, number | null];
    m5: [number | null, number | null];
  };
  // Tendencias por marco temporal
  trend?: {
    h1?: string | null;
    m15?: string | null;
    m5?: string | null;
  };
  // Dirección operacional M5
  dir_m5?: {
    dir?: string | null;
    score?: number | null;
    clear?: boolean | null;
  };
  // Eventos de clústeres C5 antes de neuronas
  pb_cluster?: {
    m5_phase?: string | null;
    m15_phase?: string | null;
    dir?: string | null;
    id?: string | null;
  } | null;
  rv_cluster?: {
    m5_phase?: string | null;
    m15_phase?: string | null;
    dir?: string | null;
    zone?: string | null;
    id?: string | null;
  } | null;
  // Estado del trigger e impulso M5
  trigger?: {
    ready?: boolean;
    side?: string | null;
    state?: string | null;
    micro_ok?: boolean;
    micro_dir?: string | null;
    timing?: number | null;
  };
  // Entorno de riesgo operacional
  risk_env?: string | null;

  // Campos legacy de compatibilidad
  space_res?: number | null;
  space_sup?: number | null;
  exhaust?: number;
  m15_risk?: number;
  obs?: string[];
  m1_geom?: any;
  m2_kinetic?: any;
  m3_cycle?: any;
  m4_macro?: any;
}

export interface C6NeuronSummaryRow {
  id: string;
  status: string;
  verdict: string;
  reason: string | null;
  failed_checks: Array<{ name: string; actual: any; expected?: string }>;
}

export interface C6Decision {
  verdict: 'APPROVE' | 'VETO' | 'REJECT';
  side: 'BUY' | 'SELL' | 'NONE';
  gate?: string | null;
  gate_delta?: number | null;
  neurons?: C6NeuronSummaryRow[];
  k1?: {
    action?: string | null;
    conviction?: number | null;
    tp_ambition?: string | null;
    reject_code?: string | null;
    reason?: string | null;
  };
  k2?: {
    status?: string | null;
    sl_p?: number | null;
    tp_p?: number | null;
    rr?: number | null;
    wall_p?: number | null;
  } | null;
  // Campos legacy de compatibilidad
  score_raw?: number;
  score_adj?: number | null;
  p_tech?: number;
  p_calib?: number;
  ev?: number;
  dyn_thresh?: number;
  dish?: string;
  floor_active?: boolean;
}

export interface C7Geometry {
  lot: number;
  sl_p: number;
  tp_p: number;
  rr: number;
  spread_p: number;
  risk_equity_pct?: number; // % de capital arriesgado
}

export interface ExecutionDrift {
  sl_mt5: number;
  tp_mt5: number;
  slippage_p: number;
}

export interface TradeOutcome {
  result: 'WIN_TP' | 'LOSS_SL' | 'TIMEOUT' | 'MANUAL';
  pips: number;
  mae_p: number;
  mfe_p: number;
  dur_s: number;
  post_run_p?: number;
}

export type FlightRecordStatus = 
  | 'VETO_PRE_TRADE' 
  | 'REJECT_FILTER' 
  | 'APPROVED_PENDING' 
  | 'CLOSED_WIN' 
  | 'CLOSED_LOSS' 
  | 'CLOSED_TIMEOUT'
  | 'WARMUP_BLOCKED'
  | 'WARMUP_INCOMPLETE';

export interface FlightRecordRow {
  trace_id: string;
  timestamp: string;
  symbol: string;
  status: FlightRecordStatus;
  c0?: C0Candle | null;      // [CAPA 0] Vela física real con desglose de mechas y multitemporal
  c1: C1Harvest;             // [CAPA 1] Contexto de régimen y volatilidad
  c2_c3?: C2C3EnginesSummary;// [CAPA 2 & 3] Resumen sintético de motores
  c4?: C4ClustersSummary;    // [CAPA 4] Consenso de clústeres
  c5: C5Landscape;           // [CAPA 5] M1 a M4 nuevos orquestadores
  c6: C6Decision;            // [CAPA 6] K1 fusor y Edge cuantitativo
  c7: C7Geometry | null;     // [CAPA 7] Geometría de riesgo y lotaje
  drift: ExecutionDrift | null;
  outcome: TradeOutcome | null;
}

export interface DailySummaryMetrics {
  total_ticks_evaluated: number;
  total_approved: number;
  total_vetoed_j0: number;
  total_rejected_k1: number;
  approval_rate_pct: number;
}

export interface CommercialPerformance {
  trades_executed: number;
  wins: number;
  losses: number;
  win_rate_pct: number;
  net_pips_realized: number;
  profit_factor: number;
  avg_trade_duration_sec: number;
  avg_mae_pips: number;
  avg_mfe_pips: number;
}

export interface DailySummary {
  date: string;
  symbol: string;
  engine_version: string;
  metrics: DailySummaryMetrics;
  commercial_performance: CommercialPerformance;
  rejection_histogram: Record<string, number>;
  dish_distribution: Record<string, number>;
  tactical_conviction_rescues: number;
  anomalous_tickets_flagged: Array<{
    trace_id: string;
    anomaly: string;
    details: string;
  }>;
}
