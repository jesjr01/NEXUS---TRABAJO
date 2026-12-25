import { ModelManager } from '../core/ModelManager';
import { ContextAdaptationEngineV3 } from '../context/ContextAdaptationEngineV3';
import { ModelPrediction } from '../core/interfaces';
import { DEFAULT_MOTOR_WEIGHTS } from '../../../../types/trading';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
// [ETAPA COMPLEMENTARIA + 1.3] Nuevos imports multi-temporal
import { TemporalOrganizer_Capa40 }      from '../models/advanced/TemporalOrganizer_Capa40';
import { TemporalOrganizer_Capa50 }      from '../models/combined/TemporalOrganizer_Capa50';
// [CAPA 6] Router principal de señales
import { TemporalOrganizer_Capa60, SignalFusionInput } from '../signal/TemporalOrganizer_Capa60';
// [FASE 2 — ROUTER EURUSD] Agente Enrutador nativo Capa 4.0
import { EURUSD_ClusterRouter } from '../models/advanced/EURUSD/EURUSD_ClusterRouter';
import { EURUSD_SignalRouter }  from '../signal/EURUSD/EURUSD_SignalRouter';
// [FACE 3 — B5] Imports C7 DRE por mercado
import { TemporalOrganizer_Capa70 } from '../risk/TemporalOrganizer_Capa70';
// [NQCL-5 — FASE 1] Telemetría institucional — observer pasivo
import { AgenteTelemetry_Observer } from '@/app/nexus_control/05_telemetry/agents/AgenteTelemetry_Observer';
// [NQCL-3 — FASE 2] Control de riesgo de portfolio
import { PortfolioRiskEngine } from '@/app/nexus_control/03_portfolio_risk/PortfolioRiskEngine';
// [NQCL-6 — FASE 5] Auto-Adaptación — umbrales dinámicos
import { AdaptationConfigStore } from '@/app/nexus_control/06_auto_adaptation/AdaptationConfigStore';
// [NQCL-7 — FASE 5] Meta-Orquestador — gobierno autónomo por mercado
import { MetaOrchestrator }      from '@/app/nexus_control/07_meta_orchestrator/MetaOrchestrator';

// [FASE 4] Watchdog Causal y Caja Negra
import { WatchdogSupervisor } from '@/nexus_blackbox_system/WatchdogSupervisor';
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';
import { WatchdogCausal } from '@/nexus_blackbox_system/WatchdogCausal';
import { AuditLauncher } from '@/nexus_blackbox_system/audit_global/AuditLauncher';
import { FlightRecorderHelper } from '@/nexus_blackbox_system/flight_recorder/FlightRecorderHelper';
import { EventMemoryEngine } from '../memory/EventMemoryEngine';


export interface PipelineTelemetry {
  cycleContext?: { cycleId: string; snapshotId: string; rootTimestamp: number };
  cae: any;
  modelPredictions: Record<string, ModelPrediction>;
  sfe: any;
  dre: any;
  latency: number;
  capa4Output?: any;
  orchestratorResults?: any;
  abortReason?: string;
  abortLayer?: string;
}

export interface PipelineResult {
  signal: any | null;
  telemetry: PipelineTelemetry | null;
}

/**
 * SISTEMA ARQUITECTÓNICO INSTITUCIONAL — REGLAS OBLIGATORIAS
 * 
 * CAPA 0 → INPUT (Data & Config)
 * CAPA 1 → CAE (Context Adaptation Engine) + ROUTER C2/C3
 * CAPA 2 → BÁSICOS (Feature Engine)
 * CAPA 3 → CUANTITATIVOS (Mathematical Models)
 * CAPA 4 → ADVANCED ENGINE (Ensemble & Feature Weighting)
 * CAPA 5 → COMBINED (Activo / Timeframe Adaptation)
 * CAPA 6 → SFE (Signal Fusion Engine)
 * CAPA 7 → DRE (Decision & Risk Engine)
 * CAPA 8 → EXECUTION LAYER (Broker / API)
 * 
 * FLUJO OBLIGATORIO:
 * INPUT → CAE → ROUTER → BÁSICOS → CUANTITATIVOS → ADVANCED → COMBINED → SFE → DRE → EXECUTION
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * [REPARACIÓN 2026-10-15] — PIPELINE COMO ORQUESTADOR DE CAPA 1
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * ROL ACTUALIZADO DEL PIPELINE:
 *   ✓ Orquesta la ejecución de Capa 1 (V3 + Router C2/C3).
 *   ✓ Ejecuta los 3 candados de protección (ATR floor, LOW_VOL, null-check).
 *   ✓ Conecta con el Router EURUSD_CAE_C2_C3 para despachar a motores.
 *   ✓ Conecta con C4 → C5 → C6 → C7 → C8.
 *   ✗ NO fabrica `d.atr` (lo hace V3).
 *   ✗ NO fabrica `d.volatility_z` (lo hace V3).
 *   ✗ NO duplica fórmulas matemáticas (lo hace V3).
 * 
 * FUENTES DE METADATA:
 *   - V3 emite `enrichedCandles` con `d.atr` (Wilder SMMA) y `d.volatility_z` ya calculados.
 *   - El Pipeline pasa `enrichedCandles` directamente al Router.
 *   - Los candados consumen `atr_absolute`, `atr_ratio`, `volatility_z`, `market_regime` del CAE.
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { EURUSD_CAE_C2_C3, Timeframe } from '../context/EURUSD_CAE_C2_C3';

export class TradingPipeline {

  // [STYLE AWARENESS - FASE 6] Memoria de estilo para logs visuales sin saturar consola
  private static lastActiveStyle: Record<string, string> = {};

  public static reportParseFailure() {
    WatchdogSupervisor.reportParseError();
  }

  public static resetWatchdog() {
    // El Watchdog Causal externo es auto-curable por ventana temporal.
    // Este método se mantiene por retrocompatibilidad con las rutas de API.
  }

  /**
   * [FASE 1 — 2026-10-13 — GRIFO 5] Helper unificado para auditar abortos tempranos.
   */
  private static auditAbort(
    activePair: string,
    activeStyle: string,
    snapshotId: string | number,
    settings: any,
    abortReason: string,
    abortLayer: string,
    partialTelemetry?: any
  ): void {
    try {
      AuditLauncher.evaluarCiclo(
        activePair,
        activeStyle,
        String(snapshotId),
        partialTelemetry ?? {
          cycleContext: settings?.cycleContext,
          cae: null,
          modelPredictions: {},
          sfe: null,
          dre: null,
          abortReason,
          abortLayer
        },
        'ABORT'
      );
    } catch { /* Falla silenciosa — latencia cero */ }
  }

  public static execute(chartData: any[], settings: any, capital: number = 10000, activePair: string = 'EURUSD', activeStyle?: string): PipelineResult {
    const currentStyle = activeStyle ?? 'SCALPING';
    if (TradingPipeline.lastActiveStyle[activePair] !== currentStyle) {
      TradingPipeline.lastActiveStyle[activePair] = currentStyle;
      const colors: Record<string, string> = {
        'SCALPING': '\x1b[36m\x1b[1m⚡ SCALPING\x1b[0m',
        'INTRADAY': '\x1b[33m\x1b[1m⏱️ INTRADAY\x1b[0m',
        'SWING': '\x1b[35m\x1b[1m🛡️ SWING\x1b[0m',
        'POSITION': '\x1b[34m\x1b[1m🏛️ POSITION\x1b[0m'
      };
      const displayStyle = colors[currentStyle] || currentStyle;
      console.log(`\n\x1b[45m\x1b[37m[NEXUS STYLE SHIFT]\x1b[0m \x1b[1m${activePair}\x1b[0m ha cambiado su horizonte operativo a ${displayStyle}. Recalibrando matemática C1-C7...\n`);
    }

    WatchdogSupervisor.reportSignal();

    if (WatchdogSupervisor.getStatus() === 'SAFE') {
      console.warn(`⛔ [PIPELINE BLOCKED] SAFE_MODE ACTIVO en ${activePair}. Esperando estabilización de infraestructura.`);
      AgenteObservador.capturarRastro('BLOQUEO', activePair, currentStyle, `WATCHDOG-BLOCK-${Date.now()}`, {
        blockReason: 'SISTEMA_EN_COMA_INDUCIDO_POR_SOBRECARGA',
        symbol: activePair,
        timestamp: Date.now()
      });
      TradingPipeline.auditAbort(activePair, currentStyle, settings?.datoId, settings, 'WATCHDOG_SAFE_MODE', 'PRE_C1');
      return { signal: null, telemetry: null };
    }

    if (WatchdogSupervisor.getStatus() === 'DEGRADED') {
      if (chartData.length > 0 && chartData[0]?.timeframe === 'M1') {
        console.warn(`⚠️ [PIPELINE DEGRADADO] Descartando señal M1 de ${activePair} para aliviar Event Loop.`);
        TradingPipeline.auditAbort(activePair, currentStyle, settings?.datoId, settings, 'WATCHDOG_DEGRADED_M1', 'PRE_C1');
        return { signal: null, telemetry: null };
      }
    }

    const startTime = performance.now();
    const snapshotId = settings?.datoId;
    if (!snapshotId) {
      TradingPipeline.auditAbort(activePair, currentStyle, 'NO_CYCLE_ID', settings, 'NO_CYCLE_ID', 'C0');
      return { signal: null, telemetry: null };
    }

    if (!chartData || chartData.length === 0) {
      console.warn('[PIPELINE BLOCKED] No valid market data');
      TradingPipeline.auditAbort(activePair, currentStyle, settings?.datoId, settings, 'NO_CHART_DATA', 'C0');
      return { signal: null, telemetry: null };
    }

    // [REPARACIÓN 2026-11-14 — V3 WARMUP] Guard de M5 (Capa 0)
    // Exige 214 velas brutas para absorber los 14 descartes de ATR SMMA en C1 (ContextAdaptationEngineV3.ts:803)
    // y entregar >= 200 velas efectivas a mfdfa_hurst_v1 y math_var_cvar_risk en C3.
    const CANDLES_RAW_MIN_M5 = 214;
    if (chartData.length < CANDLES_RAW_MIN_M5) {
      const warmupTelemetry: PipelineTelemetry = {
        cycleContext: settings?.cycleContext,
        cae: null,
        modelPredictions: {},
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        abortReason: 'WARMUP_BLOCKED_M5',
        abortLayer: 'C0'
      };
      console.warn(`[CAPA 0] ⏳ WARMUP_BLOCKED_M5: Velas M5 insuficientes para ${activePair} (${chartData.length}/${CANDLES_RAW_MIN_M5}).`);
      TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'WARMUP_BLOCKED_M5', 'C0', warmupTelemetry);
      FlightRecorderHelper.record({
        traceId: String(snapshotId),
        symbol: activePair,
        status: 'WARMUP_BLOCKED',
        chartData,
        caeResult: null,
        gateInfo: { gate: 'C0_WARMUP_M5', reason: `M5:${chartData.length}/${CANDLES_RAW_MIN_M5}` }
      });
      return { signal: null, telemetry: warmupTelemetry };
    }

    // =======================================================================
    // [CAJA NEGRA] TRAZABILIDAD CAPA 0 — DATOS SANITIZADOS (3 CONTEXTOS)
    // =======================================================================
    try {
      AgenteObservador.capturarRastro(
        'APROBADA', activePair, currentStyle,
        `CAPA0-OPERACIONAL-${settings?.timeframe || 'UNK'}-${snapshotId}`,
        chartData
      );

      if (settings?.multiTimeframeContext?.mayor?.candles?.length > 0) {
        AgenteObservador.capturarRastro(
          'APROBADA', activePair, currentStyle,
          `CAPA0-MAYOR-${settings.multiTimeframeContext.mayor.timeframe || 'UNK'}-${snapshotId}`,
          settings.multiTimeframeContext.mayor.candles
        );
      }

      if (settings?.multiTimeframeContext?.menor?.candles?.length > 0) {
        AgenteObservador.capturarRastro(
          'APROBADA', activePair, currentStyle,
          `CAPA0-MENOR-${settings.multiTimeframeContext.menor.timeframe || 'UNK'}-${snapshotId}`,
          settings.multiTimeframeContext.menor.candles
        );
      }
    } catch (e) { /* falla silenciosa */ }
    // =======================================================================

    const manager = ModelManager.getInstance();
    const allModels = manager.getActiveModels();

    // ==========================================
    // CAPA 1: CAE (Context Adaptation Engine)
    // ==========================================
    // [REPARACIÓN 2026-10-15] V3 ahora devuelve `enrichedCandles` con `d.atr`
    // (Wilder SMMA) y `d.volatility_z` ya calculados. El Pipeline ya NO fabrica
    // estos campos inline.

    // ─────────────────────────────────────────────────────────────────────────
    // [REPARACIÓN P-4 — 2026-11-11] GUARD FAIL-CLOSED activeStyle
    // BUG ORIGINAL: activeStyle era fabricado con ?? 'SCALPING' en L228 antes
    // de pasarlo a C1. El guard anti-fabricación de C1
    // (if (!options?.activeStyle) return null) nunca se ejecutaba porque el
    // Pipeline siempre inyectaba 'SCALPING' fabricado.
    // Consecuencia: C1 calibraba trendThreshold/revertThreshold con
    // parámetros de SCALPING aunque el estilo real fuera INTRADAY/SWING/etc.
    // FIX: Si activeStyle no llega del llamador real, el Pipeline aborta aquí.
    // C1 recibirá el valor real o no recibirá nada. No se fabrica ningún estilo.
    // ─────────────────────────────────────────────────────────────────────────
    if (!activeStyle) {
      console.warn(`[C1 ABORT — P-4] activeStyle no recibido por el Pipeline. C1 no puede calibrar umbrales de estilo sin estilo real.`);
      TradingPipeline.auditAbort(activePair, 'UNKNOWN_STYLE', snapshotId, settings, 'NO_ACTIVE_STYLE', 'C1');
      return { signal: null, telemetry: null };
    }

    // ─────────────────────────────────────────────────────────────────────────
    // [REPARACIÓN P-3 — 2026-11-11] GUARD FAIL-CLOSED timeframe
    // BUG ORIGINAL: settings?.timeframe || 'H1' en L225 fabricaba el TF 'H1'
    // si faltaba settings.timeframe. C1 calibraba con TF_factor=60 y
    // rsi_period=50 que son los valores de H1, incorrectos para el TF real
    // de operación (ej: M5 → TF_factor=5, rsi_period=14).
    // FIX: Si timeframe no llega del llamador real, el Pipeline aborta aquí.
    // C1 recibe el TF real o no recibe nada. No se fabrica ningún timeframe.
    // ─────────────────────────────────────────────────────────────────────────
    if (!settings?.timeframe) {
      console.warn(`[C1 ABORT — P-3] settings.timeframe no recibido. C1 no puede calcular TF_factor ni rsi_period sin timeframe real.`);
      TradingPipeline.auditAbort(activePair, activeStyle, snapshotId, settings, 'NO_TIMEFRAME', 'C1');
      return { signal: null, telemetry: null };
    }

    // =======================================================================
    // [CAJA NEGRA] TRAZABILIDAD ENTRADA CAPA 1 — METADATA INYECTADA
    // =======================================================================
    try {
      AgenteObservador.capturarRastro(
        'APROBADA',
        activePair,
        currentStyle,
        `C0-ENTRADA-C1-METADATA-${settings?.timeframe || 'UNK'}-${snapshotId}`,
        {
          timestamp: Date.now(),
          snapshotId,
          activePair,
          activeStyle,
          timeframe: settings?.timeframe,
          spread_recibido: settings?.spread ?? null,
          slippage_k_recibido: settings?.slippage_k ?? null,
          has_spread: settings?.spread !== undefined && settings?.spread !== null,
          has_multiTimeframeContext: !!settings?.multiTimeframeContext,
          raw_settings_keys: Object.keys(settings || {})
        }
      );
    } catch (e) { /* falla silenciosa */ }

    const caeResult = ContextAdaptationEngineV3.process(chartData, settings.timeframe, {
      spread:     settings?.spread,
      slippage_k: settings?.slippage_k,
      activeStyle: activeStyle,
      symbol:     activePair,
    });

    // [CANDADO 1 — ABORTO POR DATOS ROTOS EN CAPA 1]
    if (!caeResult) {
      TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'CAE_NULL', 'C1');
      return { signal: null, telemetry: null };
    }

    // [CAJA NEGRA] TRAZABILIDAD CAPA 1 — CAE Resultado Operacional
    try {
      AgenteObservador.capturarRastro(
        'APROBADA', activePair, currentStyle,
        `C1-BLOQUEADOR-OPERACIONAL-${settings?.timeframe || 'UNK'}-${snapshotId}`,
        caeResult
      );
    } catch (e) { /* falla silenciosa */ }

    // [CANDADO 2 — HIGIENE DE MERCADO / MERCADO MUERTO POR ATR]
    // [CANDADO 1 — HORARIO SOBERANO DE MERCADO (ANTI-SESIÓN TÓXICA / TOKIO-ASIA)]
    // Para EURUSD (y activos con sesión nativa dedicada), bloquea operaciones fuera de su mercado natural.
    // Los activos asiáticos (e.g. USDJPY / Nikkei cuando se integren) tendrán su propia ventana asiática activa.
    if (activePair === 'EURUSD') {
      const lastCandle = chartData && chartData.length > 0 ? chartData[chartData.length - 1] : null;
      const candleTimeMs = lastCandle?.time ? (lastCandle.time > 1e11 ? lastCandle.time : lastCandle.time * 1000) : Date.now();
      const checkDate = new Date(candleTimeMs);
      const currentHourUtc = checkDate.getUTCHours();
      const currentDayUtc = checkDate.getUTCDay(); // 0 = Domingo, 1-5 = Lunes-Viernes, 6 = Sábado
      
      const isWeekday = currentDayUtc >= 1 && currentDayUtc <= 5;
      const isOperatingHours = currentHourUtc >= 7 && currentHourUtc < 20;

      if (!isWeekday || !isOperatingHours) {
        const partialTelemetry: PipelineTelemetry = {
          cae: caeResult,
          modelPredictions: {},
          sfe: null,
          dre: null,
          latency: performance.now() - startTime
        };
        console.log(`[C1 CANDADO HORARIO] ⛔ Abortado: ${activePair} fuera de sesión nativa (${currentHourUtc}:00 UTC). Ventana permitida: 07:00-20:00 UTC (Londres/NY).`);
        TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'REJECT_SESSION_ASIA', 'C1', partialTelemetry);
        return { signal: null, telemetry: partialTelemetry };
      }
    }

    const MARKET_FLOORS: Record<string, number> = {
      'EURUSD': 0.00020,
      'GBPUSD': 0.00025,
      'XAUUSD': 1.50,
      'BTCUSD': 100.0,
      'SP500':  5.0
    };
    const floor = MARKET_FLOORS[activePair] || 0;
    if (floor > 0 && caeResult.atr_absolute < floor && caeResult.atr_ratio !== null && caeResult.atr_ratio < 0.8) {
      const partialTelemetry: PipelineTelemetry = {
        cae: caeResult,
        modelPredictions: {},
        sfe: null,
        dre: null,
        latency: performance.now() - startTime
      };
     const atrRatioStr = caeResult.atr_ratio !== null ? caeResult.atr_ratio.toFixed(2) : 'null';
console.log(`[HIGIENE MERCADO] ⛔ Abortado: ${activePair} muerto. ATR: ${caeResult.atr_absolute.toFixed(5)}, Ratio: ${atrRatioStr}`);
      TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'ATR_DEAD_MARKET', 'C1', partialTelemetry);
      return { signal: null, telemetry: partialTelemetry };
    }

    // [CANDADO 3 — FILTRO LOW_VOL / MERCADO MUERTO POR Z-SCORE Y RÉGIMEN]
    const minVol = settings?.engine?.minVolatility ?? 0.05;
    if (minVol > 0) {
      const volZ = caeResult.volatility_z ?? 0;
      const zThreshold = -1.0 - ((0.05 - Math.min(minVol, 0.05)) / 0.04) * 1.5;
      const isDeadMarket = volZ < zThreshold && caeResult.market_regime !== 'TRENDING';
      if (isDeadMarket) {
        const partialTelemetry: PipelineTelemetry = {
          cae: caeResult,
          modelPredictions: {},
          sfe: null,
          dre: null,
          latency: performance.now() - startTime
        };
        TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'LOW_VOL_FILTER', 'C1', partialTelemetry);
        return { signal: null, telemetry: partialTelemetry };
      }
    }

    // [TOLERANCIA CERO EN DATOS VITALES OHLC + VOLUMEN]
    const invalidCandle = chartData.find(
      (d: any) =>
        d.high == null || d.low == null || d.close == null || d.open == null ||
        (!d.volume && !d.tick_volume)
    );
    if (invalidCandle) {
      AgenteObservador.capturarRastro('ERROR', activePair, activeStyle || 'UNKNOWN', `NULL-CANDLE-${Date.now()}`, {
        message: '[PIPELINE] ❌ Vela con datos OHLC o Volumen nulos detectada. Ciclo abortado. Tolerancia Cero activa.',
        invalidCandle,
        timestamp: Date.now()
      });
      console.error(`[PIPELINE] ❌ TOLERANCIA CERO: Vela OHLC o Volumen nulo en ${activePair}. Ciclo abortado.`);
      TradingPipeline.auditAbort(activePair, currentStyle, snapshotId, settings, 'INVALID_CANDLE', 'C0');
      return { signal: null, telemetry: null };
    }

    // ─────────────────────────────────────────────────────────────────────
    // [REPARACIÓN 2026-10-15] VELAS ENRIQUECIDAS VIENEN DE V3
    // ─────────────────────────────────────────────────────────────────────
    // El Pipeline ya NO fabrica `d.atr` ni `d.volatility_z`.
    // V3 los calcula y los emite en `caeResult.enrichedCandles`.
    // El Pipeline solo pasa el array al Router C2/C3.
    // ─────────────────────────────────────────────────────────────────────
    const normalizedData = caeResult.enrichedCandles;

    // ==========================================
    // CAPA 2 y 3: ENRUTADOR PRINCIPAL OPERACIONAL
    // ==========================================
    const tf_operacional = (settings?.timeframe as Timeframe) || 'M5';
    const routerResult = EURUSD_CAE_C2_C3.route(caeResult, allModels, normalizedData, tf_operacional);
    let modelPredictions = routerResult.modelPredictions;

    // [CAJA NEGRA] Procesar telemetría cruda devuelta por el router
    const c1OfficialParams: Record<string, any> = {};

    for (const trace of routerResult.traces) {
      if (trace.type === 'C1_OFICIAL') {
        c1OfficialParams[trace.modelId] = {
          capa: trace.capa,
          parametros_inyectados: trace.injectedParams || {}
        };
      } else if (trace.type === 'STARVED') {
        AgenteObservador.capturarRastro('ERROR', activePair, currentStyle, `STARVED-${trace.modelId}-${Date.now()}`, {
          message: trace.message,
          model_id: trace.modelId,
          dataLength: normalizedData.length,
          timestamp: Date.now()
        });
      }
    }

    if (Object.keys(c1OfficialParams).length > 0) {
      try {
        AgenteObservador.capturarRastro(
          'APROBADA', activePair, currentStyle,
          `C1-OFICIAL-ENTRADA-MOTORES-OPERACIONAL-${settings?.timeframe || 'UNK'}-${snapshotId}`,
          {
            origen: 'CAPA_1',
            contexto: 'OPERACIONAL',
            motores: c1OfficialParams
          }
        );
      } catch (e) { /* falla silenciosa */ }
    }

    try {
      AgenteObservador.capturarRastro(
        'APROBADA', activePair, currentStyle,
        `C2C3-OPERACIONAL-${settings?.timeframe || 'UNK'}-${snapshotId}`,
        modelPredictions
      );
    } catch (e) { /* falla silenciosa */ }

    // ══════════════════════════════════════════════════════════════════════
    // ETAPA COMPLEMENTARIA — C1 + C2 + C3 MULTI-TEMPORAL
    // ══════════════════════════════════════════════════════════════════════
    const MAYOR_IDS = TemporalOrganizer_Capa40.getMayorIds();
    const MENOR_IDS = TemporalOrganizer_Capa40.getMenorIds();

    const candles_mayor = settings?.multiTimeframeContext?.mayor?.candles ?? [];
    const tf_mayor      = settings?.multiTimeframeContext?.mayor?.timeframe ?? (settings?.timeframe || 'H1');
    const candles_menor = settings?.multiTimeframeContext?.menor?.candles ?? [];
    const tf_menor      = settings?.multiTimeframeContext?.menor?.timeframe ?? (settings?.timeframe || 'M15');

    let modelPredictions_mayor: Record<string, ModelPrediction> = {};
    let modelPredictions_menor: Record<string, ModelPrediction> = {};
    let caeResultMayor: any = null;
    let caeResultMenor: any = null;

    // [REPARACIÓN 2026-11-14 — V3 WARMUP] Sincronización de Buffers de Calentamiento (C1)
    // Descuento exacto de 14 velas consumidas por ATR SMMA (ContextAdaptationEngineV3.ts:803)
    const CANDLES_RAW_MIN_H1 = 200;       // 200 velas requeridas en contexto MAYOR H1
    const CANDLES_RAW_MIN_M15 = 115;      // 101 efectivas para Hurst DFA + 14 ATR (Mínimo matemático)
    const CANDLES_RAW_FULL_M15 = 164;     // 150 efectivas para Hurst sesión completa + 14 ATR

    const hasH1 = candles_mayor.length >= CANDLES_RAW_MIN_H1;
    const hasM15Full = candles_menor.length >= CANDLES_RAW_FULL_M15;
    const hasM15Min = candles_menor.length >= CANDLES_RAW_MIN_M15;

    if (!hasH1 || !hasM15Full) {
      const activeStyleStr = activeStyle ?? 'SCALPING';
      const status_h1 = hasH1 ? 'FULL_READY' : 'WARMUP_BLOCKED';
      const status_m15 = hasM15Full ? 'FULL_READY' : (hasM15Min ? 'WARMUP_INCOMPLETE' : 'WARMUP_BLOCKED');
      const globalStatus = (!hasH1 || !hasM15Min) ? 'WARMUP_BLOCKED' : 'WARMUP_INCOMPLETE';

      const warmupTelemetry: PipelineTelemetry = {
        cycleContext: settings?.cycleContext,
        cae: caeResult,
        modelPredictions: {},
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        abortReason: globalStatus,
        abortLayer: 'C1'
      };

      console.warn(`[CAPA 1] ⏳ ${globalStatus}: Contexto en calentamiento para ${activePair} [${activeStyleStr}]. H1: ${candles_mayor.length}/${CANDLES_RAW_MIN_H1} (${status_h1}), M15: ${candles_menor.length}/${CANDLES_RAW_FULL_M15} (${status_m15}).`);

      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, globalStatus, 'C1', warmupTelemetry);
      FlightRecorderHelper.record({
        traceId: String(snapshotId),
        symbol: activePair,
        status: globalStatus,
        chartData,
        caeResult,
        gateInfo: { gate: 'C1_WARMUP', reason: `H1:${candles_mayor.length}/${CANDLES_RAW_MIN_H1}, M15:${candles_menor.length}/${CANDLES_RAW_FULL_M15}` }
      });

      return { signal: null, telemetry: warmupTelemetry };
    }

    // NIVEL MAYOR — CAE propio + modelos sobre candles macro
    if (candles_mayor.length >= CANDLES_RAW_MIN_H1) {
      caeResultMayor = ContextAdaptationEngineV3.process(candles_mayor, tf_mayor, {
        spread:     settings?.spread,
        slippage_k: settings?.slippage_k,
        activeStyle: activeStyle ?? 'SCALPING',
        symbol:     activePair,
      });
      if (caeResultMayor) {
        try {
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C1-BLOQUEADOR-MAYOR-${tf_mayor}-${snapshotId}`,
            caeResultMayor
          );
        } catch (e) { /* falla silenciosa */ }

        // [REPARACIÓN 2026-10-15] Velas enriquecidas vienen de V3, no se fabrican aquí.
        const enrichedMayor = caeResultMayor.enrichedCandles;

        try {
          const c1MayorParams: Record<string, any> = {};
          for (const m of allModels) {
            if (MAYOR_IDS.has(m.id)) {
              c1MayorParams[m.id] = {
                capa: m.domain === 'basic' ? 'CAPA2_BASICO' : 'CAPA3_CUANTITATIVO',
                parametros_inyectados: {
                  ...(m.parameters || {}),
                  ...(caeResultMayor.adjusted_params?.rsi_period && 'rsi_period' in (m.parameters || {}) ? { rsi_period: caeResultMayor.adjusted_params.rsi_period } : {})
                }
              };
            }
          }
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C1-OFICIAL-ENTRADA-MOTORES-MAYOR-${tf_mayor}-${snapshotId}`,
            {
              origen: 'CAPA_1',
              contexto: 'MAYOR',
              motores: c1MayorParams
            }
          );
        } catch (e) { /* falla silenciosa */ }
        modelPredictions_mayor = EURUSD_CAE_C2_C3.routeMayor(MAYOR_IDS, enrichedMayor, allModels, caeResultMayor, tf_mayor as Timeframe);
        console.log(`[COMP] MAYOR: ${Object.keys(modelPredictions_mayor).length} señales sobre ${tf_mayor}`);
        try {
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C2C3-MAYOR-${tf_mayor}-${snapshotId}`,
            modelPredictions_mayor
          );
        } catch (e) { /* falla silenciosa */ }
      }
    } else {
      console.warn(`[COMP] MAYOR: candles insuficientes (${candles_mayor.length})`);
    }

    // NIVEL MENOR — CAE propio + modelos sobre candles tácticos
    if (candles_menor.length >= CANDLES_RAW_FULL_M15) {
      caeResultMenor = ContextAdaptationEngineV3.process(candles_menor, tf_menor, {
        spread:     settings?.spread,
        slippage_k: settings?.slippage_k,
        activeStyle: activeStyle ?? 'SCALPING',
        symbol:     activePair,
      });
      if (caeResultMenor) {
        try {
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C1-BLOQUEADOR-MENOR-${tf_menor}-${snapshotId}`,
            caeResultMenor
          );
        } catch (e) { /* falla silenciosa */ }

        // [REPARACIÓN 2026-10-15] Velas enriquecidas vienen de V3, no se fabrican aquí.
        const enrichedMenor = caeResultMenor.enrichedCandles;

        try {
          const c1MenorParams: Record<string, any> = {};
          for (const m of allModels) {
            if (MENOR_IDS.has(m.id)) {
              c1MenorParams[m.id] = {
                capa: m.domain === 'basic' ? 'CAPA2_BASICO' : 'CAPA3_CUANTITATIVO',
                parametros_inyectados: {
                  ...(m.parameters || {}),
                  ...(caeResultMenor.adjusted_params?.rsi_period && 'rsi_period' in (m.parameters || {}) ? { rsi_period: caeResultMenor.adjusted_params.rsi_period } : {})
                }
              };
            }
          }
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C1-OFICIAL-ENTRADA-MOTORES-MENOR-${tf_menor}-${snapshotId}`,
            {
              origen: 'CAPA_1',
              contexto: 'MENOR',
              motores: c1MenorParams
            }
          );
        } catch (e) { /* falla silenciosa */ }
        modelPredictions_menor = EURUSD_CAE_C2_C3.routeMenor(MENOR_IDS, enrichedMenor, allModels, caeResultMenor, tf_menor as Timeframe);
        console.log(`[COMP] MENOR: ${Object.keys(modelPredictions_menor).length} señales sobre ${tf_menor}`);
        try {
          AgenteObservador.capturarRastro(
            'APROBADA', activePair, currentStyle,
            `C2C3-MENOR-${tf_menor}-${snapshotId}`,
            modelPredictions_menor
          );
        } catch (e) { /* falla silenciosa */ }
      }
    } else {
      console.warn(`[COMP] MENOR: candles insuficientes (${candles_menor.length})`);
    }

    // ══════════════════════════════════════════════════════════════════════
    // ETAPA 1.3 — TEMPORAL ORGANIZER + CLUSTER ENGINES (NUEVA CAPA 4)
    // ══════════════════════════════════════════════════════════════════════
    const organizedData = TemporalOrganizer_Capa40.organize({
      modelPredictions,
      modelPredictions_mayor,
      modelPredictions_menor,
      multiTimeframeContext: settings?.multiTimeframeContext ?? {
        mayor:    { timeframe: tf_mayor, candles: candles_mayor },
        menor:    { timeframe: tf_menor, candles: candles_menor },
        operacion:{ timeframe: settings?.timeframe || 'M5', candles: chartData }
      },
      activeStyle: activeStyle ?? 'SCALPING',
      activePair,
      marketRegime: caeResult.market_regime,
      atr: caeResult.atr_absolute,
      caeResultMayor,
      caeResultMenor
    });

    const activeStyleStr = activeStyle ?? 'SCALPING';

    if (organizedData.mayor.signalCount === 0 || organizedData.menor.signalCount === 0) {
      console.warn(`[VETO C4] Ejecución abortada por falta de señales válidas en temporalidad superior (${activePair} / ${activeStyleStr}).`);

      AgenteObservador.capturarRastro('ERROR', activePair, activeStyleStr, `VETO-C4-${Date.now()}`, {
        message: 'Abortado por falta de señales válidas en temporalidad superior (MAYOR o MENOR).',
        mayorSignals: organizedData.mayor.signalCount,
        menorSignals: organizedData.menor.signalCount,
        timestamp: Date.now()
      });
      WatchdogCausal.reportEvent('VETO_C4', activePair);

      const vetoTelemetry = {
        cycleContext: settings?.cycleContext,
        cae: caeResult,
        modelPredictions: {},
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        abortReason: 'VETO_C4_MAYOR_MENOR',
        abortLayer: 'C4'
      };
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'VETO_C4_MAYOR_MENOR', 'C4', vetoTelemetry);
      FlightRecorderHelper.record({
        traceId: snapshotId,
        symbol: activePair,
        status: 'VETO_PRE_TRADE',
        chartData,
        caeResult,
        gateInfo: { gate: 'VETO_C4_MAYOR_MENOR', reason: 'Falta de señales válidas en temporalidad superior' }
      });

      return { signal: null, telemetry: vetoTelemetry };
    }

    let mayorOutput: any;
    let menorOutput: any;
    if (activePair === 'EURUSD') {
      mayorOutput = EURUSD_ClusterRouter.route(organizedData.mayor, 'MAYOR');
      menorOutput = EURUSD_ClusterRouter.route(organizedData.menor, 'MENOR');
    } else {
      console.warn(`[C4] Par ${activePair} no tiene Router de Capa 4.0 implementado. Señal descartada.`);
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'NO_C4_ROUTER', 'C4');
      return { signal: null, telemetry: null };
    }

    if (organizedData.operacion.signalCount === 0) {
      console.warn(`[VETO C4] Ejecución abortada por falta de señales válidas en temporalidad OPERACION (${activePair} / ${activeStyleStr}).`);
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'VETO_C4_OPERACION', 'C4');
      FlightRecorderHelper.record({
        traceId: snapshotId,
        symbol: activePair,
        status: 'VETO_PRE_TRADE',
        chartData,
        caeResult,
        gateInfo: { gate: 'VETO_C4_OPERACION', reason: 'Falta de señales en temporalidad operacional' }
      });
      return { signal: null, telemetry: null };
    }

    let operOutput: any;
    if (activePair === 'EURUSD') {
      operOutput = EURUSD_ClusterRouter.route(organizedData.operacion, 'OPERACION');
    } else {
      console.warn(`[C4] Par ${activePair} no tiene Router OPERACION de Capa 4.0. Señal descartada.`);
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'NO_C4_ROUTER_OPERACION', 'C4');
      return { signal: null, telemetry: null };
    }

    const multiTemporalContext = {
      mayor: mayorOutput,
      menor: menorOutput,
      operacion: operOutput
    };

    try {
      AgenteObservador.capturarRastro(
        'APROBADA', activePair, activeStyleStr,
        `TRACE-C4-MAYOR-${tf_mayor}-${snapshotId}`,
        mayorOutput
      );

      AgenteObservador.capturarRastro(
        'APROBADA', activePair, activeStyleStr,
        `TRACE-C4-MENOR-${tf_menor}-${snapshotId}`,
        menorOutput
      );

      AgenteObservador.capturarRastro(
        'APROBADA', activePair, activeStyleStr,
        `TRACE-C4-OPERACIONAL-${settings?.timeframe || 'UNK'}-${snapshotId}`,
        operOutput
      );
    } catch (e) { /* falla silenciosa */ }

    const capa4Output = {
      refinedSignals: [],
      conflictLevel: 'NONE',
      modelAgreementScore: 0,
      metadata: { globalConfidence: 0, systemHealth: 'WEAK' }
    };

    const clusterResults = {
      ...(multiTemporalContext.mayor || {}),
      ...(multiTemporalContext.menor || {}),
      ...(multiTemporalContext.operacion || {})
    };

    // [NQCL-7 — FASE 5] Meta-Orquestador — PUNTO C
    let metaLotMultiplier = 1.0;
    try {
      const metaDecision = MetaOrchestrator.evaluate(activePair, multiTemporalContext);
      if (!metaDecision.proceed) {
        console.log(`[NQCL-7] Mercado bloqueado: ${activePair} — ${metaDecision.reason}`);
        const partialTelemetry: PipelineTelemetry = {
          cae: caeResult, modelPredictions,
          sfe: null, dre: null,
          latency: performance.now() - startTime,
          capa4Output: clusterResults,
          abortReason: 'META_ORCHESTRATOR_BLOCK',
          abortLayer: 'C5'
        };
        TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'META_ORCHESTRATOR_BLOCK', 'C5', partialTelemetry);
        return { signal: null, telemetry: partialTelemetry };
      }
      metaLotMultiplier = metaDecision.lotMultiplier;
    } catch { /* fail-silent */ }

    // ==========================================
    // CAPA 5.0: MARKET ORGANIZER ENGINE
    // ==========================================
    const lastRawCandle = Array.isArray(chartData) && chartData.length > 0 ? chartData[chartData.length - 1] : null;
    const lastCandle = (lastRawCandle && typeof lastRawCandle.open === 'number') ? {
      open: Number(lastRawCandle.open),
      high: Number(lastRawCandle.high),
      low: Number(lastRawCandle.low),
      close: Number(lastRawCandle.close)
    } : null;

    const capa5Result = TemporalOrganizer_Capa50.organize({
      clusterResults,
      snapshotId: String(snapshotId),
      activeStyle: activeStyle ?? 'SCALPING',
      activePair,
      marketRegime: caeResult.market_regime,
      // [EXCEPCIÓN ARQUITECTÓNICA C1->C5] Confianza del régimen transmitida directamente al
      // Organizador de Capa 5 para evitar contaminar clústeres C4 con metadata que no consumen.
      marketRegimeConfidence: caeResult.market_regime_confidence ?? null,
      // [C1->C5 PAYLOAD] atr_ratio: ratio adimensional de compresión/expansión. Escala umbrales dinámicos en orquestadores.
      atrRatio: caeResult.atr_ratio ?? null,
      // [C1->C5 PAYLOAD] volatility_z: Z-score robusto (MAD). Detecta riesgo de cola estadístico en RiskOrchestrator.
      volatilityZ: caeResult.volatility_z ?? null,
      // [C1->C5 PAYLOAD] atr_pips: ATR real en pips (Wilder SMMA) para geometría física en C6
      atrPips: caeResult.atr_pips ?? null,
      spreadPips: caeResult.spread_pips ?? null,
      // [C1/C4->C5 PAYLOAD] Última vela cerrada para dinamómetro cinético M5 (ExecutionOrchestrator)
      lastCandle,
      // [C1->C5 PAYLOAD] Metadata de volumen (C1)
      volumeData: {
        volume_current: caeResult.volume_current,
        volume_avg_20: caeResult.volume_avg_20,
        volume_ratio: caeResult.volume_ratio,
        volume_z_score: caeResult.volume_z_score,
        is_volume_confirmation: caeResult.is_volume_confirmation,
        is_volume_divergence: caeResult.is_volume_divergence,
        is_volume_spike: caeResult.is_volume_spike,
        churn_detected: caeResult.churn_detected,
      },
      // [C1->C5 PAYLOAD] Conteo de toques de soporte/resistencia (M1)
      touchMap: caeResult.touch_map ?? null,
      // [C1->C5 PAYLOAD] Equal Highs / Equal Lows (M1)
      equalHighs: caeResult.equal_highs ?? null,
      equalLows: caeResult.equal_lows ?? null
    });

    const orchestratorResults = capa5Result.orchestratorResults;

        // ═══════════════════════════════════════════════════════════════════
    // [NUEVO 2026-11-09] MEMORIA DE EVENTOS — Fase 5
    // ═══════════════════════════════════════════════════════════════════
    const candleTimeRaw = chartData?.[chartData.length - 1]?.time;
    const candleTime = typeof candleTimeRaw === 'number' ? candleTimeRaw : null;

    const memorySnapshot = EventMemoryEngine.update(activePair, activeStyleStr, {
      c5: orchestratorResults,
      c1: caeResult ? { atr_absolute: caeResult.atr_absolute, volume_ratio: caeResult.volume_ratio ?? undefined } : null,
      candle: lastCandle,
      candleTime,
    });
    (orchestratorResults as any).event_memory = memorySnapshot;
    (orchestratorResults as any).price_data = lastCandle;
    (orchestratorResults as any).current_price = lastCandle?.close ?? null;
    if (orchestratorResults) {
      const pipSize = activePair.toUpperCase().includes('JPY') ? 0.01 : 0.0001;
      const macroStruct = (clusterResults as any).macro_structure ?? null;
      (orchestratorResults as any).ngeo05_context = {
        snapshotId: String(snapshotId),
        symbol: activePair,
        pipSize,
        structure: {
          m5: (clusterResults as any).operational_structure ?? null,
          m15: (clusterResults as any).tactical_structure ?? null,
          h1: macroStruct
            ? {
                timeframe: 'H1',
                candle_closed_verified_by_caller: Boolean(
                  settings?.multiTimeframeContext?.mayor?.candles?.length > 0
                ),
                ...macroStruct,
              }
            : null,
        },
        cae_m5: caeResult ?? null,
      };
      const toSimpleCandle = (raw: any) => {
        if (!raw || typeof raw.close !== 'number' || typeof raw.open !== 'number') return null;
        const t = typeof raw.time === 'number' ? raw.time : null;
        const timeIso = t !== null
          ? new Date(t > 1e12 ? t : t * 1000).toISOString()
          : undefined;
        return {
          timeIso,
          open: Number(raw.open),
          high: Number(raw.high),
          low: Number(raw.low),
          close: Number(raw.close),
        };
      };
      const lastMayor = candles_mayor.length > 0 ? toSimpleCandle(candles_mayor[candles_mayor.length - 1]) : null;
      const lastMenor = candles_menor.length > 0 ? toSimpleCandle(candles_menor[candles_menor.length - 1]) : null;
      const lastOper = lastRawCandle ? toSimpleCandle(lastRawCandle) : null;
      (orchestratorResults as any).narrador_global_context = {
        timestampIso: lastOper?.timeIso ?? new Date().toISOString(),
        symbol: activePair,
        candles: {
          h1: lastMayor,
          m15: lastMenor,
          m5: lastOper,
        },
      };
    }

    if (!orchestratorResults) {
      console.warn(`[CAPA 5: ABORTO] El Orquestador de Capa 5.0 no generó resultados válidos.`);
      const partialTelemetry: PipelineTelemetry = {
        cycleContext: settings?.cycleContext,
        cae: caeResult,
        modelPredictions,
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        capa4Output: clusterResults,
        abortReason: 'C5_NO_ORCHESTRATORS',
        abortLayer: 'C5'
      };
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'C5_NO_ORCHESTRATORS', 'C5', partialTelemetry);
      FlightRecorderHelper.record({
        traceId: snapshotId,
        symbol: activePair,
        status: 'VETO_PRE_TRADE',
        chartData,
        caeResult,
        multiTemporalContext,
        modelPredictions,
        gateInfo: { gate: 'C5_NO_ORCHESTRATORS', reason: 'Orquestadores de Capa 5 nulos' }
      });
      return { signal: null, telemetry: partialTelemetry };
    }

    try {
      AgenteObservador.capturarRastro(
        'APROBADA',
        activePair,
        currentStyle ?? 'SCALPING',
        `TRACE-C5-ORQUESTADOR-${snapshotId}`,
        orchestratorResults
      );
    } catch (e) { /* falla silenciosa */ }

    try {
      AuditLauncher.evaluarCiclo(activePair, currentStyle ?? 'SCALPING', snapshotId, {
        cycleContext: settings?.cycleContext,
        cae: caeResult,
        modelPredictions,
        capa4Output: clusterResults,
        orchestratorResults
      }, 'MOTORES');
    } catch { /* Falla silenciosa */ }

    // ================================================================
    // CAPA 6: NUEVO PIPELINE MODULAR (TemporalOrganizer_Capa60)
    // ================================================================
    if (!orchestratorResults || Object.keys(orchestratorResults).length === 0) {
      console.warn(`[CAPA 6] ⛔ Orquestadores de Capa 5 nulos o vacíos. Pipeline abortado.`);
      const partialTelemetry: PipelineTelemetry = {
        cycleContext: settings?.cycleContext,
        cae: caeResult,
        modelPredictions,
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        capa4Output: clusterResults,
        orchestratorResults,
        abortReason: 'C5_EMPTY_ORCHESTRATORS',
        abortLayer: 'C5'
      };
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'C5_EMPTY_ORCHESTRATORS', 'C5', partialTelemetry);
      return { signal: null, telemetry: partialTelemetry };
    }

    let dynamicThreshold: number | null = null;
    try {
      if (AdaptationConfigStore.wasAdapted()) {
        dynamicThreshold = AdaptationConfigStore.getCurrent().signalConfidenceThreshold;
      }
    } catch { /* fail-silent */ }

    const signalFusionInput: SignalFusionInput = {
      orchestratorResults,
      activeStyle: activeStyle ?? 'SCALPING',
      activePair: activePair ?? 'EURUSD',
      weights: settings.motorWeights || DEFAULT_MOTOR_WEIGHTS,
      traceId: snapshotId,
      brokerTime: chartData?.[chartData.length - 1]?.time,
      // [CONEXIÓN DIRECTA C1->C6] Conexión directa de atr_pips calculado en CAE V3 hacia Capa 6
      atrPips: caeResult.atr_pips ?? null,
    };
    const fusionOutput = TemporalOrganizer_Capa60.organize(signalFusionInput);
    const decision = fusionOutput.decision;
         
    const riskSupport = fusionOutput.riskSupport;
        if (!decision || !riskSupport) {
      // [PUERTA OPERATIVA — C6]
      // El motor de Capa 6 ya emitió el ticket diagnóstico de forma autónoma
      // hacia RECHAZADA/ vía AgenteObservador (Puerta Diagnóstica, latencia 0 ms).
      // El Pipeline retorna null limpio.
      console.log(`[CAPA 6] ⛔ Sin decisión — ${activePair} [${activeStyle ?? 'SCALPING'}]`);
      const partialTelemetry: PipelineTelemetry = {
        cae: caeResult,
        modelPredictions,
        sfe: null,
        dre: null,
        latency: performance.now() - startTime,
        capa4Output: clusterResults,
        orchestratorResults,
        abortReason: 'C6_NO_DECISION',
        abortLayer: 'C6'
      };
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'C6_NO_DECISION', 'C6', partialTelemetry);
      const c6Trail = activePair === 'EURUSD' ? EURUSD_SignalRouter.lastCapa6Trail : null;
      FlightRecorderHelper.record({
        traceId: snapshotId,
        symbol: activePair,
        status: 'REJECT_FILTER',
        chartData,
        caeResult,
        multiTemporalContext,
        modelPredictions,
        orchestratorResults,
        c6Trail,
        gateInfo: {
          gate: c6Trail?.rejectCode || 'C6_NO_DECISION',
          reason: c6Trail?.rejectDetail || 'Sin entrada aprobada en Capa 6 (Neuronas / K1 / K2)'
        }
      });
      return { signal: null, telemetry: partialTelemetry };
    }


    const fullTelemetry: PipelineTelemetry = {
      cae: caeResult,
      modelPredictions,
      sfe: {
        signal:      decision.action,
        probability: riskSupport.confidence?.risk ?? null,
        strength:    riskSupport.confidence?.risk ?? null,
        style:       decision.style,
      },
      dre:     null,
      latency: performance.now() - startTime
    };

    try {
      AuditLauncher.evaluarCiclo(
        activePair,
        decision.style ?? currentStyle ?? 'SCALPING',
        snapshotId,
        {
          cycleContext: settings?.cycleContext,
          cae: caeResult,
          modelPredictions,
          capa4Output: clusterResults,
          orchestratorResults,
          sfe: fullTelemetry.sfe,
          dre: null
        },
        'DECISION'
      );
    } catch { /* Falla silenciosa */ }

    console.log(`[CAPA 6] ✅ Señal APROBADA para ${activePair} [${decision.style}] — Acción: ${decision.action} | Confianza: ${(riskSupport.confidence?.risk ?? 0).toFixed(4)}`);
    try {
      AgenteObservador.capturarRastro(
        'APROBADA',
        activePair,
        decision.style ?? currentStyle ?? 'SCALPING',
        `TRACE-C6-FUSION-${snapshotId}`,
        (decision as any).trail ? {
          action:           decision.action,
          symbol:           decision.symbol,
          style:            decision.style ?? currentStyle ?? 'SCALPING',
          technical_limits: decision.technical_limits,
          neuronas:         (decision as any).trail.neuronas,
          c6_neuronas:      (decision as any).trail.neuronas,
          c6_k1_analisis:   (decision as any).trail.k1Output,
          c6_k1_filtros:    { activo: false, rejectCode: null, detalle: 'Aprobado sin alertas de peligro claro' },
          c6_k2_agrimensura: (decision as any).trail.k2Output,
          k1Output:         (decision as any).trail.k1Output,
          k2Output:         (decision as any).trail.k2Output,
          durationMs:       (decision as any).trail.durationMs,
        } : //
        decision
      );
    } catch (e) { /* falla silenciosa */ }

    const decisionPayload = {
      action:           decision.action,
      symbol:           decision.symbol,
      style:            fusionOutput.style,
      traceId:          riskSupport.traceId || snapshotId,
      technical_limits: decision.technical_limits,
      risk_modulators: {
        confidence:               riskSupport.confidence,
        market_toxicity:          riskSupport.market_toxicity,
        liquidity_rejection_risk: riskSupport.liquidity_rejection_risk,
        opportunity_score:        riskSupport.opportunity_score,
        trend_strength:           riskSupport.trend_strength,
        market_alignment:         riskSupport.market_alignment,
        drawdown_risk:            riskSupport.drawdown_risk,
      },
      lot_helpers: {
        execution_noise:        riskSupport.execution_noise,
        structural_fragility:   riskSupport.structural_fragility,
        risk_environment_state: riskSupport.risk_environment_state,
      },
    };

    const brokerParams = AgenteVitalCapa7.getBrokerParamsSync(activePair);
    if (!brokerParams ||
        typeof brokerParams.leverage !== 'number' ||
        typeof brokerParams.tickValue !== 'number' ||
        typeof brokerParams.tickSize !== 'number' ||
        typeof brokerParams.volumeMin !== 'number' ||
        typeof brokerParams.volumeStep !== 'number' ||
        typeof brokerParams.volumeMax !== 'number') {
      console.warn(`[C7] ⛔ Parámetros del broker incompletos para ${activePair}. Orden rechazada.`);
      try {
        AgenteObservador.capturarRastro(
          'RECHAZADA',
          activePair,
          activeStyleStr,
          `RECHAZO-C7-${snapshotId}`,
          {
            traceId: snapshotId,
            symbol: activePair,
            style: activeStyleStr,
            layer: 'CAPA_7_PRECHECK',
            rejectCode: 'C7_MISSING_BROKER_PARAMS',
            rejectDetail: `Parámetros del broker incompletos o ausentes en RAM para ${activePair}.`,
            brokerParams: brokerParams ?? null,
            timestamp: Date.now(),
          }
        );
      } catch { /* fail-silent */ }
      TradingPipeline.auditAbort(activePair, activeStyleStr, snapshotId, settings, 'C7_MISSING_BROKER_PARAMS', 'C7');
      FlightRecorderHelper.record({
        traceId: snapshotId,
        symbol: activePair,
        status: 'REJECT_FILTER',
        chartData,
        caeResult,
        multiTemporalContext,
        modelPredictions,
        orchestratorResults,
        c6Decision: decision,
        c6Trail: (decision as any)?.trail ?? (activePair === 'EURUSD' ? EURUSD_SignalRouter.lastCapa6Trail : null),
        c6RiskSupport: riskSupport,
        gateInfo: {
          gate: 'C7_MISSING_BROKER_PARAMS',
          reason: `Parámetros del broker incompletos en RAM para ${activePair}`
        }
      });
      return { signal: null, telemetry: null };
    }

    const accountParams = {
      equity:     (settings?.account_equity && settings.account_equity > 0) ? settings.account_equity : capital,
      leverage:   brokerParams.leverage,
      tickValue:  brokerParams.tickValue,
      tickSize:   brokerParams.tickSize,
      volumeMin:  brokerParams.volumeMin,
      volumeStep: brokerParams.volumeStep,
      volumeMax:  brokerParams.volumeMax,
      stopLevel:  typeof brokerParams.stopLevel === 'number' ? brokerParams.stopLevel : 0,
    };

    const styleToRiskMode: Record<string, 'CONSERVADOR' | 'BALANCEADO' | 'AGRESIVO'> = {
      'SCALPING': 'CONSERVADOR',
      'INTRADAY': 'BALANCEADO',
      'SWING':    'AGRESIVO',
      'POSITION': 'AGRESIVO',
    };
    const riskMode = (activeStyle && styleToRiskMode[activeStyle]) || settings?.risk_mode || 'BALANCEADO';

    let finalDecision = TemporalOrganizer_Capa70.organize({
      decision:    decisionPayload,
      riskSupport: riskSupport,
      account:     accountParams,
      riskMode:    riskMode,
      weights: settings.motorWeights || DEFAULT_MOTOR_WEIGHTS
    });

    try {
      AuditLauncher.evaluarCiclo(
        activePair,
        finalDecision.result?.style ?? activeStyle ?? 'SCALPING',
        snapshotId,
        {
          cycleContext: settings?.cycleContext,
          cae: caeResult,
          modelPredictions,
          capa4Output: clusterResults,
          orchestratorResults,
          sfe: decisionPayload,
          dre: finalDecision.result
        },
        'RISK'
      );
    } catch { /* Falla silenciosa */ }

    try {
      const openPos = PortfolioRiskEngine.getSnapshot().openPositions;
      if (openPos.length > 0 && finalDecision.result && finalDecision.result.lotSize > 0) {
        const dreOutputAdapter = {
          should_trade: true,
          lot_size: finalDecision.result.lotSize,
          symbol: finalDecision.result.symbol,
          action: finalDecision.result.action
        };

        const adj = PortfolioRiskEngine.adjust(dreOutputAdapter, activePair, openPos);
        if (adj.adjustedLotSize < dreOutputAdapter.lot_size) {
          finalDecision.result.lotSize = adj.adjustedLotSize;
        }
      }
    } catch { /* silencio */ }

    if (!finalDecision || !finalDecision.result) {
      // Si C6 emitió orden pero C7 vetó, el rastro detallado con rejectCode exacto ya fue
      // emitido directamente por ScalpingRisk/EURUSD_RiskRouter vía Puerta Diagnóstica.
    } else {
      try {
        AgenteObservador.capturarRastro(
          'APROBADA',
          activePair,
          finalDecision.result.style ?? activeStyle ?? 'SCALPING',
          `TRACE-C7-DRE-${snapshotId}`,
          finalDecision.result
        );
      } catch (e) { /* falla silenciosa */ }
    }

    const latency = performance.now() - startTime;

    const telemetry: PipelineTelemetry = {
      cycleContext: settings.cycleContext,
      cae: caeResult,
      modelPredictions,
      sfe: decisionPayload,
      dre: finalDecision.result,
      latency
    };

    try { AgenteTelemetry_Observer.observe(activePair, activeStyle ?? 'DEFAULT', telemetry); } catch { /* silencio */ }

    try {
      AuditLauncher.evaluarCiclo(activePair, activeStyle ?? 'DEFAULT', snapshotId, telemetry, 'GLOBAL');
    } catch { /* silencio */ }

    try {
      AuditLauncher.evaluarCiclo(
        activePair,
        finalDecision.result?.style ?? activeStyle ?? 'SCALPING',
        snapshotId,
        {
          cycleContext: settings?.cycleContext,
          cae: caeResult,
          modelPredictions,
          capa4Output: clusterResults,
          orchestratorResults,
          sfe: decisionPayload,
          dre: finalDecision.result,
          executionPayload: {
            symbol:  finalDecision.result?.symbol,
            action:  finalDecision.result?.action,
            lotSize: finalDecision.result?.lotSize,
            sl_pips: finalDecision.result?.sl_pips,
            tp_pips: finalDecision.result?.tp_pips,
            traceId: finalDecision.result?.traceId
          }
        },
        'EXECUTION'
      );
    } catch { /* Falla silenciosa */ }

    FlightRecorderHelper.record({
      traceId: snapshotId,
      symbol: activePair,
      status: 'APPROVED_PENDING',
      chartData,
      caeResult,
      multiTemporalContext,
      modelPredictions,
      orchestratorResults,
      c6Decision: decision,
      c6Trail: (decision as any)?.trail ?? (activePair === 'EURUSD' ? EURUSD_SignalRouter.lastCapa6Trail : null),
      c6RiskSupport: riskSupport,
      c7Result: finalDecision.result
    });

    return { signal: finalDecision.result, telemetry };
  }
}