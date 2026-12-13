import React, { useState } from 'react';
import { MeritRecord, RoundType, StreamType, CandidateStatus } from '../types/admission';
import { parseExcelFile, downloadSampleTemplate, exportCandidatesToExcel } from '../utils/excelParser';
import { User } from '../firebase';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Shield,
  ShieldCheck,
  Layers,
  Search,
  KeyRound,
  LogOut,
  Eye,
  EyeOff,
  UserCheck,
  Save,
  Check,
  Copy,
  Download,
  Megaphone,
  Paperclip,
  Pin,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { AdmissionNotice, NoticeCategory } from '../types/admission';

import { AdminSession, DEFAULT_ADMIN_ID } from './AdminLoginModal';
import {
  OfficerCredential,
  OfficerRole,
  getStoredOfficerCredentials,
  saveOfficerCredentials,
  resetOfficerCredentialsToDefault,
  SUPER_ADMIN_CREDENTIAL,
} from '../utils/authCredentials';

interface AdminPortalProps {
  isOpen?: boolean;
  onClose?: () => void;
  currentUser: User | null;
  isAdmin: boolean;
  adminSession?: AdminSession | null;
  onAdminLogout?: () => void;
  onOpenLoginModal?: () => void;
  onOpenOicReporting?: () => void;
  records: MeritRecord[];
  onAddRecords: (newRecords: MeritRecord[], replaceExisting?: boolean) => Promise<void>;
  onUpdateRecord: (updated: MeritRecord) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onResetSeedData: () => Promise<void>;
  onCleanDuplicates?: () => Promise<{ cleanedCount: number; totalRemaining: number }>;
  onClearDatabase?: () => Promise<void>;
  notices?: AdmissionNotice[];
  onAddNotice?: (
    notice: Omit<AdmissionNotice, 'id' | 'createdAt' | 'updatedAt'>,
    file?: File | null
  ) => Promise<void>;
  onDeleteNotice?: (id: string) => Promise<void>;
  onTogglePinNotice?: (notice: AdmissionNotice) => Promise<void>;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  isOpen,
  onClose,
  currentUser,
  isAdmin,
  adminSession,
  onAdminLogout,
  onOpenLoginModal,
  onOpenOicReporting,
  records,
  onAddRecords,
  onUpdateRecord,
  onDeleteRecord,
  onResetSeedData,
  onCleanDuplicates,
  onClearDatabase,
  notices = [],
  onAddNotice,
  onDeleteNotice,
  onTogglePinNotice,
}) => {
  const [activeAdminTab, setActiveAdminTab] = useState<'merit' | 'officers' | 'notices'>('merit');

  const [targetRound, setTargetRound] = useState<RoundType>('selection_round_1');
  const [syncMode, setSyncMode] = useState<'replace' | 'merge'>('replace');
  const [isCleaningDuplicates, setIsCleaningDuplicates] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<{ candidates: MeritRecord[]; rawCount: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [reflectedOicInfo, setReflectedOicInfo] = useState<{ count: number; roundName: string } | null>(null);

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualAdmissionDate, setManualAdmissionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [manualMobile, setManualMobile] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualBoardName, setManualBoardName] = useState('CHSE, Odisha');
  const [manualStream, setManualStream] = useState<StreamType>('Science');
  const [manualMajorSubject, setManualMajorSubject] = useState('Physics');
  const [manualPercentage, setManualPercentage] = useState('85.5');
  const [manualSocialCategory, setManualSocialCategory] = useState('GEN');
  const [manualSelectionCategory, setManualSelectionCategory] = useState('UR');
  const [manualRank, setManualRank] = useState('1');
  const [manualStatus, setManualStatus] = useState<CandidateStatus>('Selected');

  const [adminSearch, setAdminSearch] = useState('');

  const [officerCredentials, setOfficerCredentials] = useState<OfficerCredential[]>(() => getStoredOfficerCredentials());
  const [editingOfficer, setEditingOfficer] = useState<OfficerCredential | null>(null);
  const [visiblePasswordIds, setVisiblePasswordIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [officerSuccessMessage, setOfficerSuccessMessage] = useState<string | null>(null);

  const [formOfficerName, setFormOfficerName] = useState('');
  const [formLoginId, setFormLoginId] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formDesk, setFormDesk] = useState('');
  const [formRole, setFormRole] = useState<OfficerRole>('OIC reporting');

  // Admission Notices Upload Form State
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<NoticeCategory>('Selection Round');
  const [noticeDate, setNoticeDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [noticeDescription, setNoticeDescription] = useState('');
  const [noticeAttachmentUrl, setNoticeAttachmentUrl] = useState('');
  const [noticeFile, setNoticeFile] = useState<File | null>(null);
  const [noticePinned, setNoticePinned] = useState(true);
  const [isPublishingNotice, setIsPublishingNotice] = useState(false);

  if (isOpen === false) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setIsParsing(true);
    setParseError(null);
    setParsedPreview(null);
    setReflectedOicInfo(null);

    try {
      const result = await parseExcelFile(selectedFile, targetRound);
      setParsedPreview(result);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Error reading spreadsheet');
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedPreview || parsedPreview.candidates.length === 0) return;
    setIsSaving(true);
    setParseError(null);
    try {
      const isSelectionRound = targetRound === 'selection_round_1' || targetRound === 'selection_round_2';
      const candidatesToPublish: MeritRecord[] = parsedPreview.candidates.map((c) => ({
        ...c,
        roundType: targetRound,
        status: c.status || (isSelectionRound ? 'Selected' : 'Spot Eligible'),
        updatedAt: new Date().toISOString(),
      }));

      await onAddRecords(candidatesToPublish, syncMode === 'replace');

      const roundName = targetRound.replace(/_/g, ' ').toUpperCase();
      setSuccessMessage(
        `Successfully synced ${candidatesToPublish.length} clean student records to ${roundName}! All data is live with 0 duplicates and reflected in the OIC Reporting Console.`
      );
      setReflectedOicInfo({
        count: candidatesToPublish.length,
        roundName,
      });

      setFile(null);
      setParsedPreview(null);

      if (onOpenOicReporting) {
        onOpenOicReporting();
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to save to database');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTriggerCleanDuplicates = async () => {
    if (!onCleanDuplicates) return;
    setIsCleaningDuplicates(true);
    setParseError(null);
    try {
      const res = await onCleanDuplicates();
      setSuccessMessage(
        `Deduplication complete! Purged ${res.cleanedCount} obsolete/duplicate records from database. Exactly ${res.totalRemaining} unique student records are now active.`
      );
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to clean duplicates');
    } finally {
      setIsCleaningDuplicates(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBarcode.trim() || !manualName.trim()) {
      alert('Please provide at least Barcode and Student Name.');
      return;
    }

    const newCandidate: MeritRecord = {
      id: `manual_${manualBarcode.trim()}_${Date.now()}`,
      barcodeNumber: manualBarcode.trim().toUpperCase(),
      applicantName: manualName.trim(),
      name: manualName.trim(),
      admissionDate: manualAdmissionDate.trim() || new Date().toISOString().split('T')[0],
      percentage: parseFloat(manualPercentage) || 80.0,
      socialCategory: manualSocialCategory.toUpperCase(),
      selectionCategory: manualSelectionCategory.toUpperCase(),
      mobileNumber: manualMobile.trim() || '9800000000',
      mobile: manualMobile.trim() || '9800000000',
      boardName: manualBoardName.trim() || 'CHSE, Odisha',
      stream: manualStream,
      majorSubject: manualMajorSubject.trim(),
      subject: manualMajorSubject.trim(),
      roundType: targetRound,
      category: manualSocialCategory.toUpperCase(),
      email: manualEmail.trim() || `${manualName.toLowerCase().replace(/\s+/g, '.')}@admission.in`,
      rank: parseInt(manualRank, 10) || 1,
      status: manualStatus,
      reportingDate: manualAdmissionDate.trim() || '2026-11-06',
      reportingTime: '10:00 AM - 01:00 PM',
      notes: 'Manually added by admission officer.',
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      await onAddRecords([newCandidate]);
      setShowManualForm(false);
      setSuccessMessage(`Candidate ${manualName} successfully added!`);
      setManualBarcode('');
      setManualName('');
      setManualMobile('');
      setManualEmail('');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add candidate');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenEditOfficer = (officer: OfficerCredential) => {
    setEditingOfficer(officer);
    setFormOfficerName(officer.officerName);
    setFormLoginId(officer.loginId);
    setFormPassword(officer.password);
    setFormDesk(officer.desk);
    setFormRole(officer.role);
  };

  const handleSaveEditedOfficer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOfficer) return;

    const updatedList = officerCredentials.map((item) => {
      if (item.id === editingOfficer.id) {
        return {
          ...item,
          officerName: formOfficerName.trim(),
          loginId: formLoginId.trim(),
          password: formPassword.trim(),
          desk: formDesk.trim(),
          role: formRole,
          updatedAt: new Date().toISOString(),
        };
      }
      return item;
    });

    setOfficerCredentials(updatedList);
    saveOfficerCredentials(updatedList);
    setEditingOfficer(null);
    setOfficerSuccessMessage(`Updated credentials for "${formOfficerName}" (${formRole}) successfully!`);
    setTimeout(() => setOfficerSuccessMessage(null), 3500);
  };

  const handleToggleOfficerActive = (id: string) => {
    const updatedList = officerCredentials.map((item) => {
      if (item.id === id) {
        return { ...item, active: !item.active, updatedAt: new Date().toISOString() };
      }
      return item;
    });
    setOfficerCredentials(updatedList);
    saveOfficerCredentials(updatedList);
  };

  const handleResetToDefaultOfficerSets = () => {
    if (window.confirm('Reset all OIC credentials sets back to official defaults?')) {
      const defaults = resetOfficerCredentialsToDefault();
      setOfficerCredentials(defaults);
      setOfficerSuccessMessage('Reset all OIC and verification sets to default credentials.');
      setTimeout(() => setOfficerSuccessMessage(null), 3500);
    }
  };

  const handleCopyCredentials = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const togglePasswordVisibility = (id: string) => {
    setVisiblePasswordIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddNotice) return;
    if (!noticeTitle.trim()) {
      setParseError('Please enter a headline for the admission notice.');
      return;
    }
    if (!noticeDescription.trim() && !noticeFile && !noticeAttachmentUrl.trim()) {
      setParseError('Please enter notice instructions, attach a circular file, or provide an official URL.');
      return;
    }

    setIsPublishingNotice(true);
    setParseError(null);
    try {
      await onAddNotice(
        {
          title: noticeTitle.trim(),
          category: noticeCategory,
          description:
            noticeDescription.trim() ||
            `Official ${noticeCategory} circular uploaded: ${noticeFile?.name || noticeTitle.trim()}`,
          noticeDate: noticeDate || new Date().toISOString().split('T')[0],
          attachmentName: noticeFile?.name,
          attachmentType: noticeFile?.type || undefined,
          attachmentSize: noticeFile?.size,
          attachmentUrl: noticeAttachmentUrl.trim() || undefined,
          postedBy: adminSession?.name || currentUser?.displayName || 'Admission Committee Admin',
          isPinned: noticePinned,
        },
        noticeFile
      );

      setNoticeTitle('');
      setNoticeDescription('');
      setNoticeAttachmentUrl('');
      setNoticeFile(null);
      setNoticePinned(true);
      setSuccessMessage('Admission notice published! It is now visible to students in the top header notice bar.');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to publish admission notice.');
    } finally {
      setIsPublishingNotice(false);
    }
  };

  const filteredAdminRecords = records.filter((r) => {
    if (adminSearch.trim()) {
      const q = adminSearch.toLowerCase().trim();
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
            Panchayat College Central Administration
          </span>
          {onOpenOicReporting && (
            <button
              onClick={onOpenOicReporting}
              className="text-xs text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer font-bold whitespace-nowrap shrink-0 shadow-sm"
            >
              <span>Go to OIC Reporting Console</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full shadow-xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-cobalt-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shrink-0 shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-snow-50 font-outfit flex items-center gap-2 flex-wrap">
                <span>Admission Committee Central Console</span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-md bg-acid-400 text-cobalt-950 font-mono font-bold">
                  Session 2026-27
                </span>
              </h2>
              <p className="text-xs text-cobalt-100">
                Panchayat College, Baragada · SAMS Merit Management & OIC Keystore
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenOicReporting && (
              <button
                onClick={onOpenOicReporting}
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                <span>OIC Reporting</span>
              </button>
            )}
            {onAdminLogout && (
              <button
                onClick={onAdminLogout}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-cobalt-900/70 hover:bg-cobalt-900 border border-cobalt-400/50 text-snow-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-acid-400" />
                <span>Logout</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-6">
          {/* Admin Auth Status Banner */}
          {isAdmin ? (
            <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-cobalt-950 font-outfit">
                      {adminSession?.name || 'Chief Admission Officer'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 font-mono font-semibold">
                      Active Session ({adminSession?.role || 'Super Admin'})
                    </span>
                  </div>
                  <div className="text-[11px] text-cobalt-700 font-mono mt-0.5">
                    ID: {adminSession?.adminId || currentUser?.email || DEFAULT_ADMIN_ID} · {adminSession?.desk || 'Central Committee'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveAdminTab(activeAdminTab === 'officers' ? 'merit' : 'officers')}
                  className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-acid-400" />
                  <span>{activeAdminTab === 'officers' ? 'Switch to Excel Import' : 'Edit OIC Credentials'}</span>
                </button>
                {onAdminLogout && (
                  <button
                    type="button"
                    onClick={onAdminLogout}
                    className="px-3.5 py-2 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-rose-600 hover:to-rose-700 text-snow-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-snow-50" />
                    <span>Log Out</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-xs text-amber-900">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                <span>
                  You are browsing in Review Mode. Sign in with your <strong>Admin or OIC ID & Password</strong> to publish Excel sheets and verify candidate documents.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs shrink-0 whitespace-nowrap cursor-pointer"
              >
                Sign In with Admin / OIC Credentials
              </button>
            </div>
          )}

          {/* Sub Navigation */}
          <div className="flex items-center gap-2 border-b border-cobalt-200 pb-3 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveAdminTab('merit')}
              className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                activeAdminTab === 'merit'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
              }`}
            >
              <FileSpreadsheet className={`w-3.5 h-3.5 ${activeAdminTab === 'merit' ? 'text-cobalt-950' : 'text-acid-400'}`} />
              <span>SAMS Excel Sheets & Merit List</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAdminTab('officers')}
              className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                activeAdminTab === 'officers'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
              }`}
            >
              <KeyRound className={`w-3.5 h-3.5 ${activeAdminTab === 'officers' ? 'text-cobalt-950' : 'text-acid-400'}`} />
              <span>Officer Login Credentials (VO & OIC)</span>
              <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-snow-50 text-cobalt-950 font-mono font-bold tabular-nums">
                {officerCredentials.length} Sets
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAdminTab('notices')}
              className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                activeAdminTab === 'notices'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
              }`}
            >
              <Megaphone className={`w-3.5 h-3.5 ${activeAdminTab === 'notices' ? 'text-cobalt-950' : 'text-acid-400'}`} />
              <span>Admission Notices</span>
              <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-snow-50 text-cobalt-950 font-mono font-bold tabular-nums">
                {notices.length}
              </span>
            </button>
          </div>

          {/* Alerts */}
          {officerSuccessMessage && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex items-center gap-3 text-xs text-emerald-900 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{officerSuccessMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-900 shadow-sm">
              <div className="flex items-center gap-2.5 font-medium">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{successMessage}</span>
              </div>
              {reflectedOicInfo && onOpenOicReporting && (
                <button
                  type="button"
                  onClick={onOpenOicReporting}
                  className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                  <span>View in OIC Reporting Console</span>
                </button>
              )}
            </div>
          )}

          {parseError && (
            <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex items-center gap-3 text-xs text-rose-900 font-medium">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* TAB 1: OIC LOGIN CREDENTIALS MANAGEMENT */}
          {activeAdminTab === 'officers' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-cobalt-950 font-outfit flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-cobalt-600" />
                    <span>Officer-in-Charge (OIC) Login Credential Keystore</span>
                  </h3>
                  <p className="text-xs text-cobalt-800 mt-0.5">
                    Admin can edit IDs, passwords, and desk allocations for <strong>&apos;OIC reporting&apos;</strong> and <strong>&apos;OIC roll no&apos;</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetToDefaultOfficerSets}
                    className="px-3.5 py-2 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-acid-400" />
                    <span>Reset Sets to Default</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {officerCredentials.map((officer, index) => {
                  const isVisible = visiblePasswordIds[officer.id];
                  const isReporting = officer.role === 'OIC reporting';

                  return (
                    <div
                      key={officer.id}
                      className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-cobalt-950 font-outfit">
                              Set {index + 1}: {officer.officerName}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded font-mono font-semibold bg-snow-50 text-cobalt-900 border border-cobalt-200">
                              {officer.role}
                            </span>
                          </div>
                          <div className="text-[11px] text-cobalt-700 mt-0.5">{officer.desk}</div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenEditOfficer(officer)}
                          className="px-2.5 py-1.5 text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg transition-colors cursor-pointer text-xs font-bold flex items-center gap-1 shrink-0 shadow-xs"
                          title="Edit this OIC login ID and password"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-cobalt-950" />
                          <span>Edit</span>
                        </button>
                      </div>

                      <div className="bg-snow-50 border border-cobalt-200 rounded-lg p-3 space-y-2 text-xs font-mono">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-cobalt-700 text-[11px]">Staff Login ID:</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-cobalt-950 font-semibold select-all">{officer.loginId}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyCredentials(officer.loginId, `${officer.id}_id`)}
                              className="text-cobalt-500 hover:text-cobalt-900 cursor-pointer"
                              title="Copy ID"
                            >
                              {copiedId === `${officer.id}_id` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-cobalt-700 text-[11px]">Password:</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-cobalt-950 font-semibold select-all">
                              {isVisible ? officer.password : '••••••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(officer.id)}
                              className="text-cobalt-500 hover:text-cobalt-900 p-0.5 cursor-pointer"
                              title={isVisible ? 'Hide password' : 'Show password'}
                            >
                              {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyCredentials(officer.password, `${officer.id}_pass`)}
                              className="text-cobalt-500 hover:text-cobalt-900 ml-1 cursor-pointer"
                              title="Copy password"
                            >
                              {copiedId === `${officer.id}_pass` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-cobalt-800 pt-1 border-t border-cobalt-200">
                        <span>
                          {isReporting
                            ? 'Powers: Physical reporting & certificate approvals'
                            : 'Powers: Allotting college roll nos & confirming admission'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleOfficerActive(officer.id)}
                          className={`text-[10px] font-mono px-2.5 py-1 rounded font-semibold cursor-pointer ${
                            officer.active
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                              : 'bg-rose-50 text-rose-800 border border-rose-300'
                          }`}
                        >
                          {officer.active ? 'Account Active' : 'Account Disabled'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Super Admin Credential Box */}
              <div className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-xs font-bold text-snow-50 font-outfit flex items-center gap-2">
                    <Shield className="w-4 h-4 text-acid-400" />
                    <span>Super Administrator Account (All Privileges)</span>
                  </div>
                  <div className="text-[11px] text-cobalt-100 font-mono mt-0.5">
                    Login ID: <strong className="text-acid-300">{SUPER_ADMIN_CREDENTIAL.loginId}</strong> · Password:{' '}
                    <strong className="text-acid-300">{SUPER_ADMIN_CREDENTIAL.password}</strong>
                  </div>
                </div>
                <div className="text-[10px] text-acid-300 font-mono font-semibold">
                  Full Authority over Excel imports and OIC keystore
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: UPLOAD & MANAGE ADMISSION ACTIVITY NOTICES */}
          {activeAdminTab === 'notices' && (
            <div className="space-y-6">
              <form
                onSubmit={handlePublishNotice}
                className="bg-snow-200 border border-cobalt-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-cobalt-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-cobalt-950 font-outfit flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-cobalt-600" />
                      <span>Upload Notice Related to Admission Activities</span>
                    </h3>
                    <p className="text-xs text-cobalt-800 mt-0.5">
                      Uploaded notices appear immediately in the top header notice bar for all applicants.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded bg-acid-400 text-cobalt-950 shrink-0 self-start">
                    Live Header Sync
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                      Notice Title / Headline *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      placeholder="e.g. Phase-I Selection Reporting Schedule & Document Checklist"
                      className="w-full bg-snow-50 border border-cobalt-200 rounded-xl px-3.5 py-2 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                      Admission Activity Category *
                    </label>
                    <select
                      value={noticeCategory}
                      onChange={(e) => setNoticeCategory(e.target.value as NoticeCategory)}
                      className="w-full bg-snow-50 border border-cobalt-200 rounded-xl px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                    >
                      <option value="Selection Round">Selection Round</option>
                      <option value="Spot Round">Spot Round</option>
                      <option value="Verification">Verification</option>
                      <option value="Roll Allotment">Roll Allotment</option>
                      <option value="General">General</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                    Notice Details / Instructions
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={noticeDescription}
                    onChange={(e) => setNoticeDescription(e.target.value)}
                    placeholder="Enter reporting dates, counter room numbers, fee guidelines, or document requirements..."
                    className="w-full bg-snow-50 border border-cobalt-200 rounded-xl px-3.5 py-2 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                      Effective Date
                    </label>
                    <input
                      type="date"
                      value={noticeDate}
                      onChange={(e) => setNoticeDate(e.target.value)}
                      className="w-full bg-snow-50 border border-cobalt-200 rounded-xl px-3.5 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                      Upload Circular File (PDF / Image / Doc)
                    </label>
                    <label className="flex items-center gap-2 bg-snow-50 border border-dashed border-cobalt-400 rounded-xl px-3 py-2 text-xs text-cobalt-800 hover:border-cobalt-700 cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5 text-cobalt-600 shrink-0" />
                      <span className="truncate font-medium">
                        {noticeFile ? noticeFile.name : 'Choose PDF / Image / Doc'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xlsx,.csv"
                        onChange={(e) => setNoticeFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                      External Circular URL (Optional)
                    </label>
                    <input
                      type="url"
                      maxLength={500}
                      value={noticeAttachmentUrl}
                      onChange={(e) => setNoticeAttachmentUrl(e.target.value)}
                      placeholder="https://samsodisha.gov.in/..."
                      className="w-full bg-snow-50 border border-cobalt-200 rounded-xl px-3.5 py-2 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-cobalt-200">
                  <label className="flex items-center gap-2 text-xs font-semibold text-cobalt-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noticePinned}
                      onChange={(e) => setNoticePinned(e.target.checked)}
                      className="w-4 h-4 accent-cobalt-700 rounded cursor-pointer"
                    />
                    <span>Pin notice to top header bar</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isPublishingNotice}
                    className="px-5 py-2.5 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5 text-cobalt-950" />
                    <span>{isPublishingNotice ? 'Publishing Notice...' : 'Publish Admission Notice'}</span>
                  </button>
                </div>
              </form>

              {/* Published Notices List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                    Published Admission Notices ({notices.length})
                  </h4>
                </div>

                {notices.length === 0 ? (
                  <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-8 text-center text-xs text-cobalt-700">
                    No admission notices published yet. Use the form above to upload your first notice.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {notices.map((notice) => (
                      <div
                        key={notice.id}
                        className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 text-[10px] font-bold uppercase">
                              {notice.category}
                            </span>
                            {notice.isPinned && (
                              <span className="px-2 py-0.5 rounded bg-cobalt-800 text-snow-50 text-[10px] font-semibold flex items-center gap-1">
                                <Pin className="w-3 h-3 text-acid-400" />
                                Pinned
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-cobalt-700 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {notice.noticeDate}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-cobalt-950 font-outfit">{notice.title}</div>
                          <p className="text-xs text-cobalt-800 whitespace-pre-wrap">{notice.description}</p>
                          {(notice.attachmentName || notice.attachmentUrl) && (
                            <div className="flex items-center gap-3 flex-wrap pt-1 text-[11px] text-cobalt-700 font-mono">
                              {notice.attachmentName && (
                                <span className="flex items-center gap-1 bg-snow-50 px-2 py-0.5 rounded border border-cobalt-200">
                                  <Paperclip className="w-3 h-3 text-cobalt-600" />
                                  {notice.attachmentName}
                                </span>
                              )}
                              {notice.attachmentUrl && (
                                <a
                                  href={notice.attachmentUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-cobalt-700 hover:text-cobalt-950 underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>External Circular</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onTogglePinNotice && (
                            <button
                              type="button"
                              onClick={() => onTogglePinNotice(notice)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                                notice.isPinned
                                  ? 'bg-acid-400 border-acid-500 text-cobalt-950'
                                  : 'bg-snow-50 border-cobalt-200 text-cobalt-800 hover:bg-cobalt-50'
                              }`}
                            >
                              <Pin className="w-3 h-3" />
                              <span>{notice.isPinned ? 'Pinned' : 'Pin'}</span>
                            </button>
                          )}
                          {onDeleteNotice && (
                            <button
                              type="button"
                              onClick={() => onDeleteNotice(notice.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-snow-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EXCEL MERIT IMPORT & CANDIDATE MANAGEMENT */}
          {activeAdminTab === 'merit' && (
            <>
              <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-cobalt-950 font-outfit flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-cobalt-600" />
                      <span>Upload SAMS Merit Excel Sheet (10 Admission Fields)</span>
                    </h3>
                    <p className="text-xs text-cobalt-800 mt-1 leading-relaxed">
                      Automatically imports and maps: <strong className="text-cobalt-950">Barcode No</strong>,{' '}
                      <strong className="text-cobalt-950">Applicant Name</strong>, <strong className="text-cobalt-950">Admission Date</strong>,{' '}
                      <strong className="text-cobalt-950">Mark(%)</strong>, <strong className="text-cobalt-950">Social Category</strong>,{' '}
                      <strong className="text-cobalt-950">Selection Category</strong>, <strong className="text-cobalt-950">Mobile Number</strong>,{' '}
                      <strong className="text-cobalt-950">Board Name</strong>, <strong className="text-cobalt-950">Stream</strong>, and{' '}
                      <strong className="text-cobalt-950">Major Subject</strong>.
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {[
                        '1. Barcode No',
                        '2. Applicant Name',
                        '3. Admission Date',
                        '4. Mark(%)',
                        '5. Social Category',
                        '6. Selection Category',
                        '7. Mobile Number',
                        '8. Board Name',
                        '9. Stream',
                        '10. Major Subject',
                      ].map((fieldBadge, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded bg-snow-50 border border-cobalt-200 text-cobalt-900 font-mono font-medium"
                        >
                          {fieldBadge}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => downloadSampleTemplate(targetRound)}
                      className="px-3.5 py-2 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      title="Download blank sample Excel template with 10 exact column headers"
                    >
                      <Download className="w-3.5 h-3.5 text-acid-400" />
                      <span>Download 10-Field Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualForm(!showManualForm)}
                      className={`px-3.5 py-2 text-xs rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                        showManualForm
                          ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                          : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                      }`}
                    >
                      <Plus className={`w-3.5 h-3.5 ${showManualForm ? 'text-cobalt-950' : 'text-acid-400'}`} />
                      <span>{showManualForm ? 'Hide Form' : 'Add Single'}</span>
                    </button>
                  </div>
                </div>

                {/* Target Round Picker & Sync Mode */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-cobalt-950 font-bold">Target Section & Round:</span>
                    <select
                      value={targetRound}
                      onChange={(e) => setTargetRound(e.target.value as RoundType)}
                      className="bg-snow-50 border border-cobalt-200 text-xs text-cobalt-950 font-semibold rounded-lg px-2.5 py-2 focus:border-cobalt-600 focus:outline-none"
                    >
                      <option value="selection_round_1">Selection Round 1</option>
                      <option value="selection_round_2">Selection Round 2</option>
                      <option value="spot_round_1">Spot Admission Round</option>
                      <option value="waiting_list">Waiting List</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 bg-snow-50 p-1 rounded-lg border border-cobalt-200 flex-wrap">
                    <span className="text-[11px] text-cobalt-800 pl-1.5 font-bold">Sync Mode:</span>
                    <button
                      type="button"
                      onClick={() => setSyncMode('replace')}
                      className={`px-2.5 py-1.5 rounded text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                        syncMode === 'replace'
                          ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                          : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                      }`}
                      title="Replaces records for target round - eliminates duplicate rows"
                    >
                      Clean Sync (Zero Duplicates)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncMode('merge')}
                      className={`px-2.5 py-1.5 rounded text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                        syncMode === 'merge'
                          ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                          : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                      }`}
                      title="Updates matching barcodes and adds new records"
                    >
                      Merge & Update
                    </button>
                  </div>
                </div>

                <div className="border-2 border-dashed border-cobalt-300 hover:border-cobalt-600 rounded-xl p-6 text-center bg-snow-50 transition-colors">
                  <input
                    type="file"
                    id="excelUploadInput"
                    accept=".xlsx, .xls, .csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <label htmlFor="excelUploadInput" className="cursor-pointer flex flex-col items-center justify-center gap-2">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 shadow-sm">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-bold text-cobalt-950">
                      {file ? file.name : 'Click to select or drag and drop SAMS Excel Sheet'}
                    </div>
                    <p className="text-xs text-cobalt-700">
                      Supported formats: Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv)
                    </p>
                  </label>
                </div>

                {isParsing && (
                  <div className="text-center py-4 text-xs text-cobalt-900 font-semibold flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-cobalt-600" />
                    <span>Parsing spreadsheet and extracting all 10 admission fields...</span>
                  </div>
                )}

                {parsedPreview && (
                  <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="text-xs text-cobalt-950 font-bold flex items-center gap-2 flex-wrap">
                        <span>Parsed {parsedPreview.candidates.length} candidates from {file?.name}</span>
                        {(targetRound === 'selection_round_1' || targetRound === 'selection_round_2') && (
                          <span className="text-[10px] font-mono font-bold text-cobalt-950 bg-acid-300 border border-acid-500 px-2 py-0.5 rounded-md">
                            Reflects to OIC Reporting Console
                          </span>
                        )}
                      </div>
                      <button
                        onClick={handleConfirmImport}
                        disabled={isSaving}
                        className="px-4 py-2 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer shadow-sm"
                      >
                        {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-cobalt-950" /> : <CheckCircle2 className="w-3.5 h-3.5 text-cobalt-950" />}
                        <span>
                          {targetRound === 'selection_round_1' || targetRound === 'selection_round_2'
                            ? 'Confirm & Reflect to OIC Reporting Console'
                            : 'Confirm & Publish to Portal'}
                        </span>
                      </button>
                    </div>

                    <div className="overflow-x-auto max-h-60 rounded-lg border border-cobalt-200">
                      <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-gradient-to-r from-cobalt-800 to-cobalt-600 text-snow-50 sticky top-0">
                          <tr>
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">1. Barcode No</th>
                            <th className="py-2.5 px-3">2. Applicant Name</th>
                            <th className="py-2.5 px-3">3. Admission Date</th>
                            <th className="py-2.5 px-3">4. Mark(%)</th>
                            <th className="py-2.5 px-3">5. Social Cat</th>
                            <th className="py-2.5 px-3">6. Selection Cat</th>
                            <th className="py-2.5 px-3">7. Mobile Number</th>
                            <th className="py-2.5 px-3">8. Board Name</th>
                            <th className="py-2.5 px-3">9. Stream</th>
                            <th className="py-2.5 px-3">10. Major Subject</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-cobalt-100 text-cobalt-900 font-mono text-[11px]">
                          {parsedPreview.candidates.slice(0, 10).map((c, i) => (
                            <tr key={i} className="hover:bg-cobalt-50/70">
                              <td className="py-2 px-3 text-cobalt-700 tabular-nums">{i + 1}</td>
                              <td className="py-2 px-3 text-cobalt-950 font-bold">{c.barcodeNumber}</td>
                              <td className="py-2 px-3 text-cobalt-950 font-sans font-semibold">{c.applicantName || c.name}</td>
                              <td className="py-2 px-3 text-cobalt-800">{c.admissionDate || c.reportingDate || 'N/A'}</td>
                              <td className="py-2 px-3 text-cobalt-950 font-bold tabular-nums">{c.percentage}%</td>
                              <td className="py-2 px-3">
                                <span className="px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 text-[10px]">
                                  {c.socialCategory || c.category || 'GEN'}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 text-[10px]">
                                  {c.selectionCategory || 'UR'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-cobalt-900">{c.mobileNumber || c.mobile}</td>
                              <td className="py-2 px-3 text-cobalt-800 font-sans">{c.boardName || 'CHSE, Odisha'}</td>
                              <td className="py-2 px-3 font-sans text-cobalt-950">{c.stream}</td>
                              <td className="py-2 px-3 font-sans text-cobalt-900 font-semibold">{c.majorSubject || c.subject}</td>
                              <td className="py-2 px-3 font-sans">
                                <span className="px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 text-[10px]">
                                  {c.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {parsedPreview.candidates.length > 10 && (
                      <p className="text-[11px] text-cobalt-800 font-mono text-right">
                        Showing first 10 of {parsedPreview.candidates.length} parsed candidates. All {parsedPreview.candidates.length} will be saved on confirmation.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Section 2: Manual Candidate Entry Form */}
              {showManualForm && (
                <form onSubmit={handleManualSubmit} className="bg-snow-200 border border-cobalt-200 rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-bold text-cobalt-950 font-outfit flex items-center gap-2">
                    <Plus className="w-4 h-4 text-cobalt-600" />
                    <span>Add Individual Candidate to {targetRound.replace(/_/g, ' ').toUpperCase()} (10 Fields)</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">1. Barcode Number *</label>
                      <input
                        type="text"
                        required
                        value={manualBarcode}
                        onChange={(e) => setManualBarcode(e.target.value)}
                        placeholder="e.g. 26D109495"
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 uppercase focus:outline-none focus:border-cobalt-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">2. Applicant Name *</label>
                      <input
                        type="text"
                        required
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="Full applicant name"
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">3. Admission Date *</label>
                      <input
                        type="date"
                        required
                        value={manualAdmissionDate}
                        onChange={(e) => setManualAdmissionDate(e.target.value)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">4. Mark(%) *</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={manualPercentage}
                        onChange={(e) => setManualPercentage(e.target.value)}
                        placeholder="85.50"
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">5. Social Category</label>
                      <select
                        value={manualSocialCategory}
                        onChange={(e) => setManualSocialCategory(e.target.value)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      >
                        <option value="GEN">GEN (General)</option>
                        <option value="SC">SC (Scheduled Caste)</option>
                        <option value="ST">ST (Scheduled Tribe)</option>
                        <option value="OBC">OBC</option>
                        <option value="SEBC">SEBC</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">6. Selection Category</label>
                      <select
                        value={manualSelectionCategory}
                        onChange={(e) => setManualSelectionCategory(e.target.value)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      >
                        <option value="UR">UR (Unreserved)</option>
                        <option value="SC">SC</option>
                        <option value="ST">ST</option>
                        <option value="ESM">ESM (Ex-Servicemen)</option>
                        <option value="PWD">PWD (Persons with Disability)</option>
                        <option value="SEBC">SEBC</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">7. Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        value={manualMobile}
                        onChange={(e) => setManualMobile(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">8. Board Name</label>
                      <input
                        type="text"
                        value={manualBoardName}
                        onChange={(e) => setManualBoardName(e.target.value)}
                        placeholder="CHSE, Odisha / CBSE"
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">9. Stream</label>
                      <select
                        value={manualStream}
                        onChange={(e) => setManualStream(e.target.value as StreamType)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      >
                        <option value="Science">Science</option>
                        <option value="Arts">Arts</option>
                        <option value="Commerce">Commerce</option>
                        <option value="Self-Financing">Self-Financing</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">10. Major Subject</label>
                      <input
                        type="text"
                        value={manualMajorSubject}
                        onChange={(e) => setManualMajorSubject(e.target.value)}
                        placeholder="Physics, Botany, etc."
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Merit Rank</label>
                      <input
                        type="number"
                        value={manualRank}
                        onChange={(e) => setManualRank(e.target.value)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Status</label>
                      <select
                        value={manualStatus}
                        onChange={(e) => setManualStatus(e.target.value as CandidateStatus)}
                        className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                      >
                        <option value="Selected">Selected</option>
                        <option value="Provisionally Admitted">Provisionally Admitted</option>
                        <option value="Spot Eligible">Spot Eligible</option>
                        <option value="Waiting">Waiting</option>
                        <option value="Reported & Verified">Reported & Verified</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowManualForm(false)}
                      className="px-4 py-2 text-xs font-semibold text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg transition-colors cursor-pointer shadow-sm"
                    >
                      Save Candidate
                    </button>
                  </div>
                </form>
              )}

              {/* Section 3: Live Records Directory & Quick Actions */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-cobalt-950 font-outfit flex items-center gap-2">
                      <Layers className="w-4 h-4 text-cobalt-600" />
                      <span>Existing Portal Records ({records.length} Total)</span>
                    </h3>
                    <p className="text-xs text-cobalt-800">
                      Manage candidate verification statuses, view all 10 admission fields, or export back to Excel.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-cobalt-600 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={adminSearch}
                        onChange={(e) => setAdminSearch(e.target.value)}
                        placeholder="Filter records..."
                        className="bg-snow-200 border border-cobalt-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-cobalt-950 placeholder-cobalt-500 focus:outline-none focus:border-cobalt-600 w-44"
                      />
                    </div>
                    {onCleanDuplicates && (
                      <button
                        type="button"
                        onClick={handleTriggerCleanDuplicates}
                        disabled={isCleaningDuplicates}
                        className="px-3 py-1.5 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        title="Scan and remove any duplicate student records from database"
                      >
                        {isCleaningDuplicates ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-acid-400" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 text-acid-400" />
                        )}
                        <span>{isCleaningDuplicates ? 'Deduplicating...' : 'Clean Duplicates'}</span>
                      </button>
                    )}
                    {records.length > 0 && (
                      <button
                        onClick={() => exportCandidatesToExcel(records, 'Panchayat_College_Merit_Records.xlsx')}
                        className="px-3 py-1.5 text-xs text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shrink-0 shadow-xs"
                        title="Export all candidates with 10 fields to Excel"
                      >
                        <Download className="w-3.5 h-3.5 text-cobalt-950" />
                        <span className="hidden sm:inline">Export Excel</span>
                      </button>
                    )}
                    {onClearDatabase && (
                      <button
                        type="button"
                        onClick={onClearDatabase}
                        className="px-3 py-1.5 text-xs text-snow-50 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-rose-600 hover:to-rose-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        title="Permanently clear all student records from database and local storage"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-snow-50" />
                        <span className="hidden sm:inline">Clear All Database</span>
                      </button>
                    )}
                    <button
                      onClick={onResetSeedData}
                      className="px-3 py-1.5 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                      title="Reload official Panchayat College demo data"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-acid-400" />
                      <span className="hidden sm:inline">Reset Seed</span>
                    </button>
                  </div>
                </div>

                <div className="bg-snow-50 border border-cobalt-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50 sticky top-0 text-[11px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Barcode No</th>
                        <th className="py-2.5 px-3">Applicant Name</th>
                        <th className="py-2.5 px-3">Admission Date</th>
                        <th className="py-2.5 px-3">Mark(%)</th>
                        <th className="py-2.5 px-3">Social / Selection</th>
                        <th className="py-2.5 px-3">Mobile Number</th>
                        <th className="py-2.5 px-3">Board Name</th>
                        <th className="py-2.5 px-3">Stream & Major Subject</th>
                        <th className="py-2.5 px-3">Round</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
                      {filteredAdminRecords.slice(0, 50).map((r) => (
                        <tr key={r.id} className="hover:bg-cobalt-50/70">
                          <td className="py-2 px-3 font-mono text-cobalt-950 font-bold">{r.barcodeNumber}</td>
                          <td className="py-2 px-3 font-semibold text-cobalt-950">{r.applicantName || r.name}</td>
                          <td className="py-2 px-3 font-mono text-cobalt-800 text-[11px]">{r.admissionDate || r.reportingDate || 'N/A'}</td>
                          <td className="py-2 px-3 font-mono text-cobalt-950 font-bold tabular-nums">{r.percentage}%</td>
                          <td className="py-2 px-3">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 mr-1">
                              {r.socialCategory || r.category || 'GEN'}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cobalt-50 text-cobalt-950 border border-cobalt-200">
                              {r.selectionCategory || 'UR'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-cobalt-800 text-[11px]">{r.mobileNumber || r.mobile}</td>
                          <td className="py-2 px-3 text-cobalt-800 text-[11px]">{r.boardName || 'CHSE, Odisha'}</td>
                          <td className="py-2 px-3 text-[11px]">
                            <span className="text-cobalt-950 font-semibold">{r.stream}</span> -{' '}
                            <span className="text-cobalt-800">{r.majorSubject || r.subject}</span>
                          </td>
                          <td className="py-2 px-3 text-[11px] font-mono text-cobalt-800">
                            {r.roundType.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={r.status}
                              onChange={(e) => onUpdateRecord({ ...r, status: e.target.value as CandidateStatus })}
                              className="bg-snow-200 border border-cobalt-200 rounded px-2 py-0.5 text-[11px] text-cobalt-950 font-semibold focus:outline-none"
                            >
                              <option value="Selected">Selected</option>
                              <option value="Admission Confirmed">Admission Confirmed</option>
                              <option value="Document Verification Pending">Doc Pending</option>
                              <option value="Spot Eligible">Spot Eligible</option>
                              <option value="Waiting">Waiting</option>
                              <option value="Reported & Verified">Reported & Verified</option>
                              <option value="Absent">Absent</option>
                              <option value="Rejected">Rejected</option>
                            </select>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              onClick={() => onDeleteRecord(r.id)}
                              className="p-1.5 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-rose-600 hover:to-rose-700 text-snow-50 transition-colors cursor-pointer"
                              title="Delete candidate"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-snow-50" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Edit Officer Modal Dialog */}
        {editingOfficer && (
          <div className="fixed inset-0 z-60 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
              <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-acid-400" />
                  <h3 className="text-sm font-bold text-snow-50 font-outfit">
                    Edit OIC Login Credentials
                  </h3>
                </div>
                <button
                  onClick={() => setEditingOfficer(null)}
                  className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditedOfficer} className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                    Officer Role Assignment *
                  </label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as OfficerRole)}
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-semibold focus:outline-none focus:border-cobalt-600"
                  >
                    <option value="Verifying Officer">Verifying Officer (Document Verification Desk)</option>
                    <option value="OIC reporting">OIC reporting (Physical Reporting & Token Desk)</option>
                    <option value="OIC roll no">OIC roll no (Roll Allotment & Admission Confirmation)</option>
                    <option value="Super Admin">Super Admin (Central Control)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                    Officer In-Charge Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formOfficerName}
                    onChange={(e) => setFormOfficerName(e.target.value)}
                    placeholder="e.g. Dr. S. K. Dash"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                    Staff Login ID / Email *
                  </label>
                  <input
                    type="text"
                    required
                    value={formLoginId}
                    onChange={(e) => setFormLoginId(e.target.value)}
                    placeholder="oic.reporting1@panchayatcollege.ac.in"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono focus:outline-none focus:border-cobalt-600"
                  />
                  <span className="text-[10px] text-cobalt-700 mt-0.5 block">
                    Officer can login using this full email or short username ({formLoginId.split('@')[0]})
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                    Security Password *
                  </label>
                  <input
                    type="text"
                    required
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Enter security password"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono font-semibold focus:outline-none focus:border-cobalt-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                    Desk / Counter Designation
                  </label>
                  <input
                    type="text"
                    value={formDesk}
                    onChange={(e) => setFormDesk(e.target.value)}
                    placeholder="e.g. OIC Reporting Desk-1 (Science Block)"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-cobalt-200">
                  <button
                    type="button"
                    onClick={() => setEditingOfficer(null)}
                    className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5 text-cobalt-950" />
                    <span>Save Credentials</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-4 border-t border-cobalt-200 bg-snow-200 flex items-center justify-between text-xs text-cobalt-800">
          <span className="font-medium">Panchayat College, Baragada · Admission Committee Central Control</span>
          {onClose && (
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg font-semibold transition-colors cursor-pointer"
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
