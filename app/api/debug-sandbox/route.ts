import { NextResponse } from 'next/server';
import { TradingEngineService } from '@/app/services/trading/TradingEngineService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export async function GET() {
    const logs: string[] = [];
    const originalLog = console.log;
    const originalWarn = console.warn;
    const originalError = console.error;

    console.log = (...args) => { logs.push('[LOG] ' + args.join(' ')); };
    console.warn = (...args) => { logs.push('[WARN] ' + args.join(' ')); };
    console.error = (...args) => { logs.push('[ERR] ' + args.join(' ')); };

    try {
        logs.push('=== INICIANDO AUDITORIA CAPA 0 a 8 ===');
        
        const chartData = [];
        let price = 1.1000;
        const now = Math.floor(Date.now() / 1000);
        
        // Emular 2500 velas M5 (Tendencia alcista clara con retrocesos)
        for(let i = 0; i < 2500; i++) {
            price += (Math.random() - 0.45) * 0.0010 + (Math.sin(i / 50) * 0.0005);
            chartData.push({
                time: now - (2500 - i) * 300,
                open: price - 0.0001,
                high: price + 0.0003,
                low: price - 0.0003,
                close: price,
                volume: Math.floor(Math.random() * 1000) + 100
            });
        }
        logs.push(`[CAPA 0] Datos Sintéticos Listos (${chartData.length} velas) EURUSD M5`);

        const settings = {
            timeframe: 'M5',
            engine: { minVolatility: 0.0001, maxSpread: 0.0005, minConfidence: 0.1, conflictTolerance: 'RELAXED', maxSimultaneousSignals: 5 },
            risk: { level: 'HIGH', maxDrawdown: 0.2 },
            features: { enableMachineLearning: true, useNewsFilter: false }
        };

        const config = { pair: 'EURUSD', timeframe: 'M5', style: 'SCALPING', environment: 'real', dataSource: 'mt5' };

        logs.push('[CAPA 0] Armando Master Switch (BackendCoreService)');
        await BackendCoreService.setMasterSwitch(true);
        await BackendCoreService.setRiskConfig({ selectedMarkets: ['EURUSD'], allowedStyles: ['SCALPING'], capital: 10000, riskLevel: 'NORMAL' });

        logs.push('[CAPA 1 a 7] Ejecutando EvaluateSignals...');
        const engine = TradingEngineService.getInstance();
        const result = engine.evaluateSignals(chartData, settings as any, config, 0, 10000);

        logs.push(`[PIPELINE OUTPUT] SEÑAL: ${result.signal ? JSON.stringify(result.signal) : 'NULL'}`);
        logs.push(`[PIPELINE OUTPUT] TELEMETRIA: ${result.telemetry ? 'OK' : 'NULL'}`);

        if (result.signal) {
            logs.push('[CAPA 8] Despachando señal a BackendCoreService.submitSignal()');
            const submitResult = await BackendCoreService.submitSignal({...result.signal, strategyId: 'DEBUG_AUDIT'});
            logs.push(`[CAPA 8] Submit Result: ${JSON.stringify(submitResult)}`);
        } else {
            logs.push('[CAPA 8] ABORTADO. Ninguna señal sobrevivió a la Capa 7.');
        }

        return NextResponse.json({ success: true, logs });
    } catch (e: any) {
        logs.push(`[CRITICAL EXCEPTION] ${e.message}\n${e.stack}`);
        return NextResponse.json({ success: false, logs });
    } finally {
        console.log = originalLog;
        console.warn = originalWarn;
        console.error = originalError;
    }
}
