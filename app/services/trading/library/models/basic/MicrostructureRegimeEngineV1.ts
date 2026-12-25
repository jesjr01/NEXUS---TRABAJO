import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';
import { OrderFlowEngineV1 } from './OrderFlowEngineV1';
import { MarketEfficiencyEngineV1 } from './MarketEfficiencyEngineV1';
import { SessionEngineV1 } from './SessionEngineV1';
import { LiquidityMapEngineV1 } from './LiquidityMapEngineV1';
import { VWAPEngineV1 } from './VWAPEngineV1';

// ============================================================================
// [ADAPTACIÓN NUEVA CAPA 1 — 2026-10-15]
// ----------------------------------------------------------------------------
// Cambio en el ATR de entrada:
//   ANTES: d.atr = TR-1 (fabricado inline por TradingPipeline)
//   AHORA: d.atr = Wilder SMMA (14) calculado por ContextAdaptationEngineV3
//
// IMPACTO EN ESTE MOTOR:
//   8 usos del ATR. 6 umbrales FASE 7 (TFI, VSS, FPD).
//   Wilder SMMA cambia la escala → recalibrar.
//
// [REPARACIÓN 2026-10-19] VENTANA DE 150 VELAS
// ----------------------------------------------------------------------------
// Se aplica un slice de 150 velas en predict() para alinear con la industria
// (100-200 velas para Microstructure en scalping M5).
// ============================================================================

export type VolatilityStructureState = 'compression' | 'expansion' | 'chaotic';
export type StructuralMomentumState = 'accelerating' | 'decelerating' | 'exhausted' | 'impulsive breakout';
export type MicrostructureRegime = 'INSTITUTIONAL TREND MODE' | 'ACCUMULATION / DISTRIBUTION MODE' | 'BREAKOUT EXPANSION MODE' | 'MANIPULATION / STOP HUNT MODE' | 'CHOP / NO EDGE MODE';

export interface MicrostructureRegimeOutput {
  trend_force_index: number;
  liquidity_pressure_score: number;
  volatility_structure_state: VolatilityStructureState;
  efficiency_conflict_index: number;
  flow_price_divergence: number;
  session_alignment_score: number;
  structural_momentum_state: StructuralMomentumState;
  microstructure_regime: MicrostructureRegime;
  regime_transition_probability: number;
}

export class MicrostructureRegimeEngineV1 implements IModel {
  id = 'math_basic_microstructure_regime_v1';
  name = 'Microstructure Regime Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'structure' };
  parameters = {};

  // [DEUDA TÉCNICA] Instancias no usadas. Se mantienen por compatibilidad de firma.
  // Ninguna de ellas se invoca dentro de calculateState(). Datos vienen de externalPredictions.
  private ofEngine = new OrderFlowEngineV1();
  private meEngine = new MarketEfficiencyEngineV1();
  private seEngine = new SessionEngineV1();
  private lmEngine = new LiquidityMapEngineV1();
  private vwapEngine = new VWAPEngineV1();

  load() {}

  predict(data: any[], externalPredictions?: Record<string, any>): ModelPrediction | null {
    if (!data || data.length < 50) return null;

    // Procesa el array completo recibido desde el router
    const recentData = data;

    try {
      const currentOutput = this.calculateState(recentData, externalPredictions);
      if (!currentOutput) return null;

      const prevData = recentData.slice(0, -1);
      const prevOutput = this.calculateState(prevData, externalPredictions);

      let regime_transition_probability = 0;
      if (prevOutput) {
        const deltaTFI = Math.abs(currentOutput.trend_force_index - prevOutput.trend_force_index);
        const deltaLPS = Math.abs(currentOutput.liquidity_pressure_score - prevOutput.liquidity_pressure_score);
        const deltaECI = Math.abs(currentOutput.efficiency_conflict_index - prevOutput.efficiency_conflict_index);

        const stateChanged = currentOutput.volatility_structure_state !== prevOutput.volatility_structure_state ? 0.5 : 0;

        const rtp_raw = deltaTFI + deltaLPS + deltaECI + stateChanged;
        regime_transition_probability = Math.min(1, rtp_raw);
      }

      const finalOutput: MicrostructureRegimeOutput = {
        ...currentOutput,
        regime_transition_probability
      };

      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (finalOutput.trend_force_index > 0.3) direction = 'ALCISTA';
      else if (finalOutput.trend_force_index < -0.3) direction = 'BAJISTA';

      const confidence = Math.abs(finalOutput.trend_force_index) * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: finalOutput.trend_force_index,
        metadata: {
          ...finalOutput,
          model_type: 'math_basic_microstructure_regime_v1'
        }
      };

    } catch (error) {
      console.error("Error in MicrostructureRegimeEngineV1 predict:", error);
      return null;
    }
  }

  private calculateState(
    data: any[],
    externalPredictions?: Record<string, any>
  ): Omit<MicrostructureRegimeOutput, 'regime_transition_probability'> | null {
    const n = data.length;
    if (n < 20) return null;

    const currentClose = data[n - 1].close;
    const currentOpen = data[n - 1].open;

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    // Doble fallback eliminado. Si falta, V3 aborta el ciclo por Tolerancia Cero.
    const currentATR = data[n - 1].atr;

    // [FASE 7 — TOLERANCIA CERO A DEPENDENCIAS DE PIPELINE]
    // Escudo 1: Si el pipeline NO entregó alguno de los 4 motores requeridos → abort.
    const ofPredExternal = externalPredictions?.['math_basic_orderflow_v1'];
    const mePredExternal = externalPredictions?.['math_basic_efficiency_v1'];
    const sePredExternal = externalPredictions?.['math_basic_session_v1'];
    const lmPredExternal = externalPredictions?.['math_basic_liquidity_map_v1'];

    if (!ofPredExternal || !mePredExternal || !sePredExternal || !lmPredExternal) {
      console.error(
        '[MicrostructureRegimeEngineV1] ❌ TOLERANCIA CERO — ESCUDO 1: externalPredictions incompleto. ' +
        'Motores faltantes: ' +
        (!ofPredExternal ? 'OrderFlow ' : '') +
        (!mePredExternal ? 'Efficiency ' : '') +
        (!sePredExternal ? 'Session ' : '') +
        (!lmPredExternal ? 'LiquidityMap ' : '') +
        '— Motor abortado. Estado: OFFLINE_STARVED.'
      );
      return null;
    }

    // Escudo 2: Si los motores llegaron pero están inanidos (status: 'starved') → abort.
    const isStarved = (pred: any) =>
      (pred as any)?.status === 'starved' || pred?.confidence === 0;

    if (isStarved(ofPredExternal) || isStarved(mePredExternal) ||
        isStarved(sePredExternal) || isStarved(lmPredExternal)) {
      console.error(
        '[MicrostructureRegimeEngineV1] ❌ TOLERANCIA CERO — ESCUDO 2: Motor dependiente en estado STARVED. ' +
        'Motores inanidos: ' +
        (isStarved(ofPredExternal) ? 'OrderFlow ' : '') +
        (isStarved(mePredExternal) ? 'Efficiency ' : '') +
        (isStarved(sePredExternal) ? 'Session ' : '') +
        (isStarved(lmPredExternal) ? 'LiquidityMap ' : '') +
        '— Motor abortado. Estado: OFFLINE_STARVED.'
      );
      return null;
    }

    const ofPred = ofPredExternal;
    const mePred = mePredExternal;
    const sePred = sePredExternal;
    const lmPred = lmPredExternal;

    const ofMeta = (ofPred?.metadata || {}) as any;
    const meMeta = (mePred?.metadata || {}) as any;
    const seMeta = (sePred?.metadata || {}) as any;
    const lmMeta = (lmPred?.metadata || {}) as any;

    // Fallbacks internos (por si motores externos no devuelven metadata)
    const efficiency_ratio = meMeta.efficiency_ratio || 0.5;
    const noise_index = meMeta.noise_index || 0.5;
    const market_initiative_score = ofMeta.market_initiative_score || 0;
    const order_imbalance_score = ofMeta.order_imbalance_score || 0;
    const liquidity_heat_index = lmMeta.liquidity_heat_index || 0;
    const session_momentum_bias = seMeta.session_momentum_bias || 0;
    const session_volatility_profile = seMeta.session_volatility_profile || 1;
    const stop_hunt_score = ofMeta.stop_hunt_score || 0;
    const liquidity_absorption_index = ofMeta.liquidity_absorption_index || 0;

    // 1. TREND FORCE INDEX (TFI)
    // [FASE 7] `momentum = Δ / (ATR × 5)`. Wilder SMMA cambia escala → recalibrar.
    const momentum = (currentClose - data[n - 5].close) / (currentATR * 5);
    const flowAlignment = market_initiative_score;
    const trend_force_index = Math.tanh(momentum * efficiency_ratio * flowAlignment);

    // 2. LIQUIDITY PRESSURE SCORE (LPS)
    // [NOTA] No usa ATR.
    const liquidity_pressure_score = order_imbalance_score * liquidity_heat_index;

    // 3. VOLATILITY STRUCTURE STATE (VSS)
    // [NUEVA CAPA 1] `atrSlice` usa `d.atr` directo. Fallback eliminado.
    const atrSlice = data.slice(n - 20, n).map(d => d.atr);
    const meanAtr = atrSlice.reduce((a, b) => a + b, 0) / 20;

    // [FASE 7] Los 3 umbrales (0.8, 1.2, 1.0) comparan ATR vs meanAtr.
    //          Wilder SMMA cambia la distribución de ATR → recalibrar.
    let volatility_structure_state: VolatilityStructureState = 'chaotic';
    if (currentATR < meanAtr * 0.8) {
      volatility_structure_state = 'compression';
    } else if (currentATR > meanAtr * 1.2 && noise_index < 0.5) {
      volatility_structure_state = 'expansion';
    } else if (currentATR > meanAtr && noise_index >= 0.5) {
      volatility_structure_state = 'chaotic';
    } else {
      volatility_structure_state = 'compression';
    }

    // 4. EFFICIENCY-CONFLICT INDEX (ECI)
    // [NOTA] No usa ATR.
    const efficiency_conflict_index = noise_index * (1 - efficiency_ratio);

    // 5. FLOW–PRICE DIVERGENCE (FPD)
    const priceDir = Math.sign(currentClose - currentOpen);
    const flowDir = Math.sign(order_imbalance_score);
    let flow_price_divergence = 0;

    if (priceDir !== 0 && flowDir !== 0 && priceDir !== flowDir) {
      // [FASE 7] `|Δ| / currentATR`. Wilder SMMA cambia escala → recalibrar.
      flow_price_divergence = Math.abs(order_imbalance_score) + Math.abs((currentClose - currentOpen) / currentATR);
    }

    // 6. SESSION ALIGNMENT SCORE (SAS)
    // [NOTA] No usa ATR.
    const session_alignment_score = flowDir * session_momentum_bias * session_volatility_profile;

    // 7. STRUCTURAL MOMENTUM STATE (SMS)
    // [FASE 7] Umbral `flow_price_divergence > 1.0` depende indirectamente del ATR (vía FPD).
    let structural_momentum_state: StructuralMomentumState = 'decelerating';
    if (volatility_structure_state === 'expansion' && Math.abs(trend_force_index) > 0.5) {
      structural_momentum_state = 'impulsive breakout';
    } else if (flow_price_divergence > 1.0 || liquidity_absorption_index > 2.0) {
      structural_momentum_state = 'exhausted';
    } else if (Math.abs(trend_force_index) > 0.3) {
      structural_momentum_state = 'accelerating';
    }

    // 8. MICROSTRUCTURE REGIME CLASSIFIER
    // [FASE 7] `flow_price_divergence > 1.5` depende indirectamente del ATR.
    let microstructure_regime: MicrostructureRegime = 'CHOP / NO EDGE MODE';

    if (stop_hunt_score > 1.0 || flow_price_divergence > 1.5) {
      microstructure_regime = 'MANIPULATION / STOP HUNT MODE';
    } else if (structural_momentum_state === 'impulsive breakout') {
      microstructure_regime = 'BREAKOUT EXPANSION MODE';
    } else if (lmMeta.regime_state === 'ACCUMULATION ZONE' || lmMeta.regime_state === 'DISTRIBUTION ZONE' || ofMeta.flow_regime === 'ABSORPTION ZONE') {
      microstructure_regime = 'ACCUMULATION / DISTRIBUTION MODE';
    } else if (Math.abs(trend_force_index) > 0.5 && session_alignment_score > 0.5 && efficiency_ratio > 0.6) {
      microstructure_regime = 'INSTITUTIONAL TREND MODE';
    } else if (efficiency_conflict_index > 0.4 || noise_index > 0.6) {
      microstructure_regime = 'CHOP / NO EDGE MODE';
    } else {
      microstructure_regime = 'CHOP / NO EDGE MODE';
    }

    return {
      trend_force_index,
      liquidity_pressure_score,
      volatility_structure_state,
      efficiency_conflict_index,
      flow_price_divergence,
      session_alignment_score,
      structural_momentum_state,
      microstructure_regime
    };
  }

  update(newData: any): void {}
  release(): void {}
}