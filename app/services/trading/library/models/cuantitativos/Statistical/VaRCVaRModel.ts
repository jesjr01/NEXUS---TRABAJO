
import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction
} from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: VaRCVaRModel
// ID: math_var_cvar_risk | Capa: C3 | Versión: 2.0.0
//
// METODOLOGÍA: GARCH FILTERED HISTORICAL SIMULATION (FHS)
//
// MISMA FÓRMULA PARA M5, M15 Y H1.
// Los datos de cada temporalidad se procesan independientemente.
//
// CONTRATO GARCH:
// La última vela debe recibir:
//   sigma_forecast: pronóstico de volatilidad del siguiente retorno.
//   conditional_volatility_series: [
//     { time, return, sigma, standardized_return }
//   ]
//
// La serie debe proceder del GARCH y estar alineada por timestamp.
//
// CONVENCIÓN DE SIGNOS:
//   VaR  = pérdida positiva.
//   CVaR = retorno medio de cola, negativo.
//
// ============================================================================

export class VaRCVaRModel implements IModel {
  id = 'math_var_cvar_risk';
  name = 'VaR / CVaR (Filtered Historical Simulation)';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version = '2.0.0';
  status: 'active' | 'inactive' = 'active';

  parameters = {
    confidenceLevel: 0.95
  };

  metadata = { category: 'risk' };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    validateModelCategory(this);

    // ------------------------------------------------------------
    // 1. VALIDACIÓN DE ENTRADA
    // ------------------------------------------------------------

    const WINDOW = 200;
    const MIN_OBSERVATIONS = 50;
    const MIN_TAIL_OBSERVATIONS = 5;

    if (!Array.isArray(data) || data.length < MIN_OBSERVATIONS + 1) {
      return null;
    }

    const confidenceLevel = this.parameters.confidenceLevel;

    if (![0.90, 0.95, 0.99].includes(confidenceLevel)) {
      return null;
    }

    // Procesa el array completo recibido desde el router
    const recentData = data;

    const closes = recentData.map(d => Number(d?.close));

    if (
      closes.some(
        price => !Number.isFinite(price) || price <= 0
      )
    ) {
      return null;
    }

    // ------------------------------------------------------------
    // 2. RETORNOS LOGARÍTMICOS CON TIMESTAMP
    // ------------------------------------------------------------

    const returnsByTime = new Map<string, number>();

    for (let i = 1; i < closes.length; i++) {
      const time = recentData[i]?.time;

      if (time === undefined || time === null) {
        return null;
      }

      const key = String(time);

      if (returnsByTime.has(key)) {
        return null;
      }

      const value = Math.log(closes[i] / closes[i - 1]);

      if (!Number.isFinite(value)) {
        return null;
      }

      returnsByTime.set(key, value);
    }

    // ------------------------------------------------------------
    // 3. RECUPERAR SALIDAS GARCH
    //
    // La serie debe ser suministrada por el puente GARCH.
    // No se reconstruyen volatilidades históricas artificialmente.
    // ------------------------------------------------------------

    const lastCandle = recentData[recentData.length - 1];

    const garchSeries =
      lastCandle?.conditional_volatility_series ??
      lastCandle?.garch_metadata?.conditional_volatility_series ??
      lastCandle?.garch?.metadata?.conditional_volatility_series;

    const sigmaForecast = Number(
      lastCandle?.sigma_forecast ??
      lastCandle?.garch_metadata?.volatility_forecast ??
      lastCandle?.garch?.metadata?.volatility_forecast
    );

    if (
      !Array.isArray(garchSeries) ||
      !Number.isFinite(sigmaForecast) ||
      sigmaForecast <= 0
    ) {
      return null;
    }

    // ------------------------------------------------------------
    // 4. ALINEACIÓN TEMPORAL Y RESIDUOS ESTANDARIZADOS
    //
    // z_t = epsilon_t / sigma_t
    //
    // Se comprueba que cada retorno GARCH corresponda al mismo
    // timestamp y retorno de la serie de precios.
    // ------------------------------------------------------------

    const standardizedResiduals: number[] = [];
    const usedTimestamps = new Set<string>();

    for (const item of garchSeries) {
      if (
        item?.time === undefined ||
        item?.time === null
      ) {
        return null;
      }

      const key = String(item.time);

      if (usedTimestamps.has(key)) {
        return null;
      }

      const observedReturn = returnsByTime.get(key);

      const garchReturn = Number(item.return);
      const sigma = Number(item.sigma);
      const standardizedReturn = Number(item.standardized_return);

      if (
        observedReturn === undefined ||
        !Number.isFinite(garchReturn) ||
        !Number.isFinite(sigma) ||
        sigma <= 0 ||
        !Number.isFinite(standardizedReturn)
      ) {
        return null;
      }

      // Evita mezclar retornos de timestamps distintos.
      const tolerance = 1e-10;

      if (Math.abs(observedReturn - garchReturn) > tolerance) {
        return null;
      }

      usedTimestamps.add(key);
      standardizedResiduals.push(standardizedReturn);
    }

    if (standardizedResiduals.length < MIN_OBSERVATIONS) {
      return null;
    }

    // ------------------------------------------------------------
    // 5. FILTRAR MUESTRAS VÁLIDAS
    // ------------------------------------------------------------

    if (
      standardizedResiduals.some(
        value => !Number.isFinite(value)
      )
    ) {
      return null;
    }

    const sortedResiduals = [...standardizedResiduals]
      .sort((a, b) => a - b);

    // Probabilidad de cola izquierda.
    const alpha = 1 - confidenceLevel;

    // Número de observaciones que representan la cola empírica.
    const tailCount = Math.ceil(
      alpha * sortedResiduals.length
    );

    if (tailCount < MIN_TAIL_OBSERVATIONS) {
      return null;
    }

    // ------------------------------------------------------------
    // 6. VAR FHS
    //
    // q_alpha = cuantil empírico de residuos estandarizados.
    //
    // VaR = -sigma_forecast * q_alpha
    // ------------------------------------------------------------

    const quantileIndex = tailCount - 1;
    const standardizedQuantile = sortedResiduals[quantileIndex];

    if (
      !Number.isFinite(standardizedQuantile) ||
      standardizedQuantile >= 0
    ) {
      return null;
    }

    const VaR = -sigmaForecast * standardizedQuantile;

    // ------------------------------------------------------------
    // 7. CVAR / EXPECTED SHORTFALL FHS
    //
    // ES = media de los residuos de la cola izquierda.
    //
    // CVaR = sigma_forecast * media(z_tail)
    //
    // Se utiliza exactamente la misma muestra de cola que define
    // el cuantil empírico. No hay fallback ni multiplicador.
    // ------------------------------------------------------------

    const tailResiduals = sortedResiduals.slice(0, tailCount);

    const tailMean =
      tailResiduals.reduce((sum, value) => sum + value, 0) /
      tailCount;

    const CVaR = sigmaForecast * tailMean;

    if (
      !Number.isFinite(VaR) ||
      VaR <= 0 ||
      !Number.isFinite(CVaR) ||
      CVaR >= 0
    ) {
      return null;
    }

    // ------------------------------------------------------------
    // 8. CURTOSIS DESCRIPTIVA DE RESIDUOS ESTANDARIZADOS
    //
    // Curtosis de Pearson:
    // E[(z - mean)^4] / variance^2
    //
    // No modifica VaR ni CVaR.
    // ------------------------------------------------------------

    const residualMean =
      standardizedResiduals.reduce((a, b) => a + b, 0) /
      standardizedResiduals.length;

    const residualVariance =
      standardizedResiduals.reduce(
        (sum, value) =>
          sum + Math.pow(value - residualMean, 2),
        0
      ) / standardizedResiduals.length;

    let kurtosis: number | null = null;

    if (residualVariance > 0) {
      const fourthMoment =
        standardizedResiduals.reduce(
          (sum, value) =>
            sum + Math.pow(value - residualMean, 4),
          0
        ) / standardizedResiduals.length;

      const calculatedKurtosis =
        fourthMoment / Math.pow(residualVariance, 2);

      if (Number.isFinite(calculatedKurtosis)) {
        kurtosis = calculatedKurtosis;
      }
    }

    // ------------------------------------------------------------
    // 9. RATIO CVAR / SIGMA
    //
    // Indicador descriptivo del tamaño de la cola respecto
    // a la volatilidad pronosticada.
    // ------------------------------------------------------------

    const cvar_sigma_ratio = Math.abs(CVaR) / sigmaForecast;

    if (!Number.isFinite(cvar_sigma_ratio)) {
      return null;
    }

    // ------------------------------------------------------------
    // 10. ESTADO DE RIESGO
    //
    // No se conservan umbrales absolutos EURUSD M5.
    // No existe calibración universal validada todavía.
    // ------------------------------------------------------------

    const risk_regime = 'UNCLASSIFIED';

    // Compatibilidad temporal.
    // No se infiere tail_risk mediante un umbral arbitrario.
    const tail_risk = null;

    // ------------------------------------------------------------
    // 11. CALIDAD DE MUESTRA
    //
    // Indicador de cobertura muestral, NO probabilidad
    // ni confianza estadística calibrada.
    // ------------------------------------------------------------

    const sampleCoverage = Math.min(
      100,
      (standardizedResiduals.length / 200) * 100
    );

    const confidence = sampleCoverage;

    // ------------------------------------------------------------
    // 12. OUTPUT
    // ------------------------------------------------------------

    return {
      direction: 'LATERAL',
      confidence: Number(confidence.toFixed(2)),
      value: CVaR,

      metadata: {
        // Riesgo FHS.
        VaR,
        CVaR,
        sigma_used: sigmaForecast,

        // Distribución de residuos filtrados.
        kurtosis,
        cvar_sigma_ratio,

        // Trazabilidad metodológica.
        confidence_level: confidenceLevel,
        tail_probability: alpha,
        tail_observations: tailCount,
        standardized_observations: standardizedResiduals.length,

        // Clasificación pendiente de calibración.
        risk_regime,
        tail_risk,

        // Estado y método.
        data_status: 'VALID',
        risk_method: 'GARCH_FILTERED_HISTORICAL_SIMULATION',
        model_type: 'math_var_cvar_risk',
        model_version: '2.0.0',

        // confidence representa cobertura muestral.
        confidence_type: 'SAMPLE_COVERAGE_NOT_PROBABILITY'
      }
    };
  }

  update(newData: any): void {}

  release(): void {}
}
