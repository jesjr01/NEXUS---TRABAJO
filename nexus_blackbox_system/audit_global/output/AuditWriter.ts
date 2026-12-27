/**
 * AuditWriter.ts
 *
 * ESCRITOR DEDICADO DE LA SEGUNDA PUERTA DE CAJA NEGRA (_AUDIT/)
 * Serializa de forma asíncrona los reportes del auditor global.
 */

import * as fs from 'fs';
import * as path from 'path';
import { AuditCycleReport } from '../core/AuditTypes';
import { AUDIT_CONFIG } from '../config/AuditConfig';

export class AuditWriter {
  private static baseDir = path.join(
    process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data')),
    'CAJA_NEGRA',
    AUDIT_CONFIG.outputDirectory
  );

  public static async writeReport(report: AuditCycleReport): Promise<string | null> {
    try {
      const dateStr = report.timestamp.split('T')[0];
      const targetDir = path.join(this.baseDir, report.pair, report.style, dateStr);

      if (!fs.existsSync(targetDir)) {
        await fs.promises.mkdir(targetDir, { recursive: true });
      }

      const filename = `AUDIT_${report.pair}_${report.snapshot_id}.json`;
      const filepath = path.join(targetDir, filename);

      await fs.promises.writeFile(filepath, JSON.stringify(report, null, 2), 'utf8');
      return filepath;
    } catch (e) {
      console.error('[AUDIT WRITER] Error escribiendo reporte en disco:', e);
      return null;
    }
  }
}
