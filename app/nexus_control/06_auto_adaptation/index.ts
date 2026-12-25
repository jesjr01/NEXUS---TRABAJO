// ============================================================================
// SISTEMA 6 — AUTO-ADAPTACIÓN CONTROLADA
// NEXUS QUANTUM CONTROL LAYER
// ============================================================================
export { AutoAdaptationEngine }        from './AutoAdaptationEngine';
export { RegimeChangeDetector }        from './RegimeChangeDetector';
export { ThresholdAdapter }            from './ThresholdAdapter';
export { AdaptationConfigStore }       from './AdaptationConfigStore';
export { AgenteAdaptacion_Controller } from './agents/AgenteAdaptacion_Controller';
export type { AdaptationThresholds, AdaptationConfig } from './AdaptationConfigStore';
export type { AdaptationSignal }                       from './AutoAdaptationEngine';
export type { RegimeReport }                           from './RegimeChangeDetector';
