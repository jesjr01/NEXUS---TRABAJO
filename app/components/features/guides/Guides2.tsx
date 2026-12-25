import React from 'react';
import { LineChart, Terminal, Cpu } from 'lucide-react';

export function Guides2() {
  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <main className="max-w-4xl mx-auto">
        <div className="mb-8 text-center">
          <h1 className="font-display text-4xl font-bold text-white mb-4 tracking-tight">Manual Operativo: Sistema 2</h1>
          <p className="text-slate-400 text-lg">Guía exclusiva para el Motor de Indicadores y Conexión MT5</p>
        </div>

        <div className="space-y-8">
          {/* 1. INDICADORES MT5 */}
          <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
            <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/20 to-blue-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
                <LineChart size={24} className="text-indigo-400" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-medium text-white">Gestión de Indicadores</h3>
                <p className="text-sm text-indigo-300/70">Administración de algoritmos clásicos y scripts MQL5.</p>
              </div>
            </div>
            
            <div className="space-y-4 text-sm text-slate-300 relative z-10">
              <p className="leading-relaxed">
                El Sistema 2 está dedicado exclusivamente al análisis técnico tradicional y la inyección de código en MetaTrader 5. Está completamente aislado del motor de Inteligencia Artificial.
              </p>
              <ul className="list-disc pl-5 space-y-2 text-slate-400">
                <li><strong className="text-white">Carga de Scripts:</strong> Arrastra archivos .mq5 o .ex5 al panel para inyectarlos en el entorno virtual.</li>
                <li><strong className="text-white">Parámetros Dinámicos:</strong> Modifica variables como períodos, desviaciones y multiplicadores en tiempo real.</li>
                <li><strong className="text-white">Aislamiento de Señales:</strong> Las señales generadas aquí no alimentan a la IA, sirven como confirmación visual y técnica independiente.</li>
              </ul>
            </div>
          </section>

          {/* 2. ARQUITECTURA MT5 */}
          <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-slate-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
            <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-500/20 to-gray-500/20 border border-slate-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(148,163,184,0.2)]">
                <Terminal size={24} className="text-slate-400" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-medium text-white">Arquitectura de Conexión</h3>
                <p className="text-sm text-slate-300/70">Protocolo de comunicación con la terminal.</p>
              </div>
            </div>
            
            <div className="space-y-4 text-sm text-slate-300 relative z-10">
              <p className="leading-relaxed">
                La conexión se realiza mediante un puente de WebSockets simulado en el entorno Sandbox, y mediante un túnel seguro en el entorno de Producción.
              </p>
              <div className="bg-black/40 border border-white/5 rounded-xl p-5 font-mono text-xs text-slate-400">
                <p className="text-emerald-400 mb-2">{`// Flujo de Inyección MQL5`}</p>
                <p>1. Usuario sube archivo .mq5</p>
                <p>2. Parser extrae variables externas (input)</p>
                <p>3. Interfaz genera controles UI dinámicos</p>
                <p>4. Al modificar UI -&gt; Envío de payload JSON a MT5</p>
                <p>5. MT5 actualiza el indicador en el gráfico activo</p>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
