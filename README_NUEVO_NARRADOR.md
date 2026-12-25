# README — NUEVO NARRADOR GLOBAL INTEGRADOR
## Propuesta inicial de arquitectura, alcance y preguntas de valoración operativa

**Sistema:** NEXUS Trading System  
**Mercado de referencia:** EUR/USD  
**Temporalidad operacional:** M5  
**Contextos:** M15 táctico · H1 macro  
**Estado del documento:** Propuesta inicial para análisis y especificación. No representa una implementación terminada ni autoriza cambios en los motores, clusters, neuronas o decisiones operativas existentes.

---

## 1. Propósito de esta propuesta

NEXUS ya dispone de componentes que analizan por separado TREND, DIRECCIÓN, MICRODIRECCIÓN, TRIGGER, estructura, muros y eventos de las neuronas. También existen narradores que registran relaciones, transiciones y evidencia histórica.

La necesidad identificada no es volver a analizar desde cero cada componente ni repetir las mediciones que Caja Negra ya produce. Tampoco se busca otro panel que vuelva a mostrar todos los datos por separado. Hace falta un **narrador global integrador e inteligente** que unifique la evidencia existente para **responder preguntas importantes, descubrir problemas concretos y proponer mejoras respaldadas por datos**. Primero debe integrar fuentes, contratos, eventos, históricos y resultados en una base común y trazable. Después debe resolver preguntas dirigidas sobre un evento, una neurona, una combinación o un patrón, profundizando solo donde haga falta. No debe repetir indiscriminadamente todo el análisis en cada consulta ni duplicar motores o estadísticas que ya existen. El producto principal será una respuesta útil: qué ocurre, dónde se origina, qué componente interviene, qué evidencia lo demuestra, qué problema aparece, qué combinaciones funcionan mejor y qué convendría investigar o mejorar.

Este narrador debe poder responder, con evidencia:

- Qué está haciendo el mercado en cada temporalidad.
- Cómo se relacionan TREND y DIRECCIÓN sin confundir sus responsabilidades.
- Qué pilar detecta primero los cambios que después se mantienen.
- Cuándo un pilar se adelanta, se retrasa o permanece desacoplado.
- Qué ocurre después de una lectura, una señal o un evento neuronal.
- Si el precio llega al muro, lo rechaza, lo atraviesa, acepta la ruptura o vuelve al rango.
- Qué neurona detectó el evento, qué información tenía al aprobarlo y qué sucedió después.
- Si el resultado deficiente se relaciona con TREND, DIRECCIÓN, MICRODIRECCIÓN, TRIGGER, la neurona, el muro, la oportunidad tardía o una deficiencia de datos.
- Qué comportamiento es consistente, cuál es circunstancial y qué hipótesis todavía necesita más observaciones.

El resultado debe ser una explicación verificable, no una opinión basada en una única señal ni un promedio que oculte los desacuerdos.

## 2. Necesidad que resuelve

Hoy es posible inspeccionar distintos componentes y encontrar sus lecturas individuales. El problema aparece al intentar reconstruir la historia completa:

1. Cada componente produce su lectura especializada.
2. Las temporalidades pueden estar alineadas o presentar desacuerdos.
3. Una neurona observa un fenómeno y produce su decisión original.
4. El precio continúa desarrollándose después de esa decisión.
5. El resultado real puede confirmar o contradecir la lectura inicial.
6. La evidencia queda distribuida entre trazas, narradores, snapshots y registros de eventos.

Sin un integrador principal, resulta difícil contestar de forma consistente quién interpretó mejor el movimiento, qué componente detectó tarde el cambio, si una neurona llegó tarde o si el supuesto fallo realmente pertenece a otro componente.

El nuevo narrador debe reconstruir esa secuencia completa y conservar la procedencia de cada dato.

## 3. Naturaleza y autoridad del nuevo narrador

El nuevo componente será un **narrador global de observación, diagnóstico y valoración histórica**.

No será:

- Un nuevo motor matemático de C2 o C3.
- Un nuevo cluster de C4.
- Un séptimo orquestador que sustituya a los actuales.
- Un segundo decisor de C6.
- Un filtro que autorice o bloquee operaciones.
- Una nueva versión de TREND, DIRECCIÓN, TRIGGER o estructura.
- Un sistema que modifique las decisiones originales de las neuronas.
- Un sustituto inmediato de N-GEO-05.

Su responsabilidad será **relacionar, seguir, contrastar, explicar y documentar** los resultados de los productores existentes.

### 3.1 Separación entre autoridad operativa y evaluación histórica

La lectura global no debe alterar la jerarquía temporal de NEXUS:

- **H1:** contexto macro y régimen general.
- **M15:** contexto táctico.
- **M5:** autoridad operacional.
- **Microdirección y TRIGGER:** información de rapidez, impulso y temporización dentro de sus respectivas especialidades.

Que H1 o M15 ayuden a explicar un movimiento no significa que sustituyan la autoridad operacional M5. Del mismo modo, que M5 tenga autoridad operativa no significa que siempre sea el mejor predictor de un cambio que comienza antes en otra temporalidad.

El narrador debe separar dos preguntas:

1. **¿Quién tiene autoridad dentro de la arquitectura?** Se rige por las responsabilidades ya establecidas en NEXUS.
2. **¿Qué componente explicó o anticipó mejor el comportamiento real del precio en una muestra?** Se determina empíricamente y por contexto, sin alterar la autoridad del sistema.

Por tanto, no debe declarar que un pilar siempre tiene más razón que otro. Debe mostrar en qué condiciones cada uno ha sido más temprano, consistente, preciso o útil.

## 4. Fuentes que debe integrar

El narrador debe aprovechar los datos y contratos existentes. La integración no debe depender exclusivamente de resúmenes comprimidos si las trazas originales contienen metadatos importantes para explicar un evento.

### 4.1 TREND y DIRECCIÓN por temporalidad

Debe incorporar las salidas existentes de:

- TREND H1, M15 y M5.
- DIRECCIÓN H1, M15 y M5.
- MICRODIRECCIÓN M5.
- Relaciones ya calculadas entre los pilares, cuando estén disponibles.

La versión actual del repositorio principal incluye MacroDirection H1 en la arquitectura de dirección. El narrador debe consumir el dato H1 real cuando esté presente; si falta en un snapshot, debe registrar la ausencia y su procedencia. No debe inventar ni reconstruir un dato como si fuera una salida viva.

### 4.2 TRIGGER y sus metadatos

Debe leer la salida completa disponible de TRIGGER y conservar, cuando exista:

- Lado o sentido del impulso.
- Estado de fuerza.
- Fuerza de entrada.
- Eficiencia y capacidad de continuación.
- Preparación y confirmación del impulso.
- Potencial restante y recorrido proyectado.
- Microdirección y fuerza micro.
- Calidad de temporización y calidad de entrada.
- Riesgo de fakeout o trampa.
- Cualquier otro campo nativo que explique por qué el trigger estaba preparado, confirmado o no confirmado.

No debe tratar todas estas variables como una única puntuación ni asumir que una señal de impulso equivale a una confirmación de continuación.

### 4.3 Estructura, muros y reacción del precio

Debe integrar la información disponible de estructura, soportes, resistencias, zonas y muros, conservando:

- Identificador o referencia del muro.
- Temporalidad de origen.
- Tipo, zona y límites del muro.
- Distancia al precio y al evento.
- Fuerza o clasificación disponible.
- Confluencias y evidencia de contactos.
- Rechazos, atravesamientos y recuperaciones.
- Relación entre el muro y la dirección del evento.

El narrador no debe crear un muro alternativo cuando el dato original no esté disponible. Debe indicar que no hay muro evaluable o que la evidencia es incompleta.

### 4.4 Neuronas y eventos

Debe recibir la decisión y los metadatos originales de cada neurona estratégica. Como mínimo, debe poder reconocer la identidad del evento, su temporalidad, instante de detección, estado, motivo y evidencia que sustentó la decisión.

La valoración debe conservar la especialidad de cada neurona. No debe tratar todas las neuronas como si detectaran el mismo fenómeno.

### 4.5 Narradores y registros existentes

La propuesta parte de estos componentes del repositorio:

| Fuente existente | Responsabilidad que aporta | Qué debe aprovechar el nuevo narrador |
|---|---|---|
| TrendDirectionNarrator | Serie temporal de TREND, DIRECCIÓN, MICRODIRECCIÓN, relación entre pilares y parte del análisis de estructura. | Evolución cronológica por temporalidad, conflictos, cambios, desfases y relaciones ya calculadas. |
| ForensicNarrator | Snapshot forense por ciclo, estados de pilares, trigger, neuronas y veredicto C6. | Secuencia por ciclo, duración de estados, transiciones y contexto del evento. |
| TickForensicSnapshot / Caja Negra | Metadatos del mercado, pilares, trigger, muros y eventos disponibles en la traza. | Evidencia original del ciclo y trazabilidad de los campos. |
| NarradorGlobalLateral | Lectura especializada de lateralidad H1, canal, precio, presión y reacción. | Especialización lateral existente, sin convertirla en narrador universal. |
| NGeo05Narrator | Seguimiento ex post de resultados relacionados con muros y rupturas. | Referencia de metodología forense para contactos, rechazos, ruptura y falsa ruptura. |
| README NEURONAS CON RUPTURA | Diseño aprobado para una evaluación separada posterior al evento en cada neurona. | Separación conceptual entre decisión original y evaluación posterior específica del evento. |

Referencias del repositorio:

- [TrendDirectionNarrator.ts](app/api/caja_negra/TrendDirectionNarrator.ts)
- [ForensicNarrator.ts](app/api/caja_negra/ForensicNarrator.ts)
- [route.ts — TickForensicSnapshot y construcción del snapshot](app/api/caja_negra/route.ts)
- [TrendDirectionTab.tsx](app/components/features/caja-negra/TrendDirectionTab.tsx)
- [NarradorGlobalLateral.ts](app/services/trading/library/narradores_globales/lateralidad/NarradorGlobalLateral.ts)
- [EvaluadorPresionH1.ts](app/services/trading/library/narradores_globales/lateralidad/EvaluadorPresionH1.ts)
- [NGeo05Narrator.ts](app/api/caja_negra/NGeo05Narrator.ts)
- [README NEURONAS CON RUPTURA](README%20NEURONAS%20CON%20RUPTURA.md)
- [README LÓGICAS DE MERCADO](README_LOGICA_DE_MERCADO.md)

**Advertencia de integración:** algunos narradores actuales utilizan replay diagnóstico y otros leen C5 en vivo. El narrador principal debe conservar la fuente de cada observación y no presentar una reconstrucción diagnóstica como si fuera una lectura viva del sistema.

## 5. Diferenciación de responsabilidades: TREND, DIRECCIÓN, MICRODIRECCIÓN y TRIGGER

El narrador debe conocer qué representa cada pilar antes de comparar sus resultados.

| Componente | Qué observa | Qué no debe atribuírsele |
|---|---|---|
| TREND | Geometría y progresión estructural: secuencia de máximos y mínimos, impulsos, retrocesos, pisos y techos protegidos, fase, edad y agotamiento estructural. | No es un detector instantáneo de cada giro del flujo ni debe confundirse con DIRECCIÓN. |
| DIRECCIÓN | Movimiento direccional efectivo del precio, orientación, fuerza, persistencia y agotamiento direccional según sus propias métricas. | No debe reemplazar la geometría de TREND ni convertirse en una decisión BUY/SELL. |
| MICRODIRECCIÓN | Orientación y consistencia de corto plazo para reconocer cambios rápidos en su ventana. | No debe considerarse automáticamente una confirmación estructural ni reemplazar DIRECCIÓN normal. |
| TRIGGER | Preparación, fuerza, confirmación y temporización del impulso o evento de entrada según su contrato. | No debe confundirse con la tendencia estructural ni con una garantía de continuidad posterior. |

Una divergencia entre TREND y DIRECCIÓN puede ser una transición normal, un retroceso, una pérdida de impulso o un desacople problemático. El narrador debe determinar cuál de esas explicaciones está respaldada por el precio posterior.

No debe sumar directamente ADX, ER, fuerza geométrica, puntuaciones de trigger u otras métricas expresadas en escalas diferentes. Cada dimensión se analiza dentro de su escala, definición, ventana y comportamiento histórico. La comparación global debe hacerse a través de resultados observables comunes, no mediante una equivalencia matemática inventada.

## 6. Preguntas que debe poder responder el narrador

Esta es la parte central de la propuesta. Las preguntas siguientes definen el trabajo analítico que debe realizar el nuevo narrador. No son reglas operativas automáticas ni autorizaciones para cambiar el código.

### 6.1 Estado global del mercado y régimen

1. ¿Qué régimen está mostrando H1 en este momento: alcista, bajista, lateral o indeterminado?
2. ¿Qué estructura está desarrollando M15 dentro de ese contexto H1?
3. ¿Qué estructura está desarrollando M5 dentro de los contextos M15 y H1?
4. ¿El movimiento actual es una progresión tendencial, una corrección, una transición, una oscilación dentro de un rango o un evento aislado?
5. ¿El precio está en el centro de un rango, acercándose a un extremo, atacando un muro o desarrollándose después de una ruptura?
6. ¿El contexto macro favorece una familia tendencial o corresponde a un régimen que necesita especialización lateral?
7. ¿Las lecturas locales de M5 están ocurriendo a favor, en contra o dentro de una estructura mayor?
8. ¿Qué información del régimen es firme y qué información continúa indeterminada?

El narrador debe recordar las dos familias conceptuales:

- **Familia TREND:** familia tendencial actual, con las especialidades de sus neuronas conservadas.
- **Familia LATERAL:** familia especializada en el canal H1, techo, piso, muros interiores, ubicación del precio, presión y espacio disponible.

El documento de lógicas de mercado describe la familia lateral como arquitectura objetivo. El narrador no debe afirmar que el gobierno central de familias o toda la familia lateral ya están implementados si los contratos actuales no lo demuestran. Debe registrar qué familia está definida, cuál está habilitada solo a nivel observacional y qué parte sigue pendiente.

### 6.2 Comparación TREND frente a DIRECCIÓN

1. ¿TREND M5 y DIRECCIÓN M5 están alineados o desacoplados?
2. ¿TREND M15 y DIRECCIÓN M15 están alineados o desacoplados?
3. ¿TREND H1 y DIRECCIÓN H1 están alineados o desacoplados?
4. ¿Cuál de los dos detectó primero el cambio que después se confirmó en el precio?
5. ¿DIRECCIÓN cambió antes de que TREND pudiera confirmar una nueva estructura?
6. ¿TREND conservó la estructura previa mientras DIRECCIÓN ya mostraba pérdida de fuerza o agotamiento?
7. ¿La divergencia terminó en continuación de la estructura, retroceso, reversión o lateralización?
8. ¿Cuánto duró el desacople antes de resolverse?
9. ¿El desacople fue una transición normal o una señal de que uno de los pilares estaba llegando tarde?
10. ¿Qué pilar describió mejor el movimiento real una vez que se observó el resultado posterior?
11. ¿La respuesta cambia según el régimen H1, la sesión, el lado del movimiento o la temporalidad?
12. ¿En qué condiciones TREND ofrece una lectura más fiable y en cuáles DIRECCIÓN aporta una advertencia más temprana?

La respuesta a «quién tuvo mayor razón» debe sustentarse en una muestra y un horizonte de evaluación definidos. No debe convertirse en una victoria permanente de TREND o DIRECCIÓN, ni en una comparación de sus puntuaciones brutas.

### 6.3 Adelanto, retraso y cambios consistentes

1. ¿Qué componente detectó primero el inicio de un cambio real?
2. ¿Qué componente confirmó el cambio después?
3. ¿Cuántas velas cerradas transcurrieron entre la primera detección y la confirmación?
4. ¿El primer aviso fue consistente o fue un giro aislado que se deshizo?
5. ¿Cuántas veces el componente que se adelantó acertó y cuántas veces produjo falsas alarmas?
6. ¿Qué componente suele retrasarse y cuánto se retrasa en promedio y en distribución?
7. ¿El retraso es propio de su función —por ejemplo, esperar confirmación estructural— o una deficiencia frente al comportamiento que debe detectar?
8. ¿Qué temporalidad comenzó el movimiento y cómo se propagó hacia las otras?
9. ¿El cambio nació en H1, M15, M5 o en el movimiento micro?
10. ¿La secuencia observada fue H1 → M15 → M5, M15 → M5, M5 → M15 o alguna otra?
11. ¿Cuáles de esas secuencias se repiten con consistencia y cuáles fueron excepcionales?
12. ¿El cambio rápido tuvo continuidad real o solo velocidad inicial?

El análisis no debe asumir que todo cambio empieza en H1. Debe detectar el primer cambio observable sin anticipar información que todavía no existía en ese ciclo.

### 6.4 MICRODIRECCIÓN y TRIGGER

1. ¿MICRODIRECCIÓN detectó cambios antes que DIRECCIÓN M5?
2. ¿Cuántos de esos cambios micro tuvieron continuidad real?
3. ¿Cuántos fueron ruido, retroceso corto o falsa dirección?
4. ¿Qué estabilidad presenta MICRODIRECCIÓN cuando cambia de sentido?
5. ¿TRIGGER confirmó el impulso cuando la MICRODIRECCIÓN ya era consistente?
6. ¿TRIGGER se adelantó, se retrasó o confirmó adecuadamente el movimiento?
7. ¿El impulso estaba preparado, confirmado o todavía no reunía sus condiciones?
8. ¿La fuerza inicial se sostuvo después de la confirmación?
9. ¿El impulso conservó eficiencia y capacidad de continuación?
10. ¿El potencial restante era suficiente o el movimiento ya estaba extendido?
11. ¿Hubo una señal de TRIGGER sin continuación posterior?
12. ¿La causa del fallo fue la lectura micro, la fuerza del impulso, la temporización, el contexto estructural o un factor distinto?

El narrador debe distinguir rapidez de calidad. El componente que cambia primero no es necesariamente el que detecta mejor los cambios útiles.

### 6.5 Comparación entre temporalidades

1. ¿Qué relación existía entre H1, M15 y M5 cuando apareció el evento?
2. ¿M5 estaba siguiendo el contexto mayor o intentando moverse en contra?
3. ¿M15 confirmó el contexto H1 o mostraba una transición independiente?
4. ¿H1 permaneció estable mientras M15 y M5 cambiaban repetidamente?
5. ¿El movimiento M5 tenía espacio estructural suficiente dentro del contexto mayor?
6. ¿La lectura H1 era una tendencia definida, un lateral o una condición indeterminada?
7. ¿Qué desacoples entre temporalidades fueron normales y cuáles terminaron en movimientos fallidos?
8. ¿Qué temporalidad aportó la advertencia más útil antes del desenlace?
9. ¿Qué temporalidad confirmó demasiado tarde para que el evento conservara una oportunidad operativa?
10. ¿Cómo cambia esta relación cuando el mercado está en tendencia frente a cuando está lateral?

M5 conserva la autoridad operacional. La comparación sirve para explicar y medir el contexto, no para dar a H1 o M15 poder de veto o sustitución que no esté definido en la arquitectura.

### 6.6 Valoración de cada neurona y de cada evento

Para cada evento, el narrador debe poder responder:

1. ¿Qué neurona lo produjo?
2. ¿Cuál era la especialidad de esa neurona y a qué familia pertenece según su contrato?
3. ¿Qué identidad única tiene el evento?
4. ¿En qué ciclo y vela cerrada se detectó?
5. ¿Qué snapshot y qué temporalidad sustentaron la observación?
6. ¿Qué estado o decisión original emitió la neurona?
7. ¿Qué condiciones concretas permitieron aprobar o mantener el evento?
8. ¿Qué valores de TREND, DIRECCIÓN, MICRODIRECCIÓN y TRIGGER existían en ese instante?
9. ¿Qué relación había entre los pilares al aprobarse?
10. ¿Qué muro estaba delante, si existía uno evaluable?
11. ¿El evento estaba a favor o en contra del contexto estructural relevante?
12. ¿El evento apareció al inicio del movimiento, después de una parte importante del recorrido o cuando ya estaba agotándose?
13. ¿La neurona detectó correctamente el fenómeno que le corresponde detectar?
14. ¿El evento fue confirmado por el comportamiento posterior del precio?
15. ¿El evento se mantuvo válido, se debilitó, quedó invalidado o no tuvo recorrido suficiente?
16. ¿La neurona produjo una decisión correcta pero tardía?
17. ¿La neurona produjo una decisión incorrecta o el mercado simplemente no desarrolló el escenario esperado?
18. ¿El problema pertenece a la neurona o a un pilar, trigger, muro o contexto que la neurona recibió?
19. ¿Qué evidencia permite atribuir la causa y qué parte continúa sin poder determinarse?
20. ¿Cómo se compara esta neurona con su propio historial en el mismo régimen y tipo de evento?

La identidad y la causa del evento deben mantenerse a lo largo de su seguimiento. No se debe confundir una nueva señal posterior con la continuación del mismo evento.

### 6.7 Comportamiento real del precio después del evento

1. ¿Qué hizo el precio después de que la neurona aprobó el evento?
2. ¿Se desplazó en el sentido esperado o se movió en contra?
3. ¿Cuál fue el máximo recorrido favorable y el máximo recorrido adverso?
4. ¿Cuánto avanzó antes de retroceder?
5. ¿Cuánto tardó en alcanzar su máximo recorrido favorable?
6. ¿Cuánto tardó en mostrar la primera confirmación de continuidad?
7. ¿Hubo desplazamiento neto suficiente o predominó el ruido?
8. ¿El movimiento mantuvo eficiencia o empezó a solaparse y desacelerarse?
9. ¿Qué retroceso experimentó y si fue compatible con la tesis del evento?
10. ¿El precio alcanzó el objetivo potencial, se quedó corto o lo superó?
11. ¿La oportunidad siguió siendo operable cuando apareció la confirmación?
12. ¿Cuánto recorrido potencial se había consumido antes de que la señal estuviera disponible?
13. ¿El evento terminó en continuación, retroceso, rechazo, agotamiento, reversión o resultado no evaluable?
14. ¿Cómo se comportó el precio en distintos horizontes posteriores al evento?
15. ¿El desenlace cambia según neurona, régimen, temporalidad, sesión o lado?

Las medidas de excursión favorable y adversa, recorrido neto, tiempo, persistencia y retroceso deben calcularse desde el instante verificable del evento y con ventanas explícitas. No deben compararse resultados de eventos con horizontes diferentes como si fueran equivalentes.

También debe diferenciarse entre una neurona que aprobó un evento, una señal que llegó a C6 y una operación que realmente se ejecutó. Aprobación, decisión de C6, envío a broker y resultado de una posición no son el mismo hecho.

### 6.8 Muros, ruptura y reacción posterior

1. ¿Qué muro estaba delante del precio cuando apareció el evento?
2. ¿Era un muro H1, M15 o M5?
3. ¿Qué referencia, zona, fuerza y confluencias tenía?
4. ¿A qué distancia estaba el precio y cuánto recorrido había disponible antes de alcanzarlo?
5. ¿El evento se dirigía hacia ese muro o se encontraba protegido por la estructura?
6. ¿El precio llegó al muro?
7. ¿Fue rechazado antes de tocarlo, en el primer contacto o después de penetrar parte de la zona?
8. ¿Lo atravesó parcialmente o cruzó todo su límite lejano?
9. ¿Hubo cierres que demostraran aceptación al otro lado?
10. ¿La ruptura se sostuvo o el precio regresó detrás del muro?
11. ¿Hubo ruptura confirmada, falsa ruptura, rechazo, recuperación o ausencia de llegada?
12. ¿Después de romper el muro hubo continuidad suficiente?
13. ¿El muro frenó el movimiento que la neurona esperaba que continuara?
14. ¿La fuerza del evento fue suficiente para superar la zona completa o solo produjo un atravesamiento marginal?
15. ¿La lectura del muro fue correcta y estaba disponible en el momento del evento?
16. ¿El error estuvo en la evaluación del evento, en la identificación del muro o en la estimación de su capacidad de ruptura?
17. ¿Qué diferencias hay entre los resultados ante muros H1, M15 y M5?
18. ¿La neurona detectó una ruptura real o detectó el movimiento demasiado tarde, después de que el muro ya había sido superado?

Debe distinguirse entre tocar un muro, penetrar su zona, cruzar el límite lejano, lograr aceptación y continuar más allá. Esos estados no son equivalentes.

### 6.9 Diagnóstico de deficiencias y atribución de causa

Cuando un resultado no sea satisfactorio, el narrador debe investigar:

1. ¿TREND describió una estructura que ya había cambiado?
2. ¿DIRECCIÓN detectó tarde la pérdida o el cambio del flujo?
3. ¿MICRODIRECCIÓN cambió demasiado pronto y sin continuidad?
4. ¿TRIGGER confirmó un impulso que no tenía capacidad suficiente para continuar?
5. ¿La neurona interpretó mal su fenómeno especializado?
6. ¿El evento fue correcto, pero apareció tarde?
7. ¿El muro fue identificado incorrectamente, faltaba o estaba mal contextualizado?
8. ¿El movimiento carecía de espacio estructural?
9. ¿El contexto H1/M15/M5 era contradictorio o estaba en transición?
10. ¿La muestra o la procedencia de datos era insuficiente?
11. ¿La causa se puede atribuir con evidencia o solo se puede registrar como hipótesis?
12. ¿La misma deficiencia se repite en eventos comparables?

El diagnóstico debe permitir estados como **causa sustentada**, **causa probable**, **causas concurrentes** y **no determinable**. No debe culpar automáticamente al último componente que intervino ni convertir una coincidencia temporal en causalidad.

### 6.10 Calidad de datos y trazabilidad

1. ¿Todos los datos pertenecen al mismo snapshot y ciclo?
2. ¿Qué vela cerrada y qué temporalidad se usaron?
3. ¿La fuente fue C5 vivo, replay diagnóstico u otra fuente?
4. ¿Los campos estaban presentes y eran válidos en el instante del evento?
5. ¿Hubo valores nulos, datos incompletos, retrasos o reconstrucciones?
6. ¿El narrador está comparando ventanas temporales equivalentes?
7. ¿Se respetó el orden cronológico sin utilizar velas futuras?
8. ¿La conclusión depende de una muestra pequeña o de eventos repetidos?
9. ¿El período contiene suficientes observaciones de cada régimen y especialidad?
10. ¿Qué conclusiones no pueden emitirse por falta de evidencia?

Si falta información, el narrador debe declararlo. No debe rellenar metadatos ausentes con inferencias presentadas como hechos.

### 6.11 Aprendizaje y validación de hipótesis

1. ¿Qué comportamiento se repite en varios eventos comparables?
2. ¿En qué régimen funciona mejor cada pilar o neurona?
3. ¿Qué tipos de eventos tienen mayor continuidad posterior?
4. ¿Qué tipos de eventos suelen llegar tarde?
5. ¿Qué muros producen más rechazos o falsas rupturas?
6. ¿Qué combinaciones de TREND y DIRECCIÓN suelen preceder movimientos consistentes?
7. ¿Qué desacoples preceden cambios reales y cuáles suelen resolverse sin cambio estructural?
8. ¿Qué hipótesis merece una prueba separada?
9. ¿Qué evidencia falta para confirmar o descartar esa hipótesis?
10. ¿Qué comportamiento debe seguir observándose antes de proponer una reparación?

El narrador puede formular hipótesis y señalar oportunidades de investigación. No debe convertir sus conclusiones por sí solo en umbrales, vetos, pesos o cambios de código.

### 6.12 Origen, detección, duración y calidad real de cada evento

El narrador no debe limitarse a saber que una neurona emitió un evento. Debe reconstruir **dónde nació el fenómeno, qué componente lo detectó, cuándo podía detectarse por primera vez, cuánto tardó el sistema en reconocerlo y qué ocurrió durante toda su vida**. El análisis se realiza por evento y después se consolida por neurona, familia, temporalidad y contexto.

#### 6.12.1 Origen verificable del evento

Para cada evento debe responder: ¿qué fenómeno de mercado lo originó (ruptura, rechazo, rebote, pullback, reversión, continuación, presión contra un muro u otro fenómeno de su especialidad)? ¿En qué temporalidad y vela cerrada apareció la primera evidencia observable? ¿En qué módulo, cluster, orquestador o neurona nació el primer registro? ¿Qué componente lo detectó y cuáles solamente lo recibieron, confirmaron, clasificaron o aprobaron después? ¿Qué condiciones y campos concretos estaban presentes? ¿Cuál es el primer snapshotId, tickKey o identificador trazable? ¿Fue una ocurrencia nueva, continuación, actualización, repetición o reactivación? ¿La demora ocurrió antes de llegar al productor, durante la detección, validación, registro o presentación?

Debe separar cinco instantes: **origen del fenómeno en el mercado**, **primera evidencia observable**, **primera detección del sistema**, **emisión de la decisión** y **persistencia del registro**. No son equivalentes. Si solo puede inferirse retrospectivamente dónde nació el fenómeno, debe indicarlo; no debe inventar el origen.

#### 6.12.2 Velocidad y retraso de detección

Para cada evento debe reconstruir, cuando existan datos, el inicio observable, la primera vela cerrada con evidencia suficiente, la primera lectura del detector, la emisión o aprobación, la confirmación y la invalidación o resolución.

Debe responder cuánto tiempo y cuántas velas cerradas pasaron entre la primera evidencia observable y la detección; cuánto tardaron las etapas posteriores; qué componente detectó primero; si la detección fue temprana, normal para su especialidad o tardía frente al espacio y recorrido que todavía quedaban; cuántos pips ya había recorrido el precio; cuánto espacio quedaba hasta el muro; y si el retraso se repite en esa neurona.

Debe separar el intervalo entre un inicio estimado y la primera evidencia observable del intervalo entre esa evidencia y la salida real del detector. El segundo puede medirse directamente con trazas causales; el primero puede depender de reconstrucción posterior. **No debe etiquetar como retraso del sistema un intervalo cuyo inicio no pueda demostrarse.** La rapidez no equivale automáticamente a calidad: una detección temprana también puede ser ruido o falsa alarma.

#### 6.12.3 Ciclo de vida y duración

Debe seguir la misma identidad del evento y reconstruir primera aparición, cambios de estado, períodos activos, fortalecimiento o debilitamiento, confirmación, invalidación, expiración, resolución, desaparición y reactivación. Debe medir duración total en tiempo y velas cerradas, tiempo hasta primera confirmación, primer avance favorable, máximo recorrido y desenlace, además del tiempo que conservó validez y oportunidad útil.

Debe diferenciar **duración técnica del estado activo** de **duración de la oportunidad de mercado**. Un evento puede seguir marcado como activo cuando ya perdió el espacio o recorrido que lo hacía útil.

#### 6.12.4 Calidad de la detección

Como categorías iniciales de evaluación —no como reglas operativas nuevas— debe distinguir:

- **Válida y oportuna:** el fenómeno se confirmó y la detección apareció cuando todavía existía oportunidad razonable.
- **Válida pero tardía:** el fenómeno ocurrió, pero la detección llegó después de consumirse una parte importante del recorrido o espacio.
- **Temprana no confirmada:** apareció antes que otros componentes, pero no obtuvo continuidad o confirmación.
- **Falsa detección / falso positivo:** el fenómeno declarado no llegó a materializarse según la definición verificable de la especialidad.
- **Evento válido sin expansión:** el fenómeno sí existió, pero no produjo el recorrido esperado; no equivale automáticamente a falsa detección.
- **Invalidada:** comenzó con evidencia válida y después perdió las condiciones que la sostenían.
- **Duplicada o fragmentada:** varios registros representan el mismo fenómeno sin una ocurrencia nueva.
- **No evaluable:** faltan identidad, procedencia o velas posteriores suficientes.
- **En curso:** todavía no existe desenlace verificable.

Los criterios deben respetar el contrato de cada neurona. Rebote, ruptura y pullback no se evalúan con el mismo criterio de éxito. Cada clasificación debe incluir su justificación y contraevidencia.

#### 6.12.5 Calidad por neurona y especialidad

Para cada neurona debe responder qué fenómenos detecta correctamente según su contrato; qué proporción detecta a tiempo; cuántos eventos resultan falsos, duplicados, tardíos, invalidados o no evaluables; cuánto tarda en detectar y cuánto dura cada tipo de evento; qué recorrido favorable/adverso aparece; en qué régimen H1, contexto M15/M5, sesión, lado y tipo de muro funciona mejor; dónde empeora; qué condiciones preceden sus errores; y qué eventos buenos quedaron bloqueados después por K2 o C7.

La comparación debe empezar por el historial de la propia neurona y después contrastar neuronas con especialidades y oportunidades comparables. No debe declarar ganadora a una neurona por tener más eventos, más pips acumulados o una muestra distinta. Debe separar calidad de detección, aprobación K1, decisión final C6, bloqueo posterior, envío al broker y operación ejecutada.

### 6.13 Descubrimiento de problemas y combinaciones de mayor calidad

La integración debe descubrir qué está fallando y qué configuraciones observadas ofrecen mejores resultados. No basta con mostrar combinaciones posibles ni enumerar correlaciones.

#### 6.13.1 Problemas que debe descubrir

Debe detectar patrones como: neuronas que sistemáticamente llegan después de que el precio ya recorrió una parte importante; pilares que cambian demasiado pronto y generan falsas alarmas; confirmaciones que llegan cuando el evento perdió recorrido; componentes redundantes; combinaciones que producen contradicciones o bloquean eventos que luego se desarrollan; eventos buenos deteriorados por demoras entre detección, aprobación y ejecución; módulos cuya calidad cae en lateralidad o cerca de ciertos muros; eventos duplicados, fragmentados o sin desenlace trazable; y módulos que reciben datos ausentes, tardíos, no causales o con procedencia distinta.

Para cada problema debe indicar frecuencia, gravedad observable, componentes afectados, condiciones de aparición, eventos representativos y contraejemplos.

#### 6.13.2 Combinaciones de mayor calidad

Debe estudiar TREND, DIRECCIÓN, MICRODIRECCIÓN, TRIGGER, contexto MTF y neuronas para responder:

1. ¿Qué combinación precede con mayor consistencia a eventos válidos y oportunos?
2. ¿Cuál produce mayor continuidad real y mejor recorrido favorable respecto al adverso?
3. ¿Cuál detecta temprano sin disparar falsas alarmas en exceso?
4. ¿Qué combinación funciona mejor para cada tipo de evento y especialidad neuronal?
5. ¿Cómo cambia su calidad entre H1 tendencial, H1 lateral, transición y distintos contextos M15/M5?
6. ¿Qué combinaciones conservan espacio hasta el muro y cuáles suelen llegar tarde o chocar con él?
7. ¿Qué componente aporta información nueva y cuál resulta redundante?
8. ¿Qué desacuerdos sirven como advertencia y cuáles anticipan fallos?
9. ¿Qué secuencias de detección y confirmación superan a una coincidencia simultánea?
10. ¿Qué combinaciones parecen buenas en agregado, pero fallan al separar régimen, sesión, lado o tipo de evento?
11. ¿Qué combinaciones tienen muestra suficiente y cuáles parecen superiores por pocos casos?
12. ¿Qué combinación candidata merece una validación independiente antes de recomendar un cambio?

No debe buscar una combinación universal ganadora. Debe identificar **combinaciones adecuadas para un tipo de evento y contexto determinados**, y también cuándo dejan de funcionar. Debe distinguir presencia simultánea, orden de aparición, duración de la coincidencia, confirmación posterior y relación con el desenlace. Una coincidencia estadística no demuestra causalidad.

#### 6.13.3 Protección contra combinaciones engañosas

Toda comparación debe usar ventanas posteriores equivalentes; separar eventos aprobados, rechazados, bloqueados, no ejecutados y operaciones ejecutadas; controlar régimen, sesión, lado, volatilidad, muro y especialidad; mostrar denominadores y casos sin desenlace; separar descubrimiento de validación temporal posterior; evitar seleccionar la mejor combinación solo por haber examinado muchas; mostrar casos favorables y desfavorables; y marcar muestras insuficientes o resultados inestables como hipótesis, no como hallazgos confirmados.

### 6.14 Respuestas y propuestas de mejora basadas en evidencia

El narrador debe convertir el análisis integrado en respuestas que ayuden a tomar decisiones de ingeniería. Para cada problema u oportunidad de mejora debe entregar:

1. **Pregunta concreta** que se está resolviendo.
2. **Respuesta directa** con la conclusión principal.
3. **Localización**: capa, módulo, neurona, temporalidad, evento o etapa.
4. **Evidencia**: identificadores y ejemplos de eventos, trazas, snapshots y períodos.
5. **Magnitud**: frecuencia, duración, demora, recorrido perdido o deterioro observado, con denominadores y distribución.
6. **Condiciones**: régimen, sesión, lado, volatilidad, muros y combinaciones asociadas.
7. **Causa**: sustentada, probable, concurrente o no determinable, explicando por qué.
8. **Contraevidencia**: casos donde el componente sí funcionó y límites de la conclusión.
9. **Propuesta**: qué conviene investigar, ajustar, conservar, separar o validar; nunca presentar una hipótesis como reparación confirmada.
10. **Resultado esperado**: qué métrica observable debería mejorar y qué efecto adverso debe vigilarse.
11. **Prueba de validación** con eventos no utilizados para descubrir la propuesta.
12. **Confianza y cobertura**: respaldo, tamaño de muestra y datos faltantes.

Las propuestas se priorizan por recurrencia, impacto observado, cantidad de eventos afectados, confianza y costo/riesgo de introducir un cambio. El narrador debe distinguir problemas de datos, detección, demora, combinación, especialidad, integración y resultados de mercado que no pueden atribuirse a un componente.

El narrador puede recomendar una investigación o un cambio candidato, pero **no puede modificar código, umbrales, pesos, contratos, neuronas, clusters ni decisiones operativas**. Toda modificación requiere decisión y validación independiente fuera del narrador.


## 7. La evaluación por evento dentro de cada neurona es una responsabilidad separada

Existe una propuesta específica documentada en **README NEURONAS CON RUPTURA**. Esa propuesta establece dos etapas que deben permanecer diferenciadas:

- **Etapa A — Decisión original:** cada neurona conserva su detección, validación, criterios y resultado originales.
- **Etapa B — Evaluación posterior del evento:** después de producir la decisión original, una sección independiente de esa misma neurona evalúa el potencial de expansión, la respuesta frente al muro, la continuidad, los retrocesos y la oportunidad tardía del evento que ella originó.

Ambas etapas deben conservar resultados propios y trazables. La Etapa B no puede reescribir retrospectivamente la Etapa A ni alterar la decisión original.

El nuevo narrador global no sustituye esa evaluación individual. Su función es recibir y relacionar:

1. Lo que la neurona decidió originalmente.
2. Lo que su evaluación posterior concluyó sobre ese mismo evento, cuando esté implementada.
3. Lo que los pilares y TRIGGER registraron durante su evolución.
4. Lo que el precio hizo realmente después.

Así se podrá distinguir si la decisión inicial fue correcta, si la evaluación posterior estimó bien la continuidad y si el resultado observado confirmó ambas cosas.

### 7.1 Seguimiento de la identidad del evento

La evaluación posterior deberá seguir el mismo evento entre ciclos sin convertir los clusters puros de C2, C3 o C4 en componentes con memoria. La continuidad histórica debe permanecer en la capa de seguimiento o persistencia que corresponda, usando una identidad trazable del evento.

Cada registro debe permitir reconstruir el origen, edad, evolución y desenlace del evento.

### 7.2 Responsabilidad individual y futura evaluación de N-GEO-05

La intención futura de que cada evento asuma su propia evaluación debe documentarse, pero no implica retirar ahora N-GEO-05.

Hay que mantener diferenciados:

- **05_Ruptura:** neurona estratégica N-05, con su responsabilidad de detectar su fenómeno de ruptura.
- **NGeo05Narrator / NGeo05RuptureNeuron:** componentes N-GEO-05 relacionados con el seguimiento y análisis forense de muros y rupturas.

NGeo05Narrator es una referencia útil para la observación ex post de muros, contactos, rechazos y falsas rupturas. No es automáticamente equivalente a la futura evaluación posterior específica de cada neurona.

Cualquier decisión futura de reducir o retirar una responsabilidad de N-GEO-05 requerirá demostrar primero que los seguimientos por evento cubren sus casos, conservan trazabilidad y producen resultados comparables. No se propone retirarlo en esta fase.

## 8. Familia TREND y familia LATERAL

El narrador debe conservar la distinción entre el régimen de mercado y la especialidad de cada neurona.

### 8.1 Familia TREND

La familia tendencial actual debe evaluarse según sus especialidades y los contratos reales de sus neuronas. El narrador debe poder comparar los eventos cuando H1 presente un contexto alcista o bajista definido, sin uniformar las responsabilidades individuales.

Las neuronas actuales no deben considerarse idénticas ni evaluarse con la misma expectativa de recorrido si sus fenómenos son distintos.

### 8.2 Familia LATERAL

La familia lateral corresponde a una especialización para interpretar el rango H1: techo, piso, muros internos, ubicación del precio, presión, ataques, rechazos y espacio hasta el otro extremo.

El narrador debe poder estudiar el comportamiento del precio en H1 LATERAL y distinguir eventos laterales de eventos tendenciales. Sin embargo, la documentación de mercado advierte que la familia lateral es arquitectura objetivo y que su gobierno completo no debe presentarse como ya implementado.

El nuevo narrador es observacional: puede identificar que un régimen exige una lectura lateral, comparar el resultado de los eventos registrados y advertir que no hay una especialidad disponible; no debe habilitar, deshabilitar ni vetar neuronas por iniciativa propia.

### 8.3 No mezclar régimen y etiqueta de una temporalidad

M15 LATERAL no significa automáticamente que todo el mercado esté lateral. H1 conserva la referencia macro y M15 describe su estructura táctica. Del mismo modo, M5 puede formar un movimiento local dentro de una estructura mayor lateral.

El narrador debe conservar estas distinciones y evaluar cada evento dentro del contexto temporal que realmente existía al producirse.

## 9. Lectura global que debería entregar

La salida principal no debe ser una repetición de todos los datos ni un informe enorme en cada ciclo. Debe tener dos modos complementarios:

- **Vista integrada:** lectura compacta del estado y de los problemas activos, con referencias a la evidencia original.
- **Respuesta diagnóstica dirigida:** respuesta profunda a una pregunta, evento, neurona, combinación o período concreto, consultando las fuentes y ventanas necesarias.

Cuando se solicite una explicación o se detecte un patrón importante, el narrador debe entregar:

1. **Respuesta directa:** qué ocurre y cuál es la conclusión principal.
2. **Origen y localización:** fenómeno, capa, módulo, neurona, temporalidad y primer registro verificable.
3. **Cronología:** primera evidencia, detección, confirmación, aprobación, posible bloqueo y desenlace.
4. **Calidad del evento:** válido, oportuno, tardío, temprano no confirmado, falso, invalidado, duplicado, en curso o no evaluable.
5. **Duración y oportunidad:** cuánto permaneció activo y cuánto tiempo o recorrido útil conservó.
6. **Comportamiento posterior:** recorrido favorable/adverso, continuidad, retroceso, muro y desenlace.
7. **Relaciones y combinaciones:** qué pilares coincidieron, en qué orden, cuánto duró la relación y qué resultado se observó.
8. **Problema identificado:** dónde está, a quién afecta, con qué frecuencia aparece y qué impacto observable tiene.
9. **Propuesta de mejora:** qué conviene investigar o validar y por qué, sin ejecutar cambios.
10. **Evidencia y límites:** eventos de soporte, contraejemplos, muestra, procedencia, confianza y datos faltantes.
11. **Siguiente prueba:** qué comparación o validación puede confirmar o descartar la propuesta.

La respuesta debe identificar el evento, la etapa y la evidencia concreta que sostienen cada afirmación. La unificación debe permitir pasar de una pregunta global a un caso individual y de ese caso a su historial comparable. No exige recalcular todo el sistema en cada consulta: debe reutilizar los análisis existentes y profundizar únicamente donde la pregunta lo requiera.

## 10. Indicadores y comparaciones necesarias

Los indicadores definitivos se cerrarán después de comprobar los contratos y la disponibilidad real de datos. Como categorías de evaluación, el narrador necesitará:

- Frecuencia y duración de alineaciones, conflictos y desacoples.
- Tiempo entre primera evidencia observable, primera detección, confirmación y emisión del evento.
- Retraso medido en velas cerradas, tiempo transcurrido, pips recorridos antes de detectar y espacio restante hasta el muro.
- Duración total del evento, duración de su validez y duración de la oportunidad útil.
- Tasas de detección válida y oportuna, detección tardía, detección temprana no confirmada, falso positivo, invalidación, duplicación y casos no evaluables.
- Proporción de cambios que tuvieron continuidad posterior y frecuencia de falsas alarmas.
- Exactitud direccional evaluada contra el precio posterior, según la especialidad y el horizonte definido.
- Recorrido favorable y adverso desde la primera detección y desde la decisión original, manteniendo ambos puntos separados.
- Tiempo hasta el primer avance, confirmación, máximo favorable, invalidación y desenlace.
- Tasa de llegada al muro, rechazo, ruptura, aceptación, falsa ruptura y continuidad posterior.
- Calidad por neurona, tipo de evento, familia, régimen, temporalidad, lado y sesión.
- Rendimiento de combinaciones por contexto, orden de aparición, duración de coincidencia y muestra de validación.
- Redundancia, aporte incremental y contradicciones entre componentes.
- Frecuencia e impacto de problemas recurrentes, con casos representativos y contraejemplos.
- Cobertura, integridad, causalidad y procedencia de los registros utilizados.

Toda estadística debe mostrar denominador, período, procedencia y cantidad de observaciones. Una muestra de eventos aprobados no equivale a una muestra de operaciones ejecutadas. Tampoco debe presentarse una distribución descriptiva como prueba causal de que un componente provocó el resultado.

## 11. Principios de integridad y límites técnicos

El desarrollo futuro debe respetar estas condiciones:

1. **Solo velas cerradas** para las conclusiones que dependan de velas confirmadas.
2. **Causalidad temporal:** ninguna conclusión puede usar datos que todavía no estaban disponibles en el instante analizado.
3. **Snapshot intacto:** conservar la identidad del snapshot y la relación entre los datos que pertenecen al mismo ciclo.
4. **Procedencia explícita:** diferenciar C5 vivo, replay, reconstrucción y dato no disponible.
5. **Sin duplicación de motores:** consumir las salidas de los productores especializados en lugar de recalcularlas con fórmulas paralelas.
6. **Sin equivalencia de escalas inventada:** no sumar o comparar directamente puntuaciones que miden fenómenos distintos.
7. **Sin memoria en motores o clusters puros:** el seguimiento histórico pertenece a los narradores o mecanismos de persistencia adecuados.
8. **Sin modificación de decisiones originales:** la evaluación observacional no reescribe la salida de neuronas ni la decisión de C6.
9. **Sin gobierno operativo nuevo:** el narrador no habilita familias, bloquea entradas, cambia pesos ni envía órdenes.
10. **Sin conclusión forzada:** si no hay muestra, trazabilidad o evidencia suficiente, el resultado debe ser no determinable.

## 12. Propuesta de organización lógica

La arquitectura se divide en dos agentes independientes y secuenciales. **Primero se construye el Secretario Global de Evidencia; después, el Narrador Global Principal.** No deben convertirse en un único agente monolítico ni mezclar sus responsabilidades.

- **Secretario Global de Evidencia:** recopila, consulta, relaciona, normaliza y verifica los datos existentes de Caja Negra. Prepara expedientes completos y trazables. No diagnostica rendimiento, no decide qué combinación es mejor ni recomienda cambios.
- **Narrador Global Principal:** recibe los expedientes preparados, formula respuestas, contrasta eventos, encuentra problemas recurrentes, evalúa combinaciones y genera propuestas respaldadas. No recorre directamente cada repositorio o fuente externa ni implementa mejoras.

Cada agente tendrá contrato, pruebas, persistencia y responsabilidad propios. El Secretario podrá evolucionar sus adaptadores sin alterar el razonamiento del Narrador; el Narrador podrá mejorar sus análisis sin modificar la captura y preparación de datos.

| Área de análisis | Trabajo principal |
|---|---|
| Integridad y contexto | Unificar snapshots, tiempos, temporalidades, procedencia y régimen. |
| Relación de pilares | Comparar TREND, DIRECCIÓN, MICRODIRECCIÓN y TRIGGER sin mezclar sus funciones. |
| Cronología multitemporal | Identificar inicio, confirmación, propagación, adelanto y retraso. |
| Forense de eventos | Reconstruir qué sabía cada neurona y por qué emitió su decisión original. |
| Seguimiento ex post | Relacionar cada evento con el movimiento posterior del precio. |
| Forense de muros | Seguir contacto, rechazo, ruptura, aceptación, falsa ruptura y continuidad. |
| Diagnóstico de deficiencias | Separar hechos, causas sustentadas, hipótesis y casos no determinables. |
| Síntesis narrativa | Explicar la lectura global y formular las preguntas de investigación pendientes. |

La organización debe formar una cadena lógica: **unificación de evidencia → resolución de la pregunta → diagnóstico del problema → comparación de alternativas → propuesta de mejora → validación independiente**. Los especialistas no deben emitir decisiones independientes ni competir por autoridad operativa.

La integración debe mantener un índice o modelo común de referencias a eventos, snapshots, componentes, velas, decisiones y resultados. No reemplaza los registros originales ni crea una segunda fuente de verdad: relaciona los datos distribuidos y permite volver a la traza original. La integración inicial puede revisar el conjunto completo para conocer cobertura y relaciones; después, las respuestas deben ser dirigidas y reutilizar resultados existentes, no repetir todo el procesamiento en cada consulta.

### 12.1 Ubicación y estructura del sistema

El nuevo sistema se organizará de forma independiente dentro de:

`app/services/trading/library/narradores_globales/CEREBRO_DE_NARRADORES/`

La carpeta existente `narradores_globales/lateralidad/` permanece separada, intacta y con su responsabilidad especializada. El nuevo cerebro podrá consumir sus resultados, pero no absorberá ni reemplazará ese sistema.

```text
narradores_globales/
├── lateralidad/                         # Sistema lateral existente e independiente
├── contratos/                           # Contratos globales ya existentes
└── CEREBRO_DE_NARRADORES/
    ├── README.md                        # Arquitectura y mapa general
    ├── secretario_global/               # Reunir y preparar evidencia
    ├── narrador_global_principal/       # Analizar, responder y proponer
    ├── contratos/                       # Contratos entre agentes
    ├── conectores/
    │   ├── caja_negra/                   # Fuentes internas existentes
    │   └── externas/                     # Fuentes externas futuras y aisladas
    ├── persistencia/                     # Expedientes e índices propios
    └── pruebas/                          # Pruebas unitarias e integración
```

Esta estructura fija responsabilidades y ubicación; no afirma que la lógica de ejecución ya esté implementada. Los primeros archivos documentarán el alcance de cada carpeta. Los contratos concretos se cerrarán antes de escribir lógica de producción.

### 12.2 Responsabilidad del Secretario Global de Evidencia

El Secretario debe:

1. Consultar las fuentes existentes de Caja Negra: trazas, snapshots, narradores, analizadores, estadísticas, eventos neuronales y resultados ex post.
2. Relacionar registros por identidad de evento, `snapshotId`, `tickKey`, temporalidad, vela, neurona, decisión y resultado, respetando la identidad original.
3. Conservar referencias a archivos y registros originales; no crear una segunda fuente de verdad.
4. Detectar duplicados, huecos, datos ausentes, contradicciones, campos perdidos y diferencias entre datos vivos y replay.
5. Preparar expedientes a demanda por evento, neurona, período, régimen, combinación o pregunta.
6. Entregar datos estructurados, cronología, procedencia, tamaño de muestra, límites y referencias a la evidencia completa.
7. Permitir profundizar en la fuente original cuando un resumen no sea suficiente.

El Secretario no inventa campos ausentes, no convierte inferencias en hechos, no modifica trazas originales y no asume la evaluación analítica del Narrador Principal.

### 12.3 Responsabilidad del Narrador Global Principal

El Narrador debe recibir evidencia preparada y utilizarla para:

1. Responder preguntas de ingeniería y comportamiento de NEXUS directamente.
2. Explicar origen, detección, demora, evolución, duración, calidad y desenlace de eventos.
3. Evaluar calidad por neurona y especialidad sin comparar fenómenos incompatibles.
4. Descubrir problemas, localizarlos y cuantificar recurrencia e impacto.
5. Encontrar combinaciones y secuencias útiles por tipo de evento y contexto, incluyendo contraejemplos.
6. Comparar alternativas y proponer investigaciones o cambios candidatos con métricas esperadas y pruebas de validación.
7. Declarar qué no puede concluirse por falta de datos o muestra.

El Narrador no debe recorrer directamente todas las fuentes como mecanismo de ingestión, conectarse directamente a proveedores externos, modificar la evidencia ni implementar propuestas. Si necesita más datos, solicita al Secretario un expediente ampliado.

### 12.4 Fuentes externas futuras e independientes

La investigación de datos externos se mantendrá separada del núcleo de ambos agentes. En el futuro podrán incorporarse conectores independientes para calendario macroeconómico, noticias, datos de sesión u otras fuentes que justifique una pregunta concreta.

Cada conector tendrá contrato, validación temporal, procedencia y pruebas propias. Entregará sus datos al Secretario mediante el contrato común de evidencia. El Secretario decidirá cómo incorporarlos al expediente y el Narrador los consumirá como contexto opcional, distinguiendo dato interno y externo, hora de publicación, hora del evento y disponibilidad real en el momento analizado.

La ausencia de una fuente externa nunca debe bloquear el análisis interno. Añadir o modificar conectores no debe obligar a cambiar el núcleo analítico del Narrador ni los componentes operativos de NEXUS.

### 12.5 Aislamiento y protección de NEXUS

Ambos agentes son subsistemas observacionales de Caja Negra, no etapas del pipeline C0→C8. No pueden introducir dependencias, esperas o llamadas en la ruta operativa ni modificar snapshots, motores, clusters, orquestadores, neuronas, C6, riesgo o ejecución.

La comunicación entre Secretario y Narrador se realizará mediante contratos explícitos y datos preparados. Cada agente tendrá pruebas propias y pruebas de integración. Una falla del Secretario, del Narrador o de una fuente externa no puede impedir que NEXUS opere ni alterar una decisión de trading.

## 13. Secuencia de desarrollo propuesta

La construcción debe realizarse en orden y con validación de datos antes de modificar cualquier productor.

### Fase 0 — Inventario y contrato de datos

- Identificar los campos originales disponibles de cada pilar, trigger, muro y neurona.
- Identificar qué campos están presentes en la traza completa y cuáles se pierden en snapshots resumidos.
- Confirmar identidad de eventos, snapshot, vela cerrada, temporalidad y procedencia.
- Documentar los datos ausentes y las diferencias entre C5 vivo y replay.

**Resultado esperado:** contrato de entrada verificable y mapa de procedencia. Sin cambios a la lógica de los productores.

### Fase 1 — Construcción del Secretario Global de Evidencia

- Implementar primero los lectores y adaptadores de las fuentes internas existentes de Caja Negra.
- Relacionar registros mediante identidad de evento, snapshot, tick, vela, temporalidad, neurona, decisión y resultado.
- Conservar referencias a los registros originales y la procedencia de cada campo.
- Identificar duplicados, huecos, campos perdidos, diferencias entre vivo y replay y períodos sin seguimiento suficiente.
- Reutilizar los resultados de TrendDirectionNarrator, TrendDirectionIntelligence, ForensicNarrator, K1OutcomeAnalyzer, NGeo05Narrator, NarradorLateralReader y PeriodPartitioner, sin duplicar sus cálculos.
- Preparar expedientes completos y ampliables por evento, neurona, período, régimen, combinación o pregunta.

**Resultado esperado:** Secretario funcional que entrega evidencia integrada, verificable y trazable hasta su fuente original.

### Fase 2 — Validación del Secretario y cierre de contratos

- Comprobar que puede reconstruir expedientes completos desde las trazas originales.
- Verificar identidad, cronología, procedencia, ausencia de duplicación y tratamiento de datos faltantes.
- Probar consultas por evento, neurona, período y combinación, y permitir ampliaciones cuando el expediente inicial no sea suficiente.
- Confirmar que la ausencia de una fuente se declara sin inventar resultados ni bloquear las demás fuentes.

**Resultado esperado:** contratos del Secretario estabilizados y expedientes reproducibles con cobertura documentada.

### Fase 3 — Construcción del Narrador Global Principal

- Implementar el agente analítico separado, consumidor de los expedientes y contratos publicados por el Secretario.
- Responder preguntas dirigidas por evento, neurona, problema, período o combinación.
- Reconstruir origen, demora, ciclo de vida y calidad de detecciones utilizando los expedientes.
- Descubrir problemas, comparar combinaciones y proponer mejoras con evidencia, límites y contraejemplos.
- Solicitar ampliaciones al Secretario cuando falten datos; no crear lectores paralelos ni conexiones directas a las fuentes.

**Resultado esperado:** Narrador capaz de producir diagnósticos y propuestas sustentadas, sin asumir la recopilación del Secretario.

### Fase 4 — Fuentes externas independientes (futuro)

- Incorporar conectores externos solo cuando una pregunta de investigación justifique esos datos.
- Mantener cada conector fuera del código central del Secretario y del Narrador.
- Entregar datos al Secretario mediante contratos con procedencia y referencias temporales explícitas.
- Comprobar que el análisis interno sigue funcionando cuando una fuente externa no está disponible.

**Resultado esperado:** ampliación futura sin acoplar el Narrador a proveedores ni comprometer las fuentes internas. No es requisito de la primera versión.

### Fase 5 — Priorización de problemas y propuestas de mejora

- Ordenar problemas por recurrencia, impacto observado, cantidad de eventos afectados y confianza de la evidencia.
- Diferenciar problemas de detección, retraso, duplicación, pérdida de eventos, mala integración, datos insuficientes y limitaciones propias de una especialidad.
- Presentar alternativas de combinación por tipo de evento y régimen, con casos a favor, casos en contra y muestra de validación.
- Para cada propuesta, definir qué métrica debería mejorar, qué riesgo lateral puede aparecer y cómo comprobarla fuera de la muestra de descubrimiento.
- Entregar recomendaciones para revisión humana; no ejecutar modificaciones.

**Resultado esperado:** una cartera priorizada de problemas y propuestas comprobables. No se anticipa en esta fase la retirada de N-GEO-05 ni la modificación de las neuronas existentes.

## 14. Criterios para considerar útil al nuevo narrador

La propuesta se considerará correctamente materializada cuando pueda:

- Unificar y relacionar la evidencia existente sin duplicar los cálculos de los analizadores especializados ni perder la procedencia original.
- Responder preguntas concretas sobre el origen, la detección, la evolución y el desenlace de un evento.
- Identificar dónde se generó el primer registro, qué componente detectó el fenómeno y cuáles lo recibieron o confirmaron después.
- Medir la demora entre la primera evidencia observable y la detección real, distinguiéndola de la demora de confirmación o persistencia.
- Determinar cuánto duró cada evento, cuánto tiempo conservó validez y cuándo dejó de representar una oportunidad útil.
- Distinguir detecciones válidas y oportunas, tardías, tempranas no confirmadas, falsas, invalidadas, duplicadas y no evaluables.
- Evaluar calidad por neurona y especialidad, incluyendo resultados por régimen, temporalidad, sesión, lado y tipo de evento.
- Identificar problemas recurrentes, localizar la etapa responsable y cuantificar su frecuencia e impacto observado.
- Descubrir combinaciones útiles para eventos y contextos concretos, y comprobar que no son producto de muestras pequeñas o selección retrospectiva.
- Comparar alternativas y presentar propuestas de mejora con evidencia, contraejemplos, confianza, efecto esperado y prueba de validación.
- Reconstruir la lectura del mercado en el instante de cada evento sin utilizar información futura.
- Explicar con datos por qué TREND y DIRECCIÓN estaban alineados o desacoplados.
- Mostrar si el precio alcanzó, rechazó, atravesó y aceptó un muro.
- Separar deficiencias del pilar, trigger, neurona, contexto, muro, integración y calidad de datos.
- Mostrar resultados por familia TREND y LATERAL sin afirmar que una familia futura ya está implementada.
- Responder directamente qué se sabe, qué se sospecha, qué conviene investigar y qué no puede determinarse.
- Producir una herramienta de diagnóstico y mejora de NEXUS sin intervenir en su operación.

## 15. Decisión de alcance de esta propuesta

Esta propuesta establece la necesidad, las responsabilidades, las fuentes, los límites y las preguntas que deberá cubrir el nuevo narrador global integrador.

**No autoriza por sí misma:**

- Modificar TREND, DIRECCIÓN, MICRODIRECCIÓN o TRIGGER.
- Modificar los clusters o sus ventanas.
- Cambiar los criterios de aprobación de las neuronas.
- Añadir vetos o nuevas reglas a C5 o C6.
- Cambiar el gobierno de familias TREND/LATERAL.
- Alterar C7 o C8.
- Retirar N-GEO-05.
- Reemplazar los narradores especializados existentes.

El siguiente paso técnico será cerrar primero el contrato de entrada y salida del Secretario Global, construirlo y validar sus expedientes. Solo después se cerrará el contrato del Narrador Global Principal y se implementará su capacidad de diagnóstico. Los conectores externos quedan como ampliaciones futuras e independientes.

---

**Conclusión:** NEXUS necesita un narrador que no se limite a mostrar qué dijo cada componente por separado. Necesita relacionar esas lecturas con el tiempo, con los demás pilares, con cada evento neuronal y, sobre todo, con lo que el precio terminó haciendo. Ese es el objetivo de este nuevo cerebro observacional: explicar quién detectó, quién confirmó, quién llegó tarde, qué evento fue válido, qué muro respondió y qué evidencia permite atribuir cada resultado, sin convertirse en otro decisor del sistema.
