import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, LayoutTemplate, Palette, Save } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { WebsiteLayoutTemplate, WebsiteTheme, WebsiteUrlMode } from '../../types/erp';
import {
  INSTITUTION_BRAND_SWATCHES,
  normalizeHexColor,
  PLATFORM_CNAME_TARGET,
  PLATFORM_PRIMARY_HOST,
  resolveLayoutTemplate,
  resolvePublicSiteUrl,
  resolveWebsitePalette,
  sanitizeHostname,
  sanitizeSiteSlug,
  WEBSITE_COLOR_PRESETS,
  WEBSITE_LAYOUT_TEMPLATES,
} from '../../utils/websiteThemeEngine';

const TemplateWireframePreview: React.FC<{ template: WebsiteLayoutTemplate }> = ({ template }) => {
  if (template === 'K12_SCHOOL') {
    return (
      <div className="h-16 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5">
        <div className="relative h-6 w-full overflow-hidden rounded bg-slate-200">
          <div className="absolute inset-y-0 left-0 w-1/2 bg-[var(--cms-primary)] opacity-20" />
          <div className="relative flex h-full items-center justify-between px-2">
            <span className="h-1.5 w-14 rounded-sm bg-slate-700" />
            <span className="h-2 w-7 rounded-sm bg-[var(--cms-primary)]" />
          </div>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1">
          <div className="h-5 rounded border border-slate-200 bg-white" />
          <div className="h-5 rounded border border-slate-200 bg-white" />
          <div className="h-5 rounded border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (template === 'CLASSIC_UNIVERSITY') {
    return (
      <div className="h-16 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        <div className="h-2.5 w-full bg-[var(--cms-primary)]" />
        <div className="space-y-1.5 p-1.5">
          <div className="flex h-6 w-full flex-col items-center justify-center rounded bg-slate-800 px-2">
            <span className="h-1.5 w-16 rounded-sm bg-white/90" />
            <span className="mt-1 h-1 w-10 rounded-sm bg-white/40" />
          </div>
          <div className="grid grid-cols-2 gap-1">
            <div className="h-3 rounded border border-slate-200 bg-white" />
            <div className="h-3 rounded border border-slate-200 bg-white" />
          </div>
        </div>
      </div>
    );
  }

  if (template === 'COACHING_ACADEMY') {
    return (
      <div className="h-16 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5">
        <div className="grid h-full grid-cols-12 gap-1.5">
          <div className="col-span-7 flex flex-col justify-between py-0.5">
            <div className="space-y-1">
              <span className="block h-2 w-16 rounded-sm bg-slate-800" />
              <span className="block h-1 w-12 rounded-sm bg-slate-300" />
            </div>
            <div className="flex gap-1">
              <span className="h-2.5 w-8 rounded-sm bg-[var(--cms-primary)]" />
              <span className="h-2.5 w-8 rounded-sm bg-slate-200" />
            </div>
          </div>
          <div className="col-span-5 space-y-1 rounded border border-slate-200 bg-white p-1">
            <span className="block h-1.5 w-full rounded-sm bg-slate-200" />
            <span className="block h-1.5 w-full rounded-sm bg-slate-200" />
            <span className="block h-2 w-full rounded-sm bg-[var(--cms-primary)]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-16 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5">
      <div className="grid h-full grid-cols-12 gap-1.5">
        <div className="col-span-6 flex flex-col justify-center space-y-1.5">
          <span className="block h-2 w-14 rounded-sm bg-slate-800" />
          <span className="block h-1 w-12 rounded-sm bg-slate-300" />
          <span className="block h-2.5 w-10 rounded-sm bg-[var(--cms-primary)]" />
        </div>
        <div className="col-span-6 rounded bg-slate-300" />
      </div>
    </div>
  );
};

export const Wing8WebsiteCmsPanel: React.FC = () => {
  const { state, activeTenant, updateWebsiteConfig, setPublicSiteMode } = useErp();
  const cfg = state.websiteConfig;

  const [layoutTemplate, setLayoutTemplate] = useState<WebsiteLayoutTemplate>(() =>
    resolveLayoutTemplate(cfg, activeTenant)
  );
  const [siteSlug, setSiteSlug] = useState(
    sanitizeSiteSlug(cfg.siteSlug || activeTenant.shortCode, activeTenant.shortCode)
  );
  const [urlMode, setUrlMode] = useState<WebsiteUrlMode>(
    cfg.urlMode === 'CUSTOM_DOMAIN' || Boolean(cfg.customDomain?.trim())
      ? 'CUSTOM_DOMAIN'
      : 'SUBDOMAIN'
  );
  const [customDomain, setCustomDomain] = useState(cfg.customDomain ?? '');
  const [erpCustomDomain, setErpCustomDomain] = useState(cfg.erpCustomDomain ?? '');
  const [whiteLabelMode, setWhiteLabelMode] = useState<boolean>(cfg.whiteLabelMode ?? true);
  const [theme, setTheme] = useState<WebsiteTheme>(cfg.theme);
  const [customPrimaryHex, setCustomPrimaryHex] = useState(
    normalizeHexColor(cfg.customPrimaryHex, '#167c73')
  );
  const [customAccentHex, setCustomAccentHex] = useState(
    normalizeHexColor(cfg.customAccentHex, '#0f4c5c')
  );
  const [heroBannerStyle, setHeroBannerStyle] = useState<
    'CAMPUS' | 'LAB' | 'SCHOOL' | 'ACADEMY'
  >(cfg.heroBannerStyle);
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
  const [copiedUrl, setCopiedUrl] = useState(false);

  const previewConfig = useMemo(
    () => ({
      ...cfg,
      layoutTemplate,
      siteSlug: sanitizeSiteSlug(siteSlug, activeTenant.shortCode),
      urlMode,
      customDomain: sanitizeHostname(customDomain) || undefined,
      erpCustomDomain: sanitizeHostname(erpCustomDomain) || undefined,
      whiteLabelMode,
      theme,
      customPrimaryHex: normalizeHexColor(customPrimaryHex, '#167c73'),
      customAccentHex: normalizeHexColor(customAccentHex, '#0f4c5c'),
      heroBannerStyle,
    }),
    [
      cfg,
      layoutTemplate,
      siteSlug,
      urlMode,
      customDomain,
      erpCustomDomain,
      whiteLabelMode,
      theme,
      customPrimaryHex,
      customAccentHex,
      heroBannerStyle,
      activeTenant.shortCode,
    ]
  );

  const liveAddress = useMemo(
    () => resolvePublicSiteUrl(previewConfig, activeTenant),
    [previewConfig, activeTenant]
  );

  const livePalette = useMemo(() => resolveWebsitePalette(previewConfig), [previewConfig]);

  const cmsCssVars = useMemo(() => {
    const presetRules = WEBSITE_COLOR_PRESETS.map(
      (p) => `.cms-preset-${p.id} { background-color: ${p.primary}; }`
    ).join('\n');
    const swatchRules = INSTITUTION_BRAND_SWATCHES.map(
      (hex, i) => `.cms-swatch-${i} { background-color: ${hex}; }`
    ).join('\n');
    return `
      .classturn-website-cms {
        --cms-primary: ${livePalette.primary};
        --cms-primary-ink: ${livePalette.primaryInk};
        --cms-soft: ${livePalette.softSurface};
        --cms-border: ${livePalette.softBorder};
        --cms-dark: ${livePalette.darkSurface};
      }
      ${presetRules}
      ${swatchRules}
    `;
  }, [livePalette]);

  const handleSelectTemplate = (tpl: WebsiteLayoutTemplate) => {
    setLayoutTemplate(tpl);
    const meta = WEBSITE_LAYOUT_TEMPLATES.find((t) => t.id === tpl);
    if (meta) {
      setHeroBannerStyle(meta.defaultBanner);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(liveAddress.displayUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const buildPayload = () => {
    const safeSlug = sanitizeSiteSlug(siteSlug, activeTenant.shortCode);
    setSiteSlug(safeSlug);
    return {
      layoutTemplate,
      siteSlug: safeSlug,
      urlMode,
      customDomain: sanitizeHostname(customDomain) || undefined,
      erpCustomDomain: sanitizeHostname(erpCustomDomain) || undefined,
      whiteLabelMode,
      theme,
      customPrimaryHex: normalizeHexColor(customPrimaryHex, '#167c73'),
      customAccentHex: normalizeHexColor(customAccentHex, '#0f4c5c'),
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
    };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateWebsiteConfig(buildPayload());
  };

  const handleSaveAndPreview = () => {
    updateWebsiteConfig(buildPayload());
    setPublicSiteMode(true);
  };

  return (
    <section className="classturn-website-cms space-y-6">
      <style>{cmsCssVars}</style>

      {/* Live Free Short Address & Preview Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {liveAddress.mode === 'CUSTOM_DOMAIN'
                ? '100% White-Label Institutional Domain (AICTE / NBA / NAAC Ready)'
                : 'Institute-First Free Address (Zero Extra Domain Cost)'}
            </span>
          </div>
          <p className="text-sm font-medium text-slate-900 break-all">
            Website Address:{' '}
            <span className="font-mono font-semibold text-[#167c73]">
              {liveAddress.displayUrl}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {liveAddress.mode === 'CUSTOM_DOMAIN'
              ? `100% white-label on the institution's own domain (no ERP brand in URL) · ERP Portal: https://${liveAddress.erpPortalHost}`
              : `Institute name appears first on ${PLATFORM_PRIMARY_HOST} at zero extra domain cost. Connect the college's own .edu.in / .ac.in domain below for 100% white-label AICTE / NBA / NAAC hosting.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedUrl ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedUrl ? 'Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={handleSaveAndPreview}
            className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Preview Live Website
          </button>
        </div>
      </div>

      {/* CMS Form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-7"
      >
        {/* 1. Distinct Layout Templates */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Website Layout Template</h2>
              <p className="text-xs text-slate-500">
                Choose the page structure tailored to your institution.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WEBSITE_LAYOUT_TEMPLATES.map((tpl) => {
              const selected = layoutTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`flex flex-col items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-[#167c73] bg-[#edf7f6]/60'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <TemplateWireframePreview template={tpl.id} />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900">{tpl.label}</div>
                    <div className="text-[11px] font-medium text-[#167c73]">{tpl.audience}</div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{tpl.summary}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Institution Brand Colors (Presets + Custom Color Pickers) */}
        <div className="space-y-4 border-t border-slate-200 pt-6">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Institution Brand Colors</h2>
              <p className="text-xs text-slate-500">
                Pick a preset palette or enter your institution&apos;s exact primary and accent brand colors.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {WEBSITE_COLOR_PRESETS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTheme(opt.id);
                  setCustomPrimaryHex(opt.primary);
                  setCustomAccentHex(opt.accent);
                }}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  theme === opt.id
                    ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`h-3.5 w-3.5 rounded-full shrink-0 border border-black/10 cms-preset-${opt.id}`}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setTheme('CUSTOM')}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                theme === 'CUSTOM'
                  ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="h-3.5 w-3.5 rounded-full shrink-0 border border-black/10 bg-[var(--cms-primary)]" />
              <span className="truncate">Custom Brand</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-[#f8fafc] p-4 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-4 space-y-1.5">
              <label htmlFor="cms-primary-hex" className="block text-xs font-medium text-slate-700">
                Primary Brand Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Primary Brand Color Picker"
                  type="color"
                  value={normalizeHexColor(customPrimaryHex, '#167c73')}
                  onChange={(e) => {
                    setCustomPrimaryHex(e.target.value);
                    setTheme('CUSTOM');
                  }}
                  className="h-9 w-11 cursor-pointer rounded-md border border-slate-300 bg-white p-0.5"
                />
                <input
                  id="cms-primary-hex"
                  type="text"
                  value={customPrimaryHex}
                  onChange={(e) => {
                    setCustomPrimaryHex(e.target.value);
                    setTheme('CUSTOM');
                  }}
                  placeholder="#167c73"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <label htmlFor="cms-accent-hex" className="block text-xs font-medium text-slate-700">
                Secondary Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Secondary Accent Color Picker"
                  type="color"
                  value={normalizeHexColor(customAccentHex, '#0f4c5c')}
                  onChange={(e) => {
                    setCustomAccentHex(e.target.value);
                    setTheme('CUSTOM');
                  }}
                  className="h-9 w-11 cursor-pointer rounded-md border border-slate-300 bg-white p-0.5"
                />
                <input
                  id="cms-accent-hex"
                  type="text"
                  value={customAccentHex}
                  onChange={(e) => {
                    setCustomAccentHex(e.target.value);
                    setTheme('CUSTOM');
                  }}
                  placeholder="#0f4c5c"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Live Brand Preview</span>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-[var(--cms-primary)] px-3 py-2 text-xs font-semibold text-[var(--cms-primary-ink)] whitespace-nowrap">
                  Primary CTA
                </span>
                <span className="rounded-lg border border-[var(--cms-border)] bg-[var(--cms-soft)] px-3 py-2 text-xs font-medium text-[var(--cms-primary)] whitespace-nowrap">
                  Soft Surface
                </span>
                <span className="rounded-lg bg-[var(--cms-dark)] px-3 py-2 text-xs font-medium text-white whitespace-nowrap">
                  Footer
                </span>
              </div>
            </div>

            <div className="lg:col-span-12 flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-medium text-slate-500">Quick Swatches:</span>
              {INSTITUTION_BRAND_SWATCHES.map((swatch, idx) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Apply brand color ${swatch}`}
                  onClick={() => {
                    setCustomPrimaryHex(swatch);
                    setTheme('CUSTOM');
                  }}
                  className={`h-6 w-6 rounded-full border border-black/15 hover:scale-105 cms-swatch-${idx}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 3. Professional Website Address (AICTE / NBA / NAAC Ready · Zero Extra Domain Cost) */}
        <div className="space-y-4 border-t border-slate-200 pt-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Official Website Domain &amp; White-Label Address
            </h2>
            <p className="text-xs text-slate-500">
              Never uses subfolder URLs. Choose 100% white-label hosting on the college&apos;s own
              .edu.in / .ac.in domain (ideal for AICTE, NBA, and NAAC), or use the free
              institute-name-first subdomain included with your ERP.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              {
                mode: 'CUSTOM_DOMAIN' as WebsiteUrlMode,
                title: 'Institution Own Domain (100% White-Label · Recommended)',
                example: sanitizeHostname(customDomain) || 'www.yourcollege.edu.in',
                note: 'Zero ERP brand in URL · Accepted by AICTE, NBA, NAAC & UGC · Zero extra domain cost to you.',
              },
              {
                mode: 'SUBDOMAIN' as WebsiteUrlMode,
                title: 'Free Included Subdomain (Institute Name First)',
                example: `${sanitizeSiteSlug(siteSlug, activeTenant.shortCode)}.${PLATFORM_PRIMARY_HOST}`,
                note: 'Instant live address putting the institute name first · Included free until custom domain is linked.',
              },
            ].map((item) => (
              <button
                key={item.mode}
                type="button"
                onClick={() => setUrlMode(item.mode)}
                className={`rounded-xl border p-4 text-left ${
                  urlMode === item.mode
                    ? 'border-[#167c73] bg-[#edf7f6]/60'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                <div className="mt-1 font-mono text-xs font-semibold text-[#167c73] truncate">
                  https://{item.example}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 leading-relaxed">{item.note}</p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="cms-custom-domain" className="block text-xs font-medium text-slate-700">
                Official Institution Domain
              </label>
              <input
                id="cms-custom-domain"
                type="text"
                value={customDomain}
                onChange={(e) => {
                  setCustomDomain(e.target.value);
                  if (e.target.value.trim()) setUrlMode('CUSTOM_DOMAIN');
                }}
                placeholder="www.yourcollege.edu.in"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                College&apos;s own .edu.in, .ac.in, .org, or .com domain.
              </p>
            </div>

            <div>
              <label htmlFor="cms-erp-domain" className="block text-xs font-medium text-slate-700">
                White-Label ERP Login Domain
              </label>
              <input
                id="cms-erp-domain"
                type="text"
                value={erpCustomDomain}
                onChange={(e) => setErpCustomDomain(e.target.value)}
                placeholder="erp.yourcollege.edu.in"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Optional dedicated login URL for staff &amp; students.
              </p>
            </div>

            <div>
              <label htmlFor="cms-site-slug" className="block text-xs font-medium text-slate-700">
                Free Subdomain Prefix
              </label>
              <input
                id="cms-site-slug"
                type="text"
                value={siteSlug}
                onChange={(e) => setSiteSlug(e.target.value)}
                placeholder="aec"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Maps to{' '}
                <span className="font-mono">
                  {sanitizeSiteSlug(siteSlug, activeTenant.shortCode)}.{PLATFORM_PRIMARY_HOST}
                </span>
              </p>
            </div>

            <div>
              <label htmlFor="cms-hero-style" className="block text-xs font-medium text-slate-700">
                Hero Banner Photo
              </label>
              <select
                id="cms-hero-style"
                value={heroBannerStyle}
                onChange={(e) =>
                  setHeroBannerStyle(e.target.value as 'CAMPUS' | 'LAB' | 'SCHOOL' | 'ACADEMY')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="CAMPUS">College Architectural Courtyard</option>
                <option value="SCHOOL">K-12 Sunlit School Campus</option>
                <option value="ACADEMY">Coaching Mentorship &amp; Seminar Hall</option>
                <option value="LAB">Innovation and Engineering Lab</option>
              </select>
            </div>
          </div>

          {/* 2-Minute White-Label DNS Guide */}
          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900">
                Zero-Cost White-Label DNS Setup (ERNET / GoDaddy / Cloudflare / BigRock)
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={whiteLabelMode}
                  onChange={(e) => setWhiteLabelMode(e.target.checked)}
                  className="rounded border-slate-300 text-[#167c73]"
                />
                100% White-Label (Hide ERP vendor branding on public site)
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-4 font-medium">Type</th>
                    <th className="py-1.5 pr-4 font-medium">Host / Name</th>
                    <th className="py-1.5 pr-4 font-medium">Points To (Target)</th>
                    <th className="py-1.5 font-medium">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 font-mono text-[11px] text-slate-800">
                  <tr>
                    <td className="py-1.5 pr-4 font-semibold">CNAME</td>
                    <td className="py-1.5 pr-4">www</td>
                    <td className="py-1.5 pr-4 text-[#167c73]">{PLATFORM_CNAME_TARGET}</td>
                    <td className="py-1.5 font-sans text-slate-600">
                      Official public website ({sanitizeHostname(customDomain) || 'www.yourcollege.edu.in'})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-semibold">CNAME</td>
                    <td className="py-1.5 pr-4">erp</td>
                    <td className="py-1.5 pr-4 text-[#167c73]">{PLATFORM_CNAME_TARGET}</td>
                    <td className="py-1.5 font-sans text-slate-600">
                      Staff, Faculty &amp; Student login ({liveAddress.erpPortalHost})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 4. Copy & Contact */}
        <div className="space-y-4 border-t border-slate-200 pt-6">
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
            Show Placements / Results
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
