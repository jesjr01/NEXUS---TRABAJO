# README — LÓGICAS DE MERCADO OBSERVADAS EN NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Temporalidad operacional:** M5  
**Contextos:** M15 táctico · H1 macro  
**Propósito:** registrar conclusiones importantes obtenidas al observar cómo se comporta el mercado en distintos regímenes.

Este documento recoge **lógicas de mercado**, no cambios automáticos de código. Cada punto distingue entre observación, interpretación e hipótesis. Una hipótesis no debe convertirse en veto, umbral ni modificación de neuronas sin validación.

---

# Lógica de mercado 01 — H1 LATERAL

## 1. Qué significa

H1 LATERAL indica que la estructura analizada no está mostrando una progresión macro alcista o bajista suficientemente definida para que TREND H1 clasifique una tendencia.

Puede mantenerse durante buena parte de una sesión o incluso durante un día completo.

**H1 LATERAL no significa que el mercado esté inmóvil, que no existan oportunidades ni que NEXUS deba dejar de operar.** Es información sobre el régimen en el que se están formando los movimientos de M15 y M5.

### 1.2 Gobierno central de régimen H1

Identifica el contexto macro y habilita la familia de neuronas correspondiente. La finalidad es separar las especializaciones por régimen sin cambiar las responsabilidades particulares de cada neurona.

| Régimen macro H1 | Familia habilitada | Regla de funcionamiento |
|---|---|---|
| **TREND ALCISTA definida** | Familia tendencial actual | Mantener habilitadas las neuronas tendenciales existentes. Cada una conserva su especialidad y busca sus propios eventos sobre estructuras direccionales. |
| **TREND BAJISTA definida** | Familia tendencial actual | Mantener habilitadas las neuronas tendenciales existentes. Cada una conserva su especialidad y busca sus propios eventos sobre estructuras direccionales. |
| **LATERAL** | Futura familia especializada en lateralidad | Deshabilitar la familia tendencial y habilitar las neuronas laterales, especializadas en interpretar el canal H1: techo, piso, muros interiores, ubicación del precio, presión y espacio disponible. |

**Aclaración sobre el código actual:** esta tabla define la arquitectura objetivo; no significa que el gobierno central de régimen ya esté implementado. En el código auditado, las neuronas actuales no tienen una regla general que exija que H1 esté declarado en tendencia para buscar eventos. Por eso pueden producir detecciones locales con H1 LATERAL. Que puedan detectar esos eventos no significa que estén especializadas en operar la lateralidad ni que interpreten correctamente la ubicación del precio dentro del canal.

### Regla de protección para el desarrollo lateral

Durante las observaciones de H1 LATERAL y el desarrollo futuro de la familia lateral **no se modificarán los códigos de C1 a C6 para adaptar el sistema a ese régimen**. No se ajustarán los motores, los clusters, sus contratos ni las responsabilidades compartidas para obligarlos a funcionar como una especialidad lateral.

La familia lateral deberá construirse como una especialización de neuronas que consuma y aproveche la información que los motores y clusters existentes ya producen. Sus criterios de detección y entrada se adaptarán a esa información y a la geometría del canal lateral; no modificarán los motores ni los clusters para convertirlos en componentes distintos.

Si durante ese desarrollo se detecta que falta algún dato indispensable, la carencia se documentará por separado. No será motivo para alterar C1–C6 dentro de la reparación lateral.

**Orden de trabajo:** primero validar la familia tendencial actual con H1 ALCISTA y H1 BAJISTA; después desarrollar la familia lateral sobre la infraestructura matemática existente, sin perjudicar ni mezclar ambas especialidades.

## 2. Qué cambia en el desarrollo de los eventos

En una tendencia H1 clara existe una dirección estructural más definida y puede haber mayor continuidad para que M5 desarrolle secuencias de movimiento, estructura y confirmación que permitan formar eventos.

En H1 lateral, el precio puede desplazarse en ambas direcciones dentro de una estructura amplia delimitada por:

- **Techo H1:** muro superior principal.
- **Piso H1:** muro inferior principal.
- **Muros intermedios:** niveles que aparecen dentro del espacio entre ambos extremos.

Aunque la distancia total entre el techo y el piso pueda ser amplia, eso no garantiza que cada desplazamiento de M5 tenga continuidad suficiente para desarrollar un evento completo. El precio puede recorrer parte del espacio, encontrar muros intermedios, perder continuidad o cambiar de dirección antes de completar la secuencia que necesita el evento.

Por eso, en H1 lateral es razonable esperar que algunos eventos sean más puntuales, menos frecuentes o aparezcan cuando parte del movimiento ya se ha desarrollado.

**Esta explicación es una hipótesis de mercado, todavía no una causalidad demostrada.** Debe contrastarse con el comportamiento de las mismas neuronas y clusters cuando H1 vuelva a mostrar una tendencia alcista o bajista clara.

## 3. Qué se observó el 22-12-2026

El informe diario registra:

- H1: **16 velas analizadas, las 16 clasificadas LATERAL**, entre las 00:00 y las 15:00 UTC.
- M15 y M5 sí mostraron cambios de dirección y tramos locales; por tanto, el mercado no estuvo inmóvil.
- En la observación operativa de la sesión, las detecciones útiles fueron puntuales y varias llegaron tarde: no se reconocieron oportunamente algunos inicios de movimiento. Desde el punto de vista de entradas oportunas, la jornada resultó prácticamente inoperable.

El historial disponible también muestra una racha de **20 cierres H1 consecutivos en LATERAL**, desde el 21-12-2026 a las 20:00 UTC hasta el 22-12-2026 a las 15:00 UTC.

Fuentes: [Informe TREND/DIRECCIÓN del 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md) · [Estado agregado TREND/DIRECCIÓN](./01_PRUEBAS/trend_dir_state.json).

## 4. No atribuir todavía el resultado a un fallo de las neuronas

La sesión lateral no demuestra por sí sola que las neuronas de eventos estén mal diseñadas.

**Hipótesis de trabajo:** las neuronas y los clusters de eventos actuales podrían estar mejor adaptados a detectar y desarrollar eventos cuando existe una tendencia H1 definida, porque en ese contexto hay mayor continuidad estructural para que M5 forme sus movimientos.

Todavía falta comprobarlo con una comparación real entre:

1. H1 LATERAL.
2. H1 ALCISTA.
3. H1 BAJISTA.

En los días anteriores ya se observaron más eventos durante tramos con contexto H1 direccional. Esa diferencia debe verificarse de forma comparable en los registros, no darse por demostrada únicamente por la impresión de una sesión.

## 5. Decisión de diseño: no adaptar ahora las neuronas a H1 lateral

La prioridad actual es validar la familia tendencial existente durante períodos con **H1 ALCISTA y H1 BAJISTA**. Se observará si sus neuronas detectan los eventos correctamente, reconocen el inicio del movimiento, encuentran una ubicación adecuada y llegan a tiempo a la oportunidad.

Durante esta etapa no se modificarán las neuronas tendenciales para intentar aumentar eventos en lateralidad. Tampoco se modificarán los códigos de C1 a C6 para adaptar motores, clusters o contratos a H1 LATERAL.

Una vez validada la familia tendencial, la lateralidad tendrá una familia propia de neuronas. Estas deberán aprovechar los motores y clusters existentes, adaptando su lógica de detección y entrada a la estructura del canal H1: techo, piso, muros intermedios, posición del precio, presión y espacio hasta la siguiente barrera.

**La especialización lateral se implementará en sus propias neuronas, no modificando los motores ni los clusters compartidos.** De esta forma, la familia tendencial conserva su funcionamiento validado y la familia lateral aprende a utilizar la infraestructura disponible con criterios propios.

Esta es la dirección de diseño acordada para el desarrollo posterior; no significa que la familia lateral ni el gobierno central de régimen estén implementados actualmente.

## 6. Estado de implementación y validación de TREND M5

La implementación productiva vigente se encuentra en:

[`models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts`](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts)

La ruta del Router utiliza `evaluateOperationalTrendCluster`, conserva `OperationalTrendMemory` entre ciclos y entrega `candleClosed: true` junto con el cierre de la última vela M5:

[`EURUSD_ClusterRouter.ts`](./models/advanced/EURUSD_ClusterRouter.ts#L221-L234) · [Invocación y conservación de memoria](./models/advanced/EURUSD_ClusterRouter.ts#L575-L597).

**Distinción de versionado:** el archivo de `02-REPARACIONES/OperationalTrendCluster.ts` no es idéntico al archivo productivo vigente. La implementación productiva ya dispone de su propia vía stateful y está conectada al Router, pero no debe afirmarse que todo el contenido del artefacto de reparación quedó integrado sin una comparación y sincronización explícitas entre ambas versiones.

La lógica 03 de este documento analiza el código productivo vigente y los estados históricos disponibles. La muestra no es una prueba controlada antes/después de la reparación; por tanto, no permite atribuir automáticamente los resultados observados a una mejora concreta del código.

## 7. Evaluación posterior de DIRECCIÓN

DIRECCIÓN se evaluará junto con TREND, pero conservando su función independiente:

- **TREND:** identifica la condición y progresión estructural del movimiento.
- **DIRECCIÓN:** mide hacia dónde se desplaza el precio y las características de ese movimiento.
- **STRUCTURE:** ubica el precio frente a los muros y el espacio disponible.
- **TRIGGER:** aporta la confirmación temporal de activación.

La evaluación conjunta no debe convertir DIRECCIÓN en sustituto de TREND ni hacer que un pilar suplante la responsabilidad de otro.

---

## Conclusión de la lógica 01

**H1 LATERAL informa un régimen distinto; no impone un veto operativo.** En ese contexto pueden existir movimientos y oportunidades, pero los eventos M5 podrían ser menos continuos, más puntuales o detectarse tarde porque el precio no desarrolla la misma progresión estructural que durante una tendencia H1 clara.

La evidencia del 22-12-2026 permite confirmar que H1 permaneció lateral durante el período registrado y que la sesión tuvo dificultades para producir entradas oportunas. No permite concluir todavía que las neuronas actuales fallen en general ni que estén limitadas exclusivamente a tendencias H1.

La comparación de TREND M5 con H1 LATERAL, H1 ALCISTA y H1 BAJISTA queda documentada en la lógica 03. La muestra disponible ya permite describir cómo se comportó la implementación productiva vigente, pero no constituye una prueba controlada antes/después de la variante guardada en 02-REPARACIONES. La calidad de los eventos y cualquier ajuste de las neuronas deben validarse por separado.

---

## Nota final — Validación de H1 tendencial y evolución de las lógicas

La lógica 01 documenta el comportamiento observado con **H1 LATERAL**. No se debe forzar a las neuronas de eventos actuales a adaptarse a ese régimen antes de comprobar cómo trabajan cuando H1 presenta una tendencia clara.

La validación de TREND M5 en H1 ALCISTA, H1 BAJISTA y H1 LATERAL se documenta en la lógica 03 con los registros disponibles. La comparación posterior deberá separar el comportamiento de la implementación productiva actual del efecto específico que pueda tener una eventual sincronización de la variante de 02-REPARACIONES.

Esa comparación permitirá determinar para qué condiciones de mercado están funcionando correctamente las neuronas actuales. Solo después habrá evidencia para decidir si corresponde establecer una restricción específica para esas neuronas durante H1 LATERAL y desarrollar una o dos neuronas especializadas en eventos laterales. **No se establece todavía un veto operativo ni se autoriza modificar las neuronas actuales.**

H1 LATERAL se conserva como un régimen de mercado con comportamiento propio y con posibles métodos de detección especializados. La lógica 03 añade la lectura operacional M5 sin convertirla en una regla de gobierno macro ni anticipar como implementadas las futuras neuronas laterales.

### Mantenimiento de este documento

Este README será el **registro central y acumulativo de las lógicas de mercado identificadas en NEXUS**. A medida que se realicen pruebas, reparaciones y nuevas observaciones, se actualizarán aquí las lógicas correspondientes, indicando qué está observado, qué está validado y qué continúa como hipótesis o trabajo pendiente.

Los informes técnicos específicos podrán conservar la evidencia detallada de cada prueba o reparación, pero las conclusiones de lógica de mercado quedarán consolidadas en este documento para evitar criterios repartidos en varios README independientes.



---

# Lógica de mercado 02 — M15 EN LATERAL Y MERCADO DEFINIDO

## 1. Qué analiza esta lógica

Esta lógica documenta cómo se comporta TREND M15 cuando el contexto macro H1 está:

1. **ALCISTA:** existe una tendencia macro alcista declarada.
2. **BAJISTA:** existe una tendencia macro bajista declarada.
3. **LATERAL:** H1 no tiene una estructura direccional macro declarada.

La finalidad es distinguir dos situaciones que no deben confundirse:

- **M15 LATERAL dentro de una tendencia H1 definida:** M15 no ha confirmado una estructura táctica propia, aunque el contexto macro sí tenga dirección.
- **M15 LATERAL dentro de H1 LATERAL:** tanto el contexto macro como el táctico carecen de una tendencia estructural confirmada.

La etiqueta LATERAL de M15 no determina por sí sola el régimen general del mercado. H1 conserva la referencia macro; M15 describe la estructura que está desarrollando en su propia temporalidad.

## 2. Alcance y evidencia revisada

Se revisó el registro agregado `01_PRUEBAS/trend_dir_state.json` y los informes diarios que contienen las secuencias de velas, junto con la implementación actual de `TacticalTrendCluster.ts`.

La muestra M15 disponible comprende **406 velas**, desde el **16-12-2026 10:30 UTC** hasta el **22-12-2026 15:45 UTC**. Para cada vela M15 se relacionó el último estado H1 disponible en ese momento.

La procedencia de las velas M15 es mixta: **164 registros C5_LIVE y 242 MOTOR_REPLAY**. Por tanto, los resultados describen el comportamiento registrado y no deben presentarse como una muestra homogénea de operaciones en vivo.

### 2.1 Distribución de TREND M15 según el régimen H1

| Contexto H1 | Velas M15 | M15 ALCISTA | M15 LATERAL | M15 BAJISTA |
|---|---:|---:|---:|---:|
| **H1 ALCISTA** | 80 | 30 (37,5%) | 39 (48,8%) | 11 (13,8%) |
| **H1 BAJISTA** | 160 | 53 (33,1%) | 82 (51,3%) | 25 (15,6%) |
| **H1 LATERAL** | 166 | 19 (11,4%) | 108 (65,1%) | 39 (23,5%) |
| **Total** | **406** | **102** | **229** | **75** |

La distribución demuestra que M15 puede permanecer LATERAL durante una tendencia macro definida. También puede desarrollar una estructura táctica contraria a H1. Por tanto, M15 no debe asumir la autoridad para cambiar el régimen macro ni elegir por sí solo la familia de neuronas habilitada.

### 2.2 Comportamiento de DIRECCIÓN M15

TREND y DIRECCIÓN describen fenómenos diferentes. La clasificación lateral de TREND M15 puede coexistir con un movimiento direccional reconocible.

| Contexto H1 | DIRECCIÓN M15 BULL | DIRECCIÓN M15 BEAR | NEUTRAL | Sin dato |
|---|---:|---:|---:|---:|
| **H1 ALCISTA** | 37 | 7 | 32 | 4 |
| **H1 BAJISTA** | 50 | 39 | 35 | 36 |
| **H1 LATERAL** | 47 | 68 | 35 | 16 |

En H1 LATERAL, DIRECCIÓN M15 registró 68 observaciones BEAR y 47 BULL. En H1 ALCISTA predominó BULL; en H1 BAJISTA aparecieron tanto movimientos BEAR como BULL. Esto confirma que una etiqueta TREND M15 LATERAL no equivale a ausencia de desplazamiento direccional.

Los registros sin dato se conservan como tales; no se reinterpretan como NEUTRAL.

## 3. Cómo se mantiene M15 en estado LATERAL

La implementación vigente de [`TacticalTrendCluster.ts`](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts) tiene una responsabilidad geométrica direccional. Busca una tendencia estructural confirmada mediante la progresión de pivotes y la conservación de niveles protegidos.

Para declarar una estructura alcista exige, entre otras condiciones:

- Al menos dos máximos HH y dos mínimos HL.
- Un HL protegido entre el HH anterior y el más reciente.
- Que el suelo protegido no haya sido perforado y que el precio permanezca del lado válido de ese nivel.

Para declarar una estructura bajista aplica el criterio simétrico con LL, LH y techo protegido.

Cuando no encuentra una estructura que satisfaga esos criterios, devuelve LATERAL. También puede hacerlo si las estructuras candidatas entran en conflicto. La etiqueta significa que no se ha confirmado una tendencia geométrica bajo las condiciones del cluster; **no significa que el cluster haya identificado un canal lateral, un techo, un piso o sus paredes interiores**.

### 3.1 Consecuencias visibles en la salida

Cuando M15 devuelve LATERAL, la salida actual presenta este comportamiento:

| Campo | Resultado con M15 LATERAL | Significado |
|---|---|---|
| `trend_direction` | `LATERAL` | No hay tendencia estructural confirmada por el cluster. |
| `trend_age_candles` | `0` | No acumula la duración del estado lateral. |
| `force_classification` | `DEBIL` | La fuerza de tendencia no se calcula como fuerza direccional activa cuando no hay candidato alcista o bajista. |
| `trend_phase` | `CONTINUACION` | Valor de compatibilidad contractual; no representa una continuación lateral validada. |
| Advertencia | `TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE` | La fase no aplica semánticamente al estado lateral. |

La duración de los tramos laterales debe reconstruirse agrupando las velas consecutivas de los registros. No puede obtenerse de `trend_age_candles`, porque ese campo permanece en cero cuando no existe candidato direccional.

Código de referencia: [identificación estructural y retorno a LATERAL](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts#L308-L389) · [edad, fuerza, fase y salida](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts#L693-L803).

## 4. Duración de los tramos M15 LATERAL según H1

Al agrupar estados M15 consecutivos dentro de cada régimen H1, la muestra muestra estas duraciones:

| Contexto H1 | Tramos M15 LATERAL | Velas M15 acumuladas | Duración mediana | Tramo máximo |
|---|---:|---:|---:|---:|
| **H1 ALCISTA** | 4 | 39 | 9 velas (2 h 15 min) | 18 velas (4 h 30 min) |
| **H1 BAJISTA** | 12 | 82 | 6 velas (1 h 30 min) | 20 velas (5 h) |
| **H1 LATERAL** | 15 | 108 | 6 velas (1 h 30 min) | 28 velas (7 h) |

Los tramos se agrupan por fecha y régimen H1; la duración es el número de velas M15 consecutivas. Esta medición describe persistencia de la etiqueta, no demuestra por sí misma la existencia de un canal de precios.

La observación relevante es que M15 puede permanecer LATERAL durante varias horas tanto con H1 direccional como con H1 lateral. La diferencia está en el contexto macro que gobierna ese tramo.

## 5. Ejemplos de comportamiento observados en las velas

### 5.1 H1 LATERAL y M15 LATERAL sostenido — 18-12-2026

Entre las **09:00 y las 15:45 UTC** se observaron 28 velas M15 consecutivas:

- H1 permaneció LATERAL durante las 28 observaciones.
- M15 permaneció LATERAL durante las 28 observaciones.
- DIRECCIÓN M15 fue BEAR en 27 observaciones y NEUTRAL en una.
- La fuerza TREND M15 fue DEBIL en todas.
- El rango medio por vela M15 fue de aproximadamente 7,56 pips.
- El recorrido entre la apertura de la primera vela y el cierre de la última fue de aproximadamente **−39,3 pips**.
- El rango máximo-mínimo del período fue de aproximadamente **58,5 pips**.

Este ejemplo demuestra que M15 puede conservar la etiqueta LATERAL mientras se desarrolla un desplazamiento vendedor considerable. Por tanto, LATERAL no significa mercado inmóvil ni canal reconocido por el cluster.

Fuente: [Informe TREND/DIRECCIÓN del 18-12-2026](./01_PRUEBAS/trend_dir_2026-12-18.md) · [Estado agregado](./01_PRUEBAS/trend_dir_state.json).

### 5.2 H1 BAJISTA y M15 LATERAL — 21-12-2026

Entre las **06:00 y las 10:45 UTC** se observaron 20 velas M15 consecutivas:

- H1 permaneció BAJISTA durante el tramo; su fuerza varió entre MEDIA y ALTA.
- M15 permaneció LATERAL durante las 20 observaciones.
- DIRECCIÓN M15 fue BULL en 11, NEUTRAL en 6 y BEAR en 3.
- El recorrido entre la apertura inicial y el cierre final fue aproximadamente **+20,2 pips**.
- El rango máximo-mínimo fue aproximadamente **40,9 pips**.

Este comportamiento muestra que M15 puede registrar un desplazamiento táctico comprador mientras H1 continúa BAJISTA y TREND M15 sigue sin confirmar una estructura direccional propia. La lectura táctica no sustituye ni invalida por sí sola el contexto macro.

Fuente: [Informe TREND/DIRECCIÓN del 21-12-2026](./01_PRUEBAS/trend_dir_2026-12-21.md) · [Estado agregado](./01_PRUEBAS/trend_dir_state.json).

### 5.3 H1 ALCISTA y M15 LATERAL — 17-12-2026

Entre las **16:00 y las 20:15 UTC** se observaron 18 velas M15 consecutivas:

- H1 permaneció ALCISTA durante el tramo; su fuerza fue MEDIA en 12 observaciones y ALTA en 6.
- M15 permaneció LATERAL durante las 18 observaciones.
- DIRECCIÓN M15 fue BULL en 13 observaciones, NEUTRAL en una y sin dato en cuatro.
- El recorrido entre la apertura inicial y el cierre final fue aproximadamente **+28,1 pips**.
- El rango máximo-mínimo fue aproximadamente **31,8 pips**.

Este ejemplo muestra un M15 clasificado LATERAL dentro de una tendencia macro alcista, mientras DIRECCIÓN registra predominio comprador. La ausencia de una estructura táctica confirmada no elimina la dirección del desplazamiento ni cambia la autoridad de H1.

Fuente: [Informe TREND/DIRECCIÓN del 17-12-2026](./01_PRUEBAS/trend_dir_2026-12-17.md) · [Estado agregado](./01_PRUEBAS/trend_dir_state.json).

### 5.4 H1 LATERAL con cambios de estado M15 — 22-12-2026

Entre las **00:00 y las 15:45 UTC**, H1 permaneció LATERAL durante las 16 velas H1 registradas. En el mismo período se observaron 64 velas M15:

- M15 LATERAL: 39.
- M15 BAJISTA: 16.
- M15 ALCISTA: 9.
- DIRECCIÓN M15: BEAR en 29, BULL en 19 y NEUTRAL en 16.
- Se registraron 30 velas M15 alcistas y 34 bajistas.
- El rango máximo-mínimo fue aproximadamente **45,1 pips**.
- El recorrido entre apertura inicial y cierre final fue aproximadamente **−2,0 pips**.

Este tramo muestra alternancia táctica dentro de un H1 que continuó LATERAL. Sin embargo, el estado agregado indica que el período lateral venía después de una tendencia H1 alcista anterior. Por eso no debe clasificarse automáticamente como un rango independiente sin contexto previo.

Fuente: [Informe TREND/DIRECCIÓN del 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md) · [Estado agregado](./01_PRUEBAS/trend_dir_state.json).

## 6. Conclusión de la auditoría

### Comportamiento identificado

La evidencia permite concluir lo siguiente:

1. **M15 tiene una lógica geométrica direccional propia:** busca tendencias mediante progresión de pivotes y niveles protegidos.
2. **Su estado LATERAL significa que no ha encontrado una estructura tendencial que satisfaga sus condiciones.** No significa que haya identificado un canal, su techo, su piso o sus muros interiores.
3. **Puede permanecer LATERAL durante varias horas, incluso mientras DIRECCIÓN identifica movimientos fuertes.** La etiqueta lateral no implica ausencia de desplazamiento del precio.
4. **También puede formar estructuras o movimientos locales contrarios a H1.** Eso no debe otorgarle autoridad para cambiar el régimen macro.
5. **La lateralidad de M15 dentro de una tendencia H1 debe diferenciarse de la lateralidad H1 posterior a una tendencia y de un rango H1 independiente.** Son contextos distintos y no deben tratarse como una única condición operativa.

La conclusión arquitectónica es que **H1 debe gobernar el régimen desde el inicio y M15 debe describir el comportamiento táctico dentro de ese régimen**. La clasificación M15 no puede decidir por sí sola qué familia de neuronas toma el control.

### 6.1 Tres contextos que deben mantenerse separados

| Contexto | Interpretación |
|---|---|
| **M15 LATERAL con H1 ALCISTA o BAJISTA** | Condición táctica lateral o sin estructura confirmada dentro de una tendencia macro definida. La familia tendencial sigue siendo la familia correspondiente al régimen H1; M15 aporta su lectura, sin sustituir a H1. |
| **H1 LATERAL después de una tendencia definida** | Lateralidad posterior a un movimiento macro. La dirección anterior se conserva como antecedente histórico, no como tendencia activa. |
| **H1 LATERAL sostenida sin una tendencia macro previa dominante** | Candidato a rango macro independiente. Requiere interpretación específica de techo, piso, muros interiores, ubicación del precio, presión y espacio disponible. |

El código actual no proporciona por sí solo una clasificación completa de estos tres contextos. `MacroTrendCluster` devuelve `INDETERMINADO` para el subtipo lateral; la identificación de la tendencia H1 previa debe reconstruirse a partir de la secuencia histórica. Esta distinción queda documentada como necesidad de gobierno de régimen, no como una función ya implementada.

## 7. Implicación para el gobierno central de régimen H1

El gobierno central debe utilizar H1 para decidir qué familia de neuronas corresponde al régimen macro. M15 no debe activar una familia lateral por el simple hecho de emitir `trend_direction = LATERAL`.

- Con H1 ALCISTA o BAJISTA declarada, la familia tendencial conserva su habilitación. M15 puede confirmar tendencia, permanecer lateral o mostrar movimiento táctico contrario; esa información se interpreta dentro del contexto H1.
- Con H1 LATERAL, se debe distinguir si se trata de una lateralidad posterior a una tendencia o de un rango macro sostenido. La futura familia lateral será la encargada de interpretar la estructura del canal cuando esa especialización esté desarrollada.
- La habilitación de familias es una responsabilidad central; no debe repetirse como una regla diferente dentro de cada neurona.

**Esta lógica no modifica el código ni establece por sí sola un veto operativo.** Documenta cómo se comporta M15 y qué distinciones necesita respetar el gobierno central.

## 8. Límites de la evidencia

Los resultados corresponden a una muestra de 406 velas M15 entre el 16 y el 22 de diciembre de 2026, con registros C5_LIVE y MOTOR_REPLAY mezclados. Las cifras describen clasificaciones, duración de tramos y desplazamientos observados.

No demuestran rentabilidad, calidad estadística de las entradas ni causalidad entre régimen H1 y resultado de las neuronas. Tampoco permiten afirmar que toda lateralidad H1 sea un rango operable. Esas conclusiones requieren observación adicional y evaluación de operaciones bajo condiciones comparables.

---

## Conclusión de la lógica 02

**M15 LATERAL no es sinónimo de H1 LATERAL y tampoco significa que el precio esté inmóvil.** Es la salida de un cluster geométrico que no ha confirmado una estructura tendencial M15 bajo sus propios criterios. Puede coexistir con una tendencia H1 definida y con movimientos direccionales intensos.

La jerarquía queda así: **H1 gobierna el régimen macro; M15 describe la condición táctica; M5 conserva la autoridad operacional.** La familia tendencial no debe apagarse por una etiqueta lateral de M15. La futura familia lateral deberá habilitarse según el régimen H1 y especializarse en interpretar el canal macro, no en reaccionar a cualquier lateralidad táctica.
---

# Lógica de mercado 03 — TREND M5 OPERACIONAL Y ESTRUCTURA DEL PRECIO

## 1. Qué significa

`OperationalTrendCluster` M5 identifica la estructura tendencial operacional que se está formando en la temporalidad de ejecución. Su responsabilidad es reconocer si el movimiento reciente ha construido una geometría alcista o bajista válida y si conserva el nivel que protege esa estructura.

M5 no debe confundirse con el régimen macro H1 ni con la lectura táctica M15:

- **H1:** gobierna el contexto macro y la selección de la familia de neuronas correspondiente.
- **M15:** describe la estructura táctica y puede proporcionar una referencia de tendencia más estable.
- **M5:** describe la estructura operacional más próxima al precio y conserva la autoridad temporal de ejecución.

Una tendencia M5 puede desarrollarse en la misma dirección que H1, en dirección contraria o mientras H1 permanece LATERAL. Eso no constituye por sí solo un error: cada temporalidad mide una escala estructural diferente.

**TREND M5 no debe declarar tendencia por cada desplazamiento del precio.** Debe diferenciar un impulso local de una secuencia geométrica que conserve un nivel protegido.

## 2. Cómo identifica una tendencia M5

### 2.1 Geometría de entrada

El cluster consume `math_basic_geometry_v1` y reconstruye la secuencia de pivotes `FLOOR` y `CEILING`, etiquetándolos como `HH`, `HL`, `LH` o `LL`.

La configuración documentada en el archivo productivo utiliza:

- Ventana M5 de **48 velas**, equivalente a cuatro horas.
- Fractales simétricos de cinco velas.
- Confirmación del pivote en `i+2`, dos velas después del extremo.
- Validación causal: el pivote debe pertenecer a la ventana, estar confirmado y no ser futuro respecto a la última vela analizada.

Si la geometría recibida tiene menos de 48 velas, el cluster emite `PARTIAL_M5_GEOMETRY_WINDOW`. Es una advertencia de ventana parcial, no una exigencia de que toda entrada inferior a 48 velas sea automáticamente inválida.

Fuente de implementación: [OperationalTrendCluster.ts — validación de velas, pivotes y ventana](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L179-L278) · [Entrada y ventana operacional](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L824-L885).

### 2.2 Vía estructural normal — `STRUCTURAL`

Para declarar una estructura ALCISTA, el cluster busca un máximo superior `HH` y un mínimo superior `HL` que funcione como nivel protegido. La estructura se invalida si el nivel protegido o su nivel efectivo posterior se rompe por los pivotes o por el precio actual.

Para una estructura BAJISTA aplica el criterio simétrico: mínimo inferior `LL`, máximo inferior `LH` y techo protegido intacto.

**Aclaración importante frente a M15:** la implementación M5 vigente no exige dos `HH` y dos `HL` para declarar la vía estructural normal. Exige al menos un extremo direccional y un nivel protegido válido, además de las verificaciones de integridad. No se debe trasladar a M5 el mínimo geométrico más exigente de `TacticalTrendCluster` M15.

Cuando no queda una estructura válida, M5 devuelve `LATERAL`. Si aparecen simultáneamente candidatos alcista y bajista, el cluster registra el conflicto y selecciona el que tenga el extremo más reciente cuando puede resolverlo; si no puede determinar una dirección dominante, conserva LATERAL.

Fuente: [Identificación estructural y nivel protegido](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L446-L540) · [Selección de candidato y resolución de conflicto](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L924-L962).

### 2.3 Vía temprana — `EARLY_TRANSITION`

Además de la vía estructural normal, M5 dispone de una vía `EARLY_TRANSITION`. Su objetivo es reconocer una transición direccional antes de que la progresión geométrica normal esté completamente establecida.

Esta vía necesita una combinación de:

- Un pivote de referencia que pueda mantenerse como nivel protegido.
- Un extremo posterior situado del lado correcto de ese nivel.
- Evidencia de ruptura estructural mediante BOS o CHOCH.
- Confirmación de flujo de `DirectionalCluster` o `ImpulseForceCluster`.
- Evidencia de una ruptura previa en sentido opuesto.

La confirmación de flujo puede proceder de `DirectionalCluster` en el lado esperado o de `ImpulseForceCluster` cuando el impulso, su estado de agotamiento y la microdirección son compatibles con la transición.

Una vez activa, la vía retenida incorpora histéresis: conserva la transición mientras permanezca el mismo pivote protegido y no aparezca evidencia contraria suficiente. No debe confundirse esta vía con una señal direccional libre ni con una autorización de entrada.

Fuente: [Confirmación de flujo y ruptura previa](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L383-L440) · [EARLY_TRANSITION y retención](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L542-L624) · [Uso de ambas vías](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L944-L1027).

## 3. Qué mide después de declarar la dirección

### 3.1 Fuerza

La fuerza se calcula con el último impulso de la dirección reconocida:

`force_score = 0.45 × displacement_score + 0.35 × body_directional_ratio + 0.20 × retained_move`.

- `displacement_score`: desplazamiento del último impulso normalizado por ATR.
- `body_directional_ratio`: proporción de cuerpos que avanzan en la dirección de la tendencia.
- `retained_move`: movimiento que permanece después del retroceso posterior al impulso.

| `force_score` | Clasificación |
|---:|---|
| `> 0.70` | **FUERTE** |
| `0.40–0.70` | **MODERADA** |
| `< 0.40` | **DEBIL** |

La fuerza expresa la calidad matemática del último impulso y cuánto movimiento conserva. **No es una probabilidad calibrada de continuación ni garantiza que la próxima vela avance en la misma dirección.**

Fuente: [Cálculo de fuerza](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L710-L750).

### 3.2 Agotamiento

El agotamiento compara los dos últimos impulsos y sus retrocesos. Evalúa la compresión del impulso reciente y la expansión relativa del retroceso. El score combina un 60 % de compresión y un 40 % de expansión del retroceso; para declarar agotamiento también deben satisfacerse los mínimos individuales configurados.

El agotamiento no significa que ya exista una tendencia contraria. Es una advertencia de deterioro de la tendencia vigente.

Fuente: [Cálculo de agotamiento](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L754-L820).

### 3.3 Edad y fase

`trend_age_candles` se calcula desde el origen geométrico de la estructura activa hasta la última vela analizada. No mide cuántas velas tardó el cluster en descubrirla ni constituye por sí solo una medición de retraso.

| Fase | Regla vigente |
|---|---|
| **INICIO** | La estructura tiene hasta dos impulsos desde su origen o una edad de hasta 20 velas M5. |
| **CONTINUACION** | Existe estructura direccional y ya no cumple el criterio de inicio ni el de agotamiento. |
| **AGOTAMIENTO** | Se activa la condición matemática de agotamiento. |

En estado LATERAL, el contrato mantiene `trend_phase = CONTINUACION` por compatibilidad y añade `TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE`. Ese valor no significa que el cluster haya confirmado una continuación lateral.

Fuente: [Edad, agotamiento, fase y salida](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L1044-L1166).

### 3.4 Memoria

La memoria M5 mantiene:

- Último timestamp procesado.
- Última dirección.
- Modo de entrada (`STRUCTURAL`, `EARLY_TRANSITION` o `NONE`).
- Clave del pivote protegido.
- Niveles que ya fueron rotos.

El Router conserva la memoria entre ciclos a través de `evaluateOperationalTrendCluster` y actualiza el estado con `nextMemory`. Por tanto, la histéresis no depende de recrear un cluster nuevo en cada ciclo cuando se utiliza la ruta stateful del Router.

La memoria es de proceso/RAM. No debe confundirse con persistencia durable tras reiniciar la aplicación.

Fuentes: [Contrato y creación de memoria](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L112-L143) · [Evaluación stateful](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts#L1196-L1205) · [Memoria conservada por el Router](./models/advanced/EURUSD_ClusterRouter.ts#L221-L234) · [Actualización de `nextMemory`](./models/advanced/EURUSD_ClusterRouter.ts#L575-L597).

## 4. Qué se observó en los registros M5

Se revisó la versión 3 de `01_PRUEBAS/trend_dir_state.json`, relacionando las observaciones M5 con los últimos estados H1 y M15 disponibles en el mismo instante o en uno anterior.

La muestra M5 comprende **720 registros**, desde el **18-12-2026 03:45 UTC** hasta el **22-12-2026 15:55 UTC**. La procedencia es mixta: **309 registros C5_LIVE y 411 MOTOR_REPLAY**.

### 4.1 Distribución de TREND M5

| Estado TREND M5 | Velas | Porcentaje del total |
|---|---:|---:|
| **ALCISTA** | 109 | 15,1 % |
| **BAJISTA** | 129 | 17,9 % |
| **LATERAL** | 376 | 52,2 % |
| **Sin dato** | 106 | 14,7 % |
| **Total** | **720** | **100 %** |

Hay 614 observaciones con estado TREND disponible. Dentro de ellas, 238 son direccionales: 109 ALCISTA y 129 BAJISTA. Los 106 registros sin dato se mantienen separados; no se reinterpretan como LATERAL.

### 4.2 Fuerza, fase y edad en estados direccionales

| Dirección | FUERTE | MODERADA | INICIO | CONTINUACION | AGOTAMIENTO |
|---|---:|---:|---:|---:|---:|
| **ALCISTA** | 84 | 25 | 84 | 18 | 7 |
| **BAJISTA** | 70 | 59 | 111 | 9 | 9 |
| **Total** | **154** | **84** | **195** | **27** | **16** |

En los 238 estados direccionales, la edad registrada varió entre 4 y 39 velas, con mediana de 20; el `force_score` estuvo entre 0,42 y 0,92, con mediana de 0,76. Estos valores son observaciones repetidas por vela, no 238 estructuras independientes.

El predominio de `INICIO` también debe leerse conforme al código: se asigna por el número de impulsos o por edad de la estructura. No demuestra que cada declaración coincidiera con el inicio exacto del desplazamiento del precio.

### 4.3 Distribución diaria

| Fecha UTC | Registros M5 | ALCISTA | BAJISTA | LATERAL | Sin dato |
|---|---:|---:|---:|---:|---:|
| **18 dic.** | 218 | 37 | 92 | 89 | 0 |
| **20 dic.** | 22 | 0 | 1 | 2 | 19 |
| **21 dic.** | 288 | 43 | 15 | 175 | 55 |
| **22 dic.** | 192 | 29 | 21 | 110 | 32 |

La cobertura no representa cuatro sesiones completas y homogéneas: incluye un período de fin de semana, registros replay y sesiones parciales. Las frecuencias describen la muestra disponible, no una proporción universal del comportamiento de EURUSD.

Fuente: [Estado agregado TREND/DIRECCIÓN](./01_PRUEBAS/trend_dir_state.json) · [Informe diario del 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md).

## 5. Relación de TREND M5 con los contextos H1 y M15

### 5.1 M5 según TREND H1

Cada registro M5 se relacionó con el último estado H1 disponible en ese momento. La tabla muestra que la estructura operacional M5 no es una copia del régimen macro.

| Contexto H1 | M5 ALCISTA | M5 BAJISTA | M5 LATERAL | M5 sin dato |
|---|---:|---:|---:|---:|
| **H1 ALCISTA** | 8 | 36 | 43 | 0 |
| **H1 BAJISTA** | 28 | 8 | 112 | 53 |
| **H1 LATERAL** | 73 | 85 | 221 | 53 |

En las observaciones con H1 LATERAL hubo **158 estados direccionales M5**: 73 ALCISTA y 85 BAJISTA. Por tanto, M5 sí reconoció movimientos geométricos propios mientras H1 no tenía una tendencia macro declarada.

Cuando H1 estaba definido, se observaron 64 estados M5 contrarios a H1 y 16 alineados. Esta muestra evidencia independencia descriptiva entre temporalidades; no demuestra que todos esos movimientos contrarios deban convertirse en operaciones.

### 5.2 M5 según TREND M15

| Contexto M15 | M5 ALCISTA | M5 BAJISTA | M5 LATERAL | M5 sin dato |
|---|---:|---:|---:|---:|
| **M15 ALCISTA** | 13 | 14 | 68 | 43 |
| **M15 LATERAL** | 96 | 89 | 235 | 33 |
| **M15 BAJISTA** | 0 | 26 | 73 | 30 |

De los 238 estados direccionales M5, **185 aparecieron mientras M15 estaba LATERAL**, 39 estuvieron alineados con una tendencia M15 del mismo sentido y 14 fueron contrarios a M15 ALCISTA.

Esto confirma que M5 puede reconocer una estructura operacional propia aun cuando M15 no haya confirmado una tendencia táctica. M15 puede aportar una referencia más estable, pero M5 no debe esperar a que M15 cambie de estado para describir correctamente su propia geometría.

Las cifras son descriptivas y dependen de la cobertura disponible. En particular, los registros M5 sin dato permanecen como tales y no deben convertirse en una dirección neutral inventada.

## 6. Tramos direccionales y recorrido del precio

Al agrupar estados M5 consecutivos por dirección y fecha se obtuvieron **25 tramos direccionales**: 10 terminaron con recorrido neto a favor de la dirección declarada, 12 terminaron en contra y 3 terminaron sin cambio neto entre el primer y el último cierre.

Al considerar solo los tramos de al menos ocho velas M5, aparecen nueve casos: seis terminaron a favor y tres en contra. La siguiente tabla muestra el recorrido neto desde el primer cierre del tramo hasta el último, además del recorrido favorable y adverso máximo desde ese primer cierre.

| Fecha y horario UTC | TREND M5 | Velas | Neto a favor de TREND | Favorable máx. | Adverso máx. |
|---|---|---:|---:|---:|---:|
| 18 dic. 03:45–04:50 | BAJISTA | 14 | +2,6 pips | 4,8 pips | 0,5 pips |
| 18 dic. 06:30–07:05 | ALCISTA | 8 | −5,4 pips | 1,0 pips | 7,7 pips |
| 18 dic. 08:20–09:45 | BAJISTA | 18 | −4,5 pips | 5,1 pips | 6,5 pips |
| 18 dic. 12:10–16:20 | BAJISTA | 51 | **+29,6 pips** | **43,3 pips** | **1,5 pips** |
| 18 dic. 16:25–18:35 | ALCISTA | 27 | +1,2 pips | 7,4 pips | 7,6 pips |
| 21 dic. 09:20–11:55 | ALCISTA | 32 | **+13,2 pips** | **17,1 pips** | **4,5 pips** |
| 22 dic. 08:45–10:15 | ALCISTA | 19 | +4,1 pips | 12,4 pips | 4,3 pips |
| 22 dic. 12:40–13:15 | BAJISTA | 8 | −5,0 pips | 5,9 pips | 5,5 pips |
| 22 dic. 14:20–15:00 | ALCISTA | 9 | **+6,4 pips** | 9,9 pips | 2,2 pips |

### 6.1 Los casos más significativos

**18-12-2026 — BAJISTA M5 durante 51 velas.** El precio terminó 29,6 pips a favor de la dirección declarada. El máximo avance favorable desde el primer cierre fue 43,3 pips y el adverso 1,5 pips. Durante 48 de las 51 velas M15 estuvo LATERAL y H1 permaneció LATERAL durante todo el tramo. Es una evidencia clara de que M5 puede reconocer una estructura operacional importante dentro de un contexto macro y táctico sin tendencia confirmada.

**21-12-2026 — ALCISTA M5 durante 32 velas.** El precio avanzó 13,2 pips a favor de M5. H1 estuvo BAJISTA durante las primeras 20 observaciones y LATERAL durante las 12 restantes; M15 permaneció LATERAL durante las 32. Es un ejemplo de una estructura alcista operacional dentro de un contexto inicialmente macro bajista.

**22-12-2026 — ALCISTA M5 durante 19 velas.** El precio terminó 4,1 pips a favor de la dirección, aunque el máximo avance favorable fue 12,4 pips. H1 permaneció LATERAL; M15 estuvo LATERAL durante 12 velas y ALCISTA durante siete. El precio realizó un desplazamiento favorable, pero no retuvo todo el recorrido al cierre del tramo.

También hubo declaraciones que no fueron respetadas por el recorrido neto. Por ejemplo, el 18-12-2026 una estructura ALCISTA de ocho velas terminó con −5,4 pips, y una estructura BAJISTA de 18 velas terminó con −4,5 pips. Esto confirma que dirección estructural, fuerza y continuidad posterior son conceptos distintos.

**Método de medición:** el recorrido neto compara el primer cierre y el último cierre del tramo, con signo favorable a la dirección de TREND. Los recorridos favorables y adversos máximos se calculan desde el primer cierre hasta los extremos de precio registrados durante el tramo. No son resultados de operaciones reales: no simulan una entrada después de la confirmación, ni incorporan spread, comisión, SL, TP o ejecución del broker.

## 7. Relación con las neuronas y los eventos

En las 720 observaciones M5 se encontraron **390 registros de estado** pertenecientes a N-01 a N-05. Su distribución fue:

| Neurona | Registros | START | PENDING | OFF | APPROVED |
|---|---:|---:|---:|---:|---:|
| **N-01 TrendContinua** | 5 | 1 | 2 | 1 | 1 |
| **N-02 Reversion** | 34 | 4 | 14 | 6 | 10 |
| **N-03 Pullback** | 179 | 24 | 118 | 23 | 14 |
| **N-04 Rebote** | 42 | 8 | 26 | 8 | 0 |
| **N-05 Ruptura** | 130 | 28 | 71 | 28 | 3 |
| **Total** | **390** | **65** | **231** | **66** | **28** |

El estado `APPROVED` de una neurona no equivale a una operación ejecutada. En los 28 registros, el resumen disponible consignó cinco veredictos aprobados por K2/total, trece rechazos posteriores y diez casos sin un veredicto explícito en el campo correspondiente. No se debe presentar este conjunto como 28 operaciones ganadoras ni como 28 ejecuciones.

Las condiciones de espera también muestran que las neuronas usan la referencia de tendencia según la especialidad del evento:

- **N-03 Pullback:** registró diez esperas `M15_TREND_AGAINST`. M15 participa como referencia táctica en esta especialidad.
- **N-04 Rebote:** registró ocho esperas `M5_TREND_ALIGNMENT`. M5 participa directamente en la validación de alineación para el rebote.
- **N-05 Ruptura:** registró 91 esperas `WALL_BREAK`. Su condición central observada está ligada a la ruptura del muro, no a sustituir el evento por una etiqueta Trend.

Esto respalda una regla de arquitectura: **TREND M5 ofrece una referencia estructural operacional, pero cada neurona conserva sus propias condiciones de evento.** No todas deben compartir un filtro tendencial universal. Un pullback, una ruptura, una reversión y un rebote no son el mismo setup.

## 8. Reparaciones justificadas y límites técnicos

### 8.1 Protección de contrato pendiente

El Router productivo llama a `evaluateOperationalTrendCluster` con `timeframe: M5`, `candleClosed: true` y el cierre de la última vela. Sin embargo, la validación interna de `processWithMemory` no comprueba explícitamente en tiempo de ejecución que `timeframe` sea M5 y que `candleClosed` sea exactamente `true`.

Por eso queda justificado un guard defensivo: rechazar el cálculo cuando el timeframe no sea M5 o la vela no esté cerrada, devolver `output: null` y conservar la memoria sin cambios. Deben añadirse pruebas para ambos casos.

El wrapper auxiliar `process` permite omitir `candleClosed` y lo convierte a `true` por defecto. Esa ruta no debe confundirse con una comprobación real de cierre. La ruta stateful utilizada por el Router sí entrega el valor explícitamente.

Esta reparación es de validación de entrada. No exige cambiar geometría, umbrales ni cálculos de fuerza o agotamiento. **No se ha aplicado ningún cambio de código como parte de esta documentación.**

### 8.2 Qué debe permanecer intacto

No hay evidencia suficiente en esta muestra para cambiar:

- La tolerancia geométrica de pivotes.
- La selección de `HH`, `HL`, `LH` y `LL`.
- Los niveles protegidos y sus condiciones de invalidación.
- La fórmula o los umbrales de fuerza.
- El cálculo de agotamiento.
- La vía `EARLY_TRANSITION` ni su histéresis.
- La ventana geométrica M5.
- La independencia descriptiva de TREND M5 frente a H1 y M15.

Los tramos que no avanzaron en la dirección declarada no demuestran por sí solos que la fórmula sea incorrecta. Para una reparación matemática mayor se necesita conocer el nivel protegido exacto y el momento en que el cluster declaró cada tendencia.

### 8.3 Información adicional necesaria para auditar continuidad y retraso

El registro histórico disponible conserva dirección, fase, fuerza, edad, agotamiento y OHLC. No conserva para cada observación el precio del nivel protegido (`last_protected_floor` o `last_protected_ceiling`) ni expone en el snapshot histórico si la declaración se produjo por modo `STRUCTURAL` o `EARLY_TRANSITION`.

Por eso es posible medir el desplazamiento del precio durante la etiqueta TREND, pero no certificar en cada tramo si el mercado respetó exactamente el HL/LH protegido ni atribuir un resultado a una de las dos vías de detección. Para la siguiente auditoría conviene registrar por snapshot el modo de candidato, el nivel protegido, el índice de origen, la edad y la primera vela en la que se confirmó la estructura. Esta es una necesidad de observabilidad; no una modificación aplicada.

## 9. Conclusión de la auditoría TREND M5

1. **TREND M5 sí identifica estructuras alcistas y bajistas propias.** No depende de que H1 o M15 declaren la misma dirección.
2. **Puede reconocer desplazamientos operacionales importantes dentro de H1 y M15 LATERAL.** El tramo bajista de 51 velas del 18-12-2026 y el alcista de 32 velas del 21-12-2026 lo demuestran en la muestra.
3. **Una declaración estructural no garantiza continuidad.** También se observaron tramos que terminaron en contra de la dirección, incluso cuando la fuerza registrada era FUERTE.
4. **La memoria stateful ya está conectada en la ruta vigente del Router.** El Router conserva `nextMemory`; no debe reiniciarse la memoria en cada ciclo.
5. **La mejora inmediata justificable es defensiva y de observabilidad.** Falta validar explícitamente `timeframe` y `candleClosed` dentro del cluster y registrar el modo y el nivel protegido para estudiar respeto y retraso con precisión.

### Regla de arquitectura

**H1 gobierna el régimen macro; M15 aporta la referencia táctica; M5 describe la estructura operacional y conserva la autoridad de ejecución.** Las neuronas utilizan estas referencias según la especialidad del evento. No se debe forzar a TREND M5 a convertirse en un detector macro ni a esperar que toda estructura M5 coincida con H1/M15.

## Conclusión de la lógica 03 — TREND M5

**TREND M5 es una especialidad geométrica operacional, no un filtro macro ni un disparador de entrada.** Su valor está en identificar estructuras propias, conservar sus niveles protegidos y describir cuándo el precio desarrolla o pierde esa estructura. M15 puede servir como guía superior cuando el mercado demuestra que respeta su tendencia; M5 continúa aportando la lectura operacional inmediata.

El trabajo pendiente no es reconstruir Trend M5 ni modificar sus fórmulas sin evidencia. Es cerrar la validación defensiva de entrada, mejorar la trazabilidad de sus niveles protegidos y seguir cruzando sus estructuras con H1, M15 y los eventos reales de las neuronas.

**TREND M5 — lógica operacional documentada.**

---

# Lógica de mercado 04 — DIRECCIÓN M15: flujo táctico dentro de un régimen H1 lateral

## 1. Qué significa

DIRECCIÓN M15 describe **hacia qué lado domina el desplazamiento reciente del precio**, con qué fuerza se desarrolla, qué eficiencia conserva el recorrido y si ese dominio está mostrando deterioro.

No responde a la misma pregunta que TREND M15:

- **TREND M15:** determina si el precio ha construido una estructura geométrica alcista o bajista mediante pivotes, progresiones HH/HL o LH/LL y un nivel protegido.
- **DIRECCIÓN M15:** mide el flujo direccional de las velas mediante +DI, -DI, ADX y Efficiency Ratio.
- **H1:** aporta el contexto macro y permite identificar si el mercado se encuentra en una tendencia definida o en lateralidad.
- **M5:** conserva la autoridad operacional.

La etiqueta **TREND M15 = LATERAL** significa que el cluster no ha confirmado una estructura tendencial bajo sus condiciones geométricas. No significa que el precio haya dejado de desplazarse ni que DIRECCIÓN deba quedar NEUTRAL.

De igual manera, **H1 = LATERAL** no bloquea el cálculo de DIRECCIÓN M15. El movimiento puede presentar tramos compradores y vendedores dentro del espacio macro delimitado por H1.

**Regla de interpretación:** TREND describe la estructura del recorrido; DIRECCIÓN describe el flujo que se está produciendo dentro de ese recorrido. Una divergencia entre ambas lecturas puede ser válida y debe explicarse mediante sus métricas y timestamps, no corregirse forzando consenso.

## 2. Cómo se produce DIRECCIÓN M15

### 2.1 Productor matemático

**Motor:** models/basic/DirectionalMovementEngineV1.ts  
**ID:** math_basic_directional_movement_v1  
**Capa:** C2 — motor matemático puro  
**Versión de código:** 1.0.0

El motor recibe la serie de velas que le entrega el Router y calcula exclusivamente:

- Dominancia direccional mediante Wilder +DI y -DI.
- Fuerza direccional mediante ADX.
- Persistencia/eficiencia del recorrido mediante Kaufman ER.
- Deterioro de la dominancia mediante la evolución de ADX, el spread entre DI y ER.

El productor no recibe timeframe, símbolo, régimen, tendencia, estructura, volumen ni el resultado de otros motores como entradas de sus fórmulas. Tampoco conserva estado externo entre llamadas. El contexto M15 se establece en la ruta que prepara y entrega las velas, no mediante una regla interna que cambie la matemática del motor.

### 2.2 Ventana M15 efectiva

WINDOW_CONFIG declara:

| Motor | M5 | M15 | H1 |
|---|---:|---:|---:|
| math_basic_directional_movement_v1 | 40 | 40 | 0 |

Para DIRECCIÓN M15:

- **Ventana:** 40 velas M15.
- **Tiempo nominal representado:** 10 horas.
- **Nueva observación:** cada cierre M15.
- **Motor:** el mismo productor utilizado para Dirección M5; no existe una fórmula matemática distinta para cada temporalidad.
- **H1:** no existe una salida de Dirección H1 en el contrato de DirectionOrchestrator.

La ventana de 40 velas no es una espera de 10 horas antes de comenzar a calcular. Es una ventana móvil: el motor recibe las últimas 40 velas disponibles y devuelve el cálculo del último cierre.

Con los parámetros actuales el motor necesita un mínimo de 31 velas:

max(14 + 14 + 3, 20 + 3 + 1) = 31.

Las 40 velas configuradas cumplen ese mínimo y dejan nueve observaciones adicionales. Si no hay al menos 31 velas válidas o la entrada no cumple las validaciones OHLC, el motor no fabrica una salida: devuelve null.

### 2.3 Entrega M15 desde C2/C3 y Router C4

El flujo del contexto MENOR utiliza la salida contextual M15 (caeResultMenor) y sus enrichedCandles. El Router C4:

1. Obtiene la última vela enriquecida M15.
2. Obtiene el timestamp y el cierre de esa vela.
3. Construye el identificador de snapshot M15 correspondiente.
4. Extrae el productor math_basic_directional_movement_v1.
5. Ejecuta TacticalDirectionCluster con timeframe M15, candleClosed = true, símbolo EURUSD, timestamp y precio del último cierre.

TacticalDirectionCluster tiene un único productor obligatorio: math_basic_directional_movement_v1. No necesita volver a leer las velas ni ejecutar el motor.

TREND M15 se ejecuta de forma separada dentro del mismo nivel MENOR. Ambos clusters reciben el contexto de la vela M15 cerrada, pero cada uno conserva su propia especialidad y su propio contrato.

### 2.4 TacticalDirectionCluster M15

**Archivo:** models/advanced/ENSAMBLE_MENOR/TacticalDirectionCluster.ts  
**Identificador de salida:** direction_cluster_m15

El cluster valida y organiza la metadata del motor. Comprueba:

- Identificador y versión del motor.
- Dirección, score y coherencia entre ambos.
- +DI y -DI.
- ADX y su clase.
- ER y su clase de persistencia.
- Estado de agotamiento.
- Cantidad de velas y ventana.
- Contexto M15, snapshot, timestamp, símbolo, precio y cierre de vela.

El cluster no vuelve a calcular DMI, ADX, ER, score ni agotamiento. Tampoco reconstruye estructura, lee niveles S/R, consulta TREND ni mezcla datos M5/M15 para fabricar una opinión conjunta.

Si la metadata del productor no cumple el contrato o el contexto no corresponde a una vela M15 cerrada, devuelve null. null significa que no existe una salida válida; no debe representarse visualmente como NEUTRAL.

La salida C4 conserva direction, directional_score, is_direction_clear, movimiento DI, fuerza ADX, persistencia ER y agotamiento, además de la procedencia del motor, ventana y advertencias de calidad.

### 2.5 Transporte a C5

DirectionOrchestrator recibe la salida M15 bajo tactical y la conserva separada de Dirección M5 y MicroDirección M5.

Para M15 expone las dimensiones analíticas:

- direction.
- directional_score.
- is_direction_clear.
- directional_movement.
- directional_strength.
- directional_persistence.
- directional_exhaustion.

El orquestador no calcula, no filtra, no transforma escalas, no cambia etiquetas, no compara con TREND para crear consenso y no decide BUY/SELL. Su salida pública organiza la metadata; no reemplaza la responsabilidad de C6.

El contexto completo recibido por C5 se conserva internamente para el ciclo actual y se sustituye en el siguiente. No constituye una memoria histórica de duración de estados.

---

## 3. Matemática real de DIRECCIÓN M15

Los parámetros por defecto encontrados en DirectionalMovementEngineV1 son:

| Parámetro | Valor | Función |
|---|---:|---|
| dmi_period | 14 | Suavizado Wilder de +DM, -DM y True Range. |
| adx_period | 14 | Suavizado de DX para obtener ADX. |
| er_period | 20 | Intervalos usados para Kaufman Efficiency Ratio. |
| neutral_score_threshold | 0,10 | Banda neutral de dominancia. |
| adx_weak_max | 20 | Límite superior de ADX WEAK. |
| adx_normal_max | 25 | Límite superior de ADX NORMAL. |
| er_low_max | 0,30 | Límite superior de ER LOW. |
| er_normal_max | 0,60 | Límite superior de ER NORMAL. |
| exhaustion_lookback_bars | 3 | Intervalos utilizados para evaluar deterioro. |
| exhaustion_min_relative_drop | 0,10 | Deterioro relativo mínimo del 10 %. |

El código identifica estos defaults como provisionales y no calibrados específicamente para EURUSD. Son los valores de implementación encontrados, no una validación empírica definitiva.

### 3.1 DMI: dominancia compradora y vendedora

Para cada vela respecto a la anterior:

- upMove = high_actual - high_anterior.
- downMove = low_anterior - low_actual.
- +DM conserva upMove solamente si es positivo y mayor que downMove; en otro caso es cero.
- -DM conserva downMove solamente si es positivo y mayor que upMove; en otro caso es cero.

Los movimientos positivos y negativos son excluyentes para cada intervalo.

True Range utiliza el mayor de:

- high_actual - low_actual.
- Distancia absoluta entre el máximo actual y el cierre anterior.
- Distancia absoluta entre el mínimo actual y el cierre anterior.

Después se aplica el suavizado Wilder de 14 períodos a +DM, -DM y True Range:

+DI = 100 × suavizado(+DM) / suavizado(TR)

-DI = 100 × suavizado(-DM) / suavizado(TR)

La dominancia procede de la relación entre +DI y -DI. No procede de TREND ni del régimen H1.

### 3.2 ADX: fuerza, no dirección

El motor calcula:

DX = 100 × abs(+DI - -DI) / (+DI + -DI)

El primer ADX se inicializa con la media de los primeros 14 valores DX válidos. Después aplica suavizado Wilder de 14 períodos.

| ADX | Clase |
|---:|---|
| Menor que 20 | WEAK |
| Desde 20 y menor que 25 | NORMAL |
| 25 o superior | STRONG |

ADX describe la fuerza del movimiento direccional. No decide si domina BULL o BEAR. Un ADX STRONG no demuestra por sí solo que el desplazamiento sea eficiente ni que vaya a continuar.

### 3.3 ER: eficiencia y persistencia

Kaufman Efficiency Ratio compara el desplazamiento neto con el recorrido acumulado de los cierres en 20 intervalos:

ER = abs(cierre_actual - cierre_20_intervalos_atrás) / suma de cambios absolutos de los cierres

| ER | Clase |
|---:|---|
| Menor que 0,30 | LOW |
| Desde 0,30 y menor que 0,60 | NORMAL |
| 0,60 o superior | HIGH |

ER bajo indica que el camino recorrido fue poco eficiente frente al desplazamiento neto. Puede aparecer cuando el precio alterna avances y retrocesos, aunque exista dominancia relativa de un lado.

ER no identifica estructura HH/HL/LH/LL y tampoco determina si el mercado está en un rango H1.

### 3.4 directional_score y etiquetas

La puntuación firmada es:

directional_score = (+DI - -DI) / (+DI + -DI)

La clasificación utiliza la banda neutral ±0,10:

| Condición | Salida |
|---|---|
| directional_score > +0,10 | BULL |
| -0,10 <= directional_score <= +0,10 | NEUTRAL |
| directional_score < -0,10 | BEAR |

BULL y BEAR describen dominancia direccional dentro de la ventana. NEUTRAL significa que el score se encuentra dentro de la banda; no significa ausencia total de desplazamiento, falta de velas ni régimen lateral identificado.

### 3.5 Claridad: una dimensión distinta de la etiqueta

is_direction_clear es verdadero únicamente cuando:

1. La dirección no es NEUTRAL.
2. La clase ER no es LOW.

Esto permite una salida válida como:

- direction = BULL y is_direction_clear = false.
- direction = BEAR y is_direction_clear = false.

En ese caso el motor sí identifica un lado dominante por DI, pero el recorrido no cumple la condición de eficiencia/persistencia para llamarlo claro.

ADX no forma parte de esta regla. Por eso puede coexistir ADX STRONG con is_direction_clear = false cuando ER permanece LOW.

### 3.6 Agotamiento direccional

El motor compara el último punto con el punto de referencia de tres intervalos anteriores. Analiza:

- Caída relativa de ADX.
- Número de pasos descendentes de ADX dentro de los tres intervalos.
- Variación del spread absoluto entre +DI y -DI.
- Caída relativa de ER.
- Conservación del mismo signo de dominancia DI durante la comparación.

La condición de descenso sostenido requiere al menos dos descensos de ADX de los tres intervalos y una caída relativa de ADX de al menos 10 %.

- NORMAL: no se cumplen los requisitos de deterioro.
- INICIO_AGOTAMIENTO: se conserva el mismo lado, cae ADX de forma sostenida y se deteriora el spread DI o ER.
- AGOTAMIENTO: se conserva el mismo lado, cae ADX de forma sostenida y se deterioran tanto el spread DI como ER.

Este agotamiento pertenece a DIRECCIÓN. No equivale al agotamiento estructural de TREND M15 ni al agotamiento del impulso calculado por Trigger.

### 3.7 Confianza y calibración

El campo genérico confidence del contrato IModel se fija en cero por compatibilidad. El motor declara confidence_semantics = NOT_CALCULATED_NO_PROBABILITY.

Por tanto:

- directional_score no es probabilidad.
- ADX no es probabilidad.
- ER no es probabilidad.
- is_direction_clear no es una probabilidad de acierto.
- La etiqueta BULL/BEAR no es una orden ni una autorización de entrada.

---

## 4. Qué hace DIRECCIÓN M15 dentro del mercado lateral

### 4.1 No existe una fórmula especial para H1 LATERAL

El motor no recibe el régimen H1, la etiqueta TREND M15 ni la posición del precio entre el techo y el piso macro. Tampoco tiene una rama que cambie los períodos o umbrales cuando H1 se encuentra LATERAL.

Por tanto, DIRECCIÓN M15 calcula el mismo DMI/ADX/ER tanto cuando H1 presenta una tendencia definida como cuando H1 permanece lateral.

La adaptación al entorno lateral se realiza en la interpretación del conjunto:

- H1 identifica el régimen macro.
- TREND M15 indica si existe una estructura táctica confirmada.
- DIRECCIÓN M15 mide el flujo comprador o vendedor que está ocurriendo dentro de ese entorno.
- STRUCTURE M15 aporta la referencia de los muros tácticos y el espacio disponible.

No debe exigirse a DIRECCIÓN que se convierta en un detector de canales. Tampoco debe forzarse a NEUTRAL porque TREND M15 o H1 estén LATERAL.

### 4.2 Distribución observada en la muestra M15

La fuente de estado utilizada fue 01_PRUEBAS/trend_dir_state.json.

| Concepto | Resultado |
|---|---:|
| Velas M15 registradas | 406 |
| Intervalo | 16-12-2026 10:30 UTC a 22-12-2026 15:45 UTC |
| C5_LIVE | 164 |
| MOTOR_REPLAY | 242 |
| DIRECCIÓN válida | 350 |
| DIRECCIÓN sin dato válido | 56 |

Los 56 casos sin Dirección no son NEUTRAL. Corresponden a registros C5_LIVE: 32 del 16 de diciembre y 24 del 17 de diciembre. Deben conservarse como ausencia de metadata.

Sobre las 350 observaciones válidas:

| Dirección M15 | Registros | Porcentaje |
|---|---:|---:|
| BULL | 134 | 38,3 % |
| BEAR | 114 | 32,6 % |
| NEUTRAL | 102 | 29,1 % |
| **Total** | **350** | **100 %** |

La distribución muestra que el motor no permanece fijado en un lado. Reconoce movimientos BULL, BEAR y NEUTRAL dentro del período observado.

### 4.3 Fuerza, persistencia y claridad en la misma muestra

| Dimensión | Estado | Registros | Porcentaje |
|---|---|---:|---:|
| ADX | STRONG | 187 | 53,4 % |
| ADX | NORMAL | 58 | 16,6 % |
| ADX | WEAK | 105 | 30,0 % |
| ER | LOW | 246 | 70,3 % |
| ER | NORMAL | 100 | 28,6 % |
| ER | HIGH | 4 | 1,1 % |
| Claridad | true | 95 | 27,1 % |
| Claridad | false | 255 | 72,9 % |

El hallazgo más importante es la combinación de ADX y ER:

- ADX aparece STRONG en más de la mitad de las observaciones válidas.
- ER aparece LOW en el 70,3 %.
- Solo el 27,1 % cumple el criterio is_direction_clear.

Esto no demuestra un fallo del motor. Indica que, durante esta muestra, la fuerza medida por ADX coexistió frecuentemente con recorridos poco eficientes según ER. Por eso la etiqueta de lado puede existir sin que el motor declare claridad.

### 4.4 DIRECCIÓN cuando TREND M15 está LATERAL

En 229 observaciones TREND M15 fue LATERAL. De ellas, 203 tenían metadata válida de DIRECCIÓN:

| DIRECCIÓN con TREND M15 LATERAL | Registros |
|---|---:|
| BULL | 76 |
| BEAR | 85 |
| NEUTRAL | 42 |
| **Total válido** | **203** |

En otras palabras, 161 de las 203 observaciones válidas (79,3 %) mostraron BULL o BEAR mientras TREND M15 seguía LATERAL.

Dentro de ese mismo grupo:

- ADX STRONG: 120 de 203.
- ER LOW: 144 de 203.
- is_direction_clear = true: 55 de 203.

Esta es la evidencia principal de la separación entre los dos pilares: el cluster geométrico puede seguir sin confirmar una tendencia M15 mientras DIRECCIÓN reconoce dominancia compradora o vendedora en el desplazamiento reciente.

No se debe interpretar el 79,3 % como porcentaje de señales operables. Es la frecuencia con la que DIRECCIÓN emitió un lado BULL/BEAR dentro de las observaciones que TREND clasificó como LATERAL.

### 4.5 DIRECCIÓN cuando H1 está LATERAL

Al relacionar cada vela M15 con el último estado H1 disponible, se encontraron 166 observaciones M15 bajo H1 LATERAL. En 150 había metadata válida de DIRECCIÓN:

| DIRECCIÓN M15 con H1 LATERAL | Registros |
|---|---:|
| BULL | 47 |
| BEAR | 68 |
| NEUTRAL | 35 |
| Sin dato | 16 |
| **Total** | **166** |

Entre las 150 observaciones válidas, 115 fueron BULL o BEAR (76,7 %). Por tanto, la lateralidad macro no eliminó la presencia de movimientos direccionales tácticos en la muestra.

Dentro de esas 150 observaciones válidas, ER LOW apareció 97 veces y ADX STRONG 86 veces. La lectura vuelve a mostrar que pueden existir tramos con dominancia direccional dentro de un contexto macro lateral sin que ello implique una tendencia macro confirmada.

---

## 5. Relación observada con TREND M15

La comparación entre ambos pilares debe hacerse conservando la diferencia de función:

| TREND M15 | DIRECCIÓN M15 | Lectura |
|---|---|---|
| ALCISTA | BULL | El flujo reciente acompaña la estructura alcista. |
| ALCISTA | BEAR | Puede existir presión vendedora o retroceso dentro de la estructura alcista. |
| ALCISTA | NEUTRAL | La estructura permanece, pero la dominancia DI está dentro de la banda neutral. |
| BAJISTA | BEAR | El flujo reciente acompaña la estructura bajista. |
| BAJISTA | BULL | Puede existir presión compradora o retroceso dentro de la estructura bajista. |
| BAJISTA | NEUTRAL | La estructura permanece, pero no hay dominancia DI suficiente para salir de la banda. |
| LATERAL | BULL | Existe desplazamiento comprador sin estructura alcista M15 confirmada. |
| LATERAL | BEAR | Existe desplazamiento vendedor sin estructura bajista M15 confirmada. |
| LATERAL | NEUTRAL | El score no supera los límites de dominancia. |

### 5.1 Comparación de observaciones direccionales

Se encontraron 147 observaciones donde TREND M15 era ALCISTA o BAJISTA y DIRECCIÓN tenía metadata válida:

| Relación | Registros | Porcentaje |
|---|---:|---:|
| Mismo lado | 77 | 52,4 % |
| DIRECCIÓN NEUTRAL | 60 | 40,8 % |
| Lado contrario | 10 | 6,8 % |
| **Total** | **147** | **100 %** |

Cuando DIRECCIÓN emitió BULL o BEAR, coincidió con el lado de TREND en 77 de 87 casos (88,5 %). Este porcentaje es condicional: excluye los 60 estados NEUTRAL y no debe presentarse como alineación sobre las 147 observaciones totales.

La procedencia también limita la conclusión:

| Procedencia | Comparaciones | Mismo lado | Contrario | DIRECCIÓN NEUTRAL |
|---|---:|---:|---:|---:|
| C5_LIVE | 21 | 8 | 2 | 11 |
| MOTOR_REPLAY | 126 | 69 | 8 | 49 |
| **Total** | **147** | **77** | **10** | **60** |

La cobertura C5_LIVE con TREND direccional es de solo 21 comparaciones. Por tanto, la relación combinada describe la muestra completa, pero no constituye por sí sola una validación suficiente del comportamiento operativo en vivo.

### 5.2 Ejemplo C5_LIVE: DIRECCIÓN se adelanta a TREND — 22-12-2026

El tramo M15 de las 08:00 a las 10:15 UTC ofrece un caso directo de cómo se comportan los dos pilares dentro de un H1 que permaneció LATERAL durante las 16 velas H1 registradas ese día.

- A las 08:00, DIRECCIÓN M15 pasó a BULL con score +0,16, ADX 36 (STRONG) y ER 0,21 (LOW). La etiqueta era BULL, pero is_direction_clear todavía era false.
- A las 08:15, el score llegó a +0,34, ER a 0,32 y DIRECCIÓN pasó a claridad verdadera.
- TREND M15 permaneció LATERAL desde las 08:00 hasta las 09:30.
- A las 09:45, TREND M15 pasó a ALCISTA y DIRECCIÓN continuó BULL.
- DIRECCIÓN conservó BULL hasta las 10:15; en ese cierre ER cayó a 0,15 y la claridad volvió a false.
- A las 10:30, DIRECCIÓN pasó a NEUTRAL y TREND M15 también volvió a LATERAL.

Entre la apertura de la primera vela del tramo y el cierre de la última hasta las 10:15, el desplazamiento observado fue aproximadamente +15,1 pips. Esto es un recorrido de precio del intervalo, no el resultado de una operación simulada.

El caso muestra que DIRECCIÓN pudo reconocer el flujo comprador antes de que TREND confirmara la estructura geométrica. También muestra que la claridad puede deteriorarse antes de que el estado estructural cambie.

### 5.3 Ejemplo C5_LIVE: cambios cercanos a los límites — 22-12-2026

En el tramo de las 12:45 a las 14:30 UTC se observa un comportamiento diferente:

- DIRECCIÓN pasó a BEAR con score -0,12 y ADX WEAK.
- En la siguiente secuencia el score pasó a -0,15 y después cruzó a BULL con +0,16.
- Durante esos estados ADX permaneció WEAK y ER LOW; is_direction_clear permaneció false.
- A las 13:30, TREND M15 mostró BAJISTA mientras DIRECCIÓN seguía BULL con ADX WEAK y ER 0,04.
- A las 13:45, DIRECCIÓN volvió a NEUTRAL y TREND volvió a LATERAL.

Este tramo no debe interpretarse como una sucesión de tendencias tácticas confirmadas. Es un ejemplo de etiquetas direccionales cercanas al umbral dentro de un mercado lateral, con fuerza ADX débil y baja eficiencia ER. La etiqueta BULL/BEAR sigue describiendo la dominancia calculada, pero la condición de claridad indica que el recorrido no cumple la persistencia requerida.

---

## 6. Reactividad y cambio de estado

### 6.1 Qué hace que cambie DIRECCIÓN

Cada nueva vela M15 cerrada actualiza la ventana móvil. El motor vuelve a calcular DMI, ADX, ER, score y agotamiento a partir de las velas recibidas.

La etiqueta cambia cuando directional_score cruza los límites +0,10 o -0,10. No existe en TacticalDirectionCluster una espera obligatoria de dos o tres cierres para aceptar BULL, BEAR o NEUTRAL.

DMI y ADX tienen suavizado Wilder y ER utiliza 20 intervalos. Esos cálculos suavizan las mediciones dentro de la ventana, pero **no constituyen memoria persistente entre ciclos**. El cluster es puro y no conserva una dirección anterior para bloquear el cambio.

En la muestra se identificaron tres cambios directos BULL↔BEAR entre cierres M15 consecutivos con metadata válida. La mayoría de las transiciones de lado pasaron por NEUTRAL. Esto describe el comportamiento de la muestra; no garantiza que nunca aparezca una transición directa en otro período.

### 6.2 Relación con el desplazamiento previo

Se comparó directional_score con el desplazamiento de precio que ya había ocurrido durante ventanas anteriores de C5_LIVE contiguas. La correlación de Pearson se calculó entre el score de la vela final y close_actual - close_de_hace_n_velas.

| Desplazamiento previo | Horizonte | Correlación | Observaciones live contiguas |
|---|---|---:|---:|
| 1 vela | 15 min | 0,253 | 102 |
| 2 velas | 30 min | 0,411 | 96 |
| 4 velas | 1 hora | 0,551 | 84 |
| 6 velas | 1 h 30 min | 0,611 | 75 |
| 8 velas | 2 horas | 0,605 | 67 |
| 10 velas | 2 h 30 min | 0,572 | 59 |
| 14 velas | 3 h 30 min | 0,263 | 47 |

La asociación más alta de esta muestra aparece entre seis y ocho velas M15, aproximadamente entre una hora y una hora y media. La correlación disminuye al ampliar el horizonte a catorce velas.

Estos valores describen relación con desplazamientos pasados. **No son precisión predictiva, no miden el movimiento futuro y no prueban rentabilidad.** La muestra live disponible también es limitada.

---

## 7. Puntos de auditoría que deben permanecer visibles

### [ESTRUCTURAL] 1. DIRECCIÓN no recibe el régimen H1 ni TREND M15

El motor no utiliza esas etiquetas como entradas. Esto es coherente con su responsabilidad: calcula movimiento direccional y no clasifica el régimen macro ni la estructura geométrica. La lateralidad se interpreta junto con las salidas independientes de H1, TREND M15 y STRUCTURE M15.

### [UMBRAL] 2. Banda neutral ±0,10

Se identificaron 93 de las 350 observaciones válidas con score a una distancia máxima de 0,05 del límite neutral ±0,10.

Esos valores merecen seguimiento porque pequeñas variaciones del score pueden cambiar la etiqueta. En el grupo donde TREND M15 estaba LATERAL, 42 de las 203 observaciones válidas quedaron dentro de esa misma proximidad al umbral.

No existe evidencia suficiente en esta muestra para cambiar la banda. El dato justifica observar las transiciones y conservar el score exacto, no modificar automáticamente el umbral.

### [PESO] 3. ADX STRONG no equivale a persistencia alta

La muestra contiene numerosos casos ADX STRONG con ER LOW. ADX mide fuerza del movimiento direccional; ER mide eficiencia del recorrido. Son dimensiones diferentes y no deben fusionarse en una interpretación única de fuerza.

La condición is_direction_clear utiliza ER, no ADX. Por eso una salida BULL o BEAR puede convivir con ADX STRONG y claridad false.

### [LATENTE] 4. Diagnósticos y parámetros no llegan completos a la salida pública C4/C5

El motor produce diagnostics y parameter_values, además de sus métricas principales. TacticalDirectionCluster valida la metadata, pero su contrato público no expone el objeto completo de diagnósticos internos ni los parámetros efectivos.

DirectionOrchestrator selecciona las dimensiones analíticas M15 y deja fuera del bloque público source, data_quality, ventana, versión y contexto completo del cluster. La salida completa queda dentro del orquestador durante el ciclo actual, pero se reemplaza en la siguiente llamada.

Por eso la Caja Negra debe conservar la predicción cruda del motor o una traza equivalente, además de la salida consolidada. Si solo se guarda trend_dir_state.json, no se puede reconstruir todo el motivo interno de cada diagnóstico de agotamiento ni verificar todos los parámetros efectivos por snapshot.

### [COBERTURA] 5. Separar C5_LIVE de MOTOR_REPLAY

La muestra contiene 242 observaciones MOTOR_REPLAY y 108 observaciones C5_LIVE con Dirección válida. Los 56 registros sin Dirección también deben permanecer como faltantes, nunca transformarse en NEUTRAL.

La comparación de TREND y DIRECCIÓN combina live y replay; por eso sus porcentajes globales no son una validación puramente operativa. La cobertura C5_LIVE de comparaciones con TREND direccional es reducida y debe ampliarse para evaluar estabilidad en producción.

### [CALIBRACIÓN] 6. Defaults provisionales

Los períodos 14/14/20, la banda ±0,10, los cortes ADX/ER y el deterioro mínimo del 10 % aparecen en el código como defaults provisionales. No deben describirse como umbrales calibrados para EURUSD ni como valores estadísticamente optimizados.

### [SEMÁNTICA] 7. No confundir etiqueta, claridad y ausencia de metadata

- BULL/BEAR: existe dominancia DI fuera de la banda neutral.
- is_direction_clear = false: el lado está identificado, pero ER está LOW o la etiqueta es NEUTRAL.
- NEUTRAL: el score cae dentro de ±0,10.
- null / NO_DATA: no hay salida válida disponible.

Estas cuatro situaciones no son intercambiables.

---

## 8. Qué debe conservar la Caja Negra para estudiar DIRECCIÓN M15

Para poder explicar por qué cambió la etiqueta o la claridad, cada cierre M15 debe conservar:

**Identidad del análisis**
- snapshotId.
- Timestamp exacto de la vela M15 cerrada.
- timeframe = M15 y candleClosed = true.
- Procedencia C5_LIVE o MOTOR_REPLAY.
- Versión del motor.
- Velas procesadas y ventana efectiva.

**Movimiento direccional**
- plus_di y minus_di.
- directional_score y direction.
- is_direction_clear.
- ADX y clase.
- ER y clase.
- directional_exhaustion.state.

**Diagnóstico y configuración del productor**
- diagnostics.adx_reference.
- diagnostics.adx_relative_drop.
- diagnostics.adx_down_steps.
- diagnostics.di_spread_reference y di_spread_current.
- diagnostics.di_spread_relative_drop.
- diagnostics.er_reference, er_current y er_relative_drop.
- diagnostics.same_directional_dominance.
- Parámetros efectivos aplicados al motor.
- Advertencias y estado de calibración.

**Contexto paralelo**
- TREND M15 y sus pivotes/límites protegidos.
- Estado del régimen H1 en el mismo instante o en el último cierre H1 disponible.
- STRUCTURE M15 y los muros relevantes, cuando se estudie la interacción con niveles.
- Timestamp y procedencia de cada contexto.

La comparación debe utilizar cierres M15 contiguos, sin mezclar snapshots. Los faltantes deben conservarse como faltantes; nunca deben rellenarse con NEUTRAL ni con valores inventados.

---

## 9. Conclusión de la lógica 04 — DIRECCIÓN M15

1. **DIRECCIÓN M15 mide flujo, no estructura ni régimen.** Utiliza DMI, ADX, ER y un diagnóstico de agotamiento independiente.
2. **Su ventana configurada es de 40 velas M15**, aproximadamente diez horas. Calcula una observación nueva en cada cierre M15 y no requiere esperar otras 40 velas después de cada cambio.
3. **Puede emitir BULL o BEAR mientras H1 o TREND M15 están LATERAL.** Esto es coherente con que existan desplazamientos tácticos dentro de una estructura macro o táctica que todavía no confirma tendencia.
4. **La etiqueta direccional no garantiza claridad.** ER LOW aparece en el 70,3 % de las observaciones válidas de la muestra; por eso la salida puede mostrar BULL/BEAR con is_direction_clear = false.
5. **ADX y ER no son intercambiables.** La fuerza ADX puede ser STRONG mientras el recorrido es poco eficiente según ER.
6. **DIRECCIÓN puede adelantarse a TREND M15.** El tramo C5_LIVE del 22 de diciembre muestra BULL antes de la confirmación geométrica ALCISTA de TREND M15.
7. **También puede oscilar cerca de la banda neutral.** En el tramo de las 12:45–14:30 UTC del mismo día aparecieron etiquetas BEAR/BULL con ADX WEAK, ER LOW y claridad falsa. El score debe interpretarse junto con las otras dimensiones.
8. **La evidencia live todavía es limitada frente al replay.** Los porcentajes combinados son descriptivos y no certifican por sí solos la estabilidad ni la calibración del motor.

### Regla de arquitectura

**H1 gobierna el régimen macro; TREND M15 describe la estructura táctica; DIRECCIÓN M15 describe la dominancia del movimiento táctico; M5 conserva la autoridad operacional.** La lateralidad no obliga a DIRECCIÓN a emitir NEUTRAL y una etiqueta BULL/BEAR no convierte por sí sola el movimiento en una tendencia estructural ni en una orden de operación.

Con la evidencia examinada no se justifica reconstruir el motor ni cambiar sus parámetros. El trabajo de validación debe centrarse en conservar la metadata completa, separar live de replay y comparar nuevas secuencias de DIRECCIÓN M15 con el comportamiento de TREND M15 y el régimen H1.

---

## 10. Código y registros de referencia

- [DirectionalMovementEngineV1 — productor matemático](./models/basic/DirectionalMovementEngineV1.ts)
- [TacticalDirectionCluster — consumidor DIRECCIÓN M15](./models/advanced/ENSAMBLE_MENOR/TacticalDirectionCluster.ts)
- [TacticalTrendCluster — estructura TREND M15](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts)
- [WINDOW_CONFIG y preparación de ventanas](./context/EURUSD_CAE_C2_C3.ts)
- [EURUSD_ClusterRouter — ejecución C4 MENOR M15](./models/advanced/EURUSD_ClusterRouter.ts)
- [DirectionOrchestrator — transporte de Dirección M15/M5](./models/combined/DirectionOrchestrator.ts)
- [EURUSD_OrquestadorRouter — salida C5](./models/combined/EURUSD_OrquestadorRouter.ts)
- [Estado agregado TREND/DIRECCIÓN](./01_PRUEBAS/trend_dir_state.json)
- [Informe TREND/DIRECCIÓN del 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md)
- [Informe de análisis y línea base de DIRECCIÓN M15](./README_INFORME_DIRECCION_15_5_miecro.md)

**Nota de alcance:** esta lógica documenta el comportamiento visible en los archivos y registros citados. No modifica motores, clusters, umbrales ni contratos; tampoco representa una validación de rentabilidad o una orden de reparación.
