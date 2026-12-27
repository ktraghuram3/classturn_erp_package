import React, { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Printer, Search, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { buildParsedCsvText, parseSpreadsheetFile } from '../../utils/bulkSpreadsheetImport';
import { CertificateType, EnquiryStage, Student, StudentStatus } from '../../types/erp';
import {
  buildAttendanceSummaryMap,
  generateCsv,
  validateStudentCsvImport,
} from '../../utils/erpEngine';
import { triggerFileDownload } from '../../utils/downloads';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { PersonAvatar } from '../PersonAvatar';

type Wing1Tab = 'ENQUIRIES' | 'ADMISSIONS' | 'SIS' | 'CERTIFICATES';

const STAGES: EnquiryStage[] = [
  'NEW',
  'CONTACTED',
  'CAMPUS_VISIT',
  'QUALIFIED',
  'ADMITTED',
  'REJECTED',
];

export const Wing1Admissions: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    addEnquiry,
    advanceEnquiryStage,
    createAdmissionFromEnquiry,
    enrollApplicantAsStudent,
    updateStudent,
    deleteStudent,
    bulkImportStudents,
    issueCertificate,
    updateNoDuesClearance,
    setPrintableDoc,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allowedTabs = useMemo<Wing1Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_1;
    const all: Wing1Tab[] = ['ENQUIRIES', 'ADMISSIONS', 'SIS', 'CERTIFICATES'];
    if (!allowed || allowed.length === 0) return all;
    const filtered = all.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : ['SIS'];
  }, [rolePermissions.allowedSubTabs.WING_1]);

  const [tab, setTabState] = useState<Wing1Tab>(() =>
    activeSubTab && allowedTabs.includes(activeSubTab as Wing1Tab)
      ? (activeSubTab as Wing1Tab)
      : allowedTabs[0]
  );

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing1Tab) && activeSubTab !== tab) {
      setTabState(activeSubTab as Wing1Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(allowedTabs[0]);
    }
  }, [activeSubTab, allowedTabs, tab]);

  const setTab = (next: Wing1Tab) => {
    setTabState(next);
    setActiveSubTab(next);
  };
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState(() =>
    state.activeRole === 'HOD' ? state.departments[0]?.id ?? 'ALL' : 'ALL'
  );
  const [semFilter, setSemFilter] = useState('ALL');
  const [sortByMerit, setSortByMerit] = useState(false);
  const [enqPage, setEnqPage] = useState(1);
  const [admPage, setAdmPage] = useState(1);
  const [sisPage, setSisPage] = useState(1);
  const [certStudentQuery, setCertStudentQuery] = useState('');
  const [showBulkCsv, setShowBulkCsv] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');

  // Edit Student modal state
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // New enquiry form state
  const [applicantName, setApplicantName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState(state.departments[0]?.id ?? 'dept-cse');
  const [source, setSource] = useState<'Website' | 'Walk-in' | 'Counselor' | 'Entrance Exam' | 'Referral'>('Website');
  const [counselorName, setCounselorName] = useState('Smt. Kavitha Rao');
  const [nextFollowupDate, setNextFollowupDate] = useState('2026-12-28');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Certificate generator form state
  const [certStudentId, setCertStudentId] = useState(state.students[0]?.id ?? '');
  const [certType, setCertType] = useState<CertificateType>('BONAFIDE');
  const [certPurpose, setCertPurpose] = useState('State Scholarship Verification');

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );

  const facultyMentors = useMemo(
    () =>
      state.employees.filter(
        (e) =>
          !e.staffGroup || e.staffGroup === 'Teaching' || e.staffGroup === 'Labs'
      ),
    [state.employees]
  );

  const attSummaryMap = useMemo(
    () => buildAttendanceSummaryMap(state.attendanceRecords, 75),
    [state.attendanceRecords]
  );

  const admissionEnquiryIds = useMemo(
    () => new Set(state.admissions.map((a) => a.enquiryId).filter(Boolean)),
    [state.admissions]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.students.filter((s) => {
      if (deptFilter !== 'ALL' && s.departmentId !== deptFilter) return false;
      if (semFilter !== 'ALL' && String(s.semester) !== semFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.pinOrRollNo.toLowerCase().includes(q) ||
        s.apaarId.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q)
      );
    });
  }, [state.students, search, deptFilter, semFilter]);

  const certFilteredStudents = useMemo(() => {
    const q = certStudentQuery.trim().toLowerCase();
    const list = q
      ? state.students.filter(
          (s) => s.fullName.toLowerCase().includes(q) || s.pinOrRollNo.toLowerCase().includes(q)
        )
      : state.students;
    return list.slice(0, 60);
  }, [state.students, certStudentQuery]);

  const sortedAdmissions = useMemo(() => {
    if (!sortByMerit) return state.admissions;
    return [...state.admissions].sort((a, b) => b.previousScorePct - a.previousScorePct);
  }, [sortByMerit, state.admissions]);

  const PAGE_SIZE = 25;
  const pagedEnquiries = state.enquiries.slice((enqPage - 1) * PAGE_SIZE, enqPage * PAGE_SIZE);
  const pagedAdmissions = sortedAdmissions.slice((admPage - 1) * PAGE_SIZE, admPage * PAGE_SIZE);
  const pagedStudents = filteredStudents.slice((sisPage - 1) * PAGE_SIZE, sisPage * PAGE_SIZE);

  const studentCsvPreview = useMemo(() => {
    if (!bulkCsvText.trim()) return null;
    return validateStudentCsvImport(bulkCsvText, state.students, state.departments);
  }, [bulkCsvText, state.students, state.departments]);

  const handleDownloadStudentTemplate = () => {
    const template = generateCsv(
      [
        'Full Name',
        'Roll No',
        'Dept Code',
        'Semester',
        'Section',
        'Guardian Name',
        'Guardian Phone',
        'Email',
        'Gender',
        'Blood Group',
      ],
      [
        [
          'Sravani Lakshmi',
          '26CSE101',
          'CSE',
          '1',
          'A',
          'Venkateswarlu',
          '+91 98480 55112',
          'sravani@campus.edu',
          'Female',
          'O+',
        ],
        [
          'Deepak Verma',
          '26ECE102',
          'ECE',
          '3',
          'A',
          'Ramesh Verma',
          '+91 94401 88221',
          'deepak.v@campus.edu',
          'Male',
          'B+',
        ],
      ]
    );
    triggerFileDownload(
      `${activeTenant.shortCode}_Student_Import_Template.csv`,
      template,
      'text/csv;charset=utf-8'
    );
  };

  const handleUploadStudentCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setBulkCsvText(buildParsedCsvText(parsed));
    } catch {
      setBulkCsvText(await file.text());
    }
    e.target.value = '';
  };

  const handleConfirmStudentImport = () => {
    if (!studentCsvPreview || studentCsvPreview.validRows.length === 0) return;
    bulkImportStudents(studentCsvPreview.validRows);
    setBulkCsvText('');
    setShowBulkCsv(false);
  };

  const handleCreateEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || !phone.trim()) {
      setFormError('Applicant full name and contact phone number are required.');
      return;
    }
    setFormError(null);
    addEnquiry({
      applicantName: applicantName.trim(),
      phone: phone.trim(),
      email: email.trim() || `${applicantName.trim().toLowerCase().replace(/\s+/g, '.')}@example.in`,
      departmentId,
      source,
      stage: 'NEW',
      counselorName: counselorName.trim() || 'Admission Desk',
      nextFollowupDate,
      notes: notes.trim() || 'Logged via online enquiry desk.',
    });
    setApplicantName('');
    setPhone('');
    setEmail('');
    setNotes('');
  };

  const handleExportStudentsCsv = () => {
    const headers = [
      'PIN / Roll No',
      'Full Name',
      'Department',
      'Semester',
      'Section',
      regionProfile.studentIdLabel,
      'Academic Credit ID',
      'Guardian',
      'Guardian Phone',
      'CGPA',
      'Status',
    ];
    const rows = filteredStudents.map((s) => [
      s.pinOrRollNo,
      s.fullName,
      deptMap.get(s.departmentId)?.code ?? '',
      s.semester,
      s.section,
      s.apaarId,
      s.abcId,
      s.guardianName,
      s.guardianPhone,
      s.cgpa.toFixed(2),
      s.status,
    ]);
    exportTableCsv(`${activeTenant.shortCode}_Students_SIS.csv`, headers, rows);
  };

  const handleExportStudentsExcel = () => {
    const headers = [
      'PIN / Roll No',
      'Full Name',
      'Department',
      'Semester',
      'Section',
      regionProfile.studentIdLabel,
      'Academic Credit ID',
      'Guardian',
      'Guardian Phone',
      'CGPA',
      'Status',
    ];
    const rows = filteredStudents.map((s) => [
      s.pinOrRollNo,
      s.fullName,
      deptMap.get(s.departmentId)?.code ?? '',
      s.semester,
      s.section,
      s.apaarId,
      s.abcId,
      s.guardianName,
      s.guardianPhone,
      s.cgpa.toFixed(2),
      s.status,
    ]);
    exportTableExcel(`${activeTenant.shortCode}_Students_SIS.xlsx`, 'Students SIS', headers, rows);
  };

  const handleExportEnquiries = (format: 'csv' | 'xlsx') => {
    const headers = ['Applicant', 'Phone', 'Email', 'Department', 'Source', 'Stage', 'Counselor', 'Follow-up Date', 'Notes'];
    const rows = state.enquiries.map((e) => [
      e.applicantName,
      e.phone,
      e.email,
      deptMap.get(e.departmentId)?.code ?? 'GEN',
      e.source,
      e.stage,
      e.counselorName,
      e.nextFollowupDate,
      e.notes,
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Enquiries.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Enquiries.xlsx`, 'Enquiries', headers, rows);
    }
  };

  const handleExportAdmissions = (format: 'csv' | 'xlsx') => {
    const headers = ['Application No', 'Applicant', 'Guardian', 'Phone', 'Department', 'Marks %', 'Documents', 'Status'];
    const rows = sortedAdmissions.map((a) => [
      a.applicationNo,
      a.applicantName,
      a.guardianName,
      a.phone,
      deptMap.get(a.departmentId)?.code ?? '',
      a.previousScorePct.toFixed(1),
      a.documents.join('; '),
      a.status,
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Admissions.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Admissions.xlsx`, 'Admissions', headers, rows);
    }
  };

  const handleExportCertificates = (format: 'csv' | 'xlsx') => {
    const headers = ['Serial No', 'Roll No', 'Student Name', 'Type', 'Purpose', 'Issued Date'];
    const rows = state.certificates.map((c) => {
      const stu = studentMap.get(c.studentId);
      return [
        c.serialNo,
        stu?.pinOrRollNo ?? '',
        stu?.fullName ?? '',
        c.certificateType,
        c.purpose,
        c.issuedDate,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Certificates.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Certificates.xlsx`, 'Certificates', headers, rows);
    }
  };

  const openStudentIdCard = (studentId: string) => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) return;
    setPrintableDoc({
      kind: 'ID_CARD',
      title: 'OFFICIAL STUDENT IDENTITY CARD',
      subtitle: `${activeTenant.name} · Academic Year ${activeTenant.academicYear}`,
      serialNo: stu.pinOrRollNo,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: stu.photoUrl,
      photoName: stu.fullName,
      fields: [
        { label: 'Full Name', value: stu.fullName },
        { label: 'PIN / Roll No', value: stu.pinOrRollNo },
        { label: 'Department', value: deptMap.get(stu.departmentId)?.name ?? '' },
        { label: 'Semester / Section', value: `Semester ${stu.semester} · Section ${stu.section}` },
        { label: regionProfile.studentIdLabel, value: stu.apaarId },
        { label: 'Blood Group / Emergency', value: `${stu.bloodGroup} · ${stu.guardianPhone}` },
      ],
      footerNote: 'Scan barcode at campus gate, library counter, and exam halls.',
      barcodeValue: stu.pinOrRollNo,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-navigation */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">Enquiries · Admissions · Students · Certificates</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {tab === 'ENQUIRIES'
              ? 'Enquiries'
              : tab === 'ADMISSIONS'
                ? 'Admissions'
                : tab === 'SIS'
                  ? 'Students'
                  : 'Certificates'}
          </h1>
        </div>
        {allowedTabs.length > 1 && (
          <div
            role="tablist"
            aria-label="Admissions and SIS modules"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ['ENQUIRIES', `Enquiries (${state.enquiries.length})`],
                ['ADMISSIONS', `Admissions (${state.admissions.length})`],
                ['SIS', `Students (${state.students.length})`],
                ['CERTIFICATES', `Certificates (${state.certificates.length})`],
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

      {/* TAB 1: ENQUIRY CRM */}
      {tab === 'ENQUIRIES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Log Admission Enquiry</h2>
            <p className="mt-1 text-xs text-slate-500">
              Capture walk-in, website, or entrance exam leads directly into the CRM pipeline.
            </p>
            <form onSubmit={handleCreateEnquiry} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="enq-name" className="block text-xs font-medium text-slate-700">
                  Applicant Full Name *
                </label>
                <input
                  id="enq-name"
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="e.g., Jordan Patel"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="enq-phone" className="block text-xs font-medium text-slate-700">
                    Phone Number *
                  </label>
                  <input
                    id="enq-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={`+${regionProfile.callingCode} 555 010 2000`}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="enq-email" className="block text-xs font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    id="enq-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@email.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="enq-dept" className="block text-xs font-medium text-slate-700">
                    Interested Department
                  </label>
                  <select
                    id="enq-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="enq-source" className="block text-xs font-medium text-slate-700">
                    Lead Source
                  </label>
                  <select
                    id="enq-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value as typeof source)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  >
                    <option value="Website">Website</option>
                    <option value="Walk-in">Walk-in</option>
                    <option value="Entrance Exam">Entrance Exam</option>
                    <option value="Counselor">Counselor</option>
                    <option value="Referral">Referral</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="enq-counselor" className="block text-xs font-medium text-slate-700">
                    Assigned Counselor
                  </label>
                  <input
                    id="enq-counselor"
                    type="text"
                    value={counselorName}
                    onChange={(e) => setCounselorName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="enq-followup" className="block text-xs font-medium text-slate-700">
                    Follow-up Date
                  </label>
                  <input
                    id="enq-followup"
                    type="date"
                    value={nextFollowupDate}
                    onChange={(e) => setNextFollowupDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="enq-notes" className="block text-xs font-medium text-slate-700">
                  Counseling Notes
                </label>
                <textarea
                  id="enq-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Rank, scholarship eligibility, hostel requirement..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              {formError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {formError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add Enquiry Lead
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Active Enquiry Pipeline</h2>
                <p className="text-xs text-slate-500">
                  Move leads across stages or promote qualified leads directly into Admission Applications.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {state.enquiries.length} leads
                </span>
                <BulkImportButton
                  buttonLabel="Import Enquiries"
                  title="Bulk Import Admission Enquiries"
                  description="Upload Excel (.xlsx) or CSV leads from website, walk-ins, or counseling portals."
                  templateBaseName={`${activeTenant.shortCode}_Enquiries`}
                  sheetName="Enquiries"
                  columns={[
                    { key: 'applicantName', label: 'Applicant Name', aliases: ['Name', 'StudentName'], required: true, example: 'Ananya Verma' },
                    { key: 'phone', label: 'Phone', aliases: ['Mobile'], required: true, example: '+91 98765 00001' },
                    { key: 'email', label: 'Email', example: 'ananya@example.com' },
                    { key: 'deptCode', label: 'Department Code', aliases: ['Department', 'Program', 'Branch'], example: state.departments[0]?.code ?? '' },
                    { key: 'source', label: 'Source', example: 'Website' },
                    { key: 'notes', label: 'Notes', example: 'Interested in admission' },
                  ]}
                  validateRow={(r) => {
                    if (!r.applicantName || !r.phone) return { ok: false, error: 'Applicant Name and Phone are required.' };
                    const matchedDept = state.departments.find((d) => d.code.toLowerCase() === r.deptCode.toLowerCase() || d.name.toLowerCase() === r.deptCode.toLowerCase()) ?? state.departments[0];
                    const validSources = ['Walk-in', 'Website', 'Counseling Portal', 'Referral'] as const;
                    const src = (validSources.find((s) => s.toLowerCase() === (r.source || 'Website').toLowerCase()) ?? 'Website') as (typeof validSources)[number];
                    return { ok: true, value: { applicantName: r.applicantName, phone: r.phone, email: r.email || `${r.applicantName.toLowerCase().replace(/\s+/g, '.')}@applicant.edu`, departmentId: matchedDept?.id ?? '', source: src, stage: 'NEW' as const, counselorName: 'Admission Desk', nextFollowupDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), notes: r.notes || 'Bulk imported enquiry.' } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addEnquiry(row)); return rows.length; }}
                />
                <button
                  type="button"
                  onClick={() => handleExportEnquiries('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportEnquiries('xlsx')}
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
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Branch / Source</th>
                    <th className="px-4 py-3">Follow-up</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedEnquiries.map((enq) => {
                    const alreadyHasApp = admissionEnquiryIds.has(enq.id);
                    return (
                      <tr key={enq.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <PersonAvatar
                              name={enq.applicantName}
                              roleHint="Student"
                              size="sm"
                            />
                            <div>
                              <div className="font-medium text-slate-900">{enq.applicantName}</div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums">
                                {enq.phone} · {enq.counselorName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-900">
                            {deptMap.get(enq.departmentId)?.code ?? 'GEN'}
                          </div>
                          <div className="text-xs text-slate-500">{enq.source}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {enq.nextFollowupDate}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Stage for ${enq.applicantName}`}
                            value={enq.stage}
                            onChange={(e) =>
                              advanceEnquiryStage(enq.id, e.target.value as EnquiryStage)
                            }
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            {STAGES.map((st) => (
                              <option key={st} value={st}>
                                {st.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {alreadyHasApp || enq.stage === 'ADMITTED' ? (
                            <span className="text-xs font-medium text-emerald-700">
                              In Admissions
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                createAdmissionFromEnquiry(enq.id);
                                setTab('ADMISSIONS');
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Create Application
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={state.enquiries.length}
              pageSize={PAGE_SIZE}
              currentPage={enqPage}
              onPageChange={setEnqPage}
              itemLabel="enquiries"
            />
          </section>
        </div>
      )}

      {/* TAB 2: ADMISSIONS & ONE-CLICK ENROLLMENT */}
      {tab === 'ADMISSIONS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {state.departments.map((d) => {
              const filled = state.students.filter((s) => s.departmentId === d.id).length;
              const intake = Math.max(1, d.intake || 60);
              const pct = Math.min(100, Math.round((filled / intake) * 100));
              return (
                <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{d.code} Seats</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {filled}/{intake}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#167c73]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Admission Applications
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-generates Roll No, {regionProfile.studentIdLabel}, and Fee Due.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleExportAdmissions('csv')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportAdmissions('xlsx')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortByMerit((v) => !v);
                    setAdmPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    sortByMerit
                      ? 'bg-[#167c73] text-white'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {sortByMerit ? 'Merit Order (High to Low)' : 'Sort by Marks'}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Application No</th>
                    <th className="px-4 py-3">Applicant / Guardian</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3 text-right">Marks %</th>
                    <th className="px-4 py-3">Documents</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedAdmissions.map((adm) => (
                    <tr key={adm.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {adm.applicationNo}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <PersonAvatar
                            name={adm.applicantName}
                            roleHint="Student"
                            size="sm"
                          />
                          <div>
                            <div className="font-medium text-slate-900">{adm.applicantName}</div>
                            <div className="text-xs text-slate-500">
                              {adm.guardianName} · {adm.phone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {deptMap.get(adm.departmentId)?.code}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {adm.previousScorePct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {adm.documents.join(' · ')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-semibold ${
                            adm.status === 'ENROLLED'
                              ? 'text-emerald-700'
                              : adm.status === 'ALLOTTED'
                                ? 'text-[#167c73]'
                                : 'text-amber-700'
                          }`}
                        >
                          {adm.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPrintableDoc({
                                kind: 'OFFER_LETTER',
                                title: 'ADMISSION OFFER LETTER',
                                subtitle: `${activeTenant.name} · Academic Year ${activeTenant.academicYear}`,
                                serialNo: adm.applicationNo,
                                issuedDate: new Date().toISOString().slice(0, 10),
                                fields: [
                                  { label: 'Applicant Name', value: adm.applicantName },
                                  { label: 'Application No', value: adm.applicationNo },
                                  {
                                    label: 'Allotted Branch',
                                    value: deptMap.get(adm.departmentId)?.name ?? adm.departmentId,
                                  },
                                  {
                                    label: 'Qualifying Marks',
                                    value: `${adm.previousScorePct.toFixed(1)}%`,
                                  },
                                  { label: 'Guardian', value: `${adm.guardianName} (${adm.guardianPhone})` },
                                  { label: 'Seat Status', value: adm.status },
                                ],
                                footerNote:
                                  'Please report to the Admissions Office with original certificates to confirm your seat.',
                                barcodeValue: adm.applicationNo,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Printer className="h-3 w-3" aria-hidden="true" />
                            Offer
                          </button>
                          {adm.status === 'ENROLLED' ? (
                            <button
                              type="button"
                              onClick={() => setTab('SIS')}
                              className="text-xs font-medium text-[#167c73] hover:underline whitespace-nowrap"
                            >
                              View Student
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                enrollApplicantAsStudent(adm.id);
                                setTab('SIS');
                              }}
                              className="rounded-md bg-[#167c73] px-3 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                            >
                              Enroll
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={sortedAdmissions.length}
              pageSize={PAGE_SIZE}
              currentPage={admPage}
              onPageChange={setAdmPage}
              itemLabel="applications"
            />
          </section>
        </div>
      )}

      {/* TAB 3: STUDENT SIS DIRECTORY */}
      {tab === 'SIS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label={`Search students by name, roll number, or ${regionProfile.studentIdLabel}`}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSisPage(1);
                  }}
                  placeholder={`Search Roll No, Name, ${regionProfile.studentIdLabel.split(' ')[0]}...`}
                  className="w-60 rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter students by department"
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setSisPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
              >
                <option value="ALL">All Departments ({state.students.length})</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter students by semester"
                value={semFilter}
                onChange={(e) => {
                  setSemFilter(e.target.value);
                  setSisPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
              >
                <option value="ALL">All Semesters</option>
                {[1, 3, 5, 6].map((sem) => (
                  <option key={sem} value={String(sem)}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {rolePermissions.canManageAdmissions && (
                <button
                  type="button"
                  onClick={() => setShowBulkCsv((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {showBulkCsv ? 'Close Bulk CSV' : 'Bulk CSV Import'}
                </button>
              )}
              <button
                type="button"
                onClick={handleExportStudentsCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={handleExportStudentsExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {rolePermissions.canManageAdmissions && showBulkCsv && (
            <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Bulk CSV Student Import (Row-Level Validation)
                  </h2>
                  <p className="text-xs text-slate-600">
                    Upload or paste CSV. Valid rows auto-create fee dues; errors are flagged first.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadStudentTemplate}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Sample Template
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload .XLSX / .CSV
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,text/csv"
                      onChange={handleUploadStudentCsvFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="bulk-student-csv" className="sr-only">
                  Paste student CSV rows
                </label>
                <textarea
                  id="bulk-student-csv"
                  rows={4}
                  value={bulkCsvText}
                  onChange={(e) => setBulkCsvText(e.target.value)}
                  placeholder="Full Name,Roll No,Dept Code,Semester,Section,Guardian Name,Guardian Phone,Email,Gender,Blood Group&#10;Sravani Lakshmi,26CSE101,CSE,1,A,Venkateswarlu,9848055112,sravani@campus.edu,Female,O+"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>

              {studentCsvPreview && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs font-medium">
                      <span className="text-emerald-700 font-mono tabular-nums">
                        {studentCsvPreview.validRows.length} valid student(s) ready
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          studentCsvPreview.errors.length > 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {studentCsvPreview.errors.length} row error(s)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={studentCsvPreview.validRows.length === 0}
                      onClick={handleConfirmStudentImport}
                      className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-40 whitespace-nowrap"
                    >
                      Import {studentCsvPreview.validRows.length} Valid Student(s)
                    </button>
                  </div>

                  {studentCsvPreview.errors.length > 0 && (
                    <div className="rounded-lg border border-red-200 bg-white overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-red-100 bg-red-50/70 text-red-900">
                          <tr>
                            <th className="px-3 py-2">Row</th>
                            <th className="px-3 py-2">Identifier</th>
                            <th className="px-3 py-2">Validation Error</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-red-100">
                          {studentCsvPreview.errors.map((err, i) => (
                            <tr key={`${err.rowNumber}-${i}`}>
                              <td className="px-3 py-1.5 font-mono tabular-nums text-red-800">
                                #{err.rowNumber}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-slate-900">
                                {err.identifier}
                              </td>
                              <td className="px-3 py-1.5 text-red-700">{err.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">{terminology.rollNoLabel}</th>
                  <th className="px-4 py-3">Student / Guardian</th>
                  <th className="px-4 py-3">{regionProfile.studentIdLabel}</th>
                  <th className="px-4 py-3">{terminology.unitShort}</th>
                  <th className="px-4 py-3">Mentor</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                  <th className="px-4 py-3 text-right">CGPA</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                      {state.students.length === 0
                        ? 'No students enrolled yet. Use Bulk CSV Import above or enroll applicants from the Enquiries tab.'
                        : 'No students match the current filter.'}
                    </td>
                  </tr>
                ) : (
                  pagedStudents.map((stu) => {
                    const att = attSummaryMap.get(stu.id) ?? {
                      totalClasses: 0,
                      attendedClasses: 0,
                      percentage: 100,
                      isShortage: false,
                    };
                    const canAssignMentor =
                      rolePermissions.canManageAdmissions || state.activeRole === 'HOD';
                    const mentor = facultyMentors.find((m) => m.id === stu.mentorEmployeeId);
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {stu.pinOrRollNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <PersonAvatar
                              name={stu.fullName}
                              photoUrl={stu.photoUrl}
                              roleHint="Student"
                              gender={stu.gender}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{stu.fullName}</div>
                              <div className="text-xs text-slate-500 truncate">
                                {stu.guardianName} · {stu.guardianPhone}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          <div>{stu.apaarId}</div>
                          <div className="text-slate-400">{stu.abcId}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {deptMap.get(stu.departmentId)?.code} · Sem {stu.semester}-{stu.section}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {canAssignMentor ? (
                            <select
                              aria-label={`Mentor for ${stu.fullName}`}
                              value={stu.mentorEmployeeId ?? ''}
                              onChange={(e) =>
                                updateStudent(stu.id, {
                                  mentorEmployeeId: e.target.value || undefined,
                                })
                              }
                              className="w-32 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">Not Set</option>
                              {facultyMentors.slice(0, 30).map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.fullName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-700">{mentor?.fullName ?? 'Not Set'}</span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                            att.isShortage ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {att.percentage.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                          {stu.cgpa > 0 ? stu.cgpa.toFixed(2) : 'New'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStudentIdCard(stu.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              ID
                            </button>
                            {rolePermissions.canManageAdmissions && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Edit ${stu.fullName}`}
                                  onClick={() => {
                                    setEditingStudent({ ...stu });
                                    setEditError(null);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${stu.fullName}`}
                                  onClick={() => deleteStudent(stu.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredStudents.length}
            pageSize={PAGE_SIZE}
            currentPage={sisPage}
            onPageChange={setSisPage}
            itemLabel="students"
          />

          {/* EDIT STUDENT MODAL */}
          {editingStudent && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-stu-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            >
              <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h2 id="edit-stu-title" className="text-base font-semibold text-slate-900">
                    Edit Student Record ({editingStudent.pinOrRollNo})
                  </h2>
                  <button
                    type="button"
                    aria-label="Close edit student modal"
                    onClick={() => setEditingStudent(null)}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editingStudent.fullName.trim() || !editingStudent.pinOrRollNo.trim()) {
                      setEditError('Full Name and Roll / Student ID are required.');
                      return;
                    }
                    const { id, ...patch } = editingStudent;
                    updateStudent(id, {
                      ...patch,
                      fullName: patch.fullName.trim(),
                      pinOrRollNo: patch.pinOrRollNo.trim(),
                    });
                    setEditingStudent(null);
                  }}
                  className="mt-4 space-y-3"
                  noValidate
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ed-name" className="block text-xs font-medium text-slate-700">
                        Full Name *
                      </label>
                      <input
                        id="ed-name"
                        type="text"
                        value={editingStudent.fullName}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, fullName: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="ed-roll" className="block text-xs font-medium text-slate-700">
                        {terminology.rollNoLabel} *
                      </label>
                      <input
                        id="ed-roll"
                        type="text"
                        value={editingStudent.pinOrRollNo}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, pinOrRollNo: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="ed-dept" className="block text-xs font-medium text-slate-700">
                        {terminology.unitShort}
                      </label>
                      <select
                        id="ed-dept"
                        value={editingStudent.departmentId}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, departmentId: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        {state.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ed-sem" className="block text-xs font-medium text-slate-700">
                        {terminology.periodLabel}
                      </label>
                      <input
                        id="ed-sem"
                        type="number"
                        min={1}
                        max={12}
                        value={editingStudent.semester}
                        onChange={(e) =>
                          setEditingStudent({
                            ...editingStudent,
                            semester: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ed-sec" className="block text-xs font-medium text-slate-700">
                        Section
                      </label>
                      <input
                        id="ed-sec"
                        type="text"
                        value={editingStudent.section}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, section: e.target.value.toUpperCase() })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ed-gphone" className="block text-xs font-medium text-slate-700">
                        Guardian Phone
                      </label>
                      <input
                        id="ed-gphone"
                        type="tel"
                        value={editingStudent.guardianPhone}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, guardianPhone: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="ed-status" className="block text-xs font-medium text-slate-700">
                        Enrollment Status
                      </label>
                      <select
                        id="ed-status"
                        value={editingStudent.status}
                        onChange={(e) =>
                          setEditingStudent({
                            ...editingStudent,
                            status: e.target.value as StudentStatus,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="DETAINED">DETAINED</option>
                        <option value="GRADUATED">GRADUATED</option>
                        <option value="DROPPED">DROPPED</option>
                        <option value="TC_ISSUED">TC ISSUED</option>
                      </select>
                    </div>
                  </div>
                  {editError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {editError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingStudent(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#167c73] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: CERTIFICATES GENERATOR */}
      {tab === 'CERTIFICATES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">
              Generate Official Certificate
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Issues a serialized Bonafide, Study, Conduct, Transfer (TC), or Migration certificate ready to print.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="cert-student-search" className="block text-xs font-medium text-slate-700">
                  Find Student (Roll No or Name)
                </label>
                <input
                  id="cert-student-search"
                  type="search"
                  value={certStudentQuery}
                  onChange={(e) => {
                    setCertStudentQuery(e.target.value);
                  }}
                  placeholder="Type Roll No (e.g., 24CSE001) or name..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-student" className="block text-xs font-medium text-slate-700">
                  Select Student
                </label>
                <select
                  id="cert-student"
                  value={certStudentId}
                  onChange={(e) => setCertStudentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {certFilteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.pinOrRollNo} — {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cert-type" className="block text-xs font-medium text-slate-700">
                  Certificate Type
                </label>
                <select
                  id="cert-type"
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as CertificateType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="BONAFIDE">Bonafide Certificate</option>
                  <option value="STUDY">Study Certificate</option>
                  <option value="CONDUCT">Conduct Certificate</option>
                  <option value="TC">Transfer Certificate (TC)</option>
                  <option value="MIGRATION">Migration Certificate</option>
                </select>
              </div>
              <div>
                <label htmlFor="cert-purpose" className="block text-xs font-medium text-slate-700">
                  Purpose / Remarks
                </label>
                <input
                  id="cert-purpose"
                  type="text"
                  value={certPurpose}
                  onChange={(e) => setCertPurpose(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() => issueCertificate(certStudentId, certType, certPurpose)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Issue Certificate
              </button>
            </div>

            {/* No Dues Check for selected student */}
            {certStudentId &&
              (() => {
                const stu = studentMap.get(certStudentId);
                if (!stu) return null;
                const rec = state.noDuesRecords.find((r) => r.studentId === certStudentId) ?? {
                  studentId: certStudentId,
                  libraryOk: false,
                  hostelOk: false,
                  accountsOk: false,
                  labOk: false,
                  sportsOk: false,
                  updatedAt: '',
                };
                const openBooks = state.libraryBooks.filter(
                  (b) => b.status === 'ISSUED' && b.issuedToStudentId === certStudentId
                ).length;
                const pendingFee = state.feeDues
                  .filter((d) => d.studentId === certStudentId)
                  .reduce(
                    (sum, d) =>
                      sum + Math.max(0, d.amountDue + d.fineAmount - d.concessionAmount - d.amountPaid),
                    0
                  );
                const allCleared =
                  rec.libraryOk && rec.hostelOk && rec.accountsOk && rec.labOk && rec.sportsOk;

                return (
                  <div className="mt-5 border-t border-slate-200 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">
                        No Dues Check · {stu.pinOrRollNo}
                      </h3>
                      <span
                        className={`text-xs font-semibold ${
                          allCleared ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {allCleared ? 'All Clear' : 'Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Auto-check: {openBooks} book(s) out · Fee due {pendingFee > 0 ? pendingFee : '0'}
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          ['libraryOk', 'Library'],
                          ['hostelOk', 'Hostel'],
                          ['accountsOk', 'Accounts'],
                          ['labOk', 'Lab'],
                          ['sportsOk', 'Sports'],
                        ] as const
                      ).map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 cursor-pointer hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-800">{label}</span>
                          <input
                            type="checkbox"
                            checked={rec[field]}
                            onChange={(e) =>
                              updateNoDuesClearance(certStudentId, { [field]: e.target.checked })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPrintableDoc({
                          kind: 'NO_DUES',
                          title: 'NO DUES CLEARANCE SLIP',
                          subtitle: `${activeTenant.name} · Academic Office`,
                          serialNo: `ND-${stu.pinOrRollNo}`,
                          issuedDate: new Date().toISOString().slice(0, 10),
                          photoUrl: stu.photoUrl,
                          photoName: stu.fullName,
                          fields: [
                            { label: 'Student Name', value: stu.fullName },
                            { label: terminology.rollNoLabel, value: stu.pinOrRollNo },
                            { label: 'Library', value: rec.libraryOk ? 'Cleared' : 'Pending' },
                            { label: 'Hostel', value: rec.hostelOk ? 'Cleared' : 'Pending' },
                            { label: 'Accounts', value: rec.accountsOk ? 'Cleared' : 'Pending' },
                            { label: 'Lab', value: rec.labOk ? 'Cleared' : 'Pending' },
                            { label: 'Sports', value: rec.sportsOk ? 'Cleared' : 'Pending' },
                            { label: 'Overall Status', value: allCleared ? 'ALL CLEARED' : 'PENDING' },
                          ],
                          footerNote:
                            'Required before issuing Transfer Certificate (TC) or Final Degree.',
                          barcodeValue: `ND-${stu.pinOrRollNo}`,
                        })
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      Print No Dues Slip
                    </button>
                  </div>
                );
              })()}
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Issued Certificate Register</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportCertificates('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCertificates('xlsx')}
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
                    <th className="px-4 py-3">Serial No</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Issued Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.certificates.map((c) => {
                    const stu = studentMap.get(c.studentId);
                    return (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {c.serialNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{stu?.fullName}</div>
                          <div className="text-xs text-slate-500">{c.purpose}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {c.certificateType}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {c.issuedDate}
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
    </div>
  );
};
