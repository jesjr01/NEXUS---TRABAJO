import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';

// ==============================================================================
// AGENTE AUTÓNOMO: ReconciliadorForense
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Calcular la diferencia entre tickets APROBADOS
// y tickets con CIERRE registrado en disco.
//
// ACTIVACIÓN: Por solicitud del EA en cada arranque.
// ESTADO:     Sin estado persistente. Sin timers. Sin loops. Se apaga solo.
// RAM:        NO TOCA ninguna capa ni __nexus_store.
// DISCO:      Lee nexus_data/brokers_admin/*/tickets_aprobacion/ y tickets_cierre/
// ==============================================================================

export interface PendingClosureTicket {
  tradeId:   string;
  mt5Ticket: string;
  symbol:    string;
}

export class ReconciliadorForense {
  private static readonly BASE_DIR = nexusPath('brokers_admin');

  /**
   * Devuelve la lista de tickets APROBADOS que NO tienen un archivo de cierre
   * en disco. Estos son los únicos candidatos a ser verificados por el EA.
   *
   * Algoritmo:
   * 1. Leer todos los archivos de tickets_aprobacion/ → set de aprobados
   * 2. Leer todos los archivos de tickets_cierre/     → set de cerrados
   * 3. Diferencia: aprobados - cerrados = pendientes de verificación
   */
  public static async getPendingClosures(): Promise<PendingClosureTicket[]> {
    const pending: PendingClosureTicket[] = [];

    if (!fs.existsSync(ReconciliadorForense.BASE_DIR)) return pending;

    let brokerDirs: string[];
    try {
      brokerDirs = await fsPromises.readdir(ReconciliadorForense.BASE_DIR);
    } catch {
      return pending;
    }

    for (const brokerDir of brokerDirs) {
      const aprobacionDir = path.join(
        ReconciliadorForense.BASE_DIR, brokerDir, 'tickets_aprobacion'
      );
      const cierreDir = path.join(
        ReconciliadorForense.BASE_DIR, brokerDir, 'tickets_cierre'
      );

      if (!fs.existsSync(aprobacionDir)) continue;

      // ── PASO 1: Construir set de tradeIds ya cerrados (búsqueda O(1)) ─────
      // CRÍTICO: Los archivos en tickets_cierre/ tienen nombre {tradeId}_{timestamp}.json
      // No se puede usar el nombre del archivo — se debe leer el campo tradeId del JSON
      const closedSet = new Set<string>();
      if (fs.existsSync(cierreDir)) {
        try {
          const cierreFiles = await fsPromises.readdir(cierreDir);
          for (const file of cierreFiles) {
            if (!file.endsWith('.json')) continue;
            try {
              const cierrePath = path.join(cierreDir, file);
              const raw = await fsPromises.readFile(cierrePath, 'utf-8');
              const data = JSON.parse(raw);
              if (data.tradeId) closedSet.add(data.tradeId as string);
            } catch {
              // Archivo corrupto → ignorar
            }
          }
        } catch {
          // Si no se puede leer la carpeta de cierres, continuar con set vacío
        }
      }

      // ── PASO 2: Leer aprobados y filtrar los que ya tienen cierre ─────────
      let aprobacionFiles: string[];
      try {
        aprobacionFiles = await fsPromises.readdir(aprobacionDir);
      } catch {
        continue;
      }

      for (const file of aprobacionFiles) {
        if (!file.endsWith('.json')) continue;
        try {
          const filePath = path.join(aprobacionDir, file);
          const raw      = await fsPromises.readFile(filePath, 'utf-8');
          const data     = JSON.parse(raw);

          const tradeId:   string = data.tradeId   || '';
          const mt5Ticket: string = String(data.mt5Ticket || '');
          const symbol:    string = data.symbol    || '';

          // Guard: datos mínimos requeridos
          if (!tradeId || !mt5Ticket || mt5Ticket === '0') continue;

          // ── PASO 3: Solo los que NO tienen cierre registrado ─────────────
          if (closedSet.has(tradeId)) continue;

          pending.push({ tradeId, mt5Ticket, symbol });
        } catch {
          // Archivo corrupto o mal formado → ignorar silenciosamente
        }
      }
    }

    console.log(
      `[RECONCILIADOR FORENSE] 🔍 Tickets pendientes de verificación: ${pending.length}`
    );
    return pending;
  }
}
