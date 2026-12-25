# Conectores internos de Caja Negra

Responsabilidad: proporcionar al Secretario acceso controlado y trazable a las fuentes internas existentes.

## Fuentes que se deben inventariar

- Trazas operativas y snapshots de Caja Negra.
- TrendDirectionNarrator y TrendDirectionIntelligence.
- ForensicNarrator.
- K1OutcomeAnalyzer.
- NGeo05Narrator.
- NarradorLateralReader y resultados del NarradorGlobalLateral.
- PeriodPartitioner.
- Registros de neuronas, decisiones K1/K2/C7 y resultados ex post.

## Reglas de integración

- Leer y reutilizar resultados existentes; no duplicar sus cálculos.
- Mantener referencias a archivos y registros originales.
- Registrar procedencia, hora del dato, temporalidad y fuente.
- Diferenciar C5 vivo de replay o reconstrucción diagnóstica.
- No modificar los archivos fuente.
- Documentar cobertura, límites de retención y errores de lectura.

Estos conectores alimentan al Secretario. El Narrador Principal no los consulta directamente.
