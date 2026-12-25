import { MarketData } from '../core/interfaces';
import { validateMarketData } from '../core/utils/marketDataValidation';
import { validateMarketDataOptimized } from '../core/utils/marketDataValidationOptimized';
import { TradingConfig } from '../core/config/tradingConfig';
import { RUNTIME_MODE } from '../core/config/runtimeMode';

export function normalizeMarketData(rawData: any, source: 'simulated' | 'mt5'): MarketData[] {
  if (TradingConfig.dataSource === 'mt5' && (!rawData || rawData.length === 0)) {
    console.warn('[MT5 WARNING] No data received from MT5 bridge');
    return [];
  }

  // adaptar estructura futura MT5 → formato interno
  const normalized = rawData.map((candle: any) => ({
    time: candle.time,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume || 0,
    source
  }));

  if (normalized.length > 10000) {
    console.warn('[CAPA 0 WARNING] Large dataset detected');
  }

  if (normalized.length > 0) {
    if (RUNTIME_MODE === 'production') {
      console.log('[CAPA 0] Optimized validation active (low overhead mode)');
      validateMarketDataOptimized(normalized);
    } else {
      console.log('[CAPA 0] Full validation active (debug mode)');
      validateMarketData(normalized);
    }
  }

  return normalized;
}
