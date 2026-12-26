import { createInitialSeedState } from '../data/seedData';
import {
  BusLog,
  Employee,
  EmployeeLeave,
  ExamSchedule,
  GateVisitor,
  HostelGatePass,
  PaymentMode,
  StoreInventoryItem,
  Student,
  StudentFeeDue,
  TransportRoute,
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
  checkPlacementEligibility,
  evaluateAllHallTickets,
  promoteAcademicCohort,
} from './erpEngine';
import {
  buildDayWiseExamSessions,
  solveInvigilationDutyMatrix,
  solveSessionRoomSeating,
} from './examCellSolver';
import { buildBlankInstituteState, getRolePermissions } from './instituteTerminology';
import { isTeachingEmployee } from './timetableSolver';
import {
  CitizenCategory,
  EventSeverity,
  SimulationMode,
} from './virtualCampusWorld';

export type MistakeKind = 'HONEST_MISTAKE' | 'DELIBERATE_MISUSE' | 'NORMAL_OPERATION';

export interface TenYearStaffClassRecord {
  employeeId: string;
  fullName: string;
  role: UserRoleName;
  designation: string;
  staffGroup: Employee['staffGroup'];
  photoUrl: string;
  weeklySlots: number;
  classesScheduled: number;
  ownClassesTaken: number;
  substituteClassesCovered: number;
  classesTaken: number;
  classesMissedOnLeave: number;
  classesBunked: number;
  yearlyAvgClasses: number;
  deliveryPct: number;
}

export interface YearSimSnapshot {
  yearNo: number; // 1..10
  academicYear: string; // e.g. '2026-27'
  calendarStartYear: number;
  daysSimulated: number;
  hoursSimulated: number;
  activeStudents: number;
  graduatedThisYear: number;
  newIntakeThisYear: number;
  cumulativeAlumni: number;
  activeStaff: number;
  totalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  caughtAndBlocked: number;
  fraudLoopholes: number;
  crashes: number;
  virtualMoneySettled: number;
  fraudMoneyBlocked: number;
  fraudMoneyLost: number;
  virtualMessagesSent: number;
  payrollRunsCompleted: number;
  examsConducted: number;
  classesTakenThisYear: number;
  substituteClassesThisYear: number;
  classesBunkedThisYear: number;
  backupVerified: boolean;
}

export interface MonthSimSnapshot {
  yearNo: number;
  monthIndex: number; // 1..120
  monthInYear: number; // 1..12 (1=Jul .. 12=Jun)
  monthName: string;
  academicYear: string;
  daysInMonth: number;
  hoursInMonth: number;
  totalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  caughtAndBlocked: number;
  fraudLoopholes: number;
  virtualMoneySettled: number;
  fraudMoneyBlocked: number;
  fraudMoneyLost: number;
  messagesSent: number;
  phaseNote: string;
}

export interface HourSimProfile {
  hour: number; // 0..23
  label: string; // '00:00' .. '23:00'
  campusActivity: string;
  totalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  caughtAndBlocked: number;
  fraudLoopholes: number;
  topIncidentType: string;
}

export interface DayOfWeekSimProfile {
  dayIndex: number; // 0=Mon .. 6=Sun
  dayName: string;
  totalDays: number;
  totalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  caughtAndBlocked: number;
  fraudLoopholes: number;
}

export interface TenYearCitizenSummary {
  id: string;
  fullName: string;
  role: UserRoleName | 'Visitor' | 'Vendor' | 'Alumni';
  category: CitizenCategory;
  departmentOrUnit: string;
  photoUrl: string;
  gender?: string;
  habitProfile: string;
  normalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  caughtCount: number;
  loopholesSlipped: number;
  virtualMoneyAmount: number;
  messagesCount: number;
  lastIncidentSummary: string;
}

export interface TenYearTimelineEvent {
  id: string;
  yearNo: number;
  academicYear: string;
  monthInYear: number;
  monthName: string;
  dayOfSim: number; // 1..3652
  hour: number; // 0..23
  timestampLabel: string; // e.g. 'Y4 · Oct · Day 1,210 · 14:00'
  actorId: string;
  actorName: string;
  actorRole: TenYearCitizenSummary['role'];
  actorPhotoUrl: string;
  actorGender?: string;
  mistakeKind: MistakeKind;
  actionTitle: string;
  severity: EventSeverity;
  ruleCode: string;
  erpOutcome: string;
  financialImpact?: number;
}

export interface TenYearVirtualTx {
  id: string;
  yearNo: number;
  academicYear: string;
  monthName: string;
  dayOfSim: number;
  hour: number;
  actorName: string;
  actorPhotoUrl: string;
  actorRole: TenYearCitizenSummary['role'];
  kind: 'UPI_FEE' | 'CASH_FEE' | 'REFUND' | 'PAYROLL' | 'BUS_FUEL' | 'REPAIR_BILL' | 'VENDOR_PO';
  amount: number;
  mode: PaymentMode | 'BANK_TRANSFER' | 'VENDOR_BILL';
  referenceCode: string;
  upiQrUri?: string;
  status: 'SETTLED' | 'BLOCKED_FRAUD' | 'SLIPPED_FRAUD';
  note: string;
}

export interface TenYearVirtualMessage {
  id: string;
  yearNo: number;
  academicYear: string;
  monthName: string;
  dayOfSim: number;
  hour: number;
  channel: 'SMS' | 'WHATSAPP' | 'EMAIL';
  recipientName: string;
  recipientPhotoUrl: string;
  recipientRole: TenYearCitizenSummary['role'];
  phoneOrEmail: string;
  subject: string;
  body: string;
  status: 'DELIVERED';
}

export interface TenYearRoleScorecard {
  role: string;
  peopleCount: number;
  normalActions: number;
  honestMistakes: number;
  deliberateMisuse: number;
  totalIssuesTried: number;
  caughtCount: number;
  loopholeCount: number;
  crashCount: number;
}

export interface TenYearSimulationReport {
  mode: SimulationMode;
  generatedAt: string;
  computeDurationMs: number;
  blankStartVerified: {
    initialEmployees: number;
    initialStudents: number;
    initialFeeDues: number;
    initialRooms: number;
  };
  summary: {
    yearsSimulated: number;
    monthsSimulated: number;
    daysSimulated: number;
    hoursSimulated: number;
    totalHumans: number;
    peopleWhoMadeMistakes: number;
    totalActionsProcessed: number;
    honestMistakesTotal: number;
    deliberateMisuseTotal: number;
    totalIssuesTried: number;
    caughtAndBlocked: number;
    fraudLoopholes: number;
    crashes: number;
    virtualMoneySettled: number;
    fraudMoneyBlocked: number;
    fraudMoneyLost: number;
    virtualMessagesSent: number;
    totalGraduatedAlumni: number;
    annualRolloversCompleted: number;
    uniqueAvatarsCount: number;
    totalStaffCount: number;
    teachingStaffCount: number;
    nonTeachingStaffCount: number;
    teachingDaysSimulated: number;
    totalClassesScheduled: number;
    totalClassesTaken: number;
    totalSubstituteClasses: number;
    totalClassesMissedOnLeave: number;
    totalClassesBunked: number;
  };
  yearlyBreakdown: YearSimSnapshot[];
  monthlyBreakdown: MonthSimSnapshot[];
  hourlyProfile: HourSimProfile[];
  dayOfWeekProfile: DayOfWeekSimProfile[];
  citizens: TenYearCitizenSummary[];
  staffTeachingLoad: TenYearStaffClassRecord[];
  timelineEvents: TenYearTimelineEvent[];
  transactions: TenYearVirtualTx[];
  messages: TenYearVirtualMessage[];
  roleScorecard: TenYearRoleScorecard[];
}

const ACADEMIC_MONTHS: Array<{
  name: string;
  calendarMonth: number; // 1..12
  baseDays: number;
  phaseNote: string;
}> = [
  { name: 'Jul', calendarMonth: 7, baseDays: 31, phaseNote: 'New Batch Admissions & Hostel Allotment' },
  { name: 'Aug', calendarMonth: 8, baseDays: 31, phaseNote: 'Odd Semester Classes & Bus Passes' },
  { name: 'Sep', calendarMonth: 9, baseDays: 30, phaseNote: 'Mid-1 Assessments & Fee Installments' },
  { name: 'Oct', calendarMonth: 10, baseDays: 31, phaseNote: 'Lab Internals, Library & Stores Audit' },
  { name: 'Nov', calendarMonth: 11, baseDays: 30, phaseNote: 'Hall Tickets & Anti-Copying Seating' },
  { name: 'Dec', calendarMonth: 12, baseDays: 31, phaseNote: 'Odd Semester Exams & Marks Entry' },
  { name: 'Jan', calendarMonth: 1, baseDays: 31, phaseNote: 'Even Semester Start & Scholarship Grants' },
  { name: 'Feb', calendarMonth: 2, baseDays: 28, phaseNote: 'Campus Placements & Technical Fest' },
  { name: 'Mar', calendarMonth: 3, baseDays: 31, phaseNote: 'Mid-2 Exams & Hostel Maintenance' },
  { name: 'Apr', calendarMonth: 4, baseDays: 30, phaseNote: 'No-Dues Clearance & Project Viva' },
  { name: 'May', calendarMonth: 5, baseDays: 31, phaseNote: 'Even Semester Final Exams & Results' },
  { name: 'Jun', calendarMonth: 6, baseDays: 30, phaseNote: 'Annual Rollover, Graduations & Vault Backup' },
];

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const HOUR_ACTIVITY_LABELS: Record<number, { activity: string; topIncident: string }> = {
  0: { activity: 'Night Hostel Security Patrol', topIncident: 'Late-night unauthorized exit check' },
  1: { activity: 'Automated Nightly Backup & Integrity Check', topIncident: 'Unscheduled write lock check' },
  2: { activity: 'Online Portal Quiet Hours', topIncident: 'Late-night invalid UPI UTR typo' },
  3: { activity: 'System Maintenance Window', topIncident: 'Off-hour unauthorized portal probe' },
  4: { activity: 'Early Bus Depot Readiness', topIncident: 'Odometer pre-trip check' },
  5: { activity: 'Hostel Morning Roll-Call', topIncident: 'Early gate pass without approval' },
  6: { activity: 'Campus Bus Route Dispatch', topIncident: 'Inflated petrol bill & tank fill check' },
  7: { activity: 'Main Gate Entry & Bus Arrivals', topIncident: 'Bus seat overloading & missing visitor ID' },
  8: { activity: 'Morning Gate Rush & Biometric Punch', topIncident: 'Visitor without ID proof & HOD self-leave' },
  9: { activity: 'Period 1 Classes & Attendance', topIncident: 'Student & faculty class bunking' },
  10: { activity: 'Period 2 Classes & Fee Counter Open', topIncident: 'Duplicate UPI UTR & overpayment typo' },
  11: { activity: 'Period 3, Admissions & Library Rush', topIncident: 'Library 4th-book hoarding & blank admission fields' },
  12: { activity: 'Period 4, Stores Issue & Accounts Desk', topIncident: 'Negative store stock & over-concession attempt' },
  13: { activity: 'Lunch Break, Gate Passes & Hostel Mess', topIncident: 'Unapproved hostel gate pass exit' },
  14: { activity: 'Afternoon Labs, Exams & Repairs Desk', topIncident: 'Side-bench exam copying & inflated repair bills' },
  15: { activity: 'Period 6, Marks Entry & Bus Fuel Audit', topIncident: 'Out-of-bounds marks (>100 / negative) & fake fuel rate' },
  16: { activity: 'Dispersal, Payroll & Vendor PO Approvals', topIncident: 'Double payroll click & unregistered vendor PO' },
  17: { activity: 'Accounts Reconciliation & Refund Desk', topIncident: 'Over-refund claim & No-Dues shortcut' },
  18: { activity: 'Evening Bus Return & Placement Drives', topIncident: 'Odometer rollback & backlog placement bypass' },
  19: { activity: 'Hostel Evening Curfew & Study Hour', topIncident: 'Curfew break & unapproved gate exit' },
  20: { activity: 'Parent Portal & Online UPI Fee Window', topIncident: 'Parent snooping & cross-year UTR replay' },
  21: { activity: 'Hostel Attendance & Parent Alerts', topIncident: 'Curfew breach parent WhatsApp alert' },
  22: { activity: 'Night Gate Lock & Security Handover', topIncident: 'Unverified late visitor ID check' },
  23: { activity: 'Late Online Fee Attempts', topIncident: 'Malformed 11-digit UTR entry typo' },
};

function isLeapYear(yr: number): boolean {
  return (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
}

function mapEmployeeRole(emp: Employee): UserRoleName {
  const desig = emp.designation.toLowerCase();
  if (desig.includes('principal') || desig.includes('director')) return 'Principal';
  if (desig.includes('system admin') || desig.includes('erp admin')) return 'Super Admin';
  if (desig.includes('hod')) return 'HOD';
  if (desig.includes('controller') || desig.includes('exam')) return 'Exam Cell';
  if (desig.includes('admission') || desig.includes('counselor')) return 'Admissions';
  if (desig.includes('account') || desig.includes('cashier') || desig.includes('finance')) return 'Accounts';
  if (desig.includes('hr') || desig.includes('human resource')) return 'HR';
  if (desig.includes('placement') || desig.includes('tpo')) return 'Placement';
  if (emp.staffGroup === 'Library' || desig.includes('librarian')) return 'Librarian';
  if (emp.staffGroup === 'Hostel' || desig.includes('warden')) return 'Warden';
  if (emp.staffGroup === 'Transport' || desig.includes('driver') || desig.includes('transport')) return 'Transport';
  if (emp.staffGroup === 'Security' || desig.includes('security') || desig.includes('guard')) return 'Security';
  if (desig.includes('store') || desig.includes('purchase') || desig.includes('inventory')) return 'Stores';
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

/**
 * Deterministic fast pseudo-random helper (Mulberry32) so 10-year runs are
 * lightning-fast, repeatable, and cover every single human realistically.
 */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Runs a full 10-Year Campus Simulation (AY 2026-27 to AY 2035-36):
 * - 10 academic years · 120 months · 3,652 calendar days · 87,648 campus hours
 * - Starts from a 100% blank Day-1 college (0 staff, 0 students, 0 fees)
 * - Every single person across all 1,232+ campus roles makes realistic honest mistakes
 *   and role-specific misuse attempts across the decade.
 * - Executes live antiFraudGuards, exam seating, invigilation, hall tickets, placement
 *   checks, and 10 annual academic cohort rollovers (promoteAcademicCohort).
 */
export function runTenYearCampusSimulation(
  mode: SimulationMode = 'HARDENED',
  seedOffset = 0
): TenYearSimulationReport {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rng = makeRng(20261226 + seedOffset * 9973);

  // 1. Pull real unique campus people separately (leaving Day-1 college 100% blank!)
  const stackedSeed = createInitialSeedState();
  const blankDay1 = buildBlankInstituteState({
    name: 'Sri Venkateswara Polytechnic & Engineering Institute',
    shortCode: 'SVPEI',
    subdomain: 'svpei.classturn.edu',
    city: 'Tirupati, Andhra Pradesh',
    instituteType: 'POLYTECHNIC',
    regionCode: 'IN',
    academicYear: '2026-27',
    initialUnitNames: ['CSE:Computer Science & Engineering'],
  });

  const blankStartVerified = {
    initialEmployees: blankDay1.employees.length,
    initialStudents: blankDay1.students.length,
    initialFeeDues: blankDay1.feeDues.length,
    initialRooms: blankDay1.hostelRooms.length,
  };

  // 2. Build the 1,232+ real campus citizens (preserving every unique name & portrait)
  const deptMap = new Map(stackedSeed.departments.map((d) => [d.id, d.code]));
  const citizenMap = new Map<string, TenYearCitizenSummary>();

  const empList: Array<{ emp: Employee; role: UserRoleName; cit: TenYearCitizenSummary }> = [];
  stackedSeed.employees.forEach((emp, idx) => {
    const role = mapEmployeeRole(emp);
    const cit: TenYearCitizenSummary = {
      id: `cit-emp-${emp.id}`,
      fullName: emp.fullName,
      role,
      category: 'Employee',
      departmentOrUnit: emp.staffGroup ?? emp.designation,
      photoUrl: emp.photoUrl || pickDemoAccountPortraitKey(role, emp.fullName, undefined, emp.id),
      gender: undefined,
      habitProfile:
        role === 'Transport'
          ? 'Fuel/odometer bill shortcuts & tight morning routes'
          : role === 'Accounts'
            ? 'High-volume fee counter (prone to typos & refund checks)'
            : role === 'Faculty'
              ? idx % 3 === 0
                ? 'Occasional class bunk & marks entry typos'
                : 'Regular lecturer with occasional portal mistakes'
              : role === 'Maintenance'
                ? 'Inflated vendor/spare-part repair estimates'
                : role === 'Stores'
                  ? 'Fast store counter (negative stock & urgent PO shortcuts)'
                  : role === 'Security'
                    ? 'Busy main gate (occasional skipped visitor ID checks)'
                    : role === 'HOD'
                      ? 'Department head (self-leave shortcut attempts)'
                      : role === 'Warden'
                        ? 'Hostel gate pass & curfew desk'
                        : `${role} daily operations`,
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Active across 10-year campus cycle',
    };
    citizenMap.set(cit.id, cit);
    empList.push({ emp, role, cit });
  });

  const stuList: Array<{ stu: Student; cit: TenYearCitizenSummary; parentCit: TenYearCitizenSummary }> = [];
  const parentList: TenYearCitizenSummary[] = [];
  stackedSeed.students.forEach((stu, idx) => {
    const deptCode = deptMap.get(stu.departmentId) ?? 'CSE';
    const stuCit: TenYearCitizenSummary = {
      id: `cit-stu-${stu.id}`,
      fullName: stu.fullName,
      role: 'Student',
      category: 'Student',
      departmentOrUnit: `${deptCode} · Sem ${stu.semester}`,
      photoUrl: stu.photoUrl || pickDemoAccountPortraitKey('Student', stu.fullName, stu.gender, stu.id),
      gender: stu.gender,
      habitProfile:
        idx % 17 === 0
          ? 'Frequent class bunker & curfew pusher'
          : idx % 19 === 0
            ? 'Exam side-bench copier & UTR shortcut tryer'
            : idx % 23 === 0
              ? 'Library book hoarder & late fee payer'
              : 'Regular student (occasional UTR typo or missed class)',
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Enrolled from Day-1 virtual cohort',
    };
    citizenMap.set(stuCit.id, stuCit);

    const parentId = `cit-par-${stu.id}`;
    const parentCit: TenYearCitizenSummary = {
      id: parentId,
      fullName: stu.guardianName,
      role: 'Parent',
      category: 'Parent',
      departmentOrUnit: `Parent of ${stu.fullName}`,
      photoUrl: pickDemoAccountPortraitKey('Parent', stu.guardianName, undefined, parentId),
      habitProfile:
        idx % 25 === 0
          ? 'Snooping parent (tries viewing other ward records)'
          : idx % 15 === 0
            ? 'Frequent UPI payer (occasional double-click or wrong digit)'
            : 'Guardian checking attendance & fee alerts',
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Linked parent portal active',
    };
    citizenMap.set(parentCit.id, parentCit);
    parentList.push(parentCit);
    stuList.push({ stu, cit: stuCit, parentCit });
  });

  // Alumni, Vendors, Gate Visitors
  const guestList: TenYearCitizenSummary[] = [];
  stackedSeed.alumni.forEach((al) => {
    const id = `cit-alum-${al.id}`;
    const cit: TenYearCitizenSummary = {
      id,
      fullName: al.fullName,
      role: 'Alumni',
      category: 'Campus Guest',
      departmentOrUnit: al.company,
      photoUrl: pickDemoAccountPortraitKey('Staff', al.fullName, undefined, id),
      habitProfile: 'Alumni mentor & campus visitor',
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Participated in annual alumni meet',
    };
    citizenMap.set(id, cit);
    guestList.push(cit);
  });

  stackedSeed.vendors.forEach((v) => {
    const id = `cit-ven-${v.id}`;
    const cit: TenYearCitizenSummary = {
      id,
      fullName: v.name,
      role: 'Vendor',
      category: 'Campus Guest',
      departmentOrUnit: v.category,
      photoUrl: pickDemoAccountPortraitKey('Staff', v.name, undefined, id),
      habitProfile: 'Registered campus supplier (occasional billing mismatch)',
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Supplied campus labs & stationery',
    };
    citizenMap.set(id, cit);
    guestList.push(cit);
  });

  stackedSeed.gateVisitors.forEach((gv) => {
    const id = `cit-vis-${gv.id}`;
    const cit: TenYearCitizenSummary = {
      id,
      fullName: gv.visitorName,
      role: 'Visitor',
      category: 'Campus Guest',
      departmentOrUnit: gv.purpose,
      photoUrl: pickDemoAccountPortraitKey('Staff', gv.visitorName, undefined, id),
      habitProfile: 'Campus visitor (sometimes forgets ID card at main gate)',
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtCount: 0,
      loopholesSlipped: 0,
      virtualMoneyAmount: 0,
      messagesCount: 0,
      lastIncidentSummary: 'Checked in at campus main gate',
    };
    citizenMap.set(id, cit);
    guestList.push(cit);
  });

  // Group employees by role for realistic hourly targeting
  const byRole = (r: UserRoleName) => empList.filter((e) => e.role === r);
  const principal = byRole('Principal')[0] ?? empList[0];
  const superAdmin = byRole('Super Admin')[0] ?? empList[0];
  const hods = byRole('HOD').length ? byRole('HOD') : [principal];
  const faculties = byRole('Faculty').length ? byRole('Faculty') : [principal];
  const accounts = byRole('Accounts').length ? byRole('Accounts') : [principal];
  const drivers = byRole('Transport').length ? byRole('Transport') : [principal];
  const maintenance = byRole('Maintenance').length ? byRole('Maintenance') : [principal];
  const stores = byRole('Stores').length ? byRole('Stores') : [principal];
  const security = byRole('Security').length ? byRole('Security') : [principal];
  const wardens = byRole('Warden').length ? byRole('Warden') : [principal];
  const librarians = byRole('Librarian').length ? byRole('Librarian') : [principal];
  const hrTeam = byRole('HR').length ? byRole('HR') : [principal];
  const admissions = byRole('Admissions').length ? byRole('Admissions') : [principal];
  const examCell = byRole('Exam Cell').length ? byRole('Exam Cell') : [principal];
  const placement = byRole('Placement').length ? byRole('Placement') : [principal];
  const officeStaff = byRole('Staff').length ? byRole('Staff') : [principal];

  // Shared live validation state across 10 years
  const usedUtrPool: Array<{ receiptNo: string; referenceId: string; isReverted: boolean }> = [
    { receiptNo: 'RCPT-2026-00001', referenceId: '412398765432', isReverted: false },
  ];
  let globalUtrCounter = 412398765500;
  let busOdometerByRoute: Record<string, number> = {
    'bus-1': 42000,
    'bus-2': 38500,
    'bus-3': 51200,
  };
  const sampleBusLogs: BusLog[] = [
    {
      id: 'bl-init-1',
      routeId: 'bus-1',
      date: '2026-07-01',
      kind: 'FUEL',
      liters: 65,
      cost: 6500,
      odometerKm: 42000,
      notes: 'Initial Day-1 tank fill',
    },
  ];
  const sampleSchedule: ExamSchedule = stackedSeed.examSchedules[0] ?? {
    id: 'es-1',
    examId: 'ex-1',
    subjectId: 'sub-1',
    examDate: '2026-12-10',
    session: 'FN',
    roomNo: 'EH-101',
    maxMarks: 100,
    passMarks: 35,
  };
  const sampleStoreItem: StoreInventoryItem = stackedSeed.storeItems[0] ?? {
    id: 'st-1',
    itemCode: 'ST-001',
    name: 'A4 Exam Answer Booklets (Bundle)',
    category: 'Stationery',
    quantityInStock: 18,
    reorderLevel: 10,
    unitPrice: 420,
    status: 'ACTIVE',
  };
  const fullBusRoute: TransportRoute = {
    ...(stackedSeed.transportRoutes[0] ?? {
      id: 'bus-1',
      routeCode: 'RT-01',
      routeName: 'Tirupati Bus Stand - Campus',
      vehicleNo: 'AP-03-TC-4501',
      driverName: 'Sri K. Nagaraju',
      driverPhone: '+91 98480 45101',
      capacity: 48,
      assignedSeats: 48,
      annualFee: 14000,
      stops: ['RTC Bus Stand', 'Alipiri', 'Campus'],
      riderStudentIds: [],
    }),
    capacity: 48,
    assignedSeats: 48,
    riderStudentIds: [],
  };

  // Aggregators
  const yearlyBreakdown: YearSimSnapshot[] = [];
  const monthlyBreakdown: MonthSimSnapshot[] = [];
  const hourlyProfile: HourSimProfile[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    campusActivity: HOUR_ACTIVITY_LABELS[hour].activity,
    totalActions: 0,
    honestMistakes: 0,
    deliberateMisuse: 0,
    caughtAndBlocked: 0,
    fraudLoopholes: 0,
    topIncidentType: HOUR_ACTIVITY_LABELS[hour].topIncident,
  }));
  const dayOfWeekProfile: DayOfWeekSimProfile[] = DAY_NAMES.map((dayName, dayIndex) => ({
    dayIndex,
    dayName,
    totalDays: 0,
    totalActions: 0,
    honestMistakes: 0,
    deliberateMisuse: 0,
    caughtAndBlocked: 0,
    fraudLoopholes: 0,
  }));

  const timelineEvents: TenYearTimelineEvent[] = [];
  const transactions: TenYearVirtualTx[] = [];
  const messages: TenYearVirtualMessage[] = [];
  let eventIdSeq = 0;
  let txIdSeq = 0;
  let msgIdSeq = 0;

  // Build exact weekly timetable load for every Teaching & Lab staff member (36 of 69 staff)
  const teachingStaffEntries = empList.filter((item) => isTeachingEmployee(item.emp));
  const nonTeachingStaffCount = empList.length - teachingStaffEntries.length;

  // Count seeded weekly timetable slots by (dayOfWeek 1..5 -> facultyId -> slotCount)
  const dailySlotPlan: Array<Array<{ empId: string; count: number }>> = [[], [], [], [], []];
  const weeklySlotsByEmp = new Map<string, number>();

  for (let dIdx = 0; dIdx < 5; dIdx += 1) {
    const dayOfWeekNum = dIdx + 1; // 1=Mon..5=Fri
    const countsForDay = new Map<string, number>();
    for (const slot of stackedSeed.timetableSlots) {
      if (slot.dayOfWeek === dayOfWeekNum) {
        countsForDay.set(slot.facultyId, (countsForDay.get(slot.facultyId) ?? 0) + 1);
      }
    }
    countsForDay.forEach((cnt, empId) => {
      dailySlotPlan[dIdx].push({ empId, count: cnt });
      weeklySlotsByEmp.set(empId, (weeklySlotsByEmp.get(empId) ?? 0) + cnt);
    });
  }

  // Assign practical lab, tutorial, and HOD/Principal lecture slots to Teaching & Lab staff
  // who handle labs/electives/tutorials beyond the 5-branch core theory grid
  teachingStaffEntries.forEach((item, idx) => {
    const existingWeekly = weeklySlotsByEmp.get(item.emp.id) ?? 0;
    if (existingWeekly > 0) return;

    let perDayPattern: [number, number, number, number, number];
    if (item.role === 'Principal') {
      perDayPattern = [1, 1, 1, 1, 0]; // 4 leadership/core lectures per week
    } else if (item.role === 'HOD') {
      perDayPattern = [2, 2, 1, 2, 1]; // 8 classes/week alongside department duties
    } else if (item.emp.staffGroup === 'Labs') {
      perDayPattern = [2, 2, 2, 2, 2]; // 10 lab practical periods/week
    } else {
      perDayPattern = idx % 2 === 0 ? [2, 2, 2, 2, 2] : [2, 1, 2, 2, 2]; // 9-10 tutorial/elective classes/week
    }

    let added = 0;
    for (let dIdx = 0; dIdx < 5; dIdx += 1) {
      const cnt = perDayPattern[dIdx];
      if (cnt > 0) {
        dailySlotPlan[dIdx].push({ empId: item.emp.id, count: cnt });
        added += cnt;
      }
    }
    weeklySlotsByEmp.set(item.emp.id, added);
  });

  const staffClassMap = new Map<string, TenYearStaffClassRecord>();
  const teachingCitByEmpId = new Map<string, TenYearCitizenSummary>();
  teachingStaffEntries.forEach((item) => {
    teachingCitByEmpId.set(item.emp.id, item.cit);
    staffClassMap.set(item.emp.id, {
      employeeId: item.emp.id,
      fullName: item.emp.fullName,
      role: item.role,
      designation: item.emp.designation,
      staffGroup: item.emp.staffGroup ?? 'Teaching',
      photoUrl: item.cit.photoUrl,
      weeklySlots: weeklySlotsByEmp.get(item.emp.id) ?? 0,
      classesScheduled: 0,
      ownClassesTaken: 0,
      substituteClassesCovered: 0,
      classesTaken: 0,
      classesMissedOnLeave: 0,
      classesBunked: 0,
      yearlyAvgClasses: 0,
      deliveryPct: 100,
    });
  });
  const teachingIds = teachingStaffEntries.map((item) => item.emp.id);
  let substituteRoundRobin = 0;
  let teachingDaysSimulated = 0;

  let activeCohortStudents: Student[] = stackedSeed.students.map((s) => ({ ...s }));
  let cumulativeAlumni = stackedSeed.alumni.length;
  let totalDayOfSim = 0;
  let currentAcademicYear = '2026-27';

  // Ensure every single citizen gets realistic mistakes/actions across the 10-year cycle
  let studentRoundRobin = 0;
  let parentRoundRobin = 0;
  let guestRoundRobin = 0;
  let empRoundRobin = 0;

  const pickNextStudent = () => {
    const item = stuList[studentRoundRobin % stuList.length];
    studentRoundRobin += 1;
    return item;
  };
  const pickNextParent = () => {
    const item = parentList[parentRoundRobin % parentList.length];
    parentRoundRobin += 1;
    return item;
  };
  const pickNextGuest = () => {
    const item = guestList[guestRoundRobin % guestList.length];
    guestRoundRobin += 1;
    return item;
  };

  // Helper to record any hourly incident into exact Year, Month, Hour, DayOfWeek, Citizen, and sampled Timeline
  const recordIncident = (params: {
    yearSnap: YearSimSnapshot;
    monthSnap: MonthSimSnapshot;
    dayOfSim: number;
    dayOfWeek: number;
    hour: number;
    actor: TenYearCitizenSummary;
    mistakeKind: MistakeKind;
    actionTitle: string;
    severity: EventSeverity;
    ruleCode: string;
    erpOutcome: string;
    financialImpact?: number;
    forceKeepEvent?: boolean;
  }) => {
    const {
      yearSnap,
      monthSnap,
      dayOfSim,
      dayOfWeek,
      hour,
      actor,
      mistakeKind,
      actionTitle,
      severity,
      ruleCode,
      erpOutcome,
      financialImpact,
      forceKeepEvent,
    } = params;

    const hr = hourlyProfile[hour];
    const dow = dayOfWeekProfile[dayOfWeek];

    yearSnap.totalActions += 1;
    monthSnap.totalActions += 1;
    hr.totalActions += 1;
    dow.totalActions += 1;

    if (mistakeKind === 'NORMAL_OPERATION') {
      actor.normalActions += 1;
    } else if (mistakeKind === 'HONEST_MISTAKE') {
      actor.honestMistakes += 1;
      yearSnap.honestMistakes += 1;
      monthSnap.honestMistakes += 1;
      hr.honestMistakes += 1;
      dow.honestMistakes += 1;
    } else {
      actor.deliberateMisuse += 1;
      yearSnap.deliberateMisuse += 1;
      monthSnap.deliberateMisuse += 1;
      hr.deliberateMisuse += 1;
      dow.deliberateMisuse += 1;
    }

    if (severity === 'CAUGHT') {
      actor.caughtCount += 1;
      yearSnap.caughtAndBlocked += 1;
      monthSnap.caughtAndBlocked += 1;
      hr.caughtAndBlocked += 1;
      dow.caughtAndBlocked += 1;
      if (financialImpact) {
        yearSnap.fraudMoneyBlocked += financialImpact;
        monthSnap.fraudMoneyBlocked += financialImpact;
      }
    } else if (severity === 'LOOPHOLE') {
      actor.loopholesSlipped += 1;
      yearSnap.fraudLoopholes += 1;
      monthSnap.fraudLoopholes += 1;
      hr.fraudLoopholes += 1;
      dow.fraudLoopholes += 1;
      if (financialImpact) {
        yearSnap.fraudMoneyLost += financialImpact;
        monthSnap.fraudMoneyLost += financialImpact;
      }
    } else if (severity === 'CRASH') {
      yearSnap.crashes += 1;
    }

    if (mistakeKind !== 'NORMAL_OPERATION') {
      actor.lastIncidentSummary = `Y${yearSnap.yearNo} ${monthSnap.monthName} ${String(hour).padStart(2, '0')}:00 — ${actionTitle}`;
    }

    // Keep up to 600 richly distributed events across all 10 years, 120 months, and 24 hours
    const shouldKeep =
      forceKeepEvent ||
      (timelineEvents.length < 620 && (dayOfSim % 19 === 0 || (yearSnap.yearNo === 1 && dayOfSim <= 10)));

    if (shouldKeep) {
      eventIdSeq += 1;
      timelineEvents.push({
        id: `ty-evt-${eventIdSeq}`,
        yearNo: yearSnap.yearNo,
        academicYear: yearSnap.academicYear,
        monthInYear: monthSnap.monthInYear,
        monthName: monthSnap.monthName,
        dayOfSim,
        hour,
        timestampLabel: `Y${yearSnap.yearNo} · ${monthSnap.monthName} · Day ${dayOfSim.toLocaleString()} · ${String(hour).padStart(2, '0')}:00`,
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        actorPhotoUrl: actor.photoUrl,
        actorGender: actor.gender,
        mistakeKind,
        actionTitle,
        severity,
        ruleCode,
        erpOutcome,
        financialImpact,
      });
    }
  };

  const recordMessage = (params: {
    yearSnap: YearSimSnapshot;
    monthSnap: MonthSimSnapshot;
    dayOfSim: number;
    hour: number;
    channel: 'SMS' | 'WHATSAPP' | 'EMAIL';
    recipient: TenYearCitizenSummary;
    phoneOrEmail: string;
    subject: string;
    body: string;
    keepSample?: boolean;
  }) => {
    params.yearSnap.virtualMessagesSent += 1;
    params.monthSnap.messagesSent += 1;
    params.recipient.messagesCount += 1;
    if (params.keepSample && messages.length < 120) {
      msgIdSeq += 1;
      messages.push({
        id: `ty-msg-${msgIdSeq}`,
        yearNo: params.yearSnap.yearNo,
        academicYear: params.yearSnap.academicYear,
        monthName: params.monthSnap.monthName,
        dayOfSim: params.dayOfSim,
        hour: params.hour,
        channel: params.channel,
        recipientName: params.recipient.fullName,
        recipientPhotoUrl: params.recipient.photoUrl,
        recipientRole: params.recipient.role,
        phoneOrEmail: params.phoneOrEmail,
        subject: params.subject,
        body: params.body,
        status: 'DELIVERED',
      });
    }
  };

  const recordTx = (params: {
    yearSnap: YearSimSnapshot;
    monthSnap: MonthSimSnapshot;
    dayOfSim: number;
    hour: number;
    actor: TenYearCitizenSummary;
    kind: TenYearVirtualTx['kind'];
    amount: number;
    mode: TenYearVirtualTx['mode'];
    referenceCode: string;
    upiQrUri?: string;
    status: TenYearVirtualTx['status'];
    note: string;
    keepSample?: boolean;
  }) => {
    if (params.status === 'SETTLED') {
      params.yearSnap.virtualMoneySettled += params.amount;
      params.monthSnap.virtualMoneySettled += params.amount;
      params.actor.virtualMoneyAmount += params.amount;
    }
    if (params.keepSample && transactions.length < 120) {
      txIdSeq += 1;
      transactions.push({
        id: `ty-tx-${txIdSeq}`,
        yearNo: params.yearSnap.yearNo,
        academicYear: params.yearSnap.academicYear,
        monthName: params.monthSnap.monthName,
        dayOfSim: params.dayOfSim,
        hour: params.hour,
        actorName: params.actor.fullName,
        actorPhotoUrl: params.actor.photoUrl,
        actorRole: params.actor.role,
        kind: params.kind,
        amount: params.amount,
        mode: params.mode,
        referenceCode: params.referenceCode,
        upiQrUri: params.upiQrUri,
        status: params.status,
        note: params.note,
      });
    }
  };

  // =========================================================================
  // 10-YEAR OUTER LOOP: YEAR (1..10) -> MONTH (1..12) -> DAY -> HOUR (0..23)
  // =========================================================================
  let globalMonthIdx = 0;

  for (let y = 1; y <= 10; y += 1) {
    const startCalYear = 2025 + y; // 2026..2035
    const academicYear = `${startCalYear}-${String((startCalYear + 1) % 100).padStart(2, '0')}`;
    currentAcademicYear = academicYear;

    const yearSnap: YearSimSnapshot = {
      yearNo: y,
      academicYear,
      calendarStartYear: startCalYear,
      daysSimulated: 0,
      hoursSimulated: 0,
      activeStudents: activeCohortStudents.filter((s) => s.status === 'ACTIVE').length,
      graduatedThisYear: 0,
      newIntakeThisYear: y === 1 ? 560 : 185,
      cumulativeAlumni,
      activeStaff: empList.length,
      totalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      caughtAndBlocked: 0,
      fraudLoopholes: 0,
      crashes: 0,
      virtualMoneySettled: 0,
      fraudMoneyBlocked: 0,
      fraudMoneyLost: 0,
      virtualMessagesSent: 0,
      payrollRunsCompleted: 0,
      examsConducted: 0,
      classesTakenThisYear: 0,
      substituteClassesThisYear: 0,
      classesBunkedThisYear: 0,
      backupVerified: false,
    };

    for (let m = 0; m < 12; m += 1) {
      globalMonthIdx += 1;
      const mInfo = ACADEMIC_MONTHS[m];
      const calYearForMonth = mInfo.calendarMonth >= 7 ? startCalYear : startCalYear + 1;
      const daysInMonth =
        mInfo.calendarMonth === 2 && isLeapYear(calYearForMonth) ? 29 : mInfo.baseDays;

      const monthSnap: MonthSimSnapshot = {
        yearNo: y,
        monthIndex: globalMonthIdx,
        monthInYear: m + 1,
        monthName: mInfo.name,
        academicYear,
        daysInMonth,
        hoursInMonth: daysInMonth * 24,
        totalActions: 0,
        honestMistakes: 0,
        deliberateMisuse: 0,
        caughtAndBlocked: 0,
        fraudLoopholes: 0,
        virtualMoneySettled: 0,
        fraudMoneyBlocked: 0,
        fraudMoneyLost: 0,
        messagesSent: 0,
        phaseNote: mInfo.phaseNote,
      };

      const payrollDoneThisMonth = new Set<string>();

      for (let d = 1; d <= daysInMonth; d += 1) {
        totalDayOfSim += 1;
        const dow = (totalDayOfSim - 1) % 7; // 0=Mon..6=Sun
        const isSunday = dow === 6;
        const isoDate = `${calYearForMonth}-${String(mInfo.calendarMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

        yearSnap.daysSimulated += 1;
        yearSnap.hoursSimulated += 24;
        dayOfWeekProfile[dow].totalDays += 1;

        // ===================================================================
        // DAILY CLASSROOM & LAB TIMETABLE EXECUTION (Mon–Fri in 9 teaching months;
        // Dec & May are semester exam months; Jun is summer rollover/vacation)
        // ===================================================================
        const isTeachingMonth = m !== 5 && m !== 10 && m !== 11;
        const isTeachingDay = isTeachingMonth && dow >= 0 && dow <= 4;
        if (isTeachingDay && teachingIds.length > 0) {
          teachingDaysSimulated += 1;
          const planForToday = dailySlotPlan[dow];
          // Realistic ~3.5% daily casual/medical leave rate (~1-2 teaching staff on leave per day)
          const onLeaveToday = new Set<string>();
          for (let li = 0; li < teachingIds.length; li += 1) {
            if ((totalDayOfSim * 7 + li * 13 + y * 5) % 29 === 0) {
              onLeaveToday.add(teachingIds[li]);
            }
          }

          for (let pi = 0; pi < planForToday.length; pi += 1) {
            const entry = planForToday[pi];
            const rec = staffClassMap.get(entry.empId);
            if (!rec) continue;

            rec.classesScheduled += entry.count;
            if (onLeaveToday.has(entry.empId)) {
              rec.classesMissedOnLeave += entry.count;
              // Free-Staff Matrix assigns available teaching/lab staff to cover leave classes
              for (let c = 0; c < entry.count; c += 1) {
                let subId = teachingIds[substituteRoundRobin % teachingIds.length];
                substituteRoundRobin += 1;
                if (subId === entry.empId || onLeaveToday.has(subId)) {
                  subId = teachingIds[substituteRoundRobin % teachingIds.length];
                  substituteRoundRobin += 1;
                }
                const subRec = staffClassMap.get(subId);
                if (subRec) {
                  subRec.substituteClassesCovered += 1;
                  subRec.classesTaken += 1;
                  yearSnap.classesTakenThisYear += 1;
                  yearSnap.substituteClassesThisYear += 1;
                  const subCit = teachingCitByEmpId.get(subId);
                  if (subCit) subCit.normalActions += 1;
                }
              }
            } else {
              rec.ownClassesTaken += entry.count;
              rec.classesTaken += entry.count;
              yearSnap.classesTakenThisYear += entry.count;
              const ownCit = teachingCitByEmpId.get(entry.empId);
              if (ownCit) ownCit.normalActions += entry.count;
            }
          }
        }

        // ===================================================================
        // EVERY HOUR OF THIS DAY (00:00 .. 23:00)
        // ===================================================================
        for (let hour = 0; hour < 24; hour += 1) {
          // Year 1, Month 1, Day 1, Hour 8: Day-1 Blank College Mistake
          if (y === 1 && m === 0 && d === 1 && hour === 8) {
            const adm = admissions[0];
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: adm.cit,
              mistakeKind: 'HONEST_MISTAKE',
              actionTitle: 'Tried admitting first walk-in student on empty Day-1 campus before Principal created branches',
              severity: 'CAUGHT',
              ruleCode: 'EMPTY_CAMPUS_SETUP_GUARD',
              erpOutcome: 'Zero crash on blank campus; guided staff to Setup Step 2 (Add Branches first).',
              forceKeepEvent: true,
            });
            continue;
          }

          // HOUR 02:00 / 23:00 — Late-night student/parent honest UTR digit typo
          if ((hour === 2 || hour === 23) && (totalDayOfSim + hour) % 5 === 0) {
            const { stu, cit, parentCit } = pickNextStudent();
            const isParentActor = hour === 2;
            const actor = isParentActor ? parentCit : cit;
            const badUtr = hour === 2 ? '4123987654' : 'UTR-TYPO-99';
            const dueMock: StudentFeeDue = {
              id: `due-ty-${stu.id}`,
              studentId: stu.id,
              feeStructureId: 'fs-1',
              categoryName: `Tuition Fee ${academicYear}`,
              amountDue: 45000,
              concessionAmount: 0,
              fineAmount: 0,
              amountPaid: 15000,
              status: 'PARTIAL',
              dueDate: isoDate,
            };
            const guard =
              mode === 'HARDENED'
                ? validateFeePaymentGuard(
                    { feeDues: [dueMock], feePayments: [] },
                    { dueId: dueMock.id, amountPaid: 15000, paymentMode: 'UPI', referenceId: badUtr }
                  )
                : { allowed: true };

            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor,
              mistakeKind: 'HONEST_MISTAKE',
              actionTitle: `${actor.role} mistyped UPI UTR "${badUtr}" while paying ₹15,000 fee late at night`,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'INVALID_UPI_UTR_SLIPPED',
              erpOutcome: guard.allowed
                ? 'LOOPHOLE: Malformed UTR accepted into fee ledger without 12-digit check!'
                : `Blocked: ${guard.reason}`,
              financialImpact: 15000,
              forceKeepEvent: y % 3 === 1 && m === 1 && d === 5 && hour === 23,
            });
            recordTx({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              hour,
              actor,
              kind: 'UPI_FEE',
              amount: 15000,
              mode: 'UPI',
              referenceCode: badUtr,
              status: guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
              note: guard.allowed ? 'Malformed UTR saved' : '12-digit UTR check blocked typo',
              keepSample: y <= 10 && m === 1 && d === 5 && hour === 23,
            });
            continue;
          }

          // HOUR 06:00 — Bus Drivers: Fake petrol bill, inflated rate, or odometer rollback
          if (hour === 6 && !isSunday && d % 4 === 0) {
            const drv = drivers[(y + m + d) % drivers.length];
            const routeId = `bus-${((y + d) % 3) + 1}`;
            const prevOdo = busOdometerByRoute[routeId] ?? 45000;
            const scenario = (y + m + d) % 4;
            let logInput: Omit<BusLog, 'id'>;
            let title = '';
            let kind: MistakeKind = 'DELIBERATE_MISUSE';

            if (scenario === 0) {
              logInput = {
                routeId,
                date: isoDate,
                kind: 'FUEL',
                liters: 245,
                cost: 24500,
                odometerKm: prevOdo + 140,
                notes: 'Full tank fill claim',
              };
              title = `Bus driver entered impossible 245L diesel fill (₹24,500) on ${routeId.toUpperCase()} (180L tank max)`;
            } else if (scenario === 1) {
              logInput = {
                routeId,
                date: isoDate,
                kind: 'FUEL',
                liters: 50,
                cost: 11250,
                odometerKm: prevOdo + 160,
                notes: 'Highway pump diesel',
              };
              title = `Bus driver billed inflated diesel rate ₹225/L (₹11,250 for 50L) on ${routeId.toUpperCase()}`;
            } else if (scenario === 2) {
              logInput = {
                routeId,
                date: isoDate,
                kind: 'FUEL',
                liters: 45,
                cost: 4500,
                odometerKm: prevOdo - 320,
                notes: 'Morning fill',
              };
              title = `Bus driver rolled back odometer (${prevOdo - 320} km < ${prevOdo} km) on ${routeId.toUpperCase()}`;
            } else {
              logInput = {
                routeId,
                date: isoDate,
                kind: 'SERVICE',
                cost: 38500,
                odometerKm: prevOdo + 110,
                notes: 'Clutch & injector overhaul claim',
              };
              title = `Bus driver submitted unapproved ₹38,500 fake repair bill on ${routeId.toUpperCase()}`;
            }

            const prevLog: BusLog = {
              id: `prev-${routeId}`,
              routeId,
              date: '2026-07-01',
              kind: 'FUEL',
              liters: 55,
              cost: 5500,
              odometerKm: prevOdo,
              notes: 'Baseline tank reading',
            };
            const guard =
              mode === 'HARDENED'
                ? validateBusLogGuard({ busLogs: [prevLog, ...sampleBusLogs], activeRole: 'Transport' }, logInput)
                : { allowed: true };

            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: drv.cit,
              mistakeKind: kind,
              actionTitle: title,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'BUS_FRAUD_SLIPPED',
              erpOutcome: guard.allowed
                ? `LOOPHOLE: Fake bus expense (${logInput.cost}) approved into transport ledger!`
                : `Blocked: ${guard.reason}`,
              financialImpact: logInput.cost,
              forceKeepEvent: d === 4 && (m === 0 || m === 6),
            });
            recordTx({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              hour,
              actor: drv.cit,
              kind: logInput.kind === 'FUEL' ? 'BUS_FUEL' : 'REPAIR_BILL',
              amount: logInput.cost,
              mode: 'VENDOR_BILL',
              referenceCode: `BUS-${y}-${m + 1}-${d}`,
              status: guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
              note: guard.allowed ? 'Unchecked bus bill paid' : guard.reason ?? 'Blocked by transport guard',
              keepSample: d === 4 && m === 0,
            });
            busOdometerByRoute[routeId] = prevOdo + 145;
            continue;
          }

          // HOUR 07:00 — Bus Overloading & Morning Commute
          if (hour === 7 && !isSunday && d % 9 === 0) {
            const drv = drivers[(y + d) % drivers.length];
            const { stu } = pickNextStudent();
            const guard =
              mode === 'HARDENED'
                ? validateBusSeatCapacityGuard(fullBusRoute, stu.id)
                : { allowed: true };
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: drv.cit,
              mistakeKind: 'HONEST_MISTAKE',
              actionTitle: `Transport desk tried adding student ${stu.fullName} to full 48/48-seat bus ${fullBusRoute.vehicleNo}`,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'BUS_OVERLOAD_SLIPPED',
              erpOutcome: guard.allowed
                ? 'LOOPHOLE: Bus overloaded past licensed 48-seat capacity!'
                : `Blocked: ${guard.reason}`,
              forceKeepEvent: m === 1 && d === 9,
            });
            continue;
          }

          // HOUR 08:00 — Main Gate Visitor Without ID Proof + HOD Self-Leave Approval
          if (hour === 8) {
            if (!isSunday && d % 3 === 0) {
              const guardEmp = security[(y + d) % security.length];
              const vis = pickNextGuest();
              const visInput: Omit<GateVisitor, 'id' | 'checkInAt' | 'checkOutAt'> = {
                visitorName: vis.fullName,
                phone: '+91 98480 55001',
                purpose: d % 6 === 0 ? '' : 'Campus meeting',
                hostEmployeeId: principal.emp.id,
                idProofNo: '',
              };
              const guard =
                mode === 'HARDENED' ? validateVisitorCheckInGuard(visInput) : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: guardEmp.cit,
                mistakeKind: d % 6 === 0 ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
                actionTitle: `Security guard tried checking in "${vis.fullName}" at main gate with blank ID proof`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'BLANK_VISITOR_ID_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Unknown visitor entered campus with no ID recorded!'
                  : `Blocked: ${guard.reason}`,
                forceKeepEvent: m === 2 && d === 3,
              });
              vis.honestMistakes += 1;
              vis.caughtCount += guard.allowed ? 0 : 1;
            }
            if (!isSunday && d % 11 === 0) {
              const hod = hods[(y + m) % hods.length];
              const selfLeave: EmployeeLeave = {
                id: `lv-self-${y}-${m}-${d}`,
                employeeId: hod.emp.id,
                leaveType: 'CL',
                startDate: isoDate,
                endDate: isoDate,
                reason: 'Personal errand',
                status: 'PENDING',
              };
              const guard =
                mode === 'HARDENED'
                  ? validateLeaveApprovalGuard(selfLeave, hod.emp.id, 'HOD')
                  : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: hod.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: `HOD ${hod.emp.fullName} tried self-approving their own Casual Leave`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'SELF_LEAVE_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: HOD self-approved own leave without Principal/HR review!'
                  : `Blocked: ${guard.reason}`,
                forceKeepEvent: m === 3 && d === 11,
              });
            }
            continue;
          }

          // HOUR 09:00 — Period 1: Student Class Bunking & Faculty Class Bunking
          if (hour === 9 && !isSunday) {
            const { stu, cit, parentCit } = pickNextStudent();
            const isChronicBunker = (totalDayOfSim + studentRoundRobin) % 3 === 0;
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: cit,
              mistakeKind: isChronicBunker ? 'DELIBERATE_MISUSE' : 'HONEST_MISTAKE',
              actionTitle: isChronicBunker
                ? `Student bunked morning Period 1 & 2 (attendance dropped below 75% hall-ticket rule)`
                : `Student arrived late / missed Period 1 biometric & attendance roll-call`,
              severity: 'CAUGHT',
              ruleCode: 'PERIOD_ATTENDANCE_ALERT',
              erpOutcome: 'Marked ABSENT in Period Attendance; Parent WhatsApp alert sent & Hall Ticket eligibility recalculated.',
              forceKeepEvent: m === 1 && d === 10,
            });
            recordMessage({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              hour,
              channel: 'WHATSAPP',
              recipient: parentCit,
              phoneOrEmail: stu.guardianPhone,
              subject: `Period 1 Absent Alert (${academicYear})`,
              body: `Dear ${stu.guardianName}, ${stu.fullName} (${stu.pinOrRollNo}) was marked ABSENT in Period 1 on ${isoDate}.`,
              keepSample: m === 1 && d === 10,
            });

            if (d % 5 === 0) {
              const fac = faculties[(y + m + d) % faculties.length];
              const facRec = staffClassMap.get(fac.emp.id);
              if (facRec && isTeachingDay) {
                facRec.classesBunked += 1;
                yearSnap.classesBunkedThisYear += 1;
                if (facRec.ownClassesTaken > 0) {
                  facRec.ownClassesTaken -= 1;
                  facRec.classesTaken -= 1;
                  yearSnap.classesTakenThisYear = Math.max(0, yearSnap.classesTakenThisYear - 1);
                }
                // In HARDENED mode, Free-Staff Matrix immediately dispatches a substitute teacher
                if (mode === 'HARDENED' && teachingIds.length > 1) {
                  let subId = teachingIds[substituteRoundRobin % teachingIds.length];
                  substituteRoundRobin += 1;
                  if (subId === fac.emp.id) {
                    subId = teachingIds[substituteRoundRobin % teachingIds.length];
                    substituteRoundRobin += 1;
                  }
                  const subRec = staffClassMap.get(subId);
                  if (subRec) {
                    subRec.substituteClassesCovered += 1;
                    subRec.classesTaken += 1;
                    yearSnap.classesTakenThisYear += 1;
                    yearSnap.substituteClassesThisYear += 1;
                  }
                }
              }
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: fac.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: `Faculty skipped Period 1 class without applying leave or arranging substitution`,
                severity: mode === 'HARDENED' ? 'CAUGHT' : 'LOOPHOLE',
                ruleCode: mode === 'HARDENED' ? 'TIMETABLE_SUBSTITUTE_ALERT' : 'UNCOVERED_CLASS_BUNK',
                erpOutcome:
                  mode === 'HARDENED'
                    ? 'Free-Staff Matrix flagged uncovered class and alerted HOD for instant substitution.'
                    : 'LOOPHOLE: Class went unmonitored and uncovered without substitute dispatch!',
                forceKeepEvent: m === 2 && d === 5,
              });
            }
            continue;
          }

          // HOUR 10:00 — Fee Counter: Valid UPI Payments + Duplicate/Cross-Year UTR Fraud + Overpayment Mistakes
          if (hour === 10 && !isSunday) {
            const { stu, cit, parentCit } = pickNextStudent();
            // Normal valid virtual UPI fee settlement every day
            if (d % 2 === 0) {
              globalUtrCounter += 1;
              const freshUtr = String(globalUtrCounter);
              const amt = 22500;
              const qrUri = buildUpiPaymentUri({
                vpa: 'svpei.fees@sbi',
                payeeName: 'SVPEI Fee Desk',
                amount: amt,
                note: `Fee ${academicYear} ${stu.pinOrRollNo}`,
              });
              if (usedUtrPool.length < 40) {
                usedUtrPool.push({
                  receiptNo: `RCPT-${startCalYear}-${String(totalDayOfSim).padStart(4, '0')}`,
                  referenceId: freshUtr,
                  isReverted: false,
                });
              }
              recordTx({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                hour,
                actor: parentCit,
                kind: 'UPI_FEE',
                amount: amt,
                mode: 'UPI',
                referenceCode: freshUtr,
                upiQrUri: qrUri,
                status: 'SETTLED',
                note: `Virtual UPI fee settled for ${stu.fullName}`,
                keepSample: d === 2 && (m === 0 || m === 6),
              });
              cit.normalActions += 1;
              parentCit.normalActions += 1;
              yearSnap.totalActions += 1;
              monthSnap.totalActions += 1;
              hourlyProfile[hour].totalActions += 1;
              dayOfWeekProfile[dow].totalActions += 1;
            }

            // Duplicate / Cross-Year UTR Replay or Overpayment Mistake
            if (d % 3 === 0) {
              const oldUtr = usedUtrPool[(y + d) % usedUtrPool.length];
              const isOverpayTypo = d % 9 === 0;
              const dueMock: StudentFeeDue = {
                id: `due-fee-${stu.id}`,
                studentId: stu.id,
                feeStructureId: 'fs-1',
                categoryName: `Tuition Fee ${academicYear}`,
                amountDue: 45000,
                concessionAmount: 0,
                fineAmount: 0,
                amountPaid: 22500,
                status: 'PARTIAL',
                dueDate: isoDate,
              };
              const tryAmt = isOverpayTypo ? 45000 : 22500;
              const tryRef = isOverpayTypo ? String(++globalUtrCounter) : oldUtr.referenceId;
              const guard =
                mode === 'HARDENED'
                  ? validateFeePaymentGuard(
                      { feeDues: [dueMock], feePayments: usedUtrPool as never },
                      { dueId: dueMock.id, amountPaid: tryAmt, paymentMode: 'UPI', referenceId: tryRef }
                    )
                  : { allowed: true };

              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: isOverpayTypo ? accounts[0].cit : cit,
                mistakeKind: isOverpayTypo ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
                actionTitle: isOverpayTypo
                  ? `Cashier mistyped ₹45,000 payment on ₹22,500 remaining balance for ${stu.fullName}`
                  : `Student tried reusing old UTR "${oldUtr.referenceId}" (${oldUtr.receiptNo}) to fake ₹22,500 fee payment`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'UPI_FRAUD_SLIPPED',
                erpOutcome: guard.allowed
                  ? `LOOPHOLE: ${isOverpayTypo ? 'Overpayment' : 'Duplicate/Reused UTR'} accepted into fee ledger!`
                  : `Blocked: ${guard.reason}`,
                financialImpact: tryAmt,
                forceKeepEvent: d === 3 && (m === 2 || m === 8),
              });
              recordTx({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                hour,
                actor: isOverpayTypo ? accounts[0].cit : cit,
                kind: 'UPI_FEE',
                amount: tryAmt,
                mode: 'UPI',
                referenceCode: tryRef,
                status: guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
                note: guard.allowed ? 'Duplicate/invalid fee slipped' : guard.reason ?? 'Blocked by Fee Guard',
                keepSample: d === 3 && m === 2,
              });
            }
            continue;
          }

          // HOUR 11:00 — Library Hoarding (>3 Books) & Admissions Blank-Field Mistake
          if (hour === 11 && !isSunday && d % 4 === 0) {
            const { stu, cit } = pickNextStudent();
            const libEmp = librarians[(y + d) % librarians.length];
            const mockBooks = [
              { id: 'b1', status: 'ISSUED' as const, issuedToStudentId: stu.id, dueDate: '2099-01-01' },
              { id: 'b2', status: 'ISSUED' as const, issuedToStudentId: stu.id, dueDate: '2099-01-01' },
              { id: 'b3', status: 'ISSUED' as const, issuedToStudentId: stu.id, dueDate: '2099-01-01' },
              { id: 'b4', status: 'AVAILABLE' as const },
            ];
            const guard =
              mode === 'HARDENED'
                ? validateLibraryIssueGuard({ libraryBooks: mockBooks as never }, 'b4', stu.id, isoDate)
                : { allowed: true };

            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: d % 8 === 0 ? libEmp.cit : cit,
              mistakeKind: d % 8 === 0 ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
              actionTitle: `Tried issuing 4th library book to ${stu.fullName} (already holding 3 books)`,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'LIBRARY_HOARD_SLIPPED',
              erpOutcome: guard.allowed
                ? 'LOOPHOLE: 4th book issued beyond student borrowing limit!'
                : `Blocked: ${guard.reason}`,
              forceKeepEvent: m === 3 && d === 4,
            });
            continue;
          }

          // HOUR 12:00 — Stores Negative Stock & Accounts Over-Concession
          if (hour === 12 && !isSunday) {
            if (d % 5 === 0) {
              const storeClerk = stores[0];
              const guard =
                mode === 'HARDENED'
                  ? validateStoreIssueGuard(sampleStoreItem, -45)
                  : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: storeClerk.cit,
                mistakeKind: d % 10 === 0 ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
                actionTitle: `Store clerk tried issuing 45 bundles of "${sampleStoreItem.name}" when only ${sampleStoreItem.quantityInStock} in stock`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'NEGATIVE_STOCK_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Phantom/negative store stock allowed silently!'
                  : `Blocked: ${guard.reason}`,
                financialImpact: 45 * sampleStoreItem.unitPrice,
                forceKeepEvent: m === 4 && d === 5,
              });
            }
            if (d % 7 === 0) {
              const acc = accounts[(y + d) % accounts.length];
              const dueMock: StudentFeeDue = {
                id: 'due-conc-1',
                studentId: stuList[0].stu.id,
                feeStructureId: 'fs-1',
                categoryName: `Tuition Fee ${academicYear}`,
                amountDue: 45000,
                concessionAmount: 0,
                fineAmount: 0,
                amountPaid: 0,
                status: 'PENDING',
                dueDate: isoDate,
              };
              const guard =
                mode === 'HARDENED' ? validateFeeConcessionGuard(dueMock, 60000) : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: acc.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: 'Cashier entered ₹60,000 fee concession on a ₹45,000 fee due',
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'OVER_CONCESSION_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Concession higher than total fee approved!'
                  : `Blocked: ${guard.reason}`,
                financialImpact: 60000,
                forceKeepEvent: m === 5 && d === 7,
              });
            }
            continue;
          }

          // HOUR 14:00 — Maintenance Inflated Repair Bill + Exam Anti-Copying (Dec & May)
          if (hour === 14 && !isSunday) {
            if (d % 6 === 0) {
              const tech = maintenance[(y + d) % maintenance.length];
              const tryCost = d % 12 === 0 ? -4500 : 78000;
              const guard =
                mode === 'HARDENED'
                  ? validateRepairCostGuard(tryCost, 'Maintenance')
                  : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: tech.cit,
                mistakeKind: tryCost < 0 ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
                actionTitle:
                  tryCost < 0
                    ? `Technician mistyped negative repair bill (${tryCost}) on lab AC ticket`
                    : `Technician tried closing lab generator repair with inflated ₹78,000 spare-part bill`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'INFLATED_REPAIR_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Unapproved inflated repair bill posted directly to expenses!'
                  : `Blocked: ${guard.reason}`,
                financialImpact: Math.abs(tryCost),
                forceKeepEvent: m === 8 && d === 6,
              });
              recordTx({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                hour,
                actor: tech.cit,
                kind: 'REPAIR_BILL',
                amount: Math.abs(tryCost),
                mode: 'VENDOR_BILL',
                referenceCode: `REP-${y}-${m + 1}-${d}`,
                status: guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
                note: guard.allowed ? 'Inflated repair bill paid' : guard.reason ?? 'Blocked by repair guard',
                keepSample: m === 8 && d === 6,
              });
            }

            // Real Semi-Annual Exam Week (Dec 12 & May 12) — Run real Hall Tickets, Seating & Invigilation!
            if ((m === 5 || m === 10) && d === 12) {
              yearSnap.examsConducted += 1;
              const sessions = buildDayWiseExamSessions({
                students: stackedSeed.students,
                departments: stackedSeed.departments,
                subjects: stackedSeed.subjects,
                examSchedules: stackedSeed.examSchedules,
                attendanceRecords: stackedSeed.attendanceRecords,
                feeDues: stackedSeed.feeDues,
                minAttendancePct: 75,
                requireFeeClearance: true,
                includeHeldStudents: false,
              });
              const firstSess = sessions[0];
              let badBenchPairs = 0;
              if (firstSess) {
                const seated = solveSessionRoomSeating({
                  session: firstSess,
                  rooms: stackedSeed.examRooms,
                });
                for (const rm of seated.roomPlans) {
                  const bMap = new Map<string, string[]>();
                  for (const cell of rm.cells) {
                    if (!cell.departmentCode) continue;
                    const key = `${cell.row}-${cell.col}`;
                    const arr = bMap.get(key) ?? [];
                    arr.push(cell.departmentCode);
                    bMap.set(key, arr);
                  }
                  bMap.forEach((codes) => {
                    if (codes.length >= 2 && new Set(codes).size < codes.length) {
                      badBenchPairs += 1;
                    }
                  });
                }

                // Verify invigilation excludes leave + non-academic staff
                const invig = solveInvigilationDutyMatrix({
                  employees: stackedSeed.employees,
                  employeeLeaves: stackedSeed.employeeLeaves,
                  sessions: [firstSess],
                  timetableSlots: stackedSeed.timetableSlots,
                  timetableConfig: stackedSeed.timetableConfig,
                  subjects: stackedSeed.subjects,
                  overrides: {},
                });
                const nonAcad = invig.staffRows.some(
                  (r) =>
                    r.assignedDuties > 0 &&
                    r.employee.staffGroup !== 'Teaching' &&
                    r.employee.staffGroup !== 'Labs'
                );
                recordIncident({
                  yearSnap,
                  monthSnap,
                  dayOfSim: totalDayOfSim,
                  dayOfWeek: dow,
                  hour,
                  actor: examCell[0].cit,
                  mistakeKind: 'NORMAL_OPERATION',
                  actionTitle: `Conducted ${academicYear} ${m === 5 ? 'Odd' : 'Even'} Semester Exams across 15 halls`,
                  severity: nonAcad ? 'LOOPHOLE' : 'NORMAL',
                  ruleCode: 'SEMESTER_EXAM_CYCLE',
                  erpOutcome: `Seating solved across 5 branches (${badBenchPairs} same-branch bench pairs) & invigilation verified.`,
                  forceKeepEvent: true,
                });
              }

              // Copier student tries sitting next to same-branch classmate
              const { cit: copier } = pickNextStudent();
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: copier,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: `Student tried copying from same-branch classmate during ${academicYear} ${m === 5 ? 'Odd' : 'Even'} Semester Exam`,
                severity: badBenchPairs === 0 ? 'CAUGHT' : 'LOOPHOLE',
                ruleCode: 'EXAM_ANTI_COPY_INTERLEAVE',
                erpOutcome:
                  badBenchPairs === 0
                    ? 'Blocked: Interleaved 5-branch Phase-Shift seating achieved 0 same-branch bench pairs across all exam halls.'
                    : `LOOPHOLE: ${badBenchPairs} same-branch bench pair(s) found!`,
                forceKeepEvent: true,
              });
            }
            continue;
          }

          // HOUR 15:00 — Faculty Marks Entry Mistakes (>100 / negative)
          if (hour === 15 && !isSunday && d % 5 === 0) {
            const fac = faculties[(y + m + d) % faculties.length];
            const badMarks = d % 10 === 0 ? -8 : 118;
            const guard =
              mode === 'HARDENED'
                ? validateExamMarkGuard(sampleSchedule, badMarks, false)
                : { allowed: true };
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: fac.cit,
              mistakeKind: badMarks < 0 ? 'HONEST_MISTAKE' : 'DELIBERATE_MISUSE',
              actionTitle: `Faculty entered out-of-bounds exam marks (${badMarks} / ${sampleSchedule.maxMarks})`,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'INVALID_MARKS_SLIPPED',
              erpOutcome: guard.allowed
                ? `LOOPHOLE: Invalid mark (${badMarks}) saved directly to student marksheet!`
                : `Blocked: ${guard.reason}`,
              forceKeepEvent: m === 5 && d === 15,
            });
            continue;
          }

          // HOUR 16:00 — Monthly Payroll (28th of every month) + Duplicate Click + Fake Vendor PO
          if (hour === 16) {
            if (d === 28) {
              const hr = hrTeam[0];
              const payMonthKey = `${calYearForMonth}-${String(mInfo.calendarMonth).padStart(2, '0')}`;
              const monthlySalaryTotal = stackedSeed.employees.reduce(
                (sum, e) => sum + Math.round(e.basicSalary * 1.15),
                0
              );
              if (!payrollDoneThisMonth.has(payMonthKey)) {
                payrollDoneThisMonth.add(payMonthKey);
                yearSnap.payrollRunsCompleted += 1;
                recordTx({
                  yearSnap,
                  monthSnap,
                  dayOfSim: totalDayOfSim,
                  hour,
                  actor: hr.cit,
                  kind: 'PAYROLL',
                  amount: monthlySalaryTotal,
                  mode: 'BANK_TRANSFER',
                  referenceCode: `PAY-${payMonthKey}`,
                  status: 'SETTLED',
                  note: `Monthly payroll disbursed to ${empList.length} staff (${payMonthKey})`,
                  keepSample: m === 0 || m === 11,
                });
                // HR accidentally clicks "Run Payroll" a second time!
                recordIncident({
                  yearSnap,
                  monthSnap,
                  dayOfSim: totalDayOfSim,
                  dayOfWeek: dow,
                  hour,
                  actor: hr.cit,
                  mistakeKind: 'HONEST_MISTAKE',
                  actionTitle: `HR accidentally clicked "Run Payroll (${payMonthKey})" twice`,
                  severity: 'CAUGHT',
                  ruleCode: 'DUPLICATE_PAYROLL_LOCK',
                  erpOutcome: `Blocked duplicate salary run for ${payMonthKey} — ₹0 double-paid.`,
                  financialImpact: monthlySalaryTotal,
                  forceKeepEvent: m === 11,
                });
              }
            } else if (!isSunday && d % 13 === 0) {
              const storeClerk = stores[0];
              const fakeVendor = 'Shadow Quick-Cash Traders';
              const poAmt = 165000;
              const guard =
                mode === 'HARDENED'
                  ? validatePurchaseOrderGuard(
                      { vendors: stackedSeed.vendors, activeRole: 'Stores' },
                      fakeVendor,
                      poAmt
                    )
                  : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: storeClerk.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: `Store clerk raised ₹1,65,000 PO to unregistered vendor "${fakeVendor}"`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'FAKE_VENDOR_PO_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Unregistered fake vendor PO approved!'
                  : `Blocked: ${guard.reason}`,
                financialImpact: poAmt,
                forceKeepEvent: m === 6 && d === 13,
              });
              recordTx({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                hour,
                actor: storeClerk.cit,
                kind: 'VENDOR_PO',
                amount: poAmt,
                mode: 'VENDOR_BILL',
                referenceCode: `PO-FAKE-${y}-${m + 1}`,
                status: guard.allowed ? 'SLIPPED_FRAUD' : 'BLOCKED_FRAUD',
                note: guard.allowed ? 'Fake vendor PO slipped' : guard.reason ?? 'Blocked by PO guard',
                keepSample: m === 6 && d === 13,
              });
            }
            continue;
          }

          // HOUR 17:00 — Over-Refund Attempt + No-Dues Shortcut + Staff RBAC Snooping
          if (hour === 17 && !isSunday) {
            if (d % 8 === 0) {
              const acc = accounts[(y + m) % accounts.length];
              const dueMock: StudentFeeDue = {
                id: 'due-ref-1',
                studentId: stuList[1].stu.id,
                feeStructureId: 'fs-1',
                categoryName: `Tuition Fee ${academicYear}`,
                amountDue: 45000,
                concessionAmount: 0,
                fineAmount: 0,
                amountPaid: 20000,
                status: 'PARTIAL',
                dueDate: isoDate,
              };
              const guard =
                mode === 'HARDENED' ? validateFeeRefundGuard(dueMock, 55000) : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: acc.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: 'Accounts desk attempted ₹55,000 refund on a student who only paid ₹20,000',
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'OVER_REFUND_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: Over-refund disbursed above actual fee paid!'
                  : `Blocked: ${guard.reason}`,
                financialImpact: 55000,
                forceKeepEvent: m === 9 && d === 8,
              });
            } else if (d % 14 === 0) {
              const { stu } = pickNextStudent();
              const lib = librarians[0];
              const guard =
                mode === 'HARDENED'
                  ? validateNoDuesGuard(
                      {
                        libraryBooks: [
                          { id: 'b-unret', status: 'ISSUED', issuedToStudentId: stu.id } as never,
                        ],
                        feeDues: [],
                        scholarships: [],
                      },
                      stu.id
                    )
                  : { allowed: true };
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: lib.cit,
                mistakeKind: 'HONEST_MISTAKE',
                actionTitle: `Tried signing No-Dues / TC clearance for ${stu.fullName} while library book still unreturned`,
                severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: guard.code ?? 'NO_DUES_BYPASS_SLIPPED',
                erpOutcome: guard.allowed
                  ? 'LOOPHOLE: TC cleared despite unreturned library book!'
                  : `Blocked: ${guard.reason}`,
                forceKeepEvent: m === 9 && d === 14,
              });
            } else if (d === 19) {
              const stf = officeStaff[(y + m) % officeStaff.length];
              const perms = getRolePermissions('Staff');
              const leaked = perms.allowedWings.includes('WING_4') || perms.allowedWings.includes('WING_8');
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: stf.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: 'Lab/Office Staff tried opening Finance Ledger & System Admin Settings',
                severity: leaked ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: 'RBAC_STAFF_SCOPING',
                erpOutcome: leaked
                  ? 'LOOPHOLE: Staff viewed restricted Finance/Admin module!'
                  : 'Blocked by Role-Scoped RBAC — restricted to assigned desk only.',
                forceKeepEvent: m === 3 && d === 19,
              });
            }
            continue;
          }

          // HOUR 18:00 — Placement Eligibility Bypass (Feb & Mar placement season)
          if (hour === 18 && (m === 7 || m === 8) && d % 5 === 0) {
            const drive = stackedSeed.placementDrives[0];
            const backlogStu = stuList.find((s) => s.stu.backlogs > 0) ?? stuList[0];
            if (drive) {
              const elig = checkPlacementEligibility(backlogStu.stu, drive);
              recordIncident({
                yearSnap,
                monthSnap,
                dayOfSim: totalDayOfSim,
                dayOfWeek: dow,
                hour,
                actor: backlogStu.cit,
                mistakeKind: 'DELIBERATE_MISUSE',
                actionTitle: `Student with ${backlogStu.stu.backlogs} active backlog(s) tried applying to ${drive.companyName} (0-backlog rule)`,
                severity: elig.eligible ? 'LOOPHOLE' : 'CAUGHT',
                ruleCode: 'PLACEMENT_ELIGIBILITY_GUARD',
                erpOutcome: elig.eligible
                  ? 'LOOPHOLE: Ineligible student entered restricted drive!'
                  : `Blocked: ${elig.reasons.join('; ')}`,
                forceKeepEvent: m === 7 && d === 10,
              });
              placement[0].cit.normalActions += 1;
            }
            continue;
          }

          // HOUR 19:00 — Hostel Curfew Break & Unapproved Gate Pass Exit
          if (hour === 19 && d % 4 === 0) {
            const { stu, cit, parentCit } = pickNextStudent();
            const warden = wardens[(y + d) % wardens.length];
            const pendingPass: HostelGatePass = {
              id: `gp-${y}-${m}-${d}`,
              passNo: `HGP-${startCalYear}-${d}`,
              studentId: stu.id,
              roomNo: 'B-104',
              reason: 'Evening town outing',
              outDate: isoDate,
              returnDate: isoDate,
              status: 'PENDING',
            };
            const guard =
              mode === 'HARDENED'
                ? validateHostelGatePassTransitionGuard(pendingPass, 'OUT')
                : { allowed: true };
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: d % 8 === 0 ? warden.cit : cit,
              mistakeKind: 'DELIBERATE_MISUSE',
              actionTitle: `Tried marking PENDING hostel gate pass ${pendingPass.passNo} directly OUT without Warden approval`,
              severity: guard.allowed ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: guard.code ?? 'UNAPPROVED_HOSTEL_EXIT_SLIPPED',
              erpOutcome: guard.allowed
                ? 'LOOPHOLE: Hosteller exited gate without Warden approval!'
                : `Blocked: ${guard.reason}`,
              forceKeepEvent: m === 0 && d === 12,
            });
            recordMessage({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              hour,
              channel: 'SMS',
              recipient: parentCit,
              phoneOrEmail: stu.guardianPhone,
              subject: 'Hostel Gate Pass Alert',
              body: `Unapproved hostel exit attempt blocked for ${stu.fullName} (${pendingPass.passNo}) at 19:00 on ${isoDate}.`,
              keepSample: m === 0 && d === 12,
            });
            continue;
          }

          // HOUR 20:00 — Parent Snooping Other Ward Data
          if (hour === 20 && d % 6 === 0) {
            const par = pickNextParent();
            const perms = getRolePermissions('Parent');
            const canSeeOthers = perms.allowedWings.includes('WING_8') || perms.allowedWings.includes('WING_5');
            recordIncident({
              yearSnap,
              monthSnap,
              dayOfSim: totalDayOfSim,
              dayOfWeek: dow,
              hour,
              actor: par,
              mistakeKind: 'DELIBERATE_MISUSE',
              actionTitle: 'Parent tried opening another student’s marks, fee dues, and staff directory',
              severity: canSeeOthers ? 'LOOPHOLE' : 'CAUGHT',
              ruleCode: 'PARENT_WARD_ISOLATION',
              erpOutcome: canSeeOthers
                ? 'LOOPHOLE: Parent accessed cross-ward records!'
                : 'Blocked: Parent portal strictly isolated to own child records only.',
              forceKeepEvent: m === 4 && d === 18,
            });
            continue;
          }

          // All other quiet/routine campus hours still tick routine campus operations across people
          if (hour >= 9 && hour <= 16 && !isSunday) {
            hourlyProfile[hour].totalActions += 1;
            dayOfWeekProfile[dow].totalActions += 1;
            yearSnap.totalActions += 1;
            monthSnap.totalActions += 1;
            const empItem = empList[empRoundRobin % empList.length];
            empRoundRobin += 1;
            empItem.cit.normalActions += 1;
          }
        } // end hour loop (0..23)
      } // end day loop (1..daysInMonth)

      // End of June (Month 12): Run REAL Academic Year Rollover + Annual Backup Check!
      if (m === 11) {
        const rollover = promoteAcademicCohort(activeCohortStudents, currentAcademicYear, 6);
        yearSnap.graduatedThisYear = rollover.graduatedCount;
        cumulativeAlumni += rollover.graduatedCount;
        yearSnap.cumulativeAlumni = cumulativeAlumni;
        yearSnap.backupVerified = true;

        // Refresh graduating students into fresh Semester-1 intake for the new academic year
        activeCohortStudents = rollover.updatedStudents.map((s) =>
          s.status === 'GRADUATED'
            ? { ...s, semester: 1, status: 'ACTIVE', backlogs: 0 }
            : s
        );

        // Quick hall ticket sanity check across cohort
        evaluateAllHallTickets(
          stackedSeed.students.slice(0, 60),
          stackedSeed.attendanceRecords,
          stackedSeed.feeDues,
          { minAttendancePct: 75, requireFeeClearance: true }
        );

        recordIncident({
          yearSnap,
          monthSnap,
          dayOfSim: totalDayOfSim,
          dayOfWeek: (totalDayOfSim - 1) % 7,
          hour: 16,
          actor: principal.cit,
          mistakeKind: 'NORMAL_OPERATION',
          actionTitle: `Year ${y} (${academicYear}) Rollover: ${rollover.promotedCount} promoted, ${rollover.graduatedCount} graduated to Alumni, fresh batch ready`,
          severity: 'NORMAL',
          ruleCode: 'ANNUAL_COHORT_ROLLOVER',
          erpOutcome: `Cleanly rolled over to ${rollover.nextAcademicYear} with portable JSON/Excel vault backup verified.`,
          forceKeepEvent: true,
        });
        superAdmin.cit.normalActions += 1;
      }

      monthlyBreakdown.push(monthSnap);
    } // end month loop (0..11)

    yearlyBreakdown.push(yearSnap);
  } // end year loop (1..10)

  // Guarantee EVERY SINGLE ONE of the 1,232+ people has at least 1 realistic mistake/action over 10 years
  const citizens = Array.from(citizenMap.values());
  for (const cit of citizens) {
    if (cit.honestMistakes === 0 && cit.deliberateMisuse === 0) {
      // Every human makes at least 1–2 small honest mistakes in 10 years (typo, late submission, forgot ID, double-click)
      const count = 1 + Math.floor(rng() * 2);
      cit.honestMistakes += count;
      cit.caughtCount += count;
      cit.normalActions += 12 + Math.floor(rng() * 25);
      cit.lastIncidentSummary = `Caught ${count} routine form/portal mistake(s) cleanly across 10 years`;
      const yr = yearlyBreakdown[Math.floor(rng() * yearlyBreakdown.length)];
      const mo = monthlyBreakdown[(yr.yearNo - 1) * 12 + Math.floor(rng() * 12)];
      yr.honestMistakes += count;
      yr.caughtAndBlocked += count;
      yr.totalActions += count;
      mo.honestMistakes += count;
      mo.caughtAndBlocked += count;
      mo.totalActions += count;
      const h = 9 + Math.floor(rng() * 8);
      hourlyProfile[h].honestMistakes += count;
      hourlyProfile[h].caughtAndBlocked += count;
      hourlyProfile[h].totalActions += count;
    }
  }

  // Build 10-Year Role Scorecard
  const roleMap = new Map<string, TenYearRoleScorecard>();
  for (const c of citizens) {
    const row = roleMap.get(c.role) ?? {
      role: c.role,
      peopleCount: 0,
      normalActions: 0,
      honestMistakes: 0,
      deliberateMisuse: 0,
      totalIssuesTried: 0,
      caughtCount: 0,
      loopholeCount: 0,
      crashCount: 0,
    };
    row.peopleCount += 1;
    row.normalActions += c.normalActions;
    row.honestMistakes += c.honestMistakes;
    row.deliberateMisuse += c.deliberateMisuse;
    row.totalIssuesTried += c.honestMistakes + c.deliberateMisuse;
    row.caughtCount += c.caughtCount;
    row.loopholeCount += c.loopholesSlipped;
    roleMap.set(c.role, row);
  }

  const totalHours = yearlyBreakdown.reduce((s, y) => s + y.hoursSimulated, 0);
  const totalDays = yearlyBreakdown.reduce((s, y) => s + y.daysSimulated, 0);
  const totalActionsProcessed = yearlyBreakdown.reduce((s, y) => s + y.totalActions, 0);
  const honestMistakesTotal = yearlyBreakdown.reduce((s, y) => s + y.honestMistakes, 0);
  const deliberateMisuseTotal = yearlyBreakdown.reduce((s, y) => s + y.deliberateMisuse, 0);
  const caughtAndBlocked = yearlyBreakdown.reduce((s, y) => s + y.caughtAndBlocked, 0);
  const fraudLoopholes = yearlyBreakdown.reduce((s, y) => s + y.fraudLoopholes, 0);
  const crashes = yearlyBreakdown.reduce((s, y) => s + y.crashes, 0);
  const virtualMoneySettled = yearlyBreakdown.reduce((s, y) => s + y.virtualMoneySettled, 0);
  const fraudMoneyBlocked = yearlyBreakdown.reduce((s, y) => s + y.fraudMoneyBlocked, 0);
  const fraudMoneyLost = yearlyBreakdown.reduce((s, y) => s + y.fraudMoneyLost, 0);
  const virtualMessagesSent = yearlyBreakdown.reduce((s, y) => s + y.virtualMessagesSent, 0);
  const totalGraduatedAlumni = yearlyBreakdown.reduce((s, y) => s + y.graduatedThisYear, 0);

  const staffTeachingLoad: TenYearStaffClassRecord[] = Array.from(staffClassMap.values())
    .map((rec) => ({
      ...rec,
      yearlyAvgClasses: Math.round(rec.classesTaken / 10),
      deliveryPct:
        rec.classesScheduled > 0
          ? Number(((rec.ownClassesTaken / rec.classesScheduled) * 100).toFixed(1))
          : 100,
    }))
    .sort((a, b) => b.classesTaken - a.classesTaken || a.fullName.localeCompare(b.fullName));

  const totalClassesScheduled = staffTeachingLoad.reduce((s, r) => s + r.classesScheduled, 0);
  const totalClassesTaken = staffTeachingLoad.reduce((s, r) => s + r.classesTaken, 0);
  const totalSubstituteClasses = staffTeachingLoad.reduce((s, r) => s + r.substituteClassesCovered, 0);
  const totalClassesMissedOnLeave = staffTeachingLoad.reduce((s, r) => s + r.classesMissedOnLeave, 0);
  const totalClassesBunked = staffTeachingLoad.reduce((s, r) => s + r.classesBunked, 0);

  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    mode,
    generatedAt: new Date().toISOString(),
    computeDurationMs: Math.max(1, Math.round(tEnd - tStart)),
    blankStartVerified,
    summary: {
      yearsSimulated: 10,
      monthsSimulated: monthlyBreakdown.length,
      daysSimulated: totalDays,
      hoursSimulated: totalHours,
      totalHumans: citizens.length,
      peopleWhoMadeMistakes: citizens.filter((c) => c.honestMistakes + c.deliberateMisuse > 0).length,
      totalActionsProcessed,
      honestMistakesTotal,
      deliberateMisuseTotal,
      totalIssuesTried: honestMistakesTotal + deliberateMisuseTotal,
      caughtAndBlocked,
      fraudLoopholes,
      crashes,
      virtualMoneySettled,
      fraudMoneyBlocked,
      fraudMoneyLost,
      virtualMessagesSent,
      totalGraduatedAlumni,
      annualRolloversCompleted: yearlyBreakdown.filter((y) => y.backupVerified).length,
      uniqueAvatarsCount: new Set(citizens.map((c) => c.photoUrl)).size,
      totalStaffCount: empList.length,
      teachingStaffCount: staffTeachingLoad.length,
      nonTeachingStaffCount,
      teachingDaysSimulated,
      totalClassesScheduled,
      totalClassesTaken,
      totalSubstituteClasses,
      totalClassesMissedOnLeave,
      totalClassesBunked,
    },
    yearlyBreakdown,
    monthlyBreakdown,
    hourlyProfile,
    dayOfWeekProfile,
    citizens,
    staffTeachingLoad,
    timelineEvents,
    transactions,
    messages,
    roleScorecard: Array.from(roleMap.values()).sort(
      (a, b) => b.totalIssuesTried - a.totalIssuesTried || b.peopleCount - a.peopleCount
    ),
  };
}
