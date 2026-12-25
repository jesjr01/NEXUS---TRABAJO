import { NextResponse } from 'next/server';
import { getActiveBroker, listarBrokersDisponibles } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';

export const dynamic = 'force-dynamic';

// ==============================================================================
// GET /api/broker/active
// Endpoint de diagnóstico — devuelve el broker activo y la lista de brokers
// disponibles en disco. No modifica estado.
// ==============================================================================

export async function GET() {
  try {
    const brokerActivo     = getActiveBroker();
    const brokersEnDisco   = listarBrokersDisponibles();

    return NextResponse.json({
      success:        true,
      brokerActivo,
      brokersEnDisco,
      timestamp:      Date.now(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
