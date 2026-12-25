import fs from 'node:fs';
import path from 'node:path';
import type {
  EpisodioLateralActivo,
  EstadoPersistenteNarradorLateral,
  IndiceEpisodioItem,
  ModoGobiernoRegimen,
  RegimenGlobalEstado,
} from '../../services/trading/library/narradores_globales/contratos/NarradorGlobalTypes';

export interface NarradorLateralDashboardPayload {
  available: boolean;
  baseDir: string;
  modo: ModoGobiernoRegimen;
  estadoActual: {
    ultimo_timestamp_iso: string | null;
    ultimo_h1_trend: string | null;
    ultimo_estado_regimen: RegimenGlobalEstado;
    episodio_activo: EpisodioLateralActivo | null;
  } | null;
  indiceEpisodios: IndiceEpisodioItem[];
  episodioSeleccionado: EpisodioLateralActivo | null;
  fechasDisponibles: string[];
  fechaSeleccionada: string | null;
  resumenDiaMarkdown: string | null;
  resumenDiscrepancias: {
    totalHitos: number;
    totalCambiosH1: number;
    totalDisputas: number;
    totalDiscrepanciasObservador: number;
  };
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function readTextSafe(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function computeDiscrepancyStats(episodio: EpisodioLateralActivo | null) {
  if (!episodio) {
    return {
      totalHitos: 0,
      totalCambiosH1: 0,
      totalDisputas: 0,
      totalDiscrepanciasObservador: 0,
    };
  }
  const hitos = Array.isArray(episodio.hitos) ? episodio.hitos : [];
  let totalDisputas = 0;
  let totalDiscrepanciasObservador = 0;
  for (const h of hitos) {
    if (
      h.estado_regimen === 'TRANSICION_EN_DISPUTA' ||
      String(h.tipo).includes('TRANSICION_EN_DISPUTA')
    ) {
      totalDisputas += 1;
    }
    if (
      h.tipo === 'DISCREPANCIA_OBSERVADOR' ||
      (Array.isArray(h.alertas) && h.alertas.includes('DISCREPANCIA_TREND_EN_LATERALIDAD'))
    ) {
      totalDiscrepanciasObservador += 1;
    }
  }
  return {
    totalHitos: hitos.length,
    totalCambiosH1: Array.isArray(episodio.cambios_h1) ? episodio.cambios_h1.length : 0,
    totalDisputas,
    totalDiscrepanciasObservador,
  };
}

/**
 * Lector aislado de solo lectura para `<CAJA_NEGRA>/narradores_globales/lateralidad/`.
 * Nunca toca `libro_decisiones.json`, `aprobados_neuronas.json` ni estadísticas previas.
 */
export function loadNarradorLateralPayload(opts: {
  baseDir: string;
  selectedEpisodeId?: string | null;
  selectedDate?: string | null;
  modo?: ModoGobiernoRegimen;
}): NarradorLateralDashboardPayload {
  const { baseDir, selectedEpisodeId, selectedDate, modo = 'SOLO_OBSERVACION' } = opts;

  if (!baseDir || !fs.existsSync(baseDir)) {
    return {
      available: false,
      baseDir,
      modo,
      estadoActual: null,
      indiceEpisodios: [],
      episodioSeleccionado: null,
      fechasDisponibles: [],
      fechaSeleccionada: null,
      resumenDiaMarkdown: null,
      resumenDiscrepancias: computeDiscrepancyStats(null),
    };
  }

  const estado = readJsonSafe<EstadoPersistenteNarradorLateral>(path.join(baseDir, 'estado_activo.json'));
  const rawIndice = readJsonSafe<IndiceEpisodioItem[]>(path.join(baseDir, 'indice_episodios.json'));
  const indiceOrdenado = (Array.isArray(rawIndice) ? rawIndice : [])
    .slice()
    .sort((a, b) => String(b.iniciado_en_iso || '').localeCompare(String(a.iniciado_en_iso || '')));

  const diarioDir = path.join(baseDir, 'diario');
  let fechasDisponibles: string[] = [];
  if (fs.existsSync(diarioDir)) {
    try {
      fechasDisponibles = fs
        .readdirSync(diarioDir, { withFileTypes: true })
        .filter(e => e.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(e.name))
        .map(e => e.name)
        .sort((a, b) => b.localeCompare(a));
    } catch {
      fechasDisponibles = [];
    }
  }

  let episodioSeleccionado: EpisodioLateralActivo | null = null;
  if (selectedEpisodeId && selectedEpisodeId !== 'ACTIVE') {
    const match = indiceOrdenado.find(x => x.episodio_id === selectedEpisodeId);
    if (match?.archivo_episodio) {
      episodioSeleccionado = readJsonSafe<EpisodioLateralActivo>(path.join(baseDir, match.archivo_episodio));
    }
  }
  if (!episodioSeleccionado) {
    episodioSeleccionado = estado?.episodio_activo ?? null;
  }
  if (!episodioSeleccionado && indiceOrdenado.length > 0 && indiceOrdenado[0]?.archivo_episodio) {
    episodioSeleccionado = readJsonSafe<EpisodioLateralActivo>(
      path.join(baseDir, indiceOrdenado[0].archivo_episodio),
    );
  }

  const fechaSeleccionada =
    selectedDate && fechasDisponibles.includes(selectedDate)
      ? selectedDate
      : episodioSeleccionado?.date_key && fechasDisponibles.includes(episodioSeleccionado.date_key)
        ? episodioSeleccionado.date_key
        : fechasDisponibles[0] ?? null;

  const resumenDiaMarkdown = fechaSeleccionada
    ? readTextSafe(path.join(diarioDir, fechaSeleccionada, 'resumen_dia.md'))
    : null;

  const available = Boolean(estado || indiceOrdenado.length > 0 || fechasDisponibles.length > 0);

  return {
    available,
    baseDir,
    modo,
    estadoActual: estado
      ? {
          ultimo_timestamp_iso: estado.ultimo_timestamp_iso,
          ultimo_h1_trend: estado.ultimo_h1_trend,
          ultimo_estado_regimen: estado.ultimo_estado_regimen,
          episodio_activo: estado.episodio_activo,
        }
      : null,
    indiceEpisodios: indiceOrdenado,
    episodioSeleccionado,
    fechasDisponibles,
    fechaSeleccionada,
    resumenDiaMarkdown,
    resumenDiscrepancias: computeDiscrepancyStats(episodioSeleccionado),
  };
}
