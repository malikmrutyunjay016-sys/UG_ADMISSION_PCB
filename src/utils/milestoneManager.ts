import { MeritRecord, StudentMilestones } from '../types/admission';
import { getTokenForCandidate } from './tokenManager';
import { formatPhaseLabel, formatRoundLabel, getRecordPhase, isSpotRoundType } from './phaseRoundUtils';

const isShiftRangeString = (val?: string): boolean => {
  if (!val) return false;
  return /\d{1,2}:\d{2}\s*(?:AM|PM)?\s*-\s*\d{1,2}:\d{2}/i.test(val);
};

export interface SplitMilestoneDateTime {
  date: string;
  time: string;
  dateTime: string;
}

/**
 * Splits a milestone timestamp (ISO string, YYYY-MM-DD HH:MM:SS AM/PM, or YYYY-MM-DD)
 * into clean Date, Time, and combined Date & Time display strings for UI and Excel exports.
 */
export const splitMilestoneDateAndTime = (raw?: string): SplitMilestoneDateTime => {
  if (!raw || !raw.trim()) {
    return { date: '', time: '', dateTime: '' };
  }
  const trimmed = raw.trim();

  // Bare YYYY-MM-DD date only
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const dateStr = parsed.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      return { date: dateStr, time: '', dateTime: dateStr };
    }
    return { date: trimmed, time: '', dateTime: trimmed };
  }

  // Standard ISO timestamp (e.g. 2026-12-14T14:34:15.123Z)
  if (trimmed.includes('T')) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const dateStr = parsed.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timeStr = parsed.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return {
        date: dateStr,
        time: timeStr,
        dateTime: `${dateStr}, ${timeStr}`,
      };
    }
  }

  // Combined "YYYY-MM-DD <time>" format
  const dateAndTimeMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
  if (dateAndTimeMatch) {
    const parsed = new Date(`${dateAndTimeMatch[1]}T00:00:00`);
    const dateStr = !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : dateAndTimeMatch[1];
    const timePart = dateAndTimeMatch[2].trim();
    return {
      date: dateStr,
      time: timePart,
      dateTime: `${dateStr}, ${timePart}`,
    };
  }

  // Fallback for any other parseable date string
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const dateStr = parsed.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timeStr = parsed.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    return {
      date: dateStr,
      time: timeStr,
      dateTime: `${dateStr}, ${timeStr}`,
    };
  }

  return { date: trimmed, time: '', dateTime: trimmed };
};

export const formatMilestoneTimestamp = (raw?: string): string => {
  return splitMilestoneDateAndTime(raw).dateTime;
};

/**
 * Computes the authoritative 4 e-Admission milestones for a candidate record,
 * preserving prior completion Date & Time timestamps while recording exact Date & Time
 * across Selection, Physical Reporting, Document Verification, and Roll Allotment.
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
  const isSpot = isSpotRoundType(record.roundType);
  const nowIso = record.updatedAt || new Date().toISOString();

  // 01. Provisional Selection
  const isWaiting =
    record.status === 'Waiting' ||
    (isSpot && record.spotPublished === true && record.spotListCategory === 'waiting_list');
  const provisionalCompleted = !isWaiting;

  let provisionalCompletedAt = '';
  if (provisionalCompleted) {
    const prevProvAt = prevMilestones?.provisionalSelection?.completed
      ? prevMilestones.provisionalSelection.completedAt
      : '';
    if (prevProvAt && (prevProvAt.includes('T') || prevProvAt.includes(':'))) {
      provisionalCompletedAt = prevProvAt;
    } else if (isSpot && record.spotPublished && record.spotPublishedAt) {
      provisionalCompletedAt = record.spotPublishedAt;
    } else if (prevProvAt) {
      provisionalCompletedAt = prevProvAt;
    } else {
      provisionalCompletedAt = nowIso;
    }
  }

  const provisionalSelection = {
    completed: provisionalCompleted,
    status: (provisionalCompleted ? 'Completed' : 'Pending') as 'Completed' | 'Pending',
    completedAt: provisionalCompletedAt,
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

  const isSpotReportedInPipeline =
    isSpot &&
    (record.spotDestination === 'spot_waiting_list' ||
      record.spotPublished === true ||
      Boolean(record.reportedAt));

  const isRejectedAfterReporting =
    record.status === 'Rejected' &&
    (token > 0 ||
      Boolean(record.reportedAt) ||
      Boolean(record.reportingDate) ||
      Boolean(prevMilestones?.reportAtCollege?.completed));

  const isAbsent = record.status === 'Absent';
  const reportCompleted = isReportedStatus || isSpotReportedInPipeline || isRejectedAfterReporting;

  let reportTimestamp = '';
  if (reportCompleted) {
    const prevReportAt =
      prevMilestones?.reportAtCollege?.completed && prevMilestones.reportAtCollege.completedAt
        ? prevMilestones.reportAtCollege.completedAt
        : '';
    if (record.reportedAt) {
      reportTimestamp = record.reportedAt;
    } else if (prevReportAt && !isShiftRangeString(prevReportAt)) {
      reportTimestamp = prevReportAt;
    } else if (
      record.reportingDate &&
      record.reportingTime &&
      !isShiftRangeString(record.reportingTime)
    ) {
      reportTimestamp = `${record.reportingDate} ${record.reportingTime}`;
    } else {
      reportTimestamp = nowIso;
    }
  } else if (isAbsent) {
    reportTimestamp =
      prevMilestones?.reportAtCollege?.status === 'Hold' &&
      prevMilestones.reportAtCollege.completedAt
        ? prevMilestones.reportAtCollege.completedAt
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
        : isSpot
        ? 'Spot Reported'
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

  const verifStatus: 'Completed' | 'Rejected' | 'Hold' | 'Pending' = isVerifiedStatus
    ? 'Completed'
    : isRejected
    ? 'Rejected'
    : isDocPending
    ? 'Hold'
    : 'Pending';

  let verificationCompletedAt = '';
  if (isVerifiedStatus) {
    verificationCompletedAt =
      record.verifiedAt ||
      (prevMilestones?.physicalDocumentVerification?.completed &&
        prevMilestones.physicalDocumentVerification.completedAt) ||
      nowIso;
  } else if (isRejected || isDocPending) {
    verificationCompletedAt =
      prevMilestones?.physicalDocumentVerification?.status === verifStatus &&
      prevMilestones.physicalDocumentVerification.completedAt
        ? prevMilestones.physicalDocumentVerification.completedAt
        : nowIso;
  }

  const physicalDocumentVerification = {
    completed: isVerifiedStatus,
    status: verifStatus,
    completedAt: verificationCompletedAt,
    details: isVerifiedStatus
      ? `Original CLC, +2 Marksheet, and required certificates physically verified and approved${
          record.verifiedBy ? ` by ${record.verifiedBy}` : ''
        }.`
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
