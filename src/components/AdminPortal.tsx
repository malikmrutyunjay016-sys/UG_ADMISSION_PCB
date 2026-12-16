import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { MeritRecord, PhaseType, RoundType, StreamType, CandidateStatus } from '../types/admission';
import { parseExcelFile, downloadSampleTemplate, exportCandidatesToExcel } from '../utils/excelParser';
import {
  ADMISSION_PHASES,
  SELECTION_ROUNDS,
  formatPhaseLabel,
  formatRoundLabel,
  getRecordPhase,
  isSelectionRoundType,
  isSpotRoundType,
} from '../utils/phaseRoundUtils';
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

import { AdminSession } from './AdminLoginModal';
import {
  OfficerCredential,
  OfficerRole,
  createOfficerCredentialId,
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
  onOpenOicSpotReporting?: () => void;
  onOpenSelectionRounds?: () => void;
  onOpenSpotRounds?: () => void;
  records: MeritRecord[];
  onAddRecords: (newRecords: MeritRecord[], replaceExisting?: boolean) => Promise<void>;
  onUpdateRecord: (updated: MeritRecord) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onResetSeedData: () => Promise<void>;
  onCleanDuplicates?: () => Promise<{ cleanedCount: number; totalRemaining: number }>;
  onClearDatabase?: (options?: { includeNotices?: boolean }) => Promise<{ deletedCount: number } | void>;
  notices?: AdmissionNotice[];
  onAddNotice?: (
    notice: Omit<AdmissionNotice, 'id' | 'createdAt' | 'updatedAt'>,
    file?: File | null
  ) => Promise<void>;
  onDeleteNotice?: (id: string) => Promise<void>;
  onTogglePinNotice?: (notice: AdmissionNotice) => Promise<void>;
  officerCredentials?: OfficerCredential[];
  onSaveOfficerCredentials?: (credentials: OfficerCredential[]) => Promise<void>;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  isOpen,
  onClose,
  currentUser,
  isAdmin: _isAdmin,
  adminSession,
  onAdminLogout,
  onOpenLoginModal: _onOpenLoginModal,
  onOpenOicReporting,
  onOpenOicSpotReporting,
  onOpenSelectionRounds,
  onOpenSpotRounds: _onOpenSpotRounds,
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
  officerCredentials: propOfficerCredentials,
  onSaveOfficerCredentials,
}) => {
  const [activeAdminTab, setActiveAdminTab] = useState<'merit' | 'officers' | 'notices'>('merit');

  const [targetPhase, setTargetPhase] = useState<PhaseType | ''>('');
  const [targetSection, setTargetSection] = useState<'selection' | 'spot' | ''>('');
  const [targetRound, setTargetRound] = useState<RoundType | ''>('');
  const [syncMode, setSyncMode] = useState<'replace' | 'merge'>('replace');
  const [isCleaningDuplicates, setIsCleaningDuplicates] = useState(false);
  const [isClearingDatabase, setIsClearingDatabase] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearNoticesAlso, setClearNoticesAlso] = useState(false);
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

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualAdmissionDate, setManualAdmissionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [manualMobile, setManualMobile] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualBoardName, setManualBoardName] = useState('CHSE, Odisha');
  const [manualStream, setManualStream] = useState<StreamType>('Science');
  const [manualMajorSubject, setManualMajorSubject] = useState('Physics');
  const [manualMaxMarks, setManualMaxMarks] = useState('600');
  const [manualMarksSecured, setManualMarksSecured] = useState('');
  const [manualPercentage, setManualPercentage] = useState('85.5');
  const [manualSocialCategory, setManualSocialCategory] = useState('GEN');
  const [manualSelectionCategory, setManualSelectionCategory] = useState('UR');
  const [manualRank, setManualRank] = useState('1');
  const [manualStatus, setManualStatus] = useState<CandidateStatus>('Selected');

  const [adminSearch, setAdminSearch] = useState('');

  const [localOfficerCredentials, setLocalOfficerCredentials] = useState<OfficerCredential[]>(() =>
    getStoredOfficerCredentials()
  );
  const officerCredentials = propOfficerCredentials ?? localOfficerCredentials;
  const [officerModalMode, setOfficerModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingOfficer, setEditingOfficer] = useState<OfficerCredential | null>(null);
  const [officerFormError, setOfficerFormError] = useState<string | null>(null);
  const [isSavingOfficer, setIsSavingOfficer] = useState(false);
  const [confirmDeleteOfficerId, setConfirmDeleteOfficerId] = useState<string | null>(null);
  const [confirmResetOfficers, setConfirmResetOfficers] = useState(false);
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

  const isSelectionConfigured = Boolean(
    targetPhase &&
      targetSection &&
      targetRound &&
      (targetSection === 'spot' || isSelectionRoundType(targetRound))
  );

  const getMissingConfigError = (actionLabel: string): string | null => {
    if (!targetPhase) {
      return `Please select an Admission Phase (Phase I, Phase II, or Phase III) first before ${actionLabel}.`;
    }
    if (!targetSection) {
      return `Please select a Target Section (Selection Round or Spot Reporting) before ${actionLabel}.`;
    }
    if (targetSection === 'selection' && (!targetRound || !isSelectionRoundType(targetRound))) {
      return `Please select a Selection Round (Round I, Round II, or Round III) before ${actionLabel}.`;
    }
    if (!targetRound) {
      return `Please select a Target Section & Round before ${actionLabel}.`;
    }
    return null;
  };

  const handleSelectSection = (section: 'selection' | 'spot') => {
    setTargetSection(section);
    setParseError(null);
    setParsedPreview(null);
    setFile(null);
    if (section === 'selection') {
      if (!isSelectionRoundType(targetRound)) {
        setTargetRound('');
      }
      setManualStatus('Selected');
    } else {
      setTargetRound('spot_round_1');
      setManualStatus('Spot Eligible');
    }
  };

  const handleSelectTargetRound = (round: RoundType) => {
    setTargetRound(round);
    setParseError(null);
    if (isSelectionRoundType(round)) {
      setManualStatus('Selected');
    } else if (round === 'waiting_list') {
      setManualStatus('Waiting');
    } else {
      setManualStatus('Spot Eligible');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    const missingErr = getMissingConfigError('uploading an Excel sheet');
    if (missingErr || !targetPhase || !targetRound) {
      setParseError(missingErr || 'Please complete Phase and Target Section & Round selection first.');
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
    const missingErr = getMissingConfigError('publishing student records');
    if (missingErr || !targetPhase || !targetRound) {
      setParseError(missingErr || 'Please complete Phase and Target Section & Round selection before publishing.');
      return;
    }
    setIsSaving(true);
    setParseError(null);
    try {
      const isSelectionRound = targetSection === 'selection';
      const effectiveRound: RoundType = isSelectionRound
        ? isSelectionRoundType(targetRound)
          ? targetRound
          : 'selection_round_1'
        : isSpotRoundType(targetRound)
        ? targetRound
        : 'spot_round_1';
      const defaultStatus: CandidateStatus = isSelectionRound
        ? 'Selected'
        : effectiveRound === 'waiting_list'
        ? 'Waiting'
        : 'Spot Eligible';
      const nowIso = new Date().toISOString();
      const candidatesToPublish: MeritRecord[] = parsedPreview.candidates.map((c, idx) => {
        if (isSelectionRound) {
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

      await onAddRecords(candidatesToPublish, syncMode === 'replace');

      const phaseLabel = formatPhaseLabel(targetPhase);
      const roundLabel = formatRoundLabel(effectiveRound);
      setSuccessMessage(
        isSelectionRound
          ? `Successfully synced ${candidatesToPublish.length} student records to ${phaseLabel} · ${roundLabel}! Sent exclusively to OIC Reporting Console.`
          : `Successfully synced ${candidatesToPublish.length} student records to ${phaseLabel} · ${roundLabel}! Sent exclusively to OIC Spot Reporting Console.`
      );
      setReflectedOicInfo({
        count: candidatesToPublish.length,
        roundName: `${phaseLabel} · ${roundLabel}`,
        section: isSelectionRound ? 'selection' : 'spot',
      });

      setFile(null);
      setParsedPreview(null);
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

  const handleConfirmClearDatabase = async () => {
    if (!onClearDatabase) return;
    setIsClearingDatabase(true);
    setParseError(null);
    try {
      const result = await onClearDatabase({ includeNotices: clearNoticesAlso });
      const count = result && typeof result.deletedCount === 'number' ? result.deletedCount : records.length;
      setShowClearConfirm(false);
      setClearNoticesAlso(false);
      setReflectedOicInfo(null);
      setParsedPreview(null);
      setFile(null);
      setSuccessMessage(
        count > 0
          ? `Cleared all ${count} student records${clearNoticesAlso ? ' and admission notices' : ''} from Firestore and local cache.`
          : `Database cleared${clearNoticesAlso ? ' (including admission notices)' : ''}. All student records have been removed.`
      );
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setShowClearConfirm(false);
      setParseError(err instanceof Error ? err.message : 'Failed to clear database');
    } finally {
      setIsClearingDatabase(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missingErr = getMissingConfigError('adding a candidate');
    if (missingErr || !targetPhase || !targetRound) {
      setParseError(missingErr || 'Please complete Phase and Target Section & Round selection before adding a candidate.');
      return;
    }
    if (!manualBarcode.trim() || !manualName.trim()) {
      setParseError('Please provide at least Barcode Number and Applicant Name.');
      return;
    }

    const parsedManualMax = parseFloat(manualMaxMarks);
    const parsedManualSecured = parseFloat(manualMarksSecured);
    const parsedManualPct = parseFloat(manualPercentage);
    const effectiveManualPct =
      !Number.isNaN(parsedManualPct)
        ? parsedManualPct
        : !Number.isNaN(parsedManualMax) && parsedManualMax > 0 && !Number.isNaN(parsedManualSecured) && parsedManualSecured >= 0
        ? Number(((parsedManualSecured / parsedManualMax) * 100).toFixed(2))
        : 80.0;

    const isSelectionManual = targetSection === 'selection';
    const effectiveManualRound: RoundType = isSelectionManual
      ? isSelectionRoundType(targetRound)
        ? targetRound
        : 'selection_round_1'
      : isSpotRoundType(targetRound)
      ? targetRound
      : 'spot_round_1';

    const newCandidate: MeritRecord = {
      id: `manual_${manualBarcode.trim()}_${Date.now()}`,
      barcodeNumber: manualBarcode.trim().toUpperCase(),
      applicantName: manualName.trim(),
      name: manualName.trim(),
      admissionDate: manualAdmissionDate.trim() || new Date().toISOString().split('T')[0],
      percentage: effectiveManualPct,
      ...(!Number.isNaN(parsedManualMax) && parsedManualMax > 0 ? { maxMarks: parsedManualMax } : {}),
      ...(!Number.isNaN(parsedManualSecured) && parsedManualSecured >= 0 ? { marksSecured: parsedManualSecured } : {}),
      socialCategory: manualSocialCategory.toUpperCase(),
      selectionCategory: manualSelectionCategory.toUpperCase(),
      mobileNumber: manualMobile.trim() || '9800000000',
      mobile: manualMobile.trim() || '9800000000',
      boardName: manualBoardName.trim() || 'CHSE, Odisha',
      stream: manualStream,
      majorSubject: manualMajorSubject.trim(),
      subject: manualMajorSubject.trim(),
      phase: targetPhase,
      roundType: effectiveManualRound,
      reportingConsole: isSelectionManual ? 'oic_reporting' : 'oic_spot_reporting',
      category: manualSocialCategory.toUpperCase(),
      email: manualEmail.trim() || `${manualName.toLowerCase().replace(/\s+/g, '.')}@admission.in`,
      rank: parseInt(manualRank, 10) || 1,
      status: manualStatus,
      reportingDate: manualAdmissionDate.trim() || '2026-11-06',
      reportingTime: '10:00 AM - 01:00 PM',
      ...(isSelectionManual
        ? {}
        : {
            waitingRank: manualRank.trim() || '1',
            spotDestination: 'oic_spot_console' as const,
          }),
      notes: 'Manually added by admission officer.',
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setParseError(null);
    try {
      await onAddRecords([newCandidate]);
      setShowManualForm(false);
      const phaseLabel = formatPhaseLabel(targetPhase);
      const roundLabel = formatRoundLabel(effectiveManualRound);
      setSuccessMessage(
        `Candidate ${manualName} added to ${phaseLabel} · ${roundLabel} and sent exclusively to ${
          isSelectionManual ? 'OIC Reporting Console' : 'OIC Spot Reporting Console'
        }!`
      );
      setReflectedOicInfo({
        count: 1,
        roundName: `${phaseLabel} · ${roundLabel}`,
        section: isSelectionManual ? 'selection' : 'spot',
      });
      setManualBarcode('');
      setManualName('');
      setManualMobile('');
      setManualEmail('');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to add candidate');
    } finally {
      setIsSaving(false);
    }
  };

  const persistOfficerCredentials = async (nextList: OfficerCredential[]) => {
    setLocalOfficerCredentials(nextList);
    saveOfficerCredentials(nextList);
    if (onSaveOfficerCredentials) {
      await onSaveOfficerCredentials(nextList);
    }
  };

  const handleOpenAddOfficer = () => {
    setOfficerModalMode('add');
    setEditingOfficer(null);
    setOfficerFormError(null);
    setFormOfficerName('');
    setFormLoginId('');
    setFormPassword('');
    setFormDesk('');
    setFormRole('OIC reporting');
  };

  const handleOpenEditOfficer = (officer: OfficerCredential) => {
    setOfficerModalMode('edit');
    setEditingOfficer(officer);
    setOfficerFormError(null);
    setFormOfficerName(officer.officerName);
    setFormLoginId(officer.loginId);
    setFormPassword(officer.password);
    setFormDesk(officer.desk);
    setFormRole(officer.role);
  };

  const handleCloseOfficerModal = () => {
    if (isSavingOfficer) return;
    setOfficerModalMode(null);
    setEditingOfficer(null);
    setOfficerFormError(null);
  };

  const handleSaveOfficerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officerModalMode) return;

    const cleanName = formOfficerName.trim();
    const cleanLoginId = formLoginId.trim();
    const cleanPassword = formPassword.trim();
    const cleanDesk = formDesk.trim() || `${formRole} Desk`;

    if (!cleanName || !cleanLoginId || !cleanPassword) {
      setOfficerFormError('Officer Name, Staff Login ID, and Security Password are required.');
      return;
    }

    const normalizedLogin = cleanLoginId.toLowerCase();
    const normalizedShort = normalizedLogin.split('@')[0];

    const duplicate = officerCredentials.find((item) => {
      if (officerModalMode === 'edit' && editingOfficer && item.id === editingOfficer.id) {
        return false;
      }
      const itemLogin = item.loginId.trim().toLowerCase();
      const itemShort = itemLogin.split('@')[0];
      return itemLogin === normalizedLogin || itemShort === normalizedShort;
    });

    if (
      duplicate ||
      normalizedLogin === SUPER_ADMIN_CREDENTIAL.loginId.toLowerCase() ||
      normalizedShort === 'admin' ||
      normalizedShort === 'pcb_admin'
    ) {
      setOfficerFormError(
        `Login ID "${cleanLoginId}" (or username "${normalizedShort}") already exists. Please use a unique ID.`
      );
      return;
    }

    setIsSavingOfficer(true);
    setOfficerFormError(null);
    const nowIso = new Date().toISOString();

    try {
      let nextList: OfficerCredential[];
      if (officerModalMode === 'edit' && editingOfficer) {
        nextList = officerCredentials.map((item) =>
          item.id === editingOfficer.id
            ? {
                ...item,
                officerName: cleanName,
                loginId: cleanLoginId,
                password: cleanPassword,
                desk: cleanDesk,
                role: formRole,
                updatedAt: nowIso,
              }
            : item
        );
      } else {
        const existingIds = new Set(officerCredentials.map((c) => c.id));
        const newId = createOfficerCredentialId(cleanLoginId, existingIds);
        const newCred: OfficerCredential = {
          id: newId,
          officerName: cleanName,
          loginId: cleanLoginId,
          password: cleanPassword,
          desk: cleanDesk,
          role: formRole,
          active: true,
          order: officerCredentials.length + 1,
          updatedAt: nowIso,
        };
        nextList = [...officerCredentials, newCred];
      }

      await persistOfficerCredentials(nextList);
      setOfficerModalMode(null);
      setEditingOfficer(null);
      setOfficerSuccessMessage(
        officerModalMode === 'add'
          ? `Added new ID "${cleanLoginId}" for ${cleanName} (${formRole}) and synced across all users!`
          : `Updated credentials for "${cleanName}" (${formRole}) and synced across all users!`
      );
      setTimeout(() => setOfficerSuccessMessage(null), 4000);
    } finally {
      setIsSavingOfficer(false);
    }
  };

  const handleToggleOfficerActive = async (id: string) => {
    const updatedList = officerCredentials.map((item) => {
      if (item.id === id) {
        return { ...item, active: !item.active, updatedAt: new Date().toISOString() };
      }
      return item;
    });
    await persistOfficerCredentials(updatedList);
  };

  const handleDeleteOfficer = async (id: string) => {
    if (officerCredentials.length <= 1) return;
    const target = officerCredentials.find((c) => c.id === id);
    const nextList = officerCredentials
      .filter((c) => c.id !== id)
      .map((item, idx) => ({ ...item, order: idx + 1 }));
    setConfirmDeleteOfficerId(null);
    await persistOfficerCredentials(nextList);
    if (target) {
      setOfficerSuccessMessage(`Removed ID "${target.loginId}" and synced across all users.`);
      setTimeout(() => setOfficerSuccessMessage(null), 3500);
    }
  };

  const handleResetToDefaultOfficerSets = async () => {
    setConfirmResetOfficers(false);
    const defaults = resetOfficerCredentialsToDefault();
    await persistOfficerCredentials(defaults);
    setOfficerSuccessMessage('Reset all officer login sets to official defaults and synced across all users.');
    setTimeout(() => setOfficerSuccessMessage(null), 3500);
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
              {reflectedOicInfo && (
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {reflectedOicInfo.section === 'selection' && onOpenSelectionRounds && (
                    <button
                      type="button"
                      onClick={onOpenSelectionRounds}
                      className="px-3.5 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-bold text-xs rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      View in Selection Rounds & Status
                    </button>
                  )}
                  {reflectedOicInfo.section === 'spot' && onOpenOicSpotReporting && (
                    <button
                      type="button"
                      onClick={onOpenOicSpotReporting}
                      className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                      <span>Open OIC Spot Reporting Console</span>
                    </button>
                  )}
                  {reflectedOicInfo.section === 'selection' && onOpenOicReporting && (
                    <button
                      type="button"
                      onClick={onOpenOicReporting}
                      className="px-3.5 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-cobalt-950" />
                      <span>OIC Reporting Console</span>
                    </button>
                  )}
                </div>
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
                    Admin can edit IDs, passwords, and desk allocations for <strong>&apos;OIC reporting&apos;</strong>, <strong>&apos;OIC spot reporting&apos;</strong>, <strong>&apos;OIC roll no&apos;</strong>, and <strong>&apos;Verifying Officer&apos;</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenAddOfficer}
                    className="px-3.5 py-2 text-xs text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5 text-cobalt-950" />
                    <span>Add Officer ID</span>
                  </button>

                  {!confirmResetOfficers ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetOfficers(true)}
                      className="px-3.5 py-2 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-acid-400" />
                      <span>Reset Sets to Default</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-1">
                      <span className="text-[11px] font-semibold text-rose-900">Reset all to defaults?</span>
                      <button
                        type="button"
                        onClick={handleResetToDefaultOfficerSets}
                        className="px-2 py-1 text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-snow-50 rounded cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetOfficers(false)}
                        className="px-2 py-1 text-[11px] font-semibold bg-snow-50 hover:bg-snow-200 text-cobalt-900 border border-cobalt-200 rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {officerCredentials.map((officer, index) => {
                  const isVisible = visiblePasswordIds[officer.id];
                  const isConfirmingDelete = confirmDeleteOfficerId === officer.id;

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

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOfficer(officer)}
                            className="px-2.5 py-1.5 text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg transition-colors cursor-pointer text-xs font-bold flex items-center gap-1 shadow-xs"
                            title="Edit this officer login ID and password"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-cobalt-950" />
                            <span>Edit</span>
                          </button>

                          {officerCredentials.length > 1 && (
                            isConfirmingDelete ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOfficer(officer.id)}
                                  className="px-2 py-1.5 bg-rose-600 hover:bg-rose-700 text-snow-50 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOfficerId(null)}
                                  className="px-2 py-1.5 bg-snow-50 hover:bg-snow-100 text-cobalt-900 border border-cobalt-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOfficerId(officer.id)}
                                className="p-1.5 rounded-lg bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-rose-600 hover:to-rose-700 text-snow-50 transition-colors cursor-pointer"
                                title="Delete this officer login ID"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-snow-50" />
                              </button>
                            )
                          )}
                        </div>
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
                          {officer.role === 'Super Admin'
                            ? 'Powers: Central Admin Console & Officer Keystore'
                            : officer.role === 'OIC spot reporting'
                            ? 'Powers: Spot reporting & waiting-rank verification'
                            : officer.role === 'OIC reporting'
                            ? 'Powers: Physical reporting & daily token desk'
                            : officer.role === 'Verifying Officer'
                            ? 'Powers: Original document scrutiny & approvals'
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
                      <span>
                        {targetSection === 'spot'
                          ? 'Upload Spot Reporting Excel Sheet (With Waiting Rank)'
                          : 'Upload SAMS Merit Excel Sheet (10 Admission Fields)'}
                      </span>
                    </h3>
                    <p className="text-xs text-cobalt-800 mt-1 leading-relaxed">
                      {targetSection === 'spot' ? (
                        <>
                          Automatically imports and maps: <strong className="text-cobalt-950">Barcode No</strong>,{' '}
                          <strong className="text-cobalt-950">Applicant Name</strong>,{' '}
                          <strong className="text-cobalt-950">Waiting Rank</strong>,{' '}
                          <strong className="text-cobalt-950">Maximum Mark</strong>,{' '}
                          <strong className="text-cobalt-950">Secure Mark</strong>,{' '}
                          <strong className="text-cobalt-950">Mark(%)</strong>,{' '}
                          <strong className="text-cobalt-950">Social Category</strong>,{' '}
                          <strong className="text-cobalt-950">Mobile Number</strong>,{' '}
                          <strong className="text-cobalt-950">Board Name</strong>,{' '}
                          <strong className="text-cobalt-950">Stream</strong>, and{' '}
                          <strong className="text-cobalt-950">Major Subject</strong>.
                        </>
                      ) : (
                        <>
                          Automatically imports and maps: <strong className="text-cobalt-950">Barcode No</strong>,{' '}
                          <strong className="text-cobalt-950">Applicant Name</strong>, <strong className="text-cobalt-950">Admission Date</strong>,{' '}
                          <strong className="text-cobalt-950">Mark(%)</strong>, <strong className="text-cobalt-950">Social Category</strong>,{' '}
                          <strong className="text-cobalt-950">Selection Category</strong>, <strong className="text-cobalt-950">Mobile Number</strong>,{' '}
                          <strong className="text-cobalt-950">Board Name</strong>, <strong className="text-cobalt-950">Stream</strong>, and{' '}
                          <strong className="text-cobalt-950">Major Subject</strong>.
                        </>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(targetSection === 'spot'
                        ? [
                            '1. Barcode No',
                            '2. Applicant Name',
                            '3. Waiting Rank',
                            '4. Maximum Mark',
                            '5. Secure Mark',
                            '6. Mark(%)',
                            '7. Social Category',
                            '8. Mobile Number',
                            '9. Board Name',
                            '10. Stream',
                            '11. Major Subject',
                          ]
                        : [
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
                          ]
                      ).map((fieldBadge, idx) => (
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
                      onClick={() => downloadSampleTemplate(targetRound || (targetSection === 'spot' ? 'Spot_Reporting' : 'Selection_Round'))}
                      className="px-3.5 py-2 text-xs text-snow-50 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      title={
                        targetSection === 'spot'
                          ? 'Download Spot Reporting Excel template with Waiting Rank column'
                          : 'Download blank sample Excel template with 10 exact column headers'
                      }
                    >
                      <Download className="w-3.5 h-3.5 text-acid-400" />
                      <span>{targetSection === 'spot' ? 'Download Spot Template' : 'Download 10-Field Template'}</span>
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

                {/* Step 1: Compulsory Phase Selector -> Step 2: Target Section (Selection Round vs Spot Reporting) & Round -> Sync Mode */}
                <div className="space-y-3 pt-1">
                  {/* First: Compulsory Admission Phase Selection */}
                  <div
                    className={`rounded-xl p-3 border transition-colors ${
                      !targetPhase
                        ? 'bg-amber-50/90 border-amber-300'
                        : 'bg-snow-50 border-cobalt-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-cobalt-950 font-bold">
                          1. Admission Phase <span className="text-rose-600">*</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                            targetPhase
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {targetPhase ? `Selected: ${formatPhaseLabel(targetPhase)}` : 'Required — Choose Phase'}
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
                            className={`px-3.5 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap cursor-pointer ${
                              targetPhase === p.id
                                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm ring-1 ring-acid-600'
                                : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {!targetPhase && (
                      <p className="text-[11px] text-amber-900 font-medium mt-1.5">
                        Compulsory: Select Phase I, Phase II, or Phase III before uploading an Excel sheet or adding candidates.
                      </p>
                    )}
                  </div>

                  {/* Second: Compulsory Target Section (Selection Round vs Spot Reporting), Compulsory Round Picker & Sync Mode */}
                  <div
                    className={`rounded-xl p-3 border transition-colors ${
                      !targetSection || (targetSection === 'selection' && !targetRound)
                        ? 'bg-amber-50/90 border-amber-300'
                        : 'bg-snow-50 border-cobalt-200'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-wrap">
                        <span className="text-xs text-cobalt-950 font-bold whitespace-nowrap">
                          2. Target Section &amp; Round <span className="text-rose-600">*</span>:
                        </span>

                        {/* Section Choice: Selection Round vs Spot Reporting */}
                        <div className="flex items-center gap-1.5 bg-snow-200 p-1 rounded-lg border border-cobalt-200">
                          <button
                            type="button"
                            onClick={() => handleSelectSection('selection')}
                            className={`px-3 py-1.5 rounded-md text-xs transition-all whitespace-nowrap cursor-pointer ${
                              targetSection === 'selection'
                                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                                : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                            }`}
                          >
                            Selection Round
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectSection('spot')}
                            className={`px-3 py-1.5 rounded-md text-xs transition-all whitespace-nowrap cursor-pointer ${
                              targetSection === 'spot'
                                ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                                : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                            }`}
                          >
                            Spot Reporting
                          </button>
                        </div>

                        {/* Conditional Round Choice (Selection Round only; Spot Reporting has no sub-buttons) */}
                        {targetSection === 'selection' && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-cobalt-800">
                              Round <span className="text-rose-600">*</span>:
                            </span>
                            {SELECTION_ROUNDS.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => handleSelectTargetRound(r.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap cursor-pointer ${
                                  targetRound === r.id
                                    ? 'bg-cobalt-900 text-acid-300 font-bold border border-cobalt-950 shadow-xs'
                                    : 'bg-snow-200 hover:bg-cobalt-100 text-cobalt-950 font-semibold border border-cobalt-200'
                                }`}
                              >
                                {r.shortLabel}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 bg-snow-200 p-1 rounded-lg border border-cobalt-200 flex-wrap self-start lg:self-auto">
                        <span className="text-[11px] text-cobalt-800 pl-1.5 font-bold">Sync Mode:</span>
                        <button
                          type="button"
                          onClick={() => setSyncMode('replace')}
                          className={`px-2.5 py-1.5 rounded text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                            syncMode === 'replace'
                              ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-xs'
                              : 'bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 font-semibold'
                          }`}
                          title="Replaces records for target phase & round - eliminates duplicate rows"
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
                          Merge &amp; Update
                        </button>
                      </div>
                    </div>

                    {!targetSection ? (
                      <p className="text-[11px] text-amber-900 font-medium mt-1.5">
                        Compulsory: Select Selection Round or Spot Reporting before uploading an Excel sheet or adding candidates.
                      </p>
                    ) : (
                      targetSection === 'selection' &&
                      !targetRound && (
                        <p className="text-[11px] text-amber-900 font-medium mt-1.5">
                          Compulsory: Select Round I, Round II, or Round III before uploading an Excel sheet or adding candidates.
                        </p>
                      )
                    )}
                  </div>
                </div>

                <div
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                    isSelectionConfigured
                      ? 'border-cobalt-300 hover:border-cobalt-600 bg-snow-50'
                      : 'border-amber-300 bg-snow-50/70'
                  }`}
                >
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
                      {isSelectionConfigured && targetPhase && targetRound
                        ? `Target: ${formatPhaseLabel(targetPhase)} · ${formatRoundLabel(targetRound)} → ${
                            targetSection === 'selection' ? 'OIC Reporting Console' : 'OIC Spot Reporting Console'
                          }`
                        : !targetPhase
                        ? 'Compulsory: Select Admission Phase (Phase I, Phase II, or Phase III) above first'
                        : !targetSection
                        ? 'Compulsory: Select Target Section (Selection Round or Spot Reporting) above first'
                        : 'Compulsory: Select Round I, Round II, or Round III above first'}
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
                        {targetPhase && targetRound && (
                          <span className="text-[10px] font-mono font-bold text-cobalt-950 bg-snow-200 border border-cobalt-300 px-2 py-0.5 rounded-md">
                            {formatPhaseLabel(targetPhase)} · {formatRoundLabel(targetRound)}
                          </span>
                        )}
                        {targetRound && (
                          <span className="text-[10px] font-mono font-bold text-cobalt-950 bg-acid-300 border border-acid-500 px-2 py-0.5 rounded-md">
                            → {targetSection === 'selection' ? 'OIC Reporting Console' : 'OIC Spot Reporting Console'}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={handleConfirmImport}
                        disabled={isSaving || !isSelectionConfigured}
                        className="px-4 py-2 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer shadow-sm"
                      >
                        {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-cobalt-950" /> : <CheckCircle2 className="w-3.5 h-3.5 text-cobalt-950" />}
                        <span>
                          {targetSection === 'selection'
                            ? 'Confirm & Send to OIC Reporting Console'
                            : 'Confirm & Send to OIC Spot Reporting Console'}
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
                            <th className="py-2.5 px-3">
                              {targetSection === 'spot' ? 'Waiting Rank' : '3. Admission Date'}
                            </th>
                            {targetSection === 'spot' && (
                              <>
                                <th className="py-2.5 px-3">Maximum Mark</th>
                                <th className="py-2.5 px-3">Secure Mark</th>
                              </>
                            )}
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
                          {parsedPreview.candidates.slice(0, 10).map((c, i) => (
                            <tr key={i} className="hover:bg-cobalt-50/70">
                              <td className="py-2 px-3 text-cobalt-700 tabular-nums">{i + 1}</td>
                              <td className="py-2 px-3 text-cobalt-950 font-bold">{c.barcodeNumber}</td>
                              <td className="py-2 px-3 text-cobalt-950 font-sans font-semibold">{c.applicantName || c.name}</td>
                              <td className="py-2 px-3 text-cobalt-800">
                                {targetSection === 'spot' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-bold tabular-nums">
                                    {c.waitingRank
                                      ? /^\d+$/.test(String(c.waitingRank).trim())
                                        ? `#${String(c.waitingRank).trim()}`
                                        : c.waitingRank
                                      : c.rank
                                      ? `#${c.rank}`
                                      : '-'}
                                  </span>
                                ) : (
                                  c.admissionDate || c.reportingDate || 'N/A'
                                )}
                              </td>
                              {targetSection === 'spot' && (
                                <>
                                  <td className="py-2 px-3 text-cobalt-900 font-bold tabular-nums">
                                    {typeof c.maxMarks === 'number' && c.maxMarks > 0 ? c.maxMarks : '-'}
                                  </td>
                                  <td className="py-2 px-3 text-cobalt-900 font-bold tabular-nums">
                                    {typeof c.marksSecured === 'number' && c.marksSecured >= 0 ? c.marksSecured : '-'}
                                  </td>
                                </>
                              )}
                              <td className="py-2 px-3 text-cobalt-950 font-bold tabular-nums">{c.percentage}%</td>
                              <td className="py-2 px-3">
                                <span className="px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 text-[10px]">
                                  {c.socialCategory || c.category || 'GEN'}
                                </span>
                              </td>
                              {targetSection !== 'spot' && (
                                <td className="py-2 px-3">
                                  <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 text-[10px]">
                                    {c.selectionCategory || 'UR'}
                                  </span>
                                </td>
                              )}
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
                    <span>
                      Add Individual Candidate to {targetPhase ? formatPhaseLabel(targetPhase) : 'Phase (Required)'} ·{' '}
                      {targetRound ? formatRoundLabel(targetRound) : 'Section & Round (Required)'} (10 Fields)
                    </span>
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

                    {targetSection === 'spot' ? (
                      <div>
                        <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Waiting Rank *</label>
                        <input
                          type="text"
                          required
                          value={manualRank}
                          onChange={(e) => setManualRank(e.target.value)}
                          placeholder="e.g. 1 or WL-05"
                          className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                        />
                      </div>
                    ) : (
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
                    )}

                    {targetSection === 'spot' && (
                      <>
                        <div>
                          <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Maximum Mark</label>
                          <input
                            type="number"
                            step="0.01"
                            min={1}
                            value={manualMaxMarks}
                            onChange={(e) => {
                              const nextMax = e.target.value;
                              setManualMaxMarks(nextMax);
                              const m = parseFloat(nextMax);
                              const s = parseFloat(manualMarksSecured);
                              if (!Number.isNaN(m) && m > 0 && !Number.isNaN(s) && s >= 0) {
                                setManualPercentage(Number(((s / m) * 100).toFixed(2)).toString());
                              }
                            }}
                            placeholder="e.g. 600"
                            className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Secure Mark</label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={manualMarksSecured}
                            onChange={(e) => {
                              const nextSec = e.target.value;
                              setManualMarksSecured(nextSec);
                              const m = parseFloat(manualMaxMarks);
                              const s = parseFloat(nextSec);
                              if (!Number.isNaN(m) && m > 0 && !Number.isNaN(s) && s >= 0) {
                                setManualPercentage(Number(((s / m) * 100).toFixed(2)).toString());
                              }
                            }}
                            placeholder="e.g. 480"
                            className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                          />
                        </div>
                      </>
                    )}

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
                      <label className="text-[11px] font-bold text-cobalt-900 block mb-1">
                        {targetSection === 'spot' ? 'Social Category' : '5. Social Category'}
                      </label>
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

                    {targetSection !== 'spot' && (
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
                    )}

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

                    {targetSection !== 'spot' && (
                      <div>
                        <label className="text-[11px] font-bold text-cobalt-900 block mb-1">Merit Rank</label>
                        <input
                          type="number"
                          value={manualRank}
                          onChange={(e) => setManualRank(e.target.value)}
                          className="w-full bg-snow-50 border border-cobalt-200 rounded-lg px-3 py-2 text-xs text-cobalt-950 focus:outline-none focus:border-cobalt-600 font-mono"
                        />
                      </div>
                    )}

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
                        onClick={() => setShowClearConfirm(true)}
                        disabled={isClearingDatabase}
                        className="px-3 py-1.5 text-xs text-snow-50 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-rose-600 hover:to-rose-700 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                        title="Permanently clear all student records from database and local storage"
                      >
                        {isClearingDatabase ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-snow-50" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 text-snow-50" />
                        )}
                        <span className="hidden sm:inline">
                          {isClearingDatabase ? 'Clearing...' : 'Clear All Database'}
                        </span>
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
                        <th className="py-2.5 px-3">Admission Date / Waiting Rank</th>
                        <th className="py-2.5 px-3">Maximum Mark</th>
                        <th className="py-2.5 px-3">Secure Mark</th>
                        <th className="py-2.5 px-3">Mark(%)</th>
                        <th className="py-2.5 px-3">Social / Selection</th>
                        <th className="py-2.5 px-3">Mobile Number</th>
                        <th className="py-2.5 px-3">Board Name</th>
                        <th className="py-2.5 px-3">Stream & Major Subject</th>
                        <th className="py-2.5 px-3">Phase &amp; Round</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cobalt-100 text-cobalt-900">
                      {filteredAdminRecords.slice(0, 50).map((r) => (
                        <tr key={r.id} className="hover:bg-cobalt-50/70">
                          <td className="py-2 px-3 font-mono text-cobalt-950 font-bold">{r.barcodeNumber}</td>
                          <td className="py-2 px-3 font-semibold text-cobalt-950">{r.applicantName || r.name}</td>
                          <td className="py-2 px-3 font-mono text-cobalt-800 text-[11px]">
                            {isSpotRoundType(r.roundType) ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-bold tabular-nums">
                                WL{' '}
                                {r.waitingRank
                                  ? /^\d+$/.test(String(r.waitingRank).trim())
                                    ? `#${String(r.waitingRank).trim()}`
                                    : r.waitingRank
                                  : r.rank
                                  ? `#${r.rank}`
                                  : '-'}
                              </span>
                            ) : (
                              r.admissionDate || r.reportingDate || 'N/A'
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-cobalt-900 font-semibold tabular-nums">
                            {typeof r.maxMarks === 'number' && r.maxMarks > 0 ? r.maxMarks : '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-cobalt-900 font-semibold tabular-nums">
                            {typeof r.marksSecured === 'number' && r.marksSecured >= 0 ? r.marksSecured : '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-cobalt-950 font-bold tabular-nums">{r.percentage}%</td>
                          <td className="py-2 px-3">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-snow-200 border border-cobalt-200 text-cobalt-900 mr-1">
                              {r.socialCategory || r.category || 'GEN'}
                            </span>
                            {!isSpotRoundType(r.roundType) && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cobalt-50 text-cobalt-950 border border-cobalt-200">
                                {r.selectionCategory || 'UR'}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-cobalt-800 text-[11px]">{r.mobileNumber || r.mobile}</td>
                          <td className="py-2 px-3 text-cobalt-800 text-[11px]">{r.boardName || 'CHSE, Odisha'}</td>
                          <td className="py-2 px-3 text-[11px]">
                            <span className="text-cobalt-950 font-semibold">{r.stream}</span> -{' '}
                            <span className="text-cobalt-800">{r.majorSubject || r.subject}</span>
                          </td>
                          <td className="py-2 px-3 text-[11px] font-mono text-cobalt-800">
                            <span className="px-1.5 py-0.5 rounded bg-cobalt-50 border border-cobalt-200 text-cobalt-950 font-bold mr-1">
                              {formatPhaseLabel(getRecordPhase(r))}
                            </span>
                            <span>{formatRoundLabel(r.roundType)}</span>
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

        {/* Add / Edit Officer Modal Dialog */}
        {officerModalMode && (
          <div className="fixed inset-0 z-60 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
              <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-acid-400" />
                  <h3 className="text-sm font-bold text-snow-50 font-outfit">
                    {officerModalMode === 'add' ? 'Add New Officer Login ID' : 'Edit Officer Login Credentials'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCloseOfficerModal}
                  disabled={isSavingOfficer}
                  className="p-1.5 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveOfficerSubmit} className="p-5 space-y-3.5 text-xs">
                {officerFormError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg text-[11px] text-rose-900 font-medium flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{officerFormError}</span>
                  </div>
                )}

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
                    <option value="OIC spot reporting">OIC spot reporting (Spot Reporting & Waiting Rank Desk)</option>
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
                    placeholder="e.g. oic.reporting3@panchayatcollege.ac.in"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 font-mono focus:outline-none focus:border-cobalt-600"
                  />
                  <span className="text-[10px] text-cobalt-700 mt-0.5 block">
                    Officer can login using this full ID or short username ({formLoginId.trim() ? formLoginId.trim().split('@')[0] : 'username'})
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
                    placeholder="e.g. OIC Reporting Desk-3 (Science Block)"
                    className="w-full bg-snow-200 border border-cobalt-200 rounded-lg px-3 py-2 text-cobalt-950 focus:outline-none focus:border-cobalt-600"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-cobalt-200">
                  <button
                    type="button"
                    onClick={handleCloseOfficerModal}
                    disabled={isSavingOfficer}
                    className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingOfficer}
                    className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-cobalt-950" />
                    <span>
                      {isSavingOfficer
                        ? 'Syncing...'
                        : officerModalMode === 'add'
                        ? 'Add Officer ID'
                        : 'Save Credentials'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Clear All Database Confirmation Modal */}
        {showClearConfirm &&
          createPortal(
            <div className="fixed inset-0 z-50 bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
                <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-900 via-cobalt-800 to-cobalt-700 text-snow-50">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-acid-400" />
                    <h3 className="text-sm font-bold text-snow-50 font-outfit">
                      Confirm Clear All Database
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => !isClearingDatabase && setShowClearConfirm(false)}
                    disabled={isClearingDatabase}
                    className="p-1.5 bg-cobalt-950/60 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs text-cobalt-900">
                  <p className="leading-relaxed">
                    Are you sure you want to permanently clear all{' '}
                    <strong className="text-cobalt-950 font-mono">{records.length}</strong> student merit records,
                    token logs, and cached entries from Firestore and local storage? This action cannot be undone.
                  </p>

                  {notices.length > 0 && (
                    <label className="flex items-center gap-2.5 p-3 rounded-xl bg-snow-200 border border-cobalt-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clearNoticesAlso}
                        onChange={(e) => setClearNoticesAlso(e.target.checked)}
                        disabled={isClearingDatabase}
                        className="w-4 h-4 accent-cobalt-700 rounded cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-cobalt-950">
                        Also clear all uploaded Admission Notices ({notices.length})
                      </span>
                    </label>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-cobalt-200">
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(false)}
                      disabled={isClearingDatabase}
                      className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-snow-50 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmClearDatabase}
                      disabled={isClearingDatabase}
                      className="px-4 py-2 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-snow-50 font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {isClearingDatabase ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-snow-50" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-snow-50" />
                      )}
                      <span>{isClearingDatabase ? 'Clearing...' : 'Yes, Clear All Database'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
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
