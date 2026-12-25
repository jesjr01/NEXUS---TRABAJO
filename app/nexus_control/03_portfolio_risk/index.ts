// ============================================================================
// SISTEMA 3 — PORTFOLIO RISK ENGINE
// NEXUS QUANTUM CONTROL LAYER
// ============================================================================
// RESPONSABILIDAD: Gestión de riesgo a nivel portfolio (no por trade individual).
// Calcula correlaciones entre activos y ajusta lot_size antes de ejecución.
//
// FUENTE DE DATOS: memStore.signals + AgenteVitalCapa7 + __nexus_ohlcv_store
// ESCRIBE EN: store/correlation_history.json + RAM global
// MODIFICA: lot_size de finalDecision (solo reduce, nunca aumenta)
// ============================================================================

export { PortfolioRiskEngine }   from './PortfolioRiskEngine';
export { CorrelationMatrix }     from './CorrelationMatrix';
export { ExposureCalculator }    from './ExposureCalculator';
export { StressTestEngine }      from './StressTestEngine';
export { AgentePortfolio_Guardian } from './agents/AgentePortfolio_Guardian';

export type { PortfolioSnapshot, PortfolioAdjustment } from './PortfolioRiskEngine';
export type { CorrelationResult }                       from './CorrelationMatrix';
