// ============================================================================
// API — /api/nexus_control/auto_adaptation
// ============================================================================
// Endpoint de consulta del Sistema 6 — Auto-Adaptación NQCL-6.
//
// GET ?action=status    → estado scheduler + config actual vs defaults
// GET ?action=evaluate  → evaluación inmediata de los 5 mercados
// GET ?action=history   → audit log de adaptaciones aplicadas
// GET ?action=config    → thresholds actuales + diferencias vs defaults
// GET ?action=reset     → reset a valores por defecto (acción manual)
// ============================================================================

import { NextRequest, NextResponse }       from 'next/server';
import { AutoAdaptationEngine }            from '@/app/nexus_control/06_auto_adaptation/AutoAdaptationEngine';
import { AutoAdaptationScheduler }         from '@/app/nexus_control/06_auto_adaptation/AutoAdaptationScheduler';
import { AgenteAdaptacion_Controller }     from '@/app/nexus_control/06_auto_adaptation/agents/AgenteAdaptacion_Controller';
import { AdaptationConfigStore }           from '@/app/nexus_control/06_auto_adaptation/AdaptationConfigStore';
import { RegimeChangeDetector }            from '@/app/nexus_control/06_auto_adaptation/RegimeChangeDetector';

const DEFAULT_THRESHOLDS = {
  signalConfidenceThreshold: 0.72,
  qualityScoreMin:           22,
  conflictPenaltyMultiplier: 0.85,
  mtfContraryPenalty:        0.85,
  maxVolatilityZ:            3.0,
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') ?? 'status';

    switch (action) {

      case 'status': {
        const engineStatus    = AutoAdaptationEngine.getStatus();
        const schedulerStatus = AutoAdaptationScheduler.getStatus();
        const regimes         = RegimeChangeDetector.detectAll();
        return NextResponse.json({
          ok: true, action: 'status',
          isActive:      true,
          scheduler:     schedulerStatus,
          engine:        engineStatus,
          regimes,
        });
      }

      case 'evaluate': {
        const results = AutoAdaptationEngine.evaluateAll();
        return NextResponse.json({
          ok: true, action: 'evaluate',
          evaluatedAt: Date.now(),
          markets:     results.length,
          adapted:     results.filter(r => r.applied).length,
          results,
        });
      }

      case 'history': {
        const limit = parseInt(searchParams.get('limit') ?? '50', 10);
        const log   = AgenteAdaptacion_Controller.getAuditLog(Math.min(limit, 100));
        return NextResponse.json({
          ok: true, action: 'history',
          count: log.length,
          entries: log,
        });
      }

      case 'config': {
        const current  = AdaptationConfigStore.getCurrent();
        const full     = AdaptationConfigStore.getFullConfig();
        const diffs: Record<string, { current: number; default: number; delta: string }> = {};
        for (const [k, defVal] of Object.entries(DEFAULT_THRESHOLDS)) {
          const curVal = (current as any)[k];
          if (curVal !== undefined && Math.abs(curVal - defVal) > 0.0001) {
            const delta = ((curVal - defVal) / defVal * 100).toFixed(1);
            diffs[k] = { current: curVal, default: defVal, delta: `${+delta > 0 ? '+' : ''}${delta}%` };
          }
        }
        return NextResponse.json({
          ok: true, action: 'config',
          wasAdapted:   full.lastAdapted !== null,
          lastAdapted:  full.lastAdapted,
          current,
          defaults:     DEFAULT_THRESHOLDS,
          differences:  diffs,
          limits:       full.limits,
        });
      }

      case 'reset': {
        AdaptationConfigStore.reset();
        return NextResponse.json({
          ok: true, action: 'reset',
          message:  'AdaptationConfigStore restaurado a valores por defecto',
          resetAt:  Date.now(),
          defaults: DEFAULT_THRESHOLDS,
        });
      }

      default:
        return NextResponse.json({ ok: false, error: `Acción desconocida: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error('[NQCL-6 API]', error);
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
