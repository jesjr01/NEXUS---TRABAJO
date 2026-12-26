# L01_DefensaLimite — Plan técnico de mejoras de la etapa 2

**Fecha:** 26-12-2026  
**Ámbito:** exclusivamente `L01_DefensaLimite.ts` y `L01_DefensaLimite.test.ts`.  
**Estado:** los tres bloques solicitados fueron implementados en el código. Las pruebas quedaron ampliadas, pero todavía no se ha ejecutado el runner del proyecto ni se declara compilación aprobada.

---

## 1. Objetivo y principio rector

La etapa 2 debe evaluar la capacidad de expansión y ruptura del primer muro después de que L01 haya aprobado su evento original.

La evaluación de ruptura no debe convertirse en una segunda neurona ni en un veto de la aprobación original.

Se conservan dos resultados diferenciados:

1. **Evento original de L01:** defensa del límite H1, dirección, referencia de entrada, identidad del ciclo y evidencia causal.
2. **Evaluación de expansión/ruptura:** capacidad estimada, espacio previo al muro, expansión posterior, geometría agrupada y seguimiento posterior.

`ENTRY_FOUND` debe mantenerse aunque la evaluación de ruptura sea `NO_EVALUABLE`, `CAPACIDAD_INSUFICIENTE` o `CAPACIDAD_CONDICIONADA`.

## 2. Mejoras solicitadas e implementadas

### 2.1 Una sola autoridad de ruptura

<badge>Implementado</badge>

**Autoridad canónica:** `entry.expansion_breakout_evaluation`.

**Contrato heredado:** `entry.wall_breakout_metadata`.

El contrato heredado se conserva para no retirar de golpe información ya expuesta. Sin embargo, ahora se construye después de la evaluación canónica y copia de ella:

- `capability_verdict`;
- `capability_blockers`;
- `has_breakout_capability`;
- `k2_tp_guidance`.

No ejecuta una segunda clasificación ni vuelve a aplicar vetos propios por ser un muro H1 o por tener historial de rechazos.

Mapeo del contrato heredado:

| Evaluación canónica | Veredicto heredado |
|---|---|
| `CAPACIDAD_FAVORABLE` | `CAPACIDAD_FAVORABLE` |
| `CAPACIDAD_CONDICIONADA` | `CAPACIDAD_CONDICIONAL` |
| `CAPACIDAD_INSUFICIENTE` | `NO_POSEE_CAPACIDAD` |
| `NO_EVALUABLE` | `NO_EVALUABLE` |
| No existe muro estructural; solo midpoint | `NO_APLICA_ESPACIO_ABIERTO` |

`has_breakout_capability` es verdadero únicamente cuando existe muro estructural y la evaluación canónica devuelve `CAPACIDAD_FAVORABLE`.

Los antiguos literales `STRONG_HTF_WALL_AHEAD`, `WALL_HAS_REJECTION_HISTORY` y `LATERAL_OPPOSITE_BORDER_CAP` permanecen en el tipo por compatibilidad, pero la evaluación canónica ya no los emite como vetos automáticos.

**Regla para futuras modificaciones:** no crear una segunda función que clasifique ruptura dentro de `wall_breakout_metadata`. Los nuevos motivos deben agregarse a la evaluación canónica y luego copiarse al contrato heredado.

### 2.2 Separar llegada al muro de superación completa

<badge>Implementado</badge>

`target_reference_price` se mantiene como referencia pre-muro para compatibilidad/K2. Fase B ya no lo utiliza para determinar si el primer muro fue alcanzado o roto.

La geometría usada por Fase B es:

- `near_edge`: borde cercano al precio;
- `far_edge`: borde lejano que debe superarse;
- `break_buffer_pips`: margen adicional de ruptura.

Condiciones direccionales:

| Evento | BUY | SELL |
|---|---|---|
| Prueba | cierre ≥ `near_edge` | cierre ≤ `near_edge` |
| Entrada efectiva en zona | cierre > `near_edge` y ≤ `far_edge` | cierre < `near_edge` y ≥ `far_edge` |
| Zona superada | cierre > `far_edge + buffer` | cierre < `far_edge - buffer` |
| Reentrada en zona tras superar | cierre < `far_edge` | cierre > `far_edge` |

La igualdad con `near_edge` se registra como prueba, no como penetración. Tocar el borde cercano nunca activa `wall_zone_cleared`, `reached_target_wall_ahead` ni `MURO_SUPERADO`.

Nuevos campos:

- `wall_zone_cleared`: al menos un intento dentro de la secuencia superó `far_edge + buffer`. Es histórico; no garantiza que la ruptura siga aceptada.
- `reached_target_wall_ahead`: alias heredado de `wall_zone_cleared`; ya no significa tocar el borde cercano.
- `resolution = MURO_SUPERADO`: solo cuando el último intento llegó a aceptación o continuidad. Un retest confirmado por sí solo no resuelve el muro.

### 2.3 Geometría obligatoria y máquina de intentos

<badge>Implementado</badge>

`L01PostEntryPhaseBInput.wall_geometry` es obligatoria en TypeScript. En runtime se valida además:

- `near_edge` y `far_edge` deben ser números finitos y positivos;
- `break_buffer_pips` debe ser finito y no negativo;
- BUY requiere `far_edge >= near_edge`;
- SELL requiere `far_edge <= near_edge`.

Si falta o es inválida, Fase B devuelve:

- `breakout_monitoring_state = NO_EVALUABLE_SIN_GEOMETRIA`;
- `resolution = NO_EVALUABLE_GEOMETRIA`, salvo que exista antes una invalidación local o salida macro que deba registrarse;
- `wall_zone_cleared = false`.

No se crea una zona ficticia de anchura cero usando `target_reference_price`.

#### Máquina de seguimiento

| Estado | Significado |
|---|---|
| `APROXIMACION` | No se ha probado el borde cercano. |
| `PRUEBA_DE_ZONA` | Se tocó `near_edge`; todavía no hay penetración confirmada. |
| `INTENTO_DE_RUPTURA` | El cierre penetró la zona, pero no la superó con buffer. |
| `INTENTO_RECHAZADO` | Entró en la zona y regresó al lado previo antes de superarla. |
| `ZONA_SUPERADA` | Hubo un cierre más allá de `far_edge + buffer), pero falta aceptación. |
| `RETEST_PENDIENTE` | Después de superar la zona, el cierre regresó al buffer sin reentrar en la zona. |
| `RETEST_CONFIRMADO` | Después del retest, el cierre volvió a salir más allá del buffer. Aún puede faltar aceptación. |
| `RUPTURA_ACEPTADA` | Se completó el número de cierres consecutivos requerido más allá del buffer. |
| `RUPTURA_FALLIDA` | Después de superar la zona, un cierre volvió a entrar en ella. |
| `CONTINUIDAD_POSTERIOR` | Tras aceptación, un cierre posterior alcanzó más de 5 pips netos desde el borde lejano. |
| `NO_EVALUABLE_SIN_GEOMETRIA` | No existe geometría válida para comprobar la ruptura. |

**Retest frente a fallo:**

- BUY: un cierre entre `far_edge` y `far_edge + buffer` es retest; un cierre inferior a `far_edge` reentra en la zona y falla el intento.
- SELL: un cierre entre `far_edge - buffer` y `far_edge` es retest; un cierre superior a `far_edge` reentra en la zona y falla el intento.
- Un cierre posterior más allá del buffer confirma que el precio salió de nuevo. Los cierres consecutivos requeridos se cuentan desde ese reingreso.

**Reintentos:**

La máquina permite un nuevo intento tras un rechazo previo o una ruptura fallida. El informe conserva:

- `attempt_count`: intentos iniciados;
- `rejected_attempt_count`: intentos rechazados antes de superar la zona;
- `failed_after_clear_count`: intentos que superaron el muro y después reentraron;
- `latest_attempt_state`: estado del último intento;
- `failed_after_clear` y `rejected_without_clear`: indican si existió al menos un evento de ese tipo en la secuencia recibida.

Una ruptura fallida anterior no debe ocultar una aceptación posterior. De igual forma, una continuidad anterior no debe ocultar que el último intento está nuevamente en curso.

#### Aceptación y continuidad

- `acceptance_closes_beyond` representa la racha consecutiva actual de cierres más allá del buffer; se reinicia durante un retest o un fallo.
- La aceptación se produce al alcanzar `acceptance_closes_required`.
- `CONTINUIDAD_POSTERIOR` requiere una vela cerrada posterior a la aceptación y más de `post_wall_min_expansion_pips` netos después de `far_edge`.
- Sin costes completos, Fase B puede seguir registrando superación/aceptación, pero no declara continuidad neta. La base queda como `GROSS_NO_COSTS`.

## 3. Fórmulas y semántica que deben preservarse

### Ruta A — recorrido antes del muro

`gross_space_pips = dist_to_near_pips`

`net_space_pips = gross_space_pips - total_execution_cost_pips`

`viable_without_breakout = net_space_pips >= minInwardSpacePips`

Esto representa **espacio geométrico neto**, no una probabilidad de que el precio lo alcance. Tampoco exige ruptura del muro.

### Ruta B — expansión posterior al muro

Solo puede usarse si `impulse_side` coincide con la dirección de L01:

`gross_post_wall_pips = remaining_potential_pips - required_break_distance_pips`

`net_post_wall_pips = gross_post_wall_pips - total_execution_cost_pips`

`exceeds_5p_post_wall = net_post_wall_pips > postWallMinExpansionPips`

`projected_run_pips` NO se utiliza: incluye la pierna ya recorrida. Si el impulso es contrario, neutral o no está disponible, la expansión direccional queda no evaluable; no se fuerza a cero ni se rechaza el evento original.

`remaining_potential_pips` es una estimación cinemática, no una probabilidad calibrada de ruptura.

## 4. Pruebas de aceptación escritas

El archivo `L01_DefensaLimite.test.ts` contiene ahora **37 escenarios escritos**:

- `L01-01..L01-18`: cobertura original de la defensa del límite y contrato causal.
- `T01..T12`: impulso alineado/contrario/neutral, rutas A/B, costes, agrupación MTF y secuencia básica de ruptura.
- `T13`: geometría ausente; no debe inventarse una zona.
- `T14`: retest fuera de la zona; no es ruptura fallida.
- `T15`: fallo del primer intento seguido de una aceptación posterior.
- `T16`: tocar solo `near_edge` no es ruptura ni objetivo alcanzado.
- `T17`: simetría SELL.
- `T18`: configuración de aceptación con un solo cierre.
- `T19`: una continuidad histórica no oculta un nuevo intento en curso.

**Estado de validación:** los escenarios están escritos y se verificaron referencias de los archivos/commits. No se ejecutó el runner de pruebas ni se certificó la compilación en esta sesión.

## 5. Detalles técnicos que siguen pendientes

Estos elementos quedan documentados como siguiente trabajo; no forman parte de los tres cambios aplicados y no deben introducirse sin revisar primero los contratos reales del productor.

### P1 — Persistencia externa de Fase B

`evaluateL01PostEntryPhaseB()` es una función pura: cada llamada evalúa la secuencia `subsequent_closes` que recibe. No conserva velas ni intentos internamente.

El responsable externo del ciclo debe conservar y volver a entregar, como mínimo:

- `touch_cycle_id`;
- `entry_snapshot_id`;
- identidad estable del muro agrupado;
- dirección y referencias de entrada/invalidación;
- geometría congelada del primer muro usada para ese evento;
- cierres M5 estrictamente posteriores, sin duplicar snapshot;
- costes usados en la medición.

No alimentar la función con solo la vela más reciente si se espera que devuelva contadores acumulados desde la entrada. No añadir memoria oculta a motores o clusters puros.

### P2 — Identidad y deduplicación de muros MTF

`buildGroupedWallGeometry()` agrupa zonas por solapamiento/proximidad y conserva `source_refs`. Debe verificarse que el mismo muro no llegue duplicado por dos vías (lista de obstáculos y campo `nearest_structural_*`).

Antes de sumar rechazos/touches o fuerza agregada, deduplicar por identidad estable del nivel. No usar únicamente la proximidad como prueba de que dos niveles son el mismo muro: conservar referencias y distinguir barreras consecutivas.

### P3 — Completar la interpretación de impulso y persistencia

La evaluación canónica usa actualmente:

- `impulse_side`;
- `remaining_potential_pips`;
- `entry_force_score`;
- `efficiency_ratio`;
- `continuation_capacity`;
- `exhaustion_detected`;
- dirección M5 y ER;
- fakeout y liquidity-trap risk.

El contrato todavía no consume directamente otras variables identificadas como potencialmente útiles: `execution_speed`, `exhaustion_risk`, fase/volatilidad GARCH, MicroDirection fuerza/eficiencia/persistencia/consistencia, ADX M5 y H1 Direction. Antes de incorporarlas, verificar sus nombres, unidades, ventanas y disponibilidad real en el productor; no duplicar cálculos ni convertirlas en vetos automáticos.

### P4 — Mejorar Ruta A sin convertirla en veto

`viable_without_breakout` significa que existe espacio geométrico neto suficiente antes del muro. No significa que el impulso pueda necesariamente recorrerlo.

Como mejora posterior, separar:

- `sufficient_pre_wall_space`: espacio geométrico neto;
- `pre_wall_expansion_supported`: el potencial direccional disponible respalda ese recorrido;
- `pre_wall_expansion_not_evaluable`: impulso contrario, neutral o datos ausentes.

La falta de soporte de expansión no debe invalidar `ENTRY_FOUND`; solo debe transparentar la calidad de la estimación para K1/K2.

### P5 — Fuente y unidades de costes

El productor debe entregar spread, comisión round-trip y slippage en pips con convención consistente. Verificar conversión de comisión según símbolo, contrato, volumen y moneda de cuenta. Evitar descontar spread dos veces si la fuente ya lo incorpora en el precio de entrada/salida. Nunca tratar coste ausente como cero.

### P6 — Auditoría por intento

El reporte actual conserva contadores y estado más reciente, pero no un registro detallado por intento con snapshot de inicio, vela de superación, retest, fallo/aceptación y expansión máxima. Si la Caja Negra necesita reconstrucción forense, esa bitácora debe vivir en el responsable externo del ciclo y guardar cada snapshot una sola vez.

### P7 — Evidencia y calibración histórica

No presentar `CAPACIDAD_FAVORABLE` como probabilidad de ruptura. Validar a nivel de evento independiente, con ventanas no solapadas o identificadores únicos, costes reales y muestras separadas por BUY/SELL, tipo de muro y confluencia MTF. Medir calibración fuera de muestra antes de convertir scores en probabilidades.

### P8 — Datos de mercado

La evaluación sigue usando velas cerradas y métricas de los productores. OrderFlow de un feed MT5 basado en tick volume es auxiliar; no representa un libro global de spot FX ni debe ser requisito único para confirmar ruptura. Fase B usa cierres, no mechas ni excursión intravela.

## 6. Secuencia recomendada de cierre

1. Ejecutar TypeScript compile y `L01_DefensaLimite.test.ts` en el entorno del proyecto.
2. Corregir cualquier error de tipos/ejecución antes de integrar.
3. Verificar que cada llamada de Fase B recibe la historia completa t+1.. y la misma geometría agrupada del muro asociado al evento.
4. Auditar deduplicación MTF y origen de costes.
5. Completar la lectura de métricas faltantes solo tras confirmar sus contratos reales.
6. Validar Ruta A como espacio y capacidad alcanzable por separado.
7. Conectar posteriormente el contrato de L01 con K1/K2 mediante una tarea de integración separada y autorizada.

## 7. Restricciones para futuras IA

- Trabajar únicamente en L01 cuando la tarea se refiera a esta neurona.
- No modificar otras neuronas, GEO-01..04, N-GEO-05, K1, K2 ni el pipeline durante este plan.
- No conectar automáticamente L01 al pipeline: esta implementación sigue autónoma.
- No cambiar los criterios de aprobación de Fase A para resolver dudas de ruptura.
- No transformar `NO_EVALUABLE` en `NO_POSEE_CAPACIDAD`.
- No transformar capacidad estimada en ruptura confirmada.
- No llamar aceptación a tocar el borde cercano, a cruzar solo parte de la zona ni a una mecha no respaldada por cierre.
- Mantener snapshots M5 cerrados, causalidad t+1 y ejecución síncrona.
