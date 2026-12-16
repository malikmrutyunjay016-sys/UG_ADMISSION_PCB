export type StreamType = 'Science' | 'Arts' | 'Commerce' | 'Self-Financing';

export type PhaseType = 'phase_1' | 'phase_2' | 'phase_3';

export type RoundType = 
  | 'selection_round_1' 
  | 'selection_round_2' 
  | 'selection_round_3'
  | 'spot_round_1' 
  | 'spot_round_2' 
  | 'waiting_list';

export type CandidateStatus = 
  | 'Selected' 
  | 'Reported'
  | 'Provisionally Admitted' 
  | 'Waiting' 
  | 'Spot Eligible' 
  | 'Document Verification Pending' 
  | 'Reported & Verified'
  | 'Admission Confirmed' 
  | 'Absent'
  | 'Rejected';

export type MilestoneStatus = 'Completed' | 'Pending' | 'Hold' | 'Rejected';

export interface MilestoneStepData {
  completed: boolean;
  status: MilestoneStatus;
  completedAt: string;
  details: string;
  reference: string;
}

export interface StudentMilestones {
  provisionalSelection: MilestoneStepData;
  reportAtCollege: MilestoneStepData;
  physicalDocumentVerification: MilestoneStepData;
  finalRollNumberAllocation: MilestoneStepData;
}

export type SpotListCategory = 'provisionally_selected' | 'waiting_list';

export type SpotAdmissionStatus =
  | 'Selected'
  | 'Admitted'
  | 'Denied to Take Admission'
  | 'Unreachable';

export interface MeritRecord {
  id: string;
  // 10 SAMS Admission Fields:
  barcodeNumber: string;       // 1. Barcode No
  applicantName?: string;      // 2. Applicant Name
  name: string;               // Candidate Name (compatibility)
  admissionDate?: string;      // 3. Admission Date
  percentage: number;          // 4. Mark(%)
  maxMarks?: number;           // Optional Max Marks (e.g. 600 for CHSE, 500 for CBSE)
  marksSecured?: number;       // Optional Marks Secured
  socialCategory?: string;     // 5. Social Category (GEN, SC, ST, OBC, SEBC)
  selectionCategory?: string;  // 6. Selection Category (UR, SC, ST, ESM, PWD)
  mobileNumber?: string;       // 7. Mobile Number
  mobile: string;             // Mobile (compatibility)
  boardName?: string;          // 8. Board Name (CHSE, CBSE, ICSE, etc.)
  stream: StreamType;          // 9. Stream (Science, Arts, Commerce, etc.)
  majorSubject?: string;       // 10. Major Subject (Physics, Pol Science, etc.)
  subject: string;            // Major / Honours Subject (compatibility)

  // System & Flow Fields:
  email: string;
  phase?: PhaseType;          // Admission Phase (phase_1, phase_2, phase_3)
  roundType: RoundType;
  category: string;           // Fallback / standard category
  rank: number;
  waitingRank?: string;       // Spot / Waiting List rank (e.g. "1", "12", "WL-05")
  status: CandidateStatus;
  reportingDate?: string;
  reportingTime?: string;
  reportedAt?: string;         // ISO timestamp when candidate physically reported at OIC Desk
  tokenNumber?: number;        // Daily token number assigned upon reporting (0 when removed on undo)
  tokenDate?: string;          // Standardized date key (YYYY-MM-DD) for token sequence scope
  retiredDailyTokens?: Array<{ tokenNumber: number; tokenDate: string }>; // Tokens removed via undo and retired for that day
  verifiedAt?: string;         // ISO timestamp when physical documents were verified
  verifiedBy?: string;         // Officer name who verified documents
  rollNumber?: string;         // College Class Roll Number (e.g. BS26-001, BA26-045, BC26-012)
  rollAllottedAt?: string;     // Timestamp when roll number was allotted
  rollAllottedBy?: string;     // Officer name who allotted roll number
  milestones?: StudentMilestones; // Persisted 4-stage e-Admission milestone progress
  reportingConsole?: 'oic_reporting' | 'oic_spot_reporting'; // Isolates Selection Round uploads to OIC Reporting Console and Spot uploads to OIC Spot Reporting Console
  spotDestination?: 'oic_spot_console' | 'spot_waiting_list'; // Routes Spot Reporting uploads to OIC Spot Reporting Console
  spotPublished?: boolean;     // True once published from Spot Reporting & Waiting Lists to Spot Admission
  spotPublishedAt?: string;    // ISO timestamp when transferred to Spot Admission
  spotListCategory?: SpotListCategory; // Provisionally Selected vs Waiting List in Spot Admission
  spotAdmissionStatus?: SpotAdmissionStatus; // Selected, Admitted, or Denied to Take Admission
  spotStatusUpdatedAt?: string; // ISO timestamp of latest Spot Admission status decision
  spotMeritRank?: number;      // 1-based Honours merit rank assigned on publish
  spotPromotedFromWaitlist?: boolean; // True when promoted from Waiting List after a seat denial
  spotSeatTransferredFrom?: string;   // Candidate name/barcode whose denied seat was transferred to this student
  spotSeatTransferredTo?: string;     // Candidate name/barcode who received this student's vacated seat
  spotSeatTransferredToId?: string;   // Record ID of the candidate who received this student's vacated seat
  notes?: string;
  updatedAt?: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
  uploadedAt: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  notes?: string;
}

export interface StudentApplication {
  id: string;
  userId: string;
  barcodeNumber: string;
  name: string;
  mobile: string;
  email: string;
  stream: StreamType;
  subject: string;
  status: CandidateStatus;
  documents: {
    clc?: DocumentItem;
    marksheet12?: DocumentItem;
    certificate10?: DocumentItem;
    casteCert?: DocumentItem;
    photo?: DocumentItem;
    conductCert?: DocumentItem;
    cafCopy?: DocumentItem;
  };
  feeStatus: 'Pending' | 'Paid' | 'Exempted';
  transactionId?: string;
  reportingDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VacancySeat {
  id?: string;
  stream: StreamType;
  subject: string;
  totalSeats: number;
  admittedSeats: number;
  vacantSeats: number;
  cutoffPercentage: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type NoticeCategory =
  | 'Selection Round'
  | 'Spot Round'
  | 'Verification'
  | 'Roll Allotment'
  | 'General'
  | 'Urgent';

export interface AdmissionNotice {
  id: string;
  title: string;
  category: NoticeCategory;
  description: string;
  noticeDate: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentSize?: number;
  attachmentUrl?: string;
  postedBy?: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt?: string;
}

