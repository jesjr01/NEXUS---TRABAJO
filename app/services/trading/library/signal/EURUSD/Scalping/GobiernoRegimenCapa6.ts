/**
 * GobiernoRegimenCapa6.ts
 * ===============================================================================
 * SECCIÓN SEPARADA DE CLASIFICACIÓN DE FAMILIAS Y OBSERVACIÓN DE RÉGIMEN EN CAPA 6
 * ===============================================================================
 *
 * Responsabilidades:
 *   1. Clasificar explícitamente las neuronas de estrategia por familia (`TREND` / `LATERAL`).
 *   2. Invocar al `NarradorGlobalLateral` antes de evaluar neuronas, con reconciliación
 *      automática post-reinicio desde su Caja Negra dedicada.
 *   3. En modo `'SOLO_OBSERVACION'` (vigente): NO bloquea ni altera ninguna neurona, K1 ni K2.
 *      Solo registra en su propia carpeta de Caja Negra lo que habría hecho el observador
 *      y compara contra las decisiones reales emitidas por las neuronas activas y K1.
 *   4. Deja preparada la estructura de control para `'GOBIERNO_ACTIVO'` en la fase futura.
 */

import {
  CajaNegraNarradorLateral,
  MODO_GOBIERNO_CAPA6_VIGENTE,
  NarradorGlobalLateral,
  type ActiveNeuronDecisionInput,
  type EpisodioLateralActivo,
  type FamiliaHabilitada,
  type ModoGobiernoRegimen,
  type NarradorGlobalLateralInput,
  type NarradorGlobalLateralOutput,
  type NarradorLateralConfig,
} from '../../../narradores_globales/index';
import type { Capa5Output } from './types/Capa6Contracts';
import type { NeuronResponse } from './types/NeuronResponse';
import type { K1Output } from './types/K1Types';

export { MODO_GOBIERNO_CAPA6_VIGENTE, type ModoGobiernoRegimen };

export const FAMILIAS_NEURONAS_CAPA6: Readonly<Record<FamiliaHabilitada, readonly string[]>> = Object.freeze({
  TREND: Object.freeze([
    '01_trend_continua',
    '02_reversion',
    '03_pullback',
    '04_rebote',
    '05_ruptura',
  ]),
  LATERAL: Object.freeze([
    'L01_defensa_limite',
    'L02_recorrido_interior',
  ]),
});

export interface EvaluacionPreNeuronas {
  modo: ModoGobiernoRegimen;
  observadorActivo: boolean;
  output: NarradorGlobalLateralOutput;
  episodioCerradoReciente: EpisodioLateralActivo | null;
  episodioCerradoPostReinicio: EpisodioLateralActivo | null;
  esHitoSignificativo: boolean;
  familiasRecomendadasPorObservador: FamiliaHabilitada[];
  neuronasApagadasPorObservador: string[];
  /** En SOLO_OBSERVACION siempre true para todas; en GOBIERNO_ACTIVO refleja el encendido real. */
  permiteEjecutarNeurona: (neuronId: string) => boolean;
}

export interface ResultadoObservacionPostNeuronas {
  regimenObservador: NarradorGlobalLateralOutput;
  comparativaObservador: string | null;
  discrepanciaDetectada: boolean;
}

export function resolverFamiliaDeNeurona(neuronId: string): FamiliaHabilitada {
  if (FAMILIAS_NEURONAS_CAPA6.LATERAL.includes(neuronId)) return 'LATERAL';
  return 'TREND';
}

function resolveCurrentPrice(c5: Capa5Output): number | null {
  const candidates = [
    (c5 as any).current_price,
    c5.trend?.operational_m5?.current_price,
    (c5 as any).price_data?.close,
    c5.ngeo05_context?.structure?.m5?.current_price,
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return null;
}

function buildNarradorInputFromCapa5(c5: Capa5Output, currentPrice: number): NarradorGlobalLateralInput {
  const ctx = c5.narrador_global_context ?? null;
  const ngeoCtx = (c5 as any).ngeo05_context ?? null;
  const macroStruct = ngeoCtx?.structure?.h1 ?? null;

  const timestampIso =
    typeof ctx?.timestampIso === 'string' && ctx.timestampIso.trim().length > 0
      ? ctx.timestampIso
      : new Date().toISOString();

  return {
    timestampIso,
    snapshotId: ngeoCtx?.snapshotId ?? c5.snapshotId ?? null,
    symbol: String(ctx?.symbol ?? ngeoCtx?.symbol ?? 'EURUSD'),
    currentPrice,
    pipSize: typeof ngeoCtx?.pipSize === 'number' ? ngeoCtx.pipSize : 0.0001,
    macroStructure: macroStruct
      ? {
          macro_range_zones: macroStruct.macro_range_zones ?? null,
          macro_support_levels: macroStruct.macro_support_levels ?? null,
          macro_resistance_levels: macroStruct.macro_resistance_levels ?? null,
          macro_nearest_structural_support: macroStruct.macro_nearest_structural_support ?? null,
          macro_nearest_structural_resistance: macroStruct.macro_nearest_structural_resistance ?? null,
          macro_strongest_support: macroStruct.macro_strongest_support ?? null,
          macro_strongest_resistance: macroStruct.macro_strongest_resistance ?? null,
          macro_compression_state: macroStruct.macro_compression_state ?? null,
          macro_upside_structural_space_pips: macroStruct.macro_upside_structural_space_pips ?? null,
          macro_downside_structural_space_pips: macroStruct.macro_downside_structural_space_pips ?? null,
        }
      : null,
    macroTrend: c5.trend?.macro_h1 ?? null,
    tacticalTrend: c5.trend?.tactical_m15 ?? null,
    operationalTrend: c5.trend?.operational_m5 ?? null,
    direction: c5.direction
      ? {
          h1: (c5.direction as any).macro ?? null,
          m15: (c5.direction as any).tactical ?? null,
          m5: (c5.direction as any).operational ?? null,
          micro: (c5.direction as any).micro ?? null,
        }
      : null,
    trigger: c5.trigger?.impulse ?? null,
    candles: ctx?.candles ?? null,
  };
}

function extraerDecisionesNeuronas(respuestas: NeuronResponse[]): ActiveNeuronDecisionInput[] {
  const out: ActiveNeuronDecisionInput[] = [];
  for (const r of respuestas) {
    if (!r || !r.questionId) continue;
    // Regla explícita del plan: excluir N-GEO-* (especialmente N-GEO-05)
    if (r.questionId.startsWith('N-GEO-')) continue;

    const meta = (r.metadata ?? {}) as Record<string, any>;
    const status = String(meta.status ?? r.value ?? 'UNKNOWN');
    const dir = meta.entry?.direction ?? meta.seeking_direction ?? null;
    const motivo =
      meta.entry?.motivo ??
      (Array.isArray(meta.waiting_for) && meta.waiting_for.length > 0 ? meta.waiting_for.join(',') : null) ??
      meta.not_applicable_reason ??
      r.nullReason ??
      null;

    out.push({
      neuron_id: r.questionId,
      familia: resolverFamiliaDeNeurona(r.questionId),
      status,
      direction: dir === 'BUY' || dir === 'SELL' ? dir : null,
      motivo: motivo ? String(motivo) : null,
    });
  }
  return out;
}

export class GobiernoRegimenCapa6 {
  public readonly modo: ModoGobiernoRegimen;
  private readonly baseDir?: string;
  private readonly configNarrador?: Partial<NarradorLateralConfig>;
  private readonly persistToDisk: boolean;
  private narrador: NarradorGlobalLateral | null = null;
  private caja: CajaNegraNarradorLateral | null = null;

  constructor(opts: {
    modo?: ModoGobiernoRegimen;
    baseDir?: string;
    configNarrador?: Partial<NarradorLateralConfig>;
  } = {}) {
    this.modo = opts.modo ?? 'SOLO_OBSERVACION';
    this.baseDir = opts.baseDir;
    this.configNarrador = opts.configNarrador;
    this.persistToDisk = Boolean(opts.baseDir || !process.env.NODE_TEST_CONTEXT);
  }

  public reset(): void {
    this.narrador = null;
    this.caja = null;
  }

  private ensureInitialized(): {
    narrador: NarradorGlobalLateral;
    caja: CajaNegraNarradorLateral | null;
  } {
    if (!this.narrador) {
      if (this.persistToDisk) {
        this.caja = new CajaNegraNarradorLateral(this.baseDir);
        const estadoPrevio = this.caja.cargarEstado();
        this.narrador = new NarradorGlobalLateral(this.configNarrador, estadoPrevio);
      } else {
        this.caja = null;
        this.narrador = new NarradorGlobalLateral(this.configNarrador);
      }
    }
    return { narrador: this.narrador, caja: this.caja };
  }

  public antesDeNeuronas(c5: Capa5Output): EvaluacionPreNeuronas | null {
    try {
      const currentPrice = resolveCurrentPrice(c5);
      if (currentPrice === null) return null;

      const { narrador } = this.ensureInitialized();
      const input = buildNarradorInputFromCapa5(c5, currentPrice);
      const evalRes = narrador.evaluar(input);
      const familias = evalRes.output.familias_habilitadas;

      const apagadasPorObs: string[] = [];
      for (const fam of ['TREND', 'LATERAL'] as const) {
        if (!familias.includes(fam)) {
          apagadasPorObs.push(...FAMILIAS_NEURONAS_CAPA6[fam]);
        }
      }

      const modoActual = this.modo;
      return {
        modo: modoActual,
        observadorActivo: true,
        output: evalRes.output,
        episodioCerradoReciente: evalRes.episodioCerradoReciente,
        episodioCerradoPostReinicio: evalRes.episodioCerradoPostReinicio,
        esHitoSignificativo: evalRes.esHitoSignificativo,
        familiasRecomendadasPorObservador: familias,
        neuronasApagadasPorObservador: apagadasPorObs,
        permiteEjecutarNeurona: (neuronId: string) => {
          if (modoActual === 'SOLO_OBSERVACION') return true;
          return familias.includes(resolverFamiliaDeNeurona(neuronId));
        },
      };
    } catch {
      return null;
    }
  }

  public despuesDeNeuronas(params: {
    pre: EvaluacionPreNeuronas | null;
    respuestasEstrategia: NeuronResponse[];
    k1Output?: K1Output | null;
  }): ResultadoObservacionPostNeuronas | null {
    const { pre, respuestasEstrategia, k1Output } = params;
    if (!pre) return null;

    try {
      const decisiones = extraerDecisionesNeuronas(respuestasEstrategia);
      const activasEmitiendo = decisiones.filter(d => d.status === 'ENTRY_FOUND' || d.status === 'SEEKING_ENTRY');

      pre.output.decisiones_neuronas_activas = activasEmitiendo.map(d => ({
        neuron_id: d.neuron_id,
        familia: d.familia ?? 'TREND',
        status: d.status,
        direction: d.direction ?? null,
        motivo: d.motivo ?? null,
      }));

      // Detectar discrepancia entre el sistema real y lo que habría hecho el observador
      const dispararonTrend = decisiones.filter(
        d => (d.familia ?? 'TREND') === 'TREND' && d.status === 'ENTRY_FOUND',
      );
      const trendEstabaApagadaEnObs = !pre.familiasRecomendadasPorObservador.includes('TREND');
      const k1Aprobo = Boolean(k1Output && k1Output.action !== 'HOLD');

      let comparativaObservador: string | null = null;
      let discrepanciaDetectada = false;

      if (trendEstabaApagadaEnObs && (dispararonTrend.length > 0 || k1Aprobo)) {
        discrepanciaDetectada = true;
        const realDesc = dispararonTrend.length > 0
          ? dispararonTrend.map(d => `${d.neuron_id}=${d.status}(${d.direction ?? ''})`).join(', ')
          : `K1=${k1Output?.action}`;
        const rangoDesc = pre.output.canal_h1
          ? `[${pre.output.canal_h1.piso_precio}–${pre.output.canal_h1.techo_precio}]`
          : '';
        comparativaObservador =
          `Sistema real activó ${realDesc}; Observador (${pre.output.estado_regimen} ${rangoDesc}) mantenía FAMILIA TREND APAGADA (habría evitado esa señal mientras no rompa muro interno).`;
      } else if (dispararonTrend.length > 0 && pre.output.estado_regimen === 'TRANSICION_EN_DISPUTA') {
        const realDesc = dispararonTrend.map(d => `${d.neuron_id}=${d.status}(${d.direction ?? ''})`).join(', ');
        comparativaObservador =
          `Sistema real activó ${realDesc} durante TRANSICION_EN_DISPUTA (Observador sí habilitaba ambas familias LATERAL + TREND).`;
      }

      const targetEpId = pre.episodioCerradoReciente?.episodio_id ?? pre.output.episodio_id;
      if (comparativaObservador) {
        const hito = {
          timestamp_iso: pre.output.timestamp_iso,
          tipo: discrepanciaDetectada ? 'DISCREPANCIA_OBSERVADOR' : 'DECISION_EN_DISPUTA',
          estado_regimen: pre.output.estado_regimen,
          sub_estado: pre.output.sub_estado,
          precio: pre.output.ubicacion_precio?.precio_actual ?? 0,
          detalle: comparativaObservador,
          alertas: discrepanciaDetectada ? ['DISCREPANCIA_TREND_EN_LATERALIDAD'] : [],
          decisiones_neuronas_activas: pre.output.decisiones_neuronas_activas,
        };
        const { narrador } = this.ensureInitialized();
        if (pre.episodioCerradoReciente && pre.episodioCerradoReciente.episodio_id === targetEpId) {
          pre.episodioCerradoReciente.hitos.push(hito);
        } else {
          narrador.agregarHitoExterno(targetEpId, hito);
        }
      }

      const { narrador, caja } = this.ensureInitialized();
      const estado = narrador.getEstadoPersistente();

      if (caja) {
        caja.registrarCiclo({
          estado,
          output: pre.output,
          episodioCerradoReciente: pre.episodioCerradoReciente,
          episodioCerradoPostReinicio: pre.episodioCerradoPostReinicio,
          esHitoSignificativo: pre.esHitoSignificativo || discrepanciaDetectada || dispararonTrend.length > 0,
          forzarBitacora: discrepanciaDetectada || dispararonTrend.length > 0,
          comparativaObservador,
        });
      }

      return {
        regimenObservador: pre.output,
        comparativaObservador,
        discrepanciaDetectada,
      };
    } catch {
      return null;
    }
  }
}

export const gobiernoRegimenCapa6 = new GobiernoRegimenCapa6({
  modo: MODO_GOBIERNO_CAPA6_VIGENTE,
});
