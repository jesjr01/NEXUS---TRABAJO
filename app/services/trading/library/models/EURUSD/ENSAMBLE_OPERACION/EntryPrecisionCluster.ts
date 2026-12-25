/**
 * CLÚSTER: ENTRY_PRECISION_CLUSTER
 * MERCADO: EUR/USD
 * CAPA: ENSAMBLE_OPERACION (M5 / M15)
 * DESCRIPCIÓN: Micro-precisión para el gatillo de entrada. Evalúa la calidad
 * de un posible breakout o reversal basándose en la posición del precio dentro
 * de las bandas de Bollinger, el Orderflow agresivo y el ruido estocástico.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * FUNCIÓN OPERATIVA, ALCANCE Y ADVERTENCIA MATEMÁTICA (CAPA 4)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ES:
 *   Evaluador microestructural de calidad y timing del gatillo de entrada.
 *   Evalúa si las condiciones microestructurales son favorables para ejecutar
 *   una entrada cuyo contexto ya fue definido por capas superiores.
 *
 * QUÉ ANALIZA (6 motores):
 *   - Bollinger %B y ancho (math_basic_bollinger_v1): posición en bandas y
 *     expansión respecto al mínimo de las últimas 12 barras (BarScopedMemory).
 *   - Orderflow (math_orderflow_imbalance): acumulación, distribución, agotamiento.
 *   - Entropía (permutation_entropy_v1): orden o complejidad del movimiento.
 *   - GARCH (math_garch_volatility): magnitud (volatility_z) y régimen.
 *   - ARIMA / ZScore (math_arima_statistical, math_basic_zscore_v1):
 *     incertidumbre estadística (error_std), PEI y desviación (stat_distance).
 *
 * QUÉ NO HACE (NO ES GATILLO AUTÓNOMO NI DETECTOR DE TENDENCIA):
 *   ❌ NO identifica tendencia alcista/bajista ni estructura tendencial.
 *   ❌ NO genera dirección operativa (LONG / SHORT) ni precio de entrada.
 *   ❌ NO confirma por sí solo un pullback ni autoriza una operación.
 *
 * USO EN ENTRADAS DE TENDENCIA:
 *   La tendencia y estructura establecen la dirección y validan el setup.
 *   Este clúster aporta evidencia de `breakout_quality` (ruptura/continuación)
 *   y `execution_timing_score` (riesgo temporal, volatilidad, warm-up).
 *
 * ⚠️ ADVERTENCIA MATEMÁTICA CRÍTICA (`bestSetup = Math.max(...)`):
 *   `entry_quality_score = Math.sqrt(Math.max(breakout_quality, reversal_quality) * execution_timing_score)`
 *   Un `entry_quality_score` alto NO garantiza buena ruptura tendencial: puede
 *   deberse a `reversal_quality` alto con `breakout_quality` bajo (ej. 0.25 vs
 *   0.85 con timing 0.90 → entry_quality_score = 0.8746).
 *   REGLA PARA CONSUMIDORES (C5/C6): Leer `breakout_quality` y `reversal_quality`
 *   por separado según el tipo de setup; nunca usar `entry_quality_score`
 *   aislado como confirmación de continuación tendencial.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [BLOQUE 3 EXTENDIDO — 2026-10-15] REPARACIÓN DE BUGS C5 + C6 + D3c
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CAMBIOS APLICADOS (3 fixes):
 *
 *   [FIX C5] `entropySqueeze = (1 - entropy)²` RECALIBRADO al rango real.
 *
 *     ANTES:
 *       const entropySqueeze = Math.pow(1 - entropy, 2);
 *       brkScore += entropySqueeze * 0.20;
 *       // entropy ∈ [0.90, 0.97] → (1 - entropy)² ∈ [0.0009, 0.01]
 *       // Componente 0.20 MUERTA. Aporta ~0.001 al breakout_quality.
 *
 *     AHORA:
 *       const ENTROPY_MIN = 0.90; const ENTROPY_MAX = 0.97;
 *       const entropyNormalized = clamp01((entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN));
 *       const entropySqueeze = Math.pow(1 - entropyNormalized, 2);
 *       brkScore += entropySqueeze * 0.20;
 *       // entropy = 0.90 (máx orden) → entropySqueeze = 1.00 → aporta 0.20
 *       // entropy = 0.935 (medio) → entropySqueeze = 0.25 → aporta 0.05
 *       // entropy = 0.97 (máx caos) → entropySqueeze = 0.00 → aporta 0
 *
 *     FUENTE: PermutationEntropyModelV1 v1.1.0. Coherente con ProbabilityCluster
 *     y MarketQualityCluster (mismo mapeo [0.90, 0.97]).
 *
 *   [FIX C6] `entropy × 0.15` RECALIBRADO al rango real (componente D de
 *     reversal_quality).
 *
 *     ANTES:
 *       revScore += Math.min(1, entropy) * 0.15;
 *       // entropy × 0.15 ∈ [0.135, 0.1455] → ~0.14 constante.
 *       // No discrimina. Componente D muerta.
 *
 *     AHORA:
 *       const entropyChaos = clamp01((entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN));
 *       revScore += entropyChaos * 0.15;
 *       // entropy = 0.90 (orden) → entropyChaos = 0 → aporta 0
 *       // entropy = 0.935 (medio) → entropyChaos = 0.5 → aporta 0.075
 *       // entropy = 0.97 (caos) → entropyChaos = 1.0 → aporta 0.15
 *
 *     FUENTE: MQL5 (2026). Bandt & Pompe (2002).
 *
 *   [FIX D3c] `riskLevel` (magnitud |volZ|) SUSTITUIDO por `garchRegime`.
 *
 *     ANTES:
 *       const riskLevel = Number(garch_metadata.risk_level);
 *       if (riskLevel > 3.0) timing *= 0.5;       // |volZ| > 3
 *       else if (riskLevel > 2.0) timing *= 0.7;  // |volZ| > 2
 *       // |volZ| mezcla SQUEEZE (volZ < -2) con EXTREME_VOLATILITY (volZ > +2).
 *       // En SQUEEZE, el timing se penaliza falsamente a 0.5× cuando
 *       // debería ser óptimo para preparar entrada.
 *
 *     AHORA:
 *       const garchRegime = String(garch_metadata.garch_regime ?? 'NORMAL');
 *       if (garchRegime === 'EXTREME_VOLATILITY') timing *= 0.5;
 *       else if (garchRegime === 'HIGH_VOLATILITY') timing *= 0.7;
 *       // Solo penaliza en regímenes de volatilidad REAL alta.
 *
 *     FUENTE: GARCHModel v2.1.0 (5 estados). JPMorgan vía Eurex.
 *
 * REPARACIÓN PREVIA 2026-10-11 (PRESERVADA):
 *   - `bandRelativePos` migrado de `middle_band` (siempre 0.5) a `percent_b`.
 *
 * CONTRATO DE SALIDA — PRESERVADO (4 campos):
 *   ✅ entry_quality_score    — [0, 1]
 *   ✅ breakout_quality       — [0, 1]
 *   ✅ reversal_quality       — [0, 1]
 *   ✅ execution_timing_score — [0, 1]
 *
 * CONSUMIDORES:
 *   - ExecutionOrchestrator (3 campos)
 *   - DirectionOrchestrator (1 campo: reversal_quality)
 *   - StructureOrchestrator (2 campos: breakout_quality, reversal_quality)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CONTEXTO INSTITUCIONAL — Precisión de Entrada, Breakout y Reversión
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Fuentes consultadas:
 *   - Larry Connors: "%b strategy: entrada larga cuando %b < 0.2, salida > 0.8."
 *   - Perry Kaufman: "ER > 0.5 como filtro anti-whipsaw para breakouts."
 *   - TradingView (Volume Confirmation): "Breakout sin volumen = trampa."
 *   - MQL5 (Shannon Entropy): "Alta entropía → reducir exposición."
 *   - FTMO: "ATR-based stop 1.5-2.0× ATR como timing dinámico."
 *   - Bandt & Pompe (2002): "Permutation entropy en FX majors vive cerca
 *     del techo. Umbrales fijos son código muerto."
 *   - JPMorgan vía Eurex: "VIX regime thresholds (VIX > 30 = crisis)."
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ============================================================================
// [FIX C5 + C6] RANGO REAL DE ENTROPÍA EN EUR/USD M5
//   Coherente con ProbabilityCluster y MarketQualityCluster.
//   Fuente: PermutationEntropyModelV1 v1.1.0. MQL5 (2026).
// ============================================================================
const ENTROPY_MIN = 0.90;
const ENTROPY_MAX = 0.97;

// ─── MEMORIA RAM AISLADA POR CONTEXTO ───────────────────────────────────────
// V4: BarScopedMemory reemplaza la variable global `operationalMemory`.
// Aísla por symbol:timeframe, deduplica barras, permite reset de sesión.
import { BarScopedContext, BarScopedMemoryStore, validateBarContext } from '../../../../core/BarScopedMemory';

const MEMORY_SIZE = 12;
const memoryStore = new BarScopedMemoryStore<{ bandWidths: number[] }>(
    () => ({ bandWidths: [] }),
);

export function calculateEntryPrecisionCluster(
    predictions: Record<string, any>,
    ctx: BarScopedContext,
): Record<string, any> | null {
    // ================================================================================
    // 1. EXTRACCIÓN ESTRICTA DE METADATOS - SOLO VARIABLES OPERACIONALES (M5/M15)
    // ================================================================================

    // CIRCUIT BREAKER NIVEL 0: Guarda del parámetro raíz + contexto válido
    if (!predictions || !validateBarContext(ctx)) return null;

    const memAccess = memoryStore.access(ctx);
    if (!memAccess) return null;
    const { value: mem, isNewBar, barTs } = memAccess;

    const bollinger_metadata  = predictions['math_basic_bollinger_v1']?.metadata;
    const orderflow_metadata  = predictions['math_orderflow_imbalance']?.metadata;
    const complexity_metadata = predictions['permutation_entropy_v1']?.metadata;
    const garch_metadata      = predictions['math_garch_volatility']?.metadata;
    const arima_metadata      = predictions['math_arima_statistical']?.metadata;
    const zscore_metadata     = predictions['math_basic_zscore_v1']?.metadata;

    // CIRCUIT BREAKER NIVEL 1: Abortar si falta CUALQUIER motor crítico
    if (!bollinger_metadata || !orderflow_metadata || !complexity_metadata ||
        !garch_metadata  || !arima_metadata     || !zscore_metadata) {
        return null;
    }

    // ── Bandas y Precio Filtrado (Bollinger - EXCLUSIVO OPERACIONAL) ──
    const filteredPrice = Number(bollinger_metadata.middle_band);
    const upperBand     = Number(bollinger_metadata.upper_band);
    const lowerBand     = Number(bollinger_metadata.lower_band);
    const bandWidth     = Number(bollinger_metadata.band_width);
    // [REPARACIÓN 2026-10-11] Lectura de percent_b del motor Bollinger.
    // El motor v1.1.0 CLAMPEA percent_b a [0, 1].
    const percentB      = Number(bollinger_metadata.percent_b);

    // CIRCUIT BREAKER NIVEL 2: Variables críticas de Bollinger deben ser finitas y positivas
    if (!Number.isFinite(filteredPrice) || filteredPrice <= 0 ||
        !Number.isFinite(bandWidth)     || bandWidth <= 0) {
        return null;
    }

    // ── Orderflow Institucional ──
    const accumFlag   = orderflow_metadata.accumulation_flag === true;
    const distFlag    = orderflow_metadata.distribution_flag === true;
    const exhaustFlag = orderflow_metadata.exhaustion_flag   === true;

    // ── Complejidad y Extremos ──
    const entropy      = Number(complexity_metadata.entropy);
    const rawPei       = Number(zscore_metadata.pei);
    const pei          = Number.isFinite(rawPei) ? rawPei : 0;
    const rawStatDist  = Number(zscore_metadata.stat_distance);
    const statDistance = Number.isFinite(rawStatDist) ? rawStatDist : 0;

    // CIRCUIT BREAKER NIVEL 3: Entropía debe ser finita
    if (!Number.isFinite(entropy)) return null;

    // ── Riesgo y Volatilidad ──
    const rawVolZ      = Number(garch_metadata.volatility_z);
    const volZ         = Number.isFinite(rawVolZ) ? rawVolZ : 0;
    const volForecast  = Number(garch_metadata.volatility_forecast);
    const volCurrent   = Number(garch_metadata.volatility);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX D3c] `riskLevel` (magnitud |volZ|) SUSTITUIDO por `garchRegime`.
    //
    // ANTES:
    //   const riskLevel = Number(garch_metadata.risk_level);   // = |volZ|
    //   if (riskLevel > 3.0) timing *= 0.5;
    //   else if (riskLevel > 2.0) timing *= 0.7;
    //   // |volZ| mezcla SQUEEZE (volZ < -2) con EXTREME (volZ > +2).
    //
    // AHORA:
    //   Usa `garch_regime` (5 estados discriminados del motor GARCH v2.1.0).
    //   Solo penaliza en EXTREME_VOLATILITY o HIGH_VOLATILITY real.
    //
    // FUENTE: GARCHModel v2.1.0.
    // ─────────────────────────────────────────────────────────────────────
    const garchRegime = String(garch_metadata.garch_regime ?? 'NORMAL');

    // ── Incertidumbre (EXCLUSIVO OPERACIONAL) ──
    const rawErrorStd  = Number(arima_metadata.error_std);
    const errorStd     = Number.isFinite(rawErrorStd) ? Math.max(0, rawErrorStd) : 0; // suelo en 0 (F8)

    // --------------------------------------------------------------------------------
    // 2. ACTUALIZACIÓN DE MICRO-MEMORIA Y CÁLCULO DE VELOCIDAD/COMPRESIÓN (V3)
    // --------------------------------------------------------------------------------
    if (isNewBar && bandWidth > 0 && filteredPrice > 0) {
        mem.bandWidths.push(bandWidth);

        if (mem.bandWidths.length > MEMORY_SIZE) mem.bandWidths.shift();
    }

    // Calcular expansión real (Delta Adaptativo) usando el mínimo histórico de la memoria
    let bwExpansionRate = 0;
    if (mem.bandWidths.length >= 2) {
        const currentBw = mem.bandWidths[mem.bandWidths.length - 1];
        const minBw = Math.min(...mem.bandWidths);
        bwExpansionRate = minBw > 0 ? (currentBw - minBw) / minBw : 0;
    }

    // --------------------------------------------------------------------------------
    // 3. CÁLCULO DE POSICIÓN MICROESTRUCTURAL (Edge Proximity)
    // --------------------------------------------------------------------------------
    // [REPARACIÓN 2026-10-11] Lectura directa del %B del motor Bollinger.
    // El motor v1.1.0 ya clampea a [0, 1].
    let bandRelativePos = 0.5;
    if (Number.isFinite(percentB)) {
        bandRelativePos = Math.max(0, Math.min(1, percentB));
    }

    // Proximidad a los bordes (0 = centro, 1 = tocando/rompiendo bordes)
    const edgeProximity = Math.max(0, Math.min(1, Math.abs(bandRelativePos - 0.5) * 2));

    // --------------------------------------------------------------------------------
    // 4. CÁLCULO DE REVERSAL QUALITY (Calidad de Reversión)
    // --------------------------------------------------------------------------------
    let revScore = 0;
    // A. Extremo estadístico (PEI)
    revScore += Math.min(1, pei) * 0.30;
    // B. Proximidad al borde de la banda de Bollinger
    revScore += edgeProximity * 0.25;
    // C. Agotamiento institucional masivo
    if (exhaustFlag) revScore += 0.30;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX C6] Componente D de reversal_quality RECALIBRADO.
    //
    // ANTES:
    //   revScore += Math.min(1, entropy) * 0.15;
    //   // entropy ∈ [0.90, 0.97] → componente ~0.14 constante.
    //
    // AHORA:
    //   Mapeo al rango real: alta entropía (caos) favorece reversión.
    //     entropy = 0.90 (orden) → aporta 0
    //     entropy = 0.97 (caos)  → aporta 0.15
    //
    // FUENTE: MQL5 (2026). Bandt & Pompe (2002).
    // ─────────────────────────────────────────────────────────────────────
    const entropyChaos = Math.max(0, Math.min(1, (entropy - ENTROPY_MIN) / (ENTROPY_MAX - ENTROPY_MIN)));
    revScore += entropyChaos * 0.15;

    // Filtro de Tolerancia Institucional (Front-Running Absorbido):
    if (edgeProximity < 0.6) {
        if (accumFlag || distFlag || exhaustFlag) {
            revScore *= 0.6; // Suavizado: Permite reversals tempranos institucionales
        } else {
            revScore *= 0.1; // Castigo duro: No hay borde ni fuerza institucional
        }
    }

    const reversal_quality = Math.max(0, Math.min(1, revScore));

    // --------------------------------------------------------------------------------
    // 5. CÁLCULO DE BREAKOUT QUALITY (Calidad de Ruptura)
    // --------------------------------------------------------------------------------
    let brkScore = 0;
    // A. Compresión Física Dinámica (V3). Expansión porcentual auto-adaptativa.
    const expansionScore = Math.max(0, Math.min(1, bwExpansionRate * 5));
    brkScore += expansionScore * 0.30;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX C5] Componente B de breakout_quality RECALIBRADO.
    //
    // ANTES:
    //   const entropySqueeze = Math.pow(1 - entropy, 2);
    //   brkScore += entropySqueeze * 0.20;
    //   // (1 - 0.935)² ≈ 0.004 → componente 0.20 MUERTA.
    //
    // AHORA:
    //   Mapeo al rango real: alto orden (baja entropía) = squeeze premia.
    //     entropy = 0.90 (máx orden) → entropySqueeze = 1.00 → aporta 0.20
    //     entropy = 0.935 (medio)    → entropySqueeze = 0.25 → aporta 0.05
    //     entropy = 0.97 (máx caos)  → entropySqueeze = 0.00 → aporta 0
    //
    // FUENTE: PermutationEntropyModelV1 v1.1.0.
    // ─────────────────────────────────────────────────────────────────────
    const entropySqueeze = Math.pow(1 - entropyChaos, 2);
    brkScore += entropySqueeze * 0.20;

    // C. Explosión de volatilidad Z
    const volSpike = Math.max(0, Math.min(1, volZ / 3.0));
    brkScore += volSpike * 0.20;

    // D. Confirmación Institucional pegada al borde de expansión
    if (bandRelativePos > 0.8 && accumFlag) brkScore += 0.30;
    else if (bandRelativePos < 0.2 && distFlag) brkScore += 0.30;

    const breakout_quality = Math.max(0, Math.min(1, brkScore));

    // --------------------------------------------------------------------------------
    // 6. CÁLCULO DE TIMING DE EJECUCIÓN (execution_timing_score)
    // --------------------------------------------------------------------------------
    let timing = 1.0;

    // Penalización Cuántica 1: Incertidumbre del modelo (error_std)
    // [FIX 5] errorStd × 500 (escala real ARIMA ~0.0002-0.001 → penalty 0.5 en 0.001)
    const errorPenalty = Math.min(1, errorStd * 500);
    timing -= errorPenalty * 0.35;

    // Penalización Cuántica 2: Forecast de Volatilidad
    if (volForecast > 0 && volCurrent > 0) {
        const volRatio = volForecast / volCurrent;
        if (volRatio > 1.2) timing *= 0.8;
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX D3c] Penalización Física: usa `garchRegime` en lugar de `riskLevel`.
    //
    // ANTES:
    //   if (riskLevel > 3.0) timing *= 0.5;
    //   else if (riskLevel > 2.0) timing *= 0.7;
    //   // |volZ| penalizaba SQUEEZE falsamente.
    //
    // AHORA:
    //   Solo penaliza en regímenes de volatilidad REAL alta.
    //   SQUEEZE (preparación de ruptura) ya no penaliza el timing.
    //
    // FUENTE: GARCHModel v2.1.0. JPMorgan vía Eurex.
    // ─────────────────────────────────────────────────────────────────────
    if (garchRegime === 'EXTREME_VOLATILITY') timing *= 0.5;
    else if (garchRegime === 'HIGH_VOLATILITY') timing *= 0.7;

    // Penalización de Arquitectura: Escudo de Warm-Up (Arranque en frío de RAM)
    if (mem.bandWidths.length < MEMORY_SIZE) {
        timing *= 0.5;
    }

    // Premio: Desviación direccional clara (aplicado solo cuando hay datos reales)
    if (Number.isFinite(statDistance) && Math.abs(statDistance) > 0.1) {
        const statClearance = Math.min(1, Math.abs(statDistance) / 2.0);
        timing += statClearance * 0.15;
    }

    const execution_timing_score = Math.max(0, Math.min(1, timing));

    // --------------------------------------------------------------------------------
    // 7. CÁLCULO GLOBAL DE ENTRADA (entry_quality_score)
    // --------------------------------------------------------------------------------
    // Fusión Geométrica: Preserva el peso de un setup excelente frente a un timing de alto riesgo.
    const bestSetup = Math.max(breakout_quality, reversal_quality);
    const rawScore  = bestSetup * execution_timing_score;
    const entry_quality_score = Number.isNaN(rawScore) || rawScore < 0 ? 0 : Math.sqrt(rawScore);

    // ================================================================================
    // RETORNO INMUTABLE HACIA CAPA 5 (OUTPUTS ESTRICTOS)
    // ================================================================================
    if (isNewBar) memoryStore.commit(ctx, barTs);

    return {
        entry_quality_score:    Number(entry_quality_score.toFixed(4)),
        breakout_quality:       Number(breakout_quality.toFixed(4)),
        reversal_quality:       Number(reversal_quality.toFixed(4)),
        execution_timing_score: Number(execution_timing_score.toFixed(4))
    };
}