# DOCUMENTO OFICIAL: DASHBOARD CAJA NEGRA FORENSE
## Panel de Auditoría Inmutable, Visores de Tendencia/Dirección (1H/15M/5M), Narradores y Notaría Forense

> [!IMPORTANT]
> ### 📍 RUTA FÍSICA EXACTA DE ALMACENAMIENTO (ELECTRON .EXE VS DESARROLLO)
> * **PRODUCCIÓN / ELECTRON (Windows):**  
>   `C:\Users\Jes01\AppData\Roaming\ai-studio-applet\nexus_data\CAJA_NEGRA\`  
>   * **Subcarpetas Operativas por Par / Estilo / Fecha:**  
>     `C:\Users\Jes01\AppData\Roaming\ai-studio-applet\nexus_data\CAJA_NEGRA\EURUSD\SCALPING\<YYYY-MM-DD>\`  
>     * `\APROBADA\` (Aprobaciones totales y ejecuciones autorizadas)  
>     * `\RECHAZADA\` (Vetos preventivos clasificados por K1 y K2)  
>   * **Subcarpeta del Narrador Global Lateral:**  
>     `C:\Users\Jes01\AppData\Roaming\ai-studio-applet\nexus_data\CAJA_NEGRA\narradores_globales\lateralidad\`  
>   * **Consolidado y Retención Permanente del Dashboard (`panel_caja_negra\`):**  
>     * `metricas_consolidadas.json` (Métricas globales y rankings acumulados)
>     * `aprobados_neuronas.json` (Histórico permanente de señales con `ENTRY_FOUND` en `N-01`..`N-05`)
>     * `narrador_forense.json` y `narrador_bitacora.md` (Estado de spans, contadores 1H/15M/5M/Trigger y bitácora cronológica)
>     * `ngeo05_narrador.json` (Historial de auditoría y seguimiento ex-post de `N-GEO-05`)
>     * `k1_outcome_analysis.json` (Evaluación ex-post MFE/MAE de aprobaciones K1 vs bloqueos K2/C7)
>     * `trend_direccion\daily\` (Secciones diarias 24H de Trend + Dirección + S/R + Eventos)
>     * `period_stats\` (`daily\`, `weekly\`, `monthly\` — Estadísticas particionadas por período)
> * **DESARROLLO (`npm run dev` si no existe `%APPDATA%\ai-studio-applet\nexus_data`):**  
>   `d:\DESCARGAS\METATRDER 5\PRUEVA REPARADA 2\ULTIMA ACTUALIZACION - copia\MT5 CASI INTEGRADO\PRUEBA\nexus_data\CAJA_NEGRA\`  
> 
> *Aclaración Técnica:* [nexus-paths.ts](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/lib/nexus-paths.ts) resuelve `getNexusDataDir()` dando prioridad a `NEXUS_DATA_PATH`, luego a `%APPDATA%\ai-studio-applet\nexus_data` si existe, y finalmente a `process.cwd()/nexus_data`.

**DOCUMENTO ID:** `NEXUS-DOC-CAJA-NEGRA-V3`  
**FECHA DE ACTUALIZACIÓN:** 25 de Diciembre de 2026  
**ESTADO DEL SISTEMA:** ✅ OPERATIVO / VERIFICADO (`npx tsc --noEmit` exit 0)  
**CLASIFICACIÓN:** SISTEMA INSTITUCIONAL DE AUDITORÍA, OBSERVABILIDAD Y PROTECCIÓN DE CAPITAL  

---

## 1. IDENTIFICACIÓN Y RESPONSABILIDAD DEL PANEL

### 1.1. ¿Quién es responsable de este panel?
El responsable de este panel es el **Sistema de Notaría Forense y el Motor Cuántico (Capas 5, 6 y 7 / K1 + K2)** en conjunto con los **Servicios de Análisis de Caja Negra (`/api/caja_negra`)** y el **Narrador Global Lateral**.

* **Misión Soberana:** Constituir un centro de auditoría **inmutable, de solo anexión (append-only)** donde quede grabada y explicada cada decisión algorítmica:
  * **Auditoría de Veredictos (K1/K2/C7):** Registra si una operación fue **APROBADA** o **RECHAZADA (VETADA)**, junto con su código de veto, distancia al muro, bloques responsables y narrativa completa.
  * **Observabilidad Multi-Marco (1H · 15M · 5M · Micro):** Contrasta en vivo y en histórico 24H la **Tendencia Geométrica** (`H1`, `M15`, `M5`), la **Dirección Real** (`H1` vía `direction_state.macro`, `M15`, `M5`, `Micro`) y el **Trigger**, midiendo alineación, conflictos y desfase.
  * **Vigilancia de Lateralidad H1:** Supervisa episodios laterales H1 (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`) sin intervenir en la ejecución mientras opera en modo observador.
* **Inmunidad:** Ninguna orden puede ser ejecutada en el broker sin haber pasado previamente por la auditoría preventiva y quedar trazada en la Caja Negra.

---

## 2. MAPA DE CONEXIONES E INTEGRACIONES DEL SISTEMA

```
┌────────────────────────────────────────────────────────────────────────┐
│            MOTOR CUÁNTICO (C2/C3 -> C4 -> C5 -> C6 K1/K2 -> C7)        │
│  - C4 MAYOR/MENOR/OPERACIÓN (incluye MacroDirectionCluster H1)         │
│  - C5 Orquestadores (trend_state, direction_state.macro/tact/op/micro) │
│  - C6 Estrategias (N-01..N-05) + Geométricas (N-GEO-01..05) + Gobierno │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                 BÚNKER FÍSICO: nexus_data/CAJA_NEGRA/                  │
│   - Trazas JSON por Par/Estilo/Fecha (APROBADA / RECHAZADA)            │
│   - narradores_globales/lateralidad/ (Episodios e historial H1)        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│              ENDPOINT /api/caja_negra (SSE & JSON DIRECTO)             │
│  route.ts orquesta 6 motores de análisis y persistencia:               │
│   1. ForensicNarrator.ts      (Bitácora + spans + 1H/15M/5M/Trigger)    │
│   2. TrendDirectionNarrator.ts (Velas 24H + S/R + Eventos + Dir H1)    │
│   3. TrendDirectionIntelligence.ts (Tablero vivo + acoplamiento/pips)  │
│   4. NGeo05Narrator.ts        (Auditoría de muros N-GEO-05 + ex-post)  │
│   5. K1OutcomeAnalyzer.ts     (Seguimiento MFE/MAE post-K1 / K2)       │
│   6. PeriodPartitioner.ts     (Estadísticas daily / weekly / monthly)  │
│   7. NarradorLateralReader.ts (Lectura de episodios laterales H1)      │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│          INTERFAZ DE USUARIO: BlackboxDashboard.tsx (6 PESTAÑAS)       │
│   1. DECISIONS        -> Veredictos, Narrador Forense, Stats Período   │
│   2. TREND_DIR        -> TrendDirectionTab + TrendDirectionIntelSect.  │
│   3. CLUSTERS         -> Auditoría C5 -> C6 Pullback y Reversión       │
│   4. APPROVED         -> Histórico ENTRY_FOUND + K1OutcomePanel        │
│   5. NGEO05           -> Auditoría N-GEO-05 + puente a K2              │
│   6. NARRADOR_LATERAL -> NarradorLateralTab (Régimen Lateral H1)       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. CATÁLOGO COMPLETO DE ARCHIVOS: ¿QUÉ SE USA Y PARA QUÉ SIRVE?

### 3.1. Interfaz de Usuario (Frontend — `app/components/features/caja-negra/`)

| Archivo | Para qué sirve |
| :--- | :--- |
| [`BlackboxDashboard.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/BlackboxDashboard.tsx) | **Contenedor principal del Dashboard.** Gestiona la carga inicial (`GET /api/caja_negra?format=json`) y la suscripción en tiempo real vía `EventSource('/api/caja_negra')` (SSE), el selector de las **6 pestañas** (`DECISIONS`, `TREND_DIR`, `CLUSTERS`, `APPROVED`, `NGEO05`, `NARRADOR_LATERAL`), las tarjetas ejecutivas de estadísticas por período (`daily`/`weekly`/`monthly`), los contadores de alineación del Narrador Forense (`Trigger ↔ Micro`, `Trend 1H ↔ Dir 1H`, `Trend 15M ↔ Dir 15M`, `Trend 5M ↔ Dir 5M`), el radar forense por tick (`TREND` + `DIRECTION 1H/15M/5M/Micro` + `TRIGGER` + muros), la auditoría de clusters C5→C6 y la vista de eventos `N-GEO-05`. |
| [`TrendDirectionTab.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/TrendDirectionTab.tsx) | **Pestaña `Tendencia & Dirección (Gráfico 24H)`.** Renderiza el gráfico interactivo con `lightweight-charts` (velas `H1`/`M15`/`M5`, banda inferior de Trend, línea cyan de Dirección —incluyendo **Dirección 1H real `C5_LIVE`**—, línea Micro M5, muros S/R H1/M15/M5 y marcadores de eventos `N-01`..`N-05`), selector de secciones 24H guardadas en disco, tabla vela a vela y bitácora narrativa. **Preserva el zoom/rango lógico** (`getVisibleLogicalRange` / `setVisibleLogicalRange`) ante pulsos SSE e incluye botón **Reset Zoom**. |
| [`TrendDirectionIntelSections.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/TrendDirectionIntelSections.tsx) | **Secciones analíticas dentro de `TrendDirectionTab`.** Muestra el tablero en vivo de los 7 pilares (`TREND_H1`, `TREND_M15`, `TREND_M5`, `DIR_H1`, `DIR_M15`, `DIR_M5`, `MICRO_M5`), matriz de acoplamiento y desplazamiento por buckets de pips (`<3p`, `3-5p`, `6-9p`, `10-13p`, `>=15p`), estadísticas individuales por pilar, combinaciones y divergencias. |
| [`K1OutcomePanel.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/K1OutcomePanel.tsx) | **Panel dentro de la pestaña `APPROVED`.** Visualiza el rendimiento ex-post de las señales aprobadas por K1 (y las bloqueadas por K2/C7), desglosado por neurona (`Global K1`, `N-01`..`N-05`) y por los 8 pilares (`TH1`, `DH1`, `T15`, `T5`, `D15`, `D5`, `MIC`, `TRG`), con MFE/MAE y distribución por tramos de pips. |
| [`NarradorLateralTab.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/NarradorLateralTab.tsx) | **Pestaña `Narrador Lateral H1`.** Muestra el régimen lateral actual (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`), canal H1 (techo, piso, midpoint, ancho en pips), presión hacia muros, selector de episodios y fechas, filtros de línea de tiempo (`ALL`, `DISCREPANCIAS`, `CAMBIOS_H1`, `TRANSICIONES`) y `resumen_dia.md`. |

### 3.2. Backend API y Motores Forenses (`app/api/caja_negra/`)

| Archivo | Para qué sirve |
| :--- | :--- |
| [`route.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/route.ts) | **Endpoint principal `/api/caja_negra` (JSON + SSE).** Escanea particiones recientes de `CAJA_NEGRA` (ignorando `SYS`, `_AUDIT` y `panel_caja_negra`), reconstruye `TickForensicSnapshot` (incluyendo `trends`, `directions.h1/m15/m5/micro`, `trigger`, `walls` y estrategia), persiste `metricas_consolidadas.json` y `aprobados_neuronas.json`, invoca todos los analizadores/narradores y emite el payload completo al frontend vía JSON o SSE cuando cambia el hash de archivos. |
| [`ForensicNarrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/ForensicNarrator.ts) | **Narrador Forense tick a tick.** Mantiene spans activos (`trend_h1`, `trend_m15`, `trend_m5`, `dir_h1`, `dir_m15`, `dir_m5`, `dir_micro`), calcula contadores de alineación (`triggerVsMicro`, `h1TrendVsDir`, `m15TrendVsDir`, `m5TrendVsDir`), genera titulares y persiste `narrador_forense.json` + `narrador_bitacora.md`. |
| [`TrendDirectionNarrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/TrendDirectionNarrator.ts) | **Motor del Gráfico 24H y su narración.** Combina trazas vivas `C5_LIVE` (incluyendo `direction_state.macro` para H1) con replay histórico de motores (`TrendGeometryEngineV1`, `DirectionalMovementEngineV1`, `MicroCandleDirectionEngine`, `SupportResistanceEngineV2`, `MacroTrendCluster`, `MacroDirectionCluster`, `TacticalTrendCluster`, `OperationalTrendCluster`, `DirectionalCluster`), detecta reacciones/rupturas S/R, proyecta eventos `N-01`..`N-05`, detecta brechas horarias y guarda secciones diarias en `panel_caja_negra/trend_direccion/daily/`. |
| [`TrendDirectionIntelligence.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/TrendDirectionIntelligence.ts) | **Analizador de inteligencia Trend/Dirección.** Construye el tablero vivo de los 7 pilares (`TDLiveBoard`), evalúa qué ocurre después de cada giro o evento (buckets de pips, `EXPANSION_FUERTE`, `ACOPLADO_SIGUIENDO`, `DESACOPLADO_EN_CONTRA`, etc.) y genera rankings individuales, de combinaciones y divergencias. |
| [`NGeo05Narrator.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/NGeo05Narrator.ts) | **Auditor específico de `N-GEO-05`.** Analiza cada evaluación `ROMPE` / `NO_ROMPE` / `NOT_AVAILABLE`, su puente con `N-GEO-01` y `K2` (`wallSelection`, distancia útil, SL/TP), y evalúa ex-post contra velas posteriores si el veredicto fue acertado (`ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`, etc.), persistiendo en `ngeo05_narrador.json`. |
| [`K1OutcomeAnalyzer.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/K1OutcomeAnalyzer.ts) | **Evaluador ex-post de aprobaciones K1.** Mide la excursión máxima favorable/adversa (`MFE`/`MAE` en pips) de cada señal aprobada por K1 (`N-01`..`N-05`), comparando ejecuciones finales vs bloqueos K2/C7 y cruzando el resultado con la postura de los 8 pilares (`trendH1`, `dirH1`, `trendM15`, `trendM5`, `dirM15`, `dirM5`, `dirMicro`, `trigger`). |
| [`PeriodPartitioner.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/PeriodPartitioner.ts) | **Particionador de estadísticas por período.** Agrupa y persiste métricas en escalas `daily`, `weekly` y `monthly` dentro de `panel_caja_negra/period_stats/` (veredictos, alineación de pilares, desempeño `N-GEO-05` y resultados `K1`). |
| [`NarradorLateralReader.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/NarradorLateralReader.ts) | **Lector de Caja Negra del Narrador Lateral.** Lee de forma solo-lectura los archivos en `CAJA_NEGRA/narradores_globales/lateralidad/` (`estado_activo.json`, `indice_episodios.json`, `episodios/*.json`, `resumen_dia.md`) y arma `NarradorLateralDashboardPayload` para la pestaña `NARRADOR_LATERAL`. |

### 3.3. Narrador Global Lateral y Gobierno Capa 6 (Productores de datos mostrados en el Panel)

| Archivo | Para qué sirve |
| :--- | :--- |
| [`NarradorGlobalTypes.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/contratos/NarradorGlobalTypes.ts) | Contratos e interfaces del Narrador Global Lateral (incluye `direction.h1`, `MacroStructureInput`, `MacroTrendInput`, estados de régimen y estructura de episodios/hitos). |
| [`NarradorGlobalLateral.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/lateralidad/NarradorGlobalLateral.ts) | Cerebro del observador lateral H1: congela el canal lateral, detecta ataques a muros, cambios H1, transiciones en disputa, registra `Dir H1` en la narrativa y emite hitos significativos. |
| [`DetectorCanalLateralH1.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/lateralidad/DetectorCanalLateralH1.ts) | Detecta inicio de lateralidad H1 y construye el canal protegido (techo, piso, midpoint, ancho en pips). |
| [`EvaluadorPresionH1.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/lateralidad/EvaluadorPresionH1.ts) | Evalúa posición dentro del canal, distancia al midpoint/muro y alertas de ataque a muros H1. |
| [`MaquinaEstadosLateralidad.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/lateralidad/MaquinaEstadosLateralidad.ts) | Máquina de estados (`LATERALIDAD_PROTEGIDA` ↔ `TRANSICION_EN_DISPUTA` → `REGIMEN_TENDENCIAL`) y permisos por familia (`TENDENCIAL` / `LATERAL`). |
| [`CajaNegraNarradorLateral.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/persistencia/CajaNegraNarradorLateral.ts) | Persiste los episodios, índice y `resumen_dia.md` en `CAJA_NEGRA/narradores_globales/lateralidad/`. |
| [`GobiernoRegimenCapa6.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/signal/EURUSD/Scalping/GobiernoRegimenCapa6.ts) | Puente entre Capa 5/Capa 6 y `NarradorGlobalLateral` (mapea `c5.direction.macro` hacia `direction.h1`, ejecuta observador/reconciliación y registra discrepancias). |

### 3.4. Rutas, Montaje en App y Pruebas del Panel

| Archivo | Para qué sirve |
| :--- | :--- |
| [`app/lib/nexus-paths.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/lib/nexus-paths.ts) | Resuelve `getNexusDataDir()` y `nexusPath(...)` para producción (Electron `AppData`) o desarrollo (`process.cwd()/nexus_data`). |
| [`app/page.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/page.tsx) | Monta `<BlackboxDashboard />` cuando `activeView === 'caja_negra'`. |
| [`app/components/layout/Sidebar.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/layout/Sidebar.tsx) | Acceso directo al Dashboard Caja Negra desde el menú lateral. |
| [`NarradorLateralReader.test.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/NarradorLateralReader.test.ts) | Pruebas unitarias del lector de episodios laterales para el Dashboard. |
| [`TrendDirectionIntelligence.test.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/TrendDirectionIntelligence.test.ts) | Pruebas unitarias del motor `TrendDirectionIntelligence.ts`. |
| [`NarradorGlobalLateral.test.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/narradores_globales/NarradorGlobalLateral.test.ts) | Pruebas unitarias del Narrador Global Lateral (`NL-01`..`NL-09`). |

---

## 4. ESTRUCTURA DE ALMACENAMIENTO PARTICIONADO EN DISCO

```
nexus_data/CAJA_NEGRA/
├── EURUSD/                                 <-- Activo financiero
│   └── SCALPING/                           <-- Estilo de trading (M5)
│       └── YYYY-MM-DD/                     <-- Partición por fecha
│           ├── APROBADA/                   <-- Órdenes que superaron todos los filtros
│           └── RECHAZADA/                  <-- Órdenes vetadas preventivamente
├── narradores_globales/
│   └── lateralidad/                        <-- Persistencia propia del Narrador Global Lateral H1
│       ├── estado_activo.json
│       ├── indice_episodios.json
│       ├── resumen_dia.md
│       └── episodios/
├── panel_caja_negra/                       <-- CARPETA SOBERANA DEL PANEL
│   ├── metricas_consolidadas.json          <-- Resumen analítico precalculado
│   ├── aprobados_neuronas.json             <-- Retención permanente de ENTRY_FOUND (N-01..N-05)
│   ├── narrador_forense.json               <-- Estado/contadores del Narrador Forense
│   ├── narrador_bitacora.md                <-- Bitácora cronológica legible por humanos/IA
│   ├── ngeo05_narrador.json                <-- Auditoría y resultados ex-post de N-GEO-05
│   ├── k1_outcome_analysis.json            <-- Evaluación MFE/MAE post-K1 y bloqueos K2/C7
│   ├── trend_direccion/daily/              <-- Secciones 24H de Trend + Dirección + S/R + Eventos
│   └── period_stats/{daily,weekly,monthly}/<-- Estadísticas particionadas por período
├── SYS/                                    <-- Logs de infraestructura (Ignorados por el panel)
└── _AUDIT/                                 <-- Historial masivo (Ignorado por el panel)
```

---

## 5. CATÁLOGO OFICIAL DE CÓDIGOS, VEREDICTOS Y ESTADOS DEL SISTEMA

### 5.1. Códigos de Rechazo (`rejectCode` en `route.ts` / `humanizeRejectCode`)

| Código Técnico (`rejectCode`) | Capa (`decisionLayer`) | Significado en el Panel |
| :--- | :---: | :--- |
| **`REJECT_NO_SPACE`** | `K2` | Sin Espacio Geométrico (Muro Inmediato K2). |
| **`REJECT_TP_TOO_SMALL`** | `K2` | Take Profit Insuficiente (`< 2` pips K2). |
| **`REJECTED_GEOMETRY`** | `K2` | Rechazo por Barrera Geométrica K2 (incluye `INSUFFICIENT_USEFUL_SPACE_*`, `SL_ABOVE_MAX_*`, `K1_TO_K2_ADAPTER_VALIDATION_FAILED` / `C5_TP1_INVALID`). |
| **`CONVICTION_TOO_LOW`** | `K1` | Sin Entrada en Estrategias C6 (`0/5` en `ENTRY_FOUND`). |
| **`HIGH_DISAGREEMENT`** | `K1` | Conflicto Simultáneo `BUY` vs `SELL` entre Estrategias (K1). |
| **`NO_SOVEREIGN_DIRECTION`** | `K1` | Sin Dirección Soberana M5 (Neutral / Hold K1). |
| **`FRICTION_EXCEEDS_THRUST`** | `K1` | Fricción Excede al Empuje (Conveniencia K1). |
| **`CLEAR_HAZARD_REVERSAL`** | `K1` | Peligro Claro: Impulso Agotado vs Muro Inmediato (K1). |
| **`INVALID_NEURON_SNAPSHOT`** / **`INVALID_SNAPSHOT_HOLD`** | `K1` | Snapshot de Neuronas Inválido o Legado (K1). |
| **`REJECT_REGIME`** | `K1` | Régimen de Mercado No Favorable. |
| **`REJECT_SPREAD`** | `K1` | Spread Excesivo para Scalping. |
| **`REJECT_VOLATILITY`** | `K1` | Volatilidad Extrema o Insuficiente (`UNTRADEABLE_QUIET`). |
| **`REJECT_MOMENTUM`** | `K1` | Agotamiento de Impulso / Inercia Débil. |
| **`REJECT_SESSION`** / **`REJECT_SESSION_ASIA`** | `K1` | Filtro Horario / Bloqueo Nocturno Asia/Tokio C1. |
| **`REJECT_RISK_CAPA8`** / `*RISK_CAPA7*` | `C7` | Rechazo o Bloqueo Preventivo de Riesgo (Capa 7 / Capa 8). |

### 5.2. Bloques de Bloqueo (`blockingBlock`) y Capas de Decisión
* **Capas (`decisionLayer`):** `K1` (Consenso/Estrategias), `K2` (Geometría/Muros), `C7` (Riesgo/Ejecución).
* **Bloques (`blockingBlock`):** `SPACE`, `DIRECTION`, `STRENGTH`, `RISK`, `CONTEXT`.

### 5.3. Códigos de Neuronas, Ciclo de Vida y `N-GEO-05`
* **Estrategias (`TDEventNeuronCode` / `K1NeuronCode`):** `N-01` (`01_trend_continua`), `N-02` (`02_reversion`), `N-03` (`03_pullback`), `N-04` (`04_rebote`), `N-05` (`05_ruptura`).
* **Estados de ciclo de vida en Gráfico 24H (`TDEventLifecycleState`):** `START` (`INICIO`), `PENDING` (`ESP`), `APPROVED` (`OK`), `OFF`.
* **Veredictos `N-GEO-05` y Ex-Post (`NGeo05ExPostOutcome`):**
  * Veredictos en vivo: `ROMPE`, `NO_ROMPE`, `NOT_AVAILABLE`.
  * Evaluación Ex-Post: `PENDIENTE`, `ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`, `SIN_LLEGADA`, `SIN_MURO_EVALUABLE`.

### 5.4. Pilares, Relaciones Trend/Dirección y Estados Laterales H1
* **Los 7 Pilares (`TDPillarId`):** `TREND_H1`, `TREND_M15`, `TREND_M5`, `DIR_H1` (conectado vía `direction_state.macro`), `DIR_M15`, `DIR_M5`, `MICRO_M5`.
* **Relación Trend vs Dirección (`relation`):** `ALINEADOS`, `CONFLICTO`, `DESFASADO_SOLO_TREND`, `DESFASADO_SOLO_DIR`, `AMBOS_NEUTRAL`.
* **Acoplamiento (`TDCouplingStatus`):** `EXPANSION_FUERTE`, `ACOPLADO_SIGUIENDO`, `DENTRO_EN_RETROCESO`, `DESACOPLADO_EN_CONTRA`, `NUNCA_LA_SIGUIO`, `RUIDO_CORTO`, `EN_EVALUACION`.
* **Tipos de evento en Narrador 24H (`TDNarratorEventType`):** `TREND_START`, `TREND_CHANGE`, `TREND_END`, `DIR_CHANGE`, `MICRO_CHANGE`, `ALIGN_CONVERGENCE`, `SR_TOUCH_REACTION`, `SR_BREAK`, `EVENT_START`, `EVENT_APPROVED`, `EVENT_OFF`, `LAG_NOTE`, `GAP_RESUME`, `CONTINUATION`.
* **Resultado K1 Ex-Post (`K1MoveOutcome`):** `EXITO_25P` (`>= 25p`), `BUENA` (`>= 10p`), `PRODUCTIVA` (`>= 5p`), `CORTA`, `PERDEDORA`, `EN_CURSO`, `SIN_VELAS`.
* **Estados del Narrador Lateral H1 (`RegimenGlobalEstado`):** `LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`, `SIN_EPISODIO`.

---

## 6. ESPECIFICACIÓN TÉCNICA DEL ENDPOINT BACKEND (`/api/caja_negra`)

1. **Petición Directa (`format=json`):**
   * `GET /api/caja_negra?format=json` (soporta parámetros opcionales `tdDate`, `period`, `periodKey`, `latEpisodeId`, `latDate`).
2. **Conexión Pasiva Server-Sent Events (SSE):**
   * `GET /api/caja_negra` (`text/event-stream`).
   * Calcula un hash con los archivos más recientes de decisiones, `C5`, neuronas, `N-GEO-05`, última vela M5 de `trendDirection` y estado del `narradorLateral`; solo empuja nuevo payload cuando detecta cambios reales.
3. **Campos principales del Payload:**
   * `success`, `stats`, `recentEvents`, `approvedEvents`, `clusterAudit`, `liveStatus`
   * `narrator` (`ForensicNarratorPayload`)
   * `ngeo05Narrator` (`NGeo05NarratorPayload`)
   * `trendDirection` (`TrendDirectionPayload`, incluye `intelligence`)
   * `k1OutcomeAnalysis` (`K1OutcomeAnalysisPayload`)
   * `periodStatistics` (`PeriodStatisticsPayload`)
   * `narradorLateral` (`NarradorLateralDashboardPayload`)

---

## 7. CERTIFICACIÓN DE COMPILACIÓN Y CALIDAD DE CÓDIGO

* **TypeScript Check:** Verificado con `npx tsc --noEmit --pretty false` (**Exit code 0**).
* **Compatibilidad de Persistencia:** Integrado con `%APPDATA%\ai-studio-applet\nexus_data\CAJA_NEGRA\` en Electron y `process.cwd()/nexus_data/CAJA_NEGRA/` en desarrollo local mediante `nexusPath`.

---
**Fin del Documento Oficial — Nexus Quantum Engine Forensics**
