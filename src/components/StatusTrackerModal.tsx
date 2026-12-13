import React, { useState, useEffect } from 'react';
import { MeritRecord, DocumentItem } from '../types/admission';
import { User } from '../firebase';
import { getTokenForCandidate } from '../utils/tokenManager';
import { computeStudentMilestones, formatMilestoneTimestamp } from '../utils/milestoneManager';
import {
  X,
  Search,
  Calendar,
  Phone,
  Mail,
  FileCheck,
  AlertCircle,
  Check,
} from 'lucide-react';

interface StatusTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: MeritRecord[];
  currentUser: User | null;
  initialQuery?: string;
  onUpdateApplicationDoc?: (barcode: string, docKey: string, docItem: DocumentItem) => Promise<void>;
}

const findMatchingCandidates = (list: MeritRecord[], rawQuery: string): MeritRecord[] => {
  const q = rawQuery.toLowerCase().trim();
  if (!q) return [];

  // Exact SAMS barcode match takes priority if uniquely matched
  const exactBarcodeMatches = list.filter(
    (r) => (r.barcodeNumber || '').toLowerCase().trim() === q
  );
  if (exactBarcodeMatches.length > 0) {
    return exactBarcodeMatches;
  }

  return list.filter((r) => {
    const name = (r.applicantName || r.name || '').toLowerCase();
    const mobile = (r.mobileNumber || r.mobile || '').toLowerCase();
    const email = (r.email || '').toLowerCase();
    return name.includes(q) || mobile.includes(q) || email.includes(q);
  });
};

export const StatusTrackerModal: React.FC<StatusTrackerModalProps> = ({
  isOpen,
  onClose,
  records,
  initialQuery = '',
}) => {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [hasSearched, setHasSearched] = useState(Boolean(initialQuery.trim()));
  const [matchCount, setMatchCount] = useState<number>(() =>
    initialQuery.trim() ? findMatchingCandidates(records, initialQuery).length : 0
  );
  const [selectedCandidate, setSelectedCandidate] = useState<MeritRecord | null>(() => {
    if (initialQuery.trim()) {
      const matches = findMatchingCandidates(records, initialQuery);
      return matches.length === 1 ? matches[0] : null;
    }
    return null;
  });

  useEffect(() => {
    if (records.length === 0) {
      setSelectedCandidate(null);
      if (hasSearched) setMatchCount(0);
      return;
    }
    setSelectedCandidate((prev) => {
      if (!prev) return null;
      const match =
        records.find((r) => r.id === prev.id) ||
        records.find(
          (r) =>
            Boolean(r.barcodeNumber) &&
            Boolean(prev.barcodeNumber) &&
            r.barcodeNumber.toLowerCase() === prev.barcodeNumber.toLowerCase()
        );
      return match || null;
    });
  }, [records, hasSearched]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuery.trim()) {
      setSearchQuery(initialQuery);
      setHasSearched(true);
      const matches = findMatchingCandidates(records, initialQuery);
      setMatchCount(matches.length);
      setSelectedCandidate(matches.length === 1 ? matches[0] : null);
    } else {
      setSearchQuery('');
      setHasSearched(false);
      setMatchCount(0);
      setSelectedCandidate(null);
    }
  }, [isOpen, initialQuery, records]);

  if (!isOpen) return null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setHasSearched(false);
      setMatchCount(0);
      setSelectedCandidate(null);
      return;
    }
    setHasSearched(true);
    const matches = findMatchingCandidates(records, trimmed);
    setMatchCount(matches.length);
    setSelectedCandidate(matches.length === 1 ? matches[0] : null);
  };

  const candidate = selectedCandidate;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Header (Cobalt Blue Gradient) */}
        <div className="p-5 border-b border-cobalt-700 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 border border-acid-300 flex items-center justify-center text-cobalt-950 shadow-sm">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-snow-50 font-outfit">
                Student Admission Dossier & Document Verification
              </h2>
              <p className="text-xs text-cobalt-100">
                Panchayat College, Baragada · SAMS Odisha UG e-Admission 2026-27
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 bg-cobalt-900/70 hover:bg-cobalt-900 border border-cobalt-400/40 text-snow-50 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 text-snow-50" />
          </button>
        </div>

        {/* Search Bar at top (Snow White Strip) */}
        <div className="p-4 bg-snow-200 border-b border-cobalt-200">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-cobalt-600 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter SAMS Barcode Number (e.g. 26D109482), Student Name, or Mobile..."
                className="w-full bg-snow-50 border border-cobalt-200 rounded-xl pl-9 pr-4 py-2 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all shadow-sm shrink-0 whitespace-nowrap cursor-pointer"
            >
              Lookup Dossier
            </button>
          </form>
        </div>

        {/* Content Body (Snow White) */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {!candidate ? (
            <div className="text-center py-12 text-cobalt-700 space-y-2">
              {hasSearched && matchCount > 1 ? (
                <>
                  <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
                  <p className="text-base font-bold text-cobalt-950 font-outfit">
                    Enter full details
                  </p>
                  <p className="text-xs text-cobalt-700 max-w-md mx-auto">
                    Multiple matching students were found for &quot;{searchQuery}&quot;. Please enter your full SAMS Barcode Number, full Student Name, or 10-digit Mobile Number to view your status.
                  </p>
                </>
              ) : hasSearched ? (
                <>
                  <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
                  <p className="text-base font-bold text-cobalt-950 font-outfit">
                    No match found
                  </p>
                  <p className="text-xs text-cobalt-700 max-w-md mx-auto">
                    No student record matched &quot;{searchQuery}&quot;. Please check your SAMS CAF Barcode number, Student Name, or Mobile Number and try again.
                  </p>
                </>
              ) : (
                <>
                  <Search className="w-10 h-10 text-cobalt-500 mx-auto" />
                  <p className="text-sm font-bold text-cobalt-950 font-outfit">
                    Enter your admission details to track status
                  </p>
                  <p className="text-xs text-cobalt-700 max-w-md mx-auto">
                    Enter your SAMS CAF Barcode number, Student Name, or Mobile Number above and click Lookup Dossier.
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Candidate Quick Info Card */}
              <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cobalt-200">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-bold text-cobalt-950 font-outfit">
                        {candidate.applicantName || candidate.name}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-snow-50 border border-cobalt-300 text-cobalt-900 font-mono text-xs font-bold">
                        {candidate.barcodeNumber}
                      </span>
                      {getTokenForCandidate(candidate) > 0 && (
                        <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-acid-400 to-acid-500 border border-acid-600 text-cobalt-950 font-mono text-xs font-bold">
                          Token #{getTokenForCandidate(candidate)}
                        </span>
                      )}
                      {candidate.rollNumber && (
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-400 text-emerald-900 font-mono text-xs font-bold">
                          Roll No: {candidate.rollNumber}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-cobalt-800 mt-1 flex flex-wrap items-center gap-2">
                      <span>
                        Stream: <strong className="text-cobalt-950">{candidate.stream}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Honours: <strong className="text-cobalt-950">{candidate.majorSubject || candidate.subject}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Quota: <strong className="text-cobalt-950">{candidate.socialCategory || candidate.category}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        +2 Score: <strong className="text-cobalt-950 font-mono tabular-nums">{candidate.percentage}%</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-start sm:items-end">
                    <span className="text-[10px] text-cobalt-700 uppercase font-mono font-bold">Admission Status</span>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-bold mt-1 ${
                        candidate.status === 'Admission Confirmed'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : candidate.status === 'Reported & Verified'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : candidate.status === 'Selected' || candidate.status === 'Spot Eligible'
                          ? 'bg-snow-50 text-cobalt-900 border border-cobalt-300'
                          : candidate.status === 'Rejected'
                          ? 'bg-rose-50 text-rose-800 border border-rose-300'
                          : 'bg-amber-50 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {candidate.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 text-xs text-cobalt-900">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-cobalt-600" />
                    <span className="font-mono font-semibold">{candidate.mobileNumber || candidate.mobile}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-cobalt-600" />
                    <span className="truncate">{candidate.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-cobalt-600" />
                    <span className="font-medium">
                      Report: {candidate.reportingDate || candidate.admissionDate || 'As Scheduled'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Status Step Tracker */}
              {(() => {
                const milestones = computeStudentMilestones(candidate);
                const milestoneSteps = [
                  { num: '01', title: '01. Provisional Selection', data: milestones.provisionalSelection },
                  { num: '02', title: '02. Report at College', data: milestones.reportAtCollege },
                  { num: '03', title: '03. Physical Document Verification', data: milestones.physicalDocumentVerification },
                  { num: '04', title: '04. Final Roll Number Allocation', data: milestones.finalRollNumberAllocation },
                ];
                const completedCount = milestoneSteps.filter((m) => m.data.completed).length;

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                        e-Admission Milestones
                      </div>
                      <span className="text-[11px] font-mono font-bold text-cobalt-900 bg-snow-200 border border-cobalt-200 px-2.5 py-0.5 rounded-md">
                        {completedCount} of 4 Completed
                      </span>
                    </div>

                    <div className="relative border-l-2 border-cobalt-300 ml-4 space-y-6 pl-6 py-2">
                      {milestoneSteps.map((step) => {
                        const isCompleted = step.data.completed;
                        const isRejected = step.data.status === 'Rejected';
                        const isHold = step.data.status === 'Hold';
                        const formattedDate = formatMilestoneTimestamp(step.data.completedAt);

                        return (
                          <div key={step.num} className="relative group">
                            <span
                              className={`absolute -left-[33px] top-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                isCompleted
                                  ? 'bg-gradient-to-br from-acid-400 to-acid-500 border-cobalt-700 text-cobalt-950'
                                  : isRejected
                                  ? 'bg-rose-500 border-rose-700 text-snow-50'
                                  : isHold
                                  ? 'bg-amber-400 border-amber-700 text-cobalt-950'
                                  : 'bg-snow-50 border-cobalt-300 text-cobalt-400'
                              }`}
                            >
                              {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-xs font-bold text-cobalt-950 font-outfit">{step.title}</h4>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded border font-mono font-semibold ${
                                    isCompleted
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                      : isRejected
                                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                                      : isHold
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : 'bg-cobalt-50 text-cobalt-800 border-cobalt-200'
                                  }`}
                                >
                                  {step.data.status}
                                  {step.data.reference ? ` · ${step.data.reference}` : ''}
                                </span>
                              </div>
                              <p className="text-xs text-cobalt-800 mt-1">{step.data.details}</p>
                              <div className="text-[10px] text-cobalt-600 font-mono mt-1">
                                {formattedDate || (isCompleted ? 'Completed' : 'Pending')}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-cobalt-200 bg-snow-200 flex items-center justify-between text-xs text-cobalt-800">
          <span>Official Helpline: 06646-232144 · eadmission@panchayatcollege.ac.in</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50 rounded-lg font-semibold transition-all shadow-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
