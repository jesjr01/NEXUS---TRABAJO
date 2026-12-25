// ============================================================================
// NQCL-1 — AGENTE WFO SP500
// ============================================================================
import { WalkForwardEngine } from '../WalkForwardEngine';
import { ValidationCycleRunner, ValidationResult } from '../ValidationCycleRunner';

export class AgenteWFO_SP500 {
  static readonly MARKET = 'SP500';
  static readonly TIMEFRAME = 'M15';

  public static hasEnoughData(): boolean {
    return WalkForwardEngine.hasEnoughData(AgenteWFO_SP500.MARKET, 450);
  }

  public static async runCycle(): Promise<ValidationResult> {
    return ValidationCycleRunner.runForMarket(AgenteWFO_SP500.MARKET);
  }

  public static getDataSnapshot() {
    return WalkForwardEngine.collectSnapshot(AgenteWFO_SP500.MARKET, AgenteWFO_SP500.TIMEFRAME);
  }
}
