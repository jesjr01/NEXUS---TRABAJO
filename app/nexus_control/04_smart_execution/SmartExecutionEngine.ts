// ============================================================================
// NQCL-4 — SMART EXECUTION ENGINE — OPERATIVO
// ============================================================================
// Orquestador de calidad de ejecución: 4 pasos antes de enviar orden a MT5.
// PASO 1: SpreadGuard   → spread actual vs umbral por sesión
// PASO 2: SessionGuard  → horario de mercado activo
// PASO 3: SlippageController → precio esperado vs actual
// PASO 4: TWAPEngine    → ¿fragmentar orden grande?
//
// REGLA INMUTABLE: NUNCA modifica action / SL / TP / direction / confidence
// PUNTO DE INYECCIÓN: TradeExecutionService.submitTrade() — ANTES del Notario
// ACTIVACIÓN: Fase 4 — OPERATIVO
// ============================================================================

import { SpreadGuard }        from './SpreadGuard';
import { SessionGuard }       from './SessionGuard';
import { SlippageController } from './SlippageController';
import { TWAPEngine, TWAPPlan, TWAP_THRESHOLD } from './TWAPEngine';

export interface ExecutionSnapshot {
  symbol:          string;
  spreadOk:        boolean;
  spreadRatio:     number;
  isSpreadAnomaly: boolean;
  sessionOpen:     boolean;
  sessionName:     string;
  slippageOk:      boolean;
  slippage:        number;
  executionMode:   'DIRECT' | 'TWAP' | 'WAIT' | 'BLOCKED';
  twapPlanId:      string | null;
  reason:          string;
  checkedAt:       number;
}

export interface ExecutionDecision {
  proceed:       boolean;
  mode:          'DIRECT' | 'TWAP' | 'WAIT' | 'BLOCKED';
  signal:        any;
  reason:        string;
  snapshot:      ExecutionSnapshot;
  twapPlan?:     TWAPPlan;      // presente solo cuando mode='TWAP'
}

// Contadores en RAM para métricas del AgenteExecution_Monitor
const g = global as any;
if (!g.__nqcl4_counters) {
  g.__nqcl4_counters = {
    direct: 0, twap: 0, wait: 0,
    blockedSpread: 0, blockedSession: 0, blockedSlippage: 0, total: 0,
  };
}

export class SmartExecutionEngine {

  // ── PROCESO PRINCIPAL — 4 pasos ──────────────────────────────────────────
  public static process(signal: any, activePair: string): ExecutionDecision {
    const sym = activePair.toUpperCase();
    g.__nqcl4_counters.total++;

    // ── PASO 1: SpreadGuard ───────────────────────────────────────────────
    const spreadResult = SpreadGuard.check(sym);

    if (!spreadResult.spreadOk && spreadResult.spreadRatio > 1.5) {
      // Spread muy excesivo (>150% del límite) → BLOCKED directo
      g.__nqcl4_counters.blockedSpread++;
      return SmartExecutionEngine._decision('BLOCKED', signal, spreadResult.symbol,
        `SPREAD_CRITICO: ${spreadResult.currentSpread.toFixed(5)} (límite ${spreadResult.effectiveMax.toFixed(5)}, ratio ${spreadResult.spreadRatio.toFixed(2)}×)`,
        { spreadOk: false, spreadRatio: spreadResult.spreadRatio, isSpreadAnomaly: spreadResult.isAnomaly,
          sessionOpen: true, sessionName: 'UNKNOWN', slippageOk: true, slippage: 0, twapPlanId: null });
    }

    if (!spreadResult.spreadOk || spreadResult.isAnomaly) {
      // Spread ligeramente alto o anómalo → WAIT
      g.__nqcl4_counters.wait++;
      return SmartExecutionEngine._decision('WAIT', signal, sym,
        `SPREAD_ELEVADO: ${spreadResult.currentSpread.toFixed(5)} (sesión ${spreadResult.sessionName} | anomalía=${spreadResult.isAnomaly})`,
        { spreadOk: false, spreadRatio: spreadResult.spreadRatio, isSpreadAnomaly: spreadResult.isAnomaly,
          sessionOpen: true, sessionName: spreadResult.sessionName, slippageOk: true, slippage: 0, twapPlanId: null });
    }

    // ── PASO 2: SessionGuard ──────────────────────────────────────────────
    const sessionResult = SessionGuard.check(sym);

    if (!sessionResult.isOpen) {
      g.__nqcl4_counters.blockedSession++;
      const nextMin = sessionResult.nextOpenMs ? Math.round(sessionResult.nextOpenMs / 60000) : null;
      return SmartExecutionEngine._decision('BLOCKED', signal, sym,
        `SESSION_CERRADA: ${sym} — ${sessionResult.reason}${nextMin ? ` (abre en ~${nextMin}min)` : ''}`,
        { spreadOk: true, spreadRatio: spreadResult.spreadRatio, isSpreadAnomaly: false,
          sessionOpen: false, sessionName: 'CLOSED', slippageOk: true, slippage: 0, twapPlanId: null });
    }

    // ── PASO 3: SlippageController ────────────────────────────────────────
    const entryPrice = signal.entry_price ?? signal.price ?? signal.expectedPrice ?? 0;
    const direction  = (signal.action ?? signal.direction ?? 'UNKNOWN') as 'BUY' | 'SELL' | 'UNKNOWN';
    const slipCheck  = entryPrice > 0
      ? SlippageController.checkFromRAM(sym, entryPrice, direction === 'BUY' ? 'BUY' : 'SELL')
      : { slippageOk: true, slippage: 0 } as any;

    if (!slipCheck.slippageOk) {
      g.__nqcl4_counters.blockedSlippage++;
      return SmartExecutionEngine._decision('WAIT', signal, sym,
        `SLIPPAGE_EXCESIVO: ${slipCheck.slippage.toFixed(5)} > máx ${slipCheck.maxAllowed.toFixed(5)} (${direction})`,
        { spreadOk: true, spreadRatio: spreadResult.spreadRatio, isSpreadAnomaly: false,
          sessionOpen: true, sessionName: sessionResult.sessionName,
          slippageOk: false, slippage: slipCheck.slippage, twapPlanId: null });
    }

    // ── PASO 4: ¿TWAP o DIRECT? ──────────────────────────────────────────
    const lots        = signal.lot_size ?? signal.riskAmount ?? signal.lots ?? 0;
    const useTWAP     = TWAPEngine.shouldUseTWAP(sym, lots);

    if (useTWAP && lots > 0) {
      const plan = TWAPEngine.buildStandardPlan(sym, lots);
      g.__nqcl4_counters.twap++;
      return {
        proceed:  true,
        mode:     'TWAP',
        signal:   { ...signal, lot_size: plan.slices[0]?.lots ?? lots }, // primer slice
        reason:   `TWAP: ${lots} lotes → ${plan.slices.length} slices × ${plan.config.intervalMs/1000}s (umbral: ${TWAP_THRESHOLD[sym]})`,
        snapshot: {
          symbol: sym, spreadOk: true, spreadRatio: spreadResult.spreadRatio,
          isSpreadAnomaly: false, sessionOpen: true, sessionName: sessionResult.sessionName,
          slippageOk: true, slippage: slipCheck.slippage ?? 0,
          executionMode: 'TWAP', twapPlanId: plan.planId, reason: '', checkedAt: Date.now(),
        },
        twapPlan: plan,
      };
    }

    // ── DIRECT — todas las condiciones OK ────────────────────────────────
    g.__nqcl4_counters.direct++;
    return SmartExecutionEngine._decision('DIRECT', signal, sym,
      `DIRECT: spread=${spreadResult.spreadRatio.toFixed(2)}× | sesión=${sessionResult.sessionName} | slippage=${(slipCheck.slippage ?? 0).toFixed(5)}`,
      { spreadOk: true, spreadRatio: spreadResult.spreadRatio, isSpreadAnomaly: false,
        sessionOpen: true, sessionName: sessionResult.sessionName,
        slippageOk: true, slippage: slipCheck.slippage ?? 0, twapPlanId: null });
  }

  // ── Helper de construcción de decisión ───────────────────────────────────
  private static _decision(
    mode: 'DIRECT' | 'TWAP' | 'WAIT' | 'BLOCKED',
    signal: any, symbol: string, reason: string,
    partial: Omit<ExecutionSnapshot, 'symbol' | 'executionMode' | 'reason' | 'checkedAt'>
  ): ExecutionDecision {
    return {
      proceed:  mode === 'DIRECT',
      mode,
      signal,
      reason,
      snapshot: { symbol, executionMode: mode, reason, checkedAt: Date.now(), ...partial },
    };
  }

  // ── Verificación rápida ───────────────────────────────────────────────────
  public static isMarketExecutable(symbol: string): boolean {
    const spread  = SpreadGuard.check(symbol);
    const session = SessionGuard.check(symbol);
    return spread.spreadOk && !spread.isAnomaly && session.isOpen;
  }

  // ── Contadores para métricas ──────────────────────────────────────────────
  public static getCounters() {
    return { ...g.__nqcl4_counters };
  }
}
