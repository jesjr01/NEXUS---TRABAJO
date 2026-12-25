import { NextResponse } from 'next/server';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Lectura del libro físico real (disco), aislado de la UI
    const metrics = LocalStoreService.loadJSON('AUDIT', 'metrics_live') || {};
    return NextResponse.json({ success: true, data: metrics });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
