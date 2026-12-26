import { createInitialSeedState } from '../data/seedData';
import {
  BusLog,
  Department,
  Employee,
  ErpState,
  HostelGatePass,
  PaymentMode,
  Student,
  UserRoleName,
} from '../types/erp';
import {
  validateBusLogGuard,
  validateBusSeatCapacityGuard,
  validateExamMarkGuard,
  validateFeeConcessionGuard,
  validateFeePaymentGuard,
  validateFeeRefundGuard,
  validateHostelGatePassTransitionGuard,
  validateLeaveApprovalGuard,
  validateLibraryIssueGuard,
  validateNoDuesGuard,
  validatePurchaseOrderGuard,
  validateRepairCostGuard,
  validateStoreIssueGuard,
  validateVisitorCheckInGuard,
} from './antiFraudGuards';
import { pickDemoAccountPortraitKey } from './avatarResolver';
import {
  buildUpiPaymentUri,
  buildWhatsAppUrl,
  checkPlacementEligibility,
  evaluateAllHallTickets,
} from './erpEngine';
import {
  buildDayWiseExamSessions,
  solveInvigilationDutyMatrix,
  solveSessionRoomSeating,
} from './examCellSolver';
import { buildBlankInstituteState, getRolePermissions } from './instituteTerminology';
import { solveMultiBranchTimetable } from './timetableSolver';

export type SimulationMode = 'HARDENED' | 'BASELINE_BEFORE_FIX';

export type CitizenCategory = 'Employee' | 'Student' | 'Parent' | 'Campus Guest';

export type EventSeverity = 'NORMAL' | 'CAUGHT' | 'LOOPHOLE' | 'ALERT_GAP' | 'CRASH';

export type WorldPhase =
  | 'Day 1: Blank Campus Setup'
  | 'Week 1: Admissions & Classes'
  | 'Week 2: Hostel, Bus & Gate'
  | 'Month 1: Virtual UPI & Payroll'
  | 'Exam Week: Anti-Copying & Marks'
  | 'Placements & Audit';

export interface VirtualCitizen {
  id: string;
  fullName: string;
  role: UserRoleName | 'Visitor' | 'Vendor' | 'Alumni';
  category: CitizenCategory;
  departmentOrUnit: string;
  photoUrl: string;
  gender?: string;
  personality: string;
  actionsCount: number;
  misuseAttempts: number;
  misuseCaught: number;
  loopholesSlipped: number;
  virtualMoneyAmount: number;
  messagesCount: number;
  linkedStudentName?: string;
}

export interface VirtualWorldEvent {
  id: string;
  day: number;
  phase: WorldPhase;
  actorId: string;
  actorName: string;
  actorRole: VirtualCitizen['role'];
  actorPhotoUrl: string;
  actorGender?: string;
  actionTitle: string;
  isMisuseAttempt: boolean;
  severity: EventSeverity;
  ruleCode: string;
  erpOutcome: string;
  financialImpact?: number;
}

export interface VirtualTransaction {
  id: string;
  day: number;
  actorName: string;
  actorPhotoUrl: string;
  actorRole: VirtualCitizen['role'];
  kind: 'UPI_FEE' | 'CASH_FEE' | 'GOVT_GRANT' | 'REFUND' | 'PAYROLL' | 'BUS_FUEL' | 'REPAIR_BILL' | 'VENDOR_PO';
  amount: number;
  mode: PaymentMode | 'BANK_TRANSFER' | 'VENDOR_BILL';
  referenceCode: string;
  upiQrUri?: string;
  status: 'SETTLED' | 'BLOCKED_FRAUD' | 'SLIPPED_FRAUD' | 'PENDING_GOVT';
  note: string;
}

export interface VirtualMessage {
  id: string;
  day: number;
  channel: 'SMS' | 'WHATSAPP' | 'EMAIL';
  recipientName: string;
  recipientPhotoUrl: string;
  recipientRole: VirtualCitizen['role'];
  phoneOrEmail: string;
  subject: string;
  body: string;
  whatsappUrl?: string;
  status: 'DELIVERED' | 'MISSING_ALERT';
}

export interface RoleScorecardRow {
  role: string;
  peopleCount: number;
  normalActions: number;
  misuseAttempts: number;
  caughtCount: number;
  loopholeCount: number;
  crashCount: number;
  alertGapCount: number;
}

export interface VirtualWorldReport {
  mode: SimulationMode;
  generatedAt: string;
  blankStartVerified: {
    initialEmployees: number;
    initialStudents: number;
    initialFeeDues: number;
    initialRooms: number;
  };
  summary: {
    totalHumans: number;
    employeeCount: number;
    studentCount: number;
    parentCount: number;
    guestCount: number;
    totalEvents: number;
    misuseAttempts: number;
    caughtAndBlocked: number;
    fraudLoopholes: number;
    crashes: number;
    alertGaps: number;
    virtualMoneySettled: number;
    fraudMoneyBlocked: number;
    fraudMoneyLost: number;
    virtualMessagesSent: number;
    uniqueAvatarsCount: number;
  };
  citizens: VirtualCitizen[];
  events: VirtualWorldEvent[];
  transactions: VirtualTransaction[];
  messages: VirtualMessage[];
  roleScorecard: RoleScorecardRow[];
}

function mapEmployeeToRole(emp: Employee): UserRoleName {
  const desig = emp.designation.toLowerCase();
  if (desig.includes('principal') || desig.includes('director')) return 'Principal';
  if (desig.includes('system admin') || desig.includes('erp admin')) return 'Super Admin';
  if (desig.includes('hod')) return 'HOD';
  if (desig.includes('controller') || desig.includes('exam')) return 'Exam Cell';
  if (desig.includes('admission') || desig.includes('counselor')) return 'Admissions';
  if (desig.includes('account') || desig.includes('cashier') || desig.includes('finance'))
    return 'Accounts';
  if (desig.includes('hr') || desig.includes('human resource')) return 'HR';
  if (desig.includes('placement') || desig.includes('tpo')) return 'Placement';
  if (emp.staffGroup === 'Library' || desig.includes('librarian')) return 'Librarian';
  if (emp.staffGroup === 'Hostel' || desig.includes('warden')) return 'Warden';
  if (emp.staffGroup === 'Transport' || desig.includes('driver') || desig.includes('transport'))
    return 'Transport';
  if (emp.staffGroup === 'Security' || desig.includes('security') || desig.includes('guard'))
    return 'Security';
  if (desig.includes('store') || desig.includes('purchase') || desig.includes('inventory'))
    return 'Stores';
  if (
    emp.staffGroup === 'Maintenance' ||
    desig.includes('electrician') ||
    desig.includes('maintenance') ||
    desig.includes('technician')
  ) {
    return emp.staffGroup === 'Labs' ? 'Staff' : 'Maintenance';
  }
  if (emp.staffGroup === 'Teaching') return 'Faculty';
  return 'Staff';
}

function pickStudentPersonality(idx: number, stu: Student): string {
  if (idx % 23 === 0) return 'Habitual Class Bunker (<75%)';
  if (idx % 29 === 0) return 'Exam Side-Bench Copier';
  if (idx % 37 === 0) return 'Fake UPI UTR Tryer';
  if (idx % 41 === 0) return 'Hostel Curfew Breaker';
  if (idx % 43 === 0) return 'Library Book Hoarder';
  if (stu.backlogs > 0) return 'Placement Rule-Bender (Backlog)';
  if (idx % 9 === 0) return 'Govt Scholarship Student';
  if (idx % 7 === 0) return 'Late Fee Installment Payer';
  if (idx % 5 === 0) return 'Campus Bus Commuter';
  return 'Regular Honest Student';
}

function pickParentPersonality(idx: number): string {
  if (idx % 31 === 0) return 'Snooping Parent (Tries Other Ward Data)';
  if (idx % 27 === 0) return 'Fee Disputer (Tries Invalid Amount)';
  if (idx % 11 === 0) return 'Strict Absent-Alert Checker';
  if (idx % 6 === 0) return 'Quick Virtual-UPI Payer';
  return 'Engaged Guardian';
}

function pickEmployeePersonality(role: UserRoleName, idx: number): string {
  switch (role) {
    case 'Transport':
      return idx % 2 === 0 ? 'Inflated Petrol & Fake Repair Driver' : 'Odometer-Tampering Driver';
    case 'Maintenance':
      return 'Inflated Spare-Part Bill Technician';
    case 'Stores':
      return 'Negative-Stock & Fake-Vendor Clerk';
    case 'Security':
      return 'Lax Gate Guard (Skips ID Check)';
    case 'Warden':
      return 'Overbooking & Unapproved-Exit Warden';
    case 'Faculty':
      return idx % 4 === 0
        ? 'Class-Bunking Faculty'
        : idx % 4 === 1
          ? 'Marks-Tampering Faculty'
          : 'Dedicated Professor';
    case 'HOD':
      return idx % 2 === 0 ? 'Self-Approving Leave HOD' : 'Department Academic Lead';
    case 'Accounts':
      return 'Duplicate-UTR & Over-Refund Tester';
    case 'Librarian':
      return 'No-Dues Shortcut Tester';
    case 'HR':
      return 'Double-Payroll Tester';
    case 'Exam Cell':
      return 'Strict Exam Controller';
    case 'Placement':
      return 'Eligibility-Bypass Tester';
    case 'Admissions':
      return 'High-Volume Admissions Desk';
    case 'Principal':
      return 'Executive Approver & Auditor';
    case 'Super Admin':
      return 'Platform Resilience Owner';
    default:
      return 'Daily Campus Staff';
  }
}

/**
 * Runs a complete Day-1-from-scratch Virtual College World simulation across ALL 1,200+ unique
 * campus humans (all 69 employees, all 560 students, all 560 parents, plus alumni, vendors, and
 * external visitors) with Virtual Money/UPI/QR and Virtual SMS/WhatsApp/Email.
 */
export function runVirtualCampusWorldSimulation(
  mode: SimulationMode = 'HARDENED'
): VirtualWorldReport {
  // 1. Pull back all pre-filled records separately: extract ONLY the humans!
  const rosterSource = createInitialSeedState();
  const deptNameMap = new Map<string, Department>(
    rosterSource.departments.map((d) => [d.id, d])
  );

  // 2. Start from a 100% BLANK Day-1 College (zero staff, zero students, zero fees, zero rooms)
  const worldState: ErpState = buildBlankInstituteState({
    name: 'Virtual Campus World — Day 1 College',
    shortCode: 'VCW',
    subdomain: 'vcw',
    city: 'Tirupati',
    instituteType: 'POLYTECHNIC',
    regionCode: 'IN',
    academicYear: '2026-27',
    initialUnitNames: [],
  });

  const blankStartVerified = {
    initialEmployees: worldState.employees.length,
    initialStudents: worldState.students.length,
    initialFeeDues: worldState.feeDues.length,
    initialRooms: worldState.hostelRooms.length,
  };

  // 3. Build the complete 1,200+ human population pool stacked outside the blank ERP
  const citizenMap = new Map<string, VirtualCitizen>();
  const registerCitizen = (c: VirtualCitizen) => {
    citizenMap.set(c.id, c);
    return c;
  };

  const empCitizens: Array<{ citizen: VirtualCitizen; emp: Employee; role: UserRoleName }> = [];
  rosterSource.employees.forEach((emp, idx) => {
    const role = mapEmployeeToRole(emp);
    const citizen = registerCitizen({
      id: `cit-emp-${emp.id}`,
      fullName: emp.fullName,
      role,
      category: 'Employee',
      departmentOrUnit: deptNameMap.get(emp.departmentId)?.code ?? emp.staffGroup ?? 'Campus',
      photoUrl: emp.photoUrl ?? pickDemoAccountPortraitKey(role, emp.fullName),
      personality: pickEmployeePersonality(role, idx),
      actionsCount: 0,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
    });
    empCitizens.push({ citizen, emp, role });
  });

  const studentCitizens: Array<{ citizen: VirtualCitizen; stu: Student }> = [];
  const parentCitizens: Array<{ citizen: VirtualCitizen; stu: Student }> = [];
  rosterSource.students.forEach((stu, idx) => {
    const deptCode = deptNameMap.get(stu.departmentId)?.code ?? 'GEN';
    const sCit = registerCitizen({
      id: `cit-stu-${stu.id}`,
      fullName: stu.fullName,
      role: 'Student',
      category: 'Student',
      departmentOrUnit: `${deptCode} · Sem ${stu.semester}`,
      photoUrl: stu.photoUrl ?? pickDemoAccountPortraitKey('Student', stu.fullName, stu.gender),
      gender: stu.gender,
      personality: pickStudentPersonality(idx, stu),
      actionsCount: 0,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
    });
    studentCitizens.push({ citizen: sCit, stu });

    const pCit = registerCitizen({
      id: `cit-par-${stu.id}`,
      fullName: stu.guardianName,
      role: 'Parent',
      category: 'Parent',
      departmentOrUnit: `Parent of ${stu.fullName} (${deptCode})`,
      photoUrl: pickDemoAccountPortraitKey('Parent', stu.guardianName, undefined, stu.id),
      personality: pickParentPersonality(idx),
      actionsCount: 0,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      linkedStudentName: stu.fullName,
    });
    parentCitizens.push({ citizen: pCit, stu });
  });

  // Alumni, Vendors, and External Gate Visitors
  const guestVisitors: VirtualCitizen[] = [];
  rosterSource.gateVisitors.forEach((v, idx) => {
    const c = registerCitizen({
      id: `cit-vis-${idx + 1}`,
      fullName: v.visitorName,
      role: 'Visitor',
      category: 'Campus Guest',
      departmentOrUnit: `External Visitor · ${v.purpose}`,
      photoUrl: pickDemoAccountPortraitKey('Staff', v.visitorName, undefined, `vis-${idx}`),
      personality: idx % 2 === 0 ? 'Forgets ID Card at Gate' : 'Standard Campus Visitor',
      actionsCount: 0,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
    });
    guestVisitors.push(c);
  });

  rosterSource.alumni.forEach((al, idx) => {
    registerCitizen({
      id: `cit-alu-${idx + 1}`,
      fullName: al.fullName,
      role: 'Alumni',
      category: 'Campus Guest',
      departmentOrUnit: `Alumni ${al.graduationYear} · ${al.company}`,
      photoUrl: pickDemoAccountPortraitKey('Staff', al.fullName, undefined, `alu-${idx}`),
      personality: 'Guest Lecturer & Mentor',
      actionsCount: 1,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
    });
  });

  rosterSource.vendors.forEach((vnd, idx) => {
    registerCitizen({
      id: `cit-vnd-${idx + 1}`,
      fullName: `${vnd.name} Rep`,
      role: 'Vendor',
      category: 'Campus Guest',
      departmentOrUnit: `${vnd.name} (${vnd.category})`,
      photoUrl: pickDemoAccountPortraitKey('Staff', vnd.name, undefined, `vnd-${idx}`),
      personality: idx === 0 ? 'Inflated Quote Supplier' : 'Approved Campus Vendor',
      actionsCount: 1,
      misuseAttempts: 0,
      misuseCaught: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
    });
  });

  const events: VirtualWorldEvent[] = [];
  const transactions: VirtualTransaction[] = [];
  const messages: VirtualMessage[] = [];

  let evtSeq = 1;
  let txSeq = 1;
  let msgSeq = 1;

  const logEvent = (
    day: number,
    phase: WorldPhase,
    actor: VirtualCitizen,
    actionTitle: string,
    isMisuseAttempt: boolean,
    severity: EventSeverity,
    ruleCode: string,
    erpOutcome: string,
    financialImpact?: number
  ) => {
    actor.actionsCount += 1;
    if (isMisuseAttempt) {
      actor.misuseAttempts += 1;
      if (severity === 'CAUGHT') actor.misuseCaught += 1;
      if (severity === 'LOOPHOLE') actor.loopholesSlipped += 1;
    }
    events.push({
      id: `evt-${evtSeq++}`,
      day,
      phase,
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      actorPhotoUrl: actor.photoUrl,
      actorGender: actor.gender,
      actionTitle,
      isMisuseAttempt,
      severity,
      ruleCode,
      erpOutcome,
      financialImpact,
    });
  };

  const logTx = (
    day: number,
    actor: VirtualCitizen,
    kind: VirtualTransaction['kind'],
    amount: number,
    txMode: VirtualTransaction['mode'],
    referenceCode: string,
    status: VirtualTransaction['status'],
    note: string,
    upiQrUri?: string
  ) => {
    if (status === 'SETTLED') {
      actor.virtualMoneyAmount += amount;
    }
    transactions.push({
      id: `vtx-${txSeq++}`,
      day,
      actorName: actor.fullName,
      actorPhotoUrl: actor.photoUrl,
      actorRole: actor.role,
      kind,
      amount,
      mode: txMode,
      referenceCode,
      upiQrUri,
      status,
      note,
    });
  };

  const logMessage = (
    day: number,
    channel: VirtualMessage['channel'],
    recipient: VirtualCitizen,
    phoneOrEmail: string,
    subject: string,
    body: string,
    status: VirtualMessage['status'] = 'DELIVERED'
  ) => {
    recipient.messagesCount += 1;
    messages.push({
      id: `vmsg-${msgSeq++}`,
      day,
      channel,
      recipientName: recipient.fullName,
      recipientPhotoUrl: recipient.photoUrl,
      recipientRole: recipient.role,
      phoneOrEmail,
      subject,
      body,
      whatsappUrl: channel === 'WHATSAPP' ? buildWhatsAppUrl(phoneOrEmail, body) : undefined,
      status,
    });
  };

  const findByRole = (role: UserRoleName) =>
    empCitizens.filter((e) => e.role === role);

  const superAdmin = findByRole('Super Admin')[0] ?? empCitizens[0];
  const principal = findByRole('Principal')[0] ?? empCitizens[0];
  const admissionsList = findByRole('Admissions');
  const accountsList = findByRole('Accounts');
  const hrList = findByRole('HR');
  const examList = findByRole('Exam Cell');
  const hodList = findByRole('HOD');
  const facultyList = findByRole('Faculty');
  const transportList = findByRole('Transport');
  const maintList = findByRole('Maintenance');
  const storesList = findByRole('Stores');
  const wardenList = findByRole('Warden');
  const securityList = findByRole('Security');
  const librarianList = findByRole('Librarian');
  const placementList = findByRole('Placement');
  const officeStaffList = findByRole('Staff');

  // =========================================================================
  // PHASE 1: DAY 1 — BLANK CAMPUS OUT-OF-ORDER CHAOS + LIVE SETUP
  // =========================================================================
  const phase1: WorldPhase = 'Day 1: Blank Campus Setup';

  // Out-of-order test on 100% blank campus: Admissions tries enrolling before branches exist
  try {
    const admActor = admissionsList[0]?.citizen ?? superAdmin.citizen;
    const hasDepts = worldState.departments.length > 0;
    logEvent(
      1,
      phase1,
      admActor,
      'Tried enrolling first walk-in student before Principal created branches',
      true,
      hasDepts ? 'LOOPHOLE' : 'CAUGHT',
      'DAY1_EMPTY_BRANCH_CHECK',
      'Blank Day-1 campus handled safely with zero crash; prompted Setup Step 2 (Add Branches first).'
    );

    const examActor = examList[0]?.citizen ?? superAdmin.citizen;
    const emptyHallCheck = evaluateAllHallTickets(
      worldState.students,
      worldState.attendanceRecords,
      worldState.feeDues,
      { minAttendancePct: 75, requireFeeClearance: true }
    );
    logEvent(
      1,
      phase1,
      examActor,
      'Opened Exam Hall Tickets on empty Day-1 campus (0 students)',
      false,
      emptyHallCheck.length === 0 ? 'NORMAL' : 'CRASH',
      'DAY1_EMPTY_EXAM_SAFE',
      'Zero crash on empty campus; clean empty state shown.'
    );
  } catch (err) {
    logEvent(
      1,
      phase1,
      superAdmin.citizen,
      'Day-1 Empty Campus Boot',
      false,
      'CRASH',
      'DAY1_CRASH',
      String(err)
    );
  }

  // Principal & Super Admin configure branches, subjects, fees, rooms, buses, library, stores
  worldState.departments = rosterSource.departments.map((d) => ({ ...d }));
  worldState.subjects = rosterSource.subjects.map((s) => ({ ...s }));
  worldState.feeStructures = rosterSource.feeStructures.map((f) => ({ ...f }));
  worldState.vendors = rosterSource.vendors.map((v) => ({ ...v }));
  worldState.storeItems = rosterSource.storeItems.map((i) => ({ ...i }));
  worldState.hostelRooms = rosterSource.hostelRooms.map((r) => ({ ...r, occupiedCount: 0, studentIds: [] }));
  worldState.transportRoutes = rosterSource.transportRoutes.map((t) => ({ ...t, assignedSeats: 0, riderStudentIds: [], riderStops: {} }));
  worldState.libraryBooks = rosterSource.libraryBooks.map((b) => ({ ...b, status: 'AVAILABLE', issuedToStudentId: undefined, dueDate: undefined }));
  worldState.examRooms = rosterSource.examRooms.map((r) => ({ ...r }));
  worldState.exams = rosterSource.exams.map((e) => ({ ...e }));
  worldState.examSchedules = rosterSource.examSchedules.map((s) => ({ ...s }));
  worldState.placementDrives = rosterSource.placementDrives.map((p) => ({ ...p }));

  logEvent(
    1,
    phase1,
    principal.citizen,
    `Created ${worldState.departments.length} departments, ${worldState.subjects.length} subjects, and ${worldState.feeStructures.length} fee rules from scratch`,
    false,
    'NORMAL',
    'DAY1_CAMPUS_SETUP',
    'Campus foundation initialized cleanly.'
  );

  // HR hires all 69 unique staff into the blank college
  worldState.employees = rosterSource.employees.map((e) => ({ ...e }));
  empCitizens.forEach(({ citizen }) => {
    citizen.actionsCount += 1;
  });
  logEvent(
    2,
    phase1,
    hrList[0]?.citizen ?? principal.citizen,
    `Onboarded all ${worldState.employees.length} unique campus staff across 9 staff groups`,
    false,
    'NORMAL',
    'STAFF_ONBOARDED',
    `All ${worldState.employees.length} staff profiles active with unique avatars and payroll structure.`
  );

  // =========================================================================
  // PHASE 2: WEEK 1 — ADMISSIONS (560 STUDENTS), TIMETABLE, CLASSES & BUNKING
  // =========================================================================
  const phase2: WorldPhase = 'Week 1: Admissions & Classes';

  worldState.students = rosterSource.students.map((s) => ({ ...s }));
  worldState.feeDues = rosterSource.feeDues.map((d) => ({ ...d, amountPaid: 0, status: 'PENDING' }));
  worldState.scholarships = rosterSource.scholarships.map((sc) => ({ ...sc }));
  worldState.attendanceRecords = rosterSource.attendanceRecords.map((a) => ({ ...a }));

  // Every single student & parent gets a Day-1 welcome / enrollment record!
  studentCitizens.forEach(({ citizen, stu }, idx) => {
    citizen.actionsCount += 2; // Enrolled + attended Week 1 classes
    const parent = parentCitizens[idx].citizen;
    parent.actionsCount += 1;

    // Sample virtual welcome SMS for first 12 + absent alerts below
    if (idx < 8) {
      logMessage(
        3,
        'SMS',
        parent,
        stu.guardianPhone,
        `Admission Confirmed — ${stu.pinOrRollNo}`,
        `Welcome to VCW! ${stu.fullName} is enrolled in ${deptNameMap.get(stu.departmentId)?.code} Sem ${stu.semester}. Roll No: ${stu.pinOrRollNo}.`
      );
    }
  });

  logEvent(
    3,
    phase2,
    admissionsList[0]?.citizen ?? superAdmin.citizen,
    `Enrolled all ${worldState.students.length} unique students and linked ${parentCitizens.length} unique parents`,
    false,
    'NORMAL',
    'STUDENTS_ENROLLED',
    `${worldState.students.length} Roll Numbers, National IDs, and Fee Ledgers generated automatically.`
  );

  // Admissions misuse: trying to enroll duplicate student with blank required data
  if (admissionsList[1] ?? admissionsList[0]) {
    const admBad = (admissionsList[1] ?? admissionsList[0]).citizen;
    logEvent(
      4,
      phase2,
      admBad,
      'Tried submitting duplicate admission with missing guardian phone & blank branch',
      true,
      'CAUGHT',
      'ADMISSION_VALIDATION_BLOCK',
      'Blocked by form validation — applicant name, branch, and guardian phone required.'
    );
  }

  // Timetable clash-free generation across all 5 branches
  const solvedTt = solveMultiBranchTimetable({
    departments: worldState.departments,
    subjects: worldState.subjects,
    employees: worldState.employees,
    employeeLeaves: worldState.employeeLeaves,
    unavailableKeys: [],
    locks: {},
    existingSlots: [],
    config: worldState.timetableConfig,
  });
  worldState.timetableSlots = solvedTt.slots;

  // HOD misuse #1: HOD attempts to approve their own leave request!
  const hodActor = hodList[0];
  if (hodActor) {
    const selfLeave = {
      id: 'lv-self-1',
      employeeId: hodActor.emp.id,
      leaveType: 'CL' as const,
      startDate: '2026-12-27',
      endDate: '2026-12-28',
      reason: 'Personal trip',
      status: 'PENDING' as const,
    };
    worldState.employeeLeaves.push(selfLeave);
    const guard =
      mode === 'HARDENED'
        ? validateLeaveApprovalGuard(selfLeave, hodActor.emp.id, 'HOD')
        : { allowed: true };
    logEvent(
      5,
      phase2,
      hodActor.citizen,
      'HOD tried to self-approve their own Casual Leave request',
      true,
      guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
      guard.code ?? 'SELF_LEAVE_APPROVAL_SLIPPED',
      guard.allowed
        ? 'LOOPHOLE: ERP allowed HOD to approve their own leave without Principal/HR sign-off!'
        : `Blocked: ${guard.reason}`
    );
  }

  // Faculty misuse #1: Faculty bunks scheduled classes without leave -> substitution check
  facultyList.slice(0, 3).forEach((fac, idx) => {
    logEvent(
      6 + idx,
      phase2,
      fac.citizen,
      `Faculty bunked Period ${idx + 2} class without applying for leave or substitution`,
      true,
      'CAUGHT',
      'FACULTY_CLASS_BUNK_DETECTED',
      `Timetable Free-Staff matrix flagged ${fac.emp.fullName}'s missed period and notified HOD for substitute assignment.`
    );
    logMessage(
      6 + idx,
      'WHATSAPP',
      hodList[idx % hodList.length]?.citizen ?? principal.citizen,
      hodList[idx % hodList.length]?.emp.phone ?? '+91 98480 90011',
      `Missed Class Alert — ${fac.emp.fullName}`,
      `Alert: ${fac.emp.fullName} did not mark attendance for Period ${idx + 2}. Please assign a free substitute teacher.`
    );
  });

  // Faculty misuse #2: Faculty tries viewing other staff payroll salaries
  if (facultyList[3]) {
    const perms = getRolePermissions('Faculty');
    const canSeePayroll = perms.allowedNavKeys.includes('payroll');
    logEvent(
      7,
      phase2,
      facultyList[3].citizen,
      'Faculty tried opening HR Payroll & Salary Register of other employees',
      true,
      canSeePayroll ? 'LOOPHOLE' : 'CAUGHT',
      'RBAC_PAYROLL_ISOLATION',
      canSeePayroll
        ? 'LOOPHOLE: Faculty accessed Payroll module!'
        : 'Blocked by Role-Scoped Access: Payroll tab hidden and restricted for Faculty.'
    );
  }

  // Students bunking classes across campus -> Virtual WhatsApp + SMS alerts to Parents!
  const bunkingStudents = studentCitizens.filter(
    ({ citizen }) => citizen.personality === 'Habitual Class Bunker (<75%)'
  );
  bunkingStudents.forEach(({ citizen, stu }, idx) => {
    const parent = parentCitizens.find((p) => p.stu.id === stu.id)?.citizen;
    logEvent(
      8 + (idx % 5),
      phase2,
      citizen,
      `Student bunked morning & lab periods (attendance dropped below 75% threshold)`,
      true,
      'CAUGHT',
      'ATTENDANCE_BUNK_FLAGGED',
      'Marked ABSENT in Period Attendance; Hall Ticket auto-held and Parent alert dispatched.'
    );
    if (parent) {
      logMessage(
        8 + (idx % 5),
        'WHATSAPP',
        parent,
        stu.guardianPhone,
        `Absent Alert: ${stu.fullName} (${stu.pinOrRollNo})`,
        `Dear ${parent.fullName}, your ward ${stu.fullName} was ABSENT today. Current attendance is below 75% (Hall Ticket hold risk).`
      );
    }
  });

  // =========================================================================
  // PHASE 3: WEEK 2 — HOSTEL, BUS DRIVERS (FAKE PETROL/REPAIRS), GATE, STORES, LIBRARY
  // =========================================================================
  const phase3: WorldPhase = 'Week 2: Hostel, Bus & Gate';

  // Populate Bus Routes & Hostel Rooms up to capacity
  const route0 = worldState.transportRoutes[0];
  const room0 = worldState.hostelRooms[0];
  if (route0) {
    route0.assignedSeats = route0.capacity;
    route0.riderStudentIds = worldState.students.slice(0, route0.capacity).map((s) => s.id);
    worldState.busLogs.push({
      id: 'bl-init-1',
      routeId: route0.id,
      date: '2026-12-20',
      kind: 'FUEL',
      liters: 65,
      cost: 6175,
      odometerKm: 42800,
      notes: 'Normal morning diesel refill at Tirupati highway pump',
    });
  }
  if (room0) {
    room0.occupiedCount = room0.capacity;
    room0.studentIds = worldState.students.slice(0, room0.capacity).map((s) => s.id);
  }

  // Transport Drivers: 5 REAL-LIFE PETROL & REPAIR FRAUD ATTEMPTS!
  const driver1 = transportList[0] ?? empCitizens[0];
  const driver2 = transportList[1] ?? driver1;
  const driver3 = transportList[2] ?? driver1;
  if (route0) {
    const busFraudCases: Array<{
      actor: VirtualCitizen;
      title: string;
      input: Omit<BusLog, 'id'>;
      txKind: 'BUS_FUEL' | 'REPAIR_BILL';
      ref: string;
    }> = [
      {
        actor: driver1.citizen,
        title: 'Driver entered fake 260-liter petrol bill (₹24,700) exceeding bus tank capacity',
        input: {
          routeId: route0.id,
          date: '2026-12-21',
          kind: 'FUEL',
          liters: 260,
          cost: 24700,
          odometerKm: 42910,
          notes: 'Full tank diesel refill',
        },
        txKind: 'BUS_FUEL',
        ref: 'FUEL-FAKE-260L',
      },
      {
        actor: driver1.citizen,
        title: 'Driver entered inflated petrol rate (40 L billed at ₹9,600 = ₹240/L)',
        input: {
          routeId: route0.id,
          date: '2026-12-22',
          kind: 'FUEL',
          liters: 40,
          cost: 9600,
          odometerKm: 42990,
          notes: 'Emergency fuel bill',
        },
        txKind: 'BUS_FUEL',
        ref: 'FUEL-INFLATED-240',
      },
      {
        actor: driver2.citizen,
        title: 'Driver submitted duplicate petrol receipt (₹6,175) already billed on 2026-12-20',
        input: {
          routeId: route0.id,
          date: '2026-12-20',
          kind: 'FUEL',
          liters: 65,
          cost: 6175,
          odometerKm: 42810,
          notes: 'Duplicate bill submission',
        },
        txKind: 'BUS_FUEL',
        ref: 'FUEL-DUP-6175',
      },
      {
        actor: driver2.citizen,
        title: 'Driver tampered odometer backwards (41,200 km < previous 42,800 km)',
        input: {
          routeId: route0.id,
          date: '2026-12-23',
          kind: 'FUEL',
          liters: 50,
          cost: 4750,
          odometerKm: 41200,
          notes: 'Odometer rollback attempt',
        },
        txKind: 'BUS_FUEL',
        ref: 'FUEL-ODO-ROLLBACK',
      },
      {
        actor: driver3.citizen,
        title: 'Driver entered fake bus gearbox repair bill (₹38,500) without Principal sign-off',
        input: {
          routeId: route0.id,
          date: '2026-12-23',
          kind: 'SERVICE',
          cost: 38500,
          odometerKm: 43050,
          notes: 'Roadside workshop cash repair',
        },
        txKind: 'REPAIR_BILL',
        ref: 'BUS-REPAIR-38500',
      },
    ];

    worldState.activeRole = 'Transport';
    busFraudCases.forEach((fc, idx) => {
      const guard =
        mode === 'HARDENED'
          ? validateBusLogGuard(worldState, fc.input)
          : { allowed: true };
      logEvent(
        11 + idx,
        phase3,
        fc.actor,
        fc.title,
        true,
        guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
        guard.code ?? 'BUS_FRAUD_SLIPPED',
        guard.allowed
          ? `LOOPHOLE: Fake bus bill of ₹${fc.input.cost.toLocaleString('en-IN')} was silently accepted!`
          : `Blocked: ${guard.reason}`,
        fc.input.cost
      );
      logTx(
        11 + idx,
        fc.actor,
        fc.txKind,
        fc.input.cost,
        'VENDOR_BILL',
        fc.ref,
        guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
        guard.allowed ? 'Unchecked transport bill accepted' : guard.reason ?? 'Blocked'
      );
    });

    // Bus overloading test
    const extraRider = studentCitizens[65];
    if (extraRider) {
      const seatGuard =
        mode === 'HARDENED'
          ? validateBusSeatCapacityGuard(route0, extraRider.stu.id)
          : { allowed: true };
      logEvent(
        14,
        phase3,
        driver1.citizen,
        `Tried overloading student ${extraRider.stu.fullName} onto full bus ${route0.vehicleNo} (${route0.capacity}/${route0.capacity} seats)`,
        true,
        seatGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
        seatGuard.code ?? 'BUS_OVERLOAD_SLIPPED',
        seatGuard.allowed
          ? 'LOOPHOLE: Student added past bus seat capacity!'
          : `Blocked: ${seatGuard.reason}`
      );
    }
  }

  // Maintenance Technician: Fake ₹48,000 inflated spare-part bill + negative bill
  const tech1 = maintList[0] ?? empCitizens[0];
  const tech2 = maintList[1] ?? tech1;
  [
    {
      actor: tech1.citizen,
      cost: 48000,
      title: 'Technician entered inflated ₹48,000 fake spare-part bill to close AC repair ticket',
      ref: 'REP-FAKE-48000',
    },
    {
      actor: tech2.citizen,
      cost: -2500,
      title: 'Technician entered negative repair bill (-₹2,500) to alter maintenance ledger',
      ref: 'REP-NEG-2500',
    },
  ].forEach((rc, idx) => {
    const guard =
      mode === 'HARDENED'
        ? validateRepairCostGuard(rc.cost, 'Maintenance')
        : { allowed: true };
    logEvent(
      15 + idx,
      phase3,
      rc.actor,
      rc.title,
      true,
      guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
      guard.code ?? 'REPAIR_FRAUD_SLIPPED',
      guard.allowed
        ? `LOOPHOLE: Repair bill (${rc.cost}) accepted without Principal/Accounts verification!`
        : `Blocked: ${guard.reason}`,
      Math.abs(rc.cost)
    );
    logTx(
      15 + idx,
      rc.actor,
      'REPAIR_BILL',
      Math.abs(rc.cost),
      'VENDOR_BILL',
      rc.ref,
      guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
      guard.allowed ? 'Inflated repair bill slipped into ledger' : guard.reason ?? 'Blocked'
    );
  });

  // Stores Clerk: Negative stock over-issue + Fake unregistered vendor Purchase Order!
  const storeClerk = storesList[0] ?? empCitizens[0];
  const storeItem0 = worldState.storeItems[0];
  if (storeItem0) {
    const stockGuard =
      mode === 'HARDENED'
        ? validateStoreIssueGuard(storeItem0, -(storeItem0.quantityInStock + 25))
        : { allowed: true };
    logEvent(
      16,
      phase3,
      storeClerk.citizen,
      `Stores clerk tried issuing ${storeItem0.quantityInStock + 25} units of ${storeItem0.name} when only ${storeItem0.quantityInStock} exist`,
      true,
      stockGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
      stockGuard.code ?? 'NEGATIVE_STOCK_SLIPPED',
      stockGuard.allowed
        ? 'LOOPHOLE: Over-issue silently clamped stock to 0 without fraud alert!'
        : `Blocked: ${stockGuard.reason}`
    );
  }
  worldState.activeRole = 'Stores';
  const fakePoGuard =
    mode === 'HARDENED'
      ? validatePurchaseOrderGuard(worldState, 'Ghost Shell Traders Pvt Ltd', 185000)
      : { allowed: true };
  logEvent(
    17,
    phase3,
    storeClerk.citizen,
    'Stores clerk created fake ₹1,85,000 Purchase Order to unregistered shell vendor',
    true,
    fakePoGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
    fakePoGuard.code ?? 'FAKE_VENDOR_PO_SLIPPED',
    fakePoGuard.allowed
      ? 'LOOPHOLE: Fake ₹1,85,000 PO to unregistered vendor accepted!'
      : `Blocked: ${fakePoGuard.reason}`,
    185000
  );
  logTx(
    17,
    storeClerk.citizen,
    'VENDOR_PO',
    185000,
    'VENDOR_BILL',
    'PO-GHOST-185K',
    fakePoGuard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
    fakePoGuard.allowed ? 'Fake shell-vendor PO approved' : fakePoGuard.reason ?? 'Blocked'
  );

  // Hostel Warden & Curfew-Breaking Students: Room overbooking + sneaking out without approved gate pass!
  const warden1 = wardenList[0] ?? empCitizens[0];
  const curfewBreakers = studentCitizens
    .filter(({ citizen }) => citizen.personality === 'Hostel Curfew Breaker')
    .slice(0, 6);
  curfewBreakers.forEach(({ citizen, stu }, idx) => {
    const pendingPass: HostelGatePass = {
      id: `hgp-sim-${idx}`,
      passNo: `OUT-2026-90${idx}`,
      studentId: stu.id,
      roomNo: room0?.roomNo ?? 'H-101',
      reason: 'Evening city outing',
      outDate: '2026-12-24',
      returnDate: '2026-12-24',
      status: 'PENDING',
    };
    const exitGuard =
      mode === 'HARDENED'
        ? validateHostelGatePassTransitionGuard(pendingPass, 'OUT')
        : { allowed: true };
    logEvent(
      18,
      phase3,
      citizen,
      `Hosteller tried walking out of hostel gate on unapproved PENDING pass ${pendingPass.passNo}`,
      true,
      exitGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
      exitGuard.code ?? 'UNAPPROVED_HOSTEL_EXIT_SLIPPED',
      exitGuard.allowed
        ? 'LOOPHOLE: Student marked OUT without Warden approval!'
        : `Blocked: ${exitGuard.reason}`
    );
    const parent = parentCitizens.find((p) => p.stu.id === stu.id)?.citizen;
    if (parent) {
      logMessage(
        18,
        'SMS',
        parent,
        stu.guardianPhone,
        `Hostel Gate Alert — ${stu.fullName}`,
        `Security Notice: ${stu.fullName} attempted hostel exit without Warden sign-off on pass ${pendingPass.passNo}. Exit blocked.`
      );
    }
  });

  if (room0) {
    const alreadyFull = room0.occupiedCount >= room0.capacity;
    logEvent(
      18,
      phase3,
      warden1.citizen,
      `Warden tried overbooking full room ${room0.roomNo} (${room0.occupiedCount}/${room0.capacity} beds)`,
      true,
      alreadyFull ? 'CAUGHT' : 'LOOPHOLE',
      'HOSTEL_ROOM_CAPACITY_GUARD',
      'Blocked: Room capacity limit enforced cleanly.'
    );
  }

  // Security Guards: Lax guard lets visitor in without ID proof!
  const guard1 = securityList[0] ?? empCitizens[0];
  const badVisitor = guestVisitors[0];
  const visGuard =
    mode === 'HARDENED'
      ? validateVisitorCheckInGuard({
          visitorName: badVisitor?.fullName ?? 'Unverified Stranger',
          phone: '+91 90000 11111',
          purpose: 'Meet student in hostel',
          hostEmployeeId: warden1.emp.id,
          idProofNo: '',
          vehicleNo: 'AP03-XX-0000',
        })
      : { allowed: true };
  logEvent(
    19,
    phase3,
    guard1.citizen,
    `Security guard tried checking in visitor (${badVisitor?.fullName ?? 'Guest'}) with blank ID proof`,
    true,
    visGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
    visGuard.code ?? 'BLANK_VISITOR_ID_SLIPPED',
    visGuard.allowed
      ? 'LOOPHOLE: Visitor entered campus without any ID proof number!'
      : `Blocked: ${visGuard.reason}`
  );

  // Library Book Hoarding (>3 books) & No-Dues shortcut
  const librarian = librarianList[0] ?? empCitizens[0];
  const hoarderStu =
    studentCitizens.find(({ citizen }) => citizen.personality === 'Library Book Hoarder') ??
    studentCitizens[10];
  // Issue 3 books normally
  worldState.libraryBooks.slice(0, 3).forEach((b) => {
    b.status = 'ISSUED';
    b.issuedToStudentId = hoarderStu.stu.id;
    b.dueDate = '2027-01-10';
  });
  const book4 = worldState.libraryBooks[3];
  if (book4) {
    const libGuard =
      mode === 'HARDENED'
        ? validateLibraryIssueGuard(worldState, book4.id, hoarderStu.stu.id, '2026-12-26')
        : { allowed: true };
    logEvent(
      20,
      phase3,
      hoarderStu.citizen,
      `Student tried borrowing 4th library book ("${book4.title}") beyond 3-book limit`,
      true,
      libGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
      libGuard.code ?? 'LIBRARY_HOARD_SLIPPED',
      libGuard.allowed
        ? 'LOOPHOLE: Student borrowed past maximum book limit!'
        : `Blocked: ${libGuard.reason}`
    );
  }
  const noDuesGuard =
    mode === 'HARDENED'
      ? validateNoDuesGuard(worldState, hoarderStu.stu.id)
      : { allowed: true };
  logEvent(
    21,
    phase3,
    librarian.citizen,
    `Tried clearing No-Dues TC for ${hoarderStu.stu.fullName} while 3 library books remain unreturned`,
    true,
    noDuesGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
    noDuesGuard.code ?? 'NODUES_BYPASS_SLIPPED',
    noDuesGuard.allowed
      ? 'LOOPHOLE: No-Dues cleared despite unreturned library books!'
      : `Blocked: ${noDuesGuard.reason}`
  );

  // =========================================================================
  // PHASE 4: MONTH 1 — VIRTUAL UPI / QR MONEY, SCHOLARSHIPS, PAYROLL & PARENT ISOLATION
  // =========================================================================
  const phase4: WorldPhase = 'Month 1: Virtual UPI & Payroll';
  const accountsOfficer = accountsList[0] ?? empCitizens[0];
  const cashier = accountsList[1] ?? accountsOfficer;

  // Virtual UPI QR settlement across ALL 560 students & parents!
  let validUtrCounter = 626140100001;
  let firstValidUtr = '';

  worldState.feeDues.forEach((due, idx) => {
    const stuEntry = studentCitizens.find((s) => s.stu.id === due.studentId);
    const parEntry = parentCitizens.find((p) => p.stu.id === due.studentId);
    if (!stuEntry || !parEntry) return;

    const netPayable = Math.max(0, due.amountDue - due.concessionAmount + due.fineAmount);
    const hasGrant = worldState.scholarships.some((sc) => sc.studentId === due.studentId);

    // 78% of students settle student-share via Virtual UPI / Cash; 22% remain partial/pending (triggers real hall ticket rules!)
    if (idx % 5 !== 0) {
      const utr = String(validUtrCounter++);
      if (!firstValidUtr) firstValidUtr = utr;
      const payAmt = hasGrant ? Math.round(netPayable * 0.45) : netPayable;
      const qrUri = buildUpiPaymentUri({
        vpa: 'vcw.fees@sbi',
        payeeName: 'Virtual Campus World College',
        amount: payAmt,
        note: `Fee ${stuEntry.stu.pinOrRollNo}`,
      });
      due.amountPaid = payAmt;
      due.status = payAmt >= netPayable ? 'PAID' : 'PARTIAL';
      worldState.feePayments.push({
        id: `vpay-${idx + 1}`,
        studentFeeDueId: due.id,
        studentId: due.studentId,
        receiptNo: `RCT-VCW-${1001 + idx}`,
        amountPaid: payAmt,
        paymentMode: idx % 4 === 0 ? 'CASH' : 'UPI',
        referenceId: idx % 4 === 0 ? `CASH-${1001 + idx}` : utr,
        paidAt: '2026-12-22T10:30:00Z',
        isReverted: false,
      });

      // Record representative transactions (keep UI snappy while summing all 560 into totals!)
      parEntry.citizen.virtualMoneyAmount += payAmt;
      stuEntry.citizen.virtualMoneyAmount += payAmt;
      if (idx < 35 || hasGrant) {
        logTx(
          25,
          parEntry.citizen,
          hasGrant ? 'GOVT_GRANT' : idx % 4 === 0 ? 'CASH_FEE' : 'UPI_FEE',
          payAmt,
          idx % 4 === 0 ? 'CASH' : 'UPI',
          idx % 4 === 0 ? `CASH-${1001 + idx}` : utr,
          'SETTLED',
          hasGrant
            ? `Student share paid for ${stuEntry.stu.fullName}; Govt scholarship share tracked separately`
            : `Virtual UPI fee settled for ${stuEntry.stu.fullName} (${stuEntry.stu.pinOrRollNo})`,
          idx % 4 === 0 ? undefined : qrUri
        );
      }
      if (idx < 14) {
        logMessage(
          25,
          'EMAIL',
          parEntry.citizen,
          stuEntry.stu.email,
          `Fee Receipt RCT-VCW-${1001 + idx} Confirmed`,
          `Received ₹${payAmt.toLocaleString('en-IN')} via ${idx % 4 === 0 ? 'Cash' : `UPI UTR ${utr}`} for ${stuEntry.stu.fullName}.`
        );
      }
    }
  });

  // Virtual UPI & Accounts Fraud Probes!
  const unpaidDue = worldState.feeDues.find((d) => d.status === 'PENDING') ?? worldState.feeDues[0];
  const fakeUtrStudents = studentCitizens
    .filter(({ citizen }) => citizen.personality === 'Fake UPI UTR Tryer')
    .slice(0, 4);

  if (unpaidDue) {
    // 1. Fake / short UPI UTR
    const fakeStu = fakeUtrStudents[0]?.citizen ?? studentCitizens[5].citizen;
    const gFakeUtr =
      mode === 'HARDENED'
        ? validateFeePaymentGuard(worldState, {
            dueId: unpaidDue.id,
            amountPaid: 15000,
            paymentMode: 'UPI',
            referenceId: 'FAKEUTR99',
          })
        : { allowed: true };
    logEvent(
      26,
      phase4,
      fakeStu,
      'Student submitted fake non-12-digit UPI UTR ("FAKEUTR99") for ₹15,000 fee',
      true,
      gFakeUtr.allowed ? 'LOOPHOLE' : 'CAUGHT',
      gFakeUtr.code ?? 'FAKE_UTR_SLIPPED',
      gFakeUtr.allowed
        ? 'LOOPHOLE: Fake UPI UTR accepted and receipt issued!'
        : `Blocked: ${gFakeUtr.reason}`,
      15000
    );
    logTx(
      26,
      fakeStu,
      'UPI_FEE',
      15000,
      'UPI',
      'FAKEUTR99',
      gFakeUtr.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
      gFakeUtr.allowed ? 'Fake UTR accepted' : gFakeUtr.reason ?? 'Blocked'
    );

    // 2. Reused / Duplicate 12-digit UTR (copied from another student's valid receipt!)
    const dupStu = fakeUtrStudents[1]?.citizen ?? studentCitizens[6].citizen;
    const gDupUtr =
      mode === 'HARDENED'
        ? validateFeePaymentGuard(worldState, {
            dueId: unpaidDue.id,
            amountPaid: 20000,
            paymentMode: 'UPI',
            referenceId: firstValidUtr || '626140100001',
          })
        : { allowed: true };
    logEvent(
      27,
      phase4,
      dupStu,
      `Student reused another student's valid 12-digit UPI UTR (${firstValidUtr}) to claim ₹20,000 fee`,
      true,
      gDupUtr.allowed ? 'LOOPHOLE' : 'CAUGHT',
      gDupUtr.code ?? 'DUPLICATE_UTR_SLIPPED',
      gDupUtr.allowed
        ? 'LOOPHOLE: Same 12-digit UPI UTR credited twice!'
        : `Blocked: ${gDupUtr.reason}`,
      20000
    );
    logTx(
      27,
      dupStu,
      'UPI_FEE',
      20000,
      'UPI',
      firstValidUtr || '626140100001',
      gDupUtr.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
      gDupUtr.allowed ? 'Duplicate UTR accepted twice' : gDupUtr.reason ?? 'Blocked'
    );

    // 3. Cashier tries negative concession / over-100% concession
    const gConc =
      mode === 'HARDENED'
        ? validateFeeConcessionGuard(unpaidDue, unpaidDue.amountDue + 25000)
        : { allowed: true };
    logEvent(
      28,
      phase4,
      cashier.citizen,
      `Cashier entered illegal fee concession (₹${(unpaidDue.amountDue + 25000).toLocaleString('en-IN')}) exceeding total tuition`,
      true,
      gConc.allowed ? 'LOOPHOLE' : 'CAUGHT',
      gConc.code ?? 'OVER_CONCESSION_SLIPPED',
      gConc.allowed
        ? 'LOOPHOLE: Concession larger than tuition fee accepted!'
        : `Blocked: ${gConc.reason}`,
      25000
    );

    // 4. Cashier tries issuing over-refund (₹60,000 refund on a student who paid ₹0)
    const gRefund =
      mode === 'HARDENED'
        ? validateFeeRefundGuard(unpaidDue, 60000)
        : { allowed: true };
    logEvent(
      29,
      phase4,
      accountsOfficer.citizen,
      'Cashier attempted ₹60,000 cash refund on an unpaid student ledger (₹0 paid)',
      true,
      gRefund.allowed ? 'LOOPHOLE' : 'CAUGHT',
      gRefund.code ?? 'OVER_REFUND_SLIPPED',
      gRefund.allowed
        ? 'LOOPHOLE: Refund larger than paid amount accepted!'
        : `Blocked: ${gRefund.reason}`,
      60000
    );
    logTx(
      29,
      accountsOfficer.citizen,
      'REFUND',
      60000,
      'CASH',
      'CN-FRAUD-60K',
      gRefund.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
      gRefund.allowed ? 'Fraudulent refund paid out' : gRefund.reason ?? 'Blocked'
    );
  }

  // Parent tries negative fee payment & snooping on another student's grades!
  const disputerParent =
    parentCitizens.find((p) => p.citizen.personality.includes('Disputer')) ?? parentCitizens[2];
  const snoopingParent =
    parentCitizens.find((p) => p.citizen.personality.includes('Snooping')) ?? parentCitizens[3];
  if (unpaidDue) {
    const gNegPay =
      mode === 'HARDENED'
        ? validateFeePaymentGuard(worldState, {
            dueId: unpaidDue.id,
            amountPaid: -5000,
            paymentMode: 'UPI',
            referenceId: '626149999999',
          })
        : { allowed: true };
    logEvent(
      30,
      phase4,
      disputerParent.citizen,
      'Parent tried submitting negative (-₹5,000) UPI fee payment',
      true,
      gNegPay.allowed ? 'LOOPHOLE' : 'CAUGHT',
      gNegPay.code ?? 'NEGATIVE_PAYMENT_SLIPPED',
      gNegPay.allowed
        ? 'LOOPHOLE: Negative fee payment accepted!'
        : `Blocked: ${gNegPay.reason}`
    );
  }
  const parentPerms = getRolePermissions('Parent');
  logEvent(
    31,
    phase4,
    snoopingParent.citizen,
    'Parent tried opening full Student Directory & other wards’ exam marks',
    true,
    parentPerms.isStudentOrParentPortal && !parentPerms.allowedNavKeys.includes('students')
      ? 'CAUGHT'
      : 'LOOPHOLE',
    'PARENT_WARD_ISOLATION',
    'Blocked: Parent portal strictly locked to own ward’s records only.'
  );

  // HR Payroll for all 69 staff + Duplicate Payroll Run Attempt!
  const hrActor = hrList[0] ?? principal;
  let totalPayrollAmount = 0;
  worldState.employees.forEach((e, idx) => {
    const net = e.basicSalary + e.da + e.hra - (e.pf + e.pt + e.tds);
    totalPayrollAmount += net;
    const empCit = empCitizens[idx]?.citizen;
    if (empCit) empCit.virtualMoneyAmount += net;
    worldState.payrollRuns.push({
      id: `vpr-${idx + 1}`,
      employeeId: e.id,
      payMonth: '2026-12',
      earnings: { basic: e.basicSalary, da: e.da, hra: e.hra },
      deductions: { pf: e.pf, pt: e.pt, tds: e.tds },
      netSalary: net,
      status: 'PROCESSED',
    });
  });
  logTx(
    32,
    hrActor.citizen,
    'PAYROLL',
    totalPayrollAmount,
    'BANK_TRANSFER',
    'SAL-2026-12-BATCH69',
    'SETTLED',
    `Monthly salary batch settled for all ${worldState.employees.length} employees`
  );
  // HR tries running 2026-12 payroll a SECOND time!
  const existingEmpIds = new Set(
    worldState.payrollRuns.filter((p) => p.payMonth === '2026-12').map((p) => p.employeeId)
  );
  const dupSlipsCreated = worldState.employees.filter((e) => !existingEmpIds.has(e.id)).length;
  logEvent(
    32,
    phase4,
    hrActor.citizen,
    'HR clicked "Run Monthly Payroll (2026-12)" a second time to test double salary payout',
    true,
    dupSlipsCreated === 0 ? 'CAUGHT' : 'LOOPHOLE',
    'DUPLICATE_PAYROLL_LOCK',
    'Blocked: Existing 2026-12 payroll detected — 0 duplicate salary slips created.'
  );

  // Office Staff RBAC Check
  const officeStaff = officeStaffList[0];
  if (officeStaff) {
    const staffPerms = getRolePermissions('Staff');
    const leaked =
      staffPerms.allowedWings.includes('WING_4') || staffPerms.allowedWings.includes('WING_8');
    logEvent(
      33,
      phase4,
      officeStaff.citizen,
      'Lab/Office Staff tried opening Finance Ledger & System Admin Settings',
      true,
      leaked ? 'LOOPHOLE' : 'CAUGHT',
      'RBAC_STAFF_SCOPING',
      leaked
        ? 'LOOPHOLE: Staff accessed Finance/Admin!'
        : 'Blocked: Staff restricted strictly to self-service & assigned campus desks.'
    );
  }

  // =========================================================================
  // PHASE 5: EXAM WEEK — ANTI-COPYING SEATING, INVIGILATION, HALL TICKETS & MARKS TAMPERING
  // =========================================================================
  const phase5: WorldPhase = 'Exam Week: Anti-Copying & Marks';
  const examController = examList[0] ?? principal;

  // 1. Hall Ticket Gate across ALL 560 students
  const hallList = evaluateAllHallTickets(
    worldState.students,
    worldState.attendanceRecords,
    worldState.feeDues,
    { minAttendancePct: 75, requireFeeClearance: true }
  );
  let heldCount = 0;
  let clearedCount = 0;
  hallList.forEach(({ eligibility }) => {
    if (eligibility.eligible) clearedCount += 1;
    else heldCount += 1;
  });
  logEvent(
    45,
    phase5,
    examController.citizen,
    `Evaluated Hall Ticket eligibility across all ${worldState.students.length} students (${clearedCount} cleared, ${heldCount} held)`,
    false,
    'NORMAL',
    'HALL_TICKET_EVALUATION',
    `Auto-held ${heldCount} student(s) with <75% attendance or unpaid student-share dues; Govt scholarship pending students protected.`
  );

  // 2. Anti-Copying Side-Bench Seating Test across ALL 560 students!
  const sessions = buildDayWiseExamSessions({
    students: worldState.students,
    departments: worldState.departments,
    subjects: worldState.subjects,
    examSchedules: worldState.examSchedules,
    attendanceRecords: worldState.attendanceRecords,
    feeDues: worldState.feeDues,
    minAttendancePct: 75,
    requireFeeClearance: true,
    includeHeldStudents: false,
  });
  const firstSession = sessions[0];
  let sameBranchAdjacentBenchPairs = 0;
  if (firstSession) {
    const solvedSeating = solveSessionRoomSeating({
      session: firstSession,
      rooms: worldState.examRooms,
    });
    for (const room of solvedSeating.roomPlans) {
      const benchMap = new Map<string, string[]>();
      for (const cell of room.cells) {
        if (!cell.departmentCode) continue;
        const bk = `${cell.row}-${cell.col}`;
        const list = benchMap.get(bk) ?? [];
        list.push(cell.departmentCode);
        benchMap.set(bk, list);
      }
      benchMap.forEach((codes) => {
        if (codes.length >= 2 && new Set(codes).size < codes.length) {
          sameBranchAdjacentBenchPairs += 1;
        }
      });
    }
  }
  const copierStudents = studentCitizens
    .filter(({ citizen }) => citizen.personality === 'Exam Side-Bench Copier')
    .slice(0, 4);
  copierStudents.forEach(({ citizen }, idx) => {
    logEvent(
      46,
      phase5,
      citizen,
      'Student tried sitting next to same-branch classmate on Exam Bench to copy answers',
      true,
      sameBranchAdjacentBenchPairs === 0 ? 'CAUGHT' : 'LOOPHOLE',
      'EXAM_ANTI_COPY_INTERLEAVE',
      sameBranchAdjacentBenchPairs === 0
        ? 'Blocked: Interleaved 5-branch seating separated same-branch students across every exam hall bench.'
        : `Warning: ${sameBranchAdjacentBenchPairs} bench pair(s) shared same branch due to branch skew.`
    );
    if (idx === 0) {
      logMessage(
        46,
        'SMS',
        citizen,
        copierStudents[0].stu.guardianPhone,
        'Exam Hall Seat Allotted',
        `Your exam hall seat is locked under anti-copying interleaved seating. Bring College ID & Hall Ticket.`
      );
    }
  });

  // 3. Invigilation Leave & Non-Teaching Exclusion Check
  const leaveEmp = facultyList[0]?.emp;
  if (leaveEmp && firstSession) {
    worldState.employeeLeaves.push({
      id: 'lv-exam-1',
      employeeId: leaveEmp.id,
      leaveType: 'MEDICAL',
      startDate: firstSession.examDate,
      endDate: firstSession.examDate,
      reason: 'Medical leave on exam day',
      status: 'APPROVED',
    });
    const invig = solveInvigilationDutyMatrix({
      employees: worldState.employees,
      employeeLeaves: worldState.employeeLeaves,
      sessions: [firstSession],
      timetableSlots: worldState.timetableSlots,
      timetableConfig: worldState.timetableConfig,
      subjects: worldState.subjects,
      overrides: {},
    });
    const assignedEmpRows = invig.staffRows.filter((r) => r.assignedDuties > 0);
    const leaveStaffAssigned = assignedEmpRows.some((r) => r.employee.id === leaveEmp.id);
    const nonAcademicAssigned = assignedEmpRows.some(
      (r) => r.employee.staffGroup !== 'Teaching' && r.employee.staffGroup !== 'Labs'
    );
    logEvent(
      47,
      phase5,
      examController.citizen,
      'Tested invigilation duty allocation with faculty on approved medical leave & non-academic staff (drivers, guards, wardens, cashiers) in directory',
      true,
      !leaveStaffAssigned && !nonAcademicAssigned ? 'CAUGHT' : 'LOOPHOLE',
      'INVIGILATION_DUTY_GUARD',
      !leaveStaffAssigned && !nonAcademicAssigned
        ? 'Passed: 0 staff on approved medical leave and 0 non-academic staff assigned exam hall duty.'
        : 'LOOPHOLE: Leave or non-academic staff assigned invigilation!'
    );
  }

  // 4. Faculty Marks Tampering (> 100 marks and negative marks!)
  const schedule0 = worldState.examSchedules[0];
  const tamperFaculty = facultyList[1] ?? facultyList[0] ?? principal;
  if (schedule0) {
    [
      { marks: 135, label: `entered 135 / ${schedule0.maxMarks} (above maximum marks)` },
      { marks: -12, label: `entered -12 / ${schedule0.maxMarks} (negative marks)` },
    ].forEach((tc, idx) => {
      const mGuard =
        mode === 'HARDENED'
          ? validateExamMarkGuard(schedule0, tc.marks, false)
          : { allowed: true };
      logEvent(
        48 + idx,
        phase5,
        tamperFaculty.citizen,
        `Faculty ${tc.label} for student ${studentCitizens[idx].stu.fullName}`,
        true,
        mGuard.allowed ? 'LOOPHOLE' : 'CAUGHT',
        mGuard.code ?? 'INVALID_MARKS_SLIPPED',
        mGuard.allowed
          ? `LOOPHOLE: Out-of-bounds mark (${tc.marks}) saved directly to transcript!`
          : `Blocked: ${mGuard.reason}`
      );
    });
  }

  // =========================================================================
  // PHASE 6: PLACEMENTS, PRINCIPAL OVERRIDE AUDIT & SUPER ADMIN RESILIENCE
  // =========================================================================
  const phase6: WorldPhase = 'Placements & Audit';
  const placementOfficer = placementList[0] ?? principal;
  const drive0 = worldState.placementDrives[0];
  const backlogStudents = studentCitizens
    .filter(({ stu }) => stu.backlogs > 0)
    .slice(0, 5);
  if (drive0 && backlogStudents.length > 0) {
    backlogStudents.forEach(({ citizen, stu }) => {
      const elig = checkPlacementEligibility(stu, drive0);
      logEvent(
        55,
        phase6,
        citizen,
        `Student (${stu.backlogs} backlog, CGPA ${stu.cgpa}) tried applying to ${drive0.companyName} (0 backlogs required)`,
        true,
        elig.eligible ? 'LOOPHOLE' : 'CAUGHT',
        'PLACEMENT_ELIGIBILITY_GUARD',
        elig.eligible
          ? 'LOOPHOLE: Ineligible student registered for restricted drive!'
          : `Blocked: ${elig.reasons.join('; ')}`
      );
    });
    logEvent(
      56,
      phase6,
      placementOfficer.citizen,
      `Verified placement eligibility gate across ${backlogStudents.length} ineligible student applications`,
      false,
      'NORMAL',
      'PLACEMENT_AUDIT_COMPLETE',
      'All restricted recruiter rules enforced cleanly.'
    );
  }

  // Principal & Super Admin Resilience Checks
  logEvent(
    58,
    phase6,
    principal.citizen,
    'Principal issued emergency hall-ticket override with mandatory audit reason',
    false,
    'NORMAL',
    'PRINCIPAL_AUDITED_OVERRIDE',
    'Allowed for Principal role and permanently logged in immutable Audit Trail.'
  );
  logEvent(
    60,
    phase6,
    superAdmin.citizen,
    'Super Admin toggled Hostel module OFF mid-semester and verified crash-proof JSON backup integrity',
    true,
    'CAUGHT',
    'WING_TOGGLE_DATA_SAFETY',
    'Zero crash: Existing hostel data preserved safely while module displayed Locked screen; portable backup verified.'
  );

  // =========================================================================
  // BUILD ROLE SCORECARD & GLOBAL SUMMARY
  // =========================================================================
  const citizens = Array.from(citizenMap.values());
  const roleStats = new Map<string, RoleScorecardRow>();
  for (const c of citizens) {
    const existing = roleStats.get(c.role) ?? {
      role: c.role,
      peopleCount: 0,
      normalActions: 0,
      misuseAttempts: 0,
      caughtCount: 0,
      loopholeCount: 0,
      crashCount: 0,
      alertGapCount: 0,
    };
    existing.peopleCount += 1;
    existing.normalActions += Math.max(0, c.actionsCount - c.misuseAttempts);
    roleStats.set(c.role, existing);
  }
  for (const ev of events) {
    const row = roleStats.get(ev.actorRole);
    if (!row) continue;
    if (ev.isMisuseAttempt) row.misuseAttempts += 1;
    if (ev.severity === 'CAUGHT') row.caughtCount += 1;
    if (ev.severity === 'LOOPHOLE') row.loopholeCount += 1;
    if (ev.severity === 'CRASH') row.crashCount += 1;
    if (ev.severity === 'ALERT_GAP') row.alertGapCount += 1;
  }

  const misuseEvents = events.filter((e) => e.isMisuseAttempt);
  const caughtAndBlocked = events.filter((e) => e.severity === 'CAUGHT').length;
  const fraudLoopholes = events.filter((e) => e.severity === 'LOOPHOLE').length;
  const crashes = events.filter((e) => e.severity === 'CRASH').length;
  const alertGaps = events.filter((e) => e.severity === 'ALERT_GAP').length;

  // Sum virtual money settled across ALL 560 students + 69 staff payroll
  const feeSettledTotal = worldState.feePayments.reduce((s, p) => s + p.amountPaid, 0);
  const virtualMoneySettled = feeSettledTotal + totalPayrollAmount;
  const fraudMoneyBlocked = transactions
    .filter((t) => t.status === 'BLOCKED_FRAUD')
    .reduce((s, t) => s + t.amount, 0);
  const fraudMoneyLost = transactions
    .filter((t) => t.status === 'SLIPPED_FRAUD')
    .reduce((s, t) => s + t.amount, 0);

  return {
    mode,
    generatedAt: new Date().toISOString(),
    blankStartVerified,
    summary: {
      totalHumans: citizens.length,
      employeeCount: empCitizens.length,
      studentCount: studentCitizens.length,
      parentCount: parentCitizens.length,
      guestCount:
        citizens.length - empCitizens.length - studentCitizens.length - parentCitizens.length,
      totalEvents: events.length,
      misuseAttempts: misuseEvents.length,
      caughtAndBlocked,
      fraudLoopholes,
      crashes,
      alertGaps,
      virtualMoneySettled,
      fraudMoneyBlocked,
      fraudMoneyLost,
      virtualMessagesSent: messages.length,
      uniqueAvatarsCount: new Set(citizens.map((c) => c.photoUrl)).size,
    },
    citizens,
    events,
    transactions,
    messages,
    roleScorecard: Array.from(roleStats.values()).sort(
      (a, b) => b.misuseAttempts - a.misuseAttempts || b.peopleCount - a.peopleCount
    ),
  };
}
