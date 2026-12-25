import { EURUSD_SignalRouter } from './EURUSD/EURUSD_SignalRouter';

export interface SignalFusionInput {
    orchestratorResults: Record<string, any>;
    activeStyle: string;
    activePair: string;
    weights?: any;
    traceId?: string;
    brokerTime?: number;
    // [CONEXIÓN DIRECTA C1->C6] ATR en pips para dimensionar TP y SL dinámicos
    atrPips?: number | null;
}

export interface SignalFusionOutput {
    decision: any | null;
    riskSupport: any | null;
    style: string;
    pair: string;
    processedAt: number;
}

export class TemporalOrganizer_Capa60 {
    public static organize(input: TemporalOrganizer_Capa60.Input): SignalFusionOutput {
        const { orchestratorResults, activeStyle, activePair, weights, traceId, brokerTime, atrPips } = input;
        
        let finalDecision = null;
        let finalRiskSupport = null;

        // MATRIZ DIMENSIÓN 1: MERCADO (PAIR)
        switch (activePair) {
            case 'EURUSD':
                const outputs = EURUSD_SignalRouter.route(orchestratorResults, activeStyle, traceId, weights, brokerTime, atrPips);
                if (outputs) {
                    finalDecision = outputs.decision;
                    finalRiskSupport = outputs.riskSupport;
                }
                break;
            default:
                console.warn(`[CAPA 6.0] ❌ Mercado sin enrutador: ${activePair}.`);
                break;
        }

        return {
            decision: finalDecision,
            riskSupport: finalRiskSupport,
            style: activeStyle,
            pair: activePair,
            processedAt: Date.now()
        };
    }
}

export namespace TemporalOrganizer_Capa60 {
    export type Input = SignalFusionInput;
    export type Output = SignalFusionOutput;
}
