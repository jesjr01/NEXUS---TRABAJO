// ⚠️ ARCHIVO RETIRADO — FASE 5 DEL PLAN DE REPARACIÓN CUÁNTICO
// El ExecutionEngine stub ha sido reemplazado por TradeExecutionService.
// Todo el flujo de ejecución pasa por TradeExecutionService → Redis → EA (MT5).
// Este archivo se mantiene solo como documentación histórica.
// NO INVOCAR. NO IMPORTAR.

export function executeTrade(_signal: any) {
  console.error('[EXECUTION ENGINE] ⛔ DEPRECATED — Use TradeExecutionService instead.');
  throw new Error('ExecutionEngine is deprecated. Use TradeExecutionService.');
}
