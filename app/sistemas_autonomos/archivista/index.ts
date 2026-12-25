// ==============================================================================
// 🚀 ARCHIVISTA — PUNTO DE ARRANQUE (SINGLETON DE PROCESO)
// ==============================================================================
// Este archivo es el interruptor de encendido del Sistema Autónomo de Escritura.
// Se importa UNA SOLA VEZ al iniciar el servidor para activar los relojes internos.
// Garantiza que nunca se creen dos instancias del robot de escritura.
// ==============================================================================

import { iniciarArchivista } from './ArchivistaService';

const globalStore = global as any;

if (!globalStore.__archivista_iniciado) {
  globalStore.__archivista_iniciado = true;
  iniciarArchivista();
}

export { encolarGuardado, encolarBorrado, encolarTicket } from './ArchivistaService';

