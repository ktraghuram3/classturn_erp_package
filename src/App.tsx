import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { ErpProvider, useErp } from './state/ErpContext';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/DashboardView';
import { Wing1Admissions } from './components/wings/Wing1Admissions';
import { Wing2Academics } from './components/wings/Wing2Academics';
import { Wing3ExamsObe } from './components/wings/Wing3ExamsObe';
import { Wing4Finance } from './components/wings/Wing4Finance';
import { Wing5HrPayroll } from './components/wings/Wing5HrPayroll';
import { Wing6CampusOps } from './components/wings/Wing6CampusOps';
import { Wing7CommsPlacement } from './components/wings/Wing7CommsPlacement';
import { Wing8AdminReports } from './components/wings/Wing8AdminReports';
import { PrintableDocumentModal } from './components/PrintableDocumentModal';
import { PublicWebsiteView } from './components/PublicWebsiteView';
import { LoginPage } from './components/LoginPage';
import { DemoLoginModal } from './components/DemoLoginModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAControls';
import { AttendanceMobileApp } from './components/attendance/AttendanceMobileApp';
import { getDefaultLandingForRole } from './utils/demoAccounts';
import { WingCode } from './types/erp';

const LockedWingNotice: React.FC<{ wingCode: WingCode }> = ({ wingCode }) => {
  const { activeSubscriptions, toggleWingSubscription, activeTenant, rolePermissions } = useErp();
  const sub = activeSubscriptions.find((s) => s.wingCode === wingCode);

  return (
    <section className="mx-auto max-w-xl rounded-xl border border-[#dadde1] bg-white p-8 text-center shadow-2xs">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-semibold text-[#1c1e21]">
        {sub?.title ?? wingCode} — Inactive
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        This module is turned off for {activeTenant.name}. Enable it below to restore access.
      </p>
      {rolePermissions.canManageAdmin && (
        <button
          type="button"
          onClick={() => toggleWingSubscription(wingCode, 'ACTIVE')}
          className="mt-5 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
        >
          Enable Module
        </button>
      )}
    </section>
  );
};

const RoleRestrictedNotice: React.FC<{ wingCode: WingCode }> = ({ wingCode }) => {
  const { state, activeSubscriptions, navigateTo } = useErp();
  const sub = activeSubscriptions.find((s) => s.wingCode === wingCode);
  const landing = getDefaultLandingForRole(state.activeRole);

  return (
    <section className="mx-auto max-w-xl rounded-xl border border-[#dadde1] bg-white p-8 text-center shadow-2xs">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700 border border-amber-200">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-semibold text-[#1c1e21]">
        Restricted for {state.activeRole}
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        <span className="font-medium text-[#1c1e21]">{state.activeRole}</span> cannot open{' '}
        <span className="font-medium text-[#1c1e21]">{sub?.title ?? wingCode}</span>. Return to your
        assigned workspace or sign in with an authorized account.
      </p>
      <button
        type="button"
        onClick={() => navigateTo(landing.nav, landing.subTab)}
        className="mt-5 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
      >
        Back to {landing.workspaceLabel}
      </button>
    </section>
  );
};

const ErpWorkspaceRouter: React.FC = () => {
  const {
    activeNav,
    isWingEnabled,
    rolePermissions,
    publicSiteMode,
    attendanceAppMode,
    isAuthenticated,
  } = useErp();

  if (publicSiteMode) {
    return (
      <>
        <PublicWebsiteView />
        <DemoLoginModal />
        <PrintableDocumentModal />
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        <OfflineIndicator />
      </>
    );
  }

  if (attendanceAppMode) {
    return (
      <>
        <AttendanceMobileApp />
        <DemoLoginModal />
        <OfflineIndicator />
      </>
    );
  }

  const renderActiveView = () => {
    if (activeNav === 'DASHBOARD') return <DashboardView />;
    if (!rolePermissions.allowedWings.includes(activeNav)) {
      return <RoleRestrictedNotice wingCode={activeNav} />;
    }
    if (activeNav !== 'WING_8' && !isWingEnabled(activeNav)) {
      return <LockedWingNotice wingCode={activeNav} />;
    }

    switch (activeNav) {
      case 'WING_1':
        return <Wing1Admissions />;
      case 'WING_2':
        return <Wing2Academics />;
      case 'WING_3':
        return <Wing3ExamsObe />;
      case 'WING_4':
        return <Wing4Finance />;
      case 'WING_5':
        return <Wing5HrPayroll />;
      case 'WING_6':
        return <Wing6CampusOps />;
      case 'WING_7':
        return <Wing7CommsPlacement />;
      case 'WING_8':
        return <Wing8AdminReports />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AppShell>
      {renderActiveView()}
      <DemoLoginModal />
      <PrintableDocumentModal />
      <OfflineIndicator />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ErpProvider>
        <ErpWorkspaceRouter />
      </ErpProvider>
    </ErrorBoundary>
  );
}
