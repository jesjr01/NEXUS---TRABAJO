// ==============================================================================
// 🔐 BÓVEDA DE BLOQUEOS — PUNTO DE ACCESO PÚBLICO
// ==============================================================================

export {
  registrarIdempotencia,
  bloquearOrden,
  confirmarYLiberar,
  recuperarOrdenesCongeladas,
  obtenerEstado,
  // [NOTARIO v2] Ventana deslizante inteligente por símbolo+dirección+timeframe
  puedeOperar,
  registrarSenal,
} from './BóvedaService';
