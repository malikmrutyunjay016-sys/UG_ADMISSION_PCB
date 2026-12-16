/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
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
  getDocsFromServer,
  writeBatch,
  query,
  orderBy,
  limit,
} from './firebase';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { MeritRecord, VacancySeat, DocumentItem, AdmissionNotice } from './types/admission';
import {
  INITIAL_MERIT_RECORDS,
  VACANCY_DATA,
  SPOT_VACANCIES_STORAGE_KEY,
  getVacancyDocId,
  mergeVacanciesWithCatalog,
} from './data/seedData';
import { syncRecordsWithLedger, isEligibleForVerificationConsole, clearTokenLedger } from './utils/tokenManager';
import { syncRecordMilestones } from './utils/milestoneManager';
import {
  belongsToOicReportingConsole,
  belongsToOicSpotReportingConsole,
  getRecordPhase,
  isSpotRoundType,
} from './utils/phaseRoundUtils';
import {
  StreamRollCountersMap,
  getDefaultRollCounters,
  normalizeRollCounters,
  ROLL_COUNTERS_STORAGE_KEY,
} from './utils/rollNumberManager';
import { saveNoticeFile, deleteNoticeFile, clearAllNoticeFiles } from './utils/noticeFiles';
import { Navbar, NavTab } from './components/Navbar';
import { AdmissionNoticesModal } from './components/AdmissionNoticesModal';
import { HeroSection } from './components/HeroSection';
import { SelectionRoundsView } from './components/SelectionRoundsView';
import { SpotWaitingRoundsView } from './components/SpotWaitingRoundsView';
import { SpotAdmissionView } from './components/SpotAdmissionView';
import { GuidelinesSection } from './components/GuidelinesSection';
import { AdminPortal } from './components/AdminPortal';
import { AdminLoginModal, AdminSession } from './components/AdminLoginModal';
import { AdminLoginCard } from './components/AdminLoginCard';
import { StatusTrackerModal } from './components/StatusTrackerModal';
import { OicReportingConsole } from './components/OicReportingConsole';
import { VerificationOfficerConsole } from './components/VerificationOfficerConsole';
import { OicRollNumberConsole } from './components/OicRollNumberConsole';
import { AdmissionMetrics } from './components/AdmissionMetrics';
import { Footer } from './components/Footer';
import {
  OfficerCredential,
  getStoredOfficerCredentials,
  saveOfficerCredentials,
  sortOfficerCredentials,
  isVerifiedForRollAllotment,
} from './utils/authCredentials';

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

  const isClearingDbRef = useRef(false);

  // Merit records (synced with Firestore and localStorage fallback)
  const [meritRecords, setMeritRecords] = useState<MeritRecord[]>(() => {
    try {
      if (localStorage.getItem('pcb_db_cleared') === 'true') {
        return [];
      }
      const saved = localStorage.getItem('pcb_merit_records');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return syncRecordsWithLedger(parsed).map((r) => syncRecordMilestones(r));
        }
      }
    } catch {
      // ignore
    }
    return syncRecordsWithLedger(INITIAL_MERIT_RECORDS).map((r) => syncRecordMilestones(r));
  });
  const [vacancies, setVacancies] = useState<VacancySeat[]>(() => {
    try {
      const saved = localStorage.getItem(SPOT_VACANCIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return mergeVacanciesWithCatalog(parsed);
        }
      }
    } catch {
      // ignore
    }
    return VACANCY_DATA;
  });

  // Independent vacancy overrides applied ONLY to the Spot Admission section
  const SPOT_ADMISSION_VACANCIES_STORAGE_KEY = 'pcb_spot_admission_vacancies';
  const [spotAdmissionVacancies, setSpotAdmissionVacancies] = useState<VacancySeat[]>(() => {
    try {
      const saved = localStorage.getItem(SPOT_ADMISSION_VACANCIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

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

  // Stream-wise last used roll numbers (synced with Firestore roll_number_settings + localStorage fallback)
  const [rollCounters, setRollCounters] = useState<StreamRollCountersMap>(() => {
    try {
      const saved = localStorage.getItem(ROLL_COUNTERS_STORAGE_KEY);
      if (saved) {
        return normalizeRollCounters(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
    return getDefaultRollCounters();
  });

  // Officer login credentials (synced across all users via Firestore officer_credentials + localStorage fallback)
  const [officerCredentials, setOfficerCredentials] = useState<OfficerCredential[]>(() =>
    getStoredOfficerCredentials()
  );
  const firestoreOfficerIdsRef = useRef<Set<string>>(new Set());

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
    (currentUser &&
      currentUser.email?.endsWith('@panchayatcollege.ac.in') &&
      !currentUser.email?.includes('rollno') &&
      !currentUser.email?.includes('reporting') &&
      !currentUser.email?.includes('spot'))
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

  // Check if current user can access OIC Spot Reporting Console:
  // Strictly restricted to 'OIC spot reporting' officers or central Admin
  const canAccessOicSpotReporting = Boolean(
    isAdmin ||
    adminSession?.role === 'Super Admin' ||
    adminSession?.role === 'OIC spot reporting' ||
    currentUser?.email === 'malikmrutyunjay016@gmail.com' ||
    (currentUser && currentUser.email?.toLowerCase().includes('spot') && currentUser.email?.endsWith('@panchayatcollege.ac.in'))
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

  // Total count of applicants eligible for Verification Officer Console (OIC reported + published Spot Admission selected)
  const reportingApplicantsCount = meritRecords.filter(isEligibleForVerificationConsole).length;

  // Isolated candidate lists for OIC Reporting Console (Selection Rounds only) vs OIC Spot Reporting Console (Spot Reporting only)
  const oicReportingRecords = meritRecords.filter(belongsToOicReportingConsole);
  const oicSpotReportingRecords = meritRecords.filter(belongsToOicSpotReportingConsole);
  const oicReportingCount = oicReportingRecords.length;
  const spotReportingCount = oicSpotReportingRecords.length;

  // Total count of verified applicants transferred to OIC Roll Number Console
  const verifiedApplicantsCount = meritRecords.filter(isVerifiedForRollAllotment).length;

  // Total count of published Spot Admission candidates
  const spotAdmissionPublishedCount = meritRecords.filter(
    (r) =>
      isSpotRoundType(r.roundType) &&
      r.spotDestination !== 'oic_spot_console' &&
      r.spotPublished === true
  ).length;

  const handleAdminLoginSuccess = (session: AdminSession) => {
    setAdminSession(session);
    if (session.role === 'OIC roll no') {
      setActiveTab('rollno');
    } else if (session.role === 'Verifying Officer') {
      setActiveTab('verification');
    } else if (session.role === 'OIC spot reporting') {
      setActiveTab('oic_spot');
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
  const getSafeDocId = (rec: { barcodeNumber?: string; id?: string; roundType?: string }) => {
    const raw = isSpotRoundType(rec.roundType)
      ? (rec.id || rec.barcodeNumber || `spot_${Date.now()}`).trim()
      : (rec.barcodeNumber || rec.id || `rec_${Date.now()}`).trim();
    return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  };

  // Canonical map key: Selection Rounds deduplicate by barcode; Spot Reporting preserves duplicates by ID
  const getRecordMapKey = (rec: { id?: string; barcodeNumber?: string; roundType?: string }) => {
    if (isSpotRoundType(rec.roundType)) {
      return `SPOT::${(rec.id || rec.barcodeNumber || '').trim()}`;
    }
    return (rec.barcodeNumber || rec.id || '').trim().toUpperCase();
  };

  // Firestore sync for merit_records with automatic student deduplication
  useEffect(() => {
    const path = 'merit_records';
    try {
      const recordsCol = collection(db, path);
      const unsubscribe = onSnapshot(
        recordsCol,
        (snapshot) => {
          if (isClearingDbRef.current) {
            return;
          }

          let isDbCleared = false;
          let clearedAtMs = 0;
          try {
            isDbCleared = localStorage.getItem('pcb_db_cleared') === 'true';
            if (isDbCleared) {
              const rawAt = localStorage.getItem('pcb_db_cleared_at');
              if (rawAt) {
                const parsedAt = new Date(rawAt).getTime();
                clearedAtMs = !isNaN(parsedAt) ? parsedAt : Date.now();
              } else {
                clearedAtMs = Date.now();
                localStorage.setItem('pcb_db_cleared_at', new Date(clearedAtMs).toISOString());
              }
            }
          } catch {
            // ignore
          }

          if (isDbCleared && snapshot.metadata.fromCache) {
            setMeritRecords([]);
            return;
          }

          if (!snapshot.empty) {
            const studentMap = new Map<string, MeritRecord>();
            const leftoverRefsToDelete: typeof snapshot.docs = [];

            snapshot.forEach((docSnap) => {
              const rec = docSnap.data() as MeritRecord;
              const recTime = rec.updatedAt ? new Date(rec.updatedAt).getTime() : 0;
              const validRecTime = !isNaN(recTime) ? recTime : 0;

              // If user explicitly cleared the database, purge any leftover pre-clear records
              if (isDbCleared && validRecTime <= clearedAtMs) {
                leftoverRefsToDelete.push(docSnap);
                return;
              }

              const isSpot = isSpotRoundType(rec.roundType);
              const barcodeKey = isSpot
                ? `SPOT::${docSnap.id}`
                : (rec.barcodeNumber || rec.id || docSnap.id).trim().toUpperCase();
              
              if (!barcodeKey) return;

              // Check if this is the canonical document (ID matches barcode)
              const safeId = getSafeDocId(rec);
              const isCanonical = docSnap.id === safeId;

              if (!studentMap.has(barcodeKey)) {
                studentMap.set(barcodeKey, { ...rec, id: docSnap.id });
              } else if (!isSpot) {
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

            if (leftoverRefsToDelete.length > 0) {
              for (let i = 0; i < leftoverRefsToDelete.length; i += 400) {
                const batch = writeBatch(db);
                leftoverRefsToDelete.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
                batch.commit().catch((err) => console.warn('Leftover cleanup warning:', err));
              }
            }

            if (isDbCleared && studentMap.size === 0) {
              clearTokenLedger();
              setMeritRecords([]);
              try {
                localStorage.removeItem('pcb_merit_records');
              } catch {
                // ignore
              }
              return;
            }

            if (isDbCleared && studentMap.size > 0) {
              try {
                localStorage.removeItem('pcb_db_cleared');
                localStorage.removeItem('pcb_db_cleared_at');
              } catch {
                // ignore
              }
            }

            const loaded = Array.from(studentMap.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999));
            const synced = syncRecordsWithLedger(loaded).map((r) => syncRecordMilestones(r));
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
            if (localStorage.getItem('pcb_db_cleared') === 'true') {
              setMeritRecords([]);
              return;
            }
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

  // Firestore sync for stream-wise last used roll numbers
  useEffect(() => {
    try {
      const settingsRef = doc(db, 'roll_number_settings', 'stream_counters');
      const unsubscribe = onSnapshot(
        settingsRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() as { streams?: Partial<StreamRollCountersMap> };
            const normalized = normalizeRollCounters(data?.streams);
            setRollCounters(normalized);
            try {
              localStorage.setItem(ROLL_COUNTERS_STORAGE_KEY, JSON.stringify(normalized));
            } catch {
              // ignore
            }
          }
        },
        (error) => {
          console.warn('Roll number settings listener notice:', error.message);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach roll number settings listener:', err);
    }
  }, []);

  // Firestore sync for subject-wise spot seat vacancies (bounded to 100 subjects)
  useEffect(() => {
    try {
      const vacanciesQuery = query(collection(db, 'spot_vacancies'), limit(100));
      const unsubscribe = onSnapshot(
        vacanciesQuery,
        (snapshot) => {
          const loaded = snapshot.docs.map((d) => ({
            ...(d.data() as VacancySeat),
            id: d.id,
          }));
          const merged = mergeVacanciesWithCatalog(loaded);
          setVacancies(merged);
          try {
            localStorage.setItem(SPOT_VACANCIES_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
        },
        (error) => {
          console.warn('Spot vacancies listener notice:', error.message);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach spot vacancies listener:', err);
    }
  }, []);

  // Firestore sync for Spot Admission-only vacancy overrides (bounded to 100 subjects)
  useEffect(() => {
    try {
      const admissionVacanciesQuery = query(collection(db, 'spot_admission_vacancies'), limit(100));
      const unsubscribe = onSnapshot(
        admissionVacanciesQuery,
        (snapshot) => {
          const loaded = snapshot.docs.map((d) => ({
            ...(d.data() as VacancySeat),
            id: d.id,
          }));
          setSpotAdmissionVacancies(loaded);
          try {
            localStorage.setItem(SPOT_ADMISSION_VACANCIES_STORAGE_KEY, JSON.stringify(loaded));
          } catch {
            // ignore
          }
        },
        (error) => {
          console.warn('Spot admission vacancies listener notice:', error.message);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach spot admission vacancies listener:', err);
    }
  }, []);

  // Firestore sync for officer login credentials across all users (bounded to 100 entries)
  useEffect(() => {
    try {
      const credsQuery = query(collection(db, 'officer_credentials'), limit(100));
      const unsubscribe = onSnapshot(
        credsQuery,
        (snapshot) => {
          const ids = new Set<string>();
          const loaded: OfficerCredential[] = [];
          snapshot.docs.forEach((d) => {
            ids.add(d.id);
            loaded.push({
              ...(d.data() as OfficerCredential),
              id: d.id,
            });
          });
          firestoreOfficerIdsRef.current = ids;

          if (loaded.length > 0) {
            const sorted = sortOfficerCredentials(loaded);
            setOfficerCredentials(sorted);
            saveOfficerCredentials(sorted);
          }
        },
        (error) => {
          console.warn('Officer credentials listener notice:', error.message);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.warn('Failed to attach officer credentials listener:', err);
    }
  }, []);

  // Admin: Add or import records from Excel (deduplicated for Selection Rounds; keeps duplicates for Spot Reporting)
  const handleAddRecords = async (newRecords: MeritRecord[], replaceExisting = false) => {
    if (!newRecords || newRecords.length === 0) return;

    const studentMap = new Map<string, MeritRecord>();
    const docsToDeleteSet = new Set<string>();

    // If replaceExisting is true for this phase & round:
    const targetPhaseRounds = new Set(newRecords.map((r) => `${getRecordPhase(r)}::${r.roundType}`));
    const baseList = replaceExisting
      ? meritRecords.filter((r) => {
          const isTarget = targetPhaseRounds.has(`${getRecordPhase(r)}::${r.roundType}`);
          if (isTarget) {
            if (r.id) docsToDeleteSet.add(r.id);
            const safeDocId = getSafeDocId(r);
            if (safeDocId) docsToDeleteSet.add(safeDocId);
          }
          return !isTarget;
        })
      : meritRecords;

    baseList.forEach((r) => {
      studentMap.set(getRecordMapKey(r), r);
    });

    const syncedNewRecords = newRecords.map((r, idx) => {
      let recordToAdd = r;
      if (isSpotRoundType(r.roundType)) {
        const candidateId = (r.id || '').trim();
        const needsUniqueId =
          !candidateId ||
          candidateId === (r.barcodeNumber || '').trim() ||
          studentMap.has(`SPOT::${candidateId}`);
        if (needsUniqueId) {
          recordToAdd = {
            ...r,
            id: `spot_${getRecordPhase(r)}_${(r.barcodeNumber || 'row').trim()}_${idx + 1}_${Date.now().toString(36)}`,
          };
        }
      }
      const key = getRecordMapKey(recordToAdd);
      const synced = syncRecordMilestones(recordToAdd, studentMap.get(key));
      studentMap.set(key, synced);
      return synced;
    });

    // Never delete a Firestore doc ID that is being re-written by syncedNewRecords
    syncedNewRecords.forEach((rec) => {
      docsToDeleteSet.delete(getSafeDocId(rec));
      if (rec.id) docsToDeleteSet.delete(rec.id);
    });
    const docsToDelete = Array.from(docsToDeleteSet);

    const updated = syncRecordsWithLedger(
      Array.from(studentMap.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999))
    ).map((r) => syncRecordMilestones(r));
    setMeritRecords(updated);
    try {
      localStorage.removeItem('pcb_db_cleared');
      localStorage.removeItem('pcb_db_cleared_at');
      localStorage.setItem('pcb_merit_records', JSON.stringify(updated));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }

    // Persist to Firestore: delete obsolete documents and write clean ones
    try {
      const deletePromises = docsToDelete.map((docId) => deleteDoc(doc(db, 'merit_records', docId)));
      const writePromises = syncedNewRecords.map((rec) => {
        const safeDocId = getSafeDocId(rec);
        const docRef = doc(db, 'merit_records', safeDocId);
        const sanitized = Object.fromEntries(
          Object.entries(rec).filter(([, value]) => value !== undefined)
        );
        return setDoc(docRef, sanitized, { merge: true });
      });
      await Promise.all([...deletePromises, ...writePromises]);
    } catch (error) {
      console.warn('Error writing records to Firestore:', error);
    }
  };

  // One-click cleaner to purge duplicate student records from Selection Rounds while preserving Spot Reporting duplicates
  const handleCleanDuplicates = async () => {
    try {
      const snap = await getDocs(collection(db, 'merit_records'));
      const docs = snap.docs.map((d: any) => ({ docId: d.id, ...(d.data() as MeritRecord) }));
      
      const bestRecords = new Map<string, typeof docs[0]>();
      const toDeleteIds: string[] = [];
      
      docs.forEach((docItem: any) => {
        if (isSpotRoundType(docItem.roundType)) {
          bestRecords.set(`SPOT::${docItem.docId}`, docItem);
          return;
        }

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
    const isSameRecord = (r: MeritRecord, target: MeritRecord) =>
      r.id === target.id ||
      (!isSpotRoundType(r.roundType) &&
        !isSpotRoundType(target.roundType) &&
        Boolean(r.barcodeNumber) &&
        Boolean(target.barcodeNumber) &&
        r.barcodeNumber === target.barcodeNumber);

    const existing = meritRecords.find((r) => isSameRecord(r, updated));
    const updatedWithTime = syncRecordMilestones(
      { ...updated, updatedAt: new Date().toISOString() },
      existing
    );
    setMeritRecords((prev) => {
      const next = prev.map((r) => (isSameRecord(r, updatedWithTime) ? updatedWithTime : r));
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
      const sanitized = Object.fromEntries(
        Object.entries(updatedWithTime).filter(([, v]) => v !== undefined)
      );
      await setDoc(docRef, sanitized, { merge: true });
    } catch (error) {
      console.warn('Firestore update warning:', error);
    }
  };

  // Batch update multiple records (e.g. batch roll number allotment)
  const handleBatchUpdateRecords = async (updatedList: MeritRecord[]) => {
    if (!updatedList || updatedList.length === 0) return;
    const nowIso = new Date().toISOString();
    const existingByKey = new Map(meritRecords.map((r) => [getRecordMapKey(r), r]));
    const withTimeList = updatedList.map((r) =>
      syncRecordMilestones(
        { ...r, updatedAt: nowIso },
        existingByKey.get(getRecordMapKey(r))
      )
    );

    setMeritRecords((prev) => {
      const map = new Map(prev.map((r) => [getRecordMapKey(r), r]));
      withTimeList.forEach((u) => map.set(getRecordMapKey(u), u));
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
        const sanitized = Object.fromEntries(
          Object.entries(rec).filter(([, value]) => value !== undefined)
        );
        return setDoc(docRef, sanitized, { merge: true });
      });
      await Promise.all(writePromises);
    } catch (error) {
      console.warn('Firestore batch update warning:', error);
    }
  };

  // Admin / OIC: Persist stream-wise last used roll number counters
  const handleSaveRollCounters = async (nextCounters: StreamRollCountersMap) => {
    const normalized = normalizeRollCounters(nextCounters);
    setRollCounters(normalized);
    try {
      localStorage.setItem(ROLL_COUNTERS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }

    try {
      const settingsRef = doc(db, 'roll_number_settings', 'stream_counters');
      await setDoc(settingsRef, {
        id: 'stream_counters',
        streams: normalized,
        updatedAt: new Date().toISOString(),
        updatedBy: (adminSession?.name || currentUser?.displayName || 'Admission Admin').slice(0, 128),
      });
    } catch (error) {
      console.warn('Firestore roll counters save warning:', error);
    }
  };

  // Admin: Persist officer login credentials across all users via Firestore
  const handleSaveOfficerCredentials = async (nextCredentials: OfficerCredential[]) => {
    const nowIso = new Date().toISOString();
    const sanitizedList: OfficerCredential[] = nextCredentials.map((cred, idx) => {
      const safeId = (cred.id && /^[a-zA-Z0-9_\-]+$/.test(cred.id)
        ? cred.id
        : `officer_${idx + 1}_${Date.now().toString(36)}`
      ).slice(0, 128);
      return {
        id: safeId,
        loginId: (cred.loginId || '').trim().slice(0, 128),
        password: (cred.password || '').trim().slice(0, 128),
        officerName: (cred.officerName || '').trim().slice(0, 128),
        desk: (cred.desk || '').trim().slice(0, 160),
        role: cred.role,
        active: Boolean(cred.active),
        order: idx + 1,
        updatedAt: cred.updatedAt || nowIso,
      };
    });

    setOfficerCredentials(sanitizedList);
    saveOfficerCredentials(sanitizedList);

    try {
      const batch = writeBatch(db);
      const nextIds = new Set(sanitizedList.map((c) => c.id));

      firestoreOfficerIdsRef.current.forEach((existingId) => {
        if (!nextIds.has(existingId)) {
          batch.delete(doc(db, 'officer_credentials', existingId));
        }
      });

      sanitizedList.forEach((item) => {
        batch.set(doc(db, 'officer_credentials', item.id), item);
      });

      await batch.commit();
      firestoreOfficerIdsRef.current = nextIds;
    } catch (error) {
      console.warn('Firestore officer credentials sync warning:', error);
    }
  };

  // Admin: Persist subject-wise spot seat vacancies to Firestore & localStorage
  const handleSaveVacancies = async (changedVacancies: VacancySeat[]) => {
    if (!changedVacancies || changedVacancies.length === 0) return;

    const nowIso = new Date().toISOString();
    const updatedBy = (
      adminSession?.name ||
      currentUser?.displayName ||
      currentUser?.email ||
      'Admission Admin'
    ).slice(0, 128);

    const sanitizedList: VacancySeat[] = changedVacancies
      .map((item) => {
        const cleanSubject = (item.subject || '').trim().slice(0, 160);
        if (!cleanSubject) return null;
        const docId = (item.id && /^[a-zA-Z0-9_\-]+$/.test(item.id)
          ? item.id
          : getVacancyDocId(cleanSubject)
        ).slice(0, 128);
        const validStream =
          item.stream === 'Science' ||
          item.stream === 'Arts' ||
          item.stream === 'Commerce' ||
          item.stream === 'Self-Financing'
            ? item.stream
            : 'Science';
        const safeVacant = Math.max(0, Math.min(9999, Math.floor(Number(item.vacantSeats) || 0)));
        const safeTotal = Math.max(
          safeVacant,
          Math.min(9999, Math.floor(Number(item.totalSeats) || safeVacant))
        );
        const safeAdmitted = Math.max(0, Math.min(9999, Math.floor(Number(item.admittedSeats) || 0)));
        const safeCutoff = Math.max(0, Math.min(100, Number(item.cutoffPercentage) || 0));

        return {
          id: docId,
          stream: validStream,
          subject: cleanSubject,
          totalSeats: safeTotal,
          admittedSeats: safeAdmitted,
          vacantSeats: safeVacant,
          cutoffPercentage: safeCutoff,
          updatedAt: nowIso,
          updatedBy,
        } as VacancySeat;
      })
      .filter((x): x is VacancySeat => x !== null);

    if (sanitizedList.length === 0) return;

    setVacancies((prev) => {
      const byId = new Map(prev.map((v) => [v.id || getVacancyDocId(v.subject), v]));
      sanitizedList.forEach((u) => {
        byId.set(u.id!, u);
      });
      const next = mergeVacanciesWithCatalog(Array.from(byId.values()));
      try {
        localStorage.setItem(SPOT_VACANCIES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    try {
      const batch = writeBatch(db);
      sanitizedList.forEach((item) => {
        const docRef = doc(db, 'spot_vacancies', item.id!);
        batch.set(docRef, item, { merge: true });
      });
      await batch.commit();
    } catch (error) {
      console.warn('Firestore spot vacancies save warning:', error);
      throw error;
    }
  };

  // Admin: Persist Spot Admission-only subject vacancy overrides (never modifies Spot Reporting & Waiting Lists)
  const handleSaveSpotAdmissionVacancies = async (changedVacancies: VacancySeat[]) => {
    if (!changedVacancies || changedVacancies.length === 0) return;

    const nowIso = new Date().toISOString();
    const updatedBy = (
      adminSession?.name ||
      currentUser?.displayName ||
      currentUser?.email ||
      'Admission Admin'
    ).slice(0, 128);

    const sanitizedList: VacancySeat[] = changedVacancies
      .map((item) => {
        const cleanSubject = (item.subject || '').trim().slice(0, 160);
        if (!cleanSubject) return null;
        const docId = (item.id && /^[a-zA-Z0-9_\-]+$/.test(item.id)
          ? item.id
          : getVacancyDocId(cleanSubject)
        ).slice(0, 128);
        const validStream =
          item.stream === 'Science' ||
          item.stream === 'Arts' ||
          item.stream === 'Commerce' ||
          item.stream === 'Self-Financing'
            ? item.stream
            : 'Science';
        const safeVacant = Math.max(0, Math.min(9999, Math.floor(Number(item.vacantSeats) || 0)));
        const safeTotal = Math.max(
          safeVacant,
          Math.min(9999, Math.floor(Number(item.totalSeats) || safeVacant))
        );
        const safeAdmitted = Math.max(0, Math.min(9999, Math.floor(Number(item.admittedSeats) || 0)));
        const safeCutoff = Math.max(0, Math.min(100, Number(item.cutoffPercentage) || 0));

        return {
          id: docId,
          stream: validStream,
          subject: cleanSubject,
          totalSeats: safeTotal,
          admittedSeats: safeAdmitted,
          vacantSeats: safeVacant,
          cutoffPercentage: safeCutoff,
          updatedAt: nowIso,
          updatedBy,
        } as VacancySeat;
      })
      .filter((x): x is VacancySeat => x !== null);

    if (sanitizedList.length === 0) return;

    setSpotAdmissionVacancies((prev) => {
      const byId = new Map(prev.map((v) => [v.id || getVacancyDocId(v.subject), v]));
      sanitizedList.forEach((u) => {
        byId.set(u.id!, u);
      });
      const next = Array.from(byId.values());
      try {
        localStorage.setItem(SPOT_ADMISSION_VACANCIES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    try {
      const batch = writeBatch(db);
      sanitizedList.forEach((item) => {
        const docRef = doc(db, 'spot_admission_vacancies', item.id!);
        batch.set(docRef, item, { merge: true });
      });
      await batch.commit();
    } catch (error) {
      console.warn('Firestore spot admission vacancies save warning:', error);
      throw error;
    }
  };

  // Admin: Reset Spot Admission-only vacancy overrides when Publish is clicked in Spot Reporting & Waiting Lists
  const handleClearSpotAdmissionVacancies = async () => {
    const existingOverrides = [...spotAdmissionVacancies];
    setSpotAdmissionVacancies([]);
    try {
      localStorage.removeItem(SPOT_ADMISSION_VACANCIES_STORAGE_KEY);
    } catch {
      // ignore
    }

    try {
      await deleteFirestoreCollection('spot_admission_vacancies');
      if (existingOverrides.length > 0) {
        const ids = Array.from(
          new Set(
            existingOverrides
              .map((v) => v.id || getVacancyDocId(v.subject))
              .filter(Boolean)
          )
        );
        for (let i = 0; i < ids.length; i += 400) {
          const batch = writeBatch(db);
          ids.slice(i, i + 400).forEach((docId) =>
            batch.delete(doc(db, 'spot_admission_vacancies', docId))
          );
          await batch.commit();
        }
      }
    } catch (error) {
      console.warn('Firestore spot admission vacancies reset warning:', error);
    }
  };

  // Admin: Delete record
  const handleDeleteRecord = async (id: string) => {
    const target =
      meritRecords.find((r) => r.id === id) ||
      meritRecords.find((r) => !isSpotRoundType(r.roundType) && r.barcodeNumber === id);
    setMeritRecords((prev) => {
      const next = prev.filter((r) =>
        target && isSpotRoundType(target.roundType)
          ? r.id !== target.id
          : r.id !== id && r.barcodeNumber !== id
      );
      try {
        localStorage.setItem('pcb_merit_records', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (target) {
      try {
        const idsToDelete = new Set<string>();
        if (target.id) idsToDelete.add(target.id);
        const safeDocId = getSafeDocId(target);
        if (safeDocId) idsToDelete.add(safeDocId);
        await Promise.all(
          Array.from(idsToDelete).map((docId) => deleteDoc(doc(db, 'merit_records', docId)))
        );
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
      localStorage.removeItem('pcb_db_cleared_at');
      localStorage.setItem('pcb_merit_records', JSON.stringify(INITIAL_MERIT_RECORDS));
      for (const rec of INITIAL_MERIT_RECORDS) {
        const docRef = doc(db, 'merit_records', rec.barcodeNumber);
        await setDoc(docRef, rec);
      }
    } catch (error) {
      console.warn('Seed reset note:', error);
    }
  };

  const deleteFirestoreCollection = async (collectionName: string): Promise<number> => {
    let totalDeleted = 0;
    for (let attempt = 0; attempt < 25; attempt++) {
      let snap;
      try {
        snap = await getDocsFromServer(collection(db, collectionName));
      } catch {
        snap = await getDocs(collection(db, collectionName));
      }
      if (snap.empty) break;

      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const chunk = docs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        totalDeleted += chunk.length;
      }
    }
    return totalDeleted;
  };

  // Clear all student database (confirmation handled in UI modal to avoid iframe-blocked window.confirm)
  const handleClearDatabase = async (options?: { includeNotices?: boolean }) => {
    const recordsSnapshot = [...meritRecords];
    const previousCount = recordsSnapshot.length;
    isClearingDbRef.current = true;
    const clearedAtIso = new Date().toISOString();
    try {
      localStorage.setItem('pcb_db_cleared', 'true');
      localStorage.setItem('pcb_db_cleared_at', clearedAtIso);
      localStorage.removeItem('pcb_merit_records');
    } catch (e) {
      console.warn('LocalStorage clear warning:', e);
    }
    clearTokenLedger();
    setMeritRecords([]);

    let firestoreDeleted = 0;
    try {
      firestoreDeleted = await deleteFirestoreCollection('merit_records');

      // Ensure every in-memory record ref (id and canonical barcode id) is also explicitly deleted
      if (recordsSnapshot.length > 0) {
        const explicitIds = new Set<string>();
        recordsSnapshot.forEach((rec) => {
          if (rec.id) explicitIds.add(rec.id);
          const safeId = getSafeDocId(rec);
          if (safeId) explicitIds.add(safeId);
        });
        const idList = Array.from(explicitIds);
        for (let i = 0; i < idList.length; i += 400) {
          const batch = writeBatch(db);
          idList.slice(i, i + 400).forEach((docId) => batch.delete(doc(db, 'merit_records', docId)));
          await batch.commit();
        }
      }

      // Best-effort clear of student_applications if admin is Firebase-authenticated
      if (currentUser) {
        try {
          await deleteFirestoreCollection('student_applications');
        } catch {
          // Non-blocking if user logged in via local Super Admin credentials
        }
      }

      if (options?.includeNotices) {
        setAdmissionNotices([]);
        try {
          localStorage.removeItem('pcb_admission_notices');
        } catch {
          // ignore
        }
        await clearAllNoticeFiles();
        await deleteFirestoreCollection('admission_notices');
      }
    } finally {
      clearTokenLedger();
      setMeritRecords([]);
      isClearingDbRef.current = false;
    }
    return { deletedCount: Math.max(previousCount, firestoreDeleted) };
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
        canAccessOicSpotReporting={canAccessOicSpotReporting}
        canAccessVerification={canAccessVerification}
        canAccessOicRollNo={canAccessOicRollNo}
        reportingCount={reportingApplicantsCount}
        oicReportingCount={oicReportingCount}
        spotReportingCount={spotReportingCount}
        spotAdmissionCount={spotAdmissionPublishedCount}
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

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-10">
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
              isAdmin={isAdmin}
              canEdit={canAccessOicSpotReporting}
              onUpdateRecord={handleUpdateRecord}
              onBatchUpdateRecords={handleBatchUpdateRecords}
              onSaveVacancies={handleSaveVacancies}
              onResetSpotAdmissionVacancies={handleClearSpotAdmissionVacancies}
              onOpenAdmin={() => setActiveTab('admin')}
              onOpenSpotAdmission={() => setActiveTab('spot_admission')}
            />
          </div>
        )}

        {/* Spot Admission View (Provisionally Selected & Waiting List with Automatic Seat Transfer) */}
        {activeTab === 'spot_admission' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn space-y-6">
            <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3">
              <button
                onClick={() => setActiveTab('home')}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-snow-50 to-snow-200 hover:from-acid-300 hover:to-acid-400 active:from-acid-400 active:to-acid-500 text-cobalt-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                ← Back to Home
              </button>
            </div>
            <SpotAdmissionView
              records={meritRecords}
              vacancies={vacancies}
              spotAdmissionVacancies={spotAdmissionVacancies}
              isAdmin={isAdmin}
              canManage={isAdmin || canAccessOicSpotReporting}
              onBatchUpdateRecords={handleBatchUpdateRecords}
              onSaveSpotAdmissionVacancies={handleSaveSpotAdmissionVacancies}
              onOpenSpotLists={() => setActiveTab('spot')}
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
                defaultRole="Verifying Officer"
                officerCredentials={officerCredentials}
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
              rollCounters={rollCounters}
              onSaveRollCounters={handleSaveRollCounters}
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
                defaultRole="OIC roll no"
                officerCredentials={officerCredentials}
              />
            </div>
          )
        )}

        {/* OIC Physical Reporting & Document Verification Console (Selection Rounds only) */}
        {activeTab === 'oic' && (
          canAccessOicReporting ? (
            <OicReportingConsole
              key="oic-reporting-console"
              consoleMode="selection"
              onClose={() => setActiveTab('home')}
              records={oicReportingRecords}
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
                defaultRole="OIC reporting"
                officerCredentials={officerCredentials}
              />
            </div>
          )
        )}

        {/* OIC Spot Reporting Console (Spot Reporting only) */}
        {activeTab === 'oic_spot' && (
          canAccessOicSpotReporting ? (
            <OicReportingConsole
              key="oic-spot-reporting-console"
              consoleMode="spot"
              onClose={() => setActiveTab('home')}
              records={oicSpotReportingRecords}
              onUpdateRecord={handleUpdateRecord}
              onAddRecords={handleAddRecords}
              adminSession={adminSession}
              onOpenAdminPortal={() => setActiveTab('admin')}
            />
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn">
              <div className="max-w-md mx-auto bg-gradient-to-b from-snow-50 to-snow-200 border border-cobalt-200 rounded-2xl p-6 text-center shadow-lg space-y-4 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cobalt-700 to-cobalt-600 flex items-center justify-center text-acid-400 mx-auto shadow-sm">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-cobalt-950 font-outfit">OIC Spot Reporting Console Restricted</h3>
                  <p className="text-xs text-cobalt-800 mt-2 leading-relaxed">
                    Only authorized OIC Spot Reporting officers and Central Administrators have permission to view or manage Spot Reporting verification. Please sign in below with your OIC Spot Reporting credentials.
                  </p>
                </div>
              </div>
              <AdminLoginCard
                onLoginSuccess={handleAdminLoginSuccess}
                onBackHome={() => setActiveTab('home')}
                defaultRole="OIC spot reporting"
                officerCredentials={officerCredentials}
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
                      {canAccessOicSpotReporting && (
                        <button
                          onClick={() => setActiveTab('oic_spot')}
                          className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all cursor-pointer shadow-sm"
                        >
                          Go to OIC Spot Reporting Console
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
                    defaultRole="Super Admin"
                    officerCredentials={officerCredentials}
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
                onOpenOicSpotReporting={() => setActiveTab('oic_spot')}
                onOpenSelectionRounds={() => setActiveTab('selection')}
                onOpenSpotRounds={() => setActiveTab('spot')}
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
                officerCredentials={officerCredentials}
                onSaveOfficerCredentials={handleSaveOfficerCredentials}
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
        officerCredentials={officerCredentials}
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
      <Footer
        activeTab={activeTab}
        onNavigate={(tab) => setActiveTab(tab)}
        isAdmin={isAdmin}
        canAccessVerification={canAccessVerification}
        canAccessOicRollNo={canAccessOicRollNo}
        canAccessOicReporting={canAccessOicReporting}
        canAccessOicSpotReporting={canAccessOicSpotReporting}
      />
    </div>
  );
}
