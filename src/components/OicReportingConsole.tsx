import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MeritRecord, PhaseType, RoundType } from '../types/admission';
import { parseExcelFile, exportCandidatesToExcel, downloadSampleTemplate } from '../utils/excelParser';
import { assignPermanentDailyToken, getTokenForCandidate, releaseAndRetireTokenForCandidate } from '../utils/tokenManager';
import { syncRecordMilestones } from '../utils/milestoneManager';
import {
  belongsToOicReportingConsole,
  belongsToOicSpotReportingConsole,
  formatPhaseLabel,
  formatRoundLabel,
  getRecordPhase,
  isSelectionRoundType,
  isSpotRoundType,
} from '../utils/phaseRoundUtils';
import {
  X,
  Search,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  UserX,
  Download,
  Check,
  Phone,
  Copy,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AdminSession } from './AdminLoginModal';

interface OicReportingConsoleProps {
  isOpen?: boolean;
  consoleMode?: 'selection' | 'spot';
  onClose?: () => void;
  records: MeritRecord[];
  onUpdateRecord: (updated: MeritRecord) => Promise<void>;
  onAddRecords: (newRecords: MeritRecord[]) => Promise<void>;
  adminSession: AdminSession | null;
  onOpenAdminPortal?: () => void;
}

export const OicReportingConsole: React.FC<OicReportingConsoleProps> = ({
  isOpen,
  consoleMode = 'selection',
  onClose,
  records,
  onUpdateRecord,
  onAddRecords,
  adminSession,
  onOpenAdminPortal,
}) => {
  const isSpotConsole = consoleMode === 'spot';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStream, setSelectedStream] = useState<string>('All');
  const [selectedHonours, setSelectedHonours] = useState<string>('All');
  const [selectedPhaseFilter, setSelectedPhaseFilter] = useState<string>('All');
  const [selectedRound, setSelectedRound] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<PhaseType>('phase_1');
  const [uploadRound, setUploadRound] = useState<RoundType>(
    isSpotConsole ? 'spot_round_1' : 'selection_round_1'
  );
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [inspectingCandidate, setInspectingCandidate] = useState<MeritRecord | null>(null);
  const [defectReason, setDefectReason] = useState('Original CLC / Transfer Certificate missing');
  const [candidateToUndo, setCandidateToUndo] = useState<MeritRecord | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);

  useEffect(() => {
    setUploadRound(isSpotConsole ? 'spot_round_1' : 'selection_round_1');
    setSelectedStream('All');
    setSelectedHonours('All');
    setSelectedPhaseFilter('All');
    setSelectedRound('All');
    setSelectedStatus('All');
    setSearchQuery('');
    setUploadSuccess(null);
    setUploadError(null);
  }, [isSpotConsole]);

  const consoleRecords = useMemo(
    () =>
      records.filter((r) =>
        isSpotConsole
          ? belongsToOicSpotReportingConsole(r)
          : belongsToOicReportingConsole(r)
      ),
    [records, isSpotConsole]
  );

  const honoursOptions = useMemo(() => {
    const subjects = new Set<string>();
    consoleRecords.forEach((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return;
      const subj = (r.majorSubject || r.subject || '').trim();
      if (subj) subjects.add(subj);
    });
    return Array.from(subjects).sort((a, b) => a.localeCompare(b));
  }, [consoleRecords, selectedStream]);

  if (isOpen === false) return null;

  const handleDirectExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const targetRoundForUpload: RoundType = isSpotConsole
        ? 'spot_round_1'
        : isSelectionRoundType(uploadRound)
        ? uploadRound
        : 'selection_round_1';
      const result = await parseExcelFile(file, targetRoundForUpload, uploadPhase);
      const isSelection = !isSpotConsole && isSelectionRoundType(targetRoundForUpload);
      const nowIso = new Date().toISOString();
      const formatted: MeritRecord[] = result.candidates.map((c, idx) => {
        if (isSelection) {
          const {
            spotDestination: _omitSpotDest,
            spotPublished: _omitSpotPub,
            spotPublishedAt: _omitSpotPubAt,
            spotListCategory: _omitSpotCat,
            spotAdmissionStatus: _omitSpotStatus,
            ...cleanSelectionCandidate
          } = c;
          void _omitSpotDest;
          void _omitSpotPub;
          void _omitSpotPubAt;
          void _omitSpotCat;
          void _omitSpotStatus;
          return {
            ...cleanSelectionCandidate,
            phase: uploadPhase,
            roundType: targetRoundForUpload,
            reportingConsole: 'oic_reporting',
            status: cleanSelectionCandidate.status || 'Selected',
            updatedAt: nowIso,
          };
        }

        return {
          ...c,
          phase: uploadPhase,
          roundType: targetRoundForUpload,
          reportingConsole: 'oic_spot_reporting',
          status: c.status || (targetRoundForUpload === 'waiting_list' ? 'Waiting' : 'Spot Eligible'),
          waitingRank: c.waitingRank || String(c.rank || idx + 1),
          spotDestination: 'oic_spot_console' as const,
          updatedAt: nowIso,
        };
      });
      await onAddRecords(formatted);
      setUploadSuccess(
        `Successfully ingested ${formatted.length} students from Excel into ${formatPhaseLabel(uploadPhase)} · ${formatRoundLabel(targetRoundForUpload)} (${
          isSpotConsole ? 'OIC Spot Reporting Console only' : 'OIC Reporting Console only'
        }). Data is now live.`
      );
      setTimeout(() => setUploadSuccess(null), 5000);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse Excel spreadsheet');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleMarkReported = async (candidate: MeritRecord) => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const isSpotRecord = isSpotConsole || isSpotRoundType(candidate.roundType);
    const tokenInfo = isSpotRecord
      ? { tokenNumber: 0, tokenDate: '' }
      : assignPermanentDailyToken(candidate, records, dateStr);
    const tokenNumber = tokenInfo.tokenNumber;
    const tokenDate = tokenInfo.tokenDate;

    const updated = syncRecordMilestones(
      {
        ...candidate,
        status: 'Reported',
        admissionDate: dateStr,
        reportingDate: dateStr,
        reportingTime: timeStr,
        reportedAt: now.toISOString(),
        tokenNumber,
        tokenDate,
        ...(isSpotRecord ? { spotDestination: 'spot_waiting_list' as const } : {}),
        notes: isSpotRecord
          ? `Reported at ${adminSession?.desk || 'OIC Spot Desk'} on ${dateStr} at ${timeStr} · Sent to Spot & Waiting Lists`
          : `Reported at ${adminSession?.desk || 'OIC Desk'} on ${dateStr} at ${timeStr} (Token #${tokenNumber})`,
        updatedAt: now.toISOString(),
      },
      candidate
    );
    await onUpdateRecord(updated);
    if (isSpotRecord) {
      setUploadSuccess(
        `${candidate.applicantName || candidate.name} (${candidate.barcodeNumber}) marked Reported and sent to Spot & Waiting Lists.`
      );
      setTimeout(() => setUploadSuccess(null), 4500);
    }
  };

  const handleConfirmUndoReport = async () => {
    if (!candidateToUndo || isUndoing) return;
    setIsUndoing(true);
    try {
      const now = new Date();
      const isSpotRecord = isSpotConsole || isSpotRoundType(candidateToUndo.roundType);
      const retired = isSpotRecord ? null : releaseAndRetireTokenForCandidate(candidateToUndo);
      const restoredStatus =
        candidateToUndo.roundType === 'spot_round_1' || candidateToUndo.roundType === 'spot_round_2'
          ? 'Spot Eligible'
          : candidateToUndo.roundType === 'waiting_list'
          ? 'Waiting'
          : 'Selected';

      const existingRetired = Array.isArray(candidateToUndo.retiredDailyTokens)
        ? candidateToUndo.retiredDailyTokens
        : [];
      const nextRetired =
        retired &&
        !existingRetired.some(
          (rt) => rt.tokenNumber === retired.tokenNumber && rt.tokenDate === retired.tokenDate
        )
          ? [...existingRetired, retired]
          : existingRetired;

      const updated = syncRecordMilestones(
        {
          ...candidateToUndo,
          status: restoredStatus,
          admissionDate: '',
          reportingDate: '',
          reportingTime: '',
          reportedAt: '',
          tokenNumber: 0,
          tokenDate: '',
          ...(isSpotRecord ? { spotDestination: 'oic_spot_console' as const } : {}),
          retiredDailyTokens: nextRetired,
          notes: `Reporting undone (reported by mistake) by ${adminSession?.name || 'OIC'} on ${now.toLocaleDateString('en-IN')}${
            retired ? ` (Token #${retired.tokenNumber} removed & retired for ${retired.tokenDate})` : ''
          }`,
          updatedAt: now.toISOString(),
        },
        candidateToUndo
      );
      await onUpdateRecord(updated);
      setCandidateToUndo(null);
    } finally {
      setIsUndoing(false);
    }
  };

  const handleMarkAbsent = async (candidate: MeritRecord) => {
    const updated = syncRecordMilestones(
      {
        ...candidate,
        status: 'Absent',
        notes: `Candidate did not report within stipulated hours on ${
          candidate.reportingDate || 'scheduled date'
        }. Marked absent by ${adminSession?.name || 'OIC'}.`,
        updatedAt: new Date().toISOString(),
      },
      candidate
    );
    await onUpdateRecord(updated);
    if (inspectingCandidate?.id === candidate.id) {
      setInspectingCandidate(updated);
    }
  };

  const handleFlagDefective = async (candidate: MeritRecord, reason: string) => {
    const updated = syncRecordMilestones(
      {
        ...candidate,
        status: 'Document Verification Pending',
        notes: `Defective / Pending: ${reason}. Verification held by ${adminSession?.name || 'OIC'}.`,
        updatedAt: new Date().toISOString(),
      },
      candidate
    );
    await onUpdateRecord(updated);
    if (inspectingCandidate?.id === candidate.id) {
      setInspectingCandidate(updated);
    }
  };

  const handleCopyBarcode = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatWaitingRank = (record: MeritRecord): string => {
    const raw =
      record.waitingRank !== undefined &&
      record.waitingRank !== null &&
      String(record.waitingRank).trim() !== ''
        ? String(record.waitingRank).trim()
        : record.rank
        ? String(record.rank)
        : '';
    if (!raw) return '-';
    return /^\d+$/.test(raw) ? `#${raw}` : raw;
  };

  const filteredRecords = consoleRecords.filter((r) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchBarcode = (r.barcodeNumber || '').toLowerCase().includes(q);
      const matchName = (r.name || '').toLowerCase().includes(q);
      const matchMobile = (r.mobile || '').toLowerCase().includes(q);
      const matchEmail = (r.email || '').toLowerCase().includes(q);
      const matchSubject = (r.majorSubject || r.subject || '').toLowerCase().includes(q);
      if (!matchBarcode && !matchName && !matchMobile && !matchEmail && !matchSubject) {
        return false;
      }
    }

    if (selectedStream !== 'All' && r.stream !== selectedStream) {
      return false;
    }

    if (selectedHonours !== 'All') {
      const subj = (r.majorSubject || r.subject || '').trim().toLowerCase();
      if (subj !== selectedHonours.toLowerCase()) return false;
    }

    if (selectedPhaseFilter !== 'All' && getRecordPhase(r) !== selectedPhaseFilter) {
      return false;
    }

    if (selectedRound !== 'All' && r.roundType !== selectedRound) {
      return false;
    }

    if (selectedStatus !== 'All') {
      if (selectedStatus === 'Reported & Verified') {
        return r.status === 'Reported & Verified' || r.status === 'Admission Confirmed';
      }
      if (selectedStatus === 'Pending') {
        return (
          r.status !== 'Reported & Verified' &&
          r.status !== 'Admission Confirmed' &&
          r.status !== 'Absent' &&
          r.status !== 'Rejected'
        );
      }
      if (selectedStatus === 'Absent') {
        return r.status === 'Absent' || r.status === 'Rejected';
      }
    }

    return true;
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3 gap-3">
        {onClose && (
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            Back to Home
          </button>
        )}
        <div className="flex items-center gap-3 ml-auto">
          <span className="text-xs font-mono text-cobalt-100 hidden sm:inline">
            Panchayat College, Baragada · Official OIC Desk
          </span>
          {onOpenAdminPortal && (
            <button
              onClick={onOpenAdminPortal}
              className="text-xs text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer font-bold whitespace-nowrap shrink-0 shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-cobalt-950" />
              <span>Go to Admin Console</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full shadow-xl overflow-hidden">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-cobalt-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0 shadow-sm">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-snow-50 font-outfit tracking-wide">
                  {isSpotConsole ? 'OIC Spot Reporting Console' : 'OIC Reporting Console'}
                </h2>
                <span className="text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-md bg-acid-400 text-cobalt-950">
                  {isSpotConsole ? 'Spot Reporting Verification Desk' : 'Physical Verification Desk'}
                </span>
              </div>
              <p className="text-xs text-cobalt-100 mt-0.5">
                Panchayat College, Baragada · Session 2026-27 · {adminSession?.name || 'Officer in Charge'} ({adminSession?.desk || (isSpotConsole ? 'Spot Desk' : 'Desk 1')})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() =>
                exportCandidatesToExcel(
                  filteredRecords,
                  isSpotConsole
                    ? 'Panchayat_College_Spot_Reporting_List.xlsx'
                    : 'Panchayat_College_Reporting_Verification_List.xlsx',
                  undefined,
                  { isSpotConsole }
                )
              }
              className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              title="Export Current Filtered List to Excel"
            >
              <Download className="w-3.5 h-3.5 text-cobalt-950" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            {onOpenAdminPortal && (
              <button
                onClick={onOpenAdminPortal}
                className="px-3.5 py-2 bg-cobalt-900/70 hover:bg-cobalt-900 border border-cobalt-400/50 text-snow-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-acid-400" />
                <span className="hidden sm:inline">Admin Excel</span>
              </button>
            )}

            {onClose && (
              <button
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-snow-50 bg-cobalt-900/70 hover:bg-cobalt-900 border border-cobalt-400/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Return to Home
              </button>
            )}
          </div>
        </div>

        {/* Notifications */}
        {uploadSuccess && (
          <div className="bg-emerald-50 border-b border-emerald-300 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-900 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{uploadSuccess}</span>
          </div>
        )}
        {uploadError && (
          <div className="bg-rose-50 border-b border-rose-300 px-4 py-2.5 flex items-center gap-2 text-xs text-rose-900 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Quick Ingestion & Search Strip */}
        <div className="p-4 sm:p-5 bg-snow-200 border-b border-cobalt-200 space-y-4">
          {/* Direct Quick Upload Bar (Selection Rounds OIC Reporting Console only) */}
          {!isSpotConsole && (
            <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-cobalt-800">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-cobalt-950">
                    Live SAMS Excel Sync:
                  </span>{' '}
                  <span className="text-cobalt-800">
                    Whenever an Excel sheet is uploaded by the admin under Selection Rounds, students instantly appear here in real time.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 w-full md:w-auto flex-wrap">
                <select
                  value={uploadPhase}
                  onChange={(e) => setUploadPhase(e.target.value as PhaseType)}
                  className="bg-snow-200 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-lg px-2.5 py-2 focus:border-cobalt-600 focus:outline-none"
                  title="Select Phase to Ingest Into"
                >
                  <option value="phase_1">Phase I</option>
                  <option value="phase_2">Phase II</option>
                  <option value="phase_3">Phase III</option>
                </select>

                <select
                  value={uploadRound}
                  onChange={(e) => setUploadRound(e.target.value as RoundType)}
                  className="bg-snow-200 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-lg px-2.5 py-2 focus:border-cobalt-600 focus:outline-none"
                  title="Select Round to Ingest Into"
                >
                  <option value="selection_round_1">Selection Round I</option>
                  <option value="selection_round_2">Selection Round II</option>
                  <option value="selection_round_3">Selection Round III</option>
                </select>

                <label className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm">
                  <Upload className="w-3.5 h-3.5 text-cobalt-950" />
                  <span>{isUploading ? 'Ingesting...' : 'Upload Excel Sheet'}</span>
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    onChange={handleDirectExcelUpload}
                    disabled={isUploading}
                    className="hidden"
                  />
                </label>

                <button
                  onClick={() => downloadSampleTemplate('Reporting_Rounds')}
                  title="Download Excel Sample Template"
                  className="p-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <FileSpreadsheet className="w-4 h-4 text-acid-400" />
                </button>
              </div>
            </div>
          )}

          {/* Search and Filters Strip */}
          <div className="flex flex-col md:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-cobalt-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Barcode, Student Name, Mobile Number, or Email..."
                className="w-full bg-snow-50 border border-cobalt-200 focus:border-cobalt-600 text-xs sm:text-sm text-cobalt-950 pl-10 pr-8 py-2 rounded-xl focus:outline-none placeholder:text-cobalt-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cobalt-500 hover:text-cobalt-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
              <select
                value={selectedStream}
                onChange={(e) => {
                  setSelectedStream(e.target.value);
                  setSelectedHonours('All');
                }}
                className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-xl px-3 py-2 focus:border-cobalt-600 focus:outline-none flex-1 md:flex-none"
              >
                <option value="All">All Streams</option>
                <option value="Science">Science</option>
                <option value="Arts">Arts</option>
                <option value="Commerce">Commerce</option>
                <option value="Self-Financing">Self-Financing</option>
              </select>

              <select
                value={selectedHonours}
                onChange={(e) => setSelectedHonours(e.target.value)}
                className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-xl px-3 py-2 focus:border-cobalt-600 focus:outline-none flex-1 md:flex-none"
              >
                <option value="All">All Honours</option>
                {honoursOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>

              {!isSpotConsole && (
                <>
                  <select
                    value={selectedPhaseFilter}
                    onChange={(e) => setSelectedPhaseFilter(e.target.value)}
                    className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 rounded-xl px-3 py-2 focus:border-cobalt-600 focus:outline-none flex-1 md:flex-none font-semibold"
                  >
                    <option value="All">All Phases</option>
                    <option value="phase_1">Phase I ({consoleRecords.filter((r) => getRecordPhase(r) === 'phase_1').length})</option>
                    <option value="phase_2">Phase II ({consoleRecords.filter((r) => getRecordPhase(r) === 'phase_2').length})</option>
                    <option value="phase_3">Phase III ({consoleRecords.filter((r) => getRecordPhase(r) === 'phase_3').length})</option>
                  </select>

                  <select
                    value={selectedRound}
                    onChange={(e) => setSelectedRound(e.target.value)}
                    className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 rounded-xl px-3 py-2 focus:border-cobalt-600 focus:outline-none flex-1 md:flex-none font-semibold"
                  >
                    <option value="All">All Rounds ({consoleRecords.length})</option>
                    <option value="selection_round_1">
                      Selection Round I ({consoleRecords.filter((r) => r.roundType === 'selection_round_1').length})
                    </option>
                    <option value="selection_round_2">
                      Selection Round II ({consoleRecords.filter((r) => r.roundType === 'selection_round_2').length})
                    </option>
                    <option value="selection_round_3">
                      Selection Round III ({consoleRecords.filter((r) => r.roundType === 'selection_round_3').length})
                    </option>
                  </select>

                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-xl px-3 py-2 focus:border-cobalt-600 focus:outline-none flex-1 md:flex-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Reported & Verified">Reported & Verified</option>
                    <option value="Pending">Pending Reporting</option>
                    <option value="Absent">Absent / Defective</option>
                  </select>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-snow-50">
          {filteredRecords.length === 0 ? (
            <div className="bg-snow-200 border border-cobalt-200 rounded-2xl p-12 text-center flex flex-col items-center justify-center">
              <FileSpreadsheet className="w-12 h-12 text-cobalt-600 mb-3" />
              <h3 className="text-base font-bold text-cobalt-950">No student records found</h3>
              <p className="text-xs text-cobalt-700 max-w-md mt-1">
                {searchQuery || selectedStream !== 'All' || selectedHonours !== 'All' || selectedPhaseFilter !== 'All' || selectedRound !== 'All' || selectedStatus !== 'All'
                  ? 'No students match the current filters. Try resetting the search or filter options.'
                  : isSpotConsole
                  ? 'No Spot Reporting Excel sheet has been uploaded yet. Upload a Spot Reporting sheet from the Admin Console.'
                  : 'No Excel sheet has been uploaded yet. Use the "Upload Excel Sheet" button above to ingest the student merit list.'}
              </p>
              {(searchQuery || selectedStream !== 'All' || selectedHonours !== 'All' || selectedPhaseFilter !== 'All' || selectedRound !== 'All' || selectedStatus !== 'All') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedStream('All');
                    setSelectedHonours('All');
                    setSelectedPhaseFilter('All');
                    setSelectedRound('All');
                    setSelectedStatus('All');
                  }}
                  className="mt-4 px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          ) : (
            <div className="border border-cobalt-200 rounded-xl overflow-hidden bg-snow-50">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 font-mono uppercase text-[10px] tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="py-3 px-3 font-bold">1. Barcode No</th>
                      <th className="py-3 px-3 font-bold">2. Applicant Name</th>
                      <th className="py-3 px-3 font-bold">
                        {isSpotConsole ? 'Waiting Rank' : '3. Admission Date'}
                      </th>
                      {isSpotConsole && (
                        <>
                          <th className="py-3 px-3 font-bold">Maximum Mark</th>
                          <th className="py-3 px-3 font-bold">Secure Mark</th>
                        </>
                      )}
                      <th className="py-3 px-3 font-bold">4. Mark(%)</th>
                      <th className="py-3 px-3 font-bold">
                        {isSpotConsole ? 'Social Category' : '5 & 6. Social / Selection Cat'}
                      </th>
                      <th className="py-3 px-3 font-bold">7. Mobile Number</th>
                      <th className="py-3 px-3 font-bold">8. Board Name</th>
                      <th className="py-3 px-3 font-bold">9 & 10. Stream / Major Subject</th>
                      <th className="py-3 px-3 font-bold">Current Status</th>
                      <th className="py-3 px-3 font-bold text-right">OIC Reporting Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
                    {filteredRecords.map((c) => {
                      const isReported =
                        c.status === 'Reported' ||
                        c.status === 'Reported & Verified' ||
                        c.status === 'Admission Confirmed';
                      const isAbsent = c.status === 'Absent' || c.status === 'Rejected';

                      return (
                        <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors group">
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-cobalt-950 font-bold tracking-wider">
                                {c.barcodeNumber}
                              </span>
                              <button
                                onClick={() => handleCopyBarcode(c.barcodeNumber)}
                                className="text-cobalt-500 hover:text-cobalt-900 transition-colors p-0.5 cursor-pointer"
                                title="Copy Barcode"
                              >
                                {copiedId === c.barcodeNumber ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="font-semibold text-cobalt-950">
                              {c.applicantName || c.name}
                            </div>
                            {!isSpotConsole && getTokenForCandidate(c) > 0 && (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-cobalt-950 bg-acid-300 px-1.5 py-0.5 rounded border border-acid-500">
                                  Token #{getTokenForCandidate(c)}
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-cobalt-800">
                            {isSpotConsole ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-bold tabular-nums">
                                {formatWaitingRank(c)}
                              </span>
                            ) : (
                              <div>{c.admissionDate || c.reportingDate || '-'}</div>
                            )}
                          </td>

                          {isSpotConsole && (
                            <>
                              <td className="py-3 px-3 whitespace-nowrap font-mono font-bold text-cobalt-900 text-xs tabular-nums">
                                {typeof c.maxMarks === 'number' && c.maxMarks > 0 ? c.maxMarks : '-'}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-mono font-bold text-cobalt-900 text-xs tabular-nums">
                                {typeof c.marksSecured === 'number' && c.marksSecured >= 0 ? c.marksSecured : '-'}
                              </td>
                            </>
                          )}

                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-cobalt-950 text-xs tabular-nums">
                              {c.percentage}%
                            </span>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px]">
                            <span className="px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 mr-1" title="Social Category">
                              {c.socialCategory || c.category || 'GEN'}
                            </span>
                            {!isSpotConsole && (
                              <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-semibold" title="Selection Category">
                                {c.selectionCategory || 'UR'}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-cobalt-900">
                            <div className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-cobalt-600" />
                              <a href={`tel:${c.mobileNumber || c.mobile}`} className="hover:underline hover:text-cobalt-950">
                                {c.mobileNumber || c.mobile}
                              </a>
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap text-cobalt-800 text-[11px]">
                            {c.boardName || 'CHSE, Odisha'}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="text-cobalt-950 font-semibold">{c.stream}</div>
                            <div className="text-[11px] text-cobalt-700 font-mono font-semibold">
                              {c.majorSubject || c.subject}
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {isReported ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                <span>{c.status === 'Reported' ? 'Reported' : 'Reported & Verified'}</span>
                              </span>
                            ) : isAbsent ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-50 border border-rose-300 text-rose-800">
                                <UserX className="w-3 h-3 text-rose-700" />
                                <span>Absent / Rejected</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-50 border border-amber-300 text-amber-800">
                                <Clock className="w-3 h-3 text-amber-700" />
                                <span>{c.status}</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3.5 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleMarkReported(c)}
                                disabled={isReported}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all whitespace-nowrap shrink-0 ${
                                  isReported
                                    ? 'bg-cobalt-100 text-cobalt-600 border border-cobalt-200 cursor-default'
                                    : 'bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 cursor-pointer shadow-xs'
                                }`}
                                title={
                                  isSpotConsole
                                    ? 'Mark Candidate as Reported & Send to Spot & Waiting Lists'
                                    : 'Mark Candidate as Reported'
                                }
                              >
                                <Check className={`w-3 h-3 ${isReported ? 'text-cobalt-600' : 'text-cobalt-950'}`} />
                                <span>Reported</span>
                              </button>

                              {isReported && (
                                <button
                                  onClick={() => setCandidateToUndo(c)}
                                  className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  title="Undo reporting status"
                                >
                                  Undo
                                </button>
                              )}

                              {!isAbsent && !isReported && (
                                <button
                                  onClick={() => handleMarkAbsent(c)}
                                  className="p-1.5 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-rose-600 hover:to-rose-700 text-snow-50 transition-colors cursor-pointer shrink-0"
                                  title="Mark Absent"
                                >
                                  <UserX className="w-3.5 h-3.5 text-snow-50" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="p-3 bg-snow-200 border-t border-cobalt-200 flex flex-col sm:flex-row items-center justify-between text-xs text-cobalt-800 gap-2">
          <div className="flex items-center gap-2 font-medium">
            <span>
              Showing {filteredRecords.length} of {consoleRecords.length} students {isSpotConsole ? 'in OIC Spot Reporting Console' : 'across Selection Rounds'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-cobalt-700">
            Panchayat College, Baragada · e-Admission, Odisha
          </div>
        </div>
      </div>

      {/* Candidate Document Inspection & Checklist Modal */}
      {inspectingCandidate && (
        <div className="fixed inset-0 z-60 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
              <div>
                <h3 className="text-base font-bold text-snow-50 font-outfit">
                  Physical Reporting & Document Checklist
                </h3>
                <p className="text-xs text-cobalt-100 font-mono">
                  {inspectingCandidate.name} · {inspectingCandidate.barcodeNumber}
                </p>
              </div>
              <button
                onClick={() => setInspectingCandidate(null)}
                className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-snow-200 p-3.5 rounded-xl border border-cobalt-200 font-mono text-xs">
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">1. Barcode No</span>
                  <p className="text-cobalt-950 font-bold">{inspectingCandidate.barcodeNumber}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">2. Applicant Name</span>
                  <p className="text-cobalt-950 font-semibold font-sans">{inspectingCandidate.applicantName || inspectingCandidate.name}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">
                    {isSpotConsole ? 'Waiting Rank' : '3. Admission Date'}
                  </span>
                  <p className="text-cobalt-800 font-bold tabular-nums">
                    {isSpotConsole
                      ? formatWaitingRank(inspectingCandidate)
                      : inspectingCandidate.admissionDate || inspectingCandidate.reportingDate || 'N/A'}
                  </p>
                </div>
                {isSpotConsole && (
                  <>
                    <div>
                      <span className="text-[10px] text-cobalt-600 uppercase block font-bold">Maximum Mark</span>
                      <p className="text-cobalt-950 font-bold tabular-nums">
                        {typeof inspectingCandidate.maxMarks === 'number' && inspectingCandidate.maxMarks > 0
                          ? inspectingCandidate.maxMarks
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-cobalt-600 uppercase block font-bold">Secure Mark</span>
                      <p className="text-cobalt-950 font-bold tabular-nums">
                        {typeof inspectingCandidate.marksSecured === 'number' && inspectingCandidate.marksSecured >= 0
                          ? inspectingCandidate.marksSecured
                          : '-'}
                      </p>
                    </div>
                  </>
                )}
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">4. Mark(%)</span>
                  <p className="text-cobalt-950 font-bold tabular-nums">{inspectingCandidate.percentage}%</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">
                    {isSpotConsole ? 'Social Category' : '5. Social Category'}
                  </span>
                  <p className="text-cobalt-800">{inspectingCandidate.socialCategory || inspectingCandidate.category || 'GEN'}</p>
                </div>
                {!isSpotConsole && (
                  <div>
                    <span className="text-[10px] text-cobalt-600 uppercase block font-bold">6. Selection Category</span>
                    <p className="text-cobalt-950 font-semibold">{inspectingCandidate.selectionCategory || 'UR'}</p>
                  </div>
                )}
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">7. Mobile Number</span>
                  <p className="text-cobalt-950">{inspectingCandidate.mobileNumber || inspectingCandidate.mobile}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">8. Board Name</span>
                  <p className="text-cobalt-800">{inspectingCandidate.boardName || 'CHSE, Odisha'}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">9. Stream</span>
                  <p className="text-cobalt-950 font-semibold">{inspectingCandidate.stream}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">10. Major Subject</span>
                  <p className="text-cobalt-950 font-semibold">{inspectingCandidate.majorSubject || inspectingCandidate.subject}</p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">Admission Phase & Round</span>
                  <p className="text-cobalt-800 font-semibold">
                    {formatPhaseLabel(getRecordPhase(inspectingCandidate))} · {formatRoundLabel(inspectingCandidate.roundType)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-cobalt-600 uppercase block font-bold">Email Address</span>
                  <p className="text-cobalt-800 truncate" title={inspectingCandidate.email}>{inspectingCandidate.email}</p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-cobalt-950 uppercase tracking-wider mb-2 font-mono">
                  Original Certificate Inspection Desk Checklist:
                </h4>
                <div className="space-y-2 bg-snow-200 p-3 rounded-xl border border-cobalt-200">
                  {[
                    { label: 'Original College Leaving Certificate (CLC) / Transfer Certificate (TC)', mandatory: true },
                    { label: '10th Board Certificate / Date of Birth (DOB) Proof', mandatory: true },
                    { label: 'Higher Secondary (+2 / 12th) Original Marksheet & Pass Certificate', mandatory: true },
                    { label: 'Conduct / Character Certificate from Head of Institution last attended', mandatory: true },
                    { label: 'Caste / Reservation Certificate (for SC / ST / SEBC / PH applicants)', mandatory: inspectingCandidate.category !== 'GEN' },
                    { label: 'SAMS Common Application Form (CAF) printout & 4 passport size photos', mandatory: true },
                  ].map((item, idx) => (
                    <label key={idx} className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-snow-50 transition-colors cursor-pointer">
                      <input
                        type="checkbox"
                        defaultChecked={inspectingCandidate.status === 'Reported & Verified'}
                        className="mt-0.5 accent-cobalt-700 rounded"
                      />
                      <div className="flex-1">
                        <span className="text-cobalt-950 font-medium">{item.label}</span>
                        {item.mandatory && (
                          <span className="text-[10px] ml-1.5 text-amber-800 font-mono font-bold">[Mandatory]</span>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold text-cobalt-950">Desk Remarks / Log:</span>
                <p className="bg-snow-200 border border-cobalt-200 p-2.5 rounded-xl text-cobalt-800 text-xs font-mono">
                  {inspectingCandidate.notes || 'No remarks recorded yet.'}
                </p>
              </div>

              <div className="bg-rose-50 border border-rose-300 p-3 rounded-xl space-y-2">
                <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-700" />
                  <span>Flag Defective Documents or Put on Hold:</span>
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={defectReason}
                    onChange={(e) => setDefectReason(e.target.value)}
                    className="flex-1 bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 rounded-lg px-2.5 py-2 focus:outline-none"
                  >
                    <option value="Original CLC / Transfer Certificate missing">Original CLC / Transfer Certificate missing</option>
                    <option value="Missing Original +2 Marksheet">Missing Original +2 Marksheet</option>
                    <option value="Caste / Category Certificate expired or defective">Caste / Category Certificate expired or defective</option>
                    <option value="Marks mismatch between SAMS CAF and original marksheet">Marks mismatch between SAMS CAF and original marksheet</option>
                    <option value="Discrepancy in Date of Birth">Discrepancy in Date of Birth</option>
                  </select>
                  <button
                    onClick={() => handleFlagDefective(inspectingCandidate, defectReason)}
                    className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Flag Defective
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-cobalt-200 bg-snow-200 flex items-center justify-between">
              <button
                onClick={() => setInspectingCandidate(null)}
                className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    handleMarkReported(inspectingCandidate);
                    setInspectingCandidate(null);
                  }}
                  className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4 text-cobalt-950" />
                  <span>Approve & Verify Documents</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Undo Reporting Confirmation Dialog */}
      {candidateToUndo &&
        createPortal(
          (() => {
            const isSpotUndo = isSpotConsole || isSpotRoundType(candidateToUndo.roundType);
            const activeUndoToken = isSpotUndo ? 0 : getTokenForCandidate(candidateToUndo);
            const restoredLabel =
              candidateToUndo.roundType === 'spot_round_1' || candidateToUndo.roundType === 'spot_round_2'
                ? 'Spot Eligible'
                : candidateToUndo.roundType === 'waiting_list'
                ? 'Waiting'
                : 'Selected';
            return (
              <div className="fixed inset-0 z-[9999] bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
                  <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-acid-400" />
                      <h3 className="text-sm font-bold text-snow-50 font-outfit">
                        Confirm Undo Reporting
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={isUndoing}
                      onClick={() => setCandidateToUndo(null)}
                      className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-3 text-xs text-cobalt-900">
                    <p className="text-sm font-bold text-cobalt-950 font-outfit">
                      Have you reported{' '}
                      <span>{candidateToUndo.applicantName || candidateToUndo.name}</span>{' '}
                      <span className="font-mono text-xs text-cobalt-700">({candidateToUndo.barcodeNumber})</span>{' '}
                      by mistake?
                    </p>
                    <p className="text-cobalt-800 leading-relaxed">
                      {isSpotUndo
                        ? "Please confirm to undo this student's spot reporting entry and remove them from Spot & Waiting Lists."
                        : "Please confirm to undo this student's reporting entry and remove their assigned token."}
                    </p>

                    <div className="bg-snow-200 p-3 rounded-xl border border-cobalt-200 text-[11px] font-mono space-y-1.5 text-cobalt-800">
                      <div>
                        Current Status: <span className="text-emerald-800 font-bold">{candidateToUndo.status}</span>
                      </div>
                      {!isSpotUndo && activeUndoToken > 0 && (
                        <div>
                          Assigned Daily Token:{' '}
                          <span className="text-cobalt-950 font-bold">Token #{activeUndoToken}</span>{' '}
                          <span className="text-rose-700 font-semibold">(Will be removed &amp; retired for today)</span>
                        </div>
                      )}
                      <div>
                        Reported Time: <span className="text-cobalt-950 font-semibold">{candidateToUndo.reportingTime || 'N/A'}</span>
                      </div>
                      <div className="pt-1 text-cobalt-950 font-sans font-medium leading-relaxed">
                        Status will revert to <strong>{restoredLabel}</strong>.{' '}
                        {isSpotUndo
                          ? 'This student will also be removed from Spot & Waiting Lists until reported again.'
                          : activeUndoToken > 0
                          ? `Token #${activeUndoToken} will be removed from this student and will not be assigned to any other student today. If this student reports again, a new token number will be assigned.`
                          : 'If this student reports again, a new token number will be assigned.'}
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-cobalt-200">
                      <button
                        type="button"
                        disabled={isUndoing}
                        onClick={() => setCandidateToUndo(null)}
                        className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isUndoing}
                        onClick={handleConfirmUndoReport}
                        className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
                      >
                        <span>{isUndoing ? 'Undoing...' : 'Yes, Reported by Mistake — Confirm Undo'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
};
