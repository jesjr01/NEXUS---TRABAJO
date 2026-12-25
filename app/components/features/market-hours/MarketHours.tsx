'use client';
import React, { useState, useEffect } from 'react';
import { Clock, Globe, AlertTriangle, TrendingUp, Activity, Info, ChevronDown, ChevronUp, Building2 } from 'lucide-react';

// ============================================================================
// MERCADOS — Horas en UTC real (alineado con SessionGuard.ts y SessionEngineV1.ts)
// SessionGuard EURUSD: LONDON 07-17 UTC | NY 12-20 UTC
// ============================================================================
const MARKETS = [
  { id: 'asia',   name: 'Asia / Tokio',  start: 23, end: 31, color: 'from-pink-500 to-rose-500'     }, // 23:00–07:00 UTC (end=31 → 07 siguiente)
  { id: 'london', name: 'Londres',        start: 7,  end: 17, color: 'from-blue-500 to-indigo-500'   }, // 07:00–17:00 UTC
  { id: 'madrid', name: 'Madrid / Xetra', start: 7,  end: 16, color: 'from-amber-500 to-orange-500'  }, // 07:00–16:00 UTC
  { id: 'nyse',   name: 'NYSE / NY',      start: 12, end: 20, color: 'from-emerald-500 to-teal-500'  }, // 12:00–20:00 UTC
];

// Solapamientos en UTC (alineados con SessionEngineV1: LONDON_NY_OVERLAP = 12-16 UTC)
const OVERLAPS = [
  { name: 'Londres + NYSE  (Máxima Liquidez EURUSD)', start: 12, end: 17 },
  { name: 'Madrid + Londres',                          start: 7,  end: 16 },
  { name: 'Madrid + NYSE',                             start: 13, end: 16 },
];

// ============================================================================
// ZONAS HORARIAS DE INTERÉS
// ============================================================================
const TIMEZONES = [
  { flag: '🇻🇪', label: 'Venezuela',  tz: 'America/Caracas',              offset: 'UTC−4'  },
  { flag: '🇪🇸', label: 'España',     tz: 'Europe/Madrid',                offset: 'UTC+1/+2' },
  { flag: '🇲🇽', label: 'México',     tz: 'America/Mexico_City',          offset: 'UTC−6'  },
  { flag: '🇨🇴', label: 'Colombia',   tz: 'America/Bogota',               offset: 'UTC−5'  },
  { flag: '🇦🇷', label: 'Argentina',  tz: 'America/Argentina/Buenos_Aires', offset: 'UTC−3' },
  { flag: '🇨🇷', label: 'Costa Rica', tz: 'America/Costa_Rica',           offset: 'UTC−6'  },
  { flag: '🇺🇸', label: 'Miami',      tz: 'America/New_York',             offset: 'UTC−4/−5' },
  { flag: '🏦',  label: 'XM Broker',  tz: 'Europe/Athens',                offset: 'EET +2/+3' },
];

// ============================================================================
// ZONAS CLAVE EURUSD SCALPING (reemplaza insights S&P 500)
// ============================================================================
const EURUSD_ZONES = [
  {
    color: 'text-blue-300',
    title: '1. London Open',
    time: '07:00 – 09:00 UTC',
    desc: 'Rompimiento institucional. Alta volatilidad inicial. Mejor para Scalping de momentum en la primera hora.',
    alert: false,
  },
  {
    color: 'text-emerald-300',
    title: '2. London + NYSE Overlap',
    time: '12:00 – 17:00 UTC',
    desc: 'Máxima liquidez del día. Win-rate históricamente más alto para EURUSD. Sesión principal del sistema.',
    alert: false,
  },
  {
    color: 'text-amber-300',
    title: '3. NY Close',
    time: '19:00 – 20:00 UTC',
    desc: 'Cierre europeo tardío. Reversiones frecuentes. SessionGuard cierra EURUSD a las 20:00 UTC.',
    alert: false,
  },
  {
    color: 'text-rose-300',
    title: '⚠️ Zona Peligrosa — ASIA',
    time: '23:00 – 07:00 UTC',
    desc: 'SessionGuard bloquea EURUSD en Asia. Rango estrecho, liquidez mínima. Cero operaciones permitidas.',
    alert: true,
  },
];

export function MarketHours() {
  const [currentTime, setCurrentTime]   = useState(new Date());
  const [showZones,   setShowZones]     = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Hora UTC como decimal para las barras
  const utcH    = currentTime.getUTCHours();
  const utcMin  = currentTime.getUTCMinutes();
  const utcDec  = utcH + utcMin / 60;
  const utcDay  = currentTime.getUTCDay();

  // Estado operativo Soberano de EUR/USD: Lunes a Viernes de 07:00 a 20:00 UTC
  const isWeekday = utcDay >= 1 && utcDay <= 5;
  const isEurusdOpen = isWeekday && utcH >= 7 && utcH < 20;

  // Verifica si la hora UTC decimal está dentro de una ventana (soporta cruce de medianoche con end>24)
  const isInWindow = (start: number, end: number): boolean => {
    if (end <= 24) return utcDec >= start && utcDec < end;
    // Cruce de medianoche (ej. Asia: start=23, end=31 → activo de 23:00 a 07:00)
    return utcDec >= start || utcDec < (end - 24);
  };

  // Posición de la aguja en la barra (0–100%)
  const needlePos = (utcDec / 24) * 100;

  // Posición y ancho de la barra del mercado en % del timeline 24h
  const barStyle = (start: number, end: number) => {
    if (end <= 24) {
      return { left: `${(start / 24) * 100}%`, width: `${((end - start) / 24) * 100}%` };
    }
    // Asia cruza medianoche: renderiza dos segmentos
    return { left: '0%', width: `${((end - 24) / 24) * 100}%` };
  };

  const barStyleNight = (start: number) => ({
    left: `${(start / 24) * 100}%`,
    width: `${((24 - start) / 24) * 100}%`,
  });

  const fmtUTC = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

  // Hora formateada en zona horaria dada
  const tzTime = (tz: string) =>
    currentTime.toLocaleTimeString('es-VE', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

  const getStatusColor = (open: boolean) => open ? 'bg-emerald-500' : 'bg-slate-600';

  // Sesión activa según SessionEngineV1
  const getActiveSession = (): string => {
    if (utcH >= 12 && utcH < 16) return 'LONDON_NY_OVERLAP';
    if (utcH >= 7  && utcH < 12) return 'LONDON';
    if (utcH >= 16 && utcH < 21) return 'NY';
    if (utcH >= 23 || utcH < 7)  return 'ASIA';
    return 'TRANSITION';
  };

  const session = getActiveSession();
  const sessionColor: Record<string, string> = {
    LONDON_NY_OVERLAP: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    LONDON:            'text-blue-400 bg-blue-500/10 border-blue-500/30',
    NY:                'text-teal-400 bg-teal-500/10 border-teal-500/30',
    ASIA:              'text-rose-400 bg-rose-500/10 border-rose-500/30',
    TRANSITION:        'text-slate-400 bg-white/5 border-white/10',
  };

  return (
    <div className="space-y-4">

      {/* ── HEADER ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-black/40 border border-white/5 rounded-2xl p-6 backdrop-blur-xl">
        <div>
          <h2 className="text-2xl font-display font-bold text-white flex items-center gap-3">
            <Globe className="text-indigo-400" /> Horario de Operación
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Sincronización global de mercados · EURUSD Scalping
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Sesión activa */}
          <span className={`text-xs font-bold px-3 py-1 rounded-full border ${sessionColor[session]}`}>
            {session.replace('_', ' ')}
          </span>

          {/* UTC */}
          <div className="text-right">
            <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-0.5">UTC / GMT</p>
            <div className="text-2xl font-mono font-bold text-white flex items-center gap-2">
              <Clock className="text-emerald-400" size={20} />
              {currentTime.toLocaleTimeString('en-GB', { timeZone: 'UTC' })}
            </div>
          </div>

          {/* XM Broker */}
          <div className="text-right">
            <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-0.5">🏦 XM Broker (EET)</p>
            <div className="text-2xl font-mono font-bold text-amber-300">
              {tzTime('Europe/Athens')}
            </div>
          </div>

          {/* Venezuela */}
          <div className="text-right">
            <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-0.5">🇻🇪 Venezuela</p>
            <div className="text-2xl font-mono font-bold text-indigo-300">
              {tzTime('America/Caracas')}
            </div>
          </div>
        </div>
      </div>

      {/* ── PESTAÑA DESPLEGABLE: RELOJES POR PAÍS ── */}
      <div className="bg-black/40 border border-white/5 rounded-2xl backdrop-blur-xl overflow-hidden">
        <button
          onClick={() => setShowZones(v => !v)}
          className="w-full flex items-center justify-between px-6 py-3 text-sm font-bold text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
        >
          <span className="flex items-center gap-2">
            <Clock size={16} className="text-indigo-400" />
            Horas por País
          </span>
          {showZones ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showZones && (
          <div className="px-6 pb-5 pt-1 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-white/5">
            {TIMEZONES.map(z => (
              <div key={z.tz} className="bg-white/5 rounded-xl p-3 border border-white/5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">{z.flag}</span>
                  <span className="text-xs font-bold text-slate-300">{z.label}</span>
                </div>
                <div className="text-xl font-mono font-bold text-white">
                  {tzTime(z.tz)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">{z.offset}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── BANNER AVISO PROTECCIÓN SOBERANA EUR/USD ── */}
      {!isEurusdOpen ? (
        <div className="bg-rose-950/40 border border-rose-500/40 rounded-2xl p-5 backdrop-blur-xl flex items-start gap-4 shadow-lg shadow-rose-950/20">
          <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 shrink-0 mt-0.5">
            <AlertTriangle size={24} />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                🔒 CANDADO C1 ACTIVO · SISTEMA CERRADO
              </span>
              <span className="text-xs text-rose-200/80 font-mono">
                EUR/USD SCALPING PROTEGIDO
              </span>
            </div>
            <h3 className="text-base font-bold text-white">
              Sesión Tokio / Asia Bloqueada por Protección Institucional
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              El motor algorítmico mantiene la compuerta de ejecución cerrada durante el bloque nocturno de Asia (<strong className="text-rose-300">20:00 – 07:00 UTC</strong>). Esta barrera previene operaciones en horarios de bajo volumen, manipulación de liquidez y spreads ensanchados del broker. La reapertura automática se activa al campanazo de <strong className="text-emerald-300">Londres (07:00 UTC)</strong>.
            </p>
            <p className="text-[11px] text-slate-400 italic pt-1 border-t border-rose-500/20 mt-2">
              ℹ️ <strong>Nota de Expansión Multimercado:</strong> Este candado rige para EUR/USD. Futuros activos asiáticos (e.g. USD/JPY, Nikkei) operarán en su propio horario nativo nocturno correspondiente.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-2xl p-4 backdrop-blur-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <Activity size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                🟢 VENTANA SOBERANA OPERATIVA (07:00 – 20:00 UTC)
              </p>
              <p className="text-xs text-slate-300">
                EUR/USD operando en su hábitat natural (Londres / NYSE). Spreads óptimos y confluencia activa.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── GRID PRINCIPAL ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Estado de Mercados */}
        <div className="lg:col-span-2 space-y-4">

          {/* Barras de mercado */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-6 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
              <Activity className="text-blue-400" size={20} /> Estado de Mercados (UTC)
            </h3>
            <div className="space-y-4">
              {MARKETS.map(market => {
                const open = isInWindow(market.start, market.end);
                const isAsia = market.id === 'asia';
                return (
                  <div key={market.id} className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${getStatusColor(open)} ${open ? 'animate-pulse' : ''}`} />
                        <span className="font-bold text-white text-sm">{market.name}</span>
                        {open && <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full border border-emerald-500/20 font-bold">ABIERTO</span>}
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        {isAsia ? '23:00 – 07:00 UTC' : `${fmtUTC(market.start)} – ${fmtUTC(market.end)} UTC`}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden relative">
                      {/* Segmento principal */}
                      <div
                        className={`absolute h-full bg-gradient-to-r ${market.color} opacity-50`}
                        style={barStyle(market.start, market.end)}
                      />
                      {/* Asia: segmento de medianoche a 07:00 */}
                      {isAsia && (
                        <div
                          className={`absolute h-full bg-gradient-to-r ${market.color} opacity-50`}
                          style={barStyleNight(market.start)}
                        />
                      )}
                      {/* Aguja de hora actual */}
                      {open && (
                        <div
                          className="absolute h-full w-0.5 bg-white shadow-[0_0_8px_white] z-10"
                          style={{ left: `${needlePos}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Eje de tiempo */}
              <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-2 border-t border-white/5 mt-2">
                <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
              </div>
            </div>
          </div>

          {/* Solapamientos */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-6 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
              <TrendingUp className="text-amber-400" size={20} /> Solapamientos de Alta Liquidez
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Máximo volumen institucional. El sistema prioriza señales en estas ventanas.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {OVERLAPS.map((o, i) => {
                const active = isInWindow(o.start, o.end);
                return (
                  <div key={i} className={`p-3 rounded-xl border transition-all ${active ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/5 border-white/5'}`}>
                    <div className="flex justify-between items-start mb-1">
                      <span className={`text-xs font-bold leading-tight ${active ? 'text-amber-400' : 'text-slate-300'}`}>{o.name}</span>
                      {active && <span className="text-[9px] bg-amber-500 text-black px-1.5 py-0.5 rounded-full font-bold animate-pulse ml-1 shrink-0">ACTIVO</span>}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">{fmtUTC(o.start)} – {fmtUTC(o.end)} UTC</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── COLUMNA DERECHA: EURUSD SCALPING ── */}
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-indigo-900/40 to-blue-900/40 border border-indigo-500/20 rounded-2xl p-5 backdrop-blur-xl">
            <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              <Building2 className="text-indigo-400" size={18} /> Zonas Clave EURUSD M5
            </h3>
            <div className="space-y-4">
              {EURUSD_ZONES.map((z, i) => (
                <div key={i} className={`space-y-1 ${i < EURUSD_ZONES.length - 1 ? 'pb-3 border-b border-white/5' : ''}`}>
                  <h4 className={`text-xs font-bold ${z.color}`}>{z.title}</h4>
                  <p className="text-[10px] text-slate-400 font-mono">{z.time}</p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{z.desc}</p>
                </div>
              ))}
            </div>

            {/* Sesión activa ahora */}
            <div className="mt-4 p-3 bg-black/40 rounded-lg border border-white/10">
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">Sesión activa ahora</p>
              <p className={`text-sm font-bold ${sessionColor[session].split(' ')[0]}`}>
                {session === 'LONDON_NY_OVERLAP' && '⚡ LONDON + NYSE — Máxima liquidez'}
                {session === 'LONDON'            && '🔵 LONDON — Breakout activo'}
                {session === 'NY'               && '🟢 NY — Sesión americana'}
                {session === 'ASIA'             && '🔴 ASIA — Bloqueado por SessionGuard'}
                {session === 'TRANSITION'       && '⚪ TRANSICIÓN — Baja liquidez'}
              </p>
            </div>
          </div>

          {/* Nota del broker */}
          <div className="bg-black/40 border border-amber-500/10 rounded-2xl p-4 backdrop-blur-xl">
            <h4 className="text-xs font-bold text-amber-400 mb-2 flex items-center gap-1">
              <Info size={13} /> Hora Terminal XM
            </h4>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              XM Global usa <strong className="text-white">EET (Europe/Athens)</strong> — UTC+2 en invierno, UTC+3 en verano (DST).
              Los timestamps de tus logs de MT5 están en esta zona.
            </p>
            <div className="mt-2 font-mono text-lg font-bold text-amber-300">
              {tzTime('Europe/Athens')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
