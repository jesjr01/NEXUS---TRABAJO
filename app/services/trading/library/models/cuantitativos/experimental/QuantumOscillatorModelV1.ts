import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

export class QuantumOscillatorModelV1 implements IModel {
  id: string = 'quantum_oscillator_v1';
  name: string = 'QuantumOscillatorModelV1';
  version: string = '1.0.0';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Experimental';
  status: 'active' | 'inactive' = 'active';
  parameters: Record<string, any> = {
    lookback: 30,
    alpha: 3.0
  };
  metadata = { category: 'experimental' };

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    if (this.status === 'inactive') {
      return null;
    }

    const lookback = this.parameters.lookback;
    if (!data || data.length < lookback + 1) {
      return null;
    }

    const closes = data.map(d => d.close);
    const n = closes.length;
    const epsilon = 1e-10;
    const alpha = this.parameters.alpha;

    // Current and previous close
    const currentClose = closes[n - 1];
    const prevClose = closes[n - 2];

    // A. Momentum
    const momentum = currentClose - prevClose;

    // B. Volatilidad (std of returns over lookback)
    let sumReturns = 0;
    const returns = new Float64Array(lookback);
    for (let i = 0; i < lookback; i++) {
      const idx = n - 1 - i;
      const ret = (closes[idx] - closes[idx - 1]) / (closes[idx - 1] + epsilon);
      returns[i] = ret;
      sumReturns += ret;
    }
    const meanReturn = sumReturns / lookback;
    let sumSqDiffReturn = 0;
    for (let i = 0; i < lookback; i++) {
      sumSqDiffReturn += Math.pow(returns[i] - meanReturn, 2);
    }
    const vol = Math.sqrt(sumSqDiffReturn / lookback);

    // C. Desviación de equilibrio
    let sumClose = 0;
    for (let i = 0; i < lookback; i++) {
      sumClose += closes[n - 1 - i];
    }
    const ma = sumClose / lookback;

    let sumSqDiffClose = 0;
    for (let i = 0; i < lookback; i++) {
      sumSqDiffClose += Math.pow(closes[n - 1 - i] - ma, 2);
    }
    const stdClose = Math.sqrt(sumSqDiffClose / lookback);
    
    // potential = (close - ma) / std
    const potential = (currentClose - ma) / (stdClose + epsilon);

    // D. Componentes oscilatorios
    const real_part = Math.cos(momentum / (vol + epsilon));
    const imag_part = Math.sin(potential);

    // E. Probabilidad final
    const raw = real_part + imag_part;
    const prob_up = 1 / (1 + Math.exp(-alpha * raw));

    // Lógica de dirección
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (prob_up > 0.7) {
      direction = 'ALCISTA';
    } else if (prob_up < 0.3) {
      direction = 'BAJISTA';
    }

    // Confidence
    let confidence = Math.abs(prob_up - 0.5) * 200;
    confidence = Math.min(Math.max(confidence, 0), 100);

    // Regime
    let regime: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    if (prob_up > 0.7) regime = 'BULLISH';
    else if (prob_up < 0.3) regime = 'BEARISH';

    // Signal Strength
    const signalStrength = Math.abs(prob_up - 0.5);

    return {
      direction,
      confidence,
      value: prob_up,
      metadata: {
        probabilityUp: prob_up,
        momentumComponent: real_part,
        potentialComponent: imag_part,
        regime,
        signalStrength,
        model_type: 'quantum_oscillator_v1'
      }
    };
  }

  load(): void {
    // Initialization logic if needed
  }

  update(data: any): void {
    // Real-time update logic if needed
  }

  release(): void {
    // Cleanup logic if needed
  }
}
