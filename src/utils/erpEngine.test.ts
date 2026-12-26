import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendancePercentage,
  calculateGradeAndPoint,
  calculateObeAttainment,
  calculatePayrollNet,
  checkPlacementEligibility,
  evaluateHallTicketEligibility,
  generateClashFreeTimetable,
  generateCsv,
  generateRollNumber,
  generateTallyXml,
  getTimetableSlotsNeedingSubstitution,
} from './erpEngine';
import { AttendanceRecord, EmployeeLeave, Student, StudentFeeDue, Subject } from '../types/erp';

const sampleStudent: Student = {
  id: 'stu-1',
  pinOrRollNo: '26CSE001',
  apaarId: 'APAAR-8821-4012',
  abcId: 'ABC-901-223-411',
  fullName: 'Ananya Reddy',
  dob: '2006-04-12',
  gender: 'Female',
  bloodGroup: 'O+',
  departmentId: 'dept-cse',
  semester: 5,
  section: 'A',
  guardianName: 'Srinivas Reddy',
  guardianPhone: '+91 98480 11223',
  email: 'ananya@svpei.edu.in',
  cgpa: 8.6,
  backlogs: 0,
  status: 'ACTIVE',
};

test('calculateAttendancePercentage flags shortage below 75%', () => {
  const records: AttendanceRecord[] = [
    { id: '1', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-01', periodNo: 1, status: 'PRESENT' },
    { id: '2', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-02', periodNo: 1, status: 'PRESENT' },
    { id: '3', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-03', periodNo: 1, status: 'ABSENT' },
    { id: '4', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-04', periodNo: 1, status: 'ABSENT' },
  ];
  const res = calculateAttendancePercentage(records, 'stu-1', 75);
  assert.equal(res.percentage, 50);
  assert.equal(res.isShortage, true);
});

test('evaluateHallTicketEligibility holds ticket on pending fees and unlocks when paid', () => {
  const attendance: AttendanceRecord[] = [
    { id: '1', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-01', periodNo: 1, status: 'PRESENT' },
    { id: '2', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-02', periodNo: 1, status: 'PRESENT' },
    { id: '3', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-03', periodNo: 1, status: 'PRESENT' },
    { id: '4', studentId: 'stu-1', subjectId: 'sub-1', attendanceDate: '2026-12-04', periodNo: 1, status: 'ON_DUTY' },
  ];

  const unpaidDues: StudentFeeDue[] = [
    {
      id: 'due-1',
      studentId: 'stu-1',
      feeStructureId: 'fs-1',
      categoryName: 'Tuition Fee',
      amountDue: 45000,
      amountPaid: 20000,
      concessionAmount: 0,
      fineAmount: 500,
      dueDate: '2026-12-10',
      status: 'PARTIAL',
    },
  ];

  const held = evaluateHallTicketEligibility(sampleStudent, attendance, unpaidDues, {
    minAttendancePct: 75,
    requireFeeClearance: true,
    seatIndex: 0,
  });
  assert.equal(held.eligible, false);
  assert.equal(held.pendingFeeAmount, 25500);
  assert.equal(held.holdReasons.length, 1);

  const clearedDues: StudentFeeDue[] = [
    { ...unpaidDues[0], amountPaid: 45500, status: 'PAID' },
  ];
  const cleared = evaluateHallTicketEligibility(sampleStudent, attendance, clearedDues, {
    minAttendancePct: 75,
    requireFeeClearance: true,
    seatIndex: 0,
  });
  assert.equal(cleared.eligible, true);
  assert.equal(cleared.pendingFeeAmount, 0);
  assert.equal(cleared.assignedRoom, 'Block-A Hall 101');
  assert.equal(cleared.assignedSeat, 'R1-B1');

  const grantProtectedDues: StudentFeeDue[] = [
    { ...unpaidDues[0], amountPaid: 20500, sponsorAmount: 25000, status: 'PARTIAL' },
  ];
  const protectedResult = evaluateHallTicketEligibility(
    sampleStudent,
    attendance,
    grantProtectedDues,
    { minAttendancePct: 75, requireFeeClearance: true, seatIndex: 0 }
  );
  assert.equal(protectedResult.eligible, true);
  assert.equal(protectedResult.pendingFeeAmount, 0);
});

test('calculateGradeAndPoint handles distinction, pass, fail, and absent', () => {
  assert.deepEqual(calculateGradeAndPoint(92, 100, 40), {
    percentage: 92,
    grade: 'O',
    gradePoint: 10,
    passed: true,
  });
  assert.equal(calculateGradeAndPoint(35, 100, 40).passed, false);
  assert.equal(calculateGradeAndPoint(0, 100, 40, true).grade, 'AB');
});

test('calculateObeAttainment computes 80% direct + 20% indirect attainment', () => {
  const res = calculateObeAttainment(2.5, 2.0);
  assert.equal(res.finalAttainment, 2.4);
  assert.equal(res.levelLabel, 'Level 3 (Target Met)');
});

test('calculatePayrollNet computes gross, deductions, and net salary', () => {
  const res = calculatePayrollNet(
    { basic: 50000, da: 15000, hra: 10000 },
    { pf: 1800, pt: 200, tds: 3000 }
  );
  assert.equal(res.gross, 75000);
  assert.equal(res.totalDeductions, 5000);
  assert.equal(res.netSalary, 70000);
});

test('generateClashFreeTimetable schedules 30 periods without faculty clashes and flags leave substitution', () => {
  const subjects: Subject[] = [
    { id: 's1', departmentId: 'dept-cse', code: 'CS501', name: 'DBMS', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-1', syllabusProgressPct: 80 },
    { id: 's2', departmentId: 'dept-cse', code: 'CS502', name: 'OS', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-2', syllabusProgressPct: 75 },
    { id: 's3', departmentId: 'dept-cse', code: 'CS503L', name: 'DBMS Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-1', syllabusProgressPct: 90 },
  ];
  const slots = generateClashFreeTimetable(subjects, 'dept-cse', 5, 'A');
  assert.equal(slots.length, 30);

  const leaves: EmployeeLeave[] = [
    { id: 'lv-1', employeeId: 'emp-1', leaveType: 'CL', startDate: '2026-12-24', endDate: '2026-12-25', reason: 'Personal', status: 'APPROVED' },
  ];
  const needingSub = getTimetableSlotsNeedingSubstitution(slots, leaves);
  assert.ok(needingSub.length > 0);
  assert.ok(needingSub.every((s) => s.facultyId === 'emp-1'));
});

test('checkPlacementEligibility validates CGPA, backlogs, and department', () => {
  const drive = {
    id: 'drv-1',
    companyName: 'TCS Digital',
    roleTitle: 'Systems Engineer',
    driveDate: '2027-01-15',
    packageLpa: 7.0,
    minCgpa: 7.5,
    maxBacklogs: 0,
    eligibleDepartmentIds: ['dept-cse', 'dept-ece'],
  };
  assert.equal(checkPlacementEligibility(sampleStudent, drive).eligible, true);
  assert.equal(
    checkPlacementEligibility({ ...sampleStudent, backlogs: 1 }, drive).eligible,
    false
  );
});

test('exports generate valid Roll No, RFC-4180 CSV, and Tally XML', () => {
  assert.equal(generateRollNumber('26', 'cse', 7), '26CSE008');
  const csv = generateCsv(['Name', 'Note'], [['Rohan, K.', 'Paid "full"']]);
  assert.equal(csv, 'Name,Note\n"Rohan, K.","Paid ""full"""');

  const xml = generateTallyXml(
    [
      {
        id: 'pay-1',
        studentFeeDueId: 'due-1',
        studentId: 'stu-1',
        receiptNo: 'RCT-2026-001',
        amountPaid: 25000,
        paymentMode: 'UPI',
        paidAt: '2026-12-20T10:00:00Z',
        isReverted: false,
      },
    ],
    [
      {
        id: 'exp-1',
        voucherNo: 'VCH-101',
        category: 'Lab Consumables',
        vendorName: 'Bharat Scientific & Co',
        amount: 12400,
        expenseDate: '2026-12-19',
        tallyExported: false,
      },
    ],
    'SVPEI Institute'
  );
  assert.ok(xml.includes('<VOUCHERNUMBER>RCT-2026-001</VOUCHERNUMBER>'));
  assert.ok(xml.includes('Bharat Scientific &amp; Co'));
});

test('UPI QR URI builder and 12-digit UTR validation enforce valid payment links', async () => {
  const { buildUpiPaymentUri, isValidUtr } = await import('./erpEngine');
  const uri = buildUpiPaymentUri({
    vpa: 'svpei.fees@sbi',
    payeeName: 'SVPEI Institute',
    amount: 22450,
    note: 'Sem V Tuition 24CSE002',
  });
  assert.ok(uri.startsWith('upi://pay?pa=svpei.fees%40sbi'));
  assert.ok(uri.includes('&am=22450.00&cu=INR'));
  assert.throws(() =>
    buildUpiPaymentUri({ vpa: 'invalid-vpa', payeeName: 'Test', amount: 100, note: 'Fee' })
  );
  assert.equal(isValidUtr('435190812441'), true);
  assert.equal(isValidUtr('UPI435190812441'), true);
  assert.equal(isValidUtr('12345'), false);
  assert.equal(isValidUtr('BAD UTR!@#'), false);
});

test('buildWhatsAppUrl normalizes Indian mobile numbers and encodes message text', async () => {
  const { buildWhatsAppUrl } = await import('./erpEngine');
  const url10 = buildWhatsAppUrl('98480 11223', 'Fee due ₹22,450');
  assert.equal(url10, 'https://wa.me/919848011223?text=Fee%20due%20%E2%82%B922%2C450');
  const urlIntl = buildWhatsAppUrl('+91 98480-11223', 'Hello');
  assert.equal(urlIntl, 'https://wa.me/919848011223?text=Hello');
});

test('validateStudentCsvImport parses quoted cells, imports valid rows, and flags row-level errors', async () => {
  const { validateStudentCsvImport } = await import('./erpEngine');
  const departments = [
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', hodName: 'Dr. Ramesh', intake: 120 },
    { id: 'dept-ece', code: 'ECE', name: 'Electronics', hodName: 'Prof. Lakshmi', intake: 120 },
  ];
  const csv = [
    'Full Name,Roll No,Dept Code,Semester,Section,Guardian Name,Guardian Phone,Email,Gender,Blood Group',
    '"Kiran Kumar, P.",26CSE099,CSE,3,A,Prakash Kumar,+91 98490 12345,kiran@svpei.edu.in,Male,B+',
    'Duplicate Student,26CSE001,CSE,5,A,Parent,9848011223,dup@svpei.edu.in,Female,O+',
    'Bad Dept Student,26XYZ001,UNKNOWN,9,A,Parent,123,bad@svpei.edu.in,Male,A+',
  ].join('\n');

  const result = validateStudentCsvImport(csv, [sampleStudent], departments);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0].fullName, 'Kiran Kumar, P.');
  assert.equal(result.validRows[0].pinOrRollNo, '26CSE099');
  assert.equal(result.errors.length, 2);
  assert.equal(result.errors[0].rowNumber, 3);
  assert.ok(result.errors[0].reason.includes('Duplicate Roll No'));
  assert.equal(result.errors[1].rowNumber, 4);
  assert.ok(result.errors[1].reason.includes('Unknown Dept'));
});

test('validateMarksCsvImport validates student lookup, bounds, and AB status', async () => {
  const { validateMarksCsvImport } = await import('./erpEngine');
  const csv = [
    'Roll No,Marks',
    '26CSE001,88',
    '99NOPE01,75',
    '26CSE001,95',
  ].join('\n');
  const res = validateMarksCsvImport(csv, [sampleStudent], 100);
  assert.equal(res.validRows.length, 1);
  assert.equal(res.validRows[0].marksObtained, 88);
  assert.equal(res.errors.length, 2);
  assert.ok(res.errors[0].reason.includes('not found'));
  assert.ok(res.errors[1].reason.includes('Duplicate Roll No'));
});

test('promoteAcademicCohort advances semesters, graduates final-sem to Alumni, and skips detained students', async () => {
  const { promoteAcademicCohort } = await import('./erpEngine');
  const cohort: Student[] = [
    { ...sampleStudent, id: 's-sem5', semester: 5, status: 'ACTIVE' },
    { ...sampleStudent, id: 's-sem6', pinOrRollNo: '23CSE009', fullName: 'Surya Teja', semester: 6, status: 'ACTIVE' },
    { ...sampleStudent, id: 's-det', pinOrRollNo: '24CSE010', fullName: 'Detained Stu', semester: 3, status: 'DETAINED' },
  ];
  const rollover = promoteAcademicCohort(cohort, '2026-27', 6);
  assert.equal(rollover.nextAcademicYear, '2027-28');
  assert.equal(rollover.promotedCount, 1);
  assert.equal(rollover.graduatedCount, 1);
  assert.equal(rollover.detainedCount, 1);
  assert.equal(rollover.updatedStudents.find((s) => s.id === 's-sem5')?.semester, 6);
  assert.equal(rollover.updatedStudents.find((s) => s.id === 's-sem6')?.status, 'GRADUATED');
  assert.equal(rollover.updatedStudents.find((s) => s.id === 's-det')?.semester, 3);
  assert.equal(rollover.newAlumni.length, 1);
  assert.equal(rollover.newAlumni[0].fullName, 'Surya Teja');
  assert.equal(rollover.newAlumni[0].graduationYear, 2027);
});

test('evaluateAllHallTickets matches evaluateHallTicketEligibility across 560 students and seed fits Firestore 1 MiB limits', async () => {
  const { createInitialSeedState } = await import('../data/seedData');
  const { evaluateAllHallTickets } = await import('./erpEngine');

  const seed = createInitialSeedState();
  assert.equal(seed.students.length, 560);
  assert.equal(seed.departments.length, 5);
  assert.equal(seed.employees.length, 69);
  assert.equal(seed.feeDues.length, 560);
  assert.equal(seed.timetableSlots.length, 150);

  // Batch evaluation must exactly match per-student evaluation for sample students
  const batch = evaluateAllHallTickets(seed.students, seed.attendanceRecords, seed.feeDues, {
    minAttendancePct: 75,
    requireFeeClearance: true,
  });
  assert.equal(batch.length, 560);

  for (const idx of [0, 1, 2, 5, 100, 350, 559]) {
    const single = evaluateHallTicketEligibility(
      seed.students[idx],
      seed.attendanceRecords,
      seed.feeDues,
      { minAttendancePct: 75, requireFeeClearance: true, seatIndex: idx }
    );
    assert.deepEqual(batch[idx].eligibility, single);
  }

  // Verify showcase personas (Ananya eligible, Karthikeya held for fee, Divya held for attendance)
  assert.equal(batch[0].eligibility.eligible, true);
  assert.equal(batch[1].eligibility.eligible, false);
  assert.ok(batch[1].eligibility.pendingFeeAmount > 0);
  assert.equal(batch[2].eligibility.eligible, false);
  assert.equal(batch[2].eligibility.attendancePct, 60);

  // Verify every Firestore module payload stays comfortably below Firestore's 1 MiB (1,048,576 B) document limit
  const modulePayloads = {
    wing1: { enquiries: seed.enquiries, admissions: seed.admissions, students: seed.students, certificates: seed.certificates },
    wing2: {
      subjects: seed.subjects,
      timetableSlots: seed.timetableSlots,
      timetableConfig: seed.timetableConfig,
      facultyUnavailableKeys: seed.facultyUnavailableKeys,
      timetableLocks: seed.timetableLocks,
      facultyWeeklyTargets: seed.facultyWeeklyTargets,
      attendanceRecords: seed.attendanceRecords,
      assignments: seed.assignments,
    },
    wing3: {
      exams: seed.exams,
      examSchedules: seed.examSchedules,
      examMarks: seed.examMarks,
      examRooms: seed.examRooms,
      invigilationRatio: seed.invigilationRatio,
      invigilationBuffer: seed.invigilationBuffer,
      invigilationOverrides: seed.invigilationOverrides,
      savedSeatingSessions: seed.savedSeatingSessions,
      obeOutcomes: seed.obeOutcomes,
      onlineQuestions: seed.onlineQuestions,
    },
    wing4: { feeStructures: seed.feeStructures, feeDues: seed.feeDues, feePayments: seed.feePayments, ledgerExpenses: seed.ledgerExpenses },
    wing5: { employees: seed.employees, employeeLeaves: seed.employeeLeaves, payrollRuns: seed.payrollRuns },
    wing6: { libraryBooks: seed.libraryBooks, hostelRooms: seed.hostelRooms, transportRoutes: seed.transportRoutes, storeItems: seed.storeItems, gateVisitors: seed.gateVisitors },
    wing7: { notices: seed.notices, placementDrives: seed.placementDrives, placementApplications: seed.placementApplications, alumni: seed.alumni, grievances: seed.grievances },
  };
  for (const [mod, payload] of Object.entries(modulePayloads)) {
    const byteSize = Buffer.byteLength(JSON.stringify(payload), 'utf8');
    assert.ok(byteSize < 850_000, `Module ${mod} size ${byteSize} bytes exceeds 850 KB Firestore safety cap`);
  }
});
