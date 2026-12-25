import {
  type CanalLateralCongelado,
  type EpisodioLateralActivo,
  type FamiliaHabilitada,
  type MacroStructureInput,
  type MuroInternoEstado,
  type NarradorGlobalLateralInput,
  type NarradorLateralConfig,
  type RegimenGlobalEstado,
  type SubEstadoLateral,
  type UbicacionPrecioCanal,
} from '../contratos/NarradorGlobalTypes';
import {
  type EvaluacionPresionAtaque,
  getUltimaVelaCerrada,
  tieneContinuidadDireccionalSalida,
} from './EvaluadorPresionH1';

export interface ResultadoMaquinaEstados {
  estadoRegimen: RegimenGlobalEstado;
  subEstado: SubEstadoLateral;
  familiasHabilitadas: FamiliaHabilitada[];
  transicionOcurrida: string | null;
  alertas: string[];
  episodioCerrado: boolean;
  motivoCierre: 'SALIDA_BAJISTA_CONFIRMADA' | 'SALIDA_ALCISTA_CONFIRMADA' | null;
  detalleNarrativo: string;
}

function muroSigueActivoComoBarrera(
  muro: MuroInternoEstado,
  canal: CanalLateralCongelado,
  currentPrice: number,
  macroStructure: MacroStructureInput | null | undefined,
): boolean {
  if (!macroStructure) return false;
  const list =
    muro.side === 'SUPPORT'
      ? macroStructure.macro_support_levels
      : macroStructure.macro_resistance_levels;
  if (!Array.isArray(list)) return false;

  const frontierRef = muro.side === 'SUPPORT' ? canal.piso_level_ref : canal.techo_level_ref;

  const match = list.find(l => {
    if (!l) return false;
    if (frontierRef && l.level_ref === frontierRef) return false;
    if (l.level_ref === muro.level_ref) return true;
    // Misma vecindad de precio (no la frontera): si el level_ref cambió por índice de pivote pero sigue en el mismo muro interno
    return (
      Math.abs(l.price - muro.price) <= Math.max(0.0002, (muro.zona[1] - muro.zona[0]) * 0.5) &&
      Math.min(l.zone_high, muro.zona[1]) >= Math.max(l.zone_low, muro.zona[0])
    );
  });
  if (!match) return false;
  if (muro.side === 'SUPPORT') {
    return currentPrice >= match.zone_low && match.relative_position !== 'ABOVE';
  }
  return currentPrice <= match.zone_high && match.relative_position !== 'BELOW';
}

function detectarRupturaMuroInterno(
  canal: CanalLateralCongelado,
  lado: 'BEAR' | 'BULL',
  currentPrice: number,
  m15Close: number | null,
  h1Close: number | null,
  macroStructure: MacroStructureInput | null | undefined,
  timestampIso: string,
): MuroInternoEstado | null {
  const sideFilter = lado === 'BEAR' ? 'SUPPORT' : 'RESISTANCE';
  const candidates = canal.muros_internos.filter(
    m => m.side === sideFilter && (m.estado === 'INTACTO' || m.estado === 'ATACADO' || m.estado === 'RECUPERADO'),
  );
  if (candidates.length === 0) return null;
  if (m15Close === null && h1Close === null) return null;

  for (const muro of candidates) {
    const closedBeyond =
      lado === 'BEAR'
        ? (m15Close !== null && m15Close < muro.zona[0]) || (h1Close !== null && h1Close < muro.zona[0])
        : (m15Close !== null && m15Close > muro.zona[1]) || (h1Close !== null && h1Close > muro.zona[1]);

    const priceBeyond = lado === 'BEAR' ? currentPrice < muro.zona[0] : currentPrice > muro.zona[1];
    const barreraAunPresente = muroSigueActivoComoBarrera(muro, canal, currentPrice, macroStructure);

    if (closedBeyond && priceBeyond && !barreraAunPresente) {
      muro.estado = 'ROTO';
      muro.rotoEnIso = timestampIso;
      return muro;
    }
  }
  return null;
}

function detectarRecuperacionMuroInterno(
  canal: CanalLateralCongelado,
  ladoDisputa: 'BEAR' | 'BULL',
  currentPrice: number,
  m15Close: number | null,
  h1Close: number | null,
): MuroInternoEstado | null {
  const sideFilter = ladoDisputa === 'BEAR' ? 'SUPPORT' : 'RESISTANCE';
  const rotos = canal.muros_internos.filter(m => m.side === sideFilter && m.estado === 'ROTO');
  if (rotos.length === 0) return null;

  for (const muro of rotos) {
    const recoveredByClose =
      ladoDisputa === 'BEAR'
        ? (m15Close !== null && m15Close > muro.zona[1]) || (h1Close !== null && h1Close > muro.zona[1])
        : (m15Close !== null && m15Close < muro.zona[0]) || (h1Close !== null && h1Close < muro.zona[0]);
    const priceInsideRecovered =
      ladoDisputa === 'BEAR' ? currentPrice > muro.zona[1] : currentPrice < muro.zona[0];

    if (recoveredByClose && priceInsideRecovered) {
      muro.estado = 'RECUPERADO';
      return muro;
    }
  }
  return null;
}

/**
 * Ejecuta un paso de la máquina de estados sobre el episodio activo:
 * `LATERALIDAD_PROTEGIDA` ↔ `TRANSICION_EN_DISPUTA` → `REGIMEN_TENDENCIAL`.
 */
export function evaluarTransicionEstadoLateral(
  episodio: EpisodioLateralActivo,
  ubicacion: UbicacionPrecioCanal,
  presion: EvaluacionPresionAtaque,
  input: NarradorGlobalLateralInput,
  config: NarradorLateralConfig,
): ResultadoMaquinaEstados {
  const alertas: string[] = [];
  const canal = episodio.canal;
  const px = input.currentPrice;

  const lastM15 = getUltimaVelaCerrada(input.candles?.m15);
  const lastH1 = getUltimaVelaCerrada(input.candles?.h1);
  const m15Close = lastM15?.close ?? null;
  const h1Close = lastH1?.close ?? null;

  const m15Key = lastM15?.timeIso ?? `M15:${input.timestampIso}:${m15Close ?? 'none'}`;
  const isNewM15Candle = lastM15 !== null && m15Key !== episodio.ultima_m15_vela_iso;
  if (isNewM15Candle) {
    episodio.ultima_m15_vela_iso = m15Key;
  }

  const h1Key = lastH1?.timeIso ?? null;
  const isNewH1Candle = lastH1 !== null && (h1Key === null || h1Key !== episodio.ultimo_h1_vela_iso);
  if (isNewH1Candle && h1Key !== null) {
    episodio.ultimo_h1_vela_iso = h1Key;
  }

  // Contar toques/rebotes en bordes
  const enPisoZona = px >= canal.piso_zona[0] && px <= canal.piso_zona[1];
  const enTechoZona = px >= canal.techo_zona[0] && px <= canal.techo_zona[1];
  if (enPisoZona && episodio.en_zona_borde_anterior !== 'PISO') {
    episodio.rebotes_piso += 1;
    episodio.en_zona_borde_anterior = 'PISO';
  } else if (enTechoZona && episodio.en_zona_borde_anterior !== 'TECHO') {
    episodio.rebotes_techo += 1;
    episodio.en_zona_borde_anterior = 'TECHO';
  } else if (!enPisoZona && !enTechoZona) {
    episodio.en_zona_borde_anterior = null;
  }

  //Actualizar contador de cierres M15 consecutivos fuera de la frontera macro
  if (isNewM15Candle && m15Close !== null) {
    if (m15Close < canal.piso_zona[0]) {
      episodio.cierres_m15_fuera_consecutivos =
        episodio.lado_cierres_fuera === 'BEAR' ? episodio.cierres_m15_fuera_consecutivos + 1 : 1;
      episodio.lado_cierres_fuera = 'BEAR';
    } else if (m15Close > canal.techo_zona[1]) {
      episodio.cierres_m15_fuera_consecutivos =
        episodio.lado_cierres_fuera === 'BULL' ? episodio.cierres_m15_fuera_consecutivos + 1 : 1;
      episodio.lado_cierres_fuera = 'BULL';
    } else {
      episodio.cierres_m15_fuera_consecutivos = 0;
      episodio.lado_cierres_fuera = null;
    }
  }

  // ── DESDE LATERALIDAD_PROTEGIDA ─────────────────────────────────────────
  if (episodio.estado_regimen === 'LATERALIDAD_PROTEGIDA') {
    const ladoChequeo = presion.ladoAtacado;

    const enMitadCorrecta =
      ladoChequeo === 'BEAR'
        ? ubicacion.mitad_canal === 'MITAD_INFERIOR' || ubicacion.mitad_canal === 'FUERA_PISO'
        : ladoChequeo === 'BULL'
          ? ubicacion.mitad_canal === 'MITAD_SUPERIOR' || ubicacion.mitad_canal === 'FUERA_TECHO'
          : false;

    // Marcar muro interno como ATACADO si precio entra en su zona
    if (presion.muroInternoObjetivo && presion.enZonaBorde && presion.muroInternoObjetivo.estado === 'INTACTO') {
      presion.muroInternoObjetivo.estado = 'ATACADO';
    }

    if (ladoChequeo && enMitadCorrecta) {
      const muroRoto = detectarRupturaMuroInterno(
        canal,
        ladoChequeo,
        px,
        m15Close,
        h1Close,
        input.macroStructure,
        input.timestampIso,
      );

      if (muroRoto) {
        episodio.estado_regimen = 'TRANSICION_EN_DISPUTA';
        episodio.lado_disputa = ladoChequeo;
        const fueraFrontera =
          (ladoChequeo === 'BEAR' && px < canal.piso_zona[0]) ||
          (ladoChequeo === 'BULL' && px > canal.techo_zona[1]);
        const subEstado: SubEstadoLateral = fueraFrontera
          ? 'ROMPIO_FRONTERA_SIN_CONSOLIDAR'
          : 'ATACANDO_FRONTERA_FINAL';
        episodio.sub_estado = subEstado;
        alertas.push('MURO_INTERNO_ROTO', `TRANSICION_EN_DISPUTA_${ladoChequeo}`);

        return {
          estadoRegimen: 'TRANSICION_EN_DISPUTA',
          subEstado,
          familiasHabilitadas: ['LATERAL', 'TREND'],
          transicionOcurrida: 'LATERALIDAD_PROTEGIDA -> TRANSICION_EN_DISPUTA',
          alertas,
          episodioCerrado: false,
          motivoCierre: null,
          detalleNarrativo: `Ruptura de muro interno ${muroRoto.level_ref} (${muroRoto.price}). Se habilitan ambas familias (LATERAL + TREND) en disputa mientras se vigila la frontera H1.`,
        };
      }

      // Caso borde sin muro interno en esa mitad: primer cierre M15 fuera de la frontera macro activa disputa
      const sideFilter = ladoChequeo === 'BEAR' ? 'SUPPORT' : 'RESISTANCE';
      const hayMuroInternoEnMitad = canal.muros_internos.some(m => m.side === sideFilter);
      const primerCierreFueraFrontera =
        !hayMuroInternoEnMitad &&
        ((ladoChequeo === 'BEAR' && m15Close !== null && m15Close < canal.piso_zona[0] && px < canal.piso_zona[0]) ||
          (ladoChequeo === 'BULL' && m15Close !== null && m15Close > canal.techo_zona[1] && px > canal.techo_zona[1]));

      if (primerCierreFueraFrontera) {
        episodio.estado_regimen = 'TRANSICION_EN_DISPUTA';
        episodio.lado_disputa = ladoChequeo;
        episodio.sub_estado = 'ROMPIO_FRONTERA_SIN_CONSOLIDAR';
        alertas.push('PRIMER_CIERRE_FUERA_FRONTERA', `TRANSICION_EN_DISPUTA_${ladoChequeo}`);

        return {
          estadoRegimen: 'TRANSICION_EN_DISPUTA',
          subEstado: 'ROMPIO_FRONTERA_SIN_CONSOLIDAR',
          familiasHabilitadas: ['LATERAL', 'TREND'],
          transicionOcurrida: 'LATERALIDAD_PROTEGIDA -> TRANSICION_EN_DISPUTA',
          alertas,
          episodioCerrado: false,
          motivoCierre: null,
          detalleNarrativo: `Sin muro interno intermedio: primer cierre M15 fuera de la frontera macro. Inicia TRANSICION_EN_DISPUTA a espera de confirmación H1 o continuidad.`,
        };
      }
    }

    // Permanece en LATERALIDAD_PROTEGIDA: determinar sub-estado diagnóstico
    let subEstado: SubEstadoLateral = 'EQUILIBRIO_CENTRAL';
    if (presion.enZonaBorde) {
      subEstado = 'PELEA_EN_BORDE';
      alertas.push('PELEA_EN_BORDE_H1');
    } else if (presion.alertaAtaque) {
      subEstado = 'ALERTA_ATAQUE_MURO';
      alertas.push('ALERTA_ATAQUE_MURO_H1');
    } else if (
      input.macroTrend?.macro_trend_direction &&
      input.macroTrend.macro_trend_direction !== 'LATERAL'
    ) {
      subEstado = 'RECORRIDO_INTERNO';
    }
    episodio.sub_estado = subEstado;

    return {
      estadoRegimen: 'LATERALIDAD_PROTEGIDA',
      subEstado,
      familiasHabilitadas: ['LATERAL'],
      transicionOcurrida: null,
      alertas,
      episodioCerrado: false,
      motivoCierre: null,
      detalleNarrativo: presion.alertaAtaque
        ? `${presion.motivo} Lateralidad aún protegida; familia tendencial sigue apagada hasta ruptura confirmada.`
        : `Precio en ${ubicacion.mitad_canal} (${ubicacion.pct_canal}% del canal). ${presion.motivo}`,
    };
  }

  // ── DESDE TRANSICION_EN_DISPUTA ─────────────────────────────────────────
  if (episodio.estado_regimen === 'TRANSICION_EN_DISPUTA') {
    const lado = episodio.lado_disputa ?? (ubicacion.mitad_canal === 'MITAD_SUPERIOR' || ubicacion.mitad_canal === 'FUERA_TECHO' ? 'BULL' : 'BEAR');
    const continuidad = tieneContinuidadDireccionalSalida(lado, input, config);

    // 1. Verificar salida confirmada hacia REGIMEN_TENDENCIAL (3 condiciones juntas)
    const cierreH1Fuera =
      lado === 'BEAR'
        ? h1Close !== null && h1Close < canal.piso_zona[0] && px < canal.piso_zona[0]
        : h1Close !== null && h1Close > canal.techo_zona[1] && px > canal.techo_zona[1];

    const cierresM15FueraConfirmados =
      episodio.lado_cierres_fuera === lado &&
      episodio.cierres_m15_fuera_consecutivos >= config.frontierConfirmM15ConsecutiveCloses &&
      (lado === 'BEAR' ? px < canal.piso_zona[0] : px > canal.techo_zona[1]);

    const h1Dir = input.macroTrend?.macro_trend_direction ?? 'LATERAL';
    const h1Alineado = (lado === 'BEAR' && h1Dir === 'BAJISTA') || (lado === 'BULL' && h1Dir === 'ALCISTA');

    if ((cierreH1Fuera || cierresM15FueraConfirmados) && h1Alineado && continuidad.ok) {
      episodio.estado_regimen = 'REGIMEN_TENDENCIAL';
      episodio.sub_estado = 'SALIDA_CONFIRMADA';
      const motivoCierre = lado === 'BEAR' ? 'SALIDA_BAJISTA_CONFIRMADA' : 'SALIDA_ALCISTA_CONFIRMADA';
      alertas.push(motivoCierre);

      return {
        estadoRegimen: 'REGIMEN_TENDENCIAL',
        subEstado: 'SALIDA_CONFIRMADA',
        familiasHabilitadas: ['TREND'],
        transicionOcurrida: 'TRANSICION_EN_DISPUTA -> REGIMEN_TENDENCIAL',
        alertas,
        episodioCerrado: true,
        motivoCierre,
        detalleNarrativo: `Salida ${lado === 'BEAR' ? 'bajista' : 'alcista'} confirmada fuera de frontera macro (${cierreH1Fuera ? 'cierre H1 fuera' : `${episodio.cierres_m15_fuera_consecutivos} cierres M15 fuera`}), H1=${h1Dir}. ${continuidad.resumen} Se deshabilita familia LATERAL y gobierna TREND.`,
      };
    }

    // 2. Verificar rechazo en frontera y vuelta al rango hacia LATERALIDAD_PROTEGIDA
    const muroRecuperado = detectarRecuperacionMuroInterno(canal, lado, px, m15Close, h1Close);
    const hayMuroRotoEnLado = canal.muros_internos.some(
      m => m.side === (lado === 'BEAR' ? 'SUPPORT' : 'RESISTANCE') && m.estado === 'ROTO',
    );
    const retornoSinMuroInterno =
      !hayMuroRotoEnLado &&
      !continuidad.ok &&
      ((lado === 'BEAR' && m15Close !== null && m15Close > canal.piso_zona[1] && px > canal.piso_zona[1]) ||
        (lado === 'BULL' && m15Close !== null && m15Close < canal.techo_zona[0] && px < canal.techo_zona[0]));

    if (muroRecuperado || retornoSinMuroInterno) {
      episodio.estado_regimen = 'LATERALIDAD_PROTEGIDA';
      episodio.sub_estado = 'RECHAZO_Y_RETORNO';
      episodio.lado_disputa = null;
      episodio.cierres_m15_fuera_consecutivos = 0;
      episodio.lado_cierres_fuera = null;
      alertas.push('RECHAZO_EN_FRONTERA');

      return {
        estadoRegimen: 'LATERALIDAD_PROTEGIDA',
        subEstado: 'RECHAZO_Y_RETORNO',
        familiasHabilitadas: ['LATERAL'],
        transicionOcurrida: 'TRANSICION_EN_DISPUTA -> LATERALIDAD_PROTEGIDA',
        alertas,
        episodioCerrado: false,
        motivoCierre: null,
        detalleNarrativo: muroRecuperado
          ? `Rechazo en frontera H1: el precio recuperó el muro interno ${muroRecuperado.level_ref} por dentro. Regresa a LATERALIDAD_PROTEGIDA.`
          : `Rechazo en frontera H1 sin continuidad direccional: el precio regresó dentro del canal. Vuelve a LATERALIDAD_PROTEGIDA.`,
      };
    }

    // Sigue en disputa
    const fueraFronteraAhora =
      (lado === 'BEAR' && px < canal.piso_zona[0]) ||
      (lado === 'BULL' && px > canal.techo_zona[1]);
    const subEstado: SubEstadoLateral = fueraFronteraAhora
      ? 'ROMPIO_FRONTERA_SIN_CONSOLIDAR'
      : 'ATACANDO_FRONTERA_FINAL';
    episodio.sub_estado = subEstado;
    alertas.push(fueraFronteraAhora ? 'FRONTERA_PERFORADA_SIN_CONFIRMAR' : 'DISPUTA_ACTIVA_EN_FRONTERA');

    return {
      estadoRegimen: 'TRANSICION_EN_DISPUTA',
      subEstado,
      familiasHabilitadas: ['LATERAL', 'TREND'],
      transicionOcurrida: null,
      alertas,
      episodioCerrado: false,
      motivoCierre: null,
      detalleNarrativo: fueraFronteraAhora
        ? `Precio momentáneamente fuera de frontera macro (${px}), pero aún falta consolidación completa (H1=${h1Dir}, M15 fuera=${episodio.cierres_m15_fuera_consecutivos}, ${continuidad.resumen}). Ambas familias activas.`
        : `Disputa activa en la frontera H1 (${px} frente a ${lado === 'BEAR' ? `${canal.piso_zona[0]}–${canal.piso_zona[1]}` : `${canal.techo_zona[0]}–${canal.techo_zona[1]}`}). Ambas familias (LATERAL + TREND) compiten en paralelo.`,
    };
  }

  // ── REGIMEN_TENDENCIAL (cuando no hay episodio lateral abierto) ─────────
  return {
    estadoRegimen: 'REGIMEN_TENDENCIAL',
    subEstado: 'SALIDA_CONFIRMADA',
    familiasHabilitadas: ['TREND'],
    transicionOcurrida: null,
    alertas,
    episodioCerrado: true,
    motivoCierre: null,
    detalleNarrativo: 'Mercado en régimen tendencial fuera de lateralidad H1.',
  };
}
