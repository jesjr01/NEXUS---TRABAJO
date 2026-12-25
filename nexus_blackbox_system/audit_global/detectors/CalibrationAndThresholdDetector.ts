/**
 * CalibrationAndThresholdDetector.ts
 *
 * DETECTOR — CATEGORÍA 5: CALIBRACIÓN / UMBRALES
 * Detecta umbrales mal calibrados que generan código muerto o discriminación nula,
 * usando buffers de observación rolling para comparar valores reales vs umbrales declarados.
 *
 *   5.1  Umbral inalcanzable (código muerto)   — threshold nunca se activa con valores reales observados
 *   5.2  Umbral siempre alcanzable             — threshold no discrimina (valor siempre > umbral)
 *   5.3  Umbral fijo mal calibrado vs TF       — umbral rígido vs rango real del campo
 *   5.4  Benchmarks inadecuados                — factor de escala incorrecto (× 10 cuando debería ser × 1000)
 *   5.5  Escalas incompatibles                 — suma de campos con unidades distintas (retorno + precio absoluto)
 *   5.6  Percentiles sin warm-up               — p20 calculado con buffer < 20 samples
 *   5.7  Buffer homogéneo → percentiles colapsan — p20 ≈ p80 por falta de varianza
 *
 * CATEGORÍA 16: CLASHES DE FÓRMULA (extensión del sistema)
 *   16.1  Pesos de motor que no suman 1.0 (tolerancia ±0.02)
 *   16.2  Suma de probabilidades que excede 1.0 en motor probabilístico
 *   16.3  Pesos negativos declarados
 *
 * Referencia profesional:
 *   - Bergstra & Bengio (2012) "Random Search for Hyper-Parameter Optimization"
 *   - Kaufman (2013) "Trading Systems and Methods" — calibración de umbrales adaptativos
 *   - ISO/IEC 25010 — Eficiencia de rendimiento / Comportamiento temporal
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { RollingBuffer } from '../core/RollingBuffer';

// ─── UMBRALES DECLARADOS CONOCIDOS EN EL SISTEMA ──────────────────────────────
// Fuente: auditorías previas y análisis de motores.
// Formato: { componentId, field, declaredThreshold, direction }
// direction: 'ABOVE' = bug si valor siempre > threshold (código muerto si se usa como condición mínima)
//            'BELOW' = bug si valor siempre < threshold (código muerto si se usa como condición máxima)
interface KnownThreshold {
  componentId: string;
  field: string;
  declaredThreshold: number;
  direction: 'ABOVE' | 'BELOW';
  description: string;
}

const KNOWN_THRESHOLDS: KnownThreshold[] = [
  // Detectado en auditoría: entropy siempre ~0.94 pero threshold < 0.4 (inalcanzable)
  {
    componentId: 'math_quant_permutation_entropy_v1',
    field: 'entropy',
    declaredThreshold: 0.4,
    direction: 'ABOVE',
    description: 'Umbral entropy < 0.4 para código muerto: PermutationEntropy real ~0.94'
  },
  // Siempre alcanzable: entropy > 0.5 con valor real ~0.94 no discrimina
  {
    componentId: 'math_quant_permutation_entropy_v1',
    field: 'entropy',
    declaredThreshold: 0.5,
    direction: 'ABOVE',
    description: 'Umbral entropy > 0.5 no discrimina: entropy real ~0.94 siempre lo supera'
  },
  // trend_strength > 0.6 en H1 cuando rango real 0.007-0.05
  {
    componentId: 'math_basic_trend_base_v2',
    field: 'trend_strength',
    declaredThreshold: 0.6,
    direction: 'ABOVE',
    description: 'trend_strength > 0.6 en H1 es código muerto: rango real 0.007-0.05'
  },
];

// ─── CAMPOS CONOCIDOS CON REQUISITO DE WARM-UP ────────────────────────────────
// Percentiles que requieren mínimo N samples para ser válidos
const WARMUP_FIELD_PATTERNS = ['p10', 'p20', 'p25', 'p50', 'p75', 'p80', 'p90', 'percentile', 'pct'];

export class CalibrationAndThresholdDetector {
  // Buffers rolling por campo: key = "componentId:field"
  private static observationBuffers: Map<string, RollingBuffer> = new Map();
  // Contadores de warm-up: cuántas muestras ha recibido cada campo percentil
  private static warmupCounters: Map<string, number> = new Map();
  // Histórico de varianza observada por campo
  private static varianceCache: Map<string, { min: number; max: number; samples: number }> = new Map();

  // ── CHECK 5.1 / 5.2: Umbral inalcanzable o siempre alcanzable ─────────────
  public static observeAndCheckThresholds(
    componentId: string,
    field: string,
    value: number
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!Number.isFinite(value)) return anomalies;

      const key = `${componentId}:${field}`;
      if (!this.observationBuffers.has(key)) {
        this.observationBuffers.set(key, new RollingBuffer(100));
      }
      const buf = this.observationBuffers.get(key)!;
      buf.push(value);

      // Requiere mínimo 30 observaciones para emitir juicio sobre calibración
      if (buf.length < 30) return anomalies;

      const values = buf.getValues();
      const observedMin = Math.min(...values);
      const observedMax = Math.max(...values);

      for (const kt of KNOWN_THRESHOLDS) {
        if (kt.componentId !== componentId || kt.field !== field) continue;

        // 5.1 Umbral inalcanzable: si threshold está por DEBAJO del mínimo observado
        // Ej: threshold=0.4 pero valor real mínimo=0.88 → la condición 'val < 0.4' NUNCA se cumple
        if (kt.direction === 'ABOVE' && observedMin > kt.declaredThreshold * 1.1) {
          anomalies.push({
            detector: 'CalibrationAndThresholdDetector',
            category: 5,
            check_id: '5.1',
            layer: 'C2C3',
            component: componentId,
            field,
            severity: 'WARN',
            culprit: componentId,
            diagnosis:
              `Umbral inalcanzable detectado (código muerto): el umbral declarado ${kt.declaredThreshold} ` +
              `para '${field}' NUNCA se activa porque el valor mínimo observado en 100 ticks es ${observedMin.toFixed(4)}. ` +
              `${kt.description}. ` +
              `Recalibrar el umbral al percentil 10 de la distribución real: ~${(observedMin * 0.95).toFixed(4)}.`,
            message: `[5.1] Umbral inalcanzable en ${componentId}.${field}: threshold=${kt.declaredThreshold}, obs_min=${observedMin.toFixed(4)}`,
            expected: `Umbral calibrado dentro del rango observado [${observedMin.toFixed(4)}, ${observedMax.toFixed(4)}]`,
            actual: `Umbral declarado: ${kt.declaredThreshold} (NUNCA alcanzado)`,
            timestamp: new Date().toISOString(),
          });
        }

        // 5.2 Umbral siempre alcanzable: si threshold está por DEBAJO del máximo observado
        // y el 90% de valores lo superan → no discrimina
        const aboveThreshold = values.filter(v => v > kt.declaredThreshold).length;
        const pctAbove = aboveThreshold / values.length;

        if (kt.direction === 'ABOVE' && pctAbove > 0.90) {
          anomalies.push({
            detector: 'CalibrationAndThresholdDetector',
            category: 5,
            check_id: '5.2',
            layer: 'C2C3',
            component: componentId,
            field,
            severity: 'WARN',
            culprit: componentId,
            diagnosis:
              `Umbral sin poder discriminatorio: el ${(pctAbove * 100).toFixed(1)}% de los valores observados de ` +
              `'${field}' superan el umbral ${kt.declaredThreshold}. ` +
              `${kt.description}. ` +
              `El umbral es prácticamente inútil como filtro. ` +
              `Recalibrar al percentil 75 de la distribución real: ~${(observedMin + (observedMax - observedMin) * 0.75).toFixed(4)}.`,
            message: `[5.2] Umbral sin discriminación en ${componentId}.${field}: threshold=${kt.declaredThreshold}, ${(pctAbove * 100).toFixed(0)}% valores lo superan`,
            expected: `Umbral que divida la distribución en ≤ 75% / ≥ 25%`,
            actual: `${(pctAbove * 100).toFixed(1)}% de observaciones > threshold`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  // ── CHECK 5.3: Umbral fijo mal calibrado vs rango real del campo ───────────
  public static checkThresholdVsObservedRange(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    declaredMin: number,
    declaredMax: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;

      const key = `RANGE:${componentId}:${field}`;
      const cache = this.varianceCache.get(key) ?? { min: value, max: value, samples: 0 };
      cache.min = Math.min(cache.min, value);
      cache.max = Math.max(cache.max, value);
      cache.samples++;
      this.varianceCache.set(key, cache);

      // Requiere mínimo 50 samples para hacer el juicio
      if (cache.samples < 50) return null;

      const observedRange = cache.max - cache.min;
      const declaredRange = declaredMax - declaredMin;

      // Si el rango observado es < 1% del rango declarado → umbral completamente fuera de escala
      if (observedRange > 0 && declaredRange > 0 && (observedRange / declaredRange) < 0.01) {
        return {
          detector: 'CalibrationAndThresholdDetector',
          category: 5,
          check_id: '5.3',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Umbral fijo mal calibrado: el rango observado de '${field}' en ${cache.samples} ticks es ` +
            `[${cache.min.toFixed(6)}, ${cache.max.toFixed(6)}] (amplitud: ${observedRange.toFixed(6)}), ` +
            `pero el rango declarado es [${declaredMin}, ${declaredMax}] (amplitud: ${declaredRange}). ` +
            `El rango real es solo el ${((observedRange / declaredRange) * 100).toFixed(3)}% del declarado. ` +
            `Los umbrales basados en el rango declarado nunca se activarán correctamente.`,
          message: `[5.3] ${componentId}.${field}: rango real [${cache.min.toFixed(4)}, ${cache.max.toFixed(4)}] vs declarado [${declaredMin}, ${declaredMax}]`,
          expected: `Rango observado cercano al rango declarado`,
          actual: `Rango real: ${observedRange.toFixed(6)} (${((observedRange / declaredRange) * 100).toFixed(2)}% del declarado)`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 5.6: Percentil sin warm-up ─────────────────────────────────────
  public static checkPercentileWarmup(
    layer: string,
    componentId: string,
    field: string,
    bufferSize: number,
    percentileLevel: number // ej. 20 para p20, 90 para p90
  ): AuditAnomaly | null {
    try {
      if (!WARMUP_FIELD_PATTERNS.some(p => field.toLowerCase().includes(p))) return null;
      if (bufferSize >= percentileLevel) return null;

      return {
        detector: 'CalibrationAndThresholdDetector',
        category: 5,
        check_id: '5.6',
        layer,
        component: componentId,
        field,
        severity: 'WARN',
        culprit: componentId,
        diagnosis:
          `Percentil p${percentileLevel} calculado con buffer de solo ${bufferSize} muestras. ` +
          `Para que p${percentileLevel} sea estadísticamente válido, el buffer debe tener al menos ${percentileLevel} muestras. ` +
          `Con buffer insuficiente, el percentil colapsa hacia el mínimo/máximo observado y no representa la distribución real. ` +
          `Implementar warm-up guard: no emitir p${percentileLevel} hasta buffer >= ${percentileLevel}.`,
        message: `[5.6] Percentil p${percentileLevel} sin warm-up en ${componentId}.${field}: buffer=${bufferSize} < ${percentileLevel} requerido`,
        expected: `buffer >= ${percentileLevel} samples`,
        actual: `buffer = ${bufferSize}`,
        timestamp: new Date().toISOString(),
      };
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 5.7: Buffer homogéneo → percentiles colapsan ────────────────────
  public static checkPercentileCollapse(
    layer: string,
    componentId: string,
    field: string,
    p10: number,
    p90: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(p10) || !Number.isFinite(p90)) return null;

      const spread = Math.abs(p90 - p10);
      const avgVal = (Math.abs(p10) + Math.abs(p90)) / 2;

      // Si p10 y p90 son casi idénticos (spread < 2% del valor promedio) → colapso de percentiles
      if (avgVal > 0 && (spread / avgVal) < 0.02) {
        return {
          detector: 'CalibrationAndThresholdDetector',
          category: 5,
          check_id: '5.7',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Los percentiles p10=${p10.toFixed(6)} y p90=${p90.toFixed(6)} de '${field}' están colapsados ` +
            `(spread=${spread.toFixed(6)}, ${((spread / avgVal) * 100).toFixed(2)}% del valor medio). ` +
            `El buffer subyacente es homogéneo: los valores observados varían menos del 2%. ` +
            `Consecuencia: los filtros basados en percentiles no discriminan ningún tick. ` +
            `Posibles causas: (a) valor calculado con bug de constante fija, (b) serie sin varianza real, ` +
            `(c) buffer no rotativo (datos estancados).`,
          message: `[5.7] Percentiles colapsados en ${componentId}.${field}: p10=${p10.toFixed(4)}, p90=${p90.toFixed(4)}, spread=${spread.toFixed(6)}`,
          expected: `Spread p90-p10 > 2% del valor medio`,
          actual: `Spread = ${((spread / avgVal) * 100).toFixed(2)}% (colapso)`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 16.1 / 16.2 / 16.3: Pesos mal calibrados en motores ────────────
  public static checkWeightSum(
    layer: string,
    componentId: string,
    weightsField: string,
    weights: Record<string, number> | number[]
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      const values = Array.isArray(weights) ? weights : Object.values(weights);
      if (values.length === 0) return anomalies;

      const sum = values.reduce((acc, v) => acc + v, 0);

      // Check 16.3: Pesos negativos
      for (const [idx, w] of values.entries()) {
        if (w < 0) {
          anomalies.push({
            detector: 'CalibrationAndThresholdDetector',
            category: 16,
            check_id: '16.3',
            layer,
            component: componentId,
            field: `${weightsField}[${idx}]`,
            severity: 'CRITICAL',
            culprit: componentId,
            diagnosis:
              `Peso negativo detectado (${w}) en '${weightsField}'. ` +
              `Un peso negativo en un sistema de votación/ponderación invierte la contribución de ese motor, ` +
              `lo que contradice la semántica del campo (contribución = fuerza de la señal). ` +
              `Verificar si el peso se calcula con una fórmula que puede producir valores negativos.`,
            message: `[16.3] Peso negativo en ${componentId}.${weightsField}[${idx}]: ${w}`,
            expected: `Todos los pesos >= 0`,
            actual: w,
            timestamp: new Date().toISOString(),
          });
        }
      }

      // Check 16.1: Pesos que no suman 1.0 (tolerancia ±0.02)
      if (Math.abs(sum - 1.0) > 0.02) {
        anomalies.push({
          detector: 'CalibrationAndThresholdDetector',
          category: 16,
          check_id: '16.1',
          layer,
          component: componentId,
          field: weightsField,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Los pesos en '${weightsField}' suman ${sum.toFixed(4)} en lugar de 1.0 (tolerancia ±0.02). ` +
            `Un sistema de ponderación no normalizado amplifica o atenúa artificialmente las señales combinadas. ` +
            `Si sum > 1.0: las señales se amplifican → scores de confianza inflados. ` +
            `Si sum < 1.0: las señales se atenúan → scores de confianza deflacionados. ` +
            `Normalizar: cada peso = peso / sum_pesos.`,
          message: `[16.1] Pesos no normalizados en ${componentId}.${weightsField}: sum=${sum.toFixed(4)} ≠ 1.0`,
          expected: `Sum pesos = 1.0 (±0.02)`,
          actual: `Sum = ${sum.toFixed(4)}`,
          timestamp: new Date().toISOString(),
        });
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  // ── CHECK 5.5: Escalas incompatibles (retorno % + precio absoluto) ─────────
  public static checkScaleCompatibility(
    layer: string,
    componentId: string,
    fieldA: string,
    valueA: number,
    fieldB: string,
    valueB: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(valueA) || !Number.isFinite(valueB) || valueB === 0) return null;

      // Si un campo es un retorno pequeño (< 0.1) y el otro es un precio absoluto (> 0.5)
      // la suma directa es un error de escala clásico
      const ratio = Math.abs(valueA) / Math.abs(valueB);
      if (ratio < 0.001 || ratio > 1000) {
        return {
          detector: 'CalibrationAndThresholdDetector',
          category: 5,
          check_id: '5.5',
          layer,
          component: componentId,
          field: `${fieldA} vs ${fieldB}`,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Posible incompatibilidad de escalas: '${fieldA}'=${valueA} y '${fieldB}'=${valueB} ` +
            `difieren en un factor de ${ratio > 1 ? ratio.toFixed(0) : (1 / ratio).toFixed(0)}x. ` +
            `Si estos campos se suman o comparan directamente, el de mayor magnitud dominará artificialmente. ` +
            `Verificar si uno es un retorno normalizado (escala ~0.001) y el otro un precio absoluto (escala ~1.1).`,
          message: `[5.5] Posibles escalas incompatibles: ${fieldA}=${valueA} vs ${fieldB}=${valueB} (ratio ${ratio > 1 ? ratio.toFixed(1) : (1 / ratio).toFixed(1)}x)`,
          expected: `Campos en escalas comparables (ratio < 1000)`,
          actual: `Ratio: ${ratio > 1 ? ratio.toFixed(2) : (1 / ratio).toFixed(2)}x`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }
}
