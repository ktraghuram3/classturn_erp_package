import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  FileArchive,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { RoomSeatingPlan } from '../../types/erp';
import {
  buildDayWiseExamSessions,
  buildExamCellOutputs,
  buildMasterExamZipBlob,
  buildSessionExcelBuffer,
  getRoomMaxCapacity,
  solveInvigilationDutyMatrix,
  solveSessionRoomSeating,
  swapExamSeats,
} from '../../utils/examCellSolver';

interface Wing3ExamCellProps {
  mode: 'SEATING' | 'INVIGILATION_PRINTS';
}

const BRANCH_CELL_STYLE: Record<string, string> = {
  CSE: 'bg-blue-50 border-blue-200 text-blue-950',
  ECE: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  MECH: 'bg-amber-50 border-amber-200 text-amber-950',
  CIVIL: 'bg-violet-50 border-violet-200 text-violet-950',
  EEE: 'bg-rose-50 border-rose-200 text-rose-950',
};

export const Wing3ExamCell: React.FC<Wing3ExamCellProps> = ({ mode }) => {
  const {
    state,
    activeTenant,
    updateExamRoom,
    addExamRoom,
    removeExamRoom,
    updateInvigilationSettings,
    toggleInvigilationDuty,
    clearInvigilationOverrides,
    saveSeatingSession,
  } = useErp();

  const activeExam = state.exams[0];
  const [includeHeldStudents, setIncludeHeldStudents] = useState(false);

  const sessions = useMemo(
    () =>
      buildDayWiseExamSessions({
        students: state.students,
        departments: state.departments,
        subjects: state.subjects,
        examSchedules: state.examSchedules,
        attendanceRecords: state.attendanceRecords,
        feeDues: state.feeDues,
        minAttendancePct: activeExam?.minAttendancePct ?? 75,
        requireFeeClearance: activeExam?.requireFeeClearance ?? true,
        includeHeldStudents,
        invigilationRatio: state.invigilationRatio,
        invigilationBuffer: state.invigilationBuffer,
      }),
    [
      state.students,
      state.departments,
      state.subjects,
      state.examSchedules,
      state.attendanceRecords,
      state.feeDues,
      activeExam,
      includeHeldStudents,
      state.invigilationRatio,
      state.invigilationBuffer,
    ]
  );

  const [selectedSessionKey, setSelectedSessionKey] = useState(
    sessions[0]?.sessionKey ?? ''
  );

  const activeSession =
    sessions.find((s) => s.sessionKey === selectedSessionKey) ?? sessions[0];

  const invMatrix = useMemo(
    () =>
      solveInvigilationDutyMatrix({
        employees: state.employees,
        employeeLeaves: state.employeeLeaves,
        sessions,
        timetableSlots: state.timetableSlots,
        timetableConfig: state.timetableConfig,
        subjects: state.subjects,
        overrides: state.invigilationOverrides,
      }),
    [
      state.employees,
      state.employeeLeaves,
      sessions,
      state.timetableSlots,
      state.timetableConfig,
      state.subjects,
      state.invigilationOverrides,
    ]
  );

  // Compute or load room seating plans for activeSession
  const computedSeating = useMemo(() => {
    if (!activeSession) {
      return { roomPlans: [] as RoomSeatingPlan[], unallocatedCount: 0, totalCapacity: 0 };
    }
    const saved = state.savedSeatingSessions[activeSession.sessionKey];
    if (saved && saved.includeHeldStudents === includeHeldStudents && saved.rooms.length > 0) {
      const totalCap = state.examRooms
        .filter((r) => r.isActive)
        .reduce((s, r) => s + getRoomMaxCapacity(r), 0);
      const seated = saved.rooms.reduce((s, r) => s + r.occupiedCount, 0);
      return {
        roomPlans: saved.rooms,
        unallocatedCount: Math.max(0, activeSession.totalStudents - seated),
        totalCapacity: totalCap,
      };
    }
    return solveSessionRoomSeating({
      session: activeSession,
      rooms: state.examRooms,
    });
  }, [activeSession, state.savedSeatingSessions, includeHeldStudents, state.examRooms]);

  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const activeRoomPlan =
    computedSeating.roomPlans.find((r) => r.roomId === selectedRoomId) ??
    computedSeating.roomPlans[0];

  // Click-to-Swap Seat State
  const [swapSource, setSwapSource] = useState<{
    roomId: string;
    seatNo: number;
    label: string;
  } | null>(null);

  // Room Master Add Form
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomRows, setNewRoomRows] = useState(5);
  const [newRoomCols, setNewRoomCols] = useState(4);
  const [newRoomBenchSeats, setNewRoomBenchSeats] = useState(2);

  // Seating sub-tab for mode === 'SEATING'
  const [seatingSubTab, setSeatingSubTab] = useState<'PLAN' | 'ROOMS' | 'STRENGTH'>('PLAN');

  // Printout Sub-Tab for mode === 'INVIGILATION_PRINTS'
  const [printTab, setPrintTab] = useState<
    'INVIGILATION' | 'DISPLAY_BOARD' | 'ROOM_LISTS' | 'DUTY_SHEET' | 'BUNDLES' | 'ABSENTEES'
  >('INVIGILATION');
  const [selectedPinRoom, setSelectedPinRoom] = useState<string>('');
  const [zipBusy, setZipBusy] = useState(false);

  const assignedStaffForSession = useMemo(() => {
    if (!activeSession) return [];
    return invMatrix.staffRows
      .filter((r) => r.cells.find((c) => c.sessionKey === activeSession.sessionKey)?.assigned)
      .map((r) => r.employee);
  }, [invMatrix, activeSession]);

  const outputs = useMemo(
    () => buildExamCellOutputs(computedSeating.roomPlans, assignedStaffForSession),
    [computedSeating.roomPlans, assignedStaffForSession]
  );

  const handleRegenerateSeating = () => {
    if (!activeSession) return;
    const fresh = solveSessionRoomSeating({
      session: activeSession,
      rooms: state.examRooms,
    });
    saveSeatingSession({
      sessionKey: activeSession.sessionKey,
      examDate: activeSession.examDate,
      session: activeSession.session,
      includeHeldStudents,
      rooms: fresh.roomPlans,
      generatedAt: new Date().toISOString(),
    });
    setSwapSource(null);
  };

  const handleSeatClick = (roomId: string, seatNo: number, pinOrRollNo?: string) => {
    if (!activeSession) return;
    if (!swapSource) {
      setSwapSource({
        roomId,
        seatNo,
        label: pinOrRollNo ? `#${seatNo} (${pinOrRollNo})` : `#${seatNo} (Vacant)`,
      });
      return;
    }
    if (swapSource.roomId === roomId && swapSource.seatNo === seatNo) {
      setSwapSource(null);
      return;
    }
    const updatedRooms = swapExamSeats(
      computedSeating.roomPlans,
      { roomId: swapSource.roomId, seatNo: swapSource.seatNo },
      { roomId, seatNo }
    );
    saveSeatingSession({
      sessionKey: activeSession.sessionKey,
      examDate: activeSession.examDate,
      session: activeSession.session,
      includeHeldStudents,
      rooms: updatedRooms,
      generatedAt: new Date().toISOString(),
    });
    setSwapSource(null);
  };

  const handleAddRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    addExamRoom({
      name: newRoomName.trim(),
      rows: Math.max(2, Math.min(12, newRoomRows)),
      cols: Math.max(2, Math.min(8, newRoomCols)),
      benchSeats: Math.max(1, Math.min(3, newRoomBenchSeats)),
      perBenchMode: 'auto',
      isActive: true,
    });
    setNewRoomName('');
    setShowAddRoom(false);
  };

  const handleDownloadSessionExcel = () => {
    if (!activeSession) return;
    const buf = buildSessionExcelBuffer({
      instituteName: activeTenant.name,
      examName: activeExam?.name ?? 'Semester Examinations',
      session: activeSession,
      rooms: computedSeating.roomPlans,
      outputs,
    });
    const blob = new Blob([buf as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTenant.shortCode}_ExamSeating_${activeSession.examDate}_${activeSession.session}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadMasterZip = async () => {
    setZipBusy(true);
    try {
      const zipBlob = await buildMasterExamZipBlob({
        instituteName: activeTenant.name,
        examName: activeExam?.name ?? 'Semester Examinations',
        sessions,
        invMatrix,
        rooms: state.examRooms,
        savedSeatingSessions: state.savedSeatingSessions,
      });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeTenant.shortCode}_Master_ExamCell_AllSessions.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setZipBusy(false);
    }
  };

  const totalActiveHallCapacity = useMemo(
    () =>
      state.examRooms
        .filter((r) => r.isActive)
        .reduce((s, r) => s + getRoomMaxCapacity(r), 0),
    [state.examRooms]
  );

  // Shared Session Bar across both SEATING and INVIGILATION_PRINTS modes
  const sessionSelectorBar = (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="exam-cell-session" className="block text-[11px] font-medium text-slate-500">
              Examination Session
            </label>
            <select
              id="exam-cell-session"
              value={activeSession?.sessionKey ?? ''}
              onChange={(e) => {
                setSelectedSessionKey(e.target.value);
                setSwapSource(null);
              }}
              className="mt-0.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
            >
              {sessions.map((s) => (
                <option key={s.sessionKey} value={s.sessionKey}>
                  {s.examDate} ({s.session}) · {s.totalStudents} Candidates · {s.rows.length} Branch(es)
                </option>
              ))}
            </select>
          </div>
          <label className="mt-4 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeHeldStudents}
              onChange={(e) => setIncludeHeldStudents(e.target.checked)}
              className="h-4 w-4 accent-[#167c73]"
            />
            Include Hall-Ticket-Held Students ({state.students.length} total)
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSessionExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Export Session Excel
          </button>
          <button
            type="button"
            disabled={zipBusy}
            onClick={handleDownloadMasterZip}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
            {zipBusy ? 'Packaging ZIP...' : 'One-Click Master ZIP'}
          </button>
        </div>
      </div>
    </section>
  );

  if (mode === 'SEATING') {
    const cellGridMap = new Map(
      (activeRoomPlan?.cells ?? []).map((c) => [`${c.row}|${c.col}|${c.slot}`, c])
    );

    return (
      <div className="space-y-5">
        {sessionSelectorBar}

        {/* KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Session Candidates</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {activeSession?.totalStudents ?? 0}
            </p>
            <p className="text-xs text-slate-500">
              {activeSession?.rows.length ?? 0} branch paper(s) · {activeSession?.timeWindow}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Active Exam Halls</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {computedSeating.roomPlans.length} / {state.examRooms.filter((r) => r.isActive).length}
            </p>
            <p className="text-xs text-slate-500">
              Total hall capacity: <span className="font-mono">{totalActiveHallCapacity}</span> seats
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Allocation Status</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                computedSeating.unallocatedCount === 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {computedSeating.unallocatedCount === 0
                ? '100% Seated'
                : `${computedSeating.unallocatedCount} Unseated`}
            </p>
            <p className="text-xs text-slate-500">Anti-malpractice branch bench interleaving</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Invigilators Required</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#167c73] tabular-nums">
              {activeSession?.invigilatorsNeeded ?? 0}
            </p>
            <p className="text-xs text-slate-500">
              Ratio 1:{state.invigilationRatio} + {state.invigilationBuffer} buffer reliever
            </p>
          </div>
        </div>

        {/* Clean 3-tab switcher for Seating Plan, Exam Rooms, and Session Strength */}
        <div
          role="tablist"
          aria-label="Seating views"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['PLAN', 'Seating Plan'],
              ['ROOMS', `Exam Rooms (${state.examRooms.length})`],
              ['STRENGTH', `Session Strength (${activeSession?.rows.length ?? 0})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={seatingSubTab === key}
              onClick={() => setSeatingSubTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                seatingSubTab === key
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* SUB-TAB 1: VISUAL ANTI-MALPRACTICE ROOM SEATING PLAN */}
        {seatingSubTab === 'PLAN' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                Room Seating Plan
              </h2>
              <p className="text-xs text-slate-500">
                Left and right bench slots interleave distinct branches automatically. Click any two desks to swap students live.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Select exam room seating preview"
                value={activeRoomPlan?.roomId ?? ''}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                {computedSeating.roomPlans.map((r) => (
                  <option key={r.roomId} value={r.roomId}>
                    {r.roomName} ({r.occupiedCount}/{r.capacity} · {r.perBench}/bench)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRegenerateSeating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#11635b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d4f49] whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Seating
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Plan
              </button>
            </div>
          </div>

          {swapSource && (
            <div className="flex items-center justify-between border-b border-[#b7dcd8] bg-[#edf7f6] px-5 py-2.5 text-xs text-[#0d4f49]">
              <span className="inline-flex items-center gap-2 font-medium">
                <ArrowLeftRight className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                Seat Swap Active: Selected {swapSource.label}. Click any other desk to swap seats.
              </span>
              <button
                type="button"
                onClick={() => setSwapSource(null)}
                className="font-semibold text-[#167c73] hover:underline"
              >
                Cancel Swap
              </button>
            </div>
          )}

          {activeRoomPlan ? (
            <div className="p-5 overflow-x-auto">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="font-semibold text-slate-900">
                  {activeRoomPlan.roomName} · {activeRoomPlan.rows} Rows × {activeRoomPlan.cols}{' '}
                  Columns · {activeRoomPlan.perBench} Student(s)/Bench ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeRoomPlan.occupiedCount}/{activeRoomPlan.capacity} Occupied
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="font-medium text-blue-800">CSE (Blue)</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-medium text-emerald-800">ECE (Green)</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-medium text-amber-800">MECH (Amber)</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-medium text-violet-800">CIVIL (Violet)</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-medium text-rose-800">EEE (Rose)</span>
                </div>
              </div>

              <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-center text-[11px] font-semibold tracking-wider text-slate-500">
                BLACKBOARD / INVIGILATOR DESK (FRONT OF EXAM HALL)
              </div>

              <table className="w-full border-separate border-spacing-2 text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="w-12 px-1 text-[11px] font-medium">Row</th>
                    {Array.from({ length: activeRoomPlan.cols }, (_, colIdx) => (
                      <th key={colIdx} className="px-1 text-center text-[11px] font-medium">
                        Bench Column {colIdx + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: activeRoomPlan.rows }, (_, rowIdx) => (
                    <tr key={rowIdx}>
                      <td className="px-1 font-mono text-[11px] font-semibold text-slate-500">
                        R{rowIdx + 1}
                      </td>
                      {Array.from({ length: activeRoomPlan.cols }, (_, colIdx) => (
                        <td key={colIdx} className="align-top">
                          <div
                            className={`grid gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-1.5 ${
                              activeRoomPlan.perBench === 2 ? 'grid-cols-2' : 'grid-cols-1'
                            }`}
                          >
                            {Array.from({ length: activeRoomPlan.perBench }, (_, slotIdx) => {
                              const cell = cellGridMap.get(`${rowIdx}|${colIdx}|${slotIdx}`);
                              if (!cell) return null;
                              const isSelected =
                                swapSource?.roomId === activeRoomPlan.roomId &&
                                swapSource?.seatNo === cell.seatNo;
                              const branchCls = cell.departmentCode
                                ? BRANCH_CELL_STYLE[cell.departmentCode] ??
                                  'bg-white border-slate-200 text-slate-900'
                                : 'bg-white border-dashed border-slate-300 text-slate-400';

                              return (
                                <button
                                  key={slotIdx}
                                  type="button"
                                  aria-label={`Seat #${cell.seatNo} ${cell.pinOrRollNo ?? 'Empty Desk'}`}
                                  onClick={() =>
                                    handleSeatClick(
                                      activeRoomPlan.roomId,
                                      cell.seatNo,
                                      cell.pinOrRollNo
                                    )
                                  }
                                  className={`rounded-md border px-2 py-1.5 text-left transition-colors ${branchCls} ${
                                    isSelected ? 'ring-2 ring-[#167c73]' : 'hover:brightness-95'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 font-mono text-[10px] opacity-75">
                                    <span>#{cell.seatNo}</span>
                                    <span>{cell.departmentCode ?? 'Vacant'}</span>
                                  </div>
                                  <div className="mt-0.5 font-mono text-[11px] font-semibold truncate">
                                    {cell.pinOrRollNo ?? '—'}
                                  </div>
                                  <div className="text-[10px] opacity-80 truncate">
                                    {cell.studentName ?? 'Empty Desk'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              No active exam halls available. Enable or add exam halls in the Exam Rooms tab.
            </div>
          )}
        </section>
        )}

        {/* SUB-TAB 3: DAY-WISE EXAMINATION STRENGTH */}
        {seatingSubTab === 'STRENGTH' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Day-Wise Examination Strength ({activeSession?.examDate} · {activeSession?.session})
              </h2>
              <p className="text-xs text-slate-500">
                Live Roll No ranges matched from Student Directory and Hall Tickets.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Branch</th>
                    <th className="px-4 py-2.5 font-medium">Subject</th>
                    <th className="px-4 py-2.5 font-medium">PIN Range</th>
                    <th className="px-4 py-2.5 font-medium text-right">Strength</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(activeSession?.rows ?? []).map((row) => (
                    <tr key={row.subjectId} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {row.departmentCode}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        <span className="font-mono text-slate-900">{row.subjectCode}</span> ·{' '}
                        {row.subjectName}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                        {row.fromPin} – {row.toPin}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.strength}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold text-slate-900">
                    <td colSpan={3} className="px-4 py-2.5 text-right">
                      Total Candidates in Session
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {activeSession?.totalStudents ?? 0}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SUB-TAB 2: PHYSICAL EXAM ROOM MASTER */}
        {seatingSubTab === 'ROOMS' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Exam Rooms ({state.examRooms.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Configure Rows × Columns × Seats/Bench. Auto switches 1 or 2 per bench based on strength.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddRoom((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Hall
              </button>
            </div>

            {showAddRoom && (
              <form
                onSubmit={handleAddRoomSubmit}
                className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-5"
              >
                <input
                  type="text"
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="Hall Name (e.g. EH-501)"
                  className="col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={newRoomRows}
                  onChange={(e) => setNewRoomRows(Number(e.target.value))}
                  aria-label="New hall rows"
                  placeholder="Rows"
                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                />
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={newRoomCols}
                  onChange={(e) => setNewRoomCols(Number(e.target.value))}
                  aria-label="New hall columns"
                  placeholder="Cols"
                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                />
                <button
                  type="submit"
                  className="rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  Save Hall
                </button>
              </form>
            )}

            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Use</th>
                    <th className="px-3 py-2 font-medium">Hall Name</th>
                    <th className="px-2 py-2 font-medium">R × C</th>
                    <th className="px-2 py-2 font-medium">Mode</th>
                    <th className="px-3 py-2 font-medium text-right">Cap</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.examRooms.map((room) => (
                    <tr key={room.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={room.isActive}
                          aria-label={`Enable ${room.name}`}
                          onChange={(e) => updateExamRoom(room.id, { isActive: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[#167c73]"
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{room.name}</td>
                      <td className="px-2 py-2 font-mono text-slate-700 whitespace-nowrap">
                        <input
                          type="number"
                          min={2}
                          max={12}
                          value={room.rows}
                          aria-label={`${room.name} rows`}
                          onChange={(e) =>
                            updateExamRoom(room.id, { rows: Math.max(2, Number(e.target.value)) })
                          }
                          className="w-10 rounded border border-slate-300 px-1 py-0.5 text-center"
                        />{' '}
                        ×{' '}
                        <input
                          type="number"
                          min={2}
                          max={8}
                          value={room.cols}
                          aria-label={`${room.name} cols`}
                          onChange={(e) =>
                            updateExamRoom(room.id, { cols: Math.max(2, Number(e.target.value)) })
                          }
                          className="w-10 rounded border border-slate-300 px-1 py-0.5 text-center"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          aria-label={`${room.name} seating mode`}
                          value={room.perBenchMode}
                          onChange={(e) =>
                            updateExamRoom(room.id, {
                              perBenchMode: e.target.value as 'auto' | '1' | '2',
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="auto">Auto</option>
                          <option value="1">1 / bench</option>
                          <option value="2">2 / bench</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {getRoomMaxCapacity(room)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${room.name}`}
                          onClick={() => removeExamRoom(room.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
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

  // MODE === 'INVIGILATION_PRINTS'
  const roomNamesWithPins = Object.keys(outputs.roomWiseLists);
  const activePinRoom =
    selectedPinRoom && outputs.roomWiseLists[selectedPinRoom]
      ? selectedPinRoom
      : roomNamesWithPins[0] ?? '';

  return (
    <div className="space-y-5">
      {sessionSelectorBar}

      {/* Sub-navigation across Invigilation Matrix & Official Indian Exam Cell Printables */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
          {(
            [
              ['INVIGILATION', `Invigilation Matrix (${invMatrix.staffRows.length})`],
              ['DISPLAY_BOARD', `Display Board (${outputs.displayBoard.length})`],
              ['ROOM_LISTS', `Room-Wise PIN Lists (${roomNamesWithPins.length})`],
              ['DUTY_SHEET', `Room Duty Sheet (${outputs.roomWiseDutySheet.length})`],
              ['BUNDLES', `Bundle Slips (${outputs.bundleSlips.length})`],
              ['ABSENTEES', 'Absentees Statement'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPrintTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                printTab === key
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#11635b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d4f49] whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print Active Sheet
        </button>
      </div>

      {/* 1. SENIORITY-WEIGHTED INVIGILATION DUTY MATRIX */}
      {printTab === 'INVIGILATION' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Seniority-Weighted Invigilation Duty Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Auto-balances duties by seniority; flags Approved Leave, Timetable clashes, and Subject Teachers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0 whitespace-nowrap">
              <label className="inline-flex items-center gap-1.5 text-slate-700 whitespace-nowrap">
                Ratio 1:
                <input
                  type="number"
                  min={12}
                  max={48}
                  value={state.invigilationRatio}
                  onChange={(e) =>
                    updateInvigilationSettings(Number(e.target.value), state.invigilationBuffer)
                  }
                  className="w-14 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700 whitespace-nowrap">
                Buffer:
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={state.invigilationBuffer}
                  onChange={(e) =>
                    updateInvigilationSettings(state.invigilationRatio, Number(e.target.value))
                  }
                  className="w-12 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs"
                />
              </label>
              {Object.keys(state.invigilationOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={clearInvigilationOverrides}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Overrides
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-medium">S.No</th>
                  <th className="px-3 py-2.5 font-medium">Staff / Designation</th>
                  <th className="px-2 py-2.5 font-medium text-center">Rank</th>
                  {invMatrix.sessions.map((s) => (
                    <th key={s.sessionKey} className="px-2 py-2.5 font-medium text-center">
                      <div className="font-mono text-[11px] text-slate-900">{s.examDate}</div>
                      <div className="text-[10px] text-slate-500">
                        {s.session} · Need {s.invigilatorsNeeded} (Got{' '}
                        {invMatrix.sessionAssignedCounts[s.sessionKey] ?? 0})
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 font-medium text-right">Target</th>
                  <th className="px-3 py-2.5 font-medium text-right">Got</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invMatrix.staffRows.map((row, idx) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-900">{row.employee.fullName}</div>
                      <div className="text-[11px] text-slate-500">{row.employee.designation}</div>
                    </td>
                    <td className="px-2 py-2 text-center font-mono text-slate-600">
                      R{row.seniorityRank}
                    </td>
                    {row.cells.map((cell) => (
                      <td
                        key={cell.sessionKey}
                        className={`border-l border-slate-200 px-2 py-2 text-center ${
                          cell.conflict === 'LEAVE'
                            ? 'bg-red-50/70'
                            : cell.conflict === 'SUBJECT_TEACHER'
                              ? 'bg-amber-50/70'
                              : cell.conflict === 'CLASS_CLASH'
                                ? 'bg-slate-50'
                                : ''
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <input
                            type="checkbox"
                            checked={cell.assigned}
                            aria-label={`${row.employee.fullName} duty on ${cell.sessionKey}`}
                            onChange={(e) =>
                              toggleInvigilationDuty(
                                row.employee.id,
                                cell.sessionKey,
                                e.target.checked
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#167c73]"
                          />
                          {cell.conflict === 'LEAVE' && (
                            <span className="text-[9px] font-semibold text-red-700">Leave</span>
                          )}
                          {cell.conflict === 'SUBJECT_TEACHER' && (
                            <span className="text-[9px] font-medium text-amber-800">Subj</span>
                          )}
                          {cell.conflict === 'CLASS_CLASH' && (
                            <span className="text-[9px] text-slate-500">Class</span>
                          )}
                        </div>
                      </td>
                    ))}
                    <td className="border-l border-slate-200 px-3 py-2 text-right font-mono text-slate-600 tabular-nums">
                      {row.targetDuties}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.assignedDuties}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2. DISPLAY BOARD */}
      {printTab === 'DISPLAY_BOARD' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 text-center">
            <h2 className="text-base font-bold text-slate-900">{activeTenant.name}</h2>
            <p className="text-xs font-medium text-slate-700">
              {activeExam?.name} — NOTICE BOARD / DISPLAY BOARD
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Date: {activeSession?.examDate} · Session: {activeSession?.session} ({activeSession?.timeWindow})
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-medium">S.No</th>
                  <th className="px-4 py-3 font-medium">Branch / Subject</th>
                  <th className="px-4 py-3 font-medium">From PIN</th>
                  <th className="px-4 py-3 font-medium">To PIN</th>
                  <th className="px-4 py-3 font-medium text-right">Nos</th>
                  <th className="px-5 py-3 font-medium">Exam Hall</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {outputs.displayBoard.map((row) => (
                  <tr key={`${row.sno}-${row.hall}`} className="hover:bg-slate-50">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-500">{row.sno}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.branchSubject}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-800">{row.fromPin}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-800">{row.toPin}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.nos}
                    </td>
                    <td className="px-5 py-2.5 font-semibold text-[#167c73]">{row.hall}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. ROOM-WISE PIN LIST */}
      {printTab === 'ROOM_LISTS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Room-Wise Candidate PIN List — {activePinRoom}
              </h2>
              <p className="text-xs text-slate-500">
                {activeSession?.examDate} · {activeSession?.session} ·{' '}
                {(outputs.roomWiseLists[activePinRoom] ?? []).length} candidates assigned
              </p>
            </div>
            <select
              aria-label="Select hall for PIN list"
              value={activePinRoom}
              onChange={(e) => setSelectedPinRoom(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
            >
              {roomNamesWithPins.map((rName) => (
                <option key={rName} value={rName}>
                  {rName} ({outputs.roomWiseLists[rName].length} candidates)
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-2.5 font-medium">S.No</th>
                  <th className="px-4 py-2.5 font-medium">Seat #</th>
                  <th className="px-4 py-2.5 font-medium">PIN / Roll No</th>
                  <th className="px-4 py-2.5 font-medium">Candidate Name</th>
                  <th className="px-4 py-2.5 font-medium">Branch / Paper</th>
                  <th className="px-5 py-2.5 font-medium text-right">Candidate Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(outputs.roomWiseLists[activePinRoom] ?? []).map((row) => (
                  <tr key={row.pinOrRollNo}>
                    <td className="px-5 py-2 font-mono text-xs text-slate-500">{row.sno}</td>
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-slate-900">
                      #{row.seatNo}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-slate-900">
                      {row.pinOrRollNo}
                    </td>
                    <td className="px-4 py-2 text-slate-800">{row.studentName}</td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-600">
                      {row.departmentCode} · {row.subjectCode}
                    </td>
                    <td className="px-5 py-2 text-right text-xs text-slate-300">
                      ______________________
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. ROOM-WISE DUTY SHEET */}
      {printTab === 'DUTY_SHEET' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 text-center">
            <h2 className="text-base font-bold text-slate-900">{activeTenant.name}</h2>
            <p className="text-xs font-medium text-slate-700">
              ROOM-WISE INVIGILATION DUTY SHEET · {activeSession?.examDate} ({activeSession?.session})
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-medium">S.No</th>
                  <th className="px-4 py-3 font-medium">Exam Hall</th>
                  <th className="px-4 py-3 font-medium text-right">Strength</th>
                  <th className="px-4 py-3 font-medium">Assigned Invigilator</th>
                  <th className="px-4 py-3 font-medium">Designation</th>
                  <th className="px-5 py-3 font-medium text-right">Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {outputs.roomWiseDutySheet.map((row) => (
                  <tr key={row.roomName}>
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-500">{row.sno}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{row.roomName}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.strength}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.invigilatorName}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{row.designation}</td>
                    <td className="px-5 py-2.5 text-right text-xs text-slate-300">
                      ______________________
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. BUNDLE SLIPS */}
      {printTab === 'BUNDLES' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {outputs.bundleSlips.map((b) => (
            <article
              key={`${b.branchCode}-${b.subjectCode}`}
              className="rounded-xl border border-slate-300 bg-white p-5 space-y-3"
            >
              <div className="border-b border-slate-200 pb-2 text-center">
                <p className="text-xs font-semibold text-slate-500">{activeTenant.name}</p>
                <h3 className="text-sm font-bold text-slate-900">ANSWER SCRIPT BUNDLE SLIP</h3>
                <p className="font-mono text-xs text-slate-600">
                  {activeSession?.examDate} · {activeSession?.session} ({activeSession?.timeWindow})
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-slate-500">Branch / Paper</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {b.branchCode} · {b.subjectCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Subject Title</dt>
                  <dd className="font-medium text-slate-900">{b.subjectName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">PIN Range</dt>
                  <dd className="font-mono text-slate-800">
                    {b.fromPin} – {b.toPin}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Registered Strength</dt>
                  <dd className="font-mono font-bold text-slate-900 tabular-nums">
                    {b.totalStudents}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Exam Halls Covered</dt>
                  <dd className="text-slate-800">{b.halls}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">No. of Scripts Enclosed</dt>
                  <dd className="mt-1 border-b border-slate-400 h-5"></dd>
                </div>
                <div>
                  <dt className="text-slate-500">No. of Absentees</dt>
                  <dd className="mt-1 border-b border-slate-400 h-5"></dd>
                </div>
              </dl>
              <div className="flex items-center justify-between pt-3 text-[11px] text-slate-500">
                <span>Chief Superintendent Sign</span>
                <span>Observer / Exam Cell Seal</span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 6. ABSENTEES STATEMENT */}
      {printTab === 'ABSENTEES' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 text-center">
            <h2 className="text-base font-bold text-slate-900">{activeTenant.name}</h2>
            <p className="text-xs font-medium text-slate-700">
              CONSOLIDATED ABSENTEES STATEMENT (COUNT LEFT BLANK FOR EXAM HALL VERIFICATION)
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Exam: {activeExam?.name} · Date: {activeSession?.examDate} · Session: {activeSession?.session}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">S.No</th>
                  <th className="px-4 py-3 font-medium">Branch / Subject</th>
                  <th className="px-4 py-3 font-medium text-right">Registered</th>
                  <th className="px-4 py-3 font-medium w-28">Present</th>
                  <th className="px-4 py-3 font-medium w-28">Absentees</th>
                  <th className="px-5 py-3 font-medium">Absentee PIN Numbers (Write Clearly)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {outputs.bundleSlips.map((b) => (
                  <tr key={b.subjectCode} className="h-14">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{b.sno}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {b.branchCode} · {b.subjectCode}
                      </div>
                      <div className="text-xs text-slate-600">{b.subjectName}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {b.totalStudents}
                    </td>
                    <td className="px-4 py-3 border-l border-slate-200"></td>
                    <td className="px-4 py-3 border-l border-slate-200"></td>
                    <td className="px-5 py-3 border-l border-slate-200"></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 px-6 py-5 text-xs text-slate-600">
            <span>Exam Cell Coordinator</span>
            <span>Chief Superintendent / Principal</span>
          </div>
        </section>
      )}
    </div>
  );
};
