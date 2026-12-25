// ============================================================================
// NQCL-7 — MARKET STATE EVALUATOR — OPERATIVO
// ============================================================================
// Evalúa la condición real de cada mercado usando historial de Telemetría.
// healthScore (0-100): combina actividad, approval rate, confianza y volatilidad.
// FUENTE: TelemetryEngine.getHistory() — Fase 1 necesaria
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { TelemetryEngine } from '../05_telemetry/TelemetryEngine';

export interface MarketEvaluation {
  market:          string;
  healthScore:     number;   // 0-100
  trendStrength:   number;   // 0-1 — fuerza de tendencia actual
  volatilityLevel: 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
  approvalRate:    number;   // % de señales aprobadas por DRE últimas 50 lecturas
  signalActivity:  number;   // % de ciclos con señal real (no 'none')
  confidenceAvg:   number;   // confianza media de SFE en últimas 20 lecturas
  recommendation: 'TRADE_NORMAL' | 'TRADE_REDUCED' | 'PAUSE' | 'BLOCK';
  dataPoints:      number;   // ciclos usados para el cálculo
  evaluatedAt:     number;
}

// ── Función moda estadística ──────────────────────────────────────────────────
function modeOf(values: string[]): string {
  if (values.length === 0) return 'NORMAL_VOL';
  const freq: Record<string, number> = {};
  for (const v of values) freq[v] = (freq[v] ?? 0) + 1;
  return Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

export class MarketStateEvaluator {

  // ── Evaluación real con datos de Telemetría ───────────────────────────────
  public static evaluate(market: string): MarketEvaluation {
    const history50 = TelemetryEngine.getHistory(market, 50);
    const recent20  = history50.slice(-20);

    // Sin datos suficientes → stub seguro (operar con normalidad)
    if (history50.length < 10) {
      return {
        market, healthScore: 75, trendStrength: 0.5, volatilityLevel: 'NORMAL',
        approvalRate: 1.0, signalActivity: 0.5, confidenceAvg: 0.5,
        recommendation: 'TRADE_NORMAL', dataPoints: history50.length,
        evaluatedAt: Date.now(),
      };
    }

    // ── COMPONENTES DEL healthScore ───────────────────────────────────────
    // 1. Actividad de señales (30 puntos): ¿cuántos ciclos generaron señal real?
    const signalActivity = recent20.length > 0
      ? recent20.filter(r => r.sfe?.signal && r.sfe.signal !== 'none').length / recent20.length
      : 0;

    // 2. Approval rate del DRE (40 puntos): ¿qué % de señales aprobó el DRE?
    const approvalRate = history50.filter(r => (r.dre as any)?.approved === true).length
      / Math.max(1, history50.length);

    // 3. Confianza media de SFE (20 puntos): ¿cuál es la calidad de las señales?
    const confidenceAvg = avg(recent20.map(r => r.sfe?.probability ?? 0));

    // 4. Factor de volatilidad (10 puntos): menos puntos si alta volatilidad
    const highVolCount  = recent20.filter(r => r.cae?.volatility_regime === 'HIGH_VOL').length;
    const highVolFactor = recent20.length > 0 ? highVolCount / recent20.length : 0;

    const healthScore = Math.min(100, Math.max(0, Math.round(
      (signalActivity  * 30) +
      (approvalRate    * 40) +
      (confidenceAvg   * 20) +
      ((1 - highVolFactor) * 10)
    )));

    // ── NIVEL DE VOLATILIDAD ──────────────────────────────────────────────
    const regimes = recent20.map(r => r.cae?.volatility_regime ?? 'NORMAL_VOL');
    const domRegime = modeOf(regimes);
    const extremeCount = recent20.filter(r =>
      r.cae?.volatility_regime === 'HIGH_VOL' || r.cae?.volatility_regime === 'EXTREME_VOL'
    ).length;

    let volatilityLevel: MarketEvaluation['volatilityLevel'] = 'NORMAL';
    if (domRegime === 'EXTREME_VOL' || extremeCount >= 15) volatilityLevel = 'EXTREME';
    else if (domRegime === 'HIGH_VOL' || highVolCount >= 12)  volatilityLevel = 'HIGH';
    else if (domRegime === 'LOW_VOL')                          volatilityLevel = 'LOW';

    // ── FUERZA DE TENDENCIA ───────────────────────────────────────────────
    const buyCount  = recent20.filter(r => r.sfe?.signal === 'buy').length;
    const sellCount = recent20.filter(r => r.sfe?.signal === 'sell').length;
    const trendStrength = recent20.length > 0
      ? Math.abs(buyCount - sellCount) / recent20.length : 0;

    // ── RECOMENDACIÓN ─────────────────────────────────────────────────────
    // [FIX MERCADOS NUEVOS] Distinguir "sin historial de trades" vs "mal desempeño".
    // approvalRate=0% en un mercado nuevo significa que aún no ha tenido trades aprobados,
    // NO que el mercado tenga mal desempeño. Solo penalizar approvalRate cuando hay
    // historial real de señales que el DRE haya evaluado (approved true o false).
    // Sin este fix: mercado nuevo → approvalRate=0% → BLOCK → nunca opera → círculo vicioso.
    const hasTradingHistory = history50.some(r => (r.dre as any)?.approved !== undefined);

    let recommendation: MarketEvaluation['recommendation'];
    if (healthScore < 20 || (hasTradingHistory && approvalRate < 0.10)) {
      // BLOCK solo si: healthScore crítico O tiene historial real con muy baja aprobación
      recommendation = 'BLOCK';
    } else if (healthScore < 40 || volatilityLevel === 'EXTREME') {
      recommendation = 'PAUSE';
    } else if (healthScore < 65 || volatilityLevel === 'HIGH' || (!hasTradingHistory && signalActivity > 0)) {
      // Mercado nuevo con señales activas → TRADE_REDUCED (cauteloso, no bloqueado)
      recommendation = 'TRADE_REDUCED';
    } else {
      recommendation = 'TRADE_NORMAL';
    }

    return {
      market, healthScore, trendStrength: Math.round(trendStrength * 1000) / 1000,
      volatilityLevel, approvalRate: Math.round(approvalRate * 1000) / 1000,
      signalActivity: Math.round(signalActivity * 1000) / 1000,
      confidenceAvg: Math.round(confidenceAvg * 1000) / 1000,
      recommendation, dataPoints: history50.length, evaluatedAt: Date.now(),
    };
  }

  // ── Evaluación de todos los mercados ─────────────────────────────────────
  public static evaluateAll(): MarketEvaluation[] {
    return ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500']
      .map(m => MarketStateEvaluator.evaluate(m));
  }
}
