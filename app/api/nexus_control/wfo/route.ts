// ============================================================================
// API — /api/nexus_control/wfo
// ============================================================================
// Endpoint de consulta del Sistema 1 — Walk-Forward Engine NQCL-1.
//
// GET ?action=status           → estado scheduler + pesos cargados
// GET ?action=weights&market=X → pesos WFO actuales del mercado
// GET ?action=trigger          → forzar ciclo WFO manual
// GET ?action=results          → últimos resultados por mercado
// GET ?action=data&market=X    → diagnóstico de datos disponibles
// ============================================================================

import { NextRequest, NextResponse }  from 'next/server';
import { WFOScheduler }              from '@/app/nexus_control/01_walk_forward/WFOScheduler';
import { ModelWeightStore }          from '@/app/nexus_control/01_walk_forward/ModelWeightStore';
import { WalkForwardEngine }         from '@/app/nexus_control/01_walk_forward/WalkForwardEngine';
import { TelemetryEngine }           from '@/app/nexus_control/05_telemetry/TelemetryEngine';

const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

// Store de últimos resultados en RAM
const g = global as any;
if (!g.__nqcl_wfo_last_results) g.__nqcl_wfo_last_results = [];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';
    const market = searchParams.get('market')?.toUpperCase() ?? '';

    switch (action) {

      case 'status': {
        const scheduler  = WFOScheduler.getStatus();
        const cache      = ModelWeightStore.getCacheStatus();
        const nextRunEst = scheduler.lastRun ? scheduler.lastRun + 4 * 60 * 60 * 1000 : null;
        return NextResponse.json({
          ok: true, action: 'status',
          scheduler: { ...scheduler, nextRunEstimate: nextRunEst },
          weights: cache,
          totalTelemetryCycles: TelemetryEngine.getTotalRecorded(),
          marketsWithEnoughData: MARKETS.filter(m => WalkForwardEngine.hasEnoughData(m, 450)),
        });
      }

      case 'weights': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const mayor     = ModelWeightStore.getWeights(market, 'MAYOR');
        const menor     = ModelWeightStore.getWeights(market, 'MENOR');
        const operacion = ModelWeightStore.getWeights(market, 'OPERACION');
        return NextResponse.json({
          ok: true, action: 'weights', market,
          hasWeights:  ModelWeightStore.hasWeights(market),
          version:     ModelWeightStore.getVersion(),
          lastUpdated: ModelWeightStore.getLastUpdated(),
          clusters: { MAYOR: mayor, MENOR: menor, OPERACION: operacion },
        });
      }

      case 'trigger': {
        if (WFOScheduler.getStatus().isRunning) {
          return NextResponse.json({ ok: false, error: 'WFO ya está ejecutando un ciclo' });
        }
        // Ejecutar en background — no bloquear la respuesta HTTP
        WFOScheduler.runNow().then(results => {
          g.__nqcl_wfo_last_results = results;
        }).catch(console.error);
        return NextResponse.json({ ok: true, action: 'trigger', message: 'Ciclo WFO iniciado en background' });
      }

      case 'results': {
        return NextResponse.json({
          ok: true, action: 'results',
          results: g.__nqcl_wfo_last_results ?? [],
          count:   (g.__nqcl_wfo_last_results ?? []).length,
        });
      }

      case 'data': {
        if (!market) return NextResponse.json({ ok: false, error: 'market requerido' }, { status: 400 });
        const snap    = WalkForwardEngine.collectSnapshot(market);
        const telCount = TelemetryEngine.getHistory(market, 700).length;
        return NextResponse.json({
          ok: true, action: 'data', market,
          candles:          snap.candles.length,
          closedTrades:     snap.closedTrades.length,
          telemetryCycles:  telCount,
          hasEnoughData:    WalkForwardEngine.hasEnoughData(market, 450),
          minRequired:      450,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-1 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
