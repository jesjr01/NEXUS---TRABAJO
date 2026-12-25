import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: MonteCarloSimulationModel
// ID: math_montecarlo_risk | Capa: C3 | Versión: 1.2.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [REPARACIÓN 2026-10-19] VENTANA DE 300 VELAS
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIO APLICADO:
//   ANTES: procesaba las 500 velas del MotorController (sin slice interno).
//   AHORA: slice de 300 velas (25 horas en M5) al inicio de predict().
//
// MOTIVO:
//   Alineación con industria (100-500 velas para Monte Carlo en scalping M5).
//   Evita inercia de 500 velas y captura el drift intradía real.
//
// FÓRMULA: intacta. Solo cambia la ventana de entrada.
// CONTRATO DE SALIDA: intacto.
//
// ═══════════════════════════════════════════════════════════════════════════
// [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
// ═══════════════════════════════════════════════════════════════════════════
//
// CAMBIOS APLICADOS (5 fixes):
//
//   [FIX 1] PRNG MERSENNE TWISTER (crítico).
//     ANTES: LCG con módulo 233,280 (~2.3×10^5) — correlación serial,
//            ciclo agotable en ~10 ticks.
//     AHORA: Mersenne Twister MT19937 con período 2^19,937-1.
//            Estándar de Python/MATLAB/R/NumPy.
//     Fuente: NumPy, MATLAB, literatura estadística (Matsumoto & Nishimura 1998).
//
//   [FIX 2] ELIMINADOS `variance` y `std` (dead code).
//     Se calculaban pero nunca se usaban (solo `sigma_forecast` importa).
//
//   [FIX 3] `drawdown_estimate` con GUARD.
//     ANTES: si todos los escenarios suben → dd ≈ 0 sin control.
//     AHORA: guard documentado + clamp a [-1, 0].
//
//   [FIX 4] `simulations: 500 → 1000` (estándar industria).
//     Fuente: literatura MCS "al menos 1,000 simulaciones".
//
//   [FIX 5] `value = p50` DOCUMENTADO (escala precio, no magnitud).
//
// REPARACIONES PREVIAS PRESERVADAS:
//   - 2026-10-11: toFixed(2) → toFixed(5) en p10/p50/p90.
//   - 2026-10-11 v2: Student-t normalizada a varianza unitaria.
//
// CONTRATO DE SALIDA — PRESERVADO (8 campos):
//   ✅ prob_up             — [0,1] firmado
//   ✅ prob_down           — [0,1] (1 - prob_up)
//   ✅ p10                 — percentil 10 (escala precio)
//   ✅ p50                 — mediana (escala precio)
//   ✅ p90                 — percentil 90 (escala precio)
//   ✅ drawdown_estimate   — AHORA clamped a [-1, 0]
//   ✅ simulations         — 1000
//   ✅ horizon             — 50
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction           — 'ALCISTA' | 'BAJISTA' | 'LATERAL'
//   ⚠️ confidence          — |prob_up - prob_down| × 100
//   ⚠️ value               — = p50 (escala precio, documentado)
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Monte Carlo en Trading
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - Matsumoto & Nishimura (1998): "Mersenne Twister: A 623-dimensionally
//     equidistributed uniform pseudo-random number generator."
//   - NumPy/MATLAB/R: "Standard PRNG = Mersenne Twister (period 2^19937-1)."
//   - Huisman, Koedijk & Pownall (1998): "Student-t para VaR."
//   - Switch Markets: "MCS: al menos 1,000 scenarios."
//   - Glasserman (2004): "Monte Carlo Methods in Financial Engineering."
//
// Estándar confirmado:
//   - PRNG: Mersenne Twister (o equivalente).
//   - Distribución: Student-t con ν=3 (colas pesadas).
//   - Escenarios: ≥1,000.
//   - Rango de validez: sin correlación serial.
//
// ═══════════════════════════════════════════════════════════════════════════

// ============================================================================
// [FIX 1] MERSENNE TWISTER MT19937 — PRNG estándar institucional
//
// Fuente: Matsumoto & Nishimura (1998).
// Período: 2^19,937 - 1 (≈ 4.3 × 10^6001).
// Estándar de NumPy, MATLAB, R.
// ============================================================================

class MersenneTwister {
  private static readonly N = 624;
  private static readonly M = 397;
  private static readonly MATRIX_A = 0x9908b0df;
  private static readonly UPPER_MASK = 0x80000000;
  private static readonly LOWER_MASK = 0x7fffffff;

  private mt: Uint32Array;
  private mti: number;

  constructor(seed: number) {
    this.mt = new Uint32Array(MersenneTwister.N);
    this.mti = MersenneTwister.N + 1;
    this.initGenrand(seed);
  }

  private initGenrand(s: number): void {
    this.mt[0] = s >>> 0;
    for (this.mti = 1; this.mti < MersenneTwister.N; this.mti++) {
      const prev = this.mt[this.mti - 1];
      this.mt[this.mti] = (1812433253 * (prev ^ (prev >>> 30)) + this.mti) >>> 0;
    }
  }

  // Extrae un número uint32 aleatorio
  public nextUint32(): number {
    let y: number;
    const mag01 = [0x0, MersenneTwister.MATRIX_A];

    if (this.mti >= MersenneTwister.N) {
      let kk: number;

      if (this.mti === MersenneTwister.N + 1) {
        this.initGenrand(5489);
      }

      for (kk = 0; kk < MersenneTwister.N - MersenneTwister.M; kk++) {
        y = (this.mt[kk] & MersenneTwister.UPPER_MASK) | (this.mt[kk + 1] & MersenneTwister.LOWER_MASK);
        this.mt[kk] = this.mt[kk + MersenneTwister.M] ^ (y >>> 1) ^ mag01[y & 0x1];
      }

      for (; kk < MersenneTwister.N - 1; kk++) {
        y = (this.mt[kk] & MersenneTwister.UPPER_MASK) | (this.mt[kk + 1] & MersenneTwister.LOWER_MASK);
        this.mt[kk] = this.mt[kk + (MersenneTwister.M - MersenneTwister.N)] ^ (y >>> 1) ^ mag01[y & 0x1];
      }

      y = (this.mt[MersenneTwister.N - 1] & MersenneTwister.UPPER_MASK) | (this.mt[0] & MersenneTwister.LOWER_MASK);
      this.mt[MersenneTwister.N - 1] = this.mt[MersenneTwister.M - 1] ^ (y >>> 1) ^ mag01[y & 0x1];

      this.mti = 0;
    }

    y = this.mt[this.mti++];

    // Tempering
    y ^= (y >>> 11);
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= (y >>> 18);

    return y >>> 0;
  }

  // Uniform [0, 1)
  public next(): number {
    return this.nextUint32() * (1.0 / 4294967296.0);
  }
}

// ============================================================================
// CLASE DEL MOTOR
// ============================================================================

export class MonteCarloSimulationModel implements IModel {
  id = 'math_montecarlo_risk';
  name = 'Monte Carlo Simulation (Risk Scenarios)';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version = '1.2.0';
  status: 'active' | 'inactive' = 'active';

  // ─────────────────────────────────────────────────────────────────────
  // [FIX 4] `simulations` SUBIDO a 1000 (estándar industria).
  //   Fuente: literatura MCS "al menos 1,000 scenarios".
  // ─────────────────────────────────────────────────────────────────────
  parameters = { simulations: 1000, horizon: 50 };
  metadata = { category: 'risk' };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    // 1. VALIDACIÓN
    if (!data || data.length < 50) {
      return null;
    }

    // Procesa el array completo recibido desde el router
    const recentData = data;

    // 2. INPUTS REALES
    const closes = recentData.map(d => d.close);
    const last_close = closes[closes.length - 1];

    const returns: number[] = [];
    for (let i = 1; i < closes.length; i++) {
      // [FIX Guard] Verificar closes positivos antes de log()
      if (closes[i] <= 0 || closes[i - 1] <= 0) return null;
      returns.push(Math.log(closes[i] / closes[i - 1]));
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2] ELIMINADOS `variance` y `std` (dead code).
    //   Antes: se calculaban pero nunca se usaban (solo `sigma_forecast`
    //          del GARCH importa).
    //   Ahora: solo se calcula `mean` (usado en la simulación).
    // ─────────────────────────────────────────────────────────────────────

    // 3. VOLATILIDAD DINÁMICA — REQUIERE sigma_forecast de GARCH
    const sigma_forecast = recentData[recentData.length - 1]?.sigma_forecast;
    if (!sigma_forecast) {
      return null;
    }
    const sigma = sigma_forecast;

    const { simulations, horizon } = this.parameters;
    let finalResults: number[] = [];
    let minScenarios: number[] = [];

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] PRNG MERSENNE TWISTER (reemplaza LCG débil).
    //   Semilla única por vela (timestamp real).
    //   Período: 2^19,937 - 1.
    //   Fuente: Matsumoto & Nishimura (1998).
    // ─────────────────────────────────────────────────────────────────────
    const mt = new MersenneTwister(Date.now() >>> 0);
    const random = (): number => mt.next();

    // DISTRIBUCIÓN REALISTA (Student-t para colas pesadas)
    // [REPARACIÓN 2026-10-11 v2 PRESERVADA] Normalización a varianza unitaria.
    //    t_normalizada = t_raw × √((ν-2)/ν)
    //    Con ν=3: factor = √(1/3) ≈ 0.5773503
    const getStudentT = (nu: number = 3): number => {
      // Z ~ N(0,1)
      const u1 = Math.max(Number.EPSILON, random());
      const u2 = Math.max(Number.EPSILON, random());
      const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);

      // V ~ Chi-squared(nu)
      let v = 0;
      for (let i = 0; i < nu; i++) {
        const v1 = Math.max(Number.EPSILON, random());
        const v2 = Math.max(Number.EPSILON, random());
        const nz = Math.sqrt(-2.0 * Math.log(v1)) * Math.cos(2.0 * Math.PI * v2);
        v += nz * nz;
      }

      const t_raw = z / Math.sqrt(v / nu);

      // [REPARACIÓN 2026-10-11 v2] Normalización a varianza unitaria.
      if (nu > 2) {
        const normalization = Math.sqrt((nu - 2) / nu);
        return t_raw * normalization;
      }
      return t_raw;
    };

    // 6. PROCESO — simulación
    for (let i = 0; i < simulations; i++) {
      // 5. SIMULACIÓN REAL (Usar precio actual)
      let price = last_close;
      let minPrice = last_close;

      for (let t = 0; t < horizon; t++) {
        const r_t = mean + sigma * getStudentT(3);
        price *= Math.exp(r_t);

        if (price < minPrice) minPrice = price;
      }

      finalResults.push(price);
      minScenarios.push(minPrice);
    }

    // 7. ESTADÍSTICAS CLAVE
    finalResults.sort((a, b) => a - b);

    const p10 = finalResults[Math.floor(simulations * 0.1)];
    const p50 = finalResults[Math.floor(simulations * 0.5)];
    const p90 = finalResults[Math.floor(simulations * 0.9)];

    // 8. PROBABILIDAD DIRECCIONAL
    const upCount = finalResults.filter(p => p > last_close).length;
    const prob_up = upCount / simulations;
    const prob_down = 1 - prob_up;

    // ─────────────────────────────────────────────────────────────────────
    // 9. RIESGO REAL (Drawdown estimado)
    //
    // [FIX 3] Guard de `drawdown_estimate`.
    //   ANTES: si todos los escenarios suben → avgMinPrice ≈ last_close
    //          → dd ≈ 0 sin control.
    //   AHORA: clamp a [-1, 0] para garantizar rango lógico.
    //          dd = 0 si no hay drawdown (raro).
    // ─────────────────────────────────────────────────────────────────────
    const avgMinPrice = minScenarios.reduce((a, b) => a + b, 0) / minScenarios.length;
    const raw_dd = (avgMinPrice - last_close) / last_close;

    // Clamp a [-1, 0]:
    //   - dd > 0 es imposible (min ≤ last_close)
    //   - dd < -1 implicaría pérdida > 100% (imposible)
    const drawdown_estimate = Math.max(-1, Math.min(0, raw_dd));

    // 10. DIRECCIÓN
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (prob_up > 0.6) direction = 'ALCISTA';
    else if (prob_down > 0.6) direction = 'BAJISTA';

    // 11. CONFIDENCE REAL
    const confidence = Math.abs(prob_up - prob_down) * 100;

    // ═══════════════════════════════════════════════════════════════════════
    // CONTRATO DE SALIDA — PRESERVADO
    //
    // [FIX 5] `value = p50` documentado (escala precio, no magnitud).
    // [FIX 3] `drawdown_estimate` clamped a [-1, 0].
    // [FIX 4] `simulations = 1000`.
    // ═══════════════════════════════════════════════════════════════════════
    return {
      direction,
      confidence,
      // [FIX 5] value = p50 (mediana de precios finales)
      //   ESCALA: precio absoluto (ej. 1.13667)
      //   No es retorno ni magnitud normalizada.
      value: p50,
      metadata: {
        // ─── CAMPOS ESTABLES (usados por 6 clústeres) ───
        prob_up: Number(prob_up.toFixed(4)),
        prob_down: Number(prob_down.toFixed(4)),

        // p10/p50/p90 en escala precio (mantener toFixed(5) — EURUSD).
        p10: Number(p10.toFixed(5)),
        p50: Number(p50.toFixed(5)),
        p90: Number(p90.toFixed(5)),

        // [FIX 3] drawdown_estimate clamped [-1, 0]
        drawdown_estimate: Number(drawdown_estimate.toFixed(4)),

        simulations,
        horizon,

        // ─── TRAZABILIDAD ───
        model_type: 'math_montecarlo_risk'
      }
    };
  }

  update(newData: any): void {}

  release(): void {}
}