'use client';

/**
 * TradingChart — Gráfico de velas OHLCV profesional con lightweight-charts v4
 * ═══════════════════════════════════════════════════════════════════════════════
 * • CandlestickSeries: velas con colores bull/bear
 * • HistogramSeries: volumen superpuesto (escala separada)
 * • ResizeObserver: totalmente responsive
 * • Skeleton loader mientras llegan los datos del EA
 * • Actualización incremental de la última vela (sin re-render)
 */

import React, { useRef, useEffect, memo } from 'react';
import {
  createChart,
  IChartApi,
  ISeriesApi,
  CandlestickData,
  HistogramData,
  ColorType,
  CrosshairMode,
} from 'lightweight-charts';
import { TickData } from '../indicators-module/LiveMarketEngine';
import { formatCandles, formatVolume } from '../../../../hooks/useChartDataFormatter';

// ─────────────────────────────────────────────────
//  PROPS
// ─────────────────────────────────────────────────

interface TradingChartProps {
  data: TickData[];
  symbol: string;
  timeframe: string;
  height?: number;
}

// ─────────────────────────────────────────────────
//  COMPONENT
// ─────────────────────────────────────────────────

export const TradingChart = memo(function TradingChart({
  data,
  symbol,
  timeframe,
  height = 360,
}: TradingChartProps) {
  const containerRef   = useRef<HTMLDivElement>(null);
  const chartRef       = useRef<IChartApi | null>(null);
  const candleRef      = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeRef      = useRef<ISeriesApi<'Histogram'> | null>(null);

  // ── Create chart once on mount ──────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#64748b',
        fontFamily: "'Inter', 'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1e293b80' },
        horzLines: { color: '#1e293b80' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#6366f155',
          style: 2,
          labelBackgroundColor: '#6366f1',
        },
        horzLine: {
          color: '#6366f155',
          style: 2,
          labelBackgroundColor: '#312e81',
        },
      },
      rightPriceScale: {
        borderColor: '#1e293b',
        textColor: '#475569',
        scaleMargins: { top: 0.08, bottom: 0.25 },
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 6,
        rightOffset: 5,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      width:  containerRef.current.clientWidth,
      height: height,
    });

    // ── Candlestick series ──────────────────────────
    const candleSeries = chart.addCandlestickSeries({
      upColor:        '#10b981',
      downColor:      '#ef4444',
      borderUpColor:  '#10b981',
      borderDownColor:'#ef4444',
      wickUpColor:    '#10b981',
      wickDownColor:  '#ef4444',
    });

    // ── Volume histogram series (overlay) ──────────
    const volumeSeries = chart.addHistogramSeries({
      color:      '#6366f1',
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    chartRef.current  = chart;
    candleRef.current = candleSeries;
    volumeRef.current = volumeSeries;

    // ── ResizeObserver ──────────────────────────────
    const ro = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry && chartRef.current) {
        chartRef.current.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current  = null;
      candleRef.current = null;
      volumeRef.current = null;
    };
  }, [height]); // only on mount

  // ── Update data when prop changes ───────────────
  useEffect(() => {
    if (!candleRef.current || !volumeRef.current || data.length === 0) return;

    const candles = formatCandles(data) as unknown as CandlestickData[];
    const volumes = formatVolume(data)  as unknown as HistogramData[];

    candleRef.current.setData(candles);
    volumeRef.current.setData(volumes);
    chartRef.current?.timeScale().fitContent();
  }, [data]);

  const isEmpty = data.length === 0;

  return (
    <div className="bg-black/40 border border-white/10 rounded-xl overflow-hidden shadow-xl flex flex-col">

      {/* ── HEADER ─────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/5 bg-black/20 shrink-0">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${isEmpty ? 'bg-slate-600' : 'bg-emerald-500 animate-pulse'}`} />
          <span className="text-xs font-bold text-white font-mono tracking-wider">{symbol}</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase">
            {timeframe}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {!isEmpty && (
            <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">
              {data.length.toLocaleString()} velas
            </span>
          )}
          <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">
            {isEmpty ? 'SIN DATOS' : 'LIVE'}
          </span>
        </div>
      </div>

      {/* ── CHART BODY ─────────────────────────────── */}
      <div className="relative" style={{ height }}>

        {/* Skeleton / waiting overlay */}
        {isEmpty && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm gap-4">
            <div className="flex items-end gap-1 h-10">
              {[3, 6, 4, 8, 5, 7, 3, 9, 6, 4].map((h, i) => (
                <div
                  key={i}
                  className="w-3 rounded-sm animate-pulse"
                  style={{
                    height: `${h * 10}%`,
                    backgroundColor: i % 3 === 0 ? '#10b98133' : '#ef444433',
                    animationDelay: `${i * 120}ms`,
                  }}
                />
              ))}
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-1">
                Esperando datos MT5
              </p>
              <p className="text-[10px] text-slate-600 font-mono">
                Conecta el EA en MetaTrader 5 → puerto 3001
              </p>
            </div>
          </div>
        )}

        <div ref={containerRef} className="w-full h-full" />
      </div>
    </div>
  );
});
