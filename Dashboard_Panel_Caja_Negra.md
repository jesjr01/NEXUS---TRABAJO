# DOCUMENTO MAESTRO ÚNICO: CAJA NEGRA FORENSE Y PANEL UI (NEXUS)
## Arquitectura Real de Archivos, Trazabilidad Backend ↔ UI y Guía de Inteligencia Disponible para el Futuro Cerebro Principal

> [!IMPORTANT]
> ### 📍 RUTAS FÍSICAS EXACTAS EN DISCO (`nexusPath` / `getNexusDataDir`)
> Resueltas por [`app/lib/nexus-paths.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/lib/nexus-paths.ts) en orden de prioridad: `NEXUS_DATA_PATH` → `%APPDATA%\ai-studio-applet\nexus_data` (Electron Windows) → `process.cwd()/nexus_data` (Desarrollo local).
>
> * **Trazas crudas por Par / Estilo / Fecha:**  
>   `<nexus_data>/CAJA_NEGRA/EURUSD/SCALPING/<YYYY-MM-DD>/[APROBADA | RECHAZADA]/`  
>   Contiene snapshots `TRACE-C5-ORQUESTADOR-*`, `NEURONAS-C6-*`, `N-GEO-05-*`, `TRACE-C6-FUSION-*` y `RECHAZO-C6-K1/K2-*`.
> * **Persistencia aislada del Narrador Global Lateral H1:**  
>   `<nexus_data>/CAJA_NEGRA/narradores_globales/lateralidad/`  
>   (`estado_activo.json`, `indice_episodios.json`, `episodios/*.json`, `resumen_dia.md`)
> * **Libros consolidados del Panel (`<nexus_data>/CAJA_NEGRA/panel_caja_negra/`):**
>   * `libro_decisiones.json` (histórico maestro de decisiones, máx. 500 ticks activos en libro)
>   * `libro_clusters.json` (histórico de cruces C5 → C6 para Pullback y Reversión)
>   * `metricas_consolidadas.json` (resumen agregado de evaluaciones, sesiones y rankings)
>   * `aprobados_neuronas.json` (retención permanente de `ENTRY_FOUND` de las neuronas `01..05` y `L01..L02`)
>   * `narrador_forense.json` y `narrador_bitacora.md` (spans activos, contadores `Trigger↔Micro` / `Trend↔Dir` y bitácora)
>   * `ngeo05_narrador.json` y `ngeo05_bitacora.md` (auditoría `N-GEO-05`, puente K2 y verificación ex-post M5)
>   * `k1_outcome_analysis.json` (evaluación ex-post `MFE`/`MAE` hasta 48 velas de aprobaciones K1 vs bloqueos K2/C7)
>   * `lateral_evaluacion_eventos.json` y `lateral_evaluacion_eventos.md` (vigilante/narrador de efectividad `L-01` / `L-02`, timing y auditoría de metadata)
>   * `trend_direccion/daily/` (secciones 24H de velas, Trend, Dirección `1H/15M/5M/Micro`, muros S/R, eventos e inteligencia diaria)
>   * `period_stats/{daily,weekly,monthly}/` (estadísticas particionadas por día, semana y mes con comparación vs período previo)

**DOCUMENTO ID:** `NEXUS-DOC-CAJA-NEGRA-V4` (Documento Maestro Único — reemplaza y consolida las notas dispersas de Caja Negra + Panel UI)  
**VERSIÓN DEL SISTEMA DOCUMENTADO:** 7 Estrategias (`01..05` TREND + `L01..L02` LATERAL), `N-GEO-01..05`, `MODO_GOBIERNO_CAPA6_VIGENTE = 'GOBIERNO_ACTIVO'`, Dirección `1H` viva, Vigilante Lateral `L-01/L-02` y Panel de 6 Pestañas.  
**REFERENCIA RELACIONADA DE CAPA 6:** [000. capa 6 funcionamiento.md](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/nexus_data/registro_reparaciones/SITEMAS%20NEXUS/000.%20capa%206%20funcionamiento.md)

---

## 1. ARQUITECTURA GENERAL: CÓMO VIAJA EL DATO HASTA EL PANEL

```
[1] PRODUCTORES EN TIEMPO REAL (Capas 4, 5, 6 y Narrador Lateral)
    ├─ EURUSD_SignalRouter.ts ──► AgenteObservador.capturarRastro() ──► BlackboxWorker.js (Worker Thread)
    │     Escribe en CAJA_NEGRA/<PAR>/<ESTILO>/<FECHA>/[APROBADA|RECHAZADA]/
    │     (NEURONAS-C6, N-GEO-05, TRACE-C6-FUSION, RECHAZO-C6-K1/K2)
    └─ Capa6Pipeline.ts ──► GobiernoRegimenCapa6.ts (GOBIERNO_ACTIVO) ──► NarradorGlobalLateral.ts
          └─► CajaNegraNarradorLateral.ts escribe en CAJA_NEGRA/narradores_globales/lateralidad/

[2] BACKEND FORENSE Y ANALIZADORES (/api/caja_negra/route.ts)
    Escanea CAJA_NEGRA (ignorando SYS, _AUDIT, panel_caja_negra), consolida en panel_caja_negra/ y ejecuta:
    ├─ ForensicNarrator.ts          (Spans activos + alineación 1H/15M/5M/Micro/Trigger)
    ├─ TrendDirectionNarrator.ts    (Serie 24H + Dir 1H viva + S/R + Eventos N-01..N-05)
    ├─ TrendDirectionIntelligence.ts(Tablero 7 pilares + acoplamiento + buckets pips + divergencias)
    ├─ NGeo05Narrator.ts            (Auditoría N-GEO-05 + puente GEO/K2 + ex-post 6 velas)
    ├─ K1OutcomeAnalyzer.ts         (Ex-post MFE/MAE 48v de N-01..N-05 y L-01..L02 por 8 pilares)
    ├─ LateralNeuronOutcomeAnalyzer.ts (Efectividad L-01/L-02, timing, Fase B y auditoría metadata)
    ├─ PeriodPartitioner.ts         (Particionado daily/weekly/monthly + deltas vs período previo)
    └─ NarradorLateralReader.ts     (Lectura aislada de episodios/hitos H1 + inyección lateralAnalysis)

[3] ENDPOINT & STREAMING
    └─ GET /api/caja_negra?format=json (carga inicial / filtros por fecha o episodio)
    └─ GET /api/caja_negra             (SSE cada 2500ms; empuja solo si cambia payload.hash)

[4] INTERFAZ UI (app/components/features/caja-negra/)
    BlackboxDashboard.tsx (Contenedor de 6 pestañas)
    ├─ DECISIONS        ──► Veredictos K1/K2/C7, Radar, PeriodStats, ForensicNarrator, Muro Forense
    ├─ TREND_DIR        ──► TrendDirectionTab.tsx + TrendDirectionIntelSections.tsx
    ├─ CLUSTERS         ──► Auditoría cruces C5 -> C6 (Pullback & Reversión)
    ├─ APPROVED         ──► Histórico permanente ENTRY_FOUND + K1OutcomePanel.tsx
    ├─ NGEO05           ──► Auditoría N-GEO-05 + puente K2 + ex-post + muestra Micro
    └─ NARRADOR_LATERAL ──► NarradorLateralTab.tsx + LateralNeuronMonitorPanel.tsx
```

---

## 2. PARTE A — SISTEMA BACKEND: QUÉ ARCHIVOS HAY, PARA QUÉ SIRVEN Y CÓMO FUNCIONAN

### 2.1 Infraestructura de Captura, Rutas y Montaje
| Archivo | Qué es y exactamente qué hace |
|---|---|
| [`nexus_blackbox_system/AgenteObservador.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/nexus_blackbox_system/AgenteObservador.ts) | Proxy singleton global (`__nexus_agente_observador`) desacoplado de las capas de trading. Levanta de forma perezosa (`lazy`) un `Worker` apuntando a `nexus_blackbox_system/BlackboxWorker.js` y envía mensajes `SAVE_TRACE` (`APROBADA`, `BLOQUEO`, `ERROR`, `RECHAZADA`) sin bloquear el hilo principal ni afectar la ejecución. |
| [`nexus_blackbox_system/BlackboxWorker.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/nexus_blackbox_system/BlackboxWorker.ts) / `.js` | Hilo secundario encargado de escribir los archivos `.json` inmutables en disco bajo `CAJA_NEGRA/<PAR>/<ESTILO>/<FECHA>/<ESTADO>/`. |
| [`app/lib/nexus-paths.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/lib/nexus-paths.ts) | Resuelve la ruta raíz de `nexus_data` (`getNexusDataDir()`, `nexusPath(...)`) para compatibilidad transparente entre Electron instalado (`%APPDATA%\ai-studio-applet\nexus_data`) y desarrollo (`process.cwd()/nexus_data`). |
| [`app/page.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/page.tsx) y [`Sidebar.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/layout/Sidebar.tsx) | `Sidebar.tsx` ofrece el botón de navegación a la vista `caja_negra`; `page.tsx` monta `<BlackboxDashboard />` cuando `activeView === 'caja_negra'`. |

### 2.2 Motores de Análisis y API (`app/api/caja_negra/`)
| Archivo | Qué hace exactamente y qué archivos lee/escribe |
|---|---|
| [`route.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/route.ts) | **Orquestador central del Backend.** Escanea particiones recientes de `CAJA_NEGRA` (ignorando `SYS`, `_AUDIT` y `panel_caja_negra`). Reconstruye `TickForensicSnapshot` (`market`, `trends H1/M15/M5`, `directions H1/M15/M5/Micro`, `trigger`, `walls` y respuestas de neuronas), discrimina vetos `K1` vs `K2` vs `C7`, cruza `clusterAudit` (`Pullback` & `Reversión`), actualiza `libro_decisiones.json`, `libro_clusters.json`, `aprobados_neuronas.json` y `metricas_consolidadas.json`. Invoca los 7 analizadores especializados y expone `GET ?format=json` y `GET` SSE (cada 2.5s si cambia `payload.hash`). |
| [`ForensicNarrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/ForensicNarrator.ts) | **Narrador Forense tick a tick.** Normaliza direcciones (`normalizeCanonicalDir`), rastrea spans activos (`trend_h1`, `trend_m15`, `trend_m5`, `dir_h1`, `dir_m15`, `dir_m5`, `dir_micro`) indicando desde qué tick/hora/precio siguen vigentes, y calcula `PillarCounters` (`triggerVsMicro`, `h1TrendVsDir`, `m15TrendVsDir`, `m5TrendVsDir`). Persiste `narrador_forense.json` y `narrador_bitacora.md` (máx. 500 entradas). |
| [`TrendDirectionNarrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/TrendDirectionNarrator.ts) | **Motor del Visor 24H.** Fusiona trazas vivas `C5_LIVE` (incluyendo `direction_state.macro` para **Dirección 1H real**) con replay de motores (`TrendGeometryEngineV1`, `DirectionalMovementEngineV1`, `MicroCandleDirectionEngine`, `SupportResistanceEngineV2`, `MacroTrendCluster`, `MacroDirectionCluster`, `TacticalTrendCluster`, `OperationalTrendCluster`, `DirectionalCluster`). Detecta reacciones/rupturas S/R, ciclo de eventos `N-01..N-05` (`START`/`PENDING`/`APPROVED`/`OFF`), brechas horarias y guarda archivos diarios en `panel_caja_negra/trend_direccion/daily/`. |
| [`TrendDirectionIntelligence.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/TrendDirectionIntelligence.ts) | **Analizador estadístico de los 7 Pilares.** Genera `TDLiveBoard` (estado vivo de `TREND_H1`, `TREND_M15`, `TREND_M5`, `DIR_H1`, `DIR_M15`, `DIR_M5`, `MICRO_M5` y sus contrastes), clasifica cada giro por acoplamiento (`EXPANSION_FUERTE`, `ACOPLADO_SIGUIENDO`, `DENTRO_EN_RETROCESO`, `DESACOPLADO_EN_CONTRA`, `NUNCA_LA_SIGUIO`, `RUIDO_CORTO`, `EN_EVALUACION`), mide buckets de pips (`<3p`, `3-5p`, `6-9p`, `10-13p`, `>=15p`), combinaciones y divergencias. |
| [`NGeo05Narrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/NGeo05Narrator.ts) | **Auditor forense de `N-GEO-05`.** Registra cada evaluación `ROMPE`/`NO_ROMPE`/`NOT_AVAILABLE`, detalle del muro (`H1/M15/M5`, `zoneLow..zoneHigh`, confluencias, toques/rechazos), puente `N-GEO-01 -> K2`, muestra de `MicroDirection`/`Dir 5M/15M/1H`/`Trend 1H` y verificación ex-post a 6 velas M5 (`ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`, `SIN_LLEGADA`). Persiste `ngeo05_narrador.json` y `ngeo05_bitacora.md`. **Nota futura:** `N-GEO-05` se eliminará cuando las otras 5 neuronas (`01..05` de `TREND`) integren su propia evaluación de ruptura como ya lo hacen las laterales (`L-01`/`L-02`). |
| [`K1OutcomeAnalyzer.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/K1OutcomeAnalyzer.ts) | **Evaluador ex-post de aprobaciones K1.** Evalúa señales de `N-01..N-05` y `L-01..L-02` hasta 48 velas M5 (techo uniforme `25p`), separando ejecutadas vs bloqueadas por K2/C7. Clasifica el movimiento (`EXITO_25P`, `BUENA`, `PRODUCTIVA`, `CORTA`, `PERDEDORA`, `EN_CURSO`, `SIN_VELAS`) y cruza MFE/win-rate contra los **8 pilares** (`trendH1`, `dirH1`, `trendM15`, `trendM5`, `dirM15`, `dirM5`, `dirMicro`, `trigger`). Persiste `k1_outcome_analysis.json`. |
| [`LateralNeuronOutcomeAnalyzer.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/LateralNeuronOutcomeAnalyzer.ts) | **Vigilante y Narrador de Efectividad Lateral (`L-01` / `L-02`).** Rastrea pulso vivo por tick (`ENTRY_FOUND`, `SEEKING_ENTRY`, `NOT_APPLICABLE`, `DISABLED_BY_REGIME_GOVERNMENT`), sigue hasta 48 velas M5 con `MFE6/12`, `MAE6/12`, llegada a target/midpoint e invalidación, clasifica cada entrada como **`EFECTIVA`**, **`TEMPRANA`**, **`TARDÍA`** o **`MALA_ENTRADA`**, ejecuta Fase B causal (`evaluateL01PostEntryPhaseB` / `evaluateL02PostEntryPhaseB`) para calibrar veredictos de ruptura, compara `EJECUTADA` vs `BLOQUEADA_K2`/`BLOQUEADA_C7` vs `OBSERVADOR_SIN_ORDEN`, y audita qué dimensión de metadata (`chaseFrac`, `legChaseFrac`, `rejectionSource`, `breakoutVerdict`, `alignmentTier`, etc.) está fallando (`failingFocusAlerts`). Persiste `lateral_evaluacion_eventos.json` y `lateral_evaluacion_eventos.md`. |
| [`PeriodPartitioner.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/PeriodPartitioner.ts) | **Particionador Temporal (`daily` / `weekly` / `monthly`).** Consolida decisiones, alineación de pilares, estadísticas `N-GEO-05` y resultados `K1` por período, calculando `PeriodDeltaComparison` frente al período anterior (`MEJORA`, `DESMEJORA`, `ESTABLE`). Persiste en `panel_caja_negra/period_stats/{daily,weekly,monthly}/`. |
| [`NarradorLateralReader.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/NarradorLateralReader.ts) | **Lector solo-lectura de lateralidad H1.** Lee `CAJA_NEGRA/narradores_globales/lateralidad/` (`estado_activo.json`, `indice_episodios.json`, `episodios/*.json`, `resumen_dia.md`), calcula conteo de hitos/cambios H1/disputas/discrepancias y recibe `lateralAnalysis` desde `route.ts` para entregar `NarradorLateralDashboardPayload` unificado. |

### 2.3 Productores de Régimen Lateral y Gobierno (`narradores_globales/` + `GobiernoRegimenCapa6.ts`)
| Archivo | Qué hace |
|---|---|
| [`NarradorGlobalTypes.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/contratos/NarradorGlobalTypes.ts) | Contratos del Narrador Global Lateral y constante vigente `MODO_GOBIERNO_CAPA6_VIGENTE = 'GOBIERNO_ACTIVO'`. |
| [`NarradorGlobalLateral.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/lateralidad/NarradorGlobalLateral.ts) | Evalúa el episodio lateral H1 con ayuda de `DetectorCanalLateralH1.ts`, `EvaluadorPresionH1.ts` y `MaquinaEstadosLateralidad.ts`, integrando `Dir H1` y emitiendo hitos hacia `CajaNegraNarradorLateral.ts`. |
| [`GobiernoRegimenCapa6.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/signal/EURUSD/Scalping/GobiernoRegimenCapa6.ts) | Conecta Capa 6 con `NarradorGlobalLateral`. En modo `'GOBIERNO_ACTIVO'`, habilita `TREND` (`01..05`), `LATERAL` (`L01..L02`) o ambas en `TRANSICION_EN_DISPUTA`, y registra comparativas/discrepancias tras ejecutar K1. |

---

## 3. PARTE B — PANEL UI: QUÉ MUESTRA CADA PESTAÑA Y DE QUÉ ARCHIVO VIENE

Todo el panel vive en [`BlackboxDashboard.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/BlackboxDashboard.tsx) y consume el JSON/SSE de `app/api/caja_negra/route.ts`.

### Pestaña 1 — `DECISIONS` (`Resumen / Decisiones Soberanas`)
Renderizada directamente en `BlackboxDashboard.tsx`:
1. **Mostrador Ejecutivo de Módulos (5 tarjetas de salto rápido):** Resume en vivo `Dirección & Tendencia` (`trendDirection.intelligence`), `Narrador Lateral H1` (`narradorLateral` + `lateralAnalysis` L01/L02), `N-GEO-05 Muros` (`ngeo05Narrator`), `Clústeres C5➔C6` (`clusterAudit`) y `Aprobados Neuronas` (`approvedEvents`).
2. **Estado en Vivo (Último Ciclo M5):** Muestra precio, `tickKey` y `ForensicRadarPanel` (`TREND 1H/15M/5M`, `DIRECTION 1H/15M/5M/Micro`, `TRIGGER` y muros cercanos) leído de `liveStatus.forensic` (`route.ts`).
3. **Estadísticas por Período (`daily` / `weekly` / `monthly`):** Tarjetas comparativas con deltas frente al período previo; alimentado por `periodStatistics` (`PeriodPartitioner.ts`).
4. **Narrador Forense (Bitácora de Spans y Alineación):** Muestra spans activos (`activeSpans`) y contadores `Trigger ↔ Micro`, `Trend 1H ↔ Dir 1H`, `Trend 15M ↔ Dir 15M`, `Trend 5M ↔ Dir 5M`, con filtros `ALL`/`TRANSITIONS`/`TRIGGER_MICRO`; alimentado por `narrator` (`ForensicNarrator.ts`).
5. **Matriz de Sesiones UTC, Ranking de Rechazos y Muro Forense (paginado de 100 en 100 hasta 500):** Permite filtrar por `Aprobadas`/`Rechazadas`, capa (`K1`/`K2`/`C7`), sesión y texto, y desplegar checks fila por fila (`trace.checks`) de todas las neuronas y K1/K2; alimentado por `stats` y `recentEvents` (`route.ts`).

### Pestaña 2 — `TREND_DIR` (`Dirección & Tendencia`)
Componente [`TrendDirectionTab.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/TrendDirectionTab.tsx) + [`TrendDirectionIntelSections.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/TrendDirectionIntelSections.tsx):
- **Alimentado por:** `trendDirection` (`TrendDirectionNarrator.ts` + `TrendDirectionIntelligence.ts`).
- **Qué muestra en `TrendDirectionTab.tsx`:**
  - Gráfico interactivo 24H (`lightweight-charts`) por marco `H1`/`M15`/`M5`, con banda inferior de Trend, línea de Dirección (incluyendo **Dirección 1H real `C5_LIVE`**), línea Micro, niveles S/R (`H1`/`M15`/`M5`), marcadores `N-01..N-05`, bloqueo/preservación de zoom (`zoomLocked`) y botón `Reset Zoom`.
  - Selector de fecha histórica (`availableDates`), tabla vela a vela paginada (60 por hoja) y bitácora narrativa filtrable (`ALL`, `CHANGES`, `SR`, `EVENTS`, `GAPS`).
- **Qué muestra en `TrendDirectionIntelSections.tsx` (4 secciones analíticas):**
  1. `IntelLiveBoardSection`: Tablero en vivo de los 7 pilares (`TREND_H1/M15/M5`, `DIR_H1/M15/M5`, `MICRO_M5`) y sus contrastes.
  2. `IntelCouplingAndSpeedSection`: Eventos recientes de giro, retraso previo (`preMovePips`), MFE/MAE, tiempo de acople y estado de acoplamiento.
  3. `IntelAnalyticsMatrixSection`: Matriz de buckets de pips (`<3p`..`>=15p`), rendimiento individual por pilar, combinaciones y divergencias.
  4. `IntelHistorySection`: Histórico de sesiones/días archivados en inteligencia.

### Pestaña 3 — `CLUSTERS` (`Auditoría Clústeres Pullback & Reversión C5 ➔ C6`)
Renderizada en `BlackboxDashboard.tsx`:
- **Alimentado por:** `clusterAudit` (`route.ts` cruzando `TRACE-C5-ORQUESTADOR-*` con `NEURONAS-C6-*`).
- **Qué muestra:** Totales y motivos de freno de **Pullback** (`03_pullback`) y **Reversión** (`02_reversion`), filtro por clúster/estado (`Rechazados Neurona`, `En Espera`, `Aprobados Neurona`) y tabla desplegable de hasta 500 tickets con checks detallados.

### Pestaña 4 — `APPROVED` (`Aprobados por Neuronas`)
Renderizada en `BlackboxDashboard.tsx` + [`K1OutcomePanel.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/K1OutcomePanel.tsx):
- **Qué muestra arriba (`K1OutcomePanel.tsx`, alimentado por `k1OutcomeAnalysis` de `K1OutcomeAnalyzer.ts`):**
  - Selector por neurona (`Global K1`, `N-01`..`N-05`, `L-01`, `L-02`) y filtro (`Todas`, `Ejecutadas`, `Bloqueadas K2/C7`).
  - Buckets de recorrido (`<5p`, `5-10p`, `10-15p`, `15-20p`, `20-25p+`), tabla de los 8 pilares (`TH1`, `DH1`, `T15`, `T5`, `D15`, `D5`, `MIC`, `TRG`) con win-rate a favor vs en contra, mejores/peores combinaciones y tabla de eventos evaluados ex-post.
- **Qué muestra abajo (`BlackboxDashboard.tsx`, alimentado por `approvedEvents` de `aprobados_neuronas.json`):**
  - Histórico permanente (paginado de 100 en 100) de todas las señales con `ENTRY_FOUND` que nunca se borran.

### Pestaña 5 — `NGEO05` (`N-GEO-05 Rupturas y Muros`)
Renderizada en `BlackboxDashboard.tsx`:
- **Alimentado por:** `ngeo05Narrator` (`NGeo05Narrator.ts`).
- **Qué muestra:** Resumen de veredictos (`ROMPE`, `NO_ROMPE`, `NOT_AVAILABLE`), distribución por temporalidad del muro (`H1`/`M15`/`M5`), verificación ex-post a 6 velas (`ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`), muestreo `MicroDirection`, botón para copiar `ngeo05_bitacora.md` y lista de hasta 50 entradas recientes con detalle de muro y puente `N-GEO-01 -> K2`.
- **Nota de arquitectura futura:** La neurona `N-GEO-05` se eliminará en el futuro cuando las otras 5 neuronas (`01_trend_continua..05_ruptura`) integren su propia evaluación de ruptura, tal como ya operan las neuronas laterales (`L-01` y `L-02`).

### Pestaña 6 — `NARRADOR_LATERAL` (`Narrador Lateral H1`)
Componentes [`NarradorLateralTab.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/NarradorLateralTab.tsx) + [`LateralNeuronMonitorPanel.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/LateralNeuronMonitorPanel.tsx):
- **Alimentado por:** `narradorLateral` (`NarradorLateralReader.ts` + `LateralNeuronOutcomeAnalyzer.ts`).
- **Qué muestra `NarradorLateralTab.tsx` (Bloques 1–4 y 6):**
  - Modo de gobierno vigente (`MODO_GOBIERNO_CAPA6_VIGENTE`: `GOBIERNO_ACTIVO`), régimen actual (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`, `SIN_EPISODIO`) y familias habilitadas.
  - `CanalH1VisualMap`: mapa visual del canal H1 congelado (piso, techo, midpoint, ancho en pips, posición actual del precio y rebotes).
  - Selector de episodios/fechas, línea de tiempo filtrable (`ALL`, `DISCREPANCIAS`, `CAMBIOS_H1`, `TRANSICIONES`) y visor de `resumen_dia.md`.
- **Qué muestra `LateralNeuronMonitorPanel.tsx` (Bloque 5 integrado):**
  1. **Pulso en vivo de `L-01` y `L-02`:** último estado (`ENTRY_FOUND`/`SEEKING_ENTRY`/`NOT_APPLICABLE`/`DISABLED_BY_REGIME_GOVERNMENT`), ticks observados y top razones de espera/descarte.
  2. **KPIs globales M5 y Contraste Pipeline:** total aprobadas, % `EFECTIVAS`, `TEMPRANAS`, `TARDÍAS`, `MALAS_ENTRADAS`, `MFE12/MAE12` promedio, `% Target`, `% Midpoint` y tabla comparativa `EJECUTADA` vs `BLOQUEADA_K2` vs `BLOQUEADA_C7` vs `OBSERVADOR_SIN_ORDEN`.
  3. **Veredicto Narrado y Focos de Falla:** síntesis narrativa (`narrativeSummary`) + alertas automáticas `failingFocusAlerts` + botón para copiar `lateral_evaluacion_eventos.md`.
  4. **Auditoría de Metadata y Calibración Fase B:** tablas de efectividad por dimensión de metadata para `L-01` y `L-02` + tabla de calibración entre veredicto de ruptura al entrar vs resultado real Fase B en cierres M5.
  5. **Tabla Forense de Señales Laterales Evaluadas:** filtrable por neurona, clasificación y pipeline, con despliegue completo (canal %, `chaseFrac`/`legChaseFrac`, `rejectionSource`, `breakoutVerdict`, `Fase B`).

---

## 4. PARTE C — CATÁLOGO DE CÓDIGOS Y ESTADOS VIGENTES

* **Rechazos (`rejectCode` en `route.ts`):** `REJECT_NO_SPACE`, `REJECT_TP_TOO_SMALL`, `REJECTED_GEOMETRY`, `CONVICTION_TOO_LOW`, `HIGH_DISAGREEMENT`, `NO_SOVEREIGN_DIRECTION`, `FRICTION_EXCEEDS_THRUST`, `CLEAR_HAZARD_REVERSAL`, `INVALID_NEURON_SNAPSHOT`, `INVALID_SNAPSHOT_HOLD`, `REJECT_REGIME`, `REJECT_SPREAD`, `REJECT_VOLATILITY`, `REJECT_MOMENTUM`, `REJECT_SESSION`, `REJECT_SESSION_ASIA`, `REJECT_RISK_CAPA8`, `*RISK_CAPA7*`.
* **Estrategias en Capa 6 (7 activas):**
  * Familia `TREND`: `N-01` (`01_trend_continua`), `N-02` (`02_reversion`), `N-03` (`03_pullback`), `N-04` (`04_rebote`), `N-05` (`05_ruptura`).
  * Familia `LATERAL`: `L-01` (`L01_defensa_limite`), `L-02` (`L02_recorrido_interior`).
* **Clasificación Timing Lateral (`LateralEntryClassification`):** `EFECTIVA`, `TEMPRANA`, `TARDÍA`, `MALA_ENTRADA`, `EN_CURSO`, `SIN_VELAS`.
* **Resultados K1 Ex-Post (`K1MoveOutcome`):** `EXITO_25P`, `BUENA`, `PRODUCTIVA`, `CORTA`, `PERDEDORA`, `EN_CURSO`, `SIN_VELAS`.
* **Pilares y Acoplamiento (`TrendDirectionIntelligence.ts`):** `TREND_H1`, `TREND_M15`, `TREND_M5`, `DIR_H1`, `DIR_M15`, `DIR_M5`, `MICRO_M5`; acoplamientos `EXPANSION_FUERTE`, `ACOPLADO_SIGUIENDO`, `DENTRO_EN_RETROCESO`, `DESACOPLADO_EN_CONTRA`, `NUNCA_LA_SIGUIO`, `RUIDO_CORTO`, `EN_EVALUACION`.
* **Veredictos `N-GEO-05` Ex-Post:** `PENDIENTE`, `ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`, `SIN_LLEGADA`, `SIN_MURO_EVALUABLE`.

---

## 5. PARTE D — GUÍA REAL PARA EL FUTURO CEREBRO PRINCIPAL AVANZADO (`README_NUEVO_NARRADOR.md`)

> Esta sección responde exactamente: **¿con qué análisis reales, probados y persistidos en código ya cuenta NEXUS hoy**, de modo que el futuro **Cerebro Principal Integrador** no duplique motores ni vuelva a calcular estadísticas que ya existen?

### 5.1 Inventario Real de Capacidades Analíticas Ya Disponibles

| Capacidad / Pregunta que el Cerebro Principal necesita responder | Módulo existente que YA la calcula | Datos y métricas reales ya listos para consumir |
|---|---|---|
| **1. ¿Qué hace cada temporalidad (H1/M15/M5) y qué pilar anticipa o se desfasa?** | `TrendDirectionNarrator.ts` + `TrendDirectionIntelligence.ts` | Serie cronológica `H1`/`M15`/`M5`, **Dirección 1H real**, `TDLiveBoard` de los 7 pilares, `preMovePips` (retraso previo al giro), `barsToCoupleNative`, `couplingStatus` (`EXPANSION_FUERTE`..`NUNCA_LA_SIGUIO`), buckets de pips y matriz de combinaciones/divergencias. |
| **2. ¿Cuánto duran los estados y cuándo hubo alineación o conflicto ciclo a ciclo?** | `ForensicNarrator.ts` | `activeSpans` con duración exacta en ciclos/tiempo/precio de cada pilar y `counters` acumulados (`triggerVsMicro`, `h1TrendVsDir`, `m15TrendVsDir`, `m5TrendVsDir`), más `narrador_bitacora.md`. |
| **3. ¿El contexto macro H1 está lateral, en disputa o tendencial?** | `NarradorGlobalLateral.ts` + `NarradorLateralReader.ts` + `GobiernoRegimenCapa6.ts` | Estado de régimen (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`), geometría congelada del canal H1 (`piso_zona`, `techo_zona`, `midpoint`, `ancho_pips`), ataques/roturas de muros H1, `Dir H1`, discrepancias reales vs observador y `familias_habilitadas`. |
| **4. ¿Las neuronas tendenciales (01..05) y K1 tuvieron buen recorrido tras aprobar?** | `K1OutcomeAnalyzer.ts` | Seguimiento ex-post hasta 48 velas M5 con `MFE`/`MAE` reales, `barsToPeak`, contraste entre ejecutadas vs bloqueadas por K2/C7, y rendimiento desglosado contra los **8 pilares** (`TH1`, `DH1`, `T15`, `T5`, `D15`, `D5`, `MIC`, `TRG`) + combos ganadores/perdedores. |
| **5. ¿Las neuronas laterales (L01/L02) entraron a tiempo, tarde o temprano y qué metadata falló?** | `LateralNeuronOutcomeAnalyzer.ts` | Diagnóstico causal `EFECTIVA`/`TEMPRANA`/`TARDÍA`/`MALA_ENTRADA`, pulso vivo (`ENTRY`/`SEEKING`/`NOT_APPLICABLE`/`DISABLED`), contraste `EJECUTADA` vs `BLOQUEADA_K2`/`C7`, auditoría por buckets de metadata (`chaseFrac`, `legChaseFrac`, `rejectionSource`, `breakoutVerdict`, `alignmentTier`), `failingFocusAlerts` y calibración `Fase B` real en cierres M5. |
| **6. ¿Los muros y rupturas se respetaron o fueron falsas rupturas?** | `NGeo05Narrator.ts` (+ `Fase B` en `LateralNeuronOutcomeAnalyzer.ts`) | Veredicto `N-GEO-05`, puente `N-GEO-01 -> K2`, muestra de `MicroDirection` y verificación ex-post (`ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`). |
| **7. ¿Por qué un evento de C5 (Pullback/Reversión) no pasó a entrada en C6?** | `route.ts` (`clusterAudit`) | Cruce por `tickKey` entre `TRACE-C5-ORQUESTADOR-*`, `NEURONAS-C6-*` y K1/K2/C7, exponiendo exactamente qué check frenó la señal. |
| **8. ¿El rendimiento está mejorando o empeorando entre días, semanas y meses?** | `PeriodPartitioner.ts` | Resúmenes particionados (`daily`, `weekly`, `monthly`) con `PeriodDeltaComparison` automático (`approvalRateDelta`, `k1ProductivePctDelta`, `k1AvgMfeDelta`, `topRejectShift`, `trendVerdict`). |

### 5.2 Qué NO Debe Reconstruir el Futuro Cerebro Principal y Qué SÍ Debe Unificar
* **Lo que NO debe duplicar:** No debe recalcular `MFE/MAE`, ni volver a escanear velas para los 7 pilares, ni reimplementar la máquina lateral H1 ni los checks de `01..05` / `L01..L02` / `N-GEO-05`. Todo eso **ya existe y persiste en `panel_caja_negra/` y `narradores_globales/lateralidad/`**.
* **El rol exacto del futuro Cerebro Principal (`README_NUEVO_NARRADOR.md`):** Actuar como **capa de síntesis e interrogación cruzada** encima de los 8 productores listados arriba para responder preguntas de causalidad completa en un mismo episodio o ventana temporal (ej. *“Cuando H1 estuvo en `LATERALIDAD_PROTEGIDA` y `DIR_H1` divergió de `TREND_H1`, qué hizo `L-01/L-02`, qué bloqueó `K2` o `C7`, si `N-GEO-05` / `Fase B` acertó el muro y qué combinación de pilares explica las entradas `TARDÍAS` o `PERDEDORAS`”*).

---
**Fin del Documento Maestro Único — Caja Negra & Panel UI (`NEXUS-DOC-CAJA-NEGRA-V4`)**
