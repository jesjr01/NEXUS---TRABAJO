/**
 * Capa6ReplayCollector.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * SISTEMA CAJA NEGRA — RECOLECTOR DIARIO DE TELEMETRÍA Y REPLAY PARA CAPA 6 (M5)
 * Ubicación: nexus_blackbox_system/capa6_replay_telemetry/Capa6ReplayCollector.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   1. Recibir snapshots operacionales en vivo o histórico de Capa 5 (M1–M4 + C1).
 *   2. Esperar el horizonte de 12 velas M5 para cerrar el TPReplayRecord.
 *   3. Persistir los registros PARTICIONADOS POR DÍA (data/YYYY-MM-DD.json).
 *   4. Permitir inyección de días pasados sin duplicados ni archivos infinitos.
 *   5. Cargar todos los días consolidados cronológicamente para el entrenamiento.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  Capa6InputPayload,
  Side,
  TargetId,
  M5TrainingCandle,
  TPReplayRecord,
  CAPA6_CONFIG
} from '../../app/services/trading/library/signal/EURUSD/Scalping/types/Capa6Model';

export interface PendingSnapshot {
  readonly timestamp: number;
  readonly input: Capa6InputPayload;
  readonly side: Side;
  readonly activationM5: number;
  readonly entryPrice: number;
  readonly pipSize: number;
  readonly targetPips: Readonly<Record<TargetId, number>>;
  readonly stopPips: number;
  readonly collectedCandles: M5TrainingCandle[];
}

export class Capa6ReplayCollector {
  private static instance: Capa6ReplayCollector | null = null;
  private readonly storageDir: string;
  private readonly pendingFile: string;
  private readonly pendingSnapshots: PendingSnapshot[] = [];
  private readonly requiredHorizonBars: number;

  private constructor() {
    const nexusBase = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
    this.storageDir = path.join(nexusBase, 'CAJA_NEGRA', '_K1_CAPA6_REPLAY', 'data');
    this.pendingFile = path.join(nexusBase, 'CAJA_NEGRA', '_K1_CAPA6_REPLAY', 'pending_snapshots.json');
    this.requiredHorizonBars = CAPA6_CONFIG.probabilityHorizonM5Bars || 12;

    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
    this.loadPendingSnapshots();
  }

  /**
   * Carga snapshots pendientes persistidos en disco para tolerar reinicios.
   */
  private loadPendingSnapshots(): void {
    try {
      if (fs.existsSync(this.pendingFile)) {
        const raw = fs.readFileSync(this.pendingFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.pendingSnapshots.push(...parsed);
        }
      }
    } catch {
      // Ignorar fallo de lectura sin corromper el runtime
    }
  }

  /**
   * Sincroniza snapshots pendientes a disco.
   */
  private savePendingSnapshots(): void {
    try {
      fs.writeFileSync(this.pendingFile, JSON.stringify(this.pendingSnapshots, null, 2), 'utf-8');
    } catch {
      // Ignorar fallo de escritura transitoria
    }
  }

  public static getInstance(): Capa6ReplayCollector {
    if (!Capa6ReplayCollector.instance) {
      Capa6ReplayCollector.instance = new Capa6ReplayCollector();
    }
    return Capa6ReplayCollector.instance;
  }

  /**
   * Convierte un timestamp epoch (ms o s) a formato YYYY-MM-DD (UTC).
   */
  private getDayKey(timestamp: number): string {
    const ms = timestamp > 1e11 ? timestamp : timestamp * 1000;
    const date = new Date(ms);
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  /**
   * Registra un snapshot en la vela de decisión T con deduplicación e idempotencia.
   */
  public registerSnapshot(
    timestamp: number,
    input: Capa6InputPayload,
    side: Side,
    activationM5: number,
    entryPrice: number,
    pipSize: number,
    targetPips: Readonly<Record<TargetId, number>>,
    stopPips: number
  ): void {
    if (!Number.isFinite(timestamp) || !Number.isFinite(entryPrice) || entryPrice <= 0) {
      return;
    }

    // Deduplicación estricta: evitar registros duplicados por el mismo timestamp
    if (this.pendingSnapshots.some(s => s.timestamp === timestamp)) {
      return;
    }

    this.pendingSnapshots.push({
      timestamp,
      input,
      side,
      activationM5,
      entryPrice,
      pipSize: pipSize > 0 ? pipSize : 0.0001,
      targetPips,
      stopPips,
      collectedCandles: []
    });

    if (this.pendingSnapshots.length > 1000) {
      this.pendingSnapshots.shift();
    }
    this.savePendingSnapshots();
  }

  /**
   * Alimenta una vela M5 cerrada y completa registros que alcancen 12 velas.
   * Valida deduplicación de velas por timestamp.
   */
  public feedM5Candle(candle: M5TrainingCandle): void {
    if (!candle || !Number.isFinite(candle.timestamp) || candle.high < candle.low) {
      return;
    }

    const completed: TPReplayRecord[] = [];
    const remaining: PendingSnapshot[] = [];
    let stateChanged = false;

    for (const pending of this.pendingSnapshots) {
      if (candle.timestamp > pending.timestamp) {
        // Evitar duplicar la misma vela alimentada repetidamente
        if (!pending.collectedCandles.some(c => c.timestamp === candle.timestamp)) {
          pending.collectedCandles.push(candle);
          stateChanged = true;
        }
      }

      if (pending.collectedCandles.length >= this.requiredHorizonBars) {
        completed.push({
          timestamp: pending.timestamp,
          input: pending.input,
          side: pending.side,
          activationM5: pending.activationM5,
          entryPrice: pending.entryPrice,
          pipSize: pending.pipSize,
          targetPips: pending.targetPips,
          stopPips: pending.stopPips,
          candles: Object.freeze([...pending.collectedCandles])
        });
        stateChanged = true;
      } else {
        remaining.push(pending);
      }
    }

    this.pendingSnapshots.length = 0;
    this.pendingSnapshots.push(...remaining);

    if (stateChanged) {
      this.savePendingSnapshots();
    }

    if (completed.length > 0) {
      this.persistCompletedRecords(completed);
    }
  }

  /**
   * Ingesta por lote de registros históricos preconstruidos.
   */
  public ingestHistoricalRecords(records: readonly TPReplayRecord[]): void {
    if (!Array.isArray(records) || records.length === 0) return;
    this.persistCompletedRecords(records);
  }

  /**
   * Lee todos los registros históricos uniendo todos los archivos YYYY-MM-DD.json.
   */
  public loadAllRecords(): TPReplayRecord[] {
    try {
      if (!fs.existsSync(this.storageDir)) return [];

      const files = fs.readdirSync(this.storageDir).filter(f => f.endsWith('.json'));
      const allRecords: TPReplayRecord[] = [];

      for (const file of files) {
        const filePath = path.join(this.storageDir, file);
        try {
          const raw = fs.readFileSync(filePath, 'utf-8');
          const data = JSON.parse(raw);
          if (Array.isArray(data)) {
            allRecords.push(...data);
          }
        } catch {
          // Ignorar archivo corrupto individual sin detener el resto
        }
      }

      // Desduplicar por timestamp exacto y ordenar cronológicamente
      const map = new Map<number, TPReplayRecord>();
      for (const rec of allRecords) {
        map.set(rec.timestamp, rec);
      }

      return Array.from(map.values()).sort((a, b) => a.timestamp - b.timestamp);
    } catch {
      return [];
    }
  }

  /**
   * Lista de fechas disponibles registradas en disco.
   */
  public getAvailableDates(): string[] {
    try {
      if (!fs.existsSync(this.storageDir)) return [];
      return fs.readdirSync(this.storageDir)
        .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .map(f => f.replace('.json', ''))
        .sort();
    } catch {
      return [];
    }
  }

  /**
   * Total consolidado de registros entre todos los días.
   */
  public getRecordCount(): number {
    return this.loadAllRecords().length;
  }

  /**
   * Guarda los registros particionados en su respectivo archivo diario data/YYYY-MM-DD.json.
   */
  private persistCompletedRecords(newRecords: readonly TPReplayRecord[]): void {
    try {
      // Agrupar registros entrantes por su fecha YYYY-MM-DD
      const groups = new Map<string, TPReplayRecord[]>();

      for (const rec of newRecords) {
        const dayKey = this.getDayKey(rec.timestamp);
        const list = groups.get(dayKey) || [];
        list.push(rec);
        groups.set(dayKey, list);
      }

      // Escribir en cada archivo diario de forma independiente
      for (const [dayKey, dayRecords] of groups.entries()) {
        const dayFile = path.join(this.storageDir, `${dayKey}.json`);
        let existingDayRecords: TPReplayRecord[] = [];

        if (fs.existsSync(dayFile)) {
          try {
            const raw = fs.readFileSync(dayFile, 'utf-8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              existingDayRecords = parsed;
            }
          } catch {
            existingDayRecords = [];
          }
        }

        const dayMap = new Map<number, TPReplayRecord>();
        for (const r of existingDayRecords) dayMap.set(r.timestamp, r);
        for (const r of dayRecords) dayMap.set(r.timestamp, r);

        const merged = Array.from(dayMap.values()).sort((a, b) => a.timestamp - b.timestamp);
        fs.writeFileSync(dayFile, JSON.stringify(merged, null, 2), 'utf-8');
      }
    } catch (err) {
      console.error('[Capa6ReplayCollector] Error al persistir registros diarios:', err);
    }
  }
}
