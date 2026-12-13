import { MeritRecord, StreamType, VacancySeat } from '../types/admission';

// Default merit records are empty so the system starts clean for real admissions
export const INITIAL_MERIT_RECORDS: MeritRecord[] = [];

export const SPOT_VACANCIES_STORAGE_KEY = 'pcb_spot_vacancies_v2';

/**
 * Generates a deterministic, Firestore-safe document ID (^[a-zA-Z0-9_-]+$, maxLength 128)
 * for any Honours subject name.
 */
export function getVacancyDocId(subject: string): string {
  const slug = subject
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 110);
  return `vac_${slug || 'subject'}`;
}

interface CatalogSubjectDef {
  stream: StreamType;
  subject: string;
}

const SPOT_HONOURS_CATALOG: CatalogSubjectDef[] = [
  // Arts (AEDP + Core Honours)
  { stream: 'Arts', subject: 'B.A in Economics and data analytics (AEDP)' },
  { stream: 'Arts', subject: 'B.A in English and Translation & digital humanities (AEDP)' },
  { stream: 'Arts', subject: 'B.A in History with Tourism and Hospitality Operations (AEDP)' },
  { stream: 'Arts', subject: 'Economics' },
  { stream: 'Arts', subject: 'Education' },
  { stream: 'Arts', subject: 'English' },
  { stream: 'Arts', subject: 'Geography' },
  { stream: 'Arts', subject: 'Hindi' },
  { stream: 'Arts', subject: 'History' },
  { stream: 'Arts', subject: 'Odia' },
  { stream: 'Arts', subject: 'Philosophy' },
  { stream: 'Arts', subject: 'Political Science' },
  { stream: 'Arts', subject: 'Psychology' },
  { stream: 'Arts', subject: 'Sanskrit' },
  { stream: 'Arts', subject: 'Sociology' },

  // Biological Science (AEDP + Core Honours)
  { stream: 'Science', subject: 'B.SC in Botany with Tissue culture and vertical gardening (AEDP)' },
  { stream: 'Science', subject: 'B.SC in Zoology and integrative bioscience (AEDP)' },
  { stream: 'Science', subject: 'Botany' },
  { stream: 'Science', subject: 'Zoology' },

  // Commerce (AEDP + Core Honours)
  { stream: 'Commerce', subject: 'B.Com in Banking, Financial Services and Insurance and Commerce (AEDP)' },
  { stream: 'Commerce', subject: 'Commerce' },

  // Physical Science & Computer Science (AEDP + Core Honours)
  { stream: 'Science', subject: 'B.SC in Chemistry and Industrial Chemistry (AEDP)' },
  { stream: 'Science', subject: 'B.Sc. in Mathematics & Computing (AEDP)' },
  { stream: 'Science', subject: 'Chemistry' },
  { stream: 'Science', subject: 'Mathematics' },
  { stream: 'Science', subject: 'Physics' },
  { stream: 'Science', subject: 'Statistics' },
  { stream: 'Science', subject: 'Computer Science' },
];

export const VACANCY_DATA: VacancySeat[] = SPOT_HONOURS_CATALOG.map((item) => ({
  id: getVacancyDocId(item.subject),
  stream: item.stream,
  subject: item.subject,
  totalSeats: 0,
  admittedSeats: 0,
  vacantSeats: 0,
  cutoffPercentage: 0,
}));

/**
 * Merges saved Firestore / localStorage vacancy documents onto the canonical 28 Honours subjects,
 * preserving the canonical order and appending any additional Admin-added subjects.
 */
export function mergeVacanciesWithCatalog(saved: VacancySeat[]): VacancySeat[] {
  const savedById = new Map<string, VacancySeat>();
  const savedByLowerSubject = new Map<string, VacancySeat>();

  saved.forEach((v) => {
    if (!v || !v.subject) return;
    const id = v.id || getVacancyDocId(v.subject);
    savedById.set(id, { ...v, id });
    savedByLowerSubject.set(v.subject.trim().toLowerCase(), { ...v, id });
  });

  const usedIds = new Set<string>();
  const merged: VacancySeat[] = VACANCY_DATA.map((base) => {
    const id = base.id || getVacancyDocId(base.subject);
    const match =
      savedById.get(id) || savedByLowerSubject.get(base.subject.trim().toLowerCase());
    if (match) {
      usedIds.add(match.id || id);
      return {
        ...base,
        ...match,
        id,
        stream: match.stream || base.stream,
        subject: base.subject,
        vacantSeats: Number.isFinite(Number(match.vacantSeats))
          ? Math.max(0, Math.min(9999, Math.floor(Number(match.vacantSeats))))
          : 0,
        totalSeats: Number.isFinite(Number(match.totalSeats))
          ? Math.max(0, Math.min(9999, Math.floor(Number(match.totalSeats))))
          : 0,
        admittedSeats: Number.isFinite(Number(match.admittedSeats))
          ? Math.max(0, Math.min(9999, Math.floor(Number(match.admittedSeats))))
          : 0,
        cutoffPercentage: Number.isFinite(Number(match.cutoffPercentage))
          ? Math.max(0, Math.min(100, Number(match.cutoffPercentage)))
          : 0,
      };
    }
    return { ...base, id };
  });

  // Append any custom subjects added by Admin that are not in the 28 canonical subjects
  saved.forEach((v) => {
    if (!v || !v.subject) return;
    const id = v.id || getVacancyDocId(v.subject);
    const lower = v.subject.trim().toLowerCase();
    const alreadyInCatalog = VACANCY_DATA.some(
      (b) => b.subject.trim().toLowerCase() === lower || b.id === id
    );
    if (!alreadyInCatalog && !usedIds.has(id)) {
      usedIds.add(id);
      merged.push({
        id,
        stream: v.stream || 'Science',
        subject: v.subject.trim().slice(0, 160),
        totalSeats: Number.isFinite(Number(v.totalSeats)) ? Math.max(0, Math.floor(Number(v.totalSeats))) : 0,
        admittedSeats: Number.isFinite(Number(v.admittedSeats)) ? Math.max(0, Math.floor(Number(v.admittedSeats))) : 0,
        vacantSeats: Number.isFinite(Number(v.vacantSeats)) ? Math.max(0, Math.floor(Number(v.vacantSeats))) : 0,
        cutoffPercentage: Number.isFinite(Number(v.cutoffPercentage)) ? Math.max(0, Math.min(100, Number(v.cutoffPercentage))) : 0,
        updatedAt: v.updatedAt,
        updatedBy: v.updatedBy,
      });
    }
  });

  return merged;
}
