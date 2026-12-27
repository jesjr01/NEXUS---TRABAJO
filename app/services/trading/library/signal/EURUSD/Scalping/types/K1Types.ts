/**
 * K1Types.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * Tipos de entrada/salida de K1 (Masa Encefálica).
 * Separados de K1_MasaEncefalica.ts para evitar dependencia circular con
 * PipelineTrail.ts.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

export type TPAmbition = 'CORTA' | 'MEDIA' | 'LARGA';

export type K1Action = 'BUY' | 'SELL' | 'HOLD';

export type K1RejectCode =
  | 'NO_SOVEREIGN_DIRECTION'
  | 'ESSENTIAL_DATA_MISSING'
  | 'CONVICTION_TOO_LOW'
  | 'FRICTION_EXCEEDS_THRUST'
  | 'TOXIC_MARKET_CONFIRMED'
  | 'CATASTROPHIC_RISK'
  | 'HIGH_DISAGREEMENT'
  | 'UNTRADEABLE_QUIET'
  | 'UNTRADEABLE_TOXIC'
  | 'CLEAR_HAZARD_REVERSAL';

export interface K1BlockResolution {
  blockName: 'DIRECTION' | 'STRENGTH' | 'RISK' | 'CONTEXT' | 'SPACE';
  status: 'RESOLVED' | 'PARTIAL' | 'NOT_AVAILABLE';
  verdict: string;
  confidence: number;
  contributingNeurons: string[];
  missingNeurons: string[];
  notes: string[];
}

export interface K1Trail {
  decisionId: string;
  timestamp: number;

  neuronsEvaluated: number;
  neuronsFavorable: number;
  neuronsNeutral: number;
  neuronsAdverse: number;
  neuronsConditional: number;
  neuronsNotAvailable: number;

  blocks: {
    direction: K1BlockResolution;
    strength: K1BlockResolution;
    risk: K1BlockResolution;
    context: K1BlockResolution;
    space: K1BlockResolution;
  };

  narrative: string;
  supportingFactors: string[];
  opposingFactors: string[];
  contradictions: string[];

  rawConviction: number;
  regimePenalty: number;
  disagreementPenalty: number;
  finalConviction: number;

  rejectCode?: K1RejectCode;
  whatWouldHaveBeenNeeded?: string;
  watchCondition?: string;

  // [CAJA NEGRA INTEGRACIÓN FORENSE]
  tesis?: TesisResult;
  conveniencia?: ConvenienciaResult;
}

export interface K1Decision_BUY {
  action: 'BUY';
  conviction: number;
  tpAmbition: TPAmbition;
  trail: K1Trail;
}

export interface K1Decision_SELL {
  action: 'SELL';
  conviction: number;
  tpAmbition: TPAmbition;
  trail: K1Trail;
}

export interface K1Decision_HOLD {
  action: 'HOLD';
  rejectCode: K1RejectCode;
  tpAmbition: null;
  trail: K1Trail;
}

export type K1Output = K1Decision_BUY | K1Decision_SELL | K1Decision_HOLD;

// ═══════════════════════════════════════════════════════════════════════════════
// CONTRATOS PARA LA TESIS DIRECCIONAL (FASE 1)
// ═══════════════════════════════════════════════════════════════════════════════

export interface PillarResult {
  direction: number; // +1 (Alcista), -1 (Bajista), 0 (Neutro)
  quality: number;   // 0.0 a 1.0 (Confiabilidad del pilar)
  notes: string[];   // Diagnóstico para Caja Negra
}

export interface TesisResult {
  status: 'TESIS_VALIDA' | 'TESIS_NULA';
  direction: 'BUY' | 'SELL' | 'NEUTRAL';
  fuerzaTesis: number; // 0.00 a 1.00
  vectorNeto: number;  // -1.00 a +1.00
  pilares: {
    estructura: PillarResult;
    cinetica: PillarResult;
    flujo: PillarResult;
    contexto: PillarResult;
  };
  rejectReason?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTRATOS PARA EL JUICIO DE CONVENIENCIA (FASE 2)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Información de régimen extraída de C1 vía N-C1-01.
 * Permite a evaluarConveniencia adaptar umbrales dinámicamente.
 */
export interface RegimeInfo {
  regime: 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'TRANSITION' | 'UNKNOWN';
  confidence: number;   // 0.0 a 1.0 — confianza de C1 en el régimen detectado
  volatilityZ: number;  // Z-score robusto (MAD) de la volatilidad
}

/**
 * Resultado del Juicio de Conveniencia (Fase 2).
 * Determina si la física del mercado permite dar clic o no.
 */
export interface ConvenienciaResult {
  empuje: number;                // Fuerza motriz real (Kinetic Drive)
  friccion: number;              // Resistencia total del entorno
  indiceViabilidad: number;      // empuje / fricción
  tpAmbition: TPAmbition | null; // CORTA, LARGA, o null si HOLD
  holdReason?: string;           // Por qué se frenó (si aplica)
  components: {
    masa: number;                // De N-KIN-01 (masa volumétrica normalizada)
    gatillo: number;             // De N-KIN-02 (calidad quirúrgica de entrada)
    flujo: number;               // De N-LIQ-01 (presión institucional)
    friccionMuro: number;        // De N-GEO-01 / N-GEO-02 (inversa de distancia × dureza)
    fatiga: number;              // De N-CYC-02 (agotamiento del movimiento)
    absorcion: number;           // De N-RISK-01 (trampas de liquidez pasiva)
    riesgoHTF: number;           // De N-HTF-01 (resistencia macro)
  };
  regimeApplied: RegimeInfo;     // Régimen usado para los umbrales dinámicos
}
