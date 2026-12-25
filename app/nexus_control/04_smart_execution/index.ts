// ============================================================================
// SISTEMA 4 — SMART EXECUTION ENGINE
// NEXUS QUANTUM CONTROL LAYER — OPERATIVO (Fase 4)
// ============================================================================

export { SmartExecutionEngine }     from './SmartExecutionEngine';
export { TWAPEngine }               from './TWAPEngine';
export { SpreadGuard }              from './SpreadGuard';
export { SlippageController }       from './SlippageController';
export { SessionGuard }             from './SessionGuard';
export { AgenteExecution_Monitor }  from './agents/AgenteExecution_Monitor';

export type { ExecutionDecision, ExecutionSnapshot } from './SmartExecutionEngine';
export type { SpreadCheckResult }                    from './SpreadGuard';
export type { SlippageCheckResult }                  from './SlippageController';
export type { SessionCheckResult }                   from './SessionGuard';
export type { TWAPPlan, TWAPSlice, TWAPConfig }      from './TWAPEngine';
export type { ExecutionLogEntry, ExecutionQualityReport } from './agents/AgenteExecution_Monitor';

