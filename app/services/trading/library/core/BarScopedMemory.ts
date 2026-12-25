/**
 * BarScopedMemory — Memoria RAM aislada por contexto para Capa 4
 *
 * Helper unificado que cualquier clúster con estado interno usa para:
 *   1. Aislar memoria por symbol + timeframe (clave compuesta)
 *   2. Deduplicar barras (misma barra procesada dos veces no duplica datos)
 *   3. Reset explícito de sesión (fin de semana, gap, replay)
 *
 * Uso:
 *   const store = new BarScopedMemoryStore<{ bandWidths: number[] }>(
 *     () => ({ bandWidths: [] }),
 *   );
 *
 *   function miCluster(predictions, ctx: BarScopedContext) {
 *     if (!validateBarContext(ctx)) return null;
 *     const acc = store.access(ctx);
 *     if (!acc) return null;
 *     const { value: mem, isNewBar, barTs } = acc;
 *
 *     if (isNewBar) { mem.bandWidths.push(...); }
 *     // ... cálculos usando mem.bandWidths ...
 *     if (isNewBar) store.commit(ctx, barTs);
 *     return resultado;
 *   }
 *
 * Consistente con el patrón de TacticalStructureCluster (context injection).
 * Versión: 1.0.0
 */

// ─── INTERFAZ DE CONTEXTO ───────────────────────────────────────────────────

export interface BarScopedContext {
    symbol: string;
    timeframe: string;
    barTimestamp: string | number;
    candleClosed: boolean;
}

// ─── NORMALIZACIÓN DE TIMESTAMP ─────────────────────────────────────────────

/**
 * Convierte timestamp (segundos, milisegundos o string ISO) a milisegundos.
 * Devuelve null si el valor no es válido.
 */
export function normalizeBarTimestamp(value: string | number): number | null {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        // Timestamps en segundos (< 1 billón) → convertir a ms
        return value < 1_000_000_000_000 ? value * 1000 : value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

// ─── VALIDACIÓN DE CONTEXTO ─────────────────────────────────────────────────

/**
 * Valida que el contexto sea completo y usable.
 * Rechaza: ctx nulo, candleClosed !== true, symbol/timeframe vacíos,
 * barTimestamp no normalizable.
 */
export function validateBarContext(ctx: BarScopedContext | null | undefined): ctx is BarScopedContext {
    if (!ctx) return false;
    if (ctx.candleClosed !== true) return false;
    if (typeof ctx.symbol !== 'string' || ctx.symbol.trim().length === 0) return false;
    if (typeof ctx.timeframe !== 'string' || ctx.timeframe.trim().length === 0) return false;
    return normalizeBarTimestamp(ctx.barTimestamp) !== null;
}

// ─── STORE GENÉRICO ─────────────────────────────────────────────────────────

interface MemoryEntry<T> {
    value: T;
    lastBarTimestamp: number;
}

export class BarScopedMemoryStore<T> {
    private readonly store = new Map<string, MemoryEntry<T>>();
    private readonly createInitial: () => T;

    constructor(createInitial: () => T) {
        this.createInitial = createInitial;
    }

    /**
     * Clave compuesta normalizada: "EURUSD:M5", "EURUSD:M15", etc.
     * Normaliza a mayúsculas y recorta espacios para evitar colisiones.
     */
    private key(ctx: BarScopedContext): string {
        return `${ctx.symbol.trim().toUpperCase()}:${ctx.timeframe.trim().toUpperCase()}`;
    }

    /**
     * Obtiene la memoria del contexto y determina si la barra es nueva.
     *
     * - isNewBar === true  → el caller PUEDE mutar value (barra nueva)
     * - isNewBar === false → el caller NO DEBE mutar value (barra ya procesada / retry)
     *
     * Devuelve null si barTimestamp no es normalizable.
     */
    access(ctx: BarScopedContext): { value: T; isNewBar: boolean; barTs: number } | null {
        const barTs = normalizeBarTimestamp(ctx.barTimestamp);
        if (barTs === null) return null;

        const k = this.key(ctx);
        let entry = this.store.get(k);
        if (!entry) {
            entry = { value: this.createInitial(), lastBarTimestamp: 0 };
            this.store.set(k, entry);
        }

        return {
            value: entry.value,
            isNewBar: barTs > entry.lastBarTimestamp,
            barTs,
        };
    }

    /**
     * Marca la barra como procesada.
     * Llamar SOLO si isNewBar === true y SOLO DESPUÉS de que el clúster
     * pase todas las validaciones de entrada (para no marcar barras corruptas).
     */
    commit(ctx: BarScopedContext, barTs: number): void {
        const entry = this.store.get(this.key(ctx));
        if (entry) entry.lastBarTimestamp = barTs;
    }

    /** Reset explícito de un contexto (fin de sesión, gap de fin de semana). */
    reset(ctx: BarScopedContext): void {
        this.store.delete(this.key(ctx));
    }

    /** Reset de TODOS los contextos (reinicio de sistema). */
    resetAll(): void {
        this.store.clear();
    }
}
