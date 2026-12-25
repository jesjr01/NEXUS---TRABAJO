// HILO VITAL PURO — Cero dependencias administrativas.
import fs from 'fs';
import { nexusPath } from '@/app/lib/nexus-paths';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { encolarGuardado } from '@/app/sistema_administracion/bunker_pesado';

function normalizeBrokerSymbolParams(symbol: string, raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const leverage = Number(raw.leverage);
  const tickValue = Number(raw.tickValue);
  const tickSize = Number(raw.tickSize);
  const volumeMin = Number(raw.volumeMin);
  const volumeStep = Number(raw.volumeStep);
  const volumeMax = Number(raw.volumeMax);
  if (
    !Number.isFinite(leverage) || leverage <= 0 ||
    !Number.isFinite(tickValue) || tickValue <= 0 ||
    !Number.isFinite(tickSize) || tickSize <= 0 ||
    !Number.isFinite(volumeMin) || volumeMin <= 0 ||
    !Number.isFinite(volumeStep) || volumeStep <= 0 ||
    !Number.isFinite(volumeMax) || volumeMax <= 0
  ) {
    return null;
  }
  return {
    brokerSymbol: typeof raw.brokerSymbol === 'string' && raw.brokerSymbol.trim() ? raw.brokerSymbol : symbol,
    stopLevel: Number.isFinite(Number(raw.stopLevel)) ? Number(raw.stopLevel) : 0,
    volumeMin,
    volumeStep,
    volumeMax,
    digits: Number.isFinite(Number(raw.digits)) ? Number(raw.digits) : 5,
    tickSize,
    tickValue,
    contractSize: Number.isFinite(Number(raw.contractSize)) && Number(raw.contractSize) > 0 ? Number(raw.contractSize) : 100000,
    swapLong: Number.isFinite(Number(raw.swapLong)) ? Number(raw.swapLong) : 0,
    swapShort: Number.isFinite(Number(raw.swapShort)) ? Number(raw.swapShort) : 0,
    leverage,
  };
}

function loadBrokerParamsFromDisk(targetMap: Map<string, any>): void {
  const savedBrokerParamsObj = LocalStoreService.loadJSON('CONFIG', 'last_broker_params');
  if (savedBrokerParamsObj && typeof savedBrokerParamsObj === 'object') {
    for (const [sym, params] of Object.entries(savedBrokerParamsObj)) {
      const normalized = normalizeBrokerSymbolParams(sym, params);
      if (normalized) targetMap.set(sym, normalized);
    }
  }

  const candidateFiles: string[] = [
    nexusPath('brokers_admin', 'NEXUS_DEFAULT_BROKER', 'reglas.json'),
  ];
  try {
    const activeBrokerFile = nexusPath('brokers_admin', 'ACTIVE_BROKER.json');
    if (fs.existsSync(activeBrokerFile)) {
      const activeRaw = JSON.parse(fs.readFileSync(activeBrokerFile, 'utf-8'));
      const brokerDir = typeof activeRaw?.brokerName === 'string'
        ? activeRaw.brokerName.replace(/[^a-z0-9]/gi, '_')
        : '';
      if (brokerDir) {
        candidateFiles.unshift(nexusPath('brokers_admin', brokerDir, 'reglas.json'));
      }
    }
  } catch { /* fail-silent */ }

  for (const filePath of candidateFiles) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const symbolsObj = parsed?.symbols;
      if (!symbolsObj || typeof symbolsObj !== 'object') continue;
      const fileLeverage = Number(parsed?.accountLeverage);
      for (const [sym, params] of Object.entries<any>(symbolsObj)) {
        if (targetMap.has(sym)) continue;
        const normalized = normalizeBrokerSymbolParams(sym, {
          ...params,
          leverage: params?.leverage ?? (Number.isFinite(fileLeverage) && fileLeverage > 0 ? fileLeverage : undefined),
        });
        if (normalized) targetMap.set(sym, normalized);
      }
    } catch { /* fail-silent */ }
  }
}

const globalStore = global as any;
if (!globalStore.__receptor_vital_store) {
  const savedAccountState = LocalStoreService.loadJSON('CONFIG', 'last_account_state');
  const initialBrokerParams = new Map<string, any>();
  loadBrokerParamsFromDisk(initialBrokerParams);

  globalStore.__receptor_vital_store = {
    brokerParams: initialBrokerParams,
    brokerHydratedFromDisk: initialBrokerParams.size > 0,
    accountState: savedAccountState || {
      account_equity: 0, account_balance: 0, account_margin: 0,
      account_free_margin: 0, account_drawdown: 0, daily_pnl: 0,
      consecutive_losses: 0, consecutive_wins: 0, daily_trade_count: 0,
      session_state: 'OFF', timestamp: 0,
    }
  };
}
const vitalStore = globalStore.__receptor_vital_store;

export class AgenteVitalCapa7 {
  // Solo operaciones de RAM de microsegundos. Cero procesos pesados.
  public static updateAccountState(data: any): void {
    vitalStore.accountState = { ...vitalStore.accountState, ...data };
    console.log(`[C0] 📊 AccountState actualizado | Equity: ${data.account_equity ?? '?'} | Sesión: ${data.session_state ?? '?'}`);
  }

  public static getAccountStateSync(): any {
    const state = vitalStore.accountState;
    const nowMs = Date.now();
    const tsMs = state.timestamp > 1e11 ? state.timestamp : state.timestamp * 1000;
    const ageMs = state.timestamp ? (nowMs - tsMs) : Infinity;

    // [FASE 8] Fire-and-forget al Archivista — cero bloqueo en hilo vital
    if (ageMs > 90_000 && state.timestamp > 0) {
      const ageSeconds = Math.round(ageMs / 1000);
      const staleAudit = {
        signalId:      `STALE-ACCT-${Date.now()}`,
        event:         'ACCOUNT_STATE_STALE',
        message:       `[C4] AccountState lleva ${ageSeconds}s sin actualizarse. Sesión: ${state.session_state} | Equity: ${state.account_equity}`,
        ageSeconds,
        session_state: state.session_state,
        account_equity: state.account_equity,
        timestamp:     nowMs,
      };
      encolarGuardado('AUDIT', `STALE-ACCT-${nowMs}`, staleAudit);
    }
    return state;
  }

  public static async setBrokerParams(symbol: string, params: any): Promise<void> {
    vitalStore.brokerParams.set(symbol, params);
    vitalStore.brokerHydratedFromDisk = true;
    const allObj: Record<string, any> = {};
    for (const [sym, p] of vitalStore.brokerParams.entries()) {
      allObj[sym] = p;
    }
    LocalStoreService.saveJSON('CONFIG', 'last_broker_params', allObj);
  }

  public static async getBrokerParams(symbol: string): Promise<any | null> {
    return this.getBrokerParamsSync(symbol);
  }

  // FASE 5: Método síncrono para el TradingPipeline (con fallback 1-shot a disco si RAM reinició)
  public static getBrokerParamsSync(symbol: string): any | null {
    const existing = vitalStore.brokerParams.get(symbol);
    if (existing) return existing;
    if (!vitalStore.brokerHydratedFromDisk) {
      loadBrokerParamsFromDisk(vitalStore.brokerParams);
      vitalStore.brokerHydratedFromDisk = true;
    }
    return vitalStore.brokerParams.get(symbol) || null;
  }

  public static async getAllBrokerParams(): Promise<Record<string, any>> {
    if (vitalStore.brokerParams.size === 0 && !vitalStore.brokerHydratedFromDisk) {
      loadBrokerParamsFromDisk(vitalStore.brokerParams);
      vitalStore.brokerHydratedFromDisk = true;
    }
    const result: Record<string, any> = {};
    for (const [sym, params] of vitalStore.brokerParams.entries()) {
      result[sym] = params;
    }
    return result;
  }
}
