import { VALID_CATEGORIES } from '../utils/modelValidation';

export function assertModelContract(model: any): void {

  if (!model) {
    throw new Error('[MODEL CONTRACT ERROR] Model is undefined');
  }

  if (!model.metadata) {
    throw new Error('[MODEL CONTRACT ERROR] Missing metadata');
  }

  if (!model.metadata.category) {
    throw new Error('[MODEL CONTRACT ERROR] Missing metadata.category: ' + model.name);
  }

  if (!VALID_CATEGORIES.includes(model.metadata.category)) {
    throw new Error(
      `[MODEL CONTRACT ERROR] Invalid category: ${model.metadata.category} in ${model.name}`
    );
  }

}
