/**
 * PerformanceDetector.ts
 *
 * DETECTOR — CATEGORÍA 13: PERFORMANCE / RECURSOS
 * Detecta degradación de rendimiento, memory leaks y cuellos de botella en el pipeline.
 *
 *   13.1  Latencia > umbral — cualquier componente > X ms
 *   13.2  Memory leak — buffer sin límite (complemento runtime de Cat. 6.7)
 *   13.3  Crecimiento sostenido de RAM — buffers no limpiados (N ticks creciendo)
 *   13.4  Event loop bloqueado — pipeline total > 60s
 *   13.5  Recomputación innecesaria — cálculo duplicado detectado entre clústeres
 *
 * Referencia profesional:
 *   - FIX Protocol latency SLA: < 1ms para market data, < 10ms para order routing
 *   - ISO/IEC 25010 §8.5 Performance Efficiency
 *   - Google SRE Book — Golden Signals: Latency, Traffic, Errors, Saturation
 */

import { AuditAnomaly } from '../core/AuditTypes';

// ─── UMBRALES DE LATENCIA POR COMPONENTE (ms) ─────────────────────────────────
const LATENCY_THRESHOLDS_MS: Record<string, number> = {
  'C1_CAE':              50,   // CAE debe completarse en < 50ms
  'C2C3_Motors':        200,   // 30 motores < 200ms total
  'C4_Clusters':         50,   // Clústeres < 50ms
  'C5_Orchestrator':     30,   // Orquestador < 30ms
  'C6_SFE':              20,   // Signal Fusion < 20ms
  'C7_DRE':              20,   // Risk Engine < 20ms
  'PIPELINE_TOTAL':     500,   // Pipeline completo < 500ms
  'AUDIT_SYSTEM':        35,   // El auditor mismo < 35ms (tolerancia de warm-up JIT)
};

// ─── HISTORIA DE LATENCIAS ROLLING ────────────────────────────────────────────
const latencyHistory: Map<string, number[]> = new Map();
// ─── CONTADOR DE CRECIMIENTO DE MEMORIA ───────────────────────────────────────
const memoryGrowthTracker: Map<string, { sizes: number[]; lastAlert: number }> = new Map();
// ─── DETECTOR DE CÓMPUTO DUPLICADO ────────────────────────────────────────────
const computeHashCache: Map<string, { hash: string; component: string; tick: number }> = new Map();
let currentTick = 0;

export class PerformanceDetector {

  // ── CHECK 13.1: Latencia de componente > umbral ────────────────────────────
  public static checkComponentLatency(
    layer: string,
    componentId: string,
    latencyMs: number,
    customThresholdMs?: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(latencyMs) || latencyMs < 0) return null;

      const thresholdKey = componentId.includes('PIPELINE') ? 'PIPELINE_TOTAL'
        : componentId.includes('CAE') ? 'C1_CAE'
        : componentId.includes('Motor') || layer === 'C2C3' ? 'C2C3_Motors'
        : componentId.includes('Cluster') || layer === 'C4' ? 'C4_Clusters'
        : componentId.includes('Orchestrator') || layer === 'C5' ? 'C5_Orchestrator'
        : componentId.includes('SFE') || layer === 'C6' ? 'C6_SFE'
        : componentId.includes('DRE') || layer === 'C7' ? 'C7_DRE'
        : componentId.includes('Audit') ? 'AUDIT_SYSTEM'
        : 'PIPELINE_TOTAL';

      const threshold = customThresholdMs ?? LATENCY_THRESHOLDS_MS[thresholdKey] ?? 500;

      // Registrar en historia rolling
      const key = `${layer}:${componentId}`;
      const hist = latencyHistory.get(key) ?? [];
      hist.push(latencyMs);
      if (hist.length > 50) hist.shift();
      latencyHistory.set(key, hist);

      if (latencyMs > threshold) {
        // Calcular p95 de latencias históricas
        const sorted = [...hist].sort((a, b) => a - b);
        const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? latencyMs;

        return {
          detector: 'PerformanceDetector',
          category: 13,
          check_id: '13.1',
          layer,
          component: componentId,
          field: 'execution_latency_ms',
          severity: latencyMs > threshold * 3 ? 'CRITICAL' : 'WARN',
          culprit: componentId,
          diagnosis:
            `Latencia excesiva en '${componentId}': ${latencyMs.toFixed(1)}ms > umbral=${threshold}ms. ` +
            `P95 histórico: ${p95.toFixed(1)}ms. ` +
            `En un sistema de scalping HFT, una latencia > ${threshold}ms en ${componentId} ` +
            `puede provocar: (a) slippage en la ejecución de órdenes, ` +
            `(b) señales obsoletas al llegar al broker, ` +
            `(c) violación del SLA de latencia del pipeline total (<500ms). ` +
            `Investigar: cálculos O(n²) en el motor, buffers grandes, operaciones síncronas bloqueantes.`,
          message: `[13.1] Latencia excesiva: ${componentId} = ${latencyMs.toFixed(1)}ms (umbral: ${threshold}ms)`,
          expected: `<= ${threshold}ms`,
          actual: `${latencyMs.toFixed(1)}ms`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 13.4: Pipeline total > 60 segundos (event loop bloqueado) ────────
  public static checkPipelineBlockage(
    pipelineLatencyMs: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(pipelineLatencyMs)) return null;
      const threshold = 60_000; // 60 segundos

      if (pipelineLatencyMs > threshold) {
        return {
          detector: 'PerformanceDetector',
          category: 13,
          check_id: '13.4',
          layer: 'PIPELINE',
          component: 'TradingPipeline',
          field: 'total_latency_ms',
          severity: 'CRITICAL',
          culprit: 'TradingPipeline',
          diagnosis:
            `Pipeline bloqueado: latencia total = ${(pipelineLatencyMs / 1000).toFixed(1)}s (umbral: 60s). ` +
            `Un pipeline bloqueado por > 60s indica que el event loop de Node.js está saturado. ` +
            `Consecuencias críticas: (a) decenas de ticks procesados en cola → señales obsoletas, ` +
            `(b) potencial timeout del servidor MT5 → pérdida de conexión con el broker, ` +
            `(c) órdenes con precios de hace 60s enviadas al mercado actual. ` +
            `Verificar: operaciones síncronas O(n²), I/O bloqueante sin await, loops infinitos.`,
          message: `[13.4] 🚨 Pipeline bloqueado: ${(pipelineLatencyMs / 1000).toFixed(1)}s de ejecución (umbral: 60s)`,
          expected: `Pipeline total < 60s`,
          actual: `${(pipelineLatencyMs / 1000).toFixed(1)}s`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 13.3: Crecimiento sostenido de RAM (buffers no limpiados) ─────────
  public static checkMemoryGrowth(
    componentId: string,
    currentMemoryItems: number,
    maxExpected: number = 1000,
    consecutiveGrowthTicks: number = 15
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(currentMemoryItems)) return null;

      const key = componentId;
      const tracker = memoryGrowthTracker.get(key) ?? { sizes: [], lastAlert: 0 };
      tracker.sizes.push(currentMemoryItems);
      if (tracker.sizes.length > 30) tracker.sizes.shift();
      memoryGrowthTracker.set(key, tracker);

      if (tracker.sizes.length < consecutiveGrowthTicks) return null;

      // Detectar si los últimos N valores muestran crecimiento monotónico
      const recent = tracker.sizes.slice(-consecutiveGrowthTicks);
      const isMonotonicallyGrowing = recent.every((v, i) => i === 0 || v >= recent[i - 1]);
      const growthRate = ((recent[recent.length - 1] - recent[0]) / (recent[0] || 1)) * 100;

      if (isMonotonicallyGrowing && currentMemoryItems > maxExpected && growthRate > 10) {
        return {
          detector: 'PerformanceDetector',
          category: 13,
          check_id: '13.3',
          layer: 'SYSTEM',
          component: componentId,
          field: 'memory_items_count',
          severity: 'CRITICAL',
          culprit: componentId,
          diagnosis:
            `Crecimiento sostenido de memoria en '${componentId}': ` +
            `${recent[0]} → ${currentMemoryItems} items en ${consecutiveGrowthTicks} ticks ` +
            `(crecimiento: +${growthRate.toFixed(1)}%, máximo esperado: ${maxExpected}). ` +
            `Los buffers están acumulando datos sin rotación. ` +
            `Si el sistema procesa ~100 ticks/hora y el buffer crece ${growthRate.toFixed(0)}% ` +
            `cada ${consecutiveGrowthTicks} ticks, en 24h habrá OOM. ` +
            `Implementar: (a) buffer circular con .shift(), (b) .splice(0, overflow) periódico, ` +
            `(c) WeakMap para cachés de larga duración.`,
          message: `[13.3] Memory leak sostenido en ${componentId}: ${currentMemoryItems} items (+${growthRate.toFixed(0)}% en ${consecutiveGrowthTicks} ticks)`,
          expected: `<= ${maxExpected} items (buffer circular)`,
          actual: `${currentMemoryItems} items y creciendo`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── CHECK 13.5: Recomputación innecesaria (cómputo duplicado entre clústeres) ─
  // Detecta cuando dos componentes distintos calculan exactamente el mismo resultado
  public static checkDuplicateComputation(
    componentId: string,
    computationKey: string,
    resultValue: number
  ): AuditAnomaly | null {
    try {
      if (!Number.isFinite(resultValue)) return null;

      currentTick++;
      // Hash simple: clave + valor redondeado a 6 decimales
      const hash = `${computationKey}:${resultValue.toFixed(6)}`;
      const cached = computeHashCache.get(hash);

      computeHashCache.set(hash, { hash, component: componentId, tick: currentTick });

      // Si el mismo hash fue calculado por un componente DIFERENTE en el mismo tick
      if (cached && cached.component !== componentId && cached.tick === currentTick) {
        return {
          detector: 'PerformanceDetector',
          category: 13,
          check_id: '13.5',
          layer: 'SYSTEM',
          component: `${cached.component} + ${componentId}`,
          field: computationKey,
          severity: 'WARN',
          culprit: `${cached.component} y ${componentId}`,
          diagnosis:
            `Cómputo duplicado detectado: '${computationKey}'=${resultValue.toFixed(6)} ` +
            `calculado independientemente por '${cached.component}' y '${componentId}' en el mismo tick. ` +
            `Este cálculo podría centralizarse en una caché compartida del ciclo, ` +
            `eliminando el cómputo redundante y reduciendo la latencia total del pipeline. ` +
            `Patrón recomendado: calcular una vez en C1/C4 y pasar como parámetro aguas abajo.`,
          message: `[13.5] Cómputo duplicado: '${computationKey}'=${resultValue.toFixed(4)} calculado por ${cached.component} Y ${componentId}`,
          expected: `Cálculo centralizado (single source of truth)`,
          actual: `Duplicado en ${cached.component} y ${componentId}`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch { /* fail-silent */ }
    return null;
  }

  // ── AUDITORÍA DE LATENCIA DE PIPELINE (método de entrada principal) ────────
  public static auditPipelinePerformance(
    telemetry: any,
    auditLatencyMs: number
  ): AuditAnomaly[] {
    const anomalies: AuditAnomaly[] = [];
    try {
      // Check 13.1: Latencia total del pipeline
      const pipelineLatency = telemetry?.latency;
      if (typeof pipelineLatency === 'number') {
        const latErr = this.checkComponentLatency('PIPELINE', 'TradingPipeline', pipelineLatency, 500);
        if (latErr) anomalies.push(latErr);

        // Check 13.4: Pipeline > 60 segundos (bloqueado)
        const blockErr = this.checkPipelineBlockage(pipelineLatency);
        if (blockErr) anomalies.push(blockErr);
      }

      // Check 13.1: Latencia del auditor mismo
      if (auditLatencyMs > LATENCY_THRESHOLDS_MS['AUDIT_SYSTEM']) {
        const auditLatErr = this.checkComponentLatency('AUDIT', 'AuditSystem', auditLatencyMs, 10);
        if (auditLatErr) anomalies.push(auditLatErr);
      }

      // Check 13.3: Memoria del motor de auditoría (número de buffers activos)
      const auditBufferCount = (latencyHistory.size + memoryGrowthTracker.size + computeHashCache.size);
      const memErr = this.checkMemoryGrowth('AuditSystem_InternalBuffers', auditBufferCount, 5000, 15);
      if (memErr) anomalies.push(memErr);

    } catch { /* fail-silent */ }
    return anomalies;
  }
}