// ============================================================================
// NQCL-1 — AGENTE WFO XAUUSD
// ============================================================================
// Agente dedicado al mercado XAUUSD (ORO).
// Recolecta datos de candles y trades cerrados para el ciclo WFO.
// ACTIVACIÓN: Fase 3
// ============================================================================

import { WalkForwardEngine, WFOCycleResult } from '../WalkForwardEngine';
import { ValidationCycleRunner, ValidationResult } from '../ValidationCycleRunner';

export class AgenteWFO_XAUUSD {
  static readonly MARKET = 'XAUUSD';
  static readonly TIMEFRAME = 'M15';  // TF principal de operación XAUUSD

  public static hasEnoughData(): boolean {
    return WalkForwardEngine.hasEnoughData(AgenteWFO_XAUUSD.MARKET, 450);
  }

  public static async runCycle(): Promise<ValidationResult> {
    return ValidationCycleRunner.runForMarket(AgenteWFO_XAUUSD.MARKET);
  }

  public static getDataSnapshot() {
    return WalkForwardEngine.collectSnapshot(AgenteWFO_XAUUSD.MARKET, AgenteWFO_XAUUSD.TIMEFRAME);
  }
}
