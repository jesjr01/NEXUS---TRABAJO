/**
 * C1_CAEContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA CAPA 1 (CAE - Context Adaptation Engine)
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre el CAE.
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN REFORZADA CON SOURCE CODE API
 *   Motivo: la integración inicial solo consultaba el campo `atr`. Ahora
 *   consulta también `atr_absolute`, `atr_ratio`, `volatility_z` y cualquier
 *   campo numérico del CAE, verificando su semántica declarada en el código
 *   fuente de ContextAdaptationEngineV3.ts.
 *   El check SIGUE reportando (contador de visibilidad). Solo cambia la
 *   clasificación operativa.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { SchemaAndStructureDetector } from '../detectors/SchemaAndStructureDetector';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';
// [FASE 2 — 2026-10-13] Import Source Code API
import { SourceCodeAPI } from '../../source_api';

export class C1_CAEContracts {

  /**
   * [FASE 2 — 2026-10-13] Helper: consulta semántica del campo en el CAE.
   */
  private static lookupCAEFieldSemantics(
    field: string
  ): { isSigned: boolean; isPositiveOnly: boolean } | null {
    try {
      const cae = SourceCodeAPI.getMainCAE();
      if (!cae) return null;
      const fieldDef = cae.fields.find(f => f.name === field);
      if (!fieldDef) return null;
      return {
        isSigned: fieldDef.isSigned,
        isPositiveOnly: fieldDef.isPositiveOnly,
      };
    } catch {
      return null;
    }
  }

  public static validateCAE(caeOutput: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    if (!caeOutput) {
      anomalies.push({
        detector: 'C1_CAEContracts',
        category: 2,
        check_id: '2.1',
        layer: 'C1',
        component: 'ContextAdaptationEngine',
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: 'Salida de CAE es nula o no se ejecutó',
        expected: 'objeto CAE válido',
        actual: 'null/undefined',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // 1. Check Cat 2: Esquema y Enums oficiales del CAE (ContextAdaptationOutputV3)
    anomalies.push(...SchemaAndStructureDetector.evaluate('C1', 'CAE', caeOutput, [
      {
        name: 'market_regime',
        type: 'string',
        required: true,
        allowedEnum: ['TRENDING', 'MEAN_REVERTING', 'RANDOM', 'HIGH_VOLATILITY', 'LOW_VOLATILITY']
      },
      {
        name: 'volatility_regime',
        type: 'string',
        required: true,
        allowedEnum: ['HIGH_VOL', 'NORMAL_VOL', 'LOW_VOL']
      }
    ]));

    // 2. Check Cat 3: Valores numéricos en CAE
    // [FASE 2 — 2026-10-13] Cada campo ahora consulta la semántica real.
    if (caeOutput.volatility_z !== undefined) {
      const zErr = ValueAndRangeDetector.validateZScore('C1', 'CAE', 'volatility_z', caeOutput.volatility_z);
      if (zErr) anomalies.push(zErr);
    }

    // [FASE 2 — 2026-10-13] Campo `atr` con consulta a Source API
    if (caeOutput.atr !== undefined) {
      const semantics = this.lookupCAEFieldSemantics('atr');
      const atrErr = ValueAndRangeDetector.validateStrictlyPositive('C1', 'CAE', 'atr', caeOutput.atr);
      if (atrErr) {
        if (semantics?.isSigned) {
          atrErr.severity = 'INFO';
          atrErr.operationalSeverity = 'INFO_TRACKING';
          atrErr.diagnosis = `[SOURCE API] El campo 'atr' está declarado como firmado (signed) en ContextAdaptationEngineV3. Valor negativo correcto por diseño.`;
        } else if (semantics?.isPositiveOnly) {
          atrErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
          atrErr.diagnosis = `[SOURCE API] El campo 'atr' está declarado como estrictamente positivo en ContextAdaptationEngineV3. Valor negativo es BUG REAL.`;
        }
        anomalies.push(atrErr);
      }
    }

    // [FASE 2 — 2026-10-13] Campo `atr_absolute` con consulta a Source API
    if (caeOutput.atr_absolute !== undefined) {
      const semantics = this.lookupCAEFieldSemantics('atr_absolute');
      const atrAbsErr = ValueAndRangeDetector.validateStrictlyPositive('C1', 'CAE', 'atr_absolute', caeOutput.atr_absolute);
      if (atrAbsErr) {
        if (semantics?.isSigned) {
          atrAbsErr.severity = 'INFO';
          atrAbsErr.operationalSeverity = 'INFO_TRACKING';
          atrAbsErr.diagnosis = `[SOURCE API] El campo 'atr_absolute' está declarado como firmado (signed).`;
        } else if (semantics?.isPositiveOnly) {
          atrAbsErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
          atrAbsErr.diagnosis = `[SOURCE API] El campo 'atr_absolute' está declarado como estrictamente positivo.`;
        }
        anomalies.push(atrAbsErr);
      }
    }

    // [FASE 2 — 2026-10-13] Campo `atr_ratio` con consulta a Source API
    if (caeOutput.atr_ratio !== undefined) {
      const semantics = this.lookupCAEFieldSemantics('atr_ratio');
      if (semantics?.isPositiveOnly && caeOutput.atr_ratio < 0) {
        const ratioErr = ValueAndRangeDetector.validateStrictlyPositive('C1', 'CAE', 'atr_ratio', caeOutput.atr_ratio);
        if (ratioErr) {
          ratioErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
          ratioErr.diagnosis = `[SOURCE API] El campo 'atr_ratio' está declarado como estrictamente positivo. Valor negativo es BUG REAL.`;
          anomalies.push(ratioErr);
        }
      }
    }

    return anomalies;
  }
}