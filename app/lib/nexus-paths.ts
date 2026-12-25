/**
 * nexus-paths.ts
 * ─────────────────────────────────────────────────────────────
 * Punto central para resolver la ruta raíz de nexus_data.
 *
 * PRODUCCIÓN (Electron):
 *   Electron pasa NEXUS_DATA_PATH = AppData\Roaming\NexusMarketEngine\nexus_data
 *   → Los datos persisten entre actualizaciones.
 *
 * DESARROLLO (npm run dev):
 *   NEXUS_DATA_PATH no está definido → se usa process.cwd()/nexus_data
 *   → Comportamiento idéntico al anterior, cero cambios en dev.
 *
 * USO:
 *   import { getNexusDataDir } from '@/app/lib/nexus-paths';
 *   const DATA_DIR = getNexusDataDir();
 * ─────────────────────────────────────────────────────────────
 */

import path from 'path';
import fs from 'fs';

/**
 * Devuelve la ruta raíz de nexus_data.
 * Prioridad: NEXUS_DATA_PATH env var → AppData/Roaming/ai-studio-applet/nexus_data (en Electron) → process.cwd()/nexus_data
 */
export function getNexusDataDir(): string {
  if (process.env.NEXUS_DATA_PATH) {
    return process.env.NEXUS_DATA_PATH;
  }
  if (process.env.APPDATA) {
    const roamingData = path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data');
    if (fs.existsSync(roamingData)) {
      return roamingData;
    }
  }
  return path.join(process.cwd(), 'nexus_data');
}

/**
 * Construye una ruta relativa dentro de nexus_data.
 * Equivalente a path.join(getNexusDataDir(), ...segments)
 *
 * Ejemplo:
 *   nexusPath('brokers_admin', 'XM', 'tickets')
 *   → "<nexus_data>/brokers_admin/XM/tickets"
 */
export function nexusPath(...segments: string[]): string {
  return path.join(getNexusDataDir(), ...segments);
}
