import test from 'node:test';
import assert from 'node:assert/strict';
import { runVirtualCampusWorldSimulation } from './virtualCampusWorld';
import {
  validateBusLogGuard,
  validateFeePaymentGuard,
  validateStoreIssueGuard,
  validateVisitorCheckInGuard,
} from './antiFraudGuards';

test('Virtual Campus World starts from 100% blank Day-1 college with 1,200+ unique humans and catches all misuse in HARDENED mode', () => {
  const report = runVirtualCampusWorldSimulation('HARDENED');

  // Day-1 blank start verified
  assert.equal(report.blankStartVerified.initialEmployees, 0);
  assert.equal(report.blankStartVerified.initialStudents, 0);
  assert.equal(report.blankStartVerified.initialFeeDues, 0);
  assert.equal(report.blankStartVerified.initialRooms, 0);

  // Full real college population (69 staff + 560 students + 560 parents + guests)
  assert.ok(report.summary.totalHumans >= 1200, `Expected >= 1200 humans, got ${report.summary.totalHumans}`);
  assert.equal(report.summary.employeeCount, 69);
  assert.equal(report.summary.studentCount, 560);
  assert.equal(report.summary.parentCount, 560);
  assert.equal(
    report.summary.uniqueAvatarsCount,
    report.summary.totalHumans,
    'Every single human in the virtual world must have their own unique avatar'
  );

  // Zero crashes, zero fraud loopholes, all misuse attempts caught!
  assert.equal(report.summary.crashes, 0, 'Expected 0 crashes');
  assert.equal(report.summary.fraudLoopholes, 0, `Expected 0 fraud loopholes in HARDENED mode, got ${report.summary.fraudLoopholes}`);
  assert.ok(report.summary.misuseAttempts >= 45, `Expected >= 45 misuse attempts, got ${report.summary.misuseAttempts}`);
  assert.equal(report.summary.caughtAndBlocked, report.summary.misuseAttempts);
  assert.ok(report.summary.virtualMoneySettled > 10000000, 'Expected full campus virtual fee + payroll volume');
  assert.ok(report.summary.fraudMoneyBlocked > 300000, 'Expected fake petrol, repair, PO & UTR claims blocked');
  assert.ok(report.summary.virtualMessagesSent >= 40, 'Expected virtual SMS/WhatsApp/Email messages delivered');
});

test('BASELINE_BEFORE_FIX mode exposes the exact real fraud loopholes that our anti-fraud hardening closed', () => {
  const baseline = runVirtualCampusWorldSimulation('BASELINE_BEFORE_FIX');
  assert.ok(
    baseline.summary.fraudLoopholes >= 20,
    `Expected >= 20 exposed loopholes in baseline mode, got ${baseline.summary.fraudLoopholes}`
  );
  assert.ok(
    baseline.summary.fraudMoneyLost > 300000,
    `Expected significant fraud money lost in baseline mode, got ${baseline.summary.fraudMoneyLost}`
  );
});

test('antiFraudGuards blocks fake petrol bills, duplicate UPI UTRs, negative stock, and blank visitor IDs', () => {
  const busFakeFuel = validateBusLogGuard(
    {
      activeRole: 'Transport',
      busLogs: [
        {
          id: 'bl-1',
          routeId: 'tr-1',
          date: '2026-12-20',
          kind: 'FUEL',
          liters: 60,
          cost: 5700,
          odometerKm: 50000,
          notes: 'Normal refill',
        },
      ],
    },
    {
      routeId: 'tr-1',
      date: '2026-12-21',
      kind: 'FUEL',
      liters: 250,
      cost: 24000,
      odometerKm: 50120,
      notes: 'Fake tank fill',
    }
  );
  assert.equal(busFakeFuel.allowed, false);
  assert.equal(busFakeFuel.code, 'IMPOSSIBLE_FUEL_TANK_FILL');

  const dupUtr = validateFeePaymentGuard(
    {
      feeDues: [
        {
          id: 'due-1',
          studentId: 'stu-1',
          feeStructureId: 'fs-1',
          categoryName: 'Tuition',
          amountDue: 40000,
          amountPaid: 0,
          concessionAmount: 0,
          fineAmount: 0,
          dueDate: '2027-01-15',
          status: 'PENDING',
        },
      ],
      feePayments: [
        {
          id: 'pay-1',
          studentFeeDueId: 'due-other',
          studentId: 'stu-2',
          receiptNo: 'RCT-1001',
          amountPaid: 20000,
          paymentMode: 'UPI',
          referenceId: '626140100001',
          paidAt: '2026-12-20T10:00:00Z',
          isReverted: false,
        },
      ],
    },
    {
      dueId: 'due-1',
      amountPaid: 20000,
      paymentMode: 'UPI',
      referenceId: '626140100001',
    }
  );
  assert.equal(dupUtr.allowed, false);
  assert.equal(dupUtr.code, 'DUPLICATE_REFERENCE_UTR');

  const negStock = validateStoreIssueGuard(
    {
      id: 'st-1',
      itemCode: 'LAB-01',
      name: 'Resistor Pack',
      category: 'Lab Consumables',
      quantityInStock: 5,
      reorderLevel: 10,
      unitPrice: 120,
      status: 'ACTIVE',
    },
    -12
  );
  assert.equal(negStock.allowed, false);
  assert.equal(negStock.code, 'NEGATIVE_STOCK_BLOCKED');

  const blankVis = validateVisitorCheckInGuard({
    visitorName: 'Stranger',
    phone: '+91 90000 00000',
    purpose: 'Hostel visit',
    hostEmployeeId: 'emp-1',
    idProofNo: '',
    vehicleNo: '',
  });
  assert.equal(blankVis.allowed, false);
  assert.equal(blankVis.code, 'MISSING_VISITOR_ID_PROOF');
});
