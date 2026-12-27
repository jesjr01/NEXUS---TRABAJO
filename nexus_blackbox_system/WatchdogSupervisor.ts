// ══════════════════════════════════════════════════════════════════════════
// ⚠️ REGLA FUNDAMENTAL DEL SISTEMA (INMUTABLE) ⚠️
// WATCHDOG = OBSERVADOR ESTADÍSTICO DE INFRAESTRUCTURA.
// NO ES PARTE DEL MOTOR DE TRADING. NO TIENE AUTORIDAD SOBRE EL MERCADO.
// SOLO MIDE: CPU, RAM, EVENT LOOP, THROUGHPUT.
// ══════════════════════════════════════════════════════════════════════════
import { AgenteObservador } from './AgenteObservador';

export type WatchdogStatus = 'NORMAL' | 'WARNING' | 'DEGRADED' | 'SAFE';

class WatchdogSupervisorClass {
  private status: WatchdogStatus = 'NORMAL';
  
  // Métricas
  private lastLoopTime = Date.now();
  private maxLagMs = 0;
  
  private signalCount = 0;
  private lastThroughputCheck = Date.now();
  private signalsPerSecond = 0;

  private parseErrorCount = 0;

  private intervalId: NodeJS.Timeout | null = null;

  // Hysteresis Counters
  private consecutiveSafeStrikes = 0;
  private consecutiveDegradedStrikes = 0;

  // [DEBOUNCE] Control de escritura en Caja Negra y recuperación suave
  private lastBlackboxWrite = 0;
  private readonly COOLDOWN_MS = 60000; // 60 segundos entre escrituras de disco (salvo SAFE)
  private consecutiveCleanStrikes = 0;  // Requiere 5 ciclos limpios para volver a NORMAL

  // Multiplicador de entorno (DEV = 3x tolerancia para absorber webpack JIT)
  private envMultiplier = process.env.NODE_ENV === 'development' ? 3 : 1;

  // Umbrales base (PRODUCCIÓN)
  private baseThresholds = {
    // Event Loop Lag (ms) - Ajustado para Análisis Cuántico Profundo
    lagWarning: 5000,     // 5 segundos
    lagDegraded: 10000,   // 10 segundos
    lagSafe: 20000,       // 20 segundos
    
    // RAM (MB)
    ramWarning: 2048,
    ramDegraded: 4096,
    ramSafe: 6144,
    
    // Señales por segundo (DDoS EA)
    spsWarning: 50,
    spsDegraded: 100,
    spsSafe: 300,
    
    // Parse Errors en 1s
    parseWarning: 5,
    parseDegraded: 15,
    parseSafe: 50
  };

  private getThresholds() {
    return {
      lagWarning: this.baseThresholds.lagWarning * this.envMultiplier,
      lagDegraded: this.baseThresholds.lagDegraded * this.envMultiplier,
      lagSafe: this.baseThresholds.lagSafe * this.envMultiplier,
      ramWarning: this.baseThresholds.ramWarning, // RAM no se multiplica
      ramDegraded: this.baseThresholds.ramDegraded,
      ramSafe: this.baseThresholds.ramSafe,
      spsWarning: this.baseThresholds.spsWarning * this.envMultiplier,
      spsDegraded: this.baseThresholds.spsDegraded * this.envMultiplier,
      spsSafe: this.baseThresholds.spsSafe * this.envMultiplier,
      parseWarning: this.baseThresholds.parseWarning * this.envMultiplier,
      parseDegraded: this.baseThresholds.parseDegraded * this.envMultiplier,
      parseSafe: this.baseThresholds.parseSafe * this.envMultiplier,
    };
  }

  public start() {
    if (this.intervalId) return;
    
    console.log(`🐺 [WATCHDOG] Supervisor Causal Iniciado. Monitoreando Event Loop y RAM...`);
    this.lastLoopTime = Date.now();

    // Check intensivo cada 10ms para lag, pero métricas cada 1000ms
    this.intervalId = setInterval(() => {
      const now = Date.now();
      const lag = now - this.lastLoopTime - 10; // 10ms es lo esperado
      if (lag > this.maxLagMs) this.maxLagMs = lag;
      this.lastLoopTime = now;

      // Cada 1 segundo, consolidar estado
      if (now - this.lastThroughputCheck >= 1000) {
        this.evaluateHealth();
        // Reset métricas de ventana
        this.maxLagMs = 0;
        this.signalsPerSecond = this.signalCount;
        this.signalCount = 0;
        this.parseErrorCount = 0; // Se resetea rápido, requeriría ráfaga
        this.lastThroughputCheck = now;
      }
    }, 10);
  }

  public reportSignal() {
    this.signalCount++;
  }

  public reportParseError() {
    this.parseErrorCount++;
  }

  public getStatus(): WatchdogStatus {
    return this.status;
  }

  private setStatus(newStatus: WatchdogStatus, reason: string, metrics: any) {
    if (this.status !== newStatus) {
      console.log(`🐺 [WATCHDOG] Cambio de Estado: ${this.status} → ${newStatus}. Razón: ${reason}`);

      // [FIX CRÍTICO] Capturar estado anterior ANTES de la mutación
      const oldStatus = this.status;
      this.status = newStatus;

      // [THROTTLE] Solo escribir en disco si pasó el cooldown O si es emergencia SAFE
      const now = Date.now();
      const canWrite = (now - this.lastBlackboxWrite >= this.COOLDOWN_MS) || newStatus === 'SAFE';

      if (canWrite) {
        AgenteObservador.capturarRastro('ERROR', 'SYS', 'WATCHDOG', `WATCHDOG-${now}`, {
          event: 'STATE_CHANGE',
          oldStatus,
          newStatus,
          reason,
          metrics,
          timestamp: now
        });
        this.lastBlackboxWrite = now;
      }
    }
  }

  private evaluateHealth() {
    const mem = process.memoryUsage();
    const heapUsedMB = Math.round(mem.heapUsed / 1024 / 1024);
    
    const lag = this.maxLagMs;
    const sps = this.signalsPerSecond;
    const pe = this.parseErrorCount;

    const metrics = { lag, heapUsedMB, sps, parseErrors: pe };
    const th = this.getThresholds();

    // Evaluar Nivel 3: SAFE (Letales con Histéresis)
    if (lag > th.lagSafe || heapUsedMB > th.ramSafe || sps > th.spsSafe || pe > th.parseSafe) {
      this.consecutiveSafeStrikes++;
      
      // Histéresis: Requiere 3 ciclos consecutivos para activar SAFE_MODE
      if (this.consecutiveSafeStrikes >= 3) {
        let reason = 'Anomalía Estructural Crítica';
        if (lag > th.lagSafe) reason = `Event Loop Freeze Sostenido (${lag}ms)`;
        else if (heapUsedMB > th.ramSafe) reason = `Memory Leak Crítico (${heapUsedMB}MB)`;
        else if (sps > th.spsSafe) reason = `DDoS EA Confirmado (${sps} sig/s)`;
        else if (pe > th.parseSafe) reason = `Corrupción Masiva Sostenida (${pe} fails)`;
        
        this.setStatus('SAFE', reason, metrics);
      } else {
        // Aún no llega al strike 3, escalar a DEGRADED preventivo
        this.setStatus('DEGRADED', `Spike Crítico (Strike ${this.consecutiveSafeStrikes}/3)`, metrics);
      }
      return; // Ceder
    } else {
      this.consecutiveSafeStrikes = 0; // Reset
    }

    // Evaluar Nivel 2: DEGRADED (con ligera histéresis)
    if (lag > th.lagDegraded || heapUsedMB > th.ramDegraded || sps > th.spsDegraded || pe > th.parseDegraded) {
      this.consecutiveDegradedStrikes++;
      
      if (this.consecutiveDegradedStrikes >= 2) {
        let reason = 'Sobrecarga de Sistema';
        if (lag > th.lagDegraded) reason = `Event Loop Degradado (${lag}ms)`;
        else if (sps > th.spsDegraded) reason = `Cola Larga (${sps} sig/s)`;
        this.setStatus('DEGRADED', reason, metrics);
      } else {
        this.setStatus('WARNING', `Aviso de Carga (Strike ${this.consecutiveDegradedStrikes}/2)`, metrics);
      }
      return;
    } else {
      this.consecutiveDegradedStrikes = 0;
    }

    // Evaluar Nivel 1: WARNING (Inmediato)
    if (lag > th.lagWarning || heapUsedMB > th.ramWarning || sps > th.spsWarning || pe > th.parseWarning) {
      let reason = 'Aviso de Estrés';
      if (pe > th.parseWarning) reason = `JSON Raro (${pe} parse fails)`;
      else if (lag > th.lagWarning) reason = `Delay Alto (${lag}ms)`;
      this.setStatus('WARNING', reason, metrics);
      return;
    }

    // [RECOVERY HYSTERESIS] Requiere 5 ciclos limpios consecutivos para volver a NORMAL
    if (this.status !== 'NORMAL') {
      this.consecutiveCleanStrikes++;
      if (this.consecutiveCleanStrikes >= 5) {
        this.setStatus('NORMAL', 'Sistema Estabilizado', metrics);
        this.consecutiveCleanStrikes = 0;
      }
    } else {
      this.consecutiveCleanStrikes = 0;
    }
  }
}

// Singleton global seguro para Next.js (Evita duplicidad en hot-reload)
const _g = global as any;
if (!_g.__nexus_watchdog_supervisor) {
  _g.__nexus_watchdog_supervisor = new WatchdogSupervisorClass();
}
export const WatchdogSupervisor = _g.__nexus_watchdog_supervisor as WatchdogSupervisorClass;
