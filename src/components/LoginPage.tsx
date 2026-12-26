import React, { useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import campusHeroImg from '../assets/images/campus_hero_courtyard_1798284410222.jpg';
import { useErp } from '../state/ErpContext';
import { InstituteType, RegionCode } from '../types/erp';
import { authenticateCampusUser } from '../utils/demoAccounts';
import { REGION_PROFILES } from '../utils/globalLocale';

type AuthPanelMode = 'SIGN_IN' | 'SETUP';

export const LoginPage: React.FC = () => {
  const {
    state,
    activeTenant,
    setActiveTenantId,
    signInDemoAccount,
    signInWithGoogle,
    bootstrapProductionInstitute,
    setPublicSiteMode,
    bannerNotice,
    dismissBannerNotice,
  } = useErp();

  const hasProvisionedMembers = (state.instituteMembers ?? []).length > 0;
  const [mode, setMode] = useState<AuthPanelMode>('SIGN_IN');

  // Sign-In state
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  // First-Time Institute Setup state
  const [instName, setInstName] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instType, setInstType] = useState<InstituteType>('ENGINEERING');
  const [instRegion, setInstRegion] = useState<RegionCode>('IN');
  const [instCity, setInstCity] = useState('');
  const [instAcademicYear, setInstAcademicYear] = useState('2026-27');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = authenticateCampusUser(state, identifierInput, passwordInput);
    if (!result.account) {
      setFormError(result.error ?? 'Unable to verify credentials.');
      return;
    }
    setFormError(null);
    signInDemoAccount(result.account);
  };

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setFormError(null);
    try {
      await signInWithGoogle();
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instName.trim()) {
      setSetupError('Enter your institution name.');
      return;
    }
    if (!adminName.trim() || !adminEmail.trim()) {
      setSetupError('Enter administrator full name and email address.');
      return;
    }
    if (adminPassword.trim().length < 6) {
      setSetupError('Administrator password must be at least 6 characters.');
      return;
    }
    setSetupError(null);
    bootstrapProductionInstitute({
      instituteName: instName.trim(),
      shortCode: instCode.trim() || instName.trim().slice(0, 4).toUpperCase(),
      instituteType: instType,
      regionCode: instRegion,
      city: instCity.trim() || REGION_PROFILES[instRegion].countryName,
      academicYear: instAcademicYear.trim() || '2026-27',
      adminName: adminName.trim(),
      adminEmail: adminEmail.trim(),
      adminPassword: adminPassword.trim(),
    });
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#1c1e21] flex flex-col">
      {/* Clean 3-zone Commercial Top Bar */}
      <header className="sticky top-0 z-20 h-14 border-b border-[#dadde1] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#167c73] font-display text-sm font-bold text-white shadow-xs"
            >
              C
            </span>
            <span className="font-display text-base font-bold tracking-tight text-[#167c73]">
              ClassTurn ERP
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {state.tenants.length > 1 && (
              <>
                <label htmlFor="login-tenant-select" className="sr-only">
                  Select Campus
                </label>
                <select
                  id="login-tenant-select"
                  value={state.activeTenantId}
                  onChange={(e) => setActiveTenantId(e.target.value)}
                  className="rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                >
                  {state.tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortCode} · {t.city}
                    </option>
                  ))}
                </select>
              </>
            )}

            <button
              type="button"
              onClick={() => setPublicSiteMode(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap shrink-0"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Public Portal</span>
            </button>
          </div>
        </div>
      </header>

      {/* Inline Status / Sign-Out Notice */}
      {bannerNotice && (
        <div
          role="status"
          className="border-b border-[#b7dcd8] bg-[#edf7f6] px-4 py-2.5 text-xs font-medium text-[#0d4f49]"
        >
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 sm:px-4">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={dismissBannerNotice}
              className="font-semibold text-[#167c73] hover:underline whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Commercial 2-Column Split */}
      <main className="mx-auto flex w-full max-w-[1280px] flex-1 items-center px-4 py-8 sm:px-8 lg:py-12">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
          {/* Left Column: Authentication & First-Time Institute Provisioning */}
          <section
            aria-labelledby="erp-login-heading"
            className="rounded-xl border border-[#dadde1] bg-white p-6 shadow-2xs sm:p-8 lg:col-span-6 flex flex-col justify-between"
          >
            <div>
              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Account access mode"
                className="inline-flex rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'SIGN_IN'}
                  onClick={() => {
                    setMode('SIGN_IN');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'SIGN_IN'
                      ? 'bg-white text-[#167c73] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'SETUP'}
                  onClick={() => {
                    setMode('SETUP');
                    setSetupError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'SETUP'
                      ? 'bg-white text-[#167c73] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>First-Time Setup</span>
                </button>
              </div>

              {mode === 'SIGN_IN' ? (
                <>
                  <div className="mt-6">
                    <h1
                      id="erp-login-heading"
                      className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                    >
                      {hasProvisionedMembers ? activeTenant.name : 'Sign in to your campus ERP'}
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Use your institutional email, student roll number, or employee code to open
                      your assigned workspace.
                    </p>
                  </div>

                  <form onSubmit={handleSignInSubmit} className="mt-6 space-y-4">
                    <div>
                      <label
                        htmlFor="login-identifier"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Institutional Email, Roll No, or Staff Code
                      </label>
                      <input
                        id="login-identifier"
                        type="text"
                        autoComplete="username"
                        required
                        value={identifierInput}
                        onChange={(e) => {
                          setIdentifierInput(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="name@institution.edu"
                        className="mt-1.5 w-full rounded-lg border border-[#ced0d4] bg-white px-3.5 py-2.5 text-sm text-[#1c1e21] placeholder:text-slate-400 focus:border-[#167c73] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={passwordInput}
                          onChange={(e) => {
                            setPasswordInput(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="Enter your password"
                          className="w-full rounded-lg border border-[#ced0d4] bg-white py-2.5 pl-3.5 pr-10 text-sm text-[#1c1e21] placeholder:text-slate-400 focus:border-[#167c73] focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                      >
                        {formError}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] transition-colors"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>Sign In</span>
                    </button>
                  </form>

                  <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-[#dadde1]" />
                    <span>or continue with Google Workspace</span>
                    <div className="h-px flex-1 bg-[#dadde1]" />
                  </div>

                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#ced0d4] bg-white px-4 py-2.5 text-sm font-medium text-[#1c1e21] hover:border-[#167c73] hover:bg-[#edf7f6]/50 disabled:opacity-60 transition-colors"
                  >
                    <KeyRound className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                    <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
                  </button>

                  {!hasProvisionedMembers && (
                    <div className="mt-6 rounded-lg border border-[#dadde1] bg-[#f7f8fa] p-4 text-xs text-slate-600 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-[#1c1e21]">New institution deployment?</p>
                        <p className="mt-0.5 text-slate-600">
                          Register your institution name and administrator login to get started.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMode('SETUP')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3 py-1.5 text-xs font-semibold text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap shrink-0"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Set Up Now</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="mt-6">
                    <h1
                      id="erp-login-heading"
                      className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                    >
                      Configure your institution
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Create your clean production workspace and Super Admin credentials.
                    </p>
                  </div>

                  <form onSubmit={handleSetupSubmit} className="mt-5 space-y-3.5">
                    <div>
                      <label
                        htmlFor="setup-inst-name"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Institution Name
                      </label>
                      <input
                        id="setup-inst-name"
                        type="text"
                        required
                        value={instName}
                        onChange={(e) => {
                          setInstName(e.target.value);
                          setSetupError(null);
                        }}
                        placeholder="e.g., National Institute of Engineering"
                        className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="setup-inst-code"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Short Code
                        </label>
                        <input
                          id="setup-inst-code"
                          type="text"
                          value={instCode}
                          onChange={(e) => setInstCode(e.target.value.toUpperCase())}
                          placeholder="NIE"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 font-mono text-sm uppercase text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="setup-inst-type"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Institution Type
                        </label>
                        <select
                          id="setup-inst-type"
                          value={instType}
                          onChange={(e) => setInstType(e.target.value as InstituteType)}
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        >
                          <option value="ENGINEERING">Engineering College</option>
                          <option value="POLYTECHNIC">Polytechnic / Diploma</option>
                          <option value="DEGREE">Arts, Science &amp; Degree College</option>
                          <option value="UNIVERSITY">University</option>
                          <option value="SCHOOL">K-12 School</option>
                          <option value="TRAINING">Training / Coaching Academy</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="setup-region"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Region
                        </label>
                        <select
                          id="setup-region"
                          value={instRegion}
                          onChange={(e) => setInstRegion(e.target.value as RegionCode)}
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-2.5 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        >
                          {(Object.keys(REGION_PROFILES) as RegionCode[]).map((code) => (
                            <option key={code} value={code}>
                              {REGION_PROFILES[code].countryName} ({REGION_PROFILES[code].currencyCode})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="setup-city"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          City
                        </label>
                        <input
                          id="setup-city"
                          type="text"
                          value={instCity}
                          onChange={(e) => setInstCity(e.target.value)}
                          placeholder="City"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="setup-ay"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Academic Year
                        </label>
                        <input
                          id="setup-ay"
                          type="text"
                          value={instAcademicYear}
                          onChange={(e) => setInstAcademicYear(e.target.value)}
                          placeholder="2026-27"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 font-mono text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="border-t border-[#dadde1] pt-3.5 space-y-3">
                      <p className="text-xs font-semibold text-[#167c73]">
                        Administrator Account
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="setup-admin-name"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Full Name
                          </label>
                          <input
                            id="setup-admin-name"
                            type="text"
                            required
                            value={adminName}
                            onChange={(e) => {
                              setAdminName(e.target.value);
                              setSetupError(null);
                            }}
                            placeholder="Principal or Admin Name"
                            className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="setup-admin-email"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Admin Email
                          </label>
                          <input
                            id="setup-admin-email"
                            type="email"
                            required
                            value={adminEmail}
                            onChange={(e) => {
                              setAdminEmail(e.target.value);
                              setSetupError(null);
                            }}
                            placeholder="admin@institution.edu"
                            className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="setup-admin-pass"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Password (minimum 6 characters)
                        </label>
                        <input
                          id="setup-admin-pass"
                          type="password"
                          required
                          minLength={6}
                          value={adminPassword}
                          onChange={(e) => {
                            setAdminPassword(e.target.value);
                            setSetupError(null);
                          }}
                          placeholder="Create a secure password"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                    </div>

                    {setupError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                      >
                        {setupError}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] transition-colors"
                    >
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      <span>Create Institution &amp; Open ERP</span>
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="mt-6 flex items-center gap-2 border-t border-[#dadde1] pt-4 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
              <span>
                Role-scoped access control · Every sign-in opens only that user&apos;s assigned modules.
              </span>
            </div>
          </section>

          {/* Right Column: Commercial Institutional Architecture Panel */}
          <aside className="overflow-hidden rounded-xl border border-[#dadde1] bg-[#0f2e2b] text-white lg:col-span-6 flex flex-col justify-between">
            <div className="relative min-h-[250px] flex-1 overflow-hidden">
              <img
                src={campusHeroImg}
                alt="Modern educational institution courtyard"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0f2e2b] via-[#0f2e2b]/65 to-[#0f2e2b]/20" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <p className="text-xs font-semibold tracking-wide text-[#9ce0d8]">
                  ClassTurn Institutional Suite
                </p>
                <h2 className="mt-2 max-w-lg font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                  One operational platform for every campus department.
                </h2>
                <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-200">
                  Manage admissions, daily attendance, scheduling, examinations, fee accounting,
                  payroll, library, hostel, transport, and governance from one structured system.
                </p>
              </div>
            </div>

            <div className="divide-y divide-white/10 border-t border-white/10 px-6 py-2 sm:px-8">
              <div className="py-4">
                <h3 className="text-xs font-semibold text-white">Dedicated Role Workspaces</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Leadership, Faculty, Exam Cell, Accounts, HR, Library, Hostel, Transport,
                  Security, Students, and Parents each sign in directly to their own assigned desk.
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-white">Audit-Ready Financial Controls</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Receipt-backed payments, bank statement reconciliation, purchase order approvals,
                  no-dues clearance verification, and immutable audit logs.
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-white">Complete Data Ownership</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Cloud Firestore synchronization, offline local protection, and portable Excel and
                  Google Drive disaster-recovery backups.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
