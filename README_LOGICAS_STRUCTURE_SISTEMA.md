# README — LÓGICAS DE STRUCTURE Y MUROS EN NEXUS

**Sistema:** NEXUS Trading System  
**Mercado:** EUR/USD  
**Especialidad:** SCALPING / INTRADAY  
**Autoridad operacional:** M5  
**Contextos estructurales:** H1, M15 y M5  
**Ciclo:** velas cerradas, pipeline síncrono  
**Fecha de revisión del código de referencia:** 22-12-2026  
**Propósito:** explicar cómo se construyen los soportes y resistencias, cómo se evalúa cada muro, qué evidencia aporta cada temporalidad, qué información entrega cada cluster y cómo C5 organiza los tres contextos.

---

## 0. Mapa de los README principales

| Documento | Qué contiene | Cuándo consultarlo |
|---|---|---|
| [README.md](./README.md) | Documento maestro: identidad de NEXUS, arquitectura C0→C8, flujo general y jerarquía multitemporal. | Para comprender el sistema completo. |
| [README_PILARES_SISTEMA.md](./README_PILARES_SISTEMA.md) | Definición conceptual de TREND, DIRECCIÓN, ESTRUCTURA Y MUROS y TRIGGER/MICRODIRECCIÓN. | Para separar responsabilidades de los pilares. |
| [README_LOGICAS_TREND_SISTEMA.md](./README_LOGICAS_TREND_SISTEMA.md) | Lógica real de TREND H1, M15 y M5. | Para auditar la trayectoria y evolución tendencial. |
| [README_LOGICAS_DIRECCION_SISTEMA.md](./README_LOGICAS_DIRECCION_SISTEMA.md) | Lógica de Dirección M15/M5 y MicroDirección M5. | Para auditar dominancia, fuerza y orientación direccional. |
| [README_LOGICAS_STRUCTURE_SISTEMA.md](./README_LOGICAS_STRUCTURE_SISTEMA.md) | Lógica de los muros H1/M15/M5, motores, fuerza de niveles, clusters y entrega de C5. | Para auditar soportes, resistencias, calidad estructural y espacio disponible. |
| [README_LOGICAS_TRIGGER_SISTEMA.md](./README_LOGICAS_TRIGGER_SISTEMA.md) | Lógica de Trigger: impulso M5, precisión de entrada, microestructura, metadata y relación con Dirección/MicroDirección. | Para auditar el gatillo operacional y su coordinación direccional. |
| [README_LOGICA_DE_MERCADO.md](./README_LOGICA_DE_MERCADO.md) | Régimen de mercado H1, lateralidad sostenida, lectura táctica M15 y reactividad M5. | Para interpretar la coordinación multitemporal según el tipo de mercado. |
| [READ ME: WORK RULES](./READ%20ME:%20WORK%20RULES) | Reglas sobre repositorio, 02-REPARACIONES, versiones y trazabilidad. | Antes de revisar o modificar código. |

Carpetas de referencia:

- [01_PRUEBAS](./01_PRUEBAS/): registros y evidencia.
- [02-REPARACIONES](./02-REPARACIONES/): archivos reparados pendientes de integración. Una reparación allí no significa que esté incorporada al ejecutable.

**Alcance documental:** este README describe los archivos y contratos consultados en GitHub. GitHub es la referencia de código y estructura; no es el entorno donde corre el ejecutable NEXUS. La sincronización entre el código local de VS Code/EXE y GitHub depende de la actualización que se haga al integrar cambios.

---

## 1. Qué es STRUCTURE dentro de NEXUS

STRUCTURE responde a una pregunta distinta de TREND y DIRECCIÓN:

> ¿Dónde están los muros reales del precio, qué evidencia tiene cada zona, qué tan cerca está el precio de atravesarla y cuánto espacio estructural existe hasta el siguiente obstáculo?

La especialidad no se limita a devolver un soporte y una resistencia aislados. Construye una colección multinivel de zonas y las relaciona con la estructura de mercado de su propia temporalidad.

### Responsabilidades

- Detectar y agrupar pivotes de máximos y mínimos para construir zonas de soporte y resistencia.
- Medir la fuerza estructural de cada zona.
- Distinguir contacto, rechazo, nivel probado y ruptura.
- Calcular distancias al centro y a los bordes de las zonas.
- Relacionar cada muro con swings, niveles protegidos y eventos BOS/CHOCH disponibles.
- Identificar obstáculos por encima y por debajo del precio.
- Medir espacio estructural alcista y bajista en pips.
- Describir compresión, aproximación y evidencia de ruptura cuando el contrato del contexto lo contempla.

### Lo que no le corresponde

- No calcula la tendencia oficial de NEXUS ni sustituye los clusters TREND.
- No sustituye el pilar DIRECCIÓN.
- No determina BUY, SELL ni NO OPERAR.
- No declara por sí solo que se deba entrar, cerrar o invertir una operación.
- No atribuye los niveles a órdenes institucionales ni a liquidez real observada.
- No utiliza LiquidityMap, FVG ni volumen para construir la fuerza de los muros.
- Los clusters H1/M15/M5 no mantienen historial persistente entre ciclos.

La especialidad de estructura está formada, en los archivos revisados, por dos productores matemáticos C2 y tres clusters C4:

| Capa | Componente | Función |
|---|---|---|
| C2 | `MarketStructureEngineV2` | Produce swings, secuencia estructural, BOS/CHOCH y barridos. |
| C2 | `SupportResistanceEngineV2` | Construye las zonas S/R y calcula su fuerza, interacciones, estado y distancias. |
| C4 MAYOR | `MacroStructureCluster` | Interpreta los muros y la estructura H1. |
| C4 MENOR | `TacticalStructureCluster` | Interpreta los muros y la estructura M15. |
| C4 OPERACIÓN | `OperationalStructureCluster` | Interpreta los muros y la estructura M5. |
| C5 | `StructureOrchestrator` | Recibe y organiza las tres salidas; no vuelve a calcular los muros. |

---

## 2. Los dos motores C2 que producen la evidencia

### 2.1 MarketStructureEngineV2 — estructura de mercado

**Archivo:** [MarketStructureEngineV2.ts](./models/basic/MarketStructureEngineV2.ts)  
**ID:** `math_basic_market_structure_v2`  
**Versión revisada:** 2.2.0  
**Categoría:** structure

Este motor trabaja con la serie de velas que recibe. No conoce el instrumento, la temporalidad ni el estilo de trading. Las ventanas son cantidades de barras; la temporalidad la determina el conjunto de datos que le entrega el router.

#### Qué calcula

1. **Swings high/low:** máximos y mínimos locales únicos. Admite mesetas y las representa mediante su barra central.
2. **Confirmación:** un swing necesita barras posteriores. La longitud adaptativa `N_swings` determina cuántas observaciones deben existir a cada lado.
3. **Secuencia:** compara los dos últimos máximos y los dos últimos mínimos confirmados:
   - Ambos crecientes → `UPTREND`.
   - Ambos decrecientes → `DOWNTREND`.
   - Cualquier otra combinación → `RANGE`.
4. **BOS y CHOCH:** compara el cierre actual con los últimos swings confirmados.
5. **Sweeps:** detecta penetración del swing seguido de cierre de regreso, limitado a barras posteriores a la confirmación del swing.
6. **Proximidad de swings:** detecta zonas de máximos o mínimos cercanos mediante una tolerancia relativa de 0.001.

#### Parámetros y fórmulas relevantes

- `window_period = 150`.
- `swing_length = 5`.
- `sweep_window = 10`.
- `atr_reference_window = 100`.
- `volume_lookback = 20`.
- Calcula `atrRatio = currentATR / average(previous ATR observations)`.
- Calcula `adaptiveSwingLength = swing_length / atrRatio), limitado a un entero entre 2 y 8.
- Los swings se confirman al disponer de las barras derechas requeridas después del final de una meseta.
- BOS/CHOCH se apoyan en cierres que superan el último swing correspondiente.

**Distinción importante sobre volumen:** el motor valida y utiliza volumen para su cálculo heredado de `bos_strength`: compara el volumen de la barra evaluada con las 20 barras anteriores y limita el multiplicador a 2. Ese valor pertenece a la fuerza del evento BOS/CHOCH. No es la fuerza del muro S/R y no entra en la fórmula `strength` de `SupportResistanceEngineV2`.

El motor produce también swings enriquecidos con índice, precio, tipo, timestamp y prominencia local en ATR. Esta prominencia es una medida geométrica del swing, no la fuerza del soporte/resistencia.

---

### 2.2 SupportResistanceEngineV2 — productor de muros

**Archivo:** [SupportResistanceEngineV2.ts](./models/basic/SupportResistanceEngineV2.ts)  
**ID:** `math_basic_sr_v2`  
**Versión revisada:** 2.3.0  
**Categoría:** structure

Este es el productor directo de los muros. Recibe las velas enriquecidas y utiliza:

- OHLC.
- ATR por vela.
- `volatility_z` contextual de la última vela.
- Timestamp de cada vela cuando está disponible.

**No lee ni utiliza `volume`.** La fuerza de los muros se calcula exclusivamente con evidencia geométrica y estructural.

#### 2.2.1 Detección de pivotes

El parámetro adaptativo se calcula así:

```text
k = clamp(round(currentATR × swing_length_factor),
          swing_length_min,
          swing_length_max)
```

Valores declarados:

- `swing_length_factor = 10000`.
- `swing_length_min = 2`.
- `swing_length_max = 8`.

El motor busca máximos y mínimos locales usando una ventana simétrica de `k` barras anteriores y `k` posteriores. El pivote queda confirmado únicamente cuando están disponibles las barras posteriores necesarias. La metadata publica `confirmation_lag_bars = k`.

No se utiliza una vela futura respecto al cierre del ciclo: el pivote solo aparece en el cálculo cuando la ventana recibida ya contiene las barras que lo confirman.

#### 2.2.2 Tolerancia y agrupación de pivotes

El motor adapta la tolerancia de agrupación usando ATR y `volatility_z`:

```text
boundedVolatilityZ = clamp(volatility_z, -2, 3)
volatilityToleranceFactor =
    clamp(1 + boundedVolatilityZ × 0.10, 0.80, 1.30)

threshold =
    currentATR × (toleranceMultiplier / 0.1)
              × volatilityToleranceFactor
```

El parámetro declarado por defecto es `tolerance_atr_multiplier = 0.1`. Con ese valor, el umbral equivale al ATR actual modulado por un factor entre 0.80 y 1.30.

Los pivotes de máximos se agrupan por separado para formar resistencias; los pivotes de mínimos se agrupan para formar soportes. La comparación de pertenencia se realiza respecto al primer precio del cluster, no respecto a un centro que se vaya desplazando.

Para cada grupo:

- `price`: media de los precios de los pivotes.
- `zone_low`: mínimo precio de pivote menos media tolerancia.
- `zone_high`: máximo precio de pivote más media tolerancia.
- `zone_width`: anchura real resultante de la zona.

El resultado contiene todos los niveles encontrados en la ventana, no solo el más cercano.

#### 2.2.3 Contactos y rechazos

Un contacto se cuenta como episodio: varias velas consecutivas dentro de la misma zona no se cuentan como contactos independientes. El episodio termina cuando una vela deja de tocar la zona.

Para registrar un rechazo, el motor exige:

**Rechazo de soporte**
- La vela anterior cerró por encima del borde superior de la zona.
- La vela actual tocó la zona.
- El cierre queda en una posición favorable dentro del rango de la vela: al menos 0.65.
- Además, se verifica cuerpo alcista, mecha inferior suficiente o una posición de cierre especialmente favorable.

**Rechazo de resistencia**
- La vela anterior cerró por debajo del borde inferior de la zona.
- La vela actual tocó la zona.
- El cierre queda en una posición favorable para el rechazo: como máximo 0.35.
- Además, se verifica cuerpo bajista, mecha superior suficiente o una posición de cierre especialmente favorable.

Se cuenta como máximo un rechazo por episodio de contacto. Después del rechazo se mide la excursión favorable observada durante hasta tres velas cerradas posteriores, normalizada por el ATR de la vela del rechazo.

Esto diferencia:
- `touches`: episodios de contacto.
- `rejections`: contactos que cumplen los criterios geométricos de rechazo.
- `average_reaction_atr`: magnitud media de la reacción posterior en ATR.

Un contacto no significa automáticamente un rechazo.

#### 2.2.4 Fórmula de fuerza del muro

La fuerza de cada zona se calcula con cinco componentes, todos normalizados entre 0 y 1:

| Componente | Peso | Qué representa |
|---|---:|---|
| `pivot_quality` | 30 % | Cantidad de pivotes con rendimiento decreciente y compacidad entre sus precios. |
| `interaction_quality` | 20 % | Número de episodios de contacto independientes. |
| `rejection_quality` | 25 % | Frecuencia de rechazos por contacto y magnitud de la reacción posterior. |
| `geometry_quality` | 15 % | Penalización de zonas demasiado anchas respecto al ATR. |
| `freshness_quality` | 10 % | Vigencia según la última interacción; si no hay interacción, según el último pivote. |

Las relaciones principales del código son:

```text
pivot_count_score = 1 - exp(-pivot_count / 2.5)
pivot_compactness = 1 - clamp(pivot_price_dispersion / threshold)
pivot_quality = 0.65 × pivot_count_score
              + 0.35 × pivot_compactness

interaction_quality = 1 - exp(-touches / 2.5)

rejection_rate = rejections / touches
rejection_quality = 0.70 × rejection_rate
                  + 0.30 × reaction_quality

geometry_quality = 1 - clamp(zone_width_atr / 2.5)

freshness_quality = exp(-3 × age_fraction)

strength = 0.30 × pivot_quality
         + 0.20 × interaction_quality
         + 0.25 × rejection_quality
         + 0.15 × geometry_quality
         + 0.10 × freshness_quality
```

La implementación aplica `clamp(0,1)` a las magnitudes que lo requieren.

**Interpretación obligatoria de `strength`:**

- Es una puntuación heurística de evidencia estructural entre 0 y 1.
- No es una probabilidad de que el muro vaya a sostenerse.
- No garantiza rebote ni ruptura.
- No utiliza volumen ni un proxy de volumen.
- Los pesos están declarados en el código como coeficientes iniciales y requieren validación retrospectiva para considerarse calibrados empíricamente.

Cada nivel conserva también `strength_components`, por lo que se puede conocer si la puntuación procede principalmente de pivotes, interacciones, rechazos, geometría o vigencia.

#### 2.2.5 Estado del nivel

El estado se asigna por nivel:

- `ACTIVE`: todavía no registra contactos.
- `TESTED`: registra al menos un contacto.
- `BROKEN`: el cierre actual atraviesa el borde de la zona por más de `currentATR × break_atr_multiplier`.
- `INDETERMINATE`: existe en el contrato, aunque el constructor de niveles de esta versión asigna normalmente ACTIVE, TESTED o BROKEN.

Parámetro declarado: `break_atr_multiplier = 0.5`.

Un nivel `TESTED` no implica que haya rechazado el precio: para eso deben existir `rejections > 0`.

#### 2.2.6 Ruptura y falsa ruptura

La evaluación de la última vela revisa todas las zonas:

- `BREAK`: el cierre supera el borde de la zona por más de 0.5 ATR y el cierre anterior estaba en el lado previo de la zona.
- `FAKE_BREAK`: el máximo o mínimo de la última vela atraviesa el borde por más de 0.5 ATR, pero el cierre regresa dentro de la zona.
- `HOLD`: no se cumple ninguna de las condiciones anteriores.

La salida incluye `break_direction = UP | DOWN | null`.

#### 2.2.7 Salidas del motor

El contrato contiene:

- Campos históricos: `nearest_support`, `nearest_resistance`, `support_strength`, `resistance_strength`, `support_distance`, `resistance_distance`, `rejection_signal`, `level_behavior`, `zone_width`.
- Colecciones multinivel: `support_levels[]` y `resistance_levels[]`.
- Por nivel: centro, límites de zona, fuerza, componentes, pivotes, timestamps, contactos, rechazos, distancia al precio, distancia ATR, posición relativa y estado.
- Procedencia: `strength_method = GEOMETRIC_STRUCTURAL_EVIDENCE_V1`.
- Evento: `break_direction`.

Los campos raíz `direction` y `confidence` se conservan por compatibilidad histórica. No son la decisión del sistema y los clusters estructurales trabajan principalmente con `metadata`.

---

## 3. Ventanas efectivas por temporalidad

La ventana se aplica en C2/C3 mediante `WINDOW_CONFIG` y `prepareCandlesForModel` de [EURUSD_CAE_C2_C3.ts](./context/EURUSD_CAE_C2_C3.ts).

La tabla de configuración declara:

| Motor | M5 | M15 | H1 |
|---|---:|---:|---:|
| `math_basic_market_structure_v2` | 150 | 200 | 300 |
| `math_basic_sr_v2` | 150 | 200 | 300 |

El preparador entrega `data.slice(-n)` cuando el valor configurado es mayor que cero.

### Ventana que realmente procesa cada motor

| Temporalidad | MarketStructure: recibe del router | MarketStructure: procesa internamente | S/R: recibe y procesa |
|---|---:|---:|---:|
| H1 | hasta 300 | últimas 150 | hasta 300 |
| M15 | hasta 200 | últimas 150 | hasta 200 |
| M5 | hasta 150 | últimas 150 | hasta 150 |

La diferencia se debe a que `MarketStructureEngineV2` vuelve a aplicar internamente `data.slice(-window_period)`, con `window_period = 150`. En cambio, `SupportResistanceEngineV2` utiliza el array recibido completo y no vuelve a recortarlo.

Duración nominal de esas ventanas, si se dispone del número completo de velas:

| Motor / TF | Barras | Duración nominal |
|---|---:|---:|
| MarketStructure H1 | 150 | 150 horas = 6 días y 6 horas |
| MarketStructure M15 | 150 | 37.5 horas = 1 día y 13 horas 30 min |
| MarketStructure M5 | 150 | 12.5 horas = 12 horas 30 min |
| S/R H1 | 300 | 300 horas = 12 días y 12 horas |
| S/R M15 | 200 | 50 horas = 2 días y 2 horas |
| S/R M5 | 150 | 12.5 horas = 12 horas 30 min |

Estas son duraciones nominales de las barras solicitadas, no una afirmación de que cada ejecución siempre reciba el número completo. Si el array de entrada contiene menos datos, el preparador entrega los disponibles.

### Diferencia documental que debe quedar visible

Los archivos `TacticalStructureCluster.ts` y `OperationalStructureCluster.ts` declaran `SUPPORT_RESISTANCE_SOURCE_WINDOW = 75` y sus comentarios describen 75 velas S/R. Sin embargo:

- `WINDOW_CONFIG` declara 200 para M15 y 150 para M5.
- `prepareCandlesForModel` entrega esas cantidades al motor.
- `SupportResistanceEngineV2.predict()` no recorta el array que recibe.
- Los campos `data_quality.analysis_windows_bars.support_resistance` de esos clusters publican el valor 75.

Por tanto, el 75 publicado por esos clusters no coincide con la ventana de entrada configurada en C2/C3. Para describir el procesamiento observado en el código, deben prevalecer la configuración central y el comportamiento del motor: M15 200 y M5 150, siempre que haya datos suficientes.

**Etiqueta de auditoría: [ESTRUCTURAL] DESCUADRE DE VENTANA DECLARADA Y VENTANA CONFIGURADA.** Se documenta; este README no modifica los archivos.

---

## 4. Cómo evalúa los muros cada cluster

Los tres clusters utilizan los mismos dos productores principales y conservan la fuerza S/R que entrega el motor. La diferencia está en el contexto temporal, las validaciones y las capas de interpretación que construye cada cluster.

### 4.1 H1 — MacroStructureCluster

**Archivo:** [MacroStructureCluster.ts](./models/advanced/ENSAMBLE_MAYOR/MacroStructureCluster.ts)  
**Nivel:** C4 MAYOR  
**Contexto:** macro H1

#### Fuentes

Obligatorias:
- `math_basic_market_structure_v2`.
- `math_basic_sr_v2`.

Opcionales:
- `math_basic_bollinger_v1`.
- `math_garch_volatility`.

C4 pasa al cluster las velas enriquecidas H1 de C1 como contexto. El precio de referencia se obtiene primero de `current_price` de S/R; si falta, el cluster intenta reconstruirlo con los precios, distancias y posiciones de los niveles; si no puede, utiliza el cierre de la última vela H1 recibida. El tiempo se obtiene de S/R o de esa última vela H1.

#### Tratamiento de los niveles

1. Normaliza los niveles S/R a contratos H1.
2. Conserva la fuerza y sus cinco componentes originales.
3. Relaciona cada nivel con swings, niveles protegidos y eventos BOS/CHOCH disponibles.
4. Elimina de las colecciones macro los niveles cuyo estado es `BROKEN`.
5. Ordena hasta cinco soportes y cinco resistencias por distancia a la zona.
6. Selecciona por separado el soporte y la resistencia de mayor fuerza.
7. Construye obstáculos por encima y por debajo del precio exclusivamente desde niveles S/R.

#### Clasificación relativa de fuerza

H1 no cambia la puntuación numérica `strength`. Añade una clase relativa dentro del conjunto de niveles S/R del ciclo:

- `WEAK`: hasta el percentil 25.
- `MODERATE`: hasta el percentil 50.
- `STRONG`: hasta el percentil 75.
- `MAJOR`: por encima del percentil 75.
- `UNCLASSIFIED`: sin puntuación numérica.

Si todos los niveles tienen exactamente la misma fuerza y hay más de uno, el código asigna `MODERATE` a todos.

Estas clases no son umbrales absolutos y no significan que un nivel H1 sea intrínsecamente fuerte por superar un valor fijo.

#### Evidencia estructural por muro

Para cada S/R, el cluster genera un expediente con:

- `related_swings`.
- `related_protected_levels`.
- `related_bos`.
- `related_choch`.
- `related_breakouts`.
- `nearest_references_by_category`.
- `related_structural_evidence_count`.

La relación espacial entre una evidencia y el muro se clasifica como:

- `OVERLAPPING`: las zonas se cruzan.
- `GEOMETRICALLY_ADJACENT`: no se cruzan, pero la separación no supera la mitad del ancho combinado.
- `SEPARATE`: están separadas geométricamente.

El conteo relacionado excluye las evidencias `SEPARATE`.

#### Swings protegidos H1

- En `UPTREND`, toma el último swing low como piso protegido.
- En `DOWNTREND`, toma el último swing high como techo protegido.
- Si existe el CHOCH contrario correspondiente, lo marca `THREATENED`; si no, `PROTECTED`.

En H1, el cluster conserva del swing enriquecido su timestamp y `prominence_atr`. La fuerza del swing protegido se expresa mediante esa prominencia geométrica local en ATR. Es una inferencia del cluster basada en el último swing y el estado/evento recibido; no una etiqueta nativa de protección emitida por MarketStructureEngineV2.

#### Espacio estructural H1

El cluster crea:

- `macro_obstacles_above`.
- `macro_obstacles_below`.
- `macro_nearest_obstacle_above`.
- `macro_nearest_obstacle_below`.
- `macro_nearest_structural_resistance`.
- `macro_nearest_structural_support`.
- `macro_upside_structural_space_pips`.
- `macro_downside_structural_space_pips`.

El espacio alcista se mide hasta la resistencia estructural más cercana. El espacio bajista se mide hasta el soporte estructural más cercano. Los obstáculos proceden exclusivamente de S/R; no se sustituyen por pools de liquidez, equal highs/lows o FVG.

Los estados de espacio son:
- `MEASURED`: hay muro estructural del lado correspondiente.
- `NO_OBSTACLE_DETECTED`: hay datos S/R, pero no se encontró obstáculo de ese tipo.
- `SR_DATA_MISSING`: faltan niveles S/R suficientes para medirlo.

#### Rango y compresión H1

Cuando MarketStructure informa `RANGE` o `MANIPULATION / RANGE`, el cluster puede construir una zona de rango con el swing high máximo y el swing low mínimo de la ventana.

Bollinger y GARCH son auxiliares:
- Bollinger en `SQUEEZE` → `macro_compression_state = HIGH`.
- Si falta o es inválido → `INDETERMINATE`.
- `macro_breakout_pressure` conserva EMI solo cuando Bollinger está en expansión y GARCH indica fase `EXPANSION`.

#### Magnitud de calidad H1

`macro_structure_quality` mide cobertura de las dos fuentes obligatorias: número de fuentes válidas dividido entre dos. No mide la probabilidad de que los muros reaccionen.

`macro_support_strength` y `macro_resistance_strength` representan la puntuación del nivel más fuerte de cada lado, no necesariamente la del muro más cercano. Para el muro más cercano están las colecciones `macro_nearest_supports` y `macro_nearest_resistances`.

---

### 4.2 M15 — TacticalStructureCluster

**Archivo:** [TacticalStructureCluster.ts](./models/advanced/ENSAMBLE_MENOR/TacticalStructureCluster.ts)  
**Nivel:** C4 MENOR  
**Contexto:** táctico M15  
**Versión declarada:** 2.2.0

M15 conserva el esqueleto estructural H1 —muros, clasificación relativa, expediente de evidencia, swings protegidos, eventos, rango, obstáculos y espacio— pero lo vuelve a calcular únicamente con productores y precio/ATR M15. No mezcla niveles H1 ni M5 dentro del cálculo del cluster.

#### Entradas y validaciones

Obligatorias:
- MarketStructure M15.
- SupportResistance M15.
- GARCH M15.

Opcional:
- Bollinger M15.

El router entrega al cluster:
- `timeframe = M15`.
- `candleClosed = true`.
- `currentPrice`: cierre de la última vela enriquecida M15 de C1.
- `currentATR`: `caeMenor.atr_absolute`.
- `barTimestamp`: timestamp de la última vela M15.

El cluster valida el contexto, símbolo, precio, ATR y timestamp. Si S/R exporta `current_timestamp` y no coincide con el timestamp M15 del contexto, rechaza el cálculo. Si el productor no entrega timestamp, continúa y declara que no pudo verificarlo.

#### Cálculo contextual de cada muro

- Valida todos los niveles recibidos desde S/R, incluida su fuerza y sus cinco componentes.
- Conserva `price`, `zone_low`, `zone_high`, estado, pivotes, contactos, rechazos y strength original.
- Recalcula la distancia del precio M15 al borde real de cada zona:
  - `distance_to_zone_price`.
  - `distance_to_zone_pips`.
  - `distance_to_zone_atr`.
- `active_barrier` es verdadero para niveles `ACTIVE` o `TESTED`; falso para `BROKEN`.
- `observed_rejection` es verdadero si el nivel tiene uno o más rechazos observados.

Un precio dentro de una zona tiene distancia al borde igual a cero. Eso significa que está dentro de la zona, no que ya la haya roto.

#### Selección de muros

El cluster entrega:
- Todos los niveles de soporte y resistencia recibidos, con su estado.
- `nearest_tactical_support` y `nearest_tactical_resistance`: muro activo más cercano por distancia a zona.
- Hasta cinco niveles cercanos por lado.
- `tactical_strongest_support` y `tactical_strongest_resistance`: muro activo de mayor fuerza por lado.
- Obstáculos superiores e inferiores.
- Espacio estructural al siguiente muro.

Los campos `tactical_support_strength` y `tactical_resistance_strength` corresponden al muro cercano seleccionado, no al muro más fuerte. Para el más fuerte existen campos separados.

#### Clasificación de fuerza M15

Conserva el `strength` original de SupportResistanceEngineV2 y clasifica relativamente todos los niveles no rotos del ciclo:

- `WEAK`, `MODERATE`, `STRONG`, `MAJOR`.
- La base es `RELATIVE_QUARTILE_CURRENT_CYCLE`.
- La puntuación se marca `PROVISIONAL_NOT_EMPIRICALLY_CALIBRATED`.

Los cuartiles se calculan dentro del conjunto actual de niveles M15. Por eso la clase de un mismo muro puede variar de un ciclo a otro si cambia el conjunto de niveles. No representa un umbral absoluto y no debe compararse directamente como si fuera una escala calibrada entre H1, M15 y M5.

#### Swings protegidos M15

La regla de protección se basa en la secuencia estructural recibida:

- `UPTREND`: último swing low como protegido.
- `DOWNTREND`: último swing high como protegido.
- CHOCH contrario: `THREATENED`.

En la implementación M15, `validateSwingArray` normaliza los swings a `index`, `price` y `type`, dejando timestamp y prominencia como `null`. Por ello los swings protegidos M15 no reciben puntuación de fuerza desde `prominence_atr`, aunque el productor MarketStructureEngineV2 sí genera esa información en sus arrays enriquecidos.

#### Relación entre muros y eventos

El cluster relaciona cada S/R con swings, protected levels, BOS, CHOCH y eventos de ruptura que tengan precio de referencia. La relación espacial se clasifica con la misma regla de solapamiento/adyacencia/separación descrita para H1.

Los eventos BOS/CHOCH del productor no llevan timestamp ni índice propios en su contrato de salida; el cluster asocia su precio de referencia al último swing correspondiente. Un evento de ruptura S/R creado desde `level_behavior` lleva `level_price = null`, por lo que no puede asociarse espacialmente a un muro concreto en el expediente individual.

#### Presión de ruptura M15

El cluster construye `breakout_pressure` con tres evidencias posibles por lado:

1. GARCH en `SQUEEZE` y muro cercano a una distancia igual o menor a 1 ATR.
2. BOS alcista o bajista.
3. Resistencia o soporte marcado como `BROKEN`.

Cuenta las evidencias alcistas y bajistas. El score es el mayor conteo dividido entre tres:

```text
evidence_score = max(bullish_evidence_count,
                     bearish_evidence_count) / 3
```

El campo histórico `tactical_breakout_probability` recibe ese valor, pero el propio contrato aclara:

`score_semantics = EVIDENCE_COUNT_NOT_CALIBRATED_PROBABILITY`.

Por tanto, no es una probabilidad estadística calibrada de ruptura.

Los estados incluyen:
- `NO_BREAKOUT_EVIDENCE`.
- `APPROACHING_RESISTANCE` / `APPROACHING_SUPPORT`.
- `COMPRESSION_NEAR_RESISTANCE` / `COMPRESSION_NEAR_SUPPORT`.
- `COMPRESSION_INSIDE_RANGE`.
- `BULLISH_BOS_DETECTED` / `BEARISH_BOS_DETECTED`.
- `RESISTANCE_BREACHED_WAITING_BOS` / `SUPPORT_BREACHED_WAITING_BOS`.
- Confirmación combinada BOS + muro roto.
- `CONFLICTING_BREAKOUT_EVIDENCE`.

**Dos avisos de lectura:**
- `RESISTANCE_BREACHED_WAITING_BOS` indica que una resistencia anterior aparece como rota y el BOS alcista todavía no está confirmado; no afirma que la resistencia más cercana esté rota.
- `boundary_distance_atr = 0` indica que el precio está dentro de la zona del muro seleccionado; no confirma que haya superado el borde de salida.

El cluster utiliza GARCH `SQUEEZE` para las banderas de presión de ruptura. El indicador de compresión publicado aparte se obtiene de Bollinger; son fuentes y campos distintos.

#### Estado táctico M15

El cluster diferencia:
- `POST_BREAKOUT`: BOS del lado correspondiente más muro roto.
- `BREAKOUT_IMMINENT`: compresión y proximidad a una frontera según los estados de presión.
- `HEALTHY_CONSOLIDATION` / `WEAK_CONSOLIDATION`: rango o rango/manipulación.
- `HEALTHY_TREND`: condición no clasificada como rango.

No diagnostica reversión: esa responsabilidad se mantiene separada en TacticalReversalCluster.

#### Calidad y cobertura M15

- `tactical_structure_quality` se asigna a 1 en el código; no es una puntuación calculada de calidad de los muros.
- `tactical_structure_data_status` depende de la presencia/validez de Bollinger: puede ser `PARTIAL` si no está presente, `VALID` si está válido o `INVALID` si está presente pero su metadata no cumple.
- Los productores principales MarketStructure, S/R y GARCH son obligatorios: si falta uno o su contrato es inválido, la función devuelve `null`.

---

### 4.3 M5 — OperationalStructureCluster

**Archivo:** [OperationalStructureCluster.ts](./models/advanced/ENSAMBLE_OPERACION/OperationalStructureCluster.ts)  
**Nivel:** C4 OPERACIÓN  
**Contexto:** operacional M5  
**Versión declarada:** 2.2.0

M5 aplica la misma familia de análisis estructural que M15, pero con el cierre y ATR operacional M5. No incorpora niveles calculados en H1 o M15 a su cálculo propio.

#### Entradas y validaciones

Obligatorias:
- MarketStructure M5.
- SupportResistance M5.
- GARCH M5.

Opcional:
- Bollinger M5.

El router entrega:
- `timeframe = M5`.
- `candleClosed = true`.
- `currentPrice`: cierre de la última vela operacional.
- `currentATR`: ATR de C1 operacional.
- `barTimestamp`: timestamp de la última vela M5.

El cluster valida que el contexto sea M5, vela cerrada, símbolo EURUSD, precio/ATR positivos y timestamp válido. Si el timestamp de S/R existe y no coincide con el timestamp del contexto, devuelve `null`.

#### Evaluación de cada muro

M5 aplica las mismas operaciones matemáticas que M15:

- Valida los niveles y su strength de SupportResistanceEngineV2.
- Calcula distancia al borde de zona en precio, pips y ATR.
- Marca `active_barrier` para estados `ACTIVE` y `TESTED`.
- Conserva los niveles `BROKEN` para que puedan alimentar la evidencia de muro atravesado.
- Selecciona muro de soporte/resistencia más cercano, hasta cinco niveles por lado y muro más fuerte por cada lado.
- Calcula obstáculos, espacio estructural y expediente individual de evidencia.
- Calcula presión de ruptura con compresión GARCH, proximidad a 1 ATR, BOS y nivel roto.

#### Fuerza M5

La fuerza numérica de cada muro no se recalcula. Se conserva la salida de `SupportResistanceEngineV2`.

La clasificación `WEAK` / `MODERATE` / `STRONG` / `MAJOR` es relativa al conjunto M5 del ciclo actual. Los campos `operational_support_strength` y `operational_resistance_strength` muestran la fuerza de los muros cercanos; los muros de mayor strength se entregan en `operational_strongest_support` y `operational_strongest_resistance`.

#### Swings protegidos M5

La regla es la misma:
- UPTREND → último swing low protegido.
- DOWNTREND → último swing high protegido.
- CHOCH contrario → amenazado.

Como en M15, el normalizador M5 reduce los swings a `index`, `price` y `type`; la salida de swing protegido no conserva timestamp ni prominencia y su fuerza queda `null`.

#### Estado operacional M5

Los estados y la presión de ruptura siguen la misma lógica estructural que M15:
- `POST_BREAKOUT`.
- `BREAKOUT_IMMINENT`.
- `HEALTHY_CONSOLIDATION`.
- `WEAK_CONSOLIDATION`.
- `HEALTHY_TREND`.
- `INDETERMINATE` en el tipo de salida.

El campo `operational_breakout_probability` es el score de conteo de evidencias dividido entre tres, no una probabilidad calibrada.

**M5 es el contexto estructural operacional de NEXUS**, pero el cluster solo describe los muros y el estado de estructura. No emite la decisión de trading.

#### Calidad y cobertura M5

- `operational_structure_quality` se asigna a 1 en el código; no mide empíricamente la calidad de los muros.
- `operational_structure_data_status` depende de la presencia y validez de Bollinger, mientras que MarketStructure, S/R y GARCH son productores obligatorios.
- Si falta un productor obligatorio, falla la validación o el timestamp S/R contradice el contexto M5, el cluster retorna `null`.

---

## 5. Comparación directa H1 / M15 / M5

| Característica | H1 — Macro | M15 — Tactical | M5 — Operational |
|---|---|---|---|
| Datos de estructura | MarketStructure H1 + S/R H1 | MarketStructure M15 + S/R M15 | MarketStructure M5 + S/R M5 |
| Referencia de precio | Metadata S/R; reconstrucción; fallback a último cierre H1 | Cierre M15 explícito de C1 | Cierre M5 explícito de C1 |
| ATR para contextualizar | El productor S/R incluye su ATR; Macro usa distancias del productor | `caeMenor.atr_absolute` | ATR operacional de C1 |
| GARCH | Opcional | Obligatorio | Obligatorio |
| Bollinger | Opcional | Opcional | Opcional |
| Fuerza numérica del muro | Se conserva del motor S/R | Se conserva del motor S/R | Se conserva del motor S/R |
| Clase de fuerza | Cuartil relativo H1 | Cuartil relativo M15 | Cuartil relativo M5 |
| Niveles cercanos | Hasta 5 por lado | Hasta 5 por lado | Hasta 5 por lado |
| Muro más fuerte | Sí | Sí | Sí |
| Evidencia por muro | Swings, protected, BOS, CHOCH y evidencia de ruptura disponible | Swings, protected, BOS, CHOCH y ruptura S/R con precio no localizado | Igual que M15 |
| Distancia a borde | Se usa al crear obstáculos/espacio | Expresa precio, pips y ATR por nivel | Expresa precio, pips y ATR por nivel |
| Presión de ruptura | No produce el mismo objeto `breakout_pressure` de M15/M5 | Sí, score de evidencias | Sí, score de evidencias |
| Historial persistente | No dentro del cluster | No dentro del cluster | No dentro del cluster |

### Una diferencia importante al leer la fuerza

La escala `strength` proviene de la misma fórmula C2, pero las clases relativas se calculan dentro de cada temporalidad y ciclo. Por eso:

- `MAJOR` H1 no equivale automáticamente a `MAJOR` M15 o M5.
- No debe compararse el percentil entre temporalidades como si compartieran una distribución común.
- Un muro puede ser el más fuerte de M5 y no serlo dentro del conjunto H1.
- Cercanía y fuerza son dimensiones diferentes: el muro más cercano no tiene por qué ser el más fuerte.

---

## 6. Qué metadatos entrega cada cluster

### H1 — MacroStructureCluster

Campos principales:
- `macro_support_levels`, `macro_resistance_levels`.
- `macro_nearest_supports`, `macro_nearest_resistances`.
- `macro_strongest_support`, `macro_strongest_resistance`.
- `macro_support_strength`, `macro_resistance_strength`.
- `macro_protected_highs`, `macro_protected_lows`.
- `macro_bos_events`, `macro_choch_events`, `macro_breakout_events`.
- `macro_range_zones`.
- `macro_obstacles_above`, `macro_obstacles_below`.
- `macro_upside_structural_space_pips`, `macro_downside_structural_space_pips`.
- `macro_nearest_structural_resistance`, `macro_nearest_structural_support`.
- `macro_structure_quality`, `macro_structure_data_status` y contadores de análisis.

### M15 — TacticalStructureCluster

Campos principales:
- `tactical_support_levels`, `tactical_resistance_levels`.
- `nearest_tactical_support`, `nearest_tactical_resistance`.
- `tactical_nearest_supports`, `tactical_nearest_resistances`.
- `tactical_strongest_support`, `tactical_strongest_resistance`.
- `tactical_support_strength`, `tactical_resistance_strength`.
- `distance_to_support_pips`, `distance_to_resistance_pips`.
- `tactical_protected_highs`, `tactical_protected_lows`.
- `tactical_bos_events`, `tactical_choch_events`, `tactical_breakout_events`.
- `tactical_obstacles_above`, `tactical_obstacles_below`.
- `tactical_upside_structural_space_pips`, `tactical_downside_structural_space_pips`.
- `tactical_range_bounds`, `tactical_range_zones`.
- `breakout_pressure`, `tactical_structure_state`, `tactical_structure_data_status`.

### M5 — OperationalStructureCluster

Campos principales:
- `operational_support_levels`, `operational_resistance_levels`.
- `nearest_operational_support`, `nearest_operational_resistance`.
- `operational_nearest_supports`, `operational_nearest_resistances`.
- `operational_strongest_support`, `operational_strongest_resistance`.
- `operational_support_strength`, `operational_resistance_strength`.
- `distance_to_support_pips`, `distance_to_resistance_pips`.
- `operational_protected_highs`, `operational_protected_lows`.
- `operational_bos_events`, `operational_choch_events`, `operational_breakout_events`.
- `operational_obstacles_above`, `operational_obstacles_below`.
- `operational_upside_structural_space_pips`, `operational_downside_structural_space_pips`.
- `operational_range_bounds`, `operational_range_zones`.
- `breakout_pressure`, `operational_structure_state`, `operational_structure_data_status`.

Los contratos por nivel contienen, entre otros, `price`, `zone_low`, `zone_high`, `strength`, `strength_components`, `strength_class`, `pivot_count`, `touches`, `rejections`, `rejection_rate`, `distance_to_zone_pips`, `distance_to_zone_atr`, `active_barrier`, `observed_rejection`, `status` y el expediente `analysis`.

---

## 7. Qué hace C5 StructureOrchestrator

**Archivo consultado:** [StructureOrchestrator.ts](./models/combined/StructureOrchestrator.ts)

El orquestador recibe tres salidas de C4 y el identificador del ciclo:

```text
StructureOrchestratorInput
  snapshotId
  macro       ← MacroStructureCluster H1
  tactical    ← TacticalStructureCluster M15
  operational ← OperationalStructureCluster M5
```

La llamada del router de orquestadores entrega los resultados de clusters bajo las claves:
- `macro_structure`.
- `tactical_structure`.
- `operational_structure`.

### Qué hace

1. Recibe la salida completa de cada cluster.
2. Conserva internamente cada salida completa del ciclo actual.
3. Expone en el contrato externo las claves analizadas que tiene declaradas para H1, M15 y M5.
4. Conserva los mismos nombres y valores de los campos seleccionados.
5. Pasa `snapshotId` sin alterarlo.
6. Si un cluster no entrega resultado, ese contexto se representa como `null`.

### Qué no hace

- No recalcula soportes ni resistencias.
- No vuelve a calcular la fuerza de los muros.
- No vuelve a seleccionar pivotes.
- No recalcula la distancia a los bordes.
- No crea un muro común fusionando H1, M15 y M5.
- No decide que un muro de un contexto tenga prioridad sobre otro.
- No emite BUY, SELL ni NO OPERAR.
- No conserva una serie histórica de ciclos.

La propiedad interna `inside` se sustituye con los datos del ciclo actual en cada llamada. No es una memoria de evolución histórica de los muros.

**Conclusión de responsabilidad:** los tres clusters realizan el análisis específico de cada temporalidad; C5 StructureOrchestrator recibe esos tres contextos y los organiza. La jerarquía operacional y cualquier fusión posterior pertenecen a los componentes que consumen C5, no a este orquestador.

---

## 8. Separaciones que no deben confundirse

### STRUCTURE frente a TREND

- TREND describe la evolución de la trayectoria: secuencia de swings, impulsos, retrocesos, niveles protegidos y fase.
- STRUCTURE describe las zonas S/R, su calidad geométrica, contactos, rechazos, ruptura y espacio hasta obstáculos.
- Ambos pueden utilizar swings como evidencia, pero no realizan el mismo trabajo.

### STRUCTURE frente a DIRECCIÓN

- DIRECCIÓN evalúa movimiento direccional, dominancia, fuerza y persistencia.
- STRUCTURE evalúa muros y geometría espacial.
- Una dirección alcista no elimina una resistencia situada por encima del precio.

### STRUCTURE frente a LIQUIDITY / MICROSTRUCTURE

- La fuerza S/R de `SupportResistanceEngineV2` no utiliza volumen.
- `MarketStructureEngineV2` puede producir `liquidity_zones` y sweeps, y usa volumen en su cálculo de `bos_strength`; eso no forma parte de la fuerza del muro S/R.
- Los clusters de estructura revisados no incorporan LiquidityMap, OrderFlow, FVG ni volumen como componentes de fuerza de los muros.

### STRUCTURE frente a TRIGGER

- Structure localiza y describe las barreras.
- Trigger evalúa la activación operacional.
- La proximidad a un muro puede ser contexto para otra especialidad, pero Structure no declara que exista un gatillo de entrada.

---

## 9. Puntos de auditoría que deben mantenerse visibles

### [ESTRUCTURAL] 1. Ventana S/R declarada distinta de la ventana configurada

M15/M5 publican 75 barras en constantes y `data_quality`, pero `WINDOW_CONFIG` entrega 200 a M15 y 150 a M5 y el motor S/R procesa el array completo recibido. Debe utilizarse la ventana central y el comportamiento efectivo del motor para interpretar la cantidad de datos procesados.

### [PESO] 2. Fuerza de muro provisional

Los pesos 30/20/25/15/10 son explícitos en el motor, pero el propio productor los identifica como coeficientes iniciales no calibrados retrospectivamente. No debe hablarse de probabilidad ni de tasa de éxito.

### [ESTRUCTURAL] 3. Las clases de fuerza son relativas al ciclo y a la temporalidad

`WEAK`, `MODERATE`, `STRONG` y `MAJOR` son cuartiles del conjunto de niveles de la temporalidad actual. No son umbrales absolutos ni una escala comparable directamente entre H1/M15/M5.

### [METADATA] 4. Prominencia de swings preservada de forma distinta

MarketStructureEngineV2 entrega swings enriquecidos con timestamp y `prominence_atr`. MacroStructureCluster conserva esos campos para sus swings protegidos H1. Tactical y Operational normalizan los swings a `index`, `price`, `type` y pierden timestamp/prominencia; por eso la fuerza del swing protegido M15/M5 queda `null`. Esto no modifica la fuerza S/R que llega del motor SupportResistance.

### [ESTRUCTURAL] 5. Rupturas H1 y M15/M5 no se alimentan de la misma forma

M15/M5 construyen eventos desde `level_behavior` y `break_direction` de SupportResistanceEngineV2. El evento generado no contiene precio ni referencia exacta del muro, por lo que no puede relacionarse con un nivel individual en el expediente espacial.

MacroStructureCluster, en cambio, lee `market.breakout_events` desde MarketStructure metadata y no utiliza `sr.level_behavior` para construir `macro_breakout_events`. MarketStructureEngineV2 v2.2.0 revisado publica BOS/CHOCH, swings, zonas y sweeps, pero su objeto de salida mostrado no incluye `breakout_events`. Por ello, con ese contrato concreto, no se debe asumir que Macro recibe los eventos de ruptura S/R que sí construyen M15/M5.

### [SEMÁNTICA] 6. Los scores llamados breakout_probability no son probabilidades

En M15/M5, `tactical_breakout_probability` y `operational_breakout_probability` reciben un conteo de evidencias dividido entre tres. La semántica declarada es `EVIDENCE_COUNT_NOT_CALIBRATED_PROBABILITY`.

### [SEMÁNTICA] 7. structure_quality no mide la calidad predictiva de los muros

- H1: `macro_structure_quality` mide cobertura de las dos fuentes base.
- M15/M5: `tactical_structure_quality` y `operational_structure_quality` se asignan directamente a 1. No deben interpretarse como puntuaciones empíricas de fuerza, fiabilidad o probabilidad de reacción.

### [MEMORIA] 8. Los clusters no guardan evolución histórica

Los expedientes por muro se reconstruyen en cada llamada y están marcados `CURRENT_CYCLE_ONLY`. Los estados históricos como `RETESTED`, `FLIPPED` o `INVALIDATED` no se fabrican en estos clusters. El código M15 remite la evolución persistente a una especialidad separada de gestión de niveles; su lógica no se describe aquí porque no forma parte de los tres clusters analizados.

---

## 10. Qué debe mostrar la Caja Negra para auditar un muro

Para que un evento estructural se pueda reconstruir sin confundir niveles, cada registro debería conservar la salida original del cluster y, como mínimo, estos campos:

**Identidad del contexto**
- `snapshotId`.
- Temporalidad H1/M15/M5.
- Timestamp de la última vela cerrada.
- Precio y ATR del contexto.
- Cantidad de barras usada por cada productor.

**Identidad del muro**
- `level_ref`, tipo SUPPORT/RESISTANCE.
- `price`, `zone_low`, `zone_high`, ancho de zona.
- `status`, `active_barrier`.
- `pivot_count`, `pivot_indices`, `origin_index`, `last_pivot_index`.
- `touches`, `rejections`, `rejection_rate`, última interacción.

**Calidad y cercanía**
- `strength`, `strength_basis`, `strength_components`.
- `strength_class`, `strength_percentile`.
- `distance_from_current_price`, `distance_atr`.
- `distance_to_zone_pips`, `distance_to_zone_atr`.
- `observed_rejection`.

**Contexto estructural asociado**
- Swings relacionados.
- Protected highs/lows y su estado.
- BOS/CHOCH relacionados.
- Eventos de ruptura, dejando explícito si carecen de precio de referencia.
- Obstáculos superiores/inferiores.
- Espacio estructural alcista/bajista y su estado.
- `breakout_pressure` y su desglose de evidencias en M15/M5.

No se deben mezclar registros de diferentes `snapshotId` ni tratar como un mismo muro niveles que pertenecen a temporalidades distintas.

---

## 11. Archivos de referencia revisados

| Archivo | Propósito |
|---|---|
| [context/EURUSD_CAE_C2_C3.ts](./context/EURUSD_CAE_C2_C3.ts) | WINDOW_CONFIG y entrega de ventanas a motores. |
| [models/basic/MarketStructureEngineV2.ts](./models/basic/MarketStructureEngineV2.ts) | Swings, secuencia, BOS/CHOCH, sweeps y metadata estructural. |
| [models/basic/SupportResistanceEngineV2.ts](./models/basic/SupportResistanceEngineV2.ts) | Pivotes S/R, zonas, contactos, rechazos, fuerza, estado y ruptura. |
| [models/advanced/EURUSD_ClusterRouter.ts](./models/advanced/EURUSD_ClusterRouter.ts) | Contratos C4 y llamadas para MAYOR/MENOR/OPERACIÓN. |
| [models/advanced/ENSAMBLE_MAYOR/MacroStructureCluster.ts](./models/advanced/ENSAMBLE_MAYOR/MacroStructureCluster.ts) | Interpretación estructural H1. |
| [models/advanced/ENSAMBLE_MENOR/TacticalStructureCluster.ts](./models/advanced/ENSAMBLE_MENOR/TacticalStructureCluster.ts) | Interpretación estructural M15. |
| [models/advanced/ENSAMBLE_OPERACION/OperationalStructureCluster.ts](./models/advanced/ENSAMBLE_OPERACION/OperationalStructureCluster.ts) | Interpretación estructural M5. |
| [models/combined/StructureOrchestrator.ts](./models/combined/StructureOrchestrator.ts) | Contrato y selección de metadata para C5. |
| [models/combined/EURUSD_OrquestadorRouter.ts](./models/combined/EURUSD_OrquestadorRouter.ts) | Entrega a StructureOrchestrator de los tres resultados de C4. |

---

## 12. Estado de la revisión

- Revisión estática de los archivos de referencia enumerados.
- No se modificó ningún motor, cluster, router ni orquestador.
- No se ejecutaron pruebas ni compilación.
- En el árbol GitHub consultado, no se encontraron copias de los tres clusters Structure ni de los dos motores en `02-REPARACIONES`.
- Esta documentación describe el código disponible para consulta; no afirma por sí sola qué build exacto está ejecutando el EXE local.

**Regla de interpretación:** los motores producen la evidencia, los clusters analizan sus resultados dentro de H1/M15/M5 y StructureOrchestrator recibe y organiza esos tres contextos. No son tres cálculos de un único muro común ni una decisión de operación.
