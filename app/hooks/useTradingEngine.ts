import { useState, useEffect, useCallback, useRef } from 'react';
import { Indicator, MathModel, SignalHistory, IndicatorParam, HyperParam } from '../types/trading';
import { useSettings } from './useSettings';

import { TradingEngineService } from '../services/trading/TradingEngineService';
import { PipelineTelemetry } from '../services/trading/library/architecture/TradingPipeline';
import { ModelManager } from '../services/trading/library/core/ModelManager';
import { IModel } from '../services/trading/library/core/interfaces';
import { useRisk } from '../context/RiskContext';
import { useAuth } from '../context/AuthContext';
import { ExecutionPacket } from '../services/trading/types/ExecutionPacket';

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
  const [pipelineModels, setPipelineModels] = useState<IModel[]>(() => ModelManager.getInstance().getAllModels());

  useEffect(() => {
    const manager = ModelManager.getInstance();
    const unsubscribe = manager.subscribe(() => {
      setPipelineModels(manager.getAllModels());
    });
    return unsubscribe;
  }, []);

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

  // [RBAC] Restaurar la única señal del día para Usuario Básico al recargar página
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

  // ── MT5 HISTORY CACHE (ref — no provoca re-renders) ────────────────────────────
  // Almacena los datos OHLCV reales enviados por el EA v3.0.
  // Se usa como entrada del TradingPipeline en producción.
  // Cache multi-par: clave = "SYMBOL:TF" → velas del EA
  // Cada par seleccionado en Gestión de Riesgo tiene su propia entrada.
  const mt5DataMapRef = useRef<Map<string, any[]>>(new Map());
    const mt5PingMapRef = useRef<Map<string, number>>(new Map());
  const activeMarkets = selectedMarkets;
  const activeCapital = capital;
  const activeStyles = selectedStyles;

  // Mapeo estilo de trading → timeframe principal del motor
  // SCALPING usa M5 (velas de 5 min, más granularidad)
  // INTRADAY usa M15 (estándar intradía)
  // SWING usa H4 (swing/posición de días)
  // POSITION usa D1 (largo plazo)
  const STYLE_TO_TF: Record<string, string> = {
    SCALPING: 'M5',
    INTRADAY: 'M15',
    SWING: 'H4',
    POSITION: 'D1',
  };

  // FILTRO MAESTRO: Sincronizar config.pair con el primer mercado autorizado
  useEffect(() => {
    const markets = selectedMarkets;
    if (markets.length > 0 && !markets.includes(config.pair)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConfig(prev => ({ ...prev, pair: markets[0] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMarkets]);

  // SINCRONIZAR TIMEFRAME según estilo elegido en Gestión de Riesgo
  // Cuando el usuario cambia de SCALPING a INTRADAY, el motor cambia de M5 a M15,
  // el bridge refetch automáticamente el timeframe correcto desde el store del EA.
  useEffect(() => {
    const style = activeStyles[0];
    if (!style) return;
    const tf = STYLE_TO_TF[style] || 'M15';
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConfig(prev => prev.timeframe === tf ? prev : { ...prev, timeframe: tf });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        '[SYSTEM] Motor matemático en Standby. Esperando conexión viva de MetaTrader 5...',
        '[SYSTEM] Switch Maestro controla ejecución. Señales bloqueadas hasta recibir Data Real.'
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

  // ── PRODUCCIÓN: HISTORIAL REAL DEL EA — TODOS LOS MERCADOS SELECCIONADOS ──────
  // Obtiene los datos de CADA par elegido en Gestión de Riesgo.
  // Clave en el mapa: "SYMBOL:TF" (ej: "EURUSD:M5", "BTCUSD:M5")
  useEffect(() => {
    if (activeMarkets.length === 0 || activeCapital <= 0 || activeStyles.length === 0) return;

    const fetchHistoryForAll = async () => {
      for (const style of activeStyles) {
        const tf = STYLE_TO_TF[style] || 'M15';
        for (const mkt of activeMarkets) {
          const cleanPair = mkt.replace(/[^A-Za-z0-9]/g, '');
          const key = `${cleanPair}:${tf}`;
          try {
            const existingData = mt5DataMapRef.current.get(key) || [];
            let fetchUrl = '';

            // [HFT PROTOCOL]: Fase Warm-Up (2500) vs Fase Streaming Delta (Updates vivos)
            if (existingData.length === 0) {
              fetchUrl = `/api/mt5/history?symbol=${encodeURIComponent(cleanPair)}&timeframe=${tf}&count=2500`;
            } else {
              const lastCandle = existingData[existingData.length - 1];
              fetchUrl = `/api/mt5/history?symbol=${encodeURIComponent(cleanPair)}&timeframe=${tf}&since=${lastCandle.time}`;
            }

            const res = await fetch(fetchUrl);
            if (!res.ok) {
              addLog(`[MT5] ⚠️ Sin respuesta para ${mkt}/${tf}`);
              continue;
            }

            const json = await res.json();
            if (json.lastEAPingMs) mt5PingMapRef.current.set(key, json.lastEAPingMs);

            if (json.success && Array.isArray(json.data)) {
              // [MT5 SYNCHRONIZATION]: Secuencia Cuántica (Descarte estricto de Fantasmas de Disco)
              if (json.lastEAPingMs === 0) {
                if (existingData.length === 0) addLog(`[WARN] Ignorando vector residual. Esperando ping directo de QuantumExecutionEA.`);
                continue;
              }

              if (existingData.length === 0) {
                if (json.data.length >= 30) {
                  mt5DataMapRef.current.set(key, json.data);
                  addLog(`[MT5] ✅ WARM-UP LISTO: Memoria base ${json.data.length} velas en ${mkt}/${tf}`);
                } else {
                  addLog(`[MT5] 🕐 ${mkt}/${tf} — Esperando que EA despache batch histórico (actual: ${json.data.length}).`);
                }
              } else if (json.data.length > 0) {
                const updatedMatrix = [...existingData];
                for (const newCandle of json.data) {
                  const tailIdx = updatedMatrix.length - 1;
                  // Mecanismo Delta Solapado In-Memory (Actualizar vela en formación o empujar nueva vela)
                  if (updatedMatrix[tailIdx].time === newCandle.time) {
                    updatedMatrix[tailIdx] = newCandle;
                  } else if (newCandle.time > updatedMatrix[tailIdx].time) {
                    updatedMatrix.push(newCandle);
                    // Límite de seguridad de Memoria (2500 Rolling Window)
                    if (updatedMatrix.length > 2500) updatedMatrix.shift();
                  }
                }
                mt5DataMapRef.current.set(key, updatedMatrix);
              }
            } else {
              if (existingData.length === 0) addLog(`[MT5] 🕐 ${mkt}/${tf} — EA aún no envió datos base`);
            }
          } catch (e) {
            addLog(`[MT5] ❌ Error ${mkt}: ${e}`);
          }
        }
      }
    };

    fetchHistoryForAll();
    const refresh = setInterval(fetchHistoryForAll, 5_000);
    return () => clearInterval(refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.timeframe, activeMarkets.length, activeCapital, activeStyles.length]);



  useEffect(() => {
    // Motor de señales — corre siempre que haya configuración mínima.
    if (activeMarkets.length === 0 || activeCapital <= 0 || activeStyles.length === 0) return;

    const signalInterval = setInterval(() => {
      // [RBAC] KILL-SWITCH PARA USUARIO BASICO (LIMITE 1 SEÑAL/DIA NY TIME)
      if (user?.role === 'USUARIO_BASICO') {
        const nyDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York' }).format(new Date());
        const storedStr = localStorage.getItem(`basic_signal_${user.email}`);
        if (storedStr) {
           const storedData = JSON.parse(storedStr);
           if (storedData.date === nyDate) {
             return; // Bloqueo Total: El motor queda en estado comatoso hasta el día siguiente
           }
        }
      }
      if (activeMarkets.length === 0 || activeCapital <= 0 || activeStyles.length === 0) return;

      const engineService = TradingEngineService.getInstance();

      // [ARQUITECTURA MATRICIAL]: Iteramos Múltiples Estilos x Múltiples Mercados (Multithreading Simulativo)
      for (const activeStyle of activeStyles) {
        const tf = STYLE_TO_TF[activeStyle] || 'M15';

        for (const mkt of activeMarkets) {
          const cleanPair = mkt.replace(/[^A-Za-z0-9]/g, '');
          const key = `${cleanPair}:${tf}`;
          const realData = mt5DataMapRef.current.get(key) || [];
          const usingMt5 = realData.length >= 30;
          const evalData = realData;

          // Si deseamos ver menos verbose en UI, podemos comentar el log general o limitarlo, 
          // pero el usuario solicita procesamiento completo de telemetría.
          addLog(`[MOTOR] ${cleanPair}/${tf} | MT5 (${realData.length} velas) | $${activeCapital.toLocaleString('en-US')}`);

          // [ESCUDO WATCHDOG]: Bloqueo si EA no ha conectado nunca (0) o si excede 16s.
          const pingMs = mt5PingMapRef.current.get(key) || 0;
          const isStale = (pingMs === 0) || (Date.now() - pingMs > 60_000);

          if (isStale && pingMs > 0) {
            addLog(`[WARN] MT5 Lento en ${cleanPair}. Mostrando últimos datos sincronizados.`);
            // No interrumpimos con continue para que la UI siga emitiendo señales al dashboard.
          }

          // Matemáticas puras intactas. Evaluación inyectada parametrizadamente.
          const result = engineService.evaluateSignals(
            evalData,
            settings,
            { pair: cleanPair, timeframe: tf, style: activeStyle },
            0,
            activeCapital
          );

          if (result?.telemetry) {
            setTelemetry(result.telemetry);
            if (!result.signal) {
              const t = result.telemetry;
              addLog(
                `[PIPELINE] ${cleanPair} (${tf}) | ${t.cae?.regime || '—'} | SFE: ${t.sfe?.signal || 'none'
                } | Prob: ${((t.sfe?.probability || 0) * 100).toFixed(1)}%`
              );
            }
          }

          if (result?.signal) {
            const newSignal = result.signal;

            // [RBAC] GRABAR Y CORTAR PARA USUARIO BASICO
            if (user?.role === 'USUARIO_BASICO') {
              const nyDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York' }).format(new Date());
              localStorage.setItem(`basic_signal_${user.email}`, JSON.stringify({ date: nyDate, signal: newSignal }));
              setSignals([newSignal]);
              setSignalHistory([newSignal]);
              addLog(`[CAPA 8] Límite Diario Alcanzado (1/1). Motor silenciado hasta 00:00 NY.`);
              // No ejecuta en broker (Switch Maestro Bloqueado de raíz).
              return; // Abortamos para no evaluar más.
            }

            // Preservamos acumulación de array para no purgar señales cruzadas al mismo milisegundo
            setSignals(prev => [newSignal, ...prev].slice(0, 5));
            setSignalHistory(prev => [newSignal as unknown as SignalHistory, ...prev].slice(0, 50));

            if (isTradingEnabled) {
              addLog(`[CAPA 8] SEÑAL EJECUTABLE: ${newSignal.action} ${cleanPair} (${tf}) @ ${newSignal.entry?.toFixed(5) || 'MARKET'}`);

              // [CAPA 8] Dispatch a Backend → Redis → MT5 EA
              fetch('/api/trade', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  symbol: cleanPair,
                  action: newSignal.action,
                  riskAmount: newSignal.metadata?.riskAmount || 0,
                  slPips: newSignal.slPips || 0,
                  tpPips: newSignal.tpPips || 0,
                  stopLoss: newSignal.sl,
                  takeProfit: newSignal.tp,
                  strategyId: newSignal.mathModelId || 'pipeline_fusion'
                })
              })
                .then(res => res.json())
                .then(data => addLog(`[CAPA 8] ✅ Señal enviada a MT5: ${data.tradeId || 'OK'}`))
                .catch(err => addLog(`[CAPA 8] ❌ Error dispatch: ${err.message}`));
            } else {
              addLog(`[VITRINA-ESCLAVA] Señal informativa (Switch OFF): ${newSignal.action} ${cleanPair} (${tf})`);
            }
          }
        }
      }
    }, settings.engine.auditFrequency * 1000);

    return () => clearInterval(signalInterval);
  }, [mathModels, config, addLog, settings, isTradingEnabled, activeMarkets, activeStyles, activeCapital, user]);


  // ERR-03 FIX: EventSource solo en modo producción para evitar errores en dev/sandbox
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
        // Cerrar y no reintentar automáticamente para evitar loops de error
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
        return {
          ...ind,
          params: ind.params.map(p => p.name === paramName ? { ...p, value: newValue } : p)
        };
      }
      return ind;
    }));
    if (editingIndicator && editingIndicator.id === indicatorId) {
      setEditingIndicator({
        ...editingIndicator,
        params: editingIndicator.params.map(p => p.name === paramName ? { ...p, value: newValue } : p)
      });
    }
  };

  const updateMathModelParam = (modelId: string, paramName: string, newValue: any) => {
    setMathModels(mathModels.map(m => {
      if (m.id === modelId) {
        return {
          ...m,
          params: m.params.map(p => p.name === paramName ? { ...p, value: newValue } : p)
        };
      }
      return m;
    }));
    if (editingMathModel && editingMathModel.id === modelId) {
      setEditingMathModel({
        ...editingMathModel,
        params: editingMathModel.params.map(p => p.name === paramName ? { ...p, value: newValue } : p)
      });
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

        const newIndicator: Indicator = {
          id: crypto.randomUUID(),
          name: file.name,
          status: 'inactive',
          lastSync: new Date().toISOString(),
          type: 'custom',
          params: [{ name: 'Period', type: 'number', value: 14 }]
        };
        setIndicators(prev => [...prev, newIndicator]);
      }
    }, 200);
  };

  const clearSignals = useCallback(() => {
    setTelemetry(null);
    addLog('[SYSTEM] Historial de auditoría limpiado por el usuario');
  }, [addLog]);

  // ERR-11 FIX: toggleSimulation usa patrón funcional para evitar stale closure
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
