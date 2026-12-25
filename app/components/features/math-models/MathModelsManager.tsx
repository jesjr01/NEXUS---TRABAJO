import React from 'react';
import { Calculator, Settings, Activity, TrendingUp, TrendingDown } from 'lucide-react';
import { MathModel } from '../../../types/trading';

interface MathModelsManagerProps {
  mathModels: MathModel[];
  activateMathModel: (id: string) => void;
  setEditingMathModel: (model: MathModel) => void;
}

export function MathModelsManager({ mathModels, activateMathModel, setEditingMathModel }: MathModelsManagerProps) {
  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        <h2 className="font-display text-2xl font-medium text-white mb-6 flex items-center gap-3 relative z-10">
          <Calculator className="text-emerald-400" size={28} />
          Modelos Matemáticos (Auditoría Cruzada)
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative z-10">
          {mathModels.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center p-12 bg-black/40 border border-white/5 rounded-2xl">
              <Calculator className="text-slate-600 mb-4" size={48} />
              <h3 className="text-xl font-medium text-slate-300 mb-2">Clúster Matemático en Standby</h3>
              <p className="text-slate-500 text-center max-w-md">
                Los modelos matemáticos avanzados se encuentran inactivos. Esperando inyección y despliegue de los nuevos motores cuantitativos.
              </p>
            </div>
          ) : (
            mathModels.map((model) => (
              <div key={model.id} className={`bg-black/40 border rounded-2xl p-6 transition-all duration-300 relative overflow-hidden group
                ${model.status === 'active' ? 'border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.15)]' : 'border-white/5 hover:border-white/20'}`}>
                
                {model.status === 'active' && (
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-teal-500"></div>
                )}
                
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border
                      ${model.type === 'Oscillator' ? 'bg-teal-500/10 border-teal-500/30 text-teal-400' : 
                        model.type === 'Volatility' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 
                        model.type === 'Regime' ? 'bg-purple-500/10 border-purple-500/30 text-purple-400' :
                        model.type === 'Volume' ? 'bg-blue-500/10 border-blue-500/30 text-blue-400' :
                        'bg-green-500/10 border-green-500/30 text-green-400'}`}>
                      {model.type === 'Oscillator' ? <Activity size={20} /> : 
                       model.type === 'Volatility' ? <TrendingDown size={20} /> : 
                       model.type === 'Regime' ? <Settings size={20} /> :
                       model.type === 'Volume' ? <Activity size={20} /> :
                       <TrendingUp size={20} />}
                    </div>
                    <div>
                      <h3 className="text-white font-medium text-lg">{model.name}</h3>
                      <p className="text-xs text-slate-400 font-mono">{model.type}</p>
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded border font-mono
                    ${model.status === 'active' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 
                      'bg-slate-800 text-slate-400 border-slate-700'}`}>
                    {model.status.toUpperCase()}
                  </span>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Confianza Base</span>
                    <span className="text-emerald-400 font-mono font-bold">{model.confidence?.toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Último Cálculo</span>
                    <span className="text-slate-300 font-mono text-xs">{new Date(model.lastCalculated).toLocaleTimeString()}</span>
                  </div>
                  <div className="w-full bg-white/5 rounded-full h-1.5 mt-2">
                    <div className="bg-gradient-to-r from-emerald-500 to-teal-500 h-1.5 rounded-full" style={{ width: `${model.confidence}%` }}></div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button 
                    onClick={() => activateMathModel(model.id)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors border
                      ${model.status === 'active' 
                        ? 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10' 
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                      }`}
                  >
                    {model.status === 'active' ? 'Desactivar' : 'Activar Modelo'}
                  </button>
                  <button 
                    onClick={() => setEditingMathModel(model)}
                    className="p-2 bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                    title="Parámetros Matemáticos"
                  >
                    <Settings size={18} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
