import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

/**
 * HMMModel — causal three-state market-regime filter.
 *
 * Version 2.5.0
 * States: BULL, BEAR, SIDEWAYS; TRANSITION is a derived uncertainty/change label.
 * Observations are fixed-horizon log returns. The forward recursion is evaluated
 * in log space to avoid Gaussian-likelihood underflow.
 *
 * Recency handling uses a tempered likelihood (emission likelihood raised to an
 * age-dependent weight). This is a generalized/tempered forward filter, not an
 * unmodified generative-HMM posterior; probabilities are normalized regime scores
 * and must not be described as calibrated real-world probabilities without OOS
 * calibration.
 */
export class HMMModel implements IModel {
  id = 'math_hmm_regime_v2';
  name = 'HMM Institutional Regime';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version = '2.5.0';
  status: 'active' | 'inactive' = 'active';

  parameters = {
    // Volatility reference uses the same horizon as returnLookback.
    baseVolatility: 0.0005,
    dynamicWindowMin: 20,
    dynamicWindowMax: 60,
    decayFactor: 0.97,
    volFactorMin: 0.5,
    volFactorMax: 2.0,
    newPersistenceMin: 0.70,
    newPersistenceMax: 0.85,
    returnLookback: 3,
    maxProbStrong: 0.70,
    maxProbModerate: 0.50,
    topGapThreshold: 0.15,
    halfWindowMin: 8,
  };

  metadata = { category: 'probabilistic' };

  // Rows: previous state; columns: next state. Every row sums to one.
  private readonly baseTransition: number[][] = [
    [0.90, 0.05, 0.05],
    [0.05, 0.90, 0.05],
    [0.10, 0.10, 0.80],
  ];

  load(): void {}

  private calculateEntropy(probs: number[]): number {
    let entropy = 0;
    for (const p of probs) {
      if (p > 0) entropy -= p * Math.log2(p);
    }
    return entropy;
  }

  private logGaussianPDF(x: number, mean: number, variance: number): number {
    const safeVariance = Math.max(variance, Number.EPSILON);
    return -0.5 * (Math.log(2 * Math.PI * safeVariance) + ((x - mean) ** 2) / safeVariance);
  }

  private logSumExp(values: number[]): number {
    const maxValue = Math.max(...values);
    if (!Number.isFinite(maxValue)) return maxValue;
    let sum = 0;
    for (const value of values) sum += Math.exp(value - maxValue);
    return maxValue + Math.log(sum);
  }

  private normalizeLogProbabilities(logValues: number[]): number[] | null {
    const normalizer = this.logSumExp(logValues);
    if (!Number.isFinite(normalizer)) return null;
    const probabilities = logValues.map(value => Math.exp(value - normalizer));
    const sum = probabilities.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(sum) || sum <= 0) return null;
    return probabilities.map(value => value / sum);
  }

  private buildAdaptiveTransition(volatilityFactor: number): number[][] {
    return this.baseTransition.map((row, stateIndex) => {
      const basePersistence = row[stateIndex];
      // Higher volatility lowers persistence; lower volatility raises it,
      // subject to explicit bounds. Off-diagonal proportions are preserved.
      const persistence = Math.max(
        this.parameters.newPersistenceMin,
        Math.min(this.parameters.newPersistenceMax, basePersistence / volatilityFactor),
      );
      const baseOffDiagonalTotal = 1 - basePersistence;
      return row.map((probability, nextStateIndex) => {
        if (nextStateIndex === stateIndex) return persistence;
        if (baseOffDiagonalTotal <= 0) return (1 - persistence) / (row.length - 1);
        return (probability / baseOffDiagonalTotal) * (1 - persistence);
      });
    });
  }

  private runForward(
    observations: number[],
    transition: number[][],
    decayFactor: number,
  ): { probabilities: number[]; midpointProbabilities: number[] | null } | null {
    let probabilities = [1 / 3, 1 / 3, 1 / 3];
    const midpoint = Math.floor(observations.length / 2) - 1;
    let midpointProbabilities: number[] | null = null;

    for (let t = 0; t < observations.length; t++) {
      const observation = observations[t];
      const ageFromEnd = observations.length - 1 - t;
      const recencyWeight = Math.pow(decayFactor, ageFromEnd);
      const logEmissions = [
        this.logGaussianPDF(observation, 1.0, 0.8),
        this.logGaussianPDF(observation, -1.0, 0.8),
        this.logGaussianPDF(observation, 0.0, 1.5),
      ];

      const logNext: number[] = [];
      for (let nextState = 0; nextState < 3; nextState++) {
        const incoming: number[] = [];
        for (let previousState = 0; previousState < 3; previousState++) {
          const transitionProbability = transition[previousState][nextState];
          if (transitionProbability > 0 && probabilities[previousState] > 0) {
            incoming.push(Math.log(probabilities[previousState]) + Math.log(transitionProbability));
          }
        }
        const logPredicted = incoming.length > 0 ? this.logSumExp(incoming) : Number.NEGATIVE_INFINITY;
        logNext.push(logPredicted + recencyWeight * logEmissions[nextState]);
      }

      const normalized = this.normalizeLogProbabilities(logNext);
      if (!normalized) return null;
      probabilities = normalized;
      if (t === midpoint) midpointProbabilities = [...probabilities];
    }

    return { probabilities, midpointProbabilities };
  }

  predict(data: any[]): ModelPrediction | null {
    validateModelCategory(this);
    if (!Array.isArray(data)) return null;

    const p = this.parameters;
    const validInteger = (value: number): boolean => Number.isInteger(value) && value > 0;
    if (
      !Number.isFinite(p.baseVolatility) || p.baseVolatility <= 0 ||
      !validInteger(p.dynamicWindowMin) || !validInteger(p.dynamicWindowMax) ||
      p.dynamicWindowMax < p.dynamicWindowMin ||
      !Number.isFinite(p.decayFactor) || p.decayFactor <= 0 || p.decayFactor > 1 ||
      !Number.isFinite(p.volFactorMin) || p.volFactorMin <= 0 ||
      !Number.isFinite(p.volFactorMax) || p.volFactorMax < p.volFactorMin ||
      !Number.isFinite(p.newPersistenceMin) || !Number.isFinite(p.newPersistenceMax) ||
      p.newPersistenceMin <= 0 || p.newPersistenceMax >= 1 || p.newPersistenceMin > p.newPersistenceMax ||
      !validInteger(p.returnLookback) ||
      !Number.isFinite(p.maxProbStrong) || !Number.isFinite(p.maxProbModerate) ||
      p.maxProbModerate < 0 || p.maxProbStrong > 1 || p.maxProbStrong < p.maxProbModerate ||
      !Number.isFinite(p.topGapThreshold) || p.topGapThreshold < 0 || p.topGapThreshold > 1 ||
      !validInteger(p.halfWindowMin)
    ) return null;

    const lookback = p.returnLookback;
    const closes: number[] = [];
    for (const candle of data) {
      const close = candle?.close;
      if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) return null;
      closes.push(close);
    }

    // Need at least dynamicWindowMin complete, equal-horizon returns.
    if (closes.length < lookback + p.dynamicWindowMin) return null;

    const allReturns: number[] = [];
    for (let i = lookback; i < closes.length; i++) {
      const value = Math.log(closes[i] / closes[i - lookback]);
      if (!Number.isFinite(value)) return null;
      allReturns.push(value);
    }

    // Restrict reference statistics to the maximum active observation window.
    const referenceReturns = allReturns.slice(-p.dynamicWindowMax);
    const referenceMean = referenceReturns.reduce((sum, value) => sum + value, 0) / referenceReturns.length;
    const referenceVariance = referenceReturns.reduce(
      (sum, value) => sum + (value - referenceMean) ** 2, 0,
    ) / referenceReturns.length;
    const referenceVolatility = Math.sqrt(Math.max(0, referenceVariance));
    if (!Number.isFinite(referenceVolatility)) return null;

    const rawVolatilityFactor = referenceVolatility / p.baseVolatility;
    const windowFactor = Math.max(p.volFactorMin, Math.min(p.volFactorMax, rawVolatilityFactor));
    const interpolation = (windowFactor - p.volFactorMin) / (p.volFactorMax - p.volFactorMin || 1);
    const dynamicWindow = Math.round(
      p.dynamicWindowMax - interpolation * (p.dynamicWindowMax - p.dynamicWindowMin),
    );
    const effectiveWindow = Math.max(p.dynamicWindowMin, Math.min(p.dynamicWindowMax, dynamicWindow));
    const effectiveReturns = referenceReturns.slice(-effectiveWindow);

    // Standardize with the same effective sample used by the filter. Do not
    // subtract the mean: the signed drift is part of the regime observation.
    const effectiveMean = effectiveReturns.reduce((sum, value) => sum + value, 0) / effectiveReturns.length;
    const effectiveVariance = effectiveReturns.reduce(
      (sum, value) => sum + (value - effectiveMean) ** 2, 0,
    ) / effectiveReturns.length;
    const volatility = Math.sqrt(Math.max(0, effectiveVariance));
    // baseVolatility is the minimum scale in the same return horizon. This
    // prevents near-zero sample variance from exploding standardized returns.
    const scale = Math.max(volatility, p.baseVolatility, Number.EPSILON);
    const normalizedReturns = effectiveReturns.map(value => value / scale);
    if (!normalizedReturns.every(Number.isFinite)) return null;

    const volatilityFactor = Math.max(
      p.volFactorMin,
      Math.min(p.volFactorMax, volatility / p.baseVolatility),
    );
    const adaptiveTransition = this.buildAdaptiveTransition(volatilityFactor);
    // Defensive check: each transition row must remain stochastic.
    if (!adaptiveTransition.every(row => row.every(Number.isFinite) && Math.abs(row.reduce((a, b) => a + b, 0) - 1) < 1e-10)) {
      return null;
    }

    const forward = this.runForward(normalizedReturns, adaptiveTransition, p.decayFactor);
    if (!forward) return null;
    const probs = forward.probabilities;
    const maxProb = Math.max(...probs);
    const maxIndex = probs.indexOf(maxProb);

    let strength: 'STRONG' | 'MODERATE' | 'WEAK' = 'WEAK';
    if (maxProb > p.maxProbStrong) strength = 'STRONG';
    else if (maxProb > p.maxProbModerate) strength = 'MODERATE';

    const sortedProbs = [...probs].sort((a, b) => b - a);
    const topGap = sortedProbs[0] - sortedProbs[1];
    let recentRegimeChange = false;
    if (forward.midpointProbabilities && normalizedReturns.length >= p.halfWindowMin * 2) {
      const midpointIndex = forward.midpointProbabilities.indexOf(Math.max(...forward.midpointProbabilities));
      recentRegimeChange = midpointIndex !== maxIndex;
    }
    const isTransition = topGap < p.topGapThreshold && recentRegimeChange;

    let regimeName: 'BULL' | 'BEAR' | 'SIDEWAYS' | 'TRANSITION' = 'SIDEWAYS';
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (isTransition) {
      regimeName = 'TRANSITION';
    } else if (maxIndex === 0) {
      regimeName = 'BULL';
      direction = 'ALCISTA';
    } else if (maxIndex === 1) {
      regimeName = 'BEAR';
      direction = 'BAJISTA';
    }

    const entropy = this.calculateEntropy(probs);
    const maxEntropy = Math.log2(3);
    const entropyNormalized = Math.max(0, Math.min(1, entropy / maxEntropy));
    const stability = 1 - entropyNormalized;
    const confidence = Math.max(0, Math.min(100, (maxProb * 0.6 + stability * 0.4) * 100));
    const momentum = effectiveReturns.reduce((sum, value) => sum + value, 0) / effectiveReturns.length;

    if (![entropy, entropyNormalized, confidence, momentum, volatility].every(Number.isFinite)) return null;

    return {
      direction,
      confidence,
      value: maxIndex,
      metadata: {
        hmm_regime: regimeName,
        regime_strength: strength,
        probabilities: { bull: probs[0], bear: probs[1], sideways: probs[2] },
        entropy: Number(entropy.toFixed(6)),
        entropy_normalized: Number(entropyNormalized.toFixed(6)),
        isTransition,
        volatility_context: Number(volatility.toFixed(8)),
        momentum_context: Number(momentum.toFixed(8)),
        model_type: 'math_hmm_regime_v2',
      },
    } as ModelPrediction;
  }

  update(): void {}
  release(): void {}
}
