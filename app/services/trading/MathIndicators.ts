export class MathIndicators {
  static SMA(data: number[], period: number): number {
    if (data.length < period) return data[data.length - 1] || 0;
    const slice = data.slice(-period);
    const sum = slice.reduce((a, b) => a + b, 0);
    return sum / period;
  }

  static EMA(data: number[], period: number): number {
    if (data.length < period) return data[data.length - 1] || 0;
    const k = 2 / (period + 1);
    let ema = this.SMA(data.slice(0, period), period);
    for (let i = period; i < data.length; i++) {
      ema = (data[i] - ema) * k + ema;
    }
    return ema;
  }

  static MACD(data: number[], fastPeriod: number = 12, slowPeriod: number = 26, signalPeriod: number = 9) {
    if (data.length < slowPeriod + signalPeriod) return { macd: 0, signal: 0, histogram: 0 };
    
    const macdLine: number[] = [];
    for (let i = slowPeriod; i <= data.length; i++) {
      const slice = data.slice(0, i);
      const fastEma = this.EMA(slice, fastPeriod);
      const slowEma = this.EMA(slice, slowPeriod);
      macdLine.push(fastEma - slowEma);
    }
    
    const currentMacd = macdLine[macdLine.length - 1];
    const signalLine = this.EMA(macdLine, signalPeriod);
    
    return {
      macd: currentMacd,
      signal: signalLine,
      histogram: currentMacd - signalLine
    };
  }

  static RSI(data: number[], period: number = 14): number {
    if (data.length <= period) return 50;
    
    let gains = 0;
    let losses = 0;
    
    for (let i = data.length - period; i < data.length; i++) {
      const diff = data[i] - data[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    
    let avgGain = gains / period;
    let avgLoss = losses / period;
    
    if (avgLoss === 0) return 100;
    
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  static BollingerBands(data: number[], period: number = 20, stdDevMultiplier: number = 2) {
    if (data.length < period) {
      const current = data[data.length - 1] || 0;
      return { upper: current, middle: current, lower: current };
    }
    
    const slice = data.slice(-period);
    const sma = this.SMA(slice, period);
    
    const squaredDiffs = slice.map(val => Math.pow(val - sma, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / period;
    const stdDev = Math.sqrt(variance);
    
    return {
      upper: sma + (stdDev * stdDevMultiplier),
      middle: sma,
      lower: sma - (stdDev * stdDevMultiplier)
    };
  }

  static ATR(highs: number[], lows: number[], closes: number[], period: number = 14): number {
    if (highs.length <= period) {
      return highs[highs.length - 1] - lows[lows.length - 1] || 0.001;
    }
    
    const trs: number[] = [];
    for (let i = 1; i < highs.length; i++) {
      const hl = highs[i] - lows[i];
      const hc = Math.abs(highs[i] - closes[i - 1]);
      const lc = Math.abs(lows[i] - closes[i - 1]);
      trs.push(Math.max(hl, hc, lc));
    }
    
    return this.SMA(trs, period);
  }

  static KalmanFilter(data: number[], q: number = 0.01, r: number = 0.1) {
    if (data.length === 0) return { filtered: [], direction: 'LATERAL', current: 0, delta: 0 };
    
    let x = data[0]; // Initial state estimate
    let p = 1.0;     // Initial estimate uncertainty
    const filtered: number[] = [];

    for (let i = 0; i < data.length; i++) {
      // 1. Predicción
      p = p + q;
      
      // 2. Actualización
      const k = p / (p + r); // Ganancia de Kalman
      x = x + k * (data[i] - x);
      p = (1 - k) * p;
      
      filtered.push(x);
    }

    const current = filtered[filtered.length - 1];
    const previous = filtered.length > 1 ? filtered[filtered.length - 2] : current;
    const delta = current - previous;
    
    // Umbral de lateralidad (ej. 0.00002 para EURUSD)
    const threshold = 0.00002; 
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    
    if (delta > threshold) direction = 'ALCISTA';
    else if (delta < -threshold) direction = 'BAJISTA';

    return { filtered, direction, current, delta };
  }
}
