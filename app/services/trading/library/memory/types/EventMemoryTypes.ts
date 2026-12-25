/**
 * EventMemoryTypes.ts
 * Tipos canónicos para la Memoria de Eventos institucional (M5).
 */

export type MarketEventType =
  | 'SWEEP_HIGH'
  | 'SWEEP_LOW'
  | 'REJECTION_SUPPORT'
  | 'REJECTION_RESISTANCE'
  | 'CHOCH_BULLISH'
  | 'CHOCH_BEARISH'
  | 'BOS_BULLISH'
  | 'BOS_BEARISH';

export type EventStatus =
  | 'ACTIVE'
  | 'CONFIRMED'
  | 'WEAKENED'
  | 'EXPIRED'
  | 'INVALIDATED';

export type EventResolution =
  | 'PENDING'
  | 'REJECTED'
  | 'BROKEN'
  | 'CHOP';

export interface MarketEvent {
  event_id: string;
  event_type: MarketEventType;
  price_level: number;
  direction: 'BULLISH' | 'BEARISH';
  bars_ago: number;
  status: EventStatus;
  strength: number;
  volume_ratio: number;
  zone_boundaries: { high: number; low: number };
  resolution: EventResolution;
  candle_time: number;
}

export interface EventMemorySnapshot {
  pair: string;
  style: string;
  updated_at: number;
  events: MarketEvent[];
}

export interface EventMemoryInput {
  c5: {
    structure_state?: {
      tagged_levels?: Array<{ price: number; touches?: number; type?: string }>;
    };
    trend_state?: {
      mss_detected?: boolean;
      mss_type?: 'BULLISH' | 'BEARISH' | 'NONE';
      swing_highs?: number[];
      swing_lows?: number[];
      cycle_confidence?: number;
      bos_events?: string[];
    };
  } | null | undefined;
  c1: {
    atr_absolute?: number;
    volume_ratio?: number;
  } | null | undefined;
  candle: { open: number; high: number; low: number; close: number } | null;
  candleTime: number | null;
}