// ============================================================================
// API — /api/nexus_control/portfolio
// ============================================================================
// Endpoint de consulta del Sistema 3 — Portfolio Risk Engine NQCL-3.
//
// GET ?action=snapshot     → posiciones abiertas + correlationRisk + exposure
// GET ?action=correlations → matriz de correlación de los 5 mercados
// GET ?action=stress       → resultados de simulación de escenarios extremos
// GET ?action=status       → estado global del motor de riesgo
// GET ?action=exposure     → análisis de exposición y concentración
// ============================================================================

import { NextRequest, NextResponse }  from 'next/server';
import { PortfolioRiskEngine }        from '@/app/nexus_control/03_portfolio_risk/PortfolioRiskEngine';
import { CorrelationMatrix }          from '@/app/nexus_control/03_portfolio_risk/CorrelationMatrix';
import { ExposureCalculator }         from '@/app/nexus_control/03_portfolio_risk/ExposureCalculator';
import { StressTestEngine }           from '@/app/nexus_control/03_portfolio_risk/StressTestEngine';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';

    switch (action) {

      case 'snapshot': {
        const snapshot = PortfolioRiskEngine.getSnapshot();
        return NextResponse.json({ ok: true, action: 'snapshot', ...snapshot });
      }

      case 'correlations': {
        const matrix = CorrelationMatrix.getFullMatrix();
        const dangerous = matrix.filter(r => Math.abs(r.correlation) >= 0.70);
        return NextResponse.json({
          ok: true, action: 'correlations',
          totalPairs:     matrix.length,
          dangerousPairs: dangerous.length,
          matrix,
          dangerous,
        });
      }

      case 'stress': {
        const snapshot = PortfolioRiskEngine.getSnapshot();
        const results  = StressTestEngine.runAll(snapshot.openPositions, snapshot.accountEquity);
        const criticals = results.filter(r => r.severity === 'CRITICAL');
        return NextResponse.json({
          ok: true, action: 'stress',
          allSurvivable:    results.every(r => r.survivable),
          criticalScenarios: criticals.length,
          results,
        });
      }

      case 'exposure': {
        const snapshot = PortfolioRiskEngine.getSnapshot();
        const exposure = ExposureCalculator.calculate(snapshot.openPositions, snapshot.accountEquity);
        return NextResponse.json({ ok: true, action: 'exposure', ...exposure });
      }

      case 'status': {
        const snapshot = PortfolioRiskEngine.getSnapshot();
        const matrix   = CorrelationMatrix.getFullMatrix();
        const exposure = ExposureCalculator.calculate(snapshot.openPositions, snapshot.accountEquity);
        const stress   = StressTestEngine.runAll(snapshot.openPositions, snapshot.accountEquity);
        return NextResponse.json({
          ok: true, action: 'status',
          openPositions:     snapshot.openPositions.length,
          correlationRisk:   snapshot.correlationRisk,
          isOverExposed:     exposure.isOverExposed,
          exposurePercent:   exposure.exposurePercent,
          dangerousCorrelations: matrix.filter(r => Math.abs(r.correlation) >= 0.70).length,
          allStressSurvivable:   stress.every(r => r.survivable),
          criticalStress:        stress.filter(r => r.severity === 'CRITICAL').length,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-3 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
