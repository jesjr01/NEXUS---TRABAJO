'use client';

import React, { useEffect, useState } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import {
  ShieldAlert, Cpu, LineChart, Network, ChevronRight, Lock, Activity,
  Zap, Database, Layers, Globe, BarChart3, CheckCircle2, ShieldCheck,
  Brain, Compass, Crosshair, Box, Sliders, ArrowRight, Eye, Terminal
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface LandingPageProps {
  onEnter: () => void;
}

// ─── FONDO DE PARTÍCULAS CUÁNTICAS ───────────────────────────────────────────
const QuantumGrid = () => {
  const [nodes, setNodes] = useState<any[]>([]);

  useEffect(() => {
    const generatedNodes = [...Array(24)].map(() => ({
      initialCx: `${Math.random() * 100}%`,
      initialCy: `${Math.random() * 100}%`,
      initialOpacity: Math.random() * 0.5 + 0.2,
      animateCx1: `${Math.random() * 100}%`,
      animateCx2: `${Math.random() * 100}%`,
      animateCy1: `${Math.random() * 100}%`,
      animateCy2: `${Math.random() * 100}%`,
      duration: Math.random() * 10 + 10,
    }));
    setNodes(generatedNodes);
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-25">
      <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(139, 92, 246, 0.25)" strokeWidth="1" />
          </pattern>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(139, 92, 246, 0.2)" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <rect width="100%" height="100%" fill="url(#glow)" />

        {nodes.map((node, i) => (
          <motion.circle
            key={i}
            r="2"
            fill="#a78bfa"
            initial={{ cx: node.initialCx, cy: node.initialCy, opacity: node.initialOpacity }}
            animate={{
              cx: [node.animateCx1, node.animateCx2],
              cy: [node.animateCy1, node.animateCy2],
              opacity: [0.2, 0.8, 0.2]
            }}
            transition={{ duration: node.duration, repeat: Infinity, ease: 'linear' }}
          />
        ))}
      </svg>
    </div>
  );
};

// ─── CATÁLOGO DE LAS 9 CAPAS DE LA ARQUITECTURA NEXUS ────────────────────────
const PIPELINE_LAYERS = [
  {
    num: '00',
    title: 'Recepción Vital & Sincronía',
    subtitle: 'Capa 0 — Ingesta Atómica',
    icon: Database,
    color: 'from-blue-500 to-indigo-500',
    glow: 'rgba(59, 130, 246, 0.3)',
    desc: 'Ingesta de ticks y velasconsolidadas al cierre exacto de M5. Filtro de barra viva para garantizar que solo se analicen datos consolidados sin ruido.'
  },
  {
    num: '01',
    title: 'Agrimensura del Terreno',
    subtitle: 'Capa 1 — Régimen & Sesiones',
    icon: Globe,
    color: 'from-indigo-500 to-purple-500',
    glow: 'rgba(99, 102, 241, 0.3)',
    desc: 'Medición de volatilidad intrínseca (Wilder SMMA), estado de mercado (Trending vs Chop) y clasificación estricta de ventanas de liquidez (Londres / Overlap / NY).'
  },
  {
    num: '02',
    title: 'Microestructura & Order Flow',
    subtitle: 'Capa 2 — Detección Institucional',
    icon: Activity,
    color: 'from-purple-500 to-pink-500',
    glow: 'rgba(168, 85, 247, 0.3)',
    desc: 'Desequilibrio del flujo de órdenes (OFI), trampas de liquidez, absorción pasiva y asimetría de información bancaria antes de cualquier movimiento.'
  },
  {
    num: '03',
    title: 'Dinámica de Muros de Liquidez',
    subtitle: 'Capa 3 — Geometría de Contención',
    icon: Compass,
    color: 'from-pink-500 to-rose-500',
    glow: 'rgba(236, 72, 153, 0.3)',
    desc: 'Cartografía en tiempo real de soportes, resistencias fractales y barreras de liquidez donde el precio puede rebotar o sufrir desaceleración súbita.'
  },
  {
    num: '04',
    title: 'Ensamble de Clústeres Cinéticos',
    subtitle: 'Capa 4 — Fusión Multivariada',
    icon: Layers,
    color: 'from-amber-500 to-orange-500',
    glow: 'rgba(245, 158, 11, 0.3)',
    desc: 'Sincronización de velocidad de ejecución, inercia de 20 velas (MomentumInertiaEngine) y relación Señal/Ruido (SNR) para descartar impulsos vacíos.'
  },
  {
    num: '05',
    title: 'Orquestador Cinético M5',
    subtitle: 'Capa 5 — Dinamómetro del Impacto',
    icon: Zap,
    color: 'from-teal-500 to-emerald-500',
    glow: 'rgba(20, 184, 166, 0.3)',
    desc: 'Mide la masa física del proyectil en ATR (Porra Institucional vs Martillo Retail) e incorpora filtro anti-microrebotes (<0.8 pips) con visión estructural.'
  },
  {
    num: '06',
    title: 'Cerebro Decisional (K1 / K2)',
    subtitle: 'Capa 6 — Núcleo Soberano de Ejecución',
    icon: Brain,
    color: 'from-emerald-400 to-cyan-500',
    glow: 'rgba(16, 185, 129, 0.4)',
    desc: 'El corazón de Nexus: K1 evalúa la probabilidad de dirección y K2 aplica agrimensura geométrica estricta de espacio libre y muro mínimo (1.2 pips) antes de autorizar.'
  },
  {
    num: '07',
    title: 'Guardián de Capital & Notario',
    subtitle: 'Capa 7 — Blindaje del Patrimonio',
    icon: ShieldCheck,
    color: 'from-blue-400 to-sky-500',
    glow: 'rgba(56, 189, 248, 0.3)',
    desc: 'Modulación de riesgo por tamaño de cuenta, límites fijos de Drawdown, cálculo de lotaje real y sellado de candado temporal para prevenir sobre-operativa.'
  },
  {
    num: '08',
    title: 'Ejecución Puente MetaTrader 5',
    subtitle: 'Capa 8 — Despacho al Broker',
    icon: Terminal,
    color: 'from-violet-500 to-indigo-600',
    glow: 'rgba(139, 92, 246, 0.3)',
    desc: 'Protocolo de alta velocidad con el Asesor Experto en MT5. Validación de llenado en broker XM, confirmación bidireccional y autopsia forense instantánea.'
  }
];

export function LandingPage({ onEnter }: LandingPageProps) {
  const { isAuthenticated, login } = useAuth();
  const { scrollYProgress } = useScroll();
  const yPos = useTransform(scrollYProgress, [0, 1], [0, -200]);
  const opacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

  const [activeLayer, setActiveLayer] = useState(6); // Capa 6 por defecto

  const handleProductionEnter = () => {
    if (isAuthenticated) {
      onEnter();
    } else {
      login();
    }
  };

  const selectedLayer = PIPELINE_LAYERS[activeLayer];

  return (
    <div className="min-h-screen bg-[#030305] text-slate-200 font-sans selection:bg-purple-500/30 overflow-x-hidden">

      {/* ── NAVBAR ── */}
      <nav className="fixed top-0 w-full z-50 border-b border-white/5 bg-black/50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 via-purple-600 to-emerald-500 flex items-center justify-center shadow-[0_0_20px_rgba(139,92,246,0.4)] overflow-hidden">
              <Network className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-lg tracking-tight text-white block leading-none">
                NEXUS <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-emerald-400 font-normal">QUANTUM ENGINE</span>
              </span>
              <span className="text-[10px] font-mono text-slate-500 tracking-wider uppercase">Institutional Scalping Core</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={handleProductionEnter}
              className="flex items-center gap-2 px-5 py-2 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)]"
            >
              <Lock className="w-3.5 h-3.5" />
              {isAuthenticated ? 'ENTRAR A PRODUCCIÓN' : 'ACCESO INSTITUCIONAL'}
            </button>
          </div>
        </div>
      </nav>

      {/* ── HERO SECTION ── */}
      <main className="relative pt-32 pb-20 lg:pt-44 lg:pb-28 overflow-hidden min-h-screen flex items-center">
        <QuantumGrid />

        {/* Glowing Orbs */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[850px] h-[850px] bg-purple-600/15 rounded-full blur-[140px] pointer-events-none animate-pulse"></div>
        <div className="absolute top-10 right-10 w-[600px] h-[600px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="absolute bottom-10 left-10 w-[500px] h-[500px] bg-emerald-600/10 rounded-full blur-[120px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-6 relative z-10 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">

            {/* Texto Hero */}
            <motion.div style={{ y: yPos, opacity }} className="max-w-2xl">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-purple-300 mb-8 backdrop-blur-sm"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.8)]"></span>
                NÚCLEO SOBERANO ACTIVO · EURUSD M5 SCALPING
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.1 }}
                className="text-5xl lg:text-7xl font-display font-bold tracking-tighter text-white mb-6 leading-[1.08]"
              >
                Inteligencia <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-blue-400 to-emerald-400">
                  Cuántica
                </span> para <br />
                Trading Institucional
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className="text-base lg:text-lg text-slate-400 mb-10 leading-relaxed font-light"
              >
                El primer motor de ejecución con <strong className="text-slate-200">arquitectura desacoplada de 9 capas</strong>, arbitraje cinético, filtro geométrico de muros y toma de decisiones determinista en M5. Cero azar, solo espacio matemático real.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.3 }}
                className="flex flex-col sm:flex-row items-center gap-4"
              >
                <button
                  onClick={handleProductionEnter}
                  className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-purple-600 via-blue-600 to-emerald-600 text-white font-bold text-sm tracking-wide hover:scale-105 transition-all shadow-[0_0_30px_rgba(139,92,246,0.35)] flex items-center justify-center gap-2 group"
                >
                  {isAuthenticated ? 'INGRESAR AL PANEL OPERATIVO' : 'ACCEDER AL TERMINAL INSTITUCIONAL'}
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </motion.div>
            </motion.div>

            {/* Gráfico Vectorial Interactivo & Stats */}
            <motion.div
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 1, delay: 0.4 }}
              className="relative hidden lg:block"
            >
              <div className="relative w-full aspect-square max-w-[550px] mx-auto">
                <svg viewBox="0 0 400 400" className="w-full h-full drop-shadow-[0_0_40px_rgba(139,92,246,0.25)]">
                  {/* Núcleo Central K1/K2 */}
                  <motion.circle
                    cx="200" cy="200" r="50"
                    fill="none" stroke="url(#coreGrad)" strokeWidth="2"
                    animate={{ scale: [1, 1.08, 1], rotate: 360 }}
                    transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                  />
                  <motion.circle
                    cx="200" cy="200" r="38"
                    fill="rgba(139, 92, 246, 0.15)" stroke="#a78bfa" strokeWidth="1"
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <text x="200" y="196" fill="#ffffff" fontSize="12" fontFamily="monospace" fontWeight="bold" textAnchor="middle">CAPA 6</text>
                  <text x="200" y="210" fill="#10b981" fontSize="9" fontFamily="monospace" textAnchor="middle">K1 + K2</text>

                  {/* Órbita 1: Cinética & Filtros */}
                  <motion.circle cx="200" cy="200" r="110" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="4 4" />
                  <motion.g animate={{ rotate: 360 }} transition={{ duration: 22, repeat: Infinity, ease: 'linear' }} style={{ transformOrigin: '200px 200px' }}>
                    <circle cx="200" cy="90" r="8" fill="#3b82f6" />
                    <circle cx="200" cy="90" r="16" fill="rgba(59, 130, 246, 0.25)" />
                  </motion.g>

                  {/* Órbita 2: Microestructura & Muros */}
                  <motion.circle cx="200" cy="200" r="160" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                  <motion.g animate={{ rotate: -360 }} transition={{ duration: 32, repeat: Infinity, ease: 'linear' }} style={{ transformOrigin: '200px 200px' }}>
                    <circle cx="40" cy="200" r="7" fill="#10b981" />
                    <circle cx="40" cy="200" r="14" fill="rgba(16, 185, 129, 0.25)" />
                    <circle cx="360" cy="200" r="7" fill="#8b5cf6" />
                  </motion.g>

                  {/* Rayos Conectores */}
                  <motion.path
                    d="M 200 162 L 200 90 M 162 200 L 40 200 M 238 200 L 360 200"
                    stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="2 2"
                    animate={{ opacity: [0.2, 0.8, 0.2] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  />

                  <defs>
                    <linearGradient id="coreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#8b5cf6" />
                      <stop offset="50%" stopColor="#3b82f6" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                </svg>

                {/* Tarjetas Flotantes con Datos Reales */}
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute top-6 right-6 bg-black/70 backdrop-blur-md border border-white/10 p-3.5 rounded-2xl shadow-xl"
                >
                  <div className="text-[10px] text-slate-400 font-mono mb-0.5 uppercase tracking-wider">Espacio Muro K2</div>
                  <div className="text-xl font-bold text-emerald-400 font-mono">≥ 1.2 <span className="text-xs text-slate-400">pips</span></div>
                  <div className="text-[9px] text-slate-500 font-mono mt-0.5">Piso dinámico adaptativo</div>
                </motion.div>

                <motion.div
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
                  className="absolute bottom-12 left-2 bg-black/70 backdrop-blur-md border border-white/10 p-3.5 rounded-2xl shadow-xl"
                >
                  <div className="text-[10px] text-slate-400 font-mono mb-0.5 uppercase tracking-wider">Filtro de Ruido C5</div>
                  <div className="text-xl font-bold text-blue-400 font-mono">&lt; 0.8 <span className="text-xs text-slate-400">pips</span></div>
                  <div className="text-[9px] text-slate-500 font-mono mt-0.5">Consulta inercia 20 velas</div>
                </motion.div>
              </div>
            </motion.div>

          </div>
        </div>
      </main>

      {/* ── CINTILLO TICKER DINÁMICO ── */}
      <div className="w-full bg-purple-950/20 border-y border-purple-500/20 py-3 overflow-hidden flex whitespace-nowrap">
        <motion.div
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
          className="flex gap-12 items-center text-xs font-mono text-purple-300/70"
        >
          {[...Array(2)].map((_, i) => (
            <React.Fragment key={i}>
              <span className="flex items-center gap-2"><Brain size={14} className="text-purple-400" /> CEREBRO K1/K2 CONVICCIÓN & GEOMETRÍA</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Database size={14} className="text-blue-400" /> ARQUITECTURA DE 9 CAPAS DETERMINISTA</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Zap size={14} className="text-emerald-400" /> ANÁLISIS DE VELA M5 CONSOLIDADA</span>
              <span>•</span>
              <span className="flex items-center gap-2"><ShieldAlert size={14} className="text-amber-400" /> GESTIÓN DE RIESGO INSTITUCIONAL & NOTARIO</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Globe size={14} className="text-cyan-400" /> SINCRONÍA DE SESIÓN LONDRES / OVERLAP</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Box size={14} className="text-rose-400" /> BÚNKER DE TICKETS INMUTABLES</span>
              <span>•</span>
            </React.Fragment>
          ))}
        </motion.div>
      </div>

      {/* ── SECCIÓN ESTRELLA: EL CEREBRO DECISIONAL SOBERANO (CAPA 6) ── */}
      <section className="py-24 relative z-10 bg-black/40 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-400 mb-4">
              <Brain size={14} /> CAPA 6 — EL NÚCLEO INTELIGENTE
            </div>
            <h2 className="text-3xl lg:text-5xl font-display font-bold text-white mb-4">
              El Cerebro Decisional Soberano
            </h2>
            <p className="text-slate-400 max-w-2xl mx-auto text-sm lg:text-base">
              Nexus no entra ciegamente al mercado. Una señal solo se ejecuta si supera el consenso dual de <strong className="text-white">Convicción Predictiva (K1)</strong> y <strong className="text-white">Agrimensura Geométrica (K2)</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">

            {/* Tarjeta Neurona K1 */}
            <div className="bg-gradient-to-b from-purple-950/20 to-black border border-purple-500/20 p-8 rounded-3xl relative overflow-hidden flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center">
                    <Crosshair className="w-6 h-6 text-purple-400" />
                  </div>
                  <span className="text-xs font-mono text-purple-400 bg-purple-500/10 px-3 py-1 rounded-full border border-purple-500/20 font-bold">
                    NEURONA K1: CONVICCIÓN
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-white mb-3">Evaluación Probabilística de Dirección</h3>
                <p className="text-slate-400 text-sm leading-relaxed mb-6">
                  K1 calcula la dirección óptima (BUY / SELL) evaluando la inercia acumulada en 20 velas y la microestructura del flujo. Exige un umbral mínimo de convicción institucional antes de proponer cualquier orden.
                </p>
              </div>
              <div className="p-4 bg-black/40 rounded-2xl border border-white/5 space-y-2 font-mono text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Convicción mínima requerida:</span>
                  <span className="text-purple-400 font-bold">≥ 55%</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Inercia evaluada:</span>
                  <span className="text-slate-200">20 Velas M5 (100 min)</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Filtro de agotamiento:</span>
                  <span className="text-emerald-400">Activo (Tolerancia Cero)</span>
                </div>
              </div>
            </div>

            {/* Tarjeta Filtro Geométrico K2 */}
            <div className="bg-gradient-to-b from-emerald-950/20 to-black border border-emerald-500/20 p-8 rounded-3xl relative overflow-hidden flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                    <Compass className="w-6 h-6 text-emerald-400" />
                  </div>
                  <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 font-bold">
                    FILTRO K2: GEOMETRÍA
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-white mb-3">Agrimensura de Espacio Libre & Muros</h3>
                <p className="text-slate-400 text-sm leading-relaxed mb-6">
                  Aunque K1 tenga 90% de convicción, K2 tiene poder de veto absoluto. Si hay un soporte o resistencia a menos de <strong className="text-emerald-300">1.2 pips</strong>, o el Take Profit no cabe antes del muro, la orden se rechaza inmediatamente para proteger el capital.
                </p>
              </div>
              <div className="p-4 bg-black/40 rounded-2xl border border-white/5 space-y-2 font-mono text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Espacio mínimo hacia el muro:</span>
                  <span className="text-emerald-400 font-bold">1.2 Pips</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Mecánica de Take Profit:</span>
                  <span className="text-slate-200">Piso Dinámico Adaptativo</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Buffer de protección:</span>
                  <span className="text-cyan-400">Corte antes de la pared</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── SECCIÓN INTERACTIVA: EL RECORRIDO DE LAS 9 CAPAS ── */}
      <section className="py-28 relative z-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-5xl font-display font-bold text-white mb-4">
              Arquitectura Determinista de 9 Capas
            </h2>
            <p className="text-slate-400 max-w-2xl mx-auto text-sm lg:text-base">
              Flujo unidireccional estricto. Cada capa resuelve una función matemática aislada sin contaminación de datos ni fuga de información.
            </p>
          </div>

          {/* Selector Interactivo de Capas */}
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 mb-8">
            {PIPELINE_LAYERS.map((layer, idx) => {
              const isSelected = activeLayer === idx;
              return (
                <button
                  key={layer.num}
                  onClick={() => setActiveLayer(idx)}
                  className={`p-3 rounded-2xl border text-center transition-all flex flex-col items-center gap-1.5 ${
                    isSelected
                      ? 'bg-white/10 border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.3)] scale-105'
                      : 'bg-black/30 border-white/5 hover:border-white/20 hover:bg-white/5 opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className="text-[10px] font-mono text-slate-500 font-bold">CAPA</span>
                  <span className={`text-base font-bold font-mono ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                    {layer.num}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tarjeta de Detalle de la Capa Seleccionada */}
          <motion.div
            key={selectedLayer.num}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="bg-gradient-to-br from-white/[0.04] to-transparent border border-white/10 rounded-3xl p-8 lg:p-10 relative overflow-hidden backdrop-blur-xl"
          >
            <div
              className="absolute top-0 right-0 w-80 h-80 rounded-full blur-[100px] pointer-events-none opacity-20"
              style={{ backgroundColor: selectedLayer.glow }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center relative z-10">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-r ${selectedLayer.color} flex items-center justify-center shadow-lg`}>
                    <selectedLayer.icon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <span className="text-xs font-mono text-purple-400 font-bold uppercase tracking-wider block">
                      {selectedLayer.subtitle}
                    </span>
                    <h3 className="text-2xl lg:text-3xl font-display font-bold text-white">
                      {selectedLayer.title}
                    </h3>
                  </div>
                </div>

                <p className="text-slate-300 text-base leading-relaxed mb-6 font-light">
                  {selectedLayer.desc}
                </p>

                <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20 w-fit">
                  <CheckCircle2 size={14} /> Tolerancia Cero a datos corruptos · Fail-Closed
                </div>
              </div>

              {/* Indicador Numérico Visual */}
              <div className="flex flex-col items-center justify-center p-6 bg-black/40 rounded-2xl border border-white/5 text-center">
                <span className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-1">Capa Activa</span>
                <span className="text-6xl font-display font-bold text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-500">
                  {selectedLayer.num}
                </span>
                <span className="text-[11px] text-slate-400 font-mono mt-2">Pipeline Nexus EURUSD</span>
              </div>
            </div>
          </motion.div>

        </div>
      </section>

      {/* ── BÚNKER DE TICKETS & AUDITORÍA FORENSE ── */}
      <section className="py-24 relative z-10 bg-black/50 border-y border-white/5">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs font-mono text-blue-400 mb-6">
                <ShieldCheck size={14} /> TRANSPARENCIA FORENSE TOTAL
              </div>
              <h2 className="text-3xl lg:text-5xl font-display font-bold text-white mb-6 leading-tight">
                Caja Negra Inmutable & Búnker de Tickets
              </h2>
              <p className="text-slate-400 text-base mb-6 leading-relaxed">
                Cada intención de la inteligencia artificial y cada confirmación de llenado de MetaTrader 5 queda sellada en disco como un <strong className="text-white">ticket criptográfico inmutable</strong>.
              </p>
              <ul className="space-y-3 font-mono text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  Trazabilidad absoluta: <span className="text-indigo-400 font-bold">Trace ID</span> (Nexus) ↔ <span className="text-amber-400 font-bold">Ticket MT5</span> (Broker).
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  Escritura asíncrona desacoplada mediante worker dedicado. Cero retraso en trading.
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  Salud de Scalping aislada con cero contagio de otros estilos operativos.
                </li>
              </ul>
            </div>

            {/* Simulación Visual de un Ticket */}
            <div className="bg-[#080d1a] border border-white/10 rounded-3xl p-6 font-mono text-xs text-slate-400 shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/5">
                <span className="text-slate-500 uppercase tracking-widest text-[10px]">Autopsia Forense de Registro</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30 font-bold">VERIFICADO</span>
              </div>
              <div className="space-y-2 text-[11px]">
                <div className="flex justify-between"><span className="text-slate-500">Trace ID:</span><span className="text-indigo-400">TRACE-C6-EURUSD-M5-000012</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Par / Timeframe:</span><span className="text-white font-bold">EURUSD · M5 (Scalping)</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Dirección K1:</span><span className="text-rose-400 font-bold">SELL (Convicción 61%)</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Espacio Geométrico K2:</span><span className="text-emerald-400">1.30 pips (Aprobado)</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Sesión Horaria:</span><span className="text-amber-300">LONDON_NY_OVERLAP</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Ticket MT5 Broker:</span><span className="text-slate-200">#10849201 (XM Global)</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CALL TO ACTION FINAL ── */}
      <section className="py-24 relative z-10 border-t border-white/5 bg-gradient-to-b from-black to-purple-950/20">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-4xl lg:text-5xl font-display font-bold text-white mb-6">
            ¿Listo para el Nivel Institucional?
          </h2>
          <p className="text-slate-400 mb-10 max-w-xl mx-auto text-base">
            Conecte su terminal MetaTrader 5 y opere con un cerebro algorítmico determinista de 9 capas.
          </p>
          <button
            onClick={handleProductionEnter}
            className="px-10 py-5 rounded-full bg-white text-black font-bold tracking-wide hover:scale-105 transition-transform shadow-[0_0_50px_rgba(255,255,255,0.25)] flex items-center gap-3 mx-auto"
          >
            INICIAR PLATAFORMA EN PRODUCCIÓN
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

    </div>
  );
}
export default LandingPage;
