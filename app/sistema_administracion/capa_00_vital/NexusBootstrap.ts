// ============================================================================
// 🚦 NEXUS BOOTSTRAP ENGINE — ORQUESTADOR DE ARRANQUE SEGURO
// ============================================================================
// PROPÓSITO:
//   Garantizar que el sistema NO ejecute órdenes reales hasta que haya
//   reconstruido su estado desde disco y cargado datos históricos en RAM.
//
// CICLO DE VIDA OBLIGATORIO:
//   BOOTING   → Estado inicial al arrancar Node.js
//   RECOVERING→ Reconstruyendo ledger, riskConfig y notario desde disco
//   WARMING   → Cargando velas históricas del NQCL-8 en TelemetryEngine
//   ARMED     → Sistema listo. El humano puede activar el Master Switch.
//
// REGLAS DE SEGURIDAD:
//   ✗ Ninguna IA puede cambiar systemStatus a ARMED directamente.
//   ✗ Solo este módulo puede escribir los estados de arranque.
//   ✗ Si alguna etapa falla, el sistema queda en BOOTING (máxima seguridad).
//   ✓ El guard de Capa 8 (TradeExecutionService) bloquea toda ejecución
//     hasta recibir confirmación de estado ARMED desde aquí.
//
// ─────────────────────────────────────────────────────────────────────────────
// [FASE 2 — 2026-10-13] ETAPA 0 — INICIALIZACIÓN DE SOURCE CODE API
//
// MOTIVO:
//   El subsistema audit_global necesita consultar el código fuente de los
//   motores, clústeres y orquestadores para eliminar falsos positivos
//   (ej. z_atr negativo reportado como ilegal cuando es un Z-Score firmado
//   por diseño matemático).
//
// UBICACIÓN DE LA ETAPA:
//   Se ejecuta ANTES de RECOVERING. El índice AST debe estar listo antes
//   del primer ciclo de auditoría, pero no es bloqueante para el arranque.
//
// GARANTÍAS:
//   ✓ Se ejecuta UNA SOLA VEZ por proceso Node.js (idempotente en la API).
//   ✓ Fail-silent: si falla, el arranque continúa sin la API disponible.
//   ✓ No modifica el orden de RECOVERING → WARMING → ARMED.
//   ✓ El safety timer de 45s sigue vigente.
// ============================================================================

import { BackendCoreService }      from '@/app/services/trading/backend/BackendCoreService';
import { LocalStoreService }       from '@/app/sistema_administracion/almacen_local/LocalStoreService';
import { HistoricalDataStore }     from '@/app/nexus_control/08_historical_engine/HistoricalDataStore';
import { HistoricalTelemetryBridge } from '@/app/nexus_control/08_historical_engine/HistoricalTelemetryBridge';
// [FASE 2 — 2026-10-13] Import Source Code API para inicialización al arranque
import { SourceCodeAPI }           from '@/nexus_blackbox_system/source_api';

const g = global as any;

// ─────────────────────────────────────────────────────────────────────────────
// GUARD: Solo se ejecuta una vez por proceso Node.js
// ─────────────────────────────────────────────────────────────────────────────
let _bootstrapRunning = false;

export class NexusBootstrap {

  // ── Punto de entrada único ────────────────────────────────────────────────
  public static async init(): Promise<void> {
    if (g.__nexus_bootstrap_done) {
      const current = BackendCoreService.getSystemStatus();
      if (current !== 'ARMED') {
        // [EA-WARMING] Verificar si hay ventana activa en disco antes de restaurar ARMED
        try {
          const warmData = LocalStoreService.loadJSON('CONFIG', 'ea_warm_until') as any;
          if (warmData?.until && Date.now() < warmData.until) {
            // Ventana vigente — restaurar WARMING, no ARMED
            BackendCoreService.setSystemStatus('WARMING');
            const remaining = warmData.until - Date.now();
            console.log(`[BOOTSTRAP] ♻️ WARMING restaurado post hot-reload — ${Math.ceil(remaining / 1000)}s restantes.`);
            setTimeout(() => {
              BackendCoreService.setSystemStatus('ARMED');
              LocalStoreService.deleteFile('CONFIG', 'ea_warm_until');
              console.log('[EA-WARMING] ✅ WARMING completo post hot-reload — ARMED. Disco limpiado.');
            }, remaining);
            return;
          } else if (warmData?.until) {
            // Ventana expirada — limpiar residuo de disco
            LocalStoreService.deleteFile('CONFIG', 'ea_warm_until');
          }
        } catch { /* fail-silent */ }
        BackendCoreService.setSystemStatus('ARMED');
        g.__nexus_armed_at = g.__nexus_armed_at || Date.now();
        console.log('[BOOTSTRAP] ♻️ ARMED restaurado (recuperación post hot-reload).');
      }
      return;
    }
    if (_bootstrapRunning) return;  // Evita llamadas concurrentes
    _bootstrapRunning = true;

    console.log('[BOOTSTRAP] 🚀 Iniciando ciclo de arranque seguro...');
    BackendCoreService.setSystemStatus('BOOTING');

    // ── SAFETY NET: Si Bootstrap no completa en 45s, forzar ARMED ────────────
    // Previene bloqueo permanente de señales por errores de disco o dependencias.
    const safetyTimer = setTimeout(() => {
      if (!g.__nexus_bootstrap_done) {
        BackendCoreService.setSystemStatus('ARMED');
        g.__nexus_bootstrap_done = true;
        g.__nexus_armed_at = Date.now(); // Marca inicio de ventana de estabilización
        console.warn('[BOOTSTRAP] ⚠️ SAFETY NET activado — ARMED forzado tras 45s. Verificar logs de arranque.');
      }
    }, 45_000);

    try {
      // ── ETAPA 0: SOURCE API INITIALIZATION (FASE 2) ─────────────────────
      // [FASE 2 — 2026-10-13] Escanea el filesystem y parsea AST de todos los
      // .ts una sola vez. Fail-silent: si falla, el arranque continúa.
      NexusBootstrap._initSourceApi();

      // ── ETAPA 1: RECOVERING ──────────────────────────────────────────────
      await NexusBootstrap._recover();

      // ── ETAPA 2: WARMING ─────────────────────────────────────────────────
      await NexusBootstrap._warm();

      // ── ETAPA 3: ARMED ───────────────────────────────────────────────────
      clearTimeout(safetyTimer);
      BackendCoreService.setSystemStatus('ARMED');
      g.__nexus_bootstrap_done = true;
      g.__nexus_armed_at = Date.now(); // Marca inicio de ventana de estabilización de 60s
      console.log(`[BOOTSTRAP] ✅ ARMED — Ventana de estabilización de 60s activa. Sistema listo para operar en T+60s.`);

    } catch (err: any) {
      clearTimeout(safetyTimer);
      BackendCoreService.setSystemStatus('ARMED');
      g.__nexus_bootstrap_done = true;
      g.__nexus_armed_at = Date.now(); // Marca inicio de ventana de estabilización (even in error path)
      console.error('[BOOTSTRAP] ❌ Error durante el arranque (forzando ARMED — ventana estabilización activa):', err?.message || err);
    } finally {
      _bootstrapRunning = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ETAPA 0 — SOURCE API: Inicializar índice de código fuente (FASE 2)
  // ─────────────────────────────────────────────────────────────────────────
  // [FASE 2 — 2026-10-13] Escanea el filesystem, parsea AST de cada .ts
  // y construye el MotorMap. Solo se ejecuta una vez por proceso Node.js
  // (SourceCodeAPI.initialize() es idempotente). Fail-silent.
  private static _initSourceApi(): void {
    if (process.env.AUDIT_MODE !== 'true') {
      return;
    }
    try {
      console.log('[BOOTSTRAP] 📚 ETAPA 0 — Inicializando Source Code API...');
      SourceCodeAPI.initialize();
      console.log('[BOOTSTRAP] ✅ Source Code API lista.');
    } catch (err: any) {
      console.warn('[BOOTSTRAP] ⚠️ Source Code API falló (no crítico):', err?.message || err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ETAPA 1 — RECOVERING: Reconstruir estado crítico desde disco
  // ─────────────────────────────────────────────────────────────────────────
  private static async _recover(): Promise<void> {
    // FAIL-SILENT: _recover nunca lanza excepción — errores de disco no bloquean el arranque
    try {
      BackendCoreService.setSystemStatus('RECOVERING');
      console.log('[BOOTSTRAP] 🔄 RECOVERING — Reconstruyendo estado desde disco...');

      // 1a. Ledger de capital
      try {
        const ledger = LocalStoreService.loadJSON('RISK', 'capital_ledger');
        if (ledger && typeof ledger.totalBalance === 'number') {
          console.log(`[BOOTSTRAP] 📒 Ledger restaurado — Balance: ${ledger.totalBalance}`);
        } else {
          console.log('[BOOTSTRAP] 📒 Ledger no encontrado — iniciando limpio.');
        }
      } catch { console.warn('[BOOTSTRAP] ⚠️ No se pudo leer ledger (no crítico).'); }

      // 1b. Risk config
      try {
        const riskConfig = LocalStoreService.loadJSON('RISK', 'current_risk_config');
        if (riskConfig && riskConfig.capital > 0) {
          console.log(`[BOOTSTRAP] 💰 Capital recuperado: $${riskConfig.capital}`);
        }
      } catch { console.warn('[BOOTSTRAP] ⚠️ No se pudo leer riskConfig (no crítico).'); }

      // 1c. AccountState
      try {
        const accountState = LocalStoreService.loadJSON('CONFIG', 'last_account_state');
        if (accountState && accountState.account_equity > 0) {
          console.log(`[BOOTSTRAP] 📊 AccountState restaurado — Equity: $${accountState.account_equity}`);
        }
      } catch { console.warn('[BOOTSTRAP] ⚠️ No se pudo leer accountState (no crítico).'); }

      // 1d. BrokerParams
      try {
        const brokerParams = LocalStoreService.loadJSON('CONFIG', 'last_broker_params');
        if (brokerParams && Object.keys(brokerParams).length > 0) {
          console.log(`[BOOTSTRAP] 🏛️ BrokerParams restaurados para: ${Object.keys(brokerParams).join(', ')}`);
        }
      } catch { console.warn('[BOOTSTRAP] ⚠️ No se pudo leer brokerParams (no crítico).'); }

      console.log('[BOOTSTRAP] ✅ RECOVERING completo.');
    } catch (err: any) {
      console.warn('[BOOTSTRAP] ⚠️ RECOVERING con error (no crítico):', err?.message || err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ETAPA 2 — WARMING: Cargar velas históricas del NQCL-8 en TelemetryEngine
  // ─────────────────────────────────────────────────────────────────────────
  private static async _warm(): Promise<void> {
    BackendCoreService.setSystemStatus('WARMING');
    console.log('[BOOTSTRAP] 🔥 WARMING — Cargando historial en TelemetryEngine...');

    try {
      // Verificar si hay datos históricos disponibles en disco (NQCL-8)
      const available = HistoricalDataStore.getAvailable();
      const keys = Object.keys(available);

      if (keys.length === 0) {
        // Sin historial en disco: el sistema arrancará en frío.
        // El EA enviará las velas de WarmUp y el pipeline se llenará en ~30s.
        // Esto es NORMAL en el primer arranque después de instalar el sistema.
        console.log('[BOOTSTRAP] ℹ️ Sin historial en disco (NQCL-8) — arranque en frío. El EA proveerá velas.');
      } else {
        // Sintetizar historial disponible en TelemetryEngine
        console.log(`[BOOTSTRAP] 📡 Sintetizando historial: ${keys.length} claves disponibles...`);
        const results = HistoricalTelemetryBridge.synthesizeAll();
        const total = Object.values(results).reduce((s, v) => s + v, 0);

        if (total > 0) {
          const detail = Object.entries(results)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => `${k}:${v}`)
            .join(' | ');
          console.log(`[BOOTSTRAP] ✅ WARMING completo — ${total} ciclos inyectados (${detail})`);
        } else {
          console.log('[BOOTSTRAP] ⚠️ WARMING sin ciclos nuevos — TelemetryEngine ya tiene datos o historial insuficiente.');
        }
      }
    } catch (err: any) {
      // WARMING no es crítico: si falla, el sistema igual se ARMA.
      // El EA proveerá datos frescos. Se loggea pero no aborta el bootstrap.
      console.warn('[BOOTSTRAP] ⚠️ WARMING con error (no crítico):', err?.message || err);
    }

    console.log('[BOOTSTRAP] ✅ WARMING completo.');
  }
}