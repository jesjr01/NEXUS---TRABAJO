// ============================================================================
// NQCL-6 — THRESHOLD ADAPTER — OPERATIVO
// ============================================================================
// Ajusta dinámicamente los umbrales del pipeline según régimen de mercado.
// Tabla de ajustes institucional por régimen de volatilidad.
// TODOS los cambios van a través de AdaptationConfigStore (con límites seguros).
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { AdaptationConfigStore, AdaptationThresholds } from './AdaptationConfigStore';
import { RegimeChangeDetector }                         from './RegimeChangeDetector';
import { TelemetryEngine }                              from '../05_telemetry/TelemetryEngine';

export interface ThresholdAdjustment {
  trigger:      string;
  changes:      Partial<AdaptationThresholds>;
  applied:      boolean;
  appliedCount: number;   // cuántos thresholds se aplicaron realmente
  reason:       string;
  market:       string;
  appliedAt:    number;
}

// ── TABLA INSTITUCIONAL DE AJUSTES POR RÉGIMEN ────────────────────────────────
// Valores dentro de los límites definidos en AdaptationConfigStore:
//   signalConfidenceThreshold: { min: 0.60, max: 0.85 }
//   qualityScoreMin:           { min: 15,   max: 35   }
//   conflictPenaltyMultiplier: { min: 0.75, max: 0.95 }
const REGIME_THRESHOLDS: Record<string, Partial<AdaptationThresholds>> = {
  'HIGH_VOL': {
    signalConfidenceThreshold: 0.78,   // Más selectivo en mercados erráticos
    qualityScoreMin:           27,     // DRE exige mayor calidad
    conflictPenaltyMultiplier: 0.80,   // Mayor penalización por conflicto MTF
  },
  'LOW_VOL': {
    signalConfidenceThreshold: 0.67,   // Más permisivo en mercados calmos
    qualityScoreMin:           19,     // DRE acepta más señales
    conflictPenaltyMultiplier: 0.90,   // Menor penalización por conflicto
  },
  'EXTREME_VOL': {
    signalConfidenceThreshold: 0.82,   // Modo defensivo máximo
    qualityScoreMin:           32,     // Solo señales de altísima calidad
    conflictPenaltyMultiplier: 0.75,   // Penalización máxima
  },
  'NORMAL_VOL': {
    signalConfidenceThreshold: 0.72,   // Valores por defecto
    qualityScoreMin:           22,
    conflictPenaltyMultiplier: 0.85,
  },
};

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

export class ThresholdAdapter {

  // ── Adaptación principal por mercado ──────────────────────────────────────
  public static adapt(market: string): ThresholdAdjustment {
    const regime   = RegimeChangeDetector.detect(market);
    const history50 = TelemetryEngine.getHistory(market, 50);
    const history20 = TelemetryEngine.getHistory(market, 20);
    const history100 = TelemetryEngine.getHistory(market, 100);

    // Métricas para triggers adicionales
    const approvalRate = history50.length > 0
      ? history50.filter(r => (r.dre as any)?.approved === true).length / history50.length
      : 1.0;
    const confAvgRecent = avg(history20.map(r => r.sfe?.probability ?? 0));
    const confAvgHist   = avg(history100.map(r => r.sfe?.probability ?? 0));

    const changes: Partial<AdaptationThresholds> = {};
    let appliedCount = 0;
    let trigger = 'NONE';
    let reason = 'Sin cambios requeridos';

    // ── TRIGGER 1: Cambio de régimen de volatilidad ────────────────────────
    if (regime.regimeChanged && regime.changeConfidence > 0.35) {
      trigger = 'REGIME_CHANGE';
      const targetThresholds = REGIME_THRESHOLDS[regime.currentRegime] ?? REGIME_THRESHOLDS['NORMAL_VOL'];
      for (const [key, value] of Object.entries(targetThresholds)) {
        const k = key as keyof AdaptationThresholds;
        const applied = AdaptationConfigStore.applyThreshold(k, value as number);
        if (applied) {
          (changes as any)[k] = value;
          appliedCount++;
        }
      }
      reason = `Régimen cambió de ${regime.historicalRegime} → ${regime.currentRegime} (conf: ${regime.changeConfidence.toFixed(2)})`;
    }
    // ── TRIGGER 2: DRE rechazando demasiadas señales ───────────────────────
    else if (approvalRate < 0.30 && history50.length >= 20) {
      trigger = 'LOW_APPROVAL_RATE';
      const current = AdaptationConfigStore.getCurrent();
      const newQuality = Math.max(15, current.qualityScoreMin - 2);
      const applied = AdaptationConfigStore.applyThreshold('qualityScoreMin', newQuality);
      if (applied) { changes.qualityScoreMin = newQuality; appliedCount++; }
      reason = `Approval rate bajo: ${(approvalRate * 100).toFixed(1)}% — reduciendo qualityScoreMin`;
    }
    // ── TRIGGER 3: Decaimiento de confianza de señales ────────────────────
    else if (confAvgHist > 0 && confAvgRecent < confAvgHist * 0.85 && history100.length >= 50) {
      trigger = 'CONFIDENCE_DECAY';
      const current = AdaptationConfigStore.getCurrent();
      const newConf = Math.max(0.60, current.signalConfidenceThreshold - 0.03);
      const applied = AdaptationConfigStore.applyThreshold('signalConfidenceThreshold', newConf);
      if (applied) { changes.signalConfidenceThreshold = newConf; appliedCount++; }
      reason = `Decay de confianza: ${confAvgRecent.toFixed(3)} < ${(confAvgHist * 0.85).toFixed(3)} histórico`;
    }

    return {
      trigger, changes, applied: appliedCount > 0,
      appliedCount, reason, market, appliedAt: Date.now(),
    };
  }

  // ── Aplicación manual con validación ─────────────────────────────────────
  public static applyManual(
    key:    keyof AdaptationThresholds,
    value:  number,
    reason: string
  ): ThresholdAdjustment {
    const applied = AdaptationConfigStore.applyThreshold(key, value);
    return {
      trigger:      'MANUAL',
      changes:      applied ? { [key]: value } : {},
      applied,
      appliedCount: applied ? 1 : 0,
      reason,
      market:       'ALL',
      appliedAt:    Date.now(),
    };
  }

  // ── Reset a valores por defecto ───────────────────────────────────────────
  public static reset(): void {
    AdaptationConfigStore.reset();
  }
}
