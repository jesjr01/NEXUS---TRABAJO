/**
 * SistemaNerviosoCapa6.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 6 — SISTEMA NERVIOSO (COLECTOR DE NEURONAS DE ESTRATEGIA + GEO)
 * Sistema Institucional Nexus — EUR/USD Scalping M5
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * MISIÓN:
 *   Ejecutar las neuronas de estrategia activas sobre Capa5Output y las 4
 *   neuronas geométricas (N-GEO-01..04) necesarias para K2.
 *
 * RESPONSABILIDADES:
 *   ✅ Ejecutar neuronas de estrategia (actualmente: 01_TrendContinua)
 *   ✅ Aislar errores por neurona (una excepción no tumba las demás)
 *   ✅ Derivar sovereignDirection de la estrategia activa para N-GEO-01..04
 *   ✅ Seleccionar path (bullish/bearish) según sovereignDirection
 *   ✅ Filtrar respuestas para K1 y para K2 (N-GEO-01..04)
 *   ❌ NO decide BUY/SELL/HOLD por su cuenta
 *   ❌ NO calcula SL/TP/RR
 *   ❌ NO escribe en Caja Negra
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import type { Capa5Output } from './types/Capa6Contracts';
import type { NeuronResponse, NeuronFamily, NeuronInterpretation } from './types/NeuronResponse';
import type { NarradorGlobalLateralOutput } from '../../../narradores_globales/index';

import {
  evaluateTrendContinua,
  type NeuronaContinuidadOutput,
  evaluateReversion,
  type NeuronaReversionOutput,
  evaluatePullback,
  type NeuronaPullbackOutput,
  evaluateRebote,
  type NeuronaReboteOutput,
  evaluateRuptura,
  type NeuronaRupturaOutput,
  evaluateL01DefensaLimite,
  type NeuronaL01DefensaLimiteOutput,
  type L01ExecutionCostsInput,
  evaluateL02RecorridoInterior,
  type NeuronaL02RecorridoInteriorOutput,
  NeuronaEspacioOperativo,
  NeuronaBarreraInmediata,
  NeuronaTPCandidatos,
  NeuronaSLMinimo,
  evaluateNGeo05,
  type NGeo05FirstWall,
  type NGeo05Input,
  type NGeo05Output,
} from './Neurons/index';

export interface EvaluarTodasOptions {
  lateral_context?: NarradorGlobalLateralOutput | null;
  execution_costs?: L01ExecutionCostsInput | null;
  candle_closed?: boolean;
  permiteEjecutarNeurona?: (neuronId: string) => boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TIPOS INTERNOS
// ═══════════════════════════════════════════════════════════════════════════════

type SovereignDirection = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta una neurona con try/catch individual.
 * Si la neurona lanza una excepción, devuelve un NeuronResponse de error
 * para que el array de respuestas siga completo y las demás neuronas
 * continúen ejecutándose.
 */
function safeRun(
  questionId: string,
  defaultFamily: NeuronFamily,
  fn: () => NeuronResponse
): NeuronResponse {
  try {
    return fn();
  } catch (e) {
    return {
      questionId,
      question: `[EXCEPCIÓN] Neurona ${questionId} falló al ejecutarse`,
      family: defaultFamily,
      value: null,
      interpretation: 'NOT_AVAILABLE',
      confidence: 0,
      implications: ['NEURON_EXCEPTION', 'PIPELINE_CONTINUED'],
      sourceField: 'exception',
      sourceContext: 'M5',
      isMandatory: true,
      nullReason: e instanceof Error ? e.message : String(e),
    };
  }
}

interface StrategyResultBase {
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  entry: { direction: 'BUY' | 'SELL'; motivo: string } | null;
  waiting_for: string[];
  not_applicable_reason: string | null;
}

function buildStrategyNeuronResponse<T extends StrategyResultBase>(
  questionId: string,
  question: string,
  sourceField: string,
  res: T,
  extraImplications: string[] = []
): NeuronResponse {
  const interpretation: NeuronInterpretation =
    res.status === 'ENTRY_FOUND'
      ? 'FAVORABLE'
      : res.status === 'SEEKING_ENTRY'
        ? 'CONDITIONAL'
        : 'NOT_AVAILABLE';

  const confidence =
    res.status === 'ENTRY_FOUND' ? 1 : res.status === 'SEEKING_ENTRY' ? 0.5 : 0;

  const implications: string[] = [res.status, ...extraImplications, ...res.waiting_for];
  if (res.not_applicable_reason) {
    implications.push(res.not_applicable_reason);
  }
  if (res.entry) {
    implications.push(res.entry.motivo);
  }

  return {
    questionId,
    question,
    family: 'TACTICAL',
    value: res.entry?.direction ?? res.status,
    interpretation,
    confidence,
    implications,
    sourceField,
    sourceContext: 'M5',
    isMandatory: false,
    nullReason: res.not_applicable_reason ?? undefined,
    metadata: res,
  };
}

function mapTrendContinuaToResponse(res: NeuronaContinuidadOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    '01_trend_continua',
    '¿Hay una entrada ahora en tendencia continua?',
    'trend_state + pullback_trend_state + structure_state + reversion_state + trigger_state + risk_state + volatility_state',
    res
  );
}

function mapReversionToResponse(res: NeuronaReversionOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    '02_reversion',
    '¿Hay una entrada ahora en reversión?',
    'reversion_state + trend_state + structure_state + trigger_state + risk_state + direction_state',
    res,
    [res.verdict]
  );
}

function mapPullbackToResponse(res: NeuronaPullbackOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    '03_pullback',
    '¿Hay una entrada ahora en pullback (retroceso M5)?',
    'pullback_state + trend_state + structure_state + trigger_state + risk_state + direction_state + reversion_state',
    res,
    [res.verdict]
  );
}

function mapReboteToResponse(res: NeuronaReboteOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    '04_rebote',
    '¿Hay una entrada ahora por rebote y continuación de tendencia?',
    'event_memory + trend_state + structure_state + trigger_state + risk_state + execution_state + direction_state + liquidity_state',
    res,
    [res.verdict]
  );
}

function mapRupturaToResponse(res: NeuronaRupturaOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    '05_ruptura',
    '¿Hay una entrada ahora por ruptura de muro a favor de tendencia?',
    'trend_state + structure_state + trigger_state + risk_state + direction_state + partner_pullback(03_pullback)',
    res,
    [res.verdict]
  );
}

function mapL01ToResponse(res: NeuronaL01DefensaLimiteOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    'L01_defensa_limite',
    '¿Hay una defensa confirmada de límite H1 en lateralidad hacia el interior?',
    'trend_state + structure_state + trigger_state + direction_state + event_memory + lateral_context + execution_costs',
    res,
    [res.verdict]
  );
}

function mapL02ToResponse(res: NeuronaL02RecorridoInteriorOutput): NeuronResponse {
  return buildStrategyNeuronResponse(
    'L02_recorrido_interior',
    '¿Hay un recorrido interior confirmado dentro del corredor H1 lateral?',
    'trend_state + structure_state + trigger_state + direction_state + lateral_context + pullback_state',
    res,
    [res.verdict]
  );
}

function buildDisabledByRegimeResponse(
  questionId: string,
  question: string,
  sourceField: string,
): NeuronResponse {
  return {
    questionId,
    question,
    family: 'TACTICAL',
    value: 'NOT_APPLICABLE',
    interpretation: 'NOT_AVAILABLE',
    confidence: 0,
    implications: ['NOT_APPLICABLE', 'DISABLED_BY_REGIME_GOVERNMENT'],
    sourceField,
    sourceContext: 'M5',
    isMandatory: false,
    nullReason: 'DISABLED_BY_REGIME_GOVERNMENT',
    metadata: {
      status: 'NOT_APPLICABLE',
      entry: null,
      waiting_for: [],
      not_applicable_reason: 'DISABLED_BY_REGIME_GOVERNMENT',
    },
  };
}

function mapNGeo05ToResponse(res: NGeo05Output): NeuronResponse {
  const interpretation: NeuronInterpretation =
    res.verdict === 'ROMPE'
      ? 'FAVORABLE'
      : res.verdict === 'NO_ROMPE'
        ? 'ADVERSE'
        : 'NOT_AVAILABLE';

  return {
    questionId: 'N-GEO-05',
    question: '¿Tiene capacidad el impulso M5 para romper el primer muro?',
    family: 'STRUCTURE',
    value: res.verdict,
    interpretation,
    confidence: res.assessment_status === 'COMPLETE' ? 1 : 0,
    implications: [res.verdict, res.assessment_status, ...res.reason_codes],
    sourceField: 'ngeo05_context + trigger_state',
    sourceContext: 'M5',
    isMandatory: false,
    nullReason: res.verdict === 'NOT_AVAILABLE' ? (res.reason_codes[0] ?? 'NOT_AVAILABLE') : undefined,
    metadata: res as unknown as Record<string, any>,
  };
}

function buildNGeo05InputFromCapa5(c5: Capa5Output): NGeo05Input {
  const ctx = (c5 as any).ngeo05_context ?? null;
  const resolvedSnapshotId = String(
    ctx?.snapshotId ?? (c5 as any).snapshotId ?? (c5.trigger as any)?.snapshotId ?? ''
  );
  const rawStructure = ctx?.structure ?? { m5: null as any, m15: null, h1: null };
  const dirState = c5.direction as any;
  const dirSnapshotId = typeof dirState?.snapshotId === 'string' ? dirState.snapshotId : null;
  const microDirection =
    dirState?.micro && (!dirSnapshotId || !resolvedSnapshotId || dirSnapshotId === resolvedSnapshotId)
      ? dirState.micro
      : null;

  return {
    snapshotId: resolvedSnapshotId,
    symbol: String(ctx?.symbol ?? 'EURUSD'),
    pipSize: typeof ctx?.pipSize === 'number' ? ctx.pipSize : 0.0001,
    structure: rawStructure,
    trigger: c5.trigger as any,
    cae: {
      m5: ctx?.cae_m5 ?? (c5.c1_payload as any) ?? null,
    },
    micro_direction: microDirection,
  };
}

function resolveSovereignDirection(strategyResponses: NeuronResponse[]): SovereignDirection {
  let hasBull = false;
  let hasBear = false;

  for (const resp of strategyResponses) {
    const dir = extractSovereignDirection(resp);
    if (dir === 'BULLISH') hasBull = true;
    else if (dir === 'BEARISH') hasBear = true;
  }

  if (hasBull && hasBear) return 'NEUTRAL';
  if (hasBull) return 'BULLISH';
  if (hasBear) return 'BEARISH';
  return 'NEUTRAL';
}

function extractSovereignDirection(strategyResponse: NeuronResponse): SovereignDirection {
  const entryDir = (strategyResponse.metadata as { entry?: { direction?: string } | null } | null | undefined)?.entry?.direction;
  if (entryDir === 'BUY') return 'BULLISH';
  if (entryDir === 'SELL') return 'BEARISH';

  const v = strategyResponse.value;
  if (v === 'BUY' || v === 'BULLISH') return 'BULLISH';
  if (v === 'SELL' || v === 'BEARISH') return 'BEARISH';
  return 'NEUTRAL';
}

/**
 * Selecciona el path correcto según la dirección soberana.
 * Si es NEUTRAL, devuelve bullish_path como fallback (no se usará).
 */
function selectPath(
  c5: Capa5Output,
  sovereignDirection: SovereignDirection
): any {
  if (sovereignDirection === 'BULLISH') {
    return c5.structure?.bullish_path;
  }
  if (sovereignDirection === 'BEARISH') {
    return c5.structure?.bearish_path;
  }
  return c5.structure?.bullish_path;
}

// ═══════════════════════════════════════════════════════════════════════════════
// COLECTOR PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════════════

export class SistemaNerviosoCapa6 {

  /**
   * Ejecuta las neuronas activas sobre un Capa5Output.
   * @param c5 Capa5Output consolidado de Capa 5
   * @returns NeuronResponse[] con las respuestas
   */
  public static evaluarTodas(
    c5: Capa5Output,
    options?: EvaluarTodasOptions,
  ): NeuronResponse[] {
    const respuestas: NeuronResponse[] = [];
    const permite = options?.permiteEjecutarNeurona ?? (() => true);

    // ── PASO 1: NEURONA DE ESTRATEGIA 01 — CONTINUIDAD DE TENDENCIA ─────
    const trendContinuaResp = permite('01_trend_continua')
      ? safeRun('01_trend_continua', 'TACTICAL', () => {
          const result = evaluateTrendContinua({
            trend_state: c5.trend,
            pullback_trend_state: c5.pullback_trend,
            structure_state: c5.structure,
            reversion_state: c5.reversion,
            trigger_state: c5.trigger,
            volatility_state: c5.volatility,
          });
          return mapTrendContinuaToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          '01_trend_continua',
          '¿Hay una entrada ahora en tendencia continua?',
          'trend_state + pullback_trend_state + structure_state + reversion_state + trigger_state + risk_state + volatility_state',
        );
    respuestas.push(trendContinuaResp);

    // ── PASO 1B: NEURONA DE ESTRATEGIA 02 — REVERSIÓN ────────────────────
    const reversionResp = permite('02_reversion')
      ? safeRun('02_reversion', 'TACTICAL', () => {
          const result = evaluateReversion({
            reversion_state: c5.reversion,
            trend_state: c5.trend,
            structure_state: c5.structure,
            trigger_state: c5.trigger,
            risk_state: c5.risk,
            direction_state: c5.direction,
            pullback_state: c5.pullback,
          });
          return mapReversionToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          '02_reversion',
          '¿Hay una entrada ahora en reversión?',
          'reversion_state + trend_state + structure_state + trigger_state + risk_state + direction_state',
        );
    respuestas.push(reversionResp);

    // ── PASO 1C: NEURONA DE ESTRATEGIA 03 — PULLBACK (RETROCESO M5) ─────
    let pullbackResult: NeuronaPullbackOutput | null = null;
    const pullbackResp = permite('03_pullback')
      ? safeRun('03_pullback', 'TACTICAL', () => {
          const result = evaluatePullback({
            pullback_state: c5.pullback,
            trend_state: c5.trend,
            structure_state: c5.structure,
            trigger_state: c5.trigger,
            risk_state: c5.risk,
            direction_state: c5.direction,
            reversion_state: c5.reversion,
          });
          pullbackResult = result;
          return mapPullbackToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          '03_pullback',
          '¿Hay una entrada ahora en pullback (retroceso M5)?',
          'pullback_state + trend_state + structure_state + trigger_state + risk_state + direction_state + reversion_state',
        );
    respuestas.push(pullbackResp);

    // ── PASO 1D: NEURONA DE ESTRATEGIA 04 — REBOTE AUTÓNOMA ──────────────
    const reboteResp = permite('04_rebote')
      ? safeRun('04_rebote', 'TACTICAL', () => {
          const result = evaluateRebote({
            event_memory: (c5 as any).event_memory ?? null,
            trend_state: c5.trend,
            structure_state: c5.structure,
            trigger_state: c5.trigger,
            risk_state: c5.risk,
            execution_state: c5.execution,
            direction_state: c5.direction,
            liquidity_state: (c5 as any).liquidity ?? null,
            price_data: (c5 as any).price_data ?? null,
            pair: (c5 as any).pair,
            style: (c5 as any).style,
            snapshotId: (c5 as any).snapshotId,
          });
          return mapReboteToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          '04_rebote',
          '¿Hay una entrada ahora por rebote y continuación de tendencia?',
          'event_memory + trend_state + structure_state + trigger_state + risk_state + execution_state + direction_state + liquidity_state',
        );
    respuestas.push(reboteResp);

    // ── PASO 1E: NEURONA DE ESTRATEGIA 05 — RUPTURA DE MURO (PAREJA DE 03)
    const rupturaResp = permite('05_ruptura')
      ? safeRun('05_ruptura', 'TACTICAL', () => {
          const result = evaluateRuptura({
            trend_state: c5.trend,
            structure_state: c5.structure,
            trigger_state: c5.trigger,
            risk_state: c5.risk,
            direction_state: c5.direction,
            partner_pullback: pullbackResult,
          });
          return mapRupturaToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          '05_ruptura',
          '¿Hay una entrada ahora por ruptura de muro a favor de tendencia?',
          'trend_state + structure_state + trigger_state + risk_state + direction_state + partner_pullback(03_pullback)',
        );
    respuestas.push(rupturaResp);

    const resolvedCandleClosed =
      typeof options?.candle_closed === 'boolean'
        ? options.candle_closed
        : typeof (c5 as any).candle_closed === 'boolean'
          ? (c5 as any).candle_closed
          : typeof (c5.trend?.operational_m5 as any)?.candle_closed === 'boolean'
            ? (c5.trend?.operational_m5 as any).candle_closed
            : undefined;

    const resolvedLateralContext =
      options?.lateral_context ?? (c5.narrador_global_context as any) ?? null;

    const resolvedPipSize =
      typeof (c5 as any).ngeo05_context?.pipSize === 'number'
        ? (c5 as any).ngeo05_context.pipSize
        : undefined;

    const resolvedSpreadPips =
      options?.execution_costs?.spread_pips ??
      (typeof (c5.c1_payload as any)?.spread_pips === 'number'
        ? (c5.c1_payload as any).spread_pips
        : undefined);

    const resolvedExecutionCosts: L01ExecutionCostsInput = {
      spread_pips: resolvedSpreadPips,
      commission_round_trip_pips: options?.execution_costs?.commission_round_trip_pips,
      slippage_round_trip_pips: options?.execution_costs?.slippage_round_trip_pips,
    };

    // ── PASO 1E-BIS: NEURONA LATERAL L01 — DEFENSA DE LÍMITE H1 ──────────
    const l01Resp = permite('L01_defensa_limite')
      ? safeRun('L01_defensa_limite', 'TACTICAL', () => {
          const result = evaluateL01DefensaLimite({
            trend_state: c5.trend as any,
            structure_state: c5.structure as any,
            trigger_state: c5.trigger as any,
            direction_state: c5.direction as any,
            event_memory: (c5 as any).event_memory ?? null,
            lateral_context: resolvedLateralContext,
            execution_costs: resolvedExecutionCosts,
            candle_closed: resolvedCandleClosed,
            pip_size: resolvedPipSize,
          });
          return mapL01ToResponse(result);
        })
        : buildDisabledByRegimeResponse(
          'L01_defensa_limite',
          '¿Hay una defensa confirmada de límite H1 en lateralidad hacia el interior?',
          'trend_state + structure_state + trigger_state + direction_state + event_memory + lateral_context + execution_costs',
        );
    respuestas.push(l01Resp);

    // ── PASO 1E-TER: NEURONA LATERAL L02 — RECORRIDO INTERIOR DEL CANAL H1 ─
    const l02Resp = permite('L02_recorrido_interior')
      ? safeRun('L02_recorrido_interior', 'TACTICAL', () => {
          const result = evaluateL02RecorridoInterior({
            trend_state: c5.trend as any,
            structure_state: c5.structure as any,
            trigger_state: c5.trigger as any,
            direction_state: c5.direction as any,
            lateral_context: resolvedLateralContext,
            pullback_state: c5.pullback as any,
            execution_costs: resolvedExecutionCosts,
            candle_closed: resolvedCandleClosed,
            pip_size: resolvedPipSize,
          });
          return mapL02ToResponse(result);
        })
      : buildDisabledByRegimeResponse(
          'L02_recorrido_interior',
          '¿Hay un recorrido interior confirmado dentro del corredor H1 lateral?',
          'trend_state + structure_state + trigger_state + direction_state + lateral_context + pullback_state + execution_costs',
        );
    respuestas.push(l02Resp);

    const strategyResponses = [
      trendContinuaResp,
      reversionResp,
      pullbackResp,
      reboteResp,
      rupturaResp,
      l01Resp,
      l02Resp,
    ];

    // ── PASO 1F: N-GEO-05 (CAPACIDAD DE RUPTURA DEL PRIMER MURO) ─────────
    const ngeo05Resp = safeRun('N-GEO-05', 'STRUCTURE', () =>
      mapNGeo05ToResponse(evaluateNGeo05(buildNGeo05InputFromCapa5(c5)))
    );
    respuestas.push(ngeo05Resp);

    // ── PASO 2: GEOMETRÍA PARA K2 (N-GEO-01..04) SOBRE EL MURO DE N-GEO-05 ─
    const ngeo05Out = (ngeo05Resp.metadata as NGeo05Output | undefined) ?? null;
    const initialSelectedWall =
      ngeo05Out?.verdict === 'ROMPE'
        ? (ngeo05Out.next_wall ?? ngeo05Out.first_wall ?? null)
        : (ngeo05Out?.first_wall ?? null);
    respuestas.push(
      ...SistemaNerviosoCapa6.evaluarGeoConEstructura(
        c5,
        strategyResponses,
        undefined,
        initialSelectedWall,
      )
    );

    return respuestas;
  }

  /**
   * Evalúa únicamente las 4 neuronas geométricas (N-GEO-01..04) sobre el
   * selected_wall elegido por N-GEO-05, sin rebuscar en Structure.
   */
  public static evaluarGeoConEstructura(
    c5: Capa5Output,
    strategyResponses: NeuronResponse[],
    overrideAction?: 'BUY' | 'SELL',
    selectedWall: NGeo05FirstWall | null = null,
  ): NeuronResponse[] {
    const geoRespuestas: NeuronResponse[] = [];
    let sovereignDirection = resolveSovereignDirection(strategyResponses);
    if (sovereignDirection === 'NEUTRAL') {
      if (overrideAction === 'BUY') sovereignDirection = 'BULLISH';
      else if (overrideAction === 'SELL') sovereignDirection = 'BEARISH';
    }
    const path = selectPath(c5, sovereignDirection);

    const currentPrice = (c5 as any).current_price ?? c5.trend?.operational_m5?.current_price ?? (c5 as any).price_data?.close ?? null;
    const expectedEntryDir = sovereignDirection === 'BULLISH' ? 'BUY' : sovereignDirection === 'BEARISH' ? 'SELL' : null;
    const invalidationPrice = expectedEntryDir
      ? (strategyResponses
          .map(r => r.metadata as { status?: string; entry?: { direction?: string; k2_references?: { invalidation_price?: number | null } } | null } | undefined)
          .find(m => m?.status === 'ENTRY_FOUND' && m.entry?.direction === expectedEntryDir && typeof m.entry?.k2_references?.invalidation_price === 'number')
          ?.entry?.k2_references?.invalidation_price ?? null)
      : null;

    geoRespuestas.push(
      safeRun('N-GEO-01', 'STRUCTURE', () =>
        NeuronaEspacioOperativo.evaluate({
          selected_wall: selectedWall,
          structure_state: c5.structure,
          sovereignDirection,
          c1_payload: c5.c1_payload as any,
          current_price: currentPrice,
          event_memory: (c5 as any).event_memory ?? null,
        })
      )
    );
    const geo01SpacePips =
      (geoRespuestas[0]?.metadata as { real_space_pips?: number | null } | null | undefined)?.real_space_pips ??
      null;

    geoRespuestas.push(
      safeRun('N-GEO-02', 'STRUCTURE', () =>
        NeuronaBarreraInmediata.evaluate({
          selected_wall: selectedWall,
          structure_state: c5.structure,
          path,
          sovereignDirection,
          c1_payload: c5.c1_payload as any,
          current_price: currentPrice,
          event_memory: (c5 as any).event_memory ?? null,
        })
      )
    );
    const geo04Resp = safeRun('N-GEO-04', 'STRUCTURE', () =>
      NeuronaSLMinimo.evaluate({
        path,
        structure_state: c5.structure,
        trend_state: c5.trend,
        reversion_state: c5.reversion,
        c1_payload: c5.c1_payload as any,
        event_memory: (c5 as any).event_memory ?? null,
        current_price: currentPrice,
        invalidation_price: invalidationPrice,
        sovereignDirection,
      })
    );
    const slFromGeo04 = (geo04Resp.metadata as { sl_final_pips?: number | null } | null | undefined)?.sl_final_pips ?? null;

    geoRespuestas.push(
      safeRun('N-GEO-03', 'STRUCTURE', () =>
        NeuronaTPCandidatos.evaluate({
          selected_wall: selectedWall,
          available_space_pips: geo01SpacePips,
          path,
          structure_state: c5.structure,
          c1_payload: c5.c1_payload as any,
          current_price: currentPrice,
          sl_pips: slFromGeo04,
          sovereignDirection,
        })
      )
    );
    geoRespuestas.push(geo04Resp);

    return geoRespuestas;
  }

  /**
   * Entrega las respuestas para K1 (estrategias + N-GEO-01..04).
   * Excluye N-GEO-05 para que K1 no la reciba ni interprete.
   */
  public static filtrarParaK1(respuestas: NeuronResponse[]): NeuronResponse[] {
    return respuestas.filter(r => r.questionId !== 'N-GEO-05');
  }

  /**
   * Filtra las respuestas que K2 consume (4 neuronas geométricas N-GEO-01..04).
   */
  public static filtrarParaK2(respuestas: NeuronResponse[]): NeuronResponse[] {
    return respuestas.filter(
      r =>
        r.questionId === 'N-GEO-01' ||
        r.questionId === 'N-GEO-02' ||
        r.questionId === 'N-GEO-03' ||
        r.questionId === 'N-GEO-04'
    );
  }

  /**
   * Extrae el sovereignDirection de un array de respuestas ya ejecutado.
   */
  public static extraerDireccionSoberana(respuestas: NeuronResponse[]): SovereignDirection {
    return resolveSovereignDirection(
      respuestas.filter(r => !r.questionId.startsWith('N-GEO-'))
    );
  }
}

export default SistemaNerviosoCapa6;
