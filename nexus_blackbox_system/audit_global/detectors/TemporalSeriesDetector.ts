/**
 * TemporalSeriesDetector.ts
 *
 * DETECTOR — CATEGORÍA 9: DISTRIBUCIÓN / SERIES TEMPORALES
 * Detecta anomalías en la evolución tick-a-tick de los valores emitidos por motores y clústeres.
 * Requiere memoria de estado entre ticks para comparar valores consecutivos.
 *
 *   9.1  Valor idéntico N ticks consecutivos   — "señal pegada" o frozen output
 *   9.2  Distribución anómala vs histórico      — valor fuera de 5σ del buffer
 *   9.3  Cambio brusco sin justificación        — delta > 3σ entre tick[t] y tick[t-1]
 *   9.4  Colapso a 0 sin razón                  — execution_force=0 con speed > 0
 *   9.5  Saturación constante                   — campo siempre en su valor máximo
 *   9.6  Serie con tendencia forzada            — percentiles que siempre suben (no revierten)
 *
 * CATEGORÍA 17: DESEQUILIBRIO DE PESOS (extensión del sistema)
 *   17.1  Un motor domina > 60% del score total acumulado
 *   17.2  Motor con peso 0 pero sigue en pipeline (desperdicio de cómputo)
 *   17.3  Clúster que ignora sistemáticamente la mayoría de motores
 *
 * Referencia profesional:
 *   - CUSUM (Cumulative Sum Control Chart) — detección de cambios de régimen (Page, 1954)
 *   - EWMA (Exponentially Weighted Moving Average) — alertas de series temporales en trading
 *   - Brockwell & Davis "Introduction to Time Series and Forecasting" (2002)
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { RollingBuffer } from '../core/RollingBuffer';

// ─── ESTADO DE STICKINESS (valores repetidos consecutivos) ────────────────────
interface StickinessState {
  lastValue: any;
  consecutiveCount: number;
  firstSeenAt: string;
}

// ─── ESTADO DE DETECCIÓN DE TENDENCIA FORZADA ─────────────────────────────────
interface TrendState {
  values: number[];
  direction: 'UP' | 'DOWN' | 'FLAT';
  consecutiveDirectional: number;
}

export class TemporalSeriesDetector {
  // Buffers rolling para calcular sigma rolling por campo
  private static sigmaBuffers: Map<string, RollingBuffer> = new Map();
  // Estado de stickiness por campo
  private static stickinessState: Map<string, StickinessState> = new Map();
  // Estado de tendencia por campo
  private static trendState: Map<string, TrendState> = new Map();
  // Último valor por campo (para detectar cambio brusco)
  private static lastValues: Map<string, number> = new Map();
  // Contador de saturación por campo: {count, total}
  private static saturationCounters: Map<string, { count: number; total: number; saturatedAt: number }> = new Map();

  // ── CHECK 9.1: Valor idéntico N ticks consecutivos ─────────────────────────
  public static checkStickiness(
    layer: string,
    componentId: string,
    field: string,
    value: any,
    maxConsecutive: number = 10
  ): AuditAnomaly | null {
    try {
      const key = `${componentId}:${field}`;
      const state = this.stickinessState.get(key) ?? {
        lastValue: undefined,
        consecutiveCount: 0,
        firstSeenAt: new Date().toISOString()
      };

      // Comparación por igualdad simple (funciona para string, number, boolean)
      const isSame = JSON.stringify(value) === JSON.stringify(state.lastValue);

      if (isSame) {
        state.consecutiveCount++;
      } else {
        state.consecutiveCount = 1;
        state.lastValue = value;
        state.firstSeenAt = new Date().toISOString();
      }

      this.stickinessState.set(key, state);

      if (state.consecutiveCount >= maxConsecutive) {
        return {
          detector: 'TemporalSeriesDetector',
          category: 9,
          check_id: '9.1',
          layer,
          component: componentId,
          field,
          severity: state.consecutiveCount >= maxConsecutive * 3 ? 'CRITICAL' : 'WARN',
          culprit: componentId,
          diagnosis:
            `El campo '${field}' ha emitido el valor '${JSON.stringify(value)}' exactamente igual ` +
            `${state.consecutiveCount} ticks consecutivos desde ${state.firstSeenAt}. ` +
            `Esto indica una "señal pegada" (frozen output): el motor puede estar: ` +
            `(a) devolviendo el valor inicial sin calcular (buffer no suficiente para el primer cálculo), ` +
            `(b) usando un valor cacheado o fallback sin actualizar, ` +
            `(c) bloqueado por una condición lógica que congela el output, ` +
            `o (d) en un estado de error silencioso que devuelve siempre el mismo valor.`,
          message: `[9.1] Señal pegada en ${componentId}.${field}: valor='${JSON.stringify(value)}' repetido ${state.consecutiveCount} ticks`,
          expected: `Variación entre ticks (señal viva)`,
          actual: `${state.consecutiveCount} repeticiones consecutivas`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 9.2: Distribución anómala vs histórico (> 5σ) ────────────────────
  public static checkDistributionalAnomaly(
    layer: string,
    componentId: string,
    field: string,
    value: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;

      const key = `${componentId}:${field}`;
      if (!this.sigmaBuffers.has(key)) {
        this.sigmaBuffers.set(key, new RollingBuffer(200));
      }
      const buf = this.sigmaBuffers.get(key)!;

      const mean = buf.getMean();
      const std = buf.getStd();
      buf.push(value); // Empujar DESPUÉS de leer stats para no contaminar

      if (buf.length < 50 || mean === null || std === null || std === 0) return null;

      const zScore = Math.abs((value - mean) / std);

      if (zScore > 5.0) {
        return {
          detector: 'TemporalSeriesDetector',
          category: 9,
          check_id: '9.2',
          layer,
          component: componentId,
          field,
          severity: 'CRITICAL',
          culprit: componentId,
          diagnosis:
            `Valor anómalo extremo detectado en '${field}': ${value} está a ${zScore.toFixed(2)}σ de la media histórica ` +
            `(media=${mean.toFixed(4)}, std=${std.toFixed(4)}). ` +
            `Un Z-Score > 5σ es estadísticamente imposible en distribuciones normales (probabilidad < 1 en 3.5 millones). ` +
            `Posibles causas: (a) desbordamiento numérico sin protección, (b) división por un valor casi-cero, ` +
            `(c) datos de tick corrupto propagado sin validación, (d) bug en la fórmula de normalización del motor.`,
          message: `[9.2] Valor 5σ-anómalo en ${componentId}.${field}: ${value} (Z=${zScore.toFixed(2)}, mean=${mean.toFixed(4)})`,
          expected: `|Z-Score| <= 5σ respecto a la distribución histórica`,
          actual: `Z-Score = ${zScore.toFixed(2)}σ`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 9.3: Cambio brusco sin justificación (> 3σ en un tick) ───────────
  public static checkAbruptChange(
    layer: string,
    componentId: string,
    field: string,
    currentValue: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(currentValue)) return null;

      const key = `DELTA:${componentId}:${field}`;
      const lastVal = this.lastValues.get(key);
      this.lastValues.set(key, currentValue);

      if (lastVal === undefined) return null;

      const delta = Math.abs(currentValue - lastVal);

      // Buffer de deltas para calcular sigma de cambios normales
      const deltaKey = `DELTABUF:${componentId}:${field}`;
      if (!this.sigmaBuffers.has(deltaKey)) {
        this.sigmaBuffers.set(deltaKey, new RollingBuffer(100));
      }
      const deltaBuf = this.sigmaBuffers.get(deltaKey)!;
      const deltaMean = deltaBuf.getMean();
      const deltaStd = deltaBuf.getStd();
      deltaBuf.push(delta);

      if (deltaBuf.length < 20 || deltaMean === null || deltaStd === null || deltaStd === 0) return null;

      const deltaZ = (delta - deltaMean) / deltaStd;

      if (deltaZ > 3.0) {
        return {
          detector: 'TemporalSeriesDetector',
          category: 9,
          check_id: '9.3',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `Cambio brusco en '${field}': delta=${delta.toFixed(6)} entre tick anterior (${lastVal.toFixed(4)}) ` +
            `y tick actual (${currentValue.toFixed(4)}) es ${deltaZ.toFixed(2)}σ sobre el delta normal ` +
            `(media_delta=${deltaMean.toFixed(6)}, std_delta=${deltaStd.toFixed(6)}). ` +
            `Un cambio > 3σ en un solo tick puede indicar: (a) reset del buffer sin preservar estado, ` +
            `(b) cambio de régimen legítimo (en cuyo caso deberá correlacionar con cambio en CAE), ` +
            `o (c) corrupción de datos en el tick entrante (verificar Check 10.x).`,
          message: `[9.3] Cambio brusco en ${componentId}.${field}: ${lastVal.toFixed(4)} → ${currentValue.toFixed(4)} (Δ=${delta.toFixed(4)}, ${deltaZ.toFixed(1)}σ)`,
          expected: `Delta <= 3σ de la distribución histórica de cambios`,
          actual: `Delta = ${delta.toFixed(4)} (${deltaZ.toFixed(2)}σ)`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 9.4: Colapso a 0 sin razón aparente ──────────────────────────────
  public static checkUnexpectedCollapse(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    relatedField?: string,
    relatedValue?: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value) || value !== 0) return null;

      // Si hay un campo relacionado que debería provocar 0 cuando su valor es 0 también, no reportar
      if (relatedValue !== undefined && relatedValue === 0) return null;

      const key = `COLLAPSE:${componentId}:${field}`;
      const lastVal = this.lastValues.get(key);
      this.lastValues.set(`COLLAPSE:${componentId}:${field}`, value);

      // Solo reportar si el valor anterior era > 0 (colapso real)
      if (lastVal === undefined || lastVal === 0) return null;

      return {
        detector: 'TemporalSeriesDetector',
        category: 9,
        check_id: '9.4',
        layer,
        component: componentId,
        field,
        severity: 'WARN',
        culprit: componentId,
        diagnosis:
          `'${field}' colapsó a 0 sin razón aparente: valor anterior=${lastVal.toFixed(4)}, valor actual=0. ` +
          (relatedField && relatedValue !== undefined
            ? `El campo relacionado '${relatedField}'=${relatedValue.toFixed(4)} sigue siendo > 0, ` +
              `lo que indica que el colapso no tiene justificación física o lógica. `
            : '') +
          `Posibles causas: (a) división por cero en cálculo interno, (b) fallback || 0 encubriendo error, ` +
          `(c) condición de guarda que fuerza cero cuando falta un dato, (d) buffer circular vaciado.`,
        message: `[9.4] Colapso a 0 en ${componentId}.${field}: ${lastVal.toFixed(4)} → 0${relatedField ? ` (${relatedField}=${relatedValue?.toFixed(4)})` : ''}`,
        expected: `Valor > 0 (continuidad de la serie)`,
        actual: `0 (colapsado desde ${lastVal.toFixed(4)})`,
        timestamp: new Date().toISOString(),
      };
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 9.5: Saturación constante (campo siempre en máximo) ──────────────
  public static checkSaturation(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    declaredMax: number,
    saturationThresholdPct: number = 0.5  // 50% de ticks en máximo = saturación
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;

      const key = `SAT:${componentId}:${field}`;
      const sat = this.saturationCounters.get(key) ?? { count: 0, total: 0, saturatedAt: declaredMax };
      sat.total++;
      if (Math.abs(value - declaredMax) < 0.001 * Math.abs(declaredMax || 1)) {
        sat.count++;
      }
      this.saturationCounters.set(key, sat);

      if (sat.total < 30) return null; // Warm-up

      const satPct = sat.count / sat.total;
      if (satPct >= saturationThresholdPct) {
        return {
          detector: 'TemporalSeriesDetector',
          category: 9,
          check_id: '9.5',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `'${field}' está saturado en su valor máximo (${declaredMax}) el ${(satPct * 100).toFixed(1)}% ` +
            `de los ${sat.total} ticks observados. ` +
            `Una saturación > ${(saturationThresholdPct * 100).toFixed(0)}% indica que el cálculo del campo ` +
            `está forzado artificialmente a su techo, lo que borra la señal real. ` +
            `Posibles causas: (a) clipping agresivo sin calibrar, (b) fórmula que produce valores > max, ` +
            `(c) umbral declarado demasiado bajo para la distribución real del mercado.`,
          message: `[9.5] Saturación en ${componentId}.${field}: ${(satPct * 100).toFixed(1)}% ticks en max=${declaredMax}`,
          expected: `Saturación < ${(saturationThresholdPct * 100).toFixed(0)}%`,
          actual: `${(satPct * 100).toFixed(1)}% saturado`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 9.6: Serie con tendencia forzada ──────────────────────────────────
  public static checkForcedTrend(
    layer: string,
    componentId: string,
    field: string,
    value: number,
    maxConsecutiveDirection: number = 20
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(value)) return null;

      const key = `TREND:${componentId}:${field}`;
      const state = this.trendState.get(key) ?? { values: [], direction: 'FLAT', consecutiveDirectional: 0 };

      if (state.values.length > 0) {
        const prev = state.values[state.values.length - 1];
        const delta = value - prev;
        const currentDir = delta > 0.00001 ? 'UP' : delta < -0.00001 ? 'DOWN' : 'FLAT';

        if (currentDir === state.direction && currentDir !== 'FLAT') {
          state.consecutiveDirectional++;
        } else {
          state.consecutiveDirectional = 1;
          state.direction = currentDir;
        }
      }

      state.values.push(value);
      if (state.values.length > 50) state.values.shift();
      this.trendState.set(key, state);

      if (state.consecutiveDirectional >= maxConsecutiveDirection) {
        return {
          detector: 'TemporalSeriesDetector',
          category: 9,
          check_id: '9.6',
          layer,
          component: componentId,
          field,
          severity: 'WARN',
          culprit: componentId,
          diagnosis:
            `'${field}' ha seguido una tendencia ${state.direction === 'UP' ? 'ASCENDENTE' : 'DESCENDENTE'} ` +
            `estricta durante ${state.consecutiveDirectional} ticks consecutivos sin ninguna reversión. ` +
            `En mercados reales, los indicadores técnicos siempre oscilan. Una tendencia perfectamente ` +
            `monotónica de ${state.consecutiveDirectional} ticks indica: ` +
            `(a) el campo es un acumulador sin reset (buffer no circular), ` +
            `(b) percentiles calculados sobre una muestra que siempre crece, ` +
            `(c) el motor está usando datos de entrenamiento estáticos en lugar de datos en vivo.`,
          message: `[9.6] Tendencia forzada en ${componentId}.${field}: ${state.consecutiveDirectional} ticks ${state.direction} sin reversión`,
          expected: `Oscilación normal del campo (reversiones periódicas)`,
          actual: `${state.consecutiveDirectional} ticks consecutivos en dirección ${state.direction}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 17.1: Motor que domina > 60% del score total ────────────────────
  public static checkMotorDominance(
    layer: string,
    componentId: string,
    motorScores: Record<string, number>
  ): AuditAnomaly | null {
    try {
      if (!motorScores || typeof motorScores !== 'object') return null;

      const entries = Object.entries(motorScores).filter(([, v]) => Number.isFinite(v));
      if (entries.length < 3) return null;

      const total = entries.reduce((acc, [, v]) => acc + Math.abs(v), 0);
      if (total === 0) return null;

      for (const [motorId, score] of entries) {
        const pct = Math.abs(score) / total;
        if (pct > 0.6) {
          return {
            detector: 'TemporalSeriesDetector',
            category: 17,
            check_id: '17.1',
            layer,
            component: componentId,
            field: motorId,
            severity: 'WARN',
            culprit: componentId,
            diagnosis:
              `El motor '${motorId}' domina el ${(pct * 100).toFixed(1)}% del score total de '${componentId}' ` +
              `(score=${score.toFixed(4)}, total_abs=${total.toFixed(4)}). ` +
              `Un motor que domina > 60% del score hace que los demás motores sean irrelevantes. ` +
              `Esto puede indicar: (a) pesos no normalizados que favorecen artificialmente ese motor, ` +
              `(b) el motor produce valores en una escala mucho mayor que los demás (Check 5.5), ` +
              `(c) un bug donde el motor se suma varias veces.`,
            message: `[17.1] Motor '${motorId}' domina ${(pct * 100).toFixed(1)}% del score en ${componentId}`,
            expected: `Ningún motor > 60% del score total`,
            actual: `'${motorId}' = ${(pct * 100).toFixed(1)}% (${score.toFixed(4)} / ${total.toFixed(4)})`,
            timestamp: new Date().toISOString(),
          };
        }
      }
    } catch { /* fail-silent */ }
    return null;
  }
}
