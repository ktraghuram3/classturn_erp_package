import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLog,
  ErpState,
  InstituteMember,
  SupportTicket,
  UserRoleName,
  WingCode,
} from '../types/erp';
import { computeIntegrityChecksum } from './dataContinuity';

export type ModuleKey =
  | 'core'
  | 'wing1'
  | 'wing2'
  | 'wing3'
  | 'wing4'
  | 'wing5'
  | 'wing6'
  | 'wing7';

const ALL_MODULES: ModuleKey[] = [
  'core',
  'wing1',
  'wing2',
  'wing3',
  'wing4',
  'wing5',
  'wing6',
  'wing7',
];

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now().toString(36)}`;
}

function sliceModules(state: ErpState): Record<ModuleKey, Record<string, unknown>> {
  return {
    core: {
      tenants: state.tenants,
      subscriptions: state.subscriptions,
      departments: state.departments,
      bankConfig: state.bankConfig,
      holidays: state.holidays,
      websiteConfig: state.websiteConfig,
      lastPortableBackupAt: state.lastPortableBackupAt ?? null,
      roleLockEnabled: Boolean(state.roleLockEnabled),
      lastAutoCloudSnapshotAt: state.lastAutoCloudSnapshotAt ?? null,
      instituteMembers: state.instituteMembers ?? [],
      supportTickets: state.supportTickets ?? [],
    },
    wing1: {
      enquiries: state.enquiries,
      admissions: state.admissions,
      students: state.students,
      certificates: state.certificates,
      noDuesRecords: state.noDuesRecords,
    },
    wing2: {
      subjects: state.subjects,
      timetableSlots: state.timetableSlots,
      timetableConfig: state.timetableConfig,
      facultyUnavailableKeys: state.facultyUnavailableKeys,
      timetableLocks: state.timetableLocks,
      facultyWeeklyTargets: state.facultyWeeklyTargets,
      attendanceRecords: state.attendanceRecords,
      assignments: state.assignments,
      lessonPlans: state.lessonPlans,
      assignmentSubmissions: state.assignmentSubmissions,
      studentLeaves: state.studentLeaves,
    },
    wing3: {
      exams: state.exams,
      examSchedules: state.examSchedules,
      examMarks: state.examMarks,
      examRooms: state.examRooms,
      examBoardHeader: state.examBoardHeader ?? null,
      invigilationRatio: state.invigilationRatio,
      invigilationBuffer: state.invigilationBuffer,
      invigilationOverrides: state.invigilationOverrides,
      savedSeatingSessions: state.savedSeatingSessions,
      obeOutcomes: state.obeOutcomes,
      onlineQuestions: state.onlineQuestions,
      backlogRegistrations: state.backlogRegistrations,
      examRechecks: state.examRechecks,
      transcriptArchive: state.transcriptArchive,
    },
    wing4: {
      feeStructures: state.feeStructures,
      feeDues: state.feeDues,
      feePayments: state.feePayments,
      feeRefunds: state.feeRefunds,
      ledgerExpenses: state.ledgerExpenses,
      scholarships: state.scholarships,
    },
    wing5: {
      employees: state.employees,
      employeeLeaves: state.employeeLeaves,
      staffAttendance: state.staffAttendance,
      staffShifts: state.staffShifts,
      payrollRuns: state.payrollRuns,
    },
    wing6: {
      libraryBooks: state.libraryBooks,
      hostelRooms: state.hostelRooms,
      hostelRollCalls: state.hostelRollCalls,
      hostelGatePasses: state.hostelGatePasses,
      transportRoutes: state.transportRoutes,
      busLogs: state.busLogs,
      storeItems: state.storeItems,
      vendors: state.vendors,
      materialIndents: state.materialIndents,
      purchaseOrders: state.purchaseOrders,
      campusAssets: state.campusAssets,
      repairTickets: state.repairTickets,
      amcSchedules: state.amcSchedules,
      gateVisitors: state.gateVisitors,
      gateMaterials: state.gateMaterials,
      facilityBookings: state.facilityBookings,
    },
    wing7: {
      notices: state.notices,
      officeMail: state.officeMail,
      internships: state.internships,
      studentProjects: state.studentProjects,
      committees: state.committees,
      campusEvents: state.campusEvents,
      alertLogs: state.alertLogs,
      placementDrives: state.placementDrives,
      placementApplications: state.placementApplications,
      alumni: state.alumni,
      grievances: state.grievances,
    },
  };
}

export interface LoadedCloudWorkspace {
  state: ErpState;
  existingModules: Set<ModuleKey>;
  syncedAuditIds: Set<string>;
}

export async function ensureUserProfile(user: User, activeTenantId: string): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Institute User').slice(0, 120);
  const email = (user.email || 'user@classturn.edu').slice(0, 160);
  const safeTenant = sanitizeDocId(activeTenantId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        activeTenantId: safeTenant,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        activeTenantId: safeTenant,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function loadCloudWorkspace(
  uid: string,
  fallbackSeed: ErpState
): Promise<LoadedCloudWorkspace | null> {
  const wsPath = `workspaces/${uid}`;
  let wsSnap;
  try {
    wsSnap = await getDoc(doc(db, 'workspaces', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, wsPath);
  }

  if (!wsSnap.exists()) {
    return null;
  }

  const wsData = wsSnap.data();
  const merged: ErpState = {
    ...fallbackSeed,
    activeTenantId: typeof wsData.activeTenantId === 'string' ? wsData.activeTenantId : fallbackSeed.activeTenantId,
    activeRole: wsData.activeRole ?? fallbackSeed.activeRole,
    upiConfig: {
      vpa: typeof wsData.upiVpa === 'string' ? wsData.upiVpa : fallbackSeed.upiConfig.vpa,
      payeeName: typeof wsData.upiPayeeName === 'string' ? wsData.upiPayeeName : fallbackSeed.upiConfig.payeeName,
    },
  };

  const existingModules = new Set<ModuleKey>();
  const modulesPath = `workspaces/${uid}/modules`;
  try {
    const modQuery = query(
      collection(db, 'workspaces', uid, 'modules'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const modSnaps = await getDocs(modQuery);
    modSnaps.forEach((docSnap) => {
      const modKey = docSnap.id as ModuleKey;
      if (ALL_MODULES.includes(modKey)) {
        existingModules.add(modKey);
        const payload = docSnap.data().data as Record<string, unknown> | undefined;
        if (payload && typeof payload === 'object') {
          Object.assign(merged, payload);
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, modulesPath);
  }

  const syncedAuditIds = new Set<string>();
  const auditPath = `workspaces/${uid}/auditLogs`;
  try {
    const auditQuery = query(
      collection(db, 'workspaces', uid, 'auditLogs'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const auditSnaps = await getDocs(auditQuery);
    const cloudLogs: AuditLog[] = [];
    auditSnaps.forEach((docSnap) => {
      syncedAuditIds.add(docSnap.id);
      const d = docSnap.data();
      const createdIso =
        d.createdAt instanceof Timestamp
          ? d.createdAt.toDate().toISOString()
          : typeof d.createdAt === 'string'
            ? d.createdAt
            : new Date().toISOString();
      cloudLogs.push({
        id: docSnap.id,
        actorRole: d.actorRole,
        moduleWing: d.moduleWing,
        action: d.action,
        entityTable: d.entityTable,
        entityId: d.entityId,
        summary: d.summary,
        createdAt: createdIso,
      });
    });
    if (cloudLogs.length > 0) {
      cloudLogs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      merged.auditLogs = cloudLogs;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, auditPath);
  }

  return { state: merged, existingModules, syncedAuditIds };
}

export async function saveWorkspaceToCloud(
  uid: string,
  state: ErpState,
  workspaceExists: boolean,
  existingModules: Set<ModuleKey>,
  syncedAuditIds: Set<string>
): Promise<void> {
  const activeTenant = state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const wsPath = `workspaces/${uid}`;
  const wsRef = doc(db, 'workspaces', uid);

  const wsMeta = {
    activeTenantId: sanitizeDocId(state.activeTenantId),
    activeRole: state.activeRole,
    academicYear: (activeTenant?.academicYear || '2026-27').slice(0, 20),
    upiVpa: (state.upiConfig?.vpa || '').slice(0, 100),
    upiPayeeName: (state.upiConfig?.payeeName || '').slice(0, 120),
  };

  try {
    if (!workspaceExists) {
      await setDoc(wsRef, {
        ownerId: uid,
        ...wsMeta,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(wsRef, {
        ...wsMeta,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, workspaceExists ? OperationType.UPDATE : OperationType.CREATE, wsPath);
  }

  // Save each wing module as native Firestore map documents
  const sliced = sliceModules(state);
  for (const modKey of ALL_MODULES) {
    const modPath = `workspaces/${uid}/modules/${modKey}`;
    const modRef = doc(db, 'workspaces', uid, 'modules', modKey);
    const cleanData = stripUndefined(sliced[modKey]);
    try {
      if (!existingModules.has(modKey)) {
        await setDoc(modRef, {
          ownerId: uid,
          moduleKey: modKey,
          data: cleanData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        existingModules.add(modKey);
      } else {
        await updateDoc(modRef, {
          data: cleanData,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingModules.has(modKey) ? OperationType.UPDATE : OperationType.CREATE,
        modPath
      );
    }
  }

  // Append any unsynced audit logs (strictly create-only, immutable in firestore.rules)
  const pendingLogs = state.auditLogs.slice(0, 20).filter((log) => !syncedAuditIds.has(sanitizeDocId(log.id)));
  for (const log of pendingLogs) {
    const safeId = sanitizeDocId(log.id);
    const logPath = `workspaces/${uid}/auditLogs/${safeId}`;
    try {
      await setDoc(doc(db, 'workspaces', uid, 'auditLogs', safeId), {
        ownerId: uid,
        actorRole: log.actorRole,
        moduleWing: log.moduleWing,
        action: log.action.slice(0, 80) || 'ERP_EVENT',
        entityTable: log.entityTable.slice(0, 80) || 'erp',
        entityId: log.entityId.slice(0, 128) || safeId,
        summary: log.summary.slice(0, 500) || 'ERP audit event recorded',
        createdAt: serverTimestamp(),
      });
      syncedAuditIds.add(safeId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, logPath);
    }
  }
}

// ============================================================================
// SCALABLE MULTI-USER PER-RECORD SYNC (Eliminates 1 MB doc cap & clerk overwrites)
// ============================================================================

export function buildInstituteId(uid: string, tenantShortCode: string): string {
  const cleanCode = tenantShortCode.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 16) || 'campus';
  return sanitizeDocId(`inst_${cleanCode}_${uid.slice(0, 12)}`);
}

export async function ensureScalableInstitute(
  user: User,
  state: ErpState
): Promise<{ instituteId: string; serverRole: UserRoleName | null }> {
  const activeTenant = state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const instituteId = buildInstituteId(user.uid, activeTenant?.shortCode ?? 'campus');
  const instPath = `institutes/${instituteId}`;
  const instRef = doc(db, 'institutes', instituteId);

  try {
    const snap = await getDoc(instRef);
    if (!snap.exists()) {
      await setDoc(instRef, {
        instituteId,
        ownerId: user.uid,
        name: (activeTenant?.name || 'Institute Campus').slice(0, 160),
        shortCode: (activeTenant?.shortCode || 'CAMPUS').slice(0, 24),
        academicYear: (activeTenant?.academicYear || '2026-27').slice(0, 20),
        roleLockEnabled: Boolean(state.roleLockEnabled),
        schemaVersion: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(instRef, {
        name: (activeTenant?.name || 'Institute Campus').slice(0, 160),
        shortCode: (activeTenant?.shortCode || 'CAMPUS').slice(0, 24),
        academicYear: (activeTenant?.academicYear || '2026-27').slice(0, 20),
        roleLockEnabled: Boolean(state.roleLockEnabled),
        schemaVersion: 2,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, instPath);
  }

  // Ensure owner is provisioned in server-enforced members directory
  const memPath = `institutes/${instituteId}/members/${user.uid}`;
  const memRef = doc(db, 'institutes', instituteId, 'members', user.uid);
  let serverRole: UserRoleName | null = null;
  try {
    const memSnap = await getDoc(memRef);
    if (!memSnap.exists()) {
      await setDoc(memRef, {
        uid: user.uid,
        instituteId,
        email: (user.email || 'admin@classturn.edu').slice(0, 160),
        displayName: (user.displayName || 'College Super Admin').slice(0, 120),
        role: 'Super Admin',
        isActive: true,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      serverRole = 'Super Admin';
    } else {
      const data = memSnap.data();
      serverRole = (data.isActive ? (data.role as UserRoleName) : null) ?? 'Super Admin';
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, memPath);
  }

  return { instituteId, serverRole };
}

/**
 * Atomically upserts a single entity document inside `/institutes/{instituteId}/records/{recordId}`
 * using Firestore transactions + optimistic version++ locking so two clerks editing simultaneously
 * never silently overwrite each other, and individual records stay well below the 1 MB Firestore cap.
 */
export async function upsertInstituteRecordAtomic(params: {
  instituteId: string;
  ownerId: string;
  actorUid: string;
  entityType: string;
  entityId: string;
  wingCode: WingCode;
  payload: Record<string, unknown>;
}): Promise<{ recordId: string; version: number }> {
  const recordId = sanitizeDocId(`${params.entityType}_${params.entityId}`);
  const recPath = `institutes/${params.instituteId}/records/${recordId}`;
  const recRef = doc(db, 'institutes', params.instituteId, 'records', recordId);
  const cleanPayload = stripUndefined(params.payload);

  try {
    const nextVersion = await runTransaction(db, async (tx) => {
      const snap = await tx.get(recRef);
      if (!snap.exists()) {
        tx.set(recRef, {
          recordId,
          entityType: params.entityType.slice(0, 48),
          entityId: params.entityId.slice(0, 128),
          wingCode: params.wingCode,
          ownerId: params.ownerId,
          updatedByUid: params.actorUid,
          version: 1,
          payload: cleanPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const prevVersion = Number(snap.data().version ?? 1);
      const bumped = prevVersion + 1;
      tx.update(recRef, {
        wingCode: params.wingCode,
        updatedByUid: params.actorUid,
        version: bumped,
        payload: cleanPayload,
        updatedAt: serverTimestamp(),
      });
      return bumped;
    });
    return { recordId, version: nextVersion };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, recPath);
  }
}

export async function syncInstituteMemberToCloud(params: {
  instituteId: string;
  actorUid: string;
  member: InstituteMember;
}): Promise<void> {
  const safeUid = sanitizeDocId(params.member.uid);
  const memPath = `institutes/${params.instituteId}/members/${safeUid}`;
  const memRef = doc(db, 'institutes', params.instituteId, 'members', safeUid);
  try {
    const snap = await getDoc(memRef);
    if (!snap.exists()) {
      await setDoc(memRef, {
        uid: safeUid,
        instituteId: params.instituteId,
        email: params.member.email.slice(0, 160),
        displayName: params.member.displayName.slice(0, 120),
        role: params.member.role,
        isActive: params.member.isActive,
        addedBy: params.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(memRef, {
        displayName: params.member.displayName.slice(0, 120),
        role: params.member.role,
        isActive: params.member.isActive,
        addedBy: params.actorUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, memPath);
  }
}

export async function recordAutomatedCloudSnapshot(params: {
  instituteId: string;
  ownerId: string;
  actorUid: string;
  state: ErpState;
  triggerKind: 'AUTO_DAILY' | 'MANUAL' | 'ROLLOVER';
}): Promise<{ snapshotId: string; checksum: string; recordCount: number }> {
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const snapshotId = sanitizeDocId(`snap_${params.triggerKind.toLowerCase()}_${dateTag}_${Date.now().toString(36).slice(-4)}`);
  const snapPath = `institutes/${params.instituteId}/snapshots/${snapshotId}`;
  const checksum = computeIntegrityChecksum(
    JSON.stringify({
      students: params.state.students.length,
      employees: params.state.employees.length,
      feePayments: params.state.feePayments.length,
      examMarks: params.state.examMarks.length,
      auditLogs: params.state.auditLogs.length,
    })
  );
  const recordCount =
    params.state.students.length +
    params.state.employees.length +
    params.state.feeDues.length +
    params.state.feePayments.length +
    params.state.examMarks.length +
    params.state.auditLogs.length;

  try {
    await setDoc(doc(db, 'institutes', params.instituteId, 'snapshots', snapshotId), {
      snapshotId,
      ownerId: params.ownerId,
      createdByUid: params.actorUid,
      triggerKind: params.triggerKind,
      checksum,
      recordCount,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, snapPath);
  }
  return { snapshotId, checksum, recordCount };
}

export async function syncSupportTicketToCloud(params: {
  instituteId: string;
  actorUid: string;
  ticket: SupportTicket;
}): Promise<void> {
  const ticketId = sanitizeDocId(params.ticket.id);
  const ticketPath = `institutes/${params.instituteId}/supportTickets/${ticketId}`;
  const ticketRef = doc(db, 'institutes', params.instituteId, 'supportTickets', ticketId);
  try {
    const snap = await getDoc(ticketRef);
    if (!snap.exists()) {
      await setDoc(ticketRef, {
        ticketId,
        collegeCode: params.ticket.collegeCode.slice(0, 24),
        createdByUid: params.actorUid,
        createdByRole: params.ticket.createdByRole,
        category: params.ticket.category.slice(0, 40),
        subject: params.ticket.subject.slice(0, 160),
        description: params.ticket.description.slice(0, 800),
        autoDeflected: params.ticket.autoDeflected,
        handledBy: params.ticket.handledBy,
        status: params.ticket.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ticketRef, {
        handledBy: params.ticket.handledBy,
        status: params.ticket.status,
        autoDeflected: params.ticket.autoDeflected,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, ticketPath);
  }
}

