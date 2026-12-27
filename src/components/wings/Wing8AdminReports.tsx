import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Cloud,
  Download,
  Globe,
  LogIn,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import {
  AccreditationFramework,
  CurrencyCode,
  GradingScale,
  InstituteType,
  RegionCode,
  SubscriptionStatus,
  WingCode,
} from '../../types/erp';
import { generateCsv, promoteAcademicCohort } from '../../utils/erpEngine';
import {
  ACCREDITATION_LABELS,
  CURRENCY_META,
  REGION_PROFILES,
} from '../../utils/globalLocale';
import { triggerFileDownload } from '../../utils/downloads';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { Wing8MasterSetup } from './Wing8MasterSetup';
import { Wing8DataSafetyVault } from './Wing8DataSafetyVault';
import { Wing8WebsiteCmsPanel } from './Wing8WebsiteCmsPanel';

type Wing8Tab =
  | 'SETUP_MASTERS'
  | 'WEBSITE'
  | 'HOLIDAYS'
  | 'REGION'
  | 'SUBSCRIPTIONS'
  | 'CAMPUSES'
  | 'REPORT_BUILDER'
  | 'AUDIT_LOGS'
  | 'DATA_PORTABILITY'
  | 'RESTORE'
  | 'ROLLOVER';

type ReportTable = 'students' | 'feeDues' | 'employees' | 'auditLogs';

const MODULE_SHORT_LABELS: Record<WingCode, string> = {
  WING_1: 'Admissions',
  WING_2: 'Academics',
  WING_3: 'Exams',
  WING_4: 'Finance',
  WING_5: 'Staff',
  WING_6: 'Campus',
  WING_7: 'Notices',
  WING_8: 'Settings',
};

const TABLE_COLUMNS: Record<ReportTable, Array<{ key: string; label: string }>> = {
  students: [
    { key: 'pinOrRollNo', label: 'Roll No' },
    { key: 'fullName', label: 'Student Name' },
    { key: 'apaarId', label: 'APAAR ID' },
    { key: 'semester', label: 'Semester' },
    { key: 'cgpa', label: 'CGPA' },
    { key: 'status', label: 'Status' },
  ],
  feeDues: [
    { key: 'studentId', label: 'Student ID' },
    { key: 'categoryName', label: 'Fee Category' },
    { key: 'amountDue', label: 'Amount Due' },
    { key: 'amountPaid', label: 'Amount Paid' },
    { key: 'status', label: 'Status' },
  ],
  employees: [
    { key: 'employeeCode', label: 'Emp Code' },
    { key: 'fullName', label: 'Full Name' },
    { key: 'designation', label: 'Designation' },
    { key: 'qualification', label: 'Qualification' },
    { key: 'basicSalary', label: 'Basic Salary' },
  ],
  auditLogs: [
    { key: 'createdAt', label: 'Timestamp' },
    { key: 'actorRole', label: 'Role' },
    { key: 'moduleWing', label: 'Module' },
    { key: 'action', label: 'Action' },
    { key: 'summary', label: 'Summary' },
  ],
};

export const Wing8AdminReports: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    formatMoney,
    activeSubscriptions,
    authUser,
    cloudSyncStatus,
    cloudSyncError,
    lastCloudSyncAt,
    signInWithGoogle,
    syncNowToCloud,
    runAcademicYearRollover,
    toggleWingSubscription,
    updateTenantRegion,
    addTenant,
    addHoliday,
    deleteHoliday,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allTabs: Wing8Tab[] = [
    'SETUP_MASTERS',
    'WEBSITE',
    'HOLIDAYS',
    'REGION',
    'SUBSCRIPTIONS',
    'CAMPUSES',
    'REPORT_BUILDER',
    'AUDIT_LOGS',
    'DATA_PORTABILITY',
    'RESTORE',
    'ROLLOVER',
  ];

  const allowedTabs = useMemo<Wing8Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_8;
    if (!allowed || allowed.length === 0) return allTabs;
    const filtered = allTabs.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : allTabs;
  }, [rolePermissions]);

  const [tab, setTabState] = useState<Wing8Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing8Tab)
      ? (activeSubTab as Wing8Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing8Tab)) {
      if (activeSubTab !== tab) setTabState(activeSubTab as Wing8Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

  const setTab = (next: Wing8Tab) => {
    if (!allowedTabs.includes(next)) return;
    setTabState(next);
    setActiveSubTab(next);
  };
  const [maxSemester, setMaxSemester] = useState<number>(6);
  const [confirmRollover, setConfirmRollover] = useState(false);

  // Holiday form state
  const [holDate, setHolDate] = useState('2027-01-26');
  const [holTitle, setHolTitle] = useState('');
  const [holKind, setHolKind] = useState<'HOLIDAY' | 'EXAM' | 'EVENT'>('HOLIDAY');

  // New Tenant form
  const [tenantName, setTenantName] = useState('');
  const [tenantCode, setTenantCode] = useState('');
  const [tenantSubdomain, setTenantSubdomain] = useState('');
  const [tenantCity, setTenantCity] = useState('');
  const [tenantRegion, setTenantRegion] = useState<RegionCode>('US');
  const [tenantType, setTenantType] = useState<InstituteType>('UNIVERSITY');
  const [tenantError, setTenantError] = useState<string | null>(null);

  // Custom Report Builder
  const [reportTable, setReportTable] = useState<ReportTable>('students');
  const [selectedCols, setSelectedCols] = useState<string[]>([
    'pinOrRollNo',
    'fullName',
    'apaarId',
    'cgpa',
    'status',
  ]);
  const [filterText, setFilterText] = useState('');
  const [reportPage, setReportPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);

  const monthlySuiteTotal = useMemo(
    () =>
      activeSubscriptions
        .filter((s) => s.status === 'ACTIVE' || s.status === 'TRIAL')
        .reduce((sum, s) => sum + s.monthlyPriceInr, 0),
    [activeSubscriptions]
  );

  const rolloverPreview = useMemo(
    () => promoteAcademicCohort(state.students, activeTenant.academicYear, maxSemester),
    [state.students, activeTenant.academicYear, maxSemester]
  );

  const handleSelectReportTable = (table: ReportTable) => {
    setReportTable(table);
    setSelectedCols(TABLE_COLUMNS[table].map((c) => c.key));
    setReportPage(1);
  };

  const toggleColumn = (colKey: string) => {
    setSelectedCols((prev) =>
      prev.includes(colKey)
        ? prev.length > 1
          ? prev.filter((k) => k !== colKey)
          : prev
        : [...prev, colKey]
    );
  };

  const reportRows = useMemo(() => {
    const raw = state[reportTable] as unknown as Array<Record<string, unknown>>;
    const q = filterText.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((row) =>
      selectedCols.some((col) => String(row[col] ?? '').toLowerCase().includes(q))
    );
  }, [state, reportTable, filterText, selectedCols]);

  const tableColumns = useMemo(
    () => ({
      ...TABLE_COLUMNS,
      students: TABLE_COLUMNS.students.map((c) =>
        c.key === 'apaarId' ? { ...c, label: regionProfile.studentIdLabel } : c
      ),
    }),
    [regionProfile.studentIdLabel]
  );

  const handleExportCustomReport = () => {
    const colMeta = tableColumns[reportTable].filter((c) => selectedCols.includes(c.key));
    const headers = colMeta.map((c) => c.label);
    const rows = reportRows.map((r) => colMeta.map((c) => r[c.key] ?? ''));
    triggerFileDownload(
      `${activeTenant.shortCode}_CustomReport_${reportTable}.csv`,
      generateCsv(headers, rows),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportCustomReportExcel = () => {
    const colMeta = tableColumns[reportTable].filter((c) => selectedCols.includes(c.key));
    const headers = colMeta.map((c) => c.label);
    const rows = reportRows.map((r) =>
      colMeta.map((c) => {
        const val = r[c.key];
        return typeof val === 'number' || typeof val === 'boolean' || typeof val === 'string'
          ? val
          : val == null
            ? ''
            : String(val);
      })
    );
    exportTableExcel(
      `${activeTenant.shortCode}_CustomReport_${reportTable}`,
      reportTable,
      headers,
      rows
    );
  };

  const handleApplyRegionPreset = (nextRegion: RegionCode) => {
    const preset = REGION_PROFILES[nextRegion];
    updateTenantRegion({
      regionCode: preset.regionCode,
      countryName: preset.countryName,
      currencyCode: preset.currencyCode,
      locale: preset.locale,
      callingCode: preset.callingCode,
      gradingScale: preset.gradingScale,
      accreditationFramework: preset.accreditationFramework,
      studentIdLabel: preset.studentIdLabel,
    });
  };

  const handleCreateTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantName.trim() || !tenantSubdomain.trim()) {
      setTenantError('Institute name and custom subdomain are required.');
      return;
    }
    setTenantError(null);
    const preset = REGION_PROFILES[tenantRegion] ?? REGION_PROFILES.GLOBAL;
    addTenant({
      name: tenantName.trim(),
      shortCode: (tenantCode.trim() || tenantName.slice(0, 4)).toUpperCase(),
      subdomain: tenantSubdomain.trim().toLowerCase(),
      city: tenantCity.trim() || preset.countryName,
      instituteType: tenantType,
      regionCode: tenantRegion,
    });
    setTenantName('');
    setTenantCode('');
    setTenantSubdomain('');
    setTenantCity('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Setup · Modules · Reports · Audit · Backups
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'REPORT_BUILDER'
              ? 'Reports'
              : tab === 'DATA_PORTABILITY'
                ? 'Backup'
                : tab === 'RESTORE'
                  ? 'Restore'
                  : tab === 'ROLLOVER'
                    ? 'Rollover'
                    : tab === 'AUDIT_LOGS'
                      ? 'Audit Logs'
                      : tab === 'REGION'
                        ? 'Region'
                        : tab === 'SUBSCRIPTIONS'
                          ? 'Modules'
                          : tab === 'CAMPUSES'
                            ? 'Campuses'
                            : tab === 'HOLIDAYS'
                              ? 'Holidays'
                              : tab === 'WEBSITE'
                                ? 'Public Website'
                                : 'Settings'}
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Settings and backup tabs"
          className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['SETUP_MASTERS', 'Setup'],
              ['WEBSITE', 'Website'],
              ['HOLIDAYS', `Holidays (${state.holidays.length})`],
              ['REGION', 'Region'],
              ['SUBSCRIPTIONS', 'Modules'],
              ['CAMPUSES', 'Campuses'],
              ['REPORT_BUILDER', 'Reports'],
              ['AUDIT_LOGS', `Audit Logs (${state.auditLogs.length})`],
              ['DATA_PORTABILITY', 'Backup'],
              ['RESTORE', 'Restore'],
              ['ROLLOVER', 'Rollover'],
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

      {/* TAB 0: UNIVERSAL INSTITUTE SETUP WIZARD & MASTER DATA CRUD */}
      {tab === 'SETUP_MASTERS' && <Wing8MasterSetup />}

      {/* TAB 0B: CAMPUS CALENDAR & HOLIDAYS */}
      {tab === 'HOLIDAYS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Campus Holidays Calendar</h2>
              <p className="text-xs text-slate-500">
                Add official holidays, exam dates, and campus events shown across Noticeboard and Overview.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <BulkImportButton
                buttonLabel="Import Excel/CSV"
                title="Bulk Import Academic Holidays"
                description="Upload Excel (.xlsx) or CSV with annual holidays and exam breaks."
                templateBaseName={`${activeTenant.shortCode}_Holidays_Calendar`}
                sheetName="Holidays"
                columns={[
                  { key: 'date', label: 'Date', required: true, example: '2026-08-15' },
                  { key: 'title', label: 'Title', aliases: ['Holiday', 'Name'], required: true, example: 'Independence Day' },
                  { key: 'kind', label: 'Type', aliases: ['Kind', 'Category'], example: 'PUBLIC' },
                ]}
                validateRow={(r) => {
                  if (!r.date || !r.title) return { ok: false, error: 'Date and Title are required.' };
                  const k = r.kind.toUpperCase();
                  const kind: 'PUBLIC' | 'FESTIVAL' | 'ACADEMIC_BREAK' = k === 'FESTIVAL' ? 'FESTIVAL' : k === 'ACADEMIC_BREAK' ? 'ACADEMIC_BREAK' : 'PUBLIC';
                  return { ok: true, value: { date: r.date, title: r.title, kind } };
                }}
                onImport={(rows) => { rows.forEach((row) => addHoliday(row)); return rows.length; }}
              />
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Holidays_Calendar`,
                    ['Date', 'Title', 'Type'],
                    state.holidays.map((h) => [h.date, h.title, h.kind])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableExcel(
                    `${activeTenant.shortCode}_Holidays_Calendar`,
                    'Holidays',
                    ['Date', 'Title', 'Type'],
                    state.holidays.map((h) => [h.date, h.title, h.kind])
                  )
                }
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
              if (!holTitle.trim() || !holDate) return;
              addHoliday({
                date: holDate,
                title: holTitle.trim(),
                kind: holKind,
              });
              setHolTitle('');
            }}
            className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
          >
            <input
              type="date"
              aria-label="Holiday date"
              value={holDate}
              onChange={(e) => setHolDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              aria-label="Holiday or event name"
              value={holTitle}
              onChange={(e) => setHolTitle(e.target.value)}
              placeholder="Holiday or Event name (e.g., Republic Day, Annual Sports Day) *"
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Calendar date type"
              value={holKind}
              onChange={(e) => setHolKind(e.target.value as 'HOLIDAY' | 'EXAM' | 'EVENT')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="HOLIDAY">Holiday</option>
              <option value="EXAM">Exam Date</option>
              <option value="EVENT">Campus Event</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              Add Date
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.holidays.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {h.date}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{h.title}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#167c73]">
                      {h.kind === 'HOLIDAY' ? 'Holiday' : h.kind === 'EXAM' ? 'Exam' : 'Event'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteHoliday(h.id)}
                        className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 1A: GLOBAL REGION, CURRENCY, GRADING, ACCREDITATION */}
      {tab === 'REGION' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Globe className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Region, Currency, Grading ({activeTenant.shortCode})
                </h2>
                <p className="text-xs text-slate-500">
                  Currency, grading, accreditation, and exports update across all modules.
                </p>
              </div>
            </div>
              <div className="text-right text-xs text-slate-500 shrink-0">
                <div className="font-medium text-slate-800">{regionProfile.paymentRailLabel}</div>
                <div>{regionProfile.accountingPrimaryLabel}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="cfg-region" className="block text-xs font-medium text-slate-700">
                  Country / Region Preset
                </label>
                <select
                  id="cfg-region"
                  value={regionProfile.regionCode}
                  onChange={(e) => handleApplyRegionPreset(e.target.value as RegionCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(REGION_PROFILES) as RegionCode[]).map((code) => (
                    <option key={code} value={code}>
                      {REGION_PROFILES[code].countryName} ({code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cfg-currency" className="block text-xs font-medium text-slate-700">
                  Accounting Currency
                </label>
                <select
                  id="cfg-currency"
                  value={regionProfile.currencyCode}
                  onChange={(e) =>
                    updateTenantRegion({ currencyCode: e.target.value as CurrencyCode })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cfg-grading" className="block text-xs font-medium text-slate-700">
                  Grading System
                </label>
                <select
                  id="cfg-grading"
                  value={regionProfile.gradingScale}
                  onChange={(e) =>
                    updateTenantRegion({ gradingScale: e.target.value as GradingScale })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                >
                  <option value="GPA_10">10-Point CBCS (O–F · India / South Asia)</option>
                  <option value="GPA_4">4.0 GPA Scale (A–F · US / International)</option>
                  <option value="UK_HONOURS">UK Honours (1st / 2:1 / 2:2 / 3rd)</option>
                  <option value="ECTS">ECTS Bologna Scale (A–F · Europe)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-accred" className="block text-xs font-medium text-slate-700">
                  Accreditation Framework
                </label>
                <select
                  id="cfg-accred"
                  value={regionProfile.accreditationFramework}
                  onChange={(e) =>
                    updateTenantRegion({
                      accreditationFramework: e.target.value as AccreditationFramework,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(ACCREDITATION_LABELS) as AccreditationFramework[]).map((fw) => (
                    <option key={fw} value={fw}>
                      {ACCREDITATION_LABELS[fw].full}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
      )}

      {/* TAB 1B: MODULAR SUBSCRIPTIONS */}
      {tab === 'SUBSCRIPTIONS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Active Modules ({activeTenant.shortCode})
              </h2>
                  <p className="text-xs text-slate-500">
                    Enable or pause modules per campus.
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-slate-500 whitespace-nowrap">Active Monthly Plan</div>
                  <div className="font-mono text-base font-semibold text-[#167c73] tabular-nums whitespace-nowrap">
                    {formatMoney(monthlySuiteTotal)} / mo
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Module</th>
                      <th className="px-4 py-3 text-right">Tier Price</th>
                      <th className="px-4 py-3">Valid Until</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeSubscriptions.map((sub) => (
                      <tr key={sub.wingCode}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{sub.title}</div>
                          <div className="text-xs text-slate-500">{sub.shortTitle}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                          {formatMoney(sub.monthlyPriceInr)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {sub.validUntil}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Subscription status for ${sub.title}`}
                            value={sub.status}
                            disabled={sub.wingCode === 'WING_8'}
                            onChange={(e) =>
                              toggleWingSubscription(
                                sub.wingCode,
                                e.target.value as SubscriptionStatus
                              )
                            }
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium disabled:opacity-60"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="TRIAL">TRIAL</option>
                            <option value="PAST_DUE">PAST DUE</option>
                            <option value="CANCELLED">CANCELLED</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
      )}

      {/* TAB 1C: CAMPUSES / TENANTS */}
      {tab === 'CAMPUSES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Onboard New Campus</h2>
            <p className="mt-1 text-xs text-slate-500">
              Provision a university, college, polytechnic, or school in any country with localized currency, grading, and accreditation defaults.
            </p>
              <form onSubmit={handleCreateTenant} className="mt-4 space-y-3" noValidate>
                <div>
                  <label htmlFor="tn-name" className="block text-xs font-medium text-slate-700">
                    Institute Name *
                  </label>
                  <input
                    id="tn-name"
                    type="text"
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    placeholder="e.g., Pacific State University"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="tn-region" className="block text-xs font-medium text-slate-700">
                    Country / Region
                  </label>
                  <select
                    id="tn-region"
                    value={tenantRegion}
                    onChange={(e) => setTenantRegion(e.target.value as RegionCode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {(Object.keys(REGION_PROFILES) as RegionCode[]).map((code) => (
                      <option key={code} value={code}>
                        {REGION_PROFILES[code].countryName} ({REGION_PROFILES[code].currencyCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="tn-code" className="block text-xs font-medium text-slate-700">
                      Short Code
                    </label>
                    <input
                      id="tn-code"
                      type="text"
                      value={tenantCode}
                      onChange={(e) => setTenantCode(e.target.value)}
                      placeholder="PSU"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label htmlFor="tn-type" className="block text-xs font-medium text-slate-700">
                      Institute Type
                    </label>
                    <select
                      id="tn-type"
                      value={tenantType}
                      onChange={(e) => setTenantType(e.target.value as InstituteType)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="UNIVERSITY">University</option>
                      <option value="ENGINEERING">Engineering</option>
                      <option value="POLYTECHNIC">Polytechnic</option>
                      <option value="DEGREE">Degree College</option>
                      <option value="SCHOOL">School (K-12)</option>
                      <option value="TRAINING">Training</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="tn-city" className="block text-xs font-medium text-slate-700">
                    City / Location
                  </label>
                  <input
                    id="tn-city"
                    type="text"
                    value={tenantCity}
                    onChange={(e) => setTenantCity(e.target.value)}
                    placeholder="e.g., Toronto, Canada"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="tn-sub" className="block text-xs font-medium text-slate-700">
                    Custom Subdomain *
                  </label>
                  <input
                    id="tn-sub"
                    type="text"
                    value={tenantSubdomain}
                    onChange={(e) => setTenantSubdomain(e.target.value)}
                    placeholder="psu.classturn.edu"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                {tenantError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {tenantError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
                >
                  Provision Campus
                </button>
              </form>
            </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Registered Campuses ({state.tenants.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Switch active campus anytime from the top-left Institute dropdown.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      'ClassTurn_Registered_Campuses',
                      ['Code', 'Institute Name', 'Type', 'City', 'Region', 'Currency', 'Subdomain', 'Academic Year'],
                      state.tenants.map((t) => [
                        t.shortCode,
                        t.name,
                        t.instituteType,
                        t.city,
                        t.regionCode ?? 'IN',
                        t.currencyCode ?? 'INR',
                        t.subdomain,
                        t.academicYear,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportTableExcel(
                      'ClassTurn_Registered_Campuses',
                      'Campuses',
                      ['Code', 'Institute Name', 'Type', 'City', 'Region', 'Currency', 'Subdomain', 'Academic Year'],
                      state.tenants.map((t) => [
                        t.shortCode,
                        t.name,
                        t.instituteType,
                        t.city,
                        t.regionCode ?? 'IN',
                        t.currencyCode ?? 'INR',
                        t.subdomain,
                        t.academicYear,
                      ])
                    )
                  }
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
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Institute</th>
                    <th className="px-4 py-3">Region / Currency</th>
                    <th className="px-4 py-3">Subdomain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.tenants.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#167c73]">
                        {t.shortCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{t.name}</div>
                        <div className="text-xs text-slate-500">{t.city} · {t.instituteType}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {t.regionCode ?? 'IN'} · {t.currencyCode ?? 'INR'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {t.subdomain}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CUSTOM REPORT BUILDER */}
      {tab === 'REPORT_BUILDER' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Custom Report Builder
                </h2>
                <p className="text-xs text-slate-500">
                  Pick any ERP table, select columns, filter rows, and export directly to Excel/CSV.
                </p>
              </div>
              <div className="inline-flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCustomReport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export CSV ({reportRows.length})
                </button>
                <button
                  type="button"
                  onClick={handleExportCustomReportExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Excel ({reportRows.length})
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label htmlFor="rb-table" className="block text-xs font-medium text-slate-700">
                  Source Dataset
                </label>
                <select
                  id="rb-table"
                  value={reportTable}
                  onChange={(e) => handleSelectReportTable(e.target.value as ReportTable)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="students">Students</option>
                  <option value="feeDues">Fee Dues</option>
                  <option value="employees">Staff</option>
                  <option value="auditLogs">Audit Logs</option>
                </select>
              </div>
              <div className="flex-1 min-w-[200px]">
                <label htmlFor="rb-filter" className="block text-xs font-medium text-slate-700">
                  Filter Keyword
                </label>
                <input
                  id="rb-filter"
                  type="search"
                  value={filterText}
                  onChange={(e) => {
                    setFilterText(e.target.value);
                    setReportPage(1);
                  }}
                  placeholder="Filter across selected columns..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-xs font-medium text-slate-600">Columns:</span>
              {tableColumns[reportTable].map((col) => (
                <label key={col.key} className="inline-flex items-center gap-1.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={selectedCols.includes(col.key)}
                    onChange={() => toggleColumn(col.key)}
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <tr>
                  {tableColumns[reportTable]
                    .filter((c) => selectedCols.includes(c.key))
                    .map((col) => (
                      <th key={col.key} className="px-4 py-3">
                        {col.label}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reportRows
                  .slice((reportPage - 1) * 25, reportPage * 25)
                  .map((row, idx) => (
                    <tr key={String(row.id ?? idx)} className="hover:bg-slate-50/70">
                      {tableColumns[reportTable]
                        .filter((c) => selectedCols.includes(c.key))
                        .map((col) => (
                          <td
                            key={col.key}
                            className="px-4 py-2.5 font-mono text-slate-800 tabular-nums"
                          >
                            {String(row[col.key] ?? '—')}
                          </td>
                        ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={reportRows.length}
            pageSize={25}
            currentPage={reportPage}
            onPageChange={setReportPage}
            itemLabel="rows"
          />
        </section>
      )}

      {/* TAB 3: IMMUTABLE AUDIT LOGS */}
      {tab === 'AUDIT_LOGS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Security Audit Trail
              </h2>
              <p className="text-xs text-slate-500">
                Append-only log capturing all fee collections, receipt reversals, exam mark edits, enrollments, and leave approvals.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 mr-1">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Append-Only Protected
              </span>
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Audit_Logs`,
                    ['Timestamp', 'Role', 'Module', 'Action', 'Summary'],
                    state.auditLogs.map((l) => [
                      l.createdAt,
                      l.actorRole,
                      MODULE_SHORT_LABELS[l.moduleWing] ?? l.moduleWing,
                      l.action,
                      l.summary,
                    ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableExcel(
                    `${activeTenant.shortCode}_Audit_Logs`,
                    'Audit Logs',
                    ['Timestamp', 'Role', 'Module', 'Action', 'Summary'],
                    state.auditLogs.map((l) => [
                      l.createdAt,
                      l.actorRole,
                      MODULE_SHORT_LABELS[l.moduleWing] ?? l.moduleWing,
                      l.action,
                      l.summary,
                    ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Module / Action</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.auditLogs
                  .slice((auditPage - 1) * 20, auditPage * 20)
                  .map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {log.createdAt.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {log.actorRole}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {MODULE_SHORT_LABELS[log.moduleWing] ?? log.moduleWing} · {log.action}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{log.summary}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={state.auditLogs.length}
            pageSize={20}
            currentPage={auditPage}
            onPageChange={setAuditPage}
            itemLabel="audit entries"
          />
        </section>
      )}

      {/* TAB 4A: BACKUP VAULT & CLOUD SYNC */}
      {tab === 'DATA_PORTABILITY' && (
        <div className="space-y-6">
          <Wing8DataSafetyVault mode="BACKUP" />

          {/* Cloud Firestore Multi-Device Sync (Firebase Spark Free Tier) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Cloud Sync (Free Tier)
                </h2>
                <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                  Sign in with Google to sync all campus records and Audit Logs securely across devices.
                </p>
              </div>
              {authUser ? (
                <button
                  type="button"
                  onClick={() => void syncNowToCloud()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync Now to Cloud
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign in with Google
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <Cloud className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                Account: {authUser ? authUser.email : 'Not signed in (Local Browser Mode)'}
              </span>
              <span className="font-mono">
                Status: {cloudSyncStatus.toUpperCase()}
                {lastCloudSyncAt ? ` · Last synced ${lastCloudSyncAt.slice(11, 19)} UTC` : ''}
              </span>
            </div>
            {cloudSyncError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {cloudSyncError}
              </p>
            )}
          </section>
        </div>
      )}

      {/* TAB 4B: RESTORE SNAPSHOT */}
      {tab === 'RESTORE' && <Wing8DataSafetyVault mode="RESTORE" />}

      {/* TAB 4C: ACADEMIC YEAR ROLLOVER */}
      {tab === 'ROLLOVER' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Year-End Rollover
              </h2>
              <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                Promotes active students, moves final-term graduates to Alumni, holds detained students, and archives transcripts.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="rollover-max-sem" className="text-xs font-medium text-slate-700">
                Final Sem:
              </label>
              <select
                id="rollover-max-sem"
                value={maxSemester}
                onChange={(e) => {
                  setMaxSemester(Number(e.target.value));
                  setConfirmRollover(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                <option value={5}>Sem 5 (5-Semester Program)</option>
                <option value={6}>Sem 6 (Polytechnic Diploma)</option>
                <option value={8}>Sem 8 (B.Tech / Engineering)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">Year Transition</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {activeTenant.academicYear} &rarr; {rolloverPreview.nextAcademicYear}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">Will Promote (+1 Sem)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#167c73] tabular-nums">
                {rolloverPreview.promotedCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">Graduating to Alumni</div>
              <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                {rolloverPreview.graduatedCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">Detained (Held)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-amber-700 tabular-nums">
                {rolloverPreview.detainedCount}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!confirmRollover ? (
              <button
                type="button"
                onClick={() => setConfirmRollover(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                Run Academic Year Rollover ({rolloverPreview.nextAcademicYear})
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                <span className="font-medium">
                  Confirm rollover to AY {rolloverPreview.nextAcademicYear}? This updates student semesters and writes an immutable audit log.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    runAcademicYearRollover(maxSemester);
                    setConfirmRollover(false);
                  }}
                  className="rounded-md bg-[#167c73] px-3 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  Confirm Rollover
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRollover(false)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'WEBSITE' && <Wing8WebsiteCmsPanel />}
    </div>
  );
};
