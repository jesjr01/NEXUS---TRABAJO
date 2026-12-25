import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

/**
 * MarketStructureEngineV2 — Estructura de Mercado V2
 * ID: math_basic_market_structure_v2 | Capa: C2 | Versión: 2.2.0
 *
 * IDENTIDAD MATEMÁTICA PRESERVADA
 * - Detecta máximos y mínimos locales únicos mediante una ventana simétrica.
 * - Compara los dos últimos swing highs y swing lows para clasificar la
 *   secuencia estructural (UPTREND / DOWNTREND / RANGE).
 * - Detecta BOS y CHOCH mediante cierres que superan los últimos swings.
 * - Identifica niveles de liquidez por proximidad relativa entre swings.
 * - Detecta barridos mediante penetración del nivel y cierre de regreso.
 *
 * INDEPENDENCIA
 * - No conoce temporalidades, instrumentos, estilos, estrategias ni clusters.
 * - Todas las ventanas son cantidades de observaciones, no duraciones.
 * - Cada ejecución procesa exclusivamente la serie recibida.
 *
 * REPARACIONES 2.2.0
 * 1. Validación estricta de OHLC, ATR, volumen y parámetros.
 * 2. ATR de referencia calculado con observaciones anteriores; no incluye el
 *    ATR actual en su propia línea base.
 * 3. Multiplicador de volumen comparado contra las 20 barras anteriores; la
 *    barra evaluada no contamina su propia referencia.
 * 4. Detección de sweeps limitada a barras posteriores a la confirmación del
 *    swing utilizado como nivel. Elimina la fuga de información futura.
 * 5. Eliminadas operaciones calculadas pero nunca utilizadas.
 * 6. Conservadas las fórmulas heurísticas originales de fuerza y confianza;
 *    no se presentan como probabilidades calibradas.
 *
 * NOTAS MATEMÁTICAS
 * - Un swing de longitud L requiere L observaciones a cada lado. Solo queda
 *   confirmado al disponer de las L observaciones posteriores.
 * - La clasificación UPTREND/DOWNTREND usa la secuencia de los dos últimos
 *   máximos y los dos últimos mínimos confirmados.
 * - trend_consistency (1 o 0.2), structure_context_score, bos_strength y
 *   confidence son scores heurísticos heredados, no probabilidades.
 * - Los umbrales 0.001, el límite 2 del multiplicador y los pesos de scores
 *   se conservan; su calibración empírica es una tarea independiente.
 */

interface CandleInput {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  atr: number;
}

interface SwingPoint {
  index: number;
  price: number;
  confirmationIndex: number;
}

type TrendState = 'UPTREND' | 'DOWNTREND' | 'RANGE';
type MarketState = 'RANGE' | 'STRONG_UPTREND' | 'STRONG_DOWNTREND' | 'MANIPULATION / RANGE';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

function average(values: number[]): number | null {
  if (values.length === 0 || !values.every(Number.isFinite)) return null;
  const result = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Number.isFinite(result) ? result : null;
}

function validateCandle(candle: any): boolean {
  if (candle === null || typeof candle !== 'object') return false;

  const { open, high, low, close } = candle;
  if (![open, high, low, close].every(isFiniteNumber)) return false;
  if (![open, high, low, close].every(value => value > 0)) return false;
  if (high < low || high < Math.max(open, close) || low > Math.min(open, close)) {
    return false;
  }
  return true;
}

export class MarketStructureEngineV2 implements IModel {
  id = 'math_basic_market_structure_v2';
  name = 'Estructura de Mercado V2';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.2.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'structure' };

  parameters = {
    window_period: 150,
    swing_length: 5,
    sweep_window: 10,
    atr_reference_window: 100,
    volume_lookback: 20,
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data)) return null;

    const windowPeriod = this.parameters.window_period;
    const baseSwingLength = this.parameters.swing_length;
    const sweepWindow = this.parameters.sweep_window;
    const atrReferenceWindow = this.parameters.atr_reference_window;
    const volumeLookback = this.parameters.volume_lookback;

    if (
      !isPositiveInteger(windowPeriod) || windowPeriod < 50 ||
      !isPositiveInteger(baseSwingLength) ||
      !isPositiveInteger(sweepWindow) ||
      !isPositiveInteger(atrReferenceWindow) ||
      !isPositiveInteger(volumeLookback)
    ) {
      return null;
    }

    if (data.length < 50) return null;

    const recentData = data.slice(-windowPeriod);
    const N = recentData.length;
    if (N < 50 || N <= volumeLookback) return null;

    // Validar OHLC en toda la ventana estructural. Volumen y ATR se validan
    // solo en las observaciones que participan realmente en sus cálculos.
    if (!recentData.every(validateCandle)) return null;

    const highs = recentData.map(candle => candle.high);
    const lows = recentData.map(candle => candle.low);
    const closes = recentData.map(candle => candle.close);
    const opens = recentData.map(candle => candle.open);
    const volumes = recentData.map(candle => candle.volume);
    const atr = recentData.map(candle => candle.atr);

    const currentIdx = N - 1;
    const currentATR = atr[currentIdx];
    if (!isFiniteNumber(currentATR) || currentATR <= 0) return null;

    // 1. ATR relativo: comparar el ATR actual contra observaciones anteriores.
    const atrReferenceStart = Math.max(0, currentIdx - atrReferenceWindow);
    const historicalATR = atr.slice(atrReferenceStart, currentIdx);
    if (!historicalATR.every(value => isFiniteNumber(value) && value >= 0)) return null;
    if (!isFiniteNumber(currentATR) || currentATR <= 0) return null;
    const referenceATR = average(historicalATR);
    if (referenceATR === null || referenceATR <= 0) return null;

    const atrRatio = currentATR / referenceATR;
    if (!Number.isFinite(atrRatio) || atrRatio <= 0) return null;

    // 2. Longitud adaptativa expresada exclusivamente en número de barras.
    const adaptiveSwingLength = baseSwingLength / atrRatio;
    if (!Number.isFinite(adaptiveSwingLength)) return null;

    const N_swings = Math.max(2, Math.min(8, Math.round(adaptiveSwingLength)));

    // 3. Pivotes locales con soporte para mesetas.
    // Una meseta de máximos/mínimos se representa por su barra central.
    // La confirmación ocurre cuando ya existen N_swings barras completas
    // DESPUÉS del final de la meseta.
    const swing_highs_internal: SwingPoint[] = [];
    const swing_lows_internal: SwingPoint[] = [];

    let highIndex = 0;
    while (highIndex < N) {
      const level = highs[highIndex];
      let plateauEnd = highIndex;
      while (plateauEnd + 1 < N && highs[plateauEnd + 1] === level) {
        plateauEnd++;
      }

      if (highIndex >= N_swings && plateauEnd + N_swings < N) {
        let isHigh = true;
        for (let j = highIndex - N_swings; j < highIndex; j++) {
          if (highs[j] >= level) {
            isHigh = false;
            break;
          }
        }
        if (isHigh) {
          for (let j = plateauEnd + 1; j <= plateauEnd + N_swings; j++) {
            if (highs[j] >= level) {
              isHigh = false;
              break;
            }
          }
        }
        if (isHigh) {
          swing_highs_internal.push({
            index: Math.floor((highIndex + plateauEnd) / 2),
            price: level,
            confirmationIndex: plateauEnd + N_swings,
          });
        }
      }
      highIndex = plateauEnd + 1;
    }

    let lowIndex = 0;
    while (lowIndex < N) {
      const level = lows[lowIndex];
      let plateauEnd = lowIndex;
      while (plateauEnd + 1 < N && lows[plateauEnd + 1] === level) {
        plateauEnd++;
      }

      if (lowIndex >= N_swings && plateauEnd + N_swings < N) {
        let isLow = true;
        for (let j = lowIndex - N_swings; j < lowIndex; j++) {
          if (lows[j] <= level) {
            isLow = false;
            break;
          }
        }
        if (isLow) {
          for (let j = plateauEnd + 1; j <= plateauEnd + N_swings; j++) {
            if (lows[j] <= level) {
              isLow = false;
              break;
            }
          }
        }
        if (isLow) {
          swing_lows_internal.push({
            index: Math.floor((lowIndex + plateauEnd) / 2),
            price: level,
            confirmationIndex: plateauEnd + N_swings,
          });
        }
      }
      lowIndex = plateauEnd + 1;
    }

    if (swing_highs_internal.length < 2 || swing_lows_internal.length < 2) {
      return null;
    }

    // 4. Secuencia estructural: últimos dos máximos y mínimos confirmados.
    const last_sh = swing_highs_internal[swing_highs_internal.length - 1];
    const prev_sh = swing_highs_internal[swing_highs_internal.length - 2];
    const last_sl = swing_lows_internal[swing_lows_internal.length - 1];
    const prev_sl = swing_lows_internal[swing_lows_internal.length - 2];

    let trend_state: TrendState = 'RANGE';
    let trend_consistency = 0.2;

    if (last_sh.price > prev_sh.price && last_sl.price > prev_sl.price) {
      trend_state = 'UPTREND';
      trend_consistency = 1;
    } else if (last_sh.price < prev_sh.price && last_sl.price < prev_sl.price) {
      trend_state = 'DOWNTREND';
      trend_consistency = 1;
    }

    // 5. BOS / CHOCH respecto a los swings confirmados.
    const last_close = closes[currentIdx];
    const last_vol = volumes[currentIdx];

    // El volumen de la barra actual se compara con las barras previas, no
    // consigo mismo. Un baseline cero no define una razón relativa.
    const volumeReference = volumes.slice(currentIdx - volumeLookback, currentIdx);
    if (
      !isFiniteNumber(last_vol) || last_vol < 0 ||
      !volumeReference.every(value => isFiniteNumber(value) && value >= 0)
    ) {
      return null;
    }
    const avg_vol = average(volumeReference);
    if (avg_vol === null || avg_vol <= 0) return null;

    const vol_multiplier = Math.min(2, last_vol / avg_vol);
    const candle_size = Math.abs(last_close - opens[currentIdx]) / opens[currentIdx];
    const speed = candle_size * 100;

    const distance_to_sh = Math.abs(last_close - last_sh.price) / last_sh.price;
    const distance_to_sl = Math.abs(last_close - last_sl.price) / last_sl.price;

    let BOS_events: string[] = [];
    let CHOCH_events: string[] = [];
    let bos_strength = 0;

    if (trend_state === 'UPTREND') {
      if (last_close > last_sh.price) {
        BOS_events.push('BOS_BULLISH');
        bos_strength = (distance_to_sh * 100) + vol_multiplier + speed;
      }
      if (last_close < last_sl.price) {
        CHOCH_events.push('CHOCH_BEARISH');
        bos_strength = (distance_to_sl * 100) + vol_multiplier + speed;
      }
    } else if (trend_state === 'DOWNTREND') {
      if (last_close < last_sl.price) {
        BOS_events.push('BOS_BEARISH');
        bos_strength = (distance_to_sl * 100) + vol_multiplier + speed;
      }
      if (last_close > last_sh.price) {
        CHOCH_events.push('CHOCH_BULLISH');
        bos_strength = (distance_to_sh * 100) + vol_multiplier + speed;
      }
    }

    bos_strength = Math.max(0, Math.min(1, bos_strength / 5));
    if (!Number.isFinite(bos_strength)) return null;

    // 6. Proximidad relativa entre swings: se conserva tolerancia original.
    const liquidity_zones: number[] = [];
    const liquidityTolerance = 0.001;

    for (let i = 0; i < swing_highs_internal.length - 1; i++) {
      for (let j = i + 1; j < swing_highs_internal.length; j++) {
        const basePrice = swing_highs_internal[i].price;
        if (Math.abs(basePrice - swing_highs_internal[j].price) / basePrice < liquidityTolerance) {
          liquidity_zones.push(basePrice);
        }
      }
    }

    for (let i = 0; i < swing_lows_internal.length - 1; i++) {
      for (let j = i + 1; j < swing_lows_internal.length; j++) {
        const basePrice = swing_lows_internal[i].price;
        if (Math.abs(basePrice - swing_lows_internal[j].price) / basePrice < liquidityTolerance) {
          liquidity_zones.push(basePrice);
        }
      }
    }

    // 7. Sweep detection sin look-ahead.
    // Una barra solo puede barrer un swing si ocurre DESPUÉS de las L barras
    // derechas que confirmaron ese swing.
    const sweepStartIdx = Math.max(0, N - sweepWindow);
    const lastHighConfirmationIdx = last_sh.confirmationIndex;
    const lastLowConfirmationIdx = last_sl.confirmationIndex;

    let sweep_detected = false;
    let sweeps_count = 0;
    const sweeps_recent: { index: number; type: string; sweptLevel: number }[] = [];

    for (let i = sweepStartIdx; i < N; i++) {
      const candle_high = highs[i];
      const candle_low = lows[i];
      const candle_close = closes[i];

      if (
        i > lastHighConfirmationIdx &&
        candle_high > last_sh.price &&
        candle_close < last_sh.price
      ) {
        sweep_detected = true;
        sweeps_count++;
        sweeps_recent.push({
          index: i,
          type: 'SWEEP_HIGH',
          sweptLevel: last_sh.price,
        });
      }

      if (
        i > lastLowConfirmationIdx &&
        candle_low < last_sl.price &&
        candle_close > last_sl.price
      ) {
        sweep_detected = true;
        sweeps_count++;
        sweeps_recent.push({
          index: i,
          type: 'SWEEP_LOW',
          sweptLevel: last_sl.price,
        });
      }
    }

    const liquidity_clarity = liquidity_zones.length > 0 ? 0.8 : 0.4;

    // 8. Score contextual que ya pertenecía a la salida matemática V2.
    let structure_context_score = 0;
    if (trend_state === 'UPTREND') structure_context_score += 0.5;
    if (trend_state === 'DOWNTREND') structure_context_score -= 0.5;
    if (BOS_events.includes('BOS_BULLISH')) structure_context_score += 0.3;
    if (BOS_events.includes('BOS_BEARISH')) structure_context_score -= 0.3;
    if (CHOCH_events.includes('CHOCH_BULLISH')) structure_context_score += 0.4;
    if (CHOCH_events.includes('CHOCH_BEARISH')) structure_context_score -= 0.4;
    if (sweep_detected) structure_context_score *= 0.5;

    // 9. Estado estructural según las reglas originales.
    let market_state: MarketState = 'RANGE';
    if (BOS_events.includes('BOS_BULLISH') && trend_state === 'UPTREND') {
      market_state = 'STRONG_UPTREND';
    } else if (BOS_events.includes('BOS_BEARISH') && trend_state === 'DOWNTREND') {
      market_state = 'STRONG_DOWNTREND';
    } else if (sweeps_count > 1 || (sweep_detected && trend_state === 'RANGE')) {
      market_state = 'MANIPULATION / RANGE';
    }

    // 10. Confidence heredada: score heurístico, no probabilidad calibrada.
    const confidence = (
      trend_consistency * 0.4 +
      bos_strength * 0.3 +
      liquidity_clarity * 0.3
    ) * 100;

    if (
      !Number.isFinite(structure_context_score) ||
      !Number.isFinite(confidence) ||
      confidence < 0 || confidence > 100
    ) {
      return null;
    }

    return {
      direction: 'LATERAL',
      market_state,
      trend: trend_state,
      structure_context_score: Number(structure_context_score.toFixed(4)),
      confidence: Number(confidence.toFixed(2)),
      value: Number(bos_strength.toFixed(4)),
      metadata: {
        BOS_events,
        CHOCH_events,
        swing_highs: swing_highs_internal.map(swing => swing.price),
        swing_lows: swing_lows_internal.map(swing => swing.price),
        liquidity_zones: [...new Set(liquidity_zones)],
        sweep_detected,
        structure_type: market_state,
        swing_highs_enriched: swing_highs_internal.map(swing => {
          const rawTime = recentData[swing.index]?.time ?? recentData[swing.index]?.timestamp;
          const timestamp = typeof rawTime === 'number' && Number.isFinite(rawTime) ? rawTime : null;
          const winStart = Math.max(0, swing.index - N_swings);
          const winEnd = Math.min(N - 1, swing.index + N_swings);
          let localMinLow = lows[swing.index];
          for (let k = winStart; k <= winEnd; k++) {
            if (lows[k] < localMinLow) localMinLow = lows[k];
          }
          const prominence_atr = Number.isFinite(localMinLow) && currentATR > 0
            ? Math.max(0, (swing.price - localMinLow) / currentATR)
            : null;
          return {
            index: swing.index,
            price: Number(swing.price.toFixed(5)),
            type: 'HIGH' as const,
            timestamp,
            prominence_atr,
            strength_basis: 'LOCAL_SWING_PROMINENCE_IN_ATR' as const,
          };
        }),
        swing_lows_enriched: swing_lows_internal.map(swing => {
          const rawTime = recentData[swing.index]?.time ?? recentData[swing.index]?.timestamp;
          const timestamp = typeof rawTime === 'number' && Number.isFinite(rawTime) ? rawTime : null;
          const winStart = Math.max(0, swing.index - N_swings);
          const winEnd = Math.min(N - 1, swing.index + N_swings);
          let localMaxHigh = highs[swing.index];
          for (let k = winStart; k <= winEnd; k++) {
            if (highs[k] > localMaxHigh) localMaxHigh = highs[k];
          }
          const prominence_atr = Number.isFinite(localMaxHigh) && currentATR > 0
            ? Math.max(0, (localMaxHigh - swing.price) / currentATR)
            : null;
          return {
            index: swing.index,
            price: Number(swing.price.toFixed(5)),
            type: 'LOW' as const,
            timestamp,
            prominence_atr,
            strength_basis: 'LOCAL_SWING_PROMINENCE_IN_ATR' as const,
          };
        }),
        sweeps_detected_count: sweeps_count,
        sweeps_recent: sweeps_recent.map(sweep => ({
          index: sweep.index,
          type: sweep.type,
          sweptLevel: Number(sweep.sweptLevel.toFixed(5)),
        })),
        model_type: 'math_basic_market_structure_v2',
      },
    } as any;
  }

  update(newData: any): void {}
  release(): void {}
}
