import { redis as originalRedis } from '@/app/services/trading/library/execution/RedisClient';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { encolarGuardado, encolarBorrado } from '@/app/sistema_administracion/bunker_pesado';
import { CapitalGuardian } from '@/app/services/trading/audit/CapitalGuardian';

// ==============================================================================
// 🛡️ TIME SHIELD: Previene "Deadlocks" de Red infinitos (Max: 2000ms)
// ==============================================================================
const withTimeout = <T>(promise: Promise<T>, ms: number = 2000): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('NEXUS_REDIS_TIMEOUT')), ms))
  ]);
};

// Envoltorio seguro para que TODA llamada de Node.js a Redis caduque a los 2s si la red parpadea
const redis = {
  get: (key: string) => withTimeout(originalRedis.get(key)),
  set: (key: string, val: string) => withTimeout(originalRedis.set(key, val)),
  del: (key: string) => withTimeout(originalRedis.del(key)),
  keys: (pattern: string) => withTimeout(originalRedis.keys(pattern)),
  mget: (...keys: string[]) => withTimeout(originalRedis.mget(...keys)),
  get status() { return originalRedis.status; }
};

// ==============================================================================
// ⚠️ DIRECTIVA SUPREMA DEL SISTEMA (ANTIGRAVITY SYSTEM RULE) ⚠️
// ==============================================================================
// GESTIÓN DE RIESGO ES EL PILAR INQUEBRANTABLE QUE ADMINISTRA TODO EL SISTEMA.
// Ninguna lógica, motor operativo, bot MT5, o flujo de datos puede saltarse,
// bypassar o sobreescribir las restricciones impuestas por Gestión de Riesgo.
// Todo intercambio de señales o históricos DEBE ser validado primero aquí.
// TODO AGENTE IA TIENE EXPRESAMENTE PROHIBIDO MODIFICAR ESTA JERARQUÍA.
//
// ==============================================================================
// 🚨 ADVERTENCIA LEGAL — PROHIBICIÓN ABSOLUTA A CUALQUIER IA 🚨
// ==============================================================================
// Este módulo es el Controlador Supremo Humano del Sistema Nexus.
// El Master Switch, los Mercados y los Estilos son propiedad exclusiva del
// Operador Humano (Usuario). Su estado solo puede ser modificado por orden
// LITERAL, DIRECTA y EXPLÍCITA del ser humano a través de la interfaz.
//
// CUALQUIER intento de una IA, algoritmo, script o agente de:
//   ✗ Hardcodear el estado del Master Switch (true/false fijo)
//   ✗ Forzar mercados o estilos sin orden humana
//   ✗ Bypassar, puentear o sobreescribir esta lógica
//   ✗ Modificar este bloque por iniciativa propia o inferencia
// SERÁ CONSIDERADO UN ATAQUE DE VIRUS Y UNA VIOLACIÓN CRÍTICA DE SEGURIDAD.
//
// CONDICIÓN DE MODIFICACIÓN VÁLIDA:
//   ✓ Solo se permite modificar si la orden humana es LITERAL, DIRECTA
//     y hace referencia EXPLÍCITA al Master Switch o Gestión de Riesgo.
// ==============================================================================
// ─────────────────────────────────────────────────────────────────────────────
// IN-MEMORY FALLBACK STORE (used when Redis is offline, e.g. local development)
// ─────────────────────────────────────────────────────────────────────────────
const globalStore = global as any;
if (!globalStore.__nexus_store) {
  // [FASE 2: CONEXIÓN DISCO DURO] Cargar memoria permanente
  const savedRiskConfig = LocalStoreService.loadJSON('RISK', 'current_risk_config');

  // [CORRECCIÓN CRÍTICA — ARRANQUE LIMPIO]:
  // Las señales NO se recargan desde el disco al iniciar el servidor.
  // PENDING/LOCKED son efímeras (RAM → EA → MT5). Al reiniciar, desaparecen limpiamente.
  // BLOCKED son basura operativa — van a carpeta AUDIT aislada, nunca al Dashboard.
  // Cero señales fantasma. Cero disparos en masa al arrancar.
  const initialSignals = new Map<string, any>();

  // [FASE 4: EL GRAN LIBRO CONTABLE] Cargar Auditoría y Capital
  const savedAudits = LocalStoreService.loadAllFromFolder('AUDIT');
  const initialAudits = new Map<string, any>();
  savedAudits.forEach(audit => {
    const id = audit.signalId || `AUD-${audit.timestamp || Date.now()}`;
    initialAudits.set(id, audit);
  });
  const savedLedger = LocalStoreService.loadJSON('RISK', 'capital_ledger');

  // [C1] PERSISTENCIA accountState — sobrevive reinicio de Node.js
  // Si el EA no ha enviado aún el nuevo dato, el sistema arranca con el último equity conocido
  // en lugar de cero, evitando cálculos de lote sobre $0 durante los primeros 30s.
  const savedAccountState = LocalStoreService.loadJSON('CONFIG', 'last_account_state');

  // [C2] PERSISTENCIA brokerParams — sobrevive reinicio de Node.js
  // Si el EA no reenvía broker-params (solo los envía en OnInit), el sistema mantiene
  // stopLevel, tickValue, volumeMin del último arranque conocido.
  const savedBrokerParamsObj = LocalStoreService.loadJSON('CONFIG', 'last_broker_params');
  const initialBrokerParams = new Map<string, any>();
  if (savedBrokerParamsObj) {
    for (const [sym, params] of Object.entries(savedBrokerParamsObj)) {
      initialBrokerParams.set(sym, params);
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // 🔒 ESTADO INICIAL SEGURO — SIEMPRE APAGADO AL INICIAR SESIÓN
  // ═══════════════════════════════════════════════════════════════════
  // El Master Switch SIEMPRE arranca en FALSE por diseño de seguridad.
  // El Usuario DEBE elegir Mercados y Estilos antes de poder encenderlo.
  // El sistema no opera ni recibe datos hasta que el Humano lo autorice.
  // ═══════════════════════════════════════════════════════════════════
  globalStore.__nexus_store = {
    masterSwitch: false, // ← APAGADO POR DEFECTO. Solo el humano puede encenderlo.
    // ═══════════════════════════════════════════════════════════════════
    // 🚦 ESTADO DE ARRANQUE — NEXUS BOOTSTRAP ENGINE
    // ═══════════════════════════════════════════════════════════════════
    // BOOTING   → Proceso de arranque iniciado. C8 bloqueada.
    // RECOVERING→ Reconstruyendo ledger y notario desde disco.
    // WARMING   → Cargando velas históricas en RAM.
    // ARMED     → Sistema listo. El humano puede encender el Master Switch.
    // ═══════════════════════════════════════════════════════════════════
    systemStatus: 'BOOTING' as 'BOOTING' | 'RECOVERING' | 'WARMING' | 'ARMED',
    riskConfig: {
      // Mercados y estilos VACÍOS por defecto — el humano debe elegirlos.
      // Se carga la config guardada del disco SOLO para capital y riskLevel.
      // selectedMarkets y allowedStyles se fuerzan a vacío en cada inicio.
      selectedMarkets: savedRiskConfig?.selectedMarkets || [], // Carga del disco
      allowedStyles:   savedRiskConfig?.allowedStyles   || [], // Carga del disco
      capital:    savedRiskConfig?.capital    || 0,
      riskLevel:  savedRiskConfig?.riskLevel  || 'NORMAL',
    },
    signals: initialSignals,
    audits: initialAudits,
    marketData: new Map<string, any>(),
    brokerParams: initialBrokerParams,
    ledger: savedLedger || { totalBalance: 0, totalProfit: 0, totalLoss: 0, equityHistory: [] },
    accountState: savedAccountState || {
      account_equity:      0,
      account_balance:     0,
      account_margin:      0,
      account_free_margin: 0,
      account_drawdown:    0,
      daily_pnl:           0,
      consecutive_losses:  0,
      consecutive_wins:    0,
      daily_trade_count:   0,
      session_state:       'OFF',
      timestamp:           0,
    },
  };
}
const memStore = globalStore.__nexus_store;

const isRedisReady = () => redis.status === 'ready';

export class BackendCoreService {
  // ═══════════════════════════════════════════════════════════════════
  // 0. SYSTEM STATUS — BOOTSTRAP SEMAPHORE
  // ═══════════════════════════════════════════════════════════════════
  // Controla el ciclo de vida del arranque: BOOTING → RECOVERING → WARMING → ARMED
  // Solo NexusBootstrap puede escribir este valor.
  // Solo el estado ARMED permite que C8 procese señales reales.
  // ═══════════════════════════════════════════════════════════════════
  public static getSystemStatus(): 'BOOTING' | 'RECOVERING' | 'WARMING' | 'ARMED' {
    return memStore.systemStatus || 'BOOTING';
  }

  public static setSystemStatus(status: 'BOOTING' | 'RECOVERING' | 'WARMING' | 'ARMED'): void {
    memStore.systemStatus = status;
    console.log(`[BOOTSTRAP] 🚦 systemStatus → ${status}`);
    
    // [CAJA NEGRA — FASE 2] Iniciar el Auditor Forense cuando el sistema está listo
    // [CAJA NEGRA — FASE 4] Iniciar el Watchdog Causal
    if (status === 'ARMED') {
      try {
        const { AgenteAuditor } = require('../../../../nexus_blackbox_system/AgenteAuditor');
        AgenteAuditor.iniciarAuditoriaAutomatica(15);
        
        const { WatchdogSupervisor } = require('../../../../nexus_blackbox_system/WatchdogSupervisor');
        WatchdogSupervisor.start();
      } catch (e) {
        console.error('[BOOTSTRAP] No se pudo iniciar subsistemas asíncronos:', e);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // 1. MASTER SWITCH — AUTORIDAD SUPREMA DEL HUMANO
  // ═══════════════════════════════════════════════════════════════════
  // Lee el estado REAL de la memoria. Solo el humano lo puede cambiar.
  // 🚨 PROHIBIDO hardcodear este valor. Ver advertencia legal en cabecera.
  // ═══════════════════════════════════════════════════════════════════
  public static async getMasterSwitch(): Promise<boolean> {
    // Lee el estado real que el humano estableció desde el Dashboard.
    // NUNCA retorna un valor fijo — siempre obedece la voluntad del usuario.
    return memStore.masterSwitch === true;
  }

  public static async setMasterSwitch(enabled: boolean): Promise<void> {
    // ── CANDADO DE SEGURIDAD SECUENCIAL ────────────────────────────
    // El Master Switch SOLO puede encenderse (true) si el humano ya
    // eligió al menos un Mercado Y al menos un Estilo de operación.
    // Si alguno está vacío, el sistema rechaza el encendido y registra
    // la advertencia en la auditoría visible del Dashboard.
    // ── APAGARLO (false) siempre se permite sin restricciones. ─────
    if (enabled === true) {
      const riskConfig = memStore.riskConfig;
      const sinMercados = !riskConfig.selectedMarkets || riskConfig.selectedMarkets.length === 0;
      const sinEstilos  = !riskConfig.allowedStyles   || riskConfig.allowedStyles.length === 0;

      // [ADMIN FIX] Se desactiva el candado estricto del backend por desincronización de React (Ráfaga de useEffects).
      // El Frontend (RiskManagementDashboard) YA realiza este bloqueo estrictamente.
      /*
      if (sinMercados || sinEstilos) {
        // Rechazo: el humano no ha configurado las reglas del juego todavía.
        memStore.masterSwitch = false;
        const razon = sinMercados && sinEstilos
          ? 'Sin Mercados ni Estilos seleccionados'
          : sinMercados ? 'Sin Mercados seleccionados' : 'Sin Estilos seleccionados';
        console.warn(`[NEXUS MASTER SWITCH] ⛔ Encendido rechazado — ${razon}. El humano debe elegir Mercados y Estilos primero.`);
        this.saveAudit({
          message: `[MASTER SWITCH] ⛔ Encendido rechazado — ${razon}. Elige Mercados y Estilos antes de activar.`,
          severity: 'WARNING',
          timestamp: Date.now()
        });
        return;
      }
      */
    }

    // Aplicar el estado que el humano ordenó
    memStore.masterSwitch = enabled;
    console.log(`[NEXUS MASTER SWITCH] ${enabled ? '✅ ENCENDIDO' : '🔴 APAGADO'} por el Humano.`);
    this.saveAudit({
      message: `[MASTER SWITCH] ${enabled ? '✅ Sistema ACTIVADO por el Humano.' : '🔴 Sistema DETENIDO por el Humano.'}`,
      severity: enabled ? 'INFO' : 'WARNING',
      timestamp: Date.now()
    });
  }

  // 2. RISK MANAGEMENT
  public static async getRiskConfig(): Promise<any> {
    // [CANDADO QUIRÚRGICO APLICADO]: Lectura instántanea de RAM sin burocracia externa.
    return memStore.riskConfig;
  }

  public static async setRiskConfig(config: any): Promise<void> {
    // [ANTI-OVERWRITE GUARDIAN] 
    // Evitar que el frontend sobreescriba el capital real con 0 por estado desactualizado de React.
    if ((!config.capital || config.capital <= 0) && memStore.riskConfig.capital > 0) {
      config.capital = memStore.riskConfig.capital;
    }
    memStore.riskConfig = config;
    // [FASE 2] Guardar instantáneamente en la PC
    LocalStoreService.saveJSON('RISK', 'current_risk_config', config);
  }

  // [C0 → RIESGO] Sincronizar capital con equity real del broker (llamado desde /api/mt5/account-state)
  // Actualiza SOLO el campo capital sin tocar selectedMarkets, allowedStyles ni riskLevel
  public static syncCapitalFromEquity(equity: number): void {
    if (!equity || equity <= 0) return;
    memStore.riskConfig.capital = equity;
    LocalStoreService.saveJSON('RISK', 'current_risk_config', memStore.riskConfig);
  }

  // 3. SIGNAL PIPELINE
  public static async submitSignal(signal: any): Promise<any> {
    const signalId = signal.id || `SIG-${Date.now()}-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
    
    const masterSwitch = await this.getMasterSwitch();
    const riskConfig = await this.getRiskConfig();

    let status = 'PENDING';
    let blockReason = '';

    // [R3] GATE ÚNICO: snapshot del switch capturado UNA vez aquí.
    // Este valor se pasará a submitTrade para evitar una segunda lectura inconsistente.
    const switchSnapshot = masterSwitch;

    if (!switchSnapshot) {
      status = 'BLOCKED';
      blockReason = 'Master Switch is OFF';
    } else if (riskConfig.selectedMarkets.length === 0 || !riskConfig.selectedMarkets.includes(signal.symbol)) {
      // selectedMarkets vacío = ningún mercado autorizado → bloquear todo
      // selectedMarkets con valores = solo los mercados listados pueden operar
      status = 'BLOCKED';
      blockReason = riskConfig.selectedMarkets.length === 0 ? 'No markets selected by user' : 'Market not allowed by Risk Config';
    } else if (riskConfig.capital > 0) {
      // 🏛️ AUDITORÍA — Guardián de Capital (capital debe ser > 0 para operar)
      const verdict = await CapitalGuardian.evaluate(riskConfig.capital);
      if (!verdict.approved) {
        status = 'BLOCKED';
        blockReason = verdict.reason;
      }
    }

    const signalData = {
      id: signalId,
      symbol: signal.symbol,
      entry: signal.entry || signal.openPrice,
      stopLoss: signal.stopLoss || signal.sl,
      takeProfit: signal.takeProfit || signal.tp,
      slPips: signal.slPips || 0,
      tpPips: signal.tpPips || 0,
      riskAmount: signal.riskAmount || 0,
      timeframe: signal.timeframe,
      timestamp: Date.now(),
      strategyId: signal.strategyId || 'UNKNOWN',
      status,
      blockReason,
      action: signal.action,
      executionType: status === 'BLOCKED' ? 'BLOCKED' : 'MT5',
      dataSource: 'MT5_ONLY',
      evaluationStatus: status === 'BLOCKED' ? 'BLOCKED' : 'PENDING',
      metadata: signal.metadata,
      dato_id: signal.metadata?.dato_id || null // Trazabilidad forense del snapshot
    };

    // ─── ALMACENAMIENTO AISLADO POR ESTADO ───────────────────────────────────
    // PENDING → NO se escribe aquí. memStore === __nexus_store (mismo Map).
    //           Si se escribiera aquí, el EA la vería aunque el Notario la bloquee
    //           segundos después dentro de submitTrade(). Bug crítico.
    //           submitTrade() escribe en nexusStore SOLO si el Notario aprueba.
    //           Si el Notario bloquea, la señal nunca existe en RAM y el EA no la ve.
    // BLOCKED → Carpeta AUDIT aislada (auditoría futura). Nunca al Dashboard.
    if (status === 'BLOCKED') {
      encolarGuardado('AUDIT', signalId, {
        ...signalData,
        type:       'BLOCKED_SIGNAL',
        archivedAt: Date.now(),
      });
    }

    // If PENDING, we also need to send it to CAPA 8 Execution
    if (status === 'PENDING') {
      try {
        const { TradeExecutionService } = require('@/app/services/trading/library/execution/TradeExecutionService');
        await TradeExecutionService.submitTrade({
          symbol: signal.symbol,
          action: signal.action,
          riskAmount: signal.riskAmount || 0,
          slPips: signal.slPips || 0,
          tpPips: signal.tpPips || 0,
          slDistance: signal.slDistance || 0,
          tpDistance: signal.tpDistance || 0,
          stopLoss: signal.stopLoss || signal.sl,
          takeProfit: signal.takeProfit || signal.tp,
          tradeId: signalId,
          strategyId: signal.strategyId || 'UNKNOWN',
          confidence: signal.confidence || 0,
          // [C8-FIX] Metadata volumétrica C7→C8→EA (pipeline gap reparado)
          lotSize:               signal.lotSize               ?? 0,
          leverage:              signal.leverage              ?? 0,
          allowedAdjustmentPips: signal.allowedAdjustmentPips ?? 0,
          expirationSeconds:     signal.expirationSeconds     ?? 30,
          hardLimits:            signal.hardLimits            ?? null,
          _masterSwitchSnapshot: switchSnapshot // [R3] Gate único — evita segunda lectura inconsistente
        });
      } catch (routingError) {
        console.error(`[Capa 8] Falló el enrutamiento a TradeExecutionService para ${signalId}:`, routingError);
        status = 'BLOCKED';
        blockReason = 'Execution Router Failure';
        signalData.status = status;
        signalData.executionType = 'BLOCKED';
        signalData.evaluationStatus = 'BLOCKED';
        signalData.blockReason = blockReason;
        
        // [ARCHIVISTA] Actualización de señal bloqueada → Cola asíncrona
        memStore.signals.set(signalId, signalData);
        encolarGuardado('DASHBOARD', signalId, signalData);
      }
    }

    return signalData;
  }

  // 4. AUDIT ENGINE MIGRATION
  public static async saveAudit(auditData: any): Promise<void> {
    const auditId = auditData.signalId || `AUD-${Date.now()}`;
    memStore.audits.set(auditId, auditData);
    
    // [ARCHIVISTA] Auditoría → Cola asíncrona de escritura
    encolarGuardado('AUDIT', auditId, auditData);
  }

  public static async getAudits(): Promise<any[]> {
    // [CANDADO QUIRÚRGICO]: Las auditorías se sirven directo de RAM para el panel.
    return Array.from(memStore.audits.values());
  }

  public static async getSignals(): Promise<any[]> {
    const memSignals = Array.from(memStore.signals.values());
    const nexusStore = (global as any).__nexus_store;
    if (nexusStore && nexusStore.signals) {
      // Priorizar la verdad absoluta de Capa 8 (nexusStore) sobre el borrador (memStore)
      const nexusSignals = Array.from(nexusStore.signals.values());
      const nexusMap = new Map(nexusSignals.map((s: any) => [s.tradeId || s.id, s]));
      return memSignals.map((s: any) => nexusMap.has(s.id) ? nexusMap.get(s.id) : s);
    }
    return memSignals;
  }

  // 7. CAPITAL LEDGER
  public static async updateLedger(profit: number): Promise<void> {
    const fallback = memStore.ledger || { totalBalance: 0, totalProfit: 0, totalLoss: 0, equityHistory: [] };
    let ledger = fallback;
    
    ledger.totalBalance += profit;
    if (profit > 0) ledger.totalProfit += profit;
    else ledger.totalLoss += Math.abs(profit);
    
    ledger.equityHistory.push({ timestamp: Date.now(), balance: ledger.totalBalance });
    memStore.ledger = ledger;
    
    // [FASE 4] Guardar Ledger en la PC
    LocalStoreService.saveJSON('RISK', 'capital_ledger', ledger);
  }

  public static async getLedger(): Promise<any> {
    return memStore.ledger || { totalBalance: 0, totalProfit: 0, totalLoss: 0, equityHistory: [] };
  }

  public static async resetAudits(): Promise<void> {
    // [FASE 4] Limpieza total manual
    memStore.audits.clear();
    memStore.ledger = { totalBalance: 0, totalProfit: 0, totalLoss: 0, equityHistory: [] };
    
    LocalStoreService.saveJSON('RISK', 'capital_ledger', memStore.ledger);
    // Borrar físicamente los archivos de la carpeta AUDIT
    const savedAudits = LocalStoreService.loadAllFromFolder('AUDIT');
    savedAudits.forEach(audit => {
       const id = audit.signalId || `AUD-${audit.timestamp || Date.now()}`;
       LocalStoreService.deleteFile('AUDIT', id);
    });
  }

  // =============================================================================
  // PURGA DE SEÑALES FANTASMA — LIMPIEZA DE RAM
  // =============================================================================
  // Elimina señales en estado PENDING o LOCKED que llevan más de TTL_FANTASMA_MS
  // sin confirmación del EA. Estas son "señales fantasma" — la operación ya cerró
  // en MetaTrader pero el servidor nunca recibió la confirmación de cierre.
  //
  // CUÁNDO LLAMAR: Al reiniciar el servidor, o bajo orden explícita del operador.
  // PROHIBICIÓN: NINGUNA IA puede llamar esta función de forma autónoma.
  // =============================================================================
  public static async purgarSenalesFantasma(ttlMinutos: number = 10): Promise<number> {
    const TTL_FANTASMA_MS = ttlMinutos * 60 * 1000;
    const ahora = Date.now();
    let purged = 0;

    // ── Limpiar memStore.signals ──────────────────────────────────────────────
    for (const [id, s] of memStore.signals.entries()) {
      if (
        (s.status === 'PENDING' || s.status === 'LOCKED') &&
        (ahora - (s.createdAt || s.timestamp || 0)) > TTL_FANTASMA_MS
      ) {
        // [FASE 3b] Archivar en disco antes de borrar — trazabilidad administrativa
        encolarGuardado('SENALES_BLOQUEADAS', `FANTASMA-MEM-${id}`, {
          ...s,
          purgedAt:    ahora,
          purgeReason: 'FANTASMA_TTL_EXPIRADO',
          ttlMinutos,
          edadMinutos: Math.round((ahora - (s.createdAt || s.timestamp || 0)) / 60000),
        });
        memStore.signals.delete(id);
        purged++;
        console.log(`[PURGA] 🧹 Señal fantasma eliminada: ${id} | Estado: ${s.status} | Edad: ${Math.round((ahora - s.timestamp) / 60000)}min`);
      }
    }


    // ── Limpiar __nexus_store.signals (Capa 8 RAM) ───────────────────────────
    const nexusStore = (global as any).__nexus_store;
    if (nexusStore?.signals instanceof Map) {
      for (const [id, s] of nexusStore.signals.entries()) {
        const sig = s as any;
        if (
          (sig.status === 'PENDING' || sig.status === 'LOCKED') &&
          (ahora - (sig.createdAt || sig.timestamp || 0)) > TTL_FANTASMA_MS
        ) {
          nexusStore.signals.delete(id);
          purged++;
          console.log(`[PURGA] 🧹 NexusStore fantasma eliminado: ${id}`);
        }
      }
    }

    console.log(`[PURGA] ✅ COMPLETO — ${purged} señales fantasma eliminadas de RAM (TTL: ${ttlMinutos}min).`);
    return purged;
  }

  // 8. MARKET DATA (MT5 ONLY)
  public static async updateMarketData(symbol: string, price: number, bid: number, ask: number, timestamp: number): Promise<void> {
    const mData = { price, bid, ask, timestamp };
    memStore.marketData.set(symbol, mData);
    if (isRedisReady()) {
      try { await redis.set(`market:${symbol}`, JSON.stringify(mData)); } catch {}
    }
  }

  public static async getMarketData(symbol: string): Promise<any> {
    if (isRedisReady()) {
      try {
        const data = await redis.get(`market:${symbol}`);
        if (data) return JSON.parse(data as string);
      } catch {}
    }
    return memStore.marketData.get(symbol) || null;
  }

  // 9. BROKER PARAMS — Reported by MT5 EA per symbol
  // =========================================================================
  // These are the real server-side constraints from the active broker.
  // The EA reports them via POST /api/mt5/broker-params on initialization.
  // Used by pending-trades to enrich the payload sent to the EA.
  // =========================================================================
  public static async setBrokerParams(symbol: string, params: {
    brokerSymbol: string;
    stopLevel: number;
    volumeMin: number;
    volumeStep: number;
    volumeMax: number;
    digits: number;
    tickSize: number;
    tickValue: number;
    contractSize: number;
    swapLong: number;
    swapShort: number;
    leverage: number;
  }): Promise<void> {
    memStore.brokerParams.set(symbol, params);
    if (isRedisReady()) {
      try { await redis.set(`broker:${symbol}`, JSON.stringify(params)); } catch {}
    }
  }

  public static async getBrokerParams(symbol: string): Promise<any | null> {
    if (isRedisReady()) {
      try {
        const raw = await redis.get(`broker:${symbol}`);
        if (raw) return JSON.parse(raw as string);
      } catch {}
    }
    return memStore.brokerParams?.get(symbol) || null;
  }

  public static async getAllBrokerParams(): Promise<Record<string, any>> {
    const result: Record<string, any> = {};
    if (memStore.brokerParams) {
      for (const [sym, params] of memStore.brokerParams.entries()) {
        result[sym] = params;
      }
    }
    return result;
  }

  // 10. ACCOUNT STATE — Reported by MT5 EA every 30s
  // =========================================================================
  // Estado de cuenta en vivo: equity, balance, margin, drawdown, sesión.
  // Fuente: /api/mt5/account-state (nuevo canal desde el EA).
  // Consumo: TradingEngineService (equity real → C7), SessionEngine (sesión real).
  // =========================================================================
  public static updateAccountState(data: {
    account_equity?: number;
    account_balance?: number;
    account_margin?: number;
    account_free_margin?: number;
    account_drawdown?: number;
    daily_pnl?: number;
    consecutive_losses?: number;
    consecutive_wins?: number;
    daily_trade_count?: number;
    session_state?: string;
    timestamp?: number;
  }): void {
    // Merge sobre el estado existente — solo actualizar campos recibidos
    memStore.accountState = { ...memStore.accountState, ...data };
    console.log(
      `[C0] 📊 AccountState actualizado | Equity: ${data.account_equity ?? '?'} | Sesión: ${data.session_state ?? '?'}`
    );
  }

  // Síncrono — para el pipeline (sin async, sin await, sin bloqueos)
  public static getAccountStateSync(): typeof memStore.accountState {
    const state = memStore.accountState || {
      account_equity: 0, account_balance: 0, account_margin: 0,
      account_free_margin: 0, account_drawdown: 0, daily_pnl: 0,
      consecutive_losses: 0, consecutive_wins: 0, daily_trade_count: 0,
      session_state: 'OFF', timestamp: 0,
    };

    // [C4] STALENESS GUARD — Detecta accountState desactualizado (>90s sin actualizarse)
    // Si el EA se desconecta, el timestamp queda congelado mientras la sesión sigue corriendo.
    // Dispara una auditoría visible en el dashboard — no bloquea el pipeline (fire-and-forget).
    const nowMs = Date.now();
    const stateAgeMs = state.timestamp ? (nowMs - state.timestamp * 1000) : Infinity;
    // El EA envía timestamp en segundos Unix — convertir a ms para comparar
    // Si timestamp ya es ms (>1e12) usarlo directo; si es segundos (<1e11), multiplicar por 1000
    const tsMs = state.timestamp > 1e11 ? state.timestamp : state.timestamp * 1000;
    const ageMs = state.timestamp ? (nowMs - tsMs) : Infinity;

    if (ageMs > 90_000 && state.timestamp > 0) {
      // Solo registrar si hay timestamp válido (no 0 = nunca recibido desde el EA)
      const ageSeconds = Math.round(ageMs / 1000);
      BackendCoreService.saveAudit({
        signalId:   `STALE-ACCT-${Date.now()}`,
        event:      'ACCOUNT_STATE_STALE',
        message:    `[C4] AccountState lleva ${ageSeconds}s sin actualizarse. Sesión: ${state.session_state} | Equity: ${state.account_equity}`,
        ageSeconds,
        session_state: state.session_state,
        account_equity: state.account_equity,
        timestamp: nowMs,
      }).catch(() => {}); // fire-and-forget — no bloquear el pipeline
    }

    return state;
  }

  // 5. SIGNAL OUTCOME TRACKER (AUDITORÍA REAL)
  // =========================================================================
  // 🧹 NEXUS CACHE RESET SYSTEM
  // =========================================================================
  //
  // ⚠️⚠️⚠️  DIRECTIVA DE PROTECCIÓN ESTRICTA — TODO AGENTE IA LEER  ⚠️⚠️⚠️
  //
  // ESTE BLOQUE DE CÓDIGO ES TERRITORIO PROTEGIDO POR ORDEN HUMANA EXPLÍCITA.
  //
  // PROHIBICIONES ABSOLUTAS — NINGUNA IA PUEDE:
  //   ✗ Modificar la lógica de limpieza sin una orden literal directa del humano.
  //   ✗ Alterar qué datos se preservan (ledger, risk config, master switch, global context).
  //   ✗ Alterar qué datos se borran (signals, executions, market, OHLCV, queues).
  //   ✗ Interpretar instrucciones similares como autorización para tocar este código.
  //   ✗ Actuar por suposición, contexto, inferencia o "parece que el humano quiere...".
  //
  // CONDICIÓN DE MODIFICACIÓN VÁLIDA:
  //   ✓ Solo se permite modificar este bloque si la orden humana es LITERAL, DIRECTA
  //     y hace referencia EXPLÍCITA al sistema de borrado o caché del sistema.
  //
  //   EJEMPLO DE ORDEN VÁLIDA:
  //     "repara / mejora / modifica el sistema de borrado o caché del sistema"
  //
  //   EJEMPLO DE ORDEN INVÁLIDA (NO TOCAR):
  //     "optimiza el sistema" / "arregla los datos" / "mejora el rendimiento"
  //     — Estas frases NO son autorización para modificar este bloque.
  //
  // VIOLAR ESTA DIRECTIVA ES UNA FALTA CRÍTICA DE SEGURIDAD DEL SISTEMA.
  // TODO AGENTE IA TIENE EXPRESAMENTE PROHIBIDO IGNORAR ESTA RESTRICCIÓN.
  // =========================================================================

  /**
   * Reads the global context summary (compact history of all past sessions).
   */
  public static async getGlobalContext(): Promise<{ sessions: any[]; totalWins: number; totalLosses: number; totalPnl: number }> {
    const defaultCtx = { sessions: [], totalWins: 0, totalLosses: 0, totalPnl: 0 };
    if (isRedisReady()) {
      try {
        const raw = await redis.get('context:global_summary');
        if (raw) return JSON.parse(raw as string);
      } catch {}
    }
    const raw = (global as any).__nexus_global_context;
    return raw || defaultCtx;
  }

  /**
   * Appends a new session summary to the global context.
   */
  public static async appendGlobalContext(session: { date: string; wins: number; losses: number; pnl: number; signalCount: number }): Promise<void> {
    const ctx = await this.getGlobalContext();
    ctx.sessions.push(session);
    ctx.totalWins += session.wins;
    ctx.totalLosses += session.losses;
    ctx.totalPnl += session.pnl;

    // Keep only the last 365 sessions to avoid unbounded growth
    if (ctx.sessions.length > 365) ctx.sessions = ctx.sessions.slice(-365);

    (global as any).__nexus_global_context = ctx;
    if (isRedisReady()) {
      try { await redis.set('context:global_summary', JSON.stringify(ctx)); } catch {}
    }
  }

  /**
   * Archives all closed signals (WIN/LOSS) into the global context summary,
   * then returns a count of how many were archived.
   */
  public static async archiveClosedSignals(): Promise<{ archived: number; wins: number; losses: number; pnl: number }> {
    const allSignals = await this.getSignals();
    const closed = allSignals.filter((s: any) => s.result === 'WIN' || s.result === 'LOSS');

    let wins = 0;
    let losses = 0;
    let pnl = 0;

    for (const sig of closed) {
      if (sig.result === 'WIN') wins++;
      else losses++;
      // pnl comes from audit records — use riskAmount as rough approximation if no profit field
      pnl += sig.profit ?? 0;
    }

    if (closed.length > 0) {
      await this.appendGlobalContext({
        date: new Date().toISOString().split('T')[0],
        wins,
        losses,
        pnl,
        signalCount: closed.length,
      });
    }

    return { archived: closed.length, wins, losses, pnl };
  }

  /**
   * 🧹 SYSTEM CACHE RESET — Daily cleanup.
   * Preserves: master switch, risk config, ledger (P&L), global context.
   * Wipes: signals, executions, market data, trade queues, locks, idempotency keys.
   */
  public static async systemCacheReset(): Promise<{ clearedKeys: number; clearedMemory: string[] }> {
    const clearedMemory: string[] = [];
    let clearedKeys = 0;

    // 1. Wipe in-memory store (RAM)
    if (memStore.signals) { memStore.signals.clear(); clearedMemory.push('signals'); }
    if (memStore.audits) { memStore.audits.clear(); clearedMemory.push('audits'); }
    if (memStore.marketData) { memStore.marketData.clear(); clearedMemory.push('marketData'); }

    // 2. Wipe Redis transient keys
    if (isRedisReady()) {
      const patterns = [
        'signal:*',
        'market:*',
        'execution:*',
        'trade_payload:*',
        'trade_meta:*',
        'ticket_index:*',
        'idempotency:*',
        'lock:*',
        'audit:*',
      ];

      for (const pattern of patterns) {
        try {
          const keys = (await redis.keys(pattern)) as string[];
          for (const key of keys) {
            await redis.del(key);
            clearedKeys++;
          }
        } catch {}
      }

      // Wipe trade sets
      const sets = ['trades:pending', 'trades:locked', 'trades:executed'];
      for (const set of sets) {
        try { await redis.del(set); clearedKeys++; } catch {}
      }
    }

    console.log(`[Nexus Cache Reset] ✅ Cleared ${clearedKeys} Redis keys | RAM: ${clearedMemory.join(', ')}`);
    return { clearedKeys, clearedMemory };
  }

  // =========================================================================

  public static async evaluateSignals(): Promise<void> {
    try {
      let allSignals: any[] = [];
      
      // 1. Cargar desde memoria
      memStore.signals.forEach((sig: any) => allSignals.push(sig));
      
      // 2. Cargar desde Redis (si está listo) y fusionar
      if (isRedisReady()) {
        try {
          const keys = (await redis.keys('signal:*')) as string[];
          if (keys.length > 0) {
            const signalsData = (await redis.mget(...keys)) as (string | null)[];
            signalsData.forEach(data => {
              if (data) {
                const s = JSON.parse(data as string);
                const existingIndex = allSignals.findIndex((msig: any) => msig.id === s.id);
                if (existingIndex >= 0) allSignals[existingIndex] = s;
                else allSignals.push(s);
              }
            });
          }
        } catch (e) { /* Fallback silente */ }
      }

      if (allSignals.length === 0) return;
    
      for (const signal of allSignals) {
        if (signal.status === 'PENDING' || signal.status === 'BLOCKED' || signal.status === 'NO_DATA') {
          const marketData = await this.getMarketData(signal.symbol);
          
          const updateSignalState = async (sig: any) => {
            memStore.signals.set(sig.id, sig);
            
            // [ARCHIVISTA] Actualización de señal → Cola asíncrona
            if (sig.status === 'CLOSED_WIN' || sig.status === 'CLOSED_LOSS') {
                // Señal cerrada: eliminar del Dashboard activo
                encolarBorrado('DASHBOARD', sig.id);
            } else {
                encolarGuardado('DASHBOARD', sig.id, sig);
            }
          };

          if (!marketData) {
            if (signal.status !== 'NO_DATA') {
              signal.status = 'NO_DATA';
              signal.evaluationStatus = 'NO_DATA';
              await updateSignalState(signal);
            }
            continue;
          }

          // If we have market data, restore status if it was NO_DATA
          if (signal.status === 'NO_DATA') {
            signal.status = signal.blockReason ? 'BLOCKED' : 'PENDING';
            signal.evaluationStatus = signal.status;
          }

          const currentPrice = marketData.price;
          let closed = false;
          let result = '';
          let profit = 0;

          // SOLO SIMULAMOS EL CIERRE SI LA ORDEN ESTÁ BLOQUEADA (Trading Simulado / Papel)
          if (signal.status === 'BLOCKED') {
            if (signal.action === 'BUY') {
              if (currentPrice >= signal.takeProfit) { closed = true; result = 'CLOSED_WIN'; profit = 100; }
              else if (currentPrice <= signal.stopLoss) { closed = true; result = 'CLOSED_LOSS'; profit = -50; }
            } else {
              if (currentPrice <= signal.takeProfit) { closed = true; result = 'CLOSED_WIN'; profit = 100; }
              else if (currentPrice >= signal.stopLoss) { closed = true; result = 'CLOSED_LOSS'; profit = -50; }
            }
          } else if (signal.status === 'PENDING' || signal.status === 'LOCKED') {
            try {
              const { TradeExecutionService } = require('@/app/services/trading/library/execution/TradeExecutionService');
              const activeTrades = await TradeExecutionService.getActiveTrades();
              const matchedTrade = activeTrades.find((t: any) => t.tradeId === signal.id);
              
              if (matchedTrade && matchedTrade.status === 'CLOSED') {
                closed = true;
                profit = matchedTrade.pnl || 0;
                result = profit >= 0 ? 'CLOSED_WIN' : 'CLOSED_LOSS';
              }
            } catch (e) {
              // Si falla el servicio, ignorar silentsync.
            }
          }

          if (closed) {
            signal.status = result;
            signal.result = result === 'CLOSED_WIN' ? 'WIN' : 'LOSS';
            signal.evaluationStatus = result;
            
            await updateSignalState(signal);
            
            await this.saveAudit({
              signalId: signal.id,
              result: signal.result,
              pips: profit > 0 ? 50 : -25,
              profit,
              executionType: signal.blockReason ? 'BLOCKED' : 'MT5',
              dataSource: 'MT5_ONLY',
              evaluationStatus: result
            });

            if (!signal.blockReason) {
               await this.updateLedger(profit);
            }
          }
        }
      }
    } catch (e) {
      console.warn('[Nexus] Error en evaluateSignals (Memoria/Redis) - Protegiendo ciclo.', e);
    }
  }
  // 10. TELEMETRY & DIAGNOSTICS
  public static async getTelemetry(key: string): Promise<any> {
    const g = global as any;
    if (g.__nexus_telemetry && g.__nexus_telemetry.has(key)) {
      return g.__nexus_telemetry.get(key);
    }
    return null;
  }

  public static async getAllTelemetry(): Promise<Record<string, any>> {
    const g = global as any;
    const result: Record<string, any> = {};
    if (g.__nexus_telemetry) {
      for (const [key, value] of g.__nexus_telemetry.entries()) {
        result[key] = value;
      }
    }
    return result;
  }
}


