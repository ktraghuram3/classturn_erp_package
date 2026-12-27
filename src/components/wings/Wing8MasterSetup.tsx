import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Download,
  CheckCircle2,
  Plus,
  Rocket,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { InstituteType, RegionCode, Subject } from '../../types/erp';
import { REGION_PROFILES } from '../../utils/globalLocale';
import { getInstituteTerminology } from '../../utils/instituteTerminology';

type MasterSubTab = 'WIZARD' | 'UNITS' | 'SUBJECTS' | 'FEES';

export const Wing8MasterSetup: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    formatMoney,
    setActiveNav,
    startBlankInstitute,
    addDepartment,
    deleteDepartment,
    addSubject,
    deleteSubject,
    addFeeStructure,
    deleteFeeStructure,
    generateFeeDuesForStructure,
  } = useErp();

  const [subTab, setSubTab] = useState<MasterSubTab>('WIZARD');

  // Blank Institute Wizard state
  const [wizName, setWizName] = useState('');
  const [wizCode, setWizCode] = useState('');
  const [wizType, setWizType] = useState<InstituteType>('SCHOOL');
  const [wizRegion, setWizRegion] = useState<RegionCode>('IN');
  const [wizCity, setWizCity] = useState('');
  const [wizSubdomain, setWizSubdomain] = useState('');
  const [wizYear, setWizYear] = useState('2026-27');
  const [wizUnitsText, setWizUnitsText] = useState('GR09: Grade 9, GR10: Grade 10, GR11: Grade 11 Science');
  const [wizError, setWizError] = useState<string | null>(null);

  // Add Unit / Branch / Grade form
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitHod, setUnitHod] = useState('');
  const [unitIntake, setUnitIntake] = useState('60');
  const [unitError, setUnitError] = useState<string | null>(null);

  // Add Subject form
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subDeptId, setSubDeptId] = useState(state.departments[0]?.id ?? '');
  const [subSem, setSubSem] = useState('1');
  const [subType, setSubType] = useState<Subject['subjectType']>('THEORY');
  const [subCredits, setSubCredits] = useState('4');
  const [subFacultyId, setSubFacultyId] = useState(state.employees[0]?.id ?? '');
  const [subError, setSubError] = useState<string | null>(null);

  // Add Fee Structure form
  const [feeCat, setFeeCat] = useState('');
  const [feeDeptId, setFeeDeptId] = useState('ALL');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDueDate, setFeeDueDate] = useState('2027-01-31');
  const [feeFine, setFeeFine] = useState('0');
  const [feeError, setFeeError] = useState<string | null>(null);

  const deptMap = new Map(state.departments.map((d) => [d.id, d]));
  const empMap = new Map(state.employees.map((e) => [e.id, e]));

  const handleWizardTypeChange = (nextType: InstituteType) => {
    setWizType(nextType);
    const samples = getInstituteTerminology(nextType).sampleUnits;
    setWizUnitsText(samples.map((u) => `${u.code}: ${u.name}`).join(', '));
  };

  const handleLaunchBlank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wizName.trim()) {
      setWizError('Enter your school, college, university, or academy name.');
      return;
    }
    setWizError(null);
    const shortCode = (wizCode.trim() || wizName.trim().replace(/[^A-Za-z]/g, '').slice(0, 4) || 'INST').toUpperCase();
    const subdomain =
      wizSubdomain.trim() || `${shortCode.toLowerCase()}.classturn.edu`;
    startBlankInstitute({
      name: wizName.trim(),
      shortCode,
      subdomain,
      city: wizCity.trim() || REGION_PROFILES[wizRegion].countryName,
      instituteType: wizType,
      regionCode: wizRegion,
      academicYear: wizYear.trim() || '2026-27',
      initialUnitNames: wizUnitsText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setWizName('');
    setWizCode('');
    setWizCity('');
    setWizSubdomain('');
  };

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitCode.trim() || !unitName.trim()) {
      setUnitError(`Enter both a short code and full ${terminology.unitLabel.toLowerCase()} name.`);
      return;
    }
    setUnitError(null);
    addDepartment({
      code: unitCode.trim().toUpperCase(),
      name: unitName.trim(),
      hodName: unitHod.trim() || 'Unassigned',
      intake: Math.max(1, Number(unitIntake) || 60),
    });
    setUnitCode('');
    setUnitName('');
    setUnitHod('');
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveDept = subDeptId || state.departments[0]?.id;
    if (!subCode.trim() || !subName.trim() || !effectiveDept) {
      setSubError(`Enter subject code, name, and create at least one ${terminology.unitShort.toLowerCase()} first.`);
      return;
    }
    setSubError(null);
    addSubject({
      departmentId: effectiveDept,
      code: subCode.trim().toUpperCase(),
      name: subName.trim(),
      semester: Math.max(1, Number(subSem) || 1),
      subjectType: subType,
      credits: Math.max(1, Number(subCredits) || 3),
      facultyId: subFacultyId || state.employees[0]?.id || '',
      syllabusProgressPct: 0,
    });
    setSubCode('');
    setSubName('');
  };

  const handleAddFeeStructure = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(feeAmount);
    if (!feeCat.trim() || !numeric || numeric <= 0) {
      setFeeError('Enter a fee head name and a valid positive amount.');
      return;
    }
    setFeeError(null);
    addFeeStructure({
      departmentId: feeDeptId,
      feeCategory: feeCat.trim(),
      amount: numeric,
      dueDate: feeDueDate || '2027-01-31',
      lateFinePerDay: Math.max(0, Number(feeFine) || 0),
    });
    setFeeCat('');
    setFeeAmount('');
  };

  const readinessItems = [
    {
      label: terminology.unitPlural,
      count: state.departments.length,
      ready: state.departments.length > 0,
      actionLabel: 'Manage below',
      onClick: () => setSubTab('UNITS'),
    },
    {
      label: terminology.staffLabel,
      count: state.employees.length,
      ready: state.employees.length > 0,
      actionLabel: 'Open Staff',
      onClick: () => setActiveNav('WING_5'),
    },
    {
      label: 'Subjects / Courses',
      count: state.subjects.length,
      ready: state.subjects.length > 0,
      actionLabel: 'Manage below',
      onClick: () => setSubTab('SUBJECTS'),
    },
    {
      label: 'Fee Structures',
      count: state.feeStructures.length,
      ready: state.feeStructures.length > 0,
      actionLabel: 'Manage below',
      onClick: () => setSubTab('FEES'),
    },
    {
      label: 'Enrolled Students',
      count: state.students.length,
      ready: state.students.length > 0,
      actionLabel: 'Open Students',
      onClick: () => setActiveNav('WING_1'),
    },
    {
      label: 'Exams',
      count: state.exams.length,
      ready: state.exams.length > 0,
      actionLabel: 'Open Exams',
      onClick: () => setActiveNav('WING_3'),
    },
  ];

  const unitShortPlural = terminology.unitPlural.split(' & ')[0];

  return (
    <div className="space-y-5">
      {/* CLEAN SINGLE-OPERATION SUB-TABS FOR SETUP */}
      <div
        role="tablist"
        aria-label="Campus setup sections"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
      >
        {(
          [
            ['WIZARD', 'New Campus'],
            ['UNITS', `${unitShortPlural} (${state.departments.length})`],
            ['SUBJECTS', `Subjects (${state.subjects.length})`],
            ['FEES', `Fees (${state.feeStructures.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={subTab === key}
            onClick={() => setSubTab(key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              subTab === key
                ? 'bg-white text-[#167c73] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'WIZARD' && (
        <div className="space-y-6">
          {/* 6-STEP INITIAL COLLEGE STARTING ROADMAP */}
          <section className="rounded-xl border border-[#dadde1] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  New Institute Setup (6 Steps)
                </h2>
                <p className="text-xs text-slate-500">
                  Follow steps 1 to 6 to start a new school, college, or institute.
                </p>
              </div>
              <span className="font-mono text-xs font-medium text-[#167c73]">
                {readinessItems.filter((i) => i.ready).length} / {readinessItems.length} core masters ready
              </span>
            </div>
            <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6 text-xs">
              {[
                { num: '1', label: 'Institution Profile', hint: 'Wizard below', action: () => setSubTab('WIZARD') },
                { num: '2', label: `Add ${unitShortPlural}`, hint: `Open ${unitShortPlural}`, action: () => setSubTab('UNITS') },
                { num: '3', label: `Add ${terminology.staffLabel}`, hint: 'Open Staff', action: () => setActiveNav('WING_5') },
                { num: '4', label: 'Subjects, Fees', hint: 'Open Subjects', action: () => setSubTab('SUBJECTS') },
                { num: '5', label: 'Enroll Students', hint: 'Open Students', action: () => setActiveNav('WING_1') },
                { num: '6', label: 'Exams, Backup', hint: 'Open Exams', action: () => setActiveNav('WING_3') },
              ].map((s) => (
                <li key={s.num}>
                  <button
                    type="button"
                    onClick={s.action}
                    className="flex w-full items-start gap-2 rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-2.5 text-left hover:border-[#167c73] hover:bg-[#edf7f6]/40"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#167c73] font-mono text-[11px] font-bold text-white">
                      {s.num}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900 truncate">{s.label}</span>
                      <span className="block text-[11px] text-slate-500 truncate">{s.hint}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {/* START BLANK INSTITUTE WIZARD */}
          <section className="rounded-xl border border-[#b7dcd8] bg-white p-5">
        <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Rocket className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Configure Institution Profile &amp; Campus Setup
              </h2>
              <p className="text-xs text-slate-600">
                Initialize or reconfigure your institution profile, country, currency, academic year, and initial academic units.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-medium text-[#167c73] whitespace-nowrap shrink-0">
            Active: {activeTenant.shortCode} · {terminology.instituteLabel}
          </span>
        </div>

        <form onSubmit={handleLaunchBlank} className="mt-4 space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label htmlFor="wiz-name" className="block text-xs font-medium text-slate-700">
                Institute Name *
              </label>
              <input
                id="wiz-name"
                type="text"
                value={wizName}
                onChange={(e) => setWizName(e.target.value)}
                placeholder="e.g., Oakridge International School / Apex Medical College"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="wiz-type" className="block text-xs font-medium text-slate-700">
                Institute Type
              </label>
              <select
                id="wiz-type"
                value={wizType}
                onChange={(e) => handleWizardTypeChange(e.target.value as InstituteType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                <option value="SCHOOL">K-12 School (Grades / Terms)</option>
                <option value="ENGINEERING">Engineering College</option>
                <option value="POLYTECHNIC">Polytechnic / Diploma</option>
                <option value="DEGREE">Degree / Arts, Science College</option>
                <option value="UNIVERSITY">University (Multi-Faculty)</option>
                <option value="TRAINING">Coaching / Training Academy</option>
              </select>
            </div>
            <div>
              <label htmlFor="wiz-region" className="block text-xs font-medium text-slate-700">
                Country / Region
              </label>
              <select
                id="wiz-region"
                value={wizRegion}
                onChange={(e) => setWizRegion(e.target.value as RegionCode)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                {(Object.keys(REGION_PROFILES) as RegionCode[]).map((code) => (
                  <option key={code} value={code}>
                    {REGION_PROFILES[code].countryName} ({REGION_PROFILES[code].currencyCode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="wiz-code" className="block text-xs font-medium text-slate-700">
                Short Code
              </label>
              <input
                id="wiz-code"
                type="text"
                value={wizCode}
                onChange={(e) => setWizCode(e.target.value)}
                placeholder="OIS"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="wiz-city" className="block text-xs font-medium text-slate-700">
                City / Location
              </label>
              <input
                id="wiz-city"
                type="text"
                value={wizCity}
                onChange={(e) => setWizCity(e.target.value)}
                placeholder="e.g., Bengaluru / Toronto / Dubai"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="wiz-sub" className="block text-xs font-medium text-slate-700">
                Custom Subdomain
              </label>
              <input
                id="wiz-sub"
                type="text"
                value={wizSubdomain}
                onChange={(e) => setWizSubdomain(e.target.value)}
                placeholder="ois.classturn.edu"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="wiz-year" className="block text-xs font-medium text-slate-700">
                Academic Year
              </label>
              <input
                id="wiz-year"
                type="text"
                value={wizYear}
                onChange={(e) => setWizYear(e.target.value)}
                placeholder="2026-27"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wiz-units" className="block text-xs font-medium text-slate-700">
              Initial {getInstituteTerminology(wizType).unitPlural} (comma-separated, optional — format <span className="font-mono">CODE: Name</span>)
            </label>
            <input
              id="wiz-units"
              type="text"
              value={wizUnitsText}
              onChange={(e) => setWizUnitsText(e.target.value)}
              placeholder="e.g., GR09: Grade 9, GR10: Grade 10 or MBBS: Medicine, BDS: Dental"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          {wizError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {wizError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              Creates a fresh institution workspace while preserving administrator access. Protected by 1-click Undo.
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
              Initialize Institution
            </button>
          </div>
        </form>
      </section>

      {/* DAY-1 CAMPUS READINESS CHECKLIST */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {readinessItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="rounded-xl border border-slate-200 bg-white p-3.5 text-left hover:border-[#167c73] transition-colors"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 truncate">{item.label}</span>
              <CheckCircle2
                className={`h-3.5 w-3.5 shrink-0 ${item.ready ? 'text-emerald-600' : 'text-slate-300'}`}
                aria-hidden="true"
              />
            </div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {item.count}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-[#167c73]">{item.actionLabel} &rarr;</div>
          </button>
        ))}
      </section>
        </div>
      )}

      {/* MASTER DATA MANAGERS */}
      {subTab !== 'WIZARD' && (
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {subTab === 'UNITS'
                ? `${unitShortPlural} (${activeTenant.shortCode})`
                : subTab === 'SUBJECTS'
                  ? `Subjects (${activeTenant.shortCode})`
                  : `Fee Structures (${activeTenant.shortCode})`}
            </h2>
            <p className="text-xs text-slate-500">
              {subTab === 'UNITS'
                ? `Add or remove ${terminology.unitPlural.toLowerCase()} for your campus.`
                : subTab === 'SUBJECTS'
                  ? 'Add subjects and assign faculty for Timetable, Attendance, and Exams.'
                  : 'Define fee categories and bill enrolled students in 1 click.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'UNITS' && (
              <>
                <BulkImportButton
                  buttonLabel="Import Excel/CSV"
                  title={`Bulk Import ${unitShortPlural}`}
                  description="Upload Excel (.xlsx) or CSV to add multiple departments/classes at once."
                  templateBaseName={`${activeTenant.shortCode}_Departments`}
                  sheetName="Departments"
                  columns={[
                    { key: 'code', label: 'Code', aliases: ['DeptCode', 'BranchCode'], required: true, example: 'CSE' },
                    { key: 'name', label: 'Name', aliases: ['Department', 'Branch'], required: true, example: 'Computer Science & Engineering' },
                    { key: 'hodName', label: 'HOD / Head', aliases: ['HOD', 'Head'], example: 'Dr. A. Sharma' },
                    { key: 'intake', label: 'Intake', aliases: ['Capacity', 'Seats'], example: '60' },
                  ]}
                  validateRow={(r) => {
                    if (!r.code || !r.name) return { ok: false, error: 'Code and Name are required.' };
                    return { ok: true, value: { code: r.code.toUpperCase(), name: r.name, hodName: r.hodName || 'Unassigned', intake: Math.max(1, Number(r.intake) || 60) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addDepartment(row)); return rows.length; }}
                />
                <button type="button" onClick={() => exportTableCsv(`${activeTenant.shortCode}_Departments`, ['Code', 'Name', 'HOD', 'Intake'], state.departments.map((d) => [d.code, d.name, d.hodName, d.intake]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />CSV</button>
                <button type="button" onClick={() => exportTableExcel(`${activeTenant.shortCode}_Departments`, 'Departments', ['Code', 'Name', 'HOD', 'Intake'], state.departments.map((d) => [d.code, d.name, d.hodName, d.intake]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />Excel</button>
              </>
            )}
            {subTab === 'SUBJECTS' && (
              <>
                <BulkImportButton
                  buttonLabel="Import Excel/CSV"
                  title="Bulk Import Subjects / Courses"
                  description="Upload Excel (.xlsx) or CSV of subjects mapped to department codes."
                  templateBaseName={`${activeTenant.shortCode}_Subjects`}
                  sheetName="Subjects"
                  columns={[
                    { key: 'code', label: 'Subject Code', aliases: ['Code'], required: true, example: 'CS301' },
                    { key: 'name', label: 'Subject Name', aliases: ['Name', 'Title'], required: true, example: 'Data Structures' },
                    { key: 'deptCode', label: 'Department Code', aliases: ['Dept', 'Branch', 'Department'], example: state.departments[0]?.code ?? 'CSE' },
                    { key: 'semester', label: 'Semester', aliases: ['Term', 'Year'], example: '3' },
                    { key: 'subjectType', label: 'Type', aliases: ['Kind'], example: 'THEORY' },
                    { key: 'credits', label: 'Credits', example: '4' },
                  ]}
                  validateRow={(r) => {
                    if (!r.code || !r.name) return { ok: false, error: 'Subject Code and Name are required.' };
                    const matchedDept = state.departments.find((d) => d.code.toLowerCase() === r.deptCode.toLowerCase() || d.name.toLowerCase() === r.deptCode.toLowerCase()) ?? state.departments[0];
                    if (!matchedDept) return { ok: false, error: 'Create at least one department first.' };
                    const stRaw = r.subjectType.toUpperCase();
                    const subjectType: 'THEORY' | 'LAB' | 'PROJECT' = stRaw === 'LAB' ? 'LAB' : stRaw === 'PROJECT' ? 'PROJECT' : 'THEORY';
                    return { ok: true, value: { departmentId: matchedDept.id, code: r.code.toUpperCase(), name: r.name, semester: Math.max(1, Number(r.semester) || 1), subjectType, credits: Math.max(1, Number(r.credits) || 3), facultyId: state.employees[0]?.id ?? '', syllabusProgressPct: 0 } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addSubject(row)); return rows.length; }}
                />
                <button type="button" onClick={() => exportTableCsv(`${activeTenant.shortCode}_Subjects`, ['Code', 'Name', 'Department', 'Semester', 'Type', 'Credits'], state.subjects.map((s) => [s.code, s.name, state.departments.find((d) => d.id === s.departmentId)?.code ?? '', s.semester, s.subjectType, s.credits]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />CSV</button>
                <button type="button" onClick={() => exportTableExcel(`${activeTenant.shortCode}_Subjects`, 'Subjects', ['Code', 'Name', 'Department', 'Semester', 'Type', 'Credits'], state.subjects.map((s) => [s.code, s.name, state.departments.find((d) => d.id === s.departmentId)?.code ?? '', s.semester, s.subjectType, s.credits]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />Excel</button>
              </>
            )}
            {subTab === 'FEES' && (
              <>
                <BulkImportButton
                  buttonLabel="Import Excel/CSV"
                  title="Bulk Import Fee Structures"
                  description="Upload Excel (.xlsx) or CSV of fee categories, amounts, and due dates."
                  templateBaseName={`${activeTenant.shortCode}_Fee_Structures`}
                  sheetName="Fee Structures"
                  columns={[
                    { key: 'deptCode', label: 'Department Code', aliases: ['Dept', 'Department', 'Branch'], example: state.departments[0]?.code ?? 'ALL' },
                    { key: 'feeCategory', label: 'Fee Category', aliases: ['Category', 'FeeHead', 'Name'], required: true, example: 'Tuition Fee' },
                    { key: 'amount', label: 'Amount', required: true, example: '45000' },
                    { key: 'dueDate', label: 'Due Date', example: '2027-01-31' },
                    { key: 'lateFinePerDay', label: 'Late Fine/Day', aliases: ['LateFine'], example: '50' },
                  ]}
                  validateRow={(r) => {
                    const amt = Number(r.amount);
                    if (!r.feeCategory || !Number.isFinite(amt) || amt <= 0) return { ok: false, error: 'Fee Category and positive Amount are required.' };
                    const matchedDept = r.deptCode.toUpperCase() === 'ALL' ? 'ALL' : (state.departments.find((d) => d.code.toLowerCase() === r.deptCode.toLowerCase())?.id ?? 'ALL');
                    return { ok: true, value: { departmentId: matchedDept, feeCategory: r.feeCategory, amount: amt, dueDate: r.dueDate || '2027-01-31', lateFinePerDay: Math.max(0, Number(r.lateFinePerDay) || 0) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addFeeStructure(row)); return rows.length; }}
                />
                <button type="button" onClick={() => exportTableCsv(`${activeTenant.shortCode}_Fee_Structures`, ['Department', 'Category', 'Amount', 'Due Date', 'Late Fine/Day'], state.feeStructures.map((f) => [f.departmentId === 'ALL' ? 'ALL' : (state.departments.find((d) => d.id === f.departmentId)?.code ?? f.departmentId), f.feeCategory, f.amount, f.dueDate, f.lateFinePerDay]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />CSV</button>
                <button type="button" onClick={() => exportTableExcel(`${activeTenant.shortCode}_Fee_Structures`, 'Fee Structures', ['Department', 'Category', 'Amount', 'Due Date', 'Late Fine/Day'], state.feeStructures.map((f) => [f.departmentId === 'ALL' ? 'ALL' : (state.departments.find((d) => d.id === f.departmentId)?.code ?? f.departmentId), f.feeCategory, f.amount, f.dueDate, f.lateFinePerDay]))} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" aria-hidden="true" />Excel</button>
              </>
            )}
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#167c73]">
              {subTab === 'UNITS' ? <Building2 className="h-4 w-4" aria-hidden="true" /> : subTab === 'SUBJECTS' ? <BookOpen className="h-4 w-4" aria-hidden="true" /> : <Wallet className="h-4 w-4" aria-hidden="true" />}
              <span>{subTab === 'UNITS' ? `${state.departments.length} configured` : subTab === 'SUBJECTS' ? `${state.subjects.length} subjects` : `${state.feeStructures.length} fee heads`}</span>
            </span>
          </div>
        </div>

        {/* SUB-TAB 1: UNITS / BRANCHES / GRADES */}
        {subTab === 'UNITS' && (
          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
            <form onSubmit={handleAddUnit} className="lg:col-span-4 space-y-3" noValidate>
              <h3 className="text-sm font-semibold text-slate-900">
                Add {terminology.unitLabel}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-ucode" className="block text-xs font-medium text-slate-700">
                    Short Code *
                  </label>
                  <input
                    id="m-ucode"
                    type="text"
                    value={unitCode}
                    onChange={(e) => setUnitCode(e.target.value)}
                    placeholder="e.g., GR10 / MBBS / AI"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="m-uintake" className="block text-xs font-medium text-slate-700">
                    Seat Intake
                  </label>
                  <input
                    id="m-uintake"
                    type="number"
                    min={1}
                    value={unitIntake}
                    onChange={(e) => setUnitIntake(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="m-uname" className="block text-xs font-medium text-slate-700">
                  Full {terminology.unitLabel} Name *
                </label>
                <input
                  id="m-uname"
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="e.g., Grade 10 Science / Artificial Intelligence"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="m-uhod" className="block text-xs font-medium text-slate-700">
                  {terminology.leadLabel} Name
                </label>
                <input
                  id="m-uhod"
                  type="text"
                  value={unitHod}
                  onChange={(e) => setUnitHod(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {unitError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {unitError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add {terminology.unitShort}
              </button>
            </form>

            <div className="lg:col-span-8 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">{terminology.unitLabel}</th>
                    <th className="px-4 py-2.5">{terminology.leadLabel}</th>
                    <th className="px-4 py-2.5 text-right">Intake</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.departments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                        No {terminology.unitPlural.toLowerCase()} added yet. Use the form on the left to add your first {terminology.unitLabel.toLowerCase()}.
                      </td>
                    </tr>
                  ) : (
                    state.departments.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#167c73]">
                          {d.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{d.name}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{d.hodName}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                          {d.intake}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label={`Delete ${d.code}`}
                            onClick={() => deleteDepartment(d.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUB-TAB 2: SUBJECTS & FACULTY ALLOCATION */}
        {subTab === 'SUBJECTS' && (
          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
            <form onSubmit={handleAddSubject} className="lg:col-span-4 space-y-3" noValidate>
              <h3 className="text-sm font-semibold text-slate-900">Add Subject / Course</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-scode" className="block text-xs font-medium text-slate-700">
                    Subject Code *
                  </label>
                  <input
                    id="m-scode"
                    type="text"
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="PHY101"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="m-stype" className="block text-xs font-medium text-slate-700">
                    Type
                  </label>
                  <select
                    id="m-stype"
                    value={subType}
                    onChange={(e) => setSubType(e.target.value as Subject['subjectType'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="THEORY">Theory</option>
                    <option value="LAB">Lab / Practical</option>
                    <option value="ELECTIVE">Elective</option>
                    <option value="PROJECT">Project</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="m-sname" className="block text-xs font-medium text-slate-700">
                  Subject Name *
                </label>
                <input
                  id="m-sname"
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g., Applied Physics"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <label htmlFor="m-sdept" className="block text-xs font-medium text-slate-700">
                    {terminology.unitShort}
                  </label>
                  <select
                    id="m-sdept"
                    value={subDeptId || state.departments[0]?.id || ''}
                    onChange={(e) => setSubDeptId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="m-ssem" className="block text-xs font-medium text-slate-700">
                    {terminology.periodLabel}
                  </label>
                  <input
                    id="m-ssem"
                    type="number"
                    min={1}
                    max={12}
                    value={subSem}
                    onChange={(e) => setSubSem(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="m-scred" className="block text-xs font-medium text-slate-700">
                    Credits
                  </label>
                  <input
                    id="m-scred"
                    type="number"
                    min={1}
                    max={10}
                    value={subCredits}
                    onChange={(e) => setSubCredits(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="m-sfac" className="block text-xs font-medium text-slate-700">
                  Assigned Teacher / Faculty
                </label>
                <select
                  id="m-sfac"
                  value={subFacultyId || state.employees[0]?.id || ''}
                  onChange={(e) => setSubFacultyId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="">Unassigned</option>
                  {state.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              {subError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {subError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Subject
              </button>
            </form>

            <div className="lg:col-span-8 overflow-x-auto rounded-lg border border-slate-200 max-h-[380px]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Code / Name</th>
                    <th className="px-4 py-2.5">{terminology.unitShort} / {terminology.periodLabel}</th>
                    <th className="px-4 py-2.5">Assigned Staff</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.subjects.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                        No subjects added yet. Add subjects here to unlock Timetable Solver, Attendance, and Exams.
                      </td>
                    </tr>
                  ) : (
                    state.subjects.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900">
                            <span className="font-mono text-xs text-[#167c73] mr-1.5">{s.code}</span>
                            {s.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.subjectType} · {s.credits} credits
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                          {deptMap.get(s.departmentId)?.code ?? '—'} · {terminology.periodLabel} {s.semester}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {empMap.get(s.facultyId)?.fullName ?? 'Unassigned'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label={`Delete subject ${s.code}`}
                            onClick={() => deleteSubject(s.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUB-TAB 3: FEE STRUCTURES & BATCH INVOICING */}
        {subTab === 'FEES' && (
          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
            <form onSubmit={handleAddFeeStructure} className="lg:col-span-4 space-y-3" noValidate>
              <h3 className="text-sm font-semibold text-slate-900">
                Add Fee Structure ({regionProfile.currencyCode})
              </h3>
              <div>
                <label htmlFor="m-fcat" className="block text-xs font-medium text-slate-700">
                  Fee Category / Head *
                </label>
                <input
                  id="m-fcat"
                  type="text"
                  value={feeCat}
                  onChange={(e) => setFeeCat(e.target.value)}
                  placeholder="e.g., Annual Tuition / Lab / Transport Fee"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="m-fdept" className="block text-xs font-medium text-slate-700">
                  Applicable {terminology.unitLabel}
                </label>
                <select
                  id="m-fdept"
                  value={feeDeptId}
                  onChange={(e) => setFeeDeptId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="ALL">All {terminology.unitPlural}</option>
                  {state.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-famt" className="block text-xs font-medium text-slate-700">
                    Amount ({regionProfile.currencySymbol.trim()}) *
                  </label>
                  <input
                    id="m-famt"
                    type="number"
                    min={1}
                    value={feeAmount}
                    onChange={(e) => setFeeAmount(e.target.value)}
                    placeholder="2500"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="m-fdue" className="block text-xs font-medium text-slate-700">
                    Due Date
                  </label>
                  <input
                    id="m-fdue"
                    type="date"
                    value={feeDueDate}
                    onChange={(e) => setFeeDueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="m-ffine" className="block text-xs font-medium text-slate-700">
                  Late Fine / Day ({regionProfile.currencySymbol.trim()})
                </label>
                <input
                  id="m-ffine"
                  type="number"
                  min={0}
                  value={feeFine}
                  onChange={(e) => setFeeFine(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
              </div>
              {feeError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {feeError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Save Fee Structure
              </button>
            </form>

            <div className="lg:col-span-8 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Fee Category</th>
                    <th className="px-4 py-2.5">Scope</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.feeStructures.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                        No fee structures defined yet. Create tuition, lab, hostel, or bus fees on the left, then assign them to enrolled students in 1 click.
                      </td>
                    </tr>
                  ) : (
                    state.feeStructures.map((f) => (
                      <tr key={f.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{f.feeCategory}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {f.departmentId === 'ALL'
                            ? 'ALL'
                            : deptMap.get(f.departmentId)?.code ?? f.departmentId}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatMoney(f.amount)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                          {f.dueDate}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => generateFeeDuesForStructure(f.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#b7dcd8] bg-[#edf7f6] px-2.5 py-1 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
                            >
                              <Users className="h-3 w-3" aria-hidden="true" />
                              Bill Students
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete fee structure ${f.feeCategory}`}
                              onClick={() => deleteFeeStructure(f.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      )}
    </div>
  );
};
