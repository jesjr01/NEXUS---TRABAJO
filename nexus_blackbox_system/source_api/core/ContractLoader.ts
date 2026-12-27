/**
 * ContractLoader.ts
 *
 * CARGADOR DE CONTRATOS DECLARADOS (JSON)
 *
 * [FIX 2026-10-14] DETECCIÓN DE FORMATO PLANO vs ANIDADO
 *   Motores y CAE usan `fields.root` + `fields.metadata` (anidado).
 *   Clústeres y orquestadores usan `fields` plano.
 *   normalizeComponent ahora detecta el formato y normaliza.
 */

import * as fs   from 'fs';
import * as path from 'path';
import {
  ContractRegistry,
  ComponentContract,
  ComponentKind,
  FieldContract,
  FieldSemantics,
} from './ContractTypes';

const CONTRACTS_DIR = path.join(
  process.cwd(),
  'nexus_blackbox_system',
  'source_api',
  'contracts_data'
);

const CONTRACT_FILES = {
  cae:            'cae.contracts.json',
  motors:         'motors.contracts.json',
  clusters:       'clusters.contracts.json',
  orchestrators:  'orchestrators.contracts.json',
} as const;

let _registry: ContractRegistry | null = null;
let _loaded: boolean = false;

function safeReadJSON(fileName: string): any | null {
  try {
    const fullPath = path.join(CONTRACTS_DIR, fileName);
    if (!fs.existsSync(fullPath)) {
      console.warn(`⚠️ [CONTRACT LOADER] Archivo no encontrado: ${fileName}`);
      return null;
    }
    const raw = fs.readFileSync(fullPath, 'utf-8');
    return JSON.parse(raw);
  } catch (e: any) {
    console.warn(`⚠️ [CONTRACT LOADER] Error leyendo ${fileName}: ${e?.message || e}`);
    return null;
  }
}

/**
 * [FIX 2026-10-14] Normaliza componentes con DOS formatos de `fields`:
 *   A) Anidado: fields.root + fields.metadata (usado por MOTORES y CAE)
 *   B) Plano:   fields = { campo: {...}, ... } (usado por CLÚSTERES y ORQUESTADORES)
 *
 * En el caso B, todos los campos van a `fieldsRoot` para uniformidad.
 */
function normalizeComponent(
  id: string,
  kind: ComponentKind,
  contract: any
): ComponentContract {

  let fieldsRoot:     Record<string, FieldContract> | undefined = contract?.fields?.root;
  let fieldsMetadata: Record<string, FieldContract> | undefined = contract?.fields?.metadata;
  let fieldsAdjusted: Record<string, FieldContract> | undefined = contract?.fields?.adjusted_params;

  // [FIX] Detectar formato plano (clústeres y orquestadores)
  const hasNestedFields = fieldsRoot || fieldsMetadata;
  const hasFlatFields = contract?.fields && typeof contract.fields === 'object';

  if (!hasNestedFields && hasFlatFields) {
    const flat: Record<string, FieldContract> = {};
    for (const [k, v] of Object.entries(contract.fields as Record<string, any>)) {
      if (k === 'adjusted_params') {
        fieldsAdjusted = v as any;
        continue;
      }
      flat[k] = v as FieldContract;
    }
    fieldsRoot = flat;
    console.log(`🔧 [CONTRACT LOADER] '${id}' (${kind}) → formato PLANO detectado. ${Object.keys(flat).length} campos normalizados.`);
  } else if (hasNestedFields) {
    const total = (fieldsRoot ? Object.keys(fieldsRoot).length : 0)
                + (fieldsMetadata ? Object.keys(fieldsMetadata).length : 0)
                + (fieldsAdjusted ? Object.keys(fieldsAdjusted).length : 0);
    console.log(`🔧 [CONTRACT LOADER] '${id}' (${kind}) → formato ANIDADO. ${total} campos cargados.`);
  }

  return {
    id,
    kind,
    sourceFile:           contract?.sourceFile || 'UNKNOWN',
    layer:                contract?.layer || 'UNKNOWN',
    version:              contract?.version,
    assemblage:           contract?.assemblage,
    timeframes:           contract?.timeframes,
    market:               contract?.market,
    fieldsRoot,
    fieldsMetadata,
    fieldsAdjustedParams: fieldsAdjusted,
    dependencies:         contract?.dependencies,
    repairs:              contract?.repairs,
    notes:                contract?.notes,
    raw:                  contract,
  };
}

function buildRegistry(): ContractRegistry {
  const motorsMap        = new Map<string, ComponentContract>();
  const clustersMap      = new Map<string, ComponentContract>();
  const orchestratorsMap = new Map<string, ComponentContract>();
  const caesMap          = new Map<string, ComponentContract>();

  // ── MOTORES ──
  const motorsData = safeReadJSON(CONTRACT_FILES.motors);
  if (motorsData?.motors && typeof motorsData.motors === 'object') {
    for (const [motorId, motorContract] of Object.entries(motorsData.motors)) {
      motorsMap.set(motorId, normalizeComponent(motorId, 'motor', motorContract));
    }
  }

  // ── CLÚSTERES ──
  const clustersData = safeReadJSON(CONTRACT_FILES.clusters);
  if (clustersData?.clusters && typeof clustersData.clusters === 'object') {
    for (const [clusterId, clusterContract] of Object.entries(clustersData.clusters)) {
      clustersMap.set(clusterId, normalizeComponent(clusterId, 'cluster', clusterContract));
    }
  }

  // ── ORQUESTADORES ──
  const orchsData = safeReadJSON(CONTRACT_FILES.orchestrators);
  if (orchsData?.orchestrators && typeof orchsData.orchestrators === 'object') {
    for (const [orchId, orchContract] of Object.entries(orchsData.orchestrators)) {
      orchestratorsMap.set(orchId, normalizeComponent(orchId, 'orchestrator', orchContract));
    }
  }

  // ── CAE ──
  const caeData = safeReadJSON(CONTRACT_FILES.cae);
  if (caeData?.cae && typeof caeData.cae === 'object') {
    for (const [caeId, caeContract] of Object.entries(caeData.cae)) {
      caesMap.set(caeId, normalizeComponent(caeId, 'cae', caeContract));
    }
  }

  const totalComponents =
    motorsMap.size + clustersMap.size + orchestratorsMap.size + caesMap.size;

  return {
    motors: motorsMap,
    clusters: clustersMap,
    orchestrators: orchestratorsMap,
    caes: caesMap,
    loadSummary: {
      loadedAt: new Date().toISOString(),
      motorsCount: motorsMap.size,
      clustersCount: clustersMap.size,
      orchestratorsCount: orchestratorsMap.size,
      caesCount: caesMap.size,
      totalComponents,
    },
  };
}

export class ContractLoader {

  public static initialize(): void {
    if (_loaded && _registry) return;

    console.log('📖 [CONTRACT LOADER] Cargando contratos declarados...');

    try {
      _registry = buildRegistry();
      _loaded = true;

      const s = _registry.loadSummary;
      console.log(
        `✅ [CONTRACT LOADER] Registro construido. ` +
        `Motores: ${s.motorsCount}, Clústeres: ${s.clustersCount}, ` +
        `Orquestadores: ${s.orchestratorsCount}, CAE: ${s.caesCount} — ` +
        `Total: ${s.totalComponents} componentes.`
      );
    } catch (e: any) {
      console.error('❌ [CONTRACT LOADER] Fallo al construir el registro:', e?.message || e);
      _registry = {
        motors: new Map(),
        clusters: new Map(),
        orchestrators: new Map(),
        caes: new Map(),
        loadSummary: {
          loadedAt: new Date().toISOString(),
          motorsCount: 0,
          clustersCount: 0,
          orchestratorsCount: 0,
          caesCount: 0,
          totalComponents: 0,
        },
      };
      _loaded = true;
    }
  }

  public static isLoaded(): boolean { return _loaded; }
  public static getRegistry(): ContractRegistry | null { return _registry; }
  public static getLoadSummary(): ContractRegistry['loadSummary'] | null {
    return _registry?.loadSummary ?? null;
  }

  public static getMotor(id: string): ComponentContract | null {
    return _registry?.motors.get(id) ?? null;
  }
  public static getCluster(id: string): ComponentContract | null {
    return _registry?.clusters.get(id) ?? null;
  }
  public static getOrchestrator(id: string): ComponentContract | null {
    return _registry?.orchestrators.get(id) ?? null;
  }
  public static getCAE(id: string): ComponentContract | null {
    return _registry?.caes.get(id) ?? null;
  }

  public static getComponent(id: string): ComponentContract | null {
    if (!_registry) return null;
    return (
      _registry.motors.get(id) ||
      _registry.clusters.get(id) ||
      _registry.orchestrators.get(id) ||
      _registry.caes.get(id) ||
      null
    );
  }

  public static getAllMotors(): ComponentContract[] {
    return _registry ? Array.from(_registry.motors.values()) : [];
  }
  public static getAllClusters(): ComponentContract[] {
    return _registry ? Array.from(_registry.clusters.values()) : [];
  }
  public static getAllOrchestrators(): ComponentContract[] {
    return _registry ? Array.from(_registry.orchestrators.values()) : [];
  }
  public static getAllCAEs(): ComponentContract[] {
    return _registry ? Array.from(_registry.caes.values()) : [];
  }

  public static getFieldSemantics(
    componentId: string,
    fieldName: string
  ): FieldSemantics | null {
    const component = this.getComponent(componentId);
    if (!component) return null;

    const field =
      component.fieldsRoot?.[fieldName] ||
      component.fieldsMetadata?.[fieldName] ||
      component.fieldsAdjustedParams?.[fieldName] ||
      null;

    if (!field) {
      return {
        exists: false,
        signed: false,
        positiveOnly: false,
        nullable: false,
        telemetryOnly: false,
        notConsumed: false,
        contract: null,
      };
    }

    return {
      exists:        true,
      signed:        field.signed === true,
      positiveOnly:  field.positiveOnly === true,
      nullable:      field.nullable === true,
      range:         field.range,
      enumValues:    field.enumValues,
      formula:       field.formula,
      semantic:      field.semantic,
      telemetryOnly: field.telemetryOnly === true,
      notConsumed:   field.notConsumed === true,
      contract:      field,
    };
  }

  public static isFieldSigned(componentId: string, fieldName: string): boolean {
    return this.getFieldSemantics(componentId, fieldName)?.signed ?? false;
  }

  public static isFieldPositiveOnly(componentId: string, fieldName: string): boolean {
    return this.getFieldSemantics(componentId, fieldName)?.positiveOnly ?? false;
  }

  public static hasField(componentId: string, fieldName: string): boolean {
    return this.getFieldSemantics(componentId, fieldName)?.exists ?? false;
  }

  public static reset(): void {
    _registry = null;
    _loaded = false;
  }
}