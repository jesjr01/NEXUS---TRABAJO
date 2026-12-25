import { NextResponse } from 'next/server';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await TradeExecutionService.submitTrade(body);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
