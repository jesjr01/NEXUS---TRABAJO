/**
 * 🕵️ AUDITOR VISUAL — VITRINA DASHBOARD
 * ═════════════════════════════════════════
 * RESPONSABILIDAD: Detectar discrepancias entre lo que el sistema
 * debería tener y lo que la API está reportando.
 */

export class AuditorVisual {
  /**
   * Verifica si los datos de la cuenta están sincronizados.
   */
  public static verificarSincroniaCuenta(uiBalance: number, serverBalance: number): { ok: boolean; diff: number } {
    const diff = Math.abs(uiBalance - serverBalance);
    return {
      ok: diff < 0.01,
      diff
    };
  }

  /**
   * Valida si el flujo de datos (velas) es coherente.
   */
  public static validarFlujoVelas(candlesCount: number): boolean {
    // Si el motor reporta 0 velas pero dice estar online, hay un fallo de Capa 0
    return candlesCount > 0;
  }
}
