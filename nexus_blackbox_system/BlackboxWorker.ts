import { parentPort } from 'worker_threads';
import * as fs from 'fs';
import * as path from 'path';

// ==============================================================================
// 📡 NEXUS BLACKBOX WORKER — HILO AISLADO FUERA DEL SISTEMA APP
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Serializar y guardar en el disco duro.
// TOTALMENTE DESACOPLADO. Corre en su propio proceso de Node.js.
// ==============================================================================

const NEXUS_BASE = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
const DATA_DIR = path.join(NEXUS_BASE, 'CAJA_NEGRA');

// ── MANEJADOR DE MENSAJES (COLA ASÍNCRONA) ────────────────────────────────────
if (parentPort) {
  parentPort.on('message', async (message: any) => {
    if (message.type === 'SAVE_TRACE') {
      try {
        const { status, pair, style, id, payload, extendedMeta } = message;

        // Formato seguro: [ID].json (sin caracteres peligrosos)
        const safeId     = String(id).replace(/[^a-zA-Z0-9_-]/g, '');
        const safePair   = String(pair).replace(/[^a-zA-Z0-9_-]/g, '') || 'UNKNOWN_PAIR';
        const safeStyle  = String(style).replace(/[^a-zA-Z0-9_-]/g, '') || 'UNKNOWN_STYLE';
        const safeStatus = String(status).replace(/[^a-zA-Z0-9_-]/g, '') || 'ERROR';

        // YYYY-MM-DD
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `${safePair}_${safeId}.json`;

        // Crear carpeta dinámica: /PAR/ESTILO/FECHA/ESTADO/
        const targetDir = path.join(DATA_DIR, safePair, safeStyle, dateStr, safeStatus);

        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const filepath = path.join(targetDir, filename);

        const finalPayload = {
          blackbox_timestamp: new Date().toISOString(),
          status,
          ...(extendedMeta || {}),
          id,
          trace: payload
        };

        // Escritura asíncrona ciega (fire-and-forget en su propio hilo)
        await fs.promises.writeFile(
          filepath,
          JSON.stringify(finalPayload, null, 2),
          'utf8'
        );

        // Rotación de 40 archivos estrictamente para RECHAZADA (Protección de disco por fecha de modificación real)
        if (safeStatus === 'RECHAZADA') {
          try {
            const archivos = await fs.promises.readdir(targetDir);
            const jsons = archivos.filter(f => f.endsWith('.json'));
            if (jsons.length > 40) {
              const filesWithStats = await Promise.all(
                jsons.map(async (name) => {
                  const stat = await fs.promises.stat(path.join(targetDir, name)).catch(() => null);
                  return { name, time: stat ? stat.mtimeMs : 0 };
                })
              );
              filesWithStats.sort((a, b) => a.time - b.time);
              const aBorrar = filesWithStats.length - 40;
              for (let i = 0; i < aBorrar; i++) {
                await fs.promises.unlink(path.join(targetDir, filesWithStats[i].name)).catch(() => null);
              }
            }
          } catch (e) {}
        }

      } catch (error) {
        // Fallo en silencio para jamás afectar el sistema maestro
        console.error('[BLACKBOX WORKER] Falla al escribir rastro en disco:', error);
      }
    }
  });
}
