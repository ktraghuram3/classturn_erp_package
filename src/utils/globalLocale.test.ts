import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGlobalGrade,
  formatCurrencyAmount,
  formatTenantCurrency,
  generateUniversalGlCsv,
  getTenantRegionProfile,
} from './globalLocale';
import { buildWhatsAppUrl } from './erpEngine';

test('formatCurrencyAmount and getTenantRegionProfile format India and global currencies accurately', () => {
  assert.equal(formatCurrencyAmount(18375000, 'INR'), '₹1,83,75,000');
  assert.equal(formatCurrencyAmount(245000, 'USD'), '$245,000');
  assert.equal(formatCurrencyAmount(190500, 'GBP'), '£190,500');
  assert.equal(formatCurrencyAmount(890000, 'AED'), 'AED 890,000');

  const usProfile = getTenantRegionProfile({ regionCode: 'US', currencyCode: 'USD' });
  assert.equal(usProfile.supportsUpiQr, false);
  assert.equal(usProfile.accreditationShort, 'ABET');
  assert.equal(usProfile.callingCode, '1');
  assert.equal(formatTenantCurrency(12500, { regionCode: 'UK', currencyCode: 'GBP' }), '£12,500');

  // Legacy tenant with no regionCode safely defaults to India
  const legacyProfile = getTenantRegionProfile({ shortCode: 'SVPEI' });
  assert.equal(legacyProfile.regionCode, 'IN');
  assert.equal(legacyProfile.supportsUpiQr, true);
});

test('calculateGlobalGrade computes GPA_10, GPA_4, UK_HONOURS, and ECTS scales accurately', () => {
  const inGrade = calculateGlobalGrade(92, 100, 40, false, 'GPA_10');
  assert.equal(inGrade.grade, 'O');
  assert.equal(inGrade.gradePoint, 10);

  const usGrade = calculateGlobalGrade(94, 100, 60, false, 'GPA_4');
  assert.equal(usGrade.grade, 'A');
  assert.equal(usGrade.gradePoint, 4.0);
  assert.equal(usGrade.maxGradePoint, 4);

  const ukGrade = calculateGlobalGrade(65, 100, 40, false, 'UK_HONOURS');
  assert.equal(ukGrade.grade, '2:1');
  assert.equal(ukGrade.gradePoint, 3.5);

  const ectsGrade = calculateGlobalGrade(82, 100, 50, false, 'ECTS');
  assert.equal(ectsGrade.grade, 'B');
  assert.equal(ectsGrade.gradePoint, 4.0);

  const failGrade = calculateGlobalGrade(30, 100, 40, false, 'GPA_4');
  assert.equal(failGrade.passed, false);
  assert.equal(failGrade.grade, 'F');
});

test('generateUniversalGlCsv and international buildWhatsAppUrl work across global regions', () => {
  const csv = generateUniversalGlCsv(
    [
      {
        id: 'p1',
        receiptNo: 'RCT-2026-001',
        studentId: 's1',
        studentFeeDueId: 'd1',
        amountPaid: 4200,
        paymentMode: 'BANK_TRANSFER',
        referenceId: 'WIRE99887766',
        paidAt: '2026-12-24T10:00:00Z',
        isReverted: false,
      },
    ],
    [
      {
        id: 'e1',
        voucherNo: 'VCH-01',
        expenseDate: '2026-12-24',
        category: 'Lab Equipment',
        vendorName: 'Agilent Tech',
        amount: 1500,
        tallyExported: false,
      },
    ],
    'Global Institute of Technology',
    'USD'
  );
  assert.ok(csv.includes('Voucher / Receipt No'));
  assert.ok(csv.includes('USD'));
  assert.ok(csv.includes('4200.00'));
  assert.ok(csv.includes('1500.00'));

  const usWa = buildWhatsAppUrl('617-555-0192', 'Tuition due $4,200', '1');
  assert.ok(usWa.startsWith('https://wa.me/16175550192?text='));
});
