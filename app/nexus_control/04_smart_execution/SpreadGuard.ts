// ============================================================================
// NQCL-4 — SPREAD GUARD — OPERATIVO
// ============================================================================
// Filtro de spread con historial rolling, detección de anomalías
// y multiplicadores dinámicos por sesión de mercado (London/NY/Asia).
// FUENTE: global.__nexus_store.marketData (bid/ask ya en RAM desde C0)
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

export interface SpreadCheckResult {
  symbol:           string;
  currentBid:       number;
  currentAsk:       number;
  currentSpread:    number;
  maxAllowedSpread: number;
  effectiveMax:     number;    // maxAllowed × sessionMultiplier
  spreadOk:         boolean;
  spreadRatio:      number;    // currentSpread / effectiveMax
  isAnomaly:        boolean;   // spread > 2.5× media histórica
  rollingAvgSpread: number;    // media de últimas 20 lecturas
  sessionName:      'LONDON_NY' | 'ASIA' | 'LATE_NY' | 'UNKNOWN';
  checkedAt:        number;
}

// Umbrales máximos de spread por activo (unidad del precio)
export const MAX_SPREAD_CONFIG: Record<string, number> = {
  'EURUSD': 0.00030,   // 3 pips
  'GBPUSD': 0.00040,   // 4 pips
  'XAUUSD': 0.50,      // 50 centavos
  'BTCUSD': 200.0,     // 200 USD
  'SP500':  10.0,      // 10 puntos
};

// Multiplicadores de sesión — spread se amplía fuera de London/NY
const SESSION_MULTIPLIERS: Record<string, number> = {
  'LONDON_NY': 1.0,   // 07:00-20:00 UTC → umbral base
  'LATE_NY':   1.5,   // 20:00-24:00 UTC → 50% más permisivo
  'ASIA':      1.3,   // 00:00-07:00 UTC → 30% más permisivo
  'UNKNOWN':   1.2,
};

// Historial rolling en RAM global (no en disco — hot path)
const g = global as any;
if (!g.__nexus_spread_history) g.__nexus_spread_history = new Map<string, number[]>();

export class SpreadGuard {

  // ── Determinar sesión actual (UTC) ────────────────────────────────────────
  private static getSessionName(): 'LONDON_NY' | 'ASIA' | 'LATE_NY' | 'UNKNOWN' {
    const h = new Date().getUTCHours();
    if (h >= 7  && h < 20) return 'LONDON_NY';
    if (h >= 20 && h < 24) return 'LATE_NY';
    if (h >= 0  && h < 7)  return 'ASIA';
    return 'UNKNOWN';
  }

  // ── Leer bid/ask de RAM ───────────────────────────────────────────────────
  private static getMarketTick(symbol: string): { bid: number; ask: number } | null {
    try {
      const tick = g.__nexus_store?.marketData?.get(symbol)
                ?? g.__nexus_store?.marketData?.get(symbol.toUpperCase());
      if (!tick?.bid || !tick?.ask) return null;
      return { bid: +tick.bid, ask: +tick.ask };
    } catch { return null; }
  }

  // ── Actualizar historial rolling (últimas 50 lecturas) ────────────────────
  private static updateHistory(symbol: string, spread: number): number {
    const hist: number[] = g.__nexus_spread_history.get(symbol) ?? [];
    hist.push(spread);
    if (hist.length > 50) hist.splice(0, hist.length - 50);
    g.__nexus_spread_history.set(symbol, hist);
    const last20 = hist.slice(-20);
    return last20.reduce((s, v) => s + v, 0) / last20.length;
  }

  // ── Verificación principal ────────────────────────────────────────────────
  public static check(symbol: string): SpreadCheckResult {
    const sym = symbol.toUpperCase();
    const tick = SpreadGuard.getMarketTick(sym);
    const maxAllowedSpread = MAX_SPREAD_CONFIG[sym] ?? 999;
    const sessionName = SpreadGuard.getSessionName();
    const sessionMult = SESSION_MULTIPLIERS[sessionName] ?? 1.2;
    const effectiveMax = maxAllowedSpread * sessionMult;

    if (!tick) {
      return {
        symbol: sym, currentBid: 0, currentAsk: 0, currentSpread: 0,
        maxAllowedSpread, effectiveMax, spreadOk: true,  // fallback seguro
        spreadRatio: 0, isAnomaly: false, rollingAvgSpread: 0,
        sessionName, checkedAt: Date.now(),
      };
    }

    const currentSpread    = tick.ask - tick.bid;
    const rollingAvgSpread = SpreadGuard.updateHistory(sym, currentSpread);
    const spreadOk         = currentSpread <= effectiveMax;
    const spreadRatio      = effectiveMax > 0 ? currentSpread / effectiveMax : 0;
    const isAnomaly        = rollingAvgSpread > 0 && currentSpread > rollingAvgSpread * 2.5;

    return {
      symbol: sym, currentBid: tick.bid, currentAsk: tick.ask, currentSpread,
      maxAllowedSpread, effectiveMax, spreadOk, spreadRatio,
      isAnomaly, rollingAvgSpread, sessionName, checkedAt: Date.now(),
    };
  }

  public static isSpreadAcceptable(symbol: string): boolean {
    const r = SpreadGuard.check(symbol);
    return r.spreadOk && !r.isAnomaly;
  }

  public static getHistory(symbol: string): number[] {
    return g.__nexus_spread_history.get(symbol.toUpperCase()) ?? [];
  }
}
