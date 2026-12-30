# Neurona `L02_RecorridoInterior` (`L02_recorrido_interior`) — DISEÑO DE LA SEGUNDA NEURONA DE LA FAMILIA LATERAL (FASE A)

**Sistema:** NEXUS · EUR/USD · Scalping M5 (enmarcada en canal H1 lateral)  
**Fecha:** 27 de Diciembre de 2026 (v1 — Fase A: evaluación del evento)  
**Familia:** `LATERAL` (`FAMILIAS_NEURONAS_CAPA6.LATERAL`)  
**ID técnico:** `L02_recorrido_interior`  
**Estado:** **DOCUMENTO DE DISEÑO PROPUESTO. NO IMPLEMENTADO EN CÓDIGO.**  
**Relación con la propuesta marco:** Desarrolla en detalle la **Neurona 2 (Recorrido interior del canal)** definida en [PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md](./PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md).

> **Alcance estricto de esta versión (Fase A):**  
> Este documento especifica únicamente la **detección y aprobación del evento original** (`ENTRY_FOUND`, `SEEKING_ENTRY`, `NOT_APPLICABLE`) y sus referencias base para `K1`/`K2`.  
> La **evaluación interna de ruptura/expansión de muro** (Etapa 2, análoga a `expansion_breakout_evaluation` de `L01`) y el **seguimiento post-entrada** (Fase B) quedan explícitamente **fuera de alcance** y se diseñarán en una etapa posterior.

---

## 1. Identidad, nombre oficial y fenómeno exacto

- **Nombre del módulo:** `L02_RecorridoInterior.ts` (en `app/services/trading/library/signal/EURUSD/Scalping/Neurons/`)
- **ID en Capa 6 / `K1` / `K2`:** `L02_recorrido_interior`
- **Familia:** `LATERAL` (junto con `L01_defensa_limite`)
- **`motivo` en `entry`:** `'H1_CORRIDOR_INTERIOR_DRIVE'`
- **`defaultPhase` en `K1`:** `'CONTINUATION'` (el precio ya se desplaza direccionalmente dentro del corredor hacia la siguiente barrera)
- **Prioridad en `K1_MasaEncefalica.STRATEGY_REGISTRY`:** `priority: 7` (detrás de `01..05` con prioridades `1..5` y `L01_defensa_limite` con `priority: 6`; en `LATERALIDAD_PROTEGIDA`, `01..05` están apagadas por `GobiernoRegimenCapa6` y `L01`/`L02` son disjuntas espacialmente por diseño)

### Fenómeno que opera
Detectar **desplazamientos direccionales limpios que nacen y se desarrollan dentro del interior del corredor H1 lateral** (`BUY` o `SELL`), avanzando desde la ubicación actual hacia la siguiente barrera estructural (`INTERNAL_M5`, `INTERNAL_M15`, `INTERNAL_H1`, `MIDPOINT` o el borde opuesto del canal), **sin exigir que previamente haya ocurrido un toque ni un rechazo en el techo o piso H1**.

### Diferencia estricta frente a `L01_DefensaLimite` y las neuronas `01..05`

| Neurona | Familia | Propiedad exclusiva del evento | Por qué NO se solapa con `L02_recorrido_interior` |
|---|---|---|---|
| **`L01_defensa_limite`** | `LATERAL` | Rechazo confirmado en los límites del canal H1 (`pct_canal <= 20%` o `>= 80%`, o dentro de `piso_zona`/`techo_zona`) con entrada **hacia el interior**. | `L02` **nunca** opera en las bandas de borde (`0–20%`, `80–100%`) ni dentro de `piso_zona`/`techo_zona`. No es respaldo de `L01`. |
| **`01_trend_continua`** | `TREND` | Continuidad de tendencia definida H1/M15/M5. | Está apagada en `LATERALIDAD_PROTEGIDA`. En `TRANSICION_EN_DISPUTA`, si coincide con `L02`, `K1` resuelve confluencia (`CONFLUENT`); si difieren, `K1` aplica `HIGH_DISAGREEMENT`. |
| **`02_reversion`** | `TREND` | Reversión estructural M5 (`CHOCH`). | No está enmarcada en el corredor H1 ni exige `M5_DIR ER >= 0.25`. |
| **`03_pullback`** | `TREND` | Retroceso M5 medido a nivel protegido. | Exige evento `pullback_state` específico; `L02` detecta el recorrido interior aunque no venga de un pullback clasificado por C5. |
| **`04_rebote`** | `TREND` | Rebote con `M15_TREND` a favor. | Apagada en `LATERALIDAD_PROTEGIDA`; no evalúa espacio interior dentro de un canal H1 congelado. |
| **`05_ruptura`** | `TREND` | Ruptura de muro a favor de tendencia. | Apagada en `LATERALIDAD_PROTEGIDA` (`0%` acierto en la auditoría lateral de 944 ticks). `L02` exige espacio libre **antes** de la siguiente barrera. |

---

## 2. Evidencia empírica que fundamenta las compuertas (Sección 12.2 de la Propuesta)

Resumen verbatim de los hallazgos registrados en [PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md](./PROPUESTA_NEURONAS_EVENTOS_LATERALES_H1.md) sobre **944 ticks laterales reales** (`2026-12-14` a `2026-12-24`, horizontes de 6 velas / 30 min y 12 velas / 60 min):

| Combinación evaluada | `n` | MFE / MAE 6v | MFE / MAE 12v | `>=5p / >=10p` (12v) | Rol en `L02_RecorridoInterior` |
|---|---:|---:|---:|---:|---|
| **`Interior (20%..80%) + M5_DIR (ER>=0.25) + M15_DIR alineado`** | 96 | **`3.96p / 2.01p`** | **`6.37p / 3.33p`** | **`60.4% / 22.9%`** | **Compuerta rectora por defecto** (casi 2:1 MFE/MAE). |
| `Interior (20%..80%) + M5_DIR (ER>=0.25) + M5_TREND alineado` | 81 | `3.58p / 2.44p` | `5.70p / 3.99p` | `53.1% / 19.8%` | Respaldo estructural M5 (y opción configurable si `M15_DIR` está `NEUTRAL`, desactivada por defecto). |
| `M5_DIR (ER >= 0.25) + fakeout_probability <= 0.35` | 194 | `3.71p / 2.50p` | `5.88p / 3.99p` | `47.9% / 23.2%` | Filtro anti-ruido microestructural obligatorio. |
| `MICRO_CLEAR` solo | 370 | `2.58p / 3.43p` | `4.40p / 5.13p` | `37.6% / 12.4%` | **Prohibido** como señal aislada. |
| `MICRO_CLEAR + TRIGGER_CONFIRMED` solos | 277 | `2.52p / 3.55p` | `4.51p / 5.35p` | `37.5% / 13.4%` | **Prohibido** sin `M5_DIR ER >= 0.25` y alineación direccional. |
| `M5_DIR + MICRO_CLEAR` (sin ER) | 204 | `2.31p / 4.01p` | `4.23p / 5.57p` | `35.3% / 12.3%` | **Prohibido** sin filtro `ER >= 0.25`. |

> [!NOTE]
> **Alcance estadístico:** Las cifras anteriores son métricas exploratorias descriptivas sobre cierres M5 posteriores (sin descontar comisiones ni deslizamiento real). No constituyen por sí solas garantía de rentabilidad neta.

---

## 3. Contratos de entrada y fuentes reales (sin modificar C1–C5)

`L02_RecorridoInterior` reutiliza exclusivamente campos que **ya existen** en `Capa5Output` y `NarradorGlobalLateralOutput`.  
Aunque `NarradorGlobalLateralOutput` todavía no expone `MapaEspacialLateral` completo con todos los muros en ambas direcciones, `L02` resuelve los obstáculos reales por delante leyendo `structure_state` + `canal_h1` (mismo patrón probado en `L01_DefensaLimite.ts`), sin tocar `NarradorGlobalLateral` ni los motores C1–C5.

### 3.1. Interfaz de entrada (`L02RecorridoInteriorInput`)

```ts
export interface L02RecorridoInteriorInput {
  trend_state: unknown;       // operational_m5.{snapshot_id, current_price, current_atr, trend_direction, trend_phase, exhaustion_detected, geometry_history}, tactical_m15, macro_h1
  structure_state: unknown;   // operational, tactical, macro (niveles, obstáculos, breakout_pressure, protected_lows/highs)
  trigger_state: unknown;     // impulse.{exhaustion_detected, entry_force_score, trigger_data.{is_trigger_confirmed, micro_direction}}, entryPrecision.execution_timing_score, microstructure.{fakeout_probability, liquidity_trap_risk, manipulation_risk}
  direction_state: unknown;   // operational.{direction, directional_persistence.efficiency_ratio, directional_strength.adx}, tactical.{direction, directional_persistence.efficiency_ratio}, macro.direction, micro.{micro_direction, micro_directional_state, micro_directional_score, micro_efficiency_ratio}
  lateral_context?: unknown;  // NarradorGlobalLateralOutput (episodio_id, estado_regimen, canal_h1, ubicacion_precio)
  pullback_state?: unknown;   // Opcional/informativo: indica si el tramo interior nació tras retroceso ordenado M5
  candle_closed?: boolean;    // DEBE ser estrictamente true
  pip_size?: number;          // Defecto: 0.0001
}
```

### 3.2. Qué NO usa del Sistema Lateral
- **No** dispara por alertas de `EvaluadorPresionH1` (`ALERTA_ATAQUE_MURO_H1`, `PELEA_EN_BORDE_H1`).
- **No** lee `rebotes_piso` ni `rebotes_techo` de `MaquinaEstadosLateralidad`.
- **No** se veta por `sub_estado === 'ATACANDO_FRONTERA_FINAL'` si el precio sigue dentro del corredor interior (`20% < pct_canal < 80%`).
- **No** se veta por `macro_h1.macro_trend_direction` contrario mientras el régimen lateral siga activo (`LATERALIDAD_PROTEGIDA` o `TRANSICION_EN_DISPUTA`).

---

## 4. Frontera espacial estricta con `L01_DefensaLimite`

Dado el canal H1 resuelto (`piso_precio`, `piso_zona [pL, pH]`, `techo_precio`, `techo_zona [tL, tH]`, `midpoint`, `ancho_pips`):

1. **Validez geométrica del canal:**
   - Exigir `ancho_pips >= minChannelWidthPips` (`12.0p`) y `piso_zona[1] < techo_zona[0]`.
   - Si no se cumple → `NOT_APPLICABLE / CHANNEL_TOO_COMPRESSED`.
2. **Cálculo de `pct_canal`:**
   $$\text{pct\_canal} = \frac{\text{currentPrice} - \text{piso\_precio}}{\text{techo\_precio} - \text{piso\_precio}} \times 100$$
3. **Ubicación estrictamente interior (partición disjunta con `L01`):**
   - `currentPrice` debe cumplir simultáneamente:
     1. `pct_canal > interiorMinPct` (`20`) **y** `pct_canal < interiorMaxPct` (`80`).
     2. `currentPrice > piso_zona[1]` **y** `currentPrice < techo_zona[0]` (estrictamente fuera de ambas zonas límite defendidas por `L01`).
   - Si `pct_canal <= 20` o `currentPrice <= piso_zona[1]` → `NOT_APPLICABLE / IN_LIMIT_ZONE_OWNED_BY_L01` (si sigue dentro del piso) o `CHANNEL_BROKEN_OUTSIDE` (si `currentPrice < piso_zona[0]`).
   - Si `pct_canal >= 80` o `currentPrice >= techo_zona[0]` → `NOT_APPLICABLE / IN_LIMIT_ZONE_OWNED_BY_L01` (si sigue dentro del techo) o `CHANNEL_BROKEN_OUTSIDE` (si `currentPrice > techo_zona[1]`).

> **Garantía de no solapamiento:** En cualquier tick cerrado válido, una ubicación geométrica pertenece **o** a las bandas límite de `L01` (`<= 20%`, `>= 80%`, o dentro de `piso_zona`/`techo_zona`) **o** al interior de `L02` (`20% < pct_canal < 80%` y fuera de ambas zonas límite), **nunca** a ambos simultáneamente.

---

## 5. Compuertas lógicas en orden exacto (Fase A)

Cada compuerta emite su entrada en `checks[]` (`{ id, passed, value, threshold, source }`) y corta de forma determinista (`NOT_APPLICABLE` o `SEEKING_ENTRY`) según corresponda.

### Compuerta 1 — `DATA_INTEGRITY` (fail-closed)
Exige presencia explícita y válida de:
- `snapshotId` (`trend_state.operational_m5.snapshot_id` o `trend_state.snapshotId`)
- `candle_closed === true` (ausencia = fallo, igual que en `L01`)
- `current_price > 0` y `current_atr > 0`
- `canal` H1 resoluble (`lateral_context.canal_h1` o respaldo explícito en `structure_state.macro.macro_range_zones[0]`)
- `direction_state.operational.{direction, directional_persistence.efficiency_ratio}`
- `direction_state.tactical.direction`
- `direction_state.micro.{micro_direction, micro_directional_state}`
- `trend_state.operational_m5.trend_direction`
- `trigger_state.impulse.{exhaustion_detected, trigger_data.{is_trigger_confirmed, micro_direction}}`
- `trigger_state.entryPrecision.execution_timing_score`
- `trigger_state.microstructure.{fakeout_probability, liquidity_trap_risk, manipulation_risk}`

Si falta cualquiera → `NOT_APPLICABLE / MISSING_CRITICAL_METADATA`.

*(Nota: `L02_RecorridoInterior` **no recibe ni evalúa `risk_state`** ni veta por `HOSTILE_ENVIRONMENT`; solo evalúa la técnica del evento. El riesgo pertenece a su propia capa.)*

### Compuerta 2 — `LATERAL_REGIME_ACTIVE`
Acepta **estrictamente**:
- `estadoRegimen === 'LATERALIDAD_PROTEGIDA'`
- `estadoRegimen === 'TRANSICION_EN_DISPUTA'`

Cualquier otro estado (`'REGIMEN_TENDENCIAL'`, `'SIN_EPISODIO'`) → `NOT_APPLICABLE / LATERAL_REGIME_NOT_ACTIVE`.

### Compuerta 3 — `INTERIOR_CORRIDOR_LOCATION`
Aplica la regla exacta de la Sección 4 (`ancho >= 12p`, `piso_zona[1] < techo_zona[0]`, `20 < pct_canal < 80`, `piso_zona[1] < currentPrice < techo_zona[0]`).  
Si falla → `NOT_APPLICABLE` con `CHANNEL_TOO_COMPRESSED`, `CHANNEL_BROKEN_OUTSIDE` o `IN_LIMIT_ZONE_OWNED_BY_L01`.

### Compuerta 4 — `M5_DIRECTION_AND_ER` (filtro rector anti-oscilación)
- `m5Dir` (`direction_state.operational.direction`) debe ser `'BULL'` o `'BEAR'`.
  - Si es `'NEUTRAL'` → `NOT_APPLICABLE / NO_DIRECTIONAL_DRIVE`.
- `direction = m5Dir === 'BULL' ? 'BUY' : 'SELL'`.
- `m5Er` (`direction_state.operational.directional_persistence.efficiency_ratio`) debe cumplir `m5Er >= minM5EfficiencyRatio` (`0.25`).
  - Si `m5Er < 0.25` → `SEEKING_ENTRY` esperando `M5_DIR_EFFICIENCY` (con `seeking_direction = direction`).

### Compuerta 5 — `M15_DIRECTION_ALIGNMENT` (alineación táctica validada)
- **Regla base por defecto (`allowM15NeutralWithM5Trend: false`):**
  - Exige `m15Dir === m5Dir` (combinación empírica #1: `MFE12 6.37p / MAE12 3.33p`, `60.4% >= 5p`).
  - Si `m15Dir` es opuesta (`'BEAR'` para `BUY` o `'BULL'` para `SELL`) → `NOT_APPLICABLE / M15_DIRECTION_OPPOSED`.
  - Si `m15Dir === 'NEUTRAL'` → `SEEKING_ENTRY` esperando `M15_DIRECTION_ALIGNED`.
- **Variante configurable documentada (`allowM15NeutralWithM5Trend: true`, desactivada por defecto):**
  - Permite avanzar solo si `m15Dir === 'NEUTRAL'` **y** `m5Trend` está alineado con `direction` (combinación empírica #2: `53.1% >= 5p`), dejando trazabilidad explícita en `entry.drive_evidence.alignment_tier = 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL'`.
  - Nunca permite operar con `m15Dir` opuesta.

### Compuerta 6 — `M5_TREND_STRUCTURE_SUPPORT` (diferenciar recorrido de alternancia)
- `m5TrendDir` (`trend_state.operational_m5.trend_direction`) debe ser compatible con `direction`:
  - `BUY`: `'ALCISTA'` (ideal) o no ser `'BAJISTA'`.
  - `SELL`: `'BAJISTA'` (ideal) o no ser `'ALCISTA'`.
- Por defecto (`requireM5TrendAligned: true`): exige `m5TrendDir === expectedTrendDir` (`'ALCISTA'` para `BUY`, `'BAJISTA'` para `SELL`) y `trend_state.operational_m5.exhaustion_detected !== true`.
- Si `m5TrendDir === 'LATERAL'` → `SEEKING_ENTRY` esperando `M5_TREND_ALIGNMENT`.
- Si `m5TrendDir` es opuesto → `NOT_APPLICABLE / M5_TREND_OPPOSED`.

### Compuerta 7 — `ANTI_BREAKOUT_CONFLICT_INTO_OPPOSITE_LIMIT`
Comprueba que `currentPrice` no esté dentro de un `breakout_pressure` contrario ni ya pegado al borde opuesto:
- Si `direction === 'BUY'` y `dist_techo_zona_pips < minFreeSpacePips` (`5.0p`) → `NOT_APPLICABLE / NO_SPACE_FOR_SCALP`.
- Si `direction === 'SELL'` y `dist_piso_zona_pips < minFreeSpacePips` (`5.0p`) → `NOT_APPLICABLE / NO_SPACE_FOR_SCALP`.

### Compuerta 8 — `FREE_SPACE_TO_NEXT_BARRIER` (cálculo matemático del primer obstáculo)
Construye el pool de obstáculos activos (`status !== 'BROKEN'`) situados **estrictamente por delante** de `currentPrice` en la dirección de entrada (`edge > currentPrice - insideWallTolerancePips * pip` para `BUY`; `edge < currentPrice + insideWallTolerancePips * pip` para `SELL`), excluyendo la zona de origen ya superada:
- `INTERNAL_M5` (`operational_obstacles_above/below`, `operational_nearest_structural_resistance/support`)
- `INTERNAL_M15` (`tactical_obstacles_above/below`, `tactical_nearest_structural_resistance/support`)
- `INTERNAL_H1` (`macro_obstacles_above/below`, `macro_resistance_levels/support_levels`)
- `MIDPOINT` (solo si el precio está **antes** del `midpoint` en la dirección del movimiento y no cruzó aún el `midpoint`)
- `OPPOSITE_LIMIT` (`techo_zona[0]` para `BUY`, `piso_zona[1]` para `SELL`)

Para cada candidato:
- `edge = isBuy ? zone_low : zone_high`
- `distPips = Math.max(0, (isBuy ? edge - currentPrice : currentPrice - edge) / pip)`

Se selecciona el **obstáculo más próximo** (`min distPips`, desempate: muro estructural real > `MIDPOINT`, mayor timeframe `H1 > M15 > M5`).
- `freeSpacePips = nearestBarrier.distPips`
- Exige `freeSpacePips >= minFreeSpacePips` (`5.0p`).
  - Si `freeSpacePips < 5.0p` → `NOT_APPLICABLE / NO_SPACE_FOR_SCALP`.
- **Control de persecución tardía (`ANTI_CHASE`):** si `dist_to_opposite_limit` existe y el precio ya recorrió más de `maxLegChaseFraction` (`0.60`, 60%) desde el borde de la barrera de origen / `midpoint` hacia el obstáculo destino o está a `< 5.0p` del muro destino, no persigue el final del tramo → `NOT_APPLICABLE / CHASE_TOO_LATE`.

> **Nota sobre `MIDPOINT`:** si `nearestBarrier` es `MIDPOINT` sin muro estructural M5/M15/H1 más cercano, `k2_references.limiting_wall_role` reporta `'MIDPOINT'` y `limiting_wall_context` reporta `'H1'`. Al integrar con Capa 6 PASO 3B se mantendrá la regla estricta del sistema de no inventar un muro estructural ejecutable cuando solo haya referencia no estructural.

### Compuerta 9 — `TRIGGER_AND_MICRO_CONFIRMATION` (gatillo limpio)
Todos obligatorios en el mismo cierre M5:
- `trigger_data.is_trigger_confirmed === true`
- `normalizeTriggerSide(trigger_data.micro_direction) === direction` (`'ALCISTA'`↔`'BUY'`, `'BAJISTA'`↔`'SELL'`)
- `impulse.exhaustion_detected === false`
- `entryPrecision.execution_timing_score >= minTimingScore` (`0.45`)
- `micro_direction` (`direction_state.micro`) alineada con `direction`
- `micro_directional_state` en `allowedMicroStates` (`['CLEAR']` por defecto; `'FORMING'` configurable solo si se decide relajar tras auditoría)
- Si no se cumplen → `SEEKING_ENTRY` con los faltantes exactos en `waiting_for` (`TRIGGER_CONFIRMATION`, `MICRO_DIRECTION_ALIGNED`).

### Compuerta 10 — `MICROSTRUCTURE_CLEAN`
- `fakeout_probability <= maxFakeoutProbability` (`0.35`)
- `liquidity_trap_risk <= maxMicrostructureRisk` (`0.60`)
- `manipulation_risk <= maxMicrostructureRisk` (`0.60`)
- Si falla → `SEEKING_ENTRY` con `waiting_for: ['MICROSTRUCTURE_CLEAN']`.

### Compuerta 11 — `CORRIDOR_CYCLE_ANTI_DUPLICATION`
Verifica el contrato de estado (Sección 6) para impedir múltiples disparos consecutivos sobre el mismo tramo hacia la misma barrera destino.  
Si el ciclo ya fue disparado para esa `(episodioId, direction, targetBarrierKey)` sin rearme → `NOT_APPLICABLE / EVENT_ALREADY_HANDLED`.

---

## 6. Resolución de `invalidation_price` (`k2_references`)

Jerarquía estricta de invalidación estructural (todos campos reales de Capa 5):
1. **Pivote M5 confirmado opuesto más reciente** en `trend_state.operational_m5.geometry_history`:
   - `BUY`: último `pv.price < currentPrice` en `floors` con `label === 'HL'` y `currentPrice - pv.price >= 0.5 * ATR`.
   - `SELL`: último `pv.price > currentPrice` en `ceilings` con `label === 'LH'` y `pv.price - currentPrice >= 0.5 * ATR`.
2. **Nivel protegido estructural M5** en `structure_state.operational`:
   - `BUY`: `operational_protected_lows` (el más alto que esté estrictamente `< currentPrice`).
   - `SELL`: `operational_protected_highs` (el más bajo que esté estrictamente `> currentPrice`).
3. **Respaldo estructural inmediato detrás del precio:**
   - `BUY`: borde inferior (`zone_low`) del `operational_nearest_structural_support` o `piso_zona[0]`.
   - `SELL`: borde superior (`zone_high`) de la `operational_nearest_structural_resistance` o `techo_zona[1]`.
4. Si no existe ninguna invalidación estrictamente del lado correcto (`< currentPrice` en `BUY`, `> currentPrice` en `SELL`) → fail-closed (`NOT_APPLICABLE / MISSING_CRITICAL_METADATA`).

---

## 7. Contrato de estado, identidad del tramo y anti-duplicación

Sin memoria implícita; estado explícito en RAM del módulo con `resetL02RecorridoInteriorMemory()` exportada (mismo patrón que `L01_DefensaLimite.ts`):

```ts
interface L02CorridorWatchState {
  corridorCycleId: string;       // `${episodioId ?? 'NO_EP'}|${direction}|${targetBarrierKey}|${firstSnapshotId}`
  episodioId: string | null;
  direction: 'BUY' | 'SELL';
  targetBarrierKey: string;      // level_ref ?? `${role}_${price.toFixed(5)}`
  firstSnapshotId: string;
  lastSnapshotId: string;
  candlesWatched: number;        // +1 solo cuando cambia snapshotId
  originPrice: number;
  lastClose: number;
  lastOutput: NeuronaL02RecorridoInteriorOutput | null;
}

interface L02ClosedCycle {
  corridorCycleId: string;
  episodioId: string | null;
  direction: 'BUY' | 'SELL';
  targetBarrierKey: string;
  awaitingRearm: boolean;
}
```

### Reglas del ciclo
1. **Idempotencia global por `snapshotId`:** si `lastGlobalSnapshotId === snapshotId` y existe `lastGlobalOutput`, devuelve `lastGlobalOutput` sin mutar contadores.
2. **Ventana máxima de vigilancia (`maxInteriorWatchCandles = 6`):** si el evento entra en `SEEKING_ENTRY` y cumple `candlesWatched > 6` sin disparar `ENTRY_FOUND`, cierra el ciclo en `NO_RESOLUTION_IN_WINDOW`.
3. **Rearme tras cerrar un ciclo (`awaitingRearm`):** solo permite un nuevo `corridorCycleId` cuando ocurre **al menos una** de estas condiciones:
   - Cambia `episodioId`.
   - Cambia `direction` (`BUY` ↔ `SELL`).
   - Cambia `targetBarrierKey` (por ejemplo, superó la barrera anterior y apunta al siguiente tramo interior).
   - El precio retrocede/se reacomoda al menos `rearmRetracePips` (`4.0p`) desde `lastClose` en contra o tras una vela de reinicio de `M5_DIR` (`ER < 0.25` o dirección `NEUTRAL`) seguida de nueva expansión limpia.

---

## 8. Contratos TypeScript de salida y configuración por defecto

### 8.1. Configuración (`L02RecorridoInteriorConfig` y `DEFAULT_CONFIG`)

```ts
export interface L02RecorridoInteriorConfig {
  minChannelWidthPips: number;
  interiorMinPct: number;
  interiorMaxPct: number;
  minM5EfficiencyRatio: number;
  allowM15NeutralWithM5Trend: boolean;
  requireM5TrendAligned: boolean;
  minFreeSpacePips: number;
  maxLegChaseFraction: number;
  maxInteriorWatchCandles: number;
  rearmRetracePips: number;
  minTimingScore: number;
  maxFakeoutProbability: number;
  maxMicrostructureRisk: number;
  allowedMicroStates: readonly ('CLEAR' | 'FORMING')[];
  insideWallTolerancePips: number;
  minPivotInvalidationAtr: number;
  fallbackZoneHalfWidthPips: number;
  pipSize: number;
}

export const DEFAULT_CONFIG: Readonly<L02RecorridoInteriorConfig> = Object.freeze({
  minChannelWidthPips: 12.0,
  interiorMinPct: 20,
  interiorMaxPct: 80,
  minM5EfficiencyRatio: 0.25,
  allowM15NeutralWithM5Trend: false, // Estricto: exige M15_DIR == M5_DIR por defecto (60.4% >= 5p)
  requireM5TrendAligned: true,
  minFreeSpacePips: 5.0,
  maxLegChaseFraction: 0.60,
  maxInteriorWatchCandles: 6,
  rearmRetracePips: 4.0,
  minTimingScore: 0.45,
  maxFakeoutProbability: 0.35,
  maxMicrostructureRisk: 0.60,
  allowedMicroStates: Object.freeze(['CLEAR']),
  insideWallTolerancePips: 0.5,
  minPivotInvalidationAtr: 0.5,
  fallbackZoneHalfWidthPips: 3.0,
  pipSize: 0.0001,
});
```

### 8.2. Tipos de estado y salida (`NeuronaL02RecorridoInteriorOutput`)

```ts
export type L02Verdict =
  | 'RECORRIDO_INTERIOR_ALCISTA_CONFIRMADO'
  | 'RECORRIDO_INTERIOR_BAJISTA_CONFIRMADO'
  | 'EN_VIGILANCIA_RECORRIDO_INTERIOR'
  | 'SIN_RESOLUCION'
  | 'SIN_EVENTO_INTERIOR';

export type L02WaitingFor =
  | 'M5_DIR_EFFICIENCY'
  | 'M15_DIRECTION_ALIGNED'
  | 'M5_TREND_ALIGNMENT'
  | 'TRIGGER_CONFIRMATION'
  | 'MICRO_DIRECTION_ALIGNED'
  | 'MICROSTRUCTURE_CLEAN';

export type L02NotApplicableReason =
  | 'LATERAL_REGIME_NOT_ACTIVE'
  | 'CHANNEL_TOO_COMPRESSED'
  | 'CHANNEL_BROKEN_OUTSIDE'
  | 'IN_LIMIT_ZONE_OWNED_BY_L01'
  | 'NO_DIRECTIONAL_DRIVE'
  | 'M15_DIRECTION_OPPOSED'
  | 'M5_TREND_OPPOSED'
  | 'NO_SPACE_FOR_SCALP'
  | 'CHASE_TOO_LATE'
  | 'NO_RESOLUTION_IN_WINDOW'
  | 'EVENT_ALREADY_HANDLED'
  | 'MISSING_CRITICAL_METADATA';

export type L02WallContext = 'H1' | 'M15' | 'M5';
export type L02LimitingWallRole =
  | 'INTERNAL_M5'
  | 'INTERNAL_M15'
  | 'INTERNAL_H1'
  | 'MIDPOINT'
  | 'OPPOSITE_LIMIT';

export interface NeuronaL02RecorridoInteriorOutput {
  neuron_id: 'L02_recorrido_interior';
  familia: 'LATERAL';
  status: 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';
  verdict: L02Verdict;
  entry: null | {
    direction: 'BUY' | 'SELL';
    motivo: 'H1_CORRIDOR_INTERIOR_DRIVE';
    why: string;
    reference_price: number;
    corridor_cycle_id: string;
    channel_context: {
      episodio_id: string | null;
      estado_regimen: 'LATERALIDAD_PROTEGIDA' | 'TRANSICION_EN_DISPUTA';
      pct_canal: number;
      mitad_canal: 'MITAD_SUPERIOR' | 'MITAD_INFERIOR' | 'CENTRO';
      piso_zona: [number, number];
      techo_zona: [number, number];
      midpoint: number;
      ancho_pips: number;
      dist_piso_zona_pips: number;
      dist_techo_zona_pips: number;
      dist_midpoint_pips: number;
    };
    drive_evidence: {
      alignment_tier: 'M5_ER_PLUS_M15_DIR' | 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL';
      m5_dir: 'BULL' | 'BEAR';
      m5_dir_er: number;
      m5_dir_adx: number | null;
      m15_dir: 'BULL' | 'BEAR' | 'NEUTRAL';
      m15_dir_er: number | null;
      m5_trend: string;
      m5_trend_phase: string | null;
      h1_dir: string | null;
      h1_trend: string | null;
      micro_state: 'CLEAR' | 'FORMING';
      pullback_context_present: boolean;
      candles_watched: number;
    };
    target_barrier: {
      role: L02LimitingWallRole;
      timeframe: L02WallContext;
      wall_type: 'SUPPORT' | 'RESISTANCE' | 'MIDPOINT';
      level_ref: string | null;
      price: number;
      zone_low: number;
      zone_high: number;
      distance_pips: number;
      distance_atr: number;
    };
    k2_references: {
      invalidation_price: number;
      invalidation_source:
        | 'GEOMETRY_HISTORY_PIVOT'
        | 'PROTECTED_LEVEL'
        | 'NEAREST_STRUCTURAL_LEVEL'
        | 'CHANNEL_LIMIT_ZONE';
      target_reference_price: number;
      free_space_pips: number;
      limiting_wall_context: L02WallContext;
      limiting_wall_role: L02LimitingWallRole;
    };
  };
  waiting_for: L02WaitingFor[];
  seeking_direction: 'BUY' | 'SELL' | null;
  not_applicable_reason: L02NotApplicableReason | null;
  checks: {
    id: string;
    passed: boolean | null;
    value: unknown;
    threshold: unknown;
    source: string;
  }[];
  warnings: string[];
}
```

---

## 9. Matriz de pruebas unitarias propuestas (`L02_RecorridoInterior.test.ts`)

| ID | Escenario | Resultado esperado |
|---|---|---|
| `L02-01` | `REGIMEN_TENDENCIAL` o `SIN_EPISODIO` | `NOT_APPLICABLE / LATERAL_REGIME_NOT_ACTIVE` |
| `L02-02` | `canal` comprimido (`piso_zona[1] >= techo_zona[0]` o `ancho < 12p`) | `NOT_APPLICABLE / CHANNEL_TOO_COMPRESSED` |
| `L02-03` | Precio en `pct_canal <= 20%` o dentro de `piso_zona` | `NOT_APPLICABLE / IN_LIMIT_ZONE_OWNED_BY_L01` |
| `L02-04` | Precio en `pct_canal >= 80%` o dentro de `techo_zona` | `NOT_APPLICABLE / IN_LIMIT_ZONE_OWNED_BY_L01` |
| `L02-05` | Precio fuera de `piso_zona[0]` o `techo_zona[1]` | `NOT_APPLICABLE / CHANNEL_BROKEN_OUTSIDE` |
| `L02-06` | Interior (`50%`) + `M5_DIR = NEUTRAL` | `NOT_APPLICABLE / NO_DIRECTIONAL_DRIVE` |
| `L02-07` | Interior + `M5_DIR = BULL` + **`ER = 0.18 (< 0.25)`** + `MICRO CLEAR` + `TRIGGER CONFIRMED` | `SEEKING_ENTRY` (`M5_DIR_EFFICIENCY`) — bloquea ruido interior |
| `L02-08` | Interior + `M5_DIR = BULL (ER=0.35)` + `M15_DIR = BEAR` (opuesta) | `NOT_APPLICABLE / M15_DIRECTION_OPPOSED` |
| `L02-09` | Interior + `M5_DIR = BULL (ER=0.35)` + `M15_DIR = NEUTRAL` (config por defecto) | `SEEKING_ENTRY` (`M15_DIRECTION_ALIGNED`) |
| `L02-10` | Mismo caso con `allowM15NeutralWithM5Trend: true` y `M5_TREND = ALCISTA` | `ENTRY_FOUND BUY` con `alignment_tier: 'M5_ER_PLUS_M5_TREND_M15_NEUTRAL'` |
| `L02-11` | **Caso estrella `BUY`:** interior `35%`, `M5_DIR=BULL (ER=0.35)`, `M15_DIR=BULL`, `M5_TREND=ALCISTA`, `MICRO=CLEAR`, `TRIGGER=CONFIRMED`, muro M15 a `12p` | `ENTRY_FOUND BUY` / `RECORRIDO_INTERIOR_ALCISTA_CONFIRMADO` / `alignment_tier: 'M5_ER_PLUS_M15_DIR'` |
| `L02-12` | **Caso estrella `SELL`:** simétrico en `65%` hacia soporte M15 a `12p` | `ENTRY_FOUND SELL` / `RECORRIDO_INTERIOR_BAJISTA_CONFIRMADO` |
| `L02-13` | `M5_TREND = LATERAL` con `requireM5TrendAligned: true` | `SEEKING_ENTRY` (`M5_TREND_ALIGNMENT`) |
| `L02-14` | Primer obstáculo interior a `< 5.0p` | `NOT_APPLICABLE / NO_SPACE_FOR_SCALP` |
| `L02-15` | `fakeout_probability = 0.40 (> 0.35)` | `SEEKING_ENTRY` (`MICROSTRUCTURE_CLEAN`) |
| `L02-16` | `TRANSICION_EN_DISPUTA` con precio aún en `40%` (lejos del borde) | Opera normalmente (`estado_regimen: 'TRANSICION_EN_DISPUTA'`) |
| `L02-17` | `candle_closed` ausente o `false` (o falta dato crítico) | Fail-closed (`MISSING_CRITICAL_METADATA`) — sin `risk_state` ni veto `HOSTILE_ENVIRONMENT` |
| `L02-18` | `invalidation_price` prefiere pivote `HL`/`LH` válido (`>= 0.5 ATR`) sobre nivel protegido más lejano | `invalidation_source: 'GEOMETRY_HISTORY_PIVOT'` |
| `L02-19` | Idempotencia por `snapshotId` repetido y anti-duplicación (`EVENT_ALREADY_HANDLED`) en mismo tramo hasta rearme | No incrementa `candlesWatched` ni duplica señal |
| `L02-20` | Expiración de vigilancia tras 6 velas sin confirmación | `NOT_APPLICABLE / NO_RESOLUTION_IN_WINDOW` |

---

## 10. Integración futura en Capa 6 (cuando se apruebe implementar e integrar)

No se ejecuta en esta fase; queda mapeada sobre la arquitectura ya activa de Capa 6:
1. **`Neurons/index.ts`:** exportar `evaluateL02RecorridoInterior`, `resetL02RecorridoInteriorMemory` y tipos.
2. **`GobiernoRegimenCapa6.ts`:** `LATERAL: Object.freeze(['L01_defensa_limite', 'L02_recorrido_interior'])`.
3. **`SistemaNerviosoCapa6.ts`:** invocar `L02_recorrido_interior` bajo `permiteEjecutarNeurona('L02_recorrido_interior')` pasando `lateral_context` y `candle_closed`.
4. **`K1_MasaEncefalica.ts`:** registrar en `STRATEGY_REGISTRY` (`defaultPhase: 'CONTINUATION'`, `priority: 7`) y mapear `'H1_CORRIDOR_INTERIOR_DRIVE'` → `'DIRECT'` en `mapMechanism`.
5. **`K2K1Adapter.ts`:** añadir `'L02_recorrido_interior'` en `toFeatures`.

---

## 11. Alcance diferido (Etapa 2 y Fase B)

1. **Etapa 2 — Evaluación propia de ruptura/expansión de muro:** se añadirá cuando se apruebe esa fase (usando la misma autoridad única `expansion_breakout_evaluation` de `L01`: Ruta A pre-muro + Ruta B post-muro usando solo `remaining_potential_pips` y costos completos). Mientras tanto, si `L02` se conecta antes de Etapa 2, `Capa6Pipeline` PASO 3B usará `N-GEO-05` como evaluador de muro hasta que `L02` incorpore su propia sección.
2. **Fase B — Seguimiento post-entrada:** medición de MFE/MAE a 6 y 12 velas, llegada al muro destino y estado de invalidación local/macro.
3. **Mejora independiente de `NarradorGlobalLateral` (`MapaEspacialLateral`):** no bloquea la creación de `L02`; puede hacerse en paralelo cuando se desee unificar la vista espacial de Caja Negra.
