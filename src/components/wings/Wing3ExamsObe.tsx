import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Download, Plus, Printer, Search, Trash2, Upload } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { buildParsedCsvText, parseSpreadsheetFile } from '../../utils/bulkSpreadsheetImport';
import { Exam } from '../../types/erp';
import {
  calculateObeAttainment,
  calculateSubjectObeSummary,
  evaluateAllHallTickets,
  generateCsv,
  validateMarksCsvImport,
} from '../../utils/erpEngine';
import { calculateGlobalGrade } from '../../utils/globalLocale';
import { triggerFileDownload } from '../../utils/downloads';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { Wing3ExamCell } from './Wing3ExamCell';

type Wing3Tab =
  | 'HALL_TICKETS'
  | 'EXAMS_LIST'
  | 'SCHEDULES'
  | 'SEATING'
  | 'INVIGILATION_PRINTS'
  | 'GRADEBOOK'
  | 'TRANSCRIPTS'
  | 'OBE'
  | 'ONLINE_EXAM'
  | 'BACKLOGS';

export const Wing3ExamsObe: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    formatMoney,
    activeStudentId,
    setActiveNav,
    setPrintableDoc,
    addExam,
    deleteExam,
    addExamSchedule,
    deleteExamSchedule,
    updateExamMark,
    bulkImportExamMarks,
    updateObeAttainmentValues,
    addBacklogRegistration,
    updateBacklogStatus,
    addExamRecheck,
    resolveExamRecheck,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allowedTabs = useMemo<Wing3Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_3;
    const all: Wing3Tab[] = [
      'HALL_TICKETS',
      'EXAMS_LIST',
      'SCHEDULES',
      'SEATING',
      'INVIGILATION_PRINTS',
      'GRADEBOOK',
      'TRANSCRIPTS',
      'OBE',
      'ONLINE_EXAM',
      'BACKLOGS',
    ];
    if (!allowed || allowed.length === 0) return all;
    const filtered = all.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : ['HALL_TICKETS'];
  }, [rolePermissions.allowedSubTabs.WING_3]);

  const [tab, setTabState] = useState<Wing3Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing3Tab)
      ? (activeSubTab as Wing3Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing3Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing3Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

  const setTab = (next: Wing3Tab) => {
    setTabState(next);
    setActiveSubTab(next);
  };
  const [trSearch, setTrSearch] = useState('');
  const [selectedScheduleId, setSelectedScheduleId] = useState(
    state.examSchedules[0]?.id ?? 'sch-1'
  );
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [showMarksCsv, setShowMarksCsv] = useState(false);
  const [marksCsvText, setMarksCsvText] = useState('');

  // Create Exam & Schedule state
  const [newExamName, setNewExamName] = useState('');
  const [newExamType, setNewExamType] = useState<Exam['examType']>('INTERNAL');
  const [newExamStart, setNewExamStart] = useState('2027-02-10');
  const [newExamEnd, setNewExamEnd] = useState('2027-02-20');
  const [newExamMinAtt, setNewExamMinAtt] = useState('75');
  const [newExamRequireFee, setNewExamRequireFee] = useState(true);
  const [examFormError, setExamFormError] = useState<string | null>(null);

  const [schExamId, setSchExamId] = useState(state.exams[0]?.id ?? '');
  const [schSubjectId, setSchSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [schDate, setSchDate] = useState('2027-02-10');
  const [schSession, setSchSession] = useState<'FN' | 'AN'>('FN');
  const [schMaxMarks, setSchMaxMarks] = useState('100');
  const [schPassMarks, setSchPassMarks] = useState('40');
  const [schRoom, setSchRoom] = useState('Room 101');
  const [schError, setSchError] = useState<string | null>(null);

  // Filters & Pagination for 560+ students
  const [htSearch, setHtSearch] = useState('');
  const [htDept, setHtDept] = useState('ALL');
  const [htStatus, setHtStatus] = useState<'ALL' | 'ELIGIBLE' | 'HELD'>('ALL');
  const [htPage, setHtPage] = useState(1);

  const [gbSearch, setGbSearch] = useState('');
  const [gbDept, setGbDept] = useState('ALL');
  const [gbPage, setGbPage] = useState(1);

  // Online MCQ test state
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [mcqSubmitted, setMcqSubmitted] = useState(false);

  // Backlogs & Recheck form state
  const [blStudentId, setBlStudentId] = useState(state.students[0]?.id ?? '');
  const [blSubjectId, setBlSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [blExamName, setBlExamName] = useState('Supplementary Exam');
  const [rcStudentId, setRcStudentId] = useState(state.students[0]?.id ?? '');
  const [rcSubjectId, setRcSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [rcKind, setRcKind] = useState<'RECHECK' | 'MALPRACTICE'>('RECHECK');
  const [rcOldMarks, setRcOldMarks] = useState('34');
  const [rcNotes, setRcNotes] = useState('');
  const [rcNewMarksDraft, setRcNewMarksDraft] = useState<Record<string, string>>({});

  const activeExam = state.exams[0];
  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const subjectMap = useMemo(() => new Map(state.subjects.map((s) => [s.id, s])), [state.subjects]);
  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );

  const isStudentPortal = state.activeRole === 'Student' || state.activeRole === 'Parent';
  const scopedStudentId = isStudentPortal ? activeStudentId ?? state.students[0]?.id ?? null : null;

  const visibleStudents = useMemo(
    () =>
      scopedStudentId
        ? state.students.filter((s) => s.id === scopedStudentId)
        : state.students,
    [state.students, scopedStudentId]
  );

  const eligibilityRows = useMemo(
    () =>
      evaluateAllHallTickets(visibleStudents, state.attendanceRecords, state.feeDues, {
        minAttendancePct: activeExam?.minAttendancePct ?? 75,
        requireFeeClearance: activeExam?.requireFeeClearance ?? true,
        formatAmount: formatMoney,
      }),
    [visibleStudents, state.attendanceRecords, state.feeDues, activeExam, formatMoney]
  );

  const filteredTranscripts = useMemo(() => {
    const q = trSearch.trim().toLowerCase();
    return (state.transcriptArchive ?? []).filter((t) => {
      if (scopedStudentId && t.studentId !== scopedStudentId) return false;
      if (!q) return true;
      return (
        t.studentName.toLowerCase().includes(q) ||
        t.pinOrRollNo.toLowerCase().includes(q) ||
        t.academicYear.toLowerCase().includes(q) ||
        t.outcome.toLowerCase().includes(q)
      );
    });
  }, [state.transcriptArchive, scopedStudentId, trSearch]);

  const eligibleCount = useMemo(
    () => eligibilityRows.filter((r) => r.eligibility.eligible).length,
    [eligibilityRows]
  );
  const heldCount = eligibilityRows.length - eligibleCount;

  const filteredEligibilityRows = useMemo(() => {
    const q = htSearch.trim().toLowerCase();
    return eligibilityRows.filter(({ student, eligibility }) => {
      if (htDept !== 'ALL' && student.departmentId !== htDept) return false;
      if (htStatus === 'ELIGIBLE' && !eligibility.eligible) return false;
      if (htStatus === 'HELD' && eligibility.eligible) return false;
      if (!q) return true;
      return (
        student.fullName.toLowerCase().includes(q) ||
        student.pinOrRollNo.toLowerCase().includes(q)
      );
    });
  }, [eligibilityRows, htSearch, htDept, htStatus]);

  const PAGE_SIZE = 25;
  const pagedEligibilityRows = filteredEligibilityRows.slice(
    (htPage - 1) * PAGE_SIZE,
    htPage * PAGE_SIZE
  );

  const obeSummary = useMemo(
    () => calculateSubjectObeSummary(state.obeOutcomes),
    [state.obeOutcomes]
  );

  const activeSchedule =
    state.examSchedules.find((s) => s.id === selectedScheduleId) ?? state.examSchedules[0];

  const scheduleMarksMap = useMemo(() => {
    const map = new Map<string, (typeof state.examMarks)[number]>();
    if (!activeSchedule) return map;
    state.examMarks.forEach((m) => {
      if (m.examScheduleId === activeSchedule.id) {
        map.set(m.studentId, m);
      }
    });
    return map;
  }, [state.examMarks, activeSchedule]);

  const filteredGradebookStudents = useMemo(() => {
    const q = gbSearch.trim().toLowerCase();
    return visibleStudents.filter((s) => {
      if (gbDept !== 'ALL' && s.departmentId !== gbDept) return false;
      if (!q) return true;
      return s.fullName.toLowerCase().includes(q) || s.pinOrRollNo.toLowerCase().includes(q);
    });
  }, [visibleStudents, gbSearch, gbDept]);

  const pagedGradebookStudents = filteredGradebookStudents.slice(
    (gbPage - 1) * PAGE_SIZE,
    gbPage * PAGE_SIZE
  );

  const marksCsvPreview = useMemo(() => {
    if (!marksCsvText.trim() || !activeSchedule) return null;
    return validateMarksCsvImport(marksCsvText, state.students, activeSchedule.maxMarks);
  }, [marksCsvText, state.students, activeSchedule]);

  const handleDownloadMarksTemplate = () => {
    if (!activeSchedule) return;
    const rows = state.students.map((stu, idx) => [stu.pinOrRollNo, String(Math.min(activeSchedule.maxMarks, 72 + idx * 4))]);
    triggerFileDownload(
      `${activeTenant.shortCode}_Marks_Template_${subjectMap.get(activeSchedule.subjectId)?.code ?? 'EXAM'}.csv`,
      generateCsv(['Roll No', 'Marks'], rows),
      'text/csv;charset=utf-8'
    );
  };

  const handleUploadMarksCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setMarksCsvText(buildParsedCsvText(parsed));
    } catch {
      setMarksCsvText(await file.text());
    }
    e.target.value = '';
  };

  const handleConfirmMarksImport = () => {
    if (!activeSchedule || !marksCsvPreview || marksCsvPreview.validRows.length === 0) return;
    bulkImportExamMarks(activeSchedule.id, marksCsvPreview.validRows);
    setMarksCsvText('');
    setShowMarksCsv(false);
  };

  const openHallTicket = (studentId: string) => {
    const row = eligibilityRows.find((r) => r.student.id === studentId);
    if (!row || !row.eligibility.eligible) return;
    const { student, eligibility } = row;
    setPrintableDoc({
      kind: 'HALL_TICKET',
      title: 'EXAMINATION HALL TICKET',
      subtitle: `${activeExam?.name ?? 'Semester Examinations'} · ${activeTenant.name}`,
      serialNo: `HT-2026-${student.pinOrRollNo}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: student.photoUrl,
      photoName: student.fullName,
      fields: [
        { label: 'Candidate Name', value: student.fullName },
        { label: 'PIN / Roll Number', value: student.pinOrRollNo },
        { label: 'Department', value: deptMap.get(student.departmentId)?.name ?? '' },
        { label: 'Assigned Exam Hall / Seat', value: `${eligibility.assignedRoom} · Seat ${eligibility.assignedSeat}` },
        { label: 'Verified Attendance', value: `${eligibility.attendancePct.toFixed(1)}% (Eligible)` },
        { label: 'Fee Clearance Status', value: 'CLEARED (Zero Pending Dues)' },
      ],
      scheduleRows: state.examSchedules.map((sch) => ({
        date: sch.examDate,
        session: sch.session,
        code: subjectMap.get(sch.subjectId)?.code ?? '',
        subject: subjectMap.get(sch.subjectId)?.name ?? '',
        room: eligibility.assignedRoom,
      })),
      footerNote:
        'Candidate must produce Student ID Card along with this Hall Ticket 20 minutes prior to commencement.',
      barcodeValue: `HT-${student.pinOrRollNo}`,
    });
  };

  const openStudentTranscriptPrint = (studentId: string) => {
    const stu = state.students.find((s) => s.id === studentId);
    const records = (state.transcriptArchive ?? []).filter((t) => t.studentId === studentId);
    if (records.length === 0) return;
    const primary = records[0];
    setPrintableDoc({
      kind: 'CERTIFICATE',
      title: 'OFFICIAL MULTI-YEAR ACADEMIC TRANSCRIPT',
      subtitle: `${activeTenant.name} · ${activeTenant.affiliation}`,
      serialNo: `TR-${activeTenant.shortCode}-${stu?.pinOrRollNo ?? primary.pinOrRollNo}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: stu?.photoUrl,
      photoName: stu?.fullName ?? primary.studentName,
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? primary.studentName },
        { label: terminology.rollNoLabel, value: stu?.pinOrRollNo ?? primary.pinOrRollNo },
        { label: regionProfile.studentIdLabel, value: stu?.apaarId ?? 'On Record' },
        {
          label: terminology.unitLabel,
          value: deptMap.get(stu?.departmentId ?? primary.departmentId)?.name ?? '',
        },
        { label: 'Archived Terms', value: `${records.length} academic term(s)` },
        { label: 'Latest Cumulative GPA', value: (stu?.cgpa ?? primary.cgpa).toFixed(2) },
      ],
      scheduleRows: records.map((t) => ({
        date: t.academicYear,
        session: `${terminology.periodLabel} ${t.semester}`,
        code: t.outcome,
        subject:
          t.subjectGrades.map((g) => `${g.subjectCode}: ${g.grade} (${g.totalMarks})`).join(', ') ||
          `Attendance ${t.attendancePct.toFixed(1)}%`,
        room: `GPA ${t.cgpa.toFixed(2)}`,
      })),
      footerNote:
        'Consolidated official multi-year academic transcript generated from ClassTurn ERP Rollover Archive.',
      barcodeValue: `TR-${stu?.pinOrRollNo ?? primary.pinOrRollNo}`,
    });
  };

  const handleExportObe = (format: 'csv' | 'xlsx') => {
    const headers = [
      'CO Code',
      'Description',
      'PO1',
      'PO2',
      'PO3',
      'PO4',
      'PO5',
      'PSO1',
      'PSO2',
      'Direct (80%)',
      'Indirect (20%)',
      'Final Attainment',
      `${regionProfile.accreditationShort} Status`,
    ];
    const rows = state.obeOutcomes.map((co) => {
      const calc = calculateObeAttainment(co.directAttainment, co.indirectSurveyAvg);
      return [
        co.coCode,
        co.description,
        co.poMapping.PO1 ?? 0,
        co.poMapping.PO2 ?? 0,
        co.poMapping.PO3 ?? 0,
        co.poMapping.PO4 ?? 0,
        co.poMapping.PO5 ?? 0,
        co.poMapping.PSO1 ?? 0,
        co.poMapping.PSO2 ?? 0,
        co.directAttainment.toFixed(2),
        co.indirectSurveyAvg.toFixed(2),
        calc.finalAttainment.toFixed(2),
        calc.levelLabel,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_${regionProfile.accreditationFramework}_OBE_Attainment.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_${regionProfile.accreditationFramework}_OBE_Attainment.xlsx`, 'OBE Attainment', headers, rows);
    }
  };

  const handleExportHallTickets = (format: 'csv' | 'xlsx') => {
    const headers = ['Roll No', 'Student Name', 'Branch', 'Semester', 'Attendance %', 'Pending Fee', 'Room', 'Seat', 'Status', 'Hold Reasons'];
    const rows = filteredEligibilityRows.map(({ student, eligibility }) => [
      student.pinOrRollNo,
      student.fullName,
      deptMap.get(student.departmentId)?.code ?? '',
      student.semester,
      `${eligibility.attendancePct.toFixed(1)}%`,
      eligibility.pendingFeeAmount,
      eligibility.eligible ? eligibility.assignedRoom : 'HELD',
      eligibility.eligible ? eligibility.assignedSeat : 'HELD',
      eligibility.eligible ? 'ELIGIBLE' : 'HELD',
      eligibility.holdReasons.join('; '),
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Hall_Ticket_Eligibility.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Hall_Ticket_Eligibility.xlsx`, 'Hall Tickets', headers, rows);
    }
  };

  const handleExportSchedules = (format: 'csv' | 'xlsx') => {
    const headers = ['Date', 'Session', 'Subject Code', 'Subject Name', 'Pass Marks', 'Max Marks', 'Hall / Room'];
    const rows = state.examSchedules.map((sch) => {
      const sub = subjectMap.get(sch.subjectId);
      return [sch.examDate, sch.session, sub?.code ?? sch.subjectId, sub?.name ?? '', sch.passMarks, sch.maxMarks, sch.roomNo];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Exam_Schedules.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Exam_Schedules.xlsx`, 'Exam Schedules', headers, rows);
    }
  };

  const handleExportGradebook = (format: 'csv' | 'xlsx') => {
    if (!activeSchedule) return;
    const subCode = subjectMap.get(activeSchedule.subjectId)?.code ?? 'EXAM';
    const headers = ['Roll No', 'Student Name', 'Branch', 'Marks', 'Max Marks', 'Absent', 'Grade', 'Result', 'Moderated By'];
    const rows = filteredGradebookStudents.map((stu) => {
      const mk = scheduleMarksMap.get(stu.id);
      const val = mk?.marksObtained ?? 0;
      const calc = calculateGlobalGrade(val, activeSchedule.maxMarks, activeSchedule.passMarks, Boolean(mk?.isAbsent), regionProfile.gradingScale);
      return [
        stu.pinOrRollNo,
        stu.fullName,
        deptMap.get(stu.departmentId)?.code ?? '',
        mk?.isAbsent ? 'AB' : val,
        activeSchedule.maxMarks,
        mk?.isAbsent ? 'Yes' : 'No',
        calc.grade,
        calc.passed ? 'PASS' : 'FAIL',
        mk?.moderatedBy ?? '',
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Marks_${subCode}.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Marks_${subCode}.xlsx`, `Marks ${subCode}`, headers, rows);
    }
  };

  const handleExportTranscripts = (format: 'csv' | 'xlsx') => {
    const headers = ['Academic Year', 'Roll No', 'Student Name', 'Branch', 'Term', 'Attendance %', 'CGPA', 'Outcome', 'Subjects'];
    const rows = filteredTranscripts.map((t) => [
      t.academicYear,
      t.pinOrRollNo,
      t.studentName,
      deptMap.get(t.departmentId)?.code ?? t.departmentId,
      t.semester,
      `${t.attendancePct.toFixed(1)}%`,
      t.cgpa.toFixed(2),
      t.outcome,
      t.subjectGrades.map((g) => `${g.subjectCode}:${g.grade}(${g.totalMarks})`).join('; '),
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Transcript_Archive.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Transcript_Archive.xlsx`, 'Transcripts', headers, rows);
    }
  };

  const handleExportBacklogs = (format: 'csv' | 'xlsx') => {
    const headers = ['Roll No', 'Student Name', 'Subject', 'Exam Session', 'Fee Paid', 'Status'];
    const rows = state.backlogRegistrations
      .filter((b) => !scopedStudentId || b.studentId === scopedStudentId)
      .map((b) => {
        const stu = studentMap.get(b.studentId);
        const sub = subjectMap.get(b.subjectId);
        return [stu?.pinOrRollNo ?? '', stu?.fullName ?? b.studentId, `${sub?.code ?? ''} ${sub?.name ?? ''}`.trim(), b.examName, b.feePaid ? 'Paid' : 'Unpaid', b.status];
      });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Backlogs.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Backlogs.xlsx`, 'Backlogs', headers, rows);
    }
  };

  const handleExportRechecks = (format: 'csv' | 'xlsx') => {
    const headers = ['Kind', 'Roll No', 'Student Name', 'Subject', 'Old Marks', 'New Marks', 'Status', 'Notes'];
    const rows = state.examRechecks
      .filter((r) => !scopedStudentId || r.studentId === scopedStudentId)
      .map((r) => {
        const stu = studentMap.get(r.studentId);
        const sub = subjectMap.get(r.subjectId);
        return [r.kind, stu?.pinOrRollNo ?? '', stu?.fullName ?? r.studentId, sub?.code ?? r.subjectId, r.oldMarks, r.newMarks ?? '', r.status, r.notes];
      });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Exam_Rechecks.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Exam_Rechecks.xlsx`, 'Exam Rechecks', headers, rows);
    }
  };

  const mcqScore = state.onlineQuestions.reduce(
    (sum, q) => sum + (mcqAnswers[q.id] === q.correctIndex ? 1 : 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            {regionProfile.accreditationShort} · {regionProfile.gradingLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Exams
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Examination and OBE modules"
          className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['HALL_TICKETS', `Hall Tickets (${eligibleCount}/${eligibilityRows.length})`],
              ['EXAMS_LIST', `Exams (${state.exams.length})`],
              ['SCHEDULES', `Schedules (${state.examSchedules.length})`],
              ['SEATING', 'Seating'],
              ['INVIGILATION_PRINTS', 'Invigilation'],
              ['GRADEBOOK', 'Marks'],
              ['TRANSCRIPTS', `Transcripts (${filteredTranscripts.length})`],
              ['OBE', regionProfile.accreditationShort],
              ['ONLINE_EXAM', 'Online Test'],
              ['BACKLOGS', `Backlogs (${state.backlogRegistrations.length})`],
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

      {/* TAB: EXAM CYCLES */}
      {tab === 'EXAMS_LIST' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Create Examination Event</h2>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newExamName.trim()) {
                  setExamFormError('Enter an examination title (e.g., Term 1 Midterm / Finals).');
                  return;
                }
                setExamFormError(null);
                addExam({
                  name: newExamName.trim(),
                  examType: newExamType,
                  startDate: newExamStart,
                  endDate: newExamEnd,
                  minAttendancePct: Math.max(0, Math.min(100, Number(newExamMinAtt) || 75)),
                  requireFeeClearance: newExamRequireFee,
                });
                setNewExamName('');
              }}
              className="mt-4 space-y-3"
              noValidate
            >
              <div>
                <label htmlFor="ex-name" className="block text-xs font-medium text-slate-700">
                  Examination Title *
                </label>
                <input
                  id="ex-name"
                  type="text"
                  value={newExamName}
                  onChange={(e) => setNewExamName(e.target.value)}
                  placeholder="e.g., Spring Midterm / Term-1 Board Exam"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ex-type" className="block text-xs font-medium text-slate-700">
                    Exam Type
                  </label>
                  <select
                    id="ex-type"
                    value={newExamType}
                    onChange={(e) => setNewExamType(e.target.value as Exam['examType'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="INTERNAL">Internal / Midterm</option>
                    <option value="EXTERNAL">Final / Board Exam</option>
                    <option value="PRACTICAL">Practical / Lab</option>
                    <option value="ONLINE">Online / CBT</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ex-att" className="block text-xs font-medium text-slate-700">
                    Min Attendance %
                  </label>
                  <input
                    id="ex-att"
                    type="number"
                    min={0}
                    max={100}
                    value={newExamMinAtt}
                    onChange={(e) => setNewExamMinAtt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ex-start" className="block text-xs font-medium text-slate-700">
                    Start Date
                  </label>
                  <input
                    id="ex-start"
                    type="date"
                    value={newExamStart}
                    onChange={(e) => setNewExamStart(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ex-end" className="block text-xs font-medium text-slate-700">
                    End Date
                  </label>
                  <input
                    id="ex-end"
                    type="date"
                    value={newExamEnd}
                    onChange={(e) => setNewExamEnd(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={newExamRequireFee}
                  onChange={(e) => setNewExamRequireFee(e.target.checked)}
                />
                Require zero pending fee dues for Hall Ticket clearance
              </label>
              {examFormError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {examFormError}
                </p>
              )}
              {rolePermissions.canManageExams && (
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Examination
                </button>
              )}
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Configured Examinations ({state.exams.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              {state.exams.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">
                  No exams configured yet. Create your first examination on the left.
                </p>
              ) : (
                state.exams.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{ex.name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {ex.examType} · {ex.startDate} to {ex.endDate} · Min Att {ex.minAttendancePct}%
                      </div>
                    </div>
                    {rolePermissions.canManageExams && (
                      <button
                        type="button"
                        aria-label={`Delete exam ${ex.name}`}
                        onClick={() => deleteExam(ex.id)}
                        className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB: SUBJECT EXAM SCHEDULES */}
      {tab === 'SCHEDULES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Add Subject Paper Schedule</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const effectiveExam = schExamId || state.exams[0]?.id;
                const effectiveSub = schSubjectId || state.subjects[0]?.id;
                if (!effectiveExam || !effectiveSub) {
                  setSchError('Create an Exam in the Exams tab and add a Subject in Settings first.');
                  return;
                }
                setSchError(null);
                addExamSchedule({
                  examId: effectiveExam,
                  subjectId: effectiveSub,
                  examDate: schDate,
                  session: schSession,
                  maxMarks: Math.max(10, Number(schMaxMarks) || 100),
                  passMarks: Math.max(1, Number(schPassMarks) || 40),
                  roomNo: schRoom.trim() || 'Room 101',
                });
              }}
              className="mt-4 space-y-3"
              noValidate
            >
              <div>
                <label htmlFor="sch-ex" className="block text-xs font-medium text-slate-700">
                  Examination
                </label>
                <select
                  id="sch-ex"
                  value={schExamId || state.exams[0]?.id || ''}
                  onChange={(e) => setSchExamId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  {state.exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sch-sub" className="block text-xs font-medium text-slate-700">
                  Subject / Paper
                </label>
                <select
                  id="sch-sub"
                  value={schSubjectId || state.subjects[0]?.id || ''}
                  onChange={(e) => setSchSubjectId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sch-date" className="block text-xs font-medium text-slate-700">
                    Exam Date
                  </label>
                  <input
                    id="sch-date"
                    type="date"
                    value={schDate}
                    onChange={(e) => setSchDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sch-sess" className="block text-xs font-medium text-slate-700">
                    Session
                  </label>
                  <select
                    id="sch-sess"
                    value={schSession}
                    onChange={(e) => setSchSession(e.target.value as 'FN' | 'AN')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="FN">FN (Morning)</option>
                    <option value="AN">AN (Afternoon)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="sch-max" className="block text-xs font-medium text-slate-700">
                    Max Marks
                  </label>
                  <input
                    id="sch-max"
                    type="number"
                    min={10}
                    value={schMaxMarks}
                    onChange={(e) => setSchMaxMarks(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="sch-pass" className="block text-xs font-medium text-slate-700">
                    Pass Marks
                  </label>
                  <input
                    id="sch-pass"
                    type="number"
                    min={1}
                    value={schPassMarks}
                    onChange={(e) => setSchPassMarks(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="sch-room" className="block text-xs font-medium text-slate-700">
                    Hall / Room
                  </label>
                  <input
                    id="sch-room"
                    type="text"
                    value={schRoom}
                    onChange={(e) => setSchRoom(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>
              {schError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {schError}
                </p>
              )}
              {rolePermissions.canManageExams && (
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add to Exam Timetable
                </button>
              )}
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Subject Exam Timetable ({state.examSchedules.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportSchedules('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportSchedules('xlsx')}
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
                    <th className="px-4 py-2.5">Date / Session</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5 text-right">Marks</th>
                    <th className="px-4 py-2.5">Hall</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.examSchedules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                        No subject exam papers scheduled yet.
                      </td>
                    </tr>
                  ) : (
                    state.examSchedules.map((sch) => {
                      const sub = subjectMap.get(sch.subjectId);
                      return (
                        <tr key={sch.id}>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                            {sch.examDate} · {sch.session}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">
                              {sub ? `${sub.code} — ${sub.name}` : sch.subjectId}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700">
                            {sch.passMarks}/{sch.maxMarks}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                            {sch.roomNo}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {rolePermissions.canManageExams && (
                              <button
                                type="button"
                                aria-label={`Remove schedule ${sch.id}`}
                                onClick={() => deleteExamSchedule(sch.id)}
                                className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: HALL TICKET ELIGIBILITY & SEATING PLAN */}
      {tab === 'HALL_TICKETS' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Active Examination</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{activeExam?.name}</p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {activeExam?.startDate} to {activeExam?.endDate}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Hall Tickets Eligible</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {eligibleCount}
              </p>
              <p className="text-xs text-slate-500">
                Cleared &ge;{activeExam?.minAttendancePct}% attendance and zero pending fees
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Hall Tickets Held</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                {heldCount}
              </p>
              <p className="text-xs text-slate-500">
                Held by Attendance (&lt;75%) or Pending Fees
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Hall Tickets
                </h2>
                <p className="text-xs text-slate-500">
                  Live attendance and fee clearance check ({state.students.length} students).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    aria-label="Search hall tickets"
                    value={htSearch}
                    onChange={(e) => {
                      setHtSearch(e.target.value);
                      setHtPage(1);
                    }}
                    placeholder="Roll No or Name..."
                    className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                  />
                </div>
                <select
                  aria-label="Filter hall tickets by department"
                  value={htDept}
                  onChange={(e) => {
                    setHtDept(e.target.value);
                    setHtPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <option value="ALL">All Branches</option>
                  {state.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                  {(['ALL', 'ELIGIBLE', 'HELD'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setHtStatus(st);
                        setHtPage(1);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        htStatus === st ? 'bg-white text-[#167c73] shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st === 'ELIGIBLE' ? 'Eligible' : 'Held'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleExportHallTickets('csv')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportHallTickets('xlsx')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                    <th className="px-4 py-3">Roll No</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3 text-right">Attendance</th>
                    <th className="px-4 py-3 text-right">Pending Fee</th>
                    <th className="px-4 py-3">Room / Seat</th>
                    <th className="px-4 py-3">Eligibility Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedEligibilityRows.map(({ student, eligibility }) => (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {student.pinOrRollNo}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{student.fullName}</div>
                        <div className="text-xs text-slate-500">
                          {deptMap.get(student.departmentId)?.code} · Sem {student.semester}
                        </div>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                          eligibility.attendancePct < 75 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {eligibility.attendancePct.toFixed(1)}%
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                          eligibility.pendingFeeAmount > 0 ? 'text-red-700' : 'text-slate-700'
                        }`}
                      >
                        {formatMoney(eligibility.pendingFeeAmount)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {eligibility.eligible
                          ? `${eligibility.assignedRoom} · ${eligibility.assignedSeat}`
                          : 'Hold until cleared'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {eligibility.eligible ? (
                          <span className="font-semibold text-emerald-700">Eligible</span>
                        ) : (
                          <div>
                            <span className="font-semibold text-red-700">Held</span>
                            <div className="text-slate-600">
                              {eligibility.holdReasons.join(' · ')}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {eligibility.eligible ? (
                          <button
                            type="button"
                            onClick={() => openHallTicket(student.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Hall Ticket
                          </button>
                        ) : eligibility.pendingFeeAmount > 0 ? (
                          <button
                            type="button"
                            onClick={() => setActiveNav('WING_4')}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Clear Fee
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveNav('WING_2')}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Review Attendance
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filteredEligibilityRows.length}
              pageSize={PAGE_SIZE}
              currentPage={htPage}
              onPageChange={setHtPage}
              itemLabel="hall tickets"
            />
          </section>
        </div>
      )}

      {/* TAB 2: EXAM SEATING, ROOM GEOMETRY & SEAT SWAP */}
      {tab === 'SEATING' && <Wing3ExamCell mode="SEATING" />}

      {/* TAB 3: INVIGILATION MATRIX, OFFICIAL PRINTOUTS, EXCEL & MASTER ZIP */}
      {tab === 'INVIGILATION_PRINTS' && <Wing3ExamCell mode="INVIGILATION_PRINTS" />}

      {/* TAB 4: GRADEBOOK & MARKS ENTRY */}
      {tab === 'GRADEBOOK' && activeSchedule && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Faculty Gradebook
              </h2>
              <p className="text-xs text-slate-500">
                Max {activeSchedule.maxMarks} marks · Pass {activeSchedule.passMarks} marks · Active Scale: {regionProfile.gradingLabel} · Every edit is audited.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportGradebook('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportGradebook('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => setShowMarksCsv((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {showMarksCsv ? 'Close CSV Marks' : 'Bulk CSV Marks'}
              </button>
              <select
                aria-label="Select exam schedule subject"
                value={selectedScheduleId}
                onChange={(e) => setSelectedScheduleId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                {state.examSchedules.map((sch) => (
                  <option key={sch.id} value={sch.id}>
                    {subjectMap.get(sch.subjectId)?.code} — {subjectMap.get(sch.subjectId)?.name} (
                    {sch.examDate})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showMarksCsv && (
            <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bulk CSV Marks Upload (0–{activeSchedule.maxMarks} or AB)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Upload or paste Roll No and Marks pairs. Invalid roll numbers or out-of-range marks are blocked automatically.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadMarksTemplate}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Sample Template
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload .XLSX / .CSV
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,text/csv"
                      onChange={handleUploadMarksCsvFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
              <textarea
                aria-label="Paste exam marks CSV rows"
                rows={4}
                value={marksCsvText}
                onChange={(e) => setMarksCsvText(e.target.value)}
                placeholder={`Roll No,Marks\n${state.students[0]?.pinOrRollNo ?? '24CSE001'},88\n${state.students[1]?.pinOrRollNo ?? '24CSE002'},AB`}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
              />
              {marksCsvPreview && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs font-medium">
                      <span className="text-emerald-700 font-mono tabular-nums">
                        {marksCsvPreview.validRows.length} valid mark row(s)
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          marksCsvPreview.errors.length > 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {marksCsvPreview.errors.length} error(s)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={marksCsvPreview.validRows.length === 0}
                      onClick={handleConfirmMarksImport}
                      className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-40 whitespace-nowrap"
                    >
                      Save {marksCsvPreview.validRows.length} Valid Mark(s)
                    </button>
                  </div>
                  {marksCsvPreview.errors.length > 0 && (
                    <div className="rounded-lg border border-red-200 bg-white overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-red-100 bg-red-50/70 text-red-900">
                          <tr>
                            <th className="px-3 py-1.5">Row</th>
                            <th className="px-3 py-1.5">Roll No</th>
                            <th className="px-3 py-1.5">Error</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-red-100">
                          {marksCsvPreview.errors.map((err, i) => (
                            <tr key={`${err.rowNumber}-${i}`}>
                              <td className="px-3 py-1.5 font-mono text-red-800">#{err.rowNumber}</td>
                              <td className="px-3 py-1.5 font-mono text-slate-900">{err.identifier}</td>
                              <td className="px-3 py-1.5 text-red-700">{err.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Search gradebook students"
                value={gbSearch}
                onChange={(e) => {
                  setGbSearch(e.target.value);
                  setGbPage(1);
                }}
                placeholder="Search Roll No or Name..."
                className="w-52 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
              />
            </div>
            <select
              aria-label="Filter gradebook by department"
              value={gbDept}
              onChange={(e) => {
                setGbDept(e.target.value);
                setGbPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="ALL">All Departments ({state.students.length})</option>
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3 text-right">Marks (/{activeSchedule.maxMarks})</th>
                  <th className="px-4 py-3">Grade / GP</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedGradebookStudents.map((stu) => {
                  const rec = scheduleMarksMap.get(stu.id);
                  const draftKey = `${activeSchedule.id}-${stu.id}`;
                  const valueStr = draftMarks[draftKey] ?? String(rec?.marksObtained ?? '');
                  const numericVal = Number(valueStr || 0);
                  const calc = calculateGlobalGrade(
                    numericVal,
                    activeSchedule.maxMarks,
                    activeSchedule.passMarks,
                    rec?.isAbsent ?? false,
                    regionProfile.gradingScale
                  );

                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {stu.pinOrRollNo}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{stu.fullName}</td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          aria-label={`Marks for ${stu.fullName}`}
                          min={0}
                          max={activeSchedule.maxMarks}
                          value={valueStr}
                          onChange={(e) =>
                            setDraftMarks((prev) => ({ ...prev, [draftKey]: e.target.value }))
                          }
                          className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-right font-mono text-sm tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {calc.grade} · GP {calc.gradePoint}/{calc.maxGradePoint}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span className={calc.passed ? 'text-emerald-700' : 'text-red-700'}>
                          {calc.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            updateExamMark(activeSchedule.id, stu.id, numericVal, false)
                          }
                          className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Save Mark
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredGradebookStudents.length}
            pageSize={PAGE_SIZE}
            currentPage={gbPage}
            onPageChange={setGbPage}
            itemLabel="students"
          />
        </section>
      )}

      {/* TAB 4B: MULTI-YEAR HISTORICAL TRANSCRIPTS ARCHIVE */}
      {tab === 'TRANSCRIPTS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Year Historical Transcript Archive
              </h2>
              <p className="text-xs text-slate-500">
                Auto-archived during Year-End Rollover in Settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search historical transcripts"
                  value={trSearch}
                  onChange={(e) => setTrSearch(e.target.value)}
                  placeholder="Roll No, Name, or Year..."
                  className="w-52 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() => handleExportTranscripts('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportTranscripts('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                  <th className="px-4 py-3">Academic Year</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">{terminology.unitShort} / {terminology.periodLabel}</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                  <th className="px-4 py-3 text-right">GPA</th>
                  <th className="px-4 py-3">Outcome / Grades</th>
                  <th className="px-4 py-3 text-right">Official Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTranscripts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                      No archived terms yet. Run Year-End Rollover in Settings.
                    </td>
                  </tr>
                ) : (
                  filteredTranscripts.slice(0, 50).map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#167c73] tabular-nums">
                        {t.academicYear}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{t.studentName}</div>
                        <div className="font-mono text-xs text-slate-500">{t.pinOrRollNo}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {deptMap.get(t.departmentId)?.code ?? t.departmentId} · {terminology.periodLabel}{' '}
                        {t.semester}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {t.attendancePct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {t.cgpa.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div
                          className={`font-semibold ${
                            t.outcome === 'DETAINED' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {t.outcome}
                        </div>
                        <div className="text-slate-500 truncate max-w-xs">
                          {t.subjectGrades.map((g) => `${g.subjectCode}:${g.grade}`).join(' · ') ||
                            'Term record archived'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openStudentTranscriptPrint(t.studentId)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Transcript
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: OBE CO-PO ATTAINMENT MATRIX (NBA / NAAC / NIRF) */}
      {tab === 'OBE' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Direct Attainment (80% Weight)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {obeSummary.avgDirect.toFixed(2)} / 3.00
              </p>
              <p className="text-xs text-slate-500">From Internal + Semester-End Exam Scores</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Indirect Attainment (20% Weight)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {obeSummary.avgIndirect.toFixed(2)} / 3.00
              </p>
              <p className="text-xs text-slate-500">From Course Exit Surveys, Rubrics</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">
                Final {regionProfile.accreditationShort} CO Attainment
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#167c73] tabular-nums">
                {obeSummary.avgFinal.toFixed(2)} / 3.00
              </p>
              <p className="text-xs text-slate-500">Subject: CS501 · Database Management Systems</p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {regionProfile.accreditationLabel} · CO–PO Attainment Calculator
                </h2>
                <p className="text-xs text-slate-500">
                  Adjust Direct or Indirect attainment scores (0–3 scale) to simulate {regionProfile.accreditationShort} accreditation audit outputs.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportObe('csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {regionProfile.accreditationShort} CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportObe('xlsx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <tr>
                    <th className="px-3 py-3">CO</th>
                    <th className="px-3 py-3">Outcome Statement</th>
                    {['PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PSO1', 'PSO2'].map((po) => (
                      <th key={po} className="px-2 py-3 text-center font-mono">
                        {po}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-right">Direct (0–3)</th>
                    <th className="px-3 py-3 text-right">Indirect (0–3)</th>
                    <th className="px-3 py-3 text-right">Final</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.obeOutcomes.map((co) => {
                    const calc = calculateObeAttainment(co.directAttainment, co.indirectSurveyAvg);
                    return (
                      <tr key={co.id}>
                        <td className="px-3 py-3 font-mono font-semibold text-slate-900">
                          {co.coCode}
                        </td>
                        <td className="px-3 py-3 text-slate-700 max-w-xs">{co.description}</td>
                        {['PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PSO1', 'PSO2'].map((po) => (
                          <td
                            key={po}
                            className="px-2 py-3 text-center font-mono text-slate-800 tabular-nums"
                          >
                            {co.poMapping[po] ?? '—'}
                          </td>
                        ))}
                        <td className="px-3 py-3 text-right">
                          <input
                            type="number"
                            aria-label={`${co.coCode} direct attainment`}
                            step="0.05"
                            min={0}
                            max={3}
                            value={co.directAttainment}
                            onChange={(e) =>
                              updateObeAttainmentValues(
                                co.id,
                                Number(e.target.value),
                                co.indirectSurveyAvg
                              )
                            }
                            className="w-16 rounded border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <input
                            type="number"
                            aria-label={`${co.coCode} indirect attainment`}
                            step="0.05"
                            min={0}
                            max={3}
                            value={co.indirectSurveyAvg}
                            onChange={(e) =>
                              updateObeAttainmentValues(
                                co.id,
                                co.directAttainment,
                                Number(e.target.value)
                              )
                            }
                            className="w-16 rounded border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {calc.finalAttainment.toFixed(2)}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              calc.finalAttainment >= 2.2
                                ? 'text-emerald-700'
                                : calc.finalAttainment >= 1.5
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {calc.levelLabel}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: ONLINE MCQ EXAMINATION MODULE */}
      {tab === 'ONLINE_EXAM' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                CS501 Internal MCQ Assessment (Auto-Graded CO-Tagged)
              </h2>
              <p className="text-xs text-slate-500">
                Each question maps to a {regionProfile.accreditationShort} Course Outcome (CO1–CO3) for direct attainment computation.
              </p>
            </div>
            {mcqSubmitted && (
              <div className="font-mono text-sm font-semibold text-[#167c73] tabular-nums">
                Score: {mcqScore} / {state.onlineQuestions.length}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {state.onlineQuestions.map((q, idx) => (
              <fieldset key={q.id} className="rounded-lg border border-slate-200 p-4">
                <legend className="text-sm font-medium text-slate-900 px-1">
                  Q{idx + 1}. {q.prompt}{' '}
                  <span className="font-mono text-xs text-slate-500">({q.coCode})</span>
                </legend>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = mcqAnswers[q.id] === optIdx;
                    const isRight = mcqSubmitted && optIdx === q.correctIndex;
                    const isWrongSelected = mcqSubmitted && selected && optIdx !== q.correctIndex;
                    return (
                      <label
                        key={opt}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                          isRight
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : isWrongSelected
                              ? 'border-red-600 bg-red-50 text-red-900'
                              : selected
                                ? 'border-[#167c73] bg-[#edf7f6]/70 text-slate-900'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={selected}
                          disabled={mcqSubmitted}
                          onChange={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {!mcqSubmitted ? (
              <button
                type="button"
                onClick={() => setMcqSubmitted(true)}
                className="rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Submit Test
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMcqAnswers({});
                  setMcqSubmitted(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Reset Attempt
              </button>
            )}
          </div>
        </section>
      )}

      {/* TAB: BACKLOGS / RE-EXAM & RECHECK */}
      {tab === 'BACKLOGS' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Re-Exam / Backlog Form</h2>
                <p className="text-xs text-slate-500">
                  Register subjects for supplementary or re-exam and track clearance.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <BulkImportButton
                  buttonLabel="Import Backlogs"
                  title="Bulk Import Backlog / Supplementary Registrations"
                  description="Upload Excel (.xlsx) or CSV mapping student Roll Numbers to Subject Codes."
                  templateBaseName={`${activeTenant.shortCode}_Backlogs`}
                  sheetName="Backlogs"
                  columns={[
                    { key: 'rollNo', label: 'Roll No', aliases: ['PIN', 'StudentId', 'RollNumber'], required: true, example: state.students[0]?.pinOrRollNo ?? '23001-CM-001' },
                    { key: 'subjectCode', label: 'Subject Code', aliases: ['Code', 'Subject'], required: true, example: state.subjects[0]?.code ?? 'CS301' },
                    { key: 'examName', label: 'Exam Name', aliases: ['Exam'], example: 'Supplementary Exam 2026' },
                    { key: 'feePaid', label: 'Fee Paid', aliases: ['Paid'], example: 'NO' },
                  ]}
                  validateRow={(r) => {
                    const stu = state.students.find((s) => s.pinOrRollNo.toLowerCase() === r.rollNo.toLowerCase());
                    if (!stu) return { ok: false, error: `Unknown Roll No "${r.rollNo}".` };
                    const sub = state.subjects.find((s) => s.code.toLowerCase() === r.subjectCode.toLowerCase());
                    if (!sub) return { ok: false, error: `Unknown Subject Code "${r.subjectCode}".` };
                    return { ok: true, value: { studentId: stu.id, subjectId: sub.id, examName: r.examName || 'Supplementary Exam', feePaid: /^(yes|true|paid|1)$/i.test(r.feePaid) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addBacklogRegistration(row)); return rows.length; }}
                />
                <button
                  type="button"
                  onClick={() => handleExportBacklogs('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportBacklogs('xlsx')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetStu = scopedStudentId ?? blStudentId;
                if (!targetStu || !blSubjectId) return;
                addBacklogRegistration({
                  studentId: targetStu,
                  subjectId: blSubjectId,
                  examName: blExamName.trim() || 'Supplementary Exam',
                  feePaid: false,
                });
              }}
              className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
            >
              {!isStudentPortal && (
                <select
                  aria-label="Backlog student"
                  value={blStudentId}
                  onChange={(e) => setBlStudentId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs max-w-[180px]"
                >
                  {state.students.slice(0, 60).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.pinOrRollNo} — {s.fullName}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Backlog subject"
                value={blSubjectId}
                onChange={(e) => setBlSubjectId(e.target.value)}
                className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Re-exam name"
                value={blExamName}
                onChange={(e) => setBlExamName(e.target.value)}
                placeholder="Exam session"
                className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Apply Re-Exam
              </button>
            </form>
            <div className="divide-y divide-slate-200">
              {state.backlogRegistrations
                .filter((b) => !scopedStudentId || b.studentId === scopedStudentId)
                .map((b) => {
                  const stu = studentMap.get(b.studentId);
                  const sub = subjectMap.get(b.subjectId);
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {stu?.fullName ?? b.studentId} · {sub?.code} ({sub?.name})
                        </div>
                        <div className="text-slate-500">
                          {b.examName} · Fee: {b.feePaid ? 'Paid' : 'Unpaid'} ·{' '}
                          <span
                            className={`font-semibold ${
                              b.status === 'CLEARED'
                                ? 'text-emerald-700'
                                : b.status === 'APPROVED'
                                  ? 'text-[#167c73]'
                                  : 'text-amber-700'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                      </div>
                      {rolePermissions.canManageExams && b.status !== 'CLEARED' && (
                        <div className="inline-flex items-center gap-1.5">
                          {!b.feePaid && (
                            <button
                              type="button"
                              onClick={() => updateBacklogStatus(b.id, b.status, true)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Mark Paid
                            </button>
                          )}
                          {b.status === 'APPLIED' && (
                            <button
                              type="button"
                              onClick={() => updateBacklogStatus(b.id, 'APPROVED', true)}
                              className="rounded-md bg-[#167c73] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#11635b]"
                            >
                              Approve
                            </button>
                          )}
                          {b.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => updateBacklogStatus(b.id, 'CLEARED', true)}
                              className="rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800"
                            >
                              Cleared
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Paper Recheck / Exam Report
                </h2>
                <p className="text-xs text-slate-500">
                  Log paper recheck requests or exam hall reports and record final marks.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleExportRechecks('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRechecks('xlsx')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetStu = scopedStudentId ?? rcStudentId;
                if (!targetStu || !rcSubjectId || !rcNotes.trim()) return;
                addExamRecheck({
                  studentId: targetStu,
                  subjectId: rcSubjectId,
                  kind: isStudentPortal ? 'RECHECK' : rcKind,
                  oldMarks: Math.max(0, Number(rcOldMarks) || 0),
                  notes: rcNotes.trim(),
                });
                setRcNotes('');
              }}
              className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3 sm:grid-cols-12"
            >
              {!isStudentPortal && (
                <select
                  aria-label="Recheck student"
                  value={rcStudentId}
                  onChange={(e) => setRcStudentId(e.target.value)}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {state.students.slice(0, 60).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.pinOrRollNo} — {s.fullName}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Recheck subject"
                value={rcSubjectId}
                onChange={(e) => setRcSubjectId(e.target.value)}
                className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
              {!isStudentPortal && (
                <select
                  aria-label="Case type"
                  value={rcKind}
                  onChange={(e) => setRcKind(e.target.value as 'RECHECK' | 'MALPRACTICE')}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="RECHECK">Paper Recheck</option>
                  <option value="MALPRACTICE">Exam Report (Unfair Means)</option>
                </select>
              )}
              <input
                type="number"
                min={0}
                max={100}
                aria-label="Current marks"
                value={rcOldMarks}
                onChange={(e) => setRcOldMarks(e.target.value)}
                placeholder="Marks"
                className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                aria-label="Recheck reason"
                value={rcNotes}
                onChange={(e) => setRcNotes(e.target.value)}
                placeholder="Short note (e.g., Recount Q3 marks) *"
                className="sm:col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-3 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                Save Request
              </button>
            </form>
            <div className="divide-y divide-slate-200">
              {state.examRechecks
                .filter((r) => !scopedStudentId || r.studentId === scopedStudentId)
                .map((r) => {
                  const stu = studentMap.get(r.studentId);
                  const sub = subjectMap.get(r.subjectId);
                  const draftVal = rcNewMarksDraft[r.id] ?? String(r.newMarks ?? r.oldMarks);
                  return (
                    <div key={r.id} className="px-5 py-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {r.kind === 'MALPRACTICE' ? 'Exam Report' : 'Recheck'} ·{' '}
                          {stu?.fullName ?? r.studentId} ({sub?.code})
                        </span>
                        <span
                          className={`font-semibold ${
                            r.status === 'DONE' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {r.status === 'DONE'
                            ? `Done (${r.oldMarks} -> ${r.newMarks ?? r.oldMarks})`
                            : `Open (${r.oldMarks} marks)`}
                        </span>
                      </div>
                      <p className="text-slate-600">{r.notes}</p>
                      {rolePermissions.canManageExams && r.status === 'OPEN' && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`Updated marks for ${stu?.fullName}`}
                            value={draftVal}
                            onChange={(e) =>
                              setRcNewMarksDraft((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              resolveExamRecheck(r.id, Math.max(0, Number(draftVal) || 0))
                            }
                            className="rounded-md bg-[#167c73] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#11635b]"
                          >
                            Save Final Marks
                          </button>
                        </div>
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
