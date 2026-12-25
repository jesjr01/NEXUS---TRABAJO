import { NextResponse } from 'next/server';
import { AgenteFusion_SAI }  from '@/app/nexus_control/sai_forense/AgenteFusion_SAI';
import { AgenteAnalista_SAI } from '@/app/sistemas_autonomos/sai/AgenteAnalista_SAI';
import { SAIStore }           from '@/app/sistemas_autonomos/sai/SAIStore';

// ============================================================================
// API SAI — Panel de control y consulta del Sistema de Auditoría Inteligente
// ============================================================================
// GET /api/sai?action=status        → Estado general del sistema SAI
// GET /api/sai?action=matrix&market=BTCUSD  → Matriz de rendimiento de un mercado
// GET /api/sai?action=matrix&market=global  → Salud global del sistema
// GET /api/sai?action=report        → Último reporte automático generado
// GET /api/sai?action=trades&market=BTCUSD&style=SCALPING&limit=20 → Historial
// GET /api/sai?action=live          → Señales vivas con ADN capturado
// GET /api/sai?action=fuse_now      → Forzar fusión inmediata (debugging)
// GET /api/sai?action=analyze_now   → Forzar recálculo de matrices (debugging)
// ============================================================================

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const url    = new URL(req.url);
    const action = url.searchParams.get('action') || 'status';

    switch (action) {

      // ── Status general ───────────────────────────────────────────────────
      case 'status': {
        const status  = SAIStore.getStatus();
        const health  = SAIStore.readGlobalHealth();
        const reporte = SAIStore.readLastReporte();
        return NextResponse.json({
          ok: true,
          sai: {
            ...status,
            overallPnL:    health?.overallPnL    || null,
            totalTrades:   health?.totalTrades   || null,
            bestMarket:    health?.bestMarket     || null,
            lastReporteAt: reporte?.generatedAt  || null,
            alertasActivas: reporte?.totalAlertas || 0,
          }
        });
      }

      // ── Matrices de rendimiento ──────────────────────────────────────────
      case 'matrix': {
        const market = url.searchParams.get('market') || 'global';
        if (market === 'global') {
          const health = SAIStore.readGlobalHealth();
          return NextResponse.json({ ok: true, market: 'global', data: health });
        }
        const matrix = SAIStore.readMatrix(market.toUpperCase());
        if (!matrix) return NextResponse.json({ ok: false, error: `No hay matriz para ${market} aún. Se genera después de 5+ trades.` }, { status: 404 });
        return NextResponse.json({ ok: true, market, data: matrix });
      }

      // ── Último reporte ───────────────────────────────────────────────────
      case 'report': {
        const reporte = SAIStore.readLastReporte();
        if (!reporte) return NextResponse.json({ ok: false, error: 'No hay reportes generados aún.' }, { status: 404 });
        return NextResponse.json({ ok: true, data: reporte });
      }

      // ── Historial quantum filtrable ──────────────────────────────────────
      case 'trades': {
        const market = url.searchParams.get('market')?.toUpperCase() || undefined;
        const style  = url.searchParams.get('style')?.toUpperCase()  || undefined;
        const limit  = parseInt(url.searchParams.get('limit') || '20', 10);
        const trades = SAIStore.readHistorialQuantum(market, style, limit);
        return NextResponse.json({ ok: true, count: trades.length, trades });
      }

      // ── Señales vivas ────────────────────────────────────────────────────
      case 'live': {
        const tradeIds = SAIStore.listSenalesVivas();
        const vivas    = tradeIds.map(id => SAIStore.readSenalViva(id)).filter(Boolean);
        return NextResponse.json({ ok: true, count: vivas.length, senales: vivas });
      }

      // ── Forzar fusión inmediata ──────────────────────────────────────────
      case 'fuse_now': {
        AgenteFusion_SAI.runAuditCycle().catch(() => {});
        return NextResponse.json({ ok: true, message: 'Ciclo de fusión SAI iniciado (fire-and-forget).' });
      }

      // ── Forzar recálculo de matrices ─────────────────────────────────────
      case 'analyze_now': {
        AgenteAnalista_SAI.compute().catch(() => {});
        return NextResponse.json({ ok: true, message: 'Recálculo de matrices SAI iniciado (fire-and-forget).' });
      }

      default:
        return NextResponse.json(
          { ok: false, error: `Acción '${action}' no reconocida.`, acciones: ['status','matrix','report','trades','live','fuse_now','analyze_now'] },
          { status: 400 }
        );
    }
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Error interno SAI' }, { status: 500 });
  }
}
