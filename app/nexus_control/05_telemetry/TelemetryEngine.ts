// ============================================================================
// CAPA NQCL-5 — TELEMETRY ENGINE
// ============================================================================
// Motor central de captura y persistencia del historial del pipeline.
// Recibe PipelineTelemetry en cada ciclo (fire-and-forget).
// Rolling window 10.000 ciclos en RAM. Persistencia en disco cada 100 ciclos.
//
// ACTIVACIÓN: Fase 1 — OPERATIVO
// ============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES PÚBLICAS
// ─────────────────────────────────────────────────────────────────────────────

export interface TelemetryCycle {
  cycleId:   string;
  market:    string;
  style:     string;
  timestamp: number;
  latency:   number;

  cae: {
    volatility_z:      number;
    volatility_regime: string;
    market_regime:     string;
    noise_factor:      number;
    hurst_exponent:    number;
    adaptive_factor:   number;
  };

  sfe: {
    signal:      string;
    probability: number;
    strength:    number;
    epsilon:     number;
    uncertainty: number;
  };

  dre: {
    should_trade:    boolean;
    quality_score:   number;
    lot_size:        number;
    reason:          string;
    risk_score:      number;
    final_confidence:number;
    stop_loss:       number;
    take_profit:     number;
    rrr:             number;
  };

  // Confianza individual de cada modelo C2+C3 (hasta 25 IDs)
  modelConfidences: Record<string, number>;

  // Resumen C4 multi-temporal para WFO
  multiTemporalSummary: {
    mayorTrend:      string;
    mayorStrength:   number;
    menorAlignment:  number;
    opSignal:        string;
    failureProb:     number;
    exhaustionRisk:  number;
  };
}

export interface TelemetryHistory {
  version:       string;
  cycles:        TelemetryCycle[];
  maxCycles:     number;
  totalRecorded: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL STORE — Sobrevive hot-reloads de Next.js
// ─────────────────────────────────────────────────────────────────────────────
const g = global as any;
if (!g.__nqcl_telemetry_history)   g.__nqcl_telemetry_history   = [];
if (!g.__nqcl_telemetry_total)     g.__nqcl_telemetry_total     = 0;
if (!g.__nqcl_telemetry_persist_n) g.__nqcl_telemetry_persist_n = 0;

// ─────────────────────────────────────────────────────────────────────────────
// MOTOR PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export class TelemetryEngine {
  private static readonly MAX_CYCLES       = 10000;
  private static readonly PERSIST_INTERVAL = 100;   // escribir a disco cada N ciclos

  // ── OPERATIVO — Captura completa de un ciclo del pipeline ─────────────────
  public static record(
    market:    string,
    style:     string,
    telemetry: any   // PipelineTelemetry
  ): void {
    try {
      if (!telemetry) return;

      const { cae, modelPredictions, sfe, dre, latency } = telemetry;

      // ── Extraer confianzas individuales de todos los modelos ──────────────
      const modelConfidences: Record<string, number> = {};
      if (modelPredictions && typeof modelPredictions === 'object') {
        for (const [id, pred] of Object.entries(modelPredictions as Record<string, any>)) {
          modelConfidences[id] = typeof pred?.confidence === 'number' ? pred.confidence : 0;
        }
      }

      // ── Construir ciclo completo ──────────────────────────────────────────
      const cycle: TelemetryCycle = {
        cycleId:   `${market}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        market:    market ?? 'UNKNOWN',
        style:     style  ?? 'UNKNOWN',
        timestamp: Date.now(),
        latency:   typeof latency === 'number' ? latency : 0,

        cae: {
          volatility_z:      cae?.volatility_z       ?? 0,
          volatility_regime: cae?.volatility_regime   ?? 'NORMAL',
          market_regime:     cae?.market_regime        ?? 'RANGING',
          noise_factor:      cae?.noise_factor         ?? 0.5,
          hurst_exponent:    cae?.hurst_exponent       ?? 0.5,
          adaptive_factor:   cae?.adaptive_factor      ?? 1.0,
        },

        sfe: {
          signal:      sfe?.signal       ?? 'NONE',
          probability: sfe?.probability  ?? 0,
          strength:    sfe?.strength     ?? 0,
          epsilon:     sfe?.epsilon      ?? 0,
          uncertainty: sfe?.uncertainty  ?? 1,
        },

        dre: {
          should_trade:     dre?.should_trade     ?? false,
          quality_score:    dre?.quality_score    ?? 0,
          lot_size:         dre?.lot_size         ?? 0,
          reason:           dre?.reason           ?? 'NO_REASON',
          risk_score:       dre?.risk_score       ?? 0,
          final_confidence: dre?.final_confidence ?? 0,
          stop_loss:        dre?.stop_loss        ?? 0,
          take_profit:      dre?.take_profit      ?? 0,
          rrr: (dre?.stop_loss && dre?.take_profit && dre?.stop_loss > 0)
            ? Math.abs((dre.take_profit - dre.stop_loss) / dre.stop_loss)
            : 0,
        },

        modelConfidences,

        multiTemporalSummary: {
          mayorTrend:     (telemetry as any)?.multiTemporalContext?.mayor?.mayor_trend_direction   ?? 'NEUTRAL',
          mayorStrength:  (telemetry as any)?.multiTemporalContext?.mayor?.mayor_trend_strength    ?? 0,
          menorAlignment: (telemetry as any)?.multiTemporalContext?.menor?.menor_alignment_score   ?? 0,
          opSignal:       (telemetry as any)?.multiTemporalContext?.operacion?.op_signal            ?? 'NONE',
          failureProb:    (telemetry as any)?.multiTemporalContext?.operacion?.failure_probability  ?? 0,
          exhaustionRisk: (telemetry as any)?.multiTemporalContext?.mayor?.macro_exhaustion_risk    ?? 0,
        },
      };

      // ── Rolling window — eliminar más antiguo si lleno ────────────────────
      const history: TelemetryCycle[] = g.__nqcl_telemetry_history;
      if (history.length >= TelemetryEngine.MAX_CYCLES) {
        history.shift();
      }
      history.push(cycle);
      g.__nqcl_telemetry_total++;
      g.__nqcl_telemetry_persist_n++;

      // ── Persistir en disco cada 100 ciclos (no en cada ciclo) ─────────────
      if (g.__nqcl_telemetry_persist_n >= TelemetryEngine.PERSIST_INTERVAL) {
        g.__nqcl_telemetry_persist_n = 0;
        TelemetryEngine._persistToDisk().catch(() => {});  // fire-and-forget
      }

    } catch {
      // NUNCA propagar errores al pipeline — silencio total
    }
  }

  // ── Lectura de historial ──────────────────────────────────────────────────
  public static getHistory(market?: string, limit = 500): TelemetryCycle[] {
    const history: TelemetryCycle[] = g.__nqcl_telemetry_history;
    const filtered = market
      ? history.filter(c => c.market === market)
      : history;
    return filtered.slice(-Math.min(limit, TelemetryEngine.MAX_CYCLES));
  }

  public static getLastCycle(market: string): TelemetryCycle | null {
    const history: TelemetryCycle[] = g.__nqcl_telemetry_history;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].market === market) return history[i];
    }
    return null;
  }

  public static getTotalRecorded(): number {
    return g.__nqcl_telemetry_total ?? 0;
  }

  public static isActive(): boolean {
    return (g.__nqcl_telemetry_total ?? 0) > 0;
  }

  // ── Estadísticas rápidas por mercado ──────────────────────────────────────
  public static getStats(market: string, limit = 100): {
    count: number;
    avgProbability: number;
    avgQualityScore: number;
    approvalRate: number;
    avgLatency: number;
  } {
    const cycles = TelemetryEngine.getHistory(market, limit);
    if (cycles.length === 0) {
      return { count: 0, avgProbability: 0, avgQualityScore: 0, approvalRate: 0, avgLatency: 0 };
    }
    const count          = cycles.length;
    const avgProbability = cycles.reduce((s, c) => s + c.sfe.probability, 0) / count;
    const avgQualityScore= cycles.reduce((s, c) => s + c.dre.quality_score, 0) / count;
    const approvalRate   = cycles.filter(c => c.dre.should_trade).length / count;
    const avgLatency     = cycles.reduce((s, c) => s + c.latency, 0) / count;
    return { count, avgProbability, avgQualityScore, approvalRate, avgLatency };
  }

  // ── Persistencia en disco (asíncrona, no bloquea) ─────────────────────────
  private static async _persistToDisk(): Promise<void> {
    try {
      const { LocalStoreService } = await import(
        '@/app/sistema_administracion/almacen_local/LocalStoreService'
      );
      const history = TelemetryEngine.getHistory(undefined, 1000); // últimos 1000
      LocalStoreService.saveJSON('MARKET', 'nqcl_telemetry_snapshot', {
        version:       '1.0.0',
        savedAt:       Date.now(),
        totalRecorded: g.__nqcl_telemetry_total,
        cycles:        history,
      });
    } catch {
      // Fallo silencioso — disco no crítico
    }
  }
}
