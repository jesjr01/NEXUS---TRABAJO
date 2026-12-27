/**
 * CodeLogicDetector.ts
 *
 * DETECTOR — CATEGORÍA 6: LÓGICA DE CÓDIGO (Runtime-Detectable)
 * Detecta bugs de lógica que producen outputs incorrectos en tiempo de ejecución.
 *
 *   6.1  || en lugar de ?? — Number(x)||0 convierte 0 legítimo en fallback
 *   6.2  División por constante sin verificar longitud del slice
 *   6.6  Fórmula con signo invertido — Math.abs(z)*−1 donde se esperaba positivo
 *   6.7  Buffer no circular — Array sin .shift() (crecimiento infinito detectado en runtime)
 *   6.8  Output de motor con campo negativo donde se esperaba positivo
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: el check 6.6 reportaba falsos positivos cuando un campo es un Z-Score
 *   firmado por diseño matemático (ej. z_atr = -0.879). La regla ciega
 *   `key.endsWith('_z')` no capturaba `z_atr` (empieza con z_, no termina).
 *   Ahora se consulta la Source Code API para determinar si el campo está
 *   declarado como firmado (signed) en el código fuente del motor.
 *   El check SIGUE reportando (contador de visibilidad). Solo se clasifica
 *   con `operationalSeverity: 'INFO_TRACKING'` en lugar de WARNING.
 */

import { AuditAnomaly } from '../core/AuditTypes';
// [FASE 2 — 2026-10-13] Import Source Code API para consultar semántica real
import { SourceCodeAPI } from '../../source_api';

// ─── REGISTRO DE TAMAÑOS DE BUFFER PARA DETECTAR CRECIMIENTO INFINITO ─────────
const bufferSizeHistory: Map<string, { lastSize: number; growthTicks: number }> = new Map();

export class CodeLogicDetector {

  // ── CHECK 6.7: Buffer sin límite circular ──────────────────────────────────
  public static checkBufferGrowth(
    layer: string, componentId: string, field: string,
    currentSize: number, maxExpectedSize: number = 500
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(currentSize) || currentSize <= 0) return null;
      const key = `${componentId}:${field}`;
      const history = bufferSizeHistory.get(key) ?? { lastSize: currentSize, growthTicks: 0 };
      if (currentSize > history.lastSize) history.growthTicks++;
      else history.growthTicks = 0;
      history.lastSize = currentSize;
      bufferSizeHistory.set(key, history);

      if (currentSize > maxExpectedSize && history.growthTicks >= 20) {
        return {
          detector: 'CodeLogicDetector', category: 6, check_id: '6.7',
          layer, component: componentId, field, severity: 'CRITICAL',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: componentId,
          diagnosis: `Buffer sin límite circular detectado en '${field}': tamaño actual=${currentSize}, máximo esperado=${maxExpectedSize}, creciendo ${history.growthTicks} ticks consecutivos.`,
          message: `[6.7] Memory leak: buffer '${componentId}.${field}' tiene ${currentSize} elementos y sigue creciendo (${history.growthTicks} ticks)`,
          expected: `Buffer limitado a <= ${maxExpectedSize} elementos`,
          actual: `${currentSize} elementos y creciendo`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 6.6 / 6.8: Signo incorrecto en campo numérico firmado ────────────
  public static checkSignIntegrity(
    layer: string, componentId: string, field: string, value: number,
    expectedSign: 'POSITIVE' | 'NEGATIVE' | 'SAME_AS',
    referenceField?: string, referenceValue?: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;
      let isWrong = false;
      let description = '';

      if (expectedSign === 'POSITIVE' && value < 0) {
        isWrong = true;
        description = `'${field}'=${value.toFixed(6)} es negativo pero conceptualmente debe ser positivo`;
      } else if (expectedSign === 'NEGATIVE' && value > 0) {
        isWrong = true;
        description = `'${field}'=${value.toFixed(6)} es positivo pero conceptualmente debe ser negativo`;
      } else if (expectedSign === 'SAME_AS' && referenceField && referenceValue !== undefined) {
        if (Number.isFinite(referenceValue) && Math.sign(value) !== Math.sign(referenceValue) && value !== 0 && referenceValue !== 0) {
          isWrong = true;
          description = `'${field}'=${value.toFixed(6)} tiene signo OPUESTO a '${referenceField}'=${referenceValue.toFixed(6)}`;
        }
      }

      if (isWrong) {
        // [FASE 2 — 2026-10-13] Consulta a Source Code API antes de reportar
        let isSignedBySource = false;
        try {
          const motor = SourceCodeAPI.getMotorById(componentId);
          if (motor) {
            const fieldDef = motor.fields.find(f => f.name === field);
            if (fieldDef?.isSigned) isSignedBySource = true;
          }
        } catch { /* fail-silent — Source API opcional */ }

        // Si el campo está declarado como firmado por la API, el signo negativo
        // es correcto por diseño. Se degrada a INFO_TRACKING (contador de visibilidad).
        const severity = isSignedBySource ? 'INFO' : 'WARN';
        const opSeverity = isSignedBySource ? 'INFO_TRACKING' : 'WARNING_REPAIR';

        return {
          detector: 'CodeLogicDetector', category: 6, check_id: '6.6',
          layer, component: componentId, field, severity,
          operationalSeverity: opSeverity,
          culprit: componentId,
          diagnosis:
            `Posible signo invertido en fórmula: ${description}. ` +
            (isSignedBySource
              ? `[SOURCE API] El campo está declarado como firmado (signed) en el código fuente del motor. El valor negativo es correcto por diseño.`
              : `Posibles causas: (a) Math.abs() omitido, (b) resta con operandos invertidos, (c) normalización que multiplica por -1 sin documentar.`),
          message: `[6.6] ${isSignedBySource ? 'INFO' : 'Posible signo invertido'}: ${componentId}.${field} = ${value}`,
          expected: isSignedBySource ? `Valor firmado (puede ser negativo)` : `Signo ${expectedSign}`,
          actual: value,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 6.1: Fallback || 0 que silencia el valor 0 legítimo ───────────────
  public static checkFallbackZeroPattern(
    layer: string, componentId: string, field: string,
    value: number, contextuallyLegitimate: boolean = false
  ): AuditAnomaly | null {
    try {
      if (value !== 0) return null;
      if (contextuallyLegitimate) return null;
      return {
        detector: 'CodeLogicDetector', category: 6, check_id: '6.1',
        layer, component: componentId, field, severity: 'INFO',
        operationalSeverity: 'INFO_TRACKING',
        culprit: componentId,
        diagnosis: `'${field}'=0 puede ser valor real o fallback silencioso (||0).`,
        message: `[6.1] Valor 0 en ${componentId}.${field}`,
        expected: `Valor calculado o ?? 0 explícito`,
        actual: 0,
        timestamp: new Date().toISOString(),
      };
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 6.2: División sin verificación de longitud del array ──────────────
  public static checkDivisionBySlice(
    layer: string, componentId: string, field: string,
    numeratorValue: number, sliceLength: number, expectedSliceLength: number
  ): AuditAnomaly | null {
    try {
      if (sliceLength <= 0) {
        return {
          detector: 'CodeLogicDetector', category: 6, check_id: '6.2',
          layer, component: componentId, field, severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          culprit: componentId,
          diagnosis: `División por slice vacío en '${field}': sliceLength=${sliceLength}.`,
          message: `[6.2] División por slice de longitud ${sliceLength} en ${componentId}.${field}`,
          expected: `sliceLength = ${expectedSliceLength}`,
          actual: `sliceLength = ${sliceLength}`,
          timestamp: new Date().toISOString(),
        };
      }
      if (sliceLength < expectedSliceLength) {
        return {
          detector: 'CodeLogicDetector', category: 6, check_id: '6.2',
          layer, component: componentId, field, severity: 'WARN',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: componentId,
          diagnosis: `Slice insuficiente en '${field}': ${sliceLength} vs ${expectedSliceLength}.`,
          message: `[6.2] Slice insuficiente en ${componentId}.${field}`,
          expected: `sliceLength >= ${expectedSliceLength}`,
          actual: `sliceLength = ${sliceLength}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── AUDITORÍA COMPLETA DE METADATA DE MOTOR (Cat. 6) ─────────────────────
  public static auditMotorMetadataForCodeBugs(
    layer: string, motorId: string, prediction: any
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!prediction || typeof prediction !== 'object') return anomalies;
      const meta = prediction.metadata ?? {};

      // ── Check 6.6/6.8: Signo ────────────────────────────────────────────
      for (const key of Object.keys(meta)) {
        const val = meta[key];
        if (typeof val !== 'number' || !Number.isFinite(val)) continue;

        // [FASE 2 — 2026-10-13] Consulta a Source Code API para determinar semántica real
        let isSignedBySource = false;
        let isPositiveOnlyBySource = false;
        try {
          const motor = SourceCodeAPI.getMotorById(motorId);
          if (motor) {
            const fieldDef = motor.fields.find(f => f.name === key);
            if (fieldDef) {
              isSignedBySource = fieldDef.isSigned;
              isPositiveOnlyBySource = fieldDef.isPositiveOnly;
            }
          }
        } catch { /* fail-silent */ }

        // Regla: si la API dice que es firmado → puede ser negativo. No reportar.
        // Si la API dice que debe ser positivo → reportar si es negativo.
        // Si la API no tiene info → aplicar regla por nombre (fallback ciego).
        const isSignedMetric = isSignedBySource ||
          key.includes('z_score') || key.includes('volatility_z') ||
          key.endsWith('_z') || key.startsWith('z_') ||
          key.includes('z_price');

        const shouldBePositive = isPositiveOnlyBySource || (
          !isSignedMetric && (
            key === 'atr' || key === 'atr_absolute' ||
            key === 'spread' ||
            (key.includes('volatility') && !key.includes('_z')) ||
            key.includes('variance')
          )
        );

        if (shouldBePositive && val < 0) {
          const signErr = this.checkSignIntegrity(layer, motorId, key, val, 'POSITIVE');
          if (signErr) anomalies.push(signErr);
        }

        // Check 6.6: stat_distance y z_price deben tener el mismo signo
        if (key === 'stat_distance' && meta.z_price !== undefined) {
          const sameSignErr = this.checkSignIntegrity(layer, motorId, 'stat_distance', val, 'SAME_AS', 'z_price', meta.z_price);
          if (sameSignErr) anomalies.push(sameSignErr);
        }

        // Check 6.7: Buffer
        if ((key.includes('buffer_size') || key.includes('history_length') || key.includes('window_size')) && val > 5000) {
          const bufErr = this.checkBufferGrowth(layer, motorId, key, val, 2000);
          if (bufErr) anomalies.push(bufErr);
        }
      }

      // Check 6.1: confidence=0
      if (prediction.confidence === 0) {
        const fallbackErr = this.checkFallbackZeroPattern(layer, motorId, 'confidence', 0, false);
        if (fallbackErr) anomalies.push(fallbackErr);
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }
}