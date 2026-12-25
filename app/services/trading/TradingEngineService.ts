import { Indicator, SignalHistory, Settings } from '../../types/trading';
import { MathIndicators } from './MathIndicators';
import { TradingPipeline, PipelineTelemetry } from './library/architecture/TradingPipeline';
import { TradingConfig } from './library/core/config/tradingConfig';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { randomUUID } from 'crypto';
// [REPARACIÓN TRAMPA 1] Import de Capa 0 — toda vela MT5 debe normalizarse antes de entrar al Pipeline
import { normalizeMarketData } from './library/input/MarketDataAdapter';

export interface EngineEvaluationResult {
  signal: SignalHistory | null;
  telemetry: PipelineTelemetry | null;
}

export class TradingEngineService {
  private static instance: TradingEngineService;
  
  private constructor() {}

  public static getInstance(): TradingEngineService {
    if (!TradingEngineService.instance) {
      TradingEngineService.instance = new TradingEngineService();
    }
    return TradingEngineService.instance;
  }

  public evaluateSignals(
    chartData: any[],
    settings: Settings,
    config: any,
    currentSignalsCount: number,
    capital: number = 10000
  ): EngineEvaluationResult {

    // [R5] GUARD: Si el switch está explícitamente OFF en RAM, no ejecutar matemáticas sobre capital real.
    // Lectura síncrona directa de RAM global — sin async, sin await, sin bloquear el pipeline.
    // switchState === false (no !switchState) para no bloquear si aún no inicializó (undefined = sistema arrancando).
    const switchState = (global as any).__nexus_store?.masterSwitch;
    if (switchState === false) {
      return { signal: null, telemetry: null };
    }

    if (TradingConfig.dataSource === 'mt5') {
      console.log('[MT5] REAL MODE — Live Data Active');
    }

    if (chartData.length < 30) return { signal: null, telemetry: null };

    const currentPrice = chartData[chartData.length - 1].close;
    const highs = chartData.map(d => d.high || d.close);
    const lows = chartData.map(d => d.low || d.close);
    const closes = chartData.map(d => d.close);

    // =====================================================================
    // =====================================================================
    // CONEXIÓN C0 → C1: SPREAD REAL DEL BROKER → CAE
    // bid/ask ya está en RAM (depositado por /api/mt5/market → BackendCoreService.updateMarketData)
    // Se lee directo de la RAM global — sin llamada async, sin bloquear el pipeline síncrono
    // Si no hay tick vivo aún → enrichedSettings = settings → CAE usa fallback 0.0001 intacto
    // =====================================================================
    const nexusMarketTick = (global as any).__nexus_store?.marketData?.get(config.pair);
    const realSpread = (nexusMarketTick?.bid && nexusMarketTick?.ask && nexusMarketTick.ask > nexusMarketTick.bid)
      ? nexusMarketTick.ask - nexusMarketTick.bid
      : undefined;

    // =====================================================================
    // CONEXIÓN C0 → C7: ACCOUNT_EQUITY REAL DEL BROKER → DRE V1
    // accountState actualizado cada 30s desde el EA vía /api/mt5/account-state
    // Sustituye el capital fijo del usuario por el equity real del broker
    // Sin dato del EA → usa capital configurado por el usuario (fallback seguro)
    // =====================================================================
    const accountState = AgenteVitalCapa7.getAccountStateSync();
    const realEquity = (accountState?.account_equity > 0)
      ? accountState.account_equity
      : capital; // fallback: capital configurado por el usuario en la UI

    // [TRAZABILIDAD CAUSAL] Generar pasaporte temporal inmutable
    const rootTimestamp = Date.now();
    const cycleId = randomUUID();
    const snapshotId = `SNAP-${rootTimestamp}-${chartData.length}`;

    const enrichedSettings = {
      ...settings,
      cycleContext: { cycleId, snapshotId, rootTimestamp },
      ...(realSpread !== undefined ? { spread: realSpread } : {}),
      ...(realEquity !== capital    ? { account_equity: realEquity } : {}),
    };

    // [REPARACIÓN TOTAL FRAUDE Y TRAMPAS 1 y 3 — CAPA 0 ESTRUCTURAL] 
    // Normalizar OBLIGATORIAMENTE los 3 Contextos (Operacional, Mayor y Menor)
    
    // 1. Sanear Contexto Operacional (Puerta Principal)
    const validatedChartData = normalizeMarketData(chartData, 'mt5');
    if (validatedChartData.length === 0) {
      console.warn(`[CAPA 0] ⛔ chartData Operacional rechazado por normalizeMarketData. Ciclo abortado.`);
      return { signal: null, telemetry: null };
    }

    // 2. Sanear Contextos Mayor y Menor (Cierre definitivo de la Trampa 3 / Bypass Ilegal)
    if (enrichedSettings.multiTimeframeContext) {
      // 2.1. Validar Contexto MAYOR
      if (enrichedSettings.multiTimeframeContext.mayor?.candles?.length > 0) {
        enrichedSettings.multiTimeframeContext.mayor.candles = normalizeMarketData(
          enrichedSettings.multiTimeframeContext.mayor.candles, 
          'mt5'
        );
      }
      
      // 2.2. Validar Contexto MENOR
      if (enrichedSettings.multiTimeframeContext.menor?.candles?.length > 0) {
        enrichedSettings.multiTimeframeContext.menor.candles = normalizeMarketData(
          enrichedSettings.multiTimeframeContext.menor.candles, 
          'mt5'
        );
      }
      
      // 2.3. Sincronizar Contexto Operacional
      if (enrichedSettings.multiTimeframeContext.operacion) {
        enrichedSettings.multiTimeframeContext.operacion.candles = validatedChartData;
      }
    }

    // 3. Ejecución del Pipeline: Ahora los 3 análisis usarán exclusivamente velas purificadas.
    const pipelineResult = TradingPipeline.execute(validatedChartData, enrichedSettings, capital, config.pair, config.style);
    
    if (!pipelineResult.signal || currentSignalsCount >= settings.engine.maxSimultaneousSignals) {
      return { signal: null, telemetry: pipelineResult.telemetry };
    }

    const { signal: rawSignal } = pipelineResult;

    let source: 'MATH' | 'ENSEMBLE' = 'ENSEMBLE';
    
    // Logging de estado de conexión
    if (config?.dataSource === 'mt5') {
      console.log('[MT5 LIVE — BRIDGE ACTIVE]');
    }
    // Gestión de Riesgo (Obligatorio ATR)
    let atr = MathIndicators.ATR(highs, lows, closes, 14);
    
    // Multiplicador de Pips y Distancia Mínima según el activo
    let pipMultiplier = 100000; // 1/point (point=0.00001) → EA convierte slPips*point = slDistance Forex 5 decimales correcto
    let minDistance = 0.0005; // Default Forex (5 pips)
    
    const pair = config.pair.toUpperCase();
    if (pair.includes('JPY')) {
      pipMultiplier = 100;
      minDistance = 0.05; // 5 pips JPY
    } else if (pair.includes('XAU') || pair.includes('GOLD')) {
      pipMultiplier = 100; // 1/point (point=0.01) → EA convierte slPips*point = slDistance USD correcto
      minDistance = 2.0; // 20 pips Oro
    } else if (pair.includes('BTC') || pair.includes('ETH')) {
      pipMultiplier = 100; // 1/point (point=0.01) → EA convierte slPips*point = slDistance USD correcto
      minDistance = 150.0; // Distancia amplia para cubrir Spread Crypto
    } else if (pair.includes('SP500') || pair.includes('US500') || pair.includes('DJ30') || pair.includes('NAS100')) {
      pipMultiplier = 100; // 1/point (point=0.01) → EA convierte slPips*point = slDistance USD correcto
      minDistance = 5.0; // Índices
    }

    // Extracción de distancias exactas calculadas por el Motor Matemático (Capa 7)
    const dreSlDistance = rawSignal.metadata?.stop_loss;
    const dreTpDistance = rawSignal.metadata?.take_profit;

    // Respaldo (Fallback) estricto original si Capa 7 no entregó distancia
    const baseAtrMultiplier = config.style === 'SCALPING' ? 1.5 : 2.0;
    const fallbackSlDistance = atr * baseAtrMultiplier;
    
    // Asegurar que la distancia final supere siempre la barrera del spread del activo (Inteligencia Broker)
    const slDistance = Math.max(dreSlDistance || fallbackSlDistance, minDistance);
    
    // Take Profit respetando el cálculo de Capa 7 o usando el fallback 1:1.5
    const tpDistance = Math.max(dreTpDistance || (slDistance * 1.5), minDistance * 1.5);
    
    const isBuy = rawSignal.action === 'BUY' || rawSignal.direction === 'ALCISTA';
    const tp = isBuy ? currentPrice + tpDistance : currentPrice - tpDistance;
    const sl = isBuy ? currentPrice - slDistance : currentPrice + slDistance;

    // =========================================================================
    // FRENTE 2 — tradeId DETERMINISTA (Nexus Anti-Duplicados Cuántico)
    // La misma vela del mismo par analizada N veces → siempre el mismo tradeId.
    // C7.5 rechaza en la entrada si ya existe ese ID en __nexus_store.
    // Sin imports extra — hash lineal O(n) sobre string, cero dependencias.
    // =========================================================================
    const lastCandleTime = chartData[chartData.length - 1]?.time ||
                           chartData[chartData.length - 1]?.timestamp ||
                           Date.now();
    const deterministicSeed = `${config.pair}_${isBuy ? 'BUY' : 'SELL'}_${lastCandleTime}`;
    let hashVal = 0;
    for (let i = 0; i < deterministicSeed.length; i++) {
      hashVal = ((hashVal << 5) - hashVal) + deterministicSeed.charCodeAt(i);
      hashVal |= 0;
    }
    const deterministicTradeId = `TRD-${Math.abs(hashVal).toString(36).toUpperCase()}-${String(lastCandleTime).slice(-6)}`;
    
    // Cálculos de Pips correctos para cada mercado
    const pips = Math.floor(tpDistance * pipMultiplier);
    const slPips = Math.floor(slDistance * pipMultiplier);
    const tpPips = Math.floor(tpDistance * pipMultiplier);

    // --- EXPORTACIÓN DE RIESGO DE CAPITAL (MT5 NATIVE VOLUMETRIC CALC) ---
    // [C0→C8] riskAmount calculado sobre equity real del broker, no capital fijo de la UI
    // realEquity ya está disponible en este scope (calculado arriba desde accountState)
    const riskPercentage = (settings as any)?.risk_per_trade || 0.01; 
    const riskAmount = realEquity * riskPercentage;

    const signal: any = {
      id: `sig_${crypto.randomUUID()}`,
      tradeId: deterministicTradeId,   // ← ID determinista para detección de duplicados en C7.5
      timestamp: new Date().toISOString(),
      pair: config.pair,
      timeframe: config.timeframe,
      action: isBuy ? 'BUY' : 'SELL',
      entry: currentPrice,
      tp,
      sl,
      slPips,
      tpPips,
      riskAmount: riskAmount,
      pips,
      confidence: rawSignal.confidence,
      source,
      status: 'ACTIVE',
      pipsTarget: pips,
      mathModelId: 'math_fusion_engine',
      synergyScore: rawSignal.metadata?.risk_score ? (1 - rawSignal.metadata.risk_score) * 100 : 95,
      auditResult: 'PENDING',
      // [C7→C8] Metadata volumétrica requerida por QuantumExecutionEA (lotSize > 0 gate, línea 859)
      lotSize:               rawSignal.lotSize               ?? 0,
      leverage:              rawSignal.leverage              ?? 0,
      allowedAdjustmentPips: rawSignal.allowedAdjustmentPips ?? 0,
      expirationSeconds:     rawSignal.expirationSeconds     ?? 30,
      hardLimits:            rawSignal.hardLimits            ?? null,
      metadata: {
        ...rawSignal.metadata,
        riskAmount: riskAmount,
        tradeId: deterministicTradeId   // ← disponible para C8 y Archivista
      }
    };

    return { signal, telemetry: pipelineResult.telemetry };
  }
}
