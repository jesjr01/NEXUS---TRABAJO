import { IModel, ModelPrediction, ModelDomain, ModelCategory } from '../../../core/interfaces';
import { validateModelCategory } from '../../../core/utils/modelValidation';

// ============================================================================
// MOTOR: InefficiencyDetectionModelV1
// ID: inefficiency_detection_v1 | Capa: C3 | Versión: 1.2.0
//
// ═══════════════════════════════════════════════════════════════════════════
// [FIX C3 — 2026-10-17] NORMALIZACIÓN DE deltaZ CON Z-SCORE RODANTE
// ═══════════════════════════════════════════════════════════════════════════
//
// PROBLEMA IDENTIFICADO:
//   `deltaZ` se emitía en bruto (zScore_actual - zScore_anterior). Su rango
//   es impredecible y depende de la volatilidad del zScore de entrada.
//   Esto causaba saturación en `MeanReversionPressureCluster.velocity_multiplier`
//   (tanh(zScore × deltaZ)) y propagaba ruido a C6.
//
// SOLUCIÓN:
//   Normalizar `deltaZ` con un Z-score rodante sobre una ventana de
//   `deltaZWindow` (default 50). El valor emitido ahora tiene rango
//   predecible (~[-3, +3]), comparable a través de regímenes de volatilidad.
//
// ESTÁNDARES APLICADOS:
//   - Rolling Z-score normalization (TradingView Delta/Volume Bubble)[reference:6]
//   - Delta Z-Score Normalization (Orderflow Imbalance Pressure)[reference:7]
//   - Sigma-Normalization (DEV Community, 2026)[reference:8]
//   - Robust Z-score con MAD (Multi-Timescale Robust Z-Score)[reference:9]
//
// IMPACTO:
//   - `MeanReversionPressureCluster.velocity_multiplier` recibe deltaZ normalizado,
//     evitando saturación de tanh.
//   - `MeanReversionPressureCluster.reversion_velocity` recibe deltaZ normalizado,
//     que C6 mitiga con tanh(rv × 0.3) de forma coherente.
//   - `MacroStructureCluster` NO se ve afectado (usa inefficiencyScore).
//
// ============================================================================
//
// CAMBIOS APLICADOS (7 fixes):
//
//   [FIX 1] `deviationATR` FIRMADO (antes siempre positivo).
//     ANTES: Math.abs(currentClose - meanClose) / atr  → pierde signo.
//     AHORA: (currentClose - meanClose) / atr          → FIRMADO.
//
//   [FIX 2] `deltaZ` DOCUMENTADO Y NORMALIZADO.
//     ANTES: deltaZ_raw = zScore - prevZScore (raw, sin escala).
//     AHORA: deltaZ = (deltaZ_raw - media) / std (normalizado por Z-score rodante).
//
//   [FIX 3] Wilder SMMA impacta `deviationATR` → DOCUMENTADO BLOQUE 4.
//
//   [FIX 4] `inefficiencyScore` CONTRARIAN — DOCUMENTADO explícitamente.
//
//   [FIX 5] Fórmula SIMPLIFICADA (Z-score puro + confirmación).
//
//   [FIX 6] `direction` raíz marcado @deprecated (BLOQUE 5).
//
//   [FIX 7] Guard de `closes > 0` antes de log().
//
// CONTRATO DE SALIDA — PRESERVADO (5 campos):
//   ✅ zScore              — Z-score del ÚLTIMO RETORNO (firmado)
//   ✅ deviationATR        — FIRMADO: (close - mean) / ATR
//   ✅ deltaZ              — AHORA NORMALIZADO (Z-score rodante)
//   ✅ inefficiencyScore   — CONTRARIAN, tanh(rawScore)
//   ✅ state               — 'EXTREME' | 'NORMAL'
//   ✅ model_type
//
// CAMPOS RAÍZ:
//   ⚠️ direction           — @deprecated (BLOQUE 5)
//   ⚠️ confidence          — recalibrada, sin consumidores
//   ⚠️ value               — = inefficiencyScore
//
// ═══════════════════════════════════════════════════════════════════════════
// CONTEXTO INSTITUCIONAL — Detección de Ineficiencias
// ═══════════════════════════════════════════════════════════════════════════
//
// Fuentes consultadas:
//   - Z-Score como medida estándar: "regime-aware by construction".
//   - Rolling Z-score normalization on delta: TradingView Delta/Volume Bubble[reference:10]
//   - Delta Z-Score Normalization: Orderflow Imbalance Pressure[reference:11]
//   - Sigma-Normalization: "how many standard deviations from its own rolling mean"[reference:12]
//   - Robust Z-score con MAD: Multi-Timescale Robust Z-Score[reference:13]
//   - Umbrales ±2.0: 95% confianza estadística.
//   - Estrategia contrarian estándar: entrar contra el extremo.
//   - Cont, Kukanov & Stoikov (2014): "OFI es predictor significativo".
//   - Wilder SMMA (1978): equivalente en lag a EMA ~27 períodos.
//
// Estándar confirmado:
//   - Z-Score firmado (positivo/negativo).
//   - Dirección contrarian para reversión a la media.
//   - Delta normalizado con rolling Z-score.
//   - Umbral ±2.0 para régimen EXTREME.
//
// ═══════════════════════════════════════════════════════════════════════════

export class InefficiencyDetectionModelV1 implements IModel {
  id: string = 'inefficiency_detection_v1';
  name = 'InefficiencyDetectionModelV1';
  domain: ModelDomain = 'cuantitativos';
  category: ModelCategory = 'Statistical';
  version: string = '1.2.0';
  status: 'active' | 'inactive' = 'active';
  parameters: Record<string, any> = {
    window: 20,
    // [FIX C3] Ventana para el Z-score rodante de deltaZ.
    // Default 50: balance entre estabilidad y reactividad.
    deltaZWindow: 50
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
        metadata: undefined,
        status: "inactive"
      };
    }

    if (!data || data.length < this.parameters.window + 2) {
      return null;
    }

    const window = this.parameters.window;
    const deltaZWindow = this.parameters.deltaZWindow ?? 50;
    const recentData = data.slice(-window - 1);

    // MOTOR MATEMÁTICO PURO (Stateless)
    const calculateZ = (bars: any[]) => {
      const returns: number[] = [];
      for (let i = 1; i < bars.length; i++) {
        // ─────────────────────────────────────────────────────────────────
        // [FIX 7] Guard de closes > 0 antes de log()
        // ─────────────────────────────────────────────────────────────────
        if (bars[i].close <= 0 || bars[i - 1].close <= 0) return NaN;
        returns.push(Math.log(bars[i].close / bars[i - 1].close));
      }
      const mean = returns.reduce((sum, val) => sum + val, 0) / returns.length;
      const variance = returns.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / returns.length;
      const stdDev = Math.sqrt(variance) || 1e-9;
      return (returns[returns.length - 1] - mean) / stdDev;
    };

    // 1. Z-SCORE ACTUAL Y ANTERIOR
    const zScore = calculateZ(recentData);
    const prevZScore = calculateZ(data.slice(-window - 2, -1));

    if (isNaN(zScore) || isNaN(prevZScore)) return null;

    // 2. DESVIACIÓN VS ATR — [FIX 1] FIRMADA
    const lastCandle = recentData[recentData.length - 1];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3.
    const atr = lastCandle.atr;
    if (atr === undefined || atr === null || !Number.isFinite(atr) || atr <= 0) {
      return null;
    }

    const currentClose = lastCandle.close;
    const closes = recentData.slice(1).map(d => d.close);
    const meanClose = closes.reduce((sum, val) => sum + val, 0) / closes.length;

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 1] `deviationATR` FIRMADO
    //
    // ANTES: Math.abs(currentClose - meanClose) / atr
    //   → Pierde signo. No distingue precio arriba/abajo de la media.
    //
    // AHORA: (currentClose - meanClose) / atr
    //   → FIRMADO.
    //   Positivo → precio arriba de media (presión bajista esperada)
    //   Negativo → precio abajo de media (presión alcista esperada)
    //
    // [FASE 7 - BLOQUE 4] Wilder SMMA cambia escala del ATR.
    //   Fuente: literatura Z-Score estándar.
    // ─────────────────────────────────────────────────────────────────────
    const deviationATR = (currentClose - meanClose) / atr;

    // 3. DELTA Z — [FIX 2] NORMALIZADO CON Z-SCORE RODANTE
    // ─────────────────────────────────────────────────────────────────────
    // [FIX C3] Antes se emitía deltaZ_raw = zScore - prevZScore.
    //   Su rango era impredecible y saturaba a consumidores.
    //
    // Ahora se normaliza con un Z-score rodante sobre una ventana de
    // `deltaZWindow` muestras históricas de deltaZ_raw.
    //
    // Cálculo de la ventana de deltaZ_raw:
    //   Para cada barra i en la ventana [current - deltaZWindow, current],
    //   se calcula zScore_i y zScore_{i-1} sobre las ventanas de retornos
    //   desplazadas, y se obtiene deltaZ_raw_i = zScore_i - zScore_{i-1}.
    //
    // Luego se calcula media y desviación estándar de esos deltaZ_raw_i.
    //
    // Finalmente: deltaZ_normalized = (deltaZ_raw_actual - media) / std.
    //
    // Fuente: Rolling Z-score normalization (TradingView Delta/Volume Bubble)[reference:14]
    //         Delta Z-Score Normalization (Orderflow Imbalance Pressure)[reference:15]
    // ─────────────────────────────────────────────────────────────────────
    const deltaZ_raw = zScore - prevZScore;

    // Buffer de deltaZ_raw históricos
    const deltaZValues: number[] = [];
    for (let i = window + 1; i < data.length; i++) {
      const zCurrent = calculateZ(data.slice(i - window - 1, i + 1));
      const zPrev = calculateZ(data.slice(i - window - 2, i));
      if (!isNaN(zCurrent) && !isNaN(zPrev)) {
        deltaZValues.push(zCurrent - zPrev);
      }
    }

    // Calcular Z-score rodante de deltaZ_raw
    const recentDeltaZ = deltaZValues.slice(-deltaZWindow);
    let deltaZ_normalized = deltaZ_raw; // fallback si no hay suficientes datos
    if (recentDeltaZ.length >= 10) {
      const deltaZMean = recentDeltaZ.reduce((sum, val) => sum + val, 0) / recentDeltaZ.length;
      const deltaZVariance = recentDeltaZ.reduce((sum, val) => sum + Math.pow(val - deltaZMean, 2), 0) / recentDeltaZ.length;
      const deltaZStd = Math.sqrt(deltaZVariance) || 1e-9;
      deltaZ_normalized = (deltaZ_raw - deltaZMean) / deltaZStd;
    }

    // 4. SCORE DE INEFICIENCIA — [FIX 4 + FIX 5] SIMPLIFICADO Y CONTRARIAN
    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4] CONTRARIAN EXPLÍCITO:
    //   Score positivo = presión ALCISTA esperada (reversión tras caída).
    //   Score negativo = presión BAJISTA esperada (reversión tras subida).
    //
    // [FIX 5] Fórmula simplificada a 2 componentes justificados:
    //
    //   zComponent   = -zScore × 0.6        (Z-score contrarian)
    //     El signo negativo implementa la inversión contrarian.
    //     Peso 0.6: medida principal, Z-score puro.
    //
    //   devComponent = -sign(zScore) × |deviationATR| × 0.4
    //     Confirmación direccional (usa valor absoluto para no
    //     duplicar el signo ya aplicado por zComponent).
    //     Peso 0.4: confirmación con la desviación relativa.
    //
    //   Componente `velComponent` (deltaZ) ELIMINADO del score:
    //     Era redundante. `deltaZ` se sigue emitiendo como campo
    //     informativo para consumidores específicos.
    //
    // [FASE 7 - BLOQUE 4] Wilder SMMA cambia la escala de deviationATR.
    // ─────────────────────────────────────────────────────────────────────
    const zComponent = -zScore * 0.6;
    const devComponent = -Math.sign(zScore) * Math.abs(deviationATR) * 0.4;

    const rawScore = zComponent + devComponent;
    const inefficiencyScore = Math.tanh(rawScore);

    // 5. DIRECCIÓN — [FIX 6] @deprecated
    // ─────────────────────────────────────────────────────────────────────
    // @deprecated — Nadie la consume. Eliminación programada: BLOQUE 5.
    // La dirección es CONTRARIAN (score > 0 → ALCISTA).
    // ─────────────────────────────────────────────────────────────────────
    let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
    if (inefficiencyScore > 0.2) {
      direction = 'ALCISTA';
    } else if (inefficiencyScore < -0.2) {
      direction = 'BAJISTA';
    }

    // 6. CONFIDENCE
    // ─────────────────────────────────────────────────────────────────────
    // Recalibrada para dar rango útil (ya no saturada).
    // ─────────────────────────────────────────────────────────────────────
    const zConfidence = Math.min(40, (Math.abs(zScore) / 3) * 40);
    const devConfidence = Math.min(30, (Math.abs(deviationATR) / 2) * 30);

    const isReverting = Math.sign(deltaZ_raw) !== Math.sign(zScore) && Math.abs(zScore) > 0;
    const deltaConfidence = isReverting ? Math.min(30, Math.abs(deltaZ_raw) * 30) : 0;

    const confidence = Math.min(100, Math.max(0, zConfidence + devConfidence + deltaConfidence));

    // 7. STATE — Sin cambios
    const state = Math.abs(zScore) > 2 ? 'EXTREME' : 'NORMAL';

    // ═══════════════════════════════════════════════════════════════════════
    // CONTRATO DE SALIDA — PRESERVADO
    //
    // [FIX 1] deviationATR ahora FIRMADO
    // [FIX 2] deltaZ ahora NORMALIZADO
    // [FIX 4] inefficiencyScore contrarian documentado
    // [FIX 5] fórmula simplificada
    // [FIX 6] direction @deprecated
    // ═══════════════════════════════════════════════════════════════════════
    return {
      direction,
      confidence,
      value: inefficiencyScore,
      metadata: {
        // ─── CAMPOS ESTABLES (usados por 2 clústeres) ───
        zScore: Number(zScore.toFixed(4)),

        // [FIX 1] FIRMADO. Antes siempre positivo.
        deviationATR: Number(deviationATR.toFixed(4)),

        // [FIX C3] deltaZ NORMALIZADO con Z-score rodante.
        // Rango predecible ~[-3, +3]. Consumidores reciben señal comparable.
        deltaZ: Number(deltaZ_normalized.toFixed(4)),

        // [TRAZABILIDAD] deltaZ_raw para auditoría.
        deltaZ_raw: Number(deltaZ_raw.toFixed(4)),

        inefficiencyScore: Number(inefficiencyScore.toFixed(4)),
        state,

        // ─── TRAZABILIDAD ───
        model_type: 'inefficiency_detection_v1'
      },
      status: this.status
    };
  }

  update(newData: any): void {
    // Actualización de estado interno si es necesario
  }

  release(): void {
    // Sin estado residente que limpiar
  }
}