import fs from 'fs';
import path from 'path';
import type { TickForensicSnapshot } from './route';

export type CanonicalDir = 'BULL' | 'BEAR' | 'NEUTRAL' | 'NONE';

export interface PairAlignmentCounter {
  label: string;
  totalComparable: number;
  alignedDirectional: number;
  bothNeutral: number;
  conflicts: number;
  confirmedAligned?: number;
  currentStreak: number;
  lastRelation: string;
}

export interface PillarCounters {
  totalCyclesTracked: number;
  triggerVsMicro: PairAlignmentCounter;
  h1TrendVsDir?: PairAlignmentCounter;
  m15TrendVsDir: PairAlignmentCounter;
  m5TrendVsDir: PairAlignmentCounter;
}

export interface ActiveStateSpan {
  key: string;
  label: string;
  currentValue: string;
  startedTick: string;
  startedIso: string;
  startedPrice: number | null;
  cyclesActive: number;
}

export interface NarratorCycleEntry {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  price: number | null;
  hasTransition: boolean;
  triggerMicroAligned: boolean;
  headline: string;
  changes: string[];
  continuations: string[];
  snapshot: {
    h1Trend: string;
    m15Trend: string;
    m5Trend: string;
    h1Dir?: string;
    m15Dir: string;
    m5Dir: string;
    microDir: string;
    microState: string | null;
    triggerDir: string;
    triggerConfirmed: boolean;
    activeNeurons: string[];
    ngeo05: string | null;
    verdict: string | null;
  };
}

export interface ForensicNarratorPayload {
  updatedAt: number;
  documentPath: string;
  counters: PillarCounters;
  activeSpans: Record<string, ActiveStateSpan>;
  entries: NarratorCycleEntry[];
}

export interface NarratorInputTick {
  tickKey: string;
  timestamp: number;
  timestampIso: string;
  forensic: TickForensicSnapshot;
  activeNeurons: string[];
  verdictSummary: string | null;
}

interface PersistedNarratorBook {
  version: number;
  processedTicks: string[];
  counters: PillarCounters;
  activeSpans: Record<string, ActiveStateSpan>;
  entries: NarratorCycleEntry[];
}

const MAX_NARRATOR_ENTRIES = 500;
const MAX_PROCESSED_KEYS = 2000;

export function normalizeCanonicalDir(raw: string | null | undefined): CanonicalDir {
  if (!raw) return 'NONE';
  const v = String(raw).trim().toUpperCase();
  if (v === 'BULL' || v === 'ALCISTA' || v === 'BUY' || v === 'BULLISH') return 'BULL';
  if (v === 'BEAR' || v === 'BAJISTA' || v === 'SELL' || v === 'BEARISH') return 'BEAR';
  if (v === 'LATERAL' || v === 'NEUTRAL' || v === 'HOLD' || v === 'SIN_DIRECCION') return 'NEUTRAL';
  return 'NONE';
}

function createEmptyCounter(label: string, withConfirmed = false): PairAlignmentCounter {
  return {
    label,
    totalComparable: 0,
    alignedDirectional: 0,
    bothNeutral: 0,
    conflicts: 0,
    ...(withConfirmed ? { confirmedAligned: 0 } : {}),
    currentStreak: 0,
    lastRelation: 'SIN DATOS',
  };
}

function createDefaultBook(): PersistedNarratorBook {
  return {
    version: 1,
    processedTicks: [],
    counters: {
      totalCyclesTracked: 0,
      triggerVsMicro: createEmptyCounter('Trigger ↔ MicroDirección M5', true),
      h1TrendVsDir: createEmptyCounter('Trend 1H ↔ Dirección 1H'),
      m15TrendVsDir: createEmptyCounter('Trend 15M ↔ Dirección 15M'),
      m5TrendVsDir: createEmptyCounter('Trend 5M ↔ Dirección 5M'),
    },
    activeSpans: {},
    entries: [],
  };
}

function updatePairCounter(
  counter: PairAlignmentCounter,
  a: CanonicalDir,
  b: CanonicalDir,
  confirmedBonus = false,
): { relationText: string; isAlignedDir: boolean } {
  if (a === 'NONE' || b === 'NONE') {
    counter.lastRelation = b === 'NONE' ? 'ESPERANDO MICRO/DIR' : 'SIN DATO';
    return { relationText: counter.lastRelation, isAlignedDir: false };
  }

  counter.totalComparable += 1;

  if ((a === 'BULL' || a === 'BEAR') && a === b) {
    counter.alignedDirectional += 1;
    counter.currentStreak = counter.lastRelation.startsWith(`ALINEADOS (${a})`)
      ? counter.currentStreak + 1
      : 1;
    if (confirmedBonus && typeof counter.confirmedAligned === 'number') {
      counter.confirmedAligned += 1;
    }
    counter.lastRelation = `ALINEADOS (${a})`;
    return { relationText: counter.lastRelation, isAlignedDir: true };
  }

  if (a === 'NEUTRAL' && b === 'NEUTRAL') {
    counter.bothNeutral += 1;
    counter.currentStreak = 0;
    counter.lastRelation = 'AMBOS NEUTRAL/LATERAL';
    return { relationText: counter.lastRelation, isAlignedDir: false };
  }

  if ((a === 'BULL' && b === 'BEAR') || (a === 'BEAR' && b === 'BULL')) {
    counter.conflicts += 1;
    counter.currentStreak = 0;
    counter.lastRelation = `CONFLICTO (${a} vs ${b})`;
    return { relationText: counter.lastRelation, isAlignedDir: false };
  }

  counter.currentStreak = 0;
  counter.lastRelation = `DESACOPLADOS (${a} / ${b})`;
  return { relationText: counter.lastRelation, isAlignedDir: false };
}

function updateSpan(
  spans: Record<string, ActiveStateSpan>,
  key: string,
  label: string,
  newValue: string,
  tick: NarratorInputTick,
  changes: string[],
  continuations: string[],
): boolean {
  const prev = spans[key];
  const pxText = tick.forensic.market.currentPrice != null ? ` (px ${tick.forensic.market.currentPrice.toFixed(5)})` : '';

  if (!prev) {
    spans[key] = {
      key,
      label,
      currentValue: newValue,
      startedTick: tick.tickKey,
      startedIso: tick.timestampIso,
      startedPrice: tick.forensic.market.currentPrice,
      cyclesActive: 1,
    };
    changes.push(`INICIO ${label}: ${newValue}${pxText}`);
    return true;
  }

  if (prev.currentValue !== newValue) {
    const oldVal = prev.currentValue;
    const oldDuration = prev.cyclesActive;
    const oldStart = prev.startedIso.slice(11, 19);
    spans[key] = {
      key,
      label,
      currentValue: newValue,
      startedTick: tick.tickKey,
      startedIso: tick.timestampIso,
      startedPrice: tick.forensic.market.currentPrice,
      cyclesActive: 1,
    };
    changes.push(
      `CAMBIO ${label}: ${oldVal} ➔ ${newValue}${pxText} [cerró ciclo de ${oldDuration} velas desde ${oldStart} UTC]`,
    );
    return true;
  }

  prev.cyclesActive += 1;
  continuations.push(`${label} sigue ${newValue} (${prev.cyclesActive} ciclos)`);
  return false;
}

function buildCycleHeadline(
  tick: NarratorInputTick,
  changes: string[],
  triggerMicroAligned: boolean,
  triggerDir: CanonicalDir,
  microDir: CanonicalDir,
  h1Aligned: boolean,
  m15Aligned: boolean,
  m5Aligned: boolean,
): string {
  const f = tick.forensic;
  const h1DirVal = f.directions.h1?.direction ?? 'N/A';
  const parts: string[] = [];

  if (changes.length > 0) {
    parts.push(changes.slice(0, 2).join(' | '));
  } else {
    parts.push(
      `Sin cambios mayores: H1 ${f.trends.h1.direction}/Dir ${h1DirVal}, M15 ${f.trends.m15.direction}/Dir ${f.directions.m15.direction}, M5 ${f.trends.m5.direction}/Dir ${f.directions.m5.direction}`,
    );
  }

  if (triggerMicroAligned) {
    const confTag = f.trigger.isTriggerConfirmed || f.trigger.isImpulseReady ? ' [GATILLO CONFIRMADO]' : '';
    parts.push(`Trigger+Micro ALINEADOS en ${triggerDir}${confTag}`);
  } else if (microDir !== 'NONE') {
    parts.push(`Trigger ${triggerDir} vs Micro ${microDir}${f.directions.micro?.state ? ` (${f.directions.micro.state})` : ''}`);
  } else {
    parts.push(`Trigger ${triggerDir} (Micro aún sin dato en traza)`);
  }

  if (h1Aligned || m15Aligned || m5Aligned) {
    const tags: string[] = [];
    if (h1Aligned) tags.push(`1H(${f.trends.h1.direction})`);
    if (m15Aligned) tags.push(`15M(${f.trends.m15.direction})`);
    if (m5Aligned) tags.push(`5M(${f.trends.m5.direction})`);
    parts.push(`Trend+Dir alineados: ${tags.join(' y ')}`);
  }

  if (f.ngeo05) {
    parts.push(`GEO-05: ${f.ngeo05.verdict}`);
  }
  if (tick.activeNeurons.length > 0) {
    parts.push(`Neuronas activas: ${tick.activeNeurons.join(', ')}`);
  }

  return parts.join(' · ');
}

function appendBitacoraMarkdown(bitacoraPath: string, newEntries: NarratorCycleEntry[]): void {
  if (newEntries.length === 0) return;
  try {
    const dir = path.dirname(bitacoraPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const lines: string[] = [];
    if (!fs.existsSync(bitacoraPath)) {
      lines.push('# BITÁCORA DEL NARRADOR FORENSE — NEXUS EURUSD SCALPING');
      lines.push('');
      lines.push('Registro cronológico automático de tendencias (1H/15M/5M), direcciones (15M/5M/Micro), Trigger, muros y eventos por tick.');
      lines.push('');
    }

    for (const e of newEntries) {
      const timeUtc = e.timestampIso.slice(0, 19).replace('T', ' ');
      lines.push(`## [${timeUtc} UTC] ${e.tickKey} | PX: ${e.price != null ? e.price.toFixed(5) : 'N/A'}`);
      lines.push(`- **Resumen:** ${e.headline}`);
      if (e.changes.length > 0) {
        lines.push(`- **Cambios detectados:** ${e.changes.join(' | ')}`);
      }
      if (e.continuations.length > 0) {
        lines.push(`- **Continúan igual:** ${e.continuations.join(' | ')}`);
      }
      lines.push(
        `- **Estado:** Trend(${e.snapshot.h1Trend}/${e.snapshot.m15Trend}/${e.snapshot.m5Trend}) · Dir(${e.snapshot.h1Dir ?? 'N/A'}/${e.snapshot.m15Dir}/${e.snapshot.m5Dir}/Micro:${e.snapshot.microDir}[${e.snapshot.microState ?? '?'}]) · Trigger:${e.snapshot.triggerDir}(conf=${e.snapshot.triggerConfirmed}) · GEO-05:${e.snapshot.ngeo05 ?? 'N/A'} · Veredicto:${e.snapshot.verdict ?? 'N/A'}`,
      );
      lines.push('');
    }

    fs.appendFileSync(bitacoraPath, lines.join('\n'), 'utf8');
  } catch {
    // Fail-silent
  }
}

export function sortTicksChronologically<T extends { tickKey: string; timestamp: number }>(items: T[]): T[] {
  const extractKeyStamp = (tickKey: string, fallbackTs: number): string => {
    const m = tickKey.match(/TICK-(\d{8}-\d{6}-\d+)/);
    if (m) return m[1];
    return String(fallbackTs).padStart(16, '0');
  };
  return [...items].sort((a, b) => {
    const ka = extractKeyStamp(a.tickKey, a.timestamp);
    const kb = extractKeyStamp(b.tickKey, b.timestamp);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.timestamp - b.timestamp;
  });
}

export async function processForensicNarrator(
  panelStorageDir: string,
  chronologicalTicks: NarratorInputTick[],
): Promise<ForensicNarratorPayload> {
  const bookFile = path.join(panelStorageDir, 'narrador_forense.json');
  const bitacoraFile = path.join(panelStorageDir, 'narrador_bitacora.md');

  let book = createDefaultBook();
  let migrated = false;
  try {
    if (fs.existsSync(bookFile)) {
      const raw = await fs.promises.readFile(bookFile, 'utf8');
      if (raw && raw[0] !== '\0') {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.entries) && parsed.counters) {
          book = parsed;
          if (!book.counters.h1TrendVsDir) {
            book.counters.h1TrendVsDir = createEmptyCounter('Trend 1H ↔ Dirección 1H');
            migrated = true;
          }
        }
      }
    }
  } catch {
    book = createDefaultBook();
  }

  const orderedInputTicks = sortTicksChronologically(chronologicalTicks);
  const inputByTickKey = new Map<string, NarratorInputTick>();
  for (const t of orderedInputTicks) inputByTickKey.set(t.tickKey, t);

  // Backfill de H1 (contador h1TrendVsDir, activeSpans.dir_h1 y snapshot.h1Dir) si el libro previo no lo tenía
  if (
    orderedInputTicks.length > 0 &&
    (!book.activeSpans.dir_h1 ||
      (book.counters.h1TrendVsDir && book.counters.h1TrendVsDir.totalComparable === 0 && book.counters.totalCyclesTracked > 0))
  ) {
    const h1Counter = createEmptyCounter('Trend 1H ↔ Dirección 1H');
    let lastDirH1Span: ActiveStateSpan | null = null;
    for (const t of orderedInputTicks) {
      const f = t.forensic;
      const h1DirRaw = f.directions.h1?.direction ?? 'N/A';
      updatePairCounter(
        h1Counter,
        normalizeCanonicalDir(f.trends.h1.direction),
        normalizeCanonicalDir(h1DirRaw),
      );
      if (!lastDirH1Span || lastDirH1Span.currentValue !== h1DirRaw) {
        lastDirH1Span = {
          key: 'dir_h1',
          label: 'Dir 1H',
          currentValue: h1DirRaw,
          startedTick: t.tickKey,
          startedIso: t.timestampIso,
          startedPrice: f.market.currentPrice,
          cyclesActive: 1,
        };
      } else {
        lastDirH1Span.cyclesActive += 1;
      }
    }
    if (h1Counter.totalComparable > 0) {
      book.counters.h1TrendVsDir = h1Counter;
      migrated = true;
    }
    if (lastDirH1Span) {
      book.activeSpans.dir_h1 = lastDirH1Span;
      migrated = true;
    }
  }

  for (const existingEntry of book.entries) {
    if (!existingEntry.snapshot.h1Dir) {
      const matched = inputByTickKey.get(existingEntry.tickKey);
      if (matched?.forensic?.directions?.h1?.direction) {
        existingEntry.snapshot.h1Dir = matched.forensic.directions.h1.direction;
        migrated = true;
      }
    }
  }

  const seenSet = new Set<string>(book.processedTicks || []);
  const pending = orderedInputTicks.filter(t => !seenSet.has(t.tickKey));
  const newlyAddedEntries: NarratorCycleEntry[] = [];

  for (const tick of pending) {
    const f = tick.forensic;
    const changes: string[] = [];
    const continuations: string[] = [];

    const cH1T = updateSpan(book.activeSpans, 'trend_h1', 'Trend 1H', f.trends.h1.direction, tick, changes, continuations);
    const cM15T = updateSpan(book.activeSpans, 'trend_m15', 'Trend 15M', f.trends.m15.direction, tick, changes, continuations);
    const cM5T = updateSpan(book.activeSpans, 'trend_m5', 'Trend 5M', f.trends.m5.direction, tick, changes, continuations);
    const h1DirRaw = f.directions.h1?.direction ?? 'N/A';
    const cH1D = updateSpan(book.activeSpans, 'dir_h1', 'Dir 1H', h1DirRaw, tick, changes, continuations);
    const cM15D = updateSpan(book.activeSpans, 'dir_m15', 'Dir 15M', f.directions.m15.direction, tick, changes, continuations);
    const cM5D = updateSpan(book.activeSpans, 'dir_m5', 'Dir 5M', f.directions.m5.direction, tick, changes, continuations);

    const microDirLabel = f.directions.micro
      ? `${f.directions.micro.direction}${f.directions.micro.state ? ` [${f.directions.micro.state}]` : ''}`
      : 'SIN_DATO';
    const cMicroD = f.directions.micro
      ? updateSpan(book.activeSpans, 'dir_micro', 'MicroDir M5', microDirLabel, tick, changes, continuations)
      : false;

    const triggerCanon = normalizeCanonicalDir(f.trigger.microDirection || f.trigger.impulseSide);
    const microCanon = normalizeCanonicalDir(f.directions.micro?.direction);
    const triggerConfirmed = Boolean(f.trigger.isTriggerConfirmed || f.trigger.isImpulseReady);

    const h1TrendCanon = normalizeCanonicalDir(f.trends.h1.direction);
    const h1DirCanon = normalizeCanonicalDir(h1DirRaw);
    const m15TrendCanon = normalizeCanonicalDir(f.trends.m15.direction);
    const m15DirCanon = normalizeCanonicalDir(f.directions.m15.direction);
    const m5TrendCanon = normalizeCanonicalDir(f.trends.m5.direction);
    const m5DirCanon = normalizeCanonicalDir(f.directions.m5.direction);

    book.counters.totalCyclesTracked += 1;
    const trigRes = updatePairCounter(book.counters.triggerVsMicro, triggerCanon, microCanon, triggerConfirmed);
    const h1Res = updatePairCounter(book.counters.h1TrendVsDir!, h1TrendCanon, h1DirCanon);
    const m15Res = updatePairCounter(book.counters.m15TrendVsDir, m15TrendCanon, m15DirCanon);
    const m5Res = updatePairCounter(book.counters.m5TrendVsDir, m5TrendCanon, m5DirCanon);

    if (trigRes.isAlignedDir) {
      changes.push(`ACUERDO Trigger + MicroDirección: ambos ${triggerCanon}${triggerConfirmed ? ' (Trigger confirmado)' : ''}`);
    } else if (trigRes.relationText.startsWith('CONFLICTO')) {
      changes.push(`CONFLICTO Trigger (${triggerCanon}) vs MicroDirección (${microCanon})`);
    }

    const hasTransition = cH1T || cM15T || cM5T || cH1D || cM15D || cM5D || cMicroD || trigRes.isAlignedDir;
    const headline = buildCycleHeadline(
      tick,
      changes,
      trigRes.isAlignedDir,
      triggerCanon,
      microCanon,
      h1Res.isAlignedDir,
      m15Res.isAlignedDir,
      m5Res.isAlignedDir,
    );

    const entry: NarratorCycleEntry = {
      tickKey: tick.tickKey,
      timestamp: tick.timestamp,
      timestampIso: tick.timestampIso,
      price: f.market.currentPrice,
      hasTransition,
      triggerMicroAligned: trigRes.isAlignedDir,
      headline,
      changes,
      continuations,
      snapshot: {
        h1Trend: f.trends.h1.direction,
        m15Trend: f.trends.m15.direction,
        m5Trend: f.trends.m5.direction,
        h1Dir: h1DirRaw,
        m15Dir: f.directions.m15.direction,
        m5Dir: f.directions.m5.direction,
        microDir: microCanon,
        microState: f.directions.micro?.state ?? null,
        triggerDir: triggerCanon,
        triggerConfirmed,
        activeNeurons: tick.activeNeurons,
        ngeo05: f.ngeo05 ? f.ngeo05.verdict : null,
        verdict: tick.verdictSummary,
      },
    };

    book.entries.unshift(entry);
    newlyAddedEntries.push(entry);
    seenSet.add(tick.tickKey);
  }

  if (newlyAddedEntries.length > 0 || migrated) {
    book.entries = book.entries.slice(0, MAX_NARRATOR_ENTRIES);
    book.processedTicks = Array.from(seenSet).slice(-MAX_PROCESSED_KEYS);

    try {
      if (!fs.existsSync(panelStorageDir)) {
        fs.mkdirSync(panelStorageDir, { recursive: true });
      }
      await fs.promises.writeFile(bookFile, JSON.stringify(book, null, 2), 'utf8');
      if (newlyAddedEntries.length > 0) {
        appendBitacoraMarkdown(bitacoraFile, newlyAddedEntries);
      }
    } catch {
      // Fail-silent
    }
  }

  return {
    updatedAt: Date.now(),
    documentPath: bitacoraFile,
    counters: book.counters,
    activeSpans: book.activeSpans,
    entries: book.entries,
  };
}
