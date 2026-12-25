// Archivo: app/sistemas_autonomos/MonitorConexion/ConnectionWatchdog.ts
// Dueño: Jesson Jose Rangel Rojas

import { ErrorLogger } from './ErrorLogger';

export enum ConnectionState {
  WAITING_BOT = 0,
  VITAL_OK_WAITING_SWITCH = 1,
  WARMING_UP = 2,
  RUNNING_OK = 3,
  ERROR_DISCONNECTED = 4
}


class WatchdogService {
  private lastVitalPing: number = 0;
  private lastOperationalPing: number = 0;
  private isWarmingUp: boolean = false;
  private masterSwitchState: boolean = false;
  private lastState: ConnectionState = ConnectionState.WAITING_BOT;

  // Umbrales de tiempo (milisegundos)
  private readonly VITAL_TIMEOUT = 35000; // Account state se envía cada 30s
  private readonly OPERATIONAL_TIMEOUT = 65000; // Tolerancia de 65s para ticks lentos en Sesión Asia (Tokyo)

  public registerVitalPing() {
    this.lastVitalPing = Date.now();
  }

  public registerOperationalPing(isWarmup: boolean) {
    this.lastOperationalPing = Date.now();
    this.isWarmingUp = isWarmup;
  }

  public updateMasterSwitch(state: boolean) {
    this.masterSwitchState = state;
    if (!state) {
      this.isWarmingUp = false;
    }
  }

  public getCurrentState(): ConnectionState {
    const now = Date.now();
    const vitalAlive = (now - this.lastVitalPing) <= this.VITAL_TIMEOUT;
    const operationalAlive = (now - this.lastOperationalPing) <= this.OPERATIONAL_TIMEOUT;

    let newState = ConnectionState.WAITING_BOT;

    if (!vitalAlive) {
      newState = ConnectionState.WAITING_BOT;
    } else {
      // Vital está vivo
      if (!this.masterSwitchState) {
        newState = ConnectionState.VITAL_OK_WAITING_SWITCH;
      } else {
        // Switch encendido, debe haber datos operacionales
        if (!operationalAlive) {
          newState = ConnectionState.ERROR_DISCONNECTED;
        } else {
          newState = this.isWarmingUp ? ConnectionState.WARMING_UP : ConnectionState.RUNNING_OK;
        }
      }
    }

    // DISPARADOR FORENSE (Si cambia el estado hacia o desde un error)
    if (newState === ConnectionState.ERROR_DISCONNECTED && this.lastState !== ConnectionState.ERROR_DISCONNECTED) {
      ErrorLogger.registerError(
        vitalAlive ? 'Flujo de velas interrumpido (Timeout Operacional excedido)' : 'Pérdida total de conexión con MetaTrader (Timeout Vital)'
      );
    } else if (newState !== ConnectionState.ERROR_DISCONNECTED && this.lastState === ConnectionState.ERROR_DISCONNECTED) {
      ErrorLogger.registerRecovery();
    }

    this.lastState = newState;
    return newState;
  }
}

// Exportamos un singleton (solo una instancia global del vigilante)
const g = global as any;
if (!g.__connection_watchdog) {
  g.__connection_watchdog = new WatchdogService();
}

export const ConnectionWatchdog: WatchdogService = g.__connection_watchdog;
