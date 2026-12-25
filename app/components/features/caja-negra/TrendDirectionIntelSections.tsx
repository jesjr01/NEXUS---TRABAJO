'use client';

import React, { useState } from 'react';
import {
  Activity,
  Compass,
  Flame,
  Gauge,
  GitBranch,
  History,
  Layers,
  Radar,
  RotateCcw,
  Split,
  Timer,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  TDComboSummaryRow,
  TDCouplingStatus,
  TDDivergenceGroupStat,
  TDIndividualPillarStats,
  TDLivePillarSnapshot,
  TDPillarEventRecord,
  TrendDirectionIntelligencePayload,
} from '@/app/api/caja_negra/TrendDirectionIntelligence';

function biasBadge(canonical: string): string {
  if (canonical === 'BULL') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  if (canonical === 'BEAR') return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  return 'bg-amber-500/15 text-amber-200 border-amber-500/30';
}

function couplingBadge(status: TDCouplingStatus): { cls: string; text: string } {
  switch (status) {
    case 'EXPANSION_FUERTE':
      return { cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50', text: 'EXPANSIÓN FUERTE' };
    case 'ACOPLADO_SIGUIENDO':
      return { cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40', text: 'ACOPLADO SIGUIENDO' };
    case 'DENTRO_EN_RETROCESO':
      return { cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40', text: 'EN RETROCESO' };
    case 'DESACOPLADO_EN_CONTRA':
      return { cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', text: 'DESACOPLADO CONTRA' };
    case 'NUNCA_LA_SIGUIO':
      return { cls: 'bg-rose-950/60 text-rose-300 border-rose-500/40', text: 'NUNCA LA SIGUIÓ' };
    case 'RUIDO_CORTO':
      return { cls: 'bg-slate-800 text-slate-300 border-white/15', text: 'RUIDO CORTO (<3p)' };
    default:
      return { cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40', text: 'EN EVALUACIÓN' };
  }
}

function formatUtcShort(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  return iso.slice(5, 19).replace('T', ' ');
}

function formatNullable(v: number | null | undefined, suffix = ''): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${v}${suffix}`;
}

function PillarLiveCard({ snap }: { snap: TDLivePillarSnapshot | null }) {
  if (!snap) {
    return (
      <div className="p-3 rounded-lg border border-white/10 bg-black/40 text-xs font-mono text-slate-500">
        Sin datos disponibles
      </div>
    );
  }

  const exhausted = Boolean(snap.exhausted);
  return (
    <div
      className={`p-3 rounded-lg border space-y-1.5 font-mono transition-colors ${
        snap.canonical === 'BULL'
          ? 'border-emerald-500/30 bg-emerald-950/15'
          : snap.canonical === 'BEAR'
            ? 'border-rose-500/30 bg-rose-950/15'
            : 'border-amber-500/25 bg-amber-950/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-200">{snap.label}</span>
        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${biasBadge(snap.canonical)}`}>
          {snap.directionRaw}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300">
        {snap.phaseOrState && (
          <span className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10">{snap.phaseOrState}</span>
        )}
        {snap.strengthClass && (
          <span className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 text-cyan-300">
            Fza: {snap.strengthClass}
          </span>
        )}
        {snap.score != null && <span className="text-slate-300">sc={snap.score}</span>}
        {snap.adx != null && <span className="text-slate-400">ADX={snap.adx}</span>}
        {snap.er != null && <span className="text-slate-400">ER={snap.er}</span>}
        {snap.clear != null && (
          <span className={snap.clear ? 'text-emerald-300' : 'text-slate-400'}>
            clr={snap.clear ? 'SI' : 'NO'}
          </span>
        )}
        {snap.ageCandles != null && <span className="text-slate-400">edad={snap.ageCandles}v</span>}
        {snap.run != null && <span className="text-amber-300">run={snap.run}</span>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-0.5 border-t border-white/5">
        <span className={exhausted ? 'text-amber-300 font-bold flex items-center gap-1' : 'text-slate-400'}>
          {exhausted && <Flame size={11} className="text-amber-400" />}
          Agot.: {snap.exhaustionLabel || (exhausted ? 'AGOTADO' : 'NORMAL')}
        </span>
        <span className="text-slate-500">
          {snap.source === 'C5_LIVE' ? 'C5' : 'REP'}
          {snap.isDiagnosticOnly ? '·Diag' : ''} · {formatUtcShort(snap.timeIso)}
        </span>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* BLOQUE 1: ESTADO EN VIVO — LÍNEA TREND + LÍNEA DIRECCIÓN + CONTRASTES      */
/* ─────────────────────────────────────────────────────────────────────────── */
export function IntelLiveBoardSection({
  intel,
}: {
  intel: TrendDirectionIntelligencePayload;
}) {
  const { liveBoard } = intel;
  return (
    <div className="p-4 rounded-xl border border-cyan-500/30 bg-black/50 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-cyan-200 flex items-center gap-2">
            <Compass size={16} className="text-cyan-400" />
            Bloque 1 — Estado en Vivo: Línea de Trend vs Línea de Dirección
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Lectura simultánea por temporalidad (fuerza, fase, ADX/ER, agotamiento) y contraste directo entre contextos.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {liveBoard.currentPrice != null && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 text-white">
              EURUSD: <strong>{liveBoard.currentPrice.toFixed(5)}</strong>
            </span>
          )}
          <span className={`px-2.5 py-1 rounded-lg border font-bold ${biasBadge(liveBoard.contrasts.dominantBias)}`}>
            Sesgo Dominante: {liveBoard.contrasts.dominantBias} ({liveBoard.contrasts.alignedBullCount}B / {liveBoard.contrasts.alignedBearCount}S / {liveBoard.contrasts.neutralCount}N)
          </span>
        </div>
      </div>

      {/* Línea 1: Trend */}
      <div className="space-y-2">
        <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 font-bold flex items-center gap-1.5">
          <TrendingUp size={13} /> Línea de Trend (H1 · M15 · M5)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <PillarLiveCard snap={liveBoard.trendLine.h1} />
          <PillarLiveCard snap={liveBoard.trendLine.m15} />
          <PillarLiveCard snap={liveBoard.trendLine.m5} />
        </div>
      </div>

      {/* Línea 2: Dirección + Micro */}
      <div className="space-y-2">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 font-bold flex items-center gap-1.5">
          <Activity size={13} /> Línea de Dirección (H1 · M15 · M5 · Micro M5)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <PillarLiveCard snap={liveBoard.directionLine.h1} />
          <PillarLiveCard snap={liveBoard.directionLine.m15} />
          <PillarLiveCard snap={liveBoard.directionLine.m5} />
          <PillarLiveCard snap={liveBoard.directionLine.micro} />
        </div>
      </div>

      {/* Franja de Contrastes */}
      <div className="p-3 rounded-lg border border-indigo-500/25 bg-indigo-950/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-3 text-slate-200">
          <span>
            1H: <strong className="text-sky-300">{liveBoard.contrasts.h1Relation}</strong>
          </span>
          <span>
            15M: <strong className="text-cyan-300">{liveBoard.contrasts.m15Relation}</strong>
          </span>
          <span>
            5M: <strong className="text-emerald-300">{liveBoard.contrasts.m5Relation}</strong>
          </span>
          <span>
            Micro↔Dir5M: <strong className="text-amber-300">{liveBoard.contrasts.microVsDir5m}</strong>
          </span>
        </div>
        <div className="text-[11px] text-amber-200 font-semibold">
          Régimen 1H: {liveBoard.contrasts.h1RegimeNote}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* BLOQUE 2: SEGUIMIENTO VIVO FRENTE AL PRECIO + LATENCIA / LIDERAZGO          */
/* ─────────────────────────────────────────────────────────────────────────── */
export function IntelCouplingAndSpeedSection({
  intel,
}: {
  intel: TrendDirectionIntelligencePayload;
}) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Izquierda (7 cols): Seguimiento en vivo frente al precio */}
      <div className="xl:col-span-7 p-4 rounded-xl border border-emerald-500/25 bg-black/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-emerald-300 flex items-center gap-2">
              <Radar size={16} />
              Bloque 2A — Seguimiento Vivo Frente al Precio (¿Está acoplado o tardío?)
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Cuándo inició cada pilar activo, cuántos pips ya había corrido el swing antes de detectarlo y si el precio lo siguió.
            </div>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-200">
            {intel.activePillarTrackers.length} pilares activos
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <th className="py-2 pr-2">Pilar</th>
                <th className="py-2 px-2">Sesgo</th>
                <th className="py-2 px-2">Inicio UTC</th>
                <th className="py-2 px-2">Previo Swing</th>
                <th className="py-2 px-2">Acopló en</th>
                <th className="py-2 px-2">MFE / MAE / Neto</th>
                <th className="py-2 pl-2">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {intel.activePillarTrackers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Todos los pilares están en LATERAL/NEUTRAL en este instante.
                  </td>
                </tr>
              ) : (
                intel.activePillarTrackers.map(tr => {
                  const cp = couplingBadge(tr.couplingStatus);
                  return (
                    <tr key={tr.eventId} className="hover:bg-white/[0.02]">
                      <td className="py-2 pr-2 font-bold text-white whitespace-nowrap">{tr.label}</td>
                      <td className="py-2 px-2">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${biasBadge(tr.bias)}`}>
                          {tr.bias}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-slate-300 whitespace-nowrap">
                        {formatUtcShort(tr.startIso)}
                        <span className="block text-[10px] text-slate-500">
                          px {tr.startPrice.toFixed(5)} · {tr.durationMinutes}m ({tr.durationNativeBars}v)
                        </span>
                      </td>
                      <td className="py-2 px-2 text-amber-200 whitespace-nowrap">
                        {tr.preMovePips}p
                        <span className="block text-[10px] text-slate-500">{tr.barsFromSwingOrigin}v antes</span>
                      </td>
                      <td className="py-2 px-2 text-cyan-200 whitespace-nowrap">
                        {tr.coupled
                          ? `${formatNullable(tr.timeToCoupleMin, 'm')} (${formatNullable(tr.barsToCoupleNative, 'v')})`
                          : 'Aún no (3p)'}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span className="text-emerald-300">+{tr.mfePips}p</span> /{' '}
                        <span className="text-rose-300">-{tr.maePips}p</span> /{' '}
                        <strong className={tr.netPips >= 0 ? 'text-white' : 'text-rose-300'}>
                          {tr.netPips >= 0 ? `+${tr.netPips}p` : `${tr.netPips}p`}
                        </strong>
                      </td>
                      <td className="py-2 pl-2">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${cp.cls}`}>
                          {cp.text}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Derecha (5 cols): Velocidad de reacción y liderazgo en olas */}
      <div className="xl:col-span-5 p-4 rounded-xl border border-amber-500/25 bg-black/50 space-y-3">
        <div>
          <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Timer size={16} />
            Bloque 2B — Velocidad de Reacción y Quién Lleva la Batuta
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            En cada ola multi-pilar, cuántas veces reaccionó primero y cuántos minutos/velas M5 tardaron los demás en seguirle.
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <th className="py-2 pr-2">Pilar</th>
                <th className="py-2 px-2">Olas</th>
                <th className="py-2 px-2">Lideró</th>
                <th className="py-2 px-2">Retraso Prom</th>
                <th className="py-2 pl-2">Mediana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {intel.speedStats.map(sp => (
                <tr key={sp.pillar} className="hover:bg-white/[0.02]">
                  <td className="py-1.5 pr-2 font-bold text-white whitespace-nowrap">{sp.label}</td>
                  <td className="py-1.5 px-2 text-slate-300">{sp.appearancesInWaves}</td>
                  <td className="py-1.5 px-2 text-amber-300 font-bold">
                    {sp.timesLedWave} <span className="text-[10px] text-slate-400">({sp.ledWavePct}%)</span>
                  </td>
                  <td className="py-1.5 px-2 text-cyan-200 whitespace-nowrap">
                    {formatNullable(sp.avgDelayFromLeaderMin, 'm')}{' '}
                    <span className="text-[10px] text-slate-500">({formatNullable(sp.avgDelayFromLeaderM5Bars, 'v M5')})</span>
                  </td>
                  <td className="py-1.5 pl-2 text-slate-300">{formatNullable(sp.medianDelayMin, 'm')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Últimas olas en cascada */}
        {intel.recentReactionWaves.length > 0 && (
          <div className="pt-2 border-t border-white/5 space-y-1.5">
            <div className="text-[10px] font-mono uppercase text-slate-400">Últimas Olas de Reacción en Cascada:</div>
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {intel.recentReactionWaves.slice(0, 6).map(w => (
                <div key={w.waveId} className="p-2 rounded bg-black/50 border border-white/10 text-[11px] font-mono space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-300">
                      <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold mr-1.5 ${biasBadge(w.bias)}`}>{w.bias}</span>
                      Líder: <strong className="text-amber-300">{w.leaderLabel}</strong> ({formatUtcShort(w.startIso)})
                    </span>
                    <span className="text-emerald-300 font-bold">+{w.maxPipsInWave}p · {w.durationMin}m</span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex flex-wrap gap-1.5">
                    {w.steps.map((st, idx) => (
                      <span key={`${w.waveId}-${st.pillar}-${idx}`} className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/5">
                        {st.label} <strong className="text-cyan-300">+{st.offsetMin}m</strong>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* BLOQUE 3: RENDIMIENTO INDIVIDUAL · COMBINACIONES · DIVERGENCIAS · REVERSIÓN */
/* ─────────────────────────────────────────────────────────────────────────── */
export function IntelAnalyticsMatrixSection({
  intel,
}: {
  intel: TrendDirectionIntelligencePayload;
}) {
  const [subTab, setSubTab] = useState<'INDIVIDUAL' | 'COMBOS' | 'DIVERGENCE' | 'REVERSALS'>('INDIVIDUAL');

  const divH1 = intel.divergenceStats.filter(d => d.scope === 'H1_TREND_VS_DIR');
  const divCross = intel.divergenceStats.filter(d => d.scope === 'H1_VS_M15_M5');

  return (
    <div className="p-4 rounded-xl border border-indigo-500/30 bg-black/50 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <div className="text-sm font-bold text-indigo-200 flex items-center gap-2">
            <Gauge size={16} className="text-indigo-400" />
            Bloque 3 — Análisis Científico de Rendimiento, Combinaciones, Divergencias y Reversiones ({intel.timeframeScope})
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Contrasta la capacidad individual de cada pilar frente al refuerzo mutuo (2/3/4+ juntos), el arbitraje de conflictos H1 y los ciclos de reacción en giros.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          {([
            { id: 'INDIVIDUAL', label: '1. Individual & Fuerza', icon: Activity },
            { id: 'COMBOS', label: '2. Combinaciones (1 vs 2 vs 3+)', icon: Layers },
            { id: 'DIVERGENCE', label: `3. Divergencias (${intel.recentDivergences.length})`, icon: Split },
            { id: 'REVERSALS', label: `4. Patrones Reversión (${intel.recentReversals.length})`, icon: RotateCcw },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                subTab === id
                  ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50 font-bold'
                  : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'INDIVIDUAL' && (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-2">Pilar</th>
                  <th className="py-2 px-2">Eventos</th>
                  <th className="py-2 px-2">MFE Prom / Med</th>
                  <th className="py-2 px-2">MAE Prom</th>
                  <th className="py-2 px-2">% ≥3p / ≥6p / ≥10p</th>
                  <th className="py-2 px-2">Nunca Siguió</th>
                  <th className="py-2 px-2">Duración</th>
                  <th className="py-2 px-2">Buckets (&lt;3 / 3-5 / 6-9 / 10-13 / ≥15)</th>
                  <th className="py-2 pl-2">Normal vs Agotado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {intel.individualStats.map((st: TDIndividualPillarStats) => (
                  <tr key={st.pillar} className="hover:bg-white/[0.02]">
                    <td className="py-2 pr-2 font-bold text-white whitespace-nowrap">
                      {st.label}
                      <span className="block text-[10px] font-normal text-slate-500">
                        Previo: {formatNullable(st.avgPreMovePips, 'p')} · Acopla: {formatNullable(st.avgTimeToCoupleMin, 'm')}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-slate-200">{st.totalEvents}</td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <strong className="text-emerald-300">{formatNullable(st.avgMfePips, 'p')}</strong>{' '}
                      <span className="text-slate-400">/ {formatNullable(st.medianMfePips, 'p')}</span>
                    </td>
                    <td className="py-2 px-2 text-rose-300">{formatNullable(st.avgMaePips, 'p')}</td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span className="text-slate-200">{st.usable3pPct}%</span> /{' '}
                      <strong className="text-cyan-300">{st.usable6pPct}%</strong> /{' '}
                      <strong className="text-emerald-300">{st.strong10pPct}%</strong>
                    </td>
                    <td className="py-2 px-2 text-rose-300">
                      {st.neverFollowedCount} ({st.neverFollowedPct}%)
                    </td>
                    <td className="py-2 px-2 text-slate-300 whitespace-nowrap">
                      {formatNullable(st.avgDurationMin, 'm')}{' '}
                      <span className="text-[10px] text-slate-500">({formatNullable(st.avgDurationNativeBars, 'v')})</span>
                    </td>
                    <td className="py-2 px-2 text-[11px] text-slate-300 whitespace-nowrap">
                      {st.buckets.lt3p} / {st.buckets.p3_5} / <strong className="text-cyan-300">{st.buckets.p6_9}</strong> /{' '}
                      <strong className="text-emerald-300">{st.buckets.p10_13}</strong> /{' '}
                      <strong className="text-amber-300">{st.buckets.gte15p}</strong>
                    </td>
                    <td className="py-2 pl-2 text-[11px] whitespace-nowrap">
                      <span className="text-slate-200">{formatNullable(st.normalAvgMfePips, 'p')}</span> vs{' '}
                      <span className="text-amber-300">{formatNullable(st.exhaustedAvgMfePips, 'p')}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Desglose por fuerza */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {intel.individualStats
              .filter(s => s.byStrength.length > 0)
              .map(s => (
                <div key={`str-${s.pillar}`} className="p-2.5 rounded-lg border border-white/10 bg-black/40 text-[11px] font-mono space-y-1">
                  <div className="font-bold text-cyan-200">{s.label} — Por Fuerza</div>
                  {s.byStrength.slice(0, 4).map(bs => (
                    <div key={bs.strengthGroup} className="flex items-center justify-between text-slate-300">
                      <span className="truncate max-w-[140px]">{bs.strengthGroup} ({bs.count})</span>
                      <span>
                        <strong className="text-emerald-300">{formatNullable(bs.avgMfePips, 'p')}</strong> · {bs.usable6pPct}%≥6p
                      </span>
                    </div>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}

      {subTab === 'COMBOS' && (
        <div className="space-y-4">
          {/* Tarjetas comparativas TIER_1 vs TIER_2 vs TIER_3 vs TIER_4P */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {intel.tierStats.map((t: TDComboSummaryRow) => (
              <div key={t.key} className="p-3 rounded-lg border border-cyan-500/25 bg-cyan-950/15 font-mono space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-200">{t.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-slate-300">{t.eventsCount} tramos</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-bold text-emerald-300">+{t.avgMfePips}p</span>
                  <span className="text-[11px] text-slate-300">mediana {t.medianMfePips}p · MAE -{t.avgMaePips}p</span>
                </div>
                <div className="text-[11px] text-slate-300">
                  ≥3p: <strong>{t.usable3pPct}%</strong> · ≥6p: <strong className="text-cyan-300">{t.usable6pPct}%</strong> · ≥10p:{' '}
                  <strong className="text-emerald-300">{t.strong10pPct}%</strong>
                </div>
                <div className="text-[10px] text-slate-400">
                  A favor H1: {t.withH1Count} · En lateral H1: {t.lateralH1Count} · Dur prom: {t.avgDurationMin}m
                </div>
              </div>
            ))}
          </div>

          {/* Top combinaciones exactas */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-2">Combinación Exacta de Pilares</th>
                  <th className="py-2 px-2">Pilares</th>
                  <th className="py-2 px-2">Tramos</th>
                  <th className="py-2 px-2">MFE Prom / Med</th>
                  <th className="py-2 px-2">% ≥6p / ≥10p</th>
                  <th className="py-2 px-2">Bull / Bear</th>
                  <th className="py-2 px-2">Con H1 / Lateral</th>
                  <th className="py-2 pl-2">Duración</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {intel.comboStats.slice(0, 20).map(c => (
                  <tr key={c.key} className="hover:bg-white/[0.02]">
                    <td className="py-2 pr-2 font-bold text-white">{c.label}</td>
                    <td className="py-2 px-2 text-cyan-300">{c.pillarCount}</td>
                    <td className="py-2 px-2 text-slate-200">{c.eventsCount}</td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <strong className="text-emerald-300">+{c.avgMfePips}p</strong>{' '}
                      <span className="text-slate-400">/ {c.medianMfePips}p</span>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <strong className="text-cyan-300">{c.usable6pPct}%</strong> /{' '}
                      <strong className="text-emerald-300">{c.strong10pPct}%</strong>
                    </td>
                    <td className="py-2 px-2 text-slate-300">{c.bullCount}B / {c.bearCount}S</td>
                    <td className="py-2 px-2 text-slate-300">{c.withH1Count} / {c.lateralH1Count}</td>
                    <td className="py-2 pl-2 text-slate-400">{c.avgDurationMin}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'DIVERGENCE' && (
        <div className="space-y-4">
          {[
            { title: 'Divergencias Internas H1 (Trend 1H vs Dirección 1H)', list: divH1, colA: 'Ganó Dir 1H', colB: 'Ganó Trend 1H' },
            { title: 'H1 vs Contextos Rápidos (15M + 5M alineados)', list: divCross, colA: 'Ganó 15M+5M', colB: 'Ganó H1' },
          ].map(group => (
            <div key={group.title} className="space-y-2">
              <div className="text-xs font-mono font-bold text-amber-300 uppercase tracking-wider">{group.title}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                      <th className="py-2 pr-2">Escenario de Divergencia</th>
                      <th className="py-2 px-2">Casos</th>
                      <th className="py-2 px-2">{group.colA}</th>
                      <th className="py-2 px-2">{group.colB}</th>
                      <th className="py-2 px-2">Empate</th>
                      <th className="py-2 px-2">Prom Pips (A vs B)</th>
                      <th className="py-2 pl-2">Conclusión Dominante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {group.list.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-slate-500">Sin casos registrados en esta ventana.</td>
                      </tr>
                    ) : (
                      group.list.map((d: TDDivergenceGroupStat) => (
                        <tr key={`${d.scope}-${d.subtype}`} className="hover:bg-white/[0.02]">
                          <td className="py-2 pr-2 font-bold text-white">{d.label}</td>
                          <td className="py-2 px-2 text-slate-200">{d.totalCases}</td>
                          <td className="py-2 px-2 text-emerald-300 font-bold">
                            {d.dirOrLowerWon} ({d.dirOrLowerWinPct}%)
                          </td>
                          <td className="py-2 px-2 text-cyan-300 font-bold">
                            {d.trendOrH1Won} ({d.trendOrH1WinPct}%)
                          </td>
                          <td className="py-2 px-2 text-slate-400">{d.tieLateral}</td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            <span className="text-emerald-300">{formatNullable(d.avgPipsDirOrLower, 'p')}</span> vs{' '}
                            <span className="text-cyan-300">{formatNullable(d.avgPipsTrendOrH1, 'p')}</span>
                          </td>
                          <td className="py-2 pl-2 text-amber-200">{d.dominantInsight}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'REVERSALS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Latencia por pilar */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-2">
              <div className="text-xs font-mono font-bold text-cyan-300 flex items-center gap-1.5">
                <Zap size={13} /> Retraso por Pilar en Giros Reales (≥8 pips en M5)
              </div>
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                    <th className="py-1.5">Pilar</th>
                    <th className="py-1.5">Detectó ≤12v</th>
                    <th className="py-1.5">Lag Prom / Med</th>
                    <th className="py-1.5">Rápido ≤3v</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {intel.reversalLagStats.map(rl => (
                    <tr key={rl.pillar}>
                      <td className="py-1.5 font-bold text-white">{rl.label}</td>
                      <td className="py-1.5 text-slate-300">{rl.detectedWithin12vCount}/{rl.totalReversals} ({rl.detectedPct}%)</td>
                      <td className="py-1.5 text-amber-300">
                        {formatNullable(rl.avgLagM5Bars, 'v')} / {formatNullable(rl.medianLagM5Bars, 'v')}
                      </td>
                      <td className="py-1.5 text-emerald-300">{rl.within3BarsPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Firmas más repetidas */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-2">
              <div className="text-xs font-mono font-bold text-amber-300 flex items-center gap-1.5">
                <GitBranch size={13} /> Firmas Previas Más Frecuentes en Pivotes de Reversión
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto text-[11px] font-mono">
                {intel.topReversalSignatures.length === 0 ? (
                  <div className="text-slate-500">Sin suficientes reversiones detectadas aún.</div>
                ) : (
                  intel.topReversalSignatures.map(sig => (
                    <div key={sig.signature} className="p-2 rounded bg-black/50 border border-white/10 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-200 font-semibold truncate">{sig.signature}</span>
                        <span className="text-emerald-300 font-bold whitespace-nowrap">{sig.count}x · +{sig.avgRunPips}p</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Lag giro → Micro: {formatNullable(sig.avgMicroLagBars, 'v')} · Dir5M: {formatNullable(sig.avgDir5mLagBars, 'v')} · Trend5M: {formatNullable(sig.avgTrend5mLagBars, 'v')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Lista de últimas reversiones */}
          {intel.recentReversals.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Últimos Pivotes de Reversión Auditados:</div>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {intel.recentReversals.slice(0, 12).map(rv => (
                  <div key={rv.id} className="p-2.5 rounded bg-black/40 border border-white/10 text-[11px] font-mono space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold mr-2 ${biasBadge(rv.newBias)}`}>
                          GIRO {rv.newBias}
                        </span>
                        <strong className="text-white">{formatUtcShort(rv.swingIso)}</strong> · px {rv.swingPrice.toFixed(5)}
                      </span>
                      <span className="text-emerald-300 font-bold">Recorrido: +{rv.maxRunPips}p en {rv.barsToMaxRun}v M5</span>
                    </div>
                    <div className="text-[10px] text-slate-300 flex flex-wrap gap-3">
                      <span>Rápidos: <strong className="text-cyan-300">{rv.firstFastReactors.join(', ') || 'ninguno ≤2v'}</strong></span>
                      <span>Tardíos: <strong className="text-amber-300">{rv.slowLaggards.join(', ') || 'ninguno'}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* BLOQUE 5 (SUB-PARTE): HISTORIAL DIARIO DE EVENTOS POR PILAR Y COMBOS        */
/* ─────────────────────────────────────────────────────────────────────────── */
export function IntelHistorySection({
  intel,
}: {
  intel: TrendDirectionIntelligencePayload;
}) {
  const [histMode, setHistMode] = useState<'PILLARS' | 'COMBOS' | 'ARCHIVES'>('PILLARS');
  const [pillarFilter, setPillarFilter] = useState<string>('ALL');

  const events = intel.recentPillarEvents.filter(e => pillarFilter === 'ALL' || e.pillar === pillarFilter);

  return (
    <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
      <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <History size={15} className="text-emerald-400" />
            Historial Detallado de Eventos por Pilar, Combinaciones y Registros Diarios
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Cada cambio de Trend/Dirección clasificado con su fecha, hora, duración, retraso previo, acoplamiento y recorrido en pips.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          {([
            { id: 'PILLARS', label: `Eventos Individuales (${intel.recentPillarEvents.length})` },
            { id: 'COMBOS', label: `Episodios Combinados (${intel.recentComboEpisodes.length})` },
            { id: 'ARCHIVES', label: `Archivos Diarios (${intel.dailyIntelArchives.length})` },
          ] as const).map(t => (
            <button
              key={t.id}
              onClick={() => setHistMode(t.id)}
              className={`px-2.5 py-1 rounded border ${
                histMode === t.id
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40 font-bold'
                  : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {histMode === 'PILLARS' && (
        <div className="p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {['ALL', 'TREND_H1', 'DIR_H1', 'TREND_M15', 'DIR_M15', 'TREND_M5', 'DIR_M5', 'MICRO_M5'].map(p => (
              <button
                key={p}
                onClick={() => setPillarFilter(p)}
                className={`px-2 py-0.5 rounded border ${
                  pillarFilter === p
                    ? 'bg-cyan-500/25 text-cyan-200 border-cyan-500/40'
                    : 'bg-black/40 text-slate-400 border-white/10'
                }`}
              >
                {p === 'ALL' ? 'Todos' : p}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead className="sticky top-0 bg-slate-950/95">
                <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-2">Inicio UTC</th>
                  <th className="py-2 px-2">Pilar</th>
                  <th className="py-2 px-2">Sesgo</th>
                  <th className="py-2 px-2">Estado</th>
                  <th className="py-2 px-2">Duración</th>
                  <th className="py-2 px-2">Previo</th>
                  <th className="py-2 px-2">MFE / MAE / Neto</th>
                  <th className="py-2 px-2">Rango</th>
                  <th className="py-2 pl-2">Acoplamiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {events.slice(0, 120).map((ev: TDPillarEventRecord) => {
                  const cp = couplingBadge(ev.couplingStatus);
                  return (
                    <tr key={ev.eventId} className="hover:bg-white/[0.02]">
                      <td className="py-1.5 pr-2 text-slate-300 whitespace-nowrap">{formatUtcShort(ev.startIso)}</td>
                      <td className="py-1.5 px-2 font-bold text-white whitespace-nowrap">{ev.label}</td>
                      <td className="py-1.5 px-2">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${biasBadge(ev.bias)}`}>{ev.bias}</span>
                      </td>
                      <td className="py-1.5 px-2 text-[10px] text-slate-400">{ev.status === 'ACTIVE' ? 'ACTIVO' : ev.closeReason}</td>
                      <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{ev.durationMinutes}m ({ev.durationNativeBars}v)</td>
                      <td className="py-1.5 px-2 text-amber-200">{ev.preMovePips}p</td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <span className="text-emerald-300">+{ev.mfePips}p</span> / <span className="text-rose-300">-{ev.maePips}p</span> /{' '}
                        <span className={ev.netPips >= 0 ? 'text-white' : 'text-rose-300'}>{ev.netPips}p</span>
                      </td>
                      <td className="py-1.5 px-2 text-cyan-300 font-bold">{ev.pipBucket}</td>
                      <td className="py-1.5 pl-2">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] ${cp.cls}`}>{cp.text}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {histMode === 'COMBOS' && (
        <div className="p-3 overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-slate-950/95">
              <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <th className="py-2 pr-2">Inicio UTC</th>
                <th className="py-2 px-2">Combinación</th>
                <th className="py-2 px-2">Sesgo</th>
                <th className="py-2 px-2">Régimen H1</th>
                <th className="py-2 px-2">Duración</th>
                <th className="py-2 px-2">MFE / MAE / Neto</th>
                <th className="py-2 pl-2">Rango</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {intel.recentComboEpisodes.slice(0, 100).map(ep => (
                <tr key={ep.comboId} className="hover:bg-white/[0.02]">
                  <td className="py-1.5 pr-2 text-slate-300 whitespace-nowrap">{formatUtcShort(ep.startIso)}</td>
                  <td className="py-1.5 px-2 font-bold text-white">{ep.comboLabel}</td>
                  <td className="py-1.5 px-2">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${biasBadge(ep.bias)}`}>{ep.bias}</span>
                  </td>
                  <td className="py-1.5 px-2 text-[10px] text-slate-300">{ep.h1Regime}</td>
                  <td className="py-1.5 px-2 text-slate-300">{ep.durationMin}m ({ep.durationM5Bars}v)</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <span className="text-emerald-300">+{ep.mfePips}p</span> / <span className="text-rose-300">-{ep.maePips}p</span> / {ep.netPips}p
                  </td>
                  <td className="py-1.5 pl-2 text-cyan-300 font-bold">{ep.pipBucket}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {histMode === 'ARCHIVES' && (
        <div className="p-3 overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                <th className="py-2 pr-2">Fecha</th>
                <th className="py-2 px-2">Eventos Pilares</th>
                <th className="py-2 px-2">Usables (≥3p)</th>
                <th className="py-2 px-2">Combos</th>
                <th className="py-2 px-2">Divergencias</th>
                <th className="py-2 px-2">Reversiones</th>
                <th className="py-2 pl-2">Archivo JSON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {intel.dailyIntelArchives.map(ar => (
                <tr key={ar.dateKey} className="hover:bg-white/[0.02]">
                  <td className="py-1.5 pr-2 font-bold text-amber-200">{ar.dateKey}</td>
                  <td className="py-1.5 px-2 text-white">{ar.pillarEventsCount}</td>
                  <td className="py-1.5 px-2 text-emerald-300">{ar.usableEventsCount}</td>
                  <td className="py-1.5 px-2 text-cyan-300">{ar.comboEpisodesCount}</td>
                  <td className="py-1.5 px-2 text-amber-300">{ar.divergencesCount}</td>
                  <td className="py-1.5 px-2 text-indigo-300">{ar.reversalsCount}</td>
                  <td className="py-1.5 pl-2 text-[10px] text-slate-400 truncate max-w-xs" title={ar.jsonPath}>
                    {ar.jsonPath}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
