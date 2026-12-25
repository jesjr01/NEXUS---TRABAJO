/**
 * C0_InputContracts.ts
 * Contratos de sanidad para Capa 0 (OHLCV crudo, timestamps, integridad de ticks).
 *
 * [FASE 2 — 2026-10-13] GUARD DE DISPONIBILIDAD DE SOURCE API
 *   Al inicio de cada validación de C0, se verifica que la Source Code API esté
 *   inicializada. Si no lo está, se emite un warning (una sola vez) para
 *   diagnóstico. No bloquea la validación de C0, que no depende de la API.
 *   El guard es informativo para garantizar visibilidad.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { RangeDetector } from '../detectors/RangeDetector';
// [FASE 2 — 2026-10-13] Import Source Code API para guard de disponibilidad
import { SourceCodeAPI } from '../../source_api';

// [FASE 2 — 2026-10-13] Flag local para emitir el warning una sola vez por proceso
let _sourceApiWarningEmitted = false;

export class C0_InputContracts {
  public static validateCandle(candle: any, timeframe: string): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];

    // [FASE 2 — 2026-10-13] Guard de disponibilidad de Source API.
    // No bloquea C0. Solo emite warning una vez si no está lista.
    if (!_sourceApiWarningEmitted) {
      try {
        if (!SourceCodeAPI.isInitialized()) {
          console.warn('[C0_InputContracts] ⚠️ Source Code API no inicializada. Los detectores de C2-C7 no podrán consultar el código fuente.');
          _sourceApiWarningEmitted = true;
        }
      } catch {
        // Si la API no está importada o falla, no rompemos C0.
        _sourceApiWarningEmitted = true;
      }
    }

    if (!candle) {
      anomalies.push({
        detector: 'C0_InputContracts',
        category: 10,
        check_id: '10.4',
        layer: 'C0',
        component: `Candle_${timeframe}`,
        severity: 'CRITICAL',
        message: 'Vela nula en Capa 0',
        timestamp: new Date().toISOString()
      });
      return anomalies;
    }

    if (candle.low > candle.high) {
      anomalies.push({
        detector: 'C0_InputContracts',
        category: 10,
        check_id: '10.2',
        layer: 'C0',
        component: `Candle_${timeframe}`,
        severity: 'CRITICAL',
        message: `Inversión física High/Low (Low: ${candle.low} > High: ${candle.high})`,
        timestamp: new Date().toISOString()
      });
    }

    return anomalies;
  }
}