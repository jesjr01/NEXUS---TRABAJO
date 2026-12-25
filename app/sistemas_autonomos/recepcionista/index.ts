// ==============================================================================
// 🚀 RECEPCIONISTA — PUNTO DE ACCESO PÚBLICO
// ==============================================================================
// Exporta la función de ingesta para que la ruta HTTP la consuma.
// La API nunca importa el servicio directamente — siempre pasa por este índice.
// ==============================================================================

export { ingestarVelas } from './RecepcionistaService';
export type { ResultadoIngesta } from './RecepcionistaService';
