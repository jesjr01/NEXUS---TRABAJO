// ==============================================================================
// 📡 NEXUS RECEPCIONISTA SERVICE — SISTEMA AUTÓNOMO DE INGESTA DE VELAS
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Recibir el paquete bruto de MetaTrader 5,
// fusionarlo con la RAM, y disparar la alerta al Motor Cuántico.
//
// PROHIBICIONES ESTRICTAS:
//   ✗ Este servicio NO escribe en el disco duro.
//   ✗ Este servicio NO calcula riesgo ni matemáticas de trading.
//   ✗ Este servicio NO atiende la lógica de respuesta HTTP (eso es la ruta).
//   ✗ Este servicio NO lee archivos del disco para inicializarse.
//
// FLUJO: MT5 → [API recibe] → RecepcionistaService → RAM → Motor Cuántico
//        Todo en milisegundos. Node.js jamás se congela por esta causa.
//
// [REPARACIÓN 2026-10-06] SEPARACIÓN DE CANALES RAM:
//   - __nexus_ohlcv_store          → canal EN VIVO (con vela viva) — UI / monitoreo
//   - __nexus_ohlcv_store_closed   → canal ANALÍTICO (solo cerradas) — pipeline
//   El MotorController debe leer SOLO del canal analítico.
// ==============================================================================

type OHLCVCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export interface ResultadoIngesta {
  symbol: string;
  timeframe: string;
  received: number;
  stored: number;
  key: string;
}

// ==============================================================================
// BUZÓN CENTRAL DE RAM — Compartido con la API (GET lo lee, POST lo escribe)
// ==============================================================================
const g = global as any;

function getStore(): Map<string, OHLCVCandle[]> {
  if (!g.__nexus_ohlcv_store) {
    g.__nexus_ohlcv_store = new Map<string, OHLCVCandle[]>();
  }
  return g.__nexus_ohlcv_store as Map<string, OHLCVCandle[]>;
}

function getPingStore(): Map<string, number> {
  if (!g.__nexus_last_ping_store) {
    g.__nexus_last_ping_store = new Map<string, number>();
  }
  return g.__nexus_last_ping_store as Map<string, number>;
}

// ═══ CAMBIO 1.A — CANAL ANALÍTICO (SIN VELA VIVA) ═══
// Separación de responsabilidades:
//   __nexus_ohlcv_store           → canal en vivo (con vela viva) — para UI y monitoreo
//   __nexus_ohlcv_store_closed    → canal analítico (solo cerradas) — para el pipeline
// El MotorController debe leer SOLO del canal analítico. La vela viva nunca entra al pipeline.
function getAnalyticalStore(): Map<string, OHLCVCandle[]> {
  if (!g.__nexus_ohlcv_store_closed) {
    g.__nexus_ohlcv_store_closed = new Map<string, OHLCVCandle[]>();
  }
  return g.__nexus_ohlcv_store_closed as Map<string, OHLCVCandle[]>;
}
// ═══ FIN CAMBIO 1.A ═══

const MAX_CANDLES = 10000;

// ==============================================================================
// FUNCIÓN PRINCIPAL — El único punto de entrada del sistema
// ==============================================================================

export function ingestarVelas(
  symbolRaw: string,
  timeframeRaw: string,
  candles: OHLCVCandle[],
  silent: boolean = false
): ResultadoIngesta {
  const store    = getStore();
  const pingStore = getPingStore();

  // 1. LIMPIEZA DE SÍMBOLO (elimina caracteres de broker como #, .m)
  const cleanSymbol = symbolRaw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

  // [CANONICAL MAP] Traduce alias del broker al nombre interno de Nexus
  // Previene bloqueos silenciosos por mismatch entre nombre del broker y selectedMarkets
  const CANONICAL_MAP: Record<string, string> = {
    'GOLD':   'XAUUSD',
    'XAUUSD': 'XAUUSD',
    'BTC':    'BTCUSD',
    'BTCUSD': 'BTCUSD',
    'US500':  'SP500',
    'SPX':    'SP500',
    'SPX500': 'SP500',
    'SP500':  'SP500',
    'EURUSD': 'EURUSD',
    'EUR':    'EURUSD',
    'GBPUSD': 'GBPUSD',
    'GBP':    'GBPUSD',
  };
  const canonicalSymbol = CANONICAL_MAP[cleanSymbol] || cleanSymbol;
  const timeframe        = timeframeRaw.toUpperCase();
  const key              = `${canonicalSymbol}:${timeframe}`;

  // 2. FUSIÓN + DEDUPLICACIÓN POR TIEMPO (Delta Sync)
  const existing = store.get(key) ?? [];
  const merged   = [...existing, ...candles];
  const byTime   = new Map<number, OHLCVCandle>();
  for (const c of merged) {
    byTime.set(c.time, c); // La vela más reciente gana ante duplicado de tiempo
  }

  // 3. ORDENAMIENTO CRONOLÓGICO + CAP DE CAPACIDAD
  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  const stored = sorted.slice(-MAX_CANDLES);

  // 4. INYECCIÓN EN BUZÓN DE RAM (operación instantánea)
  store.set(key, stored);                            // Canal en vivo — CON vela viva
  pingStore.set(key, Date.now());                    // Sello de vida: marca que el EA está activo

  // ═══ CAMBIO 1.B — CANAL ANALÍTICO SIN VELA VIVA ═══
  // Guardar además en el canal analítico SIN la última vela (la viva).
  // Este es el ÚNICO canal que el MotorController leerá.
  const velasCerradasParaStore = stored.slice(0, -1);
  if (velasCerradasParaStore.length > 0) {
    getAnalyticalStore().set(key, velasCerradasParaStore);
  }
  // ═══ FIN CAMBIO 1.B ═══

  // 5. DISPARO AL MOTOR CUÁNTICO (VISIÓN 2 - VELA CERRADA)
  if (!silent) {
    const ultimaVela = stored[stored.length - 1];

    // Estado global persistente (sobrevive hot-reloads)
    const gAny = globalThis as any;
    if (!gAny.__nexus_last_dispatched) {
      gAny.__nexus_last_dispatched = new Map<string, number>();
    }
    const ultimaDisparada = gAny.__nexus_last_dispatched.get(key);

    // Detección de vela nueva por TIMESTAMP de MT5 (timezone-safe).
    // Cuando MT5 envía una vela con time distinto al último dispatched,
    // significa que la vela anterior acaba de cerrar.
    const esVelaNueva = (ultimaVela.time !== ultimaDisparada);

    if (esVelaNueva) {
      gAny.__nexus_last_dispatched.set(key, ultimaVela.time);

      // VISIÓN 2: el array `velasCerradasParaStore` ya fue calculado arriba (CAMBIO 1.B).
      // Se reutiliza para evitar doble slice y garantizar coherencia.
      const velasCerradas = velasCerradasParaStore;

      // Sanity check: mínimo de velas para que los motores funcionen.
      if (velasCerradas.length >= 30) {
        console.log(`[VISIÓN 2] ✅ Vela ${timeframe} cerrada (${ultimaVela.time}). Disparando pipeline con ${velasCerradas.length} velas cerradas.`);
        import('@/app/services/trading/backend/DemonioClonHFT')
          .then(mod => mod.DemonioClonHFT.procesarVelas(canonicalSymbol, timeframe, velasCerradas))
          .catch(e => console.error('[RECEPCIONISTA] Fallo al despertar al Motor Cuántico:', e));
      } else {
        console.warn(`[VISIÓN 2] ⚠️ Insuficientes velas cerradas (${velasCerradas.length}). Skipping.`);
      }
    }
    // Si esVelaNueva = false → misma vela viva → NO disparar. El pipeline no corre.
  }

  // 6. RETORNA RESULTADO PURO (la API solo necesita esto para responder HTTP)
  return {
    symbol:    canonicalSymbol,
    timeframe,
    received:  candles.length,
    stored:    stored.length,
    key,
  };
}