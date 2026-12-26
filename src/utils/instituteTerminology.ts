import {
  BankConfig,
  Department,
  Employee,
  EmploymentType,
  ErpState,
  InstituteType,
  RegionCode,
  StaffGroup,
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
  staffLabel: string; // e.g., "Teachers", "Faculty", "Trainers"
  leadLabel: string; // e.g., "Class Coordinator", "HOD"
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
      { code: 'ECE', name: 'Electronics Communication', intake: 60 },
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
      { code: 'CSE', name: 'Computer Science Engineering', intake: 120 },
      { code: 'AIDS', name: 'AI Data Science', intake: 60 },
      { code: 'ECE', name: 'Electronics Communication', intake: 60 },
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
      { code: 'BCOM', name: 'B.Com Accounting Finance', intake: 60 },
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
      { code: 'DS', name: 'Data Science AI', intake: 40 },
      { code: 'PREP', name: 'Competitive Exam Prep', intake: 60 },
    ],
  },
};

export function getInstituteTerminology(instituteType?: InstituteType): InstituteTerminology {
  return TERMINOLOGY_MAP[instituteType ?? 'ENGINEERING'] ?? TERMINOLOGY_MAP.ENGINEERING;
}

export interface LoginRoleGroup {
  group: 'Management' | 'Academic' | 'Office' | 'Campus' | 'Portal';
  roles: UserRoleName[];
}

export const LOGIN_ROLE_GROUPS: LoginRoleGroup[] = [
  { group: 'Management', roles: ['Super Admin', 'Principal'] },
  { group: 'Academic', roles: ['HOD', 'Faculty', 'Exam Cell'] },
  { group: 'Office', roles: ['Admissions', 'Accounts', 'HR', 'Placement'] },
  {
    group: 'Campus',
    roles: ['Librarian', 'Warden', 'Transport', 'Security', 'Stores', 'Maintenance', 'Staff'],
  },
  { group: 'Portal', roles: ['Student', 'Parent'] },
];

export const ALL_LOGIN_ROLES: UserRoleName[] = LOGIN_ROLE_GROUPS.flatMap((g) => g.roles);

export interface StaffGroupCatalogEntry {
  group: StaffGroup;
  designations: string[];
  codePrefix: string;
}

export const STAFF_GROUP_CATALOG: StaffGroupCatalogEntry[] = [
  {
    group: 'Teaching',
    codePrefix: 'FAC',
    designations: [
      'Principal',
      'Professor',
      'Associate Professor',
      'Assistant Professor',
      'Lecturer',
      'Teacher',
      'Visiting Faculty',
      'Physical Director',
    ],
  },
  {
    group: 'Labs',
    codePrefix: 'LAB',
    designations: [
      'Lab Instructor',
      'Lab Technician',
      'Workshop Instructor',
      'Lab Assistant',
      'IT Technician',
    ],
  },
  {
    group: 'Office',
    codePrefix: 'OFF',
    designations: [
      'Office Superintendent',
      'Senior Clerk',
      'Junior Clerk',
      'Accountant',
      'Cashier',
      'Receptionist',
      'Data Operator',
      'Office Assistant',
    ],
  },
  {
    group: 'Library',
    codePrefix: 'LIB',
    designations: ['Librarian', 'Assistant Librarian', 'Library Assistant'],
  },
  {
    group: 'Hostel',
    codePrefix: 'HST',
    designations: ['Warden', 'Assistant Warden', 'Matron', 'Caretaker', 'Cook', 'Dining Staff', 'Nurse'],
  },
  {
    group: 'Transport',
    codePrefix: 'TRN',
    designations: ['Driver', 'Bus Attendant', 'Mechanic'],
  },
  {
    group: 'Security',
    codePrefix: 'SEC',
    designations: ['Security Supervisor', 'Security Guard', 'Gate Staff'],
  },
  {
    group: 'Maintenance',
    codePrefix: 'MNT',
    designations: ['Electrician', 'Plumber', 'Carpenter', 'Mason', 'Operator'],
  },
  {
    group: 'Housekeeping',
    codePrefix: 'HSK',
    designations: ['Housekeeping Supervisor', 'Housekeeping Staff', 'Sanitation Staff', 'Gardener'],
  },
];

export const EMPLOYMENT_TYPES: EmploymentType[] = [
  'Permanent',
  'Contract',
  'Outsourced',
  'Visiting',
];

export function inferStaffGroup(
  emp: Pick<Employee, 'staffGroup' | 'designation' | 'employeeCode'>
): StaffGroup {
  if (emp.staffGroup) return emp.staffGroup;
  const code = (emp.employeeCode || '').toUpperCase();
  const d = (emp.designation || '').toLowerCase();

  if (code.startsWith('TRN') || d.includes('driver') || d.includes('bus') || d.includes('mechanic')) {
    return 'Transport';
  }
  if (code.startsWith('SEC') || d.includes('security') || d.includes('gate')) {
    return 'Security';
  }
  if (
    code.startsWith('MNT') ||
    d.includes('electrician') ||
    d.includes('plumber') ||
    d.includes('carpenter') ||
    d.includes('mason') ||
    d.includes('generator') ||
    d.includes('maintenance')
  ) {
    return 'Maintenance';
  }
  if (
    code.startsWith('HSK') ||
    d.includes('housekeeping') ||
    d.includes('sanitation') ||
    d.includes('gardener')
  ) {
    return 'Housekeeping';
  }
  if (
    code.startsWith('HST') ||
    d.includes('warden') ||
    d.includes('matron') ||
    d.includes('caretaker') ||
    d.includes('cook') ||
    d.includes('dining') ||
    d.includes('nurse')
  ) {
    return 'Hostel';
  }
  if (code.startsWith('LIB') || d.includes('librar')) {
    return 'Library';
  }
  if (
    code.startsWith('LAB') ||
    d.includes('lab') ||
    d.includes('workshop') ||
    d.includes('cnc') ||
    d.includes('technician') ||
    d.includes('instructor')
  ) {
    return 'Labs';
  }
  if (
    code.startsWith('FAC') ||
    d.includes('prof') ||
    d.includes('hod') ||
    d.includes('lecturer') ||
    d.includes('teacher') ||
    d.includes('faculty') ||
    d.includes('principal') ||
    d.includes('physical director')
  ) {
    return 'Teaching';
  }
  return 'Office';
}

export function normalizeUserRole(role?: string | null): UserRoleName {
  if (!role) return 'Super Admin';
  if (role === 'Student / Parent') return 'Student';
  if ((ALL_LOGIN_ROLES as string[]).includes(role)) {
    return role as UserRoleName;
  }
  return 'Super Admin';
}

export type SidebarNavKey =
  | 'overview'
  | 'admissions'
  | 'students'
  | 'staff'
  | 'attendance'
  | 'timetable'
  | 'exams'
  | 'fees'
  | 'payroll'
  | 'services'
  | 'notices'
  | 'placements'
  | 'reports'
  | 'backup'
  | 'settings';

export interface RolePermissionSet {
  role: UserRoleName;
  allowedWings: WingCode[];
  allowedNavKeys: SidebarNavKey[];
  allowedSubTabs: Partial<Record<WingCode, string[]>>;
  serviceNavLabel?: string;
  staffNavLabel?: string;
  canManageAdmin: boolean;
  canManageFinance: boolean;
  canManageHr: boolean;
  canManageExams: boolean;
  canManageSeating: boolean;
  canEditAcademics: boolean;
  canManageAdmissions: boolean;
  canPublishNotices: boolean;
  canManagePlacements: boolean;
  canManageGrievances: boolean;
  canApproveIndents: boolean;
  canApprovePurchaseOrders: boolean;
  canManageStoresStock: boolean;
  canManageRepairs: boolean;
  isReadOnlyPortal: boolean;
  isStaffPortal?: boolean;
  isStudentOrParentPortal?: boolean;
  defaultCampusTab?:
    | 'LIBRARY'
    | 'HOSTEL'
    | 'TRANSPORT'
    | 'STORES'
    | 'INDENTS'
    | 'PURCHASE'
    | 'ASSETS'
    | 'REPAIRS'
    | 'EWASTE'
    | 'GATE';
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

const ALL_NAV_KEYS: SidebarNavKey[] = [
  'overview',
  'admissions',
  'students',
  'staff',
  'attendance',
  'timetable',
  'exams',
  'fees',
  'payroll',
  'services',
  'notices',
  'placements',
  'reports',
  'backup',
  'settings',
];

const ALL_WING1_TABS = ['ENQUIRIES', 'ADMISSIONS', 'SIS', 'CERTIFICATES'];
const ALL_WING2_TABS = ['ATTENDANCE', 'TIMETABLE', 'STAFF_FREE', 'LMS', 'STUDENT_LEAVE'];
const ALL_WING3_TABS = [
  'HALL_TICKETS',
  'EXAMS_LIST',
  'SCHEDULES',
  'SEATING',
  'INVIGILATION_PRINTS',
  'GRADEBOOK',
  'BACKLOGS',
  'TRANSCRIPTS',
  'OBE',
  'ONLINE_EXAM',
];
const ALL_WING4_TABS = ['DUES', 'GRANTS', 'RECEIPTS', 'REFUNDS', 'EXPENSES', 'PAYMENT_SETUP'];
const ALL_WING5_TABS = ['STAFF', 'STAFF_ROLL', 'LEAVES', 'PAYROLL'];
const ALL_WING6_TABS = [
  'LIBRARY',
  'HOSTEL',
  'TRANSPORT',
  'BOOKINGS',
  'STORES',
  'INDENTS',
  'PURCHASE',
  'ASSETS',
  'REPAIRS',
  'EWASTE',
  'GATE',
];
const ALL_WING7_TABS = [
  'NOTICES',
  'MAIL_LOG',
  'PLACEMENT',
  'INTERNSHIPS',
  'APPLICATIONS',
  'EVENTS',
  'COMMITTEES',
  'ALUMNI',
  'GRIEVANCE',
];
const ALL_WING8_TABS = [
  'SETUP_MASTERS',
  'WEBSITE',
  'HOLIDAYS',
  'REGION',
  'SUBSCRIPTIONS',
  'CAMPUSES',
  'REPORT_BUILDER',
  'AUDIT_LOGS',
  'DATA_PORTABILITY',
  'RESTORE',
  'ROLLOVER',
];

const ROLE_PERMISSION_MAP: Record<UserRoleName, RolePermissionSet> = {
  'Super Admin': {
    role: 'Super Admin',
    allowedWings: ALL_WINGS,
    allowedNavKeys: ALL_NAV_KEYS,
    allowedSubTabs: {
      WING_1: ALL_WING1_TABS,
      WING_2: ALL_WING2_TABS,
      WING_3: ALL_WING3_TABS,
      WING_4: ALL_WING4_TABS,
      WING_5: ALL_WING5_TABS,
      WING_6: ALL_WING6_TABS,
      WING_7: ALL_WING7_TABS,
      WING_8: ALL_WING8_TABS,
    },
    canManageAdmin: true,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: true,
    canManageSeating: true,
    canEditAcademics: true,
    canManageAdmissions: true,
    canPublishNotices: true,
    canManagePlacements: true,
    canManageGrievances: true,
    canApproveIndents: true,
    canApprovePurchaseOrders: true,
    canManageStoresStock: true,
    canManageRepairs: true,
    isReadOnlyPortal: false,
    summary: 'Full multi-campus administration, setup, finance, HR, exams, and audit control.',
  },
  Principal: {
    role: 'Principal',
    allowedWings: ALL_WINGS,
    allowedNavKeys: ALL_NAV_KEYS,
    allowedSubTabs: {
      WING_1: ALL_WING1_TABS,
      WING_2: ALL_WING2_TABS,
      WING_3: ALL_WING3_TABS,
      WING_4: ALL_WING4_TABS,
      WING_5: ALL_WING5_TABS,
      WING_6: ALL_WING6_TABS,
      WING_7: ALL_WING7_TABS,
      WING_8: [
        'SETUP_MASTERS',
        'WEBSITE',
        'HOLIDAYS',
        'REGION',
        'REPORT_BUILDER',
        'AUDIT_LOGS',
        'DATA_PORTABILITY',
        'RESTORE',
        'ROLLOVER',
      ],
    },
    canManageAdmin: true,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: true,
    canManageSeating: true,
    canEditAcademics: true,
    canManageAdmissions: true,
    canPublishNotices: true,
    canManagePlacements: true,
    canManageGrievances: true,
    canApproveIndents: true,
    canApprovePurchaseOrders: true,
    canManageStoresStock: true,
    canManageRepairs: true,
    isReadOnlyPortal: false,
    summary: 'Executive oversight across all campus modules, approvals, reports, and accreditation.',
  },
  HOD: {
    role: 'HOD',
    allowedWings: ['WING_1', 'WING_2', 'WING_3', 'WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: [
      'overview',
      'students',
      'staff',
      'attendance',
      'timetable',
      'exams',
      'services',
      'notices',
      'placements',
    ],
    serviceNavLabel: 'Requests',
    defaultCampusTab: 'INDENTS',
    allowedSubTabs: {
      WING_1: ['SIS', 'CERTIFICATES'],
      WING_2: ALL_WING2_TABS,
      WING_3: ['HALL_TICKETS', 'SCHEDULES', 'GRADEBOOK', 'BACKLOGS', 'TRANSCRIPTS', 'OBE', 'ONLINE_EXAM'],
      WING_5: ['LEAVES', 'STAFF', 'STAFF_ROLL', 'MY_PAY'],
      WING_6: ['INDENTS', 'REPAIRS', 'ASSETS', 'BOOKINGS'],
      WING_7: ALL_WING7_TABS,
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: true,
    canManageExams: true,
    canManageSeating: false,
    canEditAcademics: true,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: true,
    canApproveIndents: true,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Department students, timetable, attendance, marks, OBE, leave approvals, and lab requests.',
  },
  Faculty: {
    role: 'Faculty',
    allowedWings: ['WING_2', 'WING_3', 'WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'attendance', 'timetable', 'exams', 'staff', 'services', 'notices'],
    staffNavLabel: 'My Leave',
    serviceNavLabel: 'Requests',
    defaultCampusTab: 'INDENTS',
    allowedSubTabs: {
      WING_2: ALL_WING2_TABS,
      WING_3: ['SCHEDULES', 'GRADEBOOK', 'OBE', 'ONLINE_EXAM'],
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['INDENTS', 'REPAIRS', 'BOOKINGS'],
      WING_7: ['NOTICES', 'INTERNSHIPS', 'EVENTS', 'COMMITTEES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: true,
    canManageSeating: false,
    canEditAcademics: true,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Daily attendance, timetable, lessons, marks, own leaves and payslip, and lab requests.',
  },
  'Exam Cell': {
    role: 'Exam Cell',
    allowedWings: ['WING_3', 'WING_5', 'WING_7'],
    allowedNavKeys: ['overview', 'exams', 'staff', 'notices'],
    staffNavLabel: 'My Leave',
    allowedSubTabs: {
      WING_3: ALL_WING3_TABS,
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_7: ['NOTICES', 'MAIL_LOG', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: true,
    canManageSeating: true,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Exam schedules, hall tickets, seating plans, invigilation, backlogs, marks, and OBE.',
  },
  Admissions: {
    role: 'Admissions',
    allowedWings: ['WING_1', 'WING_5', 'WING_7'],
    allowedNavKeys: ['overview', 'admissions', 'students', 'staff', 'notices'],
    staffNavLabel: 'My Leave',
    allowedSubTabs: {
      WING_1: ALL_WING1_TABS,
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_7: ['NOTICES', 'MAIL_LOG', 'COMMITTEES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: true,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Admission enquiries, merit list, offer letters, enrollment, no dues, and certificates.',
  },
  Accounts: {
    role: 'Accounts',
    allowedWings: ['WING_1', 'WING_4', 'WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'students', 'fees', 'payroll', 'services', 'notices'],
    serviceNavLabel: 'Purchase',
    defaultCampusTab: 'PURCHASE',
    allowedSubTabs: {
      WING_1: ['SIS', 'CERTIFICATES'],
      WING_4: ALL_WING4_TABS,
      WING_5: ['PAYROLL', 'LEAVES'],
      WING_6: ['PURCHASE', 'INDENTS', 'ASSETS'],
      WING_7: ['NOTICES', 'MAIL_LOG', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: true,
    canManageHr: true,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: true,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Fee collection, grants, receipts, refunds, expenses, payroll, and PO approvals.',
  },
  HR: {
    role: 'HR',
    allowedWings: ['WING_5', 'WING_7'],
    allowedNavKeys: ['overview', 'staff', 'payroll', 'notices'],
    allowedSubTabs: {
      WING_5: ALL_WING5_TABS,
      WING_7: ['NOTICES', 'MAIL_LOG', 'COMMITTEES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: true,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: true,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Staff directory across all campus groups, onboarding, leave approvals, and monthly payroll.',
  },
  Placement: {
    role: 'Placement',
    allowedWings: ['WING_1', 'WING_5', 'WING_7'],
    allowedNavKeys: ['overview', 'students', 'placements', 'staff', 'notices'],
    staffNavLabel: 'My Leave',
    allowedSubTabs: {
      WING_1: ['SIS'],
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_7: ['PLACEMENT', 'INTERNSHIPS', 'APPLICATIONS', 'EVENTS', 'ALUMNI', 'NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: true,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Campus placement drives, student eligibility checks, job offers, and alumni network.',
  },
  Librarian: {
    role: 'Librarian',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Library',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'LIBRARY',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['LIBRARY', 'INDENTS', 'REPAIRS'],
      WING_7: ['NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Library search, book issue and return, late fines, requests, and notices.',
  },
  Warden: {
    role: 'Warden',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Hostel',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'HOSTEL',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['HOSTEL', 'INDENTS', 'REPAIRS'],
      WING_7: ['NOTICES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: true,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Hostel rooms, student beds, night check, out passes, repairs, and notices.',
  },
  Transport: {
    role: 'Transport',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Transport',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'TRANSPORT',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['TRANSPORT', 'INDENTS', 'REPAIRS'],
      WING_7: ['NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: true,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Bus routes, riders, bus passes, fuel and paper logs, repairs, and notices.',
  },
  Security: {
    role: 'Security',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Gate',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'GATE',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['GATE', 'REPAIRS'],
      WING_7: ['NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Main gate visitor passes, item in/out log, student out-pass check, and notices.',
  },
  Stores: {
    role: 'Stores',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Stores',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'INDENTS',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['INDENTS', 'STORES', 'PURCHASE', 'ASSETS', 'EWASTE'],
      WING_7: ['NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: true,
    canApprovePurchaseOrders: false,
    canManageStoresStock: true,
    canManageRepairs: false,
    isReadOnlyPortal: false,
    summary: 'Material requests, stock issuing, purchase orders, vendors, GRN slips, and assets.',
  },
  Maintenance: {
    role: 'Maintenance',
    allowedWings: ['WING_5', 'WING_6', 'WING_7'],
    allowedNavKeys: ['overview', 'services', 'staff', 'notices'],
    serviceNavLabel: 'Repairs',
    staffNavLabel: 'My Leave',
    defaultCampusTab: 'REPAIRS',
    allowedSubTabs: {
      WING_5: ['LEAVES', 'MY_PAY'],
      WING_6: ['REPAIRS', 'ASSETS', 'INDENTS', 'EWASTE'],
      WING_7: ['NOTICES'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: true,
    isReadOnlyPortal: false,
    summary: 'Repair tickets, technician assignment, spare part requests, assets, and AMC checks.',
  },
  Staff: {
    role: 'Staff',
    allowedWings: ['WING_7'],
    allowedNavKeys: ['overview', 'notices'],
    allowedSubTabs: {
      WING_7: ['NOTICES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: true,
    isStaffPortal: true,
    summary: 'Personal staff self-service portal for own leaves, shift, payslips, requests, and repairs.',
  },
  Student: {
    role: 'Student',
    allowedWings: ['WING_2', 'WING_3', 'WING_4', 'WING_7'],
    allowedNavKeys: ['overview', 'attendance', 'timetable', 'exams', 'fees', 'notices', 'placements'],
    allowedSubTabs: {
      WING_2: ['ATTENDANCE', 'TIMETABLE', 'LMS', 'STUDENT_LEAVE'],
      WING_3: ['HALL_TICKETS', 'SCHEDULES', 'GRADEBOOK', 'BACKLOGS', 'TRANSCRIPTS', 'ONLINE_EXAM'],
      WING_4: ['DUES', 'GRANTS', 'RECEIPTS', 'REFUNDS'],
      WING_7: ['NOTICES', 'PLACEMENT', 'INTERNSHIPS', 'EVENTS', 'COMMITTEES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: true,
    isStudentOrParentPortal: true,
    summary: 'Personal student portal for attendance, lessons, leaves, exams, fees, grants, hostel, bus, events, and jobs.',
  },
  Parent: {
    role: 'Parent',
    allowedWings: ['WING_2', 'WING_3', 'WING_4', 'WING_7'],
    allowedNavKeys: ['overview', 'attendance', 'timetable', 'exams', 'fees', 'notices'],
    allowedSubTabs: {
      WING_2: ['ATTENDANCE', 'TIMETABLE', 'STUDENT_LEAVE'],
      WING_3: ['HALL_TICKETS', 'SCHEDULES', 'GRADEBOOK', 'TRANSCRIPTS'],
      WING_4: ['DUES', 'GRANTS', 'RECEIPTS', 'REFUNDS'],
      WING_7: ['NOTICES', 'EVENTS', 'COMMITTEES', 'GRIEVANCE'],
    },
    canManageAdmin: false,
    canManageFinance: false,
    canManageHr: false,
    canManageExams: false,
    canManageSeating: false,
    canEditAcademics: false,
    canManageAdmissions: false,
    canPublishNotices: false,
    canManagePlacements: false,
    canManageGrievances: false,
    canApproveIndents: false,
    canApprovePurchaseOrders: false,
    canManageStoresStock: false,
    canManageRepairs: false,
    isReadOnlyPortal: true,
    isStudentOrParentPortal: true,
    summary: 'Parent portal for monitoring ward attendance, timetable, hall tickets, fee receipts, marks, and notices.',
  },
};

export function getRolePermissions(role: UserRoleName | string): RolePermissionSet {
  const normalized = normalizeUserRole(role);
  return ROLE_PERMISSION_MAP[normalized] ?? ROLE_PERMISSION_MAP['Super Admin'];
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
    lessonPlans: [],
    assignmentSubmissions: [],
    studentLeaves: [],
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
    backlogRegistrations: [],
    examRechecks: [],
    transcriptArchive: [],
    feeStructures: [],
    feeDues: [],
    feePayments: [],
    feeRefunds: [],
    ledgerExpenses: [],
    scholarships: [],
    employees: [],
    employeeLeaves: [],
    staffAttendance: [],
    staffShifts: [],
    payrollRuns: [],
    libraryBooks: [],
    hostelRooms: [],
    hostelRollCalls: [],
    hostelGatePasses: [],
    transportRoutes: [],
    busLogs: [],
    storeItems: [],
    vendors: [],
    materialIndents: [],
    purchaseOrders: [],
    campusAssets: [],
    repairTickets: [],
    amcSchedules: [],
    gateVisitors: [],
    gateMaterials: [],
    facilityBookings: [],
    noDuesRecords: [],
    holidays: [],
    websiteConfig: {
      published: true,
      customDomain: '',
      siteSlug: shortCode.toLowerCase(),
      urlMode: 'SUBDOMAIN',
      whiteLabelMode: true,
      layoutTemplate:
        input.instituteType === 'SCHOOL'
          ? 'K12_SCHOOL'
          : input.instituteType === 'UNIVERSITY'
            ? 'CLASSIC_UNIVERSITY'
            : input.instituteType === 'TRAINING'
              ? 'COACHING_ACADEMY'
              : 'MODERN_COLLEGE',
      theme: 'CLASSIC_TEAL',
      customPrimaryHex: '#167c73',
      customAccentHex: '#0f4c5c',
      tagline: `Official Campus Portal of ${newTenant.name}`,
      aboutText: `${newTenant.name} (${input.city}, ${profile.countryName}) delivers modern education with transparent academics, labs, and student support.`,
      contactEmail: `admissions@${shortCode.toLowerCase()}.edu`,
      contactPhone: `+${profile.callingCode} 0000 000000`,
      address: `${input.city}, ${profile.countryName}`,
      admissionsOpen: true,
      showPlacements: true,
      showFeeSummary: true,
      showPublicTenders: false,
      heroBannerStyle:
        input.instituteType === 'SCHOOL'
          ? 'SCHOOL'
          : input.instituteType === 'TRAINING'
            ? 'ACADEMY'
            : 'CAMPUS',
    },
    notices: [
      {
        id: `not-welcome-${Date.now().toString(36)}`,
        title: `Welcome to ${newTenant.name} ERP Workspace`,
        body: `Blank campus ready for ${newTenant.name} (${profile.countryName} · ${profile.currencyCode}). Open Settings → Setup to add your ${getInstituteTerminology(input.instituteType).unitPlural.toLowerCase()}, staff, subjects, and fees.`,
        category: 'Circular',
        targetRoles: ['Super Admin', 'Principal'],
        channel: 'Portal',
        showOnWebsite: true,
        publishedAt: nowIso,
      },
    ],
    officeMail: [],
    internships: [],
    studentProjects: [],
    committees: [],
    campusEvents: [],
    alertLogs: [],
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
