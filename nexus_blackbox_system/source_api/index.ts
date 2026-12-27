/**
 * index.ts — SOURCE CODE API
 *
 * PUNTO DE ENTRADA Y SINGLETON GLOBAL
 * Expone la Source Code API como singleton usando el mismo patrón
 * que AuditLauncher.ts (global.__nexus_*).
 *
 * CICLO DE VIDA:
 *   1. Al arrancar el servidor: SourceCodeAPI.initialize()
 *   2. Durante ciclos de trading: consultas O(1) desde cache
 *
 * [FASE 1 — 2026-10-13] Creación inicial. Sistema aislado (solo motores C2/C3).
 *
 * [FASE 2 — 2026-10-13] EXTENSIÓN — Cobertura C1, C4, C5
 *
 * [FASE 3 — 2026-10-13] INTEGRACIÓN HÍBRIDA — Contratos declarados + AST
 */

import { FileIndexer }          from './core/FileIndexer';
import { StructureExtractor }   from './core/StructureExtractor';
import { StructureCache }       from './cache/StructureCache';
import { ContractLoader }       from './core/ContractLoader';
import { MotorQueries }         from './queries/MotorQueries';
import { PathQueries }          from './queries/PathQueries';
import { StructureQueries }     from './queries/StructureQueries';
import { CAEQueries }           from './queries/CAEQueries';
import { ClusterQueries }       from './queries/ClusterQueries';
import { OrchestratorQueries }  from './queries/OrchestratorQueries';

// ── TIPOS AST (de SourceCodeTypes) ──────────────────────────────────────────
import {
  FileEntry,
  FileStructure,
  MotorStructure,
  FieldDefinition,
  InterfaceDefinition,
  CAEStructure,
  ClusterStructure,
  OrchestratorStructure,
} from './core/SourceCodeTypes';

// ── TIPOS DE CONTRATOS (de ContractTypes) ───────────────────────────────────
import {
  FieldSemantics,
  ComponentContract,
  ContractRegistry,
} from './core/ContractTypes';

class SourceCodeAPIClass {
  private initialized = false;

  /**
   * Inicializa el sistema completo.
   * Llama UNA SOLA VEZ al arrancar el servidor.
   */
  public initialize(): void {
    const g = global as any;
    if (g.__nexus_source_api_ready === true) {
      this.initialized = true;
      return;
    }

    console.log('📚 [SOURCE API] Inicializando sistema de análisis de código fuente...');

    // ── FASE 1: Escanear filesystem ─────────────────────────────────────────
    FileIndexer.initialize();

    // ── FASE 2: Cargar contratos declarados (JSON) ──────────────────────────
    ContractLoader.initialize();

    // ── FASE 3: Construir mapas AST ─────────────────────────────────────────
    MotorQueries.buildMotorMap();
    CAEQueries.buildCAEMap();
    ClusterQueries.buildClusterMap();
    OrchestratorQueries.buildOrchestratorMap();

    g.__nexus_source_api_ready = true;
    this.initialized = true;

    // ── RESUMEN ─────────────────────────────────────────────────────────────
    const contractSummary = ContractLoader.getLoadSummary();
    console.log(
      `✅ [SOURCE API] Sistema listo. ` +
      `Archivos: ${FileIndexer.count()}, ` +
      `CAE: ${CAEQueries.caeCount()}, ` +
      `Motores: ${MotorQueries.motorCount()}, ` +
      `Clústeres: ${ClusterQueries.clusterCount()}, ` +
      `Orquestadores: ${OrchestratorQueries.orchestratorCount()}, ` +
      `Cache AST: ${StructureCache.size()} entradas.`
    );
    if (contractSummary) {
      console.log(
        `📖 [SOURCE API] Contratos declarados: ` +
        `Motores: ${contractSummary.motorsCount}, ` +
        `Clústeres: ${contractSummary.clustersCount}, ` +
        `Orquestadores: ${contractSummary.orchestratorsCount}, ` +
        `CAE: ${contractSummary.caesCount} — ` +
        `Total: ${contractSummary.totalComponents} componentes.`
      );
    }
  }

  public isInitialized(): boolean {
    const g = global as any;
    return g.__nexus_source_api_ready === true || this.initialized;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── CONTRACT QUERIES (FASE 3 — Semántica Declarada) ────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getFieldSemantics(componentId: string, fieldName: string): FieldSemantics | null {
    return ContractLoader.getFieldSemantics(componentId, fieldName);
  }

  public isFieldSigned(componentId: string, fieldName: string): boolean {
    return ContractLoader.isFieldSigned(componentId, fieldName);
  }

  public isFieldPositiveOnly(componentId: string, fieldName: string): boolean {
    return ContractLoader.isFieldPositiveOnly(componentId, fieldName);
  }

  public hasFieldInContract(componentId: string, fieldName: string): boolean {
    return ContractLoader.hasField(componentId, fieldName);
  }

  public getComponentContract(componentId: string): ComponentContract | null {
    return ContractLoader.getComponent(componentId);
  }

  public getContractRegistry(): ContractRegistry | null {
    return ContractLoader.getRegistry();
  }

  public getContractLoadSummary(): ContractRegistry['loadSummary'] | null {
    return ContractLoader.getLoadSummary();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── MOTOR QUERIES (C2 / C3) — AST ─────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getMotorById(motorId: string): MotorStructure | null {
    return MotorQueries.getMotorById(motorId);
  }

  public getAllMotors(): MotorStructure[] {
    return MotorQueries.getAllMotors();
  }

  public getFieldInfo(motorId: string, fieldName: string): FieldDefinition | null {
    return MotorQueries.getFieldInfo(motorId, fieldName);
  }

  public hasField(motorId: string, fieldName: string): boolean {
    return MotorQueries.hasField(motorId, fieldName);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── CAE QUERIES (C1) — AST ────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getCAEByName(caeName: string): CAEStructure | null {
    return CAEQueries.getCAEByName(caeName);
  }

  public getMainCAE(): CAEStructure | null {
    return CAEQueries.getMainCAE();
  }

  public getAllCAEs(): CAEStructure[] {
    return CAEQueries.getAllCAEs();
  }

  public getCAEFieldInfo(caeName: string, fieldName: string): FieldDefinition | null {
    return CAEQueries.getFieldInfo(caeName, fieldName);
  }

  public caeHasField(caeName: string, fieldName: string): boolean {
    return CAEQueries.hasField(caeName, fieldName);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── CLUSTER QUERIES (C4) — AST ────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getClusterByName(clusterName: string): ClusterStructure | null {
    return ClusterQueries.getClusterByName(clusterName);
  }

  public getAllClusters(): ClusterStructure[] {
    return ClusterQueries.getAllClusters();
  }

  public getClusterFieldInfo(clusterName: string, fieldName: string): FieldDefinition | null {
    return ClusterQueries.getFieldInfo(clusterName, fieldName);
  }

  public clusterHasField(clusterName: string, fieldName: string): boolean {
    return ClusterQueries.hasField(clusterName, fieldName);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── ORCHESTRATOR QUERIES (C5) — AST ───────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getOrchestratorByName(orchestratorName: string): OrchestratorStructure | null {
    return OrchestratorQueries.getOrchestratorByName(orchestratorName);
  }

  public getAllOrchestrators(): OrchestratorStructure[] {
    return OrchestratorQueries.getAllOrchestrators();
  }

  public getOrchestratorFieldInfo(orchestratorName: string, fieldName: string): FieldDefinition | null {
    return OrchestratorQueries.getFieldInfo(orchestratorName, fieldName);
  }

  public orchestratorHasField(orchestratorName: string, fieldName: string): boolean {
    return OrchestratorQueries.hasField(orchestratorName, fieldName);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── PATH QUERIES ──────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public findByPattern(pattern: string): FileEntry[] {
    return PathQueries.findByPattern(pattern);
  }

  public grep(absolutePath: string, pattern: RegExp): Array<{ line: number; text: string }> {
    return PathQueries.grep(absolutePath, pattern);
  }

  public grepAll(pattern: RegExp): Array<{ file: string; line: number; text: string }> {
    return PathQueries.grepAll(pattern);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ── STRUCTURE QUERIES ─────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  public getStructure(absolutePath: string): FileStructure | null {
    return StructureQueries.getStructure(absolutePath);
  }

  public getFieldDefinition(absolutePath: string, fieldName: string): FieldDefinition | null {
    return StructureQueries.getFieldDefinition(absolutePath, fieldName);
  }

  public findImporters(targetFileName: string): FileEntry[] {
    return StructureQueries.findImporters(targetFileName);
  }

  public getInterface(absolutePath: string, interfaceName: string): InterfaceDefinition | null {
    return StructureQueries.getInterface(absolutePath, interfaceName);
  }
}

// ── SINGLETON GLOBAL (mismo patrón que AuditLauncher.ts) ─────────────────────
const _g = global as any;
if (!_g.__nexus_source_api) {
  _g.__nexus_source_api = new SourceCodeAPIClass();
}
export const SourceCodeAPI = _g.__nexus_source_api as SourceCodeAPIClass;