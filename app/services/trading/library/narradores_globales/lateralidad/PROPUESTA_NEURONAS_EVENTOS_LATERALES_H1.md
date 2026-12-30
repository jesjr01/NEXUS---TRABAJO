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
- [NarradorLateralReader.ts](../../../../../api/caja_negra/NarradorLateralReader.ts)

El Narrador Global Lateral observa información de C1–C5, mantiene episodios y registra cambios de ubicación, presión, estado y hitos del canal. Su función es observacional; no sustituye las neuronas de evento propuestas.

La persistencia lateral registra el estado activo, el índice de episodios, los episodios por fecha y el resumen diario. La Caja Negra dispone de una ruta de lectura y una pestaña de visualización para este subsistema. El lector está separado de los registros principales de decisiones y aprobaciones de neuronas.

### 7.5 Gobierno de la familia lateral

Archivo: [GobiernoRegimenCapa6.ts](../../signal/EURUSD/Scalping/GobiernoRegimenCapa6.ts)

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

---

## 12. Auditoría Empírica de Lateralidades Reales (9 Jornadas · 1,026 Ticks C5) y Propuesta Concreta de Integración

**Fecha de auditoría:** 25 de Diciembre de 2026  
**Muestra auditada en disco (`CAJA_NEGRA`):**
- Episodio persistido en `narradores_globales/lateralidad/`: `LAT-H1-20261224-01` (`2026-12-24T07:00:00Z` a `19:55:00Z`, 33 hitos).
- Serie histórica viva de 9 días (`2026-12-14` a `2026-12-24`): **1,026 ticks `TRACE-C5-ORQUESTADOR`** emparejados con `NEURONAS-C6`, de los cuales **944 ticks** corresponden a contexto lateral (`macro_h1 = LATERAL` o precio contenido dentro de `macro_range_zones[0]`), evaluados contra velas futuras reales M5 a horizontes de **6 velas (30 min)** y **12 velas (60 min)**.

---

### 12.1. Qué ve y qué expone hoy el Sistema Lateral (y qué le falta)

#### A) Lo que SÍ calcula y expone hoy (`NarradorGlobalLateralOutput`)
- **Canal H1 (`canal_h1`):** `techo_precio`, `techo_zona`, `midpoint`, `piso_precio`, `piso_zona`, `ancho_pips` y un `muro_interno_vigilado` (`INTACTO` / `ATACADO` / `ROTO` / `RECUPERADO`).
- **Ubicación (`ubicacion_precio`):** `precio_actual`, `mitad_canal` (`MITAD_SUPERIOR`, `MITAD_INFERIOR`, `FUERA_TECHO`, `FUERA_PISO`), `pct_canal` (`0–100%`), `dist_piso_zona_pips`, `dist_techo_zona_pips` y `dist_muro_interno_pips`.
- **Régimen y alertas:** `estado_regimen` (`LATERALIDAD_PROTEGIDA`, `TRANSICION_EN_DISPUTA`, `REGIMEN_TENDENCIAL`), `sub_estado` y `alertas`.

#### B) Hallazgos y brechas reales detectadas en la auditoría
1. **El mapa espacial está incompleto cuando no hay ataque activo:** hoy `canal_h1` solo expone **un** `muro_interno_vigilado` (el de la dirección atacada) y `dist_muro_interno_pips` puede venir `null`. Para que las neuronas laterales **sepan SIEMPRE dónde están**, hace falta exponer un **`MapaEspacialLateral` completo en cada tick** con:
   - Zona exacta actual (`EN_ZONA_TECHO`, `EN_ZONA_PISO`, `EN_ZONA_MURO_INTERNO`, `INTERIOR_LIBRE`, `FUERA_TECHO`, `FUERA_PISO`).
   - `dist_midpoint_pips` y posición respecto al centro (`POR_ENCIMA_MIDPOINT` / `POR_DEBAJO_MIDPOINT`).
   - Próximo muro interior **por arriba** (referencia, precio, zona, distancia en pips, estado) y próximo muro interior **por abajo**, además de los bordes H1.
   - Espacio estructural limpio hacia arriba (`espacio_arriba_pips`) y hacia abajo (`espacio_abajo_pips`) dentro del corredor congelado.
2. **Duplicación de borde como muro interno en `DetectorCanalLateralH1.ts`:** en `LAT-H1-20261224-01`, el piso era `SUPPORT_7_P167_1.06646`, pero cuando el pivote se desplazó a `SUPPORT_7_P165_1.06646` (mismo precio dentro de `piso_zona`), `extractInternalWalls` solo filtró por `level_ref !== pisoRef` e insertó el mismo piso como muro interno. Debe filtrarse además por solapamiento de zona con `piso_zona` / `techo_zona`.
3. **Disputa prematura por muro interno cercano al midpoint (`LAT-H1-20261224-01`):** el canal medía **83.1 pips** (`1.06626`–`1.07457`, `midpoint = 1.070415`, `rebotes_techo = 0`, `rebotes_piso = 0`). Al romperse `RESISTANCE_8_P291_1.06937` a las `14:15:00Z` (`px = 1.07064`, a solo 2.2 pips sobre el midpoint y **39.3 pips por debajo del techo**), el episodio entró en `TRANSICION_EN_DISPUTA` (`ATACANDO_FRONTERA_FINAL`) y siguió ahí hasta `19:55:00Z` en `1.07084`. Las neuronas laterales **no deben confundir** una ruptura interior en el centro del rango con estar pegadas a la frontera final H1.
4. **¿Debe el Sistema Lateral avisarle a una neurona si esta no detectó nada (*"mira veo esto"*)?**
   - **SÍ como mapa espacial y contexto obligatorio** en cada tick (dónde está el precio, distancias, estado de muros y alertas).
   - **NO como señal ni empujón para forzar `ENTRY_FOUND`:** las alertas de `EvaluadorPresionH1` detectan cercanía/ataque, no rechazo confirmado ni recorrido limpio. Forzar o activar una neurona por cercanía provocaría aprobar rupturas en contra.
   - **SÍ en observabilidad de Caja Negra:** cuando el Sistema Lateral observe toque en borde o recorrido interior limpio y ninguna neurona lateral dispare, registrarlo como *"escenario lateral observado sin disparo neuronal"* para auditoría.

---

### 12.2. Resultados Empíricos: Comportamiento de Neuronas, Pilares y Clústeres en Lateralidad Real

#### A) Qué hicieron las 5 neuronas actuales dentro de los 944 ticks laterales (`NEURONAS-C6`)

| Neurona actual | Estados en ticks laterales | Señales evaluables (`ENTRY_FOUND`) | MFE / MAE medio 6v (30m) | MFE / MAE medio 12v (60m) | Acierto ≥5p / ≥10p (12v) | Diagnóstico real |
|---|---|---:|---:|---:|---:|---|
| **`04_rebote`** | `NOT_APPLICABLE: 913`, `SEEKING_ENTRY: 31`, **`ENTRY_FOUND: 0`** | **0** | — | — | — | **Ciega en giros laterales:** exige `M15_TREND` a favor (`04_Rebote.ts` bloquea con `M15_TREND_AGAINST`), por lo que jamás captura un rebote contra tendencia previa en límites H1. |
| **`05_ruptura`** | `NOT_APPLICABLE: 614`, `SEEKING_ENTRY: 326`, `ENTRY_FOUND: 4` | 3 | `-0.07p / 9.87p` | `-0.07p / 12.60p` | `0.0% / 0.0%` | Muy destructiva dentro del rango lateral (falsas rupturas contra muros H1/M15). |
| **`02_reversion`** | `NOT_APPLICABLE: 840`, `SEEKING_ENTRY: 89`, `ENTRY_FOUND: 15` | 13 | `2.35p / 6.72p` | `4.15p / 9.78p` | `46.2% / 0.0%` | Sufre retrocesos adversos fuertes (`MAE` más del doble que `MFE`). |
| **`01_trend_continua`** | `NOT_APPLICABLE: 835`, `SEEKING_ENTRY: 80`, `ENTRY_FOUND: 29` | 29 | `3.07p / 2.58p` | `7.02p / 3.69p` | **`69.0% / 44.8%`** | Solo entra cuando hay tramos direccionales claros; buena calidad cuando logra activarse. |
| **`03_pullback`** | `NOT_APPLICABLE: 597`, `SEEKING_ENTRY: 318`, `ENTRY_FOUND: 29` | 28 | **`4.04p / 2.15p`** | **`6.93p / 3.61p`** | `50.0% / 32.1%` | Mejor relación MFE/MAE entre las actuales en tramos con retroceso ordenado. |

#### B) Qué clústeres, pilares y gatillos funcionan (y cuáles fallan) dentro de lateralidad real

| Señal / Combinación evaluada en ticks laterales | Muestra (`n`) | MFE / MAE 6v | MFE / MAE 12v | ≥5p / ≥10p (12v) | Rol recomendado |
|---|---:|---:|---:|---:|---|
| `MICRO_CLEAR` solo (sin mapa ni ER) | 370 | `2.58p / 3.43p` | `4.40p / 5.13p` | `37.6% / 12.4%` | **NO usar como gatillo aislado** (expectativa negativa; mucho ruido en rango). |
| `MICRO_CLEAR + TRIGGER_CONFIRMED` solos | 277 | `2.52p / 3.55p` | `4.51p / 5.35p` | `37.5% / 13.4%` | **NO usar solos** (el Trigger en rango sin filtro espacial o de eficiencia queda atrapado). |
| `M5_DIR + MICRO_CLEAR` (sin borde ni ER) | 204 | `2.31p / 4.01p` | `4.23p / 5.57p` | `35.3% / 12.3%` | **NO usar sin filtro `ER` o zona de borde.** |
| `TRIGGER_CONFIRMED + fakeout<=0.35 + space>=8p` (sin ER) | 368 | `3.01p / 3.40p` | `5.18p / 5.43p` | `41.0% / 19.8%` | Insuficiente por sí solo sin filtro de eficiencia direccional (`ER`) o límite lateral. |
| `M5_DIR` con **`ER >= 0.25`** | 196 | **`3.69p / 2.49p`** | **`5.85p / 3.98p`** | `47.7% / 23.1%` | **Filtro clave:** exigir `ER >= 0.25` invierte el ratio MFE/MAE a positivo. |
| `M5_DIR (ER >= 0.25) + fakeout_probability <= 0.35` | 194 | **`3.71p / 2.50p`** | **`5.88p / 3.99p`** | `47.9% / 23.2%` | Filtro de calidad y limpieza microestructural para recorridos. |
| `EventMemory` (`REJECTION_SUPPORT` / `RESISTANCE`, `bars<=3`) | 100 | **`3.35p / 2.15p`** | **`5.98p / 3.85p`** | `43.0% / 20.0%` | **Motor base ideal de rechazo** en bordes (ratio 1.55x favorable vs adverso). |
| **Borde H1 (`<=20%` o `>=80%`) + `MICRO_CLEAR` hacia el interior** | 53 | **`3.58p / 2.66p`** | **`5.47p / 4.43p`** | `41.5% / 22.6%` | **Gatillo rápido efectivo en bordes:** el mismo `MICRO_CLEAR` se vuelve positivo en el extremo apuntando al centro. |
| **Borde H1 (`<=25%` o `>=75%`) + `TRIGGER_CONFIRMED` hacia el interior** | 128 | **`3.37p / 2.93p`** | **`5.92p / 5.30p`** | `47.7% / 25.0%` | Confirmación de impulso saliendo del borde hacia el interior. |
| **Interior (`20%..80%`) + `M5_DIR (ER>=0.25)` + `M5_TREND` alineado** | 81 | **`3.58p / 2.44p`** | **`5.70p / 3.99p`** | `53.1% / 19.8%` | Recorrido interior respaldado por estructura M5. |
| **Interior (`20%..80%`) + `M5_DIR (ER>=0.25)` + `M15_DIR` alineado** | 96 | **`3.96p / 2.01p`** | **`6.37p / 3.33p`** | **`60.4% / 22.9%`** | **Combinación más efectiva de toda la auditoría (casi 2:1 MFE/MAE)** para recorridos dentro del canal. |

---

### 12.3. Arquitectura Recomendada por Clúster: Qué Usa Cada Neurona Lateral (Guía vs Confirmación vs Gatillo)

Con base en la auditoría real y en los contratos disponibles en Capa 5 (`Capa6Contracts.ts`, `TRACE-C5-ORQUESTADOR`), la asignación más efectiva es:

#### 1. Mapa Común Obligatorio para Todas las Neuronas Laterales (Sistema Lateral)
Antes de evaluar cualquier evento, `DetectorCanalLateralH1` / `NarradorGlobalLateral` debe entregar el **`MapaEspacialLateral`** en todo tick:
- **Dónde estoy:** `zona_actual` (`EN_ZONA_TECHO`, `EN_ZONA_PISO`, `EN_ZONA_MURO_INTERNO`, `INTERIOR_LIBRE`, `FUERA_TECHO`, `FUERA_PISO`), `pct_canal`, `mitad_canal`.
- **Barreras reales:** `techo_zona`, `piso_zona`, `midpoint`, `muro_interno_superior`, `muro_interno_inferior` y sus distancias en pips (`espacio_arriba_pips`, `espacio_abajo_pips`).
- **Contexto de régimen:** `estado_regimen` (`LATERALIDAD_PROTEGIDA` vs `TRANSICION_EN_DISPUTA`) y alertas activas (nunca usadas como orden de disparo).

#### 2. Neurona Lateral 1 — Rechazo de Límite H1 y Retorno al Interior
*Cubre el hueco exacto donde `04_rebote` dio 0 aprobaciones (913 `NOT_APPLICABLE`) por exigir M15 a favor.*

| Rol en la neurona | Qué clúster / campo usar | Por qué según la auditoría |
|---|---|---|
| **Ubicación obligatoria (Mapa)** | `MapaEspacialLateral` (`pct_canal <= 20–25%` o `>= 75–80%`, o precio en/saliendo de `piso_zona` / `techo_zona`). | Sin restricción al borde del canal H1, las señales rápidas (`Micro`/`Trigger`) tienen MAE > MFE. |
| **Guía macro (no veto por M15)** | `direction_state.macro` (H1 Dir) + `trend_state.macro_h1` + `MapaEspacialLateral`. | **No exigir `M15_TREND` a favor** del rebote (un rebote desde el piso casi siempre ocurre tras caída M15). Usar H1 solo para verificar que el canal sigue protegido (no salida confirmada). |
| **Evidencia del fenómeno (Rechazo)** | `event_memory` (`REJECTION_SUPPORT` / `REJECTION_RESISTANCE` cerca del límite H1, `bars_ago <= 3`) o cierre M5 rechazando la zona del límite hacia el interior (`price_departure`). | En la muestra real, `EventMemory` de rechazo obtuvo **`5.98p` MFE12 vs `3.85p` MAE12** (y evita contar simples toques). |
| **Gatillo de entrada (Trigger + Micro)** | `MicroDirection` (`CLEAR` hacia el interior) **+** `Trigger` (`is_trigger_confirmed = true`, `micro_direction` hacia el interior, `fakeout_probability <= 0.35`, `liquidity_trap_risk` bajo). | Cuando `MicroDirection CLEAR` o `Trigger` apuntan **hacia adentro desde el borde**, el MFE/MAE pasa de negativo a **`3.58p / 2.66p`** (6v) y `5.92p` (12v). |
| **Espacio mínimo útil** | `Structure` + `MapaEspacialLateral`: distancia libre hacia el `midpoint` o primer muro interno intermedio. | Garantiza recorrido aprovechable antes de chocar contra el primer obstáculo interior. |

#### 3. Neurona Lateral 2 — Recorrido Interior del Canal H1
*Diseñada para los movimientos dentro del 20%–80% del corredor (como ocurrió todo el día `2026-12-24`, con `rebotes_techo = 0` y `rebotes_piso = 0`).*

| Rol en la neurona | Qué clúster / campo usar | Por qué según la auditoría |
|---|---|---|
| **Ubicación y ruta (Mapa)** | `MapaEspacialLateral`: precio en zona interior con **espacio limpio suficiente** hasta la siguiente barrera (`muro_interno_superior/inferior`, `midpoint` o frontera opuesta). | En canales anchos (83–215p), el precio recorre tramos internos de 15–40p sin tocar techo ni piso. |
| **Guía y filtro principal de calidad (Dirección)** | **`Direction M5` (`directional_persistence.efficiency_ratio >= 0.25`) + alineación con `Direction M15` (`tactical.direction == operational.direction`)**. | Fue la **combinación más efectiva de toda la auditoría**: **`3.96p / 2.01p`** (6v) y **`6.37p / 3.33p`** (12v), **60.4% >= 5p**. Excluir tramos donde `M5 ER < 0.25` elimina el ruido lateral. |
| **Respaldo estructural local** | `Trend M5` (`INICIO` o alineado con `M5_DIR`) y `pullback_state` si viene de retroceso interior ordenado. | `M5_DIR ER>=0.25 + M5_TREND` logró `53.1% >= 5p`; `03_pullback` y `01_trend_continua` demostraron alta calidad cuando hay estructura M5 limpia. |
| **Gatillo de ejecución (Trigger + Micro)** | `Trigger` (`is_trigger_confirmed`, `entry_force_score`, `efficiency_ratio`, `fakeout_probability <= 0.35`, `execution_timing_score`) + `MicroDirection` alineado (solo como confirmación final, **nunca** como señal única). | `Micro` + `Trigger` solos en el interior pierden (`2.34p / 3.78p`), pero como gatillo encima de `M5_DIR (ER >= 0.25) + M15_DIR` filtran el instante exacto de salida del precio. |
| **Guía macro de no-choque** | `Direction H1` (`direction_state.macro`), `reversion_state` (alerta si se acerca a muro contrario con agotamiento) y `remaining_potential_pips`. | Si `Direction H1` y `M15` están alineados hacia el extremo opuesto con espacio abierto, aporta convicción de continuidad hasta el muro siguiente. |

#### 4. Lo que NO debe usarse en lateralidad (evidencia negativa confirmada)
- **No usar `05_ruptura` ni señales de breakout** mientras `estado_regimen === 'LATERALIDAD_PROTEGIDA'` (`0%` éxito, `-0.07p` MFE vs `12.6p` MAE en la muestra).
- **No activar entradas por `MicroDirection CLEAR` o `Trigger confirmado` aislados** en el interior del canal sin exigir `Direction M5 ER >= 0.25` y espacio hasta la siguiente barrera.
- **No depender de `rebotes_techo` / `rebotes_piso`** de `MaquinaEstadosLateralidad` como señal de rebote (son contadores de toque de zona).
- **No bloquear la Neurona 1 por `M15_TREND` en contra** ni por el `sub_estado` `ATACANDO_FRONTERA_FINAL` si el precio rompió solo un muro interno cercano al midpoint (`LAT-H1-20261224-01`).

### 12.4. Prioridad de implementación derivada de esta auditoría
1. **Paso 1 (Base espacial confiable):** Corregir en `DetectorCanalLateralH1` la duplicación de `piso_zona`/`techo_zona` como muro interno, revisar el disparo prematuro de `ATACANDO_FRONTERA_FINAL` por muros cercanos al midpoint, y agregar `MapaEspacialLateral` completo a `NarradorGlobalLateralOutput`.
2. **Paso 2 (Observabilidad de oportunidades perdidas):** Registrar en Caja Negra cuándo el mapa lateral detecta toque de borde o desplazamiento interior con `M5_DIR (ER>=0.25) + M15_DIR` sin disparo neuronal, para calibrar sensibilidad con datos reales.
3. **Paso 3 (Creación de las 2 neuronas laterales):** Implementar **Neurona 1 (Rechazo de límite)** y **Neurona 2 (Recorrido interior)** siguiendo la matriz de la Sección 12.3 y su Fase A + Fase B independientes.
