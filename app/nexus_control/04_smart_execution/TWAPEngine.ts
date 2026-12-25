// ============================================================================
// NQCL-4 — TWAP ENGINE — OPERATIVO
// ============================================================================
// Fragmenta órdenes grandes en N slices para minimizar impacto de mercado.
// execute() real: itera slices, verifica spread antes de cada uno, sleeps.
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

import { SpreadGuard } from './SpreadGuard';

export interface TWAPConfig {
  totalLots:  number;
  slices:     number;
  intervalMs: number;
  symbol:     string;
}

export interface TWAPSlice {
  sliceIndex:  number;
  lots:        number;
  scheduledAt: number;
  executed:    boolean;
  aborted:     boolean;
}

export interface TWAPPlan {
  planId:        string;
  config:        TWAPConfig;
  slices:        TWAPSlice[];
  totalDuration: number;
  createdAt:     number;
}

// Umbrales de activación TWAP (lot mínimo para fragmentar)
export const TWAP_THRESHOLD: Record<string, number> = {
  'XAUUSD': 0.50,
  'EURUSD': 1.00,
  'GBPUSD': 1.00,
  'BTCUSD': 0.05,
  'SP500':  0.50,
};

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export class TWAPEngine {

  // ── Construir plan de fragmentación ──────────────────────────────────────
  public static buildPlan(config: TWAPConfig): TWAPPlan {
    const { totalLots, slices, intervalMs } = config;
    const lotPerSlice = Math.max(0.01, Math.floor((totalLots / slices) * 100) / 100);
    const now = Date.now();

    const twapSlices: TWAPSlice[] = Array.from({ length: slices }, (_, i) => ({
      sliceIndex:  i,
      lots:        lotPerSlice,
      scheduledAt: now + (i * intervalMs),
      executed:    false,
      aborted:     false,
    }));

    return {
      planId:        `TWAP-${config.symbol}-${now}`,
      config,
      slices:        twapSlices,
      totalDuration: slices * intervalMs,
      createdAt:     now,
    };
  }

  // ── Ejecutar plan TWAP real ───────────────────────────────────────────────
  public static async execute(
    plan: TWAPPlan,
    submitFn: (lots: number, sliceIndex: number) => Promise<void>
  ): Promise<{ executed: number; aborted: number; reason: string }> {
    let executedCount = 0;
    let abortedCount  = 0;

    for (const slice of plan.slices) {
      // Verificar spread antes de cada slice
      const spread = SpreadGuard.check(plan.config.symbol);

      if (!spread.spreadOk || spread.isAnomaly) {
        // Intentar esperar 15s y re-verificar
        await sleep(15_000);
        const spread2 = SpreadGuard.check(plan.config.symbol);
        if (!spread2.spreadOk || spread2.isAnomaly) {
          slice.aborted = true;
          abortedCount++;
          console.warn(`[NQCL-4][TWAP] Slice ${slice.sliceIndex} abortado — spread persistente: ${spread2.currentSpread.toFixed(5)}`);
          continue;  // Abortar este slice, no el plan completo
        }
      }

      try {
        await submitFn(slice.lots, slice.sliceIndex);
        slice.executed = true;
        executedCount++;
        console.log(`[NQCL-4][TWAP] Slice ${slice.sliceIndex + 1}/${plan.slices.length} ejecutado — ${slice.lots} lotes`);
      } catch (err) {
        slice.aborted = true;
        abortedCount++;
        console.error(`[NQCL-4][TWAP] Slice ${slice.sliceIndex} falló:`, err);
      }

      // Esperar intervalo antes del siguiente slice (no el último)
      if (slice.sliceIndex < plan.slices.length - 1) {
        await sleep(plan.config.intervalMs);
      }
    }

    return {
      executed: executedCount,
      aborted:  abortedCount,
      reason:   `TWAP completado: ${executedCount}/${plan.slices.length} slices ejecutados`,
    };
  }

  // ── ¿Debe activarse TWAP para este activo/lotaje? ─────────────────────────
  public static shouldUseTWAP(symbol: string, lots: number): boolean {
    const threshold = TWAP_THRESHOLD[symbol.toUpperCase()];
    return threshold !== undefined && lots >= threshold;
  }

  // ── Plan de 3 slices × 30s (configuración estándar) ─────────────────────
  public static buildStandardPlan(symbol: string, totalLots: number): TWAPPlan {
    return TWAPEngine.buildPlan({
      symbol,
      totalLots,
      slices:     3,
      intervalMs: 30_000,  // 30 segundos entre slices
    });
  }
}
