import fs from 'fs';
import path from 'path';
import { WorkerPoolManager } from '@/app/sistema_administracion/workers/WorkerPoolManager';
import { TelemetryEngine } from '@/app/nexus_control/05_telemetry/TelemetryEngine';
import { getNexusDataDir } from '@/app/lib/nexus-paths';

// ============================================================================
// NQCL-SAI — SISTEMA DE AUDITORÍA INTELIGENTE FORENSE (FASE 3)
// ============================================================================
// RESPONSABILIDAD:
//   Agente observador pasivo. Lee los tickets de cierre físicos que emite el
//   broker (realidad) y los cruza con el historial de TelemetryEngine (intención).
//   Genera un "Super-JSON" con la anatomía completa de cada trade, ideal
//   para dashboards analíticos o entrenamiento de modelos IA futuros.
//
// REGLAS ESTRICTAS:
//   ✗ NO interactúa con C6/C7/C8.
//   ✗ NO bloquea el event loop (I/O delegado al io_worker).
//   ✗ Si falla, no afecta al sistema de trading (Fail-Silent).
// ============================================================================

const DATA_DIR        = getNexusDataDir();
const BROKERS_DIR     = path.join(DATA_DIR, 'brokers_admin'); // [UNIVERSAL] Detecta cualquier broker
const SAI_OUTPUT_DIR  = path.join(DATA_DIR, 'sai_forense', 'super_jsons');
const PROCESSED_LOG   = path.join(DATA_DIR, 'sai_forense', 'processed_tickets.json');

export class AgenteFusion_SAI {
  private static isRunning = false;
  private static intervalRef: NodeJS.Timeout | null = null;

  public static start(intervalMs = 5 * 60 * 1000): void { // 5 minutos por defecto
    if (this.intervalRef) return;
    
    // Crear directorios si no existen
    if (!fs.existsSync(SAI_OUTPUT_DIR)) {
      fs.mkdirSync(SAI_OUTPUT_DIR, { recursive: true });
    }

    this.intervalRef = setInterval(() => {
      this.runAuditCycle().catch(err => console.error('[SAI] Error en ciclo:', err?.message));
    }, intervalMs);

    console.log('[SAI] ✅ Agente Forense iniciado (Job cada 5 min).');
    
    // Ejecutar un ciclo inicial
    setTimeout(() => this.runAuditCycle().catch(() => {}), 15000); // 15s después de arrancar
  }

  public static stop(): void {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = null;
      console.log('[SAI] 🛑 Agente Forense detenido.');
    }
  }

  // ── CICLO PRINCIPAL DE AUDITORÍA (UNIVERSAL — MULTI-BROKER) ────────────────
  public static async runAuditCycle(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      // [UNIVERSAL] Detectar todos los brokers conectados dinámicamente
      if (!fs.existsSync(BROKERS_DIR)) return;
      const brokerDirents = await fs.promises.readdir(BROKERS_DIR, { withFileTypes: true });
      const brokers = brokerDirents.filter(d => d.isDirectory()).map(d => d.name);
      if (brokers.length === 0) return;

      // Cargar registro global de tickets ya procesados (compartido entre brokers)
      let processed: Set<string>;
      try {
        const raw = await fs.promises.readFile(PROCESSED_LOG, 'utf-8');
        processed = new Set(JSON.parse(raw));
      } catch {
        processed = new Set();
      }

      let newProcessedCount = 0;

      // [UNIVERSAL] Iterar por cada broker detectado en disco
      for (const brokerName of brokers) {
        const ticketsDir    = path.join(BROKERS_DIR, brokerName, 'tickets_cierre');
        const aprobacionDir = path.join(BROKERS_DIR, brokerName, 'tickets_aprobacion');

        if (!fs.existsSync(ticketsDir)) continue; // Este broker no tiene tickets aún

        let files: string[];
        try {
          files = await fs.promises.readdir(ticketsDir);
        } catch { continue; }

        const ticketFiles = files.filter(f => f.endsWith('.json'));
        if (ticketFiles.length === 0) continue;

        for (const file of ticketFiles) {
          // Clave única incluye nombre del broker para evitar colisiones entre brokers
          const processedKey = `${brokerName}::${file}`;
          if (processed.has(processedKey)) continue;

          try {
            const filePath = path.join(ticketsDir, file);
            const rawTicket = await fs.promises.readFile(filePath, 'utf-8');
            const ticket = JSON.parse(rawTicket);

            await this._processTicket(ticket, aprobacionDir);

            processed.add(processedKey);
            newProcessedCount++;
          } catch (ticketErr: any) {
            console.warn(`[SAI][${brokerName}] Error procesando ticket ${file}:`, ticketErr?.message);
          }
        }
      }

      if (newProcessedCount > 0) {
        const processedArray = Array.from(processed);
        const recentProcessed = processedArray.slice(-1000);

        // Escritura directa síncrona — crítico para idempotencia
        try {
          fs.writeFileSync(PROCESSED_LOG, JSON.stringify(recentProcessed), 'utf-8');
        } catch {
          // fail-silent
        }

        console.log(`[SAI] 🔬 Ciclo forense multi-broker: ${newProcessedCount} nuevos Super-JSONs generados.`);
      }

    } finally {
      this.isRunning = false;
    }
  }

  // ── GENERACIÓN DEL SUPER-JSON ─────────────────────────────────────────────
  private static async _processTicket(ticket: any, aprobacionDir: string): Promise<void> {
    // [FIX v2.1-B] Campos reales del ticket de CIERRE: timeOpen/timeClose (no openTime/closeTime)
    const closeTime = ticket.timeClose || ticket.closeTime || ticket.timestamp || Date.now();
    const openTime  = ticket.timeOpen  || ticket.openTime  || (closeTime - 3600000);
    const tradeId   = ticket.tradeId   || ticket.ticketId  || `UNKNOWN-${closeTime}`;
    // Normalizar símbolo: BTCUSD# → BTCUSD, GOLD# → XAUUSD
    const symbol    = (ticket.symbol || 'UNKNOWN').replace('#', '').replace(/^GOLD$/, 'XAUUSD');

    // [FIX v2.1-A] Leer ticket de APROBACION para obtener 'action' y datos de intención
    // El ticket de CIERRE no tiene 'action' — solo el de APROBACION lo tiene
    // [UNIVERSAL] aprobacionDir es dinámico — corresponde al broker del ticket procesado
    let approvalTicket: any = null;
    try {
      if (fs.existsSync(aprobacionDir)) {
        const approvalFiles = fs.readdirSync(aprobacionDir);
        const approvalFile  = approvalFiles.find((f: string) => f.startsWith(tradeId));
        if (approvalFile) {
          approvalTicket = JSON.parse(fs.readFileSync(path.join(aprobacionDir, approvalFile), 'utf-8'));
        }
      }
    } catch { /* no bloquear — fail-silent */ }

    const action = approvalTicket?.action || 'UNKNOWN';

    // [FIX v2.1-C] Búsqueda de telemetría en 2 pasos:
    // Paso 1: Buscar por proximidad temporal (ventana 72h) SIN filtro de dirección
    // Paso 2: Validar si la dirección coincide (para forensics)
    const history = TelemetryEngine.getHistory(symbol, 2000);
    let matchedCycle: any = null;

    for (let i = history.length - 1; i >= 0; i--) {
      const cycle = history[i];
      // Ventana: desde 72h antes de la apertura hasta el momento de apertura
      if (cycle.timestamp <= openTime && cycle.timestamp >= openTime - 3600000 * 72) {
        matchedCycle = cycle; // El más reciente antes de la apertura
        break;
      }
    }

    // Validar coincidencia de dirección (forensics, no bloquea la fusión)
    const directionMatch = (matchedCycle && action !== 'UNKNOWN')
      ? matchedCycle.sfe?.direction === action
      : null;

    // [FIX v2.1-D] Super-JSON enriquecido con datos reales de ambos tickets

    // Calcular slippage: diferencia entre precio calculado por Nexus y precio real del broker
    const slippage_pips = (approvalTicket?.executionPrice && ticket.openPrice)
      ? Math.abs(ticket.openPrice - approvalTicket.executionPrice) * 10
      : null;

    // Inferir causa de cierre comparando closePrice con SL y TP del plan original
    const closed_by = (() => {
      const sl = approvalTicket?.stopLoss;
      const tp = approvalTicket?.takeProfit;
      const cp = ticket.closePrice;
      if (!sl || !tp || !cp) return 'UNKNOWN';
      const distSL = Math.abs(cp - sl);
      const distTP = Math.abs(cp - tp);
      if (distSL < distTP && distSL < 5) return 'SL';
      if (distTP < distSL && distTP < 5) return 'TP';
      return 'MANUAL';
    })();

    const pnl_neto = (ticket.profit || 0) + (ticket.commission || 0) + (ticket.swap || 0);
    const duration_min = Math.round((closeTime - openTime) / 60);

    // 2. Construir el Super-JSON v2.1
    const superJson = {
      auditId:       `SAI-${tradeId}-${Date.now()}`,
      schemaVersion: '2.1',
      // ── REALIDAD (lo que MT5 ejecutó) ────────────────────────────────────
      reality: {
        tradeId,
        symbol,
        action,
        openTime,
        closeTime,
        duration_min,
        openPrice:  ticket.openPrice  || 0,
        closePrice: ticket.closePrice || 0,
        profit:     ticket.profit     || 0,
        commission: ticket.commission || 0,
        swap:       ticket.swap       || 0,
        pnl_neto,
        lotSize:    ticket.lotSize    || 0,
        ticket_mt5: ticket.ticket     || null,
        broker:     ticket.brokerName || 'XM Global Limited',
      },
      // ── INTENCIÓN (lo que Nexus calculó) ─────────────────────────────────
      intention: approvalTicket ? {
        nexus_executionPrice: approvalTicket.executionPrice || null,
        nexus_stopLoss:       approvalTicket.stopLoss       || null,
        nexus_takeProfit:     approvalTicket.takeProfit     || null,
        nexus_riskAmount:     approvalTicket.riskAmount     || null,
        strategyId:           approvalTicket.strategyId     || null,
        slPips:               approvalTicket.slPips         || null,
        tpPips:               approvalTicket.tpPips         || null,
        // Del ciclo de telemetría más cercano:
        telemetryTimestamp:   matchedCycle?.timestamp         || null,
        sfeDirection:         matchedCycle?.sfe?.direction    || null,
        sfeProbability:       matchedCycle?.sfe?.probability  || null,
        dreRiskMode:          matchedCycle?.dre?.riskMode     || null,
        dreRrr:               matchedCycle?.dre?.rrr          || null,
        dreQualityScore:      matchedCycle?.dre?.quality_score || null,
        modelsFired:          Object.keys(matchedCycle?.modelConfidences || {}).length,
        modelConfidences:     matchedCycle?.modelConfidences  || {},
      } : null,
      // ── DIAGNÓSTICO FORENSE ───────────────────────────────────────────────
      forensics: {
        slippage_pips,
        closed_by,
        duration_min,
        prediction_accuracy: directionMatch === true  ? 'MATCH'
                           : directionMatch === false ? 'MISMATCH'
                           : matchedCycle             ? 'UNKNOWN_DIR'
                           :                            'ORPHAN',
        regime_at_open:   matchedCycle?.cae?.volatility_regime || null,
        latencyMs:        approvalTicket
                            ? (openTime - Math.floor(approvalTicket.timestamp))
                            : null,
        directionMatch,
        analyzedAt: Date.now(),
      }
    };

    // 3a. Guardar en super_jsons/ (lectura directa de dashboard)
    const outputPath = path.join(SAI_OUTPUT_DIR, `${symbol}_${closeTime}_${tradeId}.json`);
    await WorkerPoolManager.io({
      type: 'WRITE',
      filePath: outputPath,
      data: superJson
    }).catch(async () => {
      await fs.promises.mkdir(SAI_OUTPUT_DIR, { recursive: true });
      await fs.promises.writeFile(outputPath, JSON.stringify(superJson, null, 2), 'utf-8');
    });

    // 3b. [NUEVO] Guardar en historial_quantum/{STYLE}/ para que Analista y Reporte lean
    // Determinar estilo desde strategyId del ticket de aprobación
    const style = (() => {
      const sid = approvalTicket?.strategyId || '';
      if (sid.includes('SCALP')) return 'SCALPING';
      if (sid.includes('INTRA')) return 'INTRADAY';
      if (sid.includes('SWING')) return 'SWING';
      if (sid.includes('POS'))   return 'POSITION';
      return 'SCALPING';
    })();
    // Import dinámico para no crear dependencia circular
    const { SAIStore } = await import('@/app/sistemas_autonomos/sai/SAIStore');
    await SAIStore.writeSuperJson(symbol, closeTime, tradeId, style, superJson).catch(() => {});
  }
}
