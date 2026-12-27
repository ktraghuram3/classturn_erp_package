import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  FileArchive,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { buildParsedCsvText, parseSpreadsheetFile } from '../../utils/bulkSpreadsheetImport';
import { RoomSeatingPlan, SeatingPattern } from '../../types/erp';
import {
  buildDayWiseExamSessions,
  buildExamCellOutputs,
  buildMasterExamZipBlob,
  buildSessionExcelBuffer,
  DEFAULT_EXAM_BOARD_HEADER,
  getRoomMaxCapacity,
  parseExamTimetableCsv,
  SEATING_PATTERN_OPTIONS,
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
    reorderExamRoom,
    setAllRoomsSeatingPattern,
    updateExamBoardHeader,
    bulkImportExamSchedules,
    updateInvigilationSettings,
    toggleInvigilationDuty,
    clearInvigilationOverrides,
    saveSeatingSession,
  } = useErp();

  const boardHeader = state.examBoardHeader ?? DEFAULT_EXAM_BOARD_HEADER;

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
  const [showPrintAllModal, setShowPrintAllModal] = useState(false);

  // Standalone Exam Timetable CSV Import State
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvSuccessMsg, setCsvSuccessMsg] = useState('');

  // Official Bundle Slip / Board Header Settings Drawer
  const [showBoardHeaderForm, setShowBoardHeaderForm] = useState(false);

  // Printout Sub-Tab for mode === 'INVIGILATION_PRINTS'
  const [printTab, setPrintTab] = useState<
    | 'INVIGILATION'
    | 'DISPLAY_BOARD'
    | 'DOOR_SHEETS'
    | 'ROOM_LISTS'
    | 'DUTY_SHEET'
    | 'BUNDLES'
    | 'ABSENTEES'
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
      benchSeats: Math.max(1, Math.min(6, newRoomBenchSeats)),
      perBenchMode: 'auto',
      seatingPattern: 'PHASESHIFT',
      isActive: true,
    });
    setNewRoomName('');
    setShowAddRoom(false);
  };

  const handleDownloadSessionExcel = async () => {
    if (!activeSession) return;
    const buf = await buildSessionExcelBuffer({
      instituteName: activeTenant.name,
      examName: activeExam?.name ?? 'Semester Examinations',
      session: activeSession,
      rooms: computedSeating.roomPlans,
      outputs,
      boardHeader,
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

  const handleLoadSampleCsv = () => {
    const sampleSubs = state.subjects.slice(0, 3);
    const sampleDate = activeSession?.examDate ?? '2026-12-28';
    const lines = [
      'ExamDate,Session,SubjectCode,RoomNo,MaxMarks',
      ...sampleSubs.map((s, i) => `${sampleDate},${i % 2 === 0 ? 'FN' : 'AN'},${s.code},EH-10${i + 1},100`),
    ];
    setCsvRawText(lines.join('\n'));
    setCsvErrors([]);
    setCsvSuccessMsg('');
  };

  const handleImportExamCsv = () => {
    const parsed = parseExamTimetableCsv(csvRawText, state.subjects);
    setCsvErrors(parsed.errors);
    if (parsed.validRows.length === 0) {
      setCsvSuccessMsg('');
      return;
    }
    const targetExamId = activeExam?.id ?? 'exam_default';
    const importedCount = bulkImportExamSchedules(targetExamId, parsed.validRows);
    setCsvSuccessMsg(`Imported ${importedCount} exam schedule row(s) into ${activeExam?.name ?? 'Active Exam'}.`);
    setCsvRawText('');
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setCsvRawText(buildParsedCsvText(parsed));
    } catch {
      setCsvRawText(await file.text());
    }
    setCsvErrors([]);
    setCsvSuccessMsg('');
    e.target.value = '';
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
        {seatingSubTab === 'PLAN' && (() => {
          const activePattern: SeatingPattern =
            activeRoomPlan?.pattern ??
            state.examRooms.find((r) => r.isActive)?.seatingPattern ??
            'PHASESHIFT';
          const activePatternMeta =
            SEATING_PATTERN_OPTIONS.find((p) => p.value === activePattern) ??
            SEATING_PATTERN_OPTIONS[0];
          const collisionCount = (activeRoomPlan?.cells ?? []).filter((c) => c.hasCollision).length;

          return (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    Room Seating Plan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pattern: <span className="font-medium text-slate-700">{activePatternMeta.label}</span> — {activePatternMeta.description} Click any two desks to swap seats live.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Seating pattern across halls"
                    value={activePattern}
                    onChange={(e) => setAllRoomsSeatingPattern(e.target.value as SeatingPattern)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                  >
                    {SEATING_PATTERN_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        Pattern: {opt.label}
                      </option>
                    ))}
                  </select>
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
                    onClick={() => setShowPrintAllModal(true)}
                    disabled={computedSeating.roomPlans.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print All Rooms ({computedSeating.roomPlans.length})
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
                      {collisionCount > 0 ? (
                        <span className="ml-2 font-medium text-red-700">
                          · {collisionCount} adjacent same-branch seat(s) flagged
                        </span>
                      ) : (
                        <span className="ml-2 font-medium text-emerald-700">
                          · 0 same-branch adjacent collisions
                        </span>
                      )}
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
                          {Array.from({ length: activeRoomPlan.cols }, (_, colIdx) => {
                            const benchColsCls =
                              activeRoomPlan.perBench === 1
                                ? 'grid-cols-1'
                                : activeRoomPlan.perBench === 2
                                  ? 'grid-cols-2'
                                  : 'grid-cols-3';
                            return (
                              <td key={colIdx} className="align-top">
                                <div
                                  className={`grid gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-1.5 ${benchColsCls}`}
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
                                          isSelected
                                            ? 'ring-2 ring-[#167c73]'
                                            : cell.hasCollision
                                              ? 'ring-1 ring-red-500'
                                              : 'hover:brightness-95'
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
                            );
                          })}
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
          );
        })()}

        {/* PRINT ALL ROOMS IN-PAGE MODAL (A4 Landscape, 1 Room Per Page) */}
        {showPrintAllModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Print all exam hall seating plans"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:static print:bg-white print:p-0"
          >
            <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-xl bg-white shadow-xl print:max-h-none print:max-w-none print:shadow-none">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 print:hidden">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    All Exam Halls Seating Preview ({computedSeating.roomPlans.length} Rooms)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Formatted for A4 Landscape printing with automatic page breaks between halls.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#11635b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d4f49]"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    aria-label="Close print preview"
                    onClick={() => setShowPrintAllModal(false)}
                    className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="overflow-y-auto p-5 space-y-6 print:overflow-visible print:p-0">
                {computedSeating.roomPlans.map((roomPlan, roomIdx) => {
                  const map = new Map(
                    roomPlan.cells.map((c) => [`${c.row}|${c.col}|${c.slot}`, c])
                  );
                  const benchCols =
                    roomPlan.perBench === 1
                      ? 'grid-cols-1'
                      : roomPlan.perBench === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3';
                  return (
                    <div
                      key={roomPlan.roomId}
                      className={`rounded-lg border border-slate-200 p-4 ${
                        roomIdx < computedSeating.roomPlans.length - 1 ? 'break-after-page' : ''
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">
                            {activeTenant.name} — {roomPlan.roomName}
                          </h4>
                          <p className="text-xs text-slate-600">
                            {activeExam?.name} · {activeSession?.examDate} ({activeSession?.session}) · Pattern:{' '}
                            {roomPlan.pattern ?? 'PHASESHIFT'}
                          </p>
                        </div>
                        <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {roomPlan.occupiedCount}/{roomPlan.capacity} Seated ({roomPlan.perBench}/bench)
                        </div>
                      </div>
                      <table className="w-full border-separate border-spacing-1.5 text-left text-[11px]">
                        <thead>
                          <tr className="text-slate-500">
                            <th className="w-8">Row</th>
                            {Array.from({ length: roomPlan.cols }, (_, ci) => (
                              <th key={ci} className="text-center font-medium">
                                Col {ci + 1}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: roomPlan.rows }, (_, ri) => (
                            <tr key={ri}>
                              <td className="font-mono text-[10px] font-semibold text-slate-500">
                                R{ri + 1}
                              </td>
                              {Array.from({ length: roomPlan.cols }, (_, ci) => (
                                <td key={ci} className="align-top">
                                  <div className={`grid gap-1 rounded border border-slate-200 p-1 ${benchCols}`}>
                                    {Array.from({ length: roomPlan.perBench }, (_, si) => {
                                      const cell = map.get(`${ri}|${ci}|${si}`);
                                      if (!cell) return null;
                                      return (
                                        <div
                                          key={si}
                                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1"
                                        >
                                          <div className="flex justify-between font-mono text-[9px] text-slate-500">
                                            <span>#{cell.seatNo}</span>
                                            <span>{cell.departmentCode ?? ''}</span>
                                          </div>
                                          <div className="font-mono text-[10px] font-semibold text-slate-900 truncate">
                                            {cell.pinOrRollNo ?? '—'}
                                          </div>
                                        </div>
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
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 3: DAY-WISE EXAMINATION STRENGTH + STANDALONE CSV IMPORT */}
        {seatingSubTab === 'STRENGTH' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Day-Wise Examination Strength ({activeSession?.examDate} · {activeSession?.session})
                </h2>
                <p className="text-xs text-slate-500">
                  Live Roll No ranges matched from Student Directory and Hall Tickets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvImport((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                {showCsvImport ? 'Hide Timetable CSV Import' : 'Import Exam Timetable (CSV)'}
              </button>
            </div>

            {showCsvImport && (
              <div className="border-b border-slate-200 bg-slate-50 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Bulk Import Exam Schedule via CSV
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Columns: <span className="font-mono">ExamDate,Session,SubjectCode,RoomNo,MaxMarks</span> (Session: FN or AN).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadSampleCsv}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Load Example CSV
                    </button>
                    <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      Upload .xlsx / .csv
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv,text/csv"
                        onChange={handleCsvFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={csvRawText}
                  onChange={(e) => setCsvRawText(e.target.value)}
                  placeholder="ExamDate,Session,SubjectCode,RoomNo,MaxMarks&#10;2026-12-28,FN,CS501,EH-101,100"
                  aria-label="Exam timetable CSV rows"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900"
                />
                {csvErrors.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-0.5">
                    {csvErrors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                )}
                {csvSuccessMsg && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    {csvSuccessMsg}
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleImportExamCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                  >
                    Import Schedule Rows
                  </button>
                </div>
              </div>
            )}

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

        {/* SUB-TAB 2: PHYSICAL EXAM ROOM MASTER (WITH PICKING ORDER + 9 PATTERNS + 1-6 PER BENCH) */}
        {seatingSubTab === 'ROOMS' && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Exam Rooms ({state.examRooms.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Set room picking order, Rows × Columns, 1–6 students per bench, and per-room seating pattern.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <BulkImportButton
                  buttonLabel="Import Rooms"
                  title="Bulk Import Exam Halls / Rooms"
                  description="Upload Excel (.xlsx) or CSV of examination halls with rows, columns, and seats per bench."
                  templateBaseName={`${activeTenant.shortCode}_Exam_Rooms`}
                  sheetName="Exam Rooms"
                  columns={[
                    { key: 'name', label: 'Room Name', aliases: ['Hall', 'Room', 'Name'], required: true, example: 'LH-101' },
                    { key: 'rows', label: 'Bench Rows', aliases: ['Rows'], required: true, example: '6' },
                    { key: 'cols', label: 'Bench Cols', aliases: ['Cols', 'Columns'], required: true, example: '4' },
                    { key: 'benchSeats', label: 'Seats Per Bench', aliases: ['BenchSeats', 'Seats'], example: '2' },
                  ]}
                  validateRow={(r) => {
                    if (!r.name) return { ok: false, error: 'Room Name is required.' };
                    return { ok: true, value: { name: r.name, rows: Math.max(2, Math.min(12, Number(r.rows) || 6)), cols: Math.max(2, Math.min(8, Number(r.cols) || 4)), benchSeats: Math.max(1, Math.min(6, Number(r.benchSeats) || 2)), perBenchMode: 'auto' as const, seatingPattern: 'PHASESHIFT' as const, isActive: true } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addExamRoom(row)); return rows.length; }}
                />
                <select
                  aria-label="Apply seating pattern to all rooms"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setAllRoomsSeatingPattern(e.target.value as SeatingPattern);
                      e.target.value = '';
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="">Apply Pattern to All Rooms...</option>
                  {SEATING_PATTERN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAddRoom((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Hall
                </button>
              </div>
            </div>

            {showAddRoom && (
              <form
                onSubmit={handleAddRoomSubmit}
                className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-6"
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
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={newRoomBenchSeats}
                  onChange={(e) => setNewRoomBenchSeats(Number(e.target.value))}
                  aria-label="New hall bench seats"
                  placeholder="Seats/Bench"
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

            <div className="max-h-96 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Order</th>
                    <th className="px-2 py-2 font-medium">Use</th>
                    <th className="px-3 py-2 font-medium">Hall Name</th>
                    <th className="px-2 py-2 font-medium">R × C</th>
                    <th className="px-2 py-2 font-medium">Per Bench</th>
                    <th className="px-2 py-2 font-medium">Seating Pattern</th>
                    <th className="px-3 py-2 font-medium text-right">Cap</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.examRooms.map((room, idx) => (
                    <tr key={room.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span className="w-5 font-mono text-[11px] text-slate-500">#{idx + 1}</span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Move ${room.name} up`}
                            onClick={() => reorderExamRoom(room.id, 'UP')}
                            className="rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === state.examRooms.length - 1}
                            aria-label={`Move ${room.name} down`}
                            onClick={() => reorderExamRoom(room.id, 'DOWN')}
                            className="rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={room.isActive}
                          aria-label={`Enable ${room.name}`}
                          onChange={(e) => updateExamRoom(room.id, { isActive: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[#167c73]"
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                        {room.name}
                      </td>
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
                              perBenchMode: e.target.value as 'auto' | '1' | '2' | '3' | '4' | '5' | '6',
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="auto">Auto</option>
                          <option value="1">1 / bench</option>
                          <option value="2">2 / bench</option>
                          <option value="3">3 / bench</option>
                          <option value="4">4 / bench</option>
                          <option value="5">5 / bench</option>
                          <option value="6">6 / bench</option>
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          aria-label={`${room.name} seating pattern`}
                          value={room.seatingPattern ?? 'PHASESHIFT'}
                          onChange={(e) =>
                            updateExamRoom(room.id, {
                              seatingPattern: e.target.value as SeatingPattern,
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          {SEATING_PATTERN_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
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

      {/* Sub-navigation across Invigilation Matrix and Official Exam Cell Printables */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ['INVIGILATION', `Invigilation Matrix (${invMatrix.staffRows.length})`],
              ['DISPLAY_BOARD', `Display Board (${outputs.displayBoard.length})`],
              ['DOOR_SHEETS', `Door Sheets (${roomNamesWithPins.length})`],
              ['ROOM_LISTS', `Attendance Sheets (${roomNamesWithPins.length})`],
              ['DUTY_SHEET', `Room Duty Sheet (${outputs.roomWiseDutySheet.length})`],
              ['BUNDLES', `Bundle Slips (${outputs.bundleSlips.length})`],
              ['ABSENTEES', 'Absentees Statement'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPrintTab(key)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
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

      {/* 2B. HALL DOOR SHEETS (1 POSTER PER ROOM FOR PASTING OUTSIDE DOORS) */}
      {printTab === 'DOOR_SHEETS' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {roomNamesWithPins.map((rName) => {
            const list = outputs.roomWiseLists[rName] ?? [];
            const branchMap = new Map<string, string[]>();
            list.forEach((item) => {
              const key = `${item.departmentCode} (${item.subjectCode})`;
              const arr = branchMap.get(key) ?? [];
              arr.push(item.pinOrRollNo);
              branchMap.set(key, arr);
            });
            return (
              <article
                key={rName}
                className="rounded-xl border border-slate-300 bg-white p-5 space-y-3 break-inside-avoid"
              >
                <div className="border-b border-slate-200 pb-2 text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {activeTenant.name}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900">EXAM HALL: {rName}</h3>
                  <p className="font-mono text-xs text-slate-600">
                    {activeSession?.examDate} · {activeSession?.session} ({activeSession?.timeWindow}) ·{' '}
                    {list.length} Candidates
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs space-y-1">
                  {Array.from(branchMap.entries()).map(([label, pins]) => {
                    const sorted = [...pins].sort();
                    return (
                      <div key={label} className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{label}</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {sorted[0]} – {sorted[sorted.length - 1]} ({sorted.length})
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                  {list.map((row) => (
                    <div
                      key={row.pinOrRollNo}
                      className="flex items-center justify-between border-b border-slate-100 py-0.5"
                    >
                      <span className="text-slate-500">#{row.seatNo}</span>
                      <span className="font-semibold text-slate-900">{row.pinOrRollNo}</span>
                      <span className="text-[10px] text-slate-500">{row.departmentCode}</span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 3. ROOM-WISE ATTENDANCE SHEET (WITH BOOKLET NO AND CANDIDATE SIGNATURE) */}
      {printTab === 'ROOM_LISTS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Room Attendance Sheet — {activePinRoom}
              </h2>
              <p className="text-xs text-slate-500">
                {activeSession?.examDate} · {activeSession?.session} ·{' '}
                {(outputs.roomWiseLists[activePinRoom] ?? []).length} candidates assigned · Includes Answer Booklet No and Signature columns
              </p>
            </div>
            <select
              aria-label="Select hall for attendance sheet"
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
                  <th className="px-4 py-2.5 font-medium">S.No</th>
                  <th className="px-3 py-2.5 font-medium">Seat #</th>
                  <th className="px-4 py-2.5 font-medium">PIN / Roll No</th>
                  <th className="px-4 py-2.5 font-medium">Candidate Name</th>
                  <th className="px-3 py-2.5 font-medium">Branch / Paper</th>
                  <th className="px-4 py-2.5 font-medium">Booklet No</th>
                  <th className="px-4 py-2.5 font-medium text-right">Candidate Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(outputs.roomWiseLists[activePinRoom] ?? []).map((row) => (
                  <tr key={row.pinOrRollNo}>
                    <td className="px-4 py-2 font-mono text-xs text-slate-500">{row.sno}</td>
                    <td className="px-3 py-2 font-mono text-xs font-semibold text-slate-900">
                      #{row.seatNo}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-slate-900">
                      {row.pinOrRollNo}
                    </td>
                    <td className="px-4 py-2 text-slate-800">{row.studentName}</td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">
                      {row.departmentCode} · {row.subjectCode}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-300">
                      ______________
                    </td>
                    <td className="px-4 py-2 text-right text-xs text-slate-300">
                      ______________________
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-4 text-xs text-slate-600">
            <span>Total Present: ________ · Total Absent: ________</span>
            <span>Invigilator Signature</span>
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

      {/* 5. BUNDLE SLIPS WITH OFFICIAL BOARD / SPEED POST HEADER */}
      {printTab === 'BUNDLES' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden print:hidden">
            <div className="flex items-center justify-between px-5 py-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Official Exam Board Header and Speed Post Bundle Details
                </h3>
                <p className="text-[11px] text-slate-500">
                  College Code: <span className="font-mono font-medium text-slate-700">{boardHeader.collegeCode}</span> ·
                  BNPL A/C: <span className="font-mono font-medium text-slate-700">{boardHeader.bnplAccount}</span> ·
                  Phone: <span className="font-mono font-medium text-slate-700">{boardHeader.principalPhone}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBoardHeaderForm((v) => !v)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {showBoardHeaderForm ? 'Close Settings' : 'Edit Header Details'}
              </button>
            </div>
            {showBoardHeaderForm && (
              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <label className="space-y-1">
                  <span className="block font-medium text-slate-700">Board / University Name</span>
                  <input
                    type="text"
                    value={boardHeader.boardName}
                    onChange={(e) => updateExamBoardHeader({ boardName: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-slate-700">College / Center Code</span>
                  <input
                    type="text"
                    value={boardHeader.collegeCode}
                    onChange={(e) => updateExamBoardHeader({ collegeCode: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-slate-700">Principal / CS Phone</span>
                  <input
                    type="text"
                    value={boardHeader.principalPhone}
                    onChange={(e) => updateExamBoardHeader({ principalPhone: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-slate-700">Speed Post BNPL A/C No</span>
                  <input
                    type="text"
                    value={boardHeader.bnplAccount}
                    onChange={(e) => updateExamBoardHeader({ bnplAccount: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="sm:col-span-2 lg:col-span-4 space-y-1">
                  <span className="block font-medium text-slate-700">Speed Post TO Address (Controller of Examinations)</span>
                  <input
                    type="text"
                    value={boardHeader.bundleToAddress}
                    onChange={(e) => updateExamBoardHeader({ bundleToAddress: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {outputs.bundleSlips.map((b) => (
              <article
                key={`${b.branchCode}-${b.subjectCode}`}
                className="rounded-xl border border-slate-300 bg-white p-5 space-y-3 break-inside-avoid"
              >
                <div className="border-b border-slate-200 pb-2 text-center">
                  <p className="text-[11px] font-semibold text-slate-600">{boardHeader.boardName}</p>
                  <p className="text-xs font-semibold text-slate-900">
                    {activeTenant.name} (Code: {boardHeader.collegeCode})
                  </p>
                  <h3 className="text-sm font-bold text-slate-900">ANSWER SCRIPT BUNDLE SLIP</h3>
                  <p className="font-mono text-xs text-slate-600">
                    {activeSession?.examDate} · {activeSession?.session} ({activeSession?.timeWindow})
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-700 space-y-0.5">
                  <div>
                    <span className="font-semibold text-slate-900">TO:</span> {boardHeader.bundleToAddress}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-slate-600">
                    <span>BNPL A/C: {boardHeader.bnplAccount}</span>
                    <span>CS Phone: {boardHeader.principalPhone}</span>
                  </div>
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
