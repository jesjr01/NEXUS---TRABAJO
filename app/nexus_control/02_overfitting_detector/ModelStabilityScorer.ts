// ============================================================================
// NQCL-2 — MODEL STABILITY SCORER — OPERATIVO
// ============================================================================
// Score de estabilidad por modelo (0-100) basado en varianza + decay histórico.
// score < 20  → EXCLUIR del ensemble
// score < 50  → REDUCIR peso significativamente
// score < 80  → ALERTA — vigilancia activa
// score >= 80 → ESTABLE — usar peso completo
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { ConfidenceVarianceAnalyzer } from './ConfidenceVarianceAnalyzer';
import { TelemetryEngine }            from '../05_telemetry/TelemetryEngine';

export interface StabilityScore {
  modelId:        string;
  market:         string;
  score:          number;       // 0-100
  weightFactor:   number;       // 0.0 - 1.0 → multiplicador del peso en C4
  risk:           'HIGH' | 'MEDIUM' | 'LOW';
  recommendation: string;
  calculatedAt:   number;
}

export class ModelStabilityScorer {

  // ── OPERATIVO — Score real por varianza + tendencia histórica ─────────────
  public static score(modelId: string, market: string): StabilityScore {
    const report = ConfidenceVarianceAnalyzer.analyze(modelId, market);

    let baseScore: number;
    let recommendation: string;

    switch (report.status) {
      case 'DEAD':
        baseScore = 10;
        recommendation = `EXCLUIR — modelo constante (sobreajustado). Varianza=${report.variance.toFixed(6)}`;
        break;

      case 'UNSTABLE':
        baseScore = 35;
        recommendation = `REDUCIR PESO — alta varianza. stdDev=${report.stdDev.toFixed(3)}`;
        break;

      case 'INSUFFICIENT_DATA':
        baseScore = 75;  // beneficio de la duda — no penalizar por falta de datos
        recommendation = `MONITOREAR — datos insuficientes (${report.sampleSize} ciclos)`;
        break;

      case 'STABLE': {
        // Escala dentro del rango estable (0.001 - 0.09):
        // varianza óptima (0.01-0.05) → 100
        // varianza baja pero no muerta (0.001-0.01) → 60-90 (puede ser sub-activo)
        // varianza alta pero no inestable (0.05-0.09) → 70-95
        const v = report.variance;
        if (v >= 0.010 && v <= 0.050) {
          baseScore = 100;  // rango óptimo
        } else if (v < 0.010) {
          // Escala lineal: 0.001 → 60, 0.010 → 90
          baseScore = Math.round(60 + ((v - 0.001) / (0.010 - 0.001)) * 30);
        } else {
          // Escala lineal: 0.050 → 95, 0.090 → 70
          baseScore = Math.round(95 - ((v - 0.050) / (0.090 - 0.050)) * 25);
        }
        recommendation = `ESTABLE — varianza=${report.variance.toFixed(4)} en rango óptimo`;
        break;
      }
    }

    // Ajuste por decay histórico — si la confianza media está cayendo → penalizar
    const stats = TelemetryEngine.getStats(market, 100);
    if (stats.count > 30 && stats.avgProbability < 0.45) {
      baseScore = Math.max(baseScore - 10, 0);
      recommendation += ' [DECAY: media baja]';
    }

    const finalScore  = Math.min(100, Math.max(0, baseScore));
    const weightFactor = finalScore / 100;
    const risk: StabilityScore['risk'] =
      finalScore < 40 ? 'HIGH' : finalScore < 70 ? 'MEDIUM' : 'LOW';

    return {
      modelId, market,
      score:          finalScore,
      weightFactor:   Math.round(weightFactor * 1000) / 1000,
      risk,
      recommendation,
      calculatedAt:   Date.now(),
    };
  }

  // ── Scores de todos los modelos de un mercado ─────────────────────────────
  public static scoreAll(market: string, modelIds: string[]): StabilityScore[] {
    return modelIds.map(id => ModelStabilityScorer.score(id, market));
  }

  // ── Peores N modelos (para diagnóstico) ───────────────────────────────────
  public static getWorstModels(market: string, n = 3): StabilityScore[] {
    const history = TelemetryEngine.getHistory(market, 50);
    if (history.length === 0) return [];
    const modelIds = Object.keys(history[0].modelConfidences ?? {});
    return ModelStabilityScorer.scoreAll(market, modelIds)
      .sort((a, b) => a.score - b.score)
      .slice(0, n);
  }

  // ── Factor de peso directo para C4 ───────────────────────────────────────
  public static getWeightFactor(modelId: string, market: string): number {
    return ModelStabilityScorer.score(modelId, market).weightFactor;
  }
}
