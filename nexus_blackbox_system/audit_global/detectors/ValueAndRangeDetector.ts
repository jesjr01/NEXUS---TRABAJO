/**
 * ValueAndRangeDetector.ts
 *
 * DETECTOR ESPECIALIZADO: CATEGORÍA 3 (RANGOS / VALORES)
 * Implementa los checks 3.1 a 3.12 de la Lista Maestra de Auditoría.
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: el check 3.7 (`validateStrictlyPositive`) aplicaba una regla ciega
 *   que reportaba como CRITICAL cualquier campo negativo cuyo nombre pareciera
 *   positivo. Pero campos como `z_atr`, `z_price`, `stat_distance` son firmados
 *   por diseño matemático (Z-Scores) y su valor negativo es correcto.
 *   Ahora se consulta la Source Code API para determinar la semántica real
 *   del campo (`isSigned` / `isPositiveOnly`) antes de reportar.
 *   El check SIGUE reportando (contador de visibilidad). Solo se clasifica
 *   con `operationalSeverity: 'INFO_TRACKING'` en lugar de CRITICAL_OPERATIONAL.
 */

import { AuditAnomaly } from '../core/AuditTypes';
// [FASE 2 — 2026-10-13] Import Source Code API para consultar semántica real
import { SourceCodeAPI } from '../../source_api';

export class ValueAndRangeDetector {

  /**
   * [FASE 2 — 2026-10-13] Helper interno: consulta la semántica declarada del campo
   * en el código fuente. Devuelve { isSigned, isPositiveOnly } o null si no se
   * encuentra el motor/CAE/clúster en la API.
   */
  private static lookupFieldSemantics(
    component: string,
    field: string
  ): { isSigned: boolean; isPositiveOnly: boolean } | null {
    try {
      // Caso 1: Motor C2/C3 (por model_type)
      const motor = SourceCodeAPI.getMotorById(component);
      if (motor) {
        const fieldDef = motor.fields.find(f => f.name === field);
        if (fieldDef) {
          return { isSigned: fieldDef.isSigned, isPositiveOnly: fieldDef.isPositiveOnly };
        }
      }

      // Caso 2: CAE (C1) — componente 'CAE' o 'ContextAdaptationEngineV3'
      if (component === 'CAE' || component.includes('ContextAdaptation')) {
        const cae = SourceCodeAPI.getMainCAE();
        if (cae) {
          const fieldDef = cae.fields.find(f => f.name === field);
          if (fieldDef) {
            return { isSigned: fieldDef.isSigned, isPositiveOnly: fieldDef.isPositiveOnly };
          }
        }
      }

      // Caso 3: Clúster (C4) — por nombre de clúster
      const cluster = SourceCodeAPI.getClusterByName(component);
      if (cluster) {
        const fieldDef = cluster.fields.find(f => f.name === field);
        if (fieldDef) {
          return { isSigned: fieldDef.isSigned, isPositiveOnly: fieldDef.isPositiveOnly };
        }
      }

      // Caso 4: Orquestador (C5) — por nombre de orquestador
      const orchestrator = SourceCodeAPI.getOrchestratorByName(component);
      if (orchestrator) {
        const fieldDef = orchestrator.fields.find(f => f.name === field);
        if (fieldDef) {
          return { isSigned: fieldDef.isSigned, isPositiveOnly: fieldDef.isPositiveOnly };
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  /**
   * Check 3.2, 3.3, 3.4, 3.5: Verifica que un valor numérico sea finito y válido
   */
  public static validateFiniteNumber(
    layer: string, component: string, field: string, value: any
  ): AuditAnomaly | null {
    if (value === null) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.4',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Valor null silencioso detectado en '${field}'`,
        expected: 'number (finito)', actual: 'null',
        timestamp: new Date().toISOString()
      };
    }

    if (value === undefined) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.5',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Valor undefined en '${field}'`,
        expected: 'number', actual: 'undefined',
        timestamp: new Date().toISOString()
      };
    }

    if (typeof value !== 'number') {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.5',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Campo '${field}' no es numérico (tipo: ${typeof value})`,
        expected: 'number', actual: typeof value,
        timestamp: new Date().toISOString()
      };
    }

    if (Number.isNaN(value)) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.2',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'CRITICAL_OPERATIONAL',
        message: `🚨 NaN SILENCIOSO DETECTADO en '${field}': cálculo matemático corrupto`,
        expected: 'number finito', actual: 'NaN',
        timestamp: new Date().toISOString()
      };
    }

    if (!Number.isFinite(value)) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.3',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'CRITICAL_OPERATIONAL',
        message: `🚨 INFINITY SILENCIOSO DETECTADO en '${field}': división por cero no protegida`,
        expected: 'number finito', actual: String(value),
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 3.1: Valida que un número esté dentro de su cota permitida [min, max]
   */
  public static validateRange(
    layer: string, component: string, field: string,
    value: number, min: number, max: number
  ): AuditAnomaly | null {
    const finiteError = this.validateFiniteNumber(layer, component, field, value);
    if (finiteError) return finiteError;

    if (value < min || value > max) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.1',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Valor numérico fuera de rango en '${field}': ${value} no está en [${min}, ${max}]`,
        expected: `[${min}, ${max}]`, actual: value,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 3.6: Valida probabilidad o score de confianza en [0, 1]
   */
  public static validateProbability(
    layer: string, component: string, field: string, value: number
  ): AuditAnomaly | null {
    const err = this.validateRange(layer, component, field, value, 0.0, 1.0);
    if (err) {
      err.check_id = '3.6';
      err.message = `Probabilidad/confianza inválida en '${field}': ${value} (debe estar en [0.0, 1.0])`;
    }
    return err;
  }

  /**
   * Check 3.7 & 3.8: Valida que un valor sea estrictamente positivo (> 0)
   * Ej: ATR, Volatilidad base, ticks, spread
   *
   * [FASE 2 — 2026-10-13] ANTES de reportar, consulta la Source Code API para
   * determinar si el campo es firmado por diseño (isSigned=true) o si por el
   * contrario debe ser estrictamente positivo (isPositiveOnly=true).
   *   - Si isSigned=true → el valor negativo es CORRECTO. Se reporta como
   *     INFO_TRACKING (contador de visibilidad, no contamina el status).
   *   - Si isPositiveOnly=true → el valor negativo es BUG REAL. Se reporta
   *     como WARNING_REPAIR o CRITICAL_OPERATIONAL según el caso.
   *   - Si la API no tiene info → comportamiento original (regla ciega).
   */
  public static validateStrictlyPositive(
    layer: string, component: string, field: string, value: number
  ): AuditAnomaly | null {
    const finiteError = this.validateFiniteNumber(layer, component, field, value);
    if (finiteError) return finiteError;

    if (value < 0) {
      // [FASE 2] Consulta a Source Code API
      const semantics = this.lookupFieldSemantics(component, field);

      // Si el campo está declarado como firmado en el código fuente,
      // el valor negativo es correcto por diseño.
      if (semantics?.isSigned) {
        return {
          detector: 'ValueAndRangeDetector', category: 3, check_id: '3.7',
          layer, component, field,
          severity: 'INFO',
          operationalSeverity: 'INFO_TRACKING',
          diagnosis: `[SOURCE API] El campo '${field}' está declarado como firmado (signed) en el código fuente de '${component}'. El valor negativo es correcto por diseño matemático.`,
          message: `[3.7-INFO] ${component}.${field} = ${value} (firmado por contrato — verificado en código fuente)`,
          expected: 'Valor firmado (puede ser negativo)',
          actual: value,
          timestamp: new Date().toISOString()
        };
      }

      // Si el campo está declarado como estrictamente positivo → sí es bug real
      if (semantics?.isPositiveOnly) {
        return {
          detector: 'ValueAndRangeDetector', category: 3, check_id: '3.7',
          layer, component, field,
          severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          culprit: component,
          diagnosis: `[SOURCE API] El campo '${field}' está declarado como estrictamente positivo en el código fuente de '${component}'. El valor negativo es un BUG REAL.`,
          message: `[3.7] 🚨 Valor negativo ILEGAL en campo estrictamente positivo '${field}': ${value}`,
          expected: '> 0',
          actual: value,
          timestamp: new Date().toISOString()
        };
      }

      // Fallback: la API no tiene info sobre el campo → comportamiento original
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.7',
        layer, component, field,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        diagnosis: `[SOURCE API] El campo '${field}' no está declarado en el código fuente de '${component}'. No se puede determinar su semántica. Valor negativo reportado por regla ciega.`,
        message: `[3.7] Valor negativo en campo presumiblemente positivo '${field}': ${value}`,
        expected: '> 0',
        actual: value,
        timestamp: new Date().toISOString()
      };
    }

    if (value === 0) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.8',
        layer, component, field, severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Valor CERO en campo que debe ser estrictamente positivo '${field}' (ej. ATR colapsado a 0)`,
        expected: '> 0', actual: 0,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 3.10: Valida que no exista un rango invertido (min > max)
   */
  public static validateMinMaxOrder(
    layer: string, component: string,
    minName: string, minValue: number,
    maxName: string, maxValue: number
  ): AuditAnomaly | null {
    const errMin = this.validateFiniteNumber(layer, component, minName, minValue);
    if (errMin) return errMin;
    const errMax = this.validateFiniteNumber(layer, component, maxName, maxValue);
    if (errMax) return errMax;

    if (minValue > maxValue) {
      return {
        detector: 'ValueAndRangeDetector', category: 3, check_id: '3.10',
        layer, component, field: `${minName}_vs_${maxName}`,
        severity: 'CRITICAL',
        operationalSeverity: 'CRITICAL_OPERATIONAL',
        message: `Rango invertido detectado: ${minName} (${minValue}) > ${maxName} (${maxValue})`,
        expected: `${minName} <= ${maxName}`,
        actual: `${minValue} > ${maxValue}`,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 3.11: Percentil fuera de [0, 100]
   */
  public static validatePercentile(
    layer: string, component: string, field: string, value: number
  ): AuditAnomaly | null {
    const err = this.validateRange(layer, component, field, value, 0.0, 100.0);
    if (err) {
      err.check_id = '3.11';
      err.message = `Percentil fuera del rango [0, 100] en '${field}': ${value}`;
    }
    return err;
  }

  /**
   * Check 3.12: Z-Score fuera de límites teóricos extremos [-10, 10]
   */
  public static validateZScore(
    layer: string, component: string, field: string, value: number
  ): AuditAnomaly | null {
    const err = this.validateRange(layer, component, field, value, -10.0, 10.0);
    if (err) {
      err.check_id = '3.12';
      err.severity = 'WARN';
      err.operationalSeverity = 'WARNING_REPAIR';
      err.message = `Z-Score con valor atípico extremo en '${field}': ${value} (fuera de [-10, 10])`;
    }
    return err;
  }
}