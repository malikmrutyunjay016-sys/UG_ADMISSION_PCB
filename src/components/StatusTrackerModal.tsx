import React, { useState } from 'react';
import { MeritRecord, DocumentItem } from '../types/admission';
import { User } from '../firebase';
import { getTokenForCandidate } from '../utils/tokenManager';
import {
  X,
  Search,
  FileText,
  UploadCloud,
  CheckCircle,
  Printer,
  Calendar,
  Phone,
  Mail,
  FileCheck,
  AlertCircle,
} from 'lucide-react';

interface StatusTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: MeritRecord[];
  currentUser: User | null;
  initialQuery?: string;
  onUpdateApplicationDoc?: (barcode: string, docKey: string, docItem: DocumentItem) => Promise<void>;
}

export const StatusTrackerModal: React.FC<StatusTrackerModalProps> = ({
  isOpen,
  onClose,
  records,
  initialQuery = '',
  onUpdateApplicationDoc,
}) => {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCandidate, setSelectedCandidate] = useState<MeritRecord | null>(() => {
    if (initialQuery) {
      return records.find((r) => r.barcodeNumber.toLowerCase() === initialQuery.toLowerCase()) || null;
    }
    return null;
  });

  const [uploadedDocs, setUploadedDocs] = useState<Record<string, DocumentItem>>({
    clc: {
      id: 'doc_clc',
      name: 'Original_CLC_Panchayat.pdf',
      type: 'application/pdf',
      size: 142000,
      uploadedAt: '2026-10-27T10:14:00Z',
      status: 'Verified',
    },
    marksheet12: {
      id: 'doc_ms12',
      name: 'CHSE_Odisha_Marksheet_2026.pdf',
      type: 'application/pdf',
      size: 210000,
      uploadedAt: '2026-10-27T10:15:00Z',
      status: 'Verified',
    },
  });

  const [activeTab, setActiveTab] = useState<'status' | 'documents' | 'intimation'>('status');
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const q = searchQuery.toLowerCase().trim();
    const found = records.find(
      (r) =>
        r.barcodeNumber.toLowerCase() === q ||
        r.name.toLowerCase().includes(q) ||
        r.mobile.includes(q) ||
        r.email.toLowerCase().includes(q)
    );
    setSelectedCandidate(found || null);
  };

  const handleFileUpload = (docKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const newDoc: DocumentItem = {
      id: `doc_${docKey}_${Date.now()}`,
      name: file.name,
      type: file.type || 'application/pdf',
      size: file.size,
      uploadedAt: new Date().toISOString(),
      status: 'Pending',
    };

    setUploadedDocs((prev) => ({
      ...prev,
      [docKey]: newDoc,
    }));

    if (selectedCandidate && onUpdateApplicationDoc) {
      onUpdateApplicationDoc(selectedCandidate.barcodeNumber, docKey, newDoc);
    }

    setUploadSuccessMessage(`Uploaded "${file.name}" successfully! Status: Under Committee Review.`);
    setTimeout(() => setUploadSuccessMessage(null), 3500);
  };

  const candidate = selectedCandidate || (records.length > 0 ? records[0] : null);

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
          {uploadSuccessMessage && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3 flex items-center gap-2.5 text-xs text-emerald-900 font-medium">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{uploadSuccessMessage}</span>
            </div>
          )}

          {!candidate ? (
            <div className="text-center py-12 text-cobalt-700 space-y-2">
              <AlertCircle className="w-10 h-10 text-cobalt-500 mx-auto" />
              <p className="text-sm font-bold text-cobalt-950">
                No candidate record found for &quot;{searchQuery}&quot;
              </p>
              <p className="text-xs text-cobalt-700">
                Please verify your SAMS CAF Barcode number printed on your Common Application Form.
              </p>
            </div>
          ) : (
            <>
              {/* Candidate Quick Info Card */}
              <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cobalt-200">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-bold text-cobalt-950 font-outfit">{candidate.name}</span>
                      <span className="px-2.5 py-0.5 rounded-md bg-snow-50 border border-cobalt-300 text-cobalt-900 font-mono text-xs font-bold">
                        {candidate.barcodeNumber}
                      </span>
                      {getTokenForCandidate(candidate) > 0 && (
                        <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-acid-400 to-acid-500 border border-acid-600 text-cobalt-950 font-mono text-xs font-bold">
                          Token #{getTokenForCandidate(candidate)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-cobalt-800 mt-1 flex flex-wrap items-center gap-2">
                      <span>
                        Stream: <strong className="text-cobalt-950">{candidate.stream}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Honours: <strong className="text-cobalt-950">{candidate.subject}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Quota: <strong className="text-cobalt-950">{candidate.category}</strong>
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
                          : candidate.status === 'Selected'
                          ? 'bg-snow-50 text-cobalt-900 border border-cobalt-300'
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
                    <span className="font-mono font-semibold">{candidate.mobile}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-cobalt-600" />
                    <span className="truncate">{candidate.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-cobalt-600" />
                    <span className="font-medium">Report: {candidate.reportingDate || '2026-11-05'}</span>
                  </div>
                </div>
              </div>

              {/* Navigation Tabs within modal */}
              <div className="flex items-center gap-2 border-b border-cobalt-200 pb-3 flex-wrap">
                <button
                  onClick={() => setActiveTab('status')}
                  className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'status'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50'
                  }`}
                >
                  Live Milestone Tracker
                </button>
                <button
                  onClick={() => setActiveTab('documents')}
                  className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'documents'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50'
                  }`}
                >
                  <UploadCloud className={`w-3.5 h-3.5 ${activeTab === 'documents' ? 'text-cobalt-950' : 'text-snow-50'}`} />
                  <span>Upload Certificates</span>
                </button>
                <button
                  onClick={() => setActiveTab('intimation')}
                  className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'intimation'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50'
                  }`}
                >
                  <Printer className={`w-3.5 h-3.5 ${activeTab === 'intimation' ? 'text-cobalt-950' : 'text-snow-50'}`} />
                  <span>Intimation Letter</span>
                </button>
              </div>

              {/* Tab 1: Live Status Step Tracker */}
              {activeTab === 'status' && (
                <div className="space-y-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                    Application Lifecycle Milestones
                  </div>

                  <div className="relative border-l-2 border-cobalt-300 ml-4 space-y-6 pl-6 py-2">
                    {[
                      {
                        title: '1. SAMS Merit Allotment',
                        desc: `Seat allotted in ${candidate.roundType.replace(/_/g, ' ')} for ${candidate.subject} Honours.`,
                        status: 'Completed',
                        date: 'Published by DHE Odisha',
                      },
                      {
                        title: '2. Mandatory Certificate Upload',
                        desc: 'Upload scanned copies of CLC, +2 Marksheet, and Conduct Certificate for verification.',
                        status: 'Verified / Active',
                        date: 'Action Required before reporting',
                      },
                      {
                        title: '3. Physical Verification at Campus',
                        desc: `Report at Panchayat College, Baragada (${candidate.stream} Block Desk 3). Time: ${
                          candidate.reportingTime || '10:00 AM'
                        }.`,
                        status: candidate.status === 'Admission Confirmed' ? 'Verified' : 'Scheduled',
                        date: candidate.reportingDate || '2026-11-05',
                      },
                      {
                        title: '4. Admission Fee Clearance',
                        desc: 'Pay admission fees through SAMS student portal or college counter.',
                        status: candidate.status === 'Admission Confirmed' ? 'Paid' : 'Pending',
                        date: 'Within 48 hours of verification',
                      },
                      {
                        title: '5. College Roll Number Generation',
                        desc: 'Final admission confirmation and college identity issuance.',
                        status: candidate.status === 'Admission Confirmed' ? 'Admitted' : 'Awaiting Steps 3-4',
                        date: candidate.status === 'Admission Confirmed' ? 'Roll Allotted' : 'Pending',
                      },
                    ].map((step, idx) => (
                      <div key={idx} className="relative group">
                        <span
                          className={`absolute -left-[31px] top-0.5 w-4 h-4 rounded-full border-2 ${
                            idx <= 2
                              ? 'bg-gradient-to-br from-acid-400 to-acid-500 border-cobalt-700'
                              : 'bg-snow-50 border-cobalt-300'
                          }`}
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-bold text-cobalt-950 font-outfit">{step.title}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-cobalt-50 text-cobalt-800 border border-cobalt-200 font-mono font-semibold">
                              {step.status}
                            </span>
                          </div>
                          <p className="text-xs text-cobalt-800 mt-1">{step.desc}</p>
                          <div className="text-[10px] text-cobalt-600 font-mono mt-1">{step.date}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: Document Upload Center */}
              {activeTab === 'documents' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                        Upload Required Verification Documents
                      </h4>
                      <p className="text-xs text-cobalt-800 mt-0.5">
                        Please upload original color scans (PDF/JPEG, max 5MB). Incomplete documents may result in seat cancellation.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { key: 'clc', title: 'College Leaving Certificate (CLC)', required: true },
                      { key: 'marksheet12', title: '+2 / 12th Marksheet & Certificate', required: true },
                      { key: 'certificate10', title: '10th Board Certificate (DOB Proof)', required: true },
                      { key: 'conductCert', title: 'Conduct / Character Certificate', required: true },
                      { key: 'casteCert', title: 'Caste Certificate (SC/ST/SEBC)', required: candidate.category !== 'GEN' },
                      { key: 'photo', title: 'Passport Size Photograph', required: true },
                    ].map((item) => {
                      const doc = uploadedDocs[item.key];
                      return (
                        <div key={item.key} className="bg-snow-200 border border-cobalt-200 rounded-xl p-3.5 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-cobalt-950">
                                {item.title} {item.required && <span className="text-rose-700">*</span>}
                              </span>
                              {doc ? (
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded font-mono font-semibold shrink-0 ${
                                    doc.status === 'Verified'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                      : 'bg-amber-50 text-amber-800 border border-amber-300'
                                  }`}
                                >
                                  {doc.status}
                                </span>
                              ) : (
                                <span className="text-[10px] text-cobalt-600 font-mono">Not Uploaded</span>
                              )}
                            </div>

                            {doc && (
                              <div className="text-[11px] text-cobalt-800 font-mono mt-1.5 flex items-center gap-1.5 truncate">
                                <FileText className="w-3.5 h-3.5 shrink-0 text-cobalt-600" />
                                <span className="truncate">{doc.name}</span>
                              </div>
                            )}
                          </div>

                          <div className="mt-3 pt-2 border-t border-cobalt-200 flex items-center justify-between">
                            <label className="px-3 py-1 rounded-md bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-[11px] font-semibold text-snow-50 cursor-pointer flex items-center gap-1.5 shadow-sm">
                              <UploadCloud className="w-3.5 h-3.5 text-acid-400" />
                              <span>{doc ? 'Replace File' : 'Upload File'}</span>
                              <input
                                type="file"
                                accept=".pdf, .jpg, .jpeg, .png"
                                onChange={(e) => handleFileUpload(item.key, e)}
                                className="hidden"
                              />
                            </label>
                            <span className="text-[10px] text-cobalt-600 font-mono">PDF / JPG</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tab 3: Intimation Letter Preview */}
              {activeTab === 'intimation' && (
                <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-6 text-cobalt-900 space-y-4">
                  <div className="flex items-start justify-between border-b border-cobalt-200 pb-4">
                    <div>
                      <div className="text-xs uppercase tracking-widest text-cobalt-600 font-mono font-bold">
                        Government of Odisha · Higher Education Dept.
                      </div>
                      <h3 className="text-base font-bold text-cobalt-950 font-outfit mt-1">
                        Panchayat College, Baragada
                      </h3>
                      <p className="text-xs text-cobalt-700">Provisional Seat Allotment Intimation Slip (Session 2026-27)</p>
                    </div>

                    <div className="text-right">
                      <div className="font-mono text-xs text-cobalt-950 font-bold bg-snow-50 px-2.5 py-1 rounded border border-cobalt-300">
                        {candidate.barcodeNumber}
                      </div>
                      <div className="text-[10px] text-cobalt-600 mt-1">Generated: 28-Oct-2026</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-cobalt-700">Candidate Name:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">{candidate.name}</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Mobile Number:</span>{' '}
                      <strong className="text-cobalt-950 ml-1 font-mono">{candidate.mobile}</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Stream Allotted:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">{candidate.stream}</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Honours Subject:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">{candidate.subject}</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Category / Quota:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">{candidate.category}</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Merit Percentage:</span>{' '}
                      <strong className="text-cobalt-950 ml-1 font-mono tabular-nums">{candidate.percentage}%</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Reporting Counter:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">Room 14, Main Campus</strong>
                    </div>
                    <div>
                      <span className="text-cobalt-700">Reporting Window:</span>{' '}
                      <strong className="text-cobalt-950 ml-1">{candidate.reportingDate || '2026-11-05'}</strong>
                    </div>
                  </div>

                  <div className="p-3 bg-snow-50 rounded-lg text-[11px] text-cobalt-800 border border-cobalt-200">
                    <strong className="text-cobalt-950">Note:</strong> Please bring this intimation slip along with 3 passport size photos and original certificates for physical verification at Panchayat College, Baragada.
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => window.print()}
                      className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-cobalt-950" />
                      <span>Print Intimation Slip</span>
                    </button>
                  </div>
                </div>
              )}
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
