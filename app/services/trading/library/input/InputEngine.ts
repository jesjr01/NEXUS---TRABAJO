import { TradingConfig } from '../core/config/tradingConfig';
import { MarketData } from '../core/interfaces';

export class InputEngine {
  public static getMarketData(count: number, pair: string = 'EURUSD', timeframe: string = 'M15'): MarketData[] {
    // ELIMINACION SUPERESTRICTA: No existen datos simulados.
    // Solo permitimos paso si viaja a traves del pipe de MT5 real.
    return [];
  }

  public static getNextTick(lastReal: any, pair: string, timeframe: string): { tick: MarketData, isNewCandle: boolean } | null {
    // ELIMINACION SUPERESTRICTA: Si no hay feed de MT5, retornamos null.
    return null;
  }
}
