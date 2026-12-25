import fs from 'fs';
import path from 'path';
import { TelemetryEngine } from '@/app/nexus_control/05_telemetry/TelemetryEngine';
import { SAIStore, ensureSAIDirectories } from './SAIStore';
import { getActiveBroker } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';
import { nexusPath } from '@/app/lib/nexus-paths';

// ============================================================================
// AGENTE ESPEJO PROFUNDO — Captura ADN completo en apertura de trade
// ============================================================================
// TRIGGER: Polling cada 2 minutos buscando tickets_aprobacion/ nuevos
// MODO:    Observer puro — lee disco, escribe senales_vivas/
// REGLA:   Nunca toca C0-C8. Fail-silent absoluto.
// ============================================================================

// APROBACION_DIR: se resuelve dinámicamente en cada scan() usando el broker activo
const SEEN_LOG = nexusPath('sai_forense', 'espejo_seen.json');

export class AgenteEspejo_Profundo {
  private static isRunning = false;

  public static async scan(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      ensureSAIDirectories();
      // [BUNKER MULTIBROKER] Resuelve la carpeta del broker activo dinámicamente
      const APROBACION_DIR = nexusPath('brokers_admin', getActiveBroker(), 'tickets_aprobacion');
      if (!fs.existsSync(APROBACION_DIR)) return;

      // Cargar tickets ya vistos
      let seen: Set<string>;
      try {
        const raw = fs.readFileSync(SEEN_LOG, 'utf-8').trim();
        seen = new Set(JSON.parse(raw));
      } catch { seen = new Set(); }

      const files = fs.readdirSync(APROBACION_DIR).filter(f => f.endsWith('.json'));
      let newCount = 0;

      for (const file of files) {
        if (seen.has(file)) continue;
        try {
          const ticket = JSON.parse(fs.readFileSync(path.join(APROBACION_DIR, file), 'utf-8'));
          const tradeId = ticket.tradeId || ticket.ticketId;
          if (!tradeId) continue;

          // Verificar si ya está cerrado (no capturar ADN de trades ya cerrados)
          const yaExiste = SAIStore.readSenalViva(tradeId);
          if (yaExiste) { seen.add(file); continue; }

          // Normalizar símbolo
          const symbol = (ticket.symbol || 'UNKNOWN').replace('#', '').replace(/^GOLD$/, 'XAUUSD');

          // Capturar el TelemetryCycle más reciente de este mercado
          const history = TelemetryEngine.getHistory(symbol, 10);
          const latestCycle = history.length > 0 ? history[history.length - 1] : null;

          // Construir ADN completo de la señal en apertura
          const adn = {
            tradeId,
            timestamp_apertura: ticket.timestamp || Date.now() / 1000,
            capturedAt:         Date.now(),
            intencion_nexus: {
              strategyId:      ticket.strategyId     || null,
              symbol:          ticket.symbol         || null,
              action:          ticket.action         || null,
              executionPrice:  ticket.executionPrice || null,
              stopLoss:        ticket.stopLoss       || null,
              takeProfit:      ticket.takeProfit      || null,
              slPips:          ticket.slPips         || null,
              tpPips:          ticket.tpPips         || null,
              riskAmount:      ticket.riskAmount     || null,
              mt5Ticket:       ticket.mt5Ticket      || null,
            },
            adn_pipeline: latestCycle ? {
              volatility_regime:    latestCycle.cae?.volatility_regime    || null,
              market_regime:        latestCycle.cae?.market_regime        || null,
              volatility_z:         latestCycle.cae?.volatility_z         || null,
              sfe_direction:        (latestCycle.sfe as any)?.direction    || null,
              sfe_probability:      latestCycle.sfe?.probability          || null,
              sfe_strength:         latestCycle.sfe?.strength             || null,
              dre_quality_score:    latestCycle.dre?.quality_score        || null,
              dre_lot_size:         latestCycle.dre?.lot_size             || null,
              dre_rrr:              latestCycle.dre?.rrr                  || null,
              modelConfidences:     latestCycle.modelConfidences          || {},
              multiTemporalSummary: latestCycle.multiTemporalSummary      || null,
              cycleTimestamp:       latestCycle.timestamp                 || null,
            } : null,
          };

          await SAIStore.writeSenalViva(tradeId, adn);
          seen.add(file);
          newCount++;
        } catch { /* fail-silent por ticket */ }
      }

      // Guardar registro actualizado
      const arr = Array.from(seen).slice(-2000);
      fs.writeFileSync(SEEN_LOG, JSON.stringify(arr), 'utf-8');

      if (newCount > 0) {
        console.log(`[SAI-ESPEJO] 🪞 ${newCount} nuevas señales vivas capturadas con ADN completo.`);
      }
    } finally {
      this.isRunning = false;
    }
  }
}
