export type ExecutionStatus =
  | "PENDING"
  | "LOCKED"
  | "EXECUTED"
  | "FAILED"
  | "BLOCKED"
  | "CLOSED";

export interface ExecutionPacket {
  tradeId: string;
  strategyId?: string;

  symbol: string;
  action: "BUY" | "SELL";

  riskAmount: number;
  stopLoss: number;
  takeProfit: number;
  
  slPips?: number;
  tpPips?: number;

  status: ExecutionStatus;

  createdAt: number;
  executedAt?: number;

  ticket?: string | number;
  executionPrice?: number;
  slippage?: number;
  pnl?: number;

  retryCount: number;
  idempotencyKey: string;

  confidence?: number;
  agreementScore?: number;
  riskScore?: number;

  auditTrail: Array<{
    timestamp: number;
    event: string;
    detail?: string;
  }>;
}
