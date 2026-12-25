import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import fs from 'fs';
import path from 'path';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { nexusPath } from '@/app/lib/nexus-paths';

// ==============================================================================
// QUANTUM AUDIT ROUTE — Solo lectura pasiva. No toca Capa 8.
// Fuentes: RAM (__nexus_store) + Búnker físico (nexus_data/brokers_admin/)
// ==============================================================================

const BUNKER_BASE = nexusPath('brokers_admin');

// Mapeo estilo → timeframe (espejo exacto del Notario v2 en TradeExecutionService.ts L132)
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

// Lee todos los JSON de una carpeta del Búnker — solo lectura, nunca escribe
function leerCarpetaBunker(carpeta: string): any[] {
  try {
    if (!fs.existsSync(carpeta)) return [];
    const archivos = fs.readdirSync(carpeta).filter(f => f.endsWith('.json'));
    const resultados: any[] = [];
    for (const archivo of archivos) {
      try {
        const contenido = fs.readFileSync(path.join(carpeta, archivo), 'utf-8');
        const data = JSON.parse(contenido.trim());
        // Excluir entradas NOTARIO (bloqueadas por Notario v2, no son cierres reales)
        if (data?.blockReason?.startsWith('NOTARIO_VENTANA_ACTIVA')) continue;
        resultados.push(data);
      } catch { /* archivo corrupto — ignorar */ }
    }
    return resultados;
  } catch { return []; }
}

// Escanea todos los brokers en el búnker (soporte multi-broker)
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

// Calcula métricas cuánticas completas desde los tickets de cierre del Búnker
function calcularMetricas(closedTrades: any[], strategyMap: Map<string, string>) {
  const now = Date.now();
  const MS = { day: 86400000, week: 604800000, month: 2592000000, year: 31536000000 };

  // Enriquecer con estilo
  const trades = closedTrades.map(t => {
    const strategyId = strategyMap.get(t.tradeId) || t.strategyId || 'UNKNOWN';
    const style = inferStyle(strategyId);
    const netProfit = (t.profit || 0) + (t.commission || 0) + (t.swap || 0);
    const durationMs = t.timeClose && t.timeOpen
      ? (t.timeClose - t.timeOpen) * 1000
      : 0;
    const closedAtMs = t.timeClose ? t.timeClose * 1000 : (t.timestamp || 0);
    return { ...t, strategyId, style, netProfit, durationMs, closedAtMs };
  });

  function metricsForSubset(subset: any[]) {
    const total = subset.length;
    if (total === 0) return { trades: 0, netProfit: 0, winRate: 0, profitFactor: 0, expectancy: 0 };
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

  // Por período
  const byPeriod = {
    daily:   metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.day)),
    weekly:  metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.week)),
    monthly: metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.month)),
    annual:  metricsForSubset(trades.filter(t => now - t.closedAtMs <= MS.year)),
  };

  // Por símbolo
  const symbols = [...new Set(trades.map(t => t.symbol).filter(Boolean))];
  const bySymbol: Record<string, any> = {};
  for (const sym of symbols) {
    bySymbol[sym] = metricsForSubset(trades.filter(t => t.symbol === sym));
  }

  // Por estilo/timeframe
  const styles = [...new Set(trades.map(t => t.style))];
  const byStyle: Record<string, any> = {};
  for (const st of styles) {
    byStyle[st] = metricsForSubset(trades.filter(t => t.style === st));
  }

  // Duración promedio (minutos)
  const tradesConDuracion = trades.filter(t => t.durationMs > 0);
  const avgDurationMinutes = tradesConDuracion.length > 0
    ? parseFloat((tradesConDuracion.reduce((s, t) => s + t.durationMs, 0) / tradesConDuracion.length / 60000).toFixed(1))
    : 0;

  // Global
  const global = metricsForSubset(trades);

  return {
    ...global,
    avgDurationMinutes,
    byPeriod,
    bySymbol,
    byStyle,
  };
}

export async function GET() {
  try {
    const memStore = (global as any).__nexus_store;

    // ── 1. FUENTE RAM: audits y ledger (sin cambio) ─────────────────────────
    const audits  = memStore ? Array.from(memStore.audits?.values()  || []) : [];
    const ledger  = memStore ? (memStore.ledger || {}) : {};

    // ── 2. FUENTE BÚNKER FÍSICO: tickets de cierre — se lee PRIMERO para limpiar señales zombie ──
    const closedTrades   = leerTodosLosBrokers('tickets_cierre');
    const approvedTrades = leerTodosLosBrokers('tickets_aprobacion');

    // ── 3. FUENTE RAM: señales activas — excluye las que ya tienen cierre en disco ──
    const allSignals: any[] = memStore ? Array.from(memStore.signals?.values() || []) : [];
    const closedIds = new Set(closedTrades.map((t: any) => t.tradeId).filter(Boolean));
    const signals = allSignals.filter(
      s => (s.status === 'PENDING' || s.status === 'LOCKED' || s.status === 'EXECUTED')
        && !closedIds.has(s.tradeId)
    );

    // ── 4. FUENTE RAM: Estado de cuenta en vivo ─────────────────────────────
    const accountState = AgenteVitalCapa7.getAccountStateSync();

    // ── 5. MAPA tradeId → strategyId (desde RAM primero, luego aprobados) ───
    const strategyMap = new Map<string, string>();
    for (const sig of allSignals) {
      if (sig.tradeId && sig.strategyId) strategyMap.set(sig.tradeId, sig.strategyId);
    }
    for (const ap of approvedTrades) {
      if (ap.tradeId && ap.strategyId) strategyMap.set(ap.tradeId, ap.strategyId);
    }

    // ── 6. MÉTRICAS CUÁNTICAS (calculadas en servidor, sin carga al cliente) ─
    const computedMetrics = calcularMetricas(closedTrades, strategyMap);

    return NextResponse.json({
      success: true,
      audits,
      ledger,
      signals,
      accountState,
      closedTrades,
      approvedTrades,
      computedMetrics,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    // 1. Limpia RAM + auditoria_historica/ (lógica original intacta)
    await BackendCoreService.resetAudits();

    // 2. Borrar tickets del Búnker físico en todos los brokers
    // (tickets_cierre y tickets_aprobacion — registros históricos de MT5)
    let borrados = 0;
    if (fs.existsSync(BUNKER_BASE)) {
      const brokers = fs.readdirSync(BUNKER_BASE, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name);

      for (const broker of brokers) {
        for (const subcarpeta of ['tickets_cierre', 'tickets_aprobacion']) {
          const ruta = path.join(BUNKER_BASE, broker, subcarpeta);
          if (!fs.existsSync(ruta)) continue;
          const archivos = fs.readdirSync(ruta).filter(f => f.endsWith('.json'));
          for (const archivo of archivos) {
            try {
              fs.unlinkSync(path.join(ruta, archivo));
              borrados++;
            } catch { /* ignorar si ya fue borrado */ }
          }
        }
      }
    }

    console.log(`[QUANTUM AUDIT RESET] ✅ Búnker limpiado — ${borrados} tickets eliminados.`);
    return NextResponse.json({ success: true, ticketsBorrados: borrados });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
