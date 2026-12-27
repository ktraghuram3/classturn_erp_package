import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AttendancePunch,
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

export const ALL_MODULES: ModuleKey[] = [
  'core',
  'wing1',
  'wing2',
  'wing3',
  'wing4',
  'wing5',
  'wing6',
  'wing7',
];

const STAFF_WRITE_ROLES = new Set<UserRoleName>([
  'Super Admin',
  'Principal',
  'HOD',
  'Faculty',
  'Exam Cell',
  'Admissions',
  'Accounts',
  'HR',
  'Placement',
  'Librarian',
  'Warden',
  'Transport',
  'Security',
  'Stores',
  'Maintenance',
  'Staff',
]);

export function isStaffWritableRole(role: UserRoleName): boolean {
  return STAFF_WRITE_ROLES.has(role);
}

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

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now().toString(36)}`;
}

function sanitizeMembersForCloud(members: InstituteMember[] | undefined): Omit<InstituteMember, 'password'>[] {
  return (members ?? []).map((member) => {
    const { password: _omitPassword, ...safe } = member;
    return safe;
  });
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
      instituteMembers: sanitizeMembersForCloud(state.instituteMembers),
      supportTickets: state.supportTickets ?? [],
      biometricProfiles: (state.biometricProfiles ?? []).slice(0, 300),
      geofenceZones: (state.geofenceZones ?? []).slice(0, 20),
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
      attendancePunches: (state.attendancePunches ?? []).slice(0, 200),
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

export function computeModuleHashes(state: ErpState): Record<ModuleKey, string> {
  const sliced = sliceModules(state);
  const hashes = {} as Record<ModuleKey, string>;
  for (const modKey of ALL_MODULES) {
    hashes[modKey] = computeIntegrityChecksum(JSON.stringify(stripUndefined(sliced[modKey])));
  }
  return hashes;
}

export interface LoadedCloudWorkspace {
  state: ErpState;
  existingModules: Set<ModuleKey>;
  syncedAuditIds: Set<string>;
}

export interface CloudMemberInvite {
  inviteId: string;
  instituteId: string;
  instituteName: string;
  shortCode: string;
  ownerId: string;
  emailLower: string;
  displayName: string;
  role: UserRoleName;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  invitedByUid: string;
  claimedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResolvedCloudInstitute {
  instituteId: string;
  ownerId: string;
  instituteName: string;
  shortCode: string;
  serverRole: UserRoleName;
  isStaffWritable: boolean;
  joinedViaInvite: boolean;
  state: ErpState;
  existingModules: Set<ModuleKey>;
  moduleHashes: Record<ModuleKey, string>;
  syncedAuditIds: Set<string>;
}

export async function ensureUserProfile(
  user: User,
  activeTenantId: string,
  activeInstituteId?: string
): Promise<{ activeInstituteId: string | null }> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Institute User').slice(0, 120);
  const email = (user.email || 'user@classturn.edu').toLowerCase().slice(0, 160);
  const safeTenant = sanitizeDocId(activeTenantId);
  const safeInstitute =
    activeInstituteId !== undefined
      ? activeInstituteId.trim()
        ? sanitizeDocId(activeInstituteId)
        : ''
      : undefined;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        activeTenantId: safeTenant,
        activeInstituteId: safeInstitute ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { activeInstituteId: safeInstitute || null };
    }

    const prevInst =
      typeof snap.data().activeInstituteId === 'string' && snap.data().activeInstituteId.trim().length > 0
        ? (snap.data().activeInstituteId as string)
        : null;
    const nextInst = safeInstitute !== undefined ? safeInstitute : (prevInst ?? '');

    await updateDoc(ref, {
      displayName,
      email,
      activeTenantId: safeTenant,
      activeInstituteId: nextInst,
      updatedAt: serverTimestamp(),
    });
    return { activeInstituteId: nextInst || null };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function findPendingInvitesForEmail(email: string): Promise<CloudMemberInvite[]> {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) return [];
  const invPath = 'memberInvites';
  try {
    const q = query(
      collection(db, 'memberInvites'),
      where('emailLower', '==', emailLower),
      limit(10)
    );
    const snaps = await getDocs(q);
    const list: CloudMemberInvite[] = [];
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.status !== 'PENDING') return;
      list.push({
        inviteId: String(d.inviteId ?? docSnap.id),
        instituteId: String(d.instituteId ?? ''),
        instituteName: String(d.instituteName ?? 'Campus Institute'),
        shortCode: String(d.shortCode ?? 'CAMPUS'),
        ownerId: String(d.ownerId ?? ''),
        emailLower: String(d.emailLower ?? emailLower),
        displayName: String(d.displayName ?? emailLower.split('@')[0]),
        role: (d.role as UserRoleName) ?? 'Staff',
        status: 'PENDING',
        invitedByUid: String(d.invitedByUid ?? ''),
        claimedByUid: String(d.claimedByUid ?? ''),
        createdAt:
          d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAt:
          d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
      });
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, invPath);
  }
}

/**
 * Atomically claims a PENDING invite using a single Firestore batch:
 * 1) Creates /institutes/{instituteId}/members/{user.uid} with the invite's exact server-enforced role
 * 2) Transitions /memberInvites/{inviteId} to status='ACCEPTED' & claimedByUid=user.uid
 */
export async function claimMemberInviteAtomic(
  user: User,
  invite: CloudMemberInvite
): Promise<void> {
  const emailLower = (user.email || invite.emailLower).trim().toLowerCase().slice(0, 160);
  const displayName = (user.displayName || invite.displayName || emailLower.split('@')[0]).slice(0, 120);
  const memRef = doc(db, 'institutes', invite.instituteId, 'members', user.uid);
  const invRef = doc(db, 'memberInvites', invite.inviteId);
  const batchPath = `institutes/${invite.instituteId}/members/${user.uid}`;

  try {
    const batch = writeBatch(db);
    batch.set(memRef, {
      uid: user.uid,
      instituteId: invite.instituteId,
      email: emailLower,
      displayName,
      role: invite.role,
      isActive: true,
      addedBy: invite.invitedByUid,
      inviteId: invite.inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(invRef, {
      status: 'ACCEPTED',
      claimedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, batchPath);
  }
}

export async function createCloudMemberInvite(params: {
  instituteId: string;
  instituteName: string;
  shortCode: string;
  ownerId: string;
  invitedByUid: string;
  email: string;
  displayName: string;
  role: UserRoleName;
}): Promise<CloudMemberInvite> {
  const emailLower = params.email.trim().toLowerCase().slice(0, 160);
  const cleanName = params.displayName.trim().slice(0, 120) || emailLower.split('@')[0] || 'Campus Member';
  const cleanCode = params.shortCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 24) || 'CAMPUS';
  const inviteId = sanitizeDocId(
    `inv_${cleanCode.toLowerCase().slice(0, 10)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const invPath = `memberInvites/${inviteId}`;
  const invRef = doc(db, 'memberInvites', inviteId);

  try {
    await setDoc(invRef, {
      inviteId,
      instituteId: params.instituteId,
      instituteName: (params.instituteName || 'Campus Institute').slice(0, 160),
      shortCode: cleanCode.length >= 2 ? cleanCode : 'CM',
      ownerId: params.ownerId,
      emailLower,
      displayName: cleanName,
      role: params.role,
      status: 'PENDING',
      invitedByUid: params.invitedByUid,
      claimedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      inviteId,
      instituteId: params.instituteId,
      instituteName: (params.instituteName || 'Campus Institute').slice(0, 160),
      shortCode: cleanCode.length >= 2 ? cleanCode : 'CM',
      ownerId: params.ownerId,
      emailLower,
      displayName: cleanName,
      role: params.role,
      status: 'PENDING',
      invitedByUid: params.invitedByUid,
      claimedByUid: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, invPath);
  }
}

export async function revokeCloudMemberInvite(inviteId: string): Promise<void> {
  const safeId = sanitizeDocId(inviteId);
  const invPath = `memberInvites/${safeId}`;
  try {
    await updateDoc(doc(db, 'memberInvites', safeId), {
      status: 'REVOKED',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, invPath);
  }
}

export async function listOwnerInstituteInvites(
  ownerId: string,
  instituteId: string
): Promise<CloudMemberInvite[]> {
  const invPath = 'memberInvites';
  try {
    const q = query(
      collection(db, 'memberInvites'),
      where('ownerId', '==', ownerId),
      limit(100)
    );
    const snaps = await getDocs(q);
    const out: CloudMemberInvite[] = [];
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.instituteId !== instituteId) return;
      out.push({
        inviteId: String(d.inviteId ?? docSnap.id),
        instituteId: String(d.instituteId ?? instituteId),
        instituteName: String(d.instituteName ?? ''),
        shortCode: String(d.shortCode ?? ''),
        ownerId: String(d.ownerId ?? ownerId),
        emailLower: String(d.emailLower ?? ''),
        displayName: String(d.displayName ?? ''),
        role: (d.role as UserRoleName) ?? 'Staff',
        status: (d.status as 'PENDING' | 'ACCEPTED' | 'REVOKED') ?? 'PENDING',
        invitedByUid: String(d.invitedByUid ?? ''),
        claimedByUid: String(d.claimedByUid ?? ''),
        createdAt:
          d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAt:
          d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
      });
    });
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, invPath);
  }
}

export async function loadSharedInstituteWorkspace(
  instituteId: string,
  fallbackSeed: ErpState
): Promise<{
  state: ErpState;
  ownerId: string;
  instituteName: string;
  shortCode: string;
  existingModules: Set<ModuleKey>;
  moduleHashes: Record<ModuleKey, string>;
  syncedAuditIds: Set<string>;
} | null> {
  const instPath = `institutes/${instituteId}`;
  let instSnap;
  try {
    instSnap = await getDoc(doc(db, 'institutes', instituteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, instPath);
  }

  if (!instSnap.exists()) {
    return null;
  }

  const instData = instSnap.data();
  const merged: ErpState = {
    ...fallbackSeed,
    activeTenantId:
      typeof instData.activeTenantId === 'string' && instData.activeTenantId.length > 0
        ? instData.activeTenantId
        : fallbackSeed.activeTenantId,
    roleLockEnabled:
      typeof instData.roleLockEnabled === 'boolean'
        ? instData.roleLockEnabled
        : fallbackSeed.roleLockEnabled,
    upiConfig: {
      vpa: typeof instData.upiVpa === 'string' ? instData.upiVpa : fallbackSeed.upiConfig.vpa,
      payeeName:
        typeof instData.upiPayeeName === 'string'
          ? instData.upiPayeeName
          : fallbackSeed.upiConfig.payeeName,
    },
  };

  const existingModules = new Set<ModuleKey>();
  const modulesPath = `institutes/${instituteId}/modules`;
  try {
    const modQuery = query(collection(db, 'institutes', instituteId, 'modules'), limit(16));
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

  // Load recent immutable audit logs for staff members (students/parents skip silently)
  const syncedAuditIds = new Set<string>();
  try {
    const auditQuery = query(collection(db, 'institutes', instituteId, 'auditLogs'), limit(50));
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
  } catch {
    // Non-staff roles (Student/Parent) do not have auditLogs list access; ignore gracefully
  }

  return {
    state: merged,
    ownerId: String(instData.ownerId ?? ''),
    instituteName: String(instData.name ?? 'Campus Institute'),
    shortCode: String(instData.shortCode ?? 'CAMPUS'),
    existingModules,
    moduleHashes: computeModuleHashes(merged),
    syncedAuditIds,
  };
}

/**
 * Differential multi-user saver: writes ONLY modules whose content hash changed since last sync,
 * dramatically cutting Firestore write units and preventing Clerk A (Fees) from overwriting Clerk B (Attendance).
 */
export async function saveInstituteModulesToCloud(params: {
  instituteId: string;
  actorUid: string;
  state: ErpState;
  existingModules: Set<ModuleKey>;
  previousHashes: Record<ModuleKey, string>;
  syncedAuditIds: Set<string>;
  isCollegeAdmin: boolean;
  forceAll?: boolean;
}): Promise<{ nextHashes: Record<ModuleKey, string>; writtenModules: ModuleKey[] }> {
  const activeTenant =
    params.state.tenants.find((t) => t.id === params.state.activeTenantId) ?? params.state.tenants[0];
  const sliced = sliceModules(params.state);
  const nextHashes: Record<ModuleKey, string> = { ...params.previousHashes };
  const writtenModules: ModuleKey[] = [];

  if (params.isCollegeAdmin) {
    const instPath = `institutes/${params.instituteId}`;
    const shortCodeClean = (activeTenant?.shortCode || 'CAMPUS').slice(0, 24);
    try {
      await updateDoc(doc(db, 'institutes', params.instituteId), {
        name: (activeTenant?.name || 'Institute Campus').slice(0, 160),
        shortCode: shortCodeClean.length >= 2 ? shortCodeClean : 'CM',
        academicYear: (activeTenant?.academicYear || '2026-27').slice(0, 20),
        roleLockEnabled: Boolean(params.state.roleLockEnabled),
        schemaVersion: 3,
        activeTenantId: sanitizeDocId(params.state.activeTenantId),
        upiVpa: (params.state.upiConfig?.vpa || '').slice(0, 100),
        upiPayeeName: (params.state.upiConfig?.payeeName || '').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, instPath);
    }
  }

  for (const modKey of ALL_MODULES) {
    const cleanData = stripUndefined(sliced[modKey]);
    const currentHash = computeIntegrityChecksum(JSON.stringify(cleanData));
    const alreadyExists = params.existingModules.has(modKey);
    if (!params.forceAll && alreadyExists && params.previousHashes[modKey] === currentHash) {
      continue;
    }

    const modPath = `institutes/${params.instituteId}/modules/${modKey}`;
    const modRef = doc(db, 'institutes', params.instituteId, 'modules', modKey);
    try {
      if (!alreadyExists) {
        await setDoc(modRef, {
          instituteId: params.instituteId,
          moduleKey: modKey,
          updatedByUid: params.actorUid,
          data: cleanData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        params.existingModules.add(modKey);
      } else {
        await updateDoc(modRef, {
          updatedByUid: params.actorUid,
          data: cleanData,
          updatedAt: serverTimestamp(),
        });
      }
      nextHashes[modKey] = currentHash;
      writtenModules.push(modKey);
    } catch (err) {
      handleFirestoreError(err, alreadyExists ? OperationType.UPDATE : OperationType.CREATE, modPath);
    }
  }

  // Append any unsynced audit logs into /institutes/{instituteId}/auditLogs (create-only immutable)
  const pendingLogs = params.state.auditLogs
    .slice(0, 15)
    .filter((log) => !params.syncedAuditIds.has(sanitizeDocId(log.id)));
  for (const log of pendingLogs) {
    const safeId = sanitizeDocId(log.id);
    const logPath = `institutes/${params.instituteId}/auditLogs/${safeId}`;
    try {
      await setDoc(doc(db, 'institutes', params.instituteId, 'auditLogs', safeId), {
        ownerId: params.actorUid,
        actorRole: log.actorRole,
        moduleWing: log.moduleWing,
        action: log.action.slice(0, 80) || 'ERP_EVENT',
        entityTable: log.entityTable.slice(0, 80) || 'erp',
        entityId: log.entityId.slice(0, 128) || safeId,
        summary: log.summary.slice(0, 500) || 'ERP audit event recorded',
        createdAt: serverTimestamp(),
      });
      params.syncedAuditIds.add(safeId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, logPath);
    }
  }

  return { nextHashes, writtenModules };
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
    activeTenantId:
      typeof wsData.activeTenantId === 'string' ? wsData.activeTenantId : fallbackSeed.activeTenantId,
    activeRole: wsData.activeRole ?? fallbackSeed.activeRole,
    upiConfig: {
      vpa: typeof wsData.upiVpa === 'string' ? wsData.upiVpa : fallbackSeed.upiConfig.vpa,
      payeeName:
        typeof wsData.upiPayeeName === 'string'
          ? wsData.upiPayeeName
          : fallbackSeed.upiConfig.payeeName,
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

  const pendingLogs = state.auditLogs
    .slice(0, 20)
    .filter((log) => !syncedAuditIds.has(sanitizeDocId(log.id)));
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
// SCALABLE MULTI-USER PER-RECORD SYNC & RESOLUTION
// ============================================================================

export function buildInstituteId(uid: string, tenantShortCode: string): string {
  const cleanCode = tenantShortCode.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 16) || 'campus';
  return sanitizeDocId(`inst_${cleanCode}_${uid.slice(0, 12)}`);
}

export async function createOrLoadOwnedInstitute(
  user: User,
  seedState: ErpState
): Promise<{ instituteId: string; ownerId: string; serverRole: UserRoleName; isNewlyCreated: boolean }> {
  // 1) Query institutes owned by this user (safe list rule: ownerId == request.auth.uid)
  const ownedQ = query(collection(db, 'institutes'), where('ownerId', '==', user.uid), limit(5));
  const ownedSnaps = await getDocs(ownedQ);

  if (!ownedSnaps.empty) {
    const existingDoc = ownedSnaps.docs[0];
    const instituteId = existingDoc.id;
    const memRef = doc(db, 'institutes', instituteId, 'members', user.uid);
    const memSnap = await getDoc(memRef);
    let serverRole: UserRoleName = 'Super Admin';
    if (!memSnap.exists()) {
      await setDoc(memRef, {
        uid: user.uid,
        instituteId,
        email: (user.email || 'admin@classturn.edu').toLowerCase().slice(0, 160),
        displayName: (user.displayName || 'College Super Admin').slice(0, 120),
        role: 'Super Admin',
        isActive: true,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = memSnap.data();
      serverRole = (data.isActive ? (data.role as UserRoleName) : 'Super Admin') ?? 'Super Admin';
    }
    return { instituteId, ownerId: user.uid, serverRole, isNewlyCreated: false };
  }

  // 2) Create brand-new scalable institute + owner membership doc
  const activeTenant = seedState.tenants.find((t) => t.id === seedState.activeTenantId) ?? seedState.tenants[0];
  const shortCodeRaw = (activeTenant?.shortCode || 'CAMPUS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 24);
  const shortCode = shortCodeRaw.length >= 2 ? shortCodeRaw : 'CM';
  const instituteId = buildInstituteId(user.uid, shortCode);
  const instRef = doc(db, 'institutes', instituteId);

  await setDoc(instRef, {
    instituteId,
    ownerId: user.uid,
    name: (activeTenant?.name || 'Institute Campus').slice(0, 160),
    shortCode,
    academicYear: (activeTenant?.academicYear || '2026-27').slice(0, 20),
    roleLockEnabled: Boolean(seedState.roleLockEnabled),
    schemaVersion: 3,
    activeTenantId: sanitizeDocId(seedState.activeTenantId),
    upiVpa: (seedState.upiConfig?.vpa || '').slice(0, 100),
    upiPayeeName: (seedState.upiConfig?.payeeName || '').slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'institutes', instituteId, 'members', user.uid), {
    uid: user.uid,
    instituteId,
    email: (user.email || 'admin@classturn.edu').toLowerCase().slice(0, 160),
    displayName: (user.displayName || 'College Super Admin').slice(0, 120),
    role: 'Super Admin',
    isActive: true,
    addedBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { instituteId, ownerId: user.uid, serverRole: 'Super Admin', isNewlyCreated: true };
}

/**
 * Full multi-device cloud resolution flow executed when any verified user signs in:
 * 1) Checks /memberInvites for PENDING invites addressed to user.email -> atomically joins that college!
 * 2) Otherwise checks /users/{uid}.activeInstituteId -> verifies active membership & loads shared college modules!
 * 3) Otherwise checks /institutes owned by user.uid (or migrates legacy /workspaces/{uid}) -> creates/loads owner institute!
 */
export async function resolveUserCloudInstitute(
  user: User,
  localState: ErpState,
  blankFallback: ErpState
): Promise<ResolvedCloudInstitute> {
  const profile = await ensureUserProfile(user, localState.activeTenantId);
  const userEmail = (user.email || '').trim().toLowerCase();

  // Step 1: Check if there is a PENDING invite for this verified email
  let targetInstituteId = profile.activeInstituteId;
  let joinedViaInvite = false;
  let resolvedRole: UserRoleName | null = null;

  if (userEmail) {
    const pendingInvites = await findPendingInvitesForEmail(userEmail);
    if (pendingInvites.length > 0) {
      const invite = pendingInvites[0];
      // Check if already a member doc (e.g., retry) before claiming
      const existingMem = await getDoc(doc(db, 'institutes', invite.instituteId, 'members', user.uid));
      if (!existingMem.exists()) {
        await claimMemberInviteAtomic(user, invite);
      }
      targetInstituteId = invite.instituteId;
      resolvedRole = invite.role;
      joinedViaInvite = true;
      await ensureUserProfile(user, localState.activeTenantId, targetInstituteId);
    }
  }

  // Step 2: If bound to an institute (returning invited staff OR returning owner), verify membership & load shared modules
  if (targetInstituteId) {
    try {
      const memSnap = await getDoc(doc(db, 'institutes', targetInstituteId, 'members', user.uid));
      const isActiveMember = memSnap.exists() && memSnap.data().isActive === true;
      const loaded = await loadSharedInstituteWorkspace(targetInstituteId, blankFallback);
      if (loaded && (loaded.ownerId === user.uid || isActiveMember)) {
        const finalRole: UserRoleName =
          resolvedRole ??
          (isActiveMember ? (memSnap.data().role as UserRoleName) : 'Super Admin');

        // If this user is the owner and institute has 0 modules yet, seed it from localState (or legacy workspace)
        if (loaded.existingModules.size === 0 && loaded.ownerId === user.uid) {
          let seedToWrite = localState;
          try {
            const legacy = await loadCloudWorkspace(user.uid, blankFallback);
            if (legacy && legacy.existingModules.size > 0) {
              seedToWrite = legacy.state;
            }
          } catch {
            // No legacy workspace
          }
          const { nextHashes } = await saveInstituteModulesToCloud({
            instituteId: targetInstituteId,
            actorUid: user.uid,
            state: seedToWrite,
            existingModules: loaded.existingModules,
            previousHashes: {} as Record<ModuleKey, string>,
            syncedAuditIds: loaded.syncedAuditIds,
            isCollegeAdmin: true,
            forceAll: true,
          });
          return {
            instituteId: targetInstituteId,
            ownerId: loaded.ownerId,
            instituteName: loaded.instituteName,
            shortCode: loaded.shortCode,
            serverRole: finalRole,
            isStaffWritable: isStaffWritableRole(finalRole),
            joinedViaInvite,
            state: { ...seedToWrite, activeRole: finalRole },
            existingModules: loaded.existingModules,
            moduleHashes: nextHashes,
            syncedAuditIds: loaded.syncedAuditIds,
          };
        }

        // Keep joined member synced in core.instituteMembers status if staff writable
        const mergedState: ErpState = {
          ...loaded.state,
          activeRole: finalRole,
        };
        return {
          instituteId: targetInstituteId,
          ownerId: loaded.ownerId,
          instituteName: loaded.instituteName,
          shortCode: loaded.shortCode,
          serverRole: finalRole,
          isStaffWritable: isStaffWritableRole(finalRole),
          joinedViaInvite,
          state: mergedState,
          existingModules: loaded.existingModules,
          moduleHashes: loaded.moduleHashes,
          syncedAuditIds: loaded.syncedAuditIds,
        };
      }
    } catch {
      // Bound institute may have been revoked or inaccessible; fall through to owned institute check
    }
  }

  // Step 3: Owner flow — find owned institute or create a fresh one (migrating legacy /workspaces/{uid} if present)
  let initialStateForOwner = localState;
  try {
    const legacy = await loadCloudWorkspace(user.uid, blankFallback);
    if (legacy && legacy.existingModules.size > 0 && localState.students.length === 0 && localState.departments.length === 0) {
      initialStateForOwner = legacy.state;
    }
  } catch {
    // No legacy workspace to migrate
  }

  const owned = await createOrLoadOwnedInstitute(user, initialStateForOwner);
  await ensureUserProfile(user, initialStateForOwner.activeTenantId, owned.instituteId);

  const loadedOwned = await loadSharedInstituteWorkspace(owned.instituteId, blankFallback);
  if (loadedOwned && loadedOwned.existingModules.size > 0) {
    return {
      instituteId: owned.instituteId,
      ownerId: owned.ownerId,
      instituteName: loadedOwned.instituteName,
      shortCode: loadedOwned.shortCode,
      serverRole: owned.serverRole,
      isStaffWritable: isStaffWritableRole(owned.serverRole),
      joinedViaInvite: false,
      state: { ...loadedOwned.state, activeRole: owned.serverRole },
      existingModules: loadedOwned.existingModules,
      moduleHashes: loadedOwned.moduleHashes,
      syncedAuditIds: loadedOwned.syncedAuditIds,
    };
  }

  const existingModules = new Set<ModuleKey>();
  const syncedAuditIds = new Set<string>();
  const { nextHashes } = await saveInstituteModulesToCloud({
    instituteId: owned.instituteId,
    actorUid: user.uid,
    state: initialStateForOwner,
    existingModules,
    previousHashes: {} as Record<ModuleKey, string>,
    syncedAuditIds,
    isCollegeAdmin: true,
    forceAll: true,
  });

  const activeTenant =
    initialStateForOwner.tenants.find((t) => t.id === initialStateForOwner.activeTenantId) ??
    initialStateForOwner.tenants[0];

  return {
    instituteId: owned.instituteId,
    ownerId: owned.ownerId,
    instituteName: activeTenant?.name || 'Institute Campus',
    shortCode: activeTenant?.shortCode || 'CAMPUS',
    serverRole: owned.serverRole,
    isStaffWritable: isStaffWritableRole(owned.serverRole),
    joinedViaInvite: false,
    state: { ...initialStateForOwner, activeRole: owned.serverRole },
    existingModules,
    moduleHashes: nextHashes,
    syncedAuditIds,
  };
}

export async function ensureScalableInstitute(
  user: User,
  state: ErpState
): Promise<{ instituteId: string; serverRole: UserRoleName | null }> {
  const owned = await createOrLoadOwnedInstitute(user, state);
  return { instituteId: owned.instituteId, serverRole: owned.serverRole };
}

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
        email: params.member.email.toLowerCase().slice(0, 160),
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
  const snapshotId = sanitizeDocId(
    `snap_${params.triggerKind.toLowerCase()}_${dateTag}_${Date.now().toString(36).slice(-4)}`
  );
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

// ============================================================================
// REAL-TIME BIOMETRIC & MOBILE ATTENDANCE LIVE SYNC (App <-> ERP Suite)
// ============================================================================

export async function writeAttendancePunchToCloud(params: {
  instituteId: string;
  actorUid: string;
  punch: AttendancePunch;
}): Promise<void> {
  const safeId = sanitizeDocId(params.punch.id);
  const punchPath = `institutes/${params.instituteId}/attendancePunches/${safeId}`;
  const punchRef = doc(db, 'institutes', params.instituteId, 'attendancePunches', safeId);

  const payload: Record<string, unknown> = {
    punchId: safeId,
    instituteId: params.instituteId,
    actorUid: params.actorUid,
    personKind: params.punch.personKind,
    personId: (params.punch.personId || 'unknown').slice(0, 128),
    personCode: (params.punch.personCode || 'CODE').slice(0, 64),
    personName: (params.punch.personName || 'Campus Member').slice(0, 120),
    departmentOrUnit: (params.punch.departmentOrUnit || 'General').slice(0, 80),
    date: /^\d{4}-\d{2}-\d{2}$/.test(params.punch.date)
      ? params.punch.date
      : new Date().toISOString().slice(0, 10),
    punchedAt: (params.punch.punchedAt || new Date().toISOString()).slice(0, 40),
    direction: params.punch.direction,
    status: params.punch.status,
    method: params.punch.method,
    livenessPassed: Boolean(params.punch.livenessPassed),
    geofenceStatus: params.punch.geofenceStatus,
    deviceLabel: (params.punch.deviceLabel || 'Android App').slice(0, 80),
    sourceApp: params.punch.sourceApp,
    createdAt: serverTimestamp(),
  };

  if (typeof params.punch.matchConfidencePct === 'number') {
    payload.matchConfidencePct = Math.max(0, Math.min(100, Math.round(params.punch.matchConfidencePct)));
  }
  if (params.punch.subjectId) {
    payload.subjectId = params.punch.subjectId.slice(0, 128);
  }
  if (typeof params.punch.periodNo === 'number') {
    payload.periodNo = Math.max(1, Math.min(12, Math.round(params.punch.periodNo)));
  }
  if (typeof params.punch.distanceMeters === 'number') {
    payload.distanceMeters = Math.max(0, Math.min(1000000, Math.round(params.punch.distanceMeters)));
  }
  if (params.punch.zoneName) {
    payload.zoneName = params.punch.zoneName.slice(0, 80);
  }

  try {
    await setDoc(punchRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, punchPath);
  }
}

export function subscribeLiveAttendancePunches(
  instituteId: string,
  onPunches: (punches: AttendancePunch[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `institutes/${instituteId}/attendancePunches`;
  const q = query(
    collection(db, 'institutes', instituteId, 'attendancePunches'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AttendancePunch[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const punchedIso =
          typeof d.punchedAt === 'string' && d.punchedAt.length >= 10
            ? d.punchedAt
            : d.createdAt instanceof Timestamp
              ? d.createdAt.toDate().toISOString()
              : new Date().toISOString();
        list.push({
          id: String(d.punchId ?? docSnap.id),
          personKind: d.personKind === 'STAFF' ? 'STAFF' : 'STUDENT',
          personId: String(d.personId ?? ''),
          personCode: String(d.personCode ?? ''),
          personName: String(d.personName ?? 'Campus Member'),
          departmentOrUnit: String(d.departmentOrUnit ?? 'General'),
          date: String(d.date ?? punchedIso.slice(0, 10)),
          punchedAt: punchedIso,
          direction: d.direction === 'OUT' ? 'OUT' : 'IN',
          status:
            d.status === 'LATE' ||
            d.status === 'HALF_DAY' ||
            d.status === 'ABSENT' ||
            d.status === 'ON_DUTY'
              ? d.status
              : 'PRESENT',
          method:
            d.method === 'FACE_LIVENESS' ||
            d.method === 'BIOMETRIC_PASSKEY' ||
            d.method === 'QR_BADGE' ||
            d.method === 'GPS_SELFIE' ||
            d.method === 'MANUAL_APP' ||
            d.method === 'ERP_WEB'
              ? d.method
              : 'MANUAL_APP',
          livenessPassed: Boolean(d.livenessPassed),
          matchConfidencePct:
            typeof d.matchConfidencePct === 'number' ? d.matchConfidencePct : undefined,
          subjectId: typeof d.subjectId === 'string' ? d.subjectId : undefined,
          periodNo: typeof d.periodNo === 'number' ? d.periodNo : undefined,
          geofenceStatus:
            d.geofenceStatus === 'INSIDE' || d.geofenceStatus === 'OUTSIDE'
              ? d.geofenceStatus
              : 'UNVERIFIED',
          distanceMeters: typeof d.distanceMeters === 'number' ? d.distanceMeters : undefined,
          zoneName: typeof d.zoneName === 'string' ? d.zoneName : undefined,
          deviceLabel: String(d.deviceLabel ?? 'Android Device'),
          sourceApp:
            d.sourceApp === 'KIOSK' || d.sourceApp === 'ERP_WEB' ? d.sourceApp : 'ANDROID_APP',
          syncStatus: 'SYNCED',
        });
      });
      onPunches(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Handled cleanly
        }
      }
    }
  );
}

export function subscribeLiveAttendanceModules(
  instituteId: string,
  onModulePayload: (moduleKey: 'core' | 'wing2' | 'wing5', data: Record<string, unknown>, updatedByUid: string) => void
): Unsubscribe {
  const keys: Array<'core' | 'wing2' | 'wing5'> = ['core', 'wing2', 'wing5'];
  const unsubs = keys.map((modKey) => {
    const ref = doc(db, 'institutes', instituteId, 'modules', modKey);
    const modPath = `institutes/${instituteId}/modules/${modKey}`;
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const raw = snap.data();
        const payload = raw?.data as Record<string, unknown> | undefined;
        if (payload && typeof payload === 'object') {
          onModulePayload(modKey, payload, String(raw?.updatedByUid ?? ''));
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, modPath);
        } catch {
          // Non-fatal listener guard
        }
      }
    );
  });

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

