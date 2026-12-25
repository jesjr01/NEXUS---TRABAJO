import { IndicatorValidationService } from './IndicatorValidationService';
import { SecureExecutionEngine } from './SecureExecutionEngine';
import { SecureDataBridge } from './SecureDataBridge';
import { TickData } from '../LiveMarketEngine';

export class ExecutionGateway {
  /**
   * Procesa la carga de un nuevo indicador (Validación estricta)
   */
  static async processUpload(file: File): Promise<{ success: boolean; signature?: string; error?: string; code?: string }> {
    try {
      const validation = await IndicatorValidationService.validate(file);
      
      if (!validation.isValid) {
        return { success: false, error: validation.reason };
      }

      let code = undefined;
      if (file.name.endsWith('.js') || file.name.endsWith('.py')) {
        code = await file.text();
      }

      return { success: true, signature: validation.signature, code };
    } catch (e: any) {
      return { success: false, error: 'Error crítico durante la validación del indicador.' };
    }
  }

  /**
   * Orquesta la ejecución segura de un indicador
   */
  static async runSecureExecution(
    indicatorId: string, 
    code: string,
    marketData: TickData[], 
    onLog?: (msg: string) => void
  ): Promise<any[]> {
    const engine = new SecureExecutionEngine();
    
    try {
      if (onLog) onLog(`[Gateway] Preparando datos inmutables para ${indicatorId}...`);
      
      // 1. Puente Seguro: Normalización de entrada
      const safeInput = SecureDataBridge.normalizeInput(marketData);
      
      if (onLog) onLog(`[Gateway] Entorno aislado creado. Inyectando datos...`);

      // 2. Ejecución Aislada (Sandbox)
      const rawOutput = await engine.execute(code, safeInput, {
        maxExecutionTimeMs: 2000,
        maxMemoryMb: 50
      });

      if (onLog) onLog(`[Gateway] Ejecución completada. Validando salida...`);

      // 3. Puente Seguro: Validación de salida
      const cleanSignals = SecureDataBridge.validateOutput(rawOutput);
      
      if (onLog) onLog(`[Gateway] Destruyendo entorno aislado.`);
      engine.terminate();

      return cleanSignals;
    } catch (error: any) {
      if (onLog) onLog(`[CRÍTICO] Fallo de seguridad/ejecución: ${error.message}`);
      engine.terminate();
      return []; // Fallback seguro
    }
  }
}
