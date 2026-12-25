import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { ConnectionWatchdog } from '@/app/sistemas_autonomos/MonitorConexion/ConnectionWatchdog';

// ═══════════════════════════════════════════════════════════════════
// 🛡️ GESTIÓN DE RIESGO — SOBERANÍA AUTÓNOMA DEL BACKEND
// ═══════════════════════════════════════════════════════════════════
// La página web envía ?_page=1 en sus solicitudes GET (latido pasivo).
// El EA (QuantumExecutionEA.mq5) llama a /api/risk sin ese parámetro.
// El EA recibe SIEMPRE la configuración real guardada en BackendCoreService.
// El Master Switch y los mercados persisten hasta que el Usuario los cambie.
// ═══════════════════════════════════════════════════════════════════

const g = global as any;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isPageRequest = searchParams.has('_page');

    if (isPageRequest) {
      // Solicitud viene de la PÁGINA HUMANA — registrar latido de sesión activa (pasivo)
      g.__nexus_page_heartbeat = Date.now();
    }

    // EA y PÁGINA reciben la configuración real del sistema
    const masterSwitch = await BackendCoreService.getMasterSwitch();
    let riskConfig = await BackendCoreService.getRiskConfig();

    // SINCRONIZACIÓN VITAL: Mantener el Watchdog al día con el estado real del disco
    // Esto garantiza que tras cualquier hot-reload o reinicio, el Watchdog sepa el estado real
    ConnectionWatchdog.updateMasterSwitch(masterSwitch);

    // Si es el EA y el master switch está apagado, forzar a ocultar estilos
    // para que el EA deje de enviar datos y respete el apagado ("ea respetaba")
    if (!isPageRequest && !masterSwitch) {
      riskConfig = { ...riskConfig, allowedStyles: [] };
    }

    // Solo logear ocasionalmente para no hacer spam
    if (Math.random() < 0.1) {
      console.log(`[AUDIT] EA/Web consultó risk OK -> MasterSwitch: ${masterSwitch}, Capital: ${riskConfig?.capital}`);
    }

    return NextResponse.json({ success: true, masterSwitch, riskConfig });
  } catch (error: any) {
    console.error('[RISK] Error inesperado:', error);
    // Devolver estructura válida para que el EA no limpie sus arrays de símbolos
    return NextResponse.json({
      success: false,
      masterSwitch: false,
      riskConfig: { selectedMarkets: [], allowedStyles: [] },
      mode: 'THROTTLE',
    }, { status: 200 }); // EA limpia símbolos solo si el servidor está OK
  }
}

export async function POST(request: Request) {
  // ── ESCUDO ANTI-PAYLOAD TRUNCADO ─────────────────────────────────────────
  // Protege contra paquetes rotos durante recompilaciones de Next.js (hot-reload).
  // Sin este escudo, request.json() explota al nivel de Next.js → error 500 + compila /_error.
  let body: any;
  try {
    const rawText = await request.text();
    if (!rawText || rawText.trim() === '') {
      return NextResponse.json({ success: false, reason: 'EMPTY_PAYLOAD_REJECTED' }, { status: 400 });
    }
    body = JSON.parse(rawText);
  } catch (e) {
    return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
  }
  // ─────────────────────────────────────────────────────────────────────────

  try {
    // IMPORTANTE: Primero guardar la configuración de riesgo (mercados, estilos)
    // para que cuando se evalúe el masterSwitch, vea los mercados y no lo bloquee.
    if (body.riskConfig !== undefined) {
      await BackendCoreService.setRiskConfig(body.riskConfig);
    }
    
    if (body.masterSwitch !== undefined) {
      await BackendCoreService.setMasterSwitch(body.masterSwitch);
      ConnectionWatchdog.updateMasterSwitch(body.masterSwitch);
    }
    
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
