// ============================================================================
// NQCL-3 — AGENTE PORTFOLIO GUARDIAN
// ============================================================================
// Guardian del riesgo portfolio. Lee posiciones abiertas desde RAM.
// Fuente: __nexus_store.signals + AgenteVitalCapa7
// ACTIVACIÓN: Fase 2
// ============================================================================

import { PortfolioRiskEngine, OpenPosition, PortfolioSnapshot } from '../PortfolioRiskEngine';
import { CorrelationMatrix } from '../CorrelationMatrix';

export class AgentePortfolio_Guardian {

  // ── Leer posiciones abiertas desde RAM ───────────────────────────────────
  // Fuente: (global as any).__nexus_store.signals (ya disponible en C0)
  private static getOpenPositions(): OpenPosition[] {
    try {
      const signals = (global as any).__nexus_store?.signals ?? [];
      return signals
        .filter((s: any) => s.status === 'ACTIVE' || s.status === 'EXECUTED')
        .map((s: any) => ({
          symbol:      s.pair       ?? s.symbol ?? 'UNKNOWN',
          action:      s.action     ?? 'BUY',
          lot_size:    s.lotSize    ?? s.lot_size ?? 0,
          entry_price: s.entry      ?? s.executionPrice ?? 0,
          sl:          s.sl         ?? 0,
          tp:          s.tp         ?? 0,
          openedAt:    s.openedAt   ?? Date.now(),
        }));
    } catch {
      return [];
    }
  }

  // ── Leer equity actual desde RAM ─────────────────────────────────────────
  // Fuente: AgenteVitalCapa7.getAccountStateSync() (ya disponible en C0)
  private static getEquity(): number {
    try {
      const { AgenteVitalCapa7 } = require('@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7');
      return AgenteVitalCapa7.getAccountStateSync()?.account_equity ?? 0;
    } catch {
      return 0;
    }
  }

  // ── Snapshot completo del portfolio ──────────────────────────────────────
  public static getSnapshot(): PortfolioSnapshot {
    const openPositions = AgentePortfolio_Guardian.getOpenPositions();
    const accountEquity = AgentePortfolio_Guardian.getEquity();

    // Calcular correlación media entre posiciones activas
    let correlationRisk = 0;
    if (openPositions.length >= 2) {
      const symbols = [...new Set(openPositions.map(p => p.symbol))];
      let correlationSum = 0;
      let pairCount = 0;
      for (let i = 0; i < symbols.length; i++) {
        for (let j = i + 1; j < symbols.length; j++) {
          correlationSum += Math.abs(CorrelationMatrix.getCorrelation(symbols[i], symbols[j]));
          pairCount++;
        }
      }
      correlationRisk = pairCount > 0 ? correlationSum / pairCount : 0;
    }

    const totalLots = openPositions.reduce((s, p) => s + p.lot_size, 0);
    const longLots  = openPositions.filter(p => p.action === 'BUY').reduce((s, p) => s + p.lot_size, 0);
    const shortLots = openPositions.filter(p => p.action === 'SELL').reduce((s, p) => s + p.lot_size, 0);

    return {
      openPositions,
      totalExposure:   totalLots,
      accountEquity,
      correlationRisk,
      netExposure:     longLots - shortLots,
      capturedAt:      Date.now(),
    };
  }

  // ── Verificar si una nueva orden aumenta el riesgo de correlación ─────────
  public static wouldIncreaseCorrelationRisk(
    newSymbol: string,
    threshold = 0.70
  ): boolean {
    const openPositions = AgentePortfolio_Guardian.getOpenPositions();
    const activeSymbols = [...new Set(openPositions.map(p => p.symbol))];
    return activeSymbols.some(s =>
      CorrelationMatrix.isDangerouslyCorrelated(newSymbol, s, threshold)
    );
  }
}
