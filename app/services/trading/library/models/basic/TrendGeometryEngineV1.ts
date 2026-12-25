import { IModel, ModelDomain, ModelCategory, ModelPrediction } from '../../core/interfaces';

export interface CandleInput {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  atr: number;
}

export interface CandleGeometry {
  index: number;
  type: 'BULLISH' | 'BEARISH' | 'DOJI';
  body_size: number;
  upper_wick: number;
  lower_wick: number;
  total_range: number;
}

export interface PivotPoint {
  type: 'FLOOR' | 'CEILING';
  price: number;
  candle_index: number;
  confirmed_at_index: number;
  time: number;
}

export interface GeometryOutput {
  candles: CandleGeometry[];
  pivots: PivotPoint[];
  current_atr: number;
}

export class TrendGeometryEngineV1 implements IModel {
  id: string = 'math_basic_geometry_v1';
  name: string = 'Trend Geometry Engine V1';
  domain: ModelDomain = 'basic';
  category: ModelCategory = 'Basic';
  version: string = '1.0.0';
  status: 'active' | 'inactive' = 'active';
  metadata = { category: 'geometry' };

  parameters = {
    lookback_window: 5
  };

  load(): void {}

  predict(data: any[]): ModelPrediction | null {
    if (!Array.isArray(data) || data.length < this.parameters.lookback_window) {
      return null;
    }

    const candlesInput: CandleInput[] = [];
    for (let i = 0; i < data.length; i++) {
      const c = data[i];
      if (
        !c ||
        typeof c.open !== 'number' || !Number.isFinite(c.open) ||
        typeof c.high !== 'number' || !Number.isFinite(c.high) ||
        typeof c.low !== 'number' || !Number.isFinite(c.low) ||
        typeof c.close !== 'number' || !Number.isFinite(c.close)
      ) {
        return null;
      }
      const atr = typeof c.atr === 'number' && Number.isFinite(c.atr) && c.atr > 0
        ? c.atr
        : 0.0001;

      candlesInput.push({
        time: typeof c.time === 'number' ? c.time : i,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        atr
      });
    }

    const output = TrendGeometryEngineV1.process(candlesInput);
    if (!output) return null;

    return {
      direction: 'LATERAL',
      confidence: 100,
      value: 0,
      metadata: output as any
    };
  }

  update(newData: any): void {}
  release(): void {}

  /**
   * Procesa el array de velas y devuelve la geometría y los pivotes.
   * @param data Array de velas (ordenadas de más antigua a más reciente).
   */
  public static process(data: CandleInput[]): GeometryOutput | null {
    const n = data.length;
    
    // Validación mínima: necesitamos al menos 5 velas para un fractal
    if (n < 5) return null;

    const candles: CandleGeometry[] = [];
    const pivots: PivotPoint[] = [];
    const currentAtr = data[n - 1].atr;

    // 1. Extraer Geometría de TODAS las velas
    for (let i = 0; i < n; i++) {
      const c = data[i];
      const body = Math.abs(c.close - c.open);
      const upper = c.high - Math.max(c.open, c.close);
      const lower = Math.min(c.open, c.close) - c.low;
      
      let type: 'BULLISH' | 'BEARISH' | 'DOJI' = 'DOJI';
      if (c.close > c.open) type = 'BULLISH';
      else if (c.close < c.open) type = 'BEARISH';

      candles.push({
        index: i,
        type,
        body_size: body,
        upper_wick: upper,
        lower_wick: lower,
        total_range: c.high - c.low
      });
    }

    // 2. Detectar Pivotes (Fractales) SIN REPINTADO
    // Empezamos en i=2 y terminamos en n-3 para tener 2 velas a cada lado
    for (let i = 2; i < n - 2; i++) {
      const current = data[i];

      // Fórmula de Techo (>= para permitir Dobles Techos exactos)
      const isCeiling = 
        current.high >= data[i - 1].high &&
        current.high >= data[i - 2].high &&
        current.high >= data[i + 1].high &&
        current.high >= data[i + 2].high;

      if (isCeiling) {
        pivots.push({
          type: 'CEILING',
          price: current.high,
          candle_index: i,
          confirmed_at_index: i + 2, // Se confirma 2 velas después
          time: current.time
        });
      }

      // Fórmula de Piso (<= para permitir Dobles Pisos exactos)
      const isFloor = 
        current.low <= data[i - 1].low &&
        current.low <= data[i - 2].low &&
        current.low <= data[i + 1].low &&
        current.low <= data[i + 2].low;

      if (isFloor) {
        pivots.push({
          type: 'FLOOR',
          price: current.low,
          candle_index: i,
          confirmed_at_index: i + 2,
          time: current.time
        });
      }
    }

    // Ordenar pivotes cronológicamente por si acaso
    pivots.sort((a, b) => a.candle_index - b.candle_index);

    return {
      candles,
      pivots,
      current_atr: currentAtr
    };
  }
}

export { TrendGeometryEngineV1 as PureGeometryEngine };
