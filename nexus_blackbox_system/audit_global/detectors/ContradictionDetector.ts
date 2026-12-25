/**
 * CodeLogicDetector.ts
 *
 * DETECTOR — CATEGORÍA 6: LÓGICA DE CÓDIGO (Runtime-Detectable)
 * Detecta bugs de lógica que producen outputs incorrectos en tiempo de ejecución.
 * Los checks estáticos (análisis de AST) están marcados como INFO — requieren auditoría manual.
 *
 *   6.1  || en lugar de ?? — Number(x)||0 convierte 0 legítimo en fallback
 *   6.2  División por constante sin verificar longitud del slice
 *   6.6  Fórmula con signo invertido — Math.abs(z)*−1 donde se esperaba positivo
 *   6.7  Buffer no circular — Array sin .shift() (crecimiento infinito detectado en runtime)
 *   6.8  Output de motor con campo negativo donde se esperaba positivo (señal de signo invertido)
 *
 * Referencia profesional:
 *   - MISRA C/C++ 2012 — Rule 10.1 (operadores en tipos inapropiados)
 *   - CWE-682 "Incorrect Calculation" — Common Weakness Enumeration
 *   - SEI CERT Coding Standard — NUM00-C / NUM03-C
 */

import { AuditAnomaly } from '../core/AuditTypes';

// ─── REGISTRO DE TAMAÑOS DE BUFFER PARA DETECTAR CRECIMIENTO INFINITO ─────────
// key = "componentId:field", value = último tamaño observado
const bufferSizeHistory: Map<string, { lastSize: number; growthTicks: number }> = new Map();

export class CodeLogicDetector {

  // ── CHECK 6.7: Buffer sin límite circular (crecimiento infinito en runtime) ─
  // Se llama cuando un motor expone el tamaño de su buffer interno
  public static checkBufferGrowth(
    layer: string,
    componentId: string,
    field: string,
    currentSize: number,
    maxExpectedSize: number = 500
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(currentSize) || currentSize <= 0) return null;

      const key = `${componentId}:${field}`;
      const history = bufferSizeHistory.get(key) ?? { lastSize: currentSize, growthTicks: 0 };

      if (currentSize > history.lastSize) {
        history.growthTicks++;
      } else {
        history.growthTicks = 0;
      }
      history.lastSize = currentSize;
      bufferSizeHistory.set(key, history);

      // Si el buffer ha crecido 20 ticks consecutivos Y ya superó el límite esperado
      if (currentSize > maxExpectedSize && history.growthTicks >= 20) {
        return {
          detector: 'CodeLogicDetector',
          category: 6,
          check_id: '6.7',
          layer,
          component: componentId,
          field,
          severity: 'CRITICAL',
          culprit: componentId,
          diagnosis:
            `Buffer sin límite circular detectado en '${field}': tamaño actual=${currentSize}, ` +
            `máximo esperado=${maxExpectedSize}, creciendo ${history.growthTicks} ticks consecutivos. ` +
            `Un buffer sin .shift() o sin rotación acumula todos los datos en memoria. ` +
            `En un sistema de trading que procesa miles de ticks, esto provoca memory leak y ` +
            `eventual crash por Out Of Memory (OOM). ` +
            `Implementar buffer circular con tamaño máximo fijo (ej: if (arr.length > MAX) arr.shift()).`,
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
  // Verifica que campos que conceptualmente deben ser positivos no sean negativos
  public static checkSignIntegrity(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    expectedSign: 'POSITIVE' | 'NEGATIVE' | 'SAME_AS',
    referenceField?: string,
    referenceValue?: number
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
        return {
          detector: 'CodeLogicDetector',
          category: 6,
          check_id: '6.6',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Posible signo invertido en fórmula: ${description}. ` +
            `Posibles causas: (a) Math.abs() omitido en un campo que usa diferencias, ` +
            `(b) operación de resta con operandos invertidos (B-A en lugar de A-B), ` +
            `(c) normalización que multiplica por -1 sin documentar, ` +
            `(d) herencia de signo de un Z-Score negativo sin transformación.`,
          message: `[6.6] Posible signo invertido en ${componentId}.${field}: ${description}`,
          expected: `Signo ${expectedSign}${referenceField ? ` (igual a '${referenceField}')` : ''}`,
          actual: value,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 6.1: Fallback || 0 que silencia el valor 0 legítimo ───────────────
  // Se detecta cuando confidence=0 es sospechosamente exacto y frecuente
  public static checkFallbackZeroPattern(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    contextuallyLegitimate: boolean = false
  ): AuditAnomaly | null {
    try {
      // Solo relevante si el valor es exactamente 0
      if (value !== 0) return null;
      // Si 0 es legítimo en este contexto, no reportar
      if (contextuallyLegitimate) return null;

      return {
        detector: 'CodeLogicDetector',
        category: 6,
        check_id: '6.1',
        layer,
        component: componentId,
        field,
        severity: 'INFO',
        culprit: componentId,
        diagnosis:
          `'${field}'=0 puede ser un valor real o un fallback silencioso (||0). ` +
          `El patrón 'Number(x) || 0' convierte un 0 legítimo en fallback cuando x=0. ` +
          `Usar '?? 0' en su lugar para distinguir null/undefined de 0 legítimo. ` +
          `Verificar si este 0 es calculado o es resultado de un fallback encubierto ` +
          `(correlacionar con Check 9.4 si aparece de forma inesperada).`,
        message: `[6.1] Valor 0 en ${componentId}.${field}: verificar si es fallback || 0 o valor calculado legítimo`,
        expected: `Valor calculado o ?? 0 explícito`,
        actual: 0,
        timestamp: new Date().toISOString(),
      };
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 6.2: División sin verificación de longitud del array ──────────────
  // Detecta cuando un campo promedio proviene de un slice potencialmente vacío
  public static checkDivisionBySlice(
    layer: string,
    componentId: string,
    field: string,
    numeratorValue: number,
    sliceLength: number,
    expectedSliceLength: number
  ): AuditAnomaly | null {
    try {
      if (sliceLength <= 0) {
        return {
          detector: 'CodeLogicDetector',
          category: 6,
          check_id: '6.2',
          layer,
          component: componentId,
          field,
          severity: 'CRITICAL',
          culprit: componentId,
          diagnosis:
            `División por slice vacío o de longitud cero en '${field}': sliceLength=${sliceLength}. ` +
            `Si el array está vacío (o .slice() devuelve menos elementos de lo esperado), ` +
            `la división produce NaN o Infinity. ` +
            `Siempre verificar: if (arr.length > 0) antes de dividir por arr.length. ` +
            `O usar una constante fija: arr.slice(-5, -1) / 4 (hardcoded) que falla si hay < 5 elementos.`,
          message: `[6.2] División por slice de longitud ${sliceLength} en ${componentId}.${field} (esperado: ${expectedSliceLength})`,
          expected: `sliceLength = ${expectedSliceLength}`,
          actual: `sliceLength = ${sliceLength}`,
          timestamp: new Date().toISOString(),
        };
      }

      if (sliceLength < expectedSliceLength) {
        return {
          detector: 'CodeLogicDetector',
          category: 6,
          check_id: '6.2',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Slice con menos elementos de lo esperado en '${field}': sliceLength=${sliceLength}, esperado=${expectedSliceLength}. ` +
            `Si el código divide por ${expectedSliceLength} (hardcoded) pero el slice tiene ${sliceLength} elementos, ` +
            `el resultado está mal escalado por factor ${(expectedSliceLength / sliceLength).toFixed(2)}x. ` +
            `Usar arr.length como divisor en lugar de constante fija.`,
          message: `[6.2] Slice insuficiente en ${componentId}.${field}: ${sliceLength} elementos vs ${expectedSliceLength} esperados`,
          expected: `sliceLength >= ${expectedSliceLength}`,
          actual: `sliceLength = ${sliceLength}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── AUDITORÍA COMPLETA DE METADATA DE MOTOR (Cat. 6) ─────────────────────
  // Revisa los campos de metadata del motor buscando patrones de bugs de código
  public static auditMotorMetadataForCodeBugs(
    layer: string,
    motorId: string,
    prediction: any
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!prediction || typeof prediction !== 'object') return anomalies;
      const meta = prediction.metadata ?? {};

      // Check 6.6: ATR, varianza y spread base deben ser positivos (exceptuando Z-Scores como volatility_z)
      for (const key of Object.keys(meta)) {
        const val = meta[key];
        if (typeof val !== 'number' || !Number.isFinite(val)) continue;

        const isSignedMetric = key.includes('z_score') || key.includes('volatility_z') || key.endsWith('_z') || key.includes('z_price');
        if (!isSignedMetric && (key.includes('atr') || key === 'spread' || (key.includes('volatility') && !key.includes('_z')) || key.includes('variance')) && val < 0) {
          const signErr = this.checkSignIntegrity(layer, motorId, key, val, 'POSITIVE');
          if (signErr) anomalies.push(signErr);
        }

        // Check 6.6: stat_distance y z_price deben tener el mismo signo
        if (key === 'stat_distance' && meta.z_price !== undefined) {
          const sameSignErr = this.checkSignIntegrity(layer, motorId, 'stat_distance', val, 'SAME_AS', 'z_price', meta.z_price);
          if (sameSignErr) anomalies.push(sameSignErr);
        }

        // Check 6.7: Detectar buffer_size o history_length excesivo
        if ((key.includes('buffer_size') || key.includes('history_length') || key.includes('window_size')) && val > 5000) {
          const bufErr = this.checkBufferGrowth(layer, motorId, key, val, 2000);
          if (bufErr) anomalies.push(bufErr);
        }
      }

      // Check 6.1: confidence=0 — posible fallback || 0
      if (prediction.confidence === 0) {
        const fallbackErr = this.checkFallbackZeroPattern(layer, motorId, 'confidence', 0, false);
        if (fallbackErr) anomalies.push(fallbackErr);
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }
}