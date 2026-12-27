/**
 * CrossSourceDetector.ts
 *
 * DETECTOR 4 — CONSISTENCIA CRUZADA MULTI-TEMPORAL (M5 / M15 / H1)
 * Detecta incongruencias o desfases temporales entre los 3 contextos analíticos.
 * NOTA: Supersedido por SemanticContradictionDetector (Fase 2) para nuevos checks.
 *       Mantenido para retrocompatibilidad con importaciones existentes.
 */

import { AuditAnomaly } from '../core/AuditTypes';

export class CrossSourceDetector {
  public static evaluate(
    layer: string,
    component: string,
    m5Value: number,
    m15Value: number,
    h1Value: number,
    maxAllowedDivergence: number
  ): AuditAnomaly | null {
    if (!Number.isFinite(m5Value) || !Number.isFinite(m15Value) || !Number.isFinite(h1Value)) {
      return null;
    }

    const max = Math.max(m5Value, m15Value, h1Value);
    const min = Math.min(m5Value, m15Value, h1Value);
    const divergence = max - min;

    if (divergence > maxAllowedDivergence) {
      return {
        detector: 'CrossSourceDetector',
        category: 8,
        check_id: '8.4',
        layer,
        component,
        severity: 'WARN',
        message: `Divergencia multi-temporal anómala (${divergence.toFixed(4)} > ${maxAllowedDivergence})`,
        expected: `<= ${maxAllowedDivergence}`,
        actual: `M5: ${m5Value}, M15: ${m15Value}, H1: ${h1Value}`,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }
}
