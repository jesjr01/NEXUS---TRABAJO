import type { DirectionalClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/DirectionalCluster';
import type { ImpulseForceClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/ImpulseForceCluster';

export type ModelDomain = 'basic' | 'combined' | 'cuantitativos' | 'ai';
export type ModelCategory = 'Basic' | 'Volatility' | 'Trend' | 'Statistical' | 'Volume' | 'Combined' | 'Custom' | 'Universales' | 'EURO_USD' | 'GBP_USD' | 'BTC_USD' | 'S_P500' | 'Structure' | 'Experimental' | 'NeuralNetworks' | 'Ensemble';

export type MarketRegimeType = 'TRENDING' | 'RANGING' | 'HIGH_VOLATILITY' | 'LOW_VOLATILITY' | 'BREAKOUT_EXPANSION' | 'REVERSAL_EXHAUSTION' | 'MANIPULATION_HUNT' | 'TRANSITION';


export interface MarketData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  source: 'simulated' | 'mt5';
}

export interface ModelPrediction {
  direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  confidence: number; // 0 to 100
  value?: number;
  metadata?: Record<string, any>;
  generatedAt?: number;
  status?: 'active' | 'inactive' | 'starved';
}

export interface IModel {
  id: string;
  name: string;
  domain: ModelDomain;
  category: ModelCategory;
  version: string;
  status: 'active' | 'inactive';
  parameters: Record<string, any>;
  metadata?: {
    category: string;
    [key: string]: any;
  };

  load(): Promise<void> | void;
  predict(data: any[]): ModelPrediction | null;
  update(newData: any): void;
  release(): void;
}

// ═══════════════════════════════════════════════════
// CLÚSTERES MAESTROS UNIVERSALES — CAPA 4
// Creados: 2026-06-12
// Variables verificadas en código fuente. Cero teoría.
// ═══════════════════════════════════════════════════

export interface MarketQualityCluster {
  market_quality_score: number | null;            // 0-1. null si datos insuficientes
  is_tradeable: boolean;                          // false si higuchi=CHAOTIC o perm=RANGE
  chaos_detected: boolean;                        // true si hig.metadata.regime === 'CHAOTIC'
  signal_quality: 'HIGH' | 'MEDIUM' | 'LOW' | null; // de hig.metadata.signalQuality
}

export interface SystemicRiskCluster {
  systemic_risk_score: number | null;             // 0-1
  volatility_regime: string | null;               // de garch.metadata.regime
  tail_risk_active: boolean | null;               // de varRisk.metadata.tail_risk (boolean, NO número)
  expected_drawdown: number | null;               // de mc.metadata.drawdown_estimate (negativo)
  black_swan_risk: boolean;                       // EXTREME_VOLATILITY && tail_risk===true
}

export interface TradeLifeCluster {
  trade_life_expectancy: number | null;           // 0-1 (proporción de horizon=50 aprovechable)
  directional_energy: number | null;              // |prob_up - prob_down|
  persistence_factor: number | null;              // derivado de hurst.value real
  chaos_penalty: number | null;                   // de perm.value (hNorm 0-1)
  drawdown_exposure: number | null;               // de mc.metadata.drawdown_estimate
}

// ═══════════════════════════════════════════════════
// CLÚSTERES ADICIONALES CAPA 4 — FASE 2
// Creados: 2026-06-15
// Variables verificadas en código fuente. Cero teoría.
// ═══════════════════════════════════════════════════

export interface FractalTrendQualityCluster {
  fractal_trend_quality_score: number | null;  // 0-1. null si motores insuficientes
  trend_stability: number | null;              // de mfdfa.metadata.scaleStability (R²) — MFDFAHurstModelV1.ts línea 169
  multi_scale_alignment: boolean | null;       // true si mfdfa.metadata.regime === clasificación de hurst.value
  fragile_trend_detected: boolean | null;      // true si scaleStability < 0.5 && H < 0.6
  fractal_confidence: number | null;           // de mfdfa.metadata.fluctuationStrength — línea 170
}

export interface MeanReversionPressureCluster {
  mean_reversion_pressure_score: number | null; // 0-1. null si motor principal ausente
  deviation_extreme: boolean | null;            // true si inefi.metadata.state === 'EXTREME' — InefficiencyDetectionModelV1.ts línea 137
  exhaustion_probability: number | null;        // de zscore.metadata.pei — ZScoreEngineV1.ts línea 160
  correction_risk: number | null;               // de zscore.metadata.stat_distance normalizado — línea 159
  reversion_velocity: number | null;            // de inefi.metadata.deltaZ — línea 135
}

export type { DirectionalClusterOutput, DirectionalBias } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/DirectionalCluster';
export type { ImpulseForceClusterOutput, ImpulseSide, ForceState } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/ImpulseForceCluster';
export type { OperationalTrendClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalTrendCluster';
export type { OperationalStructureClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalStructureCluster';
export type { OperationalReversalClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalReversalCluster';

import type { OperationalTrendClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalTrendCluster';
import type { OperationalStructureClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalStructureCluster';
import type { OperationalReversalClusterOutput } from '../models/advanced/EURUSD/ENSAMBLE_OPERACION/OperationalReversalCluster';

export interface UniversalClusterOutput {
  directional:             DirectionalClusterOutput | null;
  impulse_force:           ImpulseForceClusterOutput | null;
  operational_trend:       OperationalTrendClusterOutput | null;
  operational_structure:   OperationalStructureClusterOutput | null;
  operational_reversal:    OperationalReversalClusterOutput | null;
  market_quality:          MarketQualityCluster | null;
  systemic_risk:           SystemicRiskCluster | null;
  trade_life:              TradeLifeCluster | null;
  fractal_trend_quality:   FractalTrendQualityCluster | null;    // [FASE 2 — 2026-06-15]
  mean_reversion_pressure: MeanReversionPressureCluster | null;  // [FASE 2 — 2026-06-15]
  computed_at:             number;                               // Date.now()
}
