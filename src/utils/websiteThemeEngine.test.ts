import assert from 'node:assert/strict';
import test from 'node:test';
import { Tenant, WebsiteConfig } from '../types/erp';
import {
  getAccessibleInkOnHex,
  getDefaultTemplateForInstituteType,
  normalizeHexColor,
  resolveLayoutTemplate,
  resolvePublicSiteUrl,
  resolveWebsitePalette,
  sanitizeHostname,
  sanitizeSiteSlug,
} from './websiteThemeEngine';

const BASE_TENANT: Tenant = {
  id: 'tenant-aec',
  name: 'Apex Engineering College',
  shortCode: 'AEC',
  subdomain: 'aec.classturn.com',
  academicYear: '2026-27',
  city: 'Hyderabad',
  affiliation: 'AICTE · NAAC',
  accentHex: '#167c73',
  instituteType: 'ENGINEERING',
  regionCode: 'IN',
  currencyCode: 'INR',
  gradingScale: 'GPA_10',
  locale: 'en-IN',
  isActive: true,
};

const BASE_WEBSITE: WebsiteConfig = {
  published: true,
  theme: 'CLASSIC_TEAL',
  tagline: 'Excellence in engineering education.',
  aboutText: 'Institutional profile.',
  contactEmail: 'info@apex.edu',
  contactPhone: '+91 40 2300 1122',
  address: 'Hyderabad',
  admissionsOpen: true,
  showPlacements: true,
  showFeeSummary: true,
  showPublicTenders: false,
  heroBannerStyle: 'CAMPUS',
};

test('resolvePublicSiteUrl always puts institute name first (never slash path) and supports 100% white-label .edu.in domains', () => {
  // Free included hostname puts institute slug FIRST
  const sub = resolvePublicSiteUrl(BASE_WEBSITE, BASE_TENANT, 'https://erp.example.app');
  assert.equal(sub.mode, 'SUBDOMAIN');
  assert.equal(sub.slug, 'aec');
  assert.equal(sub.displayHost, 'aec.classturn.com');
  assert.equal(sub.displayUrl, 'https://aec.classturn.com');
  assert.equal(sub.displayHost.includes('/'), false);
  assert.equal(sub.zeroExtraDomainCost, true);

  // Official AICTE/NBA/NAAC white-label custom domain (zero platform name in URL)
  const custom = resolvePublicSiteUrl(
    {
      ...BASE_WEBSITE,
      urlMode: 'CUSTOM_DOMAIN',
      customDomain: 'https://www.apexcollege.edu.in/',
    },
    BASE_TENANT
  );
  assert.equal(custom.mode, 'CUSTOM_DOMAIN');
  assert.equal(custom.displayHost, 'www.apexcollege.edu.in');
  assert.equal(custom.displayUrl, 'https://www.apexcollege.edu.in');
  assert.equal(custom.erpPortalHost, 'erp.apexcollege.edu.in');
  assert.equal(custom.isWhiteLabel, true);
  assert.equal(custom.isRegulatoryCompliant, true);
  assert.equal(custom.zeroExtraDomainCost, true);

  // Supports optional shorter base domain later without code changes
  const shortBase = resolvePublicSiteUrl(
    { ...BASE_WEBSITE, urlMode: 'SUBDOMAIN', siteSlug: 'apex', baseDomain: 'ctedu.in' },
    BASE_TENANT
  );
  assert.equal(shortBase.displayHost, 'apex.ctedu.in');
  assert.equal(sanitizeHostname('HTTPS://WWW.SVPEI.EDU.IN/about'), 'www.svpei.edu.in');
});

test('resolveWebsitePalette supports preset themes and WCAG-safe custom institution brand colors', () => {
  const preset = resolveWebsitePalette({ ...BASE_WEBSITE, theme: 'ROYAL_NAVY' });
  assert.equal(preset.primary, '#1e3a8a');
  assert.equal(preset.primaryInk, '#ffffff');

  const darkCustom = resolveWebsitePalette({
    ...BASE_WEBSITE,
    theme: 'CUSTOM',
    customPrimaryHex: '#6b21a8',
    customAccentHex: '#f59e0b',
  });
  assert.equal(darkCustom.primary, '#6b21a8');
  assert.equal(darkCustom.primaryInk, '#ffffff');
  assert.equal(darkCustom.accent, '#f59e0b');
  assert.equal(darkCustom.accentInk, '#0f172a');

  assert.equal(getAccessibleInkOnHex('#fde047'), '#0f172a');
  assert.equal(normalizeHexColor('#abc', '#167c73'), '#aabbcc');
  assert.equal(normalizeHexColor('invalid', '#167c73'), '#167c73');
});

test('layout template defaults smartly by institute type and honors explicit overrides', () => {
  assert.equal(getDefaultTemplateForInstituteType('SCHOOL'), 'K12_SCHOOL');
  assert.equal(getDefaultTemplateForInstituteType('UNIVERSITY'), 'CLASSIC_UNIVERSITY');
  assert.equal(getDefaultTemplateForInstituteType('TRAINING'), 'COACHING_ACADEMY');
  assert.equal(getDefaultTemplateForInstituteType('ENGINEERING'), 'MODERN_COLLEGE');

  assert.equal(
    resolveLayoutTemplate(BASE_WEBSITE, { ...BASE_TENANT, instituteType: 'SCHOOL' }),
    'K12_SCHOOL'
  );
  assert.equal(
    resolveLayoutTemplate(
      { ...BASE_WEBSITE, layoutTemplate: 'COACHING_ACADEMY' },
      { ...BASE_TENANT, instituteType: 'SCHOOL' }
    ),
    'COACHING_ACADEMY'
  );
  assert.equal(sanitizeSiteSlug('  My College 2026! '), 'my-college-2026');
});
