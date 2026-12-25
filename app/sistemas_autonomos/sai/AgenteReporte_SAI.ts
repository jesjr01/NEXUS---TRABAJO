import { SAIStore } from './SAIStore';

// ============================================================================
// AGENTE REPORTE SAI — Genera reportes automáticos de diagnóstico cada 6 horas
// ============================================================================
// TRIGGER: setInterval 6h desde SAIScheduler
// MODO:    Lector puro — lee matrices/, escribe reportes/
// REGLA:   Nunca toca C0-C8. Fail-silent absoluto.
// ============================================================================

const MARKETS    = ['BTCUSD', 'XAUUSD', 'EURUSD', 'GBPUSD', 'SP500'];
const MIN_WINRATE = 0.45;  // Umbral mínimo de WinRate para alerta
const MIN_TRADES  = 5;     // Mínimo de trades para considerar estadísticamente significativo

export class AgenteReporte_SAI {
  private static isRunning = false;

  public static async generate(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      const alertas:           string[] = [];
      const recomendaciones:   string[] = [];
      const metricas_periodo:  Record<string, any> = {};

      for (const market of MARKETS) {
        const matrix = SAIStore.readMatrix(market);
        if (!matrix || matrix.totalTrades < MIN_TRADES) continue;

        metricas_periodo[market] = {
          totalTrades:  matrix.totalTrades,
          winRate:      matrix.winRate,
          pnlNeto:      matrix.pnlNeto,
          expectancy:   matrix.expectancy,
          profitFactor: matrix.profitFactor,
          avgSlippage:  matrix.avgSlippage,
        };

        // ── Alertas de WinRate ───────────────────────────────────────────────
        if (matrix.winRate < MIN_WINRATE) {
          alertas.push(`📉 ${market}: WinRate ${(matrix.winRate * 100).toFixed(1)}% — por debajo del umbral mínimo ${(MIN_WINRATE * 100).toFixed(0)}%`);
          recomendaciones.push(`Reducir exposición en ${market} hasta que el WinRate supere ${(MIN_WINRATE * 100).toFixed(0)}%`);
        }

        // ── Alertas de Slippage ──────────────────────────────────────────────
        if (matrix.avgSlippage > 8) {
          alertas.push(`⚡ ${market}: Slippage promedio ${matrix.avgSlippage} pips — por encima del umbral 8 pips`);
          recomendaciones.push(`Revisar condiciones de ejecución en ${market} — considerar orden LIMIT vs MARKET`);
        }

        // ── Análisis por régimen ────────────────────────────────────────────
        const highVol = matrix.byRegime?.['HIGH_VOL'];
        if (highVol && highVol.totalTrades >= 5 && highVol.winRate < 0.38) {
          alertas.push(`🔴 ${market} HIGH_VOL: WinRate ${(highVol.winRate * 100).toFixed(1)}% — régimen adverso confirmado`);
          recomendaciones.push(`NQCL-7: Considerar bloqueo automático de ${market} en régimen HIGH_VOL`);
        }

        // ── Mejor estilo ───────────────────────────────────────────────────
        const styles = matrix.byStyle || {};
        const bestStyle = Object.entries(styles)
          .filter(([, v]: any) => v.totalTrades >= 3)
          .sort(([,a]: any, [,b]: any) => b.winRate - a.winRate)[0];
        if (bestStyle) {
          recomendaciones.push(`${market}: Mejor rendimiento en estilo ${bestStyle[0]} (WR ${((bestStyle[1] as any).winRate * 100).toFixed(1)}%)`);
        }

        // ── Mejor hora ─────────────────────────────────────────────────────
        const hours = matrix.byHour || {};
        const bestHour = Object.entries(hours)
          .filter(([, v]: any) => v.totalTrades >= 3)
          .sort(([,a]: any, [,b]: any) => b.winRate - a.winRate)[0];
        if (bestHour) {
          recomendaciones.push(`${market}: Mejor horario ${bestHour[0]}:00 UTC (WR ${((bestHour[1] as any).winRate * 100).toFixed(1)}%)`);
        }
      }

      // Salud global
      const health = SAIStore.readGlobalHealth();
      if (health?.alerts) alertas.push(...health.alerts);

      const reporte = {
        generatedAt:         new Date().toISOString(),
        periodoCubierto:     '30 días',
        totalAlertas:        alertas.length,
        alertas,
        recomendaciones_nqcl: recomendaciones,
        metricas_periodo,
        saludGlobal: {
          overallPnL:  health?.overallPnL  || null,
          totalTrades: health?.totalTrades || null,
          bestMarket:  health?.bestMarket  || null,
          worstMarket: health?.worstMarket || null,
        },
      };

      await SAIStore.writeReporte(reporte);
      console.log(`[SAI-REPORTE] 📋 Reporte generado — ${alertas.length} alertas, ${recomendaciones.length} recomendaciones.`);
    } catch (err: any) {
      console.warn('[SAI-REPORTE] Error en generate:', err?.message);
    } finally {
      this.isRunning = false;
    }
  }
}
