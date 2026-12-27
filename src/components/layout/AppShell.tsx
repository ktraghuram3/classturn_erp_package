import React, { useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Moon,
  Sun,
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Cloud,
  Globe,
  GraduationCap,
  HardDriveDownload,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  RotateCcw,
  Settings,
  Smartphone,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { ActiveNavSection, WingCode } from '../../types/erp';
import { SidebarNavKey } from '../../utils/instituteTerminology';
import { resolvePublicSiteUrl } from '../../utils/websiteThemeEngine';
import { PWAInstallButton } from '../PWAControls';
import { PersonAvatar } from '../PersonAvatar';

interface SidebarNavItem {
  key: SidebarNavKey;
  label: string;
  nav: ActiveNavSection;
  subTab?: string;
  matchesSubTabs?: string[];
  isDefaultForNav?: boolean;
  wingCode?: WingCode;
  icon: React.FC<{ className?: string }>;
}

interface SidebarNavGroup {
  groupLabel?: string;
  items: SidebarNavItem[];
}

const NAV_GROUPS: SidebarNavGroup[] = [
  {
    items: [
      {
        key: 'overview',
        label: 'Overview',
        nav: 'DASHBOARD',
        isDefaultForNav: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    groupLabel: 'People',
    items: [
      {
        key: 'admissions',
        label: 'Admissions',
        nav: 'WING_1',
        subTab: 'ADMISSIONS',
        matchesSubTabs: ['ENQUIRIES', 'ADMISSIONS'],
        isDefaultForNav: true,
        wingCode: 'WING_1',
        icon: UserPlus,
      },
      {
        key: 'students',
        label: 'Students',
        nav: 'WING_1',
        subTab: 'SIS',
        matchesSubTabs: ['SIS', 'CERTIFICATES'],
        wingCode: 'WING_1',
        icon: GraduationCap,
      },
      {
        key: 'staff',
        label: 'Staff',
        nav: 'WING_5',
        subTab: 'STAFF',
        matchesSubTabs: ['STAFF', 'LEAVES'],
        isDefaultForNav: true,
        wingCode: 'WING_5',
        icon: Users,
      },
    ],
  },
  {
    groupLabel: 'Academic',
    items: [
      {
        key: 'attendance',
        label: 'Attendance',
        nav: 'WING_2',
        subTab: 'ATTENDANCE',
        matchesSubTabs: ['ATTENDANCE', 'LMS'],
        isDefaultForNav: true,
        wingCode: 'WING_2',
        icon: CalendarCheck,
      },
      {
        key: 'timetable',
        label: 'Timetable',
        nav: 'WING_2',
        subTab: 'TIMETABLE',
        matchesSubTabs: ['TIMETABLE', 'STAFF_FREE'],
        wingCode: 'WING_2',
        icon: CalendarClock,
      },
      {
        key: 'exams',
        label: 'Exams',
        nav: 'WING_3',
        subTab: 'HALL_TICKETS',
        isDefaultForNav: true,
        wingCode: 'WING_3',
        icon: ClipboardCheck,
      },
    ],
  },
  {
    groupLabel: 'Finance',
    items: [
      {
        key: 'fees',
        label: 'Fees',
        nav: 'WING_4',
        isDefaultForNav: true,
        wingCode: 'WING_4',
        icon: Wallet,
      },
      {
        key: 'payroll',
        label: 'Payroll',
        nav: 'WING_5',
        subTab: 'PAYROLL',
        matchesSubTabs: ['PAYROLL'],
        wingCode: 'WING_5',
        icon: Banknote,
      },
    ],
  },
  {
    groupLabel: 'Campus',
    items: [
      {
        key: 'services',
        label: 'Services',
        nav: 'WING_6',
        isDefaultForNav: true,
        wingCode: 'WING_6',
        icon: Building2,
      },
      {
        key: 'notices',
        label: 'Notices',
        nav: 'WING_7',
        subTab: 'NOTICES',
        matchesSubTabs: ['NOTICES', 'MAIL_LOG', 'EVENTS', 'COMMITTEES', 'GRIEVANCE'],
        isDefaultForNav: true,
        wingCode: 'WING_7',
        icon: Megaphone,
      },
      {
        key: 'placements',
        label: 'Placements',
        nav: 'WING_7',
        subTab: 'PLACEMENT',
        matchesSubTabs: ['PLACEMENT', 'APPLICATIONS', 'INTERNSHIPS', 'ALUMNI'],
        wingCode: 'WING_7',
        icon: Briefcase,
      },
    ],
  },
  {
    groupLabel: 'System',
    items: [
      {
        key: 'reports',
        label: 'Reports',
        nav: 'WING_8',
        subTab: 'REPORT_BUILDER',
        matchesSubTabs: ['REPORT_BUILDER', 'AUDIT_LOGS'],
        wingCode: 'WING_8',
        icon: BarChart3,
      },
      {
        key: 'backup',
        label: 'Backup',
        nav: 'WING_8',
        subTab: 'DATA_PORTABILITY',
        matchesSubTabs: ['DATA_PORTABILITY', 'RESTORE', 'ROLLOVER'],
        wingCode: 'WING_8',
        icon: HardDriveDownload,
      },
      {
        key: 'settings',
        label: 'Settings',
        nav: 'WING_8',
        subTab: 'SETUP_MASTERS',
        matchesSubTabs: ['SETUP_MASTERS', 'WEBSITE', 'HOLIDAYS', 'REGION', 'SUBSCRIPTIONS', 'CAMPUSES'],
        isDefaultForNav: true,
        wingCode: 'WING_8',
        icon: Settings,
      },
    ],
  },
];

const FLAT_NAV_ITEMS: SidebarNavItem[] = NAV_GROUPS.flatMap((g) => g.items);

function isNavItemActive(
  item: SidebarNavItem,
  activeNav: ActiveNavSection,
  activeSubTab: string | null
): boolean {
  if (item.nav !== activeNav) return false;
  if (activeSubTab && item.matchesSubTabs) {
    return item.matchesSubTabs.includes(activeSubTab);
  }
  return Boolean(item.isDefaultForNav);
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeNav,
    activeSubTab,
    navigateTo,
    activeTenant,
    rolePermissions,
    isWingEnabled,
    setActiveTenantId,
    canUndo,
    lastUndoLabel,
    undoLastAction,
    bannerNotice,
    dismissBannerNotice,
    authUser,
    cloudSyncStatus,
    signInWithGoogle,
    signOutGoogle,
    setPublicSiteMode,
    setAttendanceAppMode,
    setLoginModalOpen,
    activeDemoUser,
    signOutWorkspace,
  } = useErp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ctDarkTheme, setCtDarkTheme] = useState<boolean>(() => typeof document !== 'undefined' && document.body.classList.contains('ct-theme-dark'));
  const toggleCtTheme = () => { const next = !ctDarkTheme; setCtDarkTheme(next); document.body.classList.toggle('ct-theme-dark', next); try { localStorage.setItem('ct_sw_theme', next ? 'dark' : 'light'); } catch {} };

  const isSuperAdminSession =
    (!activeDemoUser && state.activeRole === 'Super Admin') ||
    activeDemoUser?.role === 'Super Admin';

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => rolePermissions.allowedNavKeys.includes(item.key)),
  })).filter((group) => group.items.length > 0);

  const visibleFlatNav = visibleNavGroups.flatMap((g) => g.items);

  const getItemLabel = (item: SidebarNavItem): string => {
    if (item.key === 'services' && rolePermissions.serviceNavLabel) {
      return rolePermissions.serviceNavLabel;
    }
    if (item.key === 'staff' && rolePermissions.staffNavLabel) {
      return rolePermissions.staffNavLabel;
    }
    return item.label;
  };

  const activeNavMeta =
    visibleFlatNav.find((n) => isNavItemActive(n, activeNav, activeSubTab)) ??
    visibleFlatNav.find((n) => n.nav === activeNav) ??
    FLAT_NAV_ITEMS.find((n) => isNavItemActive(n, activeNav, activeSubTab)) ??
    FLAT_NAV_ITEMS[0];

  const handleSelectItem = (item: SidebarNavItem) => {
    let targetSubTab = item.subTab ?? null;
    if (item.wingCode) {
      const allowedTabs = rolePermissions.allowedSubTabs[item.wingCode];
      if (item.wingCode === 'WING_6' && rolePermissions.defaultCampusTab) {
        targetSubTab = rolePermissions.defaultCampusTab;
      } else if (allowedTabs && allowedTabs.length > 0) {
        if (!targetSubTab || !allowedTabs.includes(targetSubTab)) {
          targetSubTab = allowedTabs[0];
        }
      }
    }
    navigateTo(item.nav, targetSubTab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#dadde1] bg-white text-[#1c1e21]">
      {/* ClassTurn Brand Mark matching classturn.com */}
      <div className="flex h-13 items-center justify-between border-b border-[#dadde1] px-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            navigateTo('DASHBOARD', null);
            setMobileMenuOpen(false);
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#167c73] font-display text-sm font-bold text-white shadow-xs"
          >
            C
          </span>
          <span className="font-display text-base font-bold tracking-tight text-[#167c73]">
            ClassTurn ERP
          </span>
        </button>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1.5 text-slate-500 hover:bg-[#edf7f6] hover:text-[#167c73] lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Signed-In Person Profile & Scoped Controls */}
      <div className="space-y-2.5 border-b border-[#dadde1] bg-[#f7f8fa]/70 px-3.5 py-3 shrink-0">
        {/* Signed-in Person Card */}
        <div className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6]/80 p-2.5 text-[#0d4f49]">
          <div className="flex items-center gap-2.5 min-w-0">
            <PersonAvatar
              name={activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole}
              photoUrl={activeDemoUser?.photoUrl}
              roleHint={state.activeRole}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#1c1e21]">
                {activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole}
              </p>
              <p className="truncate text-[11px] font-medium text-[#167c73]">
                {state.activeRole}
                {activeDemoUser?.departmentOrUnit ? ` · ${activeDemoUser.departmentOrUnit}` : ''}
              </p>
              {(activeDemoUser?.email || authUser?.email) && (
                <p className="truncate font-mono text-[10px] text-slate-500">
                  {activeDemoUser?.email ?? authUser?.email}
                </p>
              )}
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLoginModalOpen(true);
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-[#b7dcd8] bg-white px-2 py-1 text-[11px] font-medium text-[#0d4f49] hover:border-[#167c73] whitespace-nowrap"
            >
              <KeyRound className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Switch User</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void signOutWorkspace();
              }}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-[#ced0d4] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
            >
              <LogOut className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Multi-Campus Selector — only when multiple campuses exist */}
        {isSuperAdminSession && state.tenants.length > 1 && (
          <div>
            <label
              htmlFor="sidebar-tenant-select"
              className="block text-[10px] font-medium text-slate-600"
            >
              Active Campus
            </label>
            <select
              id="sidebar-tenant-select"
              value={state.activeTenantId}
              onChange={(e) => setActiveTenantId(e.target.value)}
              className="mt-0.5 w-full rounded-md border border-[#ced0d4] bg-white px-2 py-1 text-xs font-medium text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
            >
              {state.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.shortCode} · {t.regionCode ?? 'IN'} ({t.currencyCode ?? 'INR'})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Scoped Role Summary */}
        <div className="flex items-center justify-between text-[11px] text-slate-600 px-0.5">
          <span className="truncate font-medium">{activeTenant.shortCode}</span>
          <span className="font-mono text-[10px] text-[#11635b] whitespace-nowrap">
            {rolePermissions.isStaffPortal
              ? 'Staff Portal'
              : rolePermissions.isReadOnlyPortal
                ? 'Personal Portal'
                : `${rolePermissions.allowedWings.length}/8 modules`}
          </span>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setAttendanceAppMode(true, 'PUNCH');
              setMobileMenuOpen(false);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#167c73] bg-[#edf7f6] px-2 py-1.5 text-[11px] font-semibold text-[#0d4f49] hover:bg-[#167c73] hover:text-white transition-colors whitespace-nowrap"
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Attendance App (Face &amp; Bio)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPublicSiteMode(true);
              setMobileMenuOpen(false);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#ced0d4] bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
          >
            <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Public Campus Website</span>
          </button>
        </div>
      </div>

      {/* Primary Module Navigation — Strictly Scoped to Active Role */}
      <nav aria-label="Primary ERP Modules" className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
        {visibleNavGroups.map((group, gIdx) => (
          <div key={group.groupLabel ?? `top-${gIdx}`} className="space-y-0.5">
            {group.groupLabel && (
              <p className="px-2.5 pt-0.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.groupLabel}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item, activeNav, activeSubTab);
              const subLocked = item.wingCode ? !isWingEnabled(item.wingCode) : false;
              const displayLabel = getItemLabel(item);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  title={subLocked ? 'Module inactive' : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium whitespace-nowrap ${
                    isActive
                      ? 'bg-[#167c73] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-[#edf7f6] hover:text-[#167c73]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" />
                    <span className="truncate">{displayLabel}</span>
                  </span>
                  {subLocked && (
                    <Lock
                      className={`h-3 w-3 shrink-0 ${isActive ? 'text-white/80' : 'text-slate-400'}`}
                      aria-label="Module inactive"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Cloud Account, PWA Install & Tenant Footer */}
      <div className="space-y-2 border-t border-[#dadde1] bg-[#f7f8fa]/70 px-3.5 py-2.5 text-[11px] text-slate-600 shrink-0">
        {authUser ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-2.5 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium text-[#0d4f49]">
                <Cloud className="h-3.5 w-3.5 shrink-0 text-[#167c73]" aria-hidden="true" />
                <span className="truncate">{authUser.displayName || authUser.email}</span>
              </div>
              <div className="mt-0.5 text-[10px] text-[#11635b]">
                {cloudSyncStatus === 'syncing'
                  ? 'Syncing to Cloud Firestore...'
                  : cloudSyncStatus === 'error'
                    ? 'Cloud sync needs attention'
                    : 'Synced · Cloud Firestore'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutGoogle()}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1 text-[#11635b] hover:bg-white hover:text-[#0d4f49]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#167c73] px-3 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        )}

        <PWAInstallButton />

        <div className="pt-0.5 text-slate-500">
          <div className="truncate font-mono text-[#167c73]">
            {resolvePublicSiteUrl(state.websiteConfig, activeTenant).displayHost}
          </div>
          <div>
            AY {activeTenant.academicYear} · {authUser ? 'Cloud Sync Active' : 'Local Workspace'}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#1c1e21] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 max-w-[82vw] shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close sidebar backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-900/40"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Strict Top Bar: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#dadde1] bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-[#ced0d4] p-2 text-slate-700 hover:bg-[#edf7f6] hover:text-[#167c73] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-[#167c73] whitespace-nowrap">
                {activeTenant.shortCode}
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate font-medium text-[#1c1e21]">
                {getItemLabel(activeNavMeta)}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline whitespace-nowrap text-slate-600">
                {activeDemoUser ? `${activeDemoUser.fullName} (${state.activeRole})` : state.activeRole}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a href="/" className="inline-flex items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /><span className="hidden md:inline">ClassTurn</span></a>
            <button type="button" onClick={toggleCtTheme} title={ctDarkTheme ? 'Switch to Light Theme' : 'Switch to Dark Theme'} aria-label="Toggle ClassTurn Light or Dark Theme" className="inline-flex items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap">{ctDarkTheme ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}<span className="hidden md:inline">{ctDarkTheme ? 'Light' : 'Dark'}</span></button>
            {canUndo && (
              <button
                type="button"
                onClick={undoLastAction}
                title={lastUndoLabel ? `Undo: ${lastUndoLabel}` : 'Undo last change'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:bg-[#edf7f6] hover:text-[#167c73] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}
            {(() => {
              if (state.activeRole === 'Student' || state.activeRole === 'Parent') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_4' ? 'WING_3' : 'WING_4',
                        activeNav === 'WING_4' ? 'HALL_TICKETS' : 'DUES'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_4' ? 'My Hall Ticket' : 'My Fees'}
                  </button>
                );
              }
              if (rolePermissions.canManageFinance) {
                const nextWhenOnFees: ActiveNavSection = rolePermissions.allowedWings.includes('WING_3')
                  ? 'WING_3'
                  : 'WING_6';
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_4' ? nextWhenOnFees : 'WING_4',
                        activeNav === 'WING_4'
                          ? nextWhenOnFees === 'WING_6'
                            ? 'PURCHASE'
                            : 'HALL_TICKETS'
                          : 'DUES'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_4'
                      ? nextWhenOnFees === 'WING_6'
                        ? 'Purchase Orders'
                        : 'Check Hall Tickets'
                      : 'Fee Counter'}
                  </button>
                );
              }
              if (state.activeRole === 'Exam Cell') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_3' ? 'DASHBOARD' : 'WING_3',
                        activeNav === 'WING_3' ? null : 'SEATING'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_3' ? 'Overview' : 'Exam Seating'}
                  </button>
                );
              }
              if (state.activeRole === 'Admissions') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_1' ? 'DASHBOARD' : 'WING_1',
                        activeNav === 'WING_1' ? null : 'ENQUIRIES'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_1' ? 'Overview' : 'New Enquiry'}
                  </button>
                );
              }
              if (state.activeRole === 'HR') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_5' ? 'DASHBOARD' : 'WING_5',
                        activeNav === 'WING_5' ? null : 'LEAVES'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_5' ? 'Overview' : 'Leave Approvals'}
                  </button>
                );
              }
              if (state.activeRole === 'Placement') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_7' ? 'DASHBOARD' : 'WING_7',
                        activeNav === 'WING_7' ? null : 'PLACEMENT'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_7' ? 'Overview' : 'Placement Drives'}
                  </button>
                );
              }
              if (state.activeRole === 'Faculty' || state.activeRole === 'HOD') {
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_2' ? 'WING_3' : 'WING_2',
                        activeNav === 'WING_2' ? 'GRADEBOOK' : 'ATTENDANCE'
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_2' ? 'Enter Marks' : 'Mark Attendance'}
                  </button>
                );
              }
              if (rolePermissions.defaultCampusTab) {
                const label = rolePermissions.serviceNavLabel ?? state.activeRole;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        activeNav === 'WING_6' ? 'DASHBOARD' : 'WING_6',
                        activeNav === 'WING_6' ? null : rolePermissions.defaultCampusTab ?? null
                      )
                    }
                    className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    {activeNav === 'WING_6' ? 'Overview' : `Open ${label}`}
                  </button>
                );
              }
              return (
                <button
                  type="button"
                  onClick={() => navigateTo(activeNav === 'DASHBOARD' ? 'WING_7' : 'DASHBOARD', null)}
                  className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  {activeNav === 'DASHBOARD' ? 'Notices' : 'Overview'}
                </button>
              );
            })()}
          </div>
        </header>

        {/* Inline Action Feedback Banner */}
        {bannerNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border-b border-[#b7dcd8] bg-[#edf7f6] px-4 py-2.5 text-xs font-medium text-[#0d4f49] sm:px-6"
          >
            <span>{bannerNotice}</span>
            <div className="flex items-center gap-3 shrink-0">
              {canUndo && (
                <button
                  type="button"
                  onClick={undoLastAction}
                  className="inline-flex items-center gap-1 font-semibold text-[#0d4f49] hover:text-[#167c73] hover:underline whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={dismissBannerNotice}
                className="font-semibold text-[#167c73] hover:underline whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
};
