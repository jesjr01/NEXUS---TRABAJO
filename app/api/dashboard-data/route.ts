import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';

export async function GET() {
  try {
    const masterSwitch = await BackendCoreService.getMasterSwitch();
    const riskConfig = await BackendCoreService.getRiskConfig();
    const audits = await BackendCoreService.getAudits();
    const ledger = await BackendCoreService.getLedger();
    const activeTrades = await TradeExecutionService.getActiveTrades();

    // We also need signals. Let's fetch them from Redis.
    const { redis } = require('@/app/services/trading/library/execution/RedisClient');
    const keys = await redis.keys('signal:*');
    let signals = [];
    if (keys.length > 0) {
      const data = await redis.mget(...keys);
      signals = data.map((d: string) => d ? JSON.parse(d) : null).filter(Boolean);
    }

    return NextResponse.json({
      success: true,
      masterSwitch,
      riskConfig,
      audits,
      ledger,
      activeTrades,
      signals
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
