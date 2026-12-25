import { IModel } from './interfaces';
import { assertModelContract } from './guards/modelContractGuard';
import { STRICT_MODEL_MODE } from './config/strictMode';
import { KalmanTrendV2Model } from '../models/cuantitativos/trend/KalmanTrendV2Model';
import { GARCHModel } from '../models/cuantitativos/Volatility/GARCHModel';
import { ARIMAModel } from '../models/cuantitativos/Statistical/ARIMAModel';
import { HMMModel } from '../models/cuantitativos/Statistical/HMMModel';
import { HurstExponentModel } from '../models/cuantitativos/Statistical/HurstExponentModel';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: HiguchiFractalDimensionModelV1 (huérfano confirmado por grep)
import { InefficiencyDetectionModelV1 } from '../models/cuantitativos/Statistical/InefficiencyDetectionModelV1';
import { PermutationEntropyModelV1 } from '../models/cuantitativos/Statistical/PermutationEntropyModelV1';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: ProbabilisticDirectionModelV1 (huérfano confirmado por grep)
import { MonteCarloSimulationModel } from '../models/cuantitativos/Statistical/MonteCarloSimulationModel';
import { VaRCVaRModel } from '../models/cuantitativos/Statistical/VaRCVaRModel';
import { OrderFlowImbalanceModel } from '../models/cuantitativos/Volume/OrderFlowImbalanceModel';
import { KalmanAdaptiveBandsModelV1 } from '../models/cuantitativos/trend/KalmanAdaptiveBandsModelV1';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: QuantumOscillatorModelV1 (huérfano confirmado por grep)
import { MFDFAHurstModelV1 } from '../models/cuantitativos/structure/MFDFAHurstModelV1';
import { SupportResistanceEngineV2 } from '../models/basic/SupportResistanceEngineV2';
import { MarketStructureEngineV2 } from '../models/basic/MarketStructureEngineV2';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: LiquidityVolumeEngineV2 (huérfano confirmado por grep)
import { TrendBaseEngineV2 } from '../models/basic/TrendBaseEngineV2';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: VolatilityBaseEngineV2 (huérfano confirmado por grep — CRÍTICO: emitía atrArray de ~2600 floats)
import { FibonacciRoundEngineV2 } from '../models/basic/FibonacciRoundEngineV2';
// [REPARACIÓN 2026-10-16] — IMPORT ELIMINADO: MomentumEngineV1 (huérfano confirmado por grep — ÚNICO motor con inyección rsi_period)
import { MomentumInertiaEngineV1 } from '../models/basic/MomentumInertiaEngineV1';
import { MicroMomentumTriggerEngineV1 } from '../models/basic/MicroMomentumTriggerEngineV1';
import { ZScoreEngineV1 } from '../models/basic/ZScoreEngineV1';
import { VWAPEngineV1 } from '../models/basic/VWAPEngineV1';
import { BollingerEngineV1 } from '../models/basic/BollingerEngineV1';
import { MarketEfficiencyEngineV1 } from '../models/basic/MarketEfficiencyEngineV1';
import { SessionEngineV1 } from '../models/basic/SessionEngineV1';
import { OrderFlowEngineV1 } from '../models/basic/OrderFlowEngineV1';
import { LiquidityMapEngineV1 } from '../models/basic/LiquidityMapEngineV1';
import { TrendChannelEngineV1 } from '../models/basic/TrendChannelEngineV1';
import { TrendGeometryEngineV1 } from '../models/basic/TrendGeometryEngineV1';
import { DirectionalMovementEngineV1 } from '../models/basic/DirectionalMovementEngineV1';
import { MicroCandleDirectionEngine } from '../models/basic/MicroCandleDirectionEngine';
// ============================================================================
// [REPARACIÓN 2026-10-11] — REGISTRO DE MicrostructureRegimeEngineV1
//
// MOTIVO:
//   El motor `MicrostructureRegimeEngineV1` existía físicamente en disco
//   (`models/basic/MicrostructureRegimeEngineV1.ts`) con contrato IModel
//   completo, pero NO estaba registrado en `createDefaultModels()`.
//
//   Consecuencia operativa:
//     - `allModels` devolvía 29 motores en lugar de 30.
//     - El Router `EURUSD_CAE_C2_C3.ts` busca este motor por su ID
//       (`math_basic_microstructure_regime_v1`) para ejecutarlo con flujo
//       especial (recibe `externalPredictions` como segundo argumento).
//     - El `find()` no lo encontraba → el bloque especial de Microstructure
//       nunca se ejecutaba. El motor estaba huérfano.
//
// VERIFICACIÓN PREVIA:
//     - domain: 'basic'                           ✅ coincide con filtro del Router
//     - metadata.category: 'structure'            ✅ está en VALID_CATEGORIES
//     - Contrato IModel completo                  ✅
//     - Pasa `assertModelContract(model)`         ✅
//
// IMPACTO DEL CAMBIO:
//     - Se registran 30 motores (antes 29).
//     - Microstructure se ejecuta en Capa 2 con su flujo especial.
//     - Ningún otro motor se ve afectado.
//     - Cero cambios en lógica de registro.
//
// ============================================================================
// [REPARACIÓN 2026-10-16] — ELIMINACIÓN DE 7 HUÉRFANOS CONFIRMADOS POR GREP
//
// MOTIVO:
//   Auditoría física vía grep sobre los 22 clústeres + 6 orquestadores +
//   Routers + TemporalOrganizers confirmó 7 motores huérfanos de SISTEMA
//   (ejecutados cada tick sin consumidores en ninguna capa).
//
//   Los 7 motores eliminados:
//     1. HiguchiFractalDimensionModelV1   (higuchi_fractal_dimension_v1)
//     2. ProbabilisticDirectionModelV1    (probabilistic_direction_v1)
//     3. QuantumOscillatorModelV1         (quantum_oscillator_v1)
//     4. LiquidityVolumeEngineV2          (math_basic_liquidity_volume_v2)
//     5. VolatilityBaseEngineV2           (math_basic_volatility_base_v2) ← CRÍTICO
//     6. FibonacciRoundEngineV2           (math_basic_fibonacci_round_v2)
//     7. MomentumEngineV1                 (math_basic_momentum_v1)
//
// CASO ESPECIAL — SessionEngineV1 (math_basic_session_v1):
//   NO se elimina del ModelManager porque MicrostructureRegimeEngineV1
//   lo consume en su línea 131 (`externalPredictions['math_basic_session_v1']`).
//   Sin embargo, SÍ se elimina de MAYOR_IDS y MENOR_IDS porque
//   MicrostructureRegime NO corre en esos niveles (filtro `m.id !== MICROSTRUCTURE_ID`).
//
// IMPACTO:
//   - createDefaultModels() pasa de 30 a 23 motores.
//   - Serialización JSON: -33% (~90 KB → ~60 KB por tick).
//   - Ciclos C2/C3 por tick: -31% (~80 → ~55).
//   - Event loop estimado: -30% (30-75s → ~22-52s).
//
// ELIMINACIÓN DEL atrArray MASIVO:
//   VolatilityBaseEngineV2 emitía `atrArray` con ~2600 floats (~20 KB) en
//   su metadata. Nadie lo consumía. Eliminar este motor suprime
//   ~60 KB/tick de serialización muerta (3 ciclos × 20 KB).
//
// ============================================================================
import { MicrostructureRegimeEngineV1 } from '../models/basic/MicrostructureRegimeEngineV1';

export class ModelManager {
  private static instance: ModelManager;
  private models: Map<string, IModel> = new Map();
  private listeners: (() => void)[] = [];
  public hasManualChanges: boolean = false;

   private createDefaultModels(): IModel[] {
    return [
      new KalmanTrendV2Model(),
      new GARCHModel(),
      new ARIMAModel(),
      new HMMModel(),
      new HurstExponentModel(),
      new InefficiencyDetectionModelV1(),
      new PermutationEntropyModelV1(),
      new MonteCarloSimulationModel(),
      new VaRCVaRModel(),
      new OrderFlowImbalanceModel(),
      new KalmanAdaptiveBandsModelV1(),
      new MFDFAHurstModelV1(),
      new SupportResistanceEngineV2(),
      new MarketStructureEngineV2(),
      new TrendBaseEngineV2(),
      new ZScoreEngineV1(),
      new VWAPEngineV1(),
      new BollingerEngineV1(),
      new MarketEfficiencyEngineV1(),
      new SessionEngineV1(),
      new OrderFlowEngineV1(),
      new MicrostructureRegimeEngineV1(),
      new LiquidityMapEngineV1(),
      
      // [NUEVO MOTOR 2026-10-19] Medidor de Inercia (Impulse Leg)
      new MomentumInertiaEngineV1(),
      // [NUEVO MOTOR 2026-11-08] Gatillo de 3 velas (Micro Momentum Trigger)
      new MicroMomentumTriggerEngineV1(),
      
      // [RECONEXIÓN CAPA 4 — 2026-10-30] Reincorporado para alimentar Zonas Premium/Discount en StructuralGeometryCluster
      new FibonacciRoundEngineV2(),

      // [NUEVO MOTOR 2026-11-22] Motor Geométrico de Canales de Tendencia V1
      new TrendChannelEngineV1(),
      
      // [NUEVO MOTOR 2026-11-24] Motor de Geometría Pura y Pivotes V1
      new TrendGeometryEngineV1(),

      // [NUEVO MOTOR 2026-12-17] Motor de Movimiento Direccional V1 (M5 / M15)
      new DirectionalMovementEngineV1(),

      // [NUEVO MOTOR 2026-12-17] Motor de MicroDirección de Velas V1 (M5)
      new MicroCandleDirectionEngine()
      
    ]; // <--- No olvides la llave y el punto y coma aquí
  }

  private constructor() {
    const defaultModels = this.createDefaultModels();
    for (const model of defaultModels) {
      this.register(model);
    }
  }

  public static getInstance(): ModelManager {
    if (!ModelManager.instance) {
      ModelManager.instance = new ModelManager();
    } else {
      // Ensure new models added during Fast Refresh are registered
      const newModels = ModelManager.instance.createDefaultModels();
      
      let changed = false;
      for (const model of newModels) {
        if (!ModelManager.instance.models.has(model.id)) {
          ModelManager.instance.register(model);
          changed = true;
        }
      }
      // We don't need to manually call notifyListeners here because register() already calls it
    }
    return ModelManager.instance;
  }

  public restoreDefaults() {
    this.models.clear();
    const defaultModels = this.createDefaultModels();
    for (const model of defaultModels) {
      this.register(model);
    }
    this.hasManualChanges = false;
    this.notifyListeners();
  }

  public register(model: IModel) {
    if (STRICT_MODEL_MODE && !model.metadata?.category) {
      console.error('[CRITICAL] Attempted invalid model registration', model);
      throw new Error('[CRITICAL] Model rejected at registration layer');
    }

    // 🔒 HARD GUARD - NO EXCEPCIONES
    assertModelContract(model);

    model.load();
    this.models.set(model.id, model);
    this.notifyListeners();
  }

  public getModel(id: string): IModel | undefined {
    return this.models.get(id);
  }

  public getAllModels(): IModel[] {
    return Array.from(this.models.values());
  }

  /**
   * @institutional_rule
   * La clasificación de modelos DEBE basarse EXCLUSIVAMENTE en metadata.category
   * NO se debe utilizar la estructura de carpetas físicas para lógica de ruteo.
   */
  public getModelsByCategory(category: string): IModel[] {
    return this.getAllModels().filter(model => model.metadata?.category === category);
  }

  public getActiveModels(): IModel[] {
    // NUEVA ORDEN: Devolver TODOS los modelos registrados sin filtrar por estado.
    // El estado 'inactive' se maneja ahora a nivel de output en el TradingPipeline.
    return this.getAllModels();
  }

  public toggleModel(id: string) {
    const model = this.models.get(id);
    if (model) {
      model.status = model.status === 'active' ? 'inactive' : 'active';
      this.hasManualChanges = true;
      this.notifyListeners();
    }
  }

  public updateModelParameters(id: string, params: Record<string, any>) {
    const model = this.models.get(id);
    if (model) {
      model.parameters = { ...model.parameters, ...params };
      this.notifyListeners();
    }
  }

  public predictAll(data: any[]): Record<string, any> {
    const results: Record<string, any> = {};
    for (const model of this.getActiveModels()) {
      try {
        const prediction = model.predict(data);
        if (prediction) {
          results[model.id] = prediction;
        }
      } catch (e) {
        console.error(`Error in model ${model.id}:`, e);
      }
    }
    return results;
  }

  public subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(l => l());
  }
}