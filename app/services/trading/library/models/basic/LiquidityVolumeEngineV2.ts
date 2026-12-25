
import {
  IModel,
  ModelDomain,
  ModelCategory,
  ModelPrediction
} from '../../core/interfaces';

// ============================================================================
// LiquidityVolumeEngineV2
// Versión: 2.1.0
//
// CORRECCIONES:
// 1. Ventana histórica dinámica: data.length - 1.
// 2. La última vela se reserva para detectar el sweep.
// 3. Validación de OHLC, volumen y ATR.
// 4. Eliminación de fallbacks matemáticamente inválidos.
// 5. Selección del nivel de liquidez candidato más cercano.
// 6. Distancias normalizadas positivas.
// 7. Corrección de normalización de liquidity_density.
//
// CONSERVACIÓN:
// - Detección de agrupaciones de liquidez.
// - Umbral de clustering ATR * 0.2.
// - Detección de sweeps.
// - Cálculo de presión de volumen.
// - Imbalance basado en posición del cierre.
// - Ponderaciones originales de liquidity_strength.
//
// ATR: Wilder SMMA inyectado por ContextAdaptationEngineV3.
// VOLUMEN: obligatorio, sin fallback sintético.
// ============================================================================

export interface LiquidityVolumeInput {
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  atr: number[];
  window_size?: number;
}

export interface LiquidityVolumeOutput {
  liquidity_type: 'BSL' | 'SSL' | 'NONE';
  nearest_liquidity_level: number;
  liquidity_strength: number;
  sweep_detected: boolean;
  sweep_direction: 'bullish' | 'bearish' | null;
  volume_pressure: number;
  imbalance_score: number;
  liquidity_density: number;
  distance_to_liquidity: number;
}

export class LiquidityVolumeEngineV2 implements IModel {

  id = 'math_basic_liquidity_volume_v2';
  name = 'Liquidity/Volume Engine V2 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volume' };

  // AUTO:
  // La ventana efectiva se obtiene del array recibido.
  // Se conserva el objeto parameters para compatibilidad con IModel.
  parameters = {
    window_size: 0
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {

    // Se necesitan al menos 3 velas históricas y 1 vela actual
    // para que pueda existir una agrupación de tres observaciones.
    if (!Array.isArray(data) || data.length < 4) {
      return null;
    }

    try {

      const highs = data.map(d => d?.high);
      const lows = data.map(d => d?.low);
      const closes = data.map(d => d?.close);

      // Volumen real obligatorio.
      // Nullish coalescing conserva correctamente un volumen igual a cero.
      const volumes = data.map(
        d => d?.volume ?? d?.tick_volume
      );

      // ATR Wilder SMMA inyectado por C1.
      const atr = data.map(d => d?.atr);

      // ROUTER AUTHORITATIVE:
      // Todas las velas anteriores a la última constituyen
      // la ventana histórica de análisis.
      // La última vela se reserva para evaluar el sweep.
      const window_size = data.length - 1;

      const input: LiquidityVolumeInput = {
        highs,
        lows,
        closes,
        volumes,
        atr,
        window_size
      };

      const output = LiquidityVolumeEngineV2.process(input);

      // ====================================================================
      // ESPECIALIZACIÓN: AUTORIDAD DE SWEEPS INSTITUCIONALES
      // ====================================================================

      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';

      if (output.sweep_detected) {

        if (output.sweep_direction === 'bullish') {
          direction = 'BAJISTA';

        } else if (output.sweep_direction === 'bearish') {
          direction = 'ALCISTA';
        }
      }

      // Sin sweep confirmado no existe opinión direccional.
      const confidence =
        output.sweep_detected && output.sweep_direction !== null
          ? Math.min(100, output.liquidity_strength * 100)
          : 0;

      return {
        direction,
        confidence,
        value: output.liquidity_strength,
        metadata: {
          ...output,
          model_type: 'math_basic_liquidity_volume_v2',
          analyzed_historical_bars: window_size,
          current_bar_reserved: true
        }
      };

    } catch (e) {

      console.error(
        'Error in LiquidityVolumeEngineV2 predict:',
        e
      );

      return null;
    }
  }

  update(newData: any) {}

  release() {}

  // ==========================================================================
  // PROCESAMIENTO MATEMÁTICO
  // ==========================================================================

  static process(input: LiquidityVolumeInput): LiquidityVolumeOutput {

    const {
      highs,
      lows,
      closes,
      volumes,
      atr
    } = input;

    // ======================================================================
    // 0. VALIDACIÓN ESTRUCTURAL
    // ======================================================================

    if (
      !Array.isArray(highs) ||
      !Array.isArray(lows) ||
      !Array.isArray(closes) ||
      !Array.isArray(volumes) ||
      !Array.isArray(atr)
    ) {
      throw new Error('Invalid input arrays');
    }

    const candleCount = highs.length;

    if (
      candleCount < 4 ||
      lows.length !== candleCount ||
      closes.length !== candleCount ||
      volumes.length !== candleCount ||
      atr.length !== candleCount
    ) {
      throw new Error('Invalid or incomplete candle arrays');
    }

    const currentIdx = candleCount - 1;

    // Si no se proporciona ventana explícita,
    // se utilizan todas las velas anteriores a la actual.
    const window_size = input.window_size ?? currentIdx;

    if (
      !Number.isInteger(window_size) ||
      window_size < 3 ||
      window_size > currentIdx
    ) {
      throw new Error('Invalid historical window_size');
    }

    const startIdx = currentIdx - window_size;

    // ======================================================================
    // 1. VALIDACIÓN MATEMÁTICA DE DATOS
    // ======================================================================

    for (let i = startIdx; i <= currentIdx; i++) {

      const high = highs[i];
      const low = lows[i];
      const close = closes[i];
      const volume = volumes[i];

      if (
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close)
      ) {
        throw new Error(`Invalid OHLC values at index ${i}`);
      }

      if (high < low || close < low || close > high) {
        throw new Error(`Inconsistent OHLC values at index ${i}`);
      }

      if (!Number.isFinite(volume) || volume < 0) {
        throw new Error(`Invalid real volume at index ${i}`);
      }
    }

    const currentHigh = highs[currentIdx];
    const currentLow = lows[currentIdx];
    const currentClose = closes[currentIdx];
    const currentVol = volumes[currentIdx];

    // ATR actual Wilder SMMA.
    const currentATR = atr[currentIdx];

    if (!Number.isFinite(currentATR) || currentATR <= 0) {
      throw new Error('Invalid current Wilder ATR');
    }

    // ======================================================================
    // 2. DETECCIÓN DE LIQUIDITY POOLS
    // ======================================================================

    let bslClusters = 0;
    let sslClusters = 0;

    // Infinity indica que todavía no existe un nivel candidato.
    let bslLevel = Infinity;
    let sslLevel = -Infinity;

    let nearestBSLDistance = Infinity;
    let nearestSSLDistance = Infinity;

    // Tolerancia de agrupación original.
    const threshold = currentATR * 0.2;

    if (!Number.isFinite(threshold) || threshold <= 0) {
      throw new Error('Invalid liquidity clustering threshold');
    }

    for (let i = startIdx; i < currentIdx; i++) {

      let bslTouches = 0;
      let sslTouches = 0;

      for (let j = startIdx; j < currentIdx; j++) {

        if (i !== j) {

          if (Math.abs(highs[i] - highs[j]) < threshold) {
            bslTouches++;
          }

          if (Math.abs(lows[i] - lows[j]) < threshold) {
            sslTouches++;
          }
        }
      }

      // ---------------------------------------------------------------
      // BSL: observaciones participantes en agrupaciones de máximos.
      // ---------------------------------------------------------------

      if (bslTouches >= 2) {

        bslClusters++;

        // Se selecciona el candidato situado más cerca por encima
        // del precio actual, no simplemente el máximo histórico.
        if (highs[i] > currentClose) {

          const candidateDistance = highs[i] - currentClose;

          if (candidateDistance < nearestBSLDistance) {

            nearestBSLDistance = candidateDistance;
            bslLevel = highs[i];
          }
        }
      }

      // ---------------------------------------------------------------
      // SSL: observaciones participantes en agrupaciones de mínimos.
      // ---------------------------------------------------------------

      if (sslTouches >= 2) {

        sslClusters++;

        // Se selecciona el candidato situado más cerca por debajo
        // del precio actual, no simplemente el mínimo histórico.
        if (lows[i] < currentClose) {

          const candidateDistance = currentClose - lows[i];

          if (candidateDistance < nearestSSLDistance) {

            nearestSSLDistance = candidateDistance;
            sslLevel = lows[i];
          }
        }
      }
    }

    // Densidad:
    // Observaciones participantes / total de observaciones posibles
    // de máximos y mínimos.
    //
    // bslClusters y sslClusters cuentan observaciones participantes,
    // no agrupaciones únicas.
    const liquidityDensity =
      (bslClusters + sslClusters) / (2 * window_size);

    // ======================================================================
    // 3. DETECCIÓN DE LIQUIDITY SWEEPS
    // ======================================================================

    let sweepDetected = false;

    let sweepDirection: 'bullish' | 'bearish' | null = null;

    let sweepStrength = 0;

    // BSL: penetración del máximo agrupado y cierre por debajo.
    if (
      Number.isFinite(bslLevel) &&
      currentHigh > bslLevel &&
      currentClose < bslLevel
    ) {

      sweepDetected = true;
      sweepDirection = 'bullish';

      sweepStrength =
        (currentHigh - bslLevel) / currentATR;

    }

    // SSL: penetración del mínimo agrupado y cierre por encima.
    else if (
      Number.isFinite(sslLevel) &&
      currentLow < sslLevel &&
      currentClose > sslLevel
    ) {

      sweepDetected = true;
      sweepDirection = 'bearish';

      sweepStrength =
        (sslLevel - currentLow) / currentATR;
    }

    // ======================================================================
    // 4. VOLUME PRESSURE
    // ======================================================================

    // La referencia se calcula exclusivamente con las velas históricas.
    // La vela actual se compara contra el promedio anterior.

    const historicalVolumeSum = volumes
      .slice(startIdx, currentIdx)
      .reduce((sum, volume) => sum + volume, 0);

    const historicalVolumeMean =
      historicalVolumeSum / window_size;

    if (
      !Number.isFinite(historicalVolumeMean) ||
      historicalVolumeMean <= 0
    ) {
      throw new Error('Invalid historical volume baseline');
    }

    const volumePressure =
      currentVol / historicalVolumeMean;

    if (!Number.isFinite(volumePressure)) {
      throw new Error('Invalid volume pressure calculation');
    }

    // ======================================================================
    // 5. ORDER FLOW IMBALANCE (SIMULADO)
    // ======================================================================

    const range = currentHigh - currentLow;

    // Una vela sin rango no aporta información direccional
    // mediante la posición de su cierre.
    const imbalanceScore =
      range > 0
        ? (
            (currentClose - currentLow) / range
          ) - (
            (currentHigh - currentClose) / range
          )
        : 0;

    // ======================================================================
    // 6. DISTANCIA A LIQUIDEZ
    // ======================================================================

    // BSL está por encima del precio.
    // SSL está por debajo del precio.
    // Ambas distancias son positivas y están normalizadas por ATR.

    const distanceToBSL =
      Number.isFinite(bslLevel)
        ? (bslLevel - currentClose) / currentATR
        : Infinity;

    const distanceToSSL =
      Number.isFinite(sslLevel)
        ? (currentClose - sslLevel) / currentATR
        : Infinity;

    let liquidityType: 'BSL' | 'SSL' | 'NONE' = 'NONE';

    let nearestLiquidityLevel = 0;

    let distanceToLiquidity = Infinity;

    // Se elige la menor distancia geométrica normalizada.
    if (
      Number.isFinite(distanceToBSL) &&
      distanceToBSL <= distanceToSSL
    ) {

      liquidityType = 'BSL';
      nearestLiquidityLevel = bslLevel;
      distanceToLiquidity = distanceToBSL;

    } else if (Number.isFinite(distanceToSSL)) {

      liquidityType = 'SSL';
      nearestLiquidityLevel = sslLevel;
      distanceToLiquidity = distanceToSSL;
    }

    // ======================================================================
    // 7. LIQUIDITY STRENGTH SCORE
    // ======================================================================

    const clusterStrength = Math.min(
      1,
      (bslClusters + sslClusters) / window_size
    );

    const normalizedSweepStrength = Math.min(
      1,
      Math.max(0, sweepStrength)
    );

    const normalizedVolumePressure = Math.min(
      1,
      Math.max(0, volumePressure / 3)
    );

    const normalizedImbalance = Math.abs(imbalanceScore);

    // Se conservan las ponderaciones originales.
    const rawScore =
      (clusterStrength * 0.4) +
      (normalizedSweepStrength * 0.3) +
      (normalizedVolumePressure * 0.2) +
      (normalizedImbalance * 0.1);

    // Función logística original.
    const liquidityStrength =
      1 / (1 + Math.exp(-10 * (rawScore - 0.5)));

    if (!Number.isFinite(liquidityStrength)) {
      throw new Error('Invalid liquidity strength calculation');
    }

    // ======================================================================
    // 8. RESULTADO
    // ======================================================================

    return {

      liquidity_type: liquidityType,

      nearest_liquidity_level: nearestLiquidityLevel,

      liquidity_strength: liquidityStrength,

      sweep_detected: sweepDetected,

      sweep_direction: sweepDirection,

      volume_pressure: volumePressure,

      imbalance_score: imbalanceScore,

      liquidity_density: liquidityDensity,

      distance_to_liquidity: distanceToLiquidity
    };
  }
}
