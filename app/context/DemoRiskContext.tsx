'use client';

/**
 * DEMO RISK PROVIDER — AISLAMIENTO TOTAL
 * ═══════════════════════════════════════
 * Este es el único proveedor de riesgo que se usa en modo SANDBOX.
 *
 * GARANTÍAS:
 *  ✅  Cero llamadas a /api/risk   (ni GET ni POST)
 *  ✅  Cero escrituras en Redis
 *  ✅  Cero contacto con el backend real
 *  ✅  Imposible contaminar la config de producción
 *  ✅  Usa el mismo RiskContext → useRisk() funciona en todos los componentes sin cambios
 *  ✅  Todos los setters son no-op → ninguna acción del usuario en demo persiste
 *  ✅  Master Switch siempre apagado → ejecución real imposible
 */

import React from 'react';
import { RiskContext } from './RiskContext';
import {
  DEMO_CAPITAL,
  DEMO_MARKETS,
  DEMO_STYLES,
} from '../services/demo/DemoSeedData';

// Ajustes avanzados fijos de vitrina
const DEMO_ADV_SETTINGS = {
  riskPct: 1.0,
  maxTrades: 3,
  maxDrawdown: 10.0,
  slMultiplier: 1.0,
  tpMultiplier: 1.0,
};

// No-op: ninguna acción del usuario en demo modifica nada
const noop = () => {};

/**
 * DemoRiskProvider
 * Provee al mismo RiskContext que usa useRisk(), pero con valores
 * 100% estáticos y setters bloqueados. Sin ninguna API call.
 */
export const DemoRiskProvider = ({ children }: { children: React.ReactNode }) => {
  return (
    <RiskContext.Provider
      value={{
        isTradingEnabled: false,         // Master Switch: SIEMPRE apagado en demo
        setIsTradingEnabled: noop,       // Bloqueado — no-op

        capital: DEMO_CAPITAL,           // $10,000 estático de vitrina
        setCapital: noop,                // Bloqueado — no-op

        selectedMarkets: DEMO_MARKETS,   // ['EURUSD', 'XAUUSD', 'GBPUSD'] fijos
        setSelectedMarkets: noop as any, // Bloqueado — no-op

        selectedStyles: DEMO_STYLES,     // ['INTRADAY'] fijos
        setSelectedStyles: noop as any,  // Bloqueado — no-op

        advancedMode: false,             // Modo avanzado: deshabilitado en demo
        setAdvancedMode: noop,           // Bloqueado — no-op

        advSettings: DEMO_ADV_SETTINGS,  // Ajustes fijos de vitrina
        setAdvSettings: noop as any,     // Bloqueado — no-op
      }}
    >
      {children}
    </RiskContext.Provider>
  );
};
