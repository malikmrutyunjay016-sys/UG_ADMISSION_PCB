import React, { useState, useMemo } from 'react';
import { MeritRecord } from '../types/admission';
import { isVerifiedForRollAllotment } from '../utils/authCredentials';
import { exportCandidatesToExcel } from '../utils/excelParser';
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
  FileCheck2,
} from 'lucide-react';

interface OicRollNumberConsoleProps {
  records: MeritRecord[];
  onUpdateRecord: (updated: MeritRecord) => Promise<void>;
  onBatchUpdateRecords?: (updated: MeritRecord[]) => Promise<void>;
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
  adminSession,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [streamFilter, setStreamFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [allottingCandidate, setAllottingCandidate] = useState<MeritRecord | null>(null);
  const [customRollNo, setCustomRollNo] = useState('');
  const [isConfirmAdmissionOnAllot, setIsConfirmAdmissionOnAllot] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isBatchAutoAllotOpen, setIsBatchAutoAllotOpen] = useState(false);

  const verifiedApplicants = useMemo(() => {
    return records.filter(isVerifiedForRollAllotment);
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
    const stream = candidate.stream;
    const yearPrefix = '26';
    let streamCode = 'BS';
    if (stream === 'Arts') streamCode = 'BA';
    else if (stream === 'Commerce') streamCode = 'BC';
    else if (stream === 'Self-Financing') streamCode = 'SF';

    const streamRecords = records.filter(
      (r) => r.stream === stream && r.rollNumber && r.rollNumber.startsWith(`${streamCode}${yearPrefix}-`)
    );

    const usedNumbers = new Set<number>();
    streamRecords.forEach((r) => {
      if (r.rollNumber) {
        const parts = r.rollNumber.split('-');
        if (parts.length === 2) {
          const n = parseInt(parts[1], 10);
          if (!isNaN(n)) usedNumbers.add(n);
        }
      }
    });

    let nextSeq = 1;
    while (usedNumbers.has(nextSeq)) {
      nextSeq++;
    }

    const nextNumStr = String(nextSeq).padStart(3, '0');
    return `${streamCode}${yearPrefix}-${nextNumStr}`;
  };

  const filteredApplicants = useMemo(() => {
    return verifiedApplicants
      .filter((r) => {
        if (streamFilter !== 'All' && r.stream !== streamFilter) return false;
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
        if (a.rollNumber && b.rollNumber) {
          return a.rollNumber.localeCompare(b.rollNumber);
        }
        if (a.rollNumber) return -1;
        if (b.rollNumber) return 1;

        const tokA = a.tokenNumber || 9999;
        const tokB = b.tokenNumber || 9999;
        if (tokA !== tokB) return tokA - tokB;

        return b.percentage - a.percentage;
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
      setNotification({ type: 'error', message: 'Please enter a valid College Roll Number.' });
      return;
    }

    const duplicate = records.find(
      (r) =>
        r.barcodeNumber !== allottingCandidate.barcodeNumber &&
        r.rollNumber &&
        r.rollNumber.toUpperCase() === rollTrimmed
    );
    if (duplicate) {
      setNotification({
        type: 'error',
        message: `Roll Number "${rollTrimmed}" is already allotted to ${duplicate.applicantName || duplicate.name} (${duplicate.barcodeNumber}).`,
      });
      return;
    }

    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name} (${adminSession.desk || 'OIC Roll No'})` : 'OIC Roll Number';

    const updated: MeritRecord = {
      ...allottingCandidate,
      rollNumber: rollTrimmed,
      rollAllottedAt: now.toISOString(),
      rollAllottedBy: officerDesc,
      status: isConfirmAdmissionOnAllot ? 'Admission Confirmed' : allottingCandidate.status,
      notes: `${allottingCandidate.notes || ''} | Roll No ${rollTrimmed} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
      updatedAt: now.toISOString(),
    };

    try {
      await onUpdateRecord(updated);
      setNotification({
        type: 'success',
        message: `College Roll No ${rollTrimmed} successfully allotted to ${allottingCandidate.applicantName || allottingCandidate.name}!`,
      });
      setAllottingCandidate(null);
      setTimeout(() => setNotification(null), 4000);
    } catch {
      setNotification({ type: 'error', message: 'Failed to save College Roll Number.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAllot = async (candidate: MeritRecord) => {
    const suggested = getSuggestedRollNo(candidate);
    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name}` : 'OIC Roll Number';

    const updated: MeritRecord = {
      ...candidate,
      rollNumber: suggested,
      rollAllottedAt: now.toISOString(),
      rollAllottedBy: officerDesc,
      status: 'Admission Confirmed',
      notes: `${candidate.notes || ''} | Roll No ${suggested} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
      updatedAt: now.toISOString(),
    };

    try {
      await onUpdateRecord(updated);
      setNotification({
        type: 'success',
        message: `Roll No ${suggested} allotted & Admission Confirmed for ${candidate.applicantName || candidate.name}.`,
      });
      setTimeout(() => setNotification(null), 4000);
    } catch {
      setNotification({ type: 'error', message: 'Failed to auto-allot roll number.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetRollNumber = async (candidate: MeritRecord) => {
    setIsSubmitting(true);
    const now = new Date();
    const officerDesc = adminSession ? `${adminSession.name}` : 'OIC Roll Number';

    const updated: MeritRecord = {
      ...candidate,
      rollNumber: undefined,
      rollAllottedAt: undefined,
      rollAllottedBy: undefined,
      status: 'Reported & Verified',
      notes: `Roll Number allotment revoked by ${officerDesc} on ${now.toLocaleDateString('en-IN')}. Returned to unallotted verified queue.`,
      updatedAt: now.toISOString(),
    };

    try {
      await onUpdateRecord(updated);
      setNotification({
        type: 'success',
        message: `Roll number for ${candidate.applicantName || candidate.name} revoked. Candidate returned to Unallotted list.`,
      });
      setTimeout(() => setNotification(null), 4000);
    } catch {
      setNotification({ type: 'error', message: 'Failed to reset roll number.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBatchAutoAllotAll = async () => {
    const unassigned = verifiedApplicants.filter((r) => !r.rollNumber);
    if (unassigned.length === 0) {
      setNotification({ type: 'error', message: 'No unassigned verified candidates found.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const streamCounters: Record<string, number> = {
        Science: 0,
        Arts: 0,
        Commerce: 0,
        'Self-Financing': 0,
      };

      ['Science', 'Arts', 'Commerce', 'Self-Financing'].forEach((st) => {
        const existing = records.filter((r) => r.stream === st && r.rollNumber);
        let maxVal = 0;
        existing.forEach((r) => {
          if (r.rollNumber) {
            const parts = r.rollNumber.split('-');
            if (parts.length === 2) {
              const num = parseInt(parts[1], 10);
              if (!isNaN(num) && num > maxVal) maxVal = num;
            }
          }
        });
        streamCounters[st] = maxVal;
      });

      const now = new Date();
      const officerDesc = adminSession ? `${adminSession.name} (${adminSession.desk || 'OIC Roll No'})` : 'OIC Roll Number';

      for (const cand of unassigned) {
        const stream = cand.stream || 'Science';
        const nextIdx = (streamCounters[stream] || 0) + 1;
        streamCounters[stream] = nextIdx;

        let streamCode = 'BS';
        if (stream === 'Arts') streamCode = 'BA';
        else if (stream === 'Commerce') streamCode = 'BC';
        else if (stream === 'Self-Financing') streamCode = 'SF';

        const rollVal = `${streamCode}26-${String(nextIdx).padStart(3, '0')}`;

        const updated: MeritRecord = {
          ...cand,
          rollNumber: rollVal,
          rollAllottedAt: now.toISOString(),
          rollAllottedBy: officerDesc,
          status: 'Admission Confirmed',
          notes: `${cand.notes || ''} | Batch Roll No ${rollVal} allotted by ${officerDesc} on ${now.toLocaleDateString('en-IN')}.`.trim(),
          updatedAt: now.toISOString(),
        };

        await onUpdateRecord(updated);
      }

      setNotification({
        type: 'success',
        message: `Successfully batch allotted roll numbers & confirmed admission for ${unassigned.length} verified candidates!`,
      });
      setIsBatchAutoAllotOpen(false);
      setTimeout(() => setNotification(null), 5000);
    } catch {
      setNotification({ type: 'error', message: 'Failed to complete batch roll number allotment.' });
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

      {/* Info Notice */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-cobalt-900 shadow-md">
        <FileCheck2 className="w-4 h-4 text-cobalt-600 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-cobalt-950">Official SAMS Admission Flow Pipeline:</span>
          <p className="text-cobalt-800 text-[11px] leading-relaxed">
            Candidates who have been scrutinised and marked <strong className="text-emerald-800 font-mono">Verified</strong> by Verification Officers are automatically transferred to this console for College Roll Number Allotment and Admission Confirmation.
          </p>
        </div>
      </div>

      {/* Action Notification Toast */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs shadow-md ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <X className="w-4 h-4 text-rose-600 shrink-0" />
            )}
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
              <option value="All">All Streams</option>
              <option value="Science">Science (BS26)</option>
              <option value="Arts">Arts (BA26)</option>
              <option value="Commerce">Commerce (BC26)</option>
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

          {stats.unassigned > 0 && (
            <button
              onClick={() => setIsBatchAutoAllotOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              title="Automatically assign sequential roll numbers to all pending verified applicants"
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
                        allottingCandidate?.barcodeNumber === candidate.barcodeNumber ? 'bg-cobalt-50' : ''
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
                        <div className="font-semibold text-cobalt-950 font-sans text-xs">
                          {candidate.applicantName || candidate.name}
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
                        <div className="text-[10px] text-cobalt-700 font-sans">
                          {candidate.boardName || 'CHSE, Odisha'}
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
                                onClick={() => handleResetRollNumber(candidate)}
                                disabled={isSubmitting}
                                className="p-1.5 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-rose-600 hover:to-rose-700 text-snow-50 rounded-lg transition-colors cursor-pointer"
                                title="Revoke assigned roll number and return to unallotted queue"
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
                This will assign unique sequential roll numbers (e.g.{' '}
                <span className="text-cobalt-950 font-mono font-bold">BS26-001</span>,{' '}
                <span className="text-cobalt-950 font-mono font-bold">BA26-001</span>) to all{' '}
                <strong className="text-cobalt-950 font-mono">{stats.unassigned}</strong> verified applicants currently awaiting roll allotment and mark their admissions as confirmed.
              </p>
            </div>

            <div className="p-3 bg-snow-200 border border-cobalt-200 rounded-xl space-y-1 text-xs font-mono text-cobalt-900">
              <div className="flex justify-between">
                <span>Science Stream Prefix:</span>
                <span className="text-cobalt-950 font-bold">BS26-XXX</span>
              </div>
              <div className="flex justify-between">
                <span>Arts Stream Prefix:</span>
                <span className="text-cobalt-950 font-bold">BA26-XXX</span>
              </div>
              <div className="flex justify-between">
                <span>Commerce Stream Prefix:</span>
                <span className="text-cobalt-950 font-bold">BC26-XXX</span>
              </div>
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
    </div>
  );
};
