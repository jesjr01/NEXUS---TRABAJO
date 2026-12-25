/**
 * ============================================================================
 * AVISO DE CIERRE Y RESTRICCIÓN ABSOLUTA DE USO — LIQUIDEZ TÁCTICA M15
 * ============================================================================
 * ESTE CLÚSTER QUEDA CERRADO Y SU USO ESTÁ PROHIBIDO.
 * - NO interpreta liquidez ni volumen institucional real, aunque sus métricas
 *   intenten representarlo o aproximarlo.
 * - El broker NO posee capacidad para entregar liquidez ni volumen
 *   institucional global (OTC / profundidad agregada real).
 * - El clúster usurpa un criterio que no puede medir de forma global.
 * - NO será tomado en análisis ni podrá ser usado por ningún módulo o
 *   consumidor mientras este aviso permanezca en el archivo.
 * - ÚNICAMENTE cuando este aviso sea retirado desaparecerá la restricción
 *   y podrá volver a utilizarse; mientras permanezca aquí, su uso es nulo.
 * ============================================================================
 *
 * CLÚSTER: TACTICAL_LIQUIDITY_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_MENOR
 * TIMEFRAME: M15
 *
 * FUNCIÓN:
 *   Describe exclusivamente el entorno de LIQUIDEZ FOREX:
 *   1. Presión compuesta del entorno de liquidez táctico.
 *   2. Estimación heurística del riesgo de sweep sobre niveles de liquidez.
 *   3. Clasificación estimada de actividad del entorno de liquidez Forex.
 *
 * LÍMITES SEMÁNTICOS OBLIGATORIOS:
 *   - NO mide liquidez institucional.
 *   - NO identifica bancos, fondos, dealers ni participantes institucionales.
 *   - NO confirma acumulación, distribución ni intención institucional.
 *   - NO genera dirección BUY/SELL.
 *   - Sus proxies estadísticos son auxiliares y no constituyen evidencia
 *     institucional ni una medición directa de volumen/participación.
 *
 * ALCANCE TEMPORAL:
 *   - Este clúster representa la rama táctica M15.
 *   - H1 permanece separado en el contrato de liquidez macro.
 *
 * CONSERVACIÓN DE LÓGICA:
 *   - Fórmulas, pesos, umbrales, dependencias, guards, fallback y redondeos
 *     se conservan sin cambios.
 *   - La clasificación final conserva los niveles BAJO/MEDIO/ALTO/EXTREMO;
 *     se corrige únicamente su significado y nombre público.
 *
 * CALIBRACIÓN DE ENTROPÍA (C-TLQ-1, 2026-10-15):
 *   - Se conserva ENTROPY_MIN=0.90 / ENTROPY_MAX=0.97.
 *   - La reparación original eliminó una condición muerta (`entropy < 0.35`)
 *     que nunca se cumplía con la escala de PermutationEntropyModelV1.
 *   - El rango 0.90–0.97 es la referencia documentada de EURUSD M5; no se
 *     presenta como calibración independiente validada para M15.
 *
 * CONTRATO DE SALIDA — 3 CAMPOS:
 *   - tactical_liquidity_pressure: índice compuesto [0,1].
 *   - sweep_probability: score heurístico [0,1], NO probabilidad calibrada.
 *   - forex_liquidity_activity_level: BAJO | MEDIO | ALTO | EXTREMO.
 *
 * CONSUMIDOR DIRECTO:
 *   - LiquidityOrchestrator (contexto táctico M15).
 */

// ============================================================================
// [FIX C-TLQ-1] RANGO REAL DE ENTROPÍA EN EUR/USD M5
//   Coherente con los 7 clústeres ya reparados.
//   Fuente: PermutationEntropyModelV1 v1.1.0.
// ============================================================================
const ENTROPY_MIN = 0.90;
const ENTROPY_MAX = 0.97;

export type ForexLiquidityActivityLevel = 'BAJO' | 'MEDIO' | 'ALTO' | 'EXTREMO';

export interface TacticalLiquidityClusterOutput {
    tactical_liquidity_pressure: number;
    sweep_probability: number;
    forex_liquidity_activity_level: ForexLiquidityActivityLevel;
}

export function calculateTacticalLiquidityCluster(
    predictions: Record<string, any>
): TacticalLiquidityClusterOutput | null {

    // ================================================================================
    // 1. EXTRACCIÓN ESTRICTA DE METADATOS — ENSAMBLE MENOR
    // ================================================================================

    const liquidityModel = predictions['math_basic_liquidity_map_v1']?.metadata;
    const structure      = predictions['math_basic_market_structure_v2']?.metadata;
    const statistical    = predictions['math_basic_zscore_v1']?.metadata;
    const complexity     = predictions['permutation_entropy_v1']?.metadata;
    const garch          = predictions['math_garch_volatility']?.metadata;
    const hmm            = predictions['math_hmm_regime_v2']?.metadata;
    const hurst          = predictions['math_hurst_memory']?.metadata;
    const montecarlo     = predictions['math_montecarlo_risk']?.metadata;

    /*
     * HARD GUARD:
     * El clúster no fabrica información cuando un motor obligatorio
     * no entrega metadata.
     */
    if (
        !liquidityModel ||
        !structure ||
        !statistical ||
        !complexity ||
        !garch ||
        !hmm ||
        !hurst ||
        !montecarlo
    ) {
        return null;
    }

    // ================================================================================
    // 2. VALIDACIÓN DE DATOS BASE
    // ================================================================================

    // ── REDIRECCIÓN 2026-10-09: lectura desde `tactical_zones` ──────────────────
    const liquidityZones = Array.isArray(
        liquidityModel.tactical_zones
    )
        ? liquidityModel.tactical_zones
        : null;

    if (liquidityZones === null) return null;

    const swingHighs: number[] = Array.isArray(structure.swing_highs)
        ? structure.swing_highs.filter(Number.isFinite)
        : [];

    const swingLows: number[] = Array.isArray(structure.swing_lows)
        ? structure.swing_lows.filter(Number.isFinite)
        : [];

    const lastSwingHigh =
        swingHighs.length > 0
            ? swingHighs[swingHighs.length - 1]
            : null;

    const lastSwingLow =
        swingLows.length > 0
            ? swingLows[swingLows.length - 1]
            : null;

    // ================================================================================
    // 3. ESTADÍSTICOS TÁCTICOS
    // ================================================================================

    const zScore =
        Number.isFinite(statistical.z_price)
            ? statistical.z_price
            : null;

    const rawEntropy =
        Number.isFinite(complexity.entropy)
            ? complexity.entropy
            : null;

    if (zScore === null || rawEntropy === null) return null;

    const entropySafe = Math.max(
        0,
        Math.min(1, rawEntropy)
    );

    // ================================================================================
    // 4. GARCH
    // ================================================================================

    const volatilityZ =
        Number.isFinite(garch.volatility_z)
            ? garch.volatility_z
            : null;

    const volatility =
        Number.isFinite(garch.volatility)
            ? garch.volatility
            : null;

    const volatilityForecast =
        Number.isFinite(garch.volatility_forecast)
            ? garch.volatility_forecast
            : null;

    if (
        volatilityZ === null ||
        volatility === null ||
        volatility <= 0 ||
        volatilityForecast === null ||
        volatilityForecast <= 0
    ) {
        return null;
    }

    // ================================================================================
    // 5. RÉGIMEN HMM
    // ================================================================================

    const regimeStrengthRaw = hmm.regime_strength;

    const regimeStrengthMap: Record<string, number> = {
        STRONG: 1.0,
        MODERATE: 0.55,
        WEAK: 0.20
    };

    const regimeStrength =
        regimeStrengthMap[regimeStrengthRaw];

    if (regimeStrength === undefined) return null;

    // ================================================================================
    // 6. HURST
    // ================================================================================

    const hurstVariance =
        Number.isFinite(hurst.hurst_variance)
            ? Math.max(0, hurst.hurst_variance)
            : null;

    if (hurstVariance === null) return null;

    // ================================================================================
    // 7. MONTE CARLO
    // ================================================================================

    const p10 =
        Number.isFinite(montecarlo.p10)
            ? montecarlo.p10
            : null;

    const p50 =
        Number.isFinite(montecarlo.p50)
            ? montecarlo.p50
            : null;

    const p90 =
        Number.isFinite(montecarlo.p90)
            ? montecarlo.p90
            : null;

    if (p10 === null || p50 === null || p90 === null) {
        return null;
    }

    /*
     * Validación de orden estadístico.
     */
    if (!(p10 <= p50 && p50 <= p90)) {
        return null;
    }

    // ================================================================================
    // 8. RIESGO GARCH
    // ================================================================================

    const garchRegimeRaw = garch.garch_regime;

    const riskLevelStr =
        garchRegimeRaw === 'EXTREME_VOLATILITY' ? 'EXTREME'
      : garchRegimeRaw === 'HIGH_VOLATILITY'    ? 'HIGH'
      : garchRegimeRaw === 'LOW_VOLATILITY'     ? 'LOW_VOLATILITY'
      : garchRegimeRaw === 'SQUEEZE'            ? 'SQUEEZE'
      : 'NORMAL';

    // ================================================================================
    // 9. ATRACCIÓN DE LIQUIDEZ
    // ================================================================================

    let pullAbove = 0;
    let pullBelow = 0;

    if (liquidityZones.length > 0) {

        liquidityZones.forEach((zone: any) => {

            if (!zone || typeof zone !== 'object') return;

            const safeDistance =
                Number.isFinite(zone.distance)
                    ? Math.max(0, zone.distance)
                    : null;

            const safeIntensity =
                Number.isFinite(zone.intensity)
                    ? Math.max(0, zone.intensity)
                    : null;

            if (safeDistance === null || safeIntensity === null) {
                return;
            }

            /*
             * Decay hiperbólico:
             *
             *       intensity
             * -------------------
             *       1 + distance²
             */
            const distFactor =
                1 + Math.pow(safeDistance, 2);

            const pullForce =
                safeIntensity / distFactor;

            if (
                zone.type === 'RESISTANCE' ||
                zone.side === 'UP'
            ) {
                pullAbove += pullForce;
            }

            if (
                zone.type === 'SUPPORT' ||
                zone.side === 'DOWN'
            ) {
                pullBelow += pullForce;
            }
        });

    } else {

        /*
         * FALLBACK: swings como proxy si no hay zonas explícitas.
         */
        pullAbove = swingHighs.length * 0.10;
        pullBelow = swingLows.length * 0.10;
    }

    const totalPull =
        pullAbove + pullBelow;

    // ================================================================================
    // 10. PRESIÓN DE LIQUIDEZ TÁCTICA
    // ================================================================================

    let liquidityPressure = 0;

    // A. DENSIDAD DE LIQUIDEZ
    if (totalPull > 0) {
        liquidityPressure +=
            Math.min(
                0.40,
                (totalPull / (totalPull + 2.0)) * 0.40
            );
    }

    // B. EXTREMO ESTADÍSTICO
    const absZ = Math.abs(zScore);

    if (absZ > 1.0) {
        const zContribution =
            ((absZ - 1.0) / 3.0) * 0.30;

        liquidityPressure +=
            Math.min(0.30, zContribution);
    }

    // C. ASIMETRÍA MONTE CARLO
    const upperSpread =
        Math.max(0, p90 - p50);

    const lowerSpread =
        Math.max(0, p50 - p10);

    const totalSpread =
        upperSpread + lowerSpread;

    if (totalSpread > 0) {
        const asymmetry =
            Math.abs(
                upperSpread - lowerSpread
            ) / totalSpread;

        liquidityPressure +=
            Math.min(
                0.20,
                asymmetry * 0.20
            );
    }

    // D. INESTABILIDAD DE MEMORIA
    if (hurstVariance > 0.02) {
        liquidityPressure +=
            Math.min(
                0.10,
                (hurstVariance - 0.02) * 2.0
            );
    }

    const tactical_liquidity_pressure =
        Math.max(
            0,
            Math.min(1, liquidityPressure)
        );

    // ================================================================================
    // 11. PROBABILIDAD DE SWEEP
    // ================================================================================

    let sweepProb = 0;

    // A. SWEEP SUPERIOR
    if (
        lastSwingHigh !== null &&
        lastSwingHigh > 0 &&
        p90 >= lastSwingHigh
    ) {
        const excessRatio =
            (p90 - lastSwingHigh) /
            lastSwingHigh;

        const proximityScore =
            Math.min(
                1,
                Math.max(
                    0,
                    excessRatio / 0.0025
                )
            );

        sweepProb +=
            0.25 * proximityScore;
    }

    // B. SWEEP INFERIOR
    if (
        lastSwingLow !== null &&
        lastSwingLow > 0 &&
        p10 <= lastSwingLow
    ) {
        const penetrationRatio =
            (lastSwingLow - p10) /
            lastSwingLow;

        const proximityScore =
            Math.min(
                1,
                Math.max(
                    0,
                    penetrationRatio / 0.0025
                )
            );

        sweepProb +=
            0.25 * proximityScore;
    }

    // ─────────────────────────────────────────────────────────────────────
    // C. COMPRESIÓN DE ENTROPÍA — [FIX C-TLQ-1] RECALIBRADO al rango real.
    //
    // ANTES:
    //   if (entropySafe < 0.35) {
    //       sweepProb += 0.20 * (1 - entropySafe / 0.35);
    //   }
    //   // entropySafe ∈ [0.90, 0.97] → condición `< 0.35` MUERTA.
    //
    // AHORA:
    //   Mapeo al rango real: baja entropía (0.90) = compresión = catalizador.
    //     entropySafe = 0.90 (máx orden)  → entropyCompression = 1.00 → aporta 0.20
    //     entropySafe = 0.935 (medio)     → entropyCompression = 0.50 → aporta 0.10
    //     entropySafe = 0.97 (máx caos)   → entropyCompression = 0.00 → aporta 0
    //
    // FUENTE: PermutationEntropyModelV1 v1.1.0.
    // ─────────────────────────────────────────────────────────────────────
    const entropyNormalized = Math.max(0, Math.min(1, (entropySafe - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN)));
    const entropyCompression = 1 - entropyNormalized;
    sweepProb += entropyCompression * 0.20;

    // D. EXPANSIÓN FUTURA DE VOLATILIDAD
    const volRatio =
        volatilityForecast / volatility;

    if (volRatio > 1.20) {
        sweepProb +=
            Math.min(
                0.20,
                (volRatio - 1.20) * 0.50
            );
    }

    // E. PENALIZACIÓN POR RÉGIMEN FUERTE
    if (regimeStrength > 0.80) {
        const regimePenalty =
            Math.min(
                0.10,
                (regimeStrength - 0.80) * 0.50
            );

        sweepProb -= regimePenalty;
    }

    const sweep_probability =
        Math.max(
            0,
            Math.min(1, sweepProb)
        );

    // ================================================================================
    // 12. ACTIVIDAD ESTIMADA DE LIQUIDEZ FOREX
    // ================================================================================

    let forexLiquidityActivityScore = 0;

    forexLiquidityActivityScore +=
        tactical_liquidity_pressure * 0.50;

    forexLiquidityActivityScore +=
        regimeStrength * 0.30;

    if (volatilityZ > 1.5) {
        forexLiquidityActivityScore +=
            Math.min(
                0.15,
                (volatilityZ - 1.5) * 0.10
            );
    }

    if (riskLevelStr === 'EXTREME') {
        forexLiquidityActivityScore += 0.15;
    } else if (riskLevelStr === 'HIGH') {
        forexLiquidityActivityScore += 0.08;
    }

    /*
     * No permitimos que volatilidad/régimen por sí solos
     * creen una clasificación EXTREMO con información de liquidez insuficiente cuando
     * prácticamente no existe campo de liquidez.
     */
    if (totalPull <= 0) {
        forexLiquidityActivityScore *= 0.75;
    }

    forexLiquidityActivityScore =
        Math.max(
            0,
            Math.min(1, forexLiquidityActivityScore)
        );

    // ================================================================================
    // 13. CLASIFICACIÓN
    // ================================================================================

    let forex_liquidity_activity_level:
        'BAJO' |
        'MEDIO' |
        'ALTO' |
        'EXTREMO';

    if (forexLiquidityActivityScore >= 0.75) {
        forex_liquidity_activity_level = 'EXTREMO';
    } else if (forexLiquidityActivityScore >= 0.50) {
        forex_liquidity_activity_level = 'ALTO';
    } else if (forexLiquidityActivityScore >= 0.25) {
        forex_liquidity_activity_level = 'MEDIO';
    } else {
        forex_liquidity_activity_level = 'BAJO';
    }

    // ================================================================================
    // 14. OUTPUT CONTRACT — INMUTABLE
    // ================================================================================

    return {
        tactical_liquidity_pressure:
            Number(
                tactical_liquidity_pressure.toFixed(4)
            ),

        sweep_probability:
            Number(
                sweep_probability.toFixed(4)
            ),

        forex_liquidity_activity_level
    };
}