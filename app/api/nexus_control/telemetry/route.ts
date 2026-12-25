// ============================================================================
// API — /api/nexus_control/telemetry
// ============================================================================
// Endpoint de consulta del sistema de Telemetría NQCL-5.
// Permite al dashboard y sistemas internos consultar el estado en tiempo real.
//
// GET /api/nexus_control/telemetry?market=XAUUSD&limit=100  → historial de ciclos
// GET /api/nexus_control/telemetry?action=health            → health scores de los 5 mercados
// GET /api/nexus_control/telemetry?action=drift&market=X    → drift PSI por mercado
// GET /api/nexus_control/telemetry?action=anomalies         → anomalías activas
// GET /api/nexus_control/telemetry?action=snapshot&market=X → snapshot completo
// GET /api/nexus_control/telemetry?action=status            → estado global del sistema
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { TelemetryEngine }           from '@/app/nexus_control/05_telemetry/TelemetryEngine';
import { AgenteTelemetry_Observer }  from '@/app/nexus_control/05_telemetry/agents/AgenteTelemetry_Observer';
import { DriftDetector }             from '@/app/nexus_control/05_telemetry/DriftDetector';
import { ConfidenceDecayMonitor }    from '@/app/nexus_control/05_telemetry/ConfidenceDecayMonitor';
import { AnomalyDetector }           from '@/app/nexus_control/05_telemetry/AnomalyDetector';
import { HealthScoreCalculator }     from '@/app/nexus_control/05_telemetry/HealthScoreCalculator';

const MARKETS = ['XAUUSD', 'EURUSD', 'BTCUSD', 'GBPUSD', 'SP500'];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'history';
    const market = searchParams.get('market')?.toUpperCase() ?? '';
    const limit  = Math.min(parseInt(searchParams.get('limit') ?? '100'), 500);

    switch (action) {

      // ── Historial de ciclos por mercado ────────────────────────────────
      case 'history': {
        const cycles = TelemetryEngine.getHistory(market || undefined, limit);
        const stats  = market ? TelemetryEngine.getStats(market, limit) : null;
        return NextResponse.json({
          ok: true, action: 'history', market: market || 'ALL',
          count: cycles.length,
          stats,
          cycles,
        });
      }

      // ── Health scores de los 5 mercados ───────────────────────────────
      case 'health': {
        const healthReports = (market ? [market] : MARKETS).map(m =>
          HealthScoreCalculator.calculate(m, 100)
        );
        const systemHealth = healthReports.reduce((s, r) => s + r.scores.global, 0) / healthReports.length;
        return NextResponse.json({
          ok: true, action: 'health',
          systemHealth: Math.round(systemHealth),
          markets: healthReports,
        });
      }

      // ── Drift PSI por mercado ─────────────────────────────────────────
      case 'drift': {
        const driftReports = (market ? [market] : MARKETS).map(m =>
          DriftDetector.detect(m)
        );
        const hasActiveDrift = driftReports.some(r => r.driftDetected);
        return NextResponse.json({
          ok: true, action: 'drift',
          hasActiveDrift,
          reports: driftReports,
        });
      }

      // ── Decay de confianza ────────────────────────────────────────────
      case 'decay': {
        const decayReports = (market ? [market] : MARKETS).map(m =>
          ConfidenceDecayMonitor.monitor(m)
        );
        return NextResponse.json({
          ok: true, action: 'decay',
          hasActiveDecay: decayReports.some(r => r.decayDetected),
          reports: decayReports,
        });
      }

      // ── Anomalías activas en todos los mercados ───────────────────────
      case 'anomalies': {
        const scanResults = (market ? [market] : MARKETS).map(m =>
          AnomalyDetector.scan(m)
        );
        const allAnomalies = scanResults.flatMap(r => r.anomalies);
        return NextResponse.json({
          ok: true, action: 'anomalies',
          totalAnomalies: allAnomalies.length,
          hasAnomalies:   allAnomalies.length > 0,
          byMarket:       scanResults,
        });
      }

      // ── Snapshot completo de un mercado ───────────────────────────────
      case 'snapshot': {
        if (!market) {
          return NextResponse.json({ ok: false, error: 'market requerido para snapshot' }, { status: 400 });
        }
        const snapshot = AgenteTelemetry_Observer.getMarketSnapshot(market);
        return NextResponse.json({ ok: true, action: 'snapshot', market, ...snapshot });
      }

      // ── Estado global del sistema NQCL-5 ─────────────────────────────
      case 'status': {
        const observerStatus = AgenteTelemetry_Observer.getStatus();
        const healthSummary  = MARKETS.map(m => ({
          market: m,
          health: HealthScoreCalculator.getGlobalScore(m),
          lastCycle: TelemetryEngine.getLastCycle(m)?.timestamp ?? null,
        }));
        return NextResponse.json({
          ok: true, action: 'status',
          isActive:        observerStatus.isActive,
          totalCycles:     observerStatus.totalCycles,
          cyclesByMarket:  observerStatus.cyclesByMarket,
          systemHealth:    Math.round(healthSummary.reduce((s, r) => s + r.health, 0) / healthSummary.length),
          markets:         healthSummary,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }

  } catch (error) {
    console.error('[NQCL-5 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno del servidor' }, { status: 500 });
  }
}
