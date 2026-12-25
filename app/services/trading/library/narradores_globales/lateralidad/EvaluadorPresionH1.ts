import {
  type ActiveNeuronDecisionInput,
  type CanalLateralCongelado,
  type DecisionNeuronaAuxiliar,
  type DirBiasSimple,
  type MuroInternoEstado,
  type NarradorGlobalLateralInput,
  type NarradorLateralConfig,
  type TrendDirSimple,
  type UbicacionPrecioCanal,
  type VelaCerradaSimple,
} from '../contratos/NarradorGlobalTypes';

export interface CambioH1Evaluado {
  cambioDetectado: string | null;
  desde: TrendDirSimple | null;
  hacia: TrendDirSimple;
  fuerza: string | null;
  razon: string | null;
  alertaCambio: string | null;
}

export interface EvaluacionPresionAtaque {
  ladoAtacado: 'BEAR' | 'BULL' | null;
  enMitadAtaque: boolean;
  cercaDeBorde: boolean;
  enZonaBorde: boolean;
  muroInternoObjetivo: MuroInternoEstado | null;
  alertaAtaque: boolean;
  motivo: string;
}

export interface ContinuidadDireccionalEval {
  ok: boolean;
  resumen: string;
}

export function getUltimaVelaCerrada(
  raw: VelaCerradaSimple | VelaCerradaSimple[] | null | undefined,
): VelaCerradaSimple | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return raw.length > 0 ? raw[raw.length - 1] ?? null : null;
  }
  return raw;
}

export function normalizarDecisionesNeuronas(
  list: ActiveNeuronDecisionInput[] | null | undefined,
): DecisionNeuronaAuxiliar[] {
  if (!Array.isArray(list) || list.length === 0) return [];
  const out: DecisionNeuronaAuxiliar[] = [];
  for (const item of list) {
    if (!item || !item.neuron_id) continue;
    // Regla explícita del plan: nunca consumir N-GEO-05 como fuente del narrador lateral.
    if (item.neuron_id.toUpperCase().includes('N-GEO-05')) continue;
    out.push({
      neuron_id: item.neuron_id,
      familia: item.familia ?? 'TREND',
      status: item.status,
      direction: item.direction ?? null,
      motivo: item.motivo ?? null,
    });
  }
  return out;
}

export function evaluarCambioH1(
  prevH1: TrendDirSimple | null,
  input: NarradorGlobalLateralInput,
  ubicacion: UbicacionPrecioCanal | null,
): CambioH1Evaluado {
  const h1 = input.macroTrend;
  const actual: TrendDirSimple = h1?.macro_trend_direction ?? 'LATERAL';
  const fuerza = h1?.macro_trend_strength_class ?? null;
  const exhaust = h1?.macro_exhaustion_level ?? null;

  if (!prevH1 || prevH1 === actual) {
    return {
      cambioDetectado: null,
      desde: prevH1,
      hacia: actual,
      fuerza,
      razon: null,
      alertaCambio: null,
    };
  }

  const contextoUbicacion = ubicacion
    ? `en ${ubicacion.mitad_canal} (${ubicacion.pct_canal}% del canal, a ${ubicacion.dist_piso_zona_pips}p del piso y ${ubicacion.dist_techo_zona_pips}p del techo)`
    : 'sin canal congelado aún';

  let detallePivotes = '';
  if (actual === 'BAJISTA') {
    detallePivotes = 'H1 completó secuencia descendente (LL/LH con techo protegido intacto)';
  } else if (actual === 'ALCISTA') {
    detallePivotes = 'H1 completó secuencia ascendente (HH/HL con suelo protegido intacto)';
  } else {
    detallePivotes = 'H1 perdió progresión direccional o rompió nivel protegido interno';
  }

  const detalleFuerza = `fuerza=${fuerza ?? 'N/D'}, agotamiento=${exhaust ?? 'NINGUNO'}`;

  let diagnosticoUbicacion = '';
  let alertaCambio: string | null = null;
  if (ubicacion && actual !== 'LATERAL') {
    const apuntaAlBordeCercano =
      (actual === 'BAJISTA' && (ubicacion.mitad_canal === 'MITAD_INFERIOR' || ubicacion.mitad_canal === 'FUERA_PISO')) ||
      (actual === 'ALCISTA' && (ubicacion.mitad_canal === 'MITAD_SUPERIOR' || ubicacion.mitad_canal === 'FUERA_TECHO'));
    if (apuntaAlBordeCercano) {
      diagnosticoUbicacion = 'Apunta directo hacia el borde atacado del rango (señal de presión para salir de lateralidad).';
      alertaCambio = `H1_CAMBIO_A_${actual}_EN_${ubicacion.mitad_canal}`;
    } else {
      diagnosticoUbicacion = 'Ocurre en la mitad opuesta lejos de la frontera: recorrido interno dentro de la lateralidad, sin peligro inmediato de ruptura macro.';
      alertaCambio = `H1_CAMBIO_A_${actual}_INTERNO_EN_${ubicacion.mitad_canal}`;
    }
  } else if (actual === 'LATERAL') {
    diagnosticoUbicacion = 'H1 vuelve a clasificar lateralidad estructural.';
    alertaCambio = 'H1_RETORNA_A_LATERAL';
  }

  const razon = `${detallePivotes} (${detalleFuerza}) ${contextoUbicacion}. ${diagnosticoUbicacion}`.trim();
  return {
    cambioDetectado: `${prevH1} -> ${actual}`,
    desde: prevH1,
    hacia: actual,
    fuerza,
    razon,
    alertaCambio,
  };
}

function seleccionarMuroInternoObjetivo(
  canal: CanalLateralCongelado,
  lado: 'BEAR' | 'BULL',
  currentPrice: number,
): MuroInternoEstado | null {
  const sideFilter = lado === 'BEAR' ? 'SUPPORT' : 'RESISTANCE';
  const candidates = canal.muros_internos.filter(m => m.side === sideFilter);
  if (candidates.length === 0) return null;

  // Priorizar muros en la mitad atacada que aún no estén recuperados, ordenados por cercanía al precio o estado ROTO vigente
  const activos = candidates.filter(m => m.estado === 'INTACTO' || m.estado === 'ATACADO');
  if (activos.length > 0) {
    return activos.sort((a, b) => Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice))[0] ?? null;
  }
  const rotos = candidates.filter(m => m.estado === 'ROTO');
  if (rotos.length > 0) {
    return rotos.sort((a, b) => Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice))[0] ?? null;
  }
  return candidates[0] ?? null;
}

export function evaluarPresionAtaque(
  canal: CanalLateralCongelado,
  ubicacion: UbicacionPrecioCanal,
  input: NarradorGlobalLateralInput,
  config: NarradorLateralConfig,
): EvaluacionPresionAtaque {
  const h1Dir = input.macroTrend?.macro_trend_direction ?? 'LATERAL';
  const m15Dir = input.tacticalTrend?.trend_direction ?? 'LATERAL';
  const m5Dir = input.operationalTrend?.trend_direction ?? 'LATERAL';
  const dirM5 = input.direction?.m5?.direction ?? 'NEUTRAL';
  const dirM15 = input.direction?.m15?.direction ?? 'NEUTRAL';

  let ladoAtacado: 'BEAR' | 'BULL' | null = null;
  if (ubicacion.mitad_canal === 'MITAD_INFERIOR' || ubicacion.mitad_canal === 'FUERA_PISO') {
    if (h1Dir === 'BAJISTA' || (m15Dir === 'BAJISTA' && m5Dir === 'BAJISTA') || dirM15 === 'BEAR' || dirM5 === 'BEAR') {
      ladoAtacado = 'BEAR';
    }
  } else if (ubicacion.mitad_canal === 'MITAD_SUPERIOR' || ubicacion.mitad_canal === 'FUERA_TECHO') {
    if (h1Dir === 'ALCISTA' || (m15Dir === 'ALCISTA' && m5Dir === 'ALCISTA') || dirM15 === 'BULL' || dirM5 === 'BULL') {
      ladoAtacado = 'BULL';
    }
  }

  if (!ladoAtacado) {
    return {
      ladoAtacado: null,
      enMitadAtaque: false,
      cercaDeBorde: false,
      enZonaBorde: false,
      muroInternoObjetivo: null,
      alertaAtaque: false,
      motivo: 'Sin presión direccional hacia una frontera en la mitad actual del canal.',
    };
  }

  const muroObjetivo = seleccionarMuroInternoObjetivo(canal, ladoAtacado, ubicacion.precio_actual);
  const umbralCercania = Math.max(
    config.attackMaxDistancePips,
    Number((canal.ancho_pips * config.attackChannelEdgeFraction).toFixed(2)),
  );

  const distFrontera = ladoAtacado === 'BEAR' ? ubicacion.dist_piso_zona_pips : ubicacion.dist_techo_zona_pips;
  const distMuroInterno = muroObjetivo
    ? (ladoAtacado === 'BEAR'
        ? Math.max(0, Number(((ubicacion.precio_actual - muroObjetivo.zona[1]) / (input.pipSize ?? 0.0001)).toFixed(2)))
        : Math.max(0, Number(((muroObjetivo.zona[0] - ubicacion.precio_actual) / (input.pipSize ?? 0.0001)).toFixed(2))))
    : null;

  const enZonaFrontera =
    ladoAtacado === 'BEAR'
      ? ubicacion.precio_actual >= canal.piso_zona[0] && ubicacion.precio_actual <= canal.piso_zona[1]
      : ubicacion.precio_actual >= canal.techo_zona[0] && ubicacion.precio_actual <= canal.techo_zona[1];

  const enZonaInterno = Boolean(
    muroObjetivo && ubicacion.precio_actual >= muroObjetivo.zona[0] && ubicacion.precio_actual <= muroObjetivo.zona[1]
  );

  const enZonaBorde = enZonaFrontera || enZonaInterno;
  const cercaDeFrontera = distFrontera <= umbralCercania;
  const cercaDeInterno = distMuroInterno !== null && distMuroInterno <= umbralCercania;
  const cercaDeBorde = cercaDeFrontera || cercaDeInterno;

  const h1Apunta = (ladoAtacado === 'BEAR' && h1Dir === 'BAJISTA') || (ladoAtacado === 'BULL' && h1Dir === 'ALCISTA');
  const tfsMenoresApuntan =
    ladoAtacado === 'BEAR'
      ? (m15Dir === 'BAJISTA' || dirM15 === 'BEAR') && (m5Dir === 'BAJISTA' || dirM5 === 'BEAR')
      : (m15Dir === 'ALCISTA' || dirM15 === 'BULL') && (m5Dir === 'ALCISTA' || dirM5 === 'BULL');

  const alertaAtaque = cercaDeBorde && (h1Apunta || tfsMenoresApuntan);

  const objetivoDesc = muroObjetivo
    ? `muro interno ${muroObjetivo.level_ref} (${distMuroInterno}p) / frontera (${distFrontera}p)`
    : `frontera H1 (${distFrontera}p)`;

  const motivo = alertaAtaque
    ? `Presión ${ladoAtacado} en ${ubicacion.mitad_canal} cerca de ${objetivoDesc} (umbral ${umbralCercania}p).`
    : `Movimiento ${ladoAtacado} dentro de ${ubicacion.mitad_canal} aún a ${distFrontera}p de la frontera (umbral ${umbralCercania}p).`;

  return {
    ladoAtacado,
    enMitadAtaque: true,
    cercaDeBorde,
    enZonaBorde,
    muroInternoObjetivo: muroObjetivo,
    alertaAtaque,
    motivo,
  };
}

export function tieneContinuidadDireccionalSalida(
  lado: 'BEAR' | 'BULL',
  input: NarradorGlobalLateralInput,
  config: NarradorLateralConfig,
): ContinuidadDireccionalEval {
  const expected: DirBiasSimple = lado;
  const opposite: DirBiasSimple = lado === 'BEAR' ? 'BULL' : 'BEAR';

  const m15 = input.direction?.m15;
  const m5 = input.direction?.m5;
  const micro = input.direction?.micro;

  const m15Dir = m15?.direction ?? 'NEUTRAL';
  const m5Dir = m5?.direction ?? 'NEUTRAL';
  const microDir = micro?.micro_direction ?? 'NEUTRAL';

  const m15Er = m15?.directional_persistence?.efficiency_ratio ?? m15?.efficiency_ratio ?? null;
  const m5Er = m5?.directional_persistence?.efficiency_ratio ?? m5?.efficiency_ratio ?? null;
  const microEr = micro?.micro_efficiency_ratio ?? null;

  const m15Aligned = m15Dir === expected && (m15Er === null || m15Er >= config.minBreakoutEr);
  const m5Aligned = m5Dir === expected && (m5Er === null || m5Er >= config.minBreakoutEr);
  const microAligned = microDir === expected && (microEr === null || microEr >= config.minBreakoutEr);

  const strongContradiction = m15Dir === opposite && m5Dir === opposite;

  if (!strongContradiction && (m15Aligned || m5Aligned || (microAligned && (m15Dir === expected || m5Dir === expected)))) {
    return {
      ok: true,
      resumen: `Continuidad ${expected} confirmada (DIR M15=${m15Dir} ER=${m15Er ?? 'N/D'}, DIR M5=${m5Dir} ER=${m5Er ?? 'N/D'}, MICRO=${microDir}).`,
    };
  }

  return {
    ok: false,
    resumen: `Sin continuidad ${expected} suficiente (DIR M15=${m15Dir} ER=${m15Er ?? 'N/D'}, DIR M5=${m5Dir} ER=${m5Er ?? 'N/D'}, MICRO=${microDir}).`,
  };
}

export function formatearLecturaPilares(
  input: NarradorGlobalLateralInput,
  cambioH1: CambioH1Evaluado | null,
) {
  const h1 = input.macroTrend;
  const m15 = input.tacticalTrend;
  const m5 = input.operationalTrend;
  const d1 = input.direction?.h1;
  const d15 = input.direction?.m15;
  const d5 = input.direction?.m5;
  const mic = input.direction?.micro;

  const er1 = d1?.directional_persistence?.efficiency_ratio ?? d1?.efficiency_ratio;
  const er15 = d15?.directional_persistence?.efficiency_ratio ?? d15?.efficiency_ratio;
  const er5 = d5?.directional_persistence?.efficiency_ratio ?? d5?.efficiency_ratio;

  return {
    h1_trend: h1
      ? `${h1.macro_trend_direction} (${h1.macro_trend_strength_class ?? 'N/D'}${h1.macro_lateral_subtype && h1.macro_lateral_subtype !== 'NO_APLICA' ? '/' + h1.macro_lateral_subtype : ''})`
      : 'SIN_DATO',
    dir_h1: d1
      ? `${d1.direction ?? 'NEUTRAL'} (sc=${d1.directional_score?.toFixed?.(2) ?? 'N/D'}, ADX=${d1.directional_strength?.adx?.toFixed?.(1) ?? 'N/D'}, ER=${er1?.toFixed?.(2) ?? 'N/D'})`
      : 'SIN_DATO',
    m15_trend: m15 ? `${m15.trend_direction} (${m15.trend_phase ?? 'N/D'}/${m15.force_classification ?? 'N/D'})` : 'SIN_DATO',
    m5_trend: m5 ? `${m5.trend_direction} (${m5.trend_phase ?? 'N/D'}/${m5.force_classification ?? 'N/D'})` : 'SIN_DATO',
    dir_m15: d15 ? `${d15.direction ?? 'NEUTRAL'} (sc=${d15.directional_score?.toFixed?.(2) ?? 'N/D'}, ER=${er15?.toFixed?.(2) ?? 'N/D'})` : 'SIN_DATO',
    dir_m5: d5 ? `${d5.direction ?? 'NEUTRAL'} (sc=${d5.directional_score?.toFixed?.(2) ?? 'N/D'}, ER=${er5?.toFixed?.(2) ?? 'N/D'})` : 'SIN_DATO',
    micro_dir: mic ? `${mic.micro_direction ?? 'NEUTRAL'}[${mic.micro_directional_state ?? 'N/D'}] (sc=${mic.micro_directional_score?.toFixed?.(2) ?? 'N/D'})` : 'SIN_DATO',
    cambio_h1_detectado: cambioH1?.cambioDetectado
      ? `${cambioH1.cambioDetectado}: ${cambioH1.razon ?? ''}`.trim()
      : null,
  };
}
