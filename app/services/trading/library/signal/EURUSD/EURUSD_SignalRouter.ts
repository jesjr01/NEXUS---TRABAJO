import { Capa6Pipeline } from './Scalping/Capa6Pipeline';
import type { Capa5Output } from './Scalping/types/Capa6Contracts';
import { EURUSD_IntradayEngine } from './IntradayEngine';
import { EURUSD_SwingEngine } from './SwingEngine';
import { EURUSD_PositionEngine } from './PositionEngine';

import { EURUSD_ScalpingEngineRISK } from './Scalping/ScalpingEngineRISK';
import { Capa6ModelLoader } from './Capa6ModelLoader';
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';

const ENGINE_CONTRACTS: Record<string, string[]> = {
    'ScalpingEngine': [
        'risk_state',
        'structure_state',
        'trend_state',
        'pullback_trend_state',
        'pullback_state',
        'direction_state',
        'reversion_state',
        'volatility_state',
        'trigger_state',
    ],
    'IntradayEngine': ['risk_state', 'structure_state', 'trend_state'],
    'SwingEngine':    ['risk_state', 'structure_state', 'trend_state'],
    'PositionEngine': ['risk_state', 'structure_state', 'trend_state'],
};

export class EURUSD_SignalRouter {
    public static lastCapa5Input: any = null;
    public static lastCapa6Trail: any = null;

    private static extract(engineName: string, orchestratorResults: Record<string, any>): Record<string, any> {
        const requiredOrchestrators = ENGINE_CONTRACTS[engineName] ?? [];
        const metadata: Record<string, any> = {};
        for (const orch of requiredOrchestrators) {
            metadata[orch] = orchestratorResults[orch] || null; 
        }
        return metadata;
    }

    public static route(orchestratorResults: Record<string, any>, activeStyle: string, traceId?: string, weights?: any, brokerTime?: number, atrPips?: number | null) {
        if (!orchestratorResults || Object.keys(orchestratorResults).length === 0) return null;

        let engineName = '';
        switch (activeStyle) {
            case 'SCALPING': engineName = 'ScalpingEngine'; break;
            case 'INTRADAY': engineName = 'IntradayEngine'; break;
            case 'SWING':    engineName = 'SwingEngine'; break;
            case 'POSITION': engineName = 'PositionEngine'; break;
            default: return null;
        }

        const engineData = this.extract(engineName, orchestratorResults);
        
        const c1_payload = orchestratorResults.c1_payload ? {
            ...orchestratorResults.c1_payload,
            atr_pips: atrPips ?? orchestratorResults.c1_payload.atr_pips
        } : undefined;

        const capa5Input = {
            execution: engineData.execution_state
                ? { ...engineData.execution_state, atrPips: atrPips ?? null }
                : null,
            liquidity:      engineData.liquidity_state,
            risk:           engineData.risk_state,
            structure:      engineData.structure_state,
            trend:          engineData.trend_state,
            pullback_trend: engineData.pullback_trend_state,
            pullback:       engineData.pullback_state,
            direction:      engineData.direction_state,
            reversion:      engineData.reversion_state,
            volatility:     engineData.volatility_state,
            trigger:        engineData.trigger_state,
            c1_payload:     c1_payload,
            price_data:     (orchestratorResults as any).price_data ?? null,
            current_price:  (orchestratorResults as any).current_price ?? null,
            event_memory:   (orchestratorResults as any).event_memory ?? null,
            snapshotId:     (orchestratorResults as any).ngeo05_context?.snapshotId ?? traceId ?? null,
            ngeo05_context: (orchestratorResults as any).ngeo05_context ?? null,
            narrador_global_context: (orchestratorResults as any).narrador_global_context ?? null,
        };

        const resolvedTraceId = traceId || String(Date.now());

        EURUSD_SignalRouter.lastCapa5Input = capa5Input;
        EURUSD_SignalRouter.lastCapa6Trail = null;

        let decision = null;
        let riskSupport = null;

        switch (activeStyle) {
            case 'SCALPING': {
                const capa6Model = Capa6ModelLoader.getModel();
                const pipelineResult = Capa6Pipeline.run({
                    c5: capa5Input as Capa5Output,
                    model: capa6Model,
                    traceId: resolvedTraceId
                });
                decision = pipelineResult.decision;
                const trail = pipelineResult.trail;
                EURUSD_SignalRouter.lastCapa6Trail = trail ?? null;

                // [CAJA NEGRA CAPA 6 — EXPEDIENTE FORENSE REAL: NEURONAS, K1 ANÁLISIS, FILTROS Y K2]
                if (trail) {
                    try {
                        const isK1FiltroHazard = trail.rejectCode === 'CLEAR_HAZARD_REVERSAL';
                        const k1Trail = trail.k1Output?.trail;
                        const k2Trail = trail.k2Output?.trail;

                        const forensicPayload = {
                            traceId:          resolvedTraceId,
                            finalStatus:      trail.finalStatus,
                            action:           decision?.action || trail.k1Output?.action || 'HOLD',
                            symbol:           'EURUSD',
                            rejectCode:       trail.rejectCode,
                            rejectDetail:     trail.rejectDetail,
                            technical_limits: decision?.technical_limits || trail.k2Output?.technical_limits,
                            durationMs:       trail.durationMs,

                            // 1. C6-NEURONAS: 16 Neuronas completas (hechos, valores, confianza e implicaciones)
                            c6_neuronas:      trail.neuronas,
                            neuronas:         trail.neuronas,

                            // 2. C6-K1-ANÁLISIS: Táctica institucional de 5 Bloques
                            c6_k1_analisis: trail.k1Output ? {
                                action: trail.k1Output.action,
                                conviction: 'conviction' in trail.k1Output ? trail.k1Output.conviction : (k1Trail?.finalConviction ?? null),
                                tpAmbition: trail.k1Output.tpAmbition,
                                blocks: k1Trail?.blocks,
                                narrative: k1Trail?.narrative,
                                supportingFactors: k1Trail?.supportingFactors || [],
                                opposingFactors: k1Trail?.opposingFactors || [],
                                contradictions: k1Trail?.contradictions || [],
                                rawConviction: k1Trail?.rawConviction,
                                finalConviction: k1Trail?.finalConviction,
                            } : null,
                            k1Output: trail.k1Output,

                            // 3. C6-K1-FILTROS: Escudo preventivo de suicidios claros
                            c6_k1_filtros: {
                                activo: isK1FiltroHazard,
                                rejectCode: isK1FiltroHazard ? 'CLEAR_HAZARD_REVERSAL' : null,
                                detalle: isK1FiltroHazard ? trail.rejectDetail : null,
                                factoresDetonantes: isK1FiltroHazard ? (k1Trail?.opposingFactors || []) : [],
                            },

                            // 4. C6-K2-AGRIMENSURA: Geometría física del trade (si K1 aprobó)
                            c6_k2_agrimensura: trail.k2Output ? {
                                status: trail.k2Output.status,
                                isProvisional: trail.k2Output.isProvisional,
                                technical_limits: trail.k2Output.technical_limits,
                                slFinal: k2Trail?.slFinal,
                                slStructural: k2Trail?.slStructural,
                                selectedTarget: k2Trail?.selectedTarget,
                                wallDistance: k2Trail?.calibration?.wall_distance,
                                wallClippingApplied: k2Trail?.calibration?.wall_clipping_applied,
                                finalTP: k2Trail?.calibration?.final_tp,
                                finalSL: k2Trail?.calibration?.final_sl,
                                finalRR: k2Trail?.calibration?.final_rr,
                                reasons: k2Trail?.reasons || [],
                            } : null,
                            k2Output: trail.k2Output,
                        };

                        // 1. C6-NEURONAS: Registro independiente de las neuronas evaluadas (Aislado y Permanente en APROBADA)
                        if (trail.neuronas && trail.neuronas.length > 0) {
                            AgenteObservador.capturarRastro(
                                'APROBADA',
                                'EURUSD',
                                'SCALPING',
                                `NEURONAS-C6-${resolvedTraceId}`,
                                {
                                    traceId:         resolvedTraceId,
                                    timestamp:       trail.timestamp,
                                    neuronsExecuted: trail.neuronsExecuted,
                                    durationMs:      trail.durationMs,
                                    neuronErrors:    trail.neuronErrors,
                                    neuronas:        trail.neuronas,
                                }
                            );
                        }

                        // 1b. N-GEO-05: Tick propio de auditoría en Caja Negra (con snapshotId original y muro seleccionado)
                        if (trail.ngeo05Audit) {
                            AgenteObservador.capturarRastro(
                                'APROBADA',
                                'EURUSD',
                                'SCALPING',
                                `N-GEO-05-${resolvedTraceId}`,
                                {
                                    tick_id:                `N-GEO-05-${resolvedTraceId}`,
                                    traceId:                resolvedTraceId,
                                    snapshotId:             trail.ngeo05Audit.snapshotId,
                                    assessment_status:      trail.ngeo05Audit.assessment_status,
                                    verdict:                trail.ngeo05Audit.verdict,
                                    wall_selection_for_geo: trail.ngeo05Audit.wallSelection,
                                    k1_action:              trail.ngeo05Audit.k1Action,
                                    first_wall_ref:         trail.ngeo05Audit.firstWallRef,
                                    removed_refs:           trail.ngeo05Audit.removedRefs,
                                    output:                 trail.ngeo05Audit.output,
                                }
                            );
                        }

                        if (decision) {
                            // APROBADA (K1 emitió BUY/SELL y K2 validó geometría y números)
                            AgenteObservador.capturarRastro(
                                'APROBADA',
                                'EURUSD',
                                'SCALPING',
                                `TRACE-C6-FUSION-${resolvedTraceId}`,
                                forensicPayload
                            );
                        } else {
                            // RECHAZADA (Diferenciación causal: Veto de K1 vs Veto de K2)
                            const isK2Reject =
                                trail.finalStatus === 'REJECTED_GEOMETRY' ||
                                Boolean(trail.k2Output && typeof trail.k2Output.status === 'string' && trail.k2Output.status.startsWith('REJECT'));

                            const rejectTicketId = isK2Reject
                                ? `RECHAZO-C6-K2-${resolvedTraceId}`
                                : `RECHAZO-C6-K1-${resolvedTraceId}`;

                            AgenteObservador.capturarRastro(
                                'RECHAZADA',
                                'EURUSD',
                                'SCALPING',
                                rejectTicketId,
                                forensicPayload
                            );
                        }
                    } catch { /* Fail-silent: el ciclo operativo nunca se detiene */ }
                }

                riskSupport = EURUSD_ScalpingEngineRISK(capa5Input, resolvedTraceId, brokerTime);
                break;
            }
            case 'INTRADAY':
                decision = EURUSD_IntradayEngine(capa5Input, resolvedTraceId);
                break;
            case 'SWING':
                decision = EURUSD_SwingEngine(capa5Input, resolvedTraceId);
                break;
            case 'POSITION':
                decision = EURUSD_PositionEngine(capa5Input, resolvedTraceId);
                break;
        }

        return { decision, riskSupport };
    }
}
