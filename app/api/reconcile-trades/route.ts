import { NextResponse } from 'next/server';
import { TradeExecutionService } from '@/app/services/trading/library/execution/TradeExecutionService';
import { SecurityService } from '@/app/services/security/SecurityService';
import { ReconcileTradesSchema } from '@/app/services/security/ValidationSchemas';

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

    const validationResult = ReconcileTradesSchema.safeParse(payload);
    if (!validationResult.success) {
      SecurityService.logSecurityEvent({ type: 'invalid_payload', ip: request.headers.get('x-forwarded-for') || 'unknown', userId: authResult.userId || 'unknown', details: validationResult.error.message });
      return NextResponse.json({ success: false, error: "Invalid payload schema", details: validationResult.error.issues }, { status: 400 });
    }

    await TradeExecutionService.reconcileTrades(validationResult.data.tickets);

    return NextResponse.json({ success: true, message: "Reconciliation completed" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET — Consultado por el EA en cada arranque (OnInit → ScanUnreportedCloses)
// Devuelve: [{tradeId, mt5Ticket, symbol}] — SOLO tickets sin cierre en disco
// Sin RAM. Sin capas. Solo lectura de disco vía ReconciliadorForense.
// ─────────────────────────────────────────────────────────────────────────────
export async function GET() {
  try {
    const { ReconciliadorForense } = await import(
      '@/app/sistemas_autonomos/reconciliador_forense/ReconciliadorForense'
    );
    const pending = await ReconciliadorForense.getPendingClosures();
    return NextResponse.json(pending);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

