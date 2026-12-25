import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 100% Ejecución en Servidor (Evita colapso RAM del cliente)
    const telemetry = await BackendCoreService.getAllTelemetry() || {};
    return NextResponse.json({ success: true, data: telemetry });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
