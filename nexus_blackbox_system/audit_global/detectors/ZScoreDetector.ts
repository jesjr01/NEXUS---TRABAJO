/**
 * ZScoreDetector.ts
 *
 * DETECTOR 2 — ANOMALÍAS ESTADÍSTICAS ROLLING
 * Detecta quiebres o colapsos estadísticos vs media y desviación estándar móvil.
 * NOTA: Integrado en ValueAndRangeDetector (Fase 1) para checks específicos.
 *       Mantenido como detector de Z-Score rolling general para campos arbitrarios.
 */

import { AuditAnomaly } from '../core/AuditTypes';
import { RollingBuffer } from '../core/RollingBuffer';
import { AUDIT_CONFIG } from '../config/AuditConfig';

export class ZScoreDetector {
  private static buffers: Map<string, RollingBuffer> = new Map();

  public static evaluate(layer: string, component: string, field: string, value: number): AuditAnomaly | null {
    if (!Number.isFinite(value)) return null;

    const key = `${layer}:${component}:${field}`;
    if (!this.buffers.has(key)) {
      this.buffers.set(key, new RollingBuffer(100));
    }

    const buffer = this.buffers.get(key)!;
    const mean = buffer.getMean();
    const std = buffer.getStd();

    buffer.push(value);

    if (buffer.length < AUDIT_CONFIG.minRollingSamples || mean === null || std === null || std === 0) {
      return null;
    }

    const zScore = Math.abs((value - mean) / std);

    if (zScore > AUDIT_CONFIG.zscoreThreshold) {
      return {
        detector: 'ZScoreDetector',
        category: 9,
        check_id: '9.2',
        layer,
        component,
        field,
        severity: 'WARN',
        message: `Anomalía estadística detectada (Z-Score: ${zScore.toFixed(2)} > ${AUDIT_CONFIG.zscoreThreshold})`,
        expected: `Mean: ${mean.toFixed(4)}, Std: ${std.toFixed(4)}`,
        actual: value,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }
}
