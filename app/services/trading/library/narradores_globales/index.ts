export * from './contratos/NarradorGlobalTypes';
export {
  debeIniciarLateralidadH1,
  construirCanalLateralH1,
  sincronizarCanalCongelado,
  calcularUbicacionPrecioEnCanal,
} from './lateralidad/DetectorCanalLateralH1';
export {
  evaluarCambioH1,
  evaluarPresionAtaque,
  tieneContinuidadDireccionalSalida,
  formatearLecturaPilares,
  normalizarDecisionesNeuronas,
  getUltimaVelaCerrada,
} from './lateralidad/EvaluadorPresionH1';
export { evaluarTransicionEstadoLateral } from './lateralidad/MaquinaEstadosLateralidad';
export { NarradorGlobalLateral } from './lateralidad/NarradorGlobalLateral';
export {
  CajaNegraNarradorLateral,
  resolveNarradoresGlobalesLateralBaseDir,
} from './persistencia/CajaNegraNarradorLateral';
