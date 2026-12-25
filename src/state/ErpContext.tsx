import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, getGoogleAccessToken, googleProvider, setGoogleAccessToken } from '../firebase';
import {
  ensureUserProfile,
  loadCloudWorkspace,
  ModuleKey,
  saveWorkspaceToCloud,
} from '../utils/firestoreSync';
import {
  ActiveNavSection,
  AdmissionApplication,
  ArchivedTermRecord,
  AttendanceStatus,
  AuditLog,
  BankConfig,
  CertificateType,
  Department,
  Employee,
  Enquiry,
  EnquiryStage,
  ErpState,
  Exam,
  ExamRoomConfig,
  ExamSchedule,
  FeeRefund,
  FeeStructure,
  GateVisitor,
  Grievance,
  HostelRoom,
  InstituteType,
  LeaveStatus,
  LeaveType,
  LedgerExpense,
  LibraryBook,
  NoticeCircular,
  PaymentMode,
  PlacementDrive,
  PrintableDocumentPayload,
  RegionCode,
  SavedSeatingSession,
  StoreInventoryItem,
  Student,
  Subject,
  SubscriptionStatus,
  Tenant,
  TimetableConfig,
  TimetableSlot,
  TransportRoute,
  UpiConfig,
  UserRoleName,
  WingCode,
  WingSubscription,
} from '../types/erp';
import { createInitialSeedState, DEFAULT_WING_SUBSCRIPTIONS } from '../data/seedData';
import {
  buildAttendanceSummaryMap,
  calculateAttendancePercentage,
  calculatePayrollNet,
  generateRollNumber,
  MarksCsvImportRow,
  promoteAcademicCohort,
} from '../utils/erpEngine';
import { parsePortableRecoveryJson } from '../utils/dataContinuity';
import {
  calculateGlobalGrade,
  CURRENCY_META,
  formatTenantCurrency,
  getTenantRegionProfile,
  REGION_PROFILES,
  RegionProfile,
} from '../utils/globalLocale';
import {
  buildBlankInstituteState,
  buildLocalizedStudentIds,
  getInstituteTerminology,
  getRolePermissions,
  InstituteTerminology,
  RolePermissionSet,
} from '../utils/instituteTerminology';
import {
  makeTimetableLockKey,
  makeUnavailableKey,
  solveMultiBranchTimetable,
} from '../utils/timetableSolver';

const STORAGE_KEY = 'classturn_erp_state_v4';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface ErpContextValue {
  state: ErpState;
  activeNav: ActiveNavSection;
  setActiveNav: (nav: ActiveNavSection) => void;
  activeSubTab: string | null;
  setActiveSubTab: (subTab: string | null) => void;
  navigateTo: (nav: ActiveNavSection, subTab?: string | null) => void;
  activeTenant: ErpState['tenants'][number];
  regionProfile: RegionProfile;
  terminology: InstituteTerminology;
  rolePermissions: RolePermissionSet;
  formatMoney: (amount: number) => string;
  activeSubscriptions: WingSubscription[];
  isWingEnabled: (wing: WingCode) => boolean;
  printableDoc: PrintableDocumentPayload | null;
  setPrintableDoc: (doc: PrintableDocumentPayload | null) => void;
  bannerNotice: string | null;
  dismissBannerNotice: () => void;

  // Universal Undo
  canUndo: boolean;
  lastUndoLabel: string | null;
  undoLastAction: () => void;

  // Cloud Auth & Sync
  authUser: User | null;
  authReady: boolean;
  driveAccessToken: string | null;
  clearDriveAccessToken: () => void;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  lastCloudSyncAt: string | null;
  signInWithGoogle: () => Promise<string | null>;
  signOutGoogle: () => Promise<void>;
  syncNowToCloud: () => Promise<void>;

  // Core Tenant, Payment Rails, Blank Campus & Master Data controls
  activeStudentId: string | null;
  setActiveStudentId: (studentId: string | null) => void;
  setActiveTenantId: (tenantId: string) => void;
  setActiveRole: (role: UserRoleName) => void;
  updateUpiConfig: (config: UpiConfig) => void;
  updateBankConfig: (config: BankConfig) => void;
  markPortableBackupCompleted: (channel: string) => void;
  runAcademicYearRollover: (maxSemester?: number) => {
    nextAcademicYear: string;
    promotedCount: number;
    graduatedCount: number;
    detainedCount: number;
  };
  toggleWingSubscription: (wingCode: WingCode, nextStatus: SubscriptionStatus) => void;
  updateTenantRegion: (
    patch: Partial<
      Pick<
        Tenant,
        | 'regionCode'
        | 'countryName'
        | 'currencyCode'
        | 'locale'
        | 'callingCode'
        | 'gradingScale'
        | 'accreditationFramework'
        | 'studentIdLabel'
        | 'affiliation'
        | 'instituteType'
      >
    >
  ) => void;
  addTenant: (input: {
    name: string;
    shortCode: string;
    subdomain: string;
    city: string;
    affiliation?: string;
    instituteType: InstituteType;
    regionCode?: RegionCode;
  }) => void;
  startBlankInstitute: (input: {
    name: string;
    shortCode: string;
    subdomain: string;
    city: string;
    instituteType: InstituteType;
    regionCode: RegionCode;
    academicYear?: string;
    initialUnitNames?: string[];
  }) => void;
  addDepartment: (input: Omit<Department, 'id'>) => void;
  deleteDepartment: (departmentId: string) => void;
  addSubject: (input: Omit<Subject, 'id'>) => void;
  deleteSubject: (subjectId: string) => void;
  addFeeStructure: (input: Omit<FeeStructure, 'id'>) => void;
  deleteFeeStructure: (structureId: string) => void;
  generateFeeDuesForStructure: (structureId: string) => number;
  resetWorkspace: () => void;
  importWorkspaceJson: (raw: string) => { ok: boolean; error?: string };

  // Wing 1: Admissions & SIS
  addEnquiry: (input: Omit<Enquiry, 'id' | 'createdAt'>) => void;
  advanceEnquiryStage: (enquiryId: string, stage: EnquiryStage) => void;
  createAdmissionFromEnquiry: (enquiryId: string) => void;
  enrollApplicantAsStudent: (admissionId: string) => Student | null;
  updateStudent: (studentId: string, patch: Partial<Omit<Student, 'id'>>) => void;
  deleteStudent: (studentId: string) => void;
  bulkImportStudents: (rows: Array<Omit<Student, 'id'>>) => number;
  issueCertificate: (studentId: string, certificateType: CertificateType, purpose: string) => void;

  // Wing 2: Academics, Timetable & Attendance
  markDailyAttendance: (
    subjectId: string,
    attendanceDate: string,
    periodNo: number,
    entries: Array<{ studentId: string; status: AttendanceStatus }>
  ) => void;
  regenerateDepartmentTimetable: (departmentId?: string) => void;
  updateTimetableConfig: (next: Partial<TimetableConfig>) => void;
  toggleTimetableSlotLock: (slot: TimetableSlot) => void;
  clearTimetableLocks: (departmentId?: string) => void;
  toggleFacultyUnavailable: (facultyId: string, dayOfWeek: number, periodNo: number) => void;
  toggleFacultyDayUnavailable: (facultyId: string, dayOfWeek: number) => void;
  updateFacultyWeeklyTarget: (employeeId: string, hours: number) => void;
  assignTimetableSubstitute: (slotId: string, substituteFacultyId: string) => void;
  addAssignment: (input: {
    subjectId: string;
    title: string;
    description: string;
    virtualLabUrl?: string;
    dueDate: string;
    maxMarks: number;
  }) => void;

  // Wing 3: Exams, Gradebook, OBE, Exam Seating & Invigilation Cell
  addExam: (input: Omit<Exam, 'id'>) => void;
  deleteExam: (examId: string) => void;
  addExamSchedule: (input: Omit<ExamSchedule, 'id'>) => void;
  deleteExamSchedule: (scheduleId: string) => void;
  updateExamMark: (
    examScheduleId: string,
    studentId: string,
    marksObtained: number,
    isAbsent: boolean
  ) => void;
  bulkImportExamMarks: (examScheduleId: string, rows: MarksCsvImportRow[]) => number;
  updateObeAttainmentValues: (
    outcomeId: string,
    directAttainment: number,
    indirectSurveyAvg: number
  ) => void;
  updateExamRoom: (roomId: string, patch: Partial<ExamRoomConfig>) => void;
  addExamRoom: (room: Omit<ExamRoomConfig, 'id'>) => void;
  removeExamRoom: (roomId: string) => void;
  updateInvigilationSettings: (ratio: number, buffer: number) => void;
  toggleInvigilationDuty: (employeeId: string, sessionKey: string, nextAssigned: boolean) => void;
  clearInvigilationOverrides: () => void;
  saveSeatingSession: (session: SavedSeatingSession) => void;

  // Wing 4: Finance & Accounting
  collectFeePayment: (input: {
    dueId: string;
    amountPaid: number;
    paymentMode: PaymentMode;
    referenceId?: string;
  }) => void;
  applyFeeConcession: (dueId: string, concessionAmount: number) => void;
  revertFeePayment: (paymentId: string) => void;
  issueFeeRefund: (input: {
    dueId: string;
    amount: number;
    refundMode: PaymentMode;
    referenceNo?: string;
    reason: string;
    markWithdrawn?: boolean;
  }) => void;
  addLedgerExpense: (input: Omit<LedgerExpense, 'id' | 'tallyExported'>) => void;
  deleteLedgerExpense: (expenseId: string) => void;
  markAllExpensesTallyExported: () => void;

  // Wing 5: HR & Payroll
  addEmployee: (input: Omit<Employee, 'id' | 'fdpCount' | 'isActive'>) => void;
  deleteEmployee: (employeeId: string) => void;
  applyEmployeeLeave: (input: {
    employeeId: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => void;
  updateLeaveStatus: (leaveId: string, status: LeaveStatus) => void;
  runMonthlyPayroll: (payMonth: string) => void;

  // Wing 6: Campus Operations
  addLibraryBook: (input: Omit<LibraryBook, 'id' | 'status'>) => void;
  toggleLibraryBookIssue: (bookId: string, studentId?: string) => void;
  addHostelRoom: (input: Omit<HostelRoom, 'id' | 'occupiedCount'>) => void;
  updateHostelOccupancy: (roomId: string, delta: 1 | -1) => void;
  addTransportRoute: (input: Omit<TransportRoute, 'id' | 'assignedSeats'>) => void;
  addStoreItem: (input: Omit<StoreInventoryItem, 'id' | 'status'>) => void;
  adjustStoreStock: (itemId: string, delta: number) => void;
  markStoreItemStatus: (
    itemId: string,
    status: 'ACTIVE' | 'CONDEMNED' | 'EWASTE_DISPOSED'
  ) => void;
  checkInVisitor: (input: Omit<GateVisitor, 'id' | 'checkInAt'>) => void;
  checkOutVisitor: (visitorId: string) => void;

  // Wing 7: Comms, Placement & Governance
  publishNotice: (input: Omit<NoticeCircular, 'id' | 'publishedAt'>) => void;
  addPlacementDrive: (input: Omit<PlacementDrive, 'id'>) => void;
  registerStudentForDrive: (driveId: string, studentId: string) => void;
  updatePlacementStatus: (
    applicationId: string,
    status: 'APPLIED' | 'SHORTLISTED' | 'OFFERED' | 'REJECTED'
  ) => void;
  addGrievance: (input: Omit<Grievance, 'id' | 'status' | 'createdAt'>) => void;
  updateGrievance: (
    grievanceId: string,
    status: Grievance['status'],
    actionTaken: string
  ) => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

function loadPersistedState(): ErpState {
  const seed = createInitialSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<ErpState>;
    if (!parsed || !Array.isArray(parsed.tenants) || !Array.isArray(parsed.students)) {
      return seed;
    }
    return {
      ...seed,
      ...parsed,
      upiConfig: parsed.upiConfig ?? seed.upiConfig,
      bankConfig: parsed.bankConfig ?? seed.bankConfig,
      timetableConfig: parsed.timetableConfig ?? seed.timetableConfig,
      facultyUnavailableKeys: Array.isArray(parsed.facultyUnavailableKeys)
        ? parsed.facultyUnavailableKeys
        : seed.facultyUnavailableKeys,
      timetableLocks: parsed.timetableLocks ?? seed.timetableLocks,
      facultyWeeklyTargets: parsed.facultyWeeklyTargets ?? seed.facultyWeeklyTargets,
      examRooms:
        Array.isArray(parsed.examRooms) && parsed.examRooms.length > 0
          ? parsed.examRooms
          : seed.examRooms,
      invigilationRatio:
        typeof parsed.invigilationRatio === 'number'
          ? parsed.invigilationRatio
          : seed.invigilationRatio,
      invigilationBuffer:
        typeof parsed.invigilationBuffer === 'number'
          ? parsed.invigilationBuffer
          : seed.invigilationBuffer,
      invigilationOverrides: parsed.invigilationOverrides ?? seed.invigilationOverrides,
      savedSeatingSessions: parsed.savedSeatingSessions ?? seed.savedSeatingSessions,
    };
  } catch {
    return seed;
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ErpState>(loadPersistedState);
  const [activeNav, setActiveNavState] = useState<ActiveNavSection>('DASHBOARD');
  const [activeSubTab, setActiveSubTab] = useState<string | null>(null);

  const setActiveNav = (nav: ActiveNavSection) => {
    setActiveNavState(nav);
    setActiveSubTab(null);
  };

  const navigateTo = (nav: ActiveNavSection, subTab: string | null = null) => {
    setActiveNavState(nav);
    setActiveSubTab(subTab);
  };
  const [activeStudentIdState, setActiveStudentIdState] = useState<string | null>(null);
  const [printableDoc, setPrintableDoc] = useState<PrintableDocumentPayload | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<Array<{ label: string; snapshot: ErpState }>>([]);

  // Firebase Auth & Firestore Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(() =>
    getGoogleAccessToken()
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);

  const cloudWorkspaceExistsRef = useRef(false);
  const existingModulesRef = useRef<Set<ModuleKey>>(new Set());
  const syncedAuditIdsRef = useRef<Set<string>>(new Set());
  const skipNextCloudWriteRef = useRef(false);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [state]);

  // Listen to Firebase Auth state and hydrate from Cloud Firestore once authenticated
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        setGoogleAccessToken(null);
        setDriveAccessToken(null);
        cloudWorkspaceExistsRef.current = false;
        existingModulesRef.current = new Set();
        syncedAuditIdsRef.current = new Set();
        setCloudSyncStatus('local');
        setCloudSyncError(null);
        return;
      }

      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      try {
        const current = latestStateRef.current;
        await ensureUserProfile(user, current.activeTenantId);
        const loaded = await loadCloudWorkspace(user.uid, createInitialSeedState());
        if (loaded) {
          cloudWorkspaceExistsRef.current = true;
          existingModulesRef.current = loaded.existingModules;
          syncedAuditIdsRef.current = loaded.syncedAuditIds;
          skipNextCloudWriteRef.current = true;
          setState(loaded.state);
          setCloudSyncStatus('synced');
          setLastCloudSyncAt(new Date().toISOString());
        } else {
          await saveWorkspaceToCloud(
            user.uid,
            current,
            false,
            existingModulesRef.current,
            syncedAuditIdsRef.current
          );
          cloudWorkspaceExistsRef.current = true;
          setCloudSyncStatus('synced');
          setLastCloudSyncAt(new Date().toISOString());
        }
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
      }
    });
    return () => unsubscribe();
  }, []);

  // Debounced cloud sync on state changes when signed in
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) return;
    if (skipNextCloudWriteRef.current) {
      skipNextCloudWriteRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      setCloudSyncStatus('syncing');
      try {
        await saveWorkspaceToCloud(
          authUser.uid,
          latestStateRef.current,
          cloudWorkspaceExistsRef.current,
          existingModulesRef.current,
          syncedAuditIdsRef.current
        );
        cloudWorkspaceExistsRef.current = true;
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(err instanceof Error ? err.message : 'Cloud save failed');
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [state, authReady, authUser]);

  const clearDriveAccessToken = () => {
    setGoogleAccessToken(null);
    setDriveAccessToken(null);
  };

  const signInWithGoogle = async (): Promise<string | null> => {
    try {
      setCloudSyncError(null);
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      setGoogleAccessToken(token);
      setDriveAccessToken(token);
      setBannerNotice(
        token
          ? 'Signed in with Google. Cloud Firestore sync and Google Drive export are ready.'
          : 'Signed in with Google. Syncing workspace with Cloud Firestore.'
      );
      return token;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In cancelled.';
      setCloudSyncError(msg);
      setBannerNotice(`Sign-in note: ${msg}`);
      return null;
    }
  };

  const signOutGoogle = async () => {
    setGoogleAccessToken(null);
    setDriveAccessToken(null);
    await signOut(auth);
    setBannerNotice('Signed out. Workspace remains available in local mode.');
  };

  const syncNowToCloud = async () => {
    if (!authUser || !authUser.emailVerified) {
      setBannerNotice('Sign in with Google first to sync to Cloud Firestore.');
      return;
    }
    setCloudSyncStatus('syncing');
    try {
      await saveWorkspaceToCloud(
        authUser.uid,
        latestStateRef.current,
        cloudWorkspaceExistsRef.current,
        existingModulesRef.current,
        syncedAuditIdsRef.current
      );
      cloudWorkspaceExistsRef.current = true;
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
      setLastCloudSyncAt(new Date().toISOString());
      setBannerNotice('Workspace synced cleanly to Cloud Firestore.');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
      setBannerNotice('Cloud sync encountered an error. Local changes are safely preserved.');
    }
  };

  const activeTenant = useMemo(
    () => state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0],
    [state.tenants, state.activeTenantId]
  );

  const regionProfile = useMemo(() => getTenantRegionProfile(activeTenant), [activeTenant]);
  const terminology = useMemo(
    () => getInstituteTerminology(activeTenant?.instituteType),
    [activeTenant?.instituteType]
  );
  const rolePermissions = useMemo(
    () => getRolePermissions(state.activeRole),
    [state.activeRole]
  );

  const formatMoney = useMemo(
    () => (amount: number) => formatTenantCurrency(amount, activeTenant),
    [activeTenant]
  );

  const activeSubscriptions = useMemo(
    () => state.subscriptions[activeTenant.id] ?? DEFAULT_WING_SUBSCRIPTIONS,
    [state.subscriptions, activeTenant.id]
  );

  const isWingEnabled = (wing: WingCode) => {
    const sub = activeSubscriptions.find((s) => s.wingCode === wing);
    return sub ? sub.status === 'ACTIVE' || sub.status === 'TRIAL' : true;
  };

  const notify = (msg: string) => setBannerNotice(msg);

  const pushUndoSnapshot = (label: string, snapshot?: ErpState) => {
    const snap = snapshot ?? latestStateRef.current;
    setUndoStack((prev) => [{ label, snapshot: snap }, ...prev].slice(0, 10));
  };

  const undoLastAction = () => {
    setUndoStack((prevStack) => {
      if (prevStack.length === 0) return prevStack;
      const [top, ...rest] = prevStack;
      setState((current) => ({
        ...top.snapshot,
        auditLogs: [
          {
            id: uid('aud'),
            actorRole: current.activeRole,
            moduleWing: 'WING_8',
            action: 'UNDO_ACTION_APPLIED',
            entityTable: 'workspace_snapshot',
            entityId: top.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48),
            summary: `Reverted last action: ${top.label}`,
            createdAt: new Date().toISOString(),
          },
          ...current.auditLogs,
        ],
      }));
      notify(`Undid: ${top.label}. Audit trail preserved.`);
      return rest;
    });
  };

  const appendAudit = (
    prev: ErpState,
    entry: Omit<AuditLog, 'id' | 'actorRole' | 'createdAt'>
  ): AuditLog[] => [
    {
      ...entry,
      id: uid('aud'),
      actorRole: prev.activeRole,
      createdAt: new Date().toISOString(),
    },
    ...prev.auditLogs,
  ];

  const setActiveTenantId = (tenantId: string) => {
    setState((prev) => ({ ...prev, activeTenantId: tenantId }));
  };

  const setActiveRole = (role: UserRoleName) => {
    setState((prev) => ({ ...prev, activeRole: role }));
  };

  const updateUpiConfig = (config: UpiConfig) => {
    setState((prev) => ({
      ...prev,
      upiConfig: { vpa: config.vpa.trim(), payeeName: config.payeeName.trim() },
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'UPI_VPA_UPDATED',
        entityTable: 'workspace_config',
        entityId: prev.activeTenantId,
        summary: `Updated institute UPI VPA to ${config.vpa.trim()} (${config.payeeName.trim()})`,
      }),
    }));
    notify(`Institute UPI QR VPA saved (${config.vpa.trim()}).`);
  };

  const updateBankConfig = (config: BankConfig) => {
    pushUndoSnapshot('Update Bank / Wire Details');
    setState((prev) => ({
      ...prev,
      bankConfig: {
        bankName: config.bankName.trim(),
        accountName: config.accountName.trim(),
        accountOrIban: config.accountOrIban.trim(),
        routingOrSwift: config.routingOrSwift.trim(),
        paymentInstructions: config.paymentInstructions.trim(),
      },
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'BANK_CONFIG_UPDATED',
        entityTable: 'workspace_config',
        entityId: prev.activeTenantId,
        summary: `Updated institutional bank/wire details (${config.bankName.trim()} · ${config.accountOrIban.trim()})`,
      }),
    }));
    notify(`Bank / wire transfer details saved (${config.bankName.trim()}).`);
  };

  const activeStudentId = useMemo(() => {
    if (activeStudentIdState && state.students.some((s) => s.id === activeStudentIdState)) {
      return activeStudentIdState;
    }
    return state.students[0]?.id ?? null;
  }, [activeStudentIdState, state.students]);

  const setActiveStudentId = (studentId: string | null) => {
    setActiveStudentIdState(studentId);
  };

  const markPortableBackupCompleted = (channel: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      lastPortableBackupAt: nowIso,
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'PORTABLE_BACKUP_EXPORTED',
        entityTable: 'workspace_backup',
        entityId: prev.activeTenantId,
        summary: `Exported zero-lock-in campus backup via ${channel} (${prev.students.length} students, ${prev.feeDues.length} fee ledgers)`,
      }),
    }));
  };

  const runAcademicYearRollover: ErpContextValue['runAcademicYearRollover'] = (maxSemester = 6) => {
    const current = latestStateRef.current;
    pushUndoSnapshot(`Academic Year Rollover (${activeTenant.academicYear})`, current);
    const tenant = current.tenants.find((t) => t.id === current.activeTenantId) ?? current.tenants[0];
    const profile = getTenantRegionProfile(tenant);
    const rollover = promoteAcademicCohort(current.students, tenant.academicYear, maxSemester);

    // Archive completed term transcripts for every active student BEFORE advancing cohorts
    const attMap = buildAttendanceSummaryMap(current.attendanceRecords, 75);
    const subjectMap = new Map(current.subjects.map((s) => [s.id, s]));
    const scheduleMap = new Map(current.examSchedules.map((sc) => [sc.id, sc]));
    const nowIso = new Date().toISOString();
    const newArchivedTerms: ArchivedTermRecord[] = [];

    for (const prevStudent of current.students) {
      if (prevStudent.status !== 'ACTIVE') continue;
      const updated = rollover.updatedStudents.find((s) => s.id === prevStudent.id);
      const outcome: ArchivedTermRecord['outcome'] =
        updated?.status === 'GRADUATED'
          ? 'GRADUATED'
          : (updated?.semester ?? prevStudent.semester) > prevStudent.semester
            ? 'PROMOTED'
            : 'DETAINED';

      const studentMarks = current.examMarks.filter((m) => m.studentId === prevStudent.id);
      const subjectGrades = studentMarks.map((m) => {
        const sc = scheduleMap.get(m.examScheduleId);
        const sub = sc ? subjectMap.get(sc.subjectId) : undefined;
        const maxM = sc?.maxMarks ?? 100;
        const passM = sc?.passMarks ?? 40;
        const gradeRes = calculateGlobalGrade(
          m.marksObtained,
          maxM,
          passM,
          m.isAbsent,
          profile.gradingScale
        );
        return {
          subjectCode: sub?.code ?? sc?.subjectId ?? 'SUB',
          subjectName: sub?.name ?? 'Course Paper',
          totalMarks: m.marksObtained,
          grade: gradeRes.grade,
        };
      });

      newArchivedTerms.push({
        id: uid('arch'),
        studentId: prevStudent.id,
        pinOrRollNo: prevStudent.pinOrRollNo,
        studentName: prevStudent.fullName,
        departmentId: prevStudent.departmentId,
        academicYear: tenant.academicYear,
        semester: prevStudent.semester,
        cgpa: prevStudent.cgpa,
        attendancePct: Math.round(attMap.get(prevStudent.id)?.percentage ?? 100),
        outcome,
        subjectGrades,
        archivedAt: nowIso,
      });
    }

    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.map((t) =>
        t.id === prev.activeTenantId ? { ...t, academicYear: rollover.nextAcademicYear } : t
      ),
      students: rollover.updatedStudents,
      alumni: [...rollover.newAlumni, ...prev.alumni],
      transcriptArchive: [...newArchivedTerms, ...(prev.transcriptArchive ?? [])],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'ACADEMIC_YEAR_ROLLOVER',
        entityTable: 'students',
        entityId: rollover.nextAcademicYear,
        summary: `Rolled academic year to ${rollover.nextAcademicYear}: ${rollover.promotedCount} promoted, ${rollover.graduatedCount} graduated to Alumni, ${rollover.detainedCount} detained (${newArchivedTerms.length} historical transcripts archived)`,
      }),
    }));
    notify(
      `Academic Year rolled over to ${rollover.nextAcademicYear}: ${rollover.promotedCount} promoted, ${rollover.graduatedCount} graduated, and ${newArchivedTerms.length} transcripts permanently archived.`
    );
    return {
      nextAcademicYear: rollover.nextAcademicYear,
      promotedCount: rollover.promotedCount,
      graduatedCount: rollover.graduatedCount,
      detainedCount: rollover.detainedCount,
    };
  };

  const toggleWingSubscription = (wingCode: WingCode, nextStatus: SubscriptionStatus) => {
    setState((prev) => {
      const current = prev.subscriptions[prev.activeTenantId] ?? DEFAULT_WING_SUBSCRIPTIONS;
      const updated = current.map((s) =>
        s.wingCode === wingCode ? { ...s, status: nextStatus } : s
      );
      return {
        ...prev,
        subscriptions: { ...prev.subscriptions, [prev.activeTenantId]: updated },
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: 'WING_SUBSCRIPTION_UPDATED',
          entityTable: 'tenant_wing_subscriptions',
          entityId: wingCode,
          summary: `Changed module ${wingCode} status to ${nextStatus}`,
          newValues: { wingCode, status: nextStatus },
        }),
      };
    });
    notify(`Module status updated to ${nextStatus}.`);
  };

  const updateTenantRegion: ErpContextValue['updateTenantRegion'] = (patch) => {
    setState((prev) => {
      const target = prev.tenants.find((t) => t.id === prev.activeTenantId) ?? prev.tenants[0];
      const nextLocale =
        patch.locale ??
        (patch.currencyCode ? CURRENCY_META[patch.currencyCode]?.locale : target.locale);
      const updatedTenant: Tenant = {
        ...target,
        ...patch,
        locale: nextLocale,
      };
      const profile = getTenantRegionProfile(updatedTenant);
      return {
        ...prev,
        tenants: prev.tenants.map((t) => (t.id === target.id ? updatedTenant : t)),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: 'TENANT_REGION_UPDATED',
          entityTable: 'tenants',
          entityId: target.id,
          summary: `Updated ${target.shortCode} regional standards: ${profile.countryName} · ${profile.currencyCode} · ${profile.gradingLabel} · ${profile.accreditationShort}`,
        }),
      };
    });
    notify('Updated institute regional, currency, grading, and accreditation settings.');
  };

  const addTenant: ErpContextValue['addTenant'] = (input) => {
    const newId = uid('tenant');
    const regCode: RegionCode = input.regionCode ?? 'GLOBAL';
    const profile = REGION_PROFILES[regCode] ?? REGION_PROFILES.GLOBAL;
    setState((prev) => ({
      ...prev,
      tenants: [
        ...prev.tenants,
        {
          id: newId,
          name: input.name,
          shortCode: input.shortCode,
          subdomain: input.subdomain,
          city: input.city,
          countryName: profile.countryName,
          regionCode: profile.regionCode,
          currencyCode: profile.currencyCode,
          locale: profile.locale,
          callingCode: profile.callingCode,
          gradingScale: profile.gradingScale,
          accreditationFramework: profile.accreditationFramework,
          studentIdLabel: profile.studentIdLabel,
          affiliation: input.affiliation?.trim() || profile.defaultAffiliation,
          instituteType: input.instituteType,
          accentHex: '#167c73',
          academicYear: '2026-27',
          isActive: true,
        },
      ],
      activeTenantId: newId,
      subscriptions: {
        ...prev.subscriptions,
        [newId]: DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({ ...w })),
      },
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'TENANT_PROVISIONED',
        entityTable: 'tenants',
        entityId: newId,
        summary: `Provisioned new ${profile.countryName} (${profile.currencyCode}) institute tenant: ${input.name} (${input.subdomain})`,
      }),
    }));
    notify(`Created and switched to ${input.name} (${profile.countryName} · ${profile.currencyCode}).`);
  };

  const startBlankInstitute: ErpContextValue['startBlankInstitute'] = (input) => {
    pushUndoSnapshot(`Launch Blank Institute (${input.name})`);
    const blank = buildBlankInstituteState(input);
    setState(blank);
    setActiveNav('WING_8');
    notify(
      `Blank campus launched for ${input.name} (0 demo records). Configure your ${getInstituteTerminology(input.instituteType).unitPlural.toLowerCase()}, staff, subjects, and fee structures below.`
    );
  };

  const addDepartment: ErpContextValue['addDepartment'] = (input) => {
    pushUndoSnapshot(`Add ${terminology.unitLabel} ${input.code}`);
    const id = uid('dept');
    setState((prev) => ({
      ...prev,
      departments: [...prev.departments, { ...input, id }],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'DEPARTMENT_ADDED',
        entityTable: 'departments',
        entityId: id,
        summary: `Added ${terminology.unitLabel}: ${input.code} — ${input.name} (Intake ${input.intake})`,
      }),
    }));
    notify(`Added ${input.code} (${input.name}).`);
  };

  const deleteDepartment = (departmentId: string) => {
    const target = latestStateRef.current.departments.find((d) => d.id === departmentId);
    if (!target) return;
    pushUndoSnapshot(`Delete ${target.code}`);
    setState((prev) => ({
      ...prev,
      departments: prev.departments.filter((d) => d.id !== departmentId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'DEPARTMENT_DELETED',
        entityTable: 'departments',
        entityId: departmentId,
        summary: `Removed ${terminology.unitLabel} ${target.code} (${target.name})`,
      }),
    }));
    notify(`Removed ${target.code}. Use Undo if removed by mistake.`);
  };

  const addSubject: ErpContextValue['addSubject'] = (input) => {
    pushUndoSnapshot(`Add Subject ${input.code}`);
    const id = uid('sub');
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, { ...input, id }],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_2',
        action: 'SUBJECT_ADDED',
        entityTable: 'subjects',
        entityId: id,
        summary: `Added subject ${input.code} — ${input.name} (${input.subjectType}, ${input.credits} credits)`,
      }),
    }));
    notify(`Added subject ${input.code} (${input.name}).`);
  };

  const deleteSubject = (subjectId: string) => {
    const target = latestStateRef.current.subjects.find((s) => s.id === subjectId);
    if (!target) return;
    pushUndoSnapshot(`Delete Subject ${target.code}`);
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
      timetableSlots: prev.timetableSlots.filter((sl) => sl.subjectId !== subjectId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_2',
        action: 'SUBJECT_DELETED',
        entityTable: 'subjects',
        entityId: subjectId,
        summary: `Removed subject ${target.code} (${target.name})`,
      }),
    }));
    notify(`Removed subject ${target.code}.`);
  };

  const addFeeStructure: ErpContextValue['addFeeStructure'] = (input) => {
    pushUndoSnapshot(`Add Fee Structure (${input.feeCategory})`);
    const id = uid('fs');
    setState((prev) => ({
      ...prev,
      feeStructures: [...prev.feeStructures, { ...input, id }],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'FEE_STRUCTURE_ADDED',
        entityTable: 'fee_structures',
        entityId: id,
        summary: `Added fee structure ${input.feeCategory} (${formatTenantCurrency(input.amount, activeTenant)})`,
      }),
    }));
    notify(`Added fee structure "${input.feeCategory}".`);
  };

  const deleteFeeStructure = (structureId: string) => {
    const target = latestStateRef.current.feeStructures.find((f) => f.id === structureId);
    if (!target) return;
    pushUndoSnapshot(`Delete Fee Structure ${target.feeCategory}`);
    setState((prev) => ({
      ...prev,
      feeStructures: prev.feeStructures.filter((f) => f.id !== structureId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'FEE_STRUCTURE_DELETED',
        entityTable: 'fee_structures',
        entityId: structureId,
        summary: `Removed fee structure ${target.feeCategory}`,
      }),
    }));
    notify(`Removed fee structure "${target.feeCategory}".`);
  };

  const generateFeeDuesForStructure = (structureId: string): number => {
    const current = latestStateRef.current;
    const structure = current.feeStructures.find((f) => f.id === structureId);
    if (!structure) return 0;
    const existingSet = new Set(
      current.feeDues
        .filter((d) => d.feeStructureId === structureId)
        .map((d) => d.studentId)
    );
    const eligibleStudents = current.students.filter(
      (s) =>
        s.status === 'ACTIVE' &&
        (structure.departmentId === 'ALL' || s.departmentId === structure.departmentId) &&
        !existingSet.has(s.id)
    );
    if (eligibleStudents.length === 0) {
      notify('All active students in this unit already have this fee due assigned.');
      return 0;
    }
    pushUndoSnapshot(`Generate ${eligibleStudents.length} Fee Dues (${structure.feeCategory})`, current);
    const newDues = eligibleStudents.map((stu) => ({
      id: uid('due'),
      studentId: stu.id,
      feeStructureId: structure.id,
      categoryName: structure.feeCategory,
      amountDue: structure.amount,
      amountPaid: 0,
      concessionAmount: 0,
      fineAmount: 0,
      dueDate: structure.dueDate,
      status: 'PENDING' as const,
    }));
    setState((prev) => ({
      ...prev,
      feeDues: [...newDues, ...prev.feeDues],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'BATCH_FEE_DUES_GENERATED',
        entityTable: 'student_fee_dues',
        entityId: structureId,
        summary: `Generated ${newDues.length} "${structure.feeCategory}" fee due(s) of ${formatTenantCurrency(structure.amount, activeTenant)} each`,
      }),
    }));
    notify(`Generated ${newDues.length} fee due(s) in Fees & Finance.`);
    return newDues.length;
  };

  const resetWorkspace = () => {
    pushUndoSnapshot('Reset to 560-Student Demo Data');
    const fresh = createInitialSeedState();
    setState(fresh);
    setActiveNav('DASHBOARD');
    notify('Loaded college demo dataset (560 students, 42 staff, 5 departments).');
  };

  const importWorkspaceJson = (raw: string): { ok: boolean; error?: string } => {
    const result = parsePortableRecoveryJson(raw);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    pushUndoSnapshot('Restore Disaster Recovery Backup');
    const restored: ErpState = {
      ...createInitialSeedState(),
      ...result.state,
      feeRefunds: result.state.feeRefunds ?? [],
      transcriptArchive: result.state.transcriptArchive ?? [],
    };
    setState(restored);
    notify(
      result.checksumVerified
        ? 'Disaster recovery snapshot verified (checksum matched) and restored cleanly.'
        : 'Workspace JSON backup restored cleanly.'
    );
    return { ok: true };
  };

  // WING 1
  const addEnquiry: ErpContextValue['addEnquiry'] = (input) => {
    const id = uid('enq');
    setState((prev) => ({
      ...prev,
      enquiries: [
        {
          ...input,
          id,
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.enquiries,
      ],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_1',
        action: 'ENQUIRY_CREATED',
        entityTable: 'enquiries',
        entityId: id,
        summary: `Logged admission enquiry for ${input.applicantName} (${input.source})`,
      }),
    }));
    notify(`Enquiry logged for ${input.applicantName}.`);
  };

  const advanceEnquiryStage = (enquiryId: string, stage: EnquiryStage) => {
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? { ...e, stage } : e)),
    }));
  };

  const createAdmissionFromEnquiry = (enquiryId: string) => {
    setState((prev) => {
      const enq = prev.enquiries.find((e) => e.id === enquiryId);
      if (!enq) return prev;
      const loc = buildLocalizedStudentIds(
        regionProfile.regionCode,
        prev.students.length + 1,
        activeTenant.academicYear
      );
      const appNo = `APP-20${loc.yearShort}-${String(414 + prev.admissions.length).padStart(4, '0')}`;
      const newAdm: AdmissionApplication = {
        id: uid('adm'),
        enquiryId: enq.id,
        applicationNo: appNo,
        applicantName: enq.applicantName,
        phone: enq.phone,
        email: enq.email,
        dob: '2008-06-15',
        gender: 'Female',
        departmentId: enq.departmentId,
        guardianName: `${enq.applicantName.split(' ')[0]} Guardian`,
        guardianPhone: enq.phone,
        previousScorePct: 86.5,
        documents: loc.defaultDocs,
        registrationFeePaid: true,
        status: 'ALLOTTED',
      };
      return {
        ...prev,
        enquiries: prev.enquiries.map((e) =>
          e.id === enquiryId ? { ...e, stage: 'QUALIFIED' } : e
        ),
        admissions: [newAdm, ...prev.admissions],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_1',
          action: 'APPLICATION_CREATED',
          entityTable: 'admissions',
          entityId: newAdm.id,
          summary: `Generated application ${appNo} for ${enq.applicantName}`,
        }),
      };
    });
    notify('Application created and moved to Admissions.');
  };

  const enrollApplicantAsStudent = (admissionId: string): Student | null => {
    let enrolledStudent: Student | null = null;
    pushUndoSnapshot('Enroll Student');
    setState((prev) => {
      const adm = prev.admissions.find((a) => a.id === admissionId);
      if (!adm || adm.status === 'ENROLLED') return prev;
      const dept = prev.departments.find((d) => d.id === adm.departmentId);
      const deptCode = dept?.code ?? 'GEN';
      const deptStudentsCount = prev.students.filter(
        (s) => s.departmentId === adm.departmentId
      ).length;
      const loc = buildLocalizedStudentIds(
        regionProfile.regionCode,
        prev.students.length + 1,
        activeTenant.academicYear
      );
      const rollNo = generateRollNumber(loc.yearShort, deptCode, deptStudentsCount);
      const stuId = uid('stu');

      const student: Student = {
        id: stuId,
        pinOrRollNo: rollNo,
        apaarId: loc.nationalId,
        abcId: loc.creditBankId,
        fullName: adm.applicantName,
        dob: adm.dob,
        gender: adm.gender,
        bloodGroup: 'O+',
        departmentId: adm.departmentId,
        semester: 1,
        section: 'A',
        guardianName: adm.guardianName,
        guardianPhone: adm.guardianPhone,
        email: adm.email,
        cgpa: 0,
        backlogs: 0,
        status: 'ACTIVE',
      };
      enrolledStudent = student;

      // Cross-Wing Trigger: Auto-create Semester Tuition Fee Due in Wing 4
      const structure =
        prev.feeStructures.find((f) => f.departmentId === adm.departmentId) ??
        prev.feeStructures.find((f) => f.departmentId === 'ALL') ??
        prev.feeStructures[0];
      const newDue = structure
        ? [
            {
              id: uid('due'),
              studentId: stuId,
              feeStructureId: structure.id,
              categoryName: structure.feeCategory,
              amountDue: structure.amount,
              amountPaid: 0,
              concessionAmount: 0,
              fineAmount: 0,
              dueDate: structure.dueDate || '2027-01-15',
              status: 'PENDING' as const,
            },
          ]
        : [];

      return {
        ...prev,
        admissions: prev.admissions.map((a) =>
          a.id === admissionId ? { ...a, status: 'ENROLLED' } : a
        ),
        enquiries: adm.enquiryId
          ? prev.enquiries.map((e) =>
              e.id === adm.enquiryId ? { ...e, stage: 'ADMITTED' } : e
            )
          : prev.enquiries,
        students: [student, ...prev.students],
        feeDues: [...newDue, ...prev.feeDues],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_1',
          action: 'STUDENT_ENROLLED',
          entityTable: 'students',
          entityId: stuId,
          summary: `Enrolled ${student.fullName} with ${terminology.rollNoLabel} ${rollNo}${newDue.length ? ' and created fee due' : ''}`,
          newValues: { pinOrRollNo: rollNo, department: deptCode },
        }),
      };
    });
    notify('Applicant enrolled into Student SIS.');
    return enrolledStudent;
  };

  const updateStudent: ErpContextValue['updateStudent'] = (studentId, patch) => {
    const existing = latestStateRef.current.students.find((s) => s.id === studentId);
    if (!existing) return;
    pushUndoSnapshot(`Edit Student ${existing.fullName}`);
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? { ...s, ...patch } : s)),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_1',
        action: 'STUDENT_UPDATED',
        entityTable: 'students',
        entityId: studentId,
        summary: `Updated student record for ${patch.fullName ?? existing.fullName} (${patch.pinOrRollNo ?? existing.pinOrRollNo})`,
      }),
    }));
    notify(`Updated student record for ${patch.fullName ?? existing.fullName}.`);
  };

  const deleteStudent = (studentId: string) => {
    const existing = latestStateRef.current.students.find((s) => s.id === studentId);
    if (!existing) return;
    pushUndoSnapshot(`Remove Student ${existing.fullName}`);
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
      feeDues: prev.feeDues.filter((d) => d.studentId !== studentId),
      attendanceRecords: prev.attendanceRecords.filter((a) => a.studentId !== studentId),
      examMarks: prev.examMarks.filter((m) => m.studentId !== studentId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_1',
        action: 'STUDENT_REMOVED',
        entityTable: 'students',
        entityId: studentId,
        summary: `Removed student ${existing.fullName} (${existing.pinOrRollNo}) and linked dues/records`,
      }),
    }));
    notify(`Removed student ${existing.fullName}. Click Undo to restore.`);
  };

  const bulkImportStudents: ErpContextValue['bulkImportStudents'] = (rows) => {
    if (rows.length === 0) return 0;
    setState((prev) => {
      const createdStudents: Student[] = rows.map((row, idx) => ({
        ...row,
        id: uid(`stu-csv-${idx}`),
      }));
      const createdDues = createdStudents
        .map((stu) => {
          const structure =
            prev.feeStructures.find((f) => f.departmentId === stu.departmentId) ??
            prev.feeStructures[0];
          if (!structure) return null;
          return {
            id: uid('due'),
            studentId: stu.id,
            feeStructureId: structure.id,
            categoryName: structure.feeCategory,
            amountDue: structure.amount,
            amountPaid: 0,
            concessionAmount: 0,
            fineAmount: 0,
            dueDate: '2027-01-15',
            status: 'PENDING' as const,
          };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null);

      return {
        ...prev,
        students: [...createdStudents, ...prev.students],
        feeDues: [...createdDues, ...prev.feeDues],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_1',
          action: 'STUDENTS_BULK_IMPORTED',
          entityTable: 'students',
          entityId: `batch-${createdStudents.length}`,
          summary: `Bulk CSV imported ${createdStudents.length} student(s) and created fee dues`,
        }),
      };
    });
    notify(`Imported ${rows.length} student(s) and created fee dues.`);
    return rows.length;
  };

  const issueCertificate = (
    studentId: string,
    certificateType: CertificateType,
    purpose: string
  ) => {
    setState((prev) => {
      const student = prev.students.find((s) => s.id === studentId);
      if (!student) return prev;
      const serialNo = `${activeTenant.shortCode}/${certificateType.slice(0, 3)}/2026/${String(
        183 + prev.certificates.length
      ).padStart(4, '0')}`;
      const certId = uid('cert');
      const issuedDate = new Date().toISOString().slice(0, 10);

      setPrintableDoc({
        kind: 'CERTIFICATE',
        title: `${certificateType.replace('_', ' ')} CERTIFICATE`,
        subtitle: `${activeTenant.name} · ${activeTenant.city}`,
        serialNo,
        issuedDate,
        fields: [
          { label: 'Student Name', value: student.fullName },
          { label: 'PIN / Roll Number', value: student.pinOrRollNo },
          { label: regionProfile.studentIdLabel, value: `${student.apaarId} / ${student.abcId}` },
          {
            label: 'Department & Semester',
            value: `${
              prev.departments.find((d) => d.id === student.departmentId)?.name ?? ''
            } (Sem ${student.semester})`,
          },
          { label: 'Guardian', value: student.guardianName },
          { label: 'Purpose / Remarks', value: purpose || 'Official Academic Record' },
        ],
        footerNote:
          'Certified that the above particulars match the Central Student Information Register. Digitally verified via ClassTurn Institute ERP.',
        barcodeValue: serialNo,
      });

      return {
        ...prev,
        certificates: [
          {
            id: certId,
            studentId,
            certificateType,
            serialNo,
            issuedDate,
            purpose: purpose || 'Official Academic Record',
          },
          ...prev.certificates,
        ],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_1',
          action: 'CERTIFICATE_ISSUED',
          entityTable: 'certificates_issued',
          entityId: certId,
          summary: `Issued ${certificateType} (${serialNo}) for ${student.fullName} (${student.pinOrRollNo})`,
        }),
      };
    });
  };

  // WING 2: Academics, Timetable & Attendance
  const markDailyAttendance: ErpContextValue['markDailyAttendance'] = (
    subjectId,
    attendanceDate,
    periodNo,
    entries
  ) => {
    pushUndoSnapshot(`Save Attendance (${attendanceDate} P${periodNo})`);
    const absentCount = entries.filter((e) => e.status === 'ABSENT').length;
    setState((prev) => {
      const subject = prev.subjects.find((s) => s.id === subjectId);
      const filteredExisting = prev.attendanceRecords.filter(
        (r) =>
          !(
            r.attendanceDate === attendanceDate &&
            r.periodNo === periodNo &&
            entries.some((e) => e.studentId === r.studentId)
          )
      );
      const newRecords = entries.map((e) => ({
        id: uid('att'),
        studentId: e.studentId,
        subjectId,
        attendanceDate,
        periodNo,
        status: e.status,
      }));
      const mergedAttendance = [...newRecords, ...filteredExisting];

      // Cross-Wing Trigger (Blueprint §4): Marking ABSENT triggers Parent SMS/WhatsApp Alert in Wing 7
      const absentEntries = entries.filter((e) => e.status === 'ABSENT');
      const alertNotices: NoticeCircular[] = absentEntries.map((entry) => {
        const stu = prev.students.find((s) => s.id === entry.studentId);
        const summary = calculateAttendancePercentage(mergedAttendance, entry.studentId, 75);
        return {
          id: uid('not'),
          title: `Absence Alert: ${stu?.fullName ?? 'Student'} (${stu?.pinOrRollNo ?? ''})`,
          body: `Marked ABSENT in ${subject?.code ?? 'Class'} (${subject?.name ?? ''}) on ${attendanceDate} Period ${periodNo}. Cumulative attendance is now ${summary.percentage.toFixed(1)}%${summary.isShortage ? ' — BELOW 75% HALL TICKET THRESHOLD' : ''}. Sent to guardian ${stu?.guardianName ?? ''} (${stu?.guardianPhone ?? ''}).`,
          category: 'Attendance Alert',
          targetRoles: ['Student / Parent', 'HOD'],
          channel: 'WhatsApp + SMS',
          publishedAt: new Date().toISOString(),
        };
      });

      return {
        ...prev,
        attendanceRecords: mergedAttendance,
        notices: [...alertNotices, ...prev.notices],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_2',
          action: 'ATTENDANCE_MARKED',
          entityTable: 'student_attendance',
          entityId: `${subjectId}-${attendanceDate}-P${periodNo}`,
          summary: `Saved attendance for ${subject?.code ?? subjectId} (${attendanceDate}, P${periodNo}): ${entries.length} students, ${absentCount} absent`,
        }),
      };
    });
    notify(
      absentCount > 0
        ? `Attendance saved. ${absentCount} guardian absence alert(s) posted to Notices.`
        : 'Attendance saved.'
    );
  };

  const regenerateDepartmentTimetable = (departmentId?: string) => {
    const seedOffset = Math.floor(Date.now() / 1000) % 97;
    let summaryMsg = '';
    setState((prev) => {
      const solved = solveMultiBranchTimetable({
        departments: prev.departments,
        subjects: prev.subjects,
        employees: prev.employees,
        employeeLeaves: prev.employeeLeaves,
        config: prev.timetableConfig,
        unavailableKeys: prev.facultyUnavailableKeys,
        locks: prev.timetableLocks,
        targetDepartmentId: departmentId,
        existingSlots: prev.timetableSlots,
        seedOffset,
      });
      const scopeLabel = departmentId
        ? prev.departments.find((d) => d.id === departmentId)?.code ?? departmentId
        : 'All 5 Branches';
      summaryMsg = `Solved ${solved.stats.totalSlots} periods for ${scopeLabel} (${solved.stats.lockedPreserved} locked cell(s) preserved, ${solved.stats.facultyClashes} clashes).`;
      return {
        ...prev,
        timetableSlots: solved.slots,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_2',
          action: 'TIMETABLE_GENERATED',
          entityTable: 'timetable_slots',
          entityId: departmentId ?? 'all-branches',
          summary: summaryMsg,
        }),
      };
    });
    notify(summaryMsg || 'Clash-free timetable generated while preserving locked slots.');
  };

  const updateTimetableConfig: ErpContextValue['updateTimetableConfig'] = (next) => {
    setState((prev) => {
      const mergedCfg: TimetableConfig = { ...prev.timetableConfig, ...next };
      const solved = solveMultiBranchTimetable({
        departments: prev.departments,
        subjects: prev.subjects,
        employees: prev.employees,
        employeeLeaves: prev.employeeLeaves,
        config: mergedCfg,
        unavailableKeys: prev.facultyUnavailableKeys,
        locks: prev.timetableLocks,
        existingSlots: prev.timetableSlots,
      });
      return {
        ...prev,
        timetableConfig: mergedCfg,
        timetableSlots: solved.slots,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_2',
          action: 'TIMETABLE_CONFIG_UPDATED',
          entityTable: 'timetable_config',
          entityId: 'working-day-settings',
          summary: `Updated Working Day Settings (${mergedCfg.days}d × ${mergedCfg.periodsPerDay}p, start ${mergedCfg.startTime}, lunch after P${mergedCfg.lunchAfterPeriod})`,
        }),
      };
    });
    notify('Working Day Settings saved and all branch schedules refreshed.');
  };

  const toggleTimetableSlotLock = (slot: TimetableSlot) => {
    setState((prev) => {
      const key = makeTimetableLockKey(
        slot.departmentId,
        slot.semester,
        slot.section,
        slot.dayOfWeek,
        slot.periodNo
      );
      const nextLocks = { ...prev.timetableLocks };
      if (nextLocks[key]) {
        delete nextLocks[key];
      } else {
        nextLocks[key] = {
          subjectId: slot.subjectId,
          facultyId: slot.facultyId,
          roomNo: slot.roomNo,
        };
      }
      return {
        ...prev,
        timetableLocks: nextLocks,
      };
    });
  };

  const clearTimetableLocks = (departmentId?: string) => {
    setState((prev) => {
      if (!departmentId) {
        return { ...prev, timetableLocks: {} };
      }
      const nextLocks: typeof prev.timetableLocks = {};
      Object.entries(prev.timetableLocks).forEach(([k, v]) => {
        if (!k.startsWith(`${departmentId}|`)) nextLocks[k] = v;
      });
      return { ...prev, timetableLocks: nextLocks };
    });
    notify(departmentId ? 'Cleared locked slots for selected branch.' : 'Cleared all locked timetable slots.');
  };

  const toggleFacultyUnavailable = (facultyId: string, dayOfWeek: number, periodNo: number) => {
    setState((prev) => {
      const key = makeUnavailableKey(facultyId, dayOfWeek, periodNo);
      const exists = prev.facultyUnavailableKeys.includes(key);
      return {
        ...prev,
        facultyUnavailableKeys: exists
          ? prev.facultyUnavailableKeys.filter((k) => k !== key)
          : [...prev.facultyUnavailableKeys, key],
      };
    });
  };

  const toggleFacultyDayUnavailable = (facultyId: string, dayOfWeek: number) => {
    setState((prev) => {
      const periods = Array.from({ length: prev.timetableConfig.periodsPerDay }, (_, i) => i + 1);
      const dayKeys = periods.map((p) => makeUnavailableKey(facultyId, dayOfWeek, p));
      const allMarked = dayKeys.every((k) => prev.facultyUnavailableKeys.includes(k));
      const base = prev.facultyUnavailableKeys.filter((k) => !dayKeys.includes(k));
      return {
        ...prev,
        facultyUnavailableKeys: allMarked ? base : [...base, ...dayKeys],
      };
    });
  };

  const updateFacultyWeeklyTarget = (employeeId: string, hours: number) => {
    const safeHours = Math.max(0, Math.min(40, Math.round(hours)));
    setState((prev) => ({
      ...prev,
      facultyWeeklyTargets: {
        ...prev.facultyWeeklyTargets,
        [employeeId]: safeHours,
      },
    }));
  };

  const assignTimetableSubstitute = (slotId: string, substituteFacultyId: string) => {
    setState((prev) => {
      const subEmp = prev.employees.find((e) => e.id === substituteFacultyId);
      return {
        ...prev,
        timetableSlots: prev.timetableSlots.map((slot) =>
          slot.id === slotId ? { ...slot, substituteFacultyId } : slot
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_2',
          action: 'SUBSTITUTE_ASSIGNED',
          entityTable: 'timetable_slots',
          entityId: slotId,
          summary: `Assigned substitute faculty ${subEmp?.fullName ?? substituteFacultyId} to timetable slot ${slotId}`,
        }),
      };
    });
    notify('Substitute faculty assigned to timetable slot.');
  };

  const addAssignment: ErpContextValue['addAssignment'] = (input) => {
    setState((prev) => ({
      ...prev,
      assignments: [
        {
          id: uid('asgn'),
          ...input,
          submissionsCount: 0,
          totalStudents: prev.students.length,
        },
        ...prev.assignments,
      ],
    }));
    notify(`Assignment "${input.title}" published to students.`);
  };

  // WING 3: Exams & OBE
  const addExam: ErpContextValue['addExam'] = (input) => {
    pushUndoSnapshot(`Create Exam ${input.name}`);
    const id = uid('exam');
    setState((prev) => ({
      ...prev,
      exams: [{ ...input, id }, ...prev.exams],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_CREATED',
        entityTable: 'exams',
        entityId: id,
        summary: `Created examination "${input.name}" (${input.examType}, ${input.startDate} to ${input.endDate})`,
      }),
    }));
    notify(`Created exam "${input.name}".`);
  };

  const deleteExam = (examId: string) => {
    const target = latestStateRef.current.exams.find((e) => e.id === examId);
    if (!target) return;
    pushUndoSnapshot(`Delete Exam ${target.name}`);
    setState((prev) => ({
      ...prev,
      exams: prev.exams.filter((e) => e.id !== examId),
      examSchedules: prev.examSchedules.filter((s) => s.examId !== examId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_DELETED',
        entityTable: 'exams',
        entityId: examId,
        summary: `Deleted exam "${target.name}" and its schedules`,
      }),
    }));
    notify(`Deleted exam "${target.name}".`);
  };

  const addExamSchedule: ErpContextValue['addExamSchedule'] = (input) => {
    pushUndoSnapshot('Add Exam Schedule');
    const id = uid('sch');
    setState((prev) => ({
      ...prev,
      examSchedules: [...prev.examSchedules, { ...input, id }],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_SCHEDULE_ADDED',
        entityTable: 'exam_schedules',
        entityId: id,
        summary: `Scheduled exam on ${input.examDate} (${input.session}) in ${input.roomNo} (Max ${input.maxMarks}, Pass ${input.passMarks})`,
      }),
    }));
    notify(`Added exam schedule for ${input.examDate} (${input.session}).`);
  };

  const deleteExamSchedule = (scheduleId: string) => {
    pushUndoSnapshot('Remove Exam Schedule');
    setState((prev) => ({
      ...prev,
      examSchedules: prev.examSchedules.filter((s) => s.id !== scheduleId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_SCHEDULE_DELETED',
        entityTable: 'exam_schedules',
        entityId: scheduleId,
        summary: `Removed exam schedule ${scheduleId}`,
      }),
    }));
    notify('Removed exam schedule.');
  };

  const updateExamMark = (
    examScheduleId: string,
    studentId: string,
    marksObtained: number,
    isAbsent: boolean
  ) => {
    setState((prev) => {
      const schedule = prev.examSchedules.find((s) => s.id === examScheduleId);
      const student = prev.students.find((s) => s.id === studentId);
      if (!schedule || !student) return prev;
      const gradeRes = calculateGlobalGrade(
        marksObtained,
        schedule.maxMarks,
        schedule.passMarks,
        isAbsent,
        regionProfile.gradingScale
      );
      const existing = prev.examMarks.find(
        (m) => m.examScheduleId === examScheduleId && m.studentId === studentId
      );
      const nextMarks = existing
        ? prev.examMarks.map((m) =>
            m.id === existing.id
              ? {
                  ...m,
                  marksObtained: isAbsent ? 0 : marksObtained,
                  grade: gradeRes.grade,
                  isAbsent,
                  moderatedBy: prev.activeRole,
                }
              : m
          )
        : [
            ...prev.examMarks,
            {
              id: uid('mk'),
              examScheduleId,
              studentId,
              marksObtained: isAbsent ? 0 : marksObtained,
              grade: gradeRes.grade,
              isAbsent,
              moderatedBy: prev.activeRole,
            },
          ];

      return {
        ...prev,
        examMarks: nextMarks,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_3',
          action: 'EXAM_MARKS_UPDATED',
          entityTable: 'exam_marks',
          entityId: existing?.id ?? `${examScheduleId}-${studentId}`,
          summary: `Recorded marks for ${student.fullName} (${student.pinOrRollNo}): ${isAbsent ? 'ABSENT' : `${marksObtained}/${schedule.maxMarks} (${gradeRes.grade})`}`,
          oldValues: existing ? { marksObtained: existing.marksObtained, grade: existing.grade } : undefined,
          newValues: { marksObtained: isAbsent ? 0 : marksObtained, grade: gradeRes.grade },
        }),
      };
    });
    notify('Exam marks saved and recorded in immutable Audit Log.');
  };

  const bulkImportExamMarks: ErpContextValue['bulkImportExamMarks'] = (examScheduleId, rows) => {
    if (rows.length === 0) return 0;
    setState((prev) => {
      const schedule = prev.examSchedules.find((s) => s.id === examScheduleId);
      if (!schedule) return prev;
      let nextMarks = [...prev.examMarks];
      for (const row of rows) {
        const gradeRes = calculateGlobalGrade(
          row.marksObtained,
          schedule.maxMarks,
          schedule.passMarks,
          row.isAbsent,
          regionProfile.gradingScale
        );
        const existingIdx = nextMarks.findIndex(
          (m) => m.examScheduleId === examScheduleId && m.studentId === row.studentId
        );
        if (existingIdx >= 0) {
          nextMarks[existingIdx] = {
            ...nextMarks[existingIdx],
            marksObtained: row.isAbsent ? 0 : row.marksObtained,
            grade: gradeRes.grade,
            isAbsent: row.isAbsent,
            moderatedBy: prev.activeRole,
          };
        } else {
          nextMarks.push({
            id: uid('mk'),
            examScheduleId,
            studentId: row.studentId,
            marksObtained: row.isAbsent ? 0 : row.marksObtained,
            grade: gradeRes.grade,
            isAbsent: row.isAbsent,
            moderatedBy: prev.activeRole,
          });
        }
      }
      return {
        ...prev,
        examMarks: nextMarks,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_3',
          action: 'EXAM_MARKS_BULK_IMPORTED',
          entityTable: 'exam_marks',
          entityId: examScheduleId,
          summary: `Bulk CSV imported ${rows.length} student mark record(s) for schedule ${examScheduleId}`,
        }),
      };
    });
    notify(`Imported ${rows.length} mark record(s) via CSV into Gradebook.`);
    return rows.length;
  };

  const updateObeAttainmentValues = (
    outcomeId: string,
    directAttainment: number,
    indirectSurveyAvg: number
  ) => {
    setState((prev) => ({
      ...prev,
      obeOutcomes: prev.obeOutcomes.map((co) =>
        co.id === outcomeId ? { ...co, directAttainment, indirectSurveyAvg } : co
      ),
    }));
  };

  const updateExamRoom: ErpContextValue['updateExamRoom'] = (roomId, patch) => {
    setState((prev) => ({
      ...prev,
      examRooms: prev.examRooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
    }));
  };

  const addExamRoom: ErpContextValue['addExamRoom'] = (room) => {
    const newId = uid('room');
    setState((prev) => ({
      ...prev,
      examRooms: [...prev.examRooms, { ...room, id: newId }],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_ROOM_ADDED',
        entityTable: 'exam_rooms',
        entityId: newId,
        summary: `Added exam hall ${room.name} (${room.rows}×${room.cols} benches, ${room.benchSeats} seats/bench)`,
      }),
    }));
    notify(`Exam hall ${room.name} added.`);
  };

  const removeExamRoom = (roomId: string) => {
    setState((prev) => ({
      ...prev,
      examRooms: prev.examRooms.filter((r) => r.id !== roomId),
    }));
  };

  const updateInvigilationSettings = (ratio: number, buffer: number) => {
    setState((prev) => ({
      ...prev,
      invigilationRatio: Math.max(10, Math.min(60, Math.round(ratio))),
      invigilationBuffer: Math.max(0, Math.min(10, Math.round(buffer))),
    }));
  };

  const toggleInvigilationDuty = (
    employeeId: string,
    sessionKey: string,
    nextAssigned: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      invigilationOverrides: {
        ...prev.invigilationOverrides,
        [`${employeeId}|${sessionKey}`]: nextAssigned,
      },
    }));
  };

  const clearInvigilationOverrides = () => {
    setState((prev) => ({
      ...prev,
      invigilationOverrides: {},
    }));
    notify('Invigilation duty overrides cleared — auto seniority balance restored.');
  };

  const saveSeatingSession = (session: SavedSeatingSession) => {
    setState((prev) => ({
      ...prev,
      savedSeatingSessions: {
        ...prev.savedSeatingSessions,
        [session.sessionKey]: session,
      },
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_SEATING_SAVED',
        entityTable: 'exam_seating_sessions',
        entityId: session.sessionKey,
        summary: `Saved seating arrangement for ${session.examDate} (${session.session}) across ${session.rooms.length} halls`,
      }),
    }));
  };

  // WING 4: Finance & Fees
  const collectFeePayment: ErpContextValue['collectFeePayment'] = ({
    dueId,
    amountPaid,
    paymentMode,
    referenceId,
  }) => {
    setState((prev) => {
      const due = prev.feeDues.find((d) => d.id === dueId);
      if (!due || amountPaid <= 0) return prev;
      const student = prev.students.find((s) => s.id === due.studentId);
      const netPayable = Math.max(0, due.amountDue - due.concessionAmount + due.fineAmount);
      const updatedPaid = Math.min(netPayable, due.amountPaid + amountPaid);
      const nextStatus = updatedPaid >= netPayable ? 'PAID' : 'PARTIAL';
      const receiptNo = `RCT-2026-${String(1004 + prev.feePayments.length)}`;
      const paymentId = uid('pay');

      return {
        ...prev,
        feeDues: prev.feeDues.map((d) =>
          d.id === dueId ? { ...d, amountPaid: updatedPaid, status: nextStatus } : d
        ),
        feePayments: [
          {
            id: paymentId,
            studentFeeDueId: dueId,
            studentId: due.studentId,
            receiptNo,
            amountPaid,
            paymentMode,
            referenceId: referenceId || `${paymentMode}-${Date.now().toString().slice(-6)}`,
            paidAt: new Date().toISOString(),
            isReverted: false,
          },
          ...prev.feePayments,
        ],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'FEE_PAYMENT_RECORDED',
          entityTable: 'fee_payments',
          entityId: paymentId,
          summary: `Collected ${formatTenantCurrency(amountPaid, activeTenant)} from ${student?.fullName ?? due.studentId} (${student?.pinOrRollNo ?? ''}) via ${paymentMode} · Receipt ${receiptNo}`,
          oldValues: { amountPaid: due.amountPaid, status: due.status },
          newValues: { amountPaid: updatedPaid, status: nextStatus, receiptNo },
        }),
      };
    });
    notify('Fee collected. Exam Hall Ticket eligibility updated.');
  };

  const applyFeeConcession = (dueId: string, concessionAmount: number) => {
    setState((prev) => {
      const due = prev.feeDues.find((d) => d.id === dueId);
      if (!due) return prev;
      const netPayable = Math.max(0, due.amountDue - concessionAmount + due.fineAmount);
      const nextStatus = due.amountPaid >= netPayable ? 'PAID' : due.amountPaid > 0 ? 'PARTIAL' : 'PENDING';
      return {
        ...prev,
        feeDues: prev.feeDues.map((d) =>
          d.id === dueId ? { ...d, concessionAmount, status: nextStatus } : d
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'FEE_CONCESSION_APPROVED',
          entityTable: 'student_fee_dues',
          entityId: dueId,
          summary: `Applied scholarship/concession of ${formatTenantCurrency(concessionAmount, activeTenant)} on due ${dueId}`,
          oldValues: { concessionAmount: due.concessionAmount },
          newValues: { concessionAmount },
        }),
      };
    });
    notify('Scholarship / concession applied to student ledger.');
  };

  const revertFeePayment = (paymentId: string) => {
    setState((prev) => {
      const pay = prev.feePayments.find((p) => p.id === paymentId);
      if (!pay || pay.isReverted) return prev;
      return {
        ...prev,
        feePayments: prev.feePayments.map((p) =>
          p.id === paymentId ? { ...p, isReverted: true } : p
        ),
        feeDues: prev.feeDues.map((d) => {
          if (d.id !== pay.studentFeeDueId) return d;
          const nextPaid = Math.max(0, d.amountPaid - pay.amountPaid);
          return { ...d, amountPaid: nextPaid, status: nextPaid === 0 ? 'PENDING' : 'PARTIAL' };
        }),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'FEE_PAYMENT_REVERTED',
          entityTable: 'fee_payments',
          entityId: paymentId,
          summary: `Reverted receipt ${pay.receiptNo} (${formatTenantCurrency(pay.amountPaid, activeTenant)})`,
          oldValues: { isReverted: false },
          newValues: { isReverted: true },
        }),
      };
    });
    notify('Receipt reverted and logged in immutable Audit Trail.');
  };

  const issueFeeRefund: ErpContextValue['issueFeeRefund'] = (input) => {
    const current = latestStateRef.current;
    const due = current.feeDues.find((d) => d.id === input.dueId);
    if (!due) return;
    const refundAmt = Math.min(due.amountPaid, Math.max(0, Math.round(input.amount)));
    if (refundAmt <= 0) return;

    const student = current.students.find((s) => s.id === due.studentId);
    const voucherNo = `CN-${activeTenant.shortCode}-${String((current.feeRefunds?.length ?? 0) + 101)}`;
    const refundRec: FeeRefund = {
      id: uid('ref'),
      voucherNo,
      studentId: due.studentId,
      dueId: due.id,
      categoryName: due.categoryName,
      amount: refundAmt,
      refundMode: input.refundMode,
      referenceNo: input.referenceNo?.trim() || voucherNo,
      reason: input.reason.trim() || 'Student withdrawal / fee adjustment',
      refundedAt: new Date().toISOString().slice(0, 10),
    };

    pushUndoSnapshot(`Issue Refund Credit Note ${voucherNo}`, current);
    setState((prev) => ({
      ...prev,
      feeRefunds: [refundRec, ...(prev.feeRefunds ?? [])],
      feeDues: prev.feeDues.map((d) => {
        if (d.id !== due.id) return d;
        const nextPaid = Math.max(0, d.amountPaid - refundAmt);
        const netPayable = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
        const nextStatus =
          nextPaid >= netPayable ? 'PAID' : nextPaid > 0 ? 'PARTIAL' : 'PENDING';
        return { ...d, amountPaid: nextPaid, status: nextStatus };
      }),
      students: input.markWithdrawn
        ? prev.students.map((s) => (s.id === due.studentId ? { ...s, status: 'DETAINED' } : s))
        : prev.students,
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'FEE_REFUND_CREDIT_NOTE_ISSUED',
        entityTable: 'fee_refunds',
        entityId: refundRec.id,
        summary: `Issued Credit Note ${voucherNo} for ${formatTenantCurrency(refundAmt, activeTenant)} to ${student?.fullName ?? due.studentId} (${refundRec.reason})`,
      }),
    }));
    notify(`Credit Note ${voucherNo} issued (${formatTenantCurrency(refundAmt, activeTenant)} refunded).`);
  };

  const addLedgerExpense: ErpContextValue['addLedgerExpense'] = (input) => {
    pushUndoSnapshot(`Post Expense ${input.voucherNo}`);
    const id = uid('exp');
    setState((prev) => ({
      ...prev,
      ledgerExpenses: [{ id, ...input, tallyExported: false }, ...prev.ledgerExpenses],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'EXPENSE_VOUCHER_CREATED',
        entityTable: 'ledger_expenses',
        entityId: id,
        summary: `Logged expense ${input.voucherNo}: ${formatTenantCurrency(input.amount, activeTenant)} to ${input.vendorName}`,
      }),
    }));
    notify(`Expense voucher ${input.voucherNo} recorded.`);
  };

  const deleteLedgerExpense = (expenseId: string) => {
    const exp = latestStateRef.current.ledgerExpenses.find((e) => e.id === expenseId);
    if (!exp) return;
    pushUndoSnapshot(`Void Expense ${exp.voucherNo}`);
    setState((prev) => ({
      ...prev,
      ledgerExpenses: prev.ledgerExpenses.filter((e) => e.id !== expenseId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_4',
        action: 'EXPENSE_VOUCHER_VOIDED',
        entityTable: 'ledger_expenses',
        entityId: expenseId,
        summary: `Voided expense voucher ${exp.voucherNo} (${formatTenantCurrency(exp.amount, activeTenant)} to ${exp.vendorName})`,
      }),
    }));
    notify(`Voided expense voucher ${exp.voucherNo}.`);
  };

  const markAllExpensesTallyExported = () => {
    setState((prev) => ({
      ...prev,
      ledgerExpenses: prev.ledgerExpenses.map((e) => ({ ...e, tallyExported: true })),
    }));
  };

  // WING 5: HR & Payroll
  const addEmployee: ErpContextValue['addEmployee'] = (input) => {
    pushUndoSnapshot(`Add Staff ${input.fullName}`);
    const id = uid('emp');
    setState((prev) => ({
      ...prev,
      employees: [
        {
          ...input,
          id,
          fdpCount: 0,
          isActive: true,
        },
        ...prev.employees,
      ],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_5',
        action: 'EMPLOYEE_ADDED',
        entityTable: 'employees',
        entityId: id,
        summary: `Onboarded ${input.fullName} (${input.employeeCode}, ${input.designation})`,
      }),
    }));
    notify(`Onboarded ${input.fullName} (${input.employeeCode}) to Staff Service Book.`);
  };

  const deleteEmployee = (employeeId: string) => {
    const emp = latestStateRef.current.employees.find((e) => e.id === employeeId);
    if (!emp) return;
    pushUndoSnapshot(`Remove Staff ${emp.fullName}`);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== employeeId),
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_5',
        action: 'EMPLOYEE_REMOVED',
        entityTable: 'employees',
        entityId: employeeId,
        summary: `Removed staff record ${emp.fullName} (${emp.employeeCode})`,
      }),
    }));
    notify(`Removed ${emp.fullName}. Click Undo to restore.`);
  };

  const applyEmployeeLeave: ErpContextValue['applyEmployeeLeave'] = (input) => {
    const id = uid('lv');
    setState((prev) => ({
      ...prev,
      employeeLeaves: [{ id, ...input, status: 'PENDING' }, ...prev.employeeLeaves],
    }));
    notify('Staff leave request submitted for HOD -> Principal approval.');
  };

  const updateLeaveStatus = (leaveId: string, status: LeaveStatus) => {
    pushUndoSnapshot(`Update Leave Status (${status})`);
    setState((prev) => {
      const leave = prev.employeeLeaves.find((l) => l.id === leaveId);
      if (!leave) return prev;
      const emp = prev.employees.find((e) => e.id === leave.employeeId);
      return {
        ...prev,
        employeeLeaves: prev.employeeLeaves.map((l) =>
          l.id === leaveId ? { ...l, status, approvedBy: prev.activeRole } : l
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_5',
          action: 'LEAVE_STATUS_UPDATED',
          entityTable: 'employee_leaves',
          entityId: leaveId,
          summary: `${emp?.fullName ?? leave.employeeId} ${leave.leaveType} leave marked ${status}`,
          oldValues: { status: leave.status },
          newValues: { status },
        }),
      };
    });
    notify(
      status === 'APPROVED'
        ? 'Leave approved. Timetable classes flagged for substitution.'
        : `Leave status updated to ${status}.`
    );
  };

  const runMonthlyPayroll = (payMonth: string) => {
    pushUndoSnapshot(`Run Payroll (${payMonth})`);
    setState((prev) => {
      const existingEmpIds = new Set(
        prev.payrollRuns.filter((p) => p.payMonth === payMonth).map((p) => p.employeeId)
      );
      const newRuns = prev.employees
        .filter((e) => e.isActive && !existingEmpIds.has(e.id))
        .map((e) => {
          const earnings = { basic: e.basicSalary, da: e.da, hra: e.hra };
          const deductions = { pf: e.pf, pt: e.pt, tds: e.tds };
          const { netSalary } = calculatePayrollNet(earnings, deductions);
          return {
            id: uid('pr'),
            employeeId: e.id,
            payMonth,
            earnings,
            deductions,
            netSalary,
            status: 'PROCESSED' as const,
          };
        });
      return {
        ...prev,
        payrollRuns: [...newRuns, ...prev.payrollRuns],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_5',
          action: 'PAYROLL_RUN_EXECUTED',
          entityTable: 'payroll_runs',
          entityId: payMonth,
          summary: `Processed ${newRuns.length} payroll slip(s) for ${payMonth}`,
        }),
      };
    });
    notify(`Monthly payroll processed for ${payMonth}.`);
  };

  // WING 6: Campus Operations
  const addLibraryBook: ErpContextValue['addLibraryBook'] = (input) => {
    pushUndoSnapshot(`Add Library Book ${input.title}`);
    setState((prev) => ({
      ...prev,
      libraryBooks: [{ id: uid('bk'), ...input, status: 'AVAILABLE' }, ...prev.libraryBooks],
    }));
    notify(`Added "${input.title}" to Library catalog.`);
  };

  const toggleLibraryBookIssue = (bookId: string, studentId?: string) => {
    setState((prev) => ({
      ...prev,
      libraryBooks: prev.libraryBooks.map((b) => {
        if (b.id !== bookId) return b;
        if (b.status === 'ISSUED') {
          return { ...b, status: 'AVAILABLE', issuedToStudentId: undefined, dueDate: undefined };
        }
        const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        return {
          ...b,
          status: 'ISSUED',
          issuedToStudentId: studentId ?? prev.students[0]?.id,
          dueDate: due,
        };
      }),
    }));
  };

  const addHostelRoom: ErpContextValue['addHostelRoom'] = (input) => {
    pushUndoSnapshot(`Add Hostel Room ${input.roomNo}`);
    setState((prev) => ({
      ...prev,
      hostelRooms: [{ id: uid('hr'), ...input, occupiedCount: 0 }, ...prev.hostelRooms],
    }));
    notify(`Added hostel room ${input.blockName} ${input.roomNo}.`);
  };

  const updateHostelOccupancy = (roomId: string, delta: 1 | -1) => {
    setState((prev) => ({
      ...prev,
      hostelRooms: prev.hostelRooms.map((r) =>
        r.id === roomId
          ? { ...r, occupiedCount: Math.max(0, Math.min(r.capacity, r.occupiedCount + delta)) }
          : r
      ),
    }));
  };

  const addTransportRoute: ErpContextValue['addTransportRoute'] = (input) => {
    pushUndoSnapshot(`Add Transport Route ${input.routeName}`);
    setState((prev) => ({
      ...prev,
      transportRoutes: [{ id: uid('tr'), ...input, assignedSeats: 0 }, ...prev.transportRoutes],
    }));
    notify(`Added transport route ${input.routeName}.`);
  };

  const addStoreItem: ErpContextValue['addStoreItem'] = (input) => {
    pushUndoSnapshot(`Add Store Item ${input.name}`);
    setState((prev) => ({
      ...prev,
      storeItems: [{ id: uid('st'), ...input, status: 'ACTIVE' }, ...prev.storeItems],
    }));
    notify(`Added "${input.name}" to Campus Stores.`);
  };

  const adjustStoreStock = (itemId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      storeItems: prev.storeItems.map((i) =>
        i.id === itemId ? { ...i, quantityInStock: Math.max(0, i.quantityInStock + delta) } : i
      ),
    }));
  };

  const markStoreItemStatus: ErpContextValue['markStoreItemStatus'] = (itemId, status) => {
    setState((prev) => ({
      ...prev,
      storeItems: prev.storeItems.map((i) => (i.id === itemId ? { ...i, status } : i)),
    }));
  };

  const checkInVisitor: ErpContextValue['checkInVisitor'] = (input) => {
    setState((prev) => ({
      ...prev,
      gateVisitors: [
        { id: uid('gv'), ...input, checkInAt: new Date().toISOString() },
        ...prev.gateVisitors,
      ],
    }));
    notify(`Gate pass issued for visitor ${input.visitorName}.`);
  };

  const checkOutVisitor = (visitorId: string) => {
    setState((prev) => ({
      ...prev,
      gateVisitors: prev.gateVisitors.map((v) =>
        v.id === visitorId ? { ...v, checkOutAt: new Date().toISOString() } : v
      ),
    }));
  };

  // WING 7: Comms, Placement & Governance
  const publishNotice: ErpContextValue['publishNotice'] = (input) => {
    setState((prev) => ({
      ...prev,
      notices: [{ id: uid('not'), ...input, publishedAt: new Date().toISOString() }, ...prev.notices],
    }));
    notify(`Notice "${input.title}" published via ${input.channel}.`);
  };

  const addPlacementDrive: ErpContextValue['addPlacementDrive'] = (input) => {
    setState((prev) => ({
      ...prev,
      placementDrives: [{ id: uid('drv'), ...input }, ...prev.placementDrives],
    }));
    notify(`Campus placement drive added for ${input.companyName}.`);
  };

  const registerStudentForDrive = (driveId: string, studentId: string) => {
    setState((prev) => {
      const exists = prev.placementApplications.some(
        (a) => a.driveId === driveId && a.studentId === studentId
      );
      if (exists) return prev;
      return {
        ...prev,
        placementApplications: [
          { id: uid('pa'), driveId, studentId, status: 'APPLIED' },
          ...prev.placementApplications,
        ],
      };
    });
    notify('Student registered for campus placement drive.');
  };

  const updatePlacementStatus: ErpContextValue['updatePlacementStatus'] = (
    applicationId,
    status
  ) => {
    setState((prev) => ({
      ...prev,
      placementApplications: prev.placementApplications.map((a) =>
        a.id === applicationId ? { ...a, status } : a
      ),
    }));
  };

  const addGrievance: ErpContextValue['addGrievance'] = (input) => {
    setState((prev) => ({
      ...prev,
      grievances: [
        {
          id: uid('grv'),
          ...input,
          status: 'OPEN',
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.grievances,
      ],
    }));
    notify('Grievance ticket logged for committee review.');
  };

  const updateGrievance: ErpContextValue['updateGrievance'] = (
    grievanceId,
    status,
    actionTaken
  ) => {
    setState((prev) => ({
      ...prev,
      grievances: prev.grievances.map((g) =>
        g.id === grievanceId ? { ...g, status, actionTaken } : g
      ),
    }));
  };

  return (
    <ErpContext.Provider
      value={{
        state,
        activeNav,
        setActiveNav,
        activeSubTab,
        setActiveSubTab,
        navigateTo,
        activeTenant,
        regionProfile,
        terminology,
        rolePermissions,
        formatMoney,
        activeSubscriptions,
        isWingEnabled,
        printableDoc,
        setPrintableDoc,
        bannerNotice,
        dismissBannerNotice: () => setBannerNotice(null),
        canUndo: undoStack.length > 0,
        lastUndoLabel: undoStack[0]?.label ?? null,
        undoLastAction,
        authUser,
        authReady,
        cloudSyncStatus,
        cloudSyncError,
        lastCloudSyncAt,
        driveAccessToken,
        clearDriveAccessToken,
        signInWithGoogle,
        signOutGoogle,
        syncNowToCloud,
        activeStudentId,
        setActiveStudentId,
        setActiveTenantId,
        setActiveRole,
        updateUpiConfig,
        updateBankConfig,
        markPortableBackupCompleted,
        runAcademicYearRollover,
        toggleWingSubscription,
        updateTenantRegion,
        addTenant,
        startBlankInstitute,
        addDepartment,
        deleteDepartment,
        addSubject,
        deleteSubject,
        addFeeStructure,
        deleteFeeStructure,
        generateFeeDuesForStructure,
        resetWorkspace,
        importWorkspaceJson,
        addEnquiry,
        advanceEnquiryStage,
        createAdmissionFromEnquiry,
        enrollApplicantAsStudent,
        updateStudent,
        deleteStudent,
        bulkImportStudents,
        issueCertificate,
        markDailyAttendance,
        regenerateDepartmentTimetable,
        updateTimetableConfig,
        toggleTimetableSlotLock,
        clearTimetableLocks,
        toggleFacultyUnavailable,
        toggleFacultyDayUnavailable,
        updateFacultyWeeklyTarget,
        assignTimetableSubstitute,
        addAssignment,
        addExam,
        deleteExam,
        addExamSchedule,
        deleteExamSchedule,
        updateExamMark,
        bulkImportExamMarks,
        updateObeAttainmentValues,
        updateExamRoom,
        addExamRoom,
        removeExamRoom,
        updateInvigilationSettings,
        toggleInvigilationDuty,
        clearInvigilationOverrides,
        saveSeatingSession,
        collectFeePayment,
        applyFeeConcession,
        revertFeePayment,
        issueFeeRefund,
        addLedgerExpense,
        deleteLedgerExpense,
        markAllExpensesTallyExported,
        addEmployee,
        deleteEmployee,
        applyEmployeeLeave,
        updateLeaveStatus,
        runMonthlyPayroll,
        addLibraryBook,
        toggleLibraryBookIssue,
        addHostelRoom,
        updateHostelOccupancy,
        addTransportRoute,
        addStoreItem,
        adjustStoreStock,
        markStoreItemStatus,
        checkInVisitor,
        checkOutVisitor,
        publishNotice,
        addPlacementDrive,
        registerStudentForDrive,
        updatePlacementStatus,
        addGrievance,
        updateGrievance,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
};

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used inside ErpProvider');
  return ctx;
}
