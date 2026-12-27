import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  Globe,
  GraduationCap,
  LogIn,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import campusHeroImg from '../assets/images/campus_hero_courtyard_1798284410222.jpg';
import campusLabImg from '../assets/images/campus_innovation_lab_1798284410257.jpg';
import campusSchoolImg from '../assets/images/campus_school_bright_1798320336182.jpg';
import campusAcademyImg from '../assets/images/campus_academy_lecture_1798320337461.jpg';
import { useErp } from '../state/ErpContext';
import { inferStaffGroup } from '../utils/instituteTerminology';
import {
  resolveLayoutTemplate,
  resolvePublicSiteUrl,
  resolveWebsitePalette,
} from '../utils/websiteThemeEngine';
import { PersonAvatar } from './PersonAvatar';

const HERO_IMAGES = {
  CAMPUS: campusHeroImg,
  LAB: campusLabImg,
  SCHOOL: campusSchoolImg,
  ACADEMY: campusAcademyImg,
} as const;

export const PublicWebsiteView: React.FC = () => {
  const {
    state,
    activeTenant,
    formatMoney,
    isAuthenticated,
    setPublicSiteMode,
    setLoginModalOpen,
    addEnquiry,
  } = useErp();

  const cfg = state.websiteConfig;
  const layoutTemplate = resolveLayoutTemplate(cfg, activeTenant);
  const palette = useMemo(() => resolveWebsitePalette(cfg), [cfg]);
  const resolvedUrl = useMemo(
    () => resolvePublicSiteUrl(cfg, activeTenant),
    [cfg, activeTenant]
  );

  const heroImage = cfg.customHeroImageUrl?.trim() || (HERO_IMAGES[cfg.heroBannerStyle] ?? campusHeroImg);
  const showNotices = cfg.showNotices !== false;
  const showAbout = cfg.showAbout !== false;
  const showPrograms = cfg.showPrograms !== false;
  const showFaculty = cfg.showFaculty !== false;
  const showEvents = cfg.showEvents !== false;
  const showCommittees = cfg.showCommittees !== false;
  const showVerifyPortal = cfg.showVerifyPortal !== false;
  const showGallery = cfg.showGallery !== false;
  const showContactFooter = cfg.showContactFooter !== false;
  const galleryImages = cfg.galleryImages ?? [];
  const defaultSecondaryImage =
    cfg.heroBannerStyle === 'LAB'
      ? campusHeroImg
      : cfg.heroBannerStyle === 'SCHOOL'
        ? campusHeroImg
        : cfg.heroBannerStyle === 'ACADEMY'
          ? campusLabImg
          : campusLabImg;
  const secondaryImage = cfg.customAboutImageUrl?.trim() || defaultSecondaryImage;

  const isUniversity = layoutTemplate === 'CLASSIC_UNIVERSITY';
  const isSchool = layoutTemplate === 'K12_SCHOOL';
  const isAcademy = layoutTemplate === 'COACHING_ACADEMY';

  const headingFontClass = isUniversity ? 'font-serif' : 'font-display';

  const scopedThemeCss = useMemo(
    () => `
      .classturn-public-site {
        --site-primary: ${palette.primary};
        --site-primary-hover: ${palette.primaryHover};
        --site-primary-ink: ${palette.primaryInk};
        --site-accent: ${palette.accent};
        --site-accent-ink: ${palette.accentInk};
        --site-soft: ${palette.softSurface};
        --site-border: ${palette.softBorder};
        --site-dark: ${palette.darkSurface};
      }
      .site-btn-primary {
        background-color: var(--site-primary);
        color: var(--site-primary-ink);
      }
      .site-btn-primary:hover {
        background-color: var(--site-primary-hover);
      }
    `,
    [palette]
  );

  // Public-only slices (strict privacy boundary: zero salaries, personal phones, attendance, or private fee balances)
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
          photoUrl: e.photoUrl,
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
      photoUrl: studentMatch.photoUrl,
      gender: studentMatch.gender,
      program: dept?.name ?? 'General Program',
      term: `Term ${studentMatch.semester}`,
      status: studentMatch.status,
      cgpa: studentMatch.cgpa,
      certificates: issuedCerts,
    };
  }, [verifyQuery, state.students, state.certificates, state.departments]);

  // Public Online Admissions / Counseling Enquiry Form
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqDeptId, setEnqDeptId] = useState(state.departments[0]?.id ?? '');
  const [enqSubmitted, setEnqSubmitted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enqName.trim() || !enqPhone.trim()) return;
    const followup = new Date();
    followup.setDate(followup.getDate() + 2);
    addEnquiry({
      applicantName: enqName.trim(),
      phone: enqPhone.trim(),
      email:
        enqEmail.trim() ||
        `${enqName.trim().toLowerCase().replace(/\s+/g, '.')}@applicant.edu`,
      departmentId: enqDeptId || state.departments[0]?.id || '',
      source: 'Website',
      stage: 'NEW',
      counselorName: 'Admissions Desk',
      nextFollowupDate: followup.toISOString().slice(0, 10),
      notes: `Submitted via public institute website (${resolvedUrl.displayHost})`,
    });
    setEnqName('');
    setEnqPhone('');
    setEnqEmail('');
    setEnqSubmitted(true);
  };

  const handleCopyShortUrl = async () => {
    try {
      await navigator.clipboard.writeText(resolvedUrl.displayUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const programsHeading = isSchool
    ? 'Grades and Academic Streams'
    : isAcademy
      ? 'Active Batches and Programs'
      : isUniversity
        ? 'Schools and Academic Faculties'
        : 'Programs and Departments';

  const facultyHeading = isSchool
    ? 'Teaching Staff'
    : isAcademy
      ? 'Mentors and Subject Experts'
      : 'Faculty Directory';

  const enquiryHeading = isAcademy
    ? 'Book Free Counseling'
    : isSchool
      ? 'Parent Admissions Enquiry'
      : 'Admissions Enquiry';

  return (
    <div className="classturn-public-site min-h-screen bg-[#f8fafc] text-[#1c1e21]">
      <style>{scopedThemeCss}</style>

      {/* Formal University Top Ribbon (Classic University template only) */}
      {isUniversity && (
        <div className="bg-[var(--site-dark)] text-white/90 text-xs">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:px-8">
            <span className="truncate">
              {activeTenant.affiliation} · Academic Year {activeTenant.academicYear}
            </span>
            <span className="font-mono text-white/80">{resolvedUrl.displayHost}</span>
          </div>
        </div>
      )}

      {cfg.customAnnouncement?.trim() && (
        <div className="bg-[var(--site-primary)] text-[var(--site-primary-ink)] text-xs font-medium">
          <div className="mx-auto max-w-[1280px] px-4 py-2 text-center sm:px-6 lg:px-8">
            {cfg.customAnnouncement}
          </div>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            {cfg.customLogoUrl?.trim() ? (
              <img
                src={cfg.customLogoUrl}
                alt={`${activeTenant.name} logo`}
                className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center font-bold site-btn-primary ${
                  isUniversity
                    ? 'rounded-full font-serif text-sm tracking-wide'
                    : isSchool
                      ? 'rounded-xl font-display text-sm'
                      : 'rounded-lg font-display text-sm'
                }`}
              >
                {activeTenant.shortCode.slice(0, 2)}
              </span>
            )}
            <span
              className={`${headingFontClass} text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate max-w-[260px]`}
            >
              {activeTenant.name}
            </span>
          </div>

          <nav
            aria-label="Public Website Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {showAbout && (
              <a href="#about" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                About
              </a>
            )}
            {showPrograms && (
              <a href="#programs" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                {isSchool ? 'Grades' : isAcademy ? 'Batches' : 'Programs'}
              </a>
            )}
            {showGallery && galleryImages.length > 0 && (
              <a href="#gallery" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Gallery
              </a>
            )}
            {showFaculty && (
              <a href="#faculty" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                {isSchool ? 'Teachers' : isAcademy ? 'Mentors' : 'Faculty'}
              </a>
            )}
            {showVerifyPortal && (
              <a href="#verify" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Verify
              </a>
            )}
            {cfg.admissionsOpen && (
              <a href="#apply" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                {isAcademy ? 'Counseling' : 'Apply'}
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setPublicSiteMode(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to ERP
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLoginModalOpen(false);
                setPublicSiteMode(false);
              }}
              className="site-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {isAuthenticated ? 'Open ERP Suite' : 'ERP Login'}
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* HERO VARIANT 1: CLASSIC UNIVERSITY (Full-width Formal Architectural) */}
      {/* ===================================================================== */}
      {isUniversity && (
        <section className="relative overflow-hidden border-b border-slate-200 bg-slate-950">
          <div className="relative min-h-[460px] flex items-center">
            <img
              src={heroImage}
              alt={`${activeTenant.name} university campus`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/30"
            />
            <div className="relative z-10 mx-auto w-full max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8">
              <div className="max-w-2xl space-y-5 text-white">
                <p className="text-xs font-medium tracking-wide text-white/80">
                  {activeTenant.city} · Academic Year {activeTenant.academicYear} ·{' '}
                  <span className="font-mono">{resolvedUrl.displayHost}</span>
                </p>
                <h1 className="font-serif text-4xl font-bold tracking-tight leading-[1.12] sm:text-5xl">
                  {activeTenant.name}
                </h1>
                <p className="text-base text-white/85 leading-relaxed max-w-xl">{cfg.tagline}</p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {cfg.admissionsOpen && (
                    <a
                      href="#apply"
                      className="site-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
                    >
                      Apply for Admission
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                  <a
                    href="#verify"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-xs hover:bg-white/20 whitespace-nowrap"
                  >
                    <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                    Degree &amp; Transcript Verification
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border-t border-slate-200">
            <div className="mx-auto grid max-w-[1280px] grid-cols-2 divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-slate-200 px-4 sm:px-6 lg:px-8">
              <div className="py-5 sm:pr-6">
                <div className="font-serif text-2xl font-bold text-slate-900 tabular-nums">
                  {state.departments.length}
                </div>
                <div className="text-xs text-slate-500">Academic Faculties</div>
              </div>
              <div className="py-5 sm:px-6">
                <div className="font-serif text-2xl font-bold text-slate-900 tabular-nums">
                  {publicFaculty.length}
                </div>
                <div className="text-xs text-slate-500">Faculty Scholars</div>
              </div>
              <div className="py-5 sm:px-6">
                <div className="font-serif text-2xl font-bold text-slate-900 tabular-nums">
                  {publicCommittees.length}
                </div>
                <div className="text-xs text-slate-500">Statutory Cells</div>
              </div>
              <div className="py-5 sm:pl-6">
                <div className="font-serif text-2xl font-bold text-slate-900 tabular-nums">
                  {state.placementDrives.length}
                </div>
                <div className="text-xs text-slate-500">Industry Partners</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* HERO VARIANT 2: K-12 SCHOOL (Welcoming Parent-First + 3 Essentials)  */}
      {/* ===================================================================== */}
      {isSchool && (
        <section className="border-b border-slate-200 bg-[var(--site-soft)]">
          <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8 lg:py-14 space-y-10">
            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
                  <Globe className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
                  <span className="font-mono text-slate-800">{resolvedUrl.displayHost}</span>
                  <span>·</span>
                  <span>Academic Session {activeTenant.academicYear}</span>
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-[2.75rem] leading-[1.12]">
                  {activeTenant.name}
                </h1>
                <p className="text-base text-slate-700 leading-relaxed max-w-xl">{cfg.tagline}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {cfg.admissionsOpen && (
                    <a
                      href="#apply"
                      className="site-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
                    >
                      Request School Admission
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                  <a
                    href="#notices"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Calendar className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    School Calendar &amp; Circulars
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full overflow-hidden rounded-2xl border border-[var(--site-border)] bg-white aspect-[16/10] lg:aspect-auto lg:min-h-[340px]">
                  <img
                    src={heroImage}
                    alt={`${activeTenant.name} school grounds`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Parent Essentials Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <a
                href="#programs"
                className="rounded-xl border border-[var(--site-border)] bg-white p-5 hover:border-[var(--site-primary)] transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--site-primary)]">
                  <span>Grades &amp; Curriculum</span>
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {state.departments.length} Grades
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Structured progression with transparent term schedules and guidance.
                </p>
              </a>
              <a
                href="#faculty"
                className="rounded-xl border border-[var(--site-border)] bg-white p-5 hover:border-[var(--site-primary)] transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--site-primary)]">
                  <span>Dedicated Teachers</span>
                  <Users className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {publicFaculty.length} Educators
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Qualified classroom teachers with parent communication through the ERP.
                </p>
              </a>
              <a
                href="#governance"
                className="rounded-xl border border-[var(--site-border)] bg-white p-5 hover:border-[var(--site-primary)] transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--site-primary)]">
                  <span>Campus Safety &amp; Care</span>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {publicCommittees.length} Safety Cells
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Verified gate security, student welfare committees, and daily attendance alerts.
                </p>
              </a>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* HERO VARIANT 3: COACHING ACADEMY (High-Conversion + Inline Lead Card) */}
      {/* ===================================================================== */}
      {isAcademy && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-14">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <Target className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
                  <span className="font-mono text-slate-800">{resolvedUrl.displayHost}</span>
                  <span>·</span>
                  <span>Admissions {activeTenant.academicYear}</span>
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl leading-[1.1]">
                  {activeTenant.name}
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">{cfg.tagline}</p>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 aspect-[16/8]">
                <img
                  src={heroImage}
                  alt={`${activeTenant.name} coaching studio`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-slate-200 pt-5">
                <div>
                  <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {state.departments.length}
                  </div>
                  <div className="text-xs text-slate-500">Active Tracks</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {publicFaculty.length}
                  </div>
                  <div className="text-xs text-slate-500">Expert Mentors</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {state.placementDrives.length}
                  </div>
                  <div className="text-xs text-slate-500">Selection Partners</div>
                </div>
              </div>
            </div>

            {/* Embedded High-Conversion Counseling Box Right Above the Fold */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="rounded-2xl border border-[var(--site-border)] bg-[var(--site-soft)] p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--site-primary)]">
                    New Batch Counseling · {activeTenant.academicYear}
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-950">
                    Get Batch Schedule &amp; Fee Details
                  </h2>
                  <p className="text-xs text-slate-600">
                    Speak directly with our academic counselors. Enquiries route instantly to our desk.
                  </p>
                </div>
                <form onSubmit={handleEnquirySubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="academy-enq-name"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Student Full Name
                    </label>
                    <input
                      id="academy-enq-name"
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="Full name"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="academy-enq-phone"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Mobile Number
                    </label>
                    <input
                      id="academy-enq-phone"
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 / +1 mobile"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="academy-enq-dept"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Target Batch / Track
                    </label>
                    <select
                      id="academy-enq-dept"
                      value={enqDeptId}
                      onChange={(e) => setEnqDeptId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {state.departments.length === 0 ? (
                        <option value="">General Counseling</option>
                      ) : (
                        state.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="site-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-semibold"
                  >
                    Request Free Counseling Call
                  </button>
                  {enqSubmitted && (
                    <p className="text-xs font-medium text-emerald-700">
                      Counseling request received by Admissions Desk.
                    </p>
                  )}
                </form>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* HERO VARIANT 4: MODERN COLLEGE (Default Split Architectural)          */}
      {/* ===================================================================== */}
      {!isUniversity && !isSchool && !isAcademy && (
        <section className="relative overflow-hidden border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Globe className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
                <span className="font-mono text-slate-700">{resolvedUrl.displayUrl}</span>
                <span>·</span>
                <span>Academic Year {activeTenant.academicYear}</span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl leading-[1.12]">
                {activeTenant.name}
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">{cfg.tagline}</p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {cfg.admissionsOpen && (
                  <a
                    href="#apply"
                    className="site-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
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
              <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 aspect-[16/10] lg:aspect-auto lg:min-h-[380px]">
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
      )}

      {/* Auto-Synced Public Notices & Academic Calendar */}
      {showNotices && (<section id="notices" className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
                {isSchool ? 'School Circulars & Announcements' : 'Latest Campus Notices'}
              </h2>
              <span className="text-xs text-slate-500">Live from ERP Notice Board</span>
            </div>
            {publicNotices.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No public notices published yet. Staff can enable &quot;Show on Website&quot; inside
                ERP Notices.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {publicNotices.slice(0, 5).map((notice) => (
                  <article key={notice.id} className="p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
                      <span className="font-semibold text-[var(--site-primary)]">
                        {notice.category}
                      </span>
                      <span className="font-mono tabular-nums">
                        {notice.publishedAt.slice(0, 10)}
                      </span>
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
              <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
                {isSchool ? 'School Calendar' : 'Academic Calendar'}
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
      </section>)}

      {/* About Section with Secondary Visual */}
      {showAbout && (<section id="about" className="border-y border-slate-200 bg-white">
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
            <p className="text-xs font-semibold text-[var(--site-primary)]">
              About {activeTenant.name}
            </p>
            <h2 className={`${headingFontClass} text-2xl font-bold text-slate-900 sm:text-3xl`}>
              {isSchool
                ? 'A safe, structured campus built for holistic growth'
                : isAcademy
                  ? 'Focused mentorship, rigorous testing, measurable outcomes'
                  : isUniversity
                    ? 'Academic tradition backed by modern research and governance'
                    : 'Built for practical learning and career readiness'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{cfg.aboutText}</p>
            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3 text-xs text-slate-700">
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <MapPin
                  className="h-4 w-4 shrink-0 text-[var(--site-primary)]"
                  aria-hidden="true"
                />
                <span>{cfg.address}</span>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <Mail
                  className="h-4 w-4 shrink-0 text-[var(--site-primary)]"
                  aria-hidden="true"
                />
                <span className="break-all">{cfg.contactEmail}</span>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <Phone
                  className="h-4 w-4 shrink-0 text-[var(--site-primary)]"
                  aria-hidden="true"
                />
                <span className="font-mono">{cfg.contactPhone}</span>
              </div>
            </div>
          </div>
        </div>
      </section>)}

      {showGallery && galleryImages.length > 0 && (
        <section id="gallery" className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--site-primary)]">Campus Life</p>
            <h2 className={`${headingFontClass} mt-1 text-2xl font-bold text-slate-900`}>Campus Photo Gallery</h2>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {galleryImages.map((item) => (
              <figure key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                <img src={item.url} alt={item.caption} className="h-52 w-full object-cover" />
                {item.caption && <figcaption className="px-4 py-2.5 text-xs font-medium text-slate-700">{item.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Programs / Grades / Batches & Public Fee Summary */}
      {showPrograms && (<section id="programs" className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className={`${headingFontClass} text-2xl font-bold text-slate-900`}>
              {programsHeading}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Auto-synced from active academic departments and fee schedules.
            </p>
          </div>
        </div>

        {state.departments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Programs and batches will appear here automatically once configured under ERP Settings.
          </div>
        ) : (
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
                      <span className="font-mono font-semibold text-[var(--site-primary)]">
                        {dept.code}
                      </span>
                      <span>
                        {deptFacultyCount} {isSchool ? 'teachers' : isAcademy ? 'mentors' : 'faculty'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-slate-900">{dept.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Head: {dept.hodName || 'Academic Office'}
                    </p>
                  </div>
                  {cfg.showFeeSummary && annualFee > 0 && (
                    <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Published Fee / Term</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(annualFee)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>)}

      {/* Public Faculty / Teachers / Mentors Directory */}
      {showFaculty && (<section id="faculty" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-6">
          <div>
            <h2 className={`${headingFontClass} text-2xl font-bold text-slate-900`}>
              {facultyHeading}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Public academic profile list (private phone numbers and payroll remain protected inside ERP).
            </p>
          </div>
          {publicFaculty.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-6 text-sm text-slate-500">
              Teaching profiles added in ERP Staff appear here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {publicFaculty.slice(0, 12).map((fac) => (
                <div
                  key={fac.id}
                  className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 flex items-start gap-3"
                >
                  <PersonAvatar
                    name={fac.fullName}
                    photoUrl={fac.photoUrl}
                    roleHint="Faculty"
                    size="md"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 truncate">{fac.fullName}</p>
                    <p className="text-xs font-medium text-[var(--site-primary)] truncate">
                      {fac.designation}
                    </p>
                    <p className="text-xs text-slate-600 truncate">{fac.departmentName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{fac.qualification}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>)}

      {/* Placements, Campus Events & Governance Committees */}
      {(cfg.showPlacements || showEvents || showCommittees || cfg.showPublicTenders) && (<section
        id="governance"
        className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8 space-y-10"
      >
        {cfg.showPlacements && state.placementDrives.length > 0 && (
          <div className="space-y-4">
            <h2 className={`${headingFontClass} text-2xl font-bold text-slate-900`}>
              {isAcademy ? 'Career Outcomes and Selection Partners' : 'Career Services and Recruiters'}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {state.placementDrives.slice(0, 6).map((drive) => (
                <div
                  key={drive.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">{drive.companyName}</h3>
                    <Award
                      className="h-4 w-4 text-[var(--site-primary)]"
                      aria-hidden="true"
                    />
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

        {showEvents && publicEvents.length > 0 && (
          <div className="space-y-4">
            <h2 className={`${headingFontClass} text-2xl font-bold text-slate-900`}>
              Campus Events and Clubs
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {publicEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-[var(--site-primary)]">{ev.category}</span>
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

        {(showCommittees || cfg.showPublicTenders) && (<div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {showCommittees && (<div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[var(--site-primary)]" aria-hidden="true" />
              <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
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

          )}
          {cfg.showPublicTenders && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[var(--site-primary)]" aria-hidden="true" />
                <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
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
        </div>)}
      </section>)}

      {/* Instant Certificate & Transcript Verification + Online Admissions Enquiry */}
      {(showVerifyPortal || cfg.admissionsOpen) && (<section className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Verify Certificate / Transcript */}
          {showVerifyPortal && (<div id="verify" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-[var(--site-primary)]" aria-hidden="true" />
              <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
                Verify Certificate or Transcript
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Employers and universities can verify student records instantly using Roll Number or
              Certificate Serial Number.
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
                placeholder="Enter Roll Number or Certificate Serial No"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[var(--site-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="site-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Verify
              </button>
            </form>

            {verifySearched && verificationResult && (
              <div className="rounded-xl border border-[var(--site-border)] bg-[var(--site-soft)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Verified Official Record
                  </div>
                  <PersonAvatar
                    name={verificationResult.fullName}
                    photoUrl={verificationResult.photoUrl}
                    roleHint="Student"
                    gender={verificationResult.gender}
                    size="md"
                  />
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
                No matching record found for &quot;{verifyQuery}&quot;. Check the exact Roll Number
                or Certificate Serial Number.
              </div>
            )}
          </div>

          {/* Online Admission Enquiry Form */}
          )}
          {cfg.admissionsOpen && (<div id="apply" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-[var(--site-primary)]" aria-hidden="true" />
              <h2 className={`${headingFontClass} text-xl font-bold text-slate-900`}>
                {enquiryHeading}
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Submit your interest online. Your enquiry goes straight to our Admissions Office
              inside the ERP.
            </p>
            <form
              onSubmit={handleEnquirySubmit}
              className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pub-enq-name"
                    className="block text-xs font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="pub-enq-phone"
                    className="block text-xs font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="pub-enq-email"
                    className="block text-xs font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="pub-enq-dept"
                    className="block text-xs font-medium text-slate-700"
                  >
                    {isSchool ? 'Grade Applying For' : isAcademy ? 'Target Batch' : 'Program of Interest'}
                  </label>
                  <select
                    id="pub-enq-dept"
                    value={enqDeptId}
                    onChange={(e) => setEnqDeptId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {state.departments.length === 0 ? (
                      <option value="">General Admission</option>
                    ) : (
                      state.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="submit"
                  className="site-btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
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
          </div>)}
        </div>
      </section>)}

      {/* Quiet Institutional Footer */}
      <footer className="bg-[var(--site-dark)] text-slate-200">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 text-xs">
          <div>
            <p className={`${headingFontClass} text-sm font-semibold text-white`}>
              {activeTenant.name}
            </p>
            {showContactFooter && (
              <p className="mt-1 text-slate-300">
                {cfg.address} · {cfg.contactEmail}{cfg.contactPhone ? ` · ${cfg.contactPhone}` : ''}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-slate-300">{resolvedUrl.displayHost}</span>
            <button
              type="button"
              onClick={() => void handleCopyShortUrl()}
              className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1.5 font-medium text-white hover:bg-white/20 whitespace-nowrap"
            >
              {copiedLink ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="rounded-md bg-white/15 px-3 py-1.5 font-medium text-white hover:bg-white/25 whitespace-nowrap"
            >
              Staff / Student Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
