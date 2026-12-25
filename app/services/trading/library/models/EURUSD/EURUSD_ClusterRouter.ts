import { ModelPrediction } from '../../../core/interfaces';

// ─── IMPORTS FÍSICOS — NIVEL MAYOR ─────────────────────────────────────────
import { calculateMacroTrendCluster }      from './ENSAMBLE_MAYOR/MacroTrendCluster';
import { calculateMacroDirectionCluster }  from './ENSAMBLE_MAYOR/MacroDirectionCluster';
import { calculateMacroStructureCluster }  from './ENSAMBLE_MAYOR/MacroStructureCluster';
import { calculateMacroVolatilityCluster } from './ENSAMBLE_MAYOR/MacroVolatilityCluster';

// ─── IMPORTS FÍSICOS — NIVEL MENOR ─────────────────────────────────────────
import { calculateTacticalTrendCluster }      from './ENSAMBLE_MENOR/TacticalTrendCluster';
import { calculateDirectionClusterM15 }       from './ENSAMBLE_MENOR/TacticalDirectionCluster';
import { calculateTacticalStructureCluster }  from './ENSAMBLE_MENOR/TacticalStructureCluster';
import { calculateTacticalVolatilityCluster } from './ENSAMBLE_MENOR/TacticalVolatilityCluster';
import {
    ReversalCluster,
    createReversalMemory,
    evaluateTacticalReversalCluster,
} from './ENSAMBLE_MENOR/TacticalReversalCluster';
import type { ReversalMemory } from './ENSAMBLE_MENOR/TacticalReversalCluster';
import {
    TacticalPullbackCluster,
    createTacticalPullbackClusterMemory,
    evaluateTacticalPullbackCluster,
} from './ENSAMBLE_MENOR/TacticalPullbackCluster';
import type { TacticalPullbackClusterMemory } from './ENSAMBLE_MENOR/TacticalPullbackCluster';

// ─── IMPORTS FÍSICOS — NIVEL OPERACION ─────────────────────────────────────
import { calculateDirectionalCluster }          from './ENSAMBLE_OPERACION/DirectionalCluster';
import { calculateMicroDirectionCluster }       from './ENSAMBLE_OPERACION/MicroDirectionCluster';
import { calculateImpulseForceCluster }         from './ENSAMBLE_OPERACION/ImpulseForceCluster';
import { calculateEntryPrecisionCluster }         from './ENSAMBLE_OPERACION/EntryPrecisionCluster';
import { calculateExecutionVolatilityCluster }    from './ENSAMBLE_OPERACION/ExecutionVolatilityCluster';
import { calculateMicrostructureCluster }         from './ENSAMBLE_OPERACION/MicrostructureCluster';
import { calculateMarketQualityCluster }          from './ENSAMBLE_OPERACION/MarketQualityCluster';
import { calculateSystemicRiskCluster }           from './ENSAMBLE_OPERACION/SystemicRiskCluster';
import { calculateStructuralGeometryCluster }     from './ENSAMBLE_OPERACION/StructuralGeometryCluster';
import {
    createOperationalTrendMemory,
    evaluateOperationalTrendCluster,
} from './ENSAMBLE_OPERACION/OperationalTrendCluster';
import type { OperationalTrendMemory } from './ENSAMBLE_OPERACION/OperationalTrendCluster';
import { calculateOperationalStructureCluster }   from './ENSAMBLE_OPERACION/OperationalStructureCluster';
import {
    OperationalReversalCluster,
    createOperationalReversalMemory,
    evaluateOperationalReversalCluster,
} from './ENSAMBLE_OPERACION/OperationalReversalCluster';
import type { OperationalReversalMemory }           from './ENSAMBLE_OPERACION/OperationalReversalCluster';
import {
    OperationalPullbackCluster,
    createOperationalPullbackClusterMemory,
    evaluateOperationalPullbackCluster,
} from './ENSAMBLE_OPERACION/OperationalPullbackCluster';
import type { OperationalPullbackClusterMemory }     from './ENSAMBLE_OPERACION/OperationalPullbackCluster';


// ═══════════════════════════════════════════════════════════════════════════
// MAPA DE CONTRATOS — AUDITADO FÍSICAMENTE DEL DISCO
// Contiene los motores exactos que consume cada clúster.
// El Router usará este mapa para validar y filtrar la metadata de Capa 4.0
// ANTES de inyectarla. Cero ambigüedad. Cero datos extraños.
// ═══════════════════════════════════════════════════════════════════════════
const CLUSTER_CONTRACTS: Record<string, string[]> = {

    // ── NIVEL MAYOR ────────────────────────────────────────────────────────
    'MacroTrendCluster': [
        'math_basic_geometry_v1',
    ],
    'MacroDirectionCluster': [
        'math_basic_directional_movement_v1',
    ],
    'MacroStructureCluster': [
        'math_basic_market_structure_v2',
        'math_basic_sr_v2',
    ],
    'MacroVolatilityCluster': [
        'math_garch_volatility',
    ],

    // ── NIVEL MENOR ────────────────────────────────────────────────────────
    'TacticalTrendCluster': [
        'math_basic_geometry_v1',
    ],
    'TacticalDirectionCluster': [
        'math_basic_directional_movement_v1',
    ],
    'TacticalStructureCluster': [
        'math_basic_market_structure_v2',
        'math_basic_sr_v2',
        'math_garch_volatility',
    ],
    'TacticalVolatilityCluster': [
        'math_garch_volatility',
    ],
    'TacticalReversalCluster': [
        'math_basic_geometry_v1',
        'math_basic_sr_v2',
        'math_basic_market_structure_v2',
        'math_momentum_inertia_v1',
        'math_basic_zscore_v1',
        'math_basic_bollinger_v1',
        'math_basic_efficiency_v1',
        'math_kalman_trend_v2',
        'math_garch_volatility',
        'math_orderflow_imbalance',
    ],
    'TacticalPullbackCluster': [
        'math_basic_geometry_v1',
    ],

    // ── NIVEL OPERACION ────────────────────────────────────────────────────
    'DirectionalCluster': [
        'math_basic_directional_movement_v1',
    ],
    'MicroDirectionCluster': [
        'math_micro_candle_direction_v1',
    ],
    'ImpulseForceCluster': [
        'math_basic_orderflow_v1',
        'math_garch_volatility',
        'math_momentum_inertia_v1',
        'math_basic_efficiency_v1',
        'math_micro_momentum_trigger_v1',
    ],
    'EntryPrecisionCluster': [
        'math_garch_volatility',
        'math_arima_statistical',
        'math_basic_zscore_v1',
        'math_orderflow_imbalance',
        'permutation_entropy_v1',
        'math_basic_bollinger_v1',
    ],
    'ExecutionVolatilityCluster': [
        'math_orderflow_imbalance',
        'math_hmm_regime_v2',
        'math_arima_statistical',
        'math_garch_volatility',
        'permutation_entropy_v1',
        'math_basic_orderflow_v1',
        'math_basic_bollinger_v1',
        'math_hurst_memory',
    ],
    'MicrostructureCluster': [
        'math_garch_volatility',
        'math_basic_zscore_v1',
        'math_orderflow_imbalance',
        'math_basic_orderflow_v1', 
        'permutation_entropy_v1',
    ],
    'MarketQualityCluster': [
        'permutation_entropy_v1',
        'math_hurst_memory',
        'mfdfa_hurst_v1',
        'math_montecarlo_risk',
    ],
    'SystemicRiskCluster': [
        'permutation_entropy_v1',
        'math_hmm_regime_v2',
        'math_garch_volatility',
        'math_var_cvar_risk',
    ],
    'StructuralGeometryCluster': [
        'math_basic_market_structure_v2',
        'math_basic_liquidity_map_v1',
        'math_basic_sr_v2',
        'math_basic_vwap_v1',
        'math_basic_fibonacci_round_v2',
        'kalman_adaptive_bands_v1',
        'math_montecarlo_risk',    
    ],
    'OperationalTrendCluster': [
        'math_basic_geometry_v1',
    ],
    'OperationalStructureCluster': [
        'math_basic_market_structure_v2',
        'math_basic_sr_v2',
        'math_garch_volatility',
    ],
    'OperationalReversalCluster': [
        'math_basic_geometry_v1',
        'math_basic_sr_v2',
        'math_basic_market_structure_v2',
        'math_momentum_inertia_v1',
        'math_basic_zscore_v1',
        'math_basic_bollinger_v1',
        'math_basic_efficiency_v1',
        'math_kalman_trend_v2',
        'math_garch_volatility',
        'math_orderflow_imbalance',
    ],
    'OperationalPullbackCluster': [
        'math_basic_geometry_v1',
    ],
};

const OPTIONAL_MACRO_STRUCTURE: readonly string[] = [
    'math_basic_bollinger_v1',
    'math_garch_volatility',
];

const OPTIONAL_PULLBACK_ENGINES: readonly string[] = [
    'math_basic_sr_v2',
    'math_basic_market_structure_v2',
    'math_basic_efficiency_v1',
    'math_kalman_trend_v2',
    'math_momentum_inertia_v1',
];

const OPTIONAL_TREND_ENGINES: readonly string[] = [
    'math_basic_market_structure_v2',
];

export class EURUSD_ClusterRouter {

    // ── ESTADO PERSISTENTE — TacticalReversalCluster ────────────────────────
    // Este clúster usa clase con evaluate() + memoria RAM entre ciclos.
    // Los demás clústeres MENOR son funciones puras sin estado.
    private static reversalClusterInstance = new ReversalCluster();
    private static reversalMemory: ReversalMemory = createReversalMemory();

    // ── ESTADO PERSISTENTE — TacticalPullbackCluster (M15) ──────────────────
    private static tacticalPullbackClusterInstance = new TacticalPullbackCluster();
    private static tacticalPullbackMemory: TacticalPullbackClusterMemory = createTacticalPullbackClusterMemory();

    // ── ESTADO PERSISTENTE — OperationalTrendCluster (M5) ───────────────────
    private static operationalTrendMemory: OperationalTrendMemory = createOperationalTrendMemory();

    // ── ESTADO PERSISTENTE — OperationalReversalCluster (M5) ────────────────
    private static operationalReversalClusterInstance = new OperationalReversalCluster();
    private static operationalReversalMemory: OperationalReversalMemory = createOperationalReversalMemory();

    // ── ESTADO PERSISTENTE — OperationalPullbackCluster (M5) ────────────────
    private static operationalPullbackClusterInstance = new OperationalPullbackCluster();
    private static operationalPullbackMemory: OperationalPullbackClusterMemory = createOperationalPullbackClusterMemory();

    public static resetOperationalTrendMemory(): void {
        this.operationalTrendMemory = createOperationalTrendMemory();
    }

    private static injectOptionalEngines(
        target: Record<string, ModelPrediction>,
        preds: Record<string, ModelPrediction>,
        optionalEngines: readonly string[]
    ): void {
        for (const engine of optionalEngines) {
            if (preds[engine]?.metadata) {
                target[engine] = preds[engine];
            }
        }
    }

    /**
     * Guardián de Aduana — Validación por Contrato.
     * Revisa el contrato exacto del clúster.
     * Extrae SOLO la metadata autorizada de Capa 4.0.
     * Si falta algún motor, emite la alerta forense exacta y devuelve null.
     * NO inventa datos. NO completa vacíos. NO altera valores.
     */
    private static extractAndValidate(
        clusterName: string,
        levelName: string,
        preds: Record<string, ModelPrediction>
    ): Record<string, ModelPrediction> | null {

        const requiredEngines = CLUSTER_CONTRACTS[clusterName] ?? [];
        const exactMetadata: Record<string, ModelPrediction> = {};

        for (const engine of requiredEngines) {
            const data = preds[engine];

            // Motor faltante o metadata vacía en Capa 4.0 → Alerta forense + descarte
            // [REPARACIÓN 2026-11-14 — V3 WARMUP] Clasificación formal de resultados nulos
            if (!data || !data.metadata) {
                const reason = !data 
                    ? 'NULL_RESULT_UNCLASSIFIED: Predicción nula emitida por el motor.' 
                    : 'CONTRACT_INVALID: Metadata vacía o ausente en ModelPrediction.';
                console.warn(
                    `\n[ALERTA TÉCNICA]` +
                    `\nMercado:         EURUSD` +
                    `\nNivel:           ${levelName}` +
                    `\nCluster:         ${clusterName}` +
                    `\nMotor Faltante:  ${engine}` +
                    `\nMotivo:          ${reason}` +
                    `\nEstado:          SEÑAL DESCARTADA\n`
                );
                return null;
            }

            // Motor presente y metadata válida → Se agrega al paquete filtrado
            exactMetadata[engine] = data;
        }

        return exactMetadata;
    }

    /**
     * Punto de entrada del Router.
     * Examina cada clúster por contrato y distribuye la metadata exacta.
     * @param organizedLevel Datos pre-clasificados por TemporalOrganizer_Capa40
     * @param levelName Nivel del ensamble ('MAYOR', 'MENOR', 'OPERACION')
     */
    public static route(
        organizedLevel: {
            predictions: Record<string, ModelPrediction>;
            signalCount: number;
            atr?: number;
            caeResultMayor?: any;
            caeResultMenor?: any;
            timeframe?: any;
            candles?: any[];
            marketRegime?: any;
        },
        levelName: 'MAYOR' | 'MENOR' | 'OPERACION'
    ): any {

        if (!organizedLevel || organizedLevel.signalCount === 0) return null;

        const preds = organizedLevel.predictions;
        const results: Record<string, any> = {};

        if (levelName === 'MAYOR') {
            const caeH1 = organizedLevel.caeResultMayor;
            const lastH1 = caeH1?.enrichedCandles?.[
                (caeH1?.enrichedCandles?.length ?? 0) - 1
            ];

            const lastMayorCandle = lastH1 ?? organizedLevel.candles?.[
                (organizedLevel.candles?.length ?? 0) - 1
            ];
            const mayorCandleTime = lastMayorCandle
                ? (typeof lastMayorCandle.time === 'number' ? lastMayorCandle.time : Number(lastMayorCandle.timestamp ?? 0))
                : 0;
            const hasValidMayorCandle = Boolean(lastMayorCandle) && Number.isFinite(mayorCandleTime) && mayorCandleTime > 0;
            const mayorSnapshotId = hasValidMayorCandle ? `H1-${mayorCandleTime}` : `H1-${Date.now()}`;
            const d1 = this.extractAndValidate('MacroTrendCluster', levelName, preds);
            if (!d1) return null;
            results.macro_trend = calculateMacroTrendCluster(d1, {
                symbol: 'EURUSD',
                barTimestamp: hasValidMayorCandle ? mayorCandleTime : Date.now(),
                snapshotId: mayorSnapshotId,
                currentPrice: Number(lastMayorCandle?.close ?? 0),
            });

            const dDirH1 = this.extractAndValidate('MacroDirectionCluster', levelName, preds);
            const lastMayorClose = Number(lastMayorCandle?.close ?? 0);
            results.macro_direction =
                dDirH1 &&
                hasValidMayorCandle &&
                (organizedLevel.timeframe ?? 'H1') === 'H1' &&
                Number.isFinite(lastMayorClose) && lastMayorClose > 0
                ? calculateMacroDirectionCluster(dDirH1, {
                    snapshotId: mayorSnapshotId,
                    timeframe: 'H1',
                    symbol: 'EURUSD',
                    barTimestamp: mayorCandleTime,
                    candleClosed: true,
                    currentPrice: lastMayorClose,
                })
                : null;

            const d2 = this.extractAndValidate('MacroStructureCluster', levelName, preds);
            if (!d2) return null;
            for (const optEngine of OPTIONAL_MACRO_STRUCTURE) {
                if (preds[optEngine]?.metadata) {
                    d2[optEngine] = preds[optEngine];
                }
            }
            results.macro_structure = calculateMacroStructureCluster(d2, {
                candles: caeH1?.enrichedCandles ?? organizedLevel.candles,
            });

            const d4 = this.extractAndValidate('MacroVolatilityCluster', levelName, preds);
            if (!d4) return null;
            results.macro_volatility = calculateMacroVolatilityCluster(d4);
        }

        else if (levelName === 'MENOR') {
            const caeM15 = organizedLevel.caeResultMenor;
            const menorCandles = (caeM15?.enrichedCandles?.length ? caeM15.enrichedCandles : organizedLevel.candles) ?? [];
            const lastMenorCandle = menorCandles.length > 0 ? menorCandles[menorCandles.length - 1] : null;
            const candleTime = lastMenorCandle
                ? (typeof lastMenorCandle.time === 'number' ? lastMenorCandle.time : Number(lastMenorCandle.timestamp ?? 0))
                : 0;
            const hasValidMenorCandle = Boolean(lastMenorCandle) && Number.isFinite(candleTime) && candleTime > 0;
            const menorSnapshotId = hasValidMenorCandle ? `M15-${candleTime}` : `M15-${Date.now()}`;
            const lastMenorClose = Number(lastMenorCandle?.close ?? 0);

            const d0 = this.extractAndValidate('TacticalTrendCluster', levelName, preds);
            if (!d0) return null;
            results.tactical_trend = hasValidMenorCandle && Number.isFinite(lastMenorClose) && lastMenorClose > 0
                ? calculateTacticalTrendCluster(d0, {
                    snapshotId: menorSnapshotId,
                    timeframe: 'M15',
                    symbol: 'EURUSD',
                    barTimestamp: candleTime,
                    candleClosed: true,
                    currentPrice: lastMenorClose,
                })
                : null;

            const dDirM15 = this.extractAndValidate('TacticalDirectionCluster', levelName, preds);
            if (!dDirM15) return null;
            results.tactical_direction =
                hasValidMenorCandle &&
                (organizedLevel.timeframe ?? 'M15') === 'M15' &&
                Number.isFinite(lastMenorClose) && lastMenorClose > 0
                ? calculateDirectionClusterM15(dDirM15, {
                    snapshotId: menorSnapshotId,
                    timeframe: 'M15',
                    symbol: 'EURUSD',
                    barTimestamp: candleTime,
                    candleClosed: true,
                    currentPrice: lastMenorClose,
                })
                : null;

            const d2 = this.extractAndValidate('TacticalStructureCluster', levelName, preds);
            if (!d2) return null;
            if (preds['math_basic_bollinger_v1']?.metadata) {
                d2['math_basic_bollinger_v1'] = preds['math_basic_bollinger_v1'];
            }
            const menorAtr = Number(caeM15?.atr_absolute ?? organizedLevel.atr ?? 0);
            results.tactical_structure =
                hasValidMenorCandle &&
                Number.isFinite(lastMenorClose) && lastMenorClose > 0 &&
                Number.isFinite(menorAtr) && menorAtr > 0
                ? calculateTacticalStructureCluster(d2, {
                    timeframe: 'M15',
                    symbol: 'EURUSD',
                    barTimestamp: candleTime,
                    candleClosed: true,
                    currentPrice: lastMenorClose,
                    currentATR: menorAtr,
                })
                : null;

            const d4 = this.extractAndValidate('TacticalVolatilityCluster', levelName, preds);
            if (!d4) return null;
            if (preds['permutation_entropy_v1']?.metadata) {
                d4['permutation_entropy_v1'] = preds['permutation_entropy_v1'];
            }
            if (preds['math_montecarlo_risk']?.metadata) {
                d4['math_montecarlo_risk'] = preds['math_montecarlo_risk'];
            }
            results.tactical_volatility = calculateTacticalVolatilityCluster(d4, {
                last_close: Number.isFinite(lastMenorClose) && lastMenorClose > 0 ? lastMenorClose : undefined
            });

            const dRev = this.extractAndValidate('TacticalReversalCluster', levelName, preds);
            if (!dRev) return null;
            const tfRaw = organizedLevel.timeframe;
            const menorTimeframe: 'M5' | 'M15' | 'H1' =
                tfRaw === 'M5' || tfRaw === 'M15' || tfRaw === 'H1' ? tfRaw : 'M15';

            if (results.tactical_trend && hasValidMenorCandle && lastMenorCandle) {
                const revResult = evaluateTacticalReversalCluster(
                    this.reversalClusterInstance,
                    dRev,
                    {
                        snapshotId: menorSnapshotId,
                        timestamp: candleTime,
                        timeframe: menorTimeframe,
                        candle: {
                            open: Number(lastMenorCandle.open),
                            high: Number(lastMenorCandle.high),
                            low: Number(lastMenorCandle.low),
                            close: Number(lastMenorCandle.close),
                            time: candleTime,
                        },
                        atrAbsolute: caeM15?.atr_absolute ?? organizedLevel.atr ?? null,
                        marketRegime: caeM15?.market_regime ?? organizedLevel.marketRegime,
                        trendReference: results.tactical_trend,
                    },
                    this.reversalMemory
                );
                this.reversalMemory = revResult.nextMemory;
                results.tactical_reversal = revResult.output;
            } else {
                results.tactical_reversal = null;
            }

            const dPullback = this.extractAndValidate('TacticalPullbackCluster', levelName, preds);
            if (!dPullback) return null;
            this.injectOptionalEngines(dPullback, preds, OPTIONAL_PULLBACK_ENGINES);
            if (results.tactical_trend && hasValidMenorCandle && lastMenorCandle) {
                const pbResult = evaluateTacticalPullbackCluster(
                    this.tacticalPullbackClusterInstance,
                    dPullback,
                    {
                        snapshotId: menorSnapshotId,
                        timeframe: 'M15',
                        timestamp: candleTime,
                        candleClosed: true,
                        candle: {
                            open: Number(lastMenorCandle.open),
                            high: Number(lastMenorCandle.high),
                            low: Number(lastMenorCandle.low),
                            close: Number(lastMenorCandle.close),
                            time: candleTime,
                        },
                        trendReference: results.tactical_trend,
                    },
                    this.tacticalPullbackMemory
                );
                this.tacticalPullbackMemory = pbResult.nextMemory;
                results.tactical_pullback = pbResult.output;
            } else {
                results.tactical_pullback = null;
            }
        }

        else if (levelName === 'OPERACION') {
            const operCandles = organizedLevel.candles ?? [];
            const lastOperCandle = operCandles.length > 0 ? operCandles[operCandles.length - 1] : null;
            const operCandleTime = lastOperCandle
                ? (typeof lastOperCandle.time === 'number' ? lastOperCandle.time : Number(lastOperCandle.timestamp ?? 0))
                : 0;
            const operBarCtx = {
                symbol: 'EURUSD',
                timeframe: organizedLevel.timeframe ?? 'M5',
                barTimestamp: operCandleTime,
                candleClosed: true,
            };

            const dDir = this.extractAndValidate('DirectionalCluster', levelName, preds);
            if (!dDir) return null;
            const dirPrice = Number(lastOperCandle?.close ?? 0);
            results.directional =
                Boolean(lastOperCandle) &&
                (organizedLevel.timeframe ?? 'M5') === 'M5' &&
                Number.isFinite(operCandleTime) && operCandleTime > 0 &&
                Number.isFinite(dirPrice) && dirPrice > 0
                ? calculateDirectionalCluster(dDir, {
                    snapshotId: `M5-${operCandleTime}`,
                    timeframe: 'M5',
                    symbol: 'EURUSD',
                    barTimestamp: operCandleTime,
                    candleClosed: true,
                    currentPrice: dirPrice,
                })
                : null;

            const dMicroDir = this.extractAndValidate('MicroDirectionCluster', levelName, preds);
            const microDirPrice = Number(lastOperCandle?.close ?? 0);
            results.micro_direction =
                dMicroDir &&
                Boolean(lastOperCandle) &&
                (organizedLevel.timeframe ?? 'M5') === 'M5' &&
                Number.isFinite(operCandleTime) && operCandleTime > 0 &&
                Number.isFinite(microDirPrice) && microDirPrice > 0
                ? calculateMicroDirectionCluster(dMicroDir, {
                    snapshotId: `M5-${operCandleTime}`,
                    timeframe: 'M5',
                    symbol: 'EURUSD',
                    barTimestamp: operCandleTime,
                    candleClosed: true,
                    currentPrice: microDirPrice,
                })
                : null;

            const dForce = this.extractAndValidate('ImpulseForceCluster', levelName, preds);
            if (!dForce) return null;
            results.impulse_force = calculateImpulseForceCluster(dForce);

            const d1 = this.extractAndValidate('EntryPrecisionCluster', levelName, preds);
            if (!d1) return null;
            results.entry_precision = calculateEntryPrecisionCluster(d1, operBarCtx);

            const d3 = this.extractAndValidate('ExecutionVolatilityCluster', levelName, preds);
            if (!d3) return null;
            results.execution_volatility = calculateExecutionVolatilityCluster(d3, operBarCtx);

            const d4 = this.extractAndValidate('MicrostructureCluster', levelName, preds);
            if (!d4) return null;
            results.microstructure = calculateMicrostructureCluster(d4);

            const d6 = this.extractAndValidate('MarketQualityCluster', levelName, preds);
            if (!d6) return null;
            const currentClosePrice = lastOperCandle ? (lastOperCandle.close ?? null) : null;
            results.market_quality = calculateMarketQualityCluster(d6, currentClosePrice);

            const d7 = this.extractAndValidate('SystemicRiskCluster', levelName, preds);
            if (!d7) return null;
            results.systemic_risk = calculateSystemicRiskCluster(d7);

          const d14 = this.extractAndValidate('StructuralGeometryCluster', levelName, preds);
if (!d14) return null;
// [FIX C-SG-1 — 2026-10-18] currentATR propagado desde C1.
// organizedLevel.atr viene de caeResult.atr_absolute (TemporalOrganizer_Capa40).
// El clúster aplica umbrales ATR-adaptativos:
//   maxDistancePips = clamp(15 × ATR_pips, 30, 200)
//   dedupeTolerancePips = clamp(0.1 × ATR_pips, 0.3, 2.0)
// Si organizedLevel.atr es null → fallback backward compatible (200 / 0.5).
results.structural_geometry = calculateStructuralGeometryCluster(d14, 0.0001, organizedLevel.atr ?? null);

            const dTrend = this.extractAndValidate('OperationalTrendCluster', levelName, preds);
            if (!dTrend) return null;
            this.injectOptionalEngines(dTrend, preds, OPTIONAL_TREND_ENGINES);
            const operSnapshotId = `M5-${operCandleTime}`;
            const trendCurrentPrice = lastOperCandle ? (lastOperCandle.close ?? 0) : 0;
            const opTrendResult = evaluateOperationalTrendCluster(
                dTrend,
                {
                    snapshotId: operSnapshotId,
                    timeframe: 'M5',
                    symbol: 'EURUSD',
                    barTimestamp: operCandleTime,
                    candleClosed: true,
                    currentPrice: Number(trendCurrentPrice),
                    externalSignals: {
                        directional: results.directional ?? null,
                        impulseForce: results.impulse_force ?? null,
                    },
                },
                this.operationalTrendMemory,
            );
            this.operationalTrendMemory = opTrendResult.nextMemory;
            results.operational_trend = opTrendResult.output;

            const dStruct = this.extractAndValidate('OperationalStructureCluster', levelName, preds);
            if (!dStruct) return null;
            if (preds['math_basic_bollinger_v1']?.metadata) {
                dStruct['math_basic_bollinger_v1'] = preds['math_basic_bollinger_v1'];
            }
            const operPrice = Number(lastOperCandle?.close ?? 0);
            const operAtr = Number(organizedLevel.atr ?? 0);
            results.operational_structure =
                Boolean(lastOperCandle) &&
                Number.isFinite(operCandleTime) && operCandleTime > 0 &&
                Number.isFinite(operPrice) && operPrice > 0 &&
                Number.isFinite(operAtr) && operAtr > 0
                ? calculateOperationalStructureCluster(dStruct, {
                    timeframe: 'M5',
                    symbol: 'EURUSD',
                    barTimestamp: operCandleTime,
                    candleClosed: true,
                    currentPrice: operPrice,
                    currentATR: operAtr,
                })
                : null;

            const dOpRev = this.extractAndValidate('OperationalReversalCluster', levelName, preds);
            if (!dOpRev) return null;
            if (results.operational_trend && lastOperCandle && Number.isFinite(operCandleTime) && operCandleTime > 0) {
                const opRevResult = evaluateOperationalReversalCluster(
                    this.operationalReversalClusterInstance,
                    dOpRev,
                    {
                        snapshotId: operSnapshotId,
                        timestamp: operCandleTime,
                        candle: {
                            open: Number(lastOperCandle.open),
                            high: Number(lastOperCandle.high),
                            low: Number(lastOperCandle.low),
                            close: Number(lastOperCandle.close),
                            time: operCandleTime,
                        },
                        atrAbsolute: organizedLevel.atr ?? null,
                        marketRegime: organizedLevel.marketRegime,
                        trendReference: results.operational_trend,
                    },
                    this.operationalReversalMemory
                );
                this.operationalReversalMemory = opRevResult.nextMemory;
                results.operational_reversal = opRevResult.output;
            } else {
                results.operational_reversal = null;
            }

            const dOpPullback = this.extractAndValidate('OperationalPullbackCluster', levelName, preds);
            if (!dOpPullback) return null;
            this.injectOptionalEngines(dOpPullback, preds, OPTIONAL_PULLBACK_ENGINES);
            if (results.operational_trend && lastOperCandle && Number.isFinite(operCandleTime) && operCandleTime > 0) {
                const opPbResult = evaluateOperationalPullbackCluster(
                    this.operationalPullbackClusterInstance,
                    dOpPullback,
                    {
                        snapshotId: operSnapshotId,
                        timeframe: 'M5',
                        timestamp: operCandleTime,
                        candleClosed: true,
                        candle: {
                            open: Number(lastOperCandle.open),
                            high: Number(lastOperCandle.high),
                            low: Number(lastOperCandle.low),
                            close: Number(lastOperCandle.close),
                            time: operCandleTime,
                        },
                        trendReference: results.operational_trend,
                    },
                    this.operationalPullbackMemory
                );
                this.operationalPullbackMemory = opPbResult.nextMemory;
                results.operational_pullback = opPbResult.output;
            } else {
                results.operational_pullback = null;
            }
        }

        return results;
    }
}