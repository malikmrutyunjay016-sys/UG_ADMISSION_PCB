import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
import { MeritRecord, VacancySeat } from '../types/admission';

export interface SpotExportNoticeMeta {
  noticeNo: string;
  noticeDate: string; // DD/MM/YYYY
  phaseLabel: string; // e.g., Phase-I, Phase-II, Phase-III
  sessionLabel: string; // e.g., 2026-27
  includeEmptyDepartments?: boolean;
}

export interface SpotExportRow {
  slNo: string;
  barcode: string;
  studentName: string;
  mobileNo: string;
  maxMarks: string;
  marksSecured: string;
  percentage: string;
  rank: string;
}

export interface SpotDepartmentPage {
  subject: string;
  stream: string;
  departmentTitle: string; // e.g., ECONOMICS (AEDP)
  vacantSeats: number;
  vacancyLabel: string; // e.g., "03" or "NIL"
  selectedRows: SpotExportRow[];
  waitingRows: SpotExportRow[];
  showSelectedTable: boolean;
  showWaitingTable: boolean;
  totalCandidates: number;
}

const DEPARTMENT_DISPLAY_MAP: Record<string, string> = {
  'b.a in economics and data analytics (aedp)': 'ECONOMICS (AEDP)',
  'b.a in english and translation & digital humanities (aedp)': 'ENGLISH (AEDP)',
  'b.a in history with tourism and hospitality operations (aedp)': 'HISTORY (AEDP)',
  economics: 'ECONOMICS',
  education: 'EDUCATION',
  english: 'ENGLISH',
  geography: 'GEOGRAPHY',
  hindi: 'HINDI',
  history: 'HISTORY',
  odia: 'ODIA',
  philosophy: 'PHILOSOPHY',
  'political science': 'POLITICAL SCIENCE',
  psychology: 'PSYCHOLOGY',
  sanskrit: 'SANSKRIT',
  sociology: 'SOCIOLOGY',
  'b.sc in botany with tissue culture and vertical gardening (aedp)': 'BOTANY (AEDP)',
  'b.sc in zoology and integrative bioscience (aedp)': 'ZOOLOGY (AEDP)',
  botany: 'BOTANY',
  zoology: 'ZOOLOGY',
  'b.com in banking, financial services and insurance and commerce (aedp)': 'COMMERCE (AEDP)',
  commerce: 'COMMERCE',
  'b.sc in chemistry and industrial chemistry (aedp)': 'CHEMISTRY (AEDP)',
  'b.sc. in mathematics & computing (aedp)': 'MATHEMATICS (AEDP)',
  chemistry: 'CHEMISTRY',
  mathematics: 'MATHEMATICS',
  physics: 'PHYSICS',
  statistics: 'STATISTICS',
  'computer science': 'COMPUTER SCIENCE',
};

export function getOfficialDepartmentTitle(subject: string): string {
  const clean = (subject || '').trim();
  if (!clean) return 'GENERAL';
  const mapped = DEPARTMENT_DISPLAY_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  return clean.toUpperCase();
}

export function formatDefaultNoticeDate(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatPercentageClean(pct: number): string {
  if (!Number.isFinite(pct)) return '';
  return Number(pct.toFixed(2)).toString();
}

function resolveCandidateMarks(record: MeritRecord): { maxMarks: string; marksSecured: string } {
  const hasMax = typeof record.maxMarks === 'number' && Number.isFinite(record.maxMarks) && record.maxMarks > 0;
  const hasSecured = typeof record.marksSecured === 'number' && Number.isFinite(record.marksSecured) && record.marksSecured >= 0;

  if (hasMax && hasSecured) {
    return {
      maxMarks: Number(record.maxMarks!.toFixed(2)).toString(),
      marksSecured: Number(record.marksSecured!.toFixed(2)).toString(),
    };
  }

  if (typeof record.percentage === 'number' && Number.isFinite(record.percentage) && record.percentage > 0) {
    const board = (record.boardName || '').toUpperCase();
    const maxMarks = hasMax ? record.maxMarks! : /CBSE|ICSE|ISC/.test(board) ? 500 : 600;
    let securedStr: string;
    if (hasSecured) {
      securedStr = Number(record.marksSecured!.toFixed(2)).toString();
    } else {
      const rawSecured = (record.percentage / 100) * maxMarks;
      if (Math.abs(rawSecured - Math.round(rawSecured)) <= 0.06) {
        securedStr = String(Math.round(rawSecured));
      } else if (Math.abs(rawSecured * 2 - Math.round(rawSecured * 2)) <= 0.06) {
        securedStr = String(Math.round(rawSecured * 2) / 2);
      } else {
        securedStr = Number(rawSecured.toFixed(2)).toString();
      }
    }
    return {
      maxMarks: Number(maxMarks.toFixed(2)).toString(),
      marksSecured: securedStr,
    };
  }

  return {
    maxMarks: hasMax ? Number(record.maxMarks!.toFixed(2)).toString() : '',
    marksSecured: hasSecured ? Number(record.marksSecured!.toFixed(2)).toString() : '',
  };
}

function createBlankRows(count: number): SpotExportRow[] {
  return Array.from({ length: count }, () => ({
    slNo: '',
    barcode: '',
    studentName: '',
    mobileNo: '',
    maxMarks: '',
    marksSecured: '',
    percentage: '',
    rank: '',
  }));
}

function toExportRow(record: MeritRecord, sequenceNumber: number): SpotExportRow {
  const { maxMarks, marksSecured } = resolveCandidateMarks(record);
  return {
    slNo: String(sequenceNumber),
    barcode: (record.barcodeNumber || '').trim().toUpperCase(),
    studentName: (record.applicantName || record.name || '').trim().toUpperCase(),
    mobileNo: (record.mobileNumber || record.mobile || '').trim(),
    maxMarks,
    marksSecured,
    percentage: formatPercentageClean(record.percentage),
    rank: String(sequenceNumber),
  };
}

/**
 * Builds department-by-department pages following the exact Panchayat College, Baragada
 * Spot Provisional Selection & Waiting List specification:
 * - Sorted by Mark (%) descending within each department
 * - Top `vacantSeats` candidates go into PROVISIONALLY SELECTED LIST
 * - Remaining candidates go into WAITING LIST with continuous SL NO & RANK
 * - When vacantSeats === 0, header reads VACANCY: NIL and only WAITING LIST is rendered
 * - When vacantSeats > 0 and 0 candidates exist, renders PROVISIONALLY SELECTED LIST with 2 blank rows
 */
export function buildSpotDepartmentPages(
  records: MeritRecord[],
  vacancies: VacancySeat[],
  options?: {
    selectedStream?: string;
    selectedHonours?: string;
    includeEmptyDepartments?: boolean;
  }
): SpotDepartmentPage[] {
  const selectedStream = options?.selectedStream || 'All';
  const selectedHonours = options?.selectedHonours || 'All';
  const includeEmptyDepartments = options?.includeEmptyDepartments ?? true;

  // Build ordered subject catalog from vacancies (canonical 28 + custom) + any extra subjects in records
  const subjectEntries: Array<{ subject: string; stream: string; vacantSeats: number; departmentTitle: string }> = [];
  const keyToIndex = new Map<string, number>();

  const registerSubject = (subject: string, stream: string, vacantSeats: number) => {
    const clean = subject.trim();
    if (!clean) return;
    const lowerKey = clean.toLowerCase();
    const deptTitle = getOfficialDepartmentTitle(clean);
    const deptKey = deptTitle.toLowerCase();

    if (keyToIndex.has(lowerKey) || keyToIndex.has(deptKey)) return;
    const idx = subjectEntries.length;
    subjectEntries.push({
      subject: clean,
      stream,
      vacantSeats: Math.max(0, Math.floor(Number(vacantSeats) || 0)),
      departmentTitle: deptTitle,
    });
    keyToIndex.set(lowerKey, idx);
    keyToIndex.set(deptKey, idx);
  };

  vacancies.forEach((v) => {
    if (selectedStream !== 'All' && v.stream !== selectedStream) return;
    if (
      selectedHonours !== 'All' &&
      v.subject.trim().toLowerCase() !== selectedHonours.trim().toLowerCase()
    ) {
      return;
    }
    registerSubject(v.subject, v.stream, v.vacantSeats);
  });

  records.forEach((r) => {
    if (selectedStream !== 'All' && r.stream !== selectedStream) return;
    const subj = (r.majorSubject || r.subject || '').trim();
    if (!subj) return;
    if (
      selectedHonours !== 'All' &&
      subj.toLowerCase() !== selectedHonours.trim().toLowerCase() &&
      getOfficialDepartmentTitle(subj).toLowerCase() !==
        getOfficialDepartmentTitle(selectedHonours).toLowerCase()
    ) {
      return;
    }
    registerSubject(subj, r.stream || 'Arts', 0);
  });

  // Group records into their matching department buckets
  const groupedRecords: MeritRecord[][] = subjectEntries.map(() => []);
  records.forEach((r) => {
    if (selectedStream !== 'All' && r.stream !== selectedStream) return;
    const subj = (r.majorSubject || r.subject || '').trim();
    if (!subj) return;
    const lower = subj.toLowerCase();
    const deptLower = getOfficialDepartmentTitle(subj).toLowerCase();
    const bucketIdx = keyToIndex.get(lower) ?? keyToIndex.get(deptLower);
    if (bucketIdx !== undefined) {
      groupedRecords[bucketIdx].push(r);
    }
  });

  const pages: SpotDepartmentPage[] = [];

  subjectEntries.forEach((entry, idx) => {
    const candidates = [...groupedRecords[idx]].sort((a, b) => {
      if (b.percentage !== a.percentage) return b.percentage - a.percentage;
      const rankA = a.rank || 999999;
      const rankB = b.rank || 999999;
      if (rankA !== rankB) return rankA - rankB;
      return (a.applicantName || a.name || '').localeCompare(b.applicantName || b.name || '');
    });

    if (!includeEmptyDepartments && candidates.length === 0) {
      return;
    }

    const vacantSeats = entry.vacantSeats;
    const vacancyLabel = vacantSeats > 0 ? String(vacantSeats).padStart(2, '0') : 'NIL';

    let selectedRows: SpotExportRow[] = [];
    let waitingRows: SpotExportRow[] = [];
    let showSelectedTable = false;
    let showWaitingTable = false;

    if (vacantSeats === 0) {
      // VACANCY: NIL -> only WAITING LIST is displayed (matches Education, Psychology, Sanskrit, Zoology)
      showSelectedTable = false;
      showWaitingTable = true;
      waitingRows =
        candidates.length > 0
          ? candidates.map((rec, i) => toExportRow(rec, i + 1))
          : createBlankRows(2);
    } else if (candidates.length === 0) {
      // Vacant seats available but 0 applicants -> PROVISIONALLY SELECTED LIST with 2 blank rows (matches Statistics page 27)
      showSelectedTable = true;
      showWaitingTable = false;
      selectedRows = createBlankRows(2);
    } else {
      const selectedSlice = candidates.slice(0, vacantSeats);
      const waitingSlice = candidates.slice(vacantSeats);
      showSelectedTable = true;
      selectedRows = selectedSlice.map((rec, i) => toExportRow(rec, i + 1));

      if (waitingSlice.length > 0) {
        showWaitingTable = true;
        waitingRows = waitingSlice.map((rec, i) => toExportRow(rec, selectedSlice.length + i + 1));
      }
    }

    pages.push({
      subject: entry.subject,
      stream: entry.stream,
      departmentTitle: entry.departmentTitle,
      vacantSeats,
      vacancyLabel,
      selectedRows,
      waitingRows,
      showSelectedTable,
      showWaitingTable,
      totalCandidates: candidates.length,
    });
  });

  return pages;
}

function getIntroSentence(meta: SpotExportNoticeMeta): string {
  const phase = (meta.phaseLabel || 'Phase-II').trim();
  const session = (meta.sessionLabel || '2026-27').trim();
  return `The provisional selection list and waiting list for the ${phase} waiting round/spot round of UG e-Admission for the session ${session} are prescribed below with respect to departmental vacant seats.`;
}

function sanitizeFilenameSegment(val: string): string {
  return (val || 'SPOT_LIST')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads an official multi-page A4 PDF matching the exact
 * Panchayat College, Baragada Spot Provisional Selection & Waiting List format.
 */
export function exportSpotListToPdf(
  pages: SpotDepartmentPage[],
  meta: SpotExportNoticeMeta,
  scopeLabel = 'ALL_DEPARTMENTS'
): void {
  if (!pages.length) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2; // 174mm
  const noticeNoText = (meta.noticeNo || '').trim() || '________';
  const noticeDateText = (meta.noticeDate || '').trim() || formatDefaultNoticeDate();
  const introText = getIntroSentence(meta);

  const renderSectionTable = (
    sectionTitle: string,
    rows: SpotExportRow[],
    startY: number
  ): number => {
    const body = rows.map((r) => [
      r.slNo,
      r.barcode,
      r.studentName,
      r.mobileNo,
      r.maxMarks,
      r.marksSecured,
      r.percentage,
      r.rank,
    ]);

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, top: 18, bottom: 20 },
      theme: 'grid',
      tableWidth: contentWidth,
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: { top: 1.7, bottom: 1.7, left: 1.5, right: 1.5 },
        valign: 'middle',
        minCellHeight: 6.5,
        overflow: 'linebreak',
      },
      headStyles: {
        font: 'helvetica',
        fontStyle: 'bold',
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
      },
      head: [
        [
          {
            content: sectionTitle,
            colSpan: 8,
            styles: {
              fillColor: [255, 255, 255],
              fontSize: 9.5,
              fontStyle: 'bold',
              halign: 'center',
              cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
            },
          },
        ],
        [
          { content: 'SL\nNO', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'BARCODE', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'NAME OF THE STUDENT', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'MOBILE NO', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'MAX\nMARKS', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'MARKS\nSECURED', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'PERCENTAGE\n(%)', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
          { content: 'RANK', styles: { fillColor: [236, 236, 236], fontSize: 8.2 } },
        ],
      ],
      body,
      columnStyles: {
        0: { cellWidth: 11, halign: 'center' },
        1: { cellWidth: 23, halign: 'center', textColor: [0, 0, 255] },
        2: { cellWidth: 46, halign: 'left' },
        3: { cellWidth: 24, halign: 'center' },
        4: { cellWidth: 16, halign: 'center' },
        5: { cellWidth: 18, halign: 'center' },
        6: { cellWidth: 23, halign: 'center' },
        7: { cellWidth: 13, halign: 'center' },
      },
      didDrawCell: (data) => {
        // Draw blue underline beneath BARCODE text in body cells to match attached PDF
        if (data.section === 'body' && data.column.index === 1) {
          const text = String(data.cell.raw || '').trim();
          if (text) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            const textWidth = doc.getTextWidth(text);
            const centerX = data.cell.x + data.cell.width / 2;
            const startX = centerX - textWidth / 2;
            const lineY = data.cell.y + data.cell.height / 2 + 1.45;
            doc.setDrawColor(0, 0, 255);
            doc.setLineWidth(0.2);
            doc.line(startX, lineY, startX + textWidth, lineY);
            doc.setDrawColor(0, 0, 0);
          }
        }
      },
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
    return finalY ?? startY + 20;
  };

  pages.forEach((deptPage, pageIdx) => {
    if (pageIdx > 0) {
      doc.addPage();
    }

    // 1. College Heading (Times New Roman Bold, 12pt, centered)
    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.text('OFFICE OF THE PRINCIPAL, PANCHAYAT COLLEGE, BARAGADA', pageWidth / 2, 19, {
      align: 'center',
    });

    // 2. Notice No. & Date (Times New Roman Regular, 11pt, centered, underlined values)
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    const part1 = 'NOTICE NO. ';
    const part2 = noticeNoText;
    const part3 = '    DATE:  ';
    const part4 = noticeDateText;

    const w1 = doc.getTextWidth(part1);
    const w2 = doc.getTextWidth(part2);
    const w3 = doc.getTextWidth(part3);
    const w4 = doc.getTextWidth(part4);
    const totalW = w1 + w2 + w3 + w4;
    const startX = (pageWidth - totalW) / 2;
    const noticeY = 26.5;

    doc.text(part1, startX, noticeY);
    doc.text(part2, startX + w1, noticeY);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(startX + w1, noticeY + 0.8, startX + w1 + w2, noticeY + 0.8);

    doc.text(part3, startX + w1 + w2, noticeY);
    doc.text(part4, startX + w1 + w2 + w3, noticeY);
    doc.line(startX + w1 + w2 + w3, noticeY + 0.8, startX + w1 + w2 + w3 + w4, noticeY + 0.8);

    // 3. Introductory Paragraph (Times New Roman Regular, 11pt)
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    const introLines = doc.splitTextToSize(introText, contentWidth - 10);
    const introStartY = 34.5;
    doc.text(introLines, marginX + 5, introStartY, { lineHeightFactor: 1.35 });
    const introBottomY = introStartY + introLines.length * 5.2;

    // 4. Department & Vacancy Row (Times New Roman Regular, 11pt)
    const deptY = introBottomY + 7.5;
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.text(`DEPARTMENT: ${deptPage.departmentTitle}`, marginX + 5, deptY);
    doc.text(`VACANCY: ${deptPage.vacancyLabel}`, pageWidth - marginX - 5, deptY, {
      align: 'right',
    });

    // 5. Tables (PROVISIONALLY SELECTED LIST and/or WAITING LIST)
    let cursorY = deptY + 4.5;

    if (deptPage.showSelectedTable) {
      cursorY = renderSectionTable('PROVISIONALLY SELECTED LIST', deptPage.selectedRows, cursorY);
    }

    if (deptPage.showWaitingTable) {
      if (deptPage.showSelectedTable) {
        cursorY += 8;
        if (cursorY > pageHeight - 45) {
          doc.addPage();
          cursorY = 20;
        }
      }
      cursorY = renderSectionTable('WAITING LIST', deptPage.waitingRows, cursorY);
    }

    // 6. Signature Block (Right-side centered, Calibri/Helvetica Regular 10.5pt)
    let sigY = cursorY + 18;
    if (sigY > pageHeight - 22) {
      doc.addPage();
      sigY = 28;
    }
    const sigCenterX = pageWidth - marginX - 36;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 0, 0);
    doc.text('Principal', sigCenterX, sigY, { align: 'center' });
    doc.text('Panchayat College, Baragada', sigCenterX, sigY + 5.5, { align: 'center' });
  });

  const phaseSlug = sanitizeFilenameSegment(meta.phaseLabel || 'PHASE_II');
  const scopeSlug = sanitizeFilenameSegment(scopeLabel);
  const fileName = `SPOT_LIST_${phaseSlug}_${scopeSlug}.pdf`;
  doc.save(fileName);
}

/**
 * Generates and downloads an official multi-page Word (.docx) document matching the exact
 * Panchayat College, Baragada Spot Provisional Selection & Waiting List format.
 */
export async function exportSpotListToDocx(
  pages: SpotDepartmentPage[],
  meta: SpotExportNoticeMeta,
  scopeLabel = 'ALL_DEPARTMENTS'
): Promise<void> {
  if (!pages.length) return;

  const noticeNoText = (meta.noticeNo || '').trim() || '________';
  const noticeDateText = (meta.noticeDate || '').trim() || formatDefaultNoticeDate();
  const introText = getIntroSentence(meta);

  // Content width on A4 (11906 twips) with 0.7in (1008 twips) left/right margins = 9890 twips
  const colWidths = [625, 1307, 2615, 1364, 910, 1023, 1307, 739]; // sums to 9890
  const totalTableWidth = colWidths.reduce((a, b) => a + b, 0);

  const cellBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: '000000',
  };
  const allBorders = {
    top: cellBorder,
    bottom: cellBorder,
    left: cellBorder,
    right: cellBorder,
  };

  const buildWordTable = (sectionTitle: string, rows: SpotExportRow[]): Table => {
    const headerLabels = [
      'SL NO',
      'BARCODE',
      'NAME OF THE STUDENT',
      'MOBILE NO',
      'MAX MARKS',
      'MARKS SECURED',
      'PERCENTAGE (%)',
      'RANK',
    ];

    const titleRow = new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          columnSpan: 8,
          width: { size: totalTableWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: allBorders,
          margins: { top: 100, bottom: 100, left: 80, right: 80 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: sectionTitle,
                  bold: true,
                  font: 'Arial',
                  size: 19, // 9.5pt
                  color: '000000',
                }),
              ],
            }),
          ],
        }),
      ],
    });

    const columnHeaderRow = new TableRow({
      tableHeader: true,
      children: headerLabels.map(
        (label, i) =>
          new TableCell({
            width: { size: colWidths[i], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: allBorders,
            shading: {
              type: ShadingType.CLEAR,
              fill: 'ECECEC',
              color: 'auto',
            },
            margins: { top: 70, bottom: 70, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: label,
                    bold: true,
                    font: 'Arial',
                    size: 17, // 8.5pt
                    color: '000000',
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const dataRows = rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            r.slNo,
            r.barcode,
            r.studentName,
            r.mobileNo,
            r.maxMarks,
            r.marksSecured,
            r.percentage,
            r.rank,
          ].map((val, colIdx) => {
            const isBarcode = colIdx === 1 && Boolean(val);
            const isName = colIdx === 2;
            return new TableCell({
              width: { size: colWidths[colIdx], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: allBorders,
              margins: { top: 60, bottom: 60, left: 65, right: 65 },
              children: [
                new Paragraph({
                  alignment: isName ? AlignmentType.LEFT : AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: val || ' ',
                      font: 'Arial',
                      size: 17, // 8.5pt
                      color: isBarcode ? '0000FF' : '000000',
                      underline: isBarcode ? { type: UnderlineType.SINGLE } : undefined,
                    }),
                  ],
                }),
              ],
            });
          }),
        })
    );

    return new Table({
      width: { size: totalTableWidth, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: colWidths,
      rows: [titleRow, columnHeaderRow, ...dataRows],
    });
  };

  const children: Array<Paragraph | Table> = [];

  pages.forEach((deptPage, pageIdx) => {
    if (pageIdx > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 0, after: 0 },
          children: [new PageBreak()],
        })
      );
    }

    // 1. College Header
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 140 },
        children: [
          new TextRun({
            text: 'OFFICE OF THE PRINCIPAL, PANCHAYAT COLLEGE, BARAGADA',
            bold: true,
            font: 'Times New Roman',
            size: 24, // 12pt
            color: '000000',
          }),
        ],
      })
    );

    // 2. Notice No. & Date
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 180 },
        children: [
          new TextRun({
            text: 'NOTICE NO. ',
            font: 'Times New Roman',
            size: 22, // 11pt
            color: '000000',
          }),
          new TextRun({
            text: noticeNoText,
            font: 'Times New Roman',
            size: 22,
            color: '000000',
            underline: { type: UnderlineType.SINGLE },
          }),
          new TextRun({
            text: '    DATE:  ',
            font: 'Times New Roman',
            size: 22,
            color: '000000',
          }),
          new TextRun({
            text: noticeDateText,
            font: 'Times New Roman',
            size: 22,
            color: '000000',
            underline: { type: UnderlineType.SINGLE },
          }),
        ],
      })
    );

    // 3. Intro Paragraph
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { left: 280, right: 280 },
        spacing: { before: 0, after: 280, line: 300 },
        children: [
          new TextRun({
            text: introText,
            font: 'Times New Roman',
            size: 22, // 11pt
            color: '000000',
          }),
        ],
      })
    );

    // 4. Department & Vacancy Line (tab-aligned left & right)
    children.push(
      new Paragraph({
        indent: { left: 280, right: 280 },
        spacing: { before: 0, after: 140 },
        tabStops: [
          {
            type: TabStopType.RIGHT,
            position: totalTableWidth - 280,
          },
        ],
        children: [
          new TextRun({
            text: `DEPARTMENT: ${deptPage.departmentTitle}`,
            font: 'Times New Roman',
            size: 22,
            color: '000000',
          }),
          new TextRun({
            text: `\tVACANCY: ${deptPage.vacancyLabel}`,
            font: 'Times New Roman',
            size: 22,
            color: '000000',
          }),
        ],
      })
    );

    // 5. Provisionally Selected List Table
    if (deptPage.showSelectedTable) {
      children.push(buildWordTable('PROVISIONALLY SELECTED LIST', deptPage.selectedRows));
    }

    // 6. Waiting List Table
    if (deptPage.showWaitingTable) {
      if (deptPage.showSelectedTable) {
        children.push(
          new Paragraph({
            spacing: { before: 180, after: 140 },
            children: [],
          })
        );
      }
      children.push(buildWordTable('WAITING LIST', deptPage.waitingRows));
    }

    // 7. Signature Block
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        indent: { left: 5400 },
        spacing: { before: 560, after: 40 },
        children: [
          new TextRun({
            text: 'Principal',
            font: 'Calibri',
            size: 22, // 11pt
            color: '000000',
          }),
        ],
      })
    );
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        indent: { left: 5400 },
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: 'Panchayat College, Baragada',
            font: 'Calibri',
            size: 22,
            color: '000000',
          }),
        ],
      })
    );
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips (210mm)
              height: 16838, // A4 height in twips (297mm)
            },
            margin: {
              top: 1008, // ~0.7in
              bottom: 1008,
              left: 1008,
              right: 1008,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const phaseSlug = sanitizeFilenameSegment(meta.phaseLabel || 'PHASE_II');
  const scopeSlug = sanitizeFilenameSegment(scopeLabel);
  const fileName = `SPOT_LIST_${phaseSlug}_${scopeSlug}.docx`;
  triggerBlobDownload(blob, fileName);
}
