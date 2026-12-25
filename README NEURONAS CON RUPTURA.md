# README — NEURONAS CON RUPTURA

## 1. Propósito del documento

Este documento registra la decisión arquitectónica de incorporar en cada neurona de estrategia una **sección interna e independiente de evaluación de ruptura, alcance y continuidad posterior al evento**.

La finalidad es que la neurona no se limite a detectar y aprobar su evento. Después de producir su resultado original, debe evaluar —desde la identidad, la causa y la evidencia de ese mismo evento— qué expansión adicional puede sostener el movimiento, con qué fuerza, persistencia y velocidad, y si existe posibilidad de que continúe, se desacelere, se vuelva ruidoso, se detenga o rebote al encontrar una barrera.

No se trata de medir principalmente la distancia hasta el muro ni de adivinar un precio futuro. Se trata de estimar el potencial realista del movimiento y contrastarlo con los obstáculos que encuentre.

**Este README documenta la decisión y el alcance. No implementa código ni modifica la lógica actual de las neuronas.**

## 2. Decisión arquitectónica adoptada

Cada neurona tendrá su propia evaluación posterior al evento, dentro de su propio archivo TypeScript.

El orden conceptual será:

1. **Etapa A — Evento original:** la neurona ejecuta su lógica actual de detección, validación y aprobación sin alteraciones.
2. **Etapa B — Evaluación contextual de ruptura:** una sección separada recibe el resultado del evento ya producido y evalúa su capacidad de recorrido, ruptura y continuidad.
3. **Resultado trazable:** ambos resultados permanecen diferenciados. Debe poder saberse que el evento original fue aprobado y, por separado, qué concluyó la evaluación posterior sobre su viabilidad frente al muro y su potencial de continuación.

La nueva etapa no debe reescribir retrospectivamente la detección del evento ni cambiar por debajo sus criterios originales.

## 3. Por qué la evaluación debe pertenecer a cada neurona

Cada neurona representa un fenómeno distinto y conserva información causal que explica por qué aprobó su evento.

Esa información es relevante para estimar lo que puede ocurrir después:

- qué fenómeno originó el movimiento;
- en qué fase se encuentra el evento;
- qué evidencia permitió aprobarlo;
- cuánto recorrido ha consumido desde su detección;
- qué fuerza o persistencia conserva;
- qué condiciones podrían invalidar la continuidad;
- cuánto retroceso puede tolerar su tesis;
- si todavía existe una oportunidad operable o el movimiento ya está extendido.

Un evaluador genérico que recibe únicamente el contexto agregado de Trigger, estructura y mercado no necesariamente conoce esa causa. Puede medir el impulso actual, pero no interpretar con la misma precisión qué significa ese impulso para cada evento ni cuánto potencial de expansión conserva desde su origen.

Por eso la evaluación debe ser **específica de la neurona y de su evento**, aunque posteriormente pueda compartir herramientas matemáticas comunes. Los criterios de interpretación, tolerancias y umbrales no deben uniformarse sin validación.

## 4. Qué debe evaluar la nueva sección

La evaluación contextual deberá cubrir, como mínimo, estas preguntas:

### 4.1 Potencial de expansión del movimiento

La variable principal es **hasta dónde podría extenderse el movimiento desde su estado actual**, según la evidencia disponible. No es una medición de distancia al muro.

- ¿Qué expansión adicional es razonable dadas la fuerza, inercia, velocidad y persistencia actuales?
- ¿El movimiento conserva impulso para prolongarse durante más velas o está consumiendo rápidamente su energía?
- ¿Es probable una continuación rápida, una continuación lenta y ruidosa, una pausa, una pérdida de eficiencia o un agotamiento?
- ¿Qué parte del potencial del impulso ya fue consumida y qué capacidad residual permanece?
- ¿La expansión estimada es amplia, moderada, reducida o no evaluable con los datos disponibles?

La salida debe expresar una posibilidad condicionada y su calidad de evidencia, no una predicción exacta ni una promesa de recorrido. Cuando sea técnicamente defendible, deberá representar un rango o escenarios, no un único número presentado como certeza.

### 4.2 Respuesta del movimiento frente a un muro

El muro es un obstáculo que puede limitar, absorber o rechazar la expansión estimada; no es la variable principal que define el potencial del movimiento.

Cuando la trayectoria del evento encuentre una barrera, la evaluación debe determinar si la fuerza y la persistencia disponibles podrían sostener el paso por toda la zona y permitir aceptación posterior, o si la evidencia favorece una pérdida de impulso, rechazo, rebote o recuperación del nivel. Debe distinguir ruptura marginal de superación efectiva de la barrera.

La evaluación no debe convertir la distancia al muro en sustituto de la estimación de expansión.

Debe estimar si el evento dispone de capacidad para superar el límite lejano de la zona, considerando la fuerza disponible y la calidad del obstáculo.

### 4.3 Expansión y continuidad después de la ruptura

La pregunta principal no termina en si el precio puede cruzar el muro.

También debe estimarse si, después de atravesarlo, conserva condiciones para continuar y expandirse más allá de la zona:

- persistencia del desplazamiento;
- fuerza e impulso remanentes;
- eficiencia del recorrido;
- continuidad de cierres y aceptación del precio;
- agotamiento o desaceleración;
- espacio estructural posterior;
- riesgo de ruptura fallida, rechazo o recuperación del muro.

Una ruptura sin capacidad de continuación puede no ofrecer una oportunidad suficiente para la estrategia que originó el evento.

### 4.4 Retrocesos compatibles con continuidad

La evaluación no debe asumir que una continuación exige un movimiento lineal sin retrocesos.

Debe diferenciar entre:

- retroceso normal que conserva la tesis del evento;
- retroceso profundo que reduce el margen de continuación;
- pérdida de un nivel que invalida la tesis;
- rechazo del muro y retorno al rango;
- ruptura, retroceso de prueba y posible reanudación.

La tolerancia concreta depende del fenómeno que evalúa cada neurona. No se establece aquí un porcentaje universal.

### 4.5 Oportunidad tardía

Debe determinar si el movimiento ya consumió una parte excesiva de su recorrido potencial antes de que la operación pueda ejecutarse.

La evaluación debe contemplar edad del evento, desplazamiento desde su origen, recorrido restante, extensión respecto al impulso y deterioro de fuerza. Un evento puede seguir siendo técnicamente válido y, aun así, haber dejado de ofrecer una entrada con recorrido suficiente.



### 4.6 Diferencia entre gatillo inmediato, expansión y seguimiento del evento

La revisión del código confirma que NEXUS ya separa varias escalas de análisis. No debe ampliarse el MicroTrigger para que realice todas estas funciones.

- **MicroMomentumTriggerEngineV1:** analiza las últimas tres velas cerradas y entrega dirección micro, fuerza, confirmación y pips del impulso. Su trabajo es detectar el empuje inmediato para temporizar la entrada.
- **MomentumInertiaEngineV1:** aporta anatomía de la pierna observada: origen, tamaño, número de velas, velocidad por vela, calidad direccional, solapamiento, retroceso máximo, velocidad relativa e inercia. Es una lectura más amplia que el gatillo de tres velas.
- **MarketEfficiencyEngineV1:** aporta eficiencia del recorrido, ruido complementario, dimensión fractal y consistencia direccional en su ventana.
- **GARCH:** aporta fase y previsión de volatilidad. Describe amplitud y condiciones de volatilidad; por sí solo no determina la dirección de la continuación.
- **MicroCandleDirectionEngine / MicroDirectionCluster:** aporta orientación micro con una ventana propia configurable, además de ROC, eficiencia firmada, persistencia y consistencia. Es una especialidad separada del MicroTrigger.

**Ventanas M5 configuradas actualmente en `WINDOW_CONFIG`:**

| Productor | Velas M5 | Función dentro de la evaluación |
|---|---:|---|
| OrderFlow | 20 | Iniciativa, absorción y stop-hunt. |
| GARCH | 221 | Fase y previsión de volatilidad. |
| MomentumInertia | 60 | Anatomía de la pierna, velocidad, retrocesos e inercia. |
| MarketEfficiency | 21 | Eficiencia, ruido, dimensión fractal y consistencia. |
| MicroMomentumTrigger | 3 | Gatillo inmediato y fuerza micro. |
| MicroCandleDirection | 4 | Orientación micro, persistencia y consistencia direccional. |

El dato de MomentumInertia requiere una lectura precisa: su parámetro interno `lookback_window` está en 20, pero `WINDOW_CONFIG` entrega 60 velas M5 y el motor procesa el array recibido completo (`const window = data`). Por tanto, la ventana efectiva del flujo M5 es 60 velas; el parámetro 20 no recorta por sí solo el array a 20.

También existe una discrepancia de documentación que debe quedar visible: el encabezado de `ImpulseForceCluster` describe GARCH con 120 velas M5, mientras que `WINDOW_CONFIG` establece actualmente 221 velas M5. Para la ventana efectiva prevalece la configuración que el router aplica al motor, no el comentario antiguo del clúster.

Fuentes del repositorio: [WINDOW_CONFIG](https://github.com/jesjr01/nexus-trading/blob/main/context/EURUSD_CAE_C2_C3.ts#L113-L139), [MicroMomentumTriggerEngineV1](https://github.com/jesjr01/nexus-trading/blob/main/models/basic/MicroMomentumTriggerEngineV1.ts#L62-L103), [MomentumInertiaEngineV1](https://github.com/jesjr01/nexus-trading/blob/main/models/basic/MomentumInertiaEngineV1.ts#L13-L45), [ImpulseForceCluster](https://github.com/jesjr01/nexus-trading/blob/main/models/advanced/ENSAMBLE_OPERACION/ImpulseForceCluster.ts#L1-L18).

El repositorio ya contiene **ImpulseForceCluster**, que integra OrderFlow, GARCH, MomentumInertia, MarketEfficiency y MicroMomentumTrigger. Su salida incluye fuerza de entrada, velocidad, eficiencia, capacidad de continuación, riesgo de agotamiento, potencial restante en pips y recorrido proyectado. Por tanto, ya existe un clúster general de fuerza e impulso; crear otro con la misma responsabilidad duplicaría métricas y autoridad.

**Límite actual de ImpulseForceCluster:** su proyección es una estimación matemática general del impulso vigente. La fórmula actual produce un valor puntual de potencial restante a partir del ritmo observado, la capacidad de continuación, el riesgo de agotamiento y el ratio GARCH. No entrega por sí sola una distribución calibrada de escenarios, probabilidad validada de continuación, horizonte temporal explícito ni identidad del evento de estrategia que originó el movimiento. Tampoco conserva la secuencia del mismo evento entre ciclos.

MicroDirection se expone por separado en DirectionOrchestrator; no es una de las entradas actuales de ImpulseForceCluster. La evaluación interna de cada neurona puede interpretar conjuntamente las salidas actuales de Trigger, Direction, MicroDirection y Trend, manteniendo intacta la especialidad de cada una.

### 4.7 Seguimiento entre ciclos sin introducir memoria en los clústeres

TriggerOrchestrator reemplaza en cada ciclo las salidas del ciclo anterior. MicroMomentumTriggerEngine también calcula desde la ventana recibida y no conserva un historial de eventos. Ese comportamiento es coherente con un pipeline por snapshot: cada ejecución debe describir el estado actual de las velas cerradas.

El seguimiento de un evento que evoluciona durante varios ciclos no debe resolverse añadiendo memoria persistente a un clúster puro. Debe conservarse en la fuente que gobierna el ciclo de vida del evento —la memoria/estado del evento que recibe la neurona— y exponerse en cada ciclo con su identidad, fase, edad y progreso. La neurona compara ese estado del mismo evento con la nueva lectura de fuerza, expansión, dirección y tendencia.

El contrato de Pullback ya ejemplifica esta clase de contexto al exponer event_id, phase, candles_tracked, first_detected_at y evidencia del retroceso. Rebote consume la identidad y antigüedad del evento de EventMemory. La nueva evaluación debe aprovechar esa continuidad, no crear una memoria paralela en Trigger.

### 4.8 Decisión sobre crear otro clúster

**No se crea un clúster duplicado en esta fase.** Primero se debe aprovechar y evaluar la salida del ImpulseForceCluster existente, y corregir o ampliar su medición solo si la validación demuestra que la proyección actual no caracteriza adecuadamente la expansión esperada.

La responsabilidad que falta es contextualizar esa lectura en cada evento: qué neurona lo originó, en qué fase está, cuánto potencial consumió y cómo evolucionan fuerza, persistencia y retroceso entre ciclos. Esa interpretación corresponde a la nueva sección interna de cada neurona.

Solo tendría sentido crear una especialidad o clúster adicional si, después de esa evaluación, aparece una dimensión matemática no cubierta por ImpulseForceCluster —por ejemplo, una proyección de expansión por horizonte con escenarios/rangos calibrables— y se demuestra que no duplica su contrato. La decisión actual no autoriza crearla ni modificar motores o clústeres.

## 5. Evaluación particular por neurona

Cada sección debe interpretar la información propia de su neurona. Los siguientes puntos describen el enfoque funcional que debe respetarse; no constituyen umbrales definitivos ni autorización para cambiar las reglas actuales.

### 5.1 Neurona 01 — Trend Continua

**Fenómeno:** continuación de una tendencia ya formada, mediante continuación directa o después de un pullback/retest.

Su evaluación posterior debe considerar:

- dirección y fase de la continuación;
- integridad de la estructura y del nivel protegido;
- profundidad del retroceso, cuando exista;
- fuerza y agotamiento de la tendencia;
- recorrido consumido desde el impulso relevante;
- distancia y calidad del siguiente muro;
- capacidad residual para alcanzar, atravesar y continuar más allá del muro;
- riesgo de entrar cuando la continuación ya está extendida.

No debe confundir deterioro del impulso con invalidación estructural: son evidencias distintas y deben conservarse separadas.

### 5.2 Neurona 02 — Reversion

**Fenómeno:** reversión originada por agotamiento, presión, absorción y evidencia estructural del cambio.

La neurona ya comprueba aspectos de la ruptura de su propia zona de reversión. La nueva evaluación no debe duplicar esa comprobación.

Debe estudiar el obstáculo estructural siguiente, una vez considerada la zona propia del evento:

- si la reversión conserva fuerza después de abandonar su zona de origen;
- si el potencial de expansión del movimiento alcanza para superar la siguiente barrera cuando la tesis lo exige;
- si el nuevo movimiento puede atravesarla y mantener continuidad;
- si existe continuidad después de la ruptura;
- si el retroceso representa una prueba normal o una recuperación que invalida la reversión;
- si la entrada llega después de que el desplazamiento principal ya se consumió.

La evaluación debe respetar que una reversión temprana puede estar en desarrollo; no debe exigir confirmaciones que contradigan la fase que la propia neurona admite.

### 5.3 Neurona 03 — Pullback

**Fenómeno:** retroceso dentro de una tendencia, con expectativa de reanudación en la dirección principal.

Su evaluación debe interpretar el retroceso como parte del evento, no como una reversión independiente:

- profundidad y duración del pullback;
- integridad del nivel protegido;
- evidencia de reanudación y rebreak;
- fuerza que reaparece al terminar el retroceso;
- potencial residual de expansión frente al siguiente obstáculo;
- capacidad de superar la barrera y sostener continuidad, si esa ruptura forma parte de la tesis;
- continuidad posterior y posible expansión;
- riesgo de que el pullback haya consumido demasiado tiempo o recorrido, o haya evolucionado hacia una invalidación.

La evaluación debe distinguir entre un pullback sano que prepara la continuación y uno que pierde la estructura que justificaba la operación.

### 5.4 Neurona 04 — Rebote

**Fenómeno:** rebote originado en un evento de rechazo de soporte o resistencia registrado en EventMemory.

Su evaluación debe utilizar la identidad y los metadatos del evento de rechazo:

- tipo y dirección del rechazo;
- antigüedad y estado del evento;
- fuerza y evidencia de reacción;
- desplazamiento ya recorrido desde el nivel;
- fuerza, eficiencia y capacidad de continuación disponibles;
- respuesta probable del rebote ante el siguiente obstáculo;
- capacidad de mantener expansión posterior;
- riesgo de que el rebote ya haya consumido su potencial;
- posibilidad de retroceso hacia el nivel de origen y recuperación del nivel.

Esta neurona ilustra especialmente la necesidad de contextualizar la evaluación: conocer que existe impulso no equivale a conocer si ese impulso todavía representa una continuación válida del rechazo que originó el evento.

### 5.5 Neurona 05 — Ruptura

**Fenómeno:** ruptura de un muro en dirección de la tendencia, con lógica propia de presión, confirmación, fallos, retroceso y persecución del movimiento.

Esta neurona ya contiene lógica específica de presión y ruptura del muro, confirmación mediante cierres, fallos de ruptura, ventana de seguimiento y límite de persecución.

Por tanto, la nueva evaluación no debe duplicar mecánicamente esa lógica ni crear un segundo detector indistinguible.

La revisión específica debe centrarse en que la neurona pueda evaluar de forma completa:

- si la ruptura aprobada conserva capacidad de expansión;
- si el precio mantiene aceptación más allá del muro;
- si el movimiento puede continuar después del primer desplazamiento;
- si un retroceso es una prueba compatible con continuación o una recuperación del muro;
- si el impulso ya está demasiado extendido para una entrada nueva;
- si la oportunidad posterior a la ruptura sigue teniendo recorrido suficiente.

La relación entre su lógica actual y la nueva evaluación deberá definirse sin alterar los criterios originales de detección y aprobación.

## 6. Decisión sobre N-GEO-05

### 6.1 Limitación contextual identificada

N-GEO-05 realiza una evaluación general del movimiento aprobado por Trigger frente al primer muro estructural y al siguiente. Considera elementos como alcance efectivo, margen necesario para superar la zona, clase de impulso, clase de muro, contexto ambiental y evidencia de MicroDirection.

Sin embargo, su entrada se construye desde el contexto agregado de C5. No recibe la identidad ni la evidencia causal completa de cada respuesta de las neuronas de estrategia.

Por tanto, puede evaluar la relación geométrica entre impulso y muro, pero no sabe necesariamente:

- qué neurona originó el evento;
- qué fenómeno está intentando continuar;
- por qué esa neurona aprobó el evento;
- qué fase específica atraviesa ese evento;
- qué retroceso es tolerable para esa tesis;
- cuánto recorrido ha consumido el evento desde su propio origen;
- qué significa la pérdida de fuerza para esa estrategia concreta.

### 6.2 Decisión adoptada

**N-GEO-05 no será considerado el único evaluador contextual de la capacidad de ruptura y continuidad de los eventos de estrategia.**

La evaluación contextual específica se incorporará en cada neurona, después de su lógica original.

Esto no significa que N-GEO-05 carezca de análisis geométrico ni que sus cálculos de impulso y muro deban descartarse. Significa que su contexto actual no basta para sustituir la interpretación causal que corresponde a cada neurona.

Se ha observado que su resultado **NO_ROMPE** aparece con mucha frecuencia y que la evaluación no está contextualizada por la estrategia que originó la operación. Esa observación motiva la decisión; no se convierte aquí en una afirmación estadística cuantificada ni en una orden de modificar N-GEO-05.

### 6.3 Separación de responsabilidades pendiente de concretar

La incorporación de las evaluaciones por neurona exige evitar dos autoridades independientes que emitan veredictos incompatibles sobre el mismo muro.

Antes de implementar, deberá quedar definido cómo se relacionan:

- la localización y clasificación general de muros;
- la evaluación contextual de cada evento;
- la selección de muro que se entrega a la geometría;
- la decisión final de elegibilidad y riesgo.

No se deben crear vetos duplicados ni permitir que dos módulos seleccionen muros distintos sin una regla explícita de precedencia.

## 7. Relación con GEO-01..04 y K2

La nueva evaluación no reemplaza las responsabilidades geométricas existentes:

- **GEO-01:** mide distancia y espacio geométrico respecto del muro seleccionado.
- **GEO-02:** caracteriza la calidad o dificultad de la barrera.
- **GEO-03:** construye y ajusta objetivos dentro del espacio geométrico disponible.
- **GEO-04:** aporta la referencia estructural de Stop Loss.
- **K2:** valida la geometría y el riesgo de la operación, evalúa objetivos y expectativa neta, y mantiene sus responsabilidades de supervisión.

La evaluación por neurona responde a otra pregunta: **dado este evento concreto y la razón por la que fue aprobado, ¿qué expansión adicional puede sostener, cómo puede evolucionar su fuerza y continuidad, y qué respuesta cabe esperar ante una barrera?**

No debe trasladarse a GEO-01..04 una responsabilidad que no corresponde a sus contratos geométricos.

Tampoco debe confundirse la evaluación previa del evento con la supervisión de una posición ya abierta.

## 8. No toda operación necesita romper el siguiente muro

La incapacidad de atravesar el siguiente muro no implica automáticamente que cualquier operación deba descartarse.

Hay dos escenarios diferentes:

1. **Continuación con objetivo antes del muro:** puede existir espacio útil suficiente para alcanzar un objetivo previo a la barrera, aunque el evento no tenga capacidad de romperla.
2. **Estrategia cuya tesis exige ruptura:** en este caso, atravesar la zona completa y conservar capacidad de continuación es parte esencial de la tesis.

La evaluación debe indicar cuál escenario aplica a la neurona y al evento. No debe imponer la ruptura como condición universal para todas las estrategias.

## 9. Contrato conceptual de resultados

La futura implementación debe conservar, como mínimo, dos resultados independientes:

| Resultado | Qué representa |
|---|---|
| Resultado original del evento | Lo que la neurona detectó y aprobó con sus reglas actuales. |
| Evaluación posterior del evento | Potencial de expansión, fuerza residual, continuidad, escenarios de retroceso o rechazo, respuesta frente a barreras y oportunidad temporal. |

La evaluación posterior deberá poder distinguir estados como:

- información insuficiente;
- potencial de expansión respaldado por la evidencia;
- fuerza insuficiente para sostener la ruptura cuando esta forma parte de la tesis;
- ruptura posible con expansión posterior;
- ruptura posible pero continuidad débil;
- retroceso compatible con la tesis;
- tesis invalidada;
- oportunidad tardía o extendida.

Estos nombres son categorías conceptuales para el diseño. Los estados definitivos, sus contratos y sus umbrales quedan pendientes de especificación.

**Dato ausente no equivale a cero, falso ni ruptura rechazada.** Cuando no exista evidencia suficiente, debe conservarse un estado explícito de información no disponible.

## 10. Restricciones que deben preservarse

- No modificar la lógica original de detección, validación o aprobación de eventos.
- No convertir la nueva sección en una segunda neurona que vuelva a detectar el mismo evento.
- No imponer una fórmula o umbral idéntico a fenómenos diferentes.
- No confundir el potencial de expansión del movimiento con la distancia geométrica hasta un muro. La geometría del muro y la proyección del movimiento son mediciones distintas.
- No confundir ruptura con expansión sostenida.
- No confundir retroceso normal con invalidación.
- No declarar tardío un evento únicamente por su edad, sin evaluar recorrido y fuerza remanentes.
- No exigir ruptura cuando exista una operación válida con objetivo anterior al muro.
- Mantener la trazabilidad del mismo snapshot y utilizar exclusivamente información causalmente disponible en la vela cerrada correspondiente.
- Mantener el pipeline síncrono y las responsabilidades existentes de cada capa.
- No introducir memoria nueva dentro de los motores o clusters puros que deban permanecer sin estado.
- No modificar N-GEO-05, GEO-01..04, K2 ni otras neuronas como parte de esta decisión documental.

## 11. Estado de la decisión

**Decisión arquitectónica tomada; implementación pendiente.**

Queda establecido que cada neurona de estrategia tendrá una sección interna propia para evaluar, después de producir su evento original, el potencial de expansión del movimiento, la fuerza y persistencia remanentes, la continuidad posible, los retrocesos compatibles, la respuesta ante barreras y la oportunidad tardía.

La especificación matemática y los criterios concretos se desarrollarán posteriormente, neurona por neurona, utilizando sus metadatos reales y sin alterar la lógica de evento ya existente.

Este documento queda como base de referencia para la siguiente propuesta de diseño.
