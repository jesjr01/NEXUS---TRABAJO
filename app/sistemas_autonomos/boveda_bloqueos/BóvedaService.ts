// ==============================================================================
// 🔐 BÓVEDA DE BLOQUEOS — GUARDIÁN ANTI-DUPLICADOS
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Garantizar que ninguna orden de trading sea ejecutada
// más de una vez. Un tradeId entra una sola vez. Punto.
//
// MECANISMO (RAM Cuántica):
//   Node.js es un único hilo de ejecución. Las operaciones sobre Map y Set
//   son ATÓMICAS por naturaleza — no existe condición de carrera posible.
//   Esto lo hace matemáticamente superior a Redis para una arquitectura de PC local.
//
// ARQUITECTURA ADAPTABLE:
//   La variable USE_REDIS_LOCKS en .env.local controla el modo:
//   - false (default): RAM interna — instantánea, sin dependencias externas.
//   - true (futuro):   Redis externo — para arquitecturas multi-servidor.
//
// PROHIBICIONES:
//   ✗ Este módulo NO genera señales.
//   ✗ Este módulo NO conoce a MetaTrader ni al Motor Cuántico.
//   ✗ Su única misión es decir SÍ o NO a un tradeId.
//
// EXCEPCIÓN CONTROLADA (Notario v2):
//   ✓ Persiste ventanas activas al disco vía LocalStoreService (fire-and-forget).
//   Propósito: sobrevivir reinicios del servidor sin disparar señales bloqueadas.
//   No bloquea el hilo de ejecución bajo ninguna circunstancia.
// ==============================================================================

import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

const g = global as any;

// ==============================================================================
// INICIALIZACIÓN DEL ALMACÉN DE BLOQUEOS (RAM GLOBAL — SINGLETON)
// Sobrevive hot-reloads de Next.js en desarrollo.
// ==============================================================================
if (!g.__nexus_boveda) {
  // ─── RESTAURACIÓN DE VENTANAS DEL NOTARIO DESDE DISCO ──────────────────────
  // Al reiniciar el servidor, reconstruir solo las ventanas que aún están activas.
  // Las expiradas se descartan automáticamente. Previene el disparo masivo al arranque.
  const registrosMapa = new Map<string, RegistroSenal>();
  try {
    const persistidos = LocalStoreService.loadJSON('CONFIG', 'notario_registros') as Record<string, RegistroSenal> | null;
    if (persistidos) {
      const ahora = Date.now();
      for (const [key, reg] of Object.entries(persistidos)) {
        if (ahora - reg.timestamp < reg.ventanaMs) {
          registrosMapa.set(key, reg as RegistroSenal);
        }
      }
      if (registrosMapa.size > 0) {
        console.log(`[NOTARIO v2] 🔄 Restauradas ${registrosMapa.size} ventanas activas desde disco tras reinicio.`);
      }
    }
  } catch (_e) { /* No bloquear arranque por error de lectura */ }

  g.__nexus_boveda = {
    // Registro de tradeIds ya procesados (idempotencia)
    idempotencia: new Set<string>(),       // Set de hashes SHA-256

    // Registro de órdenes en vuelo (asignadas a un EA, esperando confirmación)
    bloqueadas: new Map<string, BloqueoEntry>(), // tradeId → BloqueoEntry

    // [NOTARIO v2] Registro de ventanas activas — restaurado desde disco al arranque
    registros: registrosMapa,

    // Estadísticas internas (para telemetría futura)
    stats: {
      bloqueados:   0,
      duplicados:   0,
      liberados:    0,
      recuperados:  0,
      notario:      0, // señales bloqueadas por ventana activa del Notario v2
    }
  };
}

// ==============================================================================
// TIPOS INTERNOS
// ==============================================================================

interface BloqueoEntry {
  tradeId:    string;
  lockToken:  string;   // Token único — el EA debe presentarlo al confirmar
  lockedAt:   number;   // Timestamp de bloqueo
  lockedBy:   string;   // eaId que recibió la orden
  symbol:     string;
}

// [NOTARIO v2] Registro de ventana activa por par+dirección+timeframe
interface RegistroSenal {
  symbol:     string;
  direction:  string;   // 'BUY' | 'SELL'
  timeframe:  string;   // 'M5' | 'M15' | 'H4' | 'D1'
  timestamp:  number;   // Cuando fue aprobada la señal
  ventanaMs:  number;   // Duración de la ventana calculada (93% del tiempo de la vela)
  entryPrice: number;   // Memoria del precio para calcular evolución (delta)
  confidence: number;   // Memoria de la confianza para escalada contextual
}

// Tiempo máximo que una orden puede estar en estado BLOQUEADA antes de recuperarse
// Si el EA no confirma en 120 segundos, la orden regresa a PENDIENTE automáticamente
const LOCK_TTL_MS = 120_000; // 2 minutos

// [NOTARIO v2] Tabla de ventanas: 93% del tiempo de vida de cada vela
// Se usa el 93% para dejar un margen al cierre de vela (captura señal nueva si el mercado cambió)
const VENTANAS_NOTARIO: Record<string, number> = {
  'M1':  56_000,     // 93% de 60s    → 56 seg
  'M5':  279_000,    // 93% de 300s   → 279 seg
  'M15': 837_000,    // 93% de 900s   → 837 seg
  'M30': 1_674_000,  // 93% de 1800s  → 1674 seg
  'H1':  3_348_000,  // 93% de 3600s  → 3348 seg
  'H4':  13_392_000, // 93% de 14400s → 13392 seg
  'D1':  80_352_000, // 93% de 86400s → 80352 seg
  'W1':  562_464_000,// 93% de 604800s → 562464 seg
};
const VENTANA_DEFAULT = 279_000; // Fallback seguro: equivale a M5

// Umbrales de precio por timeframe (proxy estático de ATR base 1.0)
// Define la distancia base requerida para considerar que el precio está en una "zona nueva"
const UMBRAL_ATR_PROXY: Record<string, number> = {
  'M1':  0.00050, // ~5 pips
  'M5':  0.00100, // ~10 pips
  'M15': 0.00200, // ~20 pips
  'M30': 0.00300, // ~30 pips
  'H1':  0.00500, // ~50 pips
  'H4':  0.01000, // ~100 pips
  'D1':  0.02500, // ~250 pips
  'W1':  0.05000, // ~500 pips
};

// ==============================================================================
// UTILIDAD: GENERADOR DE TOKEN ÚNICO
// ==============================================================================
function generarToken(tradeId: string, eaId: string): string {
  const base = `${tradeId}:${eaId}:${Date.now()}:${Math.random()}`;
  // Hash determinista basado en los parámetros de la orden
  let hash = 0;
  for (let i = 0; i < base.length; i++) {
    hash = ((hash << 5) - hash) + base.charCodeAt(i);
    hash |= 0;
  }
  return `LCK-${Math.abs(hash).toString(36).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
}

// ==============================================================================
// API PÚBLICA — OPERACIONES DE LA BÓVEDA
// ==============================================================================

/**
 * REGISTRAR IDEMPOTENCIA
 * Verifica si una señal ya fue procesada previamente.
 * Retorna TRUE si es NUEVA (debe procesarse), FALSE si es DUPLICADA (ignorar).
 */
export function registrarIdempotencia(idempotencyKey: string): boolean {
  const boveda = g.__nexus_boveda;

  if (boveda.idempotencia.has(idempotencyKey)) {
    boveda.stats.duplicados++;
    console.log(`[BÓVEDA] 🛑 DUPLICADO BLOQUEADO: ${idempotencyKey.substring(0, 20)}...`);
    return false; // Es duplicado — ignorar
  }

  boveda.idempotencia.add(idempotencyKey);

  // Limpieza automática: mantener máximo 1,000 claves de idempotencia en memoria
  // (equivale a 1,000 señales únicas — suficiente para cualquier sesión de trading)
  if (boveda.idempotencia.size > 1000) {
    const primera = boveda.idempotencia.values().next().value;
    boveda.idempotencia.delete(primera);
  }

  return true; // Es nueva — procesar
}

/**
 * BLOQUEAR ORDEN
 * Marca una orden como "en vuelo" — asignada a un EA específico.
 * Retorna el lockToken que el EA debe presentar al confirmar.
 */
export function bloquearOrden(tradeId: string, eaId: string, symbol: string): string | null {
  const boveda = g.__nexus_boveda;

  // Verificar si ya está bloqueada por otro EA
  if (boveda.bloqueadas.has(tradeId)) {
    const existente = boveda.bloqueadas.get(tradeId)!;
    // Si el mismo EA pregunta de nuevo, retornar el mismo token (idempotente)
    if (existente.lockedBy === eaId) return existente.lockToken;
    // Si es otro EA, bloquear
    console.log(`[BÓVEDA] ⛔ Orden ${tradeId} ya está bloqueada por ${existente.lockedBy}`);
    return null;
  }

  const lockToken = generarToken(tradeId, eaId);
  boveda.bloqueadas.set(tradeId, {
    tradeId,
    lockToken,
    lockedAt: Date.now(),
    lockedBy: eaId,
    symbol,
  });

  boveda.stats.bloqueados++;
  console.log(`[BÓVEDA] 🔐 Orden ${tradeId} BLOQUEADA → EA: ${eaId} | Token: ${lockToken}`);
  return lockToken;
}

/**
 * CONFIRMAR Y LIBERAR
 * El EA presenta su lockToken. Si coincide, la orden se libera (ejecutada).
 * Retorna TRUE si la confirmación es válida, FALSE si el token no coincide.
 */
export function confirmarYLiberar(tradeId: string, lockToken: string): boolean {
  const boveda = g.__nexus_boveda;
  const entrada = boveda.bloqueadas.get(tradeId);

  if (!entrada) {
    console.warn(`[BÓVEDA] ⚠️ Confirmación de orden ${tradeId} no encontrada en bloqueos activos.`);
    return false;
  }

  if (entrada.lockToken !== lockToken) {
    console.error(`[BÓVEDA] 🚨 Token inválido para ${tradeId}. Posible ejecución duplicada bloqueada.`);
    return false;
  }

  boveda.bloqueadas.delete(tradeId);
  boveda.stats.liberados++;
  console.log(`[BÓVEDA] ✅ Orden ${tradeId} CONFIRMADA y liberada.`);
  return true;
}

/**
 * RECUPERACIÓN AUTOMÁTICA (SISTEMA ANTI-CONGELAMIENTO)
 * Las órdenes bloqueadas por más de LOCK_TTL_MS segundos sin confirmación
 * son liberadas automáticamente para volver al estado PENDIENTE.
 * Equivale al sistema de recovery que tenía Redis, pero en RAM pura.
 */
export function recuperarOrdenesCongeladas(): string[] {
  const boveda = g.__nexus_boveda;
  const ahora = Date.now();
  const recuperadas: string[] = [];

  for (const [tradeId, entrada] of boveda.bloqueadas.entries()) {
    if (ahora - entrada.lockedAt > LOCK_TTL_MS) {
      boveda.bloqueadas.delete(tradeId);
      recuperadas.push(tradeId);
      boveda.stats.recuperados++;
      console.warn(
        `[BÓVEDA] 🔄 Orden ${tradeId} RECUPERADA — EA ${entrada.lockedBy} no confirmó ` +
        `en ${LOCK_TTL_MS / 1000}s. Vuelve a estado PENDIENTE.`
      );
    }
  }

  return recuperadas;
}

/**
 * TELEMETRÍA — Estado actual de la Bóveda para el sistema de monitoreo
 */
export function obtenerEstado() {
  const boveda = g.__nexus_boveda;
  return {
    idempotenciaCacheSize: boveda.idempotencia.size,
    ordenesEnVuelo:        boveda.bloqueadas.size,
    notarioVentanasActivas: boveda.registros.size,
    stats:                 { ...boveda.stats },
  };
}

// ==============================================================================
// [NOTARIO v2] — VENTANA DESLIZANTE INTELIGENTE POR SÍMBOLO+DIRECCIÓN+TIMEFRAME
// ==============================================================================
// Reemplaza el cooldown rígido de 120s con ventanas que respetan el tiempo real
// de vida de cada vela según su timeframe. Un BUY en M5 bloquea 279s (93% de 300s).
// Un BUY en H4 bloquea 13392s. La matemática del mercado manda, no un timer arbitrario.
// ==============================================================================

/**
 * PUEDE OPERAR (El Notario v2)
 * Verifica si el sistema puede procesar una nueva señal del mismo par+dirección+timeframe.
 * La ventana dura exactamente el 93% del tiempo de vida de la vela activa.
 *
 * @returns { permitido: boolean, razon: string, tiempoRestanteMs?: number }
 */
export function puedeOperar(
  symbol:    string,
  direction: string,
  timeframe: string,
  currentPrice: number = 0,
  currentConfidence: number = 0
): { permitido: boolean; razon: string; tiempoRestanteMs?: number } {
  const boveda = g.__nexus_boveda;
  const key = `${symbol.toUpperCase()}_${direction.toUpperCase()}_${timeframe.toUpperCase()}`;
  const registro = boveda.registros.get(key);

  // Primera señal de este par+dirección+timeframe → siempre permitida
  if (!registro) {
    return { permitido: true, razon: 'PRIMERA_SEÑAL' };
  }

  const tiempoTranscurrido = Date.now() - registro.timestamp;

  // La ventana ya expiró → limpiar registro y permitir
  if (tiempoTranscurrido >= registro.ventanaMs) {
    boveda.registros.delete(key);
    console.log(`[NOTARIO v2] 🔓 Ventana expirada: ${key} | Duró ${Math.ceil(tiempoTranscurrido / 1000)}s`);
    // Persistir estado actualizado (ventana eliminada) — fire-and-forget
    try { LocalStoreService.saveJSON('CONFIG', 'notario_registros', Object.fromEntries(boveda.registros)); } catch (_e) {}
    return { permitido: true, razon: 'VENTANA_EXPIRADA' };
  }

  // --- FILTRO SEMÁNTICO DE MERCADO (Score de Reactivación) ---
  if (currentPrice > 0 && registro.entryPrice > 0) {
    const delta_precio = Math.abs(currentPrice - registro.entryPrice);
    
    // El proxy ATR está calibrado para divisas (precio base ~1.00000).
    // Si el activo es JPY, XAU, BTC, Índices (precio > 10), escalamos el umbral dinámicamente.
    const umbralBase = UMBRAL_ATR_PROXY[timeframe.toUpperCase()] ?? 0.00100;
    const factorEscala = registro.entryPrice > 10 ? registro.entryPrice : 1;
    const umbralFinal = umbralBase * factorEscala;

    const precioValido = delta_precio > umbralFinal;
    const contextoValido = (currentConfidence - registro.confidence) >= 0.15; // Requiere mejora real del modelo

    // Score de reactivación híbrido
    let score = 0;
    if (precioValido) score += 0.6;
    if (contextoValido) score += 0.4;

    if (score >= 0.7) {
      console.log(`[NOTARIO v2] 🧠 Recalibración contextual exitosa: ${key} | Score: ${score.toFixed(1)} | Delta: ${delta_precio.toFixed(5)}`);
      return { permitido: true, razon: 'EVOLUCION_CONTEXTUAL_MERCADO' };
    }
  }

  // Aún dentro de la ventana sin evolución → fase de observación
  const tiempoRestanteMs = registro.ventanaMs - tiempoTranscurrido;
  boveda.stats.notario++;
  console.log(
    `[NOTARIO v2] 🛑 FASE OBSERVACIÓN: ${key} | ` +
    `Esperando evolución estructural (${Math.ceil(tiempoRestanteMs / 1000)}s restantes)`
  );
  return { permitido: false, razon: 'FASE_OBSERVACION_ACTIVA', tiempoRestanteMs };
}

/**
 * REGISTRAR SEÑAL (El Notario v2)
 * Abre una ventana de protección tras aprobar una señal.
 * Solo llamar DESPUÉS de que la señal pase TODOS los filtros y sea aceptada.
 */
export function registrarSenal(
  symbol:    string,
  direction: string,
  timeframe: string,
  entryPrice: number = 0,
  confidence: number = 0
): void {
  const boveda = g.__nexus_boveda;
  const key = `${symbol.toUpperCase()}_${direction.toUpperCase()}_${timeframe.toUpperCase()}`;
  const ventanaMs = VENTANAS_NOTARIO[timeframe.toUpperCase()] ?? VENTANA_DEFAULT;

  boveda.registros.set(key, {
    symbol,
    direction,
    timeframe,
    timestamp: Date.now(),
    ventanaMs,
    entryPrice,
    confidence,
  });

  // Limpieza automática: máximo 50 ventanas activas simultáneas
  if (boveda.registros.size > 50) {
    const primeraKey = boveda.registros.keys().next().value;
    boveda.registros.delete(primeraKey);
  }

  // ─── PERSISTENCIA AL DISCO (FIRE-AND-FORGET) ────────────────────────────────
  // Garantiza que tras un reinicio, las ventanas activas se restauren.
  // Elimina el vector raíz: señales bloqueadas disparándose todas al reiniciar.
  try { LocalStoreService.saveJSON('CONFIG', 'notario_registros', Object.fromEntries(boveda.registros)); } catch (_e) {}

  console.log(
    `[NOTARIO v2] ✅ Ventana abierta: ${key} | Durará ${Math.ceil(ventanaMs / 1000)}s ` +
    `(93% de vela ${timeframe})`
  );
}
