// ============================================================================
// NQCL-8 — API /api/nexus_control/historical_engine
// ============================================================================
// Endpoint de control del Sistema de Ingesta Histórica.
//
// GET  ?action=status    → Estado completo del sistema (velas en disco + síntesis)
// GET  ?action=synthesize → Forzar síntesis inmediata a TelemetryEngine
// GET  ?action=stats     → Estadísticas de ingesta por mercado
// POST body={symbol,timeframe,candles[]} → Ingestar velas desde EA o carga manual
//
// NOTA: El POST aquí NO filtra por selectedMarkets (a diferencia de /api/mt5/history).
//       El NQCL necesita datos históricos aunque el Master Switch esté OFF.
// ============================================================================

import { NextResponse } from 'next/server';
import { AgenteIngesta_Historica }   from '@/app/nexus_control/08_historical_engine/agents/AgenteIngesta_Historica';
import { HistoricalTelemetryBridge } from '@/app/nexus_control/08_historical_engine/HistoricalTelemetryBridge';
import { HistoricalDataStore }       from '@/app/nexus_control/08_historical_engine/HistoricalDataStore';
import { TelemetryEngine }           from '@/app/nexus_control/05_telemetry/TelemetryEngine';

export const dynamic = 'force-dynamic';

// ── GET ──────────────────────────────────────────────────────────────────────
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';

    // ── STATUS — resumen completo ──────────────────────────────────────────
    if (action === 'status') {
      const bridgeStatus  = HistoricalTelemetryBridge.getStatus();
      const telemetryCounts: Record<string, number> = {};
      for (const market of ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500']) {
        telemetryCounts[market] = TelemetryEngine.getHistory(market, 10000).length;
      }

      return NextResponse.json({
        success: true,
        system:  'NQCL-8 Historical Engine',
        bridge:  bridgeStatus,
        telemetryEngine: {
          total:  TelemetryEngine.getTotalRecorded(),
          byMarket: telemetryCounts,
        },
        wfoReadiness: Object.fromEntries(
          Object.entries(telemetryCounts).map(([market, count]) => [
            market,
            {
              cycles:    count,
              wfoReady:  count >= 450,
              regimeReady: count >= 220,
              metaReady:   count >= 50,
            }
          ])
        ),
      });
    }

    // ── SYNTHESIZE — forzar síntesis inmediata ────────────────────────────
    if (action === 'synthesize') {
      const results = HistoricalTelemetryBridge.synthesizeAll();
      const total   = Object.values(results).reduce((s, v) => s + v, 0);
      return NextResponse.json({
        success:  true,
        action:   'synthesize',
        injected: results,
        total,
        message:  total > 0
          ? `✅ ${total} ciclos sintéticos inyectados en TelemetryEngine`
          : 'Sin nuevos ciclos inyectados — mercados ya tienen datos suficientes o sin historial en disco',
      });
    }

    // ── STATS — estadísticas de ingesta ───────────────────────────────────
    if (action === 'stats') {
      return NextResponse.json({
        success:   true,
        action:    'stats',
        ingesta:   AgenteIngesta_Historica.getStats(),
        available: HistoricalDataStore.getAvailable(),
      });
    }

    return NextResponse.json({ success: false, error: `action '${action}' no reconocida` }, { status: 400 });

  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// ── POST ─────────────────────────────────────────────────────────────────────
export async function POST(request: Request) {
  try {
    let body: any;
    try {
      const raw = await request.text();
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json(
        { success: false, error: 'Body JSON inválido o truncado' },
        { status: 400 }
      );
    }

    const { symbol, timeframe, candles } = body ?? {};

    if (!symbol || !timeframe || !Array.isArray(candles)) {
      return NextResponse.json(
        { success: false, error: 'Campos requeridos: symbol, timeframe, candles[]' },
        { status: 400 }
      );
    }

    const result = AgenteIngesta_Historica.ingest(symbol, timeframe, candles);

    return NextResponse.json({
      success:         result.validationPassed,
      market:          result.market,
      timeframe:       result.timeframe,
      received:        result.received,
      stored:          result.stored,
      duplicates:      result.duplicates,
      totalOnDisk:     result.total,
      errors:          result.errors,
      hint:            result.stored > 0
        ? 'Velas guardadas. Llama GET ?action=synthesize para inyectarlas al NQCL.'
        : 'Sin velas nuevas almacenadas.',
    });

  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
