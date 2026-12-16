import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MeritRecord } from '../types/admission';
import { isVerifiedForRollAllotment } from '../utils/authCredentials';
import { isSpotRoundType } from '../utils/phaseRoundUtils';
import { syncRecordMilestones } from '../utils/milestoneManager';
import { exportCandidatesToExcel } from '../utils/excelParser';
import {
  ROLL_NUMBER_STREAMS,
  RollStreamKey,
  StreamRollCountersMap,
  classifyCandidateRollStream,
  getDefaultRollCounters,
  getNextRollNumberForStream,
  getStreamDefinition,
  parseRollNumberInput,
  advanceCounterWithAssignedRoll,
} from '../utils/rollNumberManager';
import { AdminSession } from './AdminLoginModal';
import {
  Hash,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  X,
  Download,
  Phone,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  ArrowLeft,
  UserCheck,
  Edit3,
  SlidersHorizontal,
  Save,
  Lock,
  AlertTriangle,
} from 'lucide-react';

interface OicRollNumberConsoleProps {
  records: MeritRecord[];
  onUpdateRecord: (updated: MeritRecord) => Promise<void>;
  onBatchUpdateRecords?: (updated: MeritRecord[]) => Promise<void>;
  rollCounters?: StreamRollCountersMap;
  onSaveRollCounters?: (nextCounters: StreamRollCountersMap) => Promise<void>;
  adminSession: AdminSession | null;
  isAdmin: boolean;
  onClose?: () => void;
  onOpenAdminPortal?: () => void;
  onOpenVerification?: () => void;
  onOpenOicReporting?: () => void;
}

export const OicRollNumberConsole: React.FC<OicRollNumberConsoleProps> = ({
  records,
  onUpdateRecord,
  onBatchUpdateRecords,
  rollCounters: propRollCounters,
  onSaveRollCounters,
  adminSession,
  isAdmin,
  onClose,
}) => {
  const rollCounters = propRollCounters || getDefaultRollCounters();

  const [searchQuery, setSearchQuery] = useState('');
  const [streamFilter, setStreamFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [allottingCandidate, setAllottingCandidate] = useState<MeritRecord | null>(null);
  const [revokingCandidate, setRevokingCandidate] = useState<MeritRecord | null>(null);
  const [customRollNo, setCustomRollNo] = useState('');
  const [isConfirmAdmissionOnAllot, setIsConfirmAdmissionOnAllot] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isBatchAutoAllotOpen, setIsBatchAutoAllotOpen] = useState(false);

  // Admin Last Used Roll Numbers modal state
  const [isRollCountersModalOpen, setIsRollCountersModalOpen] = useState(false);
  const [draftRollInputs, setDraftRollInputs] = useState<Record<RollStreamKey, string>>(() => {
    const initial = {} as Record<RollStreamKey, string>;
    ROLL_NUMBER_STREAMS.forEach((def) => {
      initial[def.key] = '';
    });
    return initial;
  });
  const [draftRollPrefixes, setDraftRollPrefixes] = useState<Record<RollStreamKey, string>>(() => {
    const initial = {} as Record<RollStreamKey, string>;
    ROLL_NUMBER_STREAMS.forEach((def) => {
      initial[def.key] = def.defaultPrefix;
    });
    return initial;
  });
  const [editingPrefixKey, setEditingPrefixKey] = useState<RollStreamKey | null>(null);
  const [prefixInputValue, setPrefixInputValue] = useState('');
  const [isSavingCounters, setIsSavingCounters] = useState(false);

  const verifiedApplicants = useMemo(() => {
    return records.filter(isVerifiedForRollAllotment);
  }, [records]);

  const occupiedRollNumbers = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.rollNumber && r.rollNumber.trim()) {
        set.add(r.rollNumber.trim().toUpperCase());
      }
    });
    return set;
  }, [records]);

  const availableSubjects = useMemo(() => {
    const subs = new Set<string>();
    verifiedApplicants.forEach((r) => {
      const s = r.majorSubject || r.subject;
      if (s) subs.add(s);
    });
    return Array.from(subs).sort();
  }, [verifiedApplicants]);

  const getSuggestedRollNo = (candidate: MeritRecord) => {
    const streamKey = classifyCandidateRollStream(candidate);
    return getNextRollNumberForStream(streamKey, rollCounters, occupiedRollNumbers).rollNumber;
  };

  const openRollCountersModal = () => {
    const drafts = {} as Record<RollStreamKey, string>;
    const prefixes = {} as Record<RollStreamKey, string>;
    ROLL_NUMBER_STREAMS.forEach((def) => {
      const entry = rollCounters[def.key];
      drafts[def.key] = entry?.lastUsedRoll || '';
      prefixes[def.key] = entry?.prefix || def.defaultPrefix;
    });
    setDraftRollInputs(drafts);
    setDraftRollPrefixes(prefixes);
    setEditingPrefixKey(null);
    setPrefixInputValue('');
    setIsRollCountersModalOpen(true);
  };

  const startEditingPrefix = (streamKey: RollStreamKey, currentPrefix: string) => {
    if (!isAdmin || isSavingCounters) return;
    setEditingPrefixKey(streamKey);
    setPrefixInputValue(currentPrefix);
  };

  const commitPrefixEdit = (streamKey: RollStreamKey) => {
    const def = getStreamDefinition(streamKey);
    const prevPrefix = (
      draftRollPrefixes[streamKey] ||
      rollCounters[streamKey]?.prefix ||
      def.defaultPrefix
    )
      .trim()
      .toUpperCase();
    const cleaned = prefixInputValue
      .trim()
      .replace(/X{3,}$/i, '')
      .toUpperCase()
      .slice(0, 32);
    const nextPrefix = cleaned || prevPrefix || def.defaultPrefix;

    setDraftRollPrefixes((prev) => ({
      ...prev,
      [streamKey]: nextPrefix,
    }));

    setDraftRollInputs((prev) => {
      const currentInput = (prev[streamKey] || '').trim().toUpperCase();
      if (!currentInput || /^\d+$/.test(currentInput)) return prev;
      if (prevPrefix && currentInput.startsWith(prevPrefix)) {
        const remainder = currentInput.slice(prevPrefix.length);
        return {
          ...prev,
          [streamKey]: `${nextPrefix}${remainder}`,
        };
      }
      const match = currentInput.match(/^(.*?)(\d+)$/);
      if (match) {
        return {
          ...prev,
          [streamKey]: `${nextPrefix}${match[2]}`,
        };
      }
      return {
        ...prev,
        [streamKey]: nextPrefix,
      };
    });

    setEditingPrefixKey(null);
    setPrefixInputValue('');
  };

  const handleSaveRollCountersModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onSaveRollCounters) return;
    setIsSavingCounters(true);
    try {
      const nextCounters = {} as StreamRollCountersMap;
      ROLL_NUMBER_STREAMS.forEach((def) => {
        const current = rollCounters[def.key];
        const rawPrefix =
          editingPrefixKey === def.key && prefixInputValue.trim()
            ? prefixInputValue.trim().replace(/X{3,}$/i, '').toUpperCase().slice(0, 32)
            : draftRollPrefixes[def.key] || current?.prefix || def.defaultPrefix;
        const effectivePrefix = rawPrefix || def.defaultPrefix;
        const defaultPad = current?.padLength || def.defaultPadLength;
        nextCounters[def.key] = parseRollNumberInput(
          draftRollInputs[def.key] || '',
          effectivePrefix,
          defaultPad
        );
      });
      await onSaveRollCounters(nextCounters);
      setEditingPrefixKey(null);
      setIsRollCountersModalOpen(false);
      setNotification({
        type: 'success',
        message: 'Updated stream prefixes and last used roll numbers for all 9 streams. Roll number assignment will continue from these values.',
      });
      setTimeout(() => setNotification(null), 5000);
    } catch (error) {
      console.warn('Stream roll counters save warning:', error);
    } finally {
      setIsSavingCounters(false);
    }
  };

  const filteredApplicants = useMemo(() => {
    return verifiedApplicants
      .filter((r) => {
        if (streamFilter !== 'All') {
          const detectedKey = classifyCandidateRollStream(r);
          if (detectedKey !== streamFilter && r.stream !== streamFilter) {
            return false;
          }
        }
        if (subjectFilter !== 'All' && (r.majorSubject || r.subject) !== subjectFilter) return false;

        if (statusFilter !== 'All') {
          if (statusFilter === 'Unassigned' && Boolean(r.rollNumber)) return false;
          if (statusFilter === 'Allotted' && (!r.rollNumber || r.status === 'Admission Confirmed')) return false;
          if (statusFilter === 'Confirmed' && r.status !== 'Admission Confirmed') return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const b = (r.barcodeNumber || '').toLowerCase();
          const rn = (r.rollNumber || '').toLowerCase();
          const n = (r.applicantName || r.name || '').toLowerCase();
          const m = (r.mobileNumber || r.mobile || '').toLowerCase();
          const s = (r.majorSubject || r.subject || '').toLowerCase();
          const t = r.tokenNumber ? String(r.tokenNumber) : '';
          return b.includes(q) || rn.includes(q) || n.includes(q) || m.includes(q) || s.includes(q) || t === q;
        }

        return true;
      })
      .sort((a, b) => {
        const hasRollA = Boolean(a.rollNumber && a.rollNumber.trim());
        const hasRollB = Boolean(b.rollNumber && b.rollNumber.trim());

        const parseTs = (val?: string) => {
          if (!val) return 0;
          const ms = Date.parse(val);
          return Number.isNaN(ms) ? 0 : ms;
        };

        // Always show students with unassigned roll numbers at the top
        if (!hasRollA && hasRollB) return -1;
        if (hasRollA && !hasRollB) return 1;

        // Among unassigned students, show the most recent students first
        if (!hasRollA && !hasRollB) {
          const getRecentTs = (r: MeritRecord) =>
            Math.max(
              parseTs(r.updatedAt),
              parseTs(r.milestones?.physicalDocumentVerification?.completedAt),
              parseTs(r.spotPublishedAt),
              parseTs(r.reportingDate || r.admissionDate)
            );

          const tsA = getRecentTs(a);
          const tsB = getRecentTs(b);
          if (tsA !== tsB) return tsB - tsA;

          const tokA = a.tokenNumber || 0;
          const tokB = b.tokenNumber || 0;
          if (tokA !== tokB) return tokB - tokA;

          return b.percentage - a.percentage;
        }

        // Among already-assigned students (below unassigned), show most recently assigned roll numbers at the top
        const getAssignedTs = (r: MeritRecord) =>
          parseTs(r.rollAllottedAt) ||
          parseTs(r.milestones?.finalRollNumberAllocation?.completedAt) ||
          parseTs(r.updatedAt);

        const assignedTsA = getAssignedTs(a);
        const assignedTsB = getAssignedTs(b);
        if (assignedTsA !== assignedTsB) return assignedTsB - assignedTsA;

        return (b.rollNumber || '').localeCompare(a.rollNumber || '', undefined, {
          numeric: true,
          sensitivity: 'base',
        });
      });
  }, [verifiedApplicants, streamFilter, statusFilter, subjectFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = verifiedApplicants.length;
    const unassigned = verifiedApplicants.filter((r) => !r.rollNumber).length;
    const allotted = verifiedApplicants.filter((r) => Boolean(r.rollNumber)).length;
    const confirmed = verifiedApplicants.filter((r) => r.status === 'Admission Confirmed').length;
    return { total, unassigned, allotted, confirmed };
  }, [verifiedApplicants]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openRollAllotmentModal = (candidate: MeritRecord) => {
    setAllottingCandidate(candidate);
    if (candidate.rollNumber) {
      setCustomRollNo(candidate.rollNumber);
    } else {
      setCustomRollNo(getSuggestedRollNo(candidate));
    }
    setIsConfirmAdmissionOnAllot(true);
  };

  const handleSaveRollNumber = async () => {
    if (!allottingCandidate) return;
    const rollTrimmed = customRollNo.trim().toUpperCase();
    if (!rollTrimmed) {
      return;
    }

    const duplicate = records.find(
      (r) =>
        r.id !== allottingCandidate.id &&
        r.rollNumber &&
        r.rollNumber.toUpperCase() === rollTrimmed
    );
    if (duplicate) {
      return;
    }

    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name} (${adminSession.desk || 'OIC Roll No'})` : 'OIC Roll Number';

    const isSpotAdmission =
      isSpotRoundType(allottingCandidate.roundType) && allottingCandidate.spotPublished === true;

    const updated = syncRecordMilestones(
      {
        ...allottingCandidate,
        rollNumber: rollTrimmed,
        rollAllottedAt: now.toISOString(),
        rollAllottedBy: officerDesc,
        status: isSpotAdmission || isConfirmAdmissionOnAllot ? 'Admission Confirmed' : allottingCandidate.status,
        ...(isSpotAdmission
          ? {
              spotListCategory: 'provisionally_selected' as const,
              spotAdmissionStatus: 'Admitted' as const,
              spotStatusUpdatedAt: now.toISOString(),
            }
          : {}),
        notes: `${allottingCandidate.notes || ''} | Roll No ${rollTrimmed} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
        updatedAt: now.toISOString(),
      },
      allottingCandidate
    );

    try {
      await onUpdateRecord(updated);
      const streamKey = classifyCandidateRollStream(allottingCandidate);
      const nextCounters = advanceCounterWithAssignedRoll(streamKey, rollTrimmed, rollCounters);
      if (nextCounters !== rollCounters && onSaveRollCounters) {
        await onSaveRollCounters(nextCounters);
      }
      setNotification({
        type: 'success',
        message: isSpotAdmission
          ? `College Roll No ${rollTrimmed} allotted to ${allottingCandidate.applicantName || allottingCandidate.name} & status automatically updated to Admitted in Spot Admission!`
          : `College Roll No ${rollTrimmed} successfully allotted to ${allottingCandidate.applicantName || allottingCandidate.name}!`,
      });
      setAllottingCandidate(null);
      setTimeout(() => setNotification(null), 4000);
    } catch (error) {
      console.warn('Roll number save warning:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAllot = async (candidate: MeritRecord) => {
    const streamKey = classifyCandidateRollStream(candidate);
    const { rollNumber: suggested, updatedCounter } = getNextRollNumberForStream(
      streamKey,
      rollCounters,
      occupiedRollNumbers
    );
    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name}` : 'OIC Roll Number';

    const isSpotAdmission =
      isSpotRoundType(candidate.roundType) && candidate.spotPublished === true;

    const updated = syncRecordMilestones(
      {
        ...candidate,
        rollNumber: suggested,
        rollAllottedAt: now.toISOString(),
        rollAllottedBy: officerDesc,
        status: 'Admission Confirmed',
        ...(isSpotAdmission
          ? {
              spotListCategory: 'provisionally_selected' as const,
              spotAdmissionStatus: 'Admitted' as const,
              spotStatusUpdatedAt: now.toISOString(),
            }
          : {}),
        notes: `${candidate.notes || ''} | Roll No ${suggested} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
        updatedAt: now.toISOString(),
      },
      candidate
    );

    try {
      await onUpdateRecord(updated);
      if (onSaveRollCounters) {
        await onSaveRollCounters({
          ...rollCounters,
          [streamKey]: updatedCounter,
        });
      }
      setNotification({
        type: 'success',
        message: isSpotAdmission
          ? `Roll No ${suggested} (${getStreamDefinition(streamKey).label}) allotted to ${candidate.applicantName || candidate.name} & updated as Admitted in Spot Admission.`
          : `Roll No ${suggested} (${getStreamDefinition(streamKey).label}) allotted & Admission Confirmed for ${candidate.applicantName || candidate.name}.`,
      });
      setTimeout(() => setNotification(null), 4000);
    } catch (error) {
      console.warn('Quick allot roll number warning:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetRollNumber = async (candidate: MeritRecord) => {
    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name}` : 'OIC Roll Number';

    const isSpotAdmission =
      isSpotRoundType(candidate.roundType) && candidate.spotPublished === true;

    const updated = syncRecordMilestones(
      {
        ...candidate,
        rollNumber: '',
        rollAllottedAt: '',
        rollAllottedBy: '',
        status: 'Reported & Verified',
        ...(isSpotAdmission
          ? {
              spotListCategory: 'provisionally_selected' as const,
              spotAdmissionStatus: 'Selected' as const,
              spotStatusUpdatedAt: now.toISOString(),
            }
          : {}),
        notes: `Roll Number allotment revoked by ${officerDesc} on ${now.toLocaleDateString('en-IN')}. Returned to unallotted verified queue.`,
        updatedAt: now.toISOString(),
      },
      candidate
    );

    try {
      await onUpdateRecord(updated);
      setRevokingCandidate(null);
      setNotification({
        type: 'success',
        message: isSpotAdmission
          ? `Roll number for ${candidate.applicantName || candidate.name} revoked. Status reverted to Selected in Spot Admission & vacancy restored.`
          : `Roll number for ${candidate.applicantName || candidate.name} revoked. Candidate returned to Unallotted list.`,
      });
      setTimeout(() => setNotification(null), 4000);
    } catch (error) {
      console.warn('Reset roll number warning:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBatchAutoAllotAll = async () => {
    const unassigned = [...verifiedApplicants.filter((r) => !r.rollNumber)].sort((a, b) => {
      const tokA = a.tokenNumber || 9999;
      const tokB = b.tokenNumber || 9999;
      if (tokA !== tokB) return tokA - tokB;
      return b.percentage - a.percentage;
    });
    if (unassigned.length === 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      let workingCounters: StreamRollCountersMap = { ...rollCounters };
      const workingOccupied = new Set<string>(occupiedRollNumbers);

      const now = new Date();
      const officerDesc = adminSession ? `${adminSession.name} (${adminSession.desk || 'OIC Roll No'})` : 'OIC Roll Number';
      const updatedBatch: MeritRecord[] = [];

      for (const cand of unassigned) {
        const streamKey = classifyCandidateRollStream(cand);
        const { rollNumber: rollVal, updatedCounter } = getNextRollNumberForStream(
          streamKey,
          workingCounters,
          workingOccupied
        );
        workingOccupied.add(rollVal.toUpperCase());
        workingCounters = {
          ...workingCounters,
          [streamKey]: updatedCounter,
        };

        const isSpotAdmission =
          isSpotRoundType(cand.roundType) && cand.spotPublished === true;

        updatedBatch.push(
          syncRecordMilestones(
            {
              ...cand,
              rollNumber: rollVal,
              rollAllottedAt: now.toISOString(),
              rollAllottedBy: officerDesc,
              status: 'Admission Confirmed',
              ...(isSpotAdmission
                ? {
                    spotListCategory: 'provisionally_selected' as const,
                    spotAdmissionStatus: 'Admitted' as const,
                    spotStatusUpdatedAt: now.toISOString(),
                  }
                : {}),
              notes: `${cand.notes || ''} | Batch Roll No ${rollVal} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
              updatedAt: now.toISOString(),
            },
            cand
          )
        );
      }

      if (onBatchUpdateRecords) {
        await onBatchUpdateRecords(updatedBatch);
      } else {
        for (const item of updatedBatch) {
          await onUpdateRecord(item);
        }
      }

      if (onSaveRollCounters) {
        await onSaveRollCounters(workingCounters);
      }

      const spotUpdatedCount = updatedBatch.filter(
        (r) => isSpotRoundType(r.roundType) && r.spotPublished === true
      ).length;

      setNotification({
        type: 'success',
        message:
          spotUpdatedCount > 0
            ? `Successfully batch allotted roll numbers & confirmed admission for ${unassigned.length} verified candidates (${spotUpdatedCount} automatically marked Admitted in Spot Admission)!`
            : `Successfully batch allotted roll numbers continuing from stream counters & confirmed admission for ${unassigned.length} verified candidates!`,
      });
      setIsBatchAutoAllotOpen(false);
      setTimeout(() => setNotification(null), 5000);
    } catch (error) {
      console.warn('Batch roll number allotment warning:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportRollRegister = () => {
    if (verifiedApplicants.length === 0) return;
    const filename = `Panchayat_College_UG_Roll_Number_Register_${new Date().toISOString().split('T')[0]}.xlsx`;
    exportCandidatesToExcel(filteredApplicants, filename);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Banner & Official Header */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-6 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0 shadow-md">
                <Hash className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-snow-50 font-outfit tracking-tight">
                    OIC Roll Number Console
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-acid-400 text-cobalt-950 font-mono">
                    College Class Roll Number Allotment
                  </span>
                </div>
                <p className="text-xs text-cobalt-100 mt-1">
                  Panchayat College, Baragada · SAMS UG e-Admission 2026-27 · Admission Roll Register Desk
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
              <div className="bg-snow-50 border border-cobalt-200 rounded-xl px-4 py-2 flex items-center gap-2.5 text-xs font-mono">
                <UserCheck className="w-4 h-4 text-cobalt-600 shrink-0" />
                <div>
                  <div className="font-bold text-cobalt-950">
                    {adminSession?.name || 'OIC Roll Number Officer'}
                  </div>
                  <div className="text-[11px] text-cobalt-700 truncate max-w-[220px]">
                    {adminSession?.desk || 'UG Roll No Allotment Desk'}
                  </div>
                </div>
              </div>

              {onClose && (
                <button
                  onClick={onClose}
                  className="px-3.5 py-2 bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
                  title="Return to Home"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-cobalt-950" />
                  <span className="hidden sm:inline">Back to Home</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-5 bg-snow-200">
          <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3">
            <span className="text-[11px] text-cobalt-700 uppercase font-mono font-bold block">Transferred from Verification</span>
            <span className="text-2xl font-black text-cobalt-950 font-mono tabular-nums">{stats.total}</span>
          </div>

          <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3">
            <span className="text-[11px] text-amber-800 uppercase font-mono font-bold flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-700" />
              <span>Awaiting Roll Number</span>
            </span>
            <span className="text-2xl font-black text-amber-800 font-mono tabular-nums">{stats.unassigned}</span>
          </div>

          <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3">
            <span className="text-[11px] text-emerald-800 uppercase font-mono font-bold flex items-center gap-1">
              <Hash className="w-3 h-3 text-emerald-700" />
              <span>Roll Numbers Allotted</span>
            </span>
            <span className="text-2xl font-black text-emerald-800 font-mono tabular-nums">{stats.allotted}</span>
          </div>

          <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3">
            <span className="text-[11px] text-cobalt-800 uppercase font-mono font-bold flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-cobalt-600" />
              <span>Admission Confirmed</span>
            </span>
            <span className="text-2xl font-black text-cobalt-950 font-mono tabular-nums">{stats.confirmed}</span>
          </div>
        </div>
      </div>

      {/* Action Notification Toast (Success only — errors suppressed) */}
      {notification && notification.type === 'success' && (
        <div className="p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs shadow-md bg-emerald-50 border-emerald-300 text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-cobalt-700 hover:text-cobalt-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Control Bar */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-lg">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Barcode, Roll No, Token No, Name, or Subject..."
            className="w-full bg-snow-200 border border-cobalt-200 rounded-lg pl-9 pr-4 py-2 text-xs text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600 font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5">
            <Filter className="w-3.5 h-3.5 text-cobalt-600" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs text-cobalt-950 focus:outline-none font-semibold cursor-pointer"
            >
              <option value="All">All Statuses ({verifiedApplicants.length})</option>
              <option value="Unassigned">Awaiting Roll No ({stats.unassigned})</option>
              <option value="Allotted">Roll No Allotted ({stats.allotted})</option>
              <option value="Confirmed">Admission Confirmed ({stats.confirmed})</option>
            </select>
          </div>

          <div className="bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5">
            <select
              value={streamFilter}
              onChange={(e) => setStreamFilter(e.target.value)}
              className="bg-transparent text-xs text-cobalt-950 focus:outline-none font-semibold cursor-pointer"
            >
              <option value="All">All Roll Streams</option>
              {ROLL_NUMBER_STREAMS.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          {availableSubjects.length > 0 && (
            <div className="bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="bg-transparent text-xs text-cobalt-950 focus:outline-none font-semibold cursor-pointer"
              >
                <option value="All">All Subjects</option>
                {availableSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={openRollCountersModal}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
              isAdmin
                ? 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-900 hover:to-cobalt-800 text-snow-50 border border-cobalt-600'
                : 'bg-snow-200 hover:bg-cobalt-50 text-cobalt-900 border border-cobalt-300'
            }`}
            title={
              isAdmin
                ? 'Update last used roll numbers across all 9 streams'
                : 'View current last used roll numbers per stream'
            }
          >
            <SlidersHorizontal className={`w-3.5 h-3.5 ${isAdmin ? 'text-acid-400' : 'text-cobalt-700'}`} />
            <span>{isAdmin ? 'Update Last Used Roll Nos' : 'Stream Roll Counters'}</span>
          </button>

          {stats.unassigned > 0 && (
            <button
              onClick={() => setIsBatchAutoAllotOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              title="Automatically assign sequential roll numbers continuing from each stream's last used roll number"
            >
              <Sparkles className="w-3.5 h-3.5 text-cobalt-950" />
              <span>Auto-Allot ({stats.unassigned})</span>
            </button>
          )}

          <button
            onClick={handleExportRollRegister}
            disabled={verifiedApplicants.length === 0}
            className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            title="Download Roll Number Allotment Register in Excel"
          >
            <Download className="w-3.5 h-3.5 text-acid-400" />
            <span className="hidden sm:inline">Export Excel</span>
          </button>
        </div>
      </div>

      {/* Verified Applicants Roll Allotment Table */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-2xl overflow-hidden shadow-xl">
        {filteredApplicants.length === 0 ? (
          <div className="text-center py-16 px-4 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-snow-200 border border-cobalt-200 flex items-center justify-center text-cobalt-600 mx-auto">
              <Hash className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-cobalt-950">No Verified Candidates Found</h3>
            <p className="text-xs text-cobalt-700 max-w-md mx-auto">
              {searchQuery || streamFilter !== 'All' || statusFilter !== 'All'
                ? 'No verified applicants match the selected filter criteria. Try adjusting your search query.'
                : 'Candidates will appear here automatically once marked "Verified" in the Verification Officer Console.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 font-mono text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-3.5 text-center">Token No</th>
                  <th className="py-3 px-3">Sl No</th>
                  <th className="py-3 px-3">Barcode No</th>
                  <th className="py-3 px-3">Applicant Name</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Stream & Major Subject</th>
                  <th className="py-3 px-3 text-right">Mark (%)</th>
                  <th className="py-3 px-3 text-center">College Roll No</th>
                  <th className="py-3 px-3 text-center">Admission Status</th>
                  <th className="py-3 px-3.5 text-right">Roll No Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
                {filteredApplicants.map((candidate, idx) => {
                  const hasRoll = Boolean(candidate.rollNumber);
                  const isConfirmed = candidate.status === 'Admission Confirmed';

                  return (
                    <tr
                      key={candidate.id || candidate.barcodeNumber}
                      className={`hover:bg-cobalt-50/70 transition-colors ${
                        allottingCandidate?.id === candidate.id ||
                        revokingCandidate?.id === candidate.id
                          ? 'bg-cobalt-50'
                          : ''
                      }`}
                    >
                      <td className="py-2.5 px-3.5 text-center">
                        {candidate.tokenNumber ? (
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-black font-mono bg-acid-300 border border-acid-500 text-cobalt-950 tabular-nums">
                            #{candidate.tokenNumber}
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono text-cobalt-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-cobalt-700 font-mono text-[11px] tabular-nums">{idx + 1}</td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-cobalt-950 font-semibold text-xs">
                            {candidate.barcodeNumber}
                          </span>
                          <button
                            onClick={() => handleCopy(candidate.barcodeNumber)}
                            className="text-cobalt-500 hover:text-cobalt-900 transition-colors p-0.5 cursor-pointer"
                            title="Copy Barcode"
                          >
                            {copiedId === candidate.barcodeNumber ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-cobalt-950 font-sans text-xs">
                            {candidate.applicantName || candidate.name}
                          </span>
                          {isSpotRoundType(candidate.roundType) && candidate.spotPublished && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">
                              Spot Admission
                            </span>
                          )}
                        </div>
                        {candidate.mobileNumber && (
                          <div className="text-[10px] text-cobalt-700 font-mono flex items-center gap-1 mt-0.5">
                            <Phone className="w-2.5 h-2.5 text-cobalt-600" />
                            <span>{candidate.mobileNumber}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-snow-200 border border-cobalt-200 text-cobalt-900">
                            {candidate.socialCategory || candidate.category || 'GEN'}
                          </span>
                          {candidate.selectionCategory && candidate.selectionCategory !== candidate.socialCategory && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-cobalt-50 text-cobalt-950 border border-cobalt-200">
                              {candidate.selectionCategory}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="text-xs">
                          <span className="font-semibold text-cobalt-950">{candidate.stream}</span>
                          <span className="text-cobalt-400 mx-1">·</span>
                          <span className="text-cobalt-800 font-medium">{candidate.majorSubject || candidate.subject}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-[10px] font-mono font-semibold text-cobalt-800">
                            {getStreamDefinition(classifyCandidateRollStream(candidate)).label}
                          </span>
                          <span className="text-[10px] text-cobalt-600 font-sans">
                            {candidate.boardName || 'CHSE, Odisha'}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <span className="font-mono font-bold text-cobalt-950 text-xs tabular-nums">
                          {candidate.percentage}%
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        {hasRoll ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-black font-mono bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50">
                              {candidate.rollNumber}
                            </span>
                            <button
                              onClick={() => handleCopy(candidate.rollNumber!)}
                              className="text-cobalt-500 hover:text-cobalt-900 p-0.5 cursor-pointer"
                              title="Copy Roll Number"
                            >
                              {copiedId === candidate.rollNumber ? (
                                <Check className="w-3 h-3 text-emerald-700" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono text-amber-800 bg-amber-50 border border-amber-300 font-semibold">
                            <Clock className="w-2.5 h-2.5 text-amber-700" />
                            <span>Unassigned</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        {isConfirmed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300">
                            <UserCheck className="w-3 h-3 text-emerald-700" />
                            <span>Admission Confirmed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-snow-200 text-cobalt-900 border border-cobalt-200">
                            <CheckCircle2 className="w-3 h-3 text-cobalt-600" />
                            <span>Verified & Transferred</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasRoll ? (
                            <>
                              <button
                                onClick={() => openRollAllotmentModal(candidate)}
                                disabled={isSubmitting}
                                className="px-2.5 py-1.5 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="Edit or update Roll Number"
                              >
                                <Edit3 className="w-3 h-3 text-acid-400" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setRevokingCandidate(candidate)}
                                disabled={isSubmitting}
                                className="p-1.5 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-rose-600 hover:to-rose-700 text-snow-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                title="Undo / revoke assigned roll number (confirmation required)"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-snow-50" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => handleQuickAllot(candidate)}
                                disabled={isSubmitting}
                                className="px-2.5 py-1.5 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-xs"
                                title={`Auto-allot suggested roll: ${getSuggestedRollNo(candidate)}`}
                              >
                                <Hash className="w-3 h-3 text-cobalt-950" />
                                <span>Allot Roll No</span>
                              </button>

                              <button
                                onClick={() => openRollAllotmentModal(candidate)}
                                disabled={isSubmitting}
                                className="p-1.5 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg text-xs transition-colors cursor-pointer"
                                title="Custom Roll Number Allotment"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-acid-400" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Single Roll Number Allotment Modal */}
      {allottingCandidate && (
        <div className="fixed inset-0 z-50 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-auto">
            <div className="p-5 border-b border-cobalt-500/30 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950">
                  <Hash className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-snow-50 font-outfit flex items-center gap-2 flex-wrap">
                    <span>Allot College Class Roll Number</span>
                    {allottingCandidate.tokenNumber && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-mono bg-acid-400 text-cobalt-950 font-bold">
                        Token #{allottingCandidate.tokenNumber}
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-cobalt-100">
                    Assign official SAMS college roll number and confirm admission seat
                  </p>
                </div>
              </div>

              <button
                onClick={() => setAllottingCandidate(null)}
                className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-snow-200 border-b border-cobalt-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-cobalt-600 uppercase block font-mono font-bold">Applicant Name</span>
                <span className="font-bold text-cobalt-950 truncate block">{allottingCandidate.applicantName || allottingCandidate.name}</span>
              </div>
              <div>
                <span className="text-[10px] text-cobalt-600 uppercase block font-mono font-bold">Barcode Number</span>
                <span className="font-mono text-cobalt-950 font-semibold">{allottingCandidate.barcodeNumber}</span>
              </div>
              <div>
                <span className="text-[10px] text-cobalt-600 uppercase block font-mono font-bold">Stream & Subject</span>
                <span className="font-semibold text-cobalt-800 truncate block">
                  {allottingCandidate.stream} - {allottingCandidate.majorSubject || allottingCandidate.subject}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-cobalt-600 uppercase block font-mono font-bold">+2 Mark %</span>
                <span className="font-mono font-bold text-cobalt-950 tabular-nums">{allottingCandidate.percentage}%</span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-cobalt-950 uppercase tracking-wider block mb-1.5">
                  College Class Roll Number
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-cobalt-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customRollNo}
                    onChange={(e) => setCustomRollNo(e.target.value)}
                    placeholder="e.g. BS26-001, BA26-045"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-xl pl-9 pr-4 py-2.5 text-sm font-mono font-bold text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600 uppercase tracking-wider"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-cobalt-800 mt-1.5">
                  <span>Suggested Format: Stream (BS/BA/BC) + Year (26) - Serial No</span>
                  <button
                    type="button"
                    onClick={() => setCustomRollNo(getSuggestedRollNo(allottingCandidate))}
                    className="text-cobalt-700 hover:text-cobalt-950 underline font-mono font-bold cursor-pointer"
                  >
                    Use Suggested ({getSuggestedRollNo(allottingCandidate)})
                  </button>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-snow-200 border border-cobalt-200 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={isConfirmAdmissionOnAllot}
                  onChange={(e) => setIsConfirmAdmissionOnAllot(e.target.checked)}
                  className="mt-0.5 rounded accent-cobalt-700"
                />
                <div>
                  <span className="font-bold text-cobalt-950 block">Mark Admission as Confirmed</span>
                  <span className="text-[11px] text-cobalt-800">
                    Simultaneously confirm the candidate&apos;s seat clearance upon roll number allotment.
                  </span>
                </div>
              </label>

              {allottingCandidate.notes && (
                <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-3 text-xs">
                  <span className="text-[10px] text-cobalt-600 uppercase font-mono font-bold block mb-1">Verification Desk Stamp & History:</span>
                  <p className="text-cobalt-900 font-mono text-[11px] leading-relaxed">{allottingCandidate.notes}</p>
                </div>
              )}
            </div>

            <div className="p-4 bg-snow-200 border-t border-cobalt-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setAllottingCandidate(null)}
                className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveRollNumber}
                disabled={isSubmitting || !customRollNo.trim()}
                className="px-5 py-2.5 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4 text-cobalt-950" />
                <span>Confirm Allotment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Auto Allot Confirmation Modal */}
      {isBatchAutoAllotOpen && (
        <div className="fixed inset-0 z-50 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 mx-auto shadow-sm">
              <Sparkles className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-base font-bold text-cobalt-950 font-outfit">
                Batch Auto-Allot Roll Numbers?
              </h3>
              <p className="text-xs text-cobalt-800 leading-relaxed">
                This will assign sequential roll numbers continuing from each stream&apos;s last used roll number to all{' '}
                <strong className="text-cobalt-950 font-mono">{stats.unassigned}</strong> verified applicants currently awaiting roll allotment and mark their admissions as confirmed.
              </p>
            </div>

            <div className="p-3 bg-snow-200 border border-cobalt-200 rounded-xl space-y-1.5 text-xs font-mono text-cobalt-900 max-h-52 overflow-y-auto">
              {ROLL_NUMBER_STREAMS.map((def) => {
                const counter = rollCounters[def.key];
                const nextRoll = getNextRollNumberForStream(
                  def.key,
                  rollCounters,
                  occupiedRollNumbers
                ).rollNumber;
                return (
                  <div key={def.key} className="flex items-center justify-between gap-2">
                    <span className="font-sans font-semibold text-cobalt-800 truncate">{def.label}:</span>
                    <span className="text-cobalt-950 font-bold shrink-0">
                      {counter?.lastUsedRoll ? `${counter.lastUsedRoll} -> ` : 'Next: '}
                      {nextRoll}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsBatchAutoAllotOpen(false)}
                className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBatchAutoAllotAll}
                disabled={isSubmitting}
                className="px-5 py-2.5 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4 text-cobalt-950" />
                <span>Start Batch Allotment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Last Used Roll Numbers by Stream Modal */}
      {isRollCountersModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            <form
              onSubmit={handleSaveRollCountersModal}
              className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl my-auto"
            >
              <div className="p-5 border-b border-cobalt-500/30 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0 shadow-sm">
                    <SlidersHorizontal className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-snow-50 font-outfit flex items-center gap-2 flex-wrap">
                      <span>Last Used Roll Numbers by Stream</span>
                      {!isAdmin && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cobalt-900/70 border border-cobalt-400/50 text-[10px] font-mono text-acid-300">
                          <Lock className="w-3 h-3" />
                          <span>Admin Only (Read-Only)</span>
                        </span>
                      )}
                    </h3>
                    <p className="text-[11px] text-cobalt-100 mt-0.5">
                      Set the last allotted roll number for each of the 9 college streams. New roll allotments automatically continue from the next number.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsRollCountersModalOpen(false)}
                  className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
                <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-3 text-xs text-cobalt-800">
                  Enter either a full roll number (e.g. <span className="font-mono font-bold text-cobalt-950">BA26-045</span>,{' '}
                  <span className="font-mono font-bold text-cobalt-950">PS26-019</span>) or just the last serial number (e.g.{' '}
                  <span className="font-mono font-bold text-cobalt-950">45</span>). Leave blank or <span className="font-mono font-bold text-cobalt-950">0</span> to start from 001.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ROLL_NUMBER_STREAMS.map((def) => {
                    const current = rollCounters[def.key];
                    const draftVal = draftRollInputs[def.key] ?? '';
                    const activePrefix =
                      (draftRollPrefixes[def.key] || current?.prefix || def.defaultPrefix)
                        .trim()
                        .toUpperCase() || def.defaultPrefix;
                    const parsedPreview = parseRollNumberInput(
                      draftVal,
                      activePrefix,
                      current?.padLength || def.defaultPadLength
                    );
                    const previewNext = getNextRollNumberForStream(
                      def.key,
                      { ...rollCounters, [def.key]: parsedPreview },
                      occupiedRollNumbers
                    ).rollNumber;
                    const isEditingThisPrefix = isAdmin && editingPrefixKey === def.key;

                    return (
                      <div
                        key={def.key}
                        className="bg-snow-200 border border-cobalt-200 rounded-xl p-3.5 space-y-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-cobalt-950 font-outfit">
                              {def.label}
                            </span>
                            {isEditingThisPrefix ? (
                              <span className="inline-flex items-center text-[10px] font-mono font-semibold text-cobalt-950 bg-white border border-cobalt-600 px-1.5 py-0.5 rounded ring-1 ring-acid-400">
                                <input
                                  type="text"
                                  autoFocus
                                  value={prefixInputValue}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) =>
                                    setPrefixInputValue(e.target.value.toUpperCase().slice(0, 32))
                                  }
                                  onBlur={() => commitPrefixEdit(def.key)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitPrefixEdit(def.key);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      setEditingPrefixKey(null);
                                      setPrefixInputValue('');
                                    }
                                  }}
                                  aria-label={`Edit roll number prefix for ${def.label}`}
                                  placeholder={def.defaultPrefix}
                                  className="w-16 bg-transparent text-[10px] font-mono font-bold text-cobalt-950 uppercase focus:outline-none"
                                />
                                <span className="text-cobalt-500 select-none">XXX</span>
                              </span>
                            ) : (
                              <span
                                role={isAdmin ? 'button' : undefined}
                                tabIndex={isAdmin ? 0 : undefined}
                                onClick={() => {
                                  if (isAdmin && !isSavingCounters) {
                                    startEditingPrefix(def.key, parsedPreview.prefix);
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (isAdmin && !isSavingCounters && (e.key === 'Enter' || e.key === ' ')) {
                                    e.preventDefault();
                                    startEditingPrefix(def.key, parsedPreview.prefix);
                                  }
                                }}
                                title={isAdmin ? 'Click to edit stream roll prefix' : undefined}
                                className={`text-[10px] font-mono font-semibold text-cobalt-700 bg-snow-50 border border-cobalt-200 px-1.5 py-0.5 rounded ${
                                  isAdmin
                                    ? 'cursor-pointer hover:border-cobalt-500 hover:bg-acid-100 hover:text-cobalt-950 transition-colors'
                                    : ''
                                }`}
                              >
                                {parsedPreview.prefix}XXX
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-cobalt-700 mt-0.5">{def.hint}</p>
                        </div>

                        <div>
                          <label className="text-[10px] font-mono font-bold uppercase text-cobalt-700 block mb-1">
                            Last Used Roll No
                          </label>
                          <input
                            type="text"
                            value={draftVal}
                            disabled={!isAdmin || isSavingCounters}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setDraftRollInputs((prev) => ({
                                ...prev,
                                [def.key]: nextVal,
                              }));
                              const m = nextVal.trim().toUpperCase().match(/^(.*?)(\d+)$/);
                              if (m && m[1]) {
                                setDraftRollPrefixes((prev) => ({
                                  ...prev,
                                  [def.key]: m[1].slice(0, 32),
                                }));
                              }
                            }}
                            placeholder={`e.g. ${parsedPreview.prefix}025 or 25`}
                            className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-cobalt-950 uppercase placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 disabled:opacity-70"
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-cobalt-200/80">
                          <span className="text-cobalt-700">Next to Assign:</span>
                          <span className="px-2 py-0.5 rounded bg-acid-300 border border-acid-500 text-cobalt-950 font-black">
                            {previewNext}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 bg-snow-200 border-t border-cobalt-200 flex flex-wrap items-center justify-between gap-3">
                {isAdmin ? (
                  <button
                    type="button"
                    disabled={isSavingCounters}
                    onClick={() => {
                      const cleared = {} as Record<RollStreamKey, string>;
                      ROLL_NUMBER_STREAMS.forEach((def) => {
                        cleared[def.key] = '';
                      });
                      setDraftRollInputs(cleared);
                    }}
                    className="px-3.5 py-2 bg-snow-50 hover:bg-rose-50 border border-cobalt-300 hover:border-rose-300 text-cobalt-900 hover:text-rose-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Reset All to 0
                  </button>
                ) : (
                  <span className="text-xs text-cobalt-700 font-medium">
                    Only Central Administrators can modify stream roll number counters.
                  </span>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsRollCountersModalOpen(false)}
                    className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {isAdmin ? 'Cancel' : 'Close'}
                  </button>

                  {isAdmin && (
                    <button
                      type="submit"
                      disabled={isSavingCounters}
                      className="px-5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      <Save className="w-3.5 h-3.5 text-cobalt-950" />
                      <span>{isSavingCounters ? 'Saving...' : 'Save Stream Roll Numbers'}</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Confirmation Modal for Undoing / Revoking an Assigned Roll Number */}
      {revokingCandidate &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-cobalt-950/70 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="revoke-roll-confirm-title"
            onClick={() => {
              if (!isSubmitting) setRevokingCandidate(null);
            }}
          >
            <div
              className="w-full max-w-md bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-r from-rose-700 to-rose-600 px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-white">
                  <AlertTriangle className="w-5 h-5 text-amber-200 shrink-0" />
                  <div>
                    <h3 id="revoke-roll-confirm-title" className="text-sm font-bold font-outfit">
                      Confirm Undo Assigned Roll Number
                    </h3>
                    <p className="text-[11px] text-rose-100">
                      OIC Roll Number / Admin Confirmation Required
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setRevokingCandidate(null)}
                  className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer disabled:opacity-50"
                  aria-label="Close confirmation dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-cobalt-900">
                <p className="leading-relaxed">
                  Are you sure you want to undo assigned College Roll Number{' '}
                  <span className="font-mono font-black text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                    {revokingCandidate.rollNumber}
                  </span>{' '}
                  for{' '}
                  <span className="font-bold text-cobalt-950">
                    {revokingCandidate.applicantName || revokingCandidate.name}
                  </span>{' '}
                  (<span className="font-mono font-bold">{revokingCandidate.barcodeNumber}</span>) in{' '}
                  <span className="font-bold text-cobalt-950">
                    {revokingCandidate.stream} ·{' '}
                    {revokingCandidate.majorSubject || revokingCandidate.subject}
                  </span>
                  ?
                </p>

                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-1.5 text-[11px] text-amber-950">
                  <div className="font-bold text-amber-900">What will happen on confirm:</div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      Roll Number{' '}
                      <span className="font-mono font-bold">{revokingCandidate.rollNumber}</span>{' '}
                      will be cleared and the candidate will return to the{' '}
                      <span className="font-bold">Unassigned</span> queue.
                    </li>
                    <li>
                      Status will revert from{' '}
                      <span className="font-bold">Admission Confirmed</span> back to{' '}
                      <span className="font-bold">Reported &amp; Verified</span>.
                    </li>
                    {isSpotRoundType(revokingCandidate.roundType) &&
                      revokingCandidate.spotPublished === true && (
                        <li>
                          In <span className="font-bold">Spot Admission</span>, status will revert
                          from <span className="font-bold text-sky-800">Admitted</span> back to{' '}
                          <span className="font-bold text-emerald-800">Selected</span> and 1
                          vacancy will be restored in{' '}
                          <span className="font-bold">
                            {revokingCandidate.majorSubject || revokingCandidate.subject}
                          </span>
                          .
                        </li>
                      )}
                  </ul>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-cobalt-200">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRevokingCandidate(null)}
                    className="px-4 py-2 rounded-lg bg-snow-200 hover:bg-cobalt-100 text-cobalt-900 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleResetRollNumber(revokingCandidate)}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Undoing...' : 'Confirm Undo Roll No'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
