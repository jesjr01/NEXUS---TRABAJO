import { TickData } from '../LiveMarketEngine';

export class SecureDataBridge {
  /**
   * Filtra y normaliza los datos de entrada hacia el Sandbox.
   * Elimina cualquier referencia a objetos del sistema principal.
   */
  static normalizeInput(marketData: TickData[]): string {
    // Serialización estricta para romper referencias de memoria
    const safeData = marketData.map(tick => ({
      t: tick.time,
      o: tick.open,
      h: tick.high,
      l: tick.low,
      c: tick.close,
      v: tick.volume
    }));
    return JSON.stringify(safeData);
  }

  /**
   * Valida y estructura la salida del Sandbox antes de inyectarla al Quant Engine.
   */
  static validateOutput(rawOutput: string): any[] {
    try {
      const parsed = JSON.parse(rawOutput);
      
      if (!Array.isArray(parsed)) {
        throw new Error('La salida del indicador debe ser un array.');
      }

      // Sanitización de señales
      return parsed.map(signal => ({
        id: String(signal.id || 'unknown').substring(0, 50),
        type: ['trend', 'momentum', 'volatility', 'volume'].includes(signal.type) ? signal.type : 'momentum',
        value: Math.max(-1, Math.min(1, Number(signal.value) || 0)), // Clamp entre -1 y 1
        weight: Math.max(0, Math.min(1, Number(signal.weight) || 0.5)) // Clamp entre 0 y 1
      }));
    } catch (e) {
      console.error('SecureDataBridge: Error validando salida del sandbox', e);
      return []; // Fallback seguro
    }
  }
}
