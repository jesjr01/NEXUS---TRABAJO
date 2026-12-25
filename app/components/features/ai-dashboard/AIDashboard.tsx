import React from 'react';
import { BrainCircuit, Zap, Network, Database } from 'lucide-react';

export function AIDashboard() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-display text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            <BrainCircuit className="text-purple-400" size={32} />
            Dashboard IA (Sistema 3)
          </h1>
          <p className="text-slate-400 mt-2">Plataforma independiente para modelos de Inteligencia Artificial.</p>
        </div>
      </div>

      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-xl">
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-white/10">
          <Zap className="text-yellow-400" size={24} />
          <div>
            <h2 className="font-display text-lg font-medium text-white">Estado del Motor IA</h2>
            <p className="text-xs text-slate-400 font-mono">Preparado para integración de futuros modelos propios</p>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-black/40 border border-white/5 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[200px]">
            <Network className="text-slate-500 mb-4" size={32} />
            <h3 className="text-slate-300 font-medium mb-2">Redes Neuronales</h3>
            <p className="text-xs text-slate-500">Módulo en preparación para modelos LSTM y Transformers.</p>
          </div>
          <div className="bg-black/40 border border-white/5 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[200px]">
            <Database className="text-slate-500 mb-4" size={32} />
            <h3 className="text-slate-300 font-medium mb-2">Procesamiento de Datos</h3>
            <p className="text-xs text-slate-500">Pipeline independiente para entrenamiento y validación.</p>
          </div>
          <div className="bg-black/40 border border-white/5 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[200px]">
            <BrainCircuit className="text-slate-500 mb-4" size={32} />
            <h3 className="text-slate-300 font-medium mb-2">Inferencia en Tiempo Real</h3>
            <p className="text-xs text-slate-500">Motor de ejecución aislado del sistema matemático.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
