import React from 'react';
import { Settings, X } from 'lucide-react';
import { Indicator, MathModel } from '../types/trading';

export function IndicatorModal({ 
  indicator, 
  onClose, 
  onSave, 
  updateParam 
}: { 
  indicator: Indicator, 
  onClose: () => void, 
  onSave: () => void, 
  updateParam: (id: string, name: string, val: any) => void 
}) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center p-4 border-b border-white/10 bg-white/5">
          <h3 className="text-white font-medium flex items-center gap-2">
            <Settings size={18} className="text-blue-400" />
            Configurar {indicator.name}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-4">
          {indicator.params.map((param, idx) => (
            <div key={idx}>
              <label className="block text-sm font-medium text-slate-300 mb-1">{param.name}</label>
              {param.type === 'select' ? (
                <select 
                  className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-white text-sm focus:ring-blue-500 focus:border-blue-500 outline-none"
                  value={param.value}
                  onChange={(e) => updateParam(indicator.id, param.name, e.target.value)}
                >
                  {param.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              ) : (
                <input 
                  type={param.type === 'number' ? 'number' : 'text'}
                  className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-white text-sm focus:ring-blue-500 focus:border-blue-500 outline-none"
                  value={param.value}
                  onChange={(e) => updateParam(indicator.id, param.name, param.type === 'number' ? Number(e.target.value) : e.target.value)}
                />
              )}
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-white/10 bg-black/20 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors">Cancelar</button>
          <button onClick={onSave} className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-lg shadow-blue-500/20">Guardar y Sincronizar</button>
        </div>
      </div>
    </div>
  );
}

export function MathModelModal({ 
  model, 
  onClose, 
  onSave, 
  updateParam 
}: { 
  model: MathModel, 
  onClose: () => void, 
  onSave: () => void, 
  updateParam: (id: string, name: string, val: any) => void 
}) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center p-4 border-b border-white/10 bg-white/5">
          <h3 className="text-white font-medium flex items-center gap-2">
            <Settings size={18} className="text-emerald-400" />
            Parámetros {model.name}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-4">
          {model.params.map((param, idx) => (
            <div key={idx}>
              <div className="flex justify-between mb-1">
                <label className="block text-sm font-medium text-slate-300">{param.name}</label>
                {param.type === 'number' && <span className="text-xs text-emerald-400 font-mono">{param.value}</span>}
              </div>
              <input 
                type="range"
                min={param.min} max={param.max} step={param.step}
                className="w-full accent-emerald-500"
                value={param.value}
                onChange={(e) => updateParam(model.id, param.name, Number(e.target.value))}
              />
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-white/10 bg-black/20 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors">Cancelar</button>
          <button onClick={onSave} className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-lg shadow-emerald-500/20">Guardar Cambios</button>
        </div>
      </div>
    </div>
  );
}
