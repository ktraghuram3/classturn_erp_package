import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Download, ExternalLink, MessageCircle, Plus } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { AttendanceStatus, StudentLeave } from '../../types/erp';
import {
  buildAttendanceSummaryMap,
  buildWhatsAppUrl,
  getTimetableSlotsNeedingSubstitution,
} from '../../utils/erpEngine';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { Wing2TimetableStudio } from './Wing2TimetableStudio';
import { BiometricSyncPanel } from '../BiometricSyncPanel';

type Wing2Tab = 'ATTENDANCE' | 'TIMETABLE' | 'STAFF_FREE' | 'LMS' | 'STUDENT_LEAVE';

export const Wing2Academics: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    activeStudentId,
    markDailyAttendance,
    addAssignment,
    addLessonPlan,
    toggleLessonPlanDone,
    submitAssignmentWork,
    gradeAssignmentSubmission,
    addStudentLeave,
    updateStudentLeaveStatus,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const isStudentPortal = Boolean(rolePermissions.isStudentOrParentPortal);
  const scopedStudentId = isStudentPortal ? activeStudentId ?? state.students[0]?.id ?? null : null;

  const allowedTabs = useMemo<Wing2Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_2;
    const all: Wing2Tab[] = ['ATTENDANCE', 'TIMETABLE', 'STAFF_FREE', 'LMS', 'STUDENT_LEAVE'];
    if (!allowed || allowed.length === 0) return all;
    const filtered = all.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : ['ATTENDANCE'];
  }, [rolePermissions.allowedSubTabs.WING_2]);

  const [tab, setTabState] = useState<Wing2Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing2Tab)
      ? (activeSubTab as Wing2Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing2Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing2Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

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

  // Lesson Plan form
  const [lessonSubjectId, setLessonSubjectId] = useState(state.subjects[0]?.id ?? 'sub-cs501');
  const [lessonUnit, setLessonUnit] = useState('');
  const [lessonNotes, setLessonNotes] = useState('');
  const [lessonLink, setLessonLink] = useState('');
  const [lessonDate, setLessonDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Student Work Submission & Faculty Grading
  const [openAsgnId, setOpenAsgnId] = useState<string | null>(null);
  const [submitAnswer, setSubmitAnswer] = useState<Record<string, string>>({});
  const [submitLink, setSubmitLink] = useState<Record<string, string>>({});
  const [gradeMarks, setGradeMarks] = useState<Record<string, string>>({});
  const [gradeRemarks, setGradeRemarks] = useState<Record<string, string>>({});

  // Student Leave / On-Duty form
  const [slStudentId, setSlStudentId] = useState(state.students[0]?.id ?? '');
  const [slType, setSlType] = useState<StudentLeave['leaveType']>('LEAVE');
  const [slStart, setSlStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [slEnd, setSlEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [slReason, setSlReason] = useState('');

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );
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
    if (scopedStudentId) {
      return state.students.filter((s) => s.id === scopedStudentId);
    }
    return state.students.filter((s) => {
      if (attDeptFilter !== 'ALL' && s.departmentId !== attDeptFilter) return false;
      if (attSemFilter !== 'ALL' && String(s.semester) !== attSemFilter) return false;
      return true;
    });
  }, [state.students, scopedStudentId, attDeptFilter, attSemFilter]);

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

  const handleExportAttendance = (format: 'csv' | 'xlsx') => {
    const subCode = subjectMap.get(selectedSubjectId)?.code ?? 'CLASS';
    const headers = ['Roll No', 'Student Name', 'Guardian', 'Guardian Phone', 'Attended', 'Total Classes', 'Cumulative %', 'Standing', 'Session Status'];
    const rows = classStudents.map((stu) => {
      const s = attSummaryMap.get(stu.id) ?? { totalClasses: 0, attendedClasses: 0, percentage: 100, isShortage: false };
      return [
        stu.pinOrRollNo,
        stu.fullName,
        stu.guardianName,
        stu.guardianPhone,
        s.attendedClasses,
        s.totalClasses,
        `${s.percentage.toFixed(1)}%`,
        s.isShortage ? 'Shortage (<75%)' : 'Eligible',
        draftStatuses[stu.id] ?? 'PRESENT',
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Attendance_${subCode}_${attendanceDate}.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Attendance_${subCode}_${attendanceDate}.xlsx`, 'Attendance', headers, rows);
    }
  };

  const handleExportLessons = (format: 'csv' | 'xlsx') => {
    const headers = ['Subject Code', 'Subject', 'Unit / Topic', 'Planned Date', 'Status', 'Notes', 'Link'];
    const rows = state.lessonPlans.map((u) => {
      const sub = subjectMap.get(u.subjectId);
      return [
        sub?.code ?? u.subjectId,
        sub?.name ?? '',
        u.unitTitle,
        u.plannedDate,
        u.status,
        u.notes,
        u.linkUrl ?? '',
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Lesson_Plans.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Lesson_Plans.xlsx`, 'Lesson Plans', headers, rows);
    }
  };

  const handleExportAssignments = (format: 'csv' | 'xlsx') => {
    const headers = ['Subject Code', 'Title', 'Due Date', 'Max Marks', 'Submissions', 'Lab Link', 'Description'];
    const rows = state.assignments.map((a) => {
      const sub = subjectMap.get(a.subjectId);
      const count = state.assignmentSubmissions.filter((s) => s.assignmentId === a.id).length;
      return [sub?.code ?? a.subjectId, a.title, a.dueDate, a.maxMarks, count, a.virtualLabUrl ?? '', a.description];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Class_Work.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Class_Work.xlsx`, 'Student Work', headers, rows);
    }
  };

  const handleExportStudentLeaves = (format: 'csv' | 'xlsx') => {
    const headers = ['Roll No', 'Student', 'Leave Type', 'From Date', 'To Date', 'Reason', 'Status', 'Reviewed By'];
    const rows = state.studentLeaves
      .filter((lv) => !scopedStudentId || lv.studentId === scopedStudentId)
      .map((lv) => {
        const stu = studentMap.get(lv.studentId);
        return [
          stu?.pinOrRollNo ?? '',
          stu?.fullName ?? lv.studentId,
          lv.leaveType,
          lv.startDate,
          lv.endDate,
          lv.reason,
          lv.status,
          lv.approvedBy ?? '',
        ];
      });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Student_Leaves.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Student_Leaves.xlsx`, 'Student Leaves', headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Attendance · Timetable · Lessons · Student Leave
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'ATTENDANCE'
              ? 'Attendance'
              : tab === 'LMS'
                ? 'Lessons / Work'
                : tab === 'STUDENT_LEAVE'
                  ? isStudentPortal
                    ? 'My Leave'
                    : 'Student Leave'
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
              ['ATTENDANCE', isStudentPortal ? 'My Attendance' : 'Attendance'],
              [
                'TIMETABLE',
                !isStudentPortal && slotsNeedingSub.length > 0
                  ? `Timetable (${slotsNeedingSub.length} Sub)`
                  : 'Timetable',
              ],
              ['STAFF_FREE', 'Free Staff'],
              ['LMS', `Lessons (${state.assignments.length})`],
              ['STUDENT_LEAVE', isStudentPortal ? 'My Leave' : 'Student Leave'],
            ] as const
          )
            .filter(([key]) => allowedTabs.includes(key))
            .map(([key, label]) => (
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
        <div className="space-y-4">
          {rolePermissions.canEditAcademics && (
            <BiometricSyncPanel kind="STUDENT" defaultDate={attendanceDate} />
          )}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {rolePermissions.canEditAcademics ? (
            <>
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
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleExportAttendance('csv')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportAttendance('xlsx')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAttendance}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Save Attendance ({classStudents.length} Students)
                  </button>
                </div>
              </div>
              <p className="border-b border-slate-100 bg-slate-50/60 px-5 py-2 text-xs text-slate-600">
                Auto-sync: Marking Absent updates 75% Exam eligibility and sends a guardian alert.
              </p>
            </>
          ) : (
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {state.activeRole === 'Parent' ? 'Ward Attendance Record' : 'My Attendance Record'}
              </h2>
              <p className="text-xs text-slate-500">
                Cumulative attendance standing against the 75% Hall Ticket eligibility threshold.
              </p>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3 text-right">Cumulative %</th>
                  <th className="px-4 py-3">Threshold Status</th>
                  {rolePermissions.canEditAcademics && (
                    <th className="px-4 py-3 text-right">Mark Session Status</th>
                  )}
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
                            {rolePermissions.canEditAcademics && (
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
                            )}
                          </div>
                        ) : (
                          <span className="text-emerald-700">Eligible (&ge;75%)</span>
                        )}
                      </td>
                      {rolePermissions.canEditAcademics && (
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
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!isStudentPortal && (
            <PaginationBar
              totalItems={classStudents.length}
              pageSize={ATT_PAGE_SIZE}
              currentPage={attPage}
              onPageChange={setAttPage}
              itemLabel="students in class"
            />
          )}
          </section>
        </div>
      )}

      {/* TAB 2: TIMETABLE ENGINE, WORKING DAY SETTINGS, SLOT LOCKS & SUBSTITUTION */}
      {tab === 'TIMETABLE' && <Wing2TimetableStudio mode="TIMETABLE" />}

      {/* TAB 3: STAFF PERSONAL TIMETABLE, FREE STAFF FINDER & WORKLOAD */}
      {tab === 'STAFF_FREE' && <Wing2TimetableStudio mode="STAFF_FREE" />}

      {/* TAB 4: LESSONS, STUDY NOTES & STUDENT WORK */}
      {tab === 'LMS' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Lesson Plan</h2>
                <div className="flex items-center gap-1.5">
                  <BulkImportButton
                  buttonLabel="Import Syllabus"
                  title="Bulk Import Lesson Plans & Syllabus Units"
                  description="Upload Excel (.xlsx) or CSV of syllabus units mapped to Subject Codes."
                  templateBaseName={`${activeTenant.shortCode}_Lesson_Plans`}
                  sheetName="Lesson Plans"
                  columns={[
                    { key: 'subjectCode', label: 'Subject Code', aliases: ['Code', 'Subject'], required: true, example: state.subjects[0]?.code ?? 'CS301' },
                    { key: 'unitTitle', label: 'Unit / Topic Title', aliases: ['Title', 'Topic', 'Unit'], required: true, example: 'Unit 1: Core Concepts' },
                    { key: 'plannedDate', label: 'Planned Date', aliases: ['Date'], example: new Date().toISOString().slice(0, 10) },
                    { key: 'notes', label: 'Notes', aliases: ['Description'], example: 'Lecture + Lab exercises' },
                    { key: 'linkUrl', label: 'Reference URL', aliases: ['Link', 'URL'], example: '' },
                  ]}
                  validateRow={(r) => {
                    if (!r.subjectCode || !r.unitTitle) return { ok: false, error: 'Subject Code and Unit Title are required.' };
                    const matchedSub = state.subjects.find((s) => s.code.toLowerCase() === r.subjectCode.toLowerCase() || s.name.toLowerCase() === r.subjectCode.toLowerCase()) ?? state.subjects[0];
                    if (!matchedSub) return { ok: false, error: 'Add subjects in Master Setup first.' };
                    return { ok: true, value: { subjectId: matchedSub.id, unitTitle: r.unitTitle, notes: r.notes || 'Class notes and exercises.', linkUrl: r.linkUrl || undefined, plannedDate: r.plannedDate || new Date().toISOString().slice(0, 10) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addLessonPlan(row)); return rows.length; }}
                />
                <button
                    type="button"
                    onClick={() => handleExportLessons('csv')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportLessons('xlsx')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Excel
                  </button>
                  <select
                    aria-label="Filter lessons by subject"
                    value={lessonSubjectId}
                    onChange={(e) => setLessonSubjectId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs max-w-[160px]"
                  >
                    {state.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(() => {
                const sub = subjectMap.get(lessonSubjectId);
                const units = state.lessonPlans.filter((l) => l.subjectId === lessonSubjectId);
                return (
                  <div className="mt-3 space-y-3">
                    {sub && (
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">
                            {empMap.get(sub.facultyId)?.fullName} · {sub.subjectType}
                          </span>
                          <span className="font-mono font-semibold text-[#167c73] tabular-nums">
                            {sub.syllabusProgressPct}% Done
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-[#167c73]"
                            style={{ width: `${sub.syllabusProgressPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {rolePermissions.canEditAcademics && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!lessonUnit.trim()) return;
                          addLessonPlan({
                            subjectId: lessonSubjectId,
                            unitTitle: lessonUnit.trim(),
                            notes: lessonNotes.trim() || 'Class notes and key questions.',
                            linkUrl: lessonLink.trim() || undefined,
                            plannedDate: lessonDate,
                          });
                          setLessonUnit('');
                          setLessonNotes('');
                          setLessonLink('');
                        }}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <input
                          type="text"
                          aria-label="Unit or topic title"
                          value={lessonUnit}
                          onChange={(e) => setLessonUnit(e.target.value)}
                          placeholder="Unit / Topic name *"
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          aria-label="Lesson notes"
                          value={lessonNotes}
                          onChange={(e) => setLessonNotes(e.target.value)}
                          placeholder="Short study notes..."
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="url"
                            aria-label="Notes link"
                            value={lessonLink}
                            onChange={(e) => setLessonLink(e.target.value)}
                            placeholder="PDF / Video link (optional)"
                            className="flex-1 min-w-[140px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                          />
                          <input
                            type="date"
                            aria-label="Planned date"
                            value={lessonDate}
                            onChange={(e) => setLessonDate(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add Unit
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="divide-y divide-slate-200">
                      {units.length === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-400">
                          No units added for this subject yet.
                        </p>
                      ) : (
                        units.map((u) => (
                          <div key={u.id} className="py-2.5 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900">
                                {u.unitTitle}
                              </div>
                              <p className="text-xs text-slate-600">{u.notes}</p>
                              <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500 font-mono">
                                <span>{u.plannedDate}</span>
                                {u.linkUrl && (
                                  <a
                                    href={u.linkUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-sans font-medium text-[#167c73] hover:underline"
                                  >
                                    Open Notes
                                  </a>
                                )}
                              </div>
                            </div>
                            {rolePermissions.canEditAcademics ? (
                              <button
                                type="button"
                                onClick={() => toggleLessonPlanDone(u.id)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                                  u.status === 'DONE'
                                    ? 'bg-emerald-700 text-white'
                                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {u.status === 'DONE' ? 'Done' : 'Mark Done'}
                              </button>
                            ) : (
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  u.status === 'DONE' ? 'text-emerald-700' : 'text-slate-500'
                                }`}
                              >
                                {u.status === 'DONE' ? 'Done' : 'Planned'}
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">All Subjects Progress</h2>
              <div className="mt-3 divide-y divide-slate-200">
                {state.subjects.map((sub) => (
                  <div key={sub.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900">
                        {sub.code} · {sub.name}
                      </span>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {sub.syllabusProgressPct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-[#167c73]"
                        style={{ width: `${sub.syllabusProgressPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 space-y-5">
            {rolePermissions.canEditAcademics && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">New Class Work / Lab</h2>
                <form onSubmit={handleCreateAssignment} className="mt-3 space-y-3" noValidate>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="asgn-title"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Work Title *
                      </label>
                      <input
                        id="asgn-title"
                        type="text"
                        value={asgnTitle}
                        onChange={(e) => setAsgnTitle(e.target.value)}
                        placeholder="e.g., SQL Joins Lab Task"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="asgn-due"
                        className="block text-xs font-medium text-slate-700"
                      >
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
                      Lab / Notes Link (Optional)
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
                    Post Work
                  </button>
                </form>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                <h2 className="text-base font-semibold text-slate-900">Student Work</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportAssignments('csv')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportAssignments('xlsx')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Excel
                  </button>
                </div>
              </div>
              {state.assignments.map((asgn) => {
                const sub = subjectMap.get(asgn.subjectId);
                const subs = state.assignmentSubmissions.filter(
                  (s) => s.assignmentId === asgn.id
                );
                const ownSubmission = scopedStudentId
                  ? subs.find((s) => s.studentId === scopedStudentId)
                  : undefined;
                const isOpen = openAsgnId === asgn.id;

                return (
                  <div key={asgn.id} className="p-4 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{asgn.title}</div>
                        <div className="text-xs text-slate-500">
                          {sub?.code} · Due {asgn.dueDate} · Max {asgn.maxMarks} marks ·{' '}
                          <span className="font-mono tabular-nums">
                            {subs.length} turned in
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {asgn.virtualLabUrl && (
                          <a
                            href={asgn.virtualLabUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#167c73] hover:underline whitespace-nowrap"
                          >
                            Lab Link
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                        {rolePermissions.canEditAcademics && (
                          <button
                            type="button"
                            onClick={() => setOpenAsgnId(isOpen ? null : asgn.id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {isOpen ? 'Hide Work' : `Give Marks (${subs.length})`}
                          </button>
                        )}
                        {isStudentPortal && state.activeRole === 'Student' && !ownSubmission && (
                          <button
                            type="button"
                            onClick={() => setOpenAsgnId(isOpen ? null : asgn.id)}
                            className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                          >
                            {isOpen ? 'Close' : 'Submit Work'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Student / Parent own submission status */}
                    {isStudentPortal && ownSubmission && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between font-medium">
                          <span className="text-emerald-700">
                            {ownSubmission.status === 'GRADED'
                              ? `Graded: ${ownSubmission.marks} / ${asgn.maxMarks}`
                              : 'Submitted'}
                          </span>
                          <span className="font-mono text-slate-500">
                            {ownSubmission.submittedAt}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{ownSubmission.answerText}</p>
                        {ownSubmission.remarks && (
                          <p className="mt-1 text-slate-600">
                            Teacher Note: {ownSubmission.remarks}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Student submit work inline form */}
                    {isStudentPortal &&
                      state.activeRole === 'Student' &&
                      !ownSubmission &&
                      isOpen &&
                      scopedStudentId && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const ans = (submitAnswer[asgn.id] ?? '').trim();
                            if (!ans) return;
                            submitAssignmentWork({
                              assignmentId: asgn.id,
                              studentId: scopedStudentId,
                              answerText: ans,
                              linkUrl: (submitLink[asgn.id] ?? '').trim() || undefined,
                            });
                            setOpenAsgnId(null);
                          }}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                        >
                          <textarea
                            rows={2}
                            aria-label="Your answer or summary"
                            value={submitAnswer[asgn.id] ?? ''}
                            onChange={(e) =>
                              setSubmitAnswer((prev) => ({ ...prev, [asgn.id]: e.target.value }))
                            }
                            placeholder="Write your answer or summary *"
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="url"
                              aria-label="Work link"
                              value={submitLink[asgn.id] ?? ''}
                              onChange={(e) =>
                                setSubmitLink((prev) => ({ ...prev, [asgn.id]: e.target.value }))
                              }
                              placeholder="Drive / GitHub / PDF link (optional)"
                              className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                            />
                            <button
                              type="submit"
                              className="rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                            >
                              Send Work
                            </button>
                          </div>
                        </form>
                      )}

                    {/* Faculty grading list */}
                    {rolePermissions.canEditAcademics && isOpen && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 divide-y divide-slate-200">
                        {subs.length === 0 ? (
                          <p className="p-3 text-xs text-slate-500">No student work turned in yet.</p>
                        ) : (
                          subs.map((s) => {
                            const stu = studentMap.get(s.studentId);
                            const mVal = gradeMarks[s.id] ?? (s.marks !== undefined ? String(s.marks) : '');
                            const rVal = gradeRemarks[s.id] ?? s.remarks ?? '';
                            return (
                              <div key={s.id} className="p-3 space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-slate-900">
                                    {stu?.fullName ?? s.studentId}{' '}
                                    <span className="font-mono font-normal text-slate-500">
                                      ({stu?.pinOrRollNo})
                                    </span>
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      s.status === 'GRADED' ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {s.status === 'GRADED'
                                      ? `${s.marks} / ${asgn.maxMarks}`
                                      : 'Needs Marks'}
                                  </span>
                                </div>
                                <p className="text-slate-700">{s.answerText}</p>
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={asgn.maxMarks}
                                    aria-label={`Marks for ${stu?.fullName}`}
                                    value={mVal}
                                    onChange={(e) =>
                                      setGradeMarks((prev) => ({ ...prev, [s.id]: e.target.value }))
                                    }
                                    placeholder={`Marks / ${asgn.maxMarks}`}
                                    className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                                  />
                                  <input
                                    type="text"
                                    aria-label={`Remarks for ${stu?.fullName}`}
                                    value={rVal}
                                    onChange={(e) =>
                                      setGradeRemarks((prev) => ({
                                        ...prev,
                                        [s.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Teacher note..."
                                    className="flex-1 min-w-[160px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      gradeAssignmentSubmission(
                                        s.id,
                                        Math.min(asgn.maxMarks, Math.max(0, Number(mVal) || 0)),
                                        rVal.trim() || 'Checked'
                                      )
                                    }
                                    className="rounded-md bg-[#167c73] px-3 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Save Marks
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: STUDENT LEAVE / ON-DUTY */}
      {tab === 'STUDENT_LEAVE' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Apply Leave / On Duty</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetStu = scopedStudentId ?? slStudentId;
                if (!targetStu || !slReason.trim()) return;
                addStudentLeave({
                  studentId: targetStu,
                  leaveType: slType,
                  startDate: slStart,
                  endDate: slEnd,
                  reason: slReason.trim(),
                });
                setSlReason('');
              }}
              className="mt-4 space-y-3"
            >
              {!isStudentPortal && (
                <div>
                  <label htmlFor="sl-stu" className="block text-xs font-medium text-slate-700">
                    Student
                  </label>
                  <select
                    id="sl-stu"
                    value={slStudentId}
                    onChange={(e) => setSlStudentId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {state.students.slice(0, 60).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.pinOrRollNo} — {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="sl-type" className="block text-xs font-medium text-slate-700">
                  Leave Type
                </label>
                <select
                  id="sl-type"
                  value={slType}
                  onChange={(e) => setSlType(e.target.value as StudentLeave['leaveType'])}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="LEAVE">Personal Leave</option>
                  <option value="MEDICAL">Medical Leave</option>
                  <option value="ON_DUTY">On Duty (Event / Sports)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="sl-from" className="block text-xs font-medium text-slate-700">
                    From Date
                  </label>
                  <input
                    id="sl-from"
                    type="date"
                    value={slStart}
                    onChange={(e) => setSlStart(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="sl-to" className="block text-xs font-medium text-slate-700">
                    To Date
                  </label>
                  <input
                    id="sl-to"
                    type="date"
                    value={slEnd}
                    onChange={(e) => setSlEnd(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="sl-reason" className="block text-xs font-medium text-slate-700">
                  Reason *
                </label>
                <textarea
                  id="sl-reason"
                  rows={2}
                  value={slReason}
                  onChange={(e) => setSlReason(e.target.value)}
                  placeholder="Write short reason..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Send Request
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {isStudentPortal ? 'My Leave Requests' : 'Student Leave Requests'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportStudentLeaves('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportStudentLeaves('xlsx')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Type / Dates</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    {rolePermissions.canEditAcademics && (
                      <th className="px-4 py-3 text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.studentLeaves
                    .filter((lv) => !scopedStudentId || lv.studentId === scopedStudentId)
                    .map((lv) => {
                      const stu = studentMap.get(lv.studentId);
                      return (
                        <tr key={lv.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">
                              {stu?.fullName ?? lv.studentId}
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              {stu?.pinOrRollNo}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-semibold text-slate-900">
                              {lv.leaveType === 'ON_DUTY'
                                ? 'On Duty'
                                : lv.leaveType === 'MEDICAL'
                                  ? 'Medical'
                                  : 'Leave'}
                            </div>
                            <div className="font-mono text-slate-500 tabular-nums">
                              {lv.startDate} to {lv.endDate}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">{lv.reason}</td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                lv.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : lv.status === 'REJECTED'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }
                            >
                              {lv.status}
                            </span>
                          </td>
                          {rolePermissions.canEditAcademics && (
                            <td className="px-4 py-3 text-right">
                              {lv.status === 'PENDING' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => updateStudentLeaveStatus(lv.id, 'APPROVED')}
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateStudentLeaveStatus(lv.id, 'REJECTED')}
                                    className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {lv.approvedBy ?? 'Done'}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
