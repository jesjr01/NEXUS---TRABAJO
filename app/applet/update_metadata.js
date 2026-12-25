const fs = require('fs');
const path = require('path');

const models = [
  { file: 'Statistical/ARIMAModel.ts', category: 'time_series' },
  { file: 'Volatility/GARCHModel.ts', category: 'volatility' },
  { file: 'Statistical/HMMModel.ts', category: 'probabilistic' },
  { file: 'Statistical/MonteCarloSimulationModel.ts', category: 'risk' },
  { file: 'Statistical/VaRCVaRModel.ts', category: 'risk' },
  { file: 'Statistical/PermutationEntropyModelV1.ts', category: 'complexity' },
  { file: 'Statistical/HurstExponentModel.ts', category: 'complexity' },
  { file: 'structure/MFDFAHurstModelV1.ts', category: 'structure' },
  { file: 'probabilistic/ProbabilisticDirectionModelV1.ts', category: 'probabilistic' },
  { file: 'trend/KalmanTrendV2Model.ts', category: 'trend' },
  { file: 'trend/KalmanAdaptiveBandsModelV1.ts', category: 'trend' },
  { file: 'Volume/OrderFlowImbalanceModel.ts', category: 'volume' },
  { file: 'experimental/QuantumOscillatorModelV1.ts', category: 'experimental' },
  { file: 'Statistical/InefficiencyDetectionModelV1.ts', category: 'complexity' },
  { file: 'structure/HiguchiFractalDimensionModelV1.ts', category: 'structure' }
];

const basePath = path.join(__dirname, 'app/services/trading/library/models/cuantitativos');

for (const model of models) {
  const filePath = path.join(basePath, model.file);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    continue;
  }

  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('metadata = { category:')) {
    console.log(`Already updated: ${model.file}`);
    continue;
  }

  const statusRegex = /(status(?:\s*:\s*['"]active['"]\s*\|\s*['"]inactive['"])?\s*=\s*['"](?:active|inactive)['"]\s*;)/;
  
  if (statusRegex.test(content)) {
    content = content.replace(statusRegex, `$1\n  metadata = { category: '${model.category}' };`);
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated: ${model.file}`);
  } else {
    console.error(`Status not found in: ${model.file}`);
  }
}
