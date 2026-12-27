// ══════════════════════════════════════════════════════════════════════
// [REPARACIÓN 2026-10-15] — TIPOS FALTANTES DEL AUDITOR
// ══════════════════════════════════════════════════════════════════════
//
// MOTIVO:
//   30 archivos del subsistema audit_global importan AuditAnomaly,
//   AuditCheckResult y AuditCycleReport desde este módulo, pero los
//   tres tipos habían desaparecido del archivo. Los tipos VCP (VeritasChain
//   Protocol) sí estaban presentes, pero los tres tipos base del auditor
//   estaban ausentes.
//
// RECONSTRUCCIÓN:
//   Los tres tipos fueron reconstruidos a partir de cómo los usan:
//     - MetadataAuditor.ts        (estructura completa de AuditCycleReport)
//     - C1_CAEContracts.ts        (uso de AuditAnomaly)
//     - SchemaDriftDetector.ts    (uso de AuditAnomaly)
//     - AuditWorker.js            (persistencia del report)
//     - AuditLauncher.ts          (envío del report al worker)
//
// ORDEN:
//   1. AuditAnomaly         (unidad atómica de anomalía)
//   2. AuditCheckResult     (resultado de un check individual)
//   3. AuditCycleReport     (reporte completo del ciclo)
//   4. Tipos VCP            (ya existentes, intactos)
//
// ══════════════════════════════════════════════════════════════════════

// ============================================================================
// TIPO 1 — AuditAnomaly
// ----------------------------------------------------------------------------
// Unidad atómica de anomalía. Producida por los 13 detectores del auditor.
// Consumida por MetadataAuditor para clasificación operativa y diagnóstico.
// ============================================================================
export interface AuditAnomaly {
  // ── Identificación ──
  detector: string;               // 'C1_CAEContracts', 'SchemaDriftDetector', etc.
  category: number;               // 1-18 (categoría del catálogo del auditor)
  check_id: string;               // '2.1', '18.6', 'PASS', etc.
  layer: string;                  // 'C0', 'C1', 'C2C3', 'C4', 'C5', 'C6', 'C7'

  // ── Localización ──
  component: string;              // 'ContextAdaptationEngine', motor ID, cluster, orquestador
  field?: string;                 // Nombre del campo específico (opcional)

  // ── Clasificación ──
  severity: string;               // 'CRITICAL' | 'WARNING' | 'INFO'
  operationalSeverity?: string;   // 'CRITICAL_OPERATIONAL' | 'WARNING_REPAIR'
                                  //   | 'INFO_TRACKING' | 'TRACE_EVIDENCE'

  // ── Descripción ──
  message: string;                // Descripción corta del hallazgo
  expected?: any;                  // Valor esperado (string, número, etc.)
  actual?: any;                    // Valor real encontrado

  // ── Trazabilidad temporal ──
  timestamp: string;              // ISO 8601

  // ── Campos específicos de SynchronizationAndCausalDetector ──
  desync_type?: string;           // 'MOTORS_NOT_EVALUATED_AFTER_CAE', etc.
  layer_upstream?: string;        // Capa origen del desfase
  layer_downstream?: string;      // Capa destino del desfase
  culprit?: string;               // Componente culpable asignado
  diagnosis?: string;             // Diagnóstico pericial extendido

  // ── Campos libres para detectores especializados ──
  // Permite a los detectores incluir información adicional específica
  // sin romper el contrato base.
  [key: string]: any;
}

// ============================================================================
// TIPO 2 — AuditCheckResult
// ----------------------------------------------------------------------------
// Resultado de un check individual generado por buildChecksResults().
// Consumido por el AuditWorker para persistencia en JSON.
// ============================================================================
export interface AuditCheckResult {
  // ── Identificación ──
  check_id: string;               // 'PASS' si no hay anomalía, o el check_id de la anomalía
  component: string;              // Motor ID, 'CAE', cluster ID, orquestador ID
  field: string;                  // Nombre del campo verificado

  // ── Resultado ──
  result: string;                 // 'PASS' | 'CRITICAL' | 'WARNING' | 'INFO'
  operationalSeverity: string;    // 'TRACE_EVIDENCE' | 'CRITICAL_OPERATIONAL'
                                  //   | 'WARNING_REPAIR' | 'INFO_TRACKING'

  // ── Descripción ──
  message: string;                // Descripción del check
  expected: any;                  // Valor esperado
  actual: any;                    // Valor real
  semantic?: string;              // Semántica declarada del campo (del contrato)

  // ── Trazabilidad temporal ──
  timestamp: string;              // ISO 8601
}

// ============================================================================
// TIPO 3 — AuditCycleReport
// ----------------------------------------------------------------------------
// Reporte completo del ciclo de auditoría. Producido por MetadataAuditor.
// Despachado por AuditLauncher al AuditWorker para persistencia en _AUDIT/.
// ============================================================================
export interface AuditCycleReport {
  // ── Identificación del reporte ──
  audit_id: string;               // 'AUDIT-<timestamp>'
  cycle_id: string;               // ID del ciclo del pipeline
  snapshot_id: string;            // snapshotId heredado de Capa 0
  timestamp: string;              // ISO 8601

  // ── Contexto ──
  pair: string;                   // 'EURUSD', etc.
  style: string;                  // 'SCALPING', 'INTRADAY', etc.
  category: 'MOTORES' | 'DECISION' | 'RISK' | 'EXECUTION' | 'ABORT' | 'GLOBAL';

  // ── Métricas de performance ──
  execution_latency_ms: number;   // Latencia de la auditoría (no del pipeline)

  // ── Contadores de checks ──
  checks_performed: number;
  checks_passed: number;
  checks_failed: number;

  // ── Anomalías ──
  anomalies_count: number;
  anomalies: AuditAnomaly[];
  checks_results: AuditCheckResult[];

  // ── Estado global ──
  status: 'CLEAN' | 'WARNING' | 'ANOMALOUS';

  // ── Contexto de aborto (si aplica) ──
  abortReason?: string;
  abortLayer?: string;

  // ── Resumen operativo clasificado ──
  operationalSummary: {
    criticalOperational: number;
    warningRepair: number;
    infoTracking: number;
    traceEvidence: number;
  };

  // ── Dumps crudos por capa (FASE 3 — 2026-10-14) ──
  capa1RawOutput: any;
  capa4RawOutput: any;
  capa5RawOutput: any;
  capa6RawOutput: any;
  capa7RawOutput: any;

  // ── Debug de claves disponibles ──
  rawDebug: {
    capa4KeysCount: number;
    capa4Keys: string[];
    capa5KeysCount: number;
    capa5Keys: string[];
    hasSfe: boolean;
    hasDre: boolean;
    hasCapa4: boolean;
    hasCapa5: boolean;
  };

  // ── Resumen forense ──
  forensic_summary: {
    motors_evaluated_count: number;
    motors_evaluated: string[];
    motors_sample_metrics: Record<string, any>;
    cae_state?: {
      market_regime?: string;
      volatility_regime?: string;
      volatility_z?: number;
      [key: string]: any;
    };
    orchestrators_evaluated_count: number;
    orchestrators_evaluated: string[];
    decision_summary?: {
      action?: string;
      confidence?: number;
      style?: string;
      [key: string]: any;
    };
    execution_payload?: any;
  };
}

// ══════════════════════════════════════════════════════════════════════
// [VCP — 2026-10-14] VeritasChain Protocol — Envelope v1.0 (Tier Silver)
// ══════════════════════════════════════════════════════════════════════
export type VcpEventType = 'SIG' | 'ACK' | 'EXE' | 'REJ' | 'ANCHOR';

export interface VcpHeader {
  EventID: string;          // UUIDv7 — ordenable temporalmente
  TimestampISO: string;     // ISO 8601 con nanosegundos
  TimestampInt: string;     // ns desde epoch (string, no number — evita IEEE-754)
  EventType: VcpEventType;
  ActorID: string;          // ej. 'nexus-trading-eurusd'
  ChainID: string;          // ej. 'chain-nexus-eurusd'
  SequenceNum: number;      // monotónico por ChainID
}

export interface VcpEnvelope {
  // Header VCP
  Header: VcpHeader;

  // Encadenamiento criptográfico
  PrevEventHash: string | null;   // null si es génesis
  CurrentHash: string;            // SHA-256(Header + Payload + PrevEventHash)

  // Firma digital
  Signature: string;              // Ed25519 base64
  IssuerKeyId: string;            // fingerprint de la clave pública

  // Payload (el AuditCycleReport original)
  Payload: AuditCycleReport;

  // Metadatos VCP
  VcpVersion: '1.0.0';
  VcpTier: 'SILVER' | 'GOLD' | 'PLATINUM';
}

// Estado persistente de la cadena por ChainID
export interface VcpChainState {
  ChainID: string;
  LastSequenceNum: number;
  LastEventHash: string;
  LastTimestamp: string;
  TotalEvents: number;
}

// Commitment de Merkle para anclaje
export interface VcpMerkleAnchor {
  AnchorID: string;               // UUIDv7
  ChainID: string;
  MerkleRoot: string;             // SHA-256 root
  EventRangeFrom: number;         // SequenceNum inicial
  EventRangeTo: number;           // SequenceNum final
  EventCount: number;
  AnchoredAt: string;             // ISO 8601
  ExternalProof?: {               // Opcional — si hay anclaje externo
    type: 'RFC3161_TSA' | 'BLOCKCHAIN' | 'NONE';
    payload?: string;
  };
}