// ============================================================================
// NQCL-5 — HEALTH SCORE CALCULATOR — OPERATIVO
// ============================================================================
// Calcula un score de salud 0-100 para cada capa del pipeline.
// 4 dimensiones: CAE | MODELS | SFE | DRE
// Score global = promedio ponderado de las 4 dimensiones.
// ACTIVACIÓN: Fase 1
// ============================================================================

import { TelemetryEngine } from './TelemetryEngine';

export interface LayerHealthScore {
  cae:    number;    // 0-100 — salud del motor de contexto (C1)
  models: number;    // 0-100 — salud del ensemble de modelos (C2-C3)
  sfe:    number;    // 0-100 — salud del motor de fusión de señal (C6)
  dre:    number;    // 0-100 — salud del motor de decisión y riesgo (C7)
  global: number;    // 0-100 — promedio ponderado
}

export interface HealthReport {
  market:     string;
  scores:     LayerHealthScore;
  status:     'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  weakestLayer: 'CAE' | 'MODELS' | 'SFE' | 'DRE' | 'NONE';
  detail:     string;
  calculatedAt: number;
}

export class HealthScoreCalculator {
  private static readonly MIN_SAMPLES = 30;

  // ── OPERATIVO — Score de salud por capa ───────────────────────────────────
  public static calculate(market: string, limit = 100): HealthReport {
    const history = TelemetryEngine.getHistory(market, limit);

    if (history.length < HealthScoreCalculator.MIN_SAMPLES) {
      const baseScore: LayerHealthScore = { cae: 100, models: 100, sfe: 100, dre: 100, global: 100 };
      return {
        market, scores: baseScore, status: 'HEALTHY', weakestLayer: 'NONE',
        detail: `Acumulando historial: ${history.length}/${HealthScoreCalculator.MIN_SAMPLES}`,
        calculatedAt: Date.now(),
      };
    }

    // ── CAE Health (0-100) ────────────────────────────────────────────────
    // +40: volatility_z en rango [-2,2] > 80% del tiempo
    // +30: market_regime consistente (no cambia en cada ciclo)
    // +30: noise_factor < 0.7 en promedio
    const volZNormal = history.filter(c => Math.abs(c.cae.volatility_z) <= 2).length / history.length;
    const regimes    = history.map(c => c.cae.market_regime);
    const regimeChanges = regimes.filter((r, i) => i > 0 && r !== regimes[i - 1]).length / history.length;
    const avgNoise   = history.reduce((s, c) => s + c.cae.noise_factor, 0) / history.length;

    const caeScore = Math.round(
      (volZNormal >= 0.80 ? 40 : volZNormal * 50) +
      ((1 - Math.min(regimeChanges * 3, 1)) * 30) +
      (avgNoise < 0.7 ? 30 : Math.max(0, (1 - avgNoise) * 43))
    );

    // ── MODELS Health (0-100) ─────────────────────────────────────────────
    // +40: > 80% de los modelos con confidence > 0.40
    // +30: varianza media de confidence entre 0.01 y 0.09
    // +30: ningún modelo con confidence constante (ZERO_VARIANCE)
    let modelsScore = 100;
    if (history.length > 0 && Object.keys(history[0].modelConfidences ?? {}).length > 0) {
      const modelIds = Object.keys(history[0].modelConfidences);
      const modelHealths = modelIds.map(id => {
        const confs = history.map(c => c.modelConfidences[id] ?? 0);
        const mean  = confs.reduce((s, v) => s + v, 0) / confs.length;
        const vari  = confs.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / confs.length;
        const isAlive   = vari > 0.0001;
        const isUseful  = mean > 0.40;
        const isStable  = vari >= 0.01 && vari <= 0.09;
        return (isUseful ? 40 : mean * 55) + (isStable ? 30 : 15) + (isAlive ? 30 : 0);
      });
      modelsScore = Math.round(modelHealths.reduce((s, v) => s + v, 0) / modelHealths.length);
    }

    // ── SFE Health (0-100) ────────────────────────────────────────────────
    // +40: signal ≠ NONE en > 30% del tiempo (no paralizado)
    // +30: sfe.probability media > 0.55
    // +30: sin caída de probability > 20% en los últimos 50 ciclos vs histórico
    const activeRate = history.filter(c => c.sfe.signal !== 'NONE' && c.sfe.signal !== 'none').length / history.length;
    const avgProb    = history.reduce((s, c) => s + c.sfe.probability, 0) / history.length;
    const recentProb = history.slice(-20).reduce((s, c) => s + c.sfe.probability, 0) / 20;
    const probDecay  = avgProb > 0 ? (avgProb - recentProb) / avgProb : 0;

    const sfeScore = Math.round(
      (activeRate >= 0.30 ? 40 : activeRate * 133) +
      (avgProb >= 0.55 ? 30 : avgProb * 54.5) +
      (probDecay <= 0.20 ? 30 : Math.max(0, 30 - probDecay * 60))
    );

    // ── DRE Health (0-100) ────────────────────────────────────────────────
    // +40: should_trade = true en > 15% (no sobre-bloqueado)
    // +30: quality_score media > 20 en ciclos aprobados
    // +30: rrr media > 1.5 en ciclos aprobados
    const approvedCycles = history.filter(c => c.dre.should_trade);
    const approvalRate   = approvedCycles.length / history.length;
    const avgQS          = approvedCycles.length > 0
      ? approvedCycles.reduce((s, c) => s + c.dre.quality_score, 0) / approvedCycles.length
      : 0;
    const avgRRR         = approvedCycles.length > 0
      ? approvedCycles.reduce((s, c) => s + c.dre.rrr, 0) / approvedCycles.length
      : 0;

    const dreScore = Math.round(
      (approvalRate >= 0.15 ? 40 : approvalRate * 266) +
      (avgQS >= 20 ? 30 : avgQS * 1.5) +
      (avgRRR >= 1.5 ? 30 : avgRRR * 20)
    );

    // ── Score global ponderado ────────────────────────────────────────────
    const cae    = Math.min(100, Math.max(0, caeScore));
    const models = Math.min(100, Math.max(0, modelsScore));
    const sfe    = Math.min(100, Math.max(0, sfeScore));
    const dre    = Math.min(100, Math.max(0, dreScore));
    const global = Math.round(cae * 0.20 + models * 0.30 + sfe * 0.25 + dre * 0.25);

    const scores: LayerHealthScore = { cae, models, sfe, dre, global };

    // Capa más débil
    const layerMap: Record<string, number> = { CAE: cae, MODELS: models, SFE: sfe, DRE: dre };
    const weakestLayer = (Object.entries(layerMap).sort((a, b) => a[1] - b[1])[0]?.[0] ?? 'NONE') as any;

    const status = global >= 70 ? 'HEALTHY' : global >= 45 ? 'DEGRADED' : 'CRITICAL';

    return {
      market, scores, status, weakestLayer,
      detail: `[${status}] CAE=${cae} MODELS=${models} SFE=${sfe} DRE=${dre} → GLOBAL=${global}`,
      calculatedAt: Date.now(),
    };
  }

  public static getGlobalScore(market: string): number {
    return HealthScoreCalculator.calculate(market).scores.global;
  }

  public static isHealthy(market: string): boolean {
    return HealthScoreCalculator.calculate(market).status === 'HEALTHY';
  }
}
