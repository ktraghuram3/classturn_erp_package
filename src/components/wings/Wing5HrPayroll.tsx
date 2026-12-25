import React, { useEffect, useMemo, useState } from 'react';
import { Check, Printer, Search, Trash2, UserPlus, Wallet } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { LeaveType } from '../../types/erp';
import { calculatePayrollNet } from '../../utils/erpEngine';
import { PaginationBar } from '../PaginationBar';

type Wing5Tab = 'STAFF' | 'LEAVES' | 'PAYROLL';

export const Wing5HrPayroll: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    formatMoney,
    addEmployee,
    deleteEmployee,
    applyEmployeeLeave,
    updateLeaveStatus,
    runMonthlyPayroll,
    setPrintableDoc,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const validTabs: Wing5Tab[] = ['STAFF', 'LEAVES', 'PAYROLL'];
  const [tab, setTabState] = useState<Wing5Tab>(() =>
    activeSubTab && validTabs.includes(activeSubTab as Wing5Tab)
      ? (activeSubTab as Wing5Tab)
      : 'STAFF'
  );

  useEffect(() => {
    if (activeSubTab && validTabs.includes(activeSubTab as Wing5Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing5Tab);
    }
  }, [activeSubTab]);

  const setTab = (next: Wing5Tab) => {
    setTabState(next);
    setActiveSubTab(next);
  };
  const [leaveEmpId, setLeaveEmpId] = useState(state.employees[0]?.id ?? '');
  const [leaveType, setLeaveType] = useState<LeaveType>('CL');
  const [startDate, setStartDate] = useState('2026-12-29');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [reason, setReason] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [payMonth, setPayMonth] = useState('2026-12');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffDept, setStaffDept] = useState('ALL');
  const [staffPage, setStaffPage] = useState(1);
  const [payrollPage, setPayrollPage] = useState(1);

  // Add Staff form
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [empDeptId, setEmpDeptId] = useState(state.departments[0]?.id ?? '');
  const [empDesig, setEmpDesig] = useState('Lecturer / Teacher');
  const [empQual, setEmpQual] = useState('M.Sc / M.Tech');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empBasic, setEmpBasic] = useState('4500');
  const [empError, setEmpError] = useState<string | null>(null);

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return state.employees.filter((e) => {
      if (staffDept !== 'ALL' && e.departmentId !== staffDept) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q)
      );
    });
  }, [state.employees, staffSearch, staffDept]);

  const PAGE_SIZE = 20;
  const pagedStaff = filteredStaff.slice((staffPage - 1) * PAGE_SIZE, staffPage * PAGE_SIZE);
  const pagedPayroll = state.payrollRuns.slice(
    (payrollPage - 1) * PAGE_SIZE,
    payrollPage * PAGE_SIZE
  );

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
      departmentId: empDeptId || state.departments[0]?.id || '',
      designation: empDesig.trim() || 'Faculty / Teacher',
      joiningDate: new Date().toISOString().slice(0, 10),
      qualification: empQual.trim() || 'Postgraduate',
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
    const effectiveEmp = leaveEmpId || state.employees[0]?.id;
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
      fields: [
        { label: 'Employee Name', value: emp?.fullName ?? run.employeeId },
        { label: 'Employee Code / Designation', value: `${emp?.employeeCode ?? ''} · ${emp?.designation ?? ''}` },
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Staff Directory · Leaves · Monthly Payroll
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'PAYROLL' ? 'Payroll' : tab === 'LEAVES' ? 'Leaves' : 'Staff'}
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="HR and Payroll modules"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['LEAVES', `Leaves (${state.employeeLeaves.length})`],
              ['STAFF', `Directory (${state.employees.length})`],
              ['PAYROLL', `Payroll (${state.payrollRuns.length})`],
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

      {/* TAB 1: MULTI-LEVEL LEAVE APPROVAL */}
      {tab === 'LEAVES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Apply Staff Leave</h2>
            <p className="mt-1 text-xs text-slate-500">
              Pending &rarr; HOD &rarr; Principal (auto-flags class substitution).
            </p>
            <form onSubmit={handleLeaveSubmit} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="lv-emp" className="block text-xs font-medium text-slate-700">
                  Faculty / Staff Member
                </label>
                <select
                  id="lv-emp"
                  value={leaveEmpId}
                  onChange={(e) => setLeaveEmpId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  {state.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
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
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Leave Approval Queue (HOD &rarr; Principal)
              </h2>
              <p className="text-xs text-slate-500">
                Approved leave auto-flags classes for substitution.
              </p>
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
                  {state.employeeLeaves.map((lv) => {
                    const emp = empMap.get(lv.employeeId);
                    return (
                      <tr key={lv.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{emp?.fullName}</div>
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
                            {lv.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => updateLeaveStatus(lv.id, 'HOD_APPROVED')}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                              >
                                HOD Recommend
                              </button>
                            )}
                            {(lv.status === 'PENDING' || lv.status === 'HOD_APPROVED') && (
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
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {terminology.staffLabel} Service Book ({state.employees.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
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
                  aria-label="Search faculty and staff"
                  value={staffSearch}
                  onChange={(e) => {
                    setStaffSearch(e.target.value);
                    setStaffPage(1);
                  }}
                  placeholder="Name, Code, Designation..."
                  className="w-48 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs"
                />
              </div>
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
                  <label htmlFor="stf-code" className="block text-xs font-medium text-slate-700">
                    Employee Code *
                  </label>
                  <input
                    id="stf-code"
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="TCH-01"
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
                    placeholder="e.g., Ms. Clara Chen"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="stf-dept" className="block text-xs font-medium text-slate-700">
                    {terminology.unitLabel}
                  </label>
                  <select
                    id="stf-dept"
                    value={empDeptId || state.departments[0]?.id || ''}
                    onChange={(e) => setEmpDeptId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">General / Admin</option>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-desig" className="block text-xs font-medium text-slate-700">
                    Designation / Role
                  </label>
                  <input
                    id="stf-desig"
                    type="text"
                    value={empDesig}
                    onChange={(e) => setEmpDesig(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="stf-qual" className="block text-xs font-medium text-slate-700">
                    Qualification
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
                  Onboard Staff Member
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Emp Code</th>
                  <th className="px-4 py-3">Name / Qualification</th>
                  <th className="px-4 py-3">{terminology.unitShort}</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Monthly Gross</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedStaff.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      No staff onboarded yet. Click &quot;Add Staff&quot; above to add teachers, faculty, or office staff.
                    </td>
                  </tr>
                ) : (
                  pagedStaff.map((emp) => {
                    const gross = emp.basicSalary + emp.da + emp.hra;
                    return (
                      <tr key={emp.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {emp.employeeCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{emp.fullName}</div>
                          <div className="text-xs text-slate-500">
                            {emp.designation} · {emp.qualification}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {deptMap.get(emp.departmentId)?.code ?? 'General'}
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
            <div className="flex items-center gap-2">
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
                        <div className="font-mono text-xs text-slate-500">{emp?.employeeCode}</div>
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
    </div>
  );
};
