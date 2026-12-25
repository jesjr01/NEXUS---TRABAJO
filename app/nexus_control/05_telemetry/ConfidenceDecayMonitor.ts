// ============================================================================
// NQCL-5 — CONFIDENCE DECAY MONITOR — OPERATIVO
// ============================================================================
// Detecta degradación gradual de la confianza del pipeline.
// Usa EMA-20 vs EMA-100 (dual exponential moving average).
// DecayRate = (EMA100 - EMA20) / EMA100 * 100
// ACTIVACIÓN: Fase 1
// ============================================================================

import { TelemetryEngine } from './TelemetryEngine';

export interface DecayReport {
  market:        string;
  decayDetected: boolean;
  severity:      'CRITICAL' | 'WARNING' | 'NORMAL';
  ema20:         number;
  ema100:        number;
  decayRate:     number;
  dimension:     'SFE_PROBABILITY' | 'DRE_APPROVAL' | 'NONE';
  detail:        string;
  detectedAt:    number;
}

export class ConfidenceDecayMonitor {
  private static readonly MIN_SAMPLES    = 30;
  private static readonly DECAY_WARNING  = 15; // %
  private static readonly DECAY_CRITICAL = 25; // %
  private static readonly EMA_SHORT      = 20;
  private static readonly EMA_LONG       = 100;

  public static monitor(market: string): DecayReport {
    const history = TelemetryEngine.getHistory(market, 150);

    if (history.length < ConfidenceDecayMonitor.MIN_SAMPLES) {
      return {
        market, decayDetected: false, severity: 'NORMAL',
        ema20: 0, ema100: 0, decayRate: 0, dimension: 'NONE',
        detail: `Acumulando historial: ${history.length}/${ConfidenceDecayMonitor.MIN_SAMPLES}`,
        detectedAt: Date.now(),
      };
    }

    const probs = history.map(c => c.sfe.probability);
    const ema20  = ConfidenceDecayMonitor._ema(probs, ConfidenceDecayMonitor.EMA_SHORT);
    const ema100 = ConfidenceDecayMonitor._ema(probs, ConfidenceDecayMonitor.EMA_LONG);

    const approvalsRecent = history.slice(-20).filter(c => c.dre.should_trade).length / 20;
    const approvalsLong   = history.filter(c => c.dre.should_trade).length / history.length;

    const decayRateSFE = ema100 > 0 ? ((ema100 - ema20) / ema100 * 100) : 0;
    const decayRateDRE = approvalsLong > 0 ? ((approvalsLong - approvalsRecent) / approvalsLong * 100) : 0;
    const maxDecay     = Math.max(decayRateSFE, decayRateDRE);
    const dimension    = decayRateSFE >= decayRateDRE ? 'SFE_PROBABILITY' : 'DRE_APPROVAL';

    const decayDetected = maxDecay >= ConfidenceDecayMonitor.DECAY_WARNING;
    const severity = maxDecay >= ConfidenceDecayMonitor.DECAY_CRITICAL ? 'CRITICAL'
                   : maxDecay >= ConfidenceDecayMonitor.DECAY_WARNING  ? 'WARNING'
                   : 'NORMAL';

    return {
      market, decayDetected, severity,
      ema20:     Math.round(ema20 * 1000)  / 1000,
      ema100:    Math.round(ema100 * 1000) / 1000,
      decayRate: Math.round(maxDecay * 10) / 10,
      dimension: decayDetected ? dimension : 'NONE',
      detail: `[${severity}] ${dimension}: EMA20=${ema20.toFixed(3)} EMA100=${ema100.toFixed(3)} decay=${maxDecay.toFixed(1)}%`,
      detectedAt: Date.now(),
    };
  }

  private static _ema(values: number[], period: number): number {
    if (values.length === 0) return 0;
    const k = 2 / (period + 1);
    const slice = values.slice(-Math.min(values.length, period * 3));
    let ema = slice[0];
    for (let i = 1; i < slice.length; i++) ema = slice[i] * k + ema * (1 - k);
    return ema;
  }

  public static hasDecay(market: string): boolean {
    return ConfidenceDecayMonitor.monitor(market).decayDetected;
  }
}
