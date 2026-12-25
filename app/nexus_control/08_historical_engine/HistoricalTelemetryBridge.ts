// ============================================================================
// NQCL-8 — HISTORICAL TELEMETRY BRIDGE — OPERATIVO
// ============================================================================
// Convierte velas OHLCV históricas en TelemetryCycle[] sintéticos y los
// inyecta en TelemetryEngine para que WFO, RegimeDetector y MetaOrchestrator
// operen con datos reales desde el ciclo 1 del servidor.
//
// REGLAS DE SEGURIDAD:
//  - sfe.signal = 'none'       → no genera señales de trading falsas
//  - dre.should_trade = false  → no activa trades con datos históricos
//  - modelConfidences = {}     → no contamina pesos del WFO con datos sintéticos
//  - Solo se sintetiza si TelemetryEngine tiene < MIN_REAL_CYCLES ciclos reales
//
// ACTIVACIÓN: Fase 8 — OPERATIVO
// ============================================================================

import { TelemetryEngine, TelemetryCycle } from '../05_telemetry/TelemetryEngine';
import { HistoricalDataStore, OHLCVCandle } from './HistoricalDataStore';

// Timeframes que el NQCL puede consumir
const SUPPORTED_TIMEFRAMES = ['M15', 'H1'];
const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

// Umbral: si ya hay datos reales suficientes, no sintetizar
const MIN_REAL_CYCLES = 200;

// Ventana para calcular estadísticas de volatilidad
const VOL_WINDOW = 20;

export interface BridgeStatus {
  isActive:           boolean;
  lastSynthesizedAt:  number | null;
  synthesizedByMarket: Record<string, number>;
  availableInStore:   Record<string, { candles: number; lastTime: number }>;
}

const g = global as any;
if (!g.__nqcl8_bridge_status) {
  g.__nqcl8_bridge_status = {
    lastSynthesizedAt: null,
    synthesizedByMarket: {} as Record<string, number>,
  };
}

export class HistoricalTelemetryBridge {

  // ── Sintetizar un mercado específico ──────────────────────────────────────
  public static synthesize(market: string, timeframe = 'M15'): number {
    try {
      // 1. Verificar si ya hay ciclos reales suficientes para este mercado
      const realCycles = TelemetryEngine.getHistory(market, MIN_REAL_CYCLES + 1).length;
      if (realCycles >= MIN_REAL_CYCLES) {
        console.log(`[NQCL-8][${market}] ${realCycles} ciclos reales — síntesis no necesaria`);
        return 0;
      }

      // 2. Cargar velas históricas del disco
      const candles = HistoricalDataStore.load(market, timeframe);
      if (candles.length < 30) {
        console.warn(`[NQCL-8][${market}] Sin datos históricos (${candles.length} velas) — NQCL seguirá esperando ciclos reales`);
        return 0;
      }

      // 3. Convertir velas → ciclos sintéticos
      const synthetic = HistoricalTelemetryBridge._candlesToCycles(market, timeframe, candles);

      // 4. Inyectar en TelemetryEngine (usa el método interno record)
      let injected = 0;
      for (const cycle of synthetic) {
        try {
          // Inyectar directamente en el array global (igual que TelemetryEngine.record)
          const history: TelemetryCycle[] = g.__nqcl_telemetry_history ?? [];
          if (history.length >= 10000) history.shift();
          history.push(cycle);
          if (!g.__nqcl_telemetry_history) g.__nqcl_telemetry_history = history;
          g.__nqcl_telemetry_total = (g.__nqcl_telemetry_total ?? 0) + 1;
          injected++;
        } catch { /* silencio */ }
      }

      g.__nqcl8_bridge_status.synthesizedByMarket[market] = injected;
      g.__nqcl8_bridge_status.lastSynthesizedAt = Date.now();

      console.log(`[NQCL-8][${market}] ✅ ${injected} ciclos sintéticos inyectados desde ${candles.length} velas ${timeframe}`);
      return injected;

    } catch (err) {
      console.error(`[NQCL-8][${market}] Error en síntesis:`, err);
      return 0;
    }
  }

  // ── Sintetizar todos los mercados ─────────────────────────────────────────
  public static synthesizeAll(): Record<string, number> {
    const results: Record<string, number> = {};
    for (const market of MARKETS) {
      // Intentar con M15 primero, luego H1 como fallback
      let injected = HistoricalTelemetryBridge.synthesize(market, 'M15');
      if (injected === 0) {
        injected = HistoricalTelemetryBridge.synthesize(market, 'H1');
      }
      results[market] = injected;
    }
    return results;
  }

  // ── Estado del puente ─────────────────────────────────────────────────────
  public static getStatus(): BridgeStatus {
    return {
      isActive:            true,
      lastSynthesizedAt:   g.__nqcl8_bridge_status.lastSynthesizedAt,
      synthesizedByMarket: { ...g.__nqcl8_bridge_status.synthesizedByMarket },
      availableInStore:    HistoricalDataStore.getAvailable(),
    };
  }

  // ── Convertir velas OHLCV a TelemetryCycles sintéticos ───────────────────
  private static _candlesToCycles(
    market:    string,
    timeframe: string,
    candles:   OHLCVCandle[]
  ): TelemetryCycle[] {
    const cycles: TelemetryCycle[] = [];

    // Calcular ATR rolling para régimen de volatilidad
    const atrs = candles.map((c, i) => {
      if (i === 0) return c.high - c.low;
      const prev = candles[i - 1];
      return Math.max(
        c.high - c.low,
        Math.abs(c.high - prev.close),
        Math.abs(c.low  - prev.close)
      );
    });

    for (let i = VOL_WINDOW; i < candles.length; i++) {
      const c = candles[i];
      const windowAtrs = atrs.slice(i - VOL_WINDOW, i);
      const avgAtr     = windowAtrs.reduce((s, v) => s + v, 0) / windowAtrs.length;
      const currentAtr = atrs[i];

      // Z-score de volatilidad
      const stdAtr = Math.sqrt(
        windowAtrs.reduce((s, v) => s + Math.pow(v - avgAtr, 2), 0) / windowAtrs.length
      );
      const volatility_z = stdAtr > 0 ? (currentAtr - avgAtr) / stdAtr : 0;

      // Régimen de volatilidad
      const volatility_regime =
        volatility_z > 1.5  ? 'HIGH_VOL'    :
        volatility_z < -1.0 ? 'LOW_VOL'     :
                              'NORMAL_VOL';

      // Régimen de mercado (heurística simple por slope de 5 velas)
      const slope = i >= 5 ? (c.close - candles[i - 5].close) / candles[i - 5].close : 0;
      const market_regime = Math.abs(slope) > 0.003 ? 'TRENDING' : 'RANGING';

      // RRR sintético neutro
      const atrPoints = currentAtr;
      const sl = atrPoints * 1.5;
      const tp = atrPoints * 2.0;
      const rrr = sl > 0 ? tp / sl : 1.5;

      const cycle: TelemetryCycle = {
        cycleId:   `SYNTH-${market}-${c.time}-${Math.random().toString(36).slice(2, 6)}`,
        market:    market,
        style:     'HISTORICAL',
        timestamp: c.time * 1000,  // convertir segundos → ms
        latency:   0,

        cae: {
          volatility_z:      Math.round(volatility_z * 1000) / 1000,
          volatility_regime,
          market_regime,
          noise_factor:      Math.min(1, Math.abs(volatility_z) / 3),
          hurst_exponent:    0.5,   // neutro — sin datos suficientes para calcular
          adaptive_factor:   1.0,
        },

        sfe: {
          signal:      'none',  // ← CRÍTICO: nunca genera señal falsa
          probability: 0.65,    // neutro
          strength:    0.5,
          epsilon:     0,
          uncertainty: 0.5,
        },

        dre: {
          should_trade:     false,  // ← CRÍTICO: nunca activa trade falso
          quality_score:    20,
          lot_size:         0,
          reason:           'HISTORICAL_SYNTHETIC',
          risk_score:       0,
          final_confidence: 0.65,
          stop_loss:        sl,
          take_profit:      tp,
          rrr:              Math.round(rrr * 100) / 100,
        },

        modelConfidences:     {},  // ← CRÍTICO: vacío para no contaminar pesos WFO

        multiTemporalSummary: {
          mayorTrend:     slope > 0 ? 'ALCISTA' : slope < 0 ? 'BAJISTA' : 'NEUTRAL',
          mayorStrength:  Math.min(1, Math.abs(slope) * 100),
          menorAlignment: 0.5,
          opSignal:       'NONE',
          failureProb:    volatility_z > 1 ? 0.6 : 0.35,
          exhaustionRisk: volatility_z > 2 ? 0.7 : 0.3,
        },
      };

      cycles.push(cycle);
    }

    return cycles;
  }
}
