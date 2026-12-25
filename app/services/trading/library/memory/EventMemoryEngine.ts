/**
 * EventMemoryEngine.ts
 * Motor de Memoria de Eventos (buffer circular con ciclo de vida).
 */

import * as fs from 'fs';
import * as path from 'path';
import type {
  MarketEvent,
  MarketEventType,
  EventMemoryInput,
  EventMemorySnapshot,
} from './types/EventMemoryTypes';

const MAX_EVENTS = 40;
const EXPIRY_BARS = 25;
const RE_ARM_ATR = 1.5;
const SWEEP_MIN_ATR = 0.10;
const REJECTION_TOLERANCE_ATR = 0.20;

// ─── Path resolution (Electron-safe) ───
function getNexusDataDir(): string {
  if (process.env.NEXUS_DATA_PATH) return process.env.NEXUS_DATA_PATH;
  if (process.env.APPDATA) {
    const electronPath = path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data');
    if (fs.existsSync(electronPath)) return electronPath;
  }
  return path.join(process.cwd(), 'nexus_data');
}

function getMemoryFile(pair: string, style: string): string {
  return path.join(getNexusDataDir(), 'EVENT_MEMORY', pair, style, 'event_memory_state.json');
}

// ─── Singleton global ───
const g = globalThis as any;
if (!g.__nexus_event_memory_store) g.__nexus_event_memory_store = new Map<string, MarketEvent[]>();
if (!g.__nexus_event_memory_last_candle) g.__nexus_event_memory_last_candle = new Map<string, number>();
if (!g.__nexus_event_memory_loaded) g.__nexus_event_memory_loaded = new Set<string>();
if (!g.__nexus_event_memory_seq) g.__nexus_event_memory_seq = new Map<string, number>();

function storeKey(pair: string, style: string): string {
  return `${pair}:${style}`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function nextEventId(pair: string, candleTime: number): string {
  const seqMap = g.__nexus_event_memory_seq as Map<string, number>;
  const current = seqMap.get(pair) ?? 0;
  const next = current + 1;
  seqMap.set(pair, next);
  return `EVT-${pair}-${candleTime}-${String(next).padStart(3, '0')}`;
}

// ─── Cold restart ───
function loadFromDisk(pair: string, style: string, currentCandleTime: number): void {
  const k = storeKey(pair, style);
  const loadedSet = g.__nexus_event_memory_loaded as Set<string>;
  if (loadedSet.has(k)) return;
  loadedSet.add(k);

  try {
    const file = getMemoryFile(pair, style);
    if (!fs.existsSync(file)) return;

    const raw = fs.readFileSync(file, 'utf-8');
    const data = JSON.parse(raw) as {
      events?: MarketEvent[];
      lastCandleTime?: number;
      seq?: number;
    };

    if (!data.events || !Array.isArray(data.events)) return;

    const lastCandleTime = data.lastCandleTime || 0;
    const deltaBars =
      lastCandleTime > 0 && currentCandleTime > 0
        ? Math.max(0, Math.floor((currentCandleTime - lastCandleTime) / 300))
        : 0;

    const restored: MarketEvent[] = [];
    for (const event of data.events) {
      const updated = { ...event };
      updated.bars_ago = (updated.bars_ago || 0) + deltaBars;

      if (
        updated.bars_ago >= EXPIRY_BARS &&
        (updated.status === 'ACTIVE' || updated.status === 'CONFIRMED' || updated.status === 'WEAKENED')
      ) {
        updated.status = 'EXPIRED';
        updated.resolution = 'CHOP';
      }

      if (updated.status !== 'EXPIRED' && updated.status !== 'INVALIDATED') {
        restored.push(updated);
      }
    }

    g.__nexus_event_memory_store.set(k, restored);
    g.__nexus_event_memory_last_candle.set(k, lastCandleTime);

    if (typeof data.seq === 'number') {
      (g.__nexus_event_memory_seq as Map<string, number>).set(pair, data.seq);
    }
  } catch {
    // Arrancar con buffer vacío
  }
}

// ─── Persistence (async, fire-and-forget) ───
function persist(pair: string, style: string, candleTime: number): void {
  const k = storeKey(pair, style);
  const buffer = g.__nexus_event_memory_store.get(k) as MarketEvent[] | undefined;
  if (!buffer) return;

  const file = getMemoryFile(pair, style);
  const dir = path.dirname(file);

  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const payload = {
      events: buffer,
      lastCandleTime: candleTime,
      seq: (g.__nexus_event_memory_seq as Map<string, number>).get(pair) ?? 0,
    };

    fs.promises.writeFile(file, JSON.stringify(payload, null, 2), 'utf-8').catch(() => {});
  } catch {
    // Silencio
  }
}

// ─── Eviction ───
function evictIfFull(buffer: MarketEvent[]): void {
  if (buffer.length < MAX_EVENTS) return;

  const deadIdx = buffer.findIndex(e => e.status === 'EXPIRED' || e.status === 'INVALIDATED');
  if (deadIdx >= 0) {
    buffer.splice(deadIdx, 1);
    return;
  }
  buffer.shift();
}

// ─── Re-arm gate ───
function isReArmed(
  buffer: MarketEvent[],
  level: number,
  direction: 'BULLISH' | 'BEARISH',
  atr: number
): boolean {
  const tolerance = RE_ARM_ATR * atr;
  for (const e of buffer) {
    if (e.direction !== direction) continue;
    if (e.status === 'EXPIRED' || e.status === 'INVALIDATED') continue;
    if (Math.abs(e.price_level - level) <= tolerance) return false;
  }
  return true;
}

// ─── New event detection ───
function detectNewEvents(
  buffer: MarketEvent[],
  input: EventMemoryInput,
  pair: string,
  candleTime: number,
  atrPrice: number,
  volumeRatio: number
): void {
  const candle = input.candle!;
  const c5 = input.c5;
  if (!c5) return;

  const st: any = c5.structure_state;
  const rawTaggedLevels = st?.tagged_levels;
  type LevelCand = { price: number; side: 'SUPPORT' | 'RESISTANCE' | 'ANY' };
  const candidateLevels: LevelCand[] = [];

  if (Array.isArray(rawTaggedLevels) && rawTaggedLevels.length > 0) {
    for (const level of rawTaggedLevels) {
      if (!level || typeof level.price !== 'number' || !Number.isFinite(level.price)) continue;
      const tRaw = String(level.type || level.side || '').toUpperCase();
      const side: LevelCand['side'] =
        tRaw === 'SUPPORT' ? 'SUPPORT' : tRaw === 'RESISTANCE' ? 'RESISTANCE' : 'ANY';
      candidateLevels.push({ price: level.price, side });
    }
  } else if (st) {
    const sources: Array<{ ctx: any; supKey: string; resKey: string }> = [
      { ctx: st.operational, supKey: 'operational_support_levels', resKey: 'operational_resistance_levels' },
      { ctx: st.tactical, supKey: 'tactical_support_levels', resKey: 'tactical_resistance_levels' },
      { ctx: st.macro, supKey: 'macro_support_levels', resKey: 'macro_resistance_levels' },
    ];
    const dedupTol = Math.max(1e-6, 0.15 * atrPrice);
    const pushDedup = (arr: unknown, side: 'SUPPORT' | 'RESISTANCE') => {
      if (!Array.isArray(arr)) return;
      for (const lv of arr) {
        if (!lv || typeof lv.price !== 'number' || !Number.isFinite(lv.price) || lv.price <= 0) continue;
        if (String(lv.status || '').toUpperCase() === 'BROKEN') continue;
        const already = candidateLevels.some(
          (c) => c.side === side && Math.abs(c.price - lv.price) <= dedupTol,
        );
        if (!already) candidateLevels.push({ price: lv.price, side });
      }
    };
    for (const src of sources) {
      if (!src.ctx) continue;
      pushDedup(src.ctx[src.supKey], 'SUPPORT');
      pushDedup(src.ctx[src.resKey], 'RESISTANCE');
    }
  }

  for (const level of candidateLevels) {
    const L = level.price;
    const checkResistance = level.side === 'RESISTANCE' || level.side === 'ANY';
    const checkSupport = level.side === 'SUPPORT' || level.side === 'ANY';

    // SWEEP_HIGH
    if (checkResistance && candle.high > L && candle.close < L && candle.high - L >= SWEEP_MIN_ATR * atrPrice) {
      const strength = clamp01((candle.high - candle.close) / (1.5 * atrPrice));
      if (isReArmed(buffer, L, 'BEARISH', atrPrice)) {
        evictIfFull(buffer);
        buffer.push({
          event_id: nextEventId(pair, candleTime),
          event_type: 'SWEEP_HIGH',
          price_level: L,
          direction: 'BEARISH',
          bars_ago: 0,
          status: 'ACTIVE',
          strength,
          volume_ratio: volumeRatio,
          zone_boundaries: { high: candle.high, low: L },
          resolution: 'PENDING',
          candle_time: candleTime,
        });
      }
    }

    // SWEEP_LOW
    if (checkSupport && candle.low < L && candle.close > L && L - candle.low >= SWEEP_MIN_ATR * atrPrice) {
      const strength = clamp01((candle.close - candle.low) / (1.5 * atrPrice));
      if (isReArmed(buffer, L, 'BULLISH', atrPrice)) {
        evictIfFull(buffer);
        buffer.push({
          event_id: nextEventId(pair, candleTime),
          event_type: 'SWEEP_LOW',
          price_level: L,
          direction: 'BULLISH',
          bars_ago: 0,
          status: 'ACTIVE',
          strength,
          volume_ratio: volumeRatio,
          zone_boundaries: { high: L, low: candle.low },
          resolution: 'PENDING',
          candle_time: candleTime,
        });
      }
    }

    // REJECTION_SUPPORT
    if (
      checkSupport &&
      candle.low <= L + REJECTION_TOLERANCE_ATR * atrPrice &&
      candle.close >= L + REJECTION_TOLERANCE_ATR * atrPrice
    ) {
      const strength = clamp01((candle.close - L) / (1.5 * atrPrice));
      if (isReArmed(buffer, L, 'BULLISH', atrPrice)) {
        evictIfFull(buffer);
        buffer.push({
          event_id: nextEventId(pair, candleTime),
          event_type: 'REJECTION_SUPPORT',
          price_level: L,
          direction: 'BULLISH',
          bars_ago: 0,
          status: 'ACTIVE',
          strength,
          volume_ratio: volumeRatio,
          zone_boundaries: { high: L + 0.3 * atrPrice, low: L - 0.3 * atrPrice },
          resolution: 'PENDING',
          candle_time: candleTime,
        });
      }
    }

    // REJECTION_RESISTANCE
    if (
      checkResistance &&
      candle.high >= L - REJECTION_TOLERANCE_ATR * atrPrice &&
      candle.close <= L - REJECTION_TOLERANCE_ATR * atrPrice
    ) {
      const strength = clamp01((L - candle.close) / (1.5 * atrPrice));
      if (isReArmed(buffer, L, 'BEARISH', atrPrice)) {
        evictIfFull(buffer);
        buffer.push({
          event_id: nextEventId(pair, candleTime),
          event_type: 'REJECTION_RESISTANCE',
          price_level: L,
          direction: 'BEARISH',
          bars_ago: 0,
          status: 'ACTIVE',
          strength,
          volume_ratio: volumeRatio,
          zone_boundaries: { high: L + 0.3 * atrPrice, low: L - 0.3 * atrPrice },
          resolution: 'PENDING',
          candle_time: candleTime,
        });
      }
    }
  }

  // CHOCH (contrato legado trend_state.mss_detected o contrato actual structure_state.operational)
  const trendState = c5.trend_state;
  if (trendState?.mss_detected === true) {
    const mssType = trendState.mss_type;
    if (mssType === 'BULLISH' || mssType === 'BEARISH') {
      const swings = mssType === 'BULLISH' ? trendState.swing_highs : trendState.swing_lows;
      const level = Array.isArray(swings) && swings.length > 0 ? swings[swings.length - 1] : candle.close;
      const direction: 'BULLISH' | 'BEARISH' = mssType === 'BULLISH' ? 'BULLISH' : 'BEARISH';
      const eventType: MarketEventType = mssType === 'BULLISH' ? 'CHOCH_BULLISH' : 'CHOCH_BEARISH';

      if (isReArmed(buffer, level, direction, atrPrice)) {
        evictIfFull(buffer);
        const strength = clamp01(trendState.cycle_confidence ?? 0.5);
        buffer.push({
          event_id: nextEventId(pair, candleTime),
          event_type: eventType,
          price_level: level,
          direction,
          bars_ago: 0,
          status: 'ACTIVE',
          strength,
          volume_ratio: volumeRatio,
          zone_boundaries: { high: level + 0.3 * atrPrice, low: level - 0.3 * atrPrice },
          resolution: 'PENDING',
          candle_time: candleTime,
        });
      }
    }
  } else {
    const opChochs =
      st?.operational?.operational_choch_events ??
      st?.operational?.choch_events;
    if (Array.isArray(opChochs)) {
      for (const ch of opChochs) {
        if (!ch || typeof ch !== 'object') continue;
        const evTime = ch.candle_time ?? ch.time ?? ch.timestamp;
        if (typeof evTime === 'number' && evTime !== candleTime) continue;
        const dirStr = String(ch.direction || ch.type || '').toUpperCase();
        if (dirStr !== 'BULLISH' && dirStr !== 'BEARISH') continue;
        const level = typeof ch.price === 'number' && Number.isFinite(ch.price) ? ch.price : candle.close;
        const eventType: MarketEventType = dirStr === 'BULLISH' ? 'CHOCH_BULLISH' : 'CHOCH_BEARISH';
        if (isReArmed(buffer, level, dirStr, atrPrice)) {
          evictIfFull(buffer);
          buffer.push({
            event_id: nextEventId(pair, candleTime),
            event_type: eventType,
            price_level: level,
            direction: dirStr,
            bars_ago: 0,
            status: 'ACTIVE',
            strength: clamp01(typeof ch.strength === 'number' ? ch.strength : 0.6),
            volume_ratio: volumeRatio,
            zone_boundaries: { high: level + 0.3 * atrPrice, low: level - 0.3 * atrPrice },
            resolution: 'PENDING',
            candle_time: candleTime,
          });
        }
      }
    }
  }
}

// ─── Public API ───
export class EventMemoryEngine {
  static update(pair: string, style: string, input: EventMemoryInput): EventMemorySnapshot {
    const k = storeKey(pair, style);
    const candleTime = input.candleTime ?? 0;

    loadFromDisk(pair, style, candleTime);

    let buffer = g.__nexus_event_memory_store.get(k) as MarketEvent[] | undefined;
    if (!buffer) {
      buffer = [];
      g.__nexus_event_memory_store.set(k, buffer);
    }

    const lastCandleTime = (g.__nexus_event_memory_last_candle.get(k) as number | undefined) ?? 0;
    const isNewCandle = candleTime > 0 && candleTime !== lastCandleTime;

    if (isNewCandle && input.candle && input.c1) {
      const candle = input.candle;
      const c1 = input.c1;
      const atrPrice = typeof c1.atr_absolute === 'number' && c1.atr_absolute > 0 ? c1.atr_absolute : 0;
      const volumeRatio = typeof c1.volume_ratio === 'number' ? c1.volume_ratio : 1;

      // Lifecycle updates
      for (const e of buffer) {
        e.bars_ago += 1;

        // Expire
        if (
          e.bars_ago >= EXPIRY_BARS &&
          (e.status === 'ACTIVE' || e.status === 'CONFIRMED' || e.status === 'WEAKENED')
        ) {
          e.status = 'EXPIRED';
          e.resolution = 'CHOP';
        }

        // Invalidate
        if (
          (e.status === 'ACTIVE' || e.status === 'CONFIRMED' || e.status === 'WEAKENED') &&
          atrPrice > 0
        ) {
          if (e.direction === 'BEARISH' && candle.close > e.price_level + 0.10 * atrPrice) {
            e.status = 'INVALIDATED';
            e.resolution = 'BROKEN';
          } else if (e.direction === 'BULLISH' && candle.close < e.price_level - 0.10 * atrPrice) {
            e.status = 'INVALIDATED';
            e.resolution = 'BROKEN';
          }
        }

        // Retest / confirm
        if ((e.status === 'ACTIVE' || e.status === 'WEAKENED') && atrPrice > 0) {
          const tol = 0.3 * atrPrice;
          let touchedAndRejected = false;

          if (e.direction === 'BEARISH') {
            if (candle.high >= e.price_level - tol && candle.close < e.price_level) {
              touchedAndRejected = true;
            }
          } else {
            if (candle.low <= e.price_level + tol && candle.close > e.price_level) {
              touchedAndRejected = true;
            }
          }

          if (touchedAndRejected) {
            if (volumeRatio < 0.7) {
              e.status = 'WEAKENED';
            } else {
              e.status = 'CONFIRMED';
              e.resolution = 'REJECTED';
            }
          }
        }
      }

      // New events
      if (atrPrice > 0) {
        detectNewEvents(buffer, input, pair, candleTime, atrPrice, volumeRatio);
      }

      g.__nexus_event_memory_last_candle.set(k, candleTime);
      persist(pair, style, candleTime);
    }

    return {
      pair,
      style,
      updated_at: candleTime,
      events: buffer,
    };
  }
}

export default EventMemoryEngine;