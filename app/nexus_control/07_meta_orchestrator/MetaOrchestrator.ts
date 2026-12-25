// ============================================================================
// NQCL-7 — META ORCHESTRATOR — OPERATIVO
// ============================================================================
// Cerebro del cerebro. Decide estrategia global del sistema completo.
// 4 niveles de decisión: BLOCK → PAUSE → TRADE_REDUCED → TRADE_NORMAL
//
// PUNTO DE INYECCIÓN: TradingPipeline.ts línea 519 — antes del selector de C5
// FUENTE: TelemetryEngine (Fase 1) + MarketStateEvaluator + StrategyAuthorityEngine
// REGLA: Nunca modifica dirección/SL/TP. Solo controla proceed y lotMultiplier.
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import { MarketStateEvaluator }    from './MarketStateEvaluator';
import { StrategyAuthorityEngine } from './StrategyAuthorityEngine';
import { GlobalDirectiveStore, MetaDirective } from './GlobalDirectiveStore';

export interface OrchestratorDecision {
  market:         string;
  proceed:        boolean;       // false = no operar este ciclo
  styleOverride:  string | null; // null = sin override, usa el C5 seleccionado
  lotMultiplier:  number;        // 0.0-1.0 — se aplica al lot_size del DRE
  reason:         string;
  decisionLevel:  'BLOCK' | 'PAUSE' | 'REDUCED' | 'NORMAL' | 'OPERATOR';
  healthScore:    number;
  volatilityLevel: string;
  decidedAt:      number;
}

// Contadores en RAM para API de estado
const g = global as any;
if (!g.__nqcl7_counters) {
  g.__nqcl7_counters = { block: 0, pause: 0, reduced: 0, normal: 0, operator: 0, total: 0 };
}

export class MetaOrchestrator {

  // ── EVALUACIÓN PRINCIPAL — 4 niveles de decisión ─────────────────────────
  public static evaluate(
    market:            string,
    _multiTemporalCtx: any   // reservado para futuro uso en nivel avanzado
  ): OrchestratorDecision {
    g.__nqcl7_counters.total++;

    const directive = GlobalDirectiveStore.getDirective(market);

    // ── PRIORIDAD 0: Directiva manual del operador ────────────────────────
    if (!directive.marketEnabled) {
      g.__nqcl7_counters.operator++;
      return {
        market, proceed: false, styleOverride: null,
        lotMultiplier: 0, reason: 'OPERATOR_DIRECTIVE: mercado deshabilitado manualmente',
        decisionLevel: 'OPERATOR', healthScore: 0, volatilityLevel: 'UNKNOWN',
        decidedAt: Date.now(),
      };
    }

    // Evaluar estado real del mercado
    const evaluation = MarketStateEvaluator.evaluate(market);
    const auth       = StrategyAuthorityEngine.authorize(market);

    // ── NIVEL 1: BLOCK — Condiciones críticas ────────────────────────────
    if (evaluation.recommendation === 'BLOCK' || auth.lotMultiplier === 0) {
      g.__nqcl7_counters.block++;
      return {
        market, proceed: false, styleOverride: null, lotMultiplier: 0,
        reason: `BLOCK: healthScore=${evaluation.healthScore} | approvalRate=${(evaluation.approvalRate * 100).toFixed(0)}% | vol=${evaluation.volatilityLevel}`,
        decisionLevel: 'BLOCK', healthScore: evaluation.healthScore,
        volatilityLevel: evaluation.volatilityLevel, decidedAt: Date.now(),
      };
    }

    // ── NIVEL 2: PAUSE — Exposición mínima ──────────────────────────────
    if (evaluation.recommendation === 'PAUSE') {
      g.__nqcl7_counters.pause++;
      const lotMult = Math.min(auth.lotMultiplier, directive.lotMultiplier);
      return {
        market, proceed: true, styleOverride: 'SWING',  // solo SWING en modo pausa
        lotMultiplier: Math.max(0.25, lotMult),
        reason: `PAUSE: healthScore=${evaluation.healthScore} | vol=${evaluation.volatilityLevel} — lotes reducidos 50%`,
        decisionLevel: 'PAUSE', healthScore: evaluation.healthScore,
        volatilityLevel: evaluation.volatilityLevel, decidedAt: Date.now(),
      };
    }

    // ── NIVEL 3: TRADE_REDUCED — Operación cautelosa ─────────────────────
    if (evaluation.recommendation === 'TRADE_REDUCED') {
      g.__nqcl7_counters.reduced++;
      const lotMult = Math.min(auth.lotMultiplier, directive.lotMultiplier);
      return {
        market, proceed: true,
        styleOverride: directive.styleOverride,  // respetar override del store si existe
        lotMultiplier: Math.max(0.50, lotMult),
        reason: `TRADE_REDUCED: healthScore=${evaluation.healthScore} | vol=${evaluation.volatilityLevel} — lotes ×${lotMult}`,
        decisionLevel: 'REDUCED', healthScore: evaluation.healthScore,
        volatilityLevel: evaluation.volatilityLevel, decidedAt: Date.now(),
      };
    }

    // ── NIVEL 4: TRADE_NORMAL — Operación completa ───────────────────────
    g.__nqcl7_counters.normal++;
    return {
      market, proceed: true,
      styleOverride:  directive.styleOverride,
      lotMultiplier:  directive.lotMultiplier,  // usa la directiva activa del store (default=1.0)
      reason: `TRADE_NORMAL: healthScore=${evaluation.healthScore} | vol=${evaluation.volatilityLevel} | approval=${(evaluation.approvalRate * 100).toFixed(0)}%`,
      decisionLevel: 'NORMAL', healthScore: evaluation.healthScore,
      volatilityLevel: evaluation.volatilityLevel, decidedAt: Date.now(),
    };
  }

  // ── Estado global del sistema ─────────────────────────────────────────────
  public static getGlobalStatus() {
    const evaluations = MarketStateEvaluator.evaluateAll();
    const directives  = GlobalDirectiveStore.getFullState();
    return {
      isActive:    true,
      counters:    { ...g.__nqcl7_counters },
      evaluations,
      directives,
      timestamp:   Date.now(),
    };
  }

  // ── Verificación rápida ───────────────────────────────────────────────────
  public static shouldProceed(market: string): boolean {
    return MetaOrchestrator.evaluate(market, null).proceed;
  }

  public static getCounters() {
    return { ...g.__nqcl7_counters };
  }
}
