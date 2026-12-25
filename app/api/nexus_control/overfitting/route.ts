// ============================================================================
// API — /api/nexus_control/overfitting
// ============================================================================
// Endpoint de consulta del Sistema 2 — Overfitting Detector NQCL-2.
//
// GET ?action=status           → estado global de los 5 mercados
// GET ?action=scores&market=X  → scores de estabilidad de todos los modelos
// GET ?action=report&market=X  → informe completo de sobreajuste
// GET ?action=worst&market=X   → top-3 modelos más inestables
// ============================================================================

import { NextRequest, NextResponse }  from 'next/server';
import { AgenteOverfit_Monitor }      from '@/app/nexus_control/02_overfitting_detector/agents/AgenteOverfit_Monitor';
import { OverfittingDetector }        from '@/app/nexus_control/02_overfitting_detector/OverfittingDetector';
import { TelemetryEngine }            from '@/app/nexus_control/05_telemetry/TelemetryEngine';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';
    const market = searchParams.get('market')?.toUpperCase() ?? '';

    switch (action) {

      case 'status': {
        const status = AgenteOverfit_Monitor.getGlobalStatus();
        return NextResponse.json({ ok: true, action: 'status', ...status });
      }

      case 'scores': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const scores = AgenteOverfit_Monitor.getModelScoreAll(market);
        return NextResponse.json({
          ok: true, action: 'scores', market,
          totalModels:    scores.length,
          criticalModels: scores.filter(s => s.risk === 'HIGH').length,
          scores,
        });
      }

      case 'report': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const report = AgenteOverfit_Monitor.getMarketReport(market);
        return NextResponse.json({ ok: true, action: 'report', ...report });
      }

      case 'worst': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const worst = AgenteOverfit_Monitor.getWorstModels(market, 5);
        return NextResponse.json({ ok: true, action: 'worst', market, worst });
      }

      case 'check': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        return NextResponse.json({
          ok: true, action: 'check', market,
          isOverfitted: OverfittingDetector.isMarketOverfitted(market),
          totalCycles:  TelemetryEngine.getTotalRecorded(),
          isOperational: AgenteOverfit_Monitor.isOperational(),
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-2 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
