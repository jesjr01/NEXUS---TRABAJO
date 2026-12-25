import { AgenteFusion_SAI }     from '@/app/nexus_control/sai_forense/AgenteFusion_SAI';
import { AgenteEspejo_Profundo } from './AgenteEspejo_Profundo';
import { AgenteAnalista_SAI }    from './AgenteAnalista_SAI';
import { AgenteReporte_SAI }     from './AgenteReporte_SAI';
import { ensureSAIDirectories }  from './SAIStore';

// ============================================================================
// SAI SCHEDULER — Orquestador central del Escuadrón SAI
// ============================================================================
// Arranca una sola vez (guard singleton global) y coordina los 4 agentes:
//   - AgenteEspejo_Profundo → cada 2min (captura ADN en apertura)
//   - AgenteFusion_SAI      → cada 5min (fusiona cierre + aprobacion + telemetria)
//   - AgenteAnalista_SAI    → cada 30min (calcula matrices de rendimiento)
//   - AgenteReporte_SAI     → cada 6h   (genera reportes de diagnostico)
//
// HOOK en status/route.ts:
//   if (!g.__sai_v2_started) { g.__sai_v2_started = true; SAIScheduler.start(); }
// ============================================================================

const g = global as any;

export class SAIScheduler {

  public static start(): void {
    if (g.__sai_v2_started) {
      console.log('[SAI-SCHEDULER] Ya activo — omitiendo doble inicio.');
      return;
    }
    g.__sai_v2_started = true;

    // Garantizar que todos los directorios del territorio soberano existen
    try { ensureSAIDirectories(); } catch { /* no bloquear arranque */ }

    // ── Ciclo inicial diferido 15s (dar tiempo al servidor para arrancar) ──
    setTimeout(() => {
      AgenteEspejo_Profundo.scan().catch(() => {});
      AgenteFusion_SAI.runAuditCycle().catch(() => {});
    }, 15_000);

    // ── Ciclo inicial de análisis y reporte a los 60s ─────────────────────
    setTimeout(() => {
      AgenteAnalista_SAI.compute().catch(() => {});
    }, 60_000);

    setTimeout(() => {
      AgenteReporte_SAI.generate().catch(() => {});
    }, 90_000);

    // ── Ciclos periódicos ─────────────────────────────────────────────────
    const espejo   = setInterval(() => AgenteEspejo_Profundo.scan().catch(() => {}),       2 * 60_000);
    const fusion   = setInterval(() => AgenteFusion_SAI.runAuditCycle().catch(() => {}),   5 * 60_000);
    const analista = setInterval(() => AgenteAnalista_SAI.compute().catch(() => {}),      30 * 60_000);
    const reporte  = setInterval(() => AgenteReporte_SAI.generate().catch(() => {}),   6 * 60 * 60_000);

    // Evitar que los intervalos bloqueen el proceso en shutdown
    [espejo, fusion, analista, reporte].forEach(iv => { if (iv?.unref) iv.unref(); });

    g.__sai_intervals = { espejo, fusion, analista, reporte };

    console.log('[SAI-SCHEDULER] ✅ Escuadrón SAI v2 activo — 4 agentes iniciados.');
    console.log('[SAI-SCHEDULER]    🪞 Espejo: cada 2min | 🔬 Fusión: cada 5min | 📊 Analista: cada 30min | 📋 Reporte: cada 6h');
  }

  public static stop(): void {
    if (!g.__sai_intervals) return;
    Object.values(g.__sai_intervals).forEach((iv: any) => clearInterval(iv));
    g.__sai_v2_started = false;
    g.__sai_intervals  = null;
    console.log('[SAI-SCHEDULER] 🛑 Escuadrón SAI detenido.');
  }

  public static getStatus(): object {
    return {
      active:    !!g.__sai_v2_started,
      intervals: g.__sai_intervals ? Object.keys(g.__sai_intervals) : [],
    };
  }
}
