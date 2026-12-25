import {
  AccreditationFramework,
  CurrencyCode,
  FeePayment,
  GradingScale,
  LedgerExpense,
  RegionCode,
  Tenant,
} from '../types/erp';
import { generateCsv } from './erpEngine';

export interface RegionProfile {
  regionCode: RegionCode;
  countryName: string;
  currencyCode: CurrencyCode;
  currencySymbol: string;
  locale: string;
  callingCode: string;
  gradingScale: GradingScale;
  gradingLabel: string;
  accreditationFramework: AccreditationFramework;
  accreditationLabel: string;
  accreditationShort: string;
  studentIdLabel: string;
  paymentRailLabel: string;
  supportsUpiQr: boolean;
  accountingPrimaryLabel: string;
  defaultAffiliation: string;
  defaultGrantStep: number;
}

export const REGION_PROFILES: Record<RegionCode, RegionProfile> = {
  IN: {
    regionCode: 'IN',
    countryName: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    locale: 'en-IN',
    callingCode: '91',
    gradingScale: 'GPA_10',
    gradingLabel: '10-Point CBCS (O–F)',
    accreditationFramework: 'NBA_NAAC',
    accreditationLabel: 'NBA / NAAC OBE Matrix',
    accreditationShort: 'NBA / NAAC',
    studentIdLabel: 'APAAR / National ID',
    paymentRailLabel: 'Direct UPI QR (0% MDR)',
    supportsUpiQr: true,
    accountingPrimaryLabel: 'Tally XML / Global GL CSV',
    defaultAffiliation: 'AICTE · NBA / NAAC Accredited',
    defaultGrantStep: 5000,
  },
  US: {
    regionCode: 'US',
    countryName: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    locale: 'en-US',
    callingCode: '1',
    gradingScale: 'GPA_4',
    gradingLabel: '4.0 GPA Scale (A–F)',
    accreditationFramework: 'ABET',
    accreditationLabel: 'ABET Outcomes Matrix',
    accreditationShort: 'ABET / Regional',
    studentIdLabel: 'NCES / National ID',
    paymentRailLabel: 'ACH / Wire / Zelle Direct (0% Fee)',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'QuickBooks / Xero GL CSV',
    defaultAffiliation: 'ABET Accredited · Higher Learning Commission',
    defaultGrantStep: 500,
  },
  UK: {
    regionCode: 'UK',
    countryName: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    locale: 'en-GB',
    callingCode: '44',
    gradingScale: 'UK_HONOURS',
    gradingLabel: 'UK Honours (1st / 2:1 / 2:2)',
    accreditationFramework: 'QAA',
    accreditationLabel: 'QAA Learning Outcomes',
    accreditationShort: 'QAA / OfS',
    studentIdLabel: 'ULN / HESA ID',
    paymentRailLabel: 'Faster Payments / BACS Direct',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'Xero / Sage GL CSV',
    defaultAffiliation: 'QAA Quality Assured · OfS Registered',
    defaultGrantStep: 500,
  },
  EU: {
    regionCode: 'EU',
    countryName: 'European Union',
    currencyCode: 'EUR',
    currencySymbol: '€',
    locale: 'en-IE',
    callingCode: '49',
    gradingScale: 'ECTS',
    gradingLabel: 'ECTS Bologna Scale (A–F)',
    accreditationFramework: 'BOLOGNA_ECTS',
    accreditationLabel: 'Bologna / ECTS Outcomes',
    accreditationShort: 'ECTS / EQAR',
    studentIdLabel: 'European Student ID',
    paymentRailLabel: 'SEPA Instant Bank Transfer',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'SAP / Universal GL CSV',
    defaultAffiliation: 'Bologna Process · EQAR Aligned',
    defaultGrantStep: 500,
  },
  AE: {
    regionCode: 'AE',
    countryName: 'United Arab Emirates',
    currencyCode: 'AED',
    currencySymbol: 'AED ',
    locale: 'en-AE',
    callingCode: '971',
    gradingScale: 'GPA_4',
    gradingLabel: '4.0 GPA Scale (A–F)',
    accreditationFramework: 'ABET',
    accreditationLabel: 'CAA / ABET OBE Matrix',
    accreditationShort: 'CAA / ABET',
    studentIdLabel: 'Emirates Student ID',
    paymentRailLabel: 'Direct Bank / IBAN Transfer',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'Zoho Books / Tally / GL CSV',
    defaultAffiliation: 'MOE CAA Licensed · ABET Aligned',
    defaultGrantStep: 1000,
  },
  SG: {
    regionCode: 'SG',
    countryName: 'Singapore',
    currencyCode: 'SGD',
    currencySymbol: 'S$',
    locale: 'en-SG',
    callingCode: '65',
    gradingScale: 'GPA_4',
    gradingLabel: '4.0 / 5.0 GPA Scale',
    accreditationFramework: 'ISO_21001',
    accreditationLabel: 'EduTrust / ISO 21001 OBE',
    accreditationShort: 'EduTrust / ISO',
    studentIdLabel: 'FIN / Student Pass ID',
    paymentRailLabel: 'PayNow / GIRO Direct Transfer',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'Xero / QuickBooks GL CSV',
    defaultAffiliation: 'EduTrust Certified · ISO 21001',
    defaultGrantStep: 500,
  },
  AU: {
    regionCode: 'AU',
    countryName: 'Australia',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    locale: 'en-AU',
    callingCode: '61',
    gradingScale: 'GPA_4',
    gradingLabel: 'Australian GPA / HD–F',
    accreditationFramework: 'TEQSA',
    accreditationLabel: 'TEQSA Outcomes Matrix',
    accreditationShort: 'TEQSA / AQF',
    studentIdLabel: 'USI / National Student ID',
    paymentRailLabel: 'PayID / BPAY Direct Transfer',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'Xero / MYOB GL CSV',
    defaultAffiliation: 'TEQSA Registered · AQF Compliant',
    defaultGrantStep: 500,
  },
  GLOBAL: {
    regionCode: 'GLOBAL',
    countryName: 'International',
    currencyCode: 'USD',
    currencySymbol: '$',
    locale: 'en-US',
    callingCode: '1',
    gradingScale: 'GPA_4',
    gradingLabel: '4.0 International GPA',
    accreditationFramework: 'ISO_21001',
    accreditationLabel: 'ISO 21001 / OBE Matrix',
    accreditationShort: 'ISO 21001 OBE',
    studentIdLabel: 'National Student ID',
    paymentRailLabel: 'Direct Bank / Wire Transfer',
    supportsUpiQr: false,
    accountingPrimaryLabel: 'Universal GL CSV (QuickBooks/Xero)',
    defaultAffiliation: 'ISO 21001 Certified · Global Higher Ed',
    defaultGrantStep: 500,
  },
};

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  INR: { symbol: '₹', locale: 'en-IN', label: 'INR (₹) — Indian Rupee' },
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($) — US Dollar' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£) — British Pound' },
  EUR: { symbol: '€', locale: 'en-IE', label: 'EUR (€) — Euro' },
  AED: { symbol: 'AED ', locale: 'en-AE', label: 'AED — UAE Dirham' },
  SGD: { symbol: 'S$', locale: 'en-SG', label: 'SGD (S$) — Singapore Dollar' },
  AUD: { symbol: 'A$', locale: 'en-AU', label: 'AUD (A$) — Australian Dollar' },
};

export const ACCREDITATION_LABELS: Record<
  AccreditationFramework,
  { full: string; short: string }
> = {
  NBA_NAAC: { full: 'NBA / NAAC OBE Matrix', short: 'NBA / NAAC' },
  ABET: { full: 'ABET Outcomes Matrix', short: 'ABET' },
  QAA: { full: 'QAA Learning Outcomes', short: 'QAA' },
  BOLOGNA_ECTS: { full: 'Bologna / ECTS Outcomes', short: 'ECTS / EQAR' },
  TEQSA: { full: 'TEQSA Outcomes Matrix', short: 'TEQSA' },
  ISO_21001: { full: 'ISO 21001 / OBE Matrix', short: 'ISO 21001' },
};

export function getTenantRegionProfile(tenant?: Partial<Tenant> | null): RegionProfile {
  const regionCode: RegionCode = tenant?.regionCode ?? 'IN';
  const base = REGION_PROFILES[regionCode] ?? REGION_PROFILES.IN;
  const currencyCode: CurrencyCode = tenant?.currencyCode ?? base.currencyCode;
  const currMeta = CURRENCY_META[currencyCode] ?? CURRENCY_META.USD;
  const framework: AccreditationFramework =
    tenant?.accreditationFramework ?? base.accreditationFramework;
  const accMeta = ACCREDITATION_LABELS[framework] ?? ACCREDITATION_LABELS.ISO_21001;

  return {
    ...base,
    countryName: tenant?.countryName ?? base.countryName,
    currencyCode,
    currencySymbol: currMeta.symbol,
    locale: tenant?.locale ?? currMeta.locale,
    callingCode: tenant?.callingCode ?? base.callingCode,
    gradingScale: tenant?.gradingScale ?? base.gradingScale,
    accreditationFramework: framework,
    accreditationLabel: accMeta.full,
    accreditationShort: accMeta.short,
    studentIdLabel: tenant?.studentIdLabel ?? base.studentIdLabel,
    supportsUpiQr: regionCode === 'IN' || currencyCode === 'INR',
  };
}

export function formatCurrencyAmount(
  amount: number,
  currencyCode: CurrencyCode = 'INR',
  locale?: string
): string {
  const meta = CURRENCY_META[currencyCode] ?? CURRENCY_META.USD;
  const safeVal = Math.round(Number.isFinite(amount) ? amount : 0);
  const formattedNumber = safeVal.toLocaleString(locale ?? meta.locale);
  return `${meta.symbol}${formattedNumber}`;
}

export function formatTenantCurrency(amount: number, tenant?: Partial<Tenant> | null): string {
  const profile = getTenantRegionProfile(tenant);
  return formatCurrencyAmount(amount, profile.currencyCode, profile.locale);
}

export interface GlobalGradeResult {
  percentage: number;
  grade: string;
  gradePoint: number;
  maxGradePoint: number;
  passed: boolean;
}

/**
 * Computes letter grade & grade point across global grading systems:
 * - GPA_10: 10-point CBCS (India / South Asia)
 * - GPA_4: 4.0 US / International GPA
 * - UK_HONOURS: UK First / 2:1 / 2:2 / Third
 * - ECTS: European Bologna Process A–F
 */
export function calculateGlobalGrade(
  marksObtained: number,
  maxMarks: number,
  passMarks: number,
  isAbsent = false,
  scale: GradingScale = 'GPA_10'
): GlobalGradeResult {
  const maxGradePoint = scale === 'GPA_10' ? 10 : scale === 'ECTS' ? 5 : 4;
  if (isAbsent || maxMarks <= 0) {
    return {
      percentage: 0,
      grade: isAbsent ? 'AB' : 'F',
      gradePoint: 0,
      maxGradePoint,
      passed: false,
    };
  }
  const clamped = Math.max(0, Math.min(marksObtained, maxMarks));
  const percentage = Math.round((clamped / maxMarks) * 1000) / 10;
  const passed = clamped >= passMarks;

  if (!passed) {
    return { percentage, grade: 'F', gradePoint: 0, maxGradePoint, passed: false };
  }

  if (scale === 'GPA_4') {
    if (percentage >= 93) return { percentage, grade: 'A', gradePoint: 4.0, maxGradePoint, passed: true };
    if (percentage >= 90) return { percentage, grade: 'A-', gradePoint: 3.7, maxGradePoint, passed: true };
    if (percentage >= 87) return { percentage, grade: 'B+', gradePoint: 3.3, maxGradePoint, passed: true };
    if (percentage >= 83) return { percentage, grade: 'B', gradePoint: 3.0, maxGradePoint, passed: true };
    if (percentage >= 80) return { percentage, grade: 'B-', gradePoint: 2.7, maxGradePoint, passed: true };
    if (percentage >= 75) return { percentage, grade: 'C+', gradePoint: 2.3, maxGradePoint, passed: true };
    if (percentage >= 70) return { percentage, grade: 'C', gradePoint: 2.0, maxGradePoint, passed: true };
    return { percentage, grade: 'D', gradePoint: 1.0, maxGradePoint, passed: true };
  }

  if (scale === 'UK_HONOURS') {
    if (percentage >= 70) return { percentage, grade: '1st', gradePoint: 4.0, maxGradePoint, passed: true };
    if (percentage >= 60) return { percentage, grade: '2:1', gradePoint: 3.5, maxGradePoint, passed: true };
    if (percentage >= 50) return { percentage, grade: '2:2', gradePoint: 3.0, maxGradePoint, passed: true };
    return { percentage, grade: '3rd', gradePoint: 2.0, maxGradePoint, passed: true };
  }

  if (scale === 'ECTS') {
    if (percentage >= 90) return { percentage, grade: 'A', gradePoint: 5.0, maxGradePoint, passed: true };
    if (percentage >= 80) return { percentage, grade: 'B', gradePoint: 4.0, maxGradePoint, passed: true };
    if (percentage >= 70) return { percentage, grade: 'C', gradePoint: 3.0, maxGradePoint, passed: true };
    if (percentage >= 60) return { percentage, grade: 'D', gradePoint: 2.0, maxGradePoint, passed: true };
    return { percentage, grade: 'E', gradePoint: 1.0, maxGradePoint, passed: true };
  }

  // Default: GPA_10
  if (percentage >= 90) return { percentage, grade: 'O', gradePoint: 10, maxGradePoint, passed: true };
  if (percentage >= 80) return { percentage, grade: 'A+', gradePoint: 9, maxGradePoint, passed: true };
  if (percentage >= 70) return { percentage, grade: 'A', gradePoint: 8, maxGradePoint, passed: true };
  if (percentage >= 60) return { percentage, grade: 'B+', gradePoint: 7, maxGradePoint, passed: true };
  if (percentage >= 50) return { percentage, grade: 'B', gradePoint: 6, maxGradePoint, passed: true };
  return { percentage, grade: 'C', gradePoint: 5, maxGradePoint, passed: true };
}

/**
 * Generates a universal General Ledger CSV compatible with QuickBooks, Xero, SAP, Zoho Books, and Wave.
 */
export function generateUniversalGlCsv(
  payments: FeePayment[],
  expenses: LedgerExpense[],
  instituteName: string,
  currencyCode: CurrencyCode
): string {
  const headers = [
    'Date',
    'Voucher / Receipt No',
    'Entry Type',
    'Account / Category',
    'Entity / Counterparty',
    'Payment Mode',
    'Currency',
    'Debit',
    'Credit',
    'Reference / Narration',
  ];

  const rows: Array<Array<string | number>> = [];

  payments
    .filter((p) => !p.isReverted)
    .forEach((p) => {
      rows.push([
        p.paidAt.slice(0, 10),
        p.receiptNo,
        'RECEIPT',
        'Tuition / Academic Fee Income',
        instituteName,
        p.paymentMode,
        currencyCode,
        '',
        p.amountPaid.toFixed(2),
        p.referenceId ?? p.receiptNo,
      ]);
    });

  expenses.forEach((e) => {
    rows.push([
      e.expenseDate,
      e.voucherNo,
      'PAYMENT',
      e.category,
      e.vendorName,
      'BANK_TRANSFER',
      currencyCode,
      e.amount.toFixed(2),
      '',
      `${e.category} — ${e.vendorName}`,
    ]);
  });

  return generateCsv(headers, rows);
}
