/**
 * FlightRecorder.ts
 *
 * Cliente de la Grabadora de Vuelo Cuantitativa (QFR v4.0).
 * Diseñado con I/O asíncrono no bloqueante nativo (fs.promises) para garantizar
 * persistencia inmediata de cada tick (VETO, REJECT, APPROVE, CLOSED) sin
 * depender de workers frágiles que puedan fallar en entornos Next.js.
 */

import * as fs from 'fs';
import * as path from 'path';
import { FlightRecordRow, TradeOutcome, ExecutionDrift, DailySummary } from './FlightRecorderTypes';

class FlightRecorderClass {
  private baseDir: string;
  private logsDir: string;
  private summariesDir: string;
  private activeDir: string;
  private activeTrades: Map<string, any> = new Map();
  private dirsInitialized: boolean = false;

  constructor() {
    const nexusBase = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
    this.baseDir = path.join(nexusBase, 'CAJA_NEGRA', '_FLIGHT_RECORDER');
    this.logsDir = path.join(this.baseDir, 'FLIGHT_LOGS');
    this.summariesDir = path.join(this.baseDir, 'DAILY_SUMMARIES');
    this.activeDir = path.join(this.baseDir, 'ACTIVE_TRADES');
    this.initDirs();
    this.loadActiveTrades();
  }

  private initDirs(): void {
    try {
      [this.baseDir, this.logsDir, this.summariesDir, this.activeDir].forEach(dir => {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      });
      this.dirsInitialized = true;
    } catch {
      // Fail-silent
    }
  }

  private loadActiveTrades(): void {
    try {
      if (!fs.existsSync(this.activeDir)) return;
      const files = fs.readdirSync(this.activeDir);
      for (const f of files) {
        if (f.endsWith('.json')) {
          const content = fs.readFileSync(path.join(this.activeDir, f), 'utf8');
          const data = JSON.parse(content);
          if (data.trace_id) {
            this.activeTrades.set(data.trace_id, data);
          }
        }
      }
    } catch {
      // Fail-silent en arranque
    }
  }

  private getMonthlyLogPath(symbol: string, dateStr: string): string {
    const safeSymbol = String(symbol).replace(/[^a-zA-Z0-9_-]/g, '') || 'EURUSD';
    const monthStr = dateStr.slice(0, 7); // YYYY-MM
    return path.join(this.logsDir, `FLIGHT_LOG_${safeSymbol}_${monthStr}.jsonl`);
  }

  private async appendToLog(row: FlightRecordRow): Promise<void> {
    try {
      if (!this.dirsInitialized) this.initDirs();
      const dateStr = row.timestamp ? row.timestamp.split('T')[0] : new Date().toISOString().split('T')[0];
      const filePath = this.getMonthlyLogPath(row.symbol, dateStr);
      const line = JSON.stringify(row) + '\n';
      await fs.promises.appendFile(filePath, line, 'utf8');
    } catch {
      // Fail-silent
    }
  }

  private async saveActiveTrade(trade: any): Promise<void> {
    try {
      if (!this.dirsInitialized) this.initDirs();
      const safeId = String(trade.trace_id).replace(/[^a-zA-Z0-9_-]/g, '');
      const filePath = path.join(this.activeDir, `${safeId}.json`);
      await fs.promises.writeFile(filePath, JSON.stringify(trade, null, 2), 'utf8');
    } catch {
      // Fail-silent
    }
  }


  private async removeActiveTrade(traceId: string): Promise<void> {
    try {
      this.activeTrades.delete(traceId);
      const safeId = String(traceId).replace(/[^a-zA-Z0-9_-]/g, '');
      const filePath = path.join(this.activeDir, `${safeId}.json`);
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath).catch(() => null);
      }
    } catch {
      // Fail-silent
    }
  }

  /**
   * Registra una evaluación de decisión (VETO, REJECT o APPROVE)
   */
  public recordEvaluation(row: FlightRecordRow, entryPrice?: number): void {
    try {
      if (!row || !row.trace_id) return;


      if (row.status === 'VETO_PRE_TRADE' || row.status === 'REJECT_FILTER') {
        // Escritura asíncrona inmediata en el log mensual
        this.appendToLog(row);
      } else if (row.status === 'APPROVED_PENDING') {
        // Trade aprobado: se almacena en activeTrades para medición MAE/MFE
        const activeRecord = {
          ...row,
          entry_price: entryPrice || (row.c0?.close ?? null),
          open_time_ms: Date.now(),
          current_mae_pips: 0,
          current_mfe_pips: 0,
        };
        this.activeTrades.set(row.trace_id, activeRecord);
        this.saveActiveTrade(activeRecord);
        // [FIX QFR v4.0] Registro inmediato en FLIGHT_LOGS — no esperar al cierre del trade
        this.appendToLog(row);
      }
    } catch {
      // Fail-silent absoluto
    }
  }

  /**
   * Actualiza la excursión del precio en vivo (MFE/MAE) mientras la orden corre
   */
  public updateExcursion(traceId: string, currentPrice: number, currentSpreadPips?: number): void {
    try {
      const active = this.activeTrades.get(traceId);
      if (!active || !active.entry_price) return;

      const isBuy = active.c6?.side === 'BUY';
      const diffPips = isBuy 
        ? (currentPrice - active.entry_price) * 10000 
        : (active.entry_price - currentPrice) * 10000;

      if (diffPips > active.current_mfe_pips) {
        active.current_mfe_pips = Number(diffPips.toFixed(2));
      }
      const adverse = -diffPips;
      if (adverse > active.current_mae_pips) {
        active.current_mae_pips = Number(adverse.toFixed(2));
      }

      this.activeTrades.set(traceId, active);
    } catch {
      // Fail-silent
    }
  }

  /**
   * Registra el desenlace comercial cuando el trade se cierra en MT5
   */
  public recordOutcome(
    traceId: string,
    result: 'WIN_TP' | 'LOSS_SL' | 'TIMEOUT' | 'MANUAL',
    pipsRealized: number,
    durationSec?: number,
    drift?: ExecutionDrift
  ): void {
    try {
      const active = this.activeTrades.get(traceId);

      let finalRow: FlightRecordRow;
      if (active) {
        finalRow = {
          trace_id: active.trace_id,
          timestamp: active.timestamp,
          symbol: active.symbol,
          status: result === 'WIN_TP' ? 'CLOSED_WIN' : result === 'LOSS_SL' ? 'CLOSED_LOSS' : 'CLOSED_TIMEOUT',
          c0: active.c0 || null,
          c1: active.c1,
          c2_c3: active.c2_c3 || null,
          c4: active.c4 || null,
          c5: active.c5,
          c6: active.c6,
          c7: active.c7,
          drift: drift || active.drift || null,
          outcome: {
            result,
            pips: Number(pipsRealized.toFixed(2)),
            mae_p: active.current_mae_pips || 0,
            mfe_p: active.current_mfe_pips || 0,
            dur_s: durationSec || Math.round((Date.now() - active.open_time_ms) / 1000)
          }
        };
        this.removeActiveTrade(traceId);
      } else {
        finalRow = {
          trace_id: traceId,
          timestamp: new Date().toISOString(),
          symbol: 'EURUSD',
          status: result === 'WIN_TP' ? 'CLOSED_WIN' : 'CLOSED_LOSS',
          c1: {},
          c5: {},
          c6: { verdict: 'APPROVE', side: 'NONE' },
          c7: null,
          drift: drift || null,
          outcome: {
            result,
            pips: Number(pipsRealized.toFixed(2)),
            mae_p: 0,
            mfe_p: 0,
            dur_s: durationSec || 0
          }
        };
      }

      this.appendToLog(finalRow);
    } catch {
      // Fail-silent
    }
  }

  /**
   * Dispara la agregación del Manifiesto Diario (1.2 KB)
   */
  public async generateDailySummary(symbol = 'EURUSD', dateStr?: string): Promise<void> {
    try {
      const targetDate = dateStr || new Date().toISOString().split('T')[0];
      const logPath = this.getMonthlyLogPath(symbol, targetDate);

      if (!fs.existsSync(logPath)) return;

      const content = await fs.promises.readFile(logPath, 'utf8');
      const lines = content.split('\n').filter(Boolean);

      let evaluated = 0;
      let approved = 0;
      let vetoedJ0 = 0;
      let rejectedK1 = 0;
      let wins = 0;
      let losses = 0;
      let netPips = 0;
      let totalDur = 0;
      let totalMae = 0;
      let totalMfe = 0;
      let rescues = 0;
      const hist: Record<string, number> = {};
      const dishes: Record<string, number> = {};
      const anomalies: Array<{ trace_id: string; anomaly: string; details: string }> = [];

      for (const l of lines) {
        try {
          const row = JSON.parse(l);
          if (!row.timestamp || !row.timestamp.startsWith(targetDate)) continue;

          evaluated++;
          if (row.status === 'VETO_PRE_TRADE') {
            vetoedJ0++;
            const g = row.c6?.gate || 'VETO_PRE_TRADE';
            hist[g] = (hist[g] || 0) + 1;
          } else if (row.status === 'REJECT_FILTER') {
            rejectedK1++;
            const g = row.c6?.gate || 'REJECT_K1';
            hist[g] = (hist[g] || 0) + 1;
          } else if (row.status.startsWith('CLOSED_') || row.status === 'APPROVED_PENDING') {
            approved++;
            const d = row.c6?.dish || 'DEFAULT';
            dishes[d] = (dishes[d] || 0) + 1;
            if (row.c6?.floor_active) rescues++;

            if (row.outcome) {
              if (row.outcome.result === 'WIN_TP') wins++;
              else if (row.outcome.result === 'LOSS_SL') losses++;
              netPips += row.outcome.pips || 0;
              totalDur += row.outcome.dur_s || 0;
              totalMae += row.outcome.mae_p || 0;
              totalMfe += row.outcome.mfe_p || 0;
            }
          }
        } catch {
          // ignore corrupted line
        }
      }

      const tradesCount = wins + losses;
      const summary: DailySummary = {
        date: targetDate,
        symbol: symbol || 'EURUSD',
        engine_version: 'QFR-V4.0-FULL-STACK',
        metrics: {
          total_ticks_evaluated: evaluated,
          total_approved: approved,
          total_vetoed_j0: vetoedJ0,
          total_rejected_k1: rejectedK1,
          approval_rate_pct: evaluated > 0 ? Number(((approved / evaluated) * 100).toFixed(2)) : 0
        },
        commercial_performance: {
          trades_executed: tradesCount,
          wins,
          losses,
          win_rate_pct: tradesCount > 0 ? Number(((wins / tradesCount) * 100).toFixed(2)) : 0,
          net_pips_realized: Number(netPips.toFixed(2)),
          profit_factor: losses > 0 ? Number((wins / losses).toFixed(2)) : wins > 0 ? 99.0 : 0,
          avg_trade_duration_sec: tradesCount > 0 ? Math.round(totalDur / tradesCount) : 0,
          avg_mae_pips: tradesCount > 0 ? Number((totalMae / tradesCount).toFixed(2)) : 0,
          avg_mfe_pips: tradesCount > 0 ? Number((totalMfe / tradesCount).toFixed(2)) : 0
        },
        rejection_histogram: hist,
        dish_distribution: dishes,
        tactical_conviction_rescues: rescues,
        anomalous_tickets_flagged: anomalies
      };

      const summaryPath = path.join(this.summariesDir, `DAILY_SUMMARY_${symbol || 'EURUSD'}_${targetDate.replace(/-/g, '')}.json`);
      await fs.promises.writeFile(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
    } catch {
      // Fail-silent
    }
  }
}

// Singleton anclado a global para Next.js
const _g = global as any;
if (!_g.__nexus_flight_recorder) {
  _g.__nexus_flight_recorder = new FlightRecorderClass();
}
export const FlightRecorder = _g.__nexus_flight_recorder as FlightRecorderClass;
export * from './FlightRecorderTypes';
