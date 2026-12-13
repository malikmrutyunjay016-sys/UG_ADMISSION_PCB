import React, { useState, useMemo } from 'react';
import { MeritRecord, StreamType, RoundType, PhaseType } from '../types/admission';
import { exportCandidatesToExcel } from '../utils/excelParser';
import { buildTokenMap, getStandardDateKey, getRecordTimestamp, getTokenForCandidate } from '../utils/tokenManager';
import {
  ADMISSION_PHASES,
  SELECTION_ROUNDS,
  getRecordPhase,
  isSelectionRoundType,
} from '../utils/phaseRoundUtils';
import {
  Search,
  Download,
  Filter,
  Copy,
  Check,
  GraduationCap,
  Calendar,
  Clock,
  Phone,
  UserCheck,
  Ticket,
} from 'lucide-react';

interface SelectionRoundsViewProps {
  records: MeritRecord[];
  onSelectCandidate: (candidate: MeritRecord) => void;
  onOpenAdmin: () => void;
}

const cleanApplicantName = (name?: string) => {
  if (!name) return 'Student Candidate';
  if (name.includes('@')) {
    const username = name.split('@')[0];
    return username
      .replace(/[._+-]+/g, ' ')
      .trim()
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }
  return name;
};

export const SelectionRoundsView: React.FC<SelectionRoundsViewProps> = ({
  records,
}) => {
  const [selectedPhase, setSelectedPhase] = useState<PhaseType | 'All'>('All');
  const [selectedRound, setSelectedRound] = useState<RoundType | 'All'>('All');
  const [selectedStream, setSelectedStream] = useState<StreamType | 'All'>('All');
  const [selectedDate, setSelectedDate] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);

  const matchesPhaseAndRound = (r: MeritRecord) => {
    if (!isSelectionRoundType(r.roundType)) return false;
    if (selectedPhase !== 'All' && getRecordPhase(r) !== selectedPhase) return false;
    if (selectedRound !== 'All' && r.roundType !== selectedRound) return false;
    return true;
  };

  const tokenMap = useMemo(() => {
    return buildTokenMap(records, selectedRound === 'All' ? undefined : selectedRound);
  }, [records, selectedRound]);

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    records.forEach((r) => {
      if (matchesPhaseAndRound(r) && r.status === 'Reported') {
        const dKey = getStandardDateKey(r);
        if (dKey) dates.add(dKey);
      }
    });
    return Array.from(dates).sort().reverse();
  }, [records, selectedPhase, selectedRound]);

  const matchesSearch = (r: MeritRecord) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const matchesBarcode = r.barcodeNumber.toLowerCase().includes(q);
    const matchesName = (r.applicantName || r.name || '').toLowerCase().includes(q);
    const matchesMobile = (r.mobileNumber || r.mobile || '').toLowerCase().includes(q);
    const matchesEmail = (r.email || '').toLowerCase().includes(q);
    const matchesSubject = (r.majorSubject || r.subject || '').toLowerCase().includes(q);
    const tokenVal = getTokenForCandidate(r, tokenMap);
    const matchesToken =
      tokenVal > 0
        ? `token #${tokenVal}`.includes(q) ||
          `token ${tokenVal}`.includes(q) ||
          `#${tokenVal}` === q ||
          String(tokenVal) === q
        : false;
    return matchesBarcode || matchesName || matchesMobile || matchesEmail || matchesSubject || matchesToken;
  };

  const filteredRecords = useMemo(() => {
    const list = records.filter((r) => {
      if (!matchesPhaseAndRound(r)) return false;
      if (r.status !== 'Reported') return false;
      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;

      if (selectedDate !== 'All') {
        const dKey = getStandardDateKey(r);
        if (dKey !== selectedDate) return false;
      }

      return matchesSearch(r);
    });

    return [...list].sort((a, b) => {
      const tokenA = getTokenForCandidate(a, tokenMap) || 999999;
      const tokenB = getTokenForCandidate(b, tokenMap) || 999999;
      if (tokenA !== tokenB) return tokenA - tokenB;

      const dayA = getStandardDateKey(a);
      const dayB = getStandardDateKey(b);
      if (dayA !== dayB) return dayA.localeCompare(dayB);

      const timeA = getRecordTimestamp(a);
      const timeB = getRecordTimestamp(b);
      if (timeA !== timeB) return timeA - timeB;

      return (a.barcodeNumber || a.id).localeCompare(b.barcodeNumber || b.id);
    });
  }, [records, selectedPhase, selectedRound, selectedStream, selectedDate, searchQuery, tokenMap]);

  const verifiedCompletedRecords = useMemo(() => {
    const list = records.filter((r) => {
      if (!matchesPhaseAndRound(r)) return false;
      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;
      if (selectedDate !== 'All') {
        const dKey = getStandardDateKey(r);
        if (dKey !== selectedDate) return false;
      }
      return r.status === 'Reported & Verified';
    });

    return [...list].sort((a, b) => {
      const tokenA = getTokenForCandidate(a, tokenMap) || 999999;
      const tokenB = getTokenForCandidate(b, tokenMap) || 999999;
      if (tokenA !== tokenB) return tokenA - tokenB;

      const dayA = getStandardDateKey(a);
      const dayB = getStandardDateKey(b);
      if (dayA !== dayB) return dayA.localeCompare(dayB);

      const timeA = getRecordTimestamp(a);
      const timeB = getRecordTimestamp(b);
      if (timeA !== timeB) return timeA - timeB;

      return (a.barcodeNumber || a.id).localeCompare(b.barcodeNumber || b.id);
    });
  }, [records, selectedPhase, selectedRound, selectedStream, selectedDate, tokenMap]);

  const admissionCompletedRecords = useMemo(() => {
    const list = records.filter((r) => {
      if (!matchesPhaseAndRound(r)) return false;
      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;
      if (selectedDate !== 'All') {
        const dKey = getStandardDateKey(r);
        if (dKey !== selectedDate) return false;
      }
      return Boolean(r.rollNumber) || r.status === 'Admission Confirmed';
    });

    return [...list].sort((a, b) => {
      const rollA = (a.rollNumber || '').trim();
      const rollB = (b.rollNumber || '').trim();

      if (rollA && rollB) {
        const cmp = rollA.localeCompare(rollB, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return cmp;
      } else if (rollA) {
        return -1;
      } else if (rollB) {
        return 1;
      }

      const tokenA = getTokenForCandidate(a, tokenMap) || 999999;
      const tokenB = getTokenForCandidate(b, tokenMap) || 999999;
      if (tokenA !== tokenB) return tokenA - tokenB;

      return (a.barcodeNumber || a.id).localeCompare(b.barcodeNumber || b.id);
    });
  }, [records, selectedPhase, selectedRound, selectedStream, selectedDate, tokenMap]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Header and Controls (On Cobalt Blue Canvas) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-cobalt-500/40">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-acid-300">
            Merit List Archive & Reporting Status
          </div>
          <h2 className="text-2xl font-bold text-snow-50 font-outfit mt-0.5">
            Selection Rounds &amp; Status (Phase I, II &amp; III)
          </h2>
          <p className="text-xs text-cobalt-100 mt-1">
            Displaying provisionally selected students (Round I, II &amp; III), reported applicants queue, verification completed, and final admission logs across Phases I–III.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() =>
              exportCandidatesToExcel(
                filteredRecords,
                `Panchayat_College_${selectedPhase}_${selectedRound}_Selection_Status.xlsx`,
                tokenMap
              )
            }
            className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-cobalt-950" />
            <span>Export Selection List (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filters and Search Bar (Snow White Card) */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Phase Selector Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-snow-200 rounded-lg border border-cobalt-200 flex-wrap">
              <button
                onClick={() => setSelectedPhase('All')}
                className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedPhase === 'All'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                }`}
              >
                All Phases
              </button>
              {ADMISSION_PHASES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPhase(p.id)}
                  className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedPhase === p.id
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Round Selector Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-snow-200 rounded-lg border border-cobalt-200 flex-wrap">
              <button
                onClick={() => setSelectedRound('All')}
                className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedRound === 'All'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                }`}
              >
                All Rounds
              </button>
              {SELECTION_ROUNDS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRound(r.id)}
                  className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedRound === r.id
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                  }`}
                >
                  {r.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Date Filter */}
            <div className="flex items-center gap-1.5 bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-1.5 text-xs text-cobalt-900">
              <Calendar className="w-3.5 h-3.5 text-cobalt-600" />
              <span className="font-semibold">Date:</span>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-cobalt-950 font-bold focus:outline-none cursor-pointer"
              >
                <option value="All">All Dates</option>
                {availableDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Stream Selector */}
            <div className="flex items-center gap-1.5 text-xs text-cobalt-900 flex-wrap">
              <Filter className="w-3.5 h-3.5 text-cobalt-600" />
              <span className="font-semibold">Stream:</span>
              {(['All', 'Science', 'Arts', 'Commerce'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setSelectedStream(s)}
                  className={`px-2.5 py-1 rounded-md text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedStream === s
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search Input Filter */}
        <div className="relative">
          <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter Reported Candidates by Token, Barcode, Name, or Mobile..."
            className="w-full bg-snow-200 border border-cobalt-200 rounded-lg pl-9 pr-16 py-2 text-xs text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 1. Candidates Data Table */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-cobalt-500/30 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <UserCheck className="w-4 h-4 text-acid-400" />
            <h3 className="text-sm font-bold text-snow-50 font-outfit">
              Reported Applicants Queue ({filteredRecords.length})
            </h3>
            {selectedDate !== 'All' && (
              <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-acid-400 text-cobalt-950 font-bold">
                Date: {selectedDate}
              </span>
            )}
          </div>
          <span className="text-xs text-cobalt-100 font-mono">Sorted by Token No</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-snow-200 text-cobalt-900 font-bold border-b border-cobalt-200 text-[11px] whitespace-nowrap">
              <tr>
                <th className="py-3 px-3 font-mono">Sl No</th>
                <th className="py-3 px-3 font-mono">1. Barcode No</th>
                <th className="py-3 px-3">2. Applicant Name</th>
                <th className="py-3 px-3 font-mono text-center">Token No</th>
                <th className="py-3 px-3 font-mono">Reporting Date & Time</th>
                <th className="py-3 px-3 font-mono">4. Mark(%)</th>
                <th className="py-3 px-3 font-mono">5 & 6. Social / Selection</th>
                <th className="py-3 px-3 font-mono">7. Mobile Number</th>
                <th className="py-3 px-3">8. Board Name</th>
                <th className="py-3 px-3">9 & 10. Stream / Major Subject</th>
                <th className="py-3 px-3">Current Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cobalt-100 text-cobalt-900 text-xs">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-cobalt-700">
                    <div className="flex flex-col items-center gap-2">
                      <GraduationCap className="w-8 h-8 text-cobalt-500" />
                      <span>No reported candidates found for the selected date or filter criteria.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors group">
                    <td className="py-3 px-3 font-mono font-bold text-cobalt-950 tabular-nums">
                      #{idx + 1}
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap">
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

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-cobalt-950">
                        {cleanApplicantName(c.applicantName || c.name)}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-gradient-to-r from-acid-300 to-acid-400 text-cobalt-950 border border-acid-500 tabular-nums">
                        <Ticket className="w-3.5 h-3.5 text-cobalt-950" />
                        <span>Token #{getTokenForCandidate(c, tokenMap)}</span>
                      </span>
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap text-cobalt-800 text-[11px]">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-cobalt-600" />
                          <span>{c.reportingDate || '-'}</span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3 text-cobalt-600" />
                          <span>{c.reportingTime || '-'}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap font-bold text-cobalt-950 tabular-nums">
                      {c.percentage.toFixed(2)}%
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 mr-1" title="Social Category">
                        {c.socialCategory || c.category || 'GEN'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-semibold" title="Selection Category">
                        {c.selectionCategory || 'UR'}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-mono whitespace-nowrap">
                      <a href={`tel:${c.mobileNumber || c.mobile}`} className="text-cobalt-800 hover:text-cobalt-950 flex items-center gap-1 text-[11px]">
                        <Phone className="w-3 h-3 text-cobalt-600" />
                        <span>{c.mobileNumber || c.mobile}</span>
                      </a>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap text-cobalt-800 text-[11px]">
                      {c.boardName || 'CHSE, Odisha'}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-cobalt-950">{c.majorSubject || c.subject}</div>
                      <div className="text-[11px] text-cobalt-700">{c.stream}</div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          c.status === 'Reported'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                            : 'bg-snow-200 text-cobalt-900 border border-cobalt-200'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Verification Completed Box */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-cobalt-500/30 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-snow-50 font-outfit">
                  Verification Completed
                </h3>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold font-mono bg-acid-400 text-cobalt-950 tabular-nums">
                  {verifiedCompletedRecords.length}
                </span>
              </div>
              <p className="text-[11px] text-cobalt-100">
                Candidates whose documents have been verified and approved in the Verification Officer Console
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-cobalt-100 font-mono">Sorted by Token No</span>
            {selectedDate !== 'All' && (
              <span className="px-2.5 py-1 rounded-md text-xs font-mono bg-snow-50 text-cobalt-950 font-bold">
                Date: {selectedDate}
              </span>
            )}
          </div>
        </div>

        {verifiedCompletedRecords.length === 0 ? (
          <div className="p-8 text-center text-cobalt-700 text-xs">
            No verification completed records found for the selected date or stream.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-snow-200 text-cobalt-900 font-bold border-b border-cobalt-200 text-[11px] whitespace-nowrap">
                <tr>
                  <th className="py-2.5 px-3 font-mono">Sl No</th>
                  <th className="py-2.5 px-3 font-mono">Barcode No</th>
                  <th className="py-2.5 px-3">Applicant Name</th>
                  <th className="py-2.5 px-3 font-mono text-center">Token No</th>
                  <th className="py-2.5 px-3 font-mono">Mark(%)</th>
                  <th className="py-2.5 px-3">Stream & Major Subject</th>
                  <th className="py-2.5 px-3">Verification Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cobalt-100 text-cobalt-900 text-xs">
                {verifiedCompletedRecords.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-cobalt-950 tabular-nums">#{idx + 1}</td>
                    <td className="py-2.5 px-3 font-mono text-cobalt-950 font-semibold">{c.barcodeNumber}</td>
                    <td className="py-2.5 px-3 font-semibold text-cobalt-950">{cleanApplicantName(c.applicantName || c.name)}</td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 tabular-nums">
                        #{getTokenForCandidate(c, tokenMap)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cobalt-950 font-bold tabular-nums">{c.percentage.toFixed(2)}%</td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-cobalt-950">{c.stream}</span>
                      <span className="text-cobalt-400 mx-1">·</span>
                      <span className="text-cobalt-800">{c.majorSubject || c.subject}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-emerald-800 font-medium max-w-[280px] truncate" title={c.notes}>
                      {c.notes || 'Documents verified & approved'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Admission Completed Box */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-cobalt-500/30 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-snow-50 font-outfit">
                  Admission Completed
                </h3>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold font-mono bg-acid-400 text-cobalt-950 tabular-nums">
                  {admissionCompletedRecords.length}
                </span>
              </div>
              <p className="text-[11px] text-cobalt-100">
                Candidates who have been assigned a College Roll Number and whose admission is confirmed in the OIC Roll Number Console
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-cobalt-100 font-mono">Sorted by Roll No</span>
            {selectedDate !== 'All' && (
              <span className="px-2.5 py-1 rounded-md text-xs font-mono bg-snow-50 text-cobalt-950 font-bold">
                Date: {selectedDate}
              </span>
            )}
          </div>
        </div>

        {admissionCompletedRecords.length === 0 ? (
          <div className="p-8 text-center text-cobalt-700 text-xs">
            No admission completed records found for the selected date or stream.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-snow-200 text-cobalt-900 font-bold border-b border-cobalt-200 text-[11px] whitespace-nowrap">
                <tr>
                  <th className="py-2.5 px-3 font-mono">Sl No</th>
                  <th className="py-2.5 px-3 font-mono">College Roll No</th>
                  <th className="py-2.5 px-3 font-mono">Barcode No</th>
                  <th className="py-2.5 px-3">Applicant Name</th>
                  <th className="py-2.5 px-3 font-mono text-center">Token No</th>
                  <th className="py-2.5 px-3 font-mono">Mark(%)</th>
                  <th className="py-2.5 px-3">Stream & Major Subject</th>
                  <th className="py-2.5 px-3">Allotted By & Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cobalt-100 text-cobalt-900 text-xs">
                {admissionCompletedRecords.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-cobalt-950 tabular-nums">#{idx + 1}</td>
                    <td className="py-2.5 px-3 font-mono font-bold">
                      <span className="px-2.5 py-1 rounded-md bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50">
                        {c.rollNumber || 'ASSIGNED'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cobalt-900">{c.barcodeNumber}</td>
                    <td className="py-2.5 px-3 font-semibold text-cobalt-950">{cleanApplicantName(c.applicantName || c.name)}</td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-snow-200 text-cobalt-950 border border-cobalt-200 tabular-nums">
                        #{getTokenForCandidate(c, tokenMap)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cobalt-950 font-bold tabular-nums">{c.percentage.toFixed(2)}%</td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-cobalt-950">{c.stream}</span>
                      <span className="text-cobalt-400 mx-1">·</span>
                      <span className="text-cobalt-800">{c.majorSubject || c.subject}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-cobalt-800 font-mono">
                      <div className="font-semibold text-cobalt-950">{c.rollAllottedBy || 'OIC Roll Number'}</div>
                      <div className="text-[10px] text-cobalt-700">
                        {c.rollAllottedAt ? new Date(c.rollAllottedAt).toLocaleDateString('en-IN') : 'Confirmed'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
