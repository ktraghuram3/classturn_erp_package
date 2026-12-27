import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Moon,
  Sun,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import campusHeroImg from '../assets/images/campus_hero_courtyard_1798284410222.jpg';
import { useErp } from '../state/ErpContext';
import { InstituteType, RegionCode } from '../types/erp';
import { authenticateCampusUser } from '../utils/demoAccounts';
import { REGION_PROFILES } from '../utils/globalLocale';

type AuthPanelMode = 'SIGN_IN' | 'JOIN' | 'SETUP';

export const LoginPage: React.FC = () => {
  const {
    state,
    activeTenant,
    authUser,
    pendingEmailVerification,
    setActiveTenantId,
    signInDemoAccount,
    signInWithGoogle,
    registerInstituteWithGoogle,
    signInWithEmailCloud,
    registerWithEmailCloud,
    resendVerificationEmail,
    refreshEmailVerification,
    signOutGoogle,
    setPublicSiteMode,
    attendanceAppMode,
    setAttendanceAppMode,
    bannerNotice,
    dismissBannerNotice,
  } = useErp();

  const hasProvisionedMembers = (state.instituteMembers ?? []).length > 0;
  const [mode, setMode] = useState<AuthPanelMode>('SIGN_IN');
  const [ctDarkTheme, setCtDarkTheme] = useState<boolean>(() => typeof document !== 'undefined' && document.body.classList.contains('ct-theme-dark'));
  const toggleCtTheme = () => { const next = !ctDarkTheme; setCtDarkTheme(next); document.body.classList.toggle('ct-theme-dark', next); try { localStorage.setItem('ct_sw_theme', next ? 'dark' : 'light'); } catch {} };

  // Sign-In state
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  // Join Invited College (Email/Password registration for invited staff/faculty/students)
  const [joinName, setJoinName] = useState('');
  const [joinEmail, setJoinEmail] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  // Register New Institute state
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

  // Verification gate feedback
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const idClean = identifierInput.trim();
    if (!idClean || !passwordInput) {
      setFormError('Enter your institutional email (or roll/staff code) and password.');
      return;
    }
    setFormError(null);
    setAuthBusy(true);
    try {
      // 1) Try Firebase Cloud Email/Password authentication when identifier is an email
      if (idClean.includes('@')) {
        const cloudRes = await signInWithEmailCloud(idClean, passwordInput);
        if (cloudRes.ok) {
          return;
        }
        if (cloudRes.needsVerification) {
          setFormError(cloudRes.error ?? 'Please verify your email to continue.');
          return;
        }
        // Fallback check against local campus directory (for offline/roll-number accounts)
        const localRes = authenticateCampusUser(state, idClean, passwordInput);
        if (localRes.account) {
          signInDemoAccount(localRes.account);
          return;
        }
        setFormError(cloudRes.error ?? 'Invalid email or password.');
        return;
      }

      // 2) Roll number or Employee Code local campus sign-in
      const localResult = authenticateCampusUser(state, idClean, passwordInput);
      if (!localResult.account) {
        setFormError(localResult.error ?? 'Unable to verify credentials.');
        return;
      }
      signInDemoAccount(localResult.account);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setFormError(null);
    setJoinError(null);
    setSetupError(null);
    try {
      await signInWithGoogle();
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleJoinWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinName.trim() || !joinEmail.trim()) {
      setJoinError('Enter your full name and the email address invited by your college.');
      return;
    }
    if (joinPassword.trim().length < 6) {
      setJoinError('Create a password of at least 6 characters.');
      return;
    }
    setJoinError(null);
    setAuthBusy(true);
    try {
      const res = await registerWithEmailCloud({
        displayName: joinName.trim(),
        email: joinEmail.trim(),
        password: joinPassword.trim(),
      });
      if (!res.ok) {
        setJoinError(res.error ?? 'Unable to create cloud account.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterInstituteWithGoogle = async () => {
    if (!instName.trim()) {
      setSetupError('Enter your institution name before connecting your Google account.');
      return;
    }
    setSetupError(null);
    setGoogleBusy(true);
    try {
      await registerInstituteWithGoogle({
        instituteName: instName.trim(),
        shortCode: instCode.trim() || instName.trim().slice(0, 4).toUpperCase(),
        instituteType: instType,
        regionCode: instRegion,
        city: instCity.trim() || REGION_PROFILES[instRegion].countryName,
        academicYear: instAcademicYear.trim() || '2026-27',
        adminName: adminName.trim() || undefined,
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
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
    setAuthBusy(true);
    try {
      const res = await registerWithEmailCloud({
        displayName: adminName.trim(),
        email: adminEmail.trim(),
        password: adminPassword.trim(),
        instituteSetup: {
          instituteName: instName.trim(),
          shortCode: instCode.trim() || instName.trim().slice(0, 4).toUpperCase(),
          instituteType: instType,
          regionCode: instRegion,
          city: instCity.trim() || REGION_PROFILES[instRegion].countryName,
          academicYear: instAcademicYear.trim() || '2026-27',
        },
      });
      if (!res.ok) {
        setSetupError(res.error ?? 'Unable to register cloud institution.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#1c1e21] flex flex-col">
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

            <a href="/" className="inline-flex items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap shrink-0"><ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>ClassTurn</span></a>
            <button type="button" onClick={toggleCtTheme} title={ctDarkTheme ? 'Switch to Light Theme' : 'Switch to Dark Theme'} aria-label="Toggle ClassTurn Light or Dark Theme" className="inline-flex items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap shrink-0">{ctDarkTheme ? <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}<span className="hidden sm:inline">{ctDarkTheme ? 'Light' : 'Dark'}</span></button>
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

      {/* Attendance App Launch Banner when opened via Android QR / Home-Screen Shortcut */}
      {attendanceAppMode && (
        <div className="border-b border-[#167c73]/30 bg-[#0d4f49] px-4 py-2.5 text-xs text-white">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 sm:px-4">
            <span className="inline-flex items-center gap-2 font-medium">
              <Smartphone className="h-3.5 w-3.5 text-[#9ce0d8] shrink-0" aria-hidden="true" />
              <span>
                Signing in to ClassTurn Attend (Face, Biometric &amp; Live ERP Sync)
              </span>
            </span>
            <button
              type="button"
              onClick={() => setAttendanceAppMode(false)}
              className="font-semibold text-[#9ce0d8] hover:text-white hover:underline whitespace-nowrap"
            >
              Open Full ERP Instead
            </button>
          </div>
        </div>
      )}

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
          {/* Left Column: Cloud Authentication, Multi-Device Staff Join & New Institute Registration */}
          <section
            aria-labelledby="erp-login-heading"
            className="rounded-xl border border-[#dadde1] bg-white p-6 shadow-2xs sm:p-8 lg:col-span-6 flex flex-col justify-between"
          >
            {pendingEmailVerification && authUser ? (
              <div className="space-y-5">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf7f6] text-[#167c73]">
                  <MailCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h1
                    id="erp-login-heading"
                    className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                  >
                    Verify your email to activate cloud sync
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    We sent a verification link to{' '}
                    <span className="font-mono font-semibold text-[#1c1e21]">{authUser.email}</span>.
                    Open your inbox, click the link, and return here to open your shared campus ERP.
                  </p>
                </div>

                {verifyNotice && (
                  <div
                    role="status"
                    className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3.5 py-2.5 text-xs font-medium text-[#0d4f49]"
                  >
                    {verifyNotice}
                  </div>
                )}

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      try {
                        const res = await refreshEmailVerification();
                        setVerifyNotice(res.message);
                      } finally {
                        setVerifyBusy(false);
                      }
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{verifyBusy ? 'Checking...' : "I've Verified — Open ERP"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      try {
                        const res = await resendVerificationEmail();
                        setVerifyNotice(res.message);
                      } finally {
                        setVerifyBusy(false);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Resend Link</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
                >
                  Use a different email or Google account
                </button>
              </div>
            ) : (
              <div>
                {/* 3-Tab Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Account access mode"
                  className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 gap-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'SIGN_IN'}
                    onClick={() => {
                      setMode('SIGN_IN');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                    aria-selected={mode === 'JOIN'}
                    onClick={() => {
                      setMode('JOIN');
                      setJoinError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'JOIN'
                        ? 'bg-white text-[#167c73] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Join Invited College</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'SETUP'}
                    onClick={() => {
                      setMode('SETUP');
                      setSetupError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'SETUP'
                        ? 'bg-white text-[#167c73] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Register Institute</span>
                  </button>
                </div>

                {mode === 'SIGN_IN' && (
                  <>
                    <div className="mt-6">
                      <h1
                        id="erp-login-heading"
                        className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                      >
                        {hasProvisionedMembers ? activeTenant.name : 'Sign in to your campus ERP'}
                      </h1>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Sign in with your Google Workspace account or institutional email to open your
                        assigned role desk across any device.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={googleBusy}
                      onClick={() => void handleGoogleSignIn()}
                      className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] disabled:opacity-60 transition-colors"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {googleBusy ? 'Connecting to Google...' : 'Continue with Google (Instant Cloud)'}
                      </span>
                    </button>

                    <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                      <div className="h-px flex-1 bg-[#dadde1]" />
                      <span>or sign in with email &amp; password</span>
                      <div className="h-px flex-1 bg-[#dadde1]" />
                    </div>

                    <form onSubmit={(e) => void handleSignInSubmit(e)} className="space-y-4">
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
                          placeholder="name@institution.edu.in"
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
                        disabled={authBusy}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#167c73] bg-white px-4 py-2.5 text-sm font-semibold text-[#167c73] hover:bg-[#edf7f6] disabled:opacity-60 transition-colors"
                      >
                        <LogIn className="h-4 w-4" aria-hidden="true" />
                        <span>{authBusy ? 'Signing in...' : 'Sign In with Password'}</span>
                      </button>
                    </form>

                    {!hasProvisionedMembers && (
                      <div className="mt-6 rounded-lg border border-[#dadde1] bg-[#f7f8fa] p-4 text-xs text-slate-600 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-semibold text-[#1c1e21]">Setting up a new institution?</p>
                          <p className="mt-0.5 text-slate-600">
                            Register your college name and sync your entire campus in the cloud.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMode('SETUP')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3 py-1.5 text-xs font-semibold text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Register Now</span>
                        </button>
                      </div>
                    )}
                  </>
                )}

                {mode === 'JOIN' && (
                  <>
                    <div className="mt-6">
                      <h1
                        id="erp-login-heading"
                        className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                      >
                        Join your invited institution
                      </h1>
                      <p className="mt-1.5 text-sm text-slate-600">
                        If your Principal or Super Admin added your email under Delegated Campus
                        Accounts, sign in below with that exact email. Your college workspace and
                        assigned role will open automatically.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={googleBusy}
                      onClick={() => void handleGoogleSignIn()}
                      className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] disabled:opacity-60 transition-colors"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {googleBusy ? 'Connecting to Google...' : 'Join with Invited Google Account'}
                      </span>
                    </button>

                    <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                      <div className="h-px flex-1 bg-[#dadde1]" />
                      <span>or activate with email &amp; new password</span>
                      <div className="h-px flex-1 bg-[#dadde1]" />
                    </div>

                    <form onSubmit={(e) => void handleJoinWithEmail(e)} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="join-full-name"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Full Name
                        </label>
                        <input
                          id="join-full-name"
                          type="text"
                          required
                          value={joinName}
                          onChange={(e) => {
                            setJoinName(e.target.value);
                            setJoinError(null);
                          }}
                          placeholder="e.g., Prof. Ravi Kumar"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="join-email"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Invited Email Address
                        </label>
                        <input
                          id="join-email"
                          type="email"
                          required
                          value={joinEmail}
                          onChange={(e) => {
                            setJoinEmail(e.target.value);
                            setJoinError(null);
                          }}
                          placeholder="Same email invited by your college admin"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="join-pass"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Create Password (minimum 6 characters)
                        </label>
                        <input
                          id="join-pass"
                          type="password"
                          required
                          minLength={6}
                          value={joinPassword}
                          onChange={(e) => {
                            setJoinPassword(e.target.value);
                            setJoinError(null);
                          }}
                          placeholder="Choose your personal login password"
                          className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                        />
                      </div>

                      {joinError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                        >
                          {joinError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#167c73] bg-white px-4 py-2.5 text-sm font-semibold text-[#167c73] hover:bg-[#edf7f6] disabled:opacity-60 transition-colors"
                      >
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {authBusy ? 'Creating Account...' : 'Activate Account & Join College'}
                        </span>
                      </button>
                    </form>
                  </>
                )}

                {mode === 'SETUP' && (
                  <>
                    <div className="mt-6">
                      <h1
                        id="erp-login-heading"
                        className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]"
                      >
                        Register your institution
                      </h1>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Create a clean cloud workspace for your college, school, or academy and invite
                        staff from any device.
                      </p>
                    </div>

                    <form onSubmit={(e) => void handleSetupSubmit(e)} className="mt-5 space-y-3.5">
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

                      <button
                        type="button"
                        disabled={googleBusy}
                        onClick={() => void handleRegisterInstituteWithGoogle()}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#11635b] disabled:opacity-60 transition-colors"
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {googleBusy
                            ? 'Creating Cloud Institute...'
                            : 'Create Cloud Institute with Google (Recommended)'}
                        </span>
                      </button>

                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <div className="h-px flex-1 bg-[#dadde1]" />
                        <span>or register admin with email &amp; password</span>
                        <div className="h-px flex-1 bg-[#dadde1]" />
                      </div>

                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="setup-admin-name"
                              className="block text-xs font-semibold text-slate-700"
                            >
                              Administrator Name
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
                              placeholder="admin@institution.edu.in"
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
                        disabled={authBusy}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#167c73] bg-white px-4 py-2.5 text-sm font-semibold text-[#167c73] hover:bg-[#edf7f6] disabled:opacity-60 transition-colors"
                      >
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {authBusy
                            ? 'Registering Institution...'
                            : 'Register with Email & Password'}
                        </span>
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center gap-2 border-t border-[#dadde1] pt-4 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
              <span>
                Server-enforced multi-device access · Invited staff open only their assigned college
                and role.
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
                <h3 className="text-xs font-semibold text-white">Multi-Device Shared Cloud</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Principals invite staff by email; invited users sign in from any phone or computer
                  to collaborate live on the same college workspace with zero role escalation.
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
