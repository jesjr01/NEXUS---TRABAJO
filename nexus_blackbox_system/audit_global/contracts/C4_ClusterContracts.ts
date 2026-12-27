/**
 * C4_ClusterContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA LOS 22 CLÚSTERES CONTEXTUALES DE CAPA 4
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre los clústeres.
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: el contrato aplicaba validaciones por nombre sin consultar la semántica
 *   declarada de cada campo en el código fuente del clúster.
 *   Ahora consulta SourceCodeAPI.getClusterByName() para verificar si un campo
 *   es firmado (isSigned) o estrictamente positivo.
 *   El check SIGUE reportando (contador de visibilidad). Solo cambia la
 *   clasificación operativa.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { SchemaAndStructureDetector } from '../detectors/SchemaAndStructureDetector';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';
// [FASE 2 — 2026-10-13] Import Source Code API para consultar semántica real
import { SourceCodeAPI } from '../../source_api';

export class C4_ClusterContracts {

  /**
   * [FASE 2 — 2026-10-13] Helper interno: consulta la semántica declarada del campo
   * en el código fuente del clúster.
   */
  private static lookupFieldSemantics(
    clusterName: string,
    field: string
  ): { isSigned: boolean; isPositiveOnly: boolean } | null {
    try {
      const cluster = SourceCodeAPI.getClusterByName(clusterName);
      if (!cluster) return null;
      const fieldDef = cluster.fields.find(f => f.name === field);
      if (!fieldDef) return null;
      return {
        isSigned: fieldDef.isSigned,
        isPositiveOnly: fieldDef.isPositiveOnly,
      };
    } catch {
      return null;
    }
  }

  public static validateCluster(clusterName: string, clusterOutput: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    // Check 2.1 & 2.7: Clúster nulo o vacío
    if (!clusterOutput) {
      anomalies.push({
        detector: 'C4_ClusterContracts',
        category: 2,
        check_id: '2.1',
        layer: 'C4',
        component: clusterName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Clúster ${clusterName} devolvió null o no se ejecutó`,
        expected: 'objeto ClusterOutput válido',
        actual: 'null/undefined',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    if (typeof clusterOutput !== 'object' || Array.isArray(clusterOutput)) {
      anomalies.push({
        detector: 'C4_ClusterContracts',
        category: 2,
        check_id: '2.6',
        layer: 'C4',
        component: clusterName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Clúster ${clusterName} no devolvió un objeto válido`,
        expected: 'object',
        actual: typeof clusterOutput,
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // Check 2.7: Objeto vacío {}
    if (Object.keys(clusterOutput).length === 0) {
      anomalies.push({
        detector: 'C4_ClusterContracts',
        category: 2,
        check_id: '2.7',
        layer: 'C4',
        component: clusterName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Clúster ${clusterName} devolvió un objeto vacío {} sin síntesis calculada`,
        expected: 'objeto con métricas de clúster',
        actual: '{}',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // Check 3.2 & 3.3: Detección de NaN e Infinity en salidas del clúster
    for (const [key, val] of Object.entries(clusterOutput)) {
      if (typeof val === 'number') {
        const numErr = ValueAndRangeDetector.validateFiniteNumber('C4', clusterName, key, val);
        if (numErr) anomalies.push(numErr);

        // [FASE 2 — 2026-10-13] Consulta a Source API para validar semántica real
        const semantics = this.lookupFieldSemantics(clusterName, key);

        // Si el campo es estrictamente positivo y el valor es negativo → BUG REAL
        if (semantics?.isPositiveOnly && val < 0) {
          const posErr = ValueAndRangeDetector.validateStrictlyPositive('C4', clusterName, key, val);
          if (posErr) {
            posErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
            posErr.culprit = clusterName;
            posErr.diagnosis = `[SOURCE API] El campo '${key}' está declarado como estrictamente positivo en el código fuente de '${clusterName}'. El valor ${val} es un BUG REAL.`;
            anomalies.push(posErr);
          }
        }
        // Si el campo es firmado y el valor es negativo → correcto por diseño
        else if (semantics?.isSigned && val < 0) {
          anomalies.push({
            detector: 'C4_ClusterContracts',
            category: 3,
            check_id: '3.7',
            layer: 'C4',
            component: clusterName,
            field: key,
            severity: 'INFO',
            operationalSeverity: 'INFO_TRACKING',
            diagnosis: `[SOURCE API] El campo '${key}' está declarado como firmado (signed) en el código fuente de '${clusterName}'. El valor negativo es correcto por diseño.`,
            message: `[3.7-INFO] ${clusterName}.${key} = ${val} (firmado por contrato)`,
            expected: 'Valor firmado (puede ser negativo)',
            actual: val,
            timestamp: new Date().toISOString()
          });
        }

        // Validación de rangos específicos por campo
        if (key.includes('confidence') || key.includes('probability') || key.includes('score')) {
          if (val < -1.0 || val > 100.0) {
            const rangeErr = ValueAndRangeDetector.validateRange('C4', clusterName, key, val, -1.0, 100.0);
            if (rangeErr) anomalies.push(rangeErr);
          }
        }
      }
    }

    return anomalies;
  }
}