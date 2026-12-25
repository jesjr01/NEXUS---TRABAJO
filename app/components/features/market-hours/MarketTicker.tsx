'use client';
import React, { useState, useEffect } from 'react';
import { Clock, Activity } from 'lucide-react';

// Solapamientos en UTC real (alineados con SessionEngineV1 y SessionGuard)
const OVERLAPS = [
  { name: 'Londres + NYSE  (EURUSD Máxima Liquidez)', start: 12, end: 17 },
  { name: 'Madrid + Londres',                          start: 7,  end: 16 },
  { name: 'Madrid + NYSE',                             start: 13, end: 16 },
];

export function MarketTicker() {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const utcH   = currentTime.getUTCHours();
  const utcDec = utcH + currentTime.getUTCMinutes() / 60;

  const activeOverlaps = OVERLAPS.filter(o => utcDec >= o.start && utcDec < o.end);

  const tzTime = (tz: string) =>
    currentTime.toLocaleTimeString('es-VE', {
      timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });

  return (
    <div className="w-full bg-black/60 border-b border-white/5 backdrop-blur-md px-4 py-2 flex items-center justify-between z-10 relative gap-4 flex-wrap">

      {/* Estado de solapamiento */}
      <div className="flex items-center gap-3 overflow-hidden">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">
          <Activity size={13} className="text-indigo-400" /> EURUSD:
        </div>
        {activeOverlaps.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 animate-pulse">
              ALTA LIQUIDEZ
            </span>
            <span className="text-xs text-slate-300 truncate hidden sm:block">
              {activeOverlaps[0].name}
            </span>
          </div>
        ) : (
          <span className="text-xs font-bold text-slate-500 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
            VOLUMEN ESTÁNDAR
          </span>
        )}
      </div>

      {/* Relojes */}
      <div className="flex items-center gap-3 text-xs font-mono shrink-0 flex-wrap justify-end">

        {/* Venezuela */}
        <div className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
          <span className="text-sm">🇻🇪</span>
          <span className="text-indigo-300 font-bold">{tzTime('America/Caracas')}</span>
        </div>

        {/* XM Broker EET */}
        <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg">
          <span className="text-sm">🏦</span>
          <span className="text-amber-300 font-bold">{tzTime('Europe/Athens')}</span>
          <span className="text-[9px] text-amber-500/70 hidden md:block">EET</span>
        </div>

        {/* UTC */}
        <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
          <Clock size={12} className="text-emerald-400" />
          <span className="text-slate-300 font-bold">
            {currentTime.toLocaleTimeString('en-GB', { timeZone: 'UTC' })}
          </span>
          <span className="text-[9px] text-slate-500 hidden md:block">UTC</span>
        </div>

      </div>
    </div>
  );
}
