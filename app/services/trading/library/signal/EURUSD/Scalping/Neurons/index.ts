export {
  evaluateTrendContinua,
  DEFAULT_CONFIG as TREND_CONTINUA_DEFAULT_CONFIG,
  type ContinuityStatus,
  type WaitingFor as TrendContinuaWaitingFor,
  type NotApplicableReason as TrendContinuaNotApplicableReason,
  type Check as TrendContinuaCheck,
  type WallContext as TrendContinuaWallContext,
  type NeuronaContinuidadOutput,
  type TrendContinuaInput,
  type TrendContinuaConfig,
} from './01_TrendContinua';

export {
  evaluateReversion,
  resetReversionOpportunityMemory,
  DEFAULT_CONFIG as REVERSION_DEFAULT_CONFIG,
  type ReversalVerdict,
  type WaitingFor as ReversionWaitingFor,
  type NotApplicableReason as ReversionNotApplicableReason,
  type Check as ReversionCheck,
  type WallContext as ReversionWallContext,
  type NeuronaReversionOutput,
  type ReversionInput,
  type ReversionConfig,
} from './02_Reversion';

export {
  evaluatePullback,
  resetPullbackOpportunityMemory,
  DEFAULT_CONFIG as PULLBACK_DEFAULT_CONFIG,
  type PullbackVerdict,
  type WaitingFor as PullbackWaitingFor,
  type NotApplicableReason as PullbackNotApplicableReason,
  type Check as PullbackCheck,
  type WallContext as PullbackWallContext,
  type NeuronaPullbackOutput,
  type PullbackNeuronInput,
  type PullbackNeuronConfig,
} from './03_Pullback';

export {
  evaluateRebote,
  resetReboteMemory,
  DEFAULT_CONFIG as REBOTE_DEFAULT_CONFIG,
  type ReboteVerdict,
  type WaitingFor as ReboteWaitingFor,
  type NotApplicableReason as ReboteNotApplicableReason,
  type Check as ReboteCheck,
  type WallContext as ReboteWallContext,
  type NeuronaReboteOutput,
  type ReboteInput,
  type ReboteConfig,
} from './04_Rebote';

export {
  evaluateRuptura,
  resetRupturaMemory,
  DEFAULT_CONFIG as RUPTURA_DEFAULT_CONFIG,
  type RupturaVerdict,
  type WaitingFor as RupturaWaitingFor,
  type NotApplicableReason as RupturaNotApplicableReason,
  type Check as RupturaCheck,
  type WallContext as RupturaWallContext,
  type NeuronaRupturaOutput,
  type RupturaInput,
  type RupturaConfig,
} from './05_Ruptura';

export { NeuronaEspacioOperativo } from './N_GEO_01';
export { NeuronaBarreraInmediata } from './N_GEO_02';
export { NeuronaTPCandidatos }     from './N_GEO_03';
export { NeuronaSLMinimo }         from './N_GEO_04';
export {
  evaluateNGeo05,
  toK2NGeo05Envelope,
  type NGeo05Verdict,
  type NGeo05Direction,
  type NGeo05DirectionSource,
  type NGeo05WallType,
  type NGeo05ForceClass,
  type NGeo05WallClass,
  type NGeo05Timeframe,
  type NGeo05C4Level,
  type NGeo05M5Obstacle,
  type NGeo05M5Structure,
  type NGeo05M15Structure,
  type NGeo05H1Structure,
  type NGeo05StructureInput,
  type NGeo05EnrichedCandle,
  type NGeo05C1M5,
  type NGeo05C1Input,
  type NGeo05MicroDirectionInput,
  type NGeo05MicroDirectionEvidence,
  type NGeo05ImpulseInput,
  type NGeo05TriggerInput,
  type NGeo05Input,
  type NGeo05FirstWall,
  type NGeo05Output,
  type NGeo05K2Envelope,
} from './NGeo05RuptureNeuron';

export {
  evaluateL01DefensaLimite,
  evaluateL01ExpansionBreakout,
  evaluateL01PostEntryPhaseB,
  resetL01DefensaLimiteMemory,
  DEFAULT_CONFIG as L01_DEFENSA_LIMITE_DEFAULT_CONFIG,
  type L01Verdict,
  type L01BreakoutCapacityState,
  type L01LimitingWallRole,
  type L01ExecutionCostsInput,
  type L01GroupedWallGeometry,
  type L01ExpansionBreakoutEvaluation,
  type L01WallBreakoutMetadata,
  type L01DefensaLimiteInput,
  type NeuronaL01DefensaLimiteOutput,
  type L01PostEntryPhaseBReport,
  type L01DefensaLimiteConfig,
} from './L01_DefensaLimite';

export {
  evaluateL02RecorridoInterior,
  resetL02RecorridoInteriorMemory,
  DEFAULT_CONFIG as L02_RECORRIDO_INTERIOR_DEFAULT_CONFIG,
  type L02RegimenEstado,
  type L02Verdict,
  type L02WaitingFor,
  type L02NotApplicableReason,
  type L02WallContext,
  type L02LimitingWallRole,
  type L02Check,
  type L02RecorridoInteriorInput,
  type L02RecorridoInteriorConfig,
  type NeuronaL02RecorridoInteriorOutput,
} from './L02_RecorridoInterior';
