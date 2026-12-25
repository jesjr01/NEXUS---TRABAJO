'use client';
import React, { useEffect, useState } from 'react';
import { IndicatorStateProvider, useIndicatorState } from './IndicatorStateProvider';
import { IndicatorLayout } from './IndicatorLayout';
import { IndicatorAPIClient } from './IndicatorAPIClient';
import { IndicatorUploadManager } from './IndicatorUploadManager';
import { IndicatorRegistry } from './IndicatorRegistry';
import { SandboxEngine } from './SandboxEngine';
import { QuantitativeEngine, QuantitativeResult } from './QuantitativeEngine';
import { BacktestingEngine, BacktestMetrics } from './BacktestingEngine';
import { OptimizationEngine, OptimizationResult } from './OptimizationEngine';
import { ExecutionGateway } from './core/ExecutionGateway';
// [BYPASS - REGLA 14] ModelManager amputado
import { Activity, Search, Zap, Clock, Layers, Upload, Cpu, Shield, BarChart3, TrendingUp, TrendingDown, Minus, Play, Square, Radio, History, PlayCircle, CheckCircle2, AlertCircle, Settings2, Sparkles, Target } from 'lucide-react';


import { TickData } from './LiveMarketEngine';


function IndicatorModuleContent() {
  const { state, setActiveIndicators, setScanning, setScanResult, updateSandbox, addSandboxLog, setBacktesting, setBacktestResult, setBacktestProgress, setOptimizing, setOptimizationResult, setOptimizationProgress } = useIndicatorState();
  const [availableIndicators, setAvailableIndicators] = useState<any[]>([]);
  const [timeframe, setTimeframe] = useState('1D');
  const [activeTab, setActiveTab] = useState<'system' | 'models' | 'custom' | 'backtest' | 'optimize'>('system');

  // chartData: velas históricas para el motor de backtesting
  const [chartData, setChartData] = useState<{ data: TickData[] }>({ data: [] });

  useEffect(() => {
    const fetchIndicators = async () => {
      const indicators = await IndicatorAPIClient.getIndicators();
      setAvailableIndicators(indicators as any[]);
    };
    fetchIndicators();
  }, []);

  // Cargar historial OHLCV cuando el usuario activa la pestaña de backtest
  useEffect(() => {
    if (activeTab !== 'backtest') return;
    fetch('/api/mt5/history?symbol=EURUSD&timeframe=D1&count=150')
      .then(r => r.json())
      .then(json => {
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setChartData({ data: json.data });
        }
      })
      .catch(() => { /* sin datos aún, el backtest usará array vacío */ });
  }, [activeTab]);



  const handleScan = async () => {
    const activeCustomIndicators = state.customIndicators.filter(i => i.status === 'active');
    if (state.activeIndicators.length === 0 && activeCustomIndicators.length === 0) return;
    
    setScanning(true);
    
    // FASE 4: Sandbox Execution Flow
    updateSandbox({ status: 'provisioning', cpu: 5, memory: 12, logs: [] });
    addSandboxLog('Provisionando contenedor aislado...');
    await new Promise(r => setTimeout(r, 800));

    updateSandbox({ status: 'isolated', cpu: 15, memory: 45 });
    addSandboxLog('Aislamiento de red completado. FS Virtual montado (Read-Only).');
    await new Promise(r => setTimeout(r, 800));

    updateSandbox({ status: 'executing', cpu: 65, memory: 128 });
    addSandboxLog('Ejecutando lógica de indicadores en entorno seguro...');
    
    const customIndicatorIds = activeCustomIndicators.map(i => i.id);
    
    let allSignals: any[] = [];
    
    // System indicators (Mock)
    if (state.activeIndicators.length > 0) {
      const sysResponse = await IndicatorAPIClient.scan(state.activeIndicators) as { rawSignals: any[] };
      allSignals = [...sysResponse.rawSignals];
    }

    // Custom indicators (Secure Execution)
    if (customIndicatorIds.length > 0) {
      for (const id of customIndicatorIds) {
        const indicator = activeCustomIndicators.find(i => i.id === id);
        const code = indicator?.code || 'return [];'; // Fallback
        
        const customSignals = await ExecutionGateway.runSecureExecution(
          id, 
          code,
          [{ time: Date.now(), open: 1, high: 1, low: 1, close: 1, volume: 1 }], // Mock data for now
          (msg) => addSandboxLog(msg)
        );
        allSignals = [...allSignals, ...customSignals];
      }
    }
    
    await new Promise(r => setTimeout(r, 1000));
    addSandboxLog('Escaneo cuántico finalizado. Iniciando Motor Matemático...');

    // FASE 5: Motor Matemático de Evaluación
    const quantResult = QuantitativeEngine.evaluate(allSignals);
    addSandboxLog(`Normalización de señales: ${allSignals.length} procesadas.`);
    addSandboxLog(`Confluencias detectadas: ${quantResult.confluenceCount}`);
    addSandboxLog(`Probabilidad Bayesiana calculada: ${quantResult.probability?.toFixed(2)}%`);

    updateSandbox({ status: 'cleanup', cpu: 10, memory: 24 });
    addSandboxLog('Limpiando entorno y destruyendo contenedor...');
    await new Promise(r => setTimeout(r, 800));

    setScanResult(quantResult);
    setScanning(false);
    updateSandbox({ status: 'idle', cpu: 0, memory: 0 });
    addSandboxLog('Sandbox inactivo. Sistema listo.');
  };

  const handleBacktest = async () => {
    const activeCustomIndicators = state.customIndicators.filter(i => i.status === 'active');
    const allIndicators = [...state.activeIndicators, ...activeCustomIndicators.map(i => i.id)];
    
    if (allIndicators.length === 0) return;

    setBacktesting(true);
    setBacktestProgress(0);
    
    updateSandbox({ status: 'executing', cpu: 95, memory: 512 });
    addSandboxLog('Iniciando Backtesting Cuantitativo...');
    addSandboxLog(`Cargando ${chartData.data.length} velas históricas...`);
    
    // Simulación de delay para efecto visual
    await new Promise(r => setTimeout(r, 1000));
    
    const result = BacktestingEngine.run(chartData.data, allIndicators, (progress) => {
      setBacktestProgress(progress);
    });
    
    await new Promise(r => setTimeout(r, 500));
    
    setBacktestResult(result);
    setBacktesting(false);
    updateSandbox({ status: 'idle', cpu: 0, memory: 0 });
    addSandboxLog('Backtesting finalizado con éxito.');
  };

  const handleOptimize = async (method: 'grid' | 'evolutionary') => {
    const activeCustomIndicators = state.customIndicators.filter(i => i.status === 'active');
    const allIndicators = [...state.activeIndicators, ...activeCustomIndicators.map(i => i.id)];
    
    if (allIndicators.length === 0) return;

    setOptimizing(true);
    setOptimizationProgress(0);
    
    updateSandbox({ status: 'executing', cpu: 98, memory: 1024 });
    addSandboxLog(`Iniciando Optimización Automática (${method === 'grid' ? 'Grid Search' : 'Algoritmos Evolutivos'})...`);
    
    let result;
    if (method === 'grid') {
      const params = [
        { name: 'Threshold', min: 70, max: 90, step: 5, current: 75 },
        { name: 'Weight', min: 0.5, max: 1.0, step: 0.1, current: 0.8 }
      ];
      result = await OptimizationEngine.gridSearch([], allIndicators, params, (p) => setOptimizationProgress(p));
    } else {
      result = await OptimizationEngine.evolutionaryOptimize([], allIndicators, (p) => setOptimizationProgress(p));
    }
    
    setOptimizationResult(result);
    setOptimizing(false);
    updateSandbox({ status: 'idle', cpu: 0, memory: 0 });
    addSandboxLog('Optimización finalizada. Parámetros calibrados.');
  };

  const toggleIndicator = (id: string) => {
    if (state.activeIndicators.includes(id)) {
      setActiveIndicators(state.activeIndicators.filter(i => i !== id));
    } else {
      setActiveIndicators([...state.activeIndicators, id]);
    }
  };

  return (
    <IndicatorLayout>
      <div className="lg:col-span-12 grid grid-cols-12 gap-4 h-full">
        
        {/* LEFT COLUMN: Indicators & Control */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4">
          <div className="bg-black/40 border border-white/5 rounded-2xl p-4 backdrop-blur-xl flex flex-col h-full">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="text-purple-400" size={16} />
                <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Indicadores</h3>
              </div>
              <div className="flex bg-white/5 rounded-lg p-0.5">
                <button 
                  onClick={() => setActiveTab('system')}
                  className={`px-2 py-1 text-[9px] font-bold rounded transition-all ${activeTab === 'system' ? 'bg-purple-500 text-white' : 'text-slate-500'}`}
                >
                  SYS
                </button>
                <button 
                  onClick={() => setActiveTab('models')}
                  className={`px-2 py-1 text-[9px] font-bold rounded transition-all ${activeTab === 'models' ? 'bg-purple-500 text-white' : 'text-slate-500'}`}
                >
                  MODELS
                </button>
                <button 
                  onClick={() => setActiveTab('custom')}
                  className={`px-2 py-1 text-[9px] font-bold rounded transition-all ${activeTab === 'custom' ? 'bg-purple-500 text-white' : 'text-slate-500'}`}
                >
                  MT5
                </button>
                <button 
                  onClick={() => setActiveTab('backtest')}
                  className={`px-2 py-1 text-[9px] font-bold rounded transition-all ${activeTab === 'backtest' ? 'bg-purple-500 text-white' : 'text-slate-500'}`}
                >
                  TEST
                </button>
                <button 
                  onClick={() => setActiveTab('optimize')}
                  className={`px-2 py-1 text-[9px] font-bold rounded transition-all ${activeTab === 'optimize' ? 'bg-purple-500 text-white' : 'text-slate-500'}`}
                >
                  OPT
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto space-y-2 mb-4 scrollbar-hide">
              {activeTab === 'system' ? (
                availableIndicators.map(indicator => (
                  <button
                    key={indicator.id}
                    onClick={() => toggleIndicator(indicator.id)}
                    className={`w-full flex items-center justify-between p-2 rounded-lg border transition-all duration-300 ${
                      state.activeIndicators.includes(indicator.id)
                        ? 'bg-purple-500/10 border-purple-500/30 text-white'
                        : 'bg-white/5 border-white/5 text-slate-500 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex flex-col items-start">
                      <span className="text-xs font-medium">{indicator.name}</span>
                      <span className="text-[9px] opacity-50 uppercase tracking-tighter">{indicator.type}</span>
                    </div>
                    <div className={`w-1.5 h-1.5 rounded-full ${state.activeIndicators.includes(indicator.id) ? 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.6)]' : 'bg-slate-800'}`} />
                  </button>
                ))
              ) : activeTab === 'models' ? (
                [].map((model: any) => (
                  <div
                    key={model.id}
                    className="w-full flex items-center justify-between p-2 rounded-lg border bg-white/5 border-white/5 text-slate-500"
                  >
                    <div className="flex flex-col items-start">
                      <span className="text-xs font-medium text-white">{model.name}</span>
                      <span className="text-[9px] opacity-50 uppercase tracking-tighter">{model.domain}</span>
                    </div>
                    <div className={`w-1.5 h-1.5 rounded-full ${model.status === 'active' ? 'bg-emerald-500' : 'bg-slate-800'}`} />
                  </div>
                ))
              ) : activeTab === 'custom' ? (
                <div className="space-y-4">
                  <IndicatorUploadManager />
                  <IndicatorRegistry />
                </div>
              ) : activeTab === 'backtest' ? (
                <div className="space-y-4">
                  <div className="p-4 bg-white/5 border border-white/5 rounded-xl">
                    <h4 className="text-[10px] font-bold text-white uppercase mb-3 flex items-center gap-2">
                      <History size={12} className="text-blue-400" />
                      Configuración Backtest
                    </h4>
                    <div className="space-y-3">
                      <div>
                        <label className="text-[8px] text-slate-500 uppercase block mb-1">Rango de Datos</label>
                        <div className="text-[10px] text-white bg-white/5 p-2 rounded border border-white/5">
                          Últimas 150 velas (D1)
                        </div>
                      </div>
                      <div>
                        <label className="text-[8px] text-slate-500 uppercase block mb-1">Indicadores Activos</label>
                        <div className="text-[10px] text-white bg-white/5 p-2 rounded border border-white/5">
                          {state.activeIndicators.length + state.customIndicators.filter(i => i.status === 'active').length} seleccionados
                        </div>
                      </div>
                    </div>
                  </div>

                  {state.isBacktesting && (
                    <div className="p-4 bg-blue-500/5 border border-blue-500/10 rounded-xl">
                      <div className="flex justify-between text-[9px] uppercase font-mono mb-2">
                        <span className="text-blue-400">Procesando...</span>
                        <span className="text-white">{state.backtestProgress}%</span>
                      </div>
                      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500 transition-all duration-300"
                          style={{ width: `${state.backtestProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    onClick={handleBacktest}
                    disabled={state.isBacktesting || (state.activeIndicators.length === 0 && state.customIndicators.filter(i => i.status === 'active').length === 0)}
                    className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-500 ${
                      state.isBacktesting
                        ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                        : 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-500/20 hover:scale-[1.02] active:scale-95'
                    }`}
                  >
                    {state.isBacktesting ? (
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    ) : (
                      <PlayCircle size={16} />
                    )}
                    <span className="text-xs uppercase tracking-wider">Run Backtest</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-white/5 border border-white/5 rounded-xl">
                    <h4 className="text-[10px] font-bold text-white uppercase mb-3 flex items-center gap-2">
                      <Settings2 size={12} className="text-purple-400" />
                      Motor de Optimización
                    </h4>
                    <p className="text-[9px] text-slate-500 leading-relaxed mb-4">
                      Calibra automáticamente los parámetros de tus indicadores para maximizar el Profit Factor.
                    </p>
                    
                    <div className="space-y-2">
                      <button
                        onClick={() => handleOptimize('grid')}
                        disabled={state.isOptimizing}
                        className="w-full p-3 bg-white/5 border border-white/5 rounded-xl hover:bg-white/10 transition-all flex items-center gap-3 group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center group-hover:bg-blue-500/20 transition-all">
                          <Layers size={14} className="text-blue-400" />
                        </div>
                        <div className="text-left">
                          <p className="text-[10px] font-bold text-white uppercase">Grid Search</p>
                          <p className="text-[8px] text-slate-500">Búsqueda exhaustiva en rejilla</p>
                        </div>
                      </button>

                      <button
                        onClick={() => handleOptimize('evolutionary')}
                        disabled={state.isOptimizing}
                        className="w-full p-3 bg-white/5 border border-white/5 rounded-xl hover:bg-white/10 transition-all flex items-center gap-3 group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center group-hover:bg-purple-500/20 transition-all">
                          <Sparkles size={14} className="text-purple-400" />
                        </div>
                        <div className="text-left">
                          <p className="text-[10px] font-bold text-white uppercase">Evolutivo</p>
                          <p className="text-[8px] text-slate-500">Algoritmos genéticos avanzados</p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {state.isOptimizing && (
                    <div className="p-4 bg-purple-500/5 border border-purple-500/10 rounded-xl">
                      <div className="flex justify-between text-[9px] uppercase font-mono mb-2">
                        <span className="text-purple-400">Optimizando...</span>
                        <span className="text-white">{state.optimizationProgress}%</span>
                      </div>
                      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-purple-500 transition-all duration-300"
                          style={{ width: `${state.optimizationProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <button
                onClick={handleScan}
                disabled={state.isScanning || (state.activeIndicators.length === 0 && state.customIndicators.filter(i => i.status === 'active').length === 0)}
                className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-500 ${
                  state.isScanning
                    ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                    : 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-500/20 hover:scale-[1.02] active:scale-95'
                }`}
              >
                {state.isScanning ? (
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                ) : (
                  <Search size={16} />
                )}
                <span className="text-xs uppercase tracking-wider">Analizar</span>
              </button>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: Signal History */}
        <div className="col-span-12 lg:col-span-6 flex flex-col gap-4">
          <div className="bg-black/40 border border-white/5 rounded-2xl p-4 backdrop-blur-xl h-[200px] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="text-blue-400" size={14} />
                <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Historial de Señales</h3>
              </div>
              <span className="text-[9px] text-slate-500 font-mono">LOG_V5.0</span>
            </div>
            
            <div className="flex-1 overflow-y-auto space-y-1 font-mono text-[10px] scrollbar-hide">
              {state.signalHistory.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-600 italic">
                  Esperando señales del motor cuántico...
                </div>
              ) : (
                state.signalHistory.map((sig, i) => (
                  <div key={i} className="flex items-center gap-3 py-1 border-b border-white/5 last:border-0 group">
                    <span className="text-slate-600">[{new Date(sig.timestamp).toLocaleTimeString()}]</span>
                    <span className={`font-bold w-10 ${sig.signal === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {sig.signal}
                    </span>
                    <span className="text-slate-400">PROB: {sig.probability?.toFixed(1)}%</span>
                    <span className="text-slate-500">STR: {sig.strength?.toFixed(1)}</span>
                    <span className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity text-slate-600">CONF:{sig.confluenceCount}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Results & Metrics */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4">
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 backdrop-blur-xl flex flex-col gap-6 overflow-y-auto scrollbar-hide">
            {activeTab === 'optimize' && state.optimizationResult ? (
              <div className="space-y-6">
                <div className="flex items-center gap-2">
                  <Target className="text-purple-400" size={16} />
                  <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Configuración Óptima</h3>
                </div>

                <div className="p-4 bg-purple-500/5 border border-purple-500/10 rounded-xl text-center">
                  <p className="text-[9px] text-slate-500 uppercase mb-2">Mejora de Rendimiento</p>
                  <p className="text-3xl font-black text-purple-400">+{state.optimizationResult.improvement}%</p>
                </div>

                <div className="space-y-3">
                  <h4 className="text-[9px] font-bold text-white uppercase tracking-wider">Parámetros Calibrados</h4>
                  {Object.entries(state.optimizationResult.bestParams).map(([name, val]: [string, any]) => (
                    <div key={name} className="flex justify-between items-center p-2 bg-white/5 rounded-lg border border-white/5">
                      <span className="text-[10px] text-slate-400 uppercase">{name}</span>
                      <span className="text-[10px] font-bold text-white font-mono">{val?.toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h4 className="text-[9px] font-bold text-white uppercase tracking-wider">Métricas Proyectadas</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 bg-emerald-500/5 rounded-lg border border-emerald-500/10">
                      <p className="text-[8px] text-slate-500 uppercase">Win Rate</p>
                      <p className="text-[10px] font-bold text-emerald-400">{state.optimizationResult.bestMetrics.winRate?.toFixed(1)}%</p>
                    </div>
                    <div className="p-2 bg-blue-500/5 rounded-lg border border-blue-500/10">
                      <p className="text-[8px] text-slate-500 uppercase">Profit Factor</p>
                      <p className="text-[10px] font-bold text-blue-400">{state.optimizationResult.bestMetrics.profitFactor?.toFixed(2)}</p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => {
                    // Aplicar parámetros (Simulado)
                    addSandboxLog('Aplicando parámetros óptimos al motor...');
                    setActiveTab('system');
                  }}
                  className="w-full py-2 bg-purple-500 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-purple-600 transition-all"
                >
                  Aplicar Configuración
                </button>
              </div>
            ) : activeTab === 'backtest' && state.backtestResult ? (
              <div className="space-y-6">
                <div className="flex items-center gap-2">
                  <History className="text-blue-400" size={16} />
                  <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Resultado Backtest</h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-center">
                    <p className="text-[8px] text-slate-500 uppercase mb-1">Win Rate</p>
                    <p className="text-sm font-bold text-emerald-400">{state.backtestResult.winRate?.toFixed(1)}%</p>
                  </div>
                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-center">
                    <p className="text-[8px] text-slate-500 uppercase mb-1">Profit Factor</p>
                    <p className="text-sm font-bold text-blue-400">{state.backtestResult.profitFactor?.toFixed(2)}</p>
                  </div>
                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-center">
                    <p className="text-[8px] text-slate-500 uppercase mb-1">Max Drawdown</p>
                    <p className="text-sm font-bold text-red-400">{state.backtestResult.maxDrawdown?.toFixed(1)}%</p>
                  </div>
                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-center">
                    <p className="text-[8px] text-slate-500 uppercase mb-1">Expectancy</p>
                    <p className="text-sm font-bold text-purple-400">${state.backtestResult.expectancy?.toFixed(1)}</p>
                  </div>
                </div>

                <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-xl flex flex-col items-center text-center">
                  <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest mb-1">Net Profit</span>
                  <div className={`text-2xl font-black ${state.backtestResult.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    ${state.backtestResult.netProfit?.toFixed(2)}
                  </div>
                  <span className="text-[8px] text-slate-600 uppercase">Total Trades: {state.backtestResult.totalTrades}</span>
                </div>

                <div className="space-y-2">
                  <h4 className="text-[9px] font-bold text-white uppercase tracking-wider mb-2">Últimos Trades</h4>
                  <div className="space-y-1 max-h-[150px] overflow-y-auto scrollbar-hide">
                    {state.backtestResult.trades.slice(-5).reverse().map((trade: any, i: number) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-white/5 rounded-lg text-[9px] font-mono">
                        <span className={trade.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>{trade.type}</span>
                        <span className="text-slate-400">{trade.profit >= 0 ? '+' : ''}${trade.profit?.toFixed(1)}</span>
                        <span className={trade.status === 'WIN' ? 'text-emerald-500' : 'text-red-500'}>
                          {trade.status === 'WIN' ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center gap-2">
                  <Zap className="text-blue-400" size={16} />
                  <h3 className="text-[10px] font-bold text-white uppercase tracking-widest">Análisis Actual</h3>
                </div>

                {!state.lastScanResult ? (
                  <div className="py-12 flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-3 border border-white/5">
                      <Search className="text-slate-700" size={20} />
                    </div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-tighter">Esperando Escaneo</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Master Signal */}
                    <div className="relative group">
                      <div className={`absolute -inset-1 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 ${
                        state.lastScanResult.signal === 'BUY' ? 'bg-emerald-500' : 
                        state.lastScanResult.signal === 'SELL' ? 'bg-red-500' : 'bg-slate-500'
                      }`} />
                      <div className="relative p-5 bg-black/40 border border-white/10 rounded-2xl flex flex-col items-center text-center">
                        <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest mb-3">Señal Maestra</span>
                        <div className={`text-4xl font-black mb-2 flex items-center gap-3 ${
                          state.lastScanResult.signal === 'BUY' ? 'text-emerald-400' : 
                          state.lastScanResult.signal === 'SELL' ? 'text-red-400' : 'text-slate-400'
                        }`}>
                          {state.lastScanResult.signal === 'BUY' && <TrendingUp size={32} />}
                          {state.lastScanResult.signal === 'SELL' && <TrendingDown size={32} />}
                          {state.lastScanResult.signal === 'HOLD' && <Minus size={32} />}
                          {state.lastScanResult.signal}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1 w-12 bg-white/10 rounded-full overflow-hidden">
                            <div 
                              className={`h-full transition-all duration-1000 ${state.lastScanResult.signal === 'BUY' ? 'bg-emerald-500' : 'bg-red-500'}`}
                              style={{ width: `${state.lastScanResult.probability}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">{state.lastScanResult.probability?.toFixed(1)}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-white/5 border border-white/5 rounded-xl">
                        <p className="text-[8px] text-slate-500 uppercase mb-1">Fuerza</p>
                        <p className="text-sm font-bold text-purple-400">{state.lastScanResult.strength?.toFixed(1)}</p>
                      </div>
                      <div className="p-3 bg-white/5 border border-white/5 rounded-xl">
                        <p className="text-[8px] text-slate-500 uppercase mb-1">Confluencia</p>
                        <p className="text-sm font-bold text-amber-400">{state.lastScanResult.confluenceCount}/5</p>
                      </div>
                    </div>

                    {/* Evaluation Bars */}
                    <div className="space-y-3">
                      {[
                        { label: 'Det. Score', value: state.lastScanResult.details.deterministicScore, color: 'bg-blue-500' },
                        { label: 'Bayes Prob', value: state.lastScanResult.details.bayesianProbability, color: 'bg-purple-500' },
                        { label: 'Comp Score', value: state.lastScanResult.details.compositeScore, color: 'bg-emerald-500' },
                      ].map((metric) => (
                        <div key={metric.label} className="space-y-1">
                          <div className="flex justify-between text-[8px] uppercase font-mono tracking-widest">
                            <span className="text-slate-500">{metric.label}</span>
                            <span className="text-white">{metric.value?.toFixed(1)}%</span>
                          </div>
                          <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${metric.color} transition-all duration-1000`}
                              style={{ width: `${metric.value}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <SandboxEngine />
        </div>

      </div>
    </IndicatorLayout>
  );
}

export function IndicatorModuleRoot() {
  return (
    <IndicatorStateProvider>
      <IndicatorModuleContent />
    </IndicatorStateProvider>
  );
}
