# Notas para integrar en Nexus

Este artefacto no modifica archivos del proyecto del usuario ni afirma estar integrado.

## Punto de integración esperado

1. El orquestador existente obtiene las 21 respuestas de neuronas para EUR/USD M5.
2. Un adaptador de borde mapea los nombres reales y conserva cada `value`, `interpretation` y `metadata`.
3. Se llama `evaluateK1TrendRadarM5(snapshot)`.
4. `CANDIDATE`: el sistema superior entrega dirección, fase, mecanismo, score y `k2References` al adaptador físico de K2.
5. `WATCH`/`HOLD`: se conserva `report`; no se crea una decisión BUY/SELL.
6. K2 consume N-GEO-01/02/03/04 y aplica su contrato real. K1 no calcula `technical_limits`.
7. La capa ya existente sigue siendo responsable de producir el contrato público `Capa6TechnicalDecision` sin modificarlo.

## No conectar hasta confirmar

- Import físico de `NeuronResponse` y envelope real.
- Tipos y nulabilidad exactos devueltos en ejecución por las 21 neuronas.
- Interfaz física de K2 y campos que necesita recibir.
- Comportamiento real del campo `htf` dentro de N-REV-SETUP-01.
- Si `N-TREND-01.metadata.m5_direction` puede estar indefinida en alguno de los ocho estados.

## Qué no hace K1

No calcula SL, TP, RR, lotaje, riesgo monetario, no abre/cierra órdenes y no cambia la dirección operacional M5 por M15/H1.
