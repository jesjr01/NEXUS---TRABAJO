import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

// ============================================================================
// MOTOR: SupportResistanceEngineV2
// ID: math_basic_sr_v2 | Capa: C2 | Versión de salida: 2.3.0
//
// REPARACIÓN PUNTUAL
// - Conserva la clase, el ID, los parámetros históricos y los nueve campos
//   públicos del contrato anterior.
// - Conserva detección de pivotes, agrupación de pivotes y salida multinivel.
// - Elimina TODA dependencia del volumen para calcular strength.
// - Sustituye la fuerza histórica por evidencia geométrica/estructural V1.
// - Utiliza ATR y volatility_z enriquecidos por C1 para calibrar la tolerancia
//   geométrica, con límites para impedir que un shock ensanche excesivamente
//   las zonas.
// - Corrige la detección de rechazos y rupturas usando OHLC y zonas.
// - No mantiene memoria persistente ni atribuye actividad institucional.
//
// IMPORTANTE SOBRE C1
// - C1 exige y conserva volume por compatibilidad con otros consumidores.
// - Este motor NO lee d.volume, NO recibe volumes y NO utiliza volumen en
//   ninguna fórmula. No se debe eliminar volume del contrato global de C1.
// - enrichedCandles entrega ATR por vela y volatility_z contextual; son los
//   campos C1 consumidos aquí.
// - market_regime y market_regime_confidence pertenecen al resultado raíz de
//   C1 y no están en enrichedCandles. No se inventan ni se leen desde la vela.
//   Su análisis contextual puede realizarse en el consumidor que reciba esa
//   metadata explícitamente, sin modificar este motor ni el router.
//
// SEMÁNTICA DE strength
// - strength está normalizado en [0,1].
// - Es una puntuación heurística de evidencia estructural, NO una probabilidad
//   de que el nivel vaya a sostenerse ni una garantía de reacción.
// - Los pesos son coeficientes iniciales explícitos; requieren validación
//   retrospectiva antes de considerarse calibrados empíricamente.
// ============================================================================

export interface SupportResistanceInput {
  /** Apertura por vela; opcional para compatibilidad con llamadas directas antiguas. */
  opens?: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  atr: number[];
  volatility_z: number;
  /** Timestamp nativo de cada vela, si el proveedor lo entrega. */
  timestamps?: Array<number | null>;
}

export type SupportResistanceLevelStatus =
  | 'ACTIVE'
  | 'TESTED'
  | 'BROKEN'
  | 'INDETERMINATE';

export interface SupportResistanceStrengthComponents {
  /** Calidad y cantidad de pivotes independientes, normalizada [0,1]. */
  pivot_quality: number;
  /** Episodios de interacción independientes, normalizados [0,1]. */
  interaction_quality: number;
  /** Efectividad y reacción posterior de los rechazos, normalizada [0,1]. */
  rejection_quality: number;
  /** Compacidad de la zona relativa al ATR, normalizada [0,1]. */
  geometry_quality: number;
  /** Vigencia temporal de la última interacción/pivote, normalizada [0,1]. */
  freshness_quality: number;
}

export interface SupportResistanceLevel {
  /** Referencia única dentro de esta respuesta; no es un ID persistente. */
  level_ref: string;
  type: 'SUPPORT' | 'RESISTANCE';

  /** Precio central real del cluster de pivotes. */
  price: number;
  /** Límites de precio de la zona detectada. */
  zone_low: number;
  zone_high: number;

  /** Fuerza estructural heurística, normalizada [0,1], sin volumen. */
  strength: number;
  strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1';
  strength_components: SupportResistanceStrengthComponents;

  /** Evidencia geométrica del cluster. */
  pivot_count: number;
  pivot_indices: number[];
  origin_index: number;
  last_pivot_index: number;
  origin_timestamp: number | null;
  last_pivot_timestamp: number | null;
  /** Lag geométrico real (k velas posteriores requeridas) y vela donde confirmó el último pivote. */
  confirmation_lag_bars?: number;
  last_pivot_confirmed_index?: number;

  /** Interacciones independientes con la zona dentro de la ventana activa. */
  touches: number;
  rejections: number;
  last_interaction_index: number | null;
  last_interaction_timestamp: number | null;

  /** Distancia absoluta desde el cierre actual hasta el centro del nivel. */
  distance_from_current_price: number;
  /** Distancia normalizada por ATR actual. */
  distance_atr: number;
  /** Relación del nivel con el precio actual. */
  relative_position: 'BELOW' | 'ABOVE' | 'AT_PRICE';

  status: SupportResistanceLevelStatus;
}

export interface SupportResistanceOutput {
  // --------------------------------------------------------------------------
  // CONTRATO HISTÓRICO: se conservan los nueve campos y sus tipos.
  // support_strength / resistance_strength permanecen en escala [0,1].
  // --------------------------------------------------------------------------
  nearest_support: number | null;
  nearest_resistance: number | null;
  support_strength: number;
  resistance_strength: number;
  support_distance: number;
  resistance_distance: number;
  rejection_signal: number;
  level_behavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK';
  zone_width: number;

  // --------------------------------------------------------------------------
  // SALIDA MULTINIVEL: todos los clusters detectados en la ventana actual.
  // --------------------------------------------------------------------------
  support_levels: SupportResistanceLevel[];
  resistance_levels: SupportResistanceLevel[];

  /** Procedencia explícita de la nueva fórmula de fuerza. */
  strength_method: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1';
  /** Dirección del evento de ruptura de la última vela, si existe. */
  break_direction: 'UP' | 'DOWN' | null;
}

interface PivotPoint {
  index: number;
  price: number;
}

interface PivotCluster {
  pivots: PivotPoint[];
  first_price: number;
}

interface RejectionEvidence {
  rejections: number;
  average_reaction_atr: number;
}

export class SupportResistanceEngineV2 implements IModel {
  id = 'math_basic_sr_v2';
  name = 'Soportes & Resistencias V2';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version = '2.3.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'structure' };

  // Parámetros históricos conservados.
  parameters = {
    swing_length_factor: 10000,
    swing_length_min: 2,
    swing_length_max: 8,
    tolerance_atr_multiplier: 0.1,
    rejection_atr_multiplier: 0.7,
    break_atr_multiplier: 0.5,
  };

  load() {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data) || data.length < 10) return null;

    // El router gobierna la ventana. El motor no recorta ni filtra el array.
    const recentData = data;

    // C1 enrichedCandles entrega OHLC + ATR por vela + volatility_z.
    // Intencionalmente NO se lee ni se mapea candle.volume.
    const opens = recentData.map(d => d?.open);
    const highs = recentData.map(d => d?.high);
    const lows = recentData.map(d => d?.low);
    const closes = recentData.map(d => d?.close);
    const atr = recentData.map(d => d?.atr);
    const volatility_z = recentData[recentData.length - 1]?.volatility_z;
    const timestamps = recentData.map(d => {
      const value = d?.time ?? d?.timestamp;
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    });

    const input: SupportResistanceInput = {
      opens,
      highs,
      lows,
      closes,
      atr,
      volatility_z,
      timestamps,
    };

    try {
      const output = SupportResistanceEngineV2.process(
        input,
        this.parameters.swing_length_factor,
        this.parameters.swing_length_min,
        this.parameters.swing_length_max,
        this.parameters.tolerance_atr_multiplier,
        this.parameters.rejection_atr_multiplier,
        this.parameters.break_atr_multiplier,
      );

      // Se conserva la dirección raíz por compatibilidad. El consumidor debe
      // analizar metadata; este motor no decide si se debe operar.
      let direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL' = 'LATERAL';
      if (output.rejection_signal > 0.5) {
        direction = 'ALCISTA';
      } else if (output.rejection_signal < -0.5) {
        direction = 'BAJISTA';
      } else if (output.level_behavior === 'BREAK') {
        if (output.break_direction === 'UP') direction = 'ALCISTA';
        if (output.break_direction === 'DOWN') direction = 'BAJISTA';
      }

      const confidence = Math.abs(output.rejection_signal) * 100;
      return {
        direction,
        confidence: Math.max(0, Math.min(100, confidence)),
        value: output.rejection_signal,
        metadata: {
          ...output,
          current_price: closes[closes.length - 1],
          current_atr: atr[atr.length - 1],
          current_timestamp: timestamps[timestamps.length - 1] ?? null,
          model_type: 'math_basic_sr_v2',
        },
      } as ModelPrediction;
    } catch (error) {
      console.error('Error in SupportResistanceEngineV2 predict:', error);
      return null;
    }
  }

  update(_newData: any) {}
  release() {}

  // ========================================================================
  // PROCESAMIENTO PRINCIPAL
  // ========================================================================

  public static process(
    input: SupportResistanceInput,
    swingLengthFactor: number = 10000,
    swingLengthMin: number = 2,
    swingLengthMax: number = 8,
    toleranceMultiplier: number = 0.1,
    rejectionMultiplier: number = 0.7,
    breakMultiplier: number = 0.5,
  ): SupportResistanceOutput {
    const { opens, highs, lows, closes, atr, volatility_z, timestamps = [] } = input;
    const N = closes.length;

    if (
      N < 10 ||
      highs.length !== N ||
      lows.length !== N ||
      (opens !== undefined && opens.length !== N) ||
      atr.length !== N ||
      (timestamps.length !== 0 && timestamps.length !== N)
    ) {
      throw new Error('SupportResistanceEngineV2: arrays de entrada incompletos o desalineados.');
    }

    if (!Number.isFinite(volatility_z)) {
      throw new Error('SupportResistanceEngineV2: volatility_z inválido.');
    }

    for (let i = 0; i < N; i++) {
      if (
        (opens !== undefined && (!Number.isFinite(opens[i]) || opens[i] < lows[i] || opens[i] > highs[i])) ||
        !Number.isFinite(highs[i]) ||
        !Number.isFinite(lows[i]) ||
        !Number.isFinite(closes[i]) ||
        !Number.isFinite(atr[i]) ||
        atr[i] <= 0 ||
        highs[i] < lows[i] ||
        closes[i] < lows[i] ||
        closes[i] > highs[i]
      ) {
        throw new Error(`SupportResistanceEngineV2: OHLC/ATR inválido en índice ${i}.`);
      }
    }

    const lastPrice = closes[N - 1];
    const currentATR = atr[N - 1];

    // 1. PIVOTES ADAPTATIVOS: parámetros históricos conservados.
    const k = Math.max(
      swingLengthMin,
      Math.min(swingLengthMax, Math.round(currentATR * swingLengthFactor)),
    );

    const pivotHighs: PivotPoint[] = [];
    const pivotLows: PivotPoint[] = [];

    for (let i = k; i < N - k; i++) {
      let isHigh = true;
      let isLow = true;

      for (let j = i - k; j <= i + k; j++) {
        if (i !== j) {
          // Estricto hacia atrás (j < i) para no duplicar pivotes en máximos/mínimos planos consecutivos.
          if (j < i ? highs[j] >= highs[i] : highs[j] > highs[i]) isHigh = false;
          if (j < i ? lows[j] <= lows[i] : lows[j] < lows[i]) isLow = false;
        }
      }

      if (isHigh) pivotHighs.push({ index: i, price: highs[i] });
      if (isLow) pivotLows.push({ index: i, price: lows[i] });
    }

    // 2. TOLERANCIA GEOMÉTRICA CALIBRADA CON C1.
    // volatility_z ajusta la tolerancia, nunca la fuerza del nivel. Se conserva
    // la escala base histórica (ATR × toleranceMultiplier/0.1); únicamente se
    // limita el modificador contextual para evitar ensanchamientos extremos.
    const boundedVolatilityZ = Math.max(-2, Math.min(3, volatility_z));
    const volatilityToleranceFactor = Math.max(
      0.80,
      Math.min(1.30, 1 + boundedVolatilityZ * 0.10),
    );
    const threshold = currentATR * (toleranceMultiplier / 0.1) * volatilityToleranceFactor;

    if (!Number.isFinite(threshold) || threshold <= 0) {
      throw new Error('SupportResistanceEngineV2: threshold de zona inválido.');
    }

    // 3. AGRUPACIÓN HISTÓRICA: conserva comparación respecto al primer pivote.
    const clusterPivots = (pivots: PivotPoint[]): PivotCluster[] => {
      const clusters: PivotCluster[] = [];

      for (const pivot of pivots) {
        let destination: PivotCluster | undefined;
        for (const cluster of clusters) {
          if (Math.abs(cluster.first_price - pivot.price) < threshold) {
            destination = cluster;
            break;
          }
        }

        if (destination) {
          destination.pivots.push(pivot);
        } else {
          clusters.push({ pivots: [pivot], first_price: pivot.price });
        }
      }

      return clusters;
    };

    const resistanceClusters = clusterPivots(pivotHighs);
    const supportClusters = clusterPivots(pivotLows);

    // 4. RECHAZOS: contacto + dirección de aproximación + rechazo observable.
    // Una interacción consecutiva cuenta como un episodio. Un rechazo se
    // cuenta una sola vez por episodio y requiere llegada desde el lado
    // correspondiente y cierre con posición favorable dentro de la vela.
    const inspectInteractions = (
      zoneLow: number,
      zoneHigh: number,
      type: 'SUPPORT' | 'RESISTANCE',
      originIndex: number,
    ): { touches: number; lastInteractionIndex: number | null; rejection: RejectionEvidence } => {
      let touches = 0;
      let rejections = 0;
      let lastInteractionIndex: number | null = null;
      let inTouchEpisode = false;
      let rejectionCountedInEpisode = false;
      const reactionMagnitudes: number[] = [];

      const startIdx = Math.max(1, originIndex);
      for (let i = startIdx; i < N; i++) {
        const candleTouchesZone = highs[i] >= zoneLow && lows[i] <= zoneHigh;

        if (!candleTouchesZone) {
          inTouchEpisode = false;
          rejectionCountedInEpisode = false;
          continue;
        }

        if (!inTouchEpisode) {
          touches++;
          rejectionCountedInEpisode = false;
        }
        inTouchEpisode = true;
        lastInteractionIndex = i;

        if (rejectionCountedInEpisode) continue;

        const candleRange = highs[i] - lows[i];
        if (candleRange <= 0) continue;

        const closePosition = (closes[i] - lows[i]) / candleRange;
        const previousClose = closes[i - 1];
        // Si open está disponible se usa el cuerpo real. Para llamadas directas
        // antiguas sin open, solo se usa la posición del cierre y la mecha.
        const bullishBody = opens !== undefined && closes[i] > opens[i];
        const bearishBody = opens !== undefined && closes[i] < opens[i];
        const lowerWickRatio = (Math.min(opens?.[i] ?? closes[i], closes[i]) - lows[i]) / candleRange;
        const upperWickRatio = (highs[i] - Math.max(opens?.[i] ?? closes[i], closes[i])) / candleRange;

        const isSupportRejection =
          type === 'SUPPORT' &&
          previousClose >= zoneHigh &&
          closePosition >= 0.65 &&
          (bullishBody || lowerWickRatio >= 0.25 || closePosition >= 0.80);

        const isResistanceRejection =
          type === 'RESISTANCE' &&
          previousClose <= zoneLow &&
          closePosition <= 0.35 &&
          (bearishBody || upperWickRatio >= 0.25 || closePosition <= 0.20);

        if (isSupportRejection || isResistanceRejection) {
          rejections++;
          rejectionCountedInEpisode = true;

          // Excursión favorable posterior, medida en ATR de la vela del evento.
          // Se observa hasta tres velas cerradas posteriores; no se extrapola.
          const end = Math.min(N - 1, i + 3);
          let favorableMove = 0;
          if (type === 'SUPPORT') {
            let maxHigh = highs[i];
            for (let j = i + 1; j <= end; j++) maxHigh = Math.max(maxHigh, highs[j]);
            favorableMove = Math.max(0, maxHigh - zoneHigh);
          } else {
            let minLow = lows[i];
            for (let j = i + 1; j <= end; j++) minLow = Math.min(minLow, lows[j]);
            favorableMove = Math.max(0, zoneLow - minLow);
          }

          reactionMagnitudes.push(favorableMove / atr[i]);
        }
      }

      const averageReaction = reactionMagnitudes.length > 0
        ? reactionMagnitudes.reduce((sum, value) => sum + value, 0) / reactionMagnitudes.length
        : 0;

      return {
        touches,
        lastInteractionIndex,
        rejection: {
          rejections,
          average_reaction_atr: averageReaction,
        },
      };
    };

    // 5. FUERZA ESTRUCTURAL. Sin volumen ni proxies de volumen.
    // Pesos explícitos iniciales: pivotes 30%, contactos 20%, rechazos 25%,
    // geometría 15%, vigencia 10%. No son probabilidades ni calibración final.
    const strengthWeights = {
      pivot_quality: 0.30,
      interaction_quality: 0.20,
      rejection_quality: 0.25,
      geometry_quality: 0.15,
      freshness_quality: 0.10,
    } as const;

    const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

    // 6. CONSTRUCCIÓN DE TODOS LOS NIVELES MULTINIVEL.
    const buildLevels = (
      clusters: PivotCluster[],
      type: 'SUPPORT' | 'RESISTANCE',
    ): SupportResistanceLevel[] => {
      const levels = clusters.map((cluster, clusterIndex): SupportResistanceLevel => {
        const pivotPrices = cluster.pivots.map(p => p.price);
        const price = pivotPrices.reduce((sum, value) => sum + value, 0) / pivotPrices.length;
        const minPivotPrice = Math.min(...pivotPrices);
        const maxPivotPrice = Math.max(...pivotPrices);

        // Zona = extensión real de pivotes + media tolerancia por cada lado.
        const zone_low = minPivotPrice - threshold / 2;
        const zone_high = maxPivotPrice + threshold / 2;
        const zoneWidth = zone_high - zone_low;

        const orderedPivots = [...cluster.pivots].sort((a, b) => a.index - b.index);
        const firstPivot = orderedPivots[0];
        const lastPivot = orderedPivots[orderedPivots.length - 1];

        const interaction = inspectInteractions(zone_low, zone_high, type, firstPivot.index);
        const touches = interaction.touches;
        const rejections = interaction.rejection.rejections;

        const currentDistance = Math.abs(lastPrice - price);
        const relative_position: 'BELOW' | 'ABOVE' | 'AT_PRICE' =
          price < lastPrice ? 'BELOW' : price > lastPrice ? 'ABOVE' : 'AT_PRICE';

        // A) Pivotes: rendimiento decreciente + compacidad entre precios.
        const pivotCountScore = 1 - Math.exp(-cluster.pivots.length / 2.5);
        const pivotDispersion = maxPivotPrice - minPivotPrice;
        const pivotCompactness = 1 - clamp01(pivotDispersion / Math.max(threshold, Number.EPSILON));
        const pivotQuality = clamp01(0.65 * pivotCountScore + 0.35 * pivotCompactness);

        // B) Contactos: episodios, no número de velas consecutivas en la zona.
        const interactionQuality = clamp01(1 - Math.exp(-touches / 2.5));

        // C) Rechazos: frecuencia por contacto y magnitud de reacción posterior.
        const rejectionRate = touches > 0 ? clamp01(rejections / touches) : 0;
        const reactionScale = Math.max(2 * rejectionMultiplier, Number.EPSILON);
        const reactionQuality = clamp01(interaction.rejection.average_reaction_atr / reactionScale);
        const rejectionQuality = clamp01(0.70 * rejectionRate + 0.30 * reactionQuality);

        // D) Geometría: penaliza zonas excesivamente anchas frente al ATR.
        // El umbral histórico tiene una escala base cercana a 1 ATR; por eso
        // el límite geométrico se fija en 2.5 ATR y evita anular todas las zonas.
        const zoneWidthAtr = zoneWidth / currentATR;
        const geometryQuality = clamp01(1 - zoneWidthAtr / 2.5);

        // E) Vigencia: antigüedad relativa a la ventana recibida.
        const freshnessAnchor = interaction.lastInteractionIndex ?? lastPivot.index;
        const ageBars = Math.max(0, N - 1 - freshnessAnchor);
        const ageFraction = ageBars / Math.max(1, N - 1);
        const freshnessQuality = clamp01(Math.exp(-3 * ageFraction));

        const strength_components: SupportResistanceStrengthComponents = {
          pivot_quality: pivotQuality,
          interaction_quality: interactionQuality,
          rejection_quality: rejectionQuality,
          geometry_quality: geometryQuality,
          freshness_quality: freshnessQuality,
        };

        const strength = clamp01(
          strengthWeights.pivot_quality * pivotQuality +
          strengthWeights.interaction_quality * interactionQuality +
          strengthWeights.rejection_quality * rejectionQuality +
          strengthWeights.geometry_quality * geometryQuality +
          strengthWeights.freshness_quality * freshnessQuality,
        );

        let status: SupportResistanceLevelStatus = touches > 0 ? 'TESTED' : 'ACTIVE';
        if (type === 'SUPPORT' && lastPrice < zone_low - currentATR * breakMultiplier) {
          status = 'BROKEN';
        } else if (type === 'RESISTANCE' && lastPrice > zone_high + currentATR * breakMultiplier) {
          status = 'BROKEN';
        }

        const safeTimestamp = (index: number): number | null => {
          const value = timestamps[index];
          return typeof value === 'number' && Number.isFinite(value) ? value : null;
        };

        return {
          level_ref: `${type}_${clusterIndex + 1}_P${firstPivot.index}_${price.toFixed(5)}`,
          type,
          price,
          zone_low,
          zone_high,
          strength: Number(strength.toFixed(6)),
          strength_basis: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
          strength_components: {
            pivot_quality: Number(pivotQuality.toFixed(6)),
            interaction_quality: Number(interactionQuality.toFixed(6)),
            rejection_quality: Number(rejectionQuality.toFixed(6)),
            geometry_quality: Number(geometryQuality.toFixed(6)),
            freshness_quality: Number(freshnessQuality.toFixed(6)),
          },
          pivot_count: cluster.pivots.length,
          pivot_indices: orderedPivots.map(p => p.index),
          origin_index: firstPivot.index,
          last_pivot_index: lastPivot.index,
          origin_timestamp: safeTimestamp(firstPivot.index),
          last_pivot_timestamp: safeTimestamp(lastPivot.index),
          confirmation_lag_bars: k,
          last_pivot_confirmed_index: lastPivot.index + k,
          touches,
          rejections,
          last_interaction_index: interaction.lastInteractionIndex,
          last_interaction_timestamp: interaction.lastInteractionIndex === null
            ? null
            : safeTimestamp(interaction.lastInteractionIndex),
          distance_from_current_price: currentDistance,
          distance_atr: currentDistance / currentATR,
          relative_position,
          status,
        };
      });

      // Cercanía primero; la fuerza no altera la ordenación de niveles.
      return levels.sort((a, b) => a.distance_from_current_price - b.distance_from_current_price);
    };

    const supportLevels = buildLevels(supportClusters, 'SUPPORT');
    const resistanceLevels = buildLevels(resistanceClusters, 'RESISTANCE');

    // 7. NIVELES MÁS CERCANOS: conserva los campos históricos.
    const nearestResistance = resistanceLevels
      .filter(level => level.price > lastPrice)
      .reduce((nearest, level) => level.price < nearest ? level.price : nearest, Infinity);

    const nearestSupport = supportLevels
      .filter(level => level.price < lastPrice)
      .reduce((nearest, level) => level.price > nearest ? level.price : nearest, -Infinity);

    const nearestSupportLevel = Number.isFinite(nearestSupport)
      ? supportLevels.find(level => level.price === nearestSupport) ?? null
      : null;
    const nearestResistanceLevel = Number.isFinite(nearestResistance)
      ? resistanceLevels.find(level => level.price === nearestResistance) ?? null
      : null;

    const supportStrength = nearestSupportLevel?.strength ?? 0;
    const resistanceStrength = nearestResistanceLevel?.strength ?? 0;

    // 8. DISTANCIAS HISTÓRICAS NORMALIZADAS POR ATR.
    const supportDistance = Number.isFinite(nearestSupport)
      ? Math.tanh((lastPrice - nearestSupport) / currentATR)
      : 0;
    const resistanceDistance = Number.isFinite(nearestResistance)
      ? Math.tanh((nearestResistance - lastPrice) / currentATR)
      : 0;

    // 9. BREAK / FAKE_BREAK: evalúa zonas de todos los niveles, no el nivel
    //    seleccionado al otro lado del precio (que hacía inalcanzable BREAK).
    const previousClose = closes[N - 2];
    const currentHigh = highs[N - 1];
    const currentLow = lows[N - 1];
    let behavior: 'HOLD' | 'BREAK' | 'FAKE_BREAK' = 'HOLD';
    let breakDirection: 'UP' | 'DOWN' | null = null;

    const upwardBreak = resistanceLevels.some(level =>
      previousClose <= level.zone_high &&
      lastPrice > level.zone_high + currentATR * breakMultiplier,
    );
    const downwardBreak = supportLevels.some(level =>
      previousClose >= level.zone_low &&
      lastPrice < level.zone_low - currentATR * breakMultiplier,
    );

    if (upwardBreak) {
      behavior = 'BREAK';
      breakDirection = 'UP';
    } else if (downwardBreak) {
      behavior = 'BREAK';
      breakDirection = 'DOWN';
    } else {
      const falseUpwardBreak = resistanceLevels.some(level =>
        currentHigh > level.zone_high + currentATR * breakMultiplier &&
        lastPrice <= level.zone_high,
      );
      const falseDownwardBreak = supportLevels.some(level =>
        currentLow < level.zone_low - currentATR * breakMultiplier &&
        lastPrice >= level.zone_low,
      );

      if (falseUpwardBreak || falseDownwardBreak) {
        behavior = 'FAKE_BREAK';
      }
    }

    // 10. REJECTION_SIGNAL: fuerza estructural × tasa de rechazos.
    // Solo se expresa cuando el nivel correspondiente está próximo (<0.3 en
    // la distancia tanh histórica). No representa una decisión de operación.
    let rejection = 0;
    const supportRejectionEvidence = nearestSupportLevel && nearestSupportLevel.touches > 0
      ? nearestSupportLevel.rejections / nearestSupportLevel.touches
      : 0;
    const resistanceRejectionEvidence = nearestResistanceLevel && nearestResistanceLevel.touches > 0
      ? nearestResistanceLevel.rejections / nearestResistanceLevel.touches
      : 0;

    const supportSignal = supportDistance < 0.3
      ? supportStrength * clamp01(supportRejectionEvidence)
      : 0;
    const resistanceSignal = resistanceDistance < 0.3
      ? resistanceStrength * clamp01(resistanceRejectionEvidence)
      : 0;

    if (supportSignal > 0 || resistanceSignal > 0) {
      rejection = supportSignal >= resistanceSignal ? supportSignal : -resistanceSignal;
    }

    return {
      // Nueve campos históricos preservados.
      nearest_support: Number.isFinite(nearestSupport) ? nearestSupport : null,
      nearest_resistance: Number.isFinite(nearestResistance) ? nearestResistance : null,
      support_strength: Number(supportStrength.toFixed(6)),
      resistance_strength: Number(resistanceStrength.toFixed(6)),
      support_distance: Number(supportDistance.toFixed(6)),
      resistance_distance: Number(resistanceDistance.toFixed(6)),
      rejection_signal: Number(rejection.toFixed(6)),
      level_behavior: behavior,
      // Conserva el significado histórico de zona_width: tolerancia de cluster.
      zone_width: threshold,

      support_levels: supportLevels,
      resistance_levels: resistanceLevels,
      strength_method: 'GEOMETRIC_STRUCTURAL_EVIDENCE_V1',
      break_direction: breakDirection,
    };
  }
}
