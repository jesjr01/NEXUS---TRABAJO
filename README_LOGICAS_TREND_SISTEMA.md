# README — LÓGICAS Y COORDINACIÓN DEL SISTEMA NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Especialidad:** SCALPING / INTRADAY  
**Ciclo operativo:** M5, vela cerrada, ciclo síncrono cada 5 minutos  
**Fecha de revisión del código:** 22-12-2026  
**Propósito:** explicar cómo trabaja actualmente TREND en H1, M15 y M5, qué respaldo utiliza, qué velocidad de reacción puede esperarse y cómo identificar descoordinaciones.

---

## 0. Mapa de los README principales

Esta carpeta raíz contiene documentos con propósitos distintos. Antes de revisar un problema, se debe consultar el documento correspondiente:

| Documento | Qué contiene | Cuándo consultarlo |
|---|---|---|
| [README.md](./README.md) | Documento maestro de NEXUS: identidad, arquitectura C0→C8, capas, flujo general, jerarquía multitemporal y responsabilidades. | Para comprender cómo está construido y conectado el sistema completo. |
| [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md) | Definición conceptual de los cuatro pilares: TREND, DIRECCIÓN, ESTRUCTURA Y MUROS, TRIGGER/MICRODIRECCIÓN. | Para saber qué significa cada especialidad y qué funciones no debe asumir. |
| [README_LOGICAS_TREND_SISTEMA.md](./README_LOGICAS_TREND_SISTEMA.md) | Lógica real de TREND por H1, M15 y M5; ventanas, confirmaciones, criterios, reactividad, respaldo estructural, diferencias entre código activo y reparación, y puntos de auditoría. | Para saber cómo trabaja cada temporalidad y comprobar si existe descoordinación. |
| [README_LOGICAS_DIRECCION_SISTEMA.md](./README_LOGICAS_DIRECCION_SISTEMA.md) | Lógica real de Dirección M15, Dirección M5 y MicroDirección M5; fórmulas, períodos, umbrales, reactividad y coordinación con Trigger. | Para auditar la especialidad direccional. |
| [README_LOGICAS_STRUCTURE_SISTEMA.md](./README_LOGICAS_STRUCTURE_SISTEMA.md) | Lógica real de Structure H1, M15 y M5: formación de muros S/R, fuerza geométrica, contactos, rechazos, rupturas, distancias, espacio estructural y entrega a C5. | Para auditar soportes, resistencias y contexto estructural. |
| [README_LOGICAS_TRIGGER_SISTEMA.md](./README_LOGICAS_TRIGGER_SISTEMA.md) | Lógica de Trigger: impulso M5, precisión de entrada, microestructura, metadata y relación con Dirección/MicroDirección. | Para auditar el gatillo operacional y su coordinación direccional. |
| [README_LOGICA_DE_MERCADO.md](./README_LOGICA_DE_MERCADO.md) | Régimen de mercado H1, lateralidad sostenida, lectura táctica M15 y reactividad M5. | Para interpretar la coordinación multitemporal según el tipo de mercado. |
| [READ ME: WORK RULES](./READ%20ME:%20WORK%20RULES) | Reglas de trabajo sobre código real, repositorio, versiones, 02-REPARACIONES, pruebas y diagnósticos. | Antes de cualquier revisión o modificación técnica. |

Carpetas de referencia:

- [01_PRUEBAS](./01_PRUEBAS/): registros, pruebas y evidencia de funcionamiento.
- [02-REPARACIONES](./02-REPARACIONES/): código reparado y pendiente de implementación. No representa automáticamente el código activo.

**Regla de versiones:** si un archivo existe en 02-REPARACIONES, esa copia es la versión reparada pendiente; mientras permanezca allí, los resultados en vivo corresponden al archivo de producción. REPARADO no significa ACTIVO.

---

## 1. Alcance de este documento

Este README analiza exclusivamente la lógica de TREND en sus tres temporalidades:

1. **H1 — MacroTrend:** contexto macro, horizonte más amplio y cambios más lentos.
2. **M15 — TacticalTrend:** tendencia táctica, más reactiva que H1 y útil como contexto para M5.
3. **M5 — OperationalTrend:** tendencia operacional, la más rápida y directamente relacionada con la oportunidad de scalping.

No se deben confundir estas tres lecturas con el pilar DIRECCIÓN. TREND describe la estructura del recorrido; DIRECCIÓN describe el movimiento direccional. La definición conceptual completa está en [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md).

**Importante:** este documento describe el código encontrado en GitHub en la fecha indicada. Distingue expresamente el código activo del archivo M5 pendiente en 02-REPARACIONES. No atribuye al sistema en vivo una reparación que todavía no se ha integrado.

## 2. Base matemática común de TREND

### 2.1 Productor geométrico

Las tres temporalidades de TREND consumen la metadata del motor:

`math_basic_geometry_v1` — `TrendGeometryEngineV1.ts`.

El motor produce:

- Geometría de las velas: BULLISH, BEARISH o DOJI.
- Tamaño del cuerpo y mechas.
- Rango total.
- Pivotes FLOOR y CEILING.
- Índice de la vela donde ocurrió el pivote.
- Índice donde quedó confirmado.
- ATR actual.

Los clusters TREND no ejecutan de nuevo el motor geométrico. Interpretan la metadata que reciben.

### 2.2 Ventanas configuradas por temporalidad

La configuración actual en `WINDOW_CONFIG` es:

| TREND | Ventana de geometría | Tiempo histórico representado |
|---|---:|---:|
| H1 — MacroTrend | 72 velas H1 | 72 horas, aproximadamente 3 días |
| M15 — TacticalTrend | 96 velas M15 | 24 horas |
| M5 — OperationalTrend | 48 velas M5 | 4 horas |

Estas ventanas son contextos históricos móviles. **No significan que el cluster espere 72, 96 o 48 velas para comenzar a trabajar.**

El pipeline sigue ejecutándose en su ciclo M5. Cada nivel trabaja con la metadata calculada a partir de su propia temporalidad y su ventana configurada.

Hay una diferencia de validación que debe observarse:

- H1 exige exactamente 72 velas en la entrada geométrica del MacroTrend.
- M15 no exige dentro de su cluster que la cantidad sea exactamente 96; valida la geometría y procesa la cantidad recibida.
- M5 permite procesar una ventana menor que 48, pero añade la advertencia `PARTIAL_M5_GEOMETRY_WINDOW`.

Por eso la Caja Negra debe registrar la cantidad real de velas analizadas, no limitarse a mostrar la ventana configurada.

### 2.3 Confirmación de pivotes: origen del retraso estructural

`TrendGeometryEngineV1` detecta fractales de cinco velas:

- La vela candidata se compara con las dos velas anteriores.
- También se compara con las dos velas posteriores.
- El pivote solo se confirma al disponer de esas dos velas posteriores.
- `confirmed_at_index = i + 2`.

La demora mínima de confirmación de un pivote es, por tanto:

| Temporalidad | Dos velas posteriores |
|---|---:|
| M5 | 10 minutos |
| M15 | 30 minutos |
| H1 | 2 horas |

Esto es únicamente el retraso de confirmación de un pivote. **No es el tiempo total requerido para cambiar la clasificación de TREND.**

Después de confirmar los pivotes, cada cluster aún debe satisfacer sus propios requisitos de estructura. Por eso un cambio de TREND puede necesitar más tiempo que esas dos velas.

Código: [TrendGeometryEngineV1.ts](./models/basic/TrendGeometryEngineV1.ts) y [WINDOW_CONFIG](./context/EURUSD_CAE_C2_C3.ts).

---

## 3. TREND H1 — MacroTrend

### 3.1 Función dentro de NEXUS

H1 representa la referencia macro de tendencia para el sistema intradía.

Su trabajo es describir una tendencia de horizonte más amplio que M15 y M5. Debe ser más estable y no perseguir cada movimiento táctico u operacional.

Dentro de NEXUS, “más largo plazo” significa **más largo que los horizontes táctico y operacional del sistema de scalping**. La ventana actual es de 72 velas H1, aproximadamente tres días; no representa por sí misma una tendencia de varias semanas o meses.

H1 aporta contexto. No tiene autoridad para anular la oportunidad operacional M5.

### 3.2 Qué metadata utiliza

El contrato de MacroTrend recibe exclusivamente:

- `math_basic_geometry_v1`.

No consume DirectionalCluster ni MarketStructureCluster para construir su clasificación de tendencia. Su lectura se basa en la geometría y los pivotes entregados por el motor.

### 3.3 Cómo reconoce una tendencia

Para considerar una estructura alcista establecida, el código requiere:

- Al menos dos máximos etiquetados HH.
- Al menos dos mínimos etiquetados HL.
- Un HL protegido entre el HH anterior y el HH más reciente.
- Que el suelo protegido no haya sido perforado por un pivote posterior.
- Que el precio actual no se encuentre por debajo del suelo protegido.

Para la estructura bajista aplica el criterio simétrico:

- Al menos dos mínimos LL.
- Al menos dos máximos LH.
- Un LH protegido entre el LL anterior y el LL más reciente.
- Que el techo protegido no haya sido superado.
- Que el precio actual no se encuentre por encima del techo protegido.

Si ambas estructuras aparecen simultáneamente, el cluster registra conflicto y no selecciona arbitrariamente una tendencia.

Si se rompe el nivel protegido, la estructura anterior deja de ser candidata. **El cluster no convierte automáticamente esa ruptura en una tendencia contraria:** puede pasar a LATERAL hasta que la estructura opuesta reúna sus propios requisitos.

### 3.4 Qué tan reactivo es

La reacción de H1 es deliberadamente más lenta por la combinación de:

- Ventana de 72 velas H1.
- Confirmación de cada fractal con dos velas H1 posteriores: 2 horas.
- Requisito de dos HH y dos HL, o dos LL y dos LH.
- Conservación del nivel protegido.

Esto favorece una lectura macro más estable, pero también significa que H1 puede permanecer LATERAL durante una transición que M15 o M5 ya están desarrollando.

H1 no tiene memoria persistente entre ejecuciones dentro de MacroTrend: vuelve a calcular su resultado desde la ventana geométrica recibida. Su estabilidad proviene de la ventana y las condiciones estructurales, no de una histéresis persistente propia del cluster.

### 3.5 Fuerza y agotamiento H1

La fuerza se calcula con la geometría del último impulso, la proporción de cuerpos favorables y el movimiento retenido tras el retroceso.

La salida convierte el score en:

- BAJA: score menor que 0.35.
- MEDIA: score desde 0.35 y menor que 0.65.
- ALTA: score igual o superior a 0.65.

El agotamiento compara los dos últimos impulsos y sus retrocesos. Requiere evidencia suficiente de contracción del impulso y expansión relativa del retroceso.

La salida de agotamiento se clasifica como:

- NINGUNO: score menor que 0.15.
- BAJO: desde 0.15 y menor que 0.35.
- MEDIO: desde 0.35 y menor que 0.60.
- ALTO: desde 0.60 y menor que 0.80.
- CRITICO: 0.80 o superior.

El campo `macro_exhaustion_via` en la implementación actual solo emite MOMENTUM o NINGUNO. Aunque el tipo contempla ESTRUCTURA y AMBOS, esta función no los emite actualmente.

### 3.6 Qué entrega y qué no permite ver su contrato

MacroTrend entrega cinco campos:

- `macro_trend_direction`.
- `macro_lateral_subtype`.
- `macro_trend_strength_class`.
- `macro_exhaustion_level`.
- `macro_exhaustion_via`.

**Limitación de observabilidad:** su contrato no expone `candles_analyzed`, score numérico de fuerza, pivotes HH/HL/LH/LL, último suelo o techo protegido ni advertencias internas.

Por tanto, el resultado MacroTrend por sí solo no permite visualizar qué pivote concreto respaldó un cambio de tendencia. Para una auditoría visual, hay que conservar también la metadata geométrica H1 utilizada por el cluster y la información estructural H1 que corresponda. No se debe inventar ese respaldo a partir de la etiqueta final.

Código: [MacroTrendCluster.ts](./models/advanced/ENSAMBLE_MAYOR/MacroTrendCluster.ts).

---

## 4. TREND M15 — TacticalTrend

### 4.1 Función dentro de NEXUS

M15 es el contexto táctico entre la referencia macro H1 y la oportunidad operacional M5.

Su trabajo es detectar el desarrollo de una tendencia táctica y sus cambios estructurales con mayor rapidez que H1, pero sin perseguir cada oscilación M5.

M15 debe ayudar a interpretar la calidad del contexto en el que M5 desarrolla una oportunidad. No sustituye la autoridad operacional de M5.

### 4.2 Ventana y confirmación

La ventana configurada para `math_basic_geometry_v1` en M15 es de 96 velas, equivalentes a 24 horas.

Cada pivote fractal confirmado necesita dos velas M15 posteriores: 30 minutos. Después se aplican los requisitos estructurales del cluster.

El cluster no tiene memoria persistente ni histéresis propia. En cada ejecución reconstruye la clasificación a partir de la metadata geométrica recibida.

### 4.3 Cómo reconoce una tendencia

TacticalTrend utiliza la misma exigencia estructural de H1:

- Dos HH y dos HL para tendencia alcista.
- Dos LL y dos LH para tendencia bajista.
- Un nivel protegido que permanezca intacto.
- Precio actual del lado válido del nivel protegido.

Si el nivel protegido se rompe, la estructura vigente deja de ser candidata y el resultado puede pasar a LATERAL. La ruptura no confirma automáticamente la tendencia opuesta.

### 4.4 Filtro de igualdad de pivotes

M15 utiliza una tolerancia de igualdad de:

`max(1e-10, ATR × 0.1)`.

Los pivotes que quedan dentro de esa banda se omiten como igualdad y no reciben una etiqueta HH, HL, LH o LL.

Esto evita contar pequeñas diferencias de precio como una progresión estructural nueva. También significa que M15 puede requerir un movimiento algo mayor antes de reconocer un nuevo máximo o mínimo estructural.

### 4.5 Fuerza y agotamiento

M15 expone:

- `force_score`.
- `force_classification`.
- `exhaustion_detected`.
- `exhaustion_score`.

Clases de fuerza:

- DEBIL: score menor que 0.4.
- MODERADA: score desde 0.4 hasta 0.7 inclusive.
- FUERTE: score superior a 0.7.

El agotamiento compara la contracción del último impulso respecto al anterior y el aumento del retroceso relativo. No equivale a una reversión confirmada.

### 4.6 Fase: limitación semántica actual

El contrato M15 admite INICIO, CONTINUACION y AGOTAMIENTO. Sin embargo, la implementación actual solo asigna:

- AGOTAMIENTO, cuando se activa la condición matemática de agotamiento.
- CONTINUACION, en los demás casos.

Cuando la dirección es LATERAL, también asigna CONTINUACION por compatibilidad de contrato y agrega la advertencia `TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE`.

Por ello, **no se debe mostrar `trend_phase = CONTINUACION` como prueba de que existe una tendencia activa cuando `trend_direction = LATERAL`**.

La etiqueta principal para interpretar el estado sigue siendo `trend_direction`.

### 4.7 Respaldo visible

A diferencia del contrato H1, TacticalTrend entrega:

- Historia de pisos y techos etiquetados.
- `last_protected_floor`.
- `last_protected_ceiling`.
- Edad observada de la estructura.
- Fuerza y agotamiento.
- Advertencias de calidad.

Esto permite revisar visualmente qué secuencia geométrica sostiene la clasificación M15.

Código: [TacticalTrendCluster.ts](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts).

---

## 5. TREND M5 — OperationalTrend

### 5.1 Función dentro de NEXUS

M5 es la autoridad operacional. Su TREND debe reaccionar más rápido que M15 y H1 porque identifica la estructura relevante para oportunidades de scalping.

Debe ser rápido, pero no arbitrario: la reacción debe seguir apoyada en pivotes, niveles protegidos y evidencia de ruptura o transición.

### 5.2 Ventana y confirmación

La ventana configurada para la geometría M5 es de 48 velas, equivalentes a cuatro horas.

Cada pivote necesita dos velas M5 posteriores para quedar confirmado: 10 minutos.

El cluster acepta ventanas menores a 48, pero agrega `PARTIAL_M5_GEOMETRY_WINDOW`. La ventana completa de 48 es el contexto esperado.

El motor auxiliar `math_basic_market_structure_v2` tiene una ventana M5 configurada en 150 velas, equivalentes a 12.5 horas. Esa ventana pertenece al motor MarketStructure; **no sustituye ni amplía la ventana geométrica de TREND M5, que continúa siendo 48**.

### 5.3 Criterio estructural M5

El candidato estructural M5 es más reactivo que H1 y M15:

- Necesita un extremo favorable etiquetado HH o LL.
- Necesita un nivel protegido compatible HL o LH.
- Comprueba que ese nivel protegido y el nivel efectivo no hayan sido rotos.
- Comprueba el precio actual y conserva la memoria de niveles rotos.

Antes de clasificar, el cluster valida que la ventana contenga al menos dos pivotes FLOOR y dos CEILING. Dentro de esa geometría, el candidato direccional requiere un extremo favorable etiquetado (HH o LL) y un nivel protegido compatible (HL o LH). No exige dos HH y dos HL, o dos LL y dos LH, como sí hacen H1 y M15. Esta diferencia es intencionalmente más permisiva en número de progresiones para el horizonte operacional, pero mantiene la protección estructural.

### 5.4 Memoria e histéresis en producción

El router mantiene memoria de OperationalTrend con:

- Último timestamp de barra.
- Última dirección.
- Modo de entrada: STRUCTURAL, EARLY_TRANSITION o NONE.
- Clave del nivel protegido.
- Claves de niveles que ya fueron rotos.

Esta memoria evita que un nivel roto vuelva a considerarse válido inmediatamente por una oscilación posterior y permite conservar una transición temprana mientras su referencia siga intacta.

H1 y M15 no tienen esta memoria persistente dentro de sus clusters.

### 5.5 Transición temprana en el código M5 activo

El archivo activo de producción es:

`models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts`.

El router importa ese archivo de producción.

Cuando no existe un candidato estructural normal, M5 puede buscar una transición temprana. La implementación activa exige:

- Un nivel de referencia protegido.
- Un pivote opuesto confirmado después de ese nivel.
- Evidencia de ruptura estructural o evento de MarketStructure.
- Evidencia de ruptura previa del nivel opuesto.
- Confirmación de flujo mediante Direction o ImpulseForce.

En el código activo, la confirmación de flujo es relativamente permisiva:

- Direction puede confirmar si su lado coincide con el candidato.
- ImpulseForce puede confirmar si su lado coincide, no está agotado y su microdirección está alineada.

La exigencia del pivote opuesto posterior al nivel protegido añade una espera. Como el pivote debe confirmarse con dos velas M5 posteriores, esa condición puede sumar al menos otros 10 minutos desde que se forma el pivote candidato, además del tiempo requerido para que aparezca la ruptura y el flujo.

Esta es una característica concreta del M5 que está activo hoy y ayuda a explicar por qué algunas transiciones pueden aparecer después del primer movimiento.

### 5.6 Fase M5

M5 sí identifica INICIO:

- AGOTAMIENTO prevalece cuando la condición de agotamiento está confirmada.
- INICIO se asigna cuando la tendencia está recién formada: hasta dos patas de impulso o edad observada de hasta 20 velas M5.
- CONTINUACION se asigna cuando supera esos criterios y no hay agotamiento.

Veinte velas M5 equivalen a 100 minutos. Es un criterio de clasificación de fase, no una espera mínima para detectar la tendencia.

Si `trend_direction = LATERAL`, el contrato conserva CONTINUACION como valor de compatibilidad y agrega `TREND_PHASE_NOT_APPLICABLE_TO_LATERAL_STATE`. La etiqueta de dirección debe interpretarse primero.

### 5.7 Respaldo visible

M5 entrega historia geométrica de pisos y techos, niveles protegidos, edad, fuerza, agotamiento y advertencias. Además, la decisión de transición utiliza metadata M5 de MarketStructure, DirectionalCluster e ImpulseForceCluster.

Para auditar una transición temprana, no basta con guardar `trend_direction = ALCISTA/BAJISTA`: deben quedar registrados también el nivel protegido, el evento estructural y la evidencia de flujo que permitió activar esa transición.

Código activo: [OperationalTrendCluster.ts](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts).

---

## 6. M5 reparado: comportamiento pendiente de integración

Existe una versión reparada en:

[02-REPARACIONES/OperationalTrendCluster.ts](./02-REPARACIONES/OperationalTrendCluster.ts).

**Esta versión no es la que está ejecutando el router en producción mientras permanezca en 02-REPARACIONES.** Los resultados en vivo deben seguir atribuyéndose al archivo activo de `models/advanced/ENSAMBLE_OPERACION`.

La reparación conserva la geometría estructural y el contrato público, pero mejora la vía de transición temprana.

### 6.1 Qué cambia

1. **No espera un nuevo pivote opuesto después del nivel protegido.** Usa el último nivel protegido confirmado como ancla y permite evaluar la transición desde la vela cerrada actual.
2. **La ruptura local se evalúa explícitamente.** Puede apoyarse en una ruptura local real o en evidencia direccional de MarketStructure.
3. **La confirmación de Direction es más rigurosa.** Requiere lado coincidente, signo correcto de `directional_score`, `is_direction_clear = true`, persistencia NORMAL/HIGH y agotamiento NORMAL/INICIO_AGOTAMIENTO.
4. **La confirmación de ImpulseForce es más rigurosa.** Requiere FRESH_EXPANSION o SUSTAINED_IMPULSE, fuerza de entrada mínima 0.30, ER mínimo 0.30, ausencia de degradación, microdirección alineada y ausencia de agotamiento.
5. **Los conflictos robustos se rechazan.** Si Direction e ImpulseForce aportan evidencia robusta en lados opuestos, no se confirma esa transición.
6. **La histéresis de transición se conserva.** Un estado neutral o un giro débil no apaga por sí solo una transición mientras el nivel protegido continúe intacto.
7. **La fuerza de INICIO puede utilizar las métricas de Direction e ImpulseForce** cuando todavía no existe una nueva pata fractal confirmada. La fórmula de fuerza de una tendencia estructural consolidada no se sustituye.

### 6.2 Qué se espera conseguir

La reparación busca que M5 pueda reconocer una iniciación antes, sin esperar la confirmación de otro fractal opuesto después del ancla protegida.

No significa aceptar cualquier movimiento rápido. La transición todavía necesita ruptura real o evidencia estructural y confirmación de flujo suficientemente sólida.

### 6.3 Estado de versión

- Archivo activo: `models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts`.
- Archivo reparado pendiente: `02-REPARACIONES/OperationalTrendCluster.ts`.
- Router: importa el archivo de producción, no la copia de 02-REPARACIONES.
- Hasta que se implemente la reparación y se retire la copia de 02-REPARACIONES, la Caja Negra representa el comportamiento anterior.

No se debe evaluar el resultado en vivo como si la reparación ya estuviera operativa.

---

## 7. Comparación operativa de los tres TREND

| Característica | H1 — Macro | M15 — Táctico | M5 — Operacional activo |
|---|---|---|---|
| Ventana geométrica configurada | 72 velas | 96 velas | 48 velas |
| Tiempo histórico | 72 horas | 24 horas | 4 horas |
| Confirmación de pivote | 2 velas H1 | 2 velas M15 | 2 velas M5 |
| Retraso mínimo del pivote | 2 horas | 30 minutos | 10 minutos |
| Progresiones exigidas por candidato normal | 2 HH + 2 HL o 2 LL + 2 LH | 2 HH + 2 HL o 2 LL + 2 LH | 1 extremo favorable + nivel protegido |
| Nivel protegido | Sí | Sí | Sí |
| Memoria persistente del cluster | No | No | Sí |
| Transición temprana con flujo | No | No | Sí |
| Fase INICIO | No | No | Sí |
| Fuerza numérica expuesta | No | Sí | Sí |
| Historia de pivotes expuesta | No | Sí | Sí |

**Interpretación de velocidad esperada:**

- H1 debe ser el más estable y el menos reactivo.
- M15 debe detectar antes que H1 una evolución táctica real, pero mantener confirmación estructural.
- M5 debe ser el más reactivo y reconocer oportunidades estructurales operacionales sin convertirse en un detector impulsivo sin respaldo.
- La reparación M5 busca reducir el retraso de transición temprana respecto al M5 que está activo actualmente.

No existe una regla que obligue a que H1, M15 y M5 cambien juntos ni a que sus etiquetas coincidan. Una temporalidad inferior puede adelantarse a las superiores.

---

## 8. Coordinación entre H1, M15 y M5

### 8.1 Qué coordinación es correcta

La relación esperada es jerárquica, no un sistema de votos:

- H1 informa el estado macro.
- M15 informa el desarrollo táctico que puede aparecer dentro del contexto H1.
- M5 informa la estructura operacional y tiene autoridad para identificar la oportunidad de scalping.

Ejemplos válidos:

- H1 LATERAL, M15 BAJISTA, M5 BAJISTA: existe desarrollo bajista táctico/operacional dentro de un contexto macro sin tendencia confirmada.
- H1 ALCISTA, M15 LATERAL, M5 BAJISTA: puede existir un movimiento operacional bajista o retroceso sin que H1 haya perdido su estructura alcista.
- H1 BAJISTA, M15 ALCISTA, M5 ALCISTA: puede existir una recuperación táctica y operacional dentro de un contexto macro bajista.

Estas diferencias no son por sí solas fallos. Hay que observar su duración, respaldo estructural, niveles protegidos y secuencia temporal.

### 8.2 Qué hace TrendOrchestrator

`TrendOrchestrator` recibe los tres resultados y:

- Valida los contratos H1, M15 y M5.
- Comprueba los campos y la estructura de las salidas.
- Compara las etiquetas de tendencia.
- Expone relaciones entre M15 y H1, M5 y M15, y M5 y H1.

Las relaciones pueden indicar alineación, oposición, ausencia de dirección o falta de referencia por estado LATERAL.

**No obliga a que las tres etiquetas sean iguales, no convierte esas relaciones en votos y no cambia la clasificación que entregó cada cluster.**

### 8.3 Dependencia estricta de los tres resultados

El orquestador aborta y devuelve null cuando la metadata de cualquiera de los tres clusters no supera su validación.

Esto significa que:

- TREND LATERAL es un resultado válido.
- TREND null o metadata inválida significa que no existe una salida utilizable.
- Null no debe mostrarse visualmente como LATERAL.
- La ausencia de un nivel debe quedar diferenciada de una lectura de mercado lateral.

**Punto de sincronización a vigilar:** el orquestador valida que H1 y M15 tengan sus campos requeridos, pero la comprobación explícita de `expectedSnapshotId` se aplica a M5. No verifica dentro de esta función la frescura temporal de los snapshots H1 y M15 frente a M5. La coherencia temporal debe quedar respaldada por el router y la compuerta MTF anteriores; no se puede dar por demostrada únicamente por la salida de TrendOrchestrator.

Código: [TrendOrchestrator.ts](./models/combined/TrendOrchestrator.ts).

---

## 9. Puntos reales que pueden generar descoordinación

Estos puntos proceden de diferencias observadas en el código. Son asuntos de control y validación; no se declaran automáticamente errores de funcionamiento.

### 9.1 Diferente tolerancia para considerar pivotes iguales

- H1 utiliza `max(1e-10, ATR × 1e-8)`.
- M15 utiliza `max(1e-10, ATR × 0.1)`.
- M5 activo también utiliza `max(1e-10, ATR × 0.1)`.

Por tanto, un máximo o mínimo muy parecido al anterior puede ser ignorado como igualdad por M15/M5, pero conservarse como un nuevo pivote en H1.

Esto puede cambiar la cantidad de HH/HL/LH/LL disponibles y el momento en que una temporalidad cumple sus requisitos estructurales.

No se debe concluir que una temporalidad está equivocada sin revisar primero los pivotes concretos y su tolerancia.

### 9.2 Distinto control de ventana incompleta

- H1 exige exactamente 72 velas y devuelve null si la cantidad no coincide.
- M15 puede procesar menos de las 96 configuradas si esa es la cantidad entregada y existe geometría suficiente.
- M5 puede procesar menos de 48 con advertencia de ventana parcial.

Una comparación visual de tendencias no debe ocultar estas diferencias. Se debe mostrar la cantidad real procesada y su condición de calidad.

### 9.3 Salidas no equivalentes entre temporalidades

- H1 no entrega edad ni historia de pivotes en su contrato.
- M15 entrega edad e historia de pivotes, pero no clasifica INICIO en la implementación actual.
- M5 entrega INICIO, edad e historia estructural.

Por tanto, no es correcto comparar directamente todos los campos como si los tres contratos tuvieran el mismo significado.

### 9.4 Fuerza: escalas de clasificación diferentes

H1 usa BAJA/MEDIA/ALTA con cortes 0.35 y 0.65.

M15 y M5 usan DEBIL/MODERADA/FUERTE con cortes 0.40 y 0.70.

Aunque las fórmulas geométricas de fuerza sean equivalentes, las clases no tienen los mismos límites. Además H1 no expone su score numérico.

Una visualización debe conservar la clase original y no traducirla a una escala común sin una regla definida.

### 9.5 Fase M15 y M5 cuando TREND está LATERAL

M15 y M5 mantienen CONTINUACION como valor de compatibilidad cuando TREND es LATERAL, acompañado de una advertencia.

El panel visual debe dar prioridad a `trend_direction`. De lo contrario, podría presentar una falsa continuidad donde el cluster no reconoce ninguna tendencia establecida.

### 9.6 Evidencia estructural H1 no visible en la salida MacroTrend

MacroTrend H1 calcula su clasificación con geometría y pivotes, pero no expone esos pivotes ni el nivel protegido en su contrato final.

Por sí sola, la salida H1 no permite identificar visualmente qué pivote o nivel respaldó el cambio. Para auditar esa transición se debe conservar la metadata geométrica H1 usada en el ciclo, junto con la salida de estructura H1.

### 9.7 Transición M5 activa frente a transición reparada

La Caja Negra debe identificar qué versión produjo cada resultado:

- Producción: transición temprana con pivote opuesto confirmado después del ancla y reglas de flujo actuales.
- Reparación pendiente: transición temprana sin esa espera adicional y con confirmación de flujo más exigente.

Mezclar eventos de ambas versiones produciría una conclusión incorrecta sobre la velocidad real del M5.

---

## 10. Qué debe mostrar la Caja Negra y el panel visual

El objetivo no es mostrar solamente tres etiquetas. Debe poder reconstruirse **por qué cambió cada TREND, qué estructura lo respaldó, cuándo quedó confirmada y cómo se relacionó con las otras temporalidades**.

### 10.1 Registro mínimo por temporalidad

Para cada actualización de H1, M15 y M5 conviene conservar:

| Dato | Para qué sirve |
|---|---|
| timeframe | Identificar la temporalidad del análisis. |
| snapshotId / bar_timestamp | Identificar exactamente la vela y el ciclo que produjeron la salida. |
| candles_analyzed | Saber cuánto contexto utilizó el motor. |
| trend_direction | Clasificación estructural resultante. |
| trend_phase | Fase, solo con el significado real del contrato de esa temporalidad. |
| trend_age_candles | Edad observada, cuando esté disponible. |
| force_score / force_classification | Medir la fuerza geométrica con la escala original. |
| exhaustion_score / exhaustion_detected | Ver el deterioro del impulso y los retrocesos. |
| floors / ceilings | Visualizar la secuencia estructural cuando la salida la proporciona. |
| protected floor / protected ceiling | Identificar el nivel que sostiene la tendencia. |
| data_quality.warnings | Detectar pivotes omitidos, ventanas parciales y transiciones tempranas. |
| geometry metadata original | Reconstruir el respaldo H1 que MacroTrend no expone directamente. |

### 10.2 Registro especial para cambios de TREND

Cada cambio de etiqueta debe permitir reconstruir:

1. Estado anterior y estado nuevo.
2. Temporalidad y timestamp de la vela cerrada.
3. Pivotes nuevos que quedaron confirmados.
4. Etiquetas HH, HL, LH y LL implicadas.
5. Nivel protegido anterior y actual.
6. Si hubo ruptura del nivel protegido.
7. Fuerza y agotamiento en ese ciclo.
8. Advertencias emitidas.
9. En M5, evidencia de MarketStructure, Direction e ImpulseForce que respaldó la transición, cuando corresponda.
10. Versión de código que produjo el resultado: producción o reparación pendiente.

### 10.3 Vista de coordinación

La pantalla debe mostrar juntos, pero separados:

- H1: estado macro y su respaldo disponible.
- M15: estado táctico, fase, edad y estructura protegida.
- M5: estado operacional, fase, edad, estructura protegida y transición.
- Relaciones del TrendOrchestrator: M15/H1, M5/M15 y M5/H1.
- Timestamp de cada temporalidad.
- Advertencias y metadata ausente.

La vista debe permitir detectar si M5 se adelanta de manera respaldada, si M15 acompaña después, si H1 conserva su estructura macro o si hay un cambio sin evidencia suficiente.

**No debe colorear una discrepancia como error automáticamente.** Debe hacer visible la diferencia y el respaldo que posee cada pilar.

---

## 11. Evidencia de funcionamiento registrada

El informe [trend_dir_2026-12-22.md](./01_PRUEBAS/trend_dir_2026-12-22.md) contiene una muestra del comportamiento registrado el 22-12-2026, entre 00:00 y 11:55 UTC:

| Temporalidad | Observaciones | TREND alcista | TREND bajista | TREND lateral |
|---|---:|---:|---:|---:|
| H1 | 12 | 0 | 0 | 12 |
| M15 | 48 | 7 | 15 | 26 |
| M5 | 144 | 19 | 14 | 79 |

El registro informa que no detectó brechas en las velas registradas durante ese intervalo.

Esta muestra ilustra una diferencia de comportamiento entre temporalidades: H1 permaneció LATERAL mientras M15 y M5 mostraron más cambios de clasificación.

No es una prueba estadística suficiente para declarar que la coordinación general está validada. Es una observación concreta de un intervalo de funcionamiento y debe compararse con más días de registros, con la versión correcta de cada archivo.

---

## 12. Criterios para decidir si existe descoordinación

### Diferencia normal

Puede ser normal cuando:

- M5 cambia antes que M15 o H1.
- M15 desarrolla una tendencia táctica mientras H1 permanece LATERAL.
- M5 registra un retroceso contrario a la tendencia M15/H1.
- Una ruptura de nivel protegido lleva primero a LATERAL antes de que se confirme la estructura opuesta.
- Los pivotes de temporalidades superiores todavía no han completado sus dos velas de confirmación.

### Señal que requiere auditoría

Debe revisarse cuando:

- Una clasificación cambia sin los pivotes o niveles que exige su propio algoritmo.
- Una tendencia permanece activa después de que el nivel protegido que la sostiene quedó invalidado.
- Una transición M5 aparece sin la evidencia que exige la versión de código que estaba activa.
- H1 cambia repetidamente sin una progresión estructural coherente.
- M15 acepta una ventana parcial sin que el panel la identifique.
- El panel muestra CONTINUACION cuando la dirección TREND es LATERAL.
- Un resultado null se presenta como LATERAL.
- Los snapshots o timestamps de las temporalidades no corresponden al contexto esperado.
- Se atribuye al archivo reparado un evento que produjo el archivo activo anterior.

La auditoría debe buscar el dato, el pivote, el nivel y la condición que sustentan el resultado. No debe inventar una causa a partir de la etiqueta visual.

---

## 13. Conclusión operativa

El diseño actual establece una jerarquía de velocidad:

- **H1:** tendencia macro relativa al sistema intradía; 72 velas H1, estructura exigente y cambios más lentos.
- **M15:** tendencia táctica; 96 velas M15, confirmación estructural y lectura más reactiva que H1.
- **M5:** tendencia operacional; 48 velas M5, menor exigencia de progresiones para la estructura normal, memoria y transición temprana.

La coordinación correcta no significa que las tres temporalidades deban estar alineadas. Significa que cada una debe reaccionar dentro de su horizonte, con el respaldo estructural que exige su algoritmo, y entregar información temporalmente trazable.

La reparación M5 pendiente busca mejorar la oportunidad de detección de iniciaciones sin eliminar la exigencia de evidencia. Hasta que se implemente, la reacción observada en vivo seguirá siendo la del código M5 activo.

**Principio final:** una tendencia no debe cambiar por obligación de coincidir con otra temporalidad. Debe cambiar cuando su propia evidencia estructural cumple las condiciones de su contrato. La Caja Negra debe conservar esa evidencia para que toda diferencia, demora o descoordinación pueda demostrarse con datos.

---

## 14. Código y registros de referencia

- [WINDOW_CONFIG y preparación de velas por motor](./context/EURUSD_CAE_C2_C3.ts)
- [TrendGeometryEngineV1 — fractales y confirmación de pivotes](./models/basic/TrendGeometryEngineV1.ts)
- [MacroTrendCluster H1 — código activo](./models/advanced/ENSAMBLE_MAYOR/MacroTrendCluster.ts)
- [TacticalTrendCluster M15 — código activo](./models/advanced/ENSAMBLE_MENOR/TacticalTrendCluster.ts)
- [OperationalTrendCluster M5 — código activo](./models/advanced/ENSAMBLE_OPERACION/OperationalTrendCluster.ts)
- [OperationalTrendCluster M5 — reparación pendiente](./02-REPARACIONES/OperationalTrendCluster.ts)
- [EURUSD_ClusterRouter — contratos y conexión de clusters](./models/advanced/EURUSD_ClusterRouter.ts)
- [TrendOrchestrator — validación y relaciones MTF](./models/combined/TrendOrchestrator.ts)
- [Registro TREND, DIRECCIÓN y S/R — 22-12-2026](./01_PRUEBAS/trend_dir_2026-12-22.md)

**Nota de auditoría:** este documento se construyó mediante revisión estática de los archivos indicados y contraste con el registro diario citado. No afirma que se hayan ejecutado pruebas automatizadas durante esta revisión.
