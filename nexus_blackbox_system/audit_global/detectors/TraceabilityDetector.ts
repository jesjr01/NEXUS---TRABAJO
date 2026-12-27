/**
 * TraceabilityDetector.ts
 *
 * DETECTOR — CATEGORÍA 1: TRAZABILIDAD / CONEXIÓN
 * Detecta roturas en la cadena de identificación entre motores, clústeres y contratos:
 *   1.1  model_type ≠ id declarado del motor
 *   1.2  Campo phantom (motor emite A, clúster declara leer B)
 *   1.3  Contrato Router desactualizado
 *   1.4  Motor en CLUSTER_CONTRACTS no consumido
 *   1.5  Campo leído por clúster que no existe en la salida real del motor
 *   1.6  Ruta predictions['X'] con nombre incorrecto
 *   1.7  Motor huérfano — emite output pero no aparece en contrato
 *
 * [FASE 2 — 2026-10-13] INTEGRACIÓN HÍBRIDA CON SOURCE CODE API
 *   Motivo: el check 1.2 usaba una lista hardcodeada KNOWN_PHANTOM_ALIASES que
 *   contenía falsos positivos (ej. ['market_regime', 'hmm_regime'] cuando
 *   hmm_regime ES el campo canónico del HMMModel).
 *   Ahora se consulta la Source Code API para verificar si el campo emitido
 *   está declarado en el código fuente del motor. Si está declarado → no es
 *   phantom → INFO_TRACKING. Si no está declarado → sí es phantom → WARNING_REPAIR.
 *   El check SIGUE reportando (contador de visibilidad).
 *
 * Estándar de referencia:
 *   - IEEE 1012 (Software Verification and Validation)
 *   - SBFL (Spectrum-Based Fault Localization)
 */

import { AuditAnomaly } from '../core/AuditTypes';
// [FASE 2 — 2026-10-13] Import Source Code API para verificar campos declarados
import { SourceCodeAPI } from '../../source_api';

// ─── CATÁLOGO CANÓNICO DE MOTORES DEL SISTEMA ─────────────────────────────────
export const CANONICAL_MOTOR_IDS: ReadonlySet<string> = new Set([
  'math_basic_sr_v2',
  'math_basic_market_structure_v2',
  'math_basic_liquidity_volume_v2',
  'math_basic_trend_base_v2',
  'math_basic_volatility_base_v2',
  'math_basic_fibonacci_round_v2',
  'math_basic_momentum_v1',
  'math_basic_zscore_v1',
  'math_basic_vwap_v1',
  'math_basic_bollinger_v1',
  'math_basic_efficiency_v1',
  'math_basic_session_v1',
  'math_basic_orderflow_v1',
  'math_basic_microstructure_regime_v1',
  'math_basic_liquidity_map_v1',
  'math_kalman_trend_v2',
  'math_garch_volatility',
  'math_arima_statistical',
  'math_hmm_regime_v2',
  'math_hurst_memory',
  'higuchi_fractal_dimension_v1',
  'inefficiency_detection_v1',
  'permutation_entropy_v1',
  'probabilistic_direction_v1',
  'math_montecarlo_risk',
  'math_var_cvar_risk',
  'math_orderflow_imbalance',
  'kalman_adaptive_bands_v1',
  'quantum_oscillator_v1',
  'mfdfa_hurst_v1',
]);

// ─── ALIAS PHANTOM CONOCIDOS (FALLBACK) ────────────────────────────────────────
// [FASE 2 — 2026-10-13] Lista mantenida como fallback para casos donde la
// Source API no tenga el motor indexado (ej. motores sin model_type visible).
// La verificación real ahora la hace la API consultando el código fuente.
const KNOWN_PHANTOM_ALIASES: Array<[string, string]> = [
  ['market_regime',     'hmm_regime'],
  ['market_regime',     'market_regime_state'],
  ['volatility_regime', 'vol_state'],
  ['volatility_z',      'vol_z'],
];

export class TraceabilityDetector {

  // ── CHECK 1.1: model_type ≠ id del motor ──────────────────────────────────────
  public static checkModelTypeVsId(
    motorId: string,
    prediction: any
  ): AuditAnomaly | null {
    try {
      const modelType: string | undefined = prediction?.metadata?.model_type;
      if (!modelType) return null;

      if (modelType !== motorId) {
        return {
          detector: 'TraceabilityDetector',
          category: 1,
          check_id: '1.1',
          layer: 'C2C3',
          component: motorId,
          field: 'metadata.model_type',
          severity: 'CRITICAL',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: motorId,
          diagnosis:
            `El motor registró su identidad como '${modelType}' pero su ID canónico es '${motorId}'. ` +
            `Esto rompe la trazabilidad forense.`,
          message: `[1.1] model_type='${modelType}' ≠ motorId='${motorId}'`,
          expected: motorId,
          actual: modelType,
          timestamp: new Date().toISOString(),
        };
      }
      return null;
    } catch { return null; }
  }

  // ── CHECK 1.2: Campo phantom (emisión de alias no canónico) ──────────────────
  // [FASE 2 — 2026-10-13] Ahora consulta la Source Code API antes de reportar.
  public static checkPhantomFields(
    motorId: string,
    prediction: any
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      const emittedKeys = new Set([
        ...Object.keys(prediction ?? {}),
        ...Object.keys(prediction?.metadata ?? {})
      ]);

      for (const [canonicalField, phantomAlias] of KNOWN_PHANTOM_ALIASES) {
        if (emittedKeys.has(phantomAlias)) {
          // [FASE 2 — 2026-10-13] Consultar Source API para verificar si el campo
          // está declarado en el código fuente del motor.
          let isDeclaredBySource = false;
          try {
            isDeclaredBySource = SourceCodeAPI.hasField(motorId, phantomAlias);
          } catch { /* fail-silent */ }

          // Si la API confirma que el campo ESTÁ declarado en el motor,
          // no es phantom → INFO_TRACKING (contador de visibilidad).
          // Si la API no lo encuentra, se mantiene la sospecha → WARNING_REPAIR.
          const severity = isDeclaredBySource ? 'INFO' : 'WARN';
          const opSeverity = isDeclaredBySource ? 'INFO_TRACKING' : 'WARNING_REPAIR';

          anomalies.push({
            detector: 'TraceabilityDetector',
            category: 1,
            check_id: '1.2',
            layer: 'C2C3',
            component: motorId,
            field: phantomAlias,
            severity,
            operationalSeverity: opSeverity,
            culprit: motorId,
            diagnosis:
              `Motor '${motorId}' emite '${phantomAlias}'. ` +
              (isDeclaredBySource
                ? `[SOURCE API] El campo está declarado en el código fuente del motor. NO es phantom — es campo canónico.`
                : `[SOURCE API] El campo NO está declarado en el motor. Sospecha de alias phantom. Esperado: '${canonicalField}'.`),
            message: `[1.2] ${isDeclaredBySource ? 'INFO' : 'Phantom'}: ${motorId}.${phantomAlias} (canónico: ${canonicalField})`,
            expected: canonicalField,
            actual: phantomAlias,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  // ── CHECK 1.7: Motor huérfano (no aparece en catálogo canónico) ───────────────
  public static checkOrphanMotor(motorId: string): AuditAnomaly | null {
    try {
      if (!CANONICAL_MOTOR_IDS.has(motorId)) {
        return {
          detector: 'TraceabilityDetector',
          category: 1,
          check_id: '1.7',
          layer: 'C2C3',
          component: motorId,
          severity: 'CRITICAL',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: 'ModelManager',
          diagnosis:
            `El motor '${motorId}' está emitiendo predicciones pero NO figura en el catálogo canónico.`,
          message: `[1.7] Motor huérfano: '${motorId}' no está registrado en el catálogo canónico`,
          expected: `ID en CANONICAL_MOTOR_IDS`,
          actual: motorId,
          timestamp: new Date().toISOString(),
        };
      }
      return null;
    } catch { return null; }
  }

  // ── CHECK 1.5 / 1.6: Campo esperado por clúster que no existe en output ─────
  public static checkMissingExpectedField(
    clusterName: string,
    motorId: string,
    fieldExpected: string,
    motorOutput: any
  ): AuditAnomaly | null {
    try {
      const allKeys = new Set([
        ...Object.keys(motorOutput ?? {}),
        ...Object.keys(motorOutput?.metadata ?? {})
      ]);

      if (!allKeys.has(fieldExpected)) {
        return {
          detector: 'TraceabilityDetector',
          category: 1,
          check_id: '1.5',
          layer: 'C4',
          component: clusterName,
          field: fieldExpected,
          severity: 'CRITICAL',
          operationalSeverity: 'WARNING_REPAIR',
          culprit: motorId,
          diagnosis:
            `El clúster '${clusterName}' espera leer '${fieldExpected}' del motor '${motorId}', ` +
            `pero dicho campo NO existe en el output real del motor.`,
          message: `[1.5] Campo '${fieldExpected}' esperado por '${clusterName}' no existe en output de '${motorId}'`,
          expected: `Campo '${fieldExpected}' presente`,
          actual: `Ausente. Claves: [${[...allKeys].join(', ')}]`,
          timestamp: new Date().toISOString(),
        };
      }
      return null;
    } catch { return null; }
  }

  // ── CHECK 1.3 / 1.4: Contrato de consumo ─────────────────────────────────────
  public static checkMissingDeclaredMotors(
    routerName: string,
    declaredMotorIds: string[],
    actualMotorIds: string[]
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      const actualSet = new Set(actualMotorIds);
      for (const declared of declaredMotorIds) {
        if (!actualSet.has(declared)) {
          anomalies.push({
            detector: 'TraceabilityDetector',
            category: 1,
            check_id: '1.4',
            layer: 'C4',
            component: routerName,
            field: declared,
            severity: 'CRITICAL',
            operationalSeverity: 'WARNING_REPAIR',
            culprit: declared,
            diagnosis:
              `El contrato del router '${routerName}' declara consumir '${declared}', ` +
              `pero NO aparece en los resultados de ejecución de C2/C3.`,
            message: `[1.4] Motor declarado '${declared}' en '${routerName}' NO fue ejecutado`,
            expected: `Motor '${declared}' presente en modelPredictions`,
            actual: `Ausente. Ejecutados: ${actualMotorIds.length}`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }
}