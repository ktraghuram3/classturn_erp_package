import React, { useMemo, useState } from 'react';
import { KeyRound, LogIn, Search, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { UserRoleName } from '../types/erp';
import { buildDemoAccountsDirectory } from '../utils/demoAccounts';
import { LOGIN_ROLE_GROUPS } from '../utils/instituteTerminology';

export const DemoLoginModal: React.FC = () => {
  const {
    state,
    activeTenant,
    loginModalOpen,
    setLoginModalOpen,
    activeDemoUser,
    signInDemoAccount,
  } = useErp();

  const accounts = useMemo(() => buildDemoAccountsDirectory(state), [state]);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('demo123');
  const [formError, setFormError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRoleName>('ALL');

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (roleFilter !== 'ALL' && acc.role !== roleFilter) return false;
      if (!q) return true;
      return (
        acc.fullName.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.role.toLowerCase().includes(q) ||
        acc.departmentOrUnit.toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, roleFilter]);

  if (!loginModalOpen) return null;

  const handleManualLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const match = accounts.find(
      (a) => a.email.toLowerCase() === emailInput.trim().toLowerCase()
    );
    if (!match) {
      setFormError('No demo account found for that email. Pick any account from the directory below.');
      return;
    }
    if (passwordInput.trim() !== match.password) {
      setFormError('Incorrect password. Demo password is demo123.');
      return;
    }
    setFormError(null);
    signInDemoAccount(match);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-login-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="demo-login-title" className="text-base font-bold text-slate-900">
              {activeTenant.shortCode} ERP Login Directory
            </h2>
            <p className="text-xs text-slate-500">
              Sign in with email and password (<span className="font-mono">demo123</span>) or pick any of the {accounts.length} ready demo accounts.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close login dialog"
            onClick={() => setLoginModalOpen(false)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 overflow-y-auto md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Left: Standard Email/Password Form */}
          <div className="p-6 md:col-span-4 space-y-4 bg-[#f8fafc]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Standard Sign In
            </div>
            <form onSubmit={handleManualLogin} className="space-y-3">
              <div>
                <label htmlFor="demo-login-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="demo-login-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={accounts[0]?.email ?? 'principal@campus.edu'}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="demo-login-pass" className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <input
                  id="demo-login-pass"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setFormError(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              {formError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </p>
              )}
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In to Workspace
              </button>
            </form>

            {activeDemoUser && (
              <div className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6] p-3 text-xs text-[#0d4f49]">
                <div className="flex items-center gap-1.5 font-semibold">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Currently Signed In
                </div>
                <p className="mt-1 font-medium">{activeDemoUser.fullName}</p>
                <p className="text-[11px] opacity-80">
                  {activeDemoUser.role} · {activeDemoUser.email}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <ShieldCheck className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                Role-Scoped Access
              </div>
              <p>
                Every account opens only the tabs, records, and actions needed for that person.
              </p>
            </div>
          </div>

          {/* Right: 1-Click Searchable Directory (40+ Accounts) */}
          <div className="flex flex-col p-6 md:col-span-8 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, role, email, or department..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter demo accounts by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRoleName)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#167c73] focus:outline-none"
              >
                <option value="ALL">All Roles ({accounts.length})</option>
                {LOGIN_ROLE_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="grid max-h-[52vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredAccounts.map((acc) => {
                const isCurrent = activeDemoUser?.id === acc.id;
                return (
                  <div
                    key={acc.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-xs ${
                      isCurrent
                        ? 'border-[#167c73] bg-[#edf7f6]'
                        : 'border-slate-200 bg-white hover:border-[#b7dcd8]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{acc.fullName}</p>
                      <p className="text-[11px] font-medium text-[#167c73] truncate">
                        {acc.role} · {acc.departmentOrUnit}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500 truncate">
                        {acc.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => signInDemoAccount(acc)}
                      className="rounded-md bg-[#167c73] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
                    >
                      Sign In
                    </button>
                  </div>
                );
              })}
              {filteredAccounts.length === 0 && (
                <p className="col-span-full py-8 text-center text-xs text-slate-500">
                  No demo accounts match that filter.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
