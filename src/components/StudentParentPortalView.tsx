import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Bus,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Printer,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useErp } from '../state/ErpContext';
import {
  buildAttendanceSummaryMap,
  evaluateAllHallTickets,
} from '../utils/erpEngine';
import { calculateGlobalGrade } from '../utils/globalLocale';
import { PersonAvatar } from './PersonAvatar';
import { SimulatedOnlinePayModal } from './SimulatedOnlinePayModal';

export const StudentParentPortalView: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    formatMoney,
    activeStudentId,
    setActiveStudentId,
    setPrintableDoc,
    requestHostelGatePass,
  } = useErp();

  const [portalTab, setPortalTab] = useState<
    'FEES' | 'RECEIPTS' | 'MARKS' | 'TRANSCRIPTS' | 'CAMPUS' | 'NOTICES'
  >('FEES');
  const [outLeaveDate, setOutLeaveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [outReturnDate, setOutReturnDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [outReason, setOutReason] = useState('');
  const [onlinePayDueId, setOnlinePayDueId] = useState<string | null>(null);

  const student = useMemo(
    () => state.students.find((s) => s.id === activeStudentId) ?? state.students[0] ?? null,
    [state.students, activeStudentId]
  );

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const subjectMap = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );

  const activeExam = state.exams[0];

  const studentEligibility = useMemo(() => {
    if (!student) return null;
    const rows = evaluateAllHallTickets([student], state.attendanceRecords, state.feeDues, {
      minAttendancePct: activeExam?.minAttendancePct ?? 75,
      requireFeeClearance: activeExam?.requireFeeClearance ?? true,
      formatAmount: formatMoney,
    });
    return rows[0]?.eligibility ?? null;
  }, [student, state.attendanceRecords, state.feeDues, activeExam, formatMoney]);

  const attendanceSummary = useMemo(() => {
    if (!student) return null;
    const map = buildAttendanceSummaryMap(state.attendanceRecords, activeExam?.minAttendancePct ?? 75);
    return map.get(student.id) ?? null;
  }, [student, state.attendanceRecords, activeExam]);

  const personalDues = useMemo(
    () => (student ? state.feeDues.filter((d) => d.studentId === student.id) : []),
    [student, state.feeDues]
  );

  const personalPayments = useMemo(
    () => (student ? state.feePayments.filter((p) => p.studentId === student.id) : []),
    [student, state.feePayments]
  );

  const personalRefunds = useMemo(
    () => (student ? state.feeRefunds.filter((r) => r.studentId === student.id) : []),
    [student, state.feeRefunds]
  );

  const personalMarks = useMemo(() => {
    if (!student) return [];
    const schMap = new Map(state.examSchedules.map((s) => [s.id, s]));
    return state.examMarks
      .filter((m) => m.studentId === student.id)
      .map((m) => {
        const sch = schMap.get(m.examScheduleId);
        const sub = sch ? subjectMap.get(sch.subjectId) : undefined;
        const calc = calculateGlobalGrade(
          m.marksObtained,
          sch?.maxMarks ?? 100,
          sch?.passMarks ?? 40,
          m.isAbsent,
          regionProfile.gradingScale
        );
        return {
          id: m.id,
          subjectCode: sub?.code ?? sch?.subjectId ?? 'SUB',
          subjectName: sub?.name ?? 'Assessment',
          marksObtained: m.marksObtained,
          maxMarks: sch?.maxMarks ?? 100,
          isAbsent: m.isAbsent,
          grade: calc.grade,
          passed: calc.passed,
        };
      });
  }, [student, state.examMarks, state.examSchedules, subjectMap, regionProfile.gradingScale]);

  const personalTranscripts = useMemo(
    () => (student ? state.transcriptArchive.filter((t) => t.studentId === student.id) : []),
    [student, state.transcriptArchive]
  );

  const mentor = useMemo(
    () =>
      student?.mentorEmployeeId
        ? state.employees.find((e) => e.id === student.mentorEmployeeId) ?? null
        : null,
    [student, state.employees]
  );

  const myLibraryBooks = useMemo(() => {
    if (!student) return [];
    const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
    return state.libraryBooks
      .filter((b) => b.status === 'ISSUED' && b.issuedToStudentId === student.id)
      .map((b) => {
        const dueMs = b.dueDate ? new Date(b.dueDate).getTime() : todayMs;
        const overdueDays =
          b.dueDate && todayMs > dueMs ? Math.floor((todayMs - dueMs) / 86400000) : 0;
        return { ...b, overdueDays, fine: overdueDays * 5 };
      });
  }, [student, state.libraryBooks]);

  const myHostelRoom = useMemo(
    () =>
      student
        ? state.hostelRooms.find((r) => (r.studentIds ?? []).includes(student.id)) ?? null
        : null,
    [student, state.hostelRooms]
  );

  const myOutPasses = useMemo(
    () => (student ? state.hostelGatePasses.filter((p) => p.studentId === student.id) : []),
    [student, state.hostelGatePasses]
  );

  const myBusRoute = useMemo(
    () =>
      student
        ? state.transportRoutes.find((r) => (r.riderStudentIds ?? []).includes(student.id)) ?? null
        : null,
    [student, state.transportRoutes]
  );

  const myNoDues = useMemo(
    () => (student ? state.noDuesRecords.find((n) => n.studentId === student.id) ?? null : null),
    [student, state.noDuesRecords]
  );

  const upcomingHolidays = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return [...state.holidays]
      .filter((h) => h.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);
  }, [state.holidays]);

  const campusNotices = useMemo(() => {
    if (!student) return [];
    const rollLower = student.pinOrRollNo.toLowerCase();
    const nameLower = student.fullName.toLowerCase();
    return state.notices
      .filter((n) => {
        if (n.category === 'Attendance Alert') {
          const text = `${n.title} ${n.body}`.toLowerCase();
          return text.includes(rollLower) || text.includes(nameLower);
        }
        return (
          n.targetRoles.length === 0 ||
          n.targetRoles.some((r) => /all|student|parent/i.test(r))
        );
      })
      .slice(0, 5);
  }, [state.notices, student]);

  const isParentView = state.activeRole === 'Parent';

  if (!student) {
    return (
      <div className="rounded-xl border border-[#dadde1] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">
          {isParentView ? 'Parent Portal' : 'Student Portal'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          No students are enrolled in {activeTenant.name} yet. Switch to Super Admin or Principal in the sidebar to enroll students first.
        </p>
      </div>
    );
  }

  const totalPendingBalance = personalDues.reduce((sum, d) => {
    const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
    return sum + Math.max(0, net - d.amountPaid - (d.sponsorAmount ?? 0));
  }, 0);

  const openHallTicketPrint = () => {
    if (!studentEligibility || !studentEligibility.eligible) return;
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
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        { label: terminology.unitLabel, value: deptMap.get(student.departmentId)?.name ?? '' },
        {
          label: 'Assigned Exam Hall / Seat',
          value: `${studentEligibility.assignedRoom} · Seat ${studentEligibility.assignedSeat}`,
        },
        {
          label: 'Verified Attendance',
          value: `${studentEligibility.attendancePct.toFixed(1)}% (Eligible)`,
        },
        { label: 'Fee Clearance Status', value: 'CLEARED (Zero Pending Dues)' },
      ],
      scheduleRows: state.examSchedules.map((sch) => ({
        date: sch.examDate,
        session: sch.session,
        code: subjectMap.get(sch.subjectId)?.code ?? '',
        subject: subjectMap.get(sch.subjectId)?.name ?? '',
        room: studentEligibility.assignedRoom,
      })),
      footerNote:
        'Candidate must produce Student ID Card along with this Hall Ticket 20 minutes prior to commencement.',
      barcodeValue: `HT-${student.pinOrRollNo}`,
    });
  };

  const openReceiptPrint = (paymentId: string) => {
    const pay = personalPayments.find((p) => p.id === paymentId);
    if (!pay) return;
    const due = personalDues.find((d) => d.id === pay.studentFeeDueId);
    setPrintableDoc({
      kind: 'FEE_RECEIPT',
      title: 'OFFICIAL FEE PAYMENT RECEIPT',
      subtitle: `${activeTenant.name} · Accounts Office`,
      serialNo: pay.receiptNo,
      issuedDate: pay.paidAt.slice(0, 10),
      fields: [
        { label: 'Student Name', value: student.fullName },
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        { label: 'Fee Head', value: due?.categoryName ?? 'Tuition / Academic Fee' },
        { label: 'Amount Paid', value: formatMoney(pay.amountPaid) },
        { label: 'Payment Mode', value: `${pay.paymentMode} (${pay.referenceId ?? 'Counter'})` },
        { label: 'Status', value: pay.isReverted ? 'REVERTED' : 'VALID / SETTLED' },
      ],
      footerNote: `Student/Parent self-service copy (${regionProfile.currencyCode}).`,
      barcodeValue: pay.receiptNo,
    });
  };

  const openRefundPrint = (refundId: string) => {
    const ref = personalRefunds.find((r) => r.id === refundId);
    if (!ref) return;
    setPrintableDoc({
      kind: 'FEE_RECEIPT',
      title: 'OFFICIAL FEE REFUND / CREDIT-NOTE VOUCHER',
      subtitle: `${activeTenant.name} · Accounts Office`,
      serialNo: ref.voucherNo,
      issuedDate: ref.refundedAt.slice(0, 10),
      fields: [
        { label: 'Student Name', value: student.fullName },
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        { label: 'Original Fee Head', value: ref.categoryName },
        { label: 'Refund Amount Credited', value: formatMoney(ref.amount) },
        { label: 'Refund Mode / Ref', value: `${ref.refundMode} (${ref.referenceNo})` },
        { label: 'Reason / Remarks', value: ref.reason },
      ],
      footerNote: `Student/Parent self-service credit-note copy (${regionProfile.currencyCode}).`,
      barcodeValue: ref.voucherNo,
    });
  };

  const openMultiYearTranscript = () => {
    const termLines = personalTranscripts.map((t) => ({
      date: t.academicYear,
      session: `${terminology.periodLabel} ${t.semester}`,
      code: t.outcome,
      subject:
        t.subjectGrades.map((sg) => `${sg.subjectCode}: ${sg.grade} (${sg.totalMarks})`).join(', ') ||
        `Attendance ${t.attendancePct.toFixed(1)}%`,
      room: `GPA ${t.cgpa.toFixed(2)}`,
    }));

    setPrintableDoc({
      kind: 'CERTIFICATE',
      title: 'OFFICIAL MULTI-YEAR ACADEMIC TRANSCRIPT',
      subtitle: `${activeTenant.name} · ${activeTenant.affiliation}`,
      serialNo: `TR-${activeTenant.shortCode}-${student.pinOrRollNo}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: student.photoUrl,
      photoName: student.fullName,
      fields: [
        { label: 'Student Name', value: student.fullName },
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        { label: regionProfile.studentIdLabel, value: student.apaarId },
        { label: terminology.unitLabel, value: deptMap.get(student.departmentId)?.name ?? '' },
        {
          label: `Current ${terminology.periodLabel} / Status`,
          value: `${terminology.periodLabel} ${student.semester} · ${student.status}`,
        },
        { label: 'Cumulative CGPA', value: student.cgpa.toFixed(2) },
      ],
      scheduleRows: termLines,
      footerNote:
        'Consolidated official academic record generated from ClassTurn ERP Multi-Year Transcript Archive.',
      barcodeValue: `TR-${student.pinOrRollNo}`,
    });
  };

  const openBusPassPrint = () => {
    if (!myBusRoute) return;
    const stopName = myBusRoute.riderStops?.[student.id] ?? 'Main Campus Stop';
    setPrintableDoc({
      kind: 'BUS_PASS',
      title: 'STUDENT BUS PASS',
      subtitle: `${activeTenant.name} · Transport Office`,
      serialNo: `BP-${student.pinOrRollNo}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: student.photoUrl,
      photoName: student.fullName,
      fields: [
        { label: 'Student Name', value: student.fullName },
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        { label: 'Bus Route', value: myBusRoute.routeName },
        { label: 'Bus Number', value: myBusRoute.vehicleNo },
        { label: 'Boarding Stop', value: stopName },
        { label: 'Driver Contact', value: `${myBusRoute.driverName} (${myBusRoute.driverPhone})` },
      ],
      footerNote: 'Show this pass when boarding the campus bus.',
      barcodeValue: `BP-${student.pinOrRollNo}`,
    });
  };

  const openOutPassPrint = (passId: string) => {
    const pass = myOutPasses.find((p) => p.id === passId);
    if (!pass) return;
    setPrintableDoc({
      kind: 'GATE_PASS',
      title: 'HOSTEL OUT PASS',
      subtitle: `${activeTenant.name} · Hostel Office`,
      serialNo: `OP-${pass.id.slice(-6).toUpperCase()}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: student.photoUrl,
      photoName: student.fullName,
      fields: [
        { label: 'Student Name', value: student.fullName },
        { label: terminology.rollNoLabel, value: student.pinOrRollNo },
        {
          label: 'Hostel Room',
          value: myHostelRoom
            ? `${myHostelRoom.blockName} · Room ${myHostelRoom.roomNo}`
            : 'Hostel',
        },
        { label: 'Leave Date', value: pass.outDate },
        { label: 'Return Date', value: pass.returnDate },
        { label: 'Reason', value: pass.reason },
        { label: 'Status', value: pass.status },
      ],
      footerNote: 'Show this approved pass at the main campus gate when leaving and returning.',
      barcodeValue: `OP-${pass.id.slice(-6).toUpperCase()}`,
    });
  };

  const handleRequestOutPass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!myHostelRoom || !outReason.trim()) return;
    requestHostelGatePass({
      studentId: student.id,
      roomNo: myHostelRoom.roomNo,
      outDate: outLeaveDate,
      returnDate: outReturnDate,
      reason: outReason.trim(),
    });
    setOutReason('');
  };

  return (
    <div className="space-y-6">
      {/* Private Student Portal Header */}
      <div className="rounded-xl border border-[#b7dcd8] bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <PersonAvatar
              name={student.fullName}
              photoUrl={student.photoUrl}
              roleHint="Student"
              gender={student.gender}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#167c73]">
                {isParentView
                  ? `Parent Portal · Guardian: ${student.guardianName} (${student.guardianPhone})`
                  : 'Student Portal · Personal Record Only'}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 truncate">
                {student.fullName}
              </h1>
              <p className="mt-1 text-xs text-slate-600 font-mono">
                {student.pinOrRollNo} · {deptMap.get(student.departmentId)?.name ?? student.departmentId} ·{' '}
                {terminology.periodLabel} {student.semester} · Guardian: {student.guardianName} (
                {student.guardianPhone})
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:items-end">
            <label htmlFor="portal-student-switch" className="text-[11px] font-medium text-slate-500">
              {isParentView ? 'Select Ward Record' : 'Preview Student Account'}
            </label>
            <select
              id="portal-student-switch"
              value={student.id}
              onChange={(e) => setActiveStudentId(e.target.value)}
              className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#167c73] focus:outline-none"
            >
              {state.students.slice(0, 60).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.pinOrRollNo} — {s.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Personal KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Personal Attendance</span>
            <UserCheck className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              (attendanceSummary?.percentage ?? 100) < 75 ? 'text-red-700' : 'text-[#167c73]'
            }`}
          >
            {(attendanceSummary?.percentage ?? 100).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {attendanceSummary
              ? `${attendanceSummary.attendedClasses}/${attendanceSummary.totalClasses} classes attended`
              : 'No classes recorded yet'}
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending Fee Balance</span>
            <Wallet className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              totalPendingBalance > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatMoney(totalPendingBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {personalPayments.length} receipt(s) · {personalRefunds.length} credit note(s)
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Hall Ticket Status</span>
            {studentEligibility?.eligible ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
            )}
          </div>
          <p
            className={`mt-1 font-mono text-xl font-semibold ${
              studentEligibility?.eligible ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {studentEligibility?.eligible ? 'ELIGIBLE' : 'HELD'}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {studentEligibility?.eligible
              ? `${studentEligibility.assignedRoom} · ${studentEligibility.assignedSeat}`
              : studentEligibility?.holdReasons.join(' · ') ?? 'Pending check'}
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>CGPA</span>
            <Award className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {student.cgpa.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {personalTranscripts.length} archived term(s) on record
          </p>
        </div>
      </div>

      {/* Dedicated Single-Operation Tabs for Student / Parent Portal */}
      <div
        role="tablist"
        aria-label="Student portal sections"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
      >
        {(
          [
            ['FEES', `Fees (${personalDues.length})`],
            ['RECEIPTS', `Receipts (${personalPayments.length + personalRefunds.length})`],
            ['MARKS', `Marks (${personalMarks.length})`],
            ['TRANSCRIPTS', `Transcripts (${personalTranscripts.length})`],
            ['CAMPUS', 'My Campus'],
            ['NOTICES', `Notices (${campusNotices.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={portalTab === key}
            onClick={() => setPortalTab(key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              portalTab === key
                ? 'bg-white text-[#167c73] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: MY FEE LEDGER */}
      {portalTab === 'FEES' && (
        <section className="rounded-xl border border-[#dadde1] bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">My Fee Ledger</h2>
            <p className="text-xs text-slate-500">
              Only transactions belonging to {student.pinOrRollNo} are visible in this portal.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Fee Head</th>
                  <th className="px-4 py-2.5 text-right">Net Due</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Your Balance</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {personalDues.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No fee dues billed for this student yet.
                    </td>
                  </tr>
                ) : (
                  personalDues.map((d) => {
                    const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
                    const sponsorShare = d.sponsorAmount ?? 0;
                    const bal = Math.max(0, net - d.amountPaid - sponsorShare);
                    return (
                      <tr key={d.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900">{d.categoryName}</div>
                          {sponsorShare > 0 && (
                            <div className="text-[11px] font-medium text-[#167c73]">
                              Grant / Sponsor Share: {formatMoney(sponsorShare)} (Hall Ticket Protected)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {formatMoney(net)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                          {formatMoney(d.amountPaid)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-red-700 tabular-nums">
                          {formatMoney(bal)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">{d.status}</td>
                        <td className="px-4 py-2.5 text-right">
                          {bal > 0 ? (
                            <button
                              type="button"
                              onClick={() => setOnlinePayDueId(d.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                            >
                              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                              Pay Online
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700">Cleared</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {(() => {
            const activePayDue = onlinePayDueId
              ? personalDues.find((d) => d.id === onlinePayDueId) ?? null
              : null;
            if (!activePayDue) return null;
            const net = Math.max(
              0,
              activePayDue.amountDue - activePayDue.concessionAmount + activePayDue.fineAmount
            );
            const bal = Math.max(
              0,
              net - activePayDue.amountPaid - (activePayDue.sponsorAmount ?? 0)
            );
            return (
              <SimulatedOnlinePayModal
                dueId={activePayDue.id}
                studentName={student.fullName}
                categoryName={activePayDue.categoryName}
                amount={bal}
                onClose={() => setOnlinePayDueId(null)}
              />
            );
          })()}
        </section>
      )}

      {/* TAB 2: RECEIPTS & CREDIT NOTES */}
      {portalTab === 'RECEIPTS' && (
        <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Receipts</h2>
            <p className="text-xs text-slate-500">
              Download official fee payment receipts and refund credit notes.
            </p>
          </div>
          {personalPayments.length === 0 && personalRefunds.length === 0 ? (
            <p className="text-xs text-slate-500">No payment receipts or credit notes issued yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {personalPayments.map((pay) => (
                <button
                  key={pay.id}
                  type="button"
                  onClick={() => openReceiptPrint(pay.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                  {pay.receiptNo} · {formatMoney(pay.amountPaid)}
                </button>
              ))}
              {personalRefunds.map((ref) => (
                <button
                  key={ref.id}
                  type="button"
                  onClick={() => openRefundPrint(ref.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50/60 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50"
                >
                  <Printer className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  {ref.voucherNo} · Refund {formatMoney(ref.amount)}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: HALL TICKET & MARKS */}
      {portalTab === 'MARKS' && (
        <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Exam Marks</h2>
            {studentEligibility?.eligible && (
              <button
                type="button"
                onClick={openHallTicketPrint}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Hall Ticket
              </button>
            )}
          </div>
          {personalMarks.length === 0 ? (
            <p className="text-xs text-slate-500">No current-term marks published yet.</p>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {personalMarks.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-[#167c73] mr-1.5">
                      {m.subjectCode}
                    </span>
                    <span className="text-slate-800">{m.subjectName}</span>
                  </div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {m.isAbsent ? 'AB' : `${m.marksObtained}/${m.maxMarks}`} · {m.grade}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: MULTI-YEAR TRANSCRIPTS */}
      {portalTab === 'TRANSCRIPTS' && (
        <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Year Transcript Archive
              </h2>
            </div>
            {personalTranscripts.length > 0 && (
              <button
                type="button"
                onClick={openMultiYearTranscript}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-3 w-3" aria-hidden="true" />
                Print Transcript
              </button>
            )}
          </div>
          {personalTranscripts.length === 0 ? (
            <p className="text-xs text-slate-500">
              Completed academic terms automatically archive here when the institute runs Year-End Rollover.
            </p>
          ) : (
            <div className="space-y-2">
              {personalTranscripts.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between font-mono font-semibold text-slate-900">
                    <span>
                      AY {t.academicYear} · {terminology.periodLabel} {t.semester}
                    </span>
                    <span className="text-[#167c73]">
                      GPA {t.cgpa.toFixed(2)} · {t.outcome}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Attendance {t.attendancePct.toFixed(1)}% ·{' '}
                    {t.subjectGrades.map((s) => `${s.subjectCode} (${s.grade})`).join(', ') ||
                      'Term archived'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: MY CAMPUS */}
      {portalTab === 'CAMPUS' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Faculty Mentor */}
          <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Faculty Mentor</h2>
            </div>
            {mentor ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                <p className="font-semibold text-slate-900">{mentor.fullName}</p>
                <p className="text-slate-600">
                  {mentor.designation} · {deptMap.get(mentor.departmentId)?.name ?? mentor.departmentId}
                </p>
                <p className="font-mono text-slate-600">{mentor.email}</p>
                {mentor.phone && <p className="font-mono text-slate-600">{mentor.phone}</p>}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No faculty mentor assigned yet.</p>
            )}
          </section>

          {/* My Library Books */}
          <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                My Library Books ({myLibraryBooks.length})
              </h2>
            </div>
            {myLibraryBooks.length === 0 ? (
              <p className="text-xs text-slate-500">No library books issued right now.</p>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
                {myLibraryBooks.map((book) => (
                  <div key={book.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{book.title}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {book.barcode} · Due {book.dueDate ?? '—'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      {book.fine > 0 ? (
                        <span className="font-semibold text-red-700">
                          Fine {formatMoney(book.fine)} ({book.overdueDays}d late)
                        </span>
                      ) : (
                        <span className="font-medium text-emerald-700">On Time</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* My Hostel Room and Out Pass */}
          <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Hostel Room / Out Pass</h2>
            </div>
            {myHostelRoom ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    {myHostelRoom.blockName} · Room {myHostelRoom.roomNo}
                  </p>
                  <p className="text-slate-600">
                    Warden: {myHostelRoom.wardenName} · Monthly Mess Fee:{' '}
                    <span className="font-mono tabular-nums">
                      {formatMoney(myHostelRoom.monthlyMessFee)}
                    </span>
                  </p>
                </div>

                {!isParentView && (
                  <form
                    onSubmit={handleRequestOutPass}
                    className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-slate-800">Request Out Pass</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="portal-out-leave"
                          className="block text-[11px] text-slate-500"
                        >
                          Leave Date
                        </label>
                        <input
                          id="portal-out-leave"
                          type="date"
                          value={outLeaveDate}
                          onChange={(e) => setOutLeaveDate(e.target.value)}
                          required
                          className="mt-0.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="portal-out-return"
                          className="block text-[11px] text-slate-500"
                        >
                          Return Date
                        </label>
                        <input
                          id="portal-out-return"
                          type="date"
                          value={outReturnDate}
                          onChange={(e) => setOutReturnDate(e.target.value)}
                          required
                          className="mt-0.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={outReason}
                        onChange={(e) => setOutReason(e.target.value)}
                        placeholder="Reason (e.g. Going home for weekend)"
                        required
                        className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                      >
                        Send Request
                      </button>
                    </div>
                  </form>
                )}

                {myOutPasses.length > 0 && (
                  <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
                    {myOutPasses.map((pass) => (
                      <div key={pass.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className="font-mono text-slate-800 tabular-nums">
                            {pass.outDate} to {pass.returnDate}
                          </p>
                          <p className="text-slate-600 truncate">{pass.reason}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-semibold ${
                              pass.status === 'APPROVED' || pass.status === 'OUT'
                                ? 'text-emerald-700'
                                : pass.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : 'text-slate-700'
                            }`}
                          >
                            {pass.status}
                          </span>
                          {(pass.status === 'APPROVED' || pass.status === 'OUT') && (
                            <button
                              type="button"
                              onClick={() => openOutPassPrint(pass.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                            >
                              <Printer className="h-3 w-3 text-[#167c73]" aria-hidden="true" />
                              Print Pass
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500">Day scholar (no hostel room assigned).</p>
            )}
          </section>

          {/* My Bus Route and No Dues */}
          <div className="space-y-4">
            <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">My Bus Route</h2>
                </div>
                {myBusRoute && (
                  <button
                    type="button"
                    onClick={openBusPassPrint}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Printer className="h-3 w-3 text-[#167c73]" aria-hidden="true" />
                    Print Bus Pass
                  </button>
                )}
              </div>
              {myBusRoute ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    {myBusRoute.routeName} ({myBusRoute.vehicleNo})
                  </p>
                  <p className="text-slate-600">
                    Stop: {myBusRoute.riderStops?.[student.id] ?? 'Main Campus Stop'}
                  </p>
                  <p className="text-slate-600">
                    Driver: {myBusRoute.driverName} ·{' '}
                    <span className="font-mono">{myBusRoute.driverPhone}</span>
                  </p>
                  <p className="text-slate-600">
                    Route Stops: {myBusRoute.stops.join(' · ')}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No campus bus route assigned.</p>
              )}
            </section>

            <section className="rounded-xl border border-[#dadde1] bg-white p-5 space-y-2.5">
              <h2 className="text-base font-semibold text-slate-900">No Dues Check</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-xs">
                {(
                  [
                    ['Library', myNoDues ? myNoDues.libraryOk : myLibraryBooks.length === 0],
                    ['Hostel', myNoDues ? myNoDues.hostelOk : !myHostelRoom],
                    ['Accounts', myNoDues ? myNoDues.accountsOk : totalPendingBalance === 0],
                    ['Lab', myNoDues ? myNoDues.labOk : false],
                    ['Sports', myNoDues ? myNoDues.sportsOk : false],
                  ] as const
                ).map(([dept, cleared]) => (
                  <div
                    key={dept}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-center"
                  >
                    <p className="text-[11px] text-slate-500">{dept}</p>
                    <p
                      className={`mt-0.5 font-semibold ${
                        cleared ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {cleared ? 'Clear' : 'Pending'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 6: CAMPUS NOTICES AND HOLIDAYS */}
      {portalTab === 'NOTICES' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-[#dadde1] bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Campus Notices</h2>
            {campusNotices.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No campus notices posted yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-200">
                {campusNotices.map((n) => (
                  <div key={n.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{n.title}</span>
                      <span className="font-mono text-slate-500">{n.publishedAt.slice(0, 10)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {upcomingHolidays.length > 0 && (
            <section className="rounded-xl border border-[#dadde1] bg-white p-5">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">Upcoming Campus Dates</h2>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingHolidays.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <p className="font-mono font-semibold text-[#167c73] tabular-nums">{h.date}</p>
                    <p className="mt-0.5 font-semibold text-slate-900">{h.title}</p>
                    <p className="text-[11px] text-slate-500">{h.kind}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
