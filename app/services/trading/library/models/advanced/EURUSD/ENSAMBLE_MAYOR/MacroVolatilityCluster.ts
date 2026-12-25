/**
 * ============================================================================
 * DOCUMENTACIÓN OFICIAL — MACRO VOLATILITY CLUSTER
 * ============================================================================
 * CLÚSTER: MACRO_VOLATILITY_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE MAYOR — H1
 *
 * PROPÓSITO
 * ----------------------------------------------------------------------------
 * Describir el contexto macro de volatilidad de EUR/USD en temporalidad H1.
 * Informa el estado de la volatilidad, su evolución inmediata, su intensidad
 * relativa, la magnitud condicional actual y el pronóstico para la siguiente
 * vela H1.
 *
 * Es informativo: no determina dirección del precio, tendencia, estructura,
 * soportes, resistencias, liquidez ni una decisión de entrada.
 *
 * FUENTE
 * ----------------------------------------------------------------------------
 * ÚNICA FUENTE: math_garch_volatility.metadata correspondiente a H1.
 *
 * El mismo motor GARCH se ejecuta independientemente para cada temporalidad.
 * Este clúster debe recibir la predicción GARCH calculada con velas H1; no
 * mezcla resultados M5 o M15 y no necesita precio de cierre porque no convierte
 * las magnitudes de sigma a pips.
 *
 * VENTANA TEMPORAL QUE EVALÚA GARCH
 * ----------------------------------------------------------------------------
 * GARCH tiene WINDOW = 120 y aplica data.slice(-WINDOW). Por tanto:
 * - Con 120 o más velas H1 recibidas, utiliza las últimas 120 velas H1.
 * - 120 velas H1 representan 120 horas de mercado (aproximadamente cinco
 *   jornadas de negociación Forex; no son necesariamente cinco días calendario).
 * - De 120 velas se obtienen 119 retornos. Tras el calentamiento de 20 retornos,
 *   quedan hasta 99 observaciones de volatilidad condicional.
 * - volatility_z compara la sigma actual con esa serie de hasta 99 observaciones
 *   condicionales generadas dentro de la ventana recibida.
 * - phase compara la sigma condicional más reciente con la inmediatamente
 *   anterior: dos observaciones H1 consecutivas, separadas por una vela H1.
 *   Por sí sola no confirma persistencia durante las 120 horas.
 * - volatility_forecast es el pronóstico de sigma para el siguiente retorno,
 *   correspondiente a la próxima vela H1.
 *
 * Si el motor recibe menos de 120 velas, procesa las disponibles, siempre que
 * cumpla su mínimo de calentamiento. En ese caso, el período evaluado es menor.
 *
 * CONTRATO DE SALIDA — 5 CAMPOS
 * ----------------------------------------------------------------------------
 * macro_volatility_state       string
 *   Estado relativo de volatilidad derivado de garch_regime:
 *   COMPRESION / NORMAL / EXPANSION / EXTREMA / UNCLASSIFIED.
 *   SQUEEZE y LOW_VOLATILITY se representan como COMPRESION;
 *   HIGH_VOLATILITY como EXPANSION y EXTREME_VOLATILITY como EXTREMA.
 *   Describe el nivel relativo de volatilidad, no la dirección del precio.
 *
 * macro_volatility_phase       string
 *   Evolución de sigma derivada de phase:
 *   EXPANDING / CONTRACTING / STABLE / UNCLASSIFIED.
 *   Compara las dos últimas observaciones de sigma condicional H1. No significa
 *   que el precio esté subiendo o bajando.
 *
 * macro_volatility_z           number | null
 *   Intensidad relativa de la sigma actual frente a la serie de volatilidades
 *   condicionales de la ventana GARCH H1. null significa que el Z-score no está
 *   disponible; nunca debe interpretarse como cero.
 *
 * macro_volatility_h1          number
 *   Sigma condicional actual de GARCH H1 (metadata.volatility). Es volatilidad
 *   en unidades de retorno, no pips ni un rango High/Low.
 *
 * macro_volatility_forecast_h1 number
 *   Sigma pronosticada por GARCH para el siguiente retorno / próxima vela H1
 *   (metadata.volatility_forecast). Es una estimación estadística, no una
 *   distancia garantizada ni una predicción de dirección.
 *
 * INTERPRETACIÓN
 * ----------------------------------------------------------------------------
 * El estado indica en qué nivel relativo se encuentra la volatilidad H1.
 * La fase indica si la sigma aumentó, disminuyó o permaneció estable respecto
 * a la observación H1 inmediatamente anterior.
 * El Z-score aporta intensidad relativa respecto a la historia reciente usada
 * por GARCH. La sigma actual y el forecast muestran magnitud actual y proyectada.
 *
 * Esta lectura ofrece contexto macro reciente para NEXUS. No representa
 * exclusivamente la volatilidad del día: con 120 velas disponibles, el estado
 * se compara contra hasta 120 horas de mercado, aproximadamente cinco jornadas.
 *
 * SIN DEPENDENCIAS ADICIONALES
 * ----------------------------------------------------------------------------
 * No consume Monte Carlo ni Permutation Entropy: no son necesarios para
 * responder el propósito macro de estado, evolución e intensidad de volatilidad.
 * No mantiene memoria y no calcula métricas propias; transmite e interpreta
 * las salidas del GARCH H1.
 * ============================================================================
 */

type MacroVolatilityState =
    | 'COMPRESION'
    | 'NORMAL'
    | 'EXPANSION'
    | 'EXTREMA'
    | 'UNCLASSIFIED';

type MacroVolatilityPhase =
    | 'EXPANDING'
    | 'CONTRACTING'
    | 'STABLE'
    | 'UNCLASSIFIED';

// Traduce el régimen de GARCH a una nomenclatura común con Tactical M15.
function mapGarchRegime(regime: unknown): MacroVolatilityState {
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

// Traduce la fase GARCH; no representa dirección del precio.
function mapGarchPhase(phase: unknown): MacroVolatilityPhase {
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

export function calculateMacroVolatilityCluster(
    predictions: Record<string, any>
): Record<string, any> | null {

    // Fuente exclusiva: predicción GARCH de la instancia H1.
    const garch = predictions['math_garch_volatility']?.metadata;

    if (!garch || typeof garch !== 'object') {
        return null;
    }

    // Estado y fase ya calculados por GARCH; no se recalculan aquí.
    const macro_volatility_state = mapGarchRegime(garch.garch_regime);
    const macro_volatility_phase = mapGarchPhase(garch.phase);

    // Volatilidad condicional actual H1.
    const volatility_raw = garch.volatility;
    if (
        typeof volatility_raw !== 'number' ||
        !Number.isFinite(volatility_raw) ||
        volatility_raw <= 0
    ) {
        return null;
    }

    // Pronóstico de sigma para la siguiente vela H1.
    const forecast_raw = garch.volatility_forecast;
    if (
        typeof forecast_raw !== 'number' ||
        !Number.isFinite(forecast_raw) ||
        forecast_raw <= 0
    ) {
        return null;
    }

    // Preserva null cuando GARCH no puede definir el Z-score.
    const volatility_z_raw = garch.volatility_z;
    let macro_volatility_z: number | null;

    if (volatility_z_raw === null || volatility_z_raw === undefined) {
        macro_volatility_z = null;
    } else if (
        typeof volatility_z_raw === 'number' &&
        Number.isFinite(volatility_z_raw)
    ) {
        macro_volatility_z = volatility_z_raw;
    } else {
        return null;
    }

    // Expone los valores GARCH sin redondeo ni transformación destructiva.
    return {
        macro_volatility_state,
        macro_volatility_phase,
        macro_volatility_z,
        macro_volatility_h1: volatility_raw,
        macro_volatility_forecast_h1: forecast_raw
    };
}
