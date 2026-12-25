import React from 'react';
import { LineChart, Upload, CheckCircle2, XCircle, Settings } from 'lucide-react';
import { Indicator } from '../../../types/trading';

interface IndicatorsManagerProps {
  indicators: Indicator[];
  toggleIndicator: (id: string) => void;
  setEditingIndicator: (ind: Indicator) => void;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isUploading: boolean;
  uploadProgress: number;
}

export function IndicatorsManager({ indicators, toggleIndicator, setEditingIndicator, handleFileUpload, isUploading, uploadProgress }: IndicatorsManagerProps) {
  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        <h2 className="font-display text-2xl font-medium text-white mb-6 flex items-center gap-3 relative z-10">
          <LineChart className="text-blue-400" size={28} />
          Integración MT5 - Indicadores
        </h2>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10">
          <div className="lg:col-span-1">
            <div className="bg-black/40 border border-dashed border-white/20 rounded-2xl p-8 text-center hover:border-blue-500/50 transition-colors group relative overflow-hidden">
              <input 
                type="file" 
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" 
                accept=".mq5,.ex5"
                onChange={handleFileUpload}
                disabled={isUploading}
              />
              <div className="w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                <Upload className="text-blue-400" size={24} />
              </div>
              <h3 className="text-white font-medium mb-2">Subir Indicador MT5</h3>
              <p className="text-sm text-slate-400 mb-4">Arrastra tu archivo .mq5 o .ex5 aquí o haz clic para explorar.</p>
              
              {isUploading && (
                <div className="w-full bg-white/5 rounded-full h-2.5 mb-2 overflow-hidden">
                  <div className="bg-gradient-to-r from-blue-500 to-purple-500 h-2.5 rounded-full transition-all duration-200" style={{ width: `${uploadProgress}%` }}></div>
                </div>
              )}
              {isUploading && <p className="text-xs text-blue-400 font-mono">Compilando e inyectando... {uploadProgress}%</p>}
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="bg-black/40 border border-white/5 rounded-2xl overflow-hidden">
              <table className="w-full text-sm text-left text-slate-400">
                <thead className="text-xs text-slate-500 uppercase bg-white/5 border-b border-white/10">
                  <tr>
                    <th className="px-6 py-4">Indicador</th>
                    <th className="px-6 py-4">Tipo</th>
                    <th className="px-6 py-4">Última Sincronización</th>
                    <th className="px-6 py-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {indicators.map((ind) => (
                    <tr key={ind.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                      <td className="px-6 py-4 font-medium text-white flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${ind.status === 'active' ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-slate-600'}`}></div>
                        {ind.name}
                      </td>
                      <td className="px-6 py-4 uppercase text-xs tracking-wider">{ind.type}</td>
                      <td className="px-6 py-4 font-mono text-xs">{new Date(ind.lastSync).toLocaleString()}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => setEditingIndicator(ind)}
                            className="p-2 text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
                            title="Configurar Parámetros"
                          >
                            <Settings size={16} />
                          </button>
                          <button 
                            onClick={() => toggleIndicator(ind.id)}
                            className={`p-2 rounded-lg transition-colors border
                              ${ind.status === 'active' 
                                ? 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20' 
                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                              }`}
                            title={ind.status === 'active' ? 'Desactivar' : 'Activar'}
                          >
                            {ind.status === 'active' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
