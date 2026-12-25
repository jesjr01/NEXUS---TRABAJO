export type IndicatorParam = {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'select';
  value: any;
  options?: string[];
  description?: string;
};

export type Indicator = {
  id: string;
  name: string;
  status: 'active' | 'inactive' | 'error';
  lastSync: string;
  type: 'trend' | 'oscillator' | 'volume' | 'custom';
  params: IndicatorParam[];
};

export type HyperParam = {
  name: string;
  type: 'number' | 'select';
  value: any;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
};

export type MathModel = {
  id: string;
  name: string;
  type: 'Oscillator' | 'Volatility' | 'Trend' | 'Regime' | 'Volume';
  status: 'active' | 'inactive';
  confidence: number;
  lastCalculated: string;
  params: HyperParam[];
};

export type SignalHistory = {
  id: string;
  timestamp: string;
  pair: string;
  timeframe?: string;
  action: 'BUY' | 'SELL' | 'WAIT';
  entry: number;
  tp: number;
  sl: number;
  pips: number;
  confidence: number;
  source: 'MATH' | 'ENSEMBLE';
  status: 'ACTIVE' | 'EXPIRED' | 'CLOSED' | 'WIN' | 'LOSS' | 'BREAK-EVEN';
  exitPrice?: number;
  evaluationTime?: string;
  
  // New Audit Fields
  pipsTarget?: number;
  pipsRealized?: number;
  mathModelId?: string;
  synergyScore?: number;
  auditResult?: 'WIN' | 'LOSS' | 'BREAK-EVEN' | 'PENDING';
  metadata?: any;

  // Extensiones visuales del Dashboard
  slPips?: number;
  tpPips?: number;
  riskAmount?: number;
};

export type UserProfile = {
  id: string;
  name: string;
  avatar: string;
  role: string;
  joinedAt: string;
  experienceLevel?: 'Principiante' | 'Intermedio' | 'Avanzado' | 'Institucional';
  timezone?: string;
};

export type Settings = {
  theme: 'dark' | 'light';
  language: 'es' | 'en';
  userProfile: UserProfile;
  apiKeys: {
    gemini: string;
  };
  engine: {
    manualApprovalOverride: boolean;
    signalConfidenceThreshold: number; // Umbral de confianza vinculante
    minVolatility: number;             // Filtro de volatilidad mínima
    auditFrequency: number;            // Segundos entre ciclos de auditoría
    maxSimultaneousSignals: number;    // Límite de señales activas simultáneas
    conflictTolerance: 'STRICT' | 'RELAXED'; // Modo de tolerancia a conflictos entre capas
    qualityScoreMin: number;
    conflictPenaltyMultiplier: number;
    ambiguityDeltaMinimum: number;
    maxVolatilityZ: number;
    mtfContraryPenalty: number;
  };
  motorWeights?: MotorWeights;
  multiTimeframeContext?: any;
};

export interface MotorWeights {
  w01_urgencyHigh: number; w02_urgencyMedium: number; w03_explosionNow: number;
  w04_degVol: number; w05_degStr: number; w06_trapCoef: number; w07_degMic: number;
  w08_blackSwan: number; w09_noiseCrit: number; w10_oppQual: number; w11_oppVol: number;
  w12_oppTail: number; w13_oppNoise: number; w14_ddRisk: number; w15_oppHigh: number;
  w16_macWeight: number; w17_tacWeight: number; w18_micWeight: number; w19_bull: number;
  w20_bear: number; w21_range: number; w22_hurstRev: number; w23_exhRev: number;
  w24_compTac: number; w25_compBonus: number; w26_brkKinetic: number; w27_fragNorm: number;
  w28_fragExt: number; w29_expTac: number; w30_baseRsk: number; w31_consMul: number;
  w32_agrMul: number; w33_toxW: number; w34_trapW: number; w35_oppBst: number;
  w36_trndBst: number; w37_alnBst: number; w38_ddW: number; w39_clampMax: number;
  w40_clampMin: number; w41_adjPips: number; w42_expSec: number;
  w_lockThreshold: number;
  w_windowConfThreshold: number;
  w_requireNowWindow: number;
  w_permissiveMode: number;
}

export const DEFAULT_MOTOR_WEIGHTS: MotorWeights = {
  w01_urgencyHigh: 0.75, w02_urgencyMedium: 0.40, w03_explosionNow: 0.70,
  w04_degVol: 0.70, w05_degStr: 0.85, w06_trapCoef: 0.5, w07_degMic: 0.85,
  w08_blackSwan: 0.6, w09_noiseCrit: 0.75, w10_oppQual: 0.30, w11_oppVol: 0.25,
  w12_oppTail: 0.25, w13_oppNoise: 0.20, w14_ddRisk: 0.70, w15_oppHigh: 0.75,
  w16_macWeight: 0.35, w17_tacWeight: 0.35, w18_micWeight: 0.30, w19_bull: 0.15,
  w20_bear: -0.15, w21_range: 0.25, w22_hurstRev: -0.3, w23_exhRev: 0.60,
  w24_compTac: 0.2, w25_compBonus: 0.2, w26_brkKinetic: 0.3, w27_fragNorm: 0.20,
  w28_fragExt: 0.30, w29_expTac: 0.2, w30_baseRsk: 1.0, w31_consMul: 0.75,
  w32_agrMul: 1.25, w33_toxW: 0.8, w34_trapW: 0.5, w35_oppBst: 0.4,
  w36_trndBst: 0.2, w37_alnBst: 0.4, w38_ddW: 0.7, w39_clampMax: 3.0,
  w40_clampMin: 0.25, w41_adjPips: 3, w42_expSec: 30,
  w_lockThreshold: 0.30,
  w_windowConfThreshold: 0.50,
  w_requireNowWindow: 1,
  w_permissiveMode: 0
};
