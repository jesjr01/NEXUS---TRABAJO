import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { CapitalGuardian } from '@/app/services/trading/audit/CapitalGuardian';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      // Enviar primer estado de conexión
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'connected' })}\n\n`));

      // Bucle vivo: Mantiene el túnel abierto sin colapsar la RAM (cada 5 segundos)
      // Replica exactamente la misma lógica de lectura de RAM que GET /api/status
      const interval = setInterval(async () => {
        try {
          const [masterSwitch, riskConfig, signals, audits, ledger, telemetry] = await Promise.all([
            BackendCoreService.getMasterSwitch(),
            BackendCoreService.getRiskConfig(),
            BackendCoreService.getSignals(),
            BackendCoreService.getAudits(),
            BackendCoreService.getLedger(),
            BackendCoreService.getAllTelemetry(),
          ]);

          const capitalGuardian = await CapitalGuardian.getStatus(riskConfig.capital || 0);

          // [MÓDULO ESPECTADOR] Diagnóstico de velas desde RAM compartida
          const ohlcvStore = (global as any).__nexus_ohlcv_store as Map<string, any[]>;
          const diagnosticObj: Record<string, any> = {};
          if (ohlcvStore) {
            for (const [key, candles] of ohlcvStore.entries()) {
              const symbol = key.split(':')[0];
              const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
              if (!diagnosticObj[symbol]) {
                diagnosticObj[symbol] = { candlesCount: 0, currentBid: 0, currentAsk: 0, lastTickTime: 0 };
              }
              diagnosticObj[symbol].candlesCount = Math.max(diagnosticObj[symbol].candlesCount, candles.length);
              if (lastCandle) {
                diagnosticObj[symbol].currentBid  = lastCandle.close;
                diagnosticObj[symbol].lastTickTime = lastCandle.time;
              }
            }
          }

          const signalsPending = signals.filter((s: any) => s.status === 'PENDING').length;
          const signalsBlocked = signals.filter((s: any) => s.status === 'BLOCKED').length;
          const signalsClosed  = signals.filter((s: any) =>
            s.status === 'CLOSED_WIN' || s.status === 'CLOSED_LOSS'
          ).length;

          const payload = JSON.stringify({
            systemOnline: true,
            masterSwitch,
            systemStatus: BackendCoreService.getSystemStatus(),
            timestamp:    Date.now(),
            risk: {
              capital:         riskConfig.capital         || 0,
              riskLevel:       riskConfig.riskLevel       || 'NORMAL',
              selectedMarkets: riskConfig.selectedMarkets || [],
              allowedStyles:   riskConfig.allowedStyles   || [],
            },
            ledger: {
              totalBalance: (ledger.totalBalance > 0) ? ledger.totalBalance : (riskConfig.capital || 0),
              totalProfit:  ledger.totalProfit  || 0,
              totalLoss:    ledger.totalLoss    || 0,
            },
            signals: {
              total:   signals.length,
              pending: signalsPending,
              blocked: signalsBlocked,
              closed:  signalsClosed,
              recent:  signals.slice(-10),
            },
            audit: {
              total:  audits.length,
              recent: audits.slice(-10),
            },
            capitalGuardian: {
              approved:        capitalGuardian.approved,
              reason:          capitalGuardian.reason,
              activeCount:     capitalGuardian.activeCount,
              maxAllowed:      capitalGuardian.maxAllowed,
              capital:         capitalGuardian.capital,
              drawdownPct:     capitalGuardian.drawdownPct,
              drawdownBlocked: capitalGuardian.drawdownBlocked,
              optimalRiskPct:  capitalGuardian.optimalRiskPct,
            },
            telemetry: {
              eaLastPing: telemetry['ea_last_ping'] || null,
              diagnostic: {
                ...telemetry,
                ...diagnosticObj,
              },
            },
          });

          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));

        } catch (e: any) {
          if (e.message?.includes('closed') || e.code === 'ERR_INVALID_STATE') {
            // El navegador se desconectó (Refresh/Cierre). Destruimos el temporizador.
            clearInterval(interval);
          } else {
            console.error('[SSE STATUS] Error leyendo memoria para el túnel de estado', e);
          }
        }
      }, 5000);

      // Limpieza Oficial: Next.js avisa cuando el cliente aborta la conexión
      request.signal.addEventListener('abort', () => {
        clearInterval(interval);
      });
    }
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type':  'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection':    'keep-alive',
    },
  });
}
