// ============================================================================
// NQCL-8 — HISTORICAL ENGINE — INDEX
// ============================================================================
// Exportaciones públicas del Sistema 8 de Ingesta Histórica.
// ============================================================================

export { HistoricalDataStore }         from './HistoricalDataStore';
export type { OHLCVCandle, SaveResult } from './HistoricalDataStore';

export { HistoricalTelemetryBridge }  from './HistoricalTelemetryBridge';
export type { BridgeStatus }          from './HistoricalTelemetryBridge';

export { HistoricalEngineScheduler }  from './HistoricalEngineScheduler';

export { AgenteIngesta_Historica }    from './agents/AgenteIngesta_Historica';
export type { IngestResult }          from './agents/AgenteIngesta_Historica';
