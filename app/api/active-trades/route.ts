import { NextResponse } from 'next/server';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';

export async function GET(request: Request) {
  try {
    // This endpoint is consumed by the frontend Dashboard, not the MT5 EA.
    // Therefore, we do not require the MT5 EA HMAC signature headers here.
    
    const activeTrades = await TradeExecutionService.getActiveTrades();
    return NextResponse.json({ success: true, trades: activeTrades });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
