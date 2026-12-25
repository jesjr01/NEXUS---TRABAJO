// =============================================================================
// 🧹 ADMIN — PURGA DE SEÑALES FANTASMA
// =============================================================================
// ENDPOINT: POST /api/admin/purgar-ram
// FUNCIÓN: Elimina señales PENDING/LOCKED antiguas de la RAM del servidor.
//          Estas son señales fantasma que quedaron huérfanas porque el EA
//          nunca confirmó el cierre de la operación.
//
// AUTORIZACIÓN: Solo el operador humano puede llamar este endpoint.
// PROHIBICIÓN:  Ninguna IA puede invocar este endpoint de forma autónoma.
// =============================================================================

import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export async function POST(request: Request) {
  try {
    // Leer TTL opcional del body (default: 10 minutos)
    let ttlMinutos = 10;
    try {
      const body = await request.json();
      if (body?.ttlMinutos && typeof body.ttlMinutos === 'number') {
        ttlMinutos = Math.max(1, Math.min(body.ttlMinutos, 60)); // Clamp: 1-60 min
      }
    } catch {
      // Sin body = usar default de 10 minutos
    }

    console.log(`[PURGA-RAM] 🚀 Iniciando purga de señales fantasma con TTL=${ttlMinutos}min...`);

    // Contar señales antes de purgar
    const allSignalsBefore = await BackendCoreService.getSignals();
    const fantasmasBefore = allSignalsBefore.filter(
      (s: any) => s.status === 'PENDING' || s.status === 'LOCKED'
    ).length;

    // Ejecutar purga
    const purged = await BackendCoreService.purgarSenalesFantasma(ttlMinutos);

    // Contar señales después de purgar
    const allSignalsAfter = await BackendCoreService.getSignals();
    const fantasmasAfter = allSignalsAfter.filter(
      (s: any) => s.status === 'PENDING' || s.status === 'LOCKED'
    ).length;

    console.log(`[PURGA-RAM] ✅ Purga completada. Eliminadas: ${purged} | Antes: ${fantasmasBefore} | Después: ${fantasmasAfter}`);

    return NextResponse.json({
      success: true,
      purged,
      fantasmasAntes: fantasmasBefore,
      fantasmasDespues: fantasmasAfter,
      ttlMinutosUsado: ttlMinutos,
      timestamp: new Date().toISOString(),
      mensaje: `${purged} señales fantasma eliminadas de RAM. Ahora hay ${fantasmasAfter} señales activas.`
    });

  } catch (error: any) {
    console.error('[PURGA-RAM] ❌ Error en purga:', error.message);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
