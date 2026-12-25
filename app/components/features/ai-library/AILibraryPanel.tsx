import React from 'react';
import { Database, Network, Folder } from 'lucide-react';

export function AILibraryPanel() {
  return (
    <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-2xl">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-white/10">
        <Database className="text-purple-400" size={24} />
        <div>
          <h2 className="font-display text-lg font-medium text-white">Librería IA (Sistema 3)</h2>
          <p className="text-xs text-slate-400 font-mono">Repositorio independiente de modelos de Inteligencia Artificial</p>
        </div>
      </div>
      
      <div className="space-y-2">
        <div className="mb-4">
          <div className="flex items-center gap-2 py-2 px-3 bg-white/[0.03] border border-white/5 rounded-lg cursor-pointer hover:bg-white/[0.05] transition-colors">
            <Folder size={18} className="text-purple-400" />
            <span className="font-display font-medium text-white">Redes Neuronales</span>
            <span className="ml-auto text-xs bg-black/50 px-2 py-0.5 rounded-full text-slate-400">0</span>
          </div>
          <div className="mt-2 ml-2 border-l border-white/10 pl-4 py-2 text-xs text-slate-500">
            No hay modelos IA registrados actualmente.
          </div>
        </div>
      </div>
    </div>
  );
}
