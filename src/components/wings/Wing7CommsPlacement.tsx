import React, { useEffect, useMemo, useState } from 'react';
import { Download, Globe, MessageCircle, Plus, Send } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { buildWhatsAppUrl, checkPlacementEligibility } from '../../utils/erpEngine';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { PersonAvatar } from '../PersonAvatar';
import { Wing7GovernanceEventsPanel } from './Wing7GovernanceEventsPanel';

type Wing7Tab =
  | 'NOTICES'
  | 'MAIL_LOG'
  | 'PLACEMENT'
  | 'APPLICATIONS'
  | 'INTERNSHIPS'
  | 'EVENTS'
  | 'COMMITTEES'
  | 'ALUMNI'
  | 'GRIEVANCE';

export const Wing7CommsPlacement: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    activeStudentId,
    formatMoney,
    publishNotice,
    toggleNoticeWebsite,
    sendSimulatedAlert,
    addPlacementDrive,
    registerStudentForDrive,
    updatePlacementStatus,
    addGrievance,
    updateGrievance,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allTabs: Wing7Tab[] = [
    'NOTICES',
    'MAIL_LOG',
    'PLACEMENT',
    'APPLICATIONS',
    'INTERNSHIPS',
    'EVENTS',
    'COMMITTEES',
    'ALUMNI',
    'GRIEVANCE',
  ];
  const allowedTabs = useMemo<Wing7Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_7;
    if (!allowed || allowed.length === 0) return allTabs;
    const filtered = allTabs.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : allTabs;
  }, [rolePermissions]);

  const [tab, setTabState] = useState<Wing7Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing7Tab)
      ? (activeSubTab as Wing7Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing7Tab)) {
      if (activeSubTab !== tab) setTabState(activeSubTab as Wing7Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

  const setTab = (next: Wing7Tab) => {
    if (!allowedTabs.includes(next)) return;
    setTabState(next);
    setActiveSubTab(next);
  };

  // Notice composer
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeChannel, setNoticeChannel] = useState<
    'Portal + SMS' | 'Portal + Email' | 'WhatsApp + SMS' | 'Portal'
  >('Portal + SMS');
  const [noticeShowOnWeb, setNoticeShowOnWeb] = useState(true);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  // Simulated automated parent/student alert composer
  const [alertChannel, setAlertChannel] = useState<'SMS' | 'EMAIL' | 'WHATSAPP'>('SMS');
  const [alertAudience, setAlertAudience] = useState('Parents of Absent Students Today');
  const [alertMsg, setAlertMsg] = useState('');

  // Placement registration student selector & new drive form
  const [selectedStudentId, setSelectedStudentId] = useState(state.students[0]?.id ?? '');
  const [tpoStudentQuery, setTpoStudentQuery] = useState('');
  const [appPage, setAppPage] = useState(1);
  const [showNewDrive, setShowNewDrive] = useState(false);
  const [drvCompany, setDrvCompany] = useState('');
  const [drvRole, setDrvRole] = useState('');
  const [drvDate, setDrvDate] = useState('2027-02-15');
  const [drvPay, setDrvPay] = useState('6.5');
  const [drvMinCgpa, setDrvMinCgpa] = useState('6.5');
  const [drvMaxBacklogs, setDrvMaxBacklogs] = useState('0');
  const [drvDeptIds, setDrvDeptIds] = useState<string[]>(() =>
    state.departments.map((d) => d.id)
  );

  // Grievance form
  const [grvCategory, setGrvCategory] = useState<
    'Academic' | 'Hostel' | 'Fees' | 'Infrastructure' | 'Anti-Ragging'
  >('Academic');
  const [grvDesc, setGrvDesc] = useState('');
  const [grvError, setGrvError] = useState<string | null>(null);

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );
  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const effectiveStudentId = rolePermissions.isStudentOrParentPortal
    ? activeStudentId || state.students[0]?.id || ''
    : selectedStudentId;
  const selectedStudent = studentMap.get(effectiveStudentId) ?? state.students[0];
  const tpoFilteredStudents = useMemo(() => {
    const q = tpoStudentQuery.trim().toLowerCase();
    const list = q
      ? state.students.filter(
          (s) => s.fullName.toLowerCase().includes(q) || s.pinOrRollNo.toLowerCase().includes(q)
        )
      : state.students;
    return list.slice(0, 60);
  }, [state.students, tpoStudentQuery]);
  const APP_PAGE_SIZE = 20;
  const pagedApplications = state.placementApplications.slice(
    (appPage - 1) * APP_PAGE_SIZE,
    appPage * APP_PAGE_SIZE
  );

  const handlePublishNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) {
      setNoticeError('Notice title and message body are required.');
      return;
    }
    setNoticeError(null);
    publishNotice({
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      category: 'Circular',
      targetRoles: ['ALL'],
      channel: noticeChannel,
      showOnWebsite: noticeShowOnWeb,
    });
    setNoticeTitle('');
    setNoticeBody('');
  };

  const handleAddGrievance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grvDesc.trim()) {
      setGrvError('Please describe the grievance or incident.');
      return;
    }
    setGrvError(null);
    addGrievance({
      reportedBy: `${state.activeRole} Portal`,
      category: grvCategory,
      description: grvDesc.trim(),
    });
    setGrvDesc('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            {(
              [
                ['NOTICES', 'Notices'],
                ['MAIL_LOG', 'Office Mail'],
                ['PLACEMENT', 'Placements'],
                ['APPLICATIONS', 'Applications'],
                ['INTERNSHIPS', 'Internships'],
                ['EVENTS', 'Events'],
                ['COMMITTEES', 'Committees'],
                ['ALUMNI', 'Alumni'],
                ['GRIEVANCE', 'Helpdesk'],
              ] as const
            )
              .filter(([key]) => allowedTabs.includes(key))
              .map(([, label]) => label)
              .join(' · ')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'PLACEMENT'
              ? 'Placements'
              : tab === 'APPLICATIONS'
                ? 'Applications'
                : tab === 'INTERNSHIPS'
                  ? 'Internships and Projects'
                  : tab === 'MAIL_LOG'
                    ? 'Office Mail'
                    : tab === 'EVENTS'
                      ? 'Events and Clubs'
                      : tab === 'COMMITTEES'
                        ? 'Committees'
                        : tab === 'ALUMNI'
                          ? 'Alumni'
                          : tab === 'GRIEVANCE'
                            ? 'Helpdesk'
                            : 'Notices'}
          </h1>
        </div>
        {allowedTabs.length > 1 && (
          <div
            role="tablist"
            aria-label="Communication and Placement modules"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ['NOTICES', `Notices (${state.notices.length})`],
                ['MAIL_LOG', `Office Mail (${state.officeMail.length})`],
                ['PLACEMENT', `Placements (${state.placementDrives.length})`],
                ['APPLICATIONS', `Applications (${state.placementApplications.length})`],
                ['INTERNSHIPS', `Internships (${state.internships.length})`],
                ['EVENTS', `Events (${state.campusEvents.length})`],
                ['COMMITTEES', `Committees (${state.committees.length})`],
                ['ALUMNI', `Alumni (${state.alumni.length})`],
                ['GRIEVANCE', `Helpdesk (${state.grievances.length})`],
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

      {/* NOTICES & AUTOMATED ALERTS */}
      {tab === 'NOTICES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {rolePermissions.canPublishNotices && (
            <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Publish Circular / Alert</h2>
              <form onSubmit={handlePublishNotice} className="mt-4 space-y-3" noValidate>
                <div>
                  <label htmlFor="not-title" className="block text-xs font-medium text-slate-700">
                    Circular Subject *
                  </label>
                  <input
                    id="not-title"
                    type="text"
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="e.g., Campus Placement Pre-Talk Schedule"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="not-channel" className="block text-xs font-medium text-slate-700">
                    Dispatch Channel
                  </label>
                  <select
                    id="not-channel"
                    value={noticeChannel}
                    onChange={(e) => setNoticeChannel(e.target.value as typeof noticeChannel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="Portal + SMS">Portal + SMS</option>
                    <option value="WhatsApp + SMS">WhatsApp + SMS</option>
                    <option value="Portal + Email">Portal + Email</option>
                    <option value="Portal">Portal Only</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="not-body" className="block text-xs font-medium text-slate-700">
                    Message Body *
                  </label>
                  <textarea
                    id="not-body"
                    rows={3}
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    placeholder="Write official notice details..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={noticeShowOnWeb}
                    onChange={(e) => setNoticeShowOnWeb(e.target.checked)}
                    className="rounded border-slate-300 text-[#167c73]"
                  />
                  Show on Public Website
                </label>
                {noticeError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {noticeError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
                >
                  Broadcast Notice
                </button>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#167c73]">
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Parent &amp; Student Notifications
                </div>
                <select
                  aria-label="Alert channel"
                  value={alertChannel}
                  onChange={(e) => setAlertChannel(e.target.value as 'SMS' | 'EMAIL' | 'WHATSAPP')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="SMS">SMS Gateway</option>
                  <option value="WHATSAPP">WhatsApp Business</option>
                  <option value="EMAIL">Email Dispatch</option>
                </select>
                <select
                  aria-label="Alert audience"
                  value={alertAudience}
                  onChange={(e) => setAlertAudience(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="Parents of Absent Students Today">Absent Student Guardians</option>
                  <option value="Students with Pending Fees">Fee Reminder Guardians</option>
                  <option value="All Enrolled Students and Parents">All Students / Parents</option>
                </select>
                <input
                  type="text"
                  value={alertMsg}
                  onChange={(e) => setAlertMsg(e.target.value)}
                  placeholder="Short alert message..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const count =
                      alertAudience.includes('All')
                        ? state.students.length
                        : Math.max(1, Math.min(state.students.length, 6));
                    sendSimulatedAlert({
                      channel: alertChannel,
                      audience: alertAudience,
                      recipientCount: count,
                      message:
                        alertMsg.trim() ||
                        `Official notification from campus office for ${alertAudience.toLowerCase()}.`,
                    });
                    setAlertMsg('');
                  }}
                  className="w-full rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3 py-1.5 text-xs font-semibold text-[#0d4f49] hover:bg-[#dcefeb]"
                >
                  Send Notification
                </button>
                {state.alertLogs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold text-slate-600">Recent Dispatches</p>
                    {state.alertLogs.slice(0, 3).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-md border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-700"
                      >
                        <div className="flex justify-between font-mono text-[10px] text-slate-500">
                          <span>
                            {log.channel} · {log.recipientCount} sent
                          </span>
                          <span>{log.sentAt}</span>
                        </div>
                        <p className="mt-0.5 truncate">{log.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          <section
            className={`${
              rolePermissions.canPublishNotices ? 'lg:col-span-8' : 'lg:col-span-12'
            } rounded-xl border border-slate-200 bg-white divide-y divide-slate-200`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Noticeboard
                </h2>
                <p className="text-xs text-slate-500">
                  Includes automated guardian absence alerts.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      `${activeTenant.shortCode}_Notices`,
                      ['Date', 'Category', 'Title', 'Channel', 'On Website', 'Message'],
                      state.notices.map((n) => [
                        n.publishedAt.slice(0, 10),
                        n.category,
                        n.title,
                        n.channel,
                        n.showOnWebsite ? 'Yes' : 'No',
                        n.body,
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
                      `${activeTenant.shortCode}_Notices`,
                      'Notices',
                      ['Date', 'Category', 'Title', 'Channel', 'On Website', 'Message'],
                      state.notices.map((n) => [
                        n.publishedAt.slice(0, 10),
                        n.category,
                        n.title,
                        n.channel,
                        n.showOnWebsite ? 'Yes' : 'No',
                        n.body,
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
            {state.notices.map((n) => {
              const phoneMatch = n.body.match(/(\+?\d[\d\s-]{8,14}\d)/);
              const waPhone = phoneMatch ? phoneMatch[1] : null;
              return (
                <article key={n.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span
                      className={`font-semibold ${
                        n.category === 'Attendance Alert' ? 'text-red-700' : 'text-[#167c73]'
                      }`}
                    >
                      {n.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      {n.channel} · {n.publishedAt.slice(0, 10)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{n.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {rolePermissions.canPublishNotices && (
                      <button
                        type="button"
                        onClick={() => toggleNoticeWebsite(n.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                          n.showOnWebsite
                            ? 'border-[#b7dcd8] bg-[#edf7f6] text-[#0d4f49]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Globe className="h-3 w-3" aria-hidden="true" />
                        {n.showOnWebsite ? 'On Website' : 'Internal Only'}
                      </button>
                    )}
                    {waPhone && rolePermissions.canPublishNotices && (
                      <a
                        href={buildWhatsAppUrl(
                          waPhone,
                          `${n.title}\n\n${n.body}`,
                          regionProfile.callingCode
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Send via WhatsApp
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
            {state.holidays.length > 0 && (
              <div className="px-5 py-4 bg-slate-50/50">
                <h3 className="text-xs font-semibold text-slate-700">Upcoming Campus Holidays</h3>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {state.holidays.slice(0, 6).map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-900">{h.title}</span>
                      <span className="font-mono text-slate-500 tabular-nums">{h.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TRAINING & PLACEMENT CELL */}
      {tab === 'PLACEMENT' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    Placement Drives
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      exportTableCsv(
                        `${activeTenant.shortCode}_Placement_Drives`,
                        ['Company', 'Role', 'Drive Date', 'Package (LPA)', 'Min CGPA', 'Max Backlogs', 'Eligible Branches'],
                        state.placementDrives.map((d) => [
                          d.companyName,
                          d.roleTitle,
                          d.driveDate,
                          d.packageLpa,
                          d.minCgpa,
                          d.maxBacklogs,
                          d.eligibleDepartmentIds.map((id) => deptMap.get(id)?.code ?? id).join(', '),
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportTableExcel(
                        `${activeTenant.shortCode}_Placement_Drives`,
                        'Placement Drives',
                        ['Company', 'Role', 'Drive Date', 'Package (LPA)', 'Min CGPA', 'Max Backlogs', 'Eligible Branches'],
                        state.placementDrives.map((d) => [
                          d.companyName,
                          d.roleTitle,
                          d.driveDate,
                          d.packageLpa,
                          d.minCgpa,
                          d.maxBacklogs,
                          d.eligibleDepartmentIds.map((id) => deptMap.get(id)?.code ?? id).join(', '),
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Excel
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Checks student CGPA, active backlogs, and branch against recruiter cutoffs before registration.
                </p>
              </div>
              {rolePermissions.isStudentOrParentPortal ? (
                selectedStudent && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">{selectedStudent.fullName}</span>{' '}
                    · <span className="font-mono">{selectedStudent.pinOrRollNo}</span> · CGPA{' '}
                    <span className="font-mono font-semibold">{selectedStudent.cgpa.toFixed(2)}</span>
                  </div>
                )
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {rolePermissions.canManagePlacements && (
                    <button
                      type="button"
                      onClick={() => setShowNewDrive((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {showNewDrive ? 'Close Form' : 'New Drive'}
                    </button>
                  )}
                  <input
                    type="search"
                    aria-label="Filter student for placement check"
                    value={tpoStudentQuery}
                    onChange={(e) => setTpoStudentQuery(e.target.value)}
                    placeholder="Find Roll No / Name..."
                    className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <label htmlFor="tpo-stu" className="text-xs font-medium text-slate-700">
                    Check Student:
                  </label>
                  <select
                    id="tpo-stu"
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {tpoFilteredStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.pinOrRollNo} — {s.fullName} (CGPA {s.cgpa.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {showNewDrive && rolePermissions.canManagePlacements && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!drvCompany.trim() || !drvRole.trim()) return;
                  addPlacementDrive({
                    companyName: drvCompany.trim(),
                    roleTitle: drvRole.trim(),
                    driveDate: drvDate,
                    packageLpa: Math.max(1, Number(drvPay) || 5),
                    minCgpa: Math.max(0, Number(drvMinCgpa) || 0),
                    maxBacklogs: Math.max(0, Number(drvMaxBacklogs) || 0),
                    eligibleDepartmentIds:
                      drvDeptIds.length > 0 ? drvDeptIds : state.departments.map((d) => d.id),
                  });
                  setDrvCompany('');
                  setDrvRole('');
                  setShowNewDrive(false);
                }}
                className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-900">Add New Placement Drive</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
                  <input
                    type="text"
                    aria-label="Company name"
                    value={drvCompany}
                    onChange={(e) => setDrvCompany(e.target.value)}
                    placeholder="Company name *"
                    className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    aria-label="Job role"
                    value={drvRole}
                    onChange={(e) => setDrvRole(e.target.value)}
                    placeholder="Job role *"
                    className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    aria-label="Drive date"
                    value={drvDate}
                    onChange={(e) => setDrvDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    aria-label="Pay package"
                    value={drvPay}
                    onChange={(e) => setDrvPay(e.target.value)}
                    placeholder="Pay (LPA)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-slate-700">
                      Min CGPA:
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={10}
                        value={drvMinCgpa}
                        onChange={(e) => setDrvMinCgpa(e.target.value)}
                        className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-slate-700">
                      Max Backlogs:
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={drvMaxBacklogs}
                        onChange={(e) => setDrvMaxBacklogs(e.target.value)}
                        className="w-14 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {state.departments.map((d) => {
                        const checked = drvDeptIds.includes(d.id);
                        return (
                          <label key={d.id} className="inline-flex items-center gap-1 text-slate-700">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setDrvDeptIds((prev) =>
                                  checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                                )
                              }
                            />
                            {d.code}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#167c73] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Save Drive
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 divide-y divide-slate-200">
              {state.placementDrives.map((drive) => {
                const elig = selectedStudent
                  ? checkPlacementEligibility(selectedStudent, drive)
                  : { eligible: false, reasons: [] };
                const alreadyApplied =
                  selectedStudent &&
                  state.placementApplications.some(
                    (a) => a.driveId === drive.id && a.studentId === selectedStudent.id
                  );

                return (
                  <div
                    key={drive.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {drive.companyName} — {drive.roleTitle}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 font-mono tabular-nums">
                        Package{' '}
                        {regionProfile.currencyCode === 'INR'
                          ? `${drive.packageLpa.toFixed(1)} LPA`
                          : `${formatMoney(drive.packageLpa * 10000)}/yr`}{' '}
                        · Drive Date {drive.driveDate} · Min CGPA {drive.minCgpa.toFixed(1)} · Max
                        Backlogs {drive.maxBacklogs}
                      </p>
                      <p
                        className={`mt-1 text-xs font-medium ${
                          elig.eligible ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {elig.eligible
                          ? `${selectedStudent?.fullName} is eligible for this drive.`
                          : `Ineligible: ${elig.reasons.join(' · ')}`}
                      </p>
                    </div>
                    <div>
                      {alreadyApplied ? (
                        <span className="text-xs font-semibold text-emerald-700">Registered</span>
                      ) : (
                        <button
                          type="button"
                          disabled={!elig.eligible || !selectedStudent}
                          onClick={() =>
                            selectedStudent && registerStudentForDrive(drive.id, selectedStudent.id)
                          }
                          className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-40 whitespace-nowrap"
                        >
                          {rolePermissions.isStudentOrParentPortal
                            ? 'Apply for Drive'
                            : 'Register Student'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* APPLICATIONS TRACKER */}
      {tab === 'APPLICATIONS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Applications Tracker
            </h2>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Placement_Applications`,
                    ['Roll No', 'Student Name', 'Recruiter', 'Role', 'Status'],
                    state.placementApplications.map((app) => {
                      const stu = studentMap.get(app.studentId);
                      const drv = state.placementDrives.find((d) => d.id === app.driveId);
                      return [
                        stu?.pinOrRollNo ?? app.studentId,
                        stu?.fullName ?? '',
                        drv?.companyName ?? app.driveId,
                        drv?.roleTitle ?? '',
                        app.status,
                      ];
                    })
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
                    `${activeTenant.shortCode}_Placement_Applications`,
                    'Applications',
                    ['Roll No', 'Student Name', 'Recruiter', 'Role', 'Status'],
                    state.placementApplications.map((app) => {
                      const stu = studentMap.get(app.studentId);
                      const drv = state.placementDrives.find((d) => d.id === app.driveId);
                      return [
                        stu?.pinOrRollNo ?? app.studentId,
                        stu?.fullName ?? '',
                        drv?.companyName ?? app.driveId,
                        drv?.roleTitle ?? '',
                        app.status,
                      ];
                    })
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
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Recruiter</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Update Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedApplications.map((app) => {
                    const stu = studentMap.get(app.studentId);
                    const drv = state.placementDrives.find((d) => d.id === app.driveId);
                    return (
                      <tr key={app.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <PersonAvatar
                              photoUrl={stu?.photoUrl}
                              name={stu?.fullName ?? app.studentId}
                              roleHint="Student"
                              gender={stu?.gender}
                              size="sm"
                            />
                            <div>
                              <div>{stu?.fullName}</div>
                              <div className="font-mono text-xs text-slate-500">
                                {stu?.pinOrRollNo}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{drv?.companyName}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#167c73]">
                          {app.status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Placement status for ${stu?.fullName}`}
                            value={app.status}
                            onChange={(e) =>
                              updatePlacementStatus(
                                app.id,
                                e.target.value as typeof app.status
                              )
                            }
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="APPLIED">APPLIED</option>
                            <option value="SHORTLISTED">SHORTLISTED</option>
                            <option value="OFFERED">OFFERED</option>
                            <option value="REJECTED">REJECTED</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={state.placementApplications.length}
              pageSize={APP_PAGE_SIZE}
              currentPage={appPage}
              onPageChange={setAppPage}
              itemLabel="applications"
            />
        </section>
      )}

      {/* ALUMNI */}
      {tab === 'ALUMNI' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Alumni Mentorship Directory</h2>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Alumni_Directory`,
                    ['Full Name', 'Graduation Year', 'Department', 'Role', 'Company', 'Mentorship Available'],
                    state.alumni.map((al) => [
                      al.fullName,
                      al.graduationYear,
                      deptMap.get(al.departmentId)?.code ?? al.departmentId,
                      al.role,
                      al.company,
                      al.mentorshipAvailable ? 'Yes' : 'No',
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
                    `${activeTenant.shortCode}_Alumni_Directory`,
                    'Alumni',
                    ['Full Name', 'Graduation Year', 'Department', 'Role', 'Company', 'Mentorship Available'],
                    state.alumni.map((al) => [
                      al.fullName,
                      al.graduationYear,
                      deptMap.get(al.departmentId)?.code ?? al.departmentId,
                      al.role,
                      al.company,
                      al.mentorshipAvailable ? 'Yes' : 'No',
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
          <div className="divide-y divide-slate-200">
            {state.alumni.map((al) => (
              <div
                key={al.id}
                className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <PersonAvatar name={al.fullName} roleHint={al.role} size="sm" />
                  <div>
                    <div className="font-medium text-slate-900">{al.fullName}</div>
                    <div className="text-xs text-slate-500">
                      Class of {al.graduationYear} · {deptMap.get(al.departmentId)?.code} · {al.role}{' '}
                      at {al.company}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-emerald-700">
                  {al.mentorshipAvailable ? 'Available for Guest Lectures' : 'Directory Member'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* GRIEVANCE REDRESSAL */}
      {tab === 'GRIEVANCE' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Log Grievance / Incident</h2>
            <form onSubmit={handleAddGrievance} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="grv-cat" className="block text-xs font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="grv-cat"
                  value={grvCategory}
                  onChange={(e) => setGrvCategory(e.target.value as typeof grvCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="Academic">Academic</option>
                  <option value="Infrastructure">Infrastructure</option>
                  <option value="Hostel">Hostel</option>
                  <option value="Fees">Fees</option>
                  <option value="Anti-Ragging">Anti-Ragging</option>
                </select>
              </div>
              <div>
                <label htmlFor="grv-desc" className="block text-xs font-medium text-slate-700">
                  Description *
                </label>
                <textarea
                  id="grv-desc"
                  rows={3}
                  value={grvDesc}
                  onChange={(e) => setGrvDesc(e.target.value)}
                  placeholder="Describe the issue for committee review..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {grvError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {grvError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Submit Ticket
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Grievance Redressal Committee Tracker
              </h2>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      `${activeTenant.shortCode}_Grievances`,
                      ['Date', 'Category', 'Reported By', 'Description', 'Status', 'Action Taken'],
                      state.grievances.map((g) => [
                        g.createdAt,
                        g.category,
                        g.reportedBy,
                        g.description,
                        g.status,
                        g.actionTaken ?? '',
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
                      `${activeTenant.shortCode}_Grievances`,
                      'Grievances',
                      ['Date', 'Category', 'Reported By', 'Description', 'Status', 'Action Taken'],
                      state.grievances.map((g) => [
                        g.createdAt,
                        g.category,
                        g.reportedBy,
                        g.description,
                        g.status,
                        g.actionTaken ?? '',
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
            {state.grievances.map((g) => (
              <div key={g.id} className="px-5 py-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {g.category} · Reported by {g.reportedBy} · {g.createdAt}
                  </span>
                  <span className="font-semibold text-slate-900">{g.status.replace('_', ' ')}</span>
                </div>
                <p className="text-sm text-slate-800">{g.description}</p>
                {g.actionTaken && (
                  <p className="text-xs text-slate-600">Action Taken: {g.actionTaken}</p>
                )}
                {g.status !== 'CLOSED' && rolePermissions.canManageGrievances && (
                  <button
                    type="button"
                    onClick={() =>
                      updateGrievance(
                        g.id,
                        'RESOLVED',
                        'Resolved and verified by Grievance Redressal Committee.'
                      )
                    }
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}

      {(tab === 'MAIL_LOG' ||
        tab === 'INTERNSHIPS' ||
        tab === 'EVENTS' ||
        tab === 'COMMITTEES') && <Wing7GovernanceEventsPanel mode={tab} />}
    </div>
  );
};
