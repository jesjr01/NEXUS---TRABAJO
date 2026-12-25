'use client';
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Settings } from '../types/trading';


interface SettingsContextType {
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings>) => void;
}

const defaultSettings: Settings = {
  theme: 'dark',
  language: 'es',
  userProfile: {
    id: `USR-${Math.floor(Math.random() * 1000000)}`,
    name: 'Operador Nexus',
    avatar: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g1%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%234f46e5%22%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%2306b6d4%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22100%22%20height%3D%22100%22%20fill%3D%22url(%23g1)%22%2F%3E%3Cpolygon%20points%3D%2250%2C20%2080%2C40%2080%2C70%2050%2C90%2020%2C70%2020%2C40%22%20fill%3D%22white%22%20opacity%3D%220.8%22%2F%3E%3C%2Fsvg%3E',
    role: 'Trader Senior',
    joinedAt: new Date().toISOString(),
    experienceLevel: 'Intermedio',
    timezone: 'UTC',
  },
  apiKeys: { gemini: '' },
  engine: {
    manualApprovalOverride: false,
    signalConfidenceThreshold: 0.72,
    minVolatility: 0, // [DESACTIVADO 2026-10-05 por orden del Administrador] — Valor original: 0.05
    auditFrequency: 15,
    maxSimultaneousSignals: 3,
    conflictTolerance: 'STRICT',
    qualityScoreMin: 40,
    conflictPenaltyMultiplier: 0.85,
    ambiguityDeltaMinimum: 10,
    maxVolatilityZ: 3.0,
    mtfContraryPenalty: 0.85,
  },
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('trading-settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSettings({
          ...defaultSettings,
          ...parsed,
          userProfile: parsed.userProfile ? { ...defaultSettings.userProfile, ...parsed.userProfile } : defaultSettings.userProfile,
          apiKeys: { ...defaultSettings.apiKeys, ...parsed.apiKeys },
          engine: { ...defaultSettings.engine, ...parsed.engine }
        });
      } catch (e) {
        console.error('Error parsing saved settings', e);
      }
    }
    setIsInitialized(true);
  }, []);

  // [HFT OPTIMIZATION]: Debounce File I/O Writes & Backend Sync
  useEffect(() => {
    if (!isInitialized) return;

    // Prevención de Race-Conditions: El Controlador Abortará peticiones zombie
    const abortController = new AbortController();
    const fetchSignal = abortController.signal;

    const saveOp = setTimeout(() => {
      if (typeof window !== 'undefined') {
        localStorage.setItem('trading-settings', JSON.stringify(settings));
        
        // [Fase 1 Strangler]: Sincronización pasiva al clon de Servidor
        const origin = window.location.origin;
        
        fetch(`${origin}/api/settings/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings),
          signal: fetchSignal
        }).catch(e => {
          if (e.name === 'AbortError') {
            console.log('[CAPA RED] Sincronización antigua aniquilada por nuevo estado.');
          } else {
            console.warn('[CAPA RED] Recarga de Webpack o puerto ocupado abortó el autoguardado:', e.message);
          }
        });
      }
    }, 500); // 500ms safety lock

    return () => {
      clearTimeout(saveOp);
      abortController.abort(); // Corta el cable de red si el componente se desmonta o cambia el estado
    };
  }, [settings, isInitialized]);

  const updateSettings = (newSettings: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettingsContext() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettingsContext must be used within a SettingsProvider');
  }
  return context;
}
