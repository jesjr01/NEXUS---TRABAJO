import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

/**
 * ============================================================================
 * KalmanTrendV2Model — Filtro Kalman escalar de nivel de precio
 * ============================================================================
 * ID: math_kalman_trend_v2
 * CAPA: C3 | DOMINIO: cuantitativos | CATEGORÍA: Trend
 * VERSIÓN: 2.3.0
 *
 * REPARACIÓN MATEMÁTICA 2026-11-17
 * ---------------------------------------------------------------------------
 * 1) Q/R/P ahora están en unidades coherentes de precio^2.
 *    - Q = baseQ * stateScale^2 * volatilityFactor^2
 *    - R = baseR * measurementScale^2
 *    - La mayor volatilidad relativa aumenta Q y permite más adaptación.
 *    - R no disminuye artificialmente cuando sube la volatilidad.
 *
 * 2) La covarianza posterior usa la forma Joseph escalar:
 *    P = (1-KH)^2 * P_pred + K^2 * R
 *    para preservar mejor su no negatividad frente a redondeo numérico.
 *
 * 3) velocity siempre es desplazamiento medio por barra sobre 5 intervalos.
 *    prev_velocity usa exactamente el mismo horizonte. acceleration compara
 *    ambas velocidades en la misma escala temporal.
 *
 * 4) La ventana reactiva exige sus 50 observaciones reales y usa el mismo
 *    estimador que el filtro principal; ya no puede indexar ATR negativamente.
 *
 * 5) metadata.covariance conserva el nombre y el rango [0,1], pero ahora es
 *    una razón de incertidumbre adimensional: P / (P + state^2), no una
 *    covarianza bruta recortada arbitrariamente a [0,1].
 *
 * Se preservan la identidad, el filtro escalar, las ventanas 75/50, los
 * parámetros por defecto, los umbrales de tendencia y el contrato de salida.
 * Los parámetros y umbrales siguen requiriendo calibración empírica; no se
 * presentan como óptimos ni como probabilidades calibradas.
 * ============================================================================
 */

interface KalmanParameters {
  F: number;
  H: number;
  baseQ: number;
  baseR: number;
}

interface KalmanResult {
  state: number;
  covariance: number;
  history: number[];
}

const MAIN_WINDOW = 75;
const REACTIVE_WINDOW = 50;
const MIN_OBSERVATIONS = REACTIVE_WINDOW;
const VELOCITY_LAG = 5;
const VOLATILITY_SCALE = 1000;
const MIN_VOLATILITY_FACTOR = 0.1;
const MAX_VOLATILITY_FACTOR = 10;

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isValidParameters(parameters: KalmanParameters): boolean {
  if (!parameters || typeof parameters !== 'object') return false;
  return Number.isFinite(parameters.F)
    && parameters.F > 0
    && Number.isFinite(parameters.H)
    && parameters.H > 0
    && isFinitePositive(parameters.baseQ)
    && isFinitePositive(parameters.baseR);
}

/**
 * Ejecuta el mismo filtro Kalman escalar en cualquier ventana recibida.
 * close: medición de precio; ATR: escala la incertidumbre del proceso.
 */
function runScalarKalman(
  closes: number[],
  atrs: number[],
  parameters: KalmanParameters
): KalmanResult | null {
  if (closes.length < 2 || closes.length !== atrs.length) return null;
  if (!isValidParameters(parameters)) return null;

  const firstClose = closes[0];
  if (!isFinitePositive(firstClose)) return null;

  const { F, H, baseQ, baseR } = parameters;

  // El primer estado representa el precio latente observado: z = H*x.
  let state = firstClose / H;
  const initialStateScale = Math.abs(state);
  let P = baseR * initialStateScale * initialStateScale;
  if (!Number.isFinite(state) || !isFinitePositive(P)) return null;

  const history: number[] = [state];

  for (let i = 1; i < closes.length; i++) {
    const z = closes[i];
    const atr = atrs[i];

    if (!isFinitePositive(z) || !isFinitePositive(atr)) return null;

    const stateScale = z / H;
    const relativeVolatility = (atr / z) * VOLATILITY_SCALE;
    if (!isFinitePositive(stateScale) || !Number.isFinite(relativeVolatility)) return null;

    const volatilityFactor = Math.max(
      MIN_VOLATILITY_FACTOR,
      Math.min(MAX_VOLATILITY_FACTOR, relativeVolatility)
    );

    // Q y R son varianzas: ambas tienen unidades de precio^2.
    // La volatilidad escala la desviación del proceso; por eso Q escala
    // con el cuadrado del factor. R mantiene el ruido relativo de medición.
    const Q = baseQ * stateScale * stateScale * volatilityFactor * volatilityFactor;
    const R = baseR * z * z;

    const statePred = F * state;
    const PPred = F * P * F + Q;
    const innovationVariance = H * PPred * H + R;

    if (
      !Number.isFinite(Q) || Q <= 0
      || !Number.isFinite(R) || R <= 0
      || !Number.isFinite(statePred)
      || !Number.isFinite(PPred) || PPred < 0
      || !Number.isFinite(innovationVariance) || innovationVariance <= 0
    ) {
      return null;
    }

    const K = (PPred * H) / innovationVariance;
    const innovation = z - H * statePred;
    const updatedState = statePred + K * innovation;

    // Forma Joseph (escalar), algebraicamente equivalente en el caso óptimo,
    // con mejor comportamiento numérico para la covarianza posterior.
    const oneMinusKH = 1 - K * H;
    const updatedP = oneMinusKH * oneMinusKH * PPred + K * K * R;

    if (!Number.isFinite(K) || !Number.isFinite(updatedState)) return null;
    if (!Number.isFinite(updatedP) || updatedP < 0) return null;

    state = updatedState;
    P = updatedP;
    history.push(state);
  }

  return { state, covariance: P, history };
}

/**
 * Convierte P (precio^2) en una razón de incertidumbre adimensional [0,1).
 * No es una probabilidad ni una medida de confianza calibrada.
 */
function normalizeCovariance(P: number, state: number): number {
  const stateVarianceScale = state * state;
  const denominator = P + stateVarianceScale;
  if (!Number.isFinite(P) || P < 0 || !isFinitePositive(stateVarianceScale)
    || !isFinitePositive(denominator)) {
    return NaN;
  }
  return P / denominator;
}

export class KalmanTrendV2Model implements IModel {
  id = 'math_kalman_trend_v2';
  name = 'Kalman Trend Filter v2';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Trend';
  version = '2.3.0';
  status: 'active' | 'inactive' = 'active';
  parameters: KalmanParameters = {
    F: 1,
    H: 1,
    baseQ: 0.00001,
    baseR: 0.01
  };
  metadata = { category: 'trend' };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    validateModelCategory(this);

    if (!Array.isArray(data) || data.length < MIN_OBSERVATIONS) {
      return null;
    }

    if (!isValidParameters(this.parameters)) return null;

    // Procesa el array completo recibido desde el router
    const recentData = data;

    const closes: number[] = [];
    const atrs: number[] = [];

    for (const candle of recentData) {
      if (!candle || typeof candle !== 'object') return null;
      if (!isFinitePositive(candle.close) || !isFinitePositive(candle.atr)) return null;
      closes.push(candle.close);
      atrs.push(candle.atr);
    }

    const mainResult = runScalarKalman(closes, atrs, this.parameters);
    if (!mainResult || mainResult.history.length !== recentData.length) return null;

    // Filtro reactivo independiente: vuelve a ejecutar el mismo modelo sobre
    // exactamente las últimas 50 observaciones, con su propia inicialización.
    const reactiveCloses = closes.slice(-REACTIVE_WINDOW);
    const reactiveAtrs = atrs.slice(-REACTIVE_WINDOW);
    if (reactiveCloses.length !== REACTIVE_WINDOW || reactiveAtrs.length !== REACTIVE_WINDOW) {
      return null;
    }

    const reactiveResult = runScalarKalman(
      reactiveCloses,
      reactiveAtrs,
      this.parameters
    );
    if (!reactiveResult) return null;

    const currentPrice = closes[closes.length - 1];
    const currentATR = atrs[atrs.length - 1];

    // Pendiente media por barra sobre cinco intervalos. La velocidad previa
    // emplea el mismo horizonte para que acceleration compare unidades iguales.
    const history = mainResult.history;
    if (history.length <= VELOCITY_LAG + 1) return null;

    const last = history.length - 1;
    const velocity = (history[last] - history[last - VELOCITY_LAG]) / VELOCITY_LAG;
    const prevVelocity = (
      history[last - 1] - history[last - 1 - VELOCITY_LAG]
    ) / VELOCITY_LAG;
    const acceleration = velocity - prevVelocity;

    if (!Number.isFinite(velocity) || !Number.isFinite(prevVelocity)
      || !Number.isFinite(acceleration)) {
      return null;
    }

    const statePriceScale = currentPrice / this.parameters.H;
    const normalizedVelocity = Math.abs(velocity) / statePriceScale;

    let trend_strength: 'fuerte' | 'media' | 'débil' = 'débil';
    if (normalizedVelocity > 0.0002) trend_strength = 'fuerte';
    else if (normalizedVelocity > 0.00008) trend_strength = 'media';

    let regime: 'TREND' | 'WEAK' | 'TRANSITION' = 'TRANSITION';
    const velocityIncreased = Math.abs(velocity) > Math.abs(prevVelocity);

    if (velocityIncreased && velocity * acceleration > 0) {
      regime = 'TREND';
    } else if (!velocityIncreased && velocity * acceleration < 0) {
      regime = 'WEAK';
    }

    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    const threshold = (currentATR / this.parameters.H) * 0.10;

    if (velocity > threshold) {
      direction = 'ALCISTA';
    } else if (velocity < -threshold) {
      direction = 'BAJISTA';
    }

    const mainNormalizedCovariance = normalizeCovariance(
      mainResult.covariance,
      mainResult.state
    );
    const reactiveNormalizedCovariance = normalizeCovariance(
      reactiveResult.covariance,
      reactiveResult.state
    );

    if (!Number.isFinite(mainNormalizedCovariance)
      || !Number.isFinite(reactiveNormalizedCovariance)) {
      return null;
    }

    const stabilityScore = 1 - mainNormalizedCovariance;
    const sameNonZeroDirection = Math.sign(velocity) !== 0
      && Math.sign(velocity) === Math.sign(prevVelocity);
    const consistencyScore = sameNonZeroDirection ? 1 : 0.2;
    const strengthScore = trend_strength === 'fuerte'
      ? 1
      : (trend_strength === 'media' ? 0.7 : 0.3);

    const confidence = (
      stabilityScore * 0.4
      + consistencyScore * 0.4
      + strengthScore * 0.2
    ) * 100;

    if (!Number.isFinite(confidence) || !Number.isFinite(mainResult.state)) return null;

    return {
      direction,
      confidence: Math.max(0, Math.min(100, confidence)),
      value: mainResult.state,
      metadata: {
        // Contrato estable: razón de covarianza reactiva normalizada [0,1).
        covariance: reactiveNormalizedCovariance,

        // Campos conservados por retrocompatibilidad.
        velocity,
        acceleration,
        trend_strength,
        regime,
        kalmanLine: mainResult.state,

        model_type: 'math_kalman_trend_v2'
      }
    } as ModelPrediction;
  }

  update(_newData: any): void {}

  release(): void {}
}
