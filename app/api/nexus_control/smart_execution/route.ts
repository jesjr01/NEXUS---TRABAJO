// ============================================================================
// API — /api/nexus_control/smart_execution
// ============================================================================
// Endpoint de consulta del Sistema 4 — Smart Execution Engine NQCL-4.
//
// GET ?action=status            → estado del motor + contadores
// GET ?action=quality           → métricas globales de calidad de ejecución
// GET ?action=quality&market=X  → métricas específicas por activo
// GET ?action=spread&market=X   → spread actual + historial + anomalía
// GET ?action=session           → estado de sesiones de los 5 mercados
// GET ?action=log&limit=20      → últimos N registros del execution_quality_log
// ============================================================================

import { NextRequest, NextResponse }      from 'next/server';
import { SmartExecutionEngine }           from '@/app/nexus_control/04_smart_execution/SmartExecutionEngine';
import { SpreadGuard }                    from '@/app/nexus_control/04_smart_execution/SpreadGuard';
import { SessionGuard }                   from '@/app/nexus_control/04_smart_execution/SessionGuard';
import { AgenteExecution_Monitor }        from '@/app/nexus_control/04_smart_execution/agents/AgenteExecution_Monitor';

const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';
    const market = searchParams.get('market')?.toUpperCase() ?? '';
    const limit  = parseInt(searchParams.get('limit') ?? '20', 10);

    switch (action) {

      case 'status': {
        const counters = SmartExecutionEngine.getCounters();
        const sessions = SessionGuard.getAllMarketsStatus();
        const spreads  = Object.fromEntries(
          MARKETS.map(m => [m, SpreadGuard.check(m)])
        );
        return NextResponse.json({
          ok: true, action: 'status',
          counters,
          isOperational:   true,
          marketStatuses:  Object.fromEntries(
            MARKETS.map(m => [m, {
              sessionOpen: sessions[m]?.isOpen ?? false,
              spreadOk:    spreads[m]?.spreadOk ?? true,
              executable:  SmartExecutionEngine.isMarketExecutable(m),
            }])
          ),
        });
      }

      case 'quality': {
        const report = AgenteExecution_Monitor.getQualityReport(market || undefined);
        return NextResponse.json({ ok: true, action: 'quality', market: market || 'ALL', ...report });
      }

      case 'spread': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const result  = SpreadGuard.check(market);
        const history = SpreadGuard.getHistory(market);
        return NextResponse.json({
          ok: true, action: 'spread', ...result,
          historyCount: history.length,
          historyLast10: history.slice(-10),
        });
      }

      case 'session': {
        const all = SessionGuard.getAllMarketsStatus();
        const openCount   = Object.values(all).filter(s => s.isOpen).length;
        const closedCount = Object.values(all).filter(s => !s.isOpen).length;
        return NextResponse.json({
          ok: true, action: 'session',
          openMarkets: openCount, closedMarkets: closedCount,
          sessions: all,
        });
      }

      case 'log': {
        const entries = AgenteExecution_Monitor.getRecentLog(Math.min(limit, 100), market || undefined);
        return NextResponse.json({
          ok: true, action: 'log',
          count: entries.length, market: market || 'ALL',
          entries,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-4 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
