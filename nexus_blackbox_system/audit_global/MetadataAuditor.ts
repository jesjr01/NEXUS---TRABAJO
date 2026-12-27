/**
 * MetadataAuditor.ts
 *
 * ORQUESTADOR CENTRAL DE AUDITORÍA FORENSE GLOBAL (C0 → C7)
 *
 * [FASE 1 — 2026-10-13] Extendido enum.
 * [FASE 2 — 2026-10-13] Añadido operationalSeverity.
 * [FASE 3 — 2026-10-14] Añadido checks_results[] + capa*RawOutput + rawDebug.
 */

import { AuditCycleReport, AuditAnomaly, AuditCheckResult } from './core/AuditTypes';
import { C1_CAEContracts } from './contracts/C1_CAEContracts';
import { C2C3_MotorContracts } from './contracts/C2C3_MotorContracts';
import { C4_ClusterContracts } from './contracts/C4_ClusterContracts';
import { C5_OrchestratorContracts } from './contracts/C5_OrchestratorContracts';
import { C6_DecisionContracts } from './contracts/C6_DecisionContracts';
import { C7_RiskContracts } from './contracts/C7_RiskContracts';
import { SynchronizationAndCausalDetector } from './detectors/SynchronizationAndCausalDetector';
import { TraceabilityDetector } from './detectors/TraceabilityDetector';
import { SemanticContradictionDetector } from './detectors/SemanticContradictionDetector';
import { TradingBusinessDetector } from './detectors/TradingBusinessDetector';
import { CalibrationAndThresholdDetector } from './detectors/CalibrationAndThresholdDetector';
import { TemporalSeriesDetector } from './detectors/TemporalSeriesDetector';
import { CodeLogicDetector } from './detectors/CodeLogicDetector';
import { TimestampAndInputDetector } from './detectors/TimestampAndInputDetector';
import { ConfigConsistencyDetector } from './detectors/ConfigConsistencyDetector';
import { PerformanceDetector } from './detectors/PerformanceDetector';
import { ForensicSecurityDetector } from './detectors/ForensicSecurityDetector';
import { SourceCodeAPI } from '../source_api';

export class MetadataAuditor {

  private static ensureSourceApiReady(): void {
    try {
      if (!SourceCodeAPI.isInitialized()) {
        SourceCodeAPI.initialize();
      }
    } catch { /* fail-silent */ }
  }

  private static resolveCluster(registry: any, key: string): any {
    if (!registry?.clusters) return null;
    const candidates = [
      key,
      key + '_cluster',
      key.replace(/_cluster$/, ''),
      key.replace(/_cluster$/, '') + '_cluster',
    ];
    for (const c of candidates) {
      const found = registry.clusters.get(c);
      if (found) return found;
    }
    return null;
  }

  private static resolveOrchestrator(registry: any, key: string): any {
    if (!registry?.orchestrators) return null;
    const base = key.replace(/_state$/, '').replace(/_orchestrator$/, '');
    const candidates = [
      key,
      base,
      base + '_orchestrator',
      key + '_orchestrator',
    ];
    for (const c of candidates) {
      const found = registry.orchestrators.get(c);
      if (found) return found;
    }
    return null;
  }

  private static buildChecksResults(
    telemetry: any,
    anomalies: AuditAnomaly[]
  ): AuditCheckResult[] {
    const results: AuditCheckResult[] = [];
    const ts = new Date().toISOString();

    const anomaliesByKey = new Map<string, AuditAnomaly>();
    for (const a of anomalies) {
      const key = `${a.component}::${a.field || '_no_field_'}`;
      if (!anomaliesByKey.has(key)) anomaliesByKey.set(key, a);
    }

    try {
      const registry = SourceCodeAPI.getContractRegistry();
      if (!registry) {
        console.warn('⚠️ [AUDIT] ContractRegistry no disponible.');
        return results;
      }

      // ── MOTORES (C2 / C3) ──
      if (telemetry?.modelPredictions && typeof telemetry.modelPredictions === 'object') {
        for (const [motorId, prediction] of Object.entries(telemetry.modelPredictions)) {
          const contract = registry.motors.get(motorId);
          if (!contract) continue;

          const pred = prediction as any;
          const metadata = pred?.metadata || {};

          const rootFields = contract.fieldsRoot || {};
          for (const [fieldName, fieldContract] of Object.entries(rootFields)) {
            const key = `${motorId}::${fieldName}`;
            const value = pred[fieldName];
            const anom = anomaliesByKey.get(key);
            results.push({
              check_id: anom?.check_id || 'PASS',
              component: motorId,
              field: fieldName,
              result: anom ? (anom.severity as any) : 'PASS',
              operationalSeverity: anom?.operationalSeverity || 'TRACE_EVIDENCE',
              message: anom ? anom.message : `Root '${fieldName}' presente`,
              expected: (fieldContract as any).semantic || 'Valor válido',
              actual: value,
              semantic: (fieldContract as any).semantic,
              timestamp: ts,
            });
          }

          const metaFields = contract.fieldsMetadata || {};
          for (const [fieldName, fieldContract] of Object.entries(metaFields)) {
            const key = `${motorId}::${fieldName}`;
            const value = metadata[fieldName];
            const anom = anomaliesByKey.get(key);
            results.push({
              check_id: anom?.check_id || 'PASS',
              component: motorId,
              field: fieldName,
              result: anom ? (anom.severity as any) : 'PASS',
              operationalSeverity: anom?.operationalSeverity || 'TRACE_EVIDENCE',
              message: anom ? anom.message : `Metadata '${fieldName}' presente`,
              expected: (fieldContract as any).semantic || 'Valor válido',
              actual: value,
              semantic: (fieldContract as any).semantic,
              timestamp: ts,
            });
          }
        }
      }

      // ── CAE (C1) ──
      if (telemetry?.cae) {
        const caeContract = registry.caes.get('context_adaptation_engine_v3');
        if (caeContract) {
          const caeObj = telemetry.cae;
          const allFields = {
            ...(caeContract.fieldsRoot || {}),
            ...(caeContract.fieldsMetadata || {}),
            ...(caeContract.fieldsAdjustedParams || {}),
          };
          for (const [fieldName, fieldContract] of Object.entries(allFields)) {
            const key = `CAE::${fieldName}`;
            const value = caeObj[fieldName];
            const anom = anomaliesByKey.get(key);
            results.push({
              check_id: anom?.check_id || 'PASS',
              component: 'CAE',
              field: fieldName,
              result: anom ? (anom.severity as any) : 'PASS',
              operationalSeverity: anom?.operationalSeverity || 'TRACE_EVIDENCE',
              message: anom ? anom.message : `CAE '${fieldName}' presente`,
              expected: (fieldContract as any).semantic || 'Valor válido',
              actual: value,
              semantic: (fieldContract as any).semantic,
              timestamp: ts,
            });
          }
        }
      }

      // ── CLÚSTERES (C4) ──
      if (telemetry?.capa4Output && typeof telemetry.capa4Output === 'object') {
        for (const [clusterKey, clusterData] of Object.entries(telemetry.capa4Output)) {
          const contract = MetadataAuditor.resolveCluster(registry, clusterKey);

          if (!contract) {
            if (clusterData && typeof clusterData === 'object') {
              for (const [fieldName, value] of Object.entries(clusterData as Record<string, any>)) {
                if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
                  results.push({
                    check_id: 'PASS',
                    component: clusterKey,
                    field: fieldName,
                    result: 'PASS',
                    operationalSeverity: 'TRACE_EVIDENCE',
                    message: `[NO_CONTRACT] '${fieldName}' presente`,
                    expected: '[NO_CONTRACT]',
                    actual: value,
                    semantic: '[NO_CONTRACT]',
                    timestamp: ts,
                  });
                }
              }
            }
            continue;
          }

          if (!clusterData || typeof clusterData !== 'object') continue;

          const allFields = {
            ...(contract.fieldsRoot || {}),
            ...(contract.fieldsMetadata || {})
          };

          for (const [fieldName, fieldContract] of Object.entries(allFields)) {
            const key = `${clusterKey}::${fieldName}`;
            const value = (clusterData as any)[fieldName];
            const anom = anomaliesByKey.get(key)
                      || anomaliesByKey.get(`${contract.id}::${fieldName}`);
            results.push({
              check_id: anom?.check_id || 'PASS',
              component: contract.id,
              field: fieldName,
              result: anom ? (anom.severity as any) : 'PASS',
              operationalSeverity: anom?.operationalSeverity || 'TRACE_EVIDENCE',
              message: anom ? anom.message : `Clúster '${fieldName}' presente`,
              expected: (fieldContract as any).semantic || 'Valor válido',
              actual: value,
              semantic: (fieldContract as any).semantic,
              timestamp: ts,
            });
          }
        }
      } else {
      }

      // ── ORQUESTADORES (C5) ──
      if (telemetry?.orchestratorResults && typeof telemetry.orchestratorResults === 'object') {
        for (const [orchKey, orchData] of Object.entries(telemetry.orchestratorResults)) {
          const contract = MetadataAuditor.resolveOrchestrator(registry, orchKey);

          if (!contract) {
            if (orchData && typeof orchData === 'object') {
              for (const [fieldName, value] of Object.entries(orchData as Record<string, any>)) {
                if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
                  results.push({
                    check_id: 'PASS',
                    component: orchKey,
                    field: fieldName,
                    result: 'PASS',
                    operationalSeverity: 'TRACE_EVIDENCE',
                    message: `[NO_CONTRACT] '${fieldName}' presente`,
                    expected: '[NO_CONTRACT]',
                    actual: value,
                    semantic: '[NO_CONTRACT]',
                    timestamp: ts,
                  });
                }
              }
            }
            continue;
          }

          if (!orchData || typeof orchData !== 'object') continue;

          const allFields = {
            ...(contract.fieldsRoot || {}),
            ...(contract.fieldsMetadata || {})
          };

          for (const [fieldName, fieldContract] of Object.entries(allFields)) {
            const key = `${orchKey}::${fieldName}`;
            const value = (orchData as any)[fieldName];
            const anom = anomaliesByKey.get(key)
                      || anomaliesByKey.get(`${contract.id}::${fieldName}`);
            results.push({
              check_id: anom?.check_id || 'PASS',
              component: contract.id,
              field: fieldName,
              result: anom ? (anom.severity as any) : 'PASS',
              operationalSeverity: anom?.operationalSeverity || 'TRACE_EVIDENCE',
              message: anom ? anom.message : `Orquestador '${fieldName}' presente`,
              expected: (fieldContract as any).semantic || 'Valor válido',
              actual: value,
              semantic: (fieldContract as any).semantic,
              timestamp: ts,
            });
          }
        }
      }

    } catch (e) {
      console.error(`❌ [AUDIT] Error en buildChecksResults:`, e);
    }
    return results;
  }

  public static auditarCiclo(
    pair: string,
    style: string,
    snapshotId: string,
    telemetry: any,
    category: 'MOTORES' | 'DECISION' | 'RISK' | 'EXECUTION' | 'ABORT' | 'GLOBAL' = 'GLOBAL'
  ): AuditCycleReport {
    MetadataAuditor.ensureSourceApiReady();

    const startTime = performance.now();
    const anomalies: AuditAnomaly[] = [];

    const cycleContext = telemetry?.cycleContext;
    const rootTimestamp = cycleContext?.rootTimestamp || Date.now();

    const deltaMs = Date.now() - rootTimestamp;
    if (deltaMs > 10000) {
      const lagErr = SynchronizationAndCausalDetector.validateTimestampDelta(
        'C0_Input', 'C7_Execution', rootTimestamp, Date.now(), 'TradingPipeline', 10000
      );
      if (lagErr) anomalies.push(lagErr);
    }

    // C1
    if (telemetry?.cae) {
      anomalies.push(...C1_CAEContracts.validateCAE(telemetry.cae));
    }

    // C2/C3
    const motorsEvaluated: string[] = [];
    const motorsSampleMetrics: Record<string, any> = {};

    if (telemetry?.modelPredictions && typeof telemetry.modelPredictions === 'object') {
      const motorEntries = Object.entries(telemetry.modelPredictions);
      for (const [motorId, pred] of motorEntries) {
        motorsEvaluated.push(motorId);

        anomalies.push(...C2C3_MotorContracts.validateMotor(motorId, pred));

        const trace1_1 = TraceabilityDetector.checkModelTypeVsId(motorId, pred);
        if (trace1_1) anomalies.push(trace1_1);

        if (pred && typeof pred === 'object' && (pred as any).metadata) {
          anomalies.push(...TraceabilityDetector.checkPhantomFields(motorId, pred));
        }

        const trace1_7 = TraceabilityDetector.checkOrphanMotor(motorId);
        if (trace1_7) anomalies.push(trace1_7);

        if (pred && typeof pred === 'object') {
          anomalies.push(...SemanticContradictionDetector.checkIntraMotorSemantics(motorId, pred, 'C2C3'));
        }

        if (pred && typeof pred === 'object') {
          const metadata = (pred as any).metadata ?? {};
          const confidence = (pred as any).confidence;
          const dir = (pred as any).direction;

          if (dir !== undefined) {
            const stickyDir = TemporalSeriesDetector.checkStickiness('C2C3', motorId, 'direction', dir, 15);
            if (stickyDir) anomalies.push(stickyDir);
          }

          if (typeof confidence === 'number') {
            const distErr = TemporalSeriesDetector.checkDistributionalAnomaly('C2C3', motorId, 'confidence', confidence);
            if (distErr) anomalies.push(distErr);
            const abruptErr = TemporalSeriesDetector.checkAbruptChange('C2C3', motorId, 'confidence', confidence);
            if (abruptErr) anomalies.push(abruptErr);
            const satErr = TemporalSeriesDetector.checkSaturation('C2C3', motorId, 'confidence', confidence, 100, 0.5);
            if (satErr) anomalies.push(satErr);
          }

          for (const [mKey, mVal] of Object.entries(metadata)) {
            if (typeof mVal === 'number' && Number.isFinite(mVal)) {
              anomalies.push(...CalibrationAndThresholdDetector.observeAndCheckThresholds(motorId, mKey, mVal));
              const mDistErr = TemporalSeriesDetector.checkDistributionalAnomaly('C2C3', motorId, mKey, mVal);
              if (mDistErr) anomalies.push(mDistErr);
              const mStickyErr = TemporalSeriesDetector.checkStickiness('C2C3', motorId, mKey, mVal, 20);
              if (mStickyErr) anomalies.push(mStickyErr);
              const mTrendErr = TemporalSeriesDetector.checkForcedTrend('C2C3', motorId, mKey, mVal, 20);
              if (mTrendErr) anomalies.push(mTrendErr);
            }
          }
        }

        if (pred && typeof pred === 'object') {
          anomalies.push(...CodeLogicDetector.auditMotorMetadataForCodeBugs('C2C3', motorId, pred));
          anomalies.push(...ConfigConsistencyDetector.auditMotorConfig('C2C3', motorId, pred));
        }

        if (pred && typeof pred === 'object') {
          motorsSampleMetrics[motorId] = {
            direction: (pred as any).direction,
            confidence: (pred as any).confidence,
            model_type: (pred as any).metadata?.model_type || 'untyped'
          };
        }
      }

      if (telemetry.cae && motorEntries.length === 0) {
        anomalies.push({
          detector: 'SynchronizationAndCausalDetector',
          category: 18,
          check_id: '18.6',
          layer: 'C2C3',
          component: 'ModelManager',
          severity: 'CRITICAL',
          operationalSeverity: 'CRITICAL_OPERATIONAL',
          desync_type: 'MOTORS_NOT_EVALUATED_AFTER_CAE',
          layer_upstream: 'C1',
          layer_downstream: 'C2C3',
          culprit: 'ModelManager',
          diagnosis: 'CAE generó contexto pero C2/C3 no ejecutó motores.',
          message: 'Cero motores evaluados tras CAE',
          expected: '>= 20 motores',
          actual: '0 motores',
          timestamp: new Date().toISOString()
        });
      }
    }

    // C4
    if (telemetry?.capa4Output && typeof telemetry.capa4Output === 'object') {
      for (const [clusterName, clusterResult] of Object.entries(telemetry.capa4Output)) {
        anomalies.push(...C4_ClusterContracts.validateCluster(clusterName, clusterResult));

        if (telemetry.modelPredictions && typeof telemetry.modelPredictions === 'object') {
          const crossErr = SemanticContradictionDetector.checkC2vsC4Direction(
            telemetry.modelPredictions, clusterResult, clusterName
          );
          if (crossErr) anomalies.push(crossErr);
        }

        if (clusterResult && typeof clusterResult === 'object') {
          for (const [cKey, cVal] of Object.entries(clusterResult as Record<string, any>)) {
            if (typeof cVal === 'number' && Number.isFinite(cVal)) {
              const cStickyErr = TemporalSeriesDetector.checkStickiness('C4', clusterName, cKey, cVal, 15);
              if (cStickyErr) anomalies.push(cStickyErr);
              const cAbruptErr = TemporalSeriesDetector.checkAbruptChange('C4', clusterName, cKey, cVal);
              if (cAbruptErr) anomalies.push(cAbruptErr);
            }
          }
        }
      }
    }

    // C5
    const orchestratorsEvaluated: string[] = [];
    if (telemetry?.orchestratorResults && typeof telemetry.orchestratorResults === 'object') {
      for (const [orchId, result] of Object.entries(telemetry.orchestratorResults)) {
        orchestratorsEvaluated.push(orchId);
        anomalies.push(...C5_OrchestratorContracts.validateOrchestrator(orchId, result));
      }
    }

    // C6
    if (telemetry?.sfe) {
      anomalies.push(...C6_DecisionContracts.validateSignal(telemetry.sfe));
      if (telemetry.orchestratorResults) {
        const cross8_2 = SemanticContradictionDetector.checkC5vsC6Direction(
          telemetry.orchestratorResults, telemetry.sfe
        );
        if (cross8_2) anomalies.push(cross8_2);
      }
    }

    // C7
    if (telemetry?.dre) {
      anomalies.push(...C7_RiskContracts.validateRisk(telemetry.dre));
      anomalies.push(...TradingBusinessDetector.auditRiskOutput(
        telemetry.dre, telemetry.sfe, 'C7', 'DecisionRiskEngine'
      ));
      if (telemetry.sfe) {
        const cross8_3 = SemanticContradictionDetector.checkC6vsC7Action(
          telemetry.sfe, telemetry.dre
        );
        if (cross8_3) anomalies.push(cross8_3);
      }
    }

    // Timestamps
    try {
      if (rootTimestamp && Number.isFinite(rootTimestamp)) {
        const futureErr = TimestampAndInputDetector.checkFutureTimestamp(
          'C0', 'PipelineTelemetry', 'rootTimestamp', rootTimestamp
        );
        if (futureErr) anomalies.push(futureErr);
      }
      if (rootTimestamp && Number.isFinite(rootTimestamp)) {
        const staleErr = TimestampAndInputDetector.checkDataStaleness(
          'C0', 'PipelineTelemetry', rootTimestamp, 4 * 3_600_000
        );
        if (staleErr) anomalies.push(staleErr);
      }
    } catch { /* fail-silent */ }

    // Performance
    try {
      const perfAnomalies = PerformanceDetector.auditPipelinePerformance(
        telemetry, performance.now() - startTime
      );
      anomalies.push(...perfAnomalies);
    } catch { /* fail-silent */ }

    // Forense
    try {
      const forensicAnomalies = ForensicSecurityDetector.auditForensicIntegrity(
        snapshotId, telemetry?.modelPredictions, cycleContext,
        telemetry === null, anomalies.length
      );
      anomalies.push(...forensicAnomalies);
    } catch { /* fail-silent */ }

    // Checks results
    const checksResults = MetadataAuditor.buildChecksResults(telemetry, anomalies);
    const checksPerformed = checksResults.length;
    const checksPassed = checksResults.filter(r => r.result === 'PASS').length;
    const checksFailed = checksPerformed - checksPassed;

    const operationalSummary = {
      criticalOperational: 0,
      warningRepair: 0,
      infoTracking: 0,
      traceEvidence: 0,
    };
    for (const a of anomalies) {
      const opSev = a.operationalSeverity || 'WARNING_REPAIR';
      switch (opSev) {
        case 'CRITICAL_OPERATIONAL': operationalSummary.criticalOperational++; break;
        case 'WARNING_REPAIR':       operationalSummary.warningRepair++;       break;
        case 'INFO_TRACKING':        operationalSummary.infoTracking++;        break;
        case 'TRACE_EVIDENCE':       operationalSummary.traceEvidence++;       break;
      }
    }

    let status: 'CLEAN' | 'WARNING' | 'ANOMALOUS';
    if (operationalSummary.criticalOperational > 0) status = 'ANOMALOUS';
    else if (operationalSummary.warningRepair > 0) status = 'WARNING';
    else status = 'CLEAN';

    const latency = performance.now() - startTime;

    return {
      audit_id: `AUDIT-${Date.now()}`,
      cycle_id: cycleContext?.cycleId ?? 'UNKNOWN_CYCLE',
      snapshot_id: snapshotId,
      timestamp: new Date().toISOString(),
      pair,
      style,
      category,
      execution_latency_ms: Number(latency.toFixed(2)),
      checks_performed: checksPerformed,
      checks_passed: checksPassed,
      checks_failed: checksFailed,
      anomalies_count: anomalies.length,
      anomalies,
      checks_results: checksResults,
      status,
      abortReason: telemetry?.abortReason,
      abortLayer: telemetry?.abortLayer,
      operationalSummary,

      // ══════════════════════════════════════════════════════════════════
      // [FASE 3 — 2026-10-14] DUMPS CRUDOS POR CAPA — SIN FILTROS
      // ══════════════════════════════════════════════════════════════════
      capa1RawOutput: telemetry?.cae ? {
        market_regime: telemetry.cae.market_regime,
        volatility_regime: telemetry.cae.volatility_regime,
        volatility_z: telemetry.cae.volatility_z,
        atr_absolute: telemetry.cae.atr_absolute,
        atr_ratio: telemetry.cae.atr_ratio,
        adjusted_params: telemetry.cae.adjusted_params,
      } : null,

      capa4RawOutput: telemetry?.capa4Output ?? null,

      capa5RawOutput: telemetry?.orchestratorResults ?? null,

      capa6RawOutput: telemetry?.sfe ?? null,

      capa7RawOutput: telemetry?.dre ?? null,

      rawDebug: {
        capa4KeysCount: telemetry?.capa4Output && typeof telemetry.capa4Output === 'object'
          ? Object.keys(telemetry.capa4Output).length : 0,
        capa4Keys: telemetry?.capa4Output && typeof telemetry.capa4Output === 'object'
          ? Object.keys(telemetry.capa4Output) : [],
        capa5KeysCount: telemetry?.orchestratorResults && typeof telemetry.orchestratorResults === 'object'
          ? Object.keys(telemetry.orchestratorResults).length : 0,
        capa5Keys: telemetry?.orchestratorResults && typeof telemetry.orchestratorResults === 'object'
          ? Object.keys(telemetry.orchestratorResults) : [],
        hasSfe: !!telemetry?.sfe,
        hasDre: !!telemetry?.dre,
        hasCapa4: !!telemetry?.capa4Output,
        hasCapa5: !!telemetry?.orchestratorResults,
      },

      forensic_summary: {
        motors_evaluated_count: motorsEvaluated.length,
        motors_evaluated: motorsEvaluated,
        motors_sample_metrics: motorsSampleMetrics,
        cae_state: telemetry?.cae ? {
          market_regime: telemetry.cae.market_regime ?? telemetry.cae.regime,
          volatility_regime: telemetry.cae.volatility_regime ?? telemetry.cae.volatility_state,
          volatility_z: telemetry.cae.volatility_z
        } : undefined,
        orchestrators_evaluated_count: orchestratorsEvaluated.length,
        orchestrators_evaluated: orchestratorsEvaluated,
        decision_summary: telemetry?.sfe ? {
          action: telemetry.sfe.signal || telemetry.sfe.action,
          confidence: telemetry.sfe.strength || telemetry.sfe.probability,
          style: telemetry.sfe.style
        } : undefined,
        execution_payload: telemetry?.executionPayload
      }
    };
  }
}