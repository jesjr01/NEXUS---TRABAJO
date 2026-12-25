import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. Extraer Telemetría Cuántica de la Memoria RAM (DemonioClonHFT)
    const telemetryObj: Record<string, any> = {};
    
    // Leemos el puente de memoria global establecido por el Demonio
    const g = global as any;
    if (g.__nexus_telemetry) {
        g.__nexus_telemetry.forEach((value: any, key: string) => {
            telemetryObj[key] = value;
        });
    }

    // [MODULO ESPECTADOR PROFUNDO] - Lectura de RAM pasiva
    const ohlcvStore = (global as any).__nexus_ohlcv_store as Map<string, any[]>;
    telemetryObj.diagnostic = {};
    if (ohlcvStore) {
        for (const [key, candles] of ohlcvStore.entries()) {
            const symbol = key.split(':')[0]; // key es "EURUSD:M15"
            const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
            if (!telemetryObj.diagnostic[symbol]) {
                telemetryObj.diagnostic[symbol] = {
                    candlesCount: 0,
                    currentBid: 0,
                    currentAsk: 0,
                    lastTickTime: 0
                };
            }
            // Sumamos las velas de todos los timeframes para ese símbolo o tomamos el max
            telemetryObj.diagnostic[symbol].candlesCount = Math.max(telemetryObj.diagnostic[symbol].candlesCount, candles.length);
            
            if (lastCandle) {
                // El close de la última vela equivale al Bid actual aproximado en este entorno HFT
                telemetryObj.diagnostic[symbol].currentBid = lastCandle.close;
                telemetryObj.diagnostic[symbol].lastTickTime = lastCandle.time;
            }
        }
    }

    // 2. Extraer Señales Activas desde el Core
    // Esto intentará leer de la RAM o Redis (con fallback automático a RAM)
    const rawSignals = await BackendCoreService.getSignals();
    
    // [SIMPLIFICACIÓN ARQUITECTÓNICA]: Interceptar y extraer payload de Capa 8
    const signals = rawSignals.map(sig => sig.payload ? { ...sig, ...sig.payload } : sig);

    // 3. Empacar y enviar a la web (Solo Lectura, sin ejecutar matemáticas)
    return NextResponse.json({
        success: true,
        source: 'NODE_RAM_ANTENNA',
        timestamp: Date.now(),
        telemetry: telemetryObj,
        signals: signals
    });

  } catch (error: any) {
    console.error('[API Antena] Error extrayendo datos del Demonio:', error);
    return NextResponse.json(
        { success: false, error: error.message }, 
        { status: 500 }
    );
  }
}
