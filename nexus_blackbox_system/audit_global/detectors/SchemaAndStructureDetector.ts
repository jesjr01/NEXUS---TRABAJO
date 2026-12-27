/**
 * SchemaAndStructureDetector.ts
 *
 * DETECTOR ESPECIALIZADO: CATEGORÍA 2 (SCHEMA / ESTRUCTURA) & CATEGORÍA 12 (CONTRATO DE SALIDA)
 * Implementa los checks 2.1 a 2.10 y 12.1 a 12.7 de la Lista Maestra de Auditoría.
 */

import { AuditAnomaly } from '../core/AuditTypes';

export interface FieldDefinition {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'object' | 'array';
  required?: boolean;
  allowedEnum?: string[];
  disallowedAliases?: string[]; // Ej: si se espera 'regime', 'market_regime' es un alias no permitido
  maxNestingDepth?: number;
}

export class SchemaAndStructureDetector {
  /**
   * Evalúa un objeto contra un esquema estricto de campos esperados
   */
  public static evaluate(
    layer: string,
    component: string,
    obj: any,
    expectedFields: FieldDefinition[],
    strictExtraFields: boolean = false
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    // Check 2.6 & 2.7: Validación base de objeto
    if (obj === null || obj === undefined) {
      anomalies.push({
        detector: 'SchemaAndStructureDetector',
        category: 2,
        check_id: '2.8',
        layer,
        component,
        severity: 'CRITICAL',
        message: `Objeto de metadata nulo o indefinido en ${component}`,
        expected: 'object con campos requeridos',
        actual: obj === null ? 'null' : 'undefined',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    if (typeof obj !== 'object' || Array.isArray(obj)) {
      anomalies.push({
        detector: 'SchemaAndStructureDetector',
        category: 2,
        check_id: '2.6',
        layer,
        component,
        severity: 'CRITICAL',
        message: `Estructura inválida: se esperaba objeto plano, pero se recibió ${Array.isArray(obj) ? 'array' : typeof obj}`,
        expected: 'object',
        actual: Array.isArray(obj) ? 'array' : typeof obj,
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    const keys = Object.keys(obj);

    // Check 2.7: Objeto vacío {} sin contenido real
    if (keys.length === 0 && expectedFields.some(f => f.required !== false)) {
      anomalies.push({
        detector: 'SchemaAndStructureDetector',
        category: 2,
        check_id: '2.7',
        layer,
        component,
        severity: 'CRITICAL',
        message: `Objeto de metadata vacío {} sin contenido real en ${component}`,
        expected: 'objeto con metadata calculada',
        actual: '{}',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // Check 2.10: Deep nesting excesivo (> 5 niveles)
    const currentDepth = this.getNestingDepth(obj);
    if (currentDepth > 5) {
      anomalies.push({
        detector: 'SchemaAndStructureDetector',
        category: 2,
        check_id: '2.10',
        layer,
        component,
        severity: 'WARN',
        message: `Anidamiento excesivo detectado (profundidad: ${currentDepth} > 5)`,
        expected: '<= 5 niveles',
        actual: `${currentDepth} niveles`,
        timestamp: new Date().toISOString()
      });
    }

    // Validación campo por campo
    for (const def of expectedFields) {
      const val = obj[def.name];
      const isPresent = val !== undefined && val !== null;

      // Check 2.9: Búsqueda de campos con alias o nombres alternativos confusos
      if (!isPresent && def.disallowedAliases) {
        for (const alias of def.disallowedAliases) {
          if (obj[alias] !== undefined) {
            anomalies.push({
              detector: 'SchemaAndStructureDetector',
              category: 2,
              check_id: '2.9',
              layer,
              component,
              field: def.name,
              severity: 'CRITICAL',
              message: `Campo con nombre alternativo/alias engañoso detectado: se usó '${alias}' en lugar de '${def.name}'`,
              expected: def.name,
              actual: alias,
              timestamp: new Date().toISOString()
            });
          }
        }
      }

      // Check 2.1 & 2.8: Campo requerido faltante o null silencioso
      if (!isPresent) {
        if (def.required !== false) {
          anomalies.push({
            detector: 'SchemaAndStructureDetector',
            category: 2,
            check_id: '2.1',
            layer,
            component,
            field: def.name,
            severity: 'CRITICAL',
            message: `Campo requerido faltante en metadata: '${def.name}'`,
            expected: `${def.type}`,
            actual: val === null ? 'null' : 'undefined',
            timestamp: new Date().toISOString()
          });
        }
        continue;
      }

      // Check 2.2: Tipo incorrecto
      const actualType = Array.isArray(val) ? 'array' : typeof val;
      if (actualType !== def.type) {
        anomalies.push({
          detector: 'SchemaAndStructureDetector',
          category: 2,
          check_id: '2.2',
          layer,
          component,
          field: def.name,
          severity: 'CRITICAL',
          message: `Tipo de dato incorrecto en '${def.name}': esperado ${def.type}, recibido ${actualType}`,
          expected: def.type,
          actual: actualType,
          timestamp: new Date().toISOString()
        });
        continue;
      }

      // Check 2.3: Enum con valor no declarado
      if (def.allowedEnum && typeof val === 'string') {
        if (!def.allowedEnum.includes(val)) {
          anomalies.push({
            detector: 'SchemaAndStructureDetector',
            category: 2,
            check_id: '2.3',
            layer,
            component,
            field: def.name,
            severity: 'CRITICAL',
            message: `Valor enum no permitido en '${def.name}': '${val}'`,
            expected: def.allowedEnum.join(' | '),
            actual: val,
            timestamp: new Date().toISOString()
          });
        }
      }
    }

    // Check 2.4: Campo extra no declarado (si modo estricto)
    if (strictExtraFields) {
      const allowedNames = new Set(expectedFields.map(f => f.name));
      for (const k of keys) {
        if (!allowedNames.has(k)) {
          anomalies.push({
            detector: 'SchemaAndStructureDetector',
            category: 2,
            check_id: '2.4',
            layer,
            component,
            field: k,
            severity: 'WARN',
            message: `Campo extra no declarado en contrato: '${k}'`,
            expected: 'Solo campos del contrato formal',
            actual: k,
            timestamp: new Date().toISOString()
          });
        }
      }
    }

    return anomalies;
  }

  /**
   * Check 2.5: Valida que una estructura anidada requerida esté intacta
   */
  public static validateNestedPath(
    layer: string,
    component: string,
    rootObj: any,
    path: string[]
  ): AuditAnomaly | null {
    let current = rootObj;
    for (let i = 0; i < path.length; i++) {
      const segment = path[i];
      if (current === null || current === undefined || typeof current !== 'object') {
        return {
          detector: 'SchemaAndStructureDetector',
          category: 2,
          check_id: '2.5',
          layer,
          component,
          field: path.slice(0, i + 1).join('.'),
          severity: 'CRITICAL',
          message: `Estructura anidada rota: segmento '${segment}' no alcanzable en ruta '${path.join('.')}'`,
          expected: `objeto en nivel ${i + 1}`,
          actual: current === null ? 'null' : typeof current,
          timestamp: new Date().toISOString()
        };
      }
      current = current[segment];
    }
    return null;
  }

  /**
   * Categoría 12: Validación de Contratos de Salida (Output Contracts)
   */
  public static validateOutputContract(
    layer: string,
    component: string,
    output: any,
    mandatoryOutputFields: { name: string; type: string }[]
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    if (!output || typeof output !== 'object') {
      anomalies.push({
        detector: 'SchemaAndStructureDetector',
        category: 12,
        check_id: '12.2',
        layer,
        component,
        severity: 'CRITICAL',
        message: `Contrato de salida violado: componente emitió output nulo o no-objeto`,
        expected: 'objeto con contrato de salida',
        actual: output === null ? 'null' : typeof output,
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    for (const req of mandatoryOutputFields) {
      if (output[req.name] === undefined) {
        anomalies.push({
          detector: 'SchemaAndStructureDetector',
          category: 12,
          check_id: '12.2',
          layer,
          component,
          field: req.name,
          severity: 'CRITICAL',
          message: `Campo de salida obligatorio eliminado/ausente: '${req.name}' (rompe consumidores aguas abajo)`,
          expected: req.type,
          actual: 'undefined',
          timestamp: new Date().toISOString()
        });
      } else if (typeof output[req.name] !== req.type) {
        anomalies.push({
          detector: 'SchemaAndStructureDetector',
          category: 12,
          check_id: '12.4',
          layer,
          component,
          field: req.name,
          severity: 'CRITICAL',
          message: `Tipo de campo de salida modificado en '${req.name}': esperado ${req.type}, obtenido ${typeof output[req.name]}`,
          expected: req.type,
          actual: typeof output[req.name],
          timestamp: new Date().toISOString()
        });
      }
    }

    return anomalies;
  }

  private static getNestingDepth(obj: any): number {
    if (obj === null || typeof obj !== 'object') return 0;
    let max = 0;
    for (const key of Object.keys(obj)) {
      if (typeof obj[key] === 'object' && obj[key] !== null) {
        max = Math.max(max, this.getNestingDepth(obj[key]));
      }
    }
    return 1 + max;
  }
}
