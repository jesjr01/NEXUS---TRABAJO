import { NextResponse } from 'next/server';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';
import { SecurityService } from '@/app/services/security/SecurityService';
import { MarkFailedSchema } from '@/app/services/security/ValidationSchemas';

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

    const validationResult = MarkFailedSchema.safeParse(payload);
    if (!validationResult.success) {
      SecurityService.logSecurityEvent({ type: 'invalid_payload', ip: request.headers.get('x-forwarded-for') || 'unknown', userId: authResult.userId || 'unknown', details: validationResult.error.message });
      return NextResponse.json({ success: false, error: "Invalid payload schema", details: validationResult.error.issues }, { status: 400 });
    }

    let { tradeId, errorCode, reason } = validationResult.data;

    if (process.env.NODE_ENV === 'development') {
      errorCode = errorCode || 10018;
      reason = reason || 'Market Closed (Dev Mock)';
    } else if (!tradeId || !errorCode || !reason) {
      return Response.json({ error: 'INVALID_INPUT' }, { status: 400 });
    }

    await TradeExecutionService.markFailed(tradeId, errorCode, reason);

    return NextResponse.json({ success: true, message: "Trade marked as failed" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
