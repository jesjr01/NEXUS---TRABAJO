import { TradingConfig } from '../config/tradingConfig';

export function canExecuteRealTrades(): boolean {
  return TradingConfig.environment === 'real' && TradingConfig.isLiveTrading === true;
}
