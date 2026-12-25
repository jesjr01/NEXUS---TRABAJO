'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Copy,
  Eye,
  GitBranch,
  Layers,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import type { NarradorLateralDashboardPayload } from '@/app/api/caja_negra/NarradorLateralReader';
import type {
  EpisodioLateralActivo,
  RegimenGlobalEstado,
} from '@/app/services/trading/library/narradores_globales/contratos/NarradorGlobalTypes';

interface NarradorLateralTabProps {
  data: NarradorLateralDashboardPayload | null;
  selectedEpisodeId: string;
  selectedDate: string;
  onSelectEpisode: (episodeId: string) => void;
  onSelectDate: (dateKey: string) => void;
  loading: boolean;
}

type TimelineFilter = 'ALL' | 'DISCREPANCIAS' | 'CAMBIOS_H1' | 'TRANSICIONES';

function formatIsoShort(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  return iso.slice(0, 19).replace('T', ' ');
}

function regimenBadgeStyle(estado: RegimenGlobalEstado | string | undefined): string {
  switch (estado) {
    case 'LATERALIDAD_PROTEGIDA':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    case 'TRANSICION_EN_DISPUTA':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'REGIMEN_TENDENCIAL':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    default:
      return 'bg-slate-800/80 text-slate-300 border-white/10';
  }
}

function familiasPorRegimen(estado: RegimenGlobalEstado | undefined): string[] {
  if (estado === 'LATERALIDAD_PROTEGIDA') return ['LATERAL'];
  if (estado === 'TRANSICION_EN_DISPUTA') return ['LATERAL', 'TREND'];
  return ['TREND'];
}

function wallStateBadge(estado: string): string {
  switch (estado) {
    case 'INTACTO':
      return 'bg-slate-800 text-slate-300 border-white/10';
    case 'ATACADO':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'ROTO':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'RECUPERADO':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    default:
      return 'bg-slate-800 text-slate-300 border-white/10';
  }
}

function CanalH1VisualMap({ episodio }: { episodio: EpisodioLateralActivo }) {
  const { canal } = episodio;
  const lastHito = episodio.hitos.length > 0 ? episodio.hitos[episodio.hitos.length - 1] : null;
  const px = lastHito?.precio ?? null;

  const span = Math.max(0.0001, canal.techo_precio - canal.piso_precio);
  const rawPct = px !== null ? ((px - canal.piso_precio) / span) * 100 : null;
  const clampedPct = rawPct !== null ? Math.max(0, Math.min(100, rawPct)) : 50;

  const distPisoPips =
    px !== null ? Math.max(0, Number(((px - canal.piso_zona[1]) / 0.0001).toFixed(1))) : null;
  const distTechoPips =
    px !== null ? Math.max(0, Number(((canal.techo_zona[0] - px) / 0.0001).toFixed(1))) : null;
  const mitadLabel =
    px === null
      ? 'N/A'
      : px > canal.techo_zona[1]
        ? 'FUERA_TECHO'
        : px < canal.piso_zona[0]
          ? 'FUERA_PISO'
          : px >= canal.midpoint
            ? 'MITAD_SUPERIOR'
            : 'MITAD_INFERIOR';

  return (
    <div className="rounded-xl border border-white/10 bg-black/50 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
          <Layers size={14} className="text-sky-400" />
          MAPA GEOMÉTRICO DEL CANAL H1 ({canal.range_ref})
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          Ancho: <span className="text-white font-semibold">{canal.ancho_pips}p</span> | Rebotes Piso:{' '}
          <span className="text-emerald-300">{episodio.rebotes_piso}</span> · Techo:{' '}
          <span className="text-rose-300">{episodio.rebotes_techo}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
          <div className="text-[10px] text-emerald-400 uppercase">Piso H1 (Frontera Inf.)</div>
          <div className="text-sm font-bold text-white">{canal.piso_precio.toFixed(5)}</div>
          <div className="text-[11px] text-slate-400">
            Zona: [{canal.piso_zona[0].toFixed(5)} – {canal.piso_zona[1].toFixed(5)}]
          </div>
          {distPisoPips !== null && (
            <div className="text-[11px] text-emerald-300 mt-1">Dist. a zona piso: {distPisoPips}p</div>
          )}
        </div>

        <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3">
          <div className="text-[10px] text-sky-400 uppercase">Mitad Exacta (Midpoint)</div>
          <div className="text-sm font-bold text-white">{canal.midpoint.toFixed(5)}</div>
          <div className="text-[11px] text-slate-300 mt-1">
            Ubicación: <span className="font-semibold text-white">{mitadLabel}</span>
            {rawPct !== null ? ` (${rawPct.toFixed(1)}%)` : ''}
          </div>
          {px !== null && (
            <div className="text-[11px] text-slate-400">Último px registrado: {px.toFixed(5)}</div>
          )}
        </div>

        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
          <div className="text-[10px] text-rose-400 uppercase">Techo H1 (Frontera Sup.)</div>
          <div className="text-sm font-bold text-white">{canal.techo_precio.toFixed(5)}</div>
          <div className="text-[11px] text-slate-400">
            Zona: [{canal.techo_zona[0].toFixed(5)} – {canal.techo_zona[1].toFixed(5)}]
          </div>
          {distTechoPips !== null && (
            <div className="text-[11px] text-rose-300 mt-1">Dist. a zona techo: {distTechoPips}p</div>
          )}
        </div>
      </div>

      {/* Barra proporcional Piso (0%) — Midpoint (50%) — Techo (100%) */}
      <div className="space-y-1.5 pt-1">
        <div className="relative h-5 rounded-full bg-slate-900 border border-white/10 overflow-visible">
          <div
            className="absolute inset-y-0 left-1/2 w-px bg-sky-400/70"
            title={`Midpoint ${canal.midpoint.toFixed(5)}`}
          />
          {canal.muros_internos.map(m => {
            const mPct = Math.max(2, Math.min(98, ((m.price - canal.piso_precio) / span) * 100));
            return (
              <div
                key={m.level_ref}
                style={{ left: `${mPct}%` }}
                className={`absolute top-0.5 bottom-0.5 w-1 -translate-x-1/2 rounded-full ${
                  m.estado === 'ROTO'
                    ? 'bg-rose-400'
                    : m.estado === 'ATACADO'
                      ? 'bg-amber-400'
                      : 'bg-slate-400/70'
                }`}
                title={`${m.level_ref} (${m.price}) - ${m.estado}`}
              />
            );
          })}
          {px !== null && (
            <div
              style={{ left: `${clampedPct}%` }}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-sky-400 shadow"
              title={`Precio ${px.toFixed(5)} (${rawPct?.toFixed(1)}%)`}
            />
          )}
        </div>
        <div className="flex justify-between text-[10px] font-mono text-slate-400">
          <span>0% Piso ({canal.piso_precio.toFixed(5)})</span>
          <span>50% Midpoint ({canal.midpoint.toFixed(5)})</span>
          <span>100% Techo ({canal.techo_precio.toFixed(5)})</span>
        </div>
      </div>

      {/* Muros H1 internos vigilados */}
      {canal.muros_internos.length > 0 && (
        <div className="pt-1">
          <div className="text-[11px] font-semibold text-slate-400 mb-2">
            Muros H1 Internos Vigilados ({canal.muros_internos.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {canal.muros_internos.map(m => (
              <div
                key={m.level_ref}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono flex items-center gap-2 ${wallStateBadge(m.estado)}`}
              >
                <span>{m.side === 'SUPPORT' ? 'SUP' : 'RES'}</span>
                <span className="text-white font-semibold">{m.price.toFixed(5)}</span>
                <span className="text-[10px] opacity-80">({m.level_ref})</span>
                <span className="px-1.5 py-0.2 rounded bg-black/40 text-[10px] font-bold">{m.estado}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function NarradorLateralTab({
  data,
  selectedEpisodeId,
  selectedDate,
  onSelectEpisode,
  onSelectDate,
  loading,
}: NarradorLateralTabProps) {
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('ALL');
  const [copiedMd, setCopiedMd] = useState(false);

  const episodio = data?.episodioSeleccionado ?? null;

  const filteredHitos = useMemo(() => {
    if (!episodio) return [];
    const list = episodio.hitos.slice().reverse();
    if (timelineFilter === 'ALL') return list;
    if (timelineFilter === 'DISCREPANCIAS') {
      return list.filter(
        h =>
          h.tipo === 'DISCREPANCIA_OBSERVADOR' ||
          h.alertas.includes('DISCREPANCIA_TREND_EN_LATERALIDAD'),
      );
    }
    if (timelineFilter === 'CAMBIOS_H1') {
      return list.filter(h => h.tipo === 'CAMBIO_H1' || h.alertas.some(a => a.startsWith('H1_CAMBIO')));
    }
    return list.filter(
      h =>
        h.tipo.includes('TRANSICION') ||
        h.tipo.includes('INICIO') ||
        h.tipo.includes('REINICIO') ||
        h.tipo.includes('SALIDA'),
    );
  }, [episodio, timelineFilter]);

  const handleCopyMd = () => {
    if (!data?.resumenDiaMarkdown || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(data.resumenDiaMarkdown)
      .then(() => {
        setCopiedMd(true);
        setTimeout(() => setCopiedMd(false), 2000);
      })
      .catch(() => {});
  };

  if (!data || !data.available) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/40 p-8 text-center space-y-2">
        <div className="inline-flex p-3 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400">
          <Eye size={24} />
        </div>
        <h3 className="text-sm font-bold text-white">Sin episodios laterales registrados todavía</h3>
        <p className="text-xs text-slate-400 max-w-xl mx-auto">
          El Narrador Global Lateral está conectado en Modo Observador. En cuanto el sistema procese ticks en vivo con
          Estructura H1, aparecerán aquí los canales congelados, cambios de Trend H1 y comparativas frente a las neuronas activas.
        </p>
        {data?.baseDir && (
          <div className="text-[11px] font-mono text-slate-500 pt-1">Carpeta aislada: {data.baseDir}</div>
        )}
      </div>
    );
  }

  const estadoRegimenActual =
    data.estadoActual?.ultimo_estado_regimen ?? episodio?.estado_regimen ?? 'REGIMEN_TENDENCIAL';
  const familias = familiasPorRegimen(estadoRegimenActual);

  return (
    <div className="space-y-4">
      {/* 1. Encabezado de Régimen en Vivo + Modo Observador */}
      <div className="rounded-xl border border-sky-500/20 bg-black/50 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Shield size={15} className="text-sky-400" />
              NARRADOR GLOBAL LATERAL (H1)
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${regimenBadgeStyle(estadoRegimenActual)}`}
            >
              {estadoRegimenActual}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono border border-indigo-500/40 bg-indigo-500/15 text-indigo-200 flex items-center gap-1">
              <Eye size={11} />
              {data.modo === 'SOLO_OBSERVACION'
                ? 'MODO OBSERVADOR (no bloquea sistema real)'
                : 'GOBIERNO ACTIVO'}
            </span>
          </div>
          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3 font-mono">
            <span>
              H1 Trend: <strong className="text-white">{data.estadoActual?.ultimo_h1_trend ?? 'N/D'}</strong>
            </span>
            {episodio && data.resumenDiaMarkdown && (() => {
              const dirMatch = data.resumenDiaMarkdown.match(/Dir H1:\s*([^\n.]+)/);
              return dirMatch ? (
                <span>
                  Dir H1: <strong className="text-cyan-300">{dirMatch[1]}</strong>
                </span>
              ) : null;
            })()}
            <span>
              Familias que habilitaría: <strong className="text-sky-300">{familias.join(' + ')}</strong>
            </span>
            <span>
              Último tick: <strong className="text-slate-200">{formatIsoShort(data.estadoActual?.ultimo_timestamp_iso)}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-mono">
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 text-center">
            <div className="text-[10px] text-slate-400">Hitos</div>
            <div className="font-bold text-white">{data.resumenDiscrepancias.totalHitos}</div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 text-center">
            <div className="text-[10px] text-slate-400">Cambios H1</div>
            <div className="font-bold text-sky-300">{data.resumenDiscrepancias.totalCambiosH1}</div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-amber-500/20 text-center">
            <div className="text-[10px] text-amber-300">Disputas</div>
            <div className="font-bold text-amber-300">{data.resumenDiscrepancias.totalDisputas}</div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-rose-500/20 text-center">
            <div className="text-[10px] text-rose-300">Discrepancias</div>
            <div className="font-bold text-rose-300">{data.resumenDiscrepancias.totalDiscrepanciasObservador}</div>
          </div>
        </div>
      </div>

      {/* 2. Selector de Episodios y Fechas */}
      <div className="rounded-xl border border-white/10 bg-black/40 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <GitBranch size={14} className="text-sky-400" />
          <span className="text-slate-400 font-semibold">Episodio:</span>
          <select
            value={selectedEpisodeId}
            onChange={e => onSelectEpisode(e.target.value)}
            disabled={loading}
            className="bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
          >
            <option value="ACTIVE">
              {data.estadoActual?.episodio_activo
                ? `ACTIVO: ${data.estadoActual.episodio_activo.episodio_id}`
                : 'ÚLTIMO DISPONIBLE'}
            </option>
            {data.indiceEpisodios.map(item => (
              <option key={item.episodio_id} value={item.episodio_id}>
                {item.episodio_id} | {item.estado_final}
                {item.motivo_cierre ? ` (${item.motivo_cierre})` : ' (EN CURSO)'} · {item.ancho_pips}p
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Calendar size={14} className="text-slate-400" />
          <span className="text-slate-400 font-semibold">Bitácora día:</span>
          <select
            value={selectedDate || data.fechaSeleccionada || ''}
            onChange={e => onSelectDate(e.target.value)}
            disabled={loading || data.fechasDisponibles.length === 0}
            className="bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
          >
            {data.fechasDisponibles.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Mapa del Canal H1 Congelado */}
      {episodio ? (
        <CanalH1VisualMap episodio={episodio} />
      ) : (
        <div className="rounded-xl border border-white/10 bg-black/40 p-4 text-xs text-slate-400">
          No hay episodio lateral abierto en este momento (mercado en {estadoRegimenActual}). Selecciona un episodio histórico arriba si deseas auditarlo.
        </div>
      )}

      {/* 4. Línea de Tiempo del Episodio + Cambios H1 + Comparativas */}
      {episodio && (
        <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
          <div className="p-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <Activity size={14} className="text-sky-400" />
              TRAZABILIDAD DEL EPISODIO {episodio.episodio_id}
              {episodio.motivo_cierre && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                  CERRADO: {episodio.motivo_cierre}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(
                [
                  ['ALL', 'Todos'],
                  ['DISCREPANCIAS', 'Solo Discrepancias'],
                  ['CAMBIOS_H1', 'Cambios H1'],
                  ['TRANSICIONES', 'Transiciones / Reinicios'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTimelineFilter(key)}
                  className={`px-2.5 py-1 rounded-lg border font-medium transition-all ${
                    timelineFilter === key
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'bg-slate-900/70 text-slate-400 border-white/5 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-white/5 max-h-[460px] overflow-y-auto">
            {filteredHitos.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay hitos que coincidan con el filtro seleccionado.
              </div>
            ) : (
              filteredHitos.map((h, idx) => {
                const isDiscrepancia =
                  h.tipo === 'DISCREPANCIA_OBSERVADOR' ||
                  h.alertas.includes('DISCREPANCIA_TREND_EN_LATERALIDAD');
                return (
                  <div
                    key={`${h.timestamp_iso}-${h.tipo}-${idx}`}
                    className={`p-3.5 space-y-1.5 ${isDiscrepancia ? 'bg-rose-500/5' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Clock size={11} />
                          {formatIsoShort(h.timestamp_iso)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-white font-semibold">
                          {h.tipo}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border ${regimenBadgeStyle(h.estado_regimen)}`}
                        >
                          {h.estado_regimen} · {h.sub_estado}
                        </span>
                        {isDiscrepancia && (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                            <ShieldAlert size={11} />
                            DISCREPANCIA REAL VS OBSERVADOR
                          </span>
                        )}
                      </div>
                      <span className="text-slate-300">px: {h.precio.toFixed(5)}</span>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">{h.detalle}</p>

                    {h.alertas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {h.alertas.map(al => (
                          <span
                            key={al}
                            className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono flex items-center gap-1"
                          >
                            <AlertTriangle size={10} />
                            {al}
                          </span>
                        ))}
                      </div>
                    )}

                    {h.decisiones_neuronas_activas && h.decisiones_neuronas_activas.length > 0 && (
                      <div className="text-[11px] font-mono text-slate-400 pt-0.5">
                        Neuronas activas:{' '}
                        {h.decisiones_neuronas_activas
                          .map(
                            d =>
                              `${d.neuron_id}=${d.status}${d.direction ? `(${d.direction})` : ''}${d.motivo ? ` [${d.motivo}]` : ''}`,
                          )
                          .join(' | ')}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 5. Visor de Bitácora Diaria (resumen_dia.md) */}
      {data.resumenDiaMarkdown && (
        <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
          <div className="p-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-200">
              BITÁCORA LEGIBLE DEL DÍA ({data.fechaSeleccionada}) — resumen_dia.md
            </div>
            <button
              onClick={handleCopyMd}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 hover:border-sky-400/40 text-[11px] font-mono text-slate-200 flex items-center gap-1.5"
            >
              {copiedMd ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              {copiedMd ? 'Copiado' : 'Copiar resumen del día'}
            </button>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-72 overflow-y-auto">
            {data.resumenDiaMarkdown}
          </pre>
        </div>
      )}
    </div>
  );
}
