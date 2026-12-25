import { NextResponse } from 'next/server';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = LocalStoreService.loadJSON('CONFIG', 'pending_oauth_session');
    if (session && session.user && session.timestamp) {
      const isFresh = Date.now() - session.timestamp < 120000; // Válido por 2 minutos
      LocalStoreService.deleteFile('CONFIG', 'pending_oauth_session');
      if (isFresh) {
        return NextResponse.json({ authenticated: true, user: session.user });
      }
    }
  } catch (error) {
    console.error('[Auth Pending] Error consultando sesión pendiente:', error);
  }

  return NextResponse.json({ authenticated: false, user: null });
}
