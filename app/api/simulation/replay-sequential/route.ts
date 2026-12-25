import { NextRequest, NextResponse } from 'next/server';
import { TradingEngineService } from '@/app/services/trading/TradingEngineService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { EURUSD_SignalRouter } from '@/app/services/trading/library/signal/EURUSD/EURUSD_SignalRouter';
import {
  getM5Side,
  calculateM5Activation,
  CAPA6_CONFIG,
  type TPReplayRecord,
  type M5TrainingCandle
} from '@/app/services/trading/library/signal/EURUSD/Scalping/types/Capa6Model';
import type { Capa6InputPayload } from '@/app/services/trading/library/signal/EURUSD/Scalping/types/Capa6Contracts';
import { Capa6ReplayCollector } from '@/nexus_blackbox_system/capa6_replay_telemetry/Capa6ReplayCollector';
import { Capa6ModelTrainer } from '@/nexus_blackbox_system/capa6_replay_telemetry/Capa6ModelTrainer';
import { Capa6ModelLoader } from '@/app/services/trading/library/signal/EURUSD/Capa6ModelLoader';
import { EURUSD_ClusterRouter } from '@/app/services/trading/library/models/advanced/EURUSD/EURUSD_ClusterRouter';
import {
  resetReversionOpportunityMemory,
  resetPullbackOpportunityMemory,
  resetReboteMemory,
  resetRupturaMemory,
} from '@/app/services/trading/library/signal/EURUSD/Scalping/Neurons/index';

export const maxDuration = 900; // 5 minutos de tiempo de ejecución para recorrido grande

export async function POST(req: NextRequest) {
  try {
    // 1. Candado de seguridad: Verificar si MT5 / EA está conectado
    const globalStore = global as any;
    const lastPing = globalStore.__nexus_telemetry?.get('ea_last_ping') || 0;
    const isMT5Connected = (Date.now() - lastPing) < 15000;

    if (isMT5Connected) {
      return NextResponse.json({
        success: false,
        error: 'MT5_BOT_CONNECTED_LOCKOUT',
        message: 'MetaTrader 5 / EA está conectado actualmente en vivo. Inyección manual bloqueada para proteger la operativa real.'
      }, { status: 403 });
    }

    const body = await req.json();
    const { operacionalCandles, menorCandles, mayorCandles, pair, style } = body;

    // 2. Validación de presencia de datos (Estándar Cuántico: 500 M5, 180 M15, 220 H1 de calentamiento)
    const WARMUP_M5_REQUIRED = 500;
    const WARMUP_M15_REQUIRED = 180;
    const WARMUP_H1_REQUIRED = 200;

    if (!Array.isArray(operacionalCandles) || operacionalCandles.length < WARMUP_M5_REQUIRED) {
      return NextResponse.json({
        success: false,
        error: 'INSUFFICIENT_M5_DATA',
        message: `El archivo Operacional (M5) debe contener al menos ${WARMUP_M5_REQUIRED} velas para el recorrido secuencial continuo (Warmup cuántico de 500 velas requerido por motores Hurst/DFA, Estructura y Volatilidad). Encontradas: ${operacionalCandles?.length || 0}`
      }, { status: 400 });
    }

    if (!Array.isArray(menorCandles) || menorCandles.length < WARMUP_M15_REQUIRED) {
      return NextResponse.json({
        success: false,
        error: 'INSUFFICIENT_M15_DATA',
        message: `El archivo Menor (M15) debe contener al menos ${WARMUP_M15_REQUIRED} velas válidas (Warmup requerido por MarketStructureEngineV2 y clústeres tácticos). Encontradas: ${menorCandles?.length || 0}`
      }, { status: 400 });
    }

    if (!Array.isArray(mayorCandles) || mayorCandles.length < WARMUP_H1_REQUIRED) {
      return NextResponse.json({
        success: false,
        error: 'INSUFFICIENT_H1_DATA',
        message: `El archivo Mayor (H1) debe contener al menos ${WARMUP_H1_REQUIRED} velas válidas para contexto macro. Encontradas: ${mayorCandles?.length || 0}`
      }, { status: 400 });
    }

    const resolvedPair = pair || 'EURUSD';
    const resolvedStyle = style || 'SCALPING';
    const riskConfig = await BackendCoreService.getRiskConfig();
    const capital = riskConfig?.capital || 10000;

    const defaultSettings = {
      theme: 'dark' as const,
      language: 'es' as const,
      userProfile: {
        id: 'USR-SEQUENTIAL-REPLAY',
        name: 'Operador Nexus',
        avatar: '',
        role: 'Trader Senior',
        joinedAt: new Date().toISOString(),
        experienceLevel: 'Intermedio' as const,
        timezone: 'UTC',
      },
      apiKeys: { gemini: '' },
      engine: {
        manualApprovalOverride: false,
        signalConfidenceThreshold: 0.72,
        minVolatility: 0,
        auditFrequency: 15,
        maxSimultaneousSignals: 3,
        conflictTolerance: 'STRICT' as const,
        qualityScoreMin: 40,
        conflictPenaltyMultiplier: 0.85,
        ambiguityDeltaMinimum: 10,
        maxVolatilityZ: 3.0,
        mtfContraryPenalty: 0.85,
      },
    };

    const effectiveSettings = body.settings || defaultSettings;
    const engineService = TradingEngineService.getInstance();
    const collector = Capa6ReplayCollector.getInstance();

    // 3. Definición de la ventana de iteración (Inicio a partir de 500 velas de contexto previo)
    const STYLE_TF_MAP: Record<string, { op: string; menor: string; mayor: string }> = {
      SCALPING: { op: 'M5', menor: 'M15', mayor: 'H1' },
      INTRADAY: { op: 'M15', menor: 'H1', mayor: 'H4' },
      SWING:    { op: 'H1', menor: 'H4', mayor: 'D1' },
      POSITION: { op: 'H4', menor: 'D1', mayor: 'W1' },
    };
    const TF_SECONDS: Record<string, number> = {
      M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400, W1: 604800,
    };
    const tfs = STYLE_TF_MAP[resolvedStyle] ?? STYLE_TF_MAP.SCALPING;
    const opSec = TF_SECONDS[tfs.op] ?? 300;
    const menorSec = TF_SECONDS[tfs.menor] ?? 900;
    const mayorSec = TF_SECONDS[tfs.mayor] ?? 3600;
    const filterClosedUpTo = (candles: any[], tfSec: number, opCloseTime: number): any[] =>
      candles.filter((c: any) => (c.time + tfSec) <= opCloseTime);

    const totalCandles = operacionalCandles.length;
    const horizonBars = 12;
    const endIdx = totalCandles;

    // Sincronización causal estricta (sin look-ahead): exige velas Menor y Mayor ya cerradas al cierre de Op.
    let synchronizedStartIdx = -1;
    for (let j = WARMUP_M5_REQUIRED - 1; j < endIdx; j++) {
      const opCloseTime = operacionalCandles[j].time + opSec;
      const mCount = filterClosedUpTo(menorCandles, menorSec, opCloseTime).length;
      const hCount = filterClosedUpTo(mayorCandles, mayorSec, opCloseTime).length;
      if (mCount >= WARMUP_M15_REQUIRED && hCount >= WARMUP_H1_REQUIRED) {
        synchronizedStartIdx = j;
        break;
      }
    }

    if (synchronizedStartIdx === -1 || synchronizedStartIdx >= endIdx) {
      return NextResponse.json({
        success: false,
        error: 'INSUFFICIENT_MULTI_TF_DATA',
        message: `No se encontraron suficientes velas coincidentes: se requieren al menos ${WARMUP_M5_REQUIRED} velas M5 de calentamiento, y al menos ${WARMUP_M15_REQUIRED} velas M15 y ${WARMUP_H1_REQUIRED} velas H1 coincidentes temporalmente para inicializar los motores fractales y de estructura.`
      }, { status: 400 });
    }

    const startIdx = synchronizedStartIdx;
    const candleDelayMs = Math.max(500, Math.min(10000, Number(body.candleDelayMs || 3000)));

    // Reiniciar memorias persistentes de C4/C6 entre ejecuciones manuales independientes
    EURUSD_ClusterRouter.resetOperationalTrendMemory();
    resetReversionOpportunityMemory();
    resetPullbackOpportunityMemory();
    resetReboteMemory();
    resetRupturaMemory();

    const collectedRecords: TPReplayRecord[] = [];
    let processedCandlesCount = 0;

    console.log(`[REPLAY SEQUENTIAL] Iniciando recorrido continuo desde vela M5 #${startIdx + 1} de ${endIdx} (Contexto inicial: >= 500 velas M5 | Pausa: ${candleDelayMs}ms/vela)...`);

    // 4. Bucle secuencial vela por vela (Rolling Window: 500 velas base + 1 en cada iteración)
    for (let i = startIdx; i < endIdx; i++) {
      processedCandlesCount++;
      const currentM5Candle = operacionalCandles[i];
      const currentTime = currentM5Candle.time;
      const opCloseTime = currentTime + opSec;

      // Pausa cooperativa asincrona para que el Event Loop y el disco no colapsen
      if (candleDelayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, candleDelayMs));
      }

      const m5Slice = operacionalCandles.slice(0, i + 1);
      const menorSlice = filterClosedUpTo(menorCandles, menorSec, opCloseTime);
      const mayorSlice = filterClosedUpTo(mayorCandles, mayorSec, opCloseTime);

      if (menorSlice.length < WARMUP_M15_REQUIRED || mayorSlice.length < WARMUP_H1_REQUIRED) {
        continue;
      }
      // ══════════════════════════════════════════════════════════════════════════
      // NOTA DE AISLAMIENTO OFFLINE — METADATA SPREAD PARA REPLAY SECUENCIAL:
      // Exclusivo para recorrido histórico y calibración secuencial offline
      // con MT5 desconectado. Suministra el spread promedio EURUSD (0.9 pips = 0.00009)
      // o el enviado en body para que C1 procese el bloque SPACE sin null.
      // Cero impacto en vivo: las capas reales de trading no se modifican.
      // ══════════════════════════════════════════════════════════════════════════
      const manualSpread = (typeof body.spread === 'number' && body.spread > 0)
        ? body.spread
        : 0.00009; // 0.9 pips promedio institucional EURUSD

      const enrichedSettings = {
        ...effectiveSettings,
        timeframe: tfs.op,
        datoId: `SEQ-${currentTime}`,
        spread: manualSpread,
        mtf_alignment: {
          status: 'VALID_CLOSED_BAR_CONTEXT',
          op_tf: tfs.op,
          op_time: currentTime,
          mayor_tf: tfs.mayor,
          mayor_time: mayorSlice[mayorSlice.length - 1]?.time ?? 0,
          menor_tf: tfs.menor,
          menor_time: menorSlice[menorSlice.length - 1]?.time ?? 0,
          is_synchronized: true
        },
        multiTimeframeContext: {
          operacion: { timeframe: tfs.op,    candles: m5Slice },
          menor:     { timeframe: tfs.menor, candles: menorSlice },
          mayor:     { timeframe: tfs.mayor, candles: mayorSlice }
        }
      };

      // Ejecución natural del pipeline C0 -> C5 -> Auditor Global -> Caja Negra
      try {
        engineService.evaluateSignals(
          m5Slice,
          enrichedSettings,
          {
            pair: resolvedPair,
            timeframe: 'M5',
            style: resolvedStyle,
            capital,
            dataSource: 'manual_replay',
            timestamp: currentTime
          },
          0,
          capital
        );
      } catch (evalErr) {
        console.warn(`[REPLAY] Error aislado en vela #${i} (${currentTime}):`, evalErr);
        continue;
      }

      // Extraer el estado consolidado de Capa 5 capturado por el Router
      const lastInput = EURUSD_SignalRouter.lastCapa5Input;
      if (
        !lastInput ||
        !lastInput.structure ||
        !lastInput.execution ||
        !lastInput.trend ||
        !lastInput.direction
      ) {
        continue;
      }

      // Preservar la integridad de los datos crudos (sin sustituciones artificiales {})
      const payload: Capa6InputPayload = {
        structure_state: lastInput.structure,
        execution_state: lastInput.execution,
        trend_state: lastInput.trend,
        direction_state: lastInput.direction,
        c1_payload: lastInput.c1_payload as any
      };

      // Candidato direccional para aprendizaje TP
      const side = getM5Side(payload.execution_state.kinetic_bias);
      if (side === null) {
        continue; // M5 Neutral: no genera candidato direccional de TP
      }

      const path = side === 1 ? payload.structure_state.bullish_path : payload.structure_state.bearish_path;
      if (
        !path ||
        typeof path.tp1_micro_scalp_pips !== 'number' || path.tp1_micro_scalp_pips <= 0 ||
        typeof path.tp2_standard_scalp_pips !== 'number' || path.tp2_standard_scalp_pips <= 0 ||
        typeof path.tp3_expansion_scalp_pips !== 'number' || path.tp3_expansion_scalp_pips <= 0 ||
        typeof path.sl_structural_pips !== 'number' || path.sl_structural_pips <= 0
      ) {
        continue;
      }

      // Activación real calculada con campos mandatorios íntegros
      const activation = calculateM5Activation(payload, side, CAPA6_CONFIG);
      if (activation === null) {
        continue; // Campos mandatorios ausentes en ejecución: no se puede construir vector de features
      }

      const stopPips = Math.max(payload.structure_state.min_sl_allowed_pips, path.sl_structural_pips);
      const next12Raw = operacionalCandles.slice(i + 1, i + 1 + horizonBars);

      if (next12Raw.length >= horizonBars) {
        // Horizonte completo disponible: registrar muestra etiquetada
        const next12Candles: M5TrainingCandle[] = next12Raw.map((c: any) => ({
          timestamp: c.time,
          high: c.high,
          low: c.low
        }));

        const newRecord: TPReplayRecord = {
          timestamp: currentTime,
          input: payload,
          side,
          activationM5: activation,
          entryPrice: currentM5Candle.close,
          pipSize: 0.0001,
          targetPips: {
            TP1: path.tp1_micro_scalp_pips,
            TP2: path.tp2_standard_scalp_pips,
            TP3: path.tp3_expansion_scalp_pips
          },
          stopPips,
          candles: Object.freeze(next12Candles)
        };
        collectedRecords.push(newRecord);
      } else {
        // Últimas velas sin horizonte completo: conservar como pendientes de etiqueta en el recolector
        collector.registerSnapshot(
          currentTime,
          payload,
          side,
          activation,
          currentM5Candle.close,
          0.0001,
          {
            TP1: path.tp1_micro_scalp_pips,
            TP2: path.tp2_standard_scalp_pips,
            TP3: path.tp3_expansion_scalp_pips
          },
          stopPips
        );
        for (const c of next12Raw) {
          collector.feedM5Candle({
            timestamp: c.time,
            high: c.high,
            low: c.low
          });
        }
      }
    }

    // 5. Ingesta a Caja Negra en archivos diarios (data/YYYY-MM-DD.json) por lote único
    if (collectedRecords.length > 0) {
      collector.ingestHistoricalRecords(collectedRecords);
    }

    const totalRecordsInStorage = collector.getRecordCount();

    // 6. Ejecutar calibración si se cuenta con suficientes registros acumulados
    let trainingReport = null;
    if (totalRecordsInStorage >= 400) {
      trainingReport = Capa6ModelTrainer.executeTraining();
      if (trainingReport.success) {
        Capa6ModelLoader.reload();
      }
    }

    return NextResponse.json({
      success: true,
      processedCandles: processedCandlesCount,
      newSnapshotsRecorded: collectedRecords.length,
      totalSnapshotsInBlackbox: totalRecordsInStorage,
      trainingReport,
      modelStatus: Capa6ModelLoader.isModelCalibrated() ? 'CALIBRATED' : 'UNTRAINED',
      availableDates: collector.getAvailableDates(),
      message: trainingReport?.success
        ? `✅ Recorrido secuencial completado: ${processedCandlesCount} velas procesadas, ${collectedRecords.length} snapshots nuevos. ¡Capa 6 K1 calibrada con éxito!`
        : `ℹ️ Recorrido completado: ${processedCandlesCount} velas procesadas, ${collectedRecords.length} snapshots guardados en Caja Negra. Total acumulado: ${totalRecordsInStorage}/400 requeridos para calibrar.`
    });

  } catch (error: any) {
    console.error('[REPLAY SEQUENTIAL] Error en inyección secuencial:', error);
    return NextResponse.json({
      success: false,
      error: 'EXECUTION_ERROR',
      message: error?.message || 'Error interno al procesar el recorrido secuencial.'
    }, { status: 500 });
  }
}
