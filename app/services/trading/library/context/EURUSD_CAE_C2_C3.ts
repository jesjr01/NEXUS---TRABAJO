import { ContextAdaptationOutputV3 } from './ContextAdaptationEngineV3';
import { ModelPrediction }           from '../core/interfaces';

// ═══════════════════════════════════════════════════════════════════════════
// CONTRATOS — qué parámetros recibe cada capa del CAE
// ═══════════════════════════════════════════════════════════════════════════

// ============================================================================
// [DOCUMENTACIÓN 2026-10-11] — INYECCIÓN DE PARÁMETROS DEL CAE A MOTORES
//
// Estos arrays definen QUÉ PARÁMETROS intenta el Router sobrescribir en los
// motores antes de ejecutarlos. La condición `key in p` garantiza que solo
// se inyecte si el motor tiene la key en su objeto `parameters`.
//
// ── INYECCIÓN REAL (verificada con código en disco) ────────────────────────
//
//   rsi_period → SOLO 1 motor lo recibe:
//                 MomentumEngineV1 (único con `rsi_period` en parameters).
//
// ── INYECCIÓN AL VACÍO (verificada, sin efecto) ────────────────────────────
//
//   ema_period → 0 motores lo reciben. Ningún motor tiene esa key.
//   kalman_Q   → 0 motores lo reciben. Los motores Kalman usan `baseQ`.
//   kalman_R   → 0 motores lo reciben. Los motores Kalman usan `baseR`.
//
// El CAE calcula `ema_period`, `kalman_Q` y `kalman_R` correctamente, pero
// mueren en la Caja Negra porque el Router los inyecta con nombres que ningún
// motor reconoce.
//
// ── DEUDA TÉCNICA ──────────────────────────────────────────────────────────
//
// Para que los motores Kalman (KalmanTrendV2Model, KalmanAdaptiveBandsModelV1)
// reciban los valores del CAE, se requiere añadir un MAPEO EXPLÍCITO:
//
//   if (p && 'baseQ' in p && caeResult.adjusted_params.kalman_Q !== undefined) {
//     p.baseQ = caeResult.adjusted_params.kalman_Q;
//   }
//   if (p && 'baseR' in p && caeResult.adjusted_params.kalman_R !== undefined) {
//     p.baseR = caeResult.adjusted_params.kalman_R;
//   }
//
// NO es solo cambiar el array — porque el CAE emite `kalman_Q` y los motores
// esperan `baseQ`. Un simple renombrado en el array haría `p.baseQ = undefined`.
//
// ── [REPARACIÓN 2026-10-15] ────────────────────────────────────────────────
//
// V3 dejó de emitir `ema_period`, `kalman_Q` y `kalman_R` en su output porque
// NO tenían consumidores reales (cables al vacío documentados arriba).
// El único campo que V3 emite en `adjusted_params` es `rsi_period`.
//
// Los arrays CAPA2_PARAMS y CAPA3_PARAMS se conservan con sus strings
// originales como REFERENCIA HISTÓRICA. El código de inyección sigue
// iterando sobre ellos, pero como `adjusted_params` ya no contiene esas
// claves, la operación `(caeResult.adjusted_params as any)[key]` devuelve
// `undefined` y no modifica el motor (porque la condición `key in p` sigue
// siendo el guard final).
//
// La eliminación de esos strings del array queda pendiente para cuando se
// documente formalmente la decisión de NO reconectar esos cables al vacío.
//
// ── [REPARACIÓN 2026-10-16] ────────────────────────────────────────────────
//
// Auditoría física vía grep confirmó 7 motores huérfanos eliminados del
// ModelManager (ver ModelManager.ts header). Sus IDs salieron también de
// MAYOR_IDS y MENOR_IDS (ver TemporalOrganizer_Capa40.ts header).
//
// IMPACTO EN INYECCIÓN CAE → MOTORES:
//
//   rsi_period → 0 motores (MomentumEngineV1 eliminado — era el único que lo recibía)
//   ema_period → 0 motores (nunca existió consumidor)
//   kalman_Q   → 0 motores (motores Kalman usan `baseQ`, no `kalman_Q`)
//   kalman_R   → 0 motores (motores Kalman usan `baseR`, no `kalman_R`)
//
// El cable CAE → motores queda COMPLETAMENTE MUERTO.
// Los arrays CAPA2_PARAMS y CAPA3_PARAMS quedan como referencia histórica.
// La inyección ya no tiene efecto sobre ningún motor activo.
//
// CASO ESPECIAL — MicrostructureRegimeEngineV1:
//   Consume SessionEngineV1 (math_basic_session_v1) en su línea 131 vía
//   `externalPredictions['math_basic_session_v1']`. SessionEngineV1 permanece
//   registrado en ModelManager y en OPERACION, por lo que el flujo especial
//   de Microstructure sigue funcionando correctamente.
//
// ============================================================================

/** Parámetros que Capa 2 (básicos) acepta del CAE. kalman_Q/R solo van a Capa 3. */
const CAPA2_PARAMS = ['rsi_period', 'ema_period'] as const;

/** Parámetros que Capa 3 (cuantitativos) acepta del CAE. */
const CAPA3_PARAMS = ['rsi_period', 'ema_period', 'kalman_Q', 'kalman_R'] as const;

/** ID del motor Microstructure — requiere flujo especial (Paso 2 de C2). */
const MICROSTRUCTURE_ID = 'math_basic_microstructure_regime_v1';

/** ID de GARCH — corre primero en C3 para producir sigma_forecast. */
const GARCH_ID = 'math_garch_volatility';

// ═══════════════════════════════════════════════════════════════════════════
// TABLA CENTRAL DE VENTANAS POR MOTOR Y TIMEFRAME (WINDOW_CONFIG)
// ═══════════════════════════════════════════════════════════════════════════

export type Timeframe = 'M5' | 'M15' | 'H1' | 'H4' | 'D1' | 'W1';

export interface MotorWindowConfig {
  M5: number;
  M15: number;
  H1: number;
  H4: number;
  D1: number;
  W1: number;
}

export const WINDOW_CONFIG: Record<string, MotorWindowConfig> = {
  // ── CAPA 2: BÁSICOS ────────────────────────────────────────────
  math_basic_trend_base_v2: { M5: 250, M15: 250, H1: 250, H4: 0, D1: 0, W1: 0 },
  math_basic_market_structure_v2: { M5: 150, M15: 200, H1: 300, H4: 0, D1: 0, W1: 0 },
  math_basic_sr_v2: { M5: 150, M15: 200, H1: 300, H4: 0, D1: 0, W1: 0 },
  math_basic_orderflow_v1: { M5: 20, M15: 20, H1: 20, H4: 0, D1: 0, W1: 0 },
  math_basic_liquidity_map_v1: { M5: 500, M15: 500, H1: 500, H4: 500, D1: 500, W1: 500 },
  math_basic_liquidity_volume_v2: { M5: 21, M15: 31, H1: 51, H4: 0, D1: 0, W1: 0 },
  math_basic_microstructure_regime_v1: { M5: 50, M15: 50, H1: 50, H4: 0, D1: 0, W1: 0 },
  math_basic_zscore_v1: { M5: 20, M15: 20, H1: 20, H4: 0, D1: 0, W1: 0 },
  math_basic_bollinger_v1: { M5: 40, M15: 40, H1: 40, H4: 0, D1: 0, W1: 0 },
  math_basic_efficiency_v1: { M5: 21, M15: 21, H1: 21, H4: 0, D1: 0, W1: 0 },
  math_basic_session_v1: { M5: 96, M15: 32, H1: 8, H4: 0, D1: 0, W1: 0 },
  math_basic_momentum_v1: { M5: 100, M15: 100, H1: 100, H4: 0, D1: 0, W1: 0 },
  math_momentum_inertia_v1: { M5: 60, M15: 50, H1: 40, H4: 0, D1: 0, W1: 0 },
  math_micro_momentum_trigger_v1: { M5: 3, M15: 3, H1: 3, H4: 0, D1: 0, W1: 0 },
  math_basic_vwap_v1: { M5: 288, M15: 96, H1: 24, H4: 0, D1: 0, W1: 0 },
  math_basic_fibonacci_round_v2: { M5: 100, M15: 100, H1: 100, H4: 0, D1: 0, W1: 0 },
  math_basic_volatility_base_v2: { M5: 52, M15: 52, H1: 52, H4: 0, D1: 0, W1: 0 },
  math_basic_trend_channel_v1: { M5: 150, M15: 200, H1: 300, H4: 0, D1: 0, W1: 0 },
  math_basic_geometry_v1: { M5: 48, M15: 96, H1: 72, H4: 0, D1: 0, W1: 0 },
  math_basic_directional_movement_v1: { M5: 40, M15: 40, H1: 40, H4: 0, D1: 0, W1: 0 },
  math_micro_candle_direction_v1: { M5: 4, M15: 0, H1: 0, H4: 0, D1: 0, W1: 0 },

  // ── CAPA 3: CUANTITATIVOS ──────────────────────────────────────
  math_kalman_trend_v2: { M5: 75, M15: 75, H1: 75, H4: 0, D1: 0, W1: 0 },
  math_garch_volatility: { M5: 221, M15: 221, H1: 221, H4: 0, D1: 0, W1: 0 },
  math_arima_statistical: { M5: 150, M15: 150, H1: 150, H4: 0, D1: 0, W1: 0 },
  math_hmm_regime_v2: { M5: 63, M15: 63, H1: 63, H4: 0, D1: 0, W1: 0 },
  math_hurst_memory: { M5: 151, M15: 151, H1: 151, H4: 0, D1: 0, W1: 0 },
  inefficiency_detection_v1: { M5: 72, M15: 72, H1: 72, H4: 0, D1: 0, W1: 0 },
  permutation_entropy_v1: { M5: 50, M15: 50, H1: 50, H4: 0, D1: 0, W1: 0 },
  math_montecarlo_risk: { M5: 300, M15: 300, H1: 300, H4: 0, D1: 0, W1: 0 },
  math_var_cvar_risk: { M5: 201, M15: 201, H1: 201, H4: 0, D1: 0, W1: 0 },
  math_orderflow_imbalance: { M5: 20, M15: 20, H1: 20, H4: 0, D1: 0, W1: 0 },
  kalman_adaptive_bands_v1: { M5: 75, M15: 75, H1: 75, H4: 0, D1: 0, W1: 0 },
  mfdfa_hurst_v1: { M5: 200, M15: 200, H1: 200, H4: 0, D1: 0, W1: 0 },
};

// ═══════════════════════════════════════════════════════════════════════════
// RESULTADO DEL ROUTER
// ═══════════════════════════════════════════════════════════════════════════

export interface TraceData {
  type: 'STARVED' | 'C1_OFICIAL';
  modelId: string;
  capa: string;
  message?: string;
  injectedParams?: any;
}

export interface CAE_C2C3_Result {
  /** Predictions consolidadas de Capa 2 + Capa 3 listas para Capa 4. */
  modelPredictions: Record<string, ModelPrediction>;
  /** Cuántos motores respondieron activos (no null). */
  activeCount: number;
  /** Telemetría cruda para que el Pipeline la envíe a Caja Negra. */
  traces: TraceData[];
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTER
// ═══════════════════════════════════════════════════════════════════════════

export class EURUSD_CAE_C2_C3 {

  // ─── PRIVADO: Inyector C2 ─────────────────────────────────────────────────
  private static injectToBasic(
    model: any,
    caeResult: ContextAdaptationOutputV3,
    traces: TraceData[]
  ): void {
    if (!caeResult.adjusted_params) return;

    const p = model.parameters;
    for (const key of CAPA2_PARAMS) {
      if (p && key in p) {
        (p as any)[key] = (caeResult.adjusted_params as any)[key];
      }
    }

    traces.push({
      type: 'C1_OFICIAL',
      modelId: model.id,
      capa: 'CAPA2_BASICO',
      injectedParams: model.parameters || {}
    });
  }

  // ─── PRIVADO: Inyector C3 ─────────────────────────────────────────────────
  private static injectToQuant(
    model: any,
    caeResult: ContextAdaptationOutputV3,
    traces: TraceData[]
  ): void {
    if (!caeResult.adjusted_params) return;

    const p = model.parameters;
    for (const key of CAPA3_PARAMS) {
      if (p && key in p) {
        (p as any)[key] = (caeResult.adjusted_params as any)[key];
      }
    }

    traces.push({
      type: 'C1_OFICIAL',
      modelId: model.id,
      capa: 'CAPA3_CUANTITATIVO',
      injectedParams: model.parameters || {}
    });
  }

  // ─── PRIVADO: Registrar motor STARVED en telemetría ──────────────────────
  private static logStarved(
    model: any,
    capa: 'CAPA 2' | 'CAPA 3',
    traces: TraceData[],
    customMessage?: string
  ): void {
    traces.push({
      type: 'STARVED',
      modelId: model.id,
      capa: capa,
      message: customMessage || `[${capa}] Motor ${model.id} retornó null. Estado: OFFLINE_STARVED. Datos insuficientes para este ciclo.`
    });
  }

  // ─── PRIVADO: Aplicación de ventana según WINDOW_CONFIG ──────────────────
  /**
   * Entrega las velas para un motor según WINDOW_CONFIG.
   * Si el valor es 0 (pendiente de auditoría) o el motor no está registrado,
   * entrega el array data íntegro sin modificar.
   * Si es > 0, entrega data.slice(-n) manteniendo referencias de objetos.
   */
  private static prepareCandlesForModel(
    data: any[],
    motorId: string,
    timeframe: Timeframe
  ): any[] {
    const config = WINDOW_CONFIG[motorId];
    if (!config) return data;
    const n = config[timeframe];
    if (n === 0 || n >= data.length) return data;
    return data.slice(-n);
  }

  // ─── PÚBLICO: Punto de entrada del Router ────────────────────────────────
  /**
   * Recibe el CAE result y los modelos cargados, inyecta parámetros
   * a cada motor de C2 y C3, ejecuta predict() y devuelve el mapa
   * consolidado de predictions listo para Capa 4.
   */
  public static route(
    caeResult: ContextAdaptationOutputV3,
    allModels: any[],
    normalizedData: any[],
    timeframe: Timeframe
  ): CAE_C2C3_Result {

    const modelPredictions: Record<string, ModelPrediction> = {};
    const traces: TraceData[] = [];
    let activeCount = 0;

    // ── CAPA 2: BÁSICOS — DOS PASOS ──────────────────────────────────────
    // Paso 1: todos excepto Microstructure
    const basicModels = allModels.filter(m => m.domain === 'basic');

    for (const model of basicModels.filter(m => m.id !== MICROSTRUCTURE_ID)) {
      if (model.status === 'inactive') continue;

      this.injectToBasic(model, caeResult, traces);

      const candles = this.prepareCandlesForModel(normalizedData, model.id, timeframe);
      const pred = (model as any).predict(candles, { timeframe });
      if (pred) {
        modelPredictions[model.id] = { ...pred, status: 'active' } as any;
        activeCount++;
      } else {
        this.logStarved(model, 'CAPA 2', traces);
      }
    }

    // Paso 2: Microstructure con predictions del Paso 1 como entrada adicional
    const microstructureModel = basicModels.find(m => m.id === MICROSTRUCTURE_ID);
    if (microstructureModel && microstructureModel.status !== 'inactive') {
      this.injectToBasic(microstructureModel, caeResult, traces);
      const candles = this.prepareCandlesForModel(normalizedData, MICROSTRUCTURE_ID, timeframe);
      const pred = (microstructureModel as any).predict(candles, modelPredictions);
      if (pred) {
        modelPredictions[MICROSTRUCTURE_ID] = { ...pred, status: 'active' } as any;
        activeCount++;
      }
    }

    // ── CAPA 3: CUANTITATIVOS — DOS PASOS ───────────────────────────────
    // Paso 1: GARCH primero → produce sigma_forecast para MonteCarlo y VaR
    const quantModels = allModels.filter(m => m.domain === 'cuantitativos');
    const garchModel  = quantModels.find(m => m.id === GARCH_ID);

    if (garchModel && garchModel.status !== 'inactive') {
      this.injectToQuant(garchModel, caeResult, traces);
      const candles = this.prepareCandlesForModel(normalizedData, GARCH_ID, timeframe);
      const garchPred = garchModel.predict(candles);
      if (garchPred) {
        modelPredictions[GARCH_ID] = { ...garchPred, status: 'active' } as any;
        activeCount++;
        // PUENTE GARCH→C3: sigma_forecast y conditional_volatility_series para MonteCarlo y VaR
        const lastCandle = normalizedData[normalizedData.length - 1];
        if (lastCandle && garchPred.metadata?.volatility_forecast) {
          lastCandle.sigma_forecast = garchPred.metadata.volatility_forecast;
          if (garchPred.metadata?.conditional_volatility_series) {
            lastCandle.conditional_volatility_series = garchPred.metadata.conditional_volatility_series;
          }
        }
      } else {
        this.logStarved(
          garchModel, 'CAPA 3', traces,
          `[CAPA 3] Motor ${GARCH_ID} retornó null. Estado: OFFLINE_STARVED. MonteCarlo y VaR operarán sin sigma_forecast.`
        );
      }
    }

    // Paso 2: Resto de C3 (MonteCarlo, VaR, Hurst, HMM, Kalman, etc.)
    for (const model of quantModels.filter(m => m.id !== GARCH_ID)) {
      if (model.status === 'inactive') continue;

      this.injectToQuant(model, caeResult, traces);

      const candles = this.prepareCandlesForModel(normalizedData, model.id, timeframe);
      const pred = model.predict(candles);
      if (pred) {
        modelPredictions[model.id] = { ...pred, status: 'active' } as any;
        activeCount++;
      } else {
        this.logStarved(model, 'CAPA 3', traces);
      }
    }

    // El Pipeline se encargará de reportar a Caja Negra estas trazas crudas.
    return { modelPredictions, activeCount, traces };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CONTEXTOS MULTI-TEMPORALES (MAYOR Y MENOR)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Inyector específico para temporalidades superiores.
   *
   * [REPARACIÓN 2026-10-15] V3 ya no emite `ema_period`, `kalman_Q` ni
   * `kalman_R` en su output. Solo `rsi_period`. Este inyector se ha
   * reducido a inyectar únicamente `rsi_period` a los motores que lo
   * declaren en `parameters`.
   *
   * Históricamente este método intentaba inyectar los 4 parámetros, pero
   * los 3 restantes iban al vacío porque ningún motor tenía esas claves
   * (`ema_period`, `kalman_Q`, `kalman_R`) en su objeto `parameters`.
   * Ver documentación 2026-10-11 arriba.
   *
   * [REPARACIÓN 2026-10-16] Con la eliminación de MomentumEngineV1 (único
   * motor con `rsi_period` en parameters), este inyector ya no tiene
   * consumidores. Se conserva por compatibilidad estructural.
   */
  private static injectMultiTemporalParams(model: any, caeResultContextual: ContextAdaptationOutputV3): void {
    if (!caeResultContextual.adjusted_params) return;
    const p = model.parameters;
    if (p && 'rsi_period' in p) {
      p.rsi_period = caeResultContextual.adjusted_params.rsi_period;
    }
  }

  /**
   * Ejecuta un subconjunto de modelos para el contexto temporal MAYOR o MENOR,
   * protegiendo estrictamente el estado de los parámetros Operacionales.
   */
  private static routeSubset(
    allowedIds: ReadonlySet<string>,
    enrichedData: any[],
    allModels: any[],
    caeResultContextual: ContextAdaptationOutputV3,
    timeframe: Timeframe
  ): Record<string, ModelPrediction> {
    
    const result: Record<string, ModelPrediction> = {};
    const basicModels = allModels.filter(m => m.domain === 'basic');
    const quantModels = allModels.filter(m => m.domain === 'cuantitativos');

    // [FC-1] SEGURIDAD DE ESTADO: Snapshot de los parámetros operacionales actuales
    const snapshot = new Map<string, any>();
    for (const m of allModels) {
      if (allowedIds.has(m.id) && m.parameters) {
        snapshot.set(m.id, { ...m.parameters });
      }
    }

    // 1. GARCH primero (provee sigma_forecast para MonteCarlo y VaR)
    if (allowedIds.has(GARCH_ID)) {
      const garch = quantModels.find(m => m.id === GARCH_ID);
      if (garch && garch.status !== 'inactive') {
        this.injectMultiTemporalParams(garch, caeResultContextual);
        const candles = this.prepareCandlesForModel(enrichedData, GARCH_ID, timeframe);
        const pred = garch.predict(candles);
        if (pred) {
          result[GARCH_ID] = { ...pred, status: 'active' } as any;
          const last = enrichedData[enrichedData.length - 1];
          if (last && pred.metadata?.volatility_forecast) {
            last.sigma_forecast = pred.metadata.volatility_forecast;
            if (pred.metadata?.conditional_volatility_series) {
              last.conditional_volatility_series = pred.metadata.conditional_volatility_series;
            }
          }
        }
      }
    }

    // 2. Básicos permitidos (Microstructure excluido por arquitectura original)
    for (const model of basicModels.filter(m => allowedIds.has(m.id) && m.id !== MICROSTRUCTURE_ID)) {
      if (model.status === 'inactive') continue;
      this.injectMultiTemporalParams(model, caeResultContextual);
      const candles = this.prepareCandlesForModel(enrichedData, model.id, timeframe);
      const pred = (model as any).predict(candles, { timeframe });
      if (pred) result[model.id] = { ...pred, status: 'active' } as any;
    }

    // 3. Cuantitativos permitidos (GARCH ya ejecutado)
    for (const model of quantModels.filter(m => allowedIds.has(m.id) && m.id !== GARCH_ID)) {
      if (model.status === 'inactive') continue;
      this.injectMultiTemporalParams(model, caeResultContextual);
      const candles = this.prepareCandlesForModel(enrichedData, model.id, timeframe);
      const pred = model.predict(candles);
      if (pred) result[model.id] = { ...pred, status: 'active' } as any;
    }

    // [FC-1] RESTAURAR ESTADO: Devolver parámetros a la normalidad (TF Operacional)
    for (const [id, params] of snapshot) {
      const m = allModels.find(x => x.id === id);
      if (m) m.parameters = { ...params };
    }

    return result;
  }

  /**
   * Procesa el contexto MAYOR y devuelve sus predicciones.
   */
  public static routeMayor(
    allowedIds: ReadonlySet<string>,
    enrichedData: any[],
    allModels: any[],
    caeResultMayor: ContextAdaptationOutputV3,
    timeframe: Timeframe
  ): Record<string, ModelPrediction> {
    return this.routeSubset(allowedIds, enrichedData, allModels, caeResultMayor, timeframe);
  }

  /**
   * Procesa el contexto MENOR y devuelve sus predicciones.
   */
  public static routeMenor(
    allowedIds: ReadonlySet<string>,
    enrichedData: any[],
    allModels: any[],
    caeResultMenor: ContextAdaptationOutputV3,
    timeframe: Timeframe
  ): Record<string, ModelPrediction> {
    return this.routeSubset(allowedIds, enrichedData, allModels, caeResultMenor, timeframe);
  }
}