# Propuesta documental — Neuronas especializadas para eventos en H1 lateral

**Sistema:** NEXUS · EUR/USD  
**Fecha:** 25-12-2026  
**Estado:** **PROPUESTA PENDIENTE DE VALIDACIÓN. NO IMPLEMENTADA.**  
**Alcance:** diseño conceptual de la futura familia de neuronas para lateralidad H1. Este documento no autoriza cambios en el código operativo.

---

## 1. Propósito y decisión propuesta

La lateralidad H1 no significa que el mercado esté inmóvil. Significa que el precio se desplaza dentro de una estructura macro delimitada por un techo y un piso, con posibles muros intermedios. En ese espacio pueden aparecer movimientos aprovechables en ambas direcciones, pero sus recorridos y continuidad dependen de la ubicación del precio y de las barreras que encuentre.

La propuesta es especializar las futuras neuronas laterales en **dos clases de eventos distintas**:

1. **Respuesta en los límites del canal H1:** detectar un rechazo real del techo o del piso y observar el recorrido posterior hacia el interior del canal.
2. **Desplazamiento dentro del canal:** detectar recorridos direccionales que nacen en zonas interiores y avanzan hacia el siguiente muro o zona relevante.

Se propone **no crear todavía una tercera neurona exclusiva para la ruptura del canal**. La disputa posterior a una ruptura y la recuperación hacia la lateralidad ya tienen responsabilidades implementadas en la máquina de estados lateral. Antes de duplicar esa lógica con otra neurona, debe comprobarse en la evidencia de Caja Negra si existe una función de evento operativo que el sistema actual no cubra.

La decisión de dos neuronas es una propuesta de arquitectura, no una conclusión estadística ni una autorización de implementación.

## 2. Principios que deben conservarse

- **H1 define el marco geométrico macro:** techo, piso, punto medio y muros interiores del canal congelado.
- **M5 conserva la autoridad operacional:** las detecciones y confirmaciones operativas deben respetar la vela cerrada y la causalidad del ciclo. M15 aporta contexto táctico; H1 aporta la geometría y el régimen macro.
- **Las neuronas laterales tienen especialización propia:** no se deben convertir las neuronas tendenciales actuales en neuronas laterales.
- **Se reutiliza la información ya producida:** la familia lateral debe consumir los motores, clusters y contratos existentes. No se plantea modificar C1–C6 para adaptar los componentes compartidos a la lateralidad.
- **Cada neurona conserva la propiedad de su evento:** no debe depender de otra neurona como simple respaldo ni duplicar la clase de evento de otra.
- **La aprobación del evento y su evolución posterior son fases distintas:** primero se determina si ocurrió el evento original; solo después se evalúa su desarrollo.
- **No se fijan aquí umbrales, fórmulas ni parámetros nuevos:** deben derivarse de la evidencia histórica y de pruebas comparables, no de valores arbitrarios.

## 3. Neurona propuesta 1 — Rechazo de límite y retorno al interior

### 3.1 Responsabilidad

Detectar eventos que se originan cuando el precio llega a una zona relevante del **techo o piso principal del canal H1** y demuestra rechazo hacia el interior.

La neurona debe reconocer las dos variantes:

- **Rechazo del techo:** el precio prueba la zona superior y posteriormente muestra evidencia de que no logra sostenerse por encima; el movimiento se desarrolla hacia el interior, inicialmente en dirección al punto medio.
- **Rechazo del piso:** el precio prueba la zona inferior y posteriormente muestra evidencia de que no logra sostenerse por debajo; el movimiento se desarrolla hacia el interior, inicialmente en dirección al punto medio.

### 3.2 Qué debe distinguir

La cercanía al techo o al piso **no constituye por sí sola un evento**. Tampoco debe considerarse un rechazo confirmado el simple hecho de que una vela entre en la zona de un muro.

La aprobación original necesita evidencia de respuesta del precio: prueba del límite, rechazo y desplazamiento confirmado hacia el interior, según las reglas que se definan y validen posteriormente. Debe diferenciar:

- aproximación al límite;
- contacto o entrada en la zona;
- intento de ruptura;
- rechazo confirmado;
- retorno ya desarrollado hacia el interior.

Así se evita tratar cada toque como un rebote y se evita aprobar eventos cuando el precio todavía está presionando el muro o está rompiéndolo.

### 3.3 Evaluación posterior a la aprobación

Después de aprobar el evento original, esta misma neurona tendrá su propia sección interna de evaluación de desarrollo, siguiendo la arquitectura de las neuronas existentes que evalúan la evolución de eventos con ruptura.

Esa sección debe observar, como mínimo:

- **Continuidad:** si el precio sigue alejándose del límite rechazado o si pierde progresión.
- **Expansión:** cuánto recorrido desarrolla desde el rechazo y si alcanza el punto medio o una barrera interior.
- **Ruptura:** si el movimiento posterior invalida el rechazo y vuelve a atravesar el límite, o si aparece una ruptura real del canal en sentido contrario al rechazo.

El punto medio es la primera referencia natural de desarrollo, no una promesa de objetivo. La continuación hacia el lado opuesto del canal solo debe evaluarse cuando exista recorrido, espacio disponible y evidencia de continuidad suficientes. Los muros interiores pueden interrumpir o modificar ese desarrollo.

**Distinción importante:** la ruptura del evento de rechazo y la ruptura macro del canal H1 no son necesariamente el mismo hecho. La evaluación debe registrar por separado la invalidación del rechazo local y el cambio de estado del canal completo.

## 4. Neurona propuesta 2 — Recorrido interior del canal

### 4.1 Responsabilidad

Detectar desplazamientos direccionales cuyo origen está **dentro del corredor H1**, sin exigir que previamente haya ocurrido un rechazo del techo o del piso.

Esta neurona cubre una clase diferente: el precio ya está en una zona interior y desarrolla un recorrido desde su ubicación actual hacia el siguiente muro interior, el punto medio, otra zona de referencia o uno de los límites principales.

Puede observar movimientos alcistas o bajistas. La dirección depende del recorrido que el precio esté desarrollando, no de una obligación de operar siempre hacia el centro ni de una dirección fija para toda la lateralidad.

### 4.2 Diferencia respecto de la primera neurona

No debe ser un mecanismo de respaldo que se active únicamente cuando la neurona 1 no detecta nada o entrega una señal débil.

Su evento es independiente:

- La neurona 1 es propietaria de los rechazos confirmados en los límites principales.
- La neurona 2 es propietaria de los recorridos que nacen y se desarrollan dentro del canal.

Por tanto, la neurona 2 no necesita que haya ocurrido un toque del techo o del piso. Debe identificar el origen del recorrido, el sentido del desplazamiento, la zona de destino y las barreras que se interponen.

### 4.3 Qué debe distinguir

La ubicación del precio dentro del canal no basta para aprobar un recorrido. Debe existir progresión direccional verificable. La neurona debe diferenciar:

- precio ubicado en una zona interior sin desplazamiento confirmado;
- oscilación o alternancia alrededor de una zona;
- inicio de un recorrido;
- recorrido con continuidad hacia la siguiente barrera;
- recorrido detenido, debilitado o rechazado por un muro intermedio.

No debe confundir una oscilación local con un desplazamiento completo ni asumir que el punto medio es siempre origen o destino. La ruta depende de la ubicación inicial y de los muros activos.

### 4.4 Evaluación posterior a la aprobación

Una vez aprobado el evento de recorrido interior, la neurona tendrá su propia sección interna de evaluación:

- **Continuidad:** si mantiene la progresión en el sentido del evento.
- **Expansión:** qué distancia desarrolla y qué barreras alcanza o atraviesa.
- **Ruptura:** si supera de forma confirmada el muro que delimita el tramo, si fracasa ante él o si la evolución invalida el recorrido aprobado.

La evaluación debe reconocer el siguiente muro relevante y el espacio disponible hasta él. No debe asumir que todo el ancho del canal está libre para el desplazamiento.

## 5. Tercera responsabilidad considerada — Disputa posterior a la ruptura

Se estudió la posibilidad de una tercera neurona especializada en vigilar qué sucede después de que el precio rompe la protección del canal: si rompe la siguiente protección macro, si consolida una salida real de la lateralidad o si el movimiento fracasa y retorna al corredor.

**Por ahora no se propone implementarla como una tercera neurona.**

La razón es que el subsistema actual ya tiene una máquina de estados que cubre parte sustancial de esa responsabilidad:

- mantiene el estado de lateralidad protegida;
- abre una transición en disputa cuando se rompe una protección;
- evalúa confirmación de régimen tendencial mediante cierres y continuidad;
- puede regresar a lateralidad protegida cuando la ruptura se recupera o el precio vuelve al canal sin continuidad;
- mientras la transición no está resuelta, puede mantener las familias LATERAL y TREND como opciones de observación.

La máquina de estados no equivale a una neurona de evento ni genera por sí sola una entrada operativa. Sin embargo, ya administra el ciclo de disputa del régimen. Crear una tercera neurona con la misma responsabilidad podría duplicar estados, confirmaciones y registros.

La tercera neurona solo debería reconsiderarse si el análisis de Caja Negra demuestra una responsabilidad adicional y diferenciada que la máquina de estados no cubre, por ejemplo, un evento operativo específico de continuación después de la primera protección rota hacia una segunda protección macro. Eso tendría que definirse como una clase de evento propia, no como una copia del monitor de transición.

## 6. Arquitectura de dos fases por neurona

Las dos neuronas propuestas deben seguir una secuencia común de alto nivel, manteniendo criterios específicos para cada clase de evento.

### Fase A — Detección y aprobación original

La neurona determina si se ha producido su evento:

- identifica el contexto y la zona de origen;
- reconoce la condición concreta de su clase de evento;
- comprueba la evidencia de confirmación;
- aprueba o rechaza el evento original;
- registra el instante, dirección, ubicación y referencias estructurales relevantes.

La evaluación de desarrollo no debe intervenir para fabricar retroactivamente la aprobación del evento. Primero debe existir una aprobación original válida.

### Fase B — Evaluación de evolución del evento aprobado

Después de la aprobación, la neurona activa su sección interna propia para evaluar:

1. **Continuidad:** persistencia o pérdida de la progresión.
2. **Expansión:** recorrido desarrollado frente al espacio disponible y las barreras siguientes.
3. **Ruptura:** superación, recuperación o invalidación de las protecciones relevantes.

Aunque ambas neuronas compartan estos tres ejes de evaluación, no deben compartir una interpretación ciega de sus resultados. Un rechazo en el techo y un recorrido que nace junto a un muro interior tienen orígenes, referencias y condiciones de invalidación diferentes.

La evaluación posterior debe conservar la identidad del evento aprobado y su cronología. Debe registrar qué información estaba disponible en cada cierre, sin utilizar velas futuras para justificar una decisión anterior.

## 7. Qué existe actualmente en el código

La propuesta parte de un subsistema lateral que ya existe como observador y gestor del estado del canal. No parte de una implementación vacía.

### 7.1 DetectorCanalLateralH1

Archivo: [DetectorCanalLateralH1.ts](./DetectorCanalLateralH1.ts)

- Usa la geometría macro H1 para iniciar un canal lateral cuando se cumplen las condiciones configuradas.
- Construye el canal con techo, piso, punto medio, anchura y referencias temporales.
- Extrae muros interiores de soporte y resistencia.
- Puede sincronizar el canal congelado, ampliando los límites cuando aparece una nueva oscilación que ensancha el corredor sin que el precio haya roto esa protección.
- Calcula la ubicación del precio dentro o fuera del canal y las distancias a los límites y muros observados.

Este componente aporta la geometría y la localización que las futuras neuronas podrían consumir. No sustituye la detección especializada de sus eventos.

### 7.2 EvaluadorPresionH1

Archivo: [EvaluadorPresionH1.ts](./EvaluadorPresionH1.ts)

- Identifica el lado atacado según la ubicación y la información contextual de H1, M15 y M5.
- Busca el muro interior relevante en la dirección del ataque.
- Utiliza distancias y condiciones configuradas para emitir una alerta de presión o ataque.
- Evalúa condiciones de continuidad direccional para una posible salida.

**Límite actual:** una alerta de ataque o presión no equivale a un rechazo confirmado. El componente actual no demuestra por sí mismo que el precio haya rechazado el muro ni que haya recorrido después hasta el punto medio o el límite opuesto. Tampoco sustituye las dos neuronas propuestas.

### 7.3 MaquinaEstadosLateralidad

Archivo: [MaquinaEstadosLateralidad.ts](./MaquinaEstadosLateralidad.ts)

Maneja los estados:

- LATERALIDAD_PROTEGIDA
- TRANSICION_EN_DISPUTA
- REGIMEN_TENDENCIAL

Controla ataques a muros interiores, rupturas, confirmación de transición, recuperación de protecciones y retorno a lateralidad protegida. En la disputa puede mantener las familias LATERAL y TREND como opciones de observación hasta resolver el régimen.

Este componente es la razón principal para no añadir ahora una tercera neurona que replique el seguimiento de ruptura y transición.

**Observación importante sobre los contadores:** los contadores actuales rebotes_piso y rebotes_techo aumentan cuando el precio entra en la zona de un límite después de no haber estado en esa zona en el ciclo anterior. Eso registra una nueva entrada o toque de zona; no exige que después exista rechazo confirmado y desplazamiento de alejamiento. Por tanto, los valores mostrados como «rebotes» no deben utilizarse como prueba de rebotes completados ni como estadística validada de rechazos.

### 7.4 NarradorGlobalLateral y Caja Negra

Archivos:

- [NarradorGlobalLateral.ts](./NarradorGlobalLateral.ts)
- [CajaNegraNarradorLateral.ts](../persistencia/CajaNegraNarradorLateral.ts)
- [NarradorLateralReader.ts](../../../../../../api/caja_negra/NarradorLateralReader.ts)

El Narrador Global Lateral observa información de C1–C5, mantiene episodios y registra cambios de ubicación, presión, estado y hitos del canal. Su función es observacional; no sustituye las neuronas de evento propuestas.

La persistencia lateral registra el estado activo, el índice de episodios, los episodios por fecha y el resumen diario. La Caja Negra dispone de una ruta de lectura y una pestaña de visualización para este subsistema. El lector está separado de los registros principales de decisiones y aprobaciones de neuronas.

### 7.5 Gobierno de la familia lateral

Archivo: [GobiernoRegimenCapa6.ts](../../../../signal/EURUSD/Scalping/GobiernoRegimenCapa6.ts)

En el estado auditado:

- FAMILIAS_NEURONAS_CAPA6.LATERAL está reservada y no contiene neuronas.
- MODO_GOBIERNO_CAPA6_VIGENTE permanece en SOLO_OBSERVACION.
- En ese modo, el gobierno no bloquea la ejecución de las neuronas mediante la selección de familia.

Por ello, el narrador lateral actual y sus recomendaciones no significan que exista ya una familia lateral operativa habilitada.

## 8. Qué validan —y qué no— las pruebas actuales

El archivo [NarradorGlobalLateral.test.ts](./NarradorGlobalLateral.test.ts) contiene escenarios NL-01 a NL-09 para el inicio del episodio, congelación del canal, recorrido interior, presión ante muros, ruptura de muro, retorno a lateralidad protegida, confirmación de régimen tendencial y persistencia/reanudación.

Estas pruebas sirven para verificar comportamientos programados de la máquina de estados y del narrador ante datos sintéticos.

**No demuestran:**

- que los rechazos del techo y del piso sean eventos rentables;
- cuántos toques terminan en rechazo real;
- cuánto tarda el precio en llegar al punto medio;
- qué proporción de recorridos interiores alcanza el siguiente muro;
- qué recorridos se detienen, se revierten o terminan en ruptura;
- qué clase de evento ofrece mejor oportunidad o menor demora;
- que los umbrales actuales sean óptimos para el mercado real.

La prueba de un escenario sintético no debe presentarse como rendimiento histórico ni como validación de una futura neurona.

## 9. Validación histórica necesaria antes de implementar

Antes de fijar umbrales o escribir las dos neuronas, se debe analizar la evidencia real de Caja Negra por episodio H1 lateral. Como mínimo, la revisión deberá separar:

### Para la neurona 1 — Límites

- pruebas del techo y del piso;
- simples entradas en zona frente a rechazos confirmados;
- intentos de ruptura que continúan frente a intentos que fracasan;
- recorrido posterior desde el límite hasta el primer muro interior y el punto medio;
- tiempo y distancia hasta la confirmación y hasta la pérdida de continuidad;
- casos en que el precio vuelve a romper el mismo límite.

### Para la neurona 2 — Interior

- zona real de origen del recorrido;
- dirección y distancia desarrollada;
- muro interior o límite que actuó como siguiente barrera;
- proporción de recorridos que alcanzan esa barrera;
- recorridos detenidos, oscilatorios o revertidos;
- tiempo hasta la confirmación y hasta el agotamiento o invalidación.

### Para la transición de ruptura

- primera protección vulnerada;
- tiempo que permanece el episodio en disputa;
- recuperación de la protección o confirmación tendencial;
- continuidad posterior y relación con la siguiente protección macro;
- casos que justifiquen una responsabilidad de evento separada de la máquina de estados.

La revisión debe respetar la cronología: cada evento se evalúa con información disponible en ese momento. Los resultados deben separar detección, aprobación, evolución posterior y desenlace. No se deben mezclar tasas de contacto con tasas de rechazo confirmado.

Solo después de esta revisión se podrán proponer fórmulas, umbrales, ventanas y criterios de activación. Los parámetros deben justificarse con muestras y pruebas fuera de muestra cuando exista volumen suficiente.

## 10. Límites de implementación

Esta propuesta **no modifica ni solicita modificar**:

- C1, C2, C3 o sus motores matemáticos;
- clusters compartidos o sus contratos;
- neuronas tendenciales actuales;
- orquestadores y responsabilidades de C5;
- decisión central de C6;
- cálculo de riesgo de C7;
- ejecución de C8;
- máquina de estados lateral existente.

La futura implementación debe limitarse a las neuronas laterales especializadas, sus pruebas y la integración expresamente aprobada. Cualquier dato que se demuestre indispensable y no exista en los contratos actuales deberá documentarse como una carencia independiente; no será motivo para alterar silenciosamente los motores o clusters compartidos.

## 11. Conclusión

La propuesta queda definida así:

| Elemento | Responsabilidad | Estado propuesto |
|---|---|---|
| **Neurona 1 — Rechazo de límite** | Rechazo confirmado del techo o piso H1 y evaluación del retorno hacia el interior. | Candidata prioritaria |
| **Neurona 2 — Recorrido interior** | Desplazamiento direccional que nace dentro del canal y avanza hacia la siguiente barrera. | Candidata prioritaria |
| **Tercera neurona — Ruptura y transición** | Vigilar una salida del canal y su continuidad hacia protecciones posteriores. | No crear todavía; revisar primero la cobertura de la máquina de estados |

Cada una de las dos neuronas candidatas tendrá detección y aprobación original propias. Después de la aprobación, cada una tendrá su propia sección de evaluación de **ruptura, expansión y continuidad**, adaptada a su clase de evento.

La prioridad inmediata es validar con episodios reales si estas dos clases están presentes, cómo se desarrollan y qué calidad tienen. La máquina de estados continuará siendo la responsable existente de observar la disputa del régimen; no se duplicará esa función sin evidencia.

**Resultado:** queda documentada una propuesta de dos neuronas laterales, con una tercera responsabilidad aplazada, y con los límites de implementación y validación establecidos. No hay código operativo implementado por este documento.
