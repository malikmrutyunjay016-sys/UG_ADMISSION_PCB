import { MeritRecord, StudentMilestones } from '../types/admission';
import { getTokenForCandidate } from './tokenManager';
import { formatPhaseLabel, formatRoundLabel, getRecordPhase } from './phaseRoundUtils';

export const formatMilestoneTimestamp = (raw?: string): string => {
  if (!raw || !raw.trim()) return '';
  const trimmed = raw.trim();
  // If already a human-readable date/time (e.g. YYYY-MM-DD 10:15:00 AM), return cleanly
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime()) && trimmed.includes('T')) {
    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
  return trimmed;
};

/**
 * Computes the authoritative 4 e-Admission milestones for a candidate record,
 * preserving prior completion timestamps while reflecting completions, holds,
 * rejections, and undos across Reporting, Verification, and Roll Allotment.
 */
export const computeStudentMilestones = (
  record: MeritRecord,
  previousRecord?: MeritRecord
): StudentMilestones => {
  const prevMilestones = previousRecord?.milestones || record.milestones;
  const phaseLabel = formatPhaseLabel(getRecordPhase(record));
  const roundLabel = formatRoundLabel(record.roundType);
  const phaseRoundLabel = `${phaseLabel} · ${roundLabel}`;
  const subjectName = record.majorSubject || record.subject || 'Honours';
  const streamName = record.stream || 'UG';
  const token = getTokenForCandidate(record);
  const roll = (record.rollNumber || '').trim();
  const nowIso = record.updatedAt || new Date().toISOString();

  // 01. Provisional Selection
  const isWaiting = record.status === 'Waiting';
  const provisionalCompleted = !isWaiting;
  const provisionalSelection = {
    completed: provisionalCompleted,
    status: (provisionalCompleted ? 'Completed' : 'Pending') as 'Completed' | 'Pending',
    completedAt: provisionalCompleted
      ? prevMilestones?.provisionalSelection?.completedAt || record.admissionDate || nowIso
      : '',
    details: provisionalCompleted
      ? `Provisionally selected in ${phaseRoundLabel} for ${streamName} (${subjectName})${
          record.rank ? ` · Merit Rank #${record.rank}` : ''
        }.`
      : `Listed in ${phaseRoundLabel} Waiting List for ${streamName} (${subjectName}). Awaiting seat allotment.`,
    reference: provisionalCompleted ? phaseRoundLabel : `${phaseLabel} · Waiting List`,
  };

  // 02. Report at College
  const isReportedStatus =
    record.status === 'Reported' ||
    record.status === 'Document Verification Pending' ||
    record.status === 'Reported & Verified' ||
    record.status === 'Admission Confirmed';

  const isRejectedAfterReporting =
    record.status === 'Rejected' &&
    (token > 0 ||
      Boolean(record.reportingDate) ||
      Boolean(prevMilestones?.reportAtCollege?.completed));

  const isAbsent = record.status === 'Absent';
  const reportCompleted = isReportedStatus || isRejectedAfterReporting;

  let reportTimestamp = '';
  if (reportCompleted) {
    reportTimestamp =
      prevMilestones?.reportAtCollege?.completed && prevMilestones.reportAtCollege.completedAt
        ? prevMilestones.reportAtCollege.completedAt
        : record.reportingDate
        ? `${record.reportingDate}${record.reportingTime ? ` ${record.reportingTime}` : ''}`
        : nowIso;
  }

  const reportAtCollege = {
    completed: reportCompleted,
    status: (reportCompleted ? 'Completed' : isAbsent ? 'Hold' : 'Pending') as
      | 'Completed'
      | 'Hold'
      | 'Pending',
    completedAt: reportTimestamp,
    details: reportCompleted
      ? `Reported at Panchayat College, Baragada (${streamName} Desk)${
          token > 0 ? ` · Daily Token #${token} issued` : ''
        }.`
      : isAbsent
      ? `Marked Absent during reporting schedule${
          record.reportingDate ? ` (${record.reportingDate})` : ''
        }.`
      : `Report physically at Panchayat College, Baragada (${streamName} Desk) for attendance & token issuance.`,
    reference: reportCompleted
      ? token > 0
        ? `Token #${token}`
        : 'Reported'
      : isAbsent
      ? 'Absent'
      : '',
  };

  // 03. Physical Document Verification
  const isVerifiedStatus =
    record.status === 'Reported & Verified' ||
    record.status === 'Admission Confirmed' ||
    (Boolean(roll) && record.status !== 'Rejected');
  const isRejected = record.status === 'Rejected';
  const isDocPending = record.status === 'Document Verification Pending';

  let verificationCompletedAt = '';
  if (isVerifiedStatus) {
    verificationCompletedAt =
      prevMilestones?.physicalDocumentVerification?.completed &&
      prevMilestones.physicalDocumentVerification.completedAt
        ? prevMilestones.physicalDocumentVerification.completedAt
        : nowIso;
  }

  const physicalDocumentVerification = {
    completed: isVerifiedStatus,
    status: (isVerifiedStatus
      ? 'Completed'
      : isRejected
      ? 'Rejected'
      : isDocPending
      ? 'Hold'
      : 'Pending') as 'Completed' | 'Rejected' | 'Hold' | 'Pending',
    completedAt: verificationCompletedAt,
    details: isVerifiedStatus
      ? 'Original CLC, +2 Marksheet, and required certificates physically verified and approved.'
      : isRejected
      ? record.notes || 'Verification discrepancy reported or admission denied by Verification Officer.'
      : isDocPending
      ? record.notes || 'Document deficiency flagged. Verification on hold pending submission.'
      : reportCompleted
      ? 'In verification queue for physical scrutiny of original certificates at Verification Officer Desk.'
      : 'Original documents will be verified after physical reporting at college.',
    reference: isVerifiedStatus
      ? 'Verified'
      : isRejected
      ? record.notes?.includes('ERROR REPORTED')
        ? 'Error Reported'
        : 'Admission Denied'
      : isDocPending
      ? 'Deficiency Hold'
      : '',
  };

  // 04. Final Roll Number Allocation
  const rollCompleted = Boolean(roll) || record.status === 'Admission Confirmed';
  let rollCompletedAt = '';
  if (rollCompleted) {
    rollCompletedAt =
      record.rollAllottedAt ||
      (prevMilestones?.finalRollNumberAllocation?.completed &&
        prevMilestones.finalRollNumberAllocation.completedAt) ||
      nowIso;
  }

  const finalRollNumberAllocation = {
    completed: rollCompleted,
    status: (rollCompleted ? 'Completed' : 'Pending') as 'Completed' | 'Pending',
    completedAt: rollCompletedAt,
    details: rollCompleted
      ? roll
        ? `College Class Roll Number ${roll} allotted${
            record.rollAllottedBy ? ` by ${record.rollAllottedBy}` : ''
          }. Admission confirmed.`
        : 'Final admission confirmed by college administration.'
      : 'Final College Class Roll Number will be allocated after physical document verification.',
    reference: rollCompleted ? (roll ? `Roll No: ${roll}` : 'Admission Confirmed') : '',
  };

  return {
    provisionalSelection,
    reportAtCollege,
    physicalDocumentVerification,
    finalRollNumberAllocation,
  };
};

/**
 * Returns a copy of the MeritRecord with its persisted `milestones` field synchronized.
 */
export const syncRecordMilestones = (
  record: MeritRecord,
  previousRecord?: MeritRecord
): MeritRecord => {
  return {
    ...record,
    milestones: computeStudentMilestones(record, previousRecord),
  };
};
