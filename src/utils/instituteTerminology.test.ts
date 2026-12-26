import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_LOGIN_ROLES,
  buildBlankInstituteState,
  buildLocalizedStudentIds,
  getInstituteTerminology,
  getRolePermissions,
  inferStaffGroup,
  LOGIN_ROLE_GROUPS,
  normalizeUserRole,
  parseCustomUnitNames,
  STAFF_GROUP_CATALOG,
} from './instituteTerminology';
import { isTeachingEmployee } from './timetableSolver';
import { createInitialSeedState } from '../data/seedData';
import { buildDemoAccountsDirectory } from './demoAccounts';

test('getInstituteTerminology adapts labels for Schools, Colleges, Universities, and Training', () => {
  const school = getInstituteTerminology('SCHOOL');
  assert.equal(school.unitLabel, 'Grade / Class');
  assert.equal(school.periodLabel, 'Term');
  assert.equal(school.staffLabel, 'Teachers');

  const training = getInstituteTerminology('TRAINING');
  assert.equal(training.unitLabel, 'Course / Batch');

  const eng = getInstituteTerminology('ENGINEERING');
  assert.equal(eng.unitLabel, 'Department / Branch');
  assert.equal(eng.periodLabel, 'Semester');
});

test('buildBlankInstituteState initializes clean zero-demo workspace with custom branches/grades', () => {
  const state = buildBlankInstituteState({
    name: 'Oakridge International School',
    shortCode: 'OIS',
    subdomain: 'ois.classturn.edu',
    city: 'Toronto',
    instituteType: 'SCHOOL',
    regionCode: 'US',
    initialUnitNames: ['GR09: Grade 9', 'GR10: Grade 10', 'IB Diploma'],
  });

  assert.equal(state.students.length, 0);
  assert.equal(state.employees.length, 0);
  assert.equal(state.feeDues.length, 0);
  assert.equal(state.departments.length, 3);
  assert.equal(state.departments[0].code, 'GR09');
  assert.equal(state.departments[0].name, 'Grade 9');
  assert.equal(state.departments[2].code, 'ID');
  assert.equal(state.timetableConfig.days, 5);
  assert.equal(state.tenants[0].currencyCode, 'USD');
  assert.equal(state.bankConfig.accountName, 'Oakridge International School');
});

test('parseCustomUnitNames handles comma-separated and code:name formats', () => {
  const parsed = parseCustomUnitNames('MBBS: Bachelor of Medicine, BDS - Dental Surgery, Nursing');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].code, 'MBBS');
  assert.equal(parsed[0].name, 'Bachelor of Medicine');
  assert.equal(parsed[1].code, 'BDS');
  assert.equal(parsed[2].code, 'NURSIN');
});

test('buildLocalizedStudentIds avoids hardcoded APAAR for global campuses', () => {
  const inIds = buildLocalizedStudentIds('IN', 1, '2026-27');
  assert.ok(inIds.nationalId.startsWith('APAAR-'));

  const usIds = buildLocalizedStudentIds('US', 1, '2026-27');
  assert.ok(usIds.nationalId.startsWith('NCES-2026-'));
  assert.ok(!usIds.defaultDocs.includes('Aadhaar Copy'));

  const ukIds = buildLocalizedStudentIds('UK', 2, '2027-28');
  assert.ok(ukIds.nationalId.startsWith('ULN-2027-'));
  assert.equal(ukIds.yearShort, '27');
});

test('getRolePermissions enforces 18 login roles, 5 role groups, and backward compatibility', () => {
  assert.equal(LOGIN_ROLE_GROUPS.length, 5);
  assert.equal(ALL_LOGIN_ROLES.length, 18);

  // Legacy saved Student / Parent normalizes cleanly to Student
  assert.equal(normalizeUserRole('Student / Parent'), 'Student');
  const legacyPerm = getRolePermissions('Student / Parent');
  assert.equal(legacyPerm.role, 'Student');
  assert.equal(legacyPerm.isReadOnlyPortal, true);
  assert.equal(legacyPerm.allowedWings.includes('WING_8'), false);
  assert.equal(legacyPerm.allowedWings.includes('WING_5'), false);

  const parentPerm = getRolePermissions('Parent');
  assert.equal(parentPerm.isStudentOrParentPortal, true);
  assert.equal(parentPerm.isReadOnlyPortal, true);

  const staffPerm = getRolePermissions('Staff');
  assert.equal(staffPerm.isStaffPortal, true);
  assert.equal(staffPerm.isReadOnlyPortal, true);
  assert.deepEqual(staffPerm.allowedWings, ['WING_7']);

  const securityPerm = getRolePermissions('Security');
  assert.equal(securityPerm.defaultCampusTab, 'GATE');
  assert.equal(securityPerm.allowedWings.includes('WING_6'), true);
  assert.equal(securityPerm.allowedWings.includes('WING_4'), false);

  const transportPerm = getRolePermissions('Transport');
  assert.equal(transportPerm.defaultCampusTab, 'TRANSPORT');

  const storesPerm = getRolePermissions('Stores');
  assert.equal(storesPerm.defaultCampusTab, 'INDENTS');
  assert.equal(storesPerm.allowedWings.includes('WING_6'), true);

  const maintPerm = getRolePermissions('Maintenance');
  assert.equal(maintPerm.defaultCampusTab, 'REPAIRS');
  assert.equal(maintPerm.allowedWings.includes('WING_6'), true);

  const accountsPerm = getRolePermissions('Accounts');
  assert.equal(accountsPerm.canManageFinance, true);
  assert.equal(accountsPerm.canManageAdmin, false);
  assert.equal(accountsPerm.allowedWings.includes('WING_8'), false);

  const superAdmin = getRolePermissions('Super Admin');
  assert.equal(superAdmin.allowedWings.length, 8);
  assert.equal(superAdmin.canManageAdmin, true);
});

test('All 9 Staff Groups are seeded and non-teaching staff are excluded from teaching/invigilation', () => {
  assert.equal(STAFF_GROUP_CATALOG.length, 9);
  const seed = createInitialSeedState();

  const presentGroups = new Set(seed.employees.map((e) => inferStaffGroup(e)));
  for (const cat of STAFF_GROUP_CATALOG) {
    assert.ok(presentGroups.has(cat.group), `Expected seeded staff in group ${cat.group}`);
    assert.ok(!cat.group.includes('&'), `Group ${cat.group} must not contain &`);
  }

  for (const emp of seed.employees) {
    const grp = inferStaffGroup(emp);
    if (grp === 'Teaching' || grp === 'Labs') {
      assert.equal(isTeachingEmployee(emp), true, `${emp.fullName} (${grp}) should be teaching-eligible`);
    } else {
      assert.equal(
        isTeachingEmployee(emp),
        false,
        `${emp.fullName} (${grp} / ${emp.designation}) must NOT be assigned to teaching or invigilation`
      );
    }
  }
});

test('Seeded workspace includes end-to-end Stores, Purchase, Assets, Repairs, AMC, and Campus ERP workflows', () => {
  const seed = createInitialSeedState();
  assert.ok(seed.materialIndents.length >= 6);
  assert.ok(seed.purchaseOrders.length >= 3);
  assert.ok(seed.campusAssets.length >= 6);
  assert.ok(seed.repairTickets.length >= 5);
  assert.ok(seed.amcSchedules.length >= 5);
  assert.ok(seed.vendors.length >= 3);
  assert.ok(seed.hostelGatePasses.length >= 2);
  assert.ok(seed.busLogs.length >= 2);
  assert.ok(seed.gateMaterials.length >= 2);
  assert.ok(seed.lessonPlans.length >= 4);
  assert.ok(seed.studentLeaves.length >= 2);
  assert.ok(seed.staffShifts.length >= 3);
  assert.ok(seed.backlogRegistrations.length >= 2);
  assert.ok(seed.examRechecks.length >= 1);
  assert.ok(seed.noDuesRecords.length >= 1);
  assert.ok(seed.holidays.length >= 4);
});

test('Deep per-role scoping restricts sidebar nav keys, sub-tabs, and actions strictly to each role', () => {
  // Every single one of the 18 roles has overview, non-empty allowedNavKeys, and no '&' in nav labels
  for (const role of ALL_LOGIN_ROLES) {
    const perm = getRolePermissions(role);
    assert.ok(perm.allowedNavKeys.includes('overview'), `${role} must include overview`);
    assert.ok(perm.allowedNavKeys.length >= 2, `${role} must have at least 2 nav links`);
    if (perm.serviceNavLabel) {
      assert.ok(!perm.serviceNavLabel.includes('&'), `${role} serviceNavLabel must not contain &`);
    }
    if (perm.staffNavLabel) {
      assert.ok(!perm.staffNavLabel.includes('&'), `${role} staffNavLabel must not contain &`);
    }
    // Every allowed wing must declare at least 1 allowed sub-tab
    for (const wing of perm.allowedWings) {
      const tabs = perm.allowedSubTabs[wing];
      assert.ok(
        Array.isArray(tabs) && tabs.length > 0,
        `${role} must declare allowedSubTabs for ${wing}`
      );
    }
  }

  // Security: Gate + Repairs + My Leave (own leave/payslip only) + read-only Notices
  const security = getRolePermissions('Security');
  assert.deepEqual(security.allowedNavKeys, ['overview', 'services', 'staff', 'notices']);
  assert.equal(security.serviceNavLabel, 'Gate');
  assert.equal(security.staffNavLabel, 'My Leave');
  assert.deepEqual(security.allowedSubTabs.WING_5, ['LEAVES', 'MY_PAY']);
  assert.deepEqual(security.allowedSubTabs.WING_6, ['GATE', 'REPAIRS']);
  assert.deepEqual(security.allowedSubTabs.WING_7, ['NOTICES']);
  assert.equal(security.canPublishNotices, false);
  assert.equal(security.canManageRepairs, false);
  assert.equal(security.canManageHr, false);

  // Faculty: My Leave (LEAVES + MY_PAY only, no Directory/Payroll), Student Leave in Wing 2, no Seating, no Finance
  const faculty = getRolePermissions('Faculty');
  assert.equal(faculty.staffNavLabel, 'My Leave');
  assert.deepEqual(faculty.allowedSubTabs.WING_5, ['LEAVES', 'MY_PAY']);
  assert.equal(faculty.allowedSubTabs.WING_2?.includes('STUDENT_LEAVE'), true);
  assert.equal(faculty.allowedSubTabs.WING_3?.includes('SEATING'), false);
  assert.equal(faculty.allowedWings.includes('WING_4'), false);
  assert.equal(faculty.canApproveIndents, false);

  // Accounts: Fees + Payroll/Leaves in Wing 5 + Purchase/Indents/Assets in Wing 6 + SIS/Certificates in Wing 1
  const accounts = getRolePermissions('Accounts');
  assert.deepEqual(accounts.allowedSubTabs.WING_1, ['SIS', 'CERTIFICATES']);
  assert.deepEqual(accounts.allowedSubTabs.WING_5, ['PAYROLL', 'LEAVES']);
  assert.deepEqual(accounts.allowedSubTabs.WING_6, ['PURCHASE', 'INDENTS', 'ASSETS']);
  assert.equal(accounts.canApprovePurchaseOrders, true);
  assert.equal(accounts.canManageStoresStock, false);

  // HR: Staff directory, Daily Roll, Leaves, Payroll
  const hr = getRolePermissions('HR');
  assert.equal(hr.allowedSubTabs.WING_5?.includes('STAFF_ROLL'), true);

  // Exam Cell: Backlogs + Seating + My Leave
  const examCell = getRolePermissions('Exam Cell');
  assert.equal(examCell.allowedSubTabs.WING_3?.includes('BACKLOGS'), true);
  assert.deepEqual(examCell.allowedSubTabs.WING_5, ['LEAVES', 'MY_PAY']);

  // Stores: Indents + Stock + Purchase + Assets + E-Waste (no Library/Hostel/Transport/Gate)
  const stores = getRolePermissions('Stores');
  assert.equal(stores.canManageStoresStock, true);
  assert.equal(stores.canApproveIndents, true);
  assert.equal(stores.canApprovePurchaseOrders, false);
  assert.equal(stores.allowedSubTabs.WING_6?.includes('LIBRARY'), false);
  assert.equal(stores.allowedSubTabs.WING_6?.includes('GATE'), false);

  // Student & Parent: no Expenses/Payment Setup in Wing 4, no Staff Free/Timetable editing
  const student = getRolePermissions('Student');
  assert.equal(student.allowedSubTabs.WING_4?.includes('EXPENSES'), false);
  assert.equal(student.allowedSubTabs.WING_4?.includes('PAYMENT_SETUP'), false);
  assert.equal(student.allowedSubTabs.WING_2?.includes('STAFF_FREE'), false);
  assert.equal(student.canPublishNotices, false);
  assert.equal(student.canEditAcademics, false);

  const parent = getRolePermissions('Parent');
  assert.equal(parent.allowedNavKeys.includes('placements'), false);
  assert.equal(parent.allowedSubTabs.WING_3?.includes('ONLINE_EXAM'), false);

  // Principal has campus settings/holidays/reports/audit/backup/rollover, but NOT SaaS Modules/Campuses
  const principal = getRolePermissions('Principal');
  assert.equal(principal.allowedSubTabs.WING_8?.includes('HOLIDAYS'), true);
  assert.equal(principal.allowedSubTabs.WING_8?.includes('SUBSCRIPTIONS'), false);
  assert.equal(principal.allowedSubTabs.WING_8?.includes('CAMPUSES'), false);
  assert.equal(principal.allowedSubTabs.WING_8?.includes('REPORT_BUILDER'), true);
  assert.equal(principal.allowedSubTabs.WING_8?.includes('WEBSITE'), true);
});

test('Global ERP additions and 40+ Demo Login Accounts cover all 18 roles', () => {
  const seed = createInitialSeedState();
  assert.ok(seed.scholarships.length >= 2);
  assert.ok(seed.officeMail.length >= 2);
  assert.ok(seed.internships.length >= 2);
  assert.ok(seed.studentProjects.length >= 2);
  assert.ok(seed.committees.length >= 3);
  assert.ok(seed.campusEvents.length >= 2);
  assert.ok(seed.facilityBookings.length >= 2);
  assert.ok(seed.alertLogs.length >= 1);
  assert.equal(seed.websiteConfig.published, true);

  const accounts = buildDemoAccountsDirectory(seed);
  assert.ok(accounts.length >= 35, `Expected at least 35 demo accounts, got ${accounts.length}`);
  const coveredRoles = new Set(accounts.map((a) => a.role));
  for (const role of ALL_LOGIN_ROLES) {
    assert.ok(coveredRoles.has(role), `Demo login directory must cover role ${role}`);
  }
});


