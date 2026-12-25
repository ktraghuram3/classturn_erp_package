export type InstituteType =
  | 'SCHOOL'
  | 'POLYTECHNIC'
  | 'ENGINEERING'
  | 'DEGREE'
  | 'UNIVERSITY'
  | 'TRAINING';

export type RegionCode = 'IN' | 'US' | 'UK' | 'EU' | 'AE' | 'SG' | 'AU' | 'GLOBAL';

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED' | 'SGD' | 'AUD';

export type GradingScale = 'GPA_10' | 'GPA_4' | 'UK_HONOURS' | 'ECTS';

export type AccreditationFramework =
  | 'NBA_NAAC'
  | 'ABET'
  | 'QAA'
  | 'BOLOGNA_ECTS'
  | 'TEQSA'
  | 'ISO_21001';

export type WingCode =
  | 'WING_1'
  | 'WING_2'
  | 'WING_3'
  | 'WING_4'
  | 'WING_5'
  | 'WING_6'
  | 'WING_7'
  | 'WING_8';

export type SubscriptionStatus = 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'CANCELLED';

export type UserRoleName =
  | 'Super Admin'
  | 'Principal'
  | 'HOD'
  | 'Faculty'
  | 'Accounts'
  | 'Student / Parent';

export interface Tenant {
  id: string;
  name: string;
  shortCode: string;
  subdomain: string;
  city: string;
  countryName?: string;
  regionCode?: RegionCode;
  currencyCode?: CurrencyCode;
  locale?: string;
  callingCode?: string;
  gradingScale?: GradingScale;
  accreditationFramework?: AccreditationFramework;
  studentIdLabel?: string;
  affiliation: string;
  instituteType: InstituteType;
  accentHex: string;
  academicYear: string;
  isActive: boolean;
}

export interface WingSubscription {
  wingCode: WingCode;
  title: string;
  shortTitle: string;
  monthlyPriceInr: number;
  status: SubscriptionStatus;
  validUntil: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  hodName: string;
  intake: number;
}

// WING 1: ADMISSIONS, ENQUIRY & SIS
export type EnquiryStage =
  | 'NEW'
  | 'CONTACTED'
  | 'CAMPUS_VISIT'
  | 'QUALIFIED'
  | 'ADMITTED'
  | 'REJECTED';

export interface Enquiry {
  id: string;
  applicantName: string;
  phone: string;
  email: string;
  departmentId: string;
  source: 'Website' | 'Walk-in' | 'Counselor' | 'Entrance Exam' | 'Referral';
  stage: EnquiryStage;
  counselorName: string;
  nextFollowupDate: string;
  notes: string;
  createdAt: string;
}

export type AdmissionStatus = 'SUBMITTED' | 'VERIFIED' | 'ALLOTTED' | 'ENROLLED' | 'REJECTED';

export interface AdmissionApplication {
  id: string;
  enquiryId?: string;
  applicationNo: string;
  applicantName: string;
  phone: string;
  email: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  departmentId: string;
  guardianName: string;
  guardianPhone: string;
  previousScorePct: number;
  documents: string[];
  registrationFeePaid: boolean;
  status: AdmissionStatus;
}

export type StudentStatus = 'ACTIVE' | 'DETAINED' | 'GRADUATED' | 'DROPPED' | 'TC_ISSUED';

export interface Student {
  id: string;
  pinOrRollNo: string;
  apaarId: string;
  abcId: string;
  fullName: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: string;
  departmentId: string;
  semester: number;
  section: string;
  guardianName: string;
  guardianPhone: string;
  email: string;
  cgpa: number;
  backlogs: number;
  status: StudentStatus;
}

export type CertificateType = 'BONAFIDE' | 'STUDY' | 'CONDUCT' | 'TC' | 'MIGRATION';

export interface IssuedCertificate {
  id: string;
  studentId: string;
  certificateType: CertificateType;
  serialNo: string;
  issuedDate: string;
  purpose: string;
}

// WING 2: ACADEMICS, TIMETABLE & LMS
export interface Subject {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  semester: number;
  subjectType: 'THEORY' | 'LAB' | 'ELECTIVE' | 'PROJECT';
  credits: number;
  facultyId: string;
  syllabusProgressPct: number;
}

export interface TimetableSlot {
  id: string;
  departmentId: string;
  semester: number;
  section: string;
  dayOfWeek: number; // 1=Mon..6=Sat
  periodNo: number; // 1..6
  startTime: string;
  endTime: string;
  subjectId: string;
  facultyId: string;
  substituteFacultyId?: string;
  roomNo: string;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'ON_DUTY';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  subjectId: string;
  attendanceDate: string;
  periodNo: number;
  status: AttendanceStatus;
}

export interface Assignment {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  virtualLabUrl?: string;
  dueDate: string;
  maxMarks: number;
  submissionsCount: number;
  totalStudents: number;
}

// WING 3: EXAMINATION, GRADEBOOK & OBE
export interface Exam {
  id: string;
  name: string;
  examType: 'INTERNAL' | 'EXTERNAL' | 'PRACTICAL' | 'ONLINE';
  startDate: string;
  endDate: string;
  minAttendancePct: number;
  requireFeeClearance: boolean;
}

export interface ExamSchedule {
  id: string;
  examId: string;
  subjectId: string;
  examDate: string;
  session: 'FN' | 'AN';
  maxMarks: number;
  passMarks: number;
  roomNo: string;
}

export interface ExamMark {
  id: string;
  examScheduleId: string;
  studentId: string;
  marksObtained: number;
  grade: string;
  isAbsent: boolean;
  moderatedBy?: string;
}

export interface ObeCourseOutcome {
  id: string;
  subjectId: string;
  coCode: string;
  description: string;
  poMapping: Record<string, 0 | 1 | 2 | 3>; // PO1..PO6, PSO1..PSO2
  directAttainment: number; // out of 3
  indirectSurveyAvg: number; // out of 3
}

export interface OnlineQuestion {
  id: string;
  subjectId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  coCode: string;
}

// WING 4: FINANCE, FEES & ACCOUNTING
export interface FeeStructure {
  id: string;
  departmentId: string;
  feeCategory: string;
  amount: number;
  dueDate: string;
  lateFinePerDay: number;
}

export type FeeDueStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'WAIVED';

export interface StudentFeeDue {
  id: string;
  studentId: string;
  feeStructureId: string;
  categoryName: string;
  amountDue: number;
  amountPaid: number;
  concessionAmount: number;
  fineAmount: number;
  dueDate: string;
  status: FeeDueStatus;
}

export type PaymentMode =
  | 'RAZORPAY'
  | 'UPI'
  | 'BANK_TRANSFER'
  | 'CARD'
  | 'CASH'
  | 'CHEQUE'
  | 'DD'
  | 'SCHOLARSHIP';

export interface FeePayment {
  id: string;
  studentFeeDueId: string;
  studentId: string;
  receiptNo: string;
  amountPaid: number;
  paymentMode: PaymentMode;
  referenceId?: string;
  paidAt: string;
  isReverted: boolean;
}

export interface LedgerExpense {
  id: string;
  voucherNo: string;
  category: string;
  vendorName: string;
  amount: number;
  expenseDate: string;
  tallyExported: boolean;
}

// WING 5: HR, PAYROLL & STAFF
export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentId: string;
  designation: string;
  joiningDate: string;
  qualification: string;
  email: string;
  phone: string;
  basicSalary: number;
  da: number;
  hra: number;
  pf: number;
  pt: number;
  tds: number;
  fdpCount: number;
  isActive: boolean;
}

export type LeaveType = 'CL' | 'EL' | 'MEDICAL' | 'ON_DUTY' | 'STUDY';
export type LeaveStatus = 'PENDING' | 'HOD_APPROVED' | 'APPROVED' | 'REJECTED';

export interface EmployeeLeave {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  approvedBy?: string;
}

export interface PayrollRun {
  id: string;
  employeeId: string;
  payMonth: string; // YYYY-MM
  earnings: { basic: number; da: number; hra: number };
  deductions: { pf: number; pt: number; tds: number };
  netSalary: number;
  status: 'PROCESSED' | 'DISBURSED';
}

// WING 6: CAMPUS OPERATIONS
export interface LibraryBook {
  id: string;
  isbn: string;
  barcode: string;
  title: string;
  author: string;
  rackLocation: string;
  status: 'AVAILABLE' | 'ISSUED' | 'RESERVED';
  issuedToStudentId?: string;
  dueDate?: string;
}

export interface HostelRoom {
  id: string;
  blockName: string;
  roomNo: string;
  capacity: number;
  occupiedCount: number;
  wardenName: string;
  monthlyMessFee: number;
}

export interface TransportRoute {
  id: string;
  routeName: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  assignedSeats: number;
  stops: string[];
}

export interface StoreInventoryItem {
  id: string;
  itemCode: string;
  name: string;
  category: 'Lab Consumables' | 'Electronics' | 'Furniture' | 'Stationery';
  quantityInStock: number;
  reorderLevel: number;
  unitPrice: number;
  status: 'ACTIVE' | 'CONDEMNED' | 'EWASTE_DISPOSED';
}

export interface GateVisitor {
  id: string;
  visitorName: string;
  phone: string;
  purpose: string;
  hostEmployeeId: string;
  checkInAt: string;
  checkOutAt?: string;
}

// WING 7: COMMUNICATION, PLACEMENT, ALUMNI & GOVERNANCE
export interface NoticeCircular {
  id: string;
  title: string;
  body: string;
  category: 'Circular' | 'Attendance Alert' | 'Exam Notice' | 'Event';
  targetRoles: string[];
  channel: 'Portal + SMS' | 'Portal + Email' | 'WhatsApp + SMS' | 'Portal';
  publishedAt: string;
}

export interface PlacementDrive {
  id: string;
  companyName: string;
  roleTitle: string;
  driveDate: string;
  packageLpa: number;
  minCgpa: number;
  maxBacklogs: number;
  eligibleDepartmentIds: string[];
}

export interface PlacementApplication {
  id: string;
  driveId: string;
  studentId: string;
  status: 'APPLIED' | 'SHORTLISTED' | 'OFFERED' | 'REJECTED';
}

export interface AlumniRecord {
  id: string;
  fullName: string;
  graduationYear: number;
  departmentId: string;
  company: string;
  role: string;
  mentorshipAvailable: boolean;
}

export interface Grievance {
  id: string;
  reportedBy: string;
  category: 'Academic' | 'Hostel' | 'Fees' | 'Infrastructure' | 'Anti-Ragging';
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'CLOSED';
  actionTaken?: string;
  createdAt: string;
}

// WING 8: SYSTEM ADMIN, REPORTS & AUDIT LOGS
export interface AuditLog {
  id: string;
  actorRole: UserRoleName;
  moduleWing: WingCode;
  action: string;
  entityTable: string;
  entityId: string;
  summary: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  createdAt: string;
}

export type ActiveNavSection = 'DASHBOARD' | WingCode;

export interface PrintableDocumentPayload {
  kind: 'CERTIFICATE' | 'ID_CARD' | 'FEE_RECEIPT' | 'HALL_TICKET' | 'PAYSLIP';
  title: string;
  subtitle: string;
  serialNo: string;
  issuedDate: string;
  fields: Array<{ label: string; value: string }>;
  footerNote: string;
  barcodeValue?: string;
  scheduleRows?: Array<{ date: string; session: string; code: string; subject: string; room: string }>;
}

export interface UpiConfig {
  vpa: string;
  payeeName: string;
}

export interface BankConfig {
  bankName: string;
  accountName: string;
  accountOrIban: string;
  routingOrSwift: string;
  paymentInstructions: string;
}

export interface TimetableConfig {
  days: number; // 5 or 6 (Mon..Fri or Mon..Sat)
  periodsPerDay: number; // 6..8
  periodDurationMin: number; // e.g. 50
  startTime: string; // HH:MM e.g. '09:30'
  lunchAfterPeriod: number; // e.g. 4
  lunchDurationMin: number; // e.g. 60
  extraBreaks: string; // e.g. '2:15' (15 min after period 2)
  maxSameSubjectPerDay: number; // e.g. 1 or 2
  labConsecutivePeriods: number; // e.g. 2 or 3
}

export interface TimetableLockEntry {
  subjectId: string;
  facultyId: string;
  roomNo: string;
}

export interface TimetableViolation {
  severity: 'ERROR' | 'WARNING';
  departmentId?: string;
  facultyId?: string;
  message: string;
}

export interface ExamRoomConfig {
  id: string;
  name: string;
  rows: number;
  cols: number;
  benchSeats: number; // typically 2
  perBenchMode: 'auto' | '1' | '2';
  isActive: boolean;
}

export interface ExamSeatCell {
  row: number;
  col: number;
  slot: number; // 0..benchSeats-1
  seatNo: number;
  studentId?: string;
  pinOrRollNo?: string;
  studentName?: string;
  departmentCode?: string;
  subjectCode?: string;
  subjectName?: string;
}

export interface RoomSeatingPlan {
  roomId: string;
  roomName: string;
  rows: number;
  cols: number;
  benchSeats: number;
  perBench: number;
  occupiedCount: number;
  capacity: number;
  cells: ExamSeatCell[];
}

export interface SavedSeatingSession {
  sessionKey: string; // YYYY-MM-DD|FN
  examDate: string;
  session: 'FN' | 'AN';
  includeHeldStudents: boolean;
  rooms: RoomSeatingPlan[];
  generatedAt: string;
}

export interface FeeRefund {
  id: string;
  voucherNo: string;
  studentId: string;
  dueId: string;
  categoryName: string;
  amount: number;
  refundMode: PaymentMode;
  referenceNo: string;
  reason: string;
  refundedAt: string;
}

export interface ArchivedTermRecord {
  id: string;
  studentId: string;
  pinOrRollNo: string;
  studentName: string;
  departmentId: string;
  academicYear: string;
  semester: number;
  cgpa: number;
  attendancePct: number;
  outcome: 'PROMOTED' | 'GRADUATED' | 'DETAINED';
  subjectGrades: Array<{
    subjectCode: string;
    subjectName: string;
    totalMarks: number;
    grade: string;
  }>;
  archivedAt: string;
}

export interface ErpState {
  tenants: Tenant[];
  activeTenantId: string;
  activeRole: UserRoleName;
  upiConfig: UpiConfig;
  bankConfig: BankConfig;
  lastPortableBackupAt?: string;
  subscriptions: Record<string, WingSubscription[]>; // keyed by tenantId
  departments: Department[];
  enquiries: Enquiry[];
  admissions: AdmissionApplication[];
  students: Student[];
  certificates: IssuedCertificate[];
  subjects: Subject[];
  timetableSlots: TimetableSlot[];
  timetableConfig: TimetableConfig;
  facultyUnavailableKeys: string[]; // sparse keys: "facultyId|day|period"
  timetableLocks: Record<string, TimetableLockEntry>; // key: "deptId|sem|sec|day|period"
  facultyWeeklyTargets: Record<string, number>; // optional per-employee prescribed hours override
  attendanceRecords: AttendanceRecord[];
  assignments: Assignment[];
  exams: Exam[];
  examSchedules: ExamSchedule[];
  examMarks: ExamMark[];
  examRooms: ExamRoomConfig[];
  invigilationRatio: number; // default 24
  invigilationBuffer: number; // default 1
  invigilationOverrides: Record<string, boolean>; // key: "empId|date|session"
  savedSeatingSessions: Record<string, SavedSeatingSession>; // key: "date|session"
  obeOutcomes: ObeCourseOutcome[];
  onlineQuestions: OnlineQuestion[];
  transcriptArchive: ArchivedTermRecord[];
  feeStructures: FeeStructure[];
  feeDues: StudentFeeDue[];
  feePayments: FeePayment[];
  feeRefunds: FeeRefund[];
  ledgerExpenses: LedgerExpense[];
  employees: Employee[];
  employeeLeaves: EmployeeLeave[];
  payrollRuns: PayrollRun[];
  libraryBooks: LibraryBook[];
  hostelRooms: HostelRoom[];
  transportRoutes: TransportRoute[];
  storeItems: StoreInventoryItem[];
  gateVisitors: GateVisitor[];
  notices: NoticeCircular[];
  placementDrives: PlacementDrive[];
  placementApplications: PlacementApplication[];
  alumni: AlumniRecord[];
  grievances: Grievance[];
  auditLogs: AuditLog[];
}
