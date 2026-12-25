import { redis } from '@/app/services/trading/library/execution/RedisClient';
import { RedisCrypto } from '@/app/services/security/SecurityService';

export async function GET() {
  let intervalId: NodeJS.Timeout;
  
  const stream = new ReadableStream({
    async start(controller) {
      intervalId = setInterval(async () => {
        try {
          // [CANDADO QUIRÚRGICO APLICADO]: Se extirpó Redis de la ruta de streaming.
          // El servidor ahora sólo transmite un ping de vida (keep-alive) cada 5 segundos.
          // El Dashboard leerá las operaciones a través de la memoria de Node en /api/audit o dashboard-sync.
          controller.enqueue(
            new TextEncoder().encode(
              `data: []\n\n`
            )
          );
        } catch (e) {
          // Ignore errors to keep stream alive
        }
      }, 5000);
    },
    cancel() {
      clearInterval(intervalId);
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    }
  });
}
