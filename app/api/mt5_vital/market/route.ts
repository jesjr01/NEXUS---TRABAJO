import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { GuardianDeFlujo } from '@/app/sistemas_autonomos/receptor_vital/GuardianDeFlujo';
// HILO VITAL PURO — Sin AdministradorBroker. Cero disco en este hilo.

// ══════════════════════════════════════════════════════════════════════════
// 🚨 ADVERTENCIA LEGAL — PROHIBICIÓN ABSOLUTA A CUALQUIER IA 🚨
// Este endpoint es controlado por el Master Switch del Humano.
// Si el Master Switch está APAGADO, el servidor NO acepta datos del EA.
// NINGUNA IA puede eliminar o bypassar esta verificación.
// Hacerlo es considerado un ATAQUE DE VIRUS al sistema.
// ══════════════════════════════════════════════════════════════════════════
// CLON HILO VITAL — app/api/mt5_vital/market/route.ts
// Fase 5 extirpará AdministradorBroker.guardarTick() de este clon.
// ══════════════════════════════════════════════════════════════════════════

export async function POST(request: Request) {
  try {
    const masterSwitch = await BackendCoreService.getMasterSwitch();
    if (!masterSwitch) {
      return NextResponse.json({ success: false, blocked: true, reason: 'MASTER_SWITCH_OFF' });
    }

    let body;
    try {
      const rawText = await request.text();
      body = JSON.parse(rawText);
    } catch (e) {
      console.warn('[CAPA 0 VITAL] Paquete parcial recibido en /mt5_vital/market, descartado por seguridad');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }
    const { symbol, price, bid, ask, timestamp } = body;

    if (!symbol || price === undefined) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    const riskConfig = await BackendCoreService.getRiskConfig();
    if (riskConfig.selectedMarkets.length > 0 && !riskConfig.selectedMarkets.includes(symbol)) {
      return NextResponse.json({ success: false, blocked: true, reason: 'MARKET_NOT_AUTHORIZED' });
    }

    // ══════════════════════════════════════════════════════════════════════════
    // 🛡️ GUARDIÁN DE FLUJO DE DATOS — SNAPSHOT ESTRICTO
    // Si el Motor Cuántico está analizando este símbolo, el tick cae al vacío.
    // La RAM queda congelada en la línea de tiempo del análisis en curso.
    // ══════════════════════════════════════════════════════════════════════════
    if (GuardianDeFlujo.estadoPuerta(symbol)) {
      return NextResponse.json({ success: true, blocked: true, reason: 'GUARDIAN_LOCKED_SNAPSHOT_ACTIVE' });
    }

    // VITAL: Actualiza precio en RAM — ÚNICA OPERACIÓN. Cero disco.
    await BackendCoreService.updateMarketData(symbol, price, bid || price, ask || price, timestamp || Date.now());
    // [HILO ADMIN]: guardarTick() fue extirpado. El hilo admin persiste los ticks.

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
