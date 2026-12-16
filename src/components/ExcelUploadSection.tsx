import React, { useState } from 'react';
import { MeritRecord, PhaseType, RoundType, StreamType, CandidateStatus } from '../types/admission';
import { parseExcelFile } from '../utils/excelParser';
import {
  ADMISSION_PHASES,
  SELECTION_ROUNDS,
  SPOT_ROUNDS,
  formatPhaseLabel,
  formatRoundLabel,
  isSelectionRoundType,
} from '../utils/phaseRoundUtils';
import { AdminSession } from './AdminLoginModal';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Layers,
  UserCheck,
  Lock,
} from 'lucide-react';

interface ExcelUploadSectionProps {
  records: MeritRecord[];
  onAddRecords: (newRecords: MeritRecord[]) => Promise<void>;
  isAdmin: boolean;
  adminSession?: AdminSession | null;
  onOpenLoginModal: () => void;
  onOpenOicReporting?: () => void;
  onOpenOicSpotReporting?: () => void;
  onOpenSelectionRounds?: () => void;
  onOpenSpotRounds?: () => void;
}

export const ExcelUploadSection: React.FC<ExcelUploadSectionProps> = ({
  onAddRecords,
  isAdmin,
  adminSession,
  onOpenLoginModal,
  onOpenOicReporting,
  onOpenOicSpotReporting,
  onOpenSelectionRounds,
  onOpenSpotRounds,
}) => {
  const [targetPhase, setTargetPhase] = useState<PhaseType | ''>('');
  const [targetSection, setTargetSection] = useState<'selection' | 'spot'>('selection');
  const [targetRound, setTargetRound] = useState<RoundType>('selection_round_1');
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<{ candidates: MeritRecord[]; rawCount: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [reflectedOicInfo, setReflectedOicInfo] = useState<{
    count: number;
    roundName: string;
    section: 'selection' | 'spot';
  } | null>(null);

  // Manual Add Form State
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualMobile, setManualMobile] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualStream, setManualStream] = useState<StreamType>('Science');
  const [manualSubject, setManualSubject] = useState('Physics');
  const [manualPercentage, setManualPercentage] = useState('85.5');
  const [manualRank, setManualRank] = useState('1');
  const [manualCategory] = useState('GEN');
  const [manualStatus] = useState<CandidateStatus>('Selected');

  const handleSelectSection = (section: 'selection' | 'spot') => {
    setTargetSection(section);
    setParseError(null);
    setParsedPreview(null);
    setFile(null);
    if (section === 'selection') {
      if (!isSelectionRoundType(targetRound)) {
        setTargetRound('selection_round_1');
      }
    } else {
      if (isSelectionRoundType(targetRound)) {
        setTargetRound('spot_round_1');
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!targetPhase) {
      setParseError('Please select an Admission Phase (Phase I, Phase II, or Phase III) first before uploading an Excel sheet.');
      e.target.value = '';
      return;
    }

    setFile(selectedFile);
    setIsParsing(true);
    setParseError(null);
    setParsedPreview(null);
    setReflectedOicInfo(null);

    try {
      const result = await parseExcelFile(selectedFile, targetRound, targetPhase);
      setParsedPreview(result);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Error reading spreadsheet');
    } finally {
      setIsParsing(false);
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedPreview || parsedPreview.candidates.length === 0) return;
    if (!targetPhase) {
      setParseError('Please select an Admission Phase (Phase I, Phase II, or Phase III) before publishing.');
      return;
    }

    setIsSaving(true);
    setParseError(null);
    try {
      const isSelection = targetSection === 'selection';
      const effectiveRound: RoundType = isSelection
        ? isSelectionRoundType(targetRound)
          ? targetRound
          : 'selection_round_1'
        : targetRound === 'waiting_list'
        ? 'waiting_list'
        : 'spot_round_1';
      const defaultStatus: CandidateStatus = isSelection
        ? 'Selected'
        : effectiveRound === 'waiting_list'
        ? 'Waiting'
        : 'Spot Eligible';
      const nowIso = new Date().toISOString();
      const updatedCandidates: MeritRecord[] = parsedPreview.candidates.map((c, idx) => {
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
            phase: targetPhase,
            roundType: effectiveRound,
            reportingConsole: 'oic_reporting',
            status: cleanSelectionCandidate.status || defaultStatus,
            updatedAt: nowIso,
          };
        }

        return {
          ...c,
          phase: targetPhase,
          roundType: effectiveRound,
          reportingConsole: 'oic_spot_reporting',
          status: c.status || defaultStatus,
          waitingRank: c.waitingRank || String(c.rank || idx + 1),
          spotDestination: 'oic_spot_console' as const,
          updatedAt: nowIso,
        };
      });

      await onAddRecords(updatedCandidates);

      const count = updatedCandidates.length;
      const phaseLabel = formatPhaseLabel(targetPhase);
      const roundLabel = formatRoundLabel(effectiveRound);
      const targetConsoleLabel = isSelection
        ? 'OIC Reporting Console'
        : 'OIC Spot Reporting Console';

      setReflectedOicInfo({
        count,
        roundName: `${phaseLabel} · ${roundLabel}`,
        section: isSelection ? 'selection' : 'spot',
      });
      setSuccessMessage(
        `Successfully imported ${count} students from "${file?.name || 'Excel'}" to ${phaseLabel} · ${roundLabel}. Sent exclusively to ${targetConsoleLabel}.`
      );

      setParsedPreview(null);
      setFile(null);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to import records');
    } finally {
      setIsSaving(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPhase) {
      setParseError('Please select an Admission Phase (Phase I, Phase II, or Phase III) before adding a candidate.');
      return;
    }
    if (!manualBarcode.trim() || !manualName.trim()) {
      setParseError('Please provide Barcode Number and Candidate Name.');
      return;
    }

    const isSelection = targetSection === 'selection';
    const effectiveRound: RoundType = isSelection
      ? isSelectionRoundType(targetRound)
        ? targetRound
        : 'selection_round_1'
      : targetRound === 'waiting_list'
      ? 'waiting_list'
      : 'spot_round_1';
    const derivedStatus: CandidateStatus = isSelection
      ? manualStatus
      : effectiveRound === 'waiting_list'
      ? 'Waiting'
      : 'Spot Eligible';

    const newCandidate: MeritRecord = {
      id: `man_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      barcodeNumber: manualBarcode.trim().toUpperCase(),
      applicantName: manualName.trim(),
      name: manualName.trim(),
      category: manualCategory,
      stream: manualStream,
      subject: manualSubject,
      majorSubject: manualSubject,
      phase: targetPhase,
      roundType: effectiveRound,
      reportingConsole: isSelection ? 'oic_reporting' : 'oic_spot_reporting',
      percentage: parseFloat(manualPercentage) || 0,
      mobile: manualMobile.trim() || '9876543210',
      mobileNumber: manualMobile.trim() || '9876543210',
      email: manualEmail.trim() || `${manualBarcode.toLowerCase()}@example.com`,
      rank: parseInt(manualRank, 10) || 1,
      ...(isSelection
        ? {}
        : {
            waitingRank: manualRank.trim() || '1',
            spotDestination: 'oic_spot_console' as const,
          }),
      status: derivedStatus,
      reportingDate: '2026-11-06',
      reportingTime: '10:00 AM - 01:00 PM',
      notes: 'Manually added candidate.',
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setParseError(null);
    try {
      await onAddRecords([newCandidate]);
      setShowManualForm(false);
      setSuccessMessage(
        `Candidate ${manualName} added to ${formatPhaseLabel(targetPhase)} · ${formatRoundLabel(targetRound)}!`
      );
      setManualBarcode('');
      setManualName('');
      setManualMobile('');
      setManualEmail('');
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to add candidate');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-lg">
      {/* Component Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-cobalt-200 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-widest text-cobalt-600 font-mono">
              Central Admission Management
            </span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50 font-mono font-semibold">
              SAMS Ingestion Engine
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-cobalt-950 font-outfit">
            Upload SAMS Merit Excel Sheet
          </h2>
          <p className="text-xs sm:text-sm text-cobalt-800 max-w-2xl">
            Import official candidate spreadsheets (.xlsx, .xls, .csv). Uploaded student records will instantly reflect in the{' '}
            <strong className="text-cobalt-950">OIC Reporting Console</strong> for physical document verification and roll assignment.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin ? (
            <div className="flex items-center gap-2 bg-snow-200 border border-cobalt-200 px-3 py-1.5 rounded-xl">
              <UserCheck className="w-4 h-4 text-cobalt-600 shrink-0" />
              <div className="text-left">
                <div className="text-[11px] font-bold text-cobalt-950 font-outfit leading-tight">
                  {adminSession?.name || 'Admin Officer'}
                </div>
                <div className="text-[10px] text-cobalt-700 font-mono leading-tight">
                  {adminSession?.role || 'Super Admin'}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenLoginModal}
              className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-acid-400" />
              <span>Admin Login</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowManualForm(!showManualForm)}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm ${
              showManualForm
                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950'
                : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50'
            }`}
          >
            <Plus className={`w-3.5 h-3.5 ${showManualForm ? 'text-cobalt-950' : 'text-acid-400'}`} />
            <span>{showManualForm ? 'Hide Form' : 'Add Single'}</span>
          </button>
        </div>
      </div>

      {/* Step 1: Compulsory Phase Picker & Step 2: Target Section & Round Picker */}
      <div className="space-y-3">
        <div
          className={`border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            !targetPhase ? 'bg-amber-50/90 border-amber-300' : 'bg-snow-200 border-cobalt-200'
          }`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <Layers className="w-4 h-4 text-cobalt-600 shrink-0" />
            <span className="text-xs font-bold text-cobalt-950">
              1. Admission Phase <span className="text-rose-600">*</span>
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                targetPhase
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              {targetPhase ? formatPhaseLabel(targetPhase) : 'Required'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {ADMISSION_PHASES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setTargetPhase(p.id);
                  setParseError(null);
                }}
                className={`px-3.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  targetPhase === p.id
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Layers className="w-4 h-4 text-cobalt-600 shrink-0" />
            <span className="text-xs font-bold text-cobalt-950">2. Target Section &amp; Round:</span>
            <div className="flex items-center gap-1.5 bg-snow-50 p-1 rounded-lg border border-cobalt-200">
              <button
                type="button"
                onClick={() => handleSelectSection('selection')}
                className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  targetSection === 'selection'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                    : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50 font-semibold'
                }`}
              >
                Selection Round
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('spot')}
                className={`px-3 py-1.5 text-xs rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  targetSection === 'spot'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                    : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 text-snow-50 font-semibold'
                }`}
              >
                Spot Reporting
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(targetSection === 'selection' ? SELECTION_ROUNDS : SPOT_ROUNDS).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setTargetRound(r.id)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  targetRound === r.id
                    ? 'bg-cobalt-900 text-acid-300 font-bold shadow-sm'
                    : 'bg-snow-50 hover:bg-cobalt-100 text-cobalt-950 border border-cobalt-200 font-semibold'
                }`}
              >
                {r.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Drag & Drop File Input Area */}
      <div className="border-2 border-dashed border-cobalt-300 hover:border-cobalt-600 rounded-2xl p-8 text-center bg-snow-200/70 transition-colors group">
        <input
          type="file"
          id="homeExcelUploadInput"
          accept=".xlsx, .xls, .csv"
          onChange={handleFileChange}
          className="hidden"
        />
        <label htmlFor="homeExcelUploadInput" className="cursor-pointer flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 group-hover:scale-105 transition-transform shadow-md">
            <Upload className="w-7 h-7" />
          </div>
          <div>
            <div className="text-base font-bold text-cobalt-950">
              {file ? file.name : 'Click to Browse or Drag & Drop SAMS Excel Sheet'}
            </div>
            <p className="text-xs text-cobalt-700 mt-1">
              Supports Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv)
            </p>
          </div>
          <div className="text-[11px] font-mono text-cobalt-800 bg-snow-50 px-3 py-1 rounded-lg border border-cobalt-200">
            Expected Headers: Barcode Number, Name, Mobile, Email, Stream, Subject, Percentage, Rank
          </div>
        </label>
      </div>

      {/* Parsing Status */}
      {isParsing && (
        <div className="text-center py-4 text-xs text-cobalt-900 flex items-center justify-center gap-2 bg-snow-200 rounded-xl border border-cobalt-200 p-4 font-semibold">
          <RefreshCw className="w-4 h-4 animate-spin text-cobalt-600" />
          <span>Parsing SAMS spreadsheet records and validating candidate barcode data...</span>
        </div>
      )}

      {/* Error Alert */}
      {parseError && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 flex items-center gap-3 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Success Alert */}
      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-900 shadow-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMessage}</span>
          </div>
          {reflectedOicInfo && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {reflectedOicInfo.section === 'selection' && onOpenSelectionRounds && (
                <button
                  type="button"
                  onClick={onOpenSelectionRounds}
                  className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  View in Selection Rounds &amp; Status
                </button>
              )}
              {reflectedOicInfo.section === 'spot' && onOpenSpotRounds && (
                <button
                  type="button"
                  onClick={onOpenSpotRounds}
                  className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  View in Spot &amp; Waiting Lists
                </button>
              )}
              {reflectedOicInfo.section === 'selection' && onOpenOicReporting && (
                <button
                  type="button"
                  onClick={onOpenOicReporting}
                  className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 shadow-sm"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                  <span>OIC Reporting Console</span>
                </button>
              )}
              {reflectedOicInfo.section === 'spot' && onOpenOicSpotReporting && (
                <button
                  type="button"
                  onClick={onOpenOicSpotReporting}
                  className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 shadow-sm"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                  <span>OIC Spot Reporting Console</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Parsed Preview Table */}
      {parsedPreview && (
        <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="space-y-1">
              <div className="text-xs text-cobalt-950 font-bold flex items-center gap-2 flex-wrap">
                <span>Extracted {parsedPreview.candidates.length} candidate rows from {file?.name}</span>
                {targetPhase && (
                  <span className="text-[10px] font-mono font-bold text-cobalt-950 bg-snow-50 border border-cobalt-300 px-2 py-0.5 rounded-md">
                    {formatPhaseLabel(targetPhase)} · {formatRoundLabel(targetRound)}
                  </span>
                )}
                <span className="text-[10px] font-mono font-bold text-cobalt-950 bg-acid-300 border border-acid-500 px-2 py-0.5 rounded-md">
                  → {targetSection === 'selection' ? 'OIC Reporting Console' : 'OIC Spot Reporting Console'}
                </span>
              </div>
              <p className="text-[11px] text-cobalt-800">
                Target Allocation:{' '}
                <strong className="text-cobalt-950">
                  {targetPhase ? formatPhaseLabel(targetPhase) : 'Phase Required'} · {formatRoundLabel(targetRound)}
                </strong>
              </p>
            </div>

            <button
              onClick={handleConfirmImport}
              disabled={isSaving || !targetPhase}
              className="px-5 py-2.5 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 active:from-acid-500 active:to-acid-600 rounded-xl transition-all flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin text-cobalt-950" /> : <CheckCircle2 className="w-4 h-4 text-cobalt-950" />}
              <span>
                {targetSection === 'selection'
                  ? 'Confirm & Send to OIC Reporting Console'
                  : 'Confirm & Send to OIC Spot Reporting Console'}
              </span>
            </button>
          </div>

          <div className="overflow-x-auto max-h-60 rounded-xl border border-cobalt-200 bg-snow-50">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gradient-to-r from-cobalt-800 to-cobalt-600 text-snow-50 sticky top-0 font-bold text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">1. Barcode No</th>
                  <th className="py-2.5 px-3">2. Applicant Name</th>
                  <th className="py-2.5 px-3">
                    {targetSection === 'spot' ? 'Waiting Rank' : '3. Admission Date'}
                  </th>
                  <th className="py-2.5 px-3">4. Mark(%)</th>
                  <th className="py-2.5 px-3">
                    {targetSection === 'spot' ? 'Social Cat' : '5. Social Cat'}
                  </th>
                  {targetSection !== 'spot' && (
                    <th className="py-2.5 px-3">6. Selection Cat</th>
                  )}
                  <th className="py-2.5 px-3">7. Mobile Number</th>
                  <th className="py-2.5 px-3">8. Board Name</th>
                  <th className="py-2.5 px-3">9. Stream</th>
                  <th className="py-2.5 px-3">10. Major Subject</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cobalt-100 text-cobalt-900 font-mono text-[11px]">
                {parsedPreview.candidates.slice(0, 8).map((c, i) => (
                  <tr key={i} className="hover:bg-cobalt-50">
                    <td className="py-2 px-3 text-cobalt-950 font-bold">{c.barcodeNumber}</td>
                    <td className="py-2 px-3 font-semibold text-cobalt-950 font-sans">{c.applicantName || c.name}</td>
                    <td className="py-2 px-3 text-cobalt-800">
                      {targetSection === 'spot'
                        ? c.waitingRank
                          ? /^\d+$/.test(String(c.waitingRank).trim())
                            ? `#${String(c.waitingRank).trim()}`
                            : c.waitingRank
                          : c.rank
                          ? `#${c.rank}`
                          : '-'
                        : c.admissionDate || c.reportingDate || 'N/A'}
                    </td>
                    <td className="py-2 px-3 font-bold text-cobalt-950 tabular-nums">{c.percentage}%</td>
                    <td className="py-2 px-3">
                      <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-900 text-[10px]">
                        {c.socialCategory || c.category || 'GEN'}
                      </span>
                    </td>
                    {targetSection !== 'spot' && (
                      <td className="py-2 px-3">
                        <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-900 text-[10px]">
                          {c.selectionCategory || 'UR'}
                        </span>
                      </td>
                    )}
                    <td className="py-2 px-3 text-cobalt-900">{c.mobileNumber || c.mobile}</td>
                    <td className="py-2 px-3 font-sans text-cobalt-800">{c.boardName || 'CHSE, Odisha'}</td>
                    <td className="py-2 px-3 font-sans text-cobalt-900 font-medium">{c.stream}</td>
                    <td className="py-2 px-3 font-sans text-cobalt-950 font-semibold">{c.majorSubject || c.subject}</td>
                    <td className="py-2 px-3 font-sans text-cobalt-800">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsedPreview.candidates.length > 8 && (
            <div className="text-[11px] text-cobalt-800 text-center pt-1 font-mono">
              + {parsedPreview.candidates.length - 8} additional candidate records ready to import
            </div>
          )}
        </div>
      )}

      {/* Manual Candidate Form (Collapsible) */}
      {showManualForm && (
        <form onSubmit={handleManualSubmit} className="bg-snow-200 border border-cobalt-200 rounded-xl p-5 space-y-4">
          <div className="text-xs font-bold text-cobalt-950 flex items-center gap-2">
            <Plus className="w-4 h-4 text-cobalt-600" />
            <span>Manual Candidate Enrollment Form</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">SAMS Barcode Number *</label>
              <input
                type="text"
                required
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                placeholder="e.g. 26D994101"
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 font-mono uppercase focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Candidate Full Name"
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Mobile Contact</label>
              <input
                type="text"
                value={manualMobile}
                onChange={(e) => setManualMobile(e.target.value)}
                placeholder="10-digit Mobile"
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 font-mono focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Email Address</label>
              <input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Stream</label>
              <select
                value={manualStream}
                onChange={(e) => setManualStream(e.target.value as StreamType)}
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 focus:border-cobalt-600 focus:outline-none"
              >
                <option value="Science">Science</option>
                <option value="Arts">Arts</option>
                <option value="Commerce">Commerce</option>
              </select>
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Honours Subject</label>
              <input
                type="text"
                value={manualSubject}
                onChange={(e) => setManualSubject(e.target.value)}
                placeholder="e.g. Physics / Botany"
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Percentage %</label>
              <input
                type="number"
                step="0.01"
                value={manualPercentage}
                onChange={(e) => setManualPercentage(e.target.value)}
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 font-mono focus:border-cobalt-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-cobalt-900 font-semibold text-[11px] mb-1">Rank</label>
              <input
                type="number"
                value={manualRank}
                onChange={(e) => setManualRank(e.target.value)}
                className="w-full bg-snow-50 border border-cobalt-200 rounded-lg p-2 text-cobalt-950 font-mono focus:border-cobalt-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="px-4 py-2 text-xs font-semibold text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-cobalt-950" /> : <Plus className="w-3.5 h-3.5 text-cobalt-950" />}
              <span>Save Candidate</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
