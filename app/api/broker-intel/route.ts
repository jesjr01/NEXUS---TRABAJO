import { NextResponse } from 'next/server';
import { AdministradorBroker } from '@/app/sistema_administracion/bunker_pesado/AdministradorBroker';

// ==============================================================================
// 🚪 PUERTA DE RECEPCIÓN: INTELIGENCIA DE BROKER (/api/broker-intel)
// ==============================================================================
// RESPONSABILIDAD: Recibir el paquete masivo de datos del EA (MetaTrader),
// validar que viene de una fuente confiable y entregárselo al Administrador
// Cuántico para su clasificación y guardado seguro.
//
// USO EXCLUSIVO: Solo MetaTrader 5 (o el EA) debe hacer POST a esta ruta,
// idealmente 1 sola vez al día a las 00:00 NY o al inicializarse.
// ==============================================================================

export async function POST(req: Request) {
  try {
    // 1. Recibir el paquete de datos
    const payload = await req.json();
if (payload.brokerName && payload.brokerName !== 'NEXUS_DEFAULT_BROKER') {
  (global as any).__nexus_real_broker_name = payload.brokerName;
}

    // 2. Validación Básica de Integridad
    if (!payload || typeof payload !== 'object') {
      return NextResponse.json(
        { success: false, error: "Paquete vacío o mal formado." },
        { status: 400 }
      );
    }

    if (!payload.brokerName) {
      return NextResponse.json(
        { success: false, error: "El paquete debe incluir 'brokerName'." },
        { status: 400 }
      );
    }

    // 3. Entregar los papeles al Administrador Cuántico (Agente)
    const administrador = AdministradorBroker.getInstance();
    
    if (payload.actionType) {
      // Es un reporte de Operación (Cierre o Rechazo)
      await administrador.procesarOperacionEA(payload);
      return NextResponse.json({
        success: true,
        message: `Operación ${payload.tradeId} procesada y archivada.`,
        timestamp: Date.now()
      }, { status: 200 });
    } else {
      // Es la Radiografía Completa del Broker
      await administrador.procesarReporteEA(payload);
      return NextResponse.json({
        success: true,
        message: `Datos del broker ${payload.brokerName} recibidos, asegurados y sellados correctamente.`,
        timestamp: Date.now()
      }, { status: 200 });
    }

  } catch (error: any) {
    console.error('[API BROKER-INTEL] ❌ Error en la recepción:', error);
    return NextResponse.json(
      { success: false, error: "Error interno en la recepción de datos.", details: error.message },
      { status: 500 }
    );
  }
}
