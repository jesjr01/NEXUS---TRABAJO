export const VALID_CATEGORIES = [
  'time_series',
  'risk',
  'complexity',
  'probabilistic',
  'trend',
  'volatility',
  'structure',
  'volume',
  'experimental',
  'combined',
  'strategy',
  'geometry',
  'directional_movement',
  'micro_direction'
];

export function validateModelCategory(model: any): void {
  if (!model?.metadata || !model.metadata.category) {
    throw new Error(
      "[CAPA 3 ERROR] Model without metadata.category: " + model.name
    );
  }

  if (!VALID_CATEGORIES.includes(model.metadata.category)) {
    throw new Error(
      "[CAPA 3 ERROR] Invalid category in model: " + model.name
    );
  }
}
