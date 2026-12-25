/**
 * Contratos públicos y de estado interno para `narradores_globales`.
 *
 * Alcance estricto:
 * - Solo lectura de C1–C5 (Estructura H1, Trend H1/M15/M5, Dirección, Trigger y velas).
 * - Lectura auxiliar opcional de decisiones de neuronas activas (nunca N-GEO-05).
 * - Sin acoplamiento ni modificación de motores, clusters o neuronas existentes.
 */

export const EURUSD_DEFAULT_PIP_SIZE = 0.0001;

export type RegimenGlobalEstado =
  | 'LATERALIDAD_PROTEGIDA'
  | 'TRANSICION_EN_DISPUTA'
  | 'REGIMEN_TENDENCIAL';

export type SubEstadoLateral =
  | 'EQUILIBRIO_CENTRAL'
  | 'RECORRIDO_INTERNO'
  | 'ALERTA_ATAQUE_MURO'
  | 'PELEA_EN_BORDE'
  | 'ATACANDO_FRONTERA_FINAL'
  | 'ROMPIO_FRONTERA_SIN_CONSOLIDAR'
  | 'RECHAZO_Y_RETORNO'
  | 'SALIDA_CONFIRMADA';

export type FamiliaHabilitada = 'LATERAL' | 'TREND';

export type ModoGobiernoRegimen = 'SOLO_OBSERVACION' | 'GOBIERNO_ACTIVO';

export const MODO_GOBIERNO_CAPA6_VIGENTE: ModoGobiernoRegimen = 'SOLO_OBSERVACION';

export type TrendDirSimple = 'ALCISTA' | 'BAJISTA' | 'LATERAL';
export type DirBiasSimple = 'BULL' | 'BEAR' | 'NEUTRAL';

export interface VelaCerradaSimple {
  timeIso?: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface NivelEstructuraH1Input {
  level_ref: string;
  type: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zone_low: number;
  zone_high: number;
  strength?: number | null;
  distance_from_current_price_pips?: number | null;
  relative_position?: 'BELOW' | 'ABOVE' | 'AT_PRICE' | 'UNKNOWN';
  status?: string;
}

export interface RangoEstructuraH1Input {
  range_ref: string;
  upper_bound: number;
  lower_bound: number;
  midpoint: number;
  width_pips: number;
  upper_level_ref: string | null;
  lower_level_ref: string | null;
}

export interface MacroStructureInput {
  macro_range_zones?: RangoEstructuraH1Input[] | null;
  macro_support_levels?: NivelEstructuraH1Input[] | null;
  macro_resistance_levels?: NivelEstructuraH1Input[] | null;
  macro_nearest_structural_support?: Partial<NivelEstructuraH1Input> | null;
  macro_nearest_structural_resistance?: Partial<NivelEstructuraH1Input> | null;
  macro_strongest_support?: NivelEstructuraH1Input | null;
  macro_strongest_resistance?: NivelEstructuraH1Input | null;
  macro_compression_state?: string | null;
  macro_upside_structural_space_pips?: number | null;
  macro_downside_structural_space_pips?: number | null;
}

export interface MacroTrendInput {
  macro_trend_direction: TrendDirSimple;
  macro_lateral_subtype?: string | null;
  macro_trend_strength_class?: 'BAJA' | 'MEDIA' | 'ALTA' | string | null;
  macro_exhaustion_level?: string | null;
  macro_exhaustion_via?: string | null;
}

export interface TrendTfInput {
  trend_direction: TrendDirSimple;
  trend_phase?: string | null;
  force_classification?: string | null;
  force_score?: number | null;
}

export interface DirectionTfInput {
  direction?: DirBiasSimple | null;
  directional_score?: number | null;
  is_direction_clear?: boolean | null;
  directional_strength?: {
    adx?: number | null;
    classification?: string | null;
  } | null;
  directional_persistence?: {
    efficiency_ratio?: number | null;
    classification?: string | null;
  } | null;
  efficiency_ratio?: number | null;
}

export interface MicroDirectionInput {
  micro_direction?: DirBiasSimple | null;
  micro_directional_state?: 'CLEAR' | 'FORMING' | 'NEUTRAL' | string | null;
  micro_directional_score?: number | null;
  micro_directional_strength_class?: string | null;
  micro_efficiency_ratio?: number | null;
}

export interface TriggerInput {
  impulse_side?: DirBiasSimple | null;
  force_state?: string | null;
  entry_force_score?: number | null;
  efficiency_ratio?: number | null;
  continuation_capacity?: number | null;
}

export interface ActiveNeuronDecisionInput {
  neuron_id: string;
  familia?: FamiliaHabilitada;
  status: string;
  direction?: 'BUY' | 'SELL' | null;
  motivo?: string | null;
}

export interface NarradorGlobalLateralInput {
  timestampIso: string;
  snapshotId?: string | null;
  symbol?: string;
  currentPrice: number;
  pipSize?: number;
  macroStructure?: MacroStructureInput | null;
  macroTrend?: MacroTrendInput | null;
  tacticalTrend?: TrendTfInput | null;
  operationalTrend?: TrendTfInput | null;
  direction?: {
    h1?: DirectionTfInput | null;
    m15?: DirectionTfInput | null;
    m5?: DirectionTfInput | null;
    micro?: MicroDirectionInput | null;
  } | null;
  trigger?: TriggerInput | null;
  candles?: {
    h1?: VelaCerradaSimple | VelaCerradaSimple[] | null;
    m15?: VelaCerradaSimple | VelaCerradaSimple[] | null;
    m5?: VelaCerradaSimple | VelaCerradaSimple[] | null;
  } | null;
  /** Lectura auxiliar opcional de neuronas activas (nunca N-GEO-05). */
  activeNeuronDecisions?: ActiveNeuronDecisionInput[] | null;
}

export interface NarradorLateralConfig {
  /** Distancia máxima (pips) al borde o muro interno para emitir alerta de ataque. */
  attackMaxDistancePips: number;
  /** Porcentaje máximo de cercanía dentro del canal (0.20 = 20% desde el borde) como refuerzo proporcional en canales muy anchos. */
  attackChannelEdgeFraction: number;
  /** Bandas de zona por defecto (pips a cada lado) cuando un extremo de macro_range_zones carece de nivel S/R asociado. */
  fallbackZoneHalfWidthPips: number;
  /** Cierres M15 consecutivos estrictamente fuera de la zona frontera para confirmar salida tendencial sin esperar cierre H1. */
  frontierConfirmM15ConsecutiveCloses: number;
  /** ER mínimo en Dirección M15/M5 para considerar continuidad direccional real en salida. */
  minBreakoutEr: number;
  /** Mínimo ancho del canal H1 en pips para abrir un episodio lateral válido. */
  minChannelWidthPips: number;
}

export const DEFAULT_NARRADOR_LATERAL_CONFIG: NarradorLateralConfig = {
  attackMaxDistancePips: 15,
  attackChannelEdgeFraction: 0.18,
  fallbackZoneHalfWidthPips: 3,
  frontierConfirmM15ConsecutiveCloses: 2,
  minBreakoutEr: 0.15,
  minChannelWidthPips: 12,
};

export interface MuroInternoEstado {
  level_ref: string;
  side: 'SUPPORT' | 'RESISTANCE';
  price: number;
  zona: [number, number];
  estado: 'INTACTO' | 'ATACADO' | 'ROTO' | 'RECUPERADO';
  rotoEnIso?: string | null;
}

export interface CanalLateralCongelado {
  range_ref: string;
  techo_precio: number;
  techo_zona: [number, number];
  techo_level_ref: string | null;
  midpoint: number;
  piso_precio: number;
  piso_zona: [number, number];
  piso_level_ref: string | null;
  ancho_pips: number;
  creadoEnIso: string;
  actualizadoEnIso: string;
  muros_internos: MuroInternoEstado[];
}

export interface UbicacionPrecioCanal {
  precio_actual: number;
  mitad_canal: 'MITAD_SUPERIOR' | 'MITAD_INFERIOR' | 'FUERA_TECHO' | 'FUERA_PISO';
  pct_canal: number;
  dist_piso_zona_pips: number;
  dist_techo_zona_pips: number;
  dist_muro_interno_pips: number | null;
}

export interface DecisionNeuronaAuxiliar {
  neuron_id: string;
  familia: FamiliaHabilitada;
  status: string;
  direction: 'BUY' | 'SELL' | null;
  motivo: string | null;
}

export interface NarradorGlobalLateralOutput {
  episodio_id: string | null;
  timestamp_iso: string;
  estado_regimen: RegimenGlobalEstado;
  sub_estado: SubEstadoLateral;
  familias_habilitadas: FamiliaHabilitada[];

  canal_h1: {
    techo_precio: number;
    techo_zona: [number, number];
    midpoint: number;
    piso_precio: number;
    piso_zona: [number, number];
    ancho_pips: number;
    muro_interno_vigilado: {
      level_ref: string;
      price: number;
      zona: [number, number];
      estado: 'INTACTO' | 'ATACADO' | 'ROTO' | 'RECUPERADO';
    } | null;
  } | null;

  ubicacion_precio: UbicacionPrecioCanal | null;

  lectura_pilares: {
    h1_trend: string;
    dir_h1?: string;
    m15_trend: string;
    m5_trend: string;
    dir_m15: string;
    dir_m5: string;
    micro_dir: string;
    cambio_h1_detectado: string | null;
  };

  /** Lectura auxiliar de neuronas activas si emitieron veredicto en el ciclo (opcional; nunca consulta N-GEO-05). */
  decisiones_neuronas_activas: DecisionNeuronaAuxiliar[];

  alertas: string[];
  narrativa_humana: string;
  transicion_ocurrida: string | null;
}

export type MotivoCierreEpisodio =
  | 'SALIDA_BAJISTA_CONFIRMADA'
  | 'SALIDA_ALCISTA_CONFIRMADA'
  | 'REEMPLAZADO_POR_NUEVO_RANGO'
  | 'CIERRE_TRAS_REINICIO_SALIDA_BAJISTA'
  | 'CIERRE_TRAS_REINICIO_SALIDA_ALCISTA'
  | 'CIERRE_TRAS_REINICIO_RANGO_SUPERADO';

export interface CambioH1Registrado {
  timestamp_iso: string;
  desde: TrendDirSimple | null;
  hacia: TrendDirSimple;
  fuerza: string | null;
  precio: number;
  mitad_canal: string;
  pct_canal: number | null;
  razon: string;
}

export interface EventoHitoEpisodio {
  timestamp_iso: string;
  tipo: string;
  estado_regimen: RegimenGlobalEstado;
  sub_estado: SubEstadoLateral;
  precio: number;
  detalle: string;
  alertas: string[];
  decisiones_neuronas_activas?: DecisionNeuronaAuxiliar[];
}

export interface EpisodioLateralActivo {
  episodio_id: string;
  symbol: string;
  date_key: string;
  iniciado_en_iso: string;
  ultima_actualizacion_iso: string;
  estado_regimen: RegimenGlobalEstado;
  sub_estado: SubEstadoLateral;
  lado_disputa: 'BULL' | 'BEAR' | null;
  canal: CanalLateralCongelado;
  ultimo_h1_trend: TrendDirSimple | null;
  ultimo_h1_vela_iso: string | null;
  ultima_m15_vela_iso: string | null;
  cierres_m15_fuera_consecutivos: number;
  lado_cierres_fuera: 'BULL' | 'BEAR' | null;
  rebotes_techo: number;
  rebotes_piso: number;
  en_zona_borde_anterior: 'TECHO' | 'PISO' | null;
  cambios_h1: CambioH1Registrado[];
  hitos: EventoHitoEpisodio[];
  cerrado_en_iso?: string | null;
  motivo_cierre?: MotivoCierreEpisodio | null;
}

export interface IndiceEpisodioItem {
  episodio_id: string;
  symbol: string;
  date_key: string;
  iniciado_en_iso: string;
  cerrado_en_iso: string | null;
  estado_final: RegimenGlobalEstado;
  motivo_cierre: MotivoCierreEpisodio | null;
  piso_precio: number;
  techo_precio: number;
  ancho_pips: number;
  total_cambios_h1: number;
  total_hitos: number;
  archivo_episodio: string;
}

export interface EstadoPersistenteNarradorLateral {
  version: '1.0.0';
  ultimo_timestamp_iso: string | null;
  ultimo_h1_trend: TrendDirSimple | null;
  ultimo_estado_regimen: RegimenGlobalEstado;
  episodio_activo: EpisodioLateralActivo | null;
  secuencia_diaria: Record<string, number>;
}
