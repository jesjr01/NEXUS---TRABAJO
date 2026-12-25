import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// [ADAPTACIÓN NUEVA CAPA 1 — 2026-10-15]
// ----------------------------------------------------------------------------
// Cambio en el ATR de entrada:
//   ANTES: d.atr = TR-1 (fabricado inline por TradingPipeline)
//   AHORA: d.atr = Wilder SMMA (14) calculado por ContextAdaptationEngineV3
//
// IMPACTO EN ESTE MOTOR:
//   ATR usado en SVP (session_volatility_profile), SMB (session_momentum_bias)
//   y SBP (30% del score). Wilder SMMA cambia la escala → umbrales [FASE 7].
//
//   6 umbrales marcados para recalibración.
//
// CONSUMIDOR DIRECTO: MicrostructureRegimeEngineV1 (dependencia C2).
//   Consume `session_momentum_bias` y `session_volatility_profile`.
//   Si Session falla → Microstructure aborta por Escudo 1.
//
// NOTA: Este motor es el ÚNICO que lee `d.timestamp` / `d.time` para
//       clasificar la sesión (ASIA, LONDON, NY, OVERLAP, TRANSITION).
//
// Matiz del motor: intacto. Fórmulas: intactas. Solo cambia el input ATR.
// ============================================================================

export interface SessionInput {
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  atr: number[];
  timestamps: number[];
}

export type SessionType = 'ASIA' | 'LONDON' | 'NY' | 'LONDON_NY_OVERLAP' | 'TRANSITION';
export type SessionRegime = 'ACCUMULATION' | 'BREAKOUT' | 'TREND EXPANSION' | 'REVERSAL ZONE' | 'CHOP';

export interface SessionOutput {
  session_type: SessionType;
  session_volatility_profile: number;
  session_momentum_bias: number;
  liquidity_flow_index: number;
  session_range_position: number;
  session_breakout_probability: number;
  regime_state: SessionRegime;
}

export class SessionEngineV1 implements IModel {
  id = 'math_basic_session_v1';
  name = 'Session Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'time_series' };
  parameters = {};

  load() {}

  predict(data: any[]): ModelPrediction | null {
    // Aceptar 'time' (formato EA MetaTrader 5) además de 'timestamp' (formato backend)
    if (!data || data.length === 0 || (!data[0].timestamp && !data[0].time)) return null;

    const opens = data.map(d => d.open);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume || d.tick_volume || 1);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    // Fallback eliminado. Si falta, V3 aborta el ciclo por Tolerancia Cero.
    const atr = data.map(d => d.atr);

    // Normalizar: usar 'timestamp' si existe, sino usar 'time' del EA
    const timestamps = data.map(d => d.timestamp ?? d.time);

    const input: SessionInput = {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      timestamps
    };

    try {
      const output = SessionEngineV1.process(input);

      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.session_momentum_bias > 0.5) direction = 'ALCISTA';
      else if (output.session_momentum_bias < -0.5) direction = 'BAJISTA';

      const confidence = output.session_breakout_probability * 100;

      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.session_breakout_probability,
        metadata: {
          ...output,
          model_type: 'math_basic_session_v1'
        }
      };
    } catch (error) {
      console.error("Error in SessionEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // FUNCIONES MATEMÁTICAS Y DE TIEMPO
  // ==========================================

  private static getSessionType(hourUTC: number): SessionType {
    if (hourUTC >= 12 && hourUTC < 16) return 'LONDON_NY_OVERLAP';
    if (hourUTC >= 7 && hourUTC < 12) return 'LONDON';
    if (hourUTC >= 16 && hourUTC < 21) return 'NY';
    if (hourUTC >= 23 || hourUTC < 7) return 'ASIA';
    return 'TRANSITION';
  }

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: SessionInput): SessionOutput {
    const {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      timestamps
    } = input;

    const n = closes.length;
    const currentIdx = n - 1;

    // 1. SESSION CLASSIFIER — [NOTA] No usa ATR.
    const currentHourUTC = new Date(timestamps[currentIdx]).getUTCHours();
    const session_type = this.getSessionType(currentHourUTC);

    let sessionStartIdx = currentIdx;
    for (let i = currentIdx - 1; i >= Math.max(0, currentIdx - 100); i--) {
      const h = new Date(timestamps[i]).getUTCHours();
      if (this.getSessionType(h) !== session_type) {
        break;
      }
      sessionStartIdx = i;
    }

    const sessionHighs = highs.slice(sessionStartIdx, currentIdx + 1);
    const sessionLows = lows.slice(sessionStartIdx, currentIdx + 1);
    const sessionVols = volumes.slice(sessionStartIdx, currentIdx + 1);
    const sessionATRs = atr.slice(sessionStartIdx, currentIdx + 1);

    const currentClose = closes[currentIdx];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3. Fallback eliminado.
    const currentATR = atr[currentIdx];

    const currentVolume = volumes[currentIdx] || 0;

    const open_session = opens[sessionStartIdx];
    const high_session = Math.max(...sessionHighs);
    const low_session = Math.min(...sessionLows);

    const mean_atr_session = sessionATRs.reduce((a, b) => a + b, 0) / sessionATRs.length;
    const mean_vol_session = sessionVols.reduce((a, b) => a + b, 0) / sessionVols.length;

    // 2. SESSION VOLATILITY PROFILE (SVP)
    // [FASE 7] `currentATR / mean_atr_session`. Wilder SMMA cambia la escala.
    const session_volatility_profile = mean_atr_session === 0 ? 1 : currentATR / mean_atr_session;

    // 3. SESSION MOMENTUM BIAS (SMB)
    // [FASE 7] `Δclose / currentATR`. Wilder SMMA cambia la escala.
    const session_momentum_bias = (currentClose - open_session) / currentATR;

    // 4. LIQUIDITY FLOW INDEX (LFI) — [NOTA] No usa ATR.
    const liquidity_flow_index = mean_vol_session === 0 ? 1 : currentVolume / mean_vol_session;

    // 5. SESSION RANGE POSITION (SRP) — [NOTA] No usa ATR.
    const range = high_session - low_session;
    const session_range_position = range === 0 ? 0.5 : (currentClose - low_session) / range;

    // 6. SESSION BREAKOUT PROBABILITY (SBP)
    // [FASE 7] 30% del score depende de |SMB| (usa ATR). Wilder SMMA cambia escala.
    const sbp_raw = (session_volatility_profile * 0.4) + (liquidity_flow_index * 0.3) + (Math.abs(session_momentum_bias) * 0.3);
    const session_breakout_probability = Math.tanh(sbp_raw);

    // 7. SESSION REGIME CLASSIFIER
    // [FASE 7] Umbrales `SVP < 1.2` y `SVP < 0.8` dependen de Wilder SMMA.
    let session_regime_state: SessionRegime = 'CHOP';

    if (session_type === 'ASIA' && session_volatility_profile < 1.2) {
      session_regime_state = 'ACCUMULATION';
    } else if (session_type === 'LONDON' && session_breakout_probability > 0.6) {
      session_regime_state = 'BREAKOUT';
    } else if (session_type === 'LONDON_NY_OVERLAP') {
      session_regime_state = 'TREND EXPANSION';
    } else if (session_type === 'NY' && currentHourUTC >= 18 && (session_range_position > 0.8 || session_range_position < 0.2)) {
      session_regime_state = 'REVERSAL ZONE';
    } else if (session_volatility_profile < 0.8 && liquidity_flow_index < 0.8) {
      session_regime_state = 'CHOP';
    } else if (session_type === 'LONDON') {
      session_regime_state = 'BREAKOUT';
    } else if (session_type === 'ASIA') {
      session_regime_state = 'ACCUMULATION';
    }

    return {
      session_type,
      session_volatility_profile,
      session_momentum_bias,
      liquidity_flow_index,
      session_range_position,
      session_breakout_probability,
      regime_state: session_regime_state
    };
  }
}