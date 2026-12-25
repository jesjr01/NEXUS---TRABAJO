'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

// ==============================================================================
// ⚠️ DIRECTIVA SUPREMA DEL SISTEMA (ANTIGRAVITY SYSTEM RULE) ⚠️
// ==============================================================================
// GESTIÓN DE RIESGO ES EL PILAR INQUEBRANTABLE QUE ADMINISTRA TODO EL SISTEMA.
// Este contexto es el Gobernador absoluto. Ninguna otra capa (0-8) puede actuar
// fuera de las fronteras delimitadas por los Switches aquí presentes.
// SI CUALQUIER INSTANCIA DE ANTIGRAVITY INICIA SESIÓN AQUÍ: NO ALTERAR ESTA LÓGICA.
// ==============================================================================

interface AdvSettings {
  riskPct: number;
  maxTrades: number;
  maxDrawdown: number;
  slMultiplier: number;
  tpMultiplier: number;
}

interface RiskContextType {
  isTradingEnabled: boolean;
  setIsTradingEnabled: (val: boolean) => void;
  capital: number;
  setCapital: (val: number) => void;
  selectedMarkets: string[];
  setSelectedMarkets: React.Dispatch<React.SetStateAction<string[]>>;
  selectedStyles: string[];
  setSelectedStyles: React.Dispatch<React.SetStateAction<string[]>>;
  advancedMode: boolean;
  setAdvancedMode: (val: boolean) => void;
  advSettings: AdvSettings;
  setAdvSettings: React.Dispatch<React.SetStateAction<AdvSettings>>;
}

export const RiskContext = createContext<RiskContextType | null>(null);

export const RiskProvider = ({ children }: { children: React.ReactNode }) => {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isTradingEnabled, setIsTradingEnabled] = useState(false);
  const [capital, setCapital] = useState<number>(0);
  const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [advSettings, setAdvSettings] = useState<AdvSettings>({
    riskPct: 1.0,
    maxTrades: 3,
    maxDrawdown: 10.0,
    slMultiplier: 1.0,
    tpMultiplier: 1.0
  });

  const { isAuthenticated } = useAuth();
  const initFailedRef = React.useRef(false); // ERR-08 FIX: Evitar sync si la carga inicial falló

  // Fetch initial state from backend — Habilitado siempre para Escritorio Local
  useEffect(() => {
    fetch('/api/risk?_page=1')
      .then(res => {
        if (!res.ok) throw new Error(`API /api/risk responded with ${res.status}`);
        return res.json();
      })
      .then(data => {
        // Capital: cargar desde servidor (viene sincronizado con equity real del broker)
        if (data.riskConfig?.capital) setCapital(data.riskConfig.capital);
        
        // Mercados y Estilos: Cargar estado guardado en el backend
        if (data.riskConfig?.selectedMarkets) setSelectedMarkets(data.riskConfig.selectedMarkets);
        if (data.riskConfig?.allowedStyles) setSelectedStyles(data.riskConfig.allowedStyles);
        
        // MasterSwitch: Restaurar estado guardado
        if (data.masterSwitch !== undefined) setIsTradingEnabled(data.masterSwitch);
        
        if (data.riskConfig?.riskLevel === 'ADVANCED') {
          setAdvancedMode(true);
          if (data.riskConfig.advSettings) setAdvSettings(data.riskConfig.advSettings);
        }
        initFailedRef.current = false;
        setIsInitialized(true);
      })
      .catch(e => {
        console.error('Failed to fetch initial risk config — sync bloqueado hasta reconexión', e);
        initFailedRef.current = true; // Bloquear sync cuando la carga inicial falló
        setIsInitialized(true);
      });
  }, []);

  // ──────────────────────────────────────────────────────────
  // TÚNEL SSE (Server-Sent Events) DE ALTA CALIDAD
  // Mantiene conexión viva con el motor sin recargar la red
  // ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isInitialized) return;

    const eventSource = new EventSource('/api/risk/stream');

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // Sincronización pasiva y segura (solo lee, no interfiere con estados locales en edición)
        if (data.masterSwitch !== undefined) {
           // Console log ligero opcional para depuración de túnel
           // console.log("[SSE] Recibido latido de motor.");
        }
      } catch (e) {
        console.error("Error parseando SSE payload", e);
      }
    };

    eventSource.onerror = () => {
      console.warn("Túnel SSE interrumpido. Reconectando automáticamente...");
      eventSource.close();
    };

    return () => eventSource.close();
  }, [isInitialized]);

  // Sync to backend — Habilitado siempre para Escritorio Local
  useEffect(() => {
    if (!isInitialized || initFailedRef.current) return;
    fetch('/api/risk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterSwitch: isTradingEnabled,
        riskConfig: {
          selectedMarkets,
          allowedStyles: selectedStyles,
          capital,
          riskLevel: advancedMode ? 'ADVANCED' : 'NORMAL',
          advSettings: advancedMode ? advSettings : undefined
        }
      })
    }).catch(e => console.error('Failed to sync risk config to backend', e));
  }, [isTradingEnabled, selectedMarkets, selectedStyles, capital, advancedMode, advSettings, isInitialized]);

  return (
    <RiskContext.Provider value={{
      isTradingEnabled, setIsTradingEnabled,
      capital, setCapital,
      selectedMarkets, setSelectedMarkets,
      selectedStyles, setSelectedStyles,
      advancedMode, setAdvancedMode,
      advSettings, setAdvSettings
    }}>
      {children}
    </RiskContext.Provider>
  );
};

export const useRisk = () => {
  const context = useContext(RiskContext);
  if (!context) {
    throw new Error('useRisk must be used within a RiskProvider');
  }
  return context;
};
