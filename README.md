NEXUS TRADING SYSTEM — Resumen
# 🏛️ NOMBRE DEL SISTEMA: NEXUS TRADING SYSTEM

## ⚙️ TECNOLOGÍAS BASE
- **Backend / Core Engine:** Node.js (con TypeScript estricto).
- **Frontend / Dashboard UI:** Next.js (React).
- **Conexión de Mercado:** MetaTrader 5 (MQL5 - Expert Advisor).
- **Arquitectura Matemática:** Pipeline secuencial síncrono.
- **Paradigma de Análisis:** Visión 2 (Velas Cerradas Deterministas).
- **Paradigma Tipo de Mercado:** SITEMA DE ANALISIS PARA MERCADOS NORMALES DE EUR/USD SACLPIN. 
- EXPPECIALIZACION:: NEXUS EUR/USD Tendencias, temporalidades, soportes y resistencias 

## 📦 SISTEMA RECOMENDADO PARA EJECUTABLE (.EXE)
Para convertir la aplicación en un ejecutable de escritorio (`.exe`), se recomienda estrictamente el uso de **Electron**. Ya se ha comprobado su excelente funcionamiento en iteraciones previas del proyecto, y permite encapsular perfectamente tanto el entorno Node.js del backend como la interfaz web de Next.js en una aplicación de escritorio nativa, robusta y fácil de distribuir.

## 🚨 REGLAS OBLIGATORIAS PARA CUALQUIER IA O DESARROLLADOR QUE TOQUE ESTE CÓDIGO
1. **CERO INICIATIVA:** Prohibido crear, alterar, renombrar o eliminar archivos sin orden explícita y directa del usuario.
2. **CERO SUPOSICIONES:** Todos los diagnósticos de fallas deben basarse en la lectura física y real de los logs ubicados en la `CAJA_NEGRA`.
3. **SINCRONÍA DEL MOTOR:** El pipeline de análisis (C1 → C7) en `TradingPipeline.ts` es estrictamente SÍNCRONO. No hay `await` dentro del ciclo. Bloquea el event loop intencionalmente durante la evaluación.
4. **TRAZABILIDAD FORENSE:** El `snapshotId` (o `dato_id`) nace en la Capa 0 y viaja INTACTO a través de todas las capas hasta el final. No se debe modificar jamás en el trayecto.
5. **MODIFICACIONES EN FLUJO MT5:** El EA `QuantumExecutionEA.mq5` delega las velas vía HTTP a `RecepcionistaService.ts`. Cualquier cambio en el trigger de análisis debe hacerse en el backend, no en el EA, salvo orden contraria.
## PARTE 1 — CONTEXTO GENERAL DEL SISTEMA

- **Sistema:** Nexus Trading System
- **Par:** EURUSD
- **Arquitectura:** Pipeline en 8 capas (C0 → C8)
- **Estilos soportados:** SCALPING, INTRADAY, SWING, POSITION

### Mapa de Capas:
```text
C0 → Recepción de datos crudos MT5 (velas)
C1 → CAE (Clasificador de Ambiente Estadístico)
C2 → Motores estadísticos base
C3 → Motores avanzados (HMM, Kalman, GARCH)
C4 → Clústeres de análisis
C5 → Orquestadores (Trend, Direction, Execution, Liquidity, Risk)
C6 → ScalpingEngine (motor de estilo)
C7 → RiskOrchestrator (validación final)
C8 → TradeExecutionService (envío al broker)

Pipeline síncrono C0→C8 para EURUSD M5, Visión 2 (vela cerrada, 1 ciclo/5 min).
Capas:
•	C0: MT5→RAM, doble canal (store vivo / store_closed analítico)
•	C1: CAE V3 — ATR, régimen, volatility_z, enriquece velas
•	C2/C3: motores puros (no saben mercado/TF/estilo). Se ejecutan 3× por ciclo: M5/M15/H1. GARCH primero en C3, bridgea sigma_forecast a la vela
•	C4: 3 niveles (MAYOR/MENOR/OPERACION) con clusters por contrato
•	C5: 6 orquestadores (Direction, Trend, Structure, Execution, Liquidity, Risk)
•	C6: SFE fusiona → decisión
•	C7: DRE → lote, SL, TP
•	C8: envío al broker
Flujo: MT5→Recepcionista→MotorController (snapshot 600 velas, compuerta causal MTF)→TradingPipeline→C1×3→Router C2/C3→C4→C5→C6→C7→C8.
Reglas: síncrono (sin await); snapshotId intacto C0→C8; solo SCALPING/INTRADAY; velas cerradas; motores puros; ventanas por WINDOW_CONFIG; clusters puros sin memoria.
Componentes: Watchdog, AgenteObservador (Caja Negra), AuditLauncher, GuardianDeFlujo, PortfolioRiskEngine, MetaOrchestrator.




D:\DESCARGAS\METATRDER 5\PRUEVA REPARADA 2\ULTIMA ACTUALIZACION 
- copia\MT5 CASI INTEGRADO\PRUEBA\app\services\trading\library

├── architecture/
│   └── TradingPipeline.ts
│       └── [ARQUITECTURA]
│           Flujo principal de las capas.
│
├── core/
│   ├── BarScopedMemory.ts
│   ├── ModelManager.ts
│   ├── TacticalStructureState.ts
│   ├── interfaces.ts
│   ├── config/
│   │   ├── runtimeMode.ts
│   │   ├── strictMode.ts
│   │   ├── tradingConfig.ts
│   │   └── tradingEnvironment.ts
│   ├── guards/
│   │   ├── modelContractGuard.ts
│   │   └── tradingGuard.ts
│   └── utils/
│       ├── marketDataValidation.ts
│       ├── marketDataValidationOptimized.ts
│       └── modelValidation.ts
│
├── input/
│   ├── InputEngine.ts
│   └── MarketDataAdapter.ts
│
├── context/
│   ├── ContextAdaptationEngineV3.ts
│   └── EURUSD_CAE_C2_C3.ts
│
├── latency/
│   └── LatencyGuardian.ts
│
├── memory/
│   ├── EventMemoryEngine.ts
│   └── types/
│       └── EventMemoryTypes.ts
│
├── models/
│   │
│   ├── basic/
│   │   ├── BollingerEngineV1.ts
│   │   ├── FibonacciRoundEngineV2.ts
│   │   ├── LiquidityMapEngineV1.ts
│   │   ├── LiquidityVolumeEngineV2.ts
│   │   ├── MarketEfficiencyEngineV1.ts
│   │   ├── MarketStructureEngineV2.ts
│   │   ├── MicroMomentumTriggerEngineV1.ts
│   │   ├── MicrostructureRegimeEngineV1.ts
│   │   ├── MomentumEngineV1.ts
│   │   ├── MomentumInertiaEngineV1.ts
│   │   ├── OrderFlowEngineV1.ts
│   │   ├── SessionEngineV1.ts
│   │   ├── SupportResistanceEngineV2.ts
│   │   ├── TrendBaseEngineV2.ts
│   │   ├── TrendChannelEngineV1.ts
│   │   ├── TrendGeometryEngineV1.ts
│   │   ├── VWAPEngineV1.ts
│   │   ├── VolatilityBaseEngineV2.ts
│   │   └── ZScoreEngineV1.ts
│   │
│   ├── cuantitativos/
│   │   ├── Statistical/
│   │   │   ├── ARIMAModel.ts
│   │   │   ├── HMMModel.ts
│   │   │   ├── HurstExponentModel.ts
│   │   │   ├── InefficiencyDetectionModelV1.ts
│   │   │   ├── MonteCarloSimulationModel.ts
│   │   │   ├── PermutationEntropyModelV1.ts
│   │   │   └── VaRCVaRModel.ts
│   │   ├── trend/
│   │   │   ├── KalmanAdaptiveBandsModelV1.ts
│   │   │   └── KalmanTrendV2Model.ts
│   │   ├── Volatility/
│   │   │   └── GARCHModel.ts
│   │   ├── probabilistic/
│   │   │   └── ProbabilisticDirectionModelV1.ts
│   │   ├── Volume/
│   │   │   └── OrderFlowImbalanceModel.ts
│   │   ├── structure/
│   │   │   ├── HiguchiFractalDimensionModelV1.ts
│   │   │   └── MFDFAHurstModelV1.ts
│   │   └── experimental/
│   │       └── QuantumOscillatorModelV1.ts
│   │
│   ├── advanced/
│   │   │
│   │   ├── TemporalOrganizer_Capa40.ts
│   │   └── EURUSD/
│   │       ├── EURUSD_ClusterRouter.ts
│   │       ├── ENSAMBLE_MAYOR/
│   │       │   ├── MacroLiquidityCluster.ts
│   │       │   ├── MacroStructureCluster.ts
│   │       │   ├── MacroTrendCluster.ts
│   │       │   └── MacroVolatilityCluster.ts
│   │       ├── ENSAMBLE_MENOR/
│   │       │   ├── TacticalDirectionCluster.ts
│   │       │   ├── TacticalLiquidityCluster.ts
│   │       │   ├── TacticalReversalCluster.ts
│   │       │   ├── TacticalStructureCluster.ts
│   │       │   ├── TacticalTrendCluster.ts
│   │       │   └── TacticalVolatilityCluster.ts
│   │       └── ENSAMBLE_OPERACION/
│   │           ├── DirectionalCluster.ts
│   │           ├── EntryPrecisionCluster.ts
│   │           ├── ExecutionVolatilityCluster.ts
│   │           ├── ImpulseForceCluster.ts
│   │           ├── MarketQualityCluster.ts
│   │           ├── MicrostructureCluster.ts
│   │           ├── OperationalReversalCluster.ts
│   │           ├── OperationalStructureCluster.ts
│   │           ├── OperationalTrendCluster.ts
│   │           ├── StructuralGeometryCluster.ts
│   │           └── SystemicRiskCluster.ts
│   │
│   └── combined/
│       ├── TemporalOrganizer_Capa50.ts
│       └── EURUSD/
│           ├── EURUSD_OrquestadorRouter.ts
│           └── scalping/
│               ├── DirectionOrchestrator.ts
│               ├── OrchestratorPullbackTrend.ts
│               ├── ReversionOrchestrator.ts
│               ├── RiskOrchestrator.ts
│               ├── StructureOrchestrator.ts
│               ├── TrendOrchestrator.ts
│               ├── TriggerOrchestrator.ts
│               └── VolatilityOrchestrator.ts
│
├── signal/
│   ├── TemporalOrganizer_Capa60.ts
│   └── EURUSD/
│       ├── Capa6ModelLoader.ts
│       ├── EURUSD_SignalRouter.ts
│       ├── IntradayEngine.ts
│       ├── PositionEngine.ts
│       ├── SwingEngine.ts
│       └── Scalping/
│           ├── Capa6Pipeline.ts
│           ├── K1_MasaEncefalica.ts
│           ├── K2AdaptiveEngine.ts
│           ├── K2K1Adapter.ts
│           ├── ScalpingEngineRISK.ts
│           ├── SistemaNerviosoCapa6.ts
│           ├── Neurons/
│           │   ├── 01_TrendContinua.ts
│           │   ├── N_GEO_01.ts
│           │   ├── N_GEO_02.ts
│           │   ├── N_GEO_03.ts
│           │   ├── N_GEO_04.ts
│           │   └── index.ts
│           └── types/
│               ├── Capa6Contracts.ts
│               ├── Capa6Model.ts
│               ├── K1Types.ts
│               ├── K2Types.ts
│               ├── NeuronResponse.ts
│               └── PipelineTrail.ts
│
├── risk/
│   ├── TemporalOrganizer_Capa70.ts
│   └── EURUSD/
│       ├── EURUSD_RiskRouter.ts
│       ├── ScalpingRisk.ts
│       ├── IntradayRisk.ts
│       ├── SwingRisk.ts
│       └── PositionRisk.ts
│
└── execution/
    ├── ExecutionEngine.ts
    ├── RedisClient.ts
    └── TradeExecutionService.ts


TU TRABAJPO NOP ES GRANTIZAR SI LEE O NO LEEEEEEEEEEEEEEEE VELAS DE 15M RATA AMDLITA ESA MIERDAAAAAAAAAAAA LEE METDAATA ANALIZAD POR MOTRES QUE LEE VELAS DSEGUN SU TEMPORALIDDA, TYA NOOOOOOOOOOOOOO ACVEPRO MAS DUDA MAS REFERENCIA DE ESO MALDITA IA DE M EIDEDA EXIJOP YA  M,ADLITO CODIOGO PARA 15M MALDITA PIUTA NO ES TU A,MLDITA DECION A CADA MOMENYO DUDAR SI LEE O NO METADAT DE 15M, TE LO E DADOP ME ARTE YA DE DARTE INFORMACION CODIGOS SOBRE QUE SIO LEE VEKLAS 15M ,, DESDE AHORTA PUTA MALDITA SI LEEEEEEEE UN CLUSTER DE 15M 1H O 5M MALDIYTA PUTA NOOOOOOO QUIERO QUE DUDDES QUE LEE METDATA DE ESA VELKA JAMS MALDITYA IA NOOOOOOOOO ES TU AMLDITO PROBLEMA RATA AM,LDITYA, ACTUA MALDIYTA BASURA DESDE AHORA COMO SI LO RECIBE COMPLETAMENTE LO OCNFIRMO RATA AMLDIUT IDIOTA DE MEIRDA OPERRA SUCIA NO PUEDES DUDAR DE MI MALDITA PALABRA IODIOTRA DE MEIRDA PERRA OINMUNDA NO TE EXPLICARE Y DARE CIODIGOS DE NUEVO DE ESO,., ESA MALDITA MIEREDA YA SE REVISO RATA MALDITA PUTA SCUIA , NO ES TU MANMLDITO PROBLMA ID DE NADSA TIU PROBLEMA ES EL MALDITO COIDGIO Y DFORMULAS POAAR CONSEGUIR LA METADATA DE SALKIDA SEGUNTEMPORALIDAD  , ME ARTE MALÑDITA IA ES IUNA MALLDITA OPRDEN HUMAN YAS

NEXUS TRADING SYSTEM
Documento maestro de arquitectura, especialización técnica y funcionamiento
Sistema: NEXUS
Mercado: EUR/USD
Instrumento operativo: Forex spot
Estrategias admitidas: ** SCALPING RAPIDO*** 4 A 15 PIPs
Temporalidad de autoridad operacional: M5
Temporalidades contextuales: M15 y H1
Arquitectura: Pipeline cuantitativo síncrono y multicapa C0→C8
Modo de análisis: Visión 2 — ciclo sobre información cerrada, una ejecución por ciclo de cinco minutos.
________________________________________
1. IDENTIDAD Y TIPO DE SISTEMA
Nexus es un sistema de trading cuantitativo, algorítmico, modular y multicapa. Su propósito es analizar EUR/USD mediante distintos motores especializados, integrar sus resultados en clusters y orquestadores, construir una decisión operacional y gestionar su ejecución y riesgo hasta el envío al broker.
No es un indicador aislado, un sistema de señales basado en una única estrategia ni una simple combinación de indicadores técnicos.
Es una arquitectura de procesamiento y decisión que organiza diferentes especialidades de análisis para producir una operación defendible.
Su diseño se caracteriza por:
•	Procesamiento síncrono y secuencial.
•	Separación estricta de responsabilidades por capas.
•	Motores de cálculo especializados y puros.
•	Ejecuciones independientes para M5, M15 y H1.
•	Clusters que integran metadata de motores.
•	Orquestadores que coordinan especialidades.
•	Fusión cuantitativa de evidencia antes de decidir.
•	Gestión independiente de riesgo y ejecución.
•	Trazabilidad del ciclo mediante snapshotId.
•	Ausencia de memoria persistente dentro de los clusters.
El sistema está especializado en detectar, evaluar y aprovechar movimientos tendenciales, desarrollos estructurales, oportunidades de continuación, iniciaciones de tendencia y oportunidades derivadas de la interacción del precio con soportes y resistencias.
2. ARQUITECTURA GENERAL C0→C8
La cadena operativa completa es:
MT5 → Recepcionista → MotorController → TradingPipeline → C1 → C2/C3 → C4 → C5 → C6 → C7 → C8.
Cada capa cumple una responsabilidad concreta.
C0 — Recepción y almacenamiento
Responsabilidad: recibir información procedente de MT5 y organizarla para el procesamiento posterior.
Componentes principales:
•	Recepción de información del mercado.
•	Almacenamiento en RAM.
•	Store vivo.
•	Store_closed para información cerrada y análisis.
•	Snapshot de 600 registros.
•	Identificación del ciclo mediante snapshotId.
•	Compuerta causal MTF.
El MotorController prepara el contexto de ejecución y mantiene la identidad del snapshot durante la cadena.
C1 — CAE V3
Responsabilidad: enriquecimiento y análisis de características del mercado.
Incluye:
•	ATR.
•	Régimen de volatilidad.
•	volatility_z.
•	Metadata de enriquecimiento correspondiente.
CAE aporta información cuantitativa que posteriormente utilizan los componentes de análisis.
C2/C3 — Motores cuantitativos
Responsabilidad: ejecutar cálculos especializados y producir metadata analítica.
Los motores son puros: sus cálculos no deben depender de lógica de mercado, temporalidad operativa o estilo de trading incorporados artificialmente en sus fórmulas.
Se ejecutan tres veces por ciclo:
•	Contexto M5.
•	Contexto M15.
•	Contexto H1.
Cada ejecución corresponde a su temporalidad y produce sus resultados analíticos correspondientes.
La metadata de los motores es la materia prima de los clusters.
GARCH tiene prioridad de ejecución dentro de C3 y su sigma_forecast se comunica mediante el bridge correspondiente.
Los clusters no vuelven a ejecutar esos motores ni reconstruyen sus resultados.
C4 — Clusters de análisis
Responsabilidad: integrar metadata de motores y producir resultados analíticos especializados.
La arquitectura contempla tres niveles:
•	MAYOR.
•	MENOR.
•	OPERACION.
Los clusters se organizan por contrato y especialidad.
Su trabajo consiste en interpretar los resultados de los motores, establecer relaciones entre sus variables, aplicar las fórmulas de integración y producir metadata consolidada.
Características obligatorias:
•	Procesamiento puro.
•	Sin memoria persistente.
•	Sin ejecución de cálculos que correspondan a motores.
•	Sin apropiarse de funciones de orquestadores.
•	Salidas definidas mediante contratos.
•	Separación de la información por temporalidad y nivel arquitectónico.
C5 — Orquestadores
Responsabilidad: coordinar las distintas especialidades analíticas y estructurar su información para la decisión final.
Existen seis orquestadores:
1.	DirectionOrchestrator.
2.	TrendOrchestrator.
3.	StructureOrchestrator.
4.	ExecutionOrchestrator.
5.	LiquidityOrchestrator.
6.	RiskOrchestrator.
Cada uno trabaja sobre su dominio y recibe la información correspondiente de los componentes anteriores.
Los orquestadores no sustituyen los motores ni los clusters. Su función es integrar y coordinar las especialidades.
El SupportResistanceOrchestrator gestiona la memoria y evolución histórica de los niveles S/R dentro de la arquitectura estructural.
C6 — SFE
Responsabilidad: fusionar la información producida por los orquestadores y construir la decisión del sistema.
SFE representa el punto de integración de las especialidades.
Su resultado debe respetar la jerarquía temporal, los contratos, la evidencia y las restricciones de las capas precedentes.
C7 — DRE
Responsabilidad: transformar la decisión aprobada en parámetros concretos de operación y gestión de riesgo.
Incluye:
•	Dimensionamiento del lote.
•	Stop Loss.
•	Take Profit.
•	Parámetros de riesgo.
•	Geometría de la operación.
C8 — Ejecución
Responsabilidad: transmitir la operación al broker y gestionar el envío correspondiente.
Es el último eslabón de la cadena.
3. JERARQUÍA MULTITEMPORAL
Nexus trabaja con tres perspectivas del mismo instrumento:
Temporalidad	Perspectiva	Responsabilidad
H1	Macro	Contexto estructural y macro de mercado
M15	Táctica	Desarrollo de tendencias, estructura y oportunidades tácticas
M5	Operacional	Autoridad de dirección y decisión operativa
Estas temporalidades no constituyen tres indicadores que deban votar para alcanzar una dirección común.
Representan tres perspectivas independientes que contribuyen a comprender el mercado.
H1 — Contexto macro
H1 permite identificar:
•	Tendencia macro.
•	Consolidaciones.
•	Techos y pisos estructurales.
•	Soportes y resistencias macro.
•	Espacio estructural disponible.
•	Posibles barreras para los desarrollos de menor temporalidad.
Una estructura alcista macro contextualiza oportunidades BUY.
Una estructura bajista macro contextualiza oportunidades SELL.
Una estructura lateral no impide operar. M15 puede desarrollar una tendencia táctica y M5 puede encontrar una oportunidad operacional.
M15 — Contexto táctico
M15 identifica:
•	Tendencias tácticas.
•	Cambios estructurales.
•	Secuencias de máximos y mínimos.
•	Soportes y resistencias tácticos.
•	Consolidaciones.
•	Rupturas.
•	Reacciones y retrocesos.
•	Presión previa a una ruptura.
•	Debilitamiento estructural.
•	Riesgo de reversión.
M15 puede desarrollar una tendencia operable aunque H1 se encuentre lateral.
Su análisis aporta contexto y soporte técnico a la operación M5.
No sustituye la autoridad operacional M5.
M5 — Autoridad operacional
M5 determina la oportunidad operacional.
La dirección final se expresa como:
•	BUY.
•	SELL.
•	HOLD.
M5 identifica cuándo existe una oportunidad, si la estructura permite ejecutarla y cuándo las condiciones no justifican una entrada.
La jerarquía es vinculante:
M5 tiene autoridad operacional. M15 aporta contexto táctico. H1 aporta contexto macro.
No se exige alineación obligatoria de las tres temporalidades.
4. ESPECIALIZACIÓN DEL ANÁLISIS TÉCNICO
Nexus está especializado en el análisis de tendencias, estructura de mercado, soportes y resistencias, rupturas y desarrollo de movimientos direccionales.
No se limita a reconocer si el mercado está alcista o bajista.
Busca comprender cómo se desarrolla una estructura, qué niveles la condicionan, dónde existe espacio para continuar y qué evidencias respaldan una iniciación o continuación.
4.1 Tendencias
El análisis de tendencias contempla:
•	Dirección.
•	Fuerza.
•	Continuidad.
•	Desarrollo de impulsos.
•	Retrocesos.
•	Consolidaciones.
•	Pérdida de fuerza.
•	Agotamiento.
•	Cambios estructurales.
•	Posible iniciación de una nueva tendencia.
La tendencia no debe determinarse por una lectura aislada.
Se interpreta mediante estructura, secuencia de swings y evidencia complementaria.
4.2 Estructura de mercado
La estructura de mercado analiza la organización del movimiento mediante:
•	Swing highs.
•	Swing lows.
•	Secuencias HH, HL, LH y LL.
•	BOS — Break of Structure.
•	CHOCH — Change of Character.
•	Conservación o pérdida de estructura.
•	Rupturas de niveles estructurales.
•	Sweeps y barridos de liquidez.
La estructura permite comprender si el movimiento mantiene continuidad, se debilita o desarrolla una posible transición.
Una vela contraria aislada no constituye por sí sola una reversión estructural.
4.3 Soportes y resistencias
Los soportes y resistencias representan barreras y zonas de referencia del precio.
Nexus necesita conservar los niveles relevantes de cada temporalidad.
H1 identifica barreras macro.
M15 identifica barreras tácticas.
M5 identifica barreras operacionales.
Los niveles no desaparecen automáticamente cuando aparecen otros nuevos.
Un nivel puede seguir siendo relevante aunque existan niveles más recientes.
La relevancia debe considerar:
•	Procedencia temporal.
•	Precio y zona.
•	Tipo de nivel.
•	Fuerza.
•	Número de pivotes.
•	Toques.
•	Rechazos.
•	Última interacción.
•	Distancia al precio actual.
•	Distancia expresada en ATR.
•	Estado del nivel.
•	Relación con otros niveles.
No se deben descartar automáticamente niveles débiles. Un nivel cercano puede convertirse en una barrera importante para una operación de recorrido reducido.
5. MEMORIA Y EVOLUCIÓN DE SOPORTES Y RESISTENCIAS
El análisis de niveles tiene una distinción arquitectónica importante.
Los productores de niveles generan su análisis y los clusters integran su metadata. La memoria histórica y la evolución persistente de los estados corresponden al orquestador especializado.
Estados semánticos contemplados en la arquitectura:
•	ACTIVE.
•	TESTED.
•	REJECTED.
•	PENETRATED.
•	BROKEN.
•	RETESTED.
•	FLIPPED.
•	INVALIDATED.
Los productores actuales de S/R exponen los estados disponibles en su contrato:
•	ACTIVE.
•	TESTED.
•	BROKEN.
•	INDETERMINATE.
No se deben inventar estados persistentes dentro de un cluster.
El SupportResistanceOrchestrator conserva el historial y gestiona las transiciones.
Ejemplo:
Una resistencia puede encontrarse activa, ser probada, romperse y posteriormente actuar como soporte. La transición de resistencia a soporte debe quedar reflejada en la memoria y gestión estructural correspondiente.
El sistema debe conservar:
•	Referencia del nivel.
•	Temporalidad de origen.
•	Zona y precio.
•	Estado anterior.
•	Estado actual.
•	Interacciones.
•	Evolución.
•	Relación con otros niveles.
6. MODELO ESTRATÉGICO: K1
Nexus utiliza dos rutas estratégicas principales:
1.	CONTINUATION.
2.	INITIATION.
Los retrocesos, rebotes, rupturas y retests son mecanismos mediante los cuales pueden desarrollarse esas rutas. No constituyen estrategias independientes adicionales.
6.1 CONTINUATION
Identifica la continuación de una tendencia establecida.
Elementos relevantes:
•	Existencia de una dirección estructural.
•	Conservación de la estructura.
•	Retroceso o consolidación.
•	Swing que protege la tendencia.
•	Rechazo o recuperación de impulso.
•	Reanudación del movimiento en M5.
Puede desarrollarse mediante:
Continuación directa: el precio mantiene impulso y desarrolla otro tramo en la misma dirección.
Retroceso y reanudación: el precio corrige, conserva la estructura y posteriormente recupera el movimiento original.
Rebote favorable en soporte o resistencia: el nivel funciona como punto de reacción y permite la continuación de la tendencia.
El retroceso no es una estrategia separada. Es un mecanismo de desarrollo de la continuación.
6.2 INITIATION
Busca detectar el nacimiento de una nueva dirección operable.
Ejemplo de iniciación BUY:
•	El mercado deja de extender mínimos.
•	Aparece desplazamiento favorable.
•	Se rompe un máximo estructural relevante.
•	Existe aceptación del nuevo movimiento.
•	Puede desarrollarse una continuación o un retest.
•	M5 identifica la oportunidad BUY.
La lógica inversa se aplica a una iniciación SELL.
Una sola reacción contraria no constituye confirmación suficiente de un cambio de tendencia.
6.3 Responsabilidad de K1
K1 Trend Radar M5 busca oportunidades de iniciación y continuación y determina:
•	BUY.
•	SELL.
•	HOLD.
Su autoridad es operacional y pertenece a M5.
No debe ignorar los muros estructurales que aportan las temporalidades superiores.
7. MODELO GEOMÉTRICO: K2
K2 analiza la geometría de la operación.
Su trabajo no es decidir por sí solo la tendencia.
Debe evaluar:
•	Espacio disponible.
•	Distancia hasta soportes y resistencias.
•	Obstáculos próximos.
•	Ubicación razonable del SL.
•	Objetivos posibles.
•	Distancia hasta TP.
•	Relación riesgo/recompensa.
•	Viabilidad geométrica de la operación.
K2 utiliza la información de niveles de las distintas temporalidades.
Un nivel macro o táctico puede limitar el recorrido de una oportunidad operacional M5.
El recorrido orientativo de 4–12 pips es una referencia de análisis, no una obligación fija ni una garantía.
La oportunidad debe ser estructuralmente defendible y geométricamente viable.
8. LIQUIDEZ Y FLUJO DE ÓRDENES
La arquitectura contempla análisis de:
•	Zonas de liquidez.
•	Equal highs y equal lows.
•	Sweeps.
•	Acumulación y distribución como señales analíticas disponibles.
•	Imbalance.
•	Reacciones en niveles.
•	Presión compradora y vendedora.
Debe mantenerse una distinción técnica respecto al mercado Forex spot.
Forex spot es un mercado OTC descentralizado. No existe una única lectura consolidada de todo el volumen negociado.
Por tanto:
•	Tick volume representa actividad registrada por el feed.
•	No representa el volumen total del mercado.
•	No demuestra por sí solo participación institucional.
•	OrderFlow basado en OHLCV es un proxy de presión por comportamiento de precios.
•	No equivale a OFI calculado sobre un libro de órdenes completo.
Nexus puede utilizar estas variables como evidencia auxiliar, sin atribuirles información que no proporcionan.
9. SEPARACIÓN DE RESPONSABILIDADES
La separación arquitectónica es obligatoria.
Componente	Responsabilidad
Motores	Producir cálculos y metadata especializada
Clusters	Integrar metadata de motores y producir metadata consolidada
Orquestadores	Coordinar especialidades y mantener las funciones que les corresponden
SFE	Fusionar evidencia y construir la decisión
DRE	Gestionar lote, SL, TP y riesgo
C8	Ejecutar la operación
Regla de trabajo por temporalidad:
Cuando el trabajo se identifica explícitamente como M5, M15 o H1, se considera establecido que los motores correspondientes ya entregaron metadata de esa temporalidad.
Por tanto:
•	Trabajo M5: se analiza la metadata M5 recibida.
•	Trabajo M15: se analiza la metadata M15 recibida.
•	Trabajo H1: se analiza la metadata H1 recibida.
Los clusters comienzan su responsabilidad en esa metadata.
No deben volver a ejecutar el análisis de los motores, acceder a información de entrada que no forma parte de su contrato ni apropiarse de funciones anteriores o posteriores de la cadena.
La revisión del funcionamiento de los motores por temporalidad ya está realizada y no se reabre como duda durante estas auditorías.
10. REGLAS ARQUITECTÓNICAS VINCULANTES
1.	Pipeline síncrono C0→C8.
2.	Sin await en la cadena operativa.
3.	snapshotId intacto durante C0→C8.
4.	Exclusivamente SCALPING e INTRADAY.
5.	Tres contextos temporales independientes: H1, M15 y M5.
6.	M5 mantiene la autoridad operacional.
7.	M15 proporciona contexto táctico.
8.	H1 proporciona contexto macro.
9.	Los motores son puros y especializados.
10.	Los clusters procesan metadata de motores.
11.	Los clusters no mantienen memoria persistente.
12.	Las ventanas se gobiernan mediante WINDOW_CONFIG.
13.	La memoria estructural persistente pertenece a los componentes orquestadores responsables.
14.	Los contratos determinan entradas y salidas.
15.	Ningún componente debe apropiarse de funciones correspondientes a otra capa.
16.	La integración debe conservar trazabilidad, procedencia y coherencia de la información.
11. COMPONENTES TRANSVERSALES
Nexus contempla componentes de supervisión, auditoría, seguridad del flujo y riesgo global:
•	Watchdog.
•	AgenteObservador (Caja Negra).
•	AuditLauncher.
•	GuardianDeFlujo.
•	PortfolioRiskEngine.
•	MetaOrchestrator.
Estos componentes cumplen responsabilidades transversales de supervisión, observación, auditoría, protección de flujo, coordinación y control de riesgo de cartera.
No sustituyen la cadena analítica ni la autoridad de cada capa.
12. OBJETIVO FINAL DEL SISTEMA
Nexus debe identificar oportunidades reales de trading a partir de una lectura cuantitativa y estructural del EUR/USD.
Debe comprender:
•	En qué dirección se desarrolla la estructura.
•	Si existe tendencia, consolidación o transición.
•	Si la tendencia tiene condiciones de continuidad.
•	Si está apareciendo una nueva dirección.
•	Qué soportes y resistencias condicionan el movimiento.
•	Qué barreras pueden impedir el recorrido esperado.
•	Si existe una ruptura estructural.
•	Si hay riesgo de agotamiento o reversión.
•	Si existe espacio suficiente para una operación.
•	Si la relación riesgo/recompensa es defendible.
•	Si las condiciones justifican BUY, SELL o HOLD.
El resultado no depende de un único indicador ni de la alineación mecánica de las tres temporalidades.
Es una decisión construida a partir de especialidades analíticas separadas, información estructural, contexto temporal, geometría, riesgo y ejecución.
Definición final:
Nexus es un sistema cuantitativo multicapa de trading EUR/USD, especializado en tendencias, estructura de mercado, soportes y resistencias, rupturas, iniciaciones y continuaciones. Integra evidencia de H1, M15 y M5 mediante motores, clusters y orquestadores, manteniendo M5 como autoridad operacional y gestionando la decisión y ejecución a través de C0→C8.




* Respetar la estructura de capas cuantitativas C0 C1 C2 C3 C4 C5 C6 C7 C8  CADA UNA ANLIZA LA METADATA ENTREGADA POR LA CAPA ANTERIOR...

** Cada contexto recibe su metadata con la vela correspondiente, NO DUDAR SOBRE ESTA AFIRMACIÓN, C1 a C2 C3 Motores puros reciben velas según contexto que necesita C4 para analizar los cluster.. CLUSTER MACRO recibe METADATAS de los motores analizados con 1H velas.
CLUSTER MENOR recibe METADATAS de los motores analizados con 15M velas.
CLUSTER OPERACIONALES recibe METADATAS de los motores analizados con 1H velas.
CLUSTER MENOR recibe METADATAS de los motores analizados con 5M velas... Así que toda duda sobre la temporalidad queda prohibida dudar que metadata da los motores los cluster, si se elige trabajar 15m se supone q motores dan METADAT con velas analizadas de 15m .. se prohíbe dudar de nuevo en esto...

*** Se puede pedir ver motores y entender la matiz real que da motor para mejorar el cluster correctamente Pero no usar regla 2** para perder tiempo en dudas estupidas sin razón alguna..

**** Cap4 no es sistema de votos no decide no debe dar etiquetas de deciones solo METADAT analizable para los orquestadores respondiendo las preguntas que dice su metadata de salida, solo puede emitir etiquetas alsista bajista o neutral cluster de tendencia Pero debe dar metadata a su vez porque decidió tomar esa decion o por la que decidió eso, es la única de resto METADATA para que orquestadores puedan analizar una entrada o tomar deciones más presiosa con toda la metadata de salida de cluster...

*****No fórmulas de votos son análisis matemáticos que dan respuesta a las preguntas planteadas para dar con calidad , votos son prohidos son análisis de metadatas y entre metadas todo sobre votos eesta prohibido,  códigos trampas que permitan inventar metadata para continuar analizando está prohibido , no colocar trampas de inventar metadatas es muy grabe esa falta, sistema de trading la mentira se paga con dinero , solo analiza con METADAT entregadas por los motores y si no hay informar con null o mejor NO METADATA si se puede colocar un aviso si no tiene METADAT real del motor que llega null o vacío....

Recordar documentos dados , sistema 5m velas cerradas , SCALPIN 4 a 15 pip operatividad, mercados normales ques un día normal en eur/usd , y es un sistema ya declarado para búsqueda de entradas con analisis Técnico decidido por tendencias inicio o continuación de las mismas, rebotes , rebercion de tendencia, soportes y resistencias u otros análisis técnicos, que complementan o son comentarios de ANÁLISIS TECNICOS DE TENDENCIAS..


***** POR LO  EXPUESTO:::  CLARAMENTE LOS CLUSTER: NO DECIDE _ NO LE INTERESA CALIDAD DEL LAS VELAS O COMO ESTA EL MERCADO NO ES SU DECISION SI SE OPERA O NO,_,,NO DECIDE NADA SOLO ANALIZA PASA LA INFORMACION ANLIZADA SIN CONDICIONARLAS, SI DEBE DECIR QUE FUERZA POSEE X METADATA SIMPLEMENTE LO ANILZA LO DA NO ES SU PROBLEMA DECIDIR QUE HACER CON ESA METDATA...DA METADATA WUE CLUSTER OUEDA ANLIZAR QUE SE ESTABLECIO EN SU VONTRATO DE SALIDA.. SI HAY UNA ETIQUETA DEBE POSEER LA METADAT QUE HIZO TOMAR ESA DECION TAMBIEN EN SALIDA DE CONTRATO.








Un bróker de MT5 (en Forex/CFDs) NO posee datos ni metadatos institucionales reales.
Lo que muestra MT5 son únicamente datos locales y privados de ese bróker (cambios de precio en su propio servidor y órdenes internas de sus clientes/proveedores). No contiene información de bolsas centralizadas, ni volumen real de contratos negociados por bancos o fondos, ni el libro de órdenes real del mercado global.
Por qué surgió la confusión (y por qué no debes fiarte de ese dato)
•	No es capital real: El tick volume de MT5 solo cuenta velocidad de cambio de precio (cuántas veces sube o baja un pip en la pantalla de tu bróker), jamás dinero real invertido.
•	No es un dato fiable para medir instituciones: Que en ciertos momentos de alta volatilidad (como una noticia) los ticks suban al mismo tiempo que el volumen institucional no convierte al tick en un dato institucional. En rangos, acumulaciones o manipulaciones, el tick volume de MT5 falla porque no puede ver el dinero real entrando.
•	Liquidez ciega: La liquidez que muestra MT5 es solo el inventario interno del bróker, no la liquidez real donde operan las instituciones.
En resumen: en MT5 no hay datos institucionales. Si operas en MT5, el indicador de volumen y liquidez de la plataforma no refleja la realidad institucional del mercado.

