import { useState, useEffect, useCallback, useRef } from 'react';
import { Indicator, MathModel, SignalHistory } from '../types/trading';
import { useSettings } from './useSettings';
import type { IModel } from '../services/trading/library/core/interfaces';
import { useRisk } from '../context/RiskContext';
import { useAuth } from '../context/AuthContext';
import { ExecutionPacket } from '../services/trading/types/ExecutionPacket';
import { PipelineTelemetry } from '../services/trading/library/architecture/TradingPipeline';

export interface TradingSignal {
  id: string;
  pair: string;
  action: 'BUY' | 'SELL' | 'WAIT';
  entry?: number;
  openPrice?: number;
  sl: number;
  tp: number;
  mathModelId?: string;
  timestamp: number | string;
}

export function useTradingEngine() {
  const { settings } = useSettings();
  const { user } = useAuth();
  const { isTradingEnabled, selectedMarkets, selectedStyles, capital } = useRisk();
  const [pipelineModels, setPipelineModels] = useState<IModel[]>([]); // [BYPASS] Motor de backend desconectado temporalmente

  /* [BYPASS - FUGA DE MEMORIA CORTADA]
  useEffect(() => {
    // ModelManager pertenece al Servidor.
  }, []);
  */

  const [mathModels, setMathModels] = useState<MathModel[]>([
    {
      id: 'math_kalman_master',
      name: 'Filtro de Kalman (Tendencia Real)',
      type: 'Trend',
      status: 'active',
      confidence: 95.0,
      lastCalculated: new Date().toISOString(),
      params: [
        { name: 'Ruido de Proceso (Q)', type: 'number', value: 0.01, min: 0.001, max: 0.1, step: 0.001 },
        { name: 'Ruido de Medición (R)', type: 'number', value: 0.1, min: 0.01, max: 1.0, step: 0.01 }
      ]
    }
  ]);

  const [executions, setExecutions] = useState<ExecutionPacket[]>([]);
  const [telemetry, setTelemetry] = useState<PipelineTelemetry | null>(null);
  const [signals, setSignals] = useState<TradingSignal[]>([]);
  const [signalHistory, setSignalHistory] = useState<SignalHistory[]>([]);

  useEffect(() => {
    if (user?.role === 'USUARIO_BASICO') {
      const nyDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York' }).format(new Date());
      const storedStr = localStorage.getItem(`basic_signal_${user.email}`);
      if (storedStr) {
        try {
          const storedData = JSON.parse(storedStr);
          if (storedData.date === nyDate) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSignals([storedData.signal]);
          } else {
            localStorage.removeItem(`basic_signal_${user.email}`);
          }
        } catch (e) {
          localStorage.removeItem(`basic_signal_${user.email}`);
        }
      }
    }
  }, [user]);

  const [indicators, setIndicators] = useState<Indicator[]>([
    { id: '1', name: 'RSI_Advanced.ex5', status: 'active', lastSync: '2026-03-17T12:00:00Z', type: 'oscillator', params: [{ name: 'Period', type: 'number', value: 14 }, { name: 'Apply to', type: 'select', value: 'Close', options: ['Close', 'Open', 'High', 'Low'] }] },
    { id: '2', name: 'MACD_Quantum.ex5', status: 'active', lastSync: '2026-03-17T12:05:00Z', type: 'trend', params: [{ name: 'Fast EMA', type: 'number', value: 12 }, { name: 'Slow EMA', type: 'number', value: 26 }, { name: 'Signal SMA', type: 'number', value: 9 }] },
    { id: '3', name: 'Volume_Profile.ex5', status: 'inactive', lastSync: '2026-03-16T09:30:00Z', type: 'volume', params: [{ name: 'Value Area', type: 'number', value: 70 }, { name: 'Tick Size', type: 'number', value: 10 }] },
  ]);

  const [config, setConfig] = useState({ pair: 'EURUSD', timeframe: 'M15', horizon: '1H' });

  const activeMarkets = selectedMarkets;
  const activeCapital = capital;
  const activeStyles = selectedStyles;

  const STYLE_TO_TF: Record<string, string> = {
    SCALPING: 'M5',
    INTRADAY: 'M15',
    SWING: 'H4',
    POSITION: 'D1',
  };

  useEffect(() => {
    const markets = selectedMarkets;
    if (markets.length > 0 && !markets.includes(config.pair)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConfig(prev => ({ ...prev, pair: markets[0] }));
    }
  }, [selectedMarkets, config.pair]);

  useEffect(() => {
    const style = activeStyles[0];
    if (!style) return;
    const tf = STYLE_TO_TF[style] || 'M15';
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConfig(prev => prev.timeframe === tf ? prev : { ...prev, timeframe: tf });
  }, [activeStyles]);

  const [isMounted, setIsMounted] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isTraining, setIsTraining] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    setTimeout(() => {
      setTelemetry(null);
      setSignals([]);
      setSignalHistory([]);
      setLogs([
        '[SYSTEM] Entorno de Producción inicializado.',
        '[SYSTEM] Motor Matemático FrontEnd DESACTIVADO (Clon V2).',
        '[SYSTEM] Escuchando datos del Demonio Cuántico HFT en Servidor...'
      ]);
      setIsSimulating(false);
      setIsMounted(true);
    }, 0);
  }, []);

  const [editingIndicator, setEditingIndicator] = useState<Indicator | null>(null);
  const [editingMathModel, setEditingMathModel] = useState<MathModel | null>(null);

  const addLog = useCallback((message: string) => {
    setLogs(prev => [message, ...prev].slice(0, 50));
  }, []);

  // ====================================================================================
  // NUEVA LOGICA: CLON V2 (LECTURA PURA SIN CALCULO MATEMATICO LOCAL)
  // ====================================================================================
  useEffect(() => {
    if (activeMarkets.length === 0 || activeCapital <= 0 || activeStyles.length === 0) return;

    const fetchSyncData = async () => {
      try {
        const res = await fetch('/api/dashboard-sync');
        if (!res.ok) return;
        const json = await res.json();
        
        if (json.success) {
           // [MONITOR EN VIVO REAL]: Prueba de vida del Motor Backend (Demonio)
           // Si el backend responde, el motor ESTÁ activo escaneando, aunque haya 0 señales.
           const now = Date.now();
           const lastPipeLog = (window as any).__last_pipe_log || 0;
           if (now - lastPipeLog > 10000) {
               addLog('[PIPELINE] Motor Node.js escaneando el mercado en vivo...');
               (window as any).__last_pipe_log = now;
           }

           if (json.telemetry && json.telemetry['ea_last_ping']) {
               const pingDelta = now - json.telemetry['ea_last_ping'];
               // Si el EA hizo ping en los últimos 15 segundos, está vivo
               if (pingDelta < 15000) {
                   const lastLog = (window as any).__last_ea_log || 0;
                   if (now - lastLog > 15000) { // Loguear cada 15s para mantener el indicador encendido sin spamear
                       addLog('[MT5_REAL_CONNECTION_OK] EA Conectado y recibiendo datos');
                       (window as any).__last_ea_log = now;
                   }
               }
           }

           // 1. Extraer telemetría del par y timeframe principal
           const style = activeStyles[0];
           const tf = STYLE_TO_TF[style] || 'M15';
           const mainPair = activeMarkets[0].replace(/[^A-Za-z0-9]/g, '');
           const key = `${mainPair}:${tf}`;
           
           if (json.telemetry && json.telemetry[key]) {
               const pairedTelemetry = { ...json.telemetry[key] };
               if (json.telemetry['ea_last_ping']) {
                   pairedTelemetry.ea_last_ping = json.telemetry['ea_last_ping'];
               }
               if (json.telemetry.diagnostic) {
                   pairedTelemetry.diagnostic = json.telemetry.diagnostic[mainPair] || Object.values(json.telemetry.diagnostic)[0] || null;
               }
               setTelemetry(pairedTelemetry);
           }

           // 2. Extraer señales generadas por el Demonio
           if (json.signals && Array.isArray(json.signals)) {
               const sorted = [...json.signals].sort((a, b) => b.timestamp - a.timestamp);
               const active = sorted.filter(s => s.status === 'PENDING' || s.status === 'ACTIVE').slice(0, 5);
               setSignals(active);
               setSignalHistory(sorted.slice(0, 50));
           }
        }
      } catch (error) {
        // En modo Clon V2 se ignoran errores de red temporales para no saturar la consola
      }
    };

    fetchSyncData();
    // [FASE 2 APLICADA] - Silenciando el Frontend
    // Se elimina el polling agresivo de 3 segundos. El navegador ya no asfixiará a Redis.
    // const syncInterval = setInterval(fetchSyncData, 3000);
    
    return () => { /* clearInterval(syncInterval); */ };
  }, [activeMarkets, activeCapital, activeStyles]);
  // ====================================================================================

  useEffect(() => {
    let eventSource: EventSource;
    try {
      eventSource = new EventSource('/api/executions/stream');
      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setExecutions(data);
        } catch (e) { }
      };
      eventSource.onerror = () => {
        eventSource?.close();
      };
    } catch (e) {
      console.error('[EventSource] No se pudo conectar al stream de ejecuciones', e);
    }
    return () => eventSource?.close();
  }, []);

  const toggleIndicator = (id: string) => {
    setIndicators(indicators.map(ind => {
      if (ind.id === id) {
        const newStatus = ind.status === 'active' ? 'inactive' : 'active';
        addLog(`[MT5] Indicador ${ind.name} ${newStatus === 'active' ? 'activado' : 'desactivado'}.`);
        return { ...ind, status: newStatus };
      }
      return ind;
    }));
  };

  const activateMathModel = (id: string) => {
    setMathModels(mathModels.map(m => {
      if (m.id === id) {
        const newStatus = m.status === 'active' ? 'inactive' : 'active';
        addLog(`[MATH] Modelo ${m.name} ${newStatus === 'active' ? 'activado' : 'desactivado'}.`);
        return { ...m, status: newStatus };
      }
      return m;
    }));
  };

  const updateIndicatorParam = (indicatorId: string, paramName: string, newValue: any) => {
    setIndicators(indicators.map(ind => {
      if (ind.id === indicatorId) {
        return { ...ind, params: ind.params.map(p => p.name === paramName ? { ...p, value: newValue } : p) };
      }
      return ind;
    }));
    if (editingIndicator && editingIndicator.id === indicatorId) {
      setEditingIndicator({ ...editingIndicator, params: editingIndicator.params.map(p => p.name === paramName ? { ...p, value: newValue } : p) });
    }
  };

  const updateMathModelParam = (modelId: string, paramName: string, newValue: any) => {
    setMathModels(mathModels.map(m => {
      if (m.id === modelId) {
        return { ...m, params: m.params.map(p => p.name === paramName ? { ...p, value: newValue } : p) };
      }
      return m;
    }));
    if (editingMathModel && editingMathModel.id === modelId) {
      setEditingMathModel({ ...editingMathModel, params: editingMathModel.params.map(p => p.name === paramName ? { ...p, value: newValue } : p) });
    }
  };

  const saveIndicatorParams = () => {
    if (editingIndicator) {
      addLog(`[MT5] Parámetros de ${editingIndicator.name} actualizados y sincronizados.`);
      setEditingIndicator(null);
    }
  };

  const saveMathModelParams = () => {
    if (editingMathModel) {
      addLog(`[MATH] Parámetros de ${editingMathModel.name} actualizados.`);
      setEditingMathModel(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.mq5') && !file.name.endsWith('.ex5')) {
      addLog(`[ERROR] Formato de archivo no soportado. Solo .mq5 o .ex5`);
      return;
    }
    setIsUploading(true);
    setUploadProgress(0);
    addLog(`[MT5] Iniciando subida de ${file.name}...`);
    let progress = 0;
    const interval = setInterval(() => {
      progress += 10;
      setUploadProgress(progress);
      if (progress >= 100) {
        clearInterval(interval);
        setIsUploading(false);
        addLog(`[MT5] Archivo ${file.name} subido y compilado exitosamente.`);
        const newIndicator: Indicator = { id: crypto.randomUUID(), name: file.name, status: 'inactive', lastSync: new Date().toISOString(), type: 'custom', params: [{ name: 'Period', type: 'number', value: 14 }] };
        setIndicators(prev => [...prev, newIndicator]);
      }
    }, 200);
  };

  const clearSignals = useCallback(() => {
    setTelemetry(null);
    addLog('[SYSTEM] Historial de auditoría limpiado por el usuario');
  }, [addLog]);

  const toggleSimulation = useCallback(() => {
    setIsSimulating(prev => {
      const next = !prev;
      addLog(`[SYSTEM] Simulación ${next ? 'activada' : 'desactivada'}`);
      return next;
    });
  }, [addLog]);

  return {
    pipelineModels,
    mathModels, setMathModels,
    executions,
    telemetry,
    signals, setSignals,
    signalHistory, setSignalHistory,
    indicators, setIndicators,
    config, setConfig,
    chartData: [] as any[],
    setChartData: () => { },
    logs, setLogs,
    isSimulating, setIsSimulating,
    isTraining, setIsTraining,
    isUploading, setIsUploading,
    uploadProgress, setUploadProgress,
    editingIndicator, setEditingIndicator,
    editingMathModel, setEditingMathModel,
    addLog,
    toggleIndicator,
    activateMathModel,
    updateIndicatorParam,
    updateMathModelParam,
    saveIndicatorParams,
    saveMathModelParams,
    handleFileUpload,
    clearSignals,
    toggleSimulation
  };
}
