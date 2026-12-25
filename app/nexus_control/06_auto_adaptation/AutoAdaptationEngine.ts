// ============================================================================
// NQCL-6 — AUTO ADAPTATION ENGINE — OPERATIVO
// ============================================================================
// Orquestador del ciclo de auto-adaptación.
// Combina RegimeChangeDetector + ThresholdAdapter para tomar decisiones.
// 3 triggers: REGIME_CHANGE | LOW_APPROVAL_RATE | CONFIDENCE_DECAY
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { RegimeChangeDetector }  from './RegimeChangeDetector';
import { ThresholdAdapter }      from './ThresholdAdapter';
import { AdaptationConfigStore } from './AdaptationConfigStore';
import { TelemetryEngine }       from '../05_telemetry/TelemetryEngine';

export interface AdaptationSignal {
  trigger:            'REGIME_CHANGE' | 'CONFIDENCE_DECAY' | 'LOW_APPROVAL_RATE' | 'NONE';
  market:             string;
  recommendedChanges: Record<string, number>;
  confidence:         number;   // 0-1 — qué tan seguro está el sistema del cambio
  applied:            boolean;
  appliedCount:       number;
  detail:             string;
  regimeInfo: {
    current:    string;
    historical: string;
    changed:    boolean;
  };
  metrics: {
    approvalRate:    number;
    confidenceAvg:   number;
    dataPoints:      number;
  };
  capturedAt: number;
}

// Cooldown por mercado (mínimo 30min entre adaptaciones — evitar sobre-adaptación)
const g = global as any;
if (!g.__nqcl6_last_adaptation) g.__nqcl6_last_adaptation = new Map<string, number>();
const COOLDOWN_MS = 30 * 60 * 1000;  // 30 minutos

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

export class AutoAdaptationEngine {

  // ── EVALUACIÓN PRINCIPAL por mercado ─────────────────────────────────────
  public static evaluate(market: string): AdaptationSignal {
    // Verificar cooldown por mercado
    const lastAdapted = g.__nqcl6_last_adaptation.get(market) ?? 0;
    const cooldownActive = Date.now() - lastAdapted < COOLDOWN_MS;

    // Obtener datos de Telemetría para métricas
    const history50  = TelemetryEngine.getHistory(market, 50);
    const history20  = TelemetryEngine.getHistory(market, 20);
    const history100 = TelemetryEngine.getHistory(market, 100);

    const approvalRate = history50.length > 0
      ? history50.filter(r => (r.dre as any)?.approved === true).length / history50.length
      : 1.0;
    const confidenceAvg = avg(history20.map(r => r.sfe?.probability ?? 0));

    // Detectar régimen actual
    const regime = RegimeChangeDetector.detect(market);

    // Sin datos suficientes → NONE seguro
    if (regime.dataPoints < 30) {
      return AutoAdaptationEngine._buildSignal(
        'NONE', market, {}, false, 0, 0,
        'Sin datos suficientes de telemetría (<30 ciclos)',
        regime, approvalRate, confidenceAvg
      );
    }

    // Si cooldown activo → no adaptar todavía
    if (cooldownActive) {
      const remainMin = Math.round((COOLDOWN_MS - (Date.now() - lastAdapted)) / 60000);
      return AutoAdaptationEngine._buildSignal(
        'NONE', market, {}, false, regime.changeConfidence, 0,
        `Cooldown activo — próxima adaptación en ~${remainMin}min`,
        regime, approvalRate, confidenceAvg
      );
    }

    // Ejecutar ThresholdAdapter (aplica cambios al store)
    const adjustment = ThresholdAdapter.adapt(market);

    if (adjustment.applied && adjustment.appliedCount > 0) {
      // Registrar timestamp de adaptación
      g.__nqcl6_last_adaptation.set(market, Date.now());

      const trigger = (
        regime.regimeChanged && regime.changeConfidence > 0.35 ? 'REGIME_CHANGE'
        : approvalRate < 0.30 ? 'LOW_APPROVAL_RATE'
        : 'CONFIDENCE_DECAY'
      ) as AdaptationSignal['trigger'];

      return AutoAdaptationEngine._buildSignal(
        trigger, market, adjustment.changes, true,
        regime.changeConfidence, adjustment.appliedCount,
        adjustment.reason, regime, approvalRate, confidenceAvg
      );
    }

    return AutoAdaptationEngine._buildSignal(
      'NONE', market, {}, false, regime.changeConfidence, 0,
      `Sin cambios necesarios — régimen estable (${regime.currentRegime})`,
      regime, approvalRate, confidenceAvg
    );
  }

  // ── Evaluación para todos los mercados ───────────────────────────────────
  public static evaluateAll(): AdaptationSignal[] {
    const markets = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];
    return markets.map(m => AutoAdaptationEngine.evaluate(m));
  }

  // ── Estado del sistema de adaptación ─────────────────────────────────────
  public static getStatus() {
    const config = AdaptationConfigStore.getFullConfig();
    const lastAdaptations: Record<string, number | null> = {};
    for (const m of ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500']) {
      lastAdaptations[m] = g.__nqcl6_last_adaptation.get(m) ?? null;
    }
    return {
      isActive:        true,
      wasAdapted:      AdaptationConfigStore.wasAdapted(),
      currentConfig:   config.thresholds,
      lastAdaptations,
      version:         config.version,
    };
  }

  // ── Constructor interno de señal ──────────────────────────────────────────
  private static _buildSignal(
    trigger:      AdaptationSignal['trigger'],
    market:       string,
    changes:      Record<string, number>,
    applied:      boolean,
    confidence:   number,
    appliedCount: number,
    detail:       string,
    regime:       any,
    approvalRate: number,
    confidenceAvg: number
  ): AdaptationSignal {
    return {
      trigger, market, recommendedChanges: changes, confidence,
      applied, appliedCount, detail,
      regimeInfo: {
        current:    regime.currentRegime,
        historical: regime.historicalRegime,
        changed:    regime.regimeChanged,
      },
      metrics: {
        approvalRate:  Math.round(approvalRate * 1000) / 1000,
        confidenceAvg: Math.round(confidenceAvg * 1000) / 1000,
        dataPoints:    regime.dataPoints,
      },
      capturedAt: Date.now(),
    };
  }
}
