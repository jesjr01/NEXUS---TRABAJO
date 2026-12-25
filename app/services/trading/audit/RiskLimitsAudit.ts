export class RiskLimitsAudit {
  /**
   * Determina el número máximo de operaciones permitidas simultáneamente
   * basándose en el capital disponible.
   */
  public static calculateOptimalMaxTrades(capital: number): number {
    if (capital <= 1000) return 2;
    if (capital <= 5000) return 3;
    if (capital <= 20000) return 4;
    return 5;
  }

  /**
   * Determina el porcentaje óptimo de riesgo por operación
   * basándose en el capital disponible.
   */
  public static calculateOptimalRiskPct(capital: number): number {
    if (capital <= 1000) return 2.0;
    if (capital <= 5000) return 1.5;
    if (capital <= 20000) return 1.0;
    return 0.5;
  }

  /**
   * Límite de drawdown máximo predeterminado por el motor.
   */
  public static readonly OPTIMAL_MAX_DRAWDOWN = 10.0;
}
