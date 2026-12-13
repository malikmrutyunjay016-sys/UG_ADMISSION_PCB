/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  auth, 
  db, 
  onAuthStateChanged, 
  User, 
  collection, 
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  doc, 
  getDocs,
  query,
  orderBy,
  limit,
} from './firebase';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { MeritRecord, VacancySeat, DocumentItem, AdmissionNotice } from './types/admission';
import { INITIAL_MERIT_RECORDS, VACANCY_DATA } from './data/seedData';
import { syncRecordsWithLedger, isMarkedReportedByOic } from './utils/tokenManager';
import { saveNoticeFile, deleteNoticeFile } from './utils/noticeFiles';
import { Navbar, NavTab } from './components/Navbar';
import { AdmissionNoticesModal } from './components/AdmissionNoticesModal';
import { HeroSection } from './components/HeroSection';
import { SelectionRoundsView } from './components/SelectionRoundsView';
import { SpotWaitingRoundsView } from './components/SpotWaitingRoundsView';
import { GuidelinesSection } from './components/GuidelinesSection';
import { AdminPortal } from './components/AdminPortal';
import { AdminLoginModal, AdminSession } from './components/AdminLoginModal';
import { AdminLoginCard } from './components/AdminLoginCard';
import { StatusTrackerModal } from './components/StatusTrackerModal';
import { OicReportingConsole } from './components/OicReportingConsole';
import { VerificationOfficerConsole } from './components/VerificationOfficerConsole';
import { OicRollNumberConsole } from './components/OicRollNumberConsole';
import { ExcelUploadSection } from './components/ExcelUploadSection';
import { AdmissionMetrics } from './components/AdmissionMetrics';
import { Footer } from './components/Footer';
import { isVerifiedForRollAllotment } from './utils/authCredentials';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  
  // Navigation: All sections including OIC and Admin are top-level pages
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  // Modals state (student tracker & admission notices)
  const [isTrackerOpen, setIsTrackerOpen] = useState(false);
  const [trackerQuery, setTrackerQuery] = useState('');
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isNoticesModalOpen, setIsNoticesModalOpen] = useState(false);
  const [noticeModalInitialId, setNoticeModalInitialId] = useState<string | null>(null);
  const [noticeModalUploadMode, setNoticeModalUploadMode] = useState(false);

  // Admin session state from local ID/Password authentication
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() => {
    try {
      const saved = localStorage.getItem('pcb_admin_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Merit records (synced with Firestore and localStorage fallback)
  const [meritRecords, setMeritRecords] = useState<MeritRecord[]>(() => {
    try {
      const saved = localStorage.getItem('pcb_merit_records');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return syncRecordsWithLedger(parsed);
        }
      }
    } catch {
      // ignore
    }
    return syncRecordsWithLedger(INITIAL_MERIT_RECORDS);
  });
  const [vacancies] = useState<VacancySeat[]>(VACANCY_DATA);

  // Admission Notices (synced with Firestore + localStorage fallback)
  const [admissionNotices, setAdmissionNotices] = useState<AdmissionNotice[]>(() => {
    try {
      const saved = localStorage.getItem('pcb_admission_notices');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Auth observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Check if current user is admin (Super Admin central authority)
  // Authorized either via Admin ID/Password session (Super Admin) OR Google Admin email
  const isAdmin = Boolean(
    adminSession?.role === 'Super Admin' ||
    currentUser?.email === 'malikmrutyunjay016@gmail.com' ||
    (currentUser && currentUser.email?.endsWith('@panchayatcollege.ac.in') && !currentUser.email?.includes('rollno') && !currentUser.email?.includes('reporting'))
  );

  // Check if current user can access OIC Reporting Console:
  // Strictly restricted to 'OIC reporting' officers or central Admin
  const canAccessOicReporting = Boolean(
    isAdmin ||
    adminSession?.role === 'Super Admin' ||
    adminSession?.role === 'OIC reporting' ||
    currentUser?.email === 'malikmrutyunjay016@gmail.com' ||
    (currentUser && currentUser.email?.toLowerCase().includes('reporting') && currentUser.email?.endsWith('@panchayatcollege.ac.in'))
  );

  // Check if current user can access Verification Officer Console:
  // Strictly restricted to 'Verifying Officer' or central Admin
  const canAccessVerification = Boolean(
    isAdmin ||
    adminSession?.role === 'Super Admin' ||
    adminSession?.role === 'Verifying Officer' ||
    currentUser?.email === 'malikmrutyunjay016@gmail.com' ||
    (currentUser && currentUser.email?.toLowerCase().includes('verify') && currentUser.email?.endsWith('@panchayatcollege.ac.in'))
  );

  // Check if current user can access OIC Roll Number Console:
  // Strictly restricted to 'OIC roll no' officers or central Admin
  const canAccessOicRollNo = Boolean(
    isAdmin ||
    adminSession?.role === 'Super Admin' ||
    adminSession?.role === 'OIC roll no' ||
    currentUser?.email === 'malikmrutyunjay016@gmail.com' ||
    (currentUser && currentUser.email?.toLowerCase().includes('rollno') && currentUser.email?.endsWith('@panchayatcollege.ac.in'))
  );

  // Total count of applicants marked reported in OIC reporting console for badge indicator
  const reportingApplicantsCount = meritRecords.filter(isMarkedReportedByOic).length;

  // Total count of verified applicants transferred to OIC Roll Number Console
  const verifiedApplicantsCount = meritRecords.filter(isVerifiedForRollAllotment).length;

  const handleAdminLoginSuccess = (session: AdminSession) => {
    setAdminSession(session);
    if (session.role === 'OIC roll no') {
      setActiveTab('rollno');
    } else if (session.role === 'Verifying Officer') {
      setActiveTab('verification');
    } else if (session.role === 'OIC reporting') {
      setActiveTab('oic');
    } else {
      setActiveTab('admin');
    }
  };

  const handleAdminLogout = () => {
    setAdminSession(null);
    try {
      localStorage.removeItem('pcb_admin_session');
    } catch {
      // ignore
    }
  };

  // Helper to sanitize Firestore document IDs
  const getSafeDocId = (rec: { barcodeNumber?: string; id?: string }) => {
    const raw = (rec.barcodeNumber || rec.id || `rec_${Date.now()}`).trim();
    return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  };

  // Firestore sync for merit_records with automatic student deduplication
  useEffect(() => {
    const path = 'merit_records';
    try {
      const recordsCol = collection(db, path);
      const unsubscribe = onSnapshot(
        recordsCol,
        (snapshot) => {
          if (!snapshot.empty) {
            const studentMap = new Map<string, MeritRecord>();
            snapshot.forEach((docSnap) => {
              const rec = docSnap.data() as MeritRecord;
              const barcodeKey = (rec.barcodeNumber || rec.id || docSnap.id).trim().toUpperCase();
              
              if (!barcodeKey) return;

              // Check if this is the canonical document (ID matches barcode)
              const safeId = getSafeDocId(rec);
              const isCanonical = docSnap.id === safeId;

              if (!studentMap.has(barcodeKey)) {
                studentMap.set(barcodeKey, { ...rec, id: docSnap.id });
              } else {
                const existing = studentMap.get(barcodeKey)!;
                const existingIsCanonical = existing.id === getSafeDocId(existing);
                
                const existingTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
                const newTime = rec.updatedAt ? new Date(rec.updatedAt).getTime() : 0;

                // Priority logic:
                // 1. If this is canonical and the existing one isn't, prefer this.
                // 2. If both are same "canonicalness", prefer the one with later updatedAt.
                if ((isCanonical && !existingIsCanonical) || (newTime > existingTime)) {
                  studentMap.set(barcodeKey, { ...rec, id: docSnap.id });
                }
              }
            });

            const loaded = Array.from(studentMap.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999));
            const synced = syncRecordsWithLedger(loaded);
            setMeritRecords(synced);
            try {
              localStorage.setItem('pcb_merit_records', JSON.stringify(synced));
            } catch {
              // ignore
            }
          } else {
            // Check if user explicitly cleared the database
            try {
              if (localStorage.getItem('pcb_db_cleared') === 'true') {
                setMeritRecords([]);
                return;
              }
            } catch {
              // ignore
            }
            // If cloud database is empty, check localStorage first before falling back
            try {
              const saved = localStorage.getItem('pcb_merit_records');
              if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  setMeritRecords(parsed);
                  // Upload cached records to Firestore so database is populated
                  parsed.forEach(async (rec: MeritRecord) => {
                    const safeId = getSafeDocId(rec);
                    try {
                      await setDoc(doc(db, 'merit_records', safeId), rec, { merge: true });
                    } catch (e) {
                      console.warn(e);
                    }
                  });
                  return;
                }
              }
            } catch {
              // ignore
            }
            setMeritRecords(INITIAL_MERIT_RECORDS);
          }
        },
        (error) => {
          console.warn('Realtime Firestore sync notice:', error.message);
          try {
            const saved = localStorage.getItem('pcb_merit_records');
            if (saved) {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setMeritRecords(parsed);
              }
            }
          } catch {
            // ignore
          }
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach merit listener:', err);
    }
  }, []);

  // Firestore sync for admission_notices (bounded to 50 recent notices)
  useEffect(() => {
    try {
      const noticesQuery = query(
        collection(db, 'admission_notices'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const unsubscribe = onSnapshot(
        noticesQuery,
        (snapshot) => {
          const loaded = snapshot.docs.map((d) => ({
            ...(d.data() as AdmissionNotice),
            id: d.id,
          }));
          setAdmissionNotices(loaded);
          try {
            localStorage.setItem('pcb_admission_notices', JSON.stringify(loaded));
          } catch {
            // ignore
          }
        },
        (error) => {
          console.warn('Admission notices listener notice:', error.message);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach notices listener:', err);
    }
  }, []);

  // Admin: Add or import records from Excel with guaranteed deduplication
  const handleAddRecords = async (newRecords: MeritRecord[], replaceExisting = false) => {
    if (!newRecords || newRecords.length === 0) return;

    const studentMap = new Map<string, MeritRecord>();
    const nameToBarcodeMap = new Map<string, string>();

    // If replaceExisting is true for this round:
    const targetRounds = new Set(newRecords.map(r => r.roundType));
    const baseList = replaceExisting 
      ? meritRecords.filter(r => !targetRounds.has(r.roundType))
      : meritRecords;

    baseList.forEach((r) => {
      const bKey = (r.barcodeNumber || r.id).trim().toUpperCase();
      const nKey = (r.applicantName || r.name).trim().toUpperCase();
      studentMap.set(bKey, r);
      if (nKey) nameToBarcodeMap.set(nKey, bKey);
    });

    const docsToDelete: string[] = [];

    newRecords.forEach((r) => {
      const bKey = (r.barcodeNumber || r.id).trim().toUpperCase();

      studentMap.set(bKey, r);
    });

    const updated = syncRecordsWithLedger(
      Array.from(studentMap.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999))
    );
    setMeritRecords(updated);
    try {
      localStorage.removeItem('pcb_db_cleared');
      localStorage.setItem('pcb_merit_records', JSON.stringify(updated));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }

    // Persist to Firestore: delete obsolete documents and write clean ones
    try {
      const deletePromises = docsToDelete.map((docId) => deleteDoc(doc(db, 'merit_records', docId)));
      const writePromises = newRecords.map((rec) => {
        const safeDocId = getSafeDocId(rec);
        const docRef = doc(db, 'merit_records', safeDocId);
        return setDoc(docRef, rec, { merge: true });
      });
      await Promise.all([...deletePromises, ...writePromises]);
    } catch (error) {
      console.warn('Error writing records to Firestore:', error);
    }
  };

  // One-click cleaner to purge all duplicate student records from Firestore & local state
  const handleCleanDuplicates = async () => {
    try {
      const snap = await getDocs(collection(db, 'merit_records'));
      const docs = snap.docs.map((d: any) => ({ docId: d.id, ...(d.data() as MeritRecord) }));
      
      const bestRecords = new Map<string, typeof docs[0]>();
      const toDeleteIds: string[] = [];
      
      docs.forEach((docItem: any) => {
        const nameKey = (docItem.applicantName || docItem.name || '').trim().toUpperCase();
        const barcodeKey = (docItem.barcodeNumber || docItem.id || docItem.docId).trim().toUpperCase();
        const primaryKey = nameKey || barcodeKey;
        
        const score = (docItem.admissionDate ? 4 : 0) + 
                      (docItem.mobileNumber && docItem.mobileNumber !== '9800000000' ? 3 : 0) + 
                      (docItem.majorSubject && docItem.majorSubject !== 'General Elective' ? 2 : 0);
        
        if (!bestRecords.has(primaryKey)) {
          bestRecords.set(primaryKey, docItem);
        } else {
          const current = bestRecords.get(primaryKey)!;
          const currentScore = (current.admissionDate ? 4 : 0) + 
                               (current.mobileNumber && current.mobileNumber !== '9800000000' ? 3 : 0) + 
                               (current.majorSubject && current.majorSubject !== 'General Elective' ? 2 : 0);
          if (score > currentScore) {
            toDeleteIds.push(current.docId);
            bestRecords.set(primaryKey, docItem);
          } else {
            toDeleteIds.push(docItem.docId);
          }
        }
      });
      
      for (const id of toDeleteIds) {
        await deleteDoc(doc(db, 'merit_records', id));
      }
      
      const cleaned = Array.from(bestRecords.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999));
      setMeritRecords(cleaned);
      localStorage.setItem('pcb_merit_records', JSON.stringify(cleaned));
      return { cleanedCount: toDeleteIds.length, totalRemaining: cleaned.length };
    } catch (err) {
      console.error('Error cleaning duplicates:', err);
      throw err;
    }
  };

  // Admin: Update single record status
  const handleUpdateRecord = async (updated: MeritRecord) => {
    const updatedWithTime = { ...updated, updatedAt: new Date().toISOString() };
    setMeritRecords((prev) => {
      const next = prev.map((r) => 
        (r.id === updatedWithTime.id || (r.barcodeNumber && r.barcodeNumber === updatedWithTime.barcodeNumber)) ? updatedWithTime : r
      );
      try {
        localStorage.setItem('pcb_merit_records', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    try {
      const safeDocId = getSafeDocId(updatedWithTime);
      const docRef = doc(db, 'merit_records', safeDocId);
      await setDoc(docRef, updatedWithTime, { merge: true });
    } catch (error) {
      console.warn('Firestore update warning:', error);
    }
  };

  // Batch update multiple records (e.g. batch roll number allotment)
  const handleBatchUpdateRecords = async (updatedList: MeritRecord[]) => {
    if (!updatedList || updatedList.length === 0) return;
    const nowIso = new Date().toISOString();
    const withTimeList = updatedList.map((r) => ({ ...r, updatedAt: nowIso }));

    setMeritRecords((prev) => {
      const map = new Map(prev.map((r) => [r.barcodeNumber || r.id, r]));
      withTimeList.forEach((u) => map.set(u.barcodeNumber || u.id, u));
      const next = Array.from(map.values());
      try {
        localStorage.setItem('pcb_merit_records', JSON.stringify(next));
      } catch (e) {
        console.warn('LocalStorage batch error:', e);
      }
      return next;
    });

    try {
      const writePromises = withTimeList.map((rec) => {
        const safeDocId = getSafeDocId(rec);
        const docRef = doc(db, 'merit_records', safeDocId);
        return setDoc(docRef, rec, { merge: true });
      });
      await Promise.all(writePromises);
    } catch (error) {
      console.warn('Firestore batch update warning:', error);
    }
  };

  // Admin: Delete record
  const handleDeleteRecord = async (id: string) => {
    const target = meritRecords.find((r) => r.id === id || r.barcodeNumber === id);
    setMeritRecords((prev) => {
      const next = prev.filter((r) => r.id !== id && r.barcodeNumber !== id);
      try {
        localStorage.setItem('pcb_merit_records', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (target) {
      try {
        const safeDocId = getSafeDocId(target);
        const docRef = doc(db, 'merit_records', safeDocId);
        await deleteDoc(docRef);
      } catch (error) {
        console.warn('Firestore delete warning:', error);
      }
    }
  };

  // Reset to initial college data
  const handleResetSeedData = async () => {
    setMeritRecords(INITIAL_MERIT_RECORDS);
    try {
      localStorage.removeItem('pcb_db_cleared');
      localStorage.setItem('pcb_merit_records', JSON.stringify(INITIAL_MERIT_RECORDS));
      for (const rec of INITIAL_MERIT_RECORDS) {
        const docRef = doc(db, 'merit_records', rec.barcodeNumber);
        await setDoc(docRef, rec);
      }
    } catch (error) {
      console.warn('Seed reset note:', error);
    }
  };

  // Clear all student database
  const handleClearDatabase = async () => {
    if (!window.confirm('Are you sure you want to clear ALL student records from the database? This action cannot be undone.')) {
      return;
    }
    setMeritRecords([]);
    try {
      localStorage.removeItem('pcb_merit_records');
      localStorage.setItem('pcb_db_cleared', 'true');
      const snap = await getDocs(collection(db, 'merit_records'));
      const deletePromises = snap.docs.map((d) => deleteDoc(doc(db, 'merit_records', d.id)));
      await Promise.all(deletePromises);
    } catch (error) {
      console.warn('Clear database warning:', error);
    }
  };

  // Save student uploaded documents to Firestore
  const handleUpdateApplicationDoc = async (barcode: string, docKey: string, docItem: DocumentItem) => {
    if (!currentUser) return;
    try {
      const docRef = doc(db, 'student_applications', barcode);
      await setDoc(
        docRef,
        {
          userId: currentUser.uid,
          barcodeNumber: barcode,
          email: currentUser.email || '',
          name: currentUser.displayName || 'Applicant',
          status: 'Document Verification Pending',
          updatedAt: new Date().toISOString(),
          [`documents.${docKey}`]: docItem,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not persist student document application to Firestore:', err);
    }
  };

  const handleAddNotice = async (
    noticeInput: Omit<AdmissionNotice, 'id' | 'createdAt' | 'updatedAt'>,
    file?: File | null
  ) => {
    const nowIso = new Date().toISOString();
    const id = `notice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newNotice: AdmissionNotice = {
      id,
      title: noticeInput.title,
      category: noticeInput.category,
      description: noticeInput.description,
      noticeDate: noticeInput.noticeDate,
      isPinned: noticeInput.isPinned,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(noticeInput.postedBy ? { postedBy: noticeInput.postedBy } : {}),
      ...(noticeInput.attachmentName ? { attachmentName: noticeInput.attachmentName } : {}),
      ...(noticeInput.attachmentType ? { attachmentType: noticeInput.attachmentType } : {}),
      ...(typeof noticeInput.attachmentSize === 'number' ? { attachmentSize: noticeInput.attachmentSize } : {}),
      ...(noticeInput.attachmentUrl ? { attachmentUrl: noticeInput.attachmentUrl } : {}),
    };

    if (file) {
      await saveNoticeFile(id, file);
    }

    setAdmissionNotices((prev) => {
      const next = [newNotice, ...prev];
      try {
        localStorage.setItem('pcb_admission_notices', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    try {
      await setDoc(doc(db, 'admission_notices', id), newNotice);
    } catch (err) {
      console.warn('Firestore add notice warning:', err);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    setAdmissionNotices((prev) => {
      const next = prev.filter((n) => n.id !== id);
      try {
        localStorage.setItem('pcb_admission_notices', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    await deleteNoticeFile(id);
    try {
      await deleteDoc(doc(db, 'admission_notices', id));
    } catch (err) {
      console.warn('Firestore delete notice warning:', err);
    }
  };

  const handleTogglePinNotice = async (notice: AdmissionNotice) => {
    const updatedNotice: AdmissionNotice = {
      ...notice,
      isPinned: !notice.isPinned,
      updatedAt: new Date().toISOString(),
    };
    setAdmissionNotices((prev) => {
      const next = prev.map((n) => (n.id === notice.id ? updatedNotice : n));
      try {
        localStorage.setItem('pcb_admission_notices', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    try {
      await setDoc(doc(db, 'admission_notices', notice.id), updatedNotice, { merge: true });
    } catch (err) {
      console.warn('Firestore update notice warning:', err);
    }
  };

  const handleOpenNotices = (noticeId?: string | null, openUpload = false) => {
    setNoticeModalInitialId(noticeId || null);
    setNoticeModalUploadMode(openUpload);
    setIsNoticesModalOpen(true);
  };

  const handleOpenTrackerWithQuery = (queryStr: string) => {
    setTrackerQuery(queryStr);
    setIsTrackerOpen(true);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-cobalt-900 via-cobalt-700 to-cobalt-800 text-cobalt-950 flex flex-col font-sans selection:bg-acid-400 selection:text-cobalt-950">
      
      {/* Top Navbar with attached Admission Menu at top-left and live Admission Notices strip */}
      <Navbar
        currentUser={currentUser}
        isAdmin={isAdmin}
        adminSession={adminSession}
        canAccessOicReporting={canAccessOicReporting}
        canAccessVerification={canAccessVerification}
        canAccessOicRollNo={canAccessOicRollNo}
        reportingCount={reportingApplicantsCount}
        verifiedCount={verifiedApplicantsCount}
        activeTab={activeTab}
        setActiveTab={(tab) => setActiveTab(tab)}
        onOpenTracker={() => { setTrackerQuery(''); setIsTrackerOpen(true); }}
        onOpenAdmin={() => setActiveTab('admin')}
        onOpenAdminLogin={() => setActiveTab('admin')}
        onOpenOicReporting={() => setActiveTab('oic')}
        onOpenVerification={() => setActiveTab('verification')}
        onOpenOicRollNo={() => setActiveTab('rollno')}
        onAdminLogout={handleAdminLogout}
        notices={admissionNotices}
        onOpenNotices={handleOpenNotices}
      />

      <main className="flex-1">
        {/* Home Page: Contains Hero and the SAMS Excel Sheet Ingestion Component */}
        {activeTab === 'home' && (
          <div className="space-y-12">
            {/* Cinematic Hero Section */}
            <HeroSection
              onSearchBarcode={handleOpenTrackerWithQuery}
              onSelectTab={(tab) => setActiveTab(tab as NavTab)}
              onOpenTracker={() => { setTrackerQuery(''); setIsTrackerOpen(true); }}
              onOpenAdmin={() => setActiveTab('admin')}
            />

            {/* SAMS Merit Excel Sheet Ingestion Component - Visible Only to Admin */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-10">
              {isAdmin && (
                <ExcelUploadSection
                  records={meritRecords}
                  onAddRecords={handleAddRecords}
                  isAdmin={isAdmin}
                  adminSession={adminSession}
                  onOpenLoginModal={() => setActiveTab('admin')}
                  onOpenOicReporting={() => setActiveTab('oic')}
                />
              )}

              <AdmissionMetrics records={meritRecords} />
            </div>
          </div>
        )}

        {/* Selection Rounds View (Phase-I & Phase-II) */}
        {activeTab === 'selection' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn space-y-6">
            <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3">
              <button
                onClick={() => setActiveTab('home')}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 active:from-acid-400 active:to-acid-500 text-cobalt-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                ← Back to Home
              </button>
            </div>
            <SelectionRoundsView
              records={meritRecords}
              onSelectCandidate={(c) => handleOpenTrackerWithQuery(c.barcodeNumber)}
              onOpenAdmin={() => setActiveTab('admin')}
            />
          </div>
        )}

        {/* Spot & Waiting Round View */}
        {activeTab === 'spot' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn space-y-6">
            <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3">
              <button
                onClick={() => setActiveTab('home')}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 active:from-acid-400 active:to-acid-500 text-cobalt-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                ← Back to Home
              </button>
            </div>
            <SpotWaitingRoundsView
              records={meritRecords}
              vacancies={vacancies}
              onSelectCandidate={(c) => handleOpenTrackerWithQuery(c.barcodeNumber)}
              onOpenAdmin={() => setActiveTab('admin')}
            />
          </div>
        )}

        {/* Verification Officer Console (Page View) */}
        {activeTab === 'verification' && (
          canAccessVerification ? (
            <VerificationOfficerConsole
              records={meritRecords}
              onUpdateRecord={handleUpdateRecord}
              adminSession={adminSession}
              isAdmin={isAdmin}
              canAccessOicRollNo={canAccessOicRollNo}
              onClose={() => setActiveTab('home')}
              onOpenAdminPortal={() => setActiveTab('admin')}
              onOpenOicReporting={canAccessOicReporting ? () => setActiveTab('oic') : undefined}
              onOpenOicRollNo={canAccessOicRollNo ? () => setActiveTab('rollno') : undefined}
            />
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn">
              <div className="max-w-md mx-auto bg-gradient-to-b from-snow-50 to-snow-200 border border-cobalt-200 rounded-2xl p-6 text-center shadow-lg space-y-4 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 mx-auto shadow-sm">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-cobalt-950 font-outfit">Verification Officer Console Restricted</h3>
                  <p className="text-xs text-cobalt-800 mt-2 leading-relaxed">
                    Only authorized Verifying Officers and Central Administrators have permission to view or edit this section. Please sign in below with your Verifying Officer credentials.
                  </p>
                </div>
              </div>
              <AdminLoginCard
                onLoginSuccess={handleAdminLoginSuccess}
                onBackHome={() => setActiveTab('home')}
              />
            </div>
          )
        )}

        {/* OIC Roll Number Console (Page View) */}
        {activeTab === 'rollno' && (
          canAccessOicRollNo ? (
            <OicRollNumberConsole
              records={meritRecords}
              onUpdateRecord={handleUpdateRecord}
              onBatchUpdateRecords={handleBatchUpdateRecords}
              adminSession={adminSession}
              isAdmin={isAdmin}
              onClose={() => setActiveTab('home')}
              onOpenAdminPortal={() => setActiveTab('admin')}
              onOpenVerification={canAccessVerification ? () => setActiveTab('verification') : undefined}
              onOpenOicReporting={canAccessOicReporting ? () => setActiveTab('oic') : undefined}
            />
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn">
              <div className="max-w-md mx-auto bg-gradient-to-b from-snow-50 to-snow-200 border border-cobalt-200 rounded-2xl p-6 text-center shadow-lg space-y-4 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 mx-auto shadow-sm">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-cobalt-950 font-outfit">OIC Roll Number Console Restricted</h3>
                  <p className="text-xs text-cobalt-800 mt-2 leading-relaxed">
                    Only authorized OIC Roll Number officers and Central Administrators have permission to view or edit this section. When an applicant is verified in the Verification Officer Console, his/her data is transferred to this section. Please sign in below with your OIC Roll Number credentials.
                  </p>
                </div>
              </div>
              <AdminLoginCard
                onLoginSuccess={handleAdminLoginSuccess}
                onBackHome={() => setActiveTab('home')}
              />
            </div>
          )
        )}

        {/* OIC Physical Reporting & Document Verification Console (Page View) */}
        {activeTab === 'oic' && (
          canAccessOicReporting ? (
            <OicReportingConsole
              onClose={() => setActiveTab('home')}
              records={meritRecords}
              onUpdateRecord={handleUpdateRecord}
              onAddRecords={handleAddRecords}
              adminSession={adminSession}
              onOpenAdminPortal={() => setActiveTab('admin')}
            />
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn">
              <AdminLoginCard
                onLoginSuccess={handleAdminLoginSuccess}
                onBackHome={() => setActiveTab('home')}
              />
            </div>
          )
        )}

        {/* Admin Excel & Merit Management Portal (Page View) */}
        {activeTab === 'admin' && (
          <div className="animate-fadeIn">
            {!isAdmin ? (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {adminSession ? (
                  <div className="max-w-md mx-auto bg-gradient-to-b from-snow-50 to-snow-200 border border-cobalt-200 rounded-2xl p-6 text-center shadow-lg space-y-4 animate-fadeIn">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 mx-auto shadow-sm">
                      <ShieldAlert className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-cobalt-950 font-outfit">Admin Console Restricted</h3>
                      <p className="text-xs text-cobalt-800 mt-2 leading-relaxed">
                        Only administrators have access to view and manage the Central Admin Console. You are currently logged in as <span className="text-cobalt-950 font-mono font-semibold">{adminSession.name || adminSession.adminId}</span> ({adminSession.role}).
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                      {canAccessOicReporting && (
                        <button
                          onClick={() => setActiveTab('oic')}
                          className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all cursor-pointer shadow-sm"
                        >
                          Go to OIC Reporting Console
                        </button>
                      )}
                      <button
                        onClick={() => setActiveTab('home')}
                        className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 text-white" />
                        <span>Return to Home</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <AdminLoginCard
                    onLoginSuccess={handleAdminLoginSuccess}
                    onBackHome={() => setActiveTab('home')}
                  />
                )}
              </div>
            ) : (
              <AdminPortal
                onClose={() => setActiveTab('home')}
                currentUser={currentUser}
                isAdmin={isAdmin}
                adminSession={adminSession}
                onAdminLogout={handleAdminLogout}
                onOpenLoginModal={() => setActiveTab('admin')}
                onOpenOicReporting={() => setActiveTab('oic')}
                records={meritRecords}
                onAddRecords={handleAddRecords}
                onUpdateRecord={handleUpdateRecord}
                onDeleteRecord={handleDeleteRecord}
                onResetSeedData={handleResetSeedData}
                onCleanDuplicates={handleCleanDuplicates}
                onClearDatabase={handleClearDatabase}
                notices={admissionNotices}
                onAddNotice={handleAddNotice}
                onDeleteNotice={handleDeleteNotice}
                onTogglePinNotice={handleTogglePinNotice}
              />
            )}
          </div>
        )}

        {/* Admission Guidelines View */}
        {activeTab === 'guide' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn space-y-6">
            <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3">
              <button
                onClick={() => setActiveTab('home')}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 active:from-acid-400 active:to-acid-500 text-cobalt-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                ← Back to Home
              </button>
            </div>
            <GuidelinesSection onOpenTracker={() => { setTrackerQuery(''); setIsTrackerOpen(true); }} />
          </div>
        )}
      </main>

      {/* Admin ID / Password Login Modal (as quick popup fallback if needed) */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onLoginSuccess={handleAdminLoginSuccess}
      />

      {/* Admission Notices Viewer & Upload Modal */}
      <AdmissionNoticesModal
        isOpen={isNoticesModalOpen}
        onClose={() => setIsNoticesModalOpen(false)}
        notices={admissionNotices}
        initialNoticeId={noticeModalInitialId}
        initialShowUploadForm={noticeModalUploadMode}
        isAdmin={isAdmin}
        postedByName={adminSession?.name || currentUser?.displayName || 'Admission Committee Admin'}
        onAddNotice={handleAddNotice}
        onDeleteNotice={handleDeleteNotice}
        onTogglePinNotice={handleTogglePinNotice}
      />

      {/* Student Application Status Tracker & Document Upload Center */}
      <StatusTrackerModal
        isOpen={isTrackerOpen}
        onClose={() => setIsTrackerOpen(false)}
        records={meritRecords}
        currentUser={currentUser}
        initialQuery={trackerQuery}
        onUpdateApplicationDoc={handleUpdateApplicationDoc}
      />

      {/* Footer */}
      <Footer />
    </div>
  );
}
