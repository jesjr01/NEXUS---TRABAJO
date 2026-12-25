// ============================================================================
// NQCL-4 — AGENTE EXECUTION MONITOR — OPERATIVO
// ============================================================================
// Monitor de calidad de ejecución con persistencia en JSON rolling.
// logExecution(): registra cada trade ejecutado con slippage real.
// getQualityReport(): métricas institucionales por símbolo o globales.
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

import * as fs   from 'fs';
import * as path from 'path';
import { SpreadGuard, SpreadCheckResult } from '../SpreadGuard';
import { SmartExecutionEngine, ExecutionDecision } from '../SmartExecutionEngine';
import { SessionGuard } from '../SessionGuard';

export interface ExecutionLogEntry {
  tradeId:       string;
  symbol:        string;
  expectedPrice: number;
  executedPrice: number;
  slippage:      number;
  slippagePct:   number;
  lotSize:       number;
  mode:          'DIRECT' | 'TWAP' | 'BLOCKED' | 'WAIT';
  reason:        string;
  timestamp:     number;
}

export interface ExecutionQualityReport {
  totalTrades:       number;
  avgSlippage:       number;
  maxSlippage:       number;
  blockedBySpread:   number;
  blockedBySession:  number;
  blockedBySlippage: number;
  twapTrades:        number;
  directTrades:      number;
  executionScore:    number;  // 0-100
  capturedAt:        number;
}

const LOG_PATH = path.join(
  process.cwd(), 'app', 'nexus_control', '04_smart_execution', 'store', 'execution_quality_log.json'
);
const MAX_LOG_ENTRIES = 200;

const g = global as any;
if (!g.__nqcl4_exec_log)     g.__nqcl4_exec_log = [];
if (!g.__nqcl4_exec_loaded)  g.__nqcl4_exec_loaded = false;

export class AgenteExecution_Monitor {

  // ── Cargar historial desde disco (una vez) ────────────────────────────────
  private static loadFromDisk(): void {
    if (g.__nqcl4_exec_loaded) return;
    g.__nqcl4_exec_loaded = true;
    try {
      if (fs.existsSync(LOG_PATH)) {
        const raw = fs.readFileSync(LOG_PATH, 'utf-8');
        const data = JSON.parse(raw);
        g.__nqcl4_exec_log = Array.isArray(data.entries) ? data.entries : [];
      }
    } catch { g.__nqcl4_exec_log = []; }
  }

  // ── OPERATIVO — Registrar trade ejecutado ─────────────────────────────────
  public static logExecution(
    symbol:        string,
    expectedPrice: number,
    executedPrice: number,
    lotSize:       number,
    tradeId        = `EXEC-${Date.now()}`,
    mode:          'DIRECT' | 'TWAP' | 'BLOCKED' | 'WAIT' = 'DIRECT',
    reason         = ''
  ): void {
    AgenteExecution_Monitor.loadFromDisk();

    const slippage    = Math.abs(executedPrice - expectedPrice);
    const slippagePct = expectedPrice > 0 ? (slippage / expectedPrice) * 100 : 0;

    const entry: ExecutionLogEntry = {
      tradeId, symbol: symbol.toUpperCase(), expectedPrice, executedPrice,
      slippage: Math.round(slippage * 100000) / 100000,
      slippagePct: Math.round(slippagePct * 10000) / 10000,
      lotSize, mode, reason, timestamp: Date.now(),
    };

    const log: ExecutionLogEntry[] = g.__nqcl4_exec_log;
    log.push(entry);
    if (log.length > MAX_LOG_ENTRIES) log.splice(0, log.length - MAX_LOG_ENTRIES);
    g.__nqcl4_exec_log = log;

    // Persistencia async fire-and-forget (no bloquear el pipeline)
    setImmediate(() => {
      try {
        const dir = path.dirname(LOG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(LOG_PATH, JSON.stringify({ entries: log, lastUpdated: Date.now() }, null, 2), 'utf-8');
      } catch { /* silencio — log no crítico */ }
    });
  }

  // ── Reporte de calidad de ejecución ──────────────────────────────────────
  public static getQualityReport(symbol?: string): ExecutionQualityReport {
    AgenteExecution_Monitor.loadFromDisk();
    const counters = SmartExecutionEngine.getCounters();
    const log: ExecutionLogEntry[] = g.__nqcl4_exec_log;
    const filtered = symbol ? log.filter(e => e.symbol === symbol.toUpperCase()) : log;

    const executed = filtered.filter(e => e.mode === 'DIRECT' || e.mode === 'TWAP');
    const avgSlippage = executed.length > 0
      ? executed.reduce((s, e) => s + e.slippage, 0) / executed.length : 0;
    const maxSlippage = executed.length > 0
      ? Math.max(...executed.map(e => e.slippage)) : 0;

    // Score institucional 0-100
    const spread = symbol ? SpreadGuard.check(symbol) : null;
    const maxSpread = spread?.effectiveMax ?? 1;
    const slippagePenalty = maxSpread > 0 ? Math.min(80, (avgSlippage / maxSpread) * 80) : 0;
    const blockPenalty    = counters.total > 0
      ? ((counters.blockedSpread + counters.blockedSession + counters.blockedSlippage) / counters.total) * 20
      : 0;
    const executionScore  = Math.max(0, Math.round(100 - slippagePenalty - blockPenalty));

    return {
      totalTrades:       counters.total,
      avgSlippage:       Math.round(avgSlippage * 100000) / 100000,
      maxSlippage:       Math.round(maxSlippage * 100000) / 100000,
      blockedBySpread:   counters.blockedSpread,
      blockedBySession:  counters.blockedSession,
      blockedBySlippage: counters.blockedSlippage,
      twapTrades:        counters.twap,
      directTrades:      counters.direct,
      executionScore,
      capturedAt:        Date.now(),
    };
  }

  // ── Verificación previa + snapshot ───────────────────────────────────────
  public static preExecutionCheck(signal: any, symbol: string): ExecutionDecision {
    return SmartExecutionEngine.process(signal, symbol);
  }

  public static getMarketConditions(symbol: string): SpreadCheckResult {
    return SpreadGuard.check(symbol);
  }

  public static isMarketReady(symbol: string): boolean {
    return SmartExecutionEngine.isMarketExecutable(symbol);
  }

  // ── Historial reciente ────────────────────────────────────────────────────
  public static getRecentLog(limit = 20, symbol?: string): ExecutionLogEntry[] {
    AgenteExecution_Monitor.loadFromDisk();
    const log: ExecutionLogEntry[] = g.__nqcl4_exec_log;
    const filtered = symbol ? log.filter(e => e.symbol === symbol.toUpperCase()) : log;
    return filtered.slice(-limit).reverse();
  }
}
