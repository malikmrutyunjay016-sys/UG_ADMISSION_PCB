import React, { useState, useMemo } from 'react';
import {
  MeritRecord,
  SpotAdmissionStatus,
  VacancySeat,
} from '../types/admission';
import {
  formatPhaseLabel,
  getRecordPhase,
  isSpotRoundType,
} from '../utils/phaseRoundUtils';
import { getOfficialDepartmentTitle } from '../utils/spotDocumentExporter';
import { exportCandidatesToExcel } from '../utils/excelParser';
import { getVacancyDocId } from '../data/seedData';
import {
  Search,
  Filter,
  GraduationCap,
  Copy,
  Check,
  Phone,
  CheckCircle2,
  Clock,
  XCircle,
  UserCheck,
  ArrowRightLeft,
  Sparkles,
  AlertCircle,
  RotateCcw,
  X,
  ArrowUpRight,
  Lock,
  Undo2,
  AlertTriangle,
  Building2,
  Pencil,
  Save,
  Download,
} from 'lucide-react';

interface SpotAdmissionViewProps {
  records: MeritRecord[];
  vacancies?: VacancySeat[];
  spotAdmissionVacancies?: VacancySeat[];
  isAdmin?: boolean;
  canManage?: boolean;
  onBatchUpdateRecords?: (updatedList: MeritRecord[]) => Promise<void> | void;
  onSaveSpotAdmissionVacancies?: (changedVacancies: VacancySeat[]) => Promise<void> | void;
  onOpenSpotLists?: () => void;
}

type CategoryFilter = 'all' | 'provisionally_selected' | 'waiting_list' | 'denied';

interface HonoursGroup {
  deptKey: string;
  displaySubject: string;
  stream: string;
  vacantSeats: number;
  isCustomVacancy: boolean;
  provisionallySelected: MeritRecord[];
  waitingList: MeritRecord[];
  deniedList: MeritRecord[];
}

function isSeatVacatedStatus(status?: SpotAdmissionStatus): boolean {
  return status === 'Denied to Take Admission' || status === 'Unreachable';
}

function sortBySpotMerit(a: MeritRecord, b: MeritRecord): number {
  const pctA = typeof a.percentage === 'number' ? a.percentage : 0;
  const pctB = typeof b.percentage === 'number' ? b.percentage : 0;
  if (pctB !== pctA) return pctB - pctA;

  const spotRankA = a.spotMeritRank || 999999;
  const spotRankB = b.spotMeritRank || 999999;
  if (spotRankA !== spotRankB) return spotRankA - spotRankB;

  const rankA = a.rank || 999999;
  const rankB = b.rank || 999999;
  if (rankA !== rankB) return rankA - rankB;

  return (a.applicantName || a.name || '').localeCompare(b.applicantName || b.name || '');
}

export const SpotAdmissionView: React.FC<SpotAdmissionViewProps> = ({
  records,
  vacancies = [],
  spotAdmissionVacancies = [],
  isAdmin = false,
  canManage = false,
  onBatchUpdateRecords,
  onSaveSpotAdmissionVacancies,
  onOpenSpotLists,
}) => {
  const [selectedStream, setSelectedStream] = useState<string>('All');
  const [selectedHonours, setSelectedHonours] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<MeritRecord | null>(null);
  const [admittedActionConfirm, setAdmittedActionConfirm] = useState<{
    student: MeritRecord;
    nextStatus: 'Selected' | 'Denied to Take Admission' | 'Unreachable';
  } | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'transfer' | 'info';
    message: string;
  } | null>(null);

  // Spot Admission-only Vacancy Editor Modal state
  const [isVacancyModalOpen, setIsVacancyModalOpen] = useState(false);
  const [vacancyModalStream, setVacancyModalStream] = useState<string>('All');
  const [vacancyModalSearch, setVacancyModalSearch] = useState<string>('');
  const [vacancyDrafts, setVacancyDrafts] = useState<Record<string, string>>({});
  const [isSavingVacancies, setIsSavingVacancies] = useState(false);
  const [vacancyError, setVacancyError] = useState<string | null>(null);

  // Admin-only Student Marks Editor Modal state (mirrors Spot Reporting & Waiting Lists)
  const [editingCandidate, setEditingCandidate] = useState<MeritRecord | null>(null);
  const [editMaxMarks, setEditMaxMarks] = useState<string>('');
  const [editMarksSecured, setEditMarksSecured] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // All Spot records that have been published to Spot Admission
  const publishedRecords = useMemo(() => {
    return records.filter(
      (r) =>
        isSpotRoundType(r.roundType) &&
        r.spotDestination !== 'oic_spot_console' &&
        r.spotPublished === true
    );
  }, [records]);

  // Override lookup map for Spot Admission-only vacancies
  const spotAdmissionOverrideByDeptKey = useMemo(() => {
    const map = new Map<string, VacancySeat>();
    spotAdmissionVacancies.forEach((v) => {
      if (v.subject) {
        map.set(getOfficialDepartmentTitle(v.subject), v);
      }
    });
    return map;
  }, [spotAdmissionVacancies]);

  // Combined effective vacancies for Spot Admission ONLY (inherits base vacancies, overlaid with Spot Admission overrides)
  const effectiveVacancyRows = useMemo(() => {
    const rowsByDept = new Map<string, VacancySeat>();

    vacancies.forEach((v) => {
      if (!v.subject) return;
      const deptKey = getOfficialDepartmentTitle(v.subject);
      const override = spotAdmissionOverrideByDeptKey.get(deptKey);
      rowsByDept.set(deptKey, override ? { ...v, ...override, subject: v.subject, stream: v.stream } : v);
    });

    publishedRecords.forEach((r) => {
      const subj = (r.majorSubject || r.subject || '').trim();
      if (!subj) return;
      const deptKey = getOfficialDepartmentTitle(subj);
      if (!rowsByDept.has(deptKey)) {
        const override = spotAdmissionOverrideByDeptKey.get(deptKey);
        rowsByDept.set(
          deptKey,
          override || {
            id: getVacancyDocId(subj),
            stream: r.stream || 'Arts',
            subject: subj,
            totalSeats: 0,
            admittedSeats: 0,
            vacantSeats: 0,
            cutoffPercentage: 0,
          }
        );
      }
    });

    return Array.from(rowsByDept.values());
  }, [vacancies, spotAdmissionOverrideByDeptKey, publishedRecords]);

  // Lookup map from normalized official department title -> effective VacancySeat (Spot Admission only)
  const vacancyByDeptKey = useMemo(() => {
    const map = new Map<string, VacancySeat>();
    effectiveVacancyRows.forEach((v) => {
      if (v.subject) {
        map.set(getOfficialDepartmentTitle(v.subject), v);
      }
    });
    return map;
  }, [effectiveVacancyRows]);

  const filteredVacancyRows = useMemo(() => {
    const q = vacancyModalSearch.trim().toLowerCase();
    return effectiveVacancyRows.filter((v) => {
      if (vacancyModalStream !== 'All' && v.stream !== vacancyModalStream) return false;
      if (q && !v.subject.toLowerCase().includes(q) && !v.stream.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [effectiveVacancyRows, vacancyModalStream, vacancyModalSearch]);

  // Count of Admitted students per Honours subject across all published Spot Admission records
  const admittedCountByDeptKey = useMemo(() => {
    const map = new Map<string, number>();
    publishedRecords.forEach((r) => {
      if (isSeatVacatedStatus(r.spotAdmissionStatus)) return;
      if (r.spotAdmissionStatus !== 'Admitted') return;
      const deptKey = getOfficialDepartmentTitle(r.majorSubject || r.subject || '');
      if (!deptKey) return;
      map.set(deptKey, (map.get(deptKey) || 0) + 1);
    });
    return map;
  }, [publishedRecords]);

  // Effective remaining vacancy for a subject in Spot Admission:
  // configured Spot Admission vacancy minus the number of students marked Admitted in that subject
  const getRemainingVacantSeats = (deptKey: string): number => {
    const configured = Math.max(0, Number(vacancyByDeptKey.get(deptKey)?.vacantSeats) || 0);
    const admitted = admittedCountByDeptKey.get(deptKey) || 0;
    return Math.max(0, configured - admitted);
  };

  const totalEffectiveVacantSeats = useMemo(() => {
    return effectiveVacancyRows
      .filter((v) => selectedStream === 'All' || v.stream === selectedStream)
      .reduce((sum, v) => {
        const deptKey = getOfficialDepartmentTitle(v.subject);
        const configured = Math.max(0, Number(v.vacantSeats) || 0);
        const admitted = admittedCountByDeptKey.get(deptKey) || 0;
        return sum + Math.max(0, configured - admitted);
      }, 0);
  }, [effectiveVacancyRows, selectedStream, admittedCountByDeptKey]);

  // Available stream options
  const streamOptions = useMemo(() => {
    const base = ['All', 'Science', 'Arts', 'Commerce'];
    const hasSelfFinancing = publishedRecords.some((r) => r.stream === 'Self-Financing');
    return hasSelfFinancing ? [...base, 'Self-Financing'] : base;
  }, [publishedRecords]);

  // Available Honours subjects among published records
  const honoursOptions = useMemo(() => {
    const seen = new Map<string, string>();
    publishedRecords.forEach((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return;
      const rawSubj = (r.majorSubject || r.subject || '').trim();
      if (!rawSubj) return;
      const key = getOfficialDepartmentTitle(rawSubj);
      if (!seen.has(key)) {
        seen.set(key, rawSubj);
      }
    });
    return Array.from(seen.entries())
      .map(([deptKey, label]) => ({ deptKey, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [publishedRecords, selectedStream]);

  // Summary counts across all published records
  const summaryStats = useMemo(() => {
    let provisionallySelected = 0;
    let admitted = 0;
    let waitingList = 0;
    let denied = 0;

    publishedRecords.forEach((r) => {
      if (isSeatVacatedStatus(r.spotAdmissionStatus)) {
        denied += 1;
      } else if (r.spotListCategory === 'provisionally_selected') {
        provisionallySelected += 1;
        if (r.spotAdmissionStatus === 'Admitted') {
          admitted += 1;
        }
      } else {
        waitingList += 1;
      }
    });

    return {
      total: publishedRecords.length,
      provisionallySelected,
      admitted,
      waitingList,
      denied,
    };
  }, [publishedRecords]);

  // Filter published records and organize into Honours groups
  const honoursGroups = useMemo<HonoursGroup[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = publishedRecords.filter((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;

      const deptKey = getOfficialDepartmentTitle(r.majorSubject || r.subject || '');
      if (selectedHonours !== 'All' && deptKey !== selectedHonours) return false;

      if (categoryFilter === 'provisionally_selected') {
        if (
          r.spotListCategory !== 'provisionally_selected' &&
          !isSeatVacatedStatus(r.spotAdmissionStatus)
        ) {
          return false;
        }
      } else if (categoryFilter === 'waiting_list') {
        if (
          r.spotListCategory !== 'waiting_list' ||
          isSeatVacatedStatus(r.spotAdmissionStatus)
        ) {
          return false;
        }
      } else if (categoryFilter === 'denied') {
        if (!isSeatVacatedStatus(r.spotAdmissionStatus)) {
          return false;
        }
      }

      if (q) {
        const matches =
          (r.barcodeNumber || '').toLowerCase().includes(q) ||
          (r.applicantName || r.name || '').toLowerCase().includes(q) ||
          (r.mobileNumber || r.mobile || '').toLowerCase().includes(q) ||
          (r.majorSubject || r.subject || '').toLowerCase().includes(q) ||
          deptKey.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    const groupsMap = new Map<string, HonoursGroup>();
    filtered.forEach((r) => {
      const rawSubject = (r.majorSubject || r.subject || 'General').trim();
      const deptKey = getOfficialDepartmentTitle(rawSubject);
      const vacancyInfo = vacancyByDeptKey.get(deptKey);

      if (!groupsMap.has(deptKey)) {
        groupsMap.set(deptKey, {
          deptKey,
          displaySubject: vacancyInfo?.subject || rawSubject,
          stream: vacancyInfo?.stream || r.stream || 'Arts',
          vacantSeats: getRemainingVacantSeats(deptKey),
          isCustomVacancy: spotAdmissionOverrideByDeptKey.has(deptKey),
          provisionallySelected: [],
          waitingList: [],
          deniedList: [],
        });
      }

      const group = groupsMap.get(deptKey)!;
      if (isSeatVacatedStatus(r.spotAdmissionStatus)) {
        // Keep Denied to Take Admission / Unreachable students right inside Provisionally Selected List
        group.provisionallySelected.push(r);
        group.deniedList.push(r);
      } else if (r.spotListCategory === 'provisionally_selected') {
        group.provisionallySelected.push(r);
      } else {
        group.waitingList.push(r);
      }
    });

    // Preserve catalog order from vacancies, then alphabetical for any custom subjects
    const catalogOrder = new Map<string, number>();
    vacancies.forEach((v, idx) => {
      catalogOrder.set(getOfficialDepartmentTitle(v.subject), idx);
    });

    const groups = Array.from(groupsMap.values());
    groups.forEach((g) => {
      g.provisionallySelected.sort(sortBySpotMerit);
      g.waitingList.sort(sortBySpotMerit);
      g.deniedList.sort(sortBySpotMerit);
    });

    groups.sort((a, b) => {
      const orderA = catalogOrder.has(a.deptKey) ? catalogOrder.get(a.deptKey)! : 99999;
      const orderB = catalogOrder.has(b.deptKey) ? catalogOrder.get(b.deptKey)! : 99999;
      if (orderA !== orderB) return orderA - orderB;
      return a.displaySubject.localeCompare(b.displaySubject);
    });

    return groups;
  }, [
    publishedRecords,
    selectedStream,
    selectedHonours,
    categoryFilter,
    searchQuery,
    vacancyByDeptKey,
    admittedCountByDeptKey,
    spotAdmissionOverrideByDeptKey,
    vacancies,
  ]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 2000);
  };

  const handleStreamChange = (stream: string) => {
    setSelectedStream(stream);
    setSelectedHonours('All');
  };

  const hasActiveFilters =
    selectedStream !== 'All' ||
    selectedHonours !== 'All' ||
    categoryFilter !== 'all' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setSelectedStream('All');
    setSelectedHonours('All');
    setCategoryFilter('all');
    setSearchQuery('');
  };

  // Update a Provisionally Selected student's status:
  // - 'Selected' -> marks active provisional selection
  // - 'Admitted' -> confirms admission
  // - 'Denied to Take Admission' -> marks student denied & automatically transfers the seat
  //   to the next eligible waiting-list student in that same Honours subject
  const handleStatusDecision = async (
    student: MeritRecord,
    nextStatus: SpotAdmissionStatus,
    skipAdminConfirm = false
  ) => {
    if (!canManage || !onBatchUpdateRecords) return;
    if (busyStudentId) return;

    const currentStatus: SpotAdmissionStatus = student.spotAdmissionStatus || 'Selected';
    if (currentStatus === nextStatus) return;

    // Require explicit Admin confirmation whenever an already-Admitted student is changed
    // via Undo Admission (Selected), Denied to Take Admission, or Unreachable.
    if (currentStatus === 'Admitted' && !skipAdminConfirm) {
      if (!isAdmin) return;
      if (
        nextStatus === 'Selected' ||
        nextStatus === 'Denied to Take Admission' ||
        nextStatus === 'Unreachable'
      ) {
        setAdmittedActionConfirm({ student, nextStatus });
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const studentName = student.applicantName || student.name;
    const deptKey = getOfficialDepartmentTitle(student.majorSubject || student.subject || '');
    const deptDisplay = student.majorSubject || student.subject || deptKey;
    const configuredSeats = Math.max(0, Number(vacancyByDeptKey.get(deptKey)?.vacantSeats) || 0);
    const currentAdmittedCount = admittedCountByDeptKey.get(deptKey) || 0;
    const prevRemainingVacancy = Math.max(0, configuredSeats - currentAdmittedCount);

    setBusyStudentId(student.id);
    try {
      if (isSeatVacatedStatus(nextStatus)) {
        // Find the next eligible waiting-list student in the exact same Honours subject
        const eligibleWaitlist = publishedRecords
          .filter((r) => {
            if (r.id === student.id) return false;
            const rDept = getOfficialDepartmentTitle(r.majorSubject || r.subject || '');
            if (rDept !== deptKey) return false;
            if (r.spotListCategory !== 'waiting_list') return false;
            if (isSeatVacatedStatus(r.spotAdmissionStatus)) return false;
            if (r.spotAdmissionStatus === 'Admitted') return false;
            return true;
          })
          .sort(sortBySpotMerit);

        const nextEligible = eligibleWaitlist[0] || null;
        const wasAdmitted = currentStatus === 'Admitted';
        const nextRemainingVacancy = wasAdmitted
          ? Math.max(0, configuredSeats - Math.max(0, currentAdmittedCount - 1))
          : prevRemainingVacancy;
        const vacancyRestoreNote = wasAdmitted
          ? ` Admission undone (vacancy restored from ${prevRemainingVacancy} to ${nextRemainingVacancy}).`
          : '';

        const updatedVacated: MeritRecord = {
          ...student,
          spotListCategory: 'provisionally_selected',
          spotAdmissionStatus: nextStatus,
          spotStatusUpdatedAt: nowIso,
          spotSeatTransferredTo: nextEligible
            ? `${nextEligible.applicantName || nextEligible.name} (${nextEligible.barcodeNumber})`
            : 'No waiting-list candidate remaining',
          spotSeatTransferredToId: nextEligible ? nextEligible.id : '',
          ...(wasAdmitted
            ? {
                rollNumber: '',
                rollAllottedAt: '',
                rollAllottedBy: '',
              }
            : {}),
          status: nextStatus === 'Unreachable' ? 'Absent' : 'Rejected',
          updatedAt: nowIso,
        };

        const batchUpdates: MeritRecord[] = [updatedVacated];

        if (nextEligible) {
          const promotedName = nextEligible.applicantName || nextEligible.name;
          const updatedPromoted: MeritRecord = {
            ...nextEligible,
            spotListCategory: 'provisionally_selected',
            spotAdmissionStatus: 'Selected',
            spotStatusUpdatedAt: nowIso,
            spotPromotedFromWaitlist: true,
            spotSeatTransferredFrom: `${studentName} (${student.barcodeNumber})`,
            reportingDate: nextEligible.reportingDate || nowIso.split('T')[0],
            status: 'Spot Eligible',
            updatedAt: nowIso,
          };
          batchUpdates.push(updatedPromoted);

          await onBatchUpdateRecords(batchUpdates);
          setStatusFeedback({
            type: 'transfer',
            message: `Seat transferred in ${deptDisplay}: ${studentName} (${student.barcodeNumber}) marked "${nextStatus}" → ${promotedName} (${nextEligible.barcodeNumber}, ${nextEligible.percentage.toFixed(2)}%) automatically promoted from Waiting List to Provisionally Selected & sent to Verification Console.${vacancyRestoreNote}`,
          });
        } else {
          await onBatchUpdateRecords(batchUpdates);
          setStatusFeedback({
            type: 'info',
            message: `${studentName} (${student.barcodeNumber}) marked "${nextStatus}" in ${deptDisplay}.${vacancyRestoreNote} No remaining eligible candidates in the Waiting List for this Honours.`,
          });
        }
      } else {
        const wasVerified =
          student.status === 'Reported & Verified' ||
          Boolean(student.rollNumber) ||
          Boolean(student.notes?.toLowerCase().includes('verified'));
        const updatedRecord: MeritRecord = {
          ...student,
          spotListCategory: 'provisionally_selected',
          spotAdmissionStatus: nextStatus,
          spotStatusUpdatedAt: nowIso,
          status:
            nextStatus === 'Admitted'
              ? 'Admission Confirmed'
              : wasVerified
              ? 'Reported & Verified'
              : 'Spot Eligible',
          ...(nextStatus === 'Selected' && currentStatus === 'Admitted'
            ? {
                rollNumber: '',
                rollAllottedAt: '',
                rollAllottedBy: '',
              }
            : {}),
          updatedAt: nowIso,
        };
        await onBatchUpdateRecords([updatedRecord]);

        if (nextStatus === 'Admitted') {
          const nextRemainingVacancy = Math.max(0, configuredSeats - (currentAdmittedCount + 1));
          setStatusFeedback({
            type: 'success',
            message: `Confirmed admission for ${studentName} (${student.barcodeNumber}) in ${deptDisplay}. Vacancy decreased from ${prevRemainingVacancy} to ${nextRemainingVacancy}.`,
          });
        } else if (currentStatus === 'Admitted') {
          const nextRemainingVacancy = Math.max(
            0,
            configuredSeats - Math.max(0, currentAdmittedCount - 1)
          );
          setStatusFeedback({
            type: 'info',
            message: `Undid admission for ${studentName} (${student.barcodeNumber}) in ${deptDisplay}. Status restored to "Selected" and vacancy restored from ${prevRemainingVacancy} to ${nextRemainingVacancy}.`,
          });
        } else {
          setStatusFeedback({
            type: 'success',
            message: `Updated status to "Selected" for ${studentName} (${student.barcodeNumber}) in ${deptDisplay}.`,
          });
        }
      }
    } catch (err) {
      console.error('Failed to update Spot Admission status:', err);
    } finally {
      setBusyStudentId(null);
    }
  };

  // Locate the waiting-list candidate who received a denied student's transferred seat (if still Selected)
  const findPromotedRecipient = (deniedStudent: MeritRecord): MeritRecord | null => {
    const deptKey = getOfficialDepartmentTitle(
      deniedStudent.majorSubject || deniedStudent.subject || ''
    );
    const deniedLabel = `${deniedStudent.applicantName || deniedStudent.name} (${deniedStudent.barcodeNumber})`;

    // 1. Direct ID match (stored on denial)
    if (deniedStudent.spotSeatTransferredToId) {
      const byId = publishedRecords.find((r) => r.id === deniedStudent.spotSeatTransferredToId);
      if (byId) return byId;
    }

    // 2. Match via spotSeatTransferredFrom audit label in same Honours
    const byFromLabel = publishedRecords.find(
      (r) =>
        r.id !== deniedStudent.id &&
        getOfficialDepartmentTitle(r.majorSubject || r.subject || '') === deptKey &&
        r.spotSeatTransferredFrom === deniedLabel
    );
    if (byFromLabel) return byFromLabel;

    // 3. Fallback: match by spotSeatTransferredTo string ("Name (Barcode)")
    if (deniedStudent.spotSeatTransferredTo) {
      const byToLabel = publishedRecords.find((r) => {
        if (r.id === deniedStudent.id) return false;
        if (getOfficialDepartmentTitle(r.majorSubject || r.subject || '') !== deptKey) return false;
        const candidateLabel = `${r.applicantName || r.name} (${r.barcodeNumber})`;
        return candidateLabel === deniedStudent.spotSeatTransferredTo;
      });
      if (byToLabel) return byToLabel;
    }

    return null;
  };

  const undoPromotedRecipient = useMemo(() => {
    if (!undoTarget) return null;
    return findPromotedRecipient(undoTarget);
  }, [undoTarget, publishedRecords]);

  // Preview details for Admin confirmation modal when modifying an already-Admitted student
  const admittedConfirmPreview = useMemo(() => {
    if (!admittedActionConfirm) return null;
    const { student, nextStatus } = admittedActionConfirm;
    const deptKey = getOfficialDepartmentTitle(student.majorSubject || student.subject || '');
    const deptDisplay = student.majorSubject || student.subject || deptKey;
    const configuredSeats = Math.max(0, Number(vacancyByDeptKey.get(deptKey)?.vacantSeats) || 0);
    const currentAdmittedCount = admittedCountByDeptKey.get(deptKey) || 0;
    const prevRemainingVacancy = Math.max(0, configuredSeats - currentAdmittedCount);
    const nextRemainingVacancy = Math.max(
      0,
      configuredSeats - Math.max(0, currentAdmittedCount - 1)
    );

    let nextEligibleWaitlist: MeritRecord | null = null;
    if (isSeatVacatedStatus(nextStatus)) {
      const eligible = publishedRecords
        .filter((r) => {
          if (r.id === student.id) return false;
          const rDept = getOfficialDepartmentTitle(r.majorSubject || r.subject || '');
          if (rDept !== deptKey) return false;
          if (r.spotListCategory !== 'waiting_list') return false;
          if (isSeatVacatedStatus(r.spotAdmissionStatus)) return false;
          if (r.spotAdmissionStatus === 'Admitted') return false;
          return true;
        })
        .sort(sortBySpotMerit);
      nextEligibleWaitlist = eligible[0] || null;
    }

    return {
      deptDisplay,
      prevRemainingVacancy,
      nextRemainingVacancy,
      nextEligibleWaitlist,
    };
  }, [admittedActionConfirm, vacancyByDeptKey, admittedCountByDeptKey, publishedRecords]);

  // Execute confirmed Admin status change on an already-Admitted student
  const handleConfirmAdmittedAction = async () => {
    if (!isAdmin || !admittedActionConfirm || busyStudentId) return;
    const { student, nextStatus } = admittedActionConfirm;
    await handleStatusDecision(student, nextStatus, true);
    setAdmittedActionConfirm(null);
  };

  // Execute confirmed Admin undo for a Denied to Take Admission or Unreachable student
  const handleConfirmUndoDenied = async () => {
    if (!isAdmin || !undoTarget || !onBatchUpdateRecords || busyStudentId) return;

    const student = undoTarget;
    const nowIso = new Date().toISOString();
    const studentName = student.applicantName || student.name;
    const deptDisplay =
      student.majorSubject ||
      student.subject ||
      getOfficialDepartmentTitle(student.majorSubject || student.subject || '');

    const recipient = findPromotedRecipient(student);
    const canRevertRecipient =
      recipient !== null &&
      recipient.spotListCategory === 'provisionally_selected' &&
      (recipient.spotAdmissionStatus || 'Selected') === 'Selected';

    setBusyStudentId(student.id);
    try {
      const restoredStudent: MeritRecord = {
        ...student,
        spotListCategory: 'provisionally_selected',
        spotAdmissionStatus: 'Selected',
        spotStatusUpdatedAt: nowIso,
        spotSeatTransferredTo: '',
        spotSeatTransferredToId: '',
        reportingDate: student.reportingDate || nowIso.split('T')[0],
        status: 'Spot Eligible',
        updatedAt: nowIso,
      };

      const batchUpdates: MeritRecord[] = [restoredStudent];

      if (canRevertRecipient && recipient) {
        const revertedRecipient: MeritRecord = {
          ...recipient,
          spotListCategory: 'waiting_list',
          spotAdmissionStatus: 'Selected', // kept clean; Waiting List renders from spotListCategory === 'waiting_list'
          spotPromotedFromWaitlist: false,
          spotSeatTransferredFrom: '',
          status: 'Waiting',
          updatedAt: nowIso,
        };
        batchUpdates.push(revertedRecipient);

        await onBatchUpdateRecords(batchUpdates);
        const recipientName = recipient.applicantName || recipient.name;
        setStatusFeedback({
          type: 'transfer',
          message: `Undo completed in ${deptDisplay}: ${studentName} (${student.barcodeNumber}) restored to Provisionally Selected, and ${recipientName} (${recipient.barcodeNumber}) returned to Waiting List.`,
        });
      } else {
        await onBatchUpdateRecords(batchUpdates);
        setStatusFeedback({
          type: 'success',
          message: `Undo completed in ${deptDisplay}: ${studentName} (${student.barcodeNumber}) restored to Provisionally Selected.`,
        });
      }

      setUndoTarget(null);
    } catch (err) {
      console.error('Failed to undo Denied to Take Admission:', err);
    } finally {
      setBusyStudentId(null);
    }
  };

  // Open Spot Admission-only Vacancy Editor modal (optionally focused on a single Honours subject)
  const openVacancyModal = (focusSubject?: string) => {
    if (!isAdmin) return;
    const drafts: Record<string, string> = {};
    effectiveVacancyRows.forEach((v) => {
      const key = v.id || getVacancyDocId(v.subject);
      const deptKey = getOfficialDepartmentTitle(v.subject);
      drafts[key] = String(getRemainingVacantSeats(deptKey));
    });
    setVacancyDrafts(drafts);
    setVacancyError(null);
    setVacancyModalStream(focusSubject ? 'All' : selectedStream);
    setVacancyModalSearch(focusSubject || '');
    setIsVacancyModalOpen(true);
  };

  const closeVacancyModal = () => {
    if (isSavingVacancies) return;
    setIsVacancyModalOpen(false);
    setVacancyError(null);
  };

  const handleStepVacancy = (key: string, delta: number) => {
    const current = parseInt(vacancyDrafts[key] || '0', 10);
    const next = Math.max(0, Math.min(9999, (Number.isNaN(current) ? 0 : current) + delta));
    setVacancyDrafts((prev) => ({ ...prev, [key]: String(next) }));
  };

  // Save Spot Admission-only vacancy overrides and rebalance Provisionally Selected / Waiting List seats
  const handleSaveVacancies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onSaveSpotAdmissionVacancies) return;

    const changed: VacancySeat[] = [];
    for (const row of effectiveVacancyRows) {
      const key = row.id || getVacancyDocId(row.subject);
      const rawVal = vacancyDrafts[key];
      if (rawVal === undefined) continue;
      const parsed = parseInt(rawVal, 10);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 9999) {
        setVacancyError(`Vacancy for "${row.subject}" must be a whole number between 0 and 9999.`);
        return;
      }
      const deptKey = getOfficialDepartmentTitle(row.subject);
      const admittedInDept = admittedCountByDeptKey.get(deptKey) || 0;
      const currentRemaining = Math.max(0, (Number(row.vacantSeats) || 0) - admittedInDept);
      if (parsed !== currentRemaining) {
        const newConfiguredSeats = Math.min(9999, parsed + admittedInDept);
        changed.push({
          ...row,
          id: key,
          vacantSeats: newConfiguredSeats,
          admittedSeats: admittedInDept,
          totalSeats: Math.max(newConfiguredSeats, Number(row.totalSeats) || 0),
        });
      }
    }

    if (changed.length === 0) {
      setIsVacancyModalOpen(false);
      return;
    }

    setIsSavingVacancies(true);
    setVacancyError(null);
    try {
      // 1. Persist overrides exclusively to spot_admission_vacancies (never touches Spot Reporting & Waiting Lists)
      await onSaveSpotAdmissionVacancies(changed);

      // 2. Rebalance Provisionally Selected & Waiting List in Spot Admission for each updated Honours
      const nowIso = new Date().toISOString();
      const rebalanced: MeritRecord[] = [];
      let promotedCount = 0;
      let movedToWaitlistCount = 0;

      if (onBatchUpdateRecords && publishedRecords.length > 0) {
        changed.forEach((changedVacancy) => {
          const deptKey = getOfficialDepartmentTitle(changedVacancy.subject);
          const newSeatLimit = Math.max(0, Number(changedVacancy.vacantSeats) || 0);

          const deptStudents = publishedRecords.filter(
            (r) =>
              getOfficialDepartmentTitle(r.majorSubject || r.subject || '') === deptKey &&
              !isSeatVacatedStatus(r.spotAdmissionStatus)
          );

          const activeSelected = deptStudents
            .filter((r) => r.spotListCategory === 'provisionally_selected')
            .sort(sortBySpotMerit);
          const activeWaiting = deptStudents
            .filter((r) => r.spotListCategory !== 'provisionally_selected')
            .sort(sortBySpotMerit);

          if (newSeatLimit > activeSelected.length) {
            const seatsToFill = newSeatLimit - activeSelected.length;
            const toPromote = activeWaiting.slice(0, seatsToFill);
            toPromote.forEach((cand) => {
              promotedCount += 1;
              rebalanced.push({
                ...cand,
                spotListCategory: 'provisionally_selected',
                spotAdmissionStatus: 'Selected',
                spotPromotedFromWaitlist: false,
                spotSeatTransferredFrom: '',
                status: 'Spot Eligible',
                updatedAt: nowIso,
              });
            });
          } else if (newSeatLimit < activeSelected.length) {
            // Only move non-Admitted ("Selected") students back to Waiting List, starting from lowest merit
            const excess = activeSelected.length - newSeatLimit;
            const demotable = activeSelected
              .filter((r) => (r.spotAdmissionStatus || 'Selected') !== 'Admitted')
              .reverse();
            const toDemote = demotable.slice(0, excess);
            toDemote.forEach((cand) => {
              movedToWaitlistCount += 1;
              rebalanced.push({
                ...cand,
                spotListCategory: 'waiting_list',
                spotPromotedFromWaitlist: false,
                spotSeatTransferredFrom: '',
                status: 'Waiting',
                updatedAt: nowIso,
              });
            });
          }
        });

        if (rebalanced.length > 0) {
          await onBatchUpdateRecords(rebalanced);
        }
      }

      setIsVacancyModalOpen(false);
      const rebalanceParts: string[] = [];
      if (promotedCount > 0) {
        rebalanceParts.push(
          `${promotedCount} student${promotedCount === 1 ? '' : 's'} promoted to Provisionally Selected`
        );
      }
      if (movedToWaitlistCount > 0) {
        rebalanceParts.push(
          `${movedToWaitlistCount} student${movedToWaitlistCount === 1 ? '' : 's'} moved to Waiting List`
        );
      }
      const rebalanceNote =
        rebalanceParts.length > 0 ? ` (${rebalanceParts.join(', ')}).` : '.';
      setStatusFeedback({
        type: promotedCount > 0 || movedToWaitlistCount > 0 ? 'transfer' : 'success',
        message: `Updated Spot Admission-only vacancy for ${changed.length} Honours subject${
          changed.length === 1 ? '' : 's'
        }${rebalanceNote} Spot Reporting & Waiting Lists remains unchanged.`,
      });
    } catch (err) {
      console.error('Failed to save Spot Admission vacancies:', err);
      setVacancyError('Could not save Spot Admission vacancies right now. Please try again.');
    } finally {
      setIsSavingVacancies(false);
    }
  };

  // Admin-only: Open Maximum Mark & Secure Mark Editor for any student in Spot Admission
  const openEditModal = (candidate: MeritRecord) => {
    if (!isAdmin) return;
    setEditingCandidate(candidate);
    setEditError(null);
    setEditMaxMarks(
      typeof candidate.maxMarks === 'number' && !Number.isNaN(candidate.maxMarks) && candidate.maxMarks > 0
        ? String(candidate.maxMarks)
        : ''
    );
    setEditMarksSecured(
      typeof candidate.marksSecured === 'number' && !Number.isNaN(candidate.marksSecured) && candidate.marksSecured >= 0
        ? String(candidate.marksSecured)
        : ''
    );
  };

  const closeEditModal = () => {
    if (isSavingEdit) return;
    setEditingCandidate(null);
    setEditMaxMarks('');
    setEditMarksSecured('');
    setEditError(null);
  };

  // Live auto-calculated percentage preview from Maximum Mark & Secure Mark
  const computedEditPercentage = useMemo(() => {
    const parsedMax = parseFloat(editMaxMarks);
    const parsedSecured = parseFloat(editMarksSecured);
    if (
      Number.isNaN(parsedMax) ||
      Number.isNaN(parsedSecured) ||
      parsedMax <= 0 ||
      parsedSecured < 0 ||
      parsedSecured > parsedMax
    ) {
      return null;
    }
    return Math.round((parsedSecured / parsedMax) * 10000) / 100;
  }, [editMaxMarks, editMarksSecured]);

  // All Honours subjects where the currently edited student appears in Spot lists
  const editingCandidateSubjects = useMemo(() => {
    if (!editingCandidate) return [];
    const targetBarcode = (editingCandidate.barcodeNumber || '').trim().toUpperCase();
    const seen = new Set<string>();
    const subjects: string[] = [];

    records.forEach((r) => {
      if (!isSpotRoundType(r.roundType) || r.spotDestination === 'oic_spot_console') return;
      const sameStudent =
        r.id === editingCandidate.id ||
        (targetBarcode !== '' && (r.barcodeNumber || '').trim().toUpperCase() === targetBarcode);
      if (!sameStudent) return;
      const subj = (r.majorSubject || r.subject || '').trim();
      const key = getOfficialDepartmentTitle(subj);
      if (subj && !seen.has(key)) {
        seen.add(key);
        subjects.push(subj);
      }
    });

    return subjects;
  }, [editingCandidate, records]);

  // Admin-only: Save edited Maximum Mark & Secure Mark across every subject for this student
  // and re-sort/re-rank students in every affected Honours subject by the new Mark (%)
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingCandidate || !onBatchUpdateRecords) return;

    const parsedMax = parseFloat(editMaxMarks);
    const parsedSecured = parseFloat(editMarksSecured);

    if (Number.isNaN(parsedMax) || parsedMax <= 0) {
      setEditError('Maximum Mark must be a valid number greater than 0.');
      return;
    }
    if (Number.isNaN(parsedSecured) || parsedSecured < 0) {
      setEditError('Secure Mark must be a valid number of 0 or greater.');
      return;
    }
    if (parsedSecured > parsedMax) {
      setEditError('Secure Mark cannot be greater than Maximum Mark.');
      return;
    }

    const roundedMax = Math.round(parsedMax * 100) / 100;
    const roundedSecured = Math.round(parsedSecured * 100) / 100;
    const adjustedPct = Math.round((roundedSecured / roundedMax) * 10000) / 100;
    const nowIso = new Date().toISOString();
    const targetBarcode = (editingCandidate.barcodeNumber || '').trim().toUpperCase();

    const isSameStudent = (r: MeritRecord) =>
      r.id === editingCandidate.id ||
      (targetBarcode !== '' && (r.barcodeNumber || '').trim().toUpperCase() === targetBarcode);

    // 1. Update Maximum Mark, Secure Mark, and adjusted Mark (%) across EVERY subject for this student
    const updatedById = new Map<string, MeritRecord>();
    const affectedDeptKeys = new Set<string>();

    records.forEach((rec) => {
      if (!isSpotRoundType(rec.roundType)) return;
      if (!isSameStudent(rec)) return;

      const updatedStudentRec: MeritRecord = {
        ...rec,
        maxMarks: roundedMax,
        marksSecured: roundedSecured,
        percentage: adjustedPct,
        updatedAt: nowIso,
      };
      if (rec.spotDestination !== 'oic_spot_console') {
        affectedDeptKeys.add(getOfficialDepartmentTitle(rec.majorSubject || rec.subject || ''));
      }
      updatedById.set(rec.id, updatedStudentRec);
    });

    // 2. For every affected Honours subject, re-sort all students by Mark (%) descending,
    //    update ranks, and re-allocate Provisionally Selected vs Waiting List in Spot Admission
    const spotBaseRecords = records.filter(
      (r) => isSpotRoundType(r.roundType) && r.spotDestination !== 'oic_spot_console'
    );

    let promotedToSelectedCount = 0;
    let movedToWaitlistCount = 0;

    affectedDeptKeys.forEach((deptKey) => {
      const deptCandidates = spotBaseRecords
        .filter((r) => getOfficialDepartmentTitle(r.majorSubject || r.subject || '') === deptKey)
        .map((r) => updatedById.get(r.id) || r);

      deptCandidates.sort((a, b) => {
        const pctA = typeof a.percentage === 'number' ? a.percentage : 0;
        const pctB = typeof b.percentage === 'number' ? b.percentage : 0;
        if (pctB !== pctA) return pctB - pctA;
        const rankA = a.rank || 999999;
        const rankB = b.rank || 999999;
        if (rankA !== rankB) return rankA - rankB;
        return (a.applicantName || a.name || '').localeCompare(b.applicantName || b.name || '');
      });

      // Determine Spot Admission Provisionally Selected vs Waiting List slots in strict new Mark (%) order
      const publishedInDept = deptCandidates.filter((c) => c.spotPublished === true);
      const vacatedIds = new Set(
        publishedInDept
          .filter((c) => isSeatVacatedStatus(c.spotAdmissionStatus))
          .map((c) => c.id)
      );
      const admittedIds = new Set(
        publishedInDept
          .filter((c) => !vacatedIds.has(c.id) && c.spotAdmissionStatus === 'Admitted')
          .map((c) => c.id)
      );

      const effectiveVacantSeats = Math.max(
        0,
        Number(vacancyByDeptKey.get(deptKey)?.vacantSeats) || 0
      );
      const seatLimit = Math.max(effectiveVacantSeats, admittedIds.size);

      const selectedIds = new Set<string>(admittedIds);
      for (const candidate of publishedInDept) {
        if (selectedIds.size >= seatLimit) break;
        if (vacatedIds.has(candidate.id) || selectedIds.has(candidate.id)) continue;
        selectedIds.add(candidate.id);
      }

      deptCandidates.forEach((cand, idx) => {
        const newRank = idx + 1;
        const hadWaitingRank =
          cand.waitingRank !== undefined &&
          cand.waitingRank !== null &&
          String(cand.waitingRank).trim() !== '';
        const newWaitingRank = hadWaitingRank ? String(newRank) : cand.waitingRank;

        let nextCandidate: MeritRecord = {
          ...cand,
          rank: newRank,
          ...(hadWaitingRank ? { waitingRank: newWaitingRank } : {}),
          updatedAt: nowIso,
        };

        let changed =
          updatedById.has(cand.id) ||
          cand.rank !== newRank ||
          (hadWaitingRank && String(cand.waitingRank).trim() !== String(newRank));

        if (cand.spotPublished) {
          if (cand.spotMeritRank !== newRank) {
            changed = true;
          }
          nextCandidate.spotMeritRank = newRank;

          if (!vacatedIds.has(cand.id)) {
            if (selectedIds.has(cand.id)) {
              const keepAdmitted = admittedIds.has(cand.id);
              const nextSpotStatus: SpotAdmissionStatus = keepAdmitted ? 'Admitted' : 'Selected';
              const nextStatus: MeritRecord['status'] = keepAdmitted
                ? 'Admission Confirmed'
                : 'Spot Eligible';
              const wasWaiting = cand.spotListCategory !== 'provisionally_selected';

              if (
                wasWaiting ||
                cand.spotAdmissionStatus !== nextSpotStatus ||
                cand.status !== nextStatus
              ) {
                if (wasWaiting) promotedToSelectedCount += 1;
                changed = true;
              }

              nextCandidate = {
                ...nextCandidate,
                spotListCategory: 'provisionally_selected',
                spotAdmissionStatus: nextSpotStatus,
                status: nextStatus,
              };
            } else {
              const wasSelected = cand.spotListCategory === 'provisionally_selected';
              if (
                wasSelected ||
                cand.spotListCategory !== 'waiting_list' ||
                cand.status !== 'Waiting' ||
                cand.spotPromotedFromWaitlist
              ) {
                if (wasSelected) movedToWaitlistCount += 1;
                changed = true;
              }

              nextCandidate = {
                ...nextCandidate,
                spotListCategory: 'waiting_list',
                spotAdmissionStatus: 'Selected',
                spotPromotedFromWaitlist: false,
                spotSeatTransferredFrom: '',
                status: 'Waiting',
              };
            }
          }
        }

        if (changed) {
          updatedById.set(cand.id, nextCandidate);
        }
      });
    });

    const batchToSave = Array.from(updatedById.values());

    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onBatchUpdateRecords(batchToSave);
      const displayName = editingCandidate.applicantName || editingCandidate.name;
      const subjectCount = Math.max(1, affectedDeptKeys.size);
      const listShiftNotes: string[] = [];
      if (promotedToSelectedCount > 0) {
        listShiftNotes.push(
          `${promotedToSelectedCount} moved to Provisionally Selected`
        );
      }
      if (movedToWaitlistCount > 0) {
        listShiftNotes.push(`${movedToWaitlistCount} moved to Waiting List`);
      }
      const shiftSuffix =
        listShiftNotes.length > 0 ? ` (${listShiftNotes.join(', ')}).` : '.';

      setEditingCandidate(null);
      setEditMaxMarks('');
      setEditMarksSecured('');
      setStatusFeedback({
        type: listShiftNotes.length > 0 ? 'transfer' : 'success',
        message: `Updated Maximum Mark (${roundedMax}), Secure Mark (${roundedSecured}), and Mark (%) to ${adjustedPct.toFixed(2)}% for ${displayName} (${editingCandidate.barcodeNumber}) across ${subjectCount} subject${subjectCount === 1 ? '' : 's'} and re-sorted students by Mark (%)${shiftSuffix}`,
      });
    } catch (err) {
      console.error('Failed to update Spot Admission student marks:', err);
      setEditError('Unable to save changes right now. Please try again.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Feedback Banner */}
      {statusFeedback && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-xs font-semibold shadow-sm border ${
            statusFeedback.type === 'transfer'
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
              : statusFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {statusFeedback.type === 'transfer' ? (
              <ArrowRightLeft className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : statusFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{statusFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-cobalt-500/40">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-acid-300">
            Live Seat Allotment &amp; Waitlist Progression
          </div>
          <h2 className="text-2xl font-bold text-snow-50 font-outfit mt-0.5 flex items-center gap-2.5">
            <UserCheck className="w-6 h-6 text-acid-400 shrink-0" />
            <span>Spot Admission</span>
          </h2>
          <p className="text-xs text-cobalt-100 mt-1">
            Students published from Spot Reporting &amp; Waiting Lists are divided into{' '}
            <span className="text-emerald-300 font-bold">Provisionally Selected</span> and{' '}
            <span className="text-amber-300 font-bold">Waiting List</span>. Marking a provisionally selected student as{' '}
            <span className="text-rose-300 font-bold">Denied to Take Admission</span> or{' '}
            <span className="text-violet-300 font-bold">Unreachable</span> automatically transfers the seat to the next eligible waiting-list candidate in that Honours.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {!canManage && (
            <div className="px-3 py-1.5 rounded-lg bg-cobalt-900/70 border border-cobalt-400/40 text-[11px] font-semibold text-cobalt-100 inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-acid-400" />
              <span>View Only (Sign in as Admin / OIC Spot to update)</span>
            </div>
          )}
          {isAdmin && onSaveSpotAdmissionVacancies && (
            <button
              type="button"
              onClick={() => openVacancyModal()}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
              title="Edit seat vacancies for Spot Admission only (does not change Spot Reporting & Waiting Lists)"
            >
              <Building2 className="w-3.5 h-3.5 text-cobalt-950" />
              <span>Edit Vacancies</span>
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-cobalt-950 text-acid-400 font-mono text-[10px] tabular-nums">
                {totalEffectiveVacantSeats}
              </span>
            </button>
          )}
          {publishedRecords.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const ordered = honoursGroups.flatMap((g) => [
                  ...g.provisionallySelected,
                  ...g.waitingList,
                ]);
                exportCandidatesToExcel(
                  ordered.length > 0 ? ordered : publishedRecords,
                  `Panchayat_College_Spot_Admission_Register_${new Date().toISOString().split('T')[0]}.xlsx`,
                  undefined,
                  { isSpotConsole: true }
                );
              }}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
              title="Export Spot Admission list with all milestone dates & times to Excel"
            >
              <Download className="w-3.5 h-3.5 text-acid-400" />
              <span>Export Excel</span>
            </button>
          )}
          {onOpenSpotLists && (
            <button
              type="button"
              onClick={onOpenSpotLists}
              className="px-3.5 py-2 rounded-lg bg-snow-50 hover:bg-snow-200 border border-cobalt-300 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-cobalt-700" />
              <span>Spot &amp; Waiting Lists</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State when no data has been published yet */}
      {publishedRecords.length === 0 ? (
        <div className="bg-snow-50 border border-cobalt-200 rounded-2xl p-10 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-cobalt-100 border border-cobalt-200 flex items-center justify-center text-cobalt-700 mx-auto">
            <UserCheck className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-cobalt-950 font-outfit">
              No Spot Admission List Published Yet
            </h3>
            <p className="text-xs text-cobalt-700 leading-relaxed">
              {isAdmin
                ? 'Go to Spot Reporting & Waiting Lists and click the Publish tab beside Export Document to transfer candidates into Provisionally Selected and Waiting List.'
                : 'The Admission Committee has not published the Spot Admission list yet. Once published, Provisionally Selected and Waiting List candidates will appear here.'}
            </p>
          </div>
          {isAdmin && onOpenSpotLists && (
            <button
              type="button"
              onClick={onOpenSpotLists}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <span>Go to Spot Reporting &amp; Waiting Lists</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Color-Coded Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Provisionally Selected
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-950 mt-1 tabular-nums">
                {summaryStats.provisionallySelected}
              </div>
              <div className="text-[11px] text-emerald-800 mt-0.5">
                Active seat holders across Honours
              </div>
            </div>

            <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
                  Admitted
                </span>
                <UserCheck className="w-4 h-4 text-sky-700" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-sky-950 mt-1 tabular-nums">
                {summaryStats.admitted}
              </div>
              <div className="text-[11px] text-sky-800 mt-0.5">
                Confirmed spot admissions
              </div>
            </div>

            <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Waiting List
                </span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-amber-950 mt-1 tabular-nums">
                {summaryStats.waitingList}
              </div>
              <div className="text-[11px] text-amber-800 mt-0.5">
                Queued for automatic seat transfer
              </div>
            </div>

            <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                  Denied / Unreachable
                </span>
                <XCircle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-rose-950 mt-1 tabular-nums">
                {summaryStats.denied}
              </div>
              <div className="text-[11px] text-rose-800 mt-0.5">
                Seats transferred to next eligible
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 space-y-3.5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Stream Filter */}
              <div className="flex items-center gap-1.5 text-xs text-cobalt-900 flex-wrap">
                <Filter className="w-3.5 h-3.5 text-cobalt-600 shrink-0" />
                <span className="font-bold text-cobalt-950">Stream:</span>
                {streamOptions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleStreamChange(s)}
                    className={`px-2.5 py-1.5 rounded-md text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedStream === s
                        ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                        : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Honours Filter */}
              <div className="flex items-center gap-2 bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-1.5 text-xs text-cobalt-900 max-w-full">
                <GraduationCap className="w-3.5 h-3.5 text-cobalt-700 shrink-0" />
                <span className="font-bold text-cobalt-950 whitespace-nowrap">Honours:</span>
                <select
                  value={selectedHonours}
                  onChange={(e) => setSelectedHonours(e.target.value)}
                  className="bg-transparent text-cobalt-950 font-bold focus:outline-none cursor-pointer min-w-[160px] max-w-[280px] sm:max-w-[340px] truncate"
                  aria-label="Filter by Honours Subject"
                >
                  <option value="All">All Honours Subjects ({honoursOptions.length})</option>
                  {honoursOptions.map((opt) => (
                    <option key={opt.deptKey} value={opt.deptKey}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* List Type Filter & Reset */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-cobalt-200/80">
              <span className="text-xs font-bold text-cobalt-800 mr-1">Show:</span>
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  categoryFilter === 'all'
                    ? 'bg-cobalt-800 text-snow-50 border-cobalt-800'
                    : 'bg-snow-200 text-cobalt-900 border-cobalt-200 hover:bg-cobalt-100'
                }`}
              >
                All ({summaryStats.total})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('provisionally_selected')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  categoryFilter === 'provisionally_selected'
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                }`}
              >
                Provisionally Selected ({summaryStats.provisionallySelected})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('waiting_list')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  categoryFilter === 'waiting_list'
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                }`}
              >
                Waiting List ({summaryStats.waitingList})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('denied')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  categoryFilter === 'denied'
                    ? 'bg-rose-600 text-white border-rose-700'
                    : 'bg-rose-50 text-rose-900 border-rose-300 hover:bg-rose-100'
                }`}
              >
                Denied / Unreachable ({summaryStats.denied})
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="ml-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Barcode Number, Candidate Name, Mobile, or Honours..."
                className="w-full bg-snow-200 border border-cobalt-200 rounded-lg pl-9 pr-16 py-2 text-xs text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Honours-wise Color-Coded Lists */}
          {honoursGroups.length === 0 ? (
            <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-10 text-center text-xs text-cobalt-700 shadow-sm">
              No published Spot Admission candidates match the current filters.
            </div>
          ) : (
            <div className="space-y-6">
              {honoursGroups.map((group) => {
                const admittedInGroup = group.provisionallySelected.filter(
                  (s) => s.spotAdmissionStatus === 'Admitted'
                ).length;
                const activeSelectedInGroup = group.provisionallySelected.filter(
                  (s) => !isSeatVacatedStatus(s.spotAdmissionStatus)
                ).length;
                const deniedInGroup = group.deniedList.length;

                return (
                  <div
                    key={group.deptKey}
                    className="bg-snow-50 border border-cobalt-200 rounded-2xl overflow-hidden shadow-lg"
                  >
                    {/* Honours Subject Header */}
                    <div className="bg-gradient-to-r from-cobalt-900 via-cobalt-800 to-cobalt-700 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-acid-400 text-cobalt-950 text-[10px] font-extrabold uppercase tracking-wider">
                          {group.stream}
                        </span>
                        <h3 className="text-sm sm:text-base font-bold text-snow-50 font-outfit">
                          {group.displaySubject}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono font-bold">
                        <span className="px-2.5 py-1 rounded-md bg-cobalt-950/60 border border-cobalt-400/40 text-snow-50 tabular-nums inline-flex items-center gap-1.5">
                          <span>Vacancy: {group.vacantSeats}</span>
                          {group.isCustomVacancy && (
                            <span
                              className="px-1.5 py-0.2 rounded bg-acid-400/20 border border-acid-400/60 text-acid-300 text-[9px] uppercase tracking-wider"
                              title="Custom vacancy applied to Spot Admission only"
                            >
                              Edited
                            </span>
                          )}
                          {isAdmin && onSaveSpotAdmissionVacancies && (
                            <button
                              type="button"
                              onClick={() => openVacancyModal(group.displaySubject)}
                              className="ml-0.5 px-1.5 py-0.5 rounded bg-acid-400 hover:bg-acid-300 text-cobalt-950 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title={`Edit Spot Admission vacancy for ${group.displaySubject} (applied to Spot Admission only)`}
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                          )}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 tabular-nums">
                          Selected: {activeSelectedInGroup}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-sky-500/20 border border-sky-400/60 text-sky-200 tabular-nums">
                          Admitted: {admittedInGroup}
                        </span>
                        {deniedInGroup > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-400/60 text-rose-200 tabular-nums">
                            Denied/Unreachable: {deniedInGroup}
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/60 text-amber-200 tabular-nums">
                          Waiting: {group.waitingList.length}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-5">
                      {/* 1. PROVISIONALLY SELECTED SECTION (EMERALD GREEN THEME; DENIED/UNREACHABLE STAY IN PLACE WITH DISTINCT ROSE/VIOLET ROW COLOR) */}
                      {(categoryFilter === 'all' ||
                        categoryFilter === 'provisionally_selected' ||
                        categoryFilter === 'denied') && (
                        <div className="rounded-xl border-2 border-emerald-400 overflow-hidden bg-emerald-50/40">
                          <div className="bg-emerald-700 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                              <span className="text-xs font-extrabold uppercase tracking-wider">
                                {categoryFilter === 'denied'
                                  ? 'Provisionally Selected List — Denied / Unreachable'
                                  : 'Provisionally Selected List'}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono font-bold bg-emerald-900/60 px-2 py-0.5 rounded tabular-nums">
                              {group.provisionallySelected.length} Candidate
                              {group.provisionallySelected.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          {group.provisionallySelected.length === 0 ? (
                            <div className="px-4 py-5 text-center text-xs text-emerald-900 bg-emerald-50/70">
                              No provisionally selected candidates in {group.displaySubject}.
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-emerald-100/90 text-emerald-950 font-bold border-b border-emerald-300">
                                  <tr>
                                    <th className="py-2.5 px-3 font-mono w-16">Sl.</th>
                                    <th className="py-2.5 px-3 font-mono">Barcode No.</th>
                                    <th className="py-2.5 px-3">Candidate Name</th>
                                    <th className="py-2.5 px-3">Mobile</th>
                                    <th className="py-2.5 px-3 font-mono">Max Mark</th>
                                    <th className="py-2.5 px-3 font-mono">Secure Mark</th>
                                    <th className="py-2.5 px-3 font-mono">Mark (%)</th>
                                    <th className="py-2.5 px-3 min-w-[300px]">
                                      Admission Status
                                    </th>
                                    {isAdmin && (
                                      <th className="py-2.5 px-3 text-right">Action</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-emerald-200">
                                  {group.provisionallySelected.map((student, idx) => {
                                    const currentStatus: SpotAdmissionStatus =
                                      student.spotAdmissionStatus || 'Selected';
                                    const isAdmitted = currentStatus === 'Admitted';
                                    const isDenied = currentStatus === 'Denied to Take Admission';
                                    const isUnreachable = currentStatus === 'Unreachable';
                                    const isVacated = isDenied || isUnreachable;
                                    const isBusy = busyStudentId === student.id;

                                    const rowColorClass = isDenied
                                      ? 'bg-rose-100/90 hover:bg-rose-200/75 border-l-4 border-l-rose-600'
                                      : isUnreachable
                                      ? 'bg-violet-100/90 hover:bg-violet-200/75 border-l-4 border-l-violet-600'
                                      : isAdmitted
                                      ? 'bg-sky-50/90 hover:bg-sky-100/80'
                                      : 'bg-emerald-50/80 hover:bg-emerald-100/70';

                                    const textToneClass = isDenied
                                      ? 'text-rose-950'
                                      : isUnreachable
                                      ? 'text-violet-950'
                                      : 'text-emerald-950';

                                    const slBadgeClass = isDenied
                                      ? 'bg-rose-200 text-rose-950'
                                      : isUnreachable
                                      ? 'bg-violet-200 text-violet-950'
                                      : isAdmitted
                                      ? 'bg-sky-200/80 text-sky-950'
                                      : 'bg-emerald-200/80 text-emerald-950';

                                    const barcodeBoxClass = isDenied
                                      ? 'text-rose-950 border-rose-300'
                                      : isUnreachable
                                      ? 'text-violet-950 border-violet-300'
                                      : 'text-emerald-950 border-emerald-300';

                                    return (
                                      <tr
                                        key={student.id}
                                        className={`transition-colors ${rowColorClass}`}
                                      >
                                        <td className={`py-3 px-3 font-mono font-bold tabular-nums ${textToneClass}`}>
                                          <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded ${slBadgeClass}`}>
                                            #{idx + 1}
                                          </span>
                                        </td>

                                        <td className="py-3 px-3 font-mono whitespace-nowrap">
                                          <div className="flex items-center gap-1.5">
                                            <span className={`font-bold bg-white px-2 py-0.5 rounded border ${barcodeBoxClass}`}>
                                              {student.barcodeNumber}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => copyToClipboard(student.barcodeNumber)}
                                              title="Copy Barcode"
                                              className="text-emerald-700 hover:text-emerald-950 p-1 rounded cursor-pointer"
                                            >
                                              {copiedBarcode === student.barcodeNumber ? (
                                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                              ) : (
                                                <Copy className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                          </div>
                                        </td>

                                        <td className="py-3 px-3">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className={`font-bold ${textToneClass}`}>
                                              {student.applicantName || student.name}
                                            </span>
                                            <span
                                              className={`text-[10px] px-1.5 py-0.5 rounded bg-white border font-mono font-bold ${
                                                isDenied
                                                  ? 'border-rose-300 text-rose-900'
                                                  : isUnreachable
                                                  ? 'border-violet-300 text-violet-900'
                                                  : 'border-emerald-300 text-emerald-900'
                                              }`}
                                            >
                                              {formatPhaseLabel(getRecordPhase(student))}
                                            </span>
                                            {student.spotPromotedFromWaitlist && !isVacated && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-600 text-white font-bold inline-flex items-center gap-1">
                                                <ArrowRightLeft className="w-2.5 h-2.5" />
                                                <span>Promoted from Waitlist</span>
                                              </span>
                                            )}
                                            {student.status === 'Reported & Verified' &&
                                              !isAdmitted &&
                                              !isVacated && (
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cobalt-700 text-snow-50 font-bold inline-flex items-center gap-1">
                                                  <CheckCircle2 className="w-2.5 h-2.5 text-acid-300" />
                                                  <span>Verified · Sent to Roll No</span>
                                                </span>
                                              )}
                                            {student.rollNumber && !isVacated && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-700 text-white font-mono font-bold">
                                                Roll No: {student.rollNumber}
                                              </span>
                                            )}
                                          </div>
                                          {student.spotPromotedFromWaitlist &&
                                            student.spotSeatTransferredFrom &&
                                            !isVacated && (
                                              <div className="text-[10px] text-teal-800 mt-0.5 font-medium">
                                                Seat transferred from {student.spotSeatTransferredFrom}
                                              </div>
                                            )}
                                          {isVacated && student.spotSeatTransferredTo && (
                                            <div
                                              className={`text-[10px] mt-0.5 font-semibold inline-flex items-center gap-1 ${
                                                isUnreachable ? 'text-violet-900' : 'text-rose-900'
                                              }`}
                                            >
                                              <ArrowRightLeft className="w-2.5 h-2.5 shrink-0" />
                                              <span>Seat transferred to: {student.spotSeatTransferredTo}</span>
                                            </div>
                                          )}
                                        </td>

                                        <td
                                          className={`py-3 px-3 font-mono text-[11px] whitespace-nowrap ${
                                            isDenied
                                              ? 'text-rose-900'
                                              : isUnreachable
                                              ? 'text-violet-900'
                                              : 'text-emerald-900'
                                          }`}
                                        >
                                          <span className="inline-flex items-center gap-1">
                                            <Phone
                                              className={`w-3 h-3 ${
                                                isDenied
                                                  ? 'text-rose-700'
                                                  : isUnreachable
                                                  ? 'text-violet-700'
                                                  : 'text-emerald-700'
                                              }`}
                                            />
                                            {student.mobileNumber || student.mobile || '-'}
                                          </span>
                                        </td>

                                        <td className={`py-3 px-3 font-mono font-bold tabular-nums whitespace-nowrap ${textToneClass}`}>
                                          {typeof student.maxMarks === 'number' && student.maxMarks > 0
                                            ? student.maxMarks
                                            : '-'}
                                        </td>

                                        <td className={`py-3 px-3 font-mono font-bold tabular-nums whitespace-nowrap ${textToneClass}`}>
                                          {typeof student.marksSecured === 'number' &&
                                          student.marksSecured >= 0
                                            ? student.marksSecured
                                            : '-'}
                                        </td>

                                        <td className={`py-3 px-3 font-mono font-extrabold tabular-nums whitespace-nowrap ${textToneClass}`}>
                                          {student.percentage.toFixed(2)}%
                                        </td>

                                        <td className="py-3 px-3">
                                          {isVacated ? (
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-white text-[11px] font-bold shadow-xs ${
                                                  isUnreachable ? 'bg-violet-600' : 'bg-rose-600'
                                                }`}
                                              >
                                                <XCircle className="w-3.5 h-3.5" />
                                                <span>
                                                  {isUnreachable
                                                    ? 'Unreachable'
                                                    : 'Denied to Take Admission'}
                                                </span>
                                              </span>
                                              {isAdmin ? (
                                                <button
                                                  type="button"
                                                  disabled={isBusy}
                                                  onClick={() => setUndoTarget(student)}
                                                  className={`px-2.5 py-1 rounded-lg bg-white border text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer shadow-xs disabled:opacity-50 ${
                                                    isUnreachable
                                                      ? 'text-violet-800 border-violet-400 hover:bg-violet-600 hover:text-white hover:border-violet-700'
                                                      : 'text-rose-800 border-rose-400 hover:bg-rose-600 hover:text-white hover:border-rose-700'
                                                  }`}
                                                  title={`Undo ${
                                                    isUnreachable
                                                      ? 'Unreachable'
                                                      : 'Denied to Take Admission'
                                                  } (Admin confirmation required)`}
                                                >
                                                  <Undo2 className="w-3 h-3" />
                                                  <span>Undo</span>
                                                </button>
                                              ) : canManage ? (
                                                <span
                                                  className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                                                    isUnreachable ? 'text-violet-800' : 'text-rose-800'
                                                  }`}
                                                  title="Only Admin can undo Denied to Take Admission or Unreachable"
                                                >
                                                  <Lock className="w-3 h-3" />
                                                  <span>Admin required to undo</span>
                                                </span>
                                              ) : null}
                                            </div>
                                          ) : isAdmitted && !isAdmin ? (
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-sky-600 text-white border-sky-700">
                                                Admitted
                                              </span>
                                              {canManage && (
                                                <span
                                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-900"
                                                  title="Admin confirmation is required to undo admission or mark an admitted student Denied/Unreachable"
                                                >
                                                  <Lock className="w-3 h-3" />
                                                  <span>Admin required to modify</span>
                                                </span>
                                              )}
                                            </div>
                                          ) : canManage ? (
                                            <div
                                              className="flex flex-wrap items-center gap-1.5"
                                              role="group"
                                              aria-label={`Admission status options for ${
                                                student.applicantName || student.name
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  handleStatusDecision(student, 'Selected')
                                                }
                                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border disabled:opacity-50 ${
                                                  currentStatus === 'Selected'
                                                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                                                    : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                                                }`}
                                                title={
                                                  isAdmitted
                                                    ? 'Undo admission and restore to Selected (Admin confirmation required)'
                                                    : 'Mark as Selected'
                                                }
                                              >
                                                Selected
                                              </button>

                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  handleStatusDecision(student, 'Admitted')
                                                }
                                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border disabled:opacity-50 ${
                                                  currentStatus === 'Admitted'
                                                    ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                                                    : 'bg-white text-sky-900 border-sky-300 hover:bg-sky-100'
                                                }`}
                                                title="Confirm admission and decrease vacancy by 1 in this subject"
                                              >
                                                Admitted
                                              </button>

                                              {isAdmitted && isAdmin && (
                                                <button
                                                  type="button"
                                                  disabled={isBusy}
                                                  onClick={() =>
                                                    handleStatusDecision(student, 'Selected')
                                                  }
                                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border bg-amber-50 text-amber-900 border-amber-400 hover:bg-amber-600 hover:text-white hover:border-amber-700 inline-flex items-center gap-1 disabled:opacity-50"
                                                  title="Undo admission and restore 1 vacancy in this subject (Admin confirmation required)"
                                                >
                                                  <Undo2 className="w-3 h-3" />
                                                  <span>Undo Admission</span>
                                                </button>
                                              )}

                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  handleStatusDecision(
                                                    student,
                                                    'Denied to Take Admission'
                                                  )
                                                }
                                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border bg-white text-rose-800 border-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-700 disabled:opacity-50"
                                                title={
                                                  isAdmitted
                                                    ? 'Mark admitted student Denied to Take Admission (Admin confirmation required)'
                                                    : 'Marks student Denied to Take Admission and transfers the seat to the next eligible Waiting List candidate in this Honours'
                                                }
                                              >
                                                Denied to Take Admission
                                              </button>

                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  handleStatusDecision(student, 'Unreachable')
                                                }
                                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border bg-white text-violet-800 border-violet-300 hover:bg-violet-600 hover:text-white hover:border-violet-700 disabled:opacity-50"
                                                title={
                                                  isAdmitted
                                                    ? 'Mark admitted student Unreachable (Admin confirmation required)'
                                                    : 'Marks student Unreachable and transfers the seat to the next eligible Waiting List candidate in this Honours'
                                                }
                                              >
                                                Unreachable
                                              </button>
                                            </div>
                                          ) : (
                                            <span
                                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                                currentStatus === 'Admitted'
                                                  ? 'bg-sky-600 text-white border-sky-700'
                                                  : 'bg-emerald-600 text-white border-emerald-700'
                                              }`}
                                            >
                                              {currentStatus}
                                            </span>
                                          )}
                                        </td>

                                        {isAdmin && (
                                          <td className="py-3 px-3 text-right whitespace-nowrap">
                                            <button
                                              type="button"
                                              onClick={() => openEditModal(student)}
                                              className="px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-acid-400 hover:to-acid-500 hover:text-cobalt-950 text-snow-50 transition-all inline-flex items-center gap-1.5 ml-auto whitespace-nowrap cursor-pointer shadow-sm"
                                              title="Edit Maximum Mark & Secure Mark (Admin only)"
                                            >
                                              <Pencil className="w-3 h-3" />
                                              <span>Edit</span>
                                            </button>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2. WAITING LIST SECTION (AMBER / ORANGE THEME) */}
                      {(categoryFilter === 'all' || categoryFilter === 'waiting_list') && (
                        <div className="rounded-xl border-2 border-amber-400 overflow-hidden bg-amber-50/40">
                          <div className="bg-amber-600 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-amber-100 shrink-0" />
                              <span className="text-xs font-extrabold uppercase tracking-wider">
                                Waiting List
                              </span>
                            </div>
                            <span className="text-[11px] font-mono font-bold bg-amber-800/60 px-2 py-0.5 rounded tabular-nums">
                              {group.waitingList.length} Candidate
                              {group.waitingList.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          {group.waitingList.length === 0 ? (
                            <div className="px-4 py-5 text-center text-xs text-amber-900 bg-amber-50/70">
                              No waiting-list candidates remaining in {group.displaySubject}.
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-amber-100/90 text-amber-950 font-bold border-b border-amber-300">
                                  <tr>
                                    <th className="py-2.5 px-3 font-mono w-24">WL Rank</th>
                                    <th className="py-2.5 px-3 font-mono">Barcode No.</th>
                                    <th className="py-2.5 px-3">Candidate Name</th>
                                    <th className="py-2.5 px-3">Mobile</th>
                                    <th className="py-2.5 px-3 font-mono">Max Mark</th>
                                    <th className="py-2.5 px-3 font-mono">Secure Mark</th>
                                    <th className="py-2.5 px-3 font-mono">Mark (%)</th>
                                    <th className="py-2.5 px-3">Queue Status</th>
                                    {isAdmin && (
                                      <th className="py-2.5 px-3 text-right">Action</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-amber-200">
                                  {group.waitingList.map((student, idx) => (
                                    <tr
                                      key={student.id}
                                      className="bg-amber-50/85 hover:bg-amber-100/70 transition-colors"
                                    >
                                      <td className="py-3 px-3 font-mono font-bold text-amber-950 tabular-nums whitespace-nowrap">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                                          WL-#{idx + 1}
                                        </span>
                                      </td>

                                      <td className="py-3 px-3 font-mono whitespace-nowrap">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-bold text-amber-950 bg-white px-2 py-0.5 rounded border border-amber-300">
                                            {student.barcodeNumber}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => copyToClipboard(student.barcodeNumber)}
                                            title="Copy Barcode"
                                            className="text-amber-700 hover:text-amber-950 p-1 rounded cursor-pointer"
                                          >
                                            {copiedBarcode === student.barcodeNumber ? (
                                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                                            ) : (
                                              <Copy className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </div>
                                      </td>

                                      <td className="py-3 px-3">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-bold text-amber-950">
                                            {student.applicantName || student.name}
                                          </span>
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-amber-300 text-amber-900 font-mono font-bold">
                                            {formatPhaseLabel(getRecordPhase(student))}
                                          </span>
                                        </div>
                                      </td>

                                      <td className="py-3 px-3 font-mono text-[11px] text-amber-900 whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1">
                                          <Phone className="w-3 h-3 text-amber-700" />
                                          {student.mobileNumber || student.mobile || '-'}
                                        </span>
                                      </td>

                                      <td className="py-3 px-3 font-mono font-bold text-amber-950 tabular-nums whitespace-nowrap">
                                        {typeof student.maxMarks === 'number' && student.maxMarks > 0
                                          ? student.maxMarks
                                          : '-'}
                                      </td>

                                      <td className="py-3 px-3 font-mono font-bold text-amber-950 tabular-nums whitespace-nowrap">
                                        {typeof student.marksSecured === 'number' &&
                                        student.marksSecured >= 0
                                          ? student.marksSecured
                                          : '-'}
                                      </td>

                                      <td className="py-3 px-3 font-mono font-extrabold text-amber-950 tabular-nums whitespace-nowrap">
                                        {student.percentage.toFixed(2)}%
                                      </td>

                                      <td className="py-3 px-3 whitespace-nowrap">
                                        {idx === 0 ? (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold shadow-xs">
                                            Next Eligible for Seat
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-semibold">
                                            Waiting (Position {idx + 1})
                                          </span>
                                        )}
                                      </td>

                                      {isAdmin && (
                                        <td className="py-3 px-3 text-right whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={() => openEditModal(student)}
                                            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-acid-400 hover:to-acid-500 hover:text-cobalt-950 text-snow-50 transition-all inline-flex items-center gap-1.5 ml-auto whitespace-nowrap cursor-pointer shadow-sm"
                                            title="Edit Maximum Mark & Secure Mark (Admin only)"
                                          >
                                            <Pencil className="w-3 h-3" />
                                            <span>Edit</span>
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Admin Confirmation Modal for Modifying an Already-Admitted Student */}
      {isAdmin && admittedActionConfirm && admittedConfirmPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cobalt-950/70 backdrop-blur-xs animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admitted-action-confirm-modal-title"
          onClick={() => {
            if (!busyStudentId) setAdmittedActionConfirm(null);
          }}
        >
          <div
            className="w-full max-w-md bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-5 py-4 flex items-center justify-between gap-3 ${
                admittedActionConfirm.nextStatus === 'Denied to Take Admission'
                  ? 'bg-gradient-to-r from-rose-700 to-rose-600'
                  : admittedActionConfirm.nextStatus === 'Unreachable'
                  ? 'bg-gradient-to-r from-violet-700 to-violet-600'
                  : 'bg-gradient-to-r from-amber-600 to-amber-500'
              }`}
            >
              <div className="flex items-center gap-2.5 text-white">
                <AlertTriangle className="w-5 h-5 text-amber-100 shrink-0" />
                <h3
                  id="admitted-action-confirm-modal-title"
                  className="text-sm font-bold font-outfit"
                >
                  Admin Confirmation Required
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(busyStudentId)}
                onClick={() => setAdmittedActionConfirm(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer disabled:opacity-50"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-cobalt-900">
              <p className="leading-relaxed">
                <span className="font-bold text-cobalt-950">
                  {admittedActionConfirm.student.applicantName ||
                    admittedActionConfirm.student.name}
                </span>{' '}
                (
                <span className="font-mono font-bold">
                  {admittedActionConfirm.student.barcodeNumber}
                </span>
                ) is currently marked{' '}
                <span className="font-bold text-sky-700">Admitted</span> in{' '}
                <span className="font-bold text-cobalt-950">
                  {admittedConfirmPreview.deptDisplay}
                </span>
                . Are you sure you want to{' '}
                {admittedActionConfirm.nextStatus === 'Selected' ? (
                  <span className="font-bold text-amber-800">Undo Admission</span>
                ) : admittedActionConfirm.nextStatus === 'Denied to Take Admission' ? (
                  <>
                    mark this student as{' '}
                    <span className="font-bold text-rose-700">Denied to Take Admission</span>
                  </>
                ) : (
                  <>
                    mark this student as{' '}
                    <span className="font-bold text-violet-700">Unreachable</span>
                  </>
                )}
                ?
              </p>

              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-1.5 text-[11px] text-amber-950">
                <div className="font-bold text-amber-900">What will happen on confirm:</div>
                <ul className="list-disc pl-4 space-y-1">
                  {admittedActionConfirm.nextStatus === 'Selected' ? (
                    <li>
                      Status will revert from <span className="font-bold text-sky-800">Admitted</span>{' '}
                      back to <span className="font-bold text-emerald-800">Selected</span>.
                    </li>
                  ) : (
                    <li>
                      Student will remain listed in Provisionally Selected marked as{' '}
                      <span
                        className={`font-bold ${
                          admittedActionConfirm.nextStatus === 'Unreachable'
                            ? 'text-violet-800'
                            : 'text-rose-800'
                        }`}
                      >
                        {admittedActionConfirm.nextStatus}
                      </span>
                      .
                    </li>
                  )}
                  <li>
                    Remaining vacancy in{' '}
                    <span className="font-bold">{admittedConfirmPreview.deptDisplay}</span> will be
                    restored from{' '}
                    <span className="font-mono font-bold">
                      {admittedConfirmPreview.prevRemainingVacancy}
                    </span>{' '}
                    to{' '}
                    <span className="font-mono font-bold">
                      {admittedConfirmPreview.nextRemainingVacancy}
                    </span>
                    .
                  </li>
                  {admittedActionConfirm.student.rollNumber && (
                    <li>
                      Assigned College Roll No{' '}
                      <span className="font-mono font-bold">
                        {admittedActionConfirm.student.rollNumber}
                      </span>{' '}
                      will be revoked.
                    </li>
                  )}
                  {isSeatVacatedStatus(admittedActionConfirm.nextStatus) &&
                    (admittedConfirmPreview.nextEligibleWaitlist ? (
                      <li>
                        <span className="font-bold">
                          {admittedConfirmPreview.nextEligibleWaitlist.applicantName ||
                            admittedConfirmPreview.nextEligibleWaitlist.name}
                        </span>{' '}
                        (
                        <span className="font-mono">
                          {admittedConfirmPreview.nextEligibleWaitlist.barcodeNumber}
                        </span>
                        , {admittedConfirmPreview.nextEligibleWaitlist.percentage.toFixed(2)}%) from
                        the Waiting List will be automatically promoted to{' '}
                        <span className="font-bold text-emerald-800">Provisionally Selected</span>{' '}
                        and sent to the Verification Console.
                      </li>
                    ) : (
                      <li>
                        No eligible Waiting List candidate remains for{' '}
                        <span className="font-bold">{admittedConfirmPreview.deptDisplay}</span>.
                      </li>
                    ))}
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-cobalt-200">
                <button
                  type="button"
                  disabled={Boolean(busyStudentId)}
                  onClick={() => setAdmittedActionConfirm(null)}
                  className="px-4 py-2 rounded-lg bg-snow-200 hover:bg-cobalt-100 text-cobalt-900 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyStudentId)}
                  onClick={handleConfirmAdmittedAction}
                  className={`px-4 py-2 rounded-lg text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50 ${
                    admittedActionConfirm.nextStatus === 'Denied to Take Admission'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : admittedActionConfirm.nextStatus === 'Unreachable'
                      ? 'bg-violet-600 hover:bg-violet-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {admittedActionConfirm.nextStatus === 'Selected' ? (
                    <Undo2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {busyStudentId
                      ? 'Updating...'
                      : admittedActionConfirm.nextStatus === 'Selected'
                      ? 'Confirm Undo Admission'
                      : admittedActionConfirm.nextStatus === 'Denied to Take Admission'
                      ? 'Confirm Denied'
                      : 'Confirm Unreachable'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Confirmation Modal for Undo Denied / Unreachable */}
      {isAdmin && undoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cobalt-950/70 backdrop-blur-xs animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="undo-denied-modal-title"
          onClick={() => {
            if (!busyStudentId) setUndoTarget(null);
          }}
        >
          <div
            className="w-full max-w-md bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-5 py-4 flex items-center justify-between gap-3 ${
                undoTarget.spotAdmissionStatus === 'Unreachable'
                  ? 'bg-gradient-to-r from-violet-700 to-violet-600'
                  : 'bg-gradient-to-r from-rose-700 to-rose-600'
              }`}
            >
              <div className="flex items-center gap-2.5 text-white">
                <AlertTriangle className="w-5 h-5 text-amber-200 shrink-0" />
                <h3 id="undo-denied-modal-title" className="text-sm font-bold font-outfit">
                  Admin Confirmation Required
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(busyStudentId)}
                onClick={() => setUndoTarget(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer disabled:opacity-50"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-cobalt-900">
              <p className="leading-relaxed">
                Are you sure you want to undo{' '}
                <span
                  className={`font-bold ${
                    undoTarget.spotAdmissionStatus === 'Unreachable'
                      ? 'text-violet-700'
                      : 'text-rose-700'
                  }`}
                >
                  {undoTarget.spotAdmissionStatus === 'Unreachable'
                    ? 'Unreachable'
                    : 'Denied to Take Admission'}
                </span>{' '}
                for{' '}
                <span className="font-bold text-cobalt-950">
                  {undoTarget.applicantName || undoTarget.name}
                </span>{' '}
                (<span className="font-mono font-bold">{undoTarget.barcodeNumber}</span>) in{' '}
                <span className="font-bold text-cobalt-950">
                  {undoTarget.majorSubject || undoTarget.subject}
                </span>
                ?
              </p>

              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-1.5 text-[11px] text-amber-950">
                <div className="font-bold text-amber-900">What will happen on confirm:</div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <span className="font-bold">
                      {undoTarget.applicantName || undoTarget.name}
                    </span>{' '}
                    will be restored to{' '}
                    <span className="font-bold text-emerald-800">
                      Provisionally Selected (Selected)
                    </span>{' '}
                    and sent back to the Verification Console.
                  </li>
                  {undoPromotedRecipient &&
                  undoPromotedRecipient.spotListCategory === 'provisionally_selected' &&
                  (undoPromotedRecipient.spotAdmissionStatus || 'Selected') === 'Selected' ? (
                    <li>
                      <span className="font-bold">
                        {undoPromotedRecipient.applicantName || undoPromotedRecipient.name}
                      </span>{' '}
                      (<span className="font-mono">{undoPromotedRecipient.barcodeNumber}</span>), who received the transferred seat, will be moved back to the{' '}
                      <span className="font-bold text-amber-900">Waiting List</span>.
                    </li>
                  ) : undoPromotedRecipient &&
                    undoPromotedRecipient.spotAdmissionStatus === 'Admitted' ? (
                    <li>
                      Note:{' '}
                      <span className="font-bold">
                        {undoPromotedRecipient.applicantName || undoPromotedRecipient.name}
                      </span>{' '}
                      is already marked <span className="font-bold text-sky-800">Admitted</span>, so their admission status will remain unchanged.
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-cobalt-200">
                <button
                  type="button"
                  disabled={Boolean(busyStudentId)}
                  onClick={() => setUndoTarget(null)}
                  className="px-4 py-2 rounded-lg bg-snow-200 hover:bg-cobalt-100 text-cobalt-900 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyStudentId)}
                  onClick={handleConfirmUndoDenied}
                  className={`px-4 py-2 rounded-lg text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50 ${
                    undoTarget.spotAdmissionStatus === 'Unreachable'
                      ? 'bg-violet-600 hover:bg-violet-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{busyStudentId ? 'Restoring...' : 'Confirm Undo'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Spot Admission Vacancy Editor Modal (Applies to Spot Admission Only) */}
      {isAdmin && isVacancyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cobalt-950/75 backdrop-blur-xs animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spot-admission-vacancy-modal-title"
          onClick={closeVacancyModal}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-cobalt-900 via-cobalt-800 to-cobalt-700 px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 text-snow-50 min-w-0">
                <Building2 className="w-5 h-5 text-acid-400 shrink-0" />
                <div className="min-w-0">
                  <h3
                    id="spot-admission-vacancy-modal-title"
                    className="text-sm font-bold font-outfit truncate"
                  >
                    Edit Spot Admission Vacancies
                  </h3>
                  <p className="text-[11px] text-cobalt-200 truncate">
                    Changes apply to Spot Admission only — Spot Reporting &amp; Waiting Lists stays unchanged.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingVacancies}
                onClick={closeVacancyModal}
                className="p-1.5 rounded-lg bg-cobalt-950/50 hover:bg-acid-400 text-snow-50 hover:text-cobalt-950 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                aria-label="Close vacancy editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scope Notice + Filters */}
            <div className="px-5 py-3.5 bg-snow-100 border-b border-cobalt-200 space-y-2.5 shrink-0">
              <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-950 font-medium">
                Updating a vacancy here automatically adjusts Provisionally Selected &amp; Waiting List seats in{' '}
                <span className="font-bold">Spot Admission</span> only (already <span className="font-bold">Admitted</span> students are always preserved).
              </div>

              {vacancyError && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-800">
                  {vacancyError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                  {streamOptions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setVacancyModalStream(s)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        vacancyModalStream === s
                          ? 'bg-acid-400 text-cobalt-950'
                          : 'bg-cobalt-700 text-snow-50 hover:bg-cobalt-800'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-cobalt-600 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={vacancyModalSearch}
                    onChange={(e) => setVacancyModalSearch(e.target.value)}
                    placeholder="Filter Honours subject..."
                    className="w-full bg-white border border-cobalt-200 rounded-lg pl-8 pr-8 py-1.5 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                  />
                  {vacancyModalSearch && (
                    <button
                      type="button"
                      onClick={() => setVacancyModalSearch('')}
                      className="absolute right-2 top-1.5 text-cobalt-500 hover:text-cobalt-900 cursor-pointer"
                      aria-label="Clear subject filter"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Subject List Form */}
            <form onSubmit={handleSaveVacancies} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto divide-y divide-cobalt-100 px-5">
                {filteredVacancyRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-cobalt-700">
                    No Honours subjects match your filter.
                  </div>
                ) : (
                  filteredVacancyRows.map((row) => {
                    const key = row.id || getVacancyDocId(row.subject);
                    const deptKey = getOfficialDepartmentTitle(row.subject);
                    const isCustom = spotAdmissionOverrideByDeptKey.has(deptKey);
                    const admittedInDept = admittedCountByDeptKey.get(deptKey) || 0;
                    const draftValue =
                      vacancyDrafts[key] ?? String(getRemainingVacantSeats(deptKey));

                    return (
                      <div
                        key={key}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-cobalt-950">
                              {row.subject}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cobalt-100 text-cobalt-800 font-semibold">
                              {row.stream}
                            </span>
                            {admittedInDept > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 border border-sky-300 text-sky-900 font-bold">
                                {admittedInDept} Admitted
                              </span>
                            )}
                            {isCustom && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-acid-200 border border-acid-400 text-cobalt-950 font-bold">
                                Spot Admission Only
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStepVacancy(key, -1)}
                            className="w-7 h-7 rounded-lg bg-snow-200 hover:bg-cobalt-200 text-cobalt-950 font-bold text-sm flex items-center justify-center cursor-pointer"
                            aria-label={`Decrease vacancy for ${row.subject}`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={draftValue}
                            onChange={(e) =>
                              setVacancyDrafts((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                            className="w-20 text-center bg-white border border-cobalt-300 rounded-lg py-1 text-xs font-mono font-bold text-cobalt-950 tabular-nums focus:outline-none focus:border-cobalt-600"
                            aria-label={`Spot Admission vacancy for ${row.subject}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleStepVacancy(key, 1)}
                            className="w-7 h-7 rounded-lg bg-snow-200 hover:bg-cobalt-200 text-cobalt-950 font-bold text-sm flex items-center justify-center cursor-pointer"
                            aria-label={`Increase vacancy for ${row.subject}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 bg-snow-100 border-t border-cobalt-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isSavingVacancies}
                  onClick={closeVacancyModal}
                  className="px-4 py-2 rounded-lg bg-snow-200 hover:bg-cobalt-100 text-cobalt-900 font-bold text-xs cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingVacancies}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition-all disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingVacancies ? 'Saving...' : 'Save Spot Admission Vacancies'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin-Only Edit Maximum Mark & Secure Mark Modal (Matches Spot Reporting & Waiting Lists) */}
      {isAdmin && editingCandidate && (
        <div
          className="fixed inset-0 z-50 bg-cobalt-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-spot-admission-candidate-title"
          onClick={closeEditModal}
        >
          <div
            className="bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-acid-300">
                  Admin Spot Admission Editor
                </div>
                <h3
                  id="edit-spot-admission-candidate-title"
                  className="text-lg font-bold text-snow-50 font-outfit"
                >
                  Edit Maximum Mark &amp; Secure Mark
                </h3>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isSavingEdit}
                className="p-1.5 rounded-lg bg-cobalt-900/50 hover:bg-cobalt-900 text-snow-50 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close edit dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-lg px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Read-only Candidate Details */}
              <div className="bg-snow-200/80 border border-cobalt-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cobalt-700 font-semibold">Applicant Name</span>
                  <span className="font-bold text-cobalt-950 text-right">
                    {editingCandidate.applicantName || editingCandidate.name}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cobalt-700 font-semibold">Barcode Number</span>
                  <span className="font-mono font-bold text-cobalt-950">
                    {editingCandidate.barcodeNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cobalt-700 font-semibold">Stream &amp; Honours</span>
                  <span className="font-semibold text-cobalt-950 text-right">
                    {editingCandidate.stream} · {editingCandidate.majorSubject || editingCandidate.subject}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cobalt-700 font-semibold">Category / Quota</span>
                  <span className="font-mono font-semibold text-cobalt-950">
                    {editingCandidate.socialCategory || editingCandidate.category}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cobalt-700 font-semibold">Current Mark (%)</span>
                  <span className="font-mono font-semibold text-cobalt-950 tabular-nums">
                    {editingCandidate.percentage.toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* Editable Maximum Mark & Secure Mark Inputs Only */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label
                    htmlFor="spot-admission-edit-max-marks-input"
                    className="block font-bold text-cobalt-900 mb-1.5"
                  >
                    Maximum Mark <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="spot-admission-edit-max-marks-input"
                    type="number"
                    required
                    autoFocus
                    min={1}
                    step="0.01"
                    placeholder="e.g. 600"
                    value={editMaxMarks}
                    onChange={(e) => setEditMaxMarks(e.target.value)}
                    className="w-full bg-snow-200 border-2 border-cobalt-400 focus:border-cobalt-700 rounded-lg px-3.5 py-2.5 text-sm text-cobalt-950 font-mono font-bold focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="spot-admission-edit-secure-marks-input"
                    className="block font-bold text-cobalt-900 mb-1.5"
                  >
                    Secure Mark <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="spot-admission-edit-secure-marks-input"
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    placeholder="e.g. 480"
                    value={editMarksSecured}
                    onChange={(e) => setEditMarksSecured(e.target.value)}
                    className="w-full bg-snow-200 border-2 border-cobalt-400 focus:border-cobalt-700 rounded-lg px-3.5 py-2.5 text-sm text-cobalt-950 font-mono font-bold focus:outline-none"
                  />
                </div>
              </div>

              {/* Auto-Calculated Percentage Read-Only Preview */}
              <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-emerald-950">Adjusted Percentage (%)</div>
                  <div className="text-[11px] text-emerald-800">
                    Automatically calculated from Maximum Mark &amp; Secure Mark
                  </div>
                </div>
                <span className="text-base font-extrabold font-mono text-emerald-900 tabular-nums">
                  {computedEditPercentage !== null
                    ? `${computedEditPercentage.toFixed(2)}%`
                    : '--'}
                </span>
              </div>

              <p className="text-[11px] text-cobalt-700 leading-relaxed">
                Only Maximum Mark and Secure Mark can be edited. Percentage updates automatically
                {editingCandidateSubjects.length > 1
                  ? ` across all ${editingCandidateSubjects.length} subjects (${editingCandidateSubjects.join(', ')}) for this student, and students in each subject are re-sorted by the new Mark (%).`
                  : ', and students in this subject are automatically re-sorted by the new Mark (%).'}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-cobalt-200">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-lg border border-cobalt-300 bg-snow-100 hover:bg-snow-200 text-xs font-bold text-cobalt-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit || computedEditPercentage === null}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingEdit ? 'Saving...' : 'Save Marks'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
