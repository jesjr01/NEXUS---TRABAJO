'use client';
import React from 'react';
import { useIndicatorState, CustomIndicator } from './IndicatorStateProvider';
import { Trash2, Power, FileCode, Cpu, ShieldCheck, Clock, Layers } from 'lucide-react';

export function IndicatorRegistry() {
  const { state, toggleCustomIndicatorStatus, deleteCustomIndicator } = useIndicatorState();
  const activeCount = state.customIndicators.filter(i => i.status === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="text-purple-400" size={18} />
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Registro de Indicadores</h3>
        </div>
        <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/5">
          <span className="text-[10px] text-slate-500 uppercase font-mono tracking-widest">Activos</span>
          <span className={`text-xs font-bold ${activeCount >= 3 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {activeCount}/3
          </span>
        </div>
      </div>

      {state.customIndicators.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-white/5 border border-white/5 rounded-2xl text-center">
          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 border border-white/5">
            <FileCode className="text-slate-600" size={32} />
          </div>
          <h4 className="text-lg font-medium text-slate-300 mb-2">Registro Vacío</h4>
          <p className="text-sm text-slate-500 max-w-xs">Sube tus indicadores personalizados o scripts MT5 para comenzar el análisis.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {state.customIndicators.map((indicator: CustomIndicator) => (
            <div 
              key={indicator.id} 
              className={`p-4 rounded-2xl border transition-all duration-300 ${
                indicator.status === 'active' 
                  ? 'bg-purple-500/10 border-purple-500/30' 
                  : 'bg-white/5 border-white/5 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    indicator.type === 'compiled' ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    {indicator.type === 'compiled' ? <Cpu size={20} /> : <FileCode size={20} />}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{indicator.name}</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500 uppercase tracking-tighter">{indicator.filename}</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-white/5 rounded text-slate-400">v{indicator.version}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => toggleCustomIndicatorStatus(indicator.id)}
                    className={`p-2 rounded-xl transition-all ${
                      indicator.status === 'active' 
                        ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
                        : 'bg-white/5 text-slate-500 hover:text-white'
                    }`}
                  >
                    <Power size={18} />
                  </button>
                  <button 
                    onClick={() => deleteCustomIndicator(indicator.id)}
                    className="p-2 bg-white/5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="text-emerald-400" size={12} />
                  <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest truncate">{indicator.signature}</span>
                </div>
                <div className="flex items-center gap-2 justify-end">
                  <Clock className="text-slate-500" size={12} />
                  <span className="text-[10px] text-slate-500 uppercase tracking-widest">{new Date(indicator.uploadDate).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeCount >= 3 && (
        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-3 text-amber-400 text-[10px] uppercase tracking-widest font-bold">
          <ShieldCheck size={16} />
          Límite de indicadores activos alcanzado (3/3)
        </div>
      )}
    </div>
  );
}
