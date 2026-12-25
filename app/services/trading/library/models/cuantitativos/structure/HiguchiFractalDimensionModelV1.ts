import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

export class HiguchiFractalDimensionModelV1 implements IModel {
  id: string = 'higuchi_fractal_dimension_v1';
  name: string = 'HiguchiFractalDimensionModelV1';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Structure';
  version: string = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  parameters: Record<string, any> = {
    kmax: 10,
    window: 100
  };
  metadata = { category: 'structure' };

  load(): void {
    // Inicialización si es necesaria
  }

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    if (this.status === 'inactive') {
      return null;
    }

    const window = this.parameters.window || 100;
    const kmax = this.parameters.kmax || 10;

    if (!data || data.length < window) {
      return null;
    }

    const recentData = data.slice(-window);
    const closes = recentData.map(d => d.close);
    const N = closes.length;

    const x: number[] = [];
    const y: number[] = [];

    for (let k = 1; k <= kmax; k++) {
      let L_k = 0;
      for (let m = 0; m < k; m++) {
        const a = Math.floor((N - 1 - m) / k);
        if (a === 0) continue;
        
        let sum = 0;
        for (let i = 1; i <= a; i++) {
          sum += Math.abs(closes[m + i * k] - closes[m + (i - 1) * k]);
        }
        
        const L_m = (sum * (N - 1)) / (a * k);
        L_k += L_m;
      }
      
      L_k /= k;
      
      if (L_k > 0) {
        x.push(Math.log(1 / k));
        y.push(Math.log(L_k));
      }
    }

    if (x.length === 0) {
      return null;
    }

    // Regresión lineal manual
    const n = x.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += x[i];
      sumY += y[i];
      sumXY += x[i] * y[i];
      sumXX += x[i] * x[i];
    }

    const denominator = (n * sumXX - sumX * sumX);
    const epsilon = 1e-10;
    let slope = 0;
    
    if (Math.abs(denominator) > epsilon) {
      slope = (n * sumXY - sumX * sumY) / denominator;
    }

    const FD = slope;

    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    let regime: 'TREND' | 'RANGE' | 'CHAOTIC' = 'RANGE';
    let signalQuality: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';

    if (FD < 1.2) {
      regime = 'TREND';
      signalQuality = 'HIGH';
      const priceSlope = closes[N - 1] - closes[0];
      if (priceSlope > 0) {
        direction = 'ALCISTA';
      } else if (priceSlope < 0) {
        direction = 'BAJISTA';
      } else {
        direction = 'LATERAL';
      }
    } else if (FD > 1.4) {
      regime = 'CHAOTIC';
      signalQuality = 'LOW';
      direction = 'LATERAL';
    } else {
      regime = 'RANGE';
      signalQuality = 'MEDIUM';
      direction = 'LATERAL';
    }

    const trend_strength = Math.max(0, 1.5 - FD);
    let confidence = trend_strength * 100;
    confidence = Math.max(0, Math.min(100, confidence));

    return {
      direction,
      confidence: Number(confidence.toFixed(2)),
      value: Number(FD.toFixed(6)),
      metadata: {
        fractalDimension: Number(FD.toFixed(6)),
        regime,
        signalQuality,
        model_type: 'higuchi_fractal_dimension_v1'
      },
      status: this.status
    } as any;
  }

  update(newData: any): void {
    // Stateless
  }

  release(): void {
    // Stateless
  }
}
