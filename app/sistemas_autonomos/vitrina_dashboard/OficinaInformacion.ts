/**
 * 🏛️ OFICINA DE INFORMACIÓN — VITRINA DASHBOARD
 * ════════════════════════════════════════════════
 * RESPONSABILIDAD: Centralizar la obtención de datos "de la verdad"
 * para que el Dashboard deje de depender de mensajeros perezosos.
 * 
 * Esta oficina actúa como el puente oficial entre la API y la UI.
 */

export interface PaqueteVerdad {
  eaLastPing: number | null;
  diagnostic: Record<string, any>;
  balance: number;
  equity: number;
  status: 'CONNECTED' | 'STANDBY' | 'DISCONNECTED';
}

export class OficinaInformacion {
  /**
   * Procesa la telemetría cruda para determinar el estado de conexión MT5.
   */
  public static determinarEstadoMT5(eaLastPing: number | null): 'CONNECTED' | 'STANDBY' | 'DISCONNECTED' {
    if (!eaLastPing) return 'DISCONNECTED';
    
    const delta = Date.now() - eaLastPing;
    if (delta < 15000) return 'CONNECTED';
    if (delta < 60000) return 'STANDBY';
    return 'DISCONNECTED';
  }

  /**
   * Extrae el diagnóstico específico para un símbolo.
   */
  public static extraerDiagnostico(allDiagnostics: Record<string, any>, symbol: string): any {
    // Buscamos en todas las temporalidades disponibles para ese símbolo
    const keys = Object.keys(allDiagnostics).filter(k => k.startsWith(`${symbol}:`));
    if (keys.length === 0) return null;
    
    // Devolvemos el más reciente o el primero encontrado
    return allDiagnostics[keys[0]];
  }

  /**
   * Calcula el estado financiero real.
   */
  public static calcularFinanzas(balance: number, profit: number, loss: number): { equity: number } {
    return {
      equity: balance + profit - loss
    };
  }
}
