import React, { useState, useEffect } from 'react';
import { Target, Activity, CheckCircle2, TrendingUp, TrendingDown, Clock, XCircle, DollarSign, BarChart3 } from 'lucide-react';
import { AuditValidationEngine, SignalLifecycle, SignalMetrics } from '../../../services/trading/audit/AuditValidationEngine';

export function SignalQualityPanel() {
  const [signals, setSignals] = useState<SignalLifecycle[]>([]);
  const [metrics, setMetrics] = useState<SignalMetrics | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    const engine = AuditValidationEngine.getInstance();
    
    const updateData = () => {
      setSignals(engine.getAllSignals().sort((a, b) => b.openedAt - a.openedAt));
      setMetrics(engine.getSignalMetrics());
    };

    updateData();
    const interval = setInterval(updateData, 2000); // Poll for updates

    return () => clearInterval(interval);
  }, []);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

  const formatPercent = (value: number) => {
    return `${value.toFixed(2)}%`;
  };

  const totalPages = Math.max(1, Math.ceil(signals.length / itemsPerPage));
  const paginatedSignals = signals.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight flex items-center gap-3">
            <Target className="text-blue-400" size={28} />
            Signal Quality (CAPA 7)
          </h2>
          <p className="text-slate-400 mt-2">Evaluación de rentabilidad estimada basada en señales generadas.</p>
        </div>
      </div>

      {/* Estimated Capital Tracking */}
      {metrics && (
        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-xl">
          <h3 className="font-display text-xl font-medium text-white mb-6 flex items-center gap-2">
            <BarChart3 className="text-blue-400" size={20} />
            Estimated Capital Tracking
          </h3>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Net Estimated</div>
              <div className={`text-2xl font-bold font-mono ${metrics.netEstimated >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {formatCurrency(metrics.netEstimated)}
              </div>
            </div>
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Win Rate Estimado</div>
              <div className="text-2xl font-bold text-blue-400 font-mono">
                {formatPercent(metrics.winRate)}
              </div>
            </div>
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Total Profit Estimado</div>
              <div className="text-2xl font-bold text-emerald-400 font-mono">
                +{formatCurrency(metrics.estimatedProfit)}
              </div>
            </div>
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Total Loss Estimado</div>
              <div className="text-2xl font-bold text-red-400 font-mono">
                -{formatCurrency(metrics.estimatedLoss)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Signal Lifecycle Tracking */}
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-xl">
        <h3 className="font-display text-xl font-medium text-white mb-6 flex items-center gap-2">
          <Activity className="text-blue-400" size={20} />
          Signal Lifecycle Tracking
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-slate-400">
            <thead className="text-xs text-slate-500 uppercase bg-black/40 border-b border-white/10">
              <tr>
                <th className="px-4 py-3 rounded-tl-lg">Signal ID</th>
                <th className="px-4 py-3">Symbol</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Lots</th>
                <th className="px-4 py-3">Open Price</th>
                <th className="px-4 py-3">SL / TP</th>
                <th className="px-4 py-3">Pips</th>
                <th className="px-4 py-3">Estimated Profit</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody>
              {signals.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No signals tracked yet.
                  </td>
                </tr>
              ) : (
                paginatedSignals.map((signal) => (
                  <tr key={signal.signalId} className="border-b border-white/5 hover:bg-white/10 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-white">{signal.signalId}</td>
                    <td className="px-4 py-3 font-bold text-slate-300">{signal.symbol}</td>
                    <td className="px-4 py-3">
                      <span className={`flex items-center gap-1 ${signal.status === 'PENDING' ? 'text-blue-400' : signal.status === 'LOCKED' ? 'text-amber-400' : signal.status === 'EXECUTED' ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {signal.status === 'PENDING' || signal.status === 'LOCKED' ? <Activity size={14} className="animate-pulse" /> : <CheckCircle2 size={14} />}
                        {signal.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">-</td>
                    <td className="px-4 py-3 font-mono text-xs">{(signal.entry || signal.openPrice || 0).toFixed(5)}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="flex flex-col">
                        <span className="text-red-400">SL: {signal.stopLoss ? signal.stopLoss.toFixed(5) : 'MISSING'}</span>
                        <span className="text-emerald-400">TP: {signal.takeProfit ? signal.takeProfit.toFixed(5) : 'MISSING'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <span className="text-slate-500">-</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {signal.profit !== undefined ? (
                        <span className={signal.profit > 0 ? 'text-emerald-400' : signal.profit < 0 ? 'text-red-400' : 'text-slate-400'}>
                          {signal.profit > 0 ? '+' : ''}{formatCurrency(signal.profit)}
                        </span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {signal.result === 'WIN' ? (
                        <span className="text-emerald-400 font-bold flex items-center gap-1"><CheckCircle2 size={14}/> WIN</span>
                      ) : signal.result === 'LOSS' ? (
                        <span className="text-red-400 font-bold flex items-center gap-1"><XCircle size={14}/> LOSS</span>
                      ) : signal.result === 'BREAK-EVEN' ? (
                        <span className="text-yellow-400 font-bold flex items-center gap-1">B-EVEN</span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center mt-4 px-2 border-t border-white/5 pt-4">
          <span className="text-xs text-slate-500">
            Mostrando {signals.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} - {Math.min(currentPage * itemsPerPage, signals.length)} de {signals.length} señales
          </span>
          <div className="flex gap-2">
            <button 
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed rounded text-xs text-slate-300 transition-colors"
            >
              Anterior
            </button>
            <span className="px-3 py-1 text-xs text-slate-400 font-mono bg-black/40 rounded">
              {currentPage} / {totalPages}
            </span>
            <button 
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed rounded text-xs text-slate-300 transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}