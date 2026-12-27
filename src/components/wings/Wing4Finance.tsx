import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Landmark,
  MessageCircle,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { buildParsedCsvText, parseSpreadsheetFile } from '../../utils/bulkSpreadsheetImport';
import { PaymentMode, ReceiptProof } from '../../types/erp';
import { BankReconciliationResult } from '../../utils/antiFraudGuards';
import {
  buildUpiPaymentUri,
  buildWhatsAppUrl,
  generateTallyXml,
  isValidUtr,
} from '../../utils/erpEngine';
import { generateUniversalGlCsv } from '../../utils/globalLocale';
import { triggerFileDownload } from '../../utils/downloads';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { ReceiptProofPicker } from '../ReceiptProofPicker';
import { Wing4GrantsPanel } from './Wing4GrantsPanel';
import { SimulatedOnlinePayModal } from '../SimulatedOnlinePayModal';

type Wing4Tab = 'DUES' | 'GRANTS' | 'RECEIPTS' | 'REFUNDS' | 'EXPENSES' | 'PAYMENT_SETUP';

export const Wing4Finance: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    formatMoney,
    activeStudentId,
    updateUpiConfig,
    updateBankConfig,
    collectFeePayment,
    reconcileBankStatement,
    markPaymentReconciliation,
    applyFeeConcession,
    revertFeePayment,
    issueFeeRefund,
    addLedgerExpense,
    deleteLedgerExpense,
    markAllExpensesTallyExported,
    setPrintableDoc,
  } = useErp();

  const [tab, setTab] = useState<Wing4Tab>('DUES');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PAID'>('ALL');
  const [dueSearch, setDueSearch] = useState('');
  const [dueDept, setDueDept] = useState('ALL');
  const [duePage, setDuePage] = useState(1);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptPage, setReceiptPage] = useState(1);
  const [paymentModes, setPaymentModes] = useState<Record<string, PaymentMode>>({});

  // UPI VPA configuration state
  const [editingUpi, setEditingUpi] = useState(false);
  const [upiVpaDraft, setUpiVpaDraft] = useState(state.upiConfig.vpa);
  const [upiPayeeDraft, setUpiPayeeDraft] = useState(state.upiConfig.payeeName);
  const [upiConfigError, setUpiConfigError] = useState<string | null>(null);

  // Global Bank / Wire configuration state
  const [editingBank, setEditingBank] = useState(false);
  const [bankDraft, setBankDraft] = useState(state.bankConfig);

  // Partial Installment / Custom Grant Modal state
  const [installmentDueId, setInstallmentDueId] = useState<string | null>(null);
  const [installmentAmt, setInstallmentAmt] = useState('');
  const [installmentRef, setInstallmentRef] = useState('');
  const [installmentMode, setInstallmentMode] = useState<PaymentMode>('BANK_TRANSFER');
  const [installmentProof, setInstallmentProof] = useState<ReceiptProof | undefined>(undefined);
  const [customGrantAmt, setCustomGrantAmt] = useState('');
  const [installmentError, setInstallmentError] = useState<string | null>(null);

  // Bank Statement CSV UTR Reconciliation state
  const [showBankMatcher, setShowBankMatcher] = useState(false);
  const [bankCsvText, setBankCsvText] = useState('');
  const [lastReconResult, setLastReconResult] = useState<BankReconciliationResult | null>(null);

  // Simulated Online Pay Modal state
  const [onlinePayDueId, setOnlinePayDueId] = useState<string | null>(null);

  // Dynamic UPI QR Modal state
  const [qrModalDueId, setQrModalDueId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrUpiUri, setQrUpiUri] = useState<string>('');
  const [utrInput, setUtrInput] = useState('');
  const [qrProof, setQrProof] = useState<ReceiptProof | undefined>(undefined);
  const [utrError, setUtrError] = useState<string | null>(null);

  // Fee Refund / Credit-Note Modal state
  const [refundDueId, setRefundDueId] = useState<string | null>(null);
  const [refundAmt, setRefundAmt] = useState('');
  const [refundMode, setRefundMode] = useState<PaymentMode>('BANK_TRANSFER');
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState('Admission withdrawal / overpayment credit');
  const [refundMarkWithdrawn, setRefundMarkWithdrawn] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  // Expense form
  const [voucherNo, setVoucherNo] = useState(`VCH-2026-${204 + state.ledgerExpenses.length}`);
  const [category, setCategory] = useState('Lab Consumables');
  const [vendorName, setVendorName] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState('2026-12-24');
  const [expError, setExpError] = useState<string | null>(null);

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );

  const isStudentPortal = state.activeRole === 'Student' || state.activeRole === 'Parent';
  const scopedStudentId = isStudentPortal ? activeStudentId ?? state.students[0]?.id ?? null : null;

  const financialSummary = useMemo(() => {
    let totalDue = 0;
    let totalCollected = 0;
    let totalConcessions = 0;
    let totalPending = 0;
    state.feeDues.forEach((d) => {
      if (scopedStudentId && d.studentId !== scopedStudentId) return;
      const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
      totalDue += net;
      totalCollected += d.amountPaid;
      totalConcessions += d.concessionAmount;
      totalPending += Math.max(0, net - d.amountPaid);
    });
    const totalExpenses = isStudentPortal
      ? 0
      : state.ledgerExpenses.reduce((sum, e) => sum + e.amount, 0);
    return { totalDue, totalCollected, totalConcessions, totalPending, totalExpenses };
  }, [state.feeDues, state.ledgerExpenses, scopedStudentId, isStudentPortal]);

  const filteredDues = useMemo(() => {
    const q = dueSearch.trim().toLowerCase();
    return state.feeDues.filter((d) => {
      if (scopedStudentId && d.studentId !== scopedStudentId) return false;
      if (statusFilter === 'PAID' && d.status !== 'PAID' && d.status !== 'WAIVED') return false;
      if (statusFilter === 'PENDING' && d.status !== 'PENDING' && d.status !== 'PARTIAL') return false;
      const stu = studentMap.get(d.studentId);
      if (dueDept !== 'ALL' && stu?.departmentId !== dueDept) return false;
      if (!q) return true;
      return (
        (stu?.fullName.toLowerCase().includes(q) ?? false) ||
        (stu?.pinOrRollNo.toLowerCase().includes(q) ?? false)
      );
    });
  }, [state.feeDues, scopedStudentId, statusFilter, dueSearch, dueDept, studentMap]);

  const filteredPayments = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return state.feePayments.filter((p) => {
      if (scopedStudentId && p.studentId !== scopedStudentId) return false;
      if (!q) return true;
      const stu = studentMap.get(p.studentId);
      return (
        p.receiptNo.toLowerCase().includes(q) ||
        (p.referenceId?.toLowerCase().includes(q) ?? false) ||
        (stu?.fullName.toLowerCase().includes(q) ?? false) ||
        (stu?.pinOrRollNo.toLowerCase().includes(q) ?? false)
      );
    });
  }, [state.feePayments, scopedStudentId, receiptSearch, studentMap]);

  const filteredRefunds = useMemo(
    () =>
      (state.feeRefunds ?? []).filter((r) => !scopedStudentId || r.studentId === scopedStudentId),
    [state.feeRefunds, scopedStudentId]
  );

  const PAGE_SIZE = 25;
  const pagedDues = filteredDues.slice((duePage - 1) * PAGE_SIZE, duePage * PAGE_SIZE);
  const pagedPayments = filteredPayments.slice(
    (receiptPage - 1) * PAGE_SIZE,
    receiptPage * PAGE_SIZE
  );

  const activeQrDue = useMemo(
    () => (qrModalDueId ? state.feeDues.find((d) => d.id === qrModalDueId) ?? null : null),
    [qrModalDueId, state.feeDues]
  );

  const activeQrStudent = activeQrDue ? studentMap.get(activeQrDue.studentId) : undefined;
  const activeQrBalance = activeQrDue
    ? Math.max(
        0,
        Math.max(0, activeQrDue.amountDue - activeQrDue.concessionAmount + activeQrDue.fineAmount) -
          activeQrDue.amountPaid
      )
    : 0;

  useEffect(() => {
    let cancelled = false;
    if (!activeQrDue || activeQrBalance <= 0) {
      setQrDataUrl('');
      setQrUpiUri('');
      return;
    }
    try {
      const uri = buildUpiPaymentUri({
        vpa: state.upiConfig.vpa,
        payeeName: state.upiConfig.payeeName,
        amount: activeQrBalance,
        note: `${activeQrStudent?.pinOrRollNo ?? activeQrDue.studentId} ${activeQrDue.categoryName}`,
      });
      setQrUpiUri(uri);
      QRCode.toDataURL(uri, {
        width: 224,
        margin: 1,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      })
        .then((url) => {
          if (!cancelled) setQrDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) setQrDataUrl('');
        });
    } catch {
      setQrDataUrl('');
      setQrUpiUri('');
    }
    return () => {
      cancelled = true;
    };
  }, [activeQrDue, activeQrBalance, activeQrStudent, state.upiConfig]);

  const handleSaveUpiConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiVpaDraft.trim().includes('@') || !upiPayeeDraft.trim()) {
      setUpiConfigError('Enter a valid UPI VPA (e.g., institute.fees@sbi) and Payee Name.');
      return;
    }
    setUpiConfigError(null);
    updateUpiConfig({ vpa: upiVpaDraft.trim(), payeeName: upiPayeeDraft.trim() });
    setEditingUpi(false);
  };

  const handleOpenQrModal = (dueId: string) => {
    setQrModalDueId(dueId);
    setUtrInput('');
    setQrProof(undefined);
    setUtrError(null);
  };

  const handleVerifyUtrPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQrDue || activeQrBalance <= 0) return;
    const cleanedRef = utrInput.trim().replace(/^UTR-/i, '');
    if (regionProfile.supportsUpiQr ? !/^\d{12}$/.test(cleanedRef) : !isValidUtr(cleanedRef)) {
      setUtrError(
        regionProfile.supportsUpiQr
          ? 'Enter a valid 12-digit numeric UPI UTR (e.g., 435190812441).'
          : 'Enter a valid 10–22 character Bank / Wire / ACH reference number.'
      );
      return;
    }
    if (!qrProof) {
      setUtrError('Attach the UPI / bank transfer receipt screenshot before recording payment.');
      return;
    }
    setUtrError(null);
    collectFeePayment({
      dueId: activeQrDue.id,
      amountPaid: activeQrBalance,
      paymentMode: regionProfile.supportsUpiQr ? 'UPI' : 'BANK_TRANSFER',
      referenceId: regionProfile.supportsUpiQr ? cleanedRef : `WIRE-${cleanedRef.toUpperCase()}`,
      proofAttachment: qrProof,
      requireProof: true,
    });
    setQrModalDueId(null);
    setUtrInput('');
    setQrProof(undefined);
  };

  const handleGlobalGlCsvExport = () => {
    const csv = generateUniversalGlCsv(
      state.feePayments,
      state.ledgerExpenses,
      activeTenant.name,
      regionProfile.currencyCode
    );
    triggerFileDownload(
      `${activeTenant.shortCode}_Global_GL_${regionProfile.currencyCode}_2026.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    markAllExpensesTallyExported();
  };

  const handleTallyExport = () => {
    const xml = generateTallyXml(state.feePayments, state.ledgerExpenses, activeTenant.name);
    triggerFileDownload(
      `${activeTenant.shortCode}_Tally_Vouchers_2026.xml`,
      xml,
      'application/xml;charset=utf-8'
    );
    markAllExpensesTallyExported();
  };

  const handleExportDues = (format: 'csv' | 'xlsx') => {
    const headers = ['Roll No', 'Student Name', 'Fee Head', 'Due Date', 'Base Amount', 'Concession', 'Fine', 'Grant Share', 'Paid', 'Balance', 'Status'];
    const rows = filteredDues.map((d) => {
      const stu = studentMap.get(d.studentId);
      const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
      const sponsor = d.sponsorAmount ?? 0;
      const bal = Math.max(0, net - d.amountPaid - sponsor);
      return [
        stu?.pinOrRollNo ?? '',
        stu?.fullName ?? d.studentId,
        d.categoryName,
        d.dueDate,
        d.amountDue,
        d.concessionAmount,
        d.fineAmount,
        sponsor,
        d.amountPaid,
        bal,
        d.status,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Fee_Dues.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Fee_Dues.xlsx`, 'Fee Dues', headers, rows);
    }
  };

  const handleExportReceipts = (format: 'csv' | 'xlsx') => {
    const headers = ['Receipt No', 'Paid Date', 'Roll No', 'Student Name', 'Payment Mode', 'Reference / UTR', 'Amount Paid', 'Status'];
    const rows = filteredPayments.map((p) => {
      const stu = studentMap.get(p.studentId);
      return [
        p.receiptNo,
        p.paidAt.slice(0, 10),
        stu?.pinOrRollNo ?? '',
        stu?.fullName ?? p.studentId,
        p.paymentMode,
        p.referenceId ?? '',
        p.amountPaid,
        p.isReverted ? 'REVERTED' : 'SETTLED',
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Fee_Receipts.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Fee_Receipts.xlsx`, 'Fee Receipts', headers, rows);
    }
  };

  const handleExportRefunds = (format: 'csv' | 'xlsx') => {
    const headers = ['Voucher No', 'Date', 'Roll No', 'Student Name', 'Fee Head', 'Amount Refunded', 'Mode', 'Reference', 'Reason'];
    const rows = filteredRefunds.map((r) => {
      const stu = studentMap.get(r.studentId);
      return [
        r.voucherNo,
        r.refundedAt.slice(0, 10),
        stu?.pinOrRollNo ?? '',
        stu?.fullName ?? r.studentId,
        r.categoryName,
        r.amount,
        r.refundMode,
        r.referenceNo,
        r.reason,
      ];
    });
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Fee_Refunds.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Fee_Refunds.xlsx`, 'Fee Refunds', headers, rows);
    }
  };

  const handleExportExpenses = (format: 'csv' | 'xlsx') => {
    const headers = ['Voucher No', 'Date', 'Ledger Head', 'Vendor / Payee', 'Amount', 'Accounting Sync'];
    const rows = state.ledgerExpenses.map((e) => [
      e.voucherNo,
      e.expenseDate,
      e.category,
      e.vendorName,
      e.amount,
      e.tallyExported ? 'Exported' : 'Pending Export',
    ]);
    if (format === 'csv') {
      exportTableCsv(`${activeTenant.shortCode}_Cashbook_Expenses.csv`, headers, rows);
    } else {
      exportTableExcel(`${activeTenant.shortCode}_Cashbook_Expenses.xlsx`, 'Cashbook Expenses', headers, rows);
    }
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!vendorName.trim() || !numericAmount || numericAmount <= 0) {
      setExpError('Vendor name and a valid positive expense amount are required.');
      return;
    }
    setExpError(null);
    addLedgerExpense({
      voucherNo: voucherNo.trim() || `VCH-2026-${Date.now().toString().slice(-4)}`,
      category,
      vendorName: vendorName.trim(),
      amount: numericAmount,
      expenseDate,
    });
    setVendorName('');
    setAmount('');
    setVoucherNo(`VCH-2026-${205 + state.ledgerExpenses.length}`);
  };

  const openReceiptPrint = (paymentId: string) => {
    const pay = state.feePayments.find((p) => p.id === paymentId);
    if (!pay) return;
    const stu = studentMap.get(pay.studentId);
    const due = state.feeDues.find((d) => d.id === pay.studentFeeDueId);
    setPrintableDoc({
      kind: 'FEE_RECEIPT',
      title: 'OFFICIAL FEE PAYMENT RECEIPT',
      subtitle: `${activeTenant.name} · Accounts Office`,
      serialNo: pay.receiptNo,
      issuedDate: pay.paidAt.slice(0, 10),
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? pay.studentId },
        { label: 'PIN / Roll Number', value: stu?.pinOrRollNo ?? '' },
        { label: 'Fee Head', value: due?.categoryName ?? 'Tuition / Academic Fee' },
        { label: 'Amount Paid', value: formatMoney(pay.amountPaid) },
        { label: 'Payment Mode', value: `${pay.paymentMode} (${pay.referenceId ?? 'Counter'})` },
        { label: 'Receipt Status', value: pay.isReverted ? 'REVERTED / CANCELLED' : 'VALID / SETTLED' },
      ],
      footerNote: `Computer-generated receipt (${regionProfile.currencyCode}) synced with ClassTurn ERP Ledger (${regionProfile.accountingPrimaryLabel}).`,
      barcodeValue: pay.receiptNo,
    });
  };

  const openRefundPrint = (refundId: string) => {
    const ref = (state.feeRefunds ?? []).find((r) => r.id === refundId);
    if (!ref) return;
    const stu = studentMap.get(ref.studentId);
    setPrintableDoc({
      kind: 'FEE_RECEIPT',
      title: 'OFFICIAL FEE REFUND / CREDIT-NOTE VOUCHER',
      subtitle: `${activeTenant.name} · Accounts Office`,
      serialNo: ref.voucherNo,
      issuedDate: ref.refundedAt.slice(0, 10),
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? ref.studentId },
        { label: 'PIN / Roll Number', value: stu?.pinOrRollNo ?? '' },
        { label: 'Original Fee Head', value: ref.categoryName },
        { label: 'Refund Amount Credited', value: formatMoney(ref.amount) },
        { label: 'Refund Mode / Ref', value: `${ref.refundMode} (${ref.referenceNo})` },
        { label: 'Reason / Remarks', value: ref.reason },
      ],
      footerNote: `Official numbered credit-note voucher (${regionProfile.currencyCode}) recorded in immutable ClassTurn ERP Audit Trail.`,
      barcodeValue: ref.voucherNo,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Fee Collection ({regionProfile.currencyCode}) · {regionProfile.accountingPrimaryLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Fees
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rolePermissions.canManageFinance && (
            <button
              type="button"
              onClick={handleGlobalGlCsvExport}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Global GL CSV
            </button>
          )}
          {rolePermissions.canManageFinance && regionProfile.supportsUpiQr && (
            <button
              type="button"
              onClick={handleTallyExport}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Tally XML
            </button>
          )}
          <div
            role="tablist"
            aria-label="Finance modules"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ['DUES', `Fee Dues (${filteredDues.length})`],
                ['GRANTS', `Grants (${state.scholarships.length})`],
                ['RECEIPTS', `Receipts (${filteredPayments.length})`],
                ['REFUNDS', `Refunds (${filteredRefunds.length})`],
                ['EXPENSES', `Cashbook (${state.ledgerExpenses.length})`],
                ['PAYMENT_SETUP', 'Payment Setup'],
              ] as const
            )
              .filter(([key]) =>
                (rolePermissions.allowedSubTabs.WING_4 ?? ['DUES', 'GRANTS', 'RECEIPTS', 'REFUNDS']).includes(
                  key
                )
              )
              .map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    tab === key
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            {isStudentPortal ? 'Total Paid' : 'Total Fee Collected'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatMoney(financialSummary.totalCollected)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            {isStudentPortal ? 'Pending Balance' : 'Pending Dues (Defaulters)'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {formatMoney(financialSummary.totalPending)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Scholarships / Concessions</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(financialSummary.totalConcessions)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            {isStudentPortal ? 'Receipts Issued' : 'Recorded Expenses'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {isStudentPortal
              ? filteredPayments.length
              : formatMoney(financialSummary.totalExpenses)}
          </p>
        </div>
      </div>

      {/* TAB 1: STUDENT FEE DUES */}
      {tab === 'DUES' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Fee Ledger</h2>
              <p className="text-xs text-slate-500">
                Paying dues immediately clears Exam Hall Ticket holds.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search student fee ledgers"
                  value={dueSearch}
                  onChange={(e) => {
                    setDueSearch(e.target.value);
                    setDuePage(1);
                  }}
                  placeholder="Roll No or Name..."
                  className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                />
              </div>
              <select
                aria-label="Filter fee dues by department"
                value={dueDept}
                onChange={(e) => {
                  setDueDept(e.target.value);
                  setDuePage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="ALL">All Branches</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {(['ALL', 'PENDING', 'PAID'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setStatusFilter(f);
                      setDuePage(1);
                    }}
                    className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                      statusFilter === f ? 'bg-white text-[#167c73] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {f === 'ALL' ? 'All Ledgers' : f === 'PENDING' ? 'Pending / Partial' : 'Paid'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleExportDues('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportDues('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Fee Head</th>
                  <th className="px-4 py-3 text-right">Net Payable</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Collection Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedDues.map((due) => {
                  const stu = studentMap.get(due.studentId);
                  const netPayable = Math.max(
                    0,
                    due.amountDue - due.concessionAmount + due.fineAmount
                  );
                  const sponsorShare = due.sponsorAmount ?? 0;
                  const balance = Math.max(0, netPayable - due.amountPaid - sponsorShare);
                  const defaultMode: PaymentMode = regionProfile.supportsUpiQr
                    ? 'UPI'
                    : 'BANK_TRANSFER';
                  const mode = paymentModes[due.id] ?? defaultMode;

                  return (
                    <tr key={due.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {stu?.fullName ?? due.studentId}
                        </div>
                        <div className="font-mono text-xs text-slate-500 tabular-nums">
                          {stu?.pinOrRollNo}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{due.categoryName}</div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          Due {due.dueDate}
                          {due.fineAmount > 0 ? ` · Fine ${formatMoney(due.fineAmount)}` : ''}
                          {due.concessionAmount > 0
                            ? ` · Concession -${formatMoney(due.concessionAmount)}`
                            : ''}
                          {sponsorShare > 0
                            ? ` · Grant Share ${formatMoney(sponsorShare)}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                        {formatMoney(netPayable)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatMoney(due.amountPaid)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-red-700 tabular-nums">
                        {formatMoney(balance)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            due.status === 'PAID'
                              ? 'text-emerald-700'
                              : due.status === 'PARTIAL'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {due.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {balance === 0 ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            <span className="text-xs text-emerald-700 font-medium">Settled</span>
                            {rolePermissions.canManageFinance && due.amountPaid > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundDueId(due.id);
                                  setRefundAmt(String(due.amountPaid));
                                  setRefundMode('BANK_TRANSFER');
                                  setRefundRef('');
                                  setRefundReason('Admission withdrawal / overpayment credit');
                                  setRefundMarkWithdrawn(false);
                                  setRefundError(null);
                                }}
                                className="rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 whitespace-nowrap"
                              >
                                Refund / Credit Note
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <select
                              aria-label={`Payment mode for ${stu?.fullName}`}
                              value={mode}
                              onChange={(e) =>
                                setPaymentModes((prev) => ({
                                  ...prev,
                                  [due.id]: e.target.value as PaymentMode,
                                }))
                              }
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              {regionProfile.supportsUpiQr ? (
                                <>
                                  <option value="UPI">UPI</option>
                                  <option value="RAZORPAY">Razorpay</option>
                                  <option value="BANK_TRANSFER">Bank / NEFT</option>
                                </>
                              ) : (
                                <>
                                  <option value="BANK_TRANSFER">Bank / Wire</option>
                                  <option value="CARD">Card / Portal</option>
                                </>
                              )}
                              <option value="CASH">Cash</option>
                              <option value="SCHOLARSHIP">Scholarship</option>
                            </select>
                            {due.concessionAmount === 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  applyFeeConcession(due.id, regionProfile.defaultGrantStep)
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                +{formatMoney(regionProfile.defaultGrantStep)} Grant
                              </button>
                            )}
                            {regionProfile.supportsUpiQr && (
                              <button
                                type="button"
                                aria-label={`Open UPI QR for ${stu?.fullName}`}
                                onClick={() => handleOpenQrModal(due.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                UPI QR
                              </button>
                            )}
                            {stu?.guardianPhone && (
                              <a
                                href={buildWhatsAppUrl(
                                  stu.guardianPhone,
                                  regionProfile.supportsUpiQr
                                    ? `Dear ${stu.guardianName}, fee reminder from ${activeTenant.shortCode}: ${due.categoryName} balance of ${formatMoney(balance)} is pending for ${stu.fullName} (${stu.pinOrRollNo}). Pay via UPI ID ${state.upiConfig.vpa} and share the 12-digit UTR to unlock Exam Hall Ticket.`
                                    : `Dear ${stu.guardianName}, tuition reminder from ${activeTenant.shortCode}: ${due.categoryName} balance of ${formatMoney(balance)} is due for ${stu.fullName} (${stu.pinOrRollNo}). Please settle via ${regionProfile.paymentRailLabel} to confirm exam clearance.`,
                                  regionProfile.callingCode
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp fee reminder to ${stu.fullName} guardian`}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Remind
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setOnlinePayDueId(due.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#b7dcd8] bg-[#edf7f6] px-2.5 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
                            >
                              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                              Pay Online
                            </button>
                            {rolePermissions.canManageFinance && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInstallmentDueId(due.id);
                                    setInstallmentAmt(String(balance));
                                    setInstallmentMode(mode);
                                    setInstallmentRef('');
                                    setInstallmentProof(undefined);
                                    setCustomGrantAmt(String(due.concessionAmount || ''));
                                    setInstallmentError(null);
                                  }}
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  Installment / Grant
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Collect full balance for ${stu?.fullName}`}
                                  onClick={() =>
                                    collectFeePayment({
                                      dueId: due.id,
                                      amountPaid: balance,
                                      paymentMode: mode,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                                >
                                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                                  Collect {formatMoney(balance)}
                                </button>
                                {due.amountPaid > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRefundDueId(due.id);
                                      setRefundAmt(String(due.amountPaid));
                                      setRefundMode('BANK_TRANSFER');
                                      setRefundRef('');
                                      setRefundReason('Partial refund / credit-note adjustment');
                                      setRefundMarkWithdrawn(false);
                                      setRefundError(null);
                                    }}
                                    className="rounded-md border border-amber-300 bg-white px-2 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 whitespace-nowrap"
                                  >
                                    Refund
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredDues.length}
            pageSize={PAGE_SIZE}
            currentPage={duePage}
            onPageChange={setDuePage}
            itemLabel="fee ledgers"
          />
        </section>
      )}

      {/* TAB: PAYMENT RAIL SETUP (UPI QR / BANK WIRE) */}
      {tab === 'PAYMENT_SETUP' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          {regionProfile.supportsUpiQr ? (
            <>
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Direct UPI QR Collection (0% MDR)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Active VPA: <span className="font-mono text-slate-800">{state.upiConfig.vpa}</span> ·{' '}
                    <span>{state.upiConfig.payeeName}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUpiVpaDraft(state.upiConfig.vpa);
                    setUpiPayeeDraft(state.upiConfig.payeeName);
                    setUpiConfigError(null);
                    setEditingUpi((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {editingUpi ? 'Hide Editor' : 'Edit UPI VPA'}
                </button>
              </div>
              <form
                onSubmit={handleSaveUpiConfig}
                className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
                noValidate
              >
                <div className="sm:col-span-4">
                  <label htmlFor="upi-vpa" className="block text-xs font-medium text-slate-700">
                    Institute UPI ID (VPA)
                  </label>
                  <input
                    id="upi-vpa"
                    type="text"
                    value={upiVpaDraft}
                    onChange={(e) => setUpiVpaDraft(e.target.value)}
                    placeholder="fees@yourbank"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label htmlFor="upi-payee" className="block text-xs font-medium text-slate-700">
                    Payee Display Name
                  </label>
                  <input
                    id="upi-payee"
                    type="text"
                    value={upiPayeeDraft}
                    onChange={(e) => setUpiPayeeDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                  >
                    Save UPI VPA
                  </button>
                </div>
                {upiConfigError && (
                  <p role="alert" className="sm:col-span-12 text-xs font-medium text-red-700">
                    {upiConfigError}
                  </p>
                )}
              </form>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <Landmark className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {regionProfile.paymentRailLabel}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {state.bankConfig.bankName} ·{' '}
                      <span className="font-mono text-slate-800">{state.bankConfig.accountOrIban}</span> ·{' '}
                      <span className="font-mono text-slate-600">{state.bankConfig.routingOrSwift}</span>
                    </p>
                  </div>
                </div>
                {rolePermissions.canManageFinance && (
                  <button
                    type="button"
                    onClick={() => {
                      setBankDraft(state.bankConfig);
                      setEditingBank((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {editingBank ? 'Hide Editor' : 'Reset Draft'}
                  </button>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!bankDraft.bankName.trim() || !bankDraft.accountOrIban.trim()) return;
                  updateBankConfig(bankDraft);
                  setEditingBank(false);
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <label htmlFor="bk-name" className="block text-xs font-medium text-slate-700">
                    Bank Name
                  </label>
                  <input
                    id="bk-name"
                    type="text"
                    value={bankDraft.bankName}
                    onChange={(e) => setBankDraft({ ...bankDraft, bankName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="bk-iban" className="block text-xs font-medium text-slate-700">
                    Account No / IBAN
                  </label>
                  <input
                    id="bk-iban"
                    type="text"
                    value={bankDraft.accountOrIban}
                    onChange={(e) => setBankDraft({ ...bankDraft, accountOrIban: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="bk-swift" className="block text-xs font-medium text-slate-700">
                    Routing / Sort / SWIFT
                  </label>
                  <input
                    id="bk-swift"
                    type="text"
                    value={bankDraft.routingOrSwift}
                    onChange={(e) => setBankDraft({ ...bankDraft, routingOrSwift: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                  >
                    Save Bank
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      )}

      {/* TAB 2: RECEIPTS */}
      {tab === 'RECEIPTS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Fee Receipts & Bank UTR Reconciliation</h2>
              <p className="text-xs text-slate-500">
                Manual UPI / Bank Transfer entries stay Pending Bank Match until verified against your college bank statement CSV.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {rolePermissions.canManageFinance && (
                <button
                  type="button"
                  onClick={() => setShowBankMatcher((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#167c73] bg-[#edf7f6] px-2.5 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
                >
                  <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                  {showBankMatcher ? 'Hide Bank Matcher' : 'Bank Statement CSV Matcher'}
                </button>
              )}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search receipts by receipt no, UTR, or student"
                  value={receiptSearch}
                  onChange={(e) => {
                    setReceiptSearch(e.target.value);
                    setReceiptPage(1);
                  }}
                  placeholder="Receipt No, UTR, or Roll No..."
                  className="w-52 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() => handleExportReceipts('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportReceipts('xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {showBankMatcher && rolePermissions.canManageFinance && (
            <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Bank Statement CSV UTR Matcher (Zero-Gateway Anti-Fake-UTR Audit)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Upload or paste bank CSV rows (<span className="font-mono">Date,UTR,Amount,Narration</span>) to auto-reconcile UPI/NEFT receipts and flag amount mismatches.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Upload Bank Excel/CSV
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,text/csv"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const parsed = await parseSpreadsheetFile(file);
                          setBankCsvText(buildParsedCsvText(parsed));
                        } catch {
                          setBankCsvText(await file.text());
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={4}
                aria-label="Bank statement CSV rows"
                value={bankCsvText}
                onChange={(e) => setBankCsvText(e.target.value)}
                placeholder={'Date,UTR,Amount,Narration\n2026-12-26,435190812441,42500,UPI CREDIT FEE'}
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!bankCsvText.trim()) return;
                    const res = reconcileBankStatement(bankCsvText);
                    setLastReconResult(res);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Run UTR Reconciliation
                </button>
                {lastReconResult && (
                  <div className="text-xs font-mono text-slate-700 tabular-nums">
                    Rows: {lastReconResult.parsedRowsCount} ·{' '}
                    <span className="font-semibold text-emerald-700">
                      Matched: {lastReconResult.matchedPaymentIds.length}
                    </span>{' '}
                    ·{' '}
                    <span className="font-semibold text-red-700">
                      Mismatch: {lastReconResult.mismatchedPaymentIds.length}
                    </span>{' '}
                    · Unmatched Credits: {lastReconResult.unmatchedStatementRows.length}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Receipt No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Mode / Ref / Proof</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Bank Match</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedPayments.map((pay) => {
                  const stu = studentMap.get(pay.studentId);
                  const recon =
                    pay.reconciliationStatus ??
                    (pay.paymentMode === 'CASH'
                      ? 'CASH_COUNTER'
                      : pay.paymentMode === 'UPI' || pay.paymentMode === 'BANK_TRANSFER'
                        ? 'PENDING_BANK_MATCH'
                        : 'BANK_RECONCILED');
                  return (
                    <tr key={pay.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {pay.receiptNo}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{stu?.fullName}</div>
                        <div className="font-mono text-xs text-slate-500">{stu?.pinOrRollNo}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div>
                          {pay.paymentMode} · <span className="font-mono">{pay.referenceId}</span>
                        </div>
                        {pay.proofAttachment && (
                          <div className="mt-0.5 text-[11px] font-medium text-emerald-700">
                            Proof attached ({pay.proofAttachment.fileName})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatMoney(pay.amountPaid)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {pay.isReverted ? (
                          <span className="text-red-700">REVERTED</span>
                        ) : recon === 'BANK_RECONCILED' ? (
                          <span className="text-emerald-700">BANK RECONCILED</span>
                        ) : recon === 'MISMATCH' ? (
                          <span className="text-red-700">AMOUNT MISMATCH</span>
                        ) : recon === 'CASH_COUNTER' ? (
                          <span className="text-slate-600">CASH COUNTER</span>
                        ) : (
                          <span className="text-amber-700">PENDING BANK MATCH</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {rolePermissions.canManageFinance &&
                            !pay.isReverted &&
                            (recon === 'PENDING_BANK_MATCH' || recon === 'MISMATCH') && (
                              <button
                                type="button"
                                onClick={() => markPaymentReconciliation(pay.id, 'BANK_RECONCILED')}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Verify Bank
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => openReceiptPrint(pay.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Receipt
                          </button>
                          {!pay.isReverted && (
                            <button
                              type="button"
                              onClick={() => revertFeePayment(pay.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Revert
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredPayments.length}
            pageSize={PAGE_SIZE}
            currentPage={receiptPage}
            onPageChange={setReceiptPage}
            itemLabel="receipts"
          />
        </section>
      )}

      {/* TAB 2B: FEE REFUNDS & CREDIT-NOTE VOUCHERS */}
      {tab === 'REFUNDS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Fee Refunds
              </h2>
              <p className="text-xs text-slate-500">
                Audit-logged refunds for withdrawn admissions or fee overpayments. Issue a refund from any settled or partially paid student ledger in the Fee Dues tab.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleExportRefunds('csv')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportRefunds('xlsx')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Credit Note No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Fee Head / Reason</th>
                  <th className="px-4 py-3">Mode / Ref</th>
                  <th className="px-4 py-3 text-right">Refunded</th>
                  <th className="px-4 py-3 text-right">Voucher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRefunds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      No fee refunds or credit notes issued yet. Open any paid or partial student ledger in Fee Dues and click &quot;Refund / Credit Note&quot;.
                    </td>
                  </tr>
                ) : (
                  filteredRefunds.map((ref) => {
                    const stu = studentMap.get(ref.studentId);
                    return (
                      <tr key={ref.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#167c73] tabular-nums">
                          {ref.voucherNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {stu?.fullName ?? ref.studentId}
                          </div>
                          <div className="font-mono text-xs text-slate-500">{stu?.pinOrRollNo}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-slate-800">{ref.categoryName}</div>
                          <div className="text-xs text-slate-500">{ref.reason}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {ref.refundMode} · <span className="font-mono">{ref.referenceNo}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-amber-800 tabular-nums">
                          {formatMoney(ref.amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openRefundPrint(ref.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Print Credit Note
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: CASHBOOK & EXPENSES */}
      {tab === 'EXPENSES' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Record Expense Voucher</h2>
            <form onSubmit={handleAddExpense} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="exp-vch" className="block text-xs font-medium text-slate-700">
                  Voucher No
                </label>
                <input
                  id="exp-vch"
                  type="text"
                  value={voucherNo}
                  onChange={(e) => setVoucherNo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="exp-cat" className="block text-xs font-medium text-slate-700">
                  Ledger Head
                </label>
                <select
                  id="exp-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="Lab Consumables">Lab Consumables</option>
                  <option value="Campus Utilities">Campus Utilities</option>
                  <option value="Exam Printing">Exam Printing</option>
                  <option value="Equipment Maintenance">Equipment Maintenance</option>
                  <option value="Petty Cash">Petty Cash</option>
                </select>
              </div>
              <div>
                <label htmlFor="exp-vendor" className="block text-xs font-medium text-slate-700">
                  Vendor / Payee Name *
                </label>
                <input
                  id="exp-vendor"
                  type="text"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="e.g., Southern Lab Supplies"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-amt" className="block text-xs font-medium text-slate-700">
                    Amount ({regionProfile.currencySymbol.trim()}) *
                  </label>
                  <input
                    id="exp-amt"
                    type="number"
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="1500"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="exp-date" className="block text-xs font-medium text-slate-700">
                    Date
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              {expError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {expError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Post Voucher to Cashbook
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Daily Cashbook</h2>
              <div className="flex items-center gap-2">
                <BulkImportButton
                  buttonLabel="Import Expenses"
                  title="Bulk Import Cashbook Expenses"
                  description="Upload Excel (.xlsx) or CSV of institute expense vouchers."
                  templateBaseName={`${activeTenant.shortCode}_Cashbook_Expenses`}
                  sheetName="Cashbook Expenses"
                  columns={[
                    { key: 'voucherNo', label: 'Voucher No', aliases: ['Voucher', 'RefNo'], example: 'VCH-2026-301' },
                    { key: 'expenseDate', label: 'Date', aliases: ['ExpenseDate'], example: new Date().toISOString().slice(0, 10) },
                    { key: 'category', label: 'Category', aliases: ['Head'], example: 'Electricity' },
                    { key: 'vendorName', label: 'Vendor Name', aliases: ['Vendor', 'Payee'], required: true, example: 'State Power Utility' },
                    { key: 'amount', label: 'Amount', required: true, example: '12500' },
                  ]}
                  validateRow={(r, rowNum) => {
                    const amt = Number(r.amount);
                    if (!r.vendorName || !Number.isFinite(amt) || amt <= 0) return { ok: false, error: 'Vendor Name and positive Amount are required.' };
                    const validCats = ['Electricity', 'Lab Equipment', 'Maintenance', 'Stationery', 'Hostel Mess'] as const;
                    const cat = (validCats.find((c) => c.toLowerCase() === (r.category || '').toLowerCase()) ?? 'Maintenance') as (typeof validCats)[number];
                    return { ok: true, value: { voucherNo: r.voucherNo || `VCH-${Date.now().toString().slice(-4)}-${rowNum}`, category: cat, vendorName: r.vendorName, amount: amt, expenseDate: r.expenseDate || new Date().toISOString().slice(0, 10) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addLedgerExpense(row)); return rows.length; }}
                />
                <button
                  type="button"
                  onClick={() => handleExportExpenses('csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExportExpenses('xlsx')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Voucher</th>
                    <th className="px-4 py-3">Vendor / Head</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">GL / Accounting Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.ledgerExpenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {exp.voucherNo}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{exp.vendorName}</div>
                        <div className="text-xs text-slate-500">{exp.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {exp.expenseDate}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatMoney(exp.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <div className="flex items-center justify-between gap-2">
                          <span className={exp.tallyExported ? 'text-emerald-700' : 'text-amber-700'}>
                            {exp.tallyExported ? 'Exported' : 'Pending Export'}
                          </span>
                          {rolePermissions.canManageFinance && (
                            <button
                              type="button"
                              aria-label={`Void expense ${exp.voucherNo}`}
                              onClick={() => deleteLedgerExpense(exp.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              Void
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* PARTIAL INSTALLMENT, WIRE REFERENCE & CUSTOM SCHOLARSHIP MODAL */}
      {installmentDueId &&
        (() => {
          const targetDue = state.feeDues.find((d) => d.id === installmentDueId);
          if (!targetDue) return null;
          const targetStu = studentMap.get(targetDue.studentId);
          const netPayable = Math.max(
            0,
            targetDue.amountDue - targetDue.concessionAmount + targetDue.fineAmount
          );
          const currentBalance = Math.max(0, netPayable - targetDue.amountPaid);

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="inst-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            >
              <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-medium text-[#167c73]">
                      Partial Installment / Grant
                    </p>
                    <h2 id="inst-modal-title" className="text-base font-semibold text-slate-900">
                      {targetStu?.fullName} ({targetStu?.pinOrRollNo})
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close installment modal"
                    onClick={() => setInstallmentDueId(null)}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs flex items-center justify-between">
                  <span className="text-slate-600">{targetDue.categoryName} · Remaining Balance</span>
                  <span className="font-mono font-semibold text-red-700">
                    {formatMoney(currentBalance)}
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const amt = Number(installmentAmt);
                    if (!amt || amt <= 0 || amt > currentBalance) {
                      setInstallmentError(
                        `Enter an installment amount between 1 and ${formatMoney(currentBalance)}.`
                      );
                      return;
                    }
                    const needsProof =
                      installmentMode === 'UPI' ||
                      installmentMode === 'BANK_TRANSFER' ||
                      installmentMode === 'CHEQUE' ||
                      installmentMode === 'DD';
                    if (needsProof && !installmentProof) {
                      setInstallmentError(
                        `${installmentMode} payments require attaching a receipt screenshot or bank slip photo.`
                      );
                      return;
                    }
                    collectFeePayment({
                      dueId: targetDue.id,
                      amountPaid: amt,
                      paymentMode: installmentMode,
                      referenceId: installmentRef.trim() || undefined,
                      proofAttachment: installmentProof,
                      requireProof: needsProof,
                    });
                    setInstallmentDueId(null);
                    setInstallmentProof(undefined);
                  }}
                  className="space-y-3"
                  noValidate
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="inst-amt" className="block text-xs font-medium text-slate-700">
                        Installment ({regionProfile.currencySymbol.trim()}) *
                      </label>
                      <input
                        id="inst-amt"
                        type="number"
                        min={1}
                        max={currentBalance}
                        value={installmentAmt}
                        onChange={(e) => setInstallmentAmt(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="inst-mode" className="block text-xs font-medium text-slate-700">
                        Payment Mode
                      </label>
                      <select
                        id="inst-mode"
                        value={installmentMode}
                        onChange={(e) => setInstallmentMode(e.target.value as PaymentMode)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="BANK_TRANSFER">Bank / Wire / ACH</option>
                        <option value="UPI">UPI</option>
                        <option value="CARD">Card / Portal</option>
                        <option value="CASH">Cash</option>
                        <option value="CHEQUE">Cheque / DD</option>
                        <option value="SCHOLARSHIP">Scholarship</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="inst-ref" className="block text-xs font-medium text-slate-700">
                      Bank Wire / 12-Digit UTR / Cheque Reference
                    </label>
                    <input
                      id="inst-ref"
                      type="text"
                      value={installmentRef}
                      onChange={(e) => setInstallmentRef(e.target.value)}
                      placeholder="e.g., 435190812441 or WIRE-2026-88412"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  {(installmentMode === 'UPI' ||
                    installmentMode === 'BANK_TRANSFER' ||
                    installmentMode === 'CHEQUE' ||
                    installmentMode === 'DD') && (
                    <ReceiptProofPicker
                      label="Payment Screenshot / Bank Slip Proof"
                      required
                      value={installmentProof}
                      onChange={setInstallmentProof}
                      compact
                    />
                  )}
                  {installmentError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {installmentError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                  >
                    Record Payment Receipt
                  </button>
                </form>

                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <label htmlFor="inst-grant" className="block text-xs font-medium text-slate-700">
                    Or Apply Custom Scholarship / Concession ({regionProfile.currencySymbol.trim()})
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="inst-grant"
                      type="number"
                      min={0}
                      max={targetDue.amountDue}
                      value={customGrantAmt}
                      onChange={(e) => setCustomGrantAmt(e.target.value)}
                      placeholder="Enter scholarship amount"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.max(0, Number(customGrantAmt) || 0);
                        applyFeeConcession(targetDue.id, Math.min(val, targetDue.amountDue));
                        setInstallmentDueId(null);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Apply Grant
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* DYNAMIC UPI QR CODE + UTR VERIFICATION MODAL */}
      {activeQrDue && activeQrBalance > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upi-qr-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Zero-Fee Direct UPI Collection</p>
                <h2 id="upi-qr-modal-title" className="text-base font-semibold text-slate-900">
                  {activeQrStudent?.fullName} ({activeQrStudent?.pinOrRollNo})
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close UPI QR modal"
                onClick={() => setQrModalDueId(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center text-center">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`UPI Payment QR Code for ${formatMoney(activeQrBalance)}`}
                    width={200}
                    height={200}
                    className="h-[200px] w-[200px]"
                  />
                ) : (
                  <div className="flex h-[200px] w-[200px] items-center justify-center text-xs text-slate-500">
                    Generating UPI QR...
                  </div>
                )}
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMoney(activeQrBalance)}
              </p>
              <p className="text-xs text-slate-600">
                Scan via GPay, PhonePe, Paytm, or BHIM ·{' '}
                <span className="font-mono font-medium text-slate-900">{state.upiConfig.vpa}</span>
              </p>
              {qrUpiUri && (
                <a
                  href={qrUpiUri}
                  className="mt-1.5 text-xs font-medium text-[#167c73] hover:underline"
                >
                  Open UPI App directly on mobile
                </a>
              )}
            </div>

            <form onSubmit={handleVerifyUtrPayment} className="mt-5 space-y-3 border-t border-slate-200 pt-4" noValidate>
              <div>
                <label htmlFor="upi-utr-input" className="block text-xs font-medium text-slate-700">
                  12-Digit UPI UTR / Bank Reference Number *
                </label>
                <input
                  id="upi-utr-input"
                  type="text"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g., 435190812441"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#167c73] focus:outline-none"
                />
              </div>
              <ReceiptProofPicker
                label="UPI / Bank Payment Screenshot Proof"
                required
                value={qrProof}
                onChange={setQrProof}
                compact
              />
              {utrError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {utrError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQrModalDueId(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FEE REFUND / CREDIT-NOTE VOUCHER MODAL */}
      {refundDueId &&
        (() => {
          const targetDue = state.feeDues.find((d) => d.id === refundDueId);
          if (!targetDue) return null;
          const targetStu = studentMap.get(targetDue.studentId);
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="refund-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            >
              <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-[#167c73]">
                      Issue Fee Refund / Credit-Note Voucher
                    </p>
                    <h2 id="refund-modal-title" className="text-base font-semibold text-slate-900">
                      {targetStu?.fullName} ({targetStu?.pinOrRollNo})
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close refund modal"
                    onClick={() => setRefundDueId(null)}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">{targetDue.categoryName} · Refundable Paid</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatMoney(targetDue.amountPaid)}
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const numeric = Number(refundAmt);
                    if (!numeric || numeric <= 0 || numeric > targetDue.amountPaid) {
                      setRefundError(
                        `Enter a refund amount between 1 and ${formatMoney(targetDue.amountPaid)}.`
                      );
                      return;
                    }
                    if (!refundReason.trim()) {
                      setRefundError('Provide a refund reason for the audit trail.');
                      return;
                    }
                    issueFeeRefund({
                      dueId: targetDue.id,
                      amount: numeric,
                      refundMode,
                      referenceNo: refundRef.trim() || undefined,
                      reason: refundReason.trim(),
                      markWithdrawn: refundMarkWithdrawn,
                    });
                    setRefundDueId(null);
                    setTab('REFUNDS');
                  }}
                  className="space-y-3"
                  noValidate
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ref-amt" className="block text-xs font-medium text-slate-700">
                        Refund Amount ({regionProfile.currencySymbol.trim()}) *
                      </label>
                      <input
                        id="ref-amt"
                        type="number"
                        min={1}
                        max={targetDue.amountPaid}
                        value={refundAmt}
                        onChange={(e) => setRefundAmt(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ref-mode" className="block text-xs font-medium text-slate-700">
                        Refund Mode
                      </label>
                      <select
                        id="ref-mode"
                        value={refundMode}
                        onChange={(e) => setRefundMode(e.target.value as PaymentMode)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="BANK_TRANSFER">Bank / NEFT / Wire</option>
                        <option value="UPI">UPI Refund</option>
                        <option value="CHEQUE">Cheque</option>
                        <option value="CASH">Cash Counter</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="ref-no" className="block text-xs font-medium text-slate-700">
                      Bank / Cheque Reference (Optional)
                    </label>
                    <input
                      id="ref-no"
                      type="text"
                      value={refundRef}
                      onChange={(e) => setRefundRef(e.target.value)}
                      placeholder="Auto-generated if left blank"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="ref-reason" className="block text-xs font-medium text-slate-700">
                      Reason / Audit Justification *
                    </label>
                    <input
                      id="ref-reason"
                      type="text"
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={refundMarkWithdrawn}
                      onChange={(e) => setRefundMarkWithdrawn(e.target.checked)}
                    />
                    Mark student status as Withdrawn / Detained after refund
                  </label>
                  {refundError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {refundError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRefundDueId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
                    >
                      Issue Refund
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

      {tab === 'GRANTS' && <Wing4GrantsPanel />}

      {(() => {
        const payDue = onlinePayDueId
          ? state.feeDues.find((d) => d.id === onlinePayDueId) ?? null
          : null;
        if (!payDue) return null;
        const payStu = studentMap.get(payDue.studentId);
        const net = Math.max(0, payDue.amountDue - payDue.concessionAmount + payDue.fineAmount);
        const payBal = Math.max(0, net - payDue.amountPaid - (payDue.sponsorAmount ?? 0));
        return (
          <SimulatedOnlinePayModal
            dueId={payDue.id}
            studentName={payStu?.fullName ?? payDue.studentId}
            categoryName={payDue.categoryName}
            amount={payBal}
            onClose={() => setOnlinePayDueId(null)}
          />
        );
      })()}
    </div>
  );
};
