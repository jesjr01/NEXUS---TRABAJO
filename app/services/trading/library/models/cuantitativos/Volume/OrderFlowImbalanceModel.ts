import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: OrderFlowImbalanceModel
// ID: math_orderflow_imbalance | Capa: C3 | Versión: 1.1.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [REPARACIÓN 2026-11-27] HONESTIDAD SEMÁNTICA + BUGs W, X
// ═══════════════════════════════════════════════════════════════════════════
//
// Reparaciones previas (2026-11-27) — Claims 1, 2, 3, 4 + BUG T, U, V:
//   - smart_money_signal documentado como patrón de mecha (NO CVD).
//   - imbalance_z_score documentado como per-candle (NO agregado).
//   - accumulation_flag / distribution_flag documentados como cambio de presión.
//   - FIX 5 (clamp) corregido: redundante por desigualdad triangular.
//   - Validación de volume en TODAS las velas (BUG T).
//   - Contradicción smart_money vs imbalance documentada (BUG U).
//   - Mezcla de escalas en consistencia documentada (BUG V).
//
// Reparaciones actuales (2026-11-27 segunda pasada) — BUGs W, X:
//
//   [BUG W] confidence = NaN cuando avgVolume = 0.
//     Estado degenerado (todas las velas con volumen 0) produce 0/0 en
//     volRelativo → NaN propaga a confidence. Abortar con null (no fabricar
//     volRelativo = 0, violaría INV-1 de SISTEMA.md Parte 2.5.4).
//     Fuente: auditoría matemática 2026-11-27.
//
//   [BUG X] Velas neutras contaban como consistencia direccional.
//     Cuando currentSign = 0 (imbalance agregado neutro), Math.sign(0) === 
//     Math.sign(0) hacía que todas las velas neutras se contaran como
//     "consistentes". Resultado: confidence = 45 en mercado sin dirección.
//     Ahora: currentSign === 0 → consistencia = 0 explícitamente.
//     Fuente: auditoría matemática 2026-11-27.
//
//   [DEFENSA] Guard final `Number.isFinite(confidence)` antes del return.
//     Redundante con Fix W, pero sigue patrón "fail hard, deliberately".
//
// CONTRATO DE SALIDA — PRESERVADO + 5 ADITIVOS:
//
//   ✅ imbalance                    — [-1, +1] firmado (clamp defensivo)
//   ✅ buy_pressure                 — sin normalizar (preservado)
//   ✅ sell_pressure                — sin normalizar (preservado)
//   ✅ accumulation_flag            — ⚠️ Mide cambio de presión, NO acumulación
//   ✅ distribution_flag            — ⚠️ Mide cambio de presión, NO distribución
//   ✅ exhaustion_flag              — Volumen alto + rango comprimido
//   ✅ smart_money_signal           — ⚠️ Patrón de mecha, NO es CVD
//   ➕ buy_pressure_normalized      — NUEVO
//   ➕ sell_pressure_normalized     — NUEVO
//   ➕ imbalance_z_score            — ⚠️ Per-candle, NO agregado
//   ➕ hidden_buy_ratio             — Proporción de velas con mecha compradora
//   ➕ hidden_sell_ratio            — Proporción de velas con mecha vendedora
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction                    — umbral ±0.2 (mantenido por compat)
//   ⚠️ confidence                   — pesos documentados, no ortogonales,
//                                     guard de finitud aplicado
//   ⚠️ value                        — = imbalance
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO — Lo que SÍ y lo que NO mide este motor (honesto)
// ═══════════════════════════════════════════════════════════════════════════
//
// LO QUE SÍ MIDE:
//   - Presión de cuerpo por vela: volume × |close-open|/range.
//   - Contribución de mechas: volume × (wick/range) cuando wick > body × 2.
//   - Imbalance agregado: (buy_pressure - sell_pressure) / total_pressure.
//   - Proporción de velas con patrón de mecha dominante.
//   - Flags de cambio de presión (no acumulación real).
//
// LO QUE NO MIDE (a pesar de nombres heredados):
//   - Dinero institucional real (MT5 no lo entrega).
//   - CVD (Cumulative Volume Delta).
//   - Profundidad de mercado ni libro de órdenes.
//   - Acumulación / distribución reales.
//
// USO CORRECTO EN NEXUS:
//   - Filtro auxiliar de fricción y actividad de ticks del proveedor.
//   - Confirmación direccional per-candle (NO institucional).
//   - NUNCA como condición absoluta ni como detector de participantes.
//   Fuente: PDF Nexus EUR/USD, Sección 8, pág. 13.
//
// ═══════════════════════════════════════════════════════════════════════════

export class OrderFlowImbalanceModel implements IModel {
  id = 'math_orderflow_imbalance';
  name = 'Order Flow / Volume Imbalance';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Volume';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  parameters = { imbalanceThreshold: 0.2 };
  metadata = { category: 'volume' };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    // 🔒 SECURITY GUARD CENTRALIZADO
    validateModelCategory(this);

    // 1. VALIDACIÓN BÁSICA
    if (!data || data.length < 20) {
      return null;
    }

    // ─────────────────────────────────────────────────────────────────────
    // [BUG T REPARADO 2026-11-27] Validación de volume en TODAS las velas.
    // ─────────────────────────────────────────────────────────────────────
    for (let i = 0; i < data.length; i++) {
      const v = data[i]?.volume;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
        return null;
      }
    }

    let buy_pressure = 0;
    let sell_pressure = 0;
    let total_range_movement = 0;
    let total_volume = 0;

    const lastVelos = data;
    const imbalances: number[] = [];
    let smart_money_signal = 'NEUTRAL';

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2 — DOCUMENTADO 2026-11-27] CONTADOR DE PATRÓN DE MECHA (NO CVD).
    // ─────────────────────────────────────────────────────────────────────
    let hiddenBuyCount = 0;
    let hiddenSellCount = 0;

    for (let i = 0; i < lastVelos.length; i++) {
      const candle = lastVelos[i];
      const { open, high, low, close, volume } = candle;

      const range = high - low || 1e-10;
      const body = Math.abs(close - open);
      const upper_wick = high - Math.max(open, close);
      const lower_wick = Math.min(open, close) - low;

      total_range_movement += range;
      total_volume += volume;

      const bodyRatio = body / range;
      const bodyStrength = bodyRatio;

      let candle_buy_p = 0;
      let candle_sell_p = 0;

      if (close > open) {
        candle_buy_p = volume * bodyStrength;
        buy_pressure += candle_buy_p;
      } else if (close < open) {
        candle_sell_p = volume * bodyStrength;
        sell_pressure += candle_sell_p;
      }

      // WICK ANALYSIS — patrones de mecha (NO CVD, NO institucional)
      if (upper_wick > body * 2 && close < open) {
        sell_pressure += volume * (upper_wick / range);
        hiddenSellCount++;
      }

      if (lower_wick > body * 2 && close > open) {
        buy_pressure += volume * (lower_wick / range);
        hiddenBuyCount++;
      }

      const current_total = candle_buy_p + candle_sell_p || 1e-10;
      imbalances.push((candle_buy_p - candle_sell_p) / current_total);
    }

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 2 — DOCUMENTADO 2026-11-27] SMART MONEY SIGNAL = patrón de mecha.
    // ⚠️ BUG U DOCUMENTADO: puede contradecir `imbalance`. Tratar como
    //    señales independientes, no como confirmación mutua.
    // ⚠️ NO es CVD.
    // ─────────────────────────────────────────────────────────────────────
    if (hiddenBuyCount > hiddenSellCount) {
      smart_money_signal = 'HIDDEN_BUY_PRESSURE';
    } else if (hiddenSellCount > hiddenBuyCount) {
      smart_money_signal = 'HIDDEN_SELL_PRESSURE';
    } else {
      smart_money_signal = 'NEUTRAL';
    }

    const hidden_buy_ratio = hiddenBuyCount / lastVelos.length;
    const hidden_sell_ratio = hiddenSellCount / lastVelos.length;

    const total_pressure = buy_pressure + sell_pressure || 1e-10;

    const rawImbalance = (buy_pressure - sell_pressure) / total_pressure;

    // [FIX 5 — CORREGIDO 2026-11-27] Clamp defensivo (redundante HOY).
    const imbalance = Math.max(-1, Math.min(1, rawImbalance));

    // [FIX 1] Presiones NORMALIZADAS (aditivas)
    const buy_pressure_normalized = buy_pressure / total_pressure;
    const sell_pressure_normalized = sell_pressure / total_pressure;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 6] GUARD de longitud para prevImbalance
    // ─────────────────────────────────────────────────────────────────────
    const prevImbalanceSlice = imbalances.slice(-5, -1);
    const prevImbalance = prevImbalanceSlice.length > 0
      ? prevImbalanceSlice.reduce((a, b) => a + b, 0) / prevImbalanceSlice.length
      : 0;

    const currentImbalance = imbalances[imbalances.length - 1];

    const avgVolume = lastVelos.length > 0 ? total_volume / lastVelos.length : 0;
    const lastVolume = lastVelos[lastVelos.length - 1].volume;

    // ⚠️ Mide cambio de presión, NO acumulación/distribución real.
    const accumulation_flag = currentImbalance > prevImbalance && lastVolume > avgVolume;
    const distribution_flag = currentImbalance < prevImbalance && lastVolume > avgVolume;

    // 8. DETECCIÓN DE AGOTAMIENTO
    const avgRange = lastVelos.length > 0 ? total_range_movement / lastVelos.length : 0;
    const lastRange = lastVelos[lastVelos.length - 1].high - lastVelos[lastVelos.length - 1].low;
    const exhaustion_flag = lastVolume > avgVolume * 1.5 && lastRange < avgRange * 0.5;

    // 9. DIRECCIÓN (umbral heurístico 0.2)
    const threshold = this.parameters.imbalanceThreshold || 0.2;
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';

    if (imbalance > threshold) direction = 'ALCISTA';
    else if (imbalance < -threshold) direction = 'BAJISTA';

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4 — CORREGIDO 2026-11-27] IMBALANCE Z-SCORE (per-candle).
    // ⚠️ NO es z-score del imbalance agregado. Documentado.
    // ─────────────────────────────────────────────────────────────────────
    const imbalanceMean = imbalances.reduce((a, b) => a + b, 0) / imbalances.length;
    const imbalanceVariance = imbalances.reduce((acc, v) => acc + Math.pow(v - imbalanceMean, 2), 0) / imbalances.length;
    const imbalanceStd = Math.sqrt(imbalanceVariance);
    const imbalance_z_score = imbalanceStd > 1e-9
      ? (currentImbalance - imbalanceMean) / imbalanceStd
      : 0;

    // ─────────────────────────────────────────────────────────────────────
    // 10. CONFIDENCE — [FIX 7] Pesos DOCUMENTADOS
    //
    // ⚠️ LIMITACIÓN: `magnitud` y `consistencia` están CORRELACIONADAS.
    //    Pesos suman 1.0 pero asumen independencia que NO se cumple.
    // ⚠️ BUG V DOCUMENTADO: `consistencia` mezcla escalas semánticas
    //    (imbalance agregado vs signos per-candle).
    // ─────────────────────────────────────────────────────────────────────
    const magnitud = Math.abs(imbalance);

    // ─────────────────────────────────────────────────────────────────────
    // [BUG X REPARADO 2026-11-27] Si currentSign = 0 (imbalance agregado
    // neutro), no hay dirección que confirmar. Retornar 0 explícitamente.
    //
    // ANTES: Math.sign(0) === Math.sign(0) contaba todas las velas neutras
    //        como "consistentes" → consistencia = 1.0 → confidence inflado
    //        artificialmente (ejemplo: 5 dojis → confidence = 45).
    // AHORA: currentSign === 0 → consistencia = 0.
    //        Ejemplo corregido: 5 dojis → confidence = 15 (solo volumen).
    // Fuente: auditoría matemática 2026-11-27.
    // ─────────────────────────────────────────────────────────────────────
    const currentSign = Math.sign(imbalance);
    const consistencia = currentSign === 0
      ? 0
      : imbalances.slice(-5).filter(imb => Math.sign(imb) === currentSign).length / 5;

    // ─────────────────────────────────────────────────────────────────────
    // [BUG W REPARADO 2026-11-27] Guard de avgVolume > 0.
    //
    // Si todas las velas tienen volumen 0, avgVolume = 0 → volRelativo =
    // 0/0 = NaN → confidence = NaN propagado al output.
    // Estado degenerado (feed congelado o volumen no reportado).
    // Abortar con null (no fabricar volRelativo = 0; violaría INV-1).
    // Fuente: auditoría matemática 2026-11-27.
    // ─────────────────────────────────────────────────────────────────────
    if (avgVolume <= 0) {
      return null;
    }

    const volRelativo = Math.min(1, lastVolume / (avgVolume * 2));

    const confidence = Math.min(100, (magnitud * 0.4 + consistencia * 0.3 + volRelativo * 0.3) * 100);

    // ─────────────────────────────────────────────────────────────────────
    // [DEFENSA ADICIONAL 2026-11-27] Redundante con Fix W. Sigue patrón
    // "fail hard, deliberately". Si algún path futuro produce NaN, no se
    // propaga al consumidor.
    // ─────────────────────────────────────────────────────────────────────
    if (!Number.isFinite(confidence)) {
      return null;
    }

    // 11. OUTPUT (contrato intacto)
    return {
      direction,
      confidence,
      value: imbalance,
      metadata: {
        // ─── CAMPOS ESTABLES ───
        imbalance: Number(imbalance.toFixed(4)),
        buy_pressure: Number(buy_pressure.toFixed(2)),
        sell_pressure: Number(sell_pressure.toFixed(2)),
        // ⚠️ Cambio de presión (última vela vs promedio 4 previas)
        accumulation_flag,
        // ⚠️ Cambio de presión
        distribution_flag,
        exhaustion_flag,
        // ⚠️ Patrón de mecha (wick > body × 2), NO CVD, NO institucional
        smart_money_signal,

        // ─── CAMPOS ADITIVOS ───
        buy_pressure_normalized: Number(buy_pressure_normalized.toFixed(4)),
        sell_pressure_normalized: Number(sell_pressure_normalized.toFixed(4)),

        // ⚠️ Z-score del SIGNO per-candle (NO del imbalance agregado)
        imbalance_z_score: Number(imbalance_z_score.toFixed(4)),

        hidden_buy_ratio: Number(hidden_buy_ratio.toFixed(4)),
        hidden_sell_ratio: Number(hidden_sell_ratio.toFixed(4)),

        // ─── TRAZABILIDAD ───
        model_type: 'math_orderflow_imbalance'
      }
    };
  }

  update(newData: any): void {}

  release(): void {}
}