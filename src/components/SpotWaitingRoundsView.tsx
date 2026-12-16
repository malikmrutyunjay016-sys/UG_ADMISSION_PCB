import React, { useState, useMemo } from 'react';
import { MeritRecord, StreamType, VacancySeat } from '../types/admission';
import { getVacancyDocId } from '../data/seedData';
import {
  formatPhaseLabel,
  formatRoundLabel,
  getRecordPhase,
  isSpotRoundType,
} from '../utils/phaseRoundUtils';
import {
  buildSpotDepartmentPages,
  exportSpotListToDocx,
  exportSpotListToPdf,
  formatDefaultNoticeDate,
  getOfficialDepartmentTitle,
} from '../utils/spotDocumentExporter';
import { exportCandidatesToExcel } from '../utils/excelParser';
import {
  Search,
  Filter,
  GraduationCap,
  Clock,
  Calendar,
  Copy,
  Check,
  Pencil,
  Phone,
  Mail,
  AlertCircle,
  RotateCcw,
  X,
  Save,
  CheckCircle2,
  Plus,
  Building2,
  FileText,
  FileDown,
  ListChecks,
  ChevronLeft,
  ChevronRight,
  Send,
  ArrowUpRight,
} from 'lucide-react';

interface SpotWaitingRoundsViewProps {
  records: MeritRecord[];
  vacancies?: VacancySeat[];
  isAdmin?: boolean;
  canEdit?: boolean;
  onUpdateRecord?: (updated: MeritRecord) => Promise<void> | void;
  onBatchUpdateRecords?: (updatedList: MeritRecord[]) => Promise<void> | void;
  onSaveVacancies?: (changedVacancies: VacancySeat[]) => Promise<void> | void;
  onResetSpotAdmissionVacancies?: () => Promise<void> | void;
  onSelectCandidate?: (candidate: MeritRecord) => void;
  onOpenAdmin: () => void;
  onOpenSpotAdmission?: () => void;
}

type SortOption = 'rank' | 'percentage_desc' | 'name_asc' | 'honours_asc';
type ActiveViewTab = 'list' | 'export_docs' | 'export_pdf';

export const SpotWaitingRoundsView: React.FC<SpotWaitingRoundsViewProps> = ({
  records,
  vacancies = [],
  isAdmin = false,
  canEdit = false,
  onUpdateRecord,
  onBatchUpdateRecords,
  onSaveVacancies,
  onResetSpotAdmissionVacancies,
  onOpenSpotAdmission,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveViewTab>('list');
  const [selectedStream, setSelectedStream] = useState<string>('All');
  const [selectedHonours, setSelectedHonours] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('rank');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const [editingCandidate, setEditingCandidate] = useState<MeritRecord | null>(null);
  const [editMaxMarks, setEditMaxMarks] = useState<string>('');
  const [editMarksSecured, setEditMarksSecured] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Official Notice Export Docs / Export PDF state
  const [exportNoticeNo, setExportNoticeNo] = useState<string>('2574');
  const [exportNoticeDate, setExportNoticeDate] = useState<string>(() => formatDefaultNoticeDate());
  const [exportPhaseLabel, setExportPhaseLabel] = useState<string>('Phase-II');
  const [exportSessionLabel, setExportSessionLabel] = useState<string>('2026-27');
  const [exportStreamScope, setExportStreamScope] = useState<string>('All');
  const [exportHonoursScope, setExportHonoursScope] = useState<string>('All');
  const [includeEmptyDepartments, setIncludeEmptyDepartments] = useState<boolean>(true);
  const [previewPageIndex, setPreviewPageIndex] = useState<number>(0);
  const [isExportingDoc, setIsExportingDoc] = useState<boolean>(false);
  const [isPublishingSpot, setIsPublishingSpot] = useState<boolean>(false);
  const [publishBannerMessage, setPublishBannerMessage] = useState<string | null>(null);

  // Subject-wise Vacancy Manager Modal state
  const [isVacancyModalOpen, setIsVacancyModalOpen] = useState(false);
  const [vacancyModalStream, setVacancyModalStream] = useState<string>('All');
  const [vacancyModalSearch, setVacancyModalSearch] = useState('');
  const [vacancyDrafts, setVacancyDrafts] = useState<Record<string, string>>({});
  const [isSavingVacancies, setIsSavingVacancies] = useState(false);
  const [vacancyError, setVacancyError] = useState<string | null>(null);
  const [showAddCustomSubject, setShowAddCustomSubject] = useState(false);
  const [newSubjectStream, setNewSubjectStream] = useState<StreamType>('Arts');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectVacantSeats, setNewSubjectVacantSeats] = useState('0');

  // All Spot Reporting & Waiting List records published for public Spot & Waiting List view
  const spotBaseRecords = useMemo(() => {
    return records.filter(
      (r) => isSpotRoundType(r.roundType) && r.spotDestination !== 'oic_spot_console'
    );
  }, [records]);

  // Available stream options
  const streamOptions = useMemo(() => {
    const base = ['All', 'Science', 'Arts', 'Commerce'];
    const hasSelfFinancing = spotBaseRecords.some((r) => r.stream === 'Self-Financing');
    return hasSelfFinancing ? [...base, 'Self-Financing'] : base;
  }, [spotBaseRecords]);

  // Lookup map of subject (lowercased) -> VacancySeat
  const vacancyBySubjectMap = useMemo(() => {
    const map = new Map<string, VacancySeat>();
    vacancies.forEach((v) => {
      if (v.subject) {
        map.set(v.subject.trim().toLowerCase(), v);
      }
    });
    return map;
  }, [vacancies]);

  // Available Honours subjects filtered by selected stream:
  // Preserves canonical catalog order from vacancies, then appends any additional subjects found in spot records
  const honoursOptions = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();

    vacancies.forEach((v) => {
      if (selectedStream !== 'All' && v.stream !== selectedStream) return;
      const subj = (v.subject || '').trim();
      const key = subj.toLowerCase();
      if (subj && !seen.has(key)) {
        seen.add(key);
        ordered.push(subj);
      }
    });

    const extraSubjects: string[] = [];
    spotBaseRecords.forEach((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return;
      const subj = (r.majorSubject || r.subject || '').trim();
      const key = subj.toLowerCase();
      if (subj && !seen.has(key)) {
        seen.add(key);
        extraSubjects.push(subj);
      }
    });

    extraSubjects.sort((a, b) => a.localeCompare(b));
    return [...ordered, ...extraSubjects];
  }, [spotBaseRecords, vacancies, selectedStream]);

  const selectedSubjectVacancy = useMemo(() => {
    if (selectedHonours === 'All') return null;
    return vacancyBySubjectMap.get(selectedHonours.trim().toLowerCase()) || null;
  }, [selectedHonours, vacancyBySubjectMap]);

  const totalVacantSeatsInStream = useMemo(() => {
    return vacancies
      .filter((v) => selectedStream === 'All' || v.stream === selectedStream)
      .reduce((sum, v) => sum + (Number(v.vacantSeats) || 0), 0);
  }, [vacancies, selectedStream]);

  // Combined list of all subjects for the Vacancy Manager Modal (all catalog subjects + any record subjects)
  const allVacancyRows = useMemo(() => {
    const rows: VacancySeat[] = [...vacancies];
    const seen = new Set(vacancies.map((v) => v.subject.trim().toLowerCase()));
    spotBaseRecords.forEach((r) => {
      const subj = (r.majorSubject || r.subject || '').trim();
      const key = subj.toLowerCase();
      if (subj && !seen.has(key)) {
        seen.add(key);
        rows.push({
          id: getVacancyDocId(subj),
          stream: r.stream || 'Science',
          subject: subj,
          totalSeats: 0,
          admittedSeats: 0,
          vacantSeats: 0,
          cutoffPercentage: 0,
        });
      }
    });
    return rows;
  }, [vacancies, spotBaseRecords]);

  const filteredVacancyRows = useMemo(() => {
    const q = vacancyModalSearch.trim().toLowerCase();
    return allVacancyRows.filter((v) => {
      if (vacancyModalStream !== 'All' && v.stream !== vacancyModalStream) return false;
      if (q && !v.subject.toLowerCase().includes(q) && !v.stream.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allVacancyRows, vacancyModalStream, vacancyModalSearch]);

  // Honours options scoped for the Export Docs / Export PDF tabs
  const exportHonoursOptions = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    allVacancyRows.forEach((v) => {
      if (exportStreamScope !== 'All' && v.stream !== exportStreamScope) return;
      const subj = (v.subject || '').trim();
      const key = subj.toLowerCase();
      if (subj && !seen.has(key)) {
        seen.add(key);
        ordered.push(subj);
      }
    });
    return ordered;
  }, [allVacancyRows, exportStreamScope]);

  // Official department pages ready for preview, Word (.docx) export, and PDF (.pdf) export
  const exportDepartmentPages = useMemo(() => {
    return buildSpotDepartmentPages(spotBaseRecords, allVacancyRows, {
      selectedStream: exportStreamScope,
      selectedHonours: exportHonoursScope,
      includeEmptyDepartments,
    });
  }, [
    spotBaseRecords,
    allVacancyRows,
    exportStreamScope,
    exportHonoursScope,
    includeEmptyDepartments,
  ]);

  const safePreviewIndex = Math.min(
    previewPageIndex,
    Math.max(0, exportDepartmentPages.length - 1)
  );
  const currentPreviewPage = exportDepartmentPages[safePreviewIndex] || null;

  const getExportScopeLabel = () => {
    if (exportHonoursScope !== 'All') return exportHonoursScope;
    if (exportStreamScope !== 'All') return exportStreamScope;
    return 'ALL_DEPARTMENTS';
  };

  const handleDownloadDocs = async () => {
    if (exportDepartmentPages.length === 0 || isExportingDoc) return;
    setIsExportingDoc(true);
    try {
      await exportSpotListToDocx(
        exportDepartmentPages,
        {
          noticeNo: exportNoticeNo,
          noticeDate: exportNoticeDate,
          phaseLabel: exportPhaseLabel,
          sessionLabel: exportSessionLabel,
          includeEmptyDepartments,
        },
        getExportScopeLabel()
      );
      setSaveSuccessMessage(
        `Downloaded Word document (.docx) with ${exportDepartmentPages.length} department page${exportDepartmentPages.length === 1 ? '' : 's'}.`
      );
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export Spot List DOCX:', err);
    } finally {
      setIsExportingDoc(false);
    }
  };

  const handleDownloadPdf = () => {
    if (exportDepartmentPages.length === 0 || isExportingDoc) return;
    setIsExportingDoc(true);
    try {
      exportSpotListToPdf(
        exportDepartmentPages,
        {
          noticeNo: exportNoticeNo,
          noticeDate: exportNoticeDate,
          phaseLabel: exportPhaseLabel,
          sessionLabel: exportSessionLabel,
          includeEmptyDepartments,
        },
        getExportScopeLabel()
      );
      setSaveSuccessMessage(
        `Downloaded PDF document (.pdf) with ${exportDepartmentPages.length} department page${exportDepartmentPages.length === 1 ? '' : 's'}.`
      );
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export Spot List PDF:', err);
    } finally {
      setIsExportingDoc(false);
    }
  };

  // Publish Spot Reporting & Waiting Lists candidates into the Spot Admission section,
  // splitting each Honours subject by its vacant seats into Provisionally Selected & Waiting List.
  const handlePublishToSpotAdmission = async () => {
    if (!isAdmin || !onBatchUpdateRecords || isPublishingSpot) return;

    if (spotBaseRecords.length === 0) {
      setPublishBannerMessage('No candidates available in Spot Reporting & Waiting Lists to publish.');
      return;
    }

    setIsPublishingSpot(true);
    try {
      const nowIso = new Date().toISOString();

      // Build normalized Honours -> vacantSeats lookup
      const vacancyByDept = new Map<string, number>();
      allVacancyRows.forEach((v) => {
        if (v.subject) {
          vacancyByDept.set(
            getOfficialDepartmentTitle(v.subject),
            Math.max(0, Number(v.vacantSeats) || 0)
          );
        }
      });

      // Group Spot Reporting & Waiting List records by normalized Honours department
      const deptGroups = new Map<string, MeritRecord[]>();
      spotBaseRecords.forEach((rec) => {
        const deptKey = getOfficialDepartmentTitle(rec.majorSubject || rec.subject || '');
        if (!deptGroups.has(deptKey)) {
          deptGroups.set(deptKey, []);
        }
        deptGroups.get(deptKey)!.push(rec);
      });

      const updatedRecords: MeritRecord[] = [];
      let totalSelected = 0;
      let totalWaiting = 0;

      deptGroups.forEach((candidates, deptKey) => {
        const vacantSeats = vacancyByDept.get(deptKey) ?? 0;

        // Sort strictly by merit: Mark (%) descending, then rank ascending, then name
        const sorted = [...candidates].sort((a, b) => {
          const pctA = typeof a.percentage === 'number' ? a.percentage : 0;
          const pctB = typeof b.percentage === 'number' ? b.percentage : 0;
          if (pctB !== pctA) return pctB - pctA;
          const rankA = a.rank || 999999;
          const rankB = b.rank || 999999;
          if (rankA !== rankB) return rankA - rankB;
          return (a.applicantName || a.name || '').localeCompare(b.applicantName || b.name || '');
        });

        // Separate already-denied / unreachable candidates so re-publishing never re-selects them
        const vacatedIds = new Set(
          sorted
            .filter(
              (c) =>
                c.spotAdmissionStatus === 'Denied to Take Admission' ||
                c.spotAdmissionStatus === 'Unreachable'
            )
            .map((c) => c.id)
        );
        const admittedIds = new Set(
          sorted
            .filter((c) => !vacatedIds.has(c.id) && c.spotAdmissionStatus === 'Admitted')
            .map((c) => c.id)
        );

        // Assign active provisional slots: keep already-Admitted first, then fill up to vacantSeats in merit order
        const selectedIds = new Set<string>(admittedIds);
        for (const candidate of sorted) {
          if (selectedIds.size >= vacantSeats) break;
          if (vacatedIds.has(candidate.id) || selectedIds.has(candidate.id)) continue;
          selectedIds.add(candidate.id);
        }

        sorted.forEach((candidate, idx) => {
          const meritRank = idx + 1;

          if (vacatedIds.has(candidate.id)) {
            updatedRecords.push({
              ...candidate,
              spotPublished: true,
              spotPublishedAt: candidate.spotPublishedAt || nowIso,
              spotMeritRank: meritRank,
              spotAdmissionStatus: candidate.spotAdmissionStatus,
              updatedAt: nowIso,
            });
            return;
          }

          if (selectedIds.has(candidate.id)) {
            totalSelected += 1;
            const keepAdmitted = admittedIds.has(candidate.id);
            const keepVerified = !keepAdmitted && candidate.status === 'Reported & Verified';
            updatedRecords.push({
              ...candidate,
              spotPublished: true,
              spotPublishedAt: nowIso,
              spotListCategory: 'provisionally_selected',
              spotAdmissionStatus: keepAdmitted ? 'Admitted' : 'Selected',
              spotMeritRank: meritRank,
              reportingDate: candidate.reportingDate || nowIso.split('T')[0],
              status: keepAdmitted
                ? 'Admission Confirmed'
                : keepVerified
                ? 'Reported & Verified'
                : 'Spot Eligible',
              updatedAt: nowIso,
            });
          } else {
            totalWaiting += 1;
            const { spotAdmissionStatus: _prevStatus, ...restCandidate } = candidate;
            void _prevStatus;
            updatedRecords.push({
              ...restCandidate,
              spotPublished: true,
              spotPublishedAt: nowIso,
              spotListCategory: 'waiting_list',
              spotMeritRank: meritRank,
              spotPromotedFromWaitlist: false,
              spotSeatTransferredFrom: '',
              spotSeatTransferredTo: '',
              spotSeatTransferredToId: '',
              status: 'Waiting',
              updatedAt: nowIso,
            });
          }
        });
      });

      // Sync Spot Admission vacancies to match Spot Reporting & Waiting Lists (clears prior Spot Admission overrides)
      if (onResetSpotAdmissionVacancies) {
        await onResetSpotAdmissionVacancies();
      }
      await onBatchUpdateRecords(updatedRecords);
      setPublishBannerMessage(
        `Published ${updatedRecords.length} students and updated vacancies across ${deptGroups.size} Honours in Spot Admission (${totalSelected} Provisionally Selected sent to Verification Console, ${totalWaiting} Waiting List).`
      );
    } catch (err) {
      console.error('Failed to publish Spot Admission list:', err);
      setPublishBannerMessage('Unable to publish Spot Admission data right now. Please try again.');
    } finally {
      setIsPublishingSpot(false);
    }
  };

  const handleStreamChange = (stream: string) => {
    setSelectedStream(stream);
    if (selectedHonours !== 'All') {
      const validInNewStream = spotBaseRecords.some(
        (r) =>
          (stream === 'All' || r.stream === stream) &&
          (r.majorSubject || r.subject || '').trim() === selectedHonours
      ) || vacancies.some(
        (v) =>
          (stream === 'All' || v.stream === stream) &&
          (v.subject || '').trim() === selectedHonours
      );
      if (!validInNewStream) {
        setSelectedHonours('All');
      }
    }
  };

  const hasActiveFilters =
    selectedStream !== 'All' ||
    selectedHonours !== 'All' ||
    sortBy !== 'rank' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setSelectedStream('All');
    setSelectedHonours('All');
    setSortBy('rank');
    setSearchQuery('');
  };

  const filteredRecords = useMemo(() => {
    const filtered = spotBaseRecords.filter((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;

      if (selectedHonours !== 'All') {
        const subj = (r.majorSubject || r.subject || '').trim().toLowerCase();
        if (subj !== selectedHonours.toLowerCase()) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          (r.barcodeNumber || '').toLowerCase().includes(q) ||
          (r.applicantName || r.name || '').toLowerCase().includes(q) ||
          (r.mobileNumber || r.mobile || '').toLowerCase().includes(q) ||
          (r.email || '').toLowerCase().includes(q) ||
          (r.majorSubject || r.subject || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'percentage_desc') {
        if (b.percentage !== a.percentage) return b.percentage - a.percentage;
        return (a.rank || 999999) - (b.rank || 999999);
      }
      if (sortBy === 'name_asc') {
        const nameA = (a.applicantName || a.name || '').toLowerCase();
        const nameB = (b.applicantName || b.name || '').toLowerCase();
        return nameA.localeCompare(nameB);
      }
      if (sortBy === 'honours_asc') {
        const subjA = (a.majorSubject || a.subject || '').trim().toLowerCase();
        const subjB = (b.majorSubject || b.subject || '').trim().toLowerCase();
        const cmp = subjA.localeCompare(subjB);
        if (cmp !== 0) return cmp;
        const rankA = a.rank || 999999;
        const rankB = b.rank || 999999;
        if (rankA !== rankB) return rankA - rankB;
        return b.percentage - a.percentage;
      }
      const rankA = a.rank || 999999;
      const rankB = b.rank || 999999;
      if (rankA !== rankB) return rankA - rankB;
      return b.percentage - a.percentage;
    });
  }, [
    spotBaseRecords,
    selectedStream,
    selectedHonours,
    sortBy,
    searchQuery,
  ]);

  // Group filtered candidates department-wise (Honours-wise), preserving official catalog order
  const departmentGroups = useMemo(() => {
    const vacancyByDept = new Map<string, VacancySeat>();
    const catalogOrder = new Map<string, number>();

    allVacancyRows.forEach((v, idx) => {
      if (!v.subject) return;
      const deptKey = getOfficialDepartmentTitle(v.subject);
      if (!vacancyByDept.has(deptKey)) {
        vacancyByDept.set(deptKey, v);
        catalogOrder.set(deptKey, idx);
      }
    });

    const groupsMap = new Map<
      string,
      {
        deptKey: string;
        displaySubject: string;
        stream: string;
        vacantSeats: number;
        candidates: MeritRecord[];
      }
    >();

    filteredRecords.forEach((rec) => {
      const rawSubject = (rec.majorSubject || rec.subject || 'General').trim();
      const deptKey = getOfficialDepartmentTitle(rawSubject);
      const vacancyInfo = vacancyByDept.get(deptKey);

      if (!groupsMap.has(deptKey)) {
        groupsMap.set(deptKey, {
          deptKey,
          displaySubject: vacancyInfo?.subject || rawSubject,
          stream: vacancyInfo?.stream || rec.stream || 'Arts',
          vacantSeats: Number(vacancyInfo?.vacantSeats) || 0,
          candidates: [],
        });
      }

      groupsMap.get(deptKey)!.candidates.push(rec);
    });

    const groups = Array.from(groupsMap.values());
    groups.sort((a, b) => {
      const orderA = catalogOrder.has(a.deptKey) ? catalogOrder.get(a.deptKey)! : 99999;
      const orderB = catalogOrder.has(b.deptKey) ? catalogOrder.get(b.deptKey)! : 99999;
      if (orderA !== orderB) return orderA - orderB;
      return a.displaySubject.localeCompare(b.displaySubject);
    });

    return groups;
  }, [filteredRecords, allVacancyRows]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 2000);
  };

  const openEditModal = (candidate: MeritRecord) => {
    if (!canEdit && !isAdmin) return;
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

  // All Honours subjects in Spot Reporting & Waiting Lists where the currently edited student appears
  const editingCandidateSubjects = useMemo(() => {
    if (!editingCandidate) return [];
    const targetBarcode = (editingCandidate.barcodeNumber || '').trim().toUpperCase();
    const seen = new Set<string>();
    const subjects: string[] = [];

    spotBaseRecords.forEach((r) => {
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
  }, [editingCandidate, spotBaseRecords]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!canEdit && !isAdmin) || !editingCandidate || (!onBatchUpdateRecords && !onUpdateRecord)) return;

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
        updatedStudentRec.tokenNumber = 0;
        updatedStudentRec.tokenDate = '';
        updatedStudentRec.spotDestination = 'spot_waiting_list';
        affectedDeptKeys.add(getOfficialDepartmentTitle(rec.majorSubject || rec.subject || ''));
      }
      updatedById.set(rec.id, updatedStudentRec);
    });

    // 2. For every affected Honours subject, re-sort all students by Mark (%) descending and assign fresh ranks
    affectedDeptKeys.forEach((deptKey) => {
      const deptCandidates = spotBaseRecords
        .filter(
          (r) => getOfficialDepartmentTitle(r.majorSubject || r.subject || '') === deptKey
        )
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

      deptCandidates.forEach((cand, idx) => {
        const newRank = idx + 1;
        const hadWaitingRank =
          cand.waitingRank !== undefined &&
          cand.waitingRank !== null &&
          String(cand.waitingRank).trim() !== '';
        const newWaitingRank = hadWaitingRank ? String(newRank) : cand.waitingRank;

        const rankChanged =
          cand.rank !== newRank || (hadWaitingRank && String(cand.waitingRank).trim() !== String(newRank));

        if (rankChanged || updatedById.has(cand.id)) {
          updatedById.set(cand.id, {
            ...cand,
            rank: newRank,
            ...(hadWaitingRank ? { waitingRank: newWaitingRank } : {}),
            updatedAt: nowIso,
          });
        }
      });
    });

    const batchToSave = Array.from(updatedById.values());

    setIsSavingEdit(true);
    setEditError(null);
    try {
      if (onBatchUpdateRecords) {
        await onBatchUpdateRecords(batchToSave);
      } else if (onUpdateRecord) {
        for (const item of batchToSave) {
          await onUpdateRecord(item);
        }
      }
      const displayName = editingCandidate.applicantName || editingCandidate.name;
      const subjectCount = Math.max(1, affectedDeptKeys.size);
      setEditingCandidate(null);
      setEditMaxMarks('');
      setEditMarksSecured('');
      setSaveSuccessMessage(
        `Updated Maximum Mark (${roundedMax}), Secure Mark (${roundedSecured}), and Mark (%) to ${adjustedPct.toFixed(2)}% for ${displayName} (${editingCandidate.barcodeNumber}) across ${subjectCount} subject${subjectCount === 1 ? '' : 's'} and re-sorted ranks by Mark (%).`
      );
      setTimeout(() => setSaveSuccessMessage(null), 5000);
    } catch (err) {
      console.error('Failed to update spot record marks:', err);
      setEditError('Unable to save changes right now. Please try again.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openVacancyModal = (focusSubject?: string) => {
    const drafts: Record<string, string> = {};
    allVacancyRows.forEach((v) => {
      const key = v.id || getVacancyDocId(v.subject);
      drafts[key] = String(Number(v.vacantSeats) || 0);
    });
    setVacancyDrafts(drafts);
    setVacancyError(null);
    setShowAddCustomSubject(false);
    setNewSubjectName('');
    setNewSubjectVacantSeats('0');
    setVacancyModalStream(focusSubject ? 'All' : selectedStream);
    setVacancyModalSearch(focusSubject || '');
    setIsVacancyModalOpen(true);
  };

  const closeVacancyModal = () => {
    if (isSavingVacancies) return;
    setIsVacancyModalOpen(false);
    setVacancyError(null);
    setShowAddCustomSubject(false);
  };

  const handleVacancyDraftChange = (key: string, val: string) => {
    setVacancyDrafts((prev) => ({ ...prev, [key]: val }));
  };

  const handleStepVacancy = (key: string, delta: number) => {
    const current = parseInt(vacancyDrafts[key] || '0', 10);
    const next = Math.max(0, Math.min(9999, (Number.isNaN(current) ? 0 : current) + delta));
    setVacancyDrafts((prev) => ({ ...prev, [key]: String(next) }));
  };

  const handleSaveAllVacancies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onSaveVacancies) return;

    const changed: VacancySeat[] = [];
    for (const row of allVacancyRows) {
      const key = row.id || getVacancyDocId(row.subject);
      const rawVal = vacancyDrafts[key];
      if (rawVal === undefined) continue;
      const parsed = parseInt(rawVal, 10);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 9999) {
        setVacancyError(`Vacancy for "${row.subject}" must be a whole number between 0 and 9999.`);
        return;
      }
      if (parsed !== (Number(row.vacantSeats) || 0)) {
        changed.push({
          ...row,
          id: key,
          vacantSeats: parsed,
          totalSeats: Math.max(parsed, Number(row.totalSeats) || 0),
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
      await onSaveVacancies(changed);
      setIsVacancyModalOpen(false);
      setSaveSuccessMessage(
        `Updated spot seat vacancies for ${changed.length} subject${changed.length === 1 ? '' : 's'}.`
      );
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to save spot vacancies:', err);
      setVacancyError('Could not save vacancies to the database. Please try again.');
    } finally {
      setIsSavingVacancies(false);
    }
  };

  const handleAddCustomSubjectVacancy = async () => {
    if (!isAdmin || !onSaveVacancies) return;
    const cleanName = newSubjectName.trim().slice(0, 160);
    const parsedSeats = parseInt(newSubjectVacantSeats, 10);

    if (!cleanName) {
      setVacancyError('Please enter an Honours / Subject name.');
      return;
    }
    if (Number.isNaN(parsedSeats) || parsedSeats < 0 || parsedSeats > 9999) {
      setVacancyError('Vacant seats must be a whole number between 0 and 9999.');
      return;
    }

    const docId = getVacancyDocId(cleanName);
    const newItem: VacancySeat = {
      id: docId,
      stream: newSubjectStream,
      subject: cleanName,
      totalSeats: parsedSeats,
      admittedSeats: 0,
      vacantSeats: parsedSeats,
      cutoffPercentage: 0,
    };

    setIsSavingVacancies(true);
    setVacancyError(null);
    try {
      await onSaveVacancies([newItem]);
      setVacancyDrafts((prev) => ({ ...prev, [docId]: String(parsedSeats) }));
      setNewSubjectName('');
      setNewSubjectVacantSeats('0');
      setShowAddCustomSubject(false);
      setSaveSuccessMessage(`Saved vacancy (${parsedSeats}) for "${cleanName}".`);
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to add subject vacancy:', err);
      setVacancyError('Could not save the new subject vacancy. Please try again.');
    } finally {
      setIsSavingVacancies(false);
    }
  };

  return (
    <div className="space-y-6">
      {saveSuccessMessage && (
        <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{saveSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {publishBannerMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border-2 border-emerald-400 text-emerald-950 rounded-xl px-4 py-3 text-xs font-semibold shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{publishBannerMessage}</span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenSpotAdmission && (
              <button
                type="button"
                onClick={onOpenSpotAdmission}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
              >
                <span>Open Spot Admission</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPublishBannerMessage(null)}
              className="text-emerald-700 hover:text-emerald-950 p-0.5 rounded cursor-pointer"
              aria-label="Dismiss publish banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {/* Header and Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-cobalt-500/40">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-acid-300">
            Spot Reporting &amp; Vacancy Allocations (Phase I, II &amp; III)
          </div>
          <h2 className="text-2xl font-bold text-snow-50 font-outfit mt-0.5">
            Spot Reporting &amp; Waiting Lists
          </h2>
          <p className="text-xs text-cobalt-100 mt-1">
            Filter spot reporting and waiting list candidates by Stream, Honours subject, Admission Phase, Status, and Category across Phases I–III.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {filteredRecords.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportCandidatesToExcel(
                  filteredRecords,
                  `Panchayat_College_Spot_Waiting_List_${new Date().toISOString().split('T')[0]}.xlsx`,
                  undefined,
                  { isSpotConsole: true }
                )
              }
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Excel ({filteredRecords.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openVacancyModal()}
            className="px-3.5 py-2 rounded-lg bg-snow-50 hover:bg-snow-200 border border-cobalt-300 text-xs font-bold text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Building2 className="w-3.5 h-3.5 text-cobalt-700" />
            <span>{isAdmin ? 'Edit / Add Vacancies' : 'Seat Vacancies'}</span>
            <span className="ml-0.5 px-1.5 py-0.5 rounded bg-cobalt-100 text-cobalt-900 font-mono text-[10px] tabular-nums">
              {totalVacantSeatsInStream}
            </span>
          </button>
        </div>
      </div>

      {/* View & Export Format Tabs (Admin Only) */}
      {isAdmin && (
        <div
          className="flex flex-wrap items-center gap-2 bg-cobalt-900/40 border border-cobalt-500/40 rounded-xl p-1.5"
          role="tablist"
          aria-label="Spot Reporting and Export Tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'list'}
            onClick={() => setActiveTab('list')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'list'
                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 shadow-sm'
                : 'text-snow-50 hover:bg-cobalt-800/70'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>Spot &amp; Waiting List</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'export_docs'}
            onClick={() => {
              setExportStreamScope(selectedStream);
              setExportHonoursScope(selectedHonours);
              setPreviewPageIndex(0);
              setActiveTab('export_docs');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'export_docs'
                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 shadow-sm'
                : 'text-snow-50 hover:bg-cobalt-800/70'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export Document</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={false}
            disabled={isPublishingSpot || spotBaseRecords.length === 0}
            onClick={handlePublishToSpotAdmission}
            className="px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer bg-emerald-500 hover:bg-emerald-400 text-cobalt-950 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            title="Transfer Spot Reporting & Waiting Lists candidates into Spot Admission (Provisionally Selected & Waiting List)"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isPublishingSpot ? 'Publishing...' : 'Publish'}</span>
          </button>
        </div>
      )}

      {!isAdmin || activeTab === 'list' ? (
        <>
          {/* Stream, Honours & Filters Bar */}
          <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 space-y-3.5 shadow-lg">
        {/* Top Row: Stream Selection + Honours Subject Dropdown */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Stream Selector */}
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

          {/* Honours Subject Selector + Inline Vacancy Pill */}
          <div className="flex flex-wrap items-center gap-2 max-w-full">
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
                {honoursOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            {selectedHonours !== 'All' && (
              <div className="flex items-center gap-1.5 bg-acid-100 border border-acid-400 rounded-lg px-2.5 py-1.5 text-xs">
                <span className="font-bold text-cobalt-950 font-mono tabular-nums">
                  Vacancy: {selectedSubjectVacancy ? Number(selectedSubjectVacancy.vacantSeats) || 0 : 0}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openVacancyModal(selectedHonours)}
                    className="ml-1 px-2 py-0.5 rounded bg-cobalt-800 hover:bg-cobalt-900 text-snow-50 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    title={`Edit vacancy for ${selectedHonours}`}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Middle Row: Sort & Reset */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-cobalt-200/80">
          {/* Sort By */}
          <div className="flex items-center gap-1.5 bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5 text-xs">
            <span className="font-semibold text-cobalt-700">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-transparent text-cobalt-950 font-bold focus:outline-none cursor-pointer"
              aria-label="Sort candidates"
            >
              <option value="rank">Spot Rank</option>
              <option value="percentage_desc">Mark % (High to Low)</option>
              <option value="name_asc">Applicant Name (A–Z)</option>
              <option value="honours_asc">Honours (A–Z)</option>
            </select>
          </div>

          {/* Count & Reset */}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[11px] font-mono font-bold text-cobalt-800 bg-snow-200 border border-cobalt-200 px-2.5 py-1.5 rounded-lg tabular-nums">
              {filteredRecords.length} of {spotBaseRecords.length} Candidates · {departmentGroups.length} Dept{departmentGroups.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Search Input Filter */}
        <div className="relative">
          <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Barcode Number, Name, Mobile, Email, or Honours Subject..."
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

      {/* Department-Wise Spot Candidate Tables */}
      {departmentGroups.length === 0 ? (
        <div className="bg-snow-50 border border-cobalt-200 rounded-xl py-12 px-4 text-center text-xs text-cobalt-700 shadow-lg">
          <div className="flex flex-col items-center gap-2">
            <AlertCircle className="w-8 h-8 text-cobalt-500" />
            <span>
              {hasActiveFilters
                ? 'No Spot Reporting or Waiting List candidates match the selected Stream, Honours, or filters.'
                : 'No candidates found in Spot Admission.'}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {departmentGroups.map((group) => (
            <div
              key={group.deptKey}
              className="bg-snow-50 border border-cobalt-200 rounded-2xl overflow-hidden shadow-lg"
            >
              {/* Department Header Banner */}
              <div className="bg-gradient-to-r from-cobalt-900 via-cobalt-800 to-cobalt-700 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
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
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openVacancyModal(group.displaySubject)}
                        className="ml-0.5 px-1.5 py-0.5 rounded bg-acid-400 hover:bg-acid-300 text-cobalt-950 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        title={`Edit vacancy for ${group.displaySubject}`}
                      >
                        <Pencil className="w-2.5 h-2.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-snow-50/15 border border-snow-50/30 text-snow-50 tabular-nums">
                    {group.candidates.length} Candidate{group.candidates.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {/* Department Candidates Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cobalt-100/90 text-cobalt-950 font-bold border-b border-cobalt-200">
                    <tr>
                      <th className="py-2.5 px-4 font-mono">Waiting / Spot Rank</th>
                      <th className="py-2.5 px-4 font-mono">Barcode Number</th>
                      <th className="py-2.5 px-4">Candidate Details</th>
                      <th className="py-2.5 px-4">Contact (Mobile &amp; Email)</th>
                      <th className="py-2.5 px-4 font-mono">Maximum Mark</th>
                      <th className="py-2.5 px-4 font-mono">Secure Mark</th>
                      <th className="py-2.5 px-4 font-mono">Quota &amp; %</th>
                      <th className="py-2.5 px-4">Status &amp; Reporting</th>
                      {canEdit && <th className="py-2.5 px-4 text-right">Edit</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
                    {group.candidates.map((c) => {
                      const rawWaiting =
                        c.waitingRank !== undefined &&
                        c.waitingRank !== null &&
                        String(c.waitingRank).trim() !== ''
                          ? String(c.waitingRank).trim()
                          : '';
                      const rankDisplay = rawWaiting
                        ? /^\d+$/.test(rawWaiting)
                          ? `WL-#${rawWaiting}`
                          : rawWaiting
                        : c.roundType === 'waiting_list'
                        ? `WL-#${c.rank}`
                        : `Spot-#${c.rank}`;

                      return (
                        <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors group">
                          <td className="py-3 px-4 font-mono font-bold text-cobalt-950 tabular-nums whitespace-nowrap">
                            {rankDisplay}
                          </td>

                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-cobalt-950 bg-snow-200 px-2 py-0.5 rounded border border-cobalt-200">
                                {c.barcodeNumber}
                              </span>
                              <button
                                onClick={() => copyToClipboard(c.barcodeNumber)}
                                title="Copy Barcode"
                                className="text-cobalt-500 hover:text-cobalt-900 p-1 rounded cursor-pointer"
                              >
                                {copiedBarcode === c.barcodeNumber ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-cobalt-950">
                                {c.applicantName || c.name}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-900 font-mono font-bold">
                                {formatPhaseLabel(getRecordPhase(c))}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-800 font-mono">
                                {formatRoundLabel(c.roundType)}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex flex-col gap-0.5 text-[11px]">
                              <span className="flex items-center gap-1 text-cobalt-900 font-mono">
                                <Phone className="w-3 h-3 text-cobalt-600" />
                                {c.mobileNumber || c.mobile}
                              </span>
                              <span className="flex items-center gap-1 text-cobalt-700 truncate max-w-[180px]">
                                <Mail className="w-3 h-3 text-cobalt-600" />
                                {c.email}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-cobalt-950 tabular-nums">
                            {typeof c.maxMarks === 'number' && c.maxMarks > 0 ? c.maxMarks : '-'}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-cobalt-950 tabular-nums">
                            {typeof c.marksSecured === 'number' && c.marksSecured >= 0 ? c.marksSecured : '-'}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold font-mono text-cobalt-950 tabular-nums">
                              {c.percentage.toFixed(2)}%
                            </div>
                            <div className="text-[11px] text-cobalt-700 font-mono">
                              Quota: {c.socialCategory || c.category}
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex flex-col gap-1">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold w-fit ${
                                  c.status === 'Spot Eligible'
                                    ? 'bg-acid-300 text-cobalt-950 border border-acid-500 font-bold'
                                    : c.status === 'Waiting'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                    : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                }`}
                              >
                                {c.status}
                              </span>
                              {c.reportingDate && (
                                <div className="flex items-center gap-1 text-[10px] text-cobalt-700">
                                  <Calendar className="w-3 h-3 text-cobalt-600" />
                                  <span>{c.reportingDate}</span>
                                  {c.reportingTime && (
                                    <>
                                      <Clock className="w-3 h-3 text-cobalt-600 ml-1" />
                                      <span>{c.reportingTime}</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          {canEdit && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-acid-400 hover:to-acid-500 hover:text-cobalt-950 text-snow-50 transition-all inline-flex items-center gap-1.5 ml-auto whitespace-nowrap cursor-pointer shadow-sm"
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
            </div>
          ))}
        </div>
      )}
        </>
      ) : (
        /* Official Notice Export Docs (.docx) & Export PDF (.pdf) Tab Panel */
        <div className="space-y-5">
          {/* Notice Metadata & Download Bar */}
          <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-cobalt-200">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-cobalt-600">
                  Official Panchayat College Notice Format
                </div>
                <h3 className="text-base font-bold text-cobalt-950 font-outfit">
                  {activeTab === 'export_docs'
                    ? 'Export Docs — Official Word Document (.docx)'
                    : 'Export PDF — Official Printable Notice (.pdf)'}
                </h3>
                <p className="text-xs text-cobalt-700 mt-0.5">
                  Automatically splits each Honours department into Provisionally Selected List (top vacant seats) and Waiting List, one department per page.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {activeTab === 'export_docs' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadDocs}
                      disabled={exportDepartmentPages.length === 0 || isExportingDoc}
                      className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{isExportingDoc ? 'Generating...' : 'Download Export Docs (.docx)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      disabled={exportDepartmentPages.length === 0 || isExportingDoc}
                      className="px-3.5 py-2.5 rounded-lg bg-cobalt-700 hover:bg-cobalt-800 text-xs font-bold text-snow-50 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      disabled={exportDepartmentPages.length === 0 || isExportingDoc}
                      className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>{isExportingDoc ? 'Generating...' : 'Download Export PDF (.pdf)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadDocs}
                      disabled={exportDepartmentPages.length === 0 || isExportingDoc}
                      className="px-3.5 py-2.5 rounded-lg bg-cobalt-700 hover:bg-cobalt-800 text-xs font-bold text-snow-50 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Download Docs</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Configurable Notice Header & Scope Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Notice No.</label>
                <input
                  type="text"
                  value={exportNoticeNo}
                  onChange={(e) => setExportNoticeNo(e.target.value)}
                  placeholder="e.g. 2574"
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono font-bold focus:outline-none focus:border-cobalt-600"
                />
              </div>

              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Notice Date</label>
                <input
                  type="text"
                  value={exportNoticeDate}
                  onChange={(e) => setExportNoticeDate(e.target.value)}
                  placeholder="DD/MM/YYYY"
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono font-bold focus:outline-none focus:border-cobalt-600"
                />
              </div>

              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Phase</label>
                <select
                  value={exportPhaseLabel}
                  onChange={(e) => setExportPhaseLabel(e.target.value)}
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-bold focus:outline-none focus:border-cobalt-600 cursor-pointer"
                >
                  <option value="Phase-I">Phase-I</option>
                  <option value="Phase-II">Phase-II</option>
                  <option value="Phase-III">Phase-III</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Academic Session</label>
                <input
                  type="text"
                  value={exportSessionLabel}
                  onChange={(e) => setExportSessionLabel(e.target.value)}
                  placeholder="2026-27"
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono font-bold focus:outline-none focus:border-cobalt-600"
                />
              </div>

              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Stream Scope</label>
                <select
                  value={exportStreamScope}
                  onChange={(e) => {
                    setExportStreamScope(e.target.value);
                    setExportHonoursScope('All');
                    setPreviewPageIndex(0);
                  }}
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-bold focus:outline-none focus:border-cobalt-600 cursor-pointer"
                >
                  {streamOptions.map((s) => (
                    <option key={s} value={s}>
                      {s === 'All' ? 'All Streams' : s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-cobalt-800 mb-1">Honours Scope</label>
                <select
                  value={exportHonoursScope}
                  onChange={(e) => {
                    setExportHonoursScope(e.target.value);
                    setPreviewPageIndex(0);
                  }}
                  className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-bold focus:outline-none focus:border-cobalt-600 cursor-pointer"
                >
                  <option value="All">All Honours ({exportHonoursOptions.length})</option>
                  {exportHonoursOptions.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 text-cobalt-900 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeEmptyDepartments}
                  onChange={(e) => {
                    setIncludeEmptyDepartments(e.target.checked);
                    setPreviewPageIndex(0);
                  }}
                  className="rounded border-cobalt-400 text-cobalt-700 focus:ring-cobalt-500 cursor-pointer"
                />
                <span>Include departments with 0 candidates (matches full 28-page notice template)</span>
              </label>

              <span className="font-mono font-bold text-cobalt-800 bg-snow-200 border border-cobalt-200 px-3 py-1 rounded-lg tabular-nums">
                {exportDepartmentPages.length} Department Page{exportDepartmentPages.length === 1 ? '' : 's'} Ready
              </span>
            </div>
          </div>

          {/* Live Official Format Preview */}
          <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
            <div className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-snow-50">
              <div className="font-bold flex items-center gap-2">
                <span>Official Document Format Preview</span>
                {currentPreviewPage && (
                  <span className="px-2 py-0.5 rounded bg-cobalt-950/50 font-mono text-acid-300">
                    Page {safePreviewIndex + 1} of {exportDepartmentPages.length} · {currentPreviewPage.departmentTitle}
                  </span>
                )}
              </div>

              {exportDepartmentPages.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewPageIndex((i) => Math.max(0, i - 1))}
                    disabled={safePreviewIndex === 0}
                    className="p-1.5 rounded-md bg-cobalt-900/60 hover:bg-cobalt-900 disabled:opacity-40 cursor-pointer"
                    aria-label="Previous department page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <select
                    value={safePreviewIndex}
                    onChange={(e) => setPreviewPageIndex(Number(e.target.value))}
                    className="bg-cobalt-900/70 border border-cobalt-500 rounded-md px-2 py-1 text-xs font-semibold text-snow-50 focus:outline-none cursor-pointer max-w-[200px]"
                    aria-label="Select department page to preview"
                  >
                    {exportDepartmentPages.map((pg, idx) => (
                      <option key={pg.subject} value={idx} className="text-cobalt-950 bg-white">
                        {idx + 1}. {pg.departmentTitle} ({pg.totalCandidates})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPageIndex((i) => Math.min(exportDepartmentPages.length - 1, i + 1))
                    }
                    disabled={safePreviewIndex >= exportDepartmentPages.length - 1}
                    className="p-1.5 rounded-md bg-cobalt-900/60 hover:bg-cobalt-900 disabled:opacity-40 cursor-pointer"
                    aria-label="Next department page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {!currentPreviewPage ? (
              <div className="py-14 text-center text-xs text-cobalt-700">
                No department pages match the selected export filter. Enable &ldquo;Include departments with 0 candidates&rdquo; or choose another Stream/Honours.
              </div>
            ) : (
              <div className="p-4 sm:p-8 bg-slate-200/80 overflow-x-auto">
                {/* Crisp A4 Paper Sheet Preview */}
                <div className="mx-auto bg-white text-black shadow-md border border-slate-300 w-full max-w-[794px] min-h-[620px] px-8 sm:px-14 py-10">
                  <div className="text-center font-serif font-bold text-[15px] tracking-wide">
                    OFFICE OF THE PRINCIPAL, PANCHAYAT COLLEGE, BARAGADA
                  </div>

                  <div className="text-center font-serif text-[13px] mt-2">
                    <span>NOTICE NO. </span>
                    <span className="underline underline-offset-2">
                      {(exportNoticeNo || '').trim() || '________'}
                    </span>
                    <span className="inline-block w-6" />
                    <span>DATE: </span>
                    <span className="underline underline-offset-2">
                      {(exportNoticeDate || '').trim() || formatDefaultNoticeDate()}
                    </span>
                  </div>

                  <p className="font-serif text-[13px] leading-relaxed mt-4 px-2">
                    The provisional selection list and waiting list for the{' '}
                    {(exportPhaseLabel || 'Phase-II').trim()} waiting round/spot round of UG
                    e-Admission for the session {(exportSessionLabel || '2026-27').trim()} are
                    prescribed below with respect to departmental vacant seats.
                  </p>

                  <div className="font-serif text-[13px] flex items-center justify-between gap-4 mt-5 px-2">
                    <span>DEPARTMENT: {currentPreviewPage.departmentTitle}</span>
                    <span>VACANCY: {currentPreviewPage.vacancyLabel}</span>
                  </div>

                  {/* Provisionally Selected List Table */}
                  {currentPreviewPage.showSelectedTable && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse border border-black text-[11px] font-sans">
                        <thead>
                          <tr>
                            <th
                              colSpan={8}
                              className="border border-black py-1.5 px-2 text-center font-bold text-[12px] bg-white"
                            >
                              PROVISIONALLY SELECTED LIST
                            </th>
                          </tr>
                          <tr className="bg-[#ECECEC]">
                            <th className="border border-black py-1 px-1 text-center font-bold w-[6%]">SL NO</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[13%]">BARCODE</th>
                            <th className="border border-black py-1 px-1.5 text-center font-bold w-[27%]">NAME OF THE STUDENT</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[14%]">MOBILE NO</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[9%]">MAX MARKS</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[10%]">MARKS SECURED</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[13%]">PERCENTAGE (%)</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[8%]">RANK</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentPreviewPage.selectedRows.map((row, rIdx) => (
                            <tr key={`sel-${rIdx}`}>
                              <td className="border border-black py-1 px-1 text-center h-6">{row.slNo}</td>
                              <td className="border border-black py-1 px-1 text-center text-[#0000FF] underline">
                                {row.barcode}
                              </td>
                              <td className="border border-black py-1 px-1.5 text-left">{row.studentName}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.mobileNo}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.maxMarks}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.marksSecured}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.percentage}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.rank}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Waiting List Table */}
                  {currentPreviewPage.showWaitingTable && (
                    <div className={`${currentPreviewPage.showSelectedTable ? 'mt-7' : 'mt-3'} overflow-x-auto`}>
                      <table className="w-full border-collapse border border-black text-[11px] font-sans">
                        <thead>
                          <tr>
                            <th
                              colSpan={8}
                              className="border border-black py-1.5 px-2 text-center font-bold text-[12px] bg-white"
                            >
                              WAITING LIST
                            </th>
                          </tr>
                          <tr className="bg-[#ECECEC]">
                            <th className="border border-black py-1 px-1 text-center font-bold w-[6%]">SL NO</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[13%]">BARCODE</th>
                            <th className="border border-black py-1 px-1.5 text-center font-bold w-[27%]">NAME OF THE STUDENT</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[14%]">MOBILE NO</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[9%]">MAX MARKS</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[10%]">MARKS SECURED</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[13%]">PERCENTAGE (%)</th>
                            <th className="border border-black py-1 px-1 text-center font-bold w-[8%]">RANK</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentPreviewPage.waitingRows.map((row, rIdx) => (
                            <tr key={`wait-${rIdx}`}>
                              <td className="border border-black py-1 px-1 text-center h-6">{row.slNo}</td>
                              <td className="border border-black py-1 px-1 text-center text-[#0000FF] underline">
                                {row.barcode}
                              </td>
                              <td className="border border-black py-1 px-1.5 text-left">{row.studentName}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.mobileNo}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.maxMarks}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.marksSecured}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.percentage}</td>
                              <td className="border border-black py-1 px-1 text-center">{row.rank}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Signature Block */}
                  <div className="mt-12 flex justify-end pr-8">
                    <div className="text-center font-sans text-[13px] leading-snug">
                      <div>Principal</div>
                      <div>Panchayat College, Baragada</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Mark (%) Modal (Admin & OIC Spot Reporting Only) */}
      {(canEdit || isAdmin) && editingCandidate && (
        <div
          className="fixed inset-0 z-50 bg-cobalt-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-spot-candidate-title"
        >
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden my-auto">
            <div className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-acid-300">
                  Admin / OIC Spot Reporting Editor
                </div>
                <h3
                  id="edit-spot-candidate-title"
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
                    htmlFor="spot-edit-max-marks-input"
                    className="block font-bold text-cobalt-900 mb-1.5"
                  >
                    Maximum Mark <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="spot-edit-max-marks-input"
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
                    htmlFor="spot-edit-secure-marks-input"
                    className="block font-bold text-cobalt-900 mb-1.5"
                  >
                    Secure Mark <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="spot-edit-secure-marks-input"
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

      {/* Subject-wise Spot Vacancy Modal (Admin can Edit/Add; Others View Read-Only) */}
      {isVacancyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-cobalt-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spot-vacancies-modal-title"
        >
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden my-auto flex flex-col max-h-[88vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-acid-300">
                  {isAdmin ? 'Admin Vacancy Management' : 'Live Spot Seat Availability'}
                </div>
                <h3
                  id="spot-vacancies-modal-title"
                  className="text-lg font-bold text-snow-50 font-outfit"
                >
                  Honours Subject-wise Spot Vacancies ({allVacancyRows.length} Subjects)
                </h3>
              </div>
              <button
                type="button"
                onClick={closeVacancyModal}
                disabled={isSavingVacancies}
                className="p-1.5 rounded-lg bg-cobalt-900/50 hover:bg-cobalt-900 text-snow-50 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close vacancies dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & Search Bar inside Modal */}
            <div className="px-5 py-3 bg-snow-200 border-b border-cobalt-200 space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['All', 'Arts', 'Science', 'Commerce'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVacancyModalStream(st)}
                      className={`px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                        vacancyModalStream === st
                          ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                          : 'bg-cobalt-700 hover:bg-cobalt-800 text-snow-50 font-semibold'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddCustomSubject((prev) => !prev);
                      setVacancyError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5 text-acid-300" />
                    <span>{showAddCustomSubject ? 'Hide Add Subject' : 'Add Subject Vacancy'}</span>
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-cobalt-600 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={vacancyModalSearch}
                  onChange={(e) => setVacancyModalSearch(e.target.value)}
                  placeholder="Search Honours subject..."
                  className="w-full bg-snow-50 border border-cobalt-200 rounded-lg pl-8 pr-16 py-1.5 text-xs text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600"
                />
                {vacancyModalSearch && (
                  <button
                    type="button"
                    onClick={() => setVacancyModalSearch('')}
                    className="absolute right-2 top-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-cobalt-700 text-snow-50 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Admin: Add Custom Subject Vacancy inline panel */}
              {isAdmin && showAddCustomSubject && (
                <div className="bg-snow-50 border border-cobalt-300 rounded-xl p-3 space-y-2.5">
                  <div className="text-[11px] font-bold text-cobalt-900">
                    Add New Honours Subject &amp; Vacancy
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
                    <div className="sm:col-span-3">
                      <label className="block font-semibold text-cobalt-700 mb-1 text-[11px]">
                        Stream
                      </label>
                      <select
                        value={newSubjectStream}
                        onChange={(e) => setNewSubjectStream(e.target.value as StreamType)}
                        className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5 text-cobalt-950 font-semibold focus:outline-none"
                      >
                        <option value="Arts">Arts</option>
                        <option value="Science">Science</option>
                        <option value="Commerce">Commerce</option>
                        <option value="Self-Financing">Self-Financing</option>
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block font-semibold text-cobalt-700 mb-1 text-[11px]">
                        Honours Subject Name
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={newSubjectName}
                        onChange={(e) => setNewSubjectName(e.target.value)}
                        placeholder="e.g. Environmental Science"
                        className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5 text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-cobalt-700 mb-1 text-[11px]">
                        Vacant Seats
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        value={newSubjectVacantSeats}
                        onChange={(e) => setNewSubjectVacantSeats(e.target.value)}
                        className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-2.5 py-1.5 text-cobalt-950 font-mono font-bold focus:outline-none focus:border-cobalt-600"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        disabled={isSavingVacancies}
                        onClick={handleAddCustomSubjectVacancy}
                        className="w-full py-1.5 px-3 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs cursor-pointer disabled:opacity-60"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {vacancyError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{vacancyError}</span>
                </div>
              )}
            </div>

            {/* Subject Vacancy Rows */}
            <form onSubmit={handleSaveAllVacancies} className="flex flex-col flex-1 min-h-0">
              <div className="overflow-y-auto flex-1 divide-y divide-cobalt-100">
                {filteredVacancyRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-cobalt-700">
                    No Honours subjects match your search.
                  </div>
                ) : (
                  filteredVacancyRows.map((row, idx) => {
                    const key = row.id || getVacancyDocId(row.subject);
                    const draftVal =
                      vacancyDrafts[key] !== undefined
                        ? vacancyDrafts[key]
                        : String(Number(row.vacantSeats) || 0);
                    const isDirty =
                      isAdmin && parseInt(draftVal, 10) !== (Number(row.vacantSeats) || 0);

                    return (
                      <div
                        key={key}
                        className={`px-5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                          isDirty ? 'bg-acid-50/80' : 'hover:bg-cobalt-50/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-mono text-cobalt-500 w-5 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="font-semibold text-cobalt-950 break-words">
                              {row.subject}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-800 shrink-0">
                              {row.stream}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          {isAdmin ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStepVacancy(key, -1)}
                                className="w-7 h-7 rounded-md bg-snow-200 hover:bg-cobalt-100 border border-cobalt-200 text-cobalt-900 font-bold cursor-pointer"
                                aria-label={`Decrease vacancy for ${row.subject}`}
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={9999}
                                value={draftVal}
                                onChange={(e) => handleVacancyDraftChange(key, e.target.value)}
                                aria-label={`Vacant seats for ${row.subject}`}
                                className="w-20 text-center bg-snow-200 border border-cobalt-300 focus:border-cobalt-600 rounded-md px-2 py-1 font-mono font-bold text-cobalt-950 focus:outline-none tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => handleStepVacancy(key, 1)}
                                className="w-7 h-7 rounded-md bg-snow-200 hover:bg-cobalt-100 border border-cobalt-200 text-cobalt-900 font-bold cursor-pointer"
                                aria-label={`Increase vacancy for ${row.subject}`}
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-md font-mono font-bold tabular-nums ${
                                (Number(row.vacantSeats) || 0) > 0
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                  : 'bg-snow-200 text-cobalt-700 border border-cobalt-200'
                              }`}
                            >
                              {Number(row.vacantSeats) || 0} Vacant
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 bg-snow-100 border-t border-cobalt-200 flex items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] font-mono font-semibold text-cobalt-700">
                  Total Vacant Seats:{' '}
                  <strong className="text-cobalt-950">
                    {isAdmin
                      ? allVacancyRows.reduce((sum, r) => {
                          const k = r.id || getVacancyDocId(r.subject);
                          const n = parseInt(vacancyDrafts[k] ?? String(r.vacantSeats || 0), 10);
                          return sum + (Number.isNaN(n) || n < 0 ? 0 : n);
                        }, 0)
                      : allVacancyRows.reduce((sum, r) => sum + (Number(r.vacantSeats) || 0), 0)}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeVacancyModal}
                    disabled={isSavingVacancies}
                    className="px-4 py-2 rounded-lg border border-cobalt-300 bg-snow-50 hover:bg-snow-200 text-xs font-bold text-cobalt-900 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isAdmin ? 'Cancel' : 'Close'}
                  </button>
                  {isAdmin && (
                    <button
                      type="submit"
                      disabled={isSavingVacancies}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingVacancies ? 'Saving...' : 'Save Vacancies'}</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
