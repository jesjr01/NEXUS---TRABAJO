// ============================================================================
// NQCL-5 — AGENTE TELEMETRIA PERSISTOR
// ============================================================================
// Responsabilidad ÚNICA: Que el historial de telemetría sobreviva reinicios
// de Node.js. Sin este agente, cada reinicio borra 300-500 ciclos acumulados
// y todos los sistemas NQCL vuelven al "modo ciego" (INSUFFICIENT_DATA).
//
// FLUJO:
//   Arranque: carga JSON de disco → restaura g.__nqcl_telemetry_history
//   Cada 5min: guarda historia RAM → JSON por mercado en nexus_data/telemetria/
//
// REGLA: Fail-silent total. Si falla la carga/escritura → trading continúa.
// ACTIVACIÓN: start() llamado desde app/api/status/route.ts al arrancar.
// ============================================================================

import * as fs   from 'fs';
import * as path from 'path';
import { TelemetryCycle } from '../TelemetryEngine';
import { nexusPath } from '@/app/lib/nexus-paths';

// Directorio de persistencia
const DATA_DIR  = nexusPath('telemetria');
const MARKETS   = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'] as const;
const SAVE_INTERVAL_MS = 5 * 60 * 1000;  // 5 minutos
const MAX_PERSIST      = 500;             // máximo ciclos a persistir por mercado

const g = global as any;

// ── Asegurar que el directorio existe ──────────────────────────────────────
function ensureDir(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch { /* silencio */ }
}

// ── Path del archivo JSON por mercado ─────────────────────────────────────
function filePath(market: string): string {
  return path.join(DATA_DIR, `tel_${market}.json`);
}

export class AgenteTelemetria_Persistor {

  // ── ARRANQUE — prevenir doble inicio en hot-reload ───────────────────────
  public static start(): void {
    if (g.__nqcl5_persistor_started) {
      return;
    }
    g.__nqcl5_persistor_started = true;

    ensureDir();

    // 1. Cargar historial desde disco al arrancar
    AgenteTelemetria_Persistor._loadFromDisk();

    // 2. Guardar periódicamente cada 5 min (fire-and-forget)
    const intervalId = setInterval(() => {
      AgenteTelemetria_Persistor._saveToDisk().catch(() => {});
    }, SAVE_INTERVAL_MS);

    // No bloquear el proceso Node en shutdown
    if (intervalId?.unref) intervalId.unref();

    g.__nqcl5_persistor_interval = intervalId;
    console.log('[NQCL-5] ✅ AgenteTelemetria_Persistor activo — guardado cada 5min');
  }

  // ── CARGA desde disco al arranque ─────────────────────────────────────────
  private static _loadFromDisk(): void {
    try {
      // El historial RAM es un array global plano de TelemetryCycle
      const history: TelemetryCycle[] = g.__nqcl_telemetry_history ?? [];

      let loaded = 0;
      for (const market of MARKETS) {
        const fp = filePath(market);
        if (!fs.existsSync(fp)) continue;

        try {
          const raw     = fs.readFileSync(fp, 'utf-8');
          const parsed  = JSON.parse(raw) as { cycles: TelemetryCycle[] };
          const cycles  = Array.isArray(parsed?.cycles) ? parsed.cycles : [];

          // Solo añadir ciclos que aún no están en RAM (por cycleId)
          const existingIds = new Set(history.map(c => c.cycleId));
          const newCycles   = cycles.filter(c => c?.cycleId && !existingIds.has(c.cycleId));

          history.push(...newCycles);
          loaded += newCycles.length;
        } catch { /* archivo corrupto — ignorar */ }
      }

      // Aplicar límite global (10.000 ciclos como en TelemetryEngine)
      if (history.length > 10000) {
        history.splice(0, history.length - 10000);
      }

      // Ordenar cronológicamente
      history.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));

      g.__nqcl_telemetry_history = history;
      if (loaded > 0) {
        console.log(`[NQCL-5] Telemetría restaurada desde disco — ${loaded} ciclos cargados`);
      }
    } catch (err) {
      console.warn('[NQCL-5] Error cargando telemetría desde disco:', err);
    }
  }

  // ── GUARDADO a disco (async, no bloquea) ─────────────────────────────────
  private static async _saveToDisk(): Promise<void> {
    try {
      ensureDir();
      const history: TelemetryCycle[] = g.__nqcl_telemetry_history ?? [];
      if (history.length === 0) return;

      for (const market of MARKETS) {
        const marketCycles = history
          .filter(c => c.market === market)
          .slice(-MAX_PERSIST);  // solo los últimos 500 por mercado

        if (marketCycles.length === 0) continue;

        const payload = JSON.stringify({
          market,
          savedAt:    Date.now(),
          totalCycles: marketCycles.length,
          cycles:     marketCycles,
        });

        // Fire-and-forget asíncrono — no bloquea el event loop
        fs.writeFile(filePath(market), payload, 'utf-8', (err) => {
          if (err) console.warn(`[NQCL-5] Error guardando ${market}:`, err.message);
        });
      }
    } catch { /* silencio total — disco no es crítico */ }
  }

  // ── Forzar guardado inmediato (para llamadas manuales) ───────────────────
  public static async saveNow(): Promise<void> {
    await AgenteTelemetria_Persistor._saveToDisk();
  }

  // ── Estado del persistor ──────────────────────────────────────────────────
  public static getStatus(): { isActive: boolean; cyclesInRAM: number; dataDir: string } {
    return {
      isActive:    !!g.__nqcl5_persistor_started,
      cyclesInRAM: (g.__nqcl_telemetry_history as TelemetryCycle[] ?? []).length,
      dataDir:     DATA_DIR,
    };
  }
}
