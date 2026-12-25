import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

/**
 * ZScoreEngineV1 — Motor Z-Score Institucional
 *
 * CAPA: 2 (Modelos Básicos)
 * DOMINIO: basic
 * CATEGORÍA: Basic
 * ID: math_basic_zscore_v1
 * VERSIÓN: 1.0.1
 *
 * RECONSTRUCCIÓN FORENSE:
 * - La versión antigua es la referencia semántica.
 * - Se conservan las fórmulas, ponderaciones, umbrales, clasificación,
 *   dirección, confianza y estructura de salida.
 * - Se preservan los ceros legítimos, incluidos los Z-scores cuando
 *   la desviación estándar es cero.
 * - No se fabrican volúmenes ni estadísticas cuando faltan datos.
 * - Se valida únicamente la ventana que participa en el cálculo.
 * - Si un dato requerido es inexistente o inválido, predict() devuelve null.
 *
 * ATR:
 * d.atr procede de la fuente existente de Capa 1 (Wilder SMMA).
 * Este motor no fabrica ni reconstruye ATR.
 *
 * FÓRMULAS CONSERVADAS:
 * z_price = (currentClose - meanClose) / stdClose; stdClose === 0 -> 0
 * atrScalingFactor = currentATR / meanATR
 * z_price_normalized = z_price * atrScalingFactor
 * z_atr = (currentATR - meanATR) / stdATR; stdATR === 0 -> 0
 * z_volume = (currentVolume - meanVolume) / stdVolume; stdVolume === 0 -> 0
 * stat_distance = z_price * max(0.5, abs(1 + z_atr))
 * pei = tanh(abs(z_price)*0.5 + abs(z_atr)*0.3 + abs(z_volume)*0.2)
 *
 * CASO MATEMÁTICO NO REPRESENTABLE:
 * Si meanATR === 0, la antigua implementación sustituía el factor ATR por 1.
 * Ese 1 no procede de los datos. Como z_price_normalized es un número
 * obligatorio en el contrato, no existe una salida completa honesta para
 * ese caso. process() lanza un error descriptivo y predict() devuelve null.
 * No se cambia el contrato para introducir null en un campo individual.
 */

export interface ZScoreInput {
  closes: number[];
  atr: number[];
  volumes: number[];
  window_period?: number;
}

export interface ZScoreOutput {
  z_price: number;
  z_price_normalized: number;
  z_atr: number;
  z_volume: number;
  stat_distance: number;
  pei: number;
  regime_state: 'RANGE' | 'NORMAL TREND' | 'EXTREME TREND' | 'STATISTICAL OUTLIER';
}

export class ZScoreEngineV1 implements IModel {
  id = 'math_basic_zscore_v1';
  name = 'Z-Score Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.1';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volatility' };
  parameters = {
    window_period: 20
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data) || data.length < this.parameters.window_period) {
      return null;
    }

    try {
      // Procesa el array completo recibido desde el router
      const windowData = data;

      const closes: number[] = [];
      const atr: number[] = [];
      const volumes: number[] = [];

      for (let i = 0; i < windowData.length; i++) {
        const candle = windowData[i];

        if (!candle || typeof candle !== 'object') {
          throw new Error(`Vela ausente o inválida en la ventana activa (${i}).`);
        }

        const close = candle.close;
        const atrValue = candle.atr;

        // ?? preserva el volumen real igual a cero.
        // Solo utiliza tick_volume cuando volume es null o undefined.
        const volume = candle.volume ?? candle.tick_volume;

        if (!ZScoreEngineV1.isValidNum(close)) {
          throw new Error(`Close ausente o inválido en la vela ${i}.`);
        }

        if (!ZScoreEngineV1.isValidNum(atrValue)) {
          throw new Error(`ATR ausente o inválido en la vela ${i}.`);
        }

        if (!ZScoreEngineV1.isValidNum(volume) || volume < 0) {
          throw new Error(`Volumen ausente o inválido en la vela ${i}.`);
        }

        closes.push(close);
        atr.push(atrValue);
        volumes.push(volume);
      }

      const input: ZScoreInput = {
        closes,
        atr,
        volumes,
        window_period: this.parameters.window_period
      };

      const output = ZScoreEngineV1.process(input);

      // Semántica original de dirección: umbrales ±0.8 sobre z_price.
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.z_price > 0.8) direction = 'ALCISTA';
      else if (output.z_price < -0.8) direction = 'BAJISTA';

      // Semántica original de confianza: PEI * 100, limitada a [0, 100].
      const confidence = output.pei * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.pei,
        metadata: {
          ...output,
          model_type: 'math_basic_zscore_v1'
        }
      };
    } catch (error) {
      console.error('[ZScoreEngineV1] Datos insuficientes o inválidos:', error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  private static isValidNum(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
  }

  private static calculateMeanAndStd(data: number[]): { mean: number; std: number } {
    const n = data.length;

    // La ausencia de muestras no se representa como { mean: 0, std: 0 }.
    if (n === 0) {
      throw new Error('No hay muestras para calcular media y desviación estándar.');
    }

    if (!data.every(value => ZScoreEngineV1.isValidNum(value))) {
      throw new Error('La serie contiene valores no numéricos o no finitos.');
    }

    const sum = data.reduce((a, b) => a + b, 0);
    const mean = sum / n;

    const squaredDiffs = data.map(value => Math.pow(value - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(variance);

    if (!ZScoreEngineV1.isValidNum(mean) || !ZScoreEngineV1.isValidNum(std)) {
      throw new Error('No fue posible calcular estadísticas finitas.');
    }

    return { mean, std };
  }

  static process(input: ZScoreInput): ZScoreOutput {
    if (!input || typeof input !== 'object') {
      throw new Error('ZScoreInput ausente o inválido.');
    }

    const {
      closes,
      atr,
      volumes,
      window_period = 20
    } = input;

    if (
      !Array.isArray(closes) ||
      !Array.isArray(atr) ||
      !Array.isArray(volumes)
    ) {
      throw new Error('Las series closes, atr y volumes deben ser arrays.');
    }

    if (
      !Number.isInteger(window_period) ||
      window_period <= 0
    ) {
      throw new Error('window_period debe ser un entero positivo.');
    }

    if (closes.length === 0 || atr.length !== closes.length || volumes.length !== closes.length) {
      throw new Error('Las series deben tener la misma longitud y contener muestras.');
    }

    const currentIdx = closes.length - 1;
    const startIdx = Math.max(0, currentIdx - window_period + 1);

    const windowCloses = closes.slice(startIdx, currentIdx + 1);
    const windowATR = atr.slice(startIdx, currentIdx + 1);
    const windowVolumes = volumes.slice(startIdx, currentIdx + 1);

    // Validación de los operandos reales de la ventana activa.
    if (!windowCloses.every(value => ZScoreEngineV1.isValidNum(value))) {
      throw new Error('La ventana de precios contiene datos ausentes o inválidos.');
    }

    if (!windowATR.every(value => ZScoreEngineV1.isValidNum(value))) {
      throw new Error('La ventana ATR contiene datos ausentes o inválidos.');
    }

    if (!windowVolumes.every(value => ZScoreEngineV1.isValidNum(value) && value >= 0)) {
      throw new Error('La ventana de volumen contiene datos ausentes o inválidos.');
    }

    const currentClose = windowCloses[windowCloses.length - 1];
    const currentATR = windowATR[windowATR.length - 1];
    const currentVolume = windowVolumes[windowVolumes.length - 1];

    // 1. Z-SCORE DEL PRECIO — semántica original conservada.
    const statsClose = this.calculateMeanAndStd(windowCloses);
    const z_price = statsClose.std === 0
      ? 0
      : (currentClose - statsClose.mean) / statsClose.std;

    // Normalización por ATR — fórmula original conservada.
    const statsATR = this.calculateMeanAndStd(windowATR);

    // No se inventa un factor 1 cuando la media ATR es cero.
    // El contrato exige z_price_normalized numérico; por eso este caso
    // excepcional no puede producir un ZScoreOutput completo y honesto.
    if (statsATR.mean === 0) {
      throw new Error('La media ATR es cero: no existe factor de normalización calculable.');
    }

    const atrScalingFactor = currentATR / statsATR.mean;
    const z_price_normalized = z_price * atrScalingFactor;

    // 2. Z-SCORE DE VOLATILIDAD — cero de desviación conserva el cero original.
    const z_atr = statsATR.std === 0
      ? 0
      : (currentATR - statsATR.mean) / statsATR.std;

    // 3. Z-SCORE DE VOLUMEN — cero de desviación conserva el cero original.
    const statsVolume = this.calculateMeanAndStd(windowVolumes);
    const z_volume = statsVolume.std === 0
      ? 0
      : (currentVolume - statsVolume.mean) / statsVolume.std;

    // 4. DISTANCIA ESTADÍSTICA AL EQUILIBRIO — fórmula original conservada.
    const stat_distance = z_price * Math.max(0.5, Math.abs(1 + z_atr));

    // 5. PROBABILISTIC EXTREME INDEX — pesos originales conservados.
    const pei_raw =
      (Math.abs(z_price) * 0.5) +
      (Math.abs(z_atr) * 0.3) +
      (Math.abs(z_volume) * 0.2);

    const pei = Math.tanh(pei_raw);

    // 6. REGIME CLASSIFIER — umbrales originales conservados.
    const abs_z_price = Math.abs(z_price);
    let zscore_regime_state:
      | 'RANGE'
      | 'NORMAL TREND'
      | 'EXTREME TREND'
      | 'STATISTICAL OUTLIER' = 'RANGE';

    if (abs_z_price < 0.8) {
      zscore_regime_state = 'RANGE';
    } else if (abs_z_price >= 0.8 && abs_z_price <= 1.5) {
      zscore_regime_state = 'NORMAL TREND';
    } else if (abs_z_price > 1.5 && abs_z_price <= 2.5) {
      zscore_regime_state = 'EXTREME TREND';
    } else if (abs_z_price > 2.5) {
      zscore_regime_state = 'STATISTICAL OUTLIER';
    }

    const output: ZScoreOutput = {
      z_price,
      z_price_normalized,
      z_atr,
      z_volume,
      stat_distance,
      pei,
      regime_state: zscore_regime_state
    };

    // Evita propagar NaN/Infinity si una operación extrema desborda.
    if (!Object.values(output).every(value =>
      typeof value === 'number'
        ? Number.isFinite(value)
        : typeof value === 'string'
    )) {
      throw new Error('El cálculo produjo una salida no finita.');
    }

    return output;
  }
}
