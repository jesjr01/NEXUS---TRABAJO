import React, { useState } from 'react';
import { BookOpen, LayoutDashboard, LineChart, BrainCircuit, Calculator, Database, Layers, ShieldCheck, Activity, Zap, Network, SlidersHorizontal, Timer, AlertTriangle, Plug } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { GuideMT5Connection } from './GuideMT5Connection';

export function Guides({ envMode = 'production' }: { envMode?: 'production' | 'sandbox' }) {
  const [activeTab, setActiveTab] = useState<'mt5' | 'dashboard' | 'modules' | 'architecture' | 'risk' | 'config'>('mt5');
  const isCreator = envMode === 'production';

  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <main className="max-w-5xl mx-auto">
        <div className="mb-8 text-center">
          <h1 className="font-display text-4xl font-bold text-white mb-4 tracking-tight">Manual Operativo: Motores Matemáticos (Sistema 1)</h1>
          <p className="text-slate-400 text-lg">Guía completa de arquitectura, módulos y funcionamiento de los Motores Matemáticos (Sistema 1)</p>
        </div>

        {/* Tabs Navigation */}
        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {/* ── PRIMERA PESTAÑA: MT5 Connection ── */}
          <button
            onClick={() => setActiveTab('mt5')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'mt5'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Plug size={18} />
            Conexión MT5
          </button>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'dashboard' 
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]' 
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LayoutDashboard size={18} />
            Dashboard y Centro de Mando
          </button>
          <button
            onClick={() => setActiveTab('modules')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'modules' 
                ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.2)]' 
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Database size={18} />
            Librería y Módulos
          </button>
          <button
            onClick={() => setActiveTab('architecture')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'architecture' 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]' 
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Layers size={18} />
            Arquitectura y Flujo
          </button>
          <button
            onClick={() => setActiveTab('risk')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'risk' 
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]' 
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ShieldCheck size={18} />
            Gestión de Riesgo
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`px-6 py-3 rounded-xl font-medium text-sm transition-all flex items-center gap-2 ${
              activeTab === 'config' 
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]' 
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={18} />
            Configuración del Motor
          </button>
        </div>

        {/* Tabs Content */}
        <div className="relative min-h-[500px]">
          <AnimatePresence mode="wait">

            {/* MT5 CONNECTION TAB — PRIMERA */}
            {activeTab === 'mt5' && (
              <motion.div
                key="mt5"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
              >
                <GuideMT5Connection isCreator={isCreator} />
              </motion.div>
            )}
            
            {/* DASHBOARD TAB */}
            {activeTab === 'dashboard' && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                  <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-blue-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(59,130,246,0.2)]">
                      <LayoutDashboard size={24} className="text-blue-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-medium text-white">Dashboard (Centro de Mando)</h3>
                      <p className="text-sm text-blue-300/70">Visualización en tiempo real y auditoría de señales.</p>
                    </div>
                  </div>
                  
                  <div className="space-y-8 text-sm text-slate-300 relative z-10">
                    <p className="leading-relaxed text-base border-b border-white/10 pb-4">
                      El Dashboard es la pantalla principal del Workspace. Su función es centralizar la telemetría, los gráficos y las decisiones del sistema en tiempo real. A continuación se detalla exhaustivamente cada componente de la interfaz:
                    </p>
                    
                    {/* 1. Barra de Herramientas */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <LayoutDashboard size={18} className="text-blue-400" /> 1. Barra de Herramientas del Workspace (Top Bar)
                      </h4>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Botón de Navegador (Menú):</strong> Un botón que despliega u oculta el panel lateral izquierdo de control de capas.</li>
                        <li><strong>Título de Sección:</strong> Muestra el texto &quot;Workspace&quot; junto a un icono de actividad, indicando el entorno de trabajo activo.</li>
                        <li><strong>Selector de Par de Divisas:</strong> Un menú desplegable que permite al operador cambiar el activo que se está visualizando y analizando (Opciones: EURUSD, GBPUSD, BTCUSD, SP500, XAUUSD).</li>
                        <li><strong>Selector de Temporalidad (Timeframe):</strong> Un menú desplegable para cambiar la resolución de las velas en el gráfico (Opciones: M1, M5, M15, H1, H4, D1).</li>
                      </ul>
                    </div>

                    {/* 2. Panel del Navegador */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Layers size={18} className="text-blue-400" /> 2. Panel del Navegador (Control de Capas)
                      </h4>
                      <p className="mb-2">Es un panel lateral que permite encender o apagar (mediante un icono de un ojo) las superposiciones visuales en el gráfico principal. Se divide estrictamente en la arquitectura del sistema:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Capa 1 (Básicos):</strong> Permite visualizar las líneas de los motores: Trend Base, Soportes/Resistencias, Fibonacci Round, Market Structure y Liquidity Volume.</li>
                        <li><strong>Capa 2 (Cuantitativos):</strong> Permite visualizar las proyecciones de los modelos matemáticos como Kalman Trend y Montecarlo Risk.</li>
                        <li><strong>Capa 3 (Combined):</strong> Control visual para estrategias combinadas probabilísticas.</li>
                      </ul>
                    </div>

                    {/* 3. Gráfico Principal */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Activity size={18} className="text-blue-400" /> 3. Gráfico Principal (Acción del Precio)
                      </h4>
                      <p className="mb-2">Es el área central de visualización (tipo Candlestick/Velas Japonesas). Su función es mostrar el precio real y superponer los cálculos de los motores si están activados en el Navegador:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Velas OHLCV:</strong> Muestra la apertura, máximo, mínimo y cierre del precio.</li>
                        <li><strong>Marcadores de Señales:</strong> Puntos verdes (BUY) o rojos (SELL) que indican exactamente dónde el sistema sugirió una entrada histórica.</li>
                        <li><strong>Líneas de Soporte y Resistencia:</strong> Líneas horizontales verdes (Soporte) y rojas (Resistencia) calculadas por el motor SR.</li>
                        <li><strong>Niveles Fibonacci y Redondos:</strong> Líneas punteadas naranjas (Fibonacci) y azules (Niveles institucionales redondos).</li>
                        <li><strong>Estructura de Mercado:</strong> Líneas punteadas rosas (Swing Highs / Máximos) y púrpuras (Swing Lows / Mínimos).</li>
                        <li><strong>Zonas de Liquidez:</strong> Líneas que marcan BSL (Buy Side Liquidity en rojo) y SSL (Sell Side Liquidity en verde).</li>
                        <li><strong>Bandas de Riesgo Montecarlo:</strong> Líneas de proyección de riesgo (P10 en rojo) y objetivo (P90 en verde).</li>
                        <li><strong>Líneas de Tendencia Móviles:</strong> Curvas que representan las EMA Rápida, Media y Lenta, así como la línea suavizada del Filtro de Kalman.</li>
                      </ul>
                    </div>

                    {/* 4. Panel de Señales Activas */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Zap size={18} className="text-blue-400" /> 4. Panel de Señales Activas
                      </h4>
                      <p className="mb-2">Muestra las oportunidades de trading vigentes. Por cada señal muestra:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Icono de Dirección y Texto:</strong> Flecha arriba verde (BUY) o flecha abajo roja (SELL).</li>
                        <li><strong>Activo y Timeframe:</strong> Ej. &quot;EURUSD&quot; y &quot;M5&quot;.</li>
                        <li><strong>Etiqueta de Origen:</strong> Indica qué arquitectura algorítmica matemática generó la señal (Ej. COMBINED o ENSEMBLE).</li>
                        <li><strong>Precio de Entrada:</strong> El valor numérico exacto donde se debe abrir la operación.</li>
                        <li><strong>Confianza:</strong> Porcentaje de probabilidad de éxito asignado por los cálculos (Ej. 85.4%).</li>
                        <li><strong>Niveles de Salida:</strong> Muestra el precio exacto de Take Profit (TP) en verde y Stop Loss (SL) en rojo.</li>
                        <li><strong>Pips:</strong> La distancia calculada en pips para la operación.</li>
                      </ul>
                    </div>

                    {/* 5. Panel de Auditoría de Predicciones */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <ShieldCheck size={18} className="text-blue-400" /> 5. Panel de Auditoría de Predicciones
                      </h4>
                      <p className="mb-2">Muestra métricas de rendimiento rápido del sistema:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Precisión Global (24h):</strong> Porcentaje de acierto de las señales en el último día (Ej. 87.4%).</li>
                        <li><strong>Señales Exitosas:</strong> Ratio de operaciones ganadas frente al total evaluado (Ej. 142 / 165).</li>
                        <li><strong>Drawdown Máximo:</strong> El porcentaje máximo de retroceso de la cuenta o del sistema (Ej. -2.1%).</li>
                      </ul>
                    </div>

                    {/* 6. Panel SFE */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Network size={18} className="text-blue-400" /> 6. Panel SFE (Consenso y Fusión)
                      </h4>
                      <p className="mb-2">Muestra cómo el sistema unifica las decisiones:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Consenso Global:</strong> Un texto que indica la dirección final (ALCISTA, BAJISTA o LATERAL) y el porcentaje de fuerza neta.</li>
                        <li><strong>Barra de Progreso de Consenso:</strong> Una barra visual que se llena de verde o rojo dependiendo de la fuerza de la señal.</li>
                        <li><strong>Mapa de Calor (Modelos Activos):</strong> Una lista de todos los motores encendidos. Por cada motor muestra su nombre y su veredicto individual (Ej. &quot;Fuerte Compra&quot;, &quot;Venta&quot;, &quot;Neutral&quot;) junto con su porcentaje de confianza propio.</li>
                      </ul>
                    </div>

                    {/* 7. Panel DRE */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Calculator size={18} className="text-blue-400" /> 7. Panel DRE (Riesgo Dinámico)
                      </h4>
                      <p className="mb-2">Muestra los cálculos de protección de capital:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Volatilidad (Z-Score):</strong> Clasifica la volatilidad actual como Alta, Media o Normal, y muestra el valor numérico exacto de la desviación (Ej. 1.50z).</li>
                        <li><strong>Exposición Sugerida:</strong> Muestra el porcentaje exacto del capital que el sistema recomienda arriesgar en la próxima operación (Ej. 1.50% Capital at Risk).</li>
                        <li><strong>Penalización por Volatilidad:</strong> Una alerta roja que aparece solo si el mercado está muy errático, indicando cuánto porcentaje de confianza se le ha restado a la señal por seguridad.</li>
                      </ul>
                    </div>

                    {/* 8. Panel CAE & Pipeline */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Database size={18} className="text-blue-400" /> 8. Panel CAE & Pipeline
                      </h4>
                      <p className="mb-2">Muestra el estado del entorno matemático:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Régimen de Mercado:</strong> Indica si el mercado está en tendencia (TRENDING) o en rango.</li>
                        <li><strong>Estado de Conflicto:</strong> Advierte si hay contradicciones graves entre los distintos modelos matemáticos subyacentes.</li>
                        <li><strong>Latencia Pipeline:</strong> El tiempo exacto en milisegundos que tarda la data en cruzar las 9 capas del sistema.</li>
                        <li><strong>Supervivencia (Funnel):</strong> Muestra cuántos modelos emitieron un análisis y si la señal final fue &quot;Aprobada&quot; o &quot;Rechazada&quot; por el motor de riesgo.</li>
                      </ul>
                    </div>

                    {/* 9. Consola del Sistema */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <LayoutDashboard size={18} className="text-blue-400" /> 9. Consola del Sistema
                      </h4>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Registro de Logs:</strong> Una caja de texto con scroll que muestra línea por línea cada proceso interno del sistema en tiempo real. Mensajes codificados por color: Errores (Rojo), Cálculos Matemáticos (Verde), Conexión MT5 (Azul) y procesos generales (Gris).</li>
                      </ul>
                    </div>

                    {/* 10. Historial Cuántico de Señales */}
                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Activity size={18} className="text-blue-400" /> 10. Historial de Señales (Auditoría Detallada)
                      </h4>
                      <p className="mb-2">Es una tabla de datos en la parte inferior que registra permanentemente todas las señales pasadas. Sus columnas exactas son:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Hora:</strong> Marca de tiempo de la señal.</li>
                        <li><strong>Par:</strong> Activo operado.</li>
                        <li><strong>TF:</strong> Timeframe de la señal.</li>
                        <li><strong>Acción:</strong> BUY o SELL.</li>
                        <li><strong>Origen:</strong> Motor que la originó.</li>
                        <li><strong>Entrada:</strong> Precio de apertura.</li>
                        <li><strong>Objetivo (TP):</strong> Precio de toma de ganancias.</li>
                        <li><strong>Stop (SL):</strong> Precio de límite de pérdida.</li>
                        <li><strong>Pips (Obj/Real):</strong> Pips proyectados vs Pips realmente capturados.</li>
                        <li><strong>Resultado:</strong> WIN (Ganada) o LOSS (Perdida).</li>
                      </ul>
                    </div>
                  </div>
                </section>
              </motion.div>
            )}

            {/* MODULES TAB */}
            {activeTab === 'modules' && (
              <motion.div
                key="modules"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                  <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-fuchsia-500/20 border border-purple-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(168,85,247,0.2)]">
                      <Database size={24} className="text-purple-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-medium text-white">Librería y Módulos (Motores)</h3>
                      <p className="text-sm text-purple-300/70">Descripción de los motores de análisis y su función específica.</p>
                    </div>
                  </div>
                  
                  <div className="space-y-6 text-sm text-slate-300 relative z-10">
                    <p className="leading-relaxed text-base mb-6">
                      El sistema opera mediante una colección de motores especializados. Cada motor examina un aspecto particular del mercado y genera una evaluación independiente. Estos motores están diseñados para no compartir información entre sí, garantizando un análisis puro y sin sesgos.
                    </p>

                    <h4 className="text-lg font-medium text-white border-b border-white/10 pb-2 mt-8 mb-4">Motores Básicos (Capa 2 - Feature Engine)</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <ModuleCard 
                        title="Trend Base Engine" 
                        tag="Tendencia"
                        desc="Examina la dirección general del mercado. Utiliza medias móviles adaptativas y análisis direccional para determinar si el mercado está en tendencia alcista, bajista o lateral."
                      />
                      <ModuleCard 
                        title="Volatility Base Engine" 
                        tag="Volatilidad"
                        desc="Mide la expansión y contracción del precio. Evalúa rangos verdaderos (ATR) y bandas de desviación para determinar la energía potencial del mercado y ajustar los niveles de riesgo."
                      />
                      <ModuleCard 
                        title="Support & Resistance Engine" 
                        tag="Niveles"
                        desc="Identifica zonas históricas de liquidez. Calcula niveles clave donde el precio ha reaccionado previamente, estableciendo barreras psicológicas y técnicas."
                      />
                      <ModuleCard 
                        title="Market Structure Engine" 
                        tag="Estructura"
                        desc="Analiza la secuencia de máximos y mínimos (Higher Highs, Lower Lows). Determina cambios de carácter (ChoCh) y rupturas de estructura (BOS) para anticipar reversiones."
                      />
                      <ModuleCard 
                        title="Liquidity & Volume Engine" 
                        tag="Volumen"
                        desc="Examina el flujo de órdenes y la presión de compra/venta. Mide la intensidad del volumen en niveles clave para confirmar la validez de un movimiento."
                      />
                      <ModuleCard 
                        title="Fibonacci Round Engine" 
                        tag="Niveles"
                        desc="Calcula retrocesos y extensiones armónicas. Identifica zonas de reversión probables basadas en proporciones matemáticas áureas y niveles institucionales."
                      />
                      <ModuleCard 
                        title="VWAP Engine V1" 
                        tag="Valor Institucional"
                        desc="Calcula el precio promedio ponderado por volumen (VWAP) y deriva métricas de desviación institucional para detectar precio caro vs barato y zonas de acumulación."
                      />
                      <ModuleCard 
                        title="Bollinger Band Engine V1" 
                        tag="Volatilidad / Riesgo"
                        desc="Mide la expansión y compresión de volatilidad, desviaciones estadísticas del precio y fases de acumulación antes de un breakout."
                      />
                      <ModuleCard 
                        title="Market Efficiency Engine V1" 
                        tag="Ruido / Eficiencia"
                        desc="Mide la eficiencia del movimiento del precio, el nivel de ruido vs tendencia y el comportamiento fractal del mercado."
                      />
                      <ModuleCard 
                        title="Session Engine V1" 
                        tag="Tiempo / Liquidez"
                        desc="Modela el mercado según sesiones de trading global, cambios de liquidez intradía y volatilidad estructural por sesión."
                      />
                      <ModuleCard 
                        title="Order Flow Engine V1" 
                        tag="Microestructura"
                        desc="Infiere presión compradora/vendedora institucional mediante proxies de microestructura como desequilibrio de volumen y absorción de liquidez."
                      />
                      <ModuleCard 
                        title="Liquidity Map Engine V1" 
                        tag="Liquidez"
                        desc="Construye un mapa estructural de liquidez implícita detectando máximos/mínimos repetidos, clusters de volumen y barridos de liquidez."
                      />
                      <ModuleCard 
                        title="Microstructure Regime Engine V1" 
                        tag="Régimen"
                        desc="Identifica el régimen estructural del mercado en tiempo real combinando flujo de órdenes, volatilidad, liquidez y eficiencia."
                      />
                    </div>

                    <h4 className="text-lg font-medium text-white border-b border-white/10 pb-2 mt-8 mb-4">Modelos Cuantitativos (Capa 3 - Math Models)</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <ModuleCard 
                        title="ARIMA Model (Estadístico)" 
                        tag="Predicción"
                        desc="Modelo autorregresivo integrado de media móvil. Proyecta series temporales basándose en sus propios valores pasados para predecir la trayectoria inmediata del precio."
                      />
                      <ModuleCard 
                        title="Kalman Trend Model" 
                        tag="Filtro"
                        desc="Filtro matemático avanzado que estima el estado verdadero de la tendencia eliminando el 'ruido' o volatilidad errática del mercado en tiempo real."
                      />
                      <ModuleCard 
                        title="GARCH Model (Volatilidad)" 
                        tag="Volatilidad"
                        desc="Modelo de heterocedasticidad condicional. Predice la varianza futura (volatilidad) basándose en la volatilidad pasada, crucial para ajustar dinámicamente el Stop Loss."
                      />
                      <ModuleCard 
                        title="Monte Carlo Simulation" 
                        tag="Riesgo"
                        desc="Genera miles de trayectorias de precios posibles basadas en la distribución histórica para calcular la probabilidad de éxito de una señal antes de ejecutarla."
                      />
                    </div>

                    <h4 className="text-lg font-medium text-white border-b border-white/10 pb-2 mt-8 mb-4">Motores Combinados (Capa 5 - Advanced Strategy)</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <ModuleCard 
                        title="Mean Reversion Engine" 
                        tag="Estrategia"
                        desc="Estrategia que asume que el precio volverá a su media histórica. Identifica desviaciones extremas (sobrecompra/sobreventa) para operar en contra del impulso exhausto."
                      />
                      <ModuleCard 
                        title="Linear Adaptive Volatility" 
                        tag="Estrategia"
                        desc="Ajusta dinámicamente los parámetros de entrada y salida basándose en cambios bruscos de volatilidad, protegiendo el capital en entornos de mercado inestables."
                      />
                      <ModuleCard 
                        title="EURUSD Orchestrator V1" 
                        tag="Orquestador de Activo"
                        desc="Filtro maestro del Euro-Dólar. Recibe las señales del Ensemble y las optimiza utilizando el horario de superposición Londres-Nueva York."
                      />
                      <ModuleCard 
                        title="GBPUSD Orchestrator V1" 
                        tag="Orquestador de Activo"
                        desc="Calibrado para el cable (Libra-Dólar). Prioriza breakouts de microestructura debido a la agresividad histórica de este par."
                      />
                      <ModuleCard 
                        title="XAUUSD Orchestrator V1" 
                        tag="Orquestador de Activo"
                        desc="Motor del Oro. Ignora fluctuaciones menores de M1 y M5, optimizando las salidas basándose fuertemente en el riesgo (ATR extremo)."
                      />
                      <ModuleCard 
                        title="BTCUSD Orchestrator V1" 
                        tag="Orquestador de Activo"
                        desc="Motor criptográfico paramétrico. Se ajusta para mercados que operan 24/7 y tienen dinámicas intensas de absorción de liquidez el fin de semana."
                      />
                      <ModuleCard 
                        title="SP500 Orchestrator V1" 
                        tag="Orquestador Bursátil"
                        desc="Optimizado para los índices bursátiles estadounidenses, con alta correlación a aperturas de New York y cierres algorítmicos al final del día."
                      />
                    </div>
                  </div>
                </section>
              </motion.div>
            )}

            {/* ARCHITECTURE TAB */}
            {activeTab === 'architecture' && (
              <motion.div
                key="architecture"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                  <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                      <Layers size={24} className="text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-medium text-white">Arquitectura y Flujo (9 Capas)</h3>
                      <p className="text-sm text-emerald-300/70">Estructura inmutable y flujo de decisión institucional.</p>
                    </div>
                  </div>
                  
                  <div className="space-y-6 text-sm text-slate-300 relative z-10">
                    <p className="leading-relaxed text-base mb-6">
                      El Sistema 1 (Motores Matemáticos) opera bajo una arquitectura estricta de 9 capas. El flujo de datos es unidireccional y determinista. Ninguna capa puede saltarse el orden establecido ni retroalimentar a una capa anterior.
                    </p>

                    <div className="space-y-4">
                      <LayerItem num="0" title="INPUT (Data & Config)" desc="La 'Fuente de Verdad'. Recepción de datos crudos (OHLCV) restringida únicamente a los mercados autorizados." />
                      <LayerItem num="1" title="CAE (Context Adaptation Engine)" desc="Normalización obligatoria. Toda la data pasa por aquí para limpiar ruido, detectar el régimen de mercado (tendencia vs rango) y preparar los datos para el análisis." />
                      <LayerItem num="2" title="BÁSICOS (Feature Engine)" desc="Los motores básicos (Tendencia, Volatilidad, Estructura) extraen las características fundamentales del precio. Siempre están activos." />
                      <LayerItem num="3" title="CUANTITATIVOS (Mathematical Models)" desc="Modelos estadísticos y matemáticos (ARIMA, GARCH) interpretan el comportamiento del precio. No toman decisiones, solo modelan." />
                      <LayerItem num="4" title="ADVANCED ENGINE (Ensemble)" desc="Ponderación dinámica de las características extraídas. Asigna pesos a cada modelo basándose en su rendimiento histórico reciente." />
                      <LayerItem num="5" title="COMBINED (Activo / Timeframe)" desc="Selección inteligente del Orquestador (ej. EURUSD Orchestrator). Determina el modelo matemático que mejor entiende las reglas dinámicas del activo." />
                      <LayerItem num="6" title="SFE (Signal Fusion Engine)" desc="El único punto de consenso. Recibe los outputs de todas las capas anteriores y fusiona las señales en una única recomendación probabilística." />
                      <LayerItem num="7" title="DRE (Decision & Risk Engine)" desc="El guardián matemático. Implanta el 'Volatility Penalty' y fuerza la adherencia al estilo de trading elegido (Scalping/Intraday/Swing) antes de aprobar una señal." />
                      <LayerItem num="8" title="EXECUTION LAYER (Broker / API)" desc="Envío de la orden final (con Stop Loss y Take Profit exactos) al broker o terminal MT5 para su ejecución en el mercado real." />
                    </div>

                    <div className="mt-8 p-5 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                      <h4 className="text-amber-400 font-medium mb-2 flex items-center gap-2">
                        <ShieldCheck size={18} /> Reglas Inmutables de Seguridad
                      </h4>
                      <ul className="list-disc pl-5 space-y-2 text-amber-200/70">
                        <li><strong>Aislamiento Total:</strong> Los motores no comparten variables ni estado. Esto previene el &quot;Data Leakage&quot; y el sobreajuste.</li>
                        <li><strong>Determinismo:</strong> Ante el mismo input de datos, el sistema siempre generará exactamente la misma salida.</li>
                        <li><strong>Protección de Propiedad Intelectual:</strong> Las fórmulas matemáticas exactas, los pesos de las redes neuronales y los detalles de conexión API están ofuscados y protegidos a nivel de servidor.</li>
                      </ul>
                    </div>
                  </div>
                </section>
              </motion.div>
            )}
            {/* RISK MANAGEMENT TAB */}
            {activeTab === 'risk' && (
              <motion.div
                key="risk"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                  <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                      <ShieldCheck size={24} className="text-amber-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-medium text-white">Gestión de Riesgo Integrada (Capa 7 y 8)</h3>
                      <p className="text-sm text-amber-300/70">La única fuente de verdad: Protección de capital y dimensionamiento algorítmico.</p>
                    </div>
                  </div>
                  
                  <div className="space-y-6 text-sm text-slate-300 relative z-10">
                    <p className="leading-relaxed text-base mb-6">
                      La <strong>Gestión de Riesgo</strong> no es un componente pasivo; es el pilar central (Source of Truth) de todo el ecosistema. Si el usuario no define parámetros claros de riesgo, el motor matemático web (Capa 7) <strong>se bloquea automáticamente</strong> para proteger la cuenta. El sistema prioriza la preservación del capital por encima de la generación de beneficios.
                    </p>

                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                       <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Activity size={18} className="text-amber-400" /> 1. Sincronización de Mercados (Defensa Múltiple)
                      </h4>
                      <p className="mb-2">El sistema contiene filtros de protección contra errores humanos:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Aislamiento de Cómputo:</strong> El motor solo calcula y recibe datos de los mercados explícitamente autorizados por usted. Si configuró EURUSD y GBPUSD, aunque intente visualizar BTCUSD, el motor matemático permanecerá inerte para ahorrar ancho de banda y evitar procesamientos en vano.</li>
                        <li><strong>Protección en MT5:</strong> Incluso si abrió un mercado incorrecto directamente en MetaTrader 5 por accidente, la <span className="font-mono text-xs bg-white/10 px-1 rounded">Capa 8</span> rechazaría silenciosamente las llamadas. Órdenes no autorizadas jamás se ejecutan.</li>
                      </ul>
                    </div>

                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Calculator size={18} className="text-amber-400" /> 2. Sistema Dinámico de Riesgo-Recompensa (RR)
                      </h4>
                      <p className="mb-4">El motor de decisión <strong>(DRE - Decision & Risk Engine)</strong> adapta las operaciones a su estilo específico elegido. Todo se re-calcula usando la volatilidad actual del mercado y la configuración de riesgo:</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                        <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl">
                          <div className="text-amber-400 font-bold mb-1 text-base">SCALPING</div>
                          <div className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-3">Modo Conservador</div>
                          <ul className="space-y-1 text-slate-300">
                            <li><span className="text-amber-200/50">Lógica RR:</span> 1 : 1.5</li>
                            <li><span className="text-amber-200/50">Stop Loss:</span> Ajustado</li>
                            <li><span className="text-amber-200/50">Enfoque:</span> Captura rápida de pips. Menor exposición por operación.</li>
                          </ul>
                        </div>
                        <div className="bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl">
                          <div className="text-blue-400 font-bold mb-1 text-base">INTRADAY</div>
                          <div className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-3">Modo Balanceado</div>
                          <ul className="space-y-1 text-slate-300">
                            <li><span className="text-blue-200/50">Lógica RR:</span> 1 : 2.0</li>
                            <li><span className="text-blue-200/50">Stop Loss:</span> Dinámico</li>
                            <li><span className="text-blue-200/50">Enfoque:</span> Estándar estadístico para la liquidación diaria.</li>
                          </ul>
                        </div>
                        <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-xl">
                          <div className="text-emerald-400 font-bold mb-1 text-base">SWING</div>
                          <div className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-3">Modo Agresivo</div>
                          <ul className="space-y-1 text-slate-300">
                            <li><span className="text-emerald-200/50">Lógica RR:</span> 1 : 3.0</li>
                            <li><span className="text-emerald-200/50">Stop Loss:</span> Holgado</li>
                            <li><span className="text-emerald-200/50">Enfoque:</span> Da más margen y tiempo al mercado para desarrollarse.</li>
                          </ul>
                        </div>
                      </div>
                      <p className="text-slate-400 text-xs italic">
                        * Todos los perfiles utilizan cálculos sobre el riesgo total de la equidad de la cuenta y el nivel de volatilidad actual del mercado (basado en Z-Scores).
                      </p>
                    </div>

                    <div className="bg-black/40 border border-white/5 p-6 rounded-xl">
                      <h4 className="text-white font-medium text-lg mb-3 flex items-center gap-2">
                        <Layers size={18} className="text-amber-400" /> 3. Dimensionamiento Atómico Institucional
                      </h4>
                      <p className="mb-2">El lotaje no se asume aleatoriamente, es un cálculo de protección matemática profunda:</p>
                      <ul className="list-disc pl-5 space-y-2 text-slate-400">
                        <li><strong>Cálculo Real (Algoritmo):</strong> <code>Lotaje = (Capital_Declarado * Porcentaje_Riesgo) / Distancia_StopLoss</code></li>
                        <li><strong>Penalización por Extrema Volatilidad:</strong> Si se devela una volatilidad Z-score muy alta, el motor re-modula e implanta <em>Volatility Penalty</em>, el cual resta la confianza matemática. Esto se traduce en menor tamaño de lote de forma preventiva, o bien, si supera Z=3, se genera un bloqueo directo de la orden para preservar la cuenta.</li>
                      </ul>
                    </div>

                  </div>
                </section>
              </motion.div>
            )}

            {/* CONFIG TAB */}
            {activeTab === 'config' && (
              <motion.div
                key="config"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <section className="bg-white/[0.02] border border-white/10 rounded-2xl p-8 backdrop-blur-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                  <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4 relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border border-blue-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(59,130,246,0.2)]">
                      <SlidersHorizontal size={24} className="text-blue-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-medium text-white">Configuración del Motor Matemático</h3>
                      <p className="text-sm text-blue-300/70">Guía de parámetros — cada ajuste explicado con ejemplos prácticos.</p>
                    </div>
                  </div>

                  <div className="space-y-6 text-sm text-slate-300 relative z-10">
                    <p className="leading-relaxed text-base mb-2">
                      La sección de Configuración controla <strong>exclusivamente el comportamiento matemático del motor de señales</strong>. No substituye ni contradice a la Gestión de Riesgo: son capas complementarias. Estos parámetros responden a la pregunta: <em>&quot;¿Qué tan exigente quiero que sea el motor antes de emitir una decisión?&quot;</em>
                    </p>

                    {/* Umbral de Confianza */}
                    <ConfigCard
                      icon={<ShieldCheck size={18} className="text-emerald-400" />}
                      title="Umbral de Confianza Vinculante"
                      badge="Filtro de Calidad"
                      badgeColor="emerald"
                      what="Define el porcentaje mínimo de confianza que debe calcular el motor para que una señal llegue al operador. Las señales por debajo de este umbral son silenciadas automáticamente."
                      example={[
                        { label: 'Umbral: 85%', desc: 'Una señal BUY con 84% de confianza es DESCARTADA. Una con 86% es APROBADA. Es el estándar recomendado para Intraday.' },
                        { label: 'Umbral: 92%', desc: 'Solo se emiten las mejores oportunidades del día. Ideal para cuentas pequeñas donde cada operación tiene mucho impacto. Redució la frecuencia pero aumenta la precisión.' },
                        { label: 'Umbral: 70%', desc: 'Mayor número de señales pero con más ruido. No recomendado salvo en backtesting o investigación.' },
                      ]}
                      warning="No bajas de 80% en trading real. Por debajo de ese nivel el motor emite señales basadas en patrones estadisticamente débiles."
                    />

                    {/* Filtro de Volatilidad Mínima */}
                    <ConfigCard
                      icon={<Activity size={18} className="text-amber-400" />}
                      title="Filtro de Volatilidad Mínima"
                      badge="Filtro de Mercado"
                      badgeColor="amber"
                      what="Establece el nivel mínimo de actividad del mercado requerido para que el motor opere. Si el mercado está dormido (precio sin movimiento real), el motor se mantiene en silencio."
                      example={[
                        { label: 'Volatilidad: 15%', desc: 'El motor no opera en horas de baja actividad como finales del día en NY o las 3am UTC. Bueno para evitar falsas rupturas en rangos planos.' },
                        { label: 'Volatilidad: 5%', desc: 'Umbral muy bajo, el motor puede disparar señales incluso en mercados calmos. Recomendado solo para pares muy ilíquidos o estratégias de rango estrecho (Grid).' },
                        { label: 'Volatilidad: 30%', desc: 'Solo opera en mercados con expansión clara. Útil en sesiones de noticias económicas o apertura de Londres/Nueva York.' },
                      ]}
                      warning="Un filtro muy alto (>40%) puede bloquear el sistema en mercados normales. Ajusta gradualmente en incrementos de 5%."
                    />

                    {/* Máx. Señales Simultáneas */}
                    <ConfigCard
                      icon={<Zap size={18} className="text-blue-400" />}
                      title="Máx. Señales Simultáneas"
                      badge="Control de Exposición"
                      badgeColor="blue"
                      what="Limita cuántas oportunidades de trading puede tener activas el motor al mismo tiempo. Activa como freno ante situaciones en que varios mercados dan señal al mismo tiempo."
                      example={[
                        { label: 'Máx: 3 señales', desc: 'Tiene EURUSD, GBPUSD y XAUUSD con señal activa. Cuando llega una nueva señal de BTCUSD, el motor la ignora hasta que una de las 3 anteriores se cierre. Estándar institucional.' },
                        { label: 'Máx: 1 señal', desc: 'Modo ultra-selectivo. Solo una operación abierta a la vez. Ideal si el capital es bajo o si el operador quiere total concentración.' },
                        { label: 'Máx: 8 señales', desc: 'Solo para carteras grandes y diversificadas. Con muchas señales abiertas, el riesgo total de cuenta se multiplica.' },
                      ]}
                      warning="Más de 5 señales simultáneas es riesgoso si el capital por operación no es reducido proporcionalmente. Siempre combinar con la Gestión de Riesgo."
                    />

                    {/* Tolerancia a Conflictos */}
                    <ConfigCard
                      icon={<AlertTriangle size={18} className="text-red-400" />}
                      title="Tolerancia a Conflictos entre Capas"
                      badge="Modo de Decisión"
                      badgeColor="red"
                      what="Controla qué hace el motor cuando diferentes capas de análisis llegan a conclusiones opuestas. Por ejemplo: Los motores Básicos dicen BUY, pero los Cuantitativos dicen SELL."
                      example={[
                        { label: 'ESTRICTO (Recomendado)', desc: 'Si hay contradicción entre capas, el motor descarta la señal. Resultado: menos señales, pero de mayor calidad. Ejemplo: Capa 2 dice BUY, Capa 3 dice SELL → motor descarta, no opera.' },
                        { label: 'RELAJADO', desc: 'El SFE (Capa 6) promedia las fuerzas y toma la dirección mayoritaria. Más señales pero con mayor riesgo de coger movimientos en contra de una capa institucional.' },
                      ]}
                      warning="Para traders nuevos o cuentas en vivo: siempre usar ESTRICTO. El modo RELAJADO es para traders experimentados que entienden por qué las capas se contradicen."
                    />

                    {/* Vida Útil de la Señal */}
                    <ConfigCard
                      icon={<Timer size={18} className="text-purple-400" />}
                      title="Vida Útil de la Señal (Expiración)"
                      badge="Control de Timing"
                      badgeColor="purple"
                      what="Define cuántas velas tiene el operador para ejecutar una señal antes de que el motor la marque como 'vencida' y la elimine del panel. Evita operar con información obsoleta del mercado."
                      example={[
                        { label: '3 velas (estándar)', desc: 'En M15 esto equivale a 45 minutos. Si el motor emite una señal BUY a las 10:00 y el operador no la ejecuta antes de las 10:45, el motor la descarta automáticamente.' },
                        { label: '1 vela', desc: 'Modo ultra-rápido. La señal debe ejecutarse en la siguiente vela o muere. Útil para SCALPING en M1/M5.' },
                        { label: '6 velas', desc: 'Da más tiempo al operador. En H1 equivale a 6 horas. Útil para SWING TRADING donde la entrada no es tan urgente.' },
                      ]}
                      warning="No usar valores altos (>5) en Scalping. Una señal de hace 5 velas en M1 es información de 5 minutos atrás, que en mercados rápidos puede ser completamente irrelevante."
                    />

                    {/* Velocidad de Simulación */}
                    <ConfigCard
                      icon={<Database size={18} className="text-slate-400" />}
                      title="Velocidad de Simulación"
                      badge="Diagnóstico"
                      badgeColor="slate"
                      what="Multiplica la velocidad del reloj interno del simulador. Solo afecta el modo de simulación/backtesting. En producción real con MT5 este valor es ignorado."
                      example={[
                        { label: 'x1 (Real-time)', desc: 'El simulador avanza a la misma velocidad que el reloj del mercado. Útil para probar el sistema en condiciones reales.' },
                        { label: 'x5', desc: 'Acelera 5 veces el ambiente simulado. Permite ver cómo reaccionaría el sistema en 5 horas mientras solo pasan 60 minutos reales.' },
                      ]}
                      warning="Este parámetro no afecta en nada las operaciones reales en MT5. Es exclusivo del entorno de pruebas."
                    />

                    {/* Frecuencia de Auditoría */}
                    <ConfigCard
                      icon={<Calculator size={18} className="text-slate-400" />}
                      title="Frecuencia de Auditoría"
                      badge="Diagnóstico"
                      badgeColor="slate"
                      what="Define cada cuántos segundos el sistema verifica internamente el estado de sus componentes, las conexiones con MT5 y la integridad del pipeline matemático."
                      example={[
                        { label: '15 segundos (estándar)', desc: 'El motor revisa su estado propio cada 15 segundos. Suficiente para detectar desconexiones o errores en menos de medio minuto.' },
                        { label: '5 segundos', desc: 'Alta vigilancia. Consume más CPU. Útil en sesiones críticas de alta volatilidad (Noticias del BCE, NFP).' },
                        { label: '60 segundos', desc: 'Modo ahorro de recursos. Para servidores con capacidad limitada o conexiones lentas.' },
                      ]}
                      warning="No bajar de 5 segundos. Por debajo de este umbral el sistema puede generar cuellos de botella en la red interna."
                    />

                  </div>
                </section>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function ModuleCard({ title, desc, tag }: { title: string, desc: string, tag?: string }) {
  return (
    <div className="bg-black/40 border border-white/5 p-5 rounded-xl hover:bg-white/[0.02] transition-colors">
      <div className="flex justify-between items-start mb-2">
        <h5 className="text-white font-medium">{title}</h5>
        {tag && <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-slate-300">{tag}</span>}
      </div>
      <p className="text-slate-400 text-xs leading-relaxed">{desc}</p>
    </div>
  );
}

function LayerItem({ num, title, desc }: { num: string, title: string, desc: string }) {
  return (
    <div className="flex gap-4 items-start">
      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0 text-emerald-400 font-mono font-bold text-sm mt-1">
        {num}
      </div>
      <div>
        <h4 className="text-white font-medium text-base">{title}</h4>
        <p className="text-slate-400 text-sm mt-1">{desc}</p>
      </div>
    </div>
  );
}

const badgeStyles: Record<string, string> = {
  emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  amber:   'bg-amber-500/10  text-amber-400  border-amber-500/20',
  blue:    'bg-blue-500/10   text-blue-400   border-blue-500/20',
  red:     'bg-red-500/10    text-red-400    border-red-500/20',
  purple:  'bg-purple-500/10 text-purple-400 border-purple-500/20',
  slate:   'bg-white/5       text-slate-400  border-white/10',
};

function ConfigCard({
  icon, title, badge, badgeColor, what, example, warning
}: {
  icon: React.ReactNode;
  title: string;
  badge: string;
  badgeColor: string;
  what: string;
  example: { label: string; desc: string }[];
  warning: string;
}) {
  return (
    <div className="bg-black/40 border border-white/5 rounded-xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0">{icon}</div>
          <h4 className="text-white font-medium text-base">{title}</h4>
        </div>
        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${badgeStyles[badgeColor] || badgeStyles.slate}`}>
          {badge}
        </span>
      </div>

      <p className="text-slate-400 text-sm leading-relaxed">{what}</p>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Ejemplos Prácticos</p>
        {example.map((ex, i) => (
          <div key={i} className="flex gap-3 bg-white/[0.02] border border-white/5 rounded-lg p-3">
            <span className="text-white font-mono text-xs shrink-0 pt-0.5">{ex.label}:</span>
            <span className="text-slate-400 text-xs leading-relaxed">{ex.desc}</span>
          </div>
        ))}
      </div>

      <div className="flex items-start gap-2 p-3 bg-amber-500/5 border border-amber-500/15 rounded-lg">
        <span className="text-amber-400 text-xs shrink-0 font-bold mt-0.5">⚠</span>
        <p className="text-amber-200/70 text-xs leading-relaxed">{warning}</p>
      </div>
    </div>
  );
}

