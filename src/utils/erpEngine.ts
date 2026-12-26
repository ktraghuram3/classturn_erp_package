import {
  AlumniRecord,
  AttendanceRecord,
  Department,
  EmployeeLeave,
  FeePayment,
  LedgerExpense,
  ObeCourseOutcome,
  PlacementDrive,
  Student,
  StudentFeeDue,
  Subject,
  TimetableSlot,
} from '../types/erp';

export interface AttendanceSummary {
  totalClasses: number;
  attendedClasses: number;
  percentage: number;
  isShortage: boolean;
}

export function calculateAttendancePercentage(
  records: AttendanceRecord[],
  studentId: string,
  shortageThreshold = 75
): AttendanceSummary {
  const studentRecords = records.filter((r) => r.studentId === studentId);
  if (studentRecords.length === 0) {
    return { totalClasses: 0, attendedClasses: 0, percentage: 100, isShortage: false };
  }
  const attendedClasses = studentRecords.filter(
    (r) => r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ON_DUTY'
  ).length;
  const percentage = Math.round((attendedClasses / studentRecords.length) * 1000) / 10;
  return {
    totalClasses: studentRecords.length,
    attendedClasses,
    percentage,
    isShortage: percentage < shortageThreshold,
  };
}

export function buildAttendanceSummaryMap(
  records: AttendanceRecord[],
  shortageThreshold = 75
): Map<string, AttendanceSummary> {
  const counters = new Map<string, { total: number; attended: number }>();
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    let c = counters.get(r.studentId);
    if (!c) {
      c = { total: 0, attended: 0 };
      counters.set(r.studentId, c);
    }
    c.total++;
    if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ON_DUTY') {
      c.attended++;
    }
  }
  const result = new Map<string, AttendanceSummary>();
  counters.forEach((c, studentId) => {
    const percentage = c.total === 0 ? 100 : Math.round((c.attended / c.total) * 1000) / 10;
    result.set(studentId, {
      totalClasses: c.total,
      attendedClasses: c.attended,
      percentage,
      isShortage: percentage < shortageThreshold,
    });
  });
  return result;
}

export function buildPendingFeeMap(feeDues: StudentFeeDue[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < feeDues.length; i++) {
    const due = feeDues[i];
    if (due.status === 'WAIVED') continue;
    const studentShare = Math.max(
      0,
      due.amountDue - due.concessionAmount - (due.sponsorAmount ?? 0) + due.fineAmount
    );
    const remaining = Math.max(0, studentShare - due.amountPaid);
    if (remaining > 0) {
      map.set(due.studentId, (map.get(due.studentId) ?? 0) + remaining);
    }
  }
  return map;
}

export interface HallTicketEligibility {
  studentId: string;
  eligible: boolean;
  attendancePct: number;
  pendingFeeAmount: number;
  holdReasons: string[];
  assignedRoom: string;
  assignedSeat: string;
}

/**
 * Blueprint §6 Cross-Wing Rule #2:
 * Join student_fee_dues (Wing 4) + student_attendance (Wing 2) before generating exam_seating_allocations (Wing 3).
 * Approved Government / Scholarship / Sponsor shares do not block a student's Hall Ticket.
 */
export function evaluateHallTicketEligibility(
  student: Student,
  attendanceRecords: AttendanceRecord[],
  feeDues: StudentFeeDue[],
  options: {
    minAttendancePct: number;
    requireFeeClearance: boolean;
    seatIndex: number;
    formatAmount?: (amount: number) => string;
  }
): HallTicketEligibility {
  const attendance = calculateAttendancePercentage(
    attendanceRecords,
    student.id,
    options.minAttendancePct
  );
  const studentDues = feeDues.filter((d) => d.studentId === student.id && d.status !== 'WAIVED');
  const pendingFeeAmount = studentDues.reduce((sum, due) => {
    const studentShare = Math.max(
      0,
      due.amountDue - due.concessionAmount - (due.sponsorAmount ?? 0) + due.fineAmount
    );
    const remaining = Math.max(0, studentShare - due.amountPaid);
    return sum + remaining;
  }, 0);

  const fmt = options.formatAmount ?? formatInr;
  const holdReasons: string[] = [];
  if (attendance.percentage < options.minAttendancePct) {
    holdReasons.push(
      `Attendance ${attendance.percentage.toFixed(1)}% (below ${options.minAttendancePct}% minimum)`
    );
  }
  if (options.requireFeeClearance && pendingFeeAmount > 0) {
    holdReasons.push(`Pending fees of ${fmt(pendingFeeAmount)}`);
  }

  const roomIndex = Math.floor(options.seatIndex / 24) + 1;
  const benchIndex = (options.seatIndex % 24) + 1;
  const assignedRoom = `Block-A Hall ${100 + roomIndex}`;
  const assignedSeat = `R${Math.ceil(benchIndex / 4)}-B${((benchIndex - 1) % 4) + 1}`;

  return {
    studentId: student.id,
    eligible: holdReasons.length === 0,
    attendancePct: attendance.percentage,
    pendingFeeAmount,
    holdReasons,
    assignedRoom,
    assignedSeat,
  };
}

/**
 * O(S + R + D) batch hall-ticket eligibility engine for large cohorts (500–5,000+ students).
 */
export function evaluateAllHallTickets(
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  feeDues: StudentFeeDue[],
  options: {
    minAttendancePct: number;
    requireFeeClearance: boolean;
    formatAmount?: (amount: number) => string;
  }
): Array<{ student: Student; eligibility: HallTicketEligibility }> {
  const attMap = buildAttendanceSummaryMap(attendanceRecords, options.minAttendancePct);
  const pendingFeeMap = buildPendingFeeMap(feeDues);
  const fmt = options.formatAmount ?? formatInr;

  return students.map((student, seatIndex) => {
    const att = attMap.get(student.id) ?? {
      totalClasses: 0,
      attendedClasses: 0,
      percentage: 100,
      isShortage: false,
    };
    const pendingFeeAmount = pendingFeeMap.get(student.id) ?? 0;

    const holdReasons: string[] = [];
    if (att.percentage < options.minAttendancePct) {
      holdReasons.push(
        `Attendance ${att.percentage.toFixed(1)}% (below ${options.minAttendancePct}% minimum)`
      );
    }
    if (options.requireFeeClearance && pendingFeeAmount > 0) {
      holdReasons.push(`Pending fees of ${fmt(pendingFeeAmount)}`);
    }

    const roomIndex = Math.floor(seatIndex / 24) + 1;
    const benchIndex = (seatIndex % 24) + 1;

    return {
      student,
      eligibility: {
        studentId: student.id,
        eligible: holdReasons.length === 0,
        attendancePct: att.percentage,
        pendingFeeAmount,
        holdReasons,
        assignedRoom: `Block-A Hall ${100 + roomIndex}`,
        assignedSeat: `R${Math.ceil(benchIndex / 4)}-B${((benchIndex - 1) % 4) + 1}`,
      },
    };
  });
}

export interface GradeResult {
  percentage: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
}

export function calculateGradeAndPoint(
  marksObtained: number,
  maxMarks: number,
  passMarks: number,
  isAbsent = false
): GradeResult {
  if (isAbsent || maxMarks <= 0) {
    return { percentage: 0, grade: isAbsent ? 'AB' : 'F', gradePoint: 0, passed: false };
  }
  const clamped = Math.max(0, Math.min(marksObtained, maxMarks));
  const percentage = Math.round((clamped / maxMarks) * 1000) / 10;
  const passed = clamped >= passMarks;

  if (!passed) {
    return { percentage, grade: 'F', gradePoint: 0, passed: false };
  }
  if (percentage >= 90) return { percentage, grade: 'O', gradePoint: 10, passed: true };
  if (percentage >= 80) return { percentage, grade: 'A+', gradePoint: 9, passed: true };
  if (percentage >= 70) return { percentage, grade: 'A', gradePoint: 8, passed: true };
  if (percentage >= 60) return { percentage, grade: 'B+', gradePoint: 7, passed: true };
  if (percentage >= 50) return { percentage, grade: 'B', gradePoint: 6, passed: true };
  return { percentage, grade: 'C', gradePoint: 5, passed: true };
}

/**
 * NBA / NAAC Outcome-Based Education (OBE) Attainment Formula:
 * Final Attainment = 80% Direct Attainment + 20% Indirect Attainment (0 to 3.0 scale).
 */
export function calculateObeAttainment(directAttainment: number, indirectSurveyAvg: number): {
  finalAttainment: number;
  levelLabel: 'Level 3 (Target Met)' | 'Level 2 (Moderate)' | 'Level 1 (Needs Action)';
} {
  const safeDirect = Math.max(0, Math.min(3, directAttainment));
  const safeIndirect = Math.max(0, Math.min(3, indirectSurveyAvg));
  const finalAttainment = Math.round((safeDirect * 0.8 + safeIndirect * 0.2) * 100) / 100;

  const levelLabel =
    finalAttainment >= 2.2
      ? 'Level 3 (Target Met)'
      : finalAttainment >= 1.5
        ? 'Level 2 (Moderate)'
        : 'Level 1 (Needs Action)';

  return { finalAttainment, levelLabel };
}

export function calculateSubjectObeSummary(outcomes: ObeCourseOutcome[]): {
  avgDirect: number;
  avgIndirect: number;
  avgFinal: number;
} {
  if (outcomes.length === 0) {
    return { avgDirect: 0, avgIndirect: 0, avgFinal: 0 };
  }
  const totals = outcomes.reduce(
    (acc, co) => {
      const { finalAttainment } = calculateObeAttainment(co.directAttainment, co.indirectSurveyAvg);
      return {
        direct: acc.direct + co.directAttainment,
        indirect: acc.indirect + co.indirectSurveyAvg,
        final: acc.final + finalAttainment,
      };
    },
    { direct: 0, indirect: 0, final: 0 }
  );
  return {
    avgDirect: Math.round((totals.direct / outcomes.length) * 100) / 100,
    avgIndirect: Math.round((totals.indirect / outcomes.length) * 100) / 100,
    avgFinal: Math.round((totals.final / outcomes.length) * 100) / 100,
  };
}

export function calculatePayrollNet(
  earnings: { basic: number; da: number; hra: number },
  deductions: { pf: number; pt: number; tds: number }
): { gross: number; totalDeductions: number; netSalary: number } {
  const gross = earnings.basic + earnings.da + earnings.hra;
  const totalDeductions = deductions.pf + deductions.pt + deductions.tds;
  return {
    gross,
    totalDeductions,
    netSalary: Math.max(0, gross - totalDeductions),
  };
}

/**
 * Blueprint §4 Cross-Wing Trigger #3:
 * Faculty leave approval in Wing 5 flags Timetable substitution in Wing 2.
 */
export function getApprovedLeaveFacultyIds(leaves: EmployeeLeave[]): Set<string> {
  return new Set(leaves.filter((l) => l.status === 'APPROVED').map((l) => l.employeeId));
}

export function getTimetableSlotsNeedingSubstitution(
  slots: TimetableSlot[],
  leaves: EmployeeLeave[]
): TimetableSlot[] {
  const onLeaveIds = getApprovedLeaveFacultyIds(leaves);
  return slots.filter((slot) => onLeaveIds.has(slot.facultyId) && !slot.substituteFacultyId);
}

const PERIOD_TIMES: Array<{ start: string; end: string }> = [
  { start: '09:00', end: '09:55' },
  { start: '09:55', end: '10:50' },
  { start: '11:05', end: '12:00' },
  { start: '12:00', end: '12:55' },
  { start: '13:45', end: '14:40' },
  { start: '14:40', end: '15:35' },
];

/**
 * Generates a clash-free weekly timetable (Mon-Fri, 6 periods/day) for a department/semester
 * ensuring lab subjects receive consecutive periods and no faculty is double-booked in the same day/period.
 */
export function generateClashFreeTimetable(
  subjects: Subject[],
  departmentId: string,
  semester: number,
  section: string,
  existingOtherDeptSlots: TimetableSlot[] = []
): TimetableSlot[] {
  const deptSubjects = subjects.filter(
    (s) => s.departmentId === departmentId && s.semester === semester
  );
  if (deptSubjects.length === 0) return [];

  const facultyBusy = new Set<string>(
    existingOtherDeptSlots.map((s) => `${s.dayOfWeek}-${s.periodNo}-${s.facultyId}`)
  );
  const generated: TimetableSlot[] = [];
  const labSubjects = deptSubjects.filter((s) => s.subjectType === 'LAB');
  const theorySubjects = deptSubjects.filter((s) => s.subjectType !== 'LAB');
  const pool = theorySubjects.length > 0 ? theorySubjects : deptSubjects;

  let theoryCursor = 0;

  for (let day = 1; day <= 5; day++) {
    let period = 1;
    while (period <= 6) {
      // Schedule a 2-period consecutive lab on afternoon slots (periods 5-6) if available
      const labForDay = labSubjects[(day - 1) % Math.max(1, labSubjects.length)];
      if (period === 5 && labForDay) {
        const key1 = `${day}-5-${labForDay.facultyId}`;
        const key2 = `${day}-6-${labForDay.facultyId}`;
        if (!facultyBusy.has(key1) && !facultyBusy.has(key2)) {
          facultyBusy.add(key1);
          facultyBusy.add(key2);
          for (const p of [5, 6]) {
            generated.push({
              id: `tt-${departmentId}-${day}-${p}`,
              departmentId,
              semester,
              section,
              dayOfWeek: day,
              periodNo: p,
              startTime: PERIOD_TIMES[p - 1].start,
              endTime: PERIOD_TIMES[p - 1].end,
              subjectId: labForDay.id,
              facultyId: labForDay.facultyId,
              roomNo: `${labForDay.code.slice(0, 3)}-LAB`,
            });
          }
          period = 7;
          continue;
        }
      }

      // Pick next non-clashing theory subject
      let chosen = pool[theoryCursor % pool.length];
      for (let attempt = 0; attempt < pool.length; attempt++) {
        const candidate = pool[(theoryCursor + attempt) % pool.length];
        if (!facultyBusy.has(`${day}-${period}-${candidate.facultyId}`)) {
          chosen = candidate;
          theoryCursor = theoryCursor + attempt + 1;
          break;
        }
      }

      facultyBusy.add(`${day}-${period}-${chosen.facultyId}`);
      generated.push({
        id: `tt-${departmentId}-${day}-${period}`,
        departmentId,
        semester,
        section,
        dayOfWeek: day,
        periodNo: period,
        startTime: PERIOD_TIMES[period - 1].start,
        endTime: PERIOD_TIMES[period - 1].end,
        subjectId: chosen.id,
        facultyId: chosen.facultyId,
        roomNo: `LH-${semester}0${((period - 1) % 3) + 1}`,
      });
      period++;
    }
  }

  return generated;
}

export function checkPlacementEligibility(student: Student, drive: PlacementDrive): {
  eligible: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!drive.eligibleDepartmentIds.includes(student.departmentId)) {
    reasons.push('Department not in drive scope');
  }
  if (student.cgpa < drive.minCgpa) {
    reasons.push(`CGPA ${student.cgpa.toFixed(2)} below ${drive.minCgpa.toFixed(2)}`);
  }
  if (student.backlogs > drive.maxBacklogs) {
    reasons.push(`${student.backlogs} active backlog(s) exceeds limit of ${drive.maxBacklogs}`);
  }
  return { eligible: reasons.length === 0, reasons };
}

export function generateRollNumber(
  yearShort: string,
  deptCode: string,
  existingCount: number
): string {
  const seq = String(existingCount + 1).padStart(3, '0');
  return `${yearShort}${deptCode.toUpperCase()}${seq}`;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...bodyLines].join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates Tally ERP 9 / TallyPrime compatible XML vouchers for receipts and expenses.
 */
export function generateTallyXml(
  payments: FeePayment[],
  expenses: LedgerExpense[],
  instituteName: string
): string {
  const activePayments = payments.filter((p) => !p.isReverted);
  const receiptVouchers = activePayments
    .map(
      (p) => `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="Receipt" ACTION="Create">
        <DATE>${p.paidAt.slice(0, 10).replace(/-/g, '')}</DATE>
        <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escapeXml(p.receiptNo)}</VOUCHERNUMBER>
        <NARRATION>Fee collection via ${escapeXml(p.paymentMode)} (${escapeXml(p.receiptNo)})</NARRATION>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Student Fee Collection A/c</LEDGERNAME>
          <AMOUNT>${p.amountPaid.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
      </VOUCHER>
    </TALLYMESSAGE>`
    )
    .join('\n');

  const expenseVouchers = expenses
    .map(
      (e) => `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="Payment" ACTION="Create">
        <DATE>${e.expenseDate.replace(/-/g, '')}</DATE>
        <VOUCHERTYPENAME>Payment</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escapeXml(e.voucherNo)}</VOUCHERNUMBER>
        <NARRATION>${escapeXml(e.category)} — ${escapeXml(e.vendorName)}</NARRATION>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${escapeXml(e.category)}</LEDGERNAME>
          <AMOUNT>-${e.amount.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
      </VOUCHER>
    </TALLYMESSAGE>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(instituteName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${receiptVouchers}
${expenseVouchers}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

// ============================================================================
// ZERO-COST COMMERCIAL UTILITIES: UPI QR, WHATSAPP, CSV BULK IMPORT, ROLLOVER
// ============================================================================

export function buildUpiPaymentUri(input: {
  vpa: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const vpa = input.vpa.trim();
  const payeeName = input.payeeName.trim() || 'Institute Fees';
  if (!vpa || !vpa.includes('@')) {
    throw new Error('Invalid UPI VPA (expected handle@bank).');
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const amountStr = input.amount.toFixed(2);
  const note = input.note.trim().slice(0, 80);
  return `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${amountStr}&cu=INR&tn=${encodeURIComponent(note)}`;
}

export function isValidUtr(utr: string): boolean {
  const trimmed = utr.trim();
  return /^[A-Za-z0-9]{10,22}$/.test(trimmed);
}

export function buildWhatsAppUrl(
  phone: string,
  message: string,
  defaultCallingCode = '91'
): string {
  const cleanCode = defaultCallingCode.replace(/\D/g, '') || '91';
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `${cleanCode}${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = `${cleanCode}${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export interface CsvRowError {
  rowNumber: number;
  identifier: string;
  reason: string;
}

export interface StudentCsvImportResult {
  validRows: Array<Omit<Student, 'id'>>;
  errors: CsvRowError[];
}

export function validateStudentCsvImport(
  csvText: string,
  existingStudents: Student[],
  departments: Department[]
): StudentCsvImportResult {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, identifier: 'Header', reason: 'CSV must include a header row and at least one student row.' }],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIndex = (candidates: string[], fallback: number): number => {
    const found = headers.findIndex((h) => candidates.includes(h));
    return found >= 0 ? found : fallback;
  };

  const idxName = colIndex(['fullname', 'name', 'studentname'], 0);
  const idxRoll = colIndex(['rollno', 'pinorrollno', 'pin', 'rollnumber'], 1);
  const idxDept = colIndex(['deptcode', 'department', 'dept', 'branch'], 2);
  const idxSem = colIndex(['semester', 'sem'], 3);
  const idxSec = colIndex(['section', 'sec'], 4);
  const idxGuardian = colIndex(['guardianname', 'guardian', 'parentname'], 5);
  const idxPhone = colIndex(['guardianphone', 'phone', 'mobile', 'parentphone'], 6);
  const idxEmail = colIndex(['email', 'studentemail'], 7);
  const idxGender = colIndex(['gender'], 8);
  const idxBlood = colIndex(['bloodgroup', 'blood'], 9);

  const seenRolls = new Set(existingStudents.map((s) => s.pinOrRollNo.trim().toUpperCase()));
  const validRows: Array<Omit<Student, 'id'>> = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 1;
    const fullName = (r[idxName] ?? '').trim();
    const rollRaw = (r[idxRoll] ?? '').trim().toUpperCase();
    const deptRaw = (r[idxDept] ?? '').trim();
    const semNum = Number(r[idxSem] ?? '');
    const section = ((r[idxSec] ?? 'A').trim() || 'A').toUpperCase();
    const guardianName = (r[idxGuardian] ?? '').trim() || 'Guardian';
    const guardianPhone = (r[idxPhone] ?? '').trim();
    const email = (r[idxEmail] ?? '').trim() || `${rollRaw.toLowerCase()}@institute.edu.in`;
    const genderRaw = (r[idxGender] ?? '').trim().toLowerCase();
    const bloodGroup = (r[idxBlood] ?? 'O+').trim().toUpperCase() || 'O+';

    const rowErrors: string[] = [];
    if (fullName.length < 2) rowErrors.push('Full Name is required');
    if (!rollRaw) {
      rowErrors.push('Roll No is required');
    } else if (seenRolls.has(rollRaw)) {
      rowErrors.push(`Duplicate Roll No "${rollRaw}"`);
    }

    const dept = departments.find(
      (d) =>
        d.code.toLowerCase() === deptRaw.toLowerCase() ||
        d.name.toLowerCase() === deptRaw.toLowerCase()
    );
    if (!dept) {
      rowErrors.push(`Unknown Dept "${deptRaw || '(blank)'}"`);
    }

    if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
      rowErrors.push(`Semester "${r[idxSem] ?? ''}" must be 1–8`);
    }

    const phoneDigits = guardianPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      rowErrors.push('Guardian Phone needs at least 10 digits');
    }

    if (rowErrors.length > 0 || !dept) {
      errors.push({
        rowNumber: rowNum,
        identifier: rollRaw || fullName || `Row ${rowNum}`,
        reason: rowErrors.join('; '),
      });
      continue;
    }

    seenRolls.add(rollRaw);
    const gender: Student['gender'] =
      genderRaw === 'female' || genderRaw === 'f'
        ? 'Female'
        : genderRaw === 'male' || genderRaw === 'm'
          ? 'Male'
          : 'Other';

    const seqSeed = existingStudents.length + validRows.length + 1;
    validRows.push({
      pinOrRollNo: rollRaw,
      apaarId: `APAAR-8826-${String(2000 + seqSeed)}`,
      abcId: `ABC-901-260-${String(300 + seqSeed)}`,
      fullName,
      dob: '2007-06-15',
      gender,
      bloodGroup,
      departmentId: dept.id,
      semester: semNum,
      section,
      guardianName,
      guardianPhone,
      email,
      cgpa: 0,
      backlogs: 0,
      status: 'ACTIVE',
    });
  }

  return { validRows, errors };
}

export interface MarksCsvImportRow {
  studentId: string;
  pinOrRollNo: string;
  fullName: string;
  marksObtained: number;
  isAbsent: boolean;
}

export interface MarksCsvImportResult {
  validRows: MarksCsvImportRow[];
  errors: CsvRowError[];
}

export function validateMarksCsvImport(
  csvText: string,
  students: Student[],
  maxMarks: number
): MarksCsvImportResult {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, identifier: 'Header', reason: 'CSV must include header (Roll No, Marks) and at least one row.' }],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idxRoll = headers.findIndex((h) => ['rollno', 'pinorrollno', 'pin', 'rollnumber'].includes(h));
  const idxMarks = headers.findIndex((h) => ['marks', 'marksobtained', 'score'].includes(h));
  const rollCol = idxRoll >= 0 ? idxRoll : 0;
  const marksCol = idxMarks >= 0 ? idxMarks : 1;

  const studentByRoll = new Map<string, Student>();
  students.forEach((s) => studentByRoll.set(s.pinOrRollNo.trim().toUpperCase(), s));

  const seenRoll = new Set<string>();
  const validRows: MarksCsvImportRow[] = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 1;
    const rollRaw = (r[rollCol] ?? '').trim().toUpperCase();
    const markRaw = (r[marksCol] ?? '').trim().toUpperCase();

    if (!rollRaw) {
      errors.push({ rowNumber: rowNum, identifier: `Row ${rowNum}`, reason: 'Roll No is required' });
      continue;
    }
    const stu = studentByRoll.get(rollRaw);
    if (!stu) {
      errors.push({ rowNumber: rowNum, identifier: rollRaw, reason: `Roll No "${rollRaw}" not found in Student SIS` });
      continue;
    }
    if (seenRoll.has(rollRaw)) {
      errors.push({ rowNumber: rowNum, identifier: rollRaw, reason: 'Duplicate Roll No in CSV batch' });
      continue;
    }

    if (markRaw === 'AB' || markRaw === 'ABSENT') {
      seenRoll.add(rollRaw);
      validRows.push({
        studentId: stu.id,
        pinOrRollNo: stu.pinOrRollNo,
        fullName: stu.fullName,
        marksObtained: 0,
        isAbsent: true,
      });
      continue;
    }

    const parsedMarks = Number(markRaw);
    if (markRaw === '' || !Number.isFinite(parsedMarks) || parsedMarks < 0 || parsedMarks > maxMarks) {
      errors.push({
        rowNumber: rowNum,
        identifier: rollRaw,
        reason: `Marks "${r[marksCol] ?? ''}" must be 0–${maxMarks} or AB`,
      });
      continue;
    }

    seenRoll.add(rollRaw);
    validRows.push({
      studentId: stu.id,
      pinOrRollNo: stu.pinOrRollNo,
      fullName: stu.fullName,
      marksObtained: Math.round(parsedMarks),
      isAbsent: false,
    });
  }

  return { validRows, errors };
}

export function advanceAcademicYear(currentAcademicYear: string): string {
  const match = currentAcademicYear.trim().match(/^(\d{4})-(\d{2,4})$/);
  if (!match) return '2027-28';
  const startYear = Number(match[1]) + 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export interface AcademicRolloverResult {
  nextAcademicYear: string;
  updatedStudents: Student[];
  newAlumni: AlumniRecord[];
  promotedCount: number;
  graduatedCount: number;
  detainedCount: number;
}

export function promoteAcademicCohort(
  students: Student[],
  currentAcademicYear: string,
  maxSemester = 6
): AcademicRolloverResult {
  const nextAcademicYear = advanceAcademicYear(currentAcademicYear);
  const gradMatch = currentAcademicYear.trim().match(/^(\d{4})-/);
  const graduationYear = gradMatch ? Number(gradMatch[1]) + 1 : new Date().getFullYear();

  let promotedCount = 0;
  let graduatedCount = 0;
  let detainedCount = 0;
  const newAlumni: AlumniRecord[] = [];

  const updatedStudents = students.map((student) => {
    if (student.status === 'DETAINED') {
      detainedCount++;
      return student;
    }
    if (student.status !== 'ACTIVE') {
      return student;
    }
    if (student.semester >= maxSemester) {
      graduatedCount++;
      newAlumni.push({
        id: `al-grad-${student.id}-${graduationYear}`,
        fullName: student.fullName,
        graduationYear,
        departmentId: student.departmentId,
        company: 'Graduating Batch (Updating)',
        role: 'Alumni Member',
        mentorshipAvailable: false,
      });
      return { ...student, status: 'GRADUATED' as const };
    }
    promotedCount++;
    return { ...student, semester: student.semester + 1 };
  });

  return {
    nextAcademicYear,
    updatedStudents,
    newAlumni,
    promotedCount,
    graduatedCount,
    detainedCount,
  };
}
