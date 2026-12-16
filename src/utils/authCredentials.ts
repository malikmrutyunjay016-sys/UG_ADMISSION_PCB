export type OfficerRole =
  | 'Super Admin'
  | 'OIC reporting'
  | 'OIC spot reporting'
  | 'OIC roll no'
  | 'Verifying Officer';

export interface OfficerCredential {
  id: string;
  loginId: string;
  password: string;
  officerName: string;
  desk: string;
  role: OfficerRole;
  active: boolean;
  order?: number;
  updatedAt: string;
}

export const INITIAL_OFFICER_CREDENTIALS: OfficerCredential[] = [
  // Set 1: Verifying Officer (Desk 1 - Science & Commerce)
  {
    id: 'vo_desk_1',
    loginId: 'vo.desk1@panchayatcollege.ac.in',
    password: 'Verify@2026A',
    officerName: 'Prof. B. K. Patel',
    desk: 'Verification Desk-1 (Science & Commerce)',
    role: 'Verifying Officer',
    active: true,
    order: 1,
    updatedAt: new Date().toISOString(),
  },
  // Set 2: Verifying Officer (Desk 2 - Arts & Social Sciences)
  {
    id: 'vo_desk_2',
    loginId: 'vo.desk2@panchayatcollege.ac.in',
    password: 'Verify@2026B',
    officerName: 'Dr. A. K. Mohanty',
    desk: 'Verification Desk-2 (Arts & Social Sciences)',
    role: 'Verifying Officer',
    active: true,
    order: 2,
    updatedAt: new Date().toISOString(),
  },
  // Set 3: OIC Reporting (Desk 1 - Science & Commerce)
  {
    id: 'oic_rep_1',
    loginId: 'oic.reporting1@panchayatcollege.ac.in',
    password: 'Report@2026A',
    officerName: 'Dr. S. K. Dash',
    desk: 'OIC Reporting Desk-1 (Science & Commerce)',
    role: 'OIC reporting',
    active: true,
    order: 3,
    updatedAt: new Date().toISOString(),
  },
  // Set 4: OIC Reporting (Desk 2 - Arts & Humanities)
  {
    id: 'oic_rep_2',
    loginId: 'oic.reporting2@panchayatcollege.ac.in',
    password: 'Report@2026B',
    officerName: 'Prof. M. K. Meher',
    desk: 'OIC Reporting Desk-2 (Arts & Humanities)',
    role: 'OIC reporting',
    active: true,
    order: 4,
    updatedAt: new Date().toISOString(),
  },
  // Set 5: OIC Spot Reporting (Desk 1 - Science & Commerce)
  {
    id: 'oic_spot_1',
    loginId: 'oic.spot1@panchayatcollege.ac.in',
    password: 'Spot@2026A',
    officerName: 'Prof. S. P. Nayak',
    desk: 'OIC Spot Reporting Desk-1 (Science & Commerce)',
    role: 'OIC spot reporting',
    active: true,
    order: 5,
    updatedAt: new Date().toISOString(),
  },
  // Set 6: OIC Spot Reporting (Desk 2 - Arts & Self-Financing)
  {
    id: 'oic_spot_2',
    loginId: 'oic.spot2@panchayatcollege.ac.in',
    password: 'Spot@2026B',
    officerName: 'Dr. K. C. Tripathy',
    desk: 'OIC Spot Reporting Desk-2 (Arts & Self-Financing)',
    role: 'OIC spot reporting',
    active: true,
    order: 6,
    updatedAt: new Date().toISOString(),
  },
  // Set 7: OIC Roll No (Desk 1 - Science Allotment)
  {
    id: 'oic_roll_1',
    loginId: 'oic.rollno1@panchayatcollege.ac.in',
    password: 'RollNo@2026A',
    officerName: 'Dr. P. K. Sahu',
    desk: 'OIC Roll No Allotment Desk-1 (UG Science)',
    role: 'OIC roll no',
    active: true,
    order: 7,
    updatedAt: new Date().toISOString(),
  },
  // Set 8: OIC Roll No (Desk 2 - Arts & Commerce Allotment)
  {
    id: 'oic_roll_2',
    loginId: 'oic.rollno2@panchayatcollege.ac.in',
    password: 'RollNo@2026B',
    officerName: 'Prof. R. N. Pradhan',
    desk: 'OIC Roll No Allotment Desk-2 (UG Arts & Commerce)',
    role: 'OIC roll no',
    active: true,
    order: 8,
    updatedAt: new Date().toISOString(),
  },
];

export const SUPER_ADMIN_CREDENTIAL: OfficerCredential = {
  id: 'admin_super',
  loginId: 'admin@panchayatcollege.ac.in',
  password: 'Panchayat@2026',
  officerName: 'Chief Admission Officer',
  desk: 'Principal & Central Admission Committee',
  role: 'Super Admin',
  active: true,
  updatedAt: new Date().toISOString(),
};

const STORAGE_KEY = 'pcb_officer_credentials_v2';

export function sortOfficerCredentials(list: OfficerCredential[]): OfficerCredential[] {
  return [...list].sort((a, b) => {
    const orderDiff = (a.order ?? 9999) - (b.order ?? 9999);
    if (orderDiff !== 0) return orderDiff;
    return a.id.localeCompare(b.id);
  });
}

export function createOfficerCredentialId(loginId: string, existingIds: Set<string>): string {
  const shortPart = (loginId.split('@')[0] || 'officer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'officer';
  const base = `officer_${shortPart}_${Date.now().toString(36)}`;
  let candidate = base.slice(0, 120);
  let counter = 1;
  while (existingIds.has(candidate)) {
    candidate = `${base}_${counter}`.slice(0, 120);
    counter += 1;
  }
  return candidate;
}

export function getStoredOfficerCredentials(): OfficerCredential[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sortOfficerCredentials(parsed);
      }
    }
  } catch (e) {
    console.warn('Could not read stored credentials:', e);
  }
  return INITIAL_OFFICER_CREDENTIALS;
}

export function saveOfficerCredentials(credentials: OfficerCredential[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
  } catch (e) {
    console.warn('Could not save credentials to storage:', e);
  }
}

export function resetOfficerCredentialsToDefault(): OfficerCredential[] {
  const fresh = INITIAL_OFFICER_CREDENTIALS.map((c, idx) => ({
    ...c,
    order: idx + 1,
    updatedAt: new Date().toISOString(),
  }));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch (e) {
    // ignore
  }
  return fresh;
}

export function verifyOfficerLogin(
  loginId: string,
  passwordInput: string,
  credentialsList?: OfficerCredential[]
): OfficerCredential | null {
  const cleanId = loginId.trim().toLowerCase();
  const cleanPass = passwordInput.trim();
  if (!cleanId || !cleanPass) return null;

  // 1. Check live synced / stored officer accounts (supports edited, added OIC, VO & Super Admin IDs)
  const list =
    credentialsList && credentialsList.length > 0
      ? credentialsList
      : getStoredOfficerCredentials();

  for (const cred of list) {
    if (!cred.active) continue;
    const credId = cred.loginId.trim().toLowerCase();
    const shortUsername = credId.split('@')[0].toLowerCase();

    // Quick aliases: e.g. "vo1" for vo.desk1, "roll1" for oic.rollno1, "rep1" for oic.reporting1, "spot1" for oic.spot1
    const alias1 =
      cred.id === 'vo_desk_1'
        ? 'vo1'
        : cred.id === 'vo_desk_2'
        ? 'vo2'
        : cred.id === 'oic_roll_1'
        ? 'roll1'
        : cred.id === 'oic_roll_2'
        ? 'roll2'
        : cred.id === 'oic_rep_1'
        ? 'rep1'
        : cred.id === 'oic_rep_2'
        ? 'rep2'
        : cred.id === 'oic_spot_1'
        ? 'spot1'
        : cred.id === 'oic_spot_2'
        ? 'spot2'
        : '';
    const aliasDesk =
      cred.id === 'vo_desk_1'
        ? 'vo.desk1'
        : cred.id === 'vo_desk_2'
        ? 'vo.desk2'
        : cred.id === 'oic_roll_1'
        ? 'oic.rollno1'
        : cred.id === 'oic_roll_2'
        ? 'oic.rollno2'
        : cred.id === 'oic_spot_1'
        ? 'oic.spot1'
        : cred.id === 'oic_spot_2'
        ? 'oic.spot2'
        : '';

    if (
      (cleanId === credId ||
        cleanId === shortUsername ||
        (alias1 && cleanId === alias1) ||
        (aliasDesk && cleanId === aliasDesk)) &&
      cleanPass === cred.password
    ) {
      return cred;
    }
  }

  // 2. Fallback check for built-in Super Admin account
  if (
    (cleanId === SUPER_ADMIN_CREDENTIAL.loginId.toLowerCase() ||
      cleanId === 'admin' ||
      cleanId === 'pcb_admin') &&
    cleanPass === SUPER_ADMIN_CREDENTIAL.password
  ) {
    return SUPER_ADMIN_CREDENTIAL;
  }

  return null;
}

/**
 * Filter candidates transferred to OIC Roll Number Console.
 * An applicant's data is transferred to this section when they are verified in the Verification Officer Console.
 */
export function isVerifiedForRollAllotment(r: {
  status?: string;
  notes?: string;
  rollNumber?: string;
  spotPublished?: boolean;
  spotListCategory?: string;
  spotAdmissionStatus?: string;
}): boolean {
  if (r.status === 'Rejected') return false;
  if (
    r.spotAdmissionStatus === 'Denied to Take Admission' ||
    r.spotAdmissionStatus === 'Unreachable'
  ) {
    return false;
  }
  if (r.spotPublished && r.spotListCategory === 'waiting_list') {
    return false;
  }
  return (
    r.status === 'Reported & Verified' ||
    r.status === 'Admission Confirmed' ||
    Boolean(r.notes?.toLowerCase().includes('verified & approved')) ||
    Boolean(r.notes?.toLowerCase().includes('documents verified')) ||
    Boolean(r.rollNumber)
  );
}
