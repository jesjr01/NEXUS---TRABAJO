import { NextResponse } from 'next/server';
import { LocalStoreService } from '@/app/sistema_administracion/almacen_local/LocalStoreService';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || url.origin;
  const redirectUri = `${baseUrl}/api/auth/callback`;
  
  let userData: { email?: string; name?: string; picture?: string } | null = null;

  if (code && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    try {
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      
      const tokenData = await tokenResponse.json();
      
      if (tokenData.access_token) {
        const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        userData = await userResponse.json();
      }
    } catch (error) {
      console.error('Error exchanging token:', error);
    }
  }

  // Si se obtuvieron datos válidos del usuario, persistir sesión pendiente en disco local
  if (userData && userData.email) {
    try {
      LocalStoreService.saveJSON('CONFIG', 'pending_oauth_session', {
        user: userData,
        timestamp: Date.now(),
      });
    } catch (e) {
      console.error('[OAuth Callback] Error guardando sesión pendiente:', e);
    }
  }

  // ERR-SEC-01 FIX: El origen del postMessage debe ser el dominio autorizado, NO '*'.
  const allowedOrigin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

  const html = `
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Autenticación Exitosa — Nexus Market Engine</title>
        <style>
          body {
            background: #020617;
            color: #f8fafc;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
          }
          .card {
            background: #0f172a;
            border: 1px solid #1e293b;
            padding: 36px 48px;
            border-radius: 18px;
            text-align: center;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);
            max-width: 440px;
          }
          .icon {
            width: 56px;
            height: 56px;
            background: rgba(16, 185, 129, 0.15);
            color: #10b981;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 28px;
            margin-bottom: 16px;
          }
          h2 {
            margin: 0 0 10px 0;
            color: #10b981;
            font-size: 22px;
          }
          p {
            margin: 6px 0;
            color: #94a3b8;
            font-size: 14px;
            line-height: 1.5;
          }
          .highlight {
            color: #38bdf8;
            font-weight: 600;
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="icon">✓</div>
          <h2>Autenticación Exitosa</h2>
          <p>Tu cuenta <span class="highlight">${userData?.email || ''}</span> ha sido verificada correctamente.</p>
          <p>Ya puedes volver a la aplicación <strong>Nexus Market Engine</strong>.</p>
          <p style="margin-top: 14px; font-size: 12px; color: #64748b;">Esta pestaña puede ser cerrada.</p>
        </div>
        <script>
          var targetOrigin = ${JSON.stringify(allowedOrigin)};
          if (window.opener) {
            try {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', user: ${JSON.stringify(userData)} }, targetOrigin);
              window.close();
            } catch (e) {}
          }
        </script>
      </body>
    </html>
  `;

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
