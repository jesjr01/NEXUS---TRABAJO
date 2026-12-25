import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

/**
 * ============================================================================
 * HurstExponentModel — Hurst Exponent (Market Memory)
 * ============================================================================
 * ID: math_hurst_memory
 * CAPA: 3 (Cuantitativos) | DOMINIO: cuantitativos | CATEGORÍA: Statistical
 * VERSIÓN: 1.3.0
 *
 * PROPÓSITO:
 * Estimar la persistencia estadística de los retornos mediante DFA-1.
 *
 * DISEÑO:
 * - Motor matemático puro: no conoce instrumento, temporalidad ni estrategia.
 * - Recibe una serie de velas y utiliza únicamente sus cierres.
 * - Trabaja con retornos logarítmicos, no con niveles de precio.
 * - Ventana máxima: 150 observaciones (configuración de muestreo, no
 *   especialización temporal).
 * - DFA con segmentación desde ambos extremos.
 *
 * INTERPRETACIÓN:
 * H > 0.55: persistencia de retornos.
 * H < 0.45: antipersistencia de retornos.
 * 0.45 <= H <= 0.55: comportamiento compatible con ausencia de memoria
 *                    lineal de largo alcance (referencia H=0.5).
 *
 * IMPORTANTE:
 * - H no proporciona dirección alcista/bajista.
 * - confidence es un score heurístico de ajuste/cobertura, no probabilidad.
 * - La estimación requiere validación empírica fuera de muestra para cada
 *   uso y temporalidad; no existe garantía estadística universal por código.
 * ============================================================================
 */

type HurstRegime = 'TRENDING' | 'MEAN_REVERT' | 'RANDOM' | 'TRANSITION';

interface DFAResult {
  H: number;
  localHursts: number[];
  rSquared: number;
  scaleCoverage: number;
}

export class HurstExponentModel implements IModel {
  id = 'math_hurst_memory';
  name = 'Hurst Exponent (Market Memory)';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version = '1.3.0';
  status: 'active' | 'inactive' = 'active';

  // minPeriod expresa retornos requeridos, no número de velas.
  parameters = { minPeriod: 100 };
  metadata = { category: 'complexity' };

  private readonly WINDOW = 150;

  load() {}

  predict(data: any[]): ModelPrediction | null {
    validateModelCategory(this);

    if (!Array.isArray(data) || data.length < this.parameters.minPeriod + 1) {
      return null;
    }

    // Procesa el array completo recibido desde el router
    const recentData = data;

    const closes: number[] = [];
    for (const candle of recentData) {
      const close = candle?.close;
      if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) {
        return null;
      }
      closes.push(close);
    }

    const returns: number[] = [];
    for (let i = 1; i < closes.length; i++) {
      const value = Math.log(closes[i] / closes[i - 1]);
      if (!Number.isFinite(value)) return null;
      returns.push(value);
    }

    if (returns.length < this.parameters.minPeriod) return null;

    const dfaResult = HurstExponentModel.computeDFA(returns);
    if (dfaResult === null) return null;

    const { H, localHursts, rSquared, scaleCoverage } = dfaResult;

    // La varianza se calcula con pendientes locales sin truncarlas.
    const meanLocalH = localHursts.reduce((sum, value) => sum + value, 0) /
      localHursts.length;
    const hurstVariance = localHursts.reduce(
      (sum, value) => sum + (value - meanLocalH) ** 2,
      0
    ) / localHursts.length;

    if (!Number.isFinite(hurstVariance) || hurstVariance < 0) return null;

    // Score acotado y monótono: mayor dispersión local implica menor estabilidad.
    const stability = 1 / (1 + hurstVariance);

    let regime: HurstRegime = 'RANDOM';
    if (H > 0.55) regime = 'TRENDING';
    else if (H < 0.45) regime = 'MEAN_REVERT';

    const meanPrice = closes.reduce((sum, value) => sum + value, 0) /
      closes.length;
    const meanReturn = returns.reduce((sum, value) => sum + value, 0) /
      returns.length;
    const stdReturns = Math.sqrt(
      returns.reduce((sum, value) => sum + (value - meanReturn) ** 2, 0) /
      returns.length
    );

    if (
      !Number.isFinite(meanPrice) ||
      !Number.isFinite(stdReturns) ||
      !Number.isFinite(stability)
    ) {
      return null;
    }

    // Score heurístico de calidad del ajuste y cobertura; no es probabilidad.
    const confidence = Math.max(
      0,
      Math.min(100, 100 * rSquared * scaleCoverage)
    );

    return {
      // Hurst no contiene información direccional.
      direction: 'LATERAL',
      confidence,
      value: H,
      metadata: {
        hurst: Number(H.toFixed(4)),
        hurst_regime: regime,
        hurst_variance: Number(hurstVariance.toFixed(6)),
        stability: Number(stability.toFixed(4)),
        mean_price: Number(meanPrice.toFixed(6)),
        std_returns: Number(stdReturns.toFixed(8)),
        model_type: 'math_hurst_memory'
      }
    };
  }

  update(_newData: any): void {}

  release(): void {}

  /**
   * DFA de primer orden (DFA-1).
   *
   * Para cada escala s:
   * 1. Divide el perfil acumulado en segmentos desde el inicio.
   * 2. Repite la segmentación desde el final para incorporar el residuo.
   * 3. Elimina una tendencia lineal en cada segmento.
   * 4. Calcula F(s) como raíz de la media de las varianzas residuales.
   * 5. Estima H como pendiente OLS de log(F(s)) frente a log(s).
   */
  private static computeDFA(returns: number[]): DFAResult | null {
    const N = returns.length;
    if (
      !Array.isArray(returns) ||
      N < 100 ||
      returns.some(value => !Number.isFinite(value))
    ) {
      return null;
    }

    const meanReturn = returns.reduce((sum, value) => sum + value, 0) / N;
    if (!Number.isFinite(meanReturn)) return null;

    const profile: number[] = [];
    let cumulative = 0;
    for (const value of returns) {
      cumulative += value - meanReturn;
      if (!Number.isFinite(cumulative)) return null;
      profile.push(cumulative);
    }

    const minScale = 8;
    const maxScale = Math.floor(N / 4);
    if (maxScale <= minScale) return null;

    const requestedScaleCount = 12;
    const scales: number[] = [];
    for (let i = 0; i < requestedScaleCount; i++) {
      const scale = Math.round(
        minScale * Math.pow(maxScale / minScale, i / (requestedScaleCount - 1))
      );
      if (scale >= minScale && scale <= maxScale && !scales.includes(scale)) {
        scales.push(scale);
      }
    }
    scales.sort((a, b) => a - b);

    const logScales: number[] = [];
    const logFluctuations: number[] = [];

    const segmentVariance = (start: number, scale: number): number | null => {
      let sumX = 0;
      let sumY = 0;
      let sumXY = 0;
      let sumX2 = 0;

      for (let k = 0; k < scale; k++) {
        const x = k;
        const y = profile[start + k];
        sumX += x;
        sumY += y;
        sumXY += x * y;
        sumX2 += x * x;
      }

      const denominator = scale * sumX2 - sumX * sumX;
      if (!Number.isFinite(denominator) || denominator <= 0) return null;

      const slope = (scale * sumXY - sumX * sumY) / denominator;
      const intercept = (sumY - slope * sumX) / scale;
      if (!Number.isFinite(slope) || !Number.isFinite(intercept)) return null;

      let residualSumSquares = 0;
      for (let k = 0; k < scale; k++) {
        const residual = profile[start + k] - (slope * k + intercept);
        residualSumSquares += residual * residual;
      }

      const variance = residualSumSquares / scale;
      return Number.isFinite(variance) && variance >= 0 ? variance : null;
    };

    for (const scale of scales) {
      const segmentsPerDirection = Math.floor(N / scale);
      if (segmentsPerDirection < 4) continue;

      const variances: number[] = [];

      // Segmentación desde el comienzo.
      for (let segment = 0; segment < segmentsPerDirection; segment++) {
        const variance = segmentVariance(segment * scale, scale);
        if (variance !== null) variances.push(variance);
      }

      // Segmentación desde el final: incorpora el residuo de la primera pasada.
      for (let segment = 0; segment < segmentsPerDirection; segment++) {
        const start = N - (segment + 1) * scale;
        const variance = segmentVariance(start, scale);
        if (variance !== null) variances.push(variance);
      }

      if (variances.length < 8) continue;

      const fluctuation = Math.sqrt(
        variances.reduce((sum, value) => sum + value, 0) / variances.length
      );

      if (Number.isFinite(fluctuation) && fluctuation > 0) {
        logScales.push(Math.log(scale));
        logFluctuations.push(Math.log(fluctuation));
      }
    }

    if (logScales.length < 6) return null;

    const count = logScales.length;
    const meanX = logScales.reduce((sum, value) => sum + value, 0) / count;
    const meanY = logFluctuations.reduce((sum, value) => sum + value, 0) / count;

    let covariance = 0;
    let varianceX = 0;
    let ssTot = 0;

    for (let i = 0; i < count; i++) {
      const dx = logScales[i] - meanX;
      const dy = logFluctuations[i] - meanY;
      covariance += dx * dy;
      varianceX += dx * dx;
      ssTot += dy * dy;
    }

    if (
      !Number.isFinite(covariance) ||
      !Number.isFinite(varianceX) ||
      varianceX <= Number.EPSILON ||
      !Number.isFinite(ssTot) ||
      ssTot <= Number.EPSILON
    ) {
      return null;
    }

    const H = covariance / varianceX;
    if (!Number.isFinite(H) || H < 0 || H > 1) return null;

    const intercept = meanY - H * meanX;
    let ssResidual = 0;
    for (let i = 0; i < count; i++) {
      const predicted = H * logScales[i] + intercept;
      ssResidual += (logFluctuations[i] - predicted) ** 2;
    }

    const rawRSquared = 1 - ssResidual / ssTot;
    if (!Number.isFinite(rawRSquared)) return null;
    const rSquared = Math.max(0, Math.min(1, rawRSquared));

    const localHursts: number[] = [];
    for (let i = 1; i < count; i++) {
      const dx = logScales[i] - logScales[i - 1];
      if (dx > Number.EPSILON) {
        const localH = (logFluctuations[i] - logFluctuations[i - 1]) / dx;
        if (Number.isFinite(localH)) localHursts.push(localH);
      }
    }

    if (localHursts.length < 2) return null;

    const scaleCoverage = Math.max(0, Math.min(1, count / scales.length));

    return {
      H,
      localHursts,
      rSquared,
      scaleCoverage
    };
  }
}

