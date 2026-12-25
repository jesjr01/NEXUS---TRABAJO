'use client';
import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../hooks/useSettings';
import {
  FileJson,
  CheckCircle2,
  Lock,
  RefreshCcw,
  AlertTriangle,
  Upload,
  Play,
  Activity,
  AlertCircle,
  BookOpen,
  X,
  Trash2,
  Shield,
  Layers,
  Sparkles,
  Info
} from 'lucide-react';

interface SettingsManagerProps {
  clearSignals?: () => void;
}

export function SettingsManager({ clearSignals }: SettingsManagerProps) {
  const { settings } = useSettings();

  // ══════════════════════════════════════════════════════════
  // 🔬 ESTADO: INYECCIÓN MANUAL DE TICKS (CALIBRACIÓN CAPA 0)
  // ══════════════════════════════════════════════════════════
  const [fileOp, setFileOp] = useState<{ name: string; candles: any[]; count: number } | null>(null);
  const [fileMenor, setFileMenor] = useState<{ name: string; candles: any[]; count: number } | null>(null);
  const [fileMayor, setFileMayor] = useState<{ name: string; candles: any[]; count: number } | null>(null);
  const [isMT5Connected, setIsMT5Connected] = useState<boolean>(false);
  const [checkingMT5, setCheckingMT5] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [isExecutingSequential, setIsExecutingSequential] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [activeGuideTab, setActiveGuideTab] = useState<'intro' | 'modo1' | 'modo2' | 'pasos'>('intro');

  const [replayResult, setReplayResult] = useState<{
    success: boolean;
    message: string;
    tickId?: string;
    signal?: any;
    telemetry?: any;
    error?: string;
  } | null>(null);

  const [sequentialResult, setSequentialResult] = useState<{
    success: boolean;
    message: string;
    processedCandles?: number;
    newSnapshotsRecorded?: number;
    totalSnapshotsInBlackbox?: number;
    trainingReport?: any;
    modelStatus?: string;
    availableDates?: string[];
  } | null>(null);

  const checkMT5Status = async () => {
    try {
      setCheckingMT5(true);
      const res = await fetch('/api/status');
      if (res.ok) {
        const data = await res.json();
        const eaLastPing = data.telemetry?.eaLastPing || 0;
        const connected = (Date.now() - eaLastPing) < 15000;
        setIsMT5Connected(connected);
      }
    } catch {
      // Ignorar fallo de sondeo
    } finally {
      setCheckingMT5(false);
    }
  };

  useEffect(() => {
    checkMT5Status();
    const interval = setInterval(checkMT5Status, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'operacion' | 'menor' | 'mayor'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const json = JSON.parse(text);
        const candles = Array.isArray(json) ? json : (json.trace || json.candles || []);

        const minRequired = target === 'menor' ? 100 : 30;
        if (!Array.isArray(candles) || candles.length < minRequired) {
          alert(`El archivo para ${target.toUpperCase()} no contiene suficientes velas (mínimo ${minRequired} requeridas). Encontradas: ${candles?.length || 0}`);
          return;
        }

        const payload = {
          name: file.name,
          candles,
          count: candles.length
        };

        if (target === 'operacion') setFileOp(payload);
        if (target === 'menor') setFileMenor(payload);
        if (target === 'mayor') setFileMayor(payload);
      } catch (err: any) {
        alert('Error al leer el archivo JSON: ' + (err?.message || err));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExecuteReplay = async () => {
    if (!fileOp || !fileMenor || !fileMayor) return;
    if (isMT5Connected) {
      alert('Bloqueo activo: MetaTrader 5 está conectado en vivo. Desconecta el bot antes de inyectar manualmente.');
      return;
    }

    setIsExecuting(true);
    setReplayResult(null);

    try {
      const res = await fetch('/api/simulation/replay-tick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operacionalCandles: fileOp.candles,
          menorCandles: fileMenor.candles,
          mayorCandles: fileMayor.candles,
          pair: 'EURUSD',
          style: 'SCALPING',
          tickId: fileOp.name.replace('.json', ''),
          settings
        })
      });

      const data = await res.json();
      setReplayResult(data);
    } catch (err: any) {
      setReplayResult({
        success: false,
        message: 'Error de comunicación: ' + (err?.message || err)
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleExecuteSequentialReplay = async () => {
    if (!fileOp || !fileMenor || !fileMayor) return;
    if (isMT5Connected) {
      alert('Bloqueo activo: MetaTrader 5 está conectado en vivo. Desconecta el bot antes de ejecutar el recorrido.');
      return;
    }

    setIsExecutingSequential(true);
    setSequentialResult(null);

    try {
      const res = await fetch('/api/simulation/replay-sequential', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operacionalCandles: fileOp.candles,
          menorCandles: fileMenor.candles,
          mayorCandles: fileMayor.candles,
          pair: 'EURUSD',
          style: 'SCALPING',
          settings
        })
      });

      const data = await res.json();
      setSequentialResult(data);
    } catch (err: any) {
      setSequentialResult({
        success: false,
        message: 'Error de comunicación en recorrido secuencial: ' + (err?.message || err)
      });
    } finally {
      setIsExecutingSequential(false);
    }
  };

  return (
    <>
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* 📖 MODAL GUÍA: SISTEMA MANUAL INTEGRADO (CAPA 0 & CAPA 6)                 */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 lg:p-8" onClick={() => setShowGuide(false)}>
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
          <div
            className="relative w-full max-w-5xl h-[85vh] flex flex-col bg-[#0a0e1a] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div className="flex justify-between items-center p-5 border-b border-white/10 shrink-0 bg-[#0d1222]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                  <BookOpen size={20} className="text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Manual Operativo: Inyección Forense y Calibración Offline</h2>
                  <p className="text-xs text-slate-400">Guía oficial del sistema de simulación de Capa 0 y entrenamiento de Capa 6.</p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors text-slate-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* Contenido del Modal con Pestañas */}
            <div className="flex flex-1 overflow-hidden">
              {/* Sidebar Tabs */}
              <div className="w-60 border-r border-white/10 p-4 space-y-2 shrink-0 bg-black/20">
                <button
                  onClick={() => setActiveGuideTab('intro')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    activeGuideTab === 'intro' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  1. Principios y Arquitectura
                </button>
                <button
                  onClick={() => setActiveGuideTab('modo1')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    activeGuideTab === 'modo1' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  2. Modo 1: 1 Tick Forense
                </button>
                <button
                  onClick={() => setActiveGuideTab('modo2')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    activeGuideTab === 'modo2' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  3. Modo 2: Calibración C6
                </button>
                <button
                  onClick={() => setActiveGuideTab('pasos')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    activeGuideTab === 'pasos' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  4. Guía Paso a Paso
                </button>
              </div>

              {/* Panel de Contenido */}
              <div className="flex-1 p-6 overflow-y-auto space-y-6 text-xs text-slate-300 leading-relaxed custom-scrollbar">
                {activeGuideTab === 'intro' && (
                  <div className="space-y-4">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Shield size={16} className="text-cyan-400" />
                      Aislamiento Hermético & Candado de Seguridad
                    </h3>
                    <p>
                      El sistema manual proporciona un entorno de pruebas y calibración estadística <strong>completamente desacoplado</strong> de la operativa real de MetaTrader 5 (MT5).
                    </p>
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 space-y-1">
                      <div className="font-bold flex items-center gap-2">
                        <Lock size={14} /> Candado Bidireccional de Seguridad
                      </div>
                      <p className="text-[11px] text-amber-200/80">
                        Si el EA de MetaTrader 5 está reportando actividad en vivo (último latido &lt; 15 segundos), la interfaz y los endpoints bloquean físicamente cualquier inyección manual con HTTP 403 para evitar mezclar datos sintéticos con la operativa viva.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                      <div className="font-bold text-white">Los 3 Contextos Obligatorios de Capa 0:</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-400">
                        <li><strong className="text-cyan-300">Operacional (M5):</strong> Serie de velas donde se calcula la entrada y los muros de liquidez.</li>
                        <li><strong className="text-blue-300">Menor (M15):</strong> Contexto de confirmación táctica y microestructura.</li>
                        <li><strong className="text-indigo-300">Mayor (H1):</strong> Dirección macro, régimen institucional y volatilidad superior.</li>
                      </ul>
                    </div>
                  </div>
                )}

                {activeGuideTab === 'modo1' && (
                  <div className="space-y-4">
                    <h3 className="text-base font-bold text-emerald-400 flex items-center gap-2">
                      <Play size={16} />
                      Modo 1: Inyección Forense Unitaria (1 Tick / 1 Vela)
                    </h3>
                    <p>
                      Permite congelar un instante exacto del mercado y pasarlo a través de todas las capas del pipeline (Capa 0 a Capa 6) para auditar por qué se generó o rechazó una señal.
                    </p>
                    <div className="grid grid-cols-2 gap-3 font-mono text-[11px]">
                      <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-slate-500 block">Endpoint:</span>
                        <span className="text-emerald-400 font-bold">/api/simulation/replay-tick</span>
                      </div>
                      <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-slate-500 block">Mínimo de velas:</span>
                        <span className="text-white font-bold">≥ 30 velas (M5, M15, H1)</span>
                      </div>
                    </div>
                    <p className="text-slate-400">
                      Ideal para auditar archivos de la Caja Negra (ej: <code className="text-white bg-black/30 px-1 py-0.5 rounded">EURUSD_CAPA0-OPERACIONAL-M5-*.json</code>) y ver el precio de entrada, Stop Loss y Take Profit exactos calculados por el motor.
                    </p>
                  </div>
                )}

                {activeGuideTab === 'modo2' && (
                  <div className="space-y-4">
                    <h3 className="text-base font-bold text-blue-400 flex items-center gap-2">
                      <Activity size={16} />
                      Modo 2: Recorrido Secuencial Continuo y Calibración de Capa 6
                    </h3>
                    <p>
                      Carga historiales completos y los recorre vela por vela aplicando un método riguroso de <strong>Triple Barrier</strong> sobre un horizonte de 12 velas (1 hora):
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-slate-400">
                      <li><strong className="text-white">Rolling Window:</strong> Simula el avance en tiempo real acumulando historial.</li>
                      <li><strong className="text-white">Etiquetado Triple Barrier:</strong> Evalúa si la señal tocó TP (Take Profit), SL (Stop Loss) o expiró por tiempo (12 velas).</li>
                      <li><strong className="text-white">Persistencia en Caja Negra:</strong> Guarda cada snapshot en <code className="text-cyan-300">nexus_data/CAJA_NEGRA/_K1_CAPA6_REPLAY/data/</code>.</li>
                      <li><strong className="text-white">Entrenamiento Automático:</strong> Al alcanzar 400 muestras, entrena el modelo probabilístico con calibración isotónica PAVA y purga temporal anti-fuga de datos.</li>
                    </ul>
                  </div>
                )}

                {activeGuideTab === 'pasos' && (
                  <div className="space-y-4">
                    <h3 className="text-base font-bold text-purple-400 flex items-center gap-2">
                      <Sparkles size={16} />
                      Instrucciones de Uso Paso a Paso
                    </h3>
                    <ol className="list-decimal list-inside space-y-2 text-slate-300">
                      <li>
                        <strong>Verificar Candado MT5:</strong> Asegúrate de que el indicador muestre <span className="text-emerald-400 font-bold">[🟢 MODO MANUAL AUTORIZADO (OFFLINE)]</span>. Si el bot está activo, apágalo en MT5.
                      </li>
                      <li>
                        <strong>Cargar los 3 Archivos Contextuales:</strong>
                        <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5 text-slate-400">
                          <li>Botón 1: Archivo JSON M5 (Operacional)</li>
                          <li>Botón 2: Archivo JSON M15 (Menor)</li>
                          <li>Botón 3: Archivo JSON H1 (Mayor)</li>
                        </ul>
                      </li>
                      <li>
                        <strong>Ejecutar la Prueba:</strong>
                        <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5 text-slate-400">
                          <li>Presiona <strong className="text-emerald-400">Inyectar 1 Vela</strong> para ver el veredicto instantáneo.</li>
                          <li>O presiona <strong className="text-cyan-400">Calibrar Capa 6</strong> para procesar series históricas continuas.</li>
                        </ul>
                      </li>
                      <li>
                        <strong>Revisar Resultados:</strong> La tarjeta inferior mostrará las velas recorridas, snapshots grabados y si el modelo probabilístico fue calibrado.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* 💻 CONTENEDOR PRINCIPAL DEL PANEL (LIMPIO Y ENFOCADO)                      */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      <div className="space-y-6 animate-in fade-in duration-300 pb-8">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/30 rounded-xl">
                <FileJson className="text-cyan-400" size={24} />
              </div>
              AUDITORÍA Y CALIBRACIÓN MANUAL OFFLINE
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 font-mono">
                CAPA 0 & CAPA 6
              </span>
            </h2>
            <p className="text-slate-400 text-sm mt-1">
              Entorno forense desacoplado para inyección de ticks y entrenamiento de modelos de probabilidad cuántica.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowGuide(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-semibold transition-colors"
            >
              <BookOpen size={14} />
              Guía del Sistema Manual
            </button>
            {clearSignals && (
              <button
                onClick={clearSignals}
                className="flex items-center gap-2 px-3.5 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl text-xs font-semibold transition-colors"
              >
                <Trash2 size={14} />
                Limpiar Señales
              </button>
            )}
          </div>
        </div>

        {/* Aviso de Gobernanza Inmutable */}
        <div className="p-4 rounded-xl bg-slate-900/40 border border-white/5 flex items-start gap-3 text-xs text-slate-400">
          <Info size={16} className="text-cyan-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-white">Gobernanza Cuántica Activa:</strong> Los pesos y umbrales matemáticos del trading en vivo son administrados de forma inmutable por el código del motor (Capa 5 y Capa 7). Este panel está reservado exclusivamente para <strong>pruebas manuales, inyección forense y calibración de datos históricos offline</strong>.
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════ */}
        {/* 🔬 MÓDULO DE INYECCIÓN FORENSE MANUAL                                      */}
        {/* ══════════════════════════════════════════════════════════════════════════ */}
        <div className="bg-slate-900/60 border border-slate-700/60 rounded-2xl p-6 space-y-6 shadow-2xl backdrop-blur-md">
          {/* Header del Módulo con Candado de Seguridad */}
          <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-white/10 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                <Layers size={22} className="text-cyan-400" />
              </div>
              <div>
                <h3 className="text-white font-bold text-base flex items-center gap-2">
                  INYECCIÓN MANUAL DE TICKS & CONTEXTOS
                </h3>
                <p className="text-slate-400 text-xs">
                  Carga los 3 archivos JSON de contexto para alimentar el pipeline natural de Capa 0.
                </p>
              </div>
            </div>

            {/* Candado de Seguridad MT5 */}
            <div className="flex items-center gap-3">
              {isMT5Connected ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-semibold">
                  <Lock size={14} className="animate-pulse" />
                  <span>BLOQUEO ACTIVO: EA MT5 CONECTADO</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
                  <CheckCircle2 size={14} />
                  <span>MODO MANUAL AUTORIZADO (OFFLINE)</span>
                </div>
              )}
              <button
                type="button"
                onClick={checkMT5Status}
                disabled={checkingMT5}
                title="Verificar conexión MT5"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <RefreshCcw size={14} className={checkingMT5 ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Advertencia si MT5 está conectado */}
          {isMT5Connected && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-xs text-red-300">
              <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Inyección manual desactivada por seguridad:</span> MetaTrader 5 está reportando actividad en vivo. Para realizar pruebas manuales o forenses, detén el Expert Advisor o la conexión del relé.
              </div>
            </div>
          )}

          {/* Grid de los 3 Archivos de Entrada */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Contexto Operacional (M5) */}
            <div className={`p-4 rounded-xl border transition-all ${fileOp ? 'bg-cyan-500/5 border-cyan-500/30' : 'bg-white/[0.02] border-white/10'}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">1. Operacional (M5)</span>
                {fileOp ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                    {fileOp.count} velas
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-500">
                    Pendiente
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mb-3 truncate" title={fileOp?.name || 'EURUSD_CAPA0-OPERACIONAL-M5-*.json'}>
                {fileOp ? fileOp.name : 'Archivo EURUSD_CAPA0-OPERACIONAL...'}
              </p>
              <label className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${fileOp ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-500/40 text-cyan-200' : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'}`}>
                <Upload size={14} />
                <span>{fileOp ? 'Cambiar archivo' : 'Cargar M5 JSON'}</span>
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'operacion')}
                />
              </label>
            </div>

            {/* 2. Contexto Menor (M15) */}
            <div className={`p-4 rounded-xl border transition-all ${fileMenor ? 'bg-blue-500/5 border-blue-500/30' : 'bg-white/[0.02] border-white/10'}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">2. Menor (M15)</span>
                {fileMenor ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    {fileMenor.count} velas
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-500">
                    Pendiente
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mb-3 truncate" title={fileMenor?.name || 'EURUSD_CAPA0-MENOR-M15-*.json'}>
                {fileMenor ? fileMenor.name : 'Archivo EURUSD_CAPA0-MENOR...'}
              </p>
              <label className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${fileMenor ? 'bg-blue-500/20 hover:bg-blue-500/30 border-blue-500/40 text-blue-200' : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'}`}>
                <Upload size={14} />
                <span>{fileMenor ? 'Cambiar archivo' : 'Cargar M15 JSON'}</span>
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'menor')}
                />
              </label>
            </div>

            {/* 3. Contexto Mayor (H1) */}
            <div className={`p-4 rounded-xl border transition-all ${fileMayor ? 'bg-indigo-500/5 border-indigo-500/30' : 'bg-white/[0.02] border-white/10'}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">3. Mayor (H1)</span>
                {fileMayor ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {fileMayor.count} velas
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-500">
                    Pendiente
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mb-3 truncate" title={fileMayor?.name || 'EURUSD_CAPA0-MAYOR-H1-*.json'}>
                {fileMayor ? fileMayor.name : 'Archivo EURUSD_CAPA0-MAYOR...'}
              </p>
              <label className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${fileMayor ? 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-500/40 text-indigo-200' : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'}`}>
                <Upload size={14} />
                <span>{fileMayor ? 'Cambiar archivo' : 'Cargar H1 JSON'}</span>
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'mayor')}
                />
              </label>
            </div>
          </div>

          {/* Botones de Ejecución y Resumen */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="text-xs text-slate-400">
              {(!fileOp || !fileMenor || !fileMayor) ? (
                <span className="flex items-center gap-1.5 text-amber-400">
                  <AlertCircle size={14} />
                  Debes cargar los 3 contextos (M5, M15, H1) para activar los botones.
                </span>
              ) : isMT5Connected ? (
                <span className="flex items-center gap-1.5 text-red-400">
                  <Lock size={14} />
                  Inyección deshabilitada mientras el bot MT5 esté conectado en vivo.
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 size={14} />
                  Los 3 contextos están listos. Inyección manual habilitada.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Botón 1: Inyección Forense 1 Vela */}
              <button
                type="button"
                disabled={!fileOp || !fileMenor || !fileMayor || isMT5Connected || isExecuting || isExecutingSequential}
                onClick={handleExecuteReplay}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-lg ${
                  (!fileOp || !fileMenor || !fileMayor || isMT5Connected || isExecuting || isExecutingSequential)
                    ? 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed opacity-50'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white shadow-emerald-500/20 cursor-pointer'
                }`}
              >
                {isExecuting ? (
                  <>
                    <RefreshCcw size={16} className="animate-spin" />
                    <span>Procesando Tick...</span>
                  </>
                ) : (
                  <>
                    <Play size={16} />
                    <span>Inyectar 1 Vela (Forense)</span>
                  </>
                )}
              </button>

              {/* Botón 2: Recorrido Secuencial Completo y Calibración Capa 6 */}
              <button
                type="button"
                disabled={!fileOp || !fileMenor || !fileMayor || isMT5Connected || isExecuting || isExecutingSequential}
                onClick={handleExecuteSequentialReplay}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-lg ${
                  (!fileOp || !fileMenor || !fileMayor || isMT5Connected || isExecuting || isExecutingSequential)
                    ? 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed opacity-50'
                    : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-cyan-500/20 cursor-pointer'
                }`}
              >
                {isExecutingSequential ? (
                  <>
                    <RefreshCcw size={16} className="animate-spin" />
                    <span>Recorriendo Historial y Calibrando C6...</span>
                  </>
                ) : (
                  <>
                    <Activity size={16} />
                    <span>Calibrar Capa 6 (Historial Continuo)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Resultado de la Ejecución Forense (1 Vela) */}
          {replayResult && (
            <div className={`p-4 rounded-xl border text-xs space-y-2 ${replayResult.success ? (replayResult.signal ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/10 border-amber-500/30 text-amber-300') : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
              <div className="font-bold text-sm flex items-center justify-between">
                <span>{replayResult.message}</span>
                {replayResult.tickId && (
                  <span className="font-mono text-[10px] text-slate-400">
                    ID: {replayResult.tickId}
                  </span>
                )}
              </div>
              {replayResult.signal && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-slate-200 font-mono">
                  <div>Acción: <span className="font-bold text-white">{replayResult.signal.action || replayResult.signal.type}</span></div>
                  <div>Precio: <span className="font-bold text-white">{replayResult.signal.entry ?? replayResult.signal.entryPrice}</span></div>
                  <div>SL: <span className="text-red-400">{replayResult.signal.sl ?? replayResult.signal.stopLoss}</span></div>
                  <div>TP: <span className="text-emerald-400">{replayResult.signal.tp ?? replayResult.signal.takeProfit}</span></div>
                </div>
              )}
            </div>
          )}

          {/* Resultado del Recorrido Secuencial y Calibración Capa 6 */}
          {sequentialResult && (
            <div className={`p-4 rounded-xl border text-xs space-y-3 ${sequentialResult.success ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
              <div className="font-bold text-sm flex items-center justify-between">
                <span>{sequentialResult.message}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${sequentialResult.modelStatus === 'CALIBRATED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                  ESTADO C6: {sequentialResult.modelStatus || 'PROCESADO'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-slate-200 font-mono">
                <div>Velas recorridas: <span className="font-bold text-white">{sequentialResult.processedCandles ?? 0}</span></div>
                <div>Snapshots nuevos: <span className="font-bold text-white">{sequentialResult.newSnapshotsRecorded ?? 0}</span></div>
                <div>Total en Caja Negra: <span className="font-bold text-cyan-400">{sequentialResult.totalSnapshotsInBlackbox ?? 0}</span></div>
                <div>Días en disco: <span className="font-bold text-slate-300">{sequentialResult.availableDates?.length ?? 0}</span></div>
              </div>
              {sequentialResult.trainingReport && (
                <div className="p-2.5 rounded-lg bg-black/40 border border-white/10 font-mono text-[11px] space-y-1">
                  <div className="text-emerald-400 font-bold">{sequentialResult.trainingReport.message}</div>
                  <div>Muestras calibradas: {sequentialResult.trainingReport.samplesCount}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
