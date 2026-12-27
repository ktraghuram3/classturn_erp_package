import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Printer, Search, Trash2, UserPlus, Wallet } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import {
  EmploymentType,
  LeaveType,
  StaffAttendanceStatus,
  StaffGroup,
  StaffShift,
} from '../../types/erp';
import { calculatePayrollNet } from '../../utils/erpEngine';
import {
  EMPLOYMENT_TYPES,
  inferStaffGroup,
  STAFF_GROUP_CATALOG,
} from '../../utils/instituteTerminology';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { BiometricSyncPanel } from '../BiometricSyncPanel';
import { PersonAvatar } from '../PersonAvatar';

type Wing5Tab = 'STAFF' | 'LEAVES' | 'STAFF_ROLL' | 'PAYROLL' | 'MY_PAY';

const LEAVE_QUOTAS: Record<LeaveType, number> = {
  CL: 12,
  EL: 15,
  MEDICAL: 10,
  ON_DUTY: 10,
  STUDY: 5,
};

function countLeaveDays(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diff);
}

export const Wing5HrPayroll: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    activeEmployeeId,
    formatMoney,
    addEmployee,
    deleteEmployee,
    applyEmployeeLeave,
    updateLeaveStatus,
    runMonthlyPayroll,
    markStaffDailyAttendance,
    assignStaffShift,
    setPrintableDoc,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allTabs: Wing5Tab[] = ['LEAVES', 'STAFF_ROLL', 'STAFF', 'PAYROLL', 'MY_PAY'];
  const allowedTabs = useMemo<Wing5Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_5;
    if (!allowed || allowed.length === 0) return allTabs;
    const filtered = allTabs.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : allTabs;
  }, [rolePermissions]);

  const [tab, setTabState] = useState<Wing5Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing5Tab)
      ? (activeSubTab as Wing5Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing5Tab)) {
      if (activeSubTab !== tab) setTabState(activeSubTab as Wing5Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

  const setTab = (next: Wing5Tab) => {
    if (!allowedTabs.includes(next)) return;
    setTabState(next);
    setActiveSubTab(next);
  };

  const isSelfOnlyLeave = !rolePermissions.canManageHr && state.activeRole !== 'HOD';
  const ownEmployee = useMemo(
    () => state.employees.find((e) => e.id === activeEmployeeId) ?? state.employees[0] ?? null,
    [state.employees, activeEmployeeId]
  );

  const [leaveEmpId, setLeaveEmpId] = useState(state.employees[0]?.id ?? '');
  const [leaveType, setLeaveType] = useState<LeaveType>('CL');
  const [startDate, setStartDate] = useState('2026-12-29');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [reason, setReason] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [payMonth, setPayMonth] = useState('2026-12');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffDept, setStaffDept] = useState('ALL');
  const [staffGroupFilter, setStaffGroupFilter] = useState<StaffGroup | 'ALL'>('ALL');
  const [staffPage, setStaffPage] = useState(1);
  const [payrollPage, setPayrollPage] = useState(1);

  // Add Staff form
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [empGroup, setEmpGroup] = useState<StaffGroup>('Teaching');
  const [empEmployment, setEmpEmployment] = useState<EmploymentType>('Permanent');
  const [empDeptId, setEmpDeptId] = useState(state.departments[0]?.id ?? '');
  const [empDesig, setEmpDesig] = useState('Assistant Professor');
  const [empQual, setEmpQual] = useState('M.Tech');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empBasic, setEmpBasic] = useState('4500');
  const [empError, setEmpError] = useState<string | null>(null);

  // Staff Daily Roll & Shifts state
  const [rollSubView, setRollSubView] = useState<'ROLL' | 'SHIFTS'>('ROLL');
  const [rollDate, setRollDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rollGroupFilter, setRollGroupFilter] = useState<StaffGroup | 'ALL'>('ALL');
  const [draftRoll, setDraftRoll] = useState<Record<string, StaffAttendanceStatus>>({});
  const [shiftEmpId, setShiftEmpId] = useState(state.employees[0]?.id ?? '');
  const [shiftName, setShiftName] = useState<StaffShift['shiftName']>('Morning');
  const [shiftPost, setShiftPost] = useState('');
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));

  const selectedGroupCatalog = useMemo(
    () => STAFF_GROUP_CATALOG.find((g) => g.group === empGroup) ?? STAFF_GROUP_CATALOG[0],
    [empGroup]
  );

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);

  const groupCounts = useMemo(() => {
    const counts = new Map<StaffGroup, number>();
    state.employees.forEach((e) => {
      const grp = inferStaffGroup(e);
      counts.set(grp, (counts.get(grp) ?? 0) + 1);
    });
    return counts;
  }, [state.employees]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return state.employees.filter((e) => {
      const grp = inferStaffGroup(e);
      if (staffGroupFilter !== 'ALL' && grp !== staffGroupFilter) return false;
      if (staffDept !== 'ALL' && e.departmentId !== staffDept) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        grp.toLowerCase().includes(q)
      );
    });
  }, [state.employees, staffSearch, staffDept, staffGroupFilter]);

  const PAGE_SIZE = 20;
  const pagedStaff = filteredStaff.slice((staffPage - 1) * PAGE_SIZE, staffPage * PAGE_SIZE);
  const pagedPayroll = state.payrollRuns.slice(
    (payrollPage - 1) * PAGE_SIZE,
    payrollPage * PAGE_SIZE
  );

  const effectiveLeaveEmpId = isSelfOnlyLeave
    ? ownEmployee?.id ?? ''
    : leaveEmpId || state.employees[0]?.id || '';

  const getLeaveBalances = (employeeId: string) => {
    const used: Record<LeaveType, number> = {
      CL: 0,
      EL: 0,
      MEDICAL: 0,
      ON_DUTY: 0,
      STUDY: 0,
    };
    state.employeeLeaves
      .filter((l) => l.employeeId === employeeId && l.status === 'APPROVED')
      .forEach((l) => {
        used[l.leaveType] += countLeaveDays(l.startDate, l.endDate);
      });
    return (['CL', 'EL', 'MEDICAL', 'ON_DUTY'] as LeaveType[]).map((type) => ({
      type,
      label:
        type === 'CL'
          ? 'Casual'
          : type === 'EL'
            ? 'Earned'
            : type === 'MEDICAL'
              ? 'Medical'
              : 'On Duty',
      left: Math.max(0, LEAVE_QUOTAS[type] - used[type]),
      total: LEAVE_QUOTAS[type],
    }));
  };

  const existingRollByEmp = useMemo(() => {
    const map = new Map<string, StaffAttendanceStatus>();
    state.staffAttendance
      .filter((r) => r.date === rollDate)
      .forEach((r) => map.set(r.employeeId, r.status));
    return map;
  }, [rollDate, state.staffAttendance]);

  const rollFilteredStaff = useMemo(() => {
    return state.employees
      .filter((e) => rollGroupFilter === 'ALL' || inferStaffGroup(e) === rollGroupFilter)
      .slice(0, 40);
  }, [rollGroupFilter, state.employees]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const basic = Math.max(0, Number(empBasic) || 0);
    if (!empName.trim() || !empCode.trim()) {
      setEmpError('Staff full name and employee code are required.');
      return;
    }
    setEmpError(null);
    addEmployee({
      employeeCode: empCode.trim().toUpperCase(),
      fullName: empName.trim(),
      departmentId: empGroup === 'Teaching' || empGroup === 'Labs' ? empDeptId : empDeptId || '',
      staffGroup: empGroup,
      employmentType: empEmployment,
      designation: empDesig.trim() || selectedGroupCatalog.designations[0],
      joiningDate: new Date().toISOString().slice(0, 10),
      qualification: empQual.trim() || 'Campus Trained',
      email: empEmail.trim() || `${empCode.trim().toLowerCase()}@${activeTenant.subdomain}`,
      phone: empPhone.trim() || `+${regionProfile.callingCode} 555 0100`,
      basicSalary: basic,
      da: Math.round(basic * 0.2),
      hra: Math.round(basic * 0.15),
      pf: Math.round(basic * 0.1),
      pt: Math.round(basic * 0.01),
      tds: Math.round(basic * 0.05),
    });
    setEmpCode('');
    setEmpName('');
    setEmpEmail('');
    setEmpPhone('');
    setShowAddStaff(false);
  };

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveEmp = effectiveLeaveEmpId;
    if (!effectiveEmp || !reason.trim()) {
      setLeaveError('Select a staff member and enter a reason for the leave request.');
      return;
    }
    setLeaveError(null);
    applyEmployeeLeave({
      employeeId: effectiveEmp,
      leaveType,
      startDate,
      endDate,
      reason: reason.trim(),
    });
    setReason('');
  };

  const openPayslip = (runId: string) => {
    const run = state.payrollRuns.find((p) => p.id === runId);
    if (!run) return;
    const emp = empMap.get(run.employeeId);
    const calc = calculatePayrollNet(run.earnings, run.deductions);
    setPrintableDoc({
      kind: 'PAYSLIP',
      title: `SALARY PAYSLIP — ${run.payMonth}`,
      subtitle: `${activeTenant.name} · Payroll Office`,
      serialNo: `PAY-${run.payMonth}-${emp?.employeeCode ?? run.employeeId}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: emp?.photoUrl,
      photoName: emp?.fullName,
      fields: [
        { label: 'Employee Name', value: emp?.fullName ?? run.employeeId },
        {
          label: 'Code / Staff Group / Designation',
          value: `${emp?.employeeCode ?? ''} · ${emp ? inferStaffGroup(emp) : 'Staff'} · ${emp?.designation ?? ''}`,
        },
        {
          label: 'Earnings (Base + Allowances)',
          value: `${formatMoney(run.earnings.basic)} + ${formatMoney(run.earnings.da)} + ${formatMoney(run.earnings.hra)} = ${formatMoney(calc.gross)}`,
        },
        {
          label: 'Statutory Deductions (Retirement + Tax)',
          value: `${formatMoney(run.deductions.pf)} + ${formatMoney(run.deductions.pt)} + ${formatMoney(run.deductions.tds)} = ${formatMoney(calc.totalDeductions)}`,
        },
        { label: 'Net Payable Salary', value: formatMoney(calc.netSalary) },
        { label: 'Disbursement Status', value: run.status },
      ],
      footerNote: `Generated via ClassTurn ERP Payroll Engine (${regionProfile.currencyCode}). Bank advice sheet ready for direct deposit.`,
      barcodeValue: `PAY-${emp?.employeeCode ?? ''}-${run.payMonth}`,
    });
  };

  const handleExportStaff = (format: 'csv' | 'xlsx') => {
    const headers = ['Emp Code', 'Full Name', 'Designation', 'Staff Group', 'Employment', 'Department', 'Qualification', 'Email', 'Phone', 'Joining Date', 'Monthly Gross'];
    const rows = filteredStaff.map((e) => [
      e.employeeCode,
      e.fullName,
      e.designation,
      inferStaffGroup(e),
      e.employmentType ?? 'Permanent',
      deptMap.get(e.departmentId)?.code ?? 'Campus',
      e.qualification,
      e.email,
      e.phone,
      e.joiningDate,
      e.basicSalary + e.da + e.hra,
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Staff_Directory.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Staff_Directory.xlsx`, 'Staff Directory', headers, rows);
    }
  };

  const handleExportLeaves = (format: 'csv' | 'xlsx') => {
    const headers = ['Employee Code', 'Employee Name', 'Leave Type', 'From Date', 'To Date', 'Reason', 'Status', 'Approved By'];
    const rows = state.employeeLeaves
      .filter((lv) => !isSelfOnlyLeave || lv.employeeId === ownEmployee?.id)
      .map((lv) => {
        const emp = empMap.get(lv.employeeId);
        return [
          emp?.employeeCode ?? '',
          emp?.fullName ?? lv.employeeId,
          lv.leaveType,
          lv.startDate,
          lv.endDate,
          lv.reason,
          lv.status,
          lv.approvedBy ?? '',
        ];
      });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Staff_Leaves.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Staff_Leaves.xlsx`, 'Staff Leaves', headers, rows);
    }
  };

  const handleExportPayroll = (format: 'csv' | 'xlsx') => {
    const headers = ['Pay Month', 'Emp Code', 'Employee Name', 'Staff Group', 'Basic', 'DA', 'HRA', 'Gross', 'PF', 'PT', 'TDS', 'Total Deductions', 'Net Salary', 'Status'];
    const rows = state.payrollRuns.map((run) => {
      const emp = empMap.get(run.employeeId);
      const calc = calculatePayrollNet(run.earnings, run.deductions);
      return [
        run.payMonth,
        emp?.employeeCode ?? '',
        emp?.fullName ?? run.employeeId,
        emp ? inferStaffGroup(emp) : 'Staff',
        run.earnings.basic,
        run.earnings.da,
        run.earnings.hra,
        calc.gross,
        run.deductions.pf,
        run.deductions.pt,
        run.deductions.tds,
        calc.totalDeductions,
        calc.netSalary,
        run.status,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Payroll_${payMonth}.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Payroll_${payMonth}.xlsx`, 'Monthly Payroll', headers, rows);
    }
  };

  const handleExportDailyRoll = (format: 'csv' | 'xlsx') => {
    if (rollSubView === 'SHIFTS') {
      const headers = ['Emp Code', 'Staff Member', 'Designation', 'Group', 'Shift', 'Duty Post', 'From Date'];
      const rows = state.staffShifts.map((sh) => {
        const emp = empMap.get(sh.employeeId);
        return [
          emp?.employeeCode ?? '',
          emp?.fullName ?? sh.employeeId,
          emp?.designation ?? '',
          emp ? inferStaffGroup(emp) : 'Staff',
          sh.shiftName,
          sh.dutyPost,
          sh.effectiveDate,
        ];
      });
      if (format === 'csv') {
        exportTableCsv(`${activeTenant.shortCode}_Staff_Shifts.csv`, headers, rows);
      } else {
        exportTableExcel(`${activeTenant.shortCode}_Staff_Shifts.xlsx`, 'Duty Shifts', headers, rows);
      }
      return;
    }
    const headers = ['Date', 'Emp Code', 'Staff Name', 'Designation', 'Group', 'Status'];
    const rows = rollFilteredStaff.map((emp) => [
      rollDate,
      emp.employeeCode,
      emp.fullName,
      emp.designation,
      inferStaffGroup(emp),
      draftRoll[emp.id] ?? existingRollByEmp.get(emp.id) ?? 'PRESENT',
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Staff_Roll_${rollDate}.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Staff_Roll_${rollDate}.xlsx`, 'Daily Staff Roll', headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            {allowedTabs
              .map((t) =>
                t === 'LEAVES'
                  ? 'Leaves'
                  : t === 'STAFF_ROLL'
                    ? 'Daily Roll'
                    : t === 'STAFF'
                      ? 'Directory'
                      : t === 'MY_PAY'
                        ? 'My Pay'
                        : 'Payroll'
              )
              .join(' · ')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'PAYROLL'
              ? 'Payroll'
              : tab === 'LEAVES'
                ? isSelfOnlyLeave
                  ? 'My Leave'
                  : 'Leaves'
                : tab === 'STAFF_ROLL'
                  ? 'Daily Roll'
                  : tab === 'MY_PAY'
                    ? 'My Pay'
                    : 'Staff'}
          </h1>
        </div>
        {allowedTabs.length > 1 && (
          <div
            role="tablist"
            aria-label="HR and Payroll modules"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ['LEAVES', isSelfOnlyLeave ? 'My Leave' : `Leaves (${state.employeeLeaves.length})`],
                ['STAFF_ROLL', 'Daily Roll'],
                ['STAFF', `Directory (${state.employees.length})`],
                ['PAYROLL', `Payroll (${state.payrollRuns.length})`],
                ['MY_PAY', 'My Pay'],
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
        )}
      </div>

      {/* TAB 1: MULTI-LEVEL LEAVE APPROVAL */}
      {tab === 'LEAVES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Apply Staff Leave</h2>
            <p className="mt-1 text-xs text-slate-500">
              Pending &rarr; HOD &rarr; Principal (auto-flags class substitution).
            </p>
            {effectiveLeaveEmpId && (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                {getLeaveBalances(effectiveLeaveEmpId).map((b) => (
                  <div key={b.type} className="flex items-center justify-between">
                    <span className="text-slate-600">{b.label}</span>
                    <span className="font-mono font-semibold text-[#167c73] tabular-nums">
                      {b.left}/{b.total}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleLeaveSubmit} className="mt-4 space-y-3" noValidate>
              {!isSelfOnlyLeave && (
                <div>
                  <label htmlFor="lv-emp" className="block text-xs font-medium text-slate-700">
                    Staff Member
                  </label>
                  <select
                    id="lv-emp"
                    value={leaveEmpId}
                    onChange={(e) => setLeaveEmpId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode} · {inferStaffGroup(emp)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="lv-type" className="block text-xs font-medium text-slate-700">
                  Leave Type
                </label>
                <select
                  id="lv-type"
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="CL">Casual Leave (CL)</option>
                  <option value="EL">Earned Leave (EL)</option>
                  <option value="MEDICAL">Medical Leave</option>
                  <option value="ON_DUTY">On-Duty (FDP / Valuation)</option>
                  <option value="STUDY">Study Leave</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lv-start" className="block text-xs font-medium text-slate-700">
                    From Date
                  </label>
                  <input
                    id="lv-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="lv-end" className="block text-xs font-medium text-slate-700">
                    To Date
                  </label>
                  <input
                    id="lv-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="lv-reason" className="block text-xs font-medium text-slate-700">
                  Reason *
                </label>
                <textarea
                  id="lv-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Purpose of leave or FDP invitation..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {leaveError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {leaveError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Submit Leave Application
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Leave Approval Queue (HOD &rarr; Principal)
                </h2>
                <p className="text-xs text-slate-500">
                  Approved leave auto-flags classes for substitution.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportLeaves('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportLeaves('xlsx')}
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
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type / Dates</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.employeeLeaves
                    .filter((lv) => !isSelfOnlyLeave || lv.employeeId === ownEmployee?.id)
                    .map((lv) => {
                      const emp = empMap.get(lv.employeeId);
                    return (
                      <tr key={lv.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {emp?.fullName}{' '}
                            {emp && (
                              <span className="ml-1 text-[11px] font-medium text-[#167c73]">
                                · {inferStaffGroup(emp)}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{lv.reason}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-slate-800">{lv.leaveType}</div>
                          <div className="font-mono text-slate-500 tabular-nums">
                            {lv.startDate} to {lv.endDate}
                          </div>
                        </td>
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
                            {lv.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {lv.status === 'PENDING' &&
                              (rolePermissions.canManageHr || state.activeRole === 'HOD') && (
                                <button
                                  type="button"
                                  onClick={() => updateLeaveStatus(lv.id, 'HOD_APPROVED')}
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  HOD Recommend
                                </button>
                              )}
                            {(lv.status === 'PENDING' || lv.status === 'HOD_APPROVED') &&
                              rolePermissions.canManageHr && (
                                <button
                                  type="button"
                                  aria-label={`Approve leave for ${emp?.fullName}`}
                                  onClick={() => updateLeaveStatus(lv.id, 'APPROVED')}
                                  className="inline-flex items-center gap-1 rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Final Approve
                                </button>
                              )}
                            {(lv.status === 'PENDING' || lv.status === 'HOD_APPROVED') &&
                              !rolePermissions.canManageHr &&
                              state.activeRole !== 'HOD' && (
                                <span className="text-xs text-slate-500">Under Review</span>
                              )}
                            {lv.status === 'APPROVED' && (
                              <span className="text-xs text-emerald-700">Timetable Flagged</span>
                            )}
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

      {/* TAB 2: EMPLOYEE SERVICE BOOK */}
      {tab === 'STAFF' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                Staff Directory ({filteredStaff.length} of {state.employees.length})
              </h2>
              <p className="text-xs text-slate-500">
                Organized across 9 campus staff groups.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {rolePermissions.canManageHr && (
                <button
                  type="button"
                  onClick={() => setShowAddStaff((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {showAddStaff ? 'Close Form' : 'Add Staff'}
                </button>
              )}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search campus staff"
                  value={staffSearch}
                  onChange={(e) => {
                    setStaffSearch(e.target.value);
                    setStaffPage(1);
                  }}
                  placeholder="Name, Code, Role..."
                  className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs"
                />
              </div>
              <select
                aria-label="Filter by Staff Group"
                value={staffGroupFilter}
                onChange={(e) => {
                  setStaffGroupFilter(e.target.value as StaffGroup | 'ALL');
                  setStaffPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Groups ({state.employees.length})</option>
                {STAFF_GROUP_CATALOG.map((entry) => (
                  <option key={entry.group} value={entry.group}>
                    {entry.group} ({groupCounts.get(entry.group) ?? 0})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter staff by department"
                value={staffDept}
                onChange={(e) => {
                  setStaffDept(e.target.value);
                  setStaffPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All {terminology.unitPlural}</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <BulkImportButton
                buttonLabel="Import Staff"
                title="Bulk Import Faculty & Staff Directory"
                description="Upload Excel (.xlsx) or CSV of teaching and non-teaching employees."
                templateBaseName={`${activeTenant.shortCode}_Staff_Directory`}
                sheetName="Staff Directory"
                columns={[
                  { key: 'employeeCode', label: 'Employee Code', aliases: ['EmpCode', 'Code', 'ID'], required: true, example: 'EMP-201' },
                  { key: 'fullName', label: 'Full Name', aliases: ['Name', 'StaffName'], required: true, example: 'Dr. Ramesh Kumar' },
                  { key: 'staffGroup', label: 'Staff Group', aliases: ['Group', 'Category'], example: 'Teaching' },
                  { key: 'designation', label: 'Designation', aliases: ['Role', 'Title'], example: 'Assistant Professor' },
                  { key: 'deptCode', label: 'Department Code', aliases: ['Department', 'Dept'], example: state.departments[0]?.code ?? '' },
                  { key: 'email', label: 'Email', example: 'ramesh@campus.edu' },
                  { key: 'phone', label: 'Phone', example: '+91 98765 43210' },
                  { key: 'basicSalary', label: 'Basic Salary', aliases: ['Basic', 'Salary'], example: '50000' },
                ]}
                validateRow={(r) => {
                  if (!r.employeeCode || !r.fullName) return { ok: false, error: 'Employee Code and Full Name are required.' };
                  const basic = Math.max(0, Number(r.basicSalary) || 35000);
                  const matchedDept = state.departments.find((d) => d.code.toLowerCase() === r.deptCode.toLowerCase() || d.name.toLowerCase() === r.deptCode.toLowerCase());
                  const validGroups = ['Teaching', 'Administration', 'Library', 'Labs', 'Hostel', 'Transport', 'Security', 'Maintenance'] as const;
                  const staffGroup = (validGroups.find((g) => g.toLowerCase() === (r.staffGroup || 'Teaching').toLowerCase()) ?? 'Teaching') as (typeof validGroups)[number];
                  return {
                    ok: true,
                    value: {
                      employeeCode: r.employeeCode.toUpperCase(),
                      fullName: r.fullName,
                      departmentId: matchedDept?.id ?? '',
                      staffGroup,
                      employmentType: 'Regular' as const,
                      designation: r.designation || 'Staff Member',
                      joiningDate: new Date().toISOString().slice(0, 10),
                      qualification: 'Verified',
                      email: r.email || `${r.employeeCode.toLowerCase()}@${activeTenant.subdomain}`,
                      phone: r.phone || `+${regionProfile.callingCode} 555 0100`,
                      basicSalary: basic,
                      da: Math.round(basic * 0.2),
                      hra: Math.round(basic * 0.15),
                      pf: Math.round(basic * 0.1),
                      pt: Math.round(basic * 0.01),
                      tds: Math.round(basic * 0.05),
                    },
                  };
                }}
                onImport={(rows) => { rows.forEach((row) => addEmployee(row)); return rows.length; }}
              />
              <button
                type="button"
                onClick={() => handleExportStaff('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportStaff('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {showAddStaff && (
            <form
              onSubmit={handleAddStaff}
              className="border-b border-slate-200 bg-slate-50/70 p-5 space-y-3"
              noValidate
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="stf-group" className="block text-xs font-medium text-slate-700">
                    Staff Group *
                  </label>
                  <select
                    id="stf-group"
                    value={empGroup}
                    onChange={(e) => {
                      const nextGroup = e.target.value as StaffGroup;
                      setEmpGroup(nextGroup);
                      const entry = STAFF_GROUP_CATALOG.find((g) => g.group === nextGroup);
                      if (entry) {
                        setEmpDesig(entry.designations[0]);
                      }
                      if (nextGroup !== 'Teaching' && nextGroup !== 'Labs') {
                        setEmpDeptId('');
                      } else if (!empDeptId && state.departments[0]) {
                        setEmpDeptId(state.departments[0].id);
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {STAFF_GROUP_CATALOG.map((entry) => (
                      <option key={entry.group} value={entry.group}>
                        {entry.group}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-desig" className="block text-xs font-medium text-slate-700">
                    Role *
                  </label>
                  <select
                    id="stf-desig"
                    value={
                      selectedGroupCatalog.designations.includes(empDesig)
                        ? empDesig
                        : selectedGroupCatalog.designations[0]
                    }
                    onChange={(e) => setEmpDesig(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {selectedGroupCatalog.designations.map((roleTitle) => (
                      <option key={roleTitle} value={roleTitle}>
                        {roleTitle}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-emp-type" className="block text-xs font-medium text-slate-700">
                    Employment
                  </label>
                  <select
                    id="stf-emp-type"
                    value={empEmployment}
                    onChange={(e) => setEmpEmployment(e.target.value as EmploymentType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {EMPLOYMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-code" className="block text-xs font-medium text-slate-700">
                    Employee Code *
                  </label>
                  <input
                    id="stf-code"
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder={`${selectedGroupCatalog.codePrefix}-01`}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="stf-name" className="block text-xs font-medium text-slate-700">
                    Full Name *
                  </label>
                  <input
                    id="stf-name"
                    type="text"
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g., Sri Ramesh Kumar"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="stf-dept" className="block text-xs font-medium text-slate-700">
                    {terminology.unitLabel}
                  </label>
                  <select
                    id="stf-dept"
                    value={empDeptId}
                    onChange={(e) => setEmpDeptId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">Campus General</option>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-qual" className="block text-xs font-medium text-slate-700">
                    Qualification / Skill
                  </label>
                  <input
                    id="stf-qual"
                    type="text"
                    value={empQual}
                    onChange={(e) => setEmpQual(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="stf-basic" className="block text-xs font-medium text-slate-700">
                    Monthly Base Salary ({regionProfile.currencySymbol.trim()})
                  </label>
                  <input
                    id="stf-basic"
                    type="number"
                    min={0}
                    value={empBasic}
                    onChange={(e) => setEmpBasic(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="stf-email" className="block text-xs font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    id="stf-email"
                    type="email"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder={`staff@${activeTenant.subdomain}`}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="stf-phone" className="block text-xs font-medium text-slate-700">
                    Phone
                  </label>
                  <input
                    id="stf-phone"
                    type="tel"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder={`+${regionProfile.callingCode} 555 0100`}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              {empError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {empError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddStaff(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#167c73] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  Add Staff Member
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Emp Code</th>
                  <th className="px-4 py-3">Name / Role</th>
                  <th className="px-4 py-3">Staff Group</th>
                  <th className="px-4 py-3">{terminology.unitShort}</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Monthly Gross</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedStaff.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                      No staff match the current filter. Adjust the Staff Group selector or click &quot;Add Staff&quot;.
                    </td>
                  </tr>
                ) : (
                  pagedStaff.map((emp) => {
                    const gross = emp.basicSalary + emp.da + emp.hra;
                    const group = inferStaffGroup(emp);
                    return (
                      <tr key={emp.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {emp.employeeCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <PersonAvatar
                              name={emp.fullName}
                              photoUrl={emp.photoUrl}
                              roleHint={group}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{emp.fullName}</div>
                              <div className="text-xs text-slate-500 truncate">
                                {emp.designation} · {emp.qualification}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium text-[#11635b]">{group}</div>
                          <div className="text-[11px] text-slate-500">
                            {emp.employmentType ?? 'Permanent'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {deptMap.get(emp.departmentId)?.code ?? 'Campus'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {emp.joiningDate}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatMoney(gross)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {rolePermissions.canManageHr && (
                            <button
                              type="button"
                              aria-label={`Remove ${emp.fullName}`}
                              onClick={() => deleteEmployee(emp.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              Remove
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
          <PaginationBar
            totalItems={filteredStaff.length}
            pageSize={PAGE_SIZE}
            currentPage={staffPage}
            onPageChange={setStaffPage}
            itemLabel="staff members"
          />
        </section>
      )}

      {/* TAB 3: PAYROLL & PAYSLIPS */}
      {tab === 'PAYROLL' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Monthly Payroll Register ({regionProfile.currencyCode} · Gross − Statutory Deductions)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportPayroll('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportPayroll('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  const rows = state.payrollRuns.filter((pr) => pr.month === payMonth).map((pr) => {
                    const emp = state.employees.find((e) => e.id === pr.employeeId);
                    return [emp?.employeeCode ?? pr.employeeId, emp?.fullName ?? '', emp?.designation ?? '', pr.month, pr.netSalary, `${activeTenant.shortCode} Salary ${pr.month}`];
                  });
                  exportTableCsv(`${activeTenant.shortCode}_Bank_Salary_Advice_${payMonth}`, ['Employee Code', 'Beneficiary Name', 'Designation', 'Month', 'Net Payable', 'Narration'], rows);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#167c73] bg-white px-2.5 py-1.5 text-xs font-medium text-[#167c73] hover:bg-[#f0f2f5] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Bank Advice CSV
              </button>
              {(rolePermissions.canManageHr || rolePermissions.canManageFinance) && (
                <>
                  <input
                    aria-label="Payroll month"
                    type="month"
                    value={payMonth}
                    onChange={(e) => setPayMonth(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => runMonthlyPayroll(payMonth)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                    Run Payroll
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Deductions</th>
                  <th className="px-4 py-3 text-right">Net Salary</th>
                  <th className="px-4 py-3 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedPayroll.map((run) => {
                  const emp = empMap.get(run.employeeId);
                  const calc = calculatePayrollNet(run.earnings, run.deductions);
                  return (
                    <tr key={run.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                        {run.payMonth}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{emp?.fullName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {emp?.employeeCode} · {emp ? inferStaffGroup(emp) : 'Staff'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {formatMoney(calc.gross)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-red-700 tabular-nums">
                        -{formatMoney(calc.totalDeductions)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(calc.netSalary)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openPayslip(run.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Payslip
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={state.payrollRuns.length}
            pageSize={PAGE_SIZE}
            currentPage={payrollPage}
            onPageChange={setPayrollPage}
            itemLabel="payslips"
          />
        </section>
      )}

      {/* TAB 4: STAFF DAILY ROLL & SHIFTS */}
      {tab === 'STAFF_ROLL' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {rollSubView === 'ROLL' ? 'Daily Staff Roll' : 'Duty Shifts'}
              </h2>
              <p className="text-xs text-slate-500">
                {rollSubView === 'ROLL'
                  ? 'Mark daily present, absent, half day, or leave for campus staff.'
                  : 'Assign Morning, Evening, or Night shifts and duty posts.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportDailyRoll('csv')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportDailyRoll('xlsx')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setRollSubView('ROLL')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    rollSubView === 'ROLL'
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daily Roll
                </button>
                <button
                  type="button"
                  onClick={() => setRollSubView('SHIFTS')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    rollSubView === 'SHIFTS'
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Shifts ({state.staffShifts.length})
                </button>
              </div>
            </div>
          </div>

          {rollSubView === 'ROLL' && (
            <>
              {rolePermissions.canManageHr && (
                <div className="border-b border-slate-200 p-4 bg-slate-50/40">
                  <BiometricSyncPanel kind="STAFF" defaultDate={rollDate} />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Staff roll date"
                    value={rollDate}
                    onChange={(e) => setRollDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <select
                    aria-label="Filter staff group for daily roll"
                    value={rollGroupFilter}
                    onChange={(e) => setRollGroupFilter(e.target.value as StaffGroup | 'ALL')}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="ALL">All Staff Groups</option>
                    {STAFF_GROUP_CATALOG.map((g) => (
                      <option key={g.group} value={g.group}>
                        {g.group}
                      </option>
                    ))}
                  </select>
                </div>
                {rolePermissions.canManageHr && (
                  <button
                    type="button"
                    onClick={() => {
                      const entries = rollFilteredStaff.map((emp) => ({
                        employeeId: emp.id,
                        status: draftRoll[emp.id] ?? existingRollByEmp.get(emp.id) ?? 'PRESENT',
                      }));
                      markStaffDailyAttendance(rollDate, entries);
                    }}
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Save Roll ({rollFilteredStaff.length})
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Staff Name / Role</th>
                      <th className="px-4 py-3">Group</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rollFilteredStaff.map((emp) => {
                      const current =
                        draftRoll[emp.id] ?? existingRollByEmp.get(emp.id) ?? 'PRESENT';
                      return (
                        <tr key={emp.id}>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                            {emp.employeeCode}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <PersonAvatar
                                name={emp.fullName}
                                photoUrl={emp.photoUrl}
                                roleHint={inferStaffGroup(emp)}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 truncate">{emp.fullName}</div>
                                <div className="text-[11px] text-slate-500 truncate">{emp.designation}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-700">
                            {inferStaffGroup(emp)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                              {(
                                [
                                  ['PRESENT', 'Present'],
                                  ['ABSENT', 'Absent'],
                                  ['HALF_DAY', 'Half Day'],
                                  ['LEAVE', 'Leave'],
                                ] as const
                              ).map(([st, lbl]) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={!rolePermissions.canManageHr}
                                  onClick={() =>
                                    setDraftRoll((prev) => ({ ...prev, [emp.id]: st }))
                                  }
                                  className={`rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ${
                                    current === st
                                      ? st === 'ABSENT'
                                        ? 'bg-red-700 text-white'
                                        : 'bg-[#167c73] text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {rollSubView === 'SHIFTS' && (
            <>
              {rolePermissions.canManageHr && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!shiftEmpId || !shiftPost.trim()) return;
                    assignStaffShift({
                      employeeId: shiftEmpId,
                      shiftName,
                      dutyPost: shiftPost.trim(),
                      effectiveDate: shiftDate,
                    });
                    setShiftPost('');
                  }}
                  className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
                >
                  <select
                    aria-label="Shift staff member"
                    value={shiftEmpId}
                    onChange={(e) => setShiftEmpId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs max-w-[220px]"
                  >
                    {state.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({inferStaffGroup(e)})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Shift time"
                    value={shiftName}
                    onChange={(e) => setShiftName(e.target.value as StaffShift['shiftName'])}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="Morning">Morning (6 AM - 2 PM)</option>
                    <option value="Evening">Evening (2 PM - 10 PM)</option>
                    <option value="Night">Night (10 PM - 6 AM)</option>
                  </select>
                  <input
                    type="text"
                    aria-label="Duty post"
                    value={shiftPost}
                    onChange={(e) => setShiftPost(e.target.value)}
                    placeholder="Duty Post (e.g., Main Gate, Girls Hostel)"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    aria-label="Shift start date"
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Save Shift
                  </button>
                </form>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Staff Member</th>
                      <th className="px-4 py-3">Group</th>
                      <th className="px-4 py-3">Shift</th>
                      <th className="px-4 py-3">Duty Post</th>
                      <th className="px-4 py-3">From Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.staffShifts.map((sh) => {
                      const emp = empMap.get(sh.employeeId);
                      return (
                        <tr key={sh.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">
                              {emp?.fullName ?? sh.employeeId}
                            </div>
                            <div className="text-xs text-slate-500">{emp?.designation}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            {emp ? inferStaffGroup(emp) : 'Staff'}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-[#167c73]">
                            {sh.shiftName}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-800">{sh.dutyPost}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                            {sh.effectiveDate}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 5: MY PAY (STRICTLY OWN PAYSLIPS, SHIFT & LEAVE BALANCE) */}
      {tab === 'MY_PAY' && ownEmployee && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <PersonAvatar
                  name={ownEmployee.fullName}
                  photoUrl={ownEmployee.photoUrl}
                  roleHint={inferStaffGroup(ownEmployee)}
                  size="md"
                />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {ownEmployee.fullName} ({ownEmployee.employeeCode})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {ownEmployee.designation} · {inferStaffGroup(ownEmployee)}
                    {(() => {
                      const sh = state.staffShifts.find((s) => s.employeeId === ownEmployee.id);
                      return sh ? ` · ${sh.shiftName} Shift (${sh.dutyPost})` : '';
                    })()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                {getLeaveBalances(ownEmployee.id).map((b) => (
                  <span key={b.type} className="text-slate-700">
                    {b.label}: <strong className="text-[#167c73]">{b.left}/{b.total}</strong>
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">My Payslips</h2>
              <p className="text-xs text-slate-500">
                Only your own salary records are shown here.
              </p>
            </div>
            {(() => {
              const myRuns = state.payrollRuns.filter((r) => r.employeeId === ownEmployee.id);
              if (myRuns.length === 0) {
                return (
                  <p className="p-5 text-xs text-slate-500">
                    No payslips generated for your account yet.
                  </p>
                );
              }
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Month</th>
                        <th className="px-4 py-3 text-right">Gross</th>
                        <th className="px-4 py-3 text-right">Deductions</th>
                        <th className="px-4 py-3 text-right">Net Pay</th>
                        <th className="px-4 py-3 text-right">Print</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {myRuns.map((run) => {
                        const calc = calculatePayrollNet(run.earnings, run.deductions);
                        return (
                          <tr key={run.id}>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              {run.payMonth}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {formatMoney(calc.gross)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-red-700 tabular-nums">
                              -{formatMoney(calc.totalDeductions)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                              {formatMoney(calc.netSalary)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => openPayslip(run.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                              >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                Print Payslip
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </section>
        </div>
      )}
    </div>
  );
};
