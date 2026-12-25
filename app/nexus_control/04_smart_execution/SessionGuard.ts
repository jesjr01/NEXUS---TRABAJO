// ============================================================================
// NQCL-4 — SESSION GUARD — OPERATIVO
// ============================================================================
// Filtra ejecuciones fuera del horario de trading de cada activo.
// Fuente: hora UTC actual + tabla de sesiones validada por activo.
// XAUUSD y BTCUSD son casi 24h — SessionGuard los deja pasar siempre.
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

export interface SessionCheckResult {
  symbol:      string;
  isOpen:      boolean;
  sessionName: string;        // 'LONDON' | 'NY' | 'ASIA' | 'OVERLAP' | 'CLOSED'
  reason:      string;
  nextOpenMs:  number | null; // ms hasta próxima apertura (null si siempre abierto)
  checkedAt:   number;
}

interface SessionWindow {
  open:  number;   // hora UTC de apertura (0-23)
  close: number;   // hora UTC de cierre  (1-24)
  days:  number[]; // días de la semana (0=Dom, 1=Lun, ..., 6=Sáb)
  name:  string;
}

// Configuración de sesiones validada por mercado
const SESSION_CONFIG: Record<string, SessionWindow[]> = {
  'EURUSD': [
    { open: 7,  close: 17, days: [1,2,3,4,5], name: 'LONDON' },
    { open: 12, close: 20, days: [1,2,3,4,5], name: 'NY' },
  ],
  'GBPUSD': [
    { open: 7,  close: 17, days: [1,2,3,4,5], name: 'LONDON' },
    { open: 12, close: 20, days: [1,2,3,4,5], name: 'NY' },
  ],
  'XAUUSD': [
    { open: 1,  close: 22, days: [1,2,3,4,5], name: 'GOLD_24H' },
  ],
  'BTCUSD': [
    { open: 0,  close: 24, days: [0,1,2,3,4,5,6], name: 'CRYPTO_247' },
  ],
  'SP500': [
    { open: 13, close: 20, days: [1,2,3,4,5], name: 'NYSE' },
  ],
};

export class SessionGuard {

  // ── Verificar si un símbolo está en horario activo ────────────────────────
  public static check(symbol: string): SessionCheckResult {
    const sym      = symbol.toUpperCase();
    const windows  = SESSION_CONFIG[sym];
    const now      = new Date();
    const utcH     = now.getUTCHours();
    const utcDay   = now.getUTCDay();   // 0=Dom, 6=Sáb

    // Activo desconocido → aprobar por seguridad (no bloquear activos no configurados)
    if (!windows || windows.length === 0) {
      return {
        symbol: sym, isOpen: true, sessionName: 'UNKNOWN',
        reason: 'Activo no configurado — aprobado por seguridad',
        nextOpenMs: null, checkedAt: Date.now(),
      };
    }

    // Verificar si alguna ventana está activa ahora
    for (const w of windows) {
      if (!w.days.includes(utcDay)) continue;
      const closeH = w.close === 24 ? 24 : w.close;
      if (utcH >= w.open && utcH < closeH) {
        return {
          symbol: sym, isOpen: true, sessionName: w.name,
          reason: `Sesión ${w.name} activa (${w.open}:00-${w.close}:00 UTC)`,
          nextOpenMs: null, checkedAt: Date.now(),
        };
      }
    }

    // Calcular próxima apertura
    const nextOpenMs = SessionGuard._calcNextOpen(windows, utcH, utcDay, now);

    return {
      symbol: sym, isOpen: false, sessionName: 'CLOSED',
      reason: `Fuera de horario — todos los mercados de ${sym} cerrados (${utcH}:00 UTC)`,
      nextOpenMs, checkedAt: Date.now(),
    };
  }

  // ── Calcular ms hasta próxima apertura ───────────────────────────────────
  private static _calcNextOpen(windows: SessionWindow[], nowH: number, nowDay: number, now: Date): number {
    let minMs = Infinity;
    for (const w of windows) {
      for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
        const targetDay = (nowDay + dayOffset) % 7;
        if (!w.days.includes(targetDay)) continue;
        const hoursUntilOpen = dayOffset === 0
          ? (nowH < w.open ? w.open - nowH : 24 - nowH + w.open)
          : (24 - nowH + w.open + (dayOffset - 1) * 24);
        const ms = hoursUntilOpen * 60 * 60 * 1000;
        if (ms < minMs) minMs = ms;
        break;
      }
    }
    return minMs === Infinity ? null as any : minMs;
  }

  public static isOpen(symbol: string): boolean {
    return SessionGuard.check(symbol).isOpen;
  }

  // ── Estado de todos los mercados (para API) ───────────────────────────────
  public static getAllMarketsStatus(): Record<string, SessionCheckResult> {
    const markets = Object.keys(SESSION_CONFIG);
    const result: Record<string, SessionCheckResult> = {};
    for (const m of markets) result[m] = SessionGuard.check(m);
    return result;
  }
}
