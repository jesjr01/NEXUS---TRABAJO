import fs from 'fs';
import path from 'path';
import { WorkerPoolManager } from '@/app/sistema_administracion/workers/WorkerPoolManager';
import { nexusPath } from '@/app/lib/nexus-paths';

// ============================================================================
// SAI STORE — Abstracción de I/O del territorio soberano nexus_data/sai_forense/
// ============================================================================
// Centraliza todas las rutas y operaciones de disco del SAI.
// Ningún agente escribe rutas hardcodeadas — todo pasa por aquí.
// ============================================================================

const ROOT = nexusPath('sai_forense');

export const SAI_PATHS = {
  root:              ROOT,
  superJsons:        path.join(ROOT, 'super_jsons'),
  senalesVivas:      path.join(ROOT, 'senales_vivas'),
  historialQuantum:  path.join(ROOT, 'historial_quantum'),
  matrices:          path.join(ROOT, 'matrices'),
  reportes:          path.join(ROOT, 'reportes'),
  processedLog:      path.join(ROOT, 'processed_tickets.json'),
};

// Garantizar que todos los directorios del territorio soberano existen
export function ensureSAIDirectories(): void {
  const dirs = [
    SAI_PATHS.superJsons,
    SAI_PATHS.senalesVivas,
    path.join(SAI_PATHS.historialQuantum, 'SCALPING'),
    path.join(SAI_PATHS.historialQuantum, 'INTRADAY'),
    path.join(SAI_PATHS.historialQuantum, 'SWING'),
    path.join(SAI_PATHS.historialQuantum, 'POSITION'),
    SAI_PATHS.matrices,
    SAI_PATHS.reportes,
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

export class SAIStore {

  // ── SEÑALES VIVAS ────────────────────────────────────────────────────────
  static async writeSenalViva(tradeId: string, data: object): Promise<void> {
    const p = path.join(SAI_PATHS.senalesVivas, `${tradeId}.json`);
    await SAIStore._write(p, data);
  }

  static readSenalViva(tradeId: string): any | null {
    const p = path.join(SAI_PATHS.senalesVivas, `${tradeId}.json`);
    return SAIStore._readJson(p);
  }

  static deleteSenalViva(tradeId: string): void {
    const p = path.join(SAI_PATHS.senalesVivas, `${tradeId}.json`);
    try { fs.unlinkSync(p); } catch { /* no existe, ok */ }
  }

  static listSenalesVivas(): string[] {
    try {
      return fs.readdirSync(SAI_PATHS.senalesVivas)
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace('.json', ''));
    } catch { return []; }
  }

  // ── HISTORIAL QUANTUM ────────────────────────────────────────────────────
  static async writeSuperJson(symbol: string, closeTime: number, tradeId: string, style: string, data: object): Promise<void> {
    const validStyle = ['SCALPING', 'INTRADAY', 'SWING', 'POSITION'].includes(style) ? style : 'SCALPING';
    const dir = path.join(SAI_PATHS.historialQuantum, validStyle);
    const p   = path.join(dir, `${symbol}_${closeTime}_${tradeId}.json`);
    await SAIStore._write(p, data);
  }

  static readHistorialQuantum(market?: string, style?: string, limit = 200): any[] {
    const results: any[] = [];
    const styles = style ? [style] : ['SCALPING', 'INTRADAY', 'SWING', 'POSITION'];
    for (const s of styles) {
      const dir = path.join(SAI_PATHS.historialQuantum, s);
      if (!fs.existsSync(dir)) continue;
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
      for (const file of files) {
        if (market && !file.startsWith(market)) continue;
        const data = SAIStore._readJson(path.join(dir, file));
        if (data) results.push(data);
      }
    }
    return results.slice(-limit);
  }

  // ── MATRICES ─────────────────────────────────────────────────────────────
  static async writeMatrix(market: string, data: object): Promise<void> {
    const p = path.join(SAI_PATHS.matrices, `${market}_performance_matrix.json`);
    await SAIStore._write(p, data);
  }

  static async writeAccountability(market: string, data: object): Promise<void> {
    const p = path.join(SAI_PATHS.matrices, `${market}_model_accountability.json`);
    await SAIStore._write(p, data);
  }

  static async writeGlobalHealth(data: object): Promise<void> {
    const p = path.join(SAI_PATHS.matrices, 'global_system_health.json');
    await SAIStore._write(p, data);
  }

  static readMatrix(market: string): any | null {
    const p = path.join(SAI_PATHS.matrices, `${market}_performance_matrix.json`);
    return SAIStore._readJson(p);
  }

  static readGlobalHealth(): any | null {
    return SAIStore._readJson(path.join(SAI_PATHS.matrices, 'global_system_health.json'));
  }

  // ── REPORTES ─────────────────────────────────────────────────────────────
  static async writeReporte(data: object): Promise<void> {
    const fecha = new Date().toISOString().split('T')[0];
    const p = path.join(SAI_PATHS.reportes, `reporte_${fecha}.json`);
    await SAIStore._write(p, data);
  }

  static readLastReporte(): any | null {
    try {
      const files = fs.readdirSync(SAI_PATHS.reportes)
        .filter(f => f.endsWith('.json'))
        .sort();
      if (files.length === 0) return null;
      return SAIStore._readJson(path.join(SAI_PATHS.reportes, files[files.length - 1]));
    } catch { return null; }
  }

  // ── REGISTRO DE TICKETS PROCESADOS ───────────────────────────────────────
  static loadProcessedTickets(): Set<string> {
    try {
      const raw = fs.readFileSync(SAI_PATHS.processedLog, 'utf-8').trim();
      return new Set(JSON.parse(raw));
    } catch { return new Set(); }
  }

  static async saveProcessedTickets(set: Set<string>): Promise<void> {
    const arr = Array.from(set).slice(-1000); // mantener máx 1000
    await SAIStore._write(SAI_PATHS.processedLog, arr);
  }

  // ── STATUS GENERAL ───────────────────────────────────────────────────────
  static getStatus(): object {
    const superJsonCount  = SAIStore._countFiles(SAI_PATHS.superJsons);
    const senalesCount    = SAIStore._countFiles(SAI_PATHS.senalesVivas);
    const matricesExist   = fs.existsSync(SAI_PATHS.matrices) &&
                            fs.readdirSync(SAI_PATHS.matrices).length > 0;
    const lastReporte     = SAIStore.readLastReporte();
    const processed       = SAIStore.loadProcessedTickets();

    return {
      superJsonsGenerated: superJsonCount,
      senalesVivasActivas: senalesCount,
      matricesDisponibles: matricesExist,
      ticketsProcesados:   processed.size,
      ultimoReporte:       lastReporte?.generatedAt || null,
    };
  }

  // ── HELPERS INTERNOS ─────────────────────────────────────────────────────
  private static async _write(filePath: string, data: any): Promise<void> {
    await WorkerPoolManager.io({ type: 'WRITE', filePath, data })
      .catch(async () => {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      });
  }

  private static _readJson(filePath: string): any | null {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8').trim();
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  private static _countFiles(dir: string): number {
    try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')).length; }
    catch { return 0; }
  }
}
