import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import {
  buildDayWiseExamSessions,
  buildExamCellOutputs,
  buildMasterExamZipBlob,
  buildSessionExcelBuffer,
  DEFAULT_EXAM_ROOMS,
  solveInvigilationDutyMatrix,
  solveSessionRoomSeating,
  swapExamSeats,
} from './examCellSolver';

test('buildDayWiseExamSessions computes 5-branch session strength from 560 students and respects eligibility toggle', () => {
  const seed = createInitialSeedState();
  const exam = seed.exams[0];

  const eligibleOnly = buildDayWiseExamSessions({
    students: seed.students,
    departments: seed.departments,
    subjects: seed.subjects,
    examSchedules: seed.examSchedules,
    attendanceRecords: seed.attendanceRecords,
    feeDues: seed.feeDues,
    minAttendancePct: exam.minAttendancePct,
    requireFeeClearance: exam.requireFeeClearance,
    includeHeldStudents: false,
    invigilationRatio: 24,
    invigilationBuffer: 1,
  });

  const allActive = buildDayWiseExamSessions({
    students: seed.students,
    departments: seed.departments,
    subjects: seed.subjects,
    examSchedules: seed.examSchedules,
    attendanceRecords: seed.attendanceRecords,
    feeDues: seed.feeDues,
    minAttendancePct: exam.minAttendancePct,
    requireFeeClearance: exam.requireFeeClearance,
    includeHeldStudents: true,
    invigilationRatio: 24,
    invigilationBuffer: 1,
  });

  assert.ok(eligibleOnly.length >= 2);
  assert.equal(eligibleOnly[0].rows.length, 5); // All 5 branches in Session 1
  assert.ok(allActive[0].totalStudents > eligibleOnly[0].totalStudents);
  assert.ok(eligibleOnly[0].invigilatorsNeeded >= 10);
});

test('solveInvigilationDutyMatrix balances seniority duties, excludes approved-leave staff, and honors manual overrides', () => {
  const seed = createInitialSeedState();
  const exam = seed.exams[0];
  const sessions = buildDayWiseExamSessions({
    students: seed.students,
    departments: seed.departments,
    subjects: seed.subjects,
    examSchedules: seed.examSchedules,
    attendanceRecords: seed.attendanceRecords,
    feeDues: seed.feeDues,
    minAttendancePct: exam.minAttendancePct,
    requireFeeClearance: exam.requireFeeClearance,
    includeHeldStudents: false,
  });

  const firstKey = sessions[0].sessionKey;
  const matrix = solveInvigilationDutyMatrix({
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    sessions,
    timetableSlots: seed.timetableSlots,
    timetableConfig: seed.timetableConfig,
    subjects: seed.subjects,
    overrides: { [`emp-1|${firstKey}`]: true },
  });

  assert.ok(matrix.staffRows.length >= 25);

  // Manual override for emp-1 in session 0 is respected
  const emp1Row = matrix.staffRows.find((r) => r.employee.id === 'emp-1');
  assert.ok(emp1Row);
  assert.equal(emp1Row.cells[0].assigned, true);

  // emp-14 has APPROVED leave -> flagged LEAVE and NOT auto-assigned
  const emp14Row = matrix.staffRows.find((r) => r.employee.id === 'emp-14');
  assert.ok(emp14Row);
  assert.equal(emp14Row.cells[0].conflict, 'LEAVE');
  assert.equal(emp14Row.cells[0].assigned, false);
});

test('solveSessionRoomSeating interleaves branches on benches, swapExamSeats swaps cleanly, and Excel/ZIP exports generate valid binaries', async () => {
  const seed = createInitialSeedState();
  const exam = seed.exams[0];
  const sessions = buildDayWiseExamSessions({
    students: seed.students,
    departments: seed.departments,
    subjects: seed.subjects,
    examSchedules: seed.examSchedules,
    attendanceRecords: seed.attendanceRecords,
    feeDues: seed.feeDues,
    minAttendancePct: exam.minAttendancePct,
    requireFeeClearance: exam.requireFeeClearance,
    includeHeldStudents: false,
  });

  const firstSession = sessions[0];
  const solved = solveSessionRoomSeating({
    session: firstSession,
    rooms: DEFAULT_EXAM_ROOMS,
  });

  assert.equal(solved.unallocatedCount, 0);
  assert.ok(solved.roomPlans.length >= 8);

  // Verify total seated matches session total
  const totalSeated = solved.roomPlans.reduce((sum, r) => sum + r.occupiedCount, 0);
  assert.equal(totalSeated, firstSession.totalStudents);

  // Verify branch interleaving on benches in Room 1 (2-per-bench): Left and Right bench slots have distinct branches
  const room1 = solved.roomPlans[0];
  assert.equal(room1.perBench, 2);
  const leftBench0 = room1.cells.find((c) => c.row === 0 && c.col === 0 && c.slot === 0);
  const rightBench0 = room1.cells.find((c) => c.row === 0 && c.col === 0 && c.slot === 1);
  assert.ok(leftBench0?.departmentCode && rightBench0?.departmentCode);
  assert.notEqual(leftBench0.departmentCode, rightBench0.departmentCode);

  // Swap two seats and verify exact swap
  const swapped = swapExamSeats(
    solved.roomPlans,
    { roomId: room1.roomId, seatNo: leftBench0.seatNo },
    { roomId: room1.roomId, seatNo: rightBench0.seatNo }
  );
  const newLeft = swapped[0].cells.find((c) => c.seatNo === leftBench0.seatNo);
  const newRight = swapped[0].cells.find((c) => c.seatNo === rightBench0.seatNo);
  assert.equal(newLeft?.pinOrRollNo, rightBench0.pinOrRollNo);
  assert.equal(newRight?.pinOrRollNo, leftBench0.pinOrRollNo);

  // Build all official printables + Excel + Master ZIP
  const invMatrix = solveInvigilationDutyMatrix({
    employees: seed.employees,
    employeeLeaves: seed.employeeLeaves,
    sessions,
    timetableSlots: seed.timetableSlots,
    timetableConfig: seed.timetableConfig,
    subjects: seed.subjects,
    overrides: {},
  });
  const assignedStaff = invMatrix.staffRows
    .filter((r) => r.cells[0]?.assigned)
    .map((r) => r.employee);

  const outputs = buildExamCellOutputs(swapped, assignedStaff);
  assert.ok(outputs.displayBoard.length >= 5);
  assert.equal(outputs.bundleSlips.length, 5);
  assert.equal(outputs.roomWiseDutySheet.length, swapped.length);

  const xlsxBuf = buildSessionExcelBuffer({
    instituteName: seed.tenants[0].name,
    examName: exam.name,
    session: firstSession,
    rooms: swapped,
    outputs,
  });
  assert.ok(xlsxBuf.byteLength > 5000);

  const zipBlob = await buildMasterExamZipBlob({
    instituteName: seed.tenants[0].name,
    examName: exam.name,
    sessions,
    invMatrix,
    rooms: DEFAULT_EXAM_ROOMS,
    savedSeatingSessions: { [firstSession.sessionKey]: { rooms: swapped } },
  });
  assert.ok(zipBlob.size > 10000);
});
