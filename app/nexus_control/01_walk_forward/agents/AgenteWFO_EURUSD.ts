// ============================================================================
// NQCL-1 — AGENTE WFO EURUSD
// ============================================================================
import { WalkForwardEngine } from '../WalkForwardEngine';
import { ValidationCycleRunner, ValidationResult } from '../ValidationCycleRunner';

export class AgenteWFO_EURUSD {
  static readonly MARKET = 'EURUSD';
  static readonly TIMEFRAME = 'M15';

  public static hasEnoughData(): boolean {
    return WalkForwardEngine.hasEnoughData(AgenteWFO_EURUSD.MARKET, 450);
  }

  public static async runCycle(): Promise<ValidationResult> {
    return ValidationCycleRunner.runForMarket(AgenteWFO_EURUSD.MARKET);
  }

  public static getDataSnapshot() {
    return WalkForwardEngine.collectSnapshot(AgenteWFO_EURUSD.MARKET, AgenteWFO_EURUSD.TIMEFRAME);
  }
}
