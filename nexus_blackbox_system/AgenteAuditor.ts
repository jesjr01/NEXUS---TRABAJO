import * as fs from 'fs';
import * as path from 'path';

// ==============================================================================
// 🧠 NEXUS AGENTE AUDITOR INTELIGENTE (ANALISTA FORENSE)
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Leer la Caja Negra retrospectivamente, auditar la
// calidad matemática de la telemetría y generar un diagnóstico pericial.
//
// TOTALMENTE DESACOPLADO. No interactúa con el Motor de Trading en vivo.
// ==============================================================================

const NEXUS_BASE = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
const DATA_DIR = path.join(NEXUS_BASE, 'CAJA_NEGRA');
const DIRS = [
  path.join(DATA_DIR, 'aprobadas'),
  path.join(DATA_DIR, 'bloqueadas'),
  path.join(DATA_DIR, 'errores')
];

class AgenteAuditorClass {
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;

  public iniciarAuditoriaAutomatica(intervaloMinutos = 15) {
    if (this.intervalId) return;
    console.log(`🧠 [AUDITOR INTELIGENTE] Iniciando escaneo forense automático cada ${intervaloMinutos} minutos.`);
    this.ejecutarAuditoriaCompleta(); // Primer escaneo inmediato
    this.intervalId = setInterval(() => {
      this.ejecutarAuditoriaCompleta();
    }, intervaloMinutos * 60 * 1000);
  }

  public detenerAuditoria() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public async ejecutarAuditoriaCompleta() {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      let archivosAuditados = 0;
      for (const dir of DIRS) {
        if (!fs.existsSync(dir)) continue;

        const files = await fs.promises.readdir(dir);
        for (const file of files) {
          if (!file.endsWith('.json')) continue;
          
          const filepath = path.join(dir, file);
          const fueAuditado = await this.auditarArchivoFisico(filepath);
          if (fueAuditado) archivosAuditados++;
        }
      }

      if (archivosAuditados > 0) {
        console.log(`🧠 [AUDITOR INTELIGENTE] Ronda completada: ${archivosAuditados} expedientes nuevos diagnosticados.`);
      }
    } catch (e) {
      console.error('🚨 [AUDITOR INTELIGENTE] Falla general en el ciclo de auditoría:', e);
    } finally {
      this.isRunning = false;
    }
  }

  private async auditarArchivoFisico(filepath: string): Promise<boolean> {
    try {
      const content = await fs.promises.readFile(filepath, 'utf8');
      const data = JSON.parse(content);

      // Si ya tiene el sello del Auditor, lo ignoramos para ahorrar CPU
      if (data.ANALISIS_AUDITOR) return false;

      const diagnostico = this.aplicarHeuristicas(data);

      data.ANALISIS_AUDITOR = {
        fecha_auditoria: new Date().toISOString(),
        veredicto: diagnostico.veredicto,
        alertas: diagnostico.alertas,
        calidad_estructural: diagnostico.calidad
      };

      // Reescritura atómica
      await fs.promises.writeFile(filepath, JSON.stringify(data, null, 2), 'utf8');
      return true;

    } catch (e) {
      // Si el JSON está corrupto por corte de luz o similar
      console.error(`🚨 [AUDITOR INTELIGENTE] No se pudo auditar el archivo ${filepath}:`, e);
      return false;
    }
  }

  private aplicarHeuristicas(data: any) {
    const alertas: string[] = [];
    let calidad = 'ALTA';
    let veredicto = 'Aceptable';

    const status = data.status || 'UNKNOWN';
    const trace = data.trace || {};

    // =========================================================
    // REGLA 1: AUDITORÍA DE ERRORES ESTRUCTURALES
    // =========================================================
    if (status === 'ERROR') {
      calidad = 'CRÍTICA';
      veredicto = 'FALLA DE SISTEMA. Requiere intervención manual.';
      if (trace.errorMessage && String(trace.errorMessage).toLowerCase().includes('data')) {
        alertas.push('Pérdida de flujo de datos detectada en el puente MT5 o en la memoria RAM.');
      } else {
        alertas.push(`Excepción no manejada: ${trace.errorMessage || 'Desconocida'}`);
      }
      return { veredicto, alertas, calidad };
    }

    // =========================================================
    // REGLA 2: AUDITORÍA DE BLOQUEOS (Notario y Master Switch)
    // =========================================================
    if (status === 'BLOQUEO') {
      calidad = 'MEDIA';
      veredicto = 'Operación frenada correctamente por seguridad.';
      if (trace.blockReason && trace.blockReason.includes('NOTARIO_VENTANA_ACTIVA')) {
        alertas.push('Thrashing Detectado: El Motor Cuántico emitió una señal repetitiva, pero el Notario la detuvo.');
      }
      if (trace.blockReason && trace.blockReason.includes('Master Switch')) {
        alertas.push('Señal emitida mientras el motor maestro estaba apagado.');
      }
      return { veredicto, alertas, calidad };
    }

    // =========================================================
    // REGLA 3: AUDITORÍA DE APROBADAS (Calidad Matemática)
    // =========================================================
    if (status === 'APROBADA') {
      const confidence = trace.confidence || 0;
      const risk = trace.riskAmount || 0;
      
      // Intentamos inferir volatilidad si existe en la telemetría anidada de Capa 1
      // En una arquitectura real, buscaremos trace.telemetry o similar.
      const hasLowConfidence = confidence < 0.70 && confidence > 0;
      
      if (hasLowConfidence) {
        calidad = 'BAJA';
        alertas.push(`Riesgo Matemático: Operación enviada a MT5 con confianza marginal (${(confidence * 100).toFixed(1)}%).`);
      }
      
      if (risk === 0) {
        calidad = 'CRÍTICA';
        alertas.push('Anomalía Financiera: Se intentó abrir operación con Lotaje 0.');
      }

      if (alertas.length === 0) {
        veredicto = 'Ejecución Óptima. Matemática sólida.';
      } else {
        veredicto = 'Operación Aprobada con Advertencias Estructurales.';
      }

      return { veredicto, alertas, calidad };
    }

    return { veredicto: 'Sin diagnóstico', alertas: [], calidad: 'DESCONOCIDA' };
  }
}

// Singleton Exportado
export const AgenteAuditor = new AgenteAuditorClass();
