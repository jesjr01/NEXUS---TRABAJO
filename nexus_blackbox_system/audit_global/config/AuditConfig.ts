/**
 * AuditConfig.ts
 *
 * CONFIGURACIÓN CENTRAL DEL AUDITOR GLOBAL
 * Control de umbrales, flags de activación y modo de ejecución.
 */

export interface IAuditConfig {
  enabled: boolean;
  mode: 'WARN_ONLY' | 'STRICT';
  outputDirectory: string;
  maxFilesPerDay: number;
  zscoreThreshold: number;
  minRollingSamples: number;
}

export const AUDIT_CONFIG: IAuditConfig = {
  enabled: true,
  mode: 'WARN_ONLY',
  outputDirectory: '_AUDIT',
  maxFilesPerDay: 500,
  zscoreThreshold: 3.0,
  minRollingSamples: 20
};