// ============================================================================
// NQCL-2 — CONFIDENCE VARIANCE ANALYZER — OPERATIVO
// ============================================================================
// Analiza la varianza de confianza de cada modelo a lo largo del tiempo.
// DEAD: varianza < 0.001 (modelo constante = sobreajustado)
// UNSTABLE: varianza > 0.09 (alta varianza = ruido excesivo)
// STABLE: varianza en rango óptimo (0.001 - 0.09)
//
// FUENTE: TelemetryEngine.getHistory() — prerequisito Fase 1 ✅
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { TelemetryEngine } from '../05_telemetry/TelemetryEngine';

export interface VarianceReport {
  modelId:    string;
  market:     string;
  sampleSize: number;
  mean:       number;   // confianza promedio del modelo
  variance:   number;   // varianza estadística
  stdDev:     number;   // desviación estándar
  status:     'DEAD' | 'UNSTABLE' | 'STABLE' | 'INSUFFICIENT_DATA';
  detail:     string;
}

export class ConfidenceVarianceAnalyzer {

  private static readonly MIN_VARIANCE = 0.001;  // modelo "muerto" si var < esto
  private static readonly MAX_VARIANCE = 0.09;   // modelo "inestable" si var > esto
  private static readonly MIN_SAMPLES  = 30;     // mínimo para análisis válido

  // ── OPERATIVO — Varianza real de un modelo desde historial ────────────────
  public static analyze(modelId: string, market: string, limit = 100): VarianceReport {
    const history = TelemetryEngine.getHistory(market, limit);

    if (history.length < ConfidenceVarianceAnalyzer.MIN_SAMPLES) {
      return {
        modelId, market,
        sampleSize: history.length,
        mean: 0, variance: 0, stdDev: 0,
        status: 'INSUFFICIENT_DATA',
        detail: `Acumulando historial: ${history.length}/${ConfidenceVarianceAnalyzer.MIN_SAMPLES} ciclos`,
      };
    }

    // Extraer confianzas del modelo — filtrar ciclos donde el modelo no estaba activo
    const allConfs = history.map(c => c.modelConfidences?.[modelId] ?? -1);
    const confidences = allConfs.filter(v => v >= 0);  // -1 = modelo ausente en ese ciclo

    if (confidences.length < ConfidenceVarianceAnalyzer.MIN_SAMPLES) {
      return {
        modelId, market,
        sampleSize: confidences.length,
        mean: 0, variance: 0, stdDev: 0,
        status: 'INSUFFICIENT_DATA',
        detail: `Modelo ${modelId} activo en solo ${confidences.length} ciclos — mínimo ${ConfidenceVarianceAnalyzer.MIN_SAMPLES}`,
      };
    }

    // Estadísticas descriptivas
    const mean     = confidences.reduce((s, v) => s + v, 0) / confidences.length;
    const variance = confidences.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / confidences.length;
    const stdDev   = Math.sqrt(variance);

    // Clasificación institucional
    let status: VarianceReport['status'];
    let detail: string;

    if (variance < ConfidenceVarianceAnalyzer.MIN_VARIANCE) {
      status = 'DEAD';
      detail = `Varianza=${variance.toFixed(6)} < ${ConfidenceVarianceAnalyzer.MIN_VARIANCE} — modelo constante (sobreajustado o inactivo)`;
    } else if (variance > ConfidenceVarianceAnalyzer.MAX_VARIANCE) {
      status = 'UNSTABLE';
      detail = `Varianza=${variance.toFixed(4)} > ${ConfidenceVarianceAnalyzer.MAX_VARIANCE} — alta varianza (ruido excesivo o inestable)`;
    } else {
      status = 'STABLE';
      detail = `Varianza=${variance.toFixed(4)} en rango óptimo [${ConfidenceVarianceAnalyzer.MIN_VARIANCE}-${ConfidenceVarianceAnalyzer.MAX_VARIANCE}]`;
    }

    return {
      modelId, market,
      sampleSize: confidences.length,
      mean:     Math.round(mean * 10000) / 10000,
      variance: Math.round(variance * 100000) / 100000,
      stdDev:   Math.round(stdDev * 10000) / 10000,
      status,
      detail,
    };
  }

  // ── Analizar todos los modelos presentes en el historial de un mercado ─────
  public static analyzeAll(market: string, limit = 100): VarianceReport[] {
    const history = TelemetryEngine.getHistory(market, limit);
    if (history.length === 0) return [];

    // Obtener IDs únicos de modelos que aparecen en el historial
    const modelIds = new Set<string>();
    history.forEach(c => {
      if (c.modelConfidences) {
        Object.keys(c.modelConfidences).forEach(id => modelIds.add(id));
      }
    });

    return Array.from(modelIds).map(id => ConfidenceVarianceAnalyzer.analyze(id, market, limit));
  }
}
