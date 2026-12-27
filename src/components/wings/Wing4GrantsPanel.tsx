import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Download, Plus } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { ScholarshipGrant } from '../../types/erp';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';

const GRANT_TYPE_LABELS: Record<ScholarshipGrant['grantType'], string> = {
  GOVT_AID: 'Govt Aid / Reimbursement',
  MERIT: 'Merit Scholarship',
  NEED_BURSARY: 'Need Bursary',
  SPONSOR: 'External Sponsor',
};

export const Wing4GrantsPanel: React.FC = () => {
  const {
    state,
    activeTenant,
    rolePermissions,
    formatMoney,
    addScholarship,
    updateScholarshipStatus,
  } = useErp();

  const [studentId, setStudentId] = useState(state.students[0]?.id ?? '');
  const [schemeName, setSchemeName] = useState('');
  const [grantType, setGrantType] = useState<ScholarshipGrant['grantType']>('GOVT_AID');
  const [applicationNo, setApplicationNo] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<ScholarshipGrant['status']>('APPROVED');

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );

  const totalProtected = useMemo(
    () =>
      state.scholarships
        .filter((g) => g.status === 'APPROVED' || g.status === 'DISBURSED')
        .reduce((acc, g) => acc + g.amount, 0),
    [state.scholarships]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!studentId || !schemeName.trim() || !amt || amt <= 0) return;
    addScholarship({
      studentId,
      schemeName: schemeName.trim(),
      grantType,
      applicationNo:
        applicationNo.trim() || `AID-${new Date().getFullYear()}-${state.scholarships.length + 101}`,
      amount: amt,
      status,
      academicYear: activeTenant.academicYear,
    });
    setSchemeName('');
    setApplicationNo('');
    setAmount('');
  };

  const handleExportGrants = (format: 'csv' | 'xlsx') => {
    const headers = ['Roll No', 'Student Name', 'Scheme / Sponsor', 'Category', 'Application Ref', 'Academic Year', 'Grant Amount', 'Status'];
    const rows = state.scholarships.map((g) => {
      const stu = studentMap.get(g.studentId);
      return [
        stu?.pinOrRollNo ?? '',
        stu?.fullName ?? g.studentId,
        g.schemeName,
        GRANT_TYPE_LABELS[g.grantType],
        g.applicationNo,
        g.academicYear,
        g.amount,
        g.status,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Scholarships_Grants.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Scholarships_Grants.xlsx`, 'Scholarships', headers, rows);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
            <Award className="h-4 w-4" aria-hidden="true" />
            Grants, Scholarships and Sponsor Fee Split
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Approved government aid, bursaries, and sponsor shares are separated from the student balance so delayed grant payouts never block Exam Hall Tickets.
          </p>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-[11px] text-slate-500">Approved Grant Pool</p>
          <p className="font-mono text-xl font-bold text-[#167c73] tabular-nums">
            {formatMoney(totalProtected)}
          </p>
        </div>
      </div>

      {rolePermissions.canManageFinance && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">Record New Grant or Scholarship</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <label htmlFor="grant-student" className="block text-xs font-medium text-slate-700">
                Student
              </label>
              <select
                id="grant-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {state.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.pinOrRollNo} · {s.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="grant-scheme" className="block text-xs font-medium text-slate-700">
                Scheme / Sponsor Name
              </label>
              <input
                id="grant-scheme"
                type="text"
                required
                value={schemeName}
                onChange={(e) => setSchemeName(e.target.value)}
                placeholder="e.g., State ePASS / Pell Grant / Merit Bursary"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="grant-type" className="block text-xs font-medium text-slate-700">
                Type
              </label>
              <select
                id="grant-type"
                value={grantType}
                onChange={(e) => setGrantType(e.target.value as ScholarshipGrant['grantType'])}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {Object.entries(GRANT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="grant-amount" className="block text-xs font-medium text-slate-700">
                Grant Amount
              </label>
              <input
                id="grant-amount"
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="15000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <div>
                <label htmlFor="grant-app-no" className="block text-xs font-medium text-slate-700">
                  Application / Ref No
                </label>
                <input
                  id="grant-app-no"
                  type="text"
                  value={applicationNo}
                  onChange={(e) => setApplicationNo(e.target.value)}
                  placeholder="Optional reference ID"
                  className="mt-1 w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="grant-status" className="block text-xs font-medium text-slate-700">
                  Initial Status
                </label>
                <select
                  id="grant-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ScholarshipGrant['status'])}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value="APPLIED">Applied (Pending)</option>
                  <option value="APPROVED">Approved (Protects Hall Ticket)</option>
                  <option value="DISBURSED">Disbursed / Received</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Grant
            </button>
          </div>
        </form>
      )}

      {/* Grants Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Scholarships and Grants Register ({state.scholarships.length})
          </h2>
          <div className="flex items-center gap-2">
            <BulkImportButton
                buttonLabel="Import Grants"
                title="Bulk Import Scholarships & Grants"
                description="Upload Excel (.xlsx) or CSV sanction list mapped to student Roll Numbers."
                templateBaseName={`${activeTenant.shortCode}_Scholarships_Grants`}
                sheetName="Scholarships"
                columns={[
                  { key: 'rollNo', label: 'Roll No', aliases: ['PIN', 'StudentId', 'RollNumber'], required: true, example: state.students[0]?.pinOrRollNo ?? '23001-CM-001' },
                  { key: 'schemeName', label: 'Scheme Name', aliases: ['Scheme', 'Scholarship'], required: true, example: 'State Merit Scholarship' },
                  { key: 'grantType', label: 'Grant Type', aliases: ['Type'], example: 'GOVERNMENT' },
                  { key: 'applicationNo', label: 'Application No', aliases: ['RefNo'], example: 'AID-2026-501' },
                  { key: 'amount', label: 'Amount', required: true, example: '15000' },
                  { key: 'status', label: 'Status', example: 'APPROVED' },
                ]}
                validateRow={(r, rowNum) => {
                  const stu = state.students.find((s) => s.pinOrRollNo.toLowerCase() === r.rollNo.toLowerCase());
                  if (!stu) return { ok: false, error: `Unknown Roll No "${r.rollNo}".` };
                  const amt = Number(r.amount);
                  if (!r.schemeName || !Number.isFinite(amt) || amt <= 0) return { ok: false, error: 'Scheme Name and positive Amount are required.' };
                  const gTypes = ['GOVERNMENT', 'MERIT', 'FEE_WAIVER', 'RESEARCH_GRANT'] as const;
                  const gt = (gTypes.find((g) => g === r.grantType.toUpperCase()) ?? 'GOVERNMENT') as (typeof gTypes)[number];
                  const statuses = ['APPLIED', 'VERIFIED', 'APPROVED', 'DISBURSED'] as const;
                  const st = (statuses.find((s) => s === r.status.toUpperCase()) ?? 'APPLIED') as (typeof statuses)[number];
                  return { ok: true, value: { studentId: stu.id, schemeName: r.schemeName, grantType: gt, applicationNo: r.applicationNo || `AID-${new Date().getFullYear()}-${rowNum}`, amount: amt, status: st, academicYear: activeTenant.academicYear } };
                }}
                onImport={(rows) => { rows.forEach((row) => addScholarship(row)); return rows.length; }}
              />
              <button
              type="button"
              onClick={() => handleExportGrants('csv')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportGrants('xlsx')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Excel
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Scheme / Ref</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Grant Share</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {state.scholarships.map((g) => {
              const stu = studentMap.get(g.studentId);
              return (
                <tr key={g.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">
                      {stu?.fullName ?? g.studentId}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">{stu?.pinOrRollNo}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{g.schemeName}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {g.applicationNo} · AY {g.academicYear}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{GRANT_TYPE_LABELS[g.grantType]}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#167c73] tabular-nums">
                    {formatMoney(g.amount)}
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    <span
                      className={
                        g.status === 'DISBURSED'
                          ? 'text-emerald-700'
                          : g.status === 'APPROVED'
                            ? 'text-[#167c73]'
                            : g.status === 'REJECTED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                      }
                    >
                      {g.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {rolePermissions.canManageFinance ? (
                      <div className="inline-flex items-center gap-1.5">
                        {g.status === 'APPLIED' && (
                          <button
                            type="button"
                            onClick={() => updateScholarshipStatus(g.id, 'APPROVED')}
                            className="rounded-md bg-[#167c73] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#11635b]"
                          >
                            Approve
                          </button>
                        )}
                        {(g.status === 'APPLIED' || g.status === 'APPROVED') && (
                          <button
                            type="button"
                            onClick={() => updateScholarshipStatus(g.id, 'DISBURSED')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Disbursed
                          </button>
                        )}
                        {g.status !== 'REJECTED' && g.status !== 'DISBURSED' && (
                          <button
                            type="button"
                            onClick={() => updateScholarshipStatus(g.id, 'REJECTED')}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">Read-only</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {state.scholarships.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No scholarship or sponsor grants recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
};
