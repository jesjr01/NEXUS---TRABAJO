# Conectores externos — Futura ampliación

Esta carpeta queda reservada para integraciones futuras con información externa cuando una pregunta de investigación demuestre que resulta necesaria.

Ejemplos posibles: calendario macroeconómico, publicaciones económicas, noticias relevantes o datos adicionales de sesión/mercado.

## Aislamiento obligatorio

- Cada proveedor tendrá un adaptador independiente y un contrato propio.
- Cada dato conservará proveedor, identificador, hora de publicación, hora del evento, hora de consulta y zona horaria cuando corresponda.
- Debe distinguirse cuándo la información estuvo realmente disponible; no se utilizará una publicación posterior para explicar una decisión pasada.
- El conector entrega datos al Secretario; nunca se conecta directamente al Narrador Principal.
- El análisis de Caja Negra debe continuar funcionando si un proveedor no está disponible.
- No agregar conectores sin una pregunta analítica concreta que justifique su costo y mantenimiento.

No se implementa ninguna conexión externa en esta fase.
