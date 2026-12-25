/**
 * ForensicSecurityDetector.ts
 *
 * DETECTOR — CATEGORÍA 15: SEGURIDAD / FORENSE
 *
 * [FASE 3 — 2026-10-14] H-24 REAPLICADO CON operationalSeverity
 *   El check 15.3 se discrimina por auditCategory. El mismo snapshot es
 *   procesado por N grifos (MOTORES, DECISION, RISK, EXECUTION, ABORT).
 *   Eso es NORMAL. Solo es duplicado real si el MISMO (snapshotId, categoría)
 *   se repite.
 */

import { AuditAnomaly } from '../core/AuditTypes';

const snapshotIdRegistry: Map<string, { firstSeenAt: string; component: string; count: number }> = new Map();
const auditIdSequence: string[] = [];
const modelTypeBaseline: Map<string, string> = new Map();

export class ForensicSecurityDetector {

  public static checkSnapshotIdUniqueness(
    layer: string, component: string, snapshotId: string, auditCategory?: string
  ): AuditAnomaly | null {
    try {
      if (!snapshotId) return null;

      const registryKey = `${snapshotId}::${auditCategory || 'GLOBAL'}`;
      const existing = snapshotIdRegistry.get(registryKey);

      if (existing) {
        existing.count++;
        snapshotIdRegistry.set(registryKey, existing);

        return {
          detector: 'ForensicSecurityDetector',
          category: 15,
          check_id: '15.3',
          layer,
          component,
          field: 'snapshot_id',
          severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          culprit: component,
          diagnosis:
            `Snapshot ID duplicado DENTRO de la misma categoría [${auditCategory || 'GLOBAL'}]: ` +
            `'${snapshotId}' procesado ${existing.count} veces. ` +
            `Solo es CRITICAL si el MISMO (snapshotId, categoría) se repite dentro del mismo ciclo.`,
          message: `[15.3] 🚨 Snapshot ID DUPLICADO en [${auditCategory || 'GLOBAL'}]: '${snapshotId}'`,
          expected: `Cada (snapshotId, categoría) único por ciclo`,
          actual: `snapshotId='${snapshotId}' visto ${existing.count} veces`,
          timestamp: new Date().toISOString(),
        };
      } else {
        snapshotIdRegistry.set(registryKey, {
          firstSeenAt: new Date().toISOString(),
          component,
          count: 1
        });

        if (snapshotIdRegistry.size > 2000) {
          const firstKey = snapshotIdRegistry.keys().next().value;
          if (firstKey) snapshotIdRegistry.delete(firstKey);
        }
      }
    } catch { /* fail-silent */ }
    return null;
  }

  public static checkModelTypeStability(
    motorId: string, currentModelType: string | undefined
  ): AuditAnomaly | null {
    try {
      if (!currentModelType || typeof currentModelType !== 'string') return null;

      const baseline = modelTypeBaseline.get(motorId);
      if (!baseline) {
        modelTypeBaseline.set(motorId, currentModelType);
        return null;
      }

      if (baseline !== currentModelType) {
        return {
          detector: 'ForensicSecurityDetector',
          category: 15,
          check_id: '15.4',
          layer: 'C2C3',
          component: motorId,
          field: 'metadata.model_type',
          severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          culprit: motorId,
          diagnosis: `Firma de identidad del motor alterada: '${motorId}' era '${baseline}' ahora es '${currentModelType}'.`,
          message: `[15.4] 🚨 Firma alterada: ${motorId}`,
          expected: `model_type='${baseline}'`,
          actual: `model_type='${currentModelType}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  public static checkAuditTimestamp(
    auditTimestamp: string, component: string
  ): AuditAnomaly | null {
    try {
      if (!auditTimestamp) return null;
      const auditMs = new Date(auditTimestamp).getTime();
      if (!Number.isFinite(auditMs)) return null;

      const nowMs = Date.now();
      const toleranceMs = 5_000;

      if (auditMs > nowMs + toleranceMs) {
        return {
          detector: 'ForensicSecurityDetector',
          category: 15,
          check_id: '15.2',
          layer: 'AUDIT',
          component,
          field: 'audit_timestamp',
          severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          culprit: 'AuditSystem',
          diagnosis: `Timestamp de auditoría futuro: '${auditTimestamp}'.`,
          message: `[15.2] Timestamp futuro: ${auditTimestamp}`,
          expected: `Timestamp <= now`,
          actual: auditTimestamp,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  public static checkTraceIdIntegrity(
    upstreamLayer: string, downstreamLayer: string,
    originalTraceId: string, receivedTraceId: string, component: string
  ): AuditAnomaly | null {
    try {
      if (!originalTraceId || !receivedTraceId) return null;
      if (originalTraceId === receivedTraceId) return null;

      const extractCore = (id: string) => id.replace(/TRACE-C\d-?/, '').replace(/TRACE-/, '');
      if (extractCore(originalTraceId) === extractCore(receivedTraceId)) return null;

      return {
        detector: 'ForensicSecurityDetector',
        category: 15,
        check_id: '15.1',
        layer: downstreamLayer,
        component,
        field: 'trace_id',
        severity: 'CRITICAL',
        operationalSeverity: 'CRITICAL_OPERATIONAL',
        layer_upstream: upstreamLayer,
        layer_downstream: downstreamLayer,
        culprit: component,
        diagnosis: `Trace ID modificado entre ${upstreamLayer} y ${downstreamLayer}.`,
        message: `[15.1] Trace ID alterado`,
        expected: `traceId='${originalTraceId}'`,
        actual: `traceId='${receivedTraceId}'`,
        timestamp: new Date().toISOString(),
      };
    } catch { /* fail-silent */ }
    return null;
  }

  public static checkSilentFailure(
    layer: string, component: string, pipelineAborted: boolean, anomaliesCount: number
  ): AuditAnomaly | null {
    try {
      if (pipelineAborted && anomaliesCount === 0) {
        return {
          detector: 'ForensicSecurityDetector',
          category: 15,
          check_id: '15.5',
          layer,
          component,
          field: 'pipeline_result',
          severity: 'WARN',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: 'AuditSystem',
          diagnosis: `Posible falla silenciosa: pipeline abortó pero auditor reporta 0 anomalías.`,
          message: `[15.5] Posible falla silenciosa`,
          expected: `>= 1 anomalía si pipeline aborta`,
          actual: `anomalies=0`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  public static auditForensicIntegrity(
    snapshotId: string,
    modelPredictions: Record<string, any> | undefined,
    cycleContext: any,
    pipelineAborted: boolean,
    currentAnomaliesCount: number,
    auditCategory?: string
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      if (snapshotId) {
        const dupErr = this.checkSnapshotIdUniqueness('AUDIT', 'ForensicAuditor', snapshotId, auditCategory);
        if (dupErr) anomalies.push(dupErr);
      }

      const auditTs = this.checkAuditTimestamp(new Date().toISOString(), 'AuditSystem');
      if (auditTs) anomalies.push(auditTs);

      if (modelPredictions && typeof modelPredictions === 'object') {
        for (const [motorId, pred] of Object.entries(modelPredictions)) {
          const modelType = (pred as any)?.metadata?.model_type;
          const typeErr = this.checkModelTypeStability(motorId, modelType);
          if (typeErr) anomalies.push(typeErr);
        }
      }

      if (cycleContext?.traceId && snapshotId) {
        const traceErr = this.checkTraceIdIntegrity('C0', 'C7', cycleContext.traceId, snapshotId, 'TradingPipeline');
        if (traceErr) anomalies.push(traceErr);
      }

      const silentErr = this.checkSilentFailure('AUDIT', 'AuditSystem', pipelineAborted, currentAnomaliesCount);
      if (silentErr) anomalies.push(silentErr);
    } catch { /* fail-silent */ }
    return anomalies;
  }
}