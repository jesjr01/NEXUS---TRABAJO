// ==============================================================================
// 📡 NEXUS FLIGHT RECORDER WORKER — HILO AISLADO DE GRABADORA DE VUELO
// ==============================================================================
// ARCHIVO: FlightRecorderWorker.js (JavaScript puro — Node.js worker_threads)
// RESPONSABILIDAD: Serializar eventos cuantitativos de alta densidad en JSONL
// y generar manifiestos diarios sin penalizar la latencia del trading.
// ==============================================================================

const { parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');

const NEXUS_BASE = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
const BASE_DIR = path.join(NEXUS_BASE, 'CAJA_NEGRA', '_FLIGHT_RECORDER');
const LOGS_DIR = path.join(BASE_DIR, 'FLIGHT_LOGS');
const SUMMARIES_DIR = path.join(BASE_DIR, 'DAILY_SUMMARIES');
const ACTIVE_DIR = path.join(BASE_DIR, 'ACTIVE_TRADES');

// Asegurar directorios
[BASE_DIR, LOGS_DIR, SUMMARIES_DIR, ACTIVE_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Cache en memoria de trades activos para tracking de excursión
const activeTrades = new Map();

// Cargar trades pendientes de disco si el worker se reinicia
function loadActiveTrades() {
  try {
    const files = fs.readdirSync(ACTIVE_DIR);
    for (const f of files) {
      if (f.endsWith('.json')) {
        const content = fs.readFileSync(path.join(ACTIVE_DIR, f), 'utf8');
        const data = JSON.parse(content);
        if (data.trace_id) {
          activeTrades.set(data.trace_id, data);
        }
      }
    }
  } catch (e) {
    // Fail-silent en arranque
  }
}
loadActiveTrades();

function getMonthlyLogPath(symbol, dateStr) {
  const safeSymbol = String(symbol).replace(/[^a-zA-Z0-9_-]/g, '') || 'EURUSD';
  const monthStr = dateStr.slice(0, 7); // YYYY-MM
  return path.join(LOGS_DIR, `FLIGHT_LOG_${safeSymbol}_${monthStr}.jsonl`);
}

function appendToFlightLog(row) {
  const dateStr = row.timestamp ? row.timestamp.split('T')[0] : new Date().toISOString().split('T')[0];
  const filePath = getMonthlyLogPath(row.symbol, dateStr);
  const line = JSON.stringify(row) + '\n';
  return fs.promises.appendFile(filePath, line, 'utf8');
}

function saveActiveTrade(trade) {
  const safeId = String(trade.trace_id).replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = path.join(ACTIVE_DIR, `${safeId}.json`);
  return fs.promises.writeFile(filePath, JSON.stringify(trade, null, 2), 'utf8');
}


function removeActiveTrade(traceId) {
  activeTrades.delete(traceId);
  const safeId = String(traceId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = path.join(ACTIVE_DIR, `${safeId}.json`);
  return fs.promises.unlink(filePath).catch(() => null);
}

if (parentPort) {
  parentPort.on('message', async (message) => {
    try {
      const { type, payload } = message;

      if (type === 'RECORD_EVALUATION') {
        const row = payload;
        if (!row || !row.trace_id) return;


        if (row.status === 'VETO_PRE_TRADE' || row.status === 'REJECT_FILTER') {
          // Veto o rechazo: Escritura directa e inmediata en el log
          await appendToFlightLog(row);
        } else if (row.status === 'APPROVED_PENDING') {
          // Aprobada: Se añade al buffer de trades activos para medir MAE/MFE
          const activeRecord = {
            ...row,
            entry_price: payload.entry_price || null,
            open_time_ms: Date.now(),
            current_mae_pips: 0,
            current_mfe_pips: 0,
          };
          activeTrades.set(row.trace_id, activeRecord);
          await saveActiveTrade(activeRecord);
        }
      } 
      
      else if (type === 'UPDATE_EXCURSION') {
        const { trace_id, current_price, current_spread_pips } = payload;
        const active = activeTrades.get(trace_id);
        if (!active || !active.entry_price) return;

        const isBuy = active.c6?.side === 'BUY';
        const diffPips = isBuy 
          ? (current_price - active.entry_price) * 10000 
          : (active.entry_price - current_price) * 10000;

        if (diffPips > active.current_mfe_pips) {
          active.current_mfe_pips = Number(diffPips.toFixed(2));
        }
        const adverse = -diffPips;
        if (adverse > active.current_mae_pips) {
          active.current_mae_pips = Number(adverse.toFixed(2));
        }

        // Persistir actualización periódica (cada 5 segs o throttled)
        activeTrades.set(trace_id, active);
      } 
      
      else if (type === 'RECORD_OUTCOME') {
        const { trace_id, result, pips_realized, duration_sec, exit_price, drift } = payload;
        const active = activeTrades.get(trace_id);

        let finalRow;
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
              pips: Number(pips_realized.toFixed(2)),
              mae_p: active.current_mae_pips || 0,
              mfe_p: active.current_mfe_pips || 0,
              dur_s: duration_sec || Math.round((Date.now() - active.open_time_ms) / 1000)
            }
          };
          await removeActiveTrade(trace_id);
        } else {
          // Fallback si no estaba en buffer
          finalRow = {
            trace_id,
            timestamp: new Date().toISOString(),
            symbol: payload.symbol || 'EURUSD',
            status: result === 'WIN_TP' ? 'CLOSED_WIN' : 'CLOSED_LOSS',
            c1: payload.c1 || {},
            c5: payload.c5 || {},
            c6: payload.c6 || {},
            c7: payload.c7 || {},
            drift: drift || null,
            outcome: {
              result,
              pips: Number(pips_realized.toFixed(2)),
              mae_p: 0,
              mfe_p: 0,
              dur_s: duration_sec || 0
            }
          };
        }

        await appendToFlightLog(finalRow);
      }

      else if (type === 'GENERATE_DAILY_SUMMARY') {
        const { symbol, dateStr } = payload;
        const targetDate = dateStr || new Date().toISOString().split('T')[0];
        const logPath = getMonthlyLogPath(symbol, targetDate);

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
        const hist = {};
        const dishes = {};
        const anomalies = [];

        for (const l of lines) {
          try {
            const row = JSON.parse(l);
            if (!row.timestamp || !row.timestamp.startsWith(targetDate)) continue;

            evaluated++;
            if (row.status === 'VETO_PRE_TRADE') {
              vetoedJ0++;
              const g = row.c6?.gate || 'VETO_DESCONOCIDO';
              hist[g] = (hist[g] || 0) + 1;
            } else if (row.status === 'REJECT_FILTER') {
              rejectedK1++;
              const g = row.c6?.gate || 'REJECT_DESCONOCIDO';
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

              // Chequeo de anomalía de desvío
              if (row.drift && Math.abs(row.drift.tp_mt5 - row.c7?.tp_p) > 0.5) {
                anomalies.push({
                  trace_id: row.trace_id,
                  anomaly: 'EXECUTION_DRIFT_DETECTED',
                  details: `TP en MT5 (${row.drift.tp_mt5}) difiere de C7 (${row.c7?.tp_p})`
                });
              }
            }
          } catch {}
        }

        const tradesCount = wins + losses;
        const summary = {
          date: targetDate,
          symbol: symbol || 'EURUSD',
          engine_version: 'C6-V3.0-CHEF-TACTICO',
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

        const summaryPath = path.join(SUMMARIES_DIR, `DAILY_SUMMARY_${symbol || 'EURUSD'}_${targetDate}.json`);
        await fs.promises.writeFile(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
      }

    } catch (err) {
      console.error('[FLIGHT RECORDER WORKER ERROR]:', err);
    }
  });
}
