# Neurona 05 (Ruptura de muro en la dirección de la tendencia) — PLAN Y FÓRMULAS

Estado: IMPLEMENTADO en `05_Ruptura.ts` (30 pruebas en `05_Ruptura.test.ts`, todas pasan; tsc --strict limpio). Todos los valores numéricos son INICIALES, a calibrar.
Ajustes al implementar: `zoneMatchAtr` 0.25 (tolerancia para reconocer el mismo muro); el muro solo se bloquea si hay presión (muro lejano → NO_PRESSURE sin memoria); ruptura confirmada sin `minPressCandles` → NO_PRESSURE (no terminal); un muro nuevo sustituye al bloqueado solo si el precio aún no rompió el anterior; hostil incluye SYSTEMIC_RISK_ELEVATED (regla de 03); sin referencia de tendencia o hostil borran el lock.
Nota de numeración: en el documento "Neuronas 04 Ruptura y 05 Rebote" esta neurona figura como 04 Ruptura. La neurona de rebote/retoma tras reversión fallida se creó como 04 (`04_Rebote.ts`), por eso esta queda como 05.

## 1. Situación que cubre
En tendencia, el precio llega a un muro (resistencia si es alcista, soporte si es bajista) y se queda chocando varias velas M5. 02/03 rechazan la entrada ANTES del muro (NO_SPACE_FOR_SCALP) o el evento caduca sin entrada. El precio queda oscilando en el muro y hay tres salidas posibles:
- **Rompe y continúa** → 05 ENTRA en la dirección de la tendencia (único caso en que entra).
- **Rechaza y retrocede** → 05 se retira (esa rama es de pullback/reversión/rebote).
- **Sigue en el muro sin definirse** → vigila y, al agotar la ventana, se retira.
El tiempo chocando es información: el muro ya enmarca la decisión. Pero NO prueba que vaya a romper: 05 no apuesta, espera el cierre más allá del muro con confirmación.

## 2. Confirmado en el código (tendencia)
- EURUSD_CAE_C2_C3 ejecuta `math_basic_geometry_v1` con ventanas M5 = 48 velas (4 h), M15 = 96 (24 h), H1 = 72. Los clusters de tendencia (OperationalTrendCluster M5, TacticalTrendCluster M15) consumen SOLO esa predicción (candles, pivots, current_atr): fractales simétricos de 5 velas confirmados a i+2.
- M5 es más sensible que M15: M5 declara tendencia con 1 HH + 1 HL (o 1 LL + 1 LH); M15 exige 2 + 2. Con estructuras conflictivas M5 elige la más reciente y M15 devuelve LATERAL.
- La inyección de parámetros del CAE a los motores es un cable muerto (sin efecto en geometría).

## 3. Entradas (contrato)
Capa 5 igual que 02/03/04 + opcional la salida de 03 del mismo ciclo (`partner_pullback`, solo para no duplicar: si 03 ya entró en la misma dirección, 05 cierra el muro).
Metadata usada:
- Estructura M5 (StructureOrchestrator.operational): `operational_nearest_structural_resistance` / `_support` (obstáculo con price, zone_low, zone_high, strength, distance_from_current_price_pips, source_level_ref), `operational_upside/downside_structural_space_pips` y sus `_space_status`, `breakout_pressure` (state, resistance_breached, support_breached, bullish_bos, bearish_bos), `choch_events`, `bos_events`. H1/M15: solo los pips de espacio libre (como 02/03).
- Trend: `operational_m5` {current_price, current_atr, trend_direction, exhaustion_detected, geometry_history}, `tactical_m15.trend_direction`, `macro_h1.macro_trend_direction`.
- Trigger: impulse (is_impulse_ready, impulse_side, trigger_data, exhaustion_detected), entryPrecision.execution_timing_score, microstructure (fakeout, liquidity_trap, manipulation).
- Direction M5: direction. Riesgo: environment_state, risk_state (mismas reglas de 03).
Dato no disponible: máximos/mínimos de vela (solo cierres → no se puede juzgar mecha ni cuerpo) ni volumen.

## 4. Dirección de referencia
- D = tendencia M5 si es ALCISTA/BAJISTA (BUY/SELL).
- Si M5 es LATERAL se usa M15 como referencia (aviso REF_FROM_M15); si ambas son LATERAL → NOT_APPLICABLE NO_TREND_REFERENCE.
- Si M5 apunta contra la dirección del muro que se rompe → no es continuación (reversión): NOT_APPLICABLE TREND_AGAINST.

## 5. Fórmulas (solo cierres P; ATR de M5)
Muro W (BUY: resistencia por encima; SELL: soporte por debajo): se bloquea al detectarlo y se recuerda su zona (zone_low, zone_high) porque desaparece de la lista de obstáculos cuando el cluster lo marca BROKEN. La identidad entre ciclos se compara por solapamiento de zona (no se fía de level_ref).
- Borde cercano N = zone_low (BUY) / zone_high (SELL). Borde lejano F = zone_high (BUY) / zone_low (SELL).
- **Presión**: distancia de P al borde cercano ≤ `pressAtr`·ATR, o P dentro de la zona. Cada vela nueva que lo cumple suma `pressCount`.
- **Ruptura**: P ≥ F + `bufferAtr`·ATR (BUY) / P ≤ F − `bufferAtr`·ATR (SELL). Cierres consecutivos más allá = `breakCloses`; si el cierre vuelve hasta F, `breakCloses` = 0 y `failedBreaks` += 1.
- **Confirmada** si `pressCount ≥ minPressCandles` y (`breakCloses ≥ confirmCloses` o (`breakCloses ≥ 1` y confirmación estructural independiente: resistance_breached/bullish_bos (BUY) o support_breached/bearish_bos (SELL))).
- **Rechazo (terminal)**: P se aleja ≥ `rejectAtr`·ATR del borde cercano en contra de D, o `failedBreaks ≥ maxFailedBreaks`.
- **No perseguir**: |P − F| ≤ `maxChaseAtr`·ATR.
- **Espacio tras el muro**: mismo cálculo de 02/03 hacia D (H1/M15 vetan; M5 lo decide K2). Con el muro roto el cluster ya reporta el espacio hasta el siguiente.
- **Confirmaciones**: dirección M5 alineada con D, gatillo (impulso o micro-trigger sin agotamiento), timing ≥ 0.45, microestructura < 0.6.
- **Aviso** EXTENDED_MOVE_RISK si la tendencia M5 reporta exhaustion_detected (los expertos señalan más fallos tras un movimiento extendido; sin umbral numérico, por eso solo aviso).
- **Ventana**: si pasan `maxWatchCandles` velas desde el bloqueo del muro sin resolver → SIN_RESOLUCION.

## 6. Valores iniciales (a calibrar)
pressAtr 0.5 · minPressCandles 3 · bufferAtr 0.1 · confirmCloses 2 · maxFailedBreaks 2 · rejectAtr 1.0 · maxChaseAtr 1.0 · maxWatchCandles 12 · minFreeSpacePips 3 · minTimingScore 0.45 · maxMicrostructureRisk 0.6.

## 7. Qué dicen los expertos
- Cierre (o varios) más allá del nivel, no solo mecha; margen de penetración fijo o fracción de ATR (sin múltiplo dado); volumen; barra de ruptura fuerte; retest opcional; filtro de temporalidad mayor; fallo = cierre de vuelta dentro o inversión de dos barras (LuxAlgo, Breakout Confirmation).
- Señales de ruptura fallida: volumen bajo, cierre de vuelta dentro del rango, mecha larga, ruptura tras movimiento extendido (TradingView, 3 Signs a Breakout Will Fail). Sin umbrales numéricos.
- Cierre más allá es la definición de ruptura; solo la mecha = falsa (MQL5, foro). Ninguna fuente da número de velas ni ATR exacto: los valores de la sección 6 son iniciales.
- Cada filtro compra menos falsas rupturas a cambio de peor precio de entrada: confirmar es decisión de tamaño y colocación, no elimina fallos (LuxAlgo).

## 8. Salida (propuesta)
neuron_id '05_ruptura' · status ENTRY_FOUND | SEEKING_ENTRY | NOT_APPLICABLE · verdict RUPTURA_CONFIRMADA | EN_PRESION | RECHAZADA | SIN_RESOLUCION | SIN_EVENTO.
entry: direction D, motivo WALL_BREAKOUT_CONTINUATION, why, reference_price, wall {side, zone_low, zone_high, strength}, press {press_count, break_closes, failed_breaks, watch_candle, watch_candles_max}, context {h1_relation, m15_trend_relation, ref_source}, audit {breakout_pressure_state, exhaustion_detected, protected_level}, k2_references {invalidation_price: borde cercano del muro (volver dentro = ruptura fallida), limiting_wall_context, free_space_pips}.
waiting_for: WALL_BREAK | BREAK_CONFIRMATION | DIRECTION_ALIGNMENT | TRIGGER_CONFIRMATION | MICROSTRUCTURE_CLEAN.
not_applicable_reason: NO_WALL_AHEAD | NO_PRESSURE | NO_TREND_REFERENCE | TREND_AGAINST | WALL_REJECTED | NO_RESOLUTION_IN_WINDOW | CHASE_TOO_LATE | NO_SPACE_FOR_SCALP | EVENT_ALREADY_HANDLED | HOSTILE_ENVIRONMENT | MISSING_CRITICAL_METADATA.

## 9. Memoria (RAM de módulo, como 02/03/04)
Un muro a la vez; muro nuevo (otra zona) sustituye; misma snapshot no cuenta vela; muro resuelto (entrada, rechazo, ventana, perseguir, sin espacio) no se reabre; hostile borra; `resetRupturaMemory()`.

## 10. Plan de pruebas
Sin muro / sin presión → NOT_APPLICABLE · presión sin ruptura → SEEKING WALL_BREAK · 1 cierre más allá sin confirmación → espera · 2 cierres → ENTRY (BUY y SELL) · 1 cierre + breach estructural → ENTRY · cierre de vuelta resetea y 2 fallos → WALL_REJECTED · alejarse 1 ATR → WALL_REJECTED · ventana 12 → NO_RESOLUTION · perseguir → CHASE_TOO_LATE · sin espacio tras el muro · M5 LATERAL con M15 → aviso REF_FROM_M15 · tendencia en contra → TREND_AGAINST · confirmaciones faltantes · hostile · misma snapshot · muro nuevo sustituye · no repite · reset · metadata ausente · 03 entró → EVENT_ALREADY_HANDLED.

## 11. Limitaciones y riesgos
- Sin OHLC: no se juzgan mechas ni cuerpos; solo cierres.
- Identidad del muro por solapamiento de zona; si el motor S/R regenera niveles entre ciclos con zonas distintas, el muro podría reiniciarse (se vería como muro nuevo).
- TacticalStructureCluster y MacroStructureCluster no están en el proyecto: de M15/H1 solo se usan los pips de espacio libre que ya usan 02/03.
- Cableado en Capa6Pipeline/SistemaNerviosoCapa6 pendiente (hoy ejecutan las 16 neuronas antiguas).
- K1 deberá resolver contradicciones entre esta entrada y las de rebote desde el muro.

## 12. Decisiones (el usuario no respondió; se usaron las recomendadas)
1. 05 detecta la presión por sí misma; 03 (`partner_pullback`) es opcional y solo evita duplicar.
2. Con M5 LATERAL se toma M15 como referencia (aviso REF_FROM_M15).
3. Sin retest del muro roto.
Cambiarlas es pequeño: (1) exigir partner, (2) quitar el respaldo M15, (3) añadir una condición de retest.
