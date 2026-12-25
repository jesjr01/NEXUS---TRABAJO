import { NextResponse } from 'next/server';
import { ModelManager } from '@/app/services/trading/library/core/ModelManager';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Lectura física pura del motor cuántico en servidor cerrado
    const activeModels = ModelManager.getInstance().getActiveModels();
    return NextResponse.json({ success: true, data: activeModels });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
