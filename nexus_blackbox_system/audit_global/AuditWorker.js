// ==============================================================================
// 📡 NEXUS AUDIT WORKER — HILO PARALELO DE AUDITORÍA GLOBAL
// ==============================================================================
// ARCHIVO: AuditWorker.js (JavaScript puro — Node.js worker_threads)
// RESPONSABILIDAD: Recibir telemetría, procesar detectores y guardar en _AUDIT/
// TOTALMENTE DESACOPLADO del hilo principal de trading y de BlackboxWorker.js.
//
// [FASE 1 — 2026-10-13] Extendido con prefixMap para 5 categorías:
//                       MOTORES, DECISION, RISK, EXECUTION, ABORT, GLOBAL.
// ==============================================================================

const { parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');

const NEXUS_BASE = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
const DATA_DIR = path.join(NEXUS_BASE, 'CAJA_NEGRA', '_AUDIT');

if (parentPort) {
  parentPort.on('message', async (message) => {
    if (message.type === 'AUDIT_CYCLE') {
      try {
        const { pair, style, snapshotId, report, auditCategory } = message;

        const safePair = String(pair).replace(/[^a-zA-Z0-9_-]/g, '') || 'EURUSD';
        const safeStyle = String(style).replace(/[^a-zA-Z0-9_-]/g, '') || 'SCALPING';
        const safeId = String(snapshotId).replace(/[^a-zA-Z0-9_-]/g, '') || String(Date.now());

        // [FASE 1] Mapa de prefijos por categoría
        const prefixMap = {
          'MOTORES':   'AUDIT_MOTORES',
          'DECISION':  'AUDIT_DECISION',
          'RISK':      'AUDIT_RISK',
          'EXECUTION': 'AUDIT_EXECUTION',
          'ABORT':     'AUDIT_ABORT',
          'GLOBAL':    'AUDIT_GLOBAL'
        };
        const prefix = prefixMap[auditCategory] || 'AUDIT_GLOBAL';

        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `${prefix}_${safePair}_${safeId}.json`;

        const targetDir = path.join(DATA_DIR, safePair, safeStyle, dateStr);

        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const filepath = path.join(targetDir, filename);

        await fs.promises.writeFile(
          filepath,
          JSON.stringify(report, null, 2),
          'utf8'
        );

        console.log(`✅ [AUDITOR GLOBAL] [${auditCategory}] Archivo guardado: ${filepath}`);

      } catch (error) {
        console.error('[AUDIT WORKER] Falla al escribir auditoría en disco:', error);
      }
    }
  });
}