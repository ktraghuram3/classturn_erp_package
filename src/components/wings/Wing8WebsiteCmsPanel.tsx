import React, { useState } from 'react';
import { ExternalLink, Globe, Save } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { WebsiteTheme } from '../../types/erp';

const THEME_OPTIONS: Array<{ value: WebsiteTheme; label: string; swatch: string }> = [
  { value: 'CLASSIC_TEAL', label: 'Classic Teal', swatch: 'bg-[#167c73]' },
  { value: 'ROYAL_NAVY', label: 'Royal Navy', swatch: 'bg-[#1e3a8a]' },
  { value: 'SLATE_ACADEMIC', label: 'Slate Academic', swatch: 'bg-[#334155]' },
  { value: 'WARM_HERITAGE', label: 'Warm Heritage', swatch: 'bg-[#9a3412]' },
];

export const Wing8WebsiteCmsPanel: React.FC = () => {
  const { state, activeTenant, updateWebsiteConfig, setPublicSiteMode } = useErp();
  const cfg = state.websiteConfig;

  const [customDomain, setCustomDomain] = useState(cfg.customDomain ?? '');
  const [theme, setTheme] = useState<WebsiteTheme>(cfg.theme);
  const [heroBannerStyle, setHeroBannerStyle] = useState<'CAMPUS' | 'LAB'>(cfg.heroBannerStyle);
  const [tagline, setTagline] = useState(cfg.tagline);
  const [aboutText, setAboutText] = useState(cfg.aboutText);
  const [contactEmail, setContactEmail] = useState(cfg.contactEmail);
  const [contactPhone, setContactPhone] = useState(cfg.contactPhone);
  const [address, setAddress] = useState(cfg.address);
  const [published, setPublished] = useState(cfg.published);
  const [admissionsOpen, setAdmissionsOpen] = useState(cfg.admissionsOpen);
  const [showPlacements, setShowPlacements] = useState(cfg.showPlacements);
  const [showFeeSummary, setShowFeeSummary] = useState(cfg.showFeeSummary);
  const [showPublicTenders, setShowPublicTenders] = useState(cfg.showPublicTenders);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateWebsiteConfig({
      customDomain: customDomain.trim() || undefined,
      theme,
      heroBannerStyle,
      tagline: tagline.trim(),
      aboutText: aboutText.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      address: address.trim(),
      published,
      admissionsOpen,
      showPlacements,
      showFeeSummary,
      showPublicTenders,
    });
  };

  return (
    <section className="space-y-6">
      {/* Live Address & Preview Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
            <Globe className="h-4 w-4" aria-hidden="true" />
            Institute Public Website (Auto-Synced from ERP)
          </div>
          <p className="text-sm font-medium text-slate-900">
            Default Address:{' '}
            <span className="font-mono text-[#167c73]">https://{activeTenant.subdomain}</span>
          </p>
          {cfg.customDomain && (
            <p className="text-xs text-slate-600">
              Custom Domain:{' '}
              <span className="font-mono font-medium text-slate-900">
                https://{cfg.customDomain}
              </span>{' '}
              (Point CNAME record to <span className="font-mono">sites.classturn.edu</span>)
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPublicSiteMode(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Open Public Website
        </button>
      </div>

      {/* CMS Form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="cms-custom-domain" className="block text-xs font-medium text-slate-700">
              Custom Official Domain (Optional)
            </label>
            <input
              id="cms-custom-domain"
              type="text"
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="www.yourinstitute.edu"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Add a CNAME record at your domain registrar pointing to{' '}
              <span className="font-mono">sites.classturn.edu</span>.
            </p>
          </div>

          <div>
            <label htmlFor="cms-hero-style" className="block text-xs font-medium text-slate-700">
              Hero Banner Photo
            </label>
            <select
              id="cms-hero-style"
              value={heroBannerStyle}
              onChange={(e) => setHeroBannerStyle(e.target.value as 'CAMPUS' | 'LAB')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="CAMPUS">Campus Courtyard</option>
              <option value="LAB">Innovation and Engineering Lab</option>
            </select>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">Website Color Theme</span>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTheme(opt.value)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  theme === opt.value
                    ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className={`h-3.5 w-3.5 rounded-full shrink-0 ${opt.swatch}`} />
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="cms-tagline" className="block text-xs font-medium text-slate-700">
            Hero Tagline
          </label>
          <input
            id="cms-tagline"
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="cms-about" className="block text-xs font-medium text-slate-700">
            About Institute Text
          </label>
          <textarea
            id="cms-about"
            rows={3}
            value={aboutText}
            onChange={(e) => setAboutText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="cms-email" className="block text-xs font-medium text-slate-700">
              Public Email
            </label>
            <input
              id="cms-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="cms-phone" className="block text-xs font-medium text-slate-700">
              Public Helpline Phone
            </label>
            <input
              id="cms-phone"
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="cms-address" className="block text-xs font-medium text-slate-700">
              Campus Address
            </label>
            <input
              id="cms-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-3 text-xs text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="rounded border-slate-300 text-[#167c73]"
            />
            Website Published Live
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={admissionsOpen}
              onChange={(e) => setAdmissionsOpen(e.target.checked)}
              className="rounded border-slate-300 text-[#167c73]"
            />
            Show Admissions Enquiry Form
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showPlacements}
              onChange={(e) => setShowPlacements(e.target.checked)}
              className="rounded border-slate-300 text-[#167c73]"
            />
            Show Hiring Partners
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showFeeSummary}
              onChange={(e) => setShowFeeSummary(e.target.checked)}
              className="rounded border-slate-300 text-[#167c73]"
            />
            Show Public Fee Summary
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showPublicTenders}
              onChange={(e) => setShowPublicTenders(e.target.checked)}
              className="rounded border-slate-300 text-[#167c73]"
            />
            Show Open Public Tenders
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Website Settings
          </button>
        </div>
      </form>
    </section>
  );
};
