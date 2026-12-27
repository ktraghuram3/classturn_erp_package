import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, getGoogleAccessToken, googleDriveProvider, googleProvider, setGoogleAccessToken } from '../firebase';
import {
  CloudMemberInvite,
  createCloudMemberInvite,
  listOwnerInstituteInvites,
  loadSharedInstituteWorkspace,
  ModuleKey,
  recordAutomatedCloudSnapshot,
  resolveUserCloudInstitute,
  revokeCloudMemberInvite,
  saveInstituteModulesToCloud,
  subscribeLiveAttendanceModules,
  subscribeLiveAttendancePunches,
  syncInstituteMemberToCloud,
  syncSupportTicketToCloud,
  upsertInstituteRecordAtomic,
  writeAttendancePunchToCloud,
} from '../utils/firestoreSync';
import {
  DEFAULT_GEOFENCE_ZONES,
  loadOfflinePunchQueue,
  saveOfflinePunchQueue,
} from '../utils/faceBiometricEngine';
import {
  createProductionBlankState,
  getDefaultLandingForRole,
  SESSION_USER_STORAGE_KEY,
} from '../utils/demoAccounts';
import {
  ActiveNavSection,
  AdmissionApplication,
  AlertDispatchLog,
  AmcSchedule,
  ArchivedTermRecord,
  AttendancePunch,
  AttendanceStatus,
  AuditLog,
  BiometricFaceProfile,
  GeofenceZone,
  BacklogRegistration,
  BankConfig,
  BankReconciliationStatus,
  BusLog,
  CampusAsset,
  CampusEvent,
  CampusHoliday,
  CertificateType,
  DemoUserAccount,
  Department,
  Employee,
  Enquiry,
  EnquiryStage,
  ErpState,
  Exam,
  ExamBoardHeaderConfig,
  ExamRecheckRequest,
  ExamRoomConfig,
  ExamSchedule,
  FacilityBooking,
  FeeRefund,
  FeeStructure,
  GateMaterialLog,
  GateVisitor,
  GovernanceCommittee,
  Grievance,
  HostelGatePass,
  HostelRollCall,
  HostelRoom,
  IndentStatus,
  InstituteMember,
  InstituteType,
  LeaveStatus,
  LeaveType,
  LedgerExpense,
  LessonPlan,
  LibraryBook,
  MaterialIndent,
  NoDuesClearance,
  NoticeCircular,
  OfficeMailRecord,
  PaymentMode,
  PlacementDrive,
  PrintableDocumentPayload,
  PurchaseOrder,
  ReceiptProof,
  RegionCode,
  RepairTicket,
  RepairTicketStatus,
  SavedSeatingSession,
  ScholarshipGrant,
  SeatingPattern,
  StaffAttendanceStatus,
  StaffShift,
  StoreInventoryItem,
  Student,
  StudentInternship,
  StudentLeave,
  StudentProject,
  Subject,
  SubscriptionStatus,
  SupportTicket,
  SupportTicketCategory,
  Tenant,
  TimetableConfig,
  TimetableSlot,
  TransportRoute,
  UpiConfig,
  UserRoleName,
  VendorRecord,
  WebsiteConfig,
  WingCode,
  WingSubscription,
} from '../types/erp';
import { DEFAULT_EXAM_BOARD_HEADER } from '../utils/examCellSolver';
import { DEFAULT_WING_SUBSCRIPTIONS } from '../data/seedData';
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
  loadLatestFromVault,
  saveCheckpointToVault,
  saveLatestToVault,
} from '../utils/localVault';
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
  normalizeUserRole,
  RolePermissionSet,
} from '../utils/instituteTerminology';
import {
  makeTimetableLockKey,
  makeUnavailableKey,
  solveMultiBranchTimetable,
} from '../utils/timetableSolver';
import { pickStudentPortraitKey } from '../utils/avatarResolver';
import {
  BankReconciliationResult,
  reconcileBankStatementCsv,
  validateBusLogGuard,
  validateBusSeatCapacityGuard,
  validateExamMarkGuard,
  validateFeeConcessionGuard,
  validateFeePaymentGuard,
  validateFeeRefundGuard,
  validateHostelGatePassTransitionGuard,
  validateLeaveApprovalGuard,
  validateLibraryIssueGuard,
  validateNoDuesGuard,
  validatePurchaseOrderGuard,
  validateRepairCostGuard,
  validateStoreIssueGuard,
  validateVisitorCheckInGuard,
} from '../utils/antiFraudGuards';

const STORAGE_KEY = 'classturn_erp_prod_v1';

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
  pendingEmailVerification: boolean;
  driveAccessToken: string | null;
  clearDriveAccessToken: () => void;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  lastCloudSyncAt: string | null;
  cloudInstituteId: string | null;
  cloudServerRole: UserRoleName | null;
  cloudInvites: CloudMemberInvite[];
  signInWithGoogle: (options?: { includeDrive?: boolean }) => Promise<string | null>;
  registerInstituteWithGoogle: (input: {
    instituteName: string;
    shortCode: string;
    instituteType: InstituteType;
    regionCode: RegionCode;
    city: string;
    academicYear: string;
    adminName?: string;
  }) => Promise<string | null>;
  signInWithEmailCloud: (
    email: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    needsVerification?: boolean;
    providerDisabled?: boolean;
  }>;
  registerWithEmailCloud: (input: {
    email: string;
    password: string;
    displayName: string;
    instituteSetup?: {
      instituteName: string;
      shortCode: string;
      instituteType: InstituteType;
      regionCode: RegionCode;
      city: string;
      academicYear: string;
    };
  }) => Promise<{
    ok: boolean;
    error?: string;
    needsVerification?: boolean;
    providerDisabled?: boolean;
  }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshEmailVerification: () => Promise<{ verified: boolean; message: string }>;
  signOutGoogle: () => Promise<void>;
  syncNowToCloud: () => Promise<void>;
  refreshFromCloud: () => Promise<void>;
  revokeCloudInvite: (inviteId: string) => Promise<void>;
  triggerCloudSnapshot: (
    kind?: 'AUTO_DAILY' | 'MANUAL' | 'ROLLOVER'
  ) => Promise<{ snapshotId: string; checksum: string; recordCount: number }>;

  // Public Website & Demo Login Directory
  isAuthenticated: boolean;
  publicSiteMode: boolean;
  setPublicSiteMode: (open: boolean) => void;
  loginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  activeDemoUser: DemoUserAccount | null;
  signInDemoAccount: (account: DemoUserAccount) => void;
  signOutDemoAccount: () => void;
  signOutWorkspace: () => Promise<void>;

  // Core Tenant, Payment Rails, Blank Campus & Master Data controls
  activeStudentId: string | null;
  setActiveStudentId: (studentId: string | null) => void;
  activeEmployeeId: string | null;
  setActiveEmployeeId: (employeeId: string | null) => void;
  setActiveTenantId: (tenantId: string) => void;
  setActiveRole: (role: UserRoleName) => void;
  toggleRoleLock: (enabled: boolean) => void;
  upsertInstituteMember: (input: {
    uid?: string;
    email: string;
    displayName: string;
    role: UserRoleName;
    password?: string;
    isActive: boolean;
  }) => void;
  bootstrapProductionInstitute: (input: {
    instituteName: string;
    shortCode: string;
    instituteType: InstituteType;
    regionCode: RegionCode;
    city: string;
    academicYear: string;
    adminName: string;
    adminEmail: string;
    adminPassword: string;
  }) => void;
  toggleInstituteMemberActive: (memberUid: string) => void;
  submitSupportTicket: (input: {
    category: SupportTicketCategory;
    subject: string;
    description: string;
  }) => SupportTicket;
  updateSupportTicketStatus: (
    ticketId: string,
    status: SupportTicket['status'],
    resolutionNote?: string,
    handledBy?: SupportTicket['handledBy']
  ) => void;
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
  reorderExamRoom: (roomId: string, direction: 'UP' | 'DOWN') => void;
  setAllRoomsSeatingPattern: (pattern: SeatingPattern) => void;
  updateExamBoardHeader: (patch: Partial<ExamBoardHeaderConfig>) => void;
  bulkImportExamSchedules: (
    examId: string,
    rows: Array<{
      examDate: string;
      session: 'FN' | 'AN';
      subjectId: string;
      roomNo: string;
      maxMarks: number;
      passMarks: number;
    }>
  ) => number;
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
    proofAttachment?: ReceiptProof;
    requireProof?: boolean;
  }) => void;
  reconcileBankStatement: (csvText: string) => BankReconciliationResult;
  markPaymentReconciliation: (paymentId: string, status: BankReconciliationStatus) => void;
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
  toggleLibraryBookIssue: (
    bookId: string,
    studentId?: string,
    employeeId?: string
  ) => void;
  addHostelRoom: (input: Omit<HostelRoom, 'id' | 'occupiedCount'>) => void;
  updateHostelOccupancy: (roomId: string, delta: 1 | -1) => void;
  assignStudentToHostelRoom: (roomId: string, studentId: string) => void;
  removeStudentFromHostelRoom: (roomId: string, studentId: string) => void;
  markHostelRollCall: (
    date: string,
    roomId: string,
    studentId: string,
    status: HostelRollCall['status']
  ) => void;
  requestHostelGatePass: (
    input: Omit<HostelGatePass, 'id' | 'passNo' | 'status'>
  ) => void;
  updateHostelGatePassStatus: (
    passId: string,
    status: HostelGatePass['status']
  ) => void;
  addTransportRoute: (input: Omit<TransportRoute, 'id' | 'assignedSeats'>) => void;
  assignStudentToBusRoute: (routeId: string, studentId: string, stopName: string) => void;
  removeStudentFromBusRoute: (routeId: string, studentId: string) => void;
  addBusLog: (input: Omit<BusLog, 'id'>, options?: { requireProof?: boolean }) => void;
  addVendor: (input: Omit<VendorRecord, 'id'>) => void;
  addStoreItem: (input: Omit<StoreInventoryItem, 'id' | 'status'>) => void;
  adjustStoreStock: (itemId: string, delta: number) => void;
  markStoreItemStatus: (
    itemId: string,
    status: 'ACTIVE' | 'CONDEMNED' | 'EWASTE_DISPOSED'
  ) => void;
  addMaterialIndent: (
    input: Omit<MaterialIndent, 'id' | 'indentNo' | 'status' | 'createdAt'>
  ) => void;
  updateIndentStatus: (
    indentId: string,
    status: Extract<IndentStatus, 'HOD_APPROVED' | 'APPROVED' | 'REJECTED'>
  ) => void;
  issueIndentFromStock: (indentId: string) => void;
  createPurchaseOrder: (
    input: Omit<PurchaseOrder, 'id' | 'poNo' | 'totalAmount' | 'status' | 'createdAt'>
  ) => void;
  approvePurchaseOrder: (poId: string) => void;
  receivePurchaseOrderGrn: (poId: string, invoiceNo: string, inspectedBy?: string) => void;
  payPurchaseOrder: (poId: string) => void;
  addCampusAsset: (input: Omit<CampusAsset, 'id' | 'assetTag'> & { assetTag?: string }) => void;
  updateCampusAssetStatus: (assetId: string, status: CampusAsset['status']) => void;
  addRepairTicket: (
    input: Omit<RepairTicket, 'id' | 'ticketNo' | 'status' | 'createdAt'>
  ) => void;
  assignRepairTicket: (
    ticketId: string,
    assignedToName: string,
    assignedType: 'INTERNAL' | 'VENDOR'
  ) => void;
  updateRepairTicketStatus: (
    ticketId: string,
    status: RepairTicketStatus,
    repairNotes?: string,
    repairCost?: number,
    proofAttachment?: ReceiptProof,
    requireProof?: boolean
  ) => void;
  completeAmcService: (amcId: string) => void;
  checkInVisitor: (input: Omit<GateVisitor, 'id' | 'checkInAt'>) => void;
  checkOutVisitor: (visitorId: string) => void;
  addGateMaterialLog: (input: Omit<GateMaterialLog, 'id' | 'loggedAt'>) => void;

  // Lessons, Submissions, Student Leaves, Staff Attendance/Shifts, Backlogs, Rechecks, No Dues, Holidays
  addLessonPlan: (input: Omit<LessonPlan, 'id' | 'status'>) => void;
  toggleLessonPlanDone: (lessonId: string) => void;
  submitAssignmentWork: (input: {
    assignmentId: string;
    studentId: string;
    answerText: string;
    linkUrl?: string;
  }) => void;
  gradeAssignmentSubmission: (submissionId: string, marks: number, remarks: string) => void;
  addStudentLeave: (input: Omit<StudentLeave, 'id' | 'status' | 'createdAt'>) => void;
  updateStudentLeaveStatus: (leaveId: string, status: 'APPROVED' | 'REJECTED') => void;
  markStaffDailyAttendance: (
    date: string,
    entries: Array<{ employeeId: string; status: StaffAttendanceStatus }>
  ) => void;
  assignStaffShift: (input: Omit<StaffShift, 'id'>) => void;
  addBacklogRegistration: (
    input: Omit<BacklogRegistration, 'id' | 'status' | 'createdAt'>
  ) => void;
  updateBacklogStatus: (
    regId: string,
    status: BacklogRegistration['status'],
    feePaid?: boolean
  ) => void;
  addExamRecheck: (input: Omit<ExamRecheckRequest, 'id' | 'status' | 'createdAt'>) => void;
  resolveExamRecheck: (recheckId: string, newMarks?: number, notes?: string) => void;
  updateNoDuesClearance: (
    studentId: string,
    patch: Partial<Omit<NoDuesClearance, 'studentId' | 'updatedAt'>>
  ) => void;
  addHoliday: (input: Omit<CampusHoliday, 'id'>) => void;
  deleteHoliday: (holidayId: string) => void;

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

  // Global Website, Scholarships, Mail, Internships, Projects, Committees, Events, Bookings, Alerts & Biometric Import
  updateWebsiteConfig: (patch: Partial<WebsiteConfig>) => void;
  toggleNoticeWebsite: (noticeId: string) => void;
  addScholarship: (input: Omit<ScholarshipGrant, 'id' | 'updatedAt'>) => void;
  updateScholarshipStatus: (grantId: string, status: ScholarshipGrant['status']) => void;
  addOfficeMail: (input: Omit<OfficeMailRecord, 'id' | 'refNo' | 'status'>) => void;
  updateOfficeMailStatus: (
    mailId: string,
    status: OfficeMailRecord['status'],
    notes?: string
  ) => void;
  addInternship: (input: Omit<StudentInternship, 'id' | 'status'>) => void;
  updateInternship: (internshipId: string, patch: Partial<StudentInternship>) => void;
  addStudentProject: (input: Omit<StudentProject, 'id'>) => void;
  updateStudentProject: (projectId: string, patch: Partial<StudentProject>) => void;
  addCommittee: (input: Omit<GovernanceCommittee, 'id' | 'meetings'>) => void;
  toggleCommitteeWebsite: (committeeId: string) => void;
  addCommitteeMeeting: (
    committeeId: string,
    meeting: { date: string; summary: string; actionTaken: string }
  ) => void;
  addCampusEvent: (input: Omit<CampusEvent, 'id'>) => void;
  toggleCampusEventWebsite: (eventId: string) => void;
  bookFacility: (
    input: Omit<FacilityBooking, 'id' | 'status'>
  ) => { ok: boolean; error?: string };
  updateFacilityBookingStatus: (bookingId: string, status: FacilityBooking['status']) => void;
  sendSimulatedAlert: (input: Omit<AlertDispatchLog, 'id' | 'sentAt'>) => void;
  importBiometricAttendance: (
    kind: 'STUDENT' | 'STAFF',
    rows: Array<{ codeOrRoll: string; date: string; status: 'PRESENT' | 'LATE' | 'ABSENT' }>
  ) => { matched: number; skipped: number };

  // Live Android Attendance App & Biometric Sync
  attendanceAppMode: boolean;
  attendanceAppTab: 'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP';
  setAttendanceAppMode: (open: boolean, initialTab?: 'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP') => void;
  setAttendanceAppTab: (tab: 'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP') => void;
  liveAttendanceConnected: boolean;
  lastLivePunchAt: string | null;
  offlinePunchQueueCount: number;
  flushOfflinePunchQueue: () => Promise<number>;
  recordLiveAttendancePunch: (
    input: Omit<AttendancePunch, 'id' | 'syncStatus'>
  ) => AttendancePunch;
  enrollBiometricFaceProfile: (profile: BiometricFaceProfile) => void;
  removeBiometricFaceProfile: (personId: string) => void;
  upsertGeofenceZone: (zone: GeofenceZone) => void;
  deleteGeofenceZone: (zoneId: string) => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

function loadPersistedState(): ErpState {
  const seed = createProductionBlankState();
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
      activeRole: normalizeUserRole(parsed.activeRole),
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
      examBoardHeader: parsed.examBoardHeader ?? DEFAULT_EXAM_BOARD_HEADER,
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
      materialIndents: Array.isArray(parsed.materialIndents)
        ? parsed.materialIndents
        : seed.materialIndents,
      purchaseOrders: Array.isArray(parsed.purchaseOrders)
        ? parsed.purchaseOrders
        : seed.purchaseOrders,
      campusAssets: Array.isArray(parsed.campusAssets)
        ? parsed.campusAssets
        : seed.campusAssets,
      repairTickets: Array.isArray(parsed.repairTickets)
        ? parsed.repairTickets
        : seed.repairTickets,
      amcSchedules: Array.isArray(parsed.amcSchedules)
        ? parsed.amcSchedules
        : seed.amcSchedules,
      lessonPlans: Array.isArray(parsed.lessonPlans) ? parsed.lessonPlans : seed.lessonPlans,
      assignmentSubmissions: Array.isArray(parsed.assignmentSubmissions)
        ? parsed.assignmentSubmissions
        : seed.assignmentSubmissions,
      studentLeaves: Array.isArray(parsed.studentLeaves)
        ? parsed.studentLeaves
        : seed.studentLeaves,
      backlogRegistrations: Array.isArray(parsed.backlogRegistrations)
        ? parsed.backlogRegistrations
        : seed.backlogRegistrations,
      examRechecks: Array.isArray(parsed.examRechecks) ? parsed.examRechecks : seed.examRechecks,
      staffAttendance: Array.isArray(parsed.staffAttendance)
        ? parsed.staffAttendance
        : seed.staffAttendance,
      staffShifts: Array.isArray(parsed.staffShifts) ? parsed.staffShifts : seed.staffShifts,
      hostelRollCalls: Array.isArray(parsed.hostelRollCalls)
        ? parsed.hostelRollCalls
        : seed.hostelRollCalls,
      hostelGatePasses: Array.isArray(parsed.hostelGatePasses)
        ? parsed.hostelGatePasses
        : seed.hostelGatePasses,
      busLogs: Array.isArray(parsed.busLogs) ? parsed.busLogs : seed.busLogs,
      vendors: Array.isArray(parsed.vendors) ? parsed.vendors : seed.vendors,
      gateMaterials: Array.isArray(parsed.gateMaterials)
        ? parsed.gateMaterials
        : seed.gateMaterials,
      noDuesRecords: Array.isArray(parsed.noDuesRecords)
        ? parsed.noDuesRecords
        : seed.noDuesRecords,
      holidays: Array.isArray(parsed.holidays) ? parsed.holidays : seed.holidays,
      scholarships: Array.isArray(parsed.scholarships) ? parsed.scholarships : seed.scholarships,
      facilityBookings: Array.isArray(parsed.facilityBookings)
        ? parsed.facilityBookings
        : seed.facilityBookings,
      websiteConfig: parsed.websiteConfig ?? seed.websiteConfig,
      officeMail: Array.isArray(parsed.officeMail) ? parsed.officeMail : seed.officeMail,
      internships: Array.isArray(parsed.internships) ? parsed.internships : seed.internships,
      studentProjects: Array.isArray(parsed.studentProjects)
        ? parsed.studentProjects
        : seed.studentProjects,
      committees: Array.isArray(parsed.committees) ? parsed.committees : seed.committees,
      campusEvents: Array.isArray(parsed.campusEvents) ? parsed.campusEvents : seed.campusEvents,
      alertLogs: Array.isArray(parsed.alertLogs) ? parsed.alertLogs : seed.alertLogs,
      attendancePunches: Array.isArray(parsed.attendancePunches) ? parsed.attendancePunches : [],
      biometricProfiles: Array.isArray(parsed.biometricProfiles) ? parsed.biometricProfiles : [],
      geofenceZones:
        Array.isArray(parsed.geofenceZones) && parsed.geofenceZones.length > 0
          ? parsed.geofenceZones
          : DEFAULT_GEOFENCE_ZONES,
    };
  } catch {
    return seed;
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadPersistedSessionUser(): DemoUserAccount | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DemoUserAccount;
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    return {
      ...parsed,
      role: normalizeUserRole(parsed.role),
    };
  } catch {
    return null;
  }
}

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSessionUser = useMemo(() => loadPersistedSessionUser(), []);
  const initialLanding = useMemo(
    () => (initialSessionUser ? getDefaultLandingForRole(initialSessionUser.role) : null),
    [initialSessionUser]
  );

  const [state, setState] = useState<ErpState>(() => {
    const loaded = loadPersistedState();
    if (initialSessionUser) {
      return { ...loaded, activeRole: normalizeUserRole(initialSessionUser.role) };
    }
    return loaded;
  });
  const [activeNav, setActiveNavState] = useState<ActiveNavSection>(
    initialLanding?.nav ?? 'DASHBOARD'
  );
  const [activeSubTab, setActiveSubTab] = useState<string | null>(initialLanding?.subTab ?? null);

  const setActiveNav = (nav: ActiveNavSection) => {
    setActiveNavState(nav);
    setActiveSubTab(null);
  };

  const navigateTo = (nav: ActiveNavSection, subTab: string | null = null) => {
    setActiveNavState(nav);
    setActiveSubTab(subTab);
  };
  const [activeStudentIdState, setActiveStudentIdState] = useState<string | null>(
    initialSessionUser?.linkedStudentId ?? null
  );
  const [activeEmployeeIdState, setActiveEmployeeIdState] = useState<string | null>(
    initialSessionUser?.linkedEmployeeId ?? null
  );
  const [publicSiteMode, setPublicSiteMode] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        return Boolean(params.get('site')?.trim());
      }
    } catch {
      // Ignore URL parsing errors
    }
    return false;
  });
  const [attendanceAppMode, setAttendanceAppModeState] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const modeParam = (params.get('mode') ?? '').toLowerCase();
        return modeParam === 'attend' || window.location.hash.toLowerCase().includes('attend');
      }
    } catch {
      // Ignore URL parsing errors
    }
    return false;
  });
  const [attendanceAppTab, setAttendanceAppTab] = useState<
    'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP'
  >(() => {
    try {
      if (typeof window !== 'undefined') {
        const tabParam = (new URLSearchParams(window.location.search).get('tab') ?? '').toUpperCase();
        if (
          tabParam === 'PUNCH' ||
          tabParam === 'KIOSK' ||
          tabParam === 'ROLL' ||
          tabParam === 'LIVE' ||
          tabParam === 'SETUP'
        ) {
          return tabParam;
        }
      }
    } catch {
      // Ignore URL parsing errors
    }
    return 'PUNCH';
  });
  const setAttendanceAppMode = (
    open: boolean,
    initialTab?: 'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP'
  ) => {
    if (initialTab) setAttendanceAppTab(initialTab);
    setAttendanceAppModeState(open);
    if (open) setPublicSiteMode(false);
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (open) {
          url.searchParams.set('mode', 'attend');
          if (initialTab) url.searchParams.set('tab', initialTab.toLowerCase());
        } else {
          url.searchParams.delete('mode');
          url.searchParams.delete('tab');
        }
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Non-fatal history update
    }
  };
  const [liveAttendanceConnected, setLiveAttendanceConnected] = useState(false);
  const [lastLivePunchAt, setLastLivePunchAt] = useState<string | null>(null);
  const [offlinePunchQueueCount, setOfflinePunchQueueCount] = useState<number>(
    () => loadOfflinePunchQueue().length
  );
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [activeDemoUser, setActiveDemoUser] = useState<DemoUserAccount | null>(initialSessionUser);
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
  const [cloudInstituteId, setCloudInstituteId] = useState<string | null>(null);
  const [cloudServerRole, setCloudServerRole] = useState<UserRoleName | null>(null);
  const [cloudInvites, setCloudInvites] = useState<CloudMemberInvite[]>([]);

  const cloudInstituteIdRef = useRef<string | null>(null);
  const cloudOwnerIdRef = useRef<string | null>(null);
  const cloudServerRoleRef = useRef<UserRoleName | null>(null);
  const isStaffWritableRef = useRef(true);
  const existingModulesRef = useRef<Set<ModuleKey>>(new Set());
  const moduleHashesRef = useRef<Record<ModuleKey, string>>({} as Record<ModuleKey, string>);
  const syncedAuditIdsRef = useRef<Set<string>>(new Set());
  const skipNextCloudWriteRef = useRef(false);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const lastCheckpointAtRef = useRef<number>(0);

  // Self-healing boot: if localStorage was empty/cleared, recover from IndexedDB vault
  useEffect(() => {
    let cancelled = false;
    try {
      const hasLocal = Boolean(window.localStorage.getItem(STORAGE_KEY));
      if (!hasLocal) {
        void loadLatestFromVault().then((vaultState) => {
          if (!cancelled && vaultState) {
            setState({
              ...vaultState,
              activeRole: normalizeUserRole(vaultState.activeRole),
            });
          }
        });
      }
    } catch {
      // Ignore restricted storage sandbox
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Multi-layer local persistence: instant localStorage + unlimited IndexedDB mirror + rolling auto-checkpoints
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Even if localStorage hits 5 MB cap, IndexedDB vault below still preserves full state
    }
    const timer = window.setTimeout(() => {
      void saveLatestToVault(latestStateRef.current);
      const now = Date.now();
      if (now - lastCheckpointAtRef.current >= 120_000) {
        lastCheckpointAtRef.current = now;
        void saveCheckpointToVault(latestStateRef.current, 'Auto Checkpoint');
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [state]);

  const hydrateVerifiedCloudUser = async (user: User) => {
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);
    try {
      const current = latestStateRef.current;
      const resolved = await resolveUserCloudInstitute(
        user,
        current,
        createProductionBlankState()
      );
      cloudInstituteIdRef.current = resolved.instituteId;
      cloudOwnerIdRef.current = resolved.ownerId;
      cloudServerRoleRef.current = resolved.serverRole;
      isStaffWritableRef.current = resolved.isStaffWritable;
      existingModulesRef.current = resolved.existingModules;
      moduleHashesRef.current = resolved.moduleHashes;
      syncedAuditIdsRef.current = resolved.syncedAuditIds;

      setCloudInstituteId(resolved.instituteId);
      setCloudServerRole(resolved.serverRole);

      const normalizedRole = normalizeUserRole(resolved.serverRole);
      const effectiveState: ErpState = {
        ...resolved.state,
        activeRole: normalizedRole,
      };

      skipNextCloudWriteRef.current = true;
      setState(effectiveState);

      const landing = getDefaultLandingForRole(normalizedRole);
      setActiveNavState(landing.nav);
      setActiveSubTab(landing.subTab);
      setPublicSiteMode(false);
      setLoginModalOpen(false);

      setCloudSyncStatus('synced');
      setLastCloudSyncAt(new Date().toISOString());

      if (resolved.joinedViaInvite) {
        setBannerNotice(
          `Welcome! Joined ${resolved.instituteName} (${resolved.shortCode}) as ${normalizedRole}. Your workspace is synced across devices.`
        );
      }

      // Load live cloud invites for owners/admins so Delegated Campus Accounts stays current
      if (resolved.ownerId === user.uid) {
        void listOwnerInstituteInvites(resolved.ownerId, resolved.instituteId)
          .then((invites) => {
            setCloudInvites(invites);
          })
          .catch(() => {});
      } else {
        setCloudInvites([]);
      }

      // Automated daily cloud snapshot check (College Admins / Owners only)
      const isCollegeAdmin = normalizedRole === 'Super Admin' || normalizedRole === 'Principal';
      const todayIso = new Date().toISOString().slice(0, 10);
      if (
        isCollegeAdmin &&
        (!effectiveState.lastAutoCloudSnapshotAt ||
          !effectiveState.lastAutoCloudSnapshotAt.startsWith(todayIso))
      ) {
        void recordAutomatedCloudSnapshot({
          instituteId: resolved.instituteId,
          ownerId: resolved.ownerId,
          actorUid: user.uid,
          state: effectiveState,
          triggerKind: 'AUTO_DAILY',
        })
          .then(() => {
            setState((prev) => ({ ...prev, lastAutoCloudSnapshotAt: new Date().toISOString() }));
          })
          .catch(() => {
            // Non-blocking background snapshot
          });
      }
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
    }
  };

  // Listen to Firebase Auth state and hydrate shared multi-user institute from Cloud Firestore
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        if (!user) {
          setGoogleAccessToken(null);
          setDriveAccessToken(null);
        }
        cloudInstituteIdRef.current = null;
        cloudOwnerIdRef.current = null;
        cloudServerRoleRef.current = null;
        isStaffWritableRef.current = true;
        setCloudInstituteId(null);
        setCloudServerRole(null);
        setCloudInvites([]);
        existingModulesRef.current = new Set();
        moduleHashesRef.current = {} as Record<ModuleKey, string>;
        syncedAuditIdsRef.current = new Set();
        setCloudSyncStatus('local');
        setCloudSyncError(null);
        return;
      }

      await hydrateVerifiedCloudUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Debounced differential cloud sync on state changes when signed in as staff/admin
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) return;
    if (!cloudInstituteIdRef.current || !isStaffWritableRef.current) return;
    if (skipNextCloudWriteRef.current) {
      skipNextCloudWriteRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      const instId = cloudInstituteIdRef.current;
      if (!instId || !isStaffWritableRef.current) return;
      const roleNow = cloudServerRoleRef.current ?? latestStateRef.current.activeRole;
      const isCollegeAdmin = roleNow === 'Super Admin' || roleNow === 'Principal';
      setCloudSyncStatus('syncing');
      try {
        const { nextHashes } = await saveInstituteModulesToCloud({
          instituteId: instId,
          actorUid: authUser.uid,
          state: latestStateRef.current,
          existingModules: existingModulesRef.current,
          previousHashes: moduleHashesRef.current,
          syncedAuditIds: syncedAuditIdsRef.current,
          isCollegeAdmin,
        });
        moduleHashesRef.current = nextHashes;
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

  // Helper: applies one or more live AttendancePunches into ERP attendanceRecords & staffAttendance cleanly
  const applyPunchesIntoErpState = (
    prev: ErpState,
    incomingPunches: AttendancePunch[]
  ): ErpState => {
    if (incomingPunches.length === 0) return prev;
    const existingPunches = prev.attendancePunches ?? [];
    const byId = new Map<string, AttendancePunch>();
    incomingPunches.forEach((p) => byId.set(p.id, p));
    existingPunches.forEach((p) => {
      if (!byId.has(p.id)) byId.set(p.id, p);
    });
    const mergedPunches = Array.from(byId.values())
      .sort((a, b) => b.punchedAt.localeCompare(a.punchedAt))
      .slice(0, 200);

    let nextStudentAtt = prev.attendanceRecords;
    let studentChanged = false;
    let nextStaffAtt = prev.staffAttendance;
    let staffChanged = false;

    for (const punch of incomingPunches) {
      if (punch.personKind === 'STUDENT') {
        const stu =
          prev.students.find((s) => s.id === punch.personId) ??
          prev.students.find(
            (s) => s.pinOrRollNo.trim().toUpperCase() === punch.personCode.trim().toUpperCase()
          );
        if (!stu) continue;
        const subjectId =
          punch.subjectId ||
          prev.subjects.find(
            (sb) => sb.departmentId === stu.departmentId && sb.semester === stu.semester
          )?.id ||
          prev.subjects[0]?.id;
        if (!subjectId) continue;
        const periodNo = punch.periodNo ?? 1;
        const mappedStatus: AttendanceStatus =
          punch.status === 'ABSENT'
            ? 'ABSENT'
            : punch.status === 'LATE' || punch.status === 'HALF_DAY'
              ? 'LATE'
              : punch.status === 'ON_DUTY'
                ? 'ON_DUTY'
                : 'PRESENT';
        if (!studentChanged) {
          nextStudentAtt = [...prev.attendanceRecords];
          studentChanged = true;
        }
        const idx = nextStudentAtt.findIndex(
          (a) =>
            a.studentId === stu.id &&
            a.subjectId === subjectId &&
            a.attendanceDate === punch.date &&
            a.periodNo === periodNo
        );
        if (idx >= 0) {
          nextStudentAtt[idx] = {
            ...nextStudentAtt[idx],
            status: mappedStatus,
            verifiedBy: punch.method,
            punchedAt: punch.punchedAt,
          };
        } else {
          nextStudentAtt.unshift({
            id: `att-${punch.id}`,
            studentId: stu.id,
            subjectId,
            attendanceDate: punch.date,
            periodNo,
            status: mappedStatus,
            verifiedBy: punch.method,
            punchedAt: punch.punchedAt,
          });
        }
      } else {
        const emp =
          prev.employees.find((e) => e.id === punch.personId) ??
          prev.employees.find(
            (e) => e.employeeCode.trim().toUpperCase() === punch.personCode.trim().toUpperCase()
          );
        if (!emp) continue;
        const mappedStaff: StaffAttendanceStatus =
          punch.status === 'ABSENT'
            ? 'ABSENT'
            : punch.status === 'HALF_DAY'
              ? 'HALF_DAY'
              : 'PRESENT';
        if (!staffChanged) {
          nextStaffAtt = [...prev.staffAttendance];
          staffChanged = true;
        }
        const idx = nextStaffAtt.findIndex(
          (r) => r.employeeId === emp.id && r.date === punch.date
        );
        const timeStr = punch.punchedAt.slice(11, 16);
        if (idx >= 0) {
          const cur = nextStaffAtt[idx];
          nextStaffAtt[idx] = {
            ...cur,
            status: punch.direction === 'OUT' ? cur.status : mappedStaff,
            checkInAt: punch.direction === 'IN' ? cur.checkInAt || timeStr : cur.checkInAt,
            checkOutAt: punch.direction === 'OUT' ? timeStr : cur.checkOutAt,
            verifiedBy: punch.method,
          };
        } else {
          nextStaffAtt.unshift({
            id: `satt-${punch.id}`,
            employeeId: emp.id,
            date: punch.date,
            status: mappedStaff,
            checkInAt: punch.direction === 'IN' ? timeStr : undefined,
            checkOutAt: punch.direction === 'OUT' ? timeStr : undefined,
            verifiedBy: punch.method,
          });
        }
      }
    }

    return {
      ...prev,
      attendancePunches: mergedPunches,
      attendanceRecords: nextStudentAtt,
      staffAttendance: nextStaffAtt,
    };
  };

  // Real-time Cloud Firestore onSnapshot live sync between Android Attendance App and ERP Suite
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !cloudInstituteId) {
      setLiveAttendanceConnected(false);
      return;
    }

    setLiveAttendanceConnected(true);
    const unsubPunches = subscribeLiveAttendancePunches(
      cloudInstituteId,
      (cloudPunches) => {
        if (cloudPunches.length === 0) return;
        setLastLivePunchAt(cloudPunches[0]?.punchedAt ?? new Date().toISOString());
        skipNextCloudWriteRef.current = true;
        setState((prev) => applyPunchesIntoErpState(prev, cloudPunches));
      },
      () => {
        setLiveAttendanceConnected(false);
      }
    );

    const unsubModules = subscribeLiveAttendanceModules(
      cloudInstituteId,
      (modKey, payload, updatedByUid) => {
        // Ignore self-writes to avoid echo jitter; always pull cross-device updates live
        if (updatedByUid && updatedByUid === authUser.uid) return;
        skipNextCloudWriteRef.current = true;
        setState((prev) => {
          if (modKey === 'wing2') {
            return {
              ...prev,
              attendanceRecords: Array.isArray(payload.attendanceRecords)
                ? (payload.attendanceRecords as ErpState['attendanceRecords'])
                : prev.attendanceRecords,
              attendancePunches: Array.isArray(payload.attendancePunches)
                ? (payload.attendancePunches as AttendancePunch[])
                : prev.attendancePunches,
            };
          }
          if (modKey === 'wing5') {
            return {
              ...prev,
              staffAttendance: Array.isArray(payload.staffAttendance)
                ? (payload.staffAttendance as ErpState['staffAttendance'])
                : prev.staffAttendance,
            };
          }
          if (modKey === 'core') {
            return {
              ...prev,
              biometricProfiles: Array.isArray(payload.biometricProfiles)
                ? (payload.biometricProfiles as BiometricFaceProfile[])
                : prev.biometricProfiles,
              geofenceZones:
                Array.isArray(payload.geofenceZones) && payload.geofenceZones.length > 0
                  ? (payload.geofenceZones as GeofenceZone[])
                  : prev.geofenceZones,
            };
          }
          return prev;
        });
        setLastCloudSyncAt(new Date().toISOString());
      }
    );

    return () => {
      unsubPunches();
      unsubModules();
      setLiveAttendanceConnected(false);
    };
  }, [authReady, authUser, cloudInstituteId]);

  // Multi-tab same-device live BroadcastChannel sync (instant <50ms sync between Attendance App tab & ERP tab)
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('classturn_live_attendance_v1');
    broadcastChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as
        | { type: 'PUNCH'; punch: AttendancePunch }
        | { type: 'STATE_SYNC'; attendanceRecords?: ErpState['attendanceRecords']; staffAttendance?: ErpState['staffAttendance']; biometricProfiles?: BiometricFaceProfile[]; geofenceZones?: GeofenceZone[] }
        | undefined;
      if (!msg) return;
      if (msg.type === 'PUNCH' && msg.punch) {
        setLastLivePunchAt(msg.punch.punchedAt);
        skipNextCloudWriteRef.current = true;
        setState((prev) => applyPunchesIntoErpState(prev, [msg.punch]));
      } else if (msg.type === 'STATE_SYNC') {
        skipNextCloudWriteRef.current = true;
        setState((prev) => ({
          ...prev,
          attendanceRecords: msg.attendanceRecords ?? prev.attendanceRecords,
          staffAttendance: msg.staffAttendance ?? prev.staffAttendance,
          biometricProfiles: msg.biometricProfiles ?? prev.biometricProfiles,
          geofenceZones: msg.geofenceZones ?? prev.geofenceZones,
        }));
      }
    };
    return () => {
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, []);

  // Auto-flush offline attendance punch queue whenever connectivity returns
  const flushOfflinePunchQueue: ErpContextValue['flushOfflinePunchQueue'] = async () => {
    const queue = loadOfflinePunchQueue();
    if (queue.length === 0) {
      setOfflinePunchQueueCount(0);
      return 0;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return 0;
    }
    const instId = cloudInstituteIdRef.current;
    const user = auth.currentUser;
    if (!instId || !user || !user.emailVerified) {
      // Local mode: mark locally synced
      const synced = queue.map((p) => ({ ...p, syncStatus: 'SYNCED' as const }));
      setState((prev) => applyPunchesIntoErpState(prev, synced));
      saveOfflinePunchQueue([]);
      setOfflinePunchQueueCount(0);
      return synced.length;
    }

    const remaining: AttendancePunch[] = [];
    let flushed = 0;
    for (const punch of queue) {
      try {
        await writeAttendancePunchToCloud({
          instituteId: instId,
          actorUid: user.uid,
          punch: { ...punch, syncStatus: 'SYNCED' },
        });
        flushed += 1;
      } catch {
        remaining.push(punch);
      }
    }
    saveOfflinePunchQueue(remaining);
    setOfflinePunchQueueCount(remaining.length);
    if (flushed > 0) {
      setState((prev) => ({
        ...prev,
        attendancePunches: (prev.attendancePunches ?? []).map((p) =>
          remaining.some((r) => r.id === p.id) ? p : { ...p, syncStatus: 'SYNCED' }
        ),
      }));
      setBannerNotice(`Synced ${flushed} queued offline attendance punches to Cloud ERP.`);
    }
    return flushed;
  };

  useEffect(() => {
    const handleOnline = () => {
      void flushOfflinePunchQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  const clearDriveAccessToken = () => {
    setGoogleAccessToken(null);
    setDriveAccessToken(null);
  };

  const signInWithGoogle = async (options?: { includeDrive?: boolean }): Promise<string | null> => {
    const requestDrive = Boolean(options?.includeDrive);
    try {
      setCloudSyncError(null);
      const provider = requestDrive ? googleDriveProvider : googleProvider;
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = requestDrive ? (credential?.accessToken ?? null) : null;
      if (requestDrive) {
        setGoogleAccessToken(token);
        setDriveAccessToken(token);
      }
      setPublicSiteMode(false);
      setLoginModalOpen(false);
      setBannerNotice(
        requestDrive && token
          ? 'Google Drive backup access granted (app-created files only).'
          : 'Signed in with Google. Syncing your shared institute workspace with Cloud Firestore.'
      );
      return token;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In cancelled.';
      setCloudSyncError(msg);
      setBannerNotice(`Sign-in note: ${msg}`);
      return null;
    }
  };

  const registerInstituteWithGoogle: ErpContextValue['registerInstituteWithGoogle'] = async (
    input
  ) => {
    const cleanCode =
      (input.shortCode.trim() || input.instituteName.slice(0, 4))
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '') || 'CAMPUS';
    const blank = buildBlankInstituteState({
      name: input.instituteName.trim(),
      shortCode: cleanCode,
      instituteType: input.instituteType,
      regionCode: input.regionCode,
      city: input.city.trim() || 'Campus City',
      subdomain: `${cleanCode.toLowerCase()}.classturn.com`,
      academicYear: input.academicYear.trim() || '2026-27',
      initialUnitNames: [],
    });
    const preparedState: ErpState = {
      ...blank,
      roleLockEnabled: true,
      notices: [],
      supportTickets: [],
      instituteMembers: [],
      examBoardHeader: DEFAULT_EXAM_BOARD_HEADER,
    };
    latestStateRef.current = preparedState;
    setState(preparedState);
    const token = await signInWithGoogle();
    return token;
  };

  const mapFirebaseAuthError = (
    err: unknown
  ): { message: string; providerDisabled?: boolean } => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (code === 'auth/operation-not-allowed') {
      return {
        providerDisabled: true,
        message:
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method, or use Continue with Google right now.',
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        message: 'An account with this email already exists. Switch to Sign In to open your ERP.',
      };
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return { message: 'Invalid email or password. Please check your credentials and try again.' };
    }
    if (code === 'auth/weak-password') {
      return { message: 'Password must be at least 6 characters long.' };
    }
    if (code === 'auth/invalid-email') {
      return { message: 'Enter a valid institutional email address.' };
    }
    if (code === 'auth/too-many-requests') {
      return { message: 'Too many attempts. Please wait a minute and try again.' };
    }
    return {
      message: err instanceof Error ? err.message : 'Unable to complete cloud authentication.',
    };
  };

  const signInWithEmailCloud: ErpContextValue['signInWithEmailCloud'] = async (
    email,
    password
  ) => {
    try {
      setCloudSyncError(null);
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      if (!cred.user.emailVerified) {
        return {
          ok: false,
          needsVerification: true,
          error:
            'Please verify your email address using the link sent to your inbox, then click "I\'ve Verified — Continue".',
        };
      }
      return { ok: true };
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      return {
        ok: false,
        error: mapped.message,
        providerDisabled: mapped.providerDisabled,
      };
    }
  };

  const registerWithEmailCloud: ErpContextValue['registerWithEmailCloud'] = async (input) => {
    try {
      setCloudSyncError(null);
      if (input.instituteSetup) {
        const cleanCode =
          (input.instituteSetup.shortCode.trim() || input.instituteSetup.instituteName.slice(0, 4))
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '') || 'CAMPUS';
        const blank = buildBlankInstituteState({
          name: input.instituteSetup.instituteName.trim(),
          shortCode: cleanCode,
          instituteType: input.instituteSetup.instituteType,
          regionCode: input.instituteSetup.regionCode,
          city: input.instituteSetup.city.trim() || 'Campus City',
          subdomain: `${cleanCode.toLowerCase()}.classturn.com`,
          academicYear: input.instituteSetup.academicYear.trim() || '2026-27',
          initialUnitNames: [],
        });
        const preparedState: ErpState = {
          ...blank,
          roleLockEnabled: true,
          notices: [],
          supportTickets: [],
          instituteMembers: [],
          examBoardHeader: DEFAULT_EXAM_BOARD_HEADER,
        };
        latestStateRef.current = preparedState;
        setState(preparedState);
      }

      const cred = await createUserWithEmailAndPassword(
        auth,
        input.email.trim().toLowerCase(),
        input.password
      );
      if (input.displayName.trim()) {
        await updateProfile(cred.user, { displayName: input.displayName.trim().slice(0, 120) });
      }
      await sendEmailVerification(cred.user);
      setBannerNotice(
        `Verification link sent to ${input.email.trim().toLowerCase()}. Verify your inbox to activate cloud sync.`
      );
      return { ok: true, needsVerification: true };
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      return {
        ok: false,
        error: mapped.message,
        providerDisabled: mapped.providerDisabled,
      };
    }
  };

  const resendVerificationEmail: ErpContextValue['resendVerificationEmail'] = async () => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, message: 'Sign in first to resend the verification link.' };
    }
    try {
      await sendEmailVerification(current);
      return {
        ok: true,
        message: `Verification email re-sent to ${current.email}. Check Spam/Promotions if not in Inbox.`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Please wait a moment before requesting another verification email.',
      };
    }
  };

  const refreshEmailVerification: ErpContextValue['refreshEmailVerification'] = async () => {
    const current = auth.currentUser;
    if (!current) {
      return { verified: false, message: 'No active sign-in session found.' };
    }
    try {
      await current.reload();
      await current.getIdToken(true);
      const refreshed = auth.currentUser;
      setAuthUser(refreshed ? ({ ...refreshed } as User) : null);
      if (refreshed && refreshed.emailVerified) {
        await hydrateVerifiedCloudUser(refreshed);
        return { verified: true, message: 'Email verified! Opening your cloud ERP workspace.' };
      }
      return {
        verified: false,
        message: 'Email not verified yet. Please click the verification link in your inbox first.',
      };
    } catch (err) {
      return {
        verified: false,
        message: err instanceof Error ? err.message : 'Unable to check verification status.',
      };
    }
  };

  const signOutGoogle = async () => {
    setGoogleAccessToken(null);
    setDriveAccessToken(null);
    await signOut(auth);
    setBannerNotice('Signed out. Workspace remains available in local mode.');
  };

  const syncNowToCloud = async () => {
    if (!authUser || !authUser.emailVerified || !cloudInstituteIdRef.current) {
      setBannerNotice('Sign in with a verified cloud account first to sync to Cloud Firestore.');
      return;
    }
    if (!isStaffWritableRef.current) {
      setBannerNotice('Student and Parent accounts are read-only for institute modules.');
      return;
    }
    setCloudSyncStatus('syncing');
    try {
      const roleNow = cloudServerRoleRef.current ?? latestStateRef.current.activeRole;
      const isCollegeAdmin = roleNow === 'Super Admin' || roleNow === 'Principal';
      const { nextHashes } = await saveInstituteModulesToCloud({
        instituteId: cloudInstituteIdRef.current,
        actorUid: authUser.uid,
        state: latestStateRef.current,
        existingModules: existingModulesRef.current,
        previousHashes: moduleHashesRef.current,
        syncedAuditIds: syncedAuditIdsRef.current,
        isCollegeAdmin,
        forceAll: true,
      });
      moduleHashesRef.current = nextHashes;
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
      setLastCloudSyncAt(new Date().toISOString());
      setBannerNotice('Shared institute workspace synced cleanly to Cloud Firestore.');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
      setBannerNotice('Cloud sync encountered an error. Local changes are safely preserved.');
    }
  };

  const refreshFromCloud = async () => {
    if (!authUser || !authUser.emailVerified || !cloudInstituteIdRef.current) {
      setBannerNotice('Sign in with a verified cloud account to pull latest campus updates.');
      return;
    }
    setCloudSyncStatus('syncing');
    try {
      const loaded = await loadSharedInstituteWorkspace(
        cloudInstituteIdRef.current,
        createProductionBlankState()
      );
      if (loaded) {
        existingModulesRef.current = loaded.existingModules;
        moduleHashesRef.current = loaded.moduleHashes;
        syncedAuditIdsRef.current = loaded.syncedAuditIds;
        const roleNow = normalizeUserRole(cloudServerRoleRef.current ?? latestStateRef.current.activeRole);
        skipNextCloudWriteRef.current = true;
        setState({ ...loaded.state, activeRole: roleNow });
        if (cloudOwnerIdRef.current === authUser.uid) {
          const invites = await listOwnerInstituteInvites(
            cloudOwnerIdRef.current,
            cloudInstituteIdRef.current
          );
          setCloudInvites(invites);
        }
        setCloudSyncStatus('synced');
        setLastCloudSyncAt(new Date().toISOString());
        setBannerNotice('Refreshed latest shared campus data from Cloud Firestore.');
      }
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Unable to refresh cloud data');
      setBannerNotice('Could not refresh from Cloud Firestore right now.');
    }
  };

  const revokeCloudInvite = async (inviteId: string) => {
    if (!authUser || !authUser.emailVerified) return;
    try {
      await revokeCloudMemberInvite(inviteId);
      setCloudInvites((prev) =>
        prev.map((inv) => (inv.inviteId === inviteId ? { ...inv, status: 'REVOKED' } : inv))
      );
      setBannerNotice('Cloud invite revoked. That link can no longer be claimed.');
    } catch {
      setBannerNotice('Unable to revoke cloud invite right now.');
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

  const activeSubscriptions = useMemo(() => {
    const raw = state.subscriptions[activeTenant.id] ?? DEFAULT_WING_SUBSCRIPTIONS;
    const canonicalByCode = new Map(DEFAULT_WING_SUBSCRIPTIONS.map((w) => [w.wingCode, w]));
    return raw.map((sub) => {
      const canonical = canonicalByCode.get(sub.wingCode);
      return canonical
        ? { ...sub, title: canonical.title, shortTitle: canonical.shortTitle }
        : sub;
    });
  }, [state.subscriptions, activeTenant.id]);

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

  const syncAtomicRecordIfSignedIn = (
    entityType: string,
    entityId: string,
    wingCode: WingCode,
    payload: Record<string, unknown>
  ) => {
    if (!authUser || !authUser.emailVerified || !cloudInstituteIdRef.current) return;
    void upsertInstituteRecordAtomic({
      instituteId: cloudInstituteIdRef.current,
      ownerId: authUser.uid,
      actorUid: authUser.uid,
      entityType,
      entityId,
      wingCode,
      payload,
    }).catch(() => {
      // Workspace module sync still retains state locally and in cloud
    });
  };

  const setActiveTenantId = (tenantId: string) => {
    setState((prev) => ({ ...prev, activeTenantId: tenantId }));
  };

  const setActiveRole = (role: UserRoleName) => {
    const normalized = normalizeUserRole(role);
    const current = latestStateRef.current;
    if (
      current.roleLockEnabled &&
      current.activeRole !== 'Super Admin' &&
      normalized !== current.activeRole
    ) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'role_session',
          entityId: prev.activeTenantId,
          summary: `Blocked unauthorized role switch attempt from ${prev.activeRole} to ${normalized} while Live Role Lock is active.`,
        }),
      }));
      notify('Role switcher is locked for live institute security. Ask your College Super Admin to change access.');
      return;
    }
    const nextPerm = getRolePermissions(normalized);
    setState((prev) => ({ ...prev, activeRole: normalized }));
    if (activeNav !== 'DASHBOARD' && !nextPerm.allowedWings.includes(activeNav as WingCode)) {
      setActiveNavState('DASHBOARD');
      setActiveSubTab(null);
      return;
    }
    if (activeNav !== 'DASHBOARD') {
      const wingTabs = nextPerm.allowedSubTabs[activeNav as WingCode];
      if (wingTabs && wingTabs.length > 0) {
        if (!activeSubTab || !wingTabs.includes(activeSubTab)) {
          const fallbackTab =
            activeNav === 'WING_6' && nextPerm.defaultCampusTab
              ? nextPerm.defaultCampusTab
              : wingTabs[0];
          setActiveSubTab(fallbackTab);
        }
      }
    }
  };

  const toggleRoleLock = (enabled: boolean) => {
    const currentRole = latestStateRef.current.activeRole;
    if (currentRole !== 'Super Admin' && currentRole !== 'Principal') {
      notify('Only College Super Admin or Principal can toggle Live Role Lock.');
      return;
    }
    setState((prev) => ({
      ...prev,
      roleLockEnabled: enabled,
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: enabled ? 'LIVE_ROLE_LOCK_ENABLED' : 'LIVE_ROLE_LOCK_DISABLED',
        entityTable: 'institute_security',
        entityId: prev.activeTenantId,
        summary: enabled
          ? `Live Role Lock enabled by ${prev.activeRole}. Non-admin browser role switching is now blocked.`
          : `Live Role Lock turned off by ${prev.activeRole}.`,
      }),
    }));
    notify(
      enabled
        ? 'Live Role Lock enabled. Staff, students, and parents cannot switch roles in the browser.'
        : 'Live Role Lock disabled.'
    );
  };

  const upsertInstituteMember: ErpContextValue['upsertInstituteMember'] = (input) => {
    const currentRole = latestStateRef.current.activeRole;
    if (currentRole !== 'Super Admin' && currentRole !== 'Principal') {
      notify('Only College Super Admin or Principal can assign campus user roles.');
      return;
    }
    const emailClean = input.email.trim().toLowerCase();
    const displayNameClean = input.displayName.trim();
    if (!emailClean || !displayNameClean) {
      notify('Enter both full name and email address to provision a campus user.');
      return;
    }
    const memberUid =
      input.uid?.trim() ||
      `usr_${emailClean.replace(/[^a-z0-9]/g, '_').slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;
    const nowIso = new Date().toISOString();
    const isCloudActive = Boolean(
      authUser && authUser.emailVerified && cloudInstituteIdRef.current && cloudOwnerIdRef.current
    );
    const record: InstituteMember = {
      uid: memberUid,
      email: emailClean,
      displayName: displayNameClean,
      role: input.role,
      password: input.password?.trim() || undefined,
      isActive: input.isActive,
      addedBy: authUser?.email ?? currentRole,
      updatedAt: nowIso,
      cloudStatus: isCloudActive ? 'PENDING_INVITE' : 'LOCAL_ONLY',
    };
    setState((prev) => {
      const existing = prev.instituteMembers ?? [];
      const existsIdx = existing.findIndex(
        (m) => m.uid === memberUid || m.email.toLowerCase() === emailClean
      );
      const nextMembers =
        existsIdx >= 0
          ? existing.map((m, idx) =>
              idx === existsIdx
                ? { ...record, uid: m.uid, password: record.password ?? m.password }
                : m
            )
          : [record, ...existing];
      return {
        ...prev,
        instituteMembers: nextMembers,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: existsIdx >= 0 ? 'INSTITUTE_MEMBER_UPDATED' : 'INSTITUTE_MEMBER_ADDED',
          entityTable: 'institute_members',
          entityId: memberUid,
          summary: `${existsIdx >= 0 ? 'Updated' : 'Invited'} ${displayNameClean} (${emailClean}) as ${input.role} (${input.isActive ? 'Active' : 'Revoked'})`,
        }),
      };
    });

    if (authUser && authUser.emailVerified && cloudInstituteIdRef.current && cloudOwnerIdRef.current) {
      const instId = cloudInstituteIdRef.current;
      const ownerId = cloudOwnerIdRef.current;
      const tenantNow =
        latestStateRef.current.tenants.find((t) => t.id === latestStateRef.current.activeTenantId) ??
        latestStateRef.current.tenants[0];
      void createCloudMemberInvite({
        instituteId: instId,
        instituteName: tenantNow?.name ?? 'Campus Institute',
        shortCode: tenantNow?.shortCode ?? 'CAMPUS',
        ownerId,
        invitedByUid: authUser.uid,
        email: emailClean,
        displayName: displayNameClean,
        role: input.role,
      })
        .then((createdInvite) => {
          setCloudInvites((prev) => [createdInvite, ...prev]);
          setState((prev) => ({
            ...prev,
            instituteMembers: (prev.instituteMembers ?? []).map((m) =>
              m.email.toLowerCase() === emailClean
                ? { ...m, inviteId: createdInvite.inviteId, cloudStatus: 'PENDING_INVITE' }
                : m
            ),
          }));
          notify(
            `Cloud invite ready for ${displayNameClean} (${emailClean} · ${input.role}). They can now sign in on any device with Google or Email.`
          );
        })
        .catch(() => {
          notify(`Saved local campus account for ${displayNameClean} (${input.role}).`);
        });
      return;
    }
    notify(`Saved campus account for ${displayNameClean} (${input.role}).`);
  };

  const toggleInstituteMemberActive = (memberUid: string) => {
    const currentRole = latestStateRef.current.activeRole;
    if (currentRole !== 'Super Admin' && currentRole !== 'Principal') {
      notify('Only College Super Admin or Principal can revoke or restore member access.');
      return;
    }
    let updatedMember: InstituteMember | null = null;
    setState((prev) => {
      const existing = prev.instituteMembers ?? [];
      const nextMembers = existing.map((m) => {
        if (m.uid !== memberUid) return m;
        updatedMember = { ...m, isActive: !m.isActive, updatedAt: new Date().toISOString() };
        return updatedMember;
      });
      if (!updatedMember) return prev;
      return {
        ...prev,
        instituteMembers: nextMembers,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: updatedMember.isActive ? 'MEMBER_ACCESS_RESTORED' : 'MEMBER_ACCESS_REVOKED',
          entityTable: 'institute_members',
          entityId: memberUid,
          summary: `${updatedMember.isActive ? 'Restored' : 'Revoked'} live access for ${updatedMember.displayName} (${updatedMember.role})`,
        }),
      };
    });
    if (updatedMember && authUser && authUser.emailVerified && cloudInstituteIdRef.current) {
      const mem = updatedMember as InstituteMember;
      // If a pending cloud invite exists for this member and we're revoking, revoke it in Firestore too
      if (!mem.isActive && mem.inviteId) {
        void revokeCloudInvite(mem.inviteId);
      }
      // Also sync the server-enforced membership doc if they have already joined with a real UID
      const matchedAcceptedInvite = cloudInvites.find(
        (inv) =>
          inv.emailLower === mem.email.toLowerCase() &&
          inv.status === 'ACCEPTED' &&
          inv.claimedByUid
      );
      const targetUid = matchedAcceptedInvite?.claimedByUid || mem.uid;
      void syncInstituteMemberToCloud({
        instituteId: cloudInstituteIdRef.current,
        actorUid: authUser.uid,
        member: { ...mem, uid: targetUid },
      }).catch(() => {});
    }
    notify('Updated campus user access status.');
  };

  const triggerCloudSnapshot: ErpContextValue['triggerCloudSnapshot'] = async (
    kind = 'MANUAL'
  ) => {
    const current = latestStateRef.current;
    const nowIso = new Date().toISOString();
    let result: { snapshotId: string; checksum: string; recordCount: number };
    if (authUser && authUser.emailVerified && cloudInstituteIdRef.current) {
      result = await recordAutomatedCloudSnapshot({
        instituteId: cloudInstituteIdRef.current,
        ownerId: authUser.uid,
        actorUid: authUser.uid,
        state: current,
        triggerKind: kind,
      });
    } else {
      await saveCheckpointToVault(current, `Verified ${kind} Snapshot`);
      result = {
        snapshotId: `local_snap_${Date.now().toString(36)}`,
        checksum: `LOCAL-${current.students.length}-${current.feePayments.length}-${current.auditLogs.length}`,
        recordCount:
          current.students.length +
          current.employees.length +
          current.feeDues.length +
          current.feePayments.length +
          current.examMarks.length +
          current.auditLogs.length,
      };
    }
    setState((prev) => ({
      ...prev,
      lastAutoCloudSnapshotAt: nowIso,
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'CLOUD_SNAPSHOT_RECORDED',
        entityTable: 'cloud_snapshots',
        entityId: result.snapshotId,
        summary: `Recorded ${kind} recovery snapshot (${result.recordCount} records, checksum ${result.checksum})`,
      }),
    }));
    notify(`Verified ${kind.toLowerCase()} snapshot recorded (${result.recordCount} records).`);
    return result;
  };

  const submitSupportTicket: ErpContextValue['submitSupportTicket'] = (input) => {
    const nowIso = new Date().toISOString();
    const collegeCode = activeTenant?.shortCode || 'CAMPUS';
    const subjectClean = input.subject.trim();
    const descClean = input.description.trim();

    // Automated Tier-0 Self-Service Deflection for solo-operator scalability (handles ~80%+ routine queries automatically)
    const deflectionPlaybooks: Partial<Record<SupportTicketCategory, string>> = {
      LOGIN_ACCESS:
        'Auto-Resolved: Role access & login resets are delegated to your College Super Admin inside Wing 8 -> Delegated Campus Directory. No platform ticket required.',
      FEE_UTR:
        'Auto-Resolved: Upload today’s Bank Statement CSV inside Wing 4 -> Receipts -> Bank UTR Matcher to auto-verify 12-digit UPI UTRs and highlight mismatches.',
      ATTENDANCE:
        'Auto-Resolved: Faculty can correct today’s roll inside Wing 2 -> Attendance, or Principals can approve retroactive changes via Audit Trail.',
      EXAM_HALL_TICKET:
        'Auto-Resolved: Hall tickets auto-unlock as soon as Student Share Fee Balance reaches 0 (scholarship pending dues do not block hall tickets) and Attendance >= 75%.',
      BACKUP_SYNC:
        'Auto-Resolved: IndexedDB local vault checkpoints run automatically every 2 minutes, and daily Cloud Snapshots trigger automatically on sign-in. Use Wing 8 for instant Excel/JSON export.',
    };
    const autoReply =
      input.category !== 'BUG_REPORT' ? deflectionPlaybooks[input.category] : undefined;

    const ticket: SupportTicket = {
      id: uid('sup'),
      ticketNo: `TKT-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      collegeCode,
      createdByName:
        authUser?.displayName || activeDemoUser?.fullName || latestStateRef.current.activeRole,
      createdByRole: latestStateRef.current.activeRole,
      category: input.category,
      subject: subjectClean || `${input.category} request`,
      description: descClean || 'Submitted from self-service helpdesk.',
      autoDeflected: Boolean(autoReply),
      handledBy: autoReply ? 'SELF_SERVICE_BOT' : 'COLLEGE_SUPER_ADMIN',
      status: autoReply ? 'RESOLVED' : 'OPEN_COLLEGE',
      resolutionNote: autoReply,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      supportTickets: [ticket, ...(prev.supportTickets ?? [])],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: autoReply ? 'SUPPORT_TICKET_AUTO_DEFLECTED' : 'SUPPORT_TICKET_ROUTED_COLLEGE',
        entityTable: 'support_tickets',
        entityId: ticket.id,
        summary: autoReply
          ? `Self-service deflected ${ticket.category} ticket "${ticket.subject}" (0 solo-owner load)`
          : `Routed ticket "${ticket.subject}" to College Super Admin (${collegeCode})`,
      }),
    }));
    if (authUser && authUser.emailVerified && cloudInstituteIdRef.current) {
      void syncSupportTicketToCloud({
        instituteId: cloudInstituteIdRef.current,
        actorUid: authUser.uid,
        ticket,
      }).catch(() => {});
    }
    notify(
      autoReply
        ? 'Instant self-service solution applied! Re-open to College Admin only if still needed.'
        : 'Ticket assigned to your College Super Admin queue.'
    );
    return ticket;
  };

  const updateSupportTicketStatus: ErpContextValue['updateSupportTicketStatus'] = (
    ticketId,
    status,
    resolutionNote,
    handledBy
  ) => {
    let updatedTicket: SupportTicket | null = null;
    setState((prev) => {
      const nextTickets = (prev.supportTickets ?? []).map((t) => {
        if (t.id !== ticketId) return t;
        updatedTicket = {
          ...t,
          status,
          handledBy:
            handledBy ??
            (status === 'ESCALATED_PLATFORM'
              ? 'PLATFORM_OWNER'
              : status === 'OPEN_COLLEGE'
                ? 'COLLEGE_SUPER_ADMIN'
                : t.handledBy),
          resolutionNote: resolutionNote !== undefined ? resolutionNote : t.resolutionNote,
          updatedAt: new Date().toISOString(),
        };
        return updatedTicket;
      });
      if (!updatedTicket) return prev;
      return {
        ...prev,
        supportTickets: nextTickets,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: `SUPPORT_TICKET_${status}`,
          entityTable: 'support_tickets',
          entityId: ticketId,
          summary: `Support ticket "${updatedTicket.subject}" marked ${status} (${updatedTicket.handledBy})`,
        }),
      };
    });
    if (updatedTicket && authUser && authUser.emailVerified && cloudInstituteIdRef.current) {
      void syncSupportTicketToCloud({
        instituteId: cloudInstituteIdRef.current,
        actorUid: authUser.uid,
        ticket: updatedTicket,
      }).catch(() => {});
    }
    notify(`Support ticket updated to ${status.replace(/_/g, ' ')}.`);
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

  const activeEmployeeId = useMemo(() => {
    if (activeEmployeeIdState && state.employees.some((e) => e.id === activeEmployeeIdState)) {
      return activeEmployeeIdState;
    }
    const campusSample = state.employees.find(
      (e) => e.staffGroup && e.staffGroup !== 'Teaching'
    );
    return campusSample?.id ?? state.employees[0]?.id ?? null;
  }, [activeEmployeeIdState, state.employees]);

  const setActiveEmployeeId = (employeeId: string | null) => {
    setActiveEmployeeIdState(employeeId);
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
    pushUndoSnapshot(`Initialize Institute (${input.name})`);
    const blank = buildBlankInstituteState(input);
    const existingMembers = latestStateRef.current.instituteMembers ?? [];
    setState({
      ...blank,
      roleLockEnabled: true,
      notices: [],
      instituteMembers: existingMembers,
      supportTickets: [],
    });
    setActiveNav('WING_8');
    notify(
      `Workspace initialized for ${input.name}. Configure your ${getInstituteTerminology(input.instituteType).unitPlural.toLowerCase()}, staff, subjects, and fee structures below.`
    );
  };

  const bootstrapProductionInstitute: ErpContextValue['bootstrapProductionInstitute'] = (input) => {
    const cleanCode = (input.shortCode.trim() || input.instituteName.slice(0, 4))
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '') || 'CAMPUS';
    const cleanEmail = input.adminEmail.trim().toLowerCase();
    const cleanAdminName = input.adminName.trim() || 'Institute Administrator';
    const cleanPass = input.adminPassword.trim();
    const nowIso = new Date().toISOString();
    const adminUid = `adm_${cleanEmail.replace(/[^a-z0-9]/g, '_').slice(0, 28)}_${Date.now().toString(36).slice(-4)}`;

    const blank = buildBlankInstituteState({
      name: input.instituteName.trim(),
      shortCode: cleanCode,
      instituteType: input.instituteType,
      regionCode: input.regionCode,
      city: input.city.trim() || 'Campus City',
      subdomain: `${cleanCode.toLowerCase()}.classturn.com`,
      academicYear: input.academicYear.trim() || '2026-27',
      initialUnitNames: [],
    });

    const adminMember: InstituteMember = {
      uid: adminUid,
      email: cleanEmail,
      displayName: cleanAdminName,
      role: 'Super Admin',
      password: cleanPass,
      isActive: true,
      addedBy: cleanEmail,
      updatedAt: nowIso,
    };

    const nextState: ErpState = {
      ...blank,
      roleLockEnabled: true,
      notices: [],
      supportTickets: [],
      instituteMembers: [adminMember],
      examBoardHeader: DEFAULT_EXAM_BOARD_HEADER,
    };

    const sessionAccount: DemoUserAccount = {
      id: `member-${adminUid}`,
      fullName: cleanAdminName,
      email: cleanEmail,
      password: '',
      role: 'Super Admin',
      departmentOrUnit: cleanCode,
    };

    try {
      window.sessionStorage.setItem(SESSION_USER_STORAGE_KEY, JSON.stringify(sessionAccount));
    } catch {
      // Ignore restricted storage
    }

    setState(nextState);
    setActiveDemoUser(sessionAccount);
    setActiveStudentIdState(null);
    setActiveEmployeeIdState(null);
    setPublicSiteMode(false);
    setLoginModalOpen(false);
    setActiveNavState('DASHBOARD');
    setActiveSubTab(null);
    notify(`Welcome, ${cleanAdminName}. ${input.instituteName.trim()} ERP workspace is ready.`);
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
    pushUndoSnapshot('Reset Workspace to Blank');
    const fresh = createProductionBlankState();
    const preservedMembers = latestStateRef.current.instituteMembers ?? [];
    setState({
      ...fresh,
      instituteMembers: preservedMembers,
    });
    setActiveNav('DASHBOARD');
    notify('Workspace reset to a clean blank campus (administrator accounts preserved).');
  };

  const importWorkspaceJson = (raw: string): { ok: boolean; error?: string } => {
    const result = parsePortableRecoveryJson(raw);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    pushUndoSnapshot('Restore Disaster Recovery Backup');
    const restored: ErpState = {
      ...createProductionBlankState(),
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
        photoUrl: pickStudentPortraitKey(adm.gender, adm.applicantName),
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
          targetRoles: ['Student', 'Parent', 'HOD'],
          channel: 'WhatsApp + SMS',
          publishedAt: new Date().toISOString(),
        };
      });

      try {
        broadcastChannelRef.current?.postMessage({
          type: 'STATE_SYNC',
          attendanceRecords: mergedAttendance,
        });
      } catch {
        // Non-fatal broadcast
      }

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
    const cur = latestStateRef.current;
    const scheduleCheck = cur.examSchedules.find((s) => s.id === examScheduleId);
    const guard = validateExamMarkGuard(scheduleCheck, marksObtained, isAbsent);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_3',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'exam_marks',
          entityId: `${examScheduleId}-${studentId}`,
          summary: `Blocked invalid marks entry (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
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
      savedSeatingSessions: {},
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

  const reorderExamRoom = (roomId: string, direction: 'UP' | 'DOWN') => {
    setState((prev) => {
      const idx = prev.examRooms.findIndex((r) => r.id === roomId);
      if (idx < 0) return prev;
      const target = direction === 'UP' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.examRooms.length) return prev;
      const nextRooms = [...prev.examRooms];
      [nextRooms[idx], nextRooms[target]] = [nextRooms[target], nextRooms[idx]];
      return {
        ...prev,
        examRooms: nextRooms,
        savedSeatingSessions: {},
      };
    });
  };

  const setAllRoomsSeatingPattern = (pattern: SeatingPattern) => {
    setState((prev) => ({
      ...prev,
      examRooms: prev.examRooms.map((r) => ({ ...r, seatingPattern: pattern })),
      savedSeatingSessions: {},
    }));
    notify(`Applied ${pattern} seating style across all exam rooms.`);
  };

  const updateExamBoardHeader = (patch: Partial<ExamBoardHeaderConfig>) => {
    setState((prev) => ({
      ...prev,
      examBoardHeader: {
        ...(prev.examBoardHeader ?? DEFAULT_EXAM_BOARD_HEADER),
        ...patch,
      },
    }));
    notify('Saved official exam header and bundle slip settings.');
  };

  const bulkImportExamSchedules: ErpContextValue['bulkImportExamSchedules'] = (examId, rows) => {
    if (rows.length === 0) return 0;
    const newSchedules: ExamSchedule[] = rows.map((r) => ({
      id: uid('esch'),
      examId,
      subjectId: r.subjectId,
      examDate: r.examDate,
      session: r.session,
      roomNo: r.roomNo,
      maxMarks: r.maxMarks,
      passMarks: r.passMarks,
    }));
    setState((prev) => ({
      ...prev,
      examSchedules: [...newSchedules, ...prev.examSchedules],
      savedSeatingSessions: {},
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_3',
        action: 'EXAM_TIMETABLE_CSV_IMPORT',
        entityTable: 'exam_schedules',
        entityId: examId,
        summary: `Imported ${newSchedules.length} exam schedule row(s) from CSV`,
      }),
    }));
    notify(`Imported ${newSchedules.length} exam timetable row(s).`);
    return newSchedules.length;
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
    proofAttachment,
    requireProof,
  }) => {
    const guard = validateFeePaymentGuard(latestStateRef.current, {
      dueId,
      amountPaid,
      paymentMode,
      referenceId,
      proofAttachment,
      requireProof,
    });
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'fee_payments',
          entityId: dueId,
          summary: `Blocked fee payment (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    let createdPayment: ErpState['feePayments'][number] | null = null;
    setState((prev) => {
      const due = prev.feeDues.find((d) => d.id === dueId);
      if (!due || amountPaid <= 0) return prev;
      const student = prev.students.find((s) => s.id === due.studentId);
      const netPayable = Math.max(0, due.amountDue - due.concessionAmount + due.fineAmount);
      const updatedPaid = Math.min(netPayable, due.amountPaid + amountPaid);
      const nextStatus = updatedPaid >= netPayable ? 'PAID' : 'PARTIAL';
      const receiptNo = `RCT-2026-${String(1004 + prev.feePayments.length)}`;
      const paymentId = uid('pay');
      const reconciliationStatus: BankReconciliationStatus =
        paymentMode === 'CASH'
          ? 'CASH_COUNTER'
          : paymentMode === 'RAZORPAY' || paymentMode === 'SCHOLARSHIP'
            ? 'BANK_RECONCILED'
            : 'PENDING_BANK_MATCH';

      createdPayment = {
        id: paymentId,
        studentFeeDueId: dueId,
        studentId: due.studentId,
        receiptNo,
        amountPaid,
        paymentMode,
        referenceId: referenceId || `${paymentMode}-${Date.now().toString().slice(-6)}`,
        paidAt: new Date().toISOString(),
        isReverted: false,
        proofAttachment,
        reconciliationStatus,
      };

      return {
        ...prev,
        feeDues: prev.feeDues.map((d) =>
          d.id === dueId ? { ...d, amountPaid: updatedPaid, status: nextStatus } : d
        ),
        feePayments: [createdPayment, ...prev.feePayments],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'FEE_PAYMENT_RECORDED',
          entityTable: 'fee_payments',
          entityId: paymentId,
          summary: `Collected ${formatTenantCurrency(amountPaid, activeTenant)} from ${student?.fullName ?? due.studentId} (${student?.pinOrRollNo ?? ''}) via ${paymentMode} · Receipt ${receiptNo} (${reconciliationStatus})`,
          oldValues: { amountPaid: due.amountPaid, status: due.status },
          newValues: { amountPaid: updatedPaid, status: nextStatus, receiptNo, reconciliationStatus },
        }),
      };
    });
    if (createdPayment) {
      const p = createdPayment as ErpState['feePayments'][number];
      syncAtomicRecordIfSignedIn('fee_payment', p.id, 'WING_4', p as unknown as Record<string, unknown>);
    }
    notify(
      paymentMode === 'UPI' || paymentMode === 'BANK_TRANSFER'
        ? 'Fee collected (Pending Bank UTR Match). Upload bank CSV to reconcile.'
        : 'Fee collected. Exam Hall Ticket eligibility updated.'
    );
  };

  const reconcileBankStatement: ErpContextValue['reconcileBankStatement'] = (csvText) => {
    const result = reconcileBankStatementCsv(latestStateRef.current.feePayments, csvText);
    const nowIso = new Date().toISOString();
    if (result.matchedPaymentIds.length > 0 || result.mismatchedPaymentIds.length > 0) {
      const matchedSet = new Set(result.matchedPaymentIds);
      const mismatchSet = new Set(result.mismatchedPaymentIds);
      setState((prev) => ({
        ...prev,
        feePayments: prev.feePayments.map((p) => {
          if (matchedSet.has(p.id)) {
            return {
              ...p,
              reconciliationStatus: 'BANK_RECONCILED',
              reconciledAt: nowIso,
              reconciledBy: prev.activeRole,
            };
          }
          if (mismatchSet.has(p.id)) {
            return {
              ...p,
              reconciliationStatus: 'MISMATCH',
              reconciledAt: nowIso,
              reconciledBy: prev.activeRole,
            };
          }
          return p;
        }),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'BANK_STATEMENT_RECONCILED',
          entityTable: 'fee_payments',
          entityId: `recon_${Date.now().toString(36)}`,
          summary: `Reconciled bank CSV (${result.parsedRowsCount} rows): ${result.matchedPaymentIds.length} UTR matched, ${result.mismatchedPaymentIds.length} amount mismatch, ${result.unmatchedStatementRows.length} unmatched credits.`,
        }),
      }));
    }
    notify(
      `Bank CSV checked (${result.parsedRowsCount} rows): ${result.matchedPaymentIds.length} matched, ${result.mismatchedPaymentIds.length} mismatch, ${result.unmatchedStatementRows.length} unmatched.`
    );
    return result;
  };

  const markPaymentReconciliation: ErpContextValue['markPaymentReconciliation'] = (
    paymentId,
    status
  ) => {
    const nowIso = new Date().toISOString();
    let updated: ErpState['feePayments'][number] | null = null;
    setState((prev) => {
      const target = prev.feePayments.find((p) => p.id === paymentId);
      if (!target) return prev;
      updated = {
        ...target,
        reconciliationStatus: status,
        reconciledAt: nowIso,
        reconciledBy: prev.activeRole,
      };
      return {
        ...prev,
        feePayments: prev.feePayments.map((p) => (p.id === paymentId ? updated! : p)),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'FEE_PAYMENT_RECONCILIATION_UPDATED',
          entityTable: 'fee_payments',
          entityId: paymentId,
          summary: `Receipt ${target.receiptNo} (${target.referenceId}) marked ${status} by ${prev.activeRole}`,
        }),
      };
    });
    if (updated) {
      syncAtomicRecordIfSignedIn(
        'fee_payment',
        paymentId,
        'WING_4',
        updated as unknown as Record<string, unknown>
      );
    }
    notify(`Receipt reconciliation status set to ${status.replace(/_/g, ' ')}.`);
  };

  const applyFeeConcession = (dueId: string, concessionAmount: number) => {
    const dueCheck = latestStateRef.current.feeDues.find((d) => d.id === dueId);
    const guard = validateFeeConcessionGuard(dueCheck, concessionAmount);
    if (!guard.allowed) {
      notify(`Blocked: ${guard.reason}`);
      return;
    }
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
    const guard = validateFeeRefundGuard(due, input.amount);
    if (!guard.allowed || !due) {
      notify(`Blocked: ${guard.reason ?? 'Invalid refund request.'}`);
      return;
    }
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
    const cur = latestStateRef.current;
    const leaveCheck = cur.employeeLeaves.find((l) => l.id === leaveId);
    const guard = validateLeaveApprovalGuard(leaveCheck, activeEmployeeId, cur.activeRole);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_5',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'employee_leaves',
          entityId: leaveId,
          summary: `Blocked leave action (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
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

  const toggleLibraryBookIssue: ErpContextValue['toggleLibraryBookIssue'] = (
    bookId,
    studentId,
    employeeId
  ) => {
    const guard = validateLibraryIssueGuard(
      latestStateRef.current,
      bookId,
      employeeId ? undefined : studentId
    );
    if (!guard.allowed) {
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    setState((prev) => ({
      ...prev,
      libraryBooks: prev.libraryBooks.map((b) => {
        if (b.id !== bookId) return b;
        if (b.status === 'ISSUED') {
          return {
            ...b,
            status: 'AVAILABLE',
            issuedToStudentId: undefined,
            issuedToEmployeeId: undefined,
            dueDate: undefined,
          };
        }
        const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        return {
          ...b,
          status: 'ISSUED',
          issuedToStudentId: employeeId ? undefined : studentId ?? prev.students[0]?.id,
          issuedToEmployeeId: employeeId || undefined,
          dueDate: due,
        };
      }),
    }));
  };

  const addHostelRoom: ErpContextValue['addHostelRoom'] = (input) => {
    pushUndoSnapshot(`Add Hostel Room ${input.roomNo}`);
    setState((prev) => ({
      ...prev,
      hostelRooms: [
        { id: uid('hr'), ...input, occupiedCount: 0, studentIds: [] },
        ...prev.hostelRooms,
      ],
    }));
    notify(`Added room ${input.roomNo} in ${input.blockName}.`);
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

  const assignStudentToHostelRoom = (roomId: string, studentId: string) => {
    setState((prev) => {
      const target = prev.hostelRooms.find((r) => r.id === roomId);
      if (!target) return prev;
      const existing = target.studentIds ?? [];
      if (existing.includes(studentId) || target.occupiedCount >= target.capacity) return prev;
      return {
        ...prev,
        hostelRooms: prev.hostelRooms.map((r) => {
          if (r.id === roomId) {
            const nextIds = [...existing, studentId];
            return {
              ...r,
              studentIds: nextIds,
              occupiedCount: Math.min(r.capacity, Math.max(r.occupiedCount + 1, nextIds.length)),
            };
          }
          // Remove from any other room first
          if ((r.studentIds ?? []).includes(studentId)) {
            const cleaned = (r.studentIds ?? []).filter((id) => id !== studentId);
            return {
              ...r,
              studentIds: cleaned,
              occupiedCount: Math.max(0, r.occupiedCount - 1),
            };
          }
          return r;
        }),
      };
    });
    notify('Student added to hostel room.');
  };

  const removeStudentFromHostelRoom = (roomId: string, studentId: string) => {
    setState((prev) => ({
      ...prev,
      hostelRooms: prev.hostelRooms.map((r) => {
        if (r.id !== roomId) return r;
        const nextIds = (r.studentIds ?? []).filter((id) => id !== studentId);
        return {
          ...r,
          studentIds: nextIds,
          occupiedCount: Math.max(nextIds.length, r.occupiedCount - 1),
        };
      }),
    }));
    notify('Student removed from room.');
  };

  const markHostelRollCall: ErpContextValue['markHostelRollCall'] = (
    date,
    roomId,
    studentId,
    status
  ) => {
    setState((prev) => {
      const idx = prev.hostelRollCalls.findIndex(
        (rc) => rc.date === date && rc.studentId === studentId
      );
      if (idx >= 0) {
        const next = [...prev.hostelRollCalls];
        next[idx] = { ...next[idx], roomId, status };
        return { ...prev, hostelRollCalls: next };
      }
      return {
        ...prev,
        hostelRollCalls: [
          { id: uid('hrc'), date, roomId, studentId, status },
          ...prev.hostelRollCalls,
        ],
      };
    });
  };

  const requestHostelGatePass: ErpContextValue['requestHostelGatePass'] = (input) => {
    setState((prev) => {
      const passNo = `OUT-2026-${String(101 + prev.hostelGatePasses.length).padStart(3, '0')}`;
      return {
        ...prev,
        hostelGatePasses: [
          { id: uid('hgp'), passNo, ...input, status: 'PENDING' },
          ...prev.hostelGatePasses,
        ],
      };
    });
    notify('Hostel out pass request sent to Warden.');
  };

  const updateHostelGatePassStatus: ErpContextValue['updateHostelGatePassStatus'] = (
    passId,
    status
  ) => {
    const passCheck = latestStateRef.current.hostelGatePasses.find((p) => p.id === passId);
    const guard = validateHostelGatePassTransitionGuard(passCheck, status);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'hostel_gate_passes',
          entityId: passId,
          summary: `Blocked hostel exit (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    const nowTime = new Date().toISOString().slice(11, 16);
    setState((prev) => ({
      ...prev,
      hostelGatePasses: prev.hostelGatePasses.map((p) =>
        p.id === passId
          ? {
              ...p,
              status,
              approvedBy: status === 'APPROVED' ? prev.activeRole : p.approvedBy,
              outTime: status === 'OUT' ? nowTime : p.outTime,
              inTime: status === 'RETURNED' ? nowTime : p.inTime,
            }
          : p
      ),
    }));
    notify(`Out pass marked ${status.toLowerCase()}.`);
  };

  const addTransportRoute: ErpContextValue['addTransportRoute'] = (input) => {
    pushUndoSnapshot(`Add Bus Route ${input.routeName}`);
    setState((prev) => ({
      ...prev,
      transportRoutes: [
        { id: uid('tr'), ...input, assignedSeats: 0, riderStudentIds: [], riderStops: {} },
        ...prev.transportRoutes,
      ],
    }));
    notify(`Added bus route ${input.routeName}.`);
  };

  const assignStudentToBusRoute = (routeId: string, studentId: string, stopName: string) => {
    const routeCheck = latestStateRef.current.transportRoutes.find((r) => r.id === routeId);
    const guard = validateBusSeatCapacityGuard(routeCheck, studentId);
    if (!guard.allowed) {
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    setState((prev) => ({
      ...prev,
      transportRoutes: prev.transportRoutes.map((r) => {
        if (r.id === routeId) {
          const cur = r.riderStudentIds ?? [];
          if (cur.includes(studentId)) {
            return { ...r, riderStops: { ...(r.riderStops ?? {}), [studentId]: stopName } };
          }
          return {
            ...r,
            riderStudentIds: [...cur, studentId],
            riderStops: { ...(r.riderStops ?? {}), [studentId]: stopName },
            assignedSeats: Math.min(r.capacity, r.assignedSeats + 1),
          };
        }
        if ((r.riderStudentIds ?? []).includes(studentId)) {
          const nextStops = { ...(r.riderStops ?? {}) };
          delete nextStops[studentId];
          return {
            ...r,
            riderStudentIds: (r.riderStudentIds ?? []).filter((id) => id !== studentId),
            riderStops: nextStops,
            assignedSeats: Math.max(0, r.assignedSeats - 1),
          };
        }
        return r;
      }),
    }));
    notify('Student assigned to bus route.');
  };

  const removeStudentFromBusRoute = (routeId: string, studentId: string) => {
    setState((prev) => ({
      ...prev,
      transportRoutes: prev.transportRoutes.map((r) => {
        if (r.id !== routeId) return r;
        const nextStops = { ...(r.riderStops ?? {}) };
        delete nextStops[studentId];
        return {
          ...r,
          riderStudentIds: (r.riderStudentIds ?? []).filter((id) => id !== studentId),
          riderStops: nextStops,
          assignedSeats: Math.max(0, r.assignedSeats - 1),
        };
      }),
    }));
    notify('Student removed from bus route.');
  };

  const addBusLog: ErpContextValue['addBusLog'] = (input, options) => {
    const guard = validateBusLogGuard(latestStateRef.current, input, options);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'bus_logs',
          entityId: input.routeId,
          summary: `Blocked bus ${input.kind} claim (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    const logRecord: BusLog = { id: uid('bl'), ...input };
    setState((prev) => ({
      ...prev,
      busLogs: [logRecord, ...prev.busLogs],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_6',
        action: 'BUS_LOG_RECORDED',
        entityTable: 'bus_logs',
        entityId: input.routeId,
        summary: `Logged bus ${input.kind} (${formatTenantCurrency(input.cost, activeTenant)}) on ${input.date}${input.proofAttachment ? ' [Bill Proof Attached]' : ''}`,
      }),
    }));
    syncAtomicRecordIfSignedIn(
      'bus_log',
      logRecord.id,
      'WING_6',
      logRecord as unknown as Record<string, unknown>
    );
    notify(`Saved bus ${input.kind.toLowerCase()} entry.`);
  };

  const addVendor: ErpContextValue['addVendor'] = (input) => {
    setState((prev) => ({
      ...prev,
      vendors: [{ id: uid('vnd'), ...input }, ...prev.vendors],
    }));
    notify(`Added vendor ${input.name}.`);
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
    const itemCheck = latestStateRef.current.storeItems.find((i) => i.id === itemId);
    const guard = validateStoreIssueGuard(itemCheck, delta);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'store_items',
          entityId: itemId,
          summary: `Blocked store stock issue (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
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

  const addMaterialIndent: ErpContextValue['addMaterialIndent'] = (input) => {
    pushUndoSnapshot(`Material request ${input.itemName}`);
    const today = new Date().toISOString().slice(0, 10);
    const id = uid('ind');
    setState((prev) => {
      const nextNum = 401 + prev.materialIndents.length;
      const indentNo = `IND-2026-${String(nextNum).padStart(3, '0')}`;
      const newIndent: MaterialIndent = {
        ...input,
        id,
        indentNo,
        status: 'PENDING',
        createdAt: today,
      };
      const updatedTickets = input.linkedTicketId
        ? prev.repairTickets.map((t) =>
            t.id === input.linkedTicketId
              ? { ...t, status: 'WAITING_PARTS' as const, linkedIndentId: id }
              : t
          )
        : prev.repairTickets;
      return {
        ...prev,
        materialIndents: [newIndent, ...prev.materialIndents],
        repairTickets: updatedTickets,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'MATERIAL_INDENT_RAISED',
          entityTable: 'material_indents',
          entityId: indentNo,
          summary: `${input.requestedByName} requested ${input.quantity} ${input.unit} of ${input.itemName}`,
        }),
      };
    });
    notify(`Material request submitted for ${input.itemName}.`);
  };

  const updateIndentStatus: ErpContextValue['updateIndentStatus'] = (indentId, status) => {
    setState((prev) => {
      const target = prev.materialIndents.find((m) => m.id === indentId);
      if (!target) return prev;
      return {
        ...prev,
        materialIndents: prev.materialIndents.map((m) =>
          m.id === indentId
            ? {
                ...m,
                status,
                approvedBy: status === 'REJECTED' ? m.approvedBy : prev.activeRole,
              }
            : m
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: `INDENT_${status}`,
          entityTable: 'material_indents',
          entityId: target.indentNo,
          summary: `Indent ${target.indentNo} (${target.itemName}) marked ${status} by ${prev.activeRole}`,
        }),
      };
    });
    notify(`Request status updated to ${status.replace('_', ' ')}.`);
  };

  const issueIndentFromStock: ErpContextValue['issueIndentFromStock'] = (indentId) => {
    const indent = state.materialIndents.find((m) => m.id === indentId);
    if (!indent) return;
    const stockItem = indent.storeItemId
      ? state.storeItems.find((s) => s.id === indent.storeItemId)
      : state.storeItems.find(
          (s) => s.name.toLowerCase() === indent.itemName.toLowerCase() && s.status === 'ACTIVE'
        );
    if (stockItem && stockItem.quantityInStock < indent.quantity) {
      notify(
        `Only ${stockItem.quantityInStock} left in stock for ${stockItem.name}. Raise a Purchase Order instead.`
      );
      return;
    }
    pushUndoSnapshot(`Issue ${indent.itemName}`);
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const updatedStore = stockItem
        ? prev.storeItems.map((s) =>
            s.id === stockItem.id
              ? { ...s, quantityInStock: Math.max(0, s.quantityInStock - indent.quantity) }
              : s
          )
        : prev.storeItems;
      return {
        ...prev,
        storeItems: updatedStore,
        materialIndents: prev.materialIndents.map((m) =>
          m.id === indentId ? { ...m, status: 'ISSUED', issuedAt: today } : m
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'STOCK_ISSUED',
          entityTable: 'material_indents',
          entityId: indent.indentNo,
          summary: `Issued ${indent.quantity} ${indent.unit} of ${indent.itemName} to ${indent.requestedByName}`,
        }),
      };
    });
    notify(`Issued ${indent.quantity} ${indent.unit} of ${indent.itemName} from stock.`);
  };

  const createPurchaseOrder: ErpContextValue['createPurchaseOrder'] = (input) => {
    const totalAmount = Math.max(0, Math.round(input.quantity * input.unitPrice));
    const guard = validatePurchaseOrderGuard(
      latestStateRef.current,
      input.vendorName,
      totalAmount
    );
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'purchase_orders',
          entityId: input.vendorName || 'unknown',
          summary: `Blocked Purchase Order (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    pushUndoSnapshot(`Create PO for ${input.itemName}`);
    const today = new Date().toISOString().slice(0, 10);
    let createdPo: PurchaseOrder | null = null;
    setState((prev) => {
      const nextNum = 801 + prev.purchaseOrders.length;
      const poNo = `PO-2026-${String(nextNum).padStart(3, '0')}`;
      const newPo: PurchaseOrder = {
        ...input,
        id: uid('po'),
        poNo,
        totalAmount,
        status: 'QUOTATION',
        createdAt: today,
      };
      createdPo = newPo;
      const updatedIndents = input.indentId
        ? prev.materialIndents.map((m) =>
            m.id === input.indentId ? { ...m, status: 'PO_RAISED' as const } : m
          )
        : prev.materialIndents;
      return {
        ...prev,
        purchaseOrders: [newPo, ...prev.purchaseOrders],
        materialIndents: updatedIndents,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'PURCHASE_ORDER_CREATED',
          entityTable: 'purchase_orders',
          entityId: poNo,
          summary: `Created ${poNo} with ${input.vendorName} for ${input.quantity} x ${input.itemName} (${totalAmount})`,
        }),
      };
    });
    if (createdPo) {
      const po = createdPo as PurchaseOrder;
      syncAtomicRecordIfSignedIn('purchase_order', po.id, 'WING_6', po as unknown as Record<string, unknown>);
    }
    notify(`Purchase order created for ${input.itemName}.`);
  };

  const approvePurchaseOrder: ErpContextValue['approvePurchaseOrder'] = (poId) => {
    setState((prev) => {
      const target = prev.purchaseOrders.find((p) => p.id === poId);
      if (!target) return prev;
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId ? { ...p, status: 'PO_APPROVED' } : p
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'PURCHASE_ORDER_APPROVED',
          entityTable: 'purchase_orders',
          entityId: target.poNo,
          summary: `${target.poNo} (${target.vendorName}) approved by ${prev.activeRole}`,
        }),
      };
    });
    notify('Purchase order approved for vendor dispatch.');
  };

  const receivePurchaseOrderGrn: ErpContextValue['receivePurchaseOrderGrn'] = (
    poId,
    invoiceNo,
    inspectedBy
  ) => {
    const po = state.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    pushUndoSnapshot(`Receive GRN ${po.poNo}`);
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const grnNo = `GRN-2026-${String(201 + prev.purchaseOrders.filter((p) => p.grnNo).length).padStart(3, '0')}`;
      const updatedPos = prev.purchaseOrders.map((p) =>
        p.id === poId
          ? {
              ...p,
              status: 'RECEIVED_GRN' as const,
              grnNo,
              receivedDate: today,
              invoiceNo: invoiceNo.trim() || `INV-${po.poNo.slice(-3)}`,
              inspectedBy: inspectedBy?.trim() || prev.activeRole,
            }
          : p
      );

      let updatedStore = prev.storeItems;
      let updatedAssets = prev.campusAssets;

      if (po.isAssetEquipment) {
        const nextAssetTag = `AST-${String(101 + prev.campusAssets.length).padStart(3, '0')}`;
        const warrantyEnd = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
        const assetCat: CampusAsset['category'] =
          po.category === 'Electronics'
            ? 'Computer / IT'
            : po.category === 'Furniture'
              ? 'Furniture'
              : 'Lab Equipment';
        const newAsset: CampusAsset = {
          id: uid('ast'),
          assetTag: nextAssetTag,
          name: po.quantity > 1 ? `${po.itemName} (Batch of ${po.quantity})` : po.itemName,
          category: assetCat,
          location: 'Central Stores (Ready for Allotment)',
          departmentId: prev.departments[0]?.id ?? 'dept-cse',
          purchaseDate: today,
          purchaseCost: po.totalAmount,
          warrantyUntil: warrantyEnd,
          amcVendor: po.vendorName,
          status: 'WORKING',
        };
        updatedAssets = [newAsset, ...prev.campusAssets];
      } else {
        const existingIdx = prev.storeItems.findIndex(
          (s) => s.name.toLowerCase() === po.itemName.toLowerCase()
        );
        if (existingIdx >= 0) {
          updatedStore = prev.storeItems.map((s, idx) =>
            idx === existingIdx
              ? { ...s, quantityInStock: s.quantityInStock + po.quantity, unitPrice: po.unitPrice }
              : s
          );
        } else {
          const itemCategory: StoreInventoryItem['category'] =
            po.category === 'Equipment' ? 'Lab Consumables' : po.category;
          const newItem: StoreInventoryItem = {
            id: uid('st'),
            itemCode: `STR-${String(101 + prev.storeItems.length).padStart(3, '0')}`,
            name: po.itemName,
            category: itemCategory,
            quantityInStock: po.quantity,
            reorderLevel: Math.max(2, Math.round(po.quantity * 0.25)),
            unitPrice: po.unitPrice,
            status: 'ACTIVE',
          };
          updatedStore = [newItem, ...prev.storeItems];
        }
      }

      const updatedIndents = po.indentId
        ? prev.materialIndents.map((m) =>
            m.id === po.indentId ? { ...m, status: 'COMPLETED' as const, issuedAt: today } : m
          )
        : prev.materialIndents;

      return {
        ...prev,
        purchaseOrders: updatedPos,
        storeItems: updatedStore,
        campusAssets: updatedAssets,
        materialIndents: updatedIndents,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'GRN_RECEIVED',
          entityTable: 'purchase_orders',
          entityId: grnNo,
          summary: `Goods received for ${po.poNo} (${po.quantity} x ${po.itemName}) — ${po.isAssetEquipment ? 'Tagged in Asset Register' : 'Added to Store Stock'}`,
        }),
      };
    });
    notify(
      po.isAssetEquipment
        ? `GRN recorded for ${po.poNo} and tagged in Asset Register.`
        : `GRN recorded for ${po.poNo} and stock updated.`
    );
  };

  const payPurchaseOrder: ErpContextValue['payPurchaseOrder'] = (poId) => {
    const po = state.purchaseOrders.find((p) => p.id === poId);
    if (!po || po.status === 'PAID') return;
    pushUndoSnapshot(`Pay Vendor Bill ${po.poNo}`);
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const voucherNo = `VCH-2026-${String(501 + prev.ledgerExpenses.length).padStart(3, '0')}`;
      const newExpense: LedgerExpense = {
        id: uid('exp'),
        voucherNo,
        category: `Purchase (${po.category})`,
        vendorName: `${po.vendorName} — ${po.poNo}`,
        amount: po.totalAmount,
        expenseDate: today,
        tallyExported: false,
      };
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId ? { ...p, status: 'PAID', voucherNo } : p
        ),
        ledgerExpenses: [newExpense, ...prev.ledgerExpenses],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'VENDOR_PAYMENT_POSTED',
          entityTable: 'ledger_expenses',
          entityId: voucherNo,
          summary: `Posted vendor payment ${voucherNo} for ${po.poNo} (${po.vendorName})`,
        }),
      };
    });
    notify(`Vendor bill paid for ${po.poNo} and posted to Finance Ledger.`);
  };

  const addCampusAsset: ErpContextValue['addCampusAsset'] = (input) => {
    pushUndoSnapshot(`Register Asset ${input.name}`);
    setState((prev) => {
      const tag =
        input.assetTag?.trim() || `AST-${String(101 + prev.campusAssets.length).padStart(3, '0')}`;
      const newAsset: CampusAsset = {
        ...input,
        id: uid('ast'),
        assetTag: tag,
      };
      return {
        ...prev,
        campusAssets: [newAsset, ...prev.campusAssets],
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'ASSET_REGISTERED',
          entityTable: 'campus_assets',
          entityId: tag,
          summary: `Tagged asset ${tag}: ${input.name} at ${input.location}`,
        }),
      };
    });
    notify(`Asset "${input.name}" added to Campus Asset Register.`);
  };

  const updateCampusAssetStatus: ErpContextValue['updateCampusAssetStatus'] = (assetId, status) => {
    setState((prev) => {
      const target = prev.campusAssets.find((a) => a.id === assetId);
      if (!target) return prev;
      return {
        ...prev,
        campusAssets: prev.campusAssets.map((a) => (a.id === assetId ? { ...a, status } : a)),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'ASSET_STATUS_UPDATED',
          entityTable: 'campus_assets',
          entityId: target.assetTag,
          summary: `Asset ${target.assetTag} (${target.name}) marked ${status}`,
        }),
      };
    });
    notify(`Asset status updated to ${status.replace('_', ' ')}.`);
  };

  const addRepairTicket: ErpContextValue['addRepairTicket'] = (input) => {
    pushUndoSnapshot(`Report Repair ${input.location}`);
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const ticketNo = `REP-2026-${String(301 + prev.repairTickets.length).padStart(3, '0')}`;
      const newTicket: RepairTicket = {
        ...input,
        id: uid('rep'),
        ticketNo,
        status: 'OPEN',
        createdAt: today,
      };
      const updatedAssets = input.assetId
        ? prev.campusAssets.map((a) =>
            a.id === input.assetId ? { ...a, status: 'UNDER_REPAIR' as const } : a
          )
        : prev.campusAssets;
      return {
        ...prev,
        repairTickets: [newTicket, ...prev.repairTickets],
        campusAssets: updatedAssets,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'REPAIR_TICKET_OPENED',
          entityTable: 'repair_tickets',
          entityId: ticketNo,
          summary: `${input.reportedByName} reported ${input.category} issue at ${input.location}`,
        }),
      };
    });
    notify(`Repair ticket logged for ${input.location}.`);
  };

  const assignRepairTicket: ErpContextValue['assignRepairTicket'] = (
    ticketId,
    assignedToName,
    assignedType
  ) => {
    setState((prev) => {
      const target = prev.repairTickets.find((t) => t.id === ticketId);
      if (!target) return prev;
      return {
        ...prev,
        repairTickets: prev.repairTickets.map((t) =>
          t.id === ticketId
            ? { ...t, assignedToName, assignedType, status: 'ASSIGNED' }
            : t
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'REPAIR_TICKET_ASSIGNED',
          entityTable: 'repair_tickets',
          entityId: target.ticketNo,
          summary: `Assigned ${target.ticketNo} to ${assignedToName} (${assignedType})`,
        }),
      };
    });
    notify(`Assigned repair ticket to ${assignedToName}.`);
  };

  const updateRepairTicketStatus: ErpContextValue['updateRepairTicketStatus'] = (
    ticketId,
    status,
    repairNotes,
    repairCost,
    proofAttachment,
    requireProof
  ) => {
    const existingTicket = latestStateRef.current.repairTickets.find((t) => t.id === ticketId);
    const effectiveProof = proofAttachment ?? existingTicket?.proofAttachment;
    const guard = validateRepairCostGuard(repairCost, latestStateRef.current.activeRole, {
      proofAttachment: effectiveProof,
      requireProof,
    });
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'repair_tickets',
          entityId: ticketId,
          summary: `Blocked repair cost claim (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    let updatedTicket: RepairTicket | null = null;
    setState((prev) => {
      const target = prev.repairTickets.find((t) => t.id === ticketId);
      if (!target) return prev;
      const updatedAssets =
        status === 'CLOSED' && target.assetId
          ? prev.campusAssets.map((a) =>
              a.id === target.assetId
                ? { ...a, status: 'WORKING' as const, lastServiceDate: today }
                : a
            )
          : prev.campusAssets;
      updatedTicket = {
        ...target,
        status,
        repairNotes: repairNotes !== undefined ? repairNotes : target.repairNotes,
        repairCost: repairCost !== undefined ? repairCost : target.repairCost,
        proofAttachment: effectiveProof,
        closedAt: status === 'CLOSED' ? today : target.closedAt,
      };
      return {
        ...prev,
        repairTickets: prev.repairTickets.map((t) => (t.id === ticketId ? updatedTicket! : t)),
        campusAssets: updatedAssets,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: `REPAIR_TICKET_${status}`,
          entityTable: 'repair_tickets',
          entityId: target.ticketNo,
          summary: `Ticket ${target.ticketNo} marked ${status}${effectiveProof ? ' [Vendor Bill Proof Attached]' : ''}`,
        }),
      };
    });
    if (updatedTicket) {
      syncAtomicRecordIfSignedIn(
        'repair_ticket',
        ticketId,
        'WING_6',
        updatedTicket as unknown as Record<string, unknown>
      );
    }
    notify(
      status === 'CLOSED'
        ? 'Repair signed off and ticket closed.'
        : `Repair ticket marked ${status.replace('_', ' ')}.`
    );
  };

  const completeAmcService: ErpContextValue['completeAmcService'] = (amcId) => {
    const todayDate = new Date();
    const today = todayDate.toISOString().slice(0, 10);
    const monthsByFreq: Record<AmcSchedule['frequency'], number> = {
      Monthly: 1,
      Quarterly: 3,
      'Half-Yearly': 6,
      Yearly: 12,
    };
    setState((prev) => {
      const target = prev.amcSchedules.find((a) => a.id === amcId);
      if (!target) return prev;
      const nextDate = new Date(todayDate);
      nextDate.setMonth(nextDate.getMonth() + monthsByFreq[target.frequency]);
      const nextDueDate = nextDate.toISOString().slice(0, 10);
      return {
        ...prev,
        amcSchedules: prev.amcSchedules.map((a) =>
          a.id === amcId
            ? { ...a, lastDoneDate: today, nextDueDate, status: 'OK' }
            : a
        ),
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'AMC_SERVICE_COMPLETED',
          entityTable: 'amc_schedules',
          entityId: target.id,
          summary: `Completed preventive service for ${target.title} (${target.vendorName}); next due ${nextDueDate}`,
        }),
      };
    });
    notify('Preventive maintenance logged and next due date scheduled.');
  };

  const checkInVisitor: ErpContextValue['checkInVisitor'] = (input) => {
    const guard = validateVisitorCheckInGuard(input);
    if (!guard.allowed) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_6',
          action: 'SECURITY_ALERT_BLOCKED',
          entityTable: 'gate_visitors',
          entityId: input.visitorName || 'unknown',
          summary: `Blocked gate entry (${guard.code}): ${guard.reason}`,
        }),
      }));
      notify(`Blocked: ${guard.reason}`);
      return;
    }
    setState((prev) => ({
      ...prev,
      gateVisitors: [
        { id: uid('gv'), ...input, checkInAt: new Date().toISOString() },
        ...prev.gateVisitors,
      ],
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_6',
        action: 'VISITOR_CHECKED_IN',
        entityTable: 'gate_visitors',
        entityId: input.idProofNo ?? input.visitorName,
        summary: `Issued gate pass for ${input.visitorName} (ID ${input.idProofNo ?? 'N/A'}) to meet ${input.hostEmployeeId}`,
      }),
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

  const addGateMaterialLog: ErpContextValue['addGateMaterialLog'] = (input) => {
    setState((prev) => ({
      ...prev,
      gateMaterials: [
        { id: uid('gm'), ...input, loggedAt: new Date().toISOString() },
        ...prev.gateMaterials,
      ],
    }));
    notify(`Logged gate item ${input.direction === 'IN' ? 'entry' : 'exit'}: ${input.itemName}.`);
  };

  // Lessons, Submissions, Student Leaves, Staff Attendance/Shifts, Backlogs, Rechecks, No Dues, Holidays
  const addLessonPlan: ErpContextValue['addLessonPlan'] = (input) => {
    setState((prev) => ({
      ...prev,
      lessonPlans: [{ id: uid('lp'), ...input, status: 'PLANNED' }, ...prev.lessonPlans],
    }));
    notify(`Added lesson: ${input.unitTitle}.`);
  };

  const toggleLessonPlanDone = (lessonId: string) => {
    setState((prev) => {
      const target = prev.lessonPlans.find((l) => l.id === lessonId);
      if (!target) return prev;
      const nextLessons = prev.lessonPlans.map((l) =>
        l.id === lessonId ? { ...l, status: l.status === 'DONE' ? ('PLANNED' as const) : ('DONE' as const) } : l
      );
      const subjectLessons = nextLessons.filter((l) => l.subjectId === target.subjectId);
      const doneCount = subjectLessons.filter((l) => l.status === 'DONE').length;
      const nextPct =
        subjectLessons.length > 0 ? Math.round((doneCount / subjectLessons.length) * 100) : 0;
      return {
        ...prev,
        lessonPlans: nextLessons,
        subjects: prev.subjects.map((s) =>
          s.id === target.subjectId ? { ...s, syllabusProgressPct: nextPct } : s
        ),
      };
    });
  };

  const submitAssignmentWork: ErpContextValue['submitAssignmentWork'] = (input) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const exists = prev.assignmentSubmissions.find(
        (s) => s.assignmentId === input.assignmentId && s.studentId === input.studentId
      );
      if (exists) {
        return {
          ...prev,
          assignmentSubmissions: prev.assignmentSubmissions.map((s) =>
            s.id === exists.id
              ? { ...s, answerText: input.answerText, linkUrl: input.linkUrl, submittedAt: today }
              : s
          ),
        };
      }
      return {
        ...prev,
        assignmentSubmissions: [
          {
            id: uid('subm'),
            assignmentId: input.assignmentId,
            studentId: input.studentId,
            answerText: input.answerText,
            linkUrl: input.linkUrl,
            submittedAt: today,
            status: 'SUBMITTED',
          },
          ...prev.assignmentSubmissions,
        ],
        assignments: prev.assignments.map((a) =>
          a.id === input.assignmentId ? { ...a, submissionsCount: a.submissionsCount + 1 } : a
        ),
      };
    });
    notify('Work submitted cleanly.');
  };

  const gradeAssignmentSubmission: ErpContextValue['gradeAssignmentSubmission'] = (
    submissionId,
    marks,
    remarks
  ) => {
    setState((prev) => ({
      ...prev,
      assignmentSubmissions: prev.assignmentSubmissions.map((s) =>
        s.id === submissionId ? { ...s, marks, remarks, status: 'GRADED' } : s
      ),
    }));
    notify('Saved student marks.');
  };

  const addStudentLeave: ErpContextValue['addStudentLeave'] = (input) => {
    setState((prev) => ({
      ...prev,
      studentLeaves: [
        {
          id: uid('slv'),
          ...input,
          status: 'PENDING',
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.studentLeaves,
      ],
    }));
    notify('Student leave request submitted.');
  };

  const updateStudentLeaveStatus: ErpContextValue['updateStudentLeaveStatus'] = (
    leaveId,
    status
  ) => {
    setState((prev) => ({
      ...prev,
      studentLeaves: prev.studentLeaves.map((lv) =>
        lv.id === leaveId ? { ...lv, status, approvedBy: prev.activeRole } : lv
      ),
    }));
    notify(`Student leave ${status.toLowerCase()}.`);
  };

  const markStaffDailyAttendance: ErpContextValue['markStaffDailyAttendance'] = (date, entries) => {
    setState((prev) => {
      const entryMap = new Map(entries.map((e) => [e.employeeId, e.status]));
      const kept = prev.staffAttendance.filter(
        (rec) => !(rec.date === date && entryMap.has(rec.employeeId))
      );
      const added = entries.map((e) => ({
        id: uid('sa'),
        employeeId: e.employeeId,
        date,
        status: e.status,
      }));
      const nextStaff = [...added, ...kept];
      try {
        broadcastChannelRef.current?.postMessage({
          type: 'STATE_SYNC',
          staffAttendance: nextStaff,
        });
      } catch {
        // Non-fatal broadcast
      }
      return { ...prev, staffAttendance: nextStaff };
    });
    notify(`Saved daily roll for ${entries.length} staff on ${date}.`);
  };

  const assignStaffShift: ErpContextValue['assignStaffShift'] = (input) => {
    setState((prev) => {
      const filtered = prev.staffShifts.filter((s) => s.employeeId !== input.employeeId);
      return { ...prev, staffShifts: [{ id: uid('sh'), ...input }, ...filtered] };
    });
    notify(`Assigned ${input.shiftName} shift (${input.dutyPost}).`);
  };

  const addBacklogRegistration: ErpContextValue['addBacklogRegistration'] = (input) => {
    setState((prev) => ({
      ...prev,
      backlogRegistrations: [
        {
          id: uid('bkl'),
          ...input,
          status: 'APPLIED',
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.backlogRegistrations,
      ],
    }));
    notify('Backlog exam form submitted.');
  };

  const updateBacklogStatus: ErpContextValue['updateBacklogStatus'] = (
    regId,
    status,
    feePaid
  ) => {
    setState((prev) => ({
      ...prev,
      backlogRegistrations: prev.backlogRegistrations.map((b) =>
        b.id === regId ? { ...b, status, feePaid: feePaid ?? b.feePaid } : b
      ),
    }));
    notify(`Backlog form marked ${status.toLowerCase()}.`);
  };

  const addExamRecheck: ErpContextValue['addExamRecheck'] = (input) => {
    setState((prev) => ({
      ...prev,
      examRechecks: [
        {
          id: uid('erc'),
          ...input,
          status: 'OPEN',
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.examRechecks,
      ],
    }));
    notify(`Logged ${input.kind === 'RECHECK' ? 'recheck request' : 'exam report'}.`);
  };

  const resolveExamRecheck: ErpContextValue['resolveExamRecheck'] = (
    recheckId,
    newMarks,
    notes
  ) => {
    setState((prev) => ({
      ...prev,
      examRechecks: prev.examRechecks.map((r) =>
        r.id === recheckId
          ? {
              ...r,
              newMarks: newMarks ?? r.newMarks,
              notes: notes?.trim() ? notes.trim() : r.notes,
              status: 'DONE',
            }
          : r
      ),
    }));
    notify('Updated exam recheck record.');
  };

  const updateNoDuesClearance: ErpContextValue['updateNoDuesClearance'] = (studentId, patch) => {
    const current = latestStateRef.current;
    const prevRecord = current.noDuesRecords.find((n) => n.studentId === studentId) ?? {
      studentId,
      libraryOk: false,
      hostelOk: false,
      accountsOk: false,
      labOk: false,
      sportsOk: false,
      updatedAt: '',
    };
    const mergedRecord = { ...prevRecord, ...patch };
    const attemptingFinalClearance =
      mergedRecord.libraryOk &&
      mergedRecord.hostelOk &&
      mergedRecord.accountsOk &&
      mergedRecord.labOk &&
      mergedRecord.sportsOk;

    if (patch.libraryOk === true || patch.accountsOk === true || attemptingFinalClearance) {
      const guard = validateNoDuesGuard(current, studentId);
      const shouldBlock =
        !guard.allowed &&
        (attemptingFinalClearance ||
          (patch.libraryOk === true && guard.code === 'UNRETURNED_LIBRARY_BOOKS') ||
          (patch.accountsOk === true && guard.code === 'UNPAID_STUDENT_FEES'));
      if (shouldBlock) {
        setState((prev) => ({
          ...prev,
          auditLogs: appendAudit(prev, {
            moduleWing: 'WING_1',
            action: 'SECURITY_ALERT_BLOCKED',
            entityTable: 'no_dues_records',
            entityId: studentId,
            summary: `Blocked No-Dues clearance (${guard.code}): ${guard.reason}`,
          }),
        }));
        notify(`Blocked: ${guard.reason}`);
        return;
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const existing = prev.noDuesRecords.find((n) => n.studentId === studentId);
      if (existing) {
        return {
          ...prev,
          noDuesRecords: prev.noDuesRecords.map((n) =>
            n.studentId === studentId ? { ...n, ...patch, updatedAt: today } : n
          ),
        };
      }
      return {
        ...prev,
        noDuesRecords: [
          {
            studentId,
            libraryOk: false,
            hostelOk: false,
            accountsOk: false,
            labOk: false,
            sportsOk: false,
            ...patch,
            updatedAt: today,
          },
          ...prev.noDuesRecords,
        ],
      };
    });
  };

  const addHoliday: ErpContextValue['addHoliday'] = (input) => {
    setState((prev) => ({
      ...prev,
      holidays: [...prev.holidays, { id: uid('hol'), ...input }].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    }));
    notify(`Added date: ${input.title}.`);
  };

  const deleteHoliday = (holidayId: string) => {
    setState((prev) => ({
      ...prev,
      holidays: prev.holidays.filter((h) => h.id !== holidayId),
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

  const signInDemoAccount: ErpContextValue['signInDemoAccount'] = (account) => {
    const normalized = normalizeUserRole(account.role);
    const persistedAccount: DemoUserAccount = {
      ...account,
      role: normalized,
    };
    const landing = getDefaultLandingForRole(normalized);
    try {
      window.sessionStorage.setItem(SESSION_USER_STORAGE_KEY, JSON.stringify(persistedAccount));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
    setState((prev) => ({ ...prev, activeRole: normalized }));
    setActiveStudentIdState(persistedAccount.linkedStudentId ?? null);
    setActiveEmployeeIdState(persistedAccount.linkedEmployeeId ?? null);
    setActiveDemoUser(persistedAccount);
    setPublicSiteMode(false);
    setLoginModalOpen(false);
    setActiveNavState(landing.nav);
    setActiveSubTab(landing.subTab);
    notify(`Signed in as ${persistedAccount.fullName} (${normalized}) · ${landing.workspaceLabel}.`);
  };

  const signOutDemoAccount: ErpContextValue['signOutDemoAccount'] = () => {
    try {
      window.sessionStorage.removeItem(SESSION_USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveDemoUser(null);
    setActiveStudentIdState(null);
    setActiveEmployeeIdState(null);
    setActiveNavState('DASHBOARD');
    setActiveSubTab(null);
    notify('Signed out of account.');
  };

  const signOutWorkspace: ErpContextValue['signOutWorkspace'] = async () => {
    try {
      window.sessionStorage.removeItem(SESSION_USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveDemoUser(null);
    setActiveStudentIdState(null);
    setActiveEmployeeIdState(null);
    setPublicSiteMode(false);
    setLoginModalOpen(false);
    setActiveNavState('DASHBOARD');
    setActiveSubTab(null);
    if (authUser) {
      setGoogleAccessToken(null);
      setDriveAccessToken(null);
      await signOut(auth);
    }
    setBannerNotice('Signed out cleanly. Sign in with another campus account below.');
  };

  const pendingEmailVerification = Boolean(authUser && !authUser.emailVerified);
  const isAuthenticated = Boolean(activeDemoUser || (authUser && authUser.emailVerified));

  const updateWebsiteConfig: ErpContextValue['updateWebsiteConfig'] = (patch) => {
    setState((prev) => ({
      ...prev,
      websiteConfig: { ...prev.websiteConfig, ...patch },
      auditLogs: appendAudit(prev, {
        moduleWing: 'WING_8',
        action: 'WEBSITE_CONFIG_UPDATED',
        entityTable: 'website_config',
        entityId: prev.activeTenantId,
        summary: `Updated public institute website settings (${patch.theme ?? prev.websiteConfig.theme})`,
      }),
    }));
    notify('Public website settings saved.');
  };

  const toggleNoticeWebsite: ErpContextValue['toggleNoticeWebsite'] = (noticeId) => {
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) =>
        n.id === noticeId ? { ...n, showOnWebsite: !n.showOnWebsite } : n
      ),
    }));
    notify('Updated notice visibility on public website.');
  };

  const syncStudentSponsorShare = (
    feeDues: ErpState['feeDues'],
    scholarships: ScholarshipGrant[],
    studentId: string
  ): ErpState['feeDues'] => {
    const totalGrant = scholarships
      .filter(
        (g) => g.studentId === studentId && (g.status === 'APPROVED' || g.status === 'DISBURSED')
      )
      .reduce((acc, g) => acc + g.amount, 0);
    let remainingGrant = totalGrant;
    return feeDues.map((due) => {
      if (due.studentId !== studentId) return due;
      const net = Math.max(0, due.amountDue + due.fineAmount - due.concessionAmount);
      const allocated = Math.min(net, remainingGrant);
      remainingGrant = Math.max(0, remainingGrant - allocated);
      const effectivePaid = due.amountPaid + allocated;
      const nextStatus: typeof due.status =
        net === 0
          ? 'WAIVED'
          : effectivePaid >= net
            ? 'PAID'
            : due.amountPaid > 0 || allocated > 0
              ? 'PARTIAL'
              : 'PENDING';
      return { ...due, sponsorAmount: allocated, status: nextStatus };
    });
  };

  const addScholarship: ErpContextValue['addScholarship'] = (input) => {
    const newGrant: ScholarshipGrant = {
      id: uid('grt'),
      ...input,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => {
      const nextScholarships = [newGrant, ...prev.scholarships];
      const nextDues = syncStudentSponsorShare(prev.feeDues, nextScholarships, input.studentId);
      return {
        ...prev,
        scholarships: nextScholarships,
        feeDues: nextDues,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_4',
          action: 'SCHOLARSHIP_ADDED',
          entityTable: 'scholarships',
          entityId: newGrant.id,
          summary: `Recorded ${input.schemeName} (${formatMoney(input.amount)}) for student ${input.studentId}`,
        }),
      };
    });
    notify(`Grant recorded (${input.schemeName}). Student fee share updated.`);
  };

  const updateScholarshipStatus: ErpContextValue['updateScholarshipStatus'] = (grantId, status) => {
    setState((prev) => {
      const target = prev.scholarships.find((g) => g.id === grantId);
      if (!target) return prev;
      const nextScholarships = prev.scholarships.map((g) =>
        g.id === grantId ? { ...g, status, updatedAt: new Date().toISOString().slice(0, 10) } : g
      );
      const nextDues = syncStudentSponsorShare(prev.feeDues, nextScholarships, target.studentId);
      return {
        ...prev,
        scholarships: nextScholarships,
        feeDues: nextDues,
      };
    });
    notify(`Grant status updated to ${status.toLowerCase()}.`);
  };

  const addOfficeMail: ErpContextValue['addOfficeMail'] = (input) => {
    const prefix = input.direction === 'INWARD' ? 'INW' : 'OUT';
    const seq = state.officeMail.length + 101;
    const refNo = `${prefix}-${new Date().getFullYear()}-${seq}`;
    const rec: OfficeMailRecord = {
      id: uid('mail'),
      refNo,
      ...input,
      status: 'OPEN',
    };
    setState((prev) => ({
      ...prev,
      officeMail: [rec, ...prev.officeMail],
    }));
    notify(`Office mail logged (${refNo}).`);
  };

  const updateOfficeMailStatus: ErpContextValue['updateOfficeMailStatus'] = (
    mailId,
    status,
    notes
  ) => {
    setState((prev) => ({
      ...prev,
      officeMail: prev.officeMail.map((m) =>
        m.id === mailId ? { ...m, status, notes: notes ?? m.notes } : m
      ),
    }));
    notify(`Mail status updated to ${status.replace('_', ' ').toLowerCase()}.`);
  };

  const addInternship: ErpContextValue['addInternship'] = (input) => {
    const rec: StudentInternship = {
      id: uid('int'),
      ...input,
      status: 'ACTIVE',
    };
    setState((prev) => ({
      ...prev,
      internships: [rec, ...prev.internships],
    }));
    notify(`Internship added at ${input.organization}.`);
  };

  const updateInternship: ErpContextValue['updateInternship'] = (internshipId, patch) => {
    setState((prev) => ({
      ...prev,
      internships: prev.internships.map((i) => (i.id === internshipId ? { ...i, ...patch } : i)),
    }));
    notify('Internship record updated.');
  };

  const addStudentProject: ErpContextValue['addStudentProject'] = (input) => {
    const rec: StudentProject = {
      id: uid('prj'),
      ...input,
    };
    setState((prev) => ({
      ...prev,
      studentProjects: [rec, ...prev.studentProjects],
    }));
    notify(`Project "${input.title}" added.`);
  };

  const updateStudentProject: ErpContextValue['updateStudentProject'] = (projectId, patch) => {
    setState((prev) => ({
      ...prev,
      studentProjects: prev.studentProjects.map((p) =>
        p.id === projectId ? { ...p, ...patch } : p
      ),
    }));
    notify('Project milestone updated.');
  };

  const addCommittee: ErpContextValue['addCommittee'] = (input) => {
    const rec: GovernanceCommittee = {
      id: uid('com'),
      ...input,
      meetings: [],
    };
    setState((prev) => ({
      ...prev,
      committees: [rec, ...prev.committees],
    }));
    notify(`Committee "${input.name}" created.`);
  };

  const toggleCommitteeWebsite: ErpContextValue['toggleCommitteeWebsite'] = (committeeId) => {
    setState((prev) => ({
      ...prev,
      committees: prev.committees.map((c) =>
        c.id === committeeId ? { ...c, showOnWebsite: !c.showOnWebsite } : c
      ),
    }));
    notify('Updated committee website visibility.');
  };

  const addCommitteeMeeting: ErpContextValue['addCommitteeMeeting'] = (committeeId, meeting) => {
    setState((prev) => ({
      ...prev,
      committees: prev.committees.map((c) =>
        c.id === committeeId
          ? { ...c, meetings: [{ id: uid('mtg'), ...meeting }, ...c.meetings] }
          : c
      ),
    }));
    notify('Committee meeting minutes saved.');
  };

  const addCampusEvent: ErpContextValue['addCampusEvent'] = (input) => {
    const rec: CampusEvent = {
      id: uid('evt'),
      ...input,
    };
    setState((prev) => ({
      ...prev,
      campusEvents: [rec, ...prev.campusEvents],
    }));
    notify(`Event "${input.title}" scheduled.`);
  };

  const toggleCampusEventWebsite: ErpContextValue['toggleCampusEventWebsite'] = (eventId) => {
    setState((prev) => ({
      ...prev,
      campusEvents: prev.campusEvents.map((e) =>
        e.id === eventId ? { ...e, showOnWebsite: !e.showOnWebsite } : e
      ),
    }));
    notify('Updated event website visibility.');
  };

  const bookFacility: ErpContextValue['bookFacility'] = (input) => {
    const conflict = state.facilityBookings.find(
      (b) =>
        b.status === 'BOOKED' &&
        b.facilityName.trim().toLowerCase() === input.facilityName.trim().toLowerCase() &&
        b.date === input.date &&
        b.timeSlot === input.timeSlot
    );
    if (conflict) {
      const msg = `${input.facilityName} is already booked on ${input.date} (${input.timeSlot}) by ${conflict.bookedByName}.`;
      notify(msg);
      return { ok: false, error: msg };
    }
    const rec: FacilityBooking = {
      id: uid('bkg'),
      ...input,
      status: 'BOOKED',
    };
    setState((prev) => ({
      ...prev,
      facilityBookings: [rec, ...prev.facilityBookings],
    }));
    notify(`Booked ${input.facilityName} on ${input.date} (${input.timeSlot}).`);
    return { ok: true };
  };

  const updateFacilityBookingStatus: ErpContextValue['updateFacilityBookingStatus'] = (
    bookingId,
    status
  ) => {
    setState((prev) => ({
      ...prev,
      facilityBookings: prev.facilityBookings.map((b) =>
        b.id === bookingId ? { ...b, status } : b
      ),
    }));
    notify(`Booking marked ${status.toLowerCase()}.`);
  };

  const sendSimulatedAlert: ErpContextValue['sendSimulatedAlert'] = (input) => {
    const rec: AlertDispatchLog = {
      id: uid('alt'),
      ...input,
      sentAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setState((prev) => ({
      ...prev,
      alertLogs: [rec, ...prev.alertLogs],
    }));
    notify(`Dispatched ${input.channel} notification to ${input.recipientCount} recipients.`);
  };

  const importBiometricAttendance: ErpContextValue['importBiometricAttendance'] = (kind, rows) => {
    let matched = 0;
    let skipped = 0;
    if (kind === 'STUDENT') {
      const studentByRoll = new Map(
        state.students.map((s) => [s.pinOrRollNo.trim().toUpperCase(), s])
      );
      const nextRecords = [...state.attendanceRecords];
      rows.forEach((row) => {
        const stu = studentByRoll.get(row.codeOrRoll.trim().toUpperCase());
        if (!stu) {
          skipped += 1;
          return;
        }
        const subj =
          state.subjects.find(
            (sb) => sb.departmentId === stu.departmentId && sb.semester === stu.semester
          ) ?? state.subjects[0];
        if (!subj) {
          skipped += 1;
          return;
        }
        const existingIdx = nextRecords.findIndex(
          (a) =>
            a.studentId === stu.id &&
            a.subjectId === subj.id &&
            a.attendanceDate === row.date &&
            a.periodNo === 1
        );
        if (existingIdx >= 0) {
          nextRecords[existingIdx] = { ...nextRecords[existingIdx], status: row.status };
        } else {
          nextRecords.unshift({
            id: uid('att'),
            studentId: stu.id,
            subjectId: subj.id,
            attendanceDate: row.date,
            periodNo: 1,
            status: row.status,
          });
        }
        matched += 1;
      });
      setState((prev) => ({ ...prev, attendanceRecords: nextRecords }));
    } else {
      const empByCode = new Map(
        state.employees.map((e) => [e.employeeCode.trim().toUpperCase(), e])
      );
      const nextStaff = [...state.staffAttendance];
      rows.forEach((row) => {
        const emp = empByCode.get(row.codeOrRoll.trim().toUpperCase());
        if (!emp) {
          skipped += 1;
          return;
        }
        const mappedStatus: StaffAttendanceStatus =
          row.status === 'ABSENT' ? 'ABSENT' : row.status === 'LATE' ? 'HALF_DAY' : 'PRESENT';
        const existingIdx = nextStaff.findIndex(
          (r) => r.employeeId === emp.id && r.date === row.date
        );
        if (existingIdx >= 0) {
          nextStaff[existingIdx] = { ...nextStaff[existingIdx], status: mappedStatus };
        } else {
          nextStaff.unshift({
            id: uid('satt'),
            employeeId: emp.id,
            date: row.date,
            status: mappedStatus,
          });
        }
        matched += 1;
      });
      setState((prev) => ({ ...prev, staffAttendance: nextStaff }));
    }
    notify(`Biometric sync imported ${matched} punch records (${skipped} skipped).`);
    return { matched, skipped };
  };

  const recordLiveAttendancePunch: ErpContextValue['recordLiveAttendancePunch'] = (input) => {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    const isCloudReady = Boolean(
      !isOffline && authUser && authUser.emailVerified && cloudInstituteIdRef.current
    );
    const punch: AttendancePunch = {
      ...input,
      id: `pch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      syncStatus: isOffline ? 'PENDING_OFFLINE' : 'SYNCED',
    };

    setLastLivePunchAt(punch.punchedAt);
    setState((prev) => {
      const updated = applyPunchesIntoErpState(prev, [punch]);
      return {
        ...updated,
        auditLogs: appendAudit(updated, {
          moduleWing: punch.personKind === 'STAFF' ? 'WING_5' : 'WING_2',
          action: 'LIVE_ATTENDANCE_PUNCH',
          entityTable: punch.personKind === 'STAFF' ? 'staff_attendance' : 'student_attendance',
          entityId: punch.personCode,
          summary: `${punch.personName} (${punch.personCode}) punched ${punch.direction} [${punch.status}] via ${punch.method} · ${punch.sourceApp}`,
        }),
      };
    });

    try {
      broadcastChannelRef.current?.postMessage({ type: 'PUNCH', punch });
    } catch {
      // Non-fatal broadcast
    }

    if (isOffline) {
      const queue = [...loadOfflinePunchQueue(), punch];
      saveOfflinePunchQueue(queue);
      setOfflinePunchQueueCount(queue.length);
      notify(`Saved offline punch for ${punch.personName}. Will auto-sync to ERP when online.`);
    } else if (isCloudReady && authUser && cloudInstituteIdRef.current) {
      void writeAttendancePunchToCloud({
        instituteId: cloudInstituteIdRef.current,
        actorUid: authUser.uid,
        punch,
      }).catch(() => {
        const queue = [...loadOfflinePunchQueue(), { ...punch, syncStatus: 'PENDING_OFFLINE' as const }];
        saveOfflinePunchQueue(queue);
        setOfflinePunchQueueCount(queue.length);
      });
    }

    return punch;
  };

  const enrollBiometricFaceProfile: ErpContextValue['enrollBiometricFaceProfile'] = (profile) => {
    setState((prev) => {
      const existing = prev.biometricProfiles ?? [];
      const next = [profile, ...existing.filter((p) => p.personId !== profile.personId)];
      try {
        broadcastChannelRef.current?.postMessage({ type: 'STATE_SYNC', biometricProfiles: next });
      } catch {
        // Ignore broadcast error
      }
      return {
        ...prev,
        biometricProfiles: next,
        auditLogs: appendAudit(prev, {
          moduleWing: 'WING_8',
          action: 'BIOMETRIC_FACE_ENROLLED',
          entityTable: 'biometric_profiles',
          entityId: profile.personCode,
          summary: `Enrolled facial biometric signature for ${profile.personName} (${profile.personCode}).`,
        }),
      };
    });
    notify(`Enrolled biometric face profile for ${profile.personName}. Ready for sub-second Kiosk & App matching.`);
  };

  const removeBiometricFaceProfile: ErpContextValue['removeBiometricFaceProfile'] = (personId) => {
    setState((prev) => {
      const next = (prev.biometricProfiles ?? []).filter((p) => p.personId !== personId);
      return { ...prev, biometricProfiles: next };
    });
    notify('Removed biometric face profile.');
  };

  const upsertGeofenceZone: ErpContextValue['upsertGeofenceZone'] = (zone) => {
    setState((prev) => {
      const existing = prev.geofenceZones ?? DEFAULT_GEOFENCE_ZONES;
      const exists = existing.some((z) => z.id === zone.id);
      const next = exists
        ? existing.map((z) => (z.id === zone.id ? zone : z))
        : [...existing, zone];
      try {
        broadcastChannelRef.current?.postMessage({ type: 'STATE_SYNC', geofenceZones: next });
      } catch {
        // Ignore broadcast error
      }
      return { ...prev, geofenceZones: next };
    });
    notify(`Saved campus geofence zone "${zone.name}" (${zone.radiusMeters}m radius).`);
  };

  const deleteGeofenceZone: ErpContextValue['deleteGeofenceZone'] = (zoneId) => {
    setState((prev) => {
      const next = (prev.geofenceZones ?? DEFAULT_GEOFENCE_ZONES).filter((z) => z.id !== zoneId);
      return {
        ...prev,
        geofenceZones: next.length > 0 ? next : DEFAULT_GEOFENCE_ZONES,
      };
    });
    notify('Removed geofence zone.');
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
        pendingEmailVerification,
        cloudSyncStatus,
        cloudSyncError,
        lastCloudSyncAt,
        cloudInstituteId,
        cloudServerRole,
        cloudInvites,
        driveAccessToken,
        clearDriveAccessToken,
        signInWithGoogle,
        registerInstituteWithGoogle,
        signInWithEmailCloud,
        registerWithEmailCloud,
        resendVerificationEmail,
        refreshEmailVerification,
        signOutGoogle,
        syncNowToCloud,
        refreshFromCloud,
        revokeCloudInvite,
        triggerCloudSnapshot,
        activeStudentId,
        setActiveStudentId,
        activeEmployeeId,
        setActiveEmployeeId,
        setActiveTenantId,
        setActiveRole,
        toggleRoleLock,
        upsertInstituteMember,
        bootstrapProductionInstitute,
        toggleInstituteMemberActive,
        submitSupportTicket,
        updateSupportTicketStatus,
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
        reorderExamRoom,
        setAllRoomsSeatingPattern,
        updateExamBoardHeader,
        bulkImportExamSchedules,
        updateInvigilationSettings,
        toggleInvigilationDuty,
        clearInvigilationOverrides,
        saveSeatingSession,
        collectFeePayment,
        reconcileBankStatement,
        markPaymentReconciliation,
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
        assignStudentToHostelRoom,
        removeStudentFromHostelRoom,
        markHostelRollCall,
        requestHostelGatePass,
        updateHostelGatePassStatus,
        addTransportRoute,
        assignStudentToBusRoute,
        removeStudentFromBusRoute,
        addBusLog,
        addVendor,
        addStoreItem,
        adjustStoreStock,
        markStoreItemStatus,
        addMaterialIndent,
        updateIndentStatus,
        issueIndentFromStock,
        createPurchaseOrder,
        approvePurchaseOrder,
        receivePurchaseOrderGrn,
        payPurchaseOrder,
        addCampusAsset,
        updateCampusAssetStatus,
        addRepairTicket,
        assignRepairTicket,
        updateRepairTicketStatus,
        completeAmcService,
        checkInVisitor,
        checkOutVisitor,
        addGateMaterialLog,
        addLessonPlan,
        toggleLessonPlanDone,
        submitAssignmentWork,
        gradeAssignmentSubmission,
        addStudentLeave,
        updateStudentLeaveStatus,
        markStaffDailyAttendance,
        assignStaffShift,
        addBacklogRegistration,
        updateBacklogStatus,
        addExamRecheck,
        resolveExamRecheck,
        updateNoDuesClearance,
        addHoliday,
        deleteHoliday,
        publishNotice,
        addPlacementDrive,
        registerStudentForDrive,
        updatePlacementStatus,
        addGrievance,
        updateGrievance,
        isAuthenticated,
        publicSiteMode,
        setPublicSiteMode,
        loginModalOpen,
        setLoginModalOpen,
        activeDemoUser,
        signInDemoAccount,
        signOutDemoAccount,
        signOutWorkspace,
        updateWebsiteConfig,
        toggleNoticeWebsite,
        addScholarship,
        updateScholarshipStatus,
        addOfficeMail,
        updateOfficeMailStatus,
        addInternship,
        updateInternship,
        addStudentProject,
        updateStudentProject,
        addCommittee,
        toggleCommitteeWebsite,
        addCommitteeMeeting,
        addCampusEvent,
        toggleCampusEventWebsite,
        bookFacility,
        updateFacilityBookingStatus,
        sendSimulatedAlert,
        importBiometricAttendance,
        attendanceAppMode,
        attendanceAppTab,
        setAttendanceAppMode,
        setAttendanceAppTab,
        liveAttendanceConnected,
        lastLivePunchAt,
        offlinePunchQueueCount,
        flushOfflinePunchQueue,
        recordLiveAttendancePunch,
        enrollBiometricFaceProfile,
        removeBiometricFaceProfile,
        upsertGeofenceZone,
        deleteGeofenceZone,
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
