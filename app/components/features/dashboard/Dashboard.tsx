import React, { useState, useEffect } from 'react';
import {
  Activity, Target, TrendingUp, TrendingDown, Clock, ShieldAlert, CheckCircle2, XCircle,
  Thermometer, Shield, Layers
} from 'lucide-react';
import { SignalHistory, MathModel } from '../../../types/trading';
import type { IModel } from '../../../services/trading/library/core/interfaces';
// [BYPASS - REGLA 14] PipelineTelemetry y dependencias del backend amputadas del Dashboard visual
import { useRisk } from '../../../context/RiskContext';
import { useDashboardData } from '../../../sistemas_autonomos/vitrina_dashboard';

interface DashboardProps {
  envMode: 'production' | 'sandbox';
  language?: 'es' | 'en';
}

export function Dashboard({ envMode, language = 'es' }: DashboardProps) {
  const data = useDashboardData();
  const [isMounted, setIsMounted] = useState(false);
  const [selectedSignal, setSelectedSignal] = useState<any | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const { isTradingEnabled, capital, selectedMarkets, selectedStyles } = useRisk();



  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
  }, []);

  const activeSignals = data.senalesActivas;
  const closedSignals = data.senalesRecientes.filter((s: any) => s.status === 'CLOSED' || s.status === 'WIN' || s.status === 'LOSS' || s.status === 'BREAK-EVEN' || s.status === 'EXPIRED');
  const activeTrades = activeSignals; 
  
  // 🏛️ FASE 1: Datos Financieros Reales — fallback a capital configurado si broker no responde
  // Prioridad: broker real (account_balance) > ledger > capital del panel de riesgo
  const effectiveBalance = data.balance || capital || 0;
  const ledger = {
    totalBalance: effectiveBalance,
    equity:       effectiveBalance + data.profit - data.loss,
    profit:       data.profit,
    loss:         data.loss,
  };

  const t = {
    es: {
      engine: 'MOTOR',
      online: 'EN LÍNEA',
      standby: 'EN ESPERA',
      executableSignal: 'CAPA 8: Señales Activas',
      symbol: 'SÍMBOLO',
      entry: 'ENTRADA',
      target: 'OBJETIVO (TP)',
      risk: 'RIESGO (SL)',
      confidence: 'CONFIANZA',
      status: 'ESTADO',
      noSignals: 'SIN SEÑALES ACTIVAS',
      noSignalsDesc: 'El Motor de Decisión CAPA 8 está esperando convergencia o bloqueando por riesgo.',
      visualContext: 'Contexto Visual',
      marketControl: 'Control de Mercado',
      accountStatus: 'Estado de Cuenta',
      balance: 'Balance',
      equity: 'Equidad',
      marginFree: 'Margen / Libre',
      drawdown: 'Drawdown',
      activeTrades: 'Trades Activos',
      mt5Connection: 'Conexión MT5',
      quickActions: 'Acciones Rápidas',
      riskMgmt: 'Gestión Riesgo',
      audit: 'Auditoría',
      settings: 'Ajustes',
      forceSync: 'Forzar Sinc',
      executionDetails: 'CAPA 8: Detalles de Ejecución',
      executionParams: 'Parámetros de Ejecución',
      systemState: 'Estado del Sistema (CAPA 7 & 8)',
      agreementScore: 'Puntuación de Acuerdo',
      conflictLevel: 'Nivel de Conflicto',
      tradeQuality: 'Calidad del Trade',
      volatilityState: 'Estado de Volatilidad',
      reasoningSummary: 'Resumen de Razonamiento',
      demoSandbox: 'DEMO SANDBOX',
      volatility: 'VOLATILIDAD:',
      overlap: '(SOLAPAMIENTO)'
    },
    en: {
      engine: 'ENGINE',
      online: 'ONLINE',
      standby: 'STANDBY',
      executableSignal: 'CAPA 8: Active Signals',
      symbol: 'SYMBOL',
      entry: 'ENTRY',
      target: 'TARGET (TP)',
      risk: 'RISK (SL)',
      confidence: 'CONFIDENCE',
      status: 'STATUS',
      noSignals: 'NO ACTIVE SIGNALS',
      noSignalsDesc: 'CAPA 8 Decision Engine is waiting for convergence or blocking due to risk.',
      visualContext: 'Visual Context',
      marketControl: 'Market Control',
      accountStatus: 'Account Status',
      balance: 'Balance',
      equity: 'Equity',
      marginFree: 'Margin / Free',
      drawdown: 'Drawdown',
      activeTrades: 'Active Trades',
      mt5Connection: 'MT5 Connection',
      quickActions: 'Quick Actions',
      riskMgmt: 'Risk Mgmt',
      audit: 'Audit',
      settings: 'Settings',
      forceSync: 'Force Sync',
      executionDetails: 'CAPA 8: Execution Details',
      executionParams: 'Execution Parameters',
      systemState: 'System State (CAPA 7 & 8)',
      agreementScore: 'Agreement Score',
      conflictLevel: 'Conflict Level',
      tradeQuality: 'Trade Quality',
      volatilityState: 'Volatility State',
      reasoningSummary: 'Reasoning Summary',
      demoSandbox: 'DEMO SANDBOX',
      volatility: 'VOLATILITY:',
      overlap: '(OVERLAP)'
    }
  };

  const l = t[language];

  // 1. MARKET STATUS BAR LOGIC
  const getMarketSession = () => {
    const hour = currentTime.getUTCHours();
    let session = 'CLOSED';
    let overlap = false;
    let color = 'text-slate-400';

    if (hour >= 23 || hour < 7) { session = 'ASIA'; color = 'text-blue-400'; }
    else if (hour >= 7 && hour < 12) { session = 'LONDON'; color = 'text-yellow-400'; }
    else if (hour >= 12 && hour < 16) { session = 'LONDON / NEW YORK'; overlap = true; color = 'text-emerald-400'; }
    else if (hour >= 16 && hour < 21) { session = 'NEW YORK'; color = 'text-purple-400'; }
    else { session = 'SYDNEY'; color = 'text-orange-400'; }

    return { session, overlap, color };
  };

  const market = getMarketSession();
  
  // FASE 3: Volatilidad — cascada de 3 fuentes (señal activa > telemetría > estado conexión)
  const volState =
    activeSignals[0]?.metadata?.volatilityState ||
    data.telemetry?.lastVolatilityState ||
    (data.mt5Status === 'DISCONNECTED' ? 'SIN CONEXIÓN MT5' : 'ANALIZANDO...');
  const volColor = volState === 'HIGH' ? 'text-red-400' : volState === 'LOW' ? 'text-emerald-400' : volState === 'NORMAL' ? 'text-yellow-400' : 'text-slate-500';

  // 3. CHART PANEL (lightweight-charts implementation handled via refs and useEffect)

  // 4. CORE STRATEGY TOGGLES (READ-ONLY)
  const marketModels = [
    { pair: 'EURUSD', id: 'eurusd_strategy_orchestrator_v1' },
    { pair: 'GBPUSD', id: 'gbpusd_orchestrator_v1' },
    { pair: 'XAUUSD', id: 'xauusd_strategy_orchestrator_v1' },
    { pair: 'BTCUSD', id: 'btcusd_orchestrator_v1' },
    { pair: 'SP500', id: 'sp500_strategy_orchestrator_v1' }
  ];

  const isModelActive = (pair: string) => {
    return selectedMarkets.includes(pair);
  };

  if (!isMounted) return <div className="min-h-screen flex items-center justify-center text-slate-500 font-mono">Initializing Dashboard Pro...</div>;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">
      {/* 1. MARKET STATUS BAR */}
      <div className="bg-black/40 border border-white/10 rounded-xl p-3 flex flex-wrap items-center justify-between backdrop-blur-md shadow-lg">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-slate-400" />
            <span className="font-mono text-sm text-slate-300">{currentTime.toISOString().split('T')[1].split('.')[0]} UTC</span>
          </div>
          <div className="flex items-center gap-2">
            <Activity size={16} className={market.color} />
            <span className={`text-sm font-bold tracking-wider ${market.color}`}>
              {market.session} {market.overlap && l.overlap}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Thermometer size={16} className={volColor} />
            <span className={`text-sm font-bold ${volColor}`}>{l.volatility} {volState}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isTradingEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500'}`}></div>
          <span className="text-xs font-mono text-slate-400">{l.engine} {isTradingEnabled ? l.online : l.standby}</span>
        </div>
      </div>

      {/* BANNER: 3 ESTADOS CLAROS */}
      {selectedMarkets.length === 0 || capital === 0 || selectedStyles.length === 0 ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex items-start gap-3">
          <ShieldAlert size={18} className="text-red-400 shrink-0 mt-0.5" />
          <p className="text-sm text-red-200/80">
            {language === 'es'
              ? '⛔ Sin configurar. Ve a Gestión de Riesgo y selecciona capital, mercado(s) y estilo(s) antes de iniciar.'
              : '⛔ Not configured. Go to Risk Management and select capital, market(s) and style(s) first.'}
          </p>
        </div>
      ) : isTradingEnabled ? (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 flex items-start gap-3">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-sm text-emerald-200/80">
            {language === 'es'
              ? `🟢 Sistema OPERANDO en MT5 — CAPA 8 activa enviando órdenes en: ${selectedMarkets.join(', ')}`
              : `🟢 System OPERATING in MT5 — CAPA 8 active, sending orders on: ${selectedMarkets.join(', ')}`}
          </p>
        </div>
      ) : (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-start gap-3">
          <Activity size={18} className="text-amber-400 shrink-0 mt-0.5 animate-pulse" />
          <p className="text-sm text-amber-200/80">
            {language === 'es'
              ? `🟡 Modo señales informativas — Switch Maestro apagado. Analizando: ${selectedMarkets.join(', ')}. Activa el Switch para operar en MT5.`
              : `🟡 Informational signals mode — Master Switch OFF. Analyzing: ${selectedMarkets.join(', ')}. Activate the Switch to operate in MT5.`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        
        {/* LEFT COLUMN: SIGNAL & CHART */}
        <div className="xl:col-span-9 flex flex-col gap-4">
          
          {/* 2. ACTIVE SIGNAL PANEL */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500 opacity-50"></div>
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Target size={16} className={isTradingEnabled ? "text-emerald-400" : "text-blue-400"} />
              {l.executableSignal}
            </h2>
            
            {activeSignals.length > 0 ? (
              <div className="space-y-3">
                {activeSignals.map((signal: any, idx: number) => (
                  <div 
                    key={idx}
                    onClick={() => setSelectedSignal(signal)}
                    className={`grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 p-4 rounded-xl border cursor-pointer transition-all hover:bg-white/[0.05] relative
                      ${(signal.confidence || 0) > 75 ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-white/10 bg-black/40'}`}
                  >
                    <div className="col-span-2 md:col-span-1">
                      <div className="text-xs text-slate-500 mb-1">{l.symbol}</div>
                      <div className="text-xl font-bold text-white flex items-center gap-2">
                        {signal.action === 'BUY' ? <TrendingUp className="text-emerald-400" size={20} /> : <TrendingDown className="text-red-400" size={20} />}
                        {signal.symbol || signal.pair}
                      </div>
                      <div className={`text-xs font-bold mt-1 ${signal.action === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {signal.action} • {signal.type || signal.tradingType || 'INTRADAY'} • TF: {signal.timeframe || 'M5'}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-1">
                        {new Date(signal.timestamp || signal.openedAt || Date.now()).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </div>
                    </div>
                    
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{l.entry}</div>
                      <div className="text-lg font-mono text-white">{(signal.entryPrice || signal.entry || 0).toFixed(5)}</div>
                    </div>
                    
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{l.target}</div>
                      <div className="text-lg font-mono text-emerald-400">{(signal.takeProfit || signal.tp || 0).toFixed(5)}</div>
                    </div>
                    
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{l.risk}</div>
                      <div className="text-lg font-mono text-red-400">{(signal.stopLoss || signal.sl || 0).toFixed(5)}</div>
                    </div>
                    
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{l.confidence}</div>
                      <div className="text-lg font-mono text-blue-400">{(signal.confidence || 0).toFixed(1)}%</div>
                    </div>
                    
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{l.status}</div>
                      <div className="flex flex-col gap-1">
                        <div className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold border ${
                          signal.status === 'EXECUTED' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                          signal.status === 'LOCKED' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                          'bg-blue-500/20 text-blue-400 border-blue-500/30'
                        }`}>
                          <Activity size={12} className={signal.status !== 'EXECUTED' ? 'animate-pulse' : ''} /> 
                          {signal.status || 'OPEN'}
                        </div>
                        {signal.mt5Ticket && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px] font-mono">
                            <CheckCircle2 size={10} className="text-emerald-400" /> TKT: {signal.mt5Ticket}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 bg-black/40 border border-white/5 rounded-xl border-dashed">
                <Activity size={32} className="text-emerald-600 mb-2 animate-pulse" />
                <div className="text-slate-400 font-medium">{l.noSignals}</div>
                <div className="text-slate-500 text-sm mt-1">{l.noSignalsDesc}</div>
              </div>
            )}
          </div>

          {/* MONITOR VISUAL ELIMINADO PARA DESCONGESTIONAR MOTOR */}

        </div>

        {/* RIGHT COLUMN: CONTROLS & STATUS */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          
          {/* 5. ACCOUNT & EXECUTION STATUS */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Shield size={16} className="text-yellow-400" />
              {l.accountStatus}
            </h2>
            <div className="space-y-3">
              {/* FASE 2: Sincronización de Parámetros Financieros Reales */}
              <div className="flex justify-between items-center p-2 bg-black/40 rounded border border-white/5">
                <span className="text-xs text-slate-400">{l.balance}</span>
                <span className="text-sm font-mono text-white">
                  {ledger.totalBalance ? `$${ledger.totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'WAITING SYNC...'}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 bg-black/40 rounded border border-white/5">
                <span className="text-xs text-slate-400">{l.equity}</span>
                <span className="text-sm font-mono text-white">
                  {ledger.equity ? `$${ledger.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'WAITING SYNC...'}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 bg-black/40 rounded border border-white/5">
                <span className="text-xs text-slate-400">{l.marginFree}</span>
                <span className="text-sm font-mono text-slate-300">
                  {ledger.totalBalance ? `$${ledger.totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'WAITING SYNC...'}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 bg-black/40 rounded border border-white/5">
                <span className="text-xs text-slate-400">{l.drawdown}</span>
                <span className={`text-sm font-mono ${ledger.loss > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {ledger.totalBalance ? `${((ledger.loss / ledger.totalBalance) * 100).toFixed(2)}%` : 'WAITING SYNC...'}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 bg-black/40 rounded border border-white/5">
                <span className="text-xs text-slate-400">{l.activeTrades}</span>
                <span className="text-sm font-mono text-white">{activeTrades.length}</span>
              </div>
              <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                <span className="text-xs text-slate-400">{l.mt5Connection}</span>
                <div className="flex items-center gap-2">
                  {/* FASE 1: Sincronización Real de Latencia y Estado MT5 */}
                  <span className="text-xs font-mono text-slate-300">
                    {data.eaLastPing 
                       ? `${Math.max(1, Date.now() - data.eaLastPing)}ms` 
                       : 'WAITING PING...'}
                  </span>
                  <div className={`px-2 py-0.5 rounded text-[10px] font-bold border ${data.eaLastPing && (Date.now() - data.eaLastPing) < 15000 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-slate-500/20 text-slate-400 border-slate-500/30'}`}>
                    {data.eaLastPing && (Date.now() - data.eaLastPing) < 15000 ? 'CONNECTED' : 'STANDBY'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 6. ALLOWED EXECUTION STYLES (READ-ONLY) */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Layers size={16} className="text-blue-400" />
              {language === 'es' ? 'Estilos de Ejecución Permitidos' : 'Allowed Execution Styles'}
            </h2>
            <div className="space-y-2">
              {['SCALPING', 'INTRADAY', 'SWING', 'POSITION'].map(style => (
                <div key={style} className={`flex items-center justify-between p-3 rounded-lg border ${
                  selectedStyles.includes(style) 
                    ? 'bg-blue-500/10 border-blue-500/30' 
                    : 'bg-black/40 border-white/5 opacity-50'
                }`}>
                  <span className={`text-sm font-bold ${selectedStyles.includes(style) ? 'text-blue-400' : 'text-slate-500'}`}>
                    {style}
                  </span>
                  {selectedStyles.includes(style) ? (
                    <CheckCircle2 size={16} className="text-emerald-400" />
                  ) : (
                    <XCircle size={16} className="text-slate-600" />
                  )}
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* 8. TRADE DETAILS PANEL (MODAL) */}
      {selectedSignal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col">
            <div className="flex justify-between items-center p-4 border-b border-white/10 bg-white/[0.02]">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Target className="text-blue-400" size={18} />
                {l.executionDetails}
              </h3>
              <button onClick={() => setSelectedSignal(null)} className="text-slate-400 hover:text-white transition-colors">
                <XCircle size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto custom-scrollbar max-h-[80vh] space-y-6">
              <div className="flex items-center justify-between bg-black/40 p-4 rounded-xl border border-white/5 relative">
                {selectedSignal.isDemo && (
                  <div className="absolute -top-3 -right-3 bg-yellow-500 text-black text-[10px] font-bold px-2 py-1 rounded-full transform rotate-12 shadow-lg">
                    {l.demoSandbox}
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-lg ${selectedSignal.action === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                    {selectedSignal.action === 'BUY' ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-white">{selectedSignal.action} {selectedSignal.symbol}</div>
                    <div className="text-sm text-slate-400 font-mono">{selectedSignal.type}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-slate-400">Final Confidence</div>
                  <div className="text-2xl font-bold text-blue-400 font-mono">{selectedSignal.confidence?.toFixed(1)}%</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{l.executionParams}</h4>
                  <div className="bg-white/5 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">{l.entry}</span>
                    <span className="text-sm font-mono text-white">{(selectedSignal.entryPrice || selectedSignal.entry || 0).toFixed(5)}</span>
                  </div>
                  <div className="bg-emerald-500/10 rounded-lg p-3 border border-emerald-500/20 flex justify-between">
                    <span className="text-sm text-emerald-500/70">Take Profit</span>
                    <span className="text-sm font-mono text-emerald-400">{(selectedSignal.takeProfit || selectedSignal.tp || 0).toFixed(5)}</span>
                  </div>
                  <div className="bg-red-500/10 rounded-lg p-3 border border-red-500/20 flex justify-between">
                    <span className="text-sm text-red-500/70">Stop Loss</span>
                    <span className="text-sm font-mono text-red-400">{(selectedSignal.stopLoss || selectedSignal.sl || 0).toFixed(5)}</span>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">Lot Size</span>
                    <span className="text-sm font-mono text-white">{(selectedSignal.lot || selectedSignal.lotSize || 0).toFixed(2)}</span>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">Timeframe</span>
                    <span className="text-sm font-mono text-white">{selectedSignal.timeframe || 'M5'}</span>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">Leverage</span>
                    <span className="text-sm font-mono text-white">{selectedSignal.leverage || selectedSignal.metadata?.leverage || 'N/A'}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{l.systemState}</h4>
                  <div className="bg-black/40 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">{l.agreementScore}</span>
                    <span className="text-sm font-mono text-blue-400">{selectedSignal.metadata?.agreementScore?.toFixed(2)}</span>
                  </div>
                  <div className="bg-black/40 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">{l.conflictLevel}</span>
                    <span className={`text-sm font-bold ${selectedSignal.metadata?.conflictLevel === 'NONE' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {selectedSignal.metadata?.conflictLevel}
                    </span>
                  </div>
                  <div className="bg-black/40 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">{l.tradeQuality}</span>
                    <span className="text-sm font-mono text-purple-400">{selectedSignal.metadata?.tradeQualityScore?.toFixed(2)}</span>
                  </div>
                  <div className="bg-black/40 rounded-lg p-3 border border-white/5 flex justify-between">
                    <span className="text-sm text-slate-400">{l.volatilityState}</span>
                    <span className="text-sm font-bold text-yellow-400">{selectedSignal.metadata?.volatilityState}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{l.reasoningSummary}</h4>
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 text-sm text-blue-100 font-mono leading-relaxed">
                  {selectedSignal.metadata?.reasoning}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
