/**
 * SchemaDriftDetector.ts
 *
 * DETECTOR 3 — INTEGRIDAD Y DERIVA DE ESQUEMAS
 * Valida presencia y tipos de campos obligatorios en los payloads de metadata.
 * NOTA: Supersedido por SchemaAndStructureDetector (Fase 1) para nuevos checks.
 *       Mantenido para retrocompatibilidad con importaciones existentes.
 */

import { AuditAnomaly } from '../core/AuditTypes';

export class SchemaDriftDetector {
  public static evaluate(
    layer: string,
    component: string,
    obj: Record<string, any>,
    requiredFields: { name: string; type: 'number' | 'string' | 'boolean' | 'object' }[]
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    if (!obj || typeof obj !== 'object') {
      anomalies.push({
        detector: 'SchemaDriftDetector',
        category: 2,
        check_id: '2.1',
        layer,
        component,
        severity: 'CRITICAL',
        message: `Objeto de metadata nulo o no es un objeto`,
        expected: 'object',
        actual: typeof obj,
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    for (const req of requiredFields) {
      const val = obj[req.name];
      if (val === undefined || val === null) {
        anomalies.push({
          detector: 'SchemaDriftDetector',
          category: 2,
          check_id: '2.1',
          layer,
          component,
          field: req.name,
          severity: 'CRITICAL',
          message: `Campo requerido faltante o nulo`,
          expected: req.type,
          actual: val === null ? 'null' : 'undefined',
          timestamp: new Date().toISOString()
        });
      } else if (typeof val !== req.type) {
        anomalies.push({
          detector: 'SchemaDriftDetector',
          category: 2,
          check_id: '2.2',
          layer,
          component,
          field: req.name,
          severity: 'CRITICAL',
          message: `Tipo de dato incorrecto (Deriva de esquema)`,
          expected: req.type,
          actual: typeof val,
          timestamp: new Date().toISOString()
        });
      }
    }

    return anomalies;
  }
}
