// ==============================================================================
// ⏱️ EXPIRADOR RAM v2 — EL RELOJ DE CADUCIDAD
// ==============================================================================
// RESPONSABILIDAD: Evaluar si una señal de trading todavía tiene sentido en el
// mercado actual, basándose en su antigüedad relativa al timeframe que la generó.
//
// v1 (anterior): Solo verificaba TIME_EXPIRED. Mataba en silencio.
// v2 (actual):   Verifica TIME_EXPIRED + CONFIDENCE_DROPPED. Mata con auditoría.
//                Registra telemetría de sesión: cuántas murieron, cuándo, por qué.
// ==============================================================================

// ==============================================================================
// TIPOS PÚBLICOS
// ==============================================================================

/** Razón por la que una señal fue declarada caducada */
export type RazonCaducidad =
  | 'TIME_EXPIRED'        // Superó el TTL del timeframe (la vela ya cerró)
  | 'CONFIDENCE_DROPPED'; // La confianza cayó >15% bajo el umbral mínimo aceptable

/** Resultado enriquecido de la evaluación v2 */
export interface ResultadoCaducidad {
  caducada:        boolean;
  razon?:          RazonCaducidad;
  edadMs?:         number;  // Tiempo de vida actual de la señal
  ttlMs?:          number;  // TTL asignado según timeframe
  porcentajeVida?: number;  // Qué % de su TTL consumió (100% = muerta exacta por tiempo)
}

// ==============================================================================
// CLASE PRINCIPAL
// ==============================================================================

export class ExpiradorRAM {

  // ── TTLs por timeframe ───────────────────────────────────────────────────────
  public static readonly TTL_SCALPING = 60_000;    // 1 minuto   (M1, M5)
  public static readonly TTL_INTRADAY = 180_000;   // 3 minutos  (M15, M30)
  public static readonly TTL_SWING    = 300_000;   // 5 minutos  (H1, H4)
  public static readonly TTL_POSITION = 600_000;   // 10 minutos (D1, W1)
  public static readonly TTL_DEFAULT  = 180_000;   // Fallback seguro

  // ── Estadísticas de sesión ───────────────────────────────────────────────────
  private static sesionStats = {
    evaluadas:  0,
    caducadas:  0,
    porRazon:   { TIME_EXPIRED: 0, CONFIDENCE_DROPPED: 0 } as Record<RazonCaducidad, number>,
    porSimbolo: new Map<string, number>(),
  };

  // ── Resolución de TTL por timeframe ─────────────────────────────────────────
  private static resolverTTL(timeframe?: string): number {
    if (!timeframe) return this.TTL_DEFAULT;
    const tf = timeframe.toUpperCase();
    if (tf === 'M1' || tf === 'M5')   return this.TTL_SCALPING;
    if (tf === 'M15' || tf === 'M30') return this.TTL_INTRADAY;
    if (tf === 'H1' || tf === 'H4')   return this.TTL_SWING;
    if (tf === 'D1' || tf === 'W1')   return this.TTL_POSITION;
    return this.TTL_DEFAULT;
  }

  // ── Registrar caducidad en stats ────────────────────────────────────────────
  private static registrarCaducidad(razon: RazonCaducidad, symbol?: string): void {
    this.sesionStats.caducadas++;
    this.sesionStats.porRazon[razon]++;
    if (symbol) {
      const prev = this.sesionStats.porSimbolo.get(symbol) ?? 0;
      this.sesionStats.porSimbolo.set(symbol, prev + 1);
    }
  }

  // ============================================================================
  // FUNCIÓN v1 ORIGINAL — PRESERVADA SIN CAMBIOS (compatibilidad total)
  // ============================================================================
  /**
   * Evalúa si una señal ha caducado en la RAM basándose en su estilo de trading.
   * Ejecución en O(1) puro, matemática lineal (0 dependencias asíncronas).
   *
   * @param createdAt Timestamp de creación de la señal
   * @param timeframe Timeframe de la vela que generó la señal (opcional)
   * @returns true si está caducada y debe descartarse, false si aún es válida.
   */
  public static estaCaducada(createdAt: number, timeframe?: string): boolean {
    const age = Date.now() - createdAt;
    return age > this.resolverTTL(timeframe);
  }

  // ============================================================================
  // FUNCIÓN v2 — EVALUACIÓN ENRIQUECIDA CON RAZÓN Y TELEMETRÍA
  // ============================================================================
  /**
   * Evalúa si una señal ha caducado, con razón detallada y registro de telemetría.
   * Recomendada sobre estaCaducada() para obtener información forense completa.
   *
   * @param createdAt     Timestamp de creación de la señal
   * @param timeframe     Timeframe de la vela (M5, M15, H4, D1...)
   * @param confidence    Confianza actual de la señal (0.0 - 1.0), opcional
   * @param minConfidence Umbral mínimo de confianza configurado, opcional
   * @param symbol        Símbolo del par (para estadísticas de sesión), opcional
   */
  public static evaluar(
    createdAt:      number,
    timeframe?:     string,
    confidence?:    number,
    minConfidence?: number,
    symbol?:        string
  ): ResultadoCaducidad {
    this.sesionStats.evaluadas++;

    const ttlMs  = this.resolverTTL(timeframe);
    const edadMs = Date.now() - createdAt;
    const porcentajeVida = Math.min(100, Math.round((edadMs / ttlMs) * 100));

    // ── CHECK 1: Caducidad por tiempo ─────────────────────────────────────────
    if (edadMs > ttlMs) {
      this.registrarCaducidad('TIME_EXPIRED', symbol);
      console.warn(
        `[RELOJ v2] ⌛ TIME_EXPIRED | ${symbol ?? '?'} | ` +
        `Edad: ${Math.ceil(edadMs / 1000)}s > TTL: ${Math.ceil(ttlMs / 1000)}s (${timeframe ?? 'DEFAULT'})`
      );
      return { caducada: true, razon: 'TIME_EXPIRED', edadMs, ttlMs, porcentajeVida };
    }

    // ── CHECK 2: Caducidad por confianza caída ────────────────────────────────
    // Si la confianza actual cayó más de un 15% bajo el umbral mínimo → señal obsoleta
    if (confidence !== undefined && minConfidence !== undefined) {
      const umbralMinimo = minConfidence * 0.85; // Tolerancia del 15%
      if (confidence < umbralMinimo) {
        this.registrarCaducidad('CONFIDENCE_DROPPED', symbol);
        console.warn(
          `[RELOJ v2] 📉 CONFIDENCE_DROPPED | ${symbol ?? '?'} | ` +
          `Confianza: ${(confidence * 100).toFixed(1)}% < Umbral: ${(umbralMinimo * 100).toFixed(1)}%`
        );
        return { caducada: true, razon: 'CONFIDENCE_DROPPED', edadMs, ttlMs, porcentajeVida };
      }
    }

    // ── SEÑAL VÁLIDA ──────────────────────────────────────────────────────────
    return { caducada: false, edadMs, ttlMs, porcentajeVida };
  }

  // ============================================================================
  // TELEMETRÍA DE SESIÓN
  // ============================================================================

  /**
   * Retorna las estadísticas de caducidad de la sesión actual.
   * Usable por el dashboard para monitoreo forense en tiempo real.
   */
  public static obtenerTelemetria() {
    return {
      evaluadas:     this.sesionStats.evaluadas,
      caducadas:     this.sesionStats.caducadas,
      tasaCaducidad: this.sesionStats.evaluadas > 0
        ? Math.round((this.sesionStats.caducadas / this.sesionStats.evaluadas) * 100)
        : 0,
      porRazon:   { ...this.sesionStats.porRazon },
      porSimbolo: Object.fromEntries(this.sesionStats.porSimbolo),
    };
  }

  /**
   * Resetea los contadores de sesión.
   * Llamar al inicio de cada sesión de trading o al reiniciar el servidor.
   */
  public static resetearSesion(): void {
    this.sesionStats.evaluadas  = 0;
    this.sesionStats.caducadas  = 0;
    this.sesionStats.porRazon   = { TIME_EXPIRED: 0, CONFIDENCE_DROPPED: 0 };
    this.sesionStats.porSimbolo = new Map();
    console.log('[RELOJ v2] 🔄 Estadísticas de sesión reseteadas.');
  }
}
