/**
 * FASE 5 — Motor Matemático de Evaluación
 * Convierte señales de indicadores en decisiones cuantitativas.
 */

export type SignalType = 'BUY' | 'SELL' | 'HOLD';

export interface IndicatorRawSignal {
  id: string;
  type: 'trend' | 'momentum' | 'volatility' | 'volume';
  value: number; // Normalizado de -1 a 1
  weight: number; // Ponderación dinámica 0 a 1
}

export interface QuantitativeResult {
  signal: SignalType;
  probability: number;
  strength: number;
  confluenceCount: number;
  details: {
    deterministicScore: number;
    bayesianProbability: number;
    compositeScore: number;
  };
  timestamp: string;
}

export class QuantitativeEngine {
  /**
   * Procesa un conjunto de señales de indicadores y genera una decisión compuesta.
   */
  static evaluate(signals: IndicatorRawSignal[]): QuantitativeResult {
    if (signals.length === 0) {
      return this.getDefaultResult();
    }

    // 1. Normalización y Ponderación Dinámica
    const weightedSum = signals.reduce((acc, sig) => acc + (sig.value * sig.weight), 0);
    const totalWeight = signals.reduce((acc, sig) => acc + sig.weight, 0);
    const normalizedScore = totalWeight > 0 ? weightedSum / totalWeight : 0;

    // 2. Detección de Confluencias
    const buySignals = signals.filter(s => s.value > 0.3);
    const sellSignals = signals.filter(s => s.value < -0.3);
    const confluenceCount = Math.max(buySignals.length, sellSignals.length);

    // 3. Resolución de Conflictos (Bayesiana simplificada)
    // Si hay señales fuertes en ambas direcciones, la probabilidad baja drásticamente
    const conflictFactor = (buySignals.length > 0 && sellSignals.length > 0) ? 0.5 : 1.0;

    // 4. Modelos de Cálculo
    const deterministicScore = normalizedScore; // Reglas puras
    const bayesianProbability = this.calculateBayesian(signals, conflictFactor);
    const compositeScore = (deterministicScore * 0.4 + (bayesianProbability * 2 - 1) * 0.6);

    // 5. Determinación de Salida
    let signal: SignalType = 'HOLD';
    const threshold = 0.25;

    if (compositeScore > threshold && buySignals.length > sellSignals.length) {
      signal = 'BUY';
    } else if (compositeScore < -threshold && sellSignals.length > buySignals.length) {
      signal = 'SELL';
    }

    // Fuerza de señal basada en la magnitud del score compuesto y confluencia
    const strength = Math.min(Math.abs(compositeScore) * 100 + (confluenceCount * 5), 100);
    const probability = Math.min(Math.abs(bayesianProbability) * 100, 99.9);

    return {
      signal,
      probability,
      strength,
      confluenceCount,
      details: {
        deterministicScore: Math.abs(deterministicScore * 100),
        bayesianProbability: probability,
        compositeScore: Math.abs(compositeScore * 100)
      },
      timestamp: new Date().toISOString()
    };
  }

  private static calculateBayesian(signals: IndicatorRawSignal[], conflict: number): number {
    // Simulación de inferencia bayesiana: P(A|B) = P(B|A) * P(A) / P(B)
    // En este contexto, calculamos la probabilidad de éxito basada en la consistencia de las señales
    const avgValue = signals.reduce((acc, s) => acc + Math.abs(s.value), 0) / signals.length;
    const variance = signals.reduce((acc, s) => acc + Math.pow(Math.abs(s.value) - avgValue, 2), 0) / signals.length;
    
    // A menor varianza y mayor valor promedio, mayor probabilidad bayesiana
    const baseProb = avgValue * (1 - variance);
    return Math.max(0.1, Math.min(0.99, baseProb * conflict + 0.5));
  }

  private static getDefaultResult(): QuantitativeResult {
    return {
      signal: 'HOLD',
      probability: 0,
      strength: 0,
      confluenceCount: 0,
      details: {
        deterministicScore: 0,
        bayesianProbability: 0,
        compositeScore: 0
      },
      timestamp: new Date().toISOString()
    };
  }
}
