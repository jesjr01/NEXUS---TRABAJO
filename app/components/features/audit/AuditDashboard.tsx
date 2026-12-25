'use client';
import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, RefreshCw, TrendingUp, Target, BarChart3, Percent } from 'lucide-react';
import { ExecutionAuditPanel } from './ExecutionAuditPanel';
import { AuditValidationEngine } from '../../../services/trading/audit/AuditValidationEngine';

// Interfaz local aislada para reemplazar la dependencia del backend
interface ComputedMetrics {
  netProfit: number;
  winRate: number;
  profitFactor: number;
  totalCommission: number;
  totalSwap: number;
  trades: number;
  expectancy: number;
}

const fmt$ = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);

export function AuditDashboard() {
  const [showResetModal, setShowResetModal] = useState(false);
  const [metrics, setMetrics] = useState<ComputedMetrics | null>(null);

  useEffect(() => {
    // ── Conexión limpia vía SSE ──────────────────────────────────────────────
    const engine = AuditValidationEngine.getInstance();
    
    const refresh = () => {
      const data = engine.getComputedMetrics();
      if (data) {
        setMetrics(data as unknown as ComputedMetrics); // Casteo estructural a la interfaz local
      }
    };

    // Primera carga
    refresh();
    
    // Escuchar actualizaciones SSE. (El Motor ahora procesa pasivamente por stream)
    // El motor actualiza sus datos en tiempo real, conectamos un pequeño timer UI de repintado 
    // ligero a la RAM, NO a la API (0 impacto de red)
    const timer = setInterval(refresh, 2000); 
    
    return () => clearInterval(timer);
  }, []);

  const handleReset = async () => {
    try {
      const res = await fetch('/api/audit', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        window.location.reload();
      }
    } catch (err) {
      console.error('[AUDIT RESET] Error al reiniciar auditoría:', err);
    } finally {
      setShowResetModal(false);
    }
  };

  const kpis = [
    {
      label: 'Neto Real Total',
      value: metrics ? fmt$(metrics.netProfit ?? 0) : '—',
      color: metrics && (metrics.netProfit ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400',
      icon: TrendingUp,
      sub: metrics ? `${metrics.trades ?? 0} operaciones` : '',
    },
    {
      label: 'WinRate Global',
      value: metrics ? `${(metrics.winRate ?? 0).toFixed(1)}%` : '—',
      color: metrics && (metrics.winRate ?? 0) >= 55 ? 'text-emerald-400' : metrics && (metrics.winRate ?? 0) >= 45 ? 'text-amber-400' : 'text-red-400',
      icon: Target,
      sub: metrics ? `Expectancy: ${fmt$(metrics.expectancy ?? 0)}/trade` : '',
    },
    {
      label: 'Profit Factor',
      value: metrics ? (metrics.profitFactor ?? 0).toFixed(2) : '—',
      color: metrics && (metrics.profitFactor ?? 0) >= 1.5 ? 'text-emerald-400' : metrics && (metrics.profitFactor ?? 0) >= 1 ? 'text-amber-400' : 'text-red-400',
      icon: BarChart3,
      sub: metrics && (metrics.profitFactor ?? 0) >= 1.5 ? '✓ Sistema viable' : metrics && (metrics.profitFactor ?? 0) >= 1 ? '⚠ Mejorar edge' : '✗ Revisar sistema',
    },
    {
      label: 'Costo Broker',
      value: metrics ? fmt$(Math.abs(metrics.totalCommission ?? 0) + Math.abs(metrics.totalSwap ?? 0)) : '—',
      color: 'text-slate-300',
      icon: Percent,
      sub: metrics ? `Com: ${fmt$(metrics.totalCommission ?? 0)} | Swap: ${fmt$(metrics.totalSwap ?? 0)}` : '',
    },
  ];

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="font-display text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            <ShieldCheck className="text-emerald-400" size={32} />
            Auditoría Cuántica NEXUS
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            Datos reales del Búnker MT5 · Solo lectura · Capa 8 aislada
          </p>
        </div>
        <button
          onClick={() => setShowResetModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/20 transition-colors font-bold text-sm"
        >
          <RefreshCw size={14} />
          RESET AUDIT
        </button>
      </div>

      {/* KPI Cards globales */}
      {metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {kpis.map((k, i) => (
            <div key={i} className="bg-white/[0.02] border border-white/10 rounded-xl p-4">
              <div className="flex items-center gap-2 text-slate-500 text-xs uppercase tracking-wider mb-2">
                <k.icon size={12} />{k.label}
              </div>
              <div className={`text-2xl font-bold font-mono ${k.color}`}>{k.value}</div>
              {k.sub && <div className="text-xs text-slate-500 mt-1">{k.sub}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-red-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 text-center">
              <AlertTriangle size={48} className="text-red-500 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-white mb-2">ATENCIÓN: REINICIO DE AUDITORÍA</h3>
              <p className="text-slate-400 text-sm mb-6">
                Esta acción eliminará todos los tickets obsoletos del Búnker físico y reiniciará las métricas a cero (0 trades, $0.00 PnL).
              </p>
              <div className="flex justify-center gap-4">
                <button onClick={() => setShowResetModal(false)}
                  className="px-6 py-2 rounded-lg bg-white/5 text-white hover:bg-white/10 transition-colors font-medium">
                  Cancelar
                </button>
                <button onClick={handleReset}
                  className="px-6 py-2 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors font-bold shadow-[0_0_15px_rgba(239,68,68,0.5)]">
                  Confirmar Reinicio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Panel principal */}
      <ExecutionAuditPanel />
    </div>
  );
}
