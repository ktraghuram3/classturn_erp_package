import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Megaphone,
  Package,
  Printer,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { LeaveType, MaterialIndent, RepairTicket } from '../types/erp';
import { calculatePayrollNet } from '../utils/erpEngine';
import { inferStaffGroup, STAFF_GROUP_CATALOG } from '../utils/instituteTerminology';
import { PersonAvatar } from './PersonAvatar';

type StaffPortalTab = 'LEAVES' | 'MATERIAL' | 'REPAIR' | 'PAYSLIPS' | 'NOTICES';

export const StaffSelfServicePortalView: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    formatMoney,
    activeEmployeeId,
    setActiveEmployeeId,
    applyEmployeeLeave,
    addMaterialIndent,
    addRepairTicket,
    setPrintableDoc,
  } = useErp();

  const [portalTab, setPortalTab] = useState<StaffPortalTab>('LEAVES');

  // Leave state
  const [leaveType, setLeaveType] = useState<LeaveType>('CL');
  const [startDate, setStartDate] = useState('2026-12-29');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [reason, setReason] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);

  // Material request state
  const [matCategory, setMatCategory] = useState<MaterialIndent['category']>('Stationery');
  const [matStoreItemId, setMatStoreItemId] = useState('');
  const [matItemName, setMatItemName] = useState('');
  const [matQty, setMatQty] = useState(2);
  const [matUnit, setMatUnit] = useState('Units');
  const [matUrgency, setMatUrgency] = useState<MaterialIndent['urgency']>('NORMAL');
  const [matPurpose, setMatPurpose] = useState('');
  const [matError, setMatError] = useState<string | null>(null);

  // Repair report state
  const [repCategory, setRepCategory] = useState<RepairTicket['category']>('Electrical');
  const [repLocation, setRepLocation] = useState('');
  const [repAssetId, setRepAssetId] = useState('');
  const [repUrgency, setRepUrgency] = useState<RepairTicket['urgency']>('NORMAL');
  const [repSummary, setRepSummary] = useState('');
  const [repError, setRepError] = useState<string | null>(null);

  const employee = useMemo(
    () => state.employees.find((e) => e.id === activeEmployeeId) ?? state.employees[0] ?? null,
    [state.employees, activeEmployeeId]
  );

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );

  const groupedEmployees = useMemo(() => {
    return STAFF_GROUP_CATALOG.map((entry) => ({
      group: entry.group,
      members: state.employees.filter((e) => inferStaffGroup(e) === entry.group),
    })).filter((g) => g.members.length > 0);
  }, [state.employees]);

  const personalLeaves = useMemo(
    () => (employee ? state.employeeLeaves.filter((l) => l.employeeId === employee.id) : []),
    [employee, state.employeeLeaves]
  );

  const personalPayslips = useMemo(
    () => (employee ? state.payrollRuns.filter((p) => p.employeeId === employee.id) : []),
    [employee, state.payrollRuns]
  );

  const personalIndents = useMemo(
    () =>
      employee
        ? state.materialIndents.filter(
            (m) =>
              m.requestedByEmployeeId === employee.id ||
              m.requestedByName.toLowerCase() === employee.fullName.toLowerCase()
          )
        : [],
    [employee, state.materialIndents]
  );

  const personalRepairs = useMemo(
    () =>
      employee
        ? state.repairTickets.filter(
            (t) => t.reportedByName.toLowerCase() === employee.fullName.toLowerCase()
          )
        : [],
    [employee, state.repairTickets]
  );

  const staffNotices = useMemo(() => {
    return state.notices
      .filter(
        (n) =>
          n.category !== 'Attendance Alert' &&
          (n.targetRoles.length === 0 ||
            n.targetRoles.some((r) => /all|staff|faculty|transport|warden|security|hr/i.test(r)))
      )
      .slice(0, 8);
  }, [state.notices]);

  if (!employee) {
    return (
      <div className="rounded-xl border border-[#dadde1] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">Staff Self-Service Portal</h1>
        <p className="mt-2 text-sm text-slate-600">
          No staff members are added in {activeTenant.name} yet. Switch to Super Admin or HR in the
          sidebar to add staff first.
        </p>
      </div>
    );
  }

  const staffGroup = inferStaffGroup(employee);
  const monthlyGross = employee.basicSalary + employee.da + employee.hra;
  const monthlyDeductions = employee.pf + employee.pt + employee.tds;
  const monthlyNet = Math.max(0, monthlyGross - monthlyDeductions);

  const ownShift = state.staffShifts.find((s) => s.employeeId === employee.id);
  const leaveQuotas: Array<{ type: LeaveType; label: string; total: number }> = [
    { type: 'CL', label: 'Casual', total: 12 },
    { type: 'EL', label: 'Earned', total: 15 },
    { type: 'MEDICAL', label: 'Medical', total: 10 },
    { type: 'ON_DUTY', label: 'On Duty', total: 10 },
  ];
  const leaveBalanceItems = leaveQuotas.map((q) => {
    const used = personalLeaves
      .filter((l) => l.status === 'APPROVED' && l.leaveType === q.type)
      .reduce((acc, l) => {
        const s = new Date(`${l.startDate}T00:00:00`);
        const e = new Date(`${l.endDate}T00:00:00`);
        const days =
          Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())
            ? 1
            : Math.max(1, Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
        return acc + days;
      }, 0);
    return { ...q, left: Math.max(0, q.total - used) };
  });

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setLeaveError('Please enter a short reason for your leave request.');
      return;
    }
    setLeaveError(null);
    applyEmployeeLeave({
      employeeId: employee.id,
      leaveType,
      startDate,
      endDate,
      reason: reason.trim(),
    });
    setReason('');
  };

  const handleStoreItemPick = (storeId: string) => {
    setMatStoreItemId(storeId);
    const picked = state.storeItems.find((s) => s.id === storeId);
    if (picked) {
      setMatItemName(picked.name);
      if (
        picked.category === 'Stationery' ||
        picked.category === 'Lab Consumables' ||
        picked.category === 'Cleaning' ||
        picked.category === 'Medical' ||
        picked.category === 'Maintenance Spares'
      ) {
        setMatCategory(picked.category);
      }
    }
  };

  const handleMaterialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matItemName.trim() || !matPurpose.trim()) {
      setMatError('Please enter item name and purpose.');
      return;
    }
    setMatError(null);
    addMaterialIndent({
      requestedByEmployeeId: employee.id,
      requestedByName: employee.fullName,
      departmentId: employee.departmentId,
      category: matCategory,
      itemName: matItemName.trim(),
      storeItemId: matStoreItemId || undefined,
      quantity: Math.max(1, Number(matQty) || 1),
      unit: matUnit.trim() || 'Units',
      urgency: matUrgency,
      purpose: matPurpose.trim(),
    });
    setMatStoreItemId('');
    setMatItemName('');
    setMatQty(2);
    setMatPurpose('');
  };

  const handleRepairSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repLocation.trim() || !repSummary.trim()) {
      setRepError('Please enter the location and problem details.');
      return;
    }
    setRepError(null);
    addRepairTicket({
      reportedByName: employee.fullName,
      reportedByRole: employee.designation,
      category: repCategory,
      location: repLocation.trim(),
      assetId: repAssetId || undefined,
      issueSummary: repSummary.trim(),
      urgency: repUrgency,
    });
    setRepLocation('');
    setRepAssetId('');
    setRepSummary('');
  };

  const openPayslipPrint = (runId: string) => {
    const run = personalPayslips.find((p) => p.id === runId);
    if (!run) return;
    const calc = calculatePayrollNet(run.earnings, run.deductions);
    setPrintableDoc({
      kind: 'PAYSLIP',
      title: `SALARY PAYSLIP — ${run.payMonth}`,
      subtitle: `${activeTenant.name} · Payroll Office`,
      serialNo: `PAY-${run.payMonth}-${employee.employeeCode}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      fields: [
        { label: 'Employee Name', value: employee.fullName },
        {
          label: 'Code / Staff Group / Role',
          value: `${employee.employeeCode} · ${staffGroup} · ${employee.designation}`,
        },
        {
          label: 'Earnings (Base + Allowances)',
          value: `${formatMoney(run.earnings.basic)} + ${formatMoney(run.earnings.da)} + ${formatMoney(run.earnings.hra)} = ${formatMoney(calc.gross)}`,
        },
        {
          label: 'Statutory Deductions',
          value: `${formatMoney(run.deductions.pf)} + ${formatMoney(run.deductions.pt)} + ${formatMoney(run.deductions.tds)} = ${formatMoney(calc.totalDeductions)}`,
        },
        { label: 'Net Payable Salary', value: formatMoney(calc.netSalary) },
        { label: 'Disbursement Status', value: run.status },
      ],
      footerNote: `Staff self-service payslip copy (${regionProfile.currencyCode}).`,
      barcodeValue: `PAY-${employee.employeeCode}-${run.payMonth}`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Staff Self-Service Header */}
      <div className="rounded-xl border border-[#b7dcd8] bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3.5">
            <PersonAvatar
              name={employee.fullName}
              photoUrl={employee.photoUrl}
              roleHint={employee.designation}
              size="lg"
            />
            <div>
              <p className="text-xs font-semibold text-[#167c73]">
                Staff Self-Service Portal · Personal Record Only
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                {employee.fullName}
              </h1>
              <p className="mt-1 text-xs text-slate-600 font-mono">
                {employee.employeeCode} · {staffGroup} · {employee.designation} ·{' '}
                {employee.employmentType ?? 'Permanent'} ·{' '}
                {deptMap.get(employee.departmentId)?.name ?? 'Campus Services'}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:items-end">
            <label htmlFor="portal-staff-switch" className="text-[11px] font-medium text-slate-500">
              Preview Staff Account
            </label>
            <select
              id="portal-staff-switch"
              value={employee.id}
              onChange={(e) => setActiveEmployeeId(e.target.value)}
              className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#167c73] focus:outline-none"
            >
              {groupedEmployees.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.members.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} — {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Personal Staff KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{ownShift ? 'My Shift' : 'Staff Group'}</span>
            <Briefcase className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {ownShift ? `${ownShift.shiftName} Shift` : staffGroup}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {ownShift ? ownShift.dutyPost : employee.designation}
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Monthly Net Pay</span>
            <Wallet className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#167c73] tabular-nums">
            {formatMoney(monthlyNet)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Gross {formatMoney(monthlyGross)}
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Leave Requests</span>
            <CalendarDays className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {personalLeaves.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {personalLeaves.filter((l) => l.status === 'APPROVED').length} approved
          </p>
        </div>

        <div className="rounded-xl border border-[#dadde1] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>My Service Tickets</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {personalIndents.length + personalRepairs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {personalIndents.length} material · {personalRepairs.length} repair
          </p>
        </div>
      </div>

      {/* Self-Service Tabs */}
      <div
        role="tablist"
        aria-label="Staff portal sections"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
      >
        {(
          [
            ['LEAVES', `My Leaves (${personalLeaves.length})`],
            ['MATERIAL', `Request Material (${personalIndents.length})`],
            ['REPAIR', `Report Repair (${personalRepairs.length})`],
            ['PAYSLIPS', `My Payslips (${personalPayslips.length})`],
            ['NOTICES', `Notices (${staffNotices.length})`],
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

      {/* TAB 1: MY LEAVES */}
      {portalTab === 'LEAVES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-[#dadde1] bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Apply Leave</h2>
            <p className="mt-1 text-xs text-slate-500">
              Submit your leave request directly to HR and Principal.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
              {leaveBalanceItems.map((b) => (
                <div key={b.type} className="flex items-center justify-between">
                  <span className="text-slate-600">{b.label}</span>
                  <span className="font-mono font-semibold text-[#167c73] tabular-nums">
                    {b.left}/{b.total}
                  </span>
                </div>
              ))}
            </div>
            <form onSubmit={handleLeaveSubmit} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="self-lv-type" className="block text-xs font-medium text-slate-700">
                  Leave Type
                </label>
                <select
                  id="self-lv-type"
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="CL">Casual Leave (CL)</option>
                  <option value="EL">Earned Leave (EL)</option>
                  <option value="MEDICAL">Medical Leave</option>
                  <option value="ON_DUTY">On-Duty</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="self-lv-start" className="block text-xs font-medium text-slate-700">
                    From Date
                  </label>
                  <input
                    id="self-lv-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="self-lv-end" className="block text-xs font-medium text-slate-700">
                    To Date
                  </label>
                  <input
                    id="self-lv-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="self-lv-reason" className="block text-xs font-medium text-slate-700">
                  Reason *
                </label>
                <textarea
                  id="self-lv-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Short reason for leave..."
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
                Submit Leave Request
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-[#dadde1] bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">My Leave History</h2>
            </div>
            {personalLeaves.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No leave applications recorded for {employee.fullName} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {personalLeaves.map((lv) => (
                  <div key={lv.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {lv.leaveType} ·{' '}
                        <span className="font-mono font-normal text-slate-600">
                          {lv.startDate} to {lv.endDate}
                        </span>
                      </p>
                      <p className="mt-0.5 text-slate-600">{lv.reason}</p>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        lv.status === 'APPROVED'
                          ? 'text-emerald-700'
                          : lv.status === 'REJECTED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {lv.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: REQUEST MATERIAL */}
      {portalTab === 'MATERIAL' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-[#dadde1] bg-white p-5">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Request Material</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Ask Stores for stationery, lab consumables, cleaning items, spares, or new equipment.
            </p>
            <form onSubmit={handleMaterialSubmit} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="self-mat-pick" className="block text-xs font-medium text-slate-700">
                  Pick from Store Catalog (Optional)
                </label>
                <select
                  id="self-mat-pick"
                  value={matStoreItemId}
                  onChange={(e) => handleStoreItemPick(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="">Custom item not in catalog...</option>
                  {state.storeItems
                    .filter((s) => s.status === 'ACTIVE')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.quantityInStock} in stock)
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="self-mat-cat" className="block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    id="self-mat-cat"
                    value={matCategory}
                    onChange={(e) => setMatCategory(e.target.value as MaterialIndent['category'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="Stationery">Stationery</option>
                    <option value="Lab Consumables">Lab Consumables</option>
                    <option value="Equipment">Equipment</option>
                    <option value="IT Spares">IT Spares</option>
                    <option value="Cleaning">Cleaning</option>
                    <option value="Medical">Medical</option>
                    <option value="Maintenance Spares">Maintenance Spares</option>
                    <option value="Event">Event</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="self-mat-urg" className="block text-xs font-medium text-slate-700">
                    Urgency
                  </label>
                  <select
                    id="self-mat-urg"
                    value={matUrgency}
                    onChange={(e) => setMatUrgency(e.target.value as MaterialIndent['urgency'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="self-mat-name" className="block text-xs font-medium text-slate-700">
                  Item Name *
                </label>
                <input
                  id="self-mat-name"
                  type="text"
                  value={matItemName}
                  onChange={(e) => setMatItemName(e.target.value)}
                  placeholder="e.g. A4 Printer Paper, Lab Gloves, HDMI Cable"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="self-mat-qty" className="block text-xs font-medium text-slate-700">
                    Quantity
                  </label>
                  <input
                    id="self-mat-qty"
                    type="number"
                    min={1}
                    value={matQty}
                    onChange={(e) => setMatQty(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="self-mat-unit" className="block text-xs font-medium text-slate-700">
                    Unit
                  </label>
                  <input
                    id="self-mat-unit"
                    type="text"
                    value={matUnit}
                    onChange={(e) => setMatUnit(e.target.value)}
                    placeholder="Reams / Boxes / Units"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="self-mat-purpose" className="block text-xs font-medium text-slate-700">
                  Purpose / Room *
                </label>
                <textarea
                  id="self-mat-purpose"
                  rows={2}
                  value={matPurpose}
                  onChange={(e) => setMatPurpose(e.target.value)}
                  placeholder="Where and why is this material needed?"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {matError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {matError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Send to Stores
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-[#dadde1] bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">My Material Requests</h2>
              <p className="text-xs text-slate-500">
                Track approval, stock issue, or purchase order progress.
              </p>
            </div>
            {personalIndents.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No material requests submitted by {employee.fullName} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {personalIndents.map((ind) => (
                  <div key={ind.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono text-[#167c73]">{ind.indentNo}</span> ·{' '}
                        {ind.itemName} ({ind.quantity} {ind.unit})
                      </p>
                      <p className="mt-0.5 text-slate-600">
                        {ind.category} · {ind.purpose}
                      </p>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        ind.status === 'ISSUED' || ind.status === 'COMPLETED'
                          ? 'text-emerald-700'
                          : ind.status === 'REJECTED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {ind.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: REPORT REPAIR */}
      {portalTab === 'REPAIR' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-[#dadde1] bg-white p-5">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Report Repair</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Log electrical, plumbing, IT, lab equipment, furniture, AC, or bus issues for
              Maintenance.
            </p>
            <form onSubmit={handleRepairSubmit} className="mt-4 space-y-3" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="self-rep-cat" className="block text-xs font-medium text-slate-700">
                    Issue Type
                  </label>
                  <select
                    id="self-rep-cat"
                    value={repCategory}
                    onChange={(e) => setRepCategory(e.target.value as RepairTicket['category'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="Electrical">Electrical</option>
                    <option value="Plumbing">Plumbing</option>
                    <option value="IT / Network">IT / Network</option>
                    <option value="Lab Equipment">Lab Equipment</option>
                    <option value="Furniture / Civil">Furniture / Civil</option>
                    <option value="AC / Cooling">AC / Cooling</option>
                    <option value="Vehicle">Vehicle</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="self-rep-urg" className="block text-xs font-medium text-slate-700">
                    Urgency
                  </label>
                  <select
                    id="self-rep-urg"
                    value={repUrgency}
                    onChange={(e) => setRepUrgency(e.target.value as RepairTicket['urgency'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="self-rep-loc" className="block text-xs font-medium text-slate-700">
                  Room / Location *
                </label>
                <input
                  id="self-rep-loc"
                  type="text"
                  value={repLocation}
                  onChange={(e) => setRepLocation(e.target.value)}
                  placeholder="e.g. Room B-204, Physics Lab, Boys Hostel Block A"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="self-rep-asset" className="block text-xs font-medium text-slate-700">
                  Tagged Equipment (Optional)
                </label>
                <select
                  id="self-rep-asset"
                  value={repAssetId}
                  onChange={(e) => setRepAssetId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="">General room / building issue...</option>
                  {state.campusAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetTag} — {a.name} ({a.location})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="self-rep-desc" className="block text-xs font-medium text-slate-700">
                  Problem Details *
                </label>
                <textarea
                  id="self-rep-desc"
                  rows={2}
                  value={repSummary}
                  onChange={(e) => setRepSummary(e.target.value)}
                  placeholder="Describe what stopped working or needs repair..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {repError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {repError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Log Repair Ticket
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-[#dadde1] bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">My Reported Repairs</h2>
              <p className="text-xs text-slate-500">
                Live assignment and resolution status from Maintenance.
              </p>
            </div>
            {personalRepairs.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No repair tickets reported by {employee.fullName} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {personalRepairs.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono text-[#167c73]">{t.ticketNo}</span> · {t.category}{' '}
                        at {t.location}
                      </p>
                      <p className="mt-0.5 text-slate-600">{t.issueSummary}</p>
                      {t.assignedToName && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Assigned to: {t.assignedToName}
                        </p>
                      )}
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        t.status === 'CLOSED' || t.status === 'FIXED'
                          ? 'text-emerald-700'
                          : t.status === 'WAITING_PARTS'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: MY PAYSLIPS */}
      {portalTab === 'PAYSLIPS' && (
        <section className="rounded-xl border border-[#dadde1] bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">My Salary Payslips</h2>
            <p className="text-xs text-slate-500">
              Only payslips issued to {employee.employeeCode} are shown here.
            </p>
          </div>
          {personalPayslips.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              No monthly payroll runs generated for this staff record yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Month</th>
                    <th className="px-4 py-2.5 text-right">Gross</th>
                    <th className="px-4 py-2.5 text-right">Deductions</th>
                    <th className="px-4 py-2.5 text-right">Net Pay</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Copy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {personalPayslips.map((run) => {
                    const calc = calculatePayrollNet(run.earnings, run.deductions);
                    return (
                      <tr key={run.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {run.payMonth}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {formatMoney(calc.gross)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-red-700 tabular-nums">
                          -{formatMoney(calc.totalDeductions)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                          {formatMoney(calc.netSalary)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">{run.status}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openPayslipPrint(run.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                            Payslip
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: CAMPUS NOTICES */}
      {portalTab === 'NOTICES' && (
        <section className="rounded-xl border border-[#dadde1] bg-white p-5">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Campus Notices</h2>
          </div>
          {staffNotices.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No campus notices posted yet.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-200">
              {staffNotices.map((n) => (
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
      )}
    </div>
  );
};
