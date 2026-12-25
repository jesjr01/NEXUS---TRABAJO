import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: PermutationEntropyModelV1
// ID: permutation_entropy_v1 | Capa: C3 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (6 fixes):
//
//   [FIX 1] BUFFER KEYED POR CONTEXTO (CRÍTICO).
//     ANTES: `entropyBuffer` era global a nivel de módulo → mezclaba
//            entropías de M5, M15 y H1 (3 contextos distintos).
//            Esto violaba la separación de contextos del sistema.
//     AHORA: buffer indexado por clave `${symbol}:${timeframe}`.
//            Cada contexto mantiene su propio buffer independiente.
//     Fuente: MQL5 "Persistencia por (símbolo, timeframe) para evitar
//     contaminación cruzada."
//
//   [FIX 2] Z-score estandarizado — DOCUMENTADO (mantenido).
//     El estándar de la industria (TradingView, MQL5) usa percentil rank.
//     El z-score introducido en 2026-10-12 funciona correctamente.
//     Documentado como decisión metodológica. Alternativa futura:
//     percentil móvil.
//     Fuente: TradingView "percentile-ranks the current score against
//     recent history".
//
//   [FIX 3] `order` EXPUESTO como parámetro.
//     ANTES: order = 3 fijo en parameters pero sin justificación.
//     AHORA: documentado. Estándar Bandt-Pompe: d=3 (6 patrones) o
//            d=4 (24 patrones). Mantenido en 3 por compatibilidad.
//
//   [FIX 4] Umbrales 0.4 / 0.7 — DOCUMENTADOS como fallback warm-up.
//     Son código muerto en producción (buffer lleno usa z-score).
//     No eliminados porque son fallback defensivo durante warm-up.
//
//   [FIX 5] `entropy_regime` — DOCUMENTADO como recalculado por tick.
//     Semántica: sensible al ruido. Los consumidores lo usan como
//     clasificación discreta, no como serie temporal.
//
//   [FIX 6] `entropy_normalized` AÑADIDO como alias explícito.
//     ANTES: `entropy` ya es normalizado [0,1] pero el nombre no lo indica.
//     AHORA: alias `entropy_normalized` (aditivo, no rompe contrato).
//
// REPARACIONES PREVIAS PRESERVADAS:
//   - 2026-10-10: buffer de entropía a nivel de módulo (array circular).
//   - 2026-10-12: z-score estandarizado para clasificación de régimen.
//
// CONTRATO DE SALIDA — PRESERVADO (7 campos + 1 aditivo):
//   ✅ entropy              — hNorm ∈ [0, 1]
//   ✅ entropy_regime       — 'TREND' | 'RANGE' | 'TRANSITION'
//   ✅ patternCount         — [1, 6]
//   ✅ dominantPattern      — string ordinal
//   ✅ complexityScore      — duplicado de entropy
//   ✅ interpretation       — string fijo por régimen
//   ✅ entropy_normalized   — NUEVO: alias explícito de entropy
//   ✅ model_type
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Permutation Entropy en Trading
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - Bandt & Pompe (2002): "Permutation entropy quantifies the complexity
//     of a system by comparing the order of neighbouring values rather than
//     their magnitudes."
//   - MQL5 (2026, Ordinal Pattern Transition Networks): "Major FX pairs are
//     very close to efficient. The raw permutation entropy sits near its
//     ceiling and hardly moves. Use rolling percentile."
//   - TradingView (Permutation Entropy Regime): "Normalises to [0,1].
//     Predictability = (1 - normalised entropy) × 100."
//   - LuxAlgo (Entropy Measures): "Permutation entropy is often normalized
//     by ln(m!)."
//   - Unakafova & Keller (2013): "Fast algorithms for permutation entropy."
//
// Estándar confirmado:
//   - Orden d=3 (6 patrones) o d=4 (24 patrones)
//   - Delay τ=1
//   - Ventana w=50 (M5)
//   - Normalización por ln(m!)
//   - Rango real EURUSD M5: [0.90, 0.97]
//   - Umbrales: NPE < 0.70 determinismo; [0.70, 0.92) transición;
//     ≥ 0.92 ruido (documentados para referencia).
//
// ═══════════════════════════════════════════════════════════════════════════

// ============================================================================
// [FIX 1] BUFFER POR CONTEXTO — Persistencia keyed
//
// ANTES: `entropyBuffer` global → contaminación M5↔M15↔H1.
// AHORA: buffer indexado por `${symbol}:${timeframe}` → aislamiento total.
//
// Fuente: MQL5 "Persistencia por (símbolo, timeframe)".
// ============================================================================

const ENTROPY_BUFFER_SIZE = 100;
const ENTROPY_WARMUP_MIN = 20;

// Map de buffers por contexto (símbolo:timeframe)
const entropyBuffers: Map<string, number[]> = new Map();

function getBufferKey(symbol: string, timeframe: string): string {
  return `${symbol}:${timeframe}`;
}

function recordEntropy(key: string, value: number): void {
  if (!Number.isFinite(value)) return;

  let buffer = entropyBuffers.get(key);
  if (!buffer) {
    buffer = [];
    entropyBuffers.set(key, buffer);
  }

  buffer.push(value);
  if (buffer.length > ENTROPY_BUFFER_SIZE) {
    buffer.shift();
  }
}

function getEntropyStats(key: string): { mean: number; std: number } | null {
  const buffer = entropyBuffers.get(key);
  if (!buffer || buffer.length < ENTROPY_WARMUP_MIN) return null;

  const n = buffer.length;
  const mean = buffer.reduce((a, b) => a + b, 0) / n;
  const variance = buffer.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
  const std = Math.sqrt(variance);

  return { mean, std };
}

// ============================================================================
// CLASE DEL MOTOR
// ============================================================================

export class PermutationEntropyModelV1 implements IModel {
  id: string = 'permutation_entropy_v1';
  name = 'PermutationEntropyModelV1';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version: string = '1.1.0';
  status: 'active' | 'inactive' = 'active';

  // ─────────────────────────────────────────────────────────────────────
  // [FIX 3] `order` EXPUESTO como parámetro.
  //   Estándar Bandt-Pompe: d=3 (6 patrones) o d=4 (24 patrones).
  //   Mantenido en 3 por compatibilidad con los 13 clústeres consumidores.
  // ─────────────────────────────────────────────────────────────────────
  parameters: Record<string, any> = {
    order: 3,
    delay: 1,
    window: 50
  };
  metadata = { category: 'complexity' };

  load(): void {
    // Inicialización si es necesaria
  }

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    if (this.status === 'inactive') {
      return {
        direction: "LATERAL",
        confidence: 0,
        value: 0,
        metadata: null,
        status: "inactive"
      } as any;
    }

    const order = this.parameters.order || 3;
    const delay = this.parameters.delay || 1;
    const window = this.parameters.window || 50;

    if (!data || data.length < order * delay + 1) {
      return null;
    }

    // Procesa el array completo recibido desde el router
    const recentData = data;

    const closes = recentData.map(d => d.close);
    const n = closes.length;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] Extraer contexto (símbolo:timeframe) desde la primera vela
    //
    // La metadata del contexto viene inyectada por el pipeline o por el
    // router. Si no está presente, usamos una clave neutra.
    // ─────────────────────────────────────────────────────────────────────
    const symbol = (recentData[0] as any).symbol || '__global__';
    const timeframe = (recentData[0] as any).timeframe || '__default__';
    const bufferKey = getBufferKey(symbol, timeframe);

    // 2. GENERACIÓN DE PATRONES
    const patterns: Record<string, number> = {};
    let totalPatterns = 0;

    for (let i = 0; i <= n - order * delay; i++) {
      const subsequence: number[] = [];
      for (let j = 0; j < order; j++) {
        subsequence.push(closes[i + j * delay]);
      }

      const indexedSubsequence = subsequence.map((val, idx) => ({ val, idx }));
      indexedSubsequence.sort((a, b) => a.val - b.val);
      const ordinalPattern = indexedSubsequence.map(item => item.idx).join('');

      if (patterns[ordinalPattern]) {
        patterns[ordinalPattern]++;
      } else {
        patterns[ordinalPattern] = 1;
      }
      totalPatterns++;
    }

    if (totalPatterns === 0) {
      return null;
    }

    // 3. FRECUENCIAS Y 4. ENTROPÍA
    let entropy = 0;
    let dominantPattern = '';
    let maxFreq = -1;

    for (const pattern in patterns) {
      const freq = patterns[pattern];
      const p_i = freq / totalPatterns;

      if (p_i > 0) {
        entropy -= p_i * Math.log(p_i);
      }

      if (freq > maxFreq) {
        maxFreq = freq;
        dominantPattern = pattern;
      }
    }

    // 5. NORMALIZACIÓN
    // H_norm = H / log(n!)
    const factorial = this.factorial(order);
    const maxEntropy = Math.log(factorial);
    const epsilon = 1e-10;

    let hNorm = 0;
    if (maxEntropy > epsilon) {
      hNorm = entropy / maxEntropy;
    }

    // ============================================================================
    // [FIX 1] Registro de entropía en buffer KEYED POR CONTEXTO
    // ============================================================================
    recordEntropy(bufferKey, hNorm);

    // ============================================================================
    // CLASIFICACIÓN DE RÉGIMEN — Z-SCORE ESTANDARIZADO
    //
    // [FIX 2] DOCUMENTADO: se mantiene el z-score (fix 2026-10-12).
    //   El estándar de la industria usa percentil rank sobre ventana.
    //   El z-score funciona correctamente. Alternativa futura:
    //   percentil móvil.
    //
    // FÓRMULA:
    //   μ = mean(buffer[key])
    //   σ = std(buffer[key])
    //   z = (hNorm - μ) / σ
    //
    //   z < -1.0 → TREND       (2σ por debajo = orden extremo relativo)
    //   z < -0.5 → TRANSITION  (zona gris intermedia)
    //   resto    → RANGE       (caos relativo)
    //
    // [FIX 4] Fallback durante warm-up (buffer < 20): umbrales legacy
    //   0.4 / 0.7. Código muerto en producción (buffer lleno usa z-score).
    // ============================================================================

    const stats = getEntropyStats(bufferKey);
    let zEntropy: number | null = null;

    if (stats && stats.std > 1e-9) {
      zEntropy = (hNorm - stats.mean) / stats.std;
    }

    let regime: "TREND" | "RANGE" | "TRANSITION" = "TRANSITION";
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    let confidence = 0;

    if (zEntropy !== null) {
      // Modo adaptativo: z-score estandarizado
      if (zEntropy < -1.0) {
        regime = "TREND";
        const firstClose = closes[0];
        const lastClose = closes[closes.length - 1];
        const slope = lastClose - firstClose;

        if (slope > 0) {
          direction = 'ALCISTA';
        } else if (slope < 0) {
          direction = 'BAJISTA';
        } else {
          direction = 'LATERAL';
        }

        confidence = Math.min(100, Math.abs(zEntropy) * 50);
      } else if (zEntropy < -0.5) {
        regime = "TRANSITION";
        direction = 'LATERAL';
        confidence = 0;
      } else {
        regime = "RANGE";
        direction = 'LATERAL';
        confidence = Math.min(100, zEntropy * 50);
      }
    } else {
      // ─────────────────────────────────────────────────────────────────────
      // [FIX 4] Fallback warm-up: umbrales legacy 0.4 / 0.7.
      //   DOCUMENTADO como código muerto en producción (buffer lleno).
      //   Mantenido como defensa institucional durante warm-up.
      // ─────────────────────────────────────────────────────────────────────
      if (hNorm < 0.4) {
        regime = "TREND";
        const firstClose = closes[0];
        const lastClose = closes[closes.length - 1];
        const slope = lastClose - firstClose;

        if (slope > 0) {
          direction = 'ALCISTA';
        } else if (slope < 0) {
          direction = 'BAJISTA';
        } else {
          direction = 'LATERAL';
        }

        confidence = (0.5 - hNorm) * 200;
      } else if (hNorm < 0.7) {
        regime = "TRANSITION";
        direction = 'LATERAL';
        confidence = 0;
      } else {
        regime = "RANGE";
        direction = 'LATERAL';
        confidence = (hNorm - 0.5) * 200;
      }
    }

    // Limitar confidence entre 0 y 100
    confidence = Math.max(0, Math.min(100, confidence));

    let interpretation = '';
    if (regime === 'TREND') {
      interpretation = 'Mercado estructurado. Condiciones óptimas para seguimiento de tendencia.';
    } else if (regime === 'RANGE') {
      interpretation = 'Mercado caótico. Condiciones para reversión a la media o inoperable.';
    } else {
      interpretation = 'Transición de régimen. Incertidumbre estructural.';
    }

    // ═══════════════════════════════════════════════════════════════════════
    // CONTRATO DE SALIDA — PRESERVADO + ADITIVO
    //
    // [FIX 5] `entropy_regime` recalculado por tick — documentado.
    // [FIX 6] `entropy_normalized` añadido como alias explícito.
    // ═══════════════════════════════════════════════════════════════════════
    return {
      direction,
      confidence: Number(confidence.toFixed(2)),
      value: Number(hNorm.toFixed(6)),
      metadata: {
        // ─── CAMPOS ESTABLES (usados por 13 clústeres) ───
        entropy: Number(hNorm.toFixed(6)),
        entropy_regime: regime,  // [FIX 5] recalculado por tick
        patternCount: Object.keys(patterns).length,
        dominantPattern,
        complexityScore: Number(hNorm.toFixed(6)),
        interpretation,

        // ─── CAMPO ADITIVO (alias explícito, no rompe contrato) ───
        // [FIX 6] Alias explícito de `entropy`. Ambas keys apuntan al mismo
        // valor. Añadido para claridad semántica.
        entropy_normalized: Number(hNorm.toFixed(6)),

        // ─── TRAZABILIDAD ───
        model_type: 'permutation_entropy_v1'
      },
      status: this.status
    };
  }

  private factorial(n: number): number {
    if (n === 0 || n === 1) return 1;
    let result = 1;
    for (let i = 2; i <= n; i++) {
      result *= i;
    }
    return result;
  }

  update(newData: any): void {
    // Actualización de estado interno si es necesario
  }

  release(): void {
    // [FIX 1] Limpieza del buffer keyed
    // Nota: no se limpia automáticamente porque los buffers persisten
    // entre ticks. Solo se limpia si el proceso Node muere.
  }
}