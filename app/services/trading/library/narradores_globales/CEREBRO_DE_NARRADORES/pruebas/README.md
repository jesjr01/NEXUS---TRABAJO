# Pruebas del Cerebro de Narradores

Las pruebas deben mantenerse separadas por agente y por contrato, con una capa final de integración.

## Secretario Global

- Reconstrucción de un evento desde su origen hasta su desenlace.
- Relación correcta de `snapshotId`, `tickKey`, vela, temporalidad, neurona y decisión.
- Detección de registros duplicados, huérfanos y datos ausentes.
- Preservación de procedencia y distinción entre C5 vivo y replay.
- Solicitud de ampliación cuando falta evidencia.
- Tolerancia a fuente ausente sin inventar datos.

## Narrador Global Principal

- Respuestas sustentadas en expedientes y trazas verificables.
- Medición causal de retrasos y duración de eventos.
- Clasificación de falsos, tardíos, oportunos, invalidados y no evaluables.
- Comparaciones de neuronas de especialidad comparable.
- Descubrimiento de combinaciones con control de muestra y validación temporal independiente.
- Diagnósticos con contraejemplos, límites y confianza.

## Integración

- Compatibilidad de contratos y versionado.
- Fallo o indisponibilidad de un agente sin afectar NEXUS operativo.
- Ninguna escritura sobre datos fuente.
- Ninguna dependencia en el pipeline C0→C8.
- Reproducibilidad de expedientes y respuestas.
