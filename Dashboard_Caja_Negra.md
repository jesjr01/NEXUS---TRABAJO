# DASHBOARD CAJA NEGRA FORENSE 2.0 — ARQUITECTURA Y AUDITORÍA INMUTABLE

> [!IMPORTANT]
> ### 📍 RUTA FÍSICA EXACTA DE ALMACENAMIENTO (ELECTRON .EXE VS DESARROLLO)
> * **PRODUCCIÓN (EXE Instalado en Windows — Dinámico y Universal):**  
>   `%APPDATA%\ai-studio-applet\nexus_data\CAJA_NEGRA\` (Resuelve dinámicamente a `C:\Users\<USUARIO>\AppData\Roaming\ai-studio-applet\nexus_data\CAJA_NEGRA\`)  
>   * **Decisiones / Trazas Soberanas (K1/K2):**  
>     `%APPDATA%\ai-studio-applet\nexus_data\CAJA_NEGRA\<SYMBOL>\<STYLE>\<YYYY-MM-DD>\[APROBADA|RECHAZADA]\`  
>   * **Métricas Consolidadas de Interfaz:**  
>     `%APPDATA%\ai-studio-applet\nexus_data\CAJA_NEGRA\panel_caja_negra\metricas_consolidadas.json`  
> * **DESARROLLO (`npm run dev`):**  
>   `./nexus_data/CAJA_NEGRA/` (Raíz del proyecto vía `process.cwd()`)  
> 
> *Nota de Arquitectura:* Electron en producción resuelve `userData` hacia `%AppData%\ai-studio-applet\`. Ningún rastro se guarda dentro del directorio del programa (`Local\Programs\Nexus Market Engine\`), garantizando que **el historial forense sobreviva desinstalaciones y actualizaciones del software**.

**ÚLTIMA ACTUALIZACIÓN:** 25 de Diciembre de 2026 (5 Estrategias + 5 Geo `N-GEO-05`, Dirección 1H en vivo, Gráfico 24H sin reseteo de zoom, Narradores Forense/N-GEO-05/Lateral H1 y Estadísticas por Período)  
**ESTADO:** ✅ COMPLETADO Y VERIFICADO (`npx tsc --noEmit --pretty false` exit 0)  
**UBICACIÓN FÍSICA UI:** [`app/components/features/caja-negra/BlackboxDashboard.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/BlackboxDashboard.tsx) (+ `TrendDirectionTab.tsx`, `TrendDirectionIntelSections.tsx`, `K1OutcomePanel.tsx`, `NarradorLateralTab.tsx`)  
**UBICACIÓN BACKEND API:** [`app/api/caja_negra/route.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/route.ts) (+ `ForensicNarrator.ts`, `TrendDirectionNarrator.ts`, `TrendDirectionIntelligence.ts`, `NGeo05Narrator.ts`, `K1OutcomeAnalyzer.ts`, `PeriodPartitioner.ts`, `NarradorLateralReader.ts`)  
**DIRECTORIO SOBERANO:** `nexus_data/CAJA_NEGRA/` (Vía [`nexusPath('CAJA_NEGRA')`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/lib/nexus-paths.ts))  
**CARPETA DEL PANEL:** `nexus_data/CAJA_NEGRA/panel_caja_negra/` (`metricas_consolidadas.json`, `aprobados_neuronas.json`, `narrador_forense.json`, `narrador_bitacora.md`, `ngeo05_narrador.json`, `k1_outcome_analysis.json`, `trend_direccion/daily/`, `period_stats/`)

---

## 1. MISIÓN Y PROPÓSITO DEL PANEL

La **Caja Negra Forense** es el registrador de vuelo del sistema Nexus Quantum Engine. Su función es registrar de forma inmutable cada evaluación de trading realizada por el algoritmo, desglosando:
1. **Por qué se aprobó una operación:** Condición cuántica favorable, régimen de mercado (`market_regime`), volatilidad z-score y expansión de ATR.
2. **Por qué se vetó o rechazó una operación:** Razón técnica exacta (`rejectCode`), detalle del obstáculo (`rejectDetail`), convicción porcentual y narrativa de inteligencia del motor.
3. **Distribución de rechazos por sesión de mercado:** Londres, Overlap NY-Londres, Nueva York, Asia.

---

## 2. EL PROBLEMA DETECTADO EN LA VERSIÓN ANTERIOR

* **Filtros rotos por pluralización:** El disco contenía carpetas `APROBADA` y `RECHAZADA` (en singular). La interfaz filtraba por `aprobadas` y `bloqueadas` (en plural), provocando contadores en cero.
* **Campos vacíos o genéricos:** La tabla intentaba mostrar campos ficticios como `ANALISIS_AUDITOR` o `blockReason`, mostrando siempre *"Esperando Auditoría..."*.
* **Sobrecarga de I/O en disco:** El bucle de lectura recorría carpetas masivas de telemetría como `_AUDIT` (3,667 archivos) y `SYS` (957 archivos de log) cada 2 segundos.

---

## 3. SOLUCIÓN IMPLEMENTADA (VERSIÓN 2.0)

### 3.1. Escáner Selectivo de Alta Velocidad (Milisegundos)
El backend ahora filtra y recorre **exclusivamente** las carpetas de activos de trading (`EURUSD`, `XAUUSD`, etc.), descartando directorios de sistema (`SYS`, `_AUDIT`, `_FLIGHT_RECORDER`).

### 3.2. Catálogo Real de Razones de Rechazo Cuántico
Se identificaron y mapearon los 4 códigos exactos producidos por el Motor Cuántico:

| Código | Etiqueta en Panel | Causa Operativa |
| :--- | :--- | :--- |
| `REJECT_NO_SPACE` | **Sin Espacio Geométrico (Muro Inmediato)** | Hay un soporte o resistencia a menos pips del umbral mínimo requerido para Scalping. |
| `NO_SOVEREIGN_DIRECTION` | **Sin Dirección Soberana M5 (Neutral/Hold)** | La tendencia macro y micro no presentan alineación direccional clara. |
| `REJECT_TP_TOO_SMALL` | **Take Profit Insuficiente (Sin Ratio R:B)** | El objetivo proyectado no compensa el spread y el riesgo asumido. |
| `CONVICTION_TOO_LOW` | **Convicción Insuficiente (< Umbral)** | El ensamble neuronal no alcanzó el umbral mínimo de convicción. |

### 3.3. Matriz de Sesiones de Mercado UTC
Clasificación automática por hora UTC del trade:
* **Londres:** 07:00 a 12:00 UTC.
* **Overlap Londres / NY:** 12:00 a 16:00 UTC (máxima liquidez y volatilidad).
* **Nueva York:** 16:00 a 21:00 UTC.
* **Asia / Otros:** 21:00 a 07:00 UTC.

Permite observar qué veto predomina en cada sesión (ejemplo: en Overlap predomina `REJECT_NO_SPACE` por muros de liquidez, y en Asia `NO_SOVEREIGN_DIRECTION` por bajo volumen).

### 3.4. Almacenamiento Persistente Autónomo
Cada ciclo de cálculo persiste el estado analítico consolidado en:
`nexus_data/CAJA_NEGRA/panel_caja_negra/metricas_consolidadas.json`
Compatible con el instalador de Electron (`AppData\Roaming\Nexus Market Engine\nexus_data`) y el entorno de desarrollo local.

### 3.5. Interfaz Visual Forense (UI)
* **4 Tarjetas de Resumen:** Total Evaluadas, Aprobadas (%), Rechazos Preventivos (%), Causa #1 de Rechazo.
* **Ranking Visual con Barras:** Muestra porcentaje y conteo de cada motivo de rechazo.
* **Matriz Interactiva de Sesiones:** Tarjetas seleccionables para filtrar por sesión de mercado.
* **Muro Forense (Últimos 50 Eventos):**
  * Filtros rápidos (`Todos`, `Aprobadas`, `Rechazadas`).
  * Buscador en tiempo real por símbolo, código o detalle.
  * Acordeón desplegable al clic: Expone la **Narrativa Cuántica (Veredicto)**, convicción porcentual, bloque responsable y timestamps ISO.

---

## 4. VERIFICACIÓN TÉCNICA
* Compilación: `npx tsc --noEmit` → **Código de salida 0 (CERO ERRORES)**.
* Flujo de datos: Compatible con Server-Sent Events (SSE) y llamadas directas `?format=json`.

---

## 5. ✅ MEJORA INTEGRADA: ACTUALIZACIÓN FORENSE CAPA 6 (23 NEURONAS & DISCRIMINACIÓN K1/K2)
**Fecha:** 12 de Noviembre de 2026

1. **Red Neuronal Dinámica (23 Sensores):**
   * El componente UI [`BlackboxDashboard.tsx`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/components/features/caja-negra/BlackboxDashboard.tsx) renderiza de forma dinámica las **23 Neuronas** del sistema nervioso (`N-DIR-01/02`, `N-TREND-01`, `N-C1-01`, `N-KIN-01/02`, `N-VOL-01`, `N-RISK-01`, `N-LIQ-01`, `N-EQH-01`, `N-REV-01`, `N-MEM-01`, `N-REV-SETUP-01`, `N-CYC-01..04`, `N-HTF-01`, `N-TOUCH-01`, `N-GEO-01..04`), eliminando textos estáticos de 16 neuronas.
2. **Discriminación Forense K1 vs K2:**
   * La API [`app/api/caja_negra/route.ts`](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/api/caja_negra/route.ts) reconoce los archivos `RECHAZO-C6-K1` (Veto Direccional) y `RECHAZO-C6-K2` (Veto Geométrico por Muro/RR), clasificando la capa responsable con badge de color púrpura (K2) o ámbar (K1).
3. **Sensorio Independiente en Disco:**
   * Las neuronas se almacenan en `nexus_data/CAJA_NEGRA/EURUSD/SCALPING/[FECHA]/APROBADA/EURUSD_NEURONAS-C6-[ID].json`, garantizando trazabilidad sin pérdida por rotación de rechazos.

---

## 6. ✅ ACTUALIZACIÓN CAPA 6 COMPLETA (3 ESTRATEGIAS + 4 GEO, K1 CONSENSO Y CHECKS DETALLADOS)
**Fecha:** 04 de Diciembre de 2026

1. **Trazabilidad Completa en `PipelineTrail` (`Capa6Pipeline.ts` / `PipelineTrail.ts`):**
   * `neuronasSummary` ahora conserva `nullReason` y `metadata` completos (`status`, `verdict`, `waiting_for`, `not_applicable_reason`, `missing_fields`, `entry`, `trace.checks` y `trace.warnings`).
2. **Backend API (`app/api/caja_negra/route.ts`):**
   * Actualizados los códigos y etiquetas del nuevo K1 (`CONVICTION_TOO_LOW` como `Sin Entrada en Estrategias C6 (0/3 en ENTRY_FOUND)`, `HIGH_DISAGREEMENT`, `INVALID_NEURON_SNAPSHOT`, `INVALID_SNAPSHOT_HOLD`).
   * Derivación automática de `blockingBlock` desde las implicaciones actuales de Capa 6 (`TRIGGER_CONFIRMATION`, `NO_SPACE_FOR_SCALP`, `DIRECTION_ALIGNMENT`, `HOSTILE_ENVIRONMENT`, `RANGE_CONTEXT`, `SOLO_M15_ESPERANDO_M5`) manteniendo compatibilidad con trazas legado.
3. **Panel Forense (`BlackboxDashboard.tsx`):**
   * **K1 Consenso de Estrategias:** muestra la acción, razón (`NO_ENTRY`, `STRATEGY_CONFLICT`, etc.), estrategias a favor (`ENTRY_FOUND`), estrategias en espera (`seeking`) y no aplicables (`notApplicable`), conservando soporte visual para trazas antiguas de 5 bloques.
   * **Radiografía Completa de Capa 6:** tarjetas detalladas para las **3 Estrategias** (`01_trend_continua`, `02_reversion`, `03_pullback`) con estado, veredicto, entrada, motivo de descarte, tags `waiting_for` y desglose fila por fila de `trace.checks` (`✓`/`✕`, valor `actual` vs `expected`, y `warnings`), más las **4 Neuronas Geométricas** (`N-GEO-01..04`).
4. **Pestaña `Auditoría Clústeres (Pullback & Reversión C5 ➔ C6)` (`clusterAudit`):**
   * Cruza los `TRACE-C5-ORQUESTADOR-*` con `NEURONAS-C6-*` y decisiones K1/K2/C7 por `tickKey`.
   * Cuenta cuántos eventos aprobó el **Clúster Pullback** y el **Clúster Reversión** antes de neuronas (`totalClusterEvents`, `uniqueEvents`, `m5ActionableCount`), cuántos aprobó/esperó/rechazó la neurona correspondiente (`03_pullback` / `02_reversion`) y sus principales motivos de freno.
   * Muestra la tabla de tickets aprobados por clúster con filtro (`Pullback`, `Reversión`, `Rechazados Neurona`, `En Espera`, `Aprobados Neurona`) y detalle desplegable de cada check para auditar si la decisión fue correcta.
5. **500 Señales Paginadas (100 por Hoja) y Pestaña `Aprobados Permanentes`:**
   * `route.ts` ampliado de 100 a **500 señales** recientes (`recentEvents`) y **500 eventos de clúster** (`clusterAudit.events`), más `approvedEvents` completo sin recorte.
   * `BlackboxDashboard.tsx` separa los resultados en **hojas de 100 señales** (`PaginationBar`) y agrega la pestaña **`Aprobados Permanentes (Fecha y Hora)`** donde los aprobados nunca se borran.

---

## 7. ✅ ACTUALIZACIÓN INTEGRAL (5 ESTRATEGIAS + `N-GEO-05`, DIRECCIÓN 1H, GRÁFICO 24H, NARRADORES Y LATERALIDAD)
**Fecha:** 25 de Diciembre de 2026

### 7.1. Las 6 Pestañas Activas en `BlackboxDashboard.tsx`
1. **`DECISIONS`:** Veredictos K1/K2/C7, Radar Forense (`TREND` 1H/15M/5M, `DIRECTION` **1H/15M/5M/Micro**, `TRIGGER`, muros y `N-GEO-05`), Estadísticas por Período (`daily`, `weekly`, `monthly`) y **Narrador Forense** (spans activos + contadores `Trigger ↔ Micro`, `Trend 1H ↔ Dirección 1H`, `Trend 15M ↔ Dirección 15M`, `Trend 5M ↔ Dirección 5M`).
2. **`TREND_DIR` (`TrendDirectionTab.tsx` + `TrendDirectionIntelSections.tsx`):** Visor gráfico 24H (`lightweight-charts`) con velas `H1`/`M15`/`M5`, **Dirección 1H real en vivo (`C5_LIVE` desde `direction_state.macro`)**, muros S/R, marcadores `N-01`..`N-05`, preservación de zoom (`getVisibleLogicalRange` / `setVisibleLogicalRange`) ante pulsos SSE, botón **Reset Zoom**, tablero vivo de 7 pilares y análisis de acoplamiento por buckets de pips.
3. **`CLUSTERS`:** Auditoría de cruces C5→C6 para Pullback y Reversión.
4. **`APPROVED` (`+ K1OutcomePanel.tsx`):** Histórico permanente `ENTRY_FOUND` (`N-01`..`N-05`) y evaluación ex-post MFE/MAE por neurona y por los 8 pilares (`TH1`, `DH1`, `T15`, `T5`, `D15`, `D5`, `MIC`, `TRG`).
5. **`NGEO05` (`NGeo05Narrator.ts`):** Auditoría completa de `N-GEO-05` (`ROMPE` / `NO_ROMPE` / `NOT_AVAILABLE`), puente `N-GEO-01 -> K2` y resultado ex-post (`ROMPE_CONFIRMADA`, `FALSA_RUPTURA`, `NO_ROMPE_ACERTADO`, `FRENO_FALSO_ATRAVESO`, `SIN_LLEGADA`).
6. **`NARRADOR_LATERAL` (`NarradorLateralTab.tsx` + `NarradorLateralReader.ts`):** Observador de lateralidad H1 (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`, `SIN_EPISODIO`), canal H1, presión, episodios, hitos y `resumen_dia.md` (con lectura de `Dir H1` vía `GobiernoRegimenCapa6.ts`).

### 7.2. Mapa Rápido de Archivos y Rutas Actuales
* **UI (`app/components/features/caja-negra/`):** `BlackboxDashboard.tsx`, `TrendDirectionTab.tsx`, `TrendDirectionIntelSections.tsx`, `K1OutcomePanel.tsx`, `NarradorLateralTab.tsx`.
* **Backend (`app/api/caja_negra/`):** `route.ts`, `ForensicNarrator.ts`, `TrendDirectionNarrator.ts`, `TrendDirectionIntelligence.ts`, `NGeo05Narrator.ts`, `K1OutcomeAnalyzer.ts`, `PeriodPartitioner.ts`, `NarradorLateralReader.ts`.
* **Narrador Global Lateral (`app/services/trading/library/narradores_globales/`):** `NarradorGlobalTypes.ts`, `NarradorGlobalLateral.ts`, `DetectorCanalLateralH1.ts`, `EvaluadorPresionH1.ts`, `MaquinaEstadosLateralidad.ts`, `CajaNegraNarradorLateral.ts` y puente en `app/services/trading/library/signal/EURUSD/Scalping/GobiernoRegimenCapa6.ts`.
* **Rutas de App y Tests:** `app/lib/nexus-paths.ts`, `app/page.tsx`, `app/components/layout/Sidebar.tsx`, `NarradorLateralReader.test.ts`, `TrendDirectionIntelligence.test.ts`, `NarradorGlobalLateral.test.ts`.

### 7.3. Códigos Adicionales Activos en el Panel
* **Rechazos (`rejectCode`):** `REJECT_NO_SPACE`, `REJECT_TP_TOO_SMALL`, `REJECTED_GEOMETRY`, `CONVICTION_TOO_LOW`, `HIGH_DISAGREEMENT`, `NO_SOVEREIGN_DIRECTION`, `FRICTION_EXCEEDS_THRUST`, `CLEAR_HAZARD_REVERSAL`, `INVALID_NEURON_SNAPSHOT`, `INVALID_SNAPSHOT_HOLD`, `REJECT_REGIME`, `REJECT_SPREAD`, `REJECT_VOLATILITY`, `REJECT_MOMENTUM`, `REJECT_SESSION`, `REJECT_SESSION_ASIA`, `REJECT_RISK_CAPA8`, `*RISK_CAPA7*`.
* **Estrategias y Eventos (`N-01`..`N-05`):** `START`, `PENDING`, `APPROVED`, `OFF`.
* **Pilares y Acoplamiento (`TrendDirectionIntelligence.ts`):** `TREND_H1`, `TREND_M15`, `TREND_M5`, `DIR_H1`, `DIR_M15`, `DIR_M5`, `MICRO_M5`; estados `EXPANSION_FUERTE`, `ACOPLADO_SIGUIENDO`, `DENTRO_EN_RETROCESO`, `DESACOPLADO_EN_CONTRA`, `NUNCA_LA_SIGUIO`, `RUIDO_CORTO`, `EN_EVALUACION`.
* **Resultados K1 Ex-Post (`K1MoveOutcome`):** `EXITO_25P`, `BUENA`, `PRODUCTIVA`, `CORTA`, `PERDEDORA`, `EN_CURSO`, `SIN_VELAS`.

> Para el catálogo detallado archivo por archivo y tabla completa de códigos, consultar también [Dashboard_Panel_Caja_Negra.md](file:///D:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/nexus_data/registro_reparaciones/SITEMAS%20NEXUS/Dashboard_Panel_Caja_Negra.md).
