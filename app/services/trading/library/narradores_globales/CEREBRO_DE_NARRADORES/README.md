# CEREBRO DE NARRADORES

**Ubicación:** `app/services/trading/library/narradores_globales/CEREBRO_DE_NARRADORES/`  
**Estado:** estructura documental inicial; no contiene todavía agentes de ejecución.

## Propósito

Construir una inteligencia observacional separada de la ruta operativa de NEXUS. Su trabajo es convertir la evidencia distribuida de Caja Negra en expedientes consultables, respuestas diagnósticas, descubrimiento de problemas y propuestas de mejora verificables.

La arquitectura tiene dos agentes con responsabilidades distintas y orden obligatorio:

1. **Secretario Global de Evidencia:** reúne, relaciona, verifica y prepara la información.
2. **Narrador Global Principal:** analiza los expedientes, responde preguntas, descubre problemas, compara combinaciones y propone mejoras respaldadas.

El Secretario debe construirse y validarse antes de implementar el Narrador Principal.

## Estructura

```text
CEREBRO_DE_NARRADORES/
├── README.md
├── secretario_global/
├── narrador_global_principal/
├── contratos/
├── conectores/
│   ├── caja_negra/
│   └── externas/
├── persistencia/
└── pruebas/
```

## Flujo de responsabilidad

```text
Fuentes internas de Caja Negra
          |
          v
Conectores / lectores de fuentes
          |
          v
SECRETARIO GLOBAL DE EVIDENCIA
  - recupera y relaciona
  - verifica procedencia y cronología
  - detecta huecos y duplicados
  - prepara expedientes
          |
          v
Contrato de expediente
          |
          v
NARRADOR GLOBAL PRINCIPAL
  - responde preguntas
  - diagnostica problemas
  - compara neuronas y combinaciones
  - propone mejoras y validaciones
          |
          v
Resultados para revisión de ingeniería
```

Los conectores externos son futuros e independientes. Cuando existan, entregarán datos al Secretario mediante los contratos correspondientes; no se conectarán directamente al Narrador.

## Límites obligatorios

- No es una nueva capa del pipeline C0→C8.
- No modifica motores, clusters, orquestadores, neuronas, C6, C7 ni C8.
- No modifica ni reescribe trazas originales de Caja Negra.
- No duplica cálculos que ya producen los narradores y analizadores especializados.
- No convierte inferencias en hechos ni usa información futura como si estuviera disponible en el instante del evento.
- La ausencia o fallo de un agente o conector no puede bloquear NEXUS ni alterar decisiones de trading.
- Cada agente tiene contrato, pruebas, persistencia y responsabilidad separados.

## Relación con narradores existentes

La carpeta hermana `../lateralidad/` permanece intacta e independiente. El Cerebro puede consumir sus resultados como fuente especializada, pero no la absorbe ni la reemplaza. También reutiliza, mediante lectores y contratos, la evidencia de TrendDirectionNarrator, TrendDirectionIntelligence, ForensicNarrator, K1OutcomeAnalyzer, NGeo05Narrator, NarradorLateralReader y PeriodPartitioner.

## Orden de implementación

1. Cerrar contratos de entrada y salida del Secretario.
2. Implementar conectores internos de Caja Negra y el Secretario.
3. Validar expedientes completos, cronología, identidad y procedencia.
4. Cerrar el contrato de entrada del Narrador Principal.
5. Implementar y probar el Narrador Principal.
6. Incorporar conectores externos solo cuando una necesidad analítica concreta lo justifique.

**Importante:** esta carpeta establece la arquitectura y la organización documental. No declara implementados los agentes ni autoriza cambios en el sistema operativo de trading.
