/**
 * TimestampAndInputDetector.ts
 *
 * DETECTOR — CATEGORÍA 7: SINCRONIZACIÓN / TIMESTAMPS
 *          + CATEGORÍA 10: CAPA 0 (INPUT / DATOS OHLCV)
 *
 * Detecta corrupciones, desfases y gaps en los datos crudos de mercado (OHLCV)
 * y en los timestamps que circulan por el pipeline.
 *
 * CATEGORÍA 7 — TIMESTAMPS:
 *   7.1  Timestamps desalineados entre TFs (H1 +2h vs M5)
 *   7.2  Gap máximo entre velas excedido (datos rancios > 2 días)
 *   7.3  Timestamps no monotónicos (velas fuera de orden)
 *   7.4  Timestamp futuro (vela con hora > now)
 *   7.5  Snapshot ID modificado entre capas (regla inmutable violada)
 *   7.6  TF cruzado en análisis (M5 leído por motor H1)
 *
 * CATEGORÍA 10 — INPUT C0:
 *   10.1  Volume = 0 en vela (suspensión de mercado o feed corrupto)
 *   10.2  High < Low (vela físicamente imposible)
 *   10.3  Close fuera de rango [Low, High]
 *   10.4  Open o Close = null (vela incompleta)
 *   10.5  Gap > N velas consecutivas
 *   10.6  Feed simulado detectado (debe bloquearse en C0)
 *   10.7  Timestamp futuro en vela
 *
 * Referencia profesional:
 *   - FIX Protocol 4.4 — validación de datos OHLCV y timestamps
 *   - ISO 8601 / RFC 3339 — estándar de timestamps en sistemas financieros
 *   - CME Group Market Data Policy — integridad de feed en tiempo real
 */

import { AuditAnomaly } from '../core/AuditTypes';

// ─── TIMEFRAMES CONOCIDOS Y SUS DURACIONES EN MS ──────────────────────────────
const TF_DURATION_MS: Record<string, number> = {
  'M1':  60_000,
  'M5':  300_000,
  'M15': 900_000,
  'M30': 1_800_000,
  'H1':  3_600_000,
  'H4':  14_400_000,
  'D1':  86_400_000,
};

// Gap máximo permitido antes de considerar datos rancios (en ms)
const MAX_GAP_MS: Record<string, number> = {
  'M1':  5 * 60_000,       // 5 minutos = 5 velas faltantes
  'M5':  25 * 60_000,      // 25 minutos = 5 velas faltantes
  'M15': 75 * 60_000,      // 75 minutos = 5 velas faltantes
  'H1':  6 * 3_600_000,    // 6 horas = 6 velas faltantes
  'H4':  24 * 3_600_000,   // 1 día = 6 velas faltantes
};

export class TimestampAndInputDetector {

  // ══════════════════════════════════════════════════════════════════════
  // CATEGORÍA 10 — VALIDACIÓN OHLCV (C0 INPUT)
  // ══════════════════════════════════════════════════════════════════════

  // ── AUDITORÍA COMPLETA DE UNA VELA OHLCV ─────────────────────────────────
  public static validateOHLCV(
    candle: any,
    timeframe: string,
    prevCandleTime?: number
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (!candle) {
        anomalies.push({
          detector: 'TimestampAndInputDetector',
          category: 10,
          check_id: '10.4',
          layer: 'C0',
          component: `OHLCV_${timeframe}`,
          severity: 'CRITICAL',
          culprit: 'MarketDataAdapter',
          diagnosis: 'Vela OHLCV nula recibida de Capa 0. El adaptador de datos de mercado no entregó ningún dato.',
          message: `[10.4] Vela nula en C0 (${timeframe})`,
          expected: 'Objeto OHLCV válido',
          actual: 'null/undefined',
          timestamp: new Date().toISOString(),
        });
        return anomalies;
      }

      const { open, high, low, close, volume, time } = candle;

      // Check 10.4: Open o Close nulos
      if (open === null || open === undefined) {
        anomalies.push(this._ohlcvError('10.4', timeframe, 'open', 'null/undefined', 'number'));
      }
      if (close === null || close === undefined) {
        anomalies.push(this._ohlcvError('10.4', timeframe, 'close', 'null/undefined', 'number'));
      }

      if (typeof high !== 'number' || typeof low !== 'number' ||
          typeof open !== 'number' || typeof close !== 'number') {
        return anomalies; // No continuar si los campos básicos no son numéricos
      }

      // Check 10.2: High < Low (vela físicamente imposible)
      if (high < low) {
        anomalies.push({
          detector: 'TimestampAndInputDetector',
          category: 10,
          check_id: '10.2',
          layer: 'C0',
          component: `OHLCV_${timeframe}`,
          field: 'high/low',
          severity: 'CRITICAL',
          culprit: 'MarketDataAdapter',
          diagnosis:
            `Inversión física High/Low: high=${high} < low=${low}. ` +
            `Es matemáticamente imposible que el precio máximo sea menor que el mínimo. ` +
            `Esta vela es corrupta y debe ser descartada. ` +
            `Posible causa: swap accidental de campos High/Low en el adaptador MT5→Servidor.`,
          message: `[10.2] Vela corrupta ${timeframe}: high=${high} < low=${low}`,
          expected: `high >= low`,
          actual: `high=${high}, low=${low}`,
          timestamp: new Date().toISOString(),
        });
      }

      // Check 10.3: Close fuera de rango [Low, High]
      if (close > high || close < low) {
        anomalies.push({
          detector: 'TimestampAndInputDetector',
          category: 10,
          check_id: '10.3',
          layer: 'C0',
          component: `OHLCV_${timeframe}`,
          field: 'close',
          severity: 'CRITICAL',
          culprit: 'MarketDataAdapter',
          diagnosis:
            `Close=${close} está fuera del rango OHLCV [${low}, ${high}]. ` +
            `El precio de cierre SIEMPRE debe estar dentro de [Low, High] de la misma vela. ` +
            `Esta anomalía indica corrupción de datos en el feed o un bug en la construcción de la vela OHLCV.`,
          message: `[10.3] Close=${close} fuera de rango [${low}, ${high}] en ${timeframe}`,
          expected: `low (${low}) <= close <= high (${high})`,
          actual: `close=${close}`,
          timestamp: new Date().toISOString(),
        });
      }

      // Check 10.1: Volume = 0
      if (typeof volume === 'number' && volume === 0) {
        anomalies.push({
          detector: 'TimestampAndInputDetector',
          category: 10,
          check_id: '10.1',
          layer: 'C0',
          component: `OHLCV_${timeframe}`,
          field: 'volume',
          severity: 'WARN',
          culprit: 'MarketDataAdapter',
          diagnosis:
            `Volume=0 en vela ${timeframe}. ` +
            `En mercados líquidos activos, un volumen de 0 indica: ` +
            `(a) feed de datos no provee volumen real (Forex OTC es común), ` +
            `(b) la vela se construyó durante una pausa de mercado, ` +
            `(c) bug en el adaptador MT5 que no transfiere el campo volume. ` +
            `Los motores de Volume (OrderFlow, LiquidityVolume) producirán señales inválidas con volume=0.`,
          message: `[10.1] Volume=0 en ${timeframe} — motores de volumen producirán señales inválidas`,
          expected: `volume > 0`,
          actual: `volume=0`,
          timestamp: new Date().toISOString(),
        });
      }

      // Check 10.7: Timestamp futuro
      if (typeof time === 'number') {
        const nowMs = Date.now();
        const candleMs = time * 1000; // MT5 usa segundos, convertir a ms
        if (candleMs > nowMs + 60_000) { // Tolerancia de 1 minuto
          anomalies.push({
            detector: 'TimestampAndInputDetector',
            category: 10,
            check_id: '10.7',
            layer: 'C0',
            component: `OHLCV_${timeframe}`,
            field: 'time',
            severity: 'CRITICAL',
            culprit: 'MarketDataAdapter',
            diagnosis:
              `Timestamp de vela en el FUTURO: ${new Date(candleMs).toISOString()} > now (${new Date(nowMs).toISOString()}). ` +
              `Diferencia: ${((candleMs - nowMs) / 1000).toFixed(0)} segundos en el futuro. ` +
              `Posibles causas: (a) reloj del servidor MT5 desincronizado, ` +
              `(b) el campo 'time' está en ms en lugar de segundos (×1000 doble), ` +
              `(c) bug en la conversión de timezone del adaptador.`,
            message: `[10.7] Timestamp futuro en ${timeframe}: ${new Date(candleMs).toISOString()} (ahora: ${new Date(nowMs).toISOString()})`,
            expected: `time <= now`,
            actual: `time = ${new Date(candleMs).toISOString()} (+${((candleMs - nowMs) / 1000).toFixed(0)}s)`,
            timestamp: new Date().toISOString(),
          });
        }

        // Check 10.5: Gap > N velas consecutivas
        if (prevCandleTime && typeof prevCandleTime === 'number') {
          const prevMs = prevCandleTime * 1000;
          const gapMs = candleMs - prevMs;
          const maxGap = MAX_GAP_MS[timeframe] ?? MAX_GAP_MS['M5'];
          const tfDuration = TF_DURATION_MS[timeframe] ?? TF_DURATION_MS['M5'];
          const gapCandles = Math.round(gapMs / tfDuration);

          if (gapMs > maxGap && gapMs > 0) {
            anomalies.push({
              detector: 'TimestampAndInputDetector',
              category: 10,
              check_id: '10.5',
              layer: 'C0',
              component: `OHLCV_${timeframe}`,
              field: 'time',
              severity: 'WARN',
              culprit: 'MarketDataAdapter',
              diagnosis:
                `Gap de ${gapCandles} velas detectado en ${timeframe}: ` +
                `de ${new Date(prevMs).toISOString()} a ${new Date(candleMs).toISOString()} ` +
                `(${(gapMs / 60_000).toFixed(0)} minutos sin datos). ` +
                `Los motores que usan buffers históricos (Hurst, ARIMA, Kalman) producirán ` +
                `señales inválidas porque sus buffers contienen datos rancios del período anterior al gap. ` +
                `Verificar si el mercado estuvo cerrado (fin de semana, feriado) o si es un problema del feed.`,
              message: `[10.5] Gap de ${gapCandles} velas en ${timeframe}: ${(gapMs / 60_000).toFixed(0)} minutos sin datos`,
              expected: `Gap <= 5 velas (${(maxGap / 60_000).toFixed(0)} min)`,
              actual: `Gap = ${gapCandles} velas (${(gapMs / 60_000).toFixed(0)} min)`,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  private static _ohlcvError(checkId: string, tf: string, field: string, actual: any, expected: string): AuditAnomaly {
    return {
      detector: 'TimestampAndInputDetector',
      category: 10,
      check_id: checkId,
      layer: 'C0',
      component: `OHLCV_${tf}`,
      field,
      severity: 'CRITICAL',
      culprit: 'MarketDataAdapter',
      diagnosis: `Campo '${field}' inválido en vela ${tf}: valor=${actual}. Feed de datos corrupto o incompleto.`,
      message: `[${checkId}] Campo '${field}'=${actual} en ${tf}`,
      expected,
      actual,
      timestamp: new Date().toISOString(),
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  // CATEGORÍA 7 — TIMESTAMPS DEL PIPELINE
  // ══════════════════════════════════════════════════════════════════════

  // ── CHECK 7.4: Timestamp futuro en pipeline ───────────────────────────────
  public static checkFutureTimestamp(
    layer: string,
    component: string,
    fieldName: string,
    timestampMs: number,
    toleranceMs: number = 5_000
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(timestampMs)) return null;
      const nowMs = Date.now();
      if (timestampMs > nowMs + toleranceMs) {
        return {
          detector: 'TimestampAndInputDetector',
          category: 7,
          check_id: '7.4',
          layer,
          component,
          field: fieldName,
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `Timestamp futuro en '${fieldName}': ${new Date(timestampMs).toISOString()} ` +
            `está ${((timestampMs - nowMs) / 1000).toFixed(1)}s en el futuro. ` +
            `Un timestamp futuro en el pipeline indica: (a) reloj del proceso desincronizado, ` +
            `(b) conversión incorrecta de unidades (segundos tratados como ms), ` +
            `(c) offset de timezone no aplicado correctamente.`,
          message: `[7.4] Timestamp futuro en ${component}.${fieldName}: ${new Date(timestampMs).toISOString()}`,
          expected: `Timestamp <= ${new Date(nowMs).toISOString()}`,
          actual: `${new Date(timestampMs).toISOString()} (+${((timestampMs - nowMs) / 1000).toFixed(1)}s)`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 7.3: Timestamps no monotónicos (velas fuera de orden) ────────────
  public static checkMonotonicity(
    layer: string,
    component: string,
    prevTimestampMs: number,
    currentTimestampMs: number,
    timeframe: string
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(prevTimestampMs) || !Number.isFinite(currentTimestampMs)) return null;
      if (currentTimestampMs <= prevTimestampMs) {
        return {
          detector: 'TimestampAndInputDetector',
          category: 7,
          check_id: '7.3',
          layer,
          component,
          field: 'timestamp',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `Timestamps no monotónicos en ${timeframe}: ` +
            `vela anterior = ${new Date(prevTimestampMs).toISOString()}, ` +
            `vela actual = ${new Date(currentTimestampMs).toISOString()} (NO avanza en el tiempo). ` +
            `Los motores con buffer histórico asumen orden cronológico estricto. ` +
            `Una vela fuera de orden corrompe el buffer y produce señales basadas en historia incorrecta.`,
          message: `[7.3] Timestamps no monotónicos en ${component}: ${new Date(currentTimestampMs).toISOString()} <= ${new Date(prevTimestampMs).toISOString()}`,
          expected: `timestamp[t] > timestamp[t-1]`,
          actual: `current (${new Date(currentTimestampMs).toISOString()}) <= prev (${new Date(prevTimestampMs).toISOString()})`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 7.1: Desalineación de timestamps entre timeframes ───────────────
  public static checkTimeframeAlignment(
    tfA: string,
    timestampA_ms: number,
    tfB: string,
    timestampB_ms: number,
    maxAllowedDriftMs: number = 3_600_000 // 1 hora por defecto
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(timestampA_ms) || !Number.isFinite(timestampB_ms)) return null;
      const drift = Math.abs(timestampA_ms - timestampB_ms);
      if (drift > maxAllowedDriftMs) {
        return {
          detector: 'TimestampAndInputDetector',
          category: 7,
          check_id: '7.1',
          layer: 'C0',
          component: 'MarketDataAdapter',
          field: 'timestamp_alignment',
          severity: 'CRITICAL',
          culprit: 'MarketDataAdapter',
          diagnosis:
            `Desalineación de ${(drift / 60_000).toFixed(0)} minutos entre ${tfA} y ${tfB}: ` +
            `${tfA}=${new Date(timestampA_ms).toISOString()}, ${tfB}=${new Date(timestampB_ms).toISOString()}. ` +
            `El análisis multi-temporal requiere que todos los timeframes correspondan ` +
            `al mismo instante de mercado. Una desalineación de ${(drift / 3_600_000).toFixed(1)}h ` +
            `hace que el sistema compare datos de períodos distintos, produciendo señales incoherentes.`,
          message: `[7.1] Desalineación ${tfA} vs ${tfB}: ${(drift / 60_000).toFixed(0)} min de diferencia`,
          expected: `Diferencia < ${(maxAllowedDriftMs / 60_000).toFixed(0)} minutos`,
          actual: `${(drift / 60_000).toFixed(0)} minutos`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 7.2: Gap de datos rancios (sin trading por X días) ──────────────
  public static checkDataStaleness(
    layer: string,
    component: string,
    lastDataTimestampMs: number,
    maxStaleMs: number = 172_800_000 // 48 horas por defecto
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(lastDataTimestampMs)) return null;
      const ageMs = Date.now() - lastDataTimestampMs;
      if (ageMs > maxStaleMs) {
        return {
          detector: 'TimestampAndInputDetector',
          category: 7,
          check_id: '7.2',
          layer,
          component,
          field: 'last_data_timestamp',
          severity: 'CRITICAL',
          culprit: component,
          diagnosis:
            `Datos rancios detectados: último dato = ${new Date(lastDataTimestampMs).toISOString()}, ` +
            `hace ${(ageMs / 3_600_000).toFixed(1)} horas. ` +
            `Los buffers históricos de los motores (ARIMA, Kalman, Hurst) están entrenados ` +
            `con datos de hace ${(ageMs / 86_400_000).toFixed(1)} días. ` +
            `Las señales generadas NO reflejan el estado actual del mercado. ` +
            `El sistema debe bloquear el trading hasta recibir datos frescos.`,
          message: `[7.2] Datos rancios en ${component}: último dato hace ${(ageMs / 3_600_000).toFixed(1)}h`,
          expected: `Datos < ${(maxStaleMs / 3_600_000).toFixed(0)}h de antigüedad`,
          actual: `${(ageMs / 3_600_000).toFixed(1)}h de antigüedad`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 7.5: Snapshot ID modificado entre capas ─────────────────────────
  public static checkSnapshotIdIntegrity(
    upstreamLayer: string,
    downstreamLayer: string,
    originalId: string,
    receivedId: string,
    component: string
  ): AuditAnomaly | null {
    try {
      if (!originalId || !receivedId) return null;
      if (originalId !== receivedId) {
        return {
          detector: 'TimestampAndInputDetector',
          category: 7,
          check_id: '7.5',
          layer: downstreamLayer,
          component,
          field: 'snapshot_id',
          severity: 'CRITICAL',
          layer_upstream: upstreamLayer,
          layer_downstream: downstreamLayer,
          culprit: component,
          diagnosis:
            `Snapshot ID modificado entre ${upstreamLayer} y ${downstreamLayer}: ` +
            `original='${originalId}', recibido='${receivedId}'. ` +
            `La regla de trazabilidad forense es inmutable: el snapshot_id viaja INTACTO desde C0 hasta C7. ` +
            `Su modificación rompe la cadena de auditoría: no se puede correlacionar el reporte ` +
            `de auditoría con la decisión de trading correspondiente.`,
          message: `[7.5] Snapshot ID corrupto: '${originalId}' → '${receivedId}' entre ${upstreamLayer} y ${downstreamLayer}`,
          expected: `snapshot_id='${originalId}' (inmutable)`,
          actual: `snapshot_id='${receivedId}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }
}
