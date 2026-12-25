// ============================================================================
// NQCL-5 — DRIFT DETECTOR — OPERATIVO
// ============================================================================
// Detecta cambio gradual de comportamiento en el pipeline usando PSI
// (Population Stability Index) — estándar bancario para model monitoring.
//
// PSI < 0.10 → ESTABLE
// PSI 0.10-0.25 → ALERTA
// PSI > 0.25 → DRIFT SIGNIFICATIVO
// ============================================================================

import { TelemetryEngine, TelemetryCycle } from './TelemetryEngine';

export interface DriftReport {
  market:        string;
  driftDetected: boolean;
  driftLayer:    'CAE' | 'SFE' | 'DRE' | 'MODELS' | 'NONE';
  psiScore:      number;   // PSI calculado (>0.25 = drift)
  driftScore:    number;   // 0-1 normalizado
  detail:        string;
  detectedAt:    number;
}

export class DriftDetector {
  private static readonly MIN_SAMPLES       = 100; // mínimo para análisis válido
  private static readonly RECENT_WINDOW     = 50;  // ventana reciente
  private static readonly PSI_ALERT         = 0.10;
  private static readonly PSI_DRIFT         = 0.25;
  private static readonly BINS              = 5;   // bins para distribución PSI

  // ── OPERATIVO — PSI por dimensión del pipeline ────────────────────────────
  public static detect(market: string): DriftReport {
    const history = TelemetryEngine.getHistory(market, 250);

    if (history.length < DriftDetector.MIN_SAMPLES) {
      return {
        market, driftDetected: false, driftLayer: 'NONE',
        psiScore: 0, driftScore: 0,
        detail: `Acumulando historial: ${history.length}/${DriftDetector.MIN_SAMPLES} ciclos`,
        detectedAt: Date.now(),
      };
    }

    const recent   = history.slice(-DriftDetector.RECENT_WINDOW);
    const baseline = history.slice(0, history.length - DriftDetector.RECENT_WINDOW);

    // PSI por dimensión
    const psiSFE    = DriftDetector._psi(
      baseline.map(c => c.sfe.probability),
      recent.map(c => c.sfe.probability)
    );
    const psiDRE    = DriftDetector._psi(
      baseline.map(c => c.dre.quality_score / 100),
      recent.map(c => c.dre.quality_score / 100)
    );
    const psiCAE    = DriftDetector._psi(
      baseline.map(c => Math.min(Math.max((c.cae.volatility_z + 4) / 8, 0), 1)),
      recent.map(c => Math.min(Math.max((c.cae.volatility_z + 4) / 8, 0), 1))
    );

    // Determinar capa con mayor drift
    const maxPsi = Math.max(psiSFE, psiDRE, psiCAE);
    let driftLayer: 'CAE' | 'SFE' | 'DRE' | 'NONE' = 'NONE';
    if (maxPsi >= DriftDetector.PSI_ALERT) {
      if      (psiSFE >= psiDRE && psiSFE >= psiCAE) driftLayer = 'SFE';
      else if (psiDRE >= psiCAE)                       driftLayer = 'DRE';
      else                                              driftLayer = 'CAE';
    }

    const driftDetected = maxPsi >= DriftDetector.PSI_DRIFT;
    const severity      = maxPsi >= DriftDetector.PSI_DRIFT ? 'DRIFT' :
                          maxPsi >= DriftDetector.PSI_ALERT ? 'ALERTA' : 'ESTABLE';

    return {
      market,
      driftDetected,
      driftLayer: driftDetected ? driftLayer : 'NONE',
      psiScore:   Math.round(maxPsi * 1000) / 1000,
      driftScore: Math.min(maxPsi / DriftDetector.PSI_DRIFT, 1),
      detail:     `[${severity}] PSI: SFE=${psiSFE.toFixed(3)} DRE=${psiDRE.toFixed(3)} CAE=${psiCAE.toFixed(3)}`,
      detectedAt: Date.now(),
    };
  }

  // ── PSI (Population Stability Index) ─────────────────────────────────────
  // PSI = Σ (P_reciente - P_base) * ln(P_reciente / P_base)
  private static _psi(baseline: number[], recent: number[]): number {
    if (baseline.length === 0 || recent.length === 0) return 0;
    const bins = DriftDetector.BINS;
    const edges = Array.from({ length: bins + 1 }, (_, i) => i / bins);
    let psi = 0;
    for (let b = 0; b < bins; b++) {
      const lo = edges[b], hi = edges[b + 1];
      const pBase   = baseline.filter(v => v >= lo && v < hi).length / baseline.length || 0.001;
      const pRecent = recent.filter(v => v >= lo && v < hi).length / recent.length   || 0.001;
      psi += (pRecent - pBase) * Math.log(pRecent / pBase);
    }
    return Math.abs(psi);
  }
}
