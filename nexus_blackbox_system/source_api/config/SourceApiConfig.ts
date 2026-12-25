/**
 * SourceApiConfig.ts
 *
 * CONFIGURACIÓN DEL SISTEMA SOURCE CODE API
 * Define rutas a escanear, exclusiones y límites físicos.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import * as path from 'path';

export const SourceApiConfig = {
  rootDir: process.cwd(),

  // Rutas relativas al rootDir que serán escaneadas
  scanPaths: [
    'app/services/trading/library',
    'app/sistemas_autonomos',
    'app/nexus_control',
    'app/sistema_administracion',
    'nexus_blackbox_system',
  ],

  // Patrones que excluyen directorios o archivos del escaneo
  excludePatterns: [
    'node_modules',
    '.next',
    'dist',
    'scratch',
  ],

  // Solo archivos .ts (no .d.ts)
  fileExtension: '.ts',
  excludeExtension: '.d.ts',

  // Tamaño máximo de archivo a procesar (1 MB)
  maxFileSizeBytes: 1_000_000,
};
