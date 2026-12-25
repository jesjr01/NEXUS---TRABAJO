import { MarketData } from '../interfaces';

export function validateMarketDataOptimized(data: MarketData[]): void {

  if (!data || data.length === 0) {
    throw new Error('[CAPA 0 ERROR] Empty market data');
  }

  for (let i = 0; i < data.length; i++) {

    const c = data[i];

    // CHECKS LIGHTWEIGHT (production optimized)
    if (!c.open || !c.high || !c.low || !c.close) {
      throw new Error('[CAPA 0 ERROR] Missing OHLC');
    }

    if (c.high < c.low) {
      throw new Error('[CAPA 0 ERROR] Invalid range');
    }

    if (!c.time) {
      throw new Error('[CAPA 0 ERROR] Missing timestamp');
    }

    if (c.source === undefined) {
      throw new Error('[CAPA 0 ERROR] Missing source');
    }

  }
}
