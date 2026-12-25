import { ModelPrediction } from '../core/interfaces';

export interface LatencyGuardianInput {
  predictions: Record<string, ModelPrediction>;
  cycleTimestamp: number;
  temporalLevel: 'MAYOR' | 'MENOR' | 'OPERACION';
  activePair: string;
}

export interface SanitizedPrediction extends ModelPrediction {
  generatedAt?: number;
  latency_ms?: number;
  freshness: 'FRESH' | 'STALE' | 'EXPIRED';
  latency_weight: number;
}

export interface LatencyGuardianOutput {
  sanitizedPredictions: Record<string, SanitizedPrediction>;
  latencyMetadata: {
    totalModels: number;
    freshCount: number;
    staleCount: number;
    expiredCount: number;
    avgLatency_ms: number;
    latencyHealthScore: number;
  };
}

const THRESHOLDS = {
  OPERACION: { fresh: 30000, stale: 90000 }, // 30s to 90s
  MENOR: { fresh: 120000, stale: 360000 },   // 2m to 6m
  MAYOR: { fresh: 1800000, stale: 5400000 }  // 30m to 90m
};

export class LatencyGuardian {
  public static process(input: LatencyGuardianInput): LatencyGuardianOutput {
    const { predictions, cycleTimestamp, temporalLevel } = input;
    const sanitizedPredictions: Record<string, SanitizedPrediction> = {};
    const threshold = THRESHOLDS[temporalLevel] || THRESHOLDS.OPERACION;
    
    let totalModels = 0;
    let freshCount = 0;
    let staleCount = 0;
    let expiredCount = 0;
    let totalLatency = 0;
    let validLatencyCount = 0;

    for (const [modelId, pred] of Object.entries(predictions)) {
      totalModels++;
      let freshness: 'FRESH' | 'STALE' | 'EXPIRED' = 'FRESH';
      let latency_weight = 1.0;
      let latency_ms = 0;

      if (!pred.generatedAt) {
        freshness = 'STALE';
        latency_weight = 0.70;
      } else {
        latency_ms = cycleTimestamp - pred.generatedAt;
        if (latency_ms >= 0) {
          totalLatency += latency_ms;
          validLatencyCount++;
          
          if (latency_ms <= threshold.fresh) {
            freshness = 'FRESH';
            latency_weight = 1.0;
          } else if (latency_ms > threshold.stale) {
            freshness = 'EXPIRED';
            latency_weight = 0.0;
          } else {
            freshness = 'STALE';
            const staleBoundary = threshold.fresh;
            const expiredBoundary = threshold.stale;
            const decayRange = expiredBoundary - staleBoundary;
            const position = (latency_ms - staleBoundary) / decayRange;
            latency_weight = Math.max(0.50, 1.0 - (position * 0.50));
          }
        } else {
            // Future timestamp anomaly
            freshness = 'STALE';
            latency_weight = 0.70;
        }
      }

      if (freshness === 'FRESH') freshCount++;
      else if (freshness === 'STALE') staleCount++;
      else if (freshness === 'EXPIRED') expiredCount++;

      sanitizedPredictions[modelId] = {
        ...pred,
        generatedAt: pred.generatedAt,
        latency_ms: pred.generatedAt ? latency_ms : undefined,
        freshness,
        latency_weight,
        confidence: pred.confidence * latency_weight
      };
    }

    const avgLatency_ms = validLatencyCount > 0 ? totalLatency / validLatencyCount : 0;
    const latencyHealthScore = totalModels > 0 
      ? (freshCount * 1.0 + staleCount * 0.5 + expiredCount * 0.0) / totalModels 
      : 1.0;

    return {
      sanitizedPredictions,
      latencyMetadata: {
        totalModels,
        freshCount,
        staleCount,
        expiredCount,
        avgLatency_ms,
        latencyHealthScore
      }
    };
  }
}
