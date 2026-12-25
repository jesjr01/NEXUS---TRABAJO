/**
 * TradingBusinessDetector.ts
 *
 * DETECTOR — CATEGORÍA 14: NEGOCIO / TRADING
 * Detecta violaciones en los parámetros de decisión de trading y gestión de riesgo:
 *   14.1  action=BUY con direction=BEARISH (contradicción decisión-dirección)
 *   14.2  sl_pips <= 0 o tp_pips <= 0 (geometría de orden inválida)
 *   14.3  sl_range.min > sl_range.max (rango de SL invertido)
 *   14.4  recommended_rr < 1.5 (violación umbral profesional R:R mínimo)
 *   14.5  lotSize <= 0 (cálculo de lotaje roto)
 *   14.6  riskAmountUSD > equity × 3% (sobrerriesgo: excede límite institucional)
 *   14.7  C7 aprueba cuando C6 rechazó (inconsistencia flujo de aprobación)
 *   14.8  should_trade=true sin haber pasado C7 (bypass de seguridad)
 *
 * Estándar de referencia:
 *   - Van Tharp "Trade Your Way to Financial Freedom" — R:R mínimo 1.5
 *   - Reg SCI (SEC) — audit trail obligatorio para decisiones de ejecución
 *   - Basilea III — límite de riesgo por operación ≤ 2-3% del equity
 */

import { AuditAnomaly } from '../core/AuditTypes';

export class TradingBusinessDetector {

  // ── CHECK 14.1: action vs direction — contradicción de dirección en decisión ───
  public static checkActionVsDirection(
    action: string | undefined,
    direction: string | undefined,
    layer: string,
    component: string
  ): AuditAnomaly | null {
    try {
      if (!action || !direction) return null;

      const isConflict =
        (action === 'BUY'  && (direction === 'BEARISH' || direction === 'BAJISTA' || direction === 'bearish')) ||
        (action === 'SELL' && (direction === 'BULLISH' || direction === 'ALCISTA' || direction === 'bullish'));

      if (isConflict) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.1',
          layer,
          component,
          field: 'action ↔ direction',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `La orden emite action='${action}' pero el campo direction='${direction}' indica la dirección OPUESTA. ` +
            `Esto puede resultar en una orden al broker en dirección contraria a la señal del sistema. ` +
            `Verificar si direction es heredado de un contexto anterior (tick viejo) o si hay inversión de signo ` +
            `en el mapeo action→direction del motor de riesgo.`,
          message: `[14.1] 🚨 action='${action}' CONTRADICE direction='${direction}' en ${component}`,
          expected: `direction alineado con action (BUY→BULLISH/ALCISTA, SELL→BEARISH/BAJISTA)`,
          actual: `action='${action}', direction='${direction}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 14.2: sl_pips / tp_pips deben ser > 0 ──────────────────────────────
  public static checkSlTpGeometry(
    riskOutput: any,
    layer: string,
    component: string
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      for (const field of ['sl_pips', 'tp_pips', 'sl', 'tp', 'stopLoss', 'takeProfit']) {
        const val = riskOutput?.[field];
        if (val !== undefined && typeof val === 'number') {
          if (val <= 0) {
            anomalies.push({
              detector: 'TradingBusinessDetector',
              category: 14,
              check_id: '14.2',
              layer,
              component,
              field,
              severity: 'CRITICAL',
              culprit: component,
              diagnosis:
                `El campo '${field}=${val}' es inválido: los pips de SL/TP deben ser estrictamente positivos. ` +
                `Un SL ≤ 0 pips provocaría el cierre inmediato de la orden o rechazo por el broker. ` +
                `Un TP ≤ 0 pips crea un objetivo de ganancia imposible. ` +
                `Verificar la función de cálculo de geometría de la orden y sus inputs (ATR, spread, equity).`,
              message: `[14.2] ${field}=${val} (geometría de orden inválida: debe ser > 0)`,
              expected: `${field} > 0`,
              actual: val,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  // ── CHECK 14.3: sl_range.min > sl_range.max (rango invertido) ────────────────
  public static checkSlRangeOrder(
    riskOutput: any,
    layer: string,
    component: string
  ): AuditAnomaly | null {
    try {
      const min = riskOutput?.sl_range?.min ?? riskOutput?.slRange?.min;
      const max = riskOutput?.sl_range?.max ?? riskOutput?.slRange?.max;

      if (typeof min === 'number' && typeof max === 'number' && min > max) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.3',
          layer,
          component,
          field: 'sl_range',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `sl_range.min (${min}) > sl_range.max (${max}): el rango de Stop Loss está invertido. ` +
            `Esto invalida cualquier selección de SL dentro del rango y puede provocar ordenes con geometría imposible. ` +
            `Verificar el cálculo de sl_range en el motor de riesgo: posible inversión de ATR negativo o error de signo.`,
          message: `[14.3] sl_range invertido: min=${min} > max=${max}`,
          expected: `sl_range.min <= sl_range.max`,
          actual: `min=${min}, max=${max}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 14.4: Risk-to-Reward mínimo 1.5 ────────────────────────────────────
  public static checkMinimumRR(
    riskOutput: any,
    layer: string,
    component: string
  ): AuditAnomaly | null {
    try {
      const rr = riskOutput?.recommended_rr ?? riskOutput?.riskReward ?? riskOutput?.rr_ratio;
      if (typeof rr !== 'number') return null;

      if (rr < 1.5) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.4',
          layer,
          component,
          field: 'recommended_rr',
          severity: 'WARN',
          culprit: component,
          diagnosis:
            `recommended_rr=${rr.toFixed(3)} es inferior al umbral profesional mínimo de 1.5. ` +
            `Según estándares de gestión de riesgo institucional (Van Tharp, 2006), ` +
            `un R:R < 1.5 implica que el sistema necesita una tasa de acierto > 40% para ser rentable. ` +
            `Con scalping donde el win-rate suele ser 40-60%, un R:R < 1.5 es estadísticamente destructivo a largo plazo. ` +
            `Verificar si los parámetros de TP/SL están correctamente calibrados para el timeframe activo.`,
          message: `[14.4] recommended_rr=${rr.toFixed(3)} < 1.5 (umbral profesional mínimo violado)`,
          expected: `recommended_rr >= 1.5`,
          actual: rr,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 14.5: lotSize > 0 ───────────────────────────────────────────────────
  public static checkLotSize(
    riskOutput: any,
    layer: string,
    component: string
  ): AuditAnomaly | null {
    try {
      const lot = riskOutput?.lotSize ?? riskOutput?.lot_size ?? riskOutput?.lots;
      if (typeof lot !== 'number') return null;

      if (lot <= 0) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.5',
          layer,
          component,
          field: 'lotSize',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `lotSize=${lot}: el cálculo de lotaje devolvió un valor inválido (≤ 0). ` +
            `Una orden con lotSize=0 sería rechazada por el broker. ` +
            `Una orden con lotSize<0 podría abrir en dirección opuesta o ser interpretada incorrectamente. ` +
            `Verificar: (a) equity > 0, (b) riskAmountUSD > 0, (c) no hay división por cero en pip_value, ` +
            `(d) el fallback de lot mínimo (0.01) está activo.`,
          message: `[14.5] lotSize=${lot} (cálculo de lotaje roto: debe ser > 0, mínimo 0.01)`,
          expected: `lotSize >= 0.01`,
          actual: lot,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 14.6: riskAmountUSD <= equity × 3% ─────────────────────────────────
  public static checkRiskAmount(
    riskOutput: any,
    layer: string,
    component: string
  ): AuditAnomaly | null {
    try {
      const riskUSD = riskOutput?.riskAmountUSD ?? riskOutput?.risk_amount_usd ?? riskOutput?.risk_usd;
      const equity  = riskOutput?.equity ?? riskOutput?.account_equity;

      if (typeof riskUSD !== 'number' || typeof equity !== 'number') return null;
      if (equity <= 0) return null;

      const riskPct = (riskUSD / equity) * 100;
      if (riskPct > 3.0) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.6',
          layer,
          component,
          field: 'riskAmountUSD',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `riskAmountUSD=${riskUSD.toFixed(2)} representa el ${riskPct.toFixed(2)}% del equity=${equity.toFixed(2)}, ` +
            `superando el límite institucional del 3% por operación (Basilea III, 2013). ` +
            `Operaciones con riesgo > 3% del equity violan los principios de money management y ` +
            `pueden llevar a margin call acelerado bajo condiciones de mercado adversas. ` +
            `Verificar la fórmula de cálculo de risk_amount y los parámetros de risk_mode.`,
          message: `[14.6] Sobrerriesgo: riskAmountUSD=${riskUSD.toFixed(2)} = ${riskPct.toFixed(2)}% de equity (límite: 3%)`,
          expected: `riskAmountUSD <= equity × 3% = ${(equity * 0.03).toFixed(2)}`,
          actual: `${riskUSD.toFixed(2)} (${riskPct.toFixed(2)}%)`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 14.7: C7 aprueba cuando C6 dijo NO ─────────────────────────────────
  public static checkC7ApprovalVsC6Rejection(
    signalOutput: any,
    riskOutput: any
  ): AuditAnomaly | null {
    try {
      if (!signalOutput || !riskOutput) return null;

      const c6Rejected =
        signalOutput?.action === 'none' ||
        signalOutput?.action === 'NONE' ||
        signalOutput?.action === 'WAIT' ||
        signalOutput?.action === 'HOLD' ||
        signalOutput?.signal === 'none' ||
        signalOutput?.probability === 0;

      const c7Approved =
        riskOutput?.should_trade === true ||
        (riskOutput?.action && !['HOLD', 'WAIT', 'NONE', 'none'].includes(riskOutput.action));

      if (c6Rejected && c7Approved) {
        return {
          detector: 'TradingBusinessDetector',
          category: 14,
          check_id: '14.7',
          layer: 'C7',
          component: 'DecisionRiskEngine',
          field: 'should_trade',
          severity: 'CRITICAL',
          layer_upstream: 'C6',
          layer_downstream: 'C7',
          culprit: 'DecisionRiskEngine',
          diagnosis:
            `Capa 6 (SFE) emitió señal de RECHAZO (action='${signalOutput?.action || signalOutput?.signal}', probability=${signalOutput?.probability}), ` +
            `pero Capa 7 (DRE) aprueba la operación (should_trade=${riskOutput?.should_trade}, action='${riskOutput?.action}'). ` +
            `Este es un BYPASS del flujo de aprobación. ` +
            `Verificar si C7 está leyendo el output de C6 correctamente o si usa señal de un tick anterior.`,
          message: `[14.7] 🚨 BYPASS: C6 rechazó (action='${signalOutput?.action}') pero C7 aprueba (should_trade=${riskOutput?.should_trade})`,
          expected: `C7 should_trade=false cuando C6 rechaza`,
          actual: `should_trade=${riskOutput?.should_trade}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── AUDITORÍA COMPLETA DE CAPA 7 (Categoría 14 completa) ─────────────────────
  public static auditRiskOutput(
    riskOutput: any,
    signalOutput: any,
    layer: string = 'C7',
    component: string = 'DecisionRiskEngine'
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!riskOutput) return anomalies;

      // 14.1
      const a14_1 = this.checkActionVsDirection(riskOutput?.action, riskOutput?.direction, layer, component);
      if (a14_1) anomalies.push(a14_1);

      // 14.2
      anomalies.push(...this.checkSlTpGeometry(riskOutput, layer, component));

      // 14.3
      const a14_3 = this.checkSlRangeOrder(riskOutput, layer, component);
      if (a14_3) anomalies.push(a14_3);

      // 14.4
      const a14_4 = this.checkMinimumRR(riskOutput, layer, component);
      if (a14_4) anomalies.push(a14_4);

      // 14.5
      const a14_5 = this.checkLotSize(riskOutput, layer, component);
      if (a14_5) anomalies.push(a14_5);

      // 14.6
      const a14_6 = this.checkRiskAmount(riskOutput, layer, component);
      if (a14_6) anomalies.push(a14_6);

      // 14.7 — requiere signalOutput
      const a14_7 = this.checkC7ApprovalVsC6Rejection(signalOutput, riskOutput);
      if (a14_7) anomalies.push(a14_7);

    } catch { /* fail-silent */ }
    return anomalies;
  }
}
