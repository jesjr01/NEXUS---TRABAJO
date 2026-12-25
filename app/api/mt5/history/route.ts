import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { ingestarVelas } from '@/app/sistemas_autonomos/recepcionista';
import { TradingPipeline } from '@/app/services/trading/library/architecture/TradingPipeline';
import { ConnectionWatchdog } from '@/app/sistemas_autonomos/MonitorConexion/ConnectionWatchdog';

/**
 * /api/mt5/history — Endpoint de historial OHLCV
 * ════════════════════════════════════════════════
 * GET  → devuelve las velas almacenadas para un símbolo/timeframe
 * POST → recibe un batch de velas desde el EA y las almacena
 *
 * Almacenamiento: Map en memoria + persistencia en disco (JSON).
 * El archivo sobrevive reinicios del servidor Node.js.
 * Máximo 2500 velas por símbolo/timeframe (rolling window).
 */

type OHLCVCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

// ─────────────────────────────────────────────────
//  Rutas de persistencia en disco (NEXUS PC BÓVEDA)
// ─────────────────────────────────────────────────
const MAX_CANDLES = 10000; // Capacidad masiva para el disco duro

// ─────────────────────────────────────────────────
//  Global store: survives Next.js hot-reloads.
// ─────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────
//  Helpers de Persistencia (Lectura/Escritura PC Local)
// ─────────────────────────────────────────────────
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
      console.log(`[NEXUS STORE] Cargado desde disco: ${totalKeys} símbolos, ${totalCandles} velas totales.`);
    } else {
      console.log('[NEXUS STORE] Sin historial previo en disco — esperando WarmUp del EA.');
    }
  } catch {
    console.log('[NEXUS STORE] Fallo al cargar historial, iniciando vacío.');
  }
}

async function saveStoreToDisk(): Promise<void> {
  // [ARCHIVISTA — FASE 1] Las velas OHLCV ya NO se guardan en disco.
  // MetaTrader 5 las reenvía automáticamente en cada reconexión del EA.
  // Eliminar esta escritura síncrona destruye el cuello de botella de 12 segundos.
  // El Motor Cuántico consume las velas directamente desde la RAM (store Map).
  return;
}

// ─────────────────────────────────────────────────
//  GET /api/mt5/history?symbol=EURUSD&timeframe=M15&count=500
// ─────────────────────────────────────────────────
export async function GET(request: Request) {
  await loadStoreFromDisk();
  try {
    const { searchParams } = new URL(request.url);
    const symbolParam = (searchParams.get('symbol') ?? 'EURUSD').toUpperCase();
    const symbol = symbolParam.replace(/[^A-Za-z0-9]/g, ''); // Fix symbols like EURUSD#
    const timeframe = (searchParams.get('timeframe') ?? 'M15').toUpperCase();
    const count     = Math.min(parseInt(searchParams.get('count') ?? '500', 10), MAX_CANDLES);
    const sinceRaw  = searchParams.get('since');
    const sinceTime = sinceRaw ? parseInt(sinceRaw, 10) : 0;

    const key  = `${symbol}:${timeframe}`;
    const data = store.get(key) ?? [];
    const lastEAPingMs = pingStore.get(key) ?? 0;

    // [DELTA FILTER]: Si el cliente provee 'since', emitir sólo velas nuevas
    const outputData = sinceTime > 0 ? data.filter(c => c.time >= sinceTime) : data.slice(-count);

    // [MT5 SYNCHRONIZATION]: VETO DE PURIFICACIÓN (Destrucción de Velas Fantasma de archivo residual temporal)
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

// ─────────────────────────────────────────────────
//  POST /api/mt5/history  — recibe batch del EA
//  Body: { symbol, timeframe, candles: OHLCVCandle[] }
// ─────────────────────────────────────────────────
export async function POST(request: Request) {
  try {
    // ── MURO DE CONTENCIÓN REMOVIDO PARA HISTORIAL ───────────────────────
    // Se permite la ingesta de velas históricas a la RAM incluso si el Master Switch
    // está apagado. Esto garantiza que cuando el humano encienda el sistema,
    // el Motor Cuántico ya tenga las 2600 velas necesarias para no paralizarse.

    let body;
    try {
      const rawText = await request.text();
      if (!rawText || rawText.trim() === '') {
        TradingPipeline.reportParseFailure(); // Múltiples fallos activarán SAFE_MODE
        console.warn('[CAPA 0] Payload vacío recibido en /history, descartado por seguridad (Timeout de Red)');
        return NextResponse.json({ success: false, reason: 'EMPTY_PAYLOAD_REJECTED' }, { status: 400 });
      }
      body = JSON.parse(rawText);
      TradingPipeline.resetWatchdog(); // Ingesta exitosa, restablecer Watchdog
    } catch (e) {
      TradingPipeline.reportParseFailure(); // Múltiples fallos activarán SAFE_MODE
      console.warn('[CAPA 0] Paquete parcial recibido en /history, descartado por seguridad (Timeout de Red)');
      return NextResponse.json({ success: false, reason: 'TRUNCATED_PAYLOAD_REJECTED' }, { status: 400 });
    }
    const { symbol, timeframe, candles } = body;

    // Validación mínima del contrato con el EA
    if (!symbol || !timeframe || !Array.isArray(candles) || candles.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Missing fields: symbol, timeframe, candles[]' },
        { status: 400 }
      );
    }

    // Inyección de latido operacional (Si vienen más de 10 velas de golpe, el EA está en WarmUp)
    ConnectionWatchdog.registerOperationalPing(candles.length > 10);

    // ── VERIFICAR QUE EL SÍMBOLO ESTÁ EN LOS MERCADOS AUTORIZADOS ─────────
    const riskConfig = await BackendCoreService.getRiskConfig();
    if (riskConfig.selectedMarkets.length > 0 && !riskConfig.selectedMarkets.includes(symbol)) {
      // El EA envía historial de un mercado no autorizado — ignorar silenciosamente
      return NextResponse.json({ success: true, blocked: true, reason: 'MARKET_NOT_AUTHORIZED' });
    }

    // ── VERIFICAR MASTER SWITCH PARA INGESTA SILENCIOSA ─────────────────
    const masterSwitch = await BackendCoreService.getMasterSwitch();

    // ↓ ENTREGA AL SISTEMA AUTÓNOMO — Retorna en milisegundos
    // Si masterSwitch = false -> silent = true (no despierta al Motor)
    const resultado = ingestarVelas(symbol, timeframe, candles, !masterSwitch);

    // [NQCL-8] Fire-and-forget al AgenteIngesta — nunca bloquea al EA
    import('@/app/nexus_control/08_historical_engine/agents/AgenteIngesta_Historica')
      .then(m => m.AgenteIngesta_Historica.ingest(symbol, timeframe, candles))
      .catch(() => {});

    return NextResponse.json({
      success:   true,
      symbol:    resultado.symbol,
      timeframe: resultado.timeframe,
      received:  resultado.received,
      stored:    resultado.stored,
    });
  } catch (err: any) {
    console.error("[MT5 HISTORY 500 ERROR]", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
