// ============================================================================
// SISTEMA 5 — TELEMETRÍA Y MONITOREO
// NEXUS QUANTUM CONTROL LAYER
// ============================================================================
// RESPONSABILIDAD: Capturar y persistir el estado del pipeline C0→C7
// en cada ciclo de ejecución para generar historial institucional.
//
// FUENTE DE DATOS: PipelineTelemetry (fire-and-forget desde TradingPipeline)
// ESCRIBE EN: store/telemetry_history.json + RAM global
// MODIFICA: NADA del pipeline existente
// ============================================================================

export { TelemetryEngine } from './TelemetryEngine';
export { DriftDetector } from './DriftDetector';
export { ConfidenceDecayMonitor } from './ConfidenceDecayMonitor';
export { AnomalyDetector } from './AnomalyDetector';
export { HealthScoreCalculator } from './HealthScoreCalculator';
export { AgenteTelemetry_Observer } from './agents/AgenteTelemetry_Observer';

export type { TelemetryCycle, TelemetryHistory } from './TelemetryEngine';
