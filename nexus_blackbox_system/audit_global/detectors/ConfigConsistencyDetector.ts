/**
 * ConfigConsistencyDetector.ts
 *
 * DETECTOR — CATEGORÍA 11: CONFIG / CALIBRACIÓN GLOBAL
 * Detecta inconsistencias en la configuración declarada del sistema entre capas y componentes.
 *
 *   11.1  Parámetro declarado pero no usado en ningún motor (dead config)
 *   11.2  Parámetro hardcodeado detectado (valor fijo embebido en output como constante sospechosa)
 *   11.3  Pesos que no suman 1.0 (ya cubierto en Cat. 16.1 — aquí verificación cross-layer)
 *   11.4  Umbral con 2 valores contradictorios en distintos clústeres/componentes
 *   11.5  Configuración inconsistente entre capas (mismo campo con threshold diferente)
 *
 * Referencia profesional:
 *   - IEC 61511 (Functional Safety) — validación de parámetros de configuración
 *   - ITIL v4 Configuration Management — single source of truth
 *   - ISO 9001:2015 §8.5.1 — Control de producción y provisión del servicio
 */

import { AuditAnomaly } from '../core/AuditTypes';

// ─── REGISTRO DE UMBRALES OBSERVADOS POR CAMPO ────────────────────────────────
// key = "fieldName", value = Map<componentId, thresholdValue>
const thresholdRegistry: Map<string, Map<string, number>> = new Map();

// ─── CONSTANTES HARDCODEADAS SOSPECHOSAS ─────────────────────────────────────
// Valores que aparecen demasiado frecuentemente en outputs de motores para ser calculados
const SUSPICIOUS_HARDCODED_VALUES = new Set([1.5, 0.6, 0.7, 0.8, 2.0, 3.0, 1.0, 0.5, 50, 100, 200]);

export class ConfigConsistencyDetector {

  // ── CHECK 11.4 / 11.5: Umbral con valores contradictorios entre componentes ─
  // Se registra cada vez que un componente declara un umbral y se verifica consistencia
  public static registerAndCheckThreshold(
    layer: string,
    componentId: string,
    thresholdFieldName: string,
    thresholdValue: number,
    tolerance: number = 0.05
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(thresholdValue)) return null;

      if (!thresholdRegistry.has(thresholdFieldName)) {
        thresholdRegistry.set(thresholdFieldName, new Map());
      }
      const registry = thresholdRegistry.get(thresholdFieldName)!;
      registry.set(componentId, thresholdValue);

      // Si hay más de un componente registrando este campo, verificar consistencia
      if (registry.size < 2) return null;

      const entries = Array.from(registry.entries());
      for (const [otherComponent, otherValue] of entries) {
        if (otherComponent === componentId) continue;
        const diff = Math.abs(thresholdValue - otherValue);
        if (diff > tolerance) {
          return {
            detector: 'ConfigConsistencyDetector',
            category: 11,
            check_id: '11.4',
            layer,
            component: componentId,
            field: thresholdFieldName,
            severity: 'WARN',
            culprit: `${componentId} vs ${otherComponent}`,
            diagnosis:
              `Umbral inconsistente para '${thresholdFieldName}': ` +
              `'${componentId}' usa ${thresholdValue}, pero '${otherComponent}' usa ${otherValue} ` +
              `(diferencia: ${diff.toFixed(4)}, tolerancia: ±${tolerance}). ` +
              `El mismo concepto de umbral con valores distintos en distintos componentes ` +
              `crea comportamientos asimétricos que son difíciles de depurar. ` +
              `Centralizar los umbrales en un único archivo de configuración (AuditConfig / TradingConfig).`,
            message: `[11.4] Umbral '${thresholdFieldName}' inconsistente: ${componentId}=${thresholdValue} vs ${otherComponent}=${otherValue}`,
            expected: `Mismo umbral en todos los componentes (±${tolerance})`,
            actual: `${componentId}=${thresholdValue}, ${otherComponent}=${otherValue}`,
            timestamp: new Date().toISOString(),
          };
        }
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 11.2: Valor hardcodeado sospechoso en output de motor ────────────
  // Si un campo numérico tiene exactamente el mismo valor "redondo" en muchos ticks
  // es probable que sea una constante hardcodeada y no un valor calculado.
  private static hardcodedCounters: Map<string, { value: number; count: number; total: number }> = new Map();

  public static checkForHardcodedValue(
    layer: string,
    componentId: string,
    field: string,
    value: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;
      if (!SUSPICIOUS_HARDCODED_VALUES.has(value)) return null;

      const key = `${componentId}:${field}:${value}`;
      const counter = this.hardcodedCounters.get(key) ?? { value, count: 0, total: 0 };
      counter.count++;
      counter.total++;
      this.hardcodedCounters.set(key, counter);

      // Requiere mínimo 30 observaciones para emitir el juicio
      if (counter.total < 30) return null;

      const pct = counter.count / counter.total;
      // Si el valor sospechoso aparece > 80% de las veces, es probablemente hardcodeado
      if (pct > 0.8) {
        return {
          detector: 'ConfigConsistencyDetector',
          category: 11,
          check_id: '11.2',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Posible valor hardcodeado en '${field}': el valor ${value} aparece el ${(pct * 100).toFixed(1)}% ` +
            `de ${counter.total} ticks observados. ` +
            `Los valores calculados dinámicamente varían entre ticks; un valor que siempre es ${value} ` +
            `(un número "redondo" sospechoso) sugiere que está hardcodeado en el cuerpo de la función ` +
            `en lugar de leerse de la configuración centralizada o calcularse sobre datos en vivo. ` +
            `Correlacionar con Check 9.1 (señal pegada) para confirmar.`,
          message: `[11.2] Posible hardcode en ${componentId}.${field}: valor=${value} aparece ${(pct * 100).toFixed(1)}% del tiempo`,
          expected: `Campo calculado dinámicamente sobre datos de mercado`,
          actual: `valor fijo ${value} en ${(pct * 100).toFixed(1)}% de ticks`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 11.5: Inconsistencia de configuración entre capas ───────────────
  // Compara el mismo campo de configuración reportado por distintas capas
  public static checkCrossLayerConfigConsistency(
    fieldName: string,
    layerA: string,
    componentA: string,
    valueA: number,
    layerB: string,
    componentB: string,
    valueB: number,
    tolerance: number = 0.01
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) return null;
      const diff = Math.abs(valueA - valueB);
      if (diff > tolerance) {
        return {
          detector: 'ConfigConsistencyDetector',
          category: 11,
          check_id: '11.5',
          layer: `${layerA}/${layerB}`,
          component: `${componentA} vs ${componentB}`,
          field: fieldName,
          severity: 'WARN',
          culprit: `${componentA} o ${componentB}`,
          diagnosis:
            `Configuración inconsistente para '${fieldName}' entre capas: ` +
            `${layerA}/${componentA}=${valueA} vs ${layerB}/${componentB}=${valueB} ` +
            `(diferencia: ${diff.toFixed(4)}). ` +
            `El mismo parámetro de configuración con distintos valores en capas diferentes ` +
            `crea comportamientos imposibles de reproducir y dificulta el debugging. ` +
            `Recomendación: extraer este parámetro a TradingConfig / AuditConfig global.`,
          message: `[11.5] Config inconsistente: '${fieldName}' = ${valueA} en ${layerA} vs ${valueB} en ${layerB}`,
          expected: `Mismo valor en todas las capas (±${tolerance})`,
          actual: `${layerA}: ${valueA}, ${layerB}: ${valueB} (Δ=${diff.toFixed(4)})`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 11.1: Parámetro declarado pero no usado ────────────────────────
  // Detectado cuando un campo de configuración aparece en metadata con un valor
  // fijo que no influye en el output del motor (correlación cero con el output)
  public static checkDeadConfigParameter(
    layer: string,
    componentId: string,
    configField: string,
    configValue: number,
    motorOutput: number
  ): AuditAnomaly | null {
    try {
      // Si el parámetro de config es un entero grande (típico de un período/ventana)
      // y el output del motor no varía con él, es probablemente dead config.
      // Aquí solo hacemos la detección básica: si el config dice "50" pero
      // el output nunca supera 0.1, hay escala inconsistente.
      if (Number.isInteger(configValue) && configValue > 10) {
        if (Math.abs(motorOutput) < 0.001 && motorOutput !== 0) {
          return {
            detector: 'ConfigConsistencyDetector',
            category: 11,
            check_id: '11.1',
            layer,
            component: componentId,
            field: configField,
            severity: 'INFO',
            culprit: componentId,
            diagnosis:
              `Parámetro de configuración posiblemente no usado: '${configField}'=${configValue} ` +
              `pero el output del motor es ${motorOutput} (escala muy diferente). ` +
              `Si '${configField}' es un período/ventana (ej: minPeriod=50), debería influir ` +
              `directamente en el rango del output. Una escala tan distinta puede indicar ` +
              `que el parámetro está declarado en la configuración pero el motor usa ` +
              `un valor hardcodeado diferente internamente.`,
            message: `[11.1] Config '${configField}'=${configValue} con output=${motorOutput} (escala inconsistente)`,
            expected: `Parámetro usado activamente en el cálculo del motor`,
            actual: `config=${configValue}, output=${motorOutput}`,
            timestamp: new Date().toISOString(),
          };
        }
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── AUDITORÍA COMPLETA DE METADATA DE MOTOR (Cat. 11) ────────────────────
  public static auditMotorConfig(
    layer: string,
    motorId: string,
    prediction: any
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!prediction || typeof prediction !== 'object') return anomalies;
      const meta = prediction.metadata ?? {};

      for (const [key, val] of Object.entries(meta)) {
        if (typeof val !== 'number' || !Number.isFinite(val)) continue;

        // Check 11.2: Valor hardcodeado sospechoso
        const hardcodeErr = this.checkForHardcodedValue(layer, motorId, key, val);
        if (hardcodeErr) anomalies.push(hardcodeErr);

        // Check 11.4: Registrar umbrales de confianza para verificar consistencia
        if (key.includes('threshold') || key.includes('umbral') || key.includes('min_') || key.includes('max_')) {
          const threshErr = this.registerAndCheckThreshold(layer, motorId, key, val);
          if (threshErr) anomalies.push(threshErr);
        }
      }

      // Check 11.5: Si el motor reporta su confidence_threshold y hay inconsistencias
      if (meta.confidence_threshold !== undefined && prediction.confidence !== undefined) {
        const cl11_1 = this.checkDeadConfigParameter(
          layer, motorId, 'confidence_threshold', meta.confidence_threshold, prediction.confidence
        );
        if (cl11_1) anomalies.push(cl11_1);
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }
}
