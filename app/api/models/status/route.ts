import { NextResponse } from 'next/server';
import { ModelManager } from '@/app/services/trading/library/core/ModelManager';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const hasManualChanges = ModelManager.getInstance().hasManualChanges;
    return NextResponse.json({ success: true, data: { hasManualChanges } });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
