'use client';
import React, { ReactNode } from 'react';

export function IndicatorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="flex flex-col gap-2 border-b border-white/5 pb-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-display font-bold text-white tracking-tight">Sistema de Análisis por Indicadores</h2>
            <p className="text-sm text-slate-400 font-medium">Plataforma Cuantixa — Módulo Independiente v1.0</p>
          </div>
          <div className="px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-[10px] text-purple-400 font-mono uppercase tracking-widest">
            Módulo Autónomo
          </div>
        </div>
      </header>
      
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {children}
      </main>
    </div>
  );
}
