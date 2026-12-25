/**
 * C2C3_MotorContracts.ts
 *
 * CONTRATOS DE SANIDAD PARA LOS 30 MOTORES MATEMÁTICOS DE CAPA 2 Y CAPA 3
 * Aplica Checks de Fase 1 (Categoría 2, Categoría 3, Categoría 12) sobre cada motor.
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: la regla `if (key.includes('atr') || key === 'spread' || ...)` aplicaba
 *   una validación ciega de "campo estrictamente positivo" a CUALQUIER campo cuyo
 *   nombre contuviera 'atr'. Esto incluía Z-Scores del ATR (`z_atr`) que son
 *   firmados por diseño matemático. Resultado: falsos positivos CRITICAL.
 *   Ahora la regla consulta la Source Code API para determinar si el campo es
 *   firmado (isSigned) o estrictamente positivo (isPositiveOnly) antes de reportar.
 *   El check SIGUE reportando (contador de visibilidad). Solo cambia la
 *   clasificación operativa (INFO_TRACKING vs WARNING_REPAIR/CRITICAL_OPERATIONAL).
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { SchemaAndStructureDetector } from '../detectors/SchemaAndStructureDetector';
import { ValueAndRangeDetector } from '../detectors/ValueAndRangeDetector';
// [FASE 2 — 2026-10-13] Import Source Code API para consultar semántica real
import { SourceCodeAPI } from '../../source_api';

export class C2C3_MotorContracts {

  /**
   * [FASE 2 — 2026-10-13] Helper interno: consulta la semántica declarada del campo
   * en el código fuente del motor.
   */
  private static lookupFieldSemantics(
    motorId: string,
    field: string
  ): { isSigned: boolean; isPositiveOnly: boolean } | null {
    try {
      const motor = SourceCodeAPI.getMotorById(motorId);
      if (!motor) return null;
      const fieldDef = motor.fields.find(f => f.name === field);
      if (!fieldDef) return null;
      return {
        isSigned: fieldDef.isSigned,
        isPositiveOnly: fieldDef.isPositiveOnly,
      };
    } catch {
      return null;
    }
  }

  public static validateMotor(motorId: string, prediction: any): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    // Check 2.1 & 2.8: Predicción nula o indefinida
    if (!prediction) {
      anomalies.push({
        detector: 'C2C3_MotorContracts',
        category: 2,
        check_id: '2.1',
        layer: 'C2C3',
        component: motorId,
        severity: 'CRITICAL',
        operationalSeverity: 'WARNING_REPAIR',
        message: `Motor ${motorId} no emitió ninguna predicción (output nulo)`,
        expected: 'ModelPrediction válido',
        actual: 'null/undefined',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    // ── 1. CHECK CAT 2: ESQUEMA BASE DE ModelPrediction ─────────────────────
    anomalies.push(...SchemaAndStructureDetector.evaluate('C2C3', motorId, prediction, [
      {
        name: 'direction',
        type: 'string',
        required: true,
        allowedEnum: ['ALCISTA', 'BAJISTA', 'LATERAL', 'COMPRESSION', 'NEUTRAL']
      },
      {
        name: 'confidence',
        type: 'number',
        required: true
      },
      {
        name: 'metadata',
        type: 'object',
        required: true
      }
    ]));

    // ── 2. CHECK CAT 3: RANGO DE CONFIANZA ([0, 100] o [0, 1]) ───────────────
    if (prediction.confidence !== undefined) {
      const confErr = ValueAndRangeDetector.validateRange('C2C3', motorId, 'confidence', prediction.confidence, 0.0, 100.0);
      if (confErr) {
        confErr.check_id = '3.6';
        anomalies.push(confErr);
      }
    }

    // ── 3. CHECK CAT 3: DETECCIÓN RIGUROSA DE NaN E INFINITY EN METADATA ─────
    if (prediction.metadata && typeof prediction.metadata === 'object') {
      // Check 2.2: model_type debe ser string
      if (prediction.metadata.model_type !== undefined) {
        if (typeof prediction.metadata.model_type !== 'string') {
          anomalies.push({
            detector: 'C2C3_MotorContracts',
            category: 2,
            check_id: '2.2',
            layer: 'C2C3',
            component: motorId,
            field: 'model_type',
            severity: 'CRITICAL',
            operationalSeverity: 'WARNING_REPAIR',
            message: `model_type en ${motorId} debe ser string, recibido ${typeof prediction.metadata.model_type}`,
            expected: 'string',
            actual: typeof prediction.metadata.model_type,
            timestamp: new Date().toISOString()
          });
        }
      }

      // Escaneo recursivo de todos los números en metadata
      for (const [key, val] of Object.entries(prediction.metadata)) {
        if (typeof val === 'number') {
          // Check 3.2, 3.3, 3.4, 3.5: NaN, Infinity, null, undefined
          const numErr = ValueAndRangeDetector.validateFiniteNumber('C2C3', motorId, key, val);
          if (numErr) anomalies.push(numErr);

          // [FASE 2 — 2026-10-13] Check 3.7 & 3.8 con consulta a Source Code API.
          // Regla ciega original: si el nombre contiene 'atr', 'spread', 'volatility'
          // o 'variance' → debe ser > 0. Ahora consultamos la semántica real.
          const fieldNameMatchesBlindPattern =
            key.includes('atr') ||
            key === 'spread' ||
            (key.includes('volatility') && !key.includes('_z')) ||
            key.includes('variance');

          if (fieldNameMatchesBlindPattern && val <= 0) {
            // Consulta a la Source API: ¿es firmado por diseño o estrictamente positivo?
            const semantics = this.lookupFieldSemantics(motorId, key);

            if (semantics?.isSigned) {
              // El campo es firmado por contrato → valor negativo es correcto.
              // Se reporta como INFO_TRACKING (contador de visibilidad).
              anomalies.push({
                detector: 'C2C3_MotorContracts',
                category: 3,
                check_id: '3.7',
                layer: 'C2C3',
                component: motorId,
                field: key,
                severity: 'INFO',
                operationalSeverity: 'INFO_TRACKING',
                diagnosis: `[SOURCE API] El campo '${key}' está declarado como firmado (signed) en el código fuente de '${motorId}'. El valor ${val} es correcto por diseño matemático.`,
                message: `[3.7-INFO] ${motorId}.${key} = ${val} (firmado por contrato)`,
                expected: 'Valor firmado (puede ser negativo)',
                actual: val,
                timestamp: new Date().toISOString()
              });
            } else if (semantics?.isPositiveOnly) {
              // El campo debe ser estrictamente positivo → bug real.
              const posErr = ValueAndRangeDetector.validateStrictlyPositive('C2C3', motorId, key, val);
              if (posErr) {
                posErr.operationalSeverity = 'CRITICAL_OPERATIONAL';
                posErr.culprit = motorId;
                posErr.diagnosis = `[SOURCE API] El campo '${key}' está declarado como estrictamente positivo en el código fuente de '${motorId}'. El valor ${val} es un BUG REAL.`;
                anomalies.push(posErr);
              }
            } else {
              // La API no tiene info sobre el campo → comportamiento original (regla ciega).
              const posErr = ValueAndRangeDetector.validateStrictlyPositive('C2C3', motorId, key, val);
              if (posErr) {
                posErr.operationalSeverity = 'WARNING_REPAIR';
                posErr.diagnosis = `[SOURCE API] El campo '${key}' no está declarado en el código fuente de '${motorId}'. Semántica desconocida. Valor negativo reportado por regla ciega.`;
                anomalies.push(posErr);
              }
            }
          }

          // Check 3.12: Z-Scores dentro de [-10, 10]
          if (key.includes('z_score') || key === 'z_price' || key === 'volatility_z') {
            const zErr = ValueAndRangeDetector.validateZScore('C2C3', motorId, key, val);
            if (zErr) anomalies.push(zErr);
          }

          // Check 3.1 & 3.6: Probabilidades y ratios normalizados
          if (key === 'probability' || key === 'normalized_probability') {
            const probErr = ValueAndRangeDetector.validateProbability('C2C3', motorId, key, val);
            if (probErr) anomalies.push(probErr);
          }
          if (key === 'imbalance' || key === 'order_flow_imbalance') {
            const imbErr = ValueAndRangeDetector.validateRange('C2C3', motorId, key, val, -1.0, 1.0);
            if (imbErr) anomalies.push(imbErr);
          }
        }
      }
    }

    return anomalies;
  }
}