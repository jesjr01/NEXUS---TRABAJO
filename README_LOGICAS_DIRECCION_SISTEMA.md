# README — LÓGICAS Y COORDINACIÓN DE DIRECCIÓN EN NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Especialidad:** SCALPING / INTRADAY  
**Ciclo operacional:** M5, vela cerrada, pipeline síncrono  
**Fecha de revisión del código:** 22-12-2026  
**Propósito:** documentar cómo trabajan Dirección M15, Dirección M5 y MicroDirección M5, cómo cambian, cuánto contexto utilizan, qué evidencia producen y cómo se coordinan sin confundirse con TREND ni con Trigger.

---

## 0. Mapa de los README principales

Los documentos de la carpeta raíz tienen responsabilidades separadas:

| Documento | Qué contiene | Cuándo consultarlo |
|---|---|---|
| [README.md](./README.md) | Documento maestro: identidad de NEXUS, arquitectura C0→C8, flujo, capas y jerarquía temporal. | Para comprender el sistema completo. |
| [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md) | Definición conceptual de los cuatro pilares: TREND, DIRECCIÓN, ESTRUCTURA Y MUROS, TRIGGER/MICRODIRECCIÓN. | Para saber qué es cada pilar y qué funciones no debe asumir. |
| [README_LOGICAS_TREND_SISTEMA.md](./README_LOGICAS_TREND_SISTEMA.md) | Lógica real de TREND H1, M15 y M5; ventanas, pivotes, estructura, reactividad y coordinación. | Para auditar los tres niveles de tendencia. |
| [README_LOGICAS_DIRECCION_SISTEMA.md](./README_LOGICAS_DIRECCION_SISTEMA.md) | Lógica real de Dirección M15, Dirección M5 y MicroDirección M5; fórmulas, períodos, umbrales, cambios, reactividad y coordinación con Trigger. | Para auditar la especialidad direccional. |
| [README_LOGICAS_STRUCTURE_SISTEMA.md](./README_LOGICAS_STRUCTURE_SISTEMA.md) | Lógica real de Structure H1, M15 y M5: formación de muros S/R, fuerza geométrica, contactos, rechazos, rupturas, distancias, espacio estructural y entrega a C5. | Para auditar soportes, resistencias y contexto estructural. |
| [README_LOGICAS_TRIGGER_SISTEMA.md](./README_LOGICAS_TRIGGER_SISTEMA.md) | Lógica de Trigger: impulso M5, precisión de entrada, microestructura, metadata y relación con Dirección/MicroDirección. | Para auditar el gatillo operacional y su coordinación direccional. |
| [README_LOGICA_DE_MERCADO.md](./README_LOGICA_DE_MERCADO.md) | Régimen de mercado H1, lateralidad sostenida, lectura táctica M15 y reactividad M5. | Para interpretar la coordinación multitemporal según el tipo de mercado. |
| [READ ME: WORK RULES](./READ%20ME:%20WORK%20RULES) | Reglas de trabajo con GitHub, 02-REPARACIONES, versiones, pruebas y diagnósticos. | Antes de revisar o modificar código. |

Carpetas de referencia:

- [01_PRUEBAS](./01_PRUEBAS/): registros y evidencia de funcionamiento.
- [02-REPARACIONES](./02-REPARACIONES/): código reparado y pendiente de implementación.

**Regla de versiones:** si un archivo existe en 02-REPARACIONES, esa copia es la versión reparada pendiente. Mientras siga allí, los resultados en vivo corresponden al archivo de producción. REPARADO no significa ACTIVO.

---

## 1. Alcance: qué componentes forman Dirección en NEXUS

La especialidad DIRECCIÓN tiene tres salidas analíticas:

1. **Dirección M15 — TacticalDirectionCluster:** lectura direccional táctica.
2. **Dirección M5 — DirectionalCluster:** lectura direccional operacional.
3. **MicroDirección M5 — MicroDirectionCluster:** orientación microoperacional que acompaña al contexto de Trigger.

No existe un cluster de Dirección H1 dentro de los contratos C4/C5 de esta especialidad. H1 aporta contexto estructural mediante los pilares y orquestadores correspondientes; no debe inventarse una salida Direction H1.

Los archivos de Dirección y MicroDirección revisados no aparecen en `02-REPARACIONES`. Por la regla del repositorio, los archivos indicados en este documento son las versiones activas registradas en producción.

Este README describe el código real y sus criterios. No introduce cambios matemáticos ni nuevos umbrales.

## 2. Separación conceptual obligatoria

**DIRECCIÓN normal no es TREND y MicroDirección no es Trigger.**

- TREND analiza la organización de la trayectoria mediante swings, HH/HL/LH/LL, niveles protegidos, impulsos, retrocesos y fase.
- DIRECCIÓN normal analiza dominancia +DI/−DI, fuerza ADX, persistencia ER y agotamiento direccional.
- MicroDirección analiza una orientación de muy corto horizonte mediante ROC, eficiencia firmada y persistencia micro.
- Trigger analiza la activación del impulso operacional; su microgatillo tiene un productor y una ventana propios.

Las tres salidas direccionales no deciden BUY, SELL ni NO OPERAR. Los clusters validan y organizan metadata real del motor. C5 coordina la información; la decisión final permanece en C6.

Referencia conceptual: [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md).

---

## 3. Dirección normal M15 y M5 — productor matemático único

### 3.1 Motor

Las dos temporalidades utilizan el mismo productor:

- Archivo: `models/basic/DirectionalMovementEngineV1.ts`
- ID: `math_basic_directional_movement_v1`
- Versión: `1.0.0`
- Capa: C2, motor matemático puro.

El motor no conoce mercado, símbolo, temporalidad, estrategia, régimen, estructura, volumen ni otros motores. Recibe las velas entregadas por la ruta correspondiente y calcula únicamente movimiento direccional.

M15 y M5 no utilizan fórmulas diferentes. Utilizan el mismo motor, los mismos períodos y los mismos umbrales. La diferencia temporal aparece porque las 40 observaciones corresponden a velas de duración distinta.

### 3.2 Ventanas reales de Dirección

La tabla `WINDOW_CONFIG` establece:

| Componente | M15 | M5 | H1 |
|---|---:|---:|---:|
| `math_basic_directional_movement_v1` | 40 velas | 40 velas | 0 |
| Tiempo representado por 40 velas | 10 horas | 3 h 20 min | No hay contexto Direction H1 |
| Frecuencia de nueva vela cerrada | 15 minutos | 5 minutos | No aplica a un cluster Direction |

**Importante sobre H1:** la tabla contiene `H1: 0`, pero el helper `prepareCandlesForModel` interpreta un valor 0 como entrega del array completo, no como una ventana H1 de cero velas. Sin embargo, los contratos C4/C5 de Dirección solo establecen M15 y M5. Ese valor no crea una Dirección H1 ni debe mostrarse como una tercera salida del pilar.

La cantidad mínima exigida por el motor con sus parámetros actuales es 31 velas. Las ventanas M15 y M5 suministran 40, por lo que satisfacen el mínimo y conservan nueve observaciones adicionales.

La ventana es móvil: cada ejecución procesa la serie recibida y produce el resultado del último cierre. No espera a completar otras 40 velas después de cada cambio.

### 3.3 Períodos y parámetros actuales

Los defaults del motor son:

| Parámetro | Valor | Función |
|---|---:|---|
| `dmi_period` | 14 | Suavizado Wilder de +DM, −DM y True Range. |
| `adx_period` | 14 | Suavizado de DX para obtener ADX. |
| `er_period` | 20 | Intervalos de cierre para Efficiency Ratio. |
| `neutral_score_threshold` | 0.10 | Banda neutral de dominancia direccional. |
| `adx_weak_max` | 20 | Límite superior de fuerza WEAK. |
| `adx_normal_max` | 25 | Límite superior de fuerza NORMAL. |
| `er_low_max` | 0.30 | Límite superior de persistencia LOW. |
| `er_normal_max` | 0.60 | Límite superior de persistencia NORMAL. |
| `exhaustion_lookback_bars` | 3 | Intervalos usados para comparar deterioro. |
| `exhaustion_min_relative_drop` | 0.10 | Deterioro relativo mínimo: 10 %. |

El código declara estos defaults como **provisionales y no calibrados para EURUSD**. La existencia de una clasificación no equivale a una validación estadística fuera de muestra.

### 3.4 Cálculo DMI: dominancia compradora y vendedora

Para cada par de velas consecutivas:

- `upMove = high_actual - high_anterior`.
- `downMove = low_anterior - low_actual`.
- `+DM` conserva `upMove` solo cuando es positivo y mayor que `downMove`; en caso contrario es cero.
- `-DM` conserva `downMove` solo cuando es positivo y mayor que `upMove`; en caso contrario es cero.

Los dos movimientos direccionales son excluyentes por intervalo.

True Range toma el máximo entre:

- Rango actual `high - low`.
- Distancia del máximo actual al cierre anterior.
- Distancia del mínimo actual al cierre anterior.

+DM, −DM y True Range reciben suavizado Wilder con período 14. Después:

`+DI = 100 × suavizado(+DM) / suavizado(TR)`

`−DI = 100 × suavizado(−DM) / suavizado(TR)`

La dominancia compradora o vendedora se determina por la diferencia entre +DI y −DI, no por la etiqueta TREND.

### 3.5 ADX: fuerza direccional, no lado

El motor calcula:

`DX = 100 × |+DI − −DI| / (+DI + −DI)`

El primer ADX se inicializa con la media aritmética de los primeros 14 DX válidos. A partir de ahí aplica el suavizado Wilder:

`ADX_actual = (ADX_anterior × 13 + DX_actual) / 14`

ADX mide la fuerza del movimiento direccional; no identifica si el movimiento es BULL o BEAR. El lado procede de la dominancia relativa entre +DI y −DI.

Clasificación vigente:

| ADX | Clase |
|---:|---|
| Menor que 20 | WEAK |
| Desde 20 y menor que 25 | NORMAL |
| 25 o superior | STRONG |

La clase ADX es una dimensión independiente. No funciona como voto para cambiar BULL/BEAR/NEUTRAL.

### 3.6 ER: persistencia del desplazamiento

El motor calcula Kaufman Efficiency Ratio sobre 20 intervalos:

`ER = |cierre_actual − cierre_20_intervalos_atrás| / suma_de_cambios_absolutos`

Si la trayectoria de cierres es completamente plana, ER se define como cero.

Clasificación:

| ER | Clase |
|---:|---|
| Menor que 0.30 | LOW |
| Desde 0.30 y menor que 0.60 | NORMAL |
| 0.60 o superior | HIGH |

ER mide qué tan eficiente fue el recorrido neto respecto al camino recorrido. No mide la tendencia estructural.

### 3.7 directional_score y clasificación BULL/BEAR/NEUTRAL

La puntuación firmada se calcula como:

`directional_score = (+DI − −DI) / (+DI + −DI)`

El resultado está limitado a [-1, +1].

| Resultado | Dirección |
|---|---|
| Mayor que +0.10 | BULL |
| Entre −0.10 y +0.10, incluidos los límites | NEUTRAL |
| Menor que −0.10 | BEAR |

La dirección se determina por esta puntuación. La fuerza ADX no cambia el lado ni actúa como voto.

### 3.8 is_direction_clear: claridad no es otra dirección

El motor considera que la dirección está clara cuando se cumplen ambas condiciones:

- La clasificación no es NEUTRAL.
- La persistencia ER no es LOW.

Por tanto, puede existir:

- `direction = BULL` con `is_direction_clear = false`.
- `direction = BEAR` con `is_direction_clear = false`.

Esto significa que existe dominancia DI del lado correspondiente, pero la eficiencia del recorrido todavía no alcanza la clase NORMAL/HIGH.

ADX no forma parte de esta condición de claridad. Se conserva como dimensión independiente de fuerza.

### 3.9 Agotamiento direccional

El agotamiento de Dirección no es el agotamiento estructural de TREND. El motor analiza si el mismo lado dominante está perdiendo fuerza.

Compara el último punto con el punto de referencia de tres intervalos anteriores:

- Caída relativa de ADX.
- Variación del spread absoluto entre +DI y −DI.
- Caída relativa de ER.
- Número de pasos descendentes de ADX en esos tres intervalos.
- Conservación del mismo lado dominante durante la comparación.

Se necesitan al menos dos descensos de ADX de los tres intervalos y una caída relativa de ADX de al menos 10 % para considerar que existe descenso sostenido.

Estados:

- **NORMAL:** no se cumplen las condiciones de deterioro requeridas.
- **INICIO_AGOTAMIENTO:** se mantiene el mismo lado, hay descenso sostenido de ADX y cae al menos una de estas dos dimensiones: spread DI o ER.
- **AGOTAMIENTO:** se mantiene el mismo lado, hay descenso sostenido de ADX y caen tanto el spread DI como ER.

Un cruce de dominancia DI no se interpreta como agotamiento del nuevo lado. El agotamiento describe deterioro del mismo lado que venía dominando.

### 3.10 Cantidad mínima y disponibilidad de salida

Con los defaults actuales, el motor exige:

`max(14 + 14 + 3, 20 + 3 + 1) = 31 velas`

La ventana configurada de 40 velas M15/M5 cumple ese requisito.

Si la entrada contiene menos de 31 velas, la predicción devuelve null. También devuelve null si faltan valores OHLC válidos, hay parámetros inválidos o no se pueden calcular los puntos requeridos.

El motor no rellena resultados con valores ficticios.

---

## 4. Dirección M15 — TacticalDirectionCluster

### 4.1 Función

M15 proporciona la lectura direccional táctica. Su horizonte es más amplio que M5 y la nueva observación válida aparece cuando se completa una nueva vela M15.

Trabaja sobre 40 velas M15, aproximadamente 10 horas de observaciones.

No se debe esperar que cambie en cada ciclo M5: entre dos cierres M15, la última vela táctica cerrada puede seguir siendo la misma.

### 4.2 Qué recibe

Su único productor autorizado es `math_basic_directional_movement_v1`.

El contrato del cluster consume la metadata del motor y valida:

- Dirección y score firmado.
- Coherencia entre score, clasificación y campo de dirección legado.
- +DI y −DI.
- ADX y su clase.
- ER y clase de persistencia.
- Estado de agotamiento.
- Cantidad de velas y ventana.
- Versión del motor y advertencias.

### 4.3 Qué hace y qué no hace

TacticalDirectionCluster:

- No calcula DMI, ADX ni ER.
- No lee velas.
- No reconstruye TREND.
- No consulta estructura ni muros.
- No compara M15 con M5 para emitir un consenso.
- No vota ni estima probabilidad.
- No decide BUY/SELL.

Valida la metadata del productor y la organiza en su contrato M15. Es una función pura, sin memoria entre ciclos.

### 4.4 Salida

El contrato M15 expone:

- `direction`.
- `directional_score`.
- `is_direction_clear`.
- `directional_movement.plus_di / minus_di`.
- `directional_strength.adx / classification`.
- `directional_persistence.efficiency_ratio / classification`.
- `directional_exhaustion.state`.
- Contexto, procedencia, ventana y calidad de datos.

La salida no incluye una duración histórica del estado ni memoria del estado anterior. La duración debe reconstruirse a partir de los cierres M15 registrados.

Código: [TacticalDirectionCluster.ts](./models/advanced/ENSAMBLE_MENOR/TacticalDirectionCluster.ts).

---

## 5. Dirección M5 — DirectionalCluster

### 5.1 Función

M5 proporciona la lectura direccional operacional. Su horizonte es más corto que M15 y se actualiza sobre la nueva vela M5 cerrada.

Trabaja sobre 40 velas M5, aproximadamente 3 horas y 20 minutos.

Comparte productor, parámetros, fórmulas y umbrales con M15. No es un motor distinto ni una fórmula más corta: utiliza las mismas 40 observaciones en una temporalidad cuyos cierres ocurren con mayor frecuencia y representan menos tiempo de mercado.

### 5.2 Qué recibe y qué valida

Su único productor autorizado es `math_basic_directional_movement_v1`.

Valida la misma metadata y coherencia que TacticalDirectionCluster:

- BULL/BEAR/NEUTRAL.
- Score firmado.
- Claridad.
- +DI y −DI.
- ADX y fuerza.
- ER y persistencia.
- Agotamiento.
- 40 velas analizadas.
- Versión, ventana y advertencias.

### 5.3 Qué hace y qué no hace

DirectionalCluster:

- No calcula indicadores.
- No lee velas.
- No reconstruye la tendencia geométrica.
- No utiliza memoria entre ciclos.
- No compara ni corrige la salida M15.
- No mezcla MicroDirección.
- No vota ni decide BUY/SELL/NO OPERAR.

Valida y expone la metadata del motor para el contexto M5.

### 5.4 Salida

Su contrato tiene el mismo conjunto de dimensiones direccionales que M15, con identificación `direction_cluster_m5` y timeframe M5.

Código: [DirectionalCluster.ts](./models/advanced/ENSAMBLE_OPERACION/DirectionalCluster.ts).

---

## 6. Reactividad y cambio de Dirección normal

### 6.1 Diferencia temporal real entre M15 y M5

Ambos utilizan 40 velas. Sin embargo:

| Dimensión | M15 | M5 |
|---|---:|---:|
| Ventana | 40 velas | 40 velas |
| Tiempo de ventana | 10 horas | 3 h 20 min |
| Período DMI 14 | 3 h 30 min de barras | 70 min de barras |
| Período ER 20 | 5 horas de barras | 1 h 40 min de barras |
| Comparación de agotamiento, 3 intervalos | 45 minutos | 15 minutos |
| Nuevo cierre | Cada 15 min | Cada 5 min |

Los tiempos de la tabla expresan la duración nominal de esos conteos de barras. No equivalen a un retardo garantizado del indicador.

### 6.2 Cuándo cambia la etiqueta

La dirección se vuelve a calcular al recibir la ventana móvil actualizada. BULL/BEAR/NEUTRAL depende de si el score firmado cruza los límites ±0.10.

No hay en el motor ni en los clusters una memoria temporal que exija dos, tres o más ciclos consecutivos para aceptar un cambio de etiqueta.

Por tanto:

- Un cruce del umbral puede producir un cambio en la siguiente evaluación.
- Si el score vuelve a la banda neutral, la salida puede volver a NEUTRAL.
- Si cambia el dominio de DI al lado opuesto y supera el umbral, puede aparecer el lado contrario.
- La claridad y agotamiento se actualizan de forma independiente.

No debe atribuirse al código una histéresis que no existe.

### 6.3 Suavizado matemático frente a memoria entre ciclos

DMI y ADX tienen suavizado Wilder; ER usa 20 intervalos. Estos mecanismos suavizan la lectura a partir de la ventana actual.

Eso no es memoria persistente del cluster.

Cada llamada procesa la serie que recibe. No conserva el valor anterior de Dirección para exigir continuidad ni para bloquear un cambio.

### 6.4 Qué implica para evaluar demora

La demora de Dirección debe medirse por separado de la demora de TREND:

- Dirección cambia según la evolución de +DI/−DI y el score.
- La clase de fuerza cambia según ADX.
- Persistencia cambia según ER.
- Agotamiento requiere deterioro relativo del mismo lado en tres intervalos.
- M15 solo incorpora una nueva observación al completarse una nueva vela M15.
- M5 recibe una nueva observación en cada cierre M5.

Un M15 que permanece BEAR mientras M5 pasa a NEUTRAL o BULL no es automáticamente un fallo. Puede representar escalas temporales distintas. La evaluación debe comparar el timestamp, score, +DI/−DI, ADX, ER y duración del estado en cada contexto.

---

## 7. MicroDirección M5 — MicroDirectionCluster

### 7.1 Función

MicroDirección aporta una orientación de muy corto horizonte para acompañar el contexto operacional de Trigger.

No reemplaza Dirección normal M5. No es una nueva tendencia estructural. No calcula el gatillo de entrada y no decide si se opera.

Su función es reconocer si el movimiento micro reciente mantiene una orientación suficientemente consistente, está formándose o permanece neutral.

### 7.2 Productor y ventana

- Archivo: `models/basic/MicroCandleDirectionEngine.ts`.
- ID: `math_micro_candle_direction_v1`.
- Versión actual del archivo: `1.1.0`.
- Temporalidad: M5.
- Ventana configurada: 4 velas M5.
- Intervalos entre cierres: 3.

Cuatro velas representan cuatro observaciones M5, con tres intervalos entre el primer cierre y el último. El motor recibe las velas cerradas y enriquecidas por C1.

La ventana se configura mediante `WINDOW_CONFIG` y el parámetro `window_size`. La metadata registra:

- Tamaño configurado.
- Velas procesadas.
- Número de intervalos.
- Procedencia de la ventana.

### 7.3 Fórmula de MicroDirección

El motor calcula cinco componentes.

**1. Desplazamiento neto**

`netChange = último cierre − primer cierre`

**2. ROC porcentual**

`micro_roc = (netChange / primer cierre) × 100`

Es un cambio porcentual firmado, no una probabilidad.

**3. Desplazamiento normalizado por ATR**

`micro_roc_atr_score = clamp(netChange / ATR_actual, −1, +1)`

**4. Efficiency Ratio firmado**

`micro_efficiency_ratio = netChange / suma de cambios absolutos`

El resultado va de −1 a +1. Si el recorrido de cierres es plano, se define como cero.

**5. Persistencia y consistencia**

- `micro_persistence`: signo de la dirección dominante multiplicado por la racha consecutiva más larga alineada, normalizada por los tres intervalos.
- `micro_directional_consistency`: fracción de intervalos alineados con la dirección neta.
- `micro_directional_run`: número de intervalos consecutivos más recientes que siguen alineados con la dirección neta.

La persistencia (racha más larga) y el run reciente no son el mismo campo.

### 7.4 Score microdireccional

El score combina:

`score = 0.40 × ROC_ATR + 0.40 × ER_firmado + 0.20 × persistencia`

Se limita a [-1, +1].

Este score no es probabilidad. Su magnitud se utiliza también para calcular `micro_directional_strength_score = abs(score)`.

### 7.5 Estados CLEAR, FORMING y NEUTRAL

Los defaults actuales son:

| Parámetro | Valor |
|---|---:|
| `clear_score_threshold` | 0.30 |
| `forming_score_threshold` | 0.18 |
| `clear_roc_atr_threshold` | 0.15 |
| `clear_efficiency_threshold` | 0.25 |
| `min_directional_consistency` | 2/3 |

**CLEAR** exige simultáneamente:

- Magnitud del score de al menos 0.30.
- Magnitud de ROC/ATR de al menos 0.15.
- Magnitud de ER firmado de al menos 0.25.
- Consistencia direccional de al menos 2/3.
- Mismo signo para score, ROC/ATR y ER.

**FORMING** exige:

- Magnitud del score de al menos 0.18.
- Consistencia de al menos 2/3.
- Coincidencia de signo entre score, ROC/ATR y ER.

Si no se cumple ninguno, el estado es NEUTRAL.

### 7.6 La etiqueta micro no se emite igual que el estado

El motor asigna:

- `micro_direction = BULL` solo cuando el estado es CLEAR y el score es positivo.
- `micro_direction = BEAR` solo cuando el estado es CLEAR y el score es negativo.
- `micro_direction = NEUTRAL` para FORMING y NEUTRAL.

Por eso es válido encontrar:

- `micro_directional_state = FORMING`.
- `micro_direction = NEUTRAL`.
- `micro_directional_score` positivo o negativo.

Eso no es contradicción. Significa que existe una orientación en formación, pero todavía no cumple todos los requisitos de CLEAR.

### 7.7 Fuerza microdireccional

La fuerza es la magnitud absoluta del score:

| Fuerza | Clase |
|---:|---|
| Menor que 0.25 | WEAK |
| Desde 0.25 y menor que 0.60 | NORMAL |
| 0.60 o superior | STRONG |

Esta fuerza es distinta de la fuerza del Trigger (`micro_force_score`) y de la fuerza del impulso (`entry_force_score`).

### 7.8 Reactividad y memoria

MicroDirección utiliza cuatro velas M5, por lo que puede actualizar su observación con cada nuevo cierre M5. No tiene memoria persistente entre llamadas.

No requiere una espera de 14 o 20 velas como Dirección normal. La persistencia se calcula dentro de las cuatro observaciones micro.

Esto la hace mucho más rápida, pero también más sensible a cambios recientes. Por diseño, no debe reemplazar Dirección normal ni ser tratada como una tendencia establecida.

### 7.9 Calibración

El motor declara sus thresholds como provisionales y no calibrados específicamente para EURUSD. La salida incluye advertencias de calibración.

No debe interpretarse CLEAR como probabilidad de acierto ni como garantía de que el movimiento continuará.

### 7.10 Contrato del cluster y discrepancia documental del encabezado

`MicroDirectionCluster` consume únicamente la metadata de `MicroCandleDirectionEngine`. Comprueba:

- Dirección y estado.
- Score y fuerza.
- ROC/ATR, ER, persistencia, consistencia y run.
- Procedencia y tamaño exacto de ventana.
- Versión, calibración, calidad y advertencias.
- Coherencia entre estado, dirección y valores.

El motor actual está en versión **1.1.0** y sí emite `micro_directional_strength_score` y `micro_directional_strength_class`, que exige el contrato del cluster.

El encabezado de comentarios de `MicroDirectionCluster.ts` todavía afirma que el motor está en versión 1.0.0 y que no emite esos campos. Ese comentario está desactualizado frente al archivo productor que existe actualmente. **La discrepancia identificada es documental; el código del motor 1.1.0 sí contiene los campos exigidos.**

Código:
- [MicroCandleDirectionEngine.ts](./models/basic/MicroCandleDirectionEngine.ts)
- [MicroDirectionCluster.ts](./models/advanced/ENSAMBLE_OPERACION/MicroDirectionCluster.ts)

---

## 8. MicroDirección no es el microgatillo de Trigger

Esta distinción es necesaria para evitar que la interfaz o una auditoría mezclen dos motores distintos.

### 8.1 MicroDirección

- Productor: `math_micro_candle_direction_v1`.
- Ventana: 4 velas M5.
- Salida: BULL/BEAR/NEUTRAL y CLEAR/FORMING/NEUTRAL.
- Mide orientación micro, ROC, ER firmado, persistencia y consistencia.
- Cluster: `MicroDirectionCluster`.
- Orquestador de salida: `DirectionOrchestrator.micro`.

### 8.2 Microgatillo interno de ImpulseForce

- Productor: `math_micro_momentum_trigger_v1`.
- Motor: `MicroMomentumTriggerEngineV1`.
- Ventana: 3 velas M5.
- Salida: micro_direction, micro_force_score, micro_impulse_pips y `is_trigger_confirmed`.
- Consumidor: `ImpulseForceCluster`.
- Orquestador de salida: `TriggerOrchestrator.impulse.trigger_data`.

El microgatillo de tres velas forma parte de la evaluación de ImpulseForce. MicroDirección de cuatro velas es una observación direccional independiente.

No deben compartir nombre de campo como si la matemática fuera idéntica, ni asumir que siempre deben mostrar el mismo lado. Una diferencia puede ser una lectura válida de horizontes distintos.

### 8.3 Cómo se presentan juntos

La visualización debe mostrar en paralelo:

- `direction_state.micro`: orientación micro calculada por MicroDirectionCluster.
- `trigger_state.impulse.trigger_data`: lectura del microgatillo utilizado internamente por ImpulseForce.
- `trigger_state.impulse`: fuerza, estado y capacidad de continuación del impulso.

La proximidad visual no debe convertirlos en un solo cálculo ni en una relación de votos.

---

## 9. Coordinación C4 → C5

### 9.1 Clusters C4

El router C4 configura:

- M15: `TacticalDirectionCluster` desde `math_basic_directional_movement_v1`.
- M5: `DirectionalCluster` desde `math_basic_directional_movement_v1`.
- M5 micro: `MicroDirectionCluster` desde `math_micro_candle_direction_v1`.

Cada cluster recibe la metadata calculada para su contexto temporal y produce su contrato. No recalcula los motores.

### 9.2 DirectionOrchestrator

El contrato esperado organiza tres secciones:

| Salida | Origen |
|---|---|
| `tactical` | Dirección M15 |
| `operational` | Dirección M5 |
| `micro` | MicroDirección M5 |

DirectionOrchestrator copia las claves analíticas con los mismos nombres y valores. No calcula, no filtra por calidad direccional, no transforma escalas, no crea consenso y no decide qué temporalidad tiene razón.

El objeto interno conserva la salida completa del ciclo actual, pero se reemplaza en la siguiente llamada. No construye por sí mismo un historial de duración de estados.

### 9.3 MicroDirección es opcional en la llamada de coordinación observada

En `EURUSD_OrquestadorRouter.ts`, los clusters requeridos para extraer DirectionOrchestrator son `tactical_direction` y `directional`. La entrada micro se pasa aparte desde `clusterResults.micro_direction ?? null`.

Por eso la estructura de coordinación permite que M15 y M5 normal estén disponibles aunque MicroDirección sea null. La ausencia micro debe mostrarse como ausencia de metadata, no sustituirse por NEUTRAL.

### 9.4 TriggerOrchestrator es un flujo paralelo

TriggerOrchestrator recibe:

- `impulse_force`.
- `entry_precision`.
- `microstructure`.

No recibe directamente `micro_direction` de MicroDirectionCluster. Su bloque de impulso ya contiene el microgatillo de tres velas proveniente de MicroMomentumTriggerEngineV1.

En consecuencia, Dirección normal, MicroDirección y Trigger se exponen como especialidades separadas dentro del contexto C5.

### 9.5 Descoordinación frente a diferencia normal

Puede ser normal:

- M15 BEAR mientras M5 pasa a NEUTRAL.
- M15 BEAR mientras M5 pasa a BULL por un cambio más reciente de dominancia.
- Dirección M5 BULL mientras TREND M5 continúa BAJISTA por estructura previa.
- MicroDirección CLEAR BULL mientras Dirección normal M5 sigue NEUTRAL o BEAR.
- MicroDirección FORMING con etiqueta micro NEUTRAL.
- MicroDirección y microgatillo de ImpulseForce con etiquetas diferentes.

Debe investigarse:

- Salida no respaldada por el score y sus umbrales.
- `direction` que no coincide con el signo y umbral de `directional_score`.
- Cluster que devuelve null por falta de metadata válida.
- Ventana o temporalidad distinta de la establecida.
- Estado de agotamiento que no satisface las comparaciones que define el motor.
- Un valor null representado en pantalla como NEUTRAL.
- Metadata de un snapshot mezclada con otro.
- Diferencias que parecen persistir por datos de vela repetidos o timestamps no actualizados.

---

## 10. Punto estructural de integración C5 que debe verificarse

La revisión del árbol rastreado de GitHub muestra una discrepancia de rutas:

- `models/combined/EURUSD_OrquestadorRouter.ts` importa `./scalping/DirectionOrchestrator` y `./scalping/TriggerOrchestrator`.
- En el árbol actual, los archivos rastreados aparecen como `models/combined/DirectionOrchestrator.ts` y `models/combined/TriggerOrchestrator.ts`; no aparecen en la subcarpeta `models/combined/scalping/`.
- Además, `models/combined/DirectionOrchestrator.ts` importa tipos desde rutas `../../../advanced/EURUSD/ENSAMBLE_...`, mientras que los clusters rastreados aparecen en `models/advanced/ENSAMBLE_MENOR` y `models/advanced/ENSAMBLE_OPERACION`.

Esto es una **inconsistencia estructural verificable entre rutas de importación y ubicaciones rastreadas**. No permite afirmar solo con estos archivos que el módulo exacto mostrado está conectado y ejecutándose en producción. Tampoco demuestra por sí sola qué otra ruta de ejecución puede existir fuera de estos archivos.

La lógica declarada por las clases está documentada arriba; la resolución real de imports y el punto de entrada activo deben verificarse en la ruta de compilación/ejecución antes de dar por cerrada la integración C5. No se modificó ningún archivo de código como parte de este informe.

---

## 11. Qué debe registrar Caja Negra para medir reactividad y cambios

No basta registrar BULL, BEAR o NEUTRAL. Para saber por qué cambió Dirección, cuánto tardó y si las temporalidades están coordinadas, hay que conservar evidencia por cierre.

### 11.1 Dirección normal M15 y M5

Campos mínimos:

| Campo | Para qué sirve |
|---|---|
| timeframe, snapshotId, bar_timestamp, candle_closed | Identificar temporalidad y cierre analizado. |
| candles_analyzed, window | Verificar la ventana real. |
| +DI y −DI | Reconstruir dominancia. |
| directional_score | Saber cuánto falta para cruzar +0.10 o −0.10. |
| direction | Clasificación emitida. |
| is_direction_clear | Distinguir lado dominante de dirección clara. |
| ADX y strength classification | Observar fuerza independiente. |
| ER y persistence classification | Observar eficiencia y persistencia. |
| exhaustion state | Observar deterioro del mismo lado. |
| diagnostics | Comparar ADX, spread DI y ER contra el punto de referencia de tres intervalos. |
| source.motor_version y source.window | Identificar versión y ventana. |
| data_quality.warnings | Detectar defaults provisionales u otros avisos. |

El motor conserva los diagnósticos completos en su metadata cruda. Los contratos públicos de los clusters M15/M5 no exponen el objeto completo `diagnostics`; por eso Caja Negra debe conservar también la predicción original del motor o una traza equivalente.

### 11.2 MicroDirección M5

Campos mínimos:

- snapshotId, timestamp y cierre M5.
- Velas configuradas y procesadas, intervalos y procedencia.
- `micro_direction` y `micro_directional_state`.
- `micro_directional_score` y strength score/class.
- ROC porcentual, ROC/ATR y ER firmado.
- Persistencia, consistencia y run reciente.
- Versión del motor, estado degradado, calibración y advertencias.

### 11.3 Duración y rapidez del cambio

Ni los clusters normales ni MicroDirectionCluster mantienen una memoria histórica de duración entre ciclos.

La Caja Negra debe reconstruir a partir de los cierres registrados:

- Hora del primer cierre que mostró el estado.
- Hora del último cierre que lo mantuvo.
- Número de velas consecutivas en ese estado.
- Tiempo real transcurrido.
- Score y componentes en cada transición.
- Valor anterior y nuevo.
- Cruce exacto del umbral que explica el cambio, cuando aplique.

Para M15, contar observaciones M15, no ciclos M5 repetidos sobre el mismo cierre táctico.

### 11.4 Vista visual recomendada

Mostrar tres líneas de contexto independientes:

1. **Dirección M15:** lado, score, ADX/clase, ER/clase, agotamiento y timestamp.
2. **Dirección M5:** los mismos campos y su propio timestamp.
3. **MicroDirección M5:** dirección, estado, score, ROC/ATR, ER, consistencia y run.

En un panel paralelo de Trigger, mostrar el microgatillo de tres velas y los datos de ImpulseForce. No mezclarlo con MicroDirección de cuatro velas.

La visualización debe diferenciar:
- NEUTRAL calculado.
- FORMING con `micro_direction = NEUTRAL`.
- null por ausencia o rechazo de metadata.
- dato repetido porque no se ha cerrado una nueva vela de esa temporalidad.

---

## 12. Evidencia y límites de esta revisión

Se realizó una revisión estática de los archivos de motor, clusters, ventanas y orquestación existentes en GitHub, además de comprobar la carpeta 02-REPARACIONES.

No se encontraron archivos de reparación de Dirección normal o MicroDirección en 02-REPARACIONES. Tampoco se encontraron archivos de pruebas dedicados con sufijo `.test.ts` o `.spec.ts` para estos tres motores/clusters dentro del árbol rastreado consultado.

El registro [trend_dir_2026-12-22.md](./01_PRUEBAS/trend_dir_2026-12-22.md) contiene recuentos de estados de Dirección M15 y M5 para una muestra del día. Es evidencia descriptiva de ese intervalo; no demuestra por sí sola calibración, tasa de acierto ni tiempo óptimo de reacción.

No se ejecutaron pruebas automatizadas ni se inspeccionaron datos nuevos de Caja Negra en esta revisión. Por tanto, el documento describe fórmulas y contratos encontrados, no certifica estadísticamente su desempeño.

---

## 13. Resumen operativo definitivo

| Especialidad | Ventana | Horizonte observado | Naturaleza de respuesta |
|---|---:|---|---|
| Dirección M15 | 40 velas M15 | 10 horas | Táctica; nueva observación en cada cierre M15. |
| Dirección M5 | 40 velas M5 | 3 h 20 min | Operacional; nueva observación en cada cierre M5. |
| MicroDirección M5 | 4 velas M5 | 4 observaciones / 3 intervalos | Micro; reacciona al movimiento muy reciente. |
| Microgatillo de Trigger | 3 velas M5 | 3 observaciones / 2 intervalos | Activación del impulso; distinto de MicroDirección. |

**Principio final**

Dirección M15 describe la dominancia, fuerza, persistencia y agotamiento del movimiento táctico. Dirección M5 describe esas mismas dimensiones en un horizonte operacional más corto. MicroDirección M5 observa la orientación del recorrido micro y acompaña al contexto de Trigger. El microgatillo de Trigger es otro cálculo, con su propio motor y ventana.

Ninguno debe usurpar TREND, estructura y muros ni la decisión de C6. Las diferencias entre sus etiquetas deben conservarse y explicarse con metadata, timestamps y evidencia matemática. La coordinación se demuestra registrando cada salida en su temporalidad, no obligando a que todas coincidan.

---

## 14. Archivos de referencia

- [WINDOW_CONFIG y preparación de entradas](./context/EURUSD_CAE_C2_C3.ts)
- [DirectionalMovementEngineV1 — productor M15/M5](./models/basic/DirectionalMovementEngineV1.ts)
- [TacticalDirectionCluster — M15](./models/advanced/ENSAMBLE_MENOR/TacticalDirectionCluster.ts)
- [DirectionalCluster — M5](./models/advanced/ENSAMBLE_OPERACION/DirectionalCluster.ts)
- [MicroCandleDirectionEngine — M5 micro](./models/basic/MicroCandleDirectionEngine.ts)
- [MicroDirectionCluster — M5 micro](./models/advanced/ENSAMBLE_OPERACION/MicroDirectionCluster.ts)
- [MicroMomentumTriggerEngineV1 — microgatillo de 3 velas](./models/basic/MicroMomentumTriggerEngineV1.ts)
- [ImpulseForceCluster — consumo del microgatillo](./models/advanced/ENSAMBLE_OPERACION/ImpulseForceCluster.ts)
- [EURUSD_ClusterRouter — contratos y distribución C4](./models/advanced/EURUSD_ClusterRouter.ts)
- [DirectionOrchestrator — salida organizada de Dirección](./models/combined/DirectionOrchestrator.ts)
- [TriggerOrchestrator — salida del gatillo](./models/combined/TriggerOrchestrator.ts)
- [EURUSD_OrquestadorRouter — coordinación C5](./models/combined/EURUSD_OrquestadorRouter.ts)
- [Registro de estados Trend/Dirección/S/R — 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md)

**Nota de versiones:** si aparece una reparación futura de cualquiera de estos archivos en 02-REPARACIONES, se debe documentar como pendiente y separar sus resultados de los producidos por esta versión activa.
