import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction
} from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: GARCHModel
// ID: math_garch_volatility | Capa: C3 | Versión: 2.2.0
//
// GARCH(1,1) con Variance Targeting dinámico.
//
// MISMA FORMULACIÓN PARA M5, M15 Y H1.
// La temporalidad depende exclusivamente de los datos recibidos.
//
// REPARACIONES:
// 1. Validación estricta de cierres y parámetros.
// 2. alpha0 documentado como legado: se utiliza variance targeting.
// 3. Inicialización con período de calentamiento.
// 4. Serie histórica de volatilidad condicional alineada con retornos.
// 5. Z-score nulo si su desviación estándar es cero.
// 6. Sin epsilon artificial en denominadores.
// 7. Metadata de volatilidad sin redondeo destructivo.
// 8. confidence documentada como heurística, no probabilidad.
// ============================================================================

export class GARCHModel implements IModel {
  id = 'math_garch_volatility';
  name = 'GARCH(1,1) (Volatilidad Real)';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Volatility';
  version = '2.2.0';
  status: 'active' | 'inactive' = 'active';

  parameters = {
    // Legado por compatibilidad.
    // El intercepto efectivo se calcula mediante variance targeting.
    alpha0: 0.00001,
    alpha1: 0.1,
    beta1: 0.85
  };

  metadata = { category: 'volatility' };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    validateModelCategory(this);

    const WINDOW = 120;
    const WARMUP = 20;

    if (!Array.isArray(data) || data.length < WARMUP + 2) {
      return null;
    }

    const { alpha1, beta1 } = this.parameters;

    if (
      !Number.isFinite(alpha1) ||
      !Number.isFinite(beta1) ||
      alpha1 < 0 ||
      beta1 < 0 ||
      alpha1 + beta1 >= 1
    ) {
      return null;
    }

    // Utiliza como máximo las últimas 120 velas recibidas desde el router.
    const recentData = data.slice(-WINDOW);
    const closes = recentData.map(d => Number(d?.close));

    // No calcular retornos con precios inválidos.
    if (
      closes.length < WARMUP + 2 ||
      closes.some(price => !Number.isFinite(price) || price <= 0)
    ) {
      return null;
    }

    const returns: number[] = [];

    for (let i = 1; i < closes.length; i++) {
      const value = Math.log(closes[i] / closes[i - 1]);

      if (!Number.isFinite(value)) return null;

      returns.push(value);
    }

    const N = returns.length;
    if (N <= WARMUP) return null;

    // Media de los retornos del bloque.
    const mu = returns.reduce((a, b) => a + b, 0) / N;
    const epsilons = returns.map(r => r - mu);

    // Inicialización: varianza muestral del período de calentamiento.
    const warmupResiduals = epsilons.slice(0, WARMUP);

    const varianceBase =
      warmupResiduals.reduce(
        (acc, value) => acc + value * value,
        0
      ) / WARMUP;

    if (!Number.isFinite(varianceBase) || varianceBase <= 0) {
      return null;
    }

    // Variance Targeting:
    // omega = varianza_base × (1 - alpha1 - beta1)
    const omega = varianceBase * (1 - alpha1 - beta1);

    if (!Number.isFinite(omega) || omega <= 0) {
      return null;
    }

    let currentVariance = varianceBase;

    const volatilities: number[] = [];

    // Serie alineada con los retornos posteriores al calentamiento.
    const conditionalVolatilitySeries: Array<{
      time: any;
      return: number;
      sigma: number;
      standardized_return: number;
    }> = [];

    for (let i = 0; i < N; i++) {
      if (
        !Number.isFinite(currentVariance) ||
        currentVariance <= 0
      ) {
        return null;
      }

      // h_i es la varianza condicional utilizada para el retorno i.
      const sigma = Math.sqrt(currentVariance);

      if (!Number.isFinite(sigma) || sigma <= 0) {
        return null;
      }

      // No se utilizan observaciones del calentamiento en FHS.
      if (i >= WARMUP) {
        volatilities.push(sigma);

        conditionalVolatilitySeries.push({
          time: recentData[i + 1]?.time ?? null,
          return: returns[i],
          sigma,
          standardized_return: epsilons[i] / sigma
        });
      }

      // Recursión GARCH(1,1).
      currentVariance =
        omega +
        alpha1 * epsilons[i] * epsilons[i] +
        beta1 * currentVariance;
    }

    if (volatilities.length < 2) return null;

    // Última volatilidad condicional observada.
    const sigma_actual = volatilities[volatilities.length - 1];

    const sigma_previa =
      volatilities[volatilities.length - 2];

    // Pronóstico de volatilidad para el siguiente retorno.
    const volatility_forecast = Math.sqrt(currentVariance);

    if (
      !Number.isFinite(sigma_actual) ||
      !Number.isFinite(volatility_forecast) ||
      volatility_forecast <= 0
    ) {
      return null;
    }

    // Z-score de la volatilidad condicional dentro de la serie calculada.
    const meanVolatility =
      volatilities.reduce((a, b) => a + b, 0) /
      volatilities.length;

    const varianceVolatility =
      volatilities.reduce(
        (acc, value) =>
          acc + Math.pow(value - meanVolatility, 2),
        0
      ) / volatilities.length;

    const stdVolatility = Math.sqrt(varianceVolatility);

    // Si la desviación es cero, el Z-score no está definido.
    const volatility_z =
      stdVolatility > 0
        ? (sigma_actual - meanVolatility) / stdVolatility
        : null;

    // Clasificación de régimen.
    type GarchRegime =
      | 'EXTREME_VOLATILITY'
      | 'HIGH_VOLATILITY'
      | 'LOW_VOLATILITY'
      | 'SQUEEZE'
      | 'NORMAL'
      | 'UNCLASSIFIED';

    let regime: GarchRegime = 'UNCLASSIFIED';

    if (volatility_z !== null) {
      if (volatility_z > 2) {
        regime = 'EXTREME_VOLATILITY';
      } else if (volatility_z > 1) {
        regime = 'HIGH_VOLATILITY';
      } else if (volatility_z < -2) {
        regime = 'SQUEEZE';
      } else if (volatility_z < -1) {
        regime = 'LOW_VOLATILITY';
      } else {
        regime = 'NORMAL';
      }
    }

    // Dinámica de volatilidad.
    const volatilityMomentum = sigma_actual - sigma_previa;
    const phaseThreshold = meanVolatility * 0.05;

    let phase: 'EXPANSION' | 'CONTRACTION' | 'STABLE' = 'STABLE';

    if (volatilityMomentum > phaseThreshold) {
      phase = 'EXPANSION';
    } else if (volatilityMomentum < -phaseThreshold) {
      phase = 'CONTRACTION';
    }

    // Puntuación heurística de compatibilidad.
    // No representa una probabilidad estadística calibrada.
    const modelStability =
      1 - Math.abs(alpha1 + beta1 - 0.9);

    const volatilityClarity =
      volatility_z === null
        ? 0
        : 1 - Math.min(1, Math.abs(volatility_z) / 3);

    const regimeStrength =
      volatility_z === null
        ? 0
        : Math.abs(volatility_z);

    const rawConfidence =
      modelStability * 0.4 +
      volatilityClarity * 0.4 +
      regimeStrength * 0.2;

    const confidence = Math.min(
      100,
      Math.max(0, rawConfidence * 100)
    );

    return {
      direction: 'LATERAL',
      confidence,
      value: sigma_actual,

      metadata: {
        // Campos principales.
        volatility: sigma_actual,
        volatility_z,
        garch_regime: regime,
        phase,
        volatility_forecast,

        // Serie para GARCH Filtered Historical Simulation.
        // Cada elemento corresponde al retorno de su timestamp.
        conditional_volatility_series:
          conditionalVolatilitySeries,

        // Compatibilidad temporal.
        // No utilizar como medida independiente de riesgo.
        risk_level:
          volatility_z === null
            ? null
            : Math.abs(volatility_z),

        // Trazabilidad.
        model_type: 'math_garch_volatility',
        model_version: '2.2.0',
        variance_targeting: true,
        warmup_period: WARMUP,
        estimation_window: recentData.length,
        conditional_observations: volatilities.length,
        confidence_type: 'HEURISTIC_NOT_PROBABILITY'
      }
    };
  }

  update(newData: any) {}

  release(): void {}
}