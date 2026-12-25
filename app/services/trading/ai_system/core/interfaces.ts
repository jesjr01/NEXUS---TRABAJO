export type ModelDomain = 'ai';
export type ModelCategory = 'NeuralNetworks' | 'Transformers' | 'Ensemble' | 'Custom';

export interface ModelPrediction {
  direction: 'ALCISTA' | 'BAJISTA' | 'LATERAL';
  confidence: number; // 0 to 100
  value?: number;
  metadata?: Record<string, any>;
}

export interface IModel {
  id: string;
  name: string;
  domain: ModelDomain;
  category: ModelCategory;
  version: string;
  status: 'active' | 'inactive';
  parameters: Record<string, any>;
  metadata?: {
    category: string;
    [key: string]: any;
  };

  load(): Promise<void> | void;
  predict(data: any[]): ModelPrediction | null;
  update(newData: any): void;
  release(): void;
}
