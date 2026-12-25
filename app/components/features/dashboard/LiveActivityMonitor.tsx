'use client';

/**
 * LiveActivityMonitor — Panel de Actividad del Sistema en Tiempo Real
 * ════════════════════════════════════════════════════════════════════
 * SOLO LECTURA — No modifica ninguna lógica. Solo consume:
 *   • props.logs     → array de strings del motor (ya existe en engine.logs)
 *   • props.signals  → señales activas (ya existe en engine.signals)
 *   • props.history  → historial de señales (ya existe en engine.signalHistory)
 *
 * Clasifica cada evento automáticamente en:
 *   🟢 VERDE  — Operación normal, conexión OK, señal aprobada, TP alcanzado
 *   🟡 AMARILLO — Advertencia leve, latencia alta, señal débil
 *   🔴 ROJO   — Error grave, orden rechazada, fallo de ejecución
 */

import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Activity, Wifi, WifiOff, ShieldCheck, AlertTriangle, CheckCircle2, XCircle, TrendingUp, Filter, ChevronDown, ChevronUp } from 'lucide-react';
import { SignalHistory } from '../../../types/trading';

// ─────────────────────────────────────────────────
//  TYPES
// ─────────────────────────────────────────────────

type Severity = 'green' | 'yellow' | 'red';

interface ActivityEvent {
  id: string;
  timestamp: Date;
  severity: Severity;
  category: 'SISTEMA' | 'SEÑAL' | 'EJECUCIÓN' | 'RIESGO' | 'CONEXIÓN';
  message: string;
  detail?: string;
}

// ─────────────────────────────────────────────────
//  LOG CLASSIFIER — determina severidad y categoría
// ─────────────────────────────────────────────────

function classifyLog(raw: string): { severity: Severity; category: ActivityEvent['category']; message: string; detail?: string } {
  const lower = raw.toLowerCase();

  // ROJO — errores graves
  if (/error|fail|failed|reject|rejected|timeout|disconnect|crash|exception|blocked|bloqueo/i.test(raw)) {
    if (/stop\s?loss|sl\s?fail|stoploss\s?not/i.test(raw)) {
      return { severity: 'red', category: 'EJECUCIÓN', message: 'Stop Loss no ejecutado', detail: raw };
    }
    if (/connect|disconnect|ws|socket/i.test(raw)) {
      return { severity: 'red', category: 'CONEXIÓN', message: 'Conexión perdida con MT5', detail: raw };
    }
    if (/capital|margin|fund/i.test(raw)) {
      return { severity: 'red', category: 'RIESGO', message: 'Capital insuficiente — orden bloqueada', detail: raw };
    }
    return { severity: 'red', category: 'SISTEMA', message: extractMessage(raw), detail: raw };
  }

  // AMARILLO — advertencias
  if (/warn|warning|slow|latency|high|volatil|conflict|weak|débil|fallo\sleve|skip/i.test(raw)) {
    if (/latency|latencia|slow/i.test(raw)) {
      return { severity: 'yellow', category: 'SISTEMA', message: 'Latencia elevada en pipeline', detail: raw };
    }
    if (/volatil/i.test(raw)) {
      return { severity: 'yellow', category: 'RIESGO', message: 'Volatilidad alta detectada', detail: raw };
    }
    if (/conflict/i.test(raw)) {
      return { severity: 'yellow', category: 'SEÑAL', message: 'Conflicto entre capas — señal debilitada', detail: raw };
    }
    return { severity: 'yellow', category: 'SISTEMA', message: extractMessage(raw), detail: raw };
  }

  // VERDE — operaciones normales
  if (/connected|conectado|signal|señal|buy|sell|take\s?profit|tp\s?hit|approved|aprobado|enviado|sent|executed|open|close/i.test(raw)) {
    if (/connect/i.test(raw)) {
      return { severity: 'green', category: 'CONEXIÓN', message: 'Conexión MT5 establecida', detail: raw };
    }
    if (/buy|sell|señal|signal/i.test(raw)) {
      return { severity: 'green', category: 'SEÑAL', message: extractMessage(raw), detail: raw };
    }
    if (/take\s?profit|tp\s?hit/i.test(raw)) {
      return { severity: 'green', category: 'EJECUCIÓN', message: 'Take Profit alcanzado', detail: raw };
    }
    if (/sent|enviado|executed|open|order/i.test(raw)) {
      return { severity: 'green', category: 'EJECUCIÓN', message: extractMessage(raw), detail: raw };
    }
  }

  // DEFAULT — verde neutro
  return { severity: 'green', category: 'SISTEMA', message: extractMessage(raw), detail: raw };
}

function extractMessage(raw: string): string {
  // Limpia timestamps y prefijos de log para mostrar solo el mensaje
  return raw.replace(/^\[.*?\]\s*/g, '').replace(/\d{4}-\d{2}-\d{2}T\S+\s*/g, '').slice(0, 80) || raw.slice(0, 80);
}

function signalToEvent(sig: SignalHistory, index: number): ActivityEvent {
  const isActive = sig.status === 'ACTIVE';
  const isBuy = sig.action === 'BUY';
  const safeId = sig.id || 'unk';
  const safeTime = sig.timestamp || Date.now();
  const randomSalt = Math.random().toString(36).substring(2, 7);
  
  return {
    id: `sig-${safeTime}-${safeId}-${index}-${randomSalt}`,
    timestamp: new Date(safeTime),
    severity: isActive ? 'green' : (sig.status === 'WIN' ? 'green' : 'yellow'),
    category: 'SEÑAL',
    message: `${isBuy ? '▲ BUY' : '▼ SELL'} ${sig.pair || '—'} • ${(sig.confidence || 0).toFixed(1)}% conf`,
    detail: `Entrada: ${(sig.entry || 0).toFixed(5)} | SL: ${(sig.sl || 0).toFixed(5)} | TP: ${(sig.tp || 0).toFixed(5)} | ${sig.status}`,
  };
}

// ─────────────────────────────────────────────────
//  SEVERITY UI
// ─────────────────────────────────────────────────

const severityConfig = {
  green:  { dot: 'bg-emerald-500', ring: 'border-emerald-500/20 bg-emerald-500/5', text: 'text-emerald-400', label: 'OK' },
  yellow: { dot: 'bg-amber-400',   ring: 'border-amber-400/20   bg-amber-400/5',   text: 'text-amber-400',   label: 'WARN' },
  red:    { dot: 'bg-red-500',     ring: 'border-red-500/20    bg-red-500/5',      text: 'text-red-400',     label: 'ERROR' },
};

const categoryIcon: Record<ActivityEvent['category'], React.ReactNode> = {
  SISTEMA:    <Activity size={11} />,
  SEÑAL:      <TrendingUp size={11} />,
  EJECUCIÓN:  <ShieldCheck size={11} />,
  RIESGO:     <AlertTriangle size={11} />,
  CONEXIÓN:   <Wifi size={11} />,
};

// ─────────────────────────────────────────────────
//  COMPONENT
// ─────────────────────────────────────────────────

interface Props {
  logs: string[];
  signals: any[];
  signalHistory: SignalHistory[];
  envMode: 'production' | 'sandbox';
  // Sistema de diagnóstico MT5 — todos vienen de useRisk() en Dashboard
  isTradingEnabled: boolean;
  capital: number;
  selectedMarkets: string[];
  selectedStyles: string[];
  telemetry?: any;
}

type FilterType = 'ALL' | 'green' | 'yellow' | 'red';

// ─────────────────────────────────────────────────
//  DIAGNOSTIC CHECK ITEM
// ─────────────────────────────────────────────────

function CheckItem({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className={`flex items-center justify-between py-2 px-3 rounded-lg border transition-colors ${
      ok
        ? 'border-emerald-500/20 bg-emerald-500/5'
        : 'border-red-500/20 bg-red-500/5'
    }`}>
      <div className="flex items-center gap-2">
        {ok
          ? <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
          : <XCircle size={13} className="text-red-400 shrink-0" />}
        <span className="text-xs text-slate-300">{label}</span>
      </div>
      <span className={`text-[10px] font-mono font-bold ${
        ok ? 'text-emerald-400' : 'text-red-400'
      }`}>{value}</span>
    </div>
  );
}

export function LiveActivityMonitor({
  logs, signals, signalHistory, envMode,
  isTradingEnabled, capital, selectedMarkets, selectedStyles, telemetry
}: Props) {
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [paused, setPaused] = useState(false);
  const [diagCollapsed, setDiagCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // [MÓDULOS ESPECTADOR PROFUNDO - VECTOR 3]
  const diagnostic = telemetry?.diagnostic || {};
  const mainSymbol = selectedMarkets[0] || '';
  
  // 🏛️ OFICINA DE INFORMACIÓN: Búsqueda activa de diagnósticos por símbolo
  // Buscamos cualquier temporalidad que coincida con el símbolo principal
  const diagKey = Object.keys(diagnostic).find(k => k.startsWith(`${mainSymbol}:`)) || '';
  const currentSymbolDiag = diagnostic[diagKey] || { candlesCount: 0, currentBid: 0, currentAsk: 0, lastTickTime: 0 };
  
  const [prevBid, setPrevBid] = useState(0);
  const [lastPipChange, setLastPipChange] = useState(Date.now());
  
  useEffect(() => {
    if (currentSymbolDiag.currentBid !== prevBid && currentSymbolDiag.currentBid > 0) {
      setPrevBid(currentSymbolDiag.currentBid);
      setLastPipChange(Date.now());
    }
  }, [currentSymbolDiag.currentBid, prevBid]);

  const pipsFlowing = (Date.now() - lastPipChange) < 15000;
  const candlePercent = Math.min(100, Math.floor(((currentSymbolDiag.candlesCount ?? 0) / 2500) * 100));

  // ── DIAGNOSTIC CHECKS (FASE 3: Lógica Estructural Real) ──
  const botConnected = useMemo(() => {
    if (!telemetry || !telemetry.eaLastPing) return false;
    return (Date.now() - telemetry.eaLastPing) < 15000;
  }, [telemetry]);

  const engineHasCycled = useMemo(() => {
    // Si la telemetría existe, significa que el backend Node.js (Demonio) completó un ciclo.
    return !!telemetry;
  }, [telemetry]);
  const hasData = signalHistory.length > 0 || engineHasCycled;

  const checks = [
    { label: 'Capital configurado',       value: capital > 0 ? `$${capital.toLocaleString('en-US')}` : 'Sin configurar',           ok: capital > 0 },
    { label: 'Mercados seleccionados',    value: selectedMarkets.length > 0 ? selectedMarkets.join(', ') : 'Ninguno',               ok: selectedMarkets.length > 0 },
    { label: 'Estilo de ejecución',       value: selectedStyles.length > 0 ? selectedStyles.join(', ') : 'Sin seleccionar',         ok: selectedStyles.length > 0 },
    { label: 'Master Switch activo',      value: isTradingEnabled ? 'ENCENDIDO' : 'APAGADO',                                       ok: isTradingEnabled },
    { label: 'Motor recibiendo datos',    value: signalHistory.length > 0 ? `${signalHistory.length} señales` : engineHasCycled ? 'Motor activo' : 'Sin actividad aún', ok: hasData },
    { label: 'Bot MT5 respondiendo',      value: botConnected ? 'CONECTADO' : 'Sin respuesta',                                     ok: botConnected },
  ];


  const allChecksPass = checks.every(c => c.ok);
  const passCount = checks.filter(c => c.ok).length;

  // ── Construir eventos desde logs + signalHistory ──
  const events = React.useMemo<ActivityEvent[]>(() => {
    const fromLogs: ActivityEvent[] = logs.map((raw, i) => {
      const classified = classifyLog(raw);
      return {
        id: `log-${i}-${raw.slice(0, 10)}`,
        timestamp: new Date(),
        ...classified,
      };
    });

    const fromSignals: ActivityEvent[] = signalHistory.slice(-20).map(signalToEvent);

    // Mezcla y ordena por timestamp desc (más reciente primero)
    const all = [...fromSignals, ...fromLogs].sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );

    // Max 80 eventos — mantiene el render liviano
    return all.slice(0, 80);
  }, [logs, signalHistory]);

  const filtered = filter === 'ALL' ? events : events.filter(e => e.severity === filter);

  // ── Auto-scroll al fondo cuando hay nuevos eventos ──
  useEffect(() => {
    if (!paused && scrollRef.current) {
      scrollRef.current.scrollTop = 0; // más reciente arriba
    }
  }, [events, paused]);

  // ── Contadores de estado ──
  const counts = { green: 0, yellow: 0, red: 0 };
  events.forEach(e => counts[e.severity]++);

  const hasErrors = counts.red > 0;
  const hasWarnings = counts.yellow > 0;
  const systemStatus = hasErrors ? 'red' : hasWarnings ? 'yellow' : 'green';
  const statusLabel = hasErrors ? 'FALLA DETECTADA' : hasWarnings ? 'ADVERTENCIAS ACTIVAS' : 'SISTEMA NOMINAL';

  return (
    <div className="bg-black/40 border border-white/10 rounded-xl backdrop-blur-md shadow-xl flex flex-col overflow-hidden">

      {/* ── DIAGNOSTIC BANNER — visible hasta que los 6 checks pasen ── */}
      {!allChecksPass && (
        <div className={`border-b transition-all ${
          passCount === 0
            ? 'border-red-500/20 bg-red-500/[0.04]'
            : passCount < 4
            ? 'border-amber-500/20 bg-amber-500/[0.03]'
            : 'border-amber-400/20 bg-amber-400/[0.02]'
        }`}>
          {/* Diagnostic header */}
          <button
            onClick={() => setDiagCollapsed(c => !c)}
            className="w-full flex items-center justify-between px-5 py-3 group"
          >
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full animate-pulse ${
                passCount < 3 ? 'bg-red-500' : 'bg-amber-400'
              }`} />
              <span className={`text-xs font-bold uppercase tracking-widest ${
                passCount < 3 ? 'text-red-400' : 'text-amber-400'
              }`}>
                Verificación de Conexión MT5
              </span>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                passCount < 3
                  ? 'bg-red-500/10 text-red-400 border-red-500/20'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
                {passCount} / {checks.length} OK
              </span>
            </div>
            <div className="text-slate-600 group-hover:text-slate-400 transition-colors">
              {diagCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </div>
          </button>

          {/* Checks grid */}
          {!diagCollapsed && (
            <div className="px-5 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {checks.map((c, i) => (
                <CheckItem key={i} label={c.label} value={c.value} ok={c.ok} />
              ))}
              <div className="col-span-full mt-1.5">
                <p className="text-[10px] text-slate-600 italic">
                  {passCount < checks.length
                    ? `⚠️ Este banner desaparece automáticamente cuando los ${checks.length} checks estén en verde.`
                    : '✅ Sistema listo para operar.'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── HEADER ── */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${
            systemStatus === 'green' ? 'bg-emerald-500 animate-pulse' :
            systemStatus === 'yellow' ? 'bg-amber-400 animate-pulse' :
            'bg-red-500 animate-pulse'
          }`} />
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest">
            Monitor de Actividad — Sistema en Vivo
          </h2>
          {envMode === 'sandbox' && (
            <span className="text-[9px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full uppercase tracking-wider">
              DEMO
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Status badge */}
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${severityConfig[systemStatus].ring} ${severityConfig[systemStatus].text}`}>
            {statusLabel}
          </span>

          {/* Pause / Resume */}
          <button
            onClick={() => setPaused(p => !p)}
            className={`text-[10px] font-bold px-2 py-1 rounded border transition-colors ${
              paused
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
            }`}
          >
            {paused ? '▶ Reanudar' : '⏸ Pausar'}
          </button>
        </div>
      </div>

      {/* ── VECTOR 3: MÓDULOS DE OBSERVABILIDAD PROFUNDA ── */}
      <div className="flex flex-col border-b border-white/10 bg-slate-900/50 p-4 gap-4">
        {/* Velas y Pips */}
        <div className="flex flex-col sm:flex-row gap-6 justify-between items-start sm:items-center">
            <div className="flex-1 w-full">
                <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400 font-bold">CARGA HISTÓRICA ({mainSymbol || 'N/A'})</span>
                    <span className={candlePercent >= 100 ? 'text-emerald-400 font-bold' : botConnected ? 'text-amber-400 font-bold animate-pulse' : 'text-slate-600 font-bold'}>
                        {botConnected
                          ? `${(currentSymbolDiag.candlesCount ?? 0).toLocaleString()} / 2,500 Velas`
                          : 'EA desconectado'}
                    </span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full transition-all duration-1000 ${candlePercent >= 100 ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-amber-500'}`} style={{ width: `${candlePercent}%` }}></div>
                </div>
            </div>
            <div className="flex flex-col items-end min-w-[120px]">
                <span className="text-[10px] text-slate-500 font-bold tracking-wider mb-1">LIVE TICK (PIPS)</span>
                <div className="flex items-center gap-2 bg-black/30 px-3 py-1.5 rounded-lg border border-white/5 shadow-inner">
                    <div className={`w-2 h-2 rounded-full ${
                      currentSymbolDiag.currentBid > 0 && pipsFlowing
                        ? 'bg-emerald-500 animate-pulse'
                        : botConnected
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-slate-600'
                    }`} />
                    <span className={`font-mono text-sm font-bold ${
                      currentSymbolDiag.currentBid > 0 && pipsFlowing
                        ? 'text-emerald-400'
                        : botConnected
                        ? 'text-amber-400'
                        : 'text-slate-600'
                    }`}>
                        {currentSymbolDiag.currentBid > 0
                          ? currentSymbolDiag.currentBid.toFixed(5)
                          : botConnected ? 'Esperando tick...' : 'Sin señal MT5'}
                    </span>
                </div>
            </div>
        </div>
      </div>

      {/* ── COUNTERS + FILTER BAR ── */}
      <div className="flex items-center gap-2 px-5 py-2.5 border-b border-white/5 bg-black/20">
        <Filter size={12} className="text-slate-600 shrink-0" />
        {(['ALL', 'green', 'yellow', 'red'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
              filter === f
                ? f === 'ALL'
                  ? 'bg-white/10 text-white border-white/20'
                  : `${severityConfig[f as Severity]?.ring} ${severityConfig[f as Severity]?.text} border-${f === 'green' ? 'emerald' : f === 'yellow' ? 'amber' : 'red'}-500/30`
                : 'bg-transparent text-slate-500 border-transparent hover:border-white/10 hover:text-slate-300'
            }`}
          >
            {f === 'ALL' ? (
              <>Todo <span className="ml-1 opacity-60">{events.length}</span></>
            ) : (
              <>
                <span className={`w-1.5 h-1.5 rounded-full ${severityConfig[f as Severity].dot}`} />
                {f === 'green' ? 'OK' : f === 'yellow' ? 'Warn' : 'Error'}
                <span className="opacity-60">{counts[f as Severity]}</span>
              </>
            )}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-1 text-[9px] text-slate-600 font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
          LIVE
        </div>
      </div>

      {/* ── EVENT FEED ── */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto max-h-[380px] divide-y divide-white/[0.03] scrollbar-hide"
      >
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-700 gap-3">
            <Activity size={28} className="opacity-40" />
            <p className="text-xs uppercase tracking-widest">Sin eventos para mostrar</p>
          </div>
        ) : (
          filtered.map(event => {
            const sc = severityConfig[event.severity];
            return (
              <div
                key={event.id}
                className={`flex items-start gap-3 px-5 py-3 transition-colors hover:bg-white/[0.02] ${sc.ring} border-l-2 border-b-0 border-t-0 border-r-0`}
              >
                {/* Severity dot */}
                <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${sc.dot}`} />

                {/* Category badge */}
                <div className={`flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 mt-0.5 ${sc.ring} ${sc.text}`}>
                  {categoryIcon[event.category]}
                  {event.category}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium ${sc.text} truncate`}>{event.message}</p>
                  {event.detail && event.detail !== event.message && (
                    <p className="text-[10px] text-slate-600 truncate mt-0.5 font-mono">{event.detail}</p>
                  )}
                </div>

                {/* Timestamp */}
                <span className="text-[9px] text-slate-700 font-mono shrink-0 mt-0.5">
                  {event.timestamp.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* ── FOOTER STATUS LINE ── */}
      <div className="px-5 py-2 border-t border-white/5 bg-black/20 flex items-center justify-between">
        <div className="flex items-center gap-4 text-[9px] text-slate-600 font-mono uppercase tracking-widest">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> {counts.green} OK
          </span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> {counts.yellow} WARN
          </span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> {counts.red} ERR
          </span>
        </div>
        <span className="text-[9px] text-slate-700 font-mono">
          {filtered.length} / {events.length} eventos · READ-ONLY
        </span>
      </div>
    </div>
  );
}
