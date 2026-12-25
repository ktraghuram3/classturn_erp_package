import {
  BankConfig,
  Department,
  ErpState,
  InstituteType,
  RegionCode,
  Tenant,
  UserRoleName,
  WingCode,
} from '../types/erp';
import { DEFAULT_WING_SUBSCRIPTIONS } from '../data/seedData';
import { getTenantRegionProfile, REGION_PROFILES } from './globalLocale';

export interface InstituteTerminology {
  instituteLabel: string;
  unitLabel: string; // e.g., "Grade / Class", "Department / Branch", "Course / Track"
  unitPlural: string;
  unitShort: string;
  periodLabel: string; // e.g., "Term", "Semester", "Module"
  staffLabel: string; // e.g., "Teachers & Staff", "Faculty & Staff", "Trainers & Staff"
  leadLabel: string; // e.g., "Class Teacher / Coordinator", "HOD / Chair"
  rollNoLabel: string; // e.g., "Admission / Roll No", "PIN / Roll No", "Trainee ID"
  sampleUnits: Array<{ code: string; name: string; intake: number }>;
}

const TERMINOLOGY_MAP: Record<InstituteType, InstituteTerminology> = {
  SCHOOL: {
    instituteLabel: 'K-12 School',
    unitLabel: 'Grade / Class',
    unitPlural: 'Grades',
    unitShort: 'Grade',
    periodLabel: 'Term',
    staffLabel: 'Teachers',
    leadLabel: 'Class Coordinator',
    rollNoLabel: 'Admission / Roll No',
    sampleUnits: [
      { code: 'GR09', name: 'Grade 9', intake: 40 },
      { code: 'GR10', name: 'Grade 10', intake: 40 },
      { code: 'GR11', name: 'Grade 11 Science', intake: 40 },
      { code: 'GR12', name: 'Grade 12 Science', intake: 40 },
    ],
  },
  POLYTECHNIC: {
    instituteLabel: 'Polytechnic / Diploma',
    unitLabel: 'Branch / Trade',
    unitPlural: 'Branches',
    unitShort: 'Branch',
    periodLabel: 'Semester',
    staffLabel: 'Faculty',
    leadLabel: 'HOD',
    rollNoLabel: 'PIN / Roll No',
    sampleUnits: [
      { code: 'CSE', name: 'Computer Engineering', intake: 60 },
      { code: 'ECE', name: 'Electronics & Comm.', intake: 60 },
      { code: 'MECH', name: 'Mechanical Engineering', intake: 60 },
    ],
  },
  ENGINEERING: {
    instituteLabel: 'Engineering College',
    unitLabel: 'Department / Branch',
    unitPlural: 'Branches',
    unitShort: 'Branch',
    periodLabel: 'Semester',
    staffLabel: 'Faculty',
    leadLabel: 'HOD',
    rollNoLabel: 'Roll / Reg No',
    sampleUnits: [
      { code: 'CSE', name: 'Computer Science & Engineering', intake: 120 },
      { code: 'AIDS', name: 'AI & Data Science', intake: 60 },
      { code: 'ECE', name: 'Electronics & Communication', intake: 60 },
    ],
  },
  DEGREE: {
    instituteLabel: 'Degree College',
    unitLabel: 'Program / Stream',
    unitPlural: 'Programs',
    unitShort: 'Program',
    periodLabel: 'Semester',
    staffLabel: 'Faculty',
    leadLabel: 'Department Head',
    rollNoLabel: 'Register No',
    sampleUnits: [
      { code: 'BSC', name: 'B.Sc Computer Science', intake: 60 },
      { code: 'BCOM', name: 'B.Com Accounting & Finance', intake: 60 },
      { code: 'BBA', name: 'Bachelor of Business Admin.', intake: 60 },
    ],
  },
  UNIVERSITY: {
    instituteLabel: 'University / Multi-Faculty',
    unitLabel: 'School / Department',
    unitPlural: 'Departments',
    unitShort: 'Dept',
    periodLabel: 'Semester',
    staffLabel: 'Faculty',
    leadLabel: 'Dean / Chair',
    rollNoLabel: 'Student ID',
    sampleUnits: [
      { code: 'CS', name: 'School of Computing', intake: 120 },
      { code: 'BUS', name: 'School of Business', intake: 120 },
      { code: 'MED', name: 'Health Sciences', intake: 80 },
    ],
  },
  TRAINING: {
    instituteLabel: 'Coaching / Training Academy',
    unitLabel: 'Course / Batch',
    unitPlural: 'Batches',
    unitShort: 'Batch',
    periodLabel: 'Level / Term',
    staffLabel: 'Trainers',
    leadLabel: 'Lead Trainer',
    rollNoLabel: 'Trainee ID',
    sampleUnits: [
      { code: 'FSD', name: 'Full-Stack Development', intake: 40 },
      { code: 'DS', name: 'Data Science & AI', intake: 40 },
      { code: 'PREP', name: 'Competitive Exam Prep', intake: 60 },
    ],
  },
};

export function getInstituteTerminology(instituteType?: InstituteType): InstituteTerminology {
  return TERMINOLOGY_MAP[instituteType ?? 'ENGINEERING'] ?? TERMINOLOGY_MAP.ENGINEERING;
}

export interface RolePermissionSet {
  role: UserRoleName;
  allowedWings: WingCode[];
  canManageAdmin: boolean;
  canManageFinance: boolean;
  canManageHr: boolean;
  canManageExams: boolean;
  canEditAcademics: boolean;
  canManageAdmissions: boolean;
  isReadOnlyPortal: boolean;
  summary: string;
}

const ALL_WINGS: WingCode[] = [
  'WING_1',
  'WING_2',
  'WING_3',
  'WING_4',
  'WING_5',
  'WING_6',
  'WING_7',
  'WING_8',
];

const ROLE_PERMISSION_MAP: Record<UserRoleName, RolePermissionSet> = {
  'Super Admin': {
    role: 'Super Admin',
    allowedWings: ALL_WINGS,
    canManageAdmin: true,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: true,
    canEditAcademics: true,
    canManageAdmissions: true,
    isReadOnlyPortal: false,
    summary: 'Full multi-campus administration, setup, finance, HR, exams, and audit control.',
  },
  Principal: {
    role: 'Principal',
    allowedWings: ALL_WINGS,
    canManageAdmin: true,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: true,
    canEditAcademics: true,
    canManageAdmissions: true,
    isReadOnlyPortal: false,
    summary: 'Executive oversight across all modules, leave approvals, and accreditation.',
  },
  HOD: {
    role: 'HOD',
    allowedWings: ['WING_1', 'WING_2', 'WING_3', 'WING_5', 'WING_7'],
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: true,
    canManageExams: true,
    canEditAcademics: true,
    canManageAdmissions: true,
    isReadOnlyPortal: false,
    summary: 'Department timetable, attendance, exam marks, OBE attainment, and leave recommendations.',
  },
  Faculty: {
    role: 'Faculty',
    allowedWings: ['WING_2', 'WING_3', 'WING_5', 'WING_7'],
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: true,
    canEditAcademics: true,
    canManageAdmissions: false,
    isReadOnlyPortal: false,
    summary: 'Daily attendance, lesson plans, LMS assignments, exam gradebook, and personal leave requests.',
  },
  Accounts: {
    role: 'Accounts',
    allowedWings: ['WING_1', 'WING_4', 'WING_5', 'WING_6', 'WING_7'],
    canManageAdmin: false,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    isReadOnlyPortal: false,
    summary: 'Fee collection, scholarships, receipts, cashbook expenses, payroll runs, and accounting exports.',
  },
  'Student / Parent': {
    role: 'Student / Parent',
    allowedWings: ['WING_2', 'WING_3', 'WING_4', 'WING_7'],
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    isReadOnlyPortal: true,
    summary: 'Read-only student/guardian portal for timetable, attendance, hall tickets, fee dues, and notices.',
  },
};

export function getRolePermissions(role: UserRoleName): RolePermissionSet {
  return ROLE_PERMISSION_MAP[role] ?? ROLE_PERMISSION_MAP['Super Admin'];
}

export function buildLocalizedStudentIds(
  regionCode: RegionCode,
  sequenceNumber: number,
  academicYear = '2026-27'
): { nationalId: string; creditBankId: string; defaultDocs: string[]; yearShort: string } {
  const yearMatch = academicYear.match(/(\d{4})/);
  const fullYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const yearShort = fullYear.slice(-2);
  const seq = String(1000 + sequenceNumber);

  if (regionCode === 'IN') {
    return {
      nationalId: `APAAR-${fullYear.slice(-2)}26-${seq}`,
      creditBankId: `ABC-901-${yearShort}0-${String(100 + sequenceNumber)}`,
      defaultDocs: ['Prior Academic Transcript', 'Government Photo ID'],
      yearShort,
    };
  }

  const prefixMap: Record<Exclude<RegionCode, 'IN'>, string> = {
    US: 'NCES',
    UK: 'ULN',
    EU: 'ESI',
    AE: 'EID',
    SG: 'FIN',
    AU: 'USI',
    GLOBAL: 'SID',
  };
  const prefix = prefixMap[regionCode] ?? 'SID';
  return {
    nationalId: `${prefix}-${fullYear}-${seq}`,
    creditBankId: `CRED-${yearShort}-${String(100 + sequenceNumber)}`,
    defaultDocs: ['Prior Academic Transcript', 'Identity Proof'],
    yearShort,
  };
}

export interface BlankInstituteInput {
  name: string;
  shortCode: string;
  subdomain: string;
  city: string;
  instituteType: InstituteType;
  regionCode: RegionCode;
  academicYear?: string;
  initialUnitNames?: string[];
  existingTenants?: Tenant[];
  existingSubscriptions?: ErpState['subscriptions'];
}

export function parseCustomUnitNames(rawText: string): Array<{ code: string; name: string }> {
  return rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry, idx) => {
      const colonParts = entry.split(/[:\-–]/).map((p) => p.trim()).filter(Boolean);
      if (colonParts.length >= 2 && colonParts[0].length <= 8) {
        return {
          code: colonParts[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || `U${idx + 1}`,
          name: colonParts.slice(1).join(' - '),
        };
      }
      const words = entry.split(/\s+/).filter(Boolean);
      let code = '';
      if (words.length === 1) {
        code = words[0].replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
      } else {
        code = words
          .map((w) => w.replace(/[^A-Za-z0-9]/g, ''))
          .filter(Boolean)
          .map((w) => (/^\d+$/.test(w) ? w : w[0]))
          .join('')
          .slice(0, 6)
          .toUpperCase();
      }
      return {
        code: code || `UNIT${idx + 1}`,
        name: entry,
      };
    });
}

export function buildDefaultBankConfig(tenant: Pick<Tenant, 'name' | 'shortCode' | 'regionCode'>): BankConfig {
  const profile = getTenantRegionProfile(tenant);
  const code = tenant.shortCode.toUpperCase();
  if (profile.regionCode === 'IN') {
    return {
      bankName: 'State Bank of India',
      accountName: tenant.name,
      accountOrIban: `3910002400${code.slice(0, 4)}`,
      routingOrSwift: 'SBIN0001024',
      paymentInstructions: 'Use UPI QR (0% MDR) or NEFT/IMPS and enter the 12-digit UTR.',
    };
  }
  return {
    bankName:
      profile.regionCode === 'UK'
        ? 'Barclays Corporate Bank'
        : profile.regionCode === 'EU'
          ? 'Deutsche Bank SEPA'
          : 'JPMorgan Chase Institutional',
    accountName: tenant.name,
    accountOrIban:
      profile.regionCode === 'UK' || profile.regionCode === 'EU' || profile.regionCode === 'AE'
        ? `${profile.regionCode}29 0040 1000 8821 ${code.slice(0, 4)}`
        : '004918273645',
    routingOrSwift:
      profile.regionCode === 'UK'
        ? '20-32-53 / BARCGB22'
        : profile.regionCode === 'EU'
          ? 'DEUTDEFF'
          : '021000021 / CHASUS33',
    paymentInstructions: `Transfer in ${profile.currencyCode} via ${profile.paymentRailLabel} and cite Student ID as payment reference.`,
  };
}

/**
 * Creates a completely clean, zero-demo-data ErpState tailored to ANY institute
 * (K-12 School, Polytechnic, Engineering, Degree College, University, Coaching/Training)
 * in ANY country/region.
 */
export function buildBlankInstituteState(input: BlankInstituteInput): ErpState {
  const regCode: RegionCode = input.regionCode ?? 'GLOBAL';
  const profile = REGION_PROFILES[regCode] ?? REGION_PROFILES.GLOBAL;
  const tenantId = `tenant-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const shortCode = (input.shortCode.trim() || input.name.slice(0, 4)).toUpperCase();
  const academicYear = input.academicYear?.trim() || '2026-27';

  const newTenant: Tenant = {
    id: tenantId,
    name: input.name.trim(),
    shortCode,
    subdomain: input.subdomain.trim().toLowerCase(),
    city: input.city.trim() || profile.countryName,
    countryName: profile.countryName,
    regionCode: profile.regionCode,
    currencyCode: profile.currencyCode,
    locale: profile.locale,
    callingCode: profile.callingCode,
    gradingScale: profile.gradingScale,
    accreditationFramework: profile.accreditationFramework,
    studentIdLabel: profile.studentIdLabel,
    affiliation: profile.defaultAffiliation,
    instituteType: input.instituteType,
    accentHex: '#167c73',
    academicYear,
    isActive: true,
  };

  const parsedUnits = (input.initialUnitNames ?? []).length
    ? parseCustomUnitNames((input.initialUnitNames ?? []).join('\n'))
    : [];

  const departments: Department[] = parsedUnits.map((u, idx) => ({
    id: `dept-${u.code.toLowerCase()}-${idx + 1}`,
    code: u.code,
    name: u.name,
    hodName: 'Unassigned',
    intake: 60,
  }));

  const tenants = input.existingTenants
    ? [...input.existingTenants, newTenant]
    : [newTenant];

  const subscriptions: ErpState['subscriptions'] = {
    ...(input.existingSubscriptions ?? {}),
    [tenantId]: DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({ ...w })),
  };

  const nowIso = new Date().toISOString();

  return {
    tenants,
    activeTenantId: tenantId,
    activeRole: 'Super Admin',
    upiConfig: {
      vpa: `${shortCode.toLowerCase()}.fees@bank`,
      payeeName: newTenant.name,
    },
    bankConfig: buildDefaultBankConfig(newTenant),
    subscriptions,
    departments,
    enquiries: [],
    admissions: [],
    students: [],
    certificates: [],
    subjects: [],
    timetableSlots: [],
    timetableConfig: {
      days: input.instituteType === 'SCHOOL' || regCode !== 'IN' ? 5 : 6,
      periodsPerDay: 6,
      periodDurationMin: 50,
      startTime: '09:00',
      lunchAfterPeriod: 3,
      lunchDurationMin: 45,
      extraBreaks: '2:10',
      maxSameSubjectPerDay: 2,
      labConsecutivePeriods: 2,
    },
    facultyUnavailableKeys: [],
    timetableLocks: {},
    facultyWeeklyTargets: {},
    attendanceRecords: [],
    assignments: [],
    exams: [],
    examSchedules: [],
    examMarks: [],
    examRooms: [
      {
        id: 'room-101',
        name: 'Room 101',
        rows: 5,
        cols: 4,
        benchSeats: 2,
        perBenchMode: 'auto',
        isActive: true,
      },
    ],
    invigilationRatio: 24,
    invigilationBuffer: 1,
    invigilationOverrides: {},
    savedSeatingSessions: {},
    obeOutcomes: [],
    onlineQuestions: [],
    transcriptArchive: [],
    feeStructures: [],
    feeDues: [],
    feePayments: [],
    feeRefunds: [],
    ledgerExpenses: [],
    employees: [],
    employeeLeaves: [],
    payrollRuns: [],
    libraryBooks: [],
    hostelRooms: [],
    transportRoutes: [],
    storeItems: [],
    gateVisitors: [],
    notices: [
      {
        id: `not-welcome-${Date.now().toString(36)}`,
        title: `Welcome to ${newTenant.name} ERP Workspace`,
        body: `Blank campus ready for ${newTenant.name} (${profile.countryName} · ${profile.currencyCode}). Open Settings → Setup to add your ${getInstituteTerminology(input.instituteType).unitPlural.toLowerCase()}, staff, subjects, and fees.`,
        category: 'Circular',
        targetRoles: ['Super Admin', 'Principal'],
        channel: 'Portal',
        publishedAt: nowIso,
      },
    ],
    placementDrives: [],
    placementApplications: [],
    alumni: [],
    grievances: [],
    auditLogs: [
      {
        id: `aud-blank-${Date.now().toString(36)}`,
        actorRole: 'Super Admin',
        moduleWing: 'WING_8',
        action: 'BLANK_INSTITUTE_INITIALIZED',
        entityTable: 'tenants',
        entityId: tenantId,
        summary: `Launched clean zero-demo workspace for ${newTenant.name} (${getInstituteTerminology(input.instituteType).instituteLabel} · ${profile.countryName} · ${profile.currencyCode}) with ${departments.length} initial unit(s)`,
        createdAt: nowIso,
      },
    ],
  };
}
