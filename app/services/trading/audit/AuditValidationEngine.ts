// ============================================================================
// NEXUS QUANTUM AUDIT ENGINE — Motor de datos para el panel de auditoría
// Modo: Solo lectura pasiva del endpoint /api/audit/stream
// NO toca Capa 8, NO toca RAM de señales, NO escribe nada
// ============================================================================

export interface TradeLifecycle {
  tradeId: string;
  ticket: string;
  symbol: string;
  status: 'PENDING' | 'LOCKED' | 'EXECUTED' | 'CLOSED';
  openPrice: number;
  closePrice: number;
  stopLoss: number;
  takeProfit: number;
  profit: number;
  netProfit: number;
  commission: number;
  swap: number;
  tradingType: string;
  style: string;
  strategyId: string;
  executionIntegrity: 'VALID' | 'DEGRADED';
  lotSize: number;
  openedAt: number;
  closedAt?: number;
  durationMinutes?: number;
  direction?: 'BUY' | 'SELL';
  originalSl?: number;
  originalTp?: number;
  entryPriceNexus?: number;
  riskAmount?: number;
  slPips?: number;
  tpPips?: number;
  session?: 'LONDON' | 'LONDON_NY_OVERLAP' | 'NY' | 'OTHER_ASIA';
  traceId?: string;
}

export interface LiveSignal {
  tradeId: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  status: 'PENDING' | 'LOCKED' | 'EXECUTED';
  style: string;
  strategyId: string;
  riskAmount: number;
  stopLoss: number;
  takeProfit: number;
  openPrice: number;
  createdAt: number;
  elapsedMinutes: number;
  mt5Ticket?: string;
  traceId?: string;
}

export interface AccountState {
  account_equity: number;
  account_balance: number;
  account_margin: number;
  account_free_margin: number;
  account_drawdown: number;
  daily_pnl: number;
  consecutive_losses: number;
  consecutive_wins: number;
  daily_trade_count: number;
  session_state: string;
  timestamp: number;
}

export interface PeriodMetrics {
  trades: number;
  netProfit: number;
  winRate: number;
  profitFactor: number;
  expectancy: number;
  totalCommission: number;
  totalSwap: number;
}

export interface ScalpingHealth {
  consecutive_losses: number;
  consecutive_wins: number;
  style_drawdown_usd: number;
  daily_pnl: number;
  daily_trade_count: number;
  total_trades: number;
  net_profit: number;
}

export interface ComputedMetrics {
  trades: number;
  netProfit: number;
  winRate: number;
  profitFactor: number;
  expectancy: number;
  totalCommission: number;
  totalSwap: number;
  avgDurationMinutes: number;
  byPeriod: {
    daily: PeriodMetrics;
    weekly: PeriodMetrics;
    monthly: PeriodMetrics;
    annual: PeriodMetrics;
  };
  bySymbol: Record<string, PeriodMetrics>;
  byStyle: Record<string, PeriodMetrics>;
  bySession?: Record<string, PeriodMetrics>;
  scalpingHealth?: ScalpingHealth;
}

/**
 * CONTRATO MAESTRO PARA CAPA 7 (STANDBY)
 * Diseñado formalmente según AUDITORIA.md para cuando el usuario decida consumirlo.
 */
export interface StyleAuditPayload {
  style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION';
  daily_pnl: number;
  daily_trade_count: number;
  consecutive_losses: number;
  consecutive_wins: number;
  style_drawdown: number;
  netProfit: number;
  winRate: number;
  expectancy: number;
  profitFactor: number;
  netPips: number;
  avgDurationMinutes: number;
  bestSession: string;
  worstSession: string;
  executionIntegrity: 'VALID' | 'DEGRADED';
}

export interface PerformanceMetrics {
  totalTrades: number;
  winRate: number;
  totalPipsWon: number;
  totalPipsLost: number;
  netPips: number;
  avgProfit: number;
  avgLoss: number;
}

export interface StrategyRanking {
  bestMarket: string;
  bestTradingType: string;
  worstStrategy: string;
  rankings: Record<string, any>;
}

export interface EquityPoint {
  tradeId: string;
  balance: number;
  timestamp: number;
}

export interface CapitalMetrics {
  initialCapital: number;
  currentBalance: number;
  peakBalance: number;
  totalProfitMoney: number;
  totalLossMoney: number;
  netProfit: number;
  roi: number;
  currentDrawdown: number;
  maxDrawdown: number;
  equityHistory: EquityPoint[];
}

export interface SignalLifecycle {
  signalId: string;
  id?: string;
  symbol: string;
  status: 'PENDING' | 'LOCKED' | 'EXECUTED' | 'CLOSED';
  openPrice: number;
  entry?: number;
  closePrice?: number;
  stopLoss: number;
  takeProfit: number;
  tradingType: string;
  strategyId: string;
  pips?: number;
  estimatedProfit?: number;
  profit?: number;
  result?: 'WIN' | 'LOSS' | 'BREAK-EVEN';
  openedAt: number;
  closedAt?: number;
  lotSize: number;
}

export interface SignalMetrics {
  totalSignals: number;
  estimatedProfit: number;
  estimatedLoss: number;
  netEstimated: number;
  winRate: number;
  winningSignals: number;
  losingSignals: number;
}

const STYLE_TO_TF: Record<string, string> = {
  SCALPING: 'M5', INTRADAY: 'M15', SWING: 'H4', POSITION: 'D1', POSITIONAL: 'D1'
};

function inferStyle(strategyId: string): string {
  const upper = (strategyId || '').toUpperCase();
  for (const key of Object.keys(STYLE_TO_TF)) {
    if (upper.includes(key)) return key;
  }
  return 'UNKNOWN';
}

export class AuditValidationEngine {
  private static instance: AuditValidationEngine;
  private listeners: ((alert: any) => void)[] = [];

  // Datos sincronizados desde /api/audit/stream
  private closedTrades: TradeLifecycle[] = [];
  private liveSignals: LiveSignal[] = [];
  private accountState: AccountState | null = null;
  private computedMetrics: ComputedMetrics | null = null;
  // [BUNKER MULTIBROKER] Broker activo recibido desde el stream de auditoría
  private brokerActivo: string | null = null;

  // Legado — compatibilidad con código existente
  private trades: Map<string, TradeLifecycle> = new Map();
  private signals: Map<string, SignalLifecycle> = new Map();
  private initialCapital: number = 10000;
  private currentBalance: number = 10000;
  private peakBalance: number = 10000;
  private equityHistory: EquityPoint[] = [];
  private maxDrawdown: number = 0;
  private totalProfitMoney: number = 0;
  private totalLossMoney: number = 0;
  private estimatedProfit: number = 0;
  private estimatedLoss: number = 0;

  private eventSource: EventSource | null = null;

  private constructor() {
    this.initSSE();
  }

  private initSSE() {
    if (typeof window === 'undefined') return;

    if (this.eventSource) {
      this.eventSource.close();
    }

    this.eventSource = new EventSource('/api/audit/stream');

    this.eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.status === 'connected') return;
        this.procesarDatosSSE(data);
      } catch (e) {
        console.warn('[AUDIT ENGINE] Error parseando datos SSE:', e);
      }
    };

    this.eventSource.onerror = () => {
      console.warn('[AUDIT ENGINE] Conexión SSE perdida. Reconectando en 5s...');
      setTimeout(() => this.initSSE(), 5000);
    };
  }

  private procesarDatosSSE(data: any) {
    try {
      if (data.accountState) {
        this.accountState = data.accountState;
      }

      if (data.computedMetrics) {
        this.computedMetrics = data.computedMetrics;
      }

      if (Array.isArray(data.signals)) {
        this.liveSignals = data.signals.map((s: any): LiveSignal => ({
          tradeId:        s.tradeId || '',
          symbol:         s.symbol || '',
          action:         s.action || 'BUY',
          status:         s.status || 'PENDING',
          style:          s.style || 'SCALPING',
          strategyId:     s.strategyId || '',
          riskAmount:     s.riskAmount || 0,
          stopLoss:       s.stopLoss || 0,
          takeProfit:     s.takeProfit || 0,
          openPrice:      s.openPrice || 0,
          createdAt:      s.createdAt || Date.now(),
          elapsedMinutes: s.createdAt ? Math.floor((Date.now() - s.createdAt) / 60000) : 0,
          mt5Ticket:      s.mt5Ticket || s.ticket || undefined,
          traceId:        s.traceId || undefined,
        }));
      }

      if (Array.isArray(data.closedTrades)) {
        const approvalMap = new Map<string, any>();
        if (Array.isArray(data.approvedTrades)) {
          for (const ap of data.approvedTrades) {
            if (ap.tradeId) approvalMap.set(ap.tradeId, ap);
          }
        }

        this.closedTrades = data.closedTrades
          .filter((t: any) => t.actionType === 'CLOSED' || t.profit !== undefined)
          .map((t: any): TradeLifecycle => {
            const netProfit = (t.profit || 0) + (t.commission || 0) + (t.swap || 0);
            const durationMs = t.timeClose && t.timeOpen
              ? (t.timeClose - t.timeOpen) * 1000 : 0;
            const ap = approvalMap.get(t.tradeId);
            const strategyId = ap?.strategyId || t.strategyId || 'UNKNOWN';
            const style = t.style || inferStyle(strategyId);

            return {
              tradeId:          t.tradeId || '',
              ticket:           String(t.mt5Ticket || t.ticket || ''),
              symbol:           t.symbol || '',
              status:           'CLOSED',
              openPrice:        t.openPrice || 0,
              closePrice:       t.closePrice || 0,
              stopLoss:         ap?.stopLoss  || 0,
              takeProfit:       ap?.takeProfit || 0,
              profit:           t.profit || 0,
              netProfit:        parseFloat(netProfit.toFixed(2)),
              commission:       t.commission || 0,
              swap:             t.swap || 0,
              tradingType:      style,
              style,
              strategyId,
              executionIntegrity: 'VALID',
              lotSize:          t.lotSize || 0,
              openedAt:         t.timeOpen ? t.timeOpen * 1000 : (t.timestamp || Date.now()),
              closedAt:         t.timeClose ? t.timeClose * 1000 : (t.closedAtMs || undefined),
              durationMinutes:  durationMs > 0 ? parseFloat((durationMs / 60000).toFixed(1)) : undefined,
              direction:        ap?.action        || undefined,
              originalSl:       ap?.stopLoss      || undefined,
              originalTp:       ap?.takeProfit    || undefined,
              entryPriceNexus:  ap?.executionPrice || undefined,
              riskAmount:       ap?.riskAmount     || undefined,
              slPips:           ap?.slPips         || undefined,
              tpPips:           ap?.tpPips         || undefined,
              session:          t.session          || undefined,
              traceId:          t.traceId          || ap?.traceId || undefined,
            };
          })
          .sort((a: TradeLifecycle, b: TradeLifecycle) => (b.closedAt || 0) - (a.closedAt || 0));

        this.trades.clear();
        for (const t of this.closedTrades) {
          this.trades.set(t.tradeId, t);
        }
      }

      if (data.ledger) {
        this.currentBalance   = data.ledger.totalBalance || 10000;
        this.totalProfitMoney = data.ledger.totalProfit  || 0;
        this.totalLossMoney   = data.ledger.totalLoss    || 0;
        this.equityHistory    = data.ledger.equityHistory || [];
      }

      // [BUNKER MULTIBROKER] Capturar el broker activo desde el stream
      if (data.brokerActivo && typeof data.brokerActivo === 'string') {
        this.brokerActivo = data.brokerActivo;
      }

    } catch (e) {
      console.warn('[QUANTUM AUDIT ENGINE] Fallo al procesar datos SSE', e);
    }
  }

  public static getInstance(): AuditValidationEngine {
    if (!AuditValidationEngine.instance) {
      AuditValidationEngine.instance = new AuditValidationEngine();
    }
    return AuditValidationEngine.instance;
  }

  public subscribe(listener: (alert: any) => void) {
    this.listeners.push(listener);
    return () => { this.listeners = this.listeners.filter(l => l !== listener); };
  }

  private notifyListeners(alert: any) {
    this.listeners.forEach(l => l(alert));
  }

  // ── MÉTODOS DE LECTURA LIMPIA PARA LA UI Y COMPONENTES ───────────────────

  public getAccountState(): AccountState | null {
    return this.accountState;
  }

  // [BUNKER MULTIBROKER] Nombre del broker activo según el último stream recibido
  public getBrokerActivo(): string | null {
    return this.brokerActivo;
  }

  public getComputedMetrics(): ComputedMetrics | null {
    return this.computedMetrics;
  }

  public getLiveSignals(): LiveSignal[] {
    return this.liveSignals;
  }

  public getClosedTrades(): TradeLifecycle[] {
    return this.closedTrades;
  }

  public getClosedTradesPage(
    page: number = 1,
    pageSize: number = 20,
    filters?: { symbol?: string; result?: 'WIN' | 'LOSS'; period?: string; session?: string }
  ): { data: TradeLifecycle[]; total: number; pages: number } {
    let list = this.closedTrades;

    if (filters?.symbol) {
      list = list.filter(t => t.symbol === filters.symbol);
    }

    if (filters?.result) {
      if (filters.result === 'WIN') list = list.filter(t => t.netProfit > 0);
      else if (filters.result === 'LOSS') list = list.filter(t => t.netProfit <= 0);
    }

    if (filters?.session) {
      list = list.filter(t => t.session === filters.session);
    }

    if (filters?.period) {
      const now = Date.now();
      const MS = { daily: 86400000, weekly: 604800000, monthly: 2592000000, annual: 31536000000 };
      const limit = (MS as any)[filters.period];
      if (limit) {
        list = list.filter(t => t.closedAt && (now - t.closedAt) <= limit);
      }
    }

    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, pages };
  }

  public getCapitalMetrics(): CapitalMetrics {
    return {
      initialCapital: this.initialCapital,
      currentBalance: this.currentBalance,
      peakBalance: this.peakBalance,
      totalProfitMoney: this.totalProfitMoney,
      totalLossMoney: this.totalLossMoney,
      netProfit: this.currentBalance - this.initialCapital,
      roi: this.initialCapital > 0 ? ((this.currentBalance - this.initialCapital) / this.initialCapital) * 100 : 0,
      currentDrawdown: this.accountState?.account_drawdown || 0,
      maxDrawdown: this.maxDrawdown,
      equityHistory: this.equityHistory,
    };
  }

  public getScalpingHealth(): ScalpingHealth | null {
    return this.computedMetrics?.scalpingHealth || null;
  }

  public getBySession(): Record<string, PeriodMetrics> {
    return this.computedMetrics?.bySession || {};
  }

  public getSessionMetrics(session: string): PeriodMetrics | null {
    return this.computedMetrics?.bySession?.[session] || null;
  }

  /**
   * CONTRATO DE SALIDA PARA CAPA 7 (STANDBY — NO TOCA CAPA 7)
   * Listo para ser consumido en el futuro por cualquier Router o Motor de Riesgo.
   */
  public getStyleAuditPayload(style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION'): StyleAuditPayload {
    const styleTrades = this.closedTrades.filter(t => t.style === style);
    const styleMetrics = this.computedMetrics?.byStyle?.[style];
    const scalpingHealth = this.computedMetrics?.scalpingHealth;

    const sessionMap: Record<string, { wins: number; total: number; profit: number }> = {};
    for (const t of styleTrades) {
      const sess = t.session || 'OTHER_ASIA';
      if (!sessionMap[sess]) sessionMap[sess] = { wins: 0, total: 0, profit: 0 };
      sessionMap[sess].total++;
      sessionMap[sess].profit += t.netProfit;
      if (t.netProfit > 0) sessionMap[sess].wins++;
    }

    let bestSession = 'N/A';
    let worstSession = 'N/A';
    let bestProfit = -Infinity;
    let worstProfit = Infinity;

    for (const [sess, m] of Object.entries(sessionMap)) {
      if (m.profit > bestProfit) {
        bestProfit = m.profit;
        bestSession = sess;
      }
      if (m.profit < worstProfit) {
        worstProfit = m.profit;
        worstSession = sess;
      }
    }

    const factor = 10000;
    let netPips = 0;
    for (const t of styleTrades) {
      if (t.openPrice > 0 && t.closePrice > 0) {
        const diff = t.direction === 'BUY'
          ? (t.closePrice - t.openPrice) * factor
          : (t.openPrice - t.closePrice) * factor;
        netPips += diff;
      }
    }

    return {
      style,
      daily_pnl: style === 'SCALPING' && scalpingHealth ? scalpingHealth.daily_pnl : (this.accountState?.daily_pnl || 0),
      daily_trade_count: style === 'SCALPING' && scalpingHealth ? scalpingHealth.daily_trade_count : 0,
      consecutive_losses: style === 'SCALPING' && scalpingHealth ? scalpingHealth.consecutive_losses : 0,
      consecutive_wins: style === 'SCALPING' && scalpingHealth ? scalpingHealth.consecutive_wins : 0,
      style_drawdown: style === 'SCALPING' && scalpingHealth ? scalpingHealth.style_drawdown_usd : 0,
      netProfit: styleMetrics?.netProfit || 0,
      winRate: styleMetrics?.winRate || 0,
      expectancy: styleMetrics?.expectancy || 0,
      profitFactor: styleMetrics?.profitFactor || 0,
      netPips: parseFloat(netPips.toFixed(1)),
      avgDurationMinutes: this.computedMetrics?.avgDurationMinutes || 0,
      bestSession,
      worstSession,
      executionIntegrity: 'VALID',
    };
  }

  // ── MÉTODOS LEGADOS PRESERVADOS (COMPATIBILIDAD 100%) ─────────────────────

  public getPerformanceMetrics(groupBy: 'symbol' | 'tradingType' | 'strategyId', value: string): PerformanceMetrics {
    const trades = Array.from(this.trades.values()).filter(t => t.status === 'CLOSED' && (t as any)[groupBy] === value);
    const totalTrades = trades.length;
    if (totalTrades === 0) {
      return { totalTrades: 0, winRate: 0, totalPipsWon: 0, totalPipsLost: 0, netPips: 0, avgProfit: 0, avgLoss: 0 };
    }
    const factor = 10000;
    let winningTrades = 0, totalProfit = 0, totalLoss = 0, totalPipsWon = 0, totalPipsLost = 0;
    trades.forEach(t => {
      const pnl = t.netProfit;
      const pips = t.direction === 'BUY' ? (t.closePrice - t.openPrice) * factor : (t.openPrice - t.closePrice) * factor;
      if (pnl > 0) {
        winningTrades++;
        totalProfit += pnl;
        totalPipsWon += Math.max(0, pips);
      } else {
        totalLoss += Math.abs(pnl);
        totalPipsLost += Math.max(0, Math.abs(pips));
      }
    });
    return {
      totalTrades,
      winRate: (winningTrades / totalTrades) * 100,
      totalPipsWon,
      totalPipsLost,
      netPips: totalPipsWon - totalPipsLost,
      avgProfit: winningTrades > 0 ? totalProfit / winningTrades : 0,
      avgLoss: (totalTrades - winningTrades) > 0 ? totalLoss / (totalTrades - winningTrades) : 0,
    };
  }

  public getLiveTradeMetrics(tradeId: string, currentPrice: number) {
    const trade = this.trades.get(tradeId);
    if (!trade || (trade.status as any) !== 'OPEN' && trade.status !== 'EXECUTED') return null;
    const factor       = trade.symbol?.includes('JPY') ? 100 : 10000;
    const currentPips  = (currentPrice - trade.openPrice) * factor;
    const distanceToTP = Math.abs(trade.takeProfit - currentPrice) * factor;
    const distanceToSL = Math.abs(currentPrice - trade.stopLoss) * factor;
    return { currentPips, distanceToTP, distanceToSL };
  }

  public getStrategyRanking(): StrategyRanking {
    const symbols    = new Set(Array.from(this.trades.values()).map(t => t.symbol));
    const types      = new Set(Array.from(this.trades.values()).map(t => t.tradingType));
    const strategies = new Set(Array.from(this.trades.values()).map(t => t.strategyId));
    let bestMarket = '', maxMarketWR = -1;
    symbols.forEach(s => {
      const m = this.getPerformanceMetrics('symbol', s);
      if (m.winRate > maxMarketWR && m.totalTrades > 0) { maxMarketWR = m.winRate; bestMarket = s; }
    });
    let bestTradingType = '', maxTypeWR = -1;
    types.forEach(t => {
      const m = this.getPerformanceMetrics('tradingType', t);
      if (m.winRate > maxTypeWR && m.totalTrades > 0) { maxTypeWR = m.winRate; bestTradingType = t; }
    });
    let worstStrategy = '', minStrategyWR = 101;
    strategies.forEach(s => {
      const m = this.getPerformanceMetrics('strategyId', s);
      if (m.winRate < minStrategyWR && m.totalTrades > 0) { minStrategyWR = m.winRate; worstStrategy = s; }
    });
    return {
      bestMarket: bestMarket || 'N/A',
      bestTradingType: bestTradingType || 'N/A',
      worstStrategy: worstStrategy || 'N/A',
      rankings: {},
    };
  }

  public getAllTrades(): TradeLifecycle[] {
    return Array.from(this.trades.values());
  }

  public getAllSignals(): SignalLifecycle[] {
    return Array.from(this.signals.values());
  }

  public getSignalMetrics(): SignalMetrics {
    const arr  = Array.from(this.signals.values());
    const wins = arr.filter(s => s.result === 'WIN').length;
    const losses = arr.filter(s => s.result === 'LOSS').length;
    return {
      totalSignals:    arr.length,
      estimatedProfit: this.estimatedProfit,
      estimatedLoss:   this.estimatedLoss,
      netEstimated:    this.estimatedProfit - this.estimatedLoss,
      winRate:         arr.length > 0 ? (wins / arr.length) * 100 : 0,
      winningSignals:  wins,
      losingSignals:   losses,
    };
  }
}
export default AuditValidationEngine;
