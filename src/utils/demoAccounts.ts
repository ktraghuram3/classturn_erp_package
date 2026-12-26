import { DemoUserAccount, ErpState, UserRoleName } from '../types/erp';

/**
 * Generates 40+ ready-to-use demo login accounts across all 18 ERP roles
 * using the active institute's real students, staff, and domain so users can test
 * realistic account-based sign-in globally without manual setup.
 */
export function buildDemoAccountsDirectory(state: ErpState): DemoUserAccount[] {
  const activeTenant =
    state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const domain = (activeTenant?.shortCode || 'campus').toLowerCase() + '.edu';
  const accounts: DemoUserAccount[] = [];

  const pushAccount = (acc: DemoUserAccount) => {
    if (!accounts.some((a) => a.email === acc.email)) {
      accounts.push(acc);
    }
  };

  // 1. Leadership & Core Office Accounts
  const fixedOfficeRoles: Array<{
    id: string;
    fullName: string;
    emailPrefix: string;
    role: UserRoleName;
    unit: string;
    empHint?: string;
  }> = [
    { id: 'demo-superadmin', fullName: 'Campus System Admin', emailPrefix: 'admin', role: 'Super Admin', unit: 'Platform Control' },
    { id: 'demo-principal', fullName: 'Dr. S. Venkateswara Rao', emailPrefix: 'principal', role: 'Principal', unit: 'Principal Office' },
    { id: 'demo-examcell', fullName: 'Prof. K. Srinivasulu', emailPrefix: 'exams', role: 'Exam Cell', unit: 'Exam Branch' },
    { id: 'demo-admissions', fullName: 'M. Deepika', emailPrefix: 'admissions', role: 'Admissions', unit: 'Admissions Desk' },
    { id: 'demo-accounts', fullName: 'R. Subramanyam', emailPrefix: 'accounts', role: 'Accounts', unit: 'Finance & Fees' },
    { id: 'demo-accounts2', fullName: 'L. Kavitha', emailPrefix: 'cashier', role: 'Accounts', unit: 'Fee Counter' },
    { id: 'demo-hr', fullName: 'Smt. P. Sujatha', emailPrefix: 'hr', role: 'HR', unit: 'People & Payroll' },
    { id: 'demo-placement', fullName: 'Dr. N. Arvind Kumar', emailPrefix: 'placements', role: 'Placement', unit: 'Career Cell' },
    { id: 'demo-librarian', fullName: 'V. Narasimha Murthy', emailPrefix: 'library', role: 'Librarian', unit: 'Central Library', empHint: 'Library' },
    { id: 'demo-warden1', fullName: 'Sri M. Venkat Reddy', emailPrefix: 'warden.boys', role: 'Warden', unit: 'Boys Hostel', empHint: 'Hostel' },
    { id: 'demo-warden2', fullName: 'Smt. G. Padmaja', emailPrefix: 'warden.girls', role: 'Warden', unit: 'Girls Hostel', empHint: 'Hostel' },
    { id: 'demo-transport', fullName: 'Sri B. Ravi Kumar', emailPrefix: 'transport', role: 'Transport', unit: 'Bus Fleet', empHint: 'Transport' },
    { id: 'demo-security1', fullName: 'Sri K. Nagaraju', emailPrefix: 'gate.main', role: 'Security', unit: 'Main Gate', empHint: 'Security' },
    { id: 'demo-security2', fullName: 'Sri P. Mohan', emailPrefix: 'gate.hostel', role: 'Security', unit: 'Hostel Gate', empHint: 'Security' },
    { id: 'demo-stores', fullName: 'Sri D. Srinivas', emailPrefix: 'stores', role: 'Stores', unit: 'Central Stores', empHint: 'Administration' },
    { id: 'demo-maint1', fullName: 'Sri T. Shankarachari', emailPrefix: 'maintenance', role: 'Maintenance', unit: 'Electrical & Repairs', empHint: 'Maintenance' },
    { id: 'demo-maint2', fullName: 'Sri R. Raju', emailPrefix: 'it.support', role: 'Maintenance', unit: 'IT & Network', empHint: 'Maintenance' },
  ];

  fixedOfficeRoles.forEach((item) => {
    const matchedEmp = item.empHint
      ? state.employees.find((e) => e.staffGroup === item.empHint)
      : state.employees[0];
    pushAccount({
      id: item.id,
      fullName: matchedEmp && item.empHint ? matchedEmp.fullName : item.fullName,
      email: `${item.emailPrefix}@${domain}`,
      password: 'demo123',
      role: item.role,
      departmentOrUnit: item.unit,
      linkedEmployeeId: matchedEmp?.id,
    });
  });

  // 2. HODs (one per department, up to 5)
  state.departments.slice(0, 5).forEach((dept) => {
    const hodEmp = state.employees.find(
      (e) => e.departmentId === dept.id && /hod|head|professor/i.test(e.designation)
    );
    pushAccount({
      id: `demo-hod-${dept.id}`,
      fullName: hodEmp?.fullName ?? dept.hodName,
      email: `hod.${dept.code.toLowerCase()}@${domain}`,
      password: 'demo123',
      role: 'HOD',
      departmentOrUnit: `${dept.code} Department`,
      linkedEmployeeId: hodEmp?.id,
    });
  });

  // 3. Faculty Members (6 teachers across branches)
  const teachingStaff = state.employees
    .filter((e) => e.staffGroup === 'Teaching' || !e.staffGroup)
    .slice(0, 6);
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
    });
  });

  // 4. General Staff Self-Service accounts (4 employees across labs/housekeeping/admin)
  const generalStaff = state.employees
    .filter((e) => e.staffGroup && e.staffGroup !== 'Teaching')
    .slice(0, 4);
  generalStaff.forEach((emp, idx) => {
    pushAccount({
      id: `demo-staff-${emp.id}`,
      fullName: emp.fullName,
      email: `staff${idx + 1}@${domain}`,
      password: 'demo123',
      role: 'Staff',
      departmentOrUnit: `${emp.staffGroup ?? 'Campus'} · ${emp.designation}`,
      linkedEmployeeId: emp.id,
    });
  });

  // 5. Students (10 students across branches)
  state.students.slice(0, 10).forEach((stu) => {
    const dept = state.departments.find((d) => d.id === stu.departmentId);
    pushAccount({
      id: `demo-stu-${stu.id}`,
      fullName: stu.fullName,
      email: `${stu.pinOrRollNo.toLowerCase()}@${domain}`,
      password: 'demo123',
      role: 'Student',
      departmentOrUnit: `${stu.pinOrRollNo} · ${dept?.code ?? 'Branch'} Sem ${stu.semester}`,
      linkedStudentId: stu.id,
    });
  });

  // 6. Parents (6 parents linked to real students)
  state.students.slice(0, 6).forEach((stu, idx) => {
    pushAccount({
      id: `demo-parent-${stu.id}`,
      fullName: `${stu.guardianName} (Parent of ${stu.fullName})`,
      email: `parent${idx + 1}@${domain}`,
      password: 'demo123',
      role: 'Parent',
      departmentOrUnit: `Ward: ${stu.pinOrRollNo} · ${stu.fullName}`,
      linkedStudentId: stu.id,
    });
  });

  return accounts;
}
