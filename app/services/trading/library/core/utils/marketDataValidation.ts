import { MarketData } from '../interfaces';

export function validateMarketData(data: MarketData[]): void {
  if (!data || data.length === 0) {
    throw new Error('[CAPA 0 ERROR] Empty market data received');
  }

  for (const candle of data) {

    if (
      candle.open === undefined ||
      candle.high === undefined ||
      candle.low === undefined ||
      candle.close === undefined
    ) {
      throw new Error('[CAPA 0 ERROR] Invalid OHLC structure');
    }

    if (candle.high < candle.low) {
      throw new Error('[CAPA 0 ERROR] High < Low inconsistency');
    }

    if (candle.open < candle.low || candle.open > candle.high) {
      throw new Error('[CAPA 0 ERROR] Open out of range');
    }

    if (candle.close < candle.low || candle.close > candle.high) {
      throw new Error('[CAPA 0 ERROR] Close out of range');
    }

    if (!candle.time || candle.time <= 0) {
      throw new Error('[CAPA 0 ERROR] Invalid timestamp');
    }

    if (!candle.source) {
      throw new Error('[CAPA 0 ERROR] Missing data source');
    }
  }
}
