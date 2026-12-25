// ============================================================================
// NQCL-6 — AUTO ADAPTATION SCHEDULER — OPERATIVO
// ============================================================================
// Scheduler asíncrono para ciclos de auto-adaptación recurrentes.
// Primer ciclo: 45 segundos tras el arranque del servidor.
// Ciclos subsecuentes: cada 2 horas.
// Cooldown interno: 30min por mercado (gestionado en AutoAdaptationEngine).
// STARTUP: Activado desde app/api/status/route.ts (igual que WFOScheduler).
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { AutoAdaptationEngine, AdaptationSignal } from './AutoAdaptationEngine';
import { AgenteAdaptacion_Controller }             from './agents/AgenteAdaptacion_Controller';

const g = global as any;

export class AutoAdaptationScheduler {

  // ── Arrancar el scheduler (idempotente — llamar solo una vez) ─────────────
  public static start(): void {
    if (g.__nqcl6_scheduler_started) return;
    g.__nqcl6_scheduler_started = true;

    console.log('[NQCL-6] AutoAdaptationScheduler arrancando — primer ciclo en 45s');

    // Primer ciclo: 45 segundos tras el arranque
    setTimeout(async () => {
      await AutoAdaptationScheduler.runCycle();
    }, 45_000);

    // Ciclos recurrentes: cada 2 horas
    setInterval(async () => {
      await AutoAdaptationScheduler.runCycle();
    }, 2 * 60 * 60 * 1000);
  }

  // ── Ejecutar ciclo completo de adaptación ─────────────────────────────────
  public static async runCycle(): Promise<AdaptationSignal[]> {
    const cycleId = `ADAP-CYCLE-${Date.now()}`;
    console.log(`[NQCL-6] Iniciando ciclo de auto-adaptación: ${cycleId}`);

    try {
      // Evaluar todos los mercados
      const results = AutoAdaptationEngine.evaluateAll();

      // Persistir historial
      await AgenteAdaptacion_Controller.persistHistory(results, cycleId);

      const applied   = results.filter(r => r.applied);
      const triggered = results.filter(r => r.trigger !== 'NONE');
      console.log(`[NQCL-6] Ciclo completado: ${triggered.length}/5 mercados con trigger | ${applied.length} adaptaciones aplicadas`);

      g.__nqcl6_last_cycle = {
        cycleId, completedAt: Date.now(),
        marketsEvaluated: results.length,
        adaptationsApplied: applied.length,
      };

      return results;
    } catch (err) {
      console.error(`[NQCL-6] Error en ciclo ${cycleId}:`, err);
      return [];
    }
  }

  // ── Estado del scheduler ──────────────────────────────────────────────────
  public static getStatus() {
    return {
      isStarted:  g.__nqcl6_scheduler_started ?? false,
      lastCycle:  g.__nqcl6_last_cycle ?? null,
      intervalMs: 2 * 60 * 60 * 1000,
      startupDelayMs: 45_000,
    };
  }
}
