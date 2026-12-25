import React from 'react';
import { ShieldAlert, FileText, Lock, Scale } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-auto mt-12 shrink-0 border-t border-white/10 bg-black/20 backdrop-blur-md rounded-t-2xl p-6 lg:p-8">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mb-8">
        <div className="md:col-span-5 space-y-4">
          <div className="flex items-center gap-2 text-indigo-400 font-display font-bold text-lg">
            <ShieldAlert size={20} />
            <span>Aviso de Riesgo Institucional</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed text-justify">
            El comercio de divisas (Forex), contratos por diferencia (CFDs) y otros instrumentos financieros apalancados conlleva un alto nivel de riesgo y puede no ser adecuado para todos los inversores. Existe la posibilidad de que sufra una pérdida igual o superior a su inversión inicial. Este sistema es una herramienta de análisis cuantitativo e inteligencia artificial diseñada exclusivamente para fines informativos y de investigación. <strong>Ninguna señal, análisis o dato provisto por este sistema constituye asesoramiento financiero, recomendación de inversión o solicitud para comprar o vender activos.</strong>
          </p>
        </div>

        <div className="md:col-span-3 space-y-4">
          <h4 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Legal & Cumplimiento</h4>
          <ul className="space-y-2 text-xs text-slate-500">
            <li>
              <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-2">
                <Scale size={14} /> Términos de Servicio
              </a>
            </li>
            <li>
              <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-2">
                <FileText size={14} /> Divulgación de Riesgos
              </a>
            </li>
            <li>
              <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-2">
                <Lock size={14} /> Política de Privacidad
              </a>
            </li>
            <li>
              <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-2">
                <ShieldAlert size={14} /> Política de Ejecución
              </a>
            </li>
          </ul>
        </div>

        <div className="md:col-span-4 space-y-4">
          <h4 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Arquitectura del Sistema</h4>
          <p className="text-xs text-slate-500 leading-relaxed text-justify">
            Este entorno opera bajo una arquitectura estricta de 9 capas. Los modelos matemáticos y de IA actúan de forma aislada y determinista. El rendimiento pasado de cualquier sistema de trading o metodología no es necesariamente indicativo de resultados futuros.
          </p>
          <div className="flex gap-2 mt-4">
            <span className="px-2 py-1 bg-white/5 border border-white/10 rounded text-[10px] text-slate-400 font-mono">SSL SECURE</span>
            <span className="px-2 py-1 bg-white/5 border border-white/10 rounded text-[10px] text-slate-400 font-mono">AES-256</span>
            <span className="px-2 py-1 bg-white/5 border border-white/10 rounded text-[10px] text-slate-400 font-mono">FIX API READY</span>
          </div>
        </div>
      </div>

      <div className="pt-6 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="text-xs text-slate-500 font-mono">
          &copy; {new Date().getFullYear()} Institutional Quantitative System. Todos los derechos reservados.
        </div>
        <div className="text-[10px] text-slate-600 font-mono">
          V 2.4.0 | BUILD 8492-PROD
        </div>
      </div>
    </footer>
  );
}
