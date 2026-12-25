# NEXUS QUANTUM CONTROL LAYER (NQCL)
## Sistema de Control Institucional Paralelo

Este directorio contiene los 7 sistemas de control paralelo del Nexus Market Engine.
Son sistemas INDEPENDIENTES del pipeline C0→C7. No modifican la lógica de trading.

## Estructura
- `01_walk_forward/`  — Walk-Forward Optimization
- `02_overfitting_detector/` — Detección de Sobreajuste
- `03_portfolio_risk/` — Riesgo a Nivel Portfolio
- `04_smart_execution/` — Ejecución Avanzada
- `05_telemetry/` — Telemetría y Monitoreo
- `06_auto_adaptation/` — Auto-Adaptación Controlada
- `07_meta_orchestrator/` — Meta-Orquestador Global

## Regla Fundamental
NINGÚN sistema de este directorio puede modificar directamente el pipeline.
Solo pueden leer datos, escribir en sus propios stores, y emitir señales a puntos de inyección definidos.
