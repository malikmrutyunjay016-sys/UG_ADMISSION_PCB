import { MeritRecord, RoundType } from '../types/admission';
import { isSpotRoundType } from './phaseRoundUtils';

function isSpotCandidate(candidate: Partial<MeritRecord>): boolean {
  return isSpotRoundType(candidate.roundType);
}

export interface TokenEntry {
  tokenNumber: number;
  tokenDate: string; // YYYY-MM-DD
  barcodeNumber: string;
  candidateId: string;
  candidateName?: string;
  assignedAt: string;
}

export interface RetiredTokenEntry {
  tokenNumber: number;
  tokenDate: string;
}

const TOKEN_LEDGER_KEY = 'pcb_fixed_token_ledger_v2';
const DAILY_MAX_KEY = 'pcb_daily_max_tokens_v2';
const RETIRED_TOKENS_KEY = 'pcb_retired_daily_tokens_v2';

// In-memory cache for ultra-fast lookup and consistency across re-renders
let inMemoryLedger: { [key: string]: TokenEntry } = {};
let inMemoryDailyMax: { [dateKey: string]: number } = {};
let inMemoryRetiredTokens: RetiredTokenEntry[] = [];
let isInitialized = false;

function loadFromStorage() {
  if (isInitialized) return;
  try {
    const rawLedger = localStorage.getItem(TOKEN_LEDGER_KEY);
    if (rawLedger) {
      inMemoryLedger = JSON.parse(rawLedger);
    }
  } catch (e) {
    console.warn('Failed to parse token ledger from storage:', e);
  }

  try {
    const rawMax = localStorage.getItem(DAILY_MAX_KEY);
    if (rawMax) {
      inMemoryDailyMax = JSON.parse(rawMax);
    }
  } catch (e) {
    console.warn('Failed to parse daily max tokens from storage:', e);
  }

  try {
    const rawRetired = localStorage.getItem(RETIRED_TOKENS_KEY);
    if (rawRetired) {
      const parsed = JSON.parse(rawRetired);
      if (Array.isArray(parsed)) {
        inMemoryRetiredTokens = parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to parse retired daily tokens from storage:', e);
  }
  isInitialized = true;
}

function saveToStorage() {
  try {
    localStorage.setItem(TOKEN_LEDGER_KEY, JSON.stringify(inMemoryLedger));
    localStorage.setItem(DAILY_MAX_KEY, JSON.stringify(inMemoryDailyMax));
    localStorage.setItem(RETIRED_TOKENS_KEY, JSON.stringify(inMemoryRetiredTokens));
  } catch (e) {
    console.warn('Failed to persist token ledger to storage:', e);
  }
}

function registerRetiredToken(tokenNumber: number, tokenDate: string) {
  if (!(typeof tokenNumber === 'number' && tokenNumber > 0 && tokenDate)) return;
  const exists = inMemoryRetiredTokens.some(
    (t) => t.tokenNumber === tokenNumber && t.tokenDate === tokenDate
  );
  if (!exists) {
    inMemoryRetiredTokens.push({ tokenNumber, tokenDate });
  }
  inMemoryDailyMax[tokenDate] = Math.max(inMemoryDailyMax[tokenDate] || 0, tokenNumber);
}

function isTokenRetiredOnDate(
  tokenNumber: number,
  dateKey: string,
  allRecords?: MeritRecord[]
): boolean {
  if (inMemoryRetiredTokens.some((t) => t.tokenDate === dateKey && t.tokenNumber === tokenNumber)) {
    return true;
  }
  if (allRecords && allRecords.length > 0) {
    for (const r of allRecords) {
      if (
        r.retiredDailyTokens?.some(
          (rt) => rt.tokenDate === dateKey && rt.tokenNumber === tokenNumber
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

export function clearTokenLedger() {
  inMemoryLedger = {};
  inMemoryDailyMax = {};
  inMemoryRetiredTokens = [];
  isInitialized = true;
  try {
    localStorage.removeItem(TOKEN_LEDGER_KEY);
    localStorage.removeItem(DAILY_MAX_KEY);
    localStorage.removeItem(RETIRED_TOKENS_KEY);
  } catch (e) {
    console.warn('Failed to clear token ledger from storage:', e);
  }
}

/**
 * Standardizes a date into YYYY-MM-DD string key for grouping daily tokens.
 */
export function getStandardDateKey(record: Partial<MeritRecord>): string {
  if (record.tokenDate && record.tokenDate.trim()) {
    return record.tokenDate.trim();
  }
  if (record.reportingDate && record.reportingDate.trim()) {
    const raw = record.reportingDate.trim();
    const ddmmyyyy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (ddmmyyyy) {
      return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    }
    return raw;
  }
  if (record.admissionDate && record.admissionDate.trim()) {
    const raw = record.admissionDate.trim();
    const ddmmyyyy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (ddmmyyyy) {
      return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    }
    return raw;
  }
  if (record.updatedAt) {
    try {
      const d = new Date(record.updatedAt);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch {
      // fallback
    }
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Extracts a numeric timestamp for candidate arrival/reporting.
 */
export function getRecordTimestamp(record: MeritRecord): number {
  if (record.updatedAt) {
    const t = new Date(record.updatedAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  if (record.reportingDate) {
    const dateKey = getStandardDateKey(record);
    const timeStr = record.reportingTime || '09:00:00 AM';
    const parsed = new Date(`${dateKey} ${timeStr}`).getTime();
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return (record.rank || 999999);
}

/**
 * Looks up existing assigned token entry for a candidate from record or persistent ledger.
 */
export function getAssignedTokenForCandidate(candidate: Partial<MeritRecord>): TokenEntry | null {
  if (isSpotCandidate(candidate)) {
    return null;
  }
  loadFromStorage();
  const spotRec = false;
  const bcKey = (candidate.barcodeNumber || '').trim().toUpperCase();
  const idKey = candidate.id || '';

  // Direct property check
  if (typeof candidate.tokenNumber === 'number' && candidate.tokenNumber > 0) {
    const dateKey = candidate.tokenDate || getStandardDateKey(candidate);
    const entry: TokenEntry = {
      tokenNumber: candidate.tokenNumber,
      tokenDate: dateKey,
      barcodeNumber: bcKey,
      candidateId: idKey,
      candidateName: candidate.applicantName || candidate.name,
      assignedAt: candidate.updatedAt || new Date().toISOString(),
    };
    if (!spotRec && bcKey) inMemoryLedger[bcKey] = entry;
    if (idKey) inMemoryLedger[idKey] = entry;
    inMemoryDailyMax[dateKey] = Math.max(inMemoryDailyMax[dateKey] || 0, candidate.tokenNumber);
    saveToStorage();
    return entry;
  }

  // Check ledger by ID first (always exact, essential for spot duplicates)
  if (idKey && inMemoryLedger[idKey]) {
    return inMemoryLedger[idKey];
  }

  // Check ledger by barcode only for non-spot records
  if (!spotRec && bcKey && inMemoryLedger[bcKey]) {
    return inMemoryLedger[bcKey];
  }

  return null;
}

/**
 * Removes an assigned token from a candidate when reporting is undone and
 * permanently retires that token number for that day so no student reuses it.
 * If the student reports again later, assignPermanentDailyToken will issue a new token.
 */
export function releaseAndRetireTokenForCandidate(
  candidate: Partial<MeritRecord>
): RetiredTokenEntry | null {
  loadFromStorage();
  const spotRec = isSpotCandidate(candidate);
  const bcKey = (candidate.barcodeNumber || '').trim().toUpperCase();
  const idKey = candidate.id || '';

  let removedToken =
    typeof candidate.tokenNumber === 'number' && candidate.tokenNumber > 0
      ? candidate.tokenNumber
      : 0;
  let removedDate = (candidate.tokenDate || '').trim();

  const ledgerByBc = !spotRec && bcKey ? inMemoryLedger[bcKey] : undefined;
  const ledgerById = idKey ? inMemoryLedger[idKey] : undefined;

  if (!removedToken) {
    if (ledgerById && ledgerById.tokenNumber > 0) {
      removedToken = ledgerById.tokenNumber;
      if (!removedDate) removedDate = ledgerById.tokenDate;
    } else if (ledgerByBc && ledgerByBc.tokenNumber > 0) {
      removedToken = ledgerByBc.tokenNumber;
      if (!removedDate) removedDate = ledgerByBc.tokenDate;
    }
  }

  if (!removedDate) {
    removedDate = getStandardDateKey(candidate);
  }

  if (!spotRec && bcKey) delete inMemoryLedger[bcKey];
  if (idKey) delete inMemoryLedger[idKey];

  // Also purge any stray ledger keys referencing this candidate
  Object.keys(inMemoryLedger).forEach((key) => {
    const entry = inMemoryLedger[key];
    const matchByBc = !spotRec && bcKey && entry.barcodeNumber === bcKey;
    const matchById = idKey && entry.candidateId === idKey;
    if (matchByBc || matchById) {
      if (!removedToken && entry.tokenNumber > 0) {
        removedToken = entry.tokenNumber;
        if (!removedDate) removedDate = entry.tokenDate;
      }
      delete inMemoryLedger[key];
    }
  });

  if (removedToken > 0 && removedDate) {
    registerRetiredToken(removedToken, removedDate);
    saveToStorage();
    return { tokenNumber: removedToken, tokenDate: removedDate };
  }

  saveToStorage();
  return null;
}

/**
 * Assigns or retrieves the daily token number for a candidate.
 *
 * Rules guaranteed:
 * 1. Once assigned to an actively reported candidate, their token number stays fixed.
 * 2. When reporting is undone, the token is removed and retired for that day (never reused).
 * 3. Daily token sequences start from 1 on each calendar day (YYYY-MM-DD).
 * 4. The maximum token counter for each day is strictly non-decreasing.
 * 5. If an undone applicant reports again, they receive a brand-new token number.
 */
export function assignPermanentDailyToken(
  candidate: MeritRecord,
  allRecords?: MeritRecord[],
  targetDateKey?: string
): { tokenNumber: number; tokenDate: string } {
  if (isSpotCandidate(candidate)) {
    return { tokenNumber: 0, tokenDate: '' };
  }
  loadFromStorage();

  // 1. Check if candidate already has an active assigned token in ledger or record
  const existing = getAssignedTokenForCandidate(candidate);
  if (existing) {
    return {
      tokenNumber: existing.tokenNumber,
      tokenDate: existing.tokenDate,
    };
  }

  // 2. Determine target date key (YYYY-MM-DD)
  const dateKey = targetDateKey || candidate.tokenDate || getStandardDateKey(candidate);

  // 3. Find max token issued or retired so far for that specific calendar day
  let maxToken = inMemoryDailyMax[dateKey] || 0;

  // Check all active entries in ledger for that date
  Object.values(inMemoryLedger).forEach((entry) => {
    if (entry.tokenDate === dateKey && entry.tokenNumber > maxToken) {
      maxToken = entry.tokenNumber;
    }
  });

  // Check all retired tokens in memory for that date
  inMemoryRetiredTokens.forEach((rt) => {
    if (rt.tokenDate === dateKey && rt.tokenNumber > maxToken) {
      maxToken = rt.tokenNumber;
    }
  });

  // Check all existing records passed (both active and retired tokens)
  if (allRecords && allRecords.length > 0) {
    allRecords.forEach((r) => {
      const rKey = r.tokenDate || getStandardDateKey(r);
      if (rKey === dateKey && typeof r.tokenNumber === 'number' && r.tokenNumber > maxToken) {
        maxToken = r.tokenNumber;
      }
      r.retiredDailyTokens?.forEach((rt) => {
        if (rt.tokenDate === dateKey && rt.tokenNumber > maxToken) {
          maxToken = rt.tokenNumber;
        }
      });
    });
  }

  let nextTokenNumber = maxToken + 1;
  while (isTokenRetiredOnDate(nextTokenNumber, dateKey, allRecords)) {
    nextTokenNumber += 1;
  }
  inMemoryDailyMax[dateKey] = nextTokenNumber;

  const spotRec = isSpotCandidate(candidate);
  const bcKey = (candidate.barcodeNumber || '').trim().toUpperCase();
  const idKey = candidate.id;

  const newEntry: TokenEntry = {
    tokenNumber: nextTokenNumber,
    tokenDate: dateKey,
    barcodeNumber: bcKey,
    candidateId: idKey,
    candidateName: candidate.applicantName || candidate.name,
    assignedAt: new Date().toISOString(),
  };

  if (!spotRec && bcKey) inMemoryLedger[bcKey] = newEntry;
  if (idKey) inMemoryLedger[idKey] = newEntry;

  saveToStorage();

  return {
    tokenNumber: nextTokenNumber,
    tokenDate: dateKey,
  };
}

/**
 * Backward-compatible alias for assignPermanentDailyToken.
 */
export function getNextDailyTokenNumber(
  candidate: MeritRecord,
  allRecords: MeritRecord[],
  targetDateKey?: string
): number {
  return assignPermanentDailyToken(candidate, allRecords, targetDateKey).tokenNumber;
}

/**
 * Safely resolves the fixed token number for a candidate.
 * NEVER falls back to dynamic row index (idx + 1).
 */
export function getTokenForCandidate(
  candidate: MeritRecord,
  tokenMap?: Map<string, number>
): number {
  if (isSpotCandidate(candidate)) {
    return 0;
  }
  // 1. Direct candidate tokenNumber property
  if (typeof candidate.tokenNumber === 'number' && candidate.tokenNumber > 0) {
    return candidate.tokenNumber;
  }

  // 2. Lookup in tokenMap if provided
  if (tokenMap) {
    const fromMapId = tokenMap.get(candidate.id);
    if (typeof fromMapId === 'number' && fromMapId > 0) return fromMapId;

    if (!isSpotCandidate(candidate) && candidate.barcodeNumber) {
      const fromMapBc = tokenMap.get(candidate.barcodeNumber.trim().toUpperCase()) ?? tokenMap.get(candidate.barcodeNumber);
      if (typeof fromMapBc === 'number' && fromMapBc > 0) return fromMapBc;
    }
  }

  // 3. Lookup in persistent ledger
  const existing = getAssignedTokenForCandidate(candidate);
  if (existing && existing.tokenNumber > 0) {
    return existing.tokenNumber;
  }

  // 4. If candidate is Reported and needs a token assigned right now, assign permanently
  if (candidate.status === 'Reported' || candidate.status === 'Reported & Verified' || candidate.status === 'Admission Confirmed') {
    const assigned = assignPermanentDailyToken(candidate);
    return assigned.tokenNumber;
  }

  return 0;
}

/**
 * Synchronizes an array of records with the persistent token ledger.
 * Attaches tokenNumber and tokenDate to any record that has an entry in the ledger.
 */
export function syncRecordsWithLedger(records: MeritRecord[]): MeritRecord[] {
  loadFromStorage();
  let changed = false;

  const synced = records.map((record) => {
    // Sync any retired daily tokens from Firestore records into local storage
    if (record.retiredDailyTokens && record.retiredDailyTokens.length > 0) {
      record.retiredDailyTokens.forEach((rt) => {
        const beforeCount = inMemoryRetiredTokens.length;
        const prevMax = inMemoryDailyMax[rt.tokenDate] || 0;
        registerRetiredToken(rt.tokenNumber, rt.tokenDate);
        if (inMemoryRetiredTokens.length !== beforeCount || inMemoryDailyMax[rt.tokenDate] !== prevMax) {
          changed = true;
        }
      });
    }

    const spotRec = isSpotCandidate(record);
    const bcKey = (record.barcodeNumber || '').trim().toUpperCase();
    const idKey = record.id;

    // Spot Reporting & Waiting Lists do not use token numbers
    if (spotRec) {
      if (idKey && inMemoryLedger[idKey]) {
        delete inMemoryLedger[idKey];
        changed = true;
      }
      if (record.tokenNumber || record.tokenDate) {
        return { ...record, tokenNumber: 0, tokenDate: '' };
      }
      return record;
    }

    // If tokenNumber was explicitly cleared (0) and candidate is not actively reported,
    // purge any stale entry from local ledger instead of re-attaching an undone token
    if (record.tokenNumber === 0 && !isMarkedReportedByOic(record)) {
      if (!spotRec && bcKey && inMemoryLedger[bcKey]) {
        delete inMemoryLedger[bcKey];
        changed = true;
      }
      if (idKey && inMemoryLedger[idKey]) {
        delete inMemoryLedger[idKey];
        changed = true;
      }
      return record;
    }

    // If record already has valid tokenNumber, ensure it's registered
    if (typeof record.tokenNumber === 'number' && record.tokenNumber > 0) {
      const dateKey = record.tokenDate || getStandardDateKey(record);

      if ((!spotRec && !inMemoryLedger[bcKey]) || (idKey && !inMemoryLedger[idKey])) {
        const entry: TokenEntry = {
          tokenNumber: record.tokenNumber,
          tokenDate: dateKey,
          barcodeNumber: bcKey,
          candidateId: idKey,
          candidateName: record.applicantName || record.name,
          assignedAt: record.updatedAt || new Date().toISOString(),
        };
        if (!spotRec && bcKey) inMemoryLedger[bcKey] = entry;
        if (idKey) inMemoryLedger[idKey] = entry;
        inMemoryDailyMax[dateKey] = Math.max(inMemoryDailyMax[dateKey] || 0, record.tokenNumber);
        changed = true;
      }
      return record;
    }

    // Otherwise check if ledger has an active token for this candidate
    if (isMarkedReportedByOic(record)) {
      const existing = getAssignedTokenForCandidate(record);
      if (existing && existing.tokenNumber > 0) {
        return {
          ...record,
          tokenNumber: existing.tokenNumber,
          tokenDate: existing.tokenDate,
        };
      }
    }

    return record;
  });

  if (changed) {
    saveToStorage();
  }

  return synced;
}

/**
 * Builds a fast lookup map of record id and barcodeNumber -> fixed token number.
 * Respects already assigned token numbers permanently.
 */
export function buildTokenMap(
  allRecords: MeritRecord[],
  filterRound?: RoundType
): Map<string, number> {
  loadFromStorage();
  syncRecordsWithLedger(allRecords);

  const map = new Map<string, number>();

  const relevantRecords = filterRound
    ? allRecords.filter((r) => r.roundType === filterRound)
    : allRecords;

  // Populate token map for all candidates using the persistent token resolution
  relevantRecords.forEach((cand) => {
    const token = getTokenForCandidate(cand);
    if (token > 0) {
      map.set(cand.id, token);
      if (!isSpotCandidate(cand) && cand.barcodeNumber) {
        map.set(cand.barcodeNumber.trim().toUpperCase(), token);
        map.set(cand.barcodeNumber, token);
      }
    }
  });

  return map;
}

/**
 * Strictly checks whether an applicant is currently marked as "Reported" in the OIC Reporting Console.
 * 
 * Rules:
 * 1. An applicant is ONLY considered marked reported if their active status is:
 *    - 'Reported' (actively marked reported by OIC desk, awaiting scrutiny)
 *    - 'Reported & Verified' (verified by verification desk)
 *    - 'Admission Confirmed' (final admission confirmed)
 *    - OR 'Rejected' ONLY IF they were previously reported by OIC (having an active reportingDate)
 * 2. An applicant is strictly NOT marked reported if:
 *    - status is 'Selected', 'Spot Eligible', 'Waiting', or 'Absent'
 *    - OR their reporting was undone by an OIC officer in the OIC console (which resets status to 'Selected' and clears reportingDate)
 *    - Note: even if a permanent token number was preserved in the candidate ledger per rules,
 *      if they are in 'Selected' / not reported, they must NEVER appear in the Verifying Officer Console.
 */
export function isMarkedReportedByOic(record: MeritRecord | null | undefined): boolean {
  if (!record) return false;

  const status = record.status;

  // Unreported / un-processed / absent candidates
  if (
    status === 'Selected' || 
    status === 'Spot Eligible' || 
    status === 'Waiting' || 
    status === 'Absent'
  ) {
    return false;
  }

  // Active reported statuses
  if (
    status === 'Reported' || 
    status === 'Reported & Verified' || 
    status === 'Admission Confirmed'
  ) {
    return true;
  }

  // Candidates flagged/rejected during document scrutiny, only if they physically reported through OIC
  if (status === 'Rejected') {
    return Boolean(record.reportingDate && record.reportingDate.trim() !== '');
  }

  return false;
}

/**
 * Determines whether a candidate belongs in the Verification Officer Console:
 * 1. Selection Round applicants actively marked Reported in OIC Reporting Console.
 * 2. Published Spot Admission candidates in Provisionally Selected with Selected (or Admitted) status
 *    — excluding Waiting List, Denied to Take Admission, and Unreachable candidates.
 */
export function isEligibleForVerificationConsole(record: MeritRecord | null | undefined): boolean {
  if (!record) return false;

  if (!isSpotRoundType(record.roundType)) {
    return isMarkedReportedByOic(record);
  }

  if (record.spotDestination === 'oic_spot_console' || record.spotPublished !== true) {
    return false;
  }

  if (
    record.spotAdmissionStatus === 'Denied to Take Admission' ||
    record.spotAdmissionStatus === 'Unreachable'
  ) {
    return false;
  }

  return (
    record.spotListCategory === 'provisionally_selected' &&
    (record.spotAdmissionStatus === 'Selected' ||
      record.spotAdmissionStatus === 'Admitted' ||
      !record.spotAdmissionStatus)
  );
}
