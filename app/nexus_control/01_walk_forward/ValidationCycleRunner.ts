// ============================================================================
// NQCL-1 — VALIDATION CYCLE RUNNER — OPERATIVO
// ============================================================================
// 3 ciclos rolling por mercado. Pesos actualizados solo si 2/3 pasan.
// ACTIVACIÓN: Fase 3 — OPERATIVO
// ============================================================================

import { WalkForwardEngine, WFOCycleConfig, WFOCycleResult } from './WalkForwardEngine';
import { TelemetryEngine }                                   from '../05_telemetry/TelemetryEngine';

export interface ValidationResult {
  market:         string;
  totalCycles:    number;
  passedCycles:   number;
  failedCycles:   number;
  avgSharpe:      number;
  avgWinRate:     number;
  weightsUpdated: boolean;
  cycleDetails:   WFOCycleResult[];
  lastRun:        number;
}

const MARKET_CONFIGS: Record<string, Omit<WFOCycleConfig, 'market'>> = {
  XAUUSD: { trainWindowSize: 300, validateSize: 100, forwardSize: 50, minWinRate: 0.52, minSharpe: 0.80 },
  EURUSD: { trainWindowSize: 250, validateSize: 80,  forwardSize: 40, minWinRate: 0.54, minSharpe: 0.85 },
  BTCUSD: { trainWindowSize: 200, validateSize: 60,  forwardSize: 30, minWinRate: 0.50, minSharpe: 0.70 },
  GBPUSD: { trainWindowSize: 250, validateSize: 80,  forwardSize: 40, minWinRate: 0.52, minSharpe: 0.80 },
  SP500:  { trainWindowSize: 200, validateSize: 60,  forwardSize: 30, minWinRate: 0.52, minSharpe: 0.75 },
};

const N_CYCLES = 3;

export class ValidationCycleRunner {

  public static async runForMarket(market: string): Promise<ValidationResult> {
    const cfg = MARKET_CONFIGS[market.toUpperCase()];
    if (!cfg) return ValidationCycleRunner._empty(market);

    const minRequired = cfg.trainWindowSize + cfg.validateSize + cfg.forwardSize;
    const available   = TelemetryEngine.getHistory(market, 700).length;

    // [FASE 2] Log de diagnostico — visibilidad del estado de acumulacion de telemetria
    console.log(`[NQCL-1][${market}] Historial disponible: ${available}/${minRequired} ciclos requeridos para WFO`);
    if (available < minRequired) {
      console.warn(`[NQCL-1][${market}] Datos insuficientes — WFO omitido. Faltan ${minRequired - available} ciclos de telemetria.`);
      return ValidationCycleRunner._empty(market);
    }

    const cycleResults: WFOCycleResult[] = [];

    for (let i = 0; i < N_CYCLES; i++) {
      const cycleCfg: WFOCycleConfig = { ...cfg, market,
        trainWindowSize: Math.max(50, cfg.trainWindowSize - i * 30),
      };
      const result = await WalkForwardEngine.runCycle(cycleCfg);
      cycleResults.push(result);
      console.log(`[NQCL-1][${market}] Ciclo ${i+1}/${N_CYCLES}: ${result.reason}`);
      await new Promise(r => setImmediate(r));
    }

    const passed    = cycleResults.filter(r => r.weightsAccepted);
    const avgSharpe = passed.length > 0 ? passed.reduce((s,r) => s + r.sharpeRatio, 0) / passed.length : 0;
    const avgWR     = passed.length > 0 ? passed.reduce((s,r) => s + r.forwardWinRate, 0) / passed.length : 0;
    const updated   = passed.length >= Math.ceil(N_CYCLES * 0.67);

    if (updated) console.log(`[NQCL-1][${market}] ✅ ${passed.length}/${N_CYCLES} OK — pesos actualizados`);
    else         console.log(`[NQCL-1][${market}] ⚠️ ${passed.length}/${N_CYCLES} OK — pesos NO actualizados`);

    return {
      market, totalCycles: N_CYCLES,
      passedCycles: passed.length, failedCycles: N_CYCLES - passed.length,
      avgSharpe: Math.round(avgSharpe * 1000) / 1000,
      avgWinRate: Math.round(avgWR * 10000) / 10000,
      weightsUpdated: updated, cycleDetails: cycleResults, lastRun: Date.now(),
    };
  }

  public static async runAllMarkets(): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    for (const market of Object.keys(MARKET_CONFIGS)) {
      results.push(await ValidationCycleRunner.runForMarket(market));
      await new Promise(r => setImmediate(r));
    }
    return results;
  }

  private static _empty(market: string): ValidationResult {
    return { market, totalCycles: 0, passedCycles: 0, failedCycles: 0,
             avgSharpe: 0, avgWinRate: 0, weightsUpdated: false, cycleDetails: [], lastRun: Date.now() };
  }
}
