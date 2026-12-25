// ============================================================================
// NQCL-1 — WFO SCHEDULER — OPERATIVO
// ============================================================================
// Scheduler de ciclos WFO. Se activa una vez al arranque del servidor.
// Carga pesos desde disco + lanza ciclo inicial + programa cada 4h.
// ACTIVACIÓN: Fase 3 — OPERATIVO
// ============================================================================

import { ValidationCycleRunner, ValidationResult } from './ValidationCycleRunner';
import { ModelWeightStore }                        from './ModelWeightStore';
import { WorkerPoolManager }                       from '@/app/sistema_administracion/workers/WorkerPoolManager';

const g = global as any;
if (!g.__nqcl_wfo_scheduler) {
  g.__nqcl_wfo_scheduler = { isRunning: false, lastRun: null, intervalId: null };
}

export class WFOScheduler {
  private static readonly INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 horas
  private static readonly MIN_INTERVAL_MS = 30 * 60 * 1000; // 30 min entre ejecuciones manuales

  // ── OPERATIVO — Arranque del scheduler ───────────────────────────────────
  public static start(): void {
    // Prevenir doble inicio en hot-reload de Next.js
    if (g.__nqcl_wfo_scheduler.intervalId) {
      console.log('[NQCL-1] WFOScheduler ya activo — omitiendo doble inicio');
      return;
    }

    // 1. Cargar pesos existentes desde disco
    ModelWeightStore.loadFromDisk();

    // [FASE 2] PING al math_worker — verifica modo activo al arrancar (fire-and-forget)
    // Si el worker responde → WFO corre en hilo separado (0ms bloqueo en event loop)
    // Si no responde → WFO usa calculo sincrono local como fallback automatico
    WorkerPoolManager.math({ type: 'PING', payload: {} })
      .then(() => console.log('[NQCL-1] ✅ math_worker ONLINE — WFO usara Worker Thread (event loop liberado).'))
      .catch(() => console.warn('[NQCL-1] ⚠️ math_worker OFFLINE — WFO usara calculo sincrono como fallback.'));

    // 2. Primer ciclo diferido (30s) — dar tiempo al pipeline para arrancar
    const firstRunTimeout = setTimeout(async () => {
      console.log('[NQCL-1] WFO: ejecutando primer ciclo inicial...');
      await WFOScheduler.runNow();
    }, 30_000);

    // 3. Ciclos periódicos cada 4 horas
    const intervalId = setInterval(async () => {
      console.log('[NQCL-1] WFO: ciclo programado de 4h iniciando...');
      await WFOScheduler.runNow();
    }, WFOScheduler.INTERVAL_MS);

    // Evitar que el interval bloquee el proceso Node en shutdown
    if (intervalId?.unref) intervalId.unref();

    g.__nqcl_wfo_scheduler.intervalId = intervalId;
    console.log('[NQCL-1] ✅ WFOScheduler activo — ciclo cada 4h | primer ciclo en 30s');
  }

  // ── Ejecución manual / trigger externo ───────────────────────────────────
  public static async runNow(): Promise<ValidationResult[]> {
    if (g.__nqcl_wfo_scheduler.isRunning) {
      console.log('[NQCL-1] WFO ya ejecutando — ignorado');
      return [];
    }

    const elapsed = g.__nqcl_wfo_scheduler.lastRun
      ? Date.now() - g.__nqcl_wfo_scheduler.lastRun : Infinity;

    if (elapsed < WFOScheduler.MIN_INTERVAL_MS) {
      const remaining = Math.round((WFOScheduler.MIN_INTERVAL_MS - elapsed) / 60000);
      console.log(`[NQCL-1] WFO ejecutado recientemente — próximo en ${remaining} min`);
      return [];
    }

    g.__nqcl_wfo_scheduler.isRunning = true;
    const startMs = Date.now();
    let results: ValidationResult[] = [];

    try {
      results = await ValidationCycleRunner.runAllMarkets();
      g.__nqcl_wfo_scheduler.lastRun = Date.now();
      const passed = results.filter(r => r.weightsUpdated).length;
      console.log(`[NQCL-1] ✅ WFO completado en ${((Date.now()-startMs)/1000).toFixed(1)}s — ${passed}/${results.length} mercados actualizados`);
    } catch (err) {
      console.error('[NQCL-1] Error en ciclo WFO:', err);
    } finally {
      g.__nqcl_wfo_scheduler.isRunning = false;
    }

    return results;
  }

  public static getStatus(): { isRunning: boolean; lastRun: number | null; isActive: boolean } {
    return {
      isRunning: g.__nqcl_wfo_scheduler.isRunning,
      lastRun:   g.__nqcl_wfo_scheduler.lastRun,
      isActive:  g.__nqcl_wfo_scheduler.intervalId !== null,
    };
  }
}
