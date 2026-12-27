/**
 * Capa6Contracts.ts
 * ===============================================================================
 * CONTRATOS OFICIALES DE ENTRADA Y SALIDA DE CAPA 6 (NEXUS EUR/USD SCALPING M5)
 * ===============================================================================
 * Define las interfaces soberanas que conectan:
 *   - Orquestadores Capa 5 -> Capa5Output
 *   - EURUSD_SignalRouter -> Capa6Pipeline
 *   - Capa6Pipeline -> Capa6TechnicalDecision -> Capa 7 (ScalpingEngineRISK)
 * ===============================================================================
 */

export type Side = 1 | -1;
export type TargetId = 'TP1' | 'TP2' | 'TP3';

export interface GeometricPath {
  tp1_micro_scalp_pips: number;
  tp2_standard_scalp_pips: number;
  tp3_expansion_scalp_pips: number;
  sl_structural_pips: number;
  immediate_barrier_type: 'FVG' | 'PIVOTE' | null;
  delta_gap_next_wall_pips: number;
}

export interface StructureGeometricState {
  bullish_path: GeometricPath;
  bearish_path: GeometricPath;
  nearest_resistance_pips: number;
  nearest_support_pips: number;
  is_unmapped_ath: boolean;
  confluence_density_score: number;
  min_sl_allowed_pips: number;
  macro_wall_hardness: number;
  tactical_breakout_probability: number | null;
  tactical_reversal_risk: number | null;
  macro_liquidity_bias: 'BULL' | 'BEAR' | 'NEUTRAL' | null;
  institutional_absorption_risk: number | null;
  institutional_pressure: number | null;
  sweep_probability: number;
  sr_level_behavior?: 'HOLD' | 'BREAK' | 'FAKE_BREAK' | null;
  sr_rejection_signal?: number | null;
  sr_zone_width_pips?: number | null;
  available_liquidity_space_pips?: number | null;
  active_fvg_barriers?: any[];
}

export interface KineticMomentumState {
  impulse_mass_atr: number;
  impact_type: 'PORRA_INSTITUCIONAL' | 'MARTILLO_RETAIL' | 'INERCIA_NEUTRA';
  can_break_minor_walls: boolean;
  kinetic_bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  candle_trigger_quality: number;
  is_solid_breakout_candle: boolean;
  signal_to_noise_ratio: number;
  speed_acceleration_ratio: number;
  kinetic_phase: 'SQUEEZE' | 'EXPANSION_ACTIVA' | 'DESACELERACION';
  cargo_freshness: 'CALIDAD_SUPREMA' | 'COMIDA_BUENA_NORMAL' | 'CARGA_PICHE_DANADA';
  orderflow_pressure_score: number;
  entry_quality_score: number;
  execution_timing_score: number;
  fakeout_probability: number;
  liquidity_trap_risk: number;
  absorption_detected: number;
  manipulation_risk: number;
  execution_viability_score?: number;
  pivot_highs_count?: number;
  pivot_lows_count?: number;
  // Campos de pierna de impulso integrados desde MomentumInertiaEngineV1
  impulse_bars?: number | null;
  impulse_leg_pips?: number | null;
  velocity_pips_per_bar?: number | null;
  impulse_is_degraded?: boolean | null;
}

export interface CycleDiscountState {
  cycle_turning_score: number;
  trend_exhaustion_risk: 'FRESCO' | 'MADURO' | 'AGOTAMIENTO_EXTREMO';
  is_safe_for_expansion: boolean;
  price_location_zone: 'PREMIUM_EXTREMO' | 'PREMIUM' | 'EQUILIBRIO' | 'DISCOUNT' | 'DISCOUNT_EXTREMO' | null;
  fibonacci_range_pct: number | null;
  vwap_deviation_atr: number;
  trigger_cycle_compatibility: 'FRESH_EXPANSION_CANDLE' | 'MADURE_TREND_CANDLE' | 'CLIMAX_EXHAUSTION_CANDLE';
  is_climax_reversal_risk: boolean;
  market_toxicity_level: number;
  tail_risk_expansion: boolean;
  is_tradeable: boolean;
  chaos_detected: boolean;
  tradeability_score: number;
  mean_reversion_pressure_score: number;
  cycle_phase: 'ACCUMULATION' | 'MARKUP' | 'DISTRIBUTION' | 'MARKDOWN' | 'TRANSITION';
  phase_strength: number;
  cycle_confidence: number;
  fragile_trend_detected: boolean;
  trade_life_expectancy: number;
  volatility_squeeze_active: boolean;
  macro_volatility_state: 'COMPRESION' | 'NORMAL' | 'EXPANSION' | 'EXTREMA';
  macro_volatility_expansion_risk: number;
  trend_state?: 'TRENDING' | 'CHOPPY_OR_RANGING' | 'TERMINAL';
  expected_move_potential?: number;
  expected_move_duration?: number;
  trend_conflict?: number;
  trend_stability?: number | null;
  mss_detected?: boolean;
  mss_type?: 'BULLISH' | 'BEARISH' | 'NONE';
  reversion_velocity?: number | null;
  higher_tf_trend_context?: 'ALIGNED' | 'DIVERGENT' | 'NEUTRAL';
}

export interface MacroDirectionalState {
  dominant_direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  net_directional_vector: number;
  consensus_strength_score: number;
  htf_alignment: 'ALIGNED' | 'DIVERGENT' | 'NEUTRAL';
  m5_m15_concurrence: boolean;
  m5_h1_concurrence: boolean;
  is_counter_trend_scalp: boolean;
  operational_conviction: number;
  tactical_momentum_strength: number;
  macro_trend_strength: number;
  flow_direction_alignment: boolean | null;
  direction_acceleration?: number;
  direction_continuity?: number;
  direction_reversal_pressure?: number;
 direction_conflict?: number;   
  trigger_confirmed?: boolean;
  micro_force_score?: number;
  micro_impulse_pips?: number;
  context_bias?: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  trend_exhaustion?: 'FRESCO' | 'MADURO' | 'AGOTADO';
  projected_length?: 'CORTA' | 'MEDIA' | 'LARGA';
  inertia_strength_score?: number;
  is_quality_impulse?: boolean;
}

export type StandardizedC1Payload = Readonly<object>;

export interface Capa6InputPayload {
  structure_state: StructureGeometricState;
  execution_state: KineticMomentumState;
  trend_state: CycleDiscountState;
  direction_state: MacroDirectionalState;
  c1_payload: StandardizedC1Payload;
}

export interface Capa6TechnicalDecision {
  action: 'BUY' | 'SELL';
  symbol: 'EURUSD';
  technical_limits: {
    sl_range_pips: { min: number; max: number };
    tp_range_pips: { min: number; max: number };
    recommended_rr: number;
  };
  style?: string;
  trail?: any;
}

export type Capa6Result = Capa6TechnicalDecision | null;

/**
 * Consolidado generado por los orquestadores de Capa 5.
 * Entregado por EURUSD_SignalRouter directamente a Capa6Pipeline.
 */
export interface Capa5Output {
  structure:      StructureGeometricState | any;
  execution:      KineticMomentumState | any;
  trend:          CycleDiscountState | any;
  pullback_trend?: any;
  pullback?:      any;
  direction:      MacroDirectionalState;
  reversion?:     any;
  volatility?:    any;
  trigger?:       any;
  liquidity:      any;
  risk:           any;
  c1_payload:     StandardizedC1Payload | undefined;
  snapshotId?:    string | null;
  ngeo05_context?: any;
  narrador_global_context?: any;
}

// Aliases para compatibilidad con ScalpingEngineRISK
export type StructureOrchestratorOutput = StructureGeometricState;
export type ExecutionOrchestratorOutput = KineticMomentumState;
export type TrendState                  = CycleDiscountState;
export type LiquidityOrchestratorOutput = Record<string, any>;
export type RiskState                   = Record<string, any>;
