// ============================================================================
// CAPA 5.0 — MARKET ORGANIZER ENGINE
// ============================================================================
// RESPONSABILIDAD ÚNICA:
//   Recibir los outputs de los Clústeres (Capa 4) y distribuirlos hacia el 
//   Sub-Router del mercado correspondiente (Ej: EURUSD_OrquestadorRouter).
//
// PROHIBICIONES ABSOLUTAS:
//   ✗ No altera la metadata de los clústeres.
//   ✗ No toma decisiones de trading.
//   ✗ No inventa datos faltantes.
// ============================================================================
// ⚠️ NOTA ARQUITECTÓNICA — ESTE ROUTER NO TOCA METADATA -- SI INVENTA REPORTAR
// Este router es un ACELERADOR DE RUTAS. No es nadie para inventar,
// alterar, corregir ni completar metadata de C1.
// Si C1 no entregó un campo válido → FAIL-CLOSED → return null.
// Los orquestadores C5 reciben solo lo que C1 calculó. Nunca ficción.
// ============================================================================



import { EURUSD_OrquestadorRouter } from './EURUSD/EURUSD_OrquestadorRouter';

export interface MarketOrganizerInput {
    clusterResults: Record<string, any>;
    activeStyle: string;
    activePair: string;
    marketRegime?: string;
    // [EXCEPCIÓN ARQUITECTÓNICA C1->C5] Confianza del régimen para compuerta suave en ExecutionOrchestrator
    marketRegimeConfidence?: number | null;
    // [C1->C5 PAYLOAD] Ratio adimensional de compresión/expansión de volatilidad vs mediana histórica
    atrRatio?: number | null;
    // [C1->C5 PAYLOAD] Z-score robusto (MAD) de volatilidad — detecta riesgo de cola estadístico
    volatilityZ?: number | null;
    // [C1->C5 PAYLOAD] ATR real en pips (Wilder SMMA) para dimensionamiento y geometría
    atrPips?: number | null;
    // [C1->C5 PAYLOAD] Spread real en pips (Broker MT5)
    spreadPips?: number | null;
    // [C1/C4->C5 PAYLOAD] Última vela cerrada para dinamómetro de vela e impacto físico (M2)
    lastCandle?: { open: number; high: number; low: number; close: number } | null;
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
    } | null;
    // [C1->C5 PAYLOAD] Conteo de toques de soporte/resistencia (M1)
    touchMap?: Array<{
        price: number;
        touches: number;
        volume_avg: number | null;
        last_touch_bars_ago: number | null;
        type: 'HIGH' | 'LOW';
    }> | null;
    // [C1->C5 PAYLOAD] Equal Highs / Equal Lows (M1)
    equalHighs?: Array<{
        price: number;
        touches: number;
        swing_prices: number[];
        last_touch_bars_ago: number;
        status: 'ACTIVE' | 'SWEPT';
    }> | null;
    equalLows?: Array<{
        price: number;
        touches: number;
        swing_prices: number[];
        last_touch_bars_ago: number;
        status: 'ACTIVE' | 'SWEPT';
    }> | null;
    snapshotId?: string;
}

export interface OrganizedMarketData {
    orchestratorResults: Record<string, any> | null;
    style: string;
    pair: string;
    organizedAt: number;
}

export class TemporalOrganizer_Capa50 {

    public static organize(input: TemporalOrganizer_Capa50.Input): OrganizedMarketData {
        const { clusterResults, activeStyle, activePair, marketRegime, marketRegimeConfidence, atrRatio, volatilityZ, atrPips, spreadPips } = input;

        if (activeStyle !== 'SCALPING' && activeStyle !== 'INTRADAY') {
            console.warn(`[CAPA 5.0] ⛔ VETO DE ESTILO: Operación denegada para estilo '${activeStyle}'. Solo SCALPING e INTRADAY autorizados.`);
            return {
                orchestratorResults: null,
                style: activeStyle,
                pair: activePair,
                organizedAt: Date.now()
            };
        }

        if (!clusterResults || Object.keys(clusterResults).length === 0) {
            console.warn(`[CAPA 5.0] ⚠️ ${activePair}: Paquete de Clústeres vacío. No hay metadata para procesar.`);
            return {
                orchestratorResults: null,
                style: activeStyle,
                pair: activePair,
                organizedAt: Date.now()
            };
        }

        let finalResults: Record<string, any> | null = null;

        switch (activePair) {
            case 'EURUSD':
                finalResults = EURUSD_OrquestadorRouter.route(
                    clusterResults,
                    activeStyle,
                    marketRegime,
                    marketRegimeConfidence,
                    atrRatio,
                    volatilityZ,
                    atrPips,
                    spreadPips,
                    input.lastCandle,
                    input.volumeData,
                    input.touchMap,
                    input.equalHighs,
                    input.equalLows,
                    input.snapshotId
                );
                break;
            
            case 'GBPUSD':
            case 'XAUUSD':
            case 'BTCUSD':
            case 'SP500':
                console.warn(`[CAPA 5.0] ⏳ Mercado ${activePair} en construcción. No hay router activo aún.`);
                break;

            default:
                console.warn(`[CAPA 5.0] ❌ Mercado desconocido: ${activePair}.`);
                break;
        }

        if (finalResults) {
            console.log(`[CAPA 5.0] ✅ Orquestación completada con éxito para ${activePair} [${activeStyle}] | Régimen CAE: ${marketRegime ?? 'N/A'}`);
        }

        return {
            orchestratorResults: finalResults,
            style: activeStyle,
            pair: activePair,
            organizedAt: Date.now()
        };
    }
}

export namespace TemporalOrganizer_Capa50 {
    export type Input = MarketOrganizerInput;
    export type Output = OrganizedMarketData;
}