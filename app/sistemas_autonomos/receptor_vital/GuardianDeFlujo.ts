// ==============================================================================
// 🛡️ GUARDIÁN DE FLUJO DE DATOS — NEXUS SNAPSHOT ENGINE
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Controlar el acceso de escritura a la RAM de mercado
// durante el ciclo de análisis matemático del Motor Cuántico.
//
// MECÁNICA:
//   - Mantiene un Map global por símbolo. Cada entrada representa un cerrojo activo.
//   - Cuando el Motor inicia el análisis de un símbolo, cierra la puerta (cerrarPuerta).
//   - Mientras la puerta está cerrada, los endpoints de MT5 rechazan nuevos datos
//     para ese símbolo, descartándolos al vacío sin saturar la RAM.
//   - Cuando el Motor termina (con éxito, veto o error), el bloque finally abre la puerta.
//
// FILOSOFÍA: CALIDAD ANALÍTICA > VELOCIDAD ABSOLUTA
//   Este módulo no analiza datos, no toma decisiones de trading, no calcula matemáticas.
//   Es un portero ciego. Su única función es controlar quién entra y cuándo.
//
// PROHIBICIONES:
//   ✗ Este módulo NO escribe en disco.
//   ✗ Este módulo NO modifica datos de mercado.
//   ✗ Este módulo NO toma decisiones de trading.
//   ✗ NINGUNA IA puede eliminar o bypassar este módulo por iniciativa propia.
//   ✗ Solo el humano puede ordenar la modificación de este archivo.
// ==============================================================================

const g = global as any;

// Inicialización del Map global de cerrojos — sobrevive hot-reloads de Next.js
if (!g.__nexus_guardian_locks) {
  g.__nexus_guardian_locks = new Map<string, string>();
  g.__nexus_guardian_counter = 0;
}

// Referencia directa al Map global
const locks: Map<string, string> = g.__nexus_guardian_locks;

export class GuardianDeFlujo {

  // ============================================================================
  // cerrarPuerta — Activa el cerrojo para un símbolo y retorna el DATO_ID único
  // ============================================================================
  // Llamado por el MotorController justo antes de iniciar el análisis matemático.
  // Genera un DATO_ID inmutable que identifica este snapshot de mercado.
  // Si ya existe un cerrojo activo para ese símbolo, retorna el DATO_ID existente.
  // ============================================================================
  public static cerrarPuerta(symbol: string): string {
    if (locks.has(symbol)) {
      // Ya existe un cerrojo activo. Retorna el DATO_ID existente sin crear uno nuevo.
      return locks.get(symbol)!;
    }

    // Incrementar contador atómico global
    g.__nexus_guardian_counter = (g.__nexus_guardian_counter || 0) + 1;

    // Generar DATO_ID con formato: TICK-YYYYMMDD-HHMMSS-NNNNNN
    const now = new Date();
    const yyyy = now.getFullYear();
    const MM   = String(now.getMonth() + 1).padStart(2, '0');
    const dd   = String(now.getDate()).padStart(2, '0');
    const hh   = String(now.getHours()).padStart(2, '0');
    const mm   = String(now.getMinutes()).padStart(2, '0');
    const ss   = String(now.getSeconds()).padStart(2, '0');
    const nn   = String(g.__nexus_guardian_counter).padStart(6, '0');

    const datoId = `TICK-${yyyy}${MM}${dd}-${hh}${mm}${ss}-${nn}`;

    locks.set(symbol, datoId);
    return datoId;
  }

  // ============================================================================
  // abrirPuerta — Elimina el cerrojo para un símbolo
  // ============================================================================
  // Llamado por el bloque finally del MotorController al finalizar el ciclo.
  // El bloque finally garantiza que esta función se ejecute SIEMPRE, incluso
  // si el Motor falla con un error crítico. Previene bloqueos infinitos.
  // ============================================================================
  public static abrirPuerta(symbol: string): void {
    locks.delete(symbol);
  }

  // ============================================================================
  // estadoPuerta — Consulta si hay un cerrojo activo para un símbolo
  // ============================================================================
  // Llamado por los endpoints de MT5 antes de escribir en la RAM.
  // Retorna true si el Motor está analizando ese símbolo (puerta cerrada).
  // Retorna false si la puerta está abierta y se pueden recibir datos.
  // ============================================================================
  public static estadoPuerta(symbol: string): boolean {
    return locks.has(symbol);
  }

  // ============================================================================
  // getDatoId — Recupera el DATO_ID activo para un símbolo
  // ============================================================================
  // Retorna el DATO_ID si hay cerrojo activo para ese símbolo.
  // Retorna null si la puerta está abierta (no hay análisis en curso).
  // ============================================================================
  public static getDatoId(symbol: string): string | null {
    return locks.get(symbol) || null;
  }

  // ============================================================================
  // hayAlgunCerrojoActivo — Consulta si HAY CUALQUIER cerrojo activo
  // ============================================================================
  // Usado por el endpoint account-state porque el equity es global (no tiene símbolo).
  // Si cualquier mercado está siendo analizado, el equity no debe ser actualizado.
  // Retorna true si hay al menos un símbolo con cerrojo activo.
  // Retorna false si todos los símbolos tienen la puerta abierta.
  // ============================================================================
  public static hayAlgunCerrojoActivo(): boolean {
    return locks.size > 0;
  }
}
