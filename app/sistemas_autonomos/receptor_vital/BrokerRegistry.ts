import fs from 'fs';
import path from 'path';
import { getNexusDataDir } from '@/app/lib/nexus-paths';

// ==============================================================================
// 🏦 BROKER REGISTRY — Gestor Global del Broker Activo
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Mantener en RAM cuál broker está conectado actualmente.
// Lee/escribe ACTIVE_BROKER.json en disco como respaldo persistente.
//
// REGLAS DE USO:
//   ✅ Llamar setActiveBroker() cuando llega un reporte del broker (intel/admin).
//   ✅ Llamar getActiveBroker() para obtener el nombre del broker sin importar el módulo.
//   ✅ Llamar getBrokerDir(subcarpeta) para rutas dinámicas al bunker del broker activo.
//   ❌ NUNCA hardcodear 'XM_Global_Limited' en rutas de tickets o estado.
//
// FALLBACK: Si no hay broker en RAM ni en disco → usa 'XM_Global_Limited' (compatibilidad)
// ==============================================================================

const DATA_DIR        = getNexusDataDir();
const BUNKER_BASE     = path.join(DATA_DIR, 'brokers_admin');
const ACTIVE_FILE     = path.join(BUNKER_BASE, 'ACTIVE_BROKER.json');
const DEFAULT_BROKER  = 'XM_Global_Limited';

// Brokers que NO son carpetas de broker real (ignorar en enumeración)
const SKIP_DIRS = new Set(['ticks_mercado', 'NEXUS_DEFAULT_BROKER']);

// ──────────────────────────────────────────────────────────────────────────────
// RAM global — compartida en toda la instancia de Node.js
// ──────────────────────────────────────────────────────────────────────────────
const g = global as any;
if (!g.__nexus_active_broker) {
  // Intenta recuperar del disco al primer arranque
  g.__nexus_active_broker = _leerBrokerDeDisco() || DEFAULT_BROKER;
}

// ──────────────────────────────────────────────────────────────────────────────
// Helpers internos (no exportados)
// ──────────────────────────────────────────────────────────────────────────────
function _leerBrokerDeDisco(): string | null {
  try {
    if (!fs.existsSync(ACTIVE_FILE)) return null;
    const raw  = fs.readFileSync(ACTIVE_FILE, 'utf-8');
    const data = JSON.parse(raw.trim());
    if (data?.brokerName && typeof data.brokerName === 'string' && data.brokerName.length > 0) {
      return data.brokerName;
    }
    return null;
  } catch {
    return null;
  }
}

function _escribirBrokerEnDisco(brokerName: string): void {
  // Fire-and-forget — no bloquear el hilo vital
  try {
    fs.mkdirSync(BUNKER_BASE, { recursive: true });
    const payload = JSON.stringify({ brokerName, updatedAt: Date.now() }, null, 2);
    fs.writeFileSync(ACTIVE_FILE, payload, 'utf-8');
  } catch (err: any) {
    console.warn(`[BrokerRegistry] No se pudo escribir ACTIVE_BROKER.json: ${err?.message}`);
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// API Pública
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Registra el broker activo en RAM y persiste en ACTIVE_BROKER.json.
 * Llama a este método cuando el EA envía su nombre de broker.
 */
export function setActiveBroker(brokerName: string): void {
  if (!brokerName || typeof brokerName !== 'string') return;
  const sanitizado = brokerName.trim().replace(/[^a-zA-Z0-9_\- ]/g, '_').replace(/\s+/g, '_');
  if (!sanitizado) return;

  const anterior = g.__nexus_active_broker;
  g.__nexus_active_broker = sanitizado;
  // También mantener el global legacy por compatibilidad con código antiguo
  g.__nexus_real_broker_name = sanitizado;

  if (anterior !== sanitizado) {
    console.log(`[BrokerRegistry] 🔄 Broker cambiado: ${anterior} → ${sanitizado}`);
  }

  // Persistir de forma asíncrona (sin await para no bloquear)
  setImmediate(() => _escribirBrokerEnDisco(sanitizado));
}

/**
 * Devuelve el nombre del broker activo desde RAM.
 * Siempre retorna un string — nunca null ni undefined.
 */
export function getActiveBroker(): string {
  return (g.__nexus_active_broker as string) || DEFAULT_BROKER;
}

/**
 * Construye la ruta absoluta a una subcarpeta del bunker del broker activo.
 * Ejemplo: getBrokerDir('tickets_cierre') → ...brokers_admin/XM_Global_Limited/tickets_cierre
 */
export function getBrokerDir(subcarpeta: string): string {
  const broker = getActiveBroker();
  return path.join(BUNKER_BASE, broker, subcarpeta);
}

/**
 * Enumera todos los brokers reales disponibles en disco (excluye carpetas de sistema).
 */
export function listarBrokersDisponibles(): string[] {
  try {
    if (!fs.existsSync(BUNKER_BASE)) return [];
    return fs.readdirSync(BUNKER_BASE, { withFileTypes: true })
      .filter(d => d.isDirectory() && !SKIP_DIRS.has(d.name))
      .map(d => d.name);
  } catch {
    return [];
  }
}

/**
 * Devuelve el contenido de ACTIVE_BROKER.json (para endpoints de diagnóstico).
 */
export function getActiveBrokerInfo(): { brokerName: string; source: 'RAM' | 'DEFAULT' } {
  const brokerName = getActiveBroker();
  return {
    brokerName,
    source: brokerName === DEFAULT_BROKER ? 'DEFAULT' : 'RAM',
  };
}
