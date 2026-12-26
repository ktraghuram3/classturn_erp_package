import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import { buildDemoAccountsDirectory } from './demoAccounts';
import { buildCsvContent, buildExcelArrayBuffer } from './tableExport';
import { generateUniquePortraitDataUri } from './uniquePortraitSvg';
import { UserRoleName } from '../types/erp';

const ALL_ROLES: UserRoleName[] = [
  'Super Admin',
  'Principal',
  'HOD',
  'Faculty',
  'Exam Cell',
  'Admissions',
  'Accounts',
  'HR',
  'Placement',
  'Librarian',
  'Warden',
  'Transport',
  'Security',
  'Stores',
  'Maintenance',
  'Staff',
  'Student',
  'Parent',
];

test('every employee and student has a 100% unique name, unique portrait key, and unique rendered portrait', () => {
  const state = createInitialSeedState();

  assert.ok(state.employees.length >= 60, `Expected >= 60 employees, got ${state.employees.length}`);
  assert.ok(state.students.length >= 500, `Expected >= 500 students, got ${state.students.length}`);

  const empNames = new Set<string>();
  const empPhotoKeys = new Set<string>();
  const allRenderedSvgs = new Set<string>();

  for (const emp of state.employees) {
    assert.ok(emp.fullName.trim().length > 3, `Blank employee name on ${emp.id}`);
    assert.ok(!empNames.has(emp.fullName), `Duplicate employee name: ${emp.fullName}`);
    empNames.add(emp.fullName);

    assert.ok(emp.photoUrl && emp.photoUrl.startsWith('p2:'), `Non-unique photoUrl on ${emp.id}: ${emp.photoUrl}`);
    assert.ok(!empPhotoKeys.has(emp.photoUrl), `Duplicate employee photoUrl: ${emp.photoUrl}`);
    empPhotoKeys.add(emp.photoUrl);

    const uri = generateUniquePortraitDataUri(emp.photoUrl, emp.fullName, emp.designation);
    assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'), `Invalid portrait URI for ${emp.fullName}`);
    assert.ok(!allRenderedSvgs.has(uri), `Duplicate rendered portrait SVG for employee ${emp.fullName}`);
    allRenderedSvgs.add(uri);
  }

  const stuNames = new Set<string>();
  const stuPhotoKeys = new Set<string>();
  for (const stu of state.students) {
    assert.ok(stu.fullName.trim().length > 3, `Blank student name on ${stu.id}`);
    assert.ok(!stuNames.has(stu.fullName), `Duplicate student name: ${stu.fullName}`);
    stuNames.add(stu.fullName);

    assert.ok(stu.photoUrl && stu.photoUrl.startsWith('p2:'), `Non-unique photoUrl on ${stu.id}: ${stu.photoUrl}`);
    assert.ok(!stuPhotoKeys.has(stu.photoUrl), `Duplicate student photoUrl: ${stu.photoUrl}`);
    stuPhotoKeys.add(stu.photoUrl);

    assert.ok(
      stu.mentorEmployeeId && stu.mentorEmployeeId.trim().length > 0,
      `Missing mentor on ${stu.id}`
    );

    const uri = generateUniquePortraitDataUri(stu.photoUrl, stu.fullName, 'Student', stu.gender);
    assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'), `Invalid portrait URI for ${stu.fullName}`);
    assert.ok(!allRenderedSvgs.has(uri), `Duplicate rendered portrait SVG for student ${stu.fullName}`);
    allRenderedSvgs.add(uri);
  }

  // Alumni portraits are also unique
  for (const al of state.alumni) {
    const uri = generateUniquePortraitDataUri(undefined, al.fullName, al.role);
    assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
    assert.ok(!allRenderedSvgs.has(uri), `Duplicate rendered portrait SVG for alumnus ${al.fullName}`);
    allRenderedSvgs.add(uri);
  }
});

test('demo login directory covers all 18 roles with unique names, unique emails, and unique portraits', () => {
  const state = createInitialSeedState();
  const accounts = buildDemoAccountsDirectory(state);

  assert.ok(accounts.length >= 55, `Expected >= 55 demo accounts, got ${accounts.length}`);

  const rolesCovered = new Set(accounts.map((a) => a.role));
  for (const role of ALL_ROLES) {
    assert.ok(rolesCovered.has(role), `Missing demo account for role: ${role}`);
  }

  const emails = new Set<string>();
  const names = new Set<string>();
  const photoKeys = new Set<string>();
  const renderedUris = new Set<string>();
  for (const acc of accounts) {
    assert.ok(acc.fullName.trim().length > 0, `Blank demo fullName on ${acc.id}`);
    assert.ok(!names.has(acc.fullName), `Duplicate demo account name: ${acc.fullName}`);
    names.add(acc.fullName);

    const normEmail = acc.email.toLowerCase();
    assert.ok(!emails.has(normEmail), `Duplicate demo email: ${acc.email}`);
    emails.add(normEmail);

    assert.ok(
      acc.photoUrl && acc.photoUrl.startsWith('p2:'),
      `Missing unique photoUrl on demo account ${acc.id}: ${acc.photoUrl}`
    );
    assert.ok(!photoKeys.has(acc.photoUrl), `Duplicate demo photoUrl: ${acc.photoUrl}`);
    photoKeys.add(acc.photoUrl);

    const uri = generateUniquePortraitDataUri(acc.photoUrl, acc.fullName, acc.role);
    assert.ok(!renderedUris.has(uri), `Duplicate demo portrait SVG for ${acc.fullName}`);
    renderedUris.add(uri);
  }
});

test('all seeded operational collections are populated with zero blank key fields', () => {
  const state = createInitialSeedState();

  const nonEmptyArrays: Array<[string, unknown[]]> = [
    ['enquiries', state.enquiries],
    ['admissions', state.admissions],
    ['students', state.students],
    ['certificates', state.certificates],
    ['noDuesRecords', state.noDuesRecords],
    ['lessonPlans', state.lessonPlans],
    ['assignmentSubmissions', state.assignmentSubmissions],
    ['studentLeaves', state.studentLeaves],
    ['examSchedules', state.examSchedules],
    ['examMarks', state.examMarks],
    ['examRechecks', state.examRechecks],
    ['transcriptArchive', state.transcriptArchive],
    ['feeDues', state.feeDues],
    ['feePayments', state.feePayments],
    ['feeRefunds', state.feeRefunds],
    ['ledgerExpenses', state.ledgerExpenses],
    ['scholarships', state.scholarships],
    ['employees', state.employees],
    ['employeeLeaves', state.employeeLeaves],
    ['staffAttendance', state.staffAttendance],
    ['staffShifts', state.staffShifts],
    ['payrollRuns', state.payrollRuns],
    ['libraryBooks', state.libraryBooks],
    ['hostelRooms', state.hostelRooms],
    ['hostelRollCalls', state.hostelRollCalls],
    ['hostelGatePasses', state.hostelGatePasses],
    ['transportRoutes', state.transportRoutes],
    ['busLogs', state.busLogs],
    ['storeItems', state.storeItems],
    ['vendors', state.vendors],
    ['materialIndents', state.materialIndents],
    ['purchaseOrders', state.purchaseOrders],
    ['campusAssets', state.campusAssets],
    ['repairTickets', state.repairTickets],
    ['amcSchedules', state.amcSchedules],
    ['gateVisitors', state.gateVisitors],
    ['gateMaterials', state.gateMaterials],
    ['facilityBookings', state.facilityBookings],
    ['notices', state.notices],
    ['officeMail', state.officeMail],
    ['placementDrives', state.placementDrives],
    ['placementApplications', state.placementApplications],
    ['internships', state.internships],
    ['studentProjects', state.studentProjects],
    ['campusEvents', state.campusEvents],
    ['committees', state.committees],
    ['alumni', state.alumni],
    ['grievances', state.grievances],
    ['holidays', state.holidays],
    ['auditLogs', state.auditLogs],
  ];

  for (const [label, arr] of nonEmptyArrays) {
    assert.ok(arr.length > 0, `Seeded collection "${label}" should not be empty`);
  }

  for (const v of state.gateVisitors) {
    assert.ok(v.idProofNo && v.idProofNo.trim().length > 0, `Missing idProofNo on visitor ${v.id}`);
    assert.ok(v.vehicleNo && v.vehicleNo.trim().length > 0, `Missing vehicleNo on visitor ${v.id}`);
  }
  for (const sub of state.assignmentSubmissions) {
    assert.ok(sub.linkUrl && sub.linkUrl.trim().length > 0, `Missing linkUrl on submission ${sub.id}`);
  }
  for (const grv of state.grievances) {
    assert.ok(grv.actionTaken && grv.actionTaken.trim().length > 0, `Missing actionTaken on grievance ${grv.id}`);
  }
});

test('tableExport generates valid escaped CSV and XLSX binary payloads', async () => {
  const csv = buildCsvContent(
    ['Roll No', 'Name', 'Note'],
    [['24SV-CSE-001', 'Aarav, "Reddy"', 'All clear']]
  );
  assert.ok(csv.includes('Roll No,Name,Note'));
  assert.ok(csv.includes('"Aarav, ""Reddy"""'));

  const xlsxBuf = await buildExcelArrayBuffer('Demo Sheet', ['Code', 'Amount'], [['FEE-01', 12500]]);
  const bytes = new Uint8Array(xlsxBuf);
  assert.ok(bytes.byteLength > 100, 'Expected valid XLSX byte stream');
  // XLSX is a ZIP archive starting with PK (0x50, 0x4B)
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
});
