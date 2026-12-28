# NEXUS K1 — TREND RADAR M5

**Especialidad:** EUR/USD, temporalidad operativa M5.  
**Propósito:** búsqueda activa de entradas dentro del ciclo natural de las tendencias.  
**Salida:** candidato técnico / vigilancia / HOLD y reporte de decisión.  
**Geometría:** permanece bajo responsabilidad de K2.

## 1. Contenido

```text
Nexus_K1_Trend_Radar_M5/
├── src/
│   └── K1TrendRadarM5.ts
├── dist/
│   ├── K1TrendRadarM5.js
│   └── K1TrendRadarM5.d.ts
├── test/
│   └── K1TrendRadarM5.test.cjs
├── package.json
├── tsconfig.json
└── README.md
```

## 2. Filosofía

K1 es un radar activo. No trata continuación, rebote y reversión como estrategias independientes:

- **Continuación:** incorporación a un movimiento tendencial M5 que sigue vigente.
- **Pullback:** mecanismo de incorporación durante el retroceso de esa tendencia.
- **Rebote:** mecanismo de reacción en un soporte/resistencia a favor de la tendencia vigente.
- **Inicio:** detección del nuevo tramo cuando el anterior pierde continuidad y existe una nueva dirección y estructura confirmadas.

K1 evalúa dos rutas en cada invocación:

1. `evaluateContinuation` — tendencia activa.
2. `evaluateInitiation` — nacimiento de una tendencia nueva.

No requiere que las 21 neuronas estén en `FAVORABLE`. Los eventos y niveles condicionales solo intervienen cuando corresponden al mecanismo evaluado.

## 3. Reglas arquitectónicas preservadas

- M5 conserva autoridad operacional.
- N-DIR-01 determina la dirección de continuación.
- N-REV-SETUP-01 proporciona `setup_direction` para el inicio nuevo; no hereda la dirección anterior.
- M15/H1 aportan contexto; no invierten la dirección M5.
- N-EQH-01 y N-TOUCH-01 son condicionales; no se exigen para continuación directa.
- N-GEO-01/02/03/04 se transmiten sin usarse como gates direccionales de K1.
- K1 no calcula TP, SL, RR, tamaño de posición, riesgo monetario ni ejecuta órdenes.
- HOLD se devuelve como ausencia de candidato (`candidate: null`) con reporte técnico. No se añade `HOLD` al contrato público `Capa6TechnicalDecision`.
- El módulo es sin estado: no guarda memoria interna ni modifica los productores neuronales.

## 4. Fórmula implementada

### 4.1 Operabilidad global

```text
GLOBAL_OK =
  N-CYC-01.interpretation != ADVERSE
  AND N-CYC-03.interpretation != ADVERSE
  AND ambas interpretaciones están disponibles
```

Umbrales de los productores, de acuerdo con la auditoría aportada:

- N-CYC-01: favorable `>= 0.70`; conditional `>= 0.50`; adverse `< 0.50`.
- N-CYC-03: favorable `<= 0.35`; conditional `<= 0.65`; adverse `> 0.65`.

El motor consume `interpretation`; no recalcula estas categorías.

### 4.2 Ruta A — Continuación

Gates esenciales:

- N-DIR-01 `value` es `BULLISH` o `BEARISH`.
- `N-DIR-01.metadata.movement_direction` coincide con `value`.
- `N-TREND-01.metadata.m5_direction` coincide con N-DIR-01.
- N-TREND-01 value es `CONFLUENCIA_TOTAL`, `PULLBACK_CON_ESPACIO_K2_VIABLE` o `PULLBACK_SIN_ESPACIO_K2`.
- `is_exhausted` e `is_range` deben ser falsos.
- N-CYC-02 no puede estar `ADVERSE` ni `NOT_AVAILABLE`.
- N-DIR-01 no puede ser `RUIDO` ni tener timing `TARDÍO`.
- N-KIN-02 debe ser `FAVORABLE` o `CONDITIONAL`, value `>= 0.60`, y value/interpretation deben corresponder.
- N-VOL-01 `DIVERGENCIA` y `CHURN` son fallos. `SIN_CONFIRMACION` no es contradicción y no bloquea por sí solo.
- N-CYC-04 no puede ubicar un BUY en `PREMIUM_EXTREMO` ni un SELL en `DISCOUNT_EXTREMO`.
- Cuando N-REV-01 indica `REBOTE`, la dirección del evento y el tipo de nivel N-TOUCH-01 deben corresponder al lado pretendido; sin nivel útil, no se etiqueta como rebote válido.

N-RISK-01 adversa penaliza el score A, pero no es veto automático. N-DIR-02 y N-LIQ-01 son contexto. La ausencia de EQH/TOUCH no veta una continuación directa.

Puntuación inicial A (cada componente normalizado 0–100):

```text
S_A =
  0.18 * trend
+ 0.14 * direction
+ 0.22 * trigger
+ 0.12 * volume
+ 0.08 * impulse
+ 0.10 * fatigue
+ 0.10 * location
+ 0.06 * context
- riskPenalty
```

- `trend`: CONFLUENCIA_TOTAL 100; PULLBACK_CON_ESPACIO_K2_VIABLE 90; PULLBACK_SIN_ESPACIO_K2 85.
- `direction`: `0.65 * strengthScore + 0.35 * timingScore`.
- `trigger`: `N-KIN-02.value * 100`.
- `volume`: fuerte 100; moderada 80; sin confirmación 50.
- `impulse`: PORRA_INSTITUCIONAL 100; MARTILLO_RETAIL 60; INERCIA_NEUTRA 35.
- `fatigue`: `100 * (1 - N-CYC-02.value)`.
- `location`: valor orientativo por zona de subasta y dirección pretendida.
- `context`: N-DIR-02, N-LIQ-01, N-MEM-01 y evidencia de nivel condicional.
- penalización inicial de N-RISK-01 adverse: 8 puntos.
- penalización inicial adicional cuando `N-VOL-01.metadata.is_fakeout_risk === true`: 5 puntos; no veta por sí sola la continuación.

Umbrales de decisión iniciales A: candidato `>= 70`; vigilancia `>= 60`; por debajo, no candidato.

### 4.3 Ruta B — Inicio de nueva tendencia

Gates esenciales:

- Existe deterioro/agotamiento/transición previa (N-TREND-01, N-CYC-02 o N-REV-01).
- N-REV-SETUP-01 `value === HIGH_CONVICTION_REVERSAL`.
- `max_steps === 5`, `steps_confirmed === 5` y los cinco flags (`sweep`, `choch`, `volume`, `htf`, `price_location`) son verdaderos.
- `setup_direction` es BULLISH/BEARISH.
- `choch_direction` coincide con `setup_direction`.
- N-REV-01 debe ser REVERSION, SWEEP o REBOTE; su metadata.direction debe coincidir y `mss_confirms === true`.
- Para SWEEP/REBOTE, N-REV-01 debe marcar `is_new_transition === true`.
- N-KIN-02 debe ser favorable/conditional y `>= 0.60`.
- N-VOL-01 debe ser CONFIRMACION_FUERTE o CONFIRMACION_MODERADA.
- N-RISK-01 no puede ser ADVERSE.
- `N-VOL-01.metadata.is_fakeout_risk` no puede ser true y `N-REV-SETUP-01.metadata.fakeout_blocks`, si existe, no puede ser true.
- N-MEM-01 no puede ser MEMORIA_CONFLICTIVA ni MEMORIA_AGITADA; MEMORIA_ACTIVA sí se permite.
- N-CYC-04 debe ser compatible con la dirección nueva.

La secuencia real conserva exactamente cinco pasos; no se agregan `regime_favorable` o `fakeout_ok` como flags inexistentes.

Puntuación inicial B:

```text
S_B =
  0.15 * transition
+ 0.20 * event
+ 0.20 * setup
+ 0.15 * trigger
+ 0.15 * volume
+ 0.10 * location
+ 0.05 * context
```

El setup vale 100 solo después de superar los cinco pasos. Umbrales iniciales B: candidato `>= 75`; vigilancia `>= 65`; por debajo, no candidato.

### 4.4 Resolución

- Solo A candidata: enviar continuación.
- Solo B candidata: enviar inicio nuevo.
- Ambas candidatas y misma dirección: una sola oportunidad; la fase se elige por el estado de transición.
- Ambas candidatas y direcciones opuestas: HOLD por conflicto.
- Ninguna candidata, con `FORMING_SETUP` o gatillo insuficiente: WATCH.
- Ninguna candidata: HOLD con razones y gates fallidos.

## 5. Parámetros iniciales configurables

```ts
import {
  evaluateK1TrendRadarM5,
  DEFAULT_K1_RADAR_CONFIG,
  type NeuronSnapshot,
} from './K1TrendRadarM5';

const result = evaluateK1TrendRadarM5(neuronSnapshot as NeuronSnapshot);

if (result.status === 'CANDIDATE' && result.candidate) {
  // Candidato técnico para la etapa K2.
  // result.k2References contiene las respuestas GEO originales.
}

// El informe existe también en WATCH/HOLD:
const audit = result.report;
```

Configuración inicial:

```ts
{
  continuationCandidateThreshold: 70,
  continuationWatchThreshold: 60,
  initiationCandidateThreshold: 75,
  initiationWatchThreshold: 65,
  minKin02Score: 0.60,
  riskAdversePenalty: 8,
  fakeoutRiskPenalty: 5,
  geometryCanBlockK1: false
}
```

`geometryCanBlockK1` está fijado literalmente a `false` para impedir que una configuración convierta accidentalmente GEO en un veto de K1.

## 6. Build y pruebas

Requisitos: Node.js 20+ y TypeScript 5.8+.

```bash
npm install
npm run build
npm test
```

Las pruebas usan snapshots sintéticos. Comprueban reglas y coherencia del módulo; **no** prueban rentabilidad, eficacia predictiva ni integración real con los productores físicos.

## 7. Integración pendiente

Este paquete es un núcleo K1 autocontenido. Todavía no es un reemplazo drop-in de un archivo Nexus, porque no se ha aportado aquí:

1. La firma/import real del proveedor que entrega las 21 `NeuronResponse`.
2. El tipo físico del paquete que consume K2.
3. El punto exacto de integración de K1 dentro de Capa 6.

El adaptador de integración deberá mapear los objetos reales a `NeuronSnapshot` sin cambiar `value`, `interpretation` ni `metadata`. El paquete `k2References` se entrega con las cuatro respuestas GEO intactas, pero no presupone nombres ni campos de la interfaz interna de K2.

El contrato público `Capa6TechnicalDecision` permanece intacto:

```ts
export interface Capa6TechnicalDecision {
  action: 'BUY' | 'SELL';
  symbol: 'EURUSD';
  technical_limits: {
    sl_range_pips: { min: number; max: number };
    tp_range_pips: { min: number; max: number };
    recommended_rr: number;
  };
}
```

K1 no rellena `technical_limits`: eso debe ocurrir en el flujo existente después de que K2 valide geometría.

## 8. Limitaciones conocidas antes de producción

- Los pesos de `S_A` y `S_B`, los scores categóricos internos y los umbrales 70/60 y 75/65 son parámetros iniciales de diseño, no resultados de optimización histórica.
- No se agregan ventanas temporales de sweep/CHoCH distintas de las validadas por N-REV-SETUP-01; no se inventan freshness windows para N-REV-01.
- No se infiere que el volumen de tick de un broker sea volumen institucional global.
- No existe en el inventario una neurona de calendario de noticias; K1 no predice eventos macro programados.
- El rango objetivo de 4–15 pips es un objetivo de operación, no un cálculo de K1. K2 debe estimar los pips netos, costes y RR desde las referencias geométricas.
- Antes de producción, calibrar con replay M5 EUR/USD, Bid/Ask, spread variable, comisión, deslizamiento y validación fuera de muestra.
