/**
 * C7_RiskContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA CAPA 7 (Decision & Risk Engine — Dimensionamiento y Lote)
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre el riesgo.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';

export class C7_RiskContracts {
  public static validateRisk(riskOutput: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    if (!riskOutput) return anomalies;

    // Check 3.7 & 3.8: lotSize debe ser estrictamente positivo
    if (riskOutput.lotSize !== undefined) {
      if (typeof riskOutput.lotSize !== 'number' || riskOutput.lotSize <= 0) {
        anomalies.push({
          detector: 'C7_RiskContracts',
          category: 3,
          check_id: '3.8',
          layer: 'C7',
          component: 'ScalpingRisk',
          field: 'lotSize',
          severity: 'CRITICAL',
          message: `🚨 Cálculo de lotaje roto o colapsado a cero/negativo: lotSize = ${riskOutput.lotSize}`,
          expected: '> 0 (ej. 0.01)',
          actual: riskOutput.lotSize,
          timestamp: new Date().toISOString()
        });
      } else {
        const rangeErr = ValueAndRangeDetector.validateRange('C7', 'ScalpingRisk', 'lotSize', riskOutput.lotSize, 0.01, 100.0);
        if (rangeErr) anomalies.push(rangeErr);
      }
    }

    // Check 3.10: Rango invertido en SL (sl_min > sl_max)
    if (riskOutput.sl_range && typeof riskOutput.sl_range === 'object') {
      if (riskOutput.sl_range.min !== undefined && riskOutput.sl_range.max !== undefined) {
        const orderErr = ValueAndRangeDetector.validateMinMaxOrder(
          'C7',
          'ScalpingRisk',
          'sl_range.min',
          riskOutput.sl_range.min,
          'sl_range.max',
          riskOutput.sl_range.max
        );
        if (orderErr) anomalies.push(orderErr);
      }
    }

    // Check 3.2 & 3.3: Detección de NaN e Infinity en campos numéricos de riesgo
    for (const [key, val] of Object.entries(riskOutput)) {
      if (typeof val === 'number') {
        const numErr = ValueAndRangeDetector.validateFiniteNumber('C7', 'ScalpingRisk', key, val);
        if (numErr) anomalies.push(numErr);
      }
    }

    return anomalies;
  }
}
