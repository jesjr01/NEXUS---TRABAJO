import React, { useState } from 'react';
import { LayoutDashboard, Database, LineChart, Menu, X, Globe, ShieldCheck, BookOpen, Settings, Lock, FlaskConical, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { EnvMode } from '../EnvironmentGateway';

interface BottomNavProps {
  activeView: string;
  setActiveView: (view: string) => void;
  envMode: EnvMode;
  setEnvMode: (mode: EnvMode) => void;
}

export function BottomNav({ activeView, setActiveView, envMode, setEnvMode }: BottomNavProps) {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { isAuthenticated, login } = useAuth();

  const handleNav = (view: string) => {
    setActiveView(view);
    setIsSheetOpen(false);
  };

  const handleToggleEnv = (mode: EnvMode) => {
    if (mode === envMode) return;
    
    if (mode === 'production' && !isAuthenticated) {
      login();
      return;
    }
    setEnvMode(mode);
  };

  return (
    <>
      {/* Bottom Navigation Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-black/80 backdrop-blur-xl border-t border-white/10 z-50 px-2 py-2 flex justify-between items-center pb-6">
        <div className="flex items-center gap-1">
          <NavItem 
            icon={<LayoutDashboard size={20} />} 
            label="Dashboard" 
            active={activeView === 'dashboard'} 
            onClick={() => handleNav('dashboard')} 
          />
          <NavItem 
            icon={<Database size={20} />} 
            label="Librería" 
            active={activeView === 'library'} 
            onClick={() => handleNav('library')} 
          />
        </div>
        
        <div className="w-px h-8 bg-white/20 mx-1 shrink-0"></div>
        
        <div className="flex items-center gap-1">
          <NavItem 
            icon={<Globe size={20} />} 
            label="Horario" 
            active={activeView === 'market-hours'} 
            onClick={() => handleNav('market-hours')} 
          />
        </div>
        
        <div className="w-px h-8 bg-white/20 mx-1 shrink-0"></div>
        
        <div className="flex items-center gap-1">
          <NavItem 
            icon={<LineChart size={20} />} 
            label="Indicadores" 
            active={activeView === 'indicators'} 
            onClick={() => handleNav('indicators')} 
          />
          <button 
            onClick={() => setIsSheetOpen(true)}
            className={`flex flex-col items-center justify-center p-2 rounded-lg transition-colors ${isSheetOpen ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <Menu size={20} />
            <span className="text-[10px] mt-1 font-medium">Menú</span>
          </button>
        </div>
      </div>

      {/* Bottom Sheet Overlay */}
      <AnimatePresence>
        {isSheetOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSheetOpen(false)}
              className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="lg:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-white/10 z-[70] rounded-t-2xl max-h-[80vh] flex flex-col"
            >
              <div className="p-4 border-b border-white/5 flex justify-between items-center shrink-0">
                <h2 className="text-lg font-bold text-white">Menú Principal</h2>
                <button onClick={() => setIsSheetOpen(false)} className="p-2 bg-white/5 rounded-full text-slate-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-4 overflow-y-auto custom-scrollbar flex-1 pb-24">
                <div className="mb-6">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Entorno</p>
                  <div className="flex bg-black/40 border border-white/10 rounded-xl p-1">
                    <button
                      onClick={() => handleToggleEnv('production')}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
                        envMode === 'production' 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      <Lock className="w-4 h-4" />
                      {isAuthenticated ? 'Production' : 'Google Auth'}
                    </button>
                    <button
                      onClick={() => handleToggleEnv('sandbox')}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
                        envMode === 'sandbox' 
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      <FlaskConical className="w-4 h-4" />
                      Sandbox
                    </button>
                  </div>
                </div>

                <div className="mb-6">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Información Global</p>
                  <SheetItem icon={<Globe size={18} />} label="Horario de Operación" active={activeView === 'market-hours'} onClick={() => handleNav('market-hours')} />
                </div>

                <div className="mb-6">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">MOTORES MATEMÁTICOS (Sistema 1)</p>
                  <SheetItem icon={<LayoutDashboard size={18} />} label="Dashboard" active={activeView === 'dashboard'} onClick={() => handleNav('dashboard')} />
                  <SheetItem icon={<ShieldAlert size={18} />} label="Gestión de Riesgo" active={activeView === 'risk-management'} onClick={() => handleNav('risk-management')} />
                  <SheetItem icon={<Database size={18} />} label="Librería de Modelos" active={activeView === 'library'} onClick={() => handleNav('library')} />
                  <SheetItem icon={<ShieldCheck size={18} />} label="Auditoría" active={activeView === 'audit'} onClick={() => handleNav('audit')} />
                  <SheetItem icon={<BookOpen size={18} />} label="Guías y Manuales" active={activeView === 'guides'} onClick={() => handleNav('guides')} />
                  <SheetItem icon={<Settings size={18} />} label="Configuración" active={activeView === 'settings'} onClick={() => handleNav('settings')} />
                </div>

                <div className="mb-6">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Sistema 2</p>
                  <SheetItem icon={<LineChart size={18} />} label="Indicadores" active={activeView === 'indicators'} onClick={() => handleNav('indicators')} />
                  <SheetItem icon={<Settings size={18} />} label="Configuración 2" active={activeView === 'settings_2'} onClick={() => handleNav('settings_2')} />
                  <SheetItem icon={<BookOpen size={18} />} label="Guías y Manuales 2" active={activeView === 'guides_2'} onClick={() => handleNav('guides_2')} />
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center justify-center p-2 rounded-lg transition-colors ${active ? 'text-purple-400' : 'text-slate-400 hover:text-slate-200'}`}
    >
      {icon}
      <span className="text-[10px] mt-1 font-medium">{label}</span>
    </button>
  );
}

function SheetItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-medium mb-1
      ${active 
        ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' 
        : 'text-slate-300 hover:text-white hover:bg-white/5'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
