// ============================================================================
// NQCL-1 — WALK FORWARD ENGINE — OPERATIVO
// ============================================================================
// Motor de ciclos Walk-Forward institucional.
// Divide historial de Telemetría en: TRAIN → VALIDATE → FORWARD
// Calcula WinRate + Sharpe → Decide si actualizar ModelWeightStore
// Completamente OFFLINE — no interfiere con el pipeline activo.
// ACTIVACIÓN: Fase 3 — OPERATIVO
// ============================================================================

import { ModelWeightStore, WFODataSnapshot } from './ModelWeightStore';
import { TelemetryEngine, TelemetryCycle }   from '../05_telemetry/TelemetryEngine';
// [FASE 2] Worker Pool — cálculos WFO en hilo matemático separado
import { WorkerPoolManager } from '@/app/sistema_administracion/workers/WorkerPoolManager';


export interface WFOCycleConfig {
  market:          string;
  trainWindowSize: number;
  validateSize:    number;
  forwardSize:     number;
  minWinRate:      number;
  minSharpe:       number;
}

export interface WFOWindowMetrics {
  winRate:       number;
  avgRRR:        number;
  sharpe:        number;
  sortino:       number;
  sampleSize:    number;
  approvedCount: number;
}

export interface WFOCycleResult {
  market:           string;
  cycleId:          string;
  trainMetrics:     WFOWindowMetrics;
  validateMetrics:  WFOWindowMetrics;
  forwardMetrics:   WFOWindowMetrics;
  trainWinRate:     number;  // alias para compatibilidad
  validateWinRate:  number;
  forwardWinRate:   number;
  sharpeRatio:      number;
  weightsAccepted:  boolean;
  reason:           string;
  executedAt:       number;
}

// Pesos hardcoded de C4 por cluster (los que WFO puede mejorar)
const C4_CLUSTER_MODELS: Record<string, Record<string, string[]>> = {
  MAYOR: {
    MACRO_TREND:      ['math_basic_trend_base_v2', 'math_kalman_trend_v2', 'math_hurst_memory', 'math_hmm_regime_v2'],
    MACRO_STRUCTURE:  ['math_basic_market_structure_v2', 'math_basic_sr_v2', 'math_basic_liquidity_map_v1'],
    MACRO_LIQUIDITY:  ['math_basic_vwap_v1', 'math_basic_orderflow_v1', 'math_basic_liquidity_volume_v2'],
    MACRO_VOLATILITY: ['math_basic_bollinger_v1', 'math_basic_volatility_base_v2', 'math_garch_volatility', 'math_var_cvar_risk'],
  },
  MENOR: {
    MICRO_MOMENTUM: ['math_basic_rsi_v2', 'math_basic_macd_v1', 'math_basic_momentum_v1'],
    MICRO_PATTERN:  ['math_basic_candlestick_v1', 'math_basic_pattern_v1'],
    MICRO_PRICE:    ['math_basic_price_action_v1', 'math_basic_pivot_v1'],
  },
  OPERACION: {
    OPE_ENTRY:    ['math_basic_entry_timing_v1', 'math_basic_breakout_v1'],
    OPE_FILTER:   ['math_basic_noise_filter_v1', 'math_basic_spread_v1'],
  },
};

export class WalkForwardEngine {

  // ── OPERATIVO — Ciclo WFO completo ────────────────────────────────────────
  // [FASE 2] Intenta primero el math_worker (no bloquea el event loop).
  // Si el worker no está disponible → fallback al cálculo síncrono original.
  public static async runCycle(config: WFOCycleConfig): Promise<WFOCycleResult> {
    const cycleId     = `WFO-${config.market}-${Date.now()}`;
    const minRequired = config.trainWindowSize + config.validateSize + config.forwardSize;

    // 1. Recopilar historial de Telemetría (siempre en hilo principal — es RAM pura)
    const history = TelemetryEngine.getHistory(config.market, Math.max(minRequired + 100, 600));

    if (history.length < minRequired) {
      return WalkForwardEngine._insufficientData(config, cycleId,
        `Datos insuficientes: ${history.length}/${minRequired} ciclos`);
    }

    // ── INTENTO VÍA MATH_WORKER ───────────────────────────────────────────
    try {
      const workerResponse = await WorkerPoolManager.math({
        type: 'WFO_CYCLE',
        payload: {
          config: {
            trainWindowSize: config.trainWindowSize,
            validateSize:    config.validateSize,
            forwardSize:     config.forwardSize,
            minWinRate:      config.minWinRate,
            minSharpe:       config.minSharpe,
          },
          history,                     // Serializable — TelemetryCycle[]
          clusterModels: C4_CLUSTER_MODELS,
        },
      });

      if (workerResponse.success && workerResponse.result) {
        const r = workerResponse.result;

        if (!r.accepted || !r.metrics || !r.weights) {
          return WalkForwardEngine._rejected(
            config, cycleId,
            r.metrics?.trainMetrics   ?? WalkForwardEngine._emptyMetrics(),
            r.metrics?.validateMetrics ?? WalkForwardEngine._emptyMetrics(),
            r.metrics?.forwardMetrics  ?? WalkForwardEngine._emptyMetrics(),
            r.reason || 'RECHAZADO por math_worker'
          );
        }

        // Aplicar pesos calculados en el worker → ModelWeightStore (RAM + io_worker)
        for (const cluster of ['MAYOR', 'MENOR', 'OPERACION'] as const) {
          if (r.weights[cluster] && Object.keys(r.weights[cluster]).length > 0) {
            ModelWeightStore.setWeights(config.market, cluster, r.weights[cluster]);
          }
        }

        const { trainMetrics, validateMetrics, forwardMetrics } = r.metrics;
        console.log(`[NQCL-1] ✅ [MATH_WORKER] WFO ciclo completado para ${config.market}: ${r.reason}`);
        return {
          market: config.market, cycleId,
          trainMetrics, validateMetrics, forwardMetrics,
          trainWinRate:    trainMetrics.winRate,
          validateWinRate: validateMetrics.winRate,
          forwardWinRate:  forwardMetrics.winRate,
          sharpeRatio:     forwardMetrics.sharpe,
          weightsAccepted: true,
          reason:          r.reason,
          executedAt:      Date.now(),
        };
      }
    } catch (workerErr: any) {
      // Worker no disponible — usar fallback síncrono
      console.warn(`[NQCL-1] math_worker no disponible, usando cálculo síncrono: ${workerErr?.message}`);
    }

    // ── FALLBACK SÍNCRONO (original intacto) ──────────────────────────────
    // 2. Dividir en ventanas cronológicas
    const forward_set  = history.slice(-config.forwardSize);
    const validate_set = history.slice(-(config.forwardSize + config.validateSize), -config.forwardSize);
    const train_raw    = history.slice(0, history.length - config.forwardSize - config.validateSize);
    const train_set    = train_raw.slice(-config.trainWindowSize);

    // 3. Calcular métricas por ventana
    const trainMetrics    = WalkForwardEngine._calcMetrics(train_set);
    const validateMetrics = WalkForwardEngine._calcMetrics(validate_set);
    const forwardMetrics  = WalkForwardEngine._calcMetrics(forward_set);

    // 4. Validar consistencia anti-sobreajuste
    const trainVsValidate = Math.abs(trainMetrics.winRate - validateMetrics.winRate);

    if (trainMetrics.winRate > 0 && trainVsValidate > 0.15) {
      return WalkForwardEngine._rejected(config, cycleId, trainMetrics, validateMetrics, forwardMetrics,
        `OVERFITTING_DETECTED: train=${(trainMetrics.winRate*100).toFixed(1)}% vs validate=${(validateMetrics.winRate*100).toFixed(1)}% (diferencia=${(trainVsValidate*100).toFixed(1)}% > 15%)`);
    }

    // 5. Verificar métricas mínimas en forward
    if (forwardMetrics.winRate < config.minWinRate) {
      return WalkForwardEngine._rejected(config, cycleId, trainMetrics, validateMetrics, forwardMetrics,
        `WIN_RATE_INSUFICIENTE: forward=${(forwardMetrics.winRate*100).toFixed(1)}% < mínimo ${(config.minWinRate*100).toFixed(1)}%`);
    }
    if (forwardMetrics.sharpe < config.minSharpe) {
      return WalkForwardEngine._rejected(config, cycleId, trainMetrics, validateMetrics, forwardMetrics,
        `SHARPE_INSUFICIENTE: forward=${forwardMetrics.sharpe.toFixed(2)} < mínimo ${config.minSharpe}`);
    }
    if (forwardMetrics.sampleSize < 10) {
      return WalkForwardEngine._rejected(config, cycleId, trainMetrics, validateMetrics, forwardMetrics,
        `MUESTRA_INSUFICIENTE: ${forwardMetrics.sampleSize} señales aprobadas en forward`);
    }

    // 6. Calcular y escribir pesos óptimos
    WalkForwardEngine._updateWeights(config.market, train_set);

    const reason = `ACEPTADO: WR=${(forwardMetrics.winRate*100).toFixed(1)}% | Sharpe=${forwardMetrics.sharpe.toFixed(2)} | n=${forwardMetrics.approvedCount}`;
    return {
      market: config.market, cycleId,
      trainMetrics, validateMetrics, forwardMetrics,
      trainWinRate:    trainMetrics.winRate,
      validateWinRate: validateMetrics.winRate,
      forwardWinRate:  forwardMetrics.winRate,
      sharpeRatio:     forwardMetrics.sharpe,
      weightsAccepted: true,
      reason,
      executedAt: Date.now(),
    };
  }

  // ── Calcular métricas de una ventana de Telemetría ────────────────────────
  private static _calcMetrics(cycles: TelemetryCycle[]): WFOWindowMetrics {
    const approved = cycles.filter(c => c.dre?.should_trade === true);
    if (approved.length === 0) {
      return { winRate: 0, avgRRR: 0, sharpe: 0, sortino: 0, sampleSize: 0, approvedCount: 0 };
    }

    const rrrs    = approved.map(c => c.dre?.rrr ?? 1.0);
    const probs   = approved.map(c => c.sfe?.probability ?? 0.5);
    const avgRRR  = rrrs.reduce((s, v) => s + v, 0) / rrrs.length;
    const avgProb = probs.reduce((s, v) => s + v, 0) / probs.length;

    // WinRate: aprobadas con alta calidad (rrr≥1.2 Y prob≥0.65)
    const highQuality = approved.filter(c => (c.dre?.rrr ?? 0) >= 1.2 && (c.sfe?.probability ?? 0) >= 0.65);
    const winRate     = highQuality.length / approved.length;

    // Returns simulados: E[R] = p × RRR - (1-p)
    const returns = probs.map((p, i) => p * rrrs[i] - (1 - p));
    const avgReturn = returns.reduce((s, v) => s + v, 0) / returns.length;
    const stdDev    = Math.sqrt(returns.reduce((s, v) => s + Math.pow(v - avgReturn, 2), 0) / returns.length);

    // Sharpe (Rf = 0 en intraday)
    const sharpe = stdDev > 0 ? avgReturn / stdDev : 0;

    // Sortino (solo desviación negativa)
    const negReturns = returns.filter(r => r < 0);
    const stdNeg     = negReturns.length > 0
      ? Math.sqrt(negReturns.reduce((s, v) => s + v * v, 0) / negReturns.length)
      : stdDev;
    const sortino = stdNeg > 0 ? avgReturn / stdNeg : 0;

    return {
      winRate:       Math.round(winRate * 10000) / 10000,
      avgRRR:        Math.round(avgRRR * 1000) / 1000,
      sharpe:        Math.round(sharpe * 1000) / 1000,
      sortino:       Math.round(sortino * 1000) / 1000,
      sampleSize:    cycles.length,
      approvedCount: approved.length,
    };
  }

  // ── Calcular pesos óptimos por rendimiento histórico ─────────────────────
  private static _updateWeights(market: string, trainCycles: TelemetryCycle[]): void {
    try {
      for (const cluster of ['MAYOR', 'MENOR', 'OPERACION'] as const) {
        const clusterGroups = C4_CLUSTER_MODELS[cluster] ?? {};
        const allModelIds   = Object.values(clusterGroups).flat();
        if (allModelIds.length === 0) continue;

        // Calcular rendimiento de cada modelo como media de confidence × prob de señal
        const modelPerf: Record<string, number> = {};
        for (const modelId of allModelIds) {
          const confs = trainCycles
            .map(c => c.modelConfidences?.[modelId] ?? -1)
            .filter(v => v >= 0);
          if (confs.length === 0) { modelPerf[modelId] = 0.01; continue; }
          const avgConf = confs.reduce((s, v) => s + v, 0) / confs.length;
          const sfePart = trainCycles
            .map(c => c.sfe?.probability ?? 0.5)
            .reduce((s, v) => s + v, 0) / trainCycles.length;
          modelPerf[modelId] = avgConf * sfePart;
        }

        // Normalizar → pesos que sumen 1.0
        const total = Object.values(modelPerf).reduce((s, v) => s + v, 0);
        const normalizedWeights: Record<string, number> = {};
        for (const id of allModelIds) {
          normalizedWeights[id] = total > 0 ? modelPerf[id] / total : 1 / allModelIds.length;
        }

        ModelWeightStore.setWeights(market, cluster, normalizedWeights);
      }
    } catch (err) {
      console.error(`[NQCL-1] Error actualizando pesos para ${market}:`, err);
    }
  }

  // ── Helpers de retorno rápido ─────────────────────────────────────────────
  private static _insufficientData(cfg: WFOCycleConfig, id: string, reason: string): WFOCycleResult {
    const empty: WFOWindowMetrics = { winRate: 0, avgRRR: 0, sharpe: 0, sortino: 0, sampleSize: 0, approvedCount: 0 };
    return { market: cfg.market, cycleId: id, trainMetrics: empty, validateMetrics: empty,
             forwardMetrics: empty, trainWinRate: 0, validateWinRate: 0, forwardWinRate: 0,
             sharpeRatio: 0, weightsAccepted: false, reason, executedAt: Date.now() };
  }

  // Retorna un WFOWindowMetrics vacío — usado por el path del math_worker
  private static _emptyMetrics(): WFOWindowMetrics {
    return { winRate: 0, avgRRR: 0, sharpe: 0, sortino: 0, sampleSize: 0, approvedCount: 0 };
  }

  private static _rejected(cfg: WFOCycleConfig, id: string,
    t: WFOWindowMetrics, v: WFOWindowMetrics, f: WFOWindowMetrics, reason: string): WFOCycleResult {
    return { market: cfg.market, cycleId: id, trainMetrics: t, validateMetrics: v,
             forwardMetrics: f, trainWinRate: t.winRate, validateWinRate: v.winRate,
             forwardWinRate: f.winRate, sharpeRatio: f.sharpe, weightsAccepted: false, reason, executedAt: Date.now() };
  }

  // ── Recolectar snapshot de datos disponibles ──────────────────────────────
  public static collectSnapshot(market: string, timeframe = 'M15'): WFODataSnapshot {
    const candles      = (global as any).__nexus_ohlcv_store?.get?.(`${market}:${timeframe}`) ?? [];
    const audits       = (global as any).__nexus_store?.audits ?? [];
    const closedTrades = audits.filter((a: any) => a.pair === market || a.symbol === market);
    return { market, timeframe, candles, closedTrades, capturedAt: Date.now() };
  }

  public static hasEnoughData(market: string, minCandles = 450): boolean {
    const telCount = TelemetryEngine.getHistory(market, 500).length;
    if (telCount >= 450) return true;
    const snapshot = WalkForwardEngine.collectSnapshot(market);
    return snapshot.candles.length >= minCandles;
  }
}
