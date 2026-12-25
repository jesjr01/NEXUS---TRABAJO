// ============================================================================
// NQCL-3 — EXPOSURE CALCULATOR — OPERATIVO
// ============================================================================
// Calcula la exposición total del portfolio y concentración por símbolo.
// Detecta sobreapalancamiento y posiciones dominantes.
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { OpenPosition } from './PortfolioRiskEngine';

export interface ExposureReport {
  totalLots:        number;
  longLots:         number;
  shortLots:        number;
  netDirection:     'LONG' | 'SHORT' | 'NEUTRAL';
  exposurePercent:  number;     // % del equity en exposición
  isOverExposed:    boolean;    // > MAX_EXPOSURE_PCT
  concentrationRisk: Record<string, number>;  // % por símbolo
  maxConcentration: number;
  overConcentrated: boolean;    // algún símbolo > 40%
  calculatedAt:     number;
}

// Valor aproximado en USD por lote estándar (1.0 lot)
const LOT_VALUE_USD: Record<string, number> = {
  'EURUSD': 100000, 'GBPUSD': 100000,
  'XAUUSD': 100,    // 1 lot XAU = 100 oz × precio (~2300) ≈ 230.000 USD (simplificado a 100 para ratio)
  'BTCUSD': 1,      // 1 lot BTC = 1 BTC (precio variable)
  'SP500':  50,     // 1 lot SP500 = contrato E-Mini equivalente
};

const MAX_EXPOSURE_PCT = 20;   // máximo 20% del equity en exposición total
const MAX_CONCENTRATION = 40;  // máximo 40% del portfolio en un solo símbolo

export class ExposureCalculator {

  // ── OPERATIVO — Cálculo completo de exposición ────────────────────────────
  public static calculate(positions: OpenPosition[], equity: number): ExposureReport {
    if (positions.length === 0 || equity <= 0) {
      return {
        totalLots: 0, longLots: 0, shortLots: 0,
        netDirection: 'NEUTRAL', exposurePercent: 0,
        isOverExposed: false, concentrationRisk: {}, maxConcentration: 0,
        overConcentrated: false, calculatedAt: Date.now(),
      };
    }

    const totalLots = positions.reduce((s, p) => s + p.lot_size, 0);
    const longLots  = positions.filter(p => p.action === 'BUY').reduce((s, p) => s + p.lot_size, 0);
    const shortLots = positions.filter(p => p.action === 'SELL').reduce((s, p) => s + p.lot_size, 0);

    const netDirection: ExposureReport['netDirection'] =
      Math.abs(longLots - shortLots) < 0.01 ? 'NEUTRAL' :
      longLots > shortLots ? 'LONG' : 'SHORT';

    // Exposición % del equity (simplificada — sin precio real del activo)
    const exposureUSD = positions.reduce((s, p) => {
      const lotVal = LOT_VALUE_USD[p.symbol.toUpperCase()] ?? 100000;
      return s + p.lot_size * lotVal * 0.001; // 0.1% del notional como proxy de margen
    }, 0);
    const exposurePercent = Math.min(100, (exposureUSD / equity) * 100);

    // Concentración por símbolo
    const concentrationRisk: Record<string, number> = {};
    for (const pos of positions) {
      const sym = pos.symbol.toUpperCase();
      concentrationRisk[sym] = (concentrationRisk[sym] ?? 0) + pos.lot_size;
    }
    // Convertir a % del total
    for (const sym in concentrationRisk) {
      concentrationRisk[sym] = Math.round((concentrationRisk[sym] / totalLots) * 1000) / 10;
    }

    const maxConcentration = Math.max(...Object.values(concentrationRisk), 0);

    return {
      totalLots:        Math.round(totalLots * 1000) / 1000,
      longLots:         Math.round(longLots * 1000) / 1000,
      shortLots:        Math.round(shortLots * 1000) / 1000,
      netDirection,
      exposurePercent:  Math.round(exposurePercent * 10) / 10,
      isOverExposed:    exposurePercent > MAX_EXPOSURE_PCT,
      concentrationRisk,
      maxConcentration: Math.round(maxConcentration * 10) / 10,
      overConcentrated: maxConcentration > MAX_CONCENTRATION,
      calculatedAt:     Date.now(),
    };
  }

  // ── Verificación rápida de sobreapalancamiento ────────────────────────────
  public static isOverExposed(positions: OpenPosition[], equity: number): boolean {
    return ExposureCalculator.calculate(positions, equity).isOverExposed;
  }
}
