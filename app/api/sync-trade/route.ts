import { NextResponse } from 'next/server';
import { TradeExecutionService, SyncTradePayload } from '@/app/services/trading/library/execution/TradeExecutionService';
import { SecurityService } from '@/app/services/security/SecurityService';
import { SyncTradeSchema } from '@/app/services/security/ValidationSchemas';
import { BehavioralAnomalyService } from '@/app/services/security/BehavioralAnomalyService';

export async function POST(request: Request) {
  try {
    const bodyText = await request.text();
    
    // 1. Security Validation
    const authResult = await SecurityService.validateEARequest(request, bodyText);
    if (!authResult.isValid) {
      if (authResult.rateLimitInfo) {
        return NextResponse.json({ error: authResult.error, ...authResult.rateLimitInfo }, { status: authResult.status });
      }
      return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
    }

    // 2. Payload Validation
    let payload;
    try {
      payload = JSON.parse(bodyText);
    } catch (e) {
      SecurityService.logSecurityEvent({ type: 'invalid_payload', ip: request.headers.get('x-forwarded-for') || 'unknown', userId: authResult.userId || 'unknown', details: 'Invalid JSON' });
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const validationResult = SyncTradeSchema.safeParse(payload);
    if (!validationResult.success) {
      SecurityService.logSecurityEvent({ type: 'invalid_payload', ip: request.headers.get('x-forwarded-for') || 'unknown', userId: authResult.userId || 'unknown', details: validationResult.error.message });
      return NextResponse.json({ success: false, error: "Invalid payload schema", details: validationResult.error.issues }, { status: 400 });
    }

    const trade = await TradeExecutionService.syncTrade(validationResult.data as SyncTradePayload, {
      eaId: authResult.userId || 'unknown',
      ip: request.headers.get('x-forwarded-for') || 'unknown'
    });

    if (trade) {
      const action = validationResult.data.status === 'CLOSED' ? 'CLOSE' : 'SYNC';
      // Calculate risk if possible (e.g., lot * (openPrice - stopLoss))
      let risk = 0;
      const tradeData = trade as any;
      if (trade.stopLoss && trade.executionPrice && tradeData.lot) {
        risk = tradeData.lot * Math.abs(trade.executionPrice - trade.stopLoss);
      }

      await BehavioralAnomalyService.analyzeBehavior(
        authResult.userId || 'unknown',
        action,
        {
          lotSize: tradeData.lot,
          risk: risk,
          profit: validationResult.data.profit,
          ip: request.headers.get('x-forwarded-for') || 'unknown'
        }
      );
    }

    return NextResponse.json({ success: true, message: "Trade synchronized successfully" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
