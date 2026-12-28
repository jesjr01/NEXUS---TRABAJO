# Neurona 04 (Rebote / retoma de tendencia tras reversión no validada) — DISEÑO

Estado: IMPLEMENTADO en `04_Rebote.ts` (+ `04_Rebote.test.ts`, 22 pruebas con 02 real como partner, todas pasan; tsc --strict sin errores). Este documento es el diseño; si difiere del código, manda el código (cabecera de 04_Rebote.ts).
Nota de numeración: esta neurona es la pareja de 02_Reversion (en el documento "Neuronas 04 Ruptura y 05 Rebote" figura como 05 Rebote). Se usa el número 04 por indicación del usuario; el mapeo final lo decide el usuario al integrar K1.

## 1. Responsabilidad
02 se queda sin entrada: el evento caducó, quedó invalidado, o su ventana de 2 velas terminó sin alinearse. Desde ese momento 04 vigila el precio unas velas y clasifica:

| Resultado | Qué pasó | Qué hace 04 |
|---|---|---|
| RETOMA_TENDENCIA | La reversión falló (rebote o descanso breve) | ENTRA a favor de la tendencia anterior |
| REVERSION_TARDIA | El giro se completó tarde | Sin entrada de 04 |
| SIN_RESOLUCION | Nada definido al acabar la ventana | NOT_APPLICABLE |

Dirección de entrada R = opuesta a la del evento (evento BEARISH → R = BUY; BULLISH → SELL). Solo cierres, nunca mechas.

## 2. Qué NO hace
- No detecta reversiones (eso es el cluster) ni compite con 02: si 02 entra, 04 se cierra.
- No decide stop/TP (K2) ni resuelve contradicciones con otras neuronas (K1).
- No usa H1 ni M15 como veto (solo contexto, igual que 02).
- No inventa metadata: dato crítico ausente → MISSING_CRITICAL_METADATA.

## 3. Fundamento (expertos)
- Reversión fallida = señal de continuación: giro marginal, poco avance posterior, precio vuelve cerca del punto de giro (TradeThatSwing).
- Contra-movimiento lento y superpuesto vs. fuerte y expansivo; toda tesis necesita invalidación definida (MQL5, Pullback or Reversal).
- Un giro en un nivel no basta; hace falta contexto previo y alineación (MQL5, Reversal or Bounce).
- Ninguna fuente da número de velas: la ventana es valor inicial a calibrar.

## 4. Entradas (contrato)
Mismas salidas de Capa 5 que 02 más la salida de 02 del mismo ciclo:
`reversion_state, trend_state, structure_state, trigger_state, risk_state, direction_state?, partner` (partner = NeuronaReversionOutput de 02, obligatorio; ausente → MISSING_CRITICAL_METADATA).

Metadata usada (verificada en los contratos de los orquestadores y en OperationalStructureCluster):
- Evento M5: reversion_state.operational.reversalEvent {eventId, direction, phase, zoneType, zoneLower, zoneUpper, invalidationLevel, candlesTracked, firstDetectedAt}, evidence, evolution.reactionPersisting.
- Trend M5: current_price, current_atr, trend_direction, geometry_history.last_protected_floor / last_protected_ceiling.
- Estructura M5: operational_protected_lows/highs (protection_status), choch_events / bos_events (strings), breakout_pressure, operational_upside/downside_structural_space_pips; H1 y M15 solo para espacio.
- Trigger: impulse (is_impulse_ready, impulse_side, trigger_data, exhaustion_detected), entryPrecision.execution_timing_score, microstructure (fakeout, liquidity_trap, manipulation).
- Direction M5: direction (BULL/BEAR/NEUTRAL).
- Riesgo: environment_state, risk_state.

Hechos verificados que condicionan el diseño:
- OperationalStructureCluster solo entrega snapshots con candle_closed = true → cada snapshotId nuevo es una vela M5 cerrada.
- BOS/CHOCH llegan como flags del ciclo actual, SIN timestamp ni índice del evento (event_timestamp = null). No se puede saber si un CHOCH es nuevo ni de qué vela → 04 compara contra una línea base tomada al iniciar la vigilancia.
- No hay máximo/mínimo de vela: 04 trabaja con cierres y guarda en RAM los cierres observados.

## 5. Estado interno (RAM, módulo, como 02/03)
- `tracked`: último evento visto vivo {eventId, direction, zoneType, zoneLower, zoneUpper, invalidationLevel, evidencia, reactionPersisting}; se actualiza en cada ciclo con evento vivo.
- `watch` (tras liberación): {eventId, releaseReason, observed (velas), lastSnapshotId, closes[], baseline {chochEnD, bosEnD}}.
- `closed`: {eventId, snapshotId} para no repetir un evento ya resuelto.
- `resetReboteMemory()` exportada.
- Evento con otro id lo sustituye todo. Misma snapshot repetida no consume ventana. Sin snapshotId válido → sin memoria.

## 6. Activación (según partner)
- partner ENTRY_FOUND → cierra el evento (02 ya entró). Sin watch.
- partner SEEKING_ENTRY → solo observa y actualiza `tracked`. No cuenta ventana.
- partner NOT_APPLICABLE con motivo REVERSAL_FAILED_RESUMED, REVERSAL_FADED, EVENT_STALE o NO_SPACE_FOR_SCALP y `tracked` existente → inicia watch (releaseReason = ese motivo). Esa vela es la vela 1.
- partner NOT_APPLICABLE NO_REVERSAL_EVENT con `tracked` existente → inicia watch con releaseReason WINDOW_ENDED.
- partner HOSTILE_ENVIRONMENT → borra tracked y watch.
- partner MISSING_CRITICAL_METADATA → no avanza ni borra; devuelve MISSING.
- Sin tracked → NOT_APPLICABLE NO_WATCHED_EVENT.

## 7. Compuertas en orden (cada una deja un check)
1. Datos mínimos (misma validación que 02 para los estados) + snapshot coherente.
2. Riesgo: hostile o TOXIC_VOLATILITY → HOSTILE_ENVIRONMENT, limpia memoria.
3. Activación (sección 6) y ventana: observed > watchCandles → NO_RESOLUTION_IN_WINDOW (cierra).
4. Clasificación con el cierre P y el ATR actual:
   - BEARISH (zona SUPPORT): reclaim = P ≥ invalidationLevel; ruptura profunda = P ≤ zoneLower − lateDisplacementAtr·ATR.
   - BULLISH (zona RESISTANCE): reclaim = P ≤ invalidationLevel; ruptura profunda = P ≥ zoneUpper + lateDisplacementAtr·ATR.
   - Reversión tardía (terminal, sin entrada) = ruptura profunda sostenida + confirmación estructural nueva: trend M5 igual a la dirección del giro, o CHOCH/BOS en la dirección del giro ausente en la línea base y presente ahora. Ruptura profunda sin confirmación no es terminal.
   - Dentro de la zona o sin reclaim → SEEKING_ENTRY esperando ZONE_RECLAIM.
5. Retoma tendencia (con reclaim): 
   a. Nivel protegido de la tendencia anterior (verificado en OperationalTrendCluster): `last_protected_floor` solo existe con tendencia M5 ALCISTA y `last_protected_ceiling` solo con BAJISTA; si el nivel se rompe la tendencia pasa a LATERAL, ambos quedan null y data_quality.warnings trae BULLISH_PROTECTED_FLOOR_BROKEN / BEARISH_PROTECTED_CEILING_BROKEN. Regla: tendencia M5 = anterior y precio más allá del nivel → verificado; aviso de nivel roto → falla (espera STRUCTURE_RESUME); LATERAL sin aviso → no verificable (check null + warning PRIOR_TREND_NOT_REESTABLISHED, no bloquea).
   b. Trend M5 no es la dirección del giro.
   c. CHOCH/BOS en la dirección del giro no aparecen NUEVOS respecto a la línea base (si ya estaban en la línea base: solo warning).
   Si falla alguna → espera STRUCTURE_RESUME.
6. No perseguir: |P − invalidationLevel| ≤ maxChaseAtr·ATR; si no → CHASE_TOO_LATE (terminal).
7. Espacio libre hacia R (mismo cálculo que 02; M5 no veta, lo decide K2); < minFreeSpacePips → NO_SPACE_FOR_SCALP. Nota: el muro que frenó a 02 estaba del lado del giro, el espacio de R es otro.
8. Confirmaciones (mismas de 02 con lado R): dirección M5 alineada, gatillo (impulso o micro-trigger sin agotamiento), timing ≥ minTimingScore, microestructura < maxMicrostructureRisk. Faltantes → SEEKING_ENTRY con waiting_for.
9. ENTRY_FOUND → cierra el evento (no repite).

No usar entry_quality_score ni reversal_quality como confirmación: es continuación, no reversión.

## 8. Salida
```
neuron_id: '04_rebote'
status: ENTRY_FOUND | SEEKING_ENTRY | NOT_APPLICABLE
verdict: RETOMA_TENDENCIA | REVERSION_TARDIA | EN_VIGILANCIA | SIN_RESOLUCION | SIN_EVENTO
entry (solo ENTRY_FOUND): {
  direction: R, motivo: 'REVERSAL_FAILED_RESUME', why, reference_price,
  level {side, zone_lower, zone_upper},
  event {event_id, original_direction, release_reason, watch_candle, watch_candles_max, excursion_atr, evidence},
  context {h1_relation, m15_trend_relation, m15_reversal_opposes_entry},
  audit {reaction_persisting, exhaustion_score, pressure_score, absorption_detected, protected_level_verified (true | null)},
  k2_references {invalidation_price: lado opuesto de la zona (nueva ruptura), limiting_wall_context, free_space_pips}
}
waiting_for: ZONE_RECLAIM | STRUCTURE_RESUME | DIRECTION_ALIGNMENT | TRIGGER_CONFIRMATION | MICROSTRUCTURE_CLEAN
not_applicable_reason: NO_WATCHED_EVENT | PARTNER_ACTIVE | EVENT_ALREADY_HANDLED | REVERSAL_COMPLETED_LATE | NO_RESOLUTION_IN_WINDOW | CHASE_TOO_LATE | HOSTILE_ENVIRONMENT | NO_SPACE_FOR_SCALP | MISSING_CRITICAL_METADATA
checks[], warnings[]
```
`excursion_atr` = cuánto se alejó el precio de la zona en el sentido del giro (cierres), medido en ATR: perfil de fallo, solo informativo.

## 9. Parámetros iniciales (a calibrar)
watchCandles 5 · lateDisplacementAtr 0.5 · maxChaseAtr 1.0 · minFreeSpacePips 3 · minTimingScore 0.45 · maxMicrostructureRisk 0.6.

## 10. Plan de pruebas (a ejecutar de verdad al codificar)
1. Sin evento vigilado → NO_WATCHED_EVENT.
2. partner SEEKING → PARTNER_ACTIVE, sin contar ventana.
3. partner ENTRY_FOUND cierra; no hay entrada de 04.
4. INVALIDATED + todo alineado → ENTRY_FOUND dirección R (BEARISH→BUY y BULLISH→SELL).
5. Liberación por ventana de 02 (WINDOW_ENDED) → vigila y entra al reclamar.
6. Sin reclaim → SEEKING con ZONE_RECLAIM; ventana agotada en la vela 6 → NO_RESOLUTION_IN_WINDOW.
7. Ruptura profunda + confirmación nueva → REVERSION_TARDIA, sin entrada.
8. Ruptura profunda sin confirmación no es terminal.
9. Nivel protegido roto → no entra.
10. CHOCH ya presente en la línea base → warning, no bloqueo; CHOCH nuevo → bloqueo.
11. Persecución: P lejos de invalidationLevel → CHASE_TOO_LATE.
12. Espacio insuficiente hacia R → NO_SPACE_FOR_SCALP.
13. Hostile borra memoria; misma snapshot no consume ventana; evento nuevo sustituye; no repite entrada; reset limpia.
14. Metadata ausente (partner, ATR, snapshots incoherentes) → MISSING_CRITICAL_METADATA.

## 11. Limitaciones conocidas
- Sin timestamp de BOS/CHOCH: "nuevo" se infiere por línea base (puede equivocarse si el flag ya estaba y se renovó).
- Sin extremos de vela: mechas invisibles (coincide con la regla de solo cierres).
- last_protected_floor/ceiling: confirmado en OperationalTrendCluster (ver 7.5a).
- Debe llamarse después de 02 en el mismo ciclo y recibir su salida. Capa6Pipeline/SistemaNerviosoCapa6 hoy ejecutan las 16 neuronas antiguas: las nuevas (01/02/03/04) aún no están cableadas.
- Una segunda llamada en la misma snapshot tras ENTRY_FOUND devuelve EVENT_ALREADY_HANDLED (no idempotente).
- Los cierres guardados se evalúan con el ATR del ciclo actual.
- K1 deberá tratar posibles señales de la misma dirección desde 01/03/04.

## 12. Decisiones pendientes del usuario
- REVERSION_TARDIA sin entrada: el cluster ya no emite, nadie entra en ese caso. Se dejó así por la regla "04/05 solo entran en continuación".
- Número definitivo de la neurona (04 vs 05) y su mapeo en K1.
