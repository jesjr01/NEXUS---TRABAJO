import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { CapitalGuardian } from '@/app/services/trading/audit/CapitalGuardian';
// ════════════════════════════════════════════════════════════════════════════
// 🚦 FASE 1 — NEXUS BOOTSTRAP ENGINE (PRIMERA ACCIÓN DEL SERVIDOR)
// Debe correr ANTES que cualquier scheduler NQCL. Establece el semáforo
// de arranque y bloquea Capa 8 hasta que el sistema alcance estado ARMED.
// ════════════════════════════════════════════════════════════════════════════
import { NexusBootstrap } from '@/app/sistema_administracion/capa_00_vital/NexusBootstrap';
// [NQCL-1 — FASE 3] Arranque del WFO Scheduler — una vez por proceso
import { WFOScheduler } from '@/app/nexus_control/01_walk_forward/WFOScheduler';
// [NQCL-6 — FASE 5] Arranque del AutoAdaptation Scheduler — una vez por proceso
import { AutoAdaptationScheduler }    from '@/app/nexus_control/06_auto_adaptation/AutoAdaptationScheduler';
// [NQCL-8 — FASE 8] Arranque del Historical Engine Scheduler — una vez por proceso
import { HistoricalEngineScheduler }  from '@/app/nexus_control/08_historical_engine/HistoricalEngineScheduler';
// [NQCL-5 — FASE 1+] Persistencia de telemetría entre reinicios de Node.js
import { AgenteTelemetria_Persistor } from '@/app/nexus_control/05_telemetry/agents/AgenteTelemetria_Persistor';
// [FASE 3] Escuadron SAI — Orquestador de los 4 agentes forenses
import { SAIScheduler } from '@/app/sistemas_autonomos/sai/SAIScheduler';
// [FASE 2] Inicialización del Worker Pool
import { WorkerPoolManager } from '@/app/sistema_administracion/workers/WorkerPoolManager';

const g = global as any;

// ── BOOTSTRAP: Primera acción — establecer semáforo de arranque ──────────────
// Se ejecuta una sola vez por proceso Node.js. Las llamadas siguientes
// son no-ops gracias al flag __nexus_bootstrap_done.
if (!g.__nexus_bootstrap_init_started) {
  g.__nexus_bootstrap_init_started = true;
  NexusBootstrap.init().catch((err: any) =>
    console.error('[BOOTSTRAP] Error crítico en init:', err?.message || err)
  );
}
// ────────────────────────────────────────────────────────────────────────────

// ── WORKER POOL: Inicializar hilos separados ────────────────────────────────
if (!g.__nexus_workers_init_started) {
  g.__nexus_workers_init_started = true;
  WorkerPoolManager.init().catch(err => console.error('[WORKER_POOL] Error init:', err));
}
// ────────────────────────────────────────────────────────────────────────────

if (!g.__nqcl_wfo_started)    { g.__nqcl_wfo_started    = true; try { WFOScheduler.start(); }               catch { /* silencio */ } }
if (!g.__nqcl_adap_started)   { g.__nqcl_adap_started   = true; try { AutoAdaptationScheduler.start(); }    catch { /* silencio */ } }
if (!g.__nqcl_hist_started)   { g.__nqcl_hist_started   = true; try { HistoricalEngineScheduler.start(); } catch { /* silencio */ } }
if (!g.__nqcl5_persistor_started) { g.__nqcl5_persistor_started = true; try { AgenteTelemetria_Persistor.start(); } catch { /* silencio */ } }
if (!g.__sai_v2_started) { g.__sai_v2_started = true; try { SAIScheduler.start(); } catch { /* silencio */ } }

// ── FLIGHT RECORDER v3.0 — Resumen diario automático ────────────────────────
// Se ejecuta UNA vez por proceso. Agenda un ciclo que genera el manifest diario
// a las 00:01 UTC para el símbolo EURUSD. Fire-and-forget — nunca bloquea.
if (!g.__flight_recorder_daily_started) {
  g.__flight_recorder_daily_started = true;
  try {
    const { FlightRecorder } = require('@/nexus_blackbox_system/flight_recorder/FlightRecorder');
    // Generar summary del día anterior al arrancar (por si el proceso reinició)
    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    const ayerStr = ayer.toISOString().slice(0, 10).replace(/-/g, '');
    FlightRecorder.generateDailySummary('EURUSD', ayerStr);

    // Programar el ciclo diario a las 00:01 UTC
    const msHasta0001 = (() => {
      const ahora = new Date();
      const manana = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() + 1, 0, 1, 0, 0));
      return manana.getTime() - ahora.getTime();
    })();
    setTimeout(function cicloFR() {
      try {
        const fr = require('@/nexus_blackbox_system/flight_recorder/FlightRecorder').FlightRecorder;
        const hoy = new Date();
        const ayer2 = new Date(hoy);
        ayer2.setDate(ayer2.getDate() - 1);
        const fechaStr = ayer2.toISOString().slice(0, 10).replace(/-/g, '');
        fr.generateDailySummary('EURUSD', fechaStr);
      } catch { /* fail-silent */ }
      // Repetir cada 24h
      setTimeout(cicloFR, 24 * 60 * 60 * 1000);
    }, msHasta0001);
  } catch { /* fail-silent */ }
}
// ────────────────────────────────────────────────────────────────────────────




// ==============================================================================
// ⚡ GET /api/status — ENDPOINT DE ESTADO COMPACTO (FASE 4 DELEGACIÓN VISUAL)
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Proveer al navegador un JSON ultraligero (~1KB) con
// el estado vital del sistema en una sola petición HTTP.
//
// BENEFICIO: Antes el Dashboard hacía 4 peticiones HTTP al arrancar
// (/api/risk, /api/signals, /api/audit, /api/mt5/history).
// Ahora hace UNA sola. Node.js responde en < 2ms leyendo solo de RAM.
//
// USO: El navegador (GPU, CPU del cliente) recibe este JSON y dibuja
// la interfaz completa sin volver a presionar al Motor Cuántico.
// ==============================================================================

export const dynamic = 'force-dynamic'; // Siempre fresco, nunca cacheado en servidor

export async function GET() {
  try {
    // Lectura paralela de RAM pura — sin disco, sin Redis, sin esperas
    const [masterSwitch, riskConfig, signals, audits, ledger, telemetry] = await Promise.all([
      BackendCoreService.getMasterSwitch(),
      BackendCoreService.getRiskConfig(),
      BackendCoreService.getSignals(),
      BackendCoreService.getAudits(),
      BackendCoreService.getLedger(),
      BackendCoreService.getAllTelemetry(),
    ]);

    // 🏛️ AUDITÍA: Estado del Guardián de Capital (se evalúa con el capital configurado)
    const capitalGuardian = await CapitalGuardian.getStatus(riskConfig.capital || 0);

    // [MODULO ESPECTADOR PROFUNDO] - Lectura de RAM pasiva de velas
    const ohlcvStore = (global as any).__nexus_ohlcv_store as Map<string, any[]>;
    const diagnosticObj: Record<string, any> = {};
    if (ohlcvStore) {
        for (const [key, candles] of ohlcvStore.entries()) {
            const symbol = key.split(':')[0]; 
            const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
            if (!diagnosticObj[symbol]) {
                diagnosticObj[symbol] = {
                    candlesCount: 0,
                    currentBid: 0,
                    currentAsk: 0,
                    lastTickTime: 0
                };
            }
            diagnosticObj[symbol].candlesCount = Math.max(diagnosticObj[symbol].candlesCount, candles.length);
            if (lastCandle) {
                diagnosticObj[symbol].currentBid = lastCandle.close;
                diagnosticObj[symbol].lastTickTime = lastCandle.time;
            }
        }
    }

    // Métricas rápidas calculadas en el servidor...
    const signalsPending = signals.filter((s: any) => s.status === 'PENDING').length;
    const signalsBlocked = signals.filter((s: any) => s.status === 'BLOCKED').length;
    const signalsClosed  = signals.filter((s: any) =>
      s.status === 'CLOSED_WIN' || s.status === 'CLOSED_LOSS'
    ).length;

    const statusPayload = {
      // Estado del sistema
      systemOnline:    true,
      masterSwitch,
      systemStatus:    BackendCoreService.getSystemStatus(), // 🚦 Estado de arranque Bootstrap
      timestamp:       Date.now(),

      // Configuración de riesgo (lo que el panel necesita para dibujar)
      risk: {
        capital:         riskConfig.capital        || 0,
        riskLevel:       riskConfig.riskLevel      || 'NORMAL',
        selectedMarkets: riskConfig.selectedMarkets || [],
        allowedStyles:   riskConfig.allowedStyles   || [],
      },

      // Libro contable compacto (Sincronización forzada con Capital de Riesgo)
      ledger: {
        totalBalance: (ledger.totalBalance > 0) ? ledger.totalBalance : (riskConfig.capital || 0),
        totalProfit:  ledger.totalProfit  || 0,
        totalLoss:    ledger.totalLoss    || 0,
      },

      // Contadores de señales
      signals: {
        total:   signals.length,
        pending: signalsPending,
        blocked: signalsBlocked,
        closed:  signalsClosed,
        recent:  signals.slice(-10),
      },

      // Auditoría resumida (Monitor en Vivo)
      audit: {
        total: audits.length,
        recent: audits.slice(-10), // Aumentamos a 10 para más actividad visual
      },

      // 🏛️ GUARDIÁN DE CAPITAL
      capitalGuardian: {
        approved:        capitalGuardian.approved,
        reason:          capitalGuardian.reason,
        activeCount:     capitalGuardian.activeCount,
        maxAllowed:      capitalGuardian.maxAllowed,
        capital:         capitalGuardian.capital,
        drawdownPct:     capitalGuardian.drawdownPct,
        drawdownBlocked: capitalGuardian.drawdownBlocked,
        optimalRiskPct:  capitalGuardian.optimalRiskPct,
      },

      // 📡 TELEMETRÍA TOTAL — Conexión directa con la RAM
      telemetry: {
        eaLastPing: telemetry['ea_last_ping'] || null,
        diagnostic: {
          ...telemetry,
          ...diagnosticObj
        },
      }
    };

    return NextResponse.json(statusPayload, {
      headers: {
        // El navegador puede cachear esta respuesta hasta 3 segundos
        // Reduce llamadas repetitivas del Dashboard sin perder frescura
        'Cache-Control': 'public, max-age=3, stale-while-revalidate=5',
        'Content-Type':  'application/json',
      },
    });

  } catch (error: any) {
    return NextResponse.json(
      { systemOnline: false, error: error.message, timestamp: Date.now() },
      { status: 500 }
    );
  }
}
