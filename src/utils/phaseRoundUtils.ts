import { MeritRecord, PhaseType, RoundType } from '../types/admission';

export const ADMISSION_PHASES: Array<{ id: PhaseType; label: string; badge: string }> = [
  { id: 'phase_1', label: 'Phase I', badge: 'Phase-I' },
  { id: 'phase_2', label: 'Phase II', badge: 'Phase-II' },
  { id: 'phase_3', label: 'Phase III', badge: 'Phase-III' },
];

export const SELECTION_ROUNDS: Array<{ id: RoundType; shortLabel: string; label: string }> = [
  { id: 'selection_round_1', shortLabel: 'Round I', label: 'Selection Round I' },
  { id: 'selection_round_2', shortLabel: 'Round II', label: 'Selection Round II' },
  { id: 'selection_round_3', shortLabel: 'Round III', label: 'Selection Round III' },
];

export const SPOT_ROUNDS: Array<{ id: RoundType; shortLabel: string; label: string }> = [
  { id: 'spot_round_1', shortLabel: 'Spot Admission', label: 'Spot Reporting (Spot Admission)' },
  { id: 'waiting_list', shortLabel: 'Waiting List', label: 'Spot Reporting (Waiting List)' },
];

export const isSelectionRoundType = (roundType?: string): boolean => {
  return (
    roundType === 'selection_round_1' ||
    roundType === 'selection_round_2' ||
    roundType === 'selection_round_3'
  );
};

export const isSpotRoundType = (roundType?: string): boolean => {
  return (
    roundType === 'spot_round_1' ||
    roundType === 'spot_round_2' ||
    roundType === 'waiting_list'
  );
};

/**
 * Returns true ONLY for records uploaded under Selection Rounds (OIC Reporting Console).
 * Strictly excludes Spot Reporting / Waiting List records.
 */
export const belongsToOicReportingConsole = (
  record: Pick<MeritRecord, 'roundType' | 'reportingConsole' | 'spotDestination'>
): boolean => {
  if (record.reportingConsole === 'oic_spot_reporting') return false;
  if (isSpotRoundType(record.roundType)) return false;
  if (record.spotDestination) return false;
  return isSelectionRoundType(record.roundType) || record.reportingConsole === 'oic_reporting';
};

/**
 * Returns true ONLY for records uploaded under Spot Reporting (OIC Spot Reporting Console).
 * Strictly excludes Selection Round records.
 */
export const belongsToOicSpotReportingConsole = (
  record: Pick<MeritRecord, 'roundType' | 'reportingConsole'>
): boolean => {
  if (record.reportingConsole === 'oic_reporting') return false;
  if (isSelectionRoundType(record.roundType)) return false;
  return isSpotRoundType(record.roundType) || record.reportingConsole === 'oic_spot_reporting';
};

export const getRecordPhase = (record: Pick<MeritRecord, 'phase' | 'roundType'>): PhaseType => {
  if (record.phase === 'phase_1' || record.phase === 'phase_2' || record.phase === 'phase_3') {
    return record.phase;
  }
  if (record.roundType === 'selection_round_2') return 'phase_2';
  if (
    record.roundType === 'selection_round_3' ||
    record.roundType === 'spot_round_1' ||
    record.roundType === 'spot_round_2' ||
    record.roundType === 'waiting_list'
  ) {
    return 'phase_3';
  }
  return 'phase_1';
};

export const formatPhaseLabel = (phase?: string): string => {
  if (phase === 'phase_1') return 'Phase I';
  if (phase === 'phase_2') return 'Phase II';
  if (phase === 'phase_3') return 'Phase III';
  return 'Phase I';
};

export const formatRoundLabel = (roundType?: string): string => {
  switch (roundType) {
    case 'selection_round_1':
      return 'Selection Round I';
    case 'selection_round_2':
      return 'Selection Round II';
    case 'selection_round_3':
      return 'Selection Round III';
    case 'spot_round_1':
      return 'Spot Reporting';
    case 'spot_round_2':
      return 'Spot Reporting (Round II)';
    case 'waiting_list':
      return 'Waiting List';
    default:
      return (roundType || 'Merit Selection').replace(/_/g, ' ');
  }
};
