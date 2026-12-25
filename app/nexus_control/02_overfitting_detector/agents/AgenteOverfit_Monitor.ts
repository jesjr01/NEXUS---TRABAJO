// ============================================================================
// NQCL-2 — AGENTE OVERFIT MONITOR — OPERATIVO
// ============================================================================
// Observador activo del estado de sobreajuste por mercado.
// Proporciona diagnóstico consolidado para dashboard y auditorías.
// ACTIVACIÓN: Fase 2
// ============================================================================

import { OverfittingDetector } from '../OverfittingDetector';
import { ModelStabilityScorer, StabilityScore } from '../ModelStabilityScorer';
import { ConfidenceVarianceAnalyzer }            from '../ConfidenceVarianceAnalyzer';
import { TelemetryEngine }                       from '../../05_telemetry/TelemetryEngine';

const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

export class AgenteOverfit_Monitor {

  // ── Estado operacional ────────────────────────────────────────────────────
  public static isOperational(): boolean {
    return TelemetryEngine.getTotalRecorded() >= 30;
  }

  // ── Scores de estabilidad de todos los modelos de un mercado ─────────────
  public static getModelScoreAll(market: string): StabilityScore[] {
    const history = TelemetryEngine.getHistory(market, 50);
    if (history.length === 0) return [];
    const modelIds = Object.keys(history[0].modelConfidences ?? {});
    return ModelStabilityScorer.scoreAll(market, modelIds)
      .sort((a, b) => a.score - b.score);
  }

  // ── Top-N modelos más inestables (para diagnóstico rápido) ───────────────
  public static getWorstModels(market: string, n = 3): StabilityScore[] {
    return ModelStabilityScorer.getWorstModels(market, n);
  }

  // ── Estado global de todos los mercados ──────────────────────────────────
  public static getGlobalStatus(): {
    isOperational: boolean;
    totalCycles:   number;
    markets: {
      market:          string;
      isOverfitted:    boolean;
      worstModelScore: number;
      worstModelId:    string;
    }[];
  } {
    const isOperational = AgenteOverfit_Monitor.isOperational();
    const totalCycles   = TelemetryEngine.getTotalRecorded();

    const markets = MARKETS.map(market => {
      const worst = ModelStabilityScorer.getWorstModels(market, 1)[0];
      return {
        market,
        isOverfitted:    OverfittingDetector.isMarketOverfitted(market),
        worstModelScore: worst?.score ?? 100,
        worstModelId:    worst?.modelId ?? 'N/A',
      };
    });

    return { isOperational, totalCycles, markets };
  }

  // ── Informe completo de un mercado ────────────────────────────────────────
  public static getMarketReport(market: string) {
    const scores   = AgenteOverfit_Monitor.getModelScoreAll(market);
    const worst    = scores.slice(0, 3);
    const variance = ConfidenceVarianceAnalyzer.analyzeAll(market, 100);

    const criticalModels  = scores.filter(s => s.risk === 'HIGH').length;
    const degradedModels  = scores.filter(s => s.risk === 'MEDIUM').length;
    const stableModels    = scores.filter(s => s.risk === 'LOW').length;
    const deadModels      = variance.filter(r => r.status === 'DEAD').length;
    const unstableModels  = variance.filter(r => r.status === 'UNSTABLE').length;

    return {
      market,
      isOverfitted:    OverfittingDetector.isMarketOverfitted(market),
      summary:         { criticalModels, degradedModels, stableModels, deadModels, unstableModels },
      worstModels:     worst,
      varianceReports: variance.sort((a, b) => a.variance - b.variance).slice(0, 5),
      scannedAt:       Date.now(),
    };
  }
}
