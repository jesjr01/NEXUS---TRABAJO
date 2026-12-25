import { NextResponse } from 'next/server';
import { AdministradorBroker } from '@/app/sistema_administracion/bunker_pesado/AdministradorBroker';
import { setActiveBroker } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';

// CLON HILO ADMIN — app/api/mt5_admin/broker-intel/route.ts
// Recibe reportes pasivos del broker — 100% administrativo

export async function POST(req: Request) {
  try {
    const payload = await req.json();

    if (payload?.brokerName && payload.brokerName !== 'NEXUS_DEFAULT_BROKER') {
      // Mantener compatibilidad con el global legacy
      (global as any).__nexus_real_broker_name = payload.brokerName;
      // [BUNKER MULTIBROKER] Registrar el broker activo en BrokerRegistry (RAM + disco)
      setActiveBroker(payload.brokerName);
    }

    if (!payload || typeof payload !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Paquete vacío o mal formado.' },
        { status: 400 }
      );
    }

    if (!payload.brokerName) {
      return NextResponse.json(
        { success: false, error: "El paquete debe incluir 'brokerName'." },
        { status: 400 }
      );
    }

    const administrador = AdministradorBroker.getInstance();

    if (payload.actionType) {
      await administrador.procesarOperacionEA(payload);
      return NextResponse.json({
        success: true,
        message: `Operación ${payload.tradeId} procesada y archivada.`,
        timestamp: Date.now()
      }, { status: 200 });
    } else {
      await administrador.procesarReporteEA(payload);
      return NextResponse.json({
        success: true,
        message: `Datos del broker ${payload.brokerName} recibidos y sellados.`,
        timestamp: Date.now()
      }, { status: 200 });
    }

  } catch (error: any) {
    console.error('[API MT5_ADMIN BROKER-INTEL] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error interno.', details: error.message },
      { status: 500 }
    );
  }
}
