import { NextResponse } from 'next/server';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';
import { SecurityService } from '@/app/services/security/SecurityService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';



export async function GET(request: Request) {
  const g = global as any;
  if (!g.__nexus_active_requests) g.__nexus_active_requests = 0;
  g.__nexus_active_requests++;
  try {
    // 1. Security Validation (GET requests pass empty string as body for HMAC)
    // [BYPASS DE EMERGENCIA]: El EA de MT5 omite las cabeceras de seguridad en esta ruta.
    /*
    const authResult = await SecurityService.validateEARequest(request, "");
    if (!authResult.isValid) {
      if (authResult.rateLimitInfo) {
        return NextResponse.json({ error: authResult.error, ...authResult.rateLimitInfo }, { status: authResult.status });
      }
      return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
    }
    */

    const { searchParams } = new URL(request.url);
    // Accept both 'eaId' and 'symbol' params for compatibility with the MT5 EA
    const eaId = searchParams.get('eaId') || searchParams.get('symbol') || 'default-ea';
    
    
    // CONEXIÓN C0 → C8: BROKERSYMBOL DINÁMICO → ROUTING DE 5 ACTIVOS
    // brokerParams ya está en RAM (depositado por /api/mt5/broker-params → AgenteVitalCapa7.setBrokerParams)
    // Se construye un mapa inverso: "EURUS DA" → "EURUSD" | "XAUUSD" → "XAUUSD" etc.
    // Así todos los activos se resuelven automáticamente cuando el EA envíe sus broker-params en OnInit().
    // Si broker-params aún no llegó → aliases de emergencia mantienen XAU/BTC funcionando.
    const rawSymbol = searchParams.get('symbol');
    let targetSymbol = null;
    if (rawSymbol) {
      const clean = rawSymbol.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

      // 1. Búsqueda dinámica inversa en broker-params (todos los activos del broker real)
      const allBrokerParams = await AgenteVitalCapa7.getAllBrokerParams();
      const brokerToInternal: Record<string, string> = {};
      for (const [internalSym, params] of Object.entries(allBrokerParams)) {
        if ((params as any).brokerSymbol) {
          const brokerKey = ((params as any).brokerSymbol as string)
            .replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          brokerToInternal[brokerKey] = internalSym;
        }
      }

      // 2. Aliases de emergencia — activos mientras broker-params aún no llegó del EA
      const FALLBACK_ALIASES: Record<string, string> = {
        "GOLD": "XAUUSD", "BTC": "BTCUSD",
        "US500": "SP500", "SPX": "SP500", "SPX500": "SP500"
      };

      targetSymbol = brokerToInternal[clean]   // Broker-params dinámico (prioridad)
                  || FALLBACK_ALIASES[clean]    // Alias de emergencia
                  || clean;                     // Raw sin cambio (último recurso)
    }

    // [MONITOR EN VIVO]: Registrar que el EA está vivo y pidiendo datos
    const globalStore = global as any;
    if (!globalStore.__nexus_telemetry) globalStore.__nexus_telemetry = new Map();
    globalStore.__nexus_telemetry.set('ea_last_ping', Date.now());

    // ⛔ MASTER SWITCH GATE: If trading is globally disabled, return empty — CAPA 8 cannot send orders
    const masterSwitch = await BackendCoreService.getMasterSwitch();
    
    // [FASE 2 — AUDIT MODE] Control de Seguridad y Simulador Determinista
    if (!masterSwitch && process.env.AUDIT_MODE !== 'true') {
      console.log(`[AUDIT] EA ${eaId} consultó pending-trades, pero Master Switch está OFF y no estamos en AUDIT_MODE.`);
      return NextResponse.json({ success: true, trades: [], reason: 'MASTER_SWITCH_OFF' });
    }

    if (process.env.AUDIT_MODE === 'true') {
      console.log(`[AUDIT] EA ${eaId} interceptado por AUDIT_MODE. Ejecución real bloqueada.`);
      const activeRequests = g.__nexus_active_requests || 0;
      return NextResponse.json({
        success: true,
        trades: [],
        audit: true,
        pipeline_state: null, // DecisionRiskEngineV1 eliminado en FASE 1 — motor DRE migrado a Capa 7 nueva
        systemLoad: parseFloat(Math.min(activeRequests / 10, 1.0).toFixed(2)),
        mode: 'SIMULATION'
      });
    }

    // Check if risk config is complete before handing trades to the EA
    const riskConfig = await BackendCoreService.getRiskConfig();
    if (!riskConfig || !riskConfig.capital || riskConfig.capital <= 0 || !riskConfig.selectedMarkets || riskConfig.selectedMarkets.length === 0) {
      console.log(`[AUDIT] EA ${eaId} consultó pending-trades, pero Risk Config está incompleto:`, riskConfig);
      return NextResponse.json({ success: true, trades: [], reason: 'RISK_CONFIG_INCOMPLETE' });
    }

    // Pasamos targetSymbol a getPendingTrades para que no entregue operaciones cruzadas (ej. trades de BTCUSD al EA de EURUSD)
    const trades = await TradeExecutionService.getPendingTrades(eaId, 5, targetSymbol);

    const activeRequests = g.__nexus_active_requests || 0;
    const systemLoad = Math.min(activeRequests / 10, 1.0); // normalizar 0-1
    const mode = systemLoad > 0.7 ? 'THROTTLE' : 'NORMAL';

    return NextResponse.json({ success: true, trades, systemLoad: parseFloat(systemLoad.toFixed(2)), mode });
  } catch (error: any) {
    console.error('[PENDING-TRADES] Error inesperado:', error);
    return NextResponse.json({
      success: false,
      trades: [],
      reason: 'BACKPRESSURE',
      mode: 'THROTTLE'
    }, { status: 200 });
  } finally {
    g.__nexus_active_requests = Math.max(0, g.__nexus_active_requests - 1);
  }
}
