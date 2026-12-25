import { ScalpingRisk } from './ScalpingRisk';
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';
// import { IntradayRisk } from './IntradayRisk';
// import { SwingRisk } from './SwingRisk';
// import { PositionRisk } from './PositionRisk';

export interface Capa6ToCapa7Payload {
    action: 'BUY' | 'SELL';
    symbol: string;
    style: 'SCALPING' | 'INTRADAY' | 'SWING' | 'POSITION';
    traceId: string;
    technical_limits: {
        sl_range_pips: { min: number; max: number };
        tp_range_pips: { min: number; max: number };
        recommended_rr: number;
    };
    risk_modulators: {
        confidence: number;
        market_toxicity: number;
        liquidity_rejection_risk: number;
        opportunity_score: number;
        trend_strength: number;
        market_alignment: number;
        drawdown_risk: number;
    };
    lot_helpers: {
        execution_noise: number;
        structural_fragility: number;
        risk_environment_state: string;
    };
}

export interface AccountParams {
    equity: number;
    leverage: number;
    tickValue: number;
    tickSize: number;
    volumeMin: number;
    volumeStep: number;
    volumeMax: number;
    stopLevel: number;
}

export class EURUSD_RiskRouter {
    public static route(
        decision: any,
        riskSupport: any,
        account: AccountParams,
        riskMode: 'CONSERVADOR' | 'BALANCEADO' | 'AGRESIVO' = 'BALANCEADO',
        weights?: any
    ): any | null {

        if (!decision || !account) return null;

        // ── ENSAMBLADO DEL PAYLOAD COMPLETO ────────────────────────────────────
        // decision       (ScalpingEngine)     → action, symbol, technical_limits
        // riskSupport    (ScalpingEngineRISK) → style, traceId, risk_modulators,
        //                                       lot_helpers
        //
        // ScalpingRisk espera un Capa6ToCapa7Payload con TODOS los campos.
        // Sin este ensamblado, decision llega incompleto y ScalpingRisk retorna
        // null siempre (guard L175 de ScalpingRisk.ts).
        // ───────────────────────────────────────────────────────────────────────

        if (!riskSupport) {
            console.warn('[EURUSD_RiskRouter] riskSupport nulo — no se puede ensamblar payload.');
            try {
                AgenteObservador.capturarRastro(
                    'RECHAZADA',
                    decision.symbol || 'EURUSD',
                    'SCALPING',
                    `RECHAZO-C7-${decision.traceId || Date.now()}`,
                    {
                        traceId: decision.traceId || `UNKNOWN-${Date.now()}`,
                        symbol: decision.symbol || 'EURUSD',
                        style: 'SCALPING',
                        layer: 'CAPA_7_ROUTER',
                        rejectCode: 'RISK_SUPPORT_NULL',
                        rejectDetail: 'riskSupport nulo — no se pudo ensamblar el contrato de Capa 6 hacia Capa 7',
                        timestamp: Date.now(),
                        decision
                    }
                );
            } catch { /* fail-silent */ }
            return null;
        }

        const assembledDecision: Capa6ToCapa7Payload = {
            action:          decision.action,
            symbol:          decision.symbol,
            style:           riskSupport.style,
            traceId:         riskSupport.traceId,
            technical_limits: decision.technical_limits,
            risk_modulators: {
                confidence:               riskSupport.confidence,
                market_toxicity:          riskSupport.market_toxicity,
                liquidity_rejection_risk: riskSupport.liquidity_rejection_risk,
                opportunity_score:        riskSupport.opportunity_score,
                trend_strength:           riskSupport.trend_strength,
                market_alignment:         riskSupport.market_alignment,
                drawdown_risk:            riskSupport.drawdown_risk,
            },
            lot_helpers: {
                execution_noise:       riskSupport.execution_noise,
                structural_fragility:  riskSupport.structural_fragility,
                risk_environment_state: riskSupport.risk_environment_state,
            },
        };

        const style = assembledDecision.style;

        // MATRIZ DIMENSIÓN 2: ESTILO (Riesgo)
        switch (style) {
            case 'SCALPING':
                return ScalpingRisk({ decision: assembledDecision, riskSupport, account, riskMode }, weights);

            case 'INTRADAY':
                console.warn('[EURUSD_RiskRouter] Motor IntradayRisk no implementado aún.');
                return null;

            case 'SWING':
                console.warn('[EURUSD_RiskRouter] Motor SwingRisk no implementado aún.');
                return null;

            case 'POSITION':
                console.warn('[EURUSD_RiskRouter] Motor PositionRisk no implementado aún.');
                return null;

            default:
                console.warn(`[EURUSD_RiskRouter] Estilo desconocido: ${style}`);
                return null;
        }
    }
}
