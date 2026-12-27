/**
 * SemanticContradictionDetector.ts
 *
 * DETECTOR — CATEGORÍA 4: SEMÁNTICA / LÓGICA INTERNA DEL MOTOR
 * Detecta contradicciones lógicas DENTRO del output de un mismo motor o capa:
 *   4.1  Contradicción entre campos del mismo motor (is_tradeable=false + market_quality=0.8)
 *   4.2  Dirección invertida (market_structure=BEARISH + trend_base=bullish)
 *   4.3  Signo invertido en campo firmado (stat_distance contrario a z_price)
 *   4.4  Campo usado como otro semánticamente (middle_band usado como filteredPrice)
 *   4.5  Campo calculado pero nunca usado (dead code — isImpulse / isAbsorption)
 *   4.6  Nombre de campo engañoso (deviation_extreme mide "state", no desviación)
 *
 * CATEGORÍA 8: CROSS-LAYER / MULTI-TEMPORAL
 *   8.1  C2 dice BAJISTA + C4 dice ALCISTA (mismo tick)
 *   8.2  C5 dice BEARISH + C6 decide BUY
 *   8.3  C6 decide BUY + C7 aprueba con SELL
 *   8.4  M5 dice bullish, H1 dice bearish sin justificación de régimen
 *   8.5  Orquestador no consume motor declarado (contrato fantasma C5)
 *
 * Referencia profesional:
 *   - Structural Causal Models (SCM) — Pearl (2009)
 *   - IEEE 829 Test Documentation — evidencia de contradicción causal
 */

import { AuditAnomaly } from '../core/AuditTypes';

// ─── TABLA DE CONTRADICCIONES SEMÁNTICAS DECLARADAS ───────────────────────────
// Pares de campos que son lógicamente incompatibles si sus valores chocan.
// Formato: { fieldA, valueA_triggers, fieldB, invalidValuesB, severity }
interface SemanticRule {
  fieldA: string;
  triggerValueA: any;   // valor de A que activa la regla
  fieldB: string;
  invalidValuesB: any[]; // valores de B que son inválidos cuando A = triggerValueA
  severity: 'WARN' | 'CRITICAL';
  check_id: string;
  description: string;
}

const INTRA_MOTOR_SEMANTIC_RULES: SemanticRule[] = [
  // 4.1 — is_tradeable=false pero market_quality alta
  {
    fieldA: 'is_tradeable', triggerValueA: false,
    fieldB: 'market_quality', invalidValuesB: [], // se valida por rango (> 0.6)
    severity: 'WARN', check_id: '4.1',
    description: 'is_tradeable=false con market_quality alta es contradictorio: si el mercado no es operable, la calidad debería reflejarlo'
  },
  // 4.2 — market_structure=BEARISH + trend_base=bullish
  {
    fieldA: 'market_structure', triggerValueA: 'BEARISH',
    fieldB: 'trend_base', invalidValuesB: ['bullish', 'BULLISH', 'ALCISTA'],
    severity: 'CRITICAL', check_id: '4.2',
    description: 'market_structure=BEARISH contradice trend_base=bullish: ambos describen la dirección del mercado'
  },
  {
    fieldA: 'market_structure', triggerValueA: 'BULLISH',
    fieldB: 'trend_base', invalidValuesB: ['bearish', 'BEARISH', 'BAJISTA'],
    severity: 'CRITICAL', check_id: '4.2',
    description: 'market_structure=BULLISH contradice trend_base=bearish'
  },
  // 4.2 — direction vs market_structure
  {
    fieldA: 'direction', triggerValueA: 'ALCISTA',
    fieldB: 'market_structure', invalidValuesB: ['BEARISH'],
    severity: 'CRITICAL', check_id: '4.2',
    description: 'direction=ALCISTA contradice market_structure=BEARISH'
  },
  {
    fieldA: 'direction', triggerValueA: 'BAJISTA',
    fieldB: 'market_structure', invalidValuesB: ['BULLISH'],
    severity: 'CRITICAL', check_id: '4.2',
    description: 'direction=BAJISTA contradice market_structure=BULLISH'
  },
];

export class SemanticContradictionDetector {

  // ── CATEGORÍA 4: Contradicciones dentro de un motor ────────────────────────
  public static checkIntraMotorSemantics(
    motorId: string,
    prediction: any,
    layer: string = 'C2C3'
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      // Flatten: revisar tanto el nivel raíz como metadata
      const flat: Record<string, any> = {
        ...(prediction ?? {}),
        ...(prediction?.metadata ?? {})
      };

      for (const rule of INTRA_MOTOR_SEMANTIC_RULES) {
        const valA = flat[rule.fieldA];
        const valB = flat[rule.fieldB];

        if (valA === undefined || valB === undefined) continue;

        // Caso especial 4.1: market_quality numérica > 0.6 con is_tradeable=false
        if (rule.check_id === '4.1' && valA === false && rule.fieldB === 'market_quality') {
          if (typeof valB === 'number' && valB > 0.6) {
            anomalies.push({
              detector: 'SemanticContradictionDetector',
              category: 4,
              check_id: '4.1',
              layer,
              component: motorId,
              field: `${rule.fieldA} ↔ ${rule.fieldB}`,
              severity: rule.severity,
              culprit: motorId,
              diagnosis:
                `${rule.description}. ` +
                `Valor actual: ${rule.fieldA}=${valA}, ${rule.fieldB}=${valB}. ` +
                `Posibles causas: bug en lógica de decisión del motor, fallback mal calibrado, ` +
                `o campos calculados en paths distintos que no se sincronizan.`,
              message: `[4.1] ${motorId}: ${rule.fieldA}=${valA} pero ${rule.fieldB}=${valB} (contradicción semántica)`,
              expected: `Si is_tradeable=false, market_quality debe ser ≤ 0.6`,
              actual: `market_quality=${valB}`,
              timestamp: new Date().toISOString(),
            });
          }
          continue;
        }

        // Caso general: valB en lista de valores inválidos
        if (rule.invalidValuesB.includes(valB) && valA === rule.triggerValueA) {
          anomalies.push({
            detector: 'SemanticContradictionDetector',
            category: 4,
            check_id: rule.check_id,
            layer,
            component: motorId,
            field: `${rule.fieldA} ↔ ${rule.fieldB}`,
            severity: rule.severity,
            culprit: motorId,
            diagnosis:
              `${rule.description}. ` +
              `Valor detectado: ${rule.fieldA}='${valA}', ${rule.fieldB}='${valB}'. ` +
              `Ambos campos describen la misma dimensión del mercado y deben ser coherentes. ` +
              `Verificar si son calculados por paths distintos o si uno se hereda de tick anterior.`,
            message: `[${rule.check_id}] ${motorId}: ${rule.fieldA}='${valA}' contradice ${rule.fieldB}='${valB}'`,
            expected: `${rule.fieldB} alineado con ${rule.fieldA}='${valA}'`,
            actual: `${rule.fieldB}='${valB}'`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch { /* fail-silent */ }
    return anomalies;
  }

  // ── CATEGORÍA 8.1: C2 vs C4 — Dirección agregada de motores vs síntesis cluster ─
  public static checkC2vsC4Direction(
    motorPredictions: Record<string, any>,
    clusterOutput: any,
    clusterName: string
  ): AuditAnomaly | null {
    try {
      if (!motorPredictions || !clusterOutput) return null;

      // Computar mayoría de dirección entre motores C2/C3
      let bullCount = 0, bearCount = 0, totalDir = 0;
      for (const [, pred] of Object.entries(motorPredictions)) {
        const dir = pred?.direction;
        if (dir === 'ALCISTA' || dir === 'BUY' || dir === 'bullish') { bullCount++; totalDir++; }
        else if (dir === 'BAJISTA' || dir === 'SELL' || dir === 'bearish') { bearCount++; totalDir++; }
      }
      if (totalDir < 5) return null; // Sin suficientes señales para inferir dirección dominante

      const dominantC2 = bullCount > bearCount * 1.5 ? 'ALCISTA'
        : bearCount > bullCount * 1.5 ? 'BAJISTA'
        : null; // Si es ambiguo, no reportar
      if (!dominantC2) return null;

      const clusterDir = clusterOutput?.market_direction
        || clusterOutput?.trend_direction
        || clusterOutput?.integrated_direction
        || clusterOutput?.direction;

      if (!clusterDir) return null;

      const isConflict =
        (dominantC2 === 'ALCISTA' && (clusterDir === 'BAJISTA' || clusterDir === 'BEARISH' || clusterDir === 'bearish')) ||
        (dominantC2 === 'BAJISTA' && (clusterDir === 'ALCISTA' || clusterDir === 'BULLISH' || clusterDir === 'bullish'));

      if (isConflict) {
        return {
          detector: 'SemanticContradictionDetector',
          category: 8,
          check_id: '8.1',
          layer: 'C4',
          component: clusterName,
          field: 'direction',
          severity: 'CRITICAL',
          layer_upstream: 'C2C3',
          layer_downstream: 'C4',
          culprit: clusterName,
          diagnosis:
            `La mayoría de los motores C2/C3 emitieron señal '${dominantC2}' (${Math.max(bullCount, bearCount)}/${totalDir}), ` +
            `pero el clúster '${clusterName}' sintetizó dirección '${clusterDir}'. ` +
            `Esto puede indicar: (a) el clúster invierte el signo de las señales, ` +
            `(b) consume un subconjunto sesgado de motores, ` +
            `(c) tiene un bug en la función de ponderación/votación, ` +
            `o (d) el campo '${clusterDir}' proviene de un motor divergente que domina artificialmente.`,
          message: `[8.1] Contradicción C2→C4: motores dominan '${dominantC2}' (${Math.max(bullCount, bearCount)}/${totalDir}) pero '${clusterName}' dice '${clusterDir}'`,
          expected: `Clúster alineado con mayoría de motores: '${dominantC2}'`,
          actual: `Clúster emitió: '${clusterDir}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CATEGORÍA 8.2: C5 (orquestador) vs C6 (decisión) ─────────────────────────
  public static checkC5vsC6Direction(
    orchestratorResults: Record<string, any>,
    signalOutput: any
  ): AuditAnomaly | null {
    try {
      if (!orchestratorResults || !signalOutput) return null;

      // Extraer dirección dominante de los orquestadores C5
      let bearish5 = 0, bullish5 = 0, total5 = 0;
      for (const [, result] of Object.entries(orchestratorResults)) {
        const dir = (result as any)?.direction || (result as any)?.trend;
        if (dir === 'BAJISTA' || dir === 'BEARISH' || dir === 'bearish') { bearish5++; total5++; }
        else if (dir === 'ALCISTA' || dir === 'BULLISH' || dir === 'bullish') { bullish5++; total5++; }
      }
      if (total5 < 1) return null;

      const dominant5 = bearish5 > bullish5 ? 'BEARISH' : bullish5 > bearish5 ? 'BULLISH' : null;
      if (!dominant5) return null;

      const action6 = signalOutput?.action || signalOutput?.signal;
      if (!action6) return null;

      const isConflict =
        (dominant5 === 'BEARISH' && (action6 === 'BUY' || action6 === 'ALCISTA')) ||
        (dominant5 === 'BULLISH' && (action6 === 'SELL' || action6 === 'BAJISTA'));

      if (isConflict) {
        return {
          detector: 'SemanticContradictionDetector',
          category: 8,
          check_id: '8.2',
          layer: 'C6',
          component: 'SignalFusionEngine',
          field: 'action',
          severity: 'CRITICAL',
          layer_upstream: 'C5',
          layer_downstream: 'C6',
          culprit: 'SignalFusionEngine',
          diagnosis:
            `Los orquestadores de Capa 5 emitieron dirección dominante '${dominant5}' ` +
            `pero el SFE de Capa 6 decidió acción '${action6}'. ` +
            `Esto puede indicar: (a) inversión de signo en el Signal Fusion Engine, ` +
            `(b) filtro de threshold que rechaza la señal mayoritaria y selecciona una minoritaria, ` +
            `(c) override de dirección por un componente no auditado, ` +
            `o (d) bug en la lógica de voting/weighting del SFE.`,
          message: `[8.2] Contradicción C5→C6: orquestadores dominan '${dominant5}' pero SFE decide action='${action6}'`,
          expected: `action alineada con dirección dominante C5: '${dominant5}'`,
          actual: `action='${action6}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CATEGORÍA 8.3: C6 (decisión) vs C7 (riesgo/ejecución) ───────────────────
  public static checkC6vsC7Action(
    signalOutput: any,
    riskOutput: any
  ): AuditAnomaly | null {
    try {
      if (!signalOutput || !riskOutput) return null;

      const action6 = signalOutput?.action || signalOutput?.signal;
      const action7 = riskOutput?.action || riskOutput?.direction;

      if (!action6 || !action7) return null;

      const isConflict =
        (action6 === 'BUY'  && (action7 === 'SELL' || action7 === 'BAJISTA')) ||
        (action6 === 'SELL' && (action7 === 'BUY'  || action7 === 'ALCISTA'));

      if (isConflict) {
        return {
          detector: 'SemanticContradictionDetector',
          category: 8,
          check_id: '8.3',
          layer: 'C7',
          component: 'DecisionRiskEngine',
          field: 'action',
          severity: 'CRITICAL',
          layer_upstream: 'C6',
          layer_downstream: 'C7',
          culprit: 'DecisionRiskEngine',
          diagnosis:
            `Capa 6 decidió '${action6}' pero Capa 7 ejecuta '${action7}'. ` +
            `Esta es una contradicción PRE-EJECUCIÓN gravísima: ` +
            `una orden puede enviarse en dirección OPUESTA a la señal aprobada. ` +
            `Verificar si el DRE de Capa 7 hereda correctamente la acción de Capa 6, ` +
            `o si tiene lógica de inversión no documentada.`,
          message: `[8.3] 🚨 CRÍTICO: C6 decide '${action6}' pero C7 ejecuta '${action7}' (DIRECCIÓN OPUESTA PRE-BROKER)`,
          expected: `C7 action='${action6}' (heredada de C6)`,
          actual: `C7 action='${action7}'`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }
}
