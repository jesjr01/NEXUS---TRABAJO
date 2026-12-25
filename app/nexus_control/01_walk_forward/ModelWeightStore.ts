// ============================================================================
// NQCL-1 — MODEL WEIGHT STORE — OPERATIVO
// ============================================================================
// Almacén de pesos versionados por mercado y cluster.
// setWeights(): escribe a RAM + JSON en disco
// loadFromDisk(): carga al arranque del servidor (WFOScheduler.start)
// getWeights(): C4 EnsembleFusionModel_* leen en blending
//
// FLUJO: WalkForwardEngine → setWeights() → wfo_weights.json
//        Servidor arranca → loadFromDisk() → cache RAM
//        C4 process() → getWeights() → blending con hardcoded
// ACTIVACIÓN: Fase 3 — OPERATIVO
// ============================================================================

import * as fs   from 'fs';
import * as path from 'path';
// [FASE 2] Worker Pool — escritura de wfo_weights.json en hilo separado
import { WorkerPoolManager } from '@/app/sistema_administracion/workers/WorkerPoolManager';


export interface WFOClusterWeights {
  [modelId: string]: number;
}

export interface WFOMarketWeights {
  MAYOR:     WFOClusterWeights;
  MENOR:     WFOClusterWeights;
  OPERACION: WFOClusterWeights;
}

export interface WFOWeights {
  version:     string;
  lastUpdated: number | null;
  markets: {
    XAUUSD: WFOMarketWeights;
    EURUSD: WFOMarketWeights;
    BTCUSD: WFOMarketWeights;
    GBPUSD: WFOMarketWeights;
    SP500:  WFOMarketWeights;
  };
}

export interface WFODataSnapshot {
  market:       string;
  timeframe:    string;
  candles:      any[];
  closedTrades: any[];
  capturedAt:   number;
}

// Path al JSON en disco
const JSON_PATH = path.join(process.cwd(), 'app', 'nexus_control', '01_walk_forward', 'store', 'wfo_weights.json');

// Cache global — sobrevive hot-reloads
const g = global as any;
if (!g.__nqcl_wfo_cache) g.__nqcl_wfo_cache = null;

const EMPTY_WEIGHTS: WFOWeights = {
  version: '1.0.0',
  lastUpdated: null,
  markets: {
    XAUUSD: { MAYOR: {}, MENOR: {}, OPERACION: {} },
    EURUSD: { MAYOR: {}, MENOR: {}, OPERACION: {} },
    BTCUSD: { MAYOR: {}, MENOR: {}, OPERACION: {} },
    GBPUSD: { MAYOR: {}, MENOR: {}, OPERACION: {} },
    SP500:  { MAYOR: {}, MENOR: {}, OPERACION: {} },
  },
};

export class ModelWeightStore {

  // ── Carga desde JSON en arranque ──────────────────────────────────────────
  public static loadFromDisk(): void {
    try {
      // [FASE 2] Guard defensivo — garantiza que store/ existe antes de leer/escribir
      // Protege contra borrados manuales del directorio sin reiniciar el servidor.
      const storeDir = path.dirname(JSON_PATH);
      if (!fs.existsSync(storeDir)) {
        fs.mkdirSync(storeDir, { recursive: true });
        console.log('[NQCL-1] Directorio store/ creado automaticamente.');
      }

      if (!fs.existsSync(JSON_PATH)) {
        console.log('[NQCL-1] wfo_weights.json no encontrado — usando pesos hardcoded de C4');
        g.__nqcl_wfo_cache = null;
        return;
      }
      const raw = fs.readFileSync(JSON_PATH, 'utf-8');
      const parsed: WFOWeights = JSON.parse(raw);
      g.__nqcl_wfo_cache = parsed;
      console.log(`[NQCL-1] Pesos WFO cargados — v${parsed.version} | actualizado: ${parsed.lastUpdated ? new Date(parsed.lastUpdated).toISOString() : 'nunca'}`);
    } catch (err) {
      console.warn('[NQCL-1] Error cargando wfo_weights.json — usando pesos hardcoded de C4', err);
      g.__nqcl_wfo_cache = null;
    }
  }

  // ── Leer pesos para un mercado/cluster específico ─────────────────────────
  // Llamado por EnsembleFusionModel_* en C4 — retorna null si no hay pesos
  public static getWeights(
    market:  string,
    cluster: 'MAYOR' | 'MENOR' | 'OPERACION'
  ): WFOClusterWeights | null {
    const cache: WFOWeights | null = g.__nqcl_wfo_cache;
    if (!cache) return null;
    const marketWeights = (cache.markets as any)[market.toUpperCase()];
    if (!marketWeights) return null;
    const clusterWeights = marketWeights[cluster];
    if (!clusterWeights || Object.keys(clusterWeights).length === 0) return null;
    return clusterWeights;
  }

  // ── Escribir pesos validados (llamado por WalkForwardEngine) ──────────────
  public static setWeights(
    market:  string,
    cluster: 'MAYOR' | 'MENOR' | 'OPERACION',
    weights: WFOClusterWeights
  ): void {
    try {
      // Cargar estado actual o crear vacío
      let current: WFOWeights = g.__nqcl_wfo_cache
        ? JSON.parse(JSON.stringify(g.__nqcl_wfo_cache))
        : JSON.parse(JSON.stringify(EMPTY_WEIGHTS));

      const mkt = market.toUpperCase() as keyof typeof current.markets;
      if (!current.markets[mkt]) {
        (current.markets as any)[mkt] = { MAYOR: {}, MENOR: {}, OPERACION: {} };
      }

      // Suavizado 30/70: 30% pesos anteriores + 70% pesos nuevos (evitar saltos)
      const prevWeights = current.markets[mkt][cluster] ?? {};
      const smoothedWeights: WFOClusterWeights = {};
      const allIds = new Set([...Object.keys(prevWeights), ...Object.keys(weights)]);
      for (const id of allIds) {
        const prev = prevWeights[id] ?? (weights[id] ?? 0);
        const next = weights[id]    ?? (prevWeights[id] ?? 0);
        smoothedWeights[id] = 0.30 * prev + 0.70 * next;
      }

      // Normalizar para que sumen exactamente 1.0
      const total = Object.values(smoothedWeights).reduce((s, v) => s + v, 0);
      if (total > 0) {
        for (const id in smoothedWeights) smoothedWeights[id] /= total;
      }

      current.markets[mkt][cluster] = smoothedWeights;
      current.lastUpdated = Date.now();

      // Incrementar versión minor
      const parts = (current.version || '1.0.0').split('.');
      parts[2] = String((parseInt(parts[2] ?? '0') || 0) + 1);
      current.version = parts.join('.');

      // ── ACTUALIZAR RAM PRIMERO (inmediato, no bloquea) ──────────────────
      g.__nqcl_wfo_cache = current;

      // ── PERSISTIR EN DISCO VÍA IO_WORKER (hilo separado, no bloquea) ───
      // El io_worker escribe en paralelo. Si falla, fallback a writeFileSync.
      // En ningún caso el evento principal se congela.
      const jsonContent = JSON.stringify(current, null, 2);

      WorkerPoolManager.io({ type: 'WRITE', filePath: JSON_PATH, data: jsonContent })
        .catch((workerErr: any) => {
          // Fallback: escribir en hilo principal si el worker no está disponible
          console.warn(`[NQCL-1] io_worker no disponible, usando writeFileSync como fallback: ${workerErr?.message}`);
          try {
            fs.writeFileSync(JSON_PATH, jsonContent, 'utf-8');
          } catch (fsErr: any) {
            console.error('[NQCL-1] Error en fallback writeFileSync:', fsErr?.message);
          }
        });

      console.log(`[NQCL-1] ✅ Pesos actualizados en RAM: ${market}/${cluster} — v${current.version} (persistiendo a disco vía worker)`);
    } catch (err) {
      console.error('[NQCL-1] Error escribiendo pesos:', err);
    }
  }

  // ── Mezcla de pesos hardcoded + WFO (helper para C4) ─────────────────────
  // factor: proporción WFO (0.5 = 50% WFO + 50% hardcoded)
  public static blendWeights(
    hardcoded: Record<string, number>,
    wfo:       WFOClusterWeights,
    factor = 0.50
  ): Record<string, number> {
    const result: Record<string, number> = {};
    const allIds = new Set([...Object.keys(hardcoded), ...Object.keys(wfo)]);
    for (const id of allIds) {
      const h = hardcoded[id] ?? 0;
      const w = wfo[id]       ?? h;  // si el modelo no está en WFO → usar hardcoded
      result[id] = (1 - factor) * h + factor * w;
    }
    // Normalizar
    const total = Object.values(result).reduce((s, v) => s + v, 0);
    if (total > 0) {
      for (const id in result) result[id] = Math.round((result[id] / total) * 10000) / 10000;
    }
    return result;
  }

  // ── Estado del store ──────────────────────────────────────────────────────
  public static hasWeights(market: string): boolean {
    return ModelWeightStore.getWeights(market, 'MAYOR') !== null;
  }

  public static getVersion(): string {
    return (g.__nqcl_wfo_cache as WFOWeights | null)?.version ?? '0.0.0';
  }

  public static getLastUpdated(): number | null {
    return (g.__nqcl_wfo_cache as WFOWeights | null)?.lastUpdated ?? null;
  }

  public static getCacheStatus(): { loaded: boolean; version: string; lastUpdated: number | null; marketsWithWeights: string[] } {
    const cache = g.__nqcl_wfo_cache as WFOWeights | null;
    const marketsWithWeights = cache
      ? Object.entries(cache.markets)
          .filter(([, m]) => Object.keys(m.MAYOR).length > 0)
          .map(([k]) => k)
      : [];
    return {
      loaded: cache !== null,
      version: cache?.version ?? '0.0.0',
      lastUpdated: cache?.lastUpdated ?? null,
      marketsWithWeights,
    };
  }
}
