import React, { useState, useEffect } from 'react';
import { Play, Square, Bell, User, ArrowLeft, Globe, ShieldCheck, ShieldAlert } from 'lucide-react';
import { ProfileDrawer } from '../features/profile/ProfileDrawer';
import { useSettings } from '../../hooks/useSettings';
import { useRisk } from '../../context/RiskContext';

import Image from 'next/image';

// Reflejo exacto del Backend
enum WatchdogState {
  WAITING_BOT = 0,
  VITAL_OK_WAITING_SWITCH = 1,
  WARMING_UP = 2,
  RUNNING_OK = 3,
  ERROR_DISCONNECTED = 4
}

const ConnectionMonitor = ({ language }: { language: string }) => {
  const [status, setStatus] = useState<WatchdogState>(WatchdogState.WAITING_BOT);
  const consecutiveFailsRef = React.useRef(0);
  
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/system-status', { signal: AbortSignal.timeout(4000) });
        const data = await res.json();
        if (data.status !== undefined) {
          consecutiveFailsRef.current = 0; // Éxito: resetear contador
          setStatus(data.status);
        }
      } catch (e) {
        consecutiveFailsRef.current += 1;
        // Solo declarar error después de 5 fallos consecutivos (~15s reales sin respuesta)
        // En producción esto nunca se dispara por recompilaciones pues no existen
        if (consecutiveFailsRef.current >= 5) {
          setStatus(WatchdogState.ERROR_DISCONNECTED);
        }
        // Menos de 5 fallos: mantener último estado visual conocido sin parpadear
      }
    };
    
    fetchStatus();
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  switch(status) {
    case WatchdogState.WAITING_BOT:
      return (
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-red-500/10 text-red-400 border border-red-500/30">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
          {language === 'es' ? 'Desconectado. Conecta Bot EA en el Broker' : 'Disconnected. Connect EA'}
        </div>
      );
    case WatchdogState.VITAL_OK_WAITING_SWITCH:
      return (
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-yellow-500/10 text-yellow-400 border border-yellow-500/30">
          <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse"></div>
          {language === 'es' ? 'Broker conectado. Elige mercado y enciende Master Switch' : 'Broker OK. Select market and turn ON'}
        </div>
      );
    case WatchdogState.WARMING_UP:
      return (
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30 overflow-hidden relative">
          <div className="absolute inset-0 bg-blue-500/20 animate-pulse"></div>
          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin z-10"></div>
          <span className="z-10">{language === 'es' ? 'Cargando y sincronizando historial (2600 velas)...' : 'Warming up history...'}</span>
        </div>
      );
    case WatchdogState.RUNNING_OK:
      return (
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shadow-emerald-500/10">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></div>
          {language === 'es' ? 'Inicio de sistema sin problemas / Sistema Activo' : 'System Running OK'}
        </div>
      );
    case WatchdogState.ERROR_DISCONNECTED:
      return (
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-red-600/20 text-red-500 border border-red-600 shadow-red-600/20">
          <div className="w-2 h-2 rounded-full bg-red-600 animate-ping"></div>
          {language === 'es' ? '⚠️ ERROR CRÍTICO / DESCONEXIÓN' : '⚠️ CRITICAL DISCONNECTION'}
        </div>
      );
    default: return null;
  }
};

interface TopbarProps {
  isSimulating: boolean;
  setIsSimulating: (val: boolean) => void;
  addLog: (msg: string) => void;
  config: { pair: string, timeframe: string, horizon: string };
  setConfig: React.Dispatch<React.SetStateAction<{ pair: string, timeframe: string, horizon: string }>>;
  onProfileClick: () => void;
  envMode?: 'production' | 'sandbox';
  onExit?: () => void;
  language?: 'es' | 'en';
  setLanguage?: (lang: 'es' | 'en') => void;
}

export function Topbar({ isSimulating, setIsSimulating, addLog, config, setConfig, onProfileClick, envMode = 'sandbox', onExit, language = 'es', setLanguage }: TopbarProps) {
  const { settings } = useSettings();
  const { isTradingEnabled, selectedMarkets, selectedStyles, capital } = useRisk();

  const isConfigured = selectedMarkets.length > 0 && selectedStyles.length > 0 && capital > 0;

  const getStatusText = () => {
    if (!isConfigured && isTradingEnabled) return language === 'es' ? 'BLOQUEO: REQUIERE RIESGO' : 'BLOCK: RISK REQUIRED';
    if (isTradingEnabled) return language === 'es' ? 'SISTEMA MT5 ENCENDIDO' : 'MT5 SYSTEM ON';
    return language === 'es' ? 'SEÑALES ENCENDIDAS' : 'SIGNALS ON';
  };

  return (
    <header className="h-16 bg-black/20 border-b border-white/5 backdrop-blur-md flex items-center justify-between px-4 lg:px-6 z-10 sticky top-0">
      <div className="flex items-center gap-2 lg:gap-4 overflow-x-auto custom-scrollbar pb-1 lg:pb-0">
        {onExit && (
          <button 
            onClick={onExit} 
            className="shrink-0 p-2 bg-white/5 border border-white/10 rounded-full text-slate-400 hover:text-white transition-colors hover:bg-white/10"
            title={language === 'es' ? "Volver al Inicio" : "Back to Home"}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        {envMode === 'sandbox' ? (
          <div className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border
            ${!isConfigured && isTradingEnabled
              ? 'bg-red-500/10 text-red-400 border-red-500/30'
              : isTradingEnabled 
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                : isConfigured 
                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                  : 'bg-slate-500/10 text-slate-400 border-slate-500/30'
            }`}
          >
            {!isConfigured && isTradingEnabled ? <ShieldAlert size={16} /> : isTradingEnabled ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
            {getStatusText()}
          </div>
        ) : (
          <ConnectionMonitor language={language || 'es'} />
        )}
      </div>

      <div className="flex items-center gap-4">
        {setLanguage && (
          <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1">
            <button 
              onClick={() => setLanguage('es')}
              className={`px-2 py-1 text-xs font-bold rounded-md transition-colors ${language === 'es' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}
            >
              ES
            </button>
            <button 
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 text-xs font-bold rounded-md transition-colors ${language === 'en' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}
            >
              EN
            </button>
          </div>
        )}

        <button className="relative p-2 text-slate-400 hover:text-white transition-colors bg-white/5 rounded-full border border-white/5">
          <Bell size={20} />
          <span className="absolute top-0 right-0 h-2.5 w-2.5 bg-red-500 rounded-full border-2 border-black"></span>
        </button>
        <button 
          onClick={onProfileClick}
          className="h-9 w-9 rounded-full bg-gradient-to-tr from-indigo-500 to-blue-500 border border-white/20 p-0.5 flex items-center justify-center shadow-[0_0_15px_rgba(168,85,247,0.4)] hover:scale-110 transition-transform active:scale-95"
        >
          <div className="h-full w-full rounded-full bg-slate-900 overflow-hidden flex items-center justify-center relative">
            {settings?.userProfile?.avatar ? (
              <Image 
                src={settings.userProfile.avatar} 
                alt="Profile" 
                fill
                className="object-cover" 
                referrerPolicy="no-referrer"
              />
            ) : (
              <User size={16} className="text-white" />
            )}
          </div>
        </button>
      </div>
    </header>
  );
}
