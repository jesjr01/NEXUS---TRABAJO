import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import fs from 'fs';
import path from 'path';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { getActiveBroker } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';
import { nexusPath } from '@/app/lib/nexus-paths';

export const dynamic = 'force-dynamic';

const BUNKER_BASE = nexusPath('brokers_admin');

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

/**
 * Clasificador universal de sesión según hora UTC del trade (alineado con SessionEngineV1 y SessionGuard)
 */
function inferSessionFromTime(timestampMs: number): 'LONDON' | 'LONDON_NY_OVERLAP' | 'NY' | 'OTHER_ASIA' {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'OTHER_ASIA';
  const hourUTC = new Date(timestampMs).getUTCHours();
  if (hourUTC >= 12 && hourUTC < 16) return 'LONDON_NY_OVERLAP';
  if (hourUTC >= 7  && hourUTC < 12) return 'LONDON';
  if (hourUTC >= 16 && hourUTC < 20) return 'NY';
  return 'OTHER_ASIA';
}

function leerCarpetaBunker(carpeta: string): any[] {
  try {
    if (!fs.existsSync(carpeta)) return [];
    const archivos = fs.readdirSync(carpeta).filter(f => f.endsWith('.json'));
    const resultados: any[] = [];
    for (const archivo of archivos) {
      try {
        const contenido = fs.readFileSync(path.join(carpeta, archivo), 'utf-8');
        const data = JSON.parse(contenido.trim());
        if (data?.blockReason?.startsWith('NOTARIO_VENTANA_ACTIVA')) continue;
        resultados.push(data);
      } catch { }
    }
    return resultados;
  } catch { return []; }
}

// [BUNKER MULTIBROKER] Lee tickets SOLO del broker activo (aislado por BrokerRegistry)
function leerBrokerActivo(subcarpeta: string): any[] {
  try {
    const brokerActivo = getActiveBroker();
    const ruta = path.join(BUNKER_BASE, brokerActivo, subcarpeta);
    return leerCarpetaBunker(ruta);
  } catch { return []; }
}

// LEGACY: leerTodosLosBrokers — conservada como referencia de diagnóstico, NO usar en producción
function leerTodosLosBrokers(subcarpeta: string): any[] {
  try {
    if (!fs.existsSync(BUNKER_BASE)) return [];
    const brokers = fs.readdirSync(BUNKER_BASE, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
    const todos: any[] = [];
    for (const broker of brokers) {
      const ruta = path.join(BUNKER_BASE, broker, subcarpeta);
      todos.push(...leerCarpetaBunker(ruta));
    }
    return todos;
  } catch { return []; }
}

function calcularMetricas(
  closedTrades: any[],
  strategyMap: Map<string, string>,
  traceMap: Map<string, string>
) {
  const now = Date.now();
  const MS = { day: 86400000, week: 604800000, month: 2592000000, year: 31536000000 };

  // Inicio de hoy en UTC (00:00:00 UTC)
  const startOfTodayUtc = new Date().setUTCHours(0, 0, 0, 0);

  const trades = closedTrades.map(t => {
    const strategyId = strategyMap.get(t.tradeId) || t.strategyId || 'UNKNOWN';
    const traceId = traceMap.get(t.tradeId) || t.traceId || null;
    const style = inferStyle(strategyId);
    const netProfit = (t.profit || 0) + (t.commission || 0) + (t.swap || 0);
    const durationMs = t.timeClose && t.timeOpen ? (t.timeClose - t.timeOpen) * 1000 : 0;
    const closedAtMs = t.timeClose ? t.timeClose * 1000 : (t.timestamp || 0);
    const session = inferSessionFromTime(closedAtMs);

    return {
      ...t,
      strategyId,
      traceId,
      style,
      netProfit,
      durationMs,
      closedAtMs,
      session
    };
  });

  // Ordenar cronológicamente para cálculos de racha y drawdown
  trades.sort((a, b) => a.closedAtMs - b.closedAtMs);

  function metricsForSubset(subset: any[]) {
    const total = subset.length;
    if (total === 0) return { trades: 0, netProfit: 0, winRate: 0, profitFactor: 0, expectancy: 0, totalCommission: 0, totalSwap: 0 };
    const wins = subset.filter(t => t.netProfit > 0);
    const losses = subset.filter(t => t.netProfit <= 0);
    const grossProfit = wins.reduce((s, t) => s + t.netProfit, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netProfit, 0));
    const winRate = total > 0 ? (wins.length / total) * 100 : 0;
    const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
    const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;
    const profitFactor = grossLoss > 0 ? parseFloat((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 999 : 0;
    const lossRate = 100 - winRate;
    const expectancy = parseFloat(((winRate / 100) * avgWin - (lossRate / 100) * avgLoss).toFixed(2));
    return {
      trades: total,
      netProfit: parseFloat(grossProfit - grossLoss > 0 ? (grossProfit - grossLoss).toFixed(2) : (-(grossLoss - grossProfit)).toFixed(2)),
      winRate: parseFloat(winRate.toFixed(1)),
      profitFactor,
      expectancy,
      totalCommission: parseFloat(subset.reduce((s, t) => s + (t.commission || 0), 0).toFixed(2)),
      totalSwap: parseFloat(subset.reduce((s, t) => s + (t.swap || 0), 0).toFixed(2)),
    };
  }

  // 1. Métricas por Período
  const byPeriod = {
    daily:   metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.day)),
    weekly:  metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.week)),
    monthly: metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.month)),
    annual:  metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.year)),
  };

  // 2. Métricas por Símbolo
  const symbols = [...new Set(trades.map(t => t.symbol).filter(Boolean))];
  const bySymbol: Record<string, any> = {};
  for (const sym of symbols) {
    bySymbol[sym] = metricsForSubset(trades.filter(t => t.symbol === sym));
  }

  // 3. Métricas por Estilo
  const styles = [...new Set(trades.map(t => t.style))];
  const byStyle: Record<string, any> = {};
  for (const st of styles) {
    byStyle[st] = metricsForSubset(trades.filter(t => t.style === st));
  }

  // 4. [NIVEL EXPERTO] Métricas por Sesión Horaria (bySession)
  const sessionList = ['LONDON', 'LONDON_NY_OVERLAP', 'NY', 'OTHER_ASIA'];
  const bySession: Record<string, any> = {};
  for (const sess of sessionList) {
    bySession[sess] = metricsForSubset(trades.filter(t => t.session === sess));
  }

  // 5. [NIVEL EXPERTO] Salud Aislada de SCALPING (Cero contagio con otros estilos)
  const scalpingTrades = trades.filter(t => t.style === 'SCALPING');
  let consecutiveLossesScalping = 0;
  let consecutiveWinsScalping = 0;

  // Calcular racha viva de Scalping iterando del más reciente hacia atrás
  for (let i = scalpingTrades.length - 1; i >= 0; i--) {
    const isWin = scalpingTrades[i].netProfit > 0;
    if (i === scalpingTrades.length - 1) {
      if (isWin) consecutiveWinsScalping++;
      else consecutiveLossesScalping++;
    } else {
      if (consecutiveWinsScalping > 0) {
        if (isWin) consecutiveWinsScalping++;
        else break;
      } else if (consecutiveLossesScalping > 0) {
        if (!isWin) consecutiveLossesScalping++;
        else break;
      }
    }
  }

  // Drawdown histórico exclusivo de Scalping
  let peakScalping = 0;
  let runningEquityScalping = 0;
  let maxDrawdownScalpingUSD = 0;

  for (const t of scalpingTrades) {
    runningEquityScalping += t.netProfit;
    if (runningEquityScalping > peakScalping) {
      peakScalping = runningEquityScalping;
    }
    const dd = peakScalping - runningEquityScalping;
    if (dd > maxDrawdownScalpingUSD) {
      maxDrawdownScalpingUSD = dd;
    }
  }

  // PnL y Trades de Scalping de hoy (desde 00:00 UTC)
  const todayScalpingTrades = scalpingTrades.filter(t => t.closedAtMs >= startOfTodayUtc);
  const dailyPnlScalping = parseFloat(todayScalpingTrades.reduce((sum, t) => sum + t.netProfit, 0).toFixed(2));
  const dailyTradeCountScalping = todayScalpingTrades.length;

  const scalpingHealth = {
    consecutive_losses: consecutiveLossesScalping,
    consecutive_wins: consecutiveWinsScalping,
    style_drawdown_usd: parseFloat(maxDrawdownScalpingUSD.toFixed(2)),
    daily_pnl: dailyPnlScalping,
    daily_trade_count: dailyTradeCountScalping,
    total_trades: scalpingTrades.length,
    net_profit: parseFloat(runningEquityScalping.toFixed(2)),
  };

  const tradesConDuracion = trades.filter(t => t.durationMs > 0);
  const avgDurationMinutes = tradesConDuracion.length > 0
    ? parseFloat((tradesConDuracion.reduce((s, t) => s + t.durationMs, 0) / tradesConDuracion.length / 60000).toFixed(1))
    : 0;

  const globalMetrics = metricsForSubset(trades);

  return {
    ...globalMetrics,
    avgDurationMinutes,
    byPeriod,
    bySymbol,
    byStyle,
    bySession,
    scalpingHealth,
    enrichedTrades: trades
  };
}

export async function GET(request: Request) {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'connected' })}\n\n`));

      const interval = setInterval(async () => {
        try {
          const memStore = (global as any).__nexus_store;
          const audits  = memStore ? Array.from(memStore.audits?.values() || []) : [];
          const ledger  = memStore ? (memStore.ledger || {}) : {};

          const closedTrades   = leerBrokerActivo('tickets_cierre');
          const approvedTrades = leerBrokerActivo('tickets_aprobacion');
          const brokerActivo   = getActiveBroker();

          const allSignals: any[] = memStore ? Array.from(memStore.signals?.values() || []) : [];
          const closedIds = new Set(closedTrades.map((t: any) => t.tradeId).filter(Boolean));
          const signals = allSignals.filter(
            s => (s.status === 'PENDING' || s.status === 'LOCKED' || s.status === 'EXECUTED') && !closedIds.has(s.tradeId)
          );

          const accountState = AgenteVitalCapa7.getAccountStateSync();

          const strategyMap = new Map<string, string>();
          const traceMap = new Map<string, string>();

          for (const sig of allSignals) {
            if (sig.tradeId && sig.strategyId) strategyMap.set(sig.tradeId, sig.strategyId);
            if (sig.tradeId && sig.traceId) traceMap.set(sig.tradeId, sig.traceId);
          }
          for (const ap of approvedTrades) {
            if (ap.tradeId && ap.strategyId) strategyMap.set(ap.tradeId, ap.strategyId);
            if (ap.tradeId && ap.traceId) traceMap.set(ap.tradeId, ap.traceId);
          }

          const computedMetrics = calcularMetricas(closedTrades, strategyMap, traceMap);

          // Inyectamos enrichedTrades en closedTrades para propagar sesión y traceId al frontend sin alterar los JSONs en disco
          const finalClosedTrades = computedMetrics.enrichedTrades || closedTrades;

          const payload = JSON.stringify({
            success: true,
            audits,
            ledger,
            signals,
            accountState,
            closedTrades: finalClosedTrades,
            approvedTrades,
            computedMetrics,
            brokerActivo,  // [BUNKER MULTIBROKER] Broker del que provienen los datos
          });

          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        } catch (e: any) {
          if (e.message?.includes('closed') || e.code === 'ERR_INVALID_STATE') {
             clearInterval(interval);
          } else {
             console.error('[SSE AUDIT] Error enviando datos', e);
          }
        }
      }, 5000);

      request.signal.addEventListener('abort', () => {
        clearInterval(interval);
      });
    }
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}
