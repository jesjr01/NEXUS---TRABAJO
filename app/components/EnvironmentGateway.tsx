'use client';

import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Activity, LogIn, Shield, Zap, Lock, FlaskConical } from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// EnvironmentGateway — Puerta de entrada al sistema
// ─────────────────────────────────────────────────────────────────────────────
// Responsabilidades:
//   1. En SANDBOX  → renderiza children directamente sin requerir autenticación.
//   2. En PRODUCTION → actúa como auth guard:
//        • Si !isAuthenticated: muestra pantalla de login con Google OAuth.
//        • Si isAuthenticated: deja pasar. El rol viene de AuthContext.
//   3. Permite cambiar entre sandbox y production (setEnvMode).
//   4. NO recalcula roles. El único lugar que determina roles es AuthContext:
//        • Emails en NEXT_PUBLIC_ADMIN_EMAILS → ADMINISTRADOR
//        • Usuarios autorizados con role asignado → su role
//        • Resto → USUARIO_BASICO o acceso denegado
// ─────────────────────────────────────────────────────────────────────────────

export type EnvMode = 'production' | 'sandbox';

interface EnvironmentGatewayProps {
  initialMode: EnvMode;
  onExit?: () => void;
  children: (
    envMode: EnvMode,
    setEnvMode: (mode: EnvMode) => void
  ) => React.ReactNode;
}

export function EnvironmentGateway({ initialMode, onExit, children }: EnvironmentGatewayProps) {
  const [envMode, setEnvMode] = useState<'production' | 'sandbox'>(initialMode);
  const { isAuthenticated, user, login } = useAuth();

  // ── SANDBOX: sin auth guard, pasa directo ───────────────────────────────────
  if (envMode === 'sandbox') {
    return <>{children(envMode, setEnvMode)}</>;
  }

  // ── PRODUCTION: requiere autenticación con Google ───────────────────────────
  if (!isAuthenticated) {
    return <ProductionLoginScreen onLogin={login} onSandbox={() => setEnvMode('sandbox')} onExit={onExit} />;
  }

  // ── AUTENTICADO EN PRODUCCIÓN: pasa el control, rol ya viene de AuthContext ──
  return <>{children(envMode, setEnvMode)}</>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pantalla de Login — solo visible en modo Production sin autenticar
// ─────────────────────────────────────────────────────────────────────────────
interface LoginScreenProps {
  onLogin: () => void;
  onSandbox: () => void;
  onExit?: () => void;
}

function ProductionLoginScreen({ onLogin, onSandbox, onExit }: LoginScreenProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    setIsLoading(true);
    try {
      await onLogin();
    } finally {
      // isLoading se resetea si el popup cierra sin autenticar
      setTimeout(() => setIsLoading(false), 8000);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#020617] relative overflow-hidden">
      {/* Fondo animado */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-emerald-600/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      {/* Grid decorativo */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{ backgroundImage: 'linear-gradient(rgba(99,102,241,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.5) 1px, transparent 1px)', backgroundSize: '40px 40px' }}
      />

      {/* Card de login */}
      <div className="relative z-10 w-full max-w-md mx-4">
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-8 shadow-2xl backdrop-blur-xl">

          {/* Logo / Header */}
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                <Zap size={28} className="text-white" />
              </div>
              <div className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-[#020617] flex items-center justify-center">
                <Shield size={10} className="text-white" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Nexus Trading Engine</h1>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              <p className="text-sm text-slate-400 font-mono uppercase tracking-wider">Modo Producción</p>
            </div>
          </div>

          {/* Info de seguridad */}
          <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-4 mb-6 flex gap-3">
            <Lock size={16} className="text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-indigo-300 font-semibold mb-0.5">Acceso Restringido</p>
              <p className="text-xs text-indigo-300/70 leading-relaxed">
                El modo de producción requiere autenticación con Google. Solo usuarios autorizados pueden acceder al motor en tiempo real.
              </p>
            </div>
          </div>

          {/* Botón principal — Google OAuth */}
          <button
            id="btn-google-login"
            onClick={handleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-50 text-gray-900 font-semibold py-3.5 px-6 rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98] mb-3"
          >
            {isLoading ? (
              <>
                <Activity size={18} className="animate-spin text-gray-500" />
                <span className="text-sm">Esperando autenticación...</span>
              </>
            ) : (
              <>
                {/* Google logo SVG */}
                <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                  <g fill="none" fillRule="evenodd">
                    <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
                    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853" />
                    <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
                    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
                  </g>
                </svg>
                <span className="text-sm">Iniciar Sesión con Google</span>
                <LogIn size={16} className="ml-auto text-gray-500" />
              </>
            )}
          </button>

          {/* Separador */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-white/5" />
            <span className="text-xs text-slate-600 uppercase tracking-wider">o</span>
            <div className="flex-1 h-px bg-white/5" />
          </div>

          {/* Botón Sandbox */}
          <button
            id="btn-switch-sandbox"
            onClick={onSandbox}
            className="w-full flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-medium py-3 px-6 rounded-xl transition-all duration-200 text-sm group"
          >
            <FlaskConical size={16} className="text-amber-400 group-hover:scale-110 transition-transform" />
            Explorar en modo Sandbox (Demo)
          </button>

          {/* Volver al landing */}
          {onExit && (
            <button
              id="btn-exit-to-landing"
              onClick={onExit}
              className="w-full mt-3 text-xs text-slate-600 hover:text-slate-400 transition-colors py-2"
            >
              ← Volver al inicio
            </button>
          )}
        </div>

        {/* Footer info */}
        <p className="text-center text-[10px] text-slate-700 mt-4 font-mono uppercase tracking-widest">
          Nexus Market Engine v2.6.0 · RBAC Activo · Google OAuth 2.0
        </p>
      </div>
    </div>
  );
}