import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSeedState } from '../data/seedData';
import { ReceiptProof } from '../types/erp';
import {
  reconcileBankStatementCsv,
  validateBusLogGuard,
  validateFeePaymentGuard,
  validateNoDuesGuard,
  validatePurchaseOrderGuard,
  validateRepairCostGuard,
} from './antiFraudGuards';
import { buildFullCampusExcelArchive } from './dataContinuity';
import {
  authenticateCampusUser,
  buildActiveCampusAccounts,
  createProductionBlankState,
  getDefaultLandingForRole,
} from './demoAccounts';

const SAMPLE_PROOF: ReceiptProof = {
  fileName: 'receipt_bill.jpg',
  mimeType: 'image/jpeg',
  sizeKb: 24,
  dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
  uploadedAt: '2026-12-26T10:00:00.000Z',
};

test('Fee payment guard enforces receipt proof when requireProof is true', () => {
  const state = createInitialSeedState();
  const pendingDue = state.feeDues.find((d) => d.status !== 'PAID' && d.amountDue > d.amountPaid);
  assert.ok(pendingDue, 'Expected at least one pending fee due in seed state');

  const blocked = validateFeePaymentGuard(state, {
    dueId: pendingDue.id,
    amountPaid: 1000,
    paymentMode: 'UPI',
    referenceId: '435190812441',
    requireProof: true,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, 'MISSING_PAYMENT_PROOF');

  const allowed = validateFeePaymentGuard(state, {
    dueId: pendingDue.id,
    amountPaid: 1000,
    paymentMode: 'UPI',
    referenceId: '435190812441',
    proofAttachment: SAMPLE_PROOF,
    requireProof: true,
  });
  assert.equal(allowed.allowed, true);
});

test('Bus fuel/service guard enforces bill photo proof when requireProof is true', () => {
  const state = createInitialSeedState();
  const route = state.transportRoutes[0];
  assert.ok(route);

  const blocked = validateBusLogGuard(
    state,
    {
      routeId: route.id,
      date: '2026-12-26',
      kind: 'FUEL',
      liters: 45,
      cost: 4275,
      odometerKm: 999999,
      notes: 'HP Pump Diesel Fill',
    },
    { requireProof: true }
  );
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, 'MISSING_BILL_PROOF');

  const allowed = validateBusLogGuard(
    state,
    {
      routeId: route.id,
      date: '2026-12-26',
      kind: 'FUEL',
      liters: 45,
      cost: 4275,
      odometerKm: 999999,
      notes: 'HP Pump Diesel Fill',
      proofAttachment: SAMPLE_PROOF,
    },
    { requireProof: true }
  );
  assert.equal(allowed.allowed, true);
});

test('Repair cost guard enforces vendor invoice photo proof for paid repairs', () => {
  const blocked = validateRepairCostGuard(4500, 'Maintenance', { requireProof: true });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, 'MISSING_REPAIR_INVOICE_PROOF');

  const allowedZero = validateRepairCostGuard(0, 'Maintenance', { requireProof: true });
  assert.equal(allowedZero.allowed, true);

  const allowedWithProof = validateRepairCostGuard(4500, 'Maintenance', {
    requireProof: true,
    proofAttachment: SAMPLE_PROOF,
  });
  assert.equal(allowedWithProof.allowed, true);
});

test('Purchase order guard blocks unregistered vendors and high-value non-admin POs', () => {
  const state = createInitialSeedState();
  const fakeVendor = validatePurchaseOrderGuard(
    { vendors: state.vendors, activeRole: 'Stores' },
    'Phantom Traders Pvt Ltd',
    25000
  );
  assert.equal(fakeVendor.allowed, false);
  assert.equal(fakeVendor.code, 'UNREGISTERED_VENDOR_PO');

  const validVendor = state.vendors[0]?.name;
  assert.ok(validVendor);
  const highPoNonAdmin = validatePurchaseOrderGuard(
    { vendors: state.vendors, activeRole: 'Stores' },
    validVendor,
    180000
  );
  assert.equal(highPoNonAdmin.allowed, false);
  assert.equal(highPoNonAdmin.code, 'UNAPPROVED_HIGH_VALUE_PO');

  const highPoAdmin = validatePurchaseOrderGuard(
    { vendors: state.vendors, activeRole: 'Principal' },
    validVendor,
    180000
  );
  assert.equal(highPoAdmin.allowed, true);
});

test('No-Dues guard blocks clearance for unreturned library books or unpaid student share', () => {
  const state = createInitialSeedState();
  const studentWithBook = state.libraryBooks.find(
    (b) => b.status === 'ISSUED' && b.issuedToStudentId
  )?.issuedToStudentId;
  if (studentWithBook) {
    const res = validateNoDuesGuard(state, studentWithBook);
    assert.equal(res.allowed, false);
    assert.equal(res.code, 'UNRETURNED_LIBRARY_BOOKS');
  }

  const paidStudent = state.students.find((s) => {
    const hasBook = state.libraryBooks.some(
      (b) => b.status === 'ISSUED' && b.issuedToStudentId === s.id
    );
    const hasUnpaid = state.feeDues.some(
      (d) =>
        d.studentId === s.id &&
        d.amountDue - d.concessionAmount + d.fineAmount - d.amountPaid > 0
    );
    return !hasBook && !hasUnpaid;
  });
  if (paidStudent) {
    const ok = validateNoDuesGuard(state, paidStudent.id);
    assert.equal(ok.allowed, true);
  }
});

test('Bank statement CSV UTR matcher accurately detects matched, mismatched, and unmatched rows', () => {
  const samplePayments = [
    {
      id: 'p1',
      studentFeeDueId: 'd1',
      studentId: 's1',
      receiptNo: 'RCT-1',
      amountPaid: 42500,
      paymentMode: 'UPI' as const,
      referenceId: '435190812441',
      paidAt: '2026-12-26T09:00:00Z',
      isReverted: false,
    },
    {
      id: 'p2',
      studentFeeDueId: 'd2',
      studentId: 's2',
      receiptNo: 'RCT-2',
      amountPaid: 30000,
      paymentMode: 'BANK_TRANSFER' as const,
      referenceId: 'NEFT88991122',
      paidAt: '2026-12-26T09:30:00Z',
      isReverted: false,
    },
  ];
  const csv = [
    'Date,UTR,Amount,Narration',
    '2026-12-26,435190812441,42500,UPI CREDIT FEE',
    '2026-12-26,NEFT88991122,25000,SHORT CREDIT',
    '2026-12-26,999988887777,15000,UNKNOWN SENDER',
  ].join('\n');

  const res = reconcileBankStatementCsv(samplePayments, csv);
  assert.equal(res.parsedRowsCount, 3);
  assert.deepEqual(res.matchedPaymentIds, ['p1']);
  assert.deepEqual(res.mismatchedPaymentIds, ['p2']);
  assert.equal(res.unmatchedStatementRows.length, 1);
  assert.equal(res.unmatchedStatementRows[0].utr, '999988887777');
});

test('ExcelJS full campus master archive generates a valid XLSX ZIP package', async () => {
  const state = createInitialSeedState();
  const archive = await buildFullCampusExcelArchive(state, state.tenants[0]);
  assert.ok(archive.filename.endsWith('.xlsx'));
  assert.ok(archive.bytes.length > 1000);
  // Standard ZIP header PK\x03\x04
  assert.equal(archive.bytes[0], 0x50);
  assert.equal(archive.bytes[1], 0x4b);
});

test('getDefaultLandingForRole routes every role to its dedicated person-specific workspace', () => {
  assert.deepEqual(getDefaultLandingForRole('Student'), {
    nav: 'DASHBOARD',
    subTab: null,
    workspaceLabel: 'Student Portal',
  });
  assert.deepEqual(getDefaultLandingForRole('Parent'), {
    nav: 'DASHBOARD',
    subTab: null,
    workspaceLabel: 'Parent Portal',
  });
  assert.deepEqual(getDefaultLandingForRole('Staff'), {
    nav: 'DASHBOARD',
    subTab: null,
    workspaceLabel: 'Staff Self-Service',
  });
  assert.equal(getDefaultLandingForRole('Faculty').nav, 'WING_2');
  assert.equal(getDefaultLandingForRole('Faculty').subTab, 'ATTENDANCE');
  assert.equal(getDefaultLandingForRole('Accounts').nav, 'WING_4');
  assert.equal(getDefaultLandingForRole('Accounts').subTab, 'DUES');
  assert.equal(getDefaultLandingForRole('Exam Cell').nav, 'WING_3');
  assert.equal(getDefaultLandingForRole('Exam Cell').subTab, 'HALL_TICKETS');
  assert.equal(getDefaultLandingForRole('Librarian').nav, 'WING_6');
  assert.equal(getDefaultLandingForRole('Librarian').subTab, 'LIBRARY');
  assert.equal(getDefaultLandingForRole('Warden').subTab, 'HOSTEL');
  assert.equal(getDefaultLandingForRole('Transport').subTab, 'TRANSPORT');
  assert.equal(getDefaultLandingForRole('Security').subTab, 'GATE');
  assert.equal(getDefaultLandingForRole('Stores').subTab, 'STORES');
  assert.equal(getDefaultLandingForRole('Maintenance').subTab, 'REPAIRS');
  assert.equal(getDefaultLandingForRole('Admissions').nav, 'WING_1');
  assert.equal(getDefaultLandingForRole('HR').nav, 'WING_5');
  assert.equal(getDefaultLandingForRole('Placement').nav, 'WING_7');
});

test('authenticateCampusUser supports email, student roll no, employee code, and honors revoked members', () => {
  const state = createInitialSeedState();
  const stu = state.students[0];
  const emp = state.employees[0];

  // Student login by Roll No
  const byRoll = authenticateCampusUser(state, stu.pinOrRollNo, 'demo123');
  assert.equal(byRoll.error, null);
  assert.equal(byRoll.account?.role, 'Student');
  assert.equal(byRoll.account?.linkedStudentId, stu.id);

  // Staff login by Employee Code
  const byEmpCode = authenticateCampusUser(state, emp.employeeCode, 'demo123');
  assert.equal(byEmpCode.error, null);
  assert.equal(byEmpCode.account?.linkedEmployeeId, emp.id);

  // Wrong password rejected
  const badPass = authenticateCampusUser(state, stu.pinOrRollNo, 'wrong999');
  assert.equal(badPass.account, null);
  assert.match(badPass.error ?? '', /incorrect password/i);

  // Delegated member login and deactivation check
  const withMembers = {
    ...state,
    instituteMembers: [
      {
        uid: 'm-active',
        email: 'dean.audit@vits.edu',
        displayName: 'Dr. Audit Dean',
        role: 'Principal' as const,
        isActive: true,
        addedBy: 'admin@vits.edu',
        updatedAt: '2026-12-26T09:00:00.000Z',
      },
      {
        uid: 'm-revoked',
        email: 'former.clerk@vits.edu',
        displayName: 'Former Clerk',
        role: 'Accounts' as const,
        isActive: false,
        addedBy: 'admin@vits.edu',
        updatedAt: '2026-12-26T09:00:00.000Z',
      },
    ],
  };

  const activeMember = authenticateCampusUser(withMembers, 'dean.audit@vits.edu', 'demo123');
  assert.equal(activeMember.error, null);
  assert.equal(activeMember.account?.role, 'Principal');

  const revokedMember = authenticateCampusUser(withMembers, 'former.clerk@vits.edu', 'demo123');
  assert.equal(revokedMember.account, null);
  assert.match(revokedMember.error ?? '', /deactivated/i);
});

test('createProductionBlankState boots with zero demo data and enforces custom member passwords', () => {
  const blank = createProductionBlankState();
  assert.equal(blank.students.length, 0);
  assert.equal(blank.employees.length, 0);
  assert.equal(blank.feeDues.length, 0);
  assert.equal(blank.notices.length, 0);
  assert.equal(blank.auditLogs.length, 0);
  assert.equal(blank.roleLockEnabled, true);
  assert.equal(buildActiveCampusAccounts(blank).length, 0);

  const provisioned = {
    ...blank,
    instituteMembers: [
      {
        uid: 'admin-prod-1',
        email: 'admin@apex.edu',
        displayName: 'Dr. Raghu Ram',
        role: 'Super Admin' as const,
        password: 'CustomPassword!2026',
        isActive: true,
        addedBy: 'self',
        updatedAt: '2026-12-26T10:00:00.000Z',
      },
    ],
  };

  assert.equal(buildActiveCampusAccounts(provisioned).length, 1);

  const ok = authenticateCampusUser(provisioned, 'admin@apex.edu', 'CustomPassword!2026');
  assert.equal(ok.error, null);
  assert.equal(ok.account?.role, 'Super Admin');

  const rejectDemoPass = authenticateCampusUser(provisioned, 'admin@apex.edu', 'demo123');
  assert.equal(rejectDemoPass.account, null);
  assert.match(rejectDemoPass.error ?? '', /incorrect password/i);
});


