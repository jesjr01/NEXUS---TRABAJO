import { NextResponse } from 'next/server';

/**
 * /api/settings/sync
 * Endpoint privado para almacenar la bóveda de ajustes (Settings) en el servidor.
 * Permite que el Demonio Clon (Backend) actúe basado en preferencias reales del usuario.
 */

const g = global as any;
if (!g.__nexus_settings_store) {
  g.__nexus_settings_store = {};
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    g.__nexus_settings_store = body;
    
    return NextResponse.json({ success: true, timestamp: Date.now() });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json(g.__nexus_settings_store || {});
}
