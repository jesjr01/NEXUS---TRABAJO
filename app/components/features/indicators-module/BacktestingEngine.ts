/**
 * FASE 8 — Motor de Backtesting Cuantitativo
 * Simulación de ejecución histórica con métricas de rendimiento.
 */

import { QuantitativeEngine } from './QuantitativeEngine';

export interface BacktestTrade {
  type: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  profit: number;
  entryTime: string;
  exitTime: string;
  status: 'WIN' | 'LOSS';
}

export interface BacktestMetrics {
  totalTrades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  expectancy: number;
  netProfit: number;
  trades: BacktestTrade[];
}



export class BacktestingEngine {
  /**
   * Ejecuta una simulación sobre un conjunto de datos históricos.
   */
  static run(
    historicalData: any[], 
    indicatorIds: string[], 
    onProgress?: (progress: number) => void
  ): BacktestMetrics {
    const trades: BacktestTrade[] = [];
    let balance = 10000; // Balance inicial ficticio
    let equity = balance;
    let peak = balance;
    let maxDrawdown = 0;
    
    let activeTrade: Partial<BacktestTrade> | null = null;

    // Simulamos paso a paso (reproducción tick-level simplificada por velas)
    for (let i = 20; i < historicalData.length; i++) {
      const currentCandle = historicalData[i];
      
      // 1. Generar señal para este punto en el tiempo
      // En un entorno real, aquí llamaríamos a los indicadores reales sobre el subconjunto data[0...i]
      const mockRawSignals = indicatorIds.map(id => ({
        id,
        type: 'momentum' as any,
        value: (Math.random() * 2) - 1,
        weight: 0.8
      }));
      
      const analysis = QuantitativeEngine.evaluate(mockRawSignals);

      // 2. Lógica de Ejecución (Gestión de Trades)
      if (!activeTrade) {
        if (analysis.signal === 'BUY' && analysis.probability > 75) {
          activeTrade = {
            type: 'BUY',
            entryPrice: currentCandle.close,
            entryTime: currentCandle.time
          };
        } else if (analysis.signal === 'SELL' && analysis.probability > 75) {
          activeTrade = {
            type: 'SELL',
            entryPrice: currentCandle.close,
            entryTime: currentCandle.time
          };
        }
      } else {
        // Lógica de salida (Take Profit / Stop Loss simplificado o cambio de señal)
        const priceChange = activeTrade.type === 'BUY' 
          ? (currentCandle.close - activeTrade.entryPrice!) 
          : (activeTrade.entryPrice! - currentCandle.close);
        
        const pips = priceChange * 10000;

        if (pips > 50 || pips < -30 || (activeTrade.type === 'BUY' && analysis.signal === 'SELL') || (activeTrade.type === 'SELL' && analysis.signal === 'BUY')) {
          const profit = pips * 10; // 10 USD por pip
          balance += profit;
          
          trades.push({
            ...activeTrade as BacktestTrade,
            exitPrice: currentCandle.close,
            exitTime: currentCandle.time,
            profit,
            status: profit > 0 ? 'WIN' : 'LOSS'
          });
          
          activeTrade = null;
        }
      }

      // Cálculo de Drawdown
      equity = balance + (activeTrade ? ((activeTrade.type === 'BUY' ? (currentCandle.close - activeTrade.entryPrice!) : (activeTrade.entryPrice! - currentCandle.close)) * 10000 * 10) : 0);
      if (equity > peak) peak = equity;
      const dd = ((peak - equity) / peak) * 100;
      if (dd > maxDrawdown) maxDrawdown = dd;

      if (onProgress && i % 10 === 0) {
        onProgress(Math.floor((i / historicalData.length) * 100));
      }
    }

    // Métricas Finales
    const wins = trades.filter(t => t.status === 'WIN');
    const losses = trades.filter(t => t.status === 'LOSS');
    
    const totalWinProfit = wins.reduce((sum, t) => sum + t.profit, 0);
    const totalLossAmount = Math.abs(losses.reduce((sum, t) => sum + t.profit, 0));

    return {
      totalTrades: trades.length,
      winRate: trades.length > 0 ? (wins.length / trades.length) * 100 : 0,
      profitFactor: totalLossAmount > 0 ? totalWinProfit / totalLossAmount : totalWinProfit,
      maxDrawdown,
      expectancy: trades.length > 0 ? (totalWinProfit - totalLossAmount) / trades.length : 0,
      netProfit: balance - 10000,
      trades
    };
  }
}
