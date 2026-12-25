// ============================================================================
// NQCL-7 — GLOBAL DIRECTIVE STORE
// ============================================================================
// Almacén de directivas globales activas por mercado.
// TradingPipeline las lee ANTES del selector de C5.
// Vacío por defecto = todo permitido (sin interferencia en Fase 0).
//
// PUNTO DE LECTURA: TradingPipeline.ts (antes de selección de C5) — Fase 5
// PUNTO DE ESCRITURA: AgenteMeta_Commander
// ============================================================================

export interface MetaDirective {
  market:        string;
  marketEnabled: boolean;      // false = bloquear este mercado
  styleOverride: string | null; // null = sin override de estilo
  lotMultiplier: number;       // 1.0 = sin cambio, 0.5 = reducir 50%
  reason:        string;
  issuedAt:      number;
}

export interface GlobalState {
  version:       string;
  lastUpdated:   number | null;
  globalEnabled: boolean;
  markets:       Record<string, Omit<MetaDirective, 'market' | 'issuedAt'>>;
}

const DEFAULT_STATE: GlobalState = {
  version:       '1.0.0',
  lastUpdated:   null,
  globalEnabled: true,
  markets: {
    XAUUSD: { marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT' },
    EURUSD: { marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT' },
    BTCUSD: { marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT' },
    GBPUSD: { marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT' },
    SP500:  { marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT' },
  },
};

export class GlobalDirectiveStore {
  private static state: GlobalState = JSON.parse(JSON.stringify(DEFAULT_STATE));

  // ── Lectura por mercado (TradingPipeline la llama en Fase 5) ─────────────
  public static getDirective(market: string): MetaDirective {
    const entry = GlobalDirectiveStore.state.markets[market.toUpperCase()];
    if (!entry) {
      // Mercado no registrado → permitir por seguridad
      return { market, marketEnabled: true, styleOverride: null, lotMultiplier: 1.0, reason: 'DEFAULT', issuedAt: Date.now() };
    }
    return { market, ...entry, issuedAt: GlobalDirectiveStore.state.lastUpdated ?? Date.now() };
  }

  // ── ¿Está el mercado habilitado? ─────────────────────────────────────────
  public static isMarketEnabled(market: string): boolean {
    if (!GlobalDirectiveStore.state.globalEnabled) return false;
    return GlobalDirectiveStore.getDirective(market).marketEnabled;
  }

  // ── Escritura de directiva (AgenteMeta_Commander) ─────────────────────────
  public static applyDirective(directive: MetaDirective): void {
    const mkt = directive.market.toUpperCase();
    GlobalDirectiveStore.state.markets[mkt] = {
      marketEnabled: directive.marketEnabled,
      styleOverride: directive.styleOverride,
      lotMultiplier: Math.max(0, Math.min(1.5, directive.lotMultiplier)), // límite: 0–1.5
      reason:        directive.reason,
    };
    GlobalDirectiveStore.state.lastUpdated = Date.now();
    console.log(`[NQCL-7] Directiva aplicada: ${mkt} | enabled=${directive.marketEnabled} | lot×${directive.lotMultiplier}`);
  }

  // ── Reset completo ────────────────────────────────────────────────────────
  public static reset(): void {
    GlobalDirectiveStore.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    console.log('[NQCL-7] GlobalDirectiveStore reset a estado por defecto');
  }

  public static getFullState(): GlobalState {
    return GlobalDirectiveStore.state;
  }
}
