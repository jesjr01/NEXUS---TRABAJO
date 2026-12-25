// ============================================================================
// NQCL-6 — ADAPTATION CONFIG STORE
// ============================================================================
// Almacén central de configuración dinámica del pipeline.
// TradingEngineService.evaluateSignals() lee aquí ANTES de construir enrichedSettings.
// Si el store no tiene configuración → usa valores por defecto del pipeline.
//
// PUNTO DE LECTURA: TradingEngineService.evaluateSignals()
// PUNTO DE ESCRITURA: ThresholdAdapter (ajuste automático con límites)
// ACTIVACIÓN: Fase 5 (lectura disponible desde Fase 0 con valores por defecto)
// ============================================================================

export interface AdaptationThresholds {
  signalConfidenceThreshold: number;   // C6 — umbral mínimo de confianza
  qualityScoreMin:           number;   // C7 — score mínimo para aprobar trade
  conflictPenaltyMultiplier: number;   // C7 — penalización por conflicto MTF
  mtfContraryPenalty:        number;   // C7 — penalización por señal contraria
  maxVolatilityZ:            number;   // C1 — volatilidad máxima tolerable
}

export interface AdaptationLimits {
  signalConfidenceThreshold: { min: number; max: number };
  qualityScoreMin:           { min: number; max: number };
  conflictPenaltyMultiplier: { min: number; max: number };
}

export interface AdaptationConfig {
  version:      string;
  lastAdapted:  number | null;
  thresholds:   AdaptationThresholds;
  limits:       AdaptationLimits;
}

// ─────────────────────────────────────────────────────────────────────────────
// VALORES POR DEFECTO — Coinciden con los valores hardcoded del pipeline actual
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_CONFIG: AdaptationConfig = {
  version:     '1.0.0',
  lastAdapted: null,
  thresholds: {
    signalConfidenceThreshold: 0.72,
    qualityScoreMin:           22,
    conflictPenaltyMultiplier: 0.85,
    mtfContraryPenalty:        0.85,
    maxVolatilityZ:            3.0,
  },
  limits: {
    signalConfidenceThreshold: { min: 0.60, max: 0.85 },
    qualityScoreMin:           { min: 15,   max: 35   },
    conflictPenaltyMultiplier: { min: 0.75, max: 0.95 },
  },
};

export class AdaptationConfigStore {
  private static config: AdaptationConfig = { ...DEFAULT_CONFIG };

  // ── Lectura principal (llamada por TradingEngineService en Fase 5) ────────
  public static getCurrent(): AdaptationThresholds {
    return AdaptationConfigStore.config.thresholds;
  }

  // ── Escritura controlada con validación de límites (ThresholdAdapter) ────
  public static applyThreshold(
    key:   keyof AdaptationThresholds,
    value: number
  ): boolean {
    const limits = (AdaptationConfigStore.config.limits as any)[key];
    if (limits && (value < limits.min || value > limits.max)) {
      console.warn(`[NQCL-6] Threshold ${key}=${value} fuera de límites [${limits.min}, ${limits.max}] — rechazado`);
      return false;
    }
    (AdaptationConfigStore.config.thresholds as any)[key] = value;
    AdaptationConfigStore.config.lastAdapted = Date.now();
    return true;
  }

  // ── Reset a valores por defecto ───────────────────────────────────────────
  public static reset(): void {
    AdaptationConfigStore.config = { ...DEFAULT_CONFIG };
    console.log('[NQCL-6] AdaptationConfigStore reset a valores por defecto');
  }

  public static getFullConfig(): AdaptationConfig {
    return AdaptationConfigStore.config;
  }

  public static wasAdapted(): boolean {
    return AdaptationConfigStore.config.lastAdapted !== null;
  }
}
