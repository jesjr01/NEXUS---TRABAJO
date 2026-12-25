'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface User {
  email: string;
  name: string;
  picture: string;
  role: 'CREADOR' | 'ADMINISTRADOR' | 'USUARIO_MASTER' | 'USUARIO_PRO' | 'USUARIO_BASICO';
}

export interface AuthorizedUser {
  email: string;
  status: 'active' | 'suspended';
  role: 'CREADOR' | 'ADMINISTRADOR' | 'USUARIO_MASTER' | 'USUARIO_PRO' | 'USUARIO_BASICO';
  startDate?: string;
  endDate?: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  authorizedUsers: AuthorizedUser[];
  login: () => void;
  logout: () => void;
  addAuthorizedUser: (email: string, role?: 'CREADOR' | 'ADMINISTRADOR' | 'USUARIO_MASTER' | 'USUARIO_PRO' | 'USUARIO_BASICO', startDate?: string, endDate?: string) => void;
  updateUserStatus: (email: string, status: 'active' | 'suspended') => void;
  removeAuthorizedUser: (email: string) => void;
  mockLoginForSandbox: () => void;
  mockUserLoginForSandbox: () => void;
}

// ERR-05 FIX: Los emails de admin nunca deben estar hardcodeados en el bundle del cliente.
// Se leen desde una variable de entorno NEXT_PUBLIC_ADMIN_EMAILS (CSV).
// Ejemplo en .env.local: NEXT_PUBLIC_ADMIN_EMAILS=admin1@gmail.com,admin2@gmail.com
const _getRawAdmins = (): string[] => {
  const raw = process.env.NEXT_PUBLIC_ADMIN_EMAILS || '';
  if (!raw) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[AuthContext] ADVERTENCIA: NEXT_PUBLIC_ADMIN_EMAILS no está configurado en .env.local');
    }
    return [];
  }
  return raw.split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
};

const INITIAL_CREATORS: AuthorizedUser[] = _getRawAdmins().map(email => ({
  email,
  status: 'active' as const,
  role: 'CREADOR' as const
}));

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  user: null,
  authorizedUsers: INITIAL_CREATORS,
  login: () => {},
  logout: () => {},
  addAuthorizedUser: () => {},
  updateUserStatus: () => {},
  removeAuthorizedUser: () => {},
  mockLoginForSandbox: () => {},
  mockUserLoginForSandbox: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authorizedUsers, setAuthorizedUsers] = useState<AuthorizedUser[]>(INITIAL_CREATORS);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    // ── [FIX-01] Restaurar lista de usuarios autorizados ──────────────────────
    const stored = localStorage.getItem('authorized_users_v2');
    if (stored) {
      setAuthorizedUsers(JSON.parse(stored));
    } else {
      const oldStored = localStorage.getItem('authorized_emails');
      if (oldStored) {
        const parsed: string[] = JSON.parse(oldStored);
        const migrated = parsed.map(email => ({ email, status: 'active' as const, role: 'USUARIO_BASICO' as const }));
        const merged = [...INITIAL_CREATORS];
        migrated.forEach(m => {
          if (!merged.find(u => u.email === m.email)) merged.push(m);
        });
        setAuthorizedUsers(merged);
        localStorage.setItem('authorized_users_v2', JSON.stringify(merged));
      }
    }

    // ── [FIX-02] Recuperar sesión activa persistida en disco ──────────────────
    // Si el usuario ya se autenticó antes, restaura su sesión sin volver
    // a pedir Google Auth. Previene la expulsión al recargar la página (F5).
    try {
      const savedSession = localStorage.getItem('nexus_session');
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed?.email && parsed?.role) {
          setUser(parsed);
          setIsAuthenticated(true);
        }
      }
    } catch {
      // Sesión corrupta o manipulada — se destruye para forzar reautenticación
      localStorage.removeItem('nexus_session');
    }
  }, []);

  const addAuthorizedUser = (email: string, role: 'CREADOR' | 'ADMINISTRADOR' | 'USUARIO_MASTER' | 'USUARIO_PRO' | 'USUARIO_BASICO' = 'USUARIO_BASICO', startDate?: string, endDate?: string) => {
    const exists = authorizedUsers.find(u => u.email === email.toLowerCase());
    if (exists) return;
    const updated = [...authorizedUsers, { email: email.toLowerCase(), status: 'active' as const, role, startDate, endDate }];
    setAuthorizedUsers(updated);
    localStorage.setItem('authorized_users_v2', JSON.stringify(updated));
  };

  const updateUserStatus = useCallback((email: string, status: 'active' | 'suspended') => {
    setAuthorizedUsers(prev => {
      const updated = prev.map(u => u.email === email ? { ...u, status } : u);
      localStorage.setItem('authorized_users_v2', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const removeAuthorizedUser = (email: string) => {
    const updated = authorizedUsers.filter(u => u.email !== email);
    setAuthorizedUsers(updated);
    localStorage.setItem('authorized_users_v2', JSON.stringify(updated));
  };

  const processAuthenticatedUser = useCallback((userData: { email?: string; name?: string; picture?: string } | null) => {
    if (!userData || !userData.email) return;
    const email = userData.email.toLowerCase();
    
    // [HOTFIX] IGNORAMOS CACHÉ LOCAL PARA CREADOR
    const isCreator = INITIAL_CREATORS.some(c => c.email === email);
    const authUser = isCreator 
      ? INITIAL_CREATORS.find(c => c.email === email) 
      : authorizedUsers.find(u => u.email === email);
    
    if (authUser) {
      if (authUser.endDate && new Date() > new Date(authUser.endDate)) {
        updateUserStatus(email, 'suspended');
        console.error('[Auth] Usuario con suscripción vencida.');
        return;
      }
      
      if (authUser.status === 'suspended') {
        console.error('[Auth] Cuenta suspendida.');
        return;
      }

      const role = INITIAL_CREATORS.some(c => c.email === email) ? 'CREADOR' : (authUser.role || 'USUARIO_BASICO');
      const sessionData = {
        email: userData.email,
        name: userData.name || 'Usuario',
        picture: userData.picture || '',
        role
      };
      // ── [FIX-03] Persistir sesión en disco para sobrevivir recarga ────
      localStorage.setItem('nexus_session', JSON.stringify(sessionData));
      setUser(sessionData);
      setIsAuthenticated(true);
    } else {
      console.error('[Auth] Correo no autorizado:', userData.email);
      setAuthError('⛔ ACCESO DENEGADO: Contactate con el administrador de esta página.');
      setTimeout(() => setAuthError(null), 8000);
    }
  }, [authorizedUsers, updateUserStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      // ── [FIX-04] Filtro de dominio flexible ──────────────────────────────────
      const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL || '';
      const isAllowedOrigin =
        origin.includes('localhost') ||
        origin.endsWith('.run.app') ||
        (configuredOrigin !== '' && origin === configuredOrigin);
      if (!isAllowedOrigin) return;
      
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        processAuthenticatedUser(event.data.user);
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [processAuthenticatedUser]);

  useEffect(() => {
    const checkPendingOnFocus = async () => {
      if (isAuthenticated) return;
      try {
        const checkRes = await fetch('/api/auth/pending');
        if (checkRes.ok) {
          const data = await checkRes.json();
          if (data.authenticated && data.user) {
            processAuthenticatedUser(data.user);
          }
        }
      } catch {}
    };

    window.addEventListener('focus', checkPendingOnFocus);
    return () => window.removeEventListener('focus', checkPendingOnFocus);
  }, [isAuthenticated, processAuthenticatedUser]);

  const login = async () => {
    try {
      const response = await fetch('/api/auth/url');
      if (!response.ok) {
        throw new Error('Failed to get auth URL');
      }
      
      const { url } = await response.json();
      if (!url) {
        throw new Error('URL de autenticación no recibida');
      }

      // En Electron, delegar al navegador externo del sistema (RFC 8252)
      if (typeof window !== 'undefined' && (window as unknown as { electronAPI?: { openExternal?: (u: string) => void } }).electronAPI?.openExternal) {
        (window as unknown as { electronAPI: { openExternal: (u: string) => void } }).electronAPI.openExternal(url);
      } else {
        // En navegador web convencional
        window.open(url, 'oauth_popup', 'width=600,height=700');
      }

      // Iniciar sondeo periódico de la sesión pendiente completada en el navegador
      let attempts = 0;
      const maxAttempts = 120; // 2 minutos
      const pollTimer = setInterval(async () => {
        attempts++;
        if (attempts > maxAttempts) {
          clearInterval(pollTimer);
          return;
        }

        try {
          const checkRes = await fetch('/api/auth/pending');
          if (checkRes.ok) {
            const data = await checkRes.json();
            if (data.authenticated && data.user) {
              clearInterval(pollTimer);
              processAuthenticatedUser(data.user);
            }
          }
        } catch {}
      }, 1000);
    } catch (error) {
      console.error('[Auth] Error iniciando OAuth:', error);
    }
  };

  const mockLoginForSandbox = () => {
    // ERR-05 FIX: Usar el primer email de INITIAL_CREATORS (desde env var), o un demo genérico
    const adminEmail = INITIAL_CREATORS[0]?.email || 'admin@demo.local';
    setUser({
      email: adminEmail,
      name: 'Administrador Sandbox',
      picture: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix',
      role: 'CREADOR'
    });
    setIsAuthenticated(true);
  };

  const mockUserLoginForSandbox = () => {
    setUser({
      email: 'usuario@demo.com',
      name: 'Usuario Básico Demo',
      picture: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User',
      role: 'USUARIO_BASICO'
    });
    setIsAuthenticated(true);
  };

  const logout = () => {
    // ── [FIX-05] Destruir sesión persistida al cerrar sesión ─────────────────
    localStorage.removeItem('nexus_session');
    setIsAuthenticated(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, user, authorizedUsers, login, logout, addAuthorizedUser, updateUserStatus, removeAuthorizedUser, mockLoginForSandbox, mockUserLoginForSandbox }}>
      {authError && (
        <div className="fixed top-12 left-1/2 transform -translate-x-1/2 z-[9999] px-6 py-4 bg-red-600/90 backdrop-blur-md border-2 border-red-400 text-white font-bold rounded-2xl shadow-[0_0_30px_rgba(220,38,38,0.7)] flex items-center gap-3 animate-in fade-in slide-in-from-top-10 duration-500">
           <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
           {authError}
        </div>
      )}
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
