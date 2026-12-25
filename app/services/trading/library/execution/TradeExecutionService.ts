// ========================================================================
// app/services/trading/library/execution/TradeExecutionService.ts
// ========================================================================
// CAPA 8 — DESPACHO ADMINISTRATIVO (CON SOPORTE DE CONEXIÓN LEGACY)
// ========================================================================

import crypto from 'crypto';
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';
import { SmartExecutionEngine } from '@/app/nexus_control/04_smart_execution/SmartExecutionEngine';
import { AdministradorBroker } from '@/app/sistema_administracion/bunker_pesado/AdministradorBroker';
// encolarTicket se carga via require() dinámico — ArchivistaService importa
// BackendCoreService que importa RedisClient, causando circular de inicialización.
import { ExpiradorRAM } from '@/app/sistemas_autonomos/boveda_bloqueos/ExpiradorRAM';
import {
    registrarIdempotencia,
    bloquearOrden,
    confirmarYLiberar,
    recuperarOrdenesCongeladas,
    puedeOperar,
    registrarSenal,
} from '@/app/sistemas_autonomos/boveda_bloqueos';

// ─── IMPORTACIONES LEGACY (Soporte APIs Antiguas - REDIS EXTERMINADO) ───
// BackendCoreService y SecurityService se cargan via require() dinámico
// para evitar dependencia circular de inicialización con RedisClient.
import { TradeInputSchema } from '@/app/services/security/ValidationSchemas';
import { AgenteVitalCapa7 } from '@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7';
import { ExecutionPacket, ExecutionStatus } from '../../types/ExecutionPacket';

// ========================================================================
// CONTRATOS NUEVOS (CAPA 8 PURA)
// ========================================================================
export interface Capa7ToCapa8Payload {
    symbol: string;
    action: 'BUY' | 'SELL';
    style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION';
    traceId: string;
    hardLimits: {
        slMinPips: number;
        slMaxPips: number;
        tpMinPips: number;
        tpMaxPips: number;
    };
    lotSize: number;
    slPips: number;
    tpPips: number;
    riskAmountUSD: number;
    leverage: number;
    allowedAdjustmentPips: number;
    expirationSeconds: number;
}

export interface BotPayload {
    tradeId: string;
    lockToken: string;
    createdAt: number;
    symbol: string;
    action: 'BUY' | 'SELL';
    lotSize: number;
    slPips: number;
    tpPips: number;
    riskAmountUSD: number;
    leverage: number;
    allowedAdjustmentPips: number;
    expirationSeconds: number;
    slMinPips: number;
    slMaxPips: number;
    tpMinPips: number;
    tpMaxPips: number;
}

// ========================================================================
// CONTRATOS LEGACY (Soporte APIs Antiguas)
// ========================================================================
export interface TradeInput {
  symbol: string;
  action: "BUY" | "SELL";
  riskAmount: number;
  slPips: number;
  tpPips: number;
  slDistance?: number;
  tpDistance?: number;
  stopLoss?: number;
  takeProfit?: number;
  tradeId?: string;
  strategyId?: string;
  confidence?: number;
  lotSize?: number;
  leverage?: number;
  allowedAdjustmentPips?: number;
  expirationSeconds?: number;
  hardLimits?: {
    slMinPips: number;
    slMaxPips: number;
    tpMinPips: number;
    tpMaxPips: number;
  } | null;
  _masterSwitchSnapshot?: boolean;
}

export interface MT5TradeOutput {
  tradeId: string;
  symbol: string;
  action: "BUY" | "SELL";
  riskAmount: number;
  stopLoss: number;
  takeProfit: number;
  status: ExecutionStatus;
}

export interface SyncTradePayload {
  ticket: string | number;
  symbol: string;
  status: "OPEN" | "CLOSED";
  profit: number;
  openPrice: number;
  closePrice?: number;
  tradeId?: string;
  strategyId?: string;
}

// ========================================================================
// SERVICIO PRINCIPAL
// ========================================================================

// Helper lazy para encolarTicket — evita circular ArchivistaService→BackendCoreService→RedisClient
const _encolarTicket = (...args: Parameters<typeof import('@/app/sistema_administracion/bunker_pesado/ArchivistaService').encolarTicket>) => {
    const { encolarTicket } = require('@/app/sistema_administracion/bunker_pesado/ArchivistaService');
    return encolarTicket(...args);
};

export class TradeExecutionService {

    private static recoveryInterval: NodeJS.Timeout | null = null;
    private static reconciliationInterval: NodeJS.Timeout | null = null; // Legacy

    /**
     * ENRUTADOR INTELIGENTE:
     * Deriva a Capa 8 Pura o Soporte Legacy según el tipo de Payload.
     */
    public static async submitTrade(input: Capa7ToCapa8Payload | TradeInput): Promise<BotPayload | MT5TradeOutput> {
        
        // --- 1. RUTA CAPA 8 PURA (NUEVA) ---
        if ('riskAmountUSD' in input && 'traceId' in input) {
            const tradeId = `${input.symbol}_${input.action}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
            const lockToken = `TOKEN_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
            const createdAt = Date.now();

            try {
                const execSignal = {
                    symbol: input.symbol,
                    action: input.action,
                    lot_size: input.lotSize,
                    entry_price: 0,
                    confidence: 0,
                };
                const execDecision = SmartExecutionEngine.process(execSignal, input.symbol);
                if (!execDecision.proceed && execDecision.mode === 'BLOCKED') {
                    console.log(`[NQCL-4] Orden bloqueada: ${input.symbol} — ${execDecision.reason}`);
                    AgenteObservador.capturarRastro(
                        'BLOQUEO',
                        input.symbol,
                        input.style,
                        `SMART_EXEC-${tradeId}`,
                        { tradeId, blockReason: execDecision.reason }
                    );
                    _encolarTicket('TICKETS_CIERRE', `NQCL4-${tradeId}-${Date.now()}`, {
                        tradeId,
                        symbol: input.symbol,
                        action: input.action,
                        reason: execDecision.reason,
                        timestamp: Date.now(),
                    });
                    throw new Error(`[NQCL-4] Orden bloqueada: ${execDecision.reason}`);
                }
            } catch { /* fail-silent */ }

            const timestampWindow = Math.floor(Date.now() / 5000);
            const rawString =
                `${input.symbol}|${input.action}|${input.lotSize}|${input.slPips}|${input.tpPips}|${timestampWindow}|${input.style}`;
            const idempotencyKey = crypto.createHash('sha256').update(rawString).digest('hex');

            const esNueva = registrarIdempotencia(idempotencyKey);
            if (!esNueva) {
                throw new Error(`[BÓVEDA] Duplicate Trade Error: Señal idéntica ya fue procesada en esta ventana de 5s`);
            }

            const botPayload: BotPayload = {
                tradeId,
                lockToken,
                createdAt,
                symbol: input.symbol,
                action: input.action,
                lotSize: input.lotSize,
                slPips: input.slPips,
                tpPips: input.tpPips,
                riskAmountUSD: input.riskAmountUSD,
                leverage: input.leverage,
                allowedAdjustmentPips: input.allowedAdjustmentPips,
                expirationSeconds: input.expirationSeconds,
                slMinPips: input.hardLimits.slMinPips,
                slMaxPips: input.hardLimits.slMaxPips,
                tpMinPips: input.hardLimits.tpMinPips,
                tpMaxPips: input.hardLimits.tpMaxPips,
            };

            const nexusStore = (global as any).__nexus_store;
            if (nexusStore) {
                nexusStore.signals.set(tradeId, {
                    payload: botPayload,
                    status: 'PENDING',
                    createdAt,
                    traceId: input.traceId,
                    style: input.style,
                });
                console.log(`[BÓVEDA] ✅ Trade registrado en RAM: ${input.action} ${input.symbol} | ${tradeId}`);
            }

            try {
                AgenteObservador.capturarRastro(
                    'APROBADA',
                    input.symbol,
                    input.style,
                    `TRACE-C8-SALIDA-${input.traceId}-${tradeId}`,
                    {
                        traceId: input.traceId,
                        tradeId,
                        lockToken,
                        createdAt,
                        symbol: input.symbol,
                        action: input.action,
                        style: input.style,
                        lotSize: input.lotSize,
                        slPips: input.slPips,
                        tpPips: input.tpPips,
                        riskAmountUSD: input.riskAmountUSD,
                        leverage: input.leverage,
                        allowedAdjustmentPips: input.allowedAdjustmentPips,
                        expirationSeconds: input.expirationSeconds,
                        hardLimits: input.hardLimits,
                    }
                );
            } catch (e) {
                // Falla silenciosa — latencia cero
            }

            return botPayload;
        }

        // --- 2. RUTA LEGACY (Soporte APIs Antiguas) ---
        else {
            this.startRecoverySystem();
            const trade = input as TradeInput;

            // 🚦 BOOTSTRAP GUARD
            const { BackendCoreService: BCS } = require('@/app/services/trading/backend/BackendCoreService');
            const currentStatus = BCS.getSystemStatus();
            if (currentStatus !== 'ARMED') {
                return { tradeId: trade.tradeId || `BOOT-BLOCK-${Date.now()}`, symbol: trade.symbol, action: trade.action, riskAmount: trade.riskAmount, stopLoss: trade.stopLoss ?? 0, takeProfit: trade.takeProfit ?? 0, status: 'BLOCKED' as any };
            }

            const validationResult = TradeInputSchema.safeParse(trade);
            if (!validationResult.success) throw new Error(`[CAPA 8] Invalid trade: ${validationResult.error.message}`);

            const tradeId = trade.tradeId || `TRD-${Date.now()}-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
            let slPips = trade.slPips ?? 0;
            let tpPips = trade.tpPips ?? 0;

            const masterSwitch = (trade as any)._masterSwitchSnapshot !== undefined
                ? (trade as any)._masterSwitchSnapshot
                : await BCS.getMasterSwitch();
            const riskConfig = await BCS.getRiskConfig();

            let isBlocked = false;
            let blockReason = '';

            if (!masterSwitch) {
                isBlocked = true;
                blockReason = 'Master Switch is OFF';
            } else if (riskConfig.selectedMarkets && riskConfig.selectedMarkets.length > 0 && !riskConfig.selectedMarkets.includes(trade.symbol)) {
                isBlocked = true;
                blockReason = `Market "${trade.symbol}" not in selectedMarkets: [${riskConfig.selectedMarkets.join(', ')}]`;
            } else if (riskConfig.capital <= 0) {
                isBlocked = true;
                blockReason = 'Capital not configured';
            } else if (slPips <= 0) {
                isBlocked = true;
                blockReason = 'SL in pips not configured (slPips must be > 0)';
            }

            const executionPacket: ExecutionPacket = {
                tradeId,
                strategyId: trade.strategyId,
                symbol: trade.symbol,
                action: trade.action,
                riskAmount: trade.riskAmount,
                slPips,
                tpPips,
                stopLoss: trade.stopLoss ?? 0,
                takeProfit: trade.takeProfit ?? 0,
                status: isBlocked ? "BLOCKED" : "PENDING",
                createdAt: Date.now(),
                retryCount: 0,
                idempotencyKey: '',
                auditTrail: [{ timestamp: Date.now(), event: "CREATED", detail: `Received from CAPA 7 | Risk: $${trade.riskAmount} | SL:${slPips}p TP:${tpPips}p` }]
            };

            if (isBlocked) {
                const nexusStore = (global as any).__nexus_store;
                if (nexusStore) nexusStore.signals.set(tradeId, { ...executionPacket, blockReason });
                AgenteObservador.capturarRastro('BLOQUEO', trade.symbol, trade.strategyId || 'UNKNOWN', `${tradeId}-${Date.now()}`, { tradeId, blockReason, trade: { action: trade.action, riskAmount: trade.riskAmount, slPips, tpPips } });
                return this.formatOutput(executionPacket);
            }

            const styleToTF: Record<string, string> = {
                'SCALPING': 'M5', 'INTRADAY': 'M15', 'SWING': 'H4', 'POSITION': 'D1'
            };
            const tradeStyle = (trade.strategyId || '').toUpperCase();
            const detectedStyle = Object.keys(styleToTF).find(s => tradeStyle.includes(s)) || '';
            const notarioTF = styleToTF[detectedStyle] ?? 'M5';

            let currentPrice = 0;
            try {
                const tick = (global as any).__nexus_store?.marketData?.get(trade.symbol.toUpperCase());
                if (tick) currentPrice = trade.action === 'BUY' ? tick.ask : tick.bid;
            } catch {}

            const notarioCheck = puedeOperar(trade.symbol, trade.action, notarioTF, currentPrice, trade.confidence ?? 0);
            if (!notarioCheck.permitido) {
                executionPacket.status = 'BLOCKED';
                _encolarTicket('TICKETS_CIERRE', `NOTARIO-${tradeId}-${Date.now()}`, {
                    ...executionPacket,
                    blockReason: `NOTARIO_VENTANA_ACTIVA:${notarioTF}`,
                    blockedAt:   Date.now(),
                    ttlRestanteMs: notarioCheck.tiempoRestanteMs || 0,
                });
                AgenteObservador.capturarRastro('BLOQUEO', trade.symbol, detectedStyle || 'UNKNOWN', `NOTARIO-${tradeId}`, { tradeId, blockReason: `NOTARIO_VENTANA_ACTIVA:${notarioTF}`, tiempoRestanteMs: notarioCheck.tiempoRestanteMs || 0, action: trade.action });
                return this.formatOutput(executionPacket);
            }

            try {
                const execSignal = { ...trade, lot_size: trade.riskAmount, entry_price: (trade as any).entry_price ?? 0 };
                const execDecision = SmartExecutionEngine.process(execSignal, trade.symbol);
                if (!execDecision.proceed && execDecision.mode === 'BLOCKED') {
                    executionPacket.status = 'BLOCKED';
                    executionPacket.auditTrail.push({
                        timestamp: Date.now(), event: 'BLOCKED',
                        detail: `[SMART_EXEC] ${execDecision.reason}`,
                    });
                    _encolarTicket('TICKETS_CIERRE', `NQCL4-${tradeId}-${Date.now()}`, {
                        ...executionPacket, blockReason: `NQCL4:${execDecision.reason}`, blockedAt: Date.now(),
                    });
                    return this.formatOutput(executionPacket);
                }
            } catch { }

            registrarSenal(trade.symbol, trade.action, notarioTF, currentPrice, trade.confidence ?? 0);

            const brokerConstraints = await AgenteVitalCapa7.getBrokerParams(trade.symbol);
            if (brokerConstraints && brokerConstraints.stopLevel > 0) {
                const minPips = brokerConstraints.stopLevel;
                if (slPips < minPips) {
                    slPips = minPips;
                    tpPips = Math.max(tpPips, Math.round(minPips * 1.5));
                }
            }

            const timestampWindow = Math.floor(Date.now() / 5000);
            const rawString = `${trade.symbol}|${trade.action}|${trade.riskAmount}|${slPips}|${tpPips}|${timestampWindow}|${trade.strategyId || 'NONE'}`;
            const idempotencyKey = crypto.createHash('sha256').update(rawString).digest('hex');
            executionPacket.idempotencyKey = idempotencyKey;

            const esNueva = registrarIdempotencia(idempotencyKey);
            if (!esNueva) {
                throw new Error(`[BÓVEDA] Duplicate Trade Error: Señal idéntica ya fue procesada en esta ventana de 5s`);
            }

            const nexusStore = (global as any).__nexus_store;
            if (nexusStore) {
                nexusStore.signals.set(tradeId, {
                    ...executionPacket,
                    payload: {
                        tradeId, action: trade.action, symbol: trade.symbol, riskAmount: trade.riskAmount,
                        slPips, tpPips, slDistance: trade.slDistance || 0, tpDistance: trade.tpDistance || 0,
                        confidence: trade.confidence || 0, stopLoss: trade.stopLoss, takeProfit: trade.takeProfit,
                        // [C8-FIX] Campos requeridos por QuantumExecutionEA lineas 830-843 + gate lotSize>0 linea 859
                        lotSize:               trade.lotSize               ?? 0,
                        leverage:              trade.leverage              ?? 0,
                        allowedAdjustmentPips: trade.allowedAdjustmentPips ?? 0,
                        expirationSeconds:     trade.expirationSeconds     ?? 30,
                        slMinPips:             trade.hardLimits?.slMinPips ?? slPips,
                        slMaxPips:             trade.hardLimits?.slMaxPips ?? slPips,
                        tpMinPips:             trade.hardLimits?.tpMinPips ?? tpPips,
                        tpMaxPips:             trade.hardLimits?.tpMaxPips ?? tpPips,
                        createdAt:             executionPacket.createdAt,
                    }
                });
            }

            return this.formatOutput(executionPacket);
        }
    }

    // ========================================================================
    // MÉTODOS AUXILIARES (para el EA) NUEVOS
    // ========================================================================
    public static async getPendingTrades(eaId: string, count: number = 5, targetSymbol?: string | null) {
        recuperarOrdenesCongeladas();

        const nexusStore = (global as any).__nexus_store;
        if (!nexusStore) return [];

        const pending: any[] = [];
        for (const [id, trade] of nexusStore.signals.entries()) {
            if (pending.length >= count) break;
            const payload = trade.payload || trade;
            if (targetSymbol && payload.symbol !== targetSymbol) continue;
            if (trade.status !== 'PENDING') continue;

            const relojResult = ExpiradorRAM.evaluar(
                trade.createdAt,
                payload.timeframe || 'M5',
                payload.confidence || 0,
                undefined,
                payload.symbol
            );
            if (relojResult.caducada) {
                trade.status = 'EXPIRED';
                nexusStore.signals.set(id, trade);
                _encolarTicket('TICKETS_CIERRE', `EXPIRED-${id}-${Date.now()}`, {
                    ...trade,
                    expiredAt: Date.now(),
                    expireReason: relojResult.razon,
                });
                nexusStore.signals.delete(id);
                continue;
            }

            const lockToken = bloquearOrden(id, eaId, payload.symbol || '');
            if (!lockToken) continue;

            trade.status = 'LOCKED';
            nexusStore.signals.set(id, trade);
            pending.push({ tradeId: id, lockToken, ...payload });
        }
        return pending;
    }

    public static async confirmExecution(
        tradeId: string,
        lockToken: string,
        eaId: string,
        mt5Ticket: string,
        executionPrice: number
    ) {
        const tokenValido = confirmarYLiberar(tradeId, lockToken);
        if (!tokenValido) {
            console.error(`[BÓVEDA] 🚨 Confirmación rechazada para ${tradeId} — Token inválido.`);
            return;
        }

        const nexusStore = (global as any).__nexus_store;
        if (nexusStore) {
            const trade = nexusStore.signals.get(tradeId);
            if (trade) {
                trade.status = 'EXECUTED';
                trade.mt5Ticket = mt5Ticket;
                trade.executionPrice = executionPrice;
                nexusStore.signals.set(tradeId, trade);

                AgenteObservador.capturarRastro(
                    'APROBADA',
                    trade.symbol,
                    trade.style || 'UNKNOWN',
                    mt5Ticket,
                    {
                        tradeId,
                        mt5Ticket,
                        executionPrice,
                        symbol: trade.symbol,
                        action: trade.action,
                        lotSize: trade.lotSize,
                        slPips: trade.slPips,
                        tpPips: trade.tpPips,
                    }
                );

                    await AdministradorBroker.getInstance().procesarOperacionEA({
      brokerName: (global as any).__nexus_real_broker_name || 'NEXUS_DEFAULT_BROKER',
      tradeId,
      traceId: trade.traceId || null,
      actionType: 'APPROVED',
      symbol: trade.payload.symbol,
      lots: trade.payload.volume,
      price: trade.payload.price,
      sl: trade.payload.sl,
      tp: trade.payload.tp,
      magic: trade.payload.magic,
      comment: trade.payload.comment,
    });
            }
        }
    }

    public static async markFailed(tradeId: string, errorCode: string | number, reason: string): Promise<void> {
        const nexusStore = (global as any).__nexus_store;
        if (nexusStore) {
            const trade = nexusStore.signals.get(tradeId);
            if (trade) {
                trade.status = 'FAILED';
                nexusStore.signals.set(tradeId, trade);
            }
        }

        await AdministradorBroker.getInstance().procesarOperacionEA({
            brokerName: (global as any).__nexus_real_broker_name || 'NEXUS_DEFAULT_BROKER',
            tradeId,
            actionType: 'FAILED',
            traceId: (global as any).__nexus_store?.signals?.get(tradeId)?.traceId || null,
            errorCode,
            reason,
            timestamp: Math.floor(Date.now() / 1000),
        });
    }

    private static startRecoverySystem() {
        if (!this.recoveryInterval) {
            this.recoveryInterval = setInterval(() => {
                const liberadas = recuperarOrdenesCongeladas();
                if (liberadas.length > 0) {
                    console.log(`[BÓVEDA] 🔄 Recovery: ${liberadas.length} órdenes liberadas.`);
                }
            }, 30_000);
            this.reconciliationInterval = setInterval(() => { }, 60_000);
        }
    }

    // ========================================================================
    // MÉTODOS LEGACY VITALES (Para no romper las APIs)
    // ========================================================================

    public static async getActiveTrades(): Promise<ExecutionPacket[]> {
        try {
            const nexusStore = (global as any).__nexus_store;
            if (!nexusStore) return [];
            const activeTrades: ExecutionPacket[] = [];
            for (const [, trade] of nexusStore.signals.entries()) {
                if (
                    (trade as any).status === 'EXECUTED' ||
                    (trade as any).status === 'PENDING'  ||
                    (trade as any).status === 'LOCKED'
                ) {
                    activeTrades.push(trade as ExecutionPacket);
                }
            }
            return activeTrades;
        } catch (error) {
            return [];
        }
    }

    public static async syncTrade(payload: SyncTradePayload, context?: { eaId: string, ip: string }): Promise<ExecutionPacket | null> {
        // Ejecución 100% RAM
        const nexusStore = (global as any).__nexus_store;
        if (nexusStore && payload.tradeId) {
            const trade = nexusStore.signals.get(payload.tradeId);
            if (trade) {
                trade.status = payload.status === 'CLOSED' ? 'CLOSED' : trade.status;
                trade.pnl    = payload.profit;
                trade.ticket = payload.ticket;
                nexusStore.signals.set(payload.tradeId, trade);
                // [FLIGHT RECORDER v3.0] Registro del desenlace comercial real
                if (payload.status === 'CLOSED') {
                    try {
                        const { FlightRecorder } = require('@/nexus_blackbox_system/flight_recorder/FlightRecorder');
                        const isWin = (payload.profit ?? 0) > 0;
                        const pipsDelta = payload.profit ?? 0;
                        FlightRecorder.recordOutcome(
                            payload.tradeId || String(payload.ticket),
                            isWin ? 'WIN_TP' : 'LOSS_SL',
                            pipsDelta
                        );
                    } catch { /* fail-silent: el motor nunca falla por telemetria */ }
                }
            }
        }
        try {
            const { BackendCoreService: BCS2 } = require('@/app/services/trading/backend/BackendCoreService');
            const riskConfig = await BCS2.getRiskConfig();
            const brokerName = (riskConfig as any)?.brokerName || 'default_broker';
            const tipo = payload.status === 'CLOSED' ? 'TICKETS_CIERRE' : 'TICKETS_APROBACION';
            const nexusStoreRef = (global as any).__nexus_store;
            const tradeInRam = nexusStoreRef?.signals?.get(payload.tradeId || '');
            const strategyId = payload.strategyId || tradeInRam?.strategyId || 'UNKNOWN';
            _encolarTicket(tipo, `${payload.tradeId || payload.ticket}_${Date.now()}`, {
                brokerName,
                tradeId:    payload.tradeId || String(payload.ticket),
                actionType: payload.status === 'CLOSED' ? 'CLOSED' : 'APPROVED',
                profit:     payload.profit,
                closePrice: payload.closePrice,
                ticket:     payload.ticket,
                symbol:     payload.symbol,
                strategyId,
                timestamp:  Date.now()
            });
            console.log(`[CAPA 8] 📁 SyncTrade ${payload.status} encolado al Archivista.`);
        } catch (e) {}
        return null;
    }

    public static async reconcileTrades(mt5ActiveTickets: (string | number)[]): Promise<void> {
        // Mantenido vacío/seguro para compatibilidad 100% en RAM
    }

    public static async recoverStaleTrades(timeout = 15000) {
        // Mantenido para compatibilidad 100% en RAM
    }

    private static formatOutput(trade: ExecutionPacket): MT5TradeOutput {
        return {
            tradeId: trade.tradeId,
            symbol: trade.symbol,
            action: trade.action,
            riskAmount: trade.riskAmount,
            stopLoss: trade.stopLoss,
            takeProfit: trade.takeProfit,
            status: trade.status
        };
    }
}
