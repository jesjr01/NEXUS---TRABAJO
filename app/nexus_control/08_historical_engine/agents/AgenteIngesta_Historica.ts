// ============================================================================
// NQCL-8 — AGENTE INGESTA HISTORICA — OPERATIVO
// ============================================================================
// Recibe velas OHLCV del EA (o carga manual), las valida, deduplica y
// entrega al HistoricalDataStore. Observer pasivo — nunca actúa en el pipeline.
// ACTIVACIÓN: Fase 8 — OPERATIVO
// ============================================================================

import { HistoricalDataStore, OHLCVCandle, SaveResult } from '../HistoricalDataStore';

const TIMEFRAMES_ALLOWED = new Set(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1']);
const MARKETS_ALLOWED    = new Set(['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500',
                                     'EURUSD#', 'XAUUSD#', 'BTCUSD#', 'GBPUSD#']);

export interface IngestResult extends SaveResult {
  errors: string[];
  validationPassed: boolean;
}

const g = global as any;
if (!g.__nqcl8_ingesta_stats) g.__nqcl8_ingesta_stats = {} as Record<string, { candles: number; lastIngest: number }>;

export class AgenteIngesta_Historica {

  // ── Punto de entrada principal ────────────────────────────────────────────
  public static ingest(
    rawMarket:    string,
    rawTimeframe: string,
    candles:      OHLCVCandle[]
  ): IngestResult {
    const errors: string[] = [];

    // Normalizar símbolo (remover sufijos de broker como #, .)
    const market    = rawMarket.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const timeframe = rawTimeframe.toUpperCase();

    // Validaciones básicas
    if (!market) {
      errors.push('market inválido');
      return AgenteIngesta_Historica._fail(rawMarket, rawTimeframe, candles.length, errors);
    }

    if (!TIMEFRAMES_ALLOWED.has(timeframe)) {
      errors.push(`timeframe '${timeframe}' no soportado — permitidos: ${[...TIMEFRAMES_ALLOWED].join(',')}`);
      return AgenteIngesta_Historica._fail(market, timeframe, candles.length, errors);
    }

    if (!Array.isArray(candles) || candles.length === 0) {
      errors.push('candles[] vacío o inválido');
      return AgenteIngesta_Historica._fail(market, timeframe, 0, errors);
    }

    // Filtrar velas malformadas
    const valid = candles.filter(c =>
      typeof c.time   === 'number' && c.time > 0 &&
      typeof c.open   === 'number' && c.open > 0 &&
      typeof c.high   === 'number' && c.high >= c.open &&
      typeof c.low    === 'number' && c.low  <= c.open &&
      typeof c.close  === 'number' && c.close > 0 &&
      typeof c.volume === 'number'
    );

    const invalidCount = candles.length - valid.length;
    if (invalidCount > 0) {
      errors.push(`${invalidCount} velas malformadas ignoradas`);
    }

    if (valid.length === 0) {
      errors.push('ninguna vela pasó validación');
      return AgenteIngesta_Historica._fail(market, timeframe, candles.length, errors);
    }

    // Guardar en disco
    const result = HistoricalDataStore.save(market, timeframe, valid);

    // Actualizar estadísticas globales
    const key = `${market}:${timeframe}`;
    g.__nqcl8_ingesta_stats[key] = {
      candles:    result.total,
      lastIngest: Date.now(),
    };

    // Calcular el Gran Total sumado para el mercado actual (ej: M5 + M15 + H1)
    let granTotal = 0;
    for (const k of Object.keys(g.__nqcl8_ingesta_stats)) {
      if (k.startsWith(market + ':')) {
        granTotal += g.__nqcl8_ingesta_stats[k].candles;
      }
    }

    console.log(
      `[NQCL-8][${market}:${timeframe}] Ingesta: ` +
      `recibidas=${result.received} nuevas=${result.stored} ` +
      `duplicados=${result.duplicates} subtotal_tf=${result.total} ` +
      `| 📊 GRAN TOTAL ${market} = ${granTotal} velas en RAM`
    );

    return {
      ...result,
      errors,
      validationPassed: true,
    };
  }

  // ── Estadísticas de ingesta ───────────────────────────────────────────────
  public static getStats(): Record<string, { candles: number; lastIngest: number }> {
    // Mezclar estadísticas en memoria con lo que hay en disco
    const fromDisk = HistoricalDataStore.getAvailable();
    const result: Record<string, { candles: number; lastIngest: number }> = {};
    for (const [key, info] of Object.entries(fromDisk)) {
      result[key] = {
        candles:    info.candles,
        lastIngest: g.__nqcl8_ingesta_stats[key]?.lastIngest ?? info.lastTime * 1000,
      };
    }
    return result;
  }

  // ── Helper de retorno de fallo ────────────────────────────────────────────
  private static _fail(
    market:    string,
    timeframe: string,
    received:  number,
    errors:    string[]
  ): IngestResult {
    return {
      market, timeframe,
      received, stored: 0, duplicates: 0, total: 0,
      errors,
      validationPassed: false,
    };
  }
}
