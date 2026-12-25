// ============================================================================
// CONTEXT ADAPTATION ENGINE V3 — NEXUS TRADING SYSTEM
// ============================================================================
// CAPA 1 — Orquestador de contexto y enriquecedor de velas
//
// FUNCIÓN ARQUITECTÓNICA
// ----------------------------------------------------------------------------
// C1 NO es un motor de señales ni un productor genérico de metadatos aislados.
// Es la referencia ambiental común del mercado para las capas consumidoras.
//
// En cada ciclo se ejecuta de forma independiente para tres contextos:
//   - OPERACIONAL: M5, recibe 500 velas y entrega 486 enriquecidas.
//   - MENOR:       M15, recibe 300 velas y entrega 286 enriquecidas.
//   - MAYOR:       H1, recibe 200 velas y entrega 186 enriquecidas.
//
// Estas cantidades corresponden al flujo operativo informado para Nexus.
// Cada ejecución conserva su propia temporalidad, historial y resultado.
// Los motores C2/C3 de cada contexto reciben el MISMO array enrichedCandles
// de esa ejecución; no se calcula un ATR independiente por motor.
//
// C1 proporciona:
//   1. Referencia ambiental de volatilidad y amplitud (ATR/MAD).
//   2. Clasificación estadística Hurst/DFA del régimen.
//   3. Velas OHLCV enriquecidas con ATR por vela y volatility_z contextual.
//   4. Indicadores adicionales disponibles para consumidores compatibles.
//
// C1 no decide BUY/SELL ni sustituye la misión de los motores C2/C3.
// Cada consumidor conserva sus fórmulas especializadas, pero utiliza la misma
// referencia de mercado de su temporalidad.
//
// REPARACIONES INCORPORADAS EN ESTA ENTREGA
// ----------------------------------------------------------------------------
// R1 — DFA: calcula segmentos desde ambos extremos de la serie para incluir
//      el remanente y reducir la dependencia del origen de segmentación.
// R2 — DFA: calcula intercepto y R² con la pendiente OLS SIN recortarla.
//      No fuerza H a [0,1]; un H fuera de dominio no se clasifica.
// R3 — REGIME HISTORY: como máximo una confirmación por timestamp de vela
//      cerrada y por símbolo/temporalidad. El input debe terminar en una vela
//      cerrada, conforme al snapshot causal del Pipeline descrito en Nexus.
// R4 — VOLATILITY ANOMALY: separa volatility_anomaly de market_regime.
//      Un shock de volatilidad no sobrescribe el régimen Hurst como TRENDING.
//
// DECISIONES PRESERVADAS
// ----------------------------------------------------------------------------
// - ATR Wilder SMMA(14), fórmula y alineación temporal.
// - Normalización ATR/close y Z-score MAD con factor 1.4826.
// - Ventana Hurst de 150 retornos y umbrales actuales por estilo.
// - Fórmula actual de confianza como puntuación heurística (no probabilidad).
// - Ventanas operativas informadas: M5=500, M15=300, H1=200.
// - Contrato de enrichedCandles, incluido volatility_z, por compatibilidad con
//   SupportResistanceEngineV2, que lee el valor de la última vela.
// - Metadatos de volumen, touch_map, equal_highs/equal_lows y ejecución.
//
// NOTAS PENDIENTES, NO ALTERADAS EN ESTA REPARACIÓN
// ----------------------------------------------------------------------------
// N1 — MAD=0: el ciclo sigue retornando null para mantener el contrato numérico
//      de volatility_z consumido por SupportResistanceEngineV2. Para hacer
//      este caso no bloqueante se requiere adaptar y probar ese consumidor en
//      conjunto; no se inventa Z=0 ni se cambia aquí el tipo público.
// N2 — Volumen: la validación OHLCV sigue exigiendo volume numérico en todas
//      las velas. Permitir volumen ausente requiere revisar los consumidores
//      C2/C3 de candle.volume. Los indicadores de volumen ya devuelven null
//      cuando su muestra no es válida.
// N3 — PIP_FACTORS: el mapa conserva los símbolos conocidos del código fuente.
//      Antes de operar otro instrumento, verificar su especificación de pip y
//      añadirlo explícitamente; no se utiliza un factor genérico.
// N4 — spread_pips / execution_adjusted_return: el Pipeline actualmente puede
//      proporcionar spread mediante un fallback configurado. Estos valores no
//      deben describirse como spread Bid/Ask observado si no procede de una
//      cotización real. Su semántica y consumidor se revisarán al utilizarlos.
// N5 — adjusted_params.rsi_period: se conserva por compatibilidad, aunque la
//      auditoría informó que su antiguo receptor activo fue retirado. No se
//      afirma que exista una inyección efectiva hasta verificar un consumidor.
// N6 — volume_*, touch_map, equal_highs/equal_lows: se conservan disponibles.
//      No se crean ahora conexiones ni consumidores nuevos para estos campos.
// N7 — La confianza Hurst es una puntuación heurística. No es probabilidad de
//      acierto ni intervalo estadístico calibrado.
// N8 — Los cálculos de EQH/EQL y touch_map se conservan sin recalibrar sus
//      tolerancias. Su semántica se auditará cuando un consumidor los requiera.
//
// Esta entrega no modifica routers, Pipeline, motores C2/C3, clústeres ni
// orquestadores. Tampoco calibra ventanas internas de los motores.
// ============================================================================

export interface ContextAdaptationOutputV3 {
  // Metadata ambiental contextual
  volatility_z: number;
  volatility_anomaly: boolean | null;
  atr_absolute: number;
  atr_ratio: number | null;
  atr_pips: number;
  spread_pips: number | null;
  market_regime: 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION';
  market_regime_confidence: number | null;

  // VOLUMEN — actividad disponible en las velas recibidas
  volume_current: number | null;
  volume_avg_20: number | null;
  volume_ratio: number | null;
  volume_z_score: number | null;
  is_volume_confirmation: boolean | null;
  is_volume_divergence: boolean | null;
  is_volume_spike: boolean | null;
  churn_detected: boolean | null;

  // NIVELES DE INTERACCIÓN
  touch_map: Array<{
    price: number;
    touches: number;
    volume_avg: number | null;
    last_touch_bars_ago: number | null;
    type: 'HIGH' | 'LOW';
  }>;

  equal_highs: Array<{
    price: number;
    touches: number;
    swing_prices: number[];
    last_touch_bars_ago: number;
    status: 'ACTIVE' | 'SWEPT';
  }>;
  equal_lows: Array<{
    price: number;
    touches: number;
    swing_prices: number[];
    last_touch_bars_ago: number;
    status: 'ACTIVE' | 'SWEPT';
  }>;

  adjusted_params: {
    rsi_period: number;
  };

  // Se mantiene volatility_z por compatibilidad con SupportResistanceEngineV2.
  // Es el Z-score contextual actual repetido, no una serie Z histórica.
  enrichedCandles: Array<{
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    atr: number;
    volatility_z: number;
  }>;

  execution_adjusted_return: number | null;
}

export interface CAEExecutionOptions {
  spread?: number;
  slippage_k?: number;
  activeStyle?: string;
  symbol?: string;
}

type HurstRegime = 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM';

export class ContextAdaptationEngineV3 {
  private static lastLoggedStyle: string = '';
  private static regimeHistory: Map<string, HurstRegime[]> = new Map();
  private static regimeLastCandleTime: Map<string, number> = new Map();

  private static readonly HURST_WINDOW = 150;
  private static readonly HURST_CONFIRM = 3;
  private static readonly ATR_PERIOD = 14;

  // Pip factor por símbolo. La precisión depende del instrumento/broker.
  private static readonly PIP_FACTORS: Record<string, number> = {
    EURUSD: 0.0001,
    GBPUSD: 0.0001,
    USDJPY: 0.01,
    XAUUSD: 0.01,
    BTCUSD: 1.0,
    SP500: 0.1,
  };

  private static mean(arr: number[]): number | null {
    if (!arr.length) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  private static median(arr: number[]): number | null {
    if (!arr.length) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  private static mad(arr: number[], med?: number): number | null {
    if (!arr.length) return null;
    const center = med ?? this.median(arr);
    if (center === null) return null;
    return this.median(arr.map(value => Math.abs(value - center)));
  }

  private static clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  private static sigmoid(value: number): number {
    return 1 / (1 + Math.exp(-value));
  }

  private static getTimeframeFactor(timeframe: string): number | null {
    const MAP: Record<string, number> = {
      M1: 1,
      M5: 5,
      M15: 15,
      M30: 30,
      H1: 60,
      H4: 240,
      D1: 1440,
      W1: 10080,
    };
    const factor = MAP[timeframe.toUpperCase()];
    return factor === undefined ? null : factor;
  }

  // --------------------------------------------------------------------------
  // DFA (Peng et al.) — Hurst multi-escala
  //
  // Reparaciones:
  // 1) Segmentación desde ambos extremos para incluir el remanente.
  // 2) La pendiente OLS sin recortar se utiliza tanto para intercepto como R².
  // 3) H se devuelve sin clamp. El llamador solo clasifica H dentro de [0,1].
  // --------------------------------------------------------------------------
  private static computeDFA(
    returns: number[],
  ): { H: number; localHursts: number[]; rSquared: number } | null {
    const N = returns.length;
    if (N < 100) return null;

    const meanReturns = this.mean(returns);
    if (meanReturns === null) return null;

    // Perfil acumulado de retornos centrados.
    const profile: number[] = [];
    let cumulative = 0;
    for (let i = 0; i < N; i++) {
      cumulative += returns[i] - meanReturns;
      profile.push(cumulative);
    }

    // Escalas log-distribuidas, conservando la configuración actual.
    const minScale = 10;
    const maxScale = Math.max(minScale + 1, Math.floor(N / 4));
    const numScales = 12;
    const scales: number[] = [];

    for (let i = 0; i < numScales; i++) {
      const scale = Math.round(
        minScale * Math.pow(maxScale / minScale, i / (numScales - 1)),
      );
      if (scale > 4 && !scales.includes(scale)) scales.push(scale);
    }

    const logScales: number[] = [];
    const logFs: number[] = [];

    for (const scale of scales) {
      const segmentsPerSide = Math.floor(N / scale);
      if (segmentsPerSide < 2) continue;

      // DFA habitual: segmentos desde el inicio y desde el final.
      // Set elimina duplicados cuando N es múltiplo exacto de la escala.
      const starts = new Set<number>();
      for (let segment = 0; segment < segmentsPerSide; segment++) {
        starts.add(segment * scale);
        starts.add(N - (segment + 1) * scale);
      }

      const segmentVariances: number[] = [];
      for (const start of starts) {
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
        if (denominator === 0) continue;

        const localSlope = (scale * sumXY - sumX * sumY) / denominator;
        const localIntercept = (sumY - localSlope * sumX) / scale;

        let sumSquaredResiduals = 0;
        for (let k = 0; k < scale; k++) {
          const fitted = localSlope * k + localIntercept;
          const residual = profile[start + k] - fitted;
          sumSquaredResiduals += residual * residual;
        }
        segmentVariances.push(sumSquaredResiduals / scale);
      }

      if (segmentVariances.length < 2) continue;
      const fluctuation = Math.sqrt(
        segmentVariances.reduce((sum, value) => sum + value, 0) /
          segmentVariances.length,
      );

      if (fluctuation > 0 && Number.isFinite(fluctuation)) {
        logScales.push(Math.log(scale));
        logFs.push(Math.log(fluctuation));
      }
    }

    if (logScales.length < 4) return null;

    // Regresión log(F(s)) = H * log(s) + intercept.
    const n = logScales.length;
    const sumX = logScales.reduce((sum, value) => sum + value, 0);
    const sumY = logFs.reduce((sum, value) => sum + value, 0);
    const sumXY = logScales.reduce(
      (sum, value, index) => sum + value * logFs[index],
      0,
    );
    const sumXX = logScales.reduce((sum, value) => sum + value * value, 0);
    const denominator = n * sumXX - sumX * sumX;
    if (denominator === 0) return null;

    // Mantener la pendiente original: no recortarla antes del R².
    const rawH = (n * sumXY - sumX * sumY) / denominator;
    if (!Number.isFinite(rawH)) return null;

    const intercept = (sumY - rawH * sumX) / n;
    const meanLogF = sumY / n;
    let ssTotal = 0;
    let ssResidual = 0;

    for (let i = 0; i < n; i++) {
      const predicted = rawH * logScales[i] + intercept;
      ssTotal += Math.pow(logFs[i] - meanLogF, 2);
      ssResidual += Math.pow(logFs[i] - predicted, 2);
    }

    // Si no existe dispersión en log(F), R² no está definido.
    if (ssTotal <= 1e-10) return null;
    const rSquared = this.clamp(1 - ssResidual / ssTotal, 0, 1);

    // Pendientes locales entre escalas consecutivas; no se recortan.
    const localHursts: number[] = [];
    for (let i = 1; i < logScales.length; i++) {
      const dx = logScales[i] - logScales[i - 1];
      if (dx > 1e-9) {
        const localH = (logFs[i] - logFs[i - 1]) / dx;
        if (Number.isFinite(localH)) localHursts.push(localH);
      }
    }

    if (localHursts.length < 2) return null;
    return { H: rawH, localHursts, rSquared };
  }

  // --------------------------------------------------------------------------
  // MÉTODO PRINCIPAL
  // --------------------------------------------------------------------------
  public static process(
    data: any[],
    timeframe: string,
    options?: CAEExecutionOptions,
  ): ContextAdaptationOutputV3 | null {
    // BLOQUE 0 — VALIDACIÓN OHLCV + TIME (TOLERANCIA CERO)
    if (!data || data.length < 2) return null;

    for (let i = 0; i < data.length; i++) {
      const candle = data[i];
      if (
        candle?.time === null || candle?.time === undefined || isNaN(candle?.time) ||
        candle?.open === null || candle?.open === undefined || isNaN(candle?.open) ||
        candle?.high === null || candle?.high === undefined || isNaN(candle?.high) ||
        candle?.low === null || candle?.low === undefined || isNaN(candle?.low) ||
        candle?.close === null || candle?.close === undefined || isNaN(candle?.close) ||
        candle?.volume === null || candle?.volume === undefined || isNaN(candle?.volume)
      ) {
        console.error(`[CAPA 1: ABORTO] Vela ${i} con OHLCV/time roto. Tolerancia Cero.`);
        return null;
      }
    }

    if (!options?.activeStyle) {
      console.warn('[C1: ABORTO] activeStyle no recibido.');
      return null;
    }
    const style = options.activeStyle;

    if (!options?.symbol) {
      console.warn('[C1: ABORTO] symbol no recibido.');
      return null;
    }
    const symbol = options.symbol;

    const pipFactor = ContextAdaptationEngineV3.PIP_FACTORS[symbol];
    if (pipFactor === undefined) {
      console.warn(`[C1: ABORTO] Pip factor no definido para '${symbol}'.`);
      return null;
    }

    const N = data.length;
    const lastCandleTime = Number(data[N - 1].time);
    if (!Number.isFinite(lastCandleTime)) {
      console.warn('[C1: ABORTO] Timestamp final no numérico.');
      return null;
    }

    // BLOQUE 1 — RETORNOS LOG
    const windowReturns: number[] = [];
    for (let i = 1; i < N; i++) {
      if (data[i - 1].close <= 0 || data[i].close <= 0) return null;
      windowReturns.push(Math.log(data[i].close / data[i - 1].close));
    }
    const r_t = windowReturns[windowReturns.length - 1];

    // BLOQUE 2 — TRUE RANGE POR VELA (WILDER)
    const TR_array: number[] = [];
    for (let i = 1; i < N; i++) {
      const high = data[i].high;
      const low = data[i].low;
      const previousClose = data[i - 1].close;
      const trueRange = Math.max(
        high - low,
        Math.abs(high - previousClose),
        Math.abs(low - previousClose),
      );
      TR_array.push(trueRange);
    }

    // BLOQUE 3 — ATR WILDER SMMA(14), alineado por vela.
    const ATR_PERIOD = this.ATR_PERIOD;
    if (TR_array.length < ATR_PERIOD) return null;

    const initialAtr = this.mean(TR_array.slice(0, ATR_PERIOD));
    if (initialAtr === null) return null;

    let atrCurrent = initialAtr;
    const ATR_array: number[] = [atrCurrent];
    for (let i = ATR_PERIOD; i < TR_array.length; i++) {
      atrCurrent = (
        atrCurrent * (ATR_PERIOD - 1) + TR_array[i]
      ) / ATR_PERIOD;
      ATR_array.push(atrCurrent);
    }

    const ATR_t = ATR_array[ATR_array.length - 1];
    const P_t = data[N - 1].close;
    if (!(P_t > 0) || !Number.isFinite(ATR_t)) return null;
    const Vol_norm = ATR_t / P_t;

    // BLOQUE 4 — Z-SCORE ROBUSTO MAD
    const Vol_norm_history: number[] = [];
    for (let i = 0; i < ATR_array.length; i++) {
      const closeIdx = i + ATR_PERIOD;
      if (closeIdx < data.length) {
        const closeValue = data[closeIdx].close;
        if (closeValue > 0) Vol_norm_history.push(ATR_array[i] / closeValue);
      }
    }

    if (Vol_norm_history.length < 5) return null;
    const mu_vol = this.median(Vol_norm_history);
    if (mu_vol === null) return null;
    const madVolRaw = this.mad(Vol_norm_history, mu_vol);
    if (madVolRaw === null) return null;

    // NOTA N1: MAD=0 mantiene el aborto honesto hasta adaptar y probar
    // SupportResistanceEngineV2, cuyo contrato actual requiere Z numérico.
    // No se fabrica un epsilon ni se devuelve Z=0.
    if (madVolRaw === 0) {
      console.warn('[C1: ABORTO] MAD=0; volatility_z no está definido.');
      return null;
    }

    const robustSigma = 1.4826 * madVolRaw;
    const Z_vol = (Vol_norm - mu_vol) / robustSigma;
    const atr_ratio: number | null = mu_vol > 0 ? Vol_norm / mu_vol : null;
    const volatility_anomaly: boolean | null = atr_ratio === null
      ? null
      : Z_vol > 2.0 && atr_ratio > 1.5;

    // BLOQUE 5 — FACTOR TEMPORAL Y RSI PERIOD
    const timeframeFactor = this.getTimeframeFactor(timeframe);
    if (timeframeFactor === null) {
      console.warn(`[C1: ABORTO] Timeframe '${timeframe}' no reconocido.`);
      return null;
    }
    const timeScale = Math.sqrt(timeframeFactor);

    if (ContextAdaptationEngineV3.lastLoggedStyle !== style) {
      ContextAdaptationEngineV3.lastLoggedStyle = style;
      console.log(`[C1: CAE] Estilo activo: ${style}`);
    }

    const rsi_period = Math.round(this.clamp(14 * timeScale, 7, 50));

    // BLOQUE 6 — HURST DFA + RÉGIMEN CON HISTÉRESIS
    let hurstReturns: number[];
    if (N >= ContextAdaptationEngineV3.HURST_WINDOW + 1) {
      const hurstSlice = data.slice(
        N - ContextAdaptationEngineV3.HURST_WINDOW - 1,
        N,
      );
      hurstReturns = [];
      for (let i = 1; i < hurstSlice.length; i++) {
        const close = hurstSlice[i]?.close;
        const previousClose = hurstSlice[i - 1]?.close;
        if (
          close === null || close === undefined || !Number.isFinite(close) ||
          previousClose === null || previousClose === undefined ||
          !Number.isFinite(previousClose) || previousClose <= 0 || close <= 0
        ) {
          console.error(`[CAPA 1: ABORTO HURST] Close inválido en índice ${i}.`);
          return null;
        }
        hurstReturns.push(Math.log(close / previousClose));
      }
    } else {
      hurstReturns = windowReturns;
    }

    const dfaResult = this.computeDFA(hurstReturns);
    // H fuera de [0,1] no se fuerza a un extremo: no se clasifica.
    const H: number | null = dfaResult && dfaResult.H >= 0 && dfaResult.H <= 1
      ? dfaResult.H
      : null;
    const dfaUsable = dfaResult !== null && H !== null;

    let dfaRSquared: number | null = null;
    let dfaEstabilidad: number | null = null;
    if (dfaUsable && dfaResult) {
      const meanLocalH = dfaResult.localHursts.reduce((a, b) => a + b, 0) /
        dfaResult.localHursts.length;
      const varianceLocalH = dfaResult.localHursts.reduce(
        (acc, value) => acc + Math.pow(value - meanLocalH, 2),
        0,
      ) / dfaResult.localHursts.length;
      dfaRSquared = dfaResult.rSquared;
      dfaEstabilidad = 1 - Math.min(1, varianceLocalH * 4);
    }

    let trendThreshold = 0.55;
    let revertThreshold = 0.45;
    if (style === 'SCALPING') {
      trendThreshold = 0.53;
      revertThreshold = 0.47;
    } else if (style === 'SWING' || style === 'POSITION') {
      trendThreshold = 0.58;
      revertThreshold = 0.42;
    }

    // Una confirmación por vela cerrada distinta, por símbolo y timeframe.
    const regimeKey = `${symbol}:${timeframe}`;
    const previousRecordedTime = ContextAdaptationEngineV3.regimeLastCandleTime.get(regimeKey);
    const timeRegressed = previousRecordedTime !== undefined &&
      lastCandleTime < previousRecordedTime;

    if (timeRegressed) {
      // Reinicio de secuencia si el proveedor entrega un histórico más antiguo.
      ContextAdaptationEngineV3.regimeHistory.delete(regimeKey);
      ContextAdaptationEngineV3.regimeLastCandleTime.set(regimeKey, lastCandleTime);
    } else {
      const isNewClosedCandle = previousRecordedTime === undefined ||
        lastCandleTime > previousRecordedTime;

      if (isNewClosedCandle) {
        if (H !== null) {
          let currentHurstRegime: HurstRegime = 'RANDOM';
          if (H > trendThreshold) currentHurstRegime = 'TRENDING';
          else if (H < revertThreshold) currentHurstRegime = 'MEAN_REVERTING';

          const history = ContextAdaptationEngineV3.regimeHistory.get(regimeKey) ?? [];
          history.push(currentHurstRegime);
          if (history.length > ContextAdaptationEngineV3.HURST_CONFIRM) history.shift();
          ContextAdaptationEngineV3.regimeHistory.set(regimeKey, history);
        } else {
          // DFA inválido: no se fabrica RANDOM y no se conserva una secuencia
          // de confirmaciones que atraviese una vela sin clasificación válida.
          ContextAdaptationEngineV3.regimeHistory.delete(regimeKey);
        }
        ContextAdaptationEngineV3.regimeLastCandleTime.set(regimeKey, lastCandleTime);
      }
      // Si el timestamp es el mismo, se reutiliza el historial sin añadir otra
      // confirmación. El Pipeline debe entregar snapshots de velas cerradas.
    }

    const rHistory = ContextAdaptationEngineV3.regimeHistory.get(regimeKey) ?? [];
    let market_regime: 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION' = 'TRANSITION';
    let regime_confidence: number | null = null;

    if (dfaUsable && H !== null && dfaRSquared !== null && dfaEstabilidad !== null) {
      const distanceFromRandom = Math.abs(H - 0.5);
      const distanceFactor = this.sigmoid(12 * (distanceFromRandom - 0.08));
      const qualityFactor = this.clamp((dfaRSquared - 0.50) / 0.45, 0, 1);
      const stabilityFactor = dfaEstabilidad;
      const volatilityPenalty = Math.min(1, Math.abs(Z_vol) / 2.0);
      const volatilityFactor = 1 - 0.3 * volatilityPenalty;

      // Puntuación heurística de calidad; no es probabilidad calibrada.
      const confidenceBase = (
        0.45 * distanceFactor +
        0.35 * qualityFactor +
        0.20 * stabilityFactor
      ) * volatilityFactor;

      if (rHistory.length === ContextAdaptationEngineV3.HURST_CONFIRM) {
        const consensus = rHistory.every(regime => regime === rHistory[0]);
        if (consensus) {
          market_regime = rHistory[0];
          regime_confidence = Math.min(1.0, confidenceBase * 1.2);
        } else {
          market_regime = 'TRANSITION';
          let confidence = confidenceBase;
          const previousRegime = rHistory[rHistory.length - 2];
          if (previousRegime === 'TRENDING' || previousRegime === 'MEAN_REVERTING') {
            confidence = Math.min(1.0, confidence * 1.1);
          }
          regime_confidence = confidence;
        }
      } else {
        market_regime = 'TRANSITION';
        regime_confidence = confidenceBase * 0.5;
      }
    }

    // IMPORTANTE: volatility_anomaly ya fue calculada separadamente.
    // No sobrescribir market_regime: un shock no demuestra tendencia Hurst.

    // BLOQUE 7 — EXECUTION REALITY (se conserva el cálculo entregado)
    let execution_adjusted_return: number | null = null;
    const rawSpread = options?.spread;
    const rawSlippageK = options?.slippage_k;

    if (
      typeof rawSpread === 'number' && Number.isFinite(rawSpread) &&
      typeof rawSlippageK === 'number' && Number.isFinite(rawSlippageK)
    ) {
      const slippage = rawSlippageK * ATR_t;
      const totalCost = rawSpread + slippage;
      const currentClose = data[N - 1].close;
      const previousClose = data[N - 2].close;

      if (previousClose > 0 && currentClose - totalCost > 0) {
        const netSimpleReturn = (
          currentClose - previousClose - totalCost
        ) / previousClose;
        execution_adjusted_return = Math.log1p(netSimpleReturn);
      }
    }

    // BLOQUE 8 — VOLUMEN
    const VOLUME_AVG_PERIOD = 20;
    const volumeCurrent = (() => {
      const value = data[N - 1]?.volume;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
      return value;
    })();

    const volumeAvg20 = (() => {
      if (N < VOLUME_AVG_PERIOD + 1) return null;
      let sum = 0;
      for (let i = N - VOLUME_AVG_PERIOD - 1; i < N - 1; i++) {
        const value = data[i]?.volume;
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
        sum += value;
      }
      return sum / VOLUME_AVG_PERIOD;
    })();

    const volumeRatio = (
      volumeCurrent !== null && volumeAvg20 !== null && volumeAvg20 > 0
    ) ? volumeCurrent / volumeAvg20 : null;

    const lastRange = Math.abs(data[N - 1].high - data[N - 1].low);
    const lastBody = Math.abs(data[N - 1].close - data[N - 1].open);
    const bodyRatioForVolume = lastRange > 0 ? lastBody / lastRange : null;

    const volumeStd20 = (() => {
      if (N < VOLUME_AVG_PERIOD + 1 || volumeAvg20 === null) return null;
      let sumSquared = 0;
      for (let i = N - VOLUME_AVG_PERIOD - 1; i < N - 1; i++) {
        const value = data[i]?.volume;
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
        sumSquared += Math.pow(value - volumeAvg20, 2);
      }
      return Math.sqrt(sumSquared / VOLUME_AVG_PERIOD);
    })();

    const volumeZScore = (
      volumeCurrent !== null && volumeAvg20 !== null &&
      volumeStd20 !== null && volumeStd20 > 0
    ) ? (volumeCurrent - volumeAvg20) / volumeStd20 : null;

    const avgRange20 = (() => {
      if (N < VOLUME_AVG_PERIOD + 1) return null;
      let sum = 0;
      for (let i = N - VOLUME_AVG_PERIOD - 1; i < N - 1; i++) {
        const high = data[i]?.high;
        const low = data[i]?.low;
        if (typeof high !== 'number' || typeof low !== 'number') return null;
        sum += Math.abs(high - low);
      }
      return sum / VOLUME_AVG_PERIOD;
    })();

    const isVolumeConfirmation = (
      volumeRatio !== null && bodyRatioForVolume !== null
    ) ? volumeRatio > 1.5 && bodyRatioForVolume > 0.6 : null;

    const isVolumeDivergence = (
      volumeRatio !== null && bodyRatioForVolume !== null
    ) ? volumeRatio < 0.7 && bodyRatioForVolume > 0.6 : null;

    const isVolumeSpike = volumeZScore !== null
      ? volumeZScore > 2.5
      : null;

    const churnDetected = (
      volumeRatio !== null && avgRange20 !== null
    ) ? lastRange < avgRange20 * 0.5 && volumeRatio > 1.5 : null;

    // BLOQUE 9 — EQUAL HIGHS / EQUAL LOWS
    const EQ_LOOKBACK = 50;
    const EQ_PIVOT_LOOKBACK = 5;
    const EQ_TOLERANCE_ATR = 0.15;
    const equalHighs: Array<{
      price: number;
      touches: number;
      swing_prices: number[];
      last_touch_bars_ago: number;
      status: 'ACTIVE' | 'SWEPT';
    }> = [];
    const equalLows: Array<{
      price: number;
      touches: number;
      swing_prices: number[];
      last_touch_bars_ago: number;
      status: 'ACTIVE' | 'SWEPT';
    }> = [];

    if (N >= EQ_LOOKBACK + EQ_PIVOT_LOOKBACK) {
      const windowStart = N - EQ_LOOKBACK;
      const tolerance = ATR_t * EQ_TOLERANCE_ATR;
      const swingHighs: Array<{ price: number; index: number }> = [];
      const swingLows: Array<{ price: number; index: number }> = [];

      for (
        let i = windowStart + EQ_PIVOT_LOOKBACK;
        i < N - EQ_PIVOT_LOOKBACK;
        i++
      ) {
        const currentHigh = data[i].high;
        const currentLow = data[i].low;
        let isSwingHigh = true;
        let isSwingLow = true;

        for (let k = 1; k <= EQ_PIVOT_LOOKBACK; k++) {
          if (data[i - k].high >= currentHigh || data[i + k].high >= currentHigh) {
            isSwingHigh = false;
          }
          if (data[i - k].low <= currentLow || data[i + k].low <= currentLow) {
            isSwingLow = false;
          }
          if (!isSwingHigh && !isSwingLow) break;
        }

        if (isSwingHigh) swingHighs.push({ price: currentHigh, index: i });
        if (isSwingLow) swingLows.push({ price: currentLow, index: i });
      }

      const groupSwings = (
        swings: Array<{ price: number; index: number }>,
        direction: 'HIGH' | 'LOW',
      ) => {
        const groups: Array<{
          price: number;
          touches: number;
          swing_prices: number[];
          last_touch_bars_ago: number;
          status: 'ACTIVE' | 'SWEPT';
        }> = [];
        const used = new Set<number>();
        const sortedSwings = [...swings].sort((a, b) => b.price - a.price);

        for (let i = 0; i < sortedSwings.length; i++) {
          if (used.has(i)) continue;
          const base = sortedSwings[i];
          const prices = [base.price];
          const indices = [base.index];
          used.add(i);

          for (let j = i + 1; j < sortedSwings.length; j++) {
            if (used.has(j)) continue;
            const candidate = sortedSwings[j];
            if (Math.abs(candidate.price - base.price) <= tolerance) {
              prices.push(candidate.price);
              indices.push(candidate.index);
              used.add(j);
            }
          }

          if (prices.length >= 2) {
            const latestIndex = Math.max(...indices);
            const barsAgo = N - 1 - latestIndex;
            const currentPrice = data[N - 1].close;
            const status: 'ACTIVE' | 'SWEPT' = direction === 'HIGH'
              ? (currentPrice > base.price + tolerance ? 'SWEPT' : 'ACTIVE')
              : (currentPrice < base.price - tolerance ? 'SWEPT' : 'ACTIVE');

            groups.push({
              price: Number(base.price.toFixed(5)),
              touches: prices.length,
              swing_prices: prices.map(price => Number(price.toFixed(5))),
              last_touch_bars_ago: barsAgo,
              status,
            });
          }
        }
        return groups;
      };

      equalHighs.push(...groupSwings(swingHighs, 'HIGH')
        .sort((a, b) => b.price - a.price).slice(0, 10));
      equalLows.push(...groupSwings(swingLows, 'LOW')
        .sort((a, b) => b.price - a.price).slice(0, 10));
    }

    // BLOQUE 10 — TOUCH MAP
    const TOUCH_LOOKBACK = 50;
    const PIVOT_LOOKBACK = 5;
    const TOUCH_TOLERANCE_ATR = 0.20;
    const touchMap: Array<{
      price: number;
      touches: number;
      volume_avg: number | null;
      last_touch_bars_ago: number | null;
      type: 'HIGH' | 'LOW';
    }> = [];

    if (N >= TOUCH_LOOKBACK + PIVOT_LOOKBACK) {
      const windowStart = N - TOUCH_LOOKBACK;
      const tolerance = ATR_t * TOUCH_TOLERANCE_ATR;
      const pivots: Array<{ price: number; index: number; type: 'HIGH' | 'LOW' }> = [];

      for (let i = windowStart + PIVOT_LOOKBACK; i < N - PIVOT_LOOKBACK; i++) {
        const currentHigh = data[i].high;
        const currentLow = data[i].low;
        let isPivotHigh = true;
        let isPivotLow = true;

        for (let k = 1; k <= PIVOT_LOOKBACK; k++) {
          if (data[i - k].high >= currentHigh || data[i + k].high >= currentHigh) {
            isPivotHigh = false;
          }
          if (data[i - k].low <= currentLow || data[i + k].low <= currentLow) {
            isPivotLow = false;
          }
          if (!isPivotHigh && !isPivotLow) break;
        }

        if (isPivotHigh) pivots.push({ price: currentHigh, index: i, type: 'HIGH' });
        if (isPivotLow) pivots.push({ price: currentLow, index: i, type: 'LOW' });
      }

      for (const pivot of pivots) {
        let touches = 0;
        let volumeSum = 0;
        let volumeCount = 0;
        let volumeValid = true;
        let lastTouchIndex = -1;

        for (let j = windowStart; j < N; j++) {
          const candle = data[j];
          const touched = pivot.type === 'HIGH'
            ? Math.abs(candle.high - pivot.price) <= tolerance
            : Math.abs(candle.low - pivot.price) <= tolerance;

          if (!touched) continue;
          touches++;
          const volume = candle.volume;
          if (typeof volume === 'number' && Number.isFinite(volume) && volume >= 0) {
            volumeSum += volume;
            volumeCount++;
          } else {
            volumeValid = false;
          }
          lastTouchIndex = j;
        }

        if (touches >= 2) {
          touchMap.push({
            price: Number(pivot.price.toFixed(5)),
            touches,
            volume_avg: volumeValid && volumeCount === touches
              ? Number((volumeSum / volumeCount).toFixed(2))
              : null,
            last_touch_bars_ago: lastTouchIndex >= 0 ? N - 1 - lastTouchIndex : null,
            type: pivot.type,
          });
        }
      }

      touchMap.sort((a, b) => b.price - a.price);
      if (touchMap.length > 20) {
        touchMap.sort((a, b) => b.touches - a.touches);
        touchMap.length = 20;
        touchMap.sort((a, b) => b.price - a.price);
      }
    }

    // BLOQUE 11 — ENRIQUECER VELAS
    // ATR_array[0] corresponde a data[14]. Cada vela recibe su propio ATR.
    const enrichedCandles: ContextAdaptationOutputV3['enrichedCandles'] = [];
    for (let i = ATR_PERIOD; i < N; i++) {
      const atrIndex = i - ATR_PERIOD;
      const atrForCandle = ATR_array[atrIndex];
      if (!Number.isFinite(atrForCandle)) {
        console.error(`[C1: ABORTO] ATR inválido para la vela ${i}.`);
        return null;
      }

      enrichedCandles.push({
        time: data[i].time,
        open: data[i].open,
        high: data[i].high,
        low: data[i].low,
        close: data[i].close,
        volume: data[i].volume,
        atr: atrForCandle,
        volatility_z: Z_vol,
      });
    }

    return {
      volatility_z: Z_vol,
      volatility_anomaly,
      atr_absolute: ATR_t,
      atr_ratio,
      atr_pips: ATR_t / pipFactor,
      spread_pips: (
        typeof rawSpread === 'number' && Number.isFinite(rawSpread)
      ) ? Number((rawSpread / pipFactor).toFixed(2)) : null,
      volume_current: volumeCurrent !== null ? Number(volumeCurrent.toFixed(2)) : null,
      volume_avg_20: volumeAvg20 !== null ? Number(volumeAvg20.toFixed(2)) : null,
      volume_ratio: volumeRatio !== null ? Number(volumeRatio.toFixed(4)) : null,
      volume_z_score: volumeZScore !== null ? Number(volumeZScore.toFixed(4)) : null,
      is_volume_confirmation: isVolumeConfirmation,
      is_volume_divergence: isVolumeDivergence,
      is_volume_spike: isVolumeSpike,
      churn_detected: churnDetected,
      touch_map: touchMap,
      equal_highs: equalHighs,
      equal_lows: equalLows,
      market_regime,
      market_regime_confidence: regime_confidence !== null
        ? Number(regime_confidence.toFixed(4))
        : null,
      adjusted_params: { rsi_period },
      enrichedCandles,
      execution_adjusted_return,
    };
  }
}
