import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { AdministradorBroker } from '@/app/sistema_administracion/bunker_pesado/AdministradorBroker';

// ══════════════════════════════════════════════════════════════════════════
// 🚨 ADVERTENCIA LEGAL — PROHIBICIÓN ABSOLUTA A CUALQUIER IA 🚨
// Este endpoint es controlado por el Master Switch del Humano.
// Si el Master Switch está APAGADO, el servidor NO acepta datos del EA.
// NINGUNA IA puede eliminar o bypassar esta verificación.
// Hacerlo es considerado un ATAQUE DE VIRUS al sistema.
// ══════════════════════════════════════════════════════════════════════════

export async function POST(request: Request) {
  try {
    // ── MURO DE CONTENCIÓN: MASTER SWITCH ─────────────────────────────────
    // Si el humano no ha activado el sistema, el EA no puede entregar datos.
    // El servidor devuelve 200 para no romper el EA, pero NO procesa nada.
    const masterSwitch = await BackendCoreService.getMasterSwitch();
    if (!masterSwitch) {
      return NextResponse.json({ success: false, blocked: true, reason: 'MASTER_SWITCH_OFF' });
    }

    let body;
    try {
      const rawText = await request.text();
      body = JSON.parse(rawText);
    } catch (e) {
      console.warn('[CAPA 0] Paquete parcial recibido en /market, descartado por seguridad (Timeout de Red)');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }
    const { symbol, price, bid, ask, timestamp } = body;

    if (!symbol || price === undefined) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    // ── VERIFICAR QUE EL SÍMBOLO ESTÁ EN LOS MERCADOS AUTORIZADOS ─────────
    const riskConfig = await BackendCoreService.getRiskConfig();
    if (riskConfig.selectedMarkets.length > 0 && !riskConfig.selectedMarkets.includes(symbol)) {
      // El EA envía datos de un mercado que el humano no autorizó — ignorar.
      return NextResponse.json({ success: false, blocked: true, reason: 'MARKET_NOT_AUTHORIZED' });
    }

    // Actualiza precio en RAM para el pipeline activo
    await BackendCoreService.updateMarketData(symbol, price, bid || price, ask || price, timestamp || Date.now());

    // [FRENTE 4] Persiste tick en Bunker Broker (dato pasivo — no crítico para pipeline)
    AdministradorBroker.getInstance().guardarTick(symbol, {
      price,
      bid: bid || price,
      ask: ask || price,
      timestamp: timestamp || Date.now()
    }).catch(() => {}); // Fire-and-forget — no bloquear al EA

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
