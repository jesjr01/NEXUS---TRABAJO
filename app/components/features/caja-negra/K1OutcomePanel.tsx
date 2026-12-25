'use client';

import React, { useMemo, useState } from 'react';
import { Target, ChevronDown, ChevronUp, Award, AlertTriangle, TrendingUp } from 'lucide-react';
import type {
  K1NeuronCode,
  K1OutcomeAnalysisPayload,
  K1PillarKey,
  PillarStance,
} from '@/app/api/caja_negra/K1OutcomeAnalyzer';

interface K1OutcomePanelProps {
  data: K1OutcomeAnalysisPayload | null;
}

const NEURON_TABS: Array<{ key: K1NeuronCode | 'GLOBAL_K1'; label: string }> = [
  { key: 'GLOBAL_K1', label: 'Global K1' },
  { key: 'N-01', label: 'N-01 TrendCont' },
  { key: 'N-02', label: 'N-02 Reversión' },
  { key: 'N-03', label: 'N-03 Pullback' },
  { key: 'N-04', label: 'N-04 Rebote' },
  { key: 'N-05', label: 'N-05 Ruptura' },
];

const PILLAR_KEYS: Array<{ key: K1PillarKey; short: string }> = [
  { key: 'trendH1', short: 'TH1' },
  { key: 'dirH1', short: 'DH1' },
  { key: 'trendM15', short: 'T15' },
  { key: 'trendM5', short: 'T5' },
  { key: 'dirM15', short: 'D15' },
  { key: 'dirM5', short: 'D5' },
  { key: 'dirMicro', short: 'MIC' },
  { key: 'trigger', short: 'TRG' },
];

function stanceBadgeCls(st: PillarStance): string {
  switch (st) {
    case 'FAVOR':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'CONTRA':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'LATERAL':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    default:
      return 'bg-slate-800/70 text-slate-500 border-white/10';
  }
}

function outcomeBadgeCls(out: string): string {
  switch (out) {
    case 'EXITO_25P':
      return 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50';
    case 'BUENA':
      return 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50';
    case 'PRODUCTIVA':
      return 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40';
    case 'CORTA':
      return 'bg-amber-500/20 text-amber-200 border-amber-400/40';
    case 'PERDEDORA':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    default:
      return 'bg-slate-800 text-slate-300 border-white/10';
  }
}

export function K1OutcomePanel({ data }: K1OutcomePanelProps) {
  const [selectedNeuron, setSelectedNeuron] = useState<K1NeuronCode | 'GLOBAL_K1'>('GLOBAL_K1');
  const [finalFilter, setFinalFilter] = useState<'ALL' | 'EXECUTED' | 'BLOCKED'>('ALL');
  const [showEventsList, setShowEventsList] = useState(false);

  const summary = useMemo(() => {
    if (!data) return null;
    return selectedNeuron === 'GLOBAL_K1' ? data.global : data.byNeuron[selectedNeuron];
  }, [data, selectedNeuron]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    return data.events.filter((ev) => {
      if (selectedNeuron !== 'GLOBAL_K1' && !ev.neurons.includes(selectedNeuron)) return false;
      if (finalFilter === 'EXECUTED' && ev.finalStatus !== 'APROBADA') return false;
      if (finalFilter === 'BLOCKED' && ev.finalStatus === 'APROBADA') return false;
      return true;
    });
  }, [data, selectedNeuron, finalFilter]);

  if (!data || !summary) return null;

  const bucketTotal =
    summary.scaleBuckets.b0_5 +
    summary.scaleBuckets.b5_10 +
    summary.scaleBuckets.b10_15 +
    summary.scaleBuckets.b15_20 +
    summary.scaleBuckets.b20_25;

  return (
    <div className="p-4 rounded-xl border border-amber-500/30 bg-black/55 space-y-4">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
            <Target size={16} className="text-amber-400" />
            Evaluación Post-K1: Neuronas, Pilares a Favor y Recorrido Real (Escala hasta 25 Pips)
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
            Analiza cada evento aprobado por K1 ({data.totalK1Events} eventos · seg. máx. {data.maxFollowBars} velas M5 o +{data.capTargetPips}p) · Bitácora: {data.documentPath}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          {NEURON_TABS.map((t) => {
            const count =
              t.key === 'GLOBAL_K1'
                ? data.global.totalK1Approved
                : data.byNeuron[t.key].totalK1Approved;
            return (
              <button
                key={t.key}
                onClick={() => setSelectedNeuron(t.key)}
                className={`px-2.5 py-1 rounded-lg border transition-colors ${
                  selectedNeuron === t.key
                    ? 'bg-amber-500/25 text-amber-200 border-amber-400/50 font-bold'
                    : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* KPIs principales + Escala de Pips hasta 25p */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono">
        <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
          <span className="block text-[10px] text-slate-400">Aprobados K1 ({summary.code})</span>
          <span className="text-lg font-bold text-white">{summary.totalK1Approved}</span>
          <span className="block text-[10px] text-slate-400">{summary.evaluatedWithBars} con velas M5</span>
        </div>
        <div className="p-2.5 rounded-lg bg-emerald-950/25 border border-emerald-500/30">
          <span className="block text-[10px] text-slate-400">Productivas (&ge; +5p)</span>
          <span className="text-lg font-bold text-emerald-300">
            {summary.productiveCount} <span className="text-xs">({summary.productivePct}%)</span>
          </span>
          <span className="block text-[10px] text-emerald-200/75">&ge;10p: {summary.goodCount} · 25p: {summary.hit25Count}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-cyan-950/25 border border-cyan-500/30">
          <span className="block text-[10px] text-slate-400">MFE / MAE Medio</span>
          <span className="text-lg font-bold text-cyan-300">
            +{summary.avgMfePips ?? '—'}p <span className="text-rose-300 text-xs">/ -{summary.avgMaePips ?? '—'}p</span>
          </span>
          <span className="block text-[10px] text-slate-400">Escala máx. {data.capTargetPips}p</span>
        </div>
        <div className="p-2.5 rounded-lg bg-indigo-950/25 border border-indigo-500/30">
          <span className="block text-[10px] text-slate-400">Ejecutadas MT5</span>
          <span className="text-lg font-bold text-indigo-200">{summary.executedFinal}</span>
          <span className="block text-[10px] text-indigo-300">MFE medio: +{summary.avgMfeExecuted ?? '—'}p</span>
        </div>
        <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/25">
          <span className="block text-[10px] text-slate-400">Frenadas K2 / C7</span>
          <span className="text-lg font-bold text-rose-300">{summary.blockedK2C7}</span>
          <span className="block text-[10px] text-rose-200/80">MFE medio: +{summary.avgMfeBlocked ?? '—'}p</span>
        </div>
        <div className="p-2.5 rounded-lg bg-black/40 border border-amber-500/25">
          <span className="block text-[10px] text-amber-300 mb-1">Escala alcance (0–25p+)</span>
          <div className="space-y-0.5 text-[10px]">
            <div className="flex justify-between"><span>20–25p+:</span><strong className="text-fuchsia-300">{summary.scaleBuckets.b20_25}</strong></div>
            <div className="flex justify-between"><span>10–20p:</span><strong className="text-emerald-300">{summary.scaleBuckets.b10_15 + summary.scaleBuckets.b15_20}</strong></div>
            <div className="flex justify-between"><span>5–10p:</span><strong className="text-cyan-300">{summary.scaleBuckets.b5_10}</strong></div>
            <div className="flex justify-between"><span>&lt;5p ({bucketTotal > 0 ? Math.round((summary.scaleBuckets.b0_5 / bucketTotal) * 100) : 0}%):</span><strong className="text-rose-300">{summary.scaleBuckets.b0_5}</strong></div>
          </div>
        </div>
      </div>

      {/* Matriz de Pilares a Favor vs En Contra (Trend H1/M15/M5 + Dirección 15M/5M/Micro + Trigger) */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <TrendingUp size={13} className="text-cyan-400" />
          Presencia y Rendimiento de cada Pilar en Aprobaciones ({summary.label})
        </div>
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/35">
          <table className="w-full text-left border-collapse text-[11px] font-mono">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                <th className="px-3 py-2">Pilar / Contexto</th>
                <th className="px-3 py-2">% A Favor</th>
                <th className="px-3 py-2">% En Contra</th>
                <th className="px-3 py-2">% Lateral / Neutral</th>
                <th className="px-3 py-2">MFE cuando A FAVOR</th>
                <th className="px-3 py-2">MFE cuando EN CONTRA</th>
                <th className="px-3 py-2">MFE cuando LATERAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {PILLAR_KEYS.map(({ key }) => {
                const p = summary.pillars[key];
                const isDir = key.startsWith('dir');
                return (
                  <tr key={key} className="hover:bg-white/[0.02]">
                    <td className="px-3 py-2 font-bold text-white whitespace-nowrap">
                      {p.label}
                      {isDir && (
                        <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 font-normal">
                          Monitoreo
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-300 font-bold w-10">{p.favorPct}%</span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-400" style={{ width: `${p.favorPct}%` }} />
                        </div>
                        <span className="text-[10px] text-slate-400">({p.favorCount}/{p.totalWithData})</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="text-rose-300 font-bold">{p.contraPct}%</span>{' '}
                      <span className="text-[10px] text-slate-400">({p.contraCount})</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="text-amber-300 font-bold">{p.lateralPct}%</span>{' '}
                      <span className="text-[10px] text-slate-400">({p.lateralCount})</span>
                    </td>
                    <td className="px-3 py-2">
                      {p.avgMfeWhenFavor != null ? (
                        <span className="text-emerald-300 font-bold">
                          +{p.avgMfeWhenFavor}p{' '}
                          <span className="text-[10px] text-slate-400 font-normal">({p.winRateFavorPct ?? 0}% &ge;5p)</span>
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {p.avgMfeWhenContra != null ? (
                        <span className="text-rose-300 font-bold">
                          +{p.avgMfeWhenContra}p{' '}
                          <span className="text-[10px] text-slate-400 font-normal">({p.winRateContraPct ?? 0}% &ge;5p)</span>
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {p.avgMfeWhenLateral != null ? (
                        <span className="text-amber-200">+{p.avgMfeWhenLateral}p</span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ranking de Combinaciones Ganadoras vs Perdedoras */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px] font-mono">
        <div className="p-3 rounded-lg border border-emerald-500/25 bg-emerald-950/10 space-y-2">
          <div className="text-emerald-300 font-bold flex items-center gap-1.5 uppercase text-[10px]">
            <Award size={13} /> Combinaciones Más Ganadoras (Aprobaciones K1)
          </div>
          {data.topWinningCombos.length === 0 ? (
            <div className="text-slate-500 text-[10px]">Aún sin suficientes eventos evaluados.</div>
          ) : (
            <div className="space-y-1.5">
              {data.topWinningCombos.map((c) => (
                <div key={c.signature} className="p-2 rounded bg-black/40 border border-white/5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-emerald-200 font-bold">{c.winRatePct}% productiva ({c.productiveCount}/{c.count})</span>
                    <span className="text-cyan-300">MFE +{c.avgMfePips}p · MAE -{c.avgMaePips}p · [{c.neurons.join(',')}]</span>
                  </div>
                  <div className="text-[10px] text-slate-300">{c.shortLabel}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-3 rounded-lg border border-rose-500/25 bg-rose-950/10 space-y-2">
          <div className="text-rose-300 font-bold flex items-center gap-1.5 uppercase text-[10px]">
            <AlertTriangle size={13} /> Combinaciones Más Perdedoras / Riesgosas
          </div>
          {data.topLosingCombos.length === 0 ? (
            <div className="text-slate-500 text-[10px]">Sin combinaciones perdedoras registradas aún.</div>
          ) : (
            <div className="space-y-1.5">
              {data.topLosingCombos.map((c) => (
                <div key={c.signature} className="p-2 rounded bg-black/40 border border-white/5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-rose-300 font-bold">{c.winRatePct}% productiva ({c.productiveCount}/{c.count})</span>
                    <span className="text-slate-300">MFE +{c.avgMfePips}p · MAE -{c.avgMaePips}p · [{c.neurons.join(',')}]</span>
                  </div>
                  <div className="text-[10px] text-slate-300">{c.shortLabel}</div>
                  {c.contraPillars.length > 0 && (
                    <div className="text-[10px] text-rose-300/90">En contra de: {c.contraPillars.join(', ')}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lista Detallada Colapsable por Evento K1 */}
      <div className="border-t border-white/10 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => setShowEventsList((v) => !v)}
            className="text-xs font-mono font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1.5"
          >
            {showEventsList ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showEventsList ? 'Ocultar' : 'Ver'} Detalle Evento por Evento K1 ({filteredEvents.length})
          </button>
          {showEventsList && (
            <div className="flex items-center gap-1.5 text-[10px] font-mono">
              {([
                { k: 'ALL', l: 'Todos K1' },
                { k: 'EXECUTED', l: 'Solo MT5 Aprobadas' },
                { k: 'BLOCKED', l: 'Frenadas K2/C7' },
              ] as const).map((f) => (
                <button
                  key={f.k}
                  onClick={() => setFinalFilter(f.k)}
                  className={`px-2 py-0.5 rounded border ${
                    finalFilter === f.k
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/50'
                      : 'bg-black/40 text-slate-400 border-white/10'
                  }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
          )}
        </div>

        {showEventsList && (
          <div className="mt-3 overflow-x-auto max-h-80 overflow-y-auto rounded-lg border border-white/10">
            <table className="w-full text-left border-collapse text-[11px] font-mono">
              <thead className="sticky top-0 bg-slate-950/95">
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                  <th className="px-2.5 py-2">Hora UTC</th>
                  <th className="px-2.5 py-2">Neurona / Dir</th>
                  <th className="px-2.5 py-2">Capa Final</th>
                  <th className="px-2.5 py-2">Recorrido (MFE / MAE)</th>
                  <th className="px-2.5 py-2">Pilares (TH1 · DH1 · T15 · T5 · D15 · D5 · MIC · TRG)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredEvents.slice(0, 100).map((ev) => (
                  <tr key={ev.tickKey} className="hover:bg-white/[0.03]">
                    <td className="px-2.5 py-1.5 text-slate-300 whitespace-nowrap">
                      {ev.timestampIso.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <span className="text-white font-bold">{ev.neurons.join('+') || 'K1'}</span>{' '}
                      <span className={ev.action === 'BUY' ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                        {ev.action}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <span className={ev.finalStatus === 'APROBADA' ? 'text-emerald-300 font-bold' : 'text-rose-300'}>
                        {ev.finalStatus} ({ev.decisionLayer})
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold mr-1.5 ${outcomeBadgeCls(ev.outcome)}`}>
                        +{ev.mfePips ?? '?'}p / -{ev.maePips ?? '?'}p
                      </span>
                      <span className="text-[10px] text-slate-400">
                        ({ev.barsTracked}v · {ev.endReason})
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex flex-wrap gap-1">
                        {PILLAR_KEYS.map(({ key, short }) => {
                          const ps = ev.pillars[key];
                          return (
                            <span
                              key={key}
                              title={`${short}: ${ps.raw} (${ps.stance})`}
                              className={`px-1 py-0.5 rounded border text-[9px] ${stanceBadgeCls(ps.stance)}`}
                            >
                              {short}:{ps.stance === 'FAVOR' ? '✓' : ps.stance === 'CONTRA' ? '✕' : ps.stance === 'LATERAL' ? '~' : '?'}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
