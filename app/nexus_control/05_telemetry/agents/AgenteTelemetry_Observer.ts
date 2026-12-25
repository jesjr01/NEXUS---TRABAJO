// ============================================================================
// NQCL-5 — AGENTE TELEMETRY OBSERVER — OPERATIVO
// ============================================================================
// Punto de entrada del pipeline de Telemetría.
// Llamado desde TradingPipeline.ts con fire-and-forget.
// NUNCA bloquea el pipeline. NUNCA lanza errores al exterior.
// ACTIVACIÓN: Fase 1
// ============================================================================

import { TelemetryEngine, TelemetryCycle } from '../TelemetryEngine';
import { DriftDetector }                    from '../DriftDetector';
import { ConfidenceDecayMonitor }           from '../ConfidenceDecayMonitor';
import { AnomalyDetector }                  from '../AnomalyDetector';
import { HealthScoreCalculator }            from '../HealthScoreCalculator';
import { AuditLogger }                      from '../AuditLogger';


// Auditoría profunda cada N ciclos (no en cada ciclo — performance)
const DEEP_AUDIT_INTERVAL = 50;
const g = global as any;
if (!g.__nqcl_observer_cycle_count) g.__nqcl_observer_cycle_count = {} as Record<string, number>;

export class AgenteTelemetry_Observer {

  // ── PUNTO DE INYECCIÓN en TradingPipeline ────────────────────────────────
  // TradingPipeline.ts llama: AgenteTelemetry_Observer.observe(activePair, activeStyle, telemetry)
  // Es VOID — no retorna nada, no bloquea, no propaga errores
  public static observe(
    market:    string,
    style:     string,
    telemetry: any   // PipelineTelemetry
  ): void {
    try {
      // 1. Registrar ciclo en TelemetryEngine
      TelemetryEngine.record(market, style, telemetry);

      // [FASE 3] Guardar ciclo asíncronamente en NDJSON (Append-Only)
      AuditLogger.enqueue({ market, style, telemetry });

      // 2. Actualizar contador por mercado
      if (!g.__nqcl_observer_cycle_count[market]) {
        g.__nqcl_observer_cycle_count[market] = 0;
      }
      g.__nqcl_observer_cycle_count[market]++;

      // 3. Auditoría profunda cada DEEP_AUDIT_INTERVAL ciclos (asíncrona)
      if (g.__nqcl_observer_cycle_count[market] % DEEP_AUDIT_INTERVAL === 0) {
        setImmediate(() => AgenteTelemetry_Observer._deepAudit(market));
      }

    } catch {
      // Silencio total — el pipeline nunca ve este error
    }
  }

  // ── Auditoría profunda (corre fuera del ciclo del pipeline) ───────────────
  private static _deepAudit(market: string): void {
    try {
      const total = TelemetryEngine.getTotalRecorded();
      const stats = TelemetryEngine.getStats(market, 100);

      // Drift Detection
      const drift = DriftDetector.detect(market);
      if (drift.driftDetected) {
        console.warn(`[NQCL-5][${market}] ⚠️ DRIFT DETECTADO en capa ${drift.driftLayer} — PSI=${drift.psiScore}`);
      }

      // Decay Detection
      const decay = ConfidenceDecayMonitor.monitor(market);
      if (decay.decayDetected) {
        console.warn(`[NQCL-5][${market}] ⚠️ DECAY ${decay.severity} — ${decay.dimension} ${decay.decayRate}%`);
      }

      // Anomaly Scan
      const anomalies = AnomalyDetector.scan(market);
      if (anomalies.hasAnomalies) {
        anomalies.anomalies.forEach(a => {
          console.warn(`[NQCL-5][${market}] ⚠️ ANOMALÍA ${a.type} — ${a.detail}`);
        });
      }

      // Health Report
      const health = HealthScoreCalculator.calculate(market, 100);
      if (health.scores.global < 50) {
        console.warn(`[NQCL-5][${market}] 🔴 SALUD CRÍTICA: ${health.detail}`);
      } else if (health.scores.global < 70) {
        console.log(`[NQCL-5][${market}] 🟡 SALUD DEGRADADA: ${health.detail}`);
      }

      // Log de estado periódico
      console.log(
        `[NQCL-5][${market}] Ciclo #${g.__nqcl_observer_cycle_count[market]} | ` +
        `total=${total} | prob=${stats.avgProbability.toFixed(3)} | ` +
        `aprobación=${(stats.approvalRate * 100).toFixed(1)}% | ` +
        `salud=${health.scores.global}/100`
      );

    } catch {
      // Silencio total
    }
  }

  // ── Estado del observador ─────────────────────────────────────────────────
  public static getStatus(): {
    isActive: boolean;
    totalCycles: number;
    cyclesByMarket: Record<string, number>;
  } {
    return {
      isActive:       TelemetryEngine.isActive(),
      totalCycles:    TelemetryEngine.getTotalRecorded(),
      cyclesByMarket: g.__nqcl_observer_cycle_count ?? {},
    };
  }

  // ── Snapshot completo para un mercado (usado por API) ─────────────────────
  public static getMarketSnapshot(market: string) {
    return {
      stats:     TelemetryEngine.getStats(market, 100),
      lastCycle: TelemetryEngine.getLastCycle(market),
      drift:     DriftDetector.detect(market),
      decay:     ConfidenceDecayMonitor.monitor(market),
      anomalies: AnomalyDetector.scan(market),
      health:    HealthScoreCalculator.calculate(market, 100),
    };
  }
}
