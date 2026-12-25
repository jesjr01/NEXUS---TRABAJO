// ============================================================================
// NQCL-7 — STRATEGY AUTHORITY ENGINE — OPERATIVO
// ============================================================================
// Decide qué estrategias están autorizadas por mercado según estado del mercado.
// Tabla institucional: recommendation → estilos permitidos + lotMultiplier.
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { MarketStateEvaluator, MarketEvaluation } from './MarketStateEvaluator';

export interface StrategyAuthorization {
  market:           string;
  authorizedStyles: string[];
  blockedStyles:    string[];
  lotMultiplier:    number;   // 0.00-1.00 (nunca > 1.0)
  recommendation:   string;
  reason:           string;
  authorizedAt:     number;
}

// ── TABLA INSTITUCIONAL DE AUTORIZACIÓN POR ESTADO ───────────────────────────
const AUTHORIZATION_TABLE: Record<string, Omit<StrategyAuthorization, 'market' | 'authorizedAt' | 'recommendation'>> = {
  'TRADE_NORMAL': {
    authorizedStyles: ['BREAKOUT', 'SCALPING', 'SWING', 'MOMENTUM', 'REVERSAL', 'INTRADAY'],
    blockedStyles:    [],
    lotMultiplier:    1.00,
    reason:           'Mercado en condiciones normales — todos los estilos autorizados',
  },
  'TRADE_REDUCED': {
    authorizedStyles: ['SWING', 'MOMENTUM', 'INTRADAY'],
    blockedStyles:    ['SCALPING', 'BREAKOUT'],  // estilos de alta velocidad bloqueados
    lotMultiplier:    0.75,
    reason:           'Condiciones reducidas — SCALPING y BREAKOUT bloqueados, lotes reducidos 25%',
  },
  'PAUSE': {
    authorizedStyles: ['SWING'],              // solo estilo más lento y seguro
    blockedStyles:    ['SCALPING', 'BREAKOUT', 'MOMENTUM', 'REVERSAL', 'INTRADAY'],
    lotMultiplier:    0.50,
    reason:           'Modo pausa — solo SWING permitido, lotes reducidos 50%',
  },
  'BLOCK': {
    authorizedStyles: [],
    blockedStyles:    ['SCALPING', 'BREAKOUT', 'SWING', 'MOMENTUM', 'REVERSAL', 'INTRADAY', 'ALL'],
    lotMultiplier:    0.00,
    reason:           'Mercado bloqueado — todos los estilos suspendidos',
  },
};

export class StrategyAuthorityEngine {

  // ── Autorización principal por mercado ────────────────────────────────────
  public static authorize(market: string): StrategyAuthorization {
    const evaluation = MarketStateEvaluator.evaluate(market);
    const rec = evaluation.recommendation;

    // Ajuste adicional por volatilidad EXTREME (refuerza PAUSE → BLOCK si extremo real)
    const effectiveRec = (rec === 'TRADE_REDUCED' && evaluation.volatilityLevel === 'EXTREME')
      ? 'PAUSE'
      : rec;

    const table = AUTHORIZATION_TABLE[effectiveRec] ?? AUTHORIZATION_TABLE['TRADE_NORMAL'];

    return {
      market,
      authorizedStyles: [...table.authorizedStyles],
      blockedStyles:    [...table.blockedStyles],
      lotMultiplier:    table.lotMultiplier,
      recommendation:   effectiveRec,
      reason:           `healthScore=${evaluation.healthScore} | vol=${evaluation.volatilityLevel} | approval=${(evaluation.approvalRate * 100).toFixed(0)}%`,
      authorizedAt:     Date.now(),
    };
  }

  // ── Verificar estilo específico ───────────────────────────────────────────
  public static isStyleAuthorized(market: string, style: string): boolean {
    const auth = StrategyAuthorityEngine.authorize(market);
    if (auth.lotMultiplier === 0) return false;                           // BLOCK
    if (auth.blockedStyles.includes('ALL')) return false;                  // BLOCK total
    if (auth.blockedStyles.includes(style)) return false;                  // estilo bloqueado
    return auth.authorizedStyles.length === 0 || auth.authorizedStyles.includes(style);
  }

  // ── Estado de todos los mercados ──────────────────────────────────────────
  public static authorizeAll(): StrategyAuthorization[] {
    return ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500']
      .map(m => StrategyAuthorityEngine.authorize(m));
  }
}
