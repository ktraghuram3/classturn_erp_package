import {
  BusLog,
  EmployeeLeave,
  ErpState,
  ExamSchedule,
  FeePayment,
  GateVisitor,
  HostelGatePass,
  PaymentMode,
  ReceiptProof,
  StoreInventoryItem,
  StudentFeeDue,
  TransportRoute,
  UserRoleName,
} from '../types/erp';
import { isValidUtr } from './erpEngine';

export interface GuardResult {
  allowed: boolean;
  code?: string;
  reason?: string;
  severity?: 'FRAUD' | 'POLICY' | 'VALIDATION';
}

const OK: GuardResult = { allowed: true };

/**
 * 1. Fee Payment Anti-Fraud Guard
 * Blocks negative/zero payments, invalid UPI UTRs, reused/duplicate UTRs, and overpayments.
 */
export function validateFeePaymentGuard(
  state: Pick<ErpState, 'feeDues' | 'feePayments'>,
  input: {
    dueId: string;
    amountPaid: number;
    paymentMode: PaymentMode;
    referenceId?: string;
    proofAttachment?: ReceiptProof;
    requireProof?: boolean;
  }
): GuardResult {
  const due = state.feeDues.find((d) => d.id === input.dueId);
  if (!due) {
    return { allowed: false, code: 'DUE_NOT_FOUND', reason: 'Fee due record not found.', severity: 'VALIDATION' };
  }
  if (!Number.isFinite(input.amountPaid) || input.amountPaid <= 0) {
    return {
      allowed: false,
      code: 'INVALID_AMOUNT',
      reason: 'Payment amount must be greater than zero.',
      severity: 'FRAUD',
    };
  }
  const netPayable = Math.max(0, due.amountDue - due.concessionAmount + due.fineAmount);
  const remaining = Math.max(0, netPayable - due.amountPaid);
  if (remaining <= 0) {
    return {
      allowed: false,
      code: 'ALREADY_PAID',
      reason: 'This fee due is already fully settled.',
      severity: 'POLICY',
    };
  }
  if (input.amountPaid > remaining) {
    return {
      allowed: false,
      code: 'OVERPAYMENT_BLOCKED',
      reason: `Payment (${input.amountPaid}) exceeds remaining fee balance (${remaining}).`,
      severity: 'FRAUD',
    };
  }
  const trimmedRef = (input.referenceId ?? '').trim();
  if (input.paymentMode === 'UPI') {
    if (!trimmedRef || !isValidUtr(trimmedRef) || !/^\d{12}$/.test(trimmedRef)) {
      return {
        allowed: false,
        code: 'INVALID_UPI_UTR',
        reason: 'UPI payment requires a valid 12-digit numeric UTR reference.',
        severity: 'FRAUD',
      };
    }
  }
  if (
    input.requireProof &&
    (input.paymentMode === 'UPI' || input.paymentMode === 'BANK_TRANSFER' || input.paymentMode === 'CHEQUE' || input.paymentMode === 'DD') &&
    (!input.proofAttachment || !input.proofAttachment.dataUrl)
  ) {
    return {
      allowed: false,
      code: 'MISSING_PAYMENT_PROOF',
      reason: `${input.paymentMode} payment requires attaching a receipt screenshot or bank slip photo.`,
      severity: 'POLICY',
    };
  }
  if (trimmedRef.length >= 6) {
    const duplicate = state.feePayments.find(
      (p) => !p.isReverted && (p.referenceId ?? '').trim().toLowerCase() === trimmedRef.toLowerCase()
    );
    if (duplicate) {
      return {
        allowed: false,
        code: 'DUPLICATE_REFERENCE_UTR',
        reason: `Payment reference "${trimmedRef}" was already used on receipt ${duplicate.receiptNo}.`,
        severity: 'FRAUD',
      };
    }
  }
  return OK;
}

/**
 * 2. Fee Concession / Scholarship Guard
 * Prevents negative concessions or concessions exceeding total fee amount.
 */
export function validateFeeConcessionGuard(due: StudentFeeDue | undefined, concessionAmount: number): GuardResult {
  if (!due) {
    return { allowed: false, code: 'DUE_NOT_FOUND', reason: 'Fee due not found.', severity: 'VALIDATION' };
  }
  if (!Number.isFinite(concessionAmount) || concessionAmount < 0) {
    return {
      allowed: false,
      code: 'NEGATIVE_CONCESSION',
      reason: 'Concession amount cannot be negative.',
      severity: 'FRAUD',
    };
  }
  if (concessionAmount > due.amountDue) {
    return {
      allowed: false,
      code: 'CONCESSION_EXCEEDS_FEE',
      reason: `Concession (${concessionAmount}) cannot exceed fee due (${due.amountDue}).`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 3. Fee Refund Guard
 * Prevents negative refunds or refunding more than the student has actually paid.
 */
export function validateFeeRefundGuard(due: StudentFeeDue | undefined, refundAmount: number): GuardResult {
  if (!due) {
    return { allowed: false, code: 'DUE_NOT_FOUND', reason: 'Fee due not found.', severity: 'VALIDATION' };
  }
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    return {
      allowed: false,
      code: 'INVALID_REFUND_AMOUNT',
      reason: 'Refund amount must be greater than zero.',
      severity: 'FRAUD',
    };
  }
  if (refundAmount > due.amountPaid) {
    return {
      allowed: false,
      code: 'REFUND_EXCEEDS_PAID',
      reason: `Cannot refund ${refundAmount} because student has only paid ${due.amountPaid}.`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 4. Bus Fuel & Repair Anti-Fraud Guard
 * Catches fake petrol charges, inflated per-liter fuel rates, impossible tank fills,
 * odometer rollbacks, duplicate same-day fuel claims, and unapproved high bus repairs.
 */
export function validateBusLogGuard(
  state: Pick<ErpState, 'busLogs' | 'activeRole'>,
  input: Omit<BusLog, 'id'>,
  options?: { requireProof?: boolean }
): GuardResult {
  if (!Number.isFinite(input.cost) || input.cost < 0) {
    return {
      allowed: false,
      code: 'NEGATIVE_BUS_COST',
      reason: 'Bus fuel or repair cost cannot be negative.',
      severity: 'FRAUD',
    };
  }
  if (options?.requireProof && input.cost > 0 && (!input.proofAttachment || !input.proofAttachment.dataUrl)) {
    return {
      allowed: false,
      code: 'MISSING_BILL_PROOF',
      reason: 'Fuel pump receipt or service garage bill photo is mandatory before submitting a bus expense.',
      severity: 'POLICY',
    };
  }
  if (input.liters !== undefined && (!Number.isFinite(input.liters) || input.liters < 0)) {
    return {
      allowed: false,
      code: 'NEGATIVE_FUEL_LITERS',
      reason: 'Fuel liters cannot be negative.',
      severity: 'FRAUD',
    };
  }

  const routeLogs = state.busLogs.filter((b) => b.routeId === input.routeId);
  const maxPrevOdo = routeLogs.reduce((mx, b) => Math.max(mx, b.odometerKm || 0), 0);

  if (input.odometerKm !== undefined && maxPrevOdo > 0 && input.odometerKm < maxPrevOdo) {
    return {
      allowed: false,
      code: 'ODOMETER_ROLLBACK',
      reason: `Odometer reading (${input.odometerKm} km) is lower than previous log (${maxPrevOdo} km). Possible tampering.`,
      severity: 'FRAUD',
    };
  }

  if (input.kind === 'FUEL') {
    const liters = input.liters ?? 0;
    if (liters <= 0 || input.cost <= 0) {
      return {
        allowed: false,
        code: 'INVALID_FUEL_ENTRY',
        reason: 'Fuel entry requires both positive liters and positive cost.',
        severity: 'VALIDATION',
      };
    }
    if (liters > 180) {
      return {
        allowed: false,
        code: 'IMPOSSIBLE_FUEL_TANK_FILL',
        reason: `Fuel quantity (${liters} L) exceeds campus bus tank limit (180 L). Flagged as false petrol bill.`,
        severity: 'FRAUD',
      };
    }
    const ratePerLiter = input.cost / liters;
    if (ratePerLiter > 160 || ratePerLiter < 45) {
      return {
        allowed: false,
        code: 'INFLATED_FUEL_RATE',
        reason: `Fuel rate (${ratePerLiter.toFixed(0)}/L) is outside allowed range (45–160/L). Flagged as inflated petrol claim.`,
        severity: 'FRAUD',
      };
    }
    const duplicateFuel = routeLogs.find(
      (b) => b.kind === 'FUEL' && b.date === input.date && Math.abs(b.cost - input.cost) < 1
    );
    if (duplicateFuel) {
      return {
        allowed: false,
        code: 'DUPLICATE_FUEL_BILL',
        reason: `Duplicate fuel bill of ${input.cost} already logged on ${input.date} for this bus.`,
        severity: 'FRAUD',
      };
    }
    if (maxPrevOdo > 0 && input.odometerKm && liters > 40) {
      const kmDriven = input.odometerKm - maxPrevOdo;
      if (kmDriven < 80) {
        return {
          allowed: false,
          code: 'ABNORMAL_FUEL_MILEAGE',
          reason: `Claimed ${liters} L for only ${kmDriven} km driven (< 2 km/L). Flagged for transport audit.`,
          severity: 'FRAUD',
        };
      }
    }
  }

  if (input.kind === 'SERVICE') {
    const isTopApprover = state.activeRole === 'Principal' || state.activeRole === 'Super Admin';
    if (input.cost > 15000 && !isTopApprover) {
      return {
        allowed: false,
        code: 'UNAPPROVED_HIGH_BUS_REPAIR',
        reason: `Bus service/repair bill (${input.cost}) exceeds driver/transport limit (15,000) and requires Principal or Admin approval.`,
        severity: 'FRAUD',
      };
    }
  }

  return OK;
}

/**
 * 5. Maintenance Repair Bill Guard
 * Prevents negative bills, missing invoice proof, or unapproved inflated spare-part charges.
 */
export function validateRepairCostGuard(
  repairCost: number | undefined,
  activeRole: UserRoleName,
  options?: { proofAttachment?: ReceiptProof; requireProof?: boolean }
): GuardResult {
  if (repairCost === undefined) return OK;
  if (!Number.isFinite(repairCost) || repairCost < 0) {
    return {
      allowed: false,
      code: 'NEGATIVE_REPAIR_COST',
      reason: 'Repair bill amount cannot be negative.',
      severity: 'FRAUD',
    };
  }
  if (options?.requireProof && repairCost > 0 && (!options.proofAttachment || !options.proofAttachment.dataUrl)) {
    return {
      allowed: false,
      code: 'MISSING_REPAIR_INVOICE_PROOF',
      reason: 'Closing a paid repair ticket requires attaching the spare-parts / vendor bill photo.',
      severity: 'POLICY',
    };
  }
  const canApproveHighBill =
    activeRole === 'Principal' || activeRole === 'Super Admin' || activeRole === 'Accounts';
  if (repairCost > 20000 && !canApproveHighBill) {
    return {
      allowed: false,
      code: 'INFLATED_REPAIR_BILL',
      reason: `Repair bill (${repairCost}) exceeds technician self-approval cap (20,000). Requires Principal/Accounts sign-off.`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 6. Exam Marks Integrity Guard
 * Blocks negative marks or marks above maximum paper marks.
 */
export function validateExamMarkGuard(
  schedule: ExamSchedule | undefined,
  marksObtained: number,
  isAbsent: boolean
): GuardResult {
  if (!schedule) {
    return { allowed: false, code: 'SCHEDULE_NOT_FOUND', reason: 'Exam paper not found.', severity: 'VALIDATION' };
  }
  if (isAbsent) return OK;
  if (!Number.isFinite(marksObtained) || marksObtained < 0 || marksObtained > schedule.maxMarks) {
    return {
      allowed: false,
      code: 'OUT_OF_BOUNDS_MARKS',
      reason: `Marks (${marksObtained}) must be between 0 and ${schedule.maxMarks}.`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 7. Leave Self-Approval Guard
 * Stops an employee/HOD from approving their own leave application.
 */
export function validateLeaveApprovalGuard(
  leave: EmployeeLeave | undefined,
  activeEmployeeId: string | null,
  activeRole: UserRoleName
): GuardResult {
  if (!leave) {
    return { allowed: false, code: 'LEAVE_NOT_FOUND', reason: 'Leave record not found.', severity: 'VALIDATION' };
  }
  if (
    activeEmployeeId &&
    leave.employeeId === activeEmployeeId &&
    activeRole !== 'Super Admin'
  ) {
    return {
      allowed: false,
      code: 'SELF_LEAVE_APPROVAL_BLOCKED',
      reason: 'Staff cannot approve their own leave request. Escalate to Principal or HR.',
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 8. Hostel Gate Pass Transition Guard
 * Blocks students or lax guards from marking an unapproved pass as OUT.
 */
export function validateHostelGatePassTransitionGuard(
  pass: HostelGatePass | undefined,
  nextStatus: HostelGatePass['status']
): GuardResult {
  if (!pass) {
    return { allowed: false, code: 'PASS_NOT_FOUND', reason: 'Gate pass not found.', severity: 'VALIDATION' };
  }
  if (nextStatus === 'OUT' && pass.status !== 'APPROVED') {
    return {
      allowed: false,
      code: 'UNAPPROVED_HOSTEL_EXIT',
      reason: `Cannot mark student OUT because pass ${pass.passNo} is currently ${pass.status} (Warden approval required first).`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 9. Bus Seat Capacity Guard
 * Prevents overloading a campus bus beyond licensed seating capacity.
 */
export function validateBusSeatCapacityGuard(
  route: TransportRoute | undefined,
  studentId: string
): GuardResult {
  if (!route) {
    return { allowed: false, code: 'ROUTE_NOT_FOUND', reason: 'Bus route not found.', severity: 'VALIDATION' };
  }
  const riders = route.riderStudentIds ?? [];
  if (!riders.includes(studentId) && route.assignedSeats >= route.capacity) {
    return {
      allowed: false,
      code: 'BUS_CAPACITY_EXCEEDED',
      reason: `Bus ${route.vehicleNo} is full (${route.assignedSeats}/${route.capacity} seats). Overloading blocked.`,
      severity: 'POLICY',
    };
  }
  return OK;
}

/**
 * 10. Gate Visitor Security Guard
 * Stops security guards from letting unknown visitors onto campus without ID proof.
 */
export function validateVisitorCheckInGuard(
  input: Omit<GateVisitor, 'id' | 'checkInAt' | 'checkOutAt'>
): GuardResult {
  if (!input.visitorName.trim() || input.visitorName.trim().length < 2) {
    return {
      allowed: false,
      code: 'MISSING_VISITOR_NAME',
      reason: 'Visitor full name is required at main gate.',
      severity: 'VALIDATION',
    };
  }
  if (!input.idProofNo || input.idProofNo.trim().length < 4) {
    return {
      allowed: false,
      code: 'MISSING_VISITOR_ID_PROOF',
      reason: 'Valid government/company ID proof number is mandatory before issuing a gate pass.',
      severity: 'FRAUD',
    };
  }
  if (!input.purpose || input.purpose.trim().length < 3) {
    return {
      allowed: false,
      code: 'MISSING_VISITOR_PURPOSE',
      reason: 'Visit purpose and host name must be recorded.',
      severity: 'POLICY',
    };
  }
  return OK;
}

/**
 * 11. Library Borrowing Guard
 * Prevents book hoarding (> 3 active books per student) and blocks new issues when overdue books exist.
 */
export function validateLibraryIssueGuard(
  state: Pick<ErpState, 'libraryBooks'>,
  bookId: string,
  studentId?: string,
  todayIso = new Date().toISOString().slice(0, 10)
): GuardResult {
  const book = state.libraryBooks.find((b) => b.id === bookId);
  if (!book) {
    return { allowed: false, code: 'BOOK_NOT_FOUND', reason: 'Book not found.', severity: 'VALIDATION' };
  }
  if (book.status === 'ISSUED') return OK; // Returning a book is always allowed
  if (!studentId) return OK;

  const activeForStudent = state.libraryBooks.filter(
    (b) => b.status === 'ISSUED' && b.issuedToStudentId === studentId
  );
  if (activeForStudent.length >= 3) {
    return {
      allowed: false,
      code: 'LIBRARY_BORROW_LIMIT',
      reason: 'Student already holds 3 active library books (maximum limit reached).',
      severity: 'POLICY',
    };
  }
  const hasOverdue = activeForStudent.some((b) => b.dueDate && b.dueDate < todayIso);
  if (hasOverdue) {
    return {
      allowed: false,
      code: 'LIBRARY_OVERDUE_BLOCK',
      reason: 'Student has an overdue library book. Return overdue items before borrowing more.',
      severity: 'POLICY',
    };
  }
  return OK;
}

/**
 * 12. Stores Inventory Guard
 * Blocks negative stock issues (prevents phantom stock issuance / inventory shrinkage).
 */
export function validateStoreIssueGuard(
  item: StoreInventoryItem | undefined,
  delta: number
): GuardResult {
  if (!item) {
    return { allowed: false, code: 'ITEM_NOT_FOUND', reason: 'Store item not found.', severity: 'VALIDATION' };
  }
  if (delta < 0 && item.quantityInStock + delta < 0) {
    return {
      allowed: false,
      code: 'NEGATIVE_STOCK_BLOCKED',
      reason: `Cannot issue ${Math.abs(delta)} units of "${item.name}" when only ${item.quantityInStock} are in stock.`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 13. Purchase Order Anti-Fraud Guard
 * Blocks fake/unregistered vendors, non-positive totals, and unapproved high-value POs.
 */
export function validatePurchaseOrderGuard(
  state: Pick<ErpState, 'vendors' | 'activeRole'>,
  vendorName: string,
  totalAmount: number
): GuardResult {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return {
      allowed: false,
      code: 'INVALID_PO_AMOUNT',
      reason: 'Purchase Order total must be greater than zero.',
      severity: 'FRAUD',
    };
  }
  const registered = state.vendors.some(
    (v) => v.name.trim().toLowerCase() === vendorName.trim().toLowerCase()
  );
  if (!registered) {
    return {
      allowed: false,
      code: 'UNREGISTERED_VENDOR_PO',
      reason: `Vendor "${vendorName}" is not in the approved Vendor Register. Fake vendor PO blocked.`,
      severity: 'FRAUD',
    };
  }
  const canApproveHighPo =
    state.activeRole === 'Principal' || state.activeRole === 'Super Admin';
  if (totalAmount > 100000 && !canApproveHighPo) {
    return {
      allowed: false,
      code: 'UNAPPROVED_HIGH_VALUE_PO',
      reason: `PO amount (${totalAmount}) exceeds 1,00,000 limit and requires Principal or Super Admin approval.`,
      severity: 'FRAUD',
    };
  }
  return OK;
}

/**
 * 14. No-Dues Clearance Guard
 * Prevents issuing TC / clearing No-Dues while library books or student-share fees remain unpaid.
 */
export function validateNoDuesGuard(
  state: Pick<ErpState, 'libraryBooks' | 'feeDues' | 'scholarships'>,
  studentId: string
): GuardResult {
  const unreturnedBooks = state.libraryBooks.filter(
    (b) => b.status === 'ISSUED' && b.issuedToStudentId === studentId
  );
  if (unreturnedBooks.length > 0) {
    return {
      allowed: false,
      code: 'UNRETURNED_LIBRARY_BOOKS',
      reason: `Student still holds ${unreturnedBooks.length} unreturned library book(s). Cannot clear No-Dues.`,
      severity: 'POLICY',
    };
  }
  const sponsorPending = (state.scholarships ?? [])
    .filter((s) => s.studentId === studentId && s.status !== 'DISBURSED' && s.status !== 'REJECTED')
    .reduce((sum, s) => sum + s.amount, 0);
  const rawBalance = state.feeDues
    .filter((d) => d.studentId === studentId)
    .reduce(
      (sum, d) =>
        sum + Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount - d.amountPaid),
      0
    );
  const studentShareDue = Math.max(0, rawBalance - sponsorPending);
  if (studentShareDue > 0) {
    return {
      allowed: false,
      code: 'UNPAID_STUDENT_FEES',
      reason: `Student still owes ${studentShareDue} (student share). Clear dues before No-Dues sign-off.`,
      severity: 'POLICY',
    };
  }
  return OK;
}

export interface BankStatementRow {
  date: string;
  utr: string;
  amount: number;
  narration: string;
}

export interface BankReconciliationResult {
  matchedPaymentIds: string[];
  mismatchedPaymentIds: string[];
  unmatchedStatementRows: BankStatementRow[];
  parsedRowsCount: number;
}

/**
 * Parses a college bank statement CSV (Date,UTR,Amount,Narration) and matches manual
 * UPI / Bank Transfer fee payments against real bank credits to catch fake 12-digit UTRs.
 */
export function reconcileBankStatementCsv(
  feePayments: FeePayment[],
  csvText: string
): BankReconciliationResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const startIdx = lines.length > 0 && /utr|ref|amount|date/i.test(lines[0]) ? 1 : 0;

  const bankRows: BankStatementRow[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const [date, utr, amountRaw, narration] = cols;
    const amount = Number(String(amountRaw ?? '').replace(/[^\d.-]/g, ''));
    if (utr && Number.isFinite(amount) && amount > 0) {
      bankRows.push({
        date: date || new Date().toISOString().slice(0, 10),
        utr: utr.trim(),
        amount,
        narration: narration || 'Bank credit',
      });
    }
  }

  const matchedPaymentIds: string[] = [];
  const mismatchedPaymentIds: string[] = [];
  const unmatchedStatementRows: BankStatementRow[] = [];
  const activeDigitalPayments = feePayments.filter(
    (p) => !p.isReverted && (p.paymentMode === 'UPI' || p.paymentMode === 'BANK_TRANSFER')
  );

  for (const row of bankRows) {
    const hit = activeDigitalPayments.find(
      (p) => (p.referenceId ?? '').trim().toLowerCase() === row.utr.toLowerCase()
    );
    if (!hit) {
      unmatchedStatementRows.push(row);
    } else if (Math.abs(hit.amountPaid - row.amount) < 1) {
      matchedPaymentIds.push(hit.id);
    } else {
      mismatchedPaymentIds.push(hit.id);
    }
  }

  return {
    matchedPaymentIds,
    mismatchedPaymentIds,
    unmatchedStatementRows,
    parsedRowsCount: bankRows.length,
  };
}
