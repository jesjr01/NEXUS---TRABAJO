'use client';

import React, { useState } from 'react';
import { useTradingEngine } from './hooks/useTradingEngineV2';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { Dashboard } from './components/features/dashboard/Dashboard';
import { IndicatorsManager } from './components/features/mt5/IndicatorsManager';

import { AIDashboard } from './components/features/ai-dashboard/AIDashboard';
import { AILibraryPanel } from './components/features/ai-library/AILibraryPanel';
import { Guides } from './components/features/guides/Guides';
import { SettingsManager } from './components/features/settings/SettingsManager';
import { IndicatorModal, MathModelModal } from './components/Modals';
import { ProfileDrawer } from './components/features/profile/ProfileDrawer';
import { EnvironmentGateway } from './components/EnvironmentGateway';
import { LandingPage } from './components/landing/LandingPage';
import { Guides2 } from './components/features/guides/Guides2';
import { AuditDashboard } from './components/features/audit/AuditDashboard';
import { BlackboxDashboard } from './components/features/caja-negra/BlackboxDashboard';
import { AdminDashboard } from './components/features/admin/AdminDashboard';
import { MarketHours } from './components/features/market-hours/MarketHours';
import { BottomNav } from './components/layout/BottomNav';
import { Footer } from './components/layout/Footer';
import { RiskManagementDashboard } from './components/features/risk-management/RiskManagementDashboard';
import { RiskProvider } from './context/RiskContext';

import Image from 'next/image';

function MainApp({ onExit }: { onExit?: () => void }) {
  const [activeView, setActiveView] = useState('dashboard');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [language, setLanguage] = useState<'es' | 'en'>('es');
  
  const engine = useTradingEngine();

  return (
    <div className="h-full w-full bg-transparent text-slate-200 font-sans selection:bg-purple-500/30 flex overflow-hidden">
      <Sidebar activeView={activeView} setActiveView={setActiveView} envMode="production" language={language} />

      <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-20 lg:pb-0">
        {/* ERR-12 FIX: Imagen decorativa sin priority (es 2% opacidad, no LCP).
            style garantiza color de fondo si la imagen externa falla. */}
        <div className="absolute inset-0 z-[-1] opacity-[0.02] pointer-events-none" aria-hidden="true" style={{ backgroundColor: '#020617' }}>
          <Image 
            src="https://images.unsplash.com/photo-1639322537228-f710d846310a?auto=format&fit=crop&q=80"
            alt=""
            fill
            className="object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
        
        <Topbar 
          isSimulating={engine.isSimulating} 
          setIsSimulating={engine.setIsSimulating} 
          addLog={engine.addLog} 
          config={engine.config} 
          setConfig={engine.setConfig} 
          onProfileClick={() => setIsProfileOpen(true)}
          envMode="production"
          onExit={onExit}
          language={language}
          setLanguage={setLanguage}
        />

        <div className="flex-1 overflow-y-auto p-4 lg:p-6 relative z-0 custom-scrollbar flex flex-col">
          {activeView === 'market-hours' && (
            <MarketHours />
          )}

          {activeView === 'dashboard' && (
            <Dashboard 
              envMode="production"
              language={language}
            />
          )}

          {activeView === 'risk-management' && (
            <RiskManagementDashboard envMode="production" />
          )}



          {activeView === 'dashboard_ai' && (
            <AIDashboard />
          )}

          {activeView === 'library_ai' && (
            <AILibraryPanel />
          )}

          {activeView === 'audit' && (
            <AuditDashboard />
          )}

          {activeView === 'caja_negra' && (
            <BlackboxDashboard />
          )}

          {activeView === 'settings' && <SettingsManager clearSignals={engine.clearSignals} />}

          {activeView === 'guides' && <Guides envMode="production" />}



          {activeView === 'guides_2' && <Guides2 />}

          {activeView === 'admin' && <AdminDashboard />}

          <Footer />
        </div>

        {/* Modals */}
        {engine.editingIndicator && (
          <IndicatorModal 
            indicator={engine.editingIndicator} 
            onClose={() => engine.setEditingIndicator(null)} 
            onSave={engine.saveIndicatorParams} 
            updateParam={engine.updateIndicatorParam} 
          />
        )}

        {engine.editingMathModel && (
          <MathModelModal 
            model={engine.editingMathModel} 
            onClose={() => engine.setEditingMathModel(null)} 
            onSave={engine.saveMathModelParams} 
            updateParam={engine.updateMathModelParam} 
          />
        )}
      </main>

      {/* Global Overlays */}
      <BottomNav activeView={activeView} setActiveView={setActiveView} envMode="production" setEnvMode={() => {}} />
      <ProfileDrawer 
        isOpen={isProfileOpen} 
        onClose={() => setIsProfileOpen(false)} 
        onNavigate={(view) => {
          setActiveView(view);
          setIsProfileOpen(false);
        }}
      />
    </div>
  );
}

export default function TradingEngine() {
  const [view, setView] = useState<'landing' | 'platform'>('landing');

  if (view === 'landing') {
    return <LandingPage onEnter={() => setView('platform')} />;
  }

  return (
    <EnvironmentGateway initialMode={'production'} onExit={() => setView('landing')}>
      {() => (
        <RiskProvider>
          <MainApp onExit={() => setView('landing')} />
        </RiskProvider>
      )}
    </EnvironmentGateway>
  );
}
