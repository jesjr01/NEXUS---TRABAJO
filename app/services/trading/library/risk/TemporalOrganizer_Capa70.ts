import { EURUSD_RiskRouter } from './EURUSD/EURUSD_RiskRouter';

export interface RiskFusionInput {
    decision: any;
    riskSupport: any;
    account: {
        equity: number;
        leverage: number;
        tickValue: number;
        tickSize: number;
        volumeMin: number;
        volumeStep: number;
        volumeMax: number;
        stopLevel: number;
    };
    riskMode?: 'CONSERVADOR' | 'BALANCEADO' | 'AGRESIVO';
    weights?: any;
}

export interface RiskFusionOutput {
    result: any | null;
    style: string;
    pair: string;
    processedAt: number;
}

export class TemporalOrganizer_Capa70 {
    public static organize(input: TemporalOrganizer_Capa70.Input): RiskFusionOutput {
        const { decision, riskSupport, account, riskMode = 'BALANCEADO', weights } = input;
        
        const style = decision?.style || 'DESCONOCIDO';
        const symbol = decision?.symbol || 'DESCONOCIDO';

        let finalResult: any | null = null;

        // MATRIZ DIMENSIÓN 1: MERCADO (Riesgo)
        switch (symbol) {
            case 'EURUSD':
                finalResult = EURUSD_RiskRouter.route(decision, riskSupport, account, riskMode, weights);
                break;
            default:
                console.warn(`[CAPA 7.0] ❌ Mercado sin enrutador de riesgo: ${symbol}.`);
                break;
        }

        return {
            result: finalResult,
            style,
            pair: symbol,
            processedAt: Date.now()
        };
    }
}

export namespace TemporalOrganizer_Capa70 {
    export type Input = RiskFusionInput;
    export type Output = RiskFusionOutput;
}
