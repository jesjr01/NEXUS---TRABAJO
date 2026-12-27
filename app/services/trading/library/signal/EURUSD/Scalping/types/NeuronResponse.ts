/**
 * NeuronResponse.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * Contrato universal de respuesta de las 15 neuronas de Capa 6.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

export type NeuronFamily =
  | 'DIRECTION'
  | 'KINETIC'
  | 'RISK'
  | 'STRUCTURE'
  | 'LIQUIDITY'
  | 'CYCLE'
  | 'TACTICAL'
  | 'C1';

export type NeuronInterpretation =
  | 'FAVORABLE'
  | 'NEUTRAL'
  | 'ADVERSE'
  | 'CONDITIONAL'
  | 'NOT_AVAILABLE';

export interface NeuronResponse {
  questionId: string;
  question: string;
  family: NeuronFamily;
  value: number | string | boolean | null;
  interpretation: NeuronInterpretation;
  confidence: number;
  implications: string[];
  sourceField: string;
  sourceContext: 'M5' | 'M15' | 'H1' | 'C1';
  isMandatory: boolean;
  nullReason?: string;
    metadata?: Record<string, any> | null;
}
