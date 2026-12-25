/**
 * FlightRecorderHelper.ts
 *
 * Utilidad de ensamblaje para la Grabadora de Vuelo Cuantitativa (QFR v4.0).
 * Extrae y sintetiza de forma ultra-segura (Fail-Silent) la telemetría
 * de todas las capas (Capa 0 a Capa 7) para alimentar el log mensual JSONL
 * y el buffer de trades activos en MT5.
 */

import { FlightRecorder } from './FlightRecorder';
import {
  FlightRecordRow,
  FlightRecordStatus,
  C0Candle,
  C1Harvest,
  C2C3EnginesSummary,
  C4ClustersSummary,
  C5Landscape,
  C6Decision,
  C6NeuronSummaryRow,
  C7Geometry
} from './FlightRecorderTypes';

export interface FlightRecordParams {
  traceId: string;
  symbol: string;
  status: FlightRecordStatus;
  chartData?: any[];
  caeResult?: any;
  multiTemporalContext?: any;
  modelPredictions?: any;
  orchestratorResults?: any;
  c6Decision?: any;
  c6Trail?: any;
  c6RiskSupport?: any;
  c7Result?: any;
  gateInfo?: {
    gate?: string | null;
    gate_delta?: number | null;
    reason?: string;
  };
}

export class FlightRecorderHelper {
  public static record(params: FlightRecordParams): void {
    try {
      const {
        traceId,
        symbol,
        status,
        chartData,
        caeResult,
        multiTemporalContext,
        modelPredictions,
        orchestratorResults,
        c6Decision,
        c6Trail,
        c6RiskSupport,
        c7Result,
        gateInfo
      } = params;

      if (!traceId) return;

      // ==========================================
      // 1. CAPA 0: VELA FÍSICA Y DESGLOSE DE MECHAS
      // ==========================================
      let c0: C0Candle | null = null;
      let entryPrice: number | undefined = undefined;

      if (Array.isArray(chartData) && chartData.length > 0) {
        const last = chartData[chartData.length - 1];
        if (last && typeof last.open === 'number') {
          const open = Number(last.open);
          const high = Number(last.high);
          const low = Number(last.low);
          const close = Number(last.close);
          entryPrice = close;

          const bodyP = Number((Math.abs(close - open) * 10000).toFixed(2));
          const upperWickP = Number(((high - Math.max(open, close)) * 10000).toFixed(2));
          const lowerWickP = Number(((Math.min(open, close) - low) * 10000).toFixed(2));
          const bodyDir: 'BULLISH' | 'BEARISH' | 'DOJI' =
            close > open ? 'BULLISH' : close < open ? 'BEARISH' : 'DOJI';

          c0 = {
            time: last.time || Date.now(),
            open,
            high,
            low,
            close,
            volume: Number(last.volume || last.tick_volume || 0),
            body_p: bodyP,
            upper_wick_p: upperWickP,
            lower_wick_p: lowerWickP,
            body_dir: bodyDir,
            spread_p: Number(caeResult?.spread_pips ?? last?.spread ?? 0.4),
            mayor_bias: multiTemporalContext?.mayor?.dominantBias || undefined,
            menor_bias: multiTemporalContext?.menor?.dominantBias || undefined
          };
        }
      }

      // ==========================================
      // 2. CAPA 1: CONTEXTO Y RÉGIMEN CAE
      // ==========================================
      const c1: C1Harvest = {
        atr: caeResult?.atr_pips ?? 0,
        atr_p: caeResult?.atr_pips ?? 0,
        vol_z: caeResult?.volatility_z ?? 0,
        ratio: caeResult?.atr_ratio ?? 1,
        regime: caeResult?.market_regime ?? 'TRANSITION',
        conf: caeResult?.market_regime_confidence ?? 0
      };

      // ==========================================
      // 3. CAPA 2 & 3: MOTORES BASE SINTÉTICOS
      // ==========================================
      let c2_c3: C2C3EnginesSummary | undefined = undefined;
      if (modelPredictions && typeof modelPredictions === 'object') {
        c2_c3 = {
          mom_score: (modelPredictions?.math_momentum_inertia_v1?.confidence ?? modelPredictions?.MomentumEngineV1?.confidence) ?? undefined,
          liq_score: (modelPredictions?.math_basic_liquidity_map_v1?.confidence ?? modelPredictions?.LiquidityMapEngineV1?.confidence) ?? undefined,
          eff_score: (modelPredictions?.math_basic_efficiency_v1?.confidence ?? modelPredictions?.MarketEfficiencyEngineV1?.confidence) ?? undefined,
          trend_score: (modelPredictions?.math_basic_trend_base_v2?.confidence ?? modelPredictions?.TrendBaseEngineV2?.confidence) ?? undefined
        };
      }

      // ==========================================
      // 4. CAPA 4: CLÚSTERES Y CONCENSO
      // ==========================================
      let c4: C4ClustersSummary | undefined = undefined;
      if (multiTemporalContext) {
        c4 = {
          cluster_bias: multiTemporalContext?.operacion?.dominantBias || undefined,
          agreement: multiTemporalContext?.operacion?.agreementScore > 0.6 ? 'HIGH' : 'MODERATE',
          mayor_align: multiTemporalContext?.mayor?.dominantBias === multiTemporalContext?.operacion?.dominantBias
        };
      }

      // ==========================================
      // 5. CAPA 5: ORQUESTADORES ACTUALES (H1/M15/M5, CLÚSTERES PB/RV, TRIGGER, RISK)
      // ==========================================
      const struct = orchestratorResults?.structure_state || orchestratorResults?.structure;
      const trend = orchestratorResults?.trend_state || orchestratorResults?.trend;
      const dirState = orchestratorResults?.direction_state || orchestratorResults?.direction;
      const pbState = orchestratorResults?.pullback_state;
      const rvState = orchestratorResults?.reversion_state;
      const trigState = orchestratorResults?.trigger_state;
      const riskState = orchestratorResults?.risk_state;

      const round2 = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(2)) : null;

      const pbOpEv = pbState?.operational?.pullback_event;
      const pbTacEv = pbState?.tactical?.pullback_event;
      const pbOpPhase = pbOpEv?.exists && pbOpEv?.phase !== 'NONE' ? pbOpEv.phase : null;
      const pbTacPhase = pbTacEv?.exists && pbTacEv?.phase !== 'NONE' ? pbTacEv.phase : null;

      const rvOpEv = rvState?.operational?.reversalEvent;
      const rvTacEv = rvState?.tactical?.reversalEvent;
      const rvOpPhase = rvOpEv?.phase && rvOpEv.phase !== 'NONE' && rvOpEv.direction !== 'NONE' ? rvOpEv.phase : null;
      const rvTacPhase = rvTacEv?.phase && rvTacEv.phase !== 'NONE' && rvTacEv.direction !== 'NONE' ? rvTacEv.phase : null;

      const imp = trigState?.impulse;
      const c5: C5Landscape = {
        space: struct ? {
          h1: [round2(struct.macro?.macro_upside_structural_space_pips), round2(struct.macro?.macro_downside_structural_space_pips)],
          m15: [round2(struct.tactical?.tactical_upside_structural_space_pips), round2(struct.tactical?.tactical_downside_structural_space_pips)],
          m5: [round2(struct.operational?.operational_upside_structural_space_pips), round2(struct.operational?.operational_downside_structural_space_pips)],
        } : undefined,
        trend: trend ? {
          h1: trend.macro?.trend_direction ?? null,
          m15: trend.tactical?.trend_direction ?? null,
          m5: trend.operational?.trend_direction ?? null,
        } : undefined,
        dir_m5: dirState?.operational ? {
          dir: dirState.operational.direction ?? null,
          score: round2(dirState.operational.directional_score),
          clear: dirState.operational.is_direction_clear ?? null,
        } : undefined,
        pb_cluster: (pbOpPhase || pbTacPhase) ? {
          m5_phase: pbOpPhase,
          m15_phase: pbTacPhase,
          dir: (pbOpPhase ? pbOpEv : pbTacEv)?.trend_direction ?? null,
          id: (pbOpPhase ? pbOpEv : pbTacEv)?.event_id ?? null,
        } : null,
        rv_cluster: (rvOpPhase || rvTacPhase) ? {
          m5_phase: rvOpPhase,
          m15_phase: rvTacPhase,
          dir: (rvOpPhase ? rvOpEv : rvTacEv)?.direction ?? null,
          zone: (rvOpPhase ? rvOpEv : rvTacEv)?.zoneType ?? null,
          id: (rvOpPhase ? rvOpEv : rvTacEv)?.eventId ?? null,
        } : null,
        trigger: imp ? {
          ready: Boolean(imp.is_impulse_ready),
          side: imp.impulse_side ?? null,
          state: imp.force_state ?? null,
          micro_ok: Boolean(imp.trigger_data?.is_trigger_confirmed),
          micro_dir: imp.trigger_data?.micro_direction ?? null,
          timing: round2(trigState?.entryPrecision?.execution_timing_score),
        } : undefined,
        risk_env: riskState?.operational_environment ?? null,
        space_res: round2(struct?.tactical?.tactical_upside_structural_space_pips ?? struct?.macro?.macro_upside_structural_space_pips),
        space_sup: round2(struct?.tactical?.tactical_downside_structural_space_pips ?? struct?.macro?.macro_downside_structural_space_pips),
      };

      // ==========================================
      // 6. CAPA 6: NEURONAS (01/02/03) + K1 + K2
      // ==========================================
      const resolvedTrail = c6Trail ?? (c6Decision as any)?.trail ?? null;
      const rawNeurons: any[] = Array.isArray(resolvedTrail?.neuronas) ? resolvedTrail.neuronas : [];
      const strategyIds = new Set(['01_trend_continua', '02_reversion', '03_pullback']);
      const neurons: C6NeuronSummaryRow[] = rawNeurons
        .filter((n) => strategyIds.has(n?.id))
        .map((n) => {
          const meta = n?.metadata || {};
          const imps: string[] = Array.isArray(n?.implications) ? n.implications : [];
          const st = meta.status || String(n?.value ?? n?.interpretation ?? 'NOT_APPLICABLE');
          const verdict = meta.verdict || String(n?.value ?? st);
          const waiting: string[] = Array.isArray(meta.waiting_for) ? meta.waiting_for : [];
          const reason: string | null =
            meta.not_applicable_reason ||
            n?.nullReason ||
            (waiting.length > 0 ? waiting.join(', ') : null) ||
            (imps.filter((i) => !['ENTRY_FOUND', 'SEEKING_ENTRY', 'NOT_APPLICABLE', verdict].includes(i)).join(', ') || null);
          const checks: any[] = Array.isArray(meta.trace?.checks) ? meta.trace.checks : [];
          const failed_checks = checks
            .filter((ck) => ck?.passed === false)
            .map((ck) => ({
              name: String(ck.name),
              actual: ck.actual ?? null,
              ...(ck.expected ? { expected: String(ck.expected) } : {}),
            }));
          return { id: String(n.id), status: st, verdict, reason, failed_checks };
        });

      const k1Out = resolvedTrail?.k1Output ?? null;
      const k2Out = resolvedTrail?.k2Output ?? null;
      const k2Cal = k2Out?.trail?.calibration ?? null;

      const isApproved = status === 'APPROVED_PENDING';
      const isVeto = status === 'VETO_PRE_TRADE' || status === 'WARMUP_BLOCKED' || status === 'WARMUP_INCOMPLETE';
      const c6: C6Decision = {
        verdict: isApproved ? 'APPROVE' : isVeto ? 'VETO' : 'REJECT',
        side: (c6Decision?.action || k1Out?.action || 'NONE') as 'BUY' | 'SELL' | 'NONE',
        gate: resolvedTrail?.rejectCode || gateInfo?.gate || (isApproved ? null : gateInfo?.reason || 'REJECT_C6'),
        gate_delta: gateInfo?.gate_delta ?? null,
        ...(neurons.length > 0 ? { neurons } : {}),
        ...(k1Out ? {
          k1: {
            action: k1Out.action ?? null,
            conviction: k1Out.conviction ?? k1Out.trail?.finalConviction ?? null,
            tp_ambition: k1Out.tpAmbition ?? null,
            reject_code: k1Out.rejectCode ?? null,
            reason: k1Out.radarResult?.reason ?? resolvedTrail?.rejectDetail ?? null,
          }
        } : {}),
        ...(k2Out ? {
          k2: {
            status: k2Out.status ?? null,
            sl_p: round2(k2Cal?.final_sl ?? k2Out.trail?.slFinal),
            tp_p: round2(k2Cal?.final_tp),
            rr: round2(k2Cal?.final_rr),
            wall_p: round2(k2Cal?.wall_distance),
          }
        } : {}),
        dish: c6Decision?.style || 'SCALPING',
      };

      // ==========================================
      // 7. CAPA 7: GEOMETRÍA DE RIESGO DRE
      // ==========================================
      let c7: C7Geometry | null = null;
      if (c7Result && typeof c7Result === 'object') {
        const slP = Number(c7Result.sl_pips || 0);
        const tpP = Number(c7Result.tp_pips || 0);
        c7 = {
          lot: Number(c7Result.lotSize || 0),
          sl_p: slP,
          tp_p: tpP,
          rr: slP > 0 ? Number((tpP / slP).toFixed(2)) : 0,
          spread_p: Number(c0?.spread_p || 0.4),
          risk_equity_pct: Number(c7Result.risk_pct || 1.0)
        };
      }

      // ==========================================
      // ENSAMBLAJE DE LA FILA Y DESPACHO AL WORKER
      // ==========================================
      const row: FlightRecordRow = {
        trace_id: traceId,
        timestamp: new Date().toISOString(),
        symbol: symbol || 'EURUSD',
        status,
        c0,
        c1,
        c2_c3,
        c4,
        c5,
        c6,
        c7,
        drift: null,
        outcome: null
      };

      FlightRecorder.recordEvaluation(row, entryPrice);
    } catch {
      // Fail-silent absoluto: la grabadora nunca interrumpe el pipeline
    }
  }
}
