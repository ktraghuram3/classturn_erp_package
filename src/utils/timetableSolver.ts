import * as XLSX from 'xlsx';
import {
  Department,
  Employee,
  EmployeeLeave,
  Subject,
  TimetableConfig,
  TimetableLockEntry,
  TimetableSlot,
  TimetableViolation,
} from '../types/erp';
import { getApprovedLeaveFacultyIds } from './erpEngine';

export const DEFAULT_TIMETABLE_CONFIG: TimetableConfig = {
  days: 5,
  periodsPerDay: 6,
  periodDurationMin: 50,
  startTime: '09:30',
  lunchAfterPeriod: 4,
  lunchDurationMin: 50,
  extraBreaks: '2:10',
  maxSameSubjectPerDay: 2,
  labConsecutivePeriods: 2,
};

export const WEEKDAY_LABELS: Array<{ num: number; short: string; full: string }> = [
  { num: 1, short: 'Mon', full: 'Monday' },
  { num: 2, short: 'Tue', full: 'Tuesday' },
  { num: 3, short: 'Wed', full: 'Wednesday' },
  { num: 4, short: 'Thu', full: 'Thursday' },
  { num: 5, short: 'Fri', full: 'Friday' },
  { num: 6, short: 'Sat', full: 'Saturday' },
];

export interface PeriodClockSlot {
  periodNo: number;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  breakAfterLabel?: string;
}

export function makeTimetableLockKey(
  departmentId: string,
  semester: number,
  section: string,
  dayOfWeek: number,
  periodNo: number
): string {
  return `${departmentId}|${semester}|${section}|${dayOfWeek}|${periodNo}`;
}

export function makeUnavailableKey(
  facultyId: string,
  dayOfWeek: number,
  periodNo: number
): string {
  return `${facultyId}|${dayOfWeek}|${periodNo}`;
}

function formatClock(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseExtraBreaks(raw: string): Map<number, number> {
  const map = new Map<number, number>();
  if (!raw || !raw.trim()) return map;
  raw.split(',').forEach((chunk) => {
    const [pStr, mStr] = chunk.trim().split(':');
    const p = Number(pStr);
    const mins = Number(mStr);
    if (Number.isInteger(p) && p >= 1 && Number.isFinite(mins) && mins > 0 && mins <= 120) {
      map.set(p, Math.round(mins));
    }
  });
  return map;
}

/**
 * Computes exact period start/end clock timings from Working Day Settings
 * (startTime, periodDurationMin, lunchAfterPeriod, lunchDurationMin, extraBreaks).
 */
export function computePeriodClockLabels(cfg: TimetableConfig): PeriodClockSlot[] {
  const match = /^(\d{1,2}):(\d{2})$/.exec((cfg.startTime || '09:30').trim());
  const startH = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
  const startM = match ? Math.min(59, Math.max(0, Number(match[2]))) : 30;
  const dur = Math.max(25, Math.min(120, Math.round(cfg.periodDurationMin || 50)));
  const periods = Math.max(4, Math.min(9, Math.round(cfg.periodsPerDay || 7)));
  const lunchAfter = Math.max(1, Math.min(periods - 1, Math.round(cfg.lunchAfterPeriod || 4)));
  const lunchMin = Math.max(15, Math.min(120, Math.round(cfg.lunchDurationMin || 50)));
  const extraMap = parseExtraBreaks(cfg.extraBreaks);

  const result: PeriodClockSlot[] = [];
  let cursor = startH * 60 + startM;

  for (let p = 1; p <= periods; p++) {
    const startMinutes = cursor;
    const endMinutes = cursor + dur;
    let breakAfterLabel: string | undefined;

    cursor = endMinutes;
    if (p === lunchAfter) {
      breakAfterLabel = `Lunch (${lunchMin}m)`;
      cursor += lunchMin;
    } else if (extraMap.has(p)) {
      const bm = extraMap.get(p)!;
      breakAfterLabel = `Break (${bm}m)`;
      cursor += bm;
    }

    result.push({
      periodNo: p,
      startTime: formatClock(startMinutes),
      endTime: formatClock(endMinutes),
      startMinutes,
      endMinutes,
      breakAfterLabel,
    });
  }

  return result;
}

export function isTeachingEmployee(emp: Employee): boolean {
  if (emp.staffGroup) {
    return emp.staffGroup === 'Teaching' || emp.staffGroup === 'Labs';
  }
  const d = emp.designation.toLowerCase();
  return (
    d.includes('prof') ||
    d.includes('hod') ||
    d.includes('lecturer') ||
    d.includes('teacher') ||
    d.includes('faculty') ||
    d.includes('lab') ||
    d.includes('instructor')
  );
}

export function getDefaultWeeklyTargetHours(designation: string): number {
  const d = designation.toLowerCase();
  if (d.includes('principal')) return 4;
  if (d.includes('hod')) return 10;
  if (d.includes('professor') && !d.includes('assoc') && !d.includes('asst') && !d.includes('assistant')) {
    return 12;
  }
  if (d.includes('assoc')) return 14;
  if (d.includes('asst') || d.includes('assistant') || d.includes('lecturer')) return 16;
  if (d.includes('lab') || d.includes('instructor')) return 12;
  return 0;
}

export interface MultiBranchSolveInput {
  departments: Department[];
  subjects: Subject[];
  employees: Employee[];
  employeeLeaves: EmployeeLeave[];
  config: TimetableConfig;
  unavailableKeys: string[];
  locks: Record<string, TimetableLockEntry>;
  targetDepartmentId?: string; // If set, re-solve only this branch while keeping other branches fixed
  existingSlots?: TimetableSlot[];
  semester?: number;
  section?: string;
  seedOffset?: number;
}

export interface MultiBranchSolveResult {
  slots: TimetableSlot[];
  violations: TimetableViolation[];
  stats: {
    totalSlots: number;
    lockedPreserved: number;
    facultyClashes: number;
    unavailableBreaches: number;
  };
}

/**
 * Pure client-side multi-branch clash-free timetable solver modeled after classturn.com:
 * - Preserves all user-locked cells verbatim
 * - Avoids cross-branch faculty double-booking on any (day, period)
 * - Respects Faculty Teaching Availability Matrix (unavailableKeys)
 * - Places LAB subjects as consecutive labConsecutivePeriods blocks without crossing lunch
 * - Enforces maxSameSubjectPerDay for theory subjects
 */
export function solveMultiBranchTimetable(input: MultiBranchSolveInput): MultiBranchSolveResult {
  const {
    departments,
    subjects,
    employees,
    config,
    unavailableKeys,
    locks,
    targetDepartmentId,
    existingSlots = [],
    semester = 5,
    section = 'A',
    seedOffset = 0,
  } = input;

  const daysCount = Math.max(5, Math.min(6, Math.round(config.days || 6)));
  const periodsCount = Math.max(4, Math.min(9, Math.round(config.periodsPerDay || 7)));
  const lunchAfter = Math.max(1, Math.min(periodsCount - 1, Math.round(config.lunchAfterPeriod || 4)));
  const maxSamePerDay = Math.max(1, Math.min(3, Math.round(config.maxSameSubjectPerDay || 1)));
  const labBlockLen = Math.max(
    2,
    Math.min(periodsCount - lunchAfter, Math.round(config.labConsecutivePeriods || 3))
  );

  const periodClocks = computePeriodClockLabels(config);
  const clockByPeriod = new Map(periodClocks.map((c) => [c.periodNo, c]));
  const unavailSet = new Set(unavailableKeys);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  // Track faculty busy across ALL branches: `${facultyId}|${day}|${period}`
  const facultyBusy = new Set<string>();
  const finalSlots: TimetableSlot[] = [];
  let lockedPreserved = 0;

  // 1. Keep slots of untouched departments when solving a single department
  const keptDepartments = new Set<string>();
  if (targetDepartmentId) {
    existingSlots.forEach((slot) => {
      if (slot.departmentId !== targetDepartmentId) {
        if (slot.dayOfWeek <= daysCount && slot.periodNo <= periodsCount) {
          const clock = clockByPeriod.get(slot.periodNo);
          finalSlots.push({
            ...slot,
            startTime: clock?.startTime ?? slot.startTime,
            endTime: clock?.endTime ?? slot.endTime,
          });
          facultyBusy.add(`${slot.facultyId}|${slot.dayOfWeek}|${slot.periodNo}`);
        }
        keptDepartments.add(slot.departmentId);
      }
    });
  }

  const deptsToSolve = targetDepartmentId
    ? departments.filter((d) => d.id === targetDepartmentId)
    : departments;

  // 2. Pre-place all LOCKED cells for departments being solved so they reserve faculty first
  const deptGrids = new Map<string, Map<string, TimetableSlot>>();
  deptsToSolve.forEach((dept) => {
    const grid = new Map<string, TimetableSlot>();
    deptGrids.set(dept.id, grid);

    for (let day = 1; day <= daysCount; day++) {
      for (let p = 1; p <= periodsCount; p++) {
        const lockKey = makeTimetableLockKey(dept.id, semester, section, day, p);
        const lock = locks[lockKey];
        if (lock && subjectById.has(lock.subjectId)) {
          const clock = clockByPeriod.get(p);
          const slot: TimetableSlot = {
            id: `tt-${dept.code.toLowerCase()}-d${day}-p${p}`,
            departmentId: dept.id,
            semester,
            section,
            dayOfWeek: day,
            periodNo: p,
            startTime: clock?.startTime ?? '09:30',
            endTime: clock?.endTime ?? '10:20',
            subjectId: lock.subjectId,
            facultyId: lock.facultyId,
            roomNo: lock.roomNo,
          };
          grid.set(`${day}|${p}`, slot);
          facultyBusy.add(`${lock.facultyId}|${day}|${p}`);
          lockedPreserved++;
        }
      }
    }
  });

  // 3. Solve each department branch
  deptsToSolve.forEach((dept, deptIdx) => {
    const grid = deptGrids.get(dept.id)!;
    const deptSubjects = subjects.filter((s) => s.departmentId === dept.id);
    if (deptSubjects.length === 0) return;

    const labSubjects = deptSubjects.filter((s) => s.subjectType === 'LAB');
    const theorySubjects = deptSubjects.filter((s) => s.subjectType !== 'LAB');
    const deptTeachingStaff = employees.filter(
      (e) => e.departmentId === dept.id && isTeachingEmployee(e) && e.isActive
    );
    const fallbackStaff = employees.filter((e) => isTeachingEmployee(e) && e.isActive);

    // Helper: pick an available faculty member (prefer subject's primary faculty, else dept peer)
    const resolveFacultyForPeriods = (
      sub: Subject,
      day: number,
      periods: number[],
      strictAvailability: boolean
    ): string | null => {
      const candidates = [
        sub.facultyId,
        ...deptTeachingStaff.map((e) => e.id).filter((id) => id !== sub.facultyId),
        ...fallbackStaff.map((e) => e.id).filter((id) => id !== sub.facultyId),
      ];
      const seen = new Set<string>();
      for (const fid of candidates) {
        if (!fid || seen.has(fid)) continue;
        seen.add(fid);
        const ok = periods.every((p) => {
          if (facultyBusy.has(`${fid}|${day}|${p}`)) return false;
          if (strictAvailability && unavailSet.has(makeUnavailableKey(fid, day, p))) return false;
          return true;
        });
        if (ok) return fid;
      }
      return null;
    };

    const countSubjectOnDay = (subId: string, day: number): number => {
      let c = 0;
      for (let p = 1; p <= periodsCount; p++) {
        if (grid.get(`${day}|${p}`)?.subjectId === subId) c++;
      }
      return c;
    };

    const countSubjectTotal = (subId: string): number => {
      let c = 0;
      grid.forEach((s) => {
        if (s.subjectId === subId) c++;
      });
      return c;
    };

    // 3A. Place LAB blocks consecutively (2 lab sessions per week if multiple days, without crossing lunch)
    const afternoonStart = lunchAfter + 1;
    const candidateBlockStarts: number[] = [];
    if (afternoonStart + labBlockLen - 1 <= periodsCount) {
      candidateBlockStarts.push(afternoonStart);
    }
    for (let s = 1; s + labBlockLen - 1 <= lunchAfter; s++) {
      candidateBlockStarts.push(s);
    }

    labSubjects.forEach((lab, labIdx) => {
      // Aim for 2 lab blocks per week per lab subject (e.g., Batch A & Batch B or 2 lab afternoons)
      const desiredBlocks = Math.min(2, Math.floor(daysCount / 2));
      const existingLabSlots = countSubjectTotal(lab.id);
      let blocksPlaced = Math.floor(existingLabSlots / labBlockLen);

      for (let attempt = 0; attempt < daysCount && blocksPlaced < desiredBlocks; attempt++) {
        const day = ((deptIdx + labIdx * 2 + seedOffset + attempt * 2) % daysCount) + 1;
        if (countSubjectOnDay(lab.id, day) > 0) continue;

        for (const startP of candidateBlockStarts) {
          const blockPeriods = Array.from({ length: labBlockLen }, (_, k) => startP + k);
          if (blockPeriods.some((p) => grid.has(`${day}|${p}`))) continue;

          const fid =
            resolveFacultyForPeriods(lab, day, blockPeriods, true) ??
            resolveFacultyForPeriods(lab, day, blockPeriods, false);
          if (!fid) continue;

          blockPeriods.forEach((p) => {
            const clock = clockByPeriod.get(p);
            grid.set(`${day}|${p}`, {
              id: `tt-${dept.code.toLowerCase()}-d${day}-p${p}`,
              departmentId: dept.id,
              semester,
              section,
              dayOfWeek: day,
              periodNo: p,
              startTime: clock?.startTime ?? '14:00',
              endTime: clock?.endTime ?? '14:50',
              subjectId: lab.id,
              facultyId: fid,
              roomNo: `${dept.code}-LAB-01`,
            });
            facultyBusy.add(`${fid}|${day}|${p}`);
          });
          blocksPlaced++;
          break;
        }
      }
    });

    // 3B. Fill remaining theory periods while enforcing maxSameSubjectPerDay, availability & cross-branch clash-free
    const totalGridCells = daysCount * periodsCount;
    const theoryPool = theorySubjects.length > 0 ? theorySubjects : deptSubjects;

    // Desired weekly quota per theory subject (balanced across remaining cells)
    const remainingOpenCells = totalGridCells - grid.size;
    // Leave at least 0–2 library/mentoring free periods on Saturday afternoon if maxSamePerDay*theoryCount < periodsCount
    const maxTheoreticalPerDay = Math.min(periodsCount, theoryPool.length * maxSamePerDay);
    const targetFillPerSubject = Math.max(
      4,
      Math.ceil(Math.min(remainingOpenCells, daysCount * maxTheoreticalPerDay) / theoryPool.length)
    );

    const subjectAssigned = new Map<string, number>();
    theoryPool.forEach((s) => subjectAssigned.set(s.id, countSubjectTotal(s.id)));

    for (let day = 1; day <= daysCount; day++) {
      for (let p = 1; p <= periodsCount; p++) {
        if (grid.has(`${day}|${p}`)) continue;

        // Sort theory subjects by fewest assigned this week, deterministic tiebreak with seedOffset
        const ordered = [...theoryPool].sort((a, b) => {
          const ca = subjectAssigned.get(a.id) ?? 0;
          const cb = subjectAssigned.get(b.id) ?? 0;
          if (ca !== cb) return ca - cb;
          const ia = (theoryPool.indexOf(a) + day + p + seedOffset + deptIdx) % theoryPool.length;
          const ib = (theoryPool.indexOf(b) + day + p + seedOffset + deptIdx) % theoryPool.length;
          return ia - ib;
        });

        let chosen: { sub: Subject; fid: string } | null = null;

        // Pass 1: Strict maxSamePerDay + strict availability + prefer primary faculty
        for (const sub of ordered) {
          if (countSubjectOnDay(sub.id, day) >= maxSamePerDay) continue;
          if ((subjectAssigned.get(sub.id) ?? 0) >= targetFillPerSubject + 2) continue;
          const primaryFree =
            !facultyBusy.has(`${sub.facultyId}|${day}|${p}`) &&
            !unavailSet.has(makeUnavailableKey(sub.facultyId, day, p));
          if (primaryFree) {
            chosen = { sub, fid: sub.facultyId };
            break;
          }
        }

        // Pass 2: Strict maxSamePerDay + any available dept/college faculty
        if (!chosen) {
          for (const sub of ordered) {
            if (countSubjectOnDay(sub.id, day) >= maxSamePerDay) continue;
            const fid = resolveFacultyForPeriods(sub, day, [p], true);
            if (fid) {
              chosen = { sub, fid };
              break;
            }
          }
        }

        // Pass 3 (only if maxSamePerDay cannot fill morning core periods 1..lunchAfter): relax maxSamePerDay by +1
        if (!chosen && p <= lunchAfter) {
          for (const sub of ordered) {
            if (countSubjectOnDay(sub.id, day) >= maxSamePerDay + 1) continue;
            const fid =
              resolveFacultyForPeriods(sub, day, [p], true) ??
              resolveFacultyForPeriods(sub, day, [p], false);
            if (fid) {
              chosen = { sub, fid };
              break;
            }
          }
        }

        if (chosen) {
          const clock = clockByPeriod.get(p);
          grid.set(`${day}|${p}`, {
            id: `tt-${dept.code.toLowerCase()}-d${day}-p${p}`,
            departmentId: dept.id,
            semester,
            section,
            dayOfWeek: day,
            periodNo: p,
            startTime: clock?.startTime ?? '09:30',
            endTime: clock?.endTime ?? '10:20',
            subjectId: chosen.sub.id,
            facultyId: chosen.fid,
            roomNo: `LH-${dept.code}-${semester}0${(p % 2) + 1}`,
          });
          facultyBusy.add(`${chosen.fid}|${day}|${p}`);
          subjectAssigned.set(chosen.sub.id, (subjectAssigned.get(chosen.sub.id) ?? 0) + 1);
        }
      }
    }

    grid.forEach((slot) => finalSlots.push(slot));
  });

  // Sort deterministically by dept, day, period
  finalSlots.sort(
    (a, b) =>
      a.departmentId.localeCompare(b.departmentId) ||
      a.dayOfWeek - b.dayOfWeek ||
      a.periodNo - b.periodNo
  );

  const audit = auditTimetableConstraints({
    slots: finalSlots,
    departments,
    subjects,
    employees,
    config,
    unavailableKeys,
    weeklyTargetOverrides: {},
  });

  return {
    slots: finalSlots,
    violations: audit.violations,
    stats: {
      totalSlots: finalSlots.length,
      lockedPreserved,
      facultyClashes: audit.facultyClashes,
      unavailableBreaches: audit.unavailableBreaches,
    },
  };
}

export interface FacultyWorkloadRow {
  employee: Employee;
  departmentCode: string;
  assignedPeriods: number;
  prescribedPeriods: number;
  status: 'OPTIMAL' | 'OVERLOADED' | 'UNDERLOADED';
}

export interface TimetableAuditResult {
  violations: TimetableViolation[];
  workloadRows: FacultyWorkloadRow[];
  facultyClashes: number;
  unavailableBreaches: number;
  maxSameDayBreaches: number;
}

/**
 * Inspects a generated timetable for:
 * 1. Faculty double-booking clashes across branches
 * 2. Faculty scheduled during unavailable (unticked) periods
 * 3. Theory subjects exceeding maxSameSubjectPerDay
 * 4. Weekly faculty workload vs prescribed hours
 */
export function auditTimetableConstraints(input: {
  slots: TimetableSlot[];
  departments: Department[];
  subjects: Subject[];
  employees: Employee[];
  config: TimetableConfig;
  unavailableKeys: string[];
  weeklyTargetOverrides: Record<string, number>;
}): TimetableAuditResult {
  const { slots, departments, subjects, employees, config, unavailableKeys, weeklyTargetOverrides } =
    input;

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const unavailSet = new Set(unavailableKeys);

  const violations: TimetableViolation[] = [];
  let facultyClashes = 0;
  let unavailableBreaches = 0;
  let maxSameDayBreaches = 0;

  // 1. Check cross-branch faculty clashes + unavailability breaches
  const seenFacultySlot = new Map<string, TimetableSlot>();
  const facultyPeriodCount = new Map<string, number>();
  const deptDaySubCount = new Map<string, number>();

  for (const slot of slots) {
    const activeFac = slot.substituteFacultyId || slot.facultyId;
    const facKey = `${activeFac}|${slot.dayOfWeek}|${slot.periodNo}`;
    facultyPeriodCount.set(activeFac, (facultyPeriodCount.get(activeFac) ?? 0) + 1);

    const existing = seenFacultySlot.get(facKey);
    if (existing) {
      facultyClashes++;
      const emp = empMap.get(activeFac);
      const d1 = deptMap.get(existing.departmentId)?.code ?? existing.departmentId;
      const d2 = deptMap.get(slot.departmentId)?.code ?? slot.departmentId;
      const dayLbl = WEEKDAY_LABELS.find((d) => d.num === slot.dayOfWeek)?.short ?? `D${slot.dayOfWeek}`;
      violations.push({
        severity: 'ERROR',
        facultyId: activeFac,
        message: `Faculty clash: ${emp?.fullName ?? activeFac} assigned to both ${d1} and ${d2} on ${dayLbl} P${slot.periodNo}.`,
      });
    } else {
      seenFacultySlot.set(facKey, slot);
    }

    if (unavailSet.has(makeUnavailableKey(activeFac, slot.dayOfWeek, slot.periodNo))) {
      unavailableBreaches++;
      const emp = empMap.get(activeFac);
      const dayLbl = WEEKDAY_LABELS.find((d) => d.num === slot.dayOfWeek)?.short ?? `D${slot.dayOfWeek}`;
      violations.push({
        severity: 'ERROR',
        facultyId: activeFac,
        departmentId: slot.departmentId,
        message: `Availability conflict: ${emp?.fullName ?? activeFac} is marked unavailable on ${dayLbl} P${slot.periodNo}.`,
      });
    }

    const sub = subMap.get(slot.subjectId);
    if (sub && sub.subjectType !== 'LAB') {
      const dsKey = `${slot.departmentId}|${slot.dayOfWeek}|${slot.subjectId}`;
      const next = (deptDaySubCount.get(dsKey) ?? 0) + 1;
      deptDaySubCount.set(dsKey, next);
      if (next === config.maxSameSubjectPerDay + 1) {
        maxSameDayBreaches++;
        const dCode = deptMap.get(slot.departmentId)?.code ?? slot.departmentId;
        const dayLbl = WEEKDAY_LABELS.find((d) => d.num === slot.dayOfWeek)?.short ?? `D${slot.dayOfWeek}`;
        violations.push({
          severity: 'WARNING',
          departmentId: slot.departmentId,
          message: `Repeated subject: ${dCode} has ${sub.code} more than ${config.maxSameSubjectPerDay}x on ${dayLbl}.`,
        });
      }
    }
  }

  // 2. Faculty weekly workload rows
  const teachingStaff = employees.filter((e) => e.isActive && isTeachingEmployee(e));
  const workloadRows: FacultyWorkloadRow[] = teachingStaff.map((emp) => {
    const assignedPeriods = facultyPeriodCount.get(emp.id) ?? 0;
    const prescribedPeriods =
      weeklyTargetOverrides[emp.id] ?? getDefaultWeeklyTargetHours(emp.designation);
    let status: FacultyWorkloadRow['status'] = 'OPTIMAL';
    if (prescribedPeriods > 0 && assignedPeriods > prescribedPeriods + 2) {
      status = 'OVERLOADED';
      violations.push({
        severity: 'WARNING',
        facultyId: emp.id,
        departmentId: emp.departmentId,
        message: `Workload overrun: ${emp.fullName} has ${assignedPeriods} hrs/wk vs prescribed ${prescribedPeriods} hrs/wk.`,
      });
    } else if (prescribedPeriods > 0 && assignedPeriods === 0) {
      status = 'UNDERLOADED';
    }
    return {
      employee: emp,
      departmentCode: deptMap.get(emp.departmentId)?.code ?? 'GEN',
      assignedPeriods,
      prescribedPeriods,
      status,
    };
  });

  workloadRows.sort((a, b) => b.assignedPeriods - a.assignedPeriods);

  return {
    violations,
    workloadRows,
    facultyClashes,
    unavailableBreaches,
    maxSameDayBreaches,
  };
}

/**
 * Builds a single faculty member's personal weekly timetable grid across all branches.
 */
export function buildStaffPersonalTimetable(
  employeeId: string,
  slots: TimetableSlot[]
): {
  grid: Map<string, TimetableSlot>;
  totalPeriods: number;
  substitutePeriods: number;
} {
  const grid = new Map<string, TimetableSlot>();
  let totalPeriods = 0;
  let substitutePeriods = 0;

  for (const slot of slots) {
    const isSub = slot.substituteFacultyId === employeeId;
    const isRegular = !slot.substituteFacultyId && slot.facultyId === employeeId;
    if (isSub || isRegular) {
      grid.set(`${slot.dayOfWeek}|${slot.periodNo}`, slot);
      totalPeriods++;
      if (isSub) substitutePeriods++;
    }
  }

  return { grid, totalPeriods, substitutePeriods };
}

export interface FreeStaffCell {
  dayOfWeek: number;
  periodNo: number;
  freeFaculty: Employee[];
  busyCount: number;
  onLeaveCount: number;
}

/**
 * Computes Period-by-Period Free Staff Finder matrix (Mon..Sat x P1..Pn).
 * Excludes staff scheduled in ANY branch, marked unavailable in the matrix, or on approved Wing 5 leave.
 */
export function buildFreeStaffMatrix(input: {
  employees: Employee[];
  slots: TimetableSlot[];
  employeeLeaves: EmployeeLeave[];
  config: TimetableConfig;
  unavailableKeys: string[];
  departmentFilter?: string;
}): FreeStaffCell[] {
  const {
    employees,
    slots,
    employeeLeaves,
    config,
    unavailableKeys,
    departmentFilter = 'ALL',
  } = input;

  const daysCount = Math.max(5, Math.min(6, Math.round(config.days || 6)));
  const periodsCount = Math.max(4, Math.min(9, Math.round(config.periodsPerDay || 7)));
  const onLeaveIds = getApprovedLeaveFacultyIds(employeeLeaves);
  const unavailSet = new Set(unavailableKeys);

  const busyMap = new Set<string>();
  slots.forEach((s) => {
    const activeFac = s.substituteFacultyId || s.facultyId;
    busyMap.add(`${activeFac}|${s.dayOfWeek}|${s.periodNo}`);
  });

  const pool = employees.filter(
    (e) =>
      e.isActive &&
      isTeachingEmployee(e) &&
      (departmentFilter === 'ALL' || e.departmentId === departmentFilter)
  );

  const cells: FreeStaffCell[] = [];
  for (let day = 1; day <= daysCount; day++) {
    for (let p = 1; p <= periodsCount; p++) {
      const freeFaculty: Employee[] = [];
      let busyCount = 0;
      let onLeaveCount = 0;

      for (const emp of pool) {
        if (onLeaveIds.has(emp.id)) {
          onLeaveCount++;
          continue;
        }
        if (busyMap.has(`${emp.id}|${day}|${p}`) || unavailSet.has(makeUnavailableKey(emp.id, day, p))) {
          busyCount++;
          continue;
        }
        freeFaculty.push(emp);
      }

      cells.push({
        dayOfWeek: day,
        periodNo: p,
        freeFaculty,
        busyCount,
        onLeaveCount,
      });
    }
  }

  return cells;
}

/**
 * Generates a multi-sheet Master Timetable Excel workbook (.xlsx) mirroring classturn.com:
 * 1. Master Time Table (All Branches, Day Wise)
 * 2. Per-Branch Full Week Time Tables
 * 3. Staff Time Table (every teaching faculty member)
 * 4. Free Staff (period by period availability)
 */
export function buildMasterTimetableExcelBuffer(input: {
  instituteName: string;
  departments: Department[];
  subjects: Subject[];
  employees: Employee[];
  employeeLeaves: EmployeeLeave[];
  slots: TimetableSlot[];
  config: TimetableConfig;
  unavailableKeys: string[];
}): Uint8Array {
  const {
    instituteName,
    departments,
    subjects,
    employees,
    employeeLeaves,
    slots,
    config,
    unavailableKeys,
  } = input;

  const wb = XLSX.utils.book_new();
  const clocks = computePeriodClockLabels(config);
  const days = WEEKDAY_LABELS.slice(0, Math.max(5, Math.min(6, config.days || 5)));
  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const deptMap = new Map(departments.map((d) => [d.id, d]));

  const slotIndex = new Map<string, TimetableSlot>();
  slots.forEach((s) => {
    slotIndex.set(`${s.departmentId}|${s.dayOfWeek}|${s.periodNo}`, s);
  });

  const periodHeaders = clocks.map((c) => `P${c.periodNo} (${c.startTime}-${c.endTime})`);

  // 1. Master Time Table (All Branches, Day Wise)
  const masterRows: Array<Array<string | number>> = [
    [instituteName],
    ['MASTER CLASS TIME TABLE — ALL BRANCHES (DAY WISE)'],
    [],
    ['Day', 'Branch', ...periodHeaders],
  ];
  days.forEach((day) => {
    departments.forEach((dept) => {
      const row: Array<string | number> = [day.full, `${dept.code} (${dept.name})`];
      clocks.forEach((c) => {
        const slot = slotIndex.get(`${dept.id}|${day.num}|${c.periodNo}`);
        if (!slot) {
          row.push('—');
        } else {
          const sub = subMap.get(slot.subjectId);
          const fac = empMap.get(slot.substituteFacultyId || slot.facultyId);
          row.push(
            `${sub?.code ?? ''} ${sub?.name ?? ''}\n${fac?.fullName ?? ''} (${slot.roomNo})`.trim()
          );
        }
      });
      masterRows.push(row);
    });
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(masterRows), 'Master Time Table');

  // 2. Per-Branch Full Week Sheets
  departments.forEach((dept) => {
    const bRows: Array<Array<string | number>> = [
      [instituteName],
      [`${dept.code} — ${dept.name} WEEKLY TIME TABLE`],
      [],
      ['Day', ...periodHeaders],
    ];
    days.forEach((day) => {
      const row: Array<string | number> = [day.full];
      clocks.forEach((c) => {
        const slot = slotIndex.get(`${dept.id}|${day.num}|${c.periodNo}`);
        if (!slot) {
          row.push('—');
        } else {
          const sub = subMap.get(slot.subjectId);
          const fac = empMap.get(slot.substituteFacultyId || slot.facultyId);
          row.push(`${sub?.code ?? ''} · ${fac?.fullName ?? ''} (${slot.roomNo})`);
        }
      });
      bRows.push(row);
    });
    const safeName = `${dept.code} Time Table`.replace(/[\\/*?:[\]]/g, '').slice(0, 31);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bRows), safeName);
  });

  // 3. Staff Time Table
  const teachingStaff = employees.filter((e) => e.isActive && isTeachingEmployee(e));
  const staffRows: Array<Array<string | number>> = [
    [instituteName],
    ['STAFF PERSONAL TIME TABLES'],
    [],
    ['Faculty', 'Designation', 'Day', ...periodHeaders],
  ];
  teachingStaff.forEach((emp) => {
    const personal = buildStaffPersonalTimetable(emp.id, slots);
    if (personal.totalPeriods === 0) return;
    days.forEach((day) => {
      const row: Array<string | number> = [emp.fullName, emp.designation, day.short];
      clocks.forEach((c) => {
        const slot = personal.grid.get(`${day.num}|${c.periodNo}`);
        if (!slot) {
          row.push('Free');
        } else {
          const sub = subMap.get(slot.subjectId);
          const dept = deptMap.get(slot.departmentId);
          row.push(`${dept?.code ?? ''} · ${sub?.code ?? ''} (${slot.roomNo})`);
        }
      });
      staffRows.push(row);
    });
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffRows), 'Staff Time Table');

  // 4. Free Staff Matrix
  const freeMatrix = buildFreeStaffMatrix({
    employees,
    slots,
    employeeLeaves,
    config,
    unavailableKeys,
  });
  const freeMap = new Map(freeMatrix.map((cell) => [`${cell.dayOfWeek}|${cell.periodNo}`, cell]));
  const freeRows: Array<Array<string | number>> = [
    [instituteName],
    ['FREE STAFF — PERIOD BY PERIOD'],
    [],
    ['Day', ...periodHeaders],
  ];
  days.forEach((day) => {
    const row: Array<string | number> = [day.full];
    clocks.forEach((c) => {
      const cell = freeMap.get(`${day.num}|${c.periodNo}`);
      row.push(cell ? cell.freeFaculty.map((f) => f.fullName).join(', ') || 'None' : '—');
    });
    freeRows.push(row);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(freeRows), 'Free Staff');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out as ArrayBuffer);
}
