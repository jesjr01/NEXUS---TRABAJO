import { NextResponse } from 'next/server';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { GuardianDeFlujo } from '@/app/sistemas_autonomos/receptor_vital/GuardianDeFlujo';
import { ConnectionWatchdog } from '@/app/sistemas_autonomos/MonitorConexion/ConnectionWatchdog';
import { setActiveBroker, getActiveBroker } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';
import fs from 'fs';
import path from 'path';
import { getNexusDataDir } from '@/app/lib/nexus-paths';
// HILO VITAL PURO — LocalStoreService extirpado. Cero disco en hilo caliente.

// CLON HILO VITAL — app/api/mt5_vital/account-state/route.ts
// [BUNKER MULTIBROKER] Detecta broker activo y persiste estado por broker.

const DATA_DIR = getNexusDataDir();

export async function POST(request: Request) {
  try {
    let body;
    try {
      const rawText = await request.text();
      body = JSON.parse(rawText);
    } catch (e) {
      console.warn('[CAPA 0 VITAL] Paquete parcial recibido en /mt5_vital/account-state, descartado');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }

    if (body.account_equity === undefined && body.account_balance === undefined) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: account_equity or account_balance' },
        { status: 400 }
      );
    }

    // Inyección de latido vital
    ConnectionWatchdog.registerVitalPing();

    // [BUNKER MULTIBROKER] Detectar broker desde el payload o desde el global del broker-intel.
    // El EA no envía brokerName en account-state, pero SendBrokerIntelReport sí lo guarda
    // en __nexus_real_broker_name. Lo tomamos como puente.
    const brokerFromBody    = body.brokerName && typeof body.brokerName === 'string' ? body.brokerName.trim() : null;
    const brokerFromIntel   = (global as any).__nexus_real_broker_name as string | undefined;
    const brokerDetectado   = brokerFromBody || brokerFromIntel || null;

    if (brokerDetectado) {
      setActiveBroker(brokerDetectado);
    }

    const accountStatePayload = {
      account_equity:      body.account_equity,
      account_balance:     body.account_balance,
      account_margin:      body.account_margin,
      account_free_margin: body.account_free_margin,
      account_drawdown:    body.account_drawdown,
      daily_pnl:           body.daily_pnl,
      consecutive_losses:  body.consecutive_losses,
      consecutive_wins:    body.consecutive_wins,
      daily_trade_count:   body.daily_trade_count,
      session_state:       body.session_state,
      timestamp:           body.timestamp || Date.now(),
    };

    // ══════════════════════════════════════════════════════════════════════════
    // 🛡️ GUARDIÁN DE FLUJO DE DATOS — SNAPSHOT ESTRICTO
    // El account-state no tiene símbolo propio. El bloqueo se aplica si CUALQUIER
    // símbolo tiene la puerta cerrada, porque el equity es compartido en Capa 7.
    // ══════════════════════════════════════════════════════════════════════════
    if (GuardianDeFlujo.hayAlgunCerrojoActivo()) {
      return NextResponse.json({ success: true, blocked: true, reason: 'GUARDIAN_LOCKED_EQUITY_PROTECTED' });
    }

    // VITAL: Almacenar en RAM — síncrono puro
    AgenteVitalCapa7.updateAccountState(accountStatePayload);

    // [BUNKER MULTIBROKER] Persistir estado de cuenta en la carpeta del broker activo.
    // Fire-and-forget — no bloquea el hilo vital.
    setImmediate(async () => {
      try {
        const brokerActivo = getActiveBroker();
        const estadoDir    = path.join(DATA_DIR, 'brokers_admin', brokerActivo, 'estado_cuenta');
        await fs.promises.mkdir(estadoDir, { recursive: true });
        await fs.promises.writeFile(
          path.join(estadoDir, 'live_account_state.json'),
          JSON.stringify({ ...accountStatePayload, brokerName: brokerActivo }, null, 2),
          'utf-8'
        );
      } catch (diskErr: any) {
        console.warn(`[VITAL] No se pudo persistir estado por broker: ${diskErr?.message}`);
      }
    });

    // VITAL: Sincronizar capital con equity real del broker
    BackendCoreService.syncCapitalFromEquity(body.account_equity);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
