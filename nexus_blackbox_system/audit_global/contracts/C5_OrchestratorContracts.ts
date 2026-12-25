/**
 * C5_OrchestratorContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA LOS 6 ORQUESTADORES DE CAPA 5
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre los orquestadores.
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: el contrato aplicaba `validateFiniteNumber` y validaciones de rango
 *   sin consultar la semántica declarada de cada campo en el código fuente del
 *   orquestador. Ahora consulta SourceCodeAPI.getOrchestratorByName() para
 *   verificar si un campo es firmado (isSigned) o estrictamente positivo.
 *   El check SIGUE reportando (contador de visibilidad). Solo cambia la
 *   clasificación operativa.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';
// [FASE 2 — 2026-10-13] Import Source Code API para consultar semántica real
import { SourceCodeAPI } from '../../source_api';

export class C5_OrchestratorContracts {

  /**
   * [FASE 2 — 2026-10-13] Helper interno: consulta la semántica declarada del campo
   * en el código fuente del orquestador.
   */
  private static lookupFieldSemantics(
    orchestratorName: string,
    field: string
  ): { isSigned: boolean; isPositiveOnly: boolean } | null {
    try {
      const orchestrator = SourceCodeAPI.getOrchestratorByName(orchestratorName);
      if (!orchestrator) return null;
      const fieldDef = orchestrator.fields.find(f => f.name === field);
      if (!fieldDef) return null;
      return {
        isSigned: fieldDef.isSigned,
        isPositiveOnly: fieldDef.isPositiveOnly,
      };
    } catch {
      return null;
    }
  }

  public static validateOrchestrator(orchestratorName: string, output: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    // Check 2.1 & 2.7: Orquestador nulo o vacío
    if (!output) {
      anomalies.push({
        detector: 'C5_OrchestratorContracts',
        category: 2,
        check_id: '2.1',
        layer: 'C5',
        component: orchestratorName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Orquestador ${orchestratorName} devolvió null o no se ejecutó`,
        expected: 'objeto OrchestratorOutput válido',
        actual: 'null/undefined',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    if (typeof output !== 'object' || Array.isArray(output)) {
      anomalies.push({
        detector: 'C5_OrchestratorContracts',
        category: 2,
        check_id: '2.6',
        layer: 'C5',
        component: orchestratorName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Orquestador ${orchestratorName} no emitió un objeto válido`,
        expected: 'object',
        actual: typeof output,
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // Check 2.7: Objeto vacío {}
    if (Object.keys(output).length === 0) {
      anomalies.push({
        detector: 'C5_OrchestratorContracts',
        category: 2,
        check_id: '2.7',
        layer: 'C5',
        component: orchestratorName,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Orquestador ${orchestratorName} emitió un objeto vacío {}`,
        expected: 'objeto con metadata unificada',
        actual: '{}',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // Check 3.2 & 3.3: Detección de NaN e Infinity en campos numéricos
    for (const [key, val] of Object.entries(output)) {
      if (typeof val === 'number') {
        const numErr = ValueAndRangeDetector.validateFiniteNumber('C5', orchestratorName, key, val);
        if (numErr) anomalies.push(numErr);

        // [FASE 2 — 2026-10-13] Consulta a Source API para validar semántica real
        // de los campos numéricos del orquestador.
        const semantics = this.lookupFieldSemantics(orchestratorName, key);

        // Si el campo está declarado como estrictamente positivo y el valor
        // es negativo → BUG REAL. Se reporta como CRITICAL_OPERATIONAL.
        if (semantics?.isPositiveOnly && val < 0) {
          const posErr = ValueAndRangeDetector.validateStrictlyPositive('C5', orchestratorName, key, val);
          if (posErr) {
            posErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
            posErr.culprit = orchestratorName;
            posErr.diagnosis = `[SOURCE API] El campo '${key}' está declarado como estrictamente positivo en el código fuente de '${orchestratorName}'. El valor ${val} es un BUG REAL.`;
            anomalies.push(posErr);
          }
        }
        // Si el campo está declarado como firmado y el valor es negativo → correcto por diseño.
        // Se reporta como INFO_TRACKING (contador de visibilidad).
        else if (semantics?.isSigned && val < 0) {
          anomalies.push({
            detector: 'C5_OrchestratorContracts',
            category: 3,
            check_id: '3.7',
            layer: 'C5',
            component: orchestratorName,
            field: key,
            severity: 'INFO',
            operationalSeverity: 'INFO_TRACKING',
            diagnosis: `[SOURCE API] El campo '${key}' está declarado como firmado (signed) en el código fuente de '${orchestratorName}'. El valor negativo es correcto por diseño.`,
            message: `[3.7-INFO] ${orchestratorName}.${key} = ${val} (firmado por contrato)`,
            expected: 'Valor firmado (puede ser negativo)',
            actual: val,
            timestamp: new Date().toISOString()
          });
        }

        // Validación de rangos específicos por campo
        if (key.includes('confidence') || key.includes('probability') || key.includes('score')) {
          if (val < -1.0 || val > 100.0) {
            const rangeErr = ValueAndRangeDetector.validateRange('C5', orchestratorName, key, val, -1.0, 100.0);
            if (rangeErr) anomalies.push(rangeErr);
          }
        }
      }
    }

    return anomalies;
  }
}