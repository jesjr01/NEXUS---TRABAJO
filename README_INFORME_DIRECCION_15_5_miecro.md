# INFORME DE ANÁLISIS — DIRECCIÓN M15
## Comportamiento observado, relación con TREND M15 y línea base para futuras comparaciones

**Proyecto:** NEXUS Trading System  
**Instrumento:** EURUSD  
**Temporalidad examinada:** M15  
**Corte de los datos:** 22 de diciembre de 2026  
**Tipo de documento:** Informe de análisis y línea base  
**Archivo:** README_INFORME_DIRECCION15.md

---

## 1. Objetivo del análisis

Este informe conserva el análisis de DIRECCIÓN M15 realizado sobre el código y la metadata disponible en 01_PRUEBAS. El propósito es dejar una referencia concreta para comparar futuras capturas y determinar si DIRECCIÓN mantiene consistencia o si existe una mejora matemática realmente justificada.

El análisis se concentra en cinco preguntas:

1. Qué mide DIRECCIÓN M15 y cómo está implementada.
2. Cómo responde al desplazamiento de las velas: si es rápida, lenta o representa un flujo acumulado.
3. Cómo acompaña a TREND M15 durante los movimientos direccionales.
4. En qué situaciones se adelanta, permanece NEUTRAL o diverge.
5. Qué limitaciones de datos impiden emitir todavía una conclusión definitiva sobre su calibración.

No se modificó código, parámetros, ventanas ni contratos. Este documento no es una orden de reparación.

## 2. Responsabilidades independientes: TREND y DIRECCIÓN

La definición funcional se contrastó con README_PILARES_SISTEMA.md.

### 2.1 TREND

TREND describe la trayectoria estructural del precio: swings, secuencias HH/HL/LH/LL, niveles protegidos, impulsos, retrocesos y fase de desarrollo.

Su pregunta es:

**¿Qué estructura está construyendo el precio y cómo está evolucionando?**

### 2.2 DIRECCIÓN

DIRECCIÓN describe el movimiento direccional que se está produciendo dentro de su ventana: qué lado domina, con qué fuerza, qué eficiencia o persistencia presenta y si ese movimiento muestra deterioro.

Su pregunta es:

**¿Hacia qué lado se está desplazando el precio y con qué características se desarrolla ese movimiento?**

DIRECCIÓN no debe reconstruir la geometría de TREND. TREND tampoco debe sustituir la medición matemática del flujo de DIRECCIÓN.

Por eso, las dos salidas no tienen que mostrar siempre el mismo lado. Una estructura puede continuar siendo alcista mientras aparece presión vendedora durante un retroceso. También puede aparecer flujo comprador antes de que TREND confirme una estructura alcista.

La comparación sirve para estudiar sincronización y divergencias, no para forzar consenso entre ambos pilares.

## 3. Implementación examinada

Se revisaron los siguientes archivos del repositorio jesjr01/nexus-trading:

| Archivo | Responsabilidad | SHA del contenido consultado |
|---|---|---|
| README_PILARES_SISTEMA.md | Definición funcional de TREND y DIRECCIÓN | 17b2db3e5542b354ca85dcb49782913c7abf53fe |
| models/basic/DirectionalMovementEngineV1.ts | Productor matemático de movimiento direccional | 8dfaed2581d6a63adb92413ea5bc40659a68711b |
| models/advanced/ENSAMBLE_MENOR/TacticalDirectionCluster.ts | Cluster consumidor de DIRECCIÓN M15 | 2694dad87560b11841b4894021f2ce0cc807f576 |
| models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts | Pilar estructural TREND M15 | a0931cac232176cae046977b71d8fcc0b08a7370 |
| models/advanced/EURUSD_ClusterRouter.ts | Enrutamiento y ejecución de los clusters | c4b3eb67041b912f0c23201ebd0bce0fcbf7ddff |
| 01_PRUEBAS/trend_dir_state.json | Estados M15 y velas agregadas | 15edae6be73a94a91f9ed1933b6437c9145fa609 |
| 01_PRUEBAS/trend_dir_2026-12-18.md | Informe diario de estados y eventos | 74762f01dbf05598b00f6fca1a177e693406712f |
| 01_PRUEBAS/trend_dir_2026-12-21.md | Informe diario de estados y eventos | 82e3f5d7fb19dc861f9800f5a2b00d52fe5eb486 |
| 01_PRUEBAS/trend_dir_2026-12-22.md | Informe diario de estados y eventos | d747a6d0e9f463786939bb62b7aab49efd67132b |

### 3.1 DirectionalMovementEngineV1

El motor identificado como math_basic_directional_movement_v1 es el productor matemático de DIRECCIÓN.

- Recibe datos OHLC y calcula el movimiento direccional.
- Utiliza +DI y -DI mediante suavizado Wilder.
- Calcula ADX como medida de fuerza.
- Calcula Kaufman Efficiency Ratio (ER) como medida de eficiencia del recorrido.
- Produce directional_score, direction, is_direction_clear y el estado de agotamiento.
- No reconstruye TREND ni decide BUY/SELL.
- No incorpora por sí mismo mercado, timeframe, régimen ni estilo operativo.

La versión declarada por el motor es 1.0.0.

### 3.2 TacticalDirectionCluster M15

El cluster consume la metadata del productor math_basic_directional_movement_v1.

Su función es validar el contrato y presentar la lectura direccional M15. No recalcula DMI, ADX, ER, score ni agotamiento. Tampoco reconstruye estructura geométrica.

El contexto exige timeframe M15, snapshotId válido y candleClosed igual a true. La salida conserva la referencia del snapshot y los datos de origen del motor.

### 3.3 TacticalTrendCluster M15

TREND M15 utiliza su propia especialidad estructural. Su salida describe la tendencia geométrica actual, su fase, fuerza, edad y agotamiento estructural.

No es el productor de DIRECCIÓN. La diferencia entre ambas salidas es funcional y está prevista por el diseño de los pilares.

### 3.4 Router

El Router ejecuta TacticalTrendCluster y TacticalDirectionCluster dentro del nivel MENOR. Para ambos entrega el mismo snapshot M15 y el contexto de vela cerrada.

La revisión de la ruta confirma que DIRECCIÓN M15 y TREND M15 son cálculos separados. El cluster direccional no toma la respuesta de TREND como sustituto de su cálculo.

## 4. Matemática y parámetros del motor

Los valores por defecto encontrados en DirectionalMovementEngineV1 son:

| Parámetro | Valor por defecto | Función |
|---|---:|---|
| dmi_period | 14 | Suavizado Wilder de +DM, -DM y True Range |
| adx_period | 14 | Suavizado de DX para obtener ADX |
| er_period | 20 | Intervalo de Kaufman ER |
| neutral_score_threshold | 0,10 | Banda neutral del score |
| adx_weak_max | 20 | Límite de clase WEAK |
| adx_normal_max | 25 | Límite de clase NORMAL |
| er_low_max | 0,30 | Límite de clase LOW |
| er_normal_max | 0,60 | Límite de clase NORMAL |
| exhaustion_lookback_bars | 3 | Barras de comparación de agotamiento |
| exhaustion_min_relative_drop | 0,10 | Deterioro relativo mínimo |

El propio código identifica estos defaults como provisionales y no calibrados específicamente para EURUSD. Por ello, encontrarlos en el código no significa que ya hayan sido validados para este instrumento.

### 4.1 Dominancia direccional

El score se deriva de la diferencia entre +DI y -DI normalizada por su suma:

directional_score = (+DI - -DI) / (+DI + -DI)

La clasificación utiliza la banda neutral de ±0,10:

| Condición | Salida |
|---|---|
| Score > +0,10 | BULL |
| -0,10 ≤ score ≤ +0,10 | NEUTRAL |
| Score < -0,10 | BEAR |

El score mide dominancia relativa entre los movimientos direccionales positivos y negativos. No mide la estructura de swings de TREND.

### 4.2 Fuerza ADX

| ADX | Clase |
|---:|---|
| Menor que 20 | WEAK |
| Desde 20 y menor que 25 | NORMAL |
| 25 o superior | STRONG |

ADX mide fuerza direccional, no el lado dominante. Por sí solo no determina BULL o BEAR ni demuestra que el precio vaya a continuar avanzando.

### 4.3 Persistencia mediante ER

ER compara el desplazamiento neto con el recorrido acumulado dentro de su ventana.

| ER | Clase |
|---:|---|
| Menor que 0,30 | LOW |
| Desde 0,30 y menor que 0,60 | NORMAL |
| 0,60 o superior | HIGH |

Un ER bajo significa que el recorrido realizado fue poco eficiente respecto a su desplazamiento neto. Puede coexistir con dominancia de un lado y con ADX elevado.

### 4.4 Criterio de claridad

La lógica revisada exige dos condiciones para is_direction_clear:

- La dirección no puede ser NEUTRAL.
- La clase de persistencia ER no puede ser LOW.

Por tanto, puede existir una salida BULL o BEAR con is_direction_clear igual a false. Esto no es una contradicción del contrato: significa que el motor reconoce un lado dominante, pero la eficiencia del recorrido no alcanza el criterio de claridad.

ADX no sustituye este criterio de persistencia.

### 4.5 Agotamiento direccional

El motor compara el estado actual con el historial de tres barras configurado por defecto. Considera el deterioro de ADX, del spread entre +DI y -DI y de ER, junto con la continuidad del mismo lado dominante.

La regla utiliza un deterioro relativo mínimo del 10 % y exige descensos de ADX dentro del intervalo. La salida puede clasificar el estado como NORMAL, INICIO_AGOTAMIENTO o AGOTAMIENTO.

El agotamiento direccional no es el agotamiento estructural calculado por TREND. Son diagnósticos diferentes.

### 4.6 Historial mínimo

Con los parámetros por defecto, el código requiere 31 velas para disponer de todos los componentes, incluido el historial adicional del diagnóstico de agotamiento.

En M15, 31 velas equivalen a 7 horas y 45 minutos. Ese mínimo técnico no debe confundirse con el tamaño de la ventana operativa que el Router entrega en cada snapshot.

## 5. Muestra de metadata M15

La fuente principal fue 01_PRUEBAS/trend_dir_state.json.

| Concepto | Resultado |
|---|---:|
| Registros M15 | 406 |
| Intervalo | 16-12-2026 10:30 UTC a 22-12-2026 15:45 UTC |
| C5_LIVE | 164 |
| MOTOR_REPLAY | 242 |
| DIRECCIÓN válida | 350 |
| DIRECCIÓN sin dato válido | 56 |

Los 56 registros sin metadata válida no deben interpretarse como NEUTRAL. Todos pertenecen a registros C5_LIVE de los primeros dos días de la muestra.

### 5.1 Distribución direccional

Sobre las 350 observaciones válidas:

| Estado | Registros | Porcentaje |
|---|---:|---:|
| BULL | 134 | 38,3 % |
| BEAR | 114 | 32,6 % |
| NEUTRAL | 102 | 29,1 % |
| **Total** | **350** | **100 %** |

La muestra contiene los tres estados. No aparece una salida permanentemente fijada en un solo lado.

### 5.2 Fuerza, persistencia y claridad

| Dimensión | Clase o valor | Registros | Porcentaje |
|---|---|---:|---:|
| ADX | STRONG | 187 | 53,4 % |
| ADX | NORMAL | 58 | 16,6 % |
| ADX | WEAK | 105 | 30,0 % |
| ER | LOW | 246 | 70,3 % |
| ER | NORMAL | 100 | 28,6 % |
| ER | HIGH | 4 | 1,1 % |
| Claridad | true | 95 | 27,1 % |
| Claridad | false | 255 | 72,9 % |

El dato más marcado de la muestra es la frecuencia de ER LOW: 70,3 %. Como la claridad exige que ER no sea LOW, solo el 27,1 % de las observaciones válidas resulta claro.

También se observa que ADX aparece STRONG en el 53,4 % de los registros. Eso significa que fuerza y persistencia no están describiendo lo mismo: puede haber actividad direccional fuerte, pero un recorrido poco eficiente.

### 5.3 Distribución por lado

| Dirección | ADX STRONG | ADX NORMAL | ADX WEAK | ER LOW | Claridad true |
|---|---:|---:|---:|---:|---:|
| BULL (134) | 67 | 23 | 44 | 86 | 48 |
| BEAR (114) | 85 | 16 | 13 | 67 | 47 |
| NEUTRAL (102) | 35 | 19 | 48 | 93 | 0 |

La muestra presenta más estados BEAR con ADX STRONG que estados BULL con esa clase. Esta observación debe volver a medirse en nuevas capturas live antes de atribuirla a un sesgo matemático del motor.

### 5.4 Estados de agotamiento

| Estado | Registros |
|---|---:|
| NORMAL | 296 |
| INICIO_AGOTAMIENTO | 26 |
| AGOTAMIENTO | 28 |
| **Total** | **350** |

Se identificaron 29 estados NEUTRAL con agotamiento distinto de NORMAL: 8 INICIO_AGOTAMIENTO y 21 AGOTAMIENTO.

Esto puede representar el deterioro de un flujo anterior que ya perdió dominancia suficiente para mantenerse fuera de la banda NEUTRAL. No debe interpretarse automáticamente como agotamiento de una nueva dirección.

### 5.5 Scores próximos al límite neutral

Se encontraron 93 de las 350 observaciones con score a una distancia máxima de 0,05 del umbral neutral ±0,10.

Esto merece seguimiento porque permite comprobar si los cambios de clase cerca de la frontera se corresponden con cambios reales del flujo o con oscilaciones pequeñas alrededor del umbral. Con esta evidencia no se justifica cambiar todavía el valor ±0,10.

## 6. Relación entre DIRECCIÓN y el movimiento de las velas

Se examinó la relación entre directional_score y el desplazamiento previo del precio en distintas ventanas M15, utilizando secuencias C5_LIVE contiguas.

Los resultados registrados en el análisis fueron:

| Desplazamiento previo | Horizonte | Correlación score / movimiento | Coincidencia de lado | Observaciones |
|---|---|---:|---:|---:|
| 1 vela | 15 min | 0,253 | 59,0 % | 102 |
| 2 velas | 30 min | 0,411 | 65,3 % | 96 |
| 4 velas | 1 hora | 0,551 | 71,6 % | 84 |
| 6 velas | 1 h 30 min | 0,611 | 76,7 % | 75 |
| 8 velas | 2 horas | 0,606 | 73,6 % | 66 |
| 10 velas | 2 h 30 min | 0,572 | 72,3 % | 59 |
| 14 velas | 3 h 30 min | 0,265 | 67,6 % | 46 |

Estas correlaciones son retrospectivas: relacionan el score con el desplazamiento que ya ocurrió. No constituyen una medición de predicción del movimiento futuro.

### 6.1 Lectura del horizonte de respuesta

La correlación de una sola vela es menor que la observada entre cuatro y ocho velas. El tramo de mayor asociación se sitúa entre seis y ocho velas M15, aproximadamente entre una hora y una hora y media.

Esto sugiere que DIRECCIÓN se comporta como una medición de flujo acumulado y suavizado, no como un detector inmediato del movimiento de una sola vela.

La relación disminuye al ampliar la ventana a diez y catorce velas. Por tanto, tampoco debe interpretarse como una lectura que representa de manera uniforme horizontes cada vez más largos.

El resultado observado no demuestra que DIRECCIÓN sea demasiado lenta. Sí demuestra que su respuesta está construida para representar un movimiento acumulado y que su oportunidad debe valorarse contra secuencias completas, no contra una única vela aislada.

## 7. Comparación directa con TREND M15

La comparación se realizó entre observaciones M15 válidas de ambos pilares.

Se encontraron 147 observaciones donde TREND era ALCISTA o BAJISTA y DIRECCIÓN tenía metadata válida.

| Relación entre pilares | Registros | Porcentaje |
|---|---:|---:|
| Mismo lado | 77 | 52,4 % |
| DIRECCIÓN NEUTRAL | 60 | 40,8 % |
| Lado contrario | 10 | 6,8 % |
| **Total** | **147** | **100 %** |

Cuando DIRECCIÓN emitió BULL o BEAR, coincidió con el lado estructural de TREND en 77 de 87 casos: 88,5 %.

La principal diferencia observada no es la oposición directa. Es la cantidad de veces que TREND está direccional mientras DIRECCIÓN aparece NEUTRAL.

### 7.1 Desglose por lado estructural

| TREND M15 | DIRECCIÓN mismo lado | DIRECCIÓN contraria | DIRECCIÓN NEUTRAL | Total |
|---|---:|---:|---:|---:|
| ALCISTA | 52 BULL | 4 BEAR | 41 | 97 |
| BAJISTA | 25 BEAR | 6 BULL | 19 | 50 |
| **Total** | **77** | **10** | **60** | **147** |

De los 77 casos alineados, 40 tenían is_direction_clear igual a true y 37 tenían is_direction_clear igual a false.

Eso confirma que el lado puede coincidir con TREND aunque el criterio de claridad no se cumpla. La claridad está condicionada por ER, no únicamente por la coincidencia direccional.

### 7.2 Separación entre live y replay

| Procedencia | Comparaciones con TREND direccional | Mismo lado | Contrario | DIRECCIÓN NEUTRAL |
|---|---:|---:|---:|---:|
| C5_LIVE | 21 | 8 | 2 | 11 |
| MOTOR_REPLAY | 126 | 69 | 8 | 49 |
| **Total** | **147** | **77** | **10** | **60** |

La muestra live solo aporta 21 comparaciones válidas con TREND direccional. En ellas hay 8 coincidencias, 2 oposiciones y 11 estados NEUTRAL.

Por eso, el 88,5 % de coincidencia calculado cuando DIRECCIÓN emite un lado no debe considerarse una validación de producción: mezcla live y replay y excluye del denominador los estados NEUTRAL.

La conclusión sobre sincronización real todavía necesita una muestra live mayor.

## 8. Secuencias concretas examinadas

Las siguientes secuencias muestran comportamientos distintos de DIRECCIÓN. Se conservan como casos de referencia para la próxima comparación.

### 8.1 17 de diciembre — BULL acompaña a TREND ALCISTA

- Intervalo: 01:00–03:00 UTC.
- DIRECCIÓN: BULL durante 9 velas M15.
- TREND: ALCISTA durante las 9 velas.
- Movimiento desde la apertura de la primera vela hasta el cierre de la última: +3,1 pips.
- Claridad: true en 7 de las 9 observaciones.
- Procedencia: MOTOR_REPLAY.

Es un caso de acompañamiento continuo entre la dirección del movimiento y la estructura.

### 8.2 18 de diciembre — BULL alineado, pero sin claridad

- Intervalo: 00:45–02:30 UTC.
- DIRECCIÓN: BULL durante 8 velas.
- TREND: ALCISTA durante las 8 velas.
- Movimiento desde la apertura de la primera vela hasta el cierre de la última: +4,4 pips.
- is_direction_clear: false en las 8 observaciones.
- ADX mediano: 35,1.
- ER mediano: 0,19.
- Procedencia: MOTOR_REPLAY.

Este caso muestra claramente que ADX puede ser elevado mientras ER continúa bajo. El lado de DIRECCIÓN acompaña a TREND, pero la eficiencia del recorrido no alcanza la condición de claridad.

No es correcto interpretar ADX STRONG como sinónimo de persistencia alta.

### 8.3 22 de diciembre — DIRECCIÓN se adelanta a TREND

- Intervalo: 08:00–10:15 UTC.
- DIRECCIÓN: BULL durante 10 velas M15.
- TREND: LATERAL durante las primeras 7 velas y ALCISTA durante las últimas 3.
- Movimiento desde la apertura de la primera vela hasta el cierre de la última: +15,1 pips.
- is_direction_clear: true en 7 de las 10 observaciones.
- Procedencia: C5_LIVE en las 10 observaciones.

Este es el ejemplo live más claro de la muestra donde DIRECCIÓN identificó primero el flujo comprador y TREND confirmó posteriormente la estructura alcista.

El caso demuestra que DIRECCIÓN no necesita esperar a que TREND cambie para reconocer el lado del desplazamiento. No demuestra por sí solo capacidad predictiva general.

### 8.4 22 de diciembre — pérdida de dominancia BEAR

El registro de eventos M15 muestra que DIRECCIÓN pasó de BEAR, después de una secuencia prolongada, a NEUTRAL mientras TREND continuaba BAJISTA.

Este comportamiento puede describir una pérdida de presión vendedora mientras la estructura todavía conserva su clasificación. Debe contrastarse con las velas posteriores antes de determinar si se trata de desaceleración, agotamiento o transición del movimiento.

No debe marcarse como error únicamente porque TREND siga BAJISTA.

### 8.5 22 de diciembre — divergencia transitoria

En la secuencia de las 13:15–13:45 UTC:

- A las 13:15, DIRECCIÓN pasa a BULL mientras TREND sigue LATERAL.
- A las 13:30, TREND cambia a BAJISTA mientras DIRECCIÓN continúa BULL, con score +0,15 y ADX WEAK.
- A las 13:45, TREND vuelve a LATERAL y DIRECCIÓN pasa a NEUTRAL.

La secuencia muestra una divergencia breve entre desplazamiento y estructura. No permite concluir por sí sola que uno de los dos pilares esté equivocado. Debe conservarse para futuras comparaciones.

## 9. Resumen del 22 de diciembre

El informe diario M15 del 22-12-2026 registra 64 observaciones:

| Estado / relación | Registros |
|---|---:|
| TREND ALCISTA | 9 |
| TREND BAJISTA | 16 |
| TREND LATERAL | 39 |
| DIRECCIÓN BULL | 19 |
| DIRECCIÓN BEAR | 29 |
| DIRECCIÓN NEUTRAL | 16 |
| Alineados | 17 |
| Conflicto directo | 3 |
| Desfasado solo TREND | 5 |
| Desfasado solo DIRECCIÓN | 28 |
| Ambos NEUTRAL | 11 |

El reporte diario registra un desfase medio de 9 velas M15 para los eventos considerados por su agregado.

Entre los eventos individuales que registran expresamente DIRECCIÓN adelantándose a un cambio estructural de TREND, aparecen:

| Hora UTC | Cambio de TREND | Adelanto registrado de DIRECCIÓN |
|---|---|---:|
| 05:30 | LATERAL a BAJISTA, después del giro a BEAR | 18 velas |
| 09:45 | LATERAL a ALCISTA, después del giro a BULL | 7 velas |
| 15:30 | LATERAL a ALCISTA, después del giro a BULL | 5 velas |

La media simple de esos tres intervalos individuales es 10 velas. No debe confundirse con el desfase medio de 9 velas que presenta el agregado diario: son cálculos de distinta procedencia.

La evidencia indica que DIRECCIÓN puede adelantarse a TREND, pero un adelanto no garantiza que la estructura se confirme inmediatamente ni que el desplazamiento continúe sin retrocesos.

## 10. Hallazgos del análisis

### [ESTRUCTURAL] Separación de responsabilidades

La implementación revisada mantiene separado el cálculo del movimiento direccional y el cálculo geométrico de TREND. TacticalDirectionCluster consume la metadata del motor especializado y no reconstruye la estructura.

No se encontró en los archivos examinados una usurpación de la función estructural de TREND por parte del cluster direccional.

### [UMBRAL] Banda neutral ±0,10

La banda neutral tiene efecto visible en los resultados. Hay 93 scores próximos a sus límites, con una distancia máxima de 0,05.

Es necesario observar si esos valores corresponden a indecisión real o a oscilaciones pequeñas alrededor del umbral. No hay base suficiente para cambiarlo ahora.

### [PESO] Fuerza ADX frente a persistencia ER

La muestra contiene muchos casos con ADX STRONG y ER LOW. Es una separación matemática relevante: ADX mide fuerza; ER mide eficiencia del desplazamiento.

La claridad se condiciona por ER. Por eso DIRECCIÓN puede tener un lado definido y aun así no ser considerada clara.

La siguiente muestra debe comprobar si ER representa correctamente los tramos tendenciales M15 o si está siendo demasiado restrictivo en determinadas fases.

### [LATENTE] Metadata bruta incompleta en el agregado

El archivo agregado de prueba conserva score, dirección, ADX, ER, sus clases y agotamiento, pero no guarda +DI y -DI por snapshot ni el objeto completo de diagnósticos internos del motor.

Sin esos valores no es posible explicar matemáticamente cada cambio de clasificación o cada estado de agotamiento con el nivel de detalle del productor.

### [LATENTE] Ventana y parámetros efectivos

La muestra no conserva para cada observación todos los parámetros efectivos ni el detalle completo de la ventana procesada.

Para comparar períodos, debe comprobarse que el motor utilizó el mismo historial y configuración. Si cambian las entradas o parámetros, no se puede atribuir directamente el cambio de respuesta a una mejora o degradación del motor.

### [LATENTE] Cobertura live limitada

Aunque existen 147 comparaciones combinadas con TREND direccional, solo 21 corresponden a C5_LIVE.

La mayor parte de la comparación procede de MOTOR_REPLAY. Por tanto, los porcentajes combinados describen la muestra, pero no constituyen una validación suficiente de estabilidad en vivo.

### [LATENTE] Agotamiento durante NEUTRAL

Se observaron estados NEUTRAL con agotamiento diferente de NORMAL. Debe estudiarse si representan deterioro del flujo anterior y cómo evolucionan las velas posteriores.

No deben tratarse automáticamente como errores de clasificación.

## 11. Conclusión del análisis de DIRECCIÓN M15

Los resultados permiten establecer lo siguiente:

1. **DIRECCIÓN M15 sí representa el flujo direccional del precio.** Su score mantiene relación con el desplazamiento acumulado anterior y no se comporta como una simple lectura de una vela aislada.

2. **Su horizonte observado es acumulado y suavizado.** La mayor asociación con el movimiento previo aparece entre seis y ocho velas M15, aproximadamente entre una hora y una hora y media.

3. **Cuando emite BULL o BEAR, suele coincidir con TREND M15.** En la muestra combinada coincidió en 77 de 87 observaciones no neutrales. Esta cifra no debe confundirse con validación live porque solo hay 21 comparaciones C5_LIVE con TREND direccional.

4. **La principal limitación visible es la claridad/persistencia.** ER LOW representa 70,3 % de las lecturas válidas y solo 27,1 % de las observaciones cumplen is_direction_clear.

5. **DIRECCIÓN puede adelantarse a TREND.** El movimiento comprador del 22 de diciembre es el ejemplo live más claro: DIRECCIÓN BULL aparece antes de que TREND confirme ALCISTA.

6. **También hay períodos de neutralidad y divergencia.** No todos representan errores: pueden reflejar retrocesos, pérdida de presión o diferencias temporales entre movimiento y estructura.

7. **Los parámetros siguen siendo provisionales.** El código no presenta sus defaults como calibración final para EURUSD.

### Veredicto de esta primera revisión

**La arquitectura de DIRECCIÓN M15 es coherente con su responsabilidad de medir el desplazamiento, y la muestra confirma que reconoce flujos direccionales y puede adelantarse a TREND. Sin embargo, todavía no está demostrado que mantenga claridad y consistencia suficientes en todos los tramos tendenciales.**

La principal cuestión pendiente no es una inversión general de las señales ni una usurpación de TREND. Es evaluar la persistencia que expresa ER, la frecuencia de NEUTRAL y la oportunidad de respuesta con más datos C5_LIVE.

Con la evidencia actual no se justifica reconstruir el motor ni cambiar sus parámetros. Primero se debe comparar nueva metadata con esta línea base.

## 12. Base para la siguiente comparación

Cuando se incorpore nueva metadata M15, la comparación debe conservar las mismas preguntas y separar live de replay.

### 12.1 Metadata que debe estar disponible

**Contexto del snapshot**
- Timestamp de la vela M15 cerrada.
- snapshotId.
- timeframe y estado candleClosed.
- Procedencia C5_LIVE o MOTOR_REPLAY.
- Identificador y versión del motor.
- Número de velas procesadas y ventana efectiva.
- Parámetros efectivos aplicados.

**Productor de DIRECCIÓN**
- +DI y -DI.
- directional_score y direction.
- is_direction_clear.
- ADX y clasificación.
- ER y clasificación.
- directional_exhaustion.
- Diagnósticos internos completos de agotamiento.
- Advertencias de calidad.

**Cluster DIRECCIÓN M15**
- Salida contractual completa.
- source.motor_id.
- source.motor_version.
- source.window.
- Validez o ausencia de metadata.

**TREND M15**
- Dirección y fase.
- Fuerza.
- Edad de estructura.
- Agotamiento estructural.
- Geometría y niveles protegidos.
- Snapshot correspondiente.

**Velas**
- OHLC M15 cerradas con sus timestamps.
- Procedencia de cada observación.
- Ausencias identificadas como faltantes, nunca convertidas en NEUTRAL.

### 12.2 Mediciones que deben repetirse

| Pregunta | Medición |
|---|---|
| ¿DIRECCIÓN representa el flujo de las velas? | Score frente a desplazamientos previos de 1, 2, 4, 6, 8, 10 y 14 velas |
| ¿Responde con oportunidad? | Comparar movimiento previo y posterior a cada cambio de estado |
| ¿Acompaña a TREND? | Mismo lado, lado contrario y NEUTRAL durante TREND ALCISTA/BAJISTA |
| ¿Mantiene el lado? | Duración de secuencias BULL, BEAR y NEUTRAL |
| ¿Es sensible al umbral? | Cambios alrededor de ±0,10 y cruces directos BULL/BEAR |
| ¿La claridad representa persistencia? | is_direction_clear por lado, ER y fase de TREND |
| ¿Detecta deterioro? | Evolución de ADX, spread DI y ER en estados de agotamiento |
| ¿Cambió respecto a la línea base? | Comparación por procedencia, ventana, parámetros y versión |

### 12.3 Separación de procedencia

- C5_LIVE debe ser la referencia principal para valorar el comportamiento operativo real.
- MOTOR_REPLAY debe analizarse por separado para comprobar repetibilidad.
- La muestra combinada puede describirse como contexto secundario, pero no sustituye la validación live.
- Las comparaciones deben usar snapshots emparejados, velas cerradas y secuencias temporales contiguas.

### 12.4 Cuándo estaría justificada una mejora

Una mejora deberá apoyarse en un problema repetible dentro de la función propia de DIRECCIÓN:

- Retraso persistente respecto al flujo que muestran las velas.
- Neutralidad excesiva durante desplazamientos direccionales sostenidos.
- Cambios de lado que no correspondan con el desplazamiento real.
- Persistencia ER que describa incorrectamente la calidad del recorrido.
- Fuerza ADX interpretada de manera inconsistente.
- Agotamiento que no corresponda al deterioro observado.
- Diferencias live/replay que no puedan explicarse por sus entradas o configuración.

Una divergencia respecto a TREND no constituye por sí sola un defecto de DIRECCIÓN. Primero debe comprobarse si ambos pilares están describiendo fases distintas del mismo movimiento.

## 13. Estado al cierre de esta revisión

| Elemento | Estado |
|---|---|
| Diferencia funcional TREND/DIRECCIÓN | Revisada |
| DirectionalMovementEngineV1 | Revisado |
| TacticalDirectionCluster M15 | Revisado |
| TacticalTrendCluster M15 | Revisado como referencia independiente |
| Conexión M15 en Router | Revisada |
| Metadata M15 de 01_PRUEBAS | Analizada |
| Relación del score con el movimiento previo | Medida |
| Comparación DIRECCIÓN/TREND | Medida, con cobertura live limitada |
| Diagnósticos brutos completos por snapshot | Insuficientes en el agregado |
| Nueva validación con más datos C5_LIVE | Pendiente |
| Calibración de parámetros | No realizada |
| Modificación de código | No realizada |

---

**Documento de referencia:** README_INFORME_DIRECCION15.md  
**Finalidad:** conservar esta revisión como línea base para comparar nuevas capturas de DIRECCIÓN M15 y determinar, con evidencia comparable, si mantiene su comportamiento o si necesita una mejora concreta.
