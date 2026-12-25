// ============================================================================
// NQCL-5 — ANOMALY DETECTOR — OPERATIVO
// ============================================================================
// Detecta 5 tipos de anomalía institucional en el pipeline.
// Tipo 1: CONFIDENCE_SPIKE — modelo bloqueado en sobreajuste (>0.98 × 5 ciclos)
// Tipo 2: ZERO_VARIANCE — modelo produce salida constante
// Tipo 3: SFE_PARALYSIS — SFE da NONE >80% de los ciclos
// Tipo 4: DRE_OVERBLOCK — DRE bloquea >90% de señales
// Tipo 5: IMPOSSIBLE_VALUE — valores fuera de rango físico
// ACTIVACIÓN: Fase 1
// ============================================================================

import { TelemetryEngine, TelemetryCycle } from './TelemetryEngine';

export interface Anomaly {
  type:      'CONFIDENCE_SPIKE' | 'ZERO_VARIANCE' | 'SFE_PARALYSIS' | 'DRE_OVERBLOCK' | 'IMPOSSIBLE_VALUE';
  market:    string;
  modelId?:  string;
  severity:  'CRITICAL' | 'WARNING';
  detail:    string;
  detectedAt:number;
}

export interface AnomalyScanResult {
  market:    string;
  hasAnomalies: boolean;
  anomalies: Anomaly[];
  scannedAt: number;
}

export class AnomalyDetector {
  private static readonly MIN_SAMPLES = 20;

  public static scan(market: string): AnomalyScanResult {
    const history = TelemetryEngine.getHistory(market, 100);
    const anomalies: Anomaly[] = [];

    if (history.length < AnomalyDetector.MIN_SAMPLES) {
      return { market, hasAnomalies: false, anomalies: [], scannedAt: Date.now() };
    }

    const recent50 = history.slice(-50);
    const recent30 = history.slice(-30);

    // ── Tipo 3: SFE_PARALYSIS ────────────────────────────────────────────
    const noneRate = recent50.filter(c => c.sfe.signal === 'NONE' || c.sfe.signal === 'none').length / recent50.length;
    if (noneRate > 0.80) {
      anomalies.push({
        type: 'SFE_PARALYSIS', market,
        severity: noneRate > 0.95 ? 'CRITICAL' : 'WARNING',
        detail: `SFE sin señal en ${(noneRate * 100).toFixed(1)}% de los últimos ${recent50.length} ciclos`,
        detectedAt: Date.now(),
      });
    }

    // ── Tipo 4: DRE_OVERBLOCK ────────────────────────────────────────────
    const blockRate = recent30.filter(c => !c.dre.should_trade).length / recent30.length;
    if (blockRate > 0.90) {
      anomalies.push({
        type: 'DRE_OVERBLOCK', market,
        severity: 'WARNING',
        detail: `DRE bloqueando ${(blockRate * 100).toFixed(1)}% de señales — posible sobre-restricción`,
        detectedAt: Date.now(),
      });
    }

    // ── Tipo 1+2: Por modelo — CONFIDENCE_SPIKE y ZERO_VARIANCE ──────────
    if (recent50.length > 0 && Object.keys(recent50[0].modelConfidences ?? {}).length > 0) {
      const modelIds = Object.keys(recent50[0].modelConfidences);
      for (const modelId of modelIds) {
        const confs = recent50.map(c => c.modelConfidences[modelId] ?? 0);

        // Tipo 1: CONFIDENCE_SPIKE
        const last5 = confs.slice(-5);
        if (last5.every(v => v > 0.98)) {
          anomalies.push({
            type: 'CONFIDENCE_SPIKE', market, modelId,
            severity: 'WARNING',
            detail: `${modelId}: confianza > 0.98 en 5 ciclos consecutivos — posible sobreajuste`,
            detectedAt: Date.now(),
          });
        }

        // Tipo 2: ZERO_VARIANCE
        const mean     = confs.reduce((s, v) => s + v, 0) / confs.length;
        const variance = confs.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / confs.length;
        if (variance < 0.0001 && mean > 0) {
          anomalies.push({
            type: 'ZERO_VARIANCE', market, modelId,
            severity: 'WARNING',
            detail: `${modelId}: varianza=${variance.toFixed(6)} — salida constante (modelo muerto)`,
            detectedAt: Date.now(),
          });
        }
      }
    }

    // ── Tipo 5: IMPOSSIBLE_VALUE ─────────────────────────────────────────
    const lastCycle = history[history.length - 1];
    if (lastCycle) {
      const { sfe, dre } = lastCycle;
      if (sfe.probability < 0 || sfe.probability > 1 ||
          dre.quality_score < 0 || dre.quality_score > 100 ||
          dre.lot_size < 0) {
        anomalies.push({
          type: 'IMPOSSIBLE_VALUE', market,
          severity: 'CRITICAL',
          detail: `Valores imposibles en último ciclo: prob=${sfe.probability} qs=${dre.quality_score} lot=${dre.lot_size}`,
          detectedAt: Date.now(),
        });
      }
    }

    return {
      market,
      hasAnomalies: anomalies.length > 0,
      anomalies,
      scannedAt: Date.now(),
    };
  }

  public static hasAnomalies(market: string): boolean {
    return AnomalyDetector.scan(market).hasAnomalies;
  }
}
