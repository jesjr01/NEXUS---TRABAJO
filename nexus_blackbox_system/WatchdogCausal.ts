import { AgenteObservador } from './AgenteObservador';

// ==============================================================================
// 📡 NEXUS WATCHDOG CAUSAL (CAJA NEGRA FORENSE)
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Monitorear silenciosamente los cortes de flujo de datos
// (Guardián Causal) sin afectar el rendimiento del pipeline de trading.
// DISEÑO: 100% No bloqueante. Operaciones en memoria RAM. Errores silenciados.
// ==============================================================================

export type CausalEventType = 'VETO_C4' | 'VETO_C6' | 'TIMEOUT_CAUSAL';

interface CausalMetrics {
  VETO_C4: number;
  VETO_C6: number;
  TIMEOUT_CAUSAL: number;
}

class WatchdogCausalClass {
  // Matriz de contadores en RAM por par de divisas
  private metricsByPair: Record<string, CausalMetrics> = {};
  
  // Control de tiempo para vaciado a disco
  private lastFlushTime = Date.now();
  private readonly FLUSH_INTERVAL_MS = 3600000; // 1 hora (evita spam de disco)

  constructor() {
    console.log('🐺 [CAJA NEGRA] Watchdog Causal Inicializado (Vigilancia Estructural).');
  }

  /**
   * Reporta un evento causal de forma totalmente asincrónica y segura.
   * Jamás debe lanzar un throw que afecte a la Capa de Trading.
   */
  public reportEvent(type: CausalEventType, pair: string) {
    try {
      if (!this.metricsByPair[pair]) {
        this.metricsByPair[pair] = { VETO_C4: 0, VETO_C6: 0, TIMEOUT_CAUSAL: 0 };
      }

      // Suma en RAM (Operación O(1) de bajísimo coste CPU)
      this.metricsByPair[pair][type]++;

      // Evaluar si es momento de volcar la matriz al disco
      this.checkFlush();
    } catch (e) {
      // ⚠️ CERO INTRUSIÓN: Si algo falla aquí, la Caja Negra se lo traga.
      // El pipeline de trading NO se entera y sigue corriendo.
    }
  }

  /**
   * Vacía los contadores y envía el reporte a la escritura de disco en segundo plano.
   */
  private checkFlush() {
    const now = Date.now();
    if (now - this.lastFlushTime >= this.FLUSH_INTERVAL_MS) {
      this.forceFlush();
    }
  }

  /**
   * Fuerza la escritura inmediata de las métricas causales al AgenteObservador.
   */
  public forceFlush() {
    try {
      const now = Date.now();
      const payload = {
        metrics: this.metricsByPair,
        timestamp: now,
        period_ms: now - this.lastFlushTime
      };

      // Si no hubo eventos en esta hora, no guardamos archivo vacío
      if (Object.keys(this.metricsByPair).length > 0) {
        // Enviar a la tubería asíncrona (Worker Thread) del AgenteObservador
        AgenteObservador.capturarRastro('ERROR', 'SYS', 'WATCHDOG', `CAUSAL-INTEGRITY-${now}`, payload);
      }

      // Resetear la memoria RAM para la siguiente ventana
      this.metricsByPair = {};
      this.lastFlushTime = now;
    } catch (e) {
      // Catch silencioso obligatorio
    }
  }
}

// Singleton Global para asegurar una única instancia en Next.js
const _g = global as any;
if (!_g.__nexus_watchdog_causal) {
  _g.__nexus_watchdog_causal = new WatchdogCausalClass();
}
export const WatchdogCausal = _g.__nexus_watchdog_causal as WatchdogCausalClass;
