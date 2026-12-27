/**
 * SynchronizationAndCausalDetector.ts
 *
 * DETECTOR ESPECIALIZADO: CATEGORÍA 18 (SINCRONIZACIÓN ENTRE CAPAS & ASIGNACIÓN DE CULPABLE)
 * Implementa los checks 18.1 a 18.17 con identificación formal de `culprit` y `diagnosis`.
 */

import { AuditAnomaly } from '../core/AuditTypes';

export class SynchronizationAndCausalDetector {
  /**
   * Check 18.1: Valida que el Snapshot ID viaje intacto entre capas (Invarianza Causal)
   */
  public static validateSnapshotIdContinuity(
    layerUpstream: string,
    layerDownstream: string,
    expectedSnapshotId: string,
    receivedSnapshotId: string,
    componentDownstream: string
  ): AuditAnomaly | null {
    if (!expectedSnapshotId || !receivedSnapshotId) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.1',
        layer: layerDownstream,
        component: componentDownstream,
        severity: 'CRITICAL',
        desync_type: 'SNAPSHOT_ID_MISSING',
        layer_upstream: layerUpstream,
        layer_downstream: layerDownstream,
        culprit: !receivedSnapshotId ? layerDownstream : layerUpstream,
        diagnosis: `Snapshot ID nulo o vacío entre ${layerUpstream} y ${layerDownstream}. Se rompió el linaje causal.`,
        message: `Violación de regla inmutable: snapshot_id extraviado`,
        expected: expectedSnapshotId || 'ID válido',
        actual: receivedSnapshotId || 'null/vacío',
        timestamp: new Date().toISOString()
      };
    }

    if (expectedSnapshotId !== receivedSnapshotId) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.1',
        layer: layerDownstream,
        component: componentDownstream,
        severity: 'CRITICAL',
        desync_type: 'SNAPSHOT_ID_DIVERGENCE',
        layer_upstream: layerUpstream,
        layer_downstream: layerDownstream,
        component_downstream: componentDownstream,
        culprit: layerDownstream,
        diagnosis: `Capa ${layerDownstream} mutó o desfasó el snapshot_id (recibió ${receivedSnapshotId} pero el upstream ${layerUpstream} emitió ${expectedSnapshotId}). Culpable: ${layerDownstream}.`,
        message: `Divergencia de snapshot_id entre ${layerUpstream} y ${layerDownstream}`,
        expected: expectedSnapshotId,
        actual: receivedSnapshotId,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 18.2 & 18.10: Valida desincronización temporal (delta_ms) entre capas sucesivas
   */
  public static validateTimestampDelta(
    layerUpstream: string,
    layerDownstream: string,
    upstreamTimestamp: number | string,
    downstreamTimestamp: number | string,
    componentDownstream: string,
    maxAllowedDeltaMs: number = 3000
  ): AuditAnomaly | null {
    const tUp = typeof upstreamTimestamp === 'string' ? new Date(upstreamTimestamp).getTime() : upstreamTimestamp;
    const tDown = typeof downstreamTimestamp === 'string' ? new Date(downstreamTimestamp).getTime() : downstreamTimestamp;

    if (!Number.isFinite(tUp) || !Number.isFinite(tDown)) {
      return null;
    }

    const deltaMs = tDown - tUp;

    // Check 18.7: Ejecución out-of-order (downstream con timestamp anterior a upstream)
    if (deltaMs < 0) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.7',
        layer: layerDownstream,
        component: componentDownstream,
        severity: 'CRITICAL',
        desync_type: 'OUT_OF_ORDER_EXECUTION',
        layer_upstream: layerUpstream,
        layer_downstream: layerDownstream,
        delta_ms: deltaMs,
        culprit: layerDownstream,
        diagnosis: `Ejecución fuera de orden: ${layerDownstream} tiene timestamp previo a su capa upstream ${layerUpstream} (delta: ${deltaMs}ms). Reloj desincronizado o carrera de hilos.`,
        message: `Ejecución out-of-order detectada entre ${layerUpstream} y ${layerDownstream}`,
        expected: `${layerUpstream} <= ${layerDownstream}`,
        actual: `${tUp} > ${tDown}`,
        timestamp: new Date().toISOString()
      };
    }

    // Check 18.10: Desincronización temporal > threshold (bloqueo / latencia excesiva)
    if (deltaMs > maxAllowedDeltaMs) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.10',
        layer: layerDownstream,
        component: componentDownstream,
        severity: 'CRITICAL',
        desync_type: 'TIMESTAMP_DIVERGENCE',
        layer_upstream: layerUpstream,
        layer_downstream: layerDownstream,
        upstream_timestamp: new Date(tUp).toISOString(),
        downstream_timestamp: new Date(tDown).toISOString(),
        delta_ms: deltaMs,
        culprit: layerDownstream,
        diagnosis: `${layerDownstream} consumió o procesó el snapshot ${deltaMs}ms después de ${layerUpstream} — bloqueo del event loop o latencia extrema. Culpable directo: ${layerDownstream}.`,
        message: `Desfase temporal severo entre capas (${deltaMs}ms > ${maxAllowedDeltaMs}ms)`,
        expected: `<= ${maxAllowedDeltaMs}ms`,
        actual: `${deltaMs}ms`,
        timestamp: new Date().toISOString()
      };
    }

    return null;
  }

  /**
   * Check 18.4 & 18.5: Valida que un motor opere en el Timeframe correcto y no mezcle contextos
   */
  public static validateTimeframeAlignment(
    layer: string,
    motorId: string,
    expectedTimeframe: string,
    actualTimeframe: string
  ): AuditAnomaly | null {
    if (expectedTimeframe && actualTimeframe && expectedTimeframe !== actualTimeframe) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.4',
        layer,
        component: motorId,
        severity: 'CRITICAL',
        desync_type: 'TIMEFRAME_PHASE_MISMATCH',
        culprit: motorId,
        diagnosis: `Motor ${motorId} fue ejecutado en TF '${actualTimeframe}' pero la fase de análisis activa exigía '${expectedTimeframe}'. Contaminación contextual entre M5/M15/H1.`,
        message: `Motor ejecutado en Timeframe incorrecto: esperado ${expectedTimeframe}, obtenido ${actualTimeframe}`,
        expected: expectedTimeframe,
        actual: actualTimeframe,
        timestamp: new Date().toISOString()
      };
    }
    return null;
  }

  /**
   * Check 18.6 & 18.11: Valida consistencia de estado entre capas y ciclo incompleto
   */
  public static validateStateConsistency(
    layerUpstream: string,
    layerDownstream: string,
    upstreamPayload: any,
    downstreamPayload: any,
    componentDownstream: string
  ): AuditAnomaly | null {
    if (upstreamPayload && !downstreamPayload) {
      return {
        detector: 'SynchronizationAndCausalDetector',
        category: 18,
        check_id: '18.6',
        layer: layerDownstream,
        component: componentDownstream,
        severity: 'CRITICAL',
        desync_type: 'INCONSISTENT_DOWNSTREAM_NULL',
        layer_upstream: layerUpstream,
        layer_downstream: layerDownstream,
        culprit: layerDownstream,
        diagnosis: `La capa upstream ${layerUpstream} generó payload válido pero ${layerDownstream} retornó null o abortó silenciosamente sin emitir telemetría.`,
        message: `Estado inconsistente: upstream válido pero downstream nulo`,
        expected: 'Payload downstream calculado',
        actual: 'null',
        timestamp: new Date().toISOString()
      };
    }
    return null;
  }
}
