// ============================================================================
// NQCL-2 — OVERFITTING DETECTOR — OPERATIVO
// ============================================================================
// Auditor estadístico de señales antes de que entren a C6 (SFE).
// Penaliza confidence de señales de modelos inestables/muertos.
// REGLA DE ORO: NUNCA sube confidence — solo la reduce o la mantiene.
//
// PUNTO DE INYECCIÓN: TradingPipeline.ts — antes de sfeInput (línea ~635)
// FUENTE: sfeSignals[] + TelemetryEngine.getHistory()
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { ModelStabilityScorer } from './ModelStabilityScorer';
import { TelemetryEngine }      from '../05_telemetry/TelemetryEngine';

export interface OverfitAuditResult {
  market:           string;
  overfit_detected: boolean;
  severity:         'CRITICAL' | 'WARNING' | 'OK';
  penaltyFactor:    number;     // 0=sin penalización, 1=bloqueo total
  adjustedSignals:  any[];      // sfeSignals con confidence ajustada
  modelScoresSummary: { modelId: string; score: number; weightFactor: number }[];
  detail:           string;
  auditedAt:        number;
}

export class OverfittingDetector {

  private static readonly MIN_HISTORY_FOR_AUDIT = 30;  // mínimo para auditar
  private static readonly PENALTY_WARNING       = 0.20; // >20% promedio penalizado
  private static readonly PENALTY_CRITICAL      = 0.50; // >50% promedio penalizado

  // ── OPERATIVO — Auditoría anti-sobreajuste ────────────────────────────────
  public static audit(
    sfeSignals: any[],
    market:     string
  ): OverfitAuditResult {
    // Sin señales → no hay nada que auditar
    if (!sfeSignals || sfeSignals.length === 0) {
      return {
        market, overfit_detected: false, severity: 'OK',
        penaltyFactor: 0, adjustedSignals: sfeSignals ?? [],
        modelScoresSummary: [],
        detail: 'Sin señales para auditar',
        auditedAt: Date.now(),
      };
    }

    // Datos insuficientes → passthrough sin penalización
    const historyCount = TelemetryEngine.getHistory(market, 10).length;
    if (historyCount < OverfittingDetector.MIN_HISTORY_FOR_AUDIT) {
      return {
        market, overfit_detected: false, severity: 'OK',
        penaltyFactor: 0, adjustedSignals: sfeSignals,
        modelScoresSummary: [],
        detail: `Acumulando historial: ${historyCount}/${OverfittingDetector.MIN_HISTORY_FOR_AUDIT}`,
        auditedAt: Date.now(),
      };
    }

    // ── Auditar cada señal según el score de su modelo fuente ────────────────
    const modelScoresSummary: { modelId: string; score: number; weightFactor: number }[] = [];
    const adjustedSignals = sfeSignals.map(signal => {
      const modelId = signal.source ?? signal.modelId ?? '';
      if (!modelId) return signal;  // señal sin fuente → sin penalización

      const stability = ModelStabilityScorer.score(modelId, market);

      // Registrar en resumen (solo una vez por modelo)
      if (!modelScoresSummary.find(m => m.modelId === modelId)) {
        modelScoresSummary.push({
          modelId,
          score:        stability.score,
          weightFactor: stability.weightFactor,
        });
      }

      // REGLA DE ORO: weightFactor <= 1.0 → confidence nunca sube
      if (stability.weightFactor >= 1.0) return signal;

      return {
        ...signal,
        confidence: signal.confidence * stability.weightFactor,
        _overfit_penalized: true,
        _original_confidence: signal.confidence,
        _weight_factor: stability.weightFactor,
      };
    });

    // ── Calcular penaltyFactor global ────────────────────────────────────────
    const penalizedSignals = adjustedSignals.filter((s: any) => s._overfit_penalized);
    const penaltyFactor    = penalizedSignals.length > 0
      ? penalizedSignals.reduce((sum: number, s: any) =>
          sum + (1 - (s._weight_factor ?? 1.0)), 0) / sfeSignals.length
      : 0;

    const overfit_detected = penaltyFactor > OverfittingDetector.PENALTY_WARNING;
    const severity = penaltyFactor >= OverfittingDetector.PENALTY_CRITICAL ? 'CRITICAL'
                   : penaltyFactor >= OverfittingDetector.PENALTY_WARNING  ? 'WARNING'
                   : 'OK';

    const worstModel = modelScoresSummary.sort((a, b) => a.score - b.score)[0];

    return {
      market,
      overfit_detected,
      severity,
      penaltyFactor: Math.round(penaltyFactor * 1000) / 1000,
      adjustedSignals,
      modelScoresSummary,
      detail: overfit_detected
        ? `[${severity}] penalty=${(penaltyFactor * 100).toFixed(1)}% | peor modelo: ${worstModel?.modelId}(score=${worstModel?.score})`
        : `[OK] Modelos dentro de parámetros — penalty=${(penaltyFactor * 100).toFixed(1)}%`,
      auditedAt: Date.now(),
    };
  }

  // ── Verificación rápida de mercado ────────────────────────────────────────
  public static isMarketOverfitted(market: string): boolean {
    const worstModels = ModelStabilityScorer.getWorstModels(market, 3);
    if (worstModels.length === 0) return false;
    const avgScore = worstModels.reduce((s, m) => s + m.score, 0) / worstModels.length;
    return avgScore < 40;
  }
}
