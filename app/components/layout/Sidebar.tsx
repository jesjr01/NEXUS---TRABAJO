import React, { useState, useEffect } from 'react';
import { LayoutDashboard, LineChart, BrainCircuit, Calculator, Settings, BookOpen, Activity, ShieldCheck, FlaskConical, Database, Globe, Menu, ShieldAlert, Archive } from 'lucide-react';
import Image from 'next/image';

interface SidebarProps {
  activeView: string;
  setActiveView: (view: string) => void;
  envMode: 'production' | 'sandbox';
  language?: 'es' | 'en';
}

export function Sidebar({ activeView, setActiveView, envMode, language = 'es' }: SidebarProps) {
  // Cerrada/colapsada por defecto
  const [isCollapsed, setIsCollapsed] = useState(true);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsCollapsed(true);
      }
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const t = {
    es: {
      expand: "Expandir",
      collapse: "Contraer",
      globalInfo: "Información Global",
      marketHours: "Horario de Operación",
      mathEngines: "MOTORES MATEMÁTICOS (Sistema 1)",
      dashboard: "Dashboard",
      riskManagement: "Gestión de Riesgo",
      modelLibrary: "Librería de Modelos",
      audit: "Auditoría",
      guides: "Guías y Manuales",
      settings: "Configuración",
      system2: "Sistema 2",
      indicators: "Indicadores",
      settings2: "Configuración 2",
      guides2: "Guías y Manuales 2",
      aiSystem: "SISTEMA IA (Sistema 3)",
      aiDashboard: "Dashboard IA",
      aiLibrary: "Librería IA",
      realOperation: "Operación Real",
      activeSimulation: "Simulación Activa",
      systemStatus: "Estado del Sistema",
      latency: "Latencia MT5:",
      local: "(Local)",
      blackbox: "Caja Negra Forense"
    },
    en: {
      expand: "Expand",
      collapse: "Collapse",
      globalInfo: "Global Information",
      marketHours: "Market Hours",
      mathEngines: "MATH ENGINES (System 1)",
      dashboard: "Dashboard",
      riskManagement: "Risk Management",
      modelLibrary: "Model Library",
      audit: "Audit",
      guides: "Guides & Manuals",
      settings: "Settings",
      system2: "System 2",
      indicators: "Indicators",
      settings2: "Settings 2",
      guides2: "Guides & Manuals 2",
      aiSystem: "AI SYSTEM (System 3)",
      aiDashboard: "AI Dashboard",
      aiLibrary: "AI Library",
      realOperation: "Live Operation",
      activeSimulation: "Active Simulation",
      systemStatus: "System Status",
      latency: "MT5 Latency:",
      local: "(Local)",
      blackbox: "Forensic Blackbox"
    }
  };

  const l = t[language];

  return (
    <aside className={`hidden lg:flex ${isCollapsed ? 'w-20' : 'w-64'} transition-all duration-300 ease-in-out bg-black/40 border-r border-white/5 backdrop-blur-xl flex-col z-20 relative shrink-0`}>
      <div className={`p-4 border-b border-white/5 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
        {!isCollapsed && (
          <div className="flex items-center gap-3 overflow-hidden">
            <div className={`relative w-10 h-10 shrink-0 rounded-xl flex items-center justify-center shadow-lg border border-white/10 overflow-hidden ${
              envMode === 'production' 
                ? 'bg-gradient-to-br from-emerald-600 to-teal-600 shadow-emerald-500/20' 
                : 'bg-gradient-to-br from-indigo-600 to-purple-600 shadow-indigo-500/20'
            }`}>
              <div>
                {envMode === 'production' ? <ShieldCheck className="text-white" size={20} /> : <FlaskConical className="text-white" size={20} />}
              </div>
            </div>
            <div className="whitespace-nowrap">
              <h1 className="font-display font-bold text-xl tracking-tight text-white leading-tight">NEXUS<br/><span className="text-[12px] font-normal text-slate-400">MARKET ENGINE</span></h1>
            </div>
          </div>
        )}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          title={isCollapsed ? l.expand : l.collapse}
        >
          <Menu size={20} />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-2 overflow-y-auto custom-scrollbar overflow-x-hidden">
        <div className="mb-6">
          {!isCollapsed && <p className="px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 whitespace-nowrap">{l.globalInfo}</p>}
          <NavItem 
            icon={<Globe size={18} />} 
            label={l.marketHours} 
            active={activeView === 'market-hours'} 
            onClick={() => setActiveView('market-hours')}
            isCollapsed={isCollapsed}
          />
        </div>

        <div className="mb-6">
          {!isCollapsed && <p className="px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 whitespace-nowrap">{l.mathEngines}</p>}
          <NavItem 
            icon={<LayoutDashboard size={18} />} 
            label={l.dashboard} 
            active={activeView === 'dashboard'} 
            onClick={() => setActiveView('dashboard')}
            isCollapsed={isCollapsed}
          />
          <NavItem 
            icon={<ShieldAlert size={18} />} 
            label={l.riskManagement} 
            active={activeView === 'risk-management'} 
            onClick={() => setActiveView('risk-management')}
            isCollapsed={isCollapsed}
          />

          <NavItem 
            icon={<ShieldCheck size={18} />} 
            label={l.audit} 
            active={activeView === 'audit'} 
            onClick={() => setActiveView('audit')}
            isCollapsed={isCollapsed}
          />
          <NavItem 
            icon={<Archive size={18} />} 
            label={l.blackbox} 
            active={activeView === 'caja_negra'} 
            onClick={() => setActiveView('caja_negra')}
            isCollapsed={isCollapsed}
          />
          <NavItem 
            icon={<BookOpen size={18} />} 
            label={l.guides} 
            active={activeView === 'guides'} 
            onClick={() => setActiveView('guides')}
            isCollapsed={isCollapsed}
          />
          <NavItem 
            icon={<Settings size={18} />} 
            label={l.settings} 
            active={activeView === 'settings'} 
            onClick={() => setActiveView('settings')}
            isCollapsed={isCollapsed}
          />
        </div>

        <div className="mb-6">
          {!isCollapsed && <p className="px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 whitespace-nowrap">{l.aiSystem}</p>}
          <NavItem 
            icon={<BrainCircuit size={18} />} 
            label={l.aiDashboard} 
            active={activeView === 'dashboard_ai'} 
            onClick={() => setActiveView('dashboard_ai')}
            isCollapsed={isCollapsed}
          />
          <NavItem 
            icon={<Database size={18} />} 
            label={l.aiLibrary} 
            active={activeView === 'library_ai'} 
            onClick={() => setActiveView('library_ai')}
            isCollapsed={isCollapsed}
          />
        </div>
      </nav>

      <div className="p-3 border-t border-white/5">
        <div className={`rounded-xl ${isCollapsed ? 'p-2 flex justify-center' : 'p-4'} border border-white/5 ${
          envMode === 'production' ? 'bg-gradient-to-r from-emerald-500/10 to-teal-500/10' : 'bg-gradient-to-r from-indigo-500/10 to-purple-500/10'
        }`}>
          {isCollapsed ? (
            <span className="flex h-3 w-3 relative" title={envMode === 'production' ? l.realOperation : l.activeSimulation}>
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${envMode === 'production' ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
              <span className={`relative inline-flex rounded-full h-3 w-3 ${envMode === 'production' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </span>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-slate-400 whitespace-nowrap">{l.systemStatus}</span>
                <span className="flex h-2 w-2 relative shrink-0">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${envMode === 'production' ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${envMode === 'production' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                </span>
              </div>
              <p className={`text-sm font-medium whitespace-nowrap ${envMode === 'production' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {envMode === 'production' ? l.realOperation : l.activeSimulation}
              </p>
              <p className="text-[10px] text-slate-500 mt-1 whitespace-nowrap">{l.latency} {envMode === 'production' ? '12ms' : `0ms ${l.local}`}</p>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

function NavItem({ icon, label, active = false, onClick, isCollapsed }: { icon: React.ReactNode, label: string, active?: boolean, onClick?: () => void, isCollapsed?: boolean }) {
  return (
    <button 
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`w-full flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-lg transition-colors text-sm font-medium
      ${active 
        ? 'bg-white/10 text-white shadow-sm border border-white/5' 
        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
      }`}
    >
      <span className="shrink-0">{icon}</span>
      {!isCollapsed && <span className="whitespace-nowrap">{label}</span>}
    </button>
  );
}
