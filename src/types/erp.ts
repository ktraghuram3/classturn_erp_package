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
  | 'Exam Cell'
  | 'Admissions'
  | 'Accounts'
  | 'HR'
  | 'Placement'
  | 'Librarian'
  | 'Warden'
  | 'Transport'
  | 'Security'
  | 'Stores'
  | 'Maintenance'
  | 'Staff'
  | 'Student'
  | 'Parent';

export type StaffGroup =
  | 'Teaching'
  | 'Labs'
  | 'Office'
  | 'Library'
  | 'Hostel'
  | 'Transport'
  | 'Security'
  | 'Maintenance'
  | 'Housekeeping';

export type EmploymentType = 'Permanent' | 'Contract' | 'Outsourced' | 'Visiting';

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
  mentorEmployeeId?: string;
  photoUrl?: string;
  status: StudentStatus;
}

export interface NoDuesClearance {
  studentId: string;
  libraryOk: boolean;
  hostelOk: boolean;
  accountsOk: boolean;
  labOk: boolean;
  sportsOk: boolean;
  updatedAt: string;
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

export type AttendanceVerificationMethod =
  | 'FACE_LIVENESS'
  | 'BIOMETRIC_PASSKEY'
  | 'QR_BADGE'
  | 'GPS_SELFIE'
  | 'MANUAL_APP'
  | 'ERP_WEB';

export type AttendancePunchDirection = 'IN' | 'OUT';

export type GeofenceStatus = 'INSIDE' | 'OUTSIDE' | 'UNVERIFIED';

export interface AttendancePunch {
  id: string;
  personKind: 'STUDENT' | 'STAFF';
  personId: string;
  personCode: string;
  personName: string;
  departmentOrUnit: string;
  date: string;
  punchedAt: string;
  direction: AttendancePunchDirection;
  status: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'ON_DUTY';
  method: AttendanceVerificationMethod;
  livenessPassed: boolean;
  matchConfidencePct?: number;
  subjectId?: string;
  periodNo?: number;
  geofenceStatus: GeofenceStatus;
  distanceMeters?: number;
  zoneName?: string;
  deviceLabel: string;
  sourceApp: 'ANDROID_APP' | 'KIOSK' | 'ERP_WEB';
  syncStatus: 'SYNCED' | 'PENDING_OFFLINE';
}

export interface BiometricFaceProfile {
  personId: string;
  personKind: 'STUDENT' | 'STAFF';
  personCode: string;
  personName: string;
  signature: number[];
  passkeyCredentialId?: string;
  enrolledAt: string;
  enrolledBy: string;
}

export interface GeofenceZone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  strictEnforce: boolean;
  shiftStartTime: string;
  graceMinutes: number;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  subjectId: string;
  attendanceDate: string;
  periodNo: number;
  status: AttendanceStatus;
  verifiedBy?: AttendanceVerificationMethod;
  punchedAt?: string;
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

export interface LessonPlan {
  id: string;
  subjectId: string;
  unitTitle: string;
  notes: string;
  linkUrl?: string;
  plannedDate: string;
  status: 'PLANNED' | 'DONE';
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  answerText: string;
  linkUrl?: string;
  submittedAt: string;
  marks?: number;
  remarks?: string;
  status: 'SUBMITTED' | 'GRADED';
}

export interface StudentLeave {
  id: string;
  studentId: string;
  leaveType: 'LEAVE' | 'MEDICAL' | 'ON_DUTY';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  createdAt: string;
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

export interface BacklogRegistration {
  id: string;
  studentId: string;
  subjectId: string;
  examName: string;
  feePaid: boolean;
  status: 'APPLIED' | 'APPROVED' | 'CLEARED';
  createdAt: string;
}

export interface ExamRecheckRequest {
  id: string;
  studentId: string;
  subjectId: string;
  kind: 'RECHECK' | 'MALPRACTICE';
  oldMarks: number;
  newMarks?: number;
  notes: string;
  status: 'OPEN' | 'DONE';
  createdAt: string;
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
  sponsorAmount?: number; // Govt grant / scholarship / sponsor share protected from Hall Ticket hold
  fineAmount: number;
  dueDate: string;
  status: FeeDueStatus;
}

export interface ScholarshipGrant {
  id: string;
  studentId: string;
  schemeName: string;
  grantType: 'GOVT_AID' | 'MERIT' | 'NEED_BURSARY' | 'SPONSOR';
  applicationNo: string;
  amount: number;
  status: 'APPLIED' | 'APPROVED' | 'DISBURSED' | 'REJECTED';
  academicYear: string;
  updatedAt: string;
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

export interface ReceiptProof {
  fileName: string;
  mimeType: string;
  sizeKb: number;
  dataUrl: string;
  uploadedAt: string;
}

export type BankReconciliationStatus =
  | 'PENDING_BANK_MATCH'
  | 'BANK_RECONCILED'
  | 'CASH_COUNTER'
  | 'MISMATCH';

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
  reconciliationStatus?: BankReconciliationStatus;
  reconciledAt?: string;
  reconciledBy?: string;
  proofAttachment?: ReceiptProof;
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
  staffGroup?: StaffGroup;
  employmentType?: EmploymentType;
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
  photoUrl?: string;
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

export type StaffAttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';

export interface StaffAttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  status: StaffAttendanceStatus;
  checkInAt?: string;
  checkOutAt?: string;
  verifiedBy?: AttendanceVerificationMethod;
}

export interface StaffShift {
  id: string;
  employeeId: string;
  shiftName: 'Morning' | 'Evening' | 'Night';
  dutyPost: string;
  effectiveDate: string;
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
  issuedToEmployeeId?: string;
  dueDate?: string;
}

export interface HostelRoom {
  id: string;
  blockName: string;
  roomNo: string;
  capacity: number;
  occupiedCount: number;
  studentIds?: string[];
  wardenName: string;
  monthlyMessFee: number;
}

export interface HostelRollCall {
  id: string;
  date: string;
  roomId: string;
  studentId: string;
  status: 'IN_ROOM' | 'OUT' | 'HOME';
}

export interface HostelGatePass {
  id: string;
  passNo: string;
  studentId: string;
  roomNo: string;
  reason: string;
  outDate: string;
  returnDate: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'OUT' | 'RETURNED';
  approvedBy?: string;
  outTime?: string;
  inTime?: string;
}

export interface TransportRoute {
  id: string;
  routeName: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  assignedSeats: number;
  riderStudentIds?: string[];
  riderStops?: Record<string, string>;
  insuranceExpiry?: string;
  fitnessExpiry?: string;
  permitExpiry?: string;
  stops: string[];
}

export interface BusLog {
  id: string;
  routeId: string;
  date: string;
  kind: 'FUEL' | 'SERVICE';
  liters?: number;
  cost: number;
  odometerKm: number;
  notes: string;
  proofAttachment?: ReceiptProof;
}

export interface VendorRecord {
  id: string;
  name: string;
  category: string;
  phone: string;
  taxId?: string;
  city: string;
}

export interface StoreInventoryItem {
  id: string;
  itemCode: string;
  name: string;
  category:
    | 'Lab Consumables'
    | 'Electronics'
    | 'Furniture'
    | 'Stationery'
    | 'Cleaning'
    | 'Medical'
    | 'Sports'
    | 'Maintenance Spares';
  quantityInStock: number;
  reorderLevel: number;
  unitPrice: number;
  status: 'ACTIVE' | 'CONDEMNED' | 'EWASTE_DISPOSED';
}

export type IndentStatus =
  | 'PENDING'
  | 'HOD_APPROVED'
  | 'APPROVED'
  | 'ISSUED'
  | 'PO_RAISED'
  | 'COMPLETED'
  | 'REJECTED';

export interface MaterialIndent {
  id: string;
  indentNo: string;
  requestedByEmployeeId?: string;
  requestedByName: string;
  departmentId: string;
  category:
    | 'Stationery'
    | 'Lab Consumables'
    | 'Equipment'
    | 'IT Spares'
    | 'Cleaning'
    | 'Medical'
    | 'Maintenance Spares'
    | 'Event';
  itemName: string;
  storeItemId?: string;
  quantity: number;
  unit: string;
  urgency: 'LOW' | 'NORMAL' | 'URGENT';
  purpose: string;
  linkedTicketId?: string;
  status: IndentStatus;
  approvedBy?: string;
  issuedAt?: string;
  createdAt: string;
}

export type PurchaseOrderStatus = 'QUOTATION' | 'PO_APPROVED' | 'RECEIVED_GRN' | 'PAID';

export interface PurchaseOrder {
  id: string;
  poNo: string;
  indentId?: string;
  vendorName: string;
  vendorPhone: string;
  itemName: string;
  category: StoreInventoryItem['category'] | 'Equipment';
  isAssetEquipment?: boolean;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  quoteCount: number;
  status: PurchaseOrderStatus;
  grnNo?: string;
  receivedDate?: string;
  inspectedBy?: string;
  invoiceNo?: string;
  voucherNo?: string;
  createdAt: string;
}

export interface CampusAsset {
  id: string;
  assetTag: string;
  name: string;
  category:
    | 'Computer / IT'
    | 'Projector / AV'
    | 'Lab Equipment'
    | 'Furniture'
    | 'Electrical / UPS'
    | 'Vehicle'
    | 'Security / CCTV';
  location: string;
  departmentId: string;
  custodianEmployeeId?: string;
  purchaseDate: string;
  purchaseCost: number;
  warrantyUntil: string;
  amcVendor?: string;
  status: 'WORKING' | 'UNDER_REPAIR' | 'CONDEMNED' | 'DISPOSED';
  lastServiceDate?: string;
}

export type RepairTicketStatus = 'OPEN' | 'ASSIGNED' | 'WAITING_PARTS' | 'FIXED' | 'CLOSED';

export interface RepairTicket {
  id: string;
  ticketNo: string;
  reportedByName: string;
  reportedByRole: string;
  category:
    | 'Electrical'
    | 'Plumbing'
    | 'IT / Network'
    | 'Lab Equipment'
    | 'Furniture / Civil'
    | 'Vehicle'
    | 'AC / Cooling';
  location: string;
  assetId?: string;
  issueSummary: string;
  urgency: 'LOW' | 'NORMAL' | 'URGENT';
  assignedToName?: string;
  assignedType?: 'INTERNAL' | 'VENDOR';
  linkedIndentId?: string;
  repairNotes?: string;
  repairCost?: number;
  proofAttachment?: ReceiptProof;
  status: RepairTicketStatus;
  createdAt: string;
  closedAt?: string;
}

export interface AmcSchedule {
  id: string;
  title: string;
  category: string;
  vendorName: string;
  frequency: 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly';
  lastDoneDate: string;
  nextDueDate: string;
  estimatedCost: number;
  status: 'OK' | 'DUE_SOON' | 'OVERDUE';
}

export interface GateVisitor {
  id: string;
  visitorName: string;
  phone: string;
  idProofNo?: string;
  vehicleNo?: string;
  purpose: string;
  hostEmployeeId: string;
  checkInAt: string;
  checkOutAt?: string;
}

export interface GateMaterialLog {
  id: string;
  direction: 'IN' | 'OUT';
  itemName: string;
  quantity: string;
  partyName: string;
  vehicleOrBillNo: string;
  loggedAt: string;
}

export interface CampusHoliday {
  id: string;
  date: string;
  title: string;
  kind: 'HOLIDAY' | 'EXAM' | 'EVENT';
}

// WING 7: COMMUNICATION, PLACEMENT, ALUMNI & GOVERNANCE
export interface NoticeCircular {
  id: string;
  title: string;
  body: string;
  category: 'Circular' | 'Attendance Alert' | 'Exam Notice' | 'Event';
  targetRoles: string[];
  channel: 'Portal + SMS' | 'Portal + Email' | 'WhatsApp + SMS' | 'Portal';
  showOnWebsite?: boolean;
  publishedAt: string;
}

export interface OfficeMailRecord {
  id: string;
  refNo: string;
  direction: 'INWARD' | 'OUTWARD';
  date: string;
  organization: string;
  subject: string;
  assignedDesk: string;
  replyDueDate?: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'REPLIED' | 'CLOSED';
  notes?: string;
}

export interface StudentInternship {
  id: string;
  studentId: string;
  organization: string;
  roleTitle: string;
  startDate: string;
  endDate: string;
  industryMentor: string;
  facultyGuideId: string;
  visitNotes?: string;
  evaluationGrade?: string;
  status: 'ACTIVE' | 'COMPLETED' | 'EVALUATED';
}

export interface StudentProject {
  id: string;
  title: string;
  departmentId: string;
  studentIds: string[];
  facultyGuideId: string;
  milestone: 'PROPOSED' | 'IN_REVIEW' | 'MID_EVAL' | 'FINAL_DONE';
  abstract: string;
  score?: number;
}

export interface GovernanceCommittee {
  id: string;
  name: string;
  category: 'SAFETY' | 'ETHICS' | 'QUALITY' | 'WELFARE' | 'INCLUSION';
  chairName: string;
  members: string[];
  showOnWebsite: boolean;
  meetings: Array<{
    id: string;
    date: string;
    summary: string;
    actionTaken: string;
  }>;
}

export interface CampusEvent {
  id: string;
  title: string;
  category: 'CLUB' | 'WORKSHOP' | 'SERVICE' | 'SPORTS' | 'CULTURAL';
  date: string;
  coordinator: string;
  budget: number;
  participantStudentIds: string[];
  showOnWebsite: boolean;
  notes?: string;
}

export interface FacilityBooking {
  id: string;
  facilityName: string;
  date: string;
  timeSlot: string;
  bookedByName: string;
  bookedByRole: UserRoleName;
  purpose: string;
  equipmentNeeded: string[];
  status: 'BOOKED' | 'COMPLETED' | 'CANCELLED';
}

export interface AlertDispatchLog {
  id: string;
  channel: 'SMS' | 'EMAIL' | 'WHATSAPP';
  audience: string;
  recipientCount: number;
  message: string;
  sentAt: string;
}

export type WebsiteTheme =
  | 'CLASSIC_TEAL'
  | 'ROYAL_NAVY'
  | 'SLATE_ACADEMIC'
  | 'WARM_HERITAGE'
  | 'CUSTOM';

export type WebsiteLayoutTemplate =
  | 'MODERN_COLLEGE'
  | 'K12_SCHOOL'
  | 'CLASSIC_UNIVERSITY'
  | 'COACHING_ACADEMY';

export type WebsiteUrlMode = 'SUBDOMAIN' | 'CUSTOM_DOMAIN';

export interface WebsiteConfig {
  published: boolean;
  customDomain?: string;
  erpCustomDomain?: string;
  siteSlug?: string;
  baseDomain?: string;
  urlMode?: WebsiteUrlMode;
  whiteLabelMode?: boolean;
  layoutTemplate?: WebsiteLayoutTemplate;
  theme: WebsiteTheme;
  customPrimaryHex?: string;
  customAccentHex?: string;
  tagline: string;
  aboutText: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  admissionsOpen: boolean;
  showPlacements: boolean;
  showFeeSummary: boolean;
  showPublicTenders: boolean;
  heroBannerStyle: 'CAMPUS' | 'LAB' | 'SCHOOL' | 'ACADEMY';
  customLogoUrl?: string;
  customHeroImageUrl?: string;
  customAboutImageUrl?: string;
  galleryImages?: Array<{ id: string; url: string; caption: string }>;
  customAnnouncement?: string;
  showNotices?: boolean;
  showAbout?: boolean;
  showPrograms?: boolean;
  showFaculty?: boolean;
  showEvents?: boolean;
  showCommittees?: boolean;
  showVerifyPortal?: boolean;
  showGallery?: boolean;
  showContactFooter?: boolean;
}

export interface DemoUserAccount {
  id: string;
  fullName: string;
  email: string;
  password: string;
  role: UserRoleName;
  departmentOrUnit: string;
  linkedStudentId?: string;
  linkedEmployeeId?: string;
  photoUrl?: string;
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
  kind:
    | 'CERTIFICATE'
    | 'ID_CARD'
    | 'FEE_RECEIPT'
    | 'HALL_TICKET'
    | 'PAYSLIP'
    | 'PURCHASE_ORDER'
    | 'GRN'
    | 'ISSUE_SLIP'
    | 'GATE_PASS'
    | 'BUS_PASS'
    | 'OFFER_LETTER'
    | 'NO_DUES'
    | 'RELIEVING_LETTER'
    | 'PARTICIPATION_CERT';
  title: string;
  subtitle: string;
  serialNo: string;
  issuedDate: string;
  fields: Array<{ label: string; value: string }>;
  footerNote: string;
  barcodeValue?: string;
  photoUrl?: string;
  photoName?: string;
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

export type SeatingPattern =
  | 'PHASESHIFT'
  | 'AAAA'
  | 'ABAB'
  | 'ABCD'
  | 'ROWWISE'
  | 'SNAKE'
  | 'CHECKER'
  | 'DIAGONAL'
  | 'RANDOM';

export interface ExamBoardHeaderConfig {
  collegeCode: string;
  principalPhone: string;
  bnplAccount: string;
  bundleToAddress: string;
  boardName: string;
}

export interface ExamRoomConfig {
  id: string;
  name: string;
  rows: number;
  cols: number;
  benchSeats: number; // 1..6 (typically 2)
  perBenchMode: 'auto' | '1' | '2' | '3' | '4' | '5' | '6';
  seatingPattern?: SeatingPattern;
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
  hasCollision?: boolean;
}

export interface RoomSeatingPlan {
  roomId: string;
  roomName: string;
  rows: number;
  cols: number;
  benchSeats: number;
  perBench: number;
  pattern?: SeatingPattern;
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

export interface InstituteMember {
  uid: string;
  email: string;
  displayName: string;
  role: UserRoleName;
  password?: string;
  employeeId?: string;
  studentId?: string;
  isActive: boolean;
  addedBy: string;
  updatedAt: string;
  inviteId?: string;
  cloudStatus?: 'PENDING_INVITE' | 'CLOUD_ACTIVE' | 'LOCAL_ONLY';
}

export type SupportTicketCategory =
  | 'LOGIN_ACCESS'
  | 'FEE_UTR'
  | 'ATTENDANCE'
  | 'EXAM_HALL_TICKET'
  | 'BACKUP_SYNC'
  | 'BUG_REPORT';

export interface SupportTicket {
  id: string;
  ticketNo: string;
  collegeCode: string;
  createdByName: string;
  createdByRole: UserRoleName;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  autoDeflected: boolean;
  resolutionNote?: string;
  handledBy: 'SELF_SERVICE_BOT' | 'COLLEGE_SUPER_ADMIN' | 'PLATFORM_OWNER';
  status: 'RESOLVED' | 'OPEN_COLLEGE' | 'ESCALATED_PLATFORM';
  createdAt: string;
  updatedAt: string;
}

export interface ErpState {
  tenants: Tenant[];
  activeTenantId: string;
  activeRole: UserRoleName;
  roleLockEnabled?: boolean;
  lastAutoCloudSnapshotAt?: string;
  instituteMembers?: InstituteMember[];
  supportTickets?: SupportTicket[];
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
  lessonPlans: LessonPlan[];
  assignmentSubmissions: AssignmentSubmission[];
  studentLeaves: StudentLeave[];
  exams: Exam[];
  examSchedules: ExamSchedule[];
  examMarks: ExamMark[];
  examRooms: ExamRoomConfig[];
  examBoardHeader?: ExamBoardHeaderConfig;
  invigilationRatio: number; // default 24
  invigilationBuffer: number; // default 1
  invigilationOverrides: Record<string, boolean>; // key: "empId|date|session"
  savedSeatingSessions: Record<string, SavedSeatingSession>; // key: "date|session"
  obeOutcomes: ObeCourseOutcome[];
  onlineQuestions: OnlineQuestion[];
  backlogRegistrations: BacklogRegistration[];
  examRechecks: ExamRecheckRequest[];
  transcriptArchive: ArchivedTermRecord[];
  feeStructures: FeeStructure[];
  feeDues: StudentFeeDue[];
  feePayments: FeePayment[];
  feeRefunds: FeeRefund[];
  ledgerExpenses: LedgerExpense[];
  scholarships: ScholarshipGrant[];
  employees: Employee[];
  employeeLeaves: EmployeeLeave[];
  staffAttendance: StaffAttendanceRecord[];
  staffShifts: StaffShift[];
  payrollRuns: PayrollRun[];
  attendancePunches?: AttendancePunch[];
  biometricProfiles?: BiometricFaceProfile[];
  geofenceZones?: GeofenceZone[];
  libraryBooks: LibraryBook[];
  hostelRooms: HostelRoom[];
  hostelRollCalls: HostelRollCall[];
  hostelGatePasses: HostelGatePass[];
  transportRoutes: TransportRoute[];
  busLogs: BusLog[];
  storeItems: StoreInventoryItem[];
  vendors: VendorRecord[];
  materialIndents: MaterialIndent[];
  purchaseOrders: PurchaseOrder[];
  campusAssets: CampusAsset[];
  repairTickets: RepairTicket[];
  amcSchedules: AmcSchedule[];
  gateVisitors: GateVisitor[];
  gateMaterials: GateMaterialLog[];
  facilityBookings: FacilityBooking[];
  noDuesRecords: NoDuesClearance[];
  holidays: CampusHoliday[];
  websiteConfig: WebsiteConfig;
  notices: NoticeCircular[];
  officeMail: OfficeMailRecord[];
  internships: StudentInternship[];
  studentProjects: StudentProject[];
  committees: GovernanceCommittee[];
  campusEvents: CampusEvent[];
  alertLogs: AlertDispatchLog[];
  placementDrives: PlacementDrive[];
  placementApplications: PlacementApplication[];
  alumni: AlumniRecord[];
  grievances: Grievance[];
  auditLogs: AuditLog[];
}
