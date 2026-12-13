import React, { useState, useMemo } from 'react';
import { MeritRecord, VacancySeat } from '../types/admission';
import { exportCandidatesToExcel } from '../utils/excelParser';
import {
  formatPhaseLabel,
  formatRoundLabel,
  getRecordPhase,
  isSpotRoundType,
} from '../utils/phaseRoundUtils';
import {
  Search,
  Filter,
  GraduationCap,
  Download,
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
} from 'lucide-react';

interface SpotWaitingRoundsViewProps {
  records: MeritRecord[];
  vacancies?: VacancySeat[];
  canEdit?: boolean;
  onUpdateRecord?: (updated: MeritRecord) => Promise<void> | void;
  onSelectCandidate?: (candidate: MeritRecord) => void;
  onOpenAdmin: () => void;
}

type SortOption = 'rank' | 'percentage_desc' | 'name_asc' | 'honours_asc';

export const SpotWaitingRoundsView: React.FC<SpotWaitingRoundsViewProps> = ({
  records,
  vacancies = [],
  canEdit = false,
  onUpdateRecord,
}) => {
  const [selectedStream, setSelectedStream] = useState<string>('All');
  const [selectedHonours, setSelectedHonours] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('rank');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const [editingCandidate, setEditingCandidate] = useState<MeritRecord | null>(null);
  const [editPercentage, setEditPercentage] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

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

  // Available Honours subjects filtered by selected stream (combining records & vacancies)
  const honoursOptions = useMemo(() => {
    const subjectSet = new Set<string>();
    spotBaseRecords.forEach((r) => {
      if (selectedStream !== 'All' && r.stream !== selectedStream) return;
      const subj = (r.majorSubject || r.subject || '').trim();
      if (subj) subjectSet.add(subj);
    });
    vacancies.forEach((v) => {
      if (selectedStream !== 'All' && v.stream !== selectedStream) return;
      const subj = (v.subject || '').trim();
      if (subj) subjectSet.add(subj);
    });
    return Array.from(subjectSet).sort((a, b) => a.localeCompare(b));
  }, [spotBaseRecords, vacancies, selectedStream]);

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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 2000);
  };

  const openEditModal = (candidate: MeritRecord) => {
    if (!canEdit) return;
    setEditingCandidate(candidate);
    setEditError(null);
    setEditPercentage(
      typeof candidate.percentage === 'number' && !Number.isNaN(candidate.percentage)
        ? String(candidate.percentage)
        : '0'
    );
  };

  const closeEditModal = () => {
    if (isSavingEdit) return;
    setEditingCandidate(null);
    setEditPercentage('');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !editingCandidate || !onUpdateRecord) return;

    const parsedPct = parseFloat(editPercentage);
    if (Number.isNaN(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      setEditError('Mark (%) must be a valid number between 0 and 100.');
      return;
    }

    const roundedPct = Math.round(parsedPct * 100) / 100;
    const updatedRecord: MeritRecord = {
      ...editingCandidate,
      percentage: roundedPct,
      tokenNumber: 0,
      tokenDate: '',
      spotDestination: 'spot_waiting_list',
    };

    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onUpdateRecord(updatedRecord);
      const displayName = editingCandidate.applicantName || editingCandidate.name;
      setEditingCandidate(null);
      setEditPercentage('');
      setSaveSuccessMessage(
        `Updated Mark (%) to ${roundedPct.toFixed(2)}% for ${displayName} (${editingCandidate.barcodeNumber}).`
      );
      setTimeout(() => setSaveSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to update spot record mark:', err);
      setEditError('Unable to save changes right now. Please try again.');
    } finally {
      setIsSavingEdit(false);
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

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() =>
              exportCandidatesToExcel(
                filteredRecords,
                'Panchayat_College_Spot_List.xlsx',
                undefined,
                { isSpotConsole: true }
              )
            }
            className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-cobalt-950" />
            <span>Export Spot List (.xlsx)</span>
          </button>
        </div>
      </div>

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

          {/* Honours Subject Selector */}
          <div className="flex items-center gap-2 bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-1.5 text-xs text-cobalt-900">
            <GraduationCap className="w-3.5 h-3.5 text-cobalt-700 shrink-0" />
            <span className="font-bold text-cobalt-950 whitespace-nowrap">Honours:</span>
            <select
              value={selectedHonours}
              onChange={(e) => setSelectedHonours(e.target.value)}
              className="bg-transparent text-cobalt-950 font-bold focus:outline-none cursor-pointer min-w-[140px]"
              aria-label="Filter by Honours Subject"
            >
              <option value="All">All Honours Subjects</option>
              {honoursOptions.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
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
              {filteredRecords.length} of {spotBaseRecords.length} Candidates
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

      {/* Spot Candidate Table */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 font-bold">
              <tr>
                <th className="py-3 px-4 font-mono">
                  Waiting / Spot Rank
                </th>
                <th className="py-3 px-4 font-mono">Barcode Number</th>
                <th className="py-3 px-4">Candidate Details</th>
                <th className="py-3 px-4">Contact (Mobile & Email)</th>
                <th className="py-3 px-4">Stream & Honours</th>
                <th className="py-3 px-4 font-mono">Quota & %</th>
                <th className="py-3 px-4">Status & Reporting</th>
                {canEdit && <th className="py-3 px-4 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="py-12 text-center text-cobalt-700">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="w-8 h-8 text-cobalt-500" />
                      <span>
                        {hasActiveFilters
                          ? 'No Spot Reporting or Waiting List candidates match the selected Stream, Honours, or filters.'
                          : 'No candidates found in Spot Admission.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((c) => {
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
                    <td className="py-3.5 px-4 font-mono font-bold text-cobalt-950 tabular-nums">
                      {rankDisplay}
                    </td>

                    <td className="py-3.5 px-4 font-mono whitespace-nowrap">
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

                    <td className="py-3.5 px-4 whitespace-nowrap">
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
                      <div className="text-[11px] text-cobalt-700 font-mono">
                        {c.notes || 'Spot verification scheduled'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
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

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-cobalt-950">{c.majorSubject || c.subject}</div>
                      <div className="text-[11px] text-cobalt-700">{c.stream}</div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold font-mono text-cobalt-950 tabular-nums">
                        {c.percentage.toFixed(2)}%
                      </div>
                      <div className="text-[11px] text-cobalt-700 font-mono">
                        Quota: {c.socialCategory || c.category}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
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
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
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
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Mark (%) Modal (Admin & OIC Spot Reporting Only) */}
      {canEdit && editingCandidate && (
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
                  Edit Candidate Mark (%)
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
              </div>

              {/* Editable Mark (%) Input Only */}
              <div className="text-xs">
                <label
                  htmlFor="spot-edit-mark-input"
                  className="block font-bold text-cobalt-900 mb-1.5"
                >
                  Mark (%) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="spot-edit-mark-input"
                  type="number"
                  required
                  autoFocus
                  min={0}
                  max={100}
                  step="0.01"
                  value={editPercentage}
                  onChange={(e) => setEditPercentage(e.target.value)}
                  className="w-full bg-snow-200 border-2 border-cobalt-400 focus:border-cobalt-700 rounded-lg px-3.5 py-2.5 text-sm text-cobalt-950 font-mono font-bold focus:outline-none"
                />
                <p className="text-[11px] text-cobalt-700 mt-1.5">
                  Only Mark (%) can be edited. All other candidate details are locked.
                </p>
              </div>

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
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingEdit ? 'Saving...' : 'Save Mark (%)'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
