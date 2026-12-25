# Secretario Global de Evidencia

## Responsabilidad exclusiva

Reunir y preparar evidencia para el Narrador Global Principal. Es el responsable de la recuperación, relación, integridad, procedencia y preparación de expedientes; no de su interpretación estratégica o diagnóstico.

## Funciones

1. Consultar conectores internos de Caja Negra.
2. Relacionar registros por identidad de evento, `snapshotId`, `tickKey`, vela, temporalidad, neurona, decisión y desenlace.
3. Preservar referencias a archivos y registros originales.
4. Detectar duplicados, registros huérfanos, campos ausentes, contradicciones y diferencias entre fuentes vivas y replay.
5. Construir expedientes por evento, neurona, período, régimen, combinación o pregunta.
6. Permitir ampliaciones bajo demanda cuando el expediente inicial no contiene suficiente detalle.
7. Declarar cobertura, límites, procedencia y datos no disponibles.

## No le corresponde

- Decidir si una neurona funciona bien o mal.
- Clasificar una combinación como superior.
- Atribuir causas de fallos.
- Recomendar cambios de umbrales, pesos o código.
- Modificar trazas originales o recalcular motores existentes.
- Depender de fuentes externas para completar el expediente interno.

## Producto de salida

Un expediente estructurado con datos, cronología, referencias originales, relaciones entre registros, muestra, cobertura, contradicciones y ausencias. No debe sustituir las fuentes originales ni esconder incertidumbre.

## Desarrollo

Primero se cerrará su contrato y se comprobará la reconstrucción reproducible de eventos completos. El Narrador Principal no se implementará antes de validar esta responsabilidad.
