# README — PILARES DEL SISTEMA NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Operatividad:** SCALPING rápido, con recorridos orientativos de 4–15 pips  
**Autoridad operacional:** M5  
**Contextos de apoyo:** M15 y H1  
**Arquitectura:** Pipeline cuantitativo síncrono C0→C8  
**Estado del documento:** Definición conceptual base de los cuatro pilares

---

## 1. Propósito

Este documento establece los conceptos fundamentales de las cuatro especialidades que sostienen el análisis técnico de NEXUS:

1. **TREND — Desarrollo de la tendencia.**
2. **DIRECCIÓN — Movimiento direccional.**
3. **ESTRUCTURA Y MUROS — Organización de niveles y barreras del precio.**
4. **TRIGGER / MICRODIRECCIÓN — Activación microoperacional.**

La finalidad es mantener una separación permanente de responsabilidades. Cada pilar responde una pregunta distinta y produce su propia evidencia. Ninguno debe apropiarse del trabajo de otro.

Este documento fija conceptos y límites funcionales. No introduce fórmulas, umbrales ni cambios de código.

Para interpretar el régimen de mercado y la coordinación H1/M15/M5 antes de integrar reglas operativas, consultar [README_LOGICA_DE_MERCADO.md](./README_LOGICA_DE_MERCADO.md).

Para el análisis de implementación del cuarto pilar, consultar [README_LOGICAS_TRIGGER_SISTEMA.md](./README_LOGICAS_TRIGGER_SISTEMA.md).

## 2. Los cuatro pilares

### Pilar 1 — TREND: desarrollo estructural de la tendencia

**Definición**

TREND analiza cómo está construida y cómo evoluciona la trayectoria del precio a lo largo de una secuencia de velas. No se limita a observar hacia dónde se desplaza el precio en el instante actual: estudia la organización estructural del recorrido y su fase de desarrollo.

**Qué analiza**

- Secuencia de máximos y mínimos: HH, HL, LH y LL.
- Organización estructural dominante: ALCISTA, BAJISTA o LATERAL.
- Conservación o pérdida de pisos y techos protegidos.
- Desarrollo de impulsos y retrocesos.
- Fase de la tendencia: INICIO, CONTINUACIÓN o AGOTAMIENTO, según el contrato aplicable.
- Evidencia de ruptura, deterioro o transición estructural.
- Edad y evolución del tramo tendencial, cuando el contrato lo contempla.

**Pregunta que responde**

> ¿Qué estructura está desarrollando el precio y en qué fase de desarrollo se encuentra?

**Qué no le corresponde**

- No sustituye el análisis independiente de DIRECCIÓN.
- No debe reconstruir ni recalcular la metadata del motor direccional.
- No debe interpretar una vela contraria aislada como reversión estructural confirmada.
- No decide BUY, SELL ni NO OPERAR por sí solo.

**Aclaración terminológica obligatoria**

El campo o etiqueta `trend_direction` expresa la clasificación de la **tendencia estructural**: ALCISTA, BAJISTA o LATERAL. No equivale al resultado independiente del pilar DIRECCIÓN.

Por tanto, que TREND sea ALCISTA no obliga a que DIRECCIÓN sea BULL en la misma vela.

**Ejemplo de estructura alcista**

Una secuencia de máximos crecientes (HH) y mínimos crecientes (HL) describe una organización alcista. Durante esa secuencia puede aparecer un retroceso bajista sin que la estructura alcista haya quedado invalidada.

### Pilar 2 — DIRECCIÓN: movimiento direccional

**Definición**

DIRECCIÓN analiza hacia qué lado se está desplazando el precio dentro de su ventana de observación, qué lado domina ese movimiento, con qué fuerza se desarrolla, qué persistencia presenta y si muestra deterioro.

Mide el comportamiento direccional del movimiento; no reconstruye la trayectoria estructural de TREND.

**Qué analiza en NEXUS**

- **Dominancia:** relación entre +DI y −DI.
- **Fuerza direccional:** ADX.
- **Persistencia o eficiencia del desplazamiento:** Efficiency Ratio (ER).
- **Agotamiento direccional:** deterioro de ADX, del spread entre DI y de ER, según la salida del motor.

La clasificación direccional se expresa como:

- `BULL`
- `BEAR`
- `NEUTRAL`

La fuerza, persistencia y agotamiento se expresan mediante sus propias dimensiones y clases contractuales.

**Pregunta que responde**

> ¿Qué lado domina el movimiento reciente, con qué fuerza y persistencia, y está perdiendo ese dominio?

**Qué no le corresponde**

- No reconstruye HH, HL, LH o LL.
- No determina si existe una tendencia estructural confirmada.
- No identifica ni administra por sí sola los pisos y techos protegidos.
- No decide BUY, SELL ni NO OPERAR.
- No debe apropiarse de la clasificación de TREND.

**Distinción matemática**

El motor `DirectionalMovementEngineV1` produce metadata de movimiento direccional a partir de DMI de Wilder (+DI/−DI), ADX y ER de Kaufman, además de su diagnóstico de agotamiento. `DirectionalCluster` consume y organiza esa metadata; no vuelve a calcular los indicadores ni reconstruye TREND.

### Pilar 3 — ESTRUCTURA Y MUROS: niveles y barreras del precio

**Definición**

ESTRUCTURA Y MUROS analiza dónde se encuentran los niveles y zonas estructurales que pueden condicionar el recorrido del precio. Identifica su procedencia temporal, ubicación, relevancia, estado e interacción con el mercado.

Para evitar solapamientos, esta especialidad se distingue de TREND así:

- **TREND** describe la organización y evolución de la trayectoria tendencial.
- **ESTRUCTURA Y MUROS** describe los niveles, zonas y barreras de precio que el recorrido encuentra o puede encontrar.

**Qué analiza**

- Soportes y resistencias de H1, M15 y M5.
- Precio y zona de cada nivel.
- Temporalidad de origen y procedencia.
- Fuerza, pivotes, toques, rechazos e interacciones disponibles.
- Distancia del precio actual al nivel.
- Niveles próximos y siguientes barreras relevantes.
- Rupturas, retests y cambios de función del nivel.
- Espacio estructural disponible entre el precio y el siguiente muro.

**Estados semánticos contemplados por la guía**

- ACTIVE
- TESTED
- REJECTED
- PENETRATED
- BROKEN
- RETESTED
- FLIPPED
- INVALIDATED

Los productores solo pueden exponer los estados que realmente formen parte de sus contratos. No se deben inventar estados ni transiciones que no estén respaldados por metadata.

**Pregunta que responde**

> ¿Dónde están las barreras estructurales del precio, cuál es su estado y cuánto espacio existe antes de encontrar otra barrera?

**Qué no le corresponde**

- No decide la dirección del mercado.
- No declara por sí sola una tendencia.
- No decide BUY, SELL ni NO OPERAR.
- No convierte la proximidad a un muro en una decisión automática.
- No debe inventar niveles ni estados cuando la metadata no los proporciona.

**Memoria de niveles**

Los clusters productores analizan y exponen metadata. La memoria histórica y la gestión persistente de la evolución de los niveles corresponden al componente orquestador responsable de soportes y resistencias, no a la memoria interna de un cluster.

**Jerarquía de niveles**

- **H1:** muros y barreras macro.
- **M15:** muros y barreras tácticas.
- **M5:** muros y barreras operacionales.

Un muro de una temporalidad superior puede condicionar el espacio disponible de una oportunidad M5. Los niveles no deben desaparecer automáticamente por la aparición de niveles más recientes.

### Pilar 4 — TRIGGER / MICRODIRECCIÓN: activación microoperacional

**Definición**

Este pilar identifica el comportamiento microdireccional de corto horizonte y la activación del movimiento operacional. Su función es reconocer cuándo aparece una orientación micro y cuándo se produce una condición de activación, sin sustituir la lectura normal de TREND ni de DIRECCIÓN.

Se compone de dos conceptos relacionados, pero diferenciados:

- **MicroDirección:** orientación del desplazamiento microoperacional, su consistencia y persistencia de corto horizonte.
- **Trigger:** condición o evento de activación que identifica el momento operativo del movimiento.

**Qué analiza MicroDirección**

Según la metadata expuesta por su productor y contrato, puede incluir:

- Orientación micro: BULL, BEAR o NEUTRAL.
- Estado micro: CLEAR, FORMING o NEUTRAL.
- Desplazamiento de corto horizonte (ROC).
- Eficiencia micro del recorrido.
- Persistencia y consistencia direccional.
- Continuidad de la secuencia microdireccional.

**Pregunta que responde**

> ¿Qué orientación presenta el movimiento microoperacional y existe una condición de activación en el momento observado?

**Qué no le corresponde**

- No reconstruye la tendencia estructural.
- No sustituye DIRECCIÓN normal.
- No invalida por sí sola una estructura TREND.
- No administra soportes y resistencias.
- No decide BUY, SELL ni NO OPERAR por sí solo.

MicroDirección y Trigger aportan información rápida al análisis operacional. No deben apropiarse de las responsabilidades de los otros tres pilares.

---

## 3. Diferencia fundamental entre TREND y DIRECCIÓN

Esta distinción es obligatoria y no debe volver a confundirse:

| TREND | DIRECCIÓN |
|---|---|
| Analiza la estructura del recorrido. | Analiza el desplazamiento direccional reciente. |
| Observa swings, HH/HL/LH/LL y niveles protegidos. | Observa +DI/−DI, ADX, ER y su deterioro. |
| Describe tendencia, fase y evolución estructural. | Describe dominancia, fuerza, persistencia y agotamiento direccional. |
| Puede mantener una lectura alcista durante un retroceso bajista. | Puede señalar BEAR durante ese retroceso. |
| Su clasificación es ALCISTA, BAJISTA o LATERAL. | Su clasificación es BULL, BEAR o NEUTRAL. |

**Regla definitiva:**

> TREND describe cómo está construida y cómo evoluciona la trayectoria estructural. DIRECCIÓN describe hacia qué lado se está desplazando el precio y con qué características se produce ese movimiento.

No son dos cálculos equivalentes ni dos votos sobre una misma etiqueta. Miden fenómenos distintos.

## 4. Diferencias entre pilares: no implican automáticamente un error

Las cuatro especialidades pueden emitir lecturas diferentes en el mismo ciclo porque observan dimensiones diferentes del mercado.

| TREND | DIRECCIÓN | Interpretación posible |
|---|---|---|
| ALCISTA | BULL | El desplazamiento acompaña la estructura alcista. |
| ALCISTA | BEAR | Puede existir un retroceso o debilitamiento dentro de la estructura alcista. |
| ALCISTA | NEUTRAL | La estructura alcista permanece, pero no hay dominancia direccional clara. |
| LATERAL | BEAR | Existe desplazamiento vendedor sin que TREND haya confirmado una estructura bajista. |
| LATERAL | BULL | Existe desplazamiento comprador sin que TREND haya confirmado una estructura alcista. |
| BAJISTA | BULL | Puede existir un retroceso alcista o una posible transición todavía no confirmada estructuralmente. |
| BAJISTA | NEUTRAL | La estructura bajista permanece, aunque el movimiento reciente pierda dominancia. |

La diferencia de estado no demuestra por sí misma que un pilar esté retrasado o funcione mal.

Hay que distinguir:

1. **Diferencia de estado:** dos pilares muestran etiquetas distintas porque miden fenómenos distintos. Puede ser completamente válida.
2. **Retraso de respuesta:** un pilar tarda más de lo necesario en reconocer el fenómeno que tiene asignado. Esto debe investigarse con registros, ventanas, criterios y evidencia de su propio dominio.

No se debe confundir una divergencia analítica válida con una demora de procesamiento o de clasificación.

## 5. Ejemplos observados en los registros de NEXUS

El registro `01_PRUEBAS/trend_dir_2026-12-22.md` documenta estados distintos dentro de ciclos M5:

- **06:15 UTC:** TREND LATERAL; DIRECCIÓN BEAR (-0.12), clase WEAK; MicroDirección BEAR[CLEAR].
- **07:00 UTC:** TREND BAJISTA (INICIO), clase FUERTE; DIRECCIÓN NEUTRAL (-0.05), clase NORMAL; MicroDirección BULL[CLEAR].
- **07:05 UTC:** TREND LATERAL; DIRECCIÓN NEUTRAL (-0.02), clase WEAK; MicroDirección BULL[CLEAR].

Estos registros muestran por qué los pilares deben conservar identidades independientes. La discrepancia debe interpretarse con su contexto y evolución, no corregirse forzando a que todos emitan la misma clasificación.

## 6. Jerarquía multitemporal de los pilares

NEXUS trabaja con tres perspectivas temporales independientes:

| Temporalidad | Perspectiva | Responsabilidad |
|---|---|---|
| H1 | Macro | Contexto macro, tendencia y muros macro. |
| M15 | Táctica | Desarrollo táctico, estructura y muros tácticos. |
| M5 | Operacional | Autoridad operacional para la oportunidad de scalping. |

Cada contexto recibe la metadata producida por los motores que analizaron las velas de su propia temporalidad. Los clusters consumen la metadata correspondiente al contexto para el que fueron ejecutados.

Esta regla se considera establecida:

- Trabajo H1: se analiza la metadata H1 recibida.
- Trabajo M15: se analiza la metadata M15 recibida.
- Trabajo M5: se analiza la metadata M5 recibida.

No se vuelve a abrir como duda si un cluster M15 recibe metadata de motores calculada sobre M15, o si un cluster H1 recibe metadata calculada sobre H1. La responsabilidad de cada cluster comienza en la metadata de su contrato.

**Jerarquía de autoridad**

- M5 mantiene la autoridad operacional.
- M15 aporta contexto táctico.
- H1 aporta contexto macro.
- No existe obligación de que las tres temporalidades tengan la misma clasificación.
- Una lectura lateral en H1 no impide automáticamente que M15 desarrolle una tendencia táctica o que M5 encuentre una oportunidad operacional.

## 7. Separación de responsabilidades dentro de C0→C8

Los cuatro pilares no son cuatro decisores independientes. Son especialidades analíticas que contribuyen a una decisión construida en la arquitectura.

| Componente | Responsabilidad |
|---|---|
| C2/C3 — Motores | Producir cálculos y metadata matemática especializada. |
| C4 — Clusters | Consumir, validar, integrar y analizar metadata real de motores; entregar la evidencia establecida en sus contratos. |
| C5 — Orquestadores | Coordinar y contextualizar las especialidades. |
| C6 — SFE | Fusionar la evidencia y construir la decisión operacional. |
| C7 — DRE | Gestionar lote, SL, TP y riesgo. |
| C8 — Ejecución | Enviar la operación al broker. |

### Reglas vinculantes para los clusters

1. Los clusters no son sistemas de votación.
2. Los clusters no deciden si el sistema opera o no.
3. Los clusters no emiten BUY, SELL ni NO OPERAR.
4. Cada cluster analiza exclusivamente la metadata real que corresponde a su contrato.
5. No vuelve a ejecutar motores ni reconstruye cálculos pertenecientes a C2/C3.
6. No inventa metadata para completar un análisis.
7. Si falta metadata requerida, debe exponer la ausencia mediante `null`, `NO_METADATA` o el mecanismo explícito del contrato, junto con la advertencia correspondiente cuando proceda.
8. Si el contrato emite una clasificación, también debe exponer la metadata que sustenta esa clasificación.
9. Una especialidad no debe modificar ni apropiarse de la salida de otra.
10. Las salidas deben conservar procedencia, temporalidad y trazabilidad del snapshot.

### Regla de coordinación

Los pilares deben poder diferir. C5 debe conservar y coordinar esas diferencias; C6 es el responsable de integrarlas en la decisión según las reglas de la arquitectura. No se debe crear una alineación obligatoria artificial ni utilizar fórmulas de votos entre metadata.

## 8. Definiciones resumidas y permanentes

| Pilar | Definición esencial | Pregunta central |
|---|---|---|
| **TREND** | Organización y evolución de la trayectoria estructural. | ¿Cómo está construida la tendencia y en qué fase está? |
| **DIRECCIÓN** | Dominancia, fuerza, persistencia y agotamiento del movimiento. | ¿Hacia dónde se desplaza el precio y con qué características? |
| **ESTRUCTURA Y MUROS** | Ubicación, relevancia, estado y sucesión de barreras del precio. | ¿Qué niveles condicionan el recorrido y cuánto espacio queda? |
| **TRIGGER / MICRODIRECCIÓN** | Orientación micro y condición de activación operacional. | ¿Qué ocurre en el movimiento inmediato y cuándo se activa? |

**Principio final de NEXUS**

> Cada pilar observa una dimensión distinta del mercado. TREND explica la trayectoria; DIRECCIÓN explica el desplazamiento; ESTRUCTURA Y MUROS explica las barreras; TRIGGER / MICRODIRECCIÓN explica la activación inmediata. Los cuatro aportan evidencia independiente. Ninguno debe usurpar la responsabilidad de otro. La decisión final corresponde a C6, no a los clusters.

---

## 9. Referencias del repositorio

- [README maestro de arquitectura NEXUS](README.md)
- [DirectionalMovementEngineV1 — motor de movimiento direccional](models/basic/DirectionalMovementEngineV1.ts)
- [DirectionalCluster — consumidor de metadata direccional M5](models/advanced/ENSAMBLE_OPERACION/DirectionalCluster.ts)
- [MicroDirectionCluster — consumidor de metadata microdireccional](models/advanced/ENSAMBLE_OPERACION/MicroDirectionCluster.ts)
- [Registro Trend, Dirección y S/R — 22-12-2026](01_PRUEBAS/trend_dir_2026-12-22.md)
- [OperationalTrendCluster en 02-REPARACIONES](02-REPARACIONES/OperationalTrendCluster.ts)

**Nota de versiones:** la presencia de un archivo en `02-REPARACIONES` significa que está reparado y pendiente de implementación. No debe confundirse con el código activo de producción ni utilizarse para atribuirle resultados del sistema en vivo.
