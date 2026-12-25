// ============================================================================
// NQCL-6 — REGIME CHANGE DETECTOR — OPERATIVO
// ============================================================================
// Detecta cambios de régimen de mercado usando análisis de ventana deslizante.
// Ventana RECIENTE (20 ciclos) vs HISTÓRICA (200 ciclos) de Telemetría.
// FUENTE: TelemetryEngine.getHistory() — Fase 1 necesaria
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { TelemetryEngine } from '../05_telemetry/TelemetryEngine';

export interface RegimeReport {
  market:           string;
  currentRegime:    string;   // régimen dominante últimas 20 lecturas
  historicalRegime: string;   // régimen dominante últimas 200 lecturas
  regimeChanged:    boolean;
  changeConfidence: number;   // 0-1 — qué tan confirmado está el cambio
  currentFreq:      number;   // frecuencia del régimen actual en ventana reciente
  historicFreq:     number;   // frecuencia del régimen actual en ventana histórica
  trigger:          'VOLATILITY_SHIFT' | 'TREND_SHIFT' | 'NOISE_SHIFT' | 'NONE';
  dataPoints:       number;   // cuántos ciclos de telemetría se usaron
  detectedAt:       number;
}

// ── Función helper: moda estadística de un array de strings ──────────────────
function modeOf(values: string[]): string {
  if (values.length === 0) return 'NORMAL_VOL';
  const freq: Record<string, number> = {};
  for (const v of values) freq[v] = (freq[v] ?? 0) + 1;
  return Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
}

// ── Frecuencia relativa de un valor en un array ───────────────────────────────
function relFreq(values: string[], target: string): number {
  if (values.length === 0) return 0;
  return values.filter(v => v === target).length / values.length;
}

export class RegimeChangeDetector {

  // ── Detección principal con ventana deslizante ────────────────────────────
  public static detect(market: string): RegimeReport {
    const history = TelemetryEngine.getHistory(market, 220);

    // Sin datos suficientes → retornar stub seguro (no bloquear)
    if (history.length < 30) {
      const fallback = history.length > 0
        ? (history[history.length - 1]?.cae?.volatility_regime ?? 'NORMAL_VOL')
        : 'NORMAL_VOL';
      return {
        market, currentRegime: fallback, historicalRegime: fallback,
        regimeChanged: false, changeConfidence: 0, currentFreq: 0, historicFreq: 0,
        trigger: 'NONE', dataPoints: history.length, detectedAt: Date.now(),
      };
    }

    // Ventana RECIENTE: últimas 20 lecturas
    const recent     = history.slice(-20);
    // Ventana HISTÓRICA: las anteriores (máximo 200 ciclos, excluyendo los 20 recientes)
    const historical = history.slice(-200, -20);

    const recentRegimes  = recent.map(r => r.cae?.volatility_regime ?? 'NORMAL_VOL');
    const histRegimes    = historical.map(r => r.cae?.volatility_regime ?? 'NORMAL_VOL');

    // Régimen dominante en cada ventana
    const currentRegime    = modeOf(recentRegimes);
    const historicalRegime = historical.length > 0 ? modeOf(histRegimes) : currentRegime;

    // Confianza del cambio = diferencia de frecuencias relativas
    const currentFreq  = relFreq(recentRegimes, currentRegime);
    const historicFreq = historical.length > 0 ? relFreq(histRegimes, currentRegime) : currentFreq;
    const changeConfidence = Math.round(Math.abs(currentFreq - historicFreq) * 1000) / 1000;

    // El régimen cambió si el dominante es diferente Y la confianza supera el umbral
    const regimeChanged = (currentRegime !== historicalRegime) && changeConfidence > 0.35;

    // Clasificar el tipo de cambio
    let trigger: RegimeReport['trigger'] = 'NONE';
    if (regimeChanged) {
      if (currentRegime.includes('VOL') || historicalRegime.includes('VOL')) {
        trigger = 'VOLATILITY_SHIFT';
      } else if (currentRegime.includes('TREND') || historicalRegime.includes('TREND')) {
        trigger = 'TREND_SHIFT';
      } else {
        trigger = 'NOISE_SHIFT';
      }
    }

    return {
      market, currentRegime, historicalRegime, regimeChanged,
      changeConfidence, currentFreq, historicFreq,
      trigger, dataPoints: history.length, detectedAt: Date.now(),
    };
  }

  public static hasRegimeChanged(market: string): boolean {
    return RegimeChangeDetector.detect(market).regimeChanged;
  }

  // ── Estado de todos los mercados (para API) ───────────────────────────────
  public static detectAll(): Record<string, RegimeReport> {
    const markets = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];
    const result: Record<string, RegimeReport> = {};
    for (const m of markets) result[m] = RegimeChangeDetector.detect(m);
    return result;
  }
}
