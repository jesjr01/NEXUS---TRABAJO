import {
  EURUSD_DEFAULT_PIP_SIZE,
  type CanalLateralCongelado,
  type MacroStructureInput,
  type MacroTrendInput,
  type MuroInternoEstado,
  type NarradorLateralConfig,
  type NivelEstructuraH1Input,
  type RangoEstructuraH1Input,
  type UbicacionPrecioCanal,
} from '../contratos/NarradorGlobalTypes';

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function resolveZoneBounds(
  targetPrice: number,
  levelRef: string | null,
  levels: NivelEstructuraH1Input[] | null | undefined,
  halfFallbackPrice: number,
): { zona: [number, number]; resolvedRef: string | null } {
  const list = Array.isArray(levels) ? levels : [];
  let matched: NivelEstructuraH1Input | null = null;

  if (levelRef) {
    matched = list.find(l => l && l.level_ref === levelRef) ?? null;
  }
  if (!matched && list.length > 0) {
    matched = list.reduce<NivelEstructuraH1Input | null>((best, item) => {
      if (!item || !isFiniteNum(item.price)) return best;
      if (!best) return item;
      return Math.abs(item.price - targetPrice) < Math.abs(best.price - targetPrice) ? item : best;
    }, null);
    if (matched && Math.abs(matched.price - targetPrice) > halfFallbackPrice * 4) {
      matched = null;
    }
  }

  if (matched && isFiniteNum(matched.zone_low) && isFiniteNum(matched.zone_high)) {
    const low = Math.min(matched.zone_low, matched.zone_high);
    const high = Math.max(matched.zone_low, matched.zone_high);
    return { zona: [low, high], resolvedRef: matched.level_ref ?? levelRef };
  }

  return {
    zona: [targetPrice - halfFallbackPrice, targetPrice + halfFallbackPrice],
    resolvedRef: levelRef,
  };
}

function extractInternalWalls(
  macroStructure: MacroStructureInput,
  pisoPrecio: number,
  techoPrecio: number,
  pisoZona: [number, number],
  techoZona: [number, number],
  techoRef: string | null,
  pisoRef: string | null,
): MuroInternoEstado[] {
  const out: MuroInternoEstado[] = [];
  const seenRefs = new Set<string>();

  const supports = Array.isArray(macroStructure.macro_support_levels)
    ? macroStructure.macro_support_levels
    : [];
  for (const s of supports) {
    if (!s || !isFiniteNum(s.price) || !isFiniteNum(s.zone_low) || !isFiniteNum(s.zone_high)) continue;
    if (pisoRef && s.level_ref === pisoRef) continue;
    const low = Math.min(s.zone_low, s.zone_high);
    const high = Math.max(s.zone_low, s.zone_high);
    // Muro interno de soporte: su centro está por encima del piso frontera (y fuera de él hacia el interior) y debajo del techo
    if (s.price > pisoPrecio && s.price < techoPrecio && high > pisoZona[1] && !seenRefs.has(s.level_ref)) {
      seenRefs.add(s.level_ref);
      out.push({
        level_ref: s.level_ref,
        side: 'SUPPORT',
        price: s.price,
        zona: [low, high],
        estado: 'INTACTO',
      });
    }
  }

  const resistances = Array.isArray(macroStructure.macro_resistance_levels)
    ? macroStructure.macro_resistance_levels
    : [];
  for (const r of resistances) {
    if (!r || !isFiniteNum(r.price) || !isFiniteNum(r.zone_low) || !isFiniteNum(r.zone_high)) continue;
    if (techoRef && r.level_ref === techoRef) continue;
    const low = Math.min(r.zone_low, r.zone_high);
    const high = Math.max(r.zone_low, r.zone_high);
    // Muro interno de resistencia: su centro está por debajo del techo frontera (y fuera de él hacia el interior) y encima del piso
    if (r.price < techoPrecio && r.price > pisoPrecio && low < techoZona[0] && !seenRefs.has(r.level_ref)) {
      seenRefs.add(r.level_ref);
      out.push({
        level_ref: r.level_ref,
        side: 'RESISTANCE',
        price: r.price,
        zona: [low, high],
        estado: 'INTACTO',
      });
    }
  }

  return out;
}

/**
 * Determina si debe abrirse un episodio de lateralidad H1 a partir de Estructura H1 y Trend H1.
 */
export function debeIniciarLateralidadH1(
  currentPrice: number,
  macroStructure: MacroStructureInput | null | undefined,
  macroTrend: MacroTrendInput | null | undefined,
  config: NarradorLateralConfig,
  pipSize: number = EURUSD_DEFAULT_PIP_SIZE,
): boolean {
  const ranges = Array.isArray(macroStructure?.macro_range_zones)
    ? macroStructure!.macro_range_zones
    : [];
  if (ranges.length === 0) return false;

  const r = ranges[0];
  if (!r || !isFiniteNum(r.upper_bound) || !isFiniteNum(r.lower_bound) || r.upper_bound <= r.lower_bound) {
    return false;
  }

  const widthPips = (r.upper_bound - r.lower_bound) / pipSize;
  if (widthPips < config.minChannelWidthPips) return false;

  const halfFallback = config.fallbackZoneHalfWidthPips * pipSize;
  const techo = resolveZoneBounds(r.upper_bound, r.upper_level_ref, macroStructure?.macro_resistance_levels, halfFallback);
  const piso = resolveZoneBounds(r.lower_bound, r.lower_level_ref, macroStructure?.macro_support_levels, halfFallback);

  const insideBounds = currentPrice >= piso.zona[0] && currentPrice <= techo.zona[1];
  if (macroTrend?.macro_trend_direction === 'LATERAL') {
    return true;
  }
  // Canal sostenido: Trend H1 pudo girar por pivotes internos, pero el precio sigue dentro de las fronteras H1.
  return insideBounds;
}

/**
 * Construye el canal H1 congelado inicial a partir de `macro_range_zones[0]` y niveles H1.
 */
export function construirCanalLateralH1(
  timestampIso: string,
  macroStructure: MacroStructureInput,
  config: NarradorLateralConfig,
  pipSize: number = EURUSD_DEFAULT_PIP_SIZE,
): CanalLateralCongelado | null {
  const ranges = Array.isArray(macroStructure.macro_range_zones) ? macroStructure.macro_range_zones : [];
  if (ranges.length === 0) return null;

  const r: RangoEstructuraH1Input = ranges[0];
  if (!isFiniteNum(r.upper_bound) || !isFiniteNum(r.lower_bound) || r.upper_bound <= r.lower_bound) {
    return null;
  }

  const widthPips = (r.upper_bound - r.lower_bound) / pipSize;
  if (widthPips < config.minChannelWidthPips) return null;

  const halfFallback = config.fallbackZoneHalfWidthPips * pipSize;
  const techo = resolveZoneBounds(r.upper_bound, r.upper_level_ref, macroStructure.macro_resistance_levels, halfFallback);
  const piso = resolveZoneBounds(r.lower_bound, r.lower_level_ref, macroStructure.macro_support_levels, halfFallback);

  const midpoint = (r.upper_bound + r.lower_bound) / 2;
  const murosInternos = extractInternalWalls(
    macroStructure,
    r.lower_bound,
    r.upper_bound,
    piso.zona,
    techo.zona,
    techo.resolvedRef,
    piso.resolvedRef,
  );

  return {
    range_ref: r.range_ref,
    techo_precio: r.upper_bound,
    techo_zona: techo.zona,
    techo_level_ref: techo.resolvedRef,
    midpoint,
    piso_precio: r.lower_bound,
    piso_zona: piso.zona,
    piso_level_ref: piso.resolvedRef,
    ancho_pips: Number(widthPips.toFixed(2)),
    creadoEnIso: timestampIso,
    actualizadoEnIso: timestampIso,
    muros_internos: murosInternos,
  };
}

/**
 * Actualiza un canal congelado preservando su estado y ampliando límites solo si un swing H1
 * válido ensancha un borde sin que el precio lo haya roto, o incorporando muros internos nuevos.
 */
export function sincronizarCanalCongelado(
  canalActual: CanalLateralCongelado,
  timestampIso: string,
  currentPrice: number,
  macroStructure: MacroStructureInput | null | undefined,
  config: NarradorLateralConfig,
  pipSize: number = EURUSD_DEFAULT_PIP_SIZE,
): CanalLateralCongelado {
  if (!macroStructure) return canalActual;

  const halfFallback = config.fallbackZoneHalfWidthPips * pipSize;
  let techoPrecio = canalActual.techo_precio;
  let techoZona = canalActual.techo_zona;
  let techoRef = canalActual.techo_level_ref;
  let pisoPrecio = canalActual.piso_precio;
  let pisoZona = canalActual.piso_zona;
  let pisoRef = canalActual.piso_level_ref;
  let changed = false;

  const ranges = Array.isArray(macroStructure.macro_range_zones) ? macroStructure.macro_range_zones : [];
  if (ranges.length > 0) {
    const r = ranges[0];
    if (isFiniteNum(r.upper_bound) && r.upper_bound > techoPrecio && currentPrice <= r.upper_bound) {
      const resolved = resolveZoneBounds(r.upper_bound, r.upper_level_ref, macroStructure.macro_resistance_levels, halfFallback);
      techoPrecio = r.upper_bound;
      techoZona = resolved.zona;
      techoRef = resolved.resolvedRef;
      changed = true;
    }
    if (isFiniteNum(r.lower_bound) && r.lower_bound < pisoPrecio && currentPrice >= r.lower_bound) {
      const resolved = resolveZoneBounds(r.lower_bound, r.lower_level_ref, macroStructure.macro_support_levels, halfFallback);
      pisoPrecio = r.lower_bound;
      pisoZona = resolved.zona;
      pisoRef = resolved.resolvedRef;
      changed = true;
    }
  }

  // Sincronizar muros internos sin perder estado de muros ya marcados como ROTO o RECUPERADO
  const freshWalls = extractInternalWalls(
    macroStructure,
    pisoPrecio,
    techoPrecio,
    pisoZona,
    techoZona,
    techoRef,
    pisoRef,
  );
  const byKey = new Map<string, MuroInternoEstado>();
  for (const prev of canalActual.muros_internos) {
    byKey.set(`${prev.side}:${prev.price.toFixed(5)}`, prev);
  }
  const mergedWalls: MuroInternoEstado[] = [...canalActual.muros_internos];
  for (const fw of freshWalls) {
    const key = `${fw.side}:${fw.price.toFixed(5)}`;
    if (!byKey.has(key)) {
      mergedWalls.push(fw);
      changed = true;
    }
  }

  if (!changed) return canalActual;

  const midpoint = (techoPrecio + pisoPrecio) / 2;
  const anchoPips = Number(((techoPrecio - pisoPrecio) / pipSize).toFixed(2));
  return {
    ...canalActual,
    techo_precio: techoPrecio,
    techo_zona: techoZona,
    techo_level_ref: techoRef,
    midpoint,
    piso_precio: pisoPrecio,
    piso_zona: pisoZona,
    piso_level_ref: pisoRef,
    ancho_pips: anchoPips,
    actualizadoEnIso: timestampIso,
    muros_internos: mergedWalls,
  };
}

/**
 * Calcula la ubicación exacta del precio dentro del canal lateral congelado.
 */
export function calcularUbicacionPrecioEnCanal(
  currentPrice: number,
  canal: CanalLateralCongelado,
  muroVigilado: MuroInternoEstado | null,
  pipSize: number = EURUSD_DEFAULT_PIP_SIZE,
): UbicacionPrecioCanal {
  let mitad: UbicacionPrecioCanal['mitad_canal'];
  if (currentPrice > canal.techo_zona[1]) {
    mitad = 'FUERA_TECHO';
  } else if (currentPrice < canal.piso_zona[0]) {
    mitad = 'FUERA_PISO';
  } else if (currentPrice >= canal.midpoint) {
    mitad = 'MITAD_SUPERIOR';
  } else {
    mitad = 'MITAD_INFERIOR';
  }

  const span = Math.max(pipSize, canal.techo_precio - canal.piso_precio);
  const pctCanal = Number((((currentPrice - canal.piso_precio) / span) * 100).toFixed(1));

  const distPisoZonaPips =
    currentPrice <= canal.piso_zona[1]
      ? 0
      : Number(((currentPrice - canal.piso_zona[1]) / pipSize).toFixed(2));

  const distTechoZonaPips =
    currentPrice >= canal.techo_zona[0]
      ? 0
      : Number(((canal.techo_zona[0] - currentPrice) / pipSize).toFixed(2));

  let distMuroInternoPips: number | null = null;
  if (muroVigilado) {
    if (currentPrice >= muroVigilado.zona[0] && currentPrice <= muroVigilado.zona[1]) {
      distMuroInternoPips = 0;
    } else if (muroVigilado.side === 'SUPPORT') {
      distMuroInternoPips =
        currentPrice > muroVigilado.zona[1]
          ? Number(((currentPrice - muroVigilado.zona[1]) / pipSize).toFixed(2))
          : 0;
    } else {
      distMuroInternoPips =
        currentPrice < muroVigilado.zona[0]
          ? Number(((muroVigilado.zona[0] - currentPrice) / pipSize).toFixed(2))
          : 0;
    }
  }

  return {
    precio_actual: currentPrice,
    mitad_canal: mitad,
    pct_canal: pctCanal,
    dist_piso_zona_pips: distPisoZonaPips,
    dist_techo_zona_pips: distTechoZonaPips,
    dist_muro_interno_pips: distMuroInternoPips,
  };
}
