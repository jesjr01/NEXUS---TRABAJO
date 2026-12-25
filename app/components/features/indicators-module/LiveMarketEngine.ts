/**
 * FASE 6 — Motor de Señales en Tiempo Real
 * Simulación de streaming de datos OHLCV con latencia ultrabaja.
 */



export interface TickData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export class LiveMarketEngine {
  private lastTick: TickData;
  private intervalId: NodeJS.Timeout | null = null;
  private onTickCallback: (tick: TickData) => void;

  constructor(initialPrice: number, onTick: (tick: TickData) => void) {
    this.onTickCallback = onTick;
    this.lastTick = {
      time: Math.floor(Date.now() / 1000),
      open: initialPrice,
      high: initialPrice,
      low: initialPrice,
      close: initialPrice,
      volume: 0
    };
  }

  start(intervalMs: number = 1000) {
    if (this.intervalId) return;

    this.intervalId = setInterval(() => {
      const tick = this.generateTick();
      this.onTickCallback(tick);
    }, intervalMs);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private generateTick(): TickData {
    const volatility = 0.0002;
    const change = (Math.random() - 0.5) * volatility;
    
    const newClose = this.lastTick.close + change;
    const newHigh = Math.max(this.lastTick.high, newClose);
    const newLow = Math.min(this.lastTick.low, newClose);
    const newVolume = this.lastTick.volume + Math.floor(Math.random() * 100);

    // Si ha pasado un minuto (o el intervalo que definamos), creamos una nueva vela
    // Para esta simulación, actualizamos la misma vela "en vivo"
    this.lastTick = {
      ...this.lastTick,
      close: newClose,
      high: newHigh,
      low: newLow,
      volume: newVolume,
      // Mantenemos el mismo tiempo para simular la actualización de la vela actual
    };

    return this.lastTick;
  }

  /**
   * Simula el cierre de una vela y el inicio de una nueva
   */
  nextCandle() {
    const nextTime = this.lastTick.time + 60; // +1 minuto
    this.lastTick = {
      time: nextTime,
      open: this.lastTick.close,
      high: this.lastTick.close,
      low: this.lastTick.close,
      close: this.lastTick.close,
      volume: 0
    };
  }
}
