import {
  DEFAULT_NARRADOR_LATERAL_CONFIG,
  EURUSD_DEFAULT_PIP_SIZE,
  type CanalLateralCongelado,
  type EpisodioLateralActivo,
  type EstadoPersistenteNarradorLateral,
  type MotivoCierreEpisodio,
  type NarradorGlobalLateralInput,
  type NarradorGlobalLateralOutput,
  type NarradorLateralConfig,
} from '../contratos/NarradorGlobalTypes';
import {
  calcularUbicacionPrecioEnCanal,
  construirCanalLateralH1,
  debeIniciarLateralidadH1,
  sincronizarCanalCongelado,
} from './DetectorCanalLateralH1';
import {
  evaluarCambioH1,
  evaluarPresionAtaque,
  formatearLecturaPilares,
  getUltimaVelaCerrada,
  normalizarDecisionesNeuronas,
} from './EvaluadorPresionH1';
import { evaluarTransicionEstadoLateral } from './MaquinaEstadosLateralidad';

function extractDateKey(timestampIso: string): string {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(timestampIso);
  if (m) return m[0];
  const parsed = new Date(timestampIso);
  if (Number.isFinite(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Cerebro/Agente Global de Lateralidad (`narradores_globales`).
 *
 * Vigila continuamente Estructura H1, Trend (H1/M15/M5), Dirección y velas cerradas
 * desde el nacimiento de la lateralidad H1 hasta su salida confirmada o rechazo.
 * Solo lectura sobre C1–C5; lectura auxiliar opcional de decisiones de neuronas activas
 * (nunca consulta N-GEO-05).
 */
export class NarradorGlobalLateral {
  private readonly config: NarradorLateralConfig;
  private estado: EstadoPersistenteNarradorLateral;
  private pendienteReconciliacionPostReinicio: boolean;

  constructor(
    config: Partial<NarradorLateralConfig> = {},
    estadoInicial?: EstadoPersistenteNarradorLateral | null,
  ) {
    this.config = { ...DEFAULT_NARRADOR_LATERAL_CONFIG, ...config };
    this.estado = estadoInicial
      ? JSON.parse(JSON.stringify(estadoInicial))
      : this.crearEstadoVacio();
    this.pendienteReconciliacionPostReinicio = Boolean(this.estado.episodio_activo);
  }

  private crearEstadoVacio(): EstadoPersistenteNarradorLateral {
    return {
      version: '1.0.0',
      ultimo_timestamp_iso: null,
      ultimo_h1_trend: null,
      ultimo_estado_regimen: 'REGIMEN_TENDENCIAL',
      episodio_activo: null,
      secuencia_diaria: {},
    };
  }

  public getEstadoPersistente(): EstadoPersistenteNarradorLateral {
    return JSON.parse(JSON.stringify(this.estado));
  }

  public cargarEstadoPersistente(estado: EstadoPersistenteNarradorLateral): void {
    this.estado = JSON.parse(JSON.stringify(estado));
    this.pendienteReconciliacionPostReinicio = Boolean(this.estado.episodio_activo);
  }

  public reset(): void {
    this.estado = this.crearEstadoVacio();
    this.pendienteReconciliacionPostReinicio = false;
  }

  public agregarHitoExterno(
    episodioId: string | null | undefined,
    hito: EpisodioLateralActivo['hitos'][number],
  ): void {
    if (!episodioId || !this.estado.episodio_activo) return;
    if (this.estado.episodio_activo.episodio_id === episodioId) {
      this.estado.episodio_activo.hitos.push(hito);
    }
  }

  private reconciliarPostReinicio(
    episodio: EpisodioLateralActivo,
    input: NarradorGlobalLateralInput,
  ): {
    cerrado: EpisodioLateralActivo | null;
    notaRetoma: string | null;
    alertaRetoma: string | null;
  } {
    const px = input.currentPrice;
    const canal = episodio.canal;
    const lastH1 = getUltimaVelaCerrada(input.candles?.h1);
    const lastM15 = getUltimaVelaCerrada(input.candles?.m15);
    const h1Close = lastH1?.close ?? null;
    const m15Close = lastM15?.close ?? null;

    // Verificar si Estructura H1 ya reporta un rango nuevo totalmente desplazado sin solape con el guardado
    const ranges = Array.isArray(input.macroStructure?.macro_range_zones)
      ? input.macroStructure!.macro_range_zones
      : [];
    let rangoDesplazadoSinSolape = false;
    if (ranges.length > 0 && ranges[0]) {
      const nr = ranges[0];
      const haySolape = Math.min(canal.techo_precio, nr.upper_bound) >= Math.max(canal.piso_precio, nr.lower_bound);
      if (!haySolape) rangoDesplazadoSinSolape = true;
    }

    const fueraPorDebajo =
      px < canal.piso_zona[0] &&
      ((h1Close !== null && h1Close < canal.piso_zona[0]) ||
        (m15Close !== null && m15Close < canal.piso_zona[0]) ||
        (h1Close === null && m15Close === null));

    const fueraPorEncima =
      px > canal.techo_zona[1] &&
      ((h1Close !== null && h1Close > canal.techo_zona[1]) ||
        (m15Close !== null && m15Close > canal.techo_zona[1]) ||
        (h1Close === null && m15Close === null));

    let motivoCierre: MotivoCierreEpisodio | null = null;
    if (fueraPorDebajo) motivoCierre = 'CIERRE_TRAS_REINICIO_SALIDA_BAJISTA';
    else if (fueraPorEncima) motivoCierre = 'CIERRE_TRAS_REINICIO_SALIDA_ALCISTA';
    else if (rangoDesplazadoSinSolape) motivoCierre = 'CIERRE_TRAS_REINICIO_RANGO_SUPERADO';

    if (motivoCierre) {
      const detalle =
        `Verificación post-reinicio: episodio ${episodio.episodio_id} cerrado automáticamente (${motivoCierre}). ` +
        `Precio actual=${px} frente al canal previo [${canal.piso_zona[0].toFixed(5)} – ${canal.techo_zona[1].toFixed(5)}].`;
      episodio.estado_regimen = 'REGIMEN_TENDENCIAL';
      episodio.sub_estado = 'SALIDA_CONFIRMADA';
      episodio.cerrado_en_iso = input.timestampIso;
      episodio.motivo_cierre = motivoCierre;
      episodio.ultima_actualizacion_iso = input.timestampIso;
      episodio.hitos.push({
        timestamp_iso: input.timestampIso,
        tipo: motivoCierre,
        estado_regimen: 'REGIMEN_TENDENCIAL',
        sub_estado: 'SALIDA_CONFIRMADA',
        precio: px,
        detalle,
        alertas: [motivoCierre],
      });
      this.estado.episodio_activo = null;
      return {
        cerrado: JSON.parse(JSON.stringify(episodio)),
        notaRetoma: null,
        alertaRetoma: null,
      };
    }

    const desdeIso = this.estado.ultimo_timestamp_iso ?? episodio.ultima_actualizacion_iso;
    const notaRetoma =
      `Verificación post-reinicio (corte previo desde ${desdeIso}): precio actual=${px} continúa dentro del canal protegido ` +
      `[${canal.piso_zona[0].toFixed(5)} – ${canal.techo_zona[1].toFixed(5)}]; se retoma episodio ${episodio.episodio_id}.`;
    return {
      cerrado: null,
      notaRetoma,
      alertaRetoma: 'VERIFICACION_POST_REINICIO',
    };
  }

  private siguienteEpisodioId(dateKey: string): string {
    const compact = dateKey.replace(/-/g, '');
    const seq = (this.estado.secuencia_diaria[dateKey] ?? 0) + 1;
    this.estado.secuencia_diaria[dateKey] = seq;
    return `LAT-H1-${compact}-${String(seq).padStart(2, '0')}`;
  }

  public evaluar(input: NarradorGlobalLateralInput): {
    output: NarradorGlobalLateralOutput;
    episodioCerradoReciente: EpisodioLateralActivo | null;
    episodioCerradoPostReinicio: EpisodioLateralActivo | null;
    esHitoSignificativo: boolean;
  } {
    const pipSize = input.pipSize ?? EURUSD_DEFAULT_PIP_SIZE;
    const symbol = input.symbol ?? 'EURUSD';
    const dateKey = extractDateKey(input.timestampIso);
    const decisionesAuxiliares = normalizarDecisionesNeuronas(input.activeNeuronDecisions);

    let episodio = this.estado.episodio_activo;
    let episodioCerradoReciente: EpisodioLateralActivo | null = null;
    let episodioCerradoPostReinicio: EpisodioLateralActivo | null = null;
    let esHitoSignificativo = false;
    let transicionInicio: string | null = null;
    let notaReconciliacion: string | null = null;
    let alertaReconciliacion: string | null = null;

    // 0. Reconciliación automática tras reinicio o corte de luz
    if (this.pendienteReconciliacionPostReinicio && episodio) {
      this.pendienteReconciliacionPostReinicio = false;
      const rec = this.reconciliarPostReinicio(episodio, input);
      if (rec.cerrado) {
        episodioCerradoPostReinicio = rec.cerrado;
        episodioCerradoReciente = rec.cerrado;
        episodio = null;
        esHitoSignificativo = true;
      } else if (rec.notaRetoma) {
        notaReconciliacion = rec.notaRetoma;
        alertaReconciliacion = rec.alertaRetoma;
        esHitoSignificativo = true;
      }
    } else {
      this.pendienteReconciliacionPostReinicio = false;
    }

    // 1. Si no hay episodio lateral activo, verificar si inicia uno nuevo
    if (!episodio && debeIniciarLateralidadH1(input.currentPrice, input.macroStructure, input.macroTrend, this.config, pipSize)) {
      const canal = input.macroStructure
        ? construirCanalLateralH1(input.timestampIso, input.macroStructure, this.config, pipSize)
        : null;

      if (canal) {
        const episodioId = this.siguienteEpisodioId(dateKey);
        episodio = {
          episodio_id: episodioId,
          symbol,
          date_key: dateKey,
          iniciado_en_iso: input.timestampIso,
          ultima_actualizacion_iso: input.timestampIso,
          estado_regimen: 'LATERALIDAD_PROTEGIDA',
          sub_estado: 'EQUILIBRIO_CENTRAL',
          lado_disputa: null,
          canal,
          ultimo_h1_trend: this.estado.ultimo_h1_trend,
          ultimo_h1_vela_iso: null,
          ultima_m15_vela_iso: null,
          cierres_m15_fuera_consecutivos: 0,
          lado_cierres_fuera: null,
          rebotes_techo: 0,
          rebotes_piso: 0,
          en_zona_borde_anterior: null,
          cambios_h1: [],
          hitos: [],
        };
        this.estado.episodio_activo = episodio;
        esHitoSignificativo = true;
        transicionInicio = 'REGIMEN_TENDENCIAL -> LATERALIDAD_PROTEGIDA';
      }
    }

    // 2. Caso sin lateralidad activa: mercado operando en régimen tendencial libre
    if (!episodio) {
      const cambioH1 = evaluarCambioH1(this.estado.ultimo_h1_trend, input, null);
      const pilares = formatearLecturaPilares(input, cambioH1);
      const h1Actual = input.macroTrend?.macro_trend_direction ?? 'LATERAL';
      const cierreTxt = episodioCerradoPostReinicio
        ? `${episodioCerradoPostReinicio.motivo_cierre} (${episodioCerradoPostReinicio.episodio_id}). `
        : '';
      const alertas: string[] = episodioCerradoPostReinicio?.motivo_cierre
        ? [episodioCerradoPostReinicio.motivo_cierre]
        : [];
      if (cambioH1.alertaCambio) {
        alertas.push(cambioH1.alertaCambio);
        esHitoSignificativo = true;
      }

      this.estado.ultimo_timestamp_iso = input.timestampIso;
      this.estado.ultimo_h1_trend = h1Actual;
      this.estado.ultimo_estado_regimen = 'REGIMEN_TENDENCIAL';

      const output: NarradorGlobalLateralOutput = {
        episodio_id: null,
        timestamp_iso: input.timestampIso,
        estado_regimen: 'REGIMEN_TENDENCIAL',
        sub_estado: 'SALIDA_CONFIRMADA',
        familias_habilitadas: ['TREND'],
        canal_h1: null,
        ubicacion_precio: null,
        lectura_pilares: pilares,
        decisiones_neuronas_activas: decisionesAuxiliares,
        alertas,
        narrativa_humana:
          cierreTxt +
          (cambioH1.razon ??
            `Sin canal lateral H1 activo en Estructura H1; mercado en REGIMEN_TENDENCIAL (familia TREND habilitada, H1=${h1Actual}).`),
        transicion_ocurrida: episodioCerradoPostReinicio
          ? `${episodioCerradoPostReinicio.estado_regimen} -> REGIMEN_TENDENCIAL`
          : null,
      };

      return { output, episodioCerradoReciente, episodioCerradoPostReinicio, esHitoSignificativo };
    }

    // 3. Con episodio lateral activo: sincronizar canal congelado y ubicar precio
    episodio.canal = sincronizarCanalCongelado(
      episodio.canal,
      input.timestampIso,
      input.currentPrice,
      input.macroStructure,
      this.config,
      pipSize,
    );
    episodio.ultima_actualizacion_iso = input.timestampIso;

    const prevSubEstado = episodio.sub_estado;
    const prevRegimen = episodio.estado_regimen;

    const presionPrevia = evaluarPresionAtaque(
      episodio.canal,
      calcularUbicacionPrecioEnCanal(input.currentPrice, episodio.canal, null, pipSize),
      input,
      this.config,
    );
    const ubicacion = calcularUbicacionPrecioEnCanal(
      input.currentPrice,
      episodio.canal,
      presionPrevia.muroInternoObjetivo,
      pipSize,
    );
    const presion = evaluarPresionAtaque(episodio.canal, ubicacion, input, this.config);

    // 4. Evaluar cambio de Trend H1 (el pilar más lento y fuerte)
    const h1Actual = input.macroTrend?.macro_trend_direction ?? 'LATERAL';
    const cambioH1 = evaluarCambioH1(this.estado.ultimo_h1_trend, input, ubicacion);
    if (cambioH1.cambioDetectado && cambioH1.razon) {
      episodio.cambios_h1.push({
        timestamp_iso: input.timestampIso,
        desde: cambioH1.desde,
        hacia: cambioH1.hacia,
        fuerza: cambioH1.fuerza,
        precio: input.currentPrice,
        mitad_canal: ubicacion.mitad_canal,
        pct_canal: ubicacion.pct_canal,
        razon: cambioH1.razon,
      });
      esHitoSignificativo = true;
    }

    // 5. Ejecutar máquina de estados
    const res = evaluarTransicionEstadoLateral(episodio, ubicacion, presion, input, this.config);
    const alertas = [...res.alertas];
    if (cambioH1.alertaCambio) alertas.unshift(cambioH1.alertaCambio);
    if (transicionInicio) alertas.unshift('INICIO_LATERALIDAD_H1');
    if (alertaReconciliacion) alertas.unshift(alertaReconciliacion);
    if (episodioCerradoPostReinicio?.motivo_cierre) alertas.unshift(episodioCerradoPostReinicio.motivo_cierre);

    if (
      transicionInicio ||
      notaReconciliacion ||
      res.transicionOcurrida ||
      res.subEstado !== prevSubEstado ||
      res.estadoRegimen !== prevRegimen ||
      decisionesAuxiliares.some(d => d.status === 'ENTRY_FOUND')
    ) {
      esHitoSignificativo = true;
    }

    const narrativaPartes: string[] = [];
    if (notaReconciliacion) {
      narrativaPartes.push(notaReconciliacion);
    }
    if (episodioCerradoPostReinicio) {
      narrativaPartes.push(
        `Episodio previo ${episodioCerradoPostReinicio.episodio_id} cerrado tras reinicio (${episodioCerradoPostReinicio.motivo_cierre}).`,
      );
    }
    if (transicionInicio) {
      narrativaPartes.push(
        `Inicio de episodio lateral ${episodio.episodio_id}: canal H1 [${episodio.canal.piso_precio} – ${episodio.canal.techo_precio}] (${episodio.canal.ancho_pips}p, midpoint=${episodio.canal.midpoint.toFixed(5)}).`,
      );
    }
    if (cambioH1.razon) {
      narrativaPartes.push(`Cambio H1 (${cambioH1.cambioDetectado}): ${cambioH1.razon}`);
    }
    const dirH1 = input.direction?.h1;
    if (dirH1?.direction) {
      const dScore = typeof dirH1.directional_score === 'number' ? ` (${dirH1.directional_score.toFixed(2)})` : '';
      const dAdx = typeof dirH1.directional_strength?.adx === 'number' ? ` ADX=${dirH1.directional_strength.adx.toFixed(1)}` : '';
      const dErVal = dirH1.directional_persistence?.efficiency_ratio ?? dirH1.efficiency_ratio;
      const dEr = typeof dErVal === 'number' ? ` ER=${dErVal.toFixed(2)}` : '';
      narrativaPartes.push(`Dir H1: ${dirH1.direction}${dScore}${dAdx}${dEr}.`);
    }
    narrativaPartes.push(res.detalleNarrativo);
    if (decisionesAuxiliares.length > 0) {
      const resumenDec = decisionesAuxiliares
        .map(d => `${d.neuron_id}=${d.status}${d.direction ? `(${d.direction})` : ''}`)
        .join(', ');
      narrativaPartes.push(`Neuronas activas observadas: ${resumenDec}.`);
    }

    const narrativaHumana = narrativaPartes.join(' ');

    if (esHitoSignificativo) {
      episodio.hitos.push({
        timestamp_iso: input.timestampIso,
        tipo: transicionInicio
          ? 'INICIO_EPISODIO'
          : res.transicionOcurrida ?? (cambioH1.cambioDetectado ? 'CAMBIO_H1' : (notaReconciliacion ? 'VERIFICACION_POST_REINICIO' : res.subEstado)),
        estado_regimen: res.estadoRegimen,
        sub_estado: res.subEstado,
        precio: input.currentPrice,
        detalle: narrativaHumana,
        alertas,
        decisiones_neuronas_activas: decisionesAuxiliares.length > 0 ? decisionesAuxiliares : undefined,
      });
    }

    const canalSalida = formatCanalSalida(episodio.canal, presion.muroInternoObjetivo);
    const transicionOcurrida = res.transicionOcurrida ?? transicionInicio;

    this.estado.ultimo_timestamp_iso = input.timestampIso;
    this.estado.ultimo_h1_trend = h1Actual;
    this.estado.ultimo_estado_regimen = res.estadoRegimen;
    episodio.ultimo_h1_trend = h1Actual;

    if (res.episodioCerrado && res.motivoCierre) {
      episodio.cerrado_en_iso = input.timestampIso;
      episodio.motivo_cierre = res.motivoCierre;
      episodioCerradoReciente = JSON.parse(JSON.stringify(episodio));
      this.estado.episodio_activo = null;
    }

    const output: NarradorGlobalLateralOutput = {
      episodio_id: episodio.episodio_id,
      timestamp_iso: input.timestampIso,
      estado_regimen: res.estadoRegimen,
      sub_estado: res.subEstado,
      familias_habilitadas: res.familiasHabilitadas,
      canal_h1: canalSalida,
      ubicacion_precio: ubicacion,
      lectura_pilares: formatearLecturaPilares(input, cambioH1),
      decisiones_neuronas_activas: decisionesAuxiliares,
      alertas,
      narrativa_humana: narrativaHumana,
      transicion_ocurrida: transicionOcurrida,
    };

    return { output, episodioCerradoReciente, episodioCerradoPostReinicio, esHitoSignificativo };
  }
}

function formatCanalSalida(
  canal: CanalLateralCongelado,
  muroVigilado: ReturnType<typeof evaluarPresionAtaque>['muroInternoObjetivo'],
): NarradorGlobalLateralOutput['canal_h1'] {
  return {
    techo_precio: canal.techo_precio,
    techo_zona: canal.techo_zona,
    midpoint: canal.midpoint,
    piso_precio: canal.piso_precio,
    piso_zona: canal.piso_zona,
    ancho_pips: canal.ancho_pips,
    muro_interno_vigilado: muroVigilado
      ? {
          level_ref: muroVigilado.level_ref,
          price: muroVigilado.price,
          zona: muroVigilado.zona,
          estado: muroVigilado.estado,
        }
      : null,
  };
}
