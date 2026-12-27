# SISTEMA ALINEADO AL ANÁLISIS TÉCNICO DECLARADO
## NEXUS K1 · TREND RADAR M5 (EUR/USD)

> **Acceso directo al documento / directorio:**  
> [Abrir carpeta de Información Técnica](file:///d:/DESCARGAS/METATRDER%205/PRUEVA%20REPARADA%202/ULTIMA%20ACTUALIZACION%20-%20copia/MT5%20CASI%20INTEGRADO/PRUEBA/app/services/trading/library/signal/EURUSD/Scalping/Informacion)

---

### INICIO: MARCO RECTOR LEÍDO DEL DOCUMENTO OFICIAL
*(Extracción literal del Documento Rector de Alcance Funcional y Análisis Técnico — Versión 1.0)*

#### Objetivo definitivo del sistema K1
K1 es el radar especializado de tendencias M5 para EUR/USD. No debe analizar indiscriminadamente todo fenómeno del mercado. Debe responder:
- ¿Existe una tendencia operable?
- ¿Está naciendo o continúa vigente?
- ¿Dónde aparece una incorporación técnicamente coherente?

#### Rutas Estratégicas Declaradas
- **Ruta A — CONTINUACIÓN:** Oportunidades dentro de una tendencia M5 establecida: continuación directa, retroceso/pullback con reanudación y rebote a favor de la tendencia.
- **Ruta B — INICIO:** Nacimiento de una nueva tendencia cuando la anterior pierde continuidad, aparece cambio estructural y surge desplazamiento direccional nuevo confirmado.

No son cinco estrategias. Continuación e inicio son las dos rutas. Pullback y rebote son mecanismos de incorporación; agotamiento y reversión son procesos que pueden preparar o confirmar el nacimiento de una tendencia nueva.

#### Autoridad y límites
- **M5:** Autoridad operacional para la dirección.
- **M15/H1:** Contexto de apoyo; no sustituyen ni invierten automáticamente la dirección M5.
- **K1:** Detecta y clasifica candidato técnico; no calcula SL, TP, RR, tamaño de posición ni ejecuta.
- **K2:** Valida geometría, espacio, obstáculos y viabilidad técnica posterior.
- **Regla de especialización:** Toda variable consumida por K1 debe ayudar a resolver: dirección, estructura, impulso, continuidad, agotamiento, reversión, nivel de reacción o riesgo de fakeout. Si no mejora una de esas decisiones, no debe incorporarse al radar.
- **Frontera contra la dispersión:** K1 no debe convertirse en un motor que interpreta simultáneamente liquidez institucional, microestructura, noticias, volatilidad macro, correlaciones, ciclos, patrones armónicos, cientos de formaciones y todos los indicadores disponibles. Algunos pueden ser contexto de otros componentes, pero no amplían la misión de K1.

---

### MÓDULO 1: AUDITORÍA DE CLÚSTERES OPERACIONALES (M5 — CAPA 4.0)

#### 1. QUÉ DA CADA UNO DE LOS 14 CLÚSTERES OPERACIONALES
*(Lectura directa de las firmas de retorno en disco: `app/services/trading/library/models/advanced/EURUSD/ENSAMBLE_OPERACION/`)*

1. **`ExecutionMomentumCluster.ts`**
   - **Outputs:** `execution_force`, `execution_speed`, `directional_aggression`, `trigger_data` (`micro_direction`, `micro_force_score`, `is_trigger_confirmed`, `micro_impulse_pips`), `impulse_data` (`impulse_leg_pips`, `impulse_bars`, `pivot_highs_count`, `pivot_lows_count`, `velocity_pips_per_bar`).

2. **`MicrostructureCluster.ts`**
   - **Outputs:** `fakeout_probability`, `manipulation_risk`, `absorption_detected`, `liquidity_trap_risk`.

3. **`StructuralGeometryCluster.ts`**
   - **Outputs:** `nearest_support_price`, `nearest_support_pips`, `nearest_resistance_price`, `nearest_resistance_pips`, `available_liquidity_space_pips`, `structural_reach_pips`, `nearest_fvg_pips`, `price_location_zone`, `vwap_distance_pips`, `mss_detected`, `mss_type`, `bos_events`, `choch_events`, `swing_highs`, `swing_lows`.

4. **`EntryPrecisionCluster.ts`**
   - **Outputs:** `entry_quality_score`, `breakout_quality`, `reversal_quality`, `execution_timing_score`.

5. **`MoveStrengthCluster.ts`**
   - **Outputs:** `move_strength_score`, `velocity`, `acceleration`, `momentum_direction`, `strength_level`.

6. **`FractalTrendQualityCluster.ts`**
   - **Outputs:** `fractal_trend_quality_score`, `trend_stability`, `multi_scale_alignment`, `fragile_trend_detected`, `fractal_confidence`.

7. **`MeanReversionPressureCluster.ts`**
   - **Outputs:** `mean_reversion_pressure_score`, `deviation_extreme`, `exhaustion_probability`, `correction_risk`, `reversion_velocity`.

8. **`SmartMoneyCluster.ts`**
   - **Outputs:** `smart_money_score`, `institutional_side`, `hidden_pressure`, `accumulation_active`, `distribution_active`, `exhaustion_active`.

9. **`MarketCyclePhaseCluster.ts`**
   - **Outputs:** `cycle_phase`, `phase_strength`, `cycle_confidence`, `cycle_turning_risk`.

10. **`ProbabilityCluster.ts`**
    - **Outputs:** `probabilistic_direction`, `statistical_confidence`, `operational_confidence`, `entropy_risk`, `failure_probability`.

11. **`ExecutionVolatilityCluster.ts`**
    - **Outputs:** `execution_noise_level`, `execution_volatility_quality`, `explosion_probability`, `explosion_direction`, `execution_confidence_index`.

12. **`MarketQualityCluster.ts`**
    - **Outputs:** `market_quality_score`, `is_tradeable`, `chaos_detected`, `signal_quality`, `tradeability_score`.

13. **`TradeLifeCluster.ts`**
    - **Outputs:** `trade_life_expectancy`, `directional_energy`, `persistence_factor`, `chaos_penalty`, `drawdown_exposure`.

14. **`SystemicRiskCluster.ts`**
    - **Outputs:** `systemic_risk_score`, `volatility_regime`, `tail_risk_active`, `expected_drawdown`, `black_swan_risk`.

---

#### 2. ALINEACIÓN DE LOS CLÚSTERES M5 CON EL MANDATO RECTOR K1

##### A. Núcleo Motor Directo (100% Ajustado a la Búsqueda de Entradas)
- **`ExecutionMomentumCluster`** $\rightarrow$ Resuelve **Impulso y Gatillo** (Páginas 4 y 7: "Gatillo de 3 velas e impulso").
- **`StructuralGeometryCluster`** $\rightarrow$ Resuelve **Estructura, Niveles de Reacción y CHoCH/MSS** (Página 5: "Ruptura de swing relevante, CHoCH/MSS").
- **`EntryPrecisionCluster`** $\rightarrow$ Resuelve **Timing** (`TEMPRANO`, `ÓPTIMO`, `TARDÍO`) y calidad de rompimiento.
- **`MoveStrengthCluster`** + **`FractalTrendQualityCluster`** $\rightarrow$ Resuelven **Continuidad vs Fragilidad** de la tendencia M5.
- **`MeanReversionPressureCluster`** $\rightarrow$ Resuelve **Agotamiento** (Página 6: alerta de pérdida de capacidad de avance).
- **`MicrostructureCluster`** $\rightarrow$ Resuelve **Control de Fakeout / Trampas** (Página 7: "La ruptura puede ser engañosa").

##### B. Filtros de Calidad y Entorno (Pre-condiciones)
- **`MarketQualityCluster`** $\rightarrow$ Paso 1 del Flujo (Página 8): ¿Datos y mercado operables o caóticos?
- **`ExecutionVolatilityCluster`** $\rightarrow$ Expansión vs Ruido.

##### C. Clústeres con Riesgo de Dispersión (Advertencia de Página 8 y 9 del PDF)
- **`SystemicRiskCluster`** y **`ProbabilityCluster`**: El mandato rector prohíbe que probabilidades genéricas no calibradas o teorías de riesgo macro sustituyan a la estructura y al impulso M5. Deben ser solo contexto de apoyo, nunca gatillos.

---

### MÓDULO 2: AUDITORÍA DE CLÚSTERES DE CONTEXTO MAYOR (H1) Y MENOR (M15)

#### 1. QUÉ DA CADA CLÚSTER EN MAYOR Y MENOR
*(Lectura directa de las firmas de retorno en disco: `ENSAMBLE_MAYOR/` y `ENSAMBLE_MENOR/`)*

##### NIVEL MAYOR (H1) — `ENSAMBLE_MAYOR/`
- **`MacroTrendCluster.ts`**
  - **Outputs:** `macro_trend_direction`, `macro_trend_strength`, `macro_exhaustion_risk`, `macro_continuation_probability`, `trend_stability`, `trend_persistence_score`.
- **`MacroStructureCluster.ts`**
  - **Outputs:** `macro_structure_bias`, `macro_support_strength`, `macro_resistance_strength`, `macro_breakout_zones`.
- **`MacroLiquidityCluster.ts`**
  - **Outputs:** `institutional_pressure`, `liquidity_bias`, `absorption_probability`.
- **`MacroVolatilityCluster.ts`**
  - **Outputs:** `macro_volatility_state`, `volatility_expansion_risk`.

##### NIVEL MENOR (M15) — `ENSAMBLE_MENOR/`
- **`TacticalMomentumCluster.ts`**
  - **Outputs:** `tactical_direction`, `tactical_momentum_strength`, `acceleration_probability`.
- **`TacticalStructureCluster.ts`**
  - **Outputs:** `tactical_structure_state`, `tactical_breakout_probability`, `tactical_reversal_risk`.
- **`TacticalLiquidityCluster.ts`**
  - **Outputs:** `tactical_liquidity_pressure`, `sweep_probability`, `institutional_activity_level`.
- **`TacticalVolatilityCluster.ts`**
  - **Outputs:** `tactical_volatility_state`, `expansion_strength`, `compression_breakout_probability`.

---

#### 2. ALINEACIÓN CON EL SISTEMA TÉCNICO DE ENTRADAS (MANDATO NEXUS K1)

El documento rector define a **M15 y H1 estrictamente como contexto de apoyo** (Páginas 2 y 7: *"M5 tiene autoridad operacional para la dirección; M15/H1 contextualizan, no sustituyen ni invierten automáticamente a M5"*).

##### A. Clústeres alineados a la RUTA A — CONTINUACIÓN DE TENDENCIA
*(Objetivo: Continuación directa, pullback con reanudación y rebote a favor)*
- **`MacroTrendCluster` (H1):**
  - `macro_trend_direction` y `macro_continuation_probability`: Determinan si la marea macro acompaña al impulso de M5. Si la dirección M5 coincide con `macro_trend_direction`, se valida la **confluencia de fondo** para buscar continuación directa.
  - `macro_exhaustion_risk`: Si es bajo, certifica que la tendencia macro tiene pista libre para seguir extendiéndose.
- **`TacticalMomentumCluster` (M15):**
  - `tactical_direction` y `tactical_momentum_strength`: Evalúan el retroceso (pullback). Si M5 retrocede mientras M15 mantiene dirección favorable, se califica como **pullback operable**. Cuando M5 retoma la dirección de M15, se valida la **reanudación**.
- **`TacticalLiquidityCluster` (M15):**
  - `sweep_probability`: Identifica si el retroceso en M15 fue una toma de liquidez previa al rebote de continuación a favor de la tendencia.

##### B. Clústeres alineados a la RUTA B — INICIO DE NUEVA TENDENCIA
*(Objetivo: Agotamiento previo, cambio estructural / CHoCH y nuevo desplazamiento)*
- **`TacticalStructureCluster` (M15):**
  - `tactical_structure_state` y `tactical_reversal_risk`: Es el clúster clave de alerta para la transición. Si marca `REVERSAL_RISK` o cambio estructural en M15, autoriza al sistema a dejar de buscar continuaciones en la dirección anterior y comenzar a rastrear el **nacimiento de un nuevo impulso en M5**.
- **`MacroStructureCluster` (H1):**
  - `macro_support_strength` y `macro_resistance_strength`: Identifican si el precio ha alcanzado una zona macro de reacción donde los impulsos previos suelen agotarse, habilitando el contexto para un **cambio de carácter estructural**.
- **`MacroTrendCluster` (H1):**
  - `macro_exhaustion_risk`: Un valor elevado advierte que la tendencia anterior está sobreextendida en H1, sirviendo de condición previa para buscar la formación de un nuevo ciclo en M5.

##### C. Clústeres que actúan solo como Filtro de Entorno (Sin potestad direccional)
- **`MacroVolatilityCluster` (H1)** y **`TacticalVolatilityCluster` (M15):** Proporcionan `volatility_expansion_risk` y `compression_breakout_probability`. No dan dirección ni confirman entradas; únicamente alertan si el mercado está en compresión previa a una explosión de rango o en régimen de volatilidad normal.

---

### MÓDULO 3: AUDITORÍA Y ALINEACIÓN DE LOS 6 ORQUESTADORES (CAPA 5)

*(Lectura directa de interfaces y contratos en disco: `app/services/trading/library/models/combined/EURUSD/scalping/`)*

#### 1. QUÉ METADATA GENERA CADA ORQUESTADOR EN DISCO

1. **`DirectionOrchestrator.ts`** *(Módulo 4: Dirección Macro y Consenso)*
   - **Outputs:** `dominant_direction`, `net_directional_vector`, `consensus_strength_score`, `htf_alignment`, `m5_m15_concurrence`, `m5_h1_concurrence`, `is_counter_trend_scalp`, `direction_acceleration`, `direction_continuity`, `direction_conflict`, `direction_reversal_pressure`, **`trigger_confirmed`**, **`micro_force_score`**, `context_bias`, **`max_pullback_pct`**, **`trend_exhaustion`**, **`projected_length`**.

2. **`ExecutionOrchestrator.ts`** *(Módulo 1: Cinemática e Impulso)*
   - **Outputs:** `impulse_mass_atr`, **`impact_type`** (`PORRA_INSTITUCIONAL` | `MARTILLO_RETAIL` | `INERCIA_NEUTRA`), `can_break_minor_walls`, `kinetic_bias`, `candle_trigger_quality`, `signal_to_noise_ratio`, `speed_acceleration_ratio`, `kinetic_phase`, `orderflow_pressure_score`, **`entry_quality_score`**, **`execution_timing_score`**, **`trigger_confirmed`**, **`micro_force_score`**, `micro_impulse_pips`, `impulse_bars`, `impulse_leg_pips`, `velocity_pips_per_bar`, `inertia_strength_score`.

3. **`StructureOrchestrator.ts`** *(Módulo 1: Agrimensura de Terreno y Muros)*
   - **Outputs:** `bullish_path`, `bearish_path`, **`nearest_resistance_pips`**, **`nearest_support_pips`**, `is_unmapped_ath`, `confluence_density_score`, `min_sl_allowed_pips`, dureza de muros H1 (`macro_resistance_strength` / `macro_support_strength`), barreras FVG activas.

4. **`TrendOrchestrator.ts`** *(Módulo 3: Ciclo, Descuento y Agotamiento)*
   - **Outputs:** `cycle_turning_score`, **`trend_exhaustion_risk`** (`FRESCO` | `MADURO` | `AGOTAMIENTO_EXTREMO`), `is_safe_for_expansion`, **`price_location_zone`** (`PREMIUM_EXTREMO` | `PREMIUM` | `EQUILIBRIO` | `DISCOUNT` | `DISCOUNT_EXTREMO`), `fibonacci_range_pct`, `vwap_deviation_atr`, **`trigger_cycle_compatibility`** (`FRESH_EXPANSION_CANDLE` | `MADURE_TREND_CANDLE` | `CLIMAX_EXHAUSTION_CANDLE`), **`is_climax_reversal_risk`**, **`trend_state`** (`TRENDING` | `CHOPPY_OR_RANGING` | `TERMINAL`).

5. **`LiquidityOrchestrator.ts`** *(Módulo 2: Liquidez y Absorción)*
   - **Outputs:** `liquidity_state`, `liquidity_quality`, `liquidity_density`, **`absorption_state`**, **`liquidity_obstacles`**, `available_liquidity_space`, `liquidity_rejection_risk`, `liquidity_conflict`, `liquidity_directional_alignment`, `higher_tf_liquidity_context`.

6. **`RiskOrchestrator.ts`** *(Módulo 5: Calidad de Entorno)*
   - **Outputs:** `risk_state`, `market_quality`, `market_noise`, `market_toxicity`, `tail_risk`, `black_swan_probability`, `drawdown_probability`, `expected_drawdown`, `signal_quality`, **`environment_state`** (`clean` | `noisy` | `hostile`), `risk_reward_environment`.

---

#### 2. CÓMO SE ALINEA CADA ORQUESTADOR CON LA RUTA A (CONTINUACIÓN DE TENDENCIA M5)

- **`DirectionOrchestrator`:**
  - Valida la dirección dominante en M5 (`dominant_direction`) y su persistencia (`direction_continuity`).
  - Evalúa el retroceso mediante **`max_pullback_pct`**: si el retroceso no rompe el porcentaje límite y la dirección M15 acompaña (`m5_m15_concurrence === true`), certifica que el retroceso es un **pullback saludable** y no un cambio de tendencia.
  - Determina la ambición de recorrido con `projected_length` (`CORTA`, `MEDIA`, `LARGA`).

- **`ExecutionOrchestrator`:**
  - Entrega el **gatillo de 3 velas** con `trigger_confirmed === true`.
  - Certifica el timing de entrada con `execution_timing_score` en nivel `ÓPTIMO`.
  - Verifica que el empuje provenga de volumen real con `impact_type === 'PORRA_INSTITUCIONAL'`.

- **`TrendOrchestrator`:**
  - Garantiza que la tendencia no esté sobreextendida: exige `trend_exhaustion_risk === 'FRESCO'` o `'MADURO'`, y `is_safe_for_expansion === true`.
  - Verifica la zona de precio: exige que la compra se realice en zona de descuento o equilibrio (`price_location_zone !== 'PREMIUM_EXTREMO'`), evitando comprar techos.

- **`StructureOrchestrator`:**
  - Mide la distancia física hacia el próximo obstáculo (`nearest_resistance_pips` para compras, `nearest_support_pips` para ventas).
  - Proporciona a K2 la confirmación de que existe **pista libre** por encima del piso mínimo de pips.

- **`LiquidityOrchestrator`:**
  - Audita que la lista `liquidity_obstacles` no contenga muros de absorción activa en la trayectoria del trade y valida que `liquidity_directional_alignment` acompañe al movimiento.

---

#### 3. CÓMO SE ALINEA CADA ORQUESTADOR CON LA RUTA B (INICIO DE NUEVA TENDENCIA M5)

- **`TrendOrchestrator` (Paso 1: Deterioro y Agotamiento previo):**
  - Detecta la pérdida de continuidad del movimiento anterior mediante:
    - `trend_exhaustion_risk === 'AGOTAMIENTO_EXTREMO'`.
    - `trigger_cycle_compatibility === 'CLIMAX_EXHAUSTION_CANDLE'`.
    - `is_climax_reversal_risk === true` y `cycle_turning_score` elevado.
  - Estos valores alertan que la tendencia previa terminó y preparan a K1 para no seguir comprando/vendiendo en esa dirección.

- **`StructureOrchestrator` (Paso 2: Zona de Decisión y Pivote):**
  - Confirma que el agotamiento ocurrió contra un muro institucional (`macro_resistance_strength` o `macro_support_strength` con alta dureza).
  - Detecta el soporte/resistencia donde se produce el giro estructural y calcula el `min_sl_allowed_pips` protegido tras el extremo.

- **`LiquidityOrchestrator` (Paso 3: Absorción y Barrido de Liquidez):**
  - Identifica el barrido del extremo previo a través de `sweep_probability` (en M15) y marca el estado de absorción (`absorption_state`).
  - Confirma que el intento de continuar la tendencia previa fue absorbido por órdenes contrarias.

- **`ExecutionOrchestrator` (Paso 4: Desplazamiento e Impulso Nuevo):**
  - Certifica que la nueva dirección no es una vela aislada de ruido: exige `impact_type === 'PORRA_INSTITUCIONAL'`, velocidad elevada (`velocity_pips_per_bar`) y nuevo gatillo confirmado (`trigger_confirmed === true`) en el sentido del giro.

- **`DirectionOrchestrator` (Paso 5: Confirmación de Dirección Nueva):**
  - Emite el nuevo `dominant_direction` y evalúa `direction_reversal_pressure`.
  - Cumple estrictamente con el mandato rector: **asigna la nueva dirección sin heredar automáticamente la dirección anterior**.

---

#### 4. FUNCIÓN DEL ORQUESTADOR DE RIESGO (`RiskOrchestrator`)
- **Alineación:** Actúa como **filtro de operabilidad (Paso 1 del Flujo K1)**.
- Verifica `environment_state === 'clean'` y `market_noise` bajo. Si `market_toxicity` o `black_swan_probability` están activos, aborta el ciclo antes de que K1 evalúe las rutas A o B, protegiendo al sistema de eventos de spread tóxico o noticias extremas.

---

### MÓDULO 4: AUDITORÍA DETALLADA DE LAS 21 NEURONAS DE CAPA 6

*(Lectura directa de código y contratos en disco: `app/services/trading/library/signal/EURUSD/Scalping/Neurons/`)*

#### LOTE 1 (Neuronas 1 a 5)
1. **`N-REV-01.ts` (`NeuronaGiroReversion`):**
   - **Misión:** Detector de eventos de giro estructural (`CHOCH`), reversión confirmada, rebote y barrido de liquidez (`Sweep`).
   - **Outputs:** `value`: `ReversalEvent` (`REBOTE` | `GIRO` | `REVERSION` | `SWEEP` | `AGOTAMIENTO` | `NINGUNO`), `interpretation`: `FAVORABLE` | `NEUTRAL` | `ADVERSE` | `NOT_AVAILABLE`.
   - **Alineación:** **100% Núcleo Rector.** Detecta el paso 3 de la Ruta B (cambio estructural) y valida rebotes para la Ruta A.
   - **Evaluación:** Filtra eventos recientes de hasta 25 velas (`bars_ago <= 25`).

2. **`N_CYC_01.ts` (`NeuronaOperabilidad`):**
   - **Misión:** Filtro de entorno operativo. Informa si el terreno es óptimo, normal o caótico evaluando `is_tradeable`.
   - **Outputs:** `value`: `OPTIMO` | `NORMAL` | `DEGRADADO` | `PELIGROSO`.
   - **Alineación:** **100% Pre-condición.** Responde al Paso 1 del Flujo de K1 (¿Mercado operable?). No veta a ciegas; entrega score continuo.

3. **`N_CYC_02.ts` (`NeuronaFatigaMovimiento`):**
   - **Misión:** Medidor del ciclo de agotamiento del impulso vigente en M5.
   - **Outputs:** `value`: `FRESCO` | `MADURO` | `AGOTADO` | `CLIMAX_PELIGROSO`.
   - **Alineación:** **100% Núcleo Rector (Agotamiento).** Viento a favor para Ruta A si es `FRESCO`; alerta de inicio de Ruta B si es `AGOTADO`.

4. **`N_CYC_03.ts` (`NeuronaToxicidadRiesgo`):**
   - **Misión:** Radar de entorno hostil. Mide `market_toxicity_level` y riesgo de cola.
   - **Outputs:** `value`: `SEGURO` | `ALERTA` | `HOSTIL` | `TOXICO`.
   - **Alineación:** **Filtro de Seguridad.** Advierte peligro sin convertirse en gate ciego indiscriminado.

5. **`N_CYC_04.ts` (`NeuronaUbicacionValor`):**
   - **Misión:** Calificador de precio relativo. Evalúa si el precio está barato o caro en subasta (Fibonacci / Zonas OTE) y VWAP.
   - **Outputs:** `value`: `PREMIUM_EXTREMO` | `PREMIUM` | `EQUILIBRIO` | `DISCOUNT` | `DISCOUNT_EXTREMO`.
   - **Alineación:** **100% Núcleo Rector (Calidad de Entrada).** Para compras exige `DISCOUNT`/`EQUILIBRIO`; emite `ADVERSE` si se intenta comprar en `PREMIUM_EXTREMO`.

---

#### LOTE 2 (Neuronas 6 a 10)
6. **`N_DIR_01.ts` (`NeuronaDireccionMovimiento`):**
   - **Misión:** Medir el impulso direccional soberano del **gatillo de 3 velas** en M5 y clasificar el timing.
   - **Outputs:** `value`: `M5Direction` (`BULLISH` | `BEARISH` | `INDEFINIDA`), `metadata`: `trigger_timing` (`TEMPRANO` | `ÓPTIMO` | `TARDÍO`), `movement_strength_score`.
   - **Alineación:** **100% Núcleo Rector.** Gobierna la dirección operativa de M5. Si `trigger_confirmed !== true`, neutraliza la orden.

7. **`N_DIR_02.ts` (`NeuronaConfirmacionMacro`):**
   - **Misión:** Detectar el acople direccional simultáneo entre M15 y H1.
   - **Outputs:** `value`: `UNION_COMPLETA_ALCISTA` | `UNION_COMPLETA_BAJISTA` | `SIN_UNION`, `interpretation`: `FAVORABLE` | `NEUTRAL` | `NOT_AVAILABLE`.
   - **Alineación:** **100% Contexto de Apoyo.** Si no hay acople se calla (`NOT_AVAILABLE`) sin penalizar a M5.

8. **`N_EQH_01.ts` (`NeuronaEqualHighsLows`):**
   - **Misión:** Detectar piscinas de liquidez institucional y clasificar cacería de stops (`SWEEP`) o ruptura limpia (`BREAK`).
   - **Outputs:** `value`: `SWEEP_CONFIRMADO` | `BREAK_CONFIRMADO` | `APROXIMACION` | `NINGUNO`.
   - **Alineación:** **100% Núcleo Rector para Ruta B y Anti-Fakeout.** Exige volumen $\ge 1.2\times$ o desplazamiento en el rechazo para validar el sweep.

9. **`N_GEO_01.ts` (`NeuronaEspacioOperativo`):**
   - **Misión:** Agrimensor matemático. Calcula el espacio real neto en pips descontando spread y ancho de zona hasta el primer muro sólido ($RF \ge 0.50$).
   - **Outputs:** `value`: `viability_for_k1` (`HAY_ESPACIO` | `ESPACIO_LIMITADO` | `SIN_ESPACIO`).
   - **Alineación:** **100% Núcleo Rector (Espacio y Viabilidad).** Si es `SIN_ESPACIO`, K1 emite `REJECT_NO_SPACE` impidiendo compras contra techos inmediatos.

10. **`N_GEO_02.ts` (`NeuronaBarreraInmediata`):**
    - **Misión:** Factor de Calidad de Barrera (BQF). Evalúa mitigación previa, toques y volumen del obstáculo más cercano.
    - **Outputs:** `value`: BQF continuo de 0 a 1.
    - **Alineación:** **Agrimensura para K2.** Discrimina muros de arcilla (fáciles de quebrar) de muros de titanio (defendidos).

---

#### LOTE 3 (Neuronas 11 a 15)
11. **`N_GEO_03.ts` (`NeuronaTPCandidatos`):**
    - **Misión:** Evaluar la viabilidad de los TPs candidatos (TP1 micro-scalp, TP2 standard, TP3 expansión) considerando muros reales y ratio riesgo/beneficio ($RR$).
    - **Outputs:** Score de viabilidad geométrica del TP y selección del TP óptimo para K2.
    - **Alineación:** **100% Agrimensura para K2.** Previene TPs sobre piscinas de liquidez no barridas.

12. **`N_GEO_04.ts` (`NeuronaSLEstructuralMinimo`):**
    - **Misión:** Calcular y validar el Stop Loss estructural mínimo anclado anatómicamente.
    - **Outputs:** `value`: Score de protección del SL, `metadata`: `sl_final_pips`.
    - **Alineación:** **100% Protección Física para K2.** Evita SLs arbitrarios menores al spread o al ruido de M5.

13. **`N_KIN_01.ts` (`NeuronaMasaImpulso`):**
    - **Misión:** Medir la masa y fuerza cinética del impulso mediante `impulse_mass_atr` y clasificar el impacto.
    - **Outputs:** `value`: `PORRA_INSTITUCIONAL` | `MARTILLO_RETAIL` | `INERCIA_NEUTRA`.
    - **Alineación:** **100% Núcleo Rector (Impulso / Inercia).** Valida que el movimiento tenga energía institucional para continuar (Ruta A) o nacer (Ruta B).

14. **`N_KIN_02.ts` (`NeuronaCalidadEntrada / Gate de Ejecución`):**
    - **Misión:** Gate de ejecución inmediata. "¿La mecánica del disparo es limpia o es ruido?". Evalúa calidad de vela gatillo, timing y presión de orderflow.
    - **Outputs:** Score compuesto de calidad mecánica (0 a 1).
    - **Alineación:** **100% Núcleo Rector (Timing y Disparador Oportuno).** Si la vela gatillo desacelera o su carga está viciada, emite `ADVERSE` y cancela el disparo.

15. **`N_LIQ_01.ts` (`NeuronaFlujoInstitucionalMacro`):**
    - **Misión:** Radar de liquidez institucional H1 (Smart Money). Evalúa si las instituciones apoyan la dirección de M5 o preparan una trampa.
    - **Outputs:** Score ponderado de liquidez institucional (0 a 1).
    - **Alineación:** **Contexto Secundario de Apoyo.** Modifica la convicción sin imponer vetos ciegos.

---

#### LOTE 4 (Neuronas 16 a 20)
16. **`N_MEM_01.ts` (`NeuronaMemoriaEventos`):**
    - **Misión:** Medir la densidad y conflicto de la memoria de eventos pasados.
    - **Outputs:** `MEMORIA_LIMPIA` | `MEMORIA_ACTIVA` | `MEMORIA_CONFLICTIVA` | `MEMORIA_AGITADA`.
    - **Alineación:** **Contexto de Operabilidad.** Advierte si el mercado está en indecisión o conflicto de eventos recientes.

17. **`N_REV_SETUP_01.ts` (`NeuronaSecuenciaReversion`):**
    - **Misión:** Detector de la secuencia técnica completa de reversión en 5 pasos (Barrido $\rightarrow$ Rechazo $\rightarrow$ CHoCH $\rightarrow$ Desplazamiento $\rightarrow$ Coherencia con M5).
    - **Outputs:** `HIGH_CONVICTION_REVERSAL` | `FORMING_SETUP` | `NINGUNO`.
    - **Alineación:** **100% Núcleo Rector para Ruta B (Inicio).** Implementación literal de la Página 5 del Documento Rector.

18. **`N_RISK_01.ts` (`NeuronaRiesgoInmediato / Microestructura`):**
    - **Misión:** Radar de microestructura anti-trampas: fakeout, trampa de liquidez, absorción y manipulación.
    - **Outputs:** Score ponderado de riesgo de microestructura (0 a 1).
    - **Alineación:** **100% Núcleo Rector (Anti-Fakeout).** Salva a K1 de comprar techos o vender suelos atrapados.

19. **`N_TOUCH_01.ts` (`NeuronaToquesMuro / Calidad del Obstáculo`):**
    - **Misión:** Evaluar frescura vs desgaste del soporte o resistencia impactado (`SOPORTE_FRESCO_VALIDADO`, `RESISTENCIA_AGOTADA`, etc.).
    - **Outputs:** Estado contextual del obstáculo y conteo de toques.
    - **Alineación:** **100% Núcleo Rector (S/R y Rebotes).** Valida zonas de rebote para Ruta A o muros listos para quebrar por desgaste.

20. **`N_TREND_01.ts` (`NeuronaTendenciaMultitemporal`):**
    - **Misión:** Medir la relación entre M5 (onda/gatillo) y M15 (marea de fondo).
    - **Outputs:** `CONFLUENCIA_TOTAL`, `PULLBACK_CON_ESPACIO`, `PULLBACK_SIN_ESPACIO`, `POSIBLE_CAMBIO_TENDENCIA`, `AGOTAMIENTO_M5`, `RANGO_SIN_DIRECCION`.
    - **Alineación:** **El Corazón Rector de K1.** Clasifica formalmente la Ruta A (`CONFLUENCIA_TOTAL`, `PULLBACK_CON_ESPACIO`) y la Ruta B (`POSIBLE_CAMBIO_TENDENCIA`).

---

#### LOTE 5 (Neurona 21)
21. **`N_VOL_01.ts` (`NeuronaVolumenInstitucional`):**
    - **Misión en disco:** Herramienta de confirmación y calidad (Volumen Institucional). Mide la masa de volumen detrás del movimiento para orientar la ambición de Take Profit en K1.
    - **Regla de oro del código:** El volumen JAMÁS impide que K1 tome una decisión de BUY o SELL. Si `N_DIR_01` y `N_TREND_01` indican compra, la falta de volumen no veta la orden; solo exige ser conservador con el TP.
    - **Outputs emitidos:**
      - `CONFIRMACION_FUERTE` (Ratio $\ge 2.0\times$) $\rightarrow$ Respaldo masivo; habilita TP `LARGO` o `MEDIO`.
      - `CONFIRMACION_MODERADA` (Ratio $1.5\times$ a $1.9\times$) $\rightarrow$ Entrada con TP `CORTO` o `MEDIO`.
      - `DIVERGENCIA` o `CHURN` $\rightarrow$ Advertencia de absorción; K1 opera con TP `CORTO` y alta convicción direccional.
      - `SIN_CONFIRMACION` (Ratio $< 1.5\times$) $\rightarrow$ Movimiento retail; K1 ignora esta neurona y decide por dirección y tendencia.
      - `NOT_AVAILABLE` $\rightarrow$ Faltan datos C1.
    - **Alineación con el Mandato K1:** **100% Ajustada como Modificador de Calidad (Páginas 4, 7 y 9).** Respalda textualmente: *"Divergencia / volumen: advertencia / modificador de calidad; NO entrada ni veto automático"*.

---

### MÓDULO 5: MATRIZ INTEGRAL DE TRAZABILIDAD (C4 $\rightarrow$ C5 $\rightarrow$ C6 NEURONAS $\rightarrow$ K1/K2)

```
==================================================================================================================================================
ETAPA OPERATIVA       CLÚSTERES C4                  ORQUESTADOR C5                   NEURONAS C6 RESPONSABLES          DECISIÓN FINAL K1 / K2
==================================================================================================================================================
1. PRE-CONDICIÓN      MarketQuality (M5)            RiskOrchestrator                 N_CYC_01 (Operabilidad)           ¿Mercado Operable?
   (Operabilidad)     ExecutionVolatility (M5)                                       N_CYC_03 (Toxicidad)              Si es caótico -> HOLD_K1
                                                                                     N_MEM_01 (Memoria de eventos)     (Paso 1 del Flujo K1)
--------------------------------------------------------------------------------------------------------------------------------------------------
2. CONTINUACIÓN       ExecutionMomentum (Gatillo)   DirectionOrchestrator            N_DIR_01 (Gatillo 3 velas M5)     K1: Emite BUY/SELL tendencial
   (Ruta A)           MoveStrength / EntryPrecision ExecutionOrchestrator            N_DIR_02 (Contexto M15/H1)        por Continuación directa,
                      TacticalMomentum (M15)        TrendOrchestrator                N_TREND_01 (Confluencia/Pullback) Pullback operable o Rebote.
                      MacroTrend (H1)               StructureOrchestrator            N_KIN_01 / N_KIN_02 (Masa/Timing) 
                      Microstructure (Anti-Trampa)  LiquidityOrchestrator            N_CYC_04 (Zona Discount/Premium)  K2: Ceñir SL tras gatillo;
                                                                                     N_TOUCH_01 (S/R fresco)           Validar espacio a muro (GEO-01);
                                                                                     N_RISK_01 (Anti-Fakeout)          Asignar TP viable (GEO-03).
                                                                                     N_VOL_01 (Ambición de TP)
--------------------------------------------------------------------------------------------------------------------------------------------------
3. INICIO / CAMBIO    StructuralGeometry (MSS/CHoCH)TrendOrchestrator (Agotamiento)  N_REV_SETUP_01 (Secuencia giro)   K1: Reconocimiento formal
   (Ruta B)           MeanReversion (Agotamiento)   StructureOrchestrator (Muro H1)  N-REV-01 (Evento CHoCH/Sweep)     de nueva tendencia naciente
                      TacticalStructure (M15)       LiquidityOrchestrator (Sweep)    N_EQH_01 (Barrido de liquidez)    sin heredar dirección previa.
                      MacroStructure (Zonas H1)     ExecutionOrchestrator (Impulso)  N_CYC_02 (Fatiga extrema previa)  
                                                    DirectionOrchestrator (Nuevo dir)N_TOUCH_01 (Muro institucional)   K2: SL protegido en pivote;
                                                                                     N_DIR_01 (Nuevo impulso M5)       TP al nuevo swing (GEO-03).
==================================================================================================================================================
```
*(Documento técnico oficial unificado y preservado en el repositorio físico del sistema).*