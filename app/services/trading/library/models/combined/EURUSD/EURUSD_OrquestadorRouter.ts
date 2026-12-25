// ============================================================================
// EURUSD_OrquestadorRouter.ts
// SUB-ROUTER EUR/USD — CAPA 5 (SCALPING M5)
// ============================================================================
// RESPONSABILIDAD ÚNICA:
//   Recibir los outputs de Clústeres (Capa 4) y el Café de Contexto (Capa 1)
//   y distribuirlos como metadata exacta hacia los 4 Orquestadores oficiales:
//     • MÓDULO 1: StructureOrchestrator (Geometría, cotas, paredes y liquidez)
//     • MÓDULO 2: ExecutionOrchestrator (Cinética, flujo, masa ATR y gatillo)
//     • MÓDULO 3: TrendOrchestrator     (Ciclo, fase, agotamiento y toxicidad)
//     • MÓDULO 4: DirectionOrchestrator (Vector direccional y consenso HTF)
//
// PROHIBICIONES ABSOLUTAS:
//   ✗ No altera la metadata de los clústeres.
//   ✗ No toma decisiones de trading (Capa 6 es soberana).
//   ✗ No inventa datos faltantes (Fail-Closed estricto).
// ============================================================================
// ============================================================================
// ⚠️ NOTA ARQUITECTÓNICA — ESTE ROUTER NO TOCA METADATA -- SI INVENTA REPORTAR
// Este router es un ACELERADOR DE RUTAS. No es nadie para inventar,
// alterar, corregir ni completar metadata de C1.
// Si C1 no entregó un campo válido → FAIL-CLOSED → return null.
// Los orquestadores C5 reciben solo lo que C1 calculó. Nunca ficción.
// ============================================================================

import { StructureOrchestrator } from './scalping/StructureOrchestrator';
import { TrendOrchestrator }     from './scalping/TrendOrchestrator';
import { DirectionOrchestrator } from './scalping/DirectionOrchestrator';
import { executeRiskOrchestrator } from './scalping/RiskOrchestrator';
import { ReversionOrchestrator } from './scalping/ReversionOrchestrator';
import { PullbackOrchestrator } from './scalping/PullbackOrchestrator';
import { VolatilityOrchestrator } from './scalping/VolatilityOrchestrator';
import { TriggerOrchestrator } from './scalping/TriggerOrchestrator';
import { OrchestratorPullbackTrend } from './scalping/OrchestratorPullbackTrend';

const ORCHESTRATOR_CONTRACTS: Record<string, string[]> = {
        'StructureOrchestrator': [
        'macro_structure',
        'tactical_structure',
        'operational_structure',
    ],
       'TrendOrchestrator': [
        'macro_trend',
        'tactical_trend',
        'operational_trend',
        ],
        'DirectionOrchestrator': [
        'tactical_direction',
        'directional',
    ],
        'RiskOrchestrator': [
        'systemic_risk',
        'execution_volatility',
        'market_quality',
    ],
        'ReversionOrchestrator': [
        'tactical_reversal',
        'operational_reversal',
    ],
        'PullbackOrchestrator': [
        'tactical_pullback',
        'operational_pullback',
    ],
        'OrchestratorPullbackTrend': [
        'operational_trend',
    ],
};

export class EURUSD_OrquestadorRouter {

    private static extractAndValidate(
        orchestratorName: string,
        clusterResults: Record<string, any>
    ): Record<string, any> | null {

        const requiredClusters = ORCHESTRATOR_CONTRACTS[orchestratorName] ?? [];
        const exactMetadata: Record<string, any> = {};

        for (const cluster of requiredClusters) {
            const data = clusterResults[cluster];

            if (!data) {
                console.warn(
                    `\n[ALERTA TÉCNICA]` +
                    `\nMercado:           EURUSD` +
                    `\nOrquestador:       ${orchestratorName}` +
                    `\nClúster Faltante:  ${cluster}` +
                    `\nMotivo:            Output de Clúster nulo o faltante para este orquestador.` +
                    `\nEstado:            SEÑAL DESCARTADA\n`
                );
                return null;
            }
            exactMetadata[cluster] = data;
        }
        return exactMetadata;
    }

    public static route(
        clusterResults: Record<string, any>,
        activeStyle: string,
        marketRegime?: string,
        // [EXCEPCIÓN ARQUITECTÓNICA C1->C5] Confianza del régimen transmitida desde CAE V3
        marketRegimeConfidence?: number | null,
        // [C1->C5 PAYLOAD] Ratio adimensional de compresión/expansión de volatilidad
        atrRatio?: number | null,
        // [C1->C5 PAYLOAD] Z-score robusto (MAD) de volatilidad
        volatilityZ?: number | null,
        // [CONEXIÓN C1->C5->C6] ATR real en pips (Wilder SMMA) producido por CAE V3
        atrPips?: number | null,
        // [C1->C5 PAYLOAD] Spread real en pips producido por CAE V3 / MT5
        spreadPips?: number | null,
        // [C1/C4->C5 PAYLOAD] Última vela cerrada para dinamómetro cinético M5 (ExecutionOrchestrator)
        lastCandle?: { open: number; high: number; low: number; close: number } | null,
        // [C1->C5 PAYLOAD] Metadata de volumen (C1)
        volumeData?: {
            volume_current: number | null;
            volume_avg_20: number | null;
            volume_ratio: number | null;
            volume_z_score: number | null;
            is_volume_confirmation: boolean | null;
            is_volume_divergence: boolean | null;
            is_volume_spike: boolean | null;
            churn_detected: boolean | null;
        } | null,
        // [C1->C5 PAYLOAD] Conteo de toques de soporte/resistencia (M1)
        touchMap?: Array<{
            price: number;
            touches: number;
            volume_avg: number | null;
            last_touch_bars_ago: number | null;
            type: 'HIGH' | 'LOW';
        }> | null,
        // [C1->C5 PAYLOAD] Equal Highs / Equal Lows (M1)
        equalHighs?: any[] | null,
        equalLows?: any[] | null,
        snapshotId?: string
    ): Record<string, any> | null {

        if (!clusterResults || Object.keys(clusterResults).length === 0) return null;

        const results: Record<string, any> = {};

        // ═══════════════════════════════════════════════════════════════════
        // ⚠️ NOTA ARQUITECTÓNICA — ESTE ROUTER NO TOCA METADATA
        // ─────────────────────────────────────────────────────────────────
        // Este router es un ACELERADOR DE RUTAS. No es nadie para inventar,
        // alterar, corregir ni completar metadata de C1.
        // Si C1 no entregó un campo válido → FAIL-CLOSED → return null.
        // Los orquestadores C5 reciben solo lo que C1 calculó. Nunca ficción.
        // ═══════════════════════════════════════════════════════════════════
        const validRegimes = ['TRENDING', 'MEAN_REVERTING', 'RANDOM', 'TRANSITION'];

        if (typeof atrPips !== 'number' || !Number.isFinite(atrPips) || atrPips <= 0) {
            console.warn(`[C5 ROUTER] ⛔ C1 no entregó atr_pips válido. Abortando orquestación.`);
            return null;
        }
        if (typeof atrRatio !== 'number' || !Number.isFinite(atrRatio) || atrRatio <= 0) {
            console.warn(`[C5 ROUTER] ⛔ C1 no entregó atr_ratio válido. Abortando orquestación.`);
            return null;
        }
        if (typeof volatilityZ !== 'number' || !Number.isFinite(volatilityZ)) {
            console.warn(`[C5 ROUTER] ⛔ C1 no entregó volatility_z válido. Abortando orquestación.`);
            return null;
        }
        if (!marketRegime || !validRegimes.includes(marketRegime)) {
            console.warn(`[C5 ROUTER] ⛔ C1 no entregó market_regime válido. Abortando orquestación.`);
            return null;
        }
        if (marketRegimeConfidence !== null && marketRegimeConfidence !== undefined) {
            if (typeof marketRegimeConfidence !== 'number' || !Number.isFinite(marketRegimeConfidence) ||
                marketRegimeConfidence < 0 || marketRegimeConfidence > 1) {
                console.warn(`[C5 ROUTER] ⛔ market_regime_confidence inválido. Abortando orquestación.`);
                return null;
            }
        }

        const c1Payload = {
            atr_pips:                  atrPips,
            atr_ratio:                 atrRatio,
            volatility_z:              volatilityZ,
            market_regime:             marketRegime as 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION',
            market_regime_confidence:  marketRegimeConfidence ?? null,
            spread_pips: (typeof spreadPips === 'number' && Number.isFinite(spreadPips) && spreadPips > 0) ? spreadPips : null,

            // ─── METADATA DE VOLUMEN C1 — sin Boolean(), sin fallback ───
            volume_current: (typeof volumeData?.volume_current === 'number' && Number.isFinite(volumeData.volume_current)) ? volumeData.volume_current : null,
            volume_avg_20:  (typeof volumeData?.volume_avg_20  === 'number' && Number.isFinite(volumeData.volume_avg_20))  ? volumeData.volume_avg_20  : null,
            volume_ratio:   (typeof volumeData?.volume_ratio   === 'number' && Number.isFinite(volumeData.volume_ratio))   ? volumeData.volume_ratio   : null,
            volume_z_score: (typeof volumeData?.volume_z_score === 'number' && Number.isFinite(volumeData.volume_z_score)) ? volumeData.volume_z_score : null,
            is_volume_confirmation: (typeof volumeData?.is_volume_confirmation === 'boolean') ? volumeData.is_volume_confirmation : null,
            is_volume_divergence:   (typeof volumeData?.is_volume_divergence   === 'boolean') ? volumeData.is_volume_divergence   : null,
            is_volume_spike:        (typeof volumeData?.is_volume_spike        === 'boolean') ? volumeData.is_volume_spike        : null,
            churn_detected:         (typeof volumeData?.churn_detected         === 'boolean') ? volumeData.churn_detected         : null,

            // ─── CONTEO DE TOQUES PIVOTES C1 (M1) ───
            touch_map:   (Array.isArray(touchMap)   && touchMap.length   > 0) ? touchMap   : null,

            // ─── EQUAL HIGHS / EQUAL LOWS C1 (M1) ───
            equal_highs: (Array.isArray(equalHighs) && equalHighs.length > 0) ? equalHighs : null,
            equal_lows:  (Array.isArray(equalLows)  && equalLows.length  > 0) ? equalLows  : null,
        };

        // ── 1. StructureOrchestrator (MÓDULO 1: Terreno y Muros) ─────────────
        const structData = this.extractAndValidate('StructureOrchestrator', clusterResults);
        if (structData) {
            results.structure_state = snapshotId
                ? StructureOrchestrator.orchestrate({
                    snapshotId,
                    macro: structData.macro_structure,
                    tactical: structData.tactical_structure,
                    operational: structData.operational_structure,
                })
                : null;
        }

        // ── 3. TrendOrchestrator (MÓDULO 3: Árbitro de Alineación Top-Down) ───
        const trendData = this.extractAndValidate('TrendOrchestrator', clusterResults);
        if (trendData) {
            results.trend_state = TrendOrchestrator.orchestrate(trendData);
        }

        // ── 3b. OrchestratorPullbackTrend (Complemento de Trend M5) ──────────
        const pullbackData = this.extractAndValidate('OrchestratorPullbackTrend', clusterResults);
        if (pullbackData) {
            results.pullback_trend_state = snapshotId
                ? OrchestratorPullbackTrend.orchestrate({
                    snapshotId,
                    operationalTrend: pullbackData.operational_trend,
                })
                : null;
        }

        // ── 4. DirectionOrchestrator (MÓDULO 4: Dirección H1 / M15 / M5 / Micro M5) ──
        const dirData = this.extractAndValidate('DirectionOrchestrator', clusterResults);
        if (dirData) {
            results.direction_state = snapshotId
                ? DirectionOrchestrator.orchestrate({
                    snapshotId,
                    macro: clusterResults.macro_direction ?? null,
                    tactical: dirData.tactical_direction,
                    operational: dirData.directional,
                    micro: clusterResults.micro_direction ?? null,
                })
                : null;
        }

        // ── 5. ReversionOrchestrator (MÓDULO 5: Reversión M15/M5) ────────────
        results.reversion_state = snapshotId
            ? ReversionOrchestrator.orchestrate({
                snapshotId,
                tactical: clusterResults.tactical_reversal ?? null,
                operational: clusterResults.operational_reversal ?? null,
            })
            : null;

        // ── 5b. PullbackOrchestrator (Retrocesos M15/M5) ────────────────────
        results.pullback_state = snapshotId
            ? PullbackOrchestrator.orchestrate({
                snapshotId,
                tactical: clusterResults.tactical_pullback ?? null,
                operational: clusterResults.operational_pullback ?? null,
            })
            : null;

        // ── 6. RiskOrchestrator (MÓDULO 6: Riesgo Sistémico y Régimen) ───────
        const riskData = this.extractAndValidate('RiskOrchestrator', clusterResults);
        if (riskData) {
            results.risk_state = executeRiskOrchestrator(
                riskData.systemic_risk,
                riskData.execution_volatility,
                riskData.market_quality,
                null
            );
        }

        // ── 8. VolatilityOrchestrator (MÓDULO 8: Contexto H1/M15/M5) ────────
        results.volatility_state = snapshotId
            ? new VolatilityOrchestrator().orchestrate({
                snapshotId,
                macro: clusterResults.macro_volatility ?? null,
                tactical: clusterResults.tactical_volatility ?? null,
                operational: clusterResults.execution_volatility ?? null,
            })
            : null;

        // ── 9. TriggerOrchestrator (metadata de gatillo operacional) ────────
        results.trigger_state = snapshotId
            ? new TriggerOrchestrator().orchestrate({
                snapshotId,
                impulse: clusterResults.impulse_force ?? null,
                entryPrecision: clusterResults.entry_precision ?? null,
                microstructure: clusterResults.microstructure ?? null,
            })
            : null;

        // ─── [CONEXIÓN C1->C5->C6: METADATA REAL DEL CONTEXTO (CAFÉ DE C1)] ───
        results.c1_payload = c1Payload;

        return Object.keys(results).length > 0 ? results : null;
    }
}
