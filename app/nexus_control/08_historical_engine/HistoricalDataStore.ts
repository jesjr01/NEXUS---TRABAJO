// ============================================================================
// NQCL-8 — HISTORICAL DATA STORE — OPERATIVO
// ============================================================================
// Persiste y consulta velas OHLCV históricas en disco para el NQCL.
// Ubicación física: nexus_data/nqcl_historial/{MARKET}_{TIMEFRAME}.json
// Máximo 5000 velas por clave (rolling window).
// Deduplicación por timestamp — nunca duplica la misma vela.
// ACTIVACIÓN: Fase 8 — OPERATIVO
// ============================================================================

import fs   from 'fs';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';

export interface OHLCVCandle {
  time:   number;  // Unix timestamp (segundos)
  open:   number;
  high:   number;
  low:    number;
  close:  number;
  volume: number;
}

export interface SaveResult {
  market:     string;
  timeframe:  string;
  received:   number;
  stored:     number;
  duplicates: number;
  total:      number;  // total en disco tras guardar
}

// ── Directorio físico de datos históricos del NQCL ───────────────────────────
const HIST_DIR  = nexusPath('nqcl_historial');
const MAX_PER_KEY = 5000;

// ── Asegurar que el directorio existe al cargar el módulo ────────────────────
function ensureDir(): void {
  if (!fs.existsSync(HIST_DIR)) {
    fs.mkdirSync(HIST_DIR, { recursive: true });
    console.log('[NQCL-8] Carpeta nqcl_historial creada.');
  }
}
ensureDir();

// ── Nombre de archivo por clave ──────────────────────────────────────────────
function keyToFile(market: string, timeframe: string): string {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return path.join(HIST_DIR, `${safe(market)}_${safe(timeframe)}.json`);
}

export class HistoricalDataStore {

  // ── Guardar velas (merge + dedup + rolling trim) ──────────────────────────
  public static save(market: string, timeframe: string, candles: OHLCVCandle[]): SaveResult {
    try {
      const existing = HistoricalDataStore.load(market, timeframe);
      const existSet = new Set(existing.map(c => c.time));

      let duplicates = 0;
      const newOnes: OHLCVCandle[] = [];
      for (const c of candles) {
        if (existSet.has(c.time)) { duplicates++; continue; }
        newOnes.push(c);
      }

      // Merge, ordenar por tiempo y recortar al máximo
      const merged = [...existing, ...newOnes]
        .sort((a, b) => a.time - b.time)
        .slice(-MAX_PER_KEY);

      const filePath = keyToFile(market, timeframe);
      fs.writeFileSync(filePath, JSON.stringify({ market, timeframe, savedAt: Date.now(), candles: merged }, null, 0), 'utf-8');

      return {
        market, timeframe,
        received:   candles.length,
        stored:     newOnes.length,
        duplicates,
        total:      merged.length,
      };
    } catch (err) {
      console.error(`[NQCL-8] Error guardando ${market}:${timeframe}:`, err);
      return { market, timeframe, received: candles.length, stored: 0, duplicates: 0, total: 0 };
    }
  }

  // ── Cargar velas desde disco ──────────────────────────────────────────────
  public static load(market: string, timeframe: string): OHLCVCandle[] {
    try {
      const filePath = keyToFile(market, timeframe);
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf-8').trim();
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.candles) ? parsed.candles : [];
    } catch {
      return [];
    }
  }

  // ── Resumen de datos disponibles en disco ─────────────────────────────────
  public static getAvailable(): Record<string, { candles: number; lastTime: number }> {
    try {
      ensureDir();
      const files = fs.readdirSync(HIST_DIR).filter(f => f.endsWith('.json'));
      const result: Record<string, { candles: number; lastTime: number }> = {};
      for (const file of files) {
        try {
          const raw = fs.readFileSync(path.join(HIST_DIR, file), 'utf-8').trim();
          const parsed = JSON.parse(raw);
          if (parsed?.market && parsed?.timeframe && Array.isArray(parsed.candles)) {
            const key = `${parsed.market}:${parsed.timeframe}`;
            const last = parsed.candles[parsed.candles.length - 1]?.time ?? 0;
            result[key] = { candles: parsed.candles.length, lastTime: last };
          }
        } catch { /* archivo corrupto — ignorar */ }
      }
      return result;
    } catch {
      return {};
    }
  }

  // ── Limpiar datos de un mercado/timeframe ─────────────────────────────────
  public static clear(market: string, timeframe: string): boolean {
    try {
      const filePath = keyToFile(market, timeframe);
      if (fs.existsSync(filePath)) { fs.unlinkSync(filePath); return true; }
      return false;
    } catch {
      return false;
    }
  }
}
