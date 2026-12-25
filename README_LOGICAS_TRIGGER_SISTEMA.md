# README — LÓGICAS DE TRIGGER Y MICRODIRECCIÓN EN NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Especialidad:** SCALPING / INTRADAY  
**Autoridad operacional:** M5  
**Ciclo:** vela cerrada, pipeline síncrono, un ciclo cada cinco minutos  
**Fecha de revisión del código de referencia:** 22-12-2026  
**Propósito:** documentar qué constituye el Trigger actual, qué motores y clusters producen su metadata, cómo C5 la organiza, cómo C6 la utiliza como evidencia de entrada y qué relación existe actualmente —y cuál queda pendiente— con Dirección y MicroDirección.

---

## 0. Mapa de los README principales

| Documento | Qué contiene | Cuándo consultarlo |
|---|---|---|
| [README.md](./README.md) | Documento maestro: identidad de NEXUS, arquitectura C0→C8, capas y flujo general. | Para comprender el sistema completo. |
| [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md) | Definición conceptual de TREND, DIRECCIÓN, ESTRUCTURA Y MUROS y TRIGGER/MICRODIRECCIÓN. | Para separar las responsabilidades de los cuatro pilares. |
| [README_LOGICAS_TREND_SISTEMA.md](./README_LOGICAS_TREND_SISTEMA.md) | Lógica real de TREND H1, M15 y M5. | Para auditar la trayectoria y evolución tendencial. |
| [README_LOGICAS_DIRECCION_SISTEMA.md](./README_LOGICAS_DIRECCION_SISTEMA.md) | Lógica real de Dirección M15/M5 y MicroDirección M5. | Para auditar dominancia, fuerza, persistencia y orientación direccional. |
| [README_LOGICAS_STRUCTURE_SISTEMA.md](./README_LOGICAS_STRUCTURE_SISTEMA.md) | Lógica real de Structure H1/M15/M5: muros, fuerza, distancias, espacio y entrega a C5. | Para auditar soportes, resistencias y obstáculos. |
| [README_LOGICAS_TRIGGER_SISTEMA.md](./README_LOGICAS_TRIGGER_SISTEMA.md) | Motores y clusters de Trigger, metadata de impulso, precisión y microestructura, uso en C6 y relación con Dirección/MicroDirección. | Para auditar el gatillo operacional y su coordinación direccional. |
| [README_LOGICA_DE_MERCADO.md](./README_LOGICA_DE_MERCADO.md) | Régimen de mercado H1, lateralidad sostenida, lectura táctica M15 y reactividad M5. | Para interpretar la coordinación multitemporal según el tipo de mercado. |
| [READ ME: WORK RULES](./READ%20ME:%20WORK%20RULES) | Reglas sobre repositorio, 02-REPARACIONES, versiones y trazabilidad. | Antes de revisar o modificar código. |

Carpetas de referencia:

- [01_PRUEBAS](./01_PRUEBAS/): registros y evidencia.
- [02-REPARACIONES](./02-REPARACIONES/): archivos reparados pendientes de integración.

**Regla de versiones:** si un archivo existe en 02-REPARACIONES, esa copia es la versión reparada pendiente. Mientras siga allí, los resultados en vivo corresponden al archivo de producción. REPARADO no significa ACTIVO.

**Alcance documental:** GitHub es la referencia de código y estructura para esta revisión; no es el entorno donde se ejecuta el EXE local. Este documento no afirma haber ejecutado, compilado ni probado el sistema local.

---

## 1. Qué es TRIGGER dentro de NEXUS

TRIGGER responde a una pregunta diferente de TREND, DIRECCIÓN y STRUCTURE:

> ¿Existe ahora un impulso operacional suficientemente real, alineado y ejecutable para que una estrategia de C6 pueda considerar una entrada?

TRIGGER no determina por sí solo si la operación debe ser BUY o SELL. Tampoco sustituye la dirección de la estrategia, la estructura de tendencia, los muros ni la decisión final de C6.

En el código actual, Trigger es un bloque analítico compuesto por tres clusters operacionales:

1. **ImpulseForceCluster:** mide el impulso físico inmediato, su orientación, fuerza, velocidad, eficiencia, continuidad y agotamiento. Integra el microgatillo de tres velas.
2. **EntryPrecisionCluster:** mide la calidad de ruptura, la calidad de reversión y las condiciones temporales de ejecución.
3. **MicrostructureCluster:** mide fricción, absorción, divergencia/manipulación y riesgo de falso rompimiento o trampa de liquidez.

Los tres entregan evidencia distinta. No son tres votos equivalentes ni tres versiones de la misma variable.

### 1.1 Separación obligatoria de responsabilidades

| Especialidad | Pregunta | No debe hacer |
|---|---|---|
| TREND | ¿Qué estructura tendencial está desarrollando el precio? | Convertirse en gatillo microinstantáneo. |
| DIRECCIÓN | ¿Qué lado domina el movimiento y con qué fuerza/persistencia? | Sustituir el análisis de impulso inmediato. |
| MICRODIRECCIÓN | ¿Qué orientación domina en una ventana micro y qué consistencia conserva? | Confundirse con la confirmación física del Trigger. |
| STRUCTURE | ¿Qué muros existen y cuánto espacio queda? | Autorizar una entrada por sí sola. |
| TRIGGER | ¿El impulso y las condiciones de ejecución están presentes ahora? | Decidir la estrategia BUY/SELL o reemplazar C6. |

**Distinción central:** Dirección describe la orientación y persistencia del movimiento; Trigger confirma el impulso ejecutable en el momento. Pueden coincidir, divergir o estar en estados distintos sin que deban fusionarse en una única variable.

---

## 2. Productor inmediato del microgatillo: MicroMomentumTriggerEngineV1

**Archivo:** models/basic/MicroMomentumTriggerEngineV1.ts  
**ID:** math_micro_momentum_trigger_v1  
**Versión declarada:** 1.0.0  
**Ventana:** 3 velas cerradas.  
**Uso operacional en C4:** M5, dentro de ImpulseForceCluster.

El motor recibe las velas C1 enriquecidas que le entrega el flujo correspondiente. Su cálculo utiliza las tres velas más recientes de la serie recibida y el ATR de la última vela.

### 2.1 Validación de entrada

El motor retorna null si:

- No recibe al menos tres velas.
- El ATR actual no es numérico, finito o positivo.
- Alguna de las tres velas carece de OHLC válido.
- Una vela tiene rango high-low no positivo o no válido.
- El rango total no permite calcular el ratio de cuerpo.

La reparación documentada en el propio motor elimina rangos artificiales, divisiones ocultadas y sustituciones de datos inexistentes. La regla aplicada es Missing > Fake.

### 2.2 Fórmulas reales

Sea c1 la vela más antigua y c3 la más reciente de la ventana:

**Desplazamiento neto:**

- netChange = c3.close − c1.open
- netChange > 0 → ALCISTA.
- netChange < 0 → BAJISTA.
- netChange = 0 → LATERAL.

**Relación de cuerpo:**

- totalBody = suma de abs(close − open) de las tres velas.
- totalRange = suma de high − low.
- bodyRatio = totalBody / totalRange.

**Alineación de cierres:**

- Cuenta cuántas velas tienen cuerpo en el sentido de netChange.
- alignmentRatio = alignedCloses / 3.

**Normalización del cuerpo frente al ATR:**

- bodyToAtrRatio = min(1, totalBody / (currentATR × 1.5)).

**Fuerza micro:**

- micro_force_score = clamp(0, 1, 0.40 × bodyRatio + 0.30 × alignmentRatio + 0.30 × bodyToAtrRatio).

**Recorrido del impulso:**

- micro_impulse_pips = abs(netChange) / 0.0001.

### 2.3 Confirmación del microgatillo

El motor establece is_trigger_confirmed = true únicamente cuando se cumplen simultáneamente:

- micro_force_score ≥ 0.60.
- micro_impulse_pips ≥ 1.5.
- micro_direction no es LATERAL.

Estos valores pertenecen al código del motor. No son una calibración retrospectiva demostrada por este documento.

### 2.4 Metadata de salida

| Campo | Significado |
|---|---|
| direction | Dirección compatible con el contrato general del motor. |
| confidence | micro_force_score × 100; no es probabilidad estadística calibrada. |
| value | micro_force_score. |
| metadata.micro_direction | ALCISTA, BAJISTA o LATERAL. |
| metadata.micro_force_score | Fuerza del impulso de tres velas, entre 0 y 1. |
| metadata.is_trigger_confirmed | Resultado booleano del gatillo inmediato. |
| metadata.micro_impulse_pips | Recorrido neto en pips. |
| metadata.body_ratio | Proporción del cuerpo agregado respecto al rango agregado. |
| metadata.alignment_ratio | Fracción de las tres velas alineadas con el desplazamiento neto. |
| metadata.model_type | Identificador del motor. |

**Límite:** este motor mide el impulso inmediato de tres velas. No mide por sí solo continuidad de la pierna, agotamiento completo, espacio hasta un muro ni calidad global de la entrada. Esa integración corresponde a los clusters.

---

## 3. Cluster de fuerza e impulso: ImpulseForceCluster

**Archivo:** models/advanced/ENSAMBLE_OPERACION/ImpulseForceCluster.ts  
**Función productora:** calculateImpulseForceCluster  
**Temporalidad de aplicación en el router:** M5 / OPERACION.

Es el núcleo del bloque de Trigger. No se limita a copiar is_trigger_confirmed. Combina el microgatillo con la iniciativa inmediata, la anatomía de la pierna, la eficiencia y el estado de volatilidad.

### 3.1 Motores obligatorios

El router C4 declara estos cinco productores para ImpulseForceCluster:

| Motor | ID | Aporte |
|---|---|---|
| OrderFlow reactivo | math_basic_orderflow_v1 | Iniciativa, absorción y stop-hunt. |
| GARCH | math_garch_volatility | Volatilidad actual, forecast, volatility_z y fase. |
| Momentum e inercia | math_momentum_inertia_v1 | Anatomía de la pierna, pips, barras, velocidad y retroceso. |
| Eficiencia | math_basic_efficiency_v1 | Kaufman ER, dimensión fractal y consistencia direccional. |
| Microgatillo | math_micro_momentum_trigger_v1 | Confirmación y recorrido de las últimas tres velas. |

Si falta cualquiera de los cinco bloques de metadata obligatorios o no cumple el contrato, el cluster retorna null.

### 3.2 Construcción de la orientación del impulso

El cluster calcula:

- marketInitiative × 0.35.
- legSign × 0.30.
- microSign × 0.20.
- directionalConsistency × 0.15.

La suma forma impulseVector.

Clasificación:

- impulseVector ≥ +0.25 → impulse_side = BULL.
- impulseVector ≤ −0.25 → impulse_side = BEAR.
- Entre ambos límites → impulse_side = NEUTRAL.

Esto es una orientación compuesta del impulso, no la decisión BUY/SELL de C6.

### 3.3 Velocidad, empuje y fuerza de entrada

**Velocidad:**

- normInitiative = abs(marketInitiative).
- normVolShock = clamp01(garchVolZ / 2).
- speedBase = 0.50 × normInitiative + 0.50 × normVolShock.
- inertiaMultiplier = 0.70 + 0.30 × inertiaScore.
- execution_speed = clamp01(speedBase × inertiaMultiplier).

**Empuje limpio:**

El cluster comprueba la alineación entre:

- Iniciativa de OrderFlow con el lado del impulso.
- Dirección de la pierna de inercia.
- Dirección del microgatillo.

La evidencia de alineación se combina con efficiencyRatio y el aporte del microgatillo para producir cleanPush.

**Fuerza de entrada:**

- entry_force_score = sqrt(execution_speed × cleanPush), cuando impulse_side no es NEUTRAL.
- Si impulse_side es NEUTRAL, entry_force_score = 0.

La media geométrica impide que una velocidad elevada compense un empuje limpio nulo, o viceversa.

### 3.4 Agotamiento

exhaustion_risk integra cuatro grupos:

1. Absorción y stop-hunt.
2. Desgaste de la pierna: overlap, retroceso máximo y porcentaje direccional.
3. Pérdida de eficiencia y rugosidad fractal.
4. Clímax de volatilidad sin eficiencia o desaceleración durante contracción GARCH.

exhaustion_detected se activa cuando exhaustion_risk ≥ 0.55.

force_state puede ser:

- FRESH_EXPANSION.
- SUSTAINED_IMPULSE.
- EXHAUSTION_WARNING.
- CHOPPY_WEAK.

No debe confundirse exhaustion_risk del impulso con directional_exhaustion del cluster de Dirección. Son mediciones diferentes y proceden de especialidades distintas.

### 3.5 Capacidad de continuación

garchSupport depende de la fase:

- EXPANSION → 1.00.
- STABLE → 0.75.
- CONTRACTION → 0.45.

continuation_capacity combina:

- efficiencyRatio × 0.35.
- inertiaScore × 0.35.
- garchSupport × 0.30.

Después aplica el factor de calidad de la pierna y la penalización por agotamiento.

### 3.6 Condición estricta is_impulse_ready

El cluster declara is_impulse_ready = true solo si:

- impulse_side no es NEUTRAL.
- La pierna no está degradada.
- entry_force_score ≥ 0.45.
- efficiency_ratio ≥ 0.35.
- continuation_capacity ≥ 0.40.
- No existe exhaustion_detected.
- El microgatillo está alineado con impulse_side.
- is_trigger_confirmed es true.

Esta es la condición compuesta de impulso listo que produce el cluster. No equivale por sí sola a una autorización de operación.

### 3.7 Metadata de salida

| Campo | Qué describe |
|---|---|
| impulse_side | BULL, BEAR o NEUTRAL. |
| entry_force_score | Fuerza compuesta de entrada. |
| execution_speed | Velocidad de ejecución estimada por iniciativa, volatilidad e inercia. |
| efficiency_ratio | Eficiencia del desplazamiento. |
| continuation_capacity | Capacidad estimada de continuidad. |
| exhaustion_risk | Riesgo cuantitativo de desgaste/agotamiento. |
| exhaustion_detected | Estado booleano de agotamiento. |
| force_state | Estado cualitativo del impulso. |
| is_impulse_ready | Confirmación compuesta de impulso listo. |
| remaining_potential_pips | Potencial restante estimado. |
| projected_run_pips | Pierna observada más potencial restante estimado. |
| trigger_data | Subcontrato del microgatillo de tres velas. |
| impulse_data | Subcontrato de anatomía de la pierna, velocidad, calidad y fase GARCH. |

El subcontrato trigger_data conserva:

- micro_direction.
- micro_force_score.
- is_trigger_confirmed.
- micro_impulse_pips.
- body_ratio.
- alignment_ratio.

El subcontrato impulse_data conserva:

- impulse_leg_pips.
- impulse_bars.
- velocity_pips_per_bar.
- inertia_strength_score.
- is_bullish_leg.
- is_quality_impulse.
- is_degraded.
- garch_phase.
- garch_volatility_z.
- quality_checks: directional_pct, avg_overlap_pct, max_pullback_pct y relative_speed.

---

## 4. Cluster de precisión de entrada: EntryPrecisionCluster

**Archivo:** models/advanced/ENSAMBLE_OPERACION/EntryPrecisionCluster.ts  
**Función productora:** calculateEntryPrecisionCluster  
**Uso en el router actual:** bloque OPERACION M5, con BarScopedContext.

Su responsabilidad es evaluar calidad y timing del setup. No es un gatillo autónomo, no genera dirección operativa y no sustituye al cluster de impulso.

### 4.1 Motores obligatorios

| Motor | Metadata utilizada |
|---|---|
| Bollinger | middle_band, upper_band, lower_band, band_width, percent_b. |
| OrderFlow imbalance | accumulation_flag, distribution_flag, exhaustion_flag. |
| Permutation Entropy | entropy. |
| GARCH | volatility_z, volatility_forecast, volatility, garch_regime. |
| ARIMA | error_std. |
| ZScore | pei, stat_distance. |

Si falta uno de los seis bloques de metadata obligatorios, el cluster retorna null.

### 4.2 Memoria acotada

Este cluster es una excepción importante frente a la regla general de clusters puros sin memoria persistente:

- Utiliza BarScopedMemoryStore.
- Mantiene hasta 12 valores de band_width.
- Actualiza la ventana cuando identifica una barra nueva.
- Calcula expansión respecto al mínimo de la memoria.
- La memoria está aislada por contexto de barra.

No es una memoria de dirección ni de Trigger. Su función es disponer de una referencia acotada para evaluar expansión de bandas y warm-up.

### 4.3 Reversal quality

reversal_quality integra:

- PEI × 0.30.
- edgeProximity × 0.25.
- exhaustion_flag: aporte 0.30.
- Entropía normalizada como caos × 0.15.

Además aplica un filtro de tolerancia cuando el precio no está suficientemente cerca de los bordes de Bollinger. La presencia o ausencia de flags de OrderFlow modula ese resultado.

### 4.4 Breakout quality

breakout_quality integra:

- Expansión física de Bollinger × 0.30.
- Compresión de entropía × 0.20.
- Expansión de volatilidad Z × 0.20.
- Confirmación de OrderFlow junto al borde × 0.30.

El cluster mantiene separados breakout_quality y reversal_quality porque describen setups distintos.

### 4.5 Execution timing

execution_timing_score parte de 1.0 y aplica:

- Penalización por incertidumbre ARIMA mediante error_std.
- Penalización cuando volatility_forecast / volatility > 1.2.
- Multiplicador 0.5 para EXTREME_VOLATILITY.
- Multiplicador 0.7 para HIGH_VOLATILITY.
- Penalización de warm-up mientras la memoria de bandas no alcanza sus 12 registros.
- Premio limitado por una desviación estadística clara, cuando existe.

El resultado se limita al intervalo [0, 1].

### 4.6 Score agregado y advertencia crítica

El código calcula:

entry_quality_score = sqrt(max(breakout_quality, reversal_quality) × execution_timing_score).

**No debe utilizarse entry_quality_score aislado para confirmar una continuación.**

Un valor agregado alto puede proceder de reversal_quality aunque breakout_quality sea bajo. Para una ruptura/continuación se debe leer breakout_quality; para una reversión, reversal_quality. Para el filtro temporal de las neuronas, el campo que actualmente se lee es execution_timing_score.

### 4.7 Metadata de salida

| Campo | Significado |
|---|---|
| entry_quality_score | Score agregado de setup y timing. |
| breakout_quality | Calidad analítica de ruptura/continuación. |
| reversal_quality | Calidad analítica de reversión. |
| execution_timing_score | Calidad temporal de ejecución. |

---

## 5. Cluster de microestructura: MicrostructureCluster

**Archivo:** models/advanced/ENSAMBLE_OPERACION/MicrostructureCluster.ts  
**Función productora:** calculateMicrostructureCluster  
**Uso en el router actual:** bloque OPERACION M5.

Este cluster informa sobre fricción y riesgos microestructurales. Sus cuatro resultados son scores continuos entre 0 y 1; no son booleanos ni decisiones de entrada.

### 5.1 Motores obligatorios

1. math_orderflow_imbalance.
2. math_basic_orderflow_v1.
3. permutation_entropy_v1.
4. math_garch_volatility.
5. math_basic_zscore_v1.

La falta de metadata obligatoria o un campo crítico inválido produce null. El código valida explícitamente flags booleanos, campos numéricos y régimen GARCH.

### 5.2 Semántica real en Forex Spot OTC / MT5

El propio cluster aclara que no existe un libro de órdenes global ni flujo institucional observable en Forex Spot OTC.

Por tanto, sus nombres deben interpretarse con esta semántica:

- absorption_detected: fricción de ticks/esfuerzo sin desplazamiento, combinando absorción reactiva, exhaustion_flag y entropía comprimida.
- manipulation_risk: divergencia estadística entre stat_distance y presión de cuerpo/mecha, junto con cambios de presión y actividad de ticks.
- fakeout_probability: evidencia de expansión de volatilidad sin convicción suficiente en el cuerpo/mecha, modulada por régimen GARCH.
- liquidity_trap_risk: coexistencia de fricción/absorción y divergencia/manipulación.

No representan una lectura directa de órdenes institucionales de un mercado centralizado.

### 5.3 Fórmulas principales

**Absorción:**

- Escalado de liquidity_absorption_normalized respecto a 2.0, con peso 0.50.
- exhaustion_flag aporta 0.30 y un bono PEI limitado.
- Entropía comprimida aporta 0.20.
- Resultado limitado a [0, 1].

**Manipulación:**

- Detecta divergencia entre stat_distance e imbalance.
- Añade evidencia cuando accumulation_flag o distribution_flag están activos.
- Añade evidencia en régimen NORMAL con PEI elevado.
- Resultado limitado a [0, 1].

**Falso rompimiento:**

- Se activa evidencia cuando volatility_z > 1.0 y abs(imbalance) < 0.2.
- Se modula por HIGH_VOLATILITY o EXTREME_VOLATILITY.
- El campo se llama fakeout_probability, pero el código construye un score heurístico, no una probabilidad calibrada estadísticamente.

**Trampa de liquidez:**

- liquidity_trap_risk = sqrt(absorption_detected × manipulation_risk).
- En régimen NORMAL y con riesgo superior a 0.2, el código añade 0.1 antes del límite final.

### 5.4 Metadata de salida

| Campo | Significado |
|---|---|
| fakeout_probability | Score de evidencia de falso rompimiento. |
| manipulation_risk | Score de divergencia/manipulación. |
| absorption_detected | Score de fricción/absorción. |
| liquidity_trap_risk | Score combinado de fricción y divergencia. |

El cluster informa; no decide por sí solo. Las neuronas C6 son las que interpretan esos scores según su estrategia y configuración.

---

## 6. C5: TriggerOrchestrator

**Archivo visible en GitHub:** models/combined/TriggerOrchestrator.ts  
**Función:** TriggerOrchestrator.orchestrate  
**Responsabilidad:** organizar las tres salidas de C4.

Recibe:

- impulse: ImpulseForceClusterOutput.
- entryPrecision: salida de EntryPrecisionCluster.
- microstructure: salida de MicrostructureCluster.
- snapshotId: identificador del ciclo.

Su contrato de salida es:

- snapshotId.
- impulse.
- entryPrecision.
- microstructure.

El orquestador conserva internamente las salidas completas del ciclo y expone los campos analizados con los mismos nombres y valores.

### 6.1 Qué no hace

TriggerOrchestrator:

- No decide BUY, SELL ni NO OPERAR.
- No autoriza una operación.
- No determina el lado de la estrategia.
- No calcula precio de entrada, SL, TP ni RR.
- No recalcula los scores de los clusters.
- No fusiona las tres especialidades en un nuevo score.
- No crea una relación matemática entre Dirección y Trigger.
- No conserva resultados entre ciclos.

Por tanto, TriggerOrchestrator es un organizador de metadata, no el decisor del gatillo final.

### 6.2 Entrada desde EURUSD_OrquestadorRouter

**Archivo:** models/combined/EURUSD_OrquestadorRouter.ts

En el bloque de Trigger, el router entrega:

- clusterResults.impulse_force → impulse.
- clusterResults.entry_precision → entryPrecision.
- clusterResults.microstructure → microstructure.

La salida se publica como trigger_state y se transporta hacia C6.

El router no agrega un objeto de Dirección ni MicroDirección al contrato actual de TriggerOrchestrator.

---

## 7. Cómo C6 utiliza actualmente la metadata de Trigger

Trigger se utiliza como evidencia operacional dentro de las neuronas. No se ejecuta una orden por el simple hecho de que is_trigger_confirmed sea true.

### 7.1 Compuerta de impulso

En las neuronas de continuidad, pullback y ruptura inspeccionadas, el patrón principal compara la dirección esperada de la estrategia con:

- impulse.is_impulse_ready.
- impulse.impulse_side.
- impulse.trigger_data.is_trigger_confirmed.
- impulse.trigger_data.micro_direction.
- impulse.exhaustion_detected.

La ruta compuesta acepta el impulso listo si coincide con el lado esperado. También existe una ruta de confirmación micro cuando el microgatillo está confirmado, su dirección coincide con el lado esperado y no hay agotamiento.

La ruta micro no convierte una dirección contraria en una entrada válida.

### 7.2 Compuerta de timing

Las neuronas leen execution_timing_score, no el score agregado entry_quality_score, como evidencia temporal explícita.

En 01_TrendContinua y 03_Pullback los valores iniciales visibles son:

- minTimingScore = 0.45.
- maxMicrostructureRisk = 0.60.

Estos valores pertenecen a las configuraciones iniciales de esas neuronas y no deben generalizarse automáticamente a cualquier otra neurona.

### 7.3 Compuerta de microestructura

Las neuronas inspeccionadas validan:

- fakeout_probability.
- liquidity_trap_risk.
- manipulation_risk.

En 01_TrendContinua y 03_Pullback los tres scores deben quedar por debajo de maxMicrostructureRisk. Si no se cumple la condición, la neurona registra la espera correspondiente y no declara ENTRY_FOUND por esa ruta.

### 7.4 Qué papel desempeña cada bloque

| Bloque | Función en la evaluación |
|---|---|
| impulse.is_impulse_ready | Evidencia compuesta de impulso listo. |
| trigger_data.is_trigger_confirmed | Confirmación del desplazamiento micro de tres velas. |
| trigger_data.micro_direction | Comprueba que el microimpulso coincide con el lado esperado. |
| exhaustion_detected / exhaustion_risk | Detecta si el impulso está desgastado o agotado. |
| execution_timing_score | Evalúa si el momento de ejecución es aceptable. |
| fakeout_probability | Advierte sobre posible ruptura falsa. |
| manipulation_risk | Advierte sobre divergencia y comportamiento anómalo. |
| liquidity_trap_risk | Advierte sobre fricción y trampa de liquidez. |

Las neuronas producen su veredicto y evidencia. K1/K2 y las capas posteriores conservan sus responsabilidades; Trigger no reemplaza la decisión de C6 ni la geometría de riesgo.

---

## 8. Dirección y MicroDirección: relación actual con Trigger

Esta sección distingue tres estados que no deben mezclarse: conexión de datos existente, uso localizado en C6 e integración general todavía pendiente.

### 8.1 Dirección normal

DirectionOrchestrator organiza:

- Dirección M15: TacticalDirectionCluster.
- Dirección M5: DirectionalCluster.
- MicroDirección M5: MicroDirectionCluster.

El contrato expone por separado tactical, operational y micro. No fusiona esas tres salidas en un único voto.

La salida de Dirección se publica en C5 como direction_state. La salida de Trigger se publica separadamente como trigger_state.

### 8.2 Qué mide MicroDirección

**Motor:** MicroCandleDirectionEngine.  
**ID:** math_micro_candle_direction_v1.  
**Cluster:** MicroDirectionCluster.  
**Temporalidad:** M5.  
**Ventana configurada en WINDOW_CONFIG:** 4 velas.

El motor mide orientación micro con una ventana mayor que las tres velas del MicroMomentumTriggerEngineV1. No mide fuerza del gatillo ni decide una entrada.

Sus componentes principales son:

- ROC porcentual firmado.
- Desplazamiento neto normalizado por ATR.
- Eficiencia firmada del recorrido.
- Persistencia direccional.
- Consistencia de intervalos alineados.
- Racha direccional más reciente.

El score se forma con:

- ROC normalizado por ATR × 0.40.
- Eficiencia firmada × 0.40.
- Persistencia × 0.20.

El estado puede ser CLEAR, FORMING o NEUTRAL. Cuando no cumple los requisitos de CLEAR, el contrato no eleva la orientación a BULL o BEAR; informa NEUTRAL en micro_direction y conserva el estado y scores analíticos correspondientes.

Los umbrales por defecto del motor se declaran provisionales y no calibrados para EURUSD. El contrato expone esa condición en calibration_status y warnings.

### 8.3 Metadata de MicroDirectionCluster

| Campo | Significado |
|---|---|
| micro_direction | BULL, BEAR o NEUTRAL. |
| micro_directional_state | CLEAR, FORMING o NEUTRAL. |
| micro_directional_score | Score direccional firmado. |
| micro_directional_strength_score | Magnitud del score, entre 0 y 1. |
| micro_directional_strength_class | WEAK, NORMAL o STRONG. |
| micro_roc | ROC porcentual firmado. |
| micro_roc_atr_score | Desplazamiento neto normalizado por ATR. |
| micro_efficiency_ratio | Eficiencia firmada. |
| micro_persistence | Persistencia firmada. |
| micro_directional_consistency | Fracción de intervalos alineados. |
| micro_directional_run | Racha de intervalos recientes alineados. |
| candles_analyzed | Velas realmente analizadas. |
| source | Motor, versión, ventana, procedencia y calibración. |
| data_quality | Estado degradado y advertencias. |

### 8.4 Diferencia matemática entre MicroDirección y microgatillo

| MicroDirección | Microgatillo de Trigger |
|---|---|
| Ventana configurada de 4 velas M5. | Ventana de 3 velas M5. |
| Mide orientación, eficiencia y persistencia. | Mide impulso inmediato, fuerza de cuerpo, alineación y pips recorridos. |
| Estado CLEAR / FORMING / NEUTRAL. | Confirmación is_trigger_confirmed true/false. |
| Su fuerza es micro_directional_strength_score. | Su fuerza es micro_force_score. |
| No decide si el impulso es ejecutable. | Aporta la confirmación micro inmediata del impulso. |

No se deben intercambiar sus scores ni tratarlos como si midieran lo mismo.

### 8.5 Conexión existente: MicroDirección llega a C5 por Dirección

En EURUSD_ClusterRouter, MicroDirectionCluster se calcula en el bloque OPERACION M5.

EURUSD_OrquestadorRouter entrega esa salida a DirectionOrchestrator como el campo micro. DirectionOrchestrator la expone dentro de direction_state.micro.

Esto significa que MicroDirección ya tiene un transporte de datos hacia C5 dentro del pilar DIRECCIÓN.

### 8.6 Conexión localizada existente: MicroDirección ayuda a N-GEO-05

Hay una conexión adicional y concreta en el código de C6:

1. SistemaNerviosoCapa6 construye la entrada de N-GEO-05 desde Capa5Output.
2. Extrae c5.direction.micro.
3. Comprueba la coherencia del snapshotId antes de transportar MicroDirección.
4. Pasa la salida como micro_direction a NGeo05RuptureNeuron.
5. N-GEO-05 compara esa orientación con impulse.trigger_data.micro_direction y con el lado de impulso.

En N-GEO-05, MicroDirección no reemplaza Trigger. Añade evidencia direccional independiente para evaluar la capacidad del impulso M5 frente al primer muro estructural.

**Concordancia para rescatar una orientación neutral:**

Cuando impulse_side es NEUTRAL, el código contempla una ruta específica. Requiere simultáneamente:

- is_trigger_confirmed = true.
- Una orientación válida del microgatillo.
- micro_force_score ≥ 0.60.
- micro_impulse_pips ≥ 1.5.
- MicroDirección presente y en estado CLEAR.
- MicroDirección alineada con la orientación del microgatillo.
- micro_directional_strength_score ≥ 0.65.

Si se cumple, N-GEO-05 puede establecer directionSource = TRIGGER_MICRO_CONCORDANCE.

**Rutas adicionales de pre-ruptura:**

- Con IMPULSE_SIDE: exige MicroDirección CLEAR alineada, force_state activo, entry_force_score ≥ 0.48, efficiency_ratio ≥ 0.35 y ausencia de divergencia de volumen.
- Con TRIGGER_MICRO_CONCORDANCE: exige MicroDirección CLEAR alineada, strength ≥ 0.70, eficiencia micro ≥ 0.60, micro_force_score ≥ 0.68, micro_impulse_pips ≥ 3.0 y ausencia de divergencia de volumen.

Además, N-GEO-05 rechaza la ruta si MicroDirección presenta una orientación BULL/BEAR contraria al lado del impulso o si contradice el microgatillo.

**Alcance de esta conexión:** es una integración localizada dentro de N-GEO-05, relacionada con la evaluación de ruptura del primer muro. No significa que MicroDirección ya forme parte del contrato general de TriggerOrchestrator ni que todos los gatillos o estrategias la consuman como confirmación.

---

## 9. Qué falta para una integración general Dirección → Trigger

### 9.1 Estado actual comprobable

| Elemento | Estado en el código visible |
|---|---|
| MicroMomentumTriggerEngineV1 | Productor del microgatillo de tres velas. |
| ImpulseForceCluster | Integra el microgatillo con fuerza, eficiencia, continuidad y agotamiento. |
| EntryPrecisionCluster | Calcula calidad de setup y timing. |
| MicrostructureCluster | Calcula scores de fricción y riesgo microestructural. |
| TriggerOrchestrator | Transporta impulse, entryPrecision y microstructure. |
| DirectionOrchestrator | Transporta Dirección M15, Dirección M5 y MicroDirección M5 por separado. |
| N-GEO-05 | Ya utiliza MicroDirección como evidencia adicional y concordancia específica con Trigger. |
| TriggerOrchestrator ← DirectionOrchestrator | No existe como conexión general en el contrato actual inspeccionado. |

Por tanto, la frase correcta no es que MicroDirección no tenga ninguna conexión con Trigger. Tiene un uso localizado en N-GEO-05. Lo que todavía no existe es su integración general como evidencia complementaria del bloque Trigger para todas las estrategias.

### 9.2 Separación que debe conservarse

La relación futura no debería convertir MicroDirección en otro productor de fuerza de impulso ni hacer que Trigger calcule Dirección otra vez.

Cada salida debe conservar su significado:

- Dirección M5: orientación y fuerza direccional normal.
- MicroDirección M5: orientación micro más persistente que una lectura de tres velas.
- Trigger micro: impulso inmediato de tres velas y su confirmación.
- ImpulseForce: fuerza compuesta, continuidad y agotamiento.
- EntryPrecision: calidad del setup y timing.
- Microstructure: fricción y riesgo de ejecución.

### 9.3 Modelo funcional de cooperación propuesto

La conexión general puede organizarse como una comparación de evidencias, manteniendo intactas las salidas originales:

1. **Dirección normal M5 establece el contexto direccional operacional.** Su evidencia no debe convertirse en una copia de Trigger.
2. **MicroDirección M5 aporta estabilidad de orientación.** Puede distinguir una orientación CLEAR y persistente de una orientación FORMING o NEUTRAL.
3. **Trigger aporta la activación física inmediata.** Su microgatillo comprueba fuerza, alineación de velas y recorrido en pips.
4. **La relación entre ambos se evalúa por concordancia, divergencia o ausencia de confirmación.** No se deben sumar directamente scores con semánticas diferentes.
5. **La estrategia C6 conserva el lado esperado y el veredicto.** La cooperación direccional debe ayudar a interpretar el gatillo, no reemplazar la decisión de la neurona ni convertir el orquestador en decisor.

Una futura salida diagnóstica podría describir, sin alterar los productores:

- direction_m5.
- micro_direction_m5 y micro_directional_state.
- trigger_micro_direction.
- impulse_side.
- alignment_status.
- snapshotId y timestamps de origen.

Los estados de relación podrían distinguir concordancia, concordancia parcial, divergencia y evidencia insuficiente. Los umbrales y el efecto operacional de cada estado deben definirse y validarse antes de integrarlos. Este documento no introduce umbrales nuevos ni modifica el comportamiento actual.

### 9.4 Por qué no conviene fusionar las tres orientaciones

Si Dirección normal, MicroDirección y Trigger se convierten en un único score:

- Se pierde la capacidad de saber cuál de las especialidades contradijo a las otras.
- Una fuerza alta del microgatillo podría ocultar una orientación micro inestable.
- Una MicroDirección CLEAR podría confundirse con una confirmación de impulso que todavía no existe.
- Se haría más difícil auditar si una entrada llegó tarde, contra la orientación estable o sin desplazamiento físico suficiente.

La cooperación debe conservar las tres evidencias separadas y registrar su relación.

---

## 10. Flujo de datos resumido

**Productores C2/C3 → C4 → C5 → C6**

- C2/C3 ejecutan motores sobre sus series y ventanas configuradas.
- En OPERACION M5, C4 calcula ImpulseForceCluster, EntryPrecisionCluster y MicrostructureCluster.
- En OPERACION M5, C4 también calcula DirectionalCluster y MicroDirectionCluster.
- DirectionOrchestrator organiza las tres salidas direccionales.
- TriggerOrchestrator organiza las tres salidas del bloque Trigger.
- C5 entrega direction_state y trigger_state como bloques independientes.
- C6 consume Trigger como evidencia de impulso, timing y limpieza microestructural.
- N-GEO-05 recibe además MicroDirección para su evaluación especializada de concordancia y capacidad de ruptura frente al muro.

**Principio:** Dirección explica hacia dónde se orienta el movimiento; MicroDirección mide si esa orientación micro conserva consistencia; Trigger comprueba si existe impulso inmediato ejecutable. La decisión sigue perteneciendo a C6.

---

## 11. Observaciones de auditoría y límites documentales

### 11.1 Ventanas declaradas

En context/EURUSD_CAE_C2_C3.ts, WINDOW_CONFIG declara:

- math_micro_momentum_trigger_v1: M5 = 3, M15 = 3, H1 = 3.
- math_micro_candle_direction_v1: M5 = 4, M15 = 0, H1 = 0.

El microgatillo se consume por ImpulseForceCluster en OPERACION M5. MicroDirección se consume por MicroDirectionCluster en OPERACION M5.

### 11.2 Comentarios de temporalidad frente al uso del router

EntryPrecisionCluster y MicrostructureCluster contienen comentarios generales que mencionan M5/M15. Sin embargo, en el bloque OPERACION inspeccionado de EURUSD_ClusterRouter, ambos se calculan con el paquete de predicciones operacional M5. Este documento describe ese recorrido concreto, no extrapola una segunda ejecución M15 que no aparece en ese bloque.

### 11.3 Ubicación e importación de TriggerOrchestrator en el espejo GitHub

El archivo consultado está ubicado en models/combined/TriggerOrchestrator.ts. EURUSD_OrquestadorRouter.ts muestra un import relativo desde ./scalping/TriggerOrchestrator. La ubicación visible y la ruta de importación no coinciden en el árbol GitHub consultado.

Esto se registra como discrepancia documental de rutas del espejo. No se afirma que el EXE local tenga el mismo problema ni se deduce un fallo de ejecución a partir de GitHub.

### 11.4 Estado de 02-REPARACIONES

En el árbol consultado, 02-REPARACIONES contiene OperationalTrendCluster.ts y un archivo de referencia; no contiene copias de los archivos Trigger/MicroDirección descritos aquí.

Según READ ME: WORK RULES, la ausencia de una copia en 02-REPARACIONES significa que la versión del archivo de producción es la referencia activa registrada en el repositorio. Esto no demuestra por sí solo qué binario local está ejecutándose si el EXE no se ha sincronizado con esa copia.

### 11.5 Calibración

Los scores de fuerza, continuidad, calidad de entrada, fricción y microdirección son métricas de sus respectivos contratos. Un score entre 0 y 1 no implica automáticamente una probabilidad calibrada de éxito.

Los umbrales escritos en el código se documentan como umbrales de implementación. Su eficacia debe medirse con resultados históricos y trazabilidad de operaciones; este README no afirma una validación estadística que no se haya realizado aquí.

---

## 12. Archivos revisados

| Archivo | Responsabilidad |
|---|---|
| models/basic/MicroMomentumTriggerEngineV1.ts | Motor de impulso y confirmación de tres velas. |
| models/advanced/ENSAMBLE_OPERACION/ImpulseForceCluster.ts | Fuerza, impulso, continuidad, agotamiento y recorrido. |
| models/advanced/ENSAMBLE_OPERACION/EntryPrecisionCluster.ts | Breakout quality, reversal quality y timing. |
| models/advanced/ENSAMBLE_OPERACION/MicrostructureCluster.ts | Fricción, absorción, manipulación y fakeout. |
| models/combined/TriggerOrchestrator.ts | Contrato y organización de metadata de Trigger. |
| models/basic/MicroCandleDirectionEngine.ts | Productor matemático de MicroDirección. |
| models/advanced/ENSAMBLE_OPERACION/MicroDirectionCluster.ts | Contrato C4 de MicroDirección M5. |
| models/combined/DirectionOrchestrator.ts | Organización de Dirección M15, M5 y MicroDirección M5. |
| models/advanced/EURUSD_ClusterRouter.ts | Distribución de motores y cálculo de clusters C4. |
| models/combined/EURUSD_OrquestadorRouter.ts | Transporte de Direction y Trigger a C5. |
| signal/SistemaNerviosoCapa6.ts | Distribución de los contratos C5 a las neuronas y construcción de entrada de N-GEO-05. |
| signal/Neurons/01_TrendContinua.ts | Uso de impulso, timing y microestructura en continuidad. |
| signal/Neurons/03_Pullback.ts | Uso de impulso, timing y microestructura en pullback. |
| signal/Neurons/04_Rebote.ts | Lectura del Trigger y contexto direccional informativo. |
| signal/Neurons/05_Ruptura.ts | Uso de Trigger en ruptura de muro. |
| signal/Neurons/NGeo05RuptureNeuron.ts | Concordancia Trigger/MicroDirección en evaluación del primer muro. |
| signal/ScalpingEngineRISK.ts | Uso de Trigger y microestructura en el desglose de confianza y calidad de ejecución. |
| context/EURUSD_CAE_C2_C3.ts | WINDOW_CONFIG de los motores micro. |
| READ ME: WORK RULES | Regla de versiones y 02-REPARACIONES. |

### Identificadores de referencia de los archivos principales

- MicroMomentumTriggerEngineV1.ts: 1ea991a14509e1373d74dc681a875978b267b982.
- ImpulseForceCluster.ts: referencia revisada en el árbol main.
- EntryPrecisionCluster.ts: fb0f82cb5d436f3b5087aff059c9479491a9fd11.
- MicrostructureCluster.ts: 607b7666992a80f12f6994c48b55ded6ede18ebe.
- TriggerOrchestrator.ts: cd4417dbaee58660de61ff2d6013591e0732b683.
- MicroCandleDirectionEngine.ts: ed0e8a6197af7bd1d33c988170e6c866962dba96.
- MicroDirectionCluster.ts: 0ece6917d0d54729c30f5a520f357749b514ff32.
- DirectionOrchestrator.ts: 376141763cd75731485de63b0e99f18c6a9e2352.
- EURUSD_ClusterRouter.ts: c4b3eb67041b912f0c23201ebd0bce0fcbf7ddff.
- EURUSD_OrquestadorRouter.ts: 200752b09499ed81264c1e29e12dad86430892ca.
- SistemaNerviosoCapa6.ts: e4dbaca6fb582b3c68f85380bc1978e11e6062cc.
- NGeo05RuptureNeuron.ts: b9ad95452010ca7160c393ba696f8554d40322c2.

---

## 13. Conclusión funcional

El Trigger actual no es simplemente el microgatillo de tres velas. Ese motor produce una primera confirmación física; ImpulseForceCluster la integra con iniciativa, inercia, eficiencia, volatilidad, continuidad y agotamiento. EntryPrecision evalúa la calidad y el timing del setup. Microstructure informa de fricción y riesgos de ejecución. TriggerOrchestrator transporta las tres salidas hacia C6.

MicroDirección mide otra cosa: orientación micro, eficiencia y persistencia. Su conexión general con TriggerOrchestrator aún no existe en el contrato visible. Sin embargo, ya hay una conexión localizada y verificable en N-GEO-05, donde la concordancia entre MicroDirección y el microgatillo ayuda a resolver una orientación de impulso neutral y a evaluar una posible ruptura.

La evolución pendiente consiste en extender esa cooperación de forma controlada y trazable, sin mezclar los significados matemáticos, sin duplicar cálculos y sin quitar a C6 su responsabilidad decisora.
