// ============================================================================
// NQCL-3 — STRESS TEST ENGINE — OPERATIVO
// ============================================================================
// Simula pérdidas reales bajo escenarios extremos de mercado.
// Evalúa si el portfolio actual sobreviviría a shocks históricos.
// ACTIVACIÓN: Fase 2 — OPERATIVO
// ============================================================================

import { OpenPosition } from './PortfolioRiskEngine';

export interface StressScenario {
  name:         string;
  description:  string;
  priceImpacts: Record<string, number>;  // % de movimiento de precio por activo
}

export interface StressResult {
  scenario:      string;
  estimatedLoss: number;      // USD estimado
  lossPercent:   number;      // % del equity
  survivable:    boolean;     // < 20% del equity
  severity:      'OK' | 'WARNING' | 'CRITICAL';
}

// Escenarios históricos validados
const STRESS_SCENARIOS: StressScenario[] = [
  {
    name: 'CRASH_2020',
    description: 'COVID crash — Marzo 2020',
    priceImpacts: { XAUUSD: 0.06, SP500: -0.34, BTCUSD: -0.52, EURUSD: -0.04, GBPUSD: -0.08 },
  },
  {
    name: 'FLASH_CRASH',
    description: 'Flash crash — caída rápida 5-8%',
    priceImpacts: { XAUUSD: -0.03, SP500: -0.08, BTCUSD: -0.15, EURUSD: -0.02, GBPUSD: -0.025 },
  },
  {
    name: 'RISK_OFF_EXTREME',
    description: 'Risk-off extremo: dólar sube, riesgo cae',
    priceImpacts: { XAUUSD: 0.04, SP500: -0.12, BTCUSD: -0.20, EURUSD: -0.05, GBPUSD: -0.06 },
  },
  {
    name: 'DOLLAR_COLLAPSE',
    description: 'Colapso del dólar: materias primas suben',
    priceImpacts: { XAUUSD: 0.12, SP500: 0.08, BTCUSD: 0.25, EURUSD: 0.06, GBPUSD: 0.07 },
  },
  {
    name: 'CRYPTO_MELTDOWN',
    description: 'Capitulación cripto: BTC -50%',
    priceImpacts: { XAUUSD: 0.02, SP500: -0.05, BTCUSD: -0.50, EURUSD: -0.01, GBPUSD: -0.015 },
  },
];

// Valor estimado por pip/punto por lote estándar (en USD)
const PIP_VALUE_USD: Record<string, number> = {
  'EURUSD': 10, 'GBPUSD': 10, 'XAUUSD': 100,
  'BTCUSD': 1,  'SP500': 50,
};

export class StressTestEngine {

  // ── OPERATIVO — Simulación de todos los escenarios ────────────────────────
  public static runAll(positions: OpenPosition[], equity: number): StressResult[] {
    if (positions.length === 0 || equity <= 0) return [];
    return STRESS_SCENARIOS.map(s => StressTestEngine.run(s, positions, equity));
  }

  // ── Simulación de un escenario individual ─────────────────────────────────
  public static run(scenario: StressScenario, positions: OpenPosition[], equity: number): StressResult {
    let totalLoss = 0;

    for (const pos of positions) {
      const sym          = pos.symbol.toUpperCase();
      const impact       = scenario.priceImpacts[sym] ?? 0;
      const pipValue     = PIP_VALUE_USD[sym] ?? 10;
      const priceMove    = Math.abs(impact) * (pos.entry_price > 0 ? pos.entry_price : 1);
      const dirMultiplier = (pos.action === 'BUY' && impact < 0) ||
                            (pos.action === 'SELL' && impact > 0) ? 1 : -1;
      // Pérdida = tamaño × movimiento de precio × valor por pip (simplificado)
      const pnl = dirMultiplier * pos.lot_size * priceMove * pipValue * 0.01;
      totalLoss += pnl;  // positivo = pérdida, negativo = ganancia
    }

    const estimatedLoss = Math.max(0, totalLoss);
    const lossPercent   = Math.round((estimatedLoss / equity) * 1000) / 10;
    const survivable    = lossPercent < 20;
    const severity      = lossPercent >= 30 ? 'CRITICAL' : lossPercent >= 15 ? 'WARNING' : 'OK';

    return {
      scenario:      scenario.name,
      estimatedLoss: Math.round(estimatedLoss * 100) / 100,
      lossPercent,
      survivable,
      severity,
    };
  }

  // ── Verificación rápida: ¿el portfolio sobreviviría todos los escenarios? ──
  public static allSurvivable(positions: OpenPosition[], equity: number): boolean {
    const results = StressTestEngine.runAll(positions, equity);
    return results.every(r => r.survivable);
  }

  public static getScenarios(): StressScenario[] {
    return STRESS_SCENARIOS;
  }
}
