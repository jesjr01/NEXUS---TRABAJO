/**
 * AuditLauncher.ts
 *
 * PROXY Y LANZADOR HACIA EL HILO PARALELO (AuditWorker.js)
 * Conecta el pipeline de trading con el hilo de auditoría mediante worker_threads.
 * Singleton anclado a global para Next.js.
 *
 * [FASE 1 — 2026-10-13] Extendido enum de categoría: DECISION, RISK, EXECUTION, ABORT.
 *                       Logging con emoji por categoría.
 *
 * [FASE 2 — 2026-10-13] GUARD DE DISPONIBILIDAD DE SOURCE API
 *   Antes de inicializar el worker de auditoría, se verifica que la Source
 *   Code API esté inicializada. Si no lo está (por ej. falló en NexusBootstrap),
 *   se inicializa aquí como fallback. Garantía de disponibilidad.
 */

import { Worker } from 'worker_threads';
import * as path from 'path';
import { MetadataAuditor } from './MetadataAuditor';
// [FASE 2 — 2026-10-13] Import Source Code API para guard de disponibilidad
import { SourceCodeAPI } from '../source_api';

class AuditLauncherClass {
  private worker: Worker | null = null;
  private workerPath: string;

  constructor() {
    const nexusBase = process.env.NEXUS_DATA_PATH
      ? path.dirname(process.env.NEXUS_DATA_PATH)
      : process.cwd();
    this.workerPath = path.join(nexusBase, 'nexus_blackbox_system', 'audit_global', 'AuditWorker.js');
  }

  private static isAuditEnabled(): boolean {
    return process.env.AUDIT_MODE === 'true';
  }

  private initWorker(): void {
    // [FASE 2 — 2026-10-13] Guard: verificar que Source API esté disponible.
    // Si no lo está, inicializarla aquí como fallback (idempotente).
    try {
      if (!SourceCodeAPI.isInitialized()) {
        console.log('📚 [AUDIT LAUNCHER] Source API no inicializada — inicializando fallback...');
        SourceCodeAPI.initialize();
      }
    } catch (e) {
      console.warn('⚠️ [AUDIT LAUNCHER] Source API fallback falló (no crítico):', e);
    }

    try {
      this.worker = new Worker(this.workerPath);

      this.worker.on('error', (err) => {
        console.error('🚨 [AUDITOR GLOBAL] Worker crasheó:', err);
        this.worker = null;
        setTimeout(() => this.initWorker(), 5000);
      });

      this.worker.on('exit', (code) => {
        if (code !== 0) {
          this.worker = null;
          setTimeout(() => this.initWorker(), 5000);
        }
      });

      console.log('🛡️ [AUDITOR GLOBAL] AuditWorker inicializado en hilo paralelo.');
    } catch (e) {
      console.error('🚨 [AUDITOR GLOBAL] Imposible inicializar AuditWorker:', e);
      this.worker = null;
    }
  }

  /**
   * [FASE 1 — 2026-10-13] Enum extendido con DECISION, RISK, EXECUTION, ABORT.
   * Ejecuta la auditoría síncrona y despacha el reporte al worker para escritura.
   */
  public evaluarCiclo(
    pair: string,
    style: string,
    snapshotId: string,
    telemetry: any,
    auditCategory: 'MOTORES' | 'DECISION' | 'RISK' | 'EXECUTION' | 'ABORT' | 'GLOBAL' = 'GLOBAL'
  ): void {
    // Evita bloquear el Event Loop HTTP con indexación AST de 357 archivos .ts en trading en vivo o EXE.
    if (!AuditLauncherClass.isAuditEnabled()) return;

    if (!this.worker) {
      this.initWorker();
    }
    if (!this.worker) return;

    try {
      // 1. Ejecutar auditoría sobre la telemetría
      const report = MetadataAuditor.auditarCiclo(pair, style, snapshotId, telemetry, auditCategory);

      // [FASE 1] Logging con emoji por categoría para diagnóstico visual rápido
      const emojiMap: Record<string, string> = {
        'MOTORES':   '⚙️',
        'DECISION':  '🎯',
        'RISK':      '⚖️',
        'EXECUTION': '⚡',
        'ABORT':     '🛑',
        'GLOBAL':    '🌐'
      };
      console.log(`${emojiMap[auditCategory] || '🛡️'} [AUDITOR GLOBAL] [${auditCategory}] Ciclo auditado para ${pair} (${snapshotId}) — Estado: ${report.status}, Anomalías: ${report.anomalies_count}`);

      // 2. Despachar reporte al worker para escritura asíncrona fuera de línea
      this.worker.postMessage({
        type: 'AUDIT_CYCLE',
        auditCategory,
        pair,
        style,
        snapshotId,
        report
      });
    } catch (e) {
      console.error('🚨 [AUDITOR GLOBAL] Error en evaluarCiclo:', e);
    }
  }
}

const _g = global as any;
if (!_g.__nexus_audit_launcher) {
  _g.__nexus_audit_launcher = new AuditLauncherClass();
}
export const AuditLauncher = _g.__nexus_audit_launcher as AuditLauncherClass;