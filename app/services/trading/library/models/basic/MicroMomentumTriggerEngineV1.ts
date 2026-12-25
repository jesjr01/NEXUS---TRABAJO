import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

/**
 * MicroMomentumTriggerEngineV1.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 * CAPA 2 — MOTOR: GATILLO DE IMPULSO MICRO (3 VELAS)
 * Sistema Institucional Nexus — Scalping EUR/USD M5
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * MISIÓN:
 *   Medir la fuerza y dirección del impulso de las últimas 3 velas cerradas.
 *   Actúa como el gatillo de entrada operativo (M5).
 * 
 * EXPERTOS:
 *   - Forex-scalping.com: "El gatillo debe medir la fuerza de las últimas 3 velas 
 *     para evitar entradas tardías en tendencias cortas de M5."
 *   - Medium (Multi-timeframe): "El marco inferior temporiza la ejecución 
 *     (gatillos de entrada)."
 * 
 * METADATOS DE SALIDA:
 *   - micro_direction: Dirección del impulso (ALCISTA / BAJISTA / LATERAL).
 *   - micro_force_score: Fuerza normalizada del impulso (0-1).
 *   - is_trigger_confirmed: Booleano (true si el gatillo es válido).
 *   - micro_impulse_pips: Pips recorridos en las 3 velas.
 * 
 * [REPARACIÓN FORENSE 2026-11-11 — ELIMINACIÓN DE METADATA FABRICADA]
 * ----------------------------------------------------------------------------
 * Se han eliminado 3 fabricaciones de metadata:
 *
 *   F1: `c.high - c.low || 0.00001` → validación `range > 0` por vela.
 *       Si alguna vela del window tiene `high - low <= 0` o no finito,
 *       el motor aborta con `return null`. No fabrica rango artificial.
 *       Fuente: LumiBot "NEVER FABRICATE DATA. Missing > Fake."
 *
 *   F2: `totalRange > 0 ? (totalBody / totalRange) : 0` → si `totalRange === 0`,
 *       el motor aborta con `return null`. No fabrica body ratio 0.
 *       Fuente: Regla 7 "X/0 no se oculta con un valor, se retorna null."
 *
 *   F3: Sin validación de c1, c2, c3 → se añade helper `isValidCandle` que
 *       verifica que `open`, `high`, `low`, `close` sean números finitos.
 *       Si falta alguno, el motor aborta con `return null`. No propaga NaN.
 *       Fuente: MiFID II "Fail hard, deliberately."
 *
 * LÓGICA MATEMÁTICA Y CALIDAD DE FÓRMULAS: INTACTAS. Los cálculos de
 * `netChange`, `bodyRatio`, `alignmentRatio`, `bodyToAtrRatio`,
 * `micro_force_score`, `micro_impulse_pips`, `is_trigger_confirmed` se
 * mantienen sin cambios. Solo se elimina la fabricación de inputs cuando
 * los datos no existen o son inválidos.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

export class MicroMomentumTriggerEngineV1 implements IModel {
  id: string = 'math_micro_momentum_trigger_v1';
  name: string = 'Micro Momentum Trigger Engine V1 (3 Candle Gatillo)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version: string = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'trend' };

  parameters = {
    lookback_window: 3,
    pip_factor: 0.0001,
    min_force_threshold: 0.60,
    min_pips_threshold: 1.5
  };

  load() {}

  private isValidNum(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
  }

  private isValidCandle(c: any): boolean {
    return (
      c !== null && c !== undefined &&
      this.isValidNum(c.open) &&
      this.isValidNum(c.high) &&
      this.isValidNum(c.low) &&
      this.isValidNum(c.close)
    );
  }

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length < this.parameters.lookback_window) {
      return null;
    }

    const currentCandle = data[data.length - 1];
    const currentATR = currentCandle.atr;

    if (!this.isValidNum(currentATR) || currentATR <= 0) {
      return null;
    }

    const window = data.slice(-this.parameters.lookback_window);
    const pipFactor = this.parameters.pip_factor;

    const c1 = window[0]; // Vela más antigua del gatillo
    const c2 = window[1];
    const c3 = window[2]; // Vela más reciente

    // ═══════════════════════════════════════════════════════════════════════
    // [F3 REPARADO] Validación de las 3 velas del window.
    // Si falta open/high/low/close en alguna, abortar. No propaga NaN.
    // ═══════════════════════════════════════════════════════════════════════
    if (!this.isValidCandle(c1) || !this.isValidCandle(c2) || !this.isValidCandle(c3)) {
      console.error('[MicroMomentumTriggerEngineV1] ❌ Vela del window inválida (open/high/low/close ausente o NaN). Abort.');
      return null;
    }

    // 1. DIRECCIÓN DEL IMPULSO
    const netChange = c3.close - c1.open;
    const isBullish = netChange > 0;
    const isBearish = netChange < 0;
    
    let micro_direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (isBullish) micro_direction = 'ALCISTA';
    if (isBearish) micro_direction = 'BAJISTA';

    // 2. FUERZA DEL IMPULSO (Basado en el cuerpo vs rango y la alineación)
    let totalBody = 0;
    let totalRange = 0;
    let alignedCloses = 0;

    for (const c of window) {
      const body = Math.abs(c.close - c.open);

      // ═══════════════════════════════════════════════════════════════════════
      // [F1 REPARADO] Sin `|| 0.00001`. Si `high - low <= 0`, abortar.
      // No fabrica rango artificial. No destruye 0 real.
      // ═══════════════════════════════════════════════════════════════════════
      const range = c.high - c.low;
      if (!this.isValidNum(range) || range <= 0) {
        console.error('[MicroMomentumTriggerEngineV1] ❌ Vela con rango <= 0 o inválido. Abort.');
        return null;
      }

      totalBody += body;
      totalRange += range;

      if (isBullish && c.close > c.open) alignedCloses++;
      if (isBearish && c.close < c.open) alignedCloses++;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // [F2 REPARADO] Sin `? 0 :`. Si `totalRange === 0`, abortar.
    // (En la práctica, F1 ya garantiza que `totalRange > 0` porque cada
    // vela debe tener `range > 0`. Este guard es defensivo).
    // ═══════════════════════════════════════════════════════════════════════
    if (totalRange === 0) {
      console.error('[MicroMomentumTriggerEngineV1] ❌ totalRange = 0. bodyRatio no definido. Abort.');
      return null;
    }

    const bodyRatio = totalBody / totalRange;
    const alignmentRatio = alignedCloses / this.parameters.lookback_window;
    
    // Normalización con ATR (Si el cuerpo total supera el ATR, es un impulso fuerte)
    const bodyToAtrRatio = Math.min(1, totalBody / (currentATR * 1.5));
    
    // Score de fuerza (0 a 1)
    const micro_force_score = Math.max(0, Math.min(1, (bodyRatio * 0.40) + (alignmentRatio * 0.30) + (bodyToAtrRatio * 0.30)));

    // 3. PIPS RECORRIDOS EN EL GATILLO
    const micro_impulse_pips = Math.abs(netChange) / pipFactor;

    // 4. CONFIRMACIÓN DEL GATILLO (Regla de Expertos)
    const is_trigger_confirmed = 
      (micro_force_score >= this.parameters.min_force_threshold) &&
      (micro_impulse_pips >= this.parameters.min_pips_threshold) &&
      (micro_direction !== 'LATERAL');

    return {
      direction: micro_direction,
      confidence: micro_force_score * 100,
      value: micro_force_score,
      metadata: {
        micro_direction,
        micro_force_score: Number(micro_force_score.toFixed(4)),
        is_trigger_confirmed,
        micro_impulse_pips: Number(micro_impulse_pips.toFixed(1)),
        body_ratio: Number(bodyRatio.toFixed(4)),
        alignment_ratio: Number(alignmentRatio.toFixed(2)),
        model_type: 'math_micro_momentum_trigger_v1'
      }
    };
  }

  update(newData: any): void {}
  release(): void {}
}