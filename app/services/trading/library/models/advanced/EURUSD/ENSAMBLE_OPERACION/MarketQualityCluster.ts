
/**
 * CLUSTER: MARKET_QUALITY_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: C4 - ENSAMBLE_OPERACION
 *
 * RESPONSABILIDAD:
 * Evaluar:
 * 1. Calidad y operabilidad del entorno.
 * 2. Consistencia estructural de los estimadores Hurst/DFA.
 * 3. Relación entre recorrido proyectado y drawdown.
 *
 * MOTORES:
 * - permutation_entropy_v1
 * - math_hurst_memory
 * - mfdfa_hurst_v1
 * - math_montecarlo_risk
 *
 * No determina dirección, tendencia operativa ni entradas.
 * No ejecuta motores ni mantiene memoria.
 */

const ENTROPY_MIN = 0.90;
const ENTROPY_MAX = 0.97;

function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function calculateMarketQualityCluster(
    predictions: Record<string, any>,
    currentPrice: number | null = null
): Record<string, any> | null {

    // ============================================================
    // 1. EXTRACCIÓN DE LOS CUATRO MOTORES
    // ============================================================

    const permOutput = predictions['permutation_entropy_v1'] ?? null;
    const hurstOutput = predictions['math_hurst_memory'] ?? null;
    const mfdfaOutput = predictions['mfdfa_hurst_v1'] ?? null;
    const monteCarloOutput = predictions['math_montecarlo_risk'] ?? null;

    if (!permOutput || !hurstOutput || !mfdfaOutput || !monteCarloOutput) {
        return null;
    }

    const perm = permOutput.metadata ?? null;
    const hurst = hurstOutput.metadata ?? null;
    const mfdfa = mfdfaOutput.metadata ?? null;
    const monteCarlo = monteCarloOutput.metadata ?? null;

    if (!perm || !hurst || !mfdfa || !monteCarlo) {
        return null;
    }

    // ============================================================
    // 2. VALIDACIÓN DE DATOS
    // ============================================================

    const entropy = permOutput.value;
    const entropyRegime = perm.entropy_regime;

    const HClassic = hurstOutput.value ?? hurst.hurst;
    const HDFA = mfdfa.hurst ?? mfdfaOutput.value;

    const scaleStability = mfdfa.scaleStability;

    const p10 = monteCarlo.p10;
    const p50 = monteCarlo.p50;
    const p90 = monteCarlo.p90;
    const drawdownEstimate = monteCarlo.drawdown_estimate;

    if (
        !isFiniteNumber(entropy) ||
        entropy < 0 ||
        entropy > 1 ||
        !isFiniteNumber(HClassic) ||
        HClassic < 0 ||
        HClassic > 1 ||
        !isFiniteNumber(HDFA) ||
        HDFA < 0 ||
        HDFA > 1 ||
        !isFiniteNumber(scaleStability) ||
        scaleStability < 0 ||
        scaleStability > 1 ||
        !isFiniteNumber(p10) ||
        !isFiniteNumber(p50) ||
        !isFiniteNumber(p90) ||
        p10 > p50 ||
        p50 > p90 ||
        !isFiniteNumber(drawdownEstimate) ||
        drawdownEstimate > 0 ||
        drawdownEstimate < -1
    ) {
        return null;
    }

    if (
        !['TREND', 'TRANSITION', 'RANGE'].includes(entropyRegime)
    ) {
        return null;
    }

    // ============================================================
    // 3. DIMENSIÓN 1 — CALIDAD Y OPERABILIDAD DEL ENTORNO
    // ============================================================

    const entropyNormalized = clamp01(
        (entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN)
    );

    const permutationOrder = 1 - entropyNormalized;

    // Distancia respecto al comportamiento aleatorio.
    // Aquí mide orden del entorno, no persistencia direccional.
    const hurstDistanceFromRandom = Math.abs(HClassic - 0.5) * 2;

    const isRandom = HClassic > 0.4 && HClassic < 0.6;

    const chaosDetected =
        entropyRegime === 'TRANSITION' && isRandom;

    const regimePenalty =
        entropyRegime === 'RANGE' ? 0.6 : 1.0;

    const isTradeable = !chaosDetected;

    const chaosFactor = chaosDetected ? 0 : 1;

    const marketQualityScore = clamp01(
        permutationOrder * 0.50 +
        hurstDistanceFromRandom * 0.30 +
        chaosFactor * 0.20
    );

    const tradeabilityScore = isTradeable
        ? marketQualityScore * regimePenalty
        : marketQualityScore * 0.3;

    let signalQuality: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';

    if (marketQualityScore > 0.7) {
        signalQuality = 'HIGH';
    } else if (marketQualityScore > 0.4) {
        signalQuality = 'MEDIUM';
    }

    // ============================================================
    // 4. DIMENSIÓN 2 — CONSISTENCIA ESTRUCTURAL
    // ============================================================

    const hurstDivergence = Math.abs(HClassic - HDFA);

    // Acuerdo entre dos estimadores DFA.
    // No representa consenso multifractal independiente.
    const estimatorAgreement = clamp01(1 - hurstDivergence);

    const persistenceComponent = clamp01(
        (HClassic - 0.5) * 2
    );

    const persistenceState =
        HClassic > 0.5
            ? 'PERSISTENT'
            : HClassic < 0.5
                ? 'ANTIPERSISTENT'
                : 'RANDOM';

    // Calidad estructural: persistencia positiva,
    // estabilidad del ajuste y acuerdo entre estimadores.
    const structuralQualityScore = clamp01(
        persistenceComponent *
        scaleStability *
        estimatorAgreement
    );

    const fragileStructureDetected =
        scaleStability < 0.30 ||
        (scaleStability < 0.55 && entropyNormalized > 0.5);

    // ============================================================
    // 5. DIMENSIÓN 3 — RECORRIDO Y DRAWDOWN
    // ============================================================

    let projectedUpside: number | null = null;
    let projectedDownside: number | null = null;
    let projectedRange: number | null = null;
    let drawdownExposure: number | null = null;
    let pathAsymmetry: number | null = null;
    let pathDrawdownBalance: number | null = null;

    const validReferencePrice =
        isFiniteNumber(currentPrice) && currentPrice > 0;

    if (validReferencePrice) {

        // Distancias respecto al último cierre.
        // Se mantienen separadas; no se convierten en dirección.
        projectedUpside = Math.max(0, p90 - currentPrice);
        projectedDownside = Math.max(0, currentPrice - p10);

        // Amplitud total del intervalo de escenarios.
        projectedRange = p90 - p10;

        // drawdown_estimate es una proporción negativa.
        // Se convierte a distancia de precio usando el precio actual.
        drawdownExposure =
            Math.abs(drawdownEstimate) * currentPrice;

        // Relación entre amplitud proyectada y exposición.
        // No selecciona BUY ni SELL.
        const totalPathRisk = projectedRange + drawdownExposure;

        pathAsymmetry = totalPathRisk > 0
            ? projectedRange / totalPathRisk
            : 0;

        pathDrawdownBalance =
            drawdownExposure > 0
                ? projectedRange / drawdownExposure
                : projectedRange > 0
                    ? null
                    : 0;
    }

    // ============================================================
    // 6. CALIDAD DE LOS DATOS
    // ============================================================

    const dataQuality =
        validReferencePrice &&
        projectedRange !== null &&
        drawdownExposure !== null
            ? 'COMPLETE'
            : 'PARTIAL';

    // ============================================================
    // 7. METADATA CONSOLIDADA
    // ============================================================

    return {
        // DIMENSIÓN 1: ENTORNO
        market_operability: isTradeable,
        market_quality_score: Number(marketQualityScore.toFixed(4)),
        tradeability_score: Number(tradeabilityScore.toFixed(4)),
        signal_quality: signalQuality,
        entropy,
        entropy_regime: entropyRegime,
        chaos_detected: chaosDetected,

        // DIMENSIÓN 2: ESTRUCTURA
        structural_quality_score: Number(
            structuralQualityScore.toFixed(4)
        ),
        hurst_classic: HClassic,
        hurst_dfa: HDFA,
        scale_stability: scaleStability,
        hurst_divergence: Number(hurstDivergence.toFixed(4)),
        estimator_agreement: Number(estimatorAgreement.toFixed(4)),
        persistence_state: persistenceState,
        fragile_structure_detected: fragileStructureDetected,

        // DIMENSIÓN 3: RECORRIDO Y EXPOSICIÓN
        montecarlo_p10: p10,
        montecarlo_p50: p50,
        montecarlo_p90: p90,
        projected_upside: projectedUpside,
        projected_downside: projectedDownside,
        projected_range: projectedRange,
        drawdown_exposure: drawdownExposure,
        path_asymmetry: pathAsymmetry,
        path_drawdown_balance: pathDrawdownBalance,

        // CALIDAD DE DATOS
        data_quality: dataQuality
    };
}
