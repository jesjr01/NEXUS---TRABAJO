// ============================================================================
// NQCL-1 — AGENTE WFO BTCUSD
// ============================================================================
import { WalkForwardEngine } from '../WalkForwardEngine';
import { ValidationCycleRunner, ValidationResult } from '../ValidationCycleRunner';

export class AgenteWFO_BTCUSD {
  static readonly MARKET = 'BTCUSD';
  static readonly TIMEFRAME = 'M15';

  public static hasEnoughData(): boolean {
    return WalkForwardEngine.hasEnoughData(AgenteWFO_BTCUSD.MARKET, 450);
  }

  public static async runCycle(): Promise<ValidationResult> {
    return ValidationCycleRunner.runForMarket(AgenteWFO_BTCUSD.MARKET);
  }

  public static getDataSnapshot() {
    return WalkForwardEngine.collectSnapshot(AgenteWFO_BTCUSD.MARKET, AgenteWFO_BTCUSD.TIMEFRAME);
  }
}
