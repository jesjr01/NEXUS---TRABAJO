import { Worker } from 'worker_threads';
import * as path from 'path';

// ==============================================================================
// 📡 NEXUS AGENTE OBSERVADOR — PROXY HACIA LA ESTRUCTURA EXTERNA
// ==============================================================================
// Ubicado en su propia carpeta raíz (nexus_blackbox_system) para garantizar
// separación física del código de la aplicación (Capa 0 a 8).
// ==============================================================================

export type BlackboxTraceStatus = 'APROBADA' | 'BLOQUEO' | 'ERROR' | 'RECHAZADA';

class AgenteObservadorClass {
  private worker: Worker | null = null;
  private workerPath: string;

  constructor() {
    // CRÍTICO: En modo EXE (Electron), process.cwd() = AppData\Roaming\NexusMarketEngine
    // y el BlackboxWorker.js se copia ahí por main.js en cada arranque.
    // En dev (npm run dev): process.cwd() = raíz del proyecto → nexus_blackbox_system/BlackboxWorker.js
    // Ambos casos usan process.cwd() porque main.js garantiza que el worker existe ahí.
    const nexusBase = process.env.NEXUS_DATA_PATH
      ? path.dirname(process.env.NEXUS_DATA_PATH) // AppData\Roaming\NexusMarketEngine
      : process.cwd();                              // Dev: raíz del proyecto
    this.workerPath = path.join(nexusBase, 'nexus_blackbox_system', 'BlackboxWorker.js');
    // Lazy Loading: El hilo NO se levanta aquí para proteger la RAM durante la compilación.
  }

  private initWorker() {
    try {
      this.worker = new Worker(this.workerPath);

      this.worker.on('error', (err) => {
        console.error('🚨 [CAJA NEGRA] Worker crasheó:', err);
        this.worker = null;
        setTimeout(() => this.initWorker(), 5000);
      });

      this.worker.on('exit', (code) => {
        if (code !== 0) {
          this.worker = null;
          setTimeout(() => this.initWorker(), 5000);
        }
      });
      
      console.log('👁️ [CAJA NEGRA] Sistema Auditor Inicializado (ESTRUCTURA EXTERNA SEPARADA).');
    } catch (e) {
      console.error('🚨 [CAJA NEGRA] Imposible inicializar Worker:', e);
      this.worker = null;
    }
  }

  public capturarRastro(status: BlackboxTraceStatus, pair: string, style: string, id: string, payload: any, extendedMeta?: Record<string, any>) {
    // Inicialización perezosa: Crea el hilo solo si llega una señal real.
    if (!this.worker) {
      this.initWorker();
    }
    
    if (!this.worker) return;

    try {
      this.worker.postMessage({
        type: 'SAVE_TRACE',
        status,
        pair,
        style,
        id,
        payload,
        extendedMeta
      });
    } catch (e) {
      // Catch silencioso
    }
  }
}

// CRÍTICO: Anclar el singleton al objeto global de Node.js.
// En Next.js, cada request puede reimportar este módulo (hot-reload / chunking),
// creando múltiples instancias. Al usar global, el Worker Thread se crea UNA SOLA VEZ
// por proceso de Node.js, independientemente de cuántas veces se importe el módulo.
const _g = global as any;
if (!_g.__nexus_agente_observador) {
  _g.__nexus_agente_observador = new AgenteObservadorClass();
}
export const AgenteObservador = _g.__nexus_agente_observador as AgenteObservadorClass;
