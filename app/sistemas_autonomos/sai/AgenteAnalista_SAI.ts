import { SAIStore } from './SAIStore';

// ============================================================================
// AGENTE ANALISTA SAI — Calcula matrices de rendimiento cada 30 minutos
// ============================================================================
// TRIGGER: setInterval 30min desde SAIScheduler
// MODO:    Lector puro — lee historial_quantum/, escribe matrices/
// REGLA:   Nunca toca C0-C8. Fail-silent absoluto.
// ============================================================================

const MARKETS = ['BTCUSD', 'XAUUSD', 'EURUSD', 'GBPUSD', 'SP500'];

export class AgenteAnalista_SAI {
  private static isRunning = false;

  public static async compute(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      let totalProcessed = 0;
      const globalStats: any = { markets: {} };

      for (const market of MARKETS) {
        const trades = SAIStore.readHistorialQuantum(market, undefined, 500);
        if (trades.length === 0) continue;

        const matrix    = AgenteAnalista_SAI._calcPerformanceMatrix(market, trades);
        const accountab = AgenteAnalista_SAI._calcModelAccountability(market, trades);

        await SAIStore.writeMatrix(market, matrix);
        await SAIStore.writeAccountability(market, accountab);
        globalStats.markets[market] = {
          winRate:    matrix.winRate,
          pnlNeto:    matrix.pnlNeto,
          totalTrades: matrix.totalTrades,
        };
        totalProcessed += trades.length;
      }

      // Calcular salud global
      const health = AgenteAnalista_SAI._calcGlobalHealth(globalStats);
      await SAIStore.writeGlobalHealth(health);

      if (totalProcessed > 0) {
        console.log(`[SAI-ANALISTA] 📊 Matrices actualizadas — ${totalProcessed} trades analizados.`);
      }
    } catch (err: any) {
      console.warn('[SAI-ANALISTA] Error en compute:', err?.message);
    } finally {
      this.isRunning = false;
    }
  }

  // ── Matriz de rendimiento por mercado ─────────────────────────────────────
  private static _calcPerformanceMatrix(market: string, trades: any[]): any {
    const byStyle:     Record<string, any> = {};
    const byRegime:    Record<string, any> = {};
    const byHour:      Record<string, any> = {};
    const byDayOfWeek: Record<string, any> = {};

    let wins = 0, totalPnl = 0, totalSlippage = 0, maxSlippage = 0;
    let totalDuration = 0, gainSum = 0, lossSum = 0;
    let bestStreak = 0, worstStreak = 0, curStreak = 0;

    for (const t of trades) {
      const pnl      = t.reality?.pnl_neto ?? t.reality?.profit ?? 0;
      const isWin    = pnl > 0;
      const style    = t.intention?.strategyId?.includes('SCALP') ? 'SCALPING'
                     : t.intention?.strategyId?.includes('INTRA') ? 'INTRADAY'
                     : t.intention?.strategyId?.includes('SWING') ? 'SWING' : 'SCALPING';
      const regime   = t.forensics?.regime_at_open || 'UNKNOWN';
      const slip     = t.forensics?.slippage_pips  || 0;
      const dur      = t.reality?.duration_min      || 0;
      const openTime = t.reality?.openTime;
      const hour     = openTime ? new Date(openTime * 1000).getUTCHours().toString()  : 'UNKNOWN';
      const dow      = openTime ? new Date(openTime * 1000).getUTCDay().toString()    : 'UNKNOWN';

      if (isWin) { wins++; gainSum += pnl; curStreak = Math.max(0, curStreak) + 1; bestStreak = Math.max(bestStreak, curStreak); }
      else       { lossSum += Math.abs(pnl); curStreak = Math.min(0, curStreak) - 1; worstStreak = Math.min(worstStreak, curStreak); }

      totalPnl      += pnl;
      totalSlippage += slip;
      maxSlippage    = Math.max(maxSlippage, slip);
      totalDuration += dur;

      // Agregar por estilo
      if (!byStyle[style]) byStyle[style] = { totalTrades: 0, wins: 0, pnlNeto: 0, avgDuration: 0 };
      byStyle[style].totalTrades++; byStyle[style].wins += isWin ? 1 : 0; byStyle[style].pnlNeto += pnl;

      // Agregar por régimen
      if (!byRegime[regime]) byRegime[regime] = { totalTrades: 0, wins: 0, pnlNeto: 0 };
      byRegime[regime].totalTrades++; byRegime[regime].wins += isWin ? 1 : 0; byRegime[regime].pnlNeto += pnl;

      // Agregar por hora
      if (!byHour[hour]) byHour[hour] = { totalTrades: 0, wins: 0 };
      byHour[hour].totalTrades++; byHour[hour].wins += isWin ? 1 : 0;

      // Agregar por día de semana
      if (!byDayOfWeek[dow]) byDayOfWeek[dow] = { totalTrades: 0, wins: 0 };
      byDayOfWeek[dow].totalTrades++; byDayOfWeek[dow].wins += isWin ? 1 : 0;
    }

    const n          = trades.length;
    const winRate    = n > 0 ? wins / n : 0;
    const avgGain    = wins > 0       ? gainSum / wins           : 0;
    const avgLoss    = (n - wins) > 0 ? lossSum / (n - wins)    : 0;
    const expectancy = (winRate * avgGain) - ((1 - winRate) * avgLoss);

    // Calcular winRate por grupo
    for (const g of [byStyle, byRegime, byHour, byDayOfWeek]) {
      for (const k of Object.keys(g)) {
        g[k].winRate = g[k].totalTrades > 0 ? g[k].wins / g[k].totalTrades : 0;
      }
    }
    // avgDuration por estilo
    for (const s of Object.keys(byStyle)) {
      byStyle[s].avgDuration = byStyle[s].totalTrades > 0 ? totalDuration / byStyle[s].totalTrades : 0;
    }

    return {
      lastUpdated:   new Date().toISOString(),
      market,
      totalTrades:   n,
      winRate:       Math.round(winRate * 10000) / 10000,
      pnlNeto:       Math.round(totalPnl * 100) / 100,
      expectancy:    Math.round(expectancy * 100) / 100,
      profitFactor:  lossSum > 0 ? Math.round((gainSum / lossSum) * 100) / 100 : gainSum > 0 ? 999 : 0,
      avgDuration:   n > 0 ? Math.round(totalDuration / n * 10) / 10 : 0,
      avgSlippage:   n > 0 ? Math.round((totalSlippage / n) * 10) / 10 : 0,
      maxSlippage:   Math.round(maxSlippage * 10) / 10,
      byStyle, byRegime, byHour, byDayOfWeek,
      bestStreak,
      worstStreak: Math.abs(worstStreak),
    };
  }

  // ── Accountability de modelos ─────────────────────────────────────────────
  private static _calcModelAccountability(market: string, trades: any[]): any {
    const models: Record<string, any> = {};

    for (const t of trades) {
      const confs  = t.intention?.modelConfidences || {};
      const isWin  = (t.reality?.pnl_neto ?? t.reality?.profit ?? 0) > 0;
      for (const [modelKey, conf] of Object.entries(confs)) {
        const c = Number(conf);
        if (!models[modelKey]) models[modelKey] = { votes: 0, wins: 0, totalConf: 0, confOnWins: 0, confOnLoss: 0 };
        models[modelKey].votes++;
        models[modelKey].totalConf += c;
        if (isWin) { models[modelKey].wins++; models[modelKey].confOnWins += c; }
        else       { models[modelKey].confOnLoss += c; }
      }
    }

    // Calcular métricas finales por modelo
    for (const m of Object.keys(models)) {
      const d = models[m];
      d.winRate          = d.votes > 0 ? Math.round((d.wins / d.votes) * 10000) / 10000 : 0;
      d.avgConfidence    = d.votes > 0 ? Math.round((d.totalConf / d.votes) * 10000) / 10000 : 0;
      d.avgConfOnWins    = d.wins > 0        ? Math.round((d.confOnWins / d.wins) * 10000) / 10000 : 0;
      d.avgConfOnLosses  = (d.votes - d.wins) > 0 ? Math.round((d.confOnLoss / (d.votes - d.wins)) * 10000) / 10000 : 0;
    }

    return { lastUpdated: new Date().toISOString(), market, models };
  }

  // ── Salud global del sistema ──────────────────────────────────────────────
  private static _calcGlobalHealth(globalStats: any): any {
    const markets = Object.entries(globalStats.markets) as [string, any][];
    if (markets.length === 0) return { lastUpdated: new Date().toISOString(), alerts: [] };

    const overall     = markets.reduce((acc, [, v]) => { acc.pnl += v.pnlNeto; acc.trades += v.totalTrades; return acc; }, { pnl: 0, trades: 0 });
    const bestMarket  = markets.sort(([,a],[,b]) => b.pnlNeto - a.pnlNeto)[0]?.[0] || null;
    const worstMarket = markets.sort(([,a],[,b]) => a.pnlNeto - b.pnlNeto)[0]?.[0] || null;
    const alerts: string[] = [];

    for (const [mkt, v] of markets) {
      if (v.winRate < 0.40 && v.totalTrades >= 10) alerts.push(`⚠️ ${mkt}: WinRate ${(v.winRate * 100).toFixed(1)}% — bajo umbral 40%`);
    }

    return {
      lastUpdated: new Date().toISOString(),
      overallPnL:  Math.round(overall.pnl * 100) / 100,
      totalTrades: overall.trades,
      bestMarket,
      worstMarket,
      alerts,
      marketSummary: globalStats.markets,
    };
  }
}
