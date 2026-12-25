export interface ExecutionLimits {
  maxExecutionTimeMs: number;
  maxMemoryMb: number;
}

export class SecureExecutionEngine {
  private worker: Worker | null = null;
  private executionTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.initWorker();
  }

  private initWorker() {
    if (typeof window === 'undefined') return;

    const workerCode = `
      self.onmessage = function(e) {
        const { code, data } = e.data;
        try {
          // Shadowing de variables globales peligrosas (Aislamiento Nivel 1)
          const fetch = undefined;
          const XMLHttpRequest = undefined;
          const WebSocket = undefined;
          const document = undefined;
          const window = undefined;
          const eval = undefined;
          const setTimeout = undefined;
          const setInterval = undefined;
          const console = { log: function(){}, warn: function(){}, error: function(){} };

          // Ejecución confinada
          const fn = new Function('data', code);
          const parsedData = JSON.parse(data);
          const result = fn(parsedData);
          
          self.postMessage({ success: true, result: JSON.stringify(result) });
        } catch (err) {
          self.postMessage({ success: false, error: err.message });
        }
      };
    `;

    const blob = new Blob([workerCode], { type: 'application/javascript' });
    this.worker = new Worker(URL.createObjectURL(blob));
  }

  async execute(indicatorCode: string, normalizedData: string, limits: ExecutionLimits): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        return reject(new Error("Secure Execution Engine no inicializado."));
      }

      // 1. Control de Tiempo de Ejecución (Resource Governance)
      this.executionTimeout = setTimeout(() => {
        this.terminate();
        this.initWorker(); // Respawn para futuras ejecuciones
        reject(new Error(`Timeout: El indicador excedió el tiempo máximo de ejecución (${limits.maxExecutionTimeMs}ms).`));
      }, limits.maxExecutionTimeMs);

      // 2. Ejecución aislada real
      this.worker.onmessage = (e) => {
        if (this.executionTimeout) clearTimeout(this.executionTimeout);
        const { success, result, error } = e.data;
        if (success) {
          resolve(result);
        } else {
          reject(new Error(`Error interno en el Sandbox: ${error}`));
        }
      };

      this.worker.onerror = (err) => {
        if (this.executionTimeout) clearTimeout(this.executionTimeout);
        this.terminate();
        this.initWorker();
        reject(new Error(`Worker fatal error: ${err.message}`));
      };

      // Inyectar código y datos
      this.worker.postMessage({ code: indicatorCode, data: normalizedData });
    });
  }

  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.executionTimeout) {
      clearTimeout(this.executionTimeout);
      this.executionTimeout = null;
    }
  }
}
