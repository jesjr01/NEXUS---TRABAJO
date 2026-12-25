'use client';
// ==============================================================================
// 📺 VITRINA DASHBOARD — HOOK DE ESCUCHA PASIVA SSE
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Escuchar los datos que el Dashboard necesita mostrar.
// Opera de forma completamente independiente del hook del Motor Cuántico.
//
// FUENTES DE DATOS:
//   - /api/status/stream → Túnel SSE — estado, señales, riesgo, libro contable
//   - /api/audit         → Señales completas y auditoría histórica (polling 15s)
//
// MECÁNICA:
//   - EventSource pasivo a /api/status/stream (reemplaza fetch cada 5 segundos)
//   - Polling profundo cada 15 segundos a /api/audit (datos históricos — sin cambio)
//   - AbortController en audit: cancela peticiones zombie si el componente se desmonta
//   - El Dashboard no necesita que nadie le pase datos — los escucha él solo
//
// PROHIBICIONES:
//   ✗ Este hook NO ejecuta matemáticas de trading
//   ✗ Este hook NO escribe datos en ningún lugar
//   ✗ Este hook NO conoce al Motor Cuántico ni al Archivista
// ==============================================================================

import { useState, useEffect, useRef, useCallback } from 'react';

// ==============================================================================
// TIPOS DE DATOS DE LA VITRINA
// ==============================================================================

export interface VitrinaSignal {
  tradeId:      string;
  symbol:       string;
  action:       'BUY' | 'SELL';
  status:       string;
  confidence?:  number;
  entryPrice?:  number;
  stopLoss?:    number;
  takeProfit?:  number;
  riskAmount?:  number;
  slPips?:      number;
  tpPips?:      number;
  timeframe?:   string;
  strategyId?:  string;
  createdAt?:   number;
  mt5Ticket?:   string;
  metadata?:    any;
}

export interface VitrinaEstado {
  // Sistema
  systemOnline:  boolean;
  masterSwitch:  boolean;
  timestamp:     number;

  // Riesgo
  capital:          number;
  riskLevel:        string;
  selectedMarkets:  string[];
  allowedStyles:    string[];

  // Señales en tiempo real
  senalesActivas:   VitrinaSignal[];
  senalesRecientes: VitrinaSignal[];
  totalSenales:     number;
  pendientes:       number;
  bloqueadas:       number;
  cerradas:         number;

  // Libro contable
  balance:      number;
  profit:       number;
  loss:         number;

  // Auditoría
  audits:       any[];

  // Telemetría y Diagnóstico (Oficina de Información)
  telemetry: any;
  eaLastPing: number | null;
  diagnostic: Record<string, any>;
  mt5Status: 'CONNECTED' | 'STANDBY' | 'DISCONNECTED';

  // Estado interno del hook
  cargando:     boolean;
  error:        string | null;
  ultimaActualizacion: number;
}

const ESTADO_INICIAL: VitrinaEstado = {
  systemOnline:        false,
  masterSwitch:        false,
  timestamp:           0,
  capital:             0,
  riskLevel:           'NORMAL',
  selectedMarkets:     [],
  allowedStyles:       [],
  senalesActivas:      [],
  senalesRecientes:    [],
  totalSenales:        0,
  pendientes:          0,
  bloqueadas:          0,
  cerradas:            0,
  balance:             0,
  profit:              0,
  loss:                0,
  audits:              [],
  telemetry:           null,
  eaLastPing:          null,
  diagnostic:          {},
  mt5Status:           'DISCONNECTED',
  cargando:            true,
  error:               null,
  ultimaActualizacion: 0,
};

// ==============================================================================
// HOOK PRINCIPAL
// ==============================================================================

export function useDashboardData(): VitrinaEstado {
  const [estado, setEstado] = useState<VitrinaEstado>(ESTADO_INICIAL);
  const abortAuditRef  = useRef<AbortController | null>(null);

  // ─── TÚNEL SSE PASIVO: /api/status/stream ────────────────────────────────
  // Reemplaza el fetch periódico cada 5 segundos.
  // El servidor empuja los datos cuando cambian — sin generar tráfico HTTP constante.
  useEffect(() => {
    const eventSource = new EventSource('/api/status/stream');

    eventSource.onmessage = (event) => {
      try {
        const json = JSON.parse(event.data);

        // Ignorar el mensaje de conexión inicial
        if (json.status === 'connected') return;

        setEstado(prev => ({
          ...prev,
          systemOnline:    json.systemOnline    ?? false,
          masterSwitch:    json.masterSwitch    ?? false,
          timestamp:       json.timestamp       ?? Date.now(),
          capital:         json.risk?.capital          ?? prev.capital,
          riskLevel:       json.risk?.riskLevel        ?? prev.riskLevel,
          selectedMarkets: json.risk?.selectedMarkets  ?? prev.selectedMarkets,
          allowedStyles:   json.risk?.allowedStyles    ?? prev.allowedStyles,
          balance:         json.ledger?.totalBalance   || json.risk?.capital || prev.balance,
          profit:          json.ledger?.totalProfit    ?? prev.profit,
          loss:            json.ledger?.totalLoss      ?? prev.loss,
          totalSenales:    json.signals?.total         ?? prev.totalSenales,
          pendientes:      json.signals?.pending       ?? prev.pendientes,
          bloqueadas:      json.signals?.blocked       ?? prev.bloqueadas,
          cerradas:        json.signals?.closed        ?? prev.cerradas,
          audits:          json.audit?.recent          || prev.audits,

          // Telemetría que viene en el payload SSE
          eaLastPing: json.telemetry?.eaLastPing ?? prev.eaLastPing,
          diagnostic: json.telemetry?.diagnostic  ?? prev.diagnostic,
          mt5Status: !json.telemetry?.eaLastPing
            ? 'DISCONNECTED'
            : (Date.now() - json.telemetry.eaLastPing < 15000 ? 'CONNECTED' : 'STANDBY'),

          // Señales recientes del resumen compacto (últimas 10)
          senalesRecientes: (json.signals?.recent ?? []).map((s: any) => ({
            tradeId:    s.tradeId    || s.id || '',
            symbol:     s.symbol    || '',
            action:     s.action    || 'BUY',
            status:     s.status    || 'PENDING',
            confidence: s.confidence,
            entryPrice: s.entryPrice,
            stopLoss:   s.stopLoss,
            takeProfit: s.takeProfit,
            riskAmount: s.riskAmount,
            createdAt:  s.createdAt,
            mt5Ticket:  s.mt5Ticket,
            metadata:   s.metadata || s.payload?.metadata,
          })),
          cargando:            false,
          error:               null,
          ultimaActualizacion: Date.now(),
        }));
      } catch {
        // Falla silenciosa — datos malformados no bloquean el dashboard
      }
    };

    eventSource.onerror = () => {
      // El EventSource reintenta automáticamente la conexión al caer
      // No se necesita lógica de reconexión manual
    };

    // Limpieza: cuando el componente se desmonta, cerrar el túnel
    return () => {
      eventSource.close();
    };
  }, []);

  // ─── ESCÁNER EXCLUSIVO DE TELEMETRÍA (DESTRUIDA — mantenida como referencia) ───
  // La telemetría ahora viene incluida en el payload SSE de /api/status/stream.
  // Esta función ya no se llama.

  // ─── ESCÁNER PROFUNDO: /api/audit cada 15 segundos ───────────────────────
  // SIN CAMBIO: los datos de auditoría son históricos, no requieren tiempo real.
  // El AbortController protege contra peticiones zombie.
  const escanearAudit = useCallback(async () => {
    abortAuditRef.current?.abort();
    abortAuditRef.current = new AbortController();

    try {
      const res = await fetch('/api/audit', {
        signal: abortAuditRef.current.signal,
        cache:  'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();

      if (!json.success) return;

      // Construir lista de señales activas desde la auditoría completa
      const todasLasSenales: VitrinaSignal[] = (json.signals ?? []).map((s: any) => ({
        tradeId:    s.tradeId    || s.id || '',
        symbol:     s.symbol    || (s.payload?.symbol) || '',
        action:     s.action    || (s.payload?.action) || 'BUY',
        status:     s.status    || 'PENDING',
        confidence: s.confidence,
        entryPrice: s.entryPrice || s.payload?.entryPrice,
        stopLoss:   s.stopLoss   || s.payload?.stopLoss,
        takeProfit: s.takeProfit || s.payload?.takeProfit,
        riskAmount: s.riskAmount || s.payload?.riskAmount,
        slPips:     s.slPips     || s.payload?.slPips,
        tpPips:     s.tpPips     || s.payload?.tpPips,
        timeframe:  s.timeframe,
        strategyId: s.strategyId,
        createdAt:  s.createdAt,
        mt5Ticket:  s.mt5Ticket,
        metadata:   s.metadata || s.payload?.metadata,
      }));

      const activas = todasLasSenales.filter(s =>
        s.status === 'PENDING' || s.status === 'ACTIVE' || s.status === 'LOCKED'
      );

      // ─── FASE 1: Datos financieros reales del broker (AgenteVitalCapa7 — solo lectura) ───
      const acct = json.accountState;
      setEstado(prev => ({
        ...prev,
        senalesActivas: activas,
        audits:         json.audits ?? [],
        // Si el broker está conectado y devuelve datos reales, los usa directamente
        ...(acct?.account_balance || acct?.account_equity ? {
          balance: acct.account_balance  || acct.account_equity || prev.balance,
          profit:  acct.account_equity   > acct.account_balance
                     ? acct.account_equity - acct.account_balance
                     : prev.profit,
          loss:    acct.account_balance  > acct.account_equity
                     ? acct.account_balance - acct.account_equity
                     : prev.loss,
        } : {}),
      }));

    } catch (err: any) {
      if (err.name === 'AbortError') return;
    }
  }, []);

  // ─── CICLO DE VIDA DEL ESCÁNER DE AUDITORÍA ──────────────────────────────
  useEffect(() => {
    // Escaneo inmediato al montar
    escanearAudit();

    // Escaneo periódico de auditoría (sin cambio — 15 segundos)
    const timerAudit = setInterval(escanearAudit, 15_000);

    return () => {
      clearInterval(timerAudit);
      abortAuditRef.current?.abort();
    };
  }, [escanearAudit]);

  return estado;
}

