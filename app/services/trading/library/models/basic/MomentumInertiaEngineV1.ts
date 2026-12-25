import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

export class MomentumInertiaEngineV1 implements IModel {
  id: string = 'math_momentum_inertia_v1';
  name: string = 'Momentum Inertia Engine V1 (Impulse Leg)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version: string = '3.2.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'trend' };

  parameters = {
    lookback_window: 20,        // 10 velas (50 min) - Suficiente para el impulso de scalp
    swing_length: 1,            // 1 vela a cada lado - Confirmación rápida (5 min)
    pip_factor: 0.0001,
    min_directional_pct: 0.60,
    max_overlap_pct: 0.50,
    max_pullback_pct: 0.50,
    min_relative_speed: 1.25
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    // PROTECCIÓN 1: Datos insuficientes (real)
    if (!data || data.length < this.parameters.lookback_window) {
      return null;
    }

    const currentCandle = data[data.length - 1];
    const currentATR = currentCandle.atr;

    // PROTECCIÓN 2: ATR ausente (dato corrupto, Tolerancia Cero)
    if (currentATR === undefined || currentATR === null || !Number.isFinite(currentATR) || currentATR <= 0) {
      return null;
    }

    const lookback = this.parameters.lookback_window;
    const swingLen = this.parameters.swing_length;
    const pipFactor = this.parameters.pip_factor;
    // Procesa el array completo recibido desde el router
    const window = data;

    // 1. BÚSQUEDA DE PIVOTES
    const pivotHighs: { index: number; price: number }[] = [];
    const pivotLows: { index: number; price: number }[] = [];

    for (let i = swingLen; i < window.length - swingLen; i++) {
      let isHigh = true;
      let isLow = true;
      for (let j = 1; j <= swingLen; j++) {
        if (window[i].high <= window[i - j].high || window[i].high <= window[i + j].high) isHigh = false;
        if (window[i].low >= window[i - j].low || window[i].low >= window[i + j].low) isLow = false;
      }
      if (isHigh) pivotHighs.push({ index: i, price: window[i].high });
      if (isLow) pivotLows.push({ index: i, price: window[i].low });
    }

    // 2. DIRECCIÓN Y ORIGEN (CON DEGRADACIÓN CONTROLADA)
    let isBullish: boolean | null = null;
    let originPrice: number | null = null;
    let originIndex: number | null = null;
    let isDegraded = false;

    if (pivotHighs.length >= 2 && pivotLows.length >= 2) {
      const lastHigh = pivotHighs[pivotHighs.length - 1].price;
      const prevHigh = pivotHighs[pivotHighs.length - 2].price;
      const lastLow = pivotLows[pivotLows.length - 1].price;
      const prevLow = pivotLows[pivotLows.length - 2].price;

      if (lastHigh > prevHigh && lastLow > prevLow) isBullish = true;
      else if (lastHigh < prevHigh && lastLow < prevLow) isBullish = false;

      if (isBullish === true) {
        const lastSwingLow = pivotLows[pivotLows.length - 1];
        originPrice = lastSwingLow.price;
        originIndex = lastSwingLow.index;
      } else if (isBullish === false) {
        const lastSwingHigh = pivotHighs[pivotHighs.length - 1];
        originPrice = lastSwingHigh.price;
        originIndex = lastSwingHigh.index;
      }
    }

    // DEGRADACIÓN: Si no hay pivotes suficientes, NO devolvemos null. 
    // Entregamos metadata degradada (0 pips, calidad false) para que C6 decida.
    if (originPrice === null || originIndex === null) {
      isDegraded = true;
      // Fallback para que el resto del cálculo no explote
      isBullish = currentCandle.close >= window[0].close;
      originPrice = isBullish ? Math.min(...window.map(c => c.low)) : Math.max(...window.map(c => c.high));
      originIndex = window.findIndex(c => (isBullish ? c.low : c.high) === originPrice);
      if (originIndex === -1) originIndex = 0;
    }

    const lastClose = currentCandle.close;
    const legCandles = window.slice(originIndex);
    const barsInLeg = legCandles.length;

    // Si la pierna es de menos de 2 velas, degradamos también
    const legDistance = Math.abs(lastClose - originPrice);
    const legPips = barsInLeg >= 2 ? legDistance / pipFactor : 0;
    const velocity = barsInLeg >= 2 ? legPips / barsInLeg : 0;

    // 3. FILTROS DE CALIDAD
    let directionalPct = 0;
    let avgOverlapPct = 0;
    let maxPullback = 0;
    let relativeSpeed = 1.0;

    if (!isDegraded && barsInLeg >= 2) {
      let directionalCandles = 0;
      for (const c of legCandles) {
        if (isBullish && c.close > c.open) directionalCandles++;
        if (!isBullish && c.close < c.open) directionalCandles++;
      }
      directionalPct = directionalCandles / barsInLeg;

      let totalOverlap = 0;
      let overlapCount = 0;
      for (let i = 1; i < legCandles.length; i++) {
        const prev = legCandles[i - 1];
        const curr = legCandles[i];
        const overlapHigh = Math.min(prev.high, curr.high);
        const overlapLow = Math.max(prev.low, curr.low);
        const overlap = Math.max(0, overlapHigh - overlapLow);
        const range = Math.max(prev.high - prev.low, 0.00001);
        totalOverlap += (overlap / range);
        overlapCount++;
      }
      avgOverlapPct = overlapCount > 0 ? (totalOverlap / overlapCount) : 0;

      let extremePoint = originPrice;
      for (const c of legCandles) {
        if (isBullish) {
          if (c.high > extremePoint) extremePoint = c.high;
          const pullback = (extremePoint - c.low) / (legDistance || 0.00001);
          if (pullback > maxPullback) maxPullback = pullback;
        } else {
          if (c.low < extremePoint) extremePoint = c.low;
          const pullback = (c.high - extremePoint) / (legDistance || 0.00001);
          if (pullback > maxPullback) maxPullback = pullback;
        }
      }

      const pastWindow = data.slice(-(lookback * 2), -lookback);
      let pastVelocity = 0;
      if (pastWindow.length > 0) {
        const pastHigh = Math.max(...pastWindow.map(c => c.high));
        const pastLow = Math.min(...pastWindow.map(c => c.low));
        const pastRangePips = (pastHigh - pastLow) / pipFactor;
        pastVelocity = pastRangePips / pastWindow.length;
      }
      relativeSpeed = pastVelocity > 0 ? (velocity / pastVelocity) : 1.0;
    }

    const passesDirectional = directionalPct >= this.parameters.min_directional_pct;
    const passesOverlap = avgOverlapPct <= this.parameters.max_overlap_pct;
    const passesPullback = maxPullback <= this.parameters.max_pullback_pct;
    const passesSpeed = relativeSpeed >= this.parameters.min_relative_speed;
    const isQualityImpulse = !isDegraded && barsInLeg >= 2 && passesDirectional && passesOverlap && passesPullback && passesSpeed;

    // 4. INERCIA Y PROYECCIÓN
    const atrPips = currentATR / pipFactor;
    const safeAtr = atrPips > 0.1 ? atrPips : 0.1;
    const rawInertia = velocity / (safeAtr * 0.5);
    const qualityMultiplier = isQualityImpulse ? 1.0 : 0.5;
    const inertiaScore = Math.max(0, Math.min(1, Math.tanh(rawInertia) * qualityMultiplier));
    const projectedTargetPips = legPips;

    const direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    const confidence = 0;

    // 5. RETORNO (Siempre entrega metadata, nunca null por falta de patrón)
    return {
      direction,
      confidence,
      value: Number(legPips.toFixed(1)),
      metadata: {
        impulse_leg_pips: Number(legPips.toFixed(1)),
        impulse_bars: barsInLeg,
        velocity_pips_per_bar: Number(velocity.toFixed(2)),
        projected_target_pips: Number(projectedTargetPips.toFixed(1)),
        inertia_strength_score: Number(inertiaScore.toFixed(4)),
        is_bullish_leg: isBullish,
        is_quality_impulse: isQualityImpulse,
        quality_checks: {
          directional_pct: Number(directionalPct.toFixed(2)),
          avg_overlap_pct: Number(avgOverlapPct.toFixed(2)),
          max_pullback_pct: Number(maxPullback.toFixed(2)),
          relative_speed: Number(relativeSpeed.toFixed(2))
        },
        pivot_highs_count: pivotHighs.length,
        pivot_lows_count: pivotLows.length,
        origin_price: Number(originPrice.toFixed(5)),
        origin_index: originIndex,
        is_degraded: isDegraded, // <-- C6 sabrá que este dato está degradado
        model_type: 'math_momentum_inertia_v1'
      }
    };
  }

  update(newData: any): void {}
  release(): void {}
}