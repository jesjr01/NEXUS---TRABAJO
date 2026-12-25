/**
 * LiquidityMapEngineV1.ts
 * ID: math_basic_liquidity_map_v1 | Capa: C2 | Versión: 1.1.0
 *
 * Motor puro de liquidez institucional.
 * Emite mapa de zonas de liquidez según swings, clusters y volumen.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * [BLOQUE 1.A — 2026-10-15] DEPURACIÓN Y ALINEACIÓN CON ESTÁNDARES
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CAMBIOS APLICADOS (6 fixes):
 *
 *   [FIX 1] `direction` siempre 'LATERAL' — DOCUMENTADO.
 *     Por diseño: el motor no decide dirección. Solo mapea liquidez.
 *     Nadie consume la raíz (los 3 clústeres leen metadata).
 *
 *   [FIX 2] `liquidity_heat_index` AMORTIGUADO con tanh.
 *     ANTES: Math.min(1, lhi_raw) → satura en 1.0 con mercado activo.
 *            confidence raíz = lhi × 100 → 100/100 constante.
 *     AHORA: Math.tanh(lhi_raw × 0.7) → saturación suave.
 *     Fuente: industria usa curvas sigmoideas o tanh.
 *
 *   [FIX 3] `tactical_zones` — DOCUMENTADO como campo añadido 2026-10-09.
 *     Es duplicación de datos para dar formato a TacticalLiquidityCluster.
 *     Solución quirúrgica al problema de contrato desalineado.
 *     Deuda arquitectónica reconocida. No se toca.
 *
 *   [FIX 4] Wilder SMMA impacta 6 umbrales → DOCUMENTADO BLOQUE 4.
 *     tolerance, VCZ range, régimen distancia, PAF safeDistance,
 *     PAF final, tactical_zones distance.
 *
 *   [FIX 5] Sweep detection — DOCUMENTADO como correcto.
 *     Implementa lógica estándar: precio excede nivel + cierra dentro.
 *     Fuente: Smart Money Stop Hunt Detector.
 *
 *   [FIX 6] `value = price_attraction_field` — DOCUMENTADO (escala ambigua).
 *     La escala depende de ATR. Nadie consume la raíz.
 *
 * REPARACIONES PREVIAS PRESERVADAS:
 *   - 2026-10-09: Bloque `tactical_zones` añadido (sin tocar lógica original).
 *   - 2026-10-15: Adaptación a Wilder SMMA desde V3.
 *
 * CONTRATO DE SALIDA — PRESERVADO (12 campos):
 *   ✅ swing_highs                     — {index, price, type}[]
 *   ✅ swing_lows                      — {index, price, type}[]
 *   ✅ liquidity_pool_zones            — POOL_HIGH / POOL_LOW
 *   ✅ equal_highs                     — EQUAL_HIGH
 *   ✅ equal_lows                      — EQUAL_LOW
 *   ✅ liquidity_sweeps                — {index, sweptLevel, type}[]
 *   ✅ volume_cluster_zones            — VOLUME_CLUSTER
 *   ✅ fair_value_gaps                 — {startIndex, topPrice, bottomPrice, type}[]
 *   ✅ liquidity_heat_index            — AHORA amortiguado con tanh
 *   ✅ price_attraction_field          — [-1, +1]
 *   ✅ regime_state                    — 5 estados
 *   ✅ tactical_zones                  — 6 campos (2026-10-09)
 *   ✅ model_type
 *
 * CAMPOS RAÍZ:
 *   ⚠️ direction                       — 'LATERAL' siempre (documentado)
 *   ⚠️ confidence                      — AHORA con lhi amortiguado
 *   ⚠️ value                           — = price_attraction_field
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CONTEXTO INSTITUCIONAL — Liquidity Mapping, FVG y Sweeps
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Fuentes consultadas:
 *   - TrendSpider (ICT Theory): "FVG, Liquidity Pools (BSL/SSL), Liquidity
 *     Sweeps: Identifies traps when price raids a high/low then closes
 *     back inside range."
 *   - LuxAlgo (Liquidity Swings): "Liquidity Sweep: smart money triggers
 *     retail stop-losses to fill their own buy orders."
 *   - PyPI/pyvsmc: "Detects 3-candle FVG. smc.detect_fvg(high, low, min_gap_size)."
 *   - TradingView (SMC AI): "FVGs identified using ATR-based thresholds."
 *   - TradingView (Liquidity Magnet): "Dual-method engine (pivot cluster
 *     + Equal High/Low range scanning)."
 *   - CoinGlass (VPVR): "High Volume Nodes (HVN), Low Volume Nodes (LVN)."
 *
 * Estándar confirmado:
 *   - Pivotes: clusters equidistantes (tolerancia ATR).
 *   - FVG: 3 velas (middle candle displacement).
 *   - Sweeps: precio excede + falla mantener + cierra dentro.
 *   - POOL (3+ swings), EQUAL (2 swings).
 *   - VCZ: volumen > 2× media + rango < ATR × 0.8.
 *   - HVN (consolidación), LVN (rechazo).
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

export interface LiquidityMapInput {
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  atr: number[];
  window_period?: number;
}

export interface SwingPoint {
  index: number;
  price: number;
  type: 'HIGH' | 'LOW';
}

export interface LiquidityZone {
  priceLevel: number;
  strength: number;
  type: 'EQUAL_HIGH' | 'EQUAL_LOW' | 'VOLUME_CLUSTER' | 'POOL_HIGH' | 'POOL_LOW';
}

// ============================================================================
// INTERFAZ TACTICAL_ZONES (2026-10-09)
// Emisión adicional para TacticalLiquidityCluster.
// No sustituye ni modifica LiquidityZone.
// ============================================================================
export interface TacticalZone {
  priceLevel: number;
  strength: number;
  intensity: number;
  distance: number;
  type: 'RESISTANCE' | 'SUPPORT';
  side: 'UP' | 'DOWN';
}

export interface FairValueGap {
  startIndex: number;
  topPrice: number;
  bottomPrice: number;
  type: 'BULLISH' | 'BEARISH';
}

export interface LiquiditySweep {
  index: number;
  sweptLevel: number;
  type: 'SWEEP_HIGH' | 'SWEEP_LOW';
}

export type LiquidityRegime = 'ACCUMULATION ZONE' | 'DISTRIBUTION ZONE' | 'LIQUIDITY RUN ZONE' | 'CLEAN TREND ZONE' | 'LOW INTEREST ZONE';

export interface LiquidityMapOutput {
  swing_highs: SwingPoint[];
  swing_lows: SwingPoint[];
  liquidity_pool_zones: LiquidityZone[];
  equal_highs: LiquidityZone[];
  equal_lows: LiquidityZone[];
  liquidity_sweeps: LiquiditySweep[];
  volume_cluster_zones: LiquidityZone[];
  fair_value_gaps: FairValueGap[];
  liquidity_heat_index: number;
  price_attraction_field: number;
  regime_state: LiquidityRegime;
  tactical_zones: TacticalZone[];
}

export class LiquidityMapEngineV1 implements IModel {
  id = 'math_basic_liquidity_map_v1';
  name = 'Liquidity Map Engine V1 (Institucional)';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '1.1.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'volume' };
  parameters = {
    window_period: 50,
    swing_length: 5,
    tolerance_atr_multiplier: 0.1 // [FASE 7 - BLOQUE 4]
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!data || data.length < 20) return null;

    const opens = data.map(d => d.open);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume || d.tick_volume || 1);

    // [NUEVA CAPA 1] `d.atr` es siempre Wilder SMMA inyectado por V3.
    const atr = data.map(d => d.atr);

    // ─────────────────────────────────────────────────────────────────────
    // [FIX Guard] Verificar que atr esté definido
    // ─────────────────────────────────────────────────────────────────────
    const currentATR = atr[data.length - 1];
    if (currentATR === undefined || currentATR === null || !Number.isFinite(currentATR) || currentATR <= 0) {
      return null;
    }

    const input: LiquidityMapInput = {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      // Procesa el array completo recibido desde el router
      window_period: data.length
    };

    try {
      const output = LiquidityMapEngineV1.process(
        input,
        this.parameters.swing_length,
        this.parameters.tolerance_atr_multiplier
      );

      // ─────────────────────────────────────────────────────────────────────
      // [FIX 1] `direction` siempre 'LATERAL' — documentado
      //
      // Por diseño: el motor no decide dirección, solo mapea liquidez.
      // Nadie consume la raíz (los 3 clústeres leen metadata).
      // ─────────────────────────────────────────────────────────────────────
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      // ─────────────────────────────────────────────────────────────────────
      // [FIX 2] `confidence` = lhi × 100 → AHORA con lhi amortiguado
      //   Antes: lhi saturado → confidence = 100/100 constante.
      //   Ahora: lhi amortiguado con tanh → confidence variable.
      // ─────────────────────────────────────────────────────────────────────
      const confidence = Math.min(100, output.liquidity_heat_index * 100);

      return {
        direction,
        confidence: Math.max(0, confidence),

        // ─────────────────────────────────────────────────────────────────────
        // [FIX 6] `value = price_attraction_field` — escala ambigua
        //   La escala depende de ATR (Wilder SMMA). Nadie consume la raíz.
        //   [FASE 7 - BLOQUE 4] Recalibrar post-Wilder si se consume.
        // ─────────────────────────────────────────────────────────────────────
        value: output.price_attraction_field,
        metadata: {
          ...output,
          model_type: 'math_basic_liquidity_map_v1'
        }
      };
    } catch (error) {
      console.error("Error in LiquidityMapEngineV1 predict:", error);
      return null;
    }
  }

  update(newData: any): void {}
  release(): void {}

  // ==========================================
  // PROCESAMIENTO PRINCIPAL
  // ==========================================

  static process(input: LiquidityMapInput, swingLength: number, toleranceMultiplier: number): LiquidityMapOutput {
    const {
      opens,
      highs,
      lows,
      closes,
      volumes,
      atr,
      window_period = 50
    } = input;

    const n = closes.length;
    const currentIdx = n - 1;
    const startIdx = Math.max(0, currentIdx - window_period + 1);
    const currentClose = closes[currentIdx];

    // [NUEVA CAPA 1] ATR = Wilder SMMA inyectado por V3.
    const currentATR = atr[currentIdx];

    // ─────────────────────────────────────────────────────────────────────
    // [FIX 4] Tolerancia de clustering = ATR × 0.1.
    //   [FASE 7 - BLOQUE 4] Wilder SMMA cambia escala → recalibrar.
    // ─────────────────────────────────────────────────────────────────────
    const tolerance = currentATR * toleranceMultiplier;

    const swing_highs: SwingPoint[] = [];
    const swing_lows: SwingPoint[] = [];
    const fair_value_gaps: FairValueGap[] = [];
    const liquidity_sweeps: LiquiditySweep[] = [];

    // 1. SWING HIGH / SWING LOW DETECTION
    for (let i = startIdx + swingLength; i <= currentIdx - swingLength; i++) {
      let isHigh = true;
      let isLow = true;

      for (let j = 1; j <= swingLength; j++) {
        if (highs[i] <= highs[i - j] || highs[i] <= highs[i + j]) isHigh = false;
        if (lows[i] >= lows[i - j] || lows[i] >= lows[i + j]) isLow = false;
      }

      if (isHigh) swing_highs.push({ index: i, price: highs[i], type: 'HIGH' });
      if (isLow) swing_lows.push({ index: i, price: lows[i], type: 'LOW' });
    }

    // 2 & 3. EQUAL HIGHS/LOWS & LIQUIDITY POOL ZONES
    const equal_highs: LiquidityZone[] = [];
    const equal_lows: LiquidityZone[] = [];
    const liquidity_pool_zones: LiquidityZone[] = [];

    // Agrupar Swing Highs
    const highClusters: { price: number, count: number, indices: number[] }[] = [];
    for (const sh of swing_highs) {
      let found = false;
      for (const cluster of highClusters) {
        if (Math.abs(sh.price - cluster.price) <= tolerance) {
          cluster.count++;
          cluster.indices.push(sh.index);
          cluster.price = cluster.indices.reduce((sum, idx) => sum + highs[idx], 0) / cluster.count;
          found = true;
          break;
        }
      }
      if (!found) highClusters.push({ price: sh.price, count: 1, indices: [sh.index] });
    }

    for (const cluster of highClusters) {
      if (cluster.count === 2) {
        equal_highs.push({ priceLevel: cluster.price, strength: 2, type: 'EQUAL_HIGH' });
      } else if (cluster.count >= 3) {
        liquidity_pool_zones.push({ priceLevel: cluster.price, strength: cluster.count, type: 'POOL_HIGH' });
      }
    }

    // Agrupar Swing Lows
    const lowClusters: { price: number, count: number, indices: number[] }[] = [];
    for (const sl of swing_lows) {
      let found = false;
      for (const cluster of lowClusters) {
        if (Math.abs(sl.price - cluster.price) <= tolerance) {
          cluster.count++;
          cluster.indices.push(sl.index);
          cluster.price = cluster.indices.reduce((sum, idx) => sum + lows[idx], 0) / cluster.count;
          found = true;
          break;
        }
      }
      if (!found) lowClusters.push({ price: sl.price, count: 1, indices: [sl.index] });
    }

    for (const cluster of lowClusters) {
      if (cluster.count === 2) {
        equal_lows.push({ priceLevel: cluster.price, strength: 2, type: 'EQUAL_LOW' });
      } else if (cluster.count >= 3) {
        liquidity_pool_zones.push({ priceLevel: cluster.price, strength: cluster.count, type: 'POOL_LOW' });
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // 4. LIQUIDITY SWEEP DETECTOR — [FIX 5] Documentado como correcto.
    //
    // Lógica estándar de sweep:
    //   1. Precio excede nivel de swing.
    //   2. Falla en mantener.
    //   3. Cierra dentro del rango.
    //
    // Fuente: Smart Money Stop Hunt Detector.
    // ─────────────────────────────────────────────────────────────────────
    for (let i = Math.max(startIdx, currentIdx - 10); i <= currentIdx; i++) {
      for (const sh of swing_highs) {
        if (sh.index < i && highs[i] > sh.price && closes[i] < sh.price) {
          liquidity_sweeps.push({ index: i, sweptLevel: sh.price, type: 'SWEEP_HIGH' });
        }
      }
      for (const sl of swing_lows) {
        if (sl.index < i && lows[i] < sl.price && closes[i] > sl.price) {
          liquidity_sweeps.push({ index: i, sweptLevel: sl.price, type: 'SWEEP_LOW' });
        }
      }
    }

    // 5. VOLUME CLUSTER ZONES (VCZ)
    const volume_cluster_zones: LiquidityZone[] = [];
    const recentVolumes = volumes.slice(startIdx, currentIdx + 1);
    const meanVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;

    for (let i = startIdx; i <= currentIdx; i++) {
      // [FASE 7 - BLOQUE 4] range < ATR × 0.8. Wilder SMMA cambia escala.
      if (volumes[i] > meanVolume * 2 && (highs[i] - lows[i]) < currentATR * 0.8) {
        volume_cluster_zones.push({
          priceLevel: closes[i],
          strength: volumes[i] / meanVolume,
          type: 'VOLUME_CLUSTER'
        });
      }
    }

    // 6. FAIR VALUE GAP APPROXIMATION (FVG)
    for (let i = startIdx + 2; i <= currentIdx; i++) {
      if (lows[i] > highs[i - 2]) {
        fair_value_gaps.push({
          startIndex: i - 1,
          topPrice: lows[i],
          bottomPrice: highs[i - 2],
          type: 'BULLISH'
        });
      }
      if (highs[i] < lows[i - 2]) {
        fair_value_gaps.push({
          startIndex: i - 1,
          topPrice: lows[i - 2],
          bottomPrice: highs[i],
          type: 'BEARISH'
        });
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // 7. LIQUIDITY HEAT INDEX (LHI) — [FIX 2] AMORTIGUADO con tanh
    //
    // ANTES: Math.min(1, lhi_raw) → satura en 1.0 con mercado activo.
    //        confidence raíz = lhi × 100 → 100/100 constante.
    //
    // AHORA: Math.tanh(lhi_raw × 0.7) → saturación suave.
    //        Mapeo:
    //          lhi_raw = 0.5 → tanh(0.35) = 0.336
    //          lhi_raw = 1.0 → tanh(0.70) = 0.604
    //          lhi_raw = 2.0 → tanh(1.40) = 0.885
    //          lhi_raw = 3.0 → tanh(2.10) = 0.970
    //          lhi_raw = 5.0 → tanh(3.50) = 0.998
    //
    // Fuente: industria usa curvas sigmoideas o tanh para evitar
    //         saturación abrupta.
    // ─────────────────────────────────────────────────────────────────────
    const eqHighWeight = equal_highs.length * 0.2;
    const eqLowWeight = equal_lows.length * 0.2;
    const poolWeight = liquidity_pool_zones.length * 0.3;
    const vcWeight = volume_cluster_zones.length * 0.15;
    const sweepFreq = liquidity_sweeps.length * 0.15;

    const lhi_raw = eqHighWeight + eqLowWeight + poolWeight + vcWeight + sweepFreq;

    // Amortiguación con tanh
    const liquidity_heat_index = Math.tanh(lhi_raw * 0.7);

    // 8. PRICE ATTRACTION FIELD (PAF)
    let paf_sum = 0;
    const allZones = [...equal_highs, ...equal_lows, ...liquidity_pool_zones, ...volume_cluster_zones];

    for (const zone of allZones) {
      const distance = Math.abs(currentClose - zone.priceLevel);
      // [FASE 7 - BLOQUE 4] safeDistance = max(dist, ATR × 0.1). Wilder SMMA cambia escala.
      const safeDistance = Math.max(distance, currentATR * 0.1);
      paf_sum += (zone.strength / safeDistance);
    }

    // [FASE 7 - BLOQUE 4] `paf_sum × ATR × 0.1`. Wilder SMMA cambia escala.
    const price_attraction_field = Math.tanh(paf_sum * currentATR * 0.1);

    // 9. LIQUIDITY REGIME CLASSIFIER
    let liquidity_regime_state: LiquidityRegime = 'LOW INTEREST ZONE';

    if (liquidity_sweeps.length > 0) {
      liquidity_regime_state = 'LIQUIDITY RUN ZONE';
    } else if (volume_cluster_zones.length > 0 && liquidity_heat_index > 0.6) {
      // [FASE 7 - BLOQUE 4] |currentClose - z.priceLevel| < ATR. Wilder SMMA cambia escala.
      const isNearCluster = volume_cluster_zones.some(z => Math.abs(currentClose - z.priceLevel) < currentATR);
      if (isNearCluster) {
        const windowHigh = Math.max(...highs.slice(startIdx, currentIdx + 1));
        const windowLow = Math.min(...lows.slice(startIdx, currentIdx + 1));
        const midPoint = (windowHigh + windowLow) / 2;
        liquidity_regime_state = currentClose < midPoint ? 'ACCUMULATION ZONE' : 'DISTRIBUTION ZONE';
      }
    } else if (fair_value_gaps.length > 0 && liquidity_heat_index < 0.4) {
      liquidity_regime_state = 'CLEAN TREND ZONE';
    } else if (liquidity_heat_index > 0.5) {
      liquidity_regime_state = 'ACCUMULATION ZONE';
    }

    // ============================================================================
    // 10. TACTICAL ZONES — BLOQUE ADICIONAL 2026-10-09
    //
    // [FIX 3] DOCUMENTADO como duplicación de datos para dar formato a
    //   TacticalLiquidityCluster.
    //
    //   Solución quirúrgica al problema de contrato desalineado:
    //   el motor emite `tactical_zones` con los 6 campos que Tactical espera,
    //   manteniendo intactos los arrays originales (liquidity_pool_zones,
    //   equal_highs, equal_lows, volume_cluster_zones) para consumidores
    //   previos.
    //
    //   Deuda arquitectónica reconocida. Documentada. No se toca.
    // ============================================================================

    const allSourceZones = [
      ...liquidity_pool_zones,
      ...equal_highs,
      ...equal_lows,
      ...volume_cluster_zones
    ];

    const safeATRForTactical = (Number.isFinite(currentATR) && currentATR > 0)
      ? currentATR
      : 1e-9;

    const tactical_zones: TacticalZone[] = [];

    for (const z of allSourceZones) {
      if (!Number.isFinite(z.priceLevel)) continue;
      if (!Number.isFinite(z.strength)) continue;
      if (z.strength <= 0) continue;
      if (z.priceLevel === currentClose) continue;

      // [FASE 7 - BLOQUE 4] distance = |Δ| / ATR. Wilder SMMA cambia escala.
      const distance = Math.abs(currentClose - z.priceLevel) / safeATRForTactical;
      const isAbove = z.priceLevel > currentClose;

      tactical_zones.push({
        priceLevel: z.priceLevel,
        strength: z.strength,
        intensity: z.strength,
        distance: distance,
        type: isAbove ? 'RESISTANCE' : 'SUPPORT',
        side: isAbove ? 'UP' : 'DOWN'
      });
    }

    return {
      // ─── CAMPOS ESTABLES (usados por 3 clústeres) ───
      swing_highs,
      swing_lows,
      liquidity_pool_zones,
      equal_highs,
      equal_lows,
      liquidity_sweeps,
      volume_cluster_zones,
      fair_value_gaps,

      // [FIX 2] AHORA amortiguado con tanh
      liquidity_heat_index,
      price_attraction_field,

      regime_state: liquidity_regime_state,

      // [FIX 3] tactical_zones (2026-10-09) — documentado
      tactical_zones
    };
  }
}