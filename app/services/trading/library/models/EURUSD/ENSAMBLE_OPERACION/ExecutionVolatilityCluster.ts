/**
 * CLÚSTER: EXECUTION_VOLATILITY_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION (M5 / M15)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [REPARACIÓN 2026-11-27] AUDITORÍA FORENSE — Bugs G, H, I, A, J
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * BUG G — GUARD DE METADATA EN 4 MOTORES CRÍTICOS
 *   ANTES: validaba solo que la predicción exista, no `.metadata`.
 *          Si metadata era undefined → TypeError crash del pipeline.
 *   AHORA: optional chaining en `.metadata` de GARCH, Entropy, Bollinger,
 *          Hurst y HMM. Aborta con null limpio si falta.
 *
 * BUG H — NORMALIZACIÓN DE STRINGS DE RÉGIMEN
 *   ANTES: comparaciones `=== 'EXTREME_VOLATILITY'` fallaban silenciosamente
 *          si el motor productor cambiaba capitalización o añadía espacios.
 *          La penalización se omitía sin warning.
 *   AHORA: normalización `toUpperCase().trim()` antes de comparar. String
 *          vacío tras normalizar → abort con null.
 *
 * BUG I — FORZADO DESTRUCTIVO DE NOISE EN EXTREME_VOLATILITY
 *   ANTES: noise se forzaba a 0.85, anulando entropy/hurst/errorStd previos.
 *          Combinado con penalty de calidad (×0.5) y de régimen HMM (×0.65),
 *          la calidad efectiva caía a 9% del RAW. Cluster funcionalmente mudo.
 *   AHORA: piso 0.60. Calidad efectiva al 20.8% del RAW. Conserva la señal
 *          sin volverse temerario.
 *
 * BUG A — CLARIFICACIÓN DE SEMÁNTICA DE PENALTY (sin cambio funcional)
 *   La penalización de régimen se aplica UNA vez por campo. Antes era
 *   implícito y daba lugar a confusión sobre "doble penalización". Ahora
 *   se nombra `quality_penalized` para que el cálculo sea auto-documentado.
 *
 * BUG J — VALIDACIÓN DE SIGNO EN error_std
 *   ANTES: solo se validaba `isValidNum(error_std)`, permitiendo valores
 *          negativos que restaban ruido en lugar de sumarlo.
 *   AHORA: guard `error_std < 0 → abort`. Una desviación estándar negativa
 *          es matemáticamente imposible. NO se aplica Math.abs() (violaría
 *          INV-1..INV-7 de SISTEMA.md Parte 2.5.4).
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [REPARACIÓN P2 — 2026-10-19] DESACOPLAMIENTO DE ORDER FLOW Y GARCH
 * ═══════════════════════════════════════════════════════════════════════════
 * explosion_probability: Order Flow reactivo como gatillo de ignición.
 * GARCH actúa como filtro de seguridad, no como requisito de activación.
 *
 * [REPARACIÓN B1-02 — 2026-10-19] REGIME-AWARE QUALITY
 * execution_volatility_quality no cae a 0 en régimen MEAN_REVERT
 * (Hurst < 0.40 + compresión).
 *
 * [REPARACIÓN FORENSE 2026-11-11 — ELIMINACIÓN DE METADATA FABRICADA]
 * F1-F16: 15 fabricaciones eliminadas (metadata || {}, ?? 'NORMAL', ?? 0,
 * ?? 'SIDEWAYS', Number.isFinite(x) ? x : valor, etc.).
 * Fuentes: LumiBot, MiFID II, SISTEMA.md Parte 2.5.4.
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * NOTAS DOCUMENTALES DE COMPORTAMIENTO MATEMÁTICO
 *
 * 1. PERCENTIL DE ENTROPÍA:
 *    getEntropyPercentile utiliza una selección discreta mediante
 *    floor(n * percentile), sin interpolación entre observaciones.
 *    Con 20 muestras y percentile = 0.20, selecciona el quinto
 *    valor ordenado (índice 4).
 *
 * 2. AUTOINCLUSIÓN DE LA ENTROPÍA ACTUAL:
 *    En una vela nueva (isNewBar), la entropía actual se incorpora
 *    al buffer antes de calcular entropyP20. Por tanto, esa observación
 *    también forma parte de la distribución de referencia utilizada
 *    para evaluarla.
 *
 * 3. UMBRALES HURST:
 *    La calidad utiliza tres ramas:
 *      - Hurst > 0.55: evaluación de calidad orientada a tendencia.
 *      - Hurst < 0.45: evaluación de calidad orientada a reversión.
 *      - Hurst entre 0.45 y 0.55, ambos incluidos:
 *        evaluación intermedia.
 *    El cambio entre ramas puede producir discontinuidades en la
 *    puntuación cuando Hurst cruza los umbrales, dependiendo de los
 *    valores de las métricas utilizadas.
 *
 * Estas notas documentan el comportamiento de las fórmulas actuales.
 * No representan errores matemáticos confirmados ni implican cambios
 * en cálculos, umbrales, contratos o comportamiento del clúster.
 */

// ============================================================================
// MEMORIA RAM AISLADA POR CONTEXTO (BarScopedMemory)
// ============================================================================
import { BarScopedContext, BarScopedMemoryStore, validateBarContext } from '../../../../core/BarScopedMemory';

const ENTROPY_BUFFER_SIZE = 100;
const ENTROPY_WARMUP_MIN = 20;

// [REPARACIÓN 2026-11-29] Rango real de entropía EUR/USD M5 (PermutationEntropyModelV1).
// Subido a nivel de módulo para usarlo también en execution_noise_level.
const ENTROPY_MIN = 0.90;
const ENTROPY_MAX = 0.97;

function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

const memoryStore = new BarScopedMemoryStore<{ entropyBuffer: number[] }>(
    () => ({ entropyBuffer: [] }),
);

function getEntropyPercentile(buffer: number[], percentile: number): number | null {
    if (buffer.length < ENTROPY_WARMUP_MIN) return null;
    const sorted = [...buffer].sort((a, b) => a - b);
    const index = Math.min(
        sorted.length - 1,
        Math.floor(sorted.length * percentile)
    );
    return sorted[index];
}

// ═══════════════════════════════════════════════════════════════════════════
// Helpers de validación. Sin fabricación.
// ═══════════════════════════════════════════════════════════════════════════
function isValidNum(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}

function isValidStr(v: unknown): v is string {
    return typeof v === 'string';
}

// [REPARACIÓN 2026-11-27 BUG H] Normalización defensiva de strings de régimen.
// Protege contra 'Extreme_Volatility', ' extreme_volatility ', etc.
// Si el valor no es string o queda vacío tras normalizar, el caller debe abortar.
function normalizeRegimeString(v: unknown): string {
    return typeof v === 'string' ? v.toUpperCase().trim() : '';
}


export function calculateExecutionVolatilityCluster(
    predictions: Record<string, any>,
    ctx: BarScopedContext,
): Record<string, any> | null {
    // ================================================================================
    // 1. EXTRACCIÓN ESTRICTA Y SEGURA DE METADATOS
    // ================================================================================
    if (!predictions || !validateBarContext(ctx)) return null;

    const memAccess = memoryStore.access(ctx);
    if (!memAccess) return null;
    const { value: mem, isNewBar, barTs } = memAccess;

    // ═══════════════════════════════════════════════════════════════════════
    // [REPARACIÓN 2026-11-27 BUG G] Guard de `.metadata` en 4 motores críticos.
    // ANTES: solo validaba que la predicción exista. Si metadata era undefined,
    //        `garch.volatility_z` lanzaba TypeError y crasheaba el pipeline.
    // AHORA: optional chaining en `.metadata`. Aborta con null limpio si falta.
    // ═══════════════════════════════════════════════════════════════════════
    const garchPred = predictions['math_garch_volatility'];
    const complexityPred = predictions['permutation_entropy_v1'];
    const bollingerPred = predictions['math_basic_bollinger_v1'];
    const hurstPred = predictions['math_hurst_memory'];

    if (!garchPred?.metadata ||
        !complexityPred?.metadata ||
        !bollingerPred?.metadata ||
        !hurstPred?.metadata) {
        console.warn("[CIRCUIT BREAKER] ExecutionVolatilityCluster: Motores críticos caídos (metadata ausente). Abortando.");
        return null;
    }

    const garch = garchPred.metadata;
    const complexity = complexityPred.metadata;
    const bollinger = bollingerPred.metadata;
    const hurstModel = hurstPred.metadata;

    // ═══════════════════════════════════════════════════════════════════════
    // [F1-F4 REPARADO 2026-11-11] Sin `metadata || {}`. Si falta metadata, abortar.
    // ═══════════════════════════════════════════════════════════════════════
    const arima = predictions['math_arima_statistical']?.metadata;
    const orderflow = predictions['math_orderflow_imbalance']?.metadata;
    const hmm = predictions['math_hmm_regime_v2']?.metadata;
    const orderflowReactive = predictions['math_basic_orderflow_v1']?.metadata;

    if (!arima || !orderflow || !hmm || !orderflowReactive) {
        console.warn("[ExecutionVolatilityCluster] ❌ Metadata de motor secundario ausente. Abortando.");
        return null;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // [REPARACIÓN 2026-11-27 BUG H] Normalización de strings antes de comparar.
    // [F5-F6 REPARADO 2026-11-11] Sin `?? 'NORMAL'` ni `?? 'STABLE'`.
    // ═══════════════════════════════════════════════════════════════════════
    const garchRegime = normalizeRegimeString(garch.garch_regime);
    const garchPhase = normalizeRegimeString(garch.phase);
    const bollingerRegime = normalizeRegimeString(bollinger.regime_state);
    const hmmRegime = normalizeRegimeString(hmm.hmm_regime);

    if (!isValidNum(garch.volatility_z) ||
        garchRegime === '' ||
        garchPhase === '' ||
        !isValidNum(complexity.entropy) ||
        !isValidNum(hurstModel.hurst) ||
        bollingerRegime === '' ||
        !isValidNum(bollinger.percent_b) ||
        hmmRegime === '') {
        console.warn("[ExecutionVolatilityCluster] ❌ Campos críticos de GARCH/Entropy/Hurst/Bollinger/HMM inválidos. Abortando.");
        return null;
    }

    const volZ = garch.volatility_z;
    const entropy = complexity.entropy;
    const hurst = hurstModel.hurst;
    const bollingerPercentB = bollinger.percent_b;

    if (isNewBar && Number.isFinite(entropy)) {
        mem.entropyBuffer.push(entropy);
        if (mem.entropyBuffer.length > ENTROPY_BUFFER_SIZE) {
            mem.entropyBuffer.shift();
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // [F8-F12 REPARADO 2026-11-11] Sin `?? 0` ni `?? 'SIDEWAYS'`.
    // [REPARACIÓN 2026-11-27 BUG J] error_std debe ser finito Y >= 0.
    //   Una desviación estándar negativa es matemáticamente imposible por
    //   construcción (raíz cuadrada de suma de cuadrados >= 0). Si ARIMA
    //   emite ese valor, el motor está corrupto en origen.
    //   NO se aplica Math.abs(): enmascararía el inválido como medición
    //   aparentemente válida (viola INV-1..INV-7 de SISTEMA.md Parte 2.5.4).
    //   La respuesta correcta es abortar el cluster con null limpio.
    //   Fuente: MiFID II "Fail hard, deliberately."
    // ═══════════════════════════════════════════════════════════════════════
    if (!isValidNum(orderflowReactive.candle_pressure_index) ||
        !isValidNum(orderflowReactive.market_initiative_score) ||
        !isValidNum(arima.error_std) || arima.error_std < 0 ||
        !isValidNum(orderflow.imbalance)) {
        console.warn("[ExecutionVolatilityCluster] ❌ Campos de OrderFlow/ARIMA inválidos (error_std debe ser finito y >= 0). Abortando.");
        return null;
    }

    const pressure = orderflowReactive.candle_pressure_index;
    const initiative = orderflowReactive.market_initiative_score;
    const errorStd = arima.error_std;

    const statReactive = (bollingerPercentB - 0.5) * 2;
    const imbalance = orderflow.imbalance;

    // ================================================================================
    // 2. NIVEL DE RUIDO DE EJECUCIÓN (execution_noise_level)
    // ================================================================================
    let noise = 0;

    const antiTrendFactor = Math.max(0, 0.5 - hurst) * 2;

    // [REPARACIÓN 2026-11-29] Entropía normalizada al rango real [0.90, 0.97].
    // ANTES: noise += entropy * 0.4 → solo variaba 0.360–0.388 (componente muerto, piso fijo ~0.36).
    const entropyNormForNoise = clamp01((entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN));
    noise += (entropyNormForNoise * 0.4);
    noise += (antiTrendFactor * 0.4);

    const normalizedError = Math.min(1, errorStd * 1000);
    noise += (normalizedError * 0.2);

    // ═══════════════════════════════════════════════════════════════════════
    // [REPARACIÓN 2026-11-27 BUG I] Piso conservador en EXTREME_VOLATILITY.
    // ANTES: noise = Math.max(noise, 0.85) → anulaba entropy/hurst/errorStd
    //        calculados arriba. Calidad efectiva final: 9% del RAW.
    // AHORA: piso 0.60. Calidad efectiva final: 20.8% del RAW.
    //        Conserva la información previa, respeta el riesgo del régimen.
    // ═══════════════════════════════════════════════════════════════════════
    if (garchRegime === 'EXTREME_VOLATILITY' && noise < 0.60) {
        noise = 0.60;
    }

    const execution_noise_level = Math.max(0, Math.min(1, noise));

    // ================================================================================
    // 3. PROBABILIDAD DE EXPLOSIÓN (explosion_probability) — [P2]
    // ================================================================================
    let explosion = 0;

    const entropyP20 = getEntropyPercentile(mem.entropyBuffer, 0.20);

    const isSqueeze = bollingerRegime === 'SQUEEZE';
    if (isSqueeze && entropyP20 !== null && entropy < entropyP20) {
        explosion += 0.4;
        if (garchPhase === 'CONTRACTION') explosion += 0.15;
    }

    const absInitiative = Math.min(1, Math.abs(initiative));

    if (absInitiative > 0.5) {
        let flowExplosion = absInitiative * 0.5;

        if (entropy > 0.95) {
            flowExplosion *= 0.7;
        } else if (entropy < 0.90) {
            flowExplosion *= 1.2;
        }

        explosion += flowExplosion;
    }

    if (volZ > 1.0) {
        explosion += 0.4;
    } else if (Math.abs(imbalance) > 0.6 && absInitiative > 0.6) {
        explosion += 0.25;
    }

    if (garchRegime === 'EXTREME_VOLATILITY') {
        explosion *= 0.5;
    }

    const explosion_probability = Math.max(0, Math.min(1, explosion));

    // ================================================================================
    // 4. DETECCIÓN DE DIRECCIÓN DE EXPLOSIÓN (explosion_direction)
    // ================================================================================
    let explosion_direction: 'ALCISTA' | 'BAJISTA' | 'NEUTRAL' = 'NEUTRAL';

    if (explosion_probability > 0.3) {
        const vote_stat_up = statReactive > 0.3 ? 1 : 0;
        const vote_stat_down = statReactive < -0.3 ? 1 : 0;

        const vote_pressure_up = pressure > 0.1 ? 1 : 0;
        const vote_pressure_down = pressure < -0.1 ? 1 : 0;
        const vote_initiative_up = initiative > 0.1 ? 1 : 0;
        const vote_initiative_down = initiative < -0.1 ? 1 : 0;
        const vote_flow_up = imbalance > 0.2 ? 1 : 0;
        const vote_flow_down = imbalance < -0.2 ? 1 : 0;

        const upVotes = vote_stat_up + vote_pressure_up + vote_initiative_up + vote_flow_up;
        const downVotes = vote_stat_down + vote_pressure_down + vote_initiative_down + vote_flow_down;

        if (upVotes >= 3 && downVotes <= 1) {
            explosion_direction = 'ALCISTA';
        } else if (downVotes >= 3 && upVotes <= 1) {
            explosion_direction = 'BAJISTA';
        }
    }

    // ================================================================================
    // 5. CALIDAD DE LA VOLATILIDAD (execution_volatility_quality) — [B1-02]
    // ================================================================================
    let quality = 0;

    const hurstSafe = hurst;
    const volZSafe = volZ;
    const entropySafe = entropy;
    const imbalanceSafe = imbalance;

    const trendQuality = Math.max(0, Math.min(1, (hurstSafe - 0.40) / 0.35));
    const volActivity = Math.max(0, Math.min(1, volZSafe));

    const compressionQuality = volZSafe < 0
        ? Math.max(0, Math.min(1, -volZSafe / 2.0))
        : 0;

    const entropyNormalized = Math.max(0, Math.min(1, (entropySafe - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN)));
    const entropyQuality = 1 - entropyNormalized;

    const stretchQuality = Math.max(0, Math.min(1, Math.abs(imbalanceSafe)));

    const reversionQuality = (compressionQuality * 0.4) + (entropyQuality * 0.3) + (stretchQuality * 0.3);

    if (hurstSafe > 0.55) {
        quality = (trendQuality * 0.6) + (volActivity * 0.4);
    } else if (hurstSafe < 0.45) {
        quality = reversionQuality;
    } else {
        quality = Math.max(trendQuality, reversionQuality) * 0.7;
    }

    quality = quality * (1 - Math.pow(execution_noise_level, 2));

    if (garchRegime === 'EXTREME_VOLATILITY' || garchRegime === 'HIGH_VOLATILITY') {
        const absImbalance = Math.abs(imbalanceSafe);
        if (absImbalance < 0.5 && hurstSafe < 0.45) {
            quality *= 0.5;
        } else {
            quality *= 0.9;
        }
    }

    const execution_volatility_quality = Math.max(0, Math.min(1, quality));

    // ================================================================================
    // 6. MODO ANTI-REGIME SHIFT
    // ================================================================================
    let regime_shift_penalty = 1.0;
    if (hmmRegime === 'TRANSITION') {
        regime_shift_penalty = 0.65;
    }

    // ================================================================================
    // 7. ÍNDICE DE CONFIANZA DE EJECUCIÓN (execution_confidence_index)
    // ═══════════════════════════════════════════════════════════════════════
    // [REPARACIÓN 2026-11-27 BUG A] Semántica explícita. Cada campo recibe el
    // penalty UNA vez desde el valor RAW:
    //   - quality_penalized = raw * penalty (campo final)
    //   - confidence = quality_penalized*0.5 + explosion*0.3*penalty + clean*0.2*penalty
    // Matemáticamente idéntico al código anterior, ahora auto-documentado.
    // ═══════════════════════════════════════════════════════════════════════
    const quality_penalized = execution_volatility_quality * regime_shift_penalty;

    const execution_confidence_index = Number((
        (quality_penalized * 0.5) +
        (explosion_probability * 0.3 * regime_shift_penalty) +
        ((1 - execution_noise_level) * 0.2 * regime_shift_penalty)
    ).toFixed(4));

    // ================================================================================
    // RETORNO INMUTABLE HACIA CAPA 5 (OUTPUTS ESTRICTOS)
    // ================================================================================
    if (isNewBar) memoryStore.commit(ctx, barTs);

    return {
        execution_noise_level: Number(execution_noise_level.toFixed(4)),
        execution_volatility_quality: Number(quality_penalized.toFixed(4)),
        explosion_probability: Number(explosion_probability.toFixed(4)),
        explosion_direction: explosion_direction,
        execution_confidence_index: execution_confidence_index
    };
}