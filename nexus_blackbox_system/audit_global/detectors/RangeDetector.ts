/**
 * RangeDetector.ts
 *
 * DETECTOR 1 — LÍMITES FÍSICOS Y DETERMINISTAS
 * Evalúa si las salidas numéricas respetan sus rangos matemáticos permitidos (ej. probabilidades en [0, 1]).
 * NOTA: Supersedido por ValueAndRangeDetector (Fase 1) para nuevos checks.
 *       Mantenido para retrocompatibilidad con C0_InputContracts y otras importaciones existentes.
 */

import { AuditAnomaly } from '../core/AuditTypes';

export class RangeDetector {
  public static evaluate(layer: string, component: string, field: string, value: number, min: number, max: number): AuditAnomaly | null {
    if (!Number.isFinite(value) || value < min || value > max) {
      return {
        detector: 'RangeDetector',
        category: 3,
        check_id: '3.1',
        layer,
        component,
        field,
        severity: 'CRITICAL',
        message: `Valor ${value} fuera de rango permitido [${min}, ${max}]`,
        expected: `[${min}, ${max}]`,
        actual: value,
        timestamp: new Date().toISOString()
      };
    }
    return null;
  }
}
