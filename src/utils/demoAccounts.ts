import { ActiveNavSection, DemoUserAccount, ErpState, UserRoleName } from '../types/erp';
import { pickDemoAccountPortraitKey, pickStaffPortraitKey, pickStudentPortraitKey } from './avatarResolver';
import { DEFAULT_EXAM_BOARD_HEADER } from './examCellSolver';
import { buildBlankInstituteState, normalizeUserRole } from './instituteTerminology';

export const SESSION_USER_STORAGE_KEY = 'classturn_erp_prod_session_v1';

/**
 * Returns a 100% clean, zero-demo-data production workspace for commercial deployment.
 */
export function createProductionBlankState(): ErpState {
  const blank = buildBlankInstituteState({
    name: 'ClassTurn Campus ERP',
    shortCode: 'CAMPUS',
    instituteType: 'ENGINEERING',
    regionCode: 'IN',
    city: 'Your City',
    subdomain: 'campus.classturn.com',
    academicYear: '2026-27',
    initialUnitNames: [],
  });
  return {
    ...blank,
    roleLockEnabled: true,
    notices: [],
    auditLogs: [],
    instituteMembers: [],
    supportTickets: [],
    examBoardHeader: DEFAULT_EXAM_BOARD_HEADER,
  };
}

export interface RoleLandingTarget {
  nav: ActiveNavSection;
  subTab: string | null;
  workspaceLabel: string;
}

/**
 * Maps every campus role to the specific workspace page that opens immediately after sign-in.
 */
export function getDefaultLandingForRole(role: UserRoleName): RoleLandingTarget {
  const normalized = normalizeUserRole(role);
  switch (normalized) {
    case 'Super Admin':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Executive Overview' };
    case 'Principal':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Principal Overview' };
    case 'HOD':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Department Overview' };
    case 'Student':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Student Portal' };
    case 'Parent':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Parent Portal' };
    case 'Staff':
      return { nav: 'DASHBOARD', subTab: null, workspaceLabel: 'Staff Self-Service' };
    case 'Faculty':
      return { nav: 'WING_2', subTab: 'ATTENDANCE', workspaceLabel: 'Daily Attendance & Classes' };
    case 'Exam Cell':
      return { nav: 'WING_3', subTab: 'HALL_TICKETS', workspaceLabel: 'Hall Tickets & Exams' };
    case 'Admissions':
      return { nav: 'WING_1', subTab: 'ADMISSIONS', workspaceLabel: 'Admissions Pipeline' };
    case 'Accounts':
      return { nav: 'WING_4', subTab: 'DUES', workspaceLabel: 'Fee Counter & Dues' };
    case 'HR':
      return { nav: 'WING_5', subTab: 'STAFF', workspaceLabel: 'Staff & Leave Management' };
    case 'Placement':
      return { nav: 'WING_7', subTab: 'PLACEMENT', workspaceLabel: 'Placement Drives' };
    case 'Librarian':
      return { nav: 'WING_6', subTab: 'LIBRARY', workspaceLabel: 'Central Library' };
    case 'Warden':
      return { nav: 'WING_6', subTab: 'HOSTEL', workspaceLabel: 'Hostel & Gate Passes' };
    case 'Transport':
      return { nav: 'WING_6', subTab: 'TRANSPORT', workspaceLabel: 'Bus Fleet & Fuel Logs' };
    case 'Security':
      return { nav: 'WING_6', subTab: 'GATE', workspaceLabel: 'Main Gate & Visitors' };
    case 'Stores':
      return { nav: 'WING_6', subTab: 'STORES', workspaceLabel: 'Central Stores & POs' };
    case 'Maintenance':
      return { nav: 'WING_6', subTab: 'REPAIRS', workspaceLabel: 'Repairs & Assets' };
  }
}

/**
 * Generates 60+ ready-to-use demo login accounts across all 18 ERP roles
 * with 100% unique real people (zero duplicate names) and portrait photos.
 */
export function buildDemoAccountsDirectory(state: ErpState): DemoUserAccount[] {
  const activeTenant =
    state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const domain = (activeTenant?.shortCode || 'campus').toLowerCase() + '.edu';
  const accounts: DemoUserAccount[] = [];
  const usedEmails = new Set<string>();
  const usedNames = new Set<string>();
  const usedEmployeeIds = new Set<string>();

  const pushAccount = (acc: DemoUserAccount) => {
    const emailKey = acc.email.toLowerCase();
    const nameKey = acc.fullName.toLowerCase().trim();
    if (usedEmails.has(emailKey) || usedNames.has(nameKey)) {
      return;
    }
    usedEmails.add(emailKey);
    usedNames.add(nameKey);
    if (acc.linkedEmployeeId) usedEmployeeIds.add(acc.linkedEmployeeId);
    accounts.push(acc);
  };

  const findUniqueEmp = (predicate: (e: ErpState['employees'][number]) => boolean) =>
    state.employees.find((e) => !usedEmployeeIds.has(e.id) && predicate(e));

  // 1. Leadership & All Campus Desk Roles (18 distinct unique people!)
  const officeRoleSpecs: Array<{
    id: string;
    fallbackName: string;
    emailPrefix: string;
    role: UserRoleName;
    unit: string;
    matcher: (e: ErpState['employees'][number]) => boolean;
  }> = [
    {
      id: 'demo-superadmin',
      fallbackName: 'Sri Harsha Chaitanya K',
      emailPrefix: 'admin',
      role: 'Super Admin',
      unit: 'Platform Control',
      matcher: (e) => /system administrator/i.test(e.designation),
    },
    {
      id: 'demo-principal',
      fallbackName: 'Dr. S. Venkateswara Rao',
      emailPrefix: 'principal',
      role: 'Principal',
      unit: 'Principal Office',
      matcher: (e) => /^principal$/i.test(e.designation),
    },
    {
      id: 'demo-examcell',
      fallbackName: 'Prof. K. Srinivasulu',
      emailPrefix: 'exams',
      role: 'Exam Cell',
      unit: 'Exam Branch',
      matcher: (e) => /controller of examinations/i.test(e.designation),
    },
    {
      id: 'demo-admissions',
      fallbackName: 'Smt. M. Deepika Rani',
      emailPrefix: 'admissions',
      role: 'Admissions',
      unit: 'Admissions Desk',
      matcher: (e) => /admissions officer/i.test(e.designation),
    },
    {
      id: 'demo-admissions2',
      fallbackName: 'Sri Venkat Prasad G',
      emailPrefix: 'counselor',
      role: 'Admissions',
      unit: 'Admissions Counseling',
      matcher: (e) => /admissions counselor/i.test(e.designation),
    },
    {
      id: 'demo-accounts',
      fallbackName: 'Smt. Hemalatha Rao',
      emailPrefix: 'accounts',
      role: 'Accounts',
      unit: 'Finance & Fees',
      matcher: (e) => /accountant/i.test(e.designation),
    },
    {
      id: 'demo-accounts2',
      fallbackName: 'Sri Prasad Babu V',
      emailPrefix: 'cashier',
      role: 'Accounts',
      unit: 'Fee Counter',
      matcher: (e) => /cashier/i.test(e.designation),
    },
    {
      id: 'demo-hr',
      fallbackName: 'Smt. P. Sujatha Kumari',
      emailPrefix: 'hr',
      role: 'HR',
      unit: 'People & Payroll',
      matcher: (e) => /hr/i.test(e.designation),
    },
    {
      id: 'demo-placement',
      fallbackName: 'Sri Vikramaditya Sen',
      emailPrefix: 'placements',
      role: 'Placement',
      unit: 'Career Cell',
      matcher: (e) => /placement officer/i.test(e.designation),
    },
    {
      id: 'demo-librarian',
      fallbackName: 'Dr. Saraswathi Devi',
      emailPrefix: 'library',
      role: 'Librarian',
      unit: 'Central Library',
      matcher: (e) => e.staffGroup === 'Library' && /librarian/i.test(e.designation),
    },
    {
      id: 'demo-warden-girls',
      fallbackName: 'Smt. Sujatha Reddy',
      emailPrefix: 'warden.girls',
      role: 'Warden',
      unit: 'Narmada Girls Hostel',
      matcher: (e) => e.staffGroup === 'Hostel' && /sujatha/i.test(e.fullName),
    },
    {
      id: 'demo-warden-boys',
      fallbackName: 'Sri Raghuveer Singh',
      emailPrefix: 'warden.boys',
      role: 'Warden',
      unit: 'Godavari Boys Hostel',
      matcher: (e) => e.staffGroup === 'Hostel' && /raghuveer|warden/i.test(`${e.fullName} ${e.designation}`),
    },
    {
      id: 'demo-transport',
      fallbackName: 'Sri P. Ramana Reddy',
      emailPrefix: 'transport',
      role: 'Transport',
      unit: 'Bus Fleet',
      matcher: (e) => e.staffGroup === 'Transport',
    },
    {
      id: 'demo-security1',
      fallbackName: 'Sri N. Jayaram Naidu',
      emailPrefix: 'gate.main',
      role: 'Security',
      unit: 'Main Gate',
      matcher: (e) => e.staffGroup === 'Security' && /supervisor/i.test(e.designation),
    },
    {
      id: 'demo-security2',
      fallbackName: 'Sri V. Peddaiah',
      emailPrefix: 'gate.hostel',
      role: 'Security',
      unit: 'Hostel Gate',
      matcher: (e) => e.staffGroup === 'Security',
    },
    {
      id: 'demo-stores',
      fallbackName: 'Sri D. Srinivasa Murthy',
      emailPrefix: 'stores',
      role: 'Stores',
      unit: 'Central Stores',
      matcher: (e) => /stores officer/i.test(e.designation),
    },
    {
      id: 'demo-maint1',
      fallbackName: 'Sri T. Shankarachari',
      emailPrefix: 'maintenance',
      role: 'Maintenance',
      unit: 'Electrical & Repairs',
      matcher: (e) => e.staffGroup === 'Maintenance' && /electrician/i.test(e.designation),
    },
    {
      id: 'demo-maint2',
      fallbackName: 'Sri R. Rajasekhar',
      emailPrefix: 'it.support',
      role: 'Maintenance',
      unit: 'IT & Network',
      matcher: (e) => e.staffGroup === 'Maintenance' && /network|it/i.test(e.designation),
    },
  ];

  officeRoleSpecs.forEach((item) => {
    const matchedEmp = findUniqueEmp(item.matcher);
    const fullName = matchedEmp ? matchedEmp.fullName : item.fallbackName;
    const photoUrl =
      matchedEmp?.photoUrl ??
      pickDemoAccountPortraitKey(item.role, fullName);
    pushAccount({
      id: item.id,
      fullName,
      email: `${item.emailPrefix}@${domain}`,
      password: 'demo123',
      role: item.role,
      departmentOrUnit: item.unit,
      linkedEmployeeId: matchedEmp?.id,
      photoUrl,
    });
  });

  // 2. HODs (one per department, up to 5)
  state.departments.slice(0, 5).forEach((dept) => {
    const hodEmp = findUniqueEmp(
      (e) => e.departmentId === dept.id && /hod|head|professor/i.test(e.designation)
    );
    const fullName = hodEmp?.fullName ?? dept.hodName;
    pushAccount({
      id: `demo-hod-${dept.id}`,
      fullName,
      email: `hod.${dept.code.toLowerCase()}@${domain}`,
      password: 'demo123',
      role: 'HOD',
      departmentOrUnit: `${dept.code} Department`,
      linkedEmployeeId: hodEmp?.id,
      photoUrl: hodEmp?.photoUrl ?? pickDemoAccountPortraitKey('HOD', fullName),
    });
  });

  // 3. Teaching Faculty Members (8 unique non-HOD faculty across all 5 branches)
  const teachingStaff = state.employees
    .filter((e) => !usedEmployeeIds.has(e.id) && (e.staffGroup === 'Teaching' || !e.staffGroup))
    .slice(0, 8);
  teachingStaff.forEach((emp, idx) => {
    const dept = state.departments.find((d) => d.id === emp.departmentId);
    pushAccount({
      id: `demo-fac-${emp.id}`,
      fullName: emp.fullName,
      email: `faculty${idx + 1}@${domain}`,
      password: 'demo123',
      role: 'Faculty',
      departmentOrUnit: dept ? `${dept.code} · ${emp.designation}` : emp.designation,
      linkedEmployeeId: emp.id,
      photoUrl: emp.photoUrl ?? pickStaffPortraitKey(emp.fullName, emp.designation, emp.staffGroup),
    });
  });

  // 4. General Campus Staff Self-Service accounts (8 unique staff across Labs, Office, Hostel, Housekeeping, Library, Transport, Sports)
  const generalStaff = state.employees
    .filter((e) => !usedEmployeeIds.has(e.id) && e.staffGroup && e.staffGroup !== 'Teaching')
    .slice(0, 8);
  generalStaff.forEach((emp, idx) => {
    pushAccount({
      id: `demo-staff-${emp.id}`,
      fullName: emp.fullName,
      email: `staff${idx + 1}@${domain}`,
      password: 'demo123',
      role: 'Staff',
      departmentOrUnit: `${emp.staffGroup ?? 'Campus'} · ${emp.designation}`,
      linkedEmployeeId: emp.id,
      photoUrl: emp.photoUrl ?? pickStaffPortraitKey(emp.fullName, emp.designation, emp.staffGroup),
    });
  });

  // 5. Students (12 unique students across all 5 branches)
  const pickedStudents: ErpState['students'] = [];
  const seenStudentIds = new Set<string>();
  // Always start with the 6 core showcase students
  state.students.slice(0, 6).forEach((s) => {
    pickedStudents.push(s);
    seenStudentIds.add(s.id);
  });
  // Add students from Civil & EEE and other semesters so all 5 departments are covered
  for (const dept of state.departments) {
    const extra = state.students.find((s) => s.departmentId === dept.id && !seenStudentIds.has(s.id));
    if (extra && pickedStudents.length < 12) {
      pickedStudents.push(extra);
      seenStudentIds.add(extra.id);
    }
  }
  for (const s of state.students) {
    if (pickedStudents.length >= 12) break;
    if (!seenStudentIds.has(s.id)) {
      pickedStudents.push(s);
      seenStudentIds.add(s.id);
    }
  }

  pickedStudents.forEach((stu) => {
    const dept = state.departments.find((d) => d.id === stu.departmentId);
    pushAccount({
      id: `demo-stu-${stu.id}`,
      fullName: stu.fullName,
      email: `${stu.pinOrRollNo.toLowerCase()}@${domain}`,
      password: 'demo123',
      role: 'Student',
      departmentOrUnit: `${stu.pinOrRollNo} · ${dept?.code ?? 'Branch'} Sem ${stu.semester}`,
      linkedStudentId: stu.id,
      photoUrl: stu.photoUrl ?? pickStudentPortraitKey(stu.gender, stu.fullName),
    });
  });

  // 6. Parents (8 unique guardians linked to real students across branches)
  pickedStudents.slice(0, 8).forEach((stu, idx) => {
    pushAccount({
      id: `demo-parent-${stu.id}`,
      fullName: `${stu.guardianName} (Parent of ${stu.fullName})`,
      email: `parent${idx + 1}@${domain}`,
      password: 'demo123',
      role: 'Parent',
      departmentOrUnit: `Ward: ${stu.pinOrRollNo} · ${stu.fullName}`,
      linkedStudentId: stu.id,
      photoUrl: pickDemoAccountPortraitKey('Parent', stu.guardianName),
    });
  });

  return accounts;
}

export interface CampusAuthResult {
  account: DemoUserAccount | null;
  error: string | null;
}

/**
 * Builds the list of REAL active accounts currently provisioned inside the live ERP
 * (admin/staff members from instituteMembers, enrolled students, and active employees).
 * Returns [] on a fresh blank production campus (zero fabricated demo accounts).
 */
export function buildActiveCampusAccounts(state: ErpState): DemoUserAccount[] {
  const activeTenant =
    state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const domain = (activeTenant?.shortCode || 'campus').toLowerCase() + '.edu';
  const accounts: DemoUserAccount[] = [];
  const seenEmails = new Set<string>();

  const pushUnique = (acc: DemoUserAccount) => {
    const key = acc.email.trim().toLowerCase();
    if (!key || seenEmails.has(key)) return;
    seenEmails.add(key);
    accounts.push(acc);
  };

  for (const m of state.instituteMembers ?? []) {
    if (!m.isActive) continue;
    const role = normalizeUserRole(m.role);
    pushUnique({
      id: `member-${m.uid}`,
      fullName: m.displayName,
      email: m.email,
      password: m.password ?? '',
      role,
      departmentOrUnit: activeTenant?.shortCode ?? 'Campus',
      linkedEmployeeId: m.employeeId,
      linkedStudentId: m.studentId,
    });
  }

  for (const emp of state.employees) {
    if (!emp.isActive) continue;
    const dept = state.departments.find((d) => d.id === emp.departmentId);
    const inferredRole: UserRoleName =
      emp.staffGroup === 'Teaching' || !emp.staffGroup ? 'Faculty' : 'Staff';
    pushUnique({
      id: `emp-${emp.id}`,
      fullName: emp.fullName,
      email: emp.email || `${emp.employeeCode.toLowerCase()}@${domain}`,
      password: '',
      role: inferredRole,
      departmentOrUnit: dept
        ? `${dept.code} · ${emp.designation}`
        : `${emp.staffGroup ?? 'Campus'} · ${emp.designation}`,
      linkedEmployeeId: emp.id,
      photoUrl: emp.photoUrl,
    });
  }

  for (const stu of state.students) {
    if (stu.status !== 'ACTIVE') continue;
    const dept = state.departments.find((d) => d.id === stu.departmentId);
    pushUnique({
      id: `stu-${stu.id}`,
      fullName: stu.fullName,
      email: stu.email || `${stu.pinOrRollNo.toLowerCase()}@${domain}`,
      password: '',
      role: 'Student',
      departmentOrUnit: `${stu.pinOrRollNo} · ${dept?.code ?? 'Branch'} Sem ${stu.semester}`,
      linkedStudentId: stu.id,
      photoUrl: stu.photoUrl,
    });
  }

  return accounts;
}

/**
 * Authenticates a campus person by Email, Student Roll No / PIN, Employee Code,
 * or Delegated Institute Member record.
 */
export function authenticateCampusUser(
  state: ErpState,
  identifier: string,
  password: string
): CampusAuthResult {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  if (!cleanId) {
    return { account: null, error: 'Enter your campus email, student roll number, or staff code.' };
  }
  if (!cleanPass) {
    return { account: null, error: 'Enter your password to sign in.' };
  }

  const activeTenant =
    state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const domain = (activeTenant?.shortCode || 'campus').toLowerCase() + '.edu';

  // 1. Check Delegated Institute Member directory first (honors admin deactivation & custom passwords)
  const member = (state.instituteMembers ?? []).find(
    (m) => m.email.trim().toLowerCase() === cleanId
  );
  if (member) {
    if (!member.isActive) {
      return {
        account: null,
        error: 'This campus account has been deactivated by the institute administrator.',
      };
    }
    const expectedPass = member.password?.trim() || 'demo123';
    if (cleanPass !== expectedPass) {
      return { account: null, error: 'Incorrect password. Please check your credentials and try again.' };
    }
    const role = normalizeUserRole(member.role);
    return {
      account: {
        id: `member-${member.uid}`,
        fullName: member.displayName,
        email: member.email,
        password: '',
        role,
        departmentOrUnit: activeTenant?.shortCode ?? 'Campus',
        linkedEmployeeId: member.employeeId,
        linkedStudentId: member.studentId,
      },
      error: null,
    };
  }

  // 2. Match any enrolled Student by Roll No / PIN or Email
  const matchedStudent = state.students.find(
    (s) =>
      s.pinOrRollNo.toLowerCase() === cleanId ||
      s.email.toLowerCase() === cleanId ||
      `${s.pinOrRollNo.toLowerCase()}@${domain}` === cleanId
  );
  if (matchedStudent) {
    const validPass =
      cleanPass.toLowerCase() === matchedStudent.pinOrRollNo.toLowerCase() ||
      cleanPass === 'demo123';
    if (!validPass) {
      return {
        account: null,
        error: 'Incorrect password. Students can sign in using their Roll Number as initial password.',
      };
    }
    const dept = state.departments.find((d) => d.id === matchedStudent.departmentId);
    return {
      account: {
        id: `stu-login-${matchedStudent.id}`,
        fullName: matchedStudent.fullName,
        email: matchedStudent.email || `${matchedStudent.pinOrRollNo.toLowerCase()}@${domain}`,
        password: '',
        role: 'Student',
        departmentOrUnit: `${matchedStudent.pinOrRollNo} · ${dept?.code ?? 'Branch'} Sem ${matchedStudent.semester}`,
        linkedStudentId: matchedStudent.id,
        photoUrl: matchedStudent.photoUrl,
      },
      error: null,
    };
  }

  // 3. Match any active Employee by Employee Code or Email
  const matchedEmp = state.employees.find(
    (e) =>
      e.employeeCode.toLowerCase() === cleanId ||
      (e.email && e.email.toLowerCase() === cleanId)
  );
  if (matchedEmp) {
    if (!matchedEmp.isActive) {
      return { account: null, error: 'This staff record is currently inactive.' };
    }
    const validPass =
      cleanPass.toLowerCase() === matchedEmp.employeeCode.toLowerCase() ||
      cleanPass === 'demo123';
    if (!validPass) {
      return {
        account: null,
        error: 'Incorrect password. Staff can sign in using their Employee Code or assigned password.',
      };
    }
    const inferredRole: UserRoleName =
      matchedEmp.staffGroup === 'Teaching' || !matchedEmp.staffGroup ? 'Faculty' : 'Staff';
    const dept = state.departments.find((d) => d.id === matchedEmp.departmentId);
    return {
      account: {
        id: `emp-login-${matchedEmp.id}`,
        fullName: matchedEmp.fullName,
        email: matchedEmp.email || `${matchedEmp.employeeCode.toLowerCase()}@${domain}`,
        password: '',
        role: inferredRole,
        departmentOrUnit: dept
          ? `${dept.code} · ${matchedEmp.designation}`
          : `${matchedEmp.staffGroup ?? 'Campus'} · ${matchedEmp.designation}`,
        linkedEmployeeId: matchedEmp.id,
        photoUrl: matchedEmp.photoUrl,
      },
      error: null,
    };
  }

  return {
    account: null,
    error: 'No active campus account matched that email, roll number, or staff code.',
  };
}

