import {
  InstituteType,
  Tenant,
  WebsiteConfig,
  WebsiteLayoutTemplate,
  WebsiteTheme,
  WebsiteUrlMode,
} from '../types/erp';

export interface WebsitePaletteTokens {
  primary: string;
  primaryHover: string;
  primaryInk: string;
  accent: string;
  accentInk: string;
  softSurface: string;
  softBorder: string;
  darkSurface: string;
}

export interface ResolvedPublicSiteUrl {
  slug: string;
  baseDomain: string;
  mode: WebsiteUrlMode;
  displayHost: string;
  displayUrl: string;
  erpPortalHost: string;
  dnsCnameTarget: string;
  isWhiteLabel: boolean;
  isRegulatoryCompliant: boolean;
  shareableLiveUrl: string;
  zeroExtraDomainCost: boolean;
}

export const PLATFORM_PRIMARY_HOST = 'classturn.com';
export const PLATFORM_CNAME_TARGET = 'sites.classturn.com';

export const WEBSITE_LAYOUT_TEMPLATES: Array<{
  id: WebsiteLayoutTemplate;
  label: string;
  audience: string;
  summary: string;
  defaultBanner: WebsiteConfig['heroBannerStyle'];
}> = [
  {
    id: 'MODERN_COLLEGE',
    label: 'Modern College',
    audience: 'Engineering, Degree, Polytechnic',
    summary: 'Split architectural hero, clean program cards, faculty directory, and placements.',
    defaultBanner: 'CAMPUS',
  },
  {
    id: 'K12_SCHOOL',
    label: 'K-12 School',
    audience: 'Primary, High School, International',
    summary: 'Parent-first layout highlighting admissions dates, calendar, safety cells, and teachers.',
    defaultBanner: 'SCHOOL',
  },
  {
    id: 'CLASSIC_UNIVERSITY',
    label: 'Classic University',
    audience: 'Universities, Autonomous Colleges',
    summary: 'Formal editorial banner with institutional seal, serif headings, and governance focus.',
    defaultBanner: 'CAMPUS',
  },
  {
    id: 'COACHING_ACADEMY',
    label: 'Coaching Academy',
    audience: 'Test Prep, Skill & Career Institutes',
    summary: 'Conversion-focused hero with embedded counseling enquiry, active batches, and results.',
    defaultBanner: 'ACADEMY',
  },
];

export const WEBSITE_COLOR_PRESETS: Array<{
  id: Exclude<WebsiteTheme, 'CUSTOM'>;
  label: string;
  primary: string;
  accent: string;
}> = [
  { id: 'CLASSIC_TEAL', label: 'Classic Teal', primary: '#167c73', accent: '#0f4c5c' },
  { id: 'ROYAL_NAVY', label: 'Royal Navy', primary: '#1e3a8a', accent: '#1d4ed8' },
  { id: 'SLATE_ACADEMIC', label: 'Slate Academic', primary: '#334155', accent: '#0f766e' },
  { id: 'WARM_HERITAGE', label: 'Warm Heritage', primary: '#9a3412', accent: '#b45309' },
];

export const INSTITUTION_BRAND_SWATCHES = [
  '#167c73',
  '#1e3a8a',
  '#0f766e',
  '#7c2d12',
  '#1d4ed8',
  '#4338ca',
  '#065f46',
  '#9f1239',
  '#334155',
  '#b45309',
];

export function normalizeHexColor(input: string | undefined, fallback: string): string {
  const raw = (input ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback.toLowerCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeHexColor(hex, '#167c73').slice(1);
  return {
    r: parseInt(safe.slice(0, 2), 16),
    g: parseInt(safe.slice(2, 4), 16),
    b: parseInt(safe.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(baseHex: string, mixWithHex: string, weight: number): string {
  const a = hexToRgb(baseHex);
  const b = hexToRgb(mixWithHex);
  const w = Math.max(0, Math.min(1, weight));
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

/** WCAG 2.1 relative luminance check to guarantee legible button/header ink on custom brand colors. */
export function getAccessibleInkOnHex(hex: string): '#ffffff' | '#0f172a' {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.42 ? '#0f172a' : '#ffffff';
}

export function resolveWebsitePalette(config: WebsiteConfig): WebsitePaletteTokens {
  let primary = '#167c73';
  let accent = '#0f4c5c';

  if (config.theme === 'CUSTOM') {
    primary = normalizeHexColor(config.customPrimaryHex, '#167c73');
    accent = normalizeHexColor(config.customAccentHex, mixHex(primary, '#0f172a', 0.25));
  } else {
    const preset =
      WEBSITE_COLOR_PRESETS.find((p) => p.id === config.theme) ?? WEBSITE_COLOR_PRESETS[0];
    primary = preset.primary;
    accent = preset.accent;
  }

  return {
    primary,
    primaryHover: mixHex(primary, '#000000', 0.16),
    primaryInk: getAccessibleInkOnHex(primary),
    accent,
    accentInk: getAccessibleInkOnHex(accent),
    softSurface: mixHex(primary, '#ffffff', 0.91),
    softBorder: mixHex(primary, '#ffffff', 0.72),
    darkSurface: mixHex(primary, '#090d14', 0.78),
  };
}

export function getDefaultTemplateForInstituteType(
  instituteType?: InstituteType
): WebsiteLayoutTemplate {
  switch (instituteType) {
    case 'SCHOOL':
      return 'K12_SCHOOL';
    case 'UNIVERSITY':
      return 'CLASSIC_UNIVERSITY';
    case 'TRAINING':
      return 'COACHING_ACADEMY';
    default:
      return 'MODERN_COLLEGE';
  }
}

export function resolveLayoutTemplate(
  config: WebsiteConfig,
  tenant?: Tenant
): WebsiteLayoutTemplate {
  if (config.layoutTemplate) return config.layoutTemplate;
  return getDefaultTemplateForInstituteType(tenant?.instituteType);
}

export function sanitizeSiteSlug(raw: string | undefined, fallback = 'campus'): string {
  const cleaned = (raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  const fallbackClean = fallback
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '')
    .slice(0, 12);
  return fallbackClean.length >= 2 ? fallbackClean : 'campus';
}

export function sanitizeHostname(raw: string | undefined): string {
  return (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/[^a-z0-9.-]/g, '')
    .replace(/^\.+|\.+$/g, '');
}

/**
 * Resolves a professional institutional hostname suitable for AICTE, NBA, NAAC, and UGC portals:
 * 1) CUSTOM_DOMAIN: 100% white-label institution-owned domain (e.g. www.apexcollege.edu.in) — zero ERP brand in URL, ₹0 cost to platform.
 * 2) SUBDOMAIN: Institute-name-first hostname (e.g. aec.classturn.com) — never uses a subfolder path like classturn.com/aec.
 */
export function resolvePublicSiteUrl(
  config: WebsiteConfig,
  tenant: Tenant,
  runtimeOrigin?: string
): ResolvedPublicSiteUrl {
  const slug = sanitizeSiteSlug(config.siteSlug || tenant.shortCode, tenant.shortCode || 'campus');
  const baseDomain = sanitizeHostname(config.baseDomain) || PLATFORM_PRIMARY_HOST;
  const cleanCustomDomain = sanitizeHostname(config.customDomain);
  const cleanErpDomain = sanitizeHostname(config.erpCustomDomain);

  const useCustom =
    Boolean(cleanCustomDomain) &&
    (config.urlMode === 'CUSTOM_DOMAIN' || config.urlMode === undefined);

  const origin =
    runtimeOrigin ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const shareableLiveUrl = origin
    ? `${origin}/?site=${encodeURIComponent(slug)}`
    : `https://${useCustom ? cleanCustomDomain : `${slug}.${baseDomain}`}`;

  if (useCustom && cleanCustomDomain) {
    const bareRoot = cleanCustomDomain.replace(/^www\./, '');
    return {
      slug,
      baseDomain,
      mode: 'CUSTOM_DOMAIN',
      displayHost: cleanCustomDomain,
      displayUrl: `https://${cleanCustomDomain}`,
      erpPortalHost: cleanErpDomain || `erp.${bareRoot}`,
      dnsCnameTarget: PLATFORM_CNAME_TARGET,
      isWhiteLabel: config.whiteLabelMode ?? true,
      isRegulatoryCompliant: true,
      shareableLiveUrl,
      zeroExtraDomainCost: true,
    };
  }

  // Default free hostname: Institute Name FIRST (<slug>.<baseDomain>) — never a /path URL
  const host = `${slug}.${baseDomain}`;
  return {
    slug,
    baseDomain,
    mode: 'SUBDOMAIN',
    displayHost: host,
    displayUrl: `https://${host}`,
    erpPortalHost: cleanErpDomain || host,
    dnsCnameTarget: PLATFORM_CNAME_TARGET,
    isWhiteLabel: false,
    isRegulatoryCompliant: true,
    shareableLiveUrl,
    zeroExtraDomainCost: true,
  };
}
