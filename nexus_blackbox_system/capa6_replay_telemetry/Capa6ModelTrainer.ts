/**
 * Capa6ModelTrainer.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * SISTEMA CAJA NEGRA — ENTRENADOR AUTOMÁTICO DE PESOS PARA CAPA 6 K1
 * Ubicación: nexus_blackbox_system/capa6_replay_telemetry/Capa6ModelTrainer.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   1. Extraer los registros consolidados desde Capa6ReplayCollector.
 *   2. Validar que cumplan con la cuota mínima de snapshots (mínimo 400).
 *   3. Ejecutar trainTPModelFromReplay() de Capa 6 (regresión + isotonic PAVA + Brier).
 *   4. Persistir el artefacto calibrado en tp_probability_model.v1.json.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import * as fs from 'fs';
import * as path from 'path';
import { Capa6ReplayCollector } from './Capa6ReplayCollector';
import {
  trainTPModelFromReplay,
  serializeTPModelArtifact,
  CAPA6_CONFIG,
  TPTrainingResult
} from '../../app/services/trading/library/signal/EURUSD/Scalping/types/Capa6Model';

export interface TrainingExecutionReport {
  readonly success: boolean;
  readonly message: string;
  readonly samplesCount: number;
  readonly artifactPath?: string;
  readonly reason?: string;
}

export class Capa6ModelTrainer {
  private static readonly MODEL_FILENAME = 'tp_probability_model.v1.json';

  /**
   * Ejecuta el entrenamiento utilizando todos los registros acumulados en disco.
   */
  public static executeTraining(): TrainingExecutionReport {
    const collector = Capa6ReplayCollector.getInstance();
    const records = collector.loadAllRecords();

    if (records.length < 400) {
      return {
        success: false,
        message: 'MUESTRAS INSUFICIENTES: Se requieren minimo 400 registros para calibrar. Disponibles: ' + records.length,
        samplesCount: records.length,
        reason: 'INSUFFICIENT_SAMPLES_COUNT'
      };
    }

    const trainingResult: TPTrainingResult = trainTPModelFromReplay(records, CAPA6_CONFIG);

    if (trainingResult.status !== 'CALIBRATED') {
      return {
        success: false,
        message: 'ENTRENAMIENTO FALLIDO: ' + trainingResult.reason,
        samplesCount: records.length,
        reason: trainingResult.reason
      };
    }

    const serializedJson = serializeTPModelArtifact(trainingResult.artifact);

    // Guardar en la ubicación de Caja Negra (_K1_CAPA6_REPLAY — carpeta propia K1)
    const nexusBase = process.env.NEXUS_DATA_PATH || ((process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))) ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data') : path.join(process.cwd(), 'nexus_data'));
    const blackboxModelPath = path.join(nexusBase, 'CAJA_NEGRA', '_K1_CAPA6_REPLAY', Capa6ModelTrainer.MODEL_FILENAME);
    const blackboxModelDir = path.dirname(blackboxModelPath);
    if (!fs.existsSync(blackboxModelDir)) {
      fs.mkdirSync(blackboxModelDir, { recursive: true });
    }
    fs.writeFileSync(blackboxModelPath, serializedJson, 'utf-8');

    return {
      success: true,
      message: 'CALIBRACION EXITOSA: Modelo entrenado con regresion logistica e isotonica PAVA.',
      samplesCount: records.length,
      artifactPath: blackboxModelPath
    };
  }
}
