/**
 * Capa6ModelLoader.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * Cargador del modelo TP de Capa 6.
 *
 * [STUB 2026-11-03]
 * Devuelve null hasta que exista un modelo entrenado.
 * Cuando `getModel()` devuelve null → K2 usa PISO FIJO 4.0 pips.
 * Cuando `getModel()` devuelve un CalibratedTPProbabilityModel → K2 calcula EV.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import {
  CalibratedTPProbabilityModel,
  CAPA6_CONFIG,
  type TPModelArtifact,
} from './Scalping/types/Capa6Model';

export class Capa6ModelLoader {
  // Cache de artifacts crudos (por si algún día se necesitan para serialización)
  private static artifactCache: Map<string, TPModelArtifact> = new Map();

  // Cache de modelos ya construidos (lo que consume EURUSD_ScalpingEngine)
  private static modelCache: Map<string, CalibratedTPProbabilityModel> = new Map();

  /**
   * Carga asíncrona del artifact (futuro: leer de disco).
   */
  static async load(symbol: string = 'EURUSD'): Promise<TPModelArtifact | null> {
    return Capa6ModelLoader.artifactCache.get(symbol) ?? null;
  }

  /**
   * Carga síncrona del artifact.
   */
  static loadSync(symbol: string = 'EURUSD'): TPModelArtifact | null {
    return Capa6ModelLoader.artifactCache.get(symbol) ?? null;
  }

  /**
   * Devuelve el modelo ya construido, o null si no existe.
   * Es lo que consume EURUSD_ScalpingEngine.
   */
  static getModel(symbol: string = 'EURUSD'): CalibratedTPProbabilityModel | null {
    return Capa6ModelLoader.modelCache.get(symbol) ?? null;
  }

  /**
   * Devuelve true si hay un modelo CALIBRATED disponible.
   * Es lo que consulta replay-sequential/route.ts.
   */
  static isModelCalibrated(symbol: string = 'EURUSD'): boolean {
    const artifact = Capa6ModelLoader.artifactCache.get(symbol);
    return artifact?.status === 'CALIBRATED';
  }

  /**
   * ¿Hay algún modelo cargado?
   */
  static hasModel(symbol: string = 'EURUSD'): boolean {
    return Capa6ModelLoader.modelCache.has(symbol);
  }

  /**
   * Versión del modelo (null si no hay).
   */
  static getVersion(symbol: string = 'EURUSD'): string | null {
    return Capa6ModelLoader.modelCache.get(symbol)?.version ?? null;
  }

  /**
   * Limpia toda la cache.
   */
    /**
   * Recarga el modelo desde disco.
   * Stub: no-op hasta que exista modelo entrenado.
   */
  static async reload(symbol: string = 'EURUSD'): Promise<void> {
    // Sin archivo en disco aún → no hay nada que recargar.
    return;
  }

  /**
   * Registra un artifact y construye el modelo asociado.
   * Uso futuro: cuando se entrene un modelo, se llama aquí.
   */
  static set(symbol: string, artifact: TPModelArtifact | null): void {
    if (artifact) {
      Capa6ModelLoader.artifactCache.set(symbol, artifact);
      Capa6ModelLoader.modelCache.set(
        symbol,
        new CalibratedTPProbabilityModel(artifact, CAPA6_CONFIG)
      );
    } else {
      Capa6ModelLoader.artifactCache.delete(symbol);
      Capa6ModelLoader.modelCache.delete(symbol);
    }
  }
}

export default Capa6ModelLoader;