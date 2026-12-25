'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { Activity, Calendar, Clock, Copy, Check, GitCompare, Layers, AlertTriangle, Shield, Zap, Lock, Unlock, RefreshCw } from 'lucide-react';
import type {
  TDTimeframe,
  TDCandleTrendDirPoint,
  TDSRLevelSnapshot,
  TDEventNeuronCode,
  TDEventDirection,
  TrendDirectionPayload,
} from '@/app/api/caja_negra/TrendDirectionNarrator';

const ALL_EVENT_NEURONS: TDEventNeuronCode[] = ['N-01', 'N-02', 'N-03', 'N-04', 'N-05'];

function evArrow(dir: TDEventDirection): string {
  return dir === 'BUY' ? '▲' : dir === 'SELL' ? '▼' : '•';
}

interface TrendDirectionTabProps {
  data: TrendDirectionPayload | null;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  loadingDate: boolean;
}

const ROWS_PER_PAGE = 60;

function formatUtc(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  return iso.slice(0, 19).replace('T', ' ');
}

function relationBadge(rel: TDCandleTrendDirPoint['relation']): string {
  switch (rel) {
    case 'ALINEADOS':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'CONFLICTO':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'DESFASADO_SOLO_TREND':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'DESFASADO_SOLO_DIR':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
    default:
      return 'bg-slate-800/80 text-slate-400 border-white/10';
  }
}

export function TrendDirectionTab({
  data,
  selectedDate,
  onSelectDate,
  loadingDate,
}: TrendDirectionTabProps) {
  const [selectedTf, setSelectedTf] = useState<TDTimeframe>('M5');
  const [narrFilter, setNarrFilter] = useState<'ALL' | 'CHANGES' | 'SR' | 'EVENTS' | 'GAPS'>('ALL');
  const [showMicroLine, setShowMicroLine] = useState(true);
  const [showTrendMarkers, setShowTrendMarkers] = useState(true);
  const [showDirMarkers, setShowDirMarkers] = useState(true);
  const [showSrH1, setShowSrH1] = useState(true);
  const [showSrM15, setShowSrM15] = useState(true);
  const [showSrM5, setShowSrM5] = useState(false);
  const [showSrZones, setShowSrZones] = useState(false);
  const [showSrMarkers, setShowSrMarkers] = useState(true);
  const [showEventMarkers, setShowEventMarkers] = useState(true);
  const [showPendingEvents, setShowPendingEvents] = useState(true);
  const [enabledNeurons, setEnabledNeurons] = useState<Record<TDEventNeuronCode, boolean>>({
    'N-01': true,
    'N-02': true,
    'N-03': true,
    'N-04': true,
    'N-05': true,
  });
  const [hoveredPoint, setHoveredPoint] = useState<TDCandleTrendDirPoint | null>(null);
  const [pinnedPoint, setPinnedPoint] = useState<TDCandleTrendDirPoint | null>(null);
  const [zoomLocked, setZoomLocked] = useState(false);
  const [hasPendingUpdate, setHasPendingUpdate] = useState(false);
  const [manualApplyTick, setManualApplyTick] = useState(0);
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState(false);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const trendBandRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const dirLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const microLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const contextKeyRef = useRef<string>('');
  const hasInitialFitRef = useRef<boolean>(false);
  const renderedSigRef = useRef<{
    ctxKey: string;
    count: number;
    firstTime: number;
    lastTime: number;
    lastClose: number;
    lastTrend: string;
    lastDir: string;
    lastMicro: string;
    markersKey: string;
  } | null>(null);
  const manualApplyRef = useRef<number>(0);

  const points = useMemo<TDCandleTrendDirPoint[]>(() => {
    const raw = data?.candlesByTf?.[selectedTf] || [];
    const seen = new Set<number>();
    const clean: TDCandleTrendDirPoint[] = [];
    for (const p of [...raw].sort((a, b) => a.time - b.time)) {
      if (!seen.has(p.time)) {
        seen.add(p.time);
        clean.push(p);
      }
    }
    return clean;
  }, [data, selectedTf]);

  const pointByTime = useMemo(() => {
    const m = new Map<number, TDCandleTrendDirPoint>();
    for (const p of points) m.set(p.time, p);
    return m;
  }, [points]);

  const activeSummary = useMemo(() => {
    const sec = data?.currentSection;
    if (sec?.byTf?.[selectedTf]) return sec.byTf[selectedTf];
    return null;
  }, [data, selectedTf]);

  const activeGaps = useMemo(() => {
    return (data?.currentSection?.gaps || []).filter(g => g.timeframe === selectedTf);
  }, [data, selectedTf]);

  const filteredEvents = useMemo(() => {
    const list = (data?.narratorEvents || []).filter(e => e.timeframe === selectedTf);
    if (narrFilter === 'CHANGES') {
      return list.filter(
        e =>
          e.type === 'TREND_CHANGE' ||
          e.type === 'TREND_END' ||
          e.type === 'DIR_CHANGE' ||
          e.type === 'ALIGN_CONVERGENCE' ||
          e.type === 'GAP_RESUME',
      );
    }
    if (narrFilter === 'SR') {
      return list.filter(e => e.type === 'SR_TOUCH_REACTION' || e.type === 'SR_BREAK');
    }
    if (narrFilter === 'EVENTS') {
      return list.filter(e => e.type === 'EVENT_START' || e.type === 'EVENT_APPROVED' || e.type === 'EVENT_OFF');
    }
    if (narrFilter === 'GAPS') {
      return list.filter(e => e.type === 'GAP_RESUME' || e.type === 'TREND_START');
    }
    return list;
  }, [data, selectedTf, narrFilter]);

  const descPoints = useMemo(() => [...points].reverse(), [points]);
  const totalPages = Math.max(1, Math.ceil(descPoints.length / ROWS_PER_PAGE));
  const pagedPoints = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * ROWS_PER_PAGE;
    return descPoints.slice(start, start + ROWS_PER_PAGE);
  }, [descPoints, page, totalPages]);

  useEffect(() => {
    setPage(1);
    setHoveredPoint(null);
    setPinnedPoint(null);
    setHasPendingUpdate(false);
  }, [selectedTf, selectedDate]);

  // Inicializar gráfico lightweight-charts v4 una vez
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#06080f' },
        textColor: '#94a3b8',
        fontFamily: "'Inter', 'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1e293b66' },
        horzLines: { color: '#1e293b66' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#6366f188', style: LineStyle.Dashed, labelBackgroundColor: '#4f46e5' },
        horzLine: { color: '#6366f188', style: LineStyle.Dashed, labelBackgroundColor: '#312e81' },
      },
      rightPriceScale: {
        borderColor: '#1e293b',
        scaleMargins: { top: 0.05, bottom: 0.34 },
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 7,
        rightOffset: 6,
        shiftVisibleRangeOnNewBar: false,
        rightBarStaysOnScroll: true,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      width: chartContainerRef.current.clientWidth,
      height: 430,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#ef4444',
      borderUpColor: '#10b981',
      borderDownColor: '#ef4444',
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
      priceFormat: { type: 'price', precision: 5, minMove: 0.00001 },
    });

    // Sub-banda sincronizada en la parte inferior del mismo gráfico:
    // Histograma = Trend (+1 ALCISTA, -1 BAJISTA, +0.18 LATERAL gris)
    // Línea cyan = Dirección score (-1 a +1)
    // Línea violeta/ámbar = MicroDirección score (-1 a +1, en M5)
    const trendBand = chart.addHistogramSeries({
      priceScaleId: 'td_band',
      base: 0,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });

    const dirLine = chart.addLineSeries({
      priceScaleId: 'td_band',
      color: '#22d3ee',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    const microLine = chart.addLineSeries({
      priceScaleId: 'td_band',
      color: '#f59e0b',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    chart.priceScale('td_band').applyOptions({
      scaleMargins: { top: 0.72, bottom: 0.02 },
      borderColor: '#1e293b',
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    trendBandRef.current = trendBand;
    dirLineRef.current = dirLine;
    microLineRef.current = microLine;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0 && chartRef.current) {
        chartRef.current.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(chartContainerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      trendBandRef.current = null;
      dirLineRef.current = null;
      microLineRef.current = null;
      priceLinesRef.current = [];
    };
  }, []);

  // Suscripción al crosshair (solo lectura HUD) y clic (para fijar muros S/R de una vela histórica si se desea)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const handleCrosshair = (param: any) => {
      if (!param || param.time == null || typeof param.time !== 'number') {
        setHoveredPoint(null);
        return;
      }
      setHoveredPoint(pointByTime.get(param.time) ?? null);
    };
    const handleClick = (param: any) => {
      if (!param || param.time == null || typeof param.time !== 'number') {
        setPinnedPoint(null);
        return;
      }
      const clicked = pointByTime.get(param.time) ?? null;
      setPinnedPoint(prev => (prev && clicked && prev.time === clicked.time ? null : clicked));
    };
    chart.subscribeCrosshairMove(handleCrosshair);
    chart.subscribeClick(handleClick);
    return () => {
      chart.unsubscribeCrosshairMove(handleCrosshair);
      chart.unsubscribeClick(handleClick);
    };
  }, [pointByTime]);

  // Actualizar series y marcadores cuando cambian velas/filtros
  useEffect(() => {
    const cs = candleSeriesRef.current;
    const tb = trendBandRef.current;
    const dl = dirLineRef.current;
    const ml = microLineRef.current;
    if (!cs || !tb || !dl || !ml) return;

    if (points.length === 0) {
      cs.setData([]);
      tb.setData([]);
      dl.setData([]);
      ml.setData([]);
      cs.setMarkers([]);
      return;
    }

    const candleData = points.map((p) => ({
      time: p.time as UTCTimestamp,
      open: p.open,
      high: p.high,
      low: p.low,
      close: p.close,
    }));

    const trendHistData = points.map((p) => {
      let value = 0.12;
      let color = 'rgba(148, 163, 184, 0.25)';
      if (p.trend.direction === 'ALCISTA') {
        value = 0.95;
        color = p.trend.phase === 'INICIO' ? 'rgba(16, 185, 129, 0.65)' : 'rgba(16, 185, 129, 0.35)';
      } else if (p.trend.direction === 'BAJISTA') {
        value = -0.95;
        color = p.trend.phase === 'INICIO' ? 'rgba(239, 68, 68, 0.65)' : 'rgba(239, 68, 68, 0.35)';
      }
      return { time: p.time as UTCTimestamp, value, color };
    });

    const dirLineData = points
      .filter((p) => p.direction.score != null)
      .map((p) => ({
        time: p.time as UTCTimestamp,
        value: p.direction.score as number,
      }));

    const microLineData =
      selectedTf === 'M5' && showMicroLine
        ? points
            .filter((p) => p.micro?.score != null)
            .map((p) => ({
              time: p.time as UTCTimestamp,
              value: p.micro!.score as number,
            }))
        : [];

    // Marcadores visuales en velas: giros Trend/Dirección, S/R y ciclo de eventos N-01..N-05
    const markers: SeriesMarker<Time>[] = [];
    for (let i = 0; i < points.length; i++) {
      const cur = points[i];
      if (i > 0) {
        const prev = points[i - 1];
        if (showTrendMarkers && cur.trend.canonical !== prev.trend.canonical) {
          if (cur.trend.direction === 'ALCISTA') {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: 'belowBar',
              color: '#10b981',
              shape: 'arrowUp',
              text: 'T:ALC',
            });
          } else if (cur.trend.direction === 'BAJISTA') {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: 'aboveBar',
              color: '#ef4444',
              shape: 'arrowDown',
              text: 'T:BAJ',
            });
          } else {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: 'aboveBar',
              color: '#94a3b8',
              shape: 'circle',
              text: 'T:LAT',
            });
          }
        }
        if (showDirMarkers && cur.direction.canonical !== prev.direction.canonical && (cur.direction.bias === 'BULL' || cur.direction.bias === 'BEAR')) {
          markers.push({
            time: cur.time as UTCTimestamp,
            position: cur.direction.bias === 'BULL' ? 'belowBar' : 'aboveBar',
            color: '#22d3ee',
            shape: cur.direction.bias === 'BULL' ? 'arrowUp' : 'arrowDown',
            text: `D:${cur.direction.bias}`,
          });
        }
      }
      if (showSrMarkers && cur.srReactions && cur.srReactions.length > 0) {
        const top = cur.srReactions[0];
        const isBreak = top.reactionType === 'WALL_BREAK';
        markers.push({
          time: cur.time as UTCTimestamp,
          position: top.side === 'RESISTANCE' ? 'aboveBar' : 'belowBar',
          color: isBreak ? '#f43f5e' : '#f59e0b',
          shape: isBreak ? 'square' : 'circle',
          text: `${isBreak ? 'B' : 'R'}:${top.timeframe}`,
        });
      }
      if (showEventMarkers && cur.strategyEvents && cur.strategyEvents.length > 0) {
        const visEvs = cur.strategyEvents.filter(
          (ev) => enabledNeurons[ev.neuron] && (ev.state !== 'PENDING' || showPendingEvents),
        );
        // Prioridad visual en vela: APPROVED > START > OFF > PENDING
        const rank = { APPROVED: 4, START: 3, OFF: 2, PENDING: 1 } as const;
        visEvs.sort((a, b) => rank[b.state] - rank[a.state]);
        for (const ev of visEvs.slice(0, 2)) {
          const arrow = evArrow(ev.direction);
          const pos = ev.direction === 'BUY' ? 'belowBar' : 'aboveBar';
          if (ev.state === 'APPROVED') {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: pos,
              color: ev.direction === 'BUY' ? '#22c55e' : '#e879f9',
              shape: ev.direction === 'BUY' ? 'arrowUp' : 'arrowDown',
              text: `OK ${ev.neuron} ${arrow}`,
            });
          } else if (ev.state === 'START') {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: pos,
              color: '#38bdf8',
              shape: ev.direction === 'BUY' ? 'arrowUp' : ev.direction === 'SELL' ? 'arrowDown' : 'circle',
              text: `INICIO ${ev.neuron} ${arrow}`,
            });
          } else if (ev.state === 'PENDING') {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: pos,
              color: '#facc15',
              shape: 'circle',
              text: `ESP ${ev.neuron} ${arrow}`,
            });
          } else {
            markers.push({
              time: cur.time as UTCTimestamp,
              position: 'aboveBar',
              color: '#64748b',
              shape: 'square',
              text: `OFF ${ev.neuron}`,
            });
          }
        }
      }
    }
    markers.sort((a, b) => Number(a.time) - Number(b.time));

    const ctxKey = `${selectedTf}|${selectedDate}`;
    const isSameContext = contextKeyRef.current === ctxKey && hasInitialFitRef.current;
    const lastPt = points[points.length - 1];
    const firstPt = points[0];
    const markersKey = [
      showMicroLine ? 1 : 0,
      showTrendMarkers ? 1 : 0,
      showDirMarkers ? 1 : 0,
      showSrMarkers ? 1 : 0,
      showEventMarkers ? 1 : 0,
      showPendingEvents ? 1 : 0,
      ALL_EVENT_NEURONS.map(n => (enabledNeurons[n] ? '1' : '0')).join(''),
      markers.length,
      markers.length > 0 ? `${markers[markers.length - 1].time}:${markers[markers.length - 1].text}` : '',
    ].join('|');

    const prevSig = renderedSigRef.current;
    const isUnchanged = Boolean(
      prevSig &&
      prevSig.ctxKey === ctxKey &&
      prevSig.count === points.length &&
      prevSig.firstTime === firstPt.time &&
      prevSig.lastTime === lastPt.time &&
      prevSig.lastClose === lastPt.close &&
      prevSig.lastTrend === `${lastPt.trend.direction}:${lastPt.trend.phase ?? ''}` &&
      prevSig.lastDir === `${lastPt.direction.bias}:${lastPt.direction.score ?? ''}:${lastPt.direction.isDiagnosticOnly}` &&
      prevSig.lastMicro === `${lastPt.micro?.bias ?? ''}:${lastPt.micro?.score ?? ''}` &&
      prevSig.markersKey === markersKey,
    );

    if (isUnchanged) {
      return;
    }

    const forceManualApply = manualApplyRef.current !== manualApplyTick;
    manualApplyRef.current = manualApplyTick;

    // Si el usuario fijó el zoom y sigue en la misma vista, pausar re-inyección del stream SSE
    if (zoomLocked && isSameContext && !forceManualApply) {
      setHasPendingUpdate(true);
      return;
    }
    setHasPendingUpdate(false);

    // Capturar rango por TIMESTAMP real (inmune a desplazamiento de índice en ventana deslizante)
    const prevTimeRange = isSameContext ? chartRef.current?.timeScale().getVisibleRange() : null;

    const canIncrementalUpdate = Boolean(
      prevSig &&
      isSameContext &&
      prevSig.markersKey === markersKey &&
      prevSig.firstTime === firstPt.time &&
      (points.length === prevSig.count || points.length === prevSig.count + 1) &&
      lastPt.time >= prevSig.lastTime,
    );

    if (canIncrementalUpdate) {
      cs.update(candleData[candleData.length - 1]);
      tb.update(trendHistData[trendHistData.length - 1]);
      if (dirLineData.length > 0 && lastPt.direction.score != null) {
        dl.update(dirLineData[dirLineData.length - 1]);
      }
      if (microLineData.length > 0 && lastPt.micro?.score != null) {
        ml.update(microLineData[microLineData.length - 1]);
      }
    } else {
      cs.setData(candleData);
      tb.setData(trendHistData);
      dl.setData(dirLineData);
      ml.setData(microLineData);
      cs.setMarkers(markers);
    }

    renderedSigRef.current = {
      ctxKey,
      count: points.length,
      firstTime: firstPt.time,
      lastTime: lastPt.time,
      lastClose: lastPt.close,
      lastTrend: `${lastPt.trend.direction}:${lastPt.trend.phase ?? ''}`,
      lastDir: `${lastPt.direction.bias}:${lastPt.direction.score ?? ''}:${lastPt.direction.isDiagnosticOnly}`,
      lastMicro: `${lastPt.micro?.bias ?? ''}:${lastPt.micro?.score ?? ''}`,
      markersKey,
    };

    if (isSameContext && prevTimeRange && prevTimeRange.from != null && prevTimeRange.to != null) {
      const savedRange = prevTimeRange;
      requestAnimationFrame(() => {
        try {
          const fromNum = Number(savedRange.from);
          const toNum = Number(savedRange.to);
          if (Number.isFinite(fromNum) && Number.isFinite(toNum) && toNum > fromNum && toNum >= firstPt.time) {
            chartRef.current?.timeScale().setVisibleRange(savedRange);
          }
        } catch {
          // ignore if out of bounds
        }
      });
    } else {
      chartRef.current?.timeScale().fitContent();
      contextKeyRef.current = ctxKey;
      hasInitialFitRef.current = true;
    }
  }, [points, selectedTf, selectedDate, showMicroLine, showTrendMarkers, showDirMarkers, showSrMarkers, showEventMarkers, showPendingEvents, enabledNeurons, zoomLocked, manualApplyTick]);

  const latestPoint = hoveredPoint || pinnedPoint || (points.length > 0 ? points[points.length - 1] : null);
  const srRefPoint = pinnedPoint || (points.length > 0 ? points[points.length - 1] : null);

  // Niveles S/R activos (H1, M15, M5) anclados a la última vela o a la vela clicada (NUNCA al hover del mouse)
  const activeSrByTf = useMemo(() => {
    const refTime = srRefPoint?.time ?? Number.MAX_SAFE_INTEGER;
    const findAtOrBefore = (tf: TDTimeframe): TDSRLevelSnapshot[] => {
      const arr = data?.candlesByTf?.[tf] || [];
      let chosen: TDSRLevelSnapshot[] = [];
      let bestTime = -1;
      for (const c of arr) {
        if (c.time <= refTime && c.time >= bestTime && Array.isArray(c.srOwnLevels)) {
          bestTime = c.time;
          chosen = c.srOwnLevels;
        }
      }
      return chosen;
    };
    return {
      H1: findAtOrBefore('H1'),
      M15: findAtOrBefore('M15'),
      M5: findAtOrBefore('M5'),
    };
  }, [data, srRefPoint?.time]);

  // Dibujar / limpiar líneas horizontales S/R y zonas en el gráfico
  useEffect(() => {
    const cs = candleSeriesRef.current;
    if (!cs) return;

    for (const pl of priceLinesRef.current) {
      try {
        cs.removePriceLine(pl);
      } catch {
        // ignore if already removed
      }
    }
    priceLinesRef.current = [];

    if (points.length === 0) return;

    const addTfLines = (
      levels: TDSRLevelSnapshot[],
      enabled: boolean,
      tfLabel: TDTimeframe,
      lineWidth: 1 | 2,
      lineStyle: LineStyle,
      colorFor: (lv: TDSRLevelSnapshot) => string,
    ) => {
      if (!enabled || levels.length === 0) return;
      for (const lv of levels) {
        if (lv.status === 'BROKEN') continue;
        const c = colorFor(lv);
        const sideTag = lv.side === 'SUPPORT' ? 'S' : 'R';
        const pl = cs.createPriceLine({
          price: lv.price,
          color: c,
          lineWidth,
          lineStyle,
          axisLabelVisible: true,
          title: `[${tfLabel} ${sideTag}] f=${lv.strength != null ? lv.strength.toFixed(2) : '?'}`,
        });
        priceLinesRef.current.push(pl);

        if (showSrZones && lv.zoneLow < lv.zoneHigh) {
          const zLow = cs.createPriceLine({
            price: lv.zoneLow,
            color: `${c}66`,
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: false,
            title: '',
          });
          const zHigh = cs.createPriceLine({
            price: lv.zoneHigh,
            color: `${c}66`,
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: false,
            title: '',
          });
          priceLinesRef.current.push(zLow, zHigh);
        }
      }
    };

    addTfLines(activeSrByTf.H1, showSrH1, 'H1', 2, LineStyle.Solid, (lv) =>
      lv.side === 'SUPPORT' ? '#f59e0b' : '#fb923c',
    );
    addTfLines(activeSrByTf.M15, showSrM15, 'M15', 1, LineStyle.Solid, (lv) =>
      lv.side === 'SUPPORT' ? '#38bdf8' : '#a78bfa',
    );
    addTfLines(activeSrByTf.M5, showSrM5, 'M5', 1, LineStyle.Dashed, (lv) =>
      lv.side === 'SUPPORT' ? '#34d399' : '#f87171',
    );
  }, [points.length, activeSrByTf, showSrH1, showSrM15, showSrM5, showSrZones]);

  const nearestWalls = useMemo(() => {
    const px = latestPoint?.close;
    if (px == null) return { sup: null as (TDSRLevelSnapshot & { tf: TDTimeframe; distPips: number }) | null, res: null as (TDSRLevelSnapshot & { tf: TDTimeframe; distPips: number }) | null };
    const allEnabled: Array<TDSRLevelSnapshot & { tf: TDTimeframe }> = [
      ...(showSrH1 ? activeSrByTf.H1.map(l => ({ ...l, tf: 'H1' as TDTimeframe })) : []),
      ...(showSrM15 ? activeSrByTf.M15.map(l => ({ ...l, tf: 'M15' as TDTimeframe })) : []),
      ...(showSrM5 ? activeSrByTf.M5.map(l => ({ ...l, tf: 'M5' as TDTimeframe })) : []),
    ].filter(l => l.status !== 'BROKEN');

    let bestSup: (TDSRLevelSnapshot & { tf: TDTimeframe; distPips: number }) | null = null;
    let bestRes: (TDSRLevelSnapshot & { tf: TDTimeframe; distPips: number }) | null = null;

    for (const lv of allEnabled) {
      if (lv.price <= px) {
        const d = Math.round(((px - lv.price) * 10000) * 10) / 10;
        if (!bestSup || d < bestSup.distPips) bestSup = { ...lv, distPips: d };
      } else {
        const d = Math.round(((lv.price - px) * 10000) * 10) / 10;
        if (!bestRes || d < bestRes.distPips) bestRes = { ...lv, distPips: d };
      }
    }
    return { sup: bestSup, res: bestRes };
  }, [latestPoint?.close, activeSrByTf, showSrH1, showSrM15, showSrM5]);

  const handleCopyReport = () => {
    if (!data || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const header = `TREND & DIRECCIÓN [${selectedTf}] (${selectedDate}) — Archivo: ${data.archiveDir}`;
    const evLines = filteredEvents.slice(0, 60).map(e => `[${formatUtc(e.timeIso)}] ${e.headline} — ${e.detail}`);
    navigator.clipboard.writeText([header, '', ...evLines].join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="space-y-6">
      {/* ── Controles superiores: Temporalidad + Secciones 24h ── */}
      <div className="p-4 rounded-xl border border-cyan-500/25 bg-black/50 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <GitCompare size={16} />
              VISOR GRÁFICO & NARRADOR EXCLUSIVO: TREND vs. DIRECCIÓN (CON ARCHIVO 24H)
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-0.5 break-all">
              Secciones 24h en disco: {data?.archiveDir || 'panel_caja_negra/trend_direccion/daily'} ·{' '}
              {selectedTf === 'H1'
                ? (points.some(p => p.source === 'C5_LIVE' && !p.direction.isDiagnosticOnly)
                    ? 'H1: Trend + Dirección H1 en vivo (C5_LIVE) + replay histórico'
                    : 'H1: Trend + Dirección H1 (replay diagnóstico histórico)')
                : `${selectedTf}: Trend + Dirección (motores reales + trazas C5_LIVE)`}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['H1', 'M15', 'M5'] as TDTimeframe[]).map((tf) => (
              <button
                key={tf}
                onClick={() => setSelectedTf(tf)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                  selectedTf === tf
                    ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                    : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {tf} {tf === 'H1' ? '(~7d)' : tf === 'M15' ? '(~3d)' : '(~1.5d)'}
              </button>
            ))}
            <button
              onClick={() => setZoomLocked(z => !z)}
              title="Pausa actualizaciones automáticas mientras analizas el gráfico con zoom"
              className={`px-3 py-1.5 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-all ${
                zoomLocked
                  ? 'bg-amber-500/25 border-amber-400/50 text-amber-200 font-bold'
                  : 'bg-black/40 border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              {zoomLocked ? <Lock size={13} /> : <Unlock size={13} />}
              {zoomLocked ? 'Zoom Fijo (Pausa)' : 'Fijar Zoom'}
            </button>
            {hasPendingUpdate && zoomLocked && (
              <button
                onClick={() => setManualApplyTick(t => t + 1)}
                title="Aplicar velas nuevas sin perder el zoom"
                className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-200 text-xs font-mono flex items-center gap-1 animate-pulse"
              >
                <RefreshCw size={12} /> Nueva vela
              </button>
            )}
            {pinnedPoint && (
              <button
                onClick={() => setPinnedPoint(null)}
                className="px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-200 text-xs font-mono"
              >
                S/R Fijo ({formatUtc(pinnedPoint.timeIso).slice(11, 16)}) · Soltar
              </button>
            )}
            <button
              onClick={() => chartRef.current?.timeScale().fitContent()}
              title="Restablecer vista completa del gráfico"
              className="px-3 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-mono"
            >
              Reset Zoom
            </button>
            <button
              onClick={handleCopyReport}
              className="px-3 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200 text-xs font-mono flex items-center gap-1.5"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copied ? 'Copiado' : 'Copiar Narración'}
            </button>
          </div>
        </div>

        {/* Selector de Secciones 24h guardadas */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5 text-xs font-mono">
          <span className="text-slate-400 flex items-center gap-1 mr-1">
            <Calendar size={12} /> Secciones 24h:
          </span>
          <button
            onClick={() => onSelectDate('RECENT')}
            className={`px-2.5 py-1 rounded border ${
              selectedDate === 'RECENT'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
            }`}
          >
            En Vivo (Ventana Reciente)
          </button>
          {(data?.availableDates || []).slice(0, 14).map((d) => (
            <button
              key={d}
              onClick={() => onSelectDate(d)}
              className={`px-2.5 py-1 rounded border ${
                selectedDate === d
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                  : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {d}
            </button>
          ))}
          {loadingDate && <span className="text-cyan-300 ml-2">Cargando sección...</span>}
        </div>

        {/* Resumen rápido del marco activo */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs font-mono">
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
            <span className="block text-[10px] text-slate-400">Velas en gráfico ({selectedTf})</span>
            <span className="text-base font-bold text-white">{points.length}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
            <span className="block text-[10px] text-slate-400">Alineados Trend=Dir</span>
            <span className="text-base font-bold text-emerald-300">
              {activeSummary ? `${activeSummary.alignedCount} (${activeSummary.alignmentPct}%)` : `${points.filter(p => p.relation === 'ALINEADOS').length}`}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/20">
            <span className="block text-[10px] text-slate-400">Conflictos opuestos</span>
            <span className="text-base font-bold text-rose-300">
              {activeSummary ? activeSummary.conflictCount : points.filter(p => p.relation === 'CONFLICTO').length}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-500/20">
            <span className="block text-[10px] text-slate-400">Desfase medio Dir➔Trend</span>
            <span className="text-base font-bold text-amber-300">
              {activeSummary?.avgLagCandles != null ? `${activeSummary.avgLagCandles} velas` : '—'}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
            <span className="block text-[10px] text-slate-400">Trend (ALC / BAJ / LAT)</span>
            <span className="text-xs font-bold text-slate-200">
              {points.filter(p => p.trend.direction === 'ALCISTA').length} /{' '}
              {points.filter(p => p.trend.direction === 'BAJISTA').length} /{' '}
              {points.filter(p => p.trend.direction === 'LATERAL').length}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
            <span className="block text-[10px] text-slate-400">Reacciones / Rupturas S/R</span>
            <span className="text-base font-bold text-amber-300">
              {activeSummary ? `${activeSummary.srReactionCount ?? 0}R / ${activeSummary.srBreakCount ?? 0}B` : `${points.reduce((a, p) => a + (p.srReactions?.filter(r => r.reactionType !== 'WALL_BREAK').length || 0), 0)}R`}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
            <span className="block text-[10px] text-slate-400">Eventos N-0X ({selectedTf})</span>
            <span className="text-xs font-bold text-sky-300">
              {activeSummary
                ? `${activeSummary.eventStartCount ?? 0} ini · ${activeSummary.eventApprovedCount ?? 0} ok · ${activeSummary.eventOffCount ?? 0} off`
                : `${points.reduce((a, p) => a + (p.strategyEvents?.filter(e => e.state === 'START').length || 0), 0)} ini`}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/10">
            <span className="block text-[10px] text-slate-400">Brechas horarias ({selectedTf})</span>
            <span className="text-base font-bold text-cyan-300">{activeGaps.length}</span>
          </div>
        </div>
      </div>

      {/* ── Bloque 1: Gráfico Interactivo con Trend + Dirección sincronizados ── */}
      <div className="p-4 rounded-xl border border-white/10 bg-black/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-white font-bold flex items-center gap-1.5">
              <Activity size={14} className="text-emerald-400" />
              EURUSD {selectedTf}
            </span>
            {latestPoint && (
              <span className="text-slate-300">
                {formatUtc(latestPoint.timeIso)} UTC · C={latestPoint.close.toFixed(5)} ·{' '}
                <strong className={
                  latestPoint.trend.direction === 'ALCISTA' ? 'text-emerald-300' :
                  latestPoint.trend.direction === 'BAJISTA' ? 'text-rose-300' : 'text-amber-300'
                }>
                  Trend: {latestPoint.trend.direction}
                  {latestPoint.trend.phase ? ` (${latestPoint.trend.phase})` : ''}
                </strong>{' '}
                ·{' '}
                <strong className="text-cyan-300">
                  Dir: {latestPoint.direction.bias}
                  {latestPoint.direction.score != null ? ` (${latestPoint.direction.score})` : ''}
                  {latestPoint.direction.isDiagnosticOnly ? ' [Diag H1]' : ''}
                </strong>
                {latestPoint.micro && (
                  <>
                    {' · '}
                    <strong className="text-amber-300">
                      Micro: {latestPoint.micro.bias} ({latestPoint.micro.score ?? '?'})
                    </strong>
                  </>
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showTrendMarkers}
                onChange={e => setShowTrendMarkers(e.target.checked)}
              />
              Marcas Trend
            </label>
            <label className="flex items-center gap-1 text-cyan-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showDirMarkers}
                onChange={e => setShowDirMarkers(e.target.checked)}
              />
              Marcas Dir
            </label>
            <label className="flex items-center gap-1 text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showSrMarkers}
                onChange={e => setShowSrMarkers(e.target.checked)}
              />
              Marcas S/R
            </label>
            <label className="flex items-center gap-1 text-sky-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showEventMarkers}
                onChange={e => setShowEventMarkers(e.target.checked)}
              />
              Eventos N-0X
            </label>
            {selectedTf === 'M5' && (
              <label className="flex items-center gap-1 text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showMicroLine}
                  onChange={e => setShowMicroLine(e.target.checked)}
                />
                Línea Micro
              </label>
            )}
          </div>
        </div>

        {/* Barra de controles independientes para Muros S/R (H1 / M15 / M5 + Zonas) */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-black/40 border border-amber-500/20 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-amber-300 font-bold flex items-center gap-1">
              <Shield size={13} /> Muros S/R en gráfico:
            </span>
            <label className="flex items-center gap-1 text-amber-300 cursor-pointer">
              <input type="checkbox" checked={showSrH1} onChange={e => setShowSrH1(e.target.checked)} />
              S/R H1 ({activeSrByTf.H1.length})
            </label>
            <label className="flex items-center gap-1 text-sky-300 cursor-pointer">
              <input type="checkbox" checked={showSrM15} onChange={e => setShowSrM15(e.target.checked)} />
              S/R M15 ({activeSrByTf.M15.length})
            </label>
            <label className="flex items-center gap-1 text-emerald-300 cursor-pointer">
              <input type="checkbox" checked={showSrM5} onChange={e => setShowSrM5(e.target.checked)} />
              S/R M5 ({activeSrByTf.M5.length})
            </label>
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={showSrZones} onChange={e => setShowSrZones(e.target.checked)} />
              Ver zonas (low/high)
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => { setShowSrH1(true); setShowSrM15(true); setShowSrM5(false); }}
              className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
            >
              Solo H1+M15
            </button>
            <button
              onClick={() => { setShowSrH1(false); setShowSrM15(false); setShowSrM5(false); }}
              className="px-2 py-0.5 rounded border border-white/10 bg-black/50 text-slate-300 hover:text-white"
            >
              Apagar todos S/R
            </button>
          </div>
        </div>

        {/* Barra de controles de Eventos N-01..N-05 (Inicio / Espera Amarilla / Aprobación / Apagado) */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-black/40 border border-sky-500/20 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sky-300 font-bold flex items-center gap-1">
              <Zap size={13} /> Eventos Estrategia:
            </span>
            {ALL_EVENT_NEURONS.map((code) => (
              <label key={code} className="flex items-center gap-1 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabledNeurons[code]}
                  onChange={(e) => setEnabledNeurons(prev => ({ ...prev, [code]: e.target.checked }))}
                />
                {code}
              </label>
            ))}
            <label className="flex items-center gap-1 text-yellow-300 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={showPendingEvents}
                onChange={e => setShowPendingEvents(e.target.checked)}
              />
              Ver Espera Amarilla
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            <span className="text-sky-300">● INICIO</span>
            <span className="text-yellow-300">● ESPERA</span>
            <span className="text-emerald-400">▲ OK BUY</span>
            <span className="text-fuchsia-400">▼ OK SELL</span>
            <span className="text-slate-400">■ OFF</span>
          </div>
        </div>

        {/* Barra de muros activos más cercanos y eventos en la vela seleccionada */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-300 px-1">
          <span>
            Soporte cercano:{' '}
            {nearestWalls.sup ? (
              <strong className="text-emerald-300">
                [{nearestWalls.sup.tf}] {nearestWalls.sup.price.toFixed(5)} (-{nearestWalls.sup.distPips}p · f={nearestWalls.sup.strength != null ? nearestWalls.sup.strength.toFixed(2) : '?'})
              </strong>
            ) : (
              <span className="text-slate-500">ninguno activo/encendido</span>
            )}
          </span>
          <span>
            Resistencia cercana:{' '}
            {nearestWalls.res ? (
              <strong className="text-rose-300">
                [{nearestWalls.res.tf}] {nearestWalls.res.price.toFixed(5)} (+{nearestWalls.res.distPips}p · f={nearestWalls.res.strength != null ? nearestWalls.res.strength.toFixed(2) : '?'})
              </strong>
            ) : (
              <span className="text-slate-500">ninguna activa/encendida</span>
            )}
          </span>
          {latestPoint?.srReactions && latestPoint.srReactions.length > 0 && (
            <span className="text-amber-300">
              Reacción en vela: <strong>{latestPoint.srReactions[0].text}</strong>
            </span>
          )}
          {latestPoint?.strategyEvents && latestPoint.strategyEvents.length > 0 && (
            <span className="text-sky-300">
              Eventos en vela:{' '}
              <strong>{latestPoint.strategyEvents.map(e => e.detail).join(' · ')}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[10px] font-mono text-slate-400">
          <span>Banda inferior: <strong className="text-emerald-400">Barras Verdes/Rojas/Grises = Trend (+1 / -1 / 0)</strong></span>
          <span><strong className="text-cyan-300">Línea Cyan = Dirección (-1 a +1)</strong></span>
          {selectedTf === 'M5' && <span><strong className="text-amber-300">Línea Punteada Ámbar = MicroDirección M5</strong></span>}
        </div>

        <div ref={chartContainerRef} className="w-full rounded-lg overflow-hidden border border-white/10" />

        {activeGaps.length > 0 && (
          <div className="p-2.5 rounded-lg border border-amber-500/25 bg-amber-950/15 text-[11px] font-mono text-amber-200 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle size={13} /> Brechas de horas detectadas en {selectedTf} (dibuja continuo lo disponible y reanuda análisis):
            </div>
            {activeGaps.slice(-4).map((g, idx) => (
              <div key={idx} className="text-slate-300">• {g.text}</div>
            ))}
          </div>
        )}
      </div>

      {/* ── Bloque 2: Narrador Exclusivo de Trend & Dirección ── */}
      <div className="rounded-xl border border-indigo-500/25 bg-black/40 overflow-hidden">
        <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-indigo-300 flex items-center gap-2">
              <Clock size={15} />
              Narrador Exclusivo de Trend & Dirección ({selectedTf} · {selectedDate})
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Registra inicios, continuaciones, fines de tramo, convergencias, desfases en velas y reanudación tras brechas horarias.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {([
              { key: 'ALL', label: `Todos (${filteredEvents.length})` },
              { key: 'CHANGES', label: 'Cambios y Desfases' },
              { key: 'SR', label: 'Reacciones S/R' },
              { key: 'EVENTS', label: 'Eventos N-0X' },
              { key: 'GAPS', label: 'Inicios y Brechas' },
            ] as const).map(f => (
              <button
                key={f.key}
                onClick={() => setNarrFilter(f.key)}
                className={`px-2.5 py-1 rounded border ${
                  narrFilter === f.key
                    ? 'bg-indigo-500/25 text-indigo-200 border-indigo-500/40'
                    : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-white/5 font-mono text-xs">
          {filteredEvents.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              No hay eventos narrados de Trend/Dirección para {selectedTf} en esta vista.
            </div>
          ) : (
            filteredEvents.slice(0, 180).map((ev) => (
              <div key={ev.id} className="px-4 py-2.5 hover:bg-white/[0.02] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">{formatUtc(ev.timeIso)} UTC</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                      ev.type === 'ALIGN_CONVERGENCE' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' :
                      ev.type === 'EVENT_APPROVED' ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40' :
                      ev.type === 'EVENT_START' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' :
                      ev.type === 'EVENT_OFF' ? 'bg-slate-700/40 text-slate-300 border-slate-500/40' :
                      ev.type === 'SR_BREAK' ? 'bg-rose-500/20 text-rose-300 border-rose-500/30' :
                      ev.type === 'SR_TOUCH_REACTION' ? 'bg-amber-500/20 text-amber-200 border-amber-500/30' :
                      ev.type === 'GAP_RESUME' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
                      ev.type === 'TREND_CHANGE' || ev.type === 'TREND_END' ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/30' :
                      ev.type === 'DIR_CHANGE' ? 'bg-indigo-500/20 text-indigo-200 border-indigo-500/30' :
                      'bg-slate-800/70 text-slate-300 border-white/10'
                    }`}>
                      {ev.type}
                    </span>
                    <span className="text-white font-semibold">{ev.headline}</span>
                  </div>
                  {ev.lagCandles != null && (
                    <span className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/30 text-amber-300 text-[10px]">
                      Desfase: {Math.abs(ev.lagCandles)} vela(s)
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">{ev.detail}</div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Bloque 3: Lista Vela por Vela de Trend & Dirección ── */}
      <div className="rounded-xl border border-white/10 bg-black/40 overflow-hidden">
        <div className="p-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Layers size={15} className="text-cyan-300" />
              Lista Vela por Vela — {selectedTf} ({descPoints.length} velas en vista)
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Prueba por ciclo de cada temporalidad: estado geométrico de Trend frente a score, claridad, ADX y ER de Dirección.
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <button
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-white/10 bg-black/40 text-slate-300 disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="text-slate-400">Pág {Math.min(page, totalPages)} / {totalPages}</span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-white/10 bg-black/40 text-slate-300 disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-slate-950/95">
              <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider">
                <th className="px-3 py-2.5">Hora UTC</th>
                <th className="px-3 py-2.5">Vela (O ➔ C)</th>
                <th className="px-3 py-2.5">Trend {selectedTf}</th>
                <th className="px-3 py-2.5">Dirección {selectedTf}</th>
                {selectedTf === 'M5' && <th className="px-3 py-2.5">Micro M5</th>}
                <th className="px-3 py-2.5">Eventos N-0X</th>
                <th className="px-3 py-2.5">Muros / Reacción S/R</th>
                <th className="px-3 py-2.5">Relación</th>
                <th className="px-3 py-2.5">Fuente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {pagedPoints.length === 0 ? (
                <tr>
                  <td colSpan={selectedTf === 'M5' ? 9 : 8} className="px-4 py-8 text-center text-slate-500">
                    Sin velas disponibles para {selectedTf}.
                  </td>
                </tr>
              ) : (
                pagedPoints.map((p) => (
                  <tr key={`${p.timeframe}-${p.time}`} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 text-slate-300 whitespace-nowrap">{formatUtc(p.timeIso)}</td>
                    <td className="px-3 py-2 text-slate-200 whitespace-nowrap">
                      {p.open.toFixed(5)} ➔ <strong className={p.close >= p.open ? 'text-emerald-300' : 'text-rose-300'}>{p.close.toFixed(5)}</strong>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`font-bold ${
                        p.trend.direction === 'ALCISTA' ? 'text-emerald-300' :
                        p.trend.direction === 'BAJISTA' ? 'text-rose-300' : 'text-amber-300'
                      }`}>
                        {p.trend.direction}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        {p.trend.phase || '-'} · {p.trend.forceClass || '-'}
                        {p.trend.forceScore != null ? ` (${p.trend.forceScore})` : ''}
                        {p.trend.ageCandles != null ? ` · ${p.trend.ageCandles}v` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`font-bold ${
                        p.direction.bias === 'BULL' ? 'text-emerald-300' :
                        p.direction.bias === 'BEAR' ? 'text-rose-300' : 'text-slate-300'
                      }`}>
                        {p.direction.bias}
                      </span>
                      {p.direction.isDiagnosticOnly && (
                        <span className="ml-1 text-[9px] px-1 rounded bg-slate-800 text-slate-400">Diag</span>
                      )}
                      <span className="block text-[10px] text-slate-400">
                        sc={p.direction.score ?? '?'} · clr={p.direction.clear == null ? '?' : p.direction.clear ? 'SI' : 'NO'} · ADX={p.direction.adx ?? '?'} ({p.direction.strengthClass ?? '?'}) · ER={p.direction.er ?? '?'}
                      </span>
                    </td>
                    {selectedTf === 'M5' && (
                      <td className="px-3 py-2">
                        {p.micro ? (
                          <>
                            <span className={`font-bold ${
                              p.micro.bias === 'BULL' ? 'text-emerald-300' :
                              p.micro.bias === 'BEAR' ? 'text-rose-300' : 'text-amber-300'
                            }`}>
                              {p.micro.bias} [{p.micro.state ?? '?'}]
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              sc={p.micro.score ?? '?'} · {p.micro.strengthClass ?? '?'} · run={p.micro.run ?? '?'}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2">
                      {p.strategyEvents && p.strategyEvents.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {p.strategyEvents.map((ev, idx) => (
                            <span
                              key={`${ev.neuron}-${ev.state}-${idx}`}
                              title={ev.detail}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                ev.state === 'APPROVED'
                                  ? (ev.direction === 'BUY'
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                                      : 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/50')
                                  : ev.state === 'START'
                                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                                    : ev.state === 'PENDING'
                                      ? 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40'
                                      : 'bg-slate-800/80 text-slate-400 border-slate-600/40'
                              }`}
                            >
                              {ev.state === 'APPROVED' ? 'OK' : ev.state === 'START' ? 'INI' : ev.state === 'PENDING' ? `ESP(${ev.pendingBars}v)` : 'OFF'}{' '}
                              {ev.neuron} {evArrow(ev.direction)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {p.srReactions && p.srReactions.length > 0 ? (
                        <div className="space-y-0.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            p.srReactions[0].reactionType === 'WALL_BREAK'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              : p.srReactions[0].reactionType === 'WALL_REJECTION'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-500/30'
                                : 'bg-sky-500/20 text-sky-200 border-sky-500/30'
                          }`}>
                            {p.srReactions[0].reactionType === 'WALL_BREAK' ? 'RUPTURA' : p.srReactions[0].reactionType === 'WALL_REJECTION' ? 'RECHAZO' : 'TOQUE'} {p.srReactions[0].timeframe}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            {p.srReactions[0].side} @ {p.srReactions[0].levelPrice.toFixed(5)} (f={p.srReactions[0].strength != null ? p.srReactions[0].strength.toFixed(2) : '?'})
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-500">
                          {p.srOwnLevels ? `${p.srOwnLevels.length} niveles (${selectedTf})` : '—'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${relationBadge(p.relation)}`}>
                        {p.relation}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[10px] text-slate-400">{p.source}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
