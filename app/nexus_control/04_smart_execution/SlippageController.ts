// ============================================================================
// NQCL-4 — SLIPPAGE CONTROLLER — OPERATIVO
// ============================================================================
// Control de slippage por dirección de orden.
// BUY:  currentAsk - signal.entry_price  (precio subió → nos cuesta más)
// SELL: signal.entry_price - currentBid  (precio bajó → ganamos menos)
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

export const MAX_SLIPPAGE_CONFIG: Record<string, number> = {
  'EURUSD': 0.00020,   // 2 pips
  'GBPUSD': 0.00025,   // 2.5 pips
  'XAUUSD': 0.30,      // 30 centavos
  'BTCUSD': 100.0,     // 100 USD
  'SP500':  5.0,       // 5 puntos
};

export interface SlippageCheckResult {
  symbol:          string;
  expectedPrice:   number;
  currentPrice:    number;
  slippage:        number;
  slippagePct:     number;   // slippage / expectedPrice × 100
  maxAllowed:      number;
  slippageOk:      boolean;
  direction:       'BUY' | 'SELL' | 'UNKNOWN';
  checkedAt:       number;
}

export class SlippageController {

  // ── Verificación por dirección de orden ──────────────────────────────────
  public static check(
    symbol:        string,
    expectedPrice: number,
    currentPrice:  number,
    direction:     'BUY' | 'SELL' | 'UNKNOWN' = 'UNKNOWN'
  ): SlippageCheckResult {
    const sym = symbol.toUpperCase();
    const maxAllowed = MAX_SLIPPAGE_CONFIG[sym] ?? 999;

    // Slippage direccional: solo el slippage adverso importa
    let slippage: number;
    if (direction === 'BUY') {
      slippage = Math.max(0, currentPrice - expectedPrice); // nos costó más
    } else if (direction === 'SELL') {
      slippage = Math.max(0, expectedPrice - currentPrice); // recibimos menos
    } else {
      slippage = Math.abs(currentPrice - expectedPrice);    // sin dirección → absoluto
    }

    const slippagePct = expectedPrice > 0 ? (slippage / expectedPrice) * 100 : 0;
    const slippageOk  = slippage <= maxAllowed;

    return {
      symbol: sym, expectedPrice, currentPrice, slippage,
      slippagePct: Math.round(slippagePct * 10000) / 10000,
      maxAllowed, slippageOk, direction, checkedAt: Date.now(),
    };
  }

  // ── Verificación rápida con datos de mercado desde RAM ────────────────────
  public static checkFromRAM(
    symbol:        string,
    expectedPrice: number,
    direction:     'BUY' | 'SELL'
  ): SlippageCheckResult {
    try {
      const tick = (global as any).__nexus_store?.marketData?.get(symbol.toUpperCase());
      const side = direction === 'BUY' ? 'ask' : 'bid';
      const currentPrice = tick?.[side] ?? expectedPrice;
      return SlippageController.check(symbol, expectedPrice, currentPrice, direction);
    } catch {
      // Sin datos de mercado → slippage cero (no bloquear)
      return SlippageController.check(symbol, expectedPrice, expectedPrice, direction);
    }
  }

  public static isSlippageAcceptable(symbol: string, expected: number, current: number): boolean {
    return SlippageController.check(symbol, expected, current).slippageOk;
  }
}
