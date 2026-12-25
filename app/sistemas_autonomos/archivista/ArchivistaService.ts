import fs from 'fs';
import path from 'path';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { getBrokerDir } from '@/app/sistemas_autonomos/receptor_vital/BrokerRegistry';
import { getNexusDataDir } from '@/app/lib/nexus-paths';

// ==============================================================================
// 📦 NEXUS ARCHIVISTA SERVICE — SISTEMA AUTÓNOMO DE ESCRITURA EN DISCO
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Recibir datos de señales y auditorías desde la RAM
// y persistirlos en el disco duro de forma ASÍNCRONA y NO BLOQUEANTE.
//
// PROHIBICIONES ESTRICTAS:
//   ✗ Este servicio NO ejecuta matemáticas de trading.
//   ✗ Este servicio NO atiende peticiones HTTP.
//   ✗ Este servicio NO toca archivos de Gestión de Riesgo (competencia de Node.js).
//   ✗ Este servicio NO guarda velas OHLCV (MetaTrader las reenvía al reconectar).
//
// MECÁNICA: Cola interna en RAM → Reloj de 5s (señales) y 30s (auditoría) → Disco
// ==============================================================================

const DATA_DIR = getNexusDataDir();

// [BUNKER MULTIBROKER] Las carpetas de tickets son DINÁMICAS según el broker activo.
// getBrokerDir() lee el broker desde BrokerRegistry (RAM → disco → fallback XM).
const DIRS = {
  DASHBOARD:          path.join(DATA_DIR, 'dashboard_activos'),
  AUDIT:              path.join(DATA_DIR, 'auditoria_historica'),
  // [DINÁMICAS] Se resuelven en tiempo de ejecución vía getBrokerDir()
  TICKETS_APROBACION: '__DYNAMIC__',
  TICKETS_CIERRE:     '__DYNAMIC__',
};

// Resuelve la ruta real según el broker activo en el momento de escritura
function resolverDirBroker(folder: keyof typeof DIRS): string {
  if (folder === 'TICKETS_APROBACION') return getBrokerDir('tickets_aprobacion');
  if (folder === 'TICKETS_CIERRE')     return getBrokerDir('tickets_cierre');
  return DIRS[folder] as string;
}

// Cola interna de escrituras pendientes (RAM pura)
interface WriteTask {
  folder: keyof typeof DIRS;
  filename: string;
  data: any;
  type: 'SAVE' | 'DELETE';
}

const writeQueue: WriteTask[] = [];
let isFlushingFast  = false;
let isFlushingSlow  = false;

// ==============================================================================
// COLA DE ENTRADA — Node.js deposita aquí y regresa INMEDIATAMENTE
// ==============================================================================

export function encolarGuardado(folder: keyof typeof DIRS, filename: string, data: any): void {
  // Reemplaza si ya existe una tarea pendiente para el mismo archivo
  const existingIndex = writeQueue.findIndex(t => t.folder === folder && t.filename === filename && t.type === 'SAVE');
  if (existingIndex >= 0) {
    writeQueue[existingIndex].data = data; // Actualiza con el dato más reciente
  } else {
    writeQueue.push({ folder, filename, data, type: 'SAVE' });
  }
}

export function encolarBorrado(folder: keyof typeof DIRS, filename: string): void {
  // Elimina cualquier guardado pendiente del mismo archivo
  const idx = writeQueue.findIndex(t => t.folder === folder && t.filename === filename && t.type === 'SAVE');
  if (idx >= 0) writeQueue.splice(idx, 1);
  // Agrega tarea de borrado
  writeQueue.push({ folder, filename, data: null, type: 'DELETE' });
}

// [FASE 2B] COLA DE TICKETS — Historial inmutable de operaciones del broker
// A diferencia de encolarGuardado(), los tickets NUNCA se deduplican:
// cada aprobación y cada cierre es un evento único e irrepetible en el tiempo.
export function encolarTicket(
  tipo: 'TICKETS_APROBACION' | 'TICKETS_CIERRE',
  filename: string,
  data: any
): void {
  writeQueue.push({ folder: tipo, filename, data, type: 'SAVE' });
}

// ==============================================================================
// MOTOR DE VACIADO ASÍNCRONO — Ejecuta las escrituras sin bloquear Node.js
// ==============================================================================

async function vaciarCola(): Promise<void> {
  if (writeQueue.length === 0) return;

  // Toma una copia de las tareas actuales y limpia la cola para nuevas entradas
  const tareas = writeQueue.splice(0, writeQueue.length);

  for (const tarea of tareas) {
    try {
      // [BUNKER MULTIBROKER] Resuelve la ruta dinámica del broker activo para tickets
      const dirPath = resolverDirBroker(tarea.folder);
      const filePath = path.join(dirPath, `${tarea.filename}.json`);

      if (tarea.type === 'DELETE') {
        try {
          await fs.promises.unlink(filePath);
        } catch {
          // Si el archivo no existe, ignorar silenciosamente
        }
      } else {
        // Asegura que la carpeta exista antes de escribir
        await fs.promises.mkdir(dirPath, { recursive: true });
        await fs.promises.writeFile(filePath, JSON.stringify(tarea.data, null, 2), 'utf-8');
      }
    } catch (error: any) {
      // [C3] ERROR VISIBLE — ya no es silencioso. Se registra en el sistema de auditoría
      // para que el operador lo vea en el dashboard, además del log de consola.
      const errMsg = `[ARCHIVISTA] Error ${tarea.type} en ${tarea.folder}/${tarea.filename}: ${error?.message || error}`;
      console.error(errMsg);
      // Escribe el evento de fallo en la auditoría global — visible en dashboard
      BackendCoreService.saveAudit({
        signalId:   `ARCH-ERR-${Date.now()}`,
        event:      'ARCHIVISTA_DISK_ERROR',
        message:    errMsg,
        folder:     tarea.folder,
        filename:   tarea.filename,
        taskType:   tarea.type,
        timestamp:  Date.now(),
      }).catch(() => {}); // fire-and-forget — no bloquear el Archivista
    }
  }
}

// ==============================================================================
// RELOJES AUTÓNOMOS — Se activan al iniciar el servidor y corren en segundo plano
// ==============================================================================

let fastIntervalRef: NodeJS.Timeout | null = null;
let slowIntervalRef: NodeJS.Timeout | null = null;

export function iniciarArchivista(): void {
  if (fastIntervalRef || slowIntervalRef) {
    console.log('[ARCHIVISTA] Ya está en ejecución. No se inicia doble instancia.');
    return;
  }

  // Carril RÁPIDO: cada 2 segundos — [C5] reducido de 5s para minimizar pérdida de señales en crash
  fastIntervalRef = setInterval(async () => {
    if (isFlushingFast) return;
    isFlushingFast = true;
    try {
      await vaciarCola();
    } finally {
      isFlushingFast = false;
    }
  }, 2000);

  // Carril LENTO: cada 30s — snapshot OHLCV a disco (recuperación ante reinicio de Node.js)
  // ══════════════════════════════════════════════════════════════════════════════
  // RESPONSABILIDAD: Lee la RAM (g.__nexus_ohlcv_store) y persiste en disco.
  // C0, Recepcionista y el pipeline NO saben que esto ocurre.
  // Si Node.js reinicia → loadStoreFromDisk() en history/route.ts lo recupera solo.
  // Guard: si el store está vacío (EA no conectó aún) → no escribe nada.
  // ══════════════════════════════════════════════════════════════════════════════
  slowIntervalRef = setInterval(async () => {
    if (isFlushingSlow) return;
    isFlushingSlow = true;
    try {
      const g = global as any;
      const ohlcvStore: Map<string, any[]> | undefined = g.__nexus_ohlcv_store;

      if (ohlcvStore && ohlcvStore.size > 0) {
        // Convierte Map → objeto plano para JSON serializable
        const snapshot: Record<string, any[]> = {};
        let totalCandles = 0;
        for (const [key, candles] of ohlcvStore.entries()) {
          snapshot[key] = candles;
          totalCandles += candles.length;
        }
        // Escritura síncrona de LocalStoreService (disco local PC — no bloquea el pipeline)
        LocalStoreService.saveJSON('MARKET', 'ohlcv_store', snapshot);
        console.log(`[ARCHIVISTA] 💾 Snapshot OHLCV guardado: ${ohlcvStore.size} símbolos/TF | ${totalCandles} velas totales.`);
      }
      // Ciclo de mantenimiento completado
      console.log('[ARCHIVISTA] Ciclo de mantenimiento completado.');
    } finally {
      isFlushingSlow = false;
    }
  }, 30000);

  console.log('[ARCHIVISTA] ✅ Sistema Autónomo de Escritura iniciado. Carril rápido: 2s | Mantenimiento: 30s');
}

export function detenerArchivista(): void {
  if (fastIntervalRef) { clearInterval(fastIntervalRef); fastIntervalRef = null; }
  if (slowIntervalRef) { clearInterval(slowIntervalRef); slowIntervalRef = null; }
  console.log('[ARCHIVISTA] Sistema detenido.');
}
