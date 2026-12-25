// ============================================================================
// CAPA 4.0 — TEMPORAL ORGANIZER ENGINE
// ============================================================================
// RESPONSABILIDAD ÚNICA:
//   Recibir los outputs crudos de C2 + C3 y organizarlos en 3 niveles
//   jerárquicos: MAYOR (contexto macro), MENOR (contexto táctico) y
//   OPERACION (ejecución de entrada).
//
// PROHIBICIONES ABSOLUTAS:
//   ✗ No analiza señales.
//   ✗ No fusiona señales.
//   ✗ No toma decisiones.
//   ✗ No modifica los valores de ModelPrediction recibidos.
//   ✗ No altera el pipeline existente (archivo standalone, sin imports externos).
//
// INTEGRACIÓN:
//   Etapa 1.1 — Creado standalone.
//   Etapa Complementaria + 1.3 — CONECTADO a TradingPipeline.
//   Recibe 3 conjuntos de predictions: mayor (C1+C2+C3 sobre TF Mayor),
//   menor (C1+C2+C3 sobre TF Menor) y operacion (todos los modelos, TF Op).
//
// FUENTES AUDITADAS:
//   - IDs verificados en disco (grep 'id = ' en /basic y /cuantitativos)
//   - multiTimeframeContext verificado en MotorController.ts (líneas 173-179)
//   - ModelPrediction verificada en core/interfaces.ts
//
// ============================================================================
// [REPARACIÓN 2026-10-16] — LIMPIEZA DE MAYOR_IDS Y MENOR_IDS
//
// MOTIVO:
//   Auditoría física vía grep confirmó 7 motores huérfanos eliminados del
//   ModelManager. Sus IDs deben salir también de MAYOR_IDS y MENOR_IDS para
//   evitar logs de "motor faltante" en cada tick.
//
// CAMBIOS EN MAYOR_IDS (4 IDs eliminados):
//   - math_basic_liquidity_volume_v2   (LiquidityVolumeEngineV2 eliminado)
//   - math_basic_volatility_base_v2    (VolatilityBaseEngineV2 eliminado)
//   - math_basic_fibonacci_round_v2    (FibonacciRoundEngineV2 eliminado)
//   - math_basic_session_v1            (SessionEngineV1 — huérfano en MAYOR:
//                                       MicrostructureRegime no corre en este nivel)
//
// CAMBIOS EN MENOR_IDS (3 IDs eliminados):
//   - math_basic_momentum_v1           (MomentumEngineV1 eliminado)
//   - math_basic_fibonacci_round_v2    (FibonacciRoundEngineV2 eliminado)
//   - math_basic_session_v1            (SessionEngineV1 — huérfano en MENOR)
//
// NOTA SOBRE math_basic_session_v1:
//   Permanece en ModelManager porque MicrostructureRegimeEngineV1 lo consume
//   en su línea 131. Pero MicrostructureRegime NO corre en MAYOR/MENOR
//   (filtro `m.id !== MICROSTRUCTURE_ID` en EURUSD_CAE_C2_C3.routeSubset).
//   Por lo tanto, en MAYOR/MENOR es huérfano y se elimina de los Sets.
//
// ============================================================================

import { ModelPrediction } from '../../core/interfaces';

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES PÚBLICAS
// ─────────────────────────────────────────────────────────────────────────────

export interface TemporalOrganizerInput {
  /** Predictions de todos los modelos C2+C3 sobre el TF de Operación (25 señales) */
  modelPredictions: Record<string, ModelPrediction>;

  /**
   * [Etapa Complementaria] Predictions de C2+C3 corriendo sobre candles Mayor.
   * Si se provee → usadas directamente para el nivel MAYOR (señales macro reales).
   * Si no se provee → se filtra modelPredictions por MAYOR_IDS (fallback de Etapa 1.1).
   */
  modelPredictions_mayor?: Record<string, ModelPrediction>;

  /**
   * [Etapa Complementaria] Predictions de C2+C3 corriendo sobre candles Menor.
   * Si se provee → usadas directamente para el nivel MENOR (señales tácticas reales).
   * Si no se provee → se filtra modelPredictions por MENOR_IDS (fallback de Etapa 1.1).
   */
  modelPredictions_menor?: Record<string, ModelPrediction>;

  /** Contexto multi-temporal inyectado por MotorController (Fase 0) */
  multiTimeframeContext: {
    mayor:    { timeframe: string; candles: any[] };
    menor:    { timeframe: string; candles: any[] };
    operacion:{ timeframe: string; candles: any[] };
  };

  /** Estilo operativo activo: SCALPING | INTRADAY | SWING | POSITION */
  activeStyle: string;

  /** Par de trading activo: XAUUSD | BTCUSD | EURUSD | etc. */
  activePair: string;

  /** [NUEVO CABLE] Régimen de Mercado proveniente del CAE (Capa 1) */
  marketRegime?: string;

  /** [FASE 7 — C4-ATR] ATR absoluto proveniente de caeResult.atr_absolute (Capa 1 CAE V3) */
  atr?: number;

  /** Contexto completo C1-H1 (caeResultMayor) con velas enriquecidas, ATR, touch_map y régimen */
  caeResultMayor?: any;

  /** Contexto completo C1-M15 (caeResultMenor) con velas enriquecidas, ATR y régimen reales de M15 */
  caeResultMenor?: any;
}

export interface TemporalLevel {
  /** Timeframe de este nivel (ej. 'H1', 'M15', 'M5') */
  timeframe: string;

  /** Velas históricas de este nivel temporal (desde RAM via multiTimeframeContext) */
  candles: any[];

  /**
   * Predictions de C2+C3 asignadas a este nivel.
   * MAYOR → predictions de modelos macro.
   * MENOR → predictions de modelos tácticos.
   * OPERACION → todos los 25 modelos (comportamiento actual).
   */
  predictions: Record<string, ModelPrediction>;

  /** Número de señales asignadas a este nivel */
  signalCount: number;

  /** [NUEVO CABLE] Régimen de Mercado inyectado para mutar los tensores */
  marketRegime?: string;

  /** [FASE 7 — C4-ATR] ATR absoluto de Capa 1 disponible para el router */
  atr?: number;

  /** Contexto completo C1-H1 disponible íntegro para todos los clústeres del nivel MAYOR */
  caeResultMayor?: any;

  /** Contexto completo C1-M15 disponible íntegro para todos los clústeres del nivel MENOR */
  caeResultMenor?: any;
}

export interface OrganizedTemporalData {
  mayor:    TemporalLevel;
  menor:    TemporalLevel;
  operacion:TemporalLevel;

  /** Estilo operativo — propagado para trazabilidad */
  style: string;

  /** Par activo — propagado para trazabilidad */
  pair: string;

  /** Timestamp de organización para telemetría */
  organizedAt: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAPAS DE ASIGNACIÓN — IDs auditados físicamente en disco
// Fuente: grep 'id = ' sobre /basic y /cuantitativos (2026-05-11)
// Limpieza: 2026-10-16 — eliminados 7 huérfanos confirmados por grep
// ─────────────────────────────────────────────────────────────────────────────

/**
 * NIVEL MAYOR — modelos de contexto macro
 * Rol: Tendencia institucional, estructura de largo plazo, liquidez macro, volatilidad macro.
 * Temporalidades: H1 (SCALPING) | H4 (INTRADAY) | D1 (SWING) | W1 (POSITION)
 */
const MAYOR_IDS: ReadonlySet<string> = new Set([
  // C2 — Básicos macro
  'math_basic_trend_base_v2',         // Tendencia macro
  'math_basic_efficiency_v1',         // Eficiencia de mercado macro (Requerido por MacroTrendCluster)
  'math_basic_market_structure_v2',   // Estructura HH/LL macro
  'math_basic_sr_v2',                 // Soporte/Resistencia institucional
  'math_basic_liquidity_map_v1',      // Zonas de liquidez macro
  'math_basic_vwap_v1',               // VWAP macro / desviación institucional
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_liquidity_volume_v2'  (LiquidityVolumeEngineV2 — huérfano)
  'math_basic_bollinger_v1',          // Régimen de volatilidad macro
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_volatility_base_v2'   (VolatilityBaseEngineV2 — huérfano, atrArray crítico)
  'math_basic_orderflow_v1',          // Flujo de órdenes macro
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_session_v1'           (huérfano en MAYOR — MicrostructureRegime no corre aquí)
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_fibonacci_round_v2'   (FibonacciRoundEngineV2 — huérfano)
  'math_orderflow_imbalance',         // Order Flow Imbalance
  'inefficiency_detection_v1',        // Motor estadístico (Requerido por MacroStructureCluster)
  'math_basic_zscore_v1',             // Desviación estadística macro (Requerido por MacroStructureCluster)
  'math_basic_trend_channel_v1',      // Canal geométrico macro (H1 - 300 velas)
  'math_basic_geometry_v1',           // Geometría pura y pivotes macro (H1 - 300 velas)
  'math_basic_directional_movement_v1', // Movimiento direccional macro (H1 - 40 velas)
  // C3 — Cuantitativos macro
  'math_garch_volatility',            // Pronóstico de volatilidad macro
  'math_arima_statistical',           // Motor ARIMA estadístico (Requerido por MacroLiquidityCluster)
  'math_kalman_trend_v2',             // Tendencia filtrada macro (ruido eliminado)
  'math_hurst_memory',                // Persistencia de tendencia (¿es real la tendencia?)
  'math_hmm_regime_v2',               // Régimen oculto de mercado
  'math_var_cvar_risk',               // Niveles de riesgo macro
  'permutation_entropy_v1',           // Entropía de permutación (motor de caos)
  'mfdfa_hurst_v1',                   // MFDFA fractal institucional (7 escalas + R²)
]);

/**
 * NIVEL MENOR — modelos de contexto táctico
 * Rol: Momentum táctico, estructura de entrada, liquidez táctica, volatilidad de sesión.
 * Temporalidades: M15 (SCALPING) | H1 (INTRADAY) | H4 (SWING) | D1 (POSITION)
 */
const MENOR_IDS: ReadonlySet<string> = new Set([
  // C2 — Básicos tácticos
  'math_basic_trend_base_v2',         // Momentum táctico de tendencia
  'math_basic_efficiency_v1',         // Eficiencia táctica (Requerido por TacticalTrendCluster)
  'math_momentum_inertia_v1',         // Inercia de impulso (Requerido por TacticalReversalCluster)
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_momentum_v1'          (MomentumEngineV1 — huérfano)
  'math_basic_market_structure_v2',   // Estructura de ruptura/reversión táctica
  'math_basic_sr_v2',                 // Soporte/Resistencia de entrada táctica
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_fibonacci_round_v2'   (FibonacciRoundEngineV2 — huérfano)
  // [REPARACIÓN 2026-10-16] ELIMINADO: 'math_basic_session_v1'           (huérfano en MENOR — MicrostructureRegime no corre aquí)
  'math_basic_vwap_v1',               // VWAP táctico
  'math_basic_orderflow_v1',          // Flujo de órdenes táctico
  'math_orderflow_imbalance',         // Order Flow Imbalance (Requerido por TacticalTrendCluster)
  'math_basic_zscore_v1',             // Desviación táctica (sobrecompra/venta)
  'math_basic_bollinger_v1',          // Compresión/expansión táctica
  'math_basic_liquidity_map_v1',      // Trampas de liquidez tácticas
  'math_basic_trend_channel_v1',      // Canal geométrico táctico (M15 - 200 velas)
  'math_basic_geometry_v1',           // Geometría pura y pivotes táctico (M15 - 200 velas)
  'math_basic_directional_movement_v1', // Movimiento direccional táctico (M15 - 40 velas)
  // C3 — Cuantitativos tácticos
  'math_garch_volatility',            // Volatilidad táctica de sesión
  'math_kalman_trend_v2',             // Tendencia filtrada táctica
  'math_montecarlo_risk',             // Probabilidad de movimiento táctico
  'math_hmm_regime_v2',               // Contexto de régimen para multiplicador Z-Score
  'math_hurst_memory',                // Persistencia macro para multiplicador Z-Score
  'permutation_entropy_v1',           // Entropía de permutación táctica
]);

// OPERACION: Todos los modelos registrados — comportamiento actual sin cambio
// No se define un Set específico — se usa modelPredictions completo.

// ─────────────────────────────────────────────────────────────────────────────
// CLASE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export class TemporalOrganizer_Capa40 {

  /**
   * Organiza los outputs de C2+C3 en 3 niveles temporales jerárquicos.
   *
   * En Etapa 1.1 (actual): Los modelPredictions vienen del TF de Operación.
   * El Organizador los asigna al nivel correcto por ID de modelo.
   *
   * En Etapa Complementaria (futura): Los modelos correrán sobre candles reales
   * de cada nivel. El Organizador recibirá 3 conjuntos de predictions distintos.
   *
   * @param input - Signals de C2+C3 + multiTimeframeContext + metadatos
   * @returns OrganizedTemporalData — 3 bloques listos para los cluster engines
   */
  public static organize(input: TemporalOrganizer_Capa40.Input): OrganizedTemporalData {
    const {
      modelPredictions,
      modelPredictions_mayor,
      modelPredictions_menor,
      multiTimeframeContext,
      activeStyle,
      activePair
    } = input;

    // [BLOQUEO DE ESTILOS] Sistema operativo EXCLUSIVAMENTE en SCALPING e INTRADAY.
    // Estilos SWING y POSITION están descartados. Si llega otro estilo, se devuelven
    // contenedores vacíos para forzar el VETO C4 en TradingPipeline (línea 598).
    if (activeStyle !== 'SCALPING' && activeStyle !== 'INTRADAY') {
      console.warn(`[CAPA 4.0] ⛔ VETO DE ESTILO: Operación denegada para estilo '${activeStyle}'. Solo SCALPING e INTRADAY están autorizados en este sistema.`);
      return {
        mayor:    { timeframe: multiTimeframeContext.mayor.timeframe,    candles: [], predictions: {}, signalCount: 0, marketRegime: input.marketRegime || 'TRANSITION', atr: input.atr },
        menor:    { timeframe: multiTimeframeContext.menor.timeframe,    candles: [], predictions: {}, signalCount: 0, marketRegime: input.marketRegime || 'TRANSITION', atr: input.atr },
        operacion:{ timeframe: multiTimeframeContext.operacion.timeframe,candles: [], predictions: {}, signalCount: 0, marketRegime: input.marketRegime || 'TRANSITION', atr: input.atr },
        style:    activeStyle,
        pair:     activePair,
        organizedAt: Date.now()
      };
    }

    // 1. NIVEL OPERACION: Contiene el 100% de la metadata sin comprimir.
    // Alimentará a los Clústeres de Ejecución.
    const predsOperacion: Record<string, ModelPrediction> = { ...modelPredictions };

    // 2. NIVEL MAYOR: Recepción directa de la caja calculada por TradingPipeline.
    // TradingPipeline corrió C1+C2+C3 sobre candles Mayor reales y entrega modelPredictions_mayor.
    // Si viene con datos → se usa COMPLETA Y SIN COMPRIMIR (comportamiento correcto post-reparación).
    // Si viene vacía o sin datos → fallback a filtrar desde modelPredictions por MAYOR_IDS
    //   (compatibilidad retroactiva con entornos que no inyecten la caja Mayor).
    let predsMayor: Record<string, ModelPrediction> = {};
    if (modelPredictions_mayor && Object.keys(modelPredictions_mayor).length > 0) {
      predsMayor = { ...modelPredictions_mayor };
      console.log(`[CAPA 4.0] ✅ MAYOR: Usando caja real del Pipeline (${Object.keys(predsMayor).length} señales sobre TF Mayor).`);
    } else {
      // [REPARACIÓN] RECHAZO ESTRICTO: Cero robo de velas. Cero fabricación de contexto falso.
      // Si TradingPipeline no entregó una caja MAYOR calculada sobre velas reales de H1/H4/D1/W1,
      // el contexto Mayor queda vacío. El VETO en TradingPipeline.ts línea 574 abortará la señal.
      // PROHIBIDO fabricar contexto Mayor con señales de M5 (Operación). Nadie roba velas de nadie.
      console.warn(`[CAPA 4.0] ⛔ MAYOR: Sin caja real de TF Mayor. Contexto Mayor vacío. VETO C4 se activará. Análisis abortado por integridad.`);
    }

    // 3. NIVEL MENOR: Recepción directa de la caja calculada por TradingPipeline.
    // TradingPipeline corrió C1+C2+C3 sobre candles Menor reales y entrega modelPredictions_menor.
    // Si viene con datos → se usa COMPLETA Y SIN COMPRIMIR (comportamiento correcto post-reparación).
    // Si viene vacía o sin datos → fallback a filtrar desde modelPredictions por MENOR_IDS
    //   (compatibilidad retroactiva con entornos que no inyecten la caja Menor).
    let predsMenor: Record<string, ModelPrediction> = {};
    if (modelPredictions_menor && Object.keys(modelPredictions_menor).length > 0) {
      predsMenor = { ...modelPredictions_menor };
      console.log(`[CAPA 4.0] ✅ MENOR: Usando caja real del Pipeline (${Object.keys(predsMenor).length} señales sobre TF Menor).`);
    } else {
      // [REPARACIÓN] RECHAZO ESTRICTO: Cero robo de velas. Cero fabricación de contexto falso.
      // Si TradingPipeline no entregó una caja MENOR calculada sobre velas reales de M15/H1/H4/D1,
      // el contexto Menor queda vacío. El VETO en TradingPipeline.ts línea 574 abortará la señal.
      // PROHIBIDO fabricar contexto Menor con señales de M5 (Operación). Nadie roba velas de nadie.
      console.warn(`[CAPA 4.0] ⛔ MENOR: Sin caja real de TF Menor. Contexto Menor vacío. VETO C4 se activará. Análisis abortado por integridad.`);
    }

    // 2. CONSTRUIR LOS 3 NIVELES TEMPORALES
    const mayorLevel: TemporalLevel = {
      timeframe:   multiTimeframeContext.mayor.timeframe,
      candles:     multiTimeframeContext.mayor.candles,
      predictions: predsMayor,
      signalCount: Object.keys(predsMayor).length,
      marketRegime: input.marketRegime || 'TRANSITION',
      atr: input.atr,
      caeResultMayor: input.caeResultMayor
    };

    const menorLevel: TemporalLevel = {
      timeframe:   multiTimeframeContext.menor.timeframe,
      candles:     multiTimeframeContext.menor.candles,
      predictions: predsMenor,
      signalCount: Object.keys(predsMenor).length,
      marketRegime: input.caeResultMenor?.market_regime,
      atr: input.caeResultMenor?.atr_absolute,
      caeResultMenor: input.caeResultMenor
    };

    const operacionLevel: TemporalLevel = {
      timeframe:   multiTimeframeContext.operacion.timeframe,
      candles:     multiTimeframeContext.operacion.candles,
      predictions: predsOperacion,
      signalCount: Object.keys(predsOperacion).length,
      marketRegime: input.marketRegime || 'TRANSITION',
      atr: input.atr
    };

    // 3. TELEMETRÍA — Log de verificación
    console.log(
      `[CAPA 4.0] Organized ${activePair} [${activeStyle}]: ` +
      `MAYOR=${mayorLevel.signalCount} señales (${mayorLevel.timeframe}) | ` +
      `MENOR=${menorLevel.signalCount} señales (${menorLevel.timeframe}) | ` +
      `OP=${operacionLevel.signalCount} señales (${operacionLevel.timeframe})`
    );

    // 4. VALIDACIONES DE INTEGRIDAD
    if (mayorLevel.candles.length === 0) {
      console.warn(`[CAPA 4.0] ⚠️ ${activePair}: Sin candles MAYOR — multiTimeframeContext vacío para ${mayorLevel.timeframe}`);
    }
    if (menorLevel.candles.length === 0) {
      console.warn(`[CAPA 4.0] ⚠️ ${activePair}: Sin candles MENOR — multiTimeframeContext vacío para ${menorLevel.timeframe}`);
    }
    if (mayorLevel.signalCount === 0) {
      console.warn(`[CAPA 4.0] ⚠️ ${activePair}: Sin señales MAYOR — el filtrado por MAYOR_IDS arrojó 0 coincidencias desde los motores.`);
    }
    if (menorLevel.signalCount === 0) {
      console.warn(`[CAPA 4.0] ⚠️ ${activePair}: Sin señales MENOR — el filtrado por MENOR_IDS arrojó 0 coincidencias desde los motores.`);
    }

    return {
      mayor:    mayorLevel,
      menor:    menorLevel,
      operacion:operacionLevel,
      style:    activeStyle,
      pair:     activePair,
      organizedAt: Date.now(),
    };
  }

  /**
   * Retorna los IDs de modelos asignados al nivel MAYOR.
   * Útil para auditoría y testing.
   */
  public static getMayorIds(): ReadonlySet<string> {
    return MAYOR_IDS;
  }

  /**
   * Retorna los IDs de modelos asignados al nivel MENOR.
   * Útil para auditoría y testing.
   */
  public static getMenorIds(): ReadonlySet<string> {
    return MENOR_IDS;
  }
}

// Alias de namespace para los tipos del input (compatibilidad con el plan)
export namespace TemporalOrganizer_Capa40 {
  export type Input = TemporalOrganizerInput;
  export type Output = OrganizedTemporalData;
}