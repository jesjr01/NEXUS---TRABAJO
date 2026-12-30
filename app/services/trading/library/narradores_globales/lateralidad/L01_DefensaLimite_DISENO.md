# Neurona `L01_DefensaLimite` (`l01_defensa_limite`) — DISEÑO DE LA PRIMERA NEURONA DE LA FAMILIA LATERAL

**Sistema:** NEXUS · EUR/USD · Scalping M5 (enmarcada en canal H1 lateral)  
**Fecha:** 26 de Diciembre de 2026 (v2 — Reglas cerradas tras revisión técnica)  
**Familia:** `LATERAL` (`FAMILIAS_NEURONAS_CAPA6.LATERAL`)  
**ID técnico propuesto:** `L01_defensa_limite`  
**Estado:** **DOCUMENTO DE DISEÑO PROPUESTO. NO IMPLEMENTADO EN CÓDIGO.**  
**Relación con la propuesta marco:** Desarrolla en detalle la **Neurona 1 (Rechazo de límite y retorno al interior)** definida en [PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md](./PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md).

---

## 1. Por qué recibe este nombre y qué fenómeno exacto opera

Se nombra **`L01_DefensaLimite`** (`l01_defensa_limite`) para separarla desde el nombre y prefijo de toda la familia tendencial (`01_trend_continua`, `02_reversion`, `03_pullback`, `04_rebote`, `05_ruptura`):

- **`L01_`**: indica pertenencia a `FAMILIAS_NEURONAS_CAPA6.LATERAL` (no compite ni se confunde con la numeración `01..05` tendencial).
- **`DefensaLimite`**: define su única especialidad operativa: detectar cuando el precio **prueba los límites del canal H1 lateral (piso o techo) o su zona límite**, **defiende el rango con rechazo y recuperación verificada** y dispara una entrada **hacia el interior del canal (a favor de la lateralidad vigente)**.

### Diferencia estricta frente a las neuronas existentes

| Neurona existente | Qué hace hoy | Por qué `L01_DefensaLimite` es distinta y necesaria |
|---|---|---|
| `04_rebote` | Rebote **de continuación tendencial** (`M15_TREND` debe estar a favor; veta con `M15_TREND_AGAINST`). | En la auditoría de 944 ticks laterales reales tuvo **`ENTRY_FOUND: 0`** (`NOT_APPLICABLE: 913`), porque al llegar al piso H1 casi siempre `M15` viene bajando y al llegar al techo casi siempre `M15` viene subiendo. `L01` **no exige `M15_TREND` a favor**: opera la defensa del rango contra el impulso que chocó contra la frontera. |
| `02_reversion` | Reversión estructural M5 (`CHOCH`/clúster de reversión). | En lateral tuvo `MAE12 = 9.78p` vs `MFE12 = 4.15p` (`0% >= 10p`). No está especializada en el marco geométrico H1 ni distingue rechazo en borde H1 vs giro en el centro del rango. |
| `05_ruptura` | Ruptura de muro en tendencia. | En lateral tuvo `MFE12 = -0.07p` vs `MAE12 = 12.60p` (`0%` acierto). Es el fenómeno opuesto a defender el límite. |

---

## 2. Cómo se apoya con el Sistema Lateral (`NarradorGlobalLateral` / `DetectorCanalLateralH1`) — Qué usa y qué NO

### 2.1. Qué SÍ toma del Sistema Lateral (Apoyo espacial obligatorio)
Para que `L01_DefensaLimite` **siempre sepa exactamente dónde está** sin recalcular el canal H1 por su cuenta, consume el contexto espacial del Sistema Lateral (`MapaEspacialLateral` en `NarradorGlobalLateralOutput`, con respaldo explícito en `structure.macro.macro_range_zones[0]` si llega sin mapa precalculado):

1. **Estado del régimen macro lateral (`estado_regimen`):**
   - Opera solo cuando el canal lateral H1 está vigente: `LATERALIDAD_PROTEGIDA` o `TRANSICION_EN_DISPUTA` (mientras no exista ruptura confirmada de la frontera macro en `REGIMEN_TENDENCIAL`).
   - **Nunca** interpreta `H1_TREND = BAJISTA/ALCISTA` por sí solo como fin del rango si el precio sigue contenido en los bordes del canal congelado (`LAT-H1-20261224-01` demostró cambios H1 dentro del rango sin romper bordes).
2. **Geometría congelada del canal H1:**
   - `piso_precio`, `piso_zona [low, high]`, `techo_precio`, `techo_zona [low, high]`, `midpoint`, `ancho_pips`.
   - `pct_canal` (`0%` piso a `100%` techo), `dist_piso_zona_pips`, `dist_techo_zona_pips`, `dist_midpoint_pips`.
   - Lista completa de obstáculos hacia el interior (muros M5, M15, muros interiores H1 y `midpoint`) para calcular matemáticamente el espacio libre hacia el primer obstáculo efectivo.

### 2.2. Qué NO debe usar del Sistema Lateral (Frontera de responsabilidad)
1. **NO entra por alertas de presión (`ALERTA_ATAQUE_MURO_H1`):** `EvaluadorPresionH1` detecta cercanía y presión *hacia* la frontera, no rechazo. Usarla para aprobar entradas provocaría comprar soportes mientras se rompen hacia abajo.
2. **NO usa `rebotes_techo` / `rebotes_piso`:** esos contadores de `MaquinaEstadosLateralidad` solo miden toques/entradas a zona, no rebotes confirmados.
3. **NO se bloquea por `sub_estado === 'ATACANDO_FRONTERA_FINAL'` si la disputa ocurrió en un muro interno central:** la auditoría de `LAT-H1-20261224-01` mostró que romper un muro interno cercano al `midpoint` dejó el episodio en `ATACANDO_FRONTERA_FINAL` estando a 39p del techo real.
4. **Si el Sistema Lateral detecta toque de borde sin entrada de `L01`:** no fuerza a `L01` a aprobar; queda registrado en Caja Negra como *"prueba de límite observada sin confirmación de L01"* para calibración posterior.

---

## 3. Evidencia Empírica de Clústeres y Gatillos en Límites (Auditoría 944 Ticks Laterales)

> [!NOTE]
> **Alcance estadístico:** Las cifras siguientes provienen de **944 ticks laterales reales** (`2026-12-14` a `2026-12-24`) medidos con desplazamiento de cierres posteriores a 6 velas (30 min) y 12 velas (60 min). **MFE, MAE y porcentajes ≥5p/≥10p son métricas descriptivas exploratorias** para seleccionar condiciones candidatas; **no demuestran por sí solas rentabilidad neta** (aún no descuentan spread, deslizamiento ni reglas exactas de SL/TP ejecutadas en broker).

| Regla / Combinación evaluada cerca del límite (`<=18p` o `<=20% / >=80%`) | Muestra (`n`) | MFE / MAE 6v (30m) | MFE / MAE 12v (60m) | Alcance ≥5p / ≥10p (12v) | Lectura de diseño para `L01` |
|---|---:|---:|---:|---:|---|
| **Cerca límite + `EventMemory REJECTION_SUPPORT/RES` + hacia interior** | 21 | **`3.73p / 0.89p`** | **`7.58p / 3.18p`** | `52.4% / 33.3%` | Candidata prioritaria de rechazo (`EventMemory`). |
| **Cerca límite + `Trigger confirmado` + `fakeout <= 0.35` + hacia interior** | 100 | **`3.85p / 2.43p`** | **`6.35p / 4.62p`** | `50.0% / 28.0%` | Candidato principal de gatillo con filtro anti-trampa. |
| **Cerca límite + `M15 en contra` (`04_Rebote` veto) + `Micro CLEAR` hacia interior** | 54 | **`3.64p / 2.59p`** | **`5.79p / 4.32p`** | `51.9% / 22.2%` | Respalda no vetar `L01` por `M15_TREND` en contra. |
| **Cerca límite + `Micro CLEAR` + `Trigger confirmado` hacia interior** | 42 | **`3.61p / 2.74p`** | `5.70p / 4.55p` | `47.6% / 23.8%` | Doble confirmación temprana saliendo de la pared límite. |
| **⚠️ Cerca límite + exigir `M5_DIR` ya volteado + `Micro CLEAR`** | 18 | **`1.28p / 5.00p`** | `2.78p / 7.44p` | `22.2% / 11.1%` | **Trampa tardía:** `M5_DIR` usa ventana de 40 velas; exigir que gire en el límite llega tarde. |
| **⚠️ Cerca límite + `M15 en contra` + exigir `M5_DIR` + `Trigger`** | 34 | `2.68p / 3.42p` | `4.76p / 6.61p` | `38.2% / 14.7%` | Confirma que exigir `M5_DIR` alineado en rebotes de límite deteriora la entrada. |

**Regla arquitectónica derivada:**  
En los límites del canal H1, `L01_DefensaLimite` combina **Ubicación en Límite + Evidencia de Defensa (`EventMemory` o recuperación confirmada de la zona) + `Trigger confirmado` (`fakeout <= 0.35`) + `MicroDirection`** apuntando hacia el interior, **sin exigir que `M5_DIR` (40 velas) ni `M15_TREND` hayan girado**.

---

## 4. Reglas Exactas y Compuertas en Orden (Fase A — Detección y Aprobación)

### 4.1. Ventanas temporales únicas (definición cerrada)
Se eliminan nombres duplicados y quedan exactamente **tres ventanas**, cada una con una única función:
1. **`zoneTouchMemoryBars = 3` (velas M5 cerradas):** tiempo máximo desde que el precio tocó/probó la zona límite (`piso_zona` o `techo_zona`) durante el cual ese toque sigue siendo origen válido para construir Evidencia B (recuperación de zona), siempre que no haya cruzado el `midpoint`.
2. **`maxLimitWatchCandles = 6` (velas M5 cerradas):** duración máxima del ciclo de vigilancia (`L01TouchWatchState`) abierto al detectar una prueba en el límite. Si llega a la vela 7 sin aprobar, cierra el ciclo en `NO_RESOLUTION_IN_WINDOW`.
3. **`maxEventMemoryBarsAgo = 3` (velas M5 cerradas):** edad máxima aceptada de un evento `REJECTION_SUPPORT` / `REJECTION_RESISTANCE` en `event_memory`.

### 4.2. Criterio unificado de proximidad y selección inequívoca de piso vs techo
**Criterio único de proximidad al límite:**
- `limitBandPct = 20` (`pct_canal <= 20` para piso; `pct_canal >= 80` para techo).
- `maxLimitDistancePips = 18.0`.
- Un precio `P` cumple proximidad de **piso** si `P` está en/bajo `piso_zona` (`P >= piso_zona[0] - breakBufferAtr*ATR && P <= piso_zona[1]`) **O** (`pct_canal <= 20` **y** `dist_piso_zona_pips <= 18.0`).
- Un precio `P` cumple proximidad de **techo** si `P` está en/sobre `techo_zona` (`P >= techo_zona[0] && P <= techo_zona[1] + breakBufferAtr*ATR`) **O** (`pct_canal >= 80` **y** `dist_techo_zona_pips <= 18.0`).

**Regla inequívoca cuando el canal es estrecho o ambos extremos parecen cercanos:**
1. Si `canal.piso_zona[1] >= canal.techo_zona[0]` (las zonas límite se tocan o solapan): no existe corredor operable → `NOT_APPLICABLE / CHANNEL_TOO_COMPRESSED`.
2. `L01` **nunca** puede evaluar ni aprobar piso y techo a la vez:
   - Si `pct_canal < 50`: **solo** se evalúa lado candidato `FLOOR (BUY)`.
   - Si `pct_canal > 50`: **solo** se evalúa lado candidato `CEILING (SELL)`.
   - Si `pct_canal === 50` (aun con recuerdo reciente en `zoneTouchMemoryBars`): **solo** si un lado tiene `dist_borde_pips` estrictamente menor que el otro; si son iguales, `NOT_APPLICABLE / AMBIGUOUS_CHANNEL_CENTER`.

### 4.3. Contrato de estado, identidad del toque y anti-duplicación entre ciclos
Para no depender de una memoria implícita ni duplicar señales sobre el mismo test de borde, `L01` mantiene un estado explícito de ciclo (`L01ModuleState` en memoria RAM del módulo, con `resetL01DefensaLimiteMemory()` exportada):

```ts
interface L01TouchWatchState {
  touchCycleId: string;        // Determinista: `${episodioId ?? 'NO_EP'}|${limitSide}|${firstTouchSnapshotId}`
  episodioId: string | null;
  limitSide: 'FLOOR' | 'CEILING';
  firstTouchSnapshotId: string;
  lastSnapshotId: string;
  candlesWatched: number;      // Incrementa +1 solo cuando llega un snapshotId nuevo
  extremeTestClose: number;    // Mínimo cierre observado (FLOOR) o máximo cierre observado (CEILING)
  touchedZoneAtLeastOnce: boolean;
  reclaimedZoneBorder: boolean;
  linkedEventMemoryId: string | null;
}

interface L01ClosedCycle {
  touchCycleId: string;
  limitSide: 'FLOOR' | 'CEILING';
  episodioId: string | null;
  linkedEventMemoryId: string | null;
  awaitingRearmSeparation: boolean; // Solo permite nuevo touchCycleId tras separarse del borde >= rearmSeparationPips (4.0p) o cambiar lado/episodio
}
```

**Reglas exactas del ciclo de vigilancia:**
1. **Mismo `snapshotId`:** si `lastSnapshotId === currentSnapshotId`, devuelve el último veredicto idempotente **sin** incrementar `candlesWatched`.
2. **Cuándo nace un `touchCycleId`:** cuando el lado candidato cumple proximidad al límite y NO existe un `closedCycle` con `awaitingRearmSeparation === true` para ese mismo `episodioId + limitSide` (ni `linkedEventMemoryId` ya cerrado).
3. **Rearme tras cerrar un ciclo (`awaitingRearmSeparation`):** una vez cerrado un ciclo (`ENTRY_FOUND`, `CHASE_TOO_LATE`, `NO_RESOLUTION_IN_WINDOW`, `LIMIT_REJECTED_BREAKOUT`), solo se limpia `awaitingRearmSeparation` cuando el precio se aleja hacia el interior al menos `rearmSeparationPips` (`4.0p` desde `piso_zona[1]` en piso o `techo_zona[0]` en techo), cambia al límite opuesto o cambia el `episodioId`.
4. **Limpieza total:** `CHANNEL_BROKEN_OUTSIDE` limpia vigilancia activa y reinicia el bloque de espera para evitar estados huérfanos (sin usar `risk_state` ni `HOSTILE_ENVIRONMENT`, igual que `01..05` y `L02`).

### 4.4. Compuertas en orden exacto (Fase A)

Cada compuerta emite un `check` explícito y falla de forma cerrada si falta un dato requerido:

1. **`DATA_INTEGRITY` (Validación estricta — sin valores faltantes permisivos):**
   - Exige presentes y válidos (no `null` / `undefined` / `NaN`):
     - `snapshotId` (vela M5 cerrada, `candle_closed === true`).
     - `current_price > 0`, `current_atr > 0`.
     - Geometría H1 (`piso_precio`, `piso_zona`, `techo_precio`, `techo_zona`, `midpoint`).
     - `trigger_state.impulse`: `typeof exhaustion_detected === 'boolean'`, `trigger_data` con `typeof is_trigger_confirmed === 'boolean'` y `micro_direction` válida.
     - `trigger_state.entryPrecision`: `typeof execution_timing_score === 'number'`.
     - `trigger_state.microstructure`: `typeof fakeout_probability === 'number'`, `typeof liquidity_trap_risk === 'number'`, `typeof manipulation_risk === 'number'`.
     - `direction_state.micro`: `micro_direction` y `micro_directional_state` (`'CLEAR' | 'FORMING' | 'NEUTRAL'`).
   - Si falta cualquiera → `NOT_APPLICABLE / MISSING_CRITICAL_METADATA`.

2. **`LATERAL_REGIME_ACTIVE`:**
   - Canal válido (`ancho_pips >= 12.0`, `piso_zona[1] < techo_zona[0]`) y `estado_regimen !== 'REGIMEN_TENDENCIAL'`.
   - Si el cierre actual `P` está fuera del borde externo más allá de margen (`P < piso_zona[0] - breakBufferAtr * ATR` o `P > techo_zona[1] + breakBufferAtr * ATR`) → `NOT_APPLICABLE / CHANNEL_BROKEN_OUTSIDE` y cierra vigilancia.

4. **`LIMIT_ZONE_PROXIMITY_AND_SIDE`:**
   - Aplica la regla unificada (Sección 4.2) para seleccionar únicamente `FLOOR (BUY)` o `CEILING (SELL)`, o mantener vigilancia si ya existe `watch` activo dentro de `zoneTouchMemoryBars = 3` / `maxLimitWatchCandles = 6`.
   - Si no está en zona límite ni hay `watch` activo → `NOT_APPLICABLE / NOT_AT_CHANNEL_LIMIT`.

5. **`NO_CHASE_INTO_MIDPOINT`:**
   - Para `FLOOR (BUY)`: si `P >= midpoint` o `(P - piso_zona[1]) / max(pipSize, midpoint - piso_zona[1]) > maxChaseMidpointFraction (0.45)` → `NOT_APPLICABLE / CHASE_TOO_LATE` (cierra ciclo).
   - Para `CEILING (SELL)`: si `P <= midpoint` o `(techo_zona[0] - P) / max(pipSize, techo_zona[0] - midpoint) > maxChaseMidpointFraction (0.45)` → `NOT_APPLICABLE / CHASE_TOO_LATE` (cierra ciclo).

6. **`LIMIT_REJECTION_EVIDENCE` (Endurecida — Evidencia A o Defensa Geométrica B + Descarte de Ruptura):**
   - **Descarte obligatorio de presión de ruptura activa contra el límite (campos verificados de Capa 5):**
     - En `FLOOR (BUY)`: falla si `structure.macro?.macro_breakout_pressure?.bearish_bos === true` o si `structure.operational?.breakout_pressure?.bearish_bos === true && P <= piso_zona[1]`.
     - En `CEILING (SELL)`: falla si `structure.macro?.macro_breakout_pressure?.bullish_bos === true` o si `structure.operational?.breakout_pressure?.bullish_bos === true && P >= techo_zona[0]`.
   - Cumplido el descarte, aprueba la defensa si existe **al menos una** de estas evidencias:
     - **Evidencia A (`EVENT_MEMORY_REJECTION`):** evento activo/válido en `event_memory` con `bars_ago <= 3`, tipo `REJECTION_SUPPORT` (en `FLOOR`) o `REJECTION_RESISTANCE` (en `CEILING`), cuyo `price_level` o `zone_boundaries` solapa o está a `<= limitMatchTolerancePips (5.0p)` de la zona límite del episodio actual (`piso_zona` o `techo_zona`). *Nota:* si corresponde a otro nivel lejos de la frontera H1, **no cuenta** como Evidencia A de `L01`.
     - **Evidencia B (`ZONE_RECLAIM_INWARD` — Defensa geométrica confirmada, sin permitir simple pausa):** exige **las 3 condiciones simultáneas**:
       1) Hubo prueba real reciente del borde en las últimas `zoneTouchMemoryBars = 3` velas (`touchedZoneAtLeastOnce === true`: cierre previo dentro o en el borde de `piso_zona` / `techo_zona`).
       2) **Recuperación real de la frontera interna:** el cierre M5 actual `P` recuperó estrictamente el borde interno de la zona (`P > piso_zona[1]` en `FLOOR`; `P < techo_zona[0]` en `CEILING`) **— un cierre por encima del anterior que siga por debajo de `piso_zona[1]` es solo pausa, NO defensa confirmada**.
       3) Progresión de cierre hacia el interior: `P > close_prev` (en `FLOOR`) o `P < close_prev` (en `CEILING`).
   - Si todavía está dentro de la zona o sin recuperar el borde interno (y sin Evidencia A válida) → `SEEKING_ENTRY (waiting_for: ZONE_RECLAIM_INWARD | LIMIT_REJECTION)`.

7. **`INWARD_SPACE_AND_REFERENCES_CHECK` (Cálculo matemático exacto para K2):**
   - **Precio de origen:** todas las distancias se miden desde **`reference_price = current_price`** (cierre de la vela M5 que evalúa la entrada).
   - **Conjunto de obstáculos por delante en sentido `D` (excluyendo la propia zona defendida):**
     - En `FLOOR (BUY)`, todo nivel cuyo borde cercano `edge = zone_low ?? price` cumpla `edge > reference_price - insideWallTolerance` y no sea `piso_zona`:
       1) `structure.operational.operational_obstacles_above` / `operational_nearest_structural_resistance` (`INTERNAL_M5`).
       2) `structure.tactical.tactical_obstacles_above` / `tactical_nearest_structural_resistance` (`INTERNAL_M15`).
       3) `MapaEspacialLateral.muro_interno_superior` / `structure.macro.macro_obstacles_above` (`INTERNAL_H1`).
       4) `canal.midpoint` (`MIDPOINT`, si `midpoint > reference_price`) y `canal.techo_zona[0]` (`OPPOSITE_LIMIT`).
     - Primer obstáculo efectivo: **`argmin(max(0, (edge - reference_price) / pipSize))`**.
     - En `CEILING (SELL)`, simétrico usando `edge = zone_high ?? price` de obstáculos por debajo (`edge < reference_price + insideWallTolerance`), `midpoint` y `canal.piso_zona[1]`.
   - `free_inward_space_pips` = distancia en pips hasta ese primer obstáculo efectivo; `target_reference_price` = ese `edge`.
   - Si `free_inward_space_pips < minInwardSpacePips (5.0p)` → `NOT_APPLICABLE / NO_SPACE_FOR_SCALP`.
   - **`invalidation_price` exacto:**
     - `FLOOR (BUY)`: `Math.min(canal.piso_zona[0], watch.extremeTestClose)` (borde externo de la zona límite defendida).
     - `CEILING (SELL)`: `Math.max(canal.techo_zona[1], watch.extremeTestClose)`.

8. **`INWARD_TRIGGER_AND_MICRO` (Autoridad explícita de campos):**
   - **Autoridad del gatillo de ejecución (`Trigger`):** `trigger_data.is_trigger_confirmed === true`, `trigger_data.micro_direction === 'ALCISTA'` (para `BUY`) / `'BAJISTA'` (para `SELL`), `impulse.exhaustion_detected === false`, `entryPrecision.execution_timing_score >= 0.45`.
   - **Autoridad de consistencia micro (`direction_state.micro`):** `micro_direction === 'BULL'` (para `BUY`) / `'BEAR'` (para `SELL`) y `micro_directional_state === 'CLEAR'` (se admite `'FORMING'` **únicamente** si también está presente Evidencia A de `EventMemory`).
   - **Microestructura limpia:** `fakeout_probability <= 0.35`, `liquidity_trap_risk < 0.60`, `manipulation_risk < 0.60`.
   - **No vetan:** `direction_state.operational` (`M5_DIR`) y `tactical_m15.trend_direction` quedan solo en `context`.
   - Si falta alguna confirmación → `SEEKING_ENTRY` con `waiting_for` específico; si `candlesWatched >= maxLimitWatchCandles` → `NO_RESOLUTION_IN_WINDOW`.

9. **`ANTI_DUPLICATION_CLOSE`:**
   - Emite `ENTRY_FOUND` y registra el `touchCycleId` en `closedCycles` con `awaitingRearmSeparation = true`.

---

## 5. Fase B — Evaluación Posterior Propia (Inicio Exacto y Fórmulas)

**Regla estricta de causalidad e inicio:**  
Si `ENTRY_FOUND` se emite al cierre de la vela M5 **`t`** (`reference_price = close_t`), **la medición de Fase B comienza exclusivamente en la primera vela M5 cerrada posterior `t + 1`**. Nunca se incluyen máximos, mínimos ni oscilaciones de la propia vela `t` ocurridos antes de su cierre.

Para un horizonte cerrado de velas posteriores $P_{t+1}, P_{t+2}, \dots, P_{t+k}$ (y opcionalmente $H_j, L_j$ de velas $j \ge t+1$ cuando estén disponibles en evaluación histórica, manteniéndolo explícito):
- Si `direction === 'BUY'`:
  - $\text{MFE}_k = \max\left(0,\ \max_{j=1..k} \frac{P_{t+j} - \text{reference\_price}}{\text{pipSize}}\right)$
  - $\text{MAE}_k = \max\left(0,\ \max_{j=1..k} \frac{\text{reference\_price} - P_{t+j}}{\text{pipSize}}\right)$
- Si `direction === 'SELL'`:
  - $\text{MFE}_k = \max\left(0,\ \max_{j=1..k} \frac{\text{reference\_price} - P_{t+j}}{\text{pipSize}}\right)$
  - $\text{MAE}_k = \max\left(0,\ \max_{j=1..k} \frac{P_{t+j} - \text{reference\_price}}{\text{pipSize}}\right)$

**Ejes registrados sin alterar Fase A:**
1. **Continuidad:** progreso neto en `t+3`, `t+6` y `t+12`, y si `M5_DIR` llegó a alinearse posteriormente hacia el interior.
2. **Expansión:** $\text{MFE}_{6}$, $\text{MFE}_{12}$, $\text{MAE}_{6}$, $\text{MAE}_{12}$, si alcanzó `target_reference_price` (primer obstáculo interior) o `midpoint`.
3. **Ruptura (separando local vs macro):**
   - `RECHAZO_INVALIDADO`: un cierre posterior $P_{t+j}$ (`j >= 1`) rompe el `invalidation_price` (`P < invalidation_price` en `BUY`; `P > invalidation_price` en `SELL`).
   - `SALIDA_MACRO_CANAL`: el sistema lateral pasa a `REGIMEN_TENDENCIAL` por ruptura confirmada del canal H1 completo.

---

## 6. Salida Propuesta (Contrato Completo y Sin Ambigüedades)

```ts
neuron_id: 'L01_defensa_limite'
familia: 'LATERAL'
status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE'
verdict:
  | 'DEFENSA_PISO_CONFIRMADA'
  | 'DEFENSA_TECHO_CONFIRMADA'
  | 'EN_VIGILANCIA_LIMITE'
  | 'LIMITE_ROTO'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO_LIMITE'

entry (solo cuando status === 'ENTRY_FOUND'): {
  direction: 'BUY' | 'SELL',
  motivo: 'H1_LIMIT_DEFENSE_INWARD',
  why: string,
  reference_price: number,
  touch_cycle_id: string,
  channel_context: {
    episodio_id: string | null,
    limit_side: 'FLOOR' | 'CEILING',
    limit_zone: [number, number],
    midpoint: number,
    pct_canal: number,
    dist_limit_pips: number,
    dist_midpoint_pips: number,
    next_internal_wall_ref: string | null,
    next_internal_wall_dist_pips: number | null,
  },
  rejection_evidence: {
    source:
      | 'EVENT_MEMORY_REJECTION'
      | 'ZONE_RECLAIM_INWARD'
      | 'EVENT_MEMORY_AND_ZONE_RECLAIM',
    event_memory_id: string | null,
    event_memory_bars_ago: number | null,
    candles_watched: number,
  },
  context: {
    h1_trend: string,
    h1_direction: string | null,
    m15_trend_relation: 'FAVOR' | 'CONTRA' | 'LATERAL',
    m5_dir_relation: 'FAVOR' | 'CONTRA' | 'NEUTRAL',
    m5_dir_er: number | null,
    micro_state: 'CLEAR' | 'FORMING' | 'NEUTRAL',
    trigger_fakeout_prob: number,
  },
  k2_references: {
    invalidation_price: number,
    target_reference_price: number,
    free_space_pips: number,          // Alias estándar esperado por K1_MasaEncefalica
    free_inward_space_pips: number,   // Igual a free_space_pips hacia el interior
    limiting_wall_context: 'H1' | 'M15' | 'M5' | null, // Contrato WallContext estándar K1/K2
    limiting_wall_role: 'INTERNAL_M5' | 'INTERNAL_M15' | 'INTERNAL_H1' | 'MIDPOINT' | 'OPPOSITE_LIMIT',
  },
  wall_breakout_metadata: L01WallBreakoutMetadata, // Ver Sección 9.4 (ayuda a K2 y futuro sistema de ruptura)
}

waiting_for:
  | 'LIMIT_REJECTION'
  | 'ZONE_RECLAIM_INWARD'
  | 'TRIGGER_CONFIRMATION'
  | 'MICRO_DIRECTION_INWARD'
  | 'MICROSTRUCTURE_CLEAN'

seeking_direction: 'BUY' | 'SELL' | null
not_applicable_reason:
  | 'LATERAL_REGIME_NOT_ACTIVE'
  | 'CHANNEL_TOO_COMPRESSED'
  | 'AMBIGUOUS_CHANNEL_CENTER'
  | 'CHANNEL_BROKEN_OUTSIDE'
  | 'NOT_AT_CHANNEL_LIMIT'
  | 'CHASE_TOO_LATE'
  | 'NO_SPACE_FOR_SCALP'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'LIMIT_REJECTED_BREAKOUT'
  | 'EVENT_ALREADY_HANDLED'
  | 'MISSING_CRITICAL_METADATA'
```

---

## 7. Parámetros Iniciales Unificados (A Calibrar con Validación Histórica)

| Parámetro | Valor inicial único | Función exacta |
|---|---:|---|
| `minChannelWidthPips` | `12.0` p | Ancho mínimo del canal H1 lateral. |
| `limitBandPct` | `20` % | Banda extrema (`<= 20%` piso, `>= 80%` techo). |
| `maxLimitDistancePips` | `18.0` p | Distancia máxima desde `piso_zona`/`techo_zona` (combinada con `limitBandPct`). |
| `zoneTouchMemoryBars` | `3` velas M5 | Memoria de toque reciente al borde para construir recuperación de zona. |
| `maxLimitWatchCandles` | `6` velas M5 | Ventana máxima de vigilancia de un ciclo hasta aprobar o expirar. |
| `maxEventMemoryBarsAgo` | `3` velas M5 | Edad máxima de `REJECTION_SUPPORT` / `REJECTION_RESISTANCE`. |
| `limitMatchTolerancePips` | `5.0` p | Tolerancia espacial para exigir que `EventMemory` pertenezca a la frontera H1 del episodio. |
| `rearmSeparationPips` | `4.0` p | Separación mínima hacia el interior para rearmar un nuevo toque en el mismo límite. |
| `maxChaseMidpointFraction` | `0.45` | Fracción máxima recorrida entre el borde y el `midpoint` antes de descartar por llegada tardía. |
| `minInwardSpacePips` | `5.0` p | Espacio libre mínimo hasta el primer obstáculo efectivo delante de `reference_price`. |
| `minTimingScore` | `0.45` | Mínimo de `entryPrecision.execution_timing_score`. |
| `maxFakeoutProbability` | `0.35` | Máximo de `microstructure.fakeout_probability`. |
| `maxMicrostructureRisk` | `0.60` | Máximo de `liquidity_trap_risk` y `manipulation_risk`. |
| `breakBufferAtr` | `0.25` ATR | Margen fuera del borde externo para declarar ruptura del canal. |

---

## 8. Plan de Pruebas Unitarias Indispensables (`L01_DefensaLimite.test.ts` — 18 Escenarios Independientes)

Antes de conectar `L01_DefensaLimite.ts` en Capa 6, las pruebas unitarias deberán validar de forma aislada cada uno de estos casos:

1. Sin lateralidad H1 activa o `estado_regimen = REGIMEN_TENDENCIAL` → `LATERAL_REGIME_NOT_ACTIVE`.
2. Canal degenerado donde `piso_zona[1] >= techo_zona[0]` → `CHANNEL_TOO_COMPRESSED`.
3. Precio en el centro del rango (`pct_canal = 50%`, sin sesgo de proximidad claro) → `NOT_AT_CHANNEL_LIMIT` / `AMBIGUOUS_CHANNEL_CENTER`.
4. Canal estrecho (`ancho_pips = 24p`): `pct_canal = 18%` evalúa exclusivamente `FLOOR (BUY)` y `pct_canal = 82%` exclusivamente `CEILING (SELL)` (nunca ambos a la vez).
5. Precio en `piso_zona` sin rechazo ni recuperación → `SEEKING_ENTRY (LIMIT_REJECTION)`.
6. Pausa bajista insuficiente: cierre sube ligeramente respecto al anterior pero sigue debajo de `piso_zona[1]` (sin `EventMemory`) → `SEEKING_ENTRY (ZONE_RECLAIM_INWARD)`, NO aprueba defensa.
7. `EventMemory REJECTION_SUPPORT` presente pero en otro nivel lejos (`> 5p` de `piso_zona`) → ignorado para Evidencia A.
8. **Caso estrella BUY:** `EventMemory REJECTION_SUPPORT` (`bars_ago <= 3`, en `piso_zona`) + `Trigger confirmado` (`ALCISTA`, `fakeout <= 0.35`) + `Micro CLEAR (BULL)` con **`M15_TREND = BAJISTA` y `M5_DIR = BEAR`** → **`ENTRY_FOUND (BUY)`**, `rejection_evidence.source = 'EVENT_MEMORY_REJECTION'`.
9. **Caso estrella SELL:** `REJECTION_RESISTANCE` en `techo_zona` + `Trigger` (`BAJISTA`) + `Micro CLEAR (BEAR)` → **`ENTRY_FOUND (SELL)`**.
10. Defensa geométrica pura (`ZONE_RECLAIM_INWARD`) sin `EventMemory`: toque reciente en `piso_zona`, cierre actual recuperado estrictamente sobre `piso_zona[1]` y mayor al cierre previo + `Trigger` + `Micro CLEAR` → **`ENTRY_FOUND (BUY)`**.
11. `breakout_pressure.bearish_bos === true` en `FLOOR` → bloquea defensa y devuelve `SEEKING_ENTRY` o `LIMIT_REJECTED_BREAKOUT`.
12. `fakeout_probability > 0.35` o `Trigger` no confirmado → `SEEKING_ENTRY`.
13. Primer muro interior M5 más cercano que el `midpoint` a `< 5.0p` delante de `reference_price` → `NO_SPACE_FOR_SCALP`.
14. Primer muro interior M15/H1 válido a `11p` mientras `midpoint` está a `28p`: verifica que `target_reference_price` y `free_inward_space_pips` seleccionan exactamente el muro a `11p` (no el `midpoint`).
15. Precio ya cruzó `> 45%` del camino hacia el `midpoint` → `CHASE_TOO_LATE`.
16. Anti-duplicación e idempotencia: mismo `snapshotId` no suma ventana; mismo toque tras `ENTRY_FOUND` no vuelve a disparar mientras no se aleje `>= 4.0p` y pruebe de nuevo; en la vela 7 sin entrada expira con `NO_RESOLUTION_IN_WINDOW`.
17. La neurona opera sin `risk_state` ni veto `HOSTILE_ENVIRONMENT`, y la ruptura sostenida fuera de `piso_zona`/`techo_zona` limpia la vigilancia activa.
18. **Causalidad de Fase B:** con una vela `t` de `ENTRY_FOUND` cuyo mínimo previo al cierre fue `-8p`, verificar que `MFE` / `MAE` de Fase B se calculan únicamente desde `t + 1` en adelante (`MAE = 0` si las velas `t + 1..` no bajan).

---
**Conclusión:** Quedan cerrados los seis puntos técnicos pendientes (unificación de umbrales y ventanas, endurecimiento de Evidencia B y `breakout_pressure`, desempate piso/techo, cálculo matemático de obstáculos e invalidación para K2, contrato de ciclo/anti-duplicación, y causalidad de Fase B + validación estricta de campos).

---

## 9. ESPECIFICACIÓN FIJADA (v3 CERRADA) — FÓRMULAS EXACTAS, CONTRATO DE SALIDA Y METADATA PARA RUPTURA DE MUROS

> [!IMPORTANT]
> **Estado de esta sección:** **FIJADA / FIRMADA** como especificación exacta previa a escribir `L01_DefensaLimite.ts`. Define de forma cerrada: (1) todas las fórmulas matemáticas de Fase A y Fase B, (2) el contrato TypeScript completo compatible con `K1_MasaEncefalica.ts` y `SistemaNerviosoCapa6.ts`, y (3) la metadata explícita sobre **ruptura o no-capacidad de ruptura de muro** (`wall_breakout_metadata`) para alimentar al futuro sistema de ruptura por neurona y a `K2`.

### 9.1. Fórmulas Matemáticas Fijadas (Fase A — Solo Cierres `P`)

Sea `P = current_price` (cierre de vela M5 cerrada), `ATR = current_atr > 0`, `pip = pipSize > 0` (`0.0001` por defecto):

1. **Geometría del canal H1 (`canal`):**
   - `ancho_pips = (techo_precio - piso_precio) / pip`
   - `pct_canal = ((P - piso_precio) / max(pip, techo_precio - piso_precio)) * 100`
   - `dist_piso_zona_pips = P <= piso_zona[1] ? 0 : (P - piso_zona[1]) / pip`
   - `dist_techo_zona_pips = P >= techo_zona[0] ? 0 : (techo_zona[0] - P) / pip`
   - `dist_midpoint_pips = abs(P - midpoint) / pip`
   - Canal degenerado si `ancho_pips < minChannelWidthPips (12.0)` o `piso_zona[1] >= techo_zona[0]` → `CHANNEL_TOO_COMPRESSED`.

2. **Ruptura externa del canal (invalidación de rango macro en `L01`):**
   - `fueraPiso = P < piso_zona[0] - breakBufferAtr * ATR`
   - `fueraTecho = P > techo_zona[1] + breakBufferAtr * ATR`
   - Si `fueraPiso || fueraTecho` → `CHANNEL_BROKEN_OUTSIDE` y limpia vigilancia.

3. **Proximidad al límite y selección inequívoca de lado (`FLOOR -> BUY`, `CEILING -> SELL`):**
   - `inFloorProx = (P >= piso_zona[0] - breakBufferAtr * ATR && P <= piso_zona[1]) || (pct_canal <= limitBandPct && dist_piso_zona_pips <= maxLimitDistancePips)`
   - `inCeilingProx = (P >= techo_zona[0] && P <= techo_zona[1] + breakBufferAtr * ATR) || (pct_canal >= (100 - limitBandPct) && dist_techo_zona_pips <= maxLimitDistancePips)`
   - Desempate exclusivo:
     - Si ya existe `watch` activo (`candlesWatched <= maxLimitWatchCandles`): conserva `watch.limitSide`.
     - Sino: si `pct_canal < 50` evalúa solo `FLOOR` (`inFloorProx`); si `pct_canal > 50` evalúa solo `CEILING` (`inCeilingProx`); si `pct_canal === 50`, elige el borde con distancia estrictamente menor (`dist_piso_zona_pips < dist_techo_zona_pips` → `FLOOR`, inversa → `CEILING`, empate → `AMBIGUOUS_CHANNEL_CENTER`).

4. **Anti-persecución hacia el centro (`NO_CHASE_INTO_MIDPOINT`):**
   - `FLOOR (BUY)`:
     - `denom = max(pip, midpoint - piso_zona[1])`
     - `chaseFrac = P <= piso_zona[1] ? 0 : (P - piso_zona[1]) / denom`
     - Falla (`CHASE_TOO_LATE`) si `P >= midpoint || chaseFrac > maxChaseMidpointFraction (0.45)`.
   - `CEILING (SELL)`:
     - `denom = max(pip, techo_zona[0] - midpoint)`
     - `chaseFrac = P >= techo_zona[0] ? 0 : (techo_zona[0] - P) / denom`
     - Falla (`CHASE_TOO_LATE`) si `P <= midpoint || chaseFrac > maxChaseMidpointFraction (0.45)`.

5. **Descarte de presión de ruptura contra el borde + Evidencia de defensa (A / B):**
   - **Descarte de ruptura activa en contra:**
     - `FLOOR`: `breakoutAgainst = (macro_bp?.bearish_bos === true) || (op_bp?.bearish_bos === true && P <= piso_zona[1])`
     - `CEILING`: `breakoutAgainst = (macro_bp?.bullish_bos === true) || (op_bp?.bullish_bos === true && P >= techo_zona[0])`
   - **Evidencia A (`EVENT_MEMORY_REJECTION`):**
     - Existe evento en `event_memory.events` con `bars_ago <= maxEventMemoryBarsAgo (3)`, `status !== 'INVALIDATED' && status !== 'EXPIRED'`, `event_type === (FLOOR ? 'REJECTION_SUPPORT' : 'REJECTION_RESISTANCE')`, y distancia espacial del evento a `defendedZone`:
       - `evLow = zone_boundaries?.lower ?? price_level`, `evHigh = zone_boundaries?.upper ?? price_level`
       - `solapan = max(evLow, defendedZone[0]) <= min(evHigh, defendedZone[1])`
       - `gapPips = solapan ? 0 : min(abs(evHigh - defendedZone[0]), abs(evLow - defendedZone[1])) / pip`
       - Válida si `gapPips <= limitMatchTolerancePips (5.0)`.
   - **Evidencia B (`ZONE_RECLAIM_INWARD` — sin falsas pausas):**
     - Cumplir **las 3**:
       1. `watch.touchedZoneAtLeastOnce === true` con edad de toque `<= zoneTouchMemoryBars (3)`.
       2. Recuperación estricta del borde interno: `P > piso_zona[1]` (`FLOOR`) o `P < techo_zona[0]` (`CEILING`).
       3. Cierre en dirección interior: `prevClose !== null && (FLOOR ? P > prevClose : P < prevClose)`.

6. **Primer obstáculo interior delante de `reference_price = P` y referencias K2:**
   - Candidatos por delante en sentido de entrada (excluyendo `defendedZone`):
     - `FLOOR (BUY)`: obstáculos M5, M15, H1 + `midpoint` + `techo_zona[0]` cuyo borde cercano `edge = zone_low ?? price` cumpla `edge > P - insideWallTolPrice` (`0.5p`) y cuya zona no sea `defendedZone`. Distancia: `d_pips = max(0, (edge - P) / pip)`.
     - `CEILING (SELL)`: obstáculos M5, M15, H1 + `midpoint` + `piso_zona[1]` cuyo borde cercano `edge = zone_high ?? price` cumpla `edge < P + insideWallTolPrice` (`0.5p`) y cuya zona no sea `defendedZone`. Distancia: `d_pips = max(0, (P - edge) / pip)`.
   - **Selección única:** `wallAhead = argmin(d_pips)` (desempate por mayor marco `H1 > M15 > M5` y mayor `strength`).
   - `free_space_pips = wallAhead.d_pips`; falla (`NO_SPACE_FOR_SCALP`) si `free_space_pips < minInwardSpacePips (5.0)`.
   - `invalidation_price`: `FLOOR -> min(piso_zona[0], watch.extremeTestClose)`; `CEILING -> max(techo_zona[1], watch.extremeTestClose)`.

7. **Rearme tras cerrar ciclo:**
   - `FLOOR`: `rearmOk = (P - piso_zona[1]) / pip >= rearmSeparationPips (4.0)` (o cambio de lado/episodio).
   - `CEILING`: `rearmOk = (techo_zona[0] - P) / pip >= rearmSeparationPips (4.0)` (o cambio de lado/episodio).

---

### 9.2. Fórmulas de Evaluación de Capacidad de Ruptura (`wall_breakout_metadata`)

Esta sección fija **exactamente** qué metadata entrega `L01_DefensaLimite` al **futuro sistema de ruptura por neurona** y a **K2**, respondiendo en cada entrada `BUY` / `SELL` si el impulso actual **posee o NO capacidad de romper el muro que tiene delante (`wall_ahead`)**:

1. **Naturaleza de `L01` respecto a rupturas:**
   - `requires_wall_break_for_entry = false` (su entrada se origina por defensa del límite en espacio interior libre `>= 5.0p`, no apostando por romper el borde H1).
   - `defended_wall`: documenta el borde H1 que se defendió (`FLOOR`/`CEILING`, `level_ref`, `zone_low`, `zone_high`, `invalidation_price`, `breakout_pressure_against: false`).

2. **Evaluación sobre el muro delante (`wall_ahead`):**
   - Si `wallAhead.role === 'MIDPOINT'` (no existe muro estructural M5/M15/H1 antes del centro del canal):
     - `evaluates_wall_ahead = false`
     - `capability_verdict = 'NO_APLICA_ESPACIO_ABIERTO'`
     - `has_breakout_capability = false`
     - `k2_tp_guidance = 'ALLOW_TEST_UP_TO_MIDPOINT'`
   - Si `wallAhead` es un muro estructural real (`INTERNAL_M5`, `INTERNAL_M15`, `INTERNAL_H1` u `OPPOSITE_LIMIT`):
     - `evaluates_wall_ahead = true`
     - `wall_distance_atr = free_space_pips / atr_pips`
     - **Evaluación determinista de bloqueos (`capability_blockers: L01BreakoutBlocker[]`):**
       - `STRONG_HTF_WALL_AHEAD`: `wallAhead.timeframe === 'H1' || (wallAhead.strength !== null && wallAhead.strength >= 0.65)`
       - `WALL_HAS_REJECTION_HISTORY`: `wallAhead.observed_rejection === true || (wallAhead.rejections ?? 0) >= 2`
       - `M5_DIR_NOT_ALIGNED_FOR_BREAKOUT`: `m5_dir_relation !== 'FAVOR' || (m5_dir_er !== null && m5_dir_er < 0.25)` *(Nota: no veta a `L01` en Fase A, pero advierte al sistema de ruptura que Dirección M5 aún no respalda romper muros)*
       - `LOW_ENTRY_FORCE`: `entry_force_score < 0.45`
       - `LOW_EFFICIENCY_RATIO`: `trigger_efficiency_ratio < 0.30`
       - `LOW_CONTINUATION_CAPACITY`: `continuation_capacity < 0.55`
       - `IMPULSE_EXHAUSTION_DETECTED`: `impulse.exhaustion_detected === true`
       - `HIGH_FAKEOUT_OR_TRAP_RISK`: `fakeout_probability > 0.25 || liquidity_trap_risk >= 0.45`
       - `LATERAL_OPPOSITE_BORDER_CAP`: `wallAhead.role === 'OPPOSITE_LIMIT'`
     - **Regla de veredicto fijada:**
       - Si `capability_blockers.length === 0` (muro M5/M15 débil/moderado `< 0.65`, `M5_DIR` ya alineado con `ER >= 0.25`, fuerza `>= 0.45`, eficiencia `>= 0.30`, continuación `>= 0.55`, sin agotamiento ni rechazos previos):
         - `capability_verdict = 'CAPACIDAD_FAVORABLE'`
         - `has_breakout_capability = true`
         - `k2_tp_guidance = 'BREAKOUT_EXTENSION_PLAUSIBLE'`
       - Si solo existen bloqueos moderados sin `STRONG_HTF_WALL_AHEAD` ni `WALL_HAS_REJECTION_HISTORY` ni `LATERAL_OPPOSITE_BORDER_CAP` ni `IMPULSE_EXHAUSTION_DETECTED`, y además `entry_force_score >= 0.35 && continuation_capacity >= 0.45`:
         - `capability_verdict = 'CAPACIDAD_CONDICIONAL'`
         - `has_breakout_capability = false`
         - `k2_tp_guidance = 'CAP_TP_BEFORE_WALL_AHEAD'`
       - En cualquier otro caso:
         - `capability_verdict = 'NO_POSEE_CAPACIDAD'`
         - `has_breakout_capability = false`
         - `k2_tp_guidance = 'CAP_TP_BEFORE_WALL_AHEAD'`

---

### 9.3. Contrato TypeScript Fijado (`L01_DefensaLimite`)

```ts
export type L01Verdict =
  | 'DEFENSA_PISO_CONFIRMADA'
  | 'DEFENSA_TECHO_CONFIRMADA'
  | 'EN_VIGILANCIA_LIMITE'
  | 'LIMITE_ROTO'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO_LIMITE';

export type L01WaitingFor =
  | 'LIMIT_REJECTION'
  | 'ZONE_RECLAIM_INWARD'
  | 'TRIGGER_CONFIRMATION'
  | 'MICRO_DIRECTION_INWARD'
  | 'MICROSTRUCTURE_CLEAN';

export type L01NotApplicableReason =
  | 'LATERAL_REGIME_NOT_ACTIVE'
  | 'CHANNEL_TOO_COMPRESSED'
  | 'AMBIGUOUS_CHANNEL_CENTER'
  | 'CHANNEL_BROKEN_OUTSIDE'
  | 'NOT_AT_CHANNEL_LIMIT'
  | 'CHASE_TOO_LATE'
  | 'NO_SPACE_FOR_SCALP'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'LIMIT_REJECTED_BREAKOUT'
  | 'EVENT_ALREADY_HANDLED'
  | 'MISSING_CRITICAL_METADATA';

export type L01WallContext = 'H1' | 'M15' | 'M5';

export type L01LimitingWallRole =
  | 'INTERNAL_M5'
  | 'INTERNAL_M15'
  | 'INTERNAL_H1'
  | 'MIDPOINT'
  | 'OPPOSITE_LIMIT';

export type L01BreakoutBlocker =
  | 'STRONG_HTF_WALL_AHEAD'
  | 'WALL_HAS_REJECTION_HISTORY'
  | 'M5_DIR_NOT_ALIGNED_FOR_BREAKOUT'
  | 'LOW_ENTRY_FORCE'
  | 'LOW_EFFICIENCY_RATIO'
  | 'LOW_CONTINUATION_CAPACITY'
  | 'IMPULSE_EXHAUSTION_DETECTED'
  | 'HIGH_FAKEOUT_OR_TRAP_RISK'
  | 'LATERAL_OPPOSITE_BORDER_CAP';

export interface L01WallBreakoutMetadata {
  /** L01 entra por rechazo en espacio libre interior, no apostando por ruptura de frontera. */
  requires_wall_break_for_entry: false;
  defended_wall: {
    side: 'FLOOR' | 'CEILING';
    wall_type: 'SUPPORT' | 'RESISTANCE';
    timeframe: 'H1';
    level_ref: string | null;
    zone_low: number;
    zone_high: number;
    invalidation_price: number;
    breakout_pressure_against: boolean;
  };
  wall_ahead: {
    exists: boolean;
    role: L01LimitingWallRole;
    timeframe: L01WallContext;
    wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
    level_ref: string | null;
    price: number;
    zone_low: number;
    zone_high: number;
    strength: number | null;
    touches: number | null;
    rejections: number | null;
    observed_rejection: boolean | null;
    status: string | null;
    distance_pips: number;
    distance_atr: number;
  };
  breakout_capability_assessment: {
    evaluates_wall_ahead: boolean;
    has_breakout_capability: boolean;
    capability_verdict:
      | 'NO_POSEE_CAPACIDAD'
      | 'CAPACIDAD_CONDICIONAL'
      | 'CAPACIDAD_FAVORABLE'
      | 'NO_APLICA_ESPACIO_ABIERTO';
    capability_blockers: L01BreakoutBlocker[];
    k2_tp_guidance:
      | 'CAP_TP_BEFORE_WALL_AHEAD'
      | 'ALLOW_TEST_UP_TO_MIDPOINT'
      | 'BREAKOUT_EXTENSION_PLAUSIBLE';
    evidence_snapshot: {
      entry_force_score: number | null;
      trigger_efficiency_ratio: number | null;
      continuation_capacity: number | null;
      remaining_potential_pips: number | null;
      projected_run_pips: number | null;
      micro_force_score: number | null;
      micro_directional_score: number | null;
      micro_efficiency_ratio: number | null;
      m5_dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
      m5_dir_er: number | null;
      m5_dir_adx: number | null;
      h1_dir: 'BULL' | 'BEAR' | 'NEUTRAL' | 'N/A';
      fakeout_probability: number;
      liquidity_trap_risk: number;
      atr_pips: number;
    };
  };
}

export interface L01Check {
  id: string;
  passed: boolean | null;
  value: unknown;
  threshold: unknown;
  source: string;
}

export interface L01PostEntryPhaseBReport {
  touch_cycle_id: string;
  direction: 'BUY' | 'SELL';
  reference_price: number;
  entry_snapshot_id: string;
  bars_observed_after_entry: number; // Empieza estrictamente en t + 1
  mfe_6_pips: number | null;
  mae_6_pips: number | null;
  mfe_12_pips: number | null;
  mae_12_pips: number | null;
  reached_target_wall_ahead: boolean;
  reached_midpoint: boolean;
  m5_dir_aligned_later: boolean;
  local_rebound_invalidated: boolean; // RECHAZO_INVALIDADO
  macro_channel_broken: boolean;      // SALIDA_MACRO_CANAL
  resolution: 'EN_CURSO' | 'OBJETIVO_ALCANZADO' | 'RECHAZO_INVALIDADO' | 'SALIDA_MACRO_CANAL';
}

export interface NeuronaL01DefensaLimiteOutput {
  neuron_id: 'L01_defensa_limite';
  familia: 'LATERAL';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: L01Verdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'H1_LIMIT_DEFENSE_INWARD';
    why: string;
    reference_price: number;
    touch_cycle_id: string;
    channel_context: {
      episodio_id: string | null;
      estado_regimen: 'LATERALIDAD_PROTEGIDA' | 'TRANSICION_EN_DISPUTA' | 'REGIMEN_TENDENCIAL' | 'SIN_EPISODIO';
      limit_side: 'FLOOR' | 'CEILING';
      limit_zone: [number, number];
      midpoint: number;
      pct_canal: number;
      dist_limit_pips: number;
      dist_midpoint_pips: number;
      next_internal_wall_ref: string | null;
      next_internal_wall_dist_pips: number | null;
    };
    rejection_evidence: {
      source:
        | 'EVENT_MEMORY_REJECTION'
        | 'ZONE_RECLAIM_INWARD'
        | 'EVENT_MEMORY_AND_ZONE_RECLAIM';
      event_memory_id: string | null;
      event_memory_bars_ago: number | null;
      candles_watched: number;
    };
    context: {
      h1_trend: string;
      h1_direction: string | null;
      m15_trend_relation: 'FAVOR' | 'CONTRA' | 'LATERAL';
      m5_dir_relation: 'FAVOR' | 'CONTRA' | 'NEUTRAL';
      m5_dir_er: number | null;
      micro_state: 'CLEAR' | 'FORMING' | 'NEUTRAL';
      trigger_fakeout_prob: number;
    };
    k2_references: {
      invalidation_price: number;
      target_reference_price: number;
      free_space_pips: number;
      free_inward_space_pips: number;
      limiting_wall_context: L01WallContext | null;
      limiting_wall_role: L01LimitingWallRole;
    };
    wall_breakout_metadata: L01WallBreakoutMetadata;
  };
  waiting_for: L01WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: L01NotApplicableReason | null;
  checks: L01Check[];
  warnings: string[];
}
```

---

## 10. ANEXO v4 — EVALUACIÓN INTERNA DE EXPANSIÓN Y RUPTURA DEL PRIMER MURO (RUTAS A Y B)

> [!IMPORTANT]
> **Estado de esta sección:** **ESPECIFICACIÓN DOCUMENTAL CERRADA (PENDIENTE DE IMPLEMENTAR EN `L01_DefensaLimite.ts`).**  
> Incorpora la verificación real sobre `ImpulseForceCluster.ts` (`remaining_potential_pips` vs `projected_run_pips` e `impulse_side`), los criterios de [README NEURONAS CON RUPTURA.md](file:///d:/DESCARGAS/README%20NEURONAS%20CON%20RUPTURA.md) y la revisión técnica de la IA externa. **No modifica todavía el código `.ts`.**

### 10.1. Principio rector: no bloquear entradas por no romper el muro

La nueva sección interna **nunca reescribe** la aprobación original (`ENTRY_FOUND`) de `L01_DefensaLimite` ni recrea el sobrebloqueo de `N-GEO-05`:

- **Resultado original (Etapa A):** `ENTRY_FOUND`, `direction`, `reference_price`, `touch_cycle_id`, `rejection_evidence`.
- **Evaluación de expansión y ruptura (Etapa B):** responde **dos preguntas independientes** sobre el primer muro agrupado delante del precio (`wall_geometry`):
  1. **Ruta A (pre-muro):** ¿existe recorrido neto útil *antes* de tocar el muro? (No exige ruptura.)
  2. **Ruta B (post-muro):** si además quiere extenderse más allá del muro, ¿la proyección cinemática alineada alcanza para superar el **borde lejano + margen** y conservar **> 5 pips netos** después?
- **No capacidad de ruptura ≠ veto automático:** cuando Ruta A es viable y Ruta B es insuficiente o no evaluable, orienta a `K1`/`K2` para limitar el TP antes del muro (`CAP_TP_BEFORE_WALL_AHEAD`), sin invalidar la defensa de límite aprobada.

---

### 10.2. Validez direccional del impulso (`impulse_side`) y magnitud no probabilística

Verificado directamente en `ImpulseForceCluster.ts` (L414–L424):

$$P_{\text{remaining}} = \begin{cases} 0 & \text{si } \text{impulse\_side} = \text{NEUTRAL} \\ \max\Big(0,\ \text{barPace} \cdot (1 + 2C) \cdot (1 - E) \cdot G\Big) & \text{en otro caso} \end{cases}$$

$$P_{\text{projected}} = P_{\text{leg}} + P_{\text{remaining}}$$

donde `barPace = velocityPipsPerBar * 0.65 + (microImpulsePips / 3) * 0.35` y `G = clamp(garchForecast / garchVolatility, 0.75, 1.35)`.

**Reglas obligatorias de uso:**
1. **Usar siempre `remaining_potential_pips`**, **nunca `projected_run_pips`**: `projected_run_pips` suma `impulse_leg_pips` (pierna ya recorrida) y sobreestimaría el recorrido futuro.
2. **Comprobar siempre `impulse_side` frente a `L01.direction`:**

| Relación `impulse_side` vs `L01.direction` | `impulse_direction_validity` | Tratamiento en Ruta B |
|---|---|---|
| Alineado (`BULL` con `BUY`, `BEAR` con `SELL`) | `'ALINEADO'` | `remaining_potential_pips` es utilizable como estimación cinemática hacia el muro. |
| Opuesto (`BEAR` con `BUY`, `BULL` con `SELL`) | `'NO_EVALUABLE_IMPULSO_EN_TRANSICION'` | La pierna (`MomentumInertia`, 60v) todavía pertenece al movimiento previo hacia el límite. **NO** convertir en `NO_POSEE_CAPACIDAD`. |
| `'NEUTRAL'` | `'NO_DIRECTIONAL_IMPULSE'` | No existe proyección direccional válida. **NO** convertir en `NO_POSEE_CAPACIDAD`. |
| Dato ausente | `'NO_EVALUABLE_DATO_AUSENTE'` | Fail-closed explícito; no asumir `0`. |

3. **Magnitud ≠ probabilidad:** `remaining_potential_pips` es una **estimación cinemática puntual de recorrido**, **NO** una probabilidad calibrada de alcanzar ese precio. El contrato debe exponerlo explícitamente (`is_calibrated_probability: false`).
4. **Transición temprana:** cuando `impulse_side` aún está en contra/neutral pero `Trigger` y `MicroDirection` apuntan hacia el interior, la evaluación se etiqueta como transición temprana condicionada (no se fabrica una proyección positiva ni se declara imposible la ruptura).

---

### 10.3. Fórmulas exactas de Ruta A (pre-muro) y Ruta B (post-muro > 5 pips)

Sea `P = reference_price` (cierre M5 de entrada), `near_edge` y `far_edge` los bordes del muro agrupado delante de `P`, `pip = pipSize`, y `B_ruptura = breakBufferAtr * atr_pips` (margen ajustado a volatilidad para considerar superada la zona):

- **Distancias geométricas:**
  - `BUY`: $D_{\text{cercano}} = \max(0,\ (\text{near\_edge} - P) / \text{pip})$ y $D_{\text{lejano}} = \max(0,\ (\text{far\_edge} - P) / \text{pip})$.
  - `SELL`: $D_{\text{cercano}} = \max(0,\ (P - \text{near\_edge}) / \text{pip})$ y $D_{\text{lejano}} = \max(0,\ (P - \text{far\_edge}) / \text{pip})$.
  - $D_{\text{ruptura}} = D_{\text{lejano}} + B_{\text{ruptura}}$
  - `zone_width_pips` $= \max(0,\ D_{\text{lejano}} - D_{\text{cercano}})$

- **Regla estricta de costos de ejecución ($C_{\text{ejecución}}$):**
  - El costo total (`spread_pips + commission_round_trip_pips + slippage_round_trip_pips`) se descuenta **una sola vez**.
  - Si comisión o deslizamiento convertidos a pips **no llegan** de una fuente real, el cálculo neto queda **`NO_EVALUABLE_SIN_COSTOS`** (se conserva el valor bruto aparte, **nunca** se asume costo `0`).

- **Ruta A — Recorrido aprovechable antes del muro (no exige ruptura):**
  - Bruto: $R_{A,\text{bruto}} = D_{\text{cercano}}$
  - Neto: $R_{A,\text{neto}} = D_{\text{cercano}} - C_{\text{ejecución}}$ (o `null` si faltan costos).
  - Permite validar si la operación de defensa alcanza el mínimo operable antes de llegar a la zona del obstáculo.

- **Ruta B — Ruptura del muro completo y expansión posterior (`> 5p`):**
  - Solo se calcula si `impulse_direction_validity === 'ALINEADO'`.
  - Bruto: $R_{B,\text{bruto}} = P_{\text{remaining}} - D_{\text{ruptura}}$
  - Neto: $R_{B,\text{neto}} = P_{\text{remaining}} - D_{\text{ruptura}} - C_{\text{ejecución}}$ (o `null` si faltan costos).
  - **Criterio de expansión posterior `> 5p`:** $R_{B,\text{neto}} > 5.0\text{ pips}$.
  - **Clasificación (nunca solo un número):**
    - `'NO_EVALUABLE'` — `impulse_side` no alineado/ausente, o faltan datos/costos reales.
    - `'CAPACIDAD_INSUFICIENTE'` — alineado, pero $P_{\text{remaining}} \le D_{\text{ruptura}}$ (no alcanza para atravesar la zona completa).
    - `'CAPACIDAD_CONDICIONADA'` — alineado, supera la zona ($P_{\text{remaining}} > D_{\text{ruptura}}$), pero $R_{B,\text{neto}} \le 5.0$ o persisten señales de transición (ej. `M5_DIR` aún no gira).
    - `'CAPACIDAD_FAVORABLE'` — alineado, $R_{B,\text{neto}} > 5.0$, sin agotamiento (`exhaustion_detected === false`) y con soporte consistente de `Trigger` + `MicroDirection` + `M5_DIR` (sin bloqueo rígido por el simple hecho de ser `H1` o tener rechazos previos).

---

### 10.4. Muro agrupado como barrera completa (confluencia MTF sin fusionar muros separados)

1. **Regla de agrupación (solo solapamiento real):** dos niveles `A` y `B` de la misma orientación (`RESISTANCE` en `BUY`, `SUPPORT` en `SELL`) se agrupan en una única barrera compuesta **únicamente si sus zonas se solapan** (`max(A.low, B.low) <= min(A.high, B.high)`) o su separación es `<= wallMergeTolerancePips` (valor explícito a calibrar, p. ej. `0.5p`). Si existe separación real mayor, se mantienen como **obstáculos consecutivos separados**.
2. **Propiedades obligatorias de `wall_geometry`:**
   - `near_edge`: primera frontera encontrada (`BUY`: `min(zone_low)`; `SELL`: `max(zone_high)`).
   - `far_edge`: última frontera a superar (`BUY`: `max(zone_high)`; `SELL`: `min(zone_low)`).
   - `zone_width_pips`: anchura total del obstáculo agrupado.
   - `confluent_timeframes`: lista deduplicada de marcos (`M5`, `M15`, `H1`) presentes en la barrera.
   - `source_refs`: referencias originales conservadas (`level_ref` / `obstacle_ref`).
   - `max_strength`, `total_rejections`, `observed_rejection`: **evidencia contextual**, nunca veto automático por ser `H1` o por historial de rechazos.

---

### 10.5. Jerarquía de evidencias de expansión (sin mezclar escalas)

| Fuente | Papel exacto en Etapa B |
|---|---|
| `impulse_side` | Habilita o suspende el uso de `remaining_potential_pips` (alineado vs transición vs neutral). |
| `remaining_potential_pips` | Estimación cinemática del recorrido restante desde `P` (no probabilidad). |
| `entry_force_score`, `execution_speed`, `efficiency_ratio`, `continuation_capacity`, `exhaustion_risk` | Calidad, ritmo, limpieza y deterioro del impulso actual (`ImpulseForceCluster`). |
| `GARCH` (`garch_phase`, `garch_volatility_z`) | Amplitud y contexto de volatilidad; **no** confirma dirección. |
| `Trigger` (`trigger_data`, `fakeout_probability`) | Empuje y confirmación inmediata de salida desde el límite. |
| `MicroDirection` | Sentido, estado (`CLEAR`/`FORMING`), fuerza, `micro_efficiency_ratio`, persistencia y consistencia entre cierres. |
| `Dirección M5` (`ER`, `ADX`, `direction`) | Persistencia más amplia; si diverge en transición temprana **no veta** a `L01`, condiciona Ruta B. |
| `Tendencias M5 / M15 / H1` | Contexto estructural separado; no sustituyen `Dirección`. |
| `OrderFlow` (MT5 `tick_volume`) | **Solo auxiliar** con etiqueta de calidad: en FX spot OTC (internalización >80% y `tick_volume` ≠ `real_volume`) no confirma ruptura por sí solo. |

---

### 10.6. Verificación posterior real sobre velas M5 cerradas (`t + 1..`, identidad conservada)

El seguimiento se mantiene fuera de los motores/clústeres puros (por `touch_cycle_id` + `wall_id` + `snapshotId`) usando exclusivamente velas M5 cerradas posteriores **`t + 1..`**:

| Estado (`breakout_monitoring_state`) | Condición verificable en velas M5 cerradas `t + j` (`j >= 1`) |
|---|---|
| `APROXIMACION` | El cierre `P` aún no alcanzó `near_edge`. |
| `PRUEBA_DE_ZONA` | `P` alcanza `near_edge` sin penetrar el interior de la zona. |
| `INTENTO_DE_RUPTURA` | `P` entra dentro de `[near_edge, far_edge]` sin cerrar más allá de `far_edge + B_ruptura`. |
| `INTENTO_RECHAZADO` | Tras `PRUEBA_DE_ZONA` o `INTENTO_DE_RUPTURA` (**sin** haber cerrado más allá de `far_edge + B_ruptura`), el precio retrocede fuera de la zona hacia el lado anterior. |
| `ZONA_SUPERADA` | Un cierre M5 termina estrictamente más allá de `far_edge + B_ruptura` (`BUY`: `P > far_edge + B`, `SELL`: `P < far_edge - B`). |
| `RUPTURA_ACEPTADA` | Cierres consecutivos posteriores (p. ej. `>= 2` cierres, retest opcional pero no obligatorio) permanecen fuera más allá de `far_edge`. |
| `RUPTURA_FALLIDA` | **Después** de `ZONA_SUPERADA`, un cierre posterior regresa a la zona o al lado anterior (`BUY`: `P <= far_edge`, `SELL`: `P >= far_edge`). |
| `CONTINUIDAD_POSTERIOR` | Después de `ZONA_SUPERADA`, el movimiento alcanza **`> 5.0` pips netos** más allá de `far_edge`. |

> [!NOTE]
> **Distinción clave:** `INTENTO_RECHAZADO` (no logró cruzar `far_edge`) y `RUPTURA_FALLIDA` (cruzó y cerró fuera de `far_edge`, luego recuperó la zona) son dos acontecimientos distintos y deben contabilizarse por separado. Asimismo, el actual `reached_target_wall_ahead` de `evaluateL01PostEntryPhaseB` mide solo llegada a `near_edge` (`PRUEBA_DE_ZONA`) y deberá separarse de `reached_far_edge` / `continuity_over_5p_post_wall` al implementar v4.

---

### 10.7. Contrato TypeScript Propuesto (Anexo v4)

```ts
export type L01ImpulseDirectionValidity =
  | 'ALINEADO'
  | 'NO_EVALUABLE_IMPULSO_EN_TRANSICION'
  | 'NO_DIRECTIONAL_IMPULSE'
  | 'NO_EVALUABLE_DATO_AUSENTE';

export type L01BreakoutCapacityState =
  | 'NO_EVALUABLE'
  | 'CAPACIDAD_INSUFICIENTE'
  | 'CAPACIDAD_CONDICIONADA'
  | 'CAPACIDAD_FAVORABLE';

export type L01BreakoutMonitoringState =
  | 'APROXIMACION'
  | 'PRUEBA_DE_ZONA'
  | 'INTENTO_DE_RUPTURA'
  | 'INTENTO_RECHAZADO'
  | 'ZONA_SUPERADA'
  | 'RUPTURA_ACEPTADA'
  | 'RUPTURA_FALLIDA'
  | 'CONTINUIDAD_POSTERIOR';

export interface L01GroupedWallGeometry {
  wall_id: string;
  wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
  near_edge: number;
  far_edge: number;
  zone_width_pips: number;
  dist_to_near_pips: number;
  dist_to_far_pips: number;
  break_buffer_pips: number;
  required_break_distance_pips: number; // D_lejano + B_ruptura
  confluent_timeframes: Array<'M5' | 'M15' | 'H1'>;
  source_refs: string[];
  max_strength: number | null;
  total_rejections: number | null;
  observed_rejection: boolean | null;
}

export interface L01ExecutionCostsInput {
  spread_pips: number | null;
  commission_round_trip_pips: number | null;
  slippage_round_trip_pips: number | null;
}

export interface L01ExpansionBreakoutEvaluation {
  touch_cycle_id: string;
  snapshot_id: string;
  is_calibrated_probability: false;
  impulse_direction_validity: L01ImpulseDirectionValidity;
  wall_geometry: L01GroupedWallGeometry;
  execution_costs: {
    status: 'COMPLETE' | 'NO_EVALUABLE_SIN_COSTOS';
    total_cost_pips: number | null;
    spread_pips: number | null;
    commission_round_trip_pips: number | null;
    slippage_round_trip_pips: number | null;
  };
  /** Ruta A — recorrido aprovechable antes del borde cercano (no exige ruptura). */
  pre_wall_opportunity: {
    gross_space_pips: number;
    net_space_pips: number | null;
    viable_without_breakout: boolean | null;
  };
  /** Ruta B — proyección cinemática de ruptura del borde lejano + >5p adicionales. */
  projected_post_wall_expansion: {
    remaining_potential_pips_raw: number | null;
    remaining_potential_pips_aligned: number | null;
    gross_post_wall_pips: number | null;
    net_post_wall_pips: number | null;
    exceeds_5p_post_wall: boolean | null;
  };
  breakout_capability: L01BreakoutCapacityState;
  k2_tp_guidance:
    | 'CAP_TP_BEFORE_WALL_AHEAD'
    | 'ALLOW_TEST_UP_TO_MIDPOINT'
    | 'BREAKOUT_EXTENSION_PLAUSIBLE';
  orderflow_quality_note: 'BROKER_TICK_VOLUME_AUXILIARY_ONLY';
  breakout_monitoring_state: L01BreakoutMonitoringState;
  continuation_assessment: {
    reached_near_edge: boolean;
    entered_zone: boolean;
    cleared_far_edge_with_buffer: boolean;
    acceptance_closes_beyond: number;
    retest_observed: boolean;
    max_post_wall_pips: number;
    failed_after_clear: boolean;
    rejected_without_clear: boolean;
  };
}
```

---

### 10.8. Matriz de pruebas de transición para cuando se implemente v4 (T01–T12)

1. **`T01` (`impulse_side` opuesto en rebote temprano `BUY`):** `impulse_side = 'BEAR'` → `NO_EVALUABLE_IMPULSO_EN_TRANSICION`; **no** emite `NO_POSEE_CAPACIDAD` ni invalida `ENTRY_FOUND`.
2. **`T02` (`impulse_side = 'NEUTRAL'`):** devuelve `NO_DIRECTIONAL_IMPULSE`, `breakout_capability = 'NO_EVALUABLE'`.
3. **`T03` (uso estricto de `remaining_potential_pips`):** verifica que con `impulse_leg_pips = 12` y `remaining_potential_pips = 8`, Ruta B evalúa `8`, **nunca** `20` (`projected_run_pips`).
4. **`T04` (costos incompletos):** si falta `commission_round_trip_pips` o `slippage_round_trip_pips` → `status = 'NO_EVALUABLE_SIN_COSTOS'`, `net_* = null` (jamás asume `0`).
5. **`T05` (Ruta A viable aunque Ruta B insuficiente):** `D_cercano = 10p`, `zone_width = 4p`, `P_remaining = 11p` → `pre_wall_opportunity` viable y `breakout_capability = 'CAPACIDAD_INSUFICIENTE'`, `k2_tp_guidance = 'CAP_TP_BEFORE_WALL_AHEAD'`.
6. **`T06` (Ruta B condicionada):** supera `far_edge + B_ruptura` pero `net_post_wall_pips = 3.2p <= 5p` → `CAPACIDAD_CONDICIONADA`.
7. **`T07` (Ruta B favorable):** supera `far_edge + B_ruptura`, `net_post_wall_pips = 6.5p > 5p`, `impulse_side` alineado, sin agotamiento y con `M5_DIR` favorable → `CAPACIDAD_FAVORABLE` (incluso si el muro es `H1` o tuvo rechazos previos).
8. **`T08` (agrupación MTF solo por solapamiento):** muros M5 y M15 solapados forman una única barrera (`near_edge`, `far_edge`, `confluent_timeframes: ['M5', 'M15']`); muros separados por `3p` **no** se fusionan.
9. **`T09` (`INTENTO_RECHAZADO`):** precio entra en `[near_edge, far_edge]` y retrocede sin cerrar más allá de `far_edge + B` → `INTENTO_RECHAZADO` (no `RUPTURA_FALLIDA`).
10. **`T10` (`ZONA_SUPERADA` → `RUPTURA_FALLIDA`):** cierra más allá de `far_edge + B` y luego cierra de vuelta `<= far_edge` (`BUY`) → `RUPTURA_FALLIDA`.
11. **`T11` (`ZONA_SUPERADA` → `RUPTURA_ACEPTADA` sin retest):** dos cierres consecutivos más allá de `far_edge` sin volver → `RUPTURA_ACEPTADA`.
12. **`T12` (`CONTINUIDAD_POSTERIOR`):** tras `ZONA_SUPERADA`, avanza `> 5p` netos más allá de `far_edge` en velas cerradas `t + 1..` → `CONTINUIDAD_POSTERIOR`.


