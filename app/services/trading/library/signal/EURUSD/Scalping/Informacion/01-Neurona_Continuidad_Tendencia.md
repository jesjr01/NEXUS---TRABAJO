# 01 — Neurona de Continuidad de Tendencia (`01_trend_continua`)

## 1. Identidad y Misión

* **ID / Código**: `01_trend_continua`
* **Nombre**: `01-Neurona_Continuidad_Tendencia`
* **Estrategia**: Continuación de tendencia ya formada mediante retroceso (Pullback) o reanudación directa.
* **Pregunta única que responde**:
  > *¿Hay una entrada ahora en tendencia continua? ¿Es `BUY` o `SELL`? ¿Dónde y por qué?*

### Principio Operativo (Buscador, no Bloqueador)
La neurona **no es una lista de bloqueos ni suma pesos abstractos**. Su trabajo es buscar un punto real de entrada a favor de una tendencia activa:
* **`ENTRY_FOUND`**: Encontró dirección (`BUY` o `SELL`), punto de entrada, confirmaciones completas y referencias estructurales para K2.
* **`SEEKING_ENTRY`**: El escenario de tendencia continua existe, pero falta una confirmación puntual (ej. pullback más profundo, llegada a soporte M5 o gatillo de reincorporación). Sigue vigilando en cada ciclo M5.
* **`NOT_APPLICABLE`**: El mercado no está en contexto de tendencia continua (rango, conflicto H1/M15, agotamiento terminal, espacio menor a 5 pips o entorno hostil). Se retira y deja actuar a las demás neuronas especialistas.

---

## 2. Tabla de Contexto Operable (H1 / M15 / M5)

Evaluada sobre `TrendOrchestrator`:

| H1 (`macro_h1`) | M15 (`tactical_m15`) | M5 (`operational_m5`) | ¿Operable? | Dirección que busca | Rol |
|---|---|---|---|---|---|
| `ALCISTA` | `ALCISTA` | `ALCISTA` | **SÍ** | `BUY` | Continuación fuerte alineada |
| `BAJISTA` | `BAJISTA` | `BAJISTA` | **SÍ** | `SELL` | Continuación fuerte alineada |
| `ALCISTA` | `ALCISTA` | `BAJISTA` | **SÍ** *(búsqueda)* | `BUY` | Pullback de M15 en curso (espera giro/gatillo `BULL` en M5) |
| `BAJISTA` | `BAJISTA` | `ALCISTA` | **SÍ** *(búsqueda)* | `SELL` | Pullback de M15 en curso (espera giro/gatillo `BEAR` en M5) |
| `LATERAL` (`RANGO_OPERABLE` / `SALIENDO_DE_RANGO`) | `ALCISTA` | `ALCISTA` | **SÍ** | `BUY` | M15 dirige, M5 confirma; el techo H1 actúa como muro límite para K2 |
| `LATERAL` (`RANGO_OPERABLE` / `SALIENDO_DE_RANGO`) | `BAJISTA` | `BAJISTA` | **SÍ** | `SELL` | M15 dirige, M5 confirma; el suelo H1 actúa como muro límite para K2 |
| `LATERAL` (`COMPRESION_PRE_RUPTURA`) | `*` | `*` | **NO** | — | Terreno de la Neurona de Ruptura |
| `LATERAL` (`CAOTICO` / `INDETERMINADO`) | `*` | `*` | **NO** | — | Sin referencia macro operable |
| `LATERAL` | `ALCISTA` | `BAJISTA` | **NO** | — | Conflicto sin respaldo H1 (terreno de Contratendencia) |
| `LATERAL` | `BAJISTA` | `ALCISTA` | **NO** | — | Conflicto sin respaldo H1 (terreno de Contratendencia) |
| `ALCISTA` | `BAJISTA` | `*` | **NO** | — | M15 contra H1 |
| `BAJISTA` | `ALCISTA` | `*` | **NO** | — | M15 contra H1 |
| `*` | `LATERAL` | `*` | **NO** | — | Sin dirección M15 (terreno de Rango o Ruptura) |

---

## 3. Metadata Exacta que Consume de Capa 5

La neurona solo lee los campos que necesita de los orquestadores de Capa 5:

1. **`TrendOrchestrator` (`trend_state`)**
   * `macro_h1`: `macro_trend_direction`, `macro_lateral_subtype`, `macro_exhaustion_level`
   * `tactical_m15`: `trend_direction`, `trend_phase`, `force_classification`, `exhaustion_detected`, `exhaustion_score`
   * `operational_m5`: `trend_direction`, `trend_phase`, `force_classification`, `exhaustion_detected`, `current_price`, `current_atr`
   * `alignment`: `tactical_vs_macro`, `operational_vs_tactical`

2. **`OrchestratorPullbackTrend` (`pullback_trend_state`)**
   * `pullback_state` (`'MEASURED'` | `'NOT_APPLICABLE_LATERAL'` | ...)
   * `last_impulse`: `{ from_price, to_price, size_pips, size_atr }`
   * `current_pullback`: `{ extreme_price, depth_pips, depth_atr, retracement_ratio, price_beyond_extreme, bars_since_extreme }`
   * `confirmed_pullback`: `{ end_price, depth_pips, retracement_ratio } | null`
   * `protected_level`: `{ price, intact, distance_pips } | null`

3. **`StructureOrchestrator` (`structure_state`)**
   * `macro`: `macro_upside_structural_space_pips`, `macro_downside_structural_space_pips`, `macro_nearest_structural_resistance`, `macro_nearest_structural_support`, `macro_nearest_obstacle_above`, `macro_nearest_obstacle_below`
   * `tactical`: `tactical_upside_structural_space_pips`, `tactical_downside_structural_space_pips`, `nearest_tactical_support`, `nearest_tactical_resistance`, `tactical_support_strength`, `tactical_resistance_strength`, `tactical_choch_events`
   * `operational`: `operational_upside_structural_space_pips`, `operational_downside_structural_space_pips`, `nearest_operational_support`, `nearest_operational_resistance`, `operational_support_strength`, `operational_resistance_strength`, `distance_to_support_pips`, `distance_to_resistance_pips`, `operational_choch_events`, `operational_bos_events`

4. **`ReversionOrchestrator` (`reversion_state`)**
   * `tactical`: `reversalDetected`, `reversalEvent`
   * `operational`: `reversalDetected`, `reversalEvent`

5. **`TriggerOrchestrator` (`trigger_state`)**
   * `impulse`: `is_impulse_ready`, `impulse_side`, `entry_force_score`, `efficiency_ratio`, `continuation_capacity`, `exhaustion_detected`, `trigger_data`
   * `entryPrecision`: `entry_quality_score`, `breakout_quality`, `execution_timing_score`
   * `microstructure`: `fakeout_probability`, `liquidity_trap_risk`, `manipulation_risk`

6. **`RiskOrchestrator` (`risk_state`) & `VolatilityOrchestrator` (`volatility_state`)**
   * `risk_state`: `environment_state`, `risk_state`, `opportunity_score`
   * `volatility_state`: `macro.macro_volatility_state`, `tactical.tactical_volatility_state`, `operational.execution_volatility_quality`

---

## 4. Proceso de Búsqueda y Confirmaciones

### Paso A — Escenario Base (`NOT_APPLICABLE` si falla)
1. **Entorno operable**: `risk_state.environment_state !== 'hostile'` y `risk_state.risk_state !== 'TOXIC_VOLATILITY'`. Si falla → `NOT_APPLICABLE` (`HOSTILE_ENVIRONMENT`).
2. **Contexto Tendencial**: Combinación H1/M15/M5 debe estar en la Tabla Operable. Si no → `NOT_APPLICABLE` (`RANGE_CONTEXT` o `DIRECTION_CONFLICT`).
3. **Tendencia Sana (no agotada)**: `tactical_m15.exhaustion_detected === false`, `macro_h1.macro_exhaustion_level !== 'CRITICO'`, y sin evento de reversión activo en contra (`ReversionOrchestrator`). Si falla → `NOT_APPLICABLE` (`TREND_EXHAUSTED` o `REVERSION_ACTIVE_AGAINST`).
4. **Estructura Intacta y Espacio para Scalp**:
   * Si M5 está alineado con M15: `pullback_trend_state.protected_level?.intact === true`.
   * Sin CHoCH contrario reciente en M5/M15.
   * Espacio estructural libre hacia el muro más cercano en la dirección del trade (`min(H1_space, M15_space, M5_space)`) **>= 5 pips**. Si `< 5 pips` → `NOT_APPLICABLE` (`NO_SPACE_FOR_SCALP`).
5. **Límite de Pullback**: Si `retracement_ratio > 0.786` → `NOT_APPLICABLE` (`PULLBACK_BROKEN_DEEP`).

---

### Paso B — Búsqueda Activa de Punto y Gatillo (`SEEKING_ENTRY` vs `ENTRY_FOUND`)

Si el escenario base es válido, la neurona verifica las confirmaciones operativas:

1. **Volatilidad resuelta**: Si `volatility_state` muestra compresión extrema sin resolver en M5/M15 → `SEEKING_ENTRY` (`waiting_for: ['VOLATILITY_RESOLVE']`).
2. **Zona de Pullback**:
   * **Caso M5 alineado con M15**:
     * `retracement_ratio` en banda `[0.236, 0.786]` (o `confirmed_pullback !== null`, o `price_beyond_extreme === true` con ruptura limpia).
     * Si `retracement_ratio < 0.20` (todavía muy arriba/abajo para entrar en pullback) → `SEEKING_ENTRY` (`waiting_for: ['PULLBACK_DEEPER']`).
   * **Caso M5 en retroceso contra M15 (`H1=M15` y `M5` opuesto)**:
     * `OrchestratorPullbackTrend` mide M5, por lo que no se exige `retracement_ratio` M5; se exige cercanía a nivel de soporte/resistencia M15/M5 y giro confirmado en el gatillo M5.
3. **Ubicación en Estructura**:
   * Para `BUY`: precio apoyado cerca de soporte M5/M15 válido (`distance_to_support_pips` dentro de tolerancia ATR) y nivel con fuerza suficiente.
   * Para `SELL`: precio apoyado cerca de resistencia M5/M15 válida (`distance_to_resistance_pips` dentro de tolerancia ATR).
   * Si aún no llega a la zona → `SEEKING_ENTRY` (`waiting_for: ['PRICE_TO_SUPPORT_M5']` o `['PRICE_TO_RESISTANCE_M5']`).
4. **Gatillo M5 (`TriggerOrchestrator`)**:
   * `impulse.is_impulse_ready === true` y `impulse.impulse_side` coincide (`'BULL'` para `BUY`, `'BEAR'` para `SELL`).
   * `impulse.entry_force_score >= 0.45`, `efficiency_ratio >= 0.35`, `continuation_capacity >= 0.40`.
   * `entryPrecision.execution_timing_score >= 0.45`.
   * Si aún no dispara → `SEEKING_ENTRY` (`waiting_for: ['TRIGGER_CONFIRMATION']`).
5. **Limpieza de Microestructura**:
   * `fakeout_probability`, `liquidity_trap_risk` y `manipulation_risk` por debajo del umbral de peligro (`< 0.60`).
   * Si el gatillo salió sucio → `SEEKING_ENTRY` (`waiting_for: ['MICROSTRUCTURE_CLEAN']`).

Cuando **todos** se confirman → **`ENTRY_FOUND`**.

---

## 5. Contrato de Salida (`NeuronaContinuidadOutput`)

La salida deja absolutamente claro si es **`BUY`** o **`SELL`**, **por qué** se tomó la decisión y **qué referencias** pasan directo a **K2**:

```typescript
export type ContinuityStatus = 'ENTRY_FOUND' | 'SEEKING_ENTRY' | 'NOT_APPLICABLE';

export type ContinuityWaitingFor =
  | 'PULLBACK_DEEPER'
  | 'PRICE_TO_SUPPORT_M5'
  | 'PRICE_TO_RESISTANCE_M5'
  | 'TRIGGER_CONFIRMATION'
  | 'MICROSTRUCTURE_CLEAN'
  | 'VOLATILITY_RESOLVE';

export type ContinuityNotApplicableReason =
  | 'HOSTILE_ENVIRONMENT'
  | 'RANGE_CONTEXT'
  | 'DIRECTION_CONFLICT'
  | 'TREND_EXHAUSTED'
  | 'REVERSION_ACTIVE_AGAINST'
  | 'PROTECTED_LEVEL_BROKEN'
  | 'PULLBACK_BROKEN_DEEP'
  | 'NO_SPACE_FOR_SCALP'
  | 'MISSING_CRITICAL_METADATA';

export interface NeuronaContinuidadOutput {
  neuron_id: '01_trend_continua';
  status: ContinuityStatus;

  /** Solo presente cuando status === 'ENTRY_FOUND' */
  entry: {
    /** Decisión explícita de la estrategia */
    direction: 'BUY' | 'SELL';
    /** Razón técnica estructurada del porqué entra */
    motivo: 'PULLBACK_CONTINUATION' | 'CONTINUATION_DIRECT' | 'M15_PULLBACK_M5_REVERSAL_ALIGNMENT';
    /** Explicación legible exacta del porqué (contexto + pullback + apoyo + gatillo) */
    why: string;
    reference_price: number;

    context: {
      h1: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
      h1_subtype: string;
      m15: 'ALCISTA' | 'BAJISTA';
      m5: 'ALCISTA' | 'BAJISTA';
      alignment_mode: 'FULL_ALIGNMENT' | 'H1_LATERAL_M15_M5_ALIGNED' | 'H1_M15_WITH_M5_PULLBACK';
    };

    pullback: {
      retracement_ratio: number | null;
      depth_pips: number | null;
      impulse_size_pips: number | null;
      protected_level_price: number | null;
      protected_level_intact: boolean | null;
    };

    location: {
      support_or_resistance_level: number | null;
      level_strength: number | null;
      distance_pips: number | null;
      free_space_to_wall_pips: number;
    };

    trigger: {
      impulse_side: 'BULL' | 'BEAR';
      entry_force_score: number;
      efficiency_ratio: number;
      continuation_capacity: number;
      execution_timing_score: number;
      fakeout_probability: number;
      liquidity_trap_risk: number;
    };

    /** Referencias listas para que K2 calcule SL, TP1/TP2/TP3 y R:R sin re-analizar contexto */
    k2_references: {
      invalidation_price: number | null;
      nearest_wall_price: number | null;
      free_space_pips: number;
      structure_h1: Record<string, unknown> | null;
      structure_m15: Record<string, unknown> | null;
      structure_m5: Record<string, unknown> | null;
      pullback_trend: Record<string, unknown> | null;
    };
  } | null;

  /** Solo presente cuando status === 'SEEKING_ENTRY' */
  waiting_for: ContinuityWaitingFor[];
  /** Dirección potencial que está vigilando mientras espera */
  seeking_direction: 'BUY' | 'SELL' | null;

  /** Solo presente cuando status === 'NOT_APPLICABLE' */
  not_applicable_reason: ContinuityNotApplicableReason | null;

  /** Auditoría completa de lo leído */
  warnings: string[];
}
```

### Ejemplo de salida real (`BUY`)
```json
{
  "neuron_id": "01_trend_continua",
  "status": "ENTRY_FOUND",
  "entry": {
    "direction": "BUY",
    "motivo": "PULLBACK_CONTINUATION",
    "why": "Tendencia ALCISTA alineada (H1/M15/M5), pullback controlado al 42.1% con nivel protegido intacto en 1.08410, apoyado en soporte M5 (fuerza 0.78), espacio libre de 14.5 pips hasta muro H1 y gatillo BULL confirmado (fuerza 0.64, microestructura limpia).",
    "reference_price": 1.08465
  },
  "waiting_for": [],
  "seeking_direction": null,
  "not_applicable_reason": null
}
```
