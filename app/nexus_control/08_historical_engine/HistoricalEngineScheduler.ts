// ============================================================================
// NQCL-8 — HISTORICAL ENGINE SCHEDULER — OPERATIVO
// ============================================================================
// Controla el ciclo de vida del sistema de ingesta histórica.
// Al arrancar: sintetiza historial en TelemetryEngine inmediatamente.
// Cada 6h: re-sintetiza si hay velas nuevas y pocos ciclos reales.
// Idempotente — solo corre una instancia por proceso Node.js.
// ACTIVACIÓN: Fase 8 — OPERATIVO
// ============================================================================

import { HistoricalTelemetryBridge } from './HistoricalTelemetryBridge';
import { HistoricalDataStore }        from './HistoricalDataStore';

const STARTUP_DELAY_MS  = 10_000;   // 10s — después de WFO (45s) y Auto-Adapt (45s) no es relevante aquí, este va antes
const RESYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;  // 6 horas

const g = global as any;

export class HistoricalEngineScheduler {

  // ── Arranque único por proceso ────────────────────────────────────────────
  public static start(): void {
    if (g.__nqcl8_hist_started) return;
    g.__nqcl8_hist_started = true;

    console.log('[NQCL-8] HistoricalEngineScheduler arrancando...');

    // Sintetizar inmediatamente tras startup (con pequeño delay para no bloquear arranque)
    setTimeout(() => {
      HistoricalEngineScheduler._run();
    }, STARTUP_DELAY_MS);

    // Re-sincronización periódica cada 6h
    setInterval(() => {
      HistoricalEngineScheduler._run();
    }, RESYNC_INTERVAL_MS);
  }

  // ── Ciclo de síntesis ─────────────────────────────────────────────────────
  private static _run(): void {
    try {
      const available = HistoricalDataStore.getAvailable();
      const keys = Object.keys(available);

      if (keys.length === 0) {
        console.log('[NQCL-8] Sin datos históricos en disco — aguardando ingesta del EA.');
        return;
      }

      console.log(`[NQCL-8] Sintetizando historial: ${keys.length} pares disponibles...`);
      const results = HistoricalTelemetryBridge.synthesizeAll();

      const total = Object.values(results).reduce((s, v) => s + v, 0);
      const detail = Object.entries(results)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${k}:${v}`)
        .join(' | ');

      if (total > 0) {
        console.log(`[NQCL-8] ✅ Síntesis completa — ${total} ciclos inyectados (${detail})`);
      } else {
        console.log('[NQCL-8] Sin ciclos nuevos inyectados (mercados ya tienen ciclos reales o sin datos)');
      }
    } catch (err) {
      console.error('[NQCL-8] Error en ciclo de síntesis:', err);
    }
  }
}
