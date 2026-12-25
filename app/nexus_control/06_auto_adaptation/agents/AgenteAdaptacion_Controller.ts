// ============================================================================
// NQCL-6 — AGENTE ADAPTACION CONTROLLER — OPERATIVO
// ============================================================================
// Controlador del ciclo de auto-adaptación con persistencia JSON y audit log.
// runCycle():       Dispara evaluación de todos los mercados
// getAuditLog():    Últimas 50 adaptaciones aplicadas
// persistHistory(): Escribe adaptation_config.json con historial rolling
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import * as fs                              from 'fs';
import * as path                            from 'path';
import { AutoAdaptationEngine, AdaptationSignal } from '../AutoAdaptationEngine';
import { AdaptationConfigStore }            from '../AdaptationConfigStore';

const LOG_PATH = path.join(
  process.cwd(), 'app', 'nexus_control', '06_auto_adaptation', 'store', 'adaptation_config.json'
);
const MAX_HISTORY = 100;

const g = global as any;
if (!g.__nqcl6_audit_log)    g.__nqcl6_audit_log = [];
if (!g.__nqcl6_log_loaded)   g.__nqcl6_log_loaded = false;

export class AgenteAdaptacion_Controller {

  // ── Cargar historial desde disco (una vez) ────────────────────────────────
  private static loadFromDisk(): void {
    if (g.__nqcl6_log_loaded) return;
    g.__nqcl6_log_loaded = true;
    try {
      if (fs.existsSync(LOG_PATH)) {
        const raw  = fs.readFileSync(LOG_PATH, 'utf-8');
        const data = JSON.parse(raw);
        g.__nqcl6_audit_log = Array.isArray(data.history) ? data.history : [];
      }
    } catch { g.__nqcl6_audit_log = []; }
  }

  // ── OPERATIVO — Ejecutar ciclo completo ───────────────────────────────────
  public static async runCycle(): Promise<AdaptationSignal[]> {
    const results = AutoAdaptationEngine.evaluateAll();
    await AgenteAdaptacion_Controller.persistHistory(results);
    return results;
  }

  // ── Persistencia async fire-and-forget ────────────────────────────────────
  public static async persistHistory(signals: AdaptationSignal[], cycleId?: string): Promise<void> {
    AgenteAdaptacion_Controller.loadFromDisk();

    const log: AdaptationSignal[] = g.__nqcl6_audit_log;

    // Agregar solo señales con cambios aplicados o con trigger relevante
    const toLog = signals.filter(s => s.applied || s.trigger !== 'NONE');
    for (const s of toLog) log.push(s);

    // Rolling 100 entradas
    if (log.length > MAX_HISTORY) log.splice(0, log.length - MAX_HISTORY);
    g.__nqcl6_audit_log = log;

    // Escritura async no bloqueante
    setImmediate(() => {
      try {
        const dir = path.dirname(LOG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const payload = {
          currentThresholds: AdaptationConfigStore.getCurrent(),
          wasAdapted:        AdaptationConfigStore.wasAdapted(),
          cycleId:           cycleId ?? `ADAP-${Date.now()}`,
          lastUpdated:       Date.now(),
          history:           log,
        };
        fs.writeFileSync(LOG_PATH, JSON.stringify(payload, null, 2), 'utf-8');
      } catch { /* silencio — log no crítico */ }
    });
  }

  // ── Audit log de últimas N adaptaciones ──────────────────────────────────
  public static getAuditLog(limit = 50): AdaptationSignal[] {
    AgenteAdaptacion_Controller.loadFromDisk();
    const log: AdaptationSignal[] = g.__nqcl6_audit_log;
    return log.slice(-limit).reverse();
  }

  // ── Estado del sistema de adaptación ─────────────────────────────────────
  public static getStatus() {
    AgenteAdaptacion_Controller.loadFromDisk();
    return {
      isActive:      true,
      wasAdapted:    AdaptationConfigStore.wasAdapted(),
      currentConfig: AdaptationConfigStore.getCurrent(),
      fullConfig:    AdaptationConfigStore.getFullConfig(),
      auditLogCount: (g.__nqcl6_audit_log as AdaptationSignal[]).length,
    };
  }
}
