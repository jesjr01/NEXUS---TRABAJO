/**
 * ============================================================================
 * DOCUMENTACIÓN OFICIAL — TACTICAL VOLATILITY CLUSTER
 * ============================================================================
 * CLÚSTER: TACTICAL_VOLATILITY_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_MENOR — M15
 * VERSIÓN: 2.0.0
 *
 * PROPÓSITO
 * ----------------------------------------------------------------------------
 * Describir la condición de volatilidad M15 mediante la información que ya
 * entrega GARCH y complementar esa lectura con la amplitud proyectada, la
 * intensidad relativa, la entropía ordinal y la dispersión de Monte Carlo.
 *
 * El clúster NO determina dirección del precio, tendencia, soportes,
 * resistencias, liquidez, volumen institucional ni probabilidad de ruptura.
 * Tampoco interpreta la fase de volatilidad como dirección del mercado.
 *
 * FUENTES
 * ----------------------------------------------------------------------------
 * 1. math_garch_volatility (obligatorio):
 *    - garch_regime: clasificación relativa del nivel de volatilidad.
 *    - phase: cambio de la sigma actual respecto a la sigma anterior.
 *    - volatility_z: intensidad relativa respecto a la historia usada por GARCH.
 *    - volatility_forecast: sigma proyectada para el siguiente retorno.
 *
 * 2. permutation_entropy_v1 (complementario):
 *    - entropy_regime: contexto de regularidad ordinal (TREND/RANGE/TRANSITION).
 *    - No mide amplitud ni sustituye el régimen GARCH.
 *
 * 3. math_montecarlo_risk (complementario):
 *    - p10 y p90: percentiles de precios finales de los escenarios simulados.
 *    - Su dispersión corresponde al horizonte Monte Carlo de 50 velas; no es
 *      la amplitud proyectada para la siguiente vela.
 *
 * CONTRATO DE SALIDA — 8 CAMPOS
 * ----------------------------------------------------------------------------
 * volatility_state          string
 *   Estado relativo de volatilidad derivado de GARCH:
 *   COMPRESION / NORMAL / EXPANSION / EXTREMA / UNCLASSIFIED.
 *   SQUEEZE y LOW_VOLATILITY se agrupan como COMPRESION; HIGH_VOLATILITY se
 *   representa como EXPANSION. Es una clasificación de nivel, no de dirección.
 *
 * volatility_phase          string
 *   Evolución inmediata de sigma según phase de GARCH:
 *   EXPANDING / CONTRACTING / STABLE / UNCLASSIFIED.
 *   Compara la sigma condicional más reciente con la anterior. No confirma por
 *   sí sola persistencia durante varias velas ni indica si el precio sube o baja.
 *
 * forecast_1sigma_pips      number
 *   Movimiento equivalente a una desviación estándar del retorno proyectado
 *   por GARCH para la siguiente vela M15, convertido a pips EURUSD usando el
 *   último cierre real. Es una magnitud estadística, no un recorrido garantizado.
 *
 * amplitude_state           string
 *   Clasificación operativa de forecast_1sigma_pips con los umbrales locales:
 *   INSUFICIENTE (<5), VIABLE (5 a <25), ALTA (25 a <50), EXTREMA (>=50 pips).
 *   No expresa dirección ni sustituye la clasificación volatility_state.
 *
 * amplitude_horizon         string
 *   Horizonte al que corresponde forecast_1sigma_pips: M15 (siguiente vela).
 *
 * volatility_z              number | null
 *   Intensidad relativa de la sigma actual respecto a la distribución de
 *   volatilidades condicionales calculada por GARCH. null significa que GARCH
 *   no pudo definir el Z-score; no debe interpretarse como cero.
 *
 * entropy_context           string | null
 *   Contexto ordinal TREND / RANGE / TRANSITION procedente de PermutationEntropy.
 *   Describe regularidad de patrones; no significa tendencia direccional ni
 *   estado de volatilidad. Es complementario y no invalida el forecast.
 *
 * scenario_dispersion_pips  number | null
 *   Diferencia p90-p10 de precios finales de Monte Carlo convertida a pips.
 *   Describe dispersión de escenarios en el horizonte de 50 velas del motor;
 *   no representa la amplitud de la siguiente vela M15.
 *
 * ENTRADA DE CONTEXTO
 * ----------------------------------------------------------------------------
 * context.last_close: último cierre M15 real de la vela cerrada correspondiente.
 * Es obligatorio para forecast_1sigma_pips. No se sustituye por p50 de
 * Monte Carlo porque p50 es un precio final simulado, no el precio actual.
 *
 * MEDICIONES NO EMITIDAS POR FALTA DE ENTRADA
 * ----------------------------------------------------------------------------
 * observed_range_pips: requiere historia de High/Low de velas cerradas.
 * compression_ratio: requiere rangos High/Low observados y una referencia
 * histórica comparable. No se estiman a partir de sigma GARCH.
 *
 * UMBRALES OPERATIVOS
 * ----------------------------------------------------------------------------
 * Los límites 5/25/50 pips son los configurados actualmente para amplitude_state.
 * Son umbrales operativos del sistema, no parámetros estadísticos de GARCH.
 * ============================================================================
 */

// ============================================================================
// UMBRALES OPERATIVOS — Sistema scalping 5-15 pips M5 sobre contexto M15
// ============================================================================
const AMPLITUDE_INSUFICIENTE_MAX = 5;   // pips — amplitud proyectada insuficiente
const AMPLITUDE_VIABLE_MAX       = 25;  // pips — límite superior de amplitud viable
const AMPLITUDE_ALTA_MAX         = 50;  // pips — límite superior de amplitud alta
// >= 50 pips → EXTREMA

// ============================================================================
// CONFIGURACIÓN DE HORIZONTE — esta instancia trabaja con velas M15
// ============================================================================
const AMPLITUDE_HORIZON = 'M15';

// ============================================================================
// CONVERSIÓN EURUSD — retorno logarítmico a pips
// 1 pip EURUSD = 0.0001
// forecast_pips = last_close × volatility_forecast × 10,000
// ============================================================================
const EURUSD_PIP_FACTOR = 10_000;

// ============================================================================
// MAPEO GARCH — conserva explícitamente los estados no clasificados
// ============================================================================
type VolatilityState =
    | 'COMPRESION'
    | 'NORMAL'
    | 'EXPANSION'
    | 'EXTREMA'
    | 'UNCLASSIFIED';

function mapGarchRegime(regime: unknown): VolatilityState {
    switch (regime) {
        case 'SQUEEZE':
        case 'LOW_VOLATILITY':
            return 'COMPRESION';
        case 'NORMAL':
            return 'NORMAL';
        case 'HIGH_VOLATILITY':
            return 'EXPANSION';
        case 'EXTREME_VOLATILITY':
            return 'EXTREMA';
        default:
            return 'UNCLASSIFIED';
    }
}

// ============================================================================
// MAPEO PHASE — evolución inmediata de la volatilidad, no dirección del precio
// ============================================================================
type VolatilityPhase =
    | 'EXPANDING'
    | 'CONTRACTING'
    | 'STABLE'
    | 'UNCLASSIFIED';

function mapGarchPhase(phase: unknown): VolatilityPhase {
    switch (phase) {
        case 'EXPANSION':
            return 'EXPANDING';
        case 'CONTRACTION':
            return 'CONTRACTING';
        case 'STABLE':
            return 'STABLE';
        default:
            return 'UNCLASSIFIED';
    }
}

// ============================================================================
// AMPLITUDE_STATE — viabilidad de la amplitud proyectada
// ============================================================================
function mapAmplitudeState(
    pips: number
): 'INSUFICIENTE' | 'VIABLE' | 'ALTA' | 'EXTREMA' {
    if (pips < AMPLITUDE_INSUFICIENTE_MAX) return 'INSUFICIENTE';
    if (pips < AMPLITUDE_VIABLE_MAX)       return 'VIABLE';
    if (pips < AMPLITUDE_ALTA_MAX)         return 'ALTA';
    return 'EXTREMA';
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================
export interface TacticalVolatilityContext {
    last_close?: number; // Último cierre M15 real, procedente de la vela cerrada
}

export function calculateTacticalVolatilityCluster(
    predictions: Record<string, any>,
    context?: TacticalVolatilityContext
): Record<string, any> | null {

    // ── 1. EXTRACCIÓN DE METADATOS ──────────────────────────────────────────
    const garch = predictions['math_garch_volatility']?.metadata;

    // GARCH es obligatorio. MonteCarlo y Entropía son complementarios:
    // su ausencia no invalida el cálculo principal de amplitud.
    const montecarlo = predictions['math_montecarlo_risk']?.metadata ?? null;
    const complexity = predictions['permutation_entropy_v1']?.metadata ?? null;

    if (!garch) return null;

    // ── 2. ESTADO, FASE E INTENSIDAD GARCH ───────────────────────────────────
    // Se transmite la clasificación y fase que el motor ya calculó.
    const volatility_state = mapGarchRegime(garch.garch_regime);
    const volatility_phase = mapGarchPhase(garch.phase);

    const volatility_forecast = Number(garch.volatility_forecast);

    // Preservar null: Number(null) lo convertiría incorrectamente en cero.
    const volatility_z_raw = garch.volatility_z;
    const volatility_z =
        volatility_z_raw === null || volatility_z_raw === undefined
            ? null
            : Number(volatility_z_raw);

    if (
        !Number.isFinite(volatility_forecast) ||
        volatility_forecast <= 0 ||
        (volatility_z !== null && !Number.isFinite(volatility_z))
    ) {
        return null;
    }

    // ── 3. PRECIO DE REFERENCIA ──────────────────────────────────────────────
    // Se exige el último cierre real. p50 de MonteCarlo es un precio futuro
    // simulado y no puede sustituir el precio actual.
    const reference_price = context?.last_close;

    if (
        typeof reference_price !== 'number' ||
        !Number.isFinite(reference_price) ||
        reference_price <= 0
    ) {
        return null;
    }

    // ── 4. AMPLITUD PROYECTADA ───────────────────────────────────────────────
    // Equivalente a 1 desviación estándar del retorno para la próxima vela M15.
    // No garantiza que el precio recorra esa distancia.
    const forecast_1sigma_pips = Number(
        (reference_price * volatility_forecast * EURUSD_PIP_FACTOR).toFixed(2)
    );

    if (!Number.isFinite(forecast_1sigma_pips)) return null;

    const amplitude_state = mapAmplitudeState(forecast_1sigma_pips);

    // ── 5. ENTROPÍA — CONTEXTO COMPLEMENTARIO ─────────────────────────────────
    const entropy_raw = complexity?.entropy_regime;
    const entropy_context =
        entropy_raw === 'TREND' ||
        entropy_raw === 'RANGE' ||
        entropy_raw === 'TRANSITION'
            ? entropy_raw
            : null;

    // ── 6. MONTECARLO — DISPERSIÓN COMPLEMENTARIA ─────────────────────────────
    const p10 = Number(montecarlo?.p10);
    const p90 = Number(montecarlo?.p90);

    const scenario_dispersion_pips =
        Number.isFinite(p10) &&
        Number.isFinite(p90) &&
        p10 > 0 &&
        p90 >= p10
            ? Number(((p90 - p10) * EURUSD_PIP_FACTOR).toFixed(2))
            : null;

    // ── 7. CONTRATO DE SALIDA ─────────────────────────────────────────────────
    return {
        volatility_state,                                             // estado relativo GARCH
        volatility_phase,                                             // evolución inmediata de sigma GARCH
        forecast_1sigma_pips,                                         // amplitud proyectada 1σ en pips
        amplitude_state,                                              // INSUFICIENTE / VIABLE / ALTA / EXTREMA
        amplitude_horizon: AMPLITUDE_HORIZON,                         // horizonte: siguiente vela M15
        volatility_z: volatility_z === null ? null : Number(volatility_z.toFixed(4)),
        entropy_context,                                              // regularidad ordinal / null
        scenario_dispersion_pips,                                     // dispersión MC a 50 velas / null
    };
}
