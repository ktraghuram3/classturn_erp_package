import * as XLSX from 'xlsx';
import { ErpState, Tenant } from '../types/erp';

export const BACKUP_SCHEMA_VERSION = 'classturn-erp-recovery-v2';

export interface DisasterRecoveryManifest {
  schemaVersion: string;
  exportedAt: string;
  tenantName: string;
  tenantShortCode: string;
  academicYear: string;
  totalProtectedRecords: number;
  counts: {
    departments: number;
    students: number;
    employees: number;
    subjects: number;
    feeDues: number;
    feePayments: number;
    feeRefunds: number;
    ledgerExpenses: number;
    examMarks: number;
    transcriptArchive: number;
    auditLogs: number;
  };
}

export interface PortableRecoveryPackage {
  schemaVersion: string;
  exportedAt: string;
  integrityChecksum: string;
  manifest: DisasterRecoveryManifest;
  state: ErpState;
}

/**
 * Deterministic 64-bit FNV-1a hex checksum for portable disaster-recovery verification
 * (runs synchronously in both Node and Browser with zero crypto dependencies).
 */
export function computeIntegrityChecksum(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `CT-${part1}-${part2}`.toUpperCase();
}

export function buildDisasterRecoveryManifest(
  state: ErpState,
  activeTenant: Tenant,
  exportedAt = new Date().toISOString()
): DisasterRecoveryManifest {
  const counts = {
    departments: state.departments.length,
    students: state.students.length,
    employees: state.employees.length,
    subjects: state.subjects.length,
    feeDues: state.feeDues.length,
    feePayments: state.feePayments.length,
    feeRefunds: (state.feeRefunds ?? []).length,
    ledgerExpenses: state.ledgerExpenses.length,
    examMarks: state.examMarks.length,
    transcriptArchive: (state.transcriptArchive ?? []).length,
    auditLogs: state.auditLogs.length,
  };
  const totalProtectedRecords = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    tenantName: activeTenant.name,
    tenantShortCode: activeTenant.shortCode,
    academicYear: activeTenant.academicYear,
    totalProtectedRecords,
    counts,
  };
}

export function buildPortableRecoveryJson(
  state: ErpState,
  activeTenant: Tenant
): { filename: string; jsonText: string; pkg: PortableRecoveryPackage } {
  const exportedAt = new Date().toISOString();
  const manifest = buildDisasterRecoveryManifest(state, activeTenant, exportedAt);
  const stateJson = JSON.stringify(state);
  const integrityChecksum = computeIntegrityChecksum(stateJson);
  const pkg: PortableRecoveryPackage = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    integrityChecksum,
    manifest,
    state,
  };
  const dateStamp = exportedAt.slice(0, 10);
  return {
    filename: `${activeTenant.shortCode}_DisasterRecovery_${dateStamp}.json`,
    jsonText: JSON.stringify(pkg, null, 2),
    pkg,
  };
}

export function parsePortableRecoveryJson(
  rawJson: string
):
  | {
      ok: true;
      state: ErpState;
      checksumVerified: boolean;
      manifest?: DisasterRecoveryManifest;
    }
  | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.schemaVersion === BACKUP_SCHEMA_VERSION &&
      parsed.state &&
      typeof parsed.state === 'object'
    ) {
      const innerState = parsed.state as ErpState;
      if (!Array.isArray(innerState.tenants) || !Array.isArray(innerState.students)) {
        return { ok: false, error: 'Backup package is missing core institute or student tables.' };
      }
      const expected = computeIntegrityChecksum(JSON.stringify(innerState));
      const declared = String(parsed.integrityChecksum ?? '');
      if (declared && declared !== expected) {
        return {
          ok: false,
          error: `Backup integrity check failed (expected ${expected}, file says ${declared}). File may be truncated or tampered.`,
        };
      }
      return {
        ok: true,
        state: innerState,
        checksumVerified: declared === expected,
        manifest: parsed.manifest as DisasterRecoveryManifest | undefined,
      };
    }

    // Legacy raw ErpState JSON fallback
    const legacy = parsed as unknown as ErpState;
    if (!Array.isArray(legacy?.tenants) || !Array.isArray(legacy?.students)) {
      return {
        ok: false,
        error: 'Invalid backup file. Choose a ClassTurn ERP JSON recovery snapshot.',
      };
    }
    return { ok: true, state: legacy, checksumVerified: false };
  } catch {
    return { ok: false, error: 'Could not parse JSON recovery file. File may be corrupted.' };
  }
}

/**
 * Generates a human-readable, zero-vendor-lock-in Excel (.xlsx) workbook containing
 * all institute tables so the institution permanently owns its data even outside the software.
 */
export function buildFullCampusExcelArchive(
  state: ErpState,
  activeTenant: Tenant
): { filename: string; bytes: Uint8Array } {
  const wb = XLSX.utils.book_new();
  const exportedAt = new Date().toISOString();
  const manifest = buildDisasterRecoveryManifest(state, activeTenant, exportedAt);
  const deptMap = new Map(state.departments.map((d) => [d.id, d]));
  const studentMap = new Map(state.students.map((s) => [s.id, s]));

  // 00: Campus Summary
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { Field: 'Institute Name', Value: activeTenant.name },
      { Field: 'Short Code', Value: activeTenant.shortCode },
      { Field: 'Country / Currency', Value: `${activeTenant.countryName ?? 'India'} (${activeTenant.currencyCode ?? 'INR'})` },
      { Field: 'Academic Year', Value: activeTenant.academicYear },
      { Field: 'Exported At (UTC)', Value: exportedAt },
      { Field: 'Total Protected Records', Value: manifest.totalProtectedRecords },
      { Field: 'Departments / Grades', Value: manifest.counts.departments },
      { Field: 'Students Enrolled', Value: manifest.counts.students },
      { Field: 'Staff & Faculty', Value: manifest.counts.employees },
      { Field: 'Fee Ledgers', Value: manifest.counts.feeDues },
      { Field: 'Receipts Recorded', Value: manifest.counts.feePayments },
      { Field: 'Fee Refunds / Credit Notes', Value: manifest.counts.feeRefunds },
      { Field: 'Archived Historical Transcripts', Value: manifest.counts.transcriptArchive },
      { Field: 'Immutable Audit Logs', Value: manifest.counts.auditLogs },
    ]),
    '00_Summary'
  );

  // 01: Departments / Grades
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.departments.map((d) => ({
        Code: d.code,
        Name: d.name,
        HeadOrCoordinator: d.hodName,
        IntakeCapacity: d.intake,
      }))
    ),
    '01_Units_Branches'
  );

  // 02: Students SIS
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.students.map((s) => ({
        RollNo: s.pinOrRollNo,
        FullName: s.fullName,
        NationalOrGovtId: s.apaarId,
        Unit: deptMap.get(s.departmentId)?.code ?? s.departmentId,
        TermOrSem: s.semester,
        Section: s.section,
        DOB: s.dob,
        Status: s.status,
        CGPA: s.cgpa,
        Backlogs: s.backlogs,
        GuardianName: s.guardianName,
        GuardianPhone: s.guardianPhone,
        Email: s.email,
      }))
    ),
    '02_Students_SIS'
  );

  // 03: Staff & HR
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.employees.map((e) => ({
        EmployeeCode: e.employeeCode,
        FullName: e.fullName,
        Unit: deptMap.get(e.departmentId)?.code ?? e.departmentId,
        Designation: e.designation,
        Qualification: e.qualification,
        BasicSalary: e.basicSalary,
        JoiningDate: e.joiningDate,
        Email: e.email,
        Phone: e.phone,
        Active: e.isActive ? 'YES' : 'NO',
      }))
    ),
    '03_Staff_HR'
  );

  // 04: Subjects
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.subjects.map((sub) => ({
        Code: sub.code,
        Name: sub.name,
        Unit: deptMap.get(sub.departmentId)?.code ?? sub.departmentId,
        TermOrSem: sub.semester,
        Type: sub.subjectType,
        Credits: sub.credits,
        SyllabusPct: sub.syllabusProgressPct,
      }))
    ),
    '04_Subjects'
  );

  // 05: Fee Ledgers
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.feeDues.map((d) => {
        const st = studentMap.get(d.studentId);
        const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
        return {
          RollNo: st?.pinOrRollNo ?? d.studentId,
          StudentName: st?.fullName ?? '',
          FeeHead: d.categoryName,
          AmountDue: d.amountDue,
          ScholarshipOrGrant: d.concessionAmount,
          Fine: d.fineAmount,
          NetPayable: net,
          AmountPaid: d.amountPaid,
          Balance: Math.max(0, net - d.amountPaid),
          Status: d.status,
          DueDate: d.dueDate,
        };
      })
    ),
    '05_Fee_Ledgers'
  );

  // 06: Fee Receipts & Refunds
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      ...state.feePayments.map((p) => {
        const st = studentMap.get(p.studentId);
        return {
          Type: p.isReverted ? 'RECEIPT_REVERTED' : 'RECEIPT',
          VoucherOrReceiptNo: p.receiptNo,
          RollNo: st?.pinOrRollNo ?? p.studentId,
          StudentName: st?.fullName ?? '',
          Amount: p.amountPaid,
          Mode: p.paymentMode,
          Reference: p.referenceId ?? '',
          Date: p.paidAt,
          Notes: p.isReverted ? 'Reverted' : '',
        };
      }),
      ...(state.feeRefunds ?? []).map((r) => {
        const st = studentMap.get(r.studentId);
        return {
          Type: 'REFUND_CREDIT_NOTE',
          VoucherOrReceiptNo: r.voucherNo,
          RollNo: st?.pinOrRollNo ?? r.studentId,
          StudentName: st?.fullName ?? '',
          Amount: -r.amount,
          Mode: r.refundMode,
          Reference: r.referenceNo,
          Date: r.refundedAt,
          Notes: r.reason,
        };
      }),
    ]),
    '06_Receipts_Refunds'
  );

  // 07: Cashbook & Expenses
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.ledgerExpenses.map((ex) => ({
        VoucherNo: ex.voucherNo,
        Date: ex.expenseDate,
        Category: ex.category,
        Vendor: ex.vendorName,
        Amount: ex.amount,
        ExportedToTally: ex.tallyExported ? 'YES' : 'NO',
      }))
    ),
    '07_Cashbook'
  );

  // 08: Historical Transcript Archive
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (state.transcriptArchive ?? []).map((t) => ({
        AcademicYear: t.academicYear,
        TermOrSem: t.semester,
        RollNo: t.pinOrRollNo,
        StudentName: t.studentName,
        Unit: deptMap.get(t.departmentId)?.code ?? t.departmentId,
        CGPA: t.cgpa,
        AttendancePct: t.attendancePct,
        Outcome: t.outcome,
        ArchivedAt: t.archivedAt,
      }))
    ),
    '08_Transcript_Archive'
  );

  // 09: Audit Logs
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      state.auditLogs.map((a) => ({
        Timestamp: a.createdAt,
        ActorRole: a.actorRole,
        Wing: a.moduleWing,
        Action: a.action,
        Entity: a.entityTable,
        Summary: a.summary,
      }))
    ),
    '09_Audit_Logs'
  );

  const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const dateStamp = exportedAt.slice(0, 10);
  return {
    filename: `${activeTenant.shortCode}_FullCampus_MasterArchive_${dateStamp}.xlsx`,
    bytes: new Uint8Array(raw),
  };
}
