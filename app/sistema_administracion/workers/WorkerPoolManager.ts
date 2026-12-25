// ============================================================================
// NEXUS WORKER POOL MANAGER — GESTOR CENTRALIZADO DE HILOS
// ============================================================================
// RESPONSABILIDAD:
//   Instanciar, mantener vivo y proveer acceso a los worker threads de I/O
//   y matemáticas. Implementa el patrón Promise-bridge para que el código
//   TypeScript del hilo principal pueda usar workers de forma async/await.
//
// WORKERS GESTIONADOS:
//   - io_worker.js    → Escrituras/borrados en disco (WRITE, DELETE, MKDIR)
//   - math_worker.js  → Cálculos WFO (WFO_CYCLE, WFO_METRICS, WFO_WEIGHTS)
//
// PATRÓN DE USO:
//   const result = await WorkerPoolManager.io({ type: 'WRITE', filePath, data });
//   const metrics = await WorkerPoolManager.math({ type: 'WFO_CYCLE', payload });
//
// SEGURIDAD:
//   - Un solo par de workers por proceso Node.js (singleton)
//   - Auto-reinicio si el worker muere inesperadamente
//   - Timeout de 10s por tarea (evita tareas colgadas)
//   - Fail-safe: si el worker no está disponible, la tarea se ejecuta en el
//     hilo principal como fallback (nunca bloquea la ejecución)
// ============================================================================

import { Worker }    from 'worker_threads';
import path          from 'path';

// ── Paths a los worker scripts (JavaScript puro, no TypeScript) ───────────────
const WORKERS_DIR   = path.join(process.cwd(), 'workers');
const IO_WORKER_PATH   = path.join(WORKERS_DIR, 'io_worker.js');
const MATH_WORKER_PATH = path.join(WORKERS_DIR, 'math_worker.js');

const TASK_TIMEOUT_MS = 10_000; // 10 segundos por tarea

// ── Tipado de mensajes ────────────────────────────────────────────────────────
interface IOTask {
  type:     'WRITE' | 'DELETE' | 'MKDIR' | 'PING';
  filePath: string;
  data?:    any;
}

interface MathTask {
  type:    'WFO_CYCLE' | 'WFO_METRICS' | 'WFO_WEIGHTS' | 'PING';
  payload?: any;
}

interface WorkerResponse {
  taskId:   string;
  success:  boolean;
  type?:    string;
  result?:  any;
  error?:   string;
  filePath?: string;
}

// ── Almacén global de workers (sobrevive hot-reloads de Next.js) ──────────────
const g = global as any;

// ── Generador de IDs únicos por tarea ────────────────────────────────────────
let _taskCounter = 0;
function nextTaskId(): string {
  return `TASK-${Date.now()}-${++_taskCounter}`;
}

// ── Gestión de un worker individual ──────────────────────────────────────────
class ManagedWorker {
  private worker:   Worker | null = null;
  private pending:  Map<string, { resolve: Function; reject: Function; timer: NodeJS.Timeout }> = new Map();
  private name:     string;
  private script:   string;
  private ready:    boolean = false;

  constructor(name: string, script: string) {
    this.name   = name;
    this.script = script;
    this._spawn();
  }

  private _spawn(): void {
    try {
      this.ready  = false;
      this.worker = new Worker(this.script);

      this.worker.on('message', (msg: WorkerResponse) => {
        if (msg.taskId === '__READY__') {
          this.ready = true;
          console.log(`[WORKER_POOL] ✅ ${this.name} listo.`);
          return;
        }
        const pending = this.pending.get(msg.taskId);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(msg.taskId);
        if (msg.success) {
          pending.resolve(msg);
        } else {
          pending.reject(new Error(`[${this.name}] ${msg.error || 'Error desconocido'}`));
        }
      });

      this.worker.on('error', (err) => {
        console.error(`[WORKER_POOL] ❌ Error en ${this.name}:`, err?.message);
        this._rejectAll(err?.message || 'Worker error');
        // Auto-reinicio con delay
        setTimeout(() => this._spawn(), 2000);
      });

      this.worker.on('exit', (code) => {
        if (code !== 0) {
          console.warn(`[WORKER_POOL] ${this.name} terminó con código ${code} — reiniciando...`);
          this._rejectAll(`Worker exited with code ${code}`);
          setTimeout(() => this._spawn(), 2000);
        }
      });

    } catch (spawnErr: any) {
      console.error(`[WORKER_POOL] No se pudo iniciar ${this.name}:`, spawnErr?.message);
      this.worker = null;
    }
  }

  private _rejectAll(reason: string): void {
    for (const [, { reject, timer }] of this.pending.entries()) {
      clearTimeout(timer);
      reject(new Error(reason));
    }
    this.pending.clear();
    this.ready = false;
  }

  public isReady(): boolean {
    return this.ready && this.worker !== null;
  }

  public post(message: any): Promise<WorkerResponse> {
    if (!this.worker || !this.ready) {
      return Promise.reject(new Error(`[${this.name}] Worker no disponible`));
    }

    const taskId = nextTaskId();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(taskId);
        reject(new Error(`[${this.name}] Timeout en tarea ${message.type} (${TASK_TIMEOUT_MS}ms)`));
      }, TASK_TIMEOUT_MS);

      this.pending.set(taskId, { resolve, reject, timer });
      this.worker!.postMessage({ ...message, taskId });
    });
  }

  public terminate(): void {
    this._rejectAll('Worker terminado manualmente');
    this.worker?.terminate();
    this.worker = null;
  }
}

// ── SINGLETON GLOBAL ──────────────────────────────────────────────────────────
export class WorkerPoolManager {

  private static _getIO(): ManagedWorker | null {
    if (!g.__nexus_io_worker) {
      try {
        g.__nexus_io_worker = new ManagedWorker('io_worker', IO_WORKER_PATH);
      } catch (e: any) {
        console.error('[WORKER_POOL] No se pudo crear io_worker:', e?.message);
        g.__nexus_io_worker = null;
      }
    }
    return g.__nexus_io_worker || null;
  }

  private static _getMath(): ManagedWorker | null {
    if (!g.__nexus_math_worker) {
      try {
        g.__nexus_math_worker = new ManagedWorker('math_worker', MATH_WORKER_PATH);
      } catch (e: any) {
        console.error('[WORKER_POOL] No se pudo crear math_worker:', e?.message);
        g.__nexus_math_worker = null;
      }
    }
    return g.__nexus_math_worker || null;
  }

  // ── API PÚBLICA ─────────────────────────────────────────────────────────────

  /**
   * Envía una tarea de I/O al worker dedicado.
   * Fail-safe: si el worker no está disponible, lanza error para que
   * el llamador pueda hacer fallback en el hilo principal.
   */
  public static async io(task: IOTask): Promise<WorkerResponse> {
    const worker = WorkerPoolManager._getIO();
    if (!worker || !worker.isReady()) {
      throw new Error('[WORKER_POOL] io_worker no disponible');
    }
    return worker.post(task);
  }

  /**
   * Envía una tarea de cálculo al math_worker.
   * Fail-safe: igual que io().
   */
  public static async math(task: MathTask): Promise<WorkerResponse> {
    const worker = WorkerPoolManager._getMath();
    if (!worker || !worker.isReady()) {
      throw new Error('[WORKER_POOL] math_worker no disponible');
    }
    return worker.post(task);
  }

  /**
   * Inicializa los workers explícitamente en el arranque del servidor.
   * Los workers se crean lazy de todas formas, pero esto permite
   * hacer el PING de verificación y loggear el estado.
   */
  public static async init(): Promise<void> {
    console.log('[WORKER_POOL] Inicializando workers de I/O y Math...');

    // Inicializar ambos workers
    WorkerPoolManager._getIO();
    WorkerPoolManager._getMath();

    // Esperar hasta 3s a que ambos estén listos
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const io   = WorkerPoolManager._getIO();
      const math = WorkerPoolManager._getMath();
      if (io?.isReady() && math?.isReady()) {
        console.log('[WORKER_POOL] ✅ Ambos workers listos.');
        return;
      }
      await new Promise(r => setTimeout(r, 100));
    }

    console.warn('[WORKER_POOL] ⚠️ Workers no confirmaron READY en 3s — continuando con fallback.');
  }

  public static getStatus(): { io: boolean; math: boolean } {
    return {
      io:   WorkerPoolManager._getIO()?.isReady() ?? false,
      math: WorkerPoolManager._getMath()?.isReady() ?? false,
    };
  }
}
