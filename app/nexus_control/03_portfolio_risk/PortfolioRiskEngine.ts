// ============================================================================
// NQCL-3 — PORTFOLIO RISK ENGINE — OPERATIVO
// ============================================================================
// Motor de riesgo a nivel portfolio. Ajusta lot_size post-DRE.
// Reduce exposición cuando hay correlación alta entre posiciones abiertas.
// REGLA: NUNCA aumenta lot_size — solo lo reduce o mantiene igual.
//
// PUNTO DE INYECCIÓN: TradingPipeline.ts — después de DRE.process()
// FUENTE: openPositions desde AgentePortfolio_Guardian + CorrelationMatrix
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { CorrelationMatrix }  from './CorrelationMatrix';
import { ExposureCalculator } from './ExposureCalculator';
import { AgenteVitalCapa7 }   from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';

export interface OpenPosition {
  symbol:      string;
  action:      'BUY' | 'SELL';
  lot_size:    number;
  entry_price: number;
  sl:          number;
  tp:          number;
  openedAt:    number;
}

export interface PortfolioSnapshot {
  openPositions:   OpenPosition[];
  totalExposure:   number;
  accountEquity:   number;
  correlationRisk: number;
  netExposure:     number;
  capturedAt:      number;
}

export interface PortfolioAdjustment {
  originalLotSize: number;
  adjustedLotSize: number;
  reductionReason: string;
  reductionFactor: number;   // 0=sin reducción, 1=bloqueado completamente
  approved:        boolean;
}

const MAX_CORRELATION_THRESHOLD = 0.70;
const MAX_LOT_RATIO             = 0.15;  // 15% del equity
const MAX_REDUCTION_FACTOR      = 0.85;  // máximo 85% de reducción
const MIN_LOT                   = 0.01;

export class PortfolioRiskEngine {

  // ── OPERATIVO — Ajuste de lot_size por correlación + exposición ───────────
  public static adjust(
    finalDecision: { lot_size: number; should_trade: boolean; [key: string]: any },
    activePair:    string,
    openPositions: OpenPosition[]
  ): PortfolioAdjustment {
    const original = finalDecision.lot_size;

    // Sin posiciones abiertas → sin riesgo de correlación
    if (!finalDecision.should_trade || openPositions.length === 0 || original <= 0) {
      return { originalLotSize: original, adjustedLotSize: original,
               reductionReason: 'SIN_POSICIONES_ABIERTAS', reductionFactor: 0, approved: true };
    }

    const equity = PortfolioRiskEngine._getEquity();
    let reductionFactor = 0;
    const reasons: string[] = [];

    // ── Check 1: Correlación con posiciones abiertas ──────────────────────
    for (const pos of openPositions) {
      const sym = pos.symbol.toUpperCase();
      if (sym === activePair.toUpperCase()) {
        // [CORRECCIÓN LÓGICA] Si es el mismo par, hay correlación absoluta (1.0).
        const isSameDirection = (finalDecision.direction === 'ALCISTA' && pos.action === 'BUY') ||
                                (finalDecision.direction === 'BAJISTA' && pos.action === 'SELL');
        if (isSameDirection) {
          reductionFactor += 0.50; // Guardián de 2da capa: Reduce lote brutalmente si C7 lo dejó pasar
          reasons.push(`REPETICION_ACTIVA(${sym})`);
        }
        continue; // Saltamos la matriz de correlación externa
      }

      const corr = CorrelationMatrix.getCorrelation(activePair, sym);
      if (Math.abs(corr) >= MAX_CORRELATION_THRESHOLD) {
        // Misma dirección + correlación positiva = duplicación del riesgo
        const isSameDirection = (finalDecision.direction === 'ALCISTA' && pos.action === 'BUY') ||
                                (finalDecision.direction === 'BAJISTA' && pos.action === 'SELL');
        const isHedge = (corr < 0) && !isSameDirection;

        if (!isHedge) {
          const penalty = 0.25 * Math.abs(corr); // proporcional a correlación
          reductionFactor += penalty;
          reasons.push(`CORR(${sym}=${corr.toFixed(2)})+${(penalty * 100).toFixed(0)}%`);
        }
      }
    }

    // ── Check 2: Sobreapalancamiento total ────────────────────────────────
    if (equity > 0) {
      const exposure = ExposureCalculator.calculate(openPositions, equity);
      if (exposure.isOverExposed) {
        reductionFactor += 0.30;
        reasons.push(`OVEREXPOSED(${exposure.exposurePercent.toFixed(1)}%)`);
      }
      if (exposure.overConcentrated) {
        reductionFactor += 0.15;
        reasons.push(`OVERCONCENTRATED(${exposure.maxConcentration.toFixed(0)}%)`);
      }
    }

    // Clamp máximo de reducción
    reductionFactor = Math.min(reductionFactor, MAX_REDUCTION_FACTOR);

    if (reductionFactor === 0) {
      return { originalLotSize: original, adjustedLotSize: original,
               reductionReason: 'SIN_RIESGO_CORRELACION', reductionFactor: 0, approved: true };
    }

    const adjustedLotSize = Math.max(MIN_LOT, Math.round(original * (1 - reductionFactor) * 100) / 100);

    return {
      originalLotSize: original,
      adjustedLotSize,
      reductionReason: reasons.join(' | '),
      reductionFactor: Math.round(reductionFactor * 1000) / 1000,
      approved:        true,  // siempre aprueba, solo reduce
    };
  }

  // ── Snapshot del portfolio actual desde RAM ───────────────────────────────
  public static getSnapshot(): PortfolioSnapshot {
    const openPositions = PortfolioRiskEngine._readOpenPositions();
    const equity        = PortfolioRiskEngine._getEquity();

    // Calcular correlationRisk promedio
    let correlationRisk = 0;
    if (openPositions.length > 1) {
      const pairs = openPositions.map(p => p.symbol.toUpperCase());
      let maxCorr = 0;
      for (let i = 0; i < pairs.length; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
          maxCorr = Math.max(maxCorr, Math.abs(CorrelationMatrix.getCorrelation(pairs[i], pairs[j])));
        }
      }
      correlationRisk = maxCorr;
    }

    const totalExposure = openPositions.reduce((s, p) => s + p.lot_size, 0);
    const netExposure   = openPositions.reduce((s, p) =>
      p.action === 'BUY' ? s + p.lot_size : s - p.lot_size, 0);

    return { openPositions, totalExposure, accountEquity: equity,
             correlationRisk, netExposure, capturedAt: Date.now() };
  }

  // ── Leer posiciones abiertas desde RAM global ─────────────────────────────
  private static _readOpenPositions(): OpenPosition[] {
    try {
      const g = global as any;
      const signals = g.__nexus_store?.signals ?? g.__nexus_open_positions ?? [];
      return Array.isArray(signals) ? signals.map((s: any) => ({
        symbol:      s.symbol ?? s.market ?? 'UNKNOWN',
        action:      s.action ?? s.direction ?? 'BUY',
        lot_size:    s.lot_size ?? s.lotSize ?? 0,
        entry_price: s.entry_price ?? s.entryPrice ?? 0,
        sl:          s.sl ?? s.stop_loss ?? 0,
        tp:          s.tp ?? s.take_profit ?? 0,
        openedAt:    s.openedAt ?? s.timestamp ?? Date.now(),
      })) : [];
    } catch { return []; }
  }

  // ── Equity desde AgenteVitalCapa7 (RAM) ──────────────────────────────────
  private static _getEquity(): number {
    try {
      const state = AgenteVitalCapa7.getAccountStateSync?.();
      return state?.equity ?? (global as any).__nexus_store?.account?.equity ?? 0;
    } catch { return 0; }
  }
}
