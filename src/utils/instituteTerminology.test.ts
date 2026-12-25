import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBlankInstituteState,
  buildLocalizedStudentIds,
  getInstituteTerminology,
  getRolePermissions,
  parseCustomUnitNames,
} from './instituteTerminology';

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

test('getRolePermissions restricts Student/Parent, Faculty, and Accounts appropriately', () => {
  const studentPerm = getRolePermissions('Student / Parent');
  assert.equal(studentPerm.isReadOnlyPortal, true);
  assert.equal(studentPerm.allowedWings.includes('WING_8'), false);
  assert.equal(studentPerm.allowedWings.includes('WING_5'), false);

  const accountsPerm = getRolePermissions('Accounts');
  assert.equal(accountsPerm.canManageFinance, true);
  assert.equal(accountsPerm.canManageAdmin, false);
  assert.equal(accountsPerm.allowedWings.includes('WING_8'), false);

  const superAdmin = getRolePermissions('Super Admin');
  assert.equal(superAdmin.allowedWings.length, 8);
  assert.equal(superAdmin.canManageAdmin, true);
});
