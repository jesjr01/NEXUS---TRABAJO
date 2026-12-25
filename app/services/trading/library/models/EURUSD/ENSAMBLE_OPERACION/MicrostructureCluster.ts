/**
 * CLÚSTER: MICROSTRUCTURE_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION (M5 / M15)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [REPARACIÓN 2026-11-27 — PLAN V2] HIGIENE ESTRICTA + HONESTIDAD FOREX OTC
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * 1. Circuit Breaker completo (5/5 motores obligatorios):
 *    math_orderflow_imbalance, math_basic_orderflow_v1, permutation_entropy_v1,
 *    math_garch_volatility, math_basic_zscore_v1. Sin `metadata || {}`.
 * 2. Cero fabricación de datos:
 *    Eliminados `|| 0`, `?? 0` y fallback a `z_atr`. Distingue `0` real de
 *    ausencia (`null`/`undefined`/`NaN`) mediante `isValidNum`.
 *    Booleanos validados explícitamente con `typeof === 'boolean'`.
 * 3. Regímenes GARCH explícitos:
 *    Usa `garch.garch_regime` normalizado contra los 6 valores emitidos por
 *    GARCHModel.ts (`UNCLASSIFIED` o desconocidos abortan con `null`).
 * 4. `entropyNormalized` calculado una sola vez en Sección 1 y reutilizado
 *    en `absorption_detected` y `fakeout_probability` (corrige el uso previo
 *    de `entropy` sin normalizar en `fakeout_probability`).
 * 5. Honestidad semántica (Nexus EUR/USD, Sección 8, pág. 13):
 *    En Spot Forex OTC / MT5 no existe libro de órdenes global ni flujo
 *    institucional observable. Este clúster mide:
 *      - `absorption_detected`: fricción de ticks / esfuerzo sin desplazamiento
 *        (`LAI` de tick_volume + `exhaustion_flag` + entropía comprimida).
 *      - `manipulation_risk`: divergencia estadística (`stat_distance`) vs
 *        presión de cuerpo/mecha (`imbalance`) + cambio de presión con
 *        actividad de ticks elevada.
 *      - `fakeout_probability`: pico de volatilidad (`volZ > 1`) sin
 *        convicción en cuerpo/mecha (`|imbalance| < 0.2`).
 *      - `liquidity_trap_risk`: coexistencia de fricción + divergencia.
 *    El clúster INFORMA con scores continuos [0, 1]; no decide ni bloquea.
 * ============================================================================
 */

const ENTROPY_MIN = 0.90;
const ENTROPY_MAX = 0.97;

const ALLOWED_GARCH_REGIMES = new Set([
    'EXTREME_VOLATILITY',
    'HIGH_VOLATILITY',
    'LOW_VOLATILITY',
    'SQUEEZE',
    'NORMAL',
    'UNCLASSIFIED',
]);

function isDict(v: unknown): v is Record<string, any> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidNum(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}

function normalizeRegimeString(v: unknown): string {
    return typeof v === 'string' ? v.toUpperCase().trim() : '';
}

export function calculateMicrostructureCluster(predictions: Record<string, any>): Record<string, any> | null {
    // ================================================================================
    // 1. CIRCUIT BREAKER 5/5 Y EXTRACCIÓN ESTRICTA DE METADATOS
    // ================================================================================
    if (!isDict(predictions)) return null;

    const orderflow = predictions['math_orderflow_imbalance']?.metadata;
    const orderflowReactive = predictions['math_basic_orderflow_v1']?.metadata;
    const complexity = predictions['permutation_entropy_v1']?.metadata;
    const garch = predictions['math_garch_volatility']?.metadata;
    const zscore = predictions['math_basic_zscore_v1']?.metadata;

    if (!isDict(orderflow) ||
        !isDict(orderflowReactive) ||
        !isDict(complexity) ||
        !isDict(garch) ||
        !isDict(zscore)) {
        console.warn('[MicrostructureCluster] ❌ Metadata ausente en uno o más de los 5 motores obligatorios. Abortando.');
        return null;
    }

    // ── Validación estricta de booleanos (presión de velas/actividad OTC) ──
    if (typeof orderflow.accumulation_flag !== 'boolean' ||
        typeof orderflow.distribution_flag !== 'boolean' ||
        typeof orderflow.exhaustion_flag !== 'boolean') {
        console.warn('[MicrostructureCluster] ❌ Flags booleanos de OrderFlow inválidos o ausentes. Abortando.');
        return null;
    }

    const accumFlag = orderflow.accumulation_flag;
    const distFlag = orderflow.distribution_flag;
    const exhaustFlag = orderflow.exhaustion_flag;

    // ── Validación estricta de numéricos (0 real válido; null/NaN abortan) ──
    if (!isValidNum(orderflow.imbalance) ||
        !isValidNum(orderflowReactive.liquidity_absorption_normalized) ||
        !isValidNum(complexity.entropy) ||
        !isValidNum(zscore.pei) ||
        !isValidNum(zscore.stat_distance) ||
        !isValidNum(garch.volatility_z)) {
        console.warn('[MicrostructureCluster] ❌ Campos numéricos críticos inválidos o ausentes. Abortando.');
        return null;
    }

    const imbalance = orderflow.imbalance;
    const reactiveAbsorption = orderflowReactive.liquidity_absorption_normalized;
    const entropy = complexity.entropy;
    const pei = zscore.pei;
    const statDistance = zscore.stat_distance;
    const volZ = garch.volatility_z;

    // ── Normalización única de entropía [ENTROPY_MIN, ENTROPY_MAX] → [0, 1] ──
    const entropyNormalized = Math.max(
        0,
        Math.min(1, (entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN))
    );

    // ── Validación de régimen GARCH real (sin umbrales caseros) ──
    const garchRegime = normalizeRegimeString(garch.garch_regime);
    if (!ALLOWED_GARCH_REGIMES.has(garchRegime) || garchRegime === 'UNCLASSIFIED') {
        console.warn(`[MicrostructureCluster] ❌ Régimen GARCH inválido o no clasificado ('${garchRegime}'). Abortando.`);
        return null;
    }

    // ================================================================================
    // 2. SCORE CONTINUO DE FRICCIÓN / ABSORCIÓN (absorption_detected)
    // ================================================================================
    let absorption = 0;

    // A. Fricción de ticks / esfuerzo sin desplazamiento del motor reactivo (50%)
    // Escalado sobre 2.0 alineado con umbral ABSORPTION ZONE de OrderFlowEngineV1 (LAI > meanLAI * 2.0).
    const scaledAbsorption = Math.max(0, Math.min(1, reactiveAbsorption / 2.0));
    absorption += scaledAbsorption * 0.5;

    // B. Flag de compresión con actividad elevada de ticks (30% + bono PEI)
    if (exhaustFlag) {
        absorption += 0.3;
        absorption += Math.min(1, pei) * 0.1;
    }

    // C. Compresión de entropía (20%)
    const entropySqueeze = Math.pow(1 - entropyNormalized, 2);
    absorption += entropySqueeze * 0.2;

    const absorption_detected = Math.max(0, Math.min(1, absorption));

    // ================================================================================
    // 3. SCORE CONTINUO DE DIVERGENCIA / MANIPULACIÓN (manipulation_risk)
    // ================================================================================
    let manipulation = 0;

    // A. Divergencia estadística del precio vs presión de cuerpo/mecha
    if ((statDistance > 0.5 && imbalance < -0.3) || (statDistance < -0.5 && imbalance > 0.3)) {
        manipulation += Math.min(1, Math.abs(imbalance)) * 0.5;
        manipulation += Math.min(1, Math.abs(statDistance)) * 0.1;
    }

    // B. Cambio de presión de velas con actividad de ticks por encima del promedio
    if (accumFlag || distFlag) {
        manipulation += 0.2;
    }

    // C. Riesgo oculto: régimen NORMAL con PEI elevado
    if (garchRegime === 'NORMAL' && pei > 0.8) {
        manipulation += 0.15;
    }

    const manipulation_risk = Math.max(0, Math.min(1, manipulation));

    // ================================================================================
    // 4. SCORE CONTINUO DE FALSO ROMPIMIENTO (fakeout_probability)
    // ================================================================================
    let fakeout = 0;

    // Volatilidad expandida (volZ > 1.0) con baja convicción en cuerpo/mecha (|imbalance| < 0.2)
    if (volZ > 1.0 && Math.abs(imbalance) < 0.2) {
        fakeout += Math.min(1, volZ / 3.0) * 0.4;
        fakeout += entropyNormalized * 0.2;
    }

    // Modulación por régimen GARCH real (LOW_VOLATILITY y SQUEEZE mantienen factor neutro 1.0)
    if (garchRegime === 'EXTREME_VOLATILITY') {
        fakeout *= 0.3;
    } else if (garchRegime === 'HIGH_VOLATILITY') {
        fakeout *= 0.7;
    }

    const fakeout_probability = Math.max(0, Math.min(1, fakeout));

    // ================================================================================
    // 5. SCORE CONTINUO DE TRAMPA DE LIQUIDEZ / FRICCIÓN (liquidity_trap_risk)
    // ================================================================================
    // Requiere coexistencia de fricción/absorción y divergencia/manipulación.
    let trapRisk = Math.sqrt(absorption_detected * manipulation_risk);

    if (garchRegime === 'NORMAL' && trapRisk > 0.2) {
        trapRisk += 0.1;
    }

    const liquidity_trap_risk = Math.max(0, Math.min(1, trapRisk));

    // ================================================================================
    // RETORNO INMUTABLE HACIA CAPA 5 (OUTPUTS ANALÍTICOS)
    // ================================================================================
    return {
        fakeout_probability: Number(fakeout_probability.toFixed(4)),
        manipulation_risk: Number(manipulation_risk.toFixed(4)),
        absorption_detected: Number(absorption_detected.toFixed(4)),
        liquidity_trap_risk: Number(liquidity_trap_risk.toFixed(4)),
    };
}
