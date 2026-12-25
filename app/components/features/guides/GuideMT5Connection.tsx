'use client';

import React, { useState } from 'react';
import {
  Plug, Terminal, CheckCircle2, AlertTriangle, Download,
  Settings2, ChevronRight, Wifi, FileCode2, Edit3, Save, X,
  MonitorCheck, BookOpen, Cpu, ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// ──────────────────────────────────────────────────────
//  STEP DATA — editable by creator in UI
// ──────────────────────────────────────────────────────

const INITIAL_STEPS: Step[] = [
  {
    id: 1,
    title: 'Requisitos Previos',
    color: 'blue',
    icon: 'check',
    content: `Antes de iniciar la conexión, asegúrate de tener instalado:

• MetaTrader 5 (MT5) — versión 5.0 o superior
• El archivo del Bot/EA proporcionado (archivo .ex5 o .mq5)
• Conexión a internet estable
• El servidor de la plataforma Nexus en ejecución (npm run dev o servidor de producción)

El bot actúa como puente entre MT5 y el servidor Nexus. Sin él en MT5, las señales no se ejecutarán.`,
    imageCaption: '',
  },
  {
    id: 2,
    title: 'Instalar el Bot en MetaTrader 5',
    color: 'indigo',
    icon: 'terminal',
    content: `1. Abre MetaTrader 5 en tu computadora.

2. En el menú superior, ve a: Archivo → Abrir carpeta de datos.

3. Se abrirá el explorador de Windows en la carpeta de datos de MT5.

4. Copia el archivo del Bot (.ex5 o .mq5) en la carpeta:
   MQL5 → Experts

5. Vuelve a MetaTrader 5 y en el panel "Navegador" (izquierda), haz clic derecho sobre "Asesores Expertos" → Actualizar.

6. Deberías ver el Bot de Nexus aparecer en la lista.`,
    imageCaption: 'Vista del Navegador de MT5 con el Expert Advisor instalado',
  },
  {
    id: 3,
    title: 'Activar el Trading Automático',
    color: 'emerald',
    icon: 'wifi',
    content: `Antes de adjuntar el bot, asegúrate de que MT5 tiene el trading automático activado:

1. En la barra de herramientas de MT5, localiza el botón "Trading Automático" (ícono de un semáforo o play).

2. Haz clic para activarlo — debe aparecer en verde.

3. Si el botón está en rojo o gris, el bot no podrá ejecutar órdenes incluso si está adjuntado.

⚠ IMPORTANTE: Sin este paso, el bot se ejecuta pero no puede operar. Es el error más común.`,
    imageCaption: 'Botón "Trading Automático" en la barra superior de MT5 — debe estar en VERDE',
  },
  {
    id: 4,
    title: 'Adjuntar el Bot al Gráfico',
    color: 'cyan',
    icon: 'cpu',
    content: `1. Abre en MT5 el gráfico del par de divisas que deseas operar (ej. EURUSD).

2. En el panel "Navegador", expande "Asesores Expertos".

3. Arrastra el Bot de Nexus al gráfico abierto (o haz doble clic sobre él).

4. Se abrirá una ventana de configuración del EA con tres pestañas:
   — Común
   — Entradas (Inputs)
   — Dependencias

5. En la pestaña "Común", asegúrate de marcar:
   ✅ Permitir trading en vivo
   ✅ Permitir importaciones de DLL (si aplica)

6. En la pestaña "Entradas", configura la URL del servidor Nexus:
   SERVER_URL = http://localhost:3001  (en local)
   SERVER_URL = https://tu-dominio.com  (en producción)

7. Haz clic en "Aceptar".`,
    imageCaption: 'Ventana de configuración del EA — pestaña Entradas con la URL del servidor Nexus',
  },
  {
    id: 5,
    title: 'Verificar la Conexión',
    color: 'purple',
    icon: 'monitor',
    content: `Una vez adjuntado el bot al gráfico:

1. En la parte superior derecha del gráfico de MT5, debe aparecer el nombre del bot con una carita sonriente (😊). Si aparece con una carita triste (😔), hay un error de configuración.

2. En la pestaña "Expertos" de la terminal inferior de MT5, verás los logs del bot. Busca mensajes como:
   ✅ [NEXUS] Conexión establecida con servidor
   ✅ [NEXUS] Escuchando señales en EURUSD

3. En la plataforma Nexus (esta web), ve al Dashboard. En la consola de sistema, deberías ver:
   ✅ [MT5 CONNECTED] Bot activo — EURUSD / M5

4. Si los logs muestran errores de conexión, verifica que:
   — El servidor Nexus esté corriendo
   — La URL en las Entradas del bot sea correcta
   — El firewall no esté bloqueando el puerto 3001`,
    imageCaption: 'Terminal inferior de MT5 — pestaña Expertos mostrando los logs de conexión del bot',
  },
  {
    id: 6,
    title: 'Configurar la Gestión de Riesgo',
    color: 'amber',
    icon: 'shield',
    content: `Con el bot conectado, configura la Gestión de Riesgo en Nexus:

1. En esta plataforma, navega a "Gestión de Riesgo" en el menú lateral.

2. Configura:
   — Capital Base: Tu saldo real de la cuenta MT5
   — Mercados Activos: Solo los pares que tienes abiertos en MT5
   — Estilo de Ejecución: SCALPING, INTRADAY o SWING según tu estrategia

3. Activa el Master Switch (botón grande en la parte superior).

4. El sistema pedirá confirmación. Una vez activado:
   — Las señales generadas por el motor matemático se enviarán automáticamente al bot en MT5
   — El bot ejecutará las órdenes con el Stop Loss y Take Profit calculados

⚠ NUNCA actives el Master Switch sin haber configurado el Capital Base y los Mercados. El sistema lo bloqueará por seguridad.`,
    imageCaption: 'Panel de Gestión de Riesgo con Master Switch activado y mercados configurados',
  },
  {
    id: 7,
    title: 'Monitoreo en Producción',
    color: 'rose',
    icon: 'monitor',
    content: `Una vez todo está operativo:

Dashboard → Panel de Señales Activas
Aquí verás en tiempo real las oportunidades de trading que el motor matemático aprueba y envía al bot.

Dashboard → Consola del Sistema
Muestra los logs de todo: conexión MT5, señales enviadas, confirmaciones de ejecución.

Auditoría → Panel de Ejecuciones
Registro completo de todas las órdenes ejecutadas con su resultado (WIN/LOSS), precio de entrada, SL y TP.

Recomendaciones operativas:
• Mantén MT5 abierto y conectado a internet durante toda la sesión de trading
• No cierres manualmente operaciones que el bot abrió a menos que sea emergencia
• Si detectas pérdidas fuera de lo normal, usa el Master Switch para detener el sistema inmediatamente
• Revisa la Auditoría diariamente para analizar el rendimiento`,
    imageCaption: '',
  },
];

// ──────────────────────────────────────────────────────
//  TYPES
// ──────────────────────────────────────────────────────

interface Step {
  id: number;
  title: string;
  color: string;
  icon: string;
  content: string;
  imageCaption: string;
}

// ──────────────────────────────────────────────────────
//  ICON MAP
// ──────────────────────────────────────────────────────

const colorMap: Record<string, string> = {
  blue:   'from-blue-500/20 to-cyan-500/20 border-blue-500/30 text-blue-400 shadow-blue-500/20',
  indigo: 'from-indigo-500/20 to-blue-500/20 border-indigo-500/30 text-indigo-400 shadow-indigo-500/20',
  emerald:'from-emerald-500/20 to-teal-500/20 border-emerald-500/30 text-emerald-400 shadow-emerald-500/20',
  cyan:   'from-cyan-500/20 to-blue-500/20 border-cyan-500/30 text-cyan-400 shadow-cyan-500/20',
  purple: 'from-purple-500/20 to-fuchsia-500/20 border-purple-500/30 text-purple-400 shadow-purple-500/20',
  amber:  'from-amber-500/20 to-orange-500/20 border-amber-500/30 text-amber-400 shadow-amber-500/20',
  rose:   'from-rose-500/20 to-pink-500/20 border-rose-500/30 text-rose-400 shadow-rose-500/20',
};

function StepIcon({ icon, colorClass }: { icon: string; colorClass: string }) {
  const cls = `w-6 h-6 ${colorClass.split(' ').find(c => c.startsWith('text-'))}`;
  switch (icon) {
    case 'check':   return <CheckCircle2 className={cls} />;
    case 'terminal':return <Terminal className={cls} />;
    case 'wifi':    return <Wifi className={cls} />;
    case 'cpu':     return <Cpu className={cls} />;
    case 'monitor': return <MonitorCheck className={cls} />;
    case 'shield':  return <ShieldCheck className={cls} />;
    default:        return <BookOpen className={cls} />;
  }
}

// ──────────────────────────────────────────────────────
//  CREATOR EDIT MODAL
// ──────────────────────────────────────────────────────

function EditStepModal({
  step, onSave, onClose,
}: {
  step: Step;
  onSave: (updated: Step) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(step);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Edit3 className="text-amber-400" size={18} />
            <h3 className="font-bold text-white">Editar Paso {step.id}</h3>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="text-xs text-slate-400 uppercase tracking-widest mb-1 block">Título del Paso</label>
            <input
              value={draft.title}
              onChange={e => setDraft({ ...draft, title: e.target.value })}
              className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-amber-500/50"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 uppercase tracking-widest mb-1 block">
              Contenido (texto plano, con saltos de línea)
            </label>
            <textarea
              rows={12}
              value={draft.content}
              onChange={e => setDraft({ ...draft, content: e.target.value })}
              className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-500/50 resize-none"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 uppercase tracking-widest mb-1 block">
              Descripción de imagen (para cuando subas la imagen)
            </label>
            <input
              value={draft.imageCaption}
              onChange={e => setDraft({ ...draft, imageCaption: e.target.value })}
              placeholder="Ej: Pantalla de configuración del EA en MT5"
              className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-amber-500/50"
            />
          </div>
        </div>

        <div className="flex gap-3 p-5 border-t border-white/10">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl font-bold text-slate-400 bg-white/5 hover:bg-white/10 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={() => { onSave(draft); onClose(); }}
            className="flex-1 py-2.5 rounded-xl font-bold text-white bg-amber-600 hover:bg-amber-500 transition-colors flex items-center justify-center gap-2"
          >
            <Save size={16} /> Guardar Cambios
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ──────────────────────────────────────────────────────
//  MAIN COMPONENT
// ──────────────────────────────────────────────────────

export function GuideMT5Connection({ isCreator = false }: { isCreator?: boolean }) {
  const [steps, setSteps] = useState<Step[]>(INITIAL_STEPS);
  const [activeStep, setActiveStep] = useState(1);
  const [editingStep, setEditingStep] = useState<Step | null>(null);

  const currentStep = steps.find(s => s.id === activeStep)!;
  const colorClass = colorMap[currentStep.color] || colorMap.blue;

  const handleSaveStep = (updated: Step) => {
    setSteps(prev => prev.map(s => s.id === updated.id ? updated : s));
  };

  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <main className="max-w-5xl mx-auto">

        {/* HEADER */}
        <div className="mb-8 text-center relative">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-4">
            <Plug size={14} />
            Manual de Conexión — MetaTrader 5
          </div>
          <h1 className="font-display text-4xl font-bold text-white mb-3 tracking-tight">
            Guía de Conexión MT5
          </h1>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            Proceso completo paso a paso para conectar tu terminal MetaTrader 5 con el motor Nexus.
          </p>

          {/* DOWNLOAD BUTTON */}
          <div className="flex justify-center mt-5">
            <a
              href="/downloads/nexus-mt5-bot.ex5"
              download
              className="inline-flex items-center gap-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold px-6 py-3 rounded-xl transition-all duration-300 shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/40 hover:scale-[1.02] active:scale-95"
            >
              <Download size={18} />
              Descargar Bot MT5 — Aquí
            </a>
          </div>

          {/* CREATOR ACTIONS */}
          {isCreator && (
            <div className="mt-4 flex justify-center">
              <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs px-4 py-2 rounded-lg">
                <Edit3 size={12} />
                Modo Creador — Haz clic en el ícono ✏️ de cada paso para editar
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          {/* STEP LIST — LEFT COLUMN */}
          <div className="lg:col-span-4 space-y-2">
            {steps.map((step, idx) => {
              const cc = colorMap[step.color] || colorMap.blue;
              const isActive = step.id === activeStep;
              const textColor = cc.split(' ').find(c => c.startsWith('text-')) || 'text-white';
              return (
                <div key={step.id} className="relative group">
                  {/* Step select button — never has children that are buttons */}
                  <button
                    onClick={() => setActiveStep(step.id)}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all duration-200 flex items-center gap-3 ${
                      isActive
                        ? 'bg-white/[0.05] border-white/20 shadow-sm'
                        : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04] hover:border-white/10'
                    } ${isCreator ? 'pr-10' : ''}`}
                  >
                    <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${cc.split(' ').slice(0,2).join(' ')} border ${cc.split(' ')[2]} flex items-center justify-center shrink-0 text-xs font-bold ${textColor}`}>
                      {idx + 1}
                    </div>
                    <span className={`text-sm font-medium flex-1 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`}>
                      {step.title}
                    </span>
                    {isActive && <ChevronRight size={14} className="text-slate-500 shrink-0" />}
                  </button>

                  {/* Creator edit btn — sibling of step button, NOT a child */}
                  {isCreator && (
                    <button
                      onClick={() => setEditingStep(step)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1.5 rounded bg-amber-500/20 text-amber-400 hover:bg-amber-500/40 transition-all z-10"
                      title="Editar este paso"
                    >
                      <Edit3 size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* STEP CONTENT — RIGHT COLUMN */}
          <div className="lg:col-span-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStep}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.25 }}
                className="bg-white/[0.02] border border-white/10 rounded-2xl overflow-hidden backdrop-blur-xl"
              >
                {/* STEP HEADER */}
                <div className="p-6 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colorClass.split(' ').slice(0,2).join(' ')} border ${colorClass.split(' ')[2]} flex items-center justify-center shrink-0 shadow-[0_0_15px] ${colorClass.split(' ').find(c => c.startsWith('shadow-'))}`}>
                      <StepIcon icon={currentStep.icon} colorClass={colorClass} />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 uppercase tracking-widest mb-0.5">Paso {currentStep.id} de {steps.length}</p>
                      <h3 className="text-xl font-bold text-white">{currentStep.title}</h3>
                    </div>
                  </div>

                  {/* CREATOR EDIT BUTTON IN HEADER */}
                  {isCreator && (
                    <button
                      onClick={() => setEditingStep(currentStep)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold hover:bg-amber-500/20 transition-colors"
                    >
                      <Edit3 size={14} />
                      Editar
                    </button>
                  )}
                </div>

                {/* STEP BODY */}
                <div className="p-6 space-y-6">
                  {/* CONTENT */}
                  <div className="whitespace-pre-line text-slate-300 text-sm leading-relaxed">
                    {currentStep.content}
                  </div>

                  {/* IMAGE PLACEHOLDER */}
                  {currentStep.imageCaption && (
                    <div className="rounded-xl border border-white/10 overflow-hidden bg-black/40">
                      <div className="aspect-video flex flex-col items-center justify-center text-slate-600 gap-3 border-b border-white/5 bg-gradient-to-br from-white/[0.01] to-transparent">
                        {isCreator ? (
                          <>
                            <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center">
                              <FileCode2 className="text-amber-400" size={22} />
                            </div>
                            <p className="text-amber-400/70 text-xs text-center px-4">
                              [Zona para imagen] — Sube la imagen aquí desde la sección de archivos
                            </p>
                          </>
                        ) : (
                          <>
                            <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center">
                              <Settings2 className="text-slate-600" size={22} />
                            </div>
                            <p className="text-slate-600 text-xs text-center px-4">
                              Imagen de referencia
                            </p>
                          </>
                        )}
                      </div>
                      <div className="p-3 text-center">
                        <p className="text-xs text-slate-500 italic">{currentStep.imageCaption}</p>
                      </div>
                    </div>
                  )}

                  {/* NAVIGATION */}
                  <div className="flex justify-between items-center pt-4 border-t border-white/10">
                    <button
                      disabled={activeStep === 1}
                      onClick={() => setActiveStep(s => Math.max(1, s - 1))}
                      className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      ← Anterior
                    </button>
                    <span className="text-xs text-slate-600">{activeStep} / {steps.length}</span>
                    <button
                      disabled={activeStep === steps.length}
                      onClick={() => setActiveStep(s => Math.min(steps.length, s + 1))}
                      className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* QUICK REFERENCE */}
        <div className="mt-8 bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-400" />
            Errores Frecuentes y Soluciones Rápidas
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { error: 'Carita triste (😔) en el gráfico MT5', fix: 'El bot no puede conectar. Verifica que el servidor Nexus esté corriendo y que la SERVER_URL en las Entradas del EA sea correcta.' },
              { error: 'Trading automático no ejecuta órdenes', fix: 'Asegúrate de que el botón "Trading Automático" en MT5 esté en verde. Es el error más común.' },
              { error: 'El bot aparece pero no hay señales', fix: 'Verifica en Nexus → Gestión de Riesgo que el Master Switch esté activado y que el mercado del gráfico MT5 esté en la lista de Mercados Activos.' },
              { error: 'Error "DLL imports disabled"', fix: 'En la ventana de configuración del EA, pestaña "Común", marca "Permitir importaciones de DLL".' },
            ].map((item, i) => (
              <div key={i} className="bg-black/40 border border-white/5 rounded-xl p-4">
                <p className="text-red-400 text-xs font-bold mb-1.5 flex items-center gap-1.5">
                  <AlertTriangle size={12} /> {item.error}
                </p>
                <p className="text-slate-400 text-xs leading-relaxed">{item.fix}</p>
              </div>
            ))}
          </div>
        </div>

      </main>

      {/* EDIT MODAL */}
      <AnimatePresence>
        {editingStep && (
          <EditStepModal
            step={editingStep}
            onSave={handleSaveStep}
            onClose={() => setEditingStep(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
