import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { ingestarVelas } from '@/app/sistemas_autonomos/recepcionista';
import { GuardianDeFlujo } from '@/app/sistemas_autonomos/receptor_vital/GuardianDeFlujo';

// CLON HILO VITAL — app/api/mt5_vital/history/route.ts
// Sin contaminación activa — escritura a disco ya desactivada en saveStoreToDisk().

type OHLCVCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

const MAX_CANDLES = 10000;

const g = global as any;
if (!g.__nexus_ohlcv_store) {
  g.__nexus_ohlcv_store = new Map<string, OHLCVCandle[]>();
  g.__nexus_store_loaded = false;
}
if (!g.__nexus_last_ping_store) {
  g.__nexus_last_ping_store = new Map<string, number>();
}
const store = g.__nexus_ohlcv_store as Map<string, OHLCVCandle[]>;
const pingStore = g.__nexus_last_ping_store as Map<string, number>;

async function loadStoreFromDisk(): Promise<void> {
  if (g.__nexus_store_loaded) return;
  g.__nexus_store_loaded = true;
  try {
    const parsed = LocalStoreService.loadJSON('MARKET', 'ohlcv_store');
    if (parsed) {
      for (const [key, candles] of Object.entries(parsed)) {
        store.set(key, candles as OHLCVCandle[]);
      }
      const totalKeys = store.size;
      const totalCandles = Array.from(store.values()).reduce((s, a) => s + a.length, 0);
      console.log(`[NEXUS STORE VITAL] Cargado desde disco: ${totalKeys} símbolos, ${totalCandles} velas totales.`);
    }
  } catch {
    console.log('[NEXUS STORE VITAL] Sin historial previo — esperando WarmUp del EA.');
  }
}

async function saveStoreToDisk(): Promise<void> {
  // Escritura síncrona desactivada — Archivista maneja el snapshot cada 30s.
  return;
}

export async function GET(request: Request) {
  await loadStoreFromDisk();
  try {
    const { searchParams } = new URL(request.url);
    const symbolParam = (searchParams.get('symbol') ?? 'EURUSD').toUpperCase();
    const symbol = symbolParam.replace(/[^A-Za-z0-9]/g, '');
    const timeframe = (searchParams.get('timeframe') ?? 'M15').toUpperCase();
    const count     = Math.min(parseInt(searchParams.get('count') ?? '500', 10), MAX_CANDLES);
    const sinceRaw  = searchParams.get('since');
    const sinceTime = sinceRaw ? parseInt(sinceRaw, 10) : 0;

    const key  = `${symbol}:${timeframe}`;
    const data = store.get(key) ?? [];
    const lastEAPingMs = pingStore.get(key) ?? 0;

    const outputData = sinceTime > 0 ? data.filter(c => c.time >= sinceTime) : data.slice(-count);
    const pureOutput = lastEAPingMs === 0 ? [] : outputData;

    return NextResponse.json({
      success:   true,
      symbol,
      timeframe,
      available: data.length,
      count:     pureOutput.length,
      data:      pureOutput,
      lastEAPingMs,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    let body;
    try {
      const rawText = await request.text();
      body = JSON.parse(rawText);
    } catch (e) {
      console.warn('[CAPA 0 VITAL] Paquete parcial recibido en /mt5_vital/history, descartado');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }
    const { symbol, timeframe, candles } = body;

    if (!symbol || !timeframe || !Array.isArray(candles) || candles.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Missing fields: symbol, timeframe, candles[]' },
        { status: 400 }
      );
    }

    const riskConfig = await BackendCoreService.getRiskConfig();
    if (riskConfig.selectedMarkets.length > 0 && !riskConfig.selectedMarkets.includes(symbol)) {
      return NextResponse.json({ success: true, blocked: true, reason: 'MARKET_NOT_AUTHORIZED' });
    }

    // ══════════════════════════════════════════════════════════════════════════
    // 🛡️ GUARDIÁN DE FLUJO DE DATOS — SNAPSHOT ESTRICTO
    // Si el Motor Cuántico está analizando este símbolo, el paquete cae al vacío.
    // La RAM queda congelada en la línea de tiempo del análisis en curso.
    // ══════════════════════════════════════════════════════════════════════════
    if (GuardianDeFlujo.estadoPuerta(symbol)) {
      return NextResponse.json({ success: true, blocked: true, reason: 'GUARDIAN_LOCKED_SNAPSHOT_ACTIVE' });
    }

    const resultado = ingestarVelas(symbol, timeframe, candles);

    return NextResponse.json({
      success:   true,
      symbol:    resultado.symbol,
      timeframe: resultado.timeframe,
      received:  resultado.received,
      stored:    resultado.stored,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
