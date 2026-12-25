import { NextResponse } from 'next/server';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { SecurityService } from '@/app/services/security/SecurityService';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

// CLON HILO ADMIN — app/api/mt5_admin/broker-params/route.ts
// Recibe parámetros del broker del EA — delega 100% al AdministradorBroker (disco)

export async function POST(request: Request) {
  try {
    const bodyText = await request.text();

    let body: any;
    try { body = JSON.parse(bodyText); } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 });
    }

    const paramsArray: any[] = Array.isArray(body) ? body : [body];

    for (const params of paramsArray) {
      if (!params.symbol) continue;
    }

    // Delega 100% al Administrador Broker (disco + inyección RAM Vital)
    const { AdministradorBroker } = await import('@/app/sistema_administracion/bunker_pesado/AdministradorBroker');
    await AdministradorBroker.getInstance().procesarReglasDesdeAPI(paramsArray);


    // [EA-WARMING] Solo activa WARMING si el EA estuvo desconectado (gap > 15s)
    // El EA envía broker-params cada 3s en OnTimer — si gap <= 15s es heartbeat normal, no reconexión
    const { BackendCoreService } = await import('@/app/services/trading/backend/BackendCoreService');
    const globalStore = global as any;
    const now = Date.now();
    const lastSeen = globalStore.__ea_broker_params_last_ts || 0;
    const gapSeconds = (now - lastSeen) / 1000;
    globalStore.__ea_broker_params_last_ts = now;

    if (BackendCoreService.getSystemStatus() === 'ARMED' && gapSeconds > 15) {
      const warmUntil = now + 20_000;
      LocalStoreService.saveJSON('CONFIG', 'ea_warm_until', { until: warmUntil });
      BackendCoreService.setSystemStatus('WARMING');
      console.log(`[EA-WARMING] ⏳ EA reconectado (gap: ${gapSeconds.toFixed(0)}s) — WARMING 20s activo.`);
      setTimeout(() => {
        BackendCoreService.setSystemStatus('ARMED');
        LocalStoreService.deleteFile('CONFIG', 'ea_warm_until');
        console.log('[EA-WARMING] ✅ WARMING completo — Sistema ARMED.');
      }, 20_000);
    }

    return NextResponse.json({ success: true, updated: paramsArray.length });
  } catch (error: any) {
    console.error('[Broker Params Admin] Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// GET — Devuelve broker params almacenados en RAM Vital
export async function GET() {
  try {
    const allParams = await AgenteVitalCapa7.getAllBrokerParams();
    return NextResponse.json({ success: true, params: allParams });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
