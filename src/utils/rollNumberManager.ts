import { MeritRecord } from '../types/admission';

export type RollStreamKey =
  | 'arts'
  | 'arts_aedp'
  | 'physical_science'
  | 'physical_science_aedp'
  | 'biological_science'
  | 'biological_science_aedp'
  | 'commerce'
  | 'commerce_aedp'
  | 'computer_science';

export interface RollStreamDefinition {
  key: RollStreamKey;
  label: string;
  defaultPrefix: string;
  defaultPadLength: number;
  hint: string;
}

export interface StreamRollCounter {
  lastUsedRoll: string;
  prefix: string;
  lastNumber: number;
  padLength: number;
}

export type StreamRollCountersMap = Record<RollStreamKey, StreamRollCounter>;

export const ROLL_NUMBER_STREAMS: RollStreamDefinition[] = [
  {
    key: 'arts',
    label: 'Arts',
    defaultPrefix: 'BA26-',
    defaultPadLength: 3,
    hint: 'Regular B.A. Honours',
  },
  {
    key: 'arts_aedp',
    label: 'Arts AEDP',
    defaultPrefix: 'BAA26-',
    defaultPadLength: 3,
    hint: 'B.A. Apprenticeship Embedded (AEDP)',
  },
  {
    key: 'physical_science',
    label: 'Physical Science',
    defaultPrefix: 'PS26-',
    defaultPadLength: 3,
    hint: 'Physics, Chemistry, Mathematics, Statistics',
  },
  {
    key: 'physical_science_aedp',
    label: 'Physical Science AEDP',
    defaultPrefix: 'PSA26-',
    defaultPadLength: 3,
    hint: 'B.Sc. Physical Science (AEDP)',
  },
  {
    key: 'biological_science',
    label: 'Biological Science',
    defaultPrefix: 'BS26-',
    defaultPadLength: 3,
    hint: 'Botany, Zoology, Life Sciences',
  },
  {
    key: 'biological_science_aedp',
    label: 'Biological Science AEDP',
    defaultPrefix: 'BSA26-',
    defaultPadLength: 3,
    hint: 'B.Sc. Biological Science (AEDP)',
  },
  {
    key: 'commerce',
    label: 'Commerce',
    defaultPrefix: 'BC26-',
    defaultPadLength: 3,
    hint: 'Regular B.Com. Honours',
  },
  {
    key: 'commerce_aedp',
    label: 'Commerce AEDP',
    defaultPrefix: 'BCA26-',
    defaultPadLength: 3,
    hint: 'B.Com. Apprenticeship Embedded (AEDP)',
  },
  {
    key: 'computer_science',
    label: 'Computer Science',
    defaultPrefix: 'CS26-',
    defaultPadLength: 3,
    hint: 'Computer Science / BCA / Self-Financing IT',
  },
];

export const ROLL_COUNTERS_STORAGE_KEY = 'pcb_roll_number_last_used_v1';

export function getDefaultRollCounters(): StreamRollCountersMap {
  const map = {} as StreamRollCountersMap;
  ROLL_NUMBER_STREAMS.forEach((def) => {
    map[def.key] = {
      lastUsedRoll: '',
      prefix: def.defaultPrefix,
      lastNumber: 0,
      padLength: def.defaultPadLength,
    };
  });
  return map;
}

export function getStreamDefinition(key: RollStreamKey): RollStreamDefinition {
  return (
    ROLL_NUMBER_STREAMS.find((s) => s.key === key) || ROLL_NUMBER_STREAMS[0]
  );
}

/**
 * Classifies a candidate into one of the 9 official college roll number streams
 * based on their SAMS stream and major/honours subject.
 */
export function classifyCandidateRollStream(
  candidate: Pick<MeritRecord, 'stream' | 'majorSubject' | 'subject'>
): RollStreamKey {
  const st = (candidate.stream || '').toLowerCase().trim();
  const subj = (candidate.majorSubject || candidate.subject || '').toLowerCase().trim();
  const combined = `${st} ${subj}`.trim();

  const isAedp = /\baedp\b|apprenticeship/i.test(combined);

  // 1. Computer Science
  if (
    /computer\s*science|comp\.?\s*sc|computer\s*app|\bbca\b|\bmca\b|information\s*technology/i.test(
      combined
    ) ||
    (st === 'self-financing' && !/comm|art|bio|phys/i.test(subj))
  ) {
    return 'computer_science';
  }

  // 2. Commerce / Commerce AEDP
  if (
    /comm|account|finan|\bb\.?\s*com\b|\bbba\b/i.test(st) ||
    /accountancy|financial\s*management|commerce|\bb\.?\s*com\b/i.test(subj)
  ) {
    return isAedp ? 'commerce_aedp' : 'commerce';
  }

  // 3. Biological Science / Biological Science AEDP
  if (
    /biolog|botany|zoology|life\s*science|microbiolog|biotech/i.test(combined)
  ) {
    return isAedp ? 'biological_science_aedp' : 'biological_science';
  }

  // 4. Physical Science / Physical Science AEDP
  if (
    /physical/i.test(combined) ||
    st === 'science' ||
    /phys|chem|math|stat|geology|electron|\bb\.?\s*sc\b/i.test(combined)
  ) {
    return isAedp ? 'physical_science_aedp' : 'physical_science';
  }

  // 5. Arts / Arts AEDP (default fallback for Arts & Humanities)
  return isAedp ? 'arts_aedp' : 'arts';
}

/**
 * Parses an admin-entered or existing roll number string (e.g. "BA26-045", "PS-26-012", or "45")
 * into structured { lastUsedRoll, prefix, lastNumber, padLength }.
 */
export function parseRollNumberInput(
  rawInput: string,
  defaultPrefix: string,
  defaultPadLength = 3
): StreamRollCounter {
  const trimmed = (rawInput || '').trim().toUpperCase();
  if (!trimmed) {
    return {
      lastUsedRoll: '',
      prefix: defaultPrefix,
      lastNumber: 0,
      padLength: defaultPadLength,
    };
  }

  // Only digits entered, e.g. "45" or "045" or "0"
  if (/^\d+$/.test(trimmed)) {
    const num = Math.min(parseInt(trimmed, 10) || 0, 999999);
    const padLength = Math.min(Math.max(defaultPadLength, trimmed.length), 8);
    if (num <= 0) {
      return {
        lastUsedRoll: '',
        prefix: defaultPrefix,
        lastNumber: 0,
        padLength,
      };
    }
    return {
      lastUsedRoll: `${defaultPrefix}${String(num).padStart(padLength, '0')}`,
      prefix: defaultPrefix,
      lastNumber: num,
      padLength,
    };
  }

  // Prefix + trailing number, e.g. "BA26-045", "BS(P)26-012", "26BA045"
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (match) {
    const head = match[1].slice(0, 32);
    const digits = match[2];
    const num = Math.min(parseInt(digits, 10) || 0, 999999);
    const padLength = Math.min(Math.max(digits.length, 1), 8);
    const prefix = head || defaultPrefix;
    return {
      lastUsedRoll: num > 0 ? `${prefix}${String(num).padStart(padLength, '0')}` : '',
      prefix,
      lastNumber: num,
      padLength,
    };
  }

  // Prefix only with no digits yet (e.g. "BA26-" -> reset counter to 0 with that prefix)
  const cleanPrefix = trimmed.slice(0, 32);
  return {
    lastUsedRoll: '',
    prefix: cleanPrefix,
    lastNumber: 0,
    padLength: defaultPadLength,
  };
}

export function formatRollFromCounter(
  prefix: string,
  seqNumber: number,
  padLength: number
): string {
  const safeNum = Math.max(1, seqNumber);
  const safePad = Math.min(Math.max(padLength || 3, 1), 8);
  return `${prefix}${String(safeNum).padStart(safePad, '0')}`;
}

/**
 * Merges partial saved counters with the 9 stream defaults.
 */
export function normalizeRollCounters(
  raw?: Partial<Record<RollStreamKey, Partial<StreamRollCounter>>> | null
): StreamRollCountersMap {
  const base = getDefaultRollCounters();
  if (!raw || typeof raw !== 'object') return base;

  ROLL_NUMBER_STREAMS.forEach((def) => {
    const entry = raw[def.key];
    if (entry && typeof entry === 'object') {
      const prefix =
        typeof entry.prefix === 'string' && entry.prefix.trim()
          ? entry.prefix.trim().toUpperCase().slice(0, 32)
          : def.defaultPrefix;
      const padLength =
        typeof entry.padLength === 'number' && entry.padLength >= 1 && entry.padLength <= 8
          ? entry.padLength
          : def.defaultPadLength;
      const lastNumber =
        typeof entry.lastNumber === 'number' && entry.lastNumber >= 0
          ? Math.min(Math.floor(entry.lastNumber), 999999)
          : 0;
      const lastUsedRoll =
        typeof entry.lastUsedRoll === 'string' && entry.lastUsedRoll.trim()
          ? entry.lastUsedRoll.trim().toUpperCase().slice(0, 64)
          : lastNumber > 0
          ? formatRollFromCounter(prefix, lastNumber, padLength)
          : '';
      base[def.key] = {
        lastUsedRoll,
        prefix,
        lastNumber,
        padLength,
      };
    }
  });

  return base;
}

/**
 * Computes the next available roll number for a given stream counter,
 * strictly continuing after counter.lastNumber while skipping any roll numbers
 * already occupied in existing records.
 */
export function getNextRollNumberForStream(
  streamKey: RollStreamKey,
  counters: StreamRollCountersMap,
  occupiedRollNumbers: Set<string>
): { rollNumber: string; seqNumber: number; updatedCounter: StreamRollCounter } {
  const def = getStreamDefinition(streamKey);
  const current = counters[streamKey] || {
    lastUsedRoll: '',
    prefix: def.defaultPrefix,
    lastNumber: 0,
    padLength: def.defaultPadLength,
  };

  let nextSeq = Math.max(0, current.lastNumber) + 1;
  let candidateRoll = formatRollFromCounter(current.prefix, nextSeq, current.padLength);

  let guard = 0;
  while (occupiedRollNumbers.has(candidateRoll.toUpperCase()) && guard < 10000) {
    nextSeq += 1;
    candidateRoll = formatRollFromCounter(current.prefix, nextSeq, current.padLength);
    guard += 1;
  }

  return {
    rollNumber: candidateRoll,
    seqNumber: nextSeq,
    updatedCounter: {
      lastUsedRoll: candidateRoll,
      prefix: current.prefix,
      lastNumber: nextSeq,
      padLength: current.padLength,
    },
  };
}

/**
 * Builds a counter update when a roll number is assigned to a candidate.
 * Prevents regressing a higher counter if an officer is just editing an earlier roll number.
 */
export function advanceCounterWithAssignedRoll(
  streamKey: RollStreamKey,
  assignedRoll: string,
  counters: StreamRollCountersMap,
  allowRegression = false
): StreamRollCountersMap {
  const def = getStreamDefinition(streamKey);
  const current = counters[streamKey] || {
    lastUsedRoll: '',
    prefix: def.defaultPrefix,
    lastNumber: 0,
    padLength: def.defaultPadLength,
  };
  const parsed = parseRollNumberInput(assignedRoll, current.prefix, current.padLength);

  if (parsed.lastNumber <= 0) {
    return counters;
  }

  if (!allowRegression && current.lastNumber > 0 && parsed.prefix === current.prefix && parsed.lastNumber < current.lastNumber) {
    return counters;
  }

  return {
    ...counters,
    [streamKey]: parsed,
  };
}
