import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import {
  auditTimetableConstraints,
  buildFreeStaffMatrix,
  buildMasterTimetableExcelBuffer,
  buildStaffPersonalTimetable,
  computePeriodClockLabels,
  isTeachingEmployee,
  makeTimetableLockKey,
  makeUnavailableKey,
  WEEKDAY_LABELS,
} from '../../utils/timetableSolver';
import {
  generateCsv,
  getApprovedLeaveFacultyIds,
  getTimetableSlotsNeedingSubstitution,
} from '../../utils/erpEngine';
import { triggerFileDownload } from '../../utils/downloads';

interface Wing2TimetableStudioProps {
  mode: 'TIMETABLE' | 'STAFF_FREE';
}

export const Wing2TimetableStudio: React.FC<Wing2TimetableStudioProps> = ({ mode }) => {
  const {
    state,
    activeTenant,
    rolePermissions,
    regenerateDepartmentTimetable,
    updateTimetableConfig,
    toggleTimetableSlotLock,
    clearTimetableLocks,
    toggleFacultyUnavailable,
    toggleFacultyDayUnavailable,
    updateFacultyWeeklyTarget,
    assignTimetableSubstitute,
  } = useErp();

  const canEditTimetable = rolePermissions.canEditAcademics;

  const [selectedDeptId, setSelectedDeptId] = useState(state.departments[0]?.id ?? 'dept-cse');
  const [ttViewMode, setTtViewMode] = useState<'branch' | 'all'>('branch');
  const [showDaySettings, setShowDaySettings] = useState(false);
  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);
  const [availFacultyId, setAvailFacultyId] = useState(state.employees[0]?.id ?? 'emp-1');

  // Draft Working Day Settings
  const [cfgDraft, setCfgDraft] = useState(state.timetableConfig);

  // Staff Personal & Free Staff Finder state
  const teachingStaff = useMemo(
    () => state.employees.filter((e) => e.isActive && isTeachingEmployee(e)),
    [state.employees]
  );
  const [personalStaffId, setPersonalStaffId] = useState(
    teachingStaff[0]?.id ?? state.employees[0]?.id ?? 'emp-1'
  );
  const [freeDeptFilter, setFreeDeptFilter] = useState('ALL');
  const [staffSubTab, setStaffSubTab] = useState<'PERSONAL' | 'FREE_FINDER' | 'WORKLOAD'>(
    'FREE_FINDER'
  );

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const subjectMap = useMemo(() => new Map(state.subjects.map((s) => [s.id, s])), [state.subjects]);
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);
  const onLeaveIds = useMemo(
    () => getApprovedLeaveFacultyIds(state.employeeLeaves),
    [state.employeeLeaves]
  );
  const slotsNeedingSub = useMemo(
    () => getTimetableSlotsNeedingSubstitution(state.timetableSlots, state.employeeLeaves),
    [state.timetableSlots, state.employeeLeaves]
  );

  const periodClocks = useMemo(
    () => computePeriodClockLabels(state.timetableConfig),
    [state.timetableConfig]
  );
  const activeDays = useMemo(
    () => WEEKDAY_LABELS.slice(0, Math.max(5, Math.min(6, state.timetableConfig.days))),
    [state.timetableConfig.days]
  );

  const audit = useMemo(
    () =>
      auditTimetableConstraints({
        slots: state.timetableSlots,
        departments: state.departments,
        subjects: state.subjects,
        employees: state.employees,
        config: state.timetableConfig,
        unavailableKeys: state.facultyUnavailableKeys,
        weeklyTargetOverrides: state.facultyWeeklyTargets,
      }),
    [
      state.timetableSlots,
      state.departments,
      state.subjects,
      state.employees,
      state.timetableConfig,
      state.facultyUnavailableKeys,
      state.facultyWeeklyTargets,
    ]
  );

  const branchSlotMap = useMemo(() => {
    const map = new Map<string, (typeof state.timetableSlots)[number]>();
    state.timetableSlots.forEach((s) => {
      if (s.departmentId === selectedDeptId) {
        map.set(`${s.dayOfWeek}|${s.periodNo}`, s);
      }
    });
    return map;
  }, [state.timetableSlots, selectedDeptId]);

  const branchLockedCount = useMemo(
    () => Object.keys(state.timetableLocks).filter((k) => k.startsWith(`${selectedDeptId}|`)).length,
    [state.timetableLocks, selectedDeptId]
  );

  const personalSchedule = useMemo(
    () => buildStaffPersonalTimetable(personalStaffId, state.timetableSlots),
    [personalStaffId, state.timetableSlots]
  );

  const freeMatrix = useMemo(
    () =>
      buildFreeStaffMatrix({
        employees: state.employees,
        slots: state.timetableSlots,
        employeeLeaves: state.employeeLeaves,
        config: state.timetableConfig,
        unavailableKeys: state.facultyUnavailableKeys,
        departmentFilter: freeDeptFilter,
      }),
    [
      state.employees,
      state.timetableSlots,
      state.employeeLeaves,
      state.timetableConfig,
      state.facultyUnavailableKeys,
      freeDeptFilter,
    ]
  );

  const freeCellMap = useMemo(() => {
    const map = new Map<string, (typeof freeMatrix)[number]>();
    freeMatrix.forEach((c) => map.set(`${c.dayOfWeek}|${c.periodNo}`, c));
    return map;
  }, [freeMatrix]);

  const unavailableSet = useMemo(
    () => new Set(state.facultyUnavailableKeys),
    [state.facultyUnavailableKeys]
  );

  const handleApplyDaySettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateTimetableConfig(cfgDraft);
    setShowDaySettings(false);
  };

  const handleExportBranchCsv = () => {
    const deptCode = deptMap.get(selectedDeptId)?.code ?? 'DEPT';
    const headers = ['Day', ...periodClocks.map((c) => `P${c.periodNo} (${c.startTime}-${c.endTime})`)];
    const rows = activeDays.map((day) => [
      day.full,
      ...periodClocks.map((clock) => {
        const slot = branchSlotMap.get(`${day.num}|${clock.periodNo}`);
        if (!slot) return 'Free / Library';
        const sub = subjectMap.get(slot.subjectId);
        const fac = empMap.get(slot.substituteFacultyId || slot.facultyId);
        return `${sub?.code ?? slot.subjectId} - ${fac?.fullName ?? ''} (${slot.roomNo})`;
      }),
    ]);
    triggerFileDownload(
      `${activeTenant.shortCode}_${deptCode}_Timetable.csv`,
      generateCsv(headers, rows),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportStaffPersonalCsv = () => {
    const emp = empMap.get(personalStaffId);
    const headers = ['Day', ...periodClocks.map((c) => `P${c.periodNo} (${c.startTime}-${c.endTime})`)];
    const rows = activeDays.map((day) => [
      day.full,
      ...periodClocks.map((clock) => {
        const slot = personalSchedule.grid.get(`${day.num}|${clock.periodNo}`);
        if (!slot) return 'Free';
        const sub = subjectMap.get(slot.subjectId);
        const deptCode = deptMap.get(slot.departmentId)?.code ?? '';
        return `${deptCode} ${sub?.code ?? ''} (${slot.roomNo})`;
      }),
    ]);
    triggerFileDownload(
      `${activeTenant.shortCode}_Staff_Timetable_${emp?.employeeCode ?? personalStaffId}.csv`,
      generateCsv(headers, rows),
      'text/csv;charset=utf-8'
    );
  };

  if (mode === 'STAFF_FREE') {
    const selectedEmp = empMap.get(personalStaffId);
    const selectedWorkload = audit.workloadRows.find((w) => w.employee.id === personalStaffId);

    return (
      <div className="space-y-5">
        {/* Sub-view Switcher */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['FREE_FINDER', 'Free Staff (Period by Period)'],
                ['PERSONAL', 'Staff Personal Timetable'],
                ['WORKLOAD', `Prescribed Weekly Workload (${audit.workloadRows.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStaffSubTab(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  staffSubTab === key
                    ? 'bg-white text-[#167c73] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            Synced live across {state.departments.length} branches · {state.timetableSlots.length} scheduled periods
          </div>
        </div>

        {/* SUB-VIEW 1: FREE STAFF PERIOD-BY-PERIOD FINDER */}
        {staffSubTab === 'FREE_FINDER' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Free Staff — Period by Period Finder
                </h2>
                <p className="text-xs text-slate-500">
                  Free teaching staff per period (excludes approved leave or unavailable slots).
                </p>
              </div>
              <select
                aria-label="Filter free staff by department"
                value={freeDeptFilter}
                onChange={(e) => setFreeDeptFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Departments ({teachingStaff.length} Teaching Staff)</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium w-20">Day</th>
                    {periodClocks.map((c) => (
                      <th key={c.periodNo} className="px-3 py-2.5 font-medium min-w-[155px]">
                        <div>Period {c.periodNo}</div>
                        <div className="font-mono text-[11px] font-normal text-slate-400 tabular-nums">
                          {c.startTime}–{c.endTime}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeDays.map((day) => (
                    <tr key={day.num} className="align-top">
                      <td className="px-3 py-3 font-semibold text-slate-900 bg-slate-50/50">
                        {day.short}
                      </td>
                      {periodClocks.map((c) => {
                        const cell = freeCellMap.get(`${day.num}|${c.periodNo}`);
                        const freeList = cell?.freeFaculty ?? [];
                        return (
                          <td
                            key={c.periodNo}
                            className="border-l border-slate-200 px-3 py-2.5"
                          >
                            <div className="mb-1.5 font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                              {freeList.length} Free
                              <span className="font-normal text-slate-400">
                                {' '}
                                · {cell?.busyCount ?? 0} Busy
                              </span>
                            </div>
                            <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                              {freeList.slice(0, 6).map((emp) => (
                                <div
                                  key={emp.id}
                                  className="text-[11px] text-slate-700 leading-tight truncate"
                                  title={`${emp.fullName} (${deptMap.get(emp.departmentId)?.code ?? ''})`}
                                >
                                  <span className="font-medium text-slate-900">{emp.fullName}</span>
                                  <span className="text-slate-400">
                                    {' '}
                                    · {deptMap.get(emp.departmentId)?.code}
                                  </span>
                                </div>
                              ))}
                              {freeList.length > 6 && (
                                <div className="text-[11px] text-slate-400">
                                  +{freeList.length - 6} more available
                                </div>
                              )}
                              {freeList.length === 0 && (
                                <div className="text-[11px] text-red-600">No free faculty</div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SUB-VIEW 2: STAFF PERSONAL TIMETABLE */}
        {staffSubTab === 'PERSONAL' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Staff Personal Timetable — {selectedEmp?.fullName}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedEmp?.designation} · {deptMap.get(selectedEmp?.departmentId ?? '')?.code} · Assigned{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {personalSchedule.totalPeriods} hrs/wk
                  </span>{' '}
                  (Prescribed: {selectedWorkload?.prescribedPeriods ?? 14} hrs/wk)
                  {onLeaveIds.has(personalStaffId) && (
                    <span className="font-semibold text-red-700"> · ON APPROVED LEAVE</span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select faculty for personal timetable"
                  value={personalStaffId}
                  onChange={(e) => setPersonalStaffId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
                >
                  {teachingStaff.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({deptMap.get(emp.departmentId)?.code} · {emp.designation})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleExportStaffPersonalCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#11635b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d4f49] whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Slip
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium w-20">Day</th>
                    {periodClocks.map((c) => (
                      <th key={c.periodNo} className="px-3 py-2.5 font-medium">
                        <div>Period {c.periodNo}</div>
                        <div className="font-mono text-[11px] font-normal text-slate-400 tabular-nums">
                          {c.startTime}–{c.endTime}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeDays.map((day) => (
                    <tr key={day.num}>
                      <td className="px-3 py-3 font-semibold text-slate-900 bg-slate-50/50">
                        {day.short}
                      </td>
                      {periodClocks.map((c) => {
                        const slot = personalSchedule.grid.get(`${day.num}|${c.periodNo}`);
                        const isMarkedUnavail = unavailableSet.has(
                          makeUnavailableKey(personalStaffId, day.num, c.periodNo)
                        );
                        if (!slot) {
                          return (
                            <td
                              key={c.periodNo}
                              className={`border-l border-slate-200 px-3 py-3 ${
                                isMarkedUnavail ? 'bg-red-50/50 text-red-700' : 'text-slate-400'
                              }`}
                            >
                              {isMarkedUnavail ? 'Unavailable' : 'Free'}
                            </td>
                          );
                        }
                        const sub = subjectMap.get(slot.subjectId);
                        const deptCode = deptMap.get(slot.departmentId)?.code ?? '';
                        const isLab = sub?.subjectType === 'LAB';
                        return (
                          <td
                            key={c.periodNo}
                            className={`border-l border-slate-200 px-3 py-2.5 ${
                              isLab ? 'bg-[#edf7f6]/70' : 'bg-white'
                            }`}
                          >
                            <div className="font-mono font-semibold text-slate-900">
                              {deptCode} · {sub?.code}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate max-w-[140px]">
                              {sub?.name}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                              {slot.roomNo}
                              {slot.substituteFacultyId === personalStaffId ? ' · Substitute' : ''}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SUB-VIEW 3: PRESCRIBED WEEKLY WORKLOAD AUDIT */}
        {staffSubTab === 'WORKLOAD' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Prescribed Weekly Workload vs Assigned Periods
              </h2>
              <p className="text-xs text-slate-500">
                Adjust prescribed weekly teaching hours per faculty member. Overruns automatically trigger alerts in Violation Inspector.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-medium">Faculty Member</th>
                    <th className="px-4 py-3 font-medium">Dept</th>
                    <th className="px-4 py-3 font-medium">Designation</th>
                    <th className="px-4 py-3 font-medium text-right">Assigned / Wk</th>
                    <th className="px-4 py-3 font-medium text-right">Prescribed / Wk</th>
                    <th className="px-5 py-3 font-medium">Load Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {audit.workloadRows.map((row) => (
                    <tr key={row.employee.id} className="hover:bg-slate-50">
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-slate-900">{row.employee.fullName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {row.employee.employeeCode}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                        {row.departmentCode}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {row.employee.designation}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.assignedPeriods} hrs
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={36}
                          aria-label={`Prescribed hours for ${row.employee.fullName}`}
                          value={row.prescribedPeriods}
                          onChange={(e) =>
                            updateFacultyWeeklyTarget(row.employee.id, Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums"
                        />
                      </td>
                      <td className="px-5 py-2.5 text-xs font-semibold">
                        {row.status === 'OVERLOADED' ? (
                          <span className="text-red-700">Overloaded</span>
                        ) : row.status === 'UNDERLOADED' ? (
                          <span className="text-amber-700">Unassigned (0 hrs)</span>
                        ) : (
                          <span className="text-emerald-700">Optimal</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  // MODE === 'TIMETABLE' (Working Day Settings + Availability + Slot Locking + Violations + Branch Grid)
  return (
    <div className="space-y-5">
      {/* Wing 5 Approved Staff Leave Substitution Banner (Academic Staff Only) */}
      {canEditTimetable && slotsNeedingSub.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                Faculty Leave Substitution Required ({slotsNeedingSub.length} periods)
              </h2>
              <p className="text-xs text-amber-900">
                Staff on approved leave — pick a free substitute below.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-amber-200 border-t border-amber-200">
            {slotsNeedingSub.slice(0, 4).map((slot) => {
              const sub = subjectMap.get(slot.subjectId);
              const origEmp = empMap.get(slot.facultyId);
              const freeForThisSlot =
                freeCellMap.get(`${slot.dayOfWeek}|${slot.periodNo}`)?.freeFaculty ??
                teachingStaff.filter((e) => e.id !== slot.facultyId && !onLeaveIds.has(e.id));
              return (
                <div
                  key={slot.id}
                  className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-xs text-slate-900">
                    <span className="font-semibold">
                      {WEEKDAY_LABELS.find((d) => d.num === slot.dayOfWeek)?.short} P{slot.periodNo}
                    </span>{' '}
                    · {deptMap.get(slot.departmentId)?.code} {sub?.code} · Regular:{' '}
                    {origEmp?.fullName} (On Leave)
                  </div>
                  <select
                    aria-label={`Assign substitute for ${slot.id}`}
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) assignTimetableSubstitute(slot.id, e.target.value);
                    }}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  >
                    <option value="">Assign Free Substitute ({freeForThisSlot.length} free)...</option>
                    {freeForThisSlot.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({deptMap.get(emp.departmentId)?.code})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Conditions & Violation Alerts Summary Bar */}
      <section className="rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 whitespace-nowrap">
              {audit.facultyClashes === 0 && audit.unavailableBreaches === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Zero Cross-Branch Clashes</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
                  <span className="text-red-700">
                    {audit.facultyClashes} Clash(es) · {audit.unavailableBreaches} Alert(s)
                  </span>
                </>
              )}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
              {state.timetableConfig.days}d × {state.timetableConfig.periodsPerDay}p ({state.timetableConfig.startTime})
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
              {Object.keys(state.timetableLocks).length} Locked
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
              {state.facultyUnavailableKeys.length} Unavailable
            </span>
          </div>

          {canEditTimetable && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCfgDraft(state.timetableConfig);
                  setShowDaySettings((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Working Day Settings
              </button>
              <button
                type="button"
                onClick={() => setShowAvailabilityModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Faculty Availability
              </button>
              <button
                type="button"
                onClick={() => regenerateDepartmentTimetable(undefined)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Solve All Branches
              </button>
            <button
              type="button"
              onClick={async () => {
                const buf = await buildMasterTimetableExcelBuffer({
                  instituteName: activeTenant.name,
                  departments: state.departments,
                  subjects: state.subjects,
                  employees: state.employees,
                  employeeLeaves: state.employeeLeaves,
                  slots: state.timetableSlots,
                  config: state.timetableConfig,
                  unavailableKeys: state.facultyUnavailableKeys,
                });
                const blob = new Blob([buf as unknown as BlobPart], {
                  type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${activeTenant.shortCode}_Class_Time_Table.xlsx`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3 py-1.5 text-xs font-medium text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Excel (Master, Branches, Staff)
            </button>
          </div>
          )}
        </div>

        {audit.violations.length > 0 && (
          <div className="mt-3 border-t border-slate-200 pt-2.5 space-y-1">
            {audit.violations.slice(0, 4).map((v, i) => (
              <div
                key={i}
                className={`text-xs ${v.severity === 'ERROR' ? 'text-red-700 font-medium' : 'text-amber-700'}`}
              >
                {v.severity === 'ERROR' ? 'Conflict: ' : 'Advisory: '}
                {v.message}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Expandable Working Day Settings Panel */}
      {showDaySettings && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Working Day Settings
              </h3>
              <p className="text-xs text-slate-500">
                Matches classturn.com working-day rules. Saving recalculates all period timings and re-solves unlocked slots.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close working day settings"
              onClick={() => setShowDaySettings(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={handleApplyDaySettings} className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-medium text-slate-700">Working Days</label>
              <select
                value={cfgDraft.days}
                onChange={(e) => setCfgDraft({ ...cfgDraft, days: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                <option value={5}>5 Days (Mon–Fri)</option>
                <option value={6}>6 Days (Mon–Sat)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Periods / Day</label>
              <select
                value={cfgDraft.periodsPerDay}
                onChange={(e) => setCfgDraft({ ...cfgDraft, periodsPerDay: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                {[6, 7, 8].map((p) => (
                  <option key={p} value={p}>
                    {p} Periods
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Start Time (24h)</label>
              <input
                type="text"
                value={cfgDraft.startTime}
                onChange={(e) => setCfgDraft({ ...cfgDraft, startTime: e.target.value })}
                placeholder="09:30"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Period Mins</label>
              <input
                type="number"
                min={30}
                max={90}
                value={cfgDraft.periodDurationMin}
                onChange={(e) =>
                  setCfgDraft({ ...cfgDraft, periodDurationMin: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Lunch After Period</label>
              <input
                type="number"
                min={2}
                max={cfgDraft.periodsPerDay - 1}
                value={cfgDraft.lunchAfterPeriod}
                onChange={(e) =>
                  setCfgDraft({ ...cfgDraft, lunchAfterPeriod: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Lunch Duration (m)</label>
              <input
                type="number"
                min={20}
                max={90}
                value={cfgDraft.lunchDurationMin}
                onChange={(e) =>
                  setCfgDraft({ ...cfgDraft, lunchDurationMin: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Extra Breaks (P:Min)</label>
              <input
                type="text"
                value={cfgDraft.extraBreaks}
                onChange={(e) => setCfgDraft({ ...cfgDraft, extraBreaks: e.target.value })}
                placeholder="2:10"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Max Same Subj / Day</label>
              <select
                value={cfgDraft.maxSameSubjectPerDay}
                onChange={(e) =>
                  setCfgDraft({ ...cfgDraft, maxSameSubjectPerDay: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                <option value={1}>1 per day (Strict)</option>
                <option value={2}>2 per day</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Consecutive Lab Block</label>
              <select
                value={cfgDraft.labConsecutivePeriods}
                onChange={(e) =>
                  setCfgDraft({ ...cfgDraft, labConsecutivePeriods: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                <option value={2}>2 Consecutive Periods</option>
                <option value={3}>3 Consecutive Periods</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-[#11635b] px-4 py-2 text-xs font-medium text-white hover:bg-[#0d4f49] whitespace-nowrap"
              >
                Save Settings
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Main Interactive Branch Weekly Timetable Grid with Click-to-Lock */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {ttViewMode === 'all'
                ? 'Master Timetable — All Branches (Day Wise)'
                : `${deptMap.get(selectedDeptId)?.code ?? 'CSE'} Semester-V (Section A) Weekly Timetable`}
            </h2>
            <p className="text-xs text-slate-500">
              {canEditTimetable
                ? 'Click the lock button on any cell to pin it before regenerating. Locked cells stay fixed while unlocked periods re-solve clash-free.'
                : 'Weekly class timetable with room numbers and period timings.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Timetable view mode"
              value={ttViewMode}
              onChange={(e) => setTtViewMode(e.target.value as 'branch' | 'all')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="branch">One Branch — Full Week</option>
              <option value="all">All Branches — Day Wise</option>
            </select>
            {ttViewMode === 'branch' && (
              <select
                aria-label="Select department timetable"
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            )}
            {canEditTimetable && branchLockedCount > 0 && ttViewMode === 'branch' && (
              <button
                type="button"
                onClick={() => clearTimetableLocks(selectedDeptId)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                Unlock ({branchLockedCount})
              </button>
            )}
            {canEditTimetable && ttViewMode === 'branch' && (
              <button
                type="button"
                onClick={() => regenerateDepartmentTimetable(selectedDeptId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#11635b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d4f49] whitespace-nowrap shrink-0"
              >
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Regenerate Unlocked ({deptMap.get(selectedDeptId)?.code})
              </button>
            )}
            <button
              type="button"
              onClick={handleExportBranchCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-3 font-medium w-20">Day</th>
                {ttViewMode === 'all' && <th className="px-3 py-3 font-medium w-24">Branch</th>}
                {periodClocks.map((clock) => (
                  <th key={clock.periodNo} className="px-3 py-3 font-medium min-w-[148px]">
                    <div className="flex items-center justify-between gap-1">
                      <span>Period {clock.periodNo}</span>
                      {clock.breakAfterLabel && (
                        <span className="text-[10px] font-normal text-amber-700">
                          +{clock.breakAfterLabel}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] font-normal text-slate-400 tabular-nums">
                      {clock.startTime}–{clock.endTime}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ttViewMode === 'branch'
                ? activeDays.map((day) => (
                    <tr key={day.num}>
                      <td className="px-3 py-3 font-semibold text-slate-900 bg-slate-50/50">
                        {day.short}
                      </td>
                      {periodClocks.map((clock) => {
                        const slot = branchSlotMap.get(`${day.num}|${clock.periodNo}`);
                        if (!slot) {
                          return (
                            <td
                              key={clock.periodNo}
                              className="border-l border-slate-200 px-3 py-3 text-slate-400"
                            >
                              Free / Library
                            </td>
                          );
                        }
                        const sub = subjectMap.get(slot.subjectId);
                        const regFac = empMap.get(slot.facultyId);
                        const subFac = slot.substituteFacultyId
                          ? empMap.get(slot.substituteFacultyId)
                          : undefined;
                        const needsSub = onLeaveIds.has(slot.facultyId) && !slot.substituteFacultyId;
                        const isLab = sub?.subjectType === 'LAB';
                        const lockKey = makeTimetableLockKey(
                          slot.departmentId,
                          slot.semester,
                          slot.section,
                          slot.dayOfWeek,
                          slot.periodNo
                        );
                        const isLocked = Boolean(state.timetableLocks[lockKey]);

                        return (
                          <td
                            key={clock.periodNo}
                            className={`relative border-l border-slate-200 px-3 py-2.5 align-top transition-colors ${
                              isLocked
                                ? 'bg-[#edf7f6] ring-1 ring-inset ring-[#167c73]'
                                : needsSub
                                  ? 'bg-amber-50/80'
                                  : isLab
                                    ? 'bg-slate-50'
                                    : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="font-mono font-semibold text-slate-900">
                                {sub?.code}
                              </span>
                              {canEditTimetable && (
                                <button
                                  type="button"
                                  aria-label={`${isLocked ? 'Unlock' : 'Lock'} ${day.short} Period ${clock.periodNo}`}
                                  title={
                                    isLocked
                                      ? 'Locked (stays fixed on regenerate)'
                                      : 'Click to lock cell'
                                  }
                                  onClick={() => toggleTimetableSlotLock(slot)}
                                  className={`rounded p-1 transition-colors ${
                                    isLocked
                                      ? 'bg-[#167c73] text-white'
                                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                  }`}
                                >
                                  {isLocked ? (
                                    <Lock className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <Unlock className="h-3 w-3" aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-slate-700 line-clamp-1">
                              {sub?.name}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              {subFac ? (
                                <span className="font-medium text-emerald-700">
                                  Sub: {subFac.fullName}
                                </span>
                              ) : needsSub ? (
                                <span className="font-semibold text-amber-800">
                                  {regFac?.fullName} (On Leave)
                                </span>
                              ) : (
                                regFac?.fullName
                              )}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                              {slot.roomNo}
                              {isLocked ? ' · Locked' : isLab ? ' · Lab' : ''}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                : activeDays.flatMap((day) =>
                    state.departments.map((dept, deptIdx) => (
                      <tr
                        key={`${day.num}-${dept.id}`}
                        className={deptIdx === 0 ? 'border-t-2 border-slate-300' : ''}
                      >
                        {deptIdx === 0 && (
                          <td
                            rowSpan={state.departments.length}
                            className="px-3 py-3 font-semibold text-slate-900 bg-slate-50 align-top border-r border-slate-200"
                          >
                            {day.short}
                          </td>
                        )}
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#167c73] bg-slate-50/40">
                          {dept.code}
                        </td>
                        {periodClocks.map((clock) => {
                          const slot = state.timetableSlots.find(
                            (s) =>
                              s.departmentId === dept.id &&
                              s.dayOfWeek === day.num &&
                              s.periodNo === clock.periodNo
                          );
                          if (!slot) {
                            return (
                              <td
                                key={clock.periodNo}
                                className="border-l border-slate-200 px-3 py-2 text-slate-400"
                              >
                                —
                              </td>
                            );
                          }
                          const sub = subjectMap.get(slot.subjectId);
                          const regFac = empMap.get(slot.facultyId);
                          const lockKey = makeTimetableLockKey(
                            slot.departmentId,
                            slot.semester,
                            slot.section,
                            slot.dayOfWeek,
                            slot.periodNo
                          );
                          const isLocked = Boolean(state.timetableLocks[lockKey]);
                          return (
                            <td
                              key={clock.periodNo}
                              className={`border-l border-slate-200 px-3 py-2 align-top ${
                                isLocked
                                  ? 'bg-[#edf7f6] ring-1 ring-inset ring-[#167c73]'
                                  : sub?.subjectType === 'LAB'
                                    ? 'bg-slate-50'
                                    : 'bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-semibold text-slate-900">
                                  {sub?.code}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`${isLocked ? 'Unlock' : 'Lock'} ${dept.code} ${day.short} P${clock.periodNo}`}
                                  onClick={() => toggleTimetableSlotLock(slot)}
                                  className={`rounded p-0.5 ${
                                    isLocked
                                      ? 'bg-[#167c73] text-white'
                                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                  }`}
                                >
                                  {isLocked ? (
                                    <Lock className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <Unlock className="h-3 w-3" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[11px] text-slate-600 truncate">
                                {regFac?.fullName}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {slot.roomNo}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
            </tbody>
          </table>
        </div>
      </section>

      {/* FACULTY TEACHING AVAILABILITY MATRIX MODAL */}
      {showAvailabilityModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Faculty Teaching Availability Matrix"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Faculty Teaching Availability Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  Untick periods when a faculty member cannot teach. Re-solving respects every unticked block.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close faculty availability modal"
                onClick={() => setShowAvailabilityModal(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Select Faculty Member:
                </label>
                <select
                  aria-label="Select faculty for availability matrix"
                  value={availFacultyId}
                  onChange={(e) => setAvailFacultyId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 sm:w-96"
                >
                  {teachingStaff.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({deptMap.get(emp.departmentId)?.code} · {emp.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-center text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-medium">Day</th>
                      {periodClocks.map((c) => (
                        <th key={c.periodNo} className="px-2 py-2.5 font-medium">
                          P{c.periodNo}
                          <div className="font-mono text-[10px] font-normal text-slate-400">
                            {c.startTime}
                          </div>
                        </th>
                      ))}
                      <th className="px-3 py-2.5 font-medium">Full Day</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeDays.map((day) => {
                      const allUnavail = periodClocks.every((c) =>
                        unavailableSet.has(makeUnavailableKey(availFacultyId, day.num, c.periodNo))
                      );
                      return (
                        <tr key={day.num}>
                          <td className="px-3 py-2.5 text-left font-semibold text-slate-900">
                            {day.full}
                          </td>
                          {periodClocks.map((c) => {
                            const isUnavail = unavailableSet.has(
                              makeUnavailableKey(availFacultyId, day.num, c.periodNo)
                            );
                            return (
                              <td
                                key={c.periodNo}
                                className={`px-2 py-2 ${isUnavail ? 'bg-red-50/70' : 'bg-white'}`}
                              >
                                <label className="inline-flex cursor-pointer flex-col items-center gap-0.5">
                                  <input
                                    type="checkbox"
                                    checked={!isUnavail}
                                    onChange={() =>
                                      toggleFacultyUnavailable(availFacultyId, day.num, c.periodNo)
                                    }
                                    className="h-4 w-4 accent-[#167c73]"
                                  />
                                  <span
                                    className={`text-[10px] ${
                                      isUnavail ? 'font-semibold text-red-700' : 'text-slate-400'
                                    }`}
                                  >
                                    {isUnavail ? 'Off' : 'Avl'}
                                  </span>
                                </label>
                              </td>
                            );
                          })}
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => toggleFacultyDayUnavailable(availFacultyId, day.num)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {allUnavail ? 'Enable Day' : 'Block Day'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAvailabilityModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    regenerateDepartmentTimetable(undefined);
                    setShowAvailabilityModal(false);
                  }}
                  className="rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  Save Timetable
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
