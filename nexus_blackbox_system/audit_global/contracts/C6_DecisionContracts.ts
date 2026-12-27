/**
 * C6_DecisionContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA CAPA 6 (Signal Fusion Engine — Decisión de Trading)
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre la decisión.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { SchemaAndStructureDetector } from '../detectors/SchemaAndStructureDetector';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';

export class C6_DecisionContracts {
  public static validateSignal(signal: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    if (!signal) return anomalies;

    // Check 2.3: Enum estricto de acción
    if (signal.action !== undefined) {
      if (!['BUY', 'SELL', 'HOLD', 'WAIT', 'NONE', 'none'].includes(signal.action)) {
        anomalies.push({
          detector: 'C6_DecisionContracts',
          category: 2,
          check_id: '2.3',
          layer: 'C6',
          component: 'SignalFusionEngine',
          field: 'action',
          severity: 'CRITICAL',
          message: `Acción ilegal no declarada emitida en Capa 6: '${signal.action}'`,
          expected: 'BUY | SELL | HOLD | WAIT | NONE',
          actual: signal.action,
          timestamp: new Date().toISOString()
        });
      }
    }

    // Check 3.6: Rango de probabilidad o confianza
    if (signal.probability !== undefined && typeof signal.probability === 'number') {
      const probErr = ValueAndRangeDetector.validateProbability('C6', 'SignalFusionEngine', 'probability', signal.probability);
      if (probErr) anomalies.push(probErr);
    }

    if (signal.confidence !== undefined && typeof signal.confidence === 'number') {
      const confErr = ValueAndRangeDetector.validateRange('C6', 'SignalFusionEngine', 'confidence', signal.confidence, 0.0, 100.0);
      if (confErr) anomalies.push(confErr);
    }

    // Check 3.2 & 3.3: Detección de NaN e Infinity en campos numéricos
    for (const [key, val] of Object.entries(signal)) {
      if (typeof val === 'number') {
        const numErr = ValueAndRangeDetector.validateFiniteNumber('C6', 'SignalFusionEngine', key, val);
        if (numErr) anomalies.push(numErr);
      }
    }

    return anomalies;
  }
}