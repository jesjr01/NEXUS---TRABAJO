import { NextResponse } from 'next/server';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

/**
 * /api/mt5/account-state — Canal de Estado de Cuenta en Vivo
 * ════════════════════════════════════════════════════════════
 * POST → Recibe el estado de cuenta del EA cada 30 segundos.
 * Sin validación HMAC — igual que /api/mt5/market (canal de datos internos)
 * Solo acepta conexiones desde localhost (127.0.0.1) por diseño de red.
 */
export async function POST(request: Request) {
  try {
    let body;
    try {
      const rawText = await request.text();
      body = JSON.parse(rawText);
    } catch (e) {
      console.warn('[CAPA 0] Paquete parcial recibido en /account-state, descartado por seguridad (Timeout de Red)');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }

    // Validación mínima — al menos equity debe llegar
    if (body.account_equity === undefined && body.account_balance === undefined) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: account_equity or account_balance' },
        { status: 400 }
      );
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

    // Almacenar en RAM — síncrono, disponible de inmediato para el pipeline
    AgenteVitalCapa7.updateAccountState(accountStatePayload);

    // [C1] PERSISTENCIA EN DISCO — sobrevive reinicio de Node.js
    // Escrito en nexus_data/configuracion/last_account_state.json
    // En el próximo arranque, el motor no parte desde equity=0
    LocalStoreService.saveJSON('CONFIG', 'last_account_state', accountStatePayload);

    // [C0 → RIESGO] Sincronizar capital con equity real del broker
    // Solo actualiza riskConfig.capital — no toca selectedMarkets ni allowedStyles
    BackendCoreService.syncCapitalFromEquity(body.account_equity);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

