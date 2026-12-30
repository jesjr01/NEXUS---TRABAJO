import fs from 'node:fs';
import path from 'node:path';
import {
  type EpisodioLateralActivo,
  type EstadoPersistenteNarradorLateral,
  type IndiceEpisodioItem,
  type NarradorGlobalLateralOutput,
} from '../contratos/NarradorGlobalTypes';

export function resolveNarradoresGlobalesLateralBaseDir(customBaseDir?: string): string {
  if (customBaseDir && customBaseDir.trim().length > 0) {
    return customBaseDir;
  }
  const appDataDir =
    process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data'))
      ? path.join(process.env.APPDATA, 'ai-studio-applet', 'nexus_data')
      : null;
  const nexusBase = process.env.NEXUS_DATA_PATH || appDataDir || path.join(process.cwd(), 'nexus_data');
  return path.join(nexusBase, 'CAJA_NEGRA', 'narradores_globales', 'lateralidad');
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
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

function writeJsonSafe(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function extractDateKey(timestampIso: string): string {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(timestampIso);
  if (m) return m[0];
  const parsed = new Date(timestampIso);
  if (Number.isFinite(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function formatMdBlock(
  output: NarradorGlobalLateralOutput,
  comparativaObservador?: string | null,
): string {
  const lines: string[] = [];
  const ep = output.episodio_id ?? 'SIN_EPISODIO';
  lines.push(`### [${output.timestamp_iso}] ${ep} | ${output.estado_regimen} (${output.sub_estado})`);
  lines.push(`- **Familias habilitadas:** ${output.familias_habilitadas.join(' + ')}`);
  if (output.canal_h1 && output.ubicacion_precio) {
    const c = output.canal_h1;
    const u = output.ubicacion_precio;
    lines.push(
      `- **Canal H1:** Piso=${c.piso_precio} [${c.piso_zona[0].toFixed(5)}–${c.piso_zona[1].toFixed(5)}] | Mid=${c.midpoint.toFixed(5)} | Techo=${c.techo_precio} [${c.techo_zona[0].toFixed(5)}–${c.techo_zona[1].toFixed(5)}] (${c.ancho_pips}p)`,
    );
    lines.push(
      `- **Ubicación:** px=${u.precio_actual} | ${u.mitad_canal} (${u.pct_canal}%) | Dist piso=${u.dist_piso_zona_pips}p | Dist techo=${u.dist_techo_zona_pips}p${u.dist_muro_interno_pips !== null ? ` | Dist muro interno=${u.dist_muro_interno_pips}p` : ''}`,
    );
    if (c.muro_interno_vigilado) {
      lines.push(
        `- **Muro interno vigilado:** ${c.muro_interno_vigilado.level_ref} (${c.muro_interno_vigilado.price}) -> ${c.muro_interno_vigilado.estado}`,
      );
    }
  }
  const p = output.lectura_pilares;
  lines.push(
    `- **Pilares:** H1=${p.h1_trend} | M15=${p.m15_trend} | M5=${p.m5_trend} | DIR_M15=${p.dir_m15} | DIR_M5=${p.dir_m5} | MICRO=${p.micro_dir}`,
  );
  if (p.cambio_h1_detectado) {
    lines.push(`- **Cambio H1:** ${p.cambio_h1_detectado}`);
  }
  if (output.alertas.length > 0) {
    lines.push(`- **Alertas:** ${output.alertas.join(', ')}`);
  }
  if (output.decisiones_neuronas_activas.length > 0) {
    const decs = output.decisiones_neuronas_activas
      .map(d => `${d.neuron_id}[${d.familia}]=${d.status}${d.direction ? `(${d.direction})` : ''}`)
      .join(' | ');
    lines.push(`- **Neuronas activas (auxiliar):** ${decs}`);
  }
  lines.push(`- **Diagnóstico:** ${output.narrativa_humana}`);
  if (comparativaObservador) {
    lines.push(`- **Comparativa Sistema vs Observador:** ${comparativaObservador}`);
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Escritor dedicado para la carpeta propia de Caja Negra:
 * `<NEXUS_DATA_PATH>/CAJA_NEGRA/narradores_globales/lateralidad/`
 */
export class CajaNegraNarradorLateral {
  public readonly baseDir: string;
  private readonly estadoPath: string;
  private readonly indicePath: string;

  constructor(customBaseDir?: string) {
    this.baseDir = resolveNarradoresGlobalesLateralBaseDir(customBaseDir);
    this.estadoPath = path.join(this.baseDir, 'estado_activo.json');
    this.indicePath = path.join(this.baseDir, 'indice_episodios.json');
    ensureDir(this.baseDir);
  }

  public cargarEstado(): EstadoPersistenteNarradorLateral | null {
    return readJsonSafe<EstadoPersistenteNarradorLateral>(this.estadoPath);
  }

  public cargarIndice(): IndiceEpisodioItem[] {
    const loaded = readJsonSafe<IndiceEpisodioItem[]>(this.indicePath);
    return Array.isArray(loaded) ? loaded : [];
  }

  private upsertIndice(episodio: EpisodioLateralActivo, archivoRelativo: string): void {
    const indice = this.cargarIndice();
    const item: IndiceEpisodioItem = {
      episodio_id: episodio.episodio_id,
      symbol: episodio.symbol,
      date_key: episodio.date_key,
      iniciado_en_iso: episodio.iniciado_en_iso,
      cerrado_en_iso: episodio.cerrado_en_iso ?? null,
      estado_final: episodio.estado_regimen,
      motivo_cierre: episodio.motivo_cierre ?? null,
      piso_precio: episodio.canal.piso_precio,
      techo_precio: episodio.canal.techo_precio,
      ancho_pips: episodio.canal.ancho_pips,
      total_cambios_h1: episodio.cambios_h1.length,
      total_hitos: episodio.hitos.length,
      archivo_episodio: archivoRelativo,
    };

    const idx = indice.findIndex(x => x.episodio_id === episodio.episodio_id);
    if (idx >= 0) {
      indice[idx] = item;
    } else {
      indice.push(item);
    }
    writeJsonSafe(this.indicePath, indice);
  }

  public registrarCiclo(params: {
    estado: EstadoPersistenteNarradorLateral;
    output: NarradorGlobalLateralOutput;
    episodioCerradoReciente: EpisodioLateralActivo | null;
    episodioCerradoPostReinicio?: EpisodioLateralActivo | null;
    esHitoSignificativo: boolean;
    forzarBitacora?: boolean;
    comparativaObservador?: string | null;
  }): void {
    const {
      estado,
      output,
      episodioCerradoReciente,
      episodioCerradoPostReinicio,
      esHitoSignificativo,
      forzarBitacora,
      comparativaObservador,
    } = params;

    writeJsonSafe(this.estadoPath, estado);

    const episodiosGuardar: EpisodioLateralActivo[] = [];
    for (const ep of [episodioCerradoPostReinicio, episodioCerradoReciente, estado.episodio_activo]) {
      if (ep && !episodiosGuardar.some(x => x.episodio_id === ep.episodio_id)) {
        episodiosGuardar.push(ep);
      }
    }

    for (const ep of episodiosGuardar) {
      const rel = path.join(
        'diario',
        ep.date_key,
        'episodios',
        `${ep.episodio_id}.json`,
      );
      const absEpPath = path.join(this.baseDir, rel);
      writeJsonSafe(absEpPath, ep);
      this.upsertIndice(ep, rel.replace(/\\/g, '/'));
    }

    if (esHitoSignificativo || forzarBitacora) {
      const dateKey = extractDateKey(output.timestamp_iso);
      const mdPath = path.join(this.baseDir, 'diario', dateKey, 'resumen_dia.md');
      ensureDir(path.dirname(mdPath));
      if (!fs.existsSync(mdPath)) {
        fs.writeFileSync(
          mdPath,
          `# Narrador Global Lateral — Bitácora ${dateKey}\n\n`,
          'utf8',
        );
      }
      fs.appendFileSync(mdPath, `${formatMdBlock(output, comparativaObservador)}\n`, 'utf8');
    }
  }
}
