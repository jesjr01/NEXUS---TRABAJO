// ============================================================================
// NQCL-3 — CORRELATION MATRIX — OPERATIVO
// ============================================================================
// Calcula correlación dinámica entre activos usando log-returns de OHLCV.
// Blending: 70% dinámico + 30% base validada → estabilidad numérica.
// Cache de 5 minutos por par → sin recálculo en cada ciclo del pipeline.
//
// ALGORITMO: Pearson correlation sobre ln(close_t / close_t-1)
// FUENTE: __nexus_ohlcv_store (RAM) — ya disponible desde C0
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

export interface CorrelationResult {
  pairA:        string;
  pairB:        string;
  correlation:  number;   // -1 a +1
  source:       'DYNAMIC' | 'BASE' | 'BLENDED';
  windowSize:   number;
  calculatedAt: number;
}

// Correlaciones base validadas (respaldo permanente)
const BASE_CORRELATIONS: Record<string, number> = {
  'EURUSD_GBPUSD': 0.85,  'GBPUSD_EURUSD': 0.85,
  'BTCUSD_SP500':  0.60,  'SP500_BTCUSD':  0.60,
  'XAUUSD_SP500': -0.40,  'SP500_XAUUSD': -0.40,
  'XAUUSD_EURUSD': 0.30,  'EURUSD_XAUUSD': 0.30,
  'XAUUSD_GBPUSD': 0.25,  'GBPUSD_XAUUSD': 0.25,
  'BTCUSD_EURUSD': 0.15,  'EURUSD_BTCUSD': 0.15,
  'BTCUSD_GBPUSD': 0.12,  'GBPUSD_BTCUSD': 0.12,
  'XAUUSD_BTCUSD': 0.20,  'BTCUSD_XAUUSD': 0.20,
  'SP500_GBPUSD':  0.35,  'GBPUSD_SP500':  0.35,
  'SP500_EURUSD':  0.40,  'EURUSD_SP500':  0.40,
};

// Cache en RAM para evitar recálculo en cada ciclo
const g = global as any;
if (!g.__nqcl_correlation_cache) g.__nqcl_correlation_cache = new Map<string, { result: CorrelationResult; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

export class CorrelationMatrix {

  private static readonly MIN_CANDLES     = 30;  // mínimo para correlación dinámica
  private static readonly DYNAMIC_WEIGHT  = 0.70;
  private static readonly BASE_WEIGHT     = 0.30;

  // ── OPERATIVO — Pearson correlation con log-returns + blending ────────────
  public static calculate(pairA: string, pairB: string, windowSize = 100): CorrelationResult {
    if (pairA === pairB) {
      return { pairA, pairB, correlation: 1.0, source: 'DYNAMIC', windowSize, calculatedAt: Date.now() };
    }

    const cacheKey = `${pairA}_${pairB}_${windowSize}`;
    const cached   = g.__nqcl_correlation_cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.result;

    const baseCorr = BASE_CORRELATIONS[`${pairA}_${pairB}`] ?? 0;

    // Intentar cálculo dinámico con datos de RAM
    try {
      const ohlcvStore = g.__nexus_ohlcv_store as Map<string, any[]> | undefined;
      if (ohlcvStore) {
        const candlesA = ohlcvStore.get(`${pairA}:M15`) ?? ohlcvStore.get(pairA) ?? [];
        const candlesB = ohlcvStore.get(`${pairB}:M15`) ?? ohlcvStore.get(pairB) ?? [];

        if (candlesA.length >= CorrelationMatrix.MIN_CANDLES &&
            candlesB.length >= CorrelationMatrix.MIN_CANDLES) {

          const n = Math.min(candlesA.length, candlesB.length, windowSize);
          const sliceA = candlesA.slice(-n);
          const sliceB = candlesB.slice(-n);

          // Log-returns: r_t = ln(close_t / close_t-1)
          const returnsA = CorrelationMatrix._logReturns(sliceA.map((c: any) => c.close ?? c[4] ?? c.c ?? 0));
          const returnsB = CorrelationMatrix._logReturns(sliceB.map((c: any) => c.close ?? c[4] ?? c.c ?? 0));

          if (returnsA.length >= CorrelationMatrix.MIN_CANDLES) {
            const dynCorr  = CorrelationMatrix._pearson(returnsA, returnsB);
            // Blending: 70% dinámico + 30% base
            const blended  = Math.max(-1, Math.min(1,
              CorrelationMatrix.DYNAMIC_WEIGHT * dynCorr + CorrelationMatrix.BASE_WEIGHT * baseCorr
            ));
            const result: CorrelationResult = {
              pairA, pairB, correlation: Math.round(blended * 1000) / 1000,
              source: 'BLENDED', windowSize: returnsA.length, calculatedAt: Date.now(),
            };
            g.__nqcl_correlation_cache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
            return result;
          }
        }
      }
    } catch { /* fallback a base */ }

    // Fallback: solo correlación base
    const result: CorrelationResult = {
      pairA, pairB, correlation: baseCorr,
      source: 'BASE', windowSize, calculatedAt: Date.now(),
    };
    g.__nqcl_correlation_cache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  }

  // ── Obtener correlación escalar rápida ────────────────────────────────────
  public static getCorrelation(pairA: string, pairB: string): number {
    return CorrelationMatrix.calculate(pairA, pairB).correlation;
  }

  // ── Detectar correlación peligrosa ────────────────────────────────────────
  public static isDangerouslyCorrelated(pairA: string, pairB: string, threshold = 0.70): boolean {
    return Math.abs(CorrelationMatrix.getCorrelation(pairA, pairB)) >= threshold;
  }

  // ── Matriz completa de los 5 mercados ─────────────────────────────────────
  public static getFullMatrix(): CorrelationResult[] {
    const pairs = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];
    const results: CorrelationResult[] = [];
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        results.push(CorrelationMatrix.calculate(pairs[i], pairs[j]));
      }
    }
    return results;
  }

  // ── Log-returns ───────────────────────────────────────────────────────────
  private static _logReturns(closes: number[]): number[] {
    const returns: number[] = [];
    for (let i = 1; i < closes.length; i++) {
      if (closes[i - 1] > 0 && closes[i] > 0) {
        returns.push(Math.log(closes[i] / closes[i - 1]));
      }
    }
    return returns;
  }

  // ── Pearson correlation ───────────────────────────────────────────────────
  private static _pearson(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    if (n < 2) return 0;
    const slA = a.slice(-n), slB = b.slice(-n);
    const meanA = slA.reduce((s, v) => s + v, 0) / n;
    const meanB = slB.reduce((s, v) => s + v, 0) / n;
    let num = 0, denA = 0, denB = 0;
    for (let i = 0; i < n; i++) {
      const da = slA[i] - meanA, db = slB[i] - meanB;
      num  += da * db;
      denA += da * da;
      denB += db * db;
    }
    const den = Math.sqrt(denA * denB);
    return den === 0 ? 0 : Math.max(-1, Math.min(1, num / den));
  }
}
