// ============================================================================
// API — /api/nexus_control/meta_orchestrator
// ============================================================================
// Endpoint de consulta del Sistema 7 — Meta-Orquestador NQCL-7.
//
// GET ?action=status     → estado global del orquestador + contadores
// GET ?action=evaluate   → evaluación de los 5 mercados ahora
// GET ?action=directives → directivas activas en GlobalDirectiveStore
// GET ?action=history    → historial de directivas emitidas
// ============================================================================

import { NextRequest, NextResponse }   from 'next/server';
import { MetaOrchestrator }            from '@/app/nexus_control/07_meta_orchestrator/MetaOrchestrator';
import { MarketStateEvaluator }        from '@/app/nexus_control/07_meta_orchestrator/MarketStateEvaluator';
import { StrategyAuthorityEngine }     from '@/app/nexus_control/07_meta_orchestrator/StrategyAuthorityEngine';
import { GlobalDirectiveStore }        from '@/app/nexus_control/07_meta_orchestrator/GlobalDirectiveStore';
import { AgenteMeta_Commander }        from '@/app/nexus_control/07_meta_orchestrator/agents/AgenteMeta_Commander';

const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';
    const market = searchParams.get('market')?.toUpperCase();
    const limit  = parseInt(searchParams.get('limit') ?? '20', 10);

    switch (action) {

      case 'status': {
        const globalStatus = MetaOrchestrator.getGlobalStatus();
        return NextResponse.json({
          ok: true, action: 'status',
          isActive:   true,
          counters:   globalStatus.counters,
          markets:    Object.fromEntries(
            MARKETS.map(m => {
              const eval_ = globalStatus.evaluations.find(e => e.market === m);
              return [m, {
                healthScore:     eval_?.healthScore     ?? 0,
                volatilityLevel: eval_?.volatilityLevel ?? 'UNKNOWN',
                recommendation:  eval_?.recommendation  ?? 'UNKNOWN',
                approvalRate:    eval_?.approvalRate    ?? 0,
                dataPoints:      eval_?.dataPoints      ?? 0,
              }];
            })
          ),
          timestamp: globalStatus.timestamp,
        });
      }

      case 'evaluate': {
        const evaluations   = MarketStateEvaluator.evaluateAll();
        const authorizations = StrategyAuthorityEngine.authorizeAll();
        const decisions     = MARKETS.map(m => MetaOrchestrator.evaluate(m, null));
        return NextResponse.json({
          ok: true, action: 'evaluate',
          evaluatedAt:     Date.now(),
          evaluations,
          authorizations,
          decisions,
        });
      }

      case 'directives': {
        const state = GlobalDirectiveStore.getFullState();
        const marketSummary = Object.fromEntries(
          MARKETS.map(m => {
            const d = GlobalDirectiveStore.getDirective(m);
            return [m, {
              enabled:       d.marketEnabled,
              lotMultiplier: d.lotMultiplier,
              styleOverride: d.styleOverride,
              reason:        d.reason,
            }];
          })
        );
        return NextResponse.json({
          ok: true, action: 'directives',
          globalEnabled:  state.globalEnabled,
          lastUpdated:    state.lastUpdated,
          markets:        marketSummary,
        });
      }

      case 'history': {
        const history = AgenteMeta_Commander.getDirectiveHistory(
          market, Math.min(limit, 100)
        );
        return NextResponse.json({
          ok: true, action: 'history',
          market:  market ?? 'ALL',
          count:   history.length,
          entries: history,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-7 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
