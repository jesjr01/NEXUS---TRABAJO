// ============================================================================
// NQCL-1 — AGENTE WFO GBPUSD
// ============================================================================
import { WalkForwardEngine } from '../WalkForwardEngine';
import { ValidationCycleRunner, ValidationResult } from '../ValidationCycleRunner';

export class AgenteWFO_GBPUSD {
  static readonly MARKET = 'GBPUSD';
  static readonly TIMEFRAME = 'M15';

  public static hasEnoughData(): boolean {
    return WalkForwardEngine.hasEnoughData(AgenteWFO_GBPUSD.MARKET, 450);
  }

  public static async runCycle(): Promise<ValidationResult> {
    return ValidationCycleRunner.runForMarket(AgenteWFO_GBPUSD.MARKET);
  }

  public static getDataSnapshot() {
    return WalkForwardEngine.collectSnapshot(AgenteWFO_GBPUSD.MARKET, AgenteWFO_GBPUSD.TIMEFRAME);
  }
}
