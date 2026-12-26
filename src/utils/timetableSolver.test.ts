import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createInitialSeedState } from '../data/seedData';
import {
  auditTimetableConstraints,
  buildFreeStaffMatrix,
  buildMasterTimetableExcelBuffer,
  buildStaffPersonalTimetable,
  computePeriodClockLabels,
  DEFAULT_TIMETABLE_CONFIG,
  makeTimetableLockKey,
  makeUnavailableKey,
  solveMultiBranchTimetable,
} from './timetableSolver';

test('computePeriodClockLabels calculates accurate timings with lunch and extra breaks', () => {
  const clocks = computePeriodClockLabels({
    ...DEFAULT_TIMETABLE_CONFIG,
    periodsPerDay: 6,
    periodDurationMin: 50,
    startTime: '09:30',
    lunchAfterPeriod: 4,
    lunchDurationMin: 50,
    extraBreaks: '2:10',
  });
  assert.equal(clocks.length, 6);
  assert.equal(clocks[0].startTime, '09:30');
  assert.equal(clocks[0].endTime, '10:20');
  assert.equal(clocks[1].endTime, '11:10');
  assert.equal(clocks[1].breakAfterLabel, 'Break (10m)');
  assert.equal(clocks[2].startTime, '11:20');
  assert.equal(clocks[3].breakAfterLabel, 'Lunch (50m)');
  assert.equal(clocks[4].startTime, '13:50');
});

test('solveMultiBranchTimetable preserves locked cells, avoids clashes, and honors faculty availability', () => {
  const seed = createInitialSeedState();
  const lockKey = makeTimetableLockKey('dept-cse', 5, 'A', 1, 1);
  const lockedEntry = {
    subjectId: 'sub-cs501',
    facultyId: 'emp-1',
    roomNo: 'LH-CSE-LOCKED',
  };
  const unavailable = [makeUnavailableKey('emp-2', 1, 2), makeUnavailableKey('emp-2', 1, 3)];

  const solved = solveMultiBranchTimetable({
    departments: seed.departments,
    subjects: seed.subjects,
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    config: { ...DEFAULT_TIMETABLE_CONFIG, days: 6, periodsPerDay: 7, labConsecutivePeriods: 3 },
    unavailableKeys: unavailable,
    locks: { [lockKey]: lockedEntry },
    seedOffset: 7,
  });

  assert.equal(solved.stats.lockedPreserved, 1);
  assert.equal(solved.stats.facultyClashes, 0);

  const cseD1P1 = solved.slots.find(
    (s) => s.departmentId === 'dept-cse' && s.dayOfWeek === 1 && s.periodNo === 1
  );
  assert.ok(cseD1P1);
  assert.equal(cseD1P1.subjectId, 'sub-cs501');
  assert.equal(cseD1P1.facultyId, 'emp-1');
  assert.equal(cseD1P1.roomNo, 'LH-CSE-LOCKED');

  // emp-2 should not be assigned during unavailable slots D1 P2 / P3
  const emp2Conflict = solved.slots.find(
    (s) => s.facultyId === 'emp-2' && s.dayOfWeek === 1 && (s.periodNo === 2 || s.periodNo === 3)
  );
  assert.equal(emp2Conflict, undefined);
});

test('buildStaffPersonalTimetable and buildFreeStaffMatrix stay mutually exclusive and exclude leave staff', () => {
  const seed = createInitialSeedState();
  const solved = solveMultiBranchTimetable({
    departments: seed.departments,
    subjects: seed.subjects,
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    config: DEFAULT_TIMETABLE_CONFIG,
    unavailableKeys: seed.facultyUnavailableKeys,
    locks: {},
  });

  const emp1Personal = buildStaffPersonalTimetable('emp-1', solved.slots);
  assert.ok(emp1Personal.totalPeriods > 0);

  const freeMatrix = buildFreeStaffMatrix({
    employees: seed.employees,
    slots: solved.slots,
    employeeLeaves: seed.employeeLeaves,
    config: DEFAULT_TIMETABLE_CONFIG,
    unavailableKeys: seed.facultyUnavailableKeys,
  });

  assert.equal(freeMatrix.length, DEFAULT_TIMETABLE_CONFIG.days * DEFAULT_TIMETABLE_CONFIG.periodsPerDay);

  // Whenever emp-1 is teaching in (day, period), emp-1 must NOT appear in freeFaculty for that slot
  emp1Personal.grid.forEach((slot) => {
    const cell = freeMatrix.find(
      (c) => c.dayOfWeek === slot.dayOfWeek && c.periodNo === slot.periodNo
    );
    assert.ok(cell);
    assert.equal(
      cell.freeFaculty.some((e) => e.id === 'emp-1'),
      false
    );
  });

  // emp-14 has an APPROVED leave in seed -> must never appear in freeFaculty
  const leaveFacultyInFree = freeMatrix.some((c) => c.freeFaculty.some((e) => e.id === 'emp-14'));
  assert.equal(leaveFacultyInFree, false);

  const audit = auditTimetableConstraints({
    slots: solved.slots,
    departments: seed.departments,
    subjects: seed.subjects,
    employees: seed.employees,
    config: DEFAULT_TIMETABLE_CONFIG,
    unavailableKeys: seed.facultyUnavailableKeys,
    weeklyTargetOverrides: {},
  });
  assert.equal(audit.facultyClashes, 0);
  assert.ok(audit.workloadRows.length > 20);
});

test('buildMasterTimetableExcelBuffer exports Master Time Table, per-branch sheets, Staff Time Table, and Free Staff', async () => {
  const seed = createInitialSeedState();
  const solved = solveMultiBranchTimetable({
    departments: seed.departments,
    subjects: seed.subjects,
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    config: DEFAULT_TIMETABLE_CONFIG,
    unavailableKeys: seed.facultyUnavailableKeys,
    locks: {},
  });

  const buf = await buildMasterTimetableExcelBuffer({
    instituteName: seed.tenants[0].name,
    departments: seed.departments,
    subjects: seed.subjects,
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    slots: solved.slots,
    config: DEFAULT_TIMETABLE_CONFIG,
    unavailableKeys: seed.facultyUnavailableKeys,
  });

  assert.ok(buf.byteLength > 5000);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  const sheetNames = wb.worksheets.map((w) => w.name);
  assert.ok(sheetNames.includes('Master Time Table'));
  assert.ok(sheetNames.includes('Staff Time Table'));
  assert.ok(sheetNames.includes('Free Staff'));
  assert.ok(sheetNames.some((n) => n.startsWith('CSE')));
});
