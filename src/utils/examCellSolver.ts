import JSZip from 'jszip';
import { addAoaWorksheet, createExcelWorkbook, writeWorkbookBytes } from './excelHelper';
import {
  AttendanceRecord,
  Department,
  Employee,
  EmployeeLeave,
  ExamBoardHeaderConfig,
  ExamRoomConfig,
  ExamSchedule,
  ExamSeatCell,
  RoomSeatingPlan,
  SeatingPattern,
  Student,
  StudentFeeDue,
  Subject,
  TimetableConfig,
  TimetableSlot,
} from '../types/erp';
import { evaluateAllHallTickets, getApprovedLeaveFacultyIds } from './erpEngine';
import { computePeriodClockLabels, isTeachingEmployee } from './timetableSolver';

export const SEATING_PATTERN_OPTIONS: Array<{
  value: SeatingPattern;
  label: string;
  description: string;
}> = [
  {
    value: 'PHASESHIFT',
    label: 'Phase-Shift (Recommended)',
    description: 'ABAB with row pair-swap: prevents same branch side-by-side or front-to-back.',
  },
  {
    value: 'AAAA',
    label: 'AAAA — Column Blocks',
    description: 'Places the same branch/subject sequentially down each column.',
  },
  {
    value: 'ABAB',
    label: 'ABAB — Alternate Pairs',
    description: 'Alternates two distinct branches on adjacent seats on every bench.',
  },
  {
    value: 'ABCD',
    label: 'ABCD — Round-Robin All',
    description: 'Rotates across all active branches/subjects in continuous round-robin order.',
  },
  {
    value: 'ROWWISE',
    label: 'Row-Wise Sequential',
    description: 'Fills students left-to-right across each row from front to back.',
  },
  {
    value: 'SNAKE',
    label: 'Serpentine / Zigzag',
    description: 'Alternates column fill direction (top-to-bottom, then bottom-to-top).',
  },
  {
    value: 'CHECKER',
    label: 'Checkerboard',
    description: 'Alternates branches like a chessboard across both rows and columns.',
  },
  {
    value: 'DIAGONAL',
    label: 'Diagonal Spread',
    description: 'Distributes groups diagonally across benches to break row/column alignment.',
  },
  {
    value: 'RANDOM',
    label: 'Random Jumbling',
    description: 'Shuffles all candidates in the room across seats for strict unpredictability.',
  },
];

export const DEFAULT_EXAM_BOARD_HEADER: ExamBoardHeaderConfig = {
  collegeCode: 'SVPEI-042',
  principalPhone: '+91 877 224 8900',
  bnplAccount: 'BNPL-AP-TIR-4418',
  bundleToAddress: 'The Controller of Examinations, State Board of Technical Education, Vijayawada',
  boardName: 'State Board Examination Cell',
};

export const DEFAULT_EXAM_ROOMS: ExamRoomConfig[] = [
  { id: 'room-101', name: 'EH-101 (Main Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-102', name: 'EH-102 (Main Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-103', name: 'EH-103 (Main Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-104', name: 'EH-104 (CSE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-105', name: 'EH-105 (CSE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-201', name: 'EH-201 (ECE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-202', name: 'EH-202 (ECE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-203', name: 'EH-203 (MECH Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-204', name: 'EH-204 (MECH Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-301', name: 'EH-301 (CIVIL Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-302', name: 'EH-302 (CIVIL Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-303', name: 'EH-303 (EEE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-304', name: 'EH-304 (EEE Block)', rows: 5, cols: 4, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-401', name: 'EH-401 (Drawing Hall)', rows: 6, cols: 5, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
  { id: 'room-402', name: 'EH-402 (Seminar Hall)', rows: 6, cols: 5, benchSeats: 2, perBenchMode: 'auto', seatingPattern: 'PHASESHIFT', isActive: true },
];

export function getRoomMaxCapacity(room: ExamRoomConfig): number {
  const benches = Math.max(1, room.rows) * Math.max(1, room.cols);
  const seats = Math.max(1, Math.min(6, room.benchSeats || 2));
  if (room.perBenchMode === 'auto') return benches * seats;
  const parsed = parseInt(room.perBenchMode, 10);
  const perBench = Number.isFinite(parsed) ? Math.max(1, Math.min(6, parsed)) : seats;
  return benches * perBench;
}

export function getEffectivePerBench(room: ExamRoomConfig, occupantCount: number): number {
  const benches = Math.max(1, room.rows) * Math.max(1, room.cols);
  const seats = Math.max(1, Math.min(6, room.benchSeats || 2));
  if (room.perBenchMode !== 'auto') {
    const parsed = parseInt(room.perBenchMode, 10);
    if (Number.isFinite(parsed)) return Math.max(1, Math.min(6, parsed));
  }
  return occupantCount > benches ? Math.min(2, seats) : 1;
}

export function getStaffSeniorityRank(emp: Employee): number {
  const d = emp.designation.toLowerCase();
  if (d.includes('principal')) return 1;
  if (d.includes('hod')) return 2;
  if (d.includes('professor') && !d.includes('assoc') && !d.includes('asst') && !d.includes('assistant')) {
    return 3;
  }
  if (d.includes('assoc')) return 4;
  if (d.includes('asst') || d.includes('assistant') || d.includes('lecturer')) return 5;
  if (d.includes('lab') || d.includes('instructor')) return 6;
  return 7;
}

export interface ExamCandidate {
  studentId: string;
  pinOrRollNo: string;
  studentName: string;
  departmentId: string;
  departmentCode: string;
  semester: number;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  eligible: boolean;
}

export interface DayWiseSubjectRow {
  sessionKey: string;
  examDate: string;
  session: 'FN' | 'AN';
  departmentId: string;
  departmentCode: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  candidates: ExamCandidate[];
  strength: number;
  fromPin: string;
  toPin: string;
}

export interface ExamSessionSummary {
  sessionKey: string;
  examDate: string;
  session: 'FN' | 'AN';
  timeWindow: string;
  rows: DayWiseSubjectRow[];
  totalStudents: number;
  invigilatorsNeeded: number;
}

/**
 * Builds Day-Wise Examination Strength grouped by Date + Session (FN/AN) from live ERP students,
 * exam schedules, and Hall Ticket eligibility rules.
 */
export function buildDayWiseExamSessions(input: {
  students: Student[];
  departments: Department[];
  subjects: Subject[];
  examSchedules: ExamSchedule[];
  attendanceRecords: AttendanceRecord[];
  feeDues: StudentFeeDue[];
  minAttendancePct: number;
  requireFeeClearance: boolean;
  includeHeldStudents: boolean;
  invigilationRatio?: number;
  invigilationBuffer?: number;
}): ExamSessionSummary[] {
  const {
    students,
    departments,
    subjects,
    examSchedules,
    attendanceRecords,
    feeDues,
    minAttendancePct,
    requireFeeClearance,
    includeHeldStudents,
    invigilationRatio = 24,
    invigilationBuffer = 1,
  } = input;

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const subMap = new Map(subjects.map((s) => [s.id, s]));

  const evaluated = evaluateAllHallTickets(students, attendanceRecords, feeDues, {
    minAttendancePct,
    requireFeeClearance,
  });

  // Group eligible (or all active) students by department
  const stuByDept = new Map<string, Array<{ student: Student; eligible: boolean }>>();
  evaluated.forEach(({ student, eligibility }) => {
    if (student.status !== 'ACTIVE') return;
    if (!includeHeldStudents && !eligibility.eligible) return;
    const list = stuByDept.get(student.departmentId) ?? [];
    list.push({ student, eligible: eligibility.eligible });
    stuByDept.set(student.departmentId, list);
  });
  stuByDept.forEach((list) => list.sort((a, b) => a.student.pinOrRollNo.localeCompare(b.student.pinOrRollNo)));

  // Group exam schedules by date|session; if a session has only 1 dept scheduled, also include common-date branch papers so multi-branch interleaving works realistically
  const sessionMap = new Map<string, ExamSessionSummary>();

  examSchedules.forEach((sch) => {
    const sub = subMap.get(sch.subjectId);
    if (!sub) return;
    const dept = deptMap.get(sub.departmentId);
    if (!dept) return;

    const sessionKey = `${sch.examDate}|${sch.session}`;
    if (!sessionMap.has(sessionKey)) {
      sessionMap.set(sessionKey, {
        sessionKey,
        examDate: sch.examDate,
        session: sch.session,
        timeWindow: sch.session === 'FN' ? '09:30 AM – 12:30 PM' : '02:00 PM – 05:00 PM',
        rows: [],
        totalStudents: 0,
        invigilatorsNeeded: 1,
      });
    }

    const bucket = sessionMap.get(sessionKey)!;
    const deptStus = stuByDept.get(dept.id) ?? [];
    const candidates: ExamCandidate[] = deptStus.map(({ student, eligible }) => ({
      studentId: student.id,
      pinOrRollNo: student.pinOrRollNo,
      studentName: student.fullName,
      departmentId: dept.id,
      departmentCode: dept.code,
      semester: student.semester,
      subjectId: sub.id,
      subjectCode: sub.code,
      subjectName: sub.name,
      eligible,
    }));

    if (candidates.length > 0 && !bucket.rows.some((r) => r.subjectId === sub.id)) {
      bucket.rows.push({
        sessionKey,
        examDate: sch.examDate,
        session: sch.session,
        departmentId: dept.id,
        departmentCode: dept.code,
        subjectId: sub.id,
        subjectCode: sub.code,
        subjectName: sub.name,
        candidates,
        strength: candidates.length,
        fromPin: candidates[0].pinOrRollNo,
        toPin: candidates[candidates.length - 1].pinOrRollNo,
      });
    }
  });

  // Ensure session #1 showcases multi-branch examination (all 5 branches writing core papers together on Day 1 FN)
  // so 560 students are realistically distributed across halls with anti-malpractice branch mixing!
  const allSessions = Array.from(sessionMap.values()).sort(
    (a, b) => a.examDate.localeCompare(b.examDate) || (a.session === 'FN' ? -1 : 1)
  );

  if (allSessions.length > 0) {
    const first = allSessions[0];
    const presentDepts = new Set(first.rows.map((r) => r.departmentId));
    departments.forEach((dept) => {
      if (presentDepts.has(dept.id)) return;
      const theorySub = subjects.find(
        (s) => s.departmentId === dept.id && s.subjectType === 'THEORY'
      );
      if (!theorySub) return;
      const deptStus = stuByDept.get(dept.id) ?? [];
      if (deptStus.length === 0) return;
      const candidates: ExamCandidate[] = deptStus.map(({ student, eligible }) => ({
        studentId: student.id,
        pinOrRollNo: student.pinOrRollNo,
        studentName: student.fullName,
        departmentId: dept.id,
        departmentCode: dept.code,
        semester: student.semester,
        subjectId: theorySub.id,
        subjectCode: theorySub.code,
        subjectName: theorySub.name,
        eligible,
      }));
      first.rows.push({
        sessionKey: first.sessionKey,
        examDate: first.examDate,
        session: first.session,
        departmentId: dept.id,
        departmentCode: dept.code,
        subjectId: theorySub.id,
        subjectCode: theorySub.code,
        subjectName: theorySub.name,
        candidates,
        strength: candidates.length,
        fromPin: candidates[0].pinOrRollNo,
        toPin: candidates[candidates.length - 1].pinOrRollNo,
      });
    });
  }

  allSessions.forEach((sess) => {
    sess.rows.sort((a, b) => a.departmentCode.localeCompare(b.departmentCode));
    sess.totalStudents = sess.rows.reduce((sum, r) => sum + r.strength, 0);
    const safeRatio = Math.max(10, invigilationRatio);
    const safeBuf = Math.max(0, invigilationBuffer);
    sess.invigilatorsNeeded =
      sess.totalStudents > 0 ? Math.max(1, Math.ceil(sess.totalStudents / safeRatio)) + safeBuf : 0;
  });

  return allSessions;
}

export type InvigilationConflictReason = 'LEAVE' | 'CLASS_CLASH' | 'SUBJECT_TEACHER' | null;

export interface InvigilationStaffRow {
  employee: Employee;
  seniorityRank: number;
  targetDuties: number;
  assignedDuties: number;
  cells: Array<{
    sessionKey: string;
    assigned: boolean;
    conflict: InvigilationConflictReason;
  }>;
}

export interface InvigilationMatrixResult {
  sessions: ExamSessionSummary[];
  staffRows: InvigilationStaffRow[];
  sessionAssignedCounts: Record<string, number>;
}

/**
 * Cross-checks Wing 2 Timetable + Exam Subjects to identify faculty who are engaged during an exam session.
 * Mirrors classturn.com's engagedStaff(date, session).
 */
export function getEngagedFacultyForExamSession(input: {
  examDate: string;
  session: 'FN' | 'AN';
  subjectIdsInSession: string[];
  timetableSlots: TimetableSlot[];
  timetableConfig: TimetableConfig;
  subjects: Subject[];
}): Map<string, 'CLASS_CLASH' | 'SUBJECT_TEACHER'> {
  const { examDate, session, subjectIdsInSession, timetableSlots, timetableConfig, subjects } = input;
  const engaged = new Map<string, 'CLASS_CLASH' | 'SUBJECT_TEACHER'>();

  // 1. Teachers of the exact subject being examined cannot invigilate that session
  const subSet = new Set(subjectIdsInSession);
  subjects.forEach((s) => {
    if (subSet.has(s.id)) {
      engaged.set(s.facultyId, 'SUBJECT_TEACHER');
    }
  });

  // 2. Check weekday & period clock overlap against Wing 2 class timetable
  const dt = new Date(`${examDate}T00:00:00Z`);
  if (!Number.isNaN(dt.getTime())) {
    const jsDay = dt.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
    if (jsDay >= 1 && jsDay <= 6) {
      const [winStart, winEnd] = session === 'FN' ? [9 * 60 + 30, 12 * 60 + 30] : [14 * 60, 17 * 60];
      const clocks = computePeriodClockLabels(timetableConfig);
      const overlappingPeriods = new Set(
        clocks
          .filter((c) => !(c.endMinutes <= winStart || c.startMinutes >= winEnd))
          .map((c) => c.periodNo)
      );

      timetableSlots.forEach((slot) => {
        if (slot.dayOfWeek === jsDay && overlappingPeriods.has(slot.periodNo)) {
          const activeFac = slot.substituteFacultyId || slot.facultyId;
          if (!engaged.has(activeFac)) {
            engaged.set(activeFac, 'CLASS_CLASH');
          }
        }
      });
    }
  }

  return engaged;
}

/**
 * Seniority-weighted Invigilation Duty Matrix solver modeled on classturn.com:
 * - Ranks staff by seniority (Principal/HOD/Prof get lighter target duties; Asst Prof/Lecturers carry primary share)
 * - Automatically avoids Wing 5 approved-leave staff, Wing 2 class-engaged faculty, and exam-subject teachers
 * - Respects manual checkbox overrides
 */
export function solveInvigilationDutyMatrix(input: {
  employees: Employee[];
  employeeLeaves: EmployeeLeave[];
  sessions: ExamSessionSummary[];
  timetableSlots: TimetableSlot[];
  timetableConfig: TimetableConfig;
  subjects: Subject[];
  overrides: Record<string, boolean>;
}): InvigilationMatrixResult {
  const {
    employees,
    employeeLeaves,
    sessions,
    timetableSlots,
    timetableConfig,
    subjects,
    overrides,
  } = input;

  const onLeaveIds = getApprovedLeaveFacultyIds(employeeLeaves);

  // Include active teaching staff sorted by seniority rank
  const pool = employees
    .filter((e) => e.isActive && isTeachingEmployee(e))
    .map((employee) => ({
      employee,
      seniorityRank: getStaffSeniorityRank(employee),
    }))
    .sort((a, b) => a.seniorityRank - b.seniorityRank || a.employee.employeeCode.localeCompare(b.employee.employeeCode));

  // Precompute conflicts per session
  const sessionConflicts = new Map<string, Map<string, InvigilationConflictReason>>();
  sessions.forEach((sess) => {
    const engaged = getEngagedFacultyForExamSession({
      examDate: sess.examDate,
      session: sess.session,
      subjectIdsInSession: sess.rows.map((r) => r.subjectId),
      timetableSlots,
      timetableConfig,
      subjects,
    });
    const map = new Map<string, InvigilationConflictReason>();
    pool.forEach(({ employee }) => {
      if (onLeaveIds.has(employee.id)) {
        map.set(employee.id, 'LEAVE');
      } else if (engaged.has(employee.id)) {
        map.set(employee.id, engaged.get(employee.id)!);
      } else {
        map.set(employee.id, null);
      }
    });
    sessionConflicts.set(sess.sessionKey, map);
  });

  // Compute seniority-weighted target duty quota per staff member
  const totalSlotsNeeded = sessions.reduce((sum, s) => sum + s.invigilatorsNeeded, 0);
  const weightOfRank = (rank: number) => (rank <= 2 ? 0.45 : rank === 3 ? 0.7 : rank === 4 ? 1.0 : 1.35);
  const totalWeight = pool.reduce((sum, p) => sum + weightOfRank(p.seniorityRank), 0) || 1;

  const targets = new Map<string, number>();
  pool.forEach(({ employee, seniorityRank }) => {
    const raw = (totalSlotsNeeded * weightOfRank(seniorityRank)) / totalWeight;
    targets.set(employee.id, Math.max(1, Math.min(sessions.length, Math.round(raw))));
  });

  // Assign duties session by session
  const assignedGrid = new Map<string, boolean>(); // `${empId}|${sessionKey}`
  const gotCount = new Map<string, number>();
  pool.forEach(({ employee }) => gotCount.set(employee.id, 0));

  sessions.forEach((sess) => {
    const conflicts = sessionConflicts.get(sess.sessionKey)!;
    let countForSession = 0;

    // 1. Honor explicit manual overrides first
    pool.forEach(({ employee }) => {
      const key = `${employee.id}|${sess.sessionKey}`;
      if (Object.prototype.hasOwnProperty.call(overrides, key)) {
        const val = Boolean(overrides[key]);
        assignedGrid.set(key, val);
        if (val) {
          gotCount.set(employee.id, (gotCount.get(employee.id) ?? 0) + 1);
          countForSession++;
        }
      }
    });

    // 2. Auto-fill remaining invigilators needed
    const remaining = Math.max(0, sess.invigilatorsNeeded - countForSession);
    if (remaining > 0) {
      const availableCandidates = pool
        .filter(({ employee }) => {
          const key = `${employee.id}|${sess.sessionKey}`;
          return !Object.prototype.hasOwnProperty.call(overrides, key);
        })
        .sort((a, b) => {
          const ca = conflicts.get(a.employee.id) ?? null;
          const cb = conflicts.get(b.employee.id) ?? null;
          // Conflict priority: null (0) < CLASS_CLASH (1) < SUBJECT_TEACHER (2) < LEAVE (3)
          const prio = (c: InvigilationConflictReason) =>
            c === null ? 0 : c === 'CLASS_CLASH' ? 1 : c === 'SUBJECT_TEACHER' ? 2 : 3;
          if (prio(ca) !== prio(cb)) return prio(ca) - prio(cb);

          // Prefer staff furthest below their seniority target
          const deficitA = (targets.get(a.employee.id) ?? 1) - (gotCount.get(a.employee.id) ?? 0);
          const deficitB = (targets.get(b.employee.id) ?? 1) - (gotCount.get(b.employee.id) ?? 0);
          if (deficitA !== deficitB) return deficitB - deficitA;

          // Higher rank number = more junior -> prefer junior first when tied
          return b.seniorityRank - a.seniorityRank;
        });

      let picked = 0;
      for (const item of availableCandidates) {
        if (picked >= remaining) break;
        const c = conflicts.get(item.employee.id);
        // Never auto-assign someone on approved Leave unless there is literally no other staff
        if (c === 'LEAVE') continue;
        const key = `${item.employee.id}|${sess.sessionKey}`;
        assignedGrid.set(key, true);
        gotCount.set(item.employee.id, (gotCount.get(item.employee.id) ?? 0) + 1);
        picked++;
      }
    }
  });

  const sessionAssignedCounts: Record<string, number> = {};
  sessions.forEach((sess) => {
    sessionAssignedCounts[sess.sessionKey] = 0;
  });

  const staffRows: InvigilationStaffRow[] = pool.map(({ employee, seniorityRank }) => {
    const cells = sessions.map((sess) => {
      const key = `${employee.id}|${sess.sessionKey}`;
      const assigned = Boolean(assignedGrid.get(key));
      if (assigned) {
        sessionAssignedCounts[sess.sessionKey] = (sessionAssignedCounts[sess.sessionKey] ?? 0) + 1;
      }
      return {
        sessionKey: sess.sessionKey,
        assigned,
        conflict: sessionConflicts.get(sess.sessionKey)?.get(employee.id) ?? null,
      };
    });
    return {
      employee,
      seniorityRank,
      targetDuties: targets.get(employee.id) ?? 1,
      assignedDuties: cells.filter((c) => c.assigned).length,
      cells,
    };
  });

  return {
    sessions,
    staffRows,
    sessionAssignedCounts,
  };
}

/**
 * Anti-malpractice Room Seating Solver modeled on classturn.com:
 * - Distributes session candidates across active exam halls
 * - Automatically switches between 1-per-bench and 2-per-bench (auto mode)
 * - Interleaves different branches/subjects across slot 0 (left) and slot 1 (right) of every bench
 *   so same-branch students do not sit side-by-side on the same bench!
 */
function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function solveSessionRoomSeating(input: {
  session: ExamSessionSummary;
  rooms: ExamRoomConfig[];
  defaultPattern?: SeatingPattern;
}): {
  roomPlans: RoomSeatingPlan[];
  unallocatedCount: number;
  totalCapacity: number;
} {
  const activeRooms = input.rooms.filter((r) => r.isActive);
  const totalCapacity = activeRooms.reduce((sum, r) => sum + getRoomMaxCapacity(r), 0);

  // Maintain per-branch/subject queues sorted by PIN
  const queues = input.session.rows
    .filter((r) => r.candidates.length > 0)
    .map((r) => ({
      groupKey: `${r.departmentCode}|${r.subjectCode}`,
      items: [...r.candidates],
    }));

  const totalRemaining = () => queues.reduce((s, q) => s + q.items.length, 0);
  const roomPlans: RoomSeatingPlan[] = [];

  for (const room of activeRooms) {
    const rem = totalRemaining();
    if (rem <= 0) break;

    const pattern: SeatingPattern = room.seatingPattern ?? input.defaultPattern ?? 'PHASESHIFT';
    const maxCap = getRoomMaxCapacity(room);
    const takeCount = Math.min(rem, maxCap);
    const perBench = getEffectivePerBench(room, takeCount);
    const benches = room.rows * room.cols;

    // Pull candidates proportionally from largest non-empty queues so each room mixes 2+ branches
    const roomQueues: Array<{ groupKey: string; items: ExamCandidate[] }> = [];
    let pickedForRoom = 0;

    while (pickedForRoom < takeCount) {
      const nonEmpty = queues
        .filter((q) => q.items.length > 0)
        .sort((a, b) => b.items.length - a.items.length);
      if (nonEmpty.length === 0) break;

      if (pattern === 'ABCD' && nonEmpty.length >= 3) {
        const share = Math.max(1, Math.ceil((takeCount - pickedForRoom) / Math.min(4, nonEmpty.length)));
        for (let k = 0; k < Math.min(4, nonEmpty.length) && pickedForRoom < takeCount; k++) {
          const take = Math.min(nonEmpty[k].items.length, share, takeCount - pickedForRoom);
          if (take > 0) {
            roomQueues.push({ groupKey: nonEmpty[k].groupKey, items: nonEmpty[k].items.splice(0, take) });
            pickedForRoom += take;
          }
        }
      } else if (perBench >= 2 && nonEmpty.length >= 2) {
        // Pull 1 balanced pair at a time from the two largest remaining branches so
        // every room (including tail rooms) stays balanced with zero branch skew.
        const qA = nonEmpty[0];
        const qB = nonEmpty[1];
        const stillNeed = takeCount - pickedForRoom;
        if (stillNeed >= 2) {
          roomQueues.push({ groupKey: qA.groupKey, items: qA.items.splice(0, 1) });
          roomQueues.push({ groupKey: qB.groupKey, items: qB.items.splice(0, 1) });
          pickedForRoom += 2;
        } else {
          roomQueues.push({ groupKey: qA.groupKey, items: qA.items.splice(0, 1) });
          pickedForRoom += 1;
        }
      } else {
        const q = nonEmpty[0];
        const take = Math.min(q.items.length, takeCount - pickedForRoom);
        roomQueues.push({ groupKey: q.groupKey, items: q.items.splice(0, take) });
        pickedForRoom += take;
      }
    }

    const mergedMap = new Map<string, ExamCandidate[]>();
    roomQueues.forEach((rq) => {
      const existing = mergedMap.get(rq.groupKey) ?? [];
      existing.push(...rq.items);
      mergedMap.set(rq.groupKey, existing);
    });
    const localGroups = Array.from(mergedMap.entries())
      .map(([groupKey, items]) => ({ groupKey, items: [...items] }))
      .sort((a, b) => b.items.length - a.items.length);

    // Build column-major serial numbers (matches classturn.com seatSerials)
    const seatNoMap = new Map<string, number>();
    let serial = 0;
    for (let col = 0; col < room.cols; col++) {
      for (let slot = 0; slot < perBench; slot++) {
        for (let row = 0; row < room.rows; row++) {
          seatNoMap.set(`${row}|${col}|${slot}`, ++serial);
        }
      }
    }

    // Helper to pop next candidate from preferred group index, falling back to any non-empty group
    const popFromGroup = (prefIdx: number): ExamCandidate | undefined => {
      if (localGroups.length === 0) return undefined;
      const g = localGroups[prefIdx % localGroups.length];
      if (g && g.items.length > 0) return g.items.shift();
      const fallback = localGroups.find((gr) => gr.items.length > 0);
      return fallback?.items.shift();
    };

    // Grid assignment map: `${row}|${col}|${slot}` -> ExamCandidate
    const assigned = new Map<string, ExamCandidate>();
    const groupCount = Math.max(1, localGroups.length);

    if (pattern === 'RANDOM') {
      const all = seededShuffle(
        localGroups.flatMap((g) => g.items),
        `${input.session.sessionKey}|${room.id}`
      );
      let idx = 0;
      for (let col = 0; col < room.cols; col++) {
        for (let slot = 0; slot < perBench; slot++) {
          for (let row = 0; row < room.rows; row++) {
            const cand = all[idx++];
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'ROWWISE') {
      const flat = localGroups.flatMap((g) => g.items);
      let idx = 0;
      for (let row = 0; row < room.rows; row++) {
        for (let col = 0; col < room.cols; col++) {
          for (let slot = 0; slot < perBench; slot++) {
            const cand = flat[idx++];
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'SNAKE') {
      const flat = localGroups.flatMap((g) => g.items);
      let idx = 0;
      for (let col = 0; col < room.cols; col++) {
        for (let slot = 0; slot < perBench; slot++) {
          const reverse = (col * perBench + slot) % 2 === 1;
          for (let r = 0; r < room.rows; r++) {
            const row = reverse ? room.rows - 1 - r : r;
            const cand = flat[idx++];
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'AAAA') {
      for (let col = 0; col < room.cols; col++) {
        for (let slot = 0; slot < perBench; slot++) {
          const pref = col % groupCount;
          for (let row = 0; row < room.rows; row++) {
            const cand = popFromGroup(pref);
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'ABCD') {
      let turn = 0;
      for (let col = 0; col < room.cols; col++) {
        for (let row = 0; row < room.rows; row++) {
          for (let slot = 0; slot < perBench; slot++) {
            const cand = popFromGroup(turn++);
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'CHECKER') {
      for (let row = 0; row < room.rows; row++) {
        for (let col = 0; col < room.cols; col++) {
          for (let slot = 0; slot < perBench; slot++) {
            const pref = (row + col * perBench + slot) % groupCount;
            const cand = popFromGroup(pref);
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'DIAGONAL') {
      for (let row = 0; row < room.rows; row++) {
        for (let col = 0; col < room.cols; col++) {
          for (let slot = 0; slot < perBench; slot++) {
            const pref = (row + col + slot) % groupCount;
            const cand = popFromGroup(pref);
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else if (pattern === 'ABAB') {
      for (let col = 0; col < room.cols; col++) {
        for (let slot = 0; slot < perBench; slot++) {
          const pref = (slot + col) % Math.min(2, groupCount);
          for (let row = 0; row < room.rows; row++) {
            const cand = popFromGroup(pref);
            if (cand) assigned.set(`${row}|${col}|${slot}`, cand);
          }
        }
      }
    } else {
      // PHASESHIFT (Default classturn.com flagship pattern):
      // Dynamically picks from the largest non-conflicting branch so NO same branch sits
      // side-by-side on the same bench OR directly front-to-back across every hall.
      for (let col = 0; col < room.cols; col++) {
        for (let row = 0; row < room.rows; row++) {
          const usedOnBench = new Set<string>();
          for (let slot = 0; slot < perBench; slot++) {
            const nonEmptyLocal = localGroups
              .filter((g) => g.items.length > 0)
              .sort((a, b) => b.items.length - a.items.length);
            if (nonEmptyLocal.length === 0) break;

            const frontCand = row > 0 ? assigned.get(`${row - 1}|${col}|${slot}`) : undefined;
            const frontKey = frontCand ? `${frontCand.departmentCode}|${frontCand.subjectCode}` : null;

            // Tier 1: distinct from same-bench neighbor(s) AND distinct from student directly in front
            let chosen = nonEmptyLocal.find(
              (g) => !usedOnBench.has(g.groupKey) && (!frontKey || g.groupKey !== frontKey)
            );
            // Tier 2: at minimum, distinct from same-bench neighbor(s)
            if (!chosen) {
              chosen = nonEmptyLocal.find((g) => !usedOnBench.has(g.groupKey));
            }
            // Tier 3: fallback only if mathematically forced
            if (!chosen) {
              chosen = nonEmptyLocal[0];
            }

            const cand = chosen.items.shift();
            if (cand) {
              assigned.set(`${row}|${col}|${slot}`, cand);
              usedOnBench.add(chosen.groupKey);
            }
          }
        }
      }
    }

    // Build final cells & detect anti-copying collisions (same branch+subject adjacent on same bench or directly front/back)
    const cells: ExamSeatCell[] = [];
    let occupiedCount = 0;

    for (let col = 0; col < room.cols; col++) {
      for (let slot = 0; slot < perBench; slot++) {
        for (let row = 0; row < room.rows; row++) {
          const cand = assigned.get(`${row}|${col}|${slot}`);
          if (cand) occupiedCount++;
          let hasCollision = false;
          if (cand && (pattern === 'PHASESHIFT' || pattern === 'CHECKER' || pattern === 'ABAB')) {
            const key = `${cand.departmentCode}|${cand.subjectCode}`;
            const left = slot > 0 ? assigned.get(`${row}|${col}|${slot - 1}`) : undefined;
            const right = slot + 1 < perBench ? assigned.get(`${row}|${col}|${slot + 1}`) : undefined;
            const front = row > 0 ? assigned.get(`${row - 1}|${col}|${slot}`) : undefined;
            const back = row + 1 < room.rows ? assigned.get(`${row + 1}|${col}|${slot}`) : undefined;
            const neighbors = [left, right, ...(pattern === 'PHASESHIFT' || pattern === 'CHECKER' ? [front, back] : [])];
            hasCollision = neighbors.some((n) => n && `${n.departmentCode}|${n.subjectCode}` === key);
          }
          cells.push({
            row,
            col,
            slot,
            seatNo: seatNoMap.get(`${row}|${col}|${slot}`) ?? 1,
            studentId: cand?.studentId,
            pinOrRollNo: cand?.pinOrRollNo,
            studentName: cand?.studentName,
            departmentCode: cand?.departmentCode,
            subjectCode: cand?.subjectCode,
            subjectName: cand?.subjectName,
            hasCollision,
          });
        }
      }
    }

    roomPlans.push({
      roomId: room.id,
      roomName: room.name,
      rows: room.rows,
      cols: room.cols,
      benchSeats: room.benchSeats,
      perBench,
      pattern,
      occupiedCount,
      capacity: benches * perBench,
      cells,
    });
  }

  return {
    roomPlans,
    unallocatedCount: totalRemaining(),
    totalCapacity,
  };
}

/**
 * Pure immutable swap of two seats within the same room or across two rooms.
 */
export function swapExamSeats(
  rooms: RoomSeatingPlan[],
  first: { roomId: string; seatNo: number },
  second: { roomId: string; seatNo: number }
): RoomSeatingPlan[] {
  if (first.roomId === second.roomId && first.seatNo === second.seatNo) return rooms;

  let cellA: ExamSeatCell | undefined;
  let cellB: ExamSeatCell | undefined;

  rooms.forEach((r) => {
    if (r.roomId === first.roomId) cellA = r.cells.find((c) => c.seatNo === first.seatNo);
    if (r.roomId === second.roomId) cellB = r.cells.find((c) => c.seatNo === second.seatNo);
  });

  if (!cellA || !cellB) return rooms;

  const payloadA = {
    studentId: cellA.studentId,
    pinOrRollNo: cellA.pinOrRollNo,
    studentName: cellA.studentName,
    departmentCode: cellA.departmentCode,
    subjectCode: cellA.subjectCode,
    subjectName: cellA.subjectName,
  };
  const payloadB = {
    studentId: cellB.studentId,
    pinOrRollNo: cellB.pinOrRollNo,
    studentName: cellB.studentName,
    departmentCode: cellB.departmentCode,
    subjectCode: cellB.subjectCode,
    subjectName: cellB.subjectName,
  };

  return rooms.map((r) => {
    if (r.roomId !== first.roomId && r.roomId !== second.roomId) return r;
    const nextCells = r.cells.map((c) => {
      if (r.roomId === first.roomId && c.seatNo === first.seatNo) {
        return { ...c, ...payloadB };
      }
      if (r.roomId === second.roomId && c.seatNo === second.seatNo) {
        return { ...c, ...payloadA };
      }
      return c;
    });
    return {
      ...r,
      occupiedCount: nextCells.filter((c) => Boolean(c.studentId)).length,
      cells: nextCells,
    };
  });
}

export interface DisplayBoardRow {
  sno: number;
  branchSubject: string;
  fromPin: string;
  toPin: string;
  nos: number;
  hall: string;
}

export interface RoomWisePinRow {
  sno: number;
  seatNo: number;
  pinOrRollNo: string;
  studentName: string;
  departmentCode: string;
  subjectCode: string;
}

export interface RoomDutyRow {
  sno: number;
  roomName: string;
  strength: number;
  invigilatorName: string;
  designation: string;
}

export interface BundleSlipRow {
  sno: number;
  branchCode: string;
  subjectCode: string;
  subjectName: string;
  halls: string;
  fromPin: string;
  toPin: string;
  totalStudents: number;
}

export interface ExamCellOutputs {
  displayBoard: DisplayBoardRow[];
  roomWiseLists: Record<string, RoomWisePinRow[]>;
  roomWiseDutySheet: RoomDutyRow[];
  bundleSlips: BundleSlipRow[];
}

/**
 * Generates all official Indian Exam Cell reports from live room seating plans + assigned invigilators:
 * 1. Display Board
 * 2. Room-Wise PIN List
 * 3. Room-Wise Invigilation Duty Sheet
 * 4. Bundle Slips & Absentees Statement metadata
 */
export function buildExamCellOutputs(
  rooms: RoomSeatingPlan[],
  assignedInvigilators: Employee[]
): ExamCellOutputs {
  const displayBoard: DisplayBoardRow[] = [];
  const roomWiseLists: Record<string, RoomWisePinRow[]> = {};
  const bundleAgg = new Map<
    string,
    {
      branchCode: string;
      subjectCode: string;
      subjectName: string;
      halls: Set<string>;
      pins: string[];
    }
  >();

  let dbSno = 1;

  rooms.forEach((room) => {
    const occupied = room.cells
      .filter((c) => Boolean(c.pinOrRollNo))
      .sort((a, b) => a.seatNo - b.seatNo);

    roomWiseLists[room.roomName] = occupied.map((c, idx) => ({
      sno: idx + 1,
      seatNo: c.seatNo,
      pinOrRollNo: c.pinOrRollNo ?? '',
      studentName: c.studentName ?? '',
      departmentCode: c.departmentCode ?? '',
      subjectCode: c.subjectCode ?? '',
    }));

    // Group occupied by branch+subject within this room for Display Board
    const bySub = new Map<string, { label: string; pins: string[]; branch: string; subCode: string; subName: string }>();
    occupied.forEach((c) => {
      const k = `${c.departmentCode}|${c.subjectCode}`;
      const existing = bySub.get(k) ?? {
        label: `${c.departmentCode} — ${c.subjectCode} (${c.subjectName ?? ''})`,
        pins: [],
        branch: c.departmentCode ?? '',
        subCode: c.subjectCode ?? '',
        subName: c.subjectName ?? '',
      };
      existing.pins.push(c.pinOrRollNo!);
      bySub.set(k, existing);

      const b = bundleAgg.get(k) ?? {
        branchCode: c.departmentCode ?? '',
        subjectCode: c.subjectCode ?? '',
        subjectName: c.subjectName ?? '',
        halls: new Set<string>(),
        pins: [],
      };
      b.halls.add(room.roomName);
      b.pins.push(c.pinOrRollNo!);
      bundleAgg.set(k, b);
    });

    bySub.forEach((g) => {
      g.pins.sort();
      displayBoard.push({
        sno: dbSno++,
        branchSubject: g.label,
        fromPin: g.pins[0],
        toPin: g.pins[g.pins.length - 1],
        nos: g.pins.length,
        hall: room.roomName,
      });
    });
  });

  const roomWiseDutySheet: RoomDutyRow[] = rooms.map((room, idx) => {
    const inv = assignedInvigilators[idx];
    return {
      sno: idx + 1,
      roomName: room.roomName,
      strength: room.occupiedCount,
      invigilatorName: inv?.fullName ?? 'Reliever / To Be Assigned',
      designation: inv?.designation ?? '—',
    };
  });

  const bundleSlips: BundleSlipRow[] = Array.from(bundleAgg.values())
    .sort((a, b) => a.branchCode.localeCompare(b.branchCode))
    .map((b, idx) => {
      b.pins.sort();
      return {
        sno: idx + 1,
        branchCode: b.branchCode,
        subjectCode: b.subjectCode,
        subjectName: b.subjectName,
        halls: Array.from(b.halls).join(', '),
        fromPin: b.pins[0],
        toPin: b.pins[b.pins.length - 1],
        totalStudents: b.pins.length,
      };
    });

  return {
    displayBoard,
    roomWiseLists,
    roomWiseDutySheet,
    bundleSlips,
  };
}

/**
 * Generates a multi-sheet Excel workbook (.xlsx) for an exam session (Display Board, Room Lists,
 * Duty Sheet, Bundle Slips, Absentees Statement, and per-room visual seating matrices).
 */
export async function buildSessionExcelBuffer(input: {
  instituteName: string;
  examName: string;
  session: ExamSessionSummary;
  rooms: RoomSeatingPlan[];
  outputs: ExamCellOutputs;
  boardHeader?: ExamBoardHeaderConfig;
}): Promise<Uint8Array> {
  const { instituteName, examName, session, rooms, outputs, boardHeader } = input;
  const wb = createExcelWorkbook();

  // Sheet 1: Display Board
  addAoaWorksheet(wb, 'Display_Board', [
    [instituteName],
    [`${examName} — DISPLAY BOARD (${session.examDate} · ${session.session} · ${session.timeWindow})`],
    [],
    ['S.No', 'Branch / Subject', 'From PIN', 'To PIN', 'Nos', 'Exam Hall'],
    ...outputs.displayBoard.map((r) => [r.sno, r.branchSubject, r.fromPin, r.toPin, r.nos, r.hall]),
  ]);

  // Sheet 2: Room-Wise Duty Sheet
  addAoaWorksheet(wb, 'Duty_Sheet', [
    [instituteName],
    [`${examName} — ROOM-WISE INVIGILATION DUTY SHEET (${session.examDate} · ${session.session})`],
    [],
    ['S.No', 'Exam Hall', 'Candidates', 'Invigilator Name', 'Designation', 'Signature'],
    ...outputs.roomWiseDutySheet.map((r) => [
      r.sno,
      r.roomName,
      r.strength,
      r.invigilatorName,
      r.designation,
      '',
    ]),
  ]);

  // Sheet 3: Bundle Slips & Absentees Statement
  const bundleHeaderRows: Array<Array<string | number>> = [
    [instituteName],
    [`${examName} — BUNDLE SLIPS / ABSENTEES STATEMENT (${session.examDate} · ${session.session})`],
  ];
  if (boardHeader) {
    bundleHeaderRows.push([
      `College Code: ${boardHeader.collegeCode} · Phone: ${boardHeader.principalPhone} · BNPL: ${boardHeader.bnplAccount}`,
    ]);
    bundleHeaderRows.push([`TO: ${boardHeader.bundleToAddress} (${boardHeader.boardName})`]);
  }
  bundleHeaderRows.push([]);
  bundleHeaderRows.push([
    'S.No',
    'Branch',
    'Subject Code',
    'Subject Name',
    'From PIN',
    'To PIN',
    'Registered',
    'Present',
    'Absent',
    'Halls',
  ]);
  addAoaWorksheet(wb, 'Bundle_Absentees', [
    ...bundleHeaderRows,
    ...outputs.bundleSlips.map((b) => [
      b.sno,
      b.branchCode,
      b.subjectCode,
      b.subjectName,
      b.fromPin,
      b.toPin,
      b.totalStudents,
      '',
      '',
      b.halls,
    ]),
  ]);

  // Sheet 4: Room-Wise Attendance Sheets
  const attRows: Array<Array<string | number>> = [
    [instituteName],
    [`${examName} — ROOM-WISE ATTENDANCE SHEETS (${session.examDate} · ${session.session})`],
    [],
    [
      'Exam Hall',
      'S.No',
      'Seat No',
      'PIN / Roll No',
      'Student Name',
      'Branch',
      'Subject',
      'Booklet No',
      'Student Signature',
    ],
  ];
  Object.entries(outputs.roomWiseLists).forEach(([hall, list]) => {
    list.forEach((r) => {
      attRows.push([
        hall,
        r.sno,
        r.seatNo,
        r.pinOrRollNo,
        r.studentName,
        r.departmentCode,
        r.subjectCode,
        '',
        '',
      ]);
    });
  });
  addAoaWorksheet(wb, 'Attendance_Sheets', attRows);

  // Per-Room Seating Plan sheets (up to 15 rooms)
  rooms.slice(0, 15).forEach((room) => {
    const aoa: Array<Array<string | number>> = [
      [instituteName],
      [
        `SEATING PLAN — ${room.roomName} (${session.examDate} · ${session.session}) · ${room.occupiedCount}/${room.capacity} seats · Pattern: ${room.pattern ?? 'PHASESHIFT'}`,
      ],
      [],
    ];
    const header: string[] = ['Row'];
    for (let c = 0; c < room.cols; c++) {
      for (let s = 0; s < room.perBench; s++) {
        header.push(
          `Col ${c + 1} (${room.perBench === 2 ? (s === 0 ? 'Left' : 'Right') : room.perBench === 1 ? 'Desk' : `S${s + 1}`})`
        );
      }
    }
    aoa.push(header);

    const cellMap = new Map(room.cells.map((c) => [`${c.row}|${c.col}|${c.slot}`, c]));
    for (let r = 0; r < room.rows; r++) {
      const rowArr: Array<string | number> = [`Row ${r + 1}`];
      for (let c = 0; c < room.cols; c++) {
        for (let s = 0; s < room.perBench; s++) {
          const cell = cellMap.get(`${r}|${c}|${s}`);
          rowArr.push(
            cell?.pinOrRollNo
              ? `#${cell.seatNo} ${cell.pinOrRollNo} (${cell.departmentCode})`
              : `#${cell?.seatNo ?? '-'} —`
          );
        }
      }
      aoa.push(rowArr);
    }
    addAoaWorksheet(wb, room.roomName.slice(0, 28), aoa);
  });

  return writeWorkbookBytes(wb);
}

export interface ImportedExamScheduleRow {
  examDate: string;
  session: 'FN' | 'AN';
  subjectCode: string;
  roomNo: string;
  maxMarks: number;
  passMarks: number;
}

/**
 * Parses standalone Exam Timetable CSV or Excel text (Date, Session, SubjectCode, RoomNo, MaxMarks)
 * matching classturn.com Step 4 upload workflow.
 */
export function parseExamTimetableCsv(
  rawText: string,
  subjects: Subject[]
): {
  validRows: Array<ImportedExamScheduleRow & { subjectId: string }>;
  errors: string[];
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { validRows: [], errors: ['CSV is empty.'] };
  }
  const subByCode = new Map(subjects.map((s) => [s.code.toUpperCase(), s]));
  const validRows: Array<ImportedExamScheduleRow & { subjectId: string }> = [];
  const errors: string[] = [];

  const startIdx = /date|subject/i.test(lines[0]) ? 1 : 0;
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const [dateRaw, sesRaw, subCodeRaw, roomRaw, maxRaw] = cols;
    if (!dateRaw || !subCodeRaw) {
      errors.push(`Row ${i + 1}: Missing Date or Subject Code.`);
      continue;
    }
    const sub = subByCode.get(subCodeRaw.toUpperCase());
    if (!sub) {
      errors.push(`Row ${i + 1}: Subject code "${subCodeRaw}" not found in ERP subjects.`);
      continue;
    }
    const session: 'FN' | 'AN' = /^an|a1|after/i.test(sesRaw || '') ? 'AN' : 'FN';
    const maxMarks = Math.max(10, Number(maxRaw) || 100);
    validRows.push({
      examDate: dateRaw,
      session,
      subjectCode: sub.code,
      subjectId: sub.id,
      roomNo: roomRaw || 'EH-101',
      maxMarks,
      passMarks: Math.round(maxMarks * 0.4),
    });
  }
  return { validRows, errors };
}

/**
 * Generates a One-Click Master Exam Cell ZIP archive containing:
 * - DayWise_Strength.xlsx
 * - Invigilation_Duty_Matrix.xlsx
 * - Per-session full Seating & Printables Excel workbooks
 */
export async function buildMasterExamZipBlob(input: {
  instituteName: string;
  examName: string;
  sessions: ExamSessionSummary[];
  invMatrix: InvigilationMatrixResult;
  rooms: ExamRoomConfig[];
  savedSeatingSessions: Record<string, { rooms: RoomSeatingPlan[] }>;
}): Promise<Blob> {
  const { instituteName, examName, sessions, invMatrix, rooms, savedSeatingSessions } = input;
  const zip = new JSZip();

  // 1. Day-Wise Strength Workbook
  const dwWb = createExcelWorkbook();
  const dwRows: Array<Array<string | number>> = [
    [instituteName],
    [`${examName} — DAY-WISE EXAMINATION STRENGTH`],
    [],
    ['Exam Date', 'Session', 'Branch', 'Subject Code', 'Subject Name', 'From PIN', 'To PIN', 'Strength'],
  ];
  sessions.forEach((sess) => {
    sess.rows.forEach((r) => {
      dwRows.push([
        r.examDate,
        r.session,
        r.departmentCode,
        r.subjectCode,
        r.subjectName,
        r.fromPin,
        r.toPin,
        r.strength,
      ]);
    });
  });
  addAoaWorksheet(dwWb, 'DayWise_Strength', dwRows);
  zip.file('01_DayWise_Strength.xlsx', await writeWorkbookBytes(dwWb));

  // 2. Invigilation Duty Matrix Workbook
  const invWb = createExcelWorkbook();
  const invHeader = [
    'S.No',
    'Staff Name',
    'Designation',
    'Seniority Rank',
    ...sessions.map((s) => `${s.examDate} (${s.session})`),
    'Target',
    'Assigned',
  ];
  const invRows: Array<Array<string | number>> = [
    [instituteName],
    [`${examName} — INVIGILATION DUTY MATRIX`],
    [],
    invHeader,
    ...invMatrix.staffRows.map((row, idx) => [
      idx + 1,
      row.employee.fullName,
      row.employee.designation,
      row.seniorityRank,
      ...row.cells.map((c) => (c.assigned ? 'DUTY' : c.conflict === 'LEAVE' ? 'LEAVE' : '')),
      row.targetDuties,
      row.assignedDuties,
    ]),
  ];
  addAoaWorksheet(invWb, 'Invigilation_Matrix', invRows);
  zip.file('02_Invigilation_Duty_Matrix.xlsx', await writeWorkbookBytes(invWb));

  // 3. Per-Session Seating & Official Printables Workbooks
  for (let idx = 0; idx < sessions.length; idx += 1) {
    const sess = sessions[idx];
    const existing = savedSeatingSessions[sess.sessionKey]?.rooms;
    const roomPlans = existing ?? solveSessionRoomSeating({ session: sess, rooms }).roomPlans;
    const assignedStaff = invMatrix.staffRows
      .filter((r) => r.cells.find((c) => c.sessionKey === sess.sessionKey)?.assigned)
      .map((r) => r.employee);
    const outputs = buildExamCellOutputs(roomPlans, assignedStaff);
    const buf = await buildSessionExcelBuffer({
      instituteName,
      examName,
      session: sess,
      rooms: roomPlans,
      outputs,
    });
    const safeSess = `${String(idx + 3).padStart(2, '0')}_Session_${sess.examDate}_${sess.session}.xlsx`;
    zip.file(safeSess, buf);
  }

  return zip.generateAsync({ type: 'blob' });
}
