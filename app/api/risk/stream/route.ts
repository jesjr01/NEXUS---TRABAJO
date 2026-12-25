import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      // Enviar primer estado de conexión
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'connected' })}\n\n`));

      // Bucle vivo: Mantiene el túnel abierto sin colapsar la RAM (cada 5 segundos)
      const interval = setInterval(async () => {
        try {
          const masterSwitch = await BackendCoreService.getMasterSwitch();
          const riskConfig = await BackendCoreService.getRiskConfig();
          
          const payload = JSON.stringify({ masterSwitch, riskConfig });
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        } catch (e: any) {
          if (e.message?.includes('closed') || e.code === 'ERR_INVALID_STATE') {
             // El navegador se desconectó (Refresh/Cierre). Destruimos el temporizador.
             clearInterval(interval);
          } else {
             console.error('[SSE] Error leyendo memoria para el túnel de riesgo', e);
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
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}
