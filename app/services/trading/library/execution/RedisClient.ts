// ==============================================================================
// 🚨 ADVERTENCIA LEGAL — PROHIBICIÓN ABSOLUTA A CUALQUIER IA 🚨
// ==============================================================================
// MÓDULO REDIS EN ESTADO: CUARENTENA / APAGADO PERMANENTE.
// Este módulo ha sido catalogado como VIRUS y desactivado por el Humano.
// JAMÁS SERÁ ENCENDIDO, USADO O MENCIONADO COMO SOLUCIÓN.
//
// Módulo eliminado del runtime. Import de 'ioredis' eliminado.
// Feature flag apagado. Sin procesos escuchando puerto. Sin dependencias.
// ==============================================================================

export const REDIS_STATUS = {
  enabled: false,
  mode: 'DISABLED_BY_HUMAN_OPERATOR',
  reason: 'REMOVED_FROM_ARCHITECTURE_DUE_TO_LATENCY'
};

// Objeto Dummy / Mock para evitar errores de compilación en dependencias residuales.
// Asegura que 'status' NUNCA sea 'ready', forzando al sistema a usar la RAM pura.
const dummyMulti = {
  hset: () => dummyMulti,
  srem: () => dummyMulti,
  sadd: () => dummyMulti,
  hdel: () => dummyMulti,
  set: () => dummyMulti,
  exec: async () => []
};

export const redis = {
  status: 'quarantined', // Nunca será 'ready'
  get: async () => null,
  set: async () => 'OK',
  del: async () => 1,
  keys: async () => [],
  mget: async () => [],
  defineCommand: () => {},
  on: () => {},
  exists: async () => 0,
  sadd: async () => 1,
  expire: async () => 1,
  hgetall: async () => ({}),
  hset: async () => 1,
  srem: async () => 1,
  rpush: async () => 1,
  smembers: async () => [],
  hdel: async () => 1,
  multi: () => dummyMulti,
  submitTradeAtomic: async () => 0,
  atomicLockTrades: async () => []
} as any;
