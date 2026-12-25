// Archivo: app/api/system-status/route.ts
// Dueño: Jesson Jose Rangel Rojas

import { NextResponse } from 'next/server';
import { ConnectionWatchdog, ConnectionState } from '@/app/sistemas_autonomos/MonitorConexion/ConnectionWatchdog';

// Evitar caché agresivo de Next.js para asegurar información milimétrica
export const dynamic = 'force-dynamic'; 

export async function GET() {
  try {
    // 1. Obtener estado milimétrico desde la RAM (Cerebro Autónomo)
    const currentState: ConnectionState = ConnectionWatchdog.getCurrentState();

    // 2. Retornar JSON puro al Frontend (Para el Topbar)
    return NextResponse.json({
      status: currentState,
      timestamp: Date.now()
    }, { status: 200 });
  } catch (error: any) {
    // Protección ante cualquier fallo interno de Node
    return NextResponse.json({
      status: ConnectionState.ERROR_DISCONNECTED,
      error: error.message
    }, { status: 500 });
  }
}
