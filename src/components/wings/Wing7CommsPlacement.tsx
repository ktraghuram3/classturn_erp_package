import React, { useEffect, useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { buildWhatsAppUrl, checkPlacementEligibility } from '../../utils/erpEngine';
import { PaginationBar } from '../PaginationBar';

type Wing7Tab = 'NOTICES' | 'PLACEMENT' | 'APPLICATIONS' | 'ALUMNI' | 'GRIEVANCE';

export const Wing7CommsPlacement: React.FC = () => {
  const {
    state,
    regionProfile,
    formatMoney,
    publishNotice,
    registerStudentForDrive,
    updatePlacementStatus,
    addGrievance,
    updateGrievance,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const validTabs: Wing7Tab[] = ['NOTICES', 'PLACEMENT', 'APPLICATIONS', 'ALUMNI', 'GRIEVANCE'];
  const [tab, setTabState] = useState<Wing7Tab>(() =>
    activeSubTab && validTabs.includes(activeSubTab as Wing7Tab)
      ? (activeSubTab as Wing7Tab)
      : 'NOTICES'
  );

  useEffect(() => {
    if (activeSubTab && validTabs.includes(activeSubTab as Wing7Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing7Tab);
    }
  }, [activeSubTab]);

  const setTab = (next: Wing7Tab) => {
    setTabState(next);
    setActiveSubTab(next);
  };

  // Notice composer
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeChannel, setNoticeChannel] = useState<
    'Portal + SMS' | 'Portal + Email' | 'WhatsApp + SMS' | 'Portal'
  >('Portal + SMS');
  const [noticeError, setNoticeError] = useState<string | null>(null);

  // Placement registration student selector
  const [selectedStudentId, setSelectedStudentId] = useState(state.students[0]?.id ?? '');
  const [tpoStudentQuery, setTpoStudentQuery] = useState('');
  const [appPage, setAppPage] = useState(1);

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
  const selectedStudent = studentMap.get(selectedStudentId) ?? state.students[0];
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
            Notices · Placements · Applications · Alumni · Helpdesk
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'PLACEMENT'
              ? 'Placements'
              : tab === 'APPLICATIONS'
                ? 'Applications'
                : tab === 'ALUMNI'
                  ? 'Alumni'
                  : tab === 'GRIEVANCE'
                    ? 'Helpdesk'
                    : 'Notices'}
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Communication and Placement modules"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['NOTICES', `Notices (${state.notices.length})`],
              ['PLACEMENT', `Placements (${state.placementDrives.length})`],
              ['APPLICATIONS', `Applications (${state.placementApplications.length})`],
              ['ALUMNI', `Alumni (${state.alumni.length})`],
              ['GRIEVANCE', `Helpdesk (${state.grievances.length})`],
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

      {/* NOTICES & AUTOMATED ALERTS */}
      {tab === 'NOTICES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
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
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
            <div className="px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Noticeboard
              </h2>
              <p className="text-xs text-slate-500">
                Includes automated guardian absence alerts.
              </p>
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
                  {waPhone && (
                    <div className="mt-2.5">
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
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </div>
      )}

      {/* TRAINING & PLACEMENT CELL */}
      {tab === 'PLACEMENT' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Placement Drives
                </h2>
                <p className="text-xs text-slate-500">
                  Checks student CGPA, active backlogs, and branch against recruiter cutoffs before registration.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
            </div>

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
                          Register Student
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
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Applications Tracker
            </h2>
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
                          {stu?.fullName}{' '}
                          <span className="font-mono text-xs text-slate-500">
                            ({stu?.pinOrRollNo})
                          </span>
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
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Alumni Mentorship Directory</h2>
          </div>
          <div className="divide-y divide-slate-200">
            {state.alumni.map((al) => (
              <div
                key={al.id}
                className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-medium text-slate-900">{al.fullName}</div>
                  <div className="text-xs text-slate-500">
                    Class of {al.graduationYear} · {deptMap.get(al.departmentId)?.code} · {al.role}{' '}
                    at {al.company}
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
            <div className="px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Grievance Redressal Committee Tracker
              </h2>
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
                {g.status !== 'CLOSED' && (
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
    </div>
  );
};
