// Archivo: app/sistemas_autonomos/MonitorConexion/ErrorLogger.ts
// Dueño: Jesson Jose Rangel Rojas

import fs from 'fs';
import path from 'path';
import { nexusPath } from '@/app/lib/nexus-paths';

export class ErrorLogger {
  // Ruta estricta hacia la CAJA_NEGRA
  private static logDir = nexusPath('CAJA_NEGRA', 'SYS', 'errores_conexion');
  private static logFile = path.join(this.logDir, 'fallos_conexion.log');
  
  // Variables de estado en RAM para evitar spam y medir duración
  private static isCurrentlyInError = false;
  private static errorStartTime = 0;

  private static ensureDirectory() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  /**
   * Registra el momento exacto en que se pierde la conexión.
   */
  public static registerError(reason: string) {
    if (this.isCurrentlyInError) return; // Evita spam (solo registra la caída inicial)
    
    this.ensureDirectory();
    this.isCurrentlyInError = true;
    this.errorStartTime = Date.now();
    
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] ⚠️ CAÍDA DETECTADA: ${reason}\n`;
    
    fs.appendFileSync(this.logFile, logEntry, 'utf8');
  }

  /**
   * Registra cuando la conexión vuelve a estado WARMING_UP o RUNNING_OK.
   */
  public static registerRecovery() {
    if (!this.isCurrentlyInError) return; // Solo registra si previamente estábamos caídos
    
    this.ensureDirectory();
    this.isCurrentlyInError = false;
    
    const durationMs = Date.now() - this.errorStartTime;
    const durationSegundos = (durationMs / 1000).toFixed(2);
    
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] ✅ SISTEMA REESTABLECIDO. Duración de la caída: ${durationSegundos} segundos.\n`;
    
    fs.appendFileSync(this.logFile, logEntry, 'utf8');
  }
}
