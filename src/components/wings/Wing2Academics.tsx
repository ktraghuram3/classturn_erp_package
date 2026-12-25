import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, ExternalLink, MessageCircle } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { AttendanceStatus } from '../../types/erp';
import {
  buildAttendanceSummaryMap,
  buildWhatsAppUrl,
  getTimetableSlotsNeedingSubstitution,
} from '../../utils/erpEngine';
import { PaginationBar } from '../PaginationBar';
import { Wing2TimetableStudio } from './Wing2TimetableStudio';

type Wing2Tab = 'ATTENDANCE' | 'TIMETABLE' | 'STAFF_FREE' | 'LMS';

export const Wing2Academics: React.FC = () => {
  const { state, regionProfile, markDailyAttendance, addAssignment, activeSubTab, setActiveSubTab } =
    useErp();

  const validTabs: Wing2Tab[] = ['ATTENDANCE', 'TIMETABLE', 'STAFF_FREE', 'LMS'];
  const [tab, setTabState] = useState<Wing2Tab>(() =>
    activeSubTab && validTabs.includes(activeSubTab as Wing2Tab)
      ? (activeSubTab as Wing2Tab)
      : 'ATTENDANCE'
  );

  useEffect(() => {
    if (activeSubTab && validTabs.includes(activeSubTab as Wing2Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing2Tab);
    }
  }, [activeSubTab]);

  const setTab = (next: Wing2Tab) => {
    setTabState(next);
    setActiveSubTab(next);
  };
  const [selectedSubjectId, setSelectedSubjectId] = useState(state.subjects[0]?.id ?? 'sub-cs501');
  const [attDeptFilter, setAttDeptFilter] = useState('dept-cse');
  const [attSemFilter, setAttSemFilter] = useState('5');
  const [attPage, setAttPage] = useState(1);
  const [attendanceDate, setAttendanceDate] = useState('2026-12-24');
  const [periodNo, setPeriodNo] = useState(2);

  // Draft attendance states per student
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>(() => {
    const initial: Record<string, AttendanceStatus> = {};
    state.students.forEach((s) => {
      initial[s.id] = 'PRESENT';
    });
    return initial;
  });

  // New assignment form
  const [asgnTitle, setAsgnTitle] = useState('');
  const [asgnDesc, setAsgnDesc] = useState('');
  const [asgnLabUrl, setAsgnLabUrl] = useState('https://labs.classturn.edu/studio/new-task');
  const [asgnDueDate, setAsgnDueDate] = useState('2027-01-10');
  const [asgnMaxMarks, setAsgnMaxMarks] = useState(20);
  const [asgnError, setAsgnError] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(state.subjects.map((s) => [s.id, s])), [state.subjects]);
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);
  const attSummaryMap = useMemo(
    () => buildAttendanceSummaryMap(state.attendanceRecords, 75),
    [state.attendanceRecords]
  );
  const slotsNeedingSub = useMemo(
    () => getTimetableSlotsNeedingSubstitution(state.timetableSlots, state.employeeLeaves),
    [state.timetableSlots, state.employeeLeaves]
  );

  const classStudents = useMemo(() => {
    return state.students.filter((s) => {
      if (attDeptFilter !== 'ALL' && s.departmentId !== attDeptFilter) return false;
      if (attSemFilter !== 'ALL' && String(s.semester) !== attSemFilter) return false;
      return true;
    });
  }, [state.students, attDeptFilter, attSemFilter]);

  const ATT_PAGE_SIZE = 25;
  const pagedClassStudents = classStudents.slice(
    (attPage - 1) * ATT_PAGE_SIZE,
    attPage * ATT_PAGE_SIZE
  );

  const handleSaveAttendance = () => {
    const entries = classStudents.map((s) => ({
      studentId: s.id,
      status: draftStatuses[s.id] ?? 'PRESENT',
    }));
    markDailyAttendance(selectedSubjectId, attendanceDate, periodNo, entries);
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgnTitle.trim()) {
      setAsgnError('Assignment title is required.');
      return;
    }
    setAsgnError(null);
    addAssignment({
      subjectId: selectedSubjectId,
      title: asgnTitle.trim(),
      description: asgnDesc.trim() || 'Submit PDF/code deliverable via ClassTurn LMS.',
      virtualLabUrl: asgnLabUrl.trim() || undefined,
      dueDate: asgnDueDate,
      maxMarks: asgnMaxMarks,
    });
    setAsgnTitle('');
    setAsgnDesc('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Attendance · Timetable · Assignments
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'ATTENDANCE'
              ? 'Attendance'
              : tab === 'LMS'
                ? 'Assignments'
                : 'Timetable'}
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Academics modules"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['ATTENDANCE', 'Attendance'],
              [
                'TIMETABLE',
                slotsNeedingSub.length > 0
                  ? `Timetable (${slotsNeedingSub.length} Sub)`
                  : 'Timetable',
              ],
              ['STAFF_FREE', 'Free Staff'],
              ['LMS', `Assignments (${state.assignments.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'ATTENDANCE' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label htmlFor="att-dept" className="block text-xs font-medium text-slate-700">
                  Department
                </label>
                <select
                  id="att-dept"
                  value={attDeptFilter}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    setAttDeptFilter(nextDept);
                    setAttPage(1);
                    const matchingSub = state.subjects.find((s) => s.departmentId === nextDept);
                    if (matchingSub) setSelectedSubjectId(matchingSub.id);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  <option value="ALL">All Branches</option>
                  {state.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="att-sem" className="block text-xs font-medium text-slate-700">
                  Semester
                </label>
                <select
                  id="att-sem"
                  value={attSemFilter}
                  onChange={(e) => {
                    setAttSemFilter(e.target.value);
                    setAttPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  <option value="ALL">All Semesters</option>
                  {[1, 3, 5, 6].map((sem) => (
                    <option key={sem} value={String(sem)}>
                      Semester {sem}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="att-subject" className="block text-xs font-medium text-slate-700">
                  Subject
                </label>
                <select
                  id="att-subject"
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="att-date" className="block text-xs font-medium text-slate-700">
                  Session Date
                </label>
                <input
                  id="att-date"
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="att-period" className="block text-xs font-medium text-slate-700">
                  Period No
                </label>
                <select
                  id="att-period"
                  value={periodNo}
                  onChange={(e) => setPeriodNo(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  {[1, 2, 3, 4, 5, 6].map((p) => (
                    <option key={p} value={p}>
                      Period {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveAttendance}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Save Attendance ({classStudents.length} Students)
            </button>
          </div>
          <p className="border-b border-slate-100 bg-slate-50/60 px-5 py-2 text-xs text-slate-600">
            Auto-sync: Marking Absent updates 75% Exam eligibility and sends a guardian alert.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3 text-right">Cumulative %</th>
                  <th className="px-4 py-3">Threshold Status</th>
                  <th className="px-4 py-3 text-right">Mark Session Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedClassStudents.map((stu) => {
                  const summary = attSummaryMap.get(stu.id) ?? {
                    totalClasses: 0,
                    attendedClasses: 0,
                    percentage: 100,
                    isShortage: false,
                  };
                  const currentStatus = draftStatuses[stu.id] ?? 'PRESENT';
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {stu.pinOrRollNo}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{stu.fullName}</div>
                        <div className="text-xs text-slate-500">
                          Guardian: {stu.guardianName} ({stu.guardianPhone})
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {summary.percentage.toFixed(1)}% ({summary.attendedClasses}/
                        {summary.totalClasses})
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {summary.isShortage ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="text-red-700">Shortage (&lt;75%)</span>
                            <a
                              href={buildWhatsAppUrl(
                                stu.guardianPhone,
                                `Dear ${stu.guardianName}, attendance for ${stu.fullName} (${stu.pinOrRollNo}) is currently ${summary.percentage.toFixed(1)}%, which is below the 75% Hall Ticket eligibility requirement. Please contact the Department HOD.`,
                                regionProfile.callingCode
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline whitespace-nowrap"
                            >
                              <MessageCircle className="h-3 w-3" aria-hidden="true" />
                              WhatsApp Guardian
                            </a>
                          </div>
                        ) : (
                          <span className="text-emerald-700">Eligible (&ge;75%)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                          {(['PRESENT', 'ABSENT', 'LATE', 'ON_DUTY'] as AttendanceStatus[]).map(
                            (st) => (
                              <button
                                key={st}
                                type="button"
                                aria-label={`Mark ${stu.fullName} ${st.replace('_', ' ')}`}
                                onClick={() =>
                                  setDraftStatuses((prev) => ({ ...prev, [stu.id]: st }))
                                }
                                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                                  currentStatus === st
                                    ? st === 'ABSENT'
                                      ? 'bg-red-700 text-white'
                                      : 'bg-[#167c73] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {st === 'ON_DUTY' ? 'OD' : st.charAt(0) + st.slice(1).toLowerCase()}
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={classStudents.length}
            pageSize={ATT_PAGE_SIZE}
            currentPage={attPage}
            onPageChange={setAttPage}
            itemLabel="students in class"
          />
        </section>
      )}

      {/* TAB 2: TIMETABLE ENGINE, WORKING DAY SETTINGS, SLOT LOCKS & SUBSTITUTION */}
      {tab === 'TIMETABLE' && <Wing2TimetableStudio mode="TIMETABLE" />}

      {/* TAB 3: STAFF PERSONAL TIMETABLE, FREE STAFF FINDER & WORKLOAD */}
      {tab === 'STAFF_FREE' && <Wing2TimetableStudio mode="STAFF_FREE" />}

      {/* TAB 3: LMS, LESSON PLAN & VIRTUAL LABS */}
      {tab === 'LMS' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Syllabus Progress</h2>
            <div className="mt-4 divide-y divide-slate-200">
              {state.subjects.map((sub) => (
                <div key={sub.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900">
                      {sub.code} · {sub.name}
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {sub.syllabusProgressPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#167c73]"
                      style={{ width: `${sub.syllabusProgressPct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {empMap.get(sub.facultyId)?.fullName} · {sub.subjectType} · {sub.credits} Credits
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">
                Publish Assignment / ClassTurn Virtual Lab
              </h2>
              <form onSubmit={handleCreateAssignment} className="mt-3 space-y-3" noValidate>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="asgn-title" className="block text-xs font-medium text-slate-700">
                      Assignment Title *
                    </label>
                    <input
                      id="asgn-title"
                      type="text"
                      value={asgnTitle}
                      onChange={(e) => setAsgnTitle(e.target.value)}
                      placeholder="e.g., SQL Window Functions Lab"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="asgn-due" className="block text-xs font-medium text-slate-700">
                      Due Date / Max Marks
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        id="asgn-due"
                        type="date"
                        value={asgnDueDate}
                        onChange={(e) => setAsgnDueDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                      <input
                        aria-label="Maximum marks"
                        type="number"
                        min={5}
                        max={100}
                        value={asgnMaxMarks}
                        onChange={(e) => setAsgnMaxMarks(Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label htmlFor="asgn-lab" className="block text-xs font-medium text-slate-700">
                    ClassTurn Virtual Lab / Meet URL
                  </label>
                  <input
                    id="asgn-lab"
                    type="url"
                    value={asgnLabUrl}
                    onChange={(e) => setAsgnLabUrl(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                {asgnError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {asgnError}
                  </p>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Publish to Class LMS
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
              {state.assignments.map((asgn) => {
                const sub = subjectMap.get(asgn.subjectId);
                return (
                  <div key={asgn.id} className="p-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{asgn.title}</div>
                      <div className="text-xs text-slate-500">
                        {sub?.code} · Due {asgn.dueDate} · Max {asgn.maxMarks} marks ·{' '}
                        <span className="font-mono tabular-nums">
                          {asgn.submissionsCount}/{asgn.totalStudents} submitted
                        </span>
                      </div>
                    </div>
                    {asgn.virtualLabUrl && (
                      <a
                        href={asgn.virtualLabUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#167c73] hover:underline whitespace-nowrap"
                      >
                        Virtual Lab
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
