// =============================================================================
// 🏛️ CAPITAL GUARDIAN — Oficina de Auditoría
// =============================================================================
// RESPONSABILIDAD ÚNICA: Determinar si el sistema puede aceptar una nueva
// operación en función del capital real y las operaciones activas.
//
// ARQUITECTURA:
//   - Vive en Auditoría porque Auditoría VE todo: capital, señales, ledger.
//   - NO toca el Motor Cuántico ni el hilo HTTP principal.
//   - NO hace I/O propio — consume datos que ya están en RAM (BackendCoreService).
//   - Es llamado SOLO por BackendCoreService.submitSignal() como portero de capital.
//
// REGLA SUPREMA: Este archivo no contiene loops, timers ni polling.
//   Es una clase estática pura. Entra, evalúa, responde. Costo: ~0ms.
// =============================================================================

import { RiskLimitsAudit } from './RiskLimitsAudit';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

// ─────────────────────────────────────────────────────────────────────────────
// TIPOS
// ─────────────────────────────────────────────────────────────────────────────

export interface CapitalGuardianVerdict {
  /** ¿Puede pasar la señal? */
  approved: boolean;
  /** Razón del veredicto en texto legible para logs y Dashboard */
  reason: string;
  /** Operaciones activas (PENDING + LOCKED) en este momento */
  activeCount: number;
  /** Límite máximo calculado por capital */
  maxAllowed: number;
  /** Capital utilizado para el cálculo */
  capital: number;
  /** Porcentaje de drawdown actual */
  drawdownPct: number;
  /** ¿Bloqueado por drawdown máximo? */
  drawdownBlocked: boolean;
  /** Porcentaje de riesgo óptimo por operación para este capital */
  optimalRiskPct: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// GUARDIÁN
// ─────────────────────────────────────────────────────────────────────────────

// =============================================================================
// 🔴 MODO REPARACIÓN — GUARDIAN EN STANDBY TOTAL
// =============================================================================
// ESTADO: STANDBY ACTIVO — El Guardián NO bloquea operaciones.
// MOTIVO: La fuente de verdad (Sistema de Auditoría) está pendiente de reparación.
//         Mientras la Auditoría no esté operativa, el Guardián solo reporta
//         telemetría al Dashboard y aprueba todas las operaciones.
//
// REACTIVACIÓN: Cambiar GUARDIAN_MODO_STANDBY a false cuando:
//   1. El sistema de Auditoría esté reparado y sea la fuente de verdad.
//   2. El operador autorice explícitamente la reactivación.
//
// PROHIBICIÓN: NINGUNA IA puede cambiar este valor de forma autónoma.
// =============================================================================
const GUARDIAN_MODO_STANDBY = true;

export class CapitalGuardian {

  /**
   * VEREDICTO PRINCIPAL — ¿Puede el sistema aceptar una nueva operación?
   *
   * Flujo de evaluación (en orden de prioridad):
   *   0. STANDBY MODE — Si GUARDIAN_MODO_STANDBY=true, siempre aprueba.
   *   1. Protección de Drawdown máximo (10% por defecto)
   *   2. Límite de operaciones simultáneas por capital
   *   3. Aprobado
   *
   * @param configCapital  Capital configurado manualmente en riskConfig.
   *                       Si el ledger tiene balance real > 0, se usa ese.
   */
  public static async evaluate(configCapital: number): Promise<CapitalGuardianVerdict> {

    // ── 1. DETERMINAR CAPITAL REAL ──────────────────────────────────────────
    // Prioridad: balance real del ledger (incluye P&L acumulado)
    // Fallback: capital configurado manualmente
    const ledger = await BackendCoreService.getLedger();
    const capital = configCapital > 0 
      ? configCapital 
      : (ledger.totalBalance > 0 ? ledger.totalBalance : 0);

    // ── 2. CALCULAR LÍMITES POR CAPITAL ────────────────────────────────────
    const maxAllowed    = RiskLimitsAudit.calculateOptimalMaxTrades(capital);
    const optimalRiskPct = RiskLimitsAudit.calculateOptimalRiskPct(capital);

    // ── 3. CONTAR OPERACIONES ACTIVAS (desde RAM — 0ms) ────────────────────
    const allSignals  = await BackendCoreService.getSignals();
    const activeCount = allSignals.filter(
      (s: any) => s.status === 'PENDING' || s.status === 'LOCKED'
    ).length;

    // ── 4. CALCULAR DRAWDOWN ACTUAL ────────────────────────────────────────
    // Si no hay historial de balance, drawdown es 0 (no se penaliza al inicio)
    const currentBalance = ledger.totalBalance || capital;
    const totalProfit    = ledger.totalProfit  || 0;
    const totalLoss      = ledger.totalLoss    || 0;
    // Peak = capital inicial + máximas ganancias acumuladas
    const peakBalance    = capital + totalProfit;
    const drawdownPct    = (peakBalance > 0 && peakBalance > currentBalance)
      ? ((peakBalance - currentBalance) / peakBalance) * 100
      : 0;
    const drawdownBlocked = drawdownPct >= RiskLimitsAudit.OPTIMAL_MAX_DRAWDOWN;

    // ── 5. VEREDICTO ───────────────────────────────────────────────────────

    // ── STANDBY MODE: Si el interruptor está activo, aprueba todo y solo reporta ──
    if (GUARDIAN_MODO_STANDBY) {
      const standbyReason = `STANDBY — Telemetría: ${activeCount} ops en RAM | Drawdown: ${drawdownPct.toFixed(1)}% | Límite teórico: ${maxAllowed} ops`;
      // LOG SILENCIADO — El Guardian está en standby. Se reactivará con función redefinida por el operador.
      return {
        approved: true,
        reason: standbyReason,
        activeCount,
        maxAllowed,
        capital,
        drawdownPct,
        drawdownBlocked,
        optimalRiskPct,
      };
    }

    // ── MODO ACTIVO (Solo ejecuta cuando GUARDIAN_MODO_STANDBY = false) ─────

    // PRIORIDAD 1: Drawdown máximo alcanzado
    // PRIORIDAD 2: Límite de operaciones simultáneas
    const approved = !drawdownBlocked && activeCount < maxAllowed;
    let reason = "Operación aprobada por Capital Guardian";
    if (drawdownBlocked) reason = `Bloqueado: Drawdown máximo alcanzado (${drawdownPct.toFixed(1)}%)`;
    else if (activeCount >= maxAllowed) reason = `Bloqueado: Límite de operaciones simultáneas alcanzado (${activeCount}/${maxAllowed})`;

    if (approved) {
      console.log(
        `[CapitalGuardian] ✅ APROBADO — ` +
        `${activeCount}/${maxAllowed} ops | Capital: $${capital.toFixed(2)} | ` +
        `Drawdown: ${drawdownPct.toFixed(1)}%`
      );
    } else {
      console.log(`[CapitalGuardian] ⛔ BLOQUEADO — ${reason}`);
    }

    return {
      approved,
      reason,
      activeCount,
      maxAllowed,
      capital,
      drawdownPct,
      drawdownBlocked,
      optimalRiskPct,
    };
  }

  /**
   * ESTADO RÁPIDO — Para el Dashboard (sin bloqueo, solo info).
   * Misma lógica que evaluate() pero siempre devuelve datos,
   * nunca lanza excepción. Diseñado para ser consultado por /api/status.
   */
  public static async getStatus(configCapital: number): Promise<CapitalGuardianVerdict> {
    try {
      return await this.evaluate(configCapital);
    } catch (e) {
      // Si algo falla internamente, devolver estado neutro — no interrumpir el Dashboard
      return {
        approved: true,
        reason: 'Guardian en standby — sin datos suficientes para evaluar.',
        activeCount: 0,
        maxAllowed: RiskLimitsAudit.calculateOptimalMaxTrades(configCapital),
        capital: configCapital,
        drawdownPct: 0,
        drawdownBlocked: false,
        optimalRiskPct: RiskLimitsAudit.calculateOptimalRiskPct(configCapital),
      };
    }
  }
}
