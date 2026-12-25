import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Rocket, ShieldCheck } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import {
  buildAttendanceSummaryMap,
  calculateSubjectObeSummary,
  evaluateAllHallTickets,
  getTimetableSlotsNeedingSubstitution,
} from '../utils/erpEngine';
import { WingCode } from '../types/erp';
import { StudentParentPortalView } from './StudentParentPortalView';

const ROLE_SUBTITLES: Record<string, string> = {
  'Super Admin': 'Campus administration, modules, security, backups.',
  Principal: 'Academic overview, leave approvals, fee collection.',
  HOD: 'Class schedules, substitutions, attendance tracking.',
  Faculty: 'Daily attendance, assignments, exam marks.',
  Accounts: 'Fee collection, receipts, refunds, ledgers.',
  'Student / Parent': 'Attendance, fees, hall tickets, transcripts.',
};

export const DashboardView: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    formatMoney,
    activeSubscriptions,
    setActiveNav,
    navigateTo,
    isWingEnabled,
  } = useErp();

  const openWing8Tab = (targetTab: 'SETUP_MASTERS' | 'DATA_PORTABILITY') => {
    navigateTo('WING_8', targetTab);
  };

  const metrics = useMemo(() => {
    const activeExam = state.exams[0];
    const eligibilities = evaluateAllHallTickets(
      state.students,
      state.attendanceRecords,
      state.feeDues,
      {
        minAttendancePct: activeExam?.minAttendancePct ?? 75,
        requireFeeClearance: activeExam?.requireFeeClearance ?? true,
        formatAmount: formatMoney,
      }
    );

    const heldHallTickets = eligibilities.filter((e) => !e.eligibility.eligible);
    const attMap = buildAttendanceSummaryMap(state.attendanceRecords, 75);
    const attendanceShortages = state.students.filter((s) => attMap.get(s.id)?.isShortage);
    const totalPendingFees = state.feeDues.reduce((sum, d) => {
      const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
      return sum + Math.max(0, net - d.amountPaid);
    }, 0);
    const totalCollectedFees = state.feeDues.reduce((sum, d) => sum + d.amountPaid, 0);
    const subsNeeded = getTimetableSlotsNeedingSubstitution(
      state.timetableSlots,
      state.employeeLeaves
    );
    const pendingLeaves = state.employeeLeaves.filter(
      (l) => l.status === 'PENDING' || l.status === 'HOD_APPROVED'
    );
    const rawObeSummary = calculateSubjectObeSummary(state.obeOutcomes);
    const obeSummary = {
      ...rawObeSummary,
      avgFinal: Number.isFinite(rawObeSummary.avgFinal) ? rawObeSummary.avgFinal : 0,
    };
    const enabledWingsCount = activeSubscriptions.filter(
      (w) => w.status === 'ACTIVE' || w.status === 'TRIAL'
    ).length;

    return {
      heldHallTickets,
      attendanceShortages,
      totalPendingFees,
      totalCollectedFees,
      subsNeeded,
      pendingLeaves,
      obeSummary,
      enabledWingsCount,
    };
  }, [state, activeSubscriptions, formatMoney]);

  const isBlankCampus = state.students.length === 0;

  const moduleSummaries: Array<{
    code: WingCode;
    subTab?: string;
    title: string;
    metric: string;
    detail: string;
  }> = [
    {
      code: 'WING_1',
      subTab: 'SIS',
      title: 'Students',
      metric: `${state.students.length} Students · ${state.enquiries.length} Leads`,
      detail: `${state.admissions.filter((a) => a.status !== 'ENROLLED').length} pending enrollment`,
    },
    {
      code: 'WING_2',
      subTab: 'ATTENDANCE',
      title: 'Attendance',
      metric: `${state.subjects.length} Subjects · ${metrics.attendanceShortages.length} Low Att.`,
      detail:
        metrics.subsNeeded.length > 0
          ? `${metrics.subsNeeded.length} class(es) need substitute`
          : 'All classes staffed',
    },
    {
      code: 'WING_3',
      title: 'Exams',
      metric: `OBE ${metrics.obeSummary.avgFinal.toFixed(2)} / 3.00`,
      detail: `${metrics.heldHallTickets.length} hall ticket(s) on hold`,
    },
    {
      code: 'WING_4',
      title: 'Fees',
      metric: `${formatMoney(metrics.totalCollectedFees)} Collected`,
      detail: `${formatMoney(metrics.totalPendingFees)} pending`,
    },
    {
      code: 'WING_5',
      subTab: 'STAFF',
      title: 'Staff',
      metric: `${state.employees.length} ${terminology.staffLabel} · ${metrics.pendingLeaves.length} Leaves`,
      detail: `${state.payrollRuns.length} payslips issued`,
    },
    {
      code: 'WING_6',
      title: 'Services',
      metric: `${state.libraryBooks.length} Books · ${state.transportRoutes.length} Routes`,
      detail: `${state.gateVisitors.filter((v) => !v.checkOutAt).length} visitor(s) on campus`,
    },
    {
      code: 'WING_7',
      subTab: 'NOTICES',
      title: 'Notices',
      metric: `${state.placementDrives.length} Drives · ${state.notices.length} Notices`,
      detail: `${state.grievances.filter((g) => g.status === 'OPEN' || g.status === 'UNDER_REVIEW').length} open request(s)`,
    },
    {
      code: 'WING_8',
      subTab: 'SETUP_MASTERS',
      title: 'Settings',
      metric: `${metrics.enabledWingsCount}/8 Modules Active`,
      detail: `${state.auditLogs.length} audit entries`,
    },
  ];

  if (state.activeRole === 'Student / Parent') {
    return <StudentParentPortalView />;
  }

  const onboardingSteps = [
    {
      step: 'Step 1',
      title: 'Launch Blank Campus',
      detail: `${activeTenant.shortCode} · ${terminology.instituteLabel}`,
      done: isBlankCampus || state.tenants.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 2',
      title: terminology.unitPlural,
      detail: `${state.departments.length} configured`,
      done: state.departments.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 3',
      title: terminology.staffLabel,
      detail: `${state.employees.length} added`,
      done: state.employees.length > 0,
      onClick: () => setActiveNav('WING_5'),
    },
    {
      step: 'Step 4',
      title: 'Subjects, Fees',
      detail: `${state.subjects.length} subj · ${state.feeStructures.length} fees`,
      done: state.subjects.length > 0 && state.feeStructures.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 5',
      title: 'Admit / Import Students',
      detail: `${state.students.length} enrolled`,
      done: state.students.length > 0,
      onClick: () => setActiveNav('WING_1'),
    },
    {
      step: 'Step 6',
      title: 'Data Backup',
      detail: state.lastPortableBackupAt
        ? `Backed up ${state.lastPortableBackupAt.slice(0, 10)}`
        : 'Excel + Drive Vault ready',
      done: Boolean(state.lastPortableBackupAt),
      onClick: () => openWing8Tab('DATA_PORTABILITY'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome Header */}
      <div className="border-b border-[#dadde1] pb-5">
        <p className="text-xs font-semibold text-[#167c73]">
          {activeTenant.affiliation} · Academic Year {activeTenant.academicYear} · {activeTenant.city}
        </p>
        <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1c1e21]">
              {activeTenant.name}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {ROLE_SUBTITLES[state.activeRole]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {rolePermissions.canManageAdmin && (
              <button
                type="button"
                onClick={() => setActiveNav('WING_8')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3.5 py-2 text-sm font-medium text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap"
              >
                {isBlankCampus ? 'Complete Master Setup' : 'Launch Your Own Institute'}
              </button>
            )}
            {rolePermissions.allowedWings.includes('WING_1') && (
              <button
                type="button"
                onClick={() => navigateTo('WING_1', 'ENQUIRIES')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                New Admission Enquiry
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Visible 6-Step New Institute Setup & Data Safety Strip */}
      {rolePermissions.canManageAdmin && (
        <section className="rounded-xl border border-[#b7dcd8] bg-white p-5 shadow-2xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <Rocket className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  New Institute Setup (6 Steps)
                </h2>
                <p className="text-xs text-slate-600">
                  Launch a blank campus or open your data backup vault.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openWing8Tab('SETUP_MASTERS')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                Start New Campus
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => openWing8Tab('DATA_PORTABILITY')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-[#edf7f6]/60 px-3 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#edf7f6] whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                Data Backup
              </button>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {onboardingSteps.map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={s.onClick}
                className="rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-3 text-left hover:border-[#167c73] hover:bg-[#edf7f6]/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-semibold text-[#167c73]">
                    {s.step}
                  </span>
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${s.done ? 'text-emerald-600' : 'text-slate-300'}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900 truncate">{s.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">{s.detail}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs">
          <p className="text-xs text-slate-500">Enrolled Students</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold text-[#1c1e21] tabular-nums whitespace-nowrap">
            {state.students.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {state.departments.length} {terminology.unitPlural.toLowerCase()} · {terminology.rollNoLabel} / {regionProfile.studentIdLabel}
          </p>
        </div>
        <div className="rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs">
          <p className="text-xs text-slate-500">Fee Collection Progress</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold text-[#167c73] tabular-nums whitespace-nowrap">
            {formatMoney(metrics.totalCollectedFees)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Pending: {formatMoney(metrics.totalPendingFees)}
          </p>
        </div>
        <div className="rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs">
          <p className="text-xs text-slate-500">Hall Tickets Held</p>
          <p
            className={`mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums whitespace-nowrap ${
              metrics.heldHallTickets.length > 0 ? 'text-red-700' : 'text-[#167c73]'
            }`}
          >
            {metrics.heldHallTickets.length} / {state.students.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Attendance / Fee Rules
          </p>
        </div>
        <div className="rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs">
          <p className="text-xs text-slate-500">
            {regionProfile.accreditationShort} OBE Score
          </p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold text-[#167c73] tabular-nums whitespace-nowrap">
            {metrics.obeSummary.avgFinal.toFixed(2)} / 3.00
          </p>
          <p className="mt-1 text-xs text-slate-500">80% Direct · 20% Survey</p>
        </div>
      </div>

      {/* Action Required Queue */}
      <section className="rounded-xl border border-[#dadde1] bg-white overflow-hidden shadow-2xs">
        <div className="border-b border-[#dadde1] px-5 py-4">
          <h2 className="text-base font-semibold text-[#167c73]">Action Required</h2>
          <p className="text-xs text-slate-500">
            Live alerts across Attendance, Fees, Exams, Staff.
          </p>
        </div>
        <div className="divide-y divide-slate-200 text-sm">
          <div className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-medium text-[#1c1e21]">Hall Ticket Holds</span>
              <p className="text-xs text-slate-600">
                {metrics.heldHallTickets.length} student(s) held · Unpaid fees or attendance below 75%.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('WING_3')}
              className="text-xs font-semibold text-[#167c73] hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              View Hall Tickets &rarr;
            </button>
          </div>

          <div className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-medium text-[#1c1e21]">Staff Leave Substitutions</span>
              <p className="text-xs text-slate-600">
                {metrics.pendingLeaves.length} pending leave(s) · {metrics.subsNeeded.length}{' '}
                class(es) need cover.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveNav(metrics.subsNeeded.length > 0 ? 'WING_2' : 'WING_5')
              }
              className="text-xs font-semibold text-[#167c73] hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              {metrics.subsNeeded.length > 0 ? 'Assign Substitutes →' : 'Review Leaves →'}
            </button>
          </div>

          <div className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-medium text-[#1c1e21]">Low Attendance Alerts</span>
              <p className="text-xs text-slate-600">
                {metrics.attendanceShortages.length} student(s) below 75% · Latest:{' '}
                {state.notices[0]?.title ?? 'No notices yet'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('WING_7')}
              className="text-xs font-semibold text-[#167c73] hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              Open Notices &rarr;
            </button>
          </div>
        </div>
      </section>

      {/* Campus Modules Directory Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#167c73]">Campus Modules</h2>
          {rolePermissions.canManageAdmin && (
            <button
              type="button"
              onClick={() => navigateTo('WING_8', 'SUBSCRIPTIONS')}
              className="text-xs font-semibold text-[#167c73] hover:underline"
            >
              Manage Modules
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {moduleSummaries.map((mod) => {
            const enabled = isWingEnabled(mod.code);
            const roleAllowed = rolePermissions.allowedWings.includes(mod.code);
            const accessible = enabled && roleAllowed;
            return (
              <button
                key={mod.code}
                type="button"
                onClick={() => navigateTo(mod.code, mod.subTab ?? null)}
                className={`group text-left rounded-xl border p-4 shadow-2xs transition-colors ${
                  accessible
                    ? 'border-[#dadde1] bg-white hover:border-[#167c73]/50 hover:bg-[#edf7f6]/40'
                    : 'border-[#dadde1] bg-slate-100/70 opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#167c73] group-hover:text-[#11635b]">
                    {mod.title}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs font-semibold text-[#1c1e21] tabular-nums">
                  {!roleAllowed
                    ? `Restricted · ${state.activeRole}`
                    : enabled
                      ? mod.metric
                      : 'Module Inactive'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {!roleAllowed
                    ? 'Switch role to open'
                    : enabled
                      ? mod.detail
                      : 'Enable in Settings'}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
