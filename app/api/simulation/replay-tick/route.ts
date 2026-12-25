import { NextRequest, NextResponse } from 'next/server';
import { TradingEngineService } from '@/app/services/trading/TradingEngineService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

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
    const { operacionalCandles, menorCandles, mayorCandles, pair, style, tickId } = body;

    // 2. Validación de presencia de datos (Estándar Cuántico: 600 M5, 600 M15, 600 H1 de calentamiento)
    if (!Array.isArray(operacionalCandles) || operacionalCandles.length < 600) {
      return NextResponse.json({
        success: false,
        error: 'INVALID_OPERACIONAL_DATA',
        message: 'El archivo Operacional (M5) debe contener al menos 600 velas válidas de calentamiento.'
      }, { status: 400 });
    }

    if (!Array.isArray(menorCandles) || menorCandles.length < 600) {
      return NextResponse.json({
        success: false,
        error: 'INVALID_MENOR_DATA',
        message: 'El archivo Menor (M15) debe contener al menos 600 velas válidas para alimentar los clústeres tácticos.'
      }, { status: 400 });
    }

    if (!Array.isArray(mayorCandles) || mayorCandles.length < 600) {
      return NextResponse.json({
        success: false,
        error: 'INVALID_MAYOR_DATA',
        message: 'El archivo Mayor (H1) debe contener al menos 600 velas válidas para contexto macro.'
      }, { status: 400 });
    }

    // 3. Obtener configuración base de settings y riesgo
    const riskConfig = await BackendCoreService.getRiskConfig();
    const capital = riskConfig?.capital || 10000;
    const resolvedPair = pair || 'EURUSD';
    const resolvedStyle = style || 'SCALPING';
    const resolvedTickId = tickId || `MANUAL-${Date.now()}`;

    const defaultSettings = {
      theme: 'dark' as const,
      language: 'es' as const,
      userProfile: {
        id: 'USR-REPLAY',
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

    // 4. Construir estructura enrichedSettings idéntica a MotorController.ts
    // ══════════════════════════════════════════════════════════════════════════
    // NOTA DE AISLAMIENTO OFFLINE — METADATA SPREAD PARA SIMULACIÓN MANUAL:
    // Este valor de spread es EXCLUSIVAMENTE para pruebas manuales desacopladas
    // cuando MT5 / EA está desconectado. En vivo, el spread viaja desde el broker
    // vía RAM (__nexus_store.marketData). Como C1 tiene prohibido falsificar
    // datos y emite null si no recibe número, aquí se provee el spread promedio
    // de EURUSD (0.9 pips = 0.00009) o el enviado en el body, ÚNICAMENTE para
    // que la prueba manual pueda evaluar el bloque SPACE sin alterar capas reales.
    // ══════════════════════════════════════════════════════════════════════════
    const manualSpread = (typeof body.spread === 'number' && body.spread > 0)
      ? body.spread
      : 0.00009; // 0.9 pips promedio institucional EURUSD

    const enrichedSettings = {
      ...effectiveSettings,
      timeframe: 'M5',
      datoId: resolvedTickId,
      spread: manualSpread,
      mtf_alignment: {
        status: 'VALID_CLOSED_BAR_CONTEXT',
        op_tf: 'M5',
        op_time: operacionalCandles[operacionalCandles.length - 1]?.time ?? 0,
        mayor_tf: 'H1',
        mayor_time: mayorCandles[mayorCandles.length - 1]?.time ?? 0,
        menor_tf: 'M15',
        menor_time: menorCandles[menorCandles.length - 1]?.time ?? 0,
        is_synchronized: true
      },
      multiTimeframeContext: {
        operacion: { timeframe: 'M5',  candles: operacionalCandles },
        menor:     { timeframe: 'M15', candles: menorCandles },
        mayor:     { timeframe: 'H1',  candles: mayorCandles }
      }
    };

    // 5. Inyección a Capa 0 natural mediante TradingEngineService
    const engineService = TradingEngineService.getInstance();
    const evaluation = engineService.evaluateSignals(
      operacionalCandles,
      enrichedSettings,
      {
        pair: resolvedPair,
        timeframe: 'M5',
        style: resolvedStyle,
        capital,
        dataSource: 'manual_replay',
        timestamp: Date.now()
      },
      0,
      capital
    );

    return NextResponse.json({
      success: true,
      tickId: resolvedTickId,
      signal: evaluation.signal,
      telemetry: evaluation.telemetry,
      message: evaluation.signal
        ? `✅ Señal generada exitosamente: ${evaluation.signal.action} en ${resolvedPair}`
        : '⛔ Tick procesado completo por todas las capas. Señal rechazada según reglas de C6.'
    });

  } catch (error: any) {
    console.error('[REPLAY TICK] Error en inyección manual:', error);
    return NextResponse.json({
      success: false,
      error: 'EXECUTION_ERROR',
      message: error?.message || 'Error interno al procesar el tick manual.'
    }, { status: 500 });
  }
}
