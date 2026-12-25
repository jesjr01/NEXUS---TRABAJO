// ============================================================================
// NQCL-7 — AGENTE META COMMANDER — OPERATIVO
// ============================================================================
// Emisor de directivas globales desde MetaOrchestrator hacia GlobalDirectiveStore.
// issueDirective(): Convierte OrchestratorDecision → MetaDirective y la persiste.
// getDirectiveHistory(): Historial rolling de directivas emitidas.
// PERSISTENCIA: meta_directives.json (rolling 200 entradas)
// ACTIVACIÓN: Fase 5 — OPERATIVO
// ============================================================================

import * as fs   from 'fs';
import * as path from 'path';
import { GlobalDirectiveStore, MetaDirective } from '../GlobalDirectiveStore';
import { OrchestratorDecision }                from '../MetaOrchestrator';

interface DirectiveEntry {
  market:        string;
  marketEnabled: boolean;
  styleOverride: string | null;
  lotMultiplier: number;
  reason:        string;
  decisionLevel: string;
  issuedAt:      number;
}

const LOG_PATH = path.join(
  process.cwd(), 'app', 'nexus_control', '07_meta_orchestrator', 'store', 'meta_directives.json'
);
const MAX_HISTORY = 200;

const g = global as any;
if (!g.__nqcl7_directive_history) g.__nqcl7_directive_history = [];
if (!g.__nqcl7_dir_loaded)        g.__nqcl7_dir_loaded = false;

export class AgenteMeta_Commander {

  // ── Cargar historial desde disco (una vez) ────────────────────────────────
  private static loadFromDisk(): void {
    if (g.__nqcl7_dir_loaded) return;
    g.__nqcl7_dir_loaded = true;
    try {
      if (fs.existsSync(LOG_PATH)) {
        const data = JSON.parse(fs.readFileSync(LOG_PATH, 'utf-8'));
        g.__nqcl7_directive_history = Array.isArray(data.history) ? data.history : [];
      }
    } catch { g.__nqcl7_directive_history = []; }
  }

  // ── OPERATIVO — Emitir directiva desde decisión del MetaOrchestrator ─────
  public static issueDirective(market: string, decision: OrchestratorDecision): void {
    AgenteMeta_Commander.loadFromDisk();

    const directive: MetaDirective = {
      market:        market.toUpperCase(),
      marketEnabled: decision.proceed,
      styleOverride: decision.styleOverride,
      lotMultiplier: Math.max(0, Math.min(1.5, decision.lotMultiplier)),
      reason:        `META:${decision.decisionLevel} — ${decision.reason}`,
      issuedAt:      Date.now(),
    };

    // Aplicar en GlobalDirectiveStore (en RAM)
    GlobalDirectiveStore.applyDirective(directive);

    // Agregar al log
    const entry: DirectiveEntry = {
      market:        directive.market,
      marketEnabled: directive.marketEnabled,
      styleOverride: directive.styleOverride,
      lotMultiplier: directive.lotMultiplier,
      reason:        directive.reason,
      decisionLevel: decision.decisionLevel,
      issuedAt:      directive.issuedAt,
    };

    const hist: DirectiveEntry[] = g.__nqcl7_directive_history;
    hist.push(entry);
    if (hist.length > MAX_HISTORY) hist.splice(0, hist.length - MAX_HISTORY);

    // Persistencia async
    setImmediate(() => {
      try {
        const dir = path.dirname(LOG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(LOG_PATH, JSON.stringify({
          activeDirectives: GlobalDirectiveStore.getFullState().markets,
          lastUpdated:      Date.now(),
          history:          hist,
        }, null, 2), 'utf-8');
      } catch { /* silencio — no crítico */ }
    });
  }

  // ── Historial de directivas por mercado ───────────────────────────────────
  public static getDirectiveHistory(market?: string, limit = 20): DirectiveEntry[] {
    AgenteMeta_Commander.loadFromDisk();
    const hist: DirectiveEntry[] = g.__nqcl7_directive_history;
    const filtered = market
      ? hist.filter(e => e.market === market.toUpperCase())
      : hist;
    return filtered.slice(-limit).reverse();
  }

  // ── Restaurar directiva DEFAULT para un mercado ───────────────────────────
  public static resetMarket(market: string): void {
    const def: MetaDirective = {
      market: market.toUpperCase(),
      marketEnabled: true,
      styleOverride: null,
      lotMultiplier: 1.0,
      reason:        'RESET_TO_DEFAULT',
      issuedAt:      Date.now(),
    };
    GlobalDirectiveStore.applyDirective(def);
    console.log(`[NQCL-7] Directiva de ${market} restaurada a DEFAULT`);
  }

  // ── Estado completo ───────────────────────────────────────────────────────
  public static getStatus() {
    AgenteMeta_Commander.loadFromDisk();
    return {
      activeDirectives:    GlobalDirectiveStore.getFullState(),
      directiveLogCount:   (g.__nqcl7_directive_history as DirectiveEntry[]).length,
    };
  }
}
