import React, { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  Download,
  FileText,
  Globe,
  Mail,
  Plus,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { CampusEvent, GovernanceCommittee, StudentProject } from '../../types/erp';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';

interface Wing7GovernanceEventsPanelProps {
  mode: 'MAIL_LOG' | 'INTERNSHIPS' | 'EVENTS' | 'COMMITTEES';
}

export const Wing7GovernanceEventsPanel: React.FC<Wing7GovernanceEventsPanelProps> = ({ mode }) => {
  const {
    state,
    activeTenant,
    rolePermissions,
    formatMoney,
    setPrintableDoc,
    addOfficeMail,
    updateOfficeMailStatus,
    addInternship,
    updateInternship,
    addStudentProject,
    updateStudentProject,
    addCommittee,
    toggleCommitteeWebsite,
    addCommitteeMeeting,
    addCampusEvent,
    toggleCampusEventWebsite,
  } = useErp();

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );
  const empMap = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );
  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );

  // Office Mail form
  const [mailDir, setMailDir] = useState<'INWARD' | 'OUTWARD'>('INWARD');
  const [mailDate, setMailDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mailOrg, setMailOrg] = useState('');
  const [mailSubj, setMailSubj] = useState('');
  const [mailDesk, setMailDesk] = useState('Academic Office');
  const [mailDue, setMailDue] = useState('');

  // Internship form
  const [intSubView, setIntSubView] = useState<'INTERNSHIPS' | 'PROJECTS'>('INTERNSHIPS');
  const [intStudentId, setIntStudentId] = useState(state.students[0]?.id ?? '');
  const [intOrg, setIntOrg] = useState('');
  const [intRole, setIntRole] = useState('');
  const [intStart, setIntStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [intEnd, setIntEnd] = useState('2027-06-30');
  const [intMentor, setIntMentor] = useState('');
  const [intGuideId, setIntGuideId] = useState(state.employees[0]?.id ?? '');

  // Project form
  const [prjTitle, setPrjTitle] = useState('');
  const [prjDeptId, setPrjDeptId] = useState(state.departments[0]?.id ?? '');
  const [prjStudentId, setPrjStudentId] = useState(state.students[0]?.id ?? '');
  const [prjGuideId, setPrjGuideId] = useState(state.employees[0]?.id ?? '');
  const [prjAbstract, setPrjAbstract] = useState('');

  // Event form
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCat, setEvtCat] = useState<CampusEvent['category']>('CLUB');
  const [evtDate, setEvtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evtCoord, setEvtCoord] = useState('');
  const [evtBudget, setEvtBudget] = useState('5000');
  const [evtShowWeb, setEvtShowWeb] = useState(true);
  const [certStudentMap, setCertStudentMap] = useState<Record<string, string>>({});

  // Committee form + inline meeting minute state
  const [comName, setComName] = useState('');
  const [comCat, setComCat] = useState<GovernanceCommittee['category']>('SAFETY');
  const [comChair, setComChair] = useState('');
  const [comMembers, setComMembers] = useState('');
  const [comShowWeb, setComShowWeb] = useState(true);
  const [meetingDrafts, setMeetingDrafts] = useState<
    Record<string, { date: string; summary: string; actionTaken: string }>
  >({});

  const canManage = !rolePermissions.isReadOnlyPortal;

  const openRelievingLetter = (internshipId: string) => {
    const item = state.internships.find((i) => i.id === internshipId);
    if (!item) return;
    const stu = studentMap.get(item.studentId);
    const guide = empMap.get(item.facultyGuideId);
    setPrintableDoc({
      kind: 'RELIEVING_LETTER',
      title: 'INTERNSHIP / WORK PLACEMENT RELIEVING LETTER',
      subtitle: `${activeTenant.name} · Career and Training Office`,
      serialNo: `REL-${item.id.slice(-5).toUpperCase()}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: stu?.photoUrl,
      photoName: stu?.fullName,
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? item.studentId },
        { label: 'Student ID / Roll No', value: stu?.pinOrRollNo ?? '' },
        { label: 'Host Organization', value: item.organization },
        { label: 'Role / Track', value: item.roleTitle },
        { label: 'Training Period', value: `${item.startDate} to ${item.endDate}` },
        { label: 'Industry Mentor', value: item.industryMentor },
        { label: 'Faculty Guide', value: guide?.fullName ?? 'Assigned Faculty' },
        { label: 'Status / Grade', value: `${item.status}${item.evaluationGrade ? ` · ${item.evaluationGrade}` : ''}` },
      ],
      footerNote: `The student is relieved from regular campus classes for the above supervised training period.`,
      barcodeValue: `REL-${stu?.pinOrRollNo ?? item.id}`,
    });
  };

  const openEventCertificate = (ev: CampusEvent, studentId: string) => {
    const stu = studentMap.get(studentId);
    setPrintableDoc({
      kind: 'PARTICIPATION_CERT',
      title: 'CERTIFICATE OF PARTICIPATION',
      subtitle: `${activeTenant.name} · Student Activities Office`,
      serialNo: `EVT-${ev.id.slice(-4).toUpperCase()}-${stu?.pinOrRollNo ?? 'STU'}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: stu?.photoUrl,
      photoName: stu?.fullName,
      fields: [
        { label: 'Awarded To', value: stu?.fullName ?? 'Participant' },
        { label: 'Student ID / Roll No', value: stu?.pinOrRollNo ?? '' },
        { label: 'Event / Activity', value: ev.title },
        { label: 'Category', value: ev.category },
        { label: 'Event Date', value: ev.date },
        { label: 'Coordinator', value: ev.coordinator },
      ],
      footerNote: `Recognized for active participation and contribution in campus life (${activeTenant.academicYear}).`,
      barcodeValue: `CERT-${ev.id.slice(-4).toUpperCase()}`,
    });
  };

  /* 1. OFFICE MAIL REGISTER (INWARD / OUTWARD) */
  if (mode === 'MAIL_LOG') {
    return (
      <section className="space-y-5">
        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mailOrg.trim() || !mailSubj.trim()) return;
              addOfficeMail({
                direction: mailDir,
                date: mailDate,
                organization: mailOrg.trim(),
                subject: mailSubj.trim(),
                assignedDesk: mailDesk.trim() || 'Principal Office',
                replyDueDate: mailDue || undefined,
              });
              setMailOrg('');
              setMailSubj('');
              setMailDue('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
              <Mail className="h-4 w-4" aria-hidden="true" />
              Log Official Inward / Outward Mail
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label htmlFor="mail-dir" className="block text-xs font-medium text-slate-700">
                  Direction
                </label>
                <select
                  id="mail-dir"
                  value={mailDir}
                  onChange={(e) => setMailDir(e.target.value as 'INWARD' | 'OUTWARD')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="INWARD">Inward (Received)</option>
                  <option value="OUTWARD">Outward (Sent)</option>
                </select>
              </div>
              <div>
                <label htmlFor="mail-date" className="block text-xs font-medium text-slate-700">
                  Date
                </label>
                <input
                  id="mail-date"
                  type="date"
                  value={mailDate}
                  onChange={(e) => setMailDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="mail-org" className="block text-xs font-medium text-slate-700">
                  Sender / Recipient Organization
                </label>
                <input
                  id="mail-org"
                  type="text"
                  required
                  value={mailOrg}
                  onChange={(e) => setMailOrg(e.target.value)}
                  placeholder="e.g., Ministry of Education / University Board"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="mail-desk" className="block text-xs font-medium text-slate-700">
                  Assigned Desk
                </label>
                <input
                  id="mail-desk"
                  type="text"
                  value={mailDesk}
                  onChange={(e) => setMailDesk(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="mail-due" className="block text-xs font-medium text-slate-700">
                  Reply Due (Optional)
                </label>
                <input
                  id="mail-due"
                  type="date"
                  value={mailDue}
                  onChange={(e) => setMailDue(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                required
                aria-label="Mail subject"
                value={mailSubj}
                onChange={(e) => setMailSubj(e.target.value)}
                placeholder="Letter subject or reference summary..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Log Letter
              </button>
            </div>
          </form>
        )}

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Inward and Outward Register ({state.officeMail.length})
            </h2>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Office_Mail`,
                    ['Ref No', 'Direction', 'Date', 'Organization', 'Subject', 'Assigned Desk', 'Reply Due', 'Status'],
                    state.officeMail.map((m) => [
                      m.refNo,
                      m.direction,
                      m.date,
                      m.organization,
                      m.subject,
                      m.assignedDesk,
                      m.replyDueDate ?? '',
                      m.status,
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
                    `${activeTenant.shortCode}_Office_Mail`,
                    'Office Mail',
                    ['Ref No', 'Direction', 'Date', 'Organization', 'Subject', 'Assigned Desk', 'Reply Due', 'Status'],
                    state.officeMail.map((m) => [
                      m.refNo,
                      m.direction,
                      m.date,
                      m.organization,
                      m.subject,
                      m.assignedDesk,
                      m.replyDueDate ?? '',
                      m.status,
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
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Ref No / Type</th>
                <th className="px-4 py-3">Organization / Subject</th>
                <th className="px-4 py-3">Desk / Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.officeMail.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono tabular-nums">
                    <div className="font-semibold text-slate-900">{m.refNo}</div>
                    <div className="text-[11px] text-[#167c73]">
                      {m.direction} · {m.date}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{m.organization}</div>
                    <div className="text-slate-600">{m.subject}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-800">{m.assignedDesk}</div>
                    {m.replyDueDate && (
                      <div className="font-mono text-[11px] text-amber-700 tabular-nums">
                        Due {m.replyDueDate}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {m.status.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && m.status !== 'CLOSED' ? (
                      <div className="inline-flex items-center gap-1.5">
                        {m.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => updateOfficeMailStatus(m.id, 'IN_PROGRESS')}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Start
                          </button>
                        )}
                        {m.status !== 'REPLIED' && (
                          <button
                            type="button"
                            onClick={() => updateOfficeMailStatus(m.id, 'REPLIED')}
                            className="rounded-md bg-[#167c73] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#11635b]"
                          >
                            Replied
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateOfficeMailStatus(m.id, 'CLOSED')}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Close
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400">Filed</span>
                    )}
                  </td>
                </tr>
              ))}
              {state.officeMail.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No official correspondence logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      </section>
    );
  }

  /* 2. INTERNSHIPS & CAPSTONE PROJECTS */
  if (mode === 'INTERNSHIPS') {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setIntSubView('INTERNSHIPS')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                intSubView === 'INTERNSHIPS'
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Internships ({state.internships.length})
            </button>
            <button
              type="button"
              onClick={() => setIntSubView('PROJECTS')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                intSubView === 'PROJECTS'
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Projects ({state.studentProjects.length})
            </button>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (intSubView === 'INTERNSHIPS') {
                  exportTableCsv(
                    `${activeTenant.shortCode}_Internships`,
                    ['Roll No', 'Student', 'Organization', 'Role', 'Start Date', 'End Date', 'Industry Mentor', 'Faculty Guide', 'Status', 'Grade'],
                    state.internships.map((i) => {
                      const stu = studentMap.get(i.studentId);
                      const guide = empMap.get(i.facultyGuideId);
                      return [
                        stu?.pinOrRollNo ?? i.studentId,
                        stu?.fullName ?? '',
                        i.organization,
                        i.roleTitle,
                        i.startDate,
                        i.endDate,
                        i.industryMentor,
                        guide?.fullName ?? '',
                        i.status,
                        i.evaluationGrade ?? '',
                      ];
                    })
                  );
                } else {
                  exportTableCsv(
                    `${activeTenant.shortCode}_Student_Projects`,
                    ['Title', 'Department', 'Team Members', 'Faculty Guide', 'Milestone', 'Score', 'Abstract'],
                    state.studentProjects.map((p) => [
                      p.title,
                      deptMap.get(p.departmentId)?.code ?? p.departmentId,
                      p.studentIds.map((id) => studentMap.get(id)?.fullName ?? id).join('; '),
                      empMap.get(p.facultyGuideId)?.fullName ?? '',
                      p.milestone,
                      p.score ?? '',
                      p.abstract,
                    ])
                  );
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (intSubView === 'INTERNSHIPS') {
                  exportTableExcel(
                    `${activeTenant.shortCode}_Internships`,
                    'Internships',
                    ['Roll No', 'Student', 'Organization', 'Role', 'Start Date', 'End Date', 'Industry Mentor', 'Faculty Guide', 'Status', 'Grade'],
                    state.internships.map((i) => {
                      const stu = studentMap.get(i.studentId);
                      const guide = empMap.get(i.facultyGuideId);
                      return [
                        stu?.pinOrRollNo ?? i.studentId,
                        stu?.fullName ?? '',
                        i.organization,
                        i.roleTitle,
                        i.startDate,
                        i.endDate,
                        i.industryMentor,
                        guide?.fullName ?? '',
                        i.status,
                        i.evaluationGrade ?? '',
                      ];
                    })
                  );
                } else {
                  exportTableExcel(
                    `${activeTenant.shortCode}_Student_Projects`,
                    'Student Projects',
                    ['Title', 'Department', 'Team Members', 'Faculty Guide', 'Milestone', 'Score', 'Abstract'],
                    state.studentProjects.map((p) => [
                      p.title,
                      deptMap.get(p.departmentId)?.code ?? p.departmentId,
                      p.studentIds.map((id) => studentMap.get(id)?.fullName ?? id).join('; '),
                      empMap.get(p.facultyGuideId)?.fullName ?? '',
                      p.milestone,
                      p.score ?? '',
                      p.abstract,
                    ])
                  );
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Excel
            </button>
          </div>
        </div>

        {intSubView === 'INTERNSHIPS' ? (
          <>
            {canManage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!intStudentId || !intOrg.trim() || !intRole.trim()) return;
                  addInternship({
                    studentId: intStudentId,
                    organization: intOrg.trim(),
                    roleTitle: intRole.trim(),
                    startDate: intStart,
                    endDate: intEnd,
                    industryMentor: intMentor.trim() || 'Site Supervisor',
                    facultyGuideId: intGuideId,
                  });
                  setIntOrg('');
                  setIntRole('');
                  setIntMentor('');
                }}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
                  <Briefcase className="h-4 w-4" aria-hidden="true" />
                  Assign Student Internship / Industrial Training
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <select
                    aria-label="Internship student"
                    value={intStudentId}
                    onChange={(e) => setIntStudentId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {state.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.pinOrRollNo} · {s.fullName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={intOrg}
                    onChange={(e) => setIntOrg(e.target.value)}
                    placeholder="Company / Organization"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={intRole}
                    onChange={(e) => setIntRole(e.target.value)}
                    placeholder="Role / Training Track"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={intMentor}
                    onChange={(e) => setIntMentor(e.target.value)}
                    placeholder="Industry Mentor Name"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="text-slate-600">From</label>
                    <input
                      type="date"
                      value={intStart}
                      onChange={(e) => setIntStart(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                    <label className="text-slate-600">To</label>
                    <input
                      type="date"
                      value={intEnd}
                      onChange={(e) => setIntEnd(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                    <select
                      aria-label="Faculty guide"
                      value={intGuideId}
                      onChange={(e) => setIntGuideId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {state.employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          Guide: {emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Internship
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Company / Role</th>
                    <th className="px-4 py-3">Dates / Mentors</th>
                    <th className="px-4 py-3">Status / Grade</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.internships.map((item) => {
                    const stu = studentMap.get(item.studentId);
                    const guide = empMap.get(item.facultyGuideId);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {stu?.fullName ?? item.studentId}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {stu?.pinOrRollNo}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.organization}</div>
                          <div className="text-slate-600">{item.roleTitle}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                            {item.startDate} to {item.endDate}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Mentor: {item.industryMentor} · Guide: {guide?.fullName ?? 'Faculty'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#167c73]">{item.status}</div>
                          {item.evaluationGrade && (
                            <div className="text-[11px] text-slate-600">
                              Grade: {item.evaluationGrade}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRelievingLetter(item.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Printer className="h-3 w-3" aria-hidden="true" />
                              Relieving Letter
                            </button>
                            {canManage && item.status !== 'EVALUATED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateInternship(item.id, {
                                    status: 'EVALUATED',
                                    evaluationGrade: 'A (Verified)',
                                  })
                                }
                                className="rounded-md bg-[#167c73] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                              >
                                Mark Graded
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {canManage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!prjTitle.trim()) return;
                  addStudentProject({
                    title: prjTitle.trim(),
                    departmentId: prjDeptId,
                    studentIds: prjStudentId ? [prjStudentId] : [],
                    facultyGuideId: prjGuideId,
                    milestone: 'PROPOSED',
                    abstract: prjAbstract.trim() || 'Final-year applied capstone project.',
                  });
                  setPrjTitle('');
                  setPrjAbstract('');
                }}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Register Final-Year Student Project
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    required
                    value={prjTitle}
                    onChange={(e) => setPrjTitle(e.target.value)}
                    placeholder="Project Title"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <select
                    aria-label="Project department"
                    value={prjDeptId}
                    onChange={(e) => setPrjDeptId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Lead student"
                    value={prjStudentId}
                    onChange={(e) => setPrjStudentId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {state.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        Lead: {s.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Project guide"
                    value={prjGuideId}
                    onChange={(e) => setPrjGuideId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        Guide: {emp.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={prjAbstract}
                    onChange={(e) => setPrjAbstract(e.target.value)}
                    placeholder="Short project abstract..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Add Project
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {state.studentProjects.map((prj) => {
                const guide = empMap.get(prj.facultyGuideId);
                const dept = deptMap.get(prj.departmentId);
                const members = prj.studentIds
                  .map((id) => studentMap.get(id)?.fullName ?? id)
                  .join(', ');
                const nextMilestone: Record<
                  StudentProject['milestone'],
                  StudentProject['milestone']
                > = {
                  PROPOSED: 'IN_REVIEW',
                  IN_REVIEW: 'MID_EVAL',
                  MID_EVAL: 'FINAL_DONE',
                  FINAL_DONE: 'FINAL_DONE',
                };
                return (
                  <div
                    key={prj.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#167c73]">{dept?.code ?? 'PROJ'}</span>
                      <span className="font-mono font-semibold text-slate-700">
                        {prj.milestone.replace('_', ' ')}
                        {prj.score !== undefined ? ` · ${prj.score}/100` : ''}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{prj.title}</h3>
                    <p className="text-xs text-slate-600">{prj.abstract}</p>
                    <p className="text-[11px] text-slate-500">
                      Team: {members || 'Assigned Batch'} · Guide: {guide?.fullName ?? 'Faculty'}
                    </p>
                    {canManage && prj.milestone !== 'FINAL_DONE' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateStudentProject(prj.id, {
                            milestone: nextMilestone[prj.milestone],
                            score:
                              nextMilestone[prj.milestone] === 'FINAL_DONE' ? 92 : prj.score,
                          })
                        }
                        className="rounded-md bg-[#167c73] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#11635b]"
                      >
                        Advance to {nextMilestone[prj.milestone].replace('_', ' ')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    );
  }

  /* 3. CAMPUS EVENTS, CLUBS, SERVICE & SPORTS */
  if (mode === 'EVENTS') {
    return (
      <section className="space-y-5">
        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!evtTitle.trim()) return;
              addCampusEvent({
                title: evtTitle.trim(),
                category: evtCat,
                date: evtDate,
                coordinator: evtCoord.trim() || 'Student Activities Office',
                budget: Number(evtBudget) || 0,
                participantStudentIds: state.students.slice(0, 3).map((s) => s.id),
                showOnWebsite: evtShowWeb,
              });
              setEvtTitle('');
              setEvtCoord('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Add Campus Event, Club, Community Service or Sports Activity
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Event Title"
                className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                aria-label="Event category"
                value={evtCat}
                onChange={(e) => setEvtCat(e.target.value as CampusEvent['category'])}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="CLUB">Student Club</option>
                <option value="WORKSHOP">Workshop / Seminar</option>
                <option value="SERVICE">Community Service / NSS</option>
                <option value="SPORTS">Sports / Athletics</option>
                <option value="CULTURAL">Cultural Event</option>
              </select>
              <input
                type="date"
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                value={evtBudget}
                onChange={(e) => setEvtBudget(e.target.value)}
                placeholder="Budget"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <input
                  type="text"
                  value={evtCoord}
                  onChange={(e) => setEvtCoord(e.target.value)}
                  placeholder="Coordinator Name"
                  className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={evtShowWeb}
                    onChange={(e) => setEvtShowWeb(e.target.checked)}
                    className="rounded border-slate-300 text-[#167c73]"
                  />
                  Show on Public Website
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Event
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Campus Events Register ({state.campusEvents.length})
          </h2>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                exportTableCsv(
                  `${activeTenant.shortCode}_Campus_Events`,
                  ['Date', 'Category', 'Title', 'Coordinator', 'Budget', 'Participants', 'On Website'],
                  state.campusEvents.map((ev) => [
                    ev.date,
                    ev.category,
                    ev.title,
                    ev.coordinator,
                    ev.budget,
                    ev.participantStudentIds.length,
                    ev.showOnWebsite ? 'Yes' : 'No',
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
                  `${activeTenant.shortCode}_Campus_Events`,
                  'Campus Events',
                  ['Date', 'Category', 'Title', 'Coordinator', 'Budget', 'Participants', 'On Website'],
                  state.campusEvents.map((ev) => [
                    ev.date,
                    ev.category,
                    ev.title,
                    ev.coordinator,
                    ev.budget,
                    ev.participantStudentIds.length,
                    ev.showOnWebsite ? 'Yes' : 'No',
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.campusEvents.map((ev) => {
            const chosenStuId =
              certStudentMap[ev.id] ?? ev.participantStudentIds[0] ?? state.students[0]?.id ?? '';
            return (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#167c73]">{ev.category}</span>
                  <span className="font-mono text-slate-500 tabular-nums">{ev.date}</span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{ev.title}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Coordinator: {ev.coordinator} · Budget:{' '}
                    <span className="font-mono tabular-nums">{formatMoney(ev.budget)}</span> ·{' '}
                    {ev.participantStudentIds.length} participants
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Select participant for ${ev.title}`}
                      value={chosenStuId}
                      onChange={(e) =>
                        setCertStudentMap((prev) => ({ ...prev, [ev.id]: e.target.value }))
                      }
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] max-w-[160px]"
                    >
                      {state.students.slice(0, 20).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => openEventCertificate(ev, chosenStuId)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Award className="h-3 w-3 text-[#167c73]" aria-hidden="true" />
                      Print Certificate
                    </button>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => toggleCampusEventWebsite(ev.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                        ev.showOnWebsite
                          ? 'border-[#b7dcd8] bg-[#edf7f6] text-[#0d4f49]'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <Globe className="h-3 w-3" aria-hidden="true" />
                      {ev.showOnWebsite ? 'On Website' : 'Internal Only'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  /* 4. GOVERNANCE & COMPLIANCE COMMITTEES */
  return (
    <section className="space-y-5">
      {canManage && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!comName.trim() || !comChair.trim()) return;
            addCommittee({
              name: comName.trim(),
              category: comCat,
              chairName: comChair.trim(),
              members: comMembers
                .split(',')
                .map((m) => m.trim())
                .filter(Boolean),
              showOnWebsite: comShowWeb,
            });
            setComName('');
            setComChair('');
            setComMembers('');
          }}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Add Governance / Compliance Committee
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={comName}
              onChange={(e) => setComName(e.target.value)}
              placeholder="Committee Name (e.g., Quality Assurance / Safety Cell)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <select
              aria-label="Committee category"
              value={comCat}
              onChange={(e) => setComCat(e.target.value as GovernanceCommittee['category'])}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="SAFETY">Safety / Anti-Bullying</option>
              <option value="ETHICS">Ethics / Equal Opportunity</option>
              <option value="QUALITY">Quality Assurance (IQAC)</option>
              <option value="WELFARE">Student Welfare</option>
              <option value="INCLUSION">Inclusion / Access</option>
            </select>
            <input
              type="text"
              required
              value={comChair}
              onChange={(e) => setComChair(e.target.value)}
              placeholder="Chair Person Name"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={comMembers}
              onChange={(e) => setComMembers(e.target.value)}
              placeholder="Members (comma separated)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={comShowWeb}
                onChange={(e) => setComShowWeb(e.target.checked)}
                className="rounded border-slate-300 text-[#167c73]"
              />
              Publish on Public Website Disclosure
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Committee
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Statutory Committees ({state.committees.length})
        </h2>
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              exportTableCsv(
                `${activeTenant.shortCode}_Committees`,
                ['Committee Name', 'Category', 'Chair', 'Members', 'Meetings Logged', 'On Website'],
                state.committees.map((c) => [
                  c.name,
                  c.category,
                  c.chairName,
                  c.members.join('; '),
                  c.meetings.length,
                  c.showOnWebsite ? 'Yes' : 'No',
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
                `${activeTenant.shortCode}_Committees`,
                'Committees',
                ['Committee Name', 'Category', 'Chair', 'Members', 'Meetings Logged', 'On Website'],
                state.committees.map((c) => [
                  c.name,
                  c.category,
                  c.chairName,
                  c.members.join('; '),
                  c.meetings.length,
                  c.showOnWebsite ? 'Yes' : 'No',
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

      <div className="space-y-4">
        {state.committees.map((com) => {
          const draft = meetingDrafts[com.id] ?? {
            date: new Date().toISOString().slice(0, 10),
            summary: '',
            actionTaken: '',
          };
          return (
            <div
              key={com.id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#167c73] font-semibold">
                    <span>{com.category}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{com.name}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Chair: {com.chairName} · Members: {com.members.join(', ')}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => toggleCommitteeWebsite(com.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      com.showOnWebsite
                        ? 'border-[#b7dcd8] bg-[#edf7f6] text-[#0d4f49]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    {com.showOnWebsite ? 'Published on Website' : 'Internal Only'}
                  </button>
                )}
              </div>

              {com.meetings.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/60">
                  {com.meetings.map((m) => (
                    <div key={m.id} className="px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between font-medium text-slate-900">
                        <span>{m.summary}</span>
                        <span className="font-mono text-slate-500 tabular-nums">{m.date}</span>
                      </div>
                      <p className="mt-0.5 text-slate-600">Action: {m.actionTaken}</p>
                    </div>
                  ))}
                </div>
              )}

              {canManage && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draft.summary.trim()) return;
                    addCommitteeMeeting(com.id, {
                      date: draft.date,
                      summary: draft.summary.trim(),
                      actionTaken: draft.actionTaken.trim() || 'Recorded in audit file.',
                    });
                    setMeetingDrafts((prev) => ({
                      ...prev,
                      [com.id]: {
                        date: new Date().toISOString().slice(0, 10),
                        summary: '',
                        actionTaken: '',
                      },
                    }));
                  }}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-12 pt-1"
                >
                  <input
                    type="date"
                    value={draft.date}
                    onChange={(e) =>
                      setMeetingDrafts((prev) => ({
                        ...prev,
                        [com.id]: { ...draft, date: e.target.value },
                      }))
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Meeting minutes summary..."
                    value={draft.summary}
                    onChange={(e) =>
                      setMeetingDrafts((prev) => ({
                        ...prev,
                        [com.id]: { ...draft, summary: e.target.value },
                      }))
                    }
                    className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Action taken..."
                    value={draft.actionTaken}
                    onChange={(e) =>
                      setMeetingDrafts((prev) => ({
                        ...prev,
                        [com.id]: { ...draft, actionTaken: e.target.value },
                      }))
                    }
                    className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Log Minutes
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
