import React, { useState, useMemo } from 'react';
import { MeritRecord, VacancySeat } from '../types/admission';
import { exportCandidatesToExcel } from '../utils/excelParser';
import {
  Search,
  Download,
  Sparkles,
  Clock,
  Calendar,
  Copy,
  Check,
  ExternalLink,
  Layers,
  Phone,
  Mail,
  AlertCircle,
} from 'lucide-react';

interface SpotWaitingRoundsViewProps {
  records: MeritRecord[];
  vacancies: VacancySeat[];
  onSelectCandidate: (candidate: MeritRecord) => void;
  onOpenAdmin: () => void;
}

export const SpotWaitingRoundsView: React.FC<SpotWaitingRoundsViewProps> = ({
  records,
  vacancies,
  onSelectCandidate,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'spot' | 'waiting'>('spot');
  const [selectedStream, setSelectedStream] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (activeSubTab === 'spot') {
        if (!r.roundType.includes('spot')) return false;
      } else {
        if (!r.roundType.includes('waiting')) return false;
      }

      if (selectedStream !== 'All' && r.stream !== selectedStream) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          r.barcodeNumber.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.mobile.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, activeSubTab, selectedStream, searchQuery]);

  const totalVacancies = useMemo(() => {
    return vacancies.reduce((acc, curr) => acc + curr.vacantSeats, 0);
  }, [vacancies]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-cobalt-500/40">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-acid-300">
            Phase-III Vacancy Allocations
          </div>
          <h2 className="text-2xl font-bold text-snow-50 font-outfit mt-0.5">
            Spot Admission & Waiting List Round
          </h2>
          <p className="text-xs text-cobalt-100 mt-1">
            Real-time seat vacancy matrix and merit waitlist for left-over seats after Phase-I & II admissions at Panchayat College, Baragada.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => exportCandidatesToExcel(filteredRecords, `Panchayat_College_${activeSubTab}_List.xlsx`)}
            className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-xs font-bold text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-cobalt-950" />
            <span>Export {activeSubTab === 'spot' ? 'Spot' : 'Waiting'} List (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Vacant Seat Matrix Notice Banner */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0 shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-cobalt-950 font-outfit">
              Live Vacant Seats Available:{' '}
              <span className="text-cobalt-700 font-mono text-base font-extrabold tabular-nums">{totalVacancies} Seats</span>
            </h3>
            <p className="text-xs text-cobalt-800 mt-0.5">
              Spot registration is open for eligible candidates on merit basis. Physical presence at college verification counter is required on scheduled dates.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 px-3 py-1.5 rounded-lg shrink-0 font-semibold">
          <Clock className="w-3.5 h-3.5 text-acid-400" />
          <span>Spot Window: 12-Nov to 14-Nov 2026</span>
        </div>
      </div>

      {/* Live Subject Vacancy Grid */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 space-y-3 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-wider text-cobalt-800 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-cobalt-600" />
            <span>Honours Subject Vacancy Breakdown</span>
          </div>
          <span className="text-[11px] text-cobalt-600 font-medium">Updated in real time</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {vacancies.slice(0, 6).map((v) => (
            <div key={v.subject} className="bg-snow-200 border border-cobalt-200 rounded-lg p-2.5">
              <div className="text-[11px] font-bold text-cobalt-950 truncate">{v.subject}</div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-xs text-cobalt-700 font-mono">{v.stream}</span>
                <span className="text-sm font-extrabold font-mono text-cobalt-700 tabular-nums">
                  {v.vacantSeats} vacant
                </span>
              </div>
              <div className="text-[10px] text-cobalt-700 mt-1 font-mono tabular-nums">
                Cutoff: {v.cutoffPercentage}%
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-tab Navigation and Search */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-4 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Sub-tab toggle */}
          <div className="flex items-center gap-1.5 p-1 bg-snow-200 rounded-lg border border-cobalt-200">
            <button
              onClick={() => setActiveSubTab('spot')}
              className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'spot'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
              }`}
            >
              Spot Selection List
            </button>
            <button
              onClick={() => setActiveSubTab('waiting')}
              className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'waiting'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
              }`}
            >
              Waiting Queue (Position-wise)
            </button>
          </div>

          {/* Stream Filter */}
          <div className="flex items-center gap-1.5 text-xs text-cobalt-900 flex-wrap">
            <span className="font-semibold">Stream:</span>
            {['All', 'Science', 'Arts', 'Commerce'].map((s) => (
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

        {/* Search Input Filter */}
        <div className="relative">
          <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Spot/Waitlist by Barcode Number, Name, Mobile, Email, or Subject..."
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

      {/* Spot / Waiting Candidate Table */}
      <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 font-bold">
              <tr>
                <th className="py-3 px-4 font-mono">
                  {activeSubTab === 'waiting' ? 'Wait Pos.' : 'Spot Rank'}
                </th>
                <th className="py-3 px-4 font-mono">Barcode Number</th>
                <th className="py-3 px-4">Candidate Details</th>
                <th className="py-3 px-4">Contact (Mobile & Email)</th>
                <th className="py-3 px-4">Stream & Honours</th>
                <th className="py-3 px-4 font-mono">Quota & %</th>
                <th className="py-3 px-4">Status & Reporting</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-cobalt-700">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="w-8 h-8 text-cobalt-500" />
                      <span>
                        No candidates found in {activeSubTab === 'spot' ? 'Spot Admission' : 'Waiting List'} matching the filter.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((c) => (
                  <tr key={c.id} className="hover:bg-cobalt-50/70 transition-colors group">
                    <td className="py-3.5 px-4 font-mono font-bold text-cobalt-950 tabular-nums">
                      {activeSubTab === 'waiting' ? `WL-#${c.rank}` : `Spot-#${c.rank}`}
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
                      <div className="font-semibold text-cobalt-950">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-cobalt-700 font-mono">
                        {c.notes || 'Spot verification scheduled'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-0.5 text-[11px]">
                        <span className="flex items-center gap-1 text-cobalt-900 font-mono">
                          <Phone className="w-3 h-3 text-cobalt-600" />
                          {c.mobile}
                        </span>
                        <span className="flex items-center gap-1 text-cobalt-700 truncate max-w-[180px]">
                          <Mail className="w-3 h-3 text-cobalt-600" />
                          {c.email}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-cobalt-950">{c.subject}</div>
                      <div className="text-[11px] text-cobalt-700">{c.stream}</div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold font-mono text-cobalt-950 tabular-nums">
                        {c.percentage.toFixed(2)}%
                      </div>
                      <div className="text-[11px] text-cobalt-700 font-mono">
                        Quota: {c.category}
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

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => onSelectCandidate(c)}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-acid-400 hover:to-acid-500 hover:text-cobalt-950 text-snow-50 transition-all inline-flex items-center gap-1 ml-auto whitespace-nowrap cursor-pointer shadow-sm"
                      >
                        <span>View / Upload</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
