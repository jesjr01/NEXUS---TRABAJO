import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, AlertTriangle, CheckCircle2,
  Power, Settings, DollarSign, BarChart2, Layers, XCircle, AlertCircle, BookOpen
} from 'lucide-react';
import { useRisk } from '../../../context/RiskContext';
import { useAuth } from '../../../context/AuthContext';


const CAPITAL_PRESETS = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
const MARKETS = ['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'SP500'];
const STYLES = ['SCALPING', 'INTRADAY', 'SWING', 'POSITION'];

export function RiskManagementDashboard({ envMode = 'production' }: { envMode?: 'production' | 'sandbox' }) {
  const { user } = useAuth();
  // Modificado a petición del administrador: En Escritorio Local, el acceso físico implica autorización.
  const canUseMasterSwitch = true;

  const {
    isTradingEnabled, setIsTradingEnabled,
    capital, setCapital,
    selectedMarkets, setSelectedMarkets,
    selectedStyles, setSelectedStyles,
    advancedMode, setAdvancedMode,
    advSettings, setAdvSettings
  } = useRisk();

  // Amputado: Desconectado del ModelManager para evitar colapso de RAM.
  const [hasManualModelChanges, setHasManualModelChanges] = useState(false);

  // 1. MASTER TRADING SWITCH
  const [showTradingModal, setShowTradingModal] = useState(false);

  // 2. CAPITAL CONFIGURATION
  const [isManualCapital, setIsManualCapital] = useState(false);
  const [manualCapitalInput, setManualCapitalInput] = useState(capital.toString());

  // 6. ADVANCED USER CONTROL
  const [showAdvancedModal, setShowAdvancedModal] = useState(false);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [notification, setNotification] = useState<{message: string, type: 'success' | 'error'} | null>(null);







  // HANDLERS
  const showNotification = (message: string, type: 'success' | 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleToggleTrading = () => {
    if (!canUseMasterSwitch) {
      showNotification('⛔ CONTRATO DE SUSCRIPCIÓN NO AUTORIZADO PARA AUTO-TRADING', 'error');
      return;
    }

    if (!isTradingEnabled) {
      // ⛔ BLOQUEO: Capital y Mercados son OBLIGATORIOS antes de encender MT5
      if (capital <= 0) {
        showNotification('⛔ DEBES CONFIGURAR TU CAPITAL PRIMERO', 'error');
        return;
      }
      if (selectedMarkets.length === 0) {
        showNotification('⛔ SELECCIONA AL MENOS 1 MERCADO PRIMERO', 'error');
        return;
      }
      if (selectedStyles.length === 0) {
        showNotification('⛔ SELECCIONA AL MENOS 1 ESTILO DE EJECUCIÓN', 'error');
        return;
      }
      setShowTradingModal(true);
    } else {
      setIsTradingEnabled(false);
      showNotification('SISTEMA DE TRADING MT5 APAGADO', 'error');
    }
  };

  const confirmTrading = () => {
    setIsTradingEnabled(true);
    setShowTradingModal(false);
    showNotification('✅ SISTEMA DE TRADING MT5 ENCENDIDO', 'success');
  };

  const handleToggleAdvanced = () => {
    if (!advancedMode) {
      setShowAdvancedModal(true);
    } else {
      setAdvancedMode(false);
    }
  };

  const confirmAdvanced = () => {
    setAdvancedMode(true);
    setShowAdvancedModal(false);
  };

  const toggleMarket = (m: string) => {
    setSelectedMarkets(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]);
  };

  const toggleStyle = (s: string) => {
    setSelectedStyles(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  };

  const handleManualCapitalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(manualCapitalInput);
    if (!isNaN(val) && val > 0) {
      setCapital(val);
      setIsManualCapital(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-10 relative">

      {/* DEMO MODE BANNER — Visible solo en sandbox */}
      {envMode === 'sandbox' && (
        <div className="flex items-center gap-4 bg-amber-500/10 border border-amber-500/40 rounded-xl p-4 backdrop-blur-md">
          <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0">
            <ShieldAlert className="text-amber-400" size={20} />
          </div>
          <div>
            <p className="text-amber-400 font-bold text-sm uppercase tracking-widest">Modo Demo — Solo Visual</p>
            <p className="text-amber-400/70 text-xs mt-0.5">
              Esta vista es una vitrina estática. Ningún control aquí modifica configuración real ni conecta con el backend.
              Para gestionar riesgo real, accede desde el entorno de Producción.
            </p>
          </div>
        </div>
      )}
      {/* NOTIFICATION TOAST */}
      {notification && (
        <div className={`fixed top-20 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-full font-bold text-sm shadow-2xl transition-all duration-300 ${
          notification.type === 'success' 
            ? 'bg-emerald-500 text-white shadow-emerald-500/50' 
            : 'bg-red-500 text-white shadow-red-500/50'
        }`}>
          {notification.message}
        </div>
      )}

      {hasManualModelChanges && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center justify-center gap-3 animate-pulse">
          <AlertTriangle className="text-red-400" size={20} />
          <span className="text-red-400 font-bold tracking-wide">
            MODELOS DE LIBRERIA - CAMBIADOS MANUALMENTE *ADVERTENCIA*
          </span>
        </div>
      )}

      {/* HEADER & MASTER SWITCH */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-black/40 border border-white/5 rounded-xl p-6 backdrop-blur-md shadow-xl">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="text-yellow-400" />
            Gestión de Riesgo Institucional
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Panel de control automatizado para preservación de capital y ejecución de CAPA 8.
          </p>
        </div>
        
        <div className="flex items-center gap-4 bg-black/60 p-2 rounded-xl border border-white/10">
          <div className="flex flex-col items-end mr-2">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Master Switch</span>
            <span className={`text-sm font-bold ${isTradingEnabled ? 'text-emerald-400' : 'text-slate-500'}`}>
              {isTradingEnabled ? 'EJECUCIÓN ACTIVA' : 'SOLO LECTURA'}
            </span>
          </div>
          <button 
            onClick={handleToggleTrading}
            className={`relative inline-flex h-10 w-20 items-center rounded-full transition-colors focus:outline-none ${!canUseMasterSwitch ? 'opacity-50 cursor-not-allowed group ' : ''}${isTradingEnabled ? 'bg-emerald-500' : 'bg-slate-700'}`}
            title={!canUseMasterSwitch ? 'Suscripción bloqueada para MT5' : 'Activar Trading MT5'}
          >
            <span className={`inline-block h-8 w-8 transform rounded-full bg-white transition-transform ${isTradingEnabled ? 'translate-x-11' : 'translate-x-1'}`} />
            <Power className={`absolute ${isTradingEnabled ? 'left-2 text-emerald-900' : 'right-2 text-slate-400'} w-5 h-5`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: CONTROLS */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* 2. CAPITAL CONFIGURATION */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <DollarSign size={16} className="text-emerald-400" />
                Capital Base (USD)
              </h2>
              <button 
                onClick={() => setIsManualCapital(!isManualCapital)}
                className="text-xs text-blue-400 hover:text-blue-300 underline"
              >
                {isManualCapital ? 'Usar Presets' : 'Entrada Manual'}
              </button>
            </div>

            {/* Capital: solo lectura — equity real del broker (sincronizado cada 30s) */}
            <div className="flex items-center justify-between bg-black/40 border border-emerald-500/20 rounded-xl px-5 py-4">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-widest mb-1">Equity Real del Broker</div>
                <div className="text-2xl font-bold text-emerald-400 font-mono">
                  ${capital > 0 ? capital.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '---'}
                </div>
                <div className="text-xs text-slate-600 mt-1">Actualizado automáticamente cada 30s desde MT5</div>
              </div>
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <DollarSign className="text-emerald-400" size={22} />
              </div>
            </div>
          </div>

          {/* 3. MARKET SELECTION */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <BarChart2 size={16} className="text-blue-400" />
              Mercados Activos
            </h2>
            
            <div className="flex flex-wrap gap-3 mb-3">
              {MARKETS.map(m => (
                <button
                  key={m}
                  onClick={() => toggleMarket(m)}
                  className={`px-4 py-2 rounded-lg font-bold text-sm transition-all border flex items-center gap-2
                    ${selectedMarkets.includes(m) 
                      ? 'bg-blue-500/20 text-blue-400 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' 
                      : 'bg-black/40 text-slate-500 border-white/5 hover:bg-white/5 hover:text-slate-300'}`}
                >
                  <div className={`w-2 h-2 rounded-full ${selectedMarkets.includes(m) ? 'bg-blue-400' : 'bg-slate-600'}`}></div>
                  {m}
                </button>
              ))}
            </div>

            {selectedMarkets.length > 2 && (
              <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 flex items-start gap-3 mt-4">
                <AlertTriangle className="text-yellow-400 shrink-0 mt-0.5" size={16} />
                <div>
                  <h4 className="text-sm font-bold text-yellow-400">Alta exposición detectada</h4>
                  <p className="text-xs text-yellow-500/80 mt-1">
                    Se recomienda máximo 1–2 mercados activos para evitar correlación y sobreexposición de la cuenta.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 4. TRADING STYLE FILTER */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Layers size={16} className="text-purple-400" />
              Estilos de Ejecución Permitidos
            </h2>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {STYLES.map(s => (
                <button
                  key={s}
                  onClick={() => toggleStyle(s)}
                  className={`py-2 rounded-lg font-bold text-xs transition-all border text-center
                    ${selectedStyles.includes(s) 
                      ? 'bg-purple-500/20 text-purple-400 border-purple-500/50 shadow-[0_0_10px_rgba(168,85,247,0.2)]' 
                      : 'bg-black/40 text-slate-500 border-white/5 hover:bg-white/5 hover:text-slate-300'}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* 6. ADVANCED USER CONTROL */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <Settings size={16} className="text-slate-400" />
                Control Avanzado de Riesgo
              </h2>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowLibraryModal(true)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-bold border border-blue-500/30 transition-colors"
                >
                  <BookOpen size={14} />
                  Guía Cuántica
                </button>
                <button 
                  onClick={handleToggleAdvanced}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${advancedMode ? 'bg-red-500' : 'bg-slate-700'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${advancedMode ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>

            {advancedMode ? (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex items-start gap-3 mb-4">
                  <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={16} />
                  <div>
                    <h4 className="text-sm font-bold text-red-400">Modo Manual Activado</h4>
                    <p className="text-xs text-red-400/80 mt-1">
                      Estás modificando parámetros optimizados automáticamente. Esto puede afectar negativamente la estabilidad del sistema.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Riesgo por Trade (%)</label>
                    <input 
                      type="number" step="0.1" min="0.1" max="10"
                      value={advSettings.riskPct}
                      onChange={(e) => setAdvSettings({...advSettings, riskPct: parseFloat(e.target.value) || 0})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white font-mono focus:border-red-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Max Trades Simultáneos</label>
                    <input 
                      type="number" min="1" max="20"
                      value={advSettings.maxTrades}
                      onChange={(e) => setAdvSettings({...advSettings, maxTrades: parseInt(e.target.value) || 1})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white font-mono focus:border-red-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Max Drawdown Permitido (%)</label>
                    <input 
                      type="number" step="1" min="1" max="50"
                      value={advSettings.maxDrawdown}
                      onChange={(e) => setAdvSettings({...advSettings, maxDrawdown: parseFloat(e.target.value) || 10})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white font-mono focus:border-red-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Multiplicador SL/TP</label>
                    <div className="flex gap-2">
                      <input 
                        type="number" step="0.1" min="0.5" max="3" placeholder="SL"
                        value={advSettings.slMultiplier}
                        onChange={(e) => setAdvSettings({...advSettings, slMultiplier: parseFloat(e.target.value) || 1})}
                        className="w-1/2 bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white font-mono focus:border-red-500 outline-none"
                      />
                      <input 
                        type="number" step="0.1" min="0.5" max="5" placeholder="TP"
                        value={advSettings.tpMultiplier}
                        onChange={(e) => setAdvSettings({...advSettings, tpMultiplier: parseFloat(e.target.value) || 1})}
                        className="w-1/2 bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white font-mono focus:border-red-500 outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-500 italic">
                El sistema está calculando y protegiendo automáticamente los parámetros de riesgo basados en el capital.
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: MONITOR & SUMMARY */}
        <div className="lg:col-span-5 space-y-6">
          


          {/* 8. PROTECTION SYSTEMS & 9. SUMMARY */}
          <div className="bg-white/[0.02] border border-white/10 rounded-xl p-5 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-blue-400" />
              Resumen de Ejecución
            </h2>
            
            <div className="space-y-4">

              
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
                <div>
                  <div className="text-xs text-slate-500 mb-1">Mercados</div>
                  <div className="text-sm font-bold text-white">
                    {selectedMarkets.length > 0 ? selectedMarkets.join(', ') : 'Ninguno'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">Estilos</div>
                  <div className="text-sm font-bold text-white">
                    {selectedStyles.length > 0 ? selectedStyles.join(', ') : 'Ninguno'}
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* MODALS */}
      {showTradingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-yellow-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="text-yellow-500" size={32} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Advertencia de Ejecución Real</h3>
              <p className="text-slate-300 text-sm mb-6 leading-relaxed">
                Activar trading automático permite la ejecución real de operaciones en MT5.
                <br/><br/>
                Para una gestión de riesgo adecuada, se recomienda operar máximo 1–2 mercados.
                Operar múltiples mercados aumenta la exposición, el drawdown y la correlación entre activos.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowTradingModal(false)}
                  className="flex-1 py-3 rounded-xl font-bold text-slate-300 bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={confirmTrading}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shadow-lg shadow-emerald-500/20"
                >
                  Entiendo, Activar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAdvancedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-red-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="text-red-500" size={32} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Modo Avanzado</h3>
              <p className="text-slate-300 text-sm mb-6 leading-relaxed">
                Estás a punto de modificar parámetros que el sistema optimiza automáticamente para proteger tu capital.
                <br/><br/>
                Una mala configuración manual puede llevar a una sobreexposición severa y pérdida de fondos.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowAdvancedModal(false)}
                  className="flex-1 py-3 rounded-xl font-bold text-slate-300 bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Mantener Auto
                </button>
                <button 
                  onClick={confirmAdvanced}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-500 transition-colors shadow-lg shadow-red-500/20"
                >
                  Activar Manual
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUANTUM LIBRARY MODAL */}
      {showLibraryModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-blue-500/30 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-8">
            <div className="p-6">
              <div className="flex justify-between items-center border-b border-white/10 pb-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center">
                    <BookOpen className="text-blue-500" size={20} />
                  </div>
                  <h3 className="text-xl font-bold text-white">Librería Cuántica & Manual de Operación</h3>
                </div>
                <button onClick={() => setShowLibraryModal(false)} className="text-slate-400 hover:text-white transition-colors">
                  <XCircle size={24} />
                </button>
              </div>
              
              <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                
                {/* ESTRATEGIAS */}
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-blue-400 uppercase tracking-widest">Perfiles Institucionales Recomendados</h4>
                  
                  <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                    <h5 className="font-bold text-amber-400 flex items-center gap-2 mb-2">₿ CRYPTO MOMENTUM (BTC/ETH)</h5>
                    <p className="text-xs text-slate-400 mb-3">Mercados de extrema volatilidad y cacería de stops. Requiere paracaídas amplio.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">SL (ATR)</span><span className="text-white">2.5 - 3.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">TP (RR)</span><span className="text-white">4.0 - 6.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Riesgo %</span><span className="text-white">0.5%</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Confianza</span><span className="text-white">0.68</span></div>
                    </div>
                  </div>

                  <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                    <h5 className="font-bold text-yellow-500 flex items-center gap-2 mb-2">🥇 ORO EXPLOSIVO (XAUUSD)</h5>
                    <p className="text-xs text-slate-400 mb-3">Activo refugio reactivo a noticias, con movimientos direccionales violentos.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">SL (ATR)</span><span className="text-white">2.0 - 2.5</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">TP (RR)</span><span className="text-white">3.0 - 4.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Riesgo %</span><span className="text-white">0.75%</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Confianza</span><span className="text-white">0.75</span></div>
                    </div>
                  </div>

                  <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                    <h5 className="font-bold text-blue-400 flex items-center gap-2 mb-2">💱 FOREX SESSION (EURUSD/GBPUSD)</h5>
                    <p className="text-xs text-slate-400 mb-3">Mercados regulados por sesiones con ruido controlado y reversión a la media.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">SL (ATR)</span><span className="text-white">1.5 - 2.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">TP (RR)</span><span className="text-white">2.0 - 3.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Riesgo %</span><span className="text-white">1.0%</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Confianza</span><span className="text-white">0.78</span></div>
                    </div>
                  </div>

                  <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                    <h5 className="font-bold text-purple-400 flex items-center gap-2 mb-2">📈 ÍNDICES MACRO (SP500)</h5>
                    <p className="text-xs text-slate-400 mb-3">Mercados de gran flujo institucional con tendencias sostenidas.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">SL (ATR)</span><span className="text-white">2.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">TP (RR)</span><span className="text-white">3.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Riesgo %</span><span className="text-white">1.0%</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Confianza</span><span className="text-white">0.75</span></div>
                    </div>
                  </div>

                  <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                    <h5 className="font-bold text-emerald-400 flex items-center gap-2 mb-2">🌐 GLOBAL MACRO (Universal Mixto)</h5>
                    <p className="text-xs text-slate-400 mb-3">Diseñado para portafolios dispares (Oro + BTC + Forex). El perfil más estable.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">SL (ATR)</span><span className="text-white">2.2</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">TP (RR)</span><span className="text-white">3.0</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Riesgo %</span><span className="text-white">0.5%</span></div>
                      <div className="bg-white/5 p-2 rounded"><span className="text-slate-500 block">Confianza</span><span className="text-white">0.72</span></div>
                    </div>
                  </div>
                </div>

                {/* ACLARACIONES VITALES */}
                <div className="space-y-4 pt-4 border-t border-white/10">
                  <h4 className="text-sm font-bold text-red-400 uppercase tracking-widest flex items-center gap-2">
                    <AlertCircle size={16} />
                    Aclaraciones Operativas Vitales
                  </h4>
                  
                  <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
                    <h5 className="font-bold text-white mb-1">1. Orden de las Cajas: SL y TP</h5>
                    <p className="text-sm text-slate-300 leading-relaxed mb-3">
                      En el panel, la <strong className="text-white">primera caja (Izquierda)</strong> es tu multiplicador ATR de Stop Loss (SL). La <strong className="text-white">segunda caja (Derecha)</strong> es tu multiplicador Risk/Reward de Take Profit (TP).
                    </p>
                    
                    <h5 className="font-bold text-white mb-1">2. La Ley del Lote Dinámico</h5>
                    <p className="text-sm text-slate-300 leading-relaxed mb-3">
                      Si usas un SL ancho (ej. 3.0 para Cripto), el motor reducirá automáticamente tu tamaño de lote. Esto significa que <strong className="text-emerald-400">no vas a perder más dinero</strong>, solo le darás más distancia al precio para moverse sin ser sacado por ruido.
                    </p>

                    <h5 className="font-bold text-white mb-1">3. Máx Trades vs Máx Señales</h5>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Tienen nombres similares pero no chocan:<br/>
                      <strong className="text-white">Máx Trades (Riesgo):</strong> Bloquea al broker para que no abra más posiciones reales de las que tu cuenta soporta, previniendo un Margin Call.<br/>
                      <strong className="text-white">Máx Señales (Configuración):</strong> Le dice al cerebro que deje de consumir RAM buscando nuevas oportunidades si ya encontró suficientes en la pantalla.
                    </p>
                  </div>
                </div>

              </div>

              <div className="mt-6 pt-4 border-t border-white/10">
                <button 
                  onClick={() => setShowLibraryModal(false)}
                  className="w-full py-3 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-lg shadow-blue-500/20"
                >
                  Entendido, Cerrar Guía
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
