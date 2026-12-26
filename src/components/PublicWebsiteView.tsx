import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  FileCheck2,
  Globe,
  GraduationCap,
  LogIn,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import campusHeroImg from '../assets/images/campus_hero_courtyard_1798284410222.jpg';
import campusLabImg from '../assets/images/campus_innovation_lab_1798284410257.jpg';
import { useErp } from '../state/ErpContext';
import { WebsiteTheme } from '../types/erp';
import { inferStaffGroup } from '../utils/instituteTerminology';

const THEME_STYLES: Record<
  WebsiteTheme,
  {
    primaryBg: string;
    primaryHover: string;
    primaryText: string;
    softBg: string;
    borderSoft: string;
    darkBg: string;
  }
> = {
  CLASSIC_TEAL: {
    primaryBg: 'bg-[#167c73]',
    primaryHover: 'hover:bg-[#11635b]',
    primaryText: 'text-[#167c73]',
    softBg: 'bg-[#edf7f6]',
    borderSoft: 'border-[#b7dcd8]',
    darkBg: 'bg-[#0d3b37]',
  },
  ROYAL_NAVY: {
    primaryBg: 'bg-[#1e3a8a]',
    primaryHover: 'hover:bg-[#172554]',
    primaryText: 'text-[#1e3a8a]',
    softBg: 'bg-[#eff6ff]',
    borderSoft: 'border-[#bfdbfe]',
    darkBg: 'bg-[#111c44]',
  },
  SLATE_ACADEMIC: {
    primaryBg: 'bg-[#334155]',
    primaryHover: 'hover:bg-[#1e293b]',
    primaryText: 'text-[#334155]',
    softBg: 'bg-[#f1f5f9]',
    borderSoft: 'border-[#cbd5e1]',
    darkBg: 'bg-[#0f172a]',
  },
  WARM_HERITAGE: {
    primaryBg: 'bg-[#9a3412]',
    primaryHover: 'hover:bg-[#7c2d12]',
    primaryText: 'text-[#9a3412]',
    softBg: 'bg-[#fff7ed]',
    borderSoft: 'border-[#fed7aa]',
    darkBg: 'bg-[#431407]',
  },
};

export const PublicWebsiteView: React.FC = () => {
  const {
    state,
    activeTenant,
    formatMoney,
    setPublicSiteMode,
    setLoginModalOpen,
    addEnquiry,
  } = useErp();

  const cfg = state.websiteConfig;
  const theme = THEME_STYLES[cfg.theme] ?? THEME_STYLES.CLASSIC_TEAL;
  const heroImage = cfg.heroBannerStyle === 'LAB' ? campusLabImg : campusHeroImg;
  const secondaryImage = cfg.heroBannerStyle === 'LAB' ? campusHeroImg : campusLabImg;
  const liveDomain = cfg.customDomain?.trim() || activeTenant.subdomain;

  // Public-only slices (strict security separation: zero salaries, personal phones, attendance, or private fee balances)
  const publicNotices = useMemo(
    () => state.notices.filter((n) => n.showOnWebsite),
    [state.notices]
  );

  const publicFaculty = useMemo(
    () =>
      state.employees
        .filter((e) => e.isActive && inferStaffGroup(e) === 'Teaching')
        .map((e) => ({
          id: e.id,
          fullName: e.fullName,
          designation: e.designation,
          qualification: e.qualification,
          departmentName:
            state.departments.find((d) => d.id === e.departmentId)?.name ?? 'General Studies',
        })),
    [state.employees, state.departments]
  );

  const publicCommittees = useMemo(
    () => state.committees.filter((c) => c.showOnWebsite),
    [state.committees]
  );

  const publicEvents = useMemo(
    () => state.campusEvents.filter((e) => e.showOnWebsite),
    [state.campusEvents]
  );

  const publicTenders = useMemo(
    () => state.purchaseOrders.filter((po) => po.status === 'QUOTATION'),
    [state.purchaseOrders]
  );

  // Instant Certificate / Transcript Verification
  const [verifyQuery, setVerifyQuery] = useState('');
  const [verifySearched, setVerifySearched] = useState(false);

  const verificationResult = useMemo(() => {
    const q = verifyQuery.trim().toLowerCase();
    if (!q) return null;

    const certMatch = state.certificates.find((c) => c.serialNo.toLowerCase() === q);
    const studentMatch = certMatch
      ? state.students.find((s) => s.id === certMatch.studentId)
      : state.students.find((s) => s.pinOrRollNo.toLowerCase() === q);

    if (!studentMatch) return null;

    const dept = state.departments.find((d) => d.id === studentMatch.departmentId);
    const issuedCerts = state.certificates.filter((c) => c.studentId === studentMatch.id);
    return {
      fullName: studentMatch.fullName,
      rollNo: studentMatch.pinOrRollNo,
      program: dept?.name ?? 'General Program',
      term: `Term ${studentMatch.semester}`,
      status: studentMatch.status,
      cgpa: studentMatch.cgpa,
      certificates: issuedCerts,
    };
  }, [verifyQuery, state.students, state.certificates, state.departments]);

  // Public Online Admissions Enquiry Form (feeds straight into ERP Admissions pipeline)
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqDeptId, setEnqDeptId] = useState(state.departments[0]?.id ?? '');
  const [enqSubmitted, setEnqSubmitted] = useState(false);

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enqName.trim() || !enqPhone.trim()) return;
    const followup = new Date();
    followup.setDate(followup.getDate() + 2);
    addEnquiry({
      applicantName: enqName.trim(),
      phone: enqPhone.trim(),
      email: enqEmail.trim() || `${enqName.trim().toLowerCase().replace(/\s+/g, '.')}@applicant.edu`,
      departmentId: enqDeptId || state.departments[0]?.id || '',
      source: 'Website',
      stage: 'NEW',
      counselorName: 'Admissions Desk',
      nextFollowupDate: followup.toISOString().slice(0, 10),
      notes: `Submitted via public institute website (${liveDomain})`,
    });
    setEnqName('');
    setEnqPhone('');
    setEnqEmail('');
    setEnqSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#1c1e21]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold text-white ${theme.primaryBg}`}
            >
              {activeTenant.shortCode.slice(0, 2)}
            </span>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate max-w-[260px]">
              {activeTenant.name}
            </span>
          </div>

          <nav
            aria-label="Public Website Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#about" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#programs" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Programs
            </a>
            <a href="#faculty" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Faculty
            </a>
            <a href="#verify" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Verify
            </a>
            <a href="#apply" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Apply
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPublicSiteMode(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to ERP
            </button>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 ${theme.primaryBg} ${theme.primaryHover}`}
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              ERP Login
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Globe className={`h-3.5 w-3.5 ${theme.primaryText}`} aria-hidden="true" />
              <span className="font-mono text-slate-700">https://{liveDomain}</span>
              <span>·</span>
              <span>Academic Year {activeTenant.academicYear}</span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl leading-[1.12]">
              {activeTenant.name}
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              {cfg.tagline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {cfg.admissionsOpen && (
                <a
                  href="#apply"
                  className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white ${theme.primaryBg} ${theme.primaryHover} whitespace-nowrap`}
                >
                  Apply for Admission
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              <a
                href="#verify"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileCheck2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
                Verify Certificate
              </a>
            </div>

            {/* Clean Key Campus Figures */}
            <div className="grid grid-cols-3 gap-4 border-t border-slate-200 pt-6">
              <div>
                <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {state.departments.length}
                </div>
                <div className="text-xs text-slate-500">Academic Programs</div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {publicFaculty.length}
                </div>
                <div className="text-xs text-slate-500">Teaching Faculty</div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {state.placementDrives.length}
                </div>
                <div className="text-xs text-slate-500">Hiring Partners</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm aspect-[16/10]">
              <img
                src={heroImage}
                alt={`${activeTenant.name} campus view`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Auto-Synced Public Notices & Upcoming Dates */}
      <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Latest Campus Notices
              </h2>
              <span className="text-xs text-slate-500">Live from ERP Notice Board</span>
            </div>
            {publicNotices.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No public notices published yet. Staff can enable "Show on Website" inside ERP Notices.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {publicNotices.slice(0, 5).map((notice) => (
                  <article key={notice.id} className="p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
                      <span className={`font-semibold ${theme.primaryText}`}>{notice.category}</span>
                      <span className="font-mono tabular-nums">{notice.publishedAt.slice(0, 10)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{notice.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{notice.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Academic Calendar
              </h2>
              <span className="text-xs text-slate-500">Key Dates</span>
            </div>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {state.holidays.slice(0, 6).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500">{item.kind}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 tabular-nums shrink-0">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {item.date}
                  </div>
                </div>
              ))}
              {state.holidays.length === 0 && (
                <p className="p-5 text-sm text-slate-500">No upcoming dates listed.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* About Section with Secondary Visual */}
      <section id="about" className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-[4/3]">
              <img
                src={secondaryImage}
                alt="Campus teaching and laboratory facilities"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-4">
            <p className={`text-xs font-semibold uppercase tracking-wider ${theme.primaryText}`}>
              About Our Institute
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Built for practical learning and career readiness
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{cfg.aboutText}</p>
            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3 text-xs text-slate-700">
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <MapPin className={`h-4 w-4 shrink-0 ${theme.primaryText}`} aria-hidden="true" />
                <span>{cfg.address}</span>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <Mail className={`h-4 w-4 shrink-0 ${theme.primaryText}`} aria-hidden="true" />
                <span className="break-all">{cfg.contactEmail}</span>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <Phone className={`h-4 w-4 shrink-0 ${theme.primaryText}`} aria-hidden="true" />
                <span className="font-mono">{cfg.contactPhone}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Programs & Public Fee Summary */}
      <section id="programs" className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Programs and Departments
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Auto-synced from active academic departments and fee schedules.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {state.departments.map((dept) => {
            const deptFacultyCount = publicFaculty.filter(
              (f) => f.departmentName === dept.name
            ).length;
            const deptFees = state.feeStructures.filter((fs) => fs.departmentId === dept.id);
            const annualFee = deptFees.reduce((sum, f) => sum + f.amount, 0);
            return (
              <div
                key={dept.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className={`font-mono font-semibold ${theme.primaryText}`}>
                      {dept.code}
                    </span>
                    <span>{deptFacultyCount} faculty</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{dept.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Program Head: {dept.hodName || 'Department Office'}
                  </p>
                </div>
                {cfg.showFeeSummary && annualFee > 0 && (
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Published Tuition / Term</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(annualFee)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Public Faculty List (Public-Only Fields) */}
      <section id="faculty" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">Faculty Directory</h2>
            <p className="mt-1 text-sm text-slate-600">
              Public academic profile list (private phone numbers and payroll remain protected inside ERP).
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {publicFaculty.slice(0, 12).map((fac) => (
              <div
                key={fac.id}
                className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 space-y-1"
              >
                <p className="text-sm font-semibold text-slate-900">{fac.fullName}</p>
                <p className={`text-xs font-medium ${theme.primaryText}`}>{fac.designation}</p>
                <p className="text-xs text-slate-600">{fac.departmentName}</p>
                <p className="text-[11px] text-slate-500">{fac.qualification}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Placements, Campus Events & Governance Committees */}
      <section className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-10">
        {cfg.showPlacements && state.placementDrives.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Career Services and Recruiters
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {state.placementDrives.slice(0, 6).map((drive) => (
                <div
                  key={drive.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">{drive.companyName}</h3>
                    <Award className={`h-4 w-4 ${theme.primaryText}`} aria-hidden="true" />
                  </div>
                  <p className="text-xs text-slate-600">{drive.roleTitle}</p>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-500">
                    <span>Drive: {drive.driveDate}</span>
                    <span className="font-mono font-medium text-slate-800 tabular-nums">
                      Min GPA {drive.minCgpa}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {publicEvents.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Campus Events and Clubs
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {publicEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className={`font-semibold ${theme.primaryText}`}>{ev.category}</span>
                    <span className="font-mono tabular-nums">{ev.date}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{ev.title}</h3>
                  <p className="text-xs text-slate-600">Coordinator: {ev.coordinator}</p>
                  {ev.notes && <p className="text-xs text-slate-500">{ev.notes}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Public Governance & Mandatory Disclosures */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className={`h-5 w-5 ${theme.primaryText}`} aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Public Governance and Safety Cells
              </h2>
            </div>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {publicCommittees.map((com) => (
                <div key={com.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">{com.name}</h3>
                    <span className="text-xs font-medium text-slate-500">{com.category}</span>
                  </div>
                  <p className="text-xs text-slate-600">Chair: {com.chairName}</p>
                  <p className="text-xs text-slate-500">Members: {com.members.join(', ')}</p>
                </div>
              ))}
              {publicCommittees.length === 0 && (
                <p className="p-4 text-sm text-slate-500">No public committees published.</p>
              )}
            </div>
          </div>

          {/* Public Procurement & Tenders */}
          {cfg.showPublicTenders && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className={`h-5 w-5 ${theme.primaryText}`} aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Public Tenders and Procurement
                </h2>
              </div>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {publicTenders.map((po) => (
                  <div key={po.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{po.itemName}</p>
                      <p className="text-xs text-slate-500">
                        Ref {po.poNo} · Category: {po.category} · Qty {po.quantity}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                      {po.createdAt}
                    </span>
                  </div>
                ))}
                {publicTenders.length === 0 && (
                  <p className="p-4 text-sm text-slate-500">
                    No open public tender quotations at this time.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Instant Certificate & Transcript Verification + Online Admissions Enquiry */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Verify Certificate / Transcript */}
          <div id="verify" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileCheck2 className={`h-5 w-5 ${theme.primaryText}`} aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Verify Certificate or Transcript
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Employers and universities can verify student records instantly using Roll Number or Certificate Serial Number.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setVerifySearched(true);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={verifyQuery}
                onChange={(e) => {
                  setVerifyQuery(e.target.value);
                  setVerifySearched(false);
                }}
                placeholder={`Try ${state.students[0]?.pinOrRollNo ?? '23001-CM-001'}`}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
              />
              <button
                type="submit"
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white ${theme.primaryBg} ${theme.primaryHover} whitespace-nowrap`}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Verify
              </button>
            </form>

            {verifySearched && verificationResult && (
              <div className={`rounded-xl border p-5 space-y-3 ${theme.softBg} ${theme.borderSoft}`}>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Verified Official Record
                </div>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Student Name</dt>
                    <dd className="font-semibold text-slate-900">{verificationResult.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">ID / Roll No</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {verificationResult.rollNo}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Program</dt>
                    <dd className="font-medium text-slate-900">{verificationResult.program}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Standing / CGPA</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">
                      {verificationResult.status} · {verificationResult.cgpa.toFixed(2)}
                    </dd>
                  </div>
                </dl>
                {verificationResult.certificates.length > 0 && (
                  <div className="border-t border-slate-200/80 pt-2.5">
                    <p className="text-xs font-semibold text-slate-700 mb-1.5">
                      Issued Official Certificates
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {verificationResult.certificates.map((c) => (
                        <li key={c.id} className="flex justify-between font-mono">
                          <span>
                            {c.certificateType} ({c.serialNo})
                          </span>
                          <span>{c.issuedDate}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {verifySearched && !verificationResult && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                No matching record found for "{verifyQuery}". Check the exact Roll Number or Certificate Serial Number.
              </div>
            )}
          </div>

          {/* Online Admission Enquiry Form */}
          <div id="apply" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <GraduationCap className={`h-5 w-5 ${theme.primaryText}`} aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Admissions Enquiry
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Submit your interest online. Your enquiry goes straight to our Admissions Office inside the ERP.
            </p>
            <form
              onSubmit={handleEnquirySubmit}
              className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pub-enq-name" className="block text-xs font-medium text-slate-700">
                    Applicant Name
                  </label>
                  <input
                    id="pub-enq-name"
                    type="text"
                    required
                    value={enqName}
                    onChange={(e) => setEnqName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="pub-enq-phone" className="block text-xs font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    id="pub-enq-phone"
                    type="tel"
                    required
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value)}
                    placeholder="+1 / +91 phone"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pub-enq-email" className="block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    id="pub-enq-email"
                    type="email"
                    value={enqEmail}
                    onChange={(e) => setEnqEmail(e.target.value)}
                    placeholder="student@email.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="pub-enq-dept" className="block text-xs font-medium text-slate-700">
                    Program of Interest
                  </label>
                  <select
                    id="pub-enq-dept"
                    value={enqDeptId}
                    onChange={(e) => setEnqDeptId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${theme.primaryBg} ${theme.primaryHover}`}
                >
                  Submit Enquiry
                </button>
                {enqSubmitted && (
                  <span className="text-xs font-medium text-emerald-700">
                    Enquiry received and sent to Admissions Desk.
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className={`${theme.darkBg} text-slate-200`}>
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 text-xs">
          <div>
            <p className="font-semibold text-white">{activeTenant.name}</p>
            <p className="mt-1 text-slate-300">
              {cfg.address} · {cfg.contactEmail}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono text-slate-300">{liveDomain}</span>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="rounded-md bg-white/10 px-3 py-1.5 font-medium text-white hover:bg-white/20 whitespace-nowrap"
            >
              Staff / Student Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
