import {
  AdmissionApplication,
  AlertDispatchLog,
  AlumniRecord,
  AmcSchedule,
  AssignmentSubmission,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  BacklogRegistration,
  BusLog,
  CampusAsset,
  CampusEvent,
  CampusHoliday,
  CertificateType,
  Department,
  Employee,
  EmployeeLeave,
  EmploymentType,
  Enquiry,
  EnquiryStage,
  ErpState,
  ExamMark,
  ExamRecheckRequest,
  ExamSchedule,
  FacilityBooking,
  FeePayment,
  FeeRefund,
  FeeStructure,
  GateMaterialLog,
  GateVisitor,
  GovernanceCommittee,
  Grievance,
  HostelGatePass,
  HostelRollCall,
  HostelRoom,
  IssuedCertificate,
  LedgerExpense,
  LessonPlan,
  LibraryBook,
  MaterialIndent,
  NoDuesClearance,
  NoticeCircular,
  ObeCourseOutcome,
  OfficeMailRecord,
  OnlineQuestion,
  PaymentMode,
  PayrollRun,
  PlacementApplication,
  PlacementDrive,
  PurchaseOrder,
  RepairTicket,
  ScholarshipGrant,
  StaffAttendanceRecord,
  StaffGroup,
  StaffShift,
  StoreInventoryItem,
  Student,
  StudentFeeDue,
  StudentInternship,
  StudentLeave,
  StudentProject,
  Subject,
  TimetableSlot,
  TransportRoute,
  VendorRecord,
  WebsiteConfig,
  WingSubscription,
} from '../types/erp';
import {
  calculateGradeAndPoint,
  calculatePayrollNet,
  generateClashFreeTimetable,
} from '../utils/erpEngine';
import { DEFAULT_TIMETABLE_CONFIG } from '../utils/timetableSolver';
import { DEFAULT_EXAM_BOARD_HEADER, DEFAULT_EXAM_ROOMS } from '../utils/examCellSolver';
import { pickStaffPortraitKey, pickStudentPortraitKey } from '../utils/avatarResolver';

export const DEFAULT_WING_SUBSCRIPTIONS: WingSubscription[] = [
  {
    wingCode: 'WING_1',
    title: 'Admissions',
    shortTitle: 'Enquiries, Admissions, Students, Certificates',
    monthlyPriceInr: 4500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_2',
    title: 'Academics',
    shortTitle: 'Attendance, Timetable, Classes',
    monthlyPriceInr: 5500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_3',
    title: 'Exams',
    shortTitle: 'Hall Tickets, Seating, Marks, Transcripts',
    monthlyPriceInr: 6500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_4',
    title: 'Finance',
    shortTitle: 'Fees, Receipts, Refunds, Cashbook',
    monthlyPriceInr: 5000,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_5',
    title: 'Staff',
    shortTitle: 'Directory, Leaves, Payroll',
    monthlyPriceInr: 4000,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_6',
    title: 'Services',
    shortTitle: 'Library, Hostel, Transport, Inventory',
    monthlyPriceInr: 4500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_7',
    title: 'Placements',
    shortTitle: 'Notices, Placements, Alumni, Helpdesk',
    monthlyPriceInr: 3500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_8',
    title: 'Settings',
    shortTitle: 'Setup, Reports, Audit, Backup',
    monthlyPriceInr: 3000,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
];

// Deterministic PRNG (Mulberry32) so every reload produces the exact same 560-student college dataset
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FEMALE_FIRST_NAMES = [
  'Ananya', 'Divya', 'Meghana', 'Harshitha', 'Bhavana', 'Sneha', 'Kavya', 'Pooja',
  'Lakshmi', 'Keerthi', 'Sowmya', 'Niharika', 'Pravalika', 'Shravani', 'Swathi',
  'Manasa', 'Sindhuja', 'Vaishnavi', 'Spandana', 'Ramya', 'Siri', 'Jahnavi',
  'Chaitanya', 'Deepika', 'Aishwarya', 'Pavani', 'Revathi', 'Sushma', 'Archana',
  'Gayathri', 'Tejaswini', 'Mounika', 'Bhargavi', 'Bindu', 'Chandana', 'Indira',
  'Madhuri', 'Nandini', 'Sahithi', 'Triveni',
];

const MALE_FIRST_NAMES = [
  'Karthikeya', 'Rohan', 'Arjun', 'Nikhil', 'Sai Charan', 'Mohammed Faizan', 'Surya Teja',
  'Vikram', 'Aditya', 'Pranav', 'Siddharth', 'Vamsi Krishna', 'Harsha Vardhan', 'Naveen',
  'Pavan Kalyan', 'Mahesh', 'Suresh', 'Lokesh', 'Dinesh', 'Ravi Teja', 'Chandra Sekhar',
  'Gopi Krishna', 'Akhil', 'Tarun', 'Deepak', 'Kiran Kumar', 'Manoj', 'Sandeep',
  'Venkatesh', 'Abhinav', 'Bharath', 'Devaraj', 'Eshwar', 'Ganesh', 'Hemanth',
  'Jagadeesh', 'Kishore', 'Narasimha', 'Prashanth', 'Raghuveer',
];

const GUARDIAN_FIRST_NAMES = [
  'Srinivas', 'Subrahmanya', 'Murali', 'Pradeep', 'Narasimha', 'Gopalakrishnan',
  'Rajeshwar', 'Prakash', 'Venkata Ramana', 'Satyanarayana', 'Rama Rao', 'Sudhakar',
  'Ramesh', 'Surya Prakash', 'Madhusudhan', 'Nageswara Rao', 'Chandra Mohan',
  'Vishwanath', 'Bhaskar', 'Seshagiri', 'Padmanabham', 'Thirupathi', 'Balaji',
  'Koteswara Rao', 'Anjaneyulu', 'Sambasiva Rao',
];

const LAST_NAMES = [
  'Reddy', 'Sharma', 'Naidu', 'Chowdary', 'Goud', 'Nair', 'Deshmukh', 'Varma',
  'Rao', 'Kulkarni', 'Vemuri', 'Krishnan', 'Iyer', 'Patel', 'Shaik', 'Babu',
  'Prasad', 'Sastry', 'Chary', 'Yadav', 'Mandal', 'Verma', 'Joshi', 'Pillai',
  'Subramanian', 'Guptha', 'Murthy', 'Kotesh', 'Srinivasan', 'Raju',
];

const BLOOD_GROUPS = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-'];

function makePhone(rng: () => number, idx: number): string {
  const prefixes = ['98480', '98491', '97012', '94401', '99490', '98662', '90004', '91772', '88851'];
  const p = prefixes[idx % prefixes.length];
  const tail = String(10000 + Math.floor(rng() * 89999));
  return `+91 ${p} ${tail}`;
}

export function createInitialSeedState(): ErpState {
  const rng = createSeededRng(20261224);

  // 1. DEPARTMENTS (5 full engineering / polytechnic departments)
  const departments: Department[] = [
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', hodName: 'Dr. Ramesh Babu', intake: 140 },
    { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication', hodName: 'Prof. Lakshmi Narayana', intake: 130 },
    { id: 'dept-mech', code: 'MECH', name: 'Mechanical Engineering', hodName: 'Dr. Suresh Kumar', intake: 110 },
    { id: 'dept-civil', code: 'CIVIL', name: 'Civil Engineering', hodName: 'Prof. Padmavathi Devi', intake: 95 },
    { id: 'dept-eee', code: 'EEE', name: 'Electrical & Electronics', hodName: 'Dr. Venkataramana Murthy', intake: 85 },
  ];

  // 2. EMPLOYEES (68 unique campus staff across all 9 Staff Groups and every ERP role)
  const employees: Employee[] = [
    // CSE Faculty (preserved IDs emp-1..emp-7)
    { id: 'emp-1', employeeCode: 'FAC-CSE-01', fullName: 'Dr. Ramesh Babu', departmentId: 'dept-cse', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Professor (HOD)', joiningDate: '2016-06-15', qualification: 'Ph.D. (CSE), IIT Madras', email: 'ramesh.hod@svpei.edu.in', phone: '+91 98480 90011', basicSalary: 68000, da: 20400, hra: 13600, pf: 1800, pt: 200, tds: 6500, fdpCount: 14, photoUrl: pickStaffPortraitKey('Dr. Ramesh Babu', 'Professor (HOD)', 'Teaching'), isActive: true },
    { id: 'emp-2', employeeCode: 'FAC-CSE-02', fullName: 'Prof. Swathi Krishnan', departmentId: 'dept-cse', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Associate Professor', joiningDate: '2019-07-01', qualification: 'M.Tech (CSE), NIT Warangal', email: 'swathi.k@svpei.edu.in', phone: '+91 98480 90012', basicSalary: 52000, da: 15600, hra: 10400, pf: 1800, pt: 200, tds: 3200, fdpCount: 9, photoUrl: pickStaffPortraitKey('Prof. Swathi Krishnan', 'Associate Professor', 'Teaching'), isActive: true },
    { id: 'emp-3', employeeCode: 'FAC-CSE-03', fullName: 'Sri Praveen Kumar', departmentId: 'dept-cse', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Assistant Professor', joiningDate: '2022-08-10', qualification: 'M.Tech (Networks)', email: 'praveen.k@svpei.edu.in', phone: '+91 98480 90013', basicSalary: 42000, da: 12600, hra: 8400, pf: 1800, pt: 200, tds: 1500, fdpCount: 5, photoUrl: pickStaffPortraitKey('Sri Praveen Kumar', 'Assistant Professor', 'Teaching'), isActive: true },
    // ECE HOD (emp-4), MECH HOD (emp-5), CIVIL HOD (emp-6), EEE HOD (emp-7)
    { id: 'emp-4', employeeCode: 'FAC-ECE-01', fullName: 'Prof. Lakshmi Narayana', departmentId: 'dept-ece', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Professor (HOD)', joiningDate: '2015-06-01', qualification: 'Ph.D. (VLSI), SVU', email: 'lakshmi.ece@svpei.edu.in', phone: '+91 98480 90014', basicSalary: 66000, da: 19800, hra: 13200, pf: 1800, pt: 200, tds: 6100, fdpCount: 16, photoUrl: pickStaffPortraitKey('Prof. Lakshmi Narayana', 'Professor (HOD)', 'Teaching'), isActive: true },
    { id: 'emp-5', employeeCode: 'FAC-MECH-01', fullName: 'Dr. Suresh Kumar', departmentId: 'dept-mech', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Professor (HOD)', joiningDate: '2017-01-12', qualification: 'Ph.D. (Thermal Engg)', email: 'suresh.mech@svpei.edu.in', phone: '+91 98480 90015', basicSalary: 64000, da: 19200, hra: 12800, pf: 1800, pt: 200, tds: 5800, fdpCount: 11, photoUrl: pickStaffPortraitKey('Dr. Suresh Kumar', 'Professor (HOD)', 'Teaching'), isActive: true },
    { id: 'emp-6', employeeCode: 'FAC-CIV-01', fullName: 'Prof. Padmavathi Devi', departmentId: 'dept-civil', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Professor (HOD)', joiningDate: '2016-07-04', qualification: 'Ph.D. (Structural Engg)', email: 'padmavathi.civil@svpei.edu.in', phone: '+91 98480 90016', basicSalary: 65000, da: 19500, hra: 13000, pf: 1800, pt: 200, tds: 5900, fdpCount: 13, photoUrl: pickStaffPortraitKey('Prof. Padmavathi Devi', 'Professor (HOD)', 'Teaching'), isActive: true },
    { id: 'emp-7', employeeCode: 'FAC-EEE-01', fullName: 'Dr. Venkataramana Murthy', departmentId: 'dept-eee', staffGroup: 'Teaching', employmentType: 'Permanent', designation: 'Professor (HOD)', joiningDate: '2015-08-20', qualification: 'Ph.D. (Power Systems)', email: 'venkat.eee@svpei.edu.in', phone: '+91 98480 90017', basicSalary: 66000, da: 19800, hra: 13200, pf: 1800, pt: 200, tds: 6100, fdpCount: 15, photoUrl: pickStaffPortraitKey('Dr. Venkataramana Murthy', 'Professor (HOD)', 'Teaching'), isActive: true },
  ];

  const extraStaffSpecs: Array<{
    code: string;
    name: string;
    deptId: string;
    group: StaffGroup;
    employment?: EmploymentType;
    role: string;
    qual: string;
    basic: number;
    join: string;
  }> = [
    // CSE remaining (5) -> emp-8..emp-12
    { code: 'FAC-CSE-04', name: 'Dr. Madhavi Latha', deptId: 'dept-cse', group: 'Teaching', role: 'Associate Professor', qual: 'Ph.D. (AI ML), JNTUA', basic: 54000, join: '2018-06-12' },
    { code: 'FAC-CSE-05', name: 'Sri Kiranmai Reddy', deptId: 'dept-cse', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Software Engg)', basic: 41000, join: '2021-07-19' },
    { code: 'FAC-CSE-06', name: 'Smt. Deepthi Sastry', deptId: 'dept-cse', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Data Science)', basic: 40000, join: '2023-06-05' },
    { code: 'FAC-CSE-07', name: 'Sri Naveen Varma', deptId: 'dept-cse', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Cyber Security)', basic: 39000, join: '2023-08-14' },
    { code: 'LAB-CSE-08', name: 'Sri Balaji Goud', deptId: 'dept-cse', group: 'Labs', role: 'Lab Technician', qual: 'B.Tech (CSE)', basic: 26000, join: '2019-09-01' },
    // ECE remaining (6) -> emp-13..emp-18
    { code: 'FAC-ECE-02', name: 'Dr. Srinivasa Rao K', deptId: 'dept-ece', group: 'Teaching', role: 'Associate Professor', qual: 'Ph.D. (Embedded Systems)', basic: 53000, join: '2018-07-02' },
    { code: 'FAC-ECE-03', name: 'Smt. Anitha Chowdary', deptId: 'dept-ece', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Signal Processing)', basic: 42000, join: '2020-08-18' },
    { code: 'FAC-ECE-04', name: 'Sri Rajeshwar Naidu', deptId: 'dept-ece', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (RF Microwave)', basic: 41000, join: '2021-06-22' },
    { code: 'FAC-ECE-05', name: 'Smt. Keerthana Iyer', deptId: 'dept-ece', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (VLSI)', basic: 39000, join: '2022-07-11' },
    { code: 'FAC-ECE-06', name: 'Sri Chandrasekhar P', deptId: 'dept-ece', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Digital Comm)', basic: 38000, join: '2023-06-15' },
    { code: 'LAB-ECE-07', name: 'Sri Mahesh Babu T', deptId: 'dept-ece', group: 'Labs', role: 'Lab Instructor', qual: 'Diploma (ECE)', basic: 24500, join: '2018-11-05' },
    // MECH remaining (6) -> emp-19..emp-24
    { code: 'FAC-MECH-02', name: 'Prof. Venugopal Reddy', deptId: 'dept-mech', group: 'Teaching', role: 'Associate Professor', qual: 'M.Tech (CAD/CAM), IIT-B', basic: 51000, join: '2018-06-18' },
    { code: 'FAC-MECH-03', name: 'Sri Subramanyam Chary', deptId: 'dept-mech', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Manufacturing)', basic: 41000, join: '2020-07-06' },
    { code: 'FAC-MECH-04', name: 'Sri Harinath Sharma', deptId: 'dept-mech', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Robotics)', basic: 40000, join: '2021-09-01' },
    { code: 'FAC-MECH-05', name: 'Smt. Lavanya Devi', deptId: 'dept-mech', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Machine Design)', basic: 39000, join: '2022-08-03' },
    { code: 'LAB-MECH-06', name: 'Sri Tirupathi Rao', deptId: 'dept-mech', group: 'Labs', role: 'Workshop Instructor', qual: 'B.Tech (MECH)', basic: 29000, join: '2017-04-10' },
    { code: 'LAB-MECH-07', name: 'Sri Gopal Krishna M', deptId: 'dept-mech', group: 'Labs', role: 'Lab Instructor', qual: 'Diploma (MECH)', basic: 24000, join: '2020-02-14' },
    // CIVIL remaining (5) -> emp-25..emp-29
    { code: 'FAC-CIV-02', name: 'Dr. Bhaskar Reddy', deptId: 'dept-civil', group: 'Teaching', role: 'Associate Professor', qual: 'Ph.D. (Geotechnical)', basic: 52000, join: '2019-06-10' },
    { code: 'FAC-CIV-03', name: 'Sri Sudhakar Varma', deptId: 'dept-civil', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Transportation)', basic: 41000, join: '2021-07-01' },
    { code: 'FAC-CIV-04', name: 'Smt. Vasundhara Nair', deptId: 'dept-civil', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Environmental)', basic: 39500, join: '2022-06-20' },
    { code: 'FAC-CIV-05', name: 'Sri Raghavendra Joshi', deptId: 'dept-civil', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Hydraulics)', basic: 38500, join: '2023-07-12' },
    { code: 'LAB-CIV-06', name: 'Sri Anjaneyulu K', deptId: 'dept-civil', group: 'Labs', role: 'Lab Technician', qual: 'Diploma (CIVIL)', basic: 24000, join: '2019-08-15' },
    // EEE remaining (5) -> emp-30..emp-34
    { code: 'FAC-EEE-02', name: 'Prof. Nageswara Rao', deptId: 'dept-eee', group: 'Teaching', role: 'Associate Professor', qual: 'M.Tech (Power Electronics)', basic: 51000, join: '2018-07-16' },
    { code: 'FAC-EEE-03', name: 'Smt. Sailaja Kulkarni', deptId: 'dept-eee', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Control Systems)', basic: 41500, join: '2020-06-25' },
    { code: 'FAC-EEE-04', name: 'Sri Kishore Kumar P', deptId: 'dept-eee', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (Renewable Energy)', basic: 40000, join: '2022-07-04' },
    { code: 'FAC-EEE-05', name: 'Sri Manohar Sastry', deptId: 'dept-eee', group: 'Teaching', role: 'Assistant Professor', qual: 'M.Tech (High Voltage)', basic: 38500, join: '2023-06-19' },
    { code: 'LAB-EEE-06', name: 'Sri Venkateswarlu N', deptId: 'dept-eee', group: 'Labs', role: 'Lab Technician', qual: 'Diploma (EEE)', basic: 24500, join: '2019-10-08' },
    // Office, Library, Hostel (8) -> preserved IDs emp-35..emp-42
    { code: 'ADM-OFF-01', name: 'Sri K. Narayana Swamy', deptId: 'dept-cse', group: 'Office', role: 'Office Superintendent', qual: 'MBA (Operations)', basic: 48000, join: '2016-05-01' },
    { code: 'ACC-FIN-01', name: 'Smt. Hemalatha Rao', deptId: 'dept-cse', group: 'Office', role: 'Accountant', qual: 'M.Com, CA (Inter)', basic: 46000, join: '2017-04-01' },
    { code: 'ACC-FIN-02', name: 'Sri Prasad Babu V', deptId: 'dept-ece', group: 'Office', role: 'Cashier', qual: 'B.Com (Computers)', basic: 28000, join: '2019-06-15' },
    { code: 'LIB-CEN-01', name: 'Dr. Saraswathi Devi', deptId: 'dept-cse', group: 'Library', role: 'Librarian', qual: 'Ph.D. (Library Science)', basic: 44000, join: '2016-08-01' },
    { code: 'TPO-PLC-01', name: 'Sri Vikramaditya Sen', deptId: 'dept-cse', group: 'Office', role: 'Placement Officer', qual: 'MBA (HR)', basic: 50000, join: '2018-09-10' },
    { code: 'ADM-COU-01', name: 'Smt. Kavitha Rao', deptId: 'dept-ece', group: 'Office', role: 'Senior Clerk', qual: 'MBA (Marketing)', basic: 32000, join: '2020-05-12' },
    { code: 'HST-WRD-01', name: 'Smt. Sujatha Reddy', deptId: 'dept-civil', group: 'Hostel', role: 'Warden', qual: 'M.A. (Sociology)', basic: 27000, join: '2018-07-01' },
    { code: 'HST-WRD-02', name: 'Sri Raghuveer Singh', deptId: 'dept-mech', group: 'Hostel', role: 'Warden', qual: 'B.Sc., Retd. Subedar', basic: 27500, join: '2017-10-01' },
    // Campus Staff across Office, Labs, Library, Hostel, Transport, Security, Maintenance, Housekeeping (emp-43..emp-58)
    { code: 'OFF-AST-01', name: 'Sri M. Venkataiah', deptId: '', group: 'Office', role: 'Office Assistant', qual: 'Intermediate', basic: 16500, join: '2018-04-10' },
    { code: 'OFF-REC-01', name: 'Smt. Padma Priya', deptId: '', group: 'Office', role: 'Receptionist', qual: 'B.Com', basic: 19500, join: '2021-06-14' },
    { code: 'LAB-AST-01', name: 'Sri S. Srinivasulu', deptId: 'dept-cse', group: 'Labs', role: 'Lab Assistant', qual: 'ITI (Electronics)', basic: 18000, join: '2020-07-01' },
    { code: 'LIB-AST-01', name: 'Sri K. Ravi Kumar', deptId: '', group: 'Library', role: 'Library Assistant', qual: 'B.Lib.Sc', basic: 19000, join: '2019-08-12' },
    { code: 'HST-COK-01', name: 'Sri G. Subba Rao', deptId: '', group: 'Hostel', employment: 'Contract', role: 'Cook', qual: 'Hotel Catering Cert.', basic: 18500, join: '2019-06-01' },
    { code: 'HST-DIN-01', name: 'Smt. B. Nagalakshmi', deptId: '', group: 'Hostel', employment: 'Contract', role: 'Dining Staff', qual: '10th Pass', basic: 14500, join: '2021-07-05' },
    { code: 'HST-NRS-01', name: 'Smt. K. Mary Grace', deptId: '', group: 'Hostel', role: 'Nurse', qual: 'GNM Nursing', basic: 24000, join: '2020-09-01' },
    { code: 'TRN-DRV-01', name: 'Sri P. Ramana Reddy', deptId: '', group: 'Transport', role: 'Driver', qual: 'Heavy Vehicle License', basic: 21000, join: '2017-07-15' },
    { code: 'TRN-ATT-01', name: 'Sri D. Murali', deptId: '', group: 'Transport', employment: 'Contract', role: 'Bus Attendant', qual: '10th Pass', basic: 14000, join: '2022-06-10' },
    { code: 'TRN-MEC-01', name: 'Sri A. Mastan Vali', deptId: '', group: 'Transport', role: 'Mechanic', qual: 'ITI (Diesel Mechanic)', basic: 20000, join: '2018-11-01' },
    { code: 'SEC-SUP-01', name: 'Sri N. Jayaram Naidu', deptId: '', group: 'Security', role: 'Security Supervisor', qual: 'Ex-Serviceman', basic: 22500, join: '2017-05-20' },
    { code: 'SEC-GRD-01', name: 'Sri V. Peddaiah', deptId: '', group: 'Security', employment: 'Outsourced', role: 'Security Guard', qual: '10th Pass', basic: 15500, join: '2021-03-01' },
    { code: 'MNT-ELC-01', name: 'Sri T. Shankarachari', deptId: '', group: 'Maintenance', role: 'Electrician', qual: 'ITI (Electrical)', basic: 20500, join: '2018-08-05' },
    { code: 'MNT-PLM-01', name: 'Sri R. Narasimha', deptId: '', group: 'Maintenance', role: 'Plumber', qual: 'ITI (Plumbing)', basic: 18500, join: '2019-10-12' },
    { code: 'HSK-STF-01', name: 'Smt. K. Parvathamma', deptId: '', group: 'Housekeeping', employment: 'Outsourced', role: 'Housekeeping Staff', qual: 'Campus Trained', basic: 14000, join: '2020-02-01' },
    { code: 'HSK-SAN-01', name: 'Sri M. Eswaraiah', deptId: '', group: 'Housekeeping', employment: 'Outsourced', role: 'Sanitation Staff', qual: 'Campus Trained', basic: 14000, join: '2020-02-01' },
    { code: 'HSK-GRD-01', name: 'Sri Y. Chinnappa', deptId: '', group: 'Housekeeping', role: 'Gardener', qual: 'Horticulture Trained', basic: 15000, join: '2019-06-18' },
    // Dedicated Leadership, Governance, Exam, Admissions, HR, Stores, IT & Sports roles (emp-59..emp-68)
    { code: 'ADM-PRN-01', name: 'Dr. S. Venkateswara Rao', deptId: '', group: 'Office', role: 'Principal', qual: 'Ph.D. (Engineering), IIT Kharagpur', basic: 95000, join: '2014-06-01' },
    { code: 'SYS-ADM-01', name: 'Sri Harsha Chaitanya K', deptId: '', group: 'Office', role: 'System Administrator', qual: 'M.Tech (IT Systems)', basic: 58000, join: '2019-04-15' },
    { code: 'EXM-CTL-01', name: 'Prof. K. Srinivasulu', deptId: '', group: 'Office', role: 'Controller of Examinations', qual: 'Ph.D. (Applied Math)', basic: 64000, join: '2016-07-01' },
    { code: 'ADM-OFC-01', name: 'Smt. M. Deepika Rani', deptId: '', group: 'Office', role: 'Admissions Officer', qual: 'MBA (Education Mgmt)', basic: 41000, join: '2019-08-05' },
    { code: 'ADM-CNS-01', name: 'Sri Venkat Prasad G', deptId: '', group: 'Office', role: 'Admissions Counselor', qual: 'MBA (Operations)', basic: 34000, join: '2021-05-10' },
    { code: 'HRD-MGR-01', name: 'Smt. P. Sujatha Kumari', deptId: '', group: 'Office', role: 'HR & Payroll Manager', qual: 'MBA (HR), SHRM-CP', basic: 49000, join: '2017-09-01' },
    { code: 'STR-OFC-01', name: 'Sri D. Srinivasa Murthy', deptId: '', group: 'Office', role: 'Central Stores Officer', qual: 'M.Com, PGDMM', basic: 38000, join: '2018-03-12' },
    { code: 'MNT-ITN-01', name: 'Sri R. Rajasekhar', deptId: '', group: 'Maintenance', role: 'IT & Network Engineer', qual: 'B.Tech (ECE), CCNA', basic: 35000, join: '2020-01-18' },
    { code: 'EVT-NSS-01', name: 'Smt. R. Annapurna', deptId: 'dept-civil', group: 'Teaching', role: 'NSS Program Officer', qual: 'M.Tech (Environmental)', basic: 43000, join: '2019-07-22' },
    { code: 'SPT-DIR-01', name: 'Sri K. Pratap Varma', deptId: '', group: 'Office', role: 'Physical Education Director', qual: 'M.P.Ed (Sports Science)', basic: 39000, join: '2018-06-14' },
  ];

  extraStaffSpecs.forEach((spec, idx) => {
    const id = `emp-${8 + idx}`;
    const da = Math.round(spec.basic * 0.3);
    const hra = Math.round(spec.basic * 0.2);
    const tds = spec.basic >= 50000 ? 3100 : spec.basic >= 40000 ? 1400 : 0;
    employees.push({
      id,
      employeeCode: spec.code,
      fullName: spec.name,
      departmentId: spec.deptId,
      staffGroup: spec.group,
      employmentType: spec.employment ?? 'Permanent',
      designation: spec.role,
      joiningDate: spec.join,
      qualification: spec.qual,
      email: `${spec.code.toLowerCase()}@svpei.edu.in`,
      phone: makePhone(rng, 40 + idx),
      basicSalary: spec.basic,
      da,
      hra,
      pf: spec.basic >= 15000 ? 1800 : 1200,
      pt: spec.basic >= 20000 ? 200 : 150,
      tds,
      fdpCount: spec.group === 'Teaching' ? 3 + Math.floor(rng() * 10) : 0,
      photoUrl: pickStaffPortraitKey(spec.name, spec.role, spec.group),
      isActive: true,
    });
  });

  // 3. SUBJECTS (20 subjects — 4 per department: 3 theory + 1 lab for Sem 5)
  const subjects: Subject[] = [
    // CSE
    { id: 'sub-cs501', departmentId: 'dept-cse', code: 'CS501', name: 'Database Management Systems', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-1', syllabusProgressPct: 84 },
    { id: 'sub-cs502', departmentId: 'dept-cse', code: 'CS502', name: 'Operating Systems', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-2', syllabusProgressPct: 78 },
    { id: 'sub-cs503', departmentId: 'dept-cse', code: 'CS503', name: 'Computer Networks', semester: 5, subjectType: 'THEORY', credits: 3, facultyId: 'emp-3', syllabusProgressPct: 72 },
    { id: 'sub-cs504l', departmentId: 'dept-cse', code: 'CS504L', name: 'DBMS & SQL Virtual Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-8', syllabusProgressPct: 90 },
    // ECE
    { id: 'sub-ec501', departmentId: 'dept-ece', code: 'EC501', name: 'VLSI Design & CMOS Logic', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-4', syllabusProgressPct: 80 },
    { id: 'sub-ec502', departmentId: 'dept-ece', code: 'EC502', name: 'Digital Signal Processing', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-13', syllabusProgressPct: 76 },
    { id: 'sub-ec503', departmentId: 'dept-ece', code: 'EC503', name: 'Microcontrollers & IoT', semester: 5, subjectType: 'THEORY', credits: 3, facultyId: 'emp-14', syllabusProgressPct: 82 },
    { id: 'sub-ec504l', departmentId: 'dept-ece', code: 'EC504L', name: 'VLSI & Embedded Systems Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-15', syllabusProgressPct: 88 },
    // MECH
    { id: 'sub-me501', departmentId: 'dept-mech', code: 'ME501', name: 'Applied Thermodynamics', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-5', syllabusProgressPct: 68 },
    { id: 'sub-me502', departmentId: 'dept-mech', code: 'ME502', name: 'Machine Design & Dynamics', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-19', syllabusProgressPct: 74 },
    { id: 'sub-me503', departmentId: 'dept-mech', code: 'ME503', name: 'CAD/CAM & CNC Automation', semester: 5, subjectType: 'THEORY', credits: 3, facultyId: 'emp-20', syllabusProgressPct: 79 },
    { id: 'sub-me504l', departmentId: 'dept-mech', code: 'ME504L', name: 'Thermal & CNC Metrology Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-21', syllabusProgressPct: 85 },
    // CIVIL
    { id: 'sub-ce501', departmentId: 'dept-civil', code: 'CE501', name: 'Reinforced Concrete Structures', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-6', syllabusProgressPct: 81 },
    { id: 'sub-ce502', departmentId: 'dept-civil', code: 'CE502', name: 'Geotechnical Engineering', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-25', syllabusProgressPct: 75 },
    { id: 'sub-ce503', departmentId: 'dept-civil', code: 'CE503', name: 'Highway & Traffic Engineering', semester: 5, subjectType: 'THEORY', credits: 3, facultyId: 'emp-26', syllabusProgressPct: 70 },
    { id: 'sub-ce504l', departmentId: 'dept-civil', code: 'CE504L', name: 'Concrete & Soil Testing Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-27', syllabusProgressPct: 86 },
    // EEE
    { id: 'sub-ee501', departmentId: 'dept-eee', code: 'EE501', name: 'Power Systems Analysis', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-7', syllabusProgressPct: 83 },
    { id: 'sub-ee502', departmentId: 'dept-eee', code: 'EE502', name: 'Power Electronics & Drives', semester: 5, subjectType: 'THEORY', credits: 4, facultyId: 'emp-30', syllabusProgressPct: 77 },
    { id: 'sub-ee503', departmentId: 'dept-eee', code: 'EE503', name: 'Control Systems Engineering', semester: 5, subjectType: 'THEORY', credits: 3, facultyId: 'emp-31', syllabusProgressPct: 73 },
    { id: 'sub-ee504l', departmentId: 'dept-eee', code: 'EE504L', name: 'Power Electronics & Simulation Lab', semester: 5, subjectType: 'LAB', credits: 2, facultyId: 'emp-32', syllabusProgressPct: 89 },
  ];

  // Clash-free weekly timetables for all 5 departments (150 slots total)
  const timetableSlots: TimetableSlot[] = [];
  for (const dept of departments) {
    const deptSlots = generateClashFreeTimetable(subjects, dept.id, 5, 'A', timetableSlots);
    timetableSlots.push(...deptSlots);
  }

  // 4. STUDENTS (560 enrolled students across 5 departments & semesters 1, 3, 5, 6)
  // First 6 students preserve exact showcase personas for instant testing of every cross-wing rule!
  const students: Student[] = [
    { id: 'stu-1', pinOrRollNo: '24CSE001', apaarId: 'APAAR-8821-4012', abcId: 'ABC-901-223-411', fullName: 'Ananya Reddy', dob: '2006-04-12', gender: 'Female', bloodGroup: 'O+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Srinivas Reddy', guardianPhone: '+91 98480 11223', email: 'ananya.reddy@svpei.edu.in', cgpa: 8.94, backlogs: 0, mentorEmployeeId: 'emp-1', photoUrl: pickStudentPortraitKey('Female', 'Ananya Reddy'), status: 'ACTIVE' },
    { id: 'stu-2', pinOrRollNo: '24CSE002', apaarId: 'APAAR-8821-4019', abcId: 'ABC-901-223-419', fullName: 'Karthikeya Sharma', dob: '2006-07-09', gender: 'Male', bloodGroup: 'B+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Subrahmanya Sharma', guardianPhone: '+91 98482 33410', email: 'karthikeya.s@svpei.edu.in', cgpa: 8.12, backlogs: 0, mentorEmployeeId: 'emp-2', photoUrl: pickStudentPortraitKey('Male', 'Karthikeya Sharma'), status: 'ACTIVE' },
    { id: 'stu-3', pinOrRollNo: '24CSE003', apaarId: 'APAAR-8821-4027', abcId: 'ABC-901-223-427', fullName: 'Divya Sree M', dob: '2006-11-02', gender: 'Female', bloodGroup: 'A+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Murali Krishna', guardianPhone: '+91 99490 55821', email: 'divyasree.m@svpei.edu.in', cgpa: 7.45, backlogs: 1, mentorEmployeeId: 'emp-3', photoUrl: pickStudentPortraitKey('Female', 'Divya Sree M'), status: 'ACTIVE' },
    { id: 'stu-4', pinOrRollNo: '24ECE001', apaarId: 'APAAR-8821-4104', abcId: 'ABC-901-223-504', fullName: 'Rohan Deshmukh', dob: '2006-02-18', gender: 'Male', bloodGroup: 'AB+', departmentId: 'dept-ece', semester: 5, section: 'A', guardianName: 'Pradeep Deshmukh', guardianPhone: '+91 94408 99123', email: 'rohan.d@svpei.edu.in', cgpa: 8.65, backlogs: 0, mentorEmployeeId: 'emp-4', photoUrl: pickStudentPortraitKey('Male', 'Rohan Deshmukh'), status: 'ACTIVE' },
    { id: 'stu-5', pinOrRollNo: '24ECE002', apaarId: 'APAAR-8821-4110', abcId: 'ABC-901-223-510', fullName: 'Meghana Goud', dob: '2006-09-25', gender: 'Female', bloodGroup: 'O-', departmentId: 'dept-ece', semester: 5, section: 'A', guardianName: 'Narasimha Goud', guardianPhone: '+91 98495 66201', email: 'meghana.g@svpei.edu.in', cgpa: 9.18, backlogs: 0, mentorEmployeeId: 'emp-13', photoUrl: pickStudentPortraitKey('Female', 'Meghana Goud'), status: 'ACTIVE' },
    { id: 'stu-6', pinOrRollNo: '24MECH001', apaarId: 'APAAR-8821-4208', abcId: 'ABC-901-223-608', fullName: 'Arjun Nair', dob: '2006-01-30', gender: 'Male', bloodGroup: 'B-', departmentId: 'dept-mech', semester: 5, section: 'A', guardianName: 'Gopalakrishnan Nair', guardianPhone: '+91 98481 74209', email: 'arjun.nair@svpei.edu.in', cgpa: 7.82, backlogs: 0, mentorEmployeeId: 'emp-5', photoUrl: pickStudentPortraitKey('Male', 'Arjun Nair'), status: 'ACTIVE' },
  ];

  const usedStudentNames = new Set<string>(students.map((s) => s.fullName.toLowerCase()));
  const deptMentors = new Map<string, string[]>();
  for (const dept of departments) {
    const mentors = employees
      .filter((e) => e.departmentId === dept.id && e.staffGroup === 'Teaching')
      .map((e) => e.id);
    deptMentors.set(dept.id, mentors.length > 0 ? mentors : ['emp-1']);
  }

  const deptQuotas: Array<{ deptId: string; code: string; total: number; existing: number }> = [
    { deptId: 'dept-cse', code: 'CSE', total: 140, existing: 3 },
    { deptId: 'dept-ece', code: 'ECE', total: 130, existing: 2 },
    { deptId: 'dept-mech', code: 'MECH', total: 110, existing: 1 },
    { deptId: 'dept-civil', code: 'CIVIL', total: 95, existing: 0 },
    { deptId: 'dept-eee', code: 'EEE', total: 85, existing: 0 },
  ];

  // Semester distribution: Sem 1 (30%), Sem 3 (28%), Sem 5 (30%), Sem 6 (12% - graduating batch for rollover!)
  let globalSeq = 7;
  for (const dq of deptQuotas) {
    const remaining = dq.total - dq.existing;
    const mentors = deptMentors.get(dq.deptId) ?? ['emp-1'];
    for (let i = 0; i < remaining; i++) {
      const deptSeq = dq.existing + i + 1;
      const ratio = i / remaining;
      const semester = ratio < 0.30 ? 5 : ratio < 0.58 ? 3 : ratio < 0.88 ? 1 : 6;
      const yearPrefix = semester === 1 ? '26' : semester === 3 ? '25' : semester === 5 ? '24' : '23';
      const section = deptSeq % 2 === 1 ? 'A' : 'B';
      const isFemale = rng() < 0.44;
      const firstPool = isFemale ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES;
      let fnIdx = Math.floor(rng() * firstPool.length);
      let lnIdx = Math.floor(rng() * LAST_NAMES.length);
      let fullName = `${firstPool[fnIdx]} ${LAST_NAMES[lnIdx]}`;
      let attempts = 0;
      while (usedStudentNames.has(fullName.toLowerCase()) && attempts < 200) {
        fnIdx = (fnIdx + 1) % firstPool.length;
        if (fnIdx === 0) lnIdx = (lnIdx + 1) % LAST_NAMES.length;
        fullName = `${firstPool[fnIdx]} ${LAST_NAMES[lnIdx]}`;
        attempts++;
      }
      if (usedStudentNames.has(fullName.toLowerCase())) {
        const middleInitial = String.fromCharCode(65 + (globalSeq % 26));
        fullName = `${firstPool[fnIdx]} ${middleInitial}. ${LAST_NAMES[lnIdx]}`;
      }
      usedStudentNames.add(fullName.toLowerCase());

      const lastName = LAST_NAMES[lnIdx];
      const guardianFirst = GUARDIAN_FIRST_NAMES[Math.floor(rng() * GUARDIAN_FIRST_NAMES.length)];
      const rollNo = `${yearPrefix}${dq.code}${String(deptSeq).padStart(3, '0')}`;
      const birthYear = semester === 1 ? 2008 : semester === 3 ? 2007 : semester === 5 ? 2006 : 2005;
      const birthMonth = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
      const birthDay = String(1 + Math.floor(rng() * 28)).padStart(2, '0');
      const cgpaRaw = 6.1 + rng() * 3.55;
      const cgpa = Math.round(cgpaRaw * 100) / 100;
      const backlogs = cgpa < 6.7 ? (rng() < 0.5 ? 2 : 1) : cgpa < 7.3 && rng() < 0.25 ? 1 : 0;
      const status: Student['status'] = globalSeq % 70 === 0 ? 'DETAINED' : 'ACTIVE';
      const gender: Student['gender'] = isFemale ? 'Female' : 'Male';

      students.push({
        id: `stu-${globalSeq}`,
        pinOrRollNo: rollNo,
        apaarId: `APAAR-88${yearPrefix}-${String(4100 + globalSeq)}`,
        abcId: `ABC-901-${yearPrefix}0-${String(100 + globalSeq)}`,
        fullName,
        dob: `${birthYear}-${birthMonth}-${birthDay}`,
        gender,
        bloodGroup: BLOOD_GROUPS[globalSeq % BLOOD_GROUPS.length],
        departmentId: dq.deptId,
        semester,
        section,
        guardianName: `${guardianFirst} ${lastName}`,
        guardianPhone: makePhone(rng, globalSeq),
        email: `${rollNo.toLowerCase()}@svpei.edu.in`,
        cgpa,
        backlogs,
        mentorEmployeeId: mentors[i % mentors.length],
        photoUrl: pickStudentPortraitKey(gender, fullName),
        status,
      });
      globalSeq++;
    }
  }

  // 5. ATTENDANCE RECORDS (~2,830 compact records covering all 560 students; ~12% in <75% shortage)
  const attendanceRecords: AttendanceRecord[] = [];
  const deptPrimarySubject: Record<string, string> = {
    'dept-cse': 'sub-cs501',
    'dept-ece': 'sub-ec501',
    'dept-mech': 'sub-me501',
    'dept-civil': 'sub-ce501',
    'dept-eee': 'sub-ee501',
  };

  const showcasePatterns: Record<string, AttendanceStatus[]> = {
    'stu-1': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'ON_DUTY', 'ABSENT'], // 90%
    'stu-2': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'LATE', 'ABSENT', 'ABSENT'], // 80%
    'stu-3': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'ABSENT', 'ABSENT', 'ABSENT', 'ABSENT'], // 60%
    'stu-4': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'ABSENT'], // 90%
    'stu-5': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT'], // 100%
    'stu-6': ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'ABSENT', 'ABSENT'], // 80%
  };

  students.forEach((stu, idx) => {
    const subjId = deptPrimarySubject[stu.departmentId] ?? 'sub-cs501';
    const fixed = showcasePatterns[stu.id];
    if (fixed) {
      fixed.forEach((status, sIdx) => {
        attendanceRecords.push({
          id: `att-${stu.id}-${sIdx}`,
          studentId: stu.id,
          subjectId: subjId,
          attendanceDate: `2026-12-${String(10 + sIdx).padStart(2, '0')}`,
          periodNo: 1,
          status,
        });
      });
      return;
    }

    // 5 compact sessions per student across Dec 16–20 -> 5 * 554 = 2,770 records (+60 = 2,830 total, ~340 KB in Firestore)
    const r = rng();
    const statuses: AttendanceStatus[] =
      r < 0.12
        ? ['PRESENT', 'PRESENT', 'PRESENT', 'ABSENT', 'ABSENT'] // 60% shortage
        : r < 0.36
          ? ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'ABSENT'] // 80%
          : r < 0.45
            ? ['PRESENT', 'PRESENT', 'PRESENT', 'LATE', 'ON_DUTY'] // 100%
            : ['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'PRESENT']; // 100%

    for (let sIdx = 0; sIdx < statuses.length; sIdx++) {
      attendanceRecords.push({
        id: `a${idx}_${sIdx}`,
        studentId: stu.id,
        subjectId: subjId,
        attendanceDate: `2026-12-${String(16 + sIdx).padStart(2, '0')}`,
        periodNo: 1,
        status: statuses[sIdx],
      });
    }
  });

  // 6. WING 1: 65 ENQUIRIES, 28 ADMISSIONS, 18 ISSUED CERTIFICATES
  const enquirySources: Enquiry['source'][] = ['Website', 'Walk-in', 'Counselor', 'Entrance Exam', 'Referral'];
  const enquiryStages: EnquiryStage[] = ['NEW', 'CONTACTED', 'CAMPUS_VISIT', 'QUALIFIED', 'ADMITTED', 'REJECTED'];
  const counselors = ['Smt. M. Deepika Rani', 'Sri Venkat Prasad G', 'Smt. Kavitha Rao'];
  const enquiries: Enquiry[] = [
    { id: 'enq-1', applicantName: 'Nikhil Varma', phone: '+91 98491 44512', email: 'nikhil.varma@example.in', departmentId: 'dept-cse', source: 'Website', stage: 'QUALIFIED', counselorName: 'Smt. M. Deepika Rani', nextFollowupDate: '2026-12-26', notes: 'POLYCET rank 1,840. Interested in CSE hostel seat.', createdAt: '2026-12-18' },
    { id: 'enq-2', applicantName: 'Harshitha Naidu', phone: '+91 97012 88321', email: 'harshitha.n@example.in', departmentId: 'dept-ece', source: 'Walk-in', stage: 'CAMPUS_VISIT', counselorName: 'Sri Venkat Prasad G', nextFollowupDate: '2026-12-27', notes: 'Visited VLSI lab with parents; requested fee reimbursement details.', createdAt: '2026-12-20' },
    { id: 'enq-3', applicantName: 'Mohammed Faizan', phone: '+91 90004 22198', email: 'faizan.m@example.in', departmentId: 'dept-mech', source: 'Entrance Exam', stage: 'CONTACTED', counselorName: 'Smt. Kavitha Rao', nextFollowupDate: '2026-12-28', notes: 'Awaiting SSC marks memo verification.', createdAt: '2026-12-21' },
    { id: 'enq-4', applicantName: 'Sai Charan Teja', phone: '+91 94401 77611', email: 'saicharan@example.in', departmentId: 'dept-cse', source: 'Referral', stage: 'NEW', counselorName: 'Sri Venkat Prasad G', nextFollowupDate: '2026-12-25', notes: 'Referred by 2024 alumni batch.', createdAt: '2026-12-23' },
  ];
  for (let i = 5; i <= 65; i++) {
    const isFemale = rng() < 0.45;
    const fn = isFemale ? FEMALE_FIRST_NAMES[i % FEMALE_FIRST_NAMES.length] : MALE_FIRST_NAMES[i % MALE_FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const dept = departments[i % departments.length];
    const stage = enquiryStages[i % enquiryStages.length];
    enquiries.push({
      id: `enq-${i}`,
      applicantName: `${fn} ${ln}`,
      phone: makePhone(rng, 700 + i),
      email: `${fn.toLowerCase().replace(/\s+/g, '')}.${ln.toLowerCase()}${i}@example.in`,
      departmentId: dept.id,
      source: enquirySources[i % enquirySources.length],
      stage,
      counselorName: counselors[i % counselors.length],
      nextFollowupDate: `2026-12-${String(25 + (i % 6)).padStart(2, '0')}`,
      notes: `AP EAPCET / POLYCET Rank ${(1200 + i * 195).toLocaleString('en-IN')}. Enquired about ${dept.code} lab & bus routes.`,
      createdAt: `2026-12-${String(1 + (i % 23)).padStart(2, '0')}`,
    });
  }

  const admStatuses: AdmissionApplication['status'][] = ['SUBMITTED', 'VERIFIED', 'ALLOTTED', 'ENROLLED'];
  const admissions: AdmissionApplication[] = [
    { id: 'adm-1', enquiryId: 'enq-1', applicationNo: 'APP-2026-0412', applicantName: 'Nikhil Varma', phone: '+91 98491 44512', email: 'nikhil.varma@example.in', dob: '2008-05-14', gender: 'Male', departmentId: 'dept-cse', guardianName: 'Rajeshwar Varma', guardianPhone: '+91 98491 44500', previousScorePct: 92.4, documents: ['SSC Marks Memo', 'Transfer Certificate', 'Aadhaar Copy', 'POLYCET Rank Card'], registrationFeePaid: true, status: 'ALLOTTED' },
    { id: 'adm-2', enquiryId: 'enq-2', applicationNo: 'APP-2026-0413', applicantName: 'Bhavana Chowdary', phone: '+91 98662 31094', email: 'bhavana.c@example.in', dob: '2008-08-22', gender: 'Female', departmentId: 'dept-ece', guardianName: 'Prakash Chowdary', guardianPhone: '+91 98662 31001', previousScorePct: 88.6, documents: ['SSC Marks Memo', 'Income Certificate', 'Aadhaar Copy'], registrationFeePaid: true, status: 'VERIFIED' },
  ];
  for (let i = 3; i <= 28; i++) {
    const isFemale = i % 2 === 0;
    const fn = isFemale ? FEMALE_FIRST_NAMES[(i + 7) % FEMALE_FIRST_NAMES.length] : MALE_FIRST_NAMES[(i + 9) % MALE_FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 5) % LAST_NAMES.length];
    const dept = departments[i % departments.length];
    admissions.push({
      id: `adm-${i}`,
      enquiryId: `enq-${i + 4}`,
      applicationNo: `APP-2026-${String(411 + i).padStart(4, '0')}`,
      applicantName: `${fn} ${ln}`,
      phone: makePhone(rng, 800 + i),
      email: `app${411 + i}@example.in`,
      dob: `2008-${String(1 + (i % 12)).padStart(2, '0')}-${String(5 + (i % 20)).padStart(2, '0')}`,
      gender: isFemale ? 'Female' : 'Male',
      departmentId: dept.id,
      guardianName: `${GUARDIAN_FIRST_NAMES[i % GUARDIAN_FIRST_NAMES.length]} ${ln}`,
      guardianPhone: makePhone(rng, 850 + i),
      previousScorePct: Math.round((74 + rng() * 23) * 10) / 10,
      documents: ['SSC Marks Memo', 'Transfer Certificate', 'Aadhaar Copy'],
      registrationFeePaid: i % 5 !== 0,
      status: admStatuses[i % admStatuses.length],
    });
  }

  const certTypes: CertificateType[] = ['BONAFIDE', 'STUDY', 'CONDUCT', 'TC', 'MIGRATION'];
  const certPurposes = [
    'State E-Pass Scholarship Renewal',
    'Education Loan Bank Verification',
    'Passport Application Proof',
    'APS RTC Student Bus Pass',
    'Higher Studies Application',
  ];
  const certificates: IssuedCertificate[] = [
    { id: 'cert-1', studentId: 'stu-1', certificateType: 'BONAFIDE', serialNo: 'SVPEI/BON/2026/0182', issuedDate: '2026-12-12', purpose: 'State E-Pass Scholarship Renewal' },
  ];
  for (let i = 2; i <= 18; i++) {
    const cType = certTypes[i % certTypes.length];
    certificates.push({
      id: `cert-${i}`,
      studentId: students[(i * 17) % students.length].id,
      certificateType: cType,
      serialNo: `SVPEI/${cType.slice(0, 3)}/2026/${String(182 + i).padStart(4, '0')}`,
      issuedDate: `2026-12-${String(1 + (i % 22)).padStart(2, '0')}`,
      purpose: certPurposes[i % certPurposes.length],
    });
  }

  // 7. WING 2: 12 ASSIGNMENTS
  const assignments: ErpState['assignments'] = [
    { id: 'asgn-1', subjectId: 'sub-cs501', title: 'Normalization to BCNF & Indexing Benchmark', description: 'Design a 3NF/BCNF schema for a railway reservation system and benchmark B-Tree vs Hash indexes.', virtualLabUrl: 'https://labs.classturn.edu/dbms-studio/bcnf-01', dueDate: '2026-12-30', maxMarks: 20, submissionsCount: 118, totalStudents: 140 },
    { id: 'asgn-2', subjectId: 'sub-cs502', title: 'CPU Scheduling Simulator (SJF & Round Robin)', description: 'Implement preemptive Round Robin and compare average turnaround time across 5 process traces.', virtualLabUrl: 'https://labs.classturn.edu/os-studio/scheduler', dueDate: '2027-01-04', maxMarks: 25, submissionsCount: 109, totalStudents: 140 },
    { id: 'asgn-3', subjectId: 'sub-cs503', title: 'Subnetting & Wireshark TCP Handshake Analysis', description: 'Capture and annotate 3-way handshake and congestion window growth using Wireshark.', virtualLabUrl: 'https://labs.classturn.edu/net-lab/tcp', dueDate: '2027-01-06', maxMarks: 20, submissionsCount: 124, totalStudents: 140 },
    { id: 'asgn-4', subjectId: 'sub-ec501', title: 'CMOS Inverter Stick Diagram & SPICE Delay Sweep', description: 'Simulate 45nm CMOS inverter rise/fall delay across load capacitances.', virtualLabUrl: 'https://labs.classturn.edu/vlsi/cmos', dueDate: '2026-12-31', maxMarks: 25, submissionsCount: 108, totalStudents: 130 },
    { id: 'asgn-5', subjectId: 'sub-ec502', title: 'FIR Low-Pass Filter Design in MATLAB / Octave', description: 'Compare Hamming vs Kaiser window frequency responses for 48 kHz audio sampling.', virtualLabUrl: 'https://labs.classturn.edu/dsp/fir-filter', dueDate: '2027-01-05', maxMarks: 20, submissionsCount: 97, totalStudents: 130 },
    { id: 'asgn-6', subjectId: 'sub-ec503', title: 'ESP32 MQTT Smart Energy Meter Telemetry', description: 'Publish real-time voltage/current JSON frames from simulated ESP32 node.', virtualLabUrl: 'https://labs.classturn.edu/iot/mqtt', dueDate: '2027-01-08', maxMarks: 20, submissionsCount: 112, totalStudents: 130 },
    { id: 'asgn-7', subjectId: 'sub-me501', title: 'Rankine Cycle Thermal Efficiency Optimization', description: 'Evaluate reheat & regeneration stages for a 250 MW coal-fired steam plant.', virtualLabUrl: 'https://labs.classturn.edu/thermal/rankine', dueDate: '2027-01-02', maxMarks: 20, submissionsCount: 89, totalStudents: 110 },
    { id: 'asgn-8', subjectId: 'sub-me502', title: 'Helical Gear Tooth Stress Analysis (Lewis Equation)', description: 'Calculate module and face width for a 15 kW industrial gearbox.', virtualLabUrl: 'https://labs.classturn.edu/mech/gear-stress', dueDate: '2027-01-07', maxMarks: 25, submissionsCount: 82, totalStudents: 110 },
    { id: 'asgn-9', subjectId: 'sub-ce501', title: 'Limit State Design of Two-Way RCC Slab (IS 456)', description: 'Compute reinforcement detailing and deflection check for a 5m x 6m classroom slab.', virtualLabUrl: 'https://labs.classturn.edu/civil/rcc-slab', dueDate: '2027-01-03', maxMarks: 25, submissionsCount: 79, totalStudents: 95 },
    { id: 'asgn-10', subjectId: 'sub-ce502', title: 'Triaxial Shear Test & Bearing Capacity Report', description: 'Determine Terzaghi safe bearing capacity from lab shear-stress readings.', virtualLabUrl: 'https://labs.classturn.edu/civil/geotech', dueDate: '2027-01-09', maxMarks: 20, submissionsCount: 71, totalStudents: 95 },
    { id: 'asgn-11', subjectId: 'sub-ee501', title: 'Gauss-Seidel Load Flow Study for 5-Bus Grid', description: 'Compute bus voltages and slack bus active/reactive power losses.', virtualLabUrl: 'https://labs.classturn.edu/eee/load-flow', dueDate: '2027-01-04', maxMarks: 25, submissionsCount: 74, totalStudents: 85 },
    { id: 'asgn-12', subjectId: 'sub-ee502', title: 'Three-Phase PWM Inverter Harmonic Spectrum', description: 'Evaluate THD reduction with sinusoidal PWM modulation index 0.85.', virtualLabUrl: 'https://labs.classturn.edu/eee/pwm-inverter', dueDate: '2027-01-10', maxMarks: 20, submissionsCount: 68, totalStudents: 85 },
  ];

  // 8. WING 3: EXAMS, 6 SCHEDULES, 560+ MARKS, 6 OBE OUTCOMES, 6 ONLINE MCQs
  const examSchedules: ExamSchedule[] = [
    { id: 'sch-1', examId: 'exam-sem5', subjectId: 'sub-cs501', examDate: '2026-12-28', session: 'FN', maxMarks: 100, passMarks: 40, roomNo: 'Block-A Halls 101–124' },
    { id: 'sch-2', examId: 'exam-sem5', subjectId: 'sub-cs502', examDate: '2026-12-30', session: 'FN', maxMarks: 100, passMarks: 40, roomNo: 'Block-A Halls 101–108' },
    { id: 'sch-3', examId: 'exam-sem5', subjectId: 'sub-ec501', examDate: '2027-01-02', session: 'FN', maxMarks: 100, passMarks: 40, roomNo: 'Block-B Halls 201–206' },
    { id: 'sch-4', examId: 'exam-sem5', subjectId: 'sub-me501', examDate: '2027-01-04', session: 'AN', maxMarks: 100, passMarks: 40, roomNo: 'Block-C Halls 301–305' },
    { id: 'sch-5', examId: 'exam-sem5', subjectId: 'sub-ce501', examDate: '2027-01-06', session: 'FN', maxMarks: 100, passMarks: 40, roomNo: 'Block-C Halls 306–309' },
    { id: 'sch-6', examId: 'exam-sem5', subjectId: 'sub-ee501', examDate: '2027-01-08', session: 'AN', maxMarks: 100, passMarks: 40, roomNo: 'Block-B Halls 207–210' },
  ];

  const hodByDeptId = new Map(departments.map((d) => [d.id, d.hodName]));
  const examMarks: ExamMark[] = [
    { id: 'mk-1', examScheduleId: 'sch-1', studentId: 'stu-1', marksObtained: 91, grade: 'O', isAbsent: false, moderatedBy: 'Dr. Ramesh Babu' },
    { id: 'mk-2', examScheduleId: 'sch-1', studentId: 'stu-2', marksObtained: 78, grade: 'A', isAbsent: false, moderatedBy: 'Dr. Ramesh Babu' },
    { id: 'mk-3', examScheduleId: 'sch-1', studentId: 'stu-3', marksObtained: 64, grade: 'B+', isAbsent: false, moderatedBy: 'Dr. Ramesh Babu' },
    { id: 'mk-4', examScheduleId: 'sch-1', studentId: 'stu-4', marksObtained: 85, grade: 'A+', isAbsent: false, moderatedBy: 'Prof. Lakshmi Narayana' },
    { id: 'mk-5', examScheduleId: 'sch-1', studentId: 'stu-5', marksObtained: 94, grade: 'O', isAbsent: false, moderatedBy: 'Prof. Lakshmi Narayana' },
    { id: 'mk-6', examScheduleId: 'sch-1', studentId: 'stu-6', marksObtained: 72, grade: 'A', isAbsent: false, moderatedBy: 'Dr. Suresh Kumar' },
  ];

  // Populate marks for all remaining 554 students in sch-1 so Gradebook & analytics are 100% populated
  for (let i = 6; i < students.length; i++) {
    const stu = students[i];
    const isAbsent = rng() < 0.02;
    const rawScore = isAbsent ? 0 : Math.min(99, Math.max(26, Math.round(stu.cgpa * 9.5 + (rng() - 0.45) * 16)));
    const gr = calculateGradeAndPoint(rawScore, 100, 40, isAbsent);
    examMarks.push({
      id: `mk-${i + 1}`,
      examScheduleId: 'sch-1',
      studentId: stu.id,
      marksObtained: rawScore,
      grade: gr.grade,
      isAbsent,
      moderatedBy: hodByDeptId.get(stu.departmentId) ?? 'Prof. K. Srinivasulu',
    });
  }

  const obeOutcomes: ObeCourseOutcome[] = [
    { id: 'co-1', subjectId: 'sub-cs501', coCode: 'CO1', description: 'Model enterprise data requirements using ER diagrams and relational algebra.', poMapping: { PO1: 3, PO2: 3, PO3: 2, PO4: 1, PO5: 2, PSO1: 3, PSO2: 2 }, directAttainment: 2.65, indirectSurveyAvg: 2.4 },
    { id: 'co-2', subjectId: 'sub-cs501', coCode: 'CO2', description: 'Apply normalization (1NF–BCNF) and SQL query optimization techniques.', poMapping: { PO1: 3, PO2: 2, PO3: 3, PO4: 2, PO5: 3, PSO1: 3, PSO2: 2 }, directAttainment: 2.42, indirectSurveyAvg: 2.3 },
    { id: 'co-3', subjectId: 'sub-cs501', coCode: 'CO3', description: 'Design ACID-compliant transaction concurrency and recovery protocols.', poMapping: { PO1: 2, PO2: 3, PO3: 2, PO4: 2, PO5: 2, PSO1: 2, PSO2: 3 }, directAttainment: 2.05, indirectSurveyAvg: 2.15 },
    { id: 'co-4', subjectId: 'sub-cs501', coCode: 'CO4', description: 'Architect multi-tenant indexing, partitioning, and NoSQL hybrid persistence.', poMapping: { PO1: 2, PO2: 2, PO3: 3, PO4: 3, PO5: 3, PSO1: 3, PSO2: 3 }, directAttainment: 2.38, indirectSurveyAvg: 2.5 },
    { id: 'co-5', subjectId: 'sub-ec501', coCode: 'CO1', description: 'Analyze MOSFET IV characteristics and static/dynamic CMOS power dissipation.', poMapping: { PO1: 3, PO2: 3, PO3: 2, PO4: 2, PO5: 2, PSO1: 3, PSO2: 2 }, directAttainment: 2.54, indirectSurveyAvg: 2.2 },
    { id: 'co-6', subjectId: 'sub-me501', coCode: 'CO1', description: 'Evaluate vapor power and refrigeration cycles using Mollier enthalpy charts.', poMapping: { PO1: 3, PO2: 2, PO3: 2, PO4: 2, PO5: 1, PSO1: 2, PSO2: 2 }, directAttainment: 2.18, indirectSurveyAvg: 2.1 },
  ];

  const onlineQuestions: OnlineQuestion[] = [
    { id: 'q-1', subjectId: 'sub-cs501', prompt: 'Which normal form eliminates all transitive dependencies on non-prime attributes?', options: ['1NF', '2NF', '3NF', '4NF'], correctIndex: 2, coCode: 'CO2' },
    { id: 'q-2', subjectId: 'sub-cs501', prompt: 'In PostgreSQL multi-tenant isolation, which feature enforces tenant_id filtering at the database engine level?', options: ['Foreign Key Cascade', 'Row-Level Security (RLS)', 'Materialized Views', 'VACUUM FULL'], correctIndex: 1, coCode: 'CO1' },
    { id: 'q-3', subjectId: 'sub-cs501', prompt: 'Which ACID property guarantees that committed transactions survive a sudden power failure?', options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'], correctIndex: 3, coCode: 'CO3' },
    { id: 'q-4', subjectId: 'sub-cs502', prompt: 'Which CPU scheduling algorithm minimizes average waiting time for a known set of burst times?', options: ['Round Robin', 'First-Come First-Served', 'Shortest Job First (SJF)', 'Priority Aging'], correctIndex: 2, coCode: 'CO2' },
    { id: 'q-5', subjectId: 'sub-ec501', prompt: 'Dynamic power dissipation in a CMOS gate is proportional to which expression?', options: ['C · Vdd · f', 'C · Vdd² · f', 'R · I²', 'Vdd / (C · f)'], correctIndex: 1, coCode: 'CO1' },
    { id: 'q-6', subjectId: 'sub-me501', prompt: 'Which thermodynamic cycle forms the idealized model for modern steam thermal power plants?', options: ['Otto Cycle', 'Diesel Cycle', 'Rankine Cycle', 'Brayton Cycle'], correctIndex: 2, coCode: 'CO1' },
  ];

  // 9. WING 4: 5 FEE STRUCTURES, 560 STUDENT FEE DUES, ~495 RECEIPTS, 18 EXPENSES
  const feeStructures: FeeStructure[] = [
    { id: 'fs-1', departmentId: 'dept-cse', feeCategory: 'Semester Tuition & Lab Fee', amount: 42000, dueDate: '2026-12-15', lateFinePerDay: 50 },
    { id: 'fs-2', departmentId: 'dept-ece', feeCategory: 'Semester Tuition & VLSI Lab Fee', amount: 40000, dueDate: '2026-12-15', lateFinePerDay: 50 },
    { id: 'fs-3', departmentId: 'dept-mech', feeCategory: 'Semester Tuition & Workshop Fee', amount: 38000, dueDate: '2026-12-15', lateFinePerDay: 50 },
    { id: 'fs-4', departmentId: 'dept-civil', feeCategory: 'Semester Tuition & Survey Lab Fee', amount: 36000, dueDate: '2026-12-15', lateFinePerDay: 50 },
    { id: 'fs-5', departmentId: 'dept-eee', feeCategory: 'Semester Tuition & Machines Lab Fee', amount: 39000, dueDate: '2026-12-15', lateFinePerDay: 50 },
  ];
  const fsByDept = new Map(feeStructures.map((f) => [f.departmentId, f]));

  const feeDues: StudentFeeDue[] = [
    { id: 'due-1', studentId: 'stu-1', feeStructureId: 'fs-1', categoryName: 'Semester Tuition & Lab Fee', amountDue: 42000, amountPaid: 42000, concessionAmount: 0, fineAmount: 0, dueDate: '2026-12-15', status: 'PAID' },
    { id: 'due-2', studentId: 'stu-2', feeStructureId: 'fs-1', categoryName: 'Semester Tuition & Lab Fee', amountDue: 42000, amountPaid: 20000, concessionAmount: 0, fineAmount: 450, dueDate: '2026-12-15', status: 'PARTIAL' },
    { id: 'due-3', studentId: 'stu-3', feeStructureId: 'fs-1', categoryName: 'Semester Tuition & Lab Fee', amountDue: 42000, amountPaid: 42000, concessionAmount: 0, fineAmount: 0, dueDate: '2026-12-15', status: 'PAID' },
    { id: 'due-4', studentId: 'stu-4', feeStructureId: 'fs-2', categoryName: 'Semester Tuition & VLSI Lab Fee', amountDue: 40000, amountPaid: 35000, concessionAmount: 5000, fineAmount: 0, dueDate: '2026-12-15', status: 'PAID' },
    { id: 'due-5', studentId: 'stu-5', feeStructureId: 'fs-2', categoryName: 'Semester Tuition & VLSI Lab Fee', amountDue: 40000, amountPaid: 40000, concessionAmount: 0, fineAmount: 0, dueDate: '2026-12-15', status: 'PAID' },
    { id: 'due-6', studentId: 'stu-6', feeStructureId: 'fs-3', categoryName: 'Semester Tuition & Workshop Fee', amountDue: 38000, amountPaid: 0, concessionAmount: 0, fineAmount: 450, dueDate: '2026-12-15', status: 'PENDING' },
  ];

  const feePayments: FeePayment[] = [
    { id: 'pay-1', studentFeeDueId: 'due-1', studentId: 'stu-1', receiptNo: 'RCT-2026-1001', amountPaid: 42000, paymentMode: 'RAZORPAY', referenceId: 'pay_P9xK2L81mN', paidAt: '2026-12-10T10:15:00Z', isReverted: false },
    { id: 'pay-2', studentFeeDueId: 'due-2', studentId: 'stu-2', receiptNo: 'RCT-2026-1002', amountPaid: 20000, paymentMode: 'UPI', referenceId: 'UPI435190812441', paidAt: '2026-12-12T14:22:00Z', isReverted: false },
    { id: 'pay-3', studentFeeDueId: 'due-4', studentId: 'stu-4', receiptNo: 'RCT-2026-1003', amountPaid: 35000, paymentMode: 'SCHOLARSHIP', referenceId: 'JVD-AP-2026-8812', paidAt: '2026-12-14T11:05:00Z', isReverted: false },
    { id: 'pay-4', studentFeeDueId: 'due-3', studentId: 'stu-3', receiptNo: 'RCT-2026-1004', amountPaid: 42000, paymentMode: 'UPI', referenceId: 'UPI435190899104', paidAt: '2026-12-11T09:42:00Z', isReverted: false },
    { id: 'pay-5', studentFeeDueId: 'due-5', studentId: 'stu-5', receiptNo: 'RCT-2026-1005', amountPaid: 40000, paymentMode: 'RAZORPAY', referenceId: 'SBIN2634519822', paidAt: '2026-12-13T15:18:00Z', isReverted: false },
  ];

  const payModes: PaymentMode[] = ['UPI', 'UPI', 'DD', 'RAZORPAY', 'SCHOLARSHIP', 'CASH'];
  let receiptSeq = 1006;
  for (let i = 6; i < students.length; i++) {
    const stu = students[i];
    const fs = fsByDept.get(stu.departmentId) ?? feeStructures[0];
    const roll = rng();
    const hasScholarship = rng() < 0.14;
    const concession = hasScholarship ? 5000 : 0;
    const dueId = `due-${i + 1}`;

    if (roll < 0.78) {
      // PAID
      const paidAmt = fs.amount - concession;
      feeDues.push({
        id: dueId,
        studentId: stu.id,
        feeStructureId: fs.id,
        categoryName: fs.feeCategory,
        amountDue: fs.amount,
        amountPaid: paidAmt,
        concessionAmount: concession,
        fineAmount: 0,
        dueDate: fs.dueDate,
        status: 'PAID',
      });
      const mode = hasScholarship ? 'SCHOLARSHIP' : payModes[i % payModes.length];
      feePayments.push({
        id: `pay-${receiptSeq}`,
        studentFeeDueId: dueId,
        studentId: stu.id,
        receiptNo: `RCT-2026-${receiptSeq}`,
        amountPaid: paidAmt,
        paymentMode: mode,
        referenceId: mode === 'UPI' ? `43519${String(1000000 + receiptSeq)}` : `${mode}-${receiptSeq}`,
        paidAt: `2026-12-${String(2 + (i % 19)).padStart(2, '0')}T${String(9 + (i % 8)).padStart(2, '0')}:15:00Z`,
        isReverted: false,
      });
      receiptSeq++;
    } else if (roll < 0.90) {
      // PARTIAL
      const partialPaid = 20000;
      feeDues.push({
        id: dueId,
        studentId: stu.id,
        feeStructureId: fs.id,
        categoryName: fs.feeCategory,
        amountDue: fs.amount,
        amountPaid: partialPaid,
        concessionAmount: concession,
        fineAmount: 400,
        dueDate: fs.dueDate,
        status: 'PARTIAL',
      });
      feePayments.push({
        id: `pay-${receiptSeq}`,
        studentFeeDueId: dueId,
        studentId: stu.id,
        receiptNo: `RCT-2026-${receiptSeq}`,
        amountPaid: partialPaid,
        paymentMode: 'UPI',
        referenceId: `43518${String(2000000 + receiptSeq)}`,
        paidAt: `2026-12-${String(10 + (i % 12)).padStart(2, '0')}T11:30:00Z`,
        isReverted: false,
      });
      receiptSeq++;
    } else {
      // PENDING
      feeDues.push({
        id: dueId,
        studentId: stu.id,
        feeStructureId: fs.id,
        categoryName: fs.feeCategory,
        amountDue: fs.amount,
        amountPaid: 0,
        concessionAmount: concession,
        fineAmount: 450,
        dueDate: fs.dueDate,
        status: 'PENDING',
      });
    }
  }

  const ledgerExpenses: LedgerExpense[] = [
    { id: 'exp-1', voucherNo: 'VCH-2026-201', category: 'Lab Equipment & Maintenance', vendorName: 'Bharat Scientific Instruments', amount: 184500, expenseDate: '2026-12-03', tallyExported: true },
    { id: 'exp-2', voucherNo: 'VCH-2026-202', category: 'Campus Internet Lease Line', vendorName: 'BSNL Enterprise 1 Gbps Fiber', amount: 48200, expenseDate: '2026-12-05', tallyExported: true },
    { id: 'exp-3', voucherNo: 'VCH-2026-203', category: 'Exam Printing & Answer Booklets', vendorName: 'Tirumala Offset Press', amount: 62800, expenseDate: '2026-12-07', tallyExported: true },
    { id: 'exp-4', voucherNo: 'VCH-2026-204', category: 'Electricity Utility Bill (HT Meter)', vendorName: 'APSPDCL Tirupati Circle', amount: 215400, expenseDate: '2026-12-08', tallyExported: true },
    { id: 'exp-5', voucherNo: 'VCH-2026-205', category: 'College Bus Fleet Diesel', vendorName: 'IOCL Renigunta Highway Station', amount: 164000, expenseDate: '2026-12-10', tallyExported: true },
    { id: 'exp-6', voucherNo: 'VCH-2026-206', category: 'Hostel Mess Provisions', vendorName: 'Sri Balaji Wholesale Groceries', amount: 248000, expenseDate: '2026-12-11', tallyExported: true },
    { id: 'exp-7', voucherNo: 'VCH-2026-207', category: 'Central Library Books & IEEE Access', vendorName: 'McGraw-Hill & IEEE India', amount: 135000, expenseDate: '2026-12-12', tallyExported: true },
    { id: 'exp-8', voucherNo: 'VCH-2026-208', category: 'CSE Server Rack & UPS Batteries', vendorName: 'APC Power Systems Tirupati', amount: 96000, expenseDate: '2026-12-14', tallyExported: false },
    { id: 'exp-9', voucherNo: 'VCH-2026-209', category: 'Campus Security & Housekeeping', vendorName: 'Vajra Facility Services Pvt Ltd', amount: 142000, expenseDate: '2026-12-15', tallyExported: false },
    { id: 'exp-10', voucherNo: 'VCH-2026-210', category: 'Placement Aptitude Training', vendorName: 'FACE Prep Campus Solutions', amount: 118000, expenseDate: '2026-12-16', tallyExported: false },
    { id: 'exp-11', voucherNo: 'VCH-2026-211', category: 'Workshop Steel & CNC Inserts', vendorName: 'Deccan Tooling & Metals', amount: 54300, expenseDate: '2026-12-17', tallyExported: false },
    { id: 'exp-12', voucherNo: 'VCH-2026-212', category: 'Campus Garden & Water RO AMC', vendorName: 'AquaPure Industrial RO', amount: 28500, expenseDate: '2026-12-18', tallyExported: false },
    { id: 'exp-13', voucherNo: 'VCH-2026-213', category: 'NAAC / NBA Documentation Printing', vendorName: 'Sapthagiri Digital Prints', amount: 22400, expenseDate: '2026-12-19', tallyExported: false },
    { id: 'exp-14', voucherNo: 'VCH-2026-214', category: 'EEE Power Electronics Kits', vendorName: 'Scientech Technologies Indore', amount: 88900, expenseDate: '2026-12-20', tallyExported: false },
    { id: 'exp-15', voucherNo: 'VCH-2026-215', category: 'Civil Concrete Cube Testing Moulds', vendorName: 'Aimil Civil Testing Systems', amount: 46200, expenseDate: '2026-12-21', tallyExported: false },
    { id: 'exp-16', voucherNo: 'VCH-2026-216', category: 'Annual Sports Meet Kits & Trophies', vendorName: 'Nivia Sports Distributors', amount: 38600, expenseDate: '2026-12-22', tallyExported: false },
    { id: 'exp-17', voucherNo: 'VCH-2026-217', category: 'Generator Diesel & Servicing', vendorName: 'Kirloskar Authorized Service', amount: 31200, expenseDate: '2026-12-23', tallyExported: false },
    { id: 'exp-18', voucherNo: 'VCH-2026-218', category: 'Medical Dispensary First-Aid Stock', vendorName: 'Apollo Pharmacy Institutional', amount: 14800, expenseDate: '2026-12-23', tallyExported: false },
  ];

  // 10. WING 5: 14 EMPLOYEE LEAVES + 68 PAYROLL RUNS (DEC 2026)
  const employeeLeaves: EmployeeLeave[] = [
    { id: 'lv-1', employeeId: 'emp-2', leaveType: 'CL', startDate: '2026-12-25', endDate: '2026-12-26', reason: 'Family function in Vijayawada', status: 'HOD_APPROVED', approvedBy: 'Dr. Ramesh Babu' },
    { id: 'lv-2', employeeId: 'emp-3', leaveType: 'ON_DUTY', startDate: '2026-12-28', endDate: '2026-12-29', reason: 'AICTE ATAL FDP Workshop Attendee', status: 'PENDING', approvedBy: 'Awaiting HOD Review' },
    { id: 'lv-3', employeeId: 'emp-14', leaveType: 'MEDICAL', startDate: '2026-12-24', endDate: '2026-12-26', reason: 'Viral fever medical rest', status: 'APPROVED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-4', employeeId: 'emp-20', leaveType: 'ON_DUTY', startDate: '2026-12-27', endDate: '2026-12-28', reason: 'External Practical Examiner at JNTUA', status: 'HOD_APPROVED', approvedBy: 'Dr. Suresh Kumar' },
    { id: 'lv-5', employeeId: 'emp-26', leaveType: 'CL', startDate: '2026-12-29', endDate: '2026-12-29', reason: 'Personal bank documentation', status: 'PENDING', approvedBy: 'Awaiting HOD Review' },
    { id: 'lv-6', employeeId: 'emp-31', leaveType: 'EL', startDate: '2026-12-30', endDate: '2027-01-02', reason: 'Year-end family travel', status: 'HOD_APPROVED', approvedBy: 'Dr. Venkataramana Murthy' },
    { id: 'lv-7', employeeId: 'emp-9', leaveType: 'CL', startDate: '2026-12-18', endDate: '2026-12-19', reason: 'Home shifting', status: 'APPROVED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-8', employeeId: 'emp-16', leaveType: 'ON_DUTY', startDate: '2026-12-15', endDate: '2026-12-17', reason: 'IEEE Conference Paper Presentation', status: 'APPROVED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-9', employeeId: 'emp-22', leaveType: 'CL', startDate: '2026-12-22', endDate: '2026-12-22', reason: 'Medical checkup for parent', status: 'APPROVED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-10', employeeId: 'emp-28', leaveType: 'MEDICAL', startDate: '2026-12-11', endDate: '2026-12-12', reason: 'Migraine recovery', status: 'APPROVED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-11', employeeId: 'emp-33', leaveType: 'CL', startDate: '2026-12-26', endDate: '2026-12-27', reason: 'Sister wedding preparation', status: 'PENDING', approvedBy: 'Awaiting HOD Review' },
    { id: 'lv-12', employeeId: 'emp-36', leaveType: 'CL', startDate: '2026-12-20', endDate: '2026-12-20', reason: 'Urgent domestic work', status: 'REJECTED', approvedBy: 'Dr. S. Venkateswara Rao (Principal)' },
    { id: 'lv-13', employeeId: 'emp-11', leaveType: 'ON_DUTY', startDate: '2026-12-28', endDate: '2026-12-30', reason: 'SBTET Question Paper Scrutiny', status: 'HOD_APPROVED', approvedBy: 'Dr. Ramesh Babu' },
    { id: 'lv-14', employeeId: 'emp-18', leaveType: 'CL', startDate: '2026-12-29', endDate: '2026-12-30', reason: 'Personal travel', status: 'PENDING', approvedBy: 'Awaiting HOD Review' },
  ];

  const payrollRuns: PayrollRun[] = employees.map((emp, idx) => {
    const earnings = { basic: emp.basicSalary, da: emp.da, hra: emp.hra };
    const deductions = { pf: emp.pf, pt: emp.pt, tds: emp.tds };
    const { netSalary } = calculatePayrollNet(earnings, deductions);
    return {
      id: `pr-${idx + 1}`,
      employeeId: emp.id,
      payMonth: '2026-12',
      earnings,
      deductions,
      netSalary,
      status: idx < 28 ? 'DISBURSED' : 'PROCESSED',
    };
  });

  // 11. WING 6: 32 LIBRARY BOOKS, 20 HOSTEL ROOMS, 8 BUS ROUTES, 16 STORE ITEMS, 14 GATE VISITORS
  const bookCatalog: Array<[string, string, string, string]> = [
    ['978-0078022159', 'LIB-CS-1041', 'Database System Concepts (7th Ed.)', 'Silberschatz, Korth & Sudarshan'],
    ['978-1119800361', 'LIB-CS-1042', 'Operating System Concepts (10th Ed.)', 'Abraham Silberschatz'],
    ['978-0133594140', 'LIB-CS-1048', 'Computer Networking: A Top-Down Approach', 'Kurose & Ross'],
    ['978-0131495050', 'LIB-EC-2011', 'CMOS VLSI Design', 'Weste & Harris'],
    ['978-0262046305', 'LIB-CS-1055', 'Introduction to Algorithms (CLRS 4th Ed.)', 'Cormen, Leiserson, Rivest & Stein'],
    ['978-0132350884', 'LIB-CS-1062', 'Clean Code: Agile Software Craftsmanship', 'Robert C. Martin'],
    ['978-1449373320', 'LIB-CS-1071', 'Designing Data-Intensive Applications', 'Martin Kleppmann'],
    ['978-0134685991', 'LIB-CS-1079', 'Effective Java (3rd Ed.)', 'Joshua Bloch'],
    ['978-0073380650', 'LIB-EC-2024', 'Microelectronic Circuits (8th Ed.)', 'Sedra & Smith'],
    ['978-0131873742', 'LIB-EC-2031', 'Digital Signal Processing', 'Proakis & Manolakis'],
    ['978-0132129367', 'LIB-EC-2039', 'Signals and Systems', 'Oppenheim & Willsky'],
    ['978-0073398174', 'LIB-ME-3012', 'Thermodynamics: An Engineering Approach', 'Yunus A. Cengel'],
    ['978-0073398204', 'LIB-ME-3019', 'Shigley’s Mechanical Engineering Design', 'Budynas & Nisbett'],
    ['978-0073380339', 'LIB-ME-3025', 'Fluid Mechanics (8th Ed.)', 'Frank M. White'],
    ['978-8126554171', 'LIB-ME-3031', 'Manufacturing Engineering & Technology', 'Kalpakjian & Schmid'],
    ['978-0070616783', 'LIB-CE-4008', 'Limit State Design of Reinforced Concrete', 'P.C. Varghese'],
    ['978-8122437263', 'LIB-CE-4014', 'Soil Mechanics and Foundations', 'B.C. Punmia'],
    ['978-8185240800', 'LIB-CE-4022', 'Highway Engineering (10th Ed.)', 'Khanna & Justo'],
    ['978-0070681880', 'LIB-CE-4030', 'Structural Analysis (9th Ed.)', 'R.C. Hibbeler'],
    ['978-0070647916', 'LIB-EE-5006', 'Power System Analysis', 'Hadi Saadat'],
    ['978-0133125900', 'LIB-EE-5012', 'Power Electronics: Circuits & Applications', 'Muhammad H. Rashid'],
    ['978-0132110990', 'LIB-EE-5019', 'Modern Control Engineering', 'Katsuhiko Ogata'],
    ['978-0070669789', 'LIB-EE-5025', 'Electric Machinery Fundamentals', 'Stephen J. Chapman'],
    ['978-0134093413', 'LIB-CS-1088', 'Artificial Intelligence: A Modern Approach', 'Stuart Russell & Peter Norvig'],
    ['978-1492032649', 'LIB-CS-1094', 'Hands-On Machine Learning with Scikit-Learn', 'Aurélien Géron'],
    ['978-0131103627', 'LIB-CS-1102', 'The C Programming Language (2nd Ed.)', 'Kernighan & Ritchie'],
    ['978-0070702066', 'LIB-EC-2046', '8051 Microcontroller and Embedded Systems', 'Mazidi & McKinlay'],
    ['978-8120347762', 'LIB-ME-3044', 'CAD/CAM Theory and Practice', 'Ibrahim Zeid'],
    ['978-8131731550', 'LIB-CE-4038', 'Surveying Vol. 1 & 2', 'B.C. Punmia'],
    ['978-9339220570', 'LIB-EE-5033', 'Electrical Machines (5th Ed.)', 'I.J. Nagrath & D.P. Kothari'],
    ['978-8174091956', 'LIB-GN-6001', 'Higher Engineering Mathematics', 'B.S. Grewal'],
    ['978-8121924986', 'LIB-GN-6008', 'Quantitative Aptitude for Campus Placements', 'R.S. Aggarwal'],
  ];

  const racks = ['Rack A-04', 'Rack A-05', 'Rack B-01', 'Rack C-02', 'Rack D-03', 'Rack E-01'];
  const libraryBooks: LibraryBook[] = bookCatalog.map(([isbn, barcode, title, author], idx) => {
    const isIssued = idx === 0 || idx === 3 || idx % 4 === 1;
    return {
      id: `bk-${idx + 1}`,
      isbn,
      barcode,
      title,
      author,
      rackLocation: racks[idx % racks.length],
      status: isIssued ? 'ISSUED' : 'AVAILABLE',
      issuedToStudentId: isIssued ? students[(idx * 13) % students.length].id : undefined,
      dueDate: isIssued ? (idx === 3 ? '2026-12-20' : `2027-01-${String(2 + (idx % 10)).padStart(2, '0')}`) : undefined,
    };
  });

  const femaleHostelPool = students.filter((s) => s.gender === 'Female' && !['stu-1', 'stu-3', 'stu-5'].includes(s.id));
  const maleHostelPool = students.filter((s) => s.gender === 'Male' && !['stu-2', 'stu-4', 'stu-6'].includes(s.id));
  let fHostelCursor = 0;
  let mHostelCursor = 0;

  const hostelRooms: HostelRoom[] = [];
  for (let i = 1; i <= 10; i++) {
    let named: string[];
    if (i === 1) {
      named = ['stu-1', 'stu-3'];
    } else if (i === 2) {
      named = ['stu-5', femaleHostelPool[fHostelCursor++]?.id].filter(Boolean);
    } else {
      const targetOcc = i % 4 === 0 ? 2 : 3;
      named = [];
      for (let k = 0; k < targetOcc && fHostelCursor < femaleHostelPool.length; k++) {
        named.push(femaleHostelPool[fHostelCursor++].id);
      }
    }
    hostelRooms.push({
      id: `hr-g${i}`,
      blockName: 'Narmada Girls Block',
      roomNo: `G-${100 + i}`,
      capacity: 3,
      occupiedCount: named.length,
      studentIds: named,
      wardenName: 'Smt. Sujatha Reddy',
      monthlyMessFee: 3800,
    });
  }
  for (let i = 1; i <= 10; i++) {
    let named: string[];
    if (i === 1) {
      named = ['stu-2', 'stu-4'];
    } else if (i === 2) {
      named = ['stu-6', maleHostelPool[mHostelCursor++]?.id].filter(Boolean);
    } else {
      const targetOcc = i % 3 === 0 ? 2 : 3;
      named = [];
      for (let k = 0; k < targetOcc && mHostelCursor < maleHostelPool.length; k++) {
        named.push(maleHostelPool[mHostelCursor++].id);
      }
    }
    hostelRooms.push({
      id: `hr-b${i}`,
      blockName: 'Godavari Boys Block',
      roomNo: `B-${200 + i}`,
      capacity: 3,
      occupiedCount: named.length,
      studentIds: named,
      wardenName: 'Sri Raghuveer Singh',
      monthlyMessFee: 3800,
    });
  }

  const hostelRollCalls: HostelRollCall[] = [
    { id: 'hrc-1', date: '2026-12-25', roomId: 'hr-g1', studentId: 'stu-1', status: 'IN_ROOM' },
    { id: 'hrc-2', date: '2026-12-25', roomId: 'hr-g1', studentId: 'stu-3', status: 'IN_ROOM' },
    { id: 'hrc-3', date: '2026-12-25', roomId: 'hr-g2', studentId: 'stu-5', status: 'OUT' },
    { id: 'hrc-4', date: '2026-12-25', roomId: 'hr-b1', studentId: 'stu-2', status: 'IN_ROOM' },
    { id: 'hrc-5', date: '2026-12-25', roomId: 'hr-b1', studentId: 'stu-4', status: 'HOME' },
    { id: 'hrc-6', date: '2026-12-25', roomId: 'hr-b2', studentId: 'stu-6', status: 'IN_ROOM' },
  ];

  const hostelGatePasses: HostelGatePass[] = [
    { id: 'hgp-1', passNo: 'OUT-2026-011', studentId: 'stu-1', roomNo: 'G-101', reason: 'Going home for weekend', outDate: '2026-12-26', returnDate: '2026-12-28', status: 'APPROVED', approvedBy: 'Smt. Sujatha Reddy', outTime: '08:30', inTime: 'Scheduled 18:00' },
    { id: 'hgp-2', passNo: 'OUT-2026-012', studentId: 'stu-5', roomNo: 'G-102', reason: 'Medical checkup with parent', outDate: '2026-12-25', returnDate: '2026-12-25', status: 'OUT', approvedBy: 'Smt. Sujatha Reddy', outTime: '10:15', inTime: 'Due 17:30' },
    { id: 'hgp-3', passNo: 'OUT-2026-013', studentId: 'stu-2', roomNo: 'B-201', reason: 'Project hardware purchase in town', outDate: '2026-12-26', returnDate: '2026-12-26', status: 'PENDING', approvedBy: 'Pending Warden Review', outTime: 'Planned 14:00', inTime: 'Planned 17:00' },
    { id: 'hgp-4', passNo: 'OUT-2026-014', studentId: 'stu-6', roomNo: 'B-202', reason: 'Family function at Tirupati', outDate: '2026-12-27', returnDate: '2026-12-29', status: 'APPROVED', approvedBy: 'Sri Raghuveer Singh', outTime: '09:00', inTime: 'Scheduled 19:00' },
    { id: 'hgp-5', passNo: 'OUT-2026-015', studentId: 'stu-4', roomNo: 'B-201', reason: 'Library book binding & stationery', outDate: '2026-12-23', returnDate: '2026-12-23', status: 'RETURNED', approvedBy: 'Sri Raghuveer Singh', outTime: '15:10', inTime: '17:45' },
  ];

  const transportRoutes: TransportRoute[] = [
    { id: 'tr-1', routeName: 'Route 01 — Tirupati RTC Bus Stand', vehicleNo: 'AP-03-TE-4412', driverName: 'Sri M. Subramanyam', driverPhone: '+91 98480 41101', capacity: 52, assignedSeats: 48, riderStudentIds: ['stu-1', 'stu-2', 'stu-7'], riderStops: { 'stu-1': 'Alipiri Gate', 'stu-2': 'Leela Mahal', 'stu-7': 'RTC Bus Stand' }, insuranceExpiry: '2027-06-15', fitnessExpiry: '2027-04-30', permitExpiry: '2027-08-01', stops: ['RTC Bus Stand', 'Leela Mahal', 'Alipiri Gate', 'SVPEI Campus'] },
    { id: 'tr-2', routeName: 'Route 02 — Renigunta Junction', vehicleNo: 'AP-03-TE-4419', driverName: 'Sri K. Venkatesh', driverPhone: '+91 98480 41102', capacity: 52, assignedSeats: 44, riderStudentIds: ['stu-4', 'stu-8'], riderStops: { 'stu-4': 'Settipalli', 'stu-8': 'Karakambadi' }, insuranceExpiry: '2027-01-18', fitnessExpiry: '2027-05-10', permitExpiry: '2027-07-20', stops: ['Renigunta Rly Stn', 'Settipalli', 'Karakambadi', 'SVPEI Campus'] },
    { id: 'tr-3', routeName: 'Route 03 — Chandragiri SVU', vehicleNo: 'AP-03-TE-4425', driverName: 'Sri P. Ramesh Naidu', driverPhone: '+91 98480 41103', capacity: 52, assignedSeats: 41, riderStudentIds: ['stu-3', 'stu-9'], riderStops: { 'stu-3': 'SVU Main Gate', 'stu-9': 'MR Palli' }, insuranceExpiry: '2027-09-12', fitnessExpiry: '2027-02-05', permitExpiry: '2027-09-12', stops: ['Chandragiri Fort', 'SVU Main Gate', 'MR Palli', 'SVPEI Campus'] },
    { id: 'tr-4', routeName: 'Route 04 — Tiruchanoor Padmavathi Nagar', vehicleNo: 'AP-03-TE-4431', driverName: 'Sri S. Govindaraj', driverPhone: '+91 98480 41104', capacity: 52, assignedSeats: 49, riderStudentIds: ['stu-5', 'stu-10'], riderStops: { 'stu-5': 'AIR Bypass', 'stu-10': 'Padmavathi Puram' }, insuranceExpiry: '2027-08-22', fitnessExpiry: '2027-06-30', permitExpiry: '2027-10-01', stops: ['Tiruchanoor Arch', 'Padmavathi Puram', 'AIR Bypass', 'SVPEI Campus'] },
    { id: 'tr-5', routeName: 'Route 05 — Srikalahasti Highway', vehicleNo: 'AP-03-TE-4438', driverName: 'Sri B. Srinivasulu', driverPhone: '+91 98480 41105', capacity: 52, assignedSeats: 37, riderStudentIds: ['stu-6', 'stu-11'], riderStops: { 'stu-6': 'Yerpedu', 'stu-11': 'IIT Tirupati Jn' }, insuranceExpiry: '2027-01-05', fitnessExpiry: '2027-01-12', permitExpiry: '2027-06-15', stops: ['Srikalahasti Bus Stn', 'Yerpedu', 'IIT Tirupati Jn', 'SVPEI Campus'] },
    { id: 'tr-6', routeName: 'Route 06 — Puttur Town Express', vehicleNo: 'AP-03-TE-4444', driverName: 'Sri N. Chandrasekhar', driverPhone: '+91 98480 41106', capacity: 52, assignedSeats: 35, riderStudentIds: ['stu-12', 'stu-13'], riderStops: { 'stu-12': 'Puttur Bypass', 'stu-13': 'Vadamalapeta' }, insuranceExpiry: '2027-07-10', fitnessExpiry: '2027-07-10', permitExpiry: '2027-11-30', stops: ['Puttur Bypass', 'Vadamalapeta', 'Renigunta Toll', 'SVPEI Campus'] },
    { id: 'tr-7', routeName: 'Route 07 — Korlagunta Kapila Theertham', vehicleNo: 'AP-03-TE-4452', driverName: 'Sri V. Murali', driverPhone: '+91 98480 41107', capacity: 45, assignedSeats: 42, riderStudentIds: ['stu-14', 'stu-15'], riderStops: { 'stu-14': 'Kapila Theertham', 'stu-15': 'KT Road' }, insuranceExpiry: '2027-05-18', fitnessExpiry: '2027-05-18', permitExpiry: '2027-09-01', stops: ['Kapila Theertham', 'KT Road', 'Korlagunta', 'SVPEI Campus'] },
    { id: 'tr-8', routeName: 'Route 08 — Mangalam Bairagipatteda', vehicleNo: 'AP-03-TE-4460', driverName: 'Sri G. Narasimha', driverPhone: '+91 98480 41108', capacity: 45, assignedSeats: 39, riderStudentIds: ['stu-16', 'stu-17'], riderStops: { 'stu-16': 'Mangalam Quarters', 'stu-17': 'Ramanuja Circle' }, insuranceExpiry: '2027-04-25', fitnessExpiry: '2027-04-25', permitExpiry: '2027-08-15', stops: ['Mangalam Quarters', 'Bairagipatteda', 'Ramanuja Circle', 'SVPEI Campus'] },
  ];

  const busLogs: BusLog[] = [
    { id: 'bl-1', routeId: 'tr-1', date: '2026-12-24', kind: 'FUEL', liters: 60, cost: 5760, odometerKm: 84210, notes: 'Diesel full tank at HP Pump' },
    { id: 'bl-2', routeId: 'tr-5', date: '2026-12-22', kind: 'SERVICE', liters: 0, cost: 4200, odometerKm: 91340, notes: 'Engine oil and air filter service' },
    { id: 'bl-3', routeId: 'tr-2', date: '2026-12-23', kind: 'FUEL', liters: 55, cost: 5280, odometerKm: 76500, notes: 'Weekly diesel fill' },
    { id: 'bl-4', routeId: 'tr-3', date: '2026-12-21', kind: 'FUEL', liters: 50, cost: 4800, odometerKm: 68920, notes: 'Diesel top-up before exam week' },
    { id: 'bl-5', routeId: 'tr-4', date: '2026-12-20', kind: 'SERVICE', liters: 0, cost: 3650, odometerKm: 81450, notes: 'Tyre rotation and brake check' },
    { id: 'bl-6', routeId: 'tr-6', date: '2026-12-24', kind: 'FUEL', liters: 58, cost: 5568, odometerKm: 72110, notes: 'Highway route diesel refill' },
  ];

  const vendors: VendorRecord[] = [
    { id: 'vnd-1', name: 'Sri Balaji Stationers Tirupati', category: 'Stationery', phone: '+91 98481 22410', taxId: '37AABCS1429B1Z5', city: 'Tirupati' },
    { id: 'vnd-2', name: 'Bharat Scientific Instruments', category: 'Lab Equipment', phone: '+91 97015 44109', taxId: '36AACFB8821K1Z2', city: 'Hyderabad' },
    { id: 'vnd-3', name: 'Apex Lab Consumables Hyderabad', category: 'Lab Consumables', phone: '+91 94402 66118', taxId: '36AADCA4190M1Z8', city: 'Hyderabad' },
    { id: 'vnd-4', name: 'Tirupati AV Systems', category: 'Electronics', phone: '+91 98490 55110', taxId: '37ABCPT7712H1Z1', city: 'Tirupati' },
    { id: 'vnd-5', name: 'Sri Venkateswara Motors', category: 'Transport', phone: '+91 98485 90112', taxId: '37AABCS9901P1Z4', city: 'Tirupati' },
  ];

  const storeItems: StoreInventoryItem[] = [
    { id: 'st-1', itemCode: 'STR-ELC-014', name: 'Arduino Uno R3 Dev Kits', category: 'Electronics', quantityInStock: 42, reorderLevel: 15, unitPrice: 650, status: 'ACTIVE' },
    { id: 'st-2', itemCode: 'STR-LAB-088', name: 'Digital Multimeter Probes', category: 'Lab Consumables', quantityInStock: 4, reorderLevel: 10, unitPrice: 420, status: 'ACTIVE' },
    { id: 'st-3', itemCode: 'STR-ELC-002', name: 'CRT Oscilloscopes (2014 Batch)', category: 'Electronics', quantityInStock: 3, reorderLevel: 0, unitPrice: 8500, status: 'CONDEMNED' },
    { id: 'st-4', itemCode: 'STR-ELC-021', name: 'ESP32 Wi-Fi + BLE IoT Modules', category: 'Electronics', quantityInStock: 35, reorderLevel: 12, unitPrice: 480, status: 'ACTIVE' },
    { id: 'st-5', itemCode: 'STR-ELC-029', name: 'Raspberry Pi 4B (4GB) Lab Kits', category: 'Electronics', quantityInStock: 14, reorderLevel: 6, unitPrice: 5800, status: 'ACTIVE' },
    { id: 'st-6', itemCode: 'STR-LAB-095', name: 'Breadboards & Jumper Wire Bundles', category: 'Lab Consumables', quantityInStock: 8, reorderLevel: 20, unitPrice: 180, status: 'ACTIVE' },
    { id: 'st-7', itemCode: 'STR-MEC-011', name: 'Carbide CNC Turning Inserts (Box/10)', category: 'Lab Consumables', quantityInStock: 16, reorderLevel: 8, unitPrice: 2400, status: 'ACTIVE' },
    { id: 'st-8', itemCode: 'STR-CIV-007', name: 'OPC 53 Grade Testing Cement Bags', category: 'Lab Consumables', quantityInStock: 22, reorderLevel: 10, unitPrice: 390, status: 'ACTIVE' },
    { id: 'st-9', itemCode: 'STR-STA-001', name: 'A4 Copier Paper Reams (75 GSM)', category: 'Stationery', quantityInStock: 120, reorderLevel: 40, unitPrice: 285, status: 'ACTIVE' },
    { id: 'st-10', itemCode: 'STR-STA-008', name: 'Whiteboard Dry-Erase Markers (Box/12)', category: 'Stationery', quantityInStock: 6, reorderLevel: 15, unitPrice: 240, status: 'ACTIVE' },
    { id: 'st-11', itemCode: 'STR-STA-019', name: 'Exam 32-Page Main Answer Booklets', category: 'Stationery', quantityInStock: 1850, reorderLevel: 500, unitPrice: 18, status: 'ACTIVE' },
    { id: 'st-12', itemCode: 'STR-FUR-004', name: 'Dual-Seater Classroom Benches', category: 'Furniture', quantityInStock: 24, reorderLevel: 5, unitPrice: 6200, status: 'ACTIVE' },
    { id: 'st-13', itemCode: 'STR-FUR-012', name: 'Computer Lab Ergonomic Swivel Chairs', category: 'Furniture', quantityInStock: 18, reorderLevel: 8, unitPrice: 3400, status: 'ACTIVE' },
    { id: 'st-14', itemCode: 'STR-ELC-045', name: 'Cat6 Gigabit Patch Cables (2m)', category: 'Electronics', quantityInStock: 55, reorderLevel: 20, unitPrice: 110, status: 'ACTIVE' },
    { id: 'st-15', itemCode: 'STR-ELC-009', name: 'Legacy Core-2-Duo PC Cabinets (2013)', category: 'Electronics', quantityInStock: 12, reorderLevel: 0, unitPrice: 4500, status: 'CONDEMNED' },
    { id: 'st-16', itemCode: 'STR-ELC-003', name: 'Spent 12V UPS Lead-Acid Batteries', category: 'Electronics', quantityInStock: 16, reorderLevel: 0, unitPrice: 1200, status: 'EWASTE_DISPOSED' },
    { id: 'st-17', itemCode: 'STR-CLN-005', name: 'Floor Disinfectant Liquid (5L Can)', category: 'Cleaning', quantityInStock: 14, reorderLevel: 6, unitPrice: 460, status: 'ACTIVE' },
    { id: 'st-18', itemCode: 'STR-MNT-012', name: 'LED Tube Lights 20W (4ft)', category: 'Maintenance Spares', quantityInStock: 28, reorderLevel: 10, unitPrice: 220, status: 'ACTIVE' },
  ];

  const materialIndents: MaterialIndent[] = [
    {
      id: 'ind-1',
      indentNo: 'IND-2026-101',
      requestedByEmployeeId: 'emp-12',
      requestedByName: 'Sri Balaji Goud',
      departmentId: 'dept-cse',
      category: 'Stationery',
      itemName: 'A4 Copier Paper Reams (75 GSM)',
      storeItemId: 'st-9',
      quantity: 12,
      unit: 'Reams',
      urgency: 'NORMAL',
      purpose: 'Sem-V internal exam question papers and lab manuals',
      status: 'APPROVED',
      approvedBy: 'HOD',
      createdAt: '2026-12-23',
    },
    {
      id: 'ind-2',
      indentNo: 'IND-2026-102',
      requestedByEmployeeId: 'emp-18',
      requestedByName: 'Sri Mahesh Babu T',
      departmentId: 'dept-ece',
      category: 'Lab Consumables',
      itemName: 'Digital Multimeter Probes',
      storeItemId: 'st-2',
      quantity: 15,
      unit: 'Sets',
      urgency: 'URGENT',
      purpose: 'External practical exam batch replacement probes (low stock)',
      status: 'APPROVED',
      approvedBy: 'Principal',
      createdAt: '2026-12-24',
    },
    {
      id: 'ind-3',
      indentNo: 'IND-2026-103',
      requestedByEmployeeId: 'emp-57',
      requestedByName: 'Smt. K. Parvathamma',
      departmentId: '',
      category: 'Cleaning',
      itemName: 'Floor Disinfectant Liquid (5L Can)',
      storeItemId: 'st-17',
      quantity: 4,
      unit: 'Cans',
      urgency: 'NORMAL',
      purpose: 'Monthly hostel and academic block sanitation refill',
      status: 'PENDING',
      createdAt: '2026-12-24',
    },
    {
      id: 'ind-4',
      indentNo: 'IND-2026-104',
      requestedByEmployeeId: 'emp-4',
      requestedByName: 'Prof. Lakshmi Narayana',
      departmentId: 'dept-ece',
      category: 'Equipment',
      itemName: '100 MHz Digital Storage Oscilloscope',
      quantity: 2,
      unit: 'Units',
      urgency: 'NORMAL',
      purpose: 'VLSI Lab NBA expansion equipment',
      status: 'PO_RAISED',
      approvedBy: 'Principal',
      createdAt: '2026-12-20',
    },
    {
      id: 'ind-5',
      indentNo: 'IND-2026-105',
      requestedByEmployeeId: 'emp-55',
      requestedByName: 'Sri T. Shankarachari',
      departmentId: '',
      category: 'Maintenance Spares',
      itemName: 'HDMI 10m Armored Projector Cable',
      quantity: 2,
      unit: 'Units',
      urgency: 'URGENT',
      purpose: 'Spare cable for Lecture Hall LH-502 projector repair',
      linkedTicketId: 'rep-1',
      status: 'HOD_APPROVED',
      approvedBy: 'HOD',
      createdAt: '2026-12-24',
    },
    {
      id: 'ind-6',
      indentNo: 'IND-2026-106',
      requestedByEmployeeId: 'emp-1',
      requestedByName: 'Dr. Ramesh Babu',
      departmentId: 'dept-cse',
      category: 'Stationery',
      itemName: 'Whiteboard Dry-Erase Markers (Box/12)',
      storeItemId: 'st-10',
      quantity: 3,
      unit: 'Boxes',
      urgency: 'NORMAL',
      purpose: 'CSE classroom markers for December classes',
      status: 'ISSUED',
      approvedBy: 'Principal',
      issuedAt: '2026-12-21',
      createdAt: '2026-12-20',
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-1',
      poNo: 'PO-2026-041',
      indentId: 'ind-4',
      vendorName: 'Bharat Scientific Instruments',
      vendorPhone: '+91 97015 44109',
      itemName: '100 MHz Digital Storage Oscilloscope',
      category: 'Equipment',
      isAssetEquipment: true,
      quantity: 2,
      unitPrice: 28500,
      totalAmount: 57000,
      quoteCount: 3,
      status: 'PO_APPROVED',
      createdAt: '2026-12-21',
    },
    {
      id: 'po-2',
      poNo: 'PO-2026-042',
      vendorName: 'Sri Balaji Stationers Tirupati',
      vendorPhone: '+91 98481 22410',
      itemName: 'Whiteboard Dry-Erase Markers (Box/12)',
      category: 'Stationery',
      isAssetEquipment: false,
      quantity: 25,
      unitPrice: 240,
      totalAmount: 6000,
      quoteCount: 2,
      status: 'RECEIVED_GRN',
      grnNo: 'GRN-2026-089',
      receivedDate: '2026-12-23',
      inspectedBy: 'Stores',
      invoiceNo: 'SBS-INV-4412',
      createdAt: '2026-12-19',
    },
    {
      id: 'po-3',
      poNo: 'PO-2026-043',
      vendorName: 'Apex Lab Consumables Hyderabad',
      vendorPhone: '+91 94402 66118',
      itemName: 'Breadboards Jumper Wire Bundles',
      category: 'Lab Consumables',
      isAssetEquipment: false,
      quantity: 40,
      unitPrice: 180,
      totalAmount: 7200,
      quoteCount: 3,
      status: 'QUOTATION',
      createdAt: '2026-12-24',
    },
  ];

  const campusAssets: CampusAsset[] = [
    {
      id: 'ast-1',
      assetTag: 'AST-CSE-001',
      name: 'Epson EB-X51 Classroom Projector',
      category: 'Projector / AV',
      location: 'Lecture Hall LH-502',
      departmentId: 'dept-cse',
      custodianEmployeeId: 'emp-12',
      purchaseDate: '2023-07-15',
      purchaseCost: 42500,
      warrantyUntil: '2026-07-15',
      amcVendor: 'Tirupati AV Systems',
      status: 'UNDER_REPAIR',
      lastServiceDate: '2026-06-10',
    },
    {
      id: 'ast-2',
      assetTag: 'AST-ECE-014',
      name: 'Tektronix TBS1052C Digital Oscilloscope',
      category: 'Lab Equipment',
      location: 'VLSI Lab 204',
      departmentId: 'dept-ece',
      custodianEmployeeId: 'emp-18',
      purchaseDate: '2024-02-10',
      purchaseCost: 34000,
      warrantyUntil: '2027-02-10',
      amcVendor: 'Bharat Scientific Instruments',
      status: 'WORKING',
      lastServiceDate: '2026-11-18',
    },
    {
      id: 'ast-3',
      assetTag: 'AST-SRV-003',
      name: 'APC Smart-UPS 10kVA Online Backup',
      category: 'Electrical / UPS',
      location: 'Central Server Room',
      departmentId: 'dept-cse',
      custodianEmployeeId: 'emp-12',
      purchaseDate: '2022-08-20',
      purchaseCost: 145000,
      warrantyUntil: '2025-08-20',
      amcVendor: 'APC Power Care AMC',
      status: 'WORKING',
      lastServiceDate: '2026-12-22',
    },
    {
      id: 'ast-4',
      assetTag: 'AST-HST-009',
      name: '500 LPD Solar Hot Water Manifold',
      category: 'Electrical / UPS',
      location: 'Godavari Boys Block Terrace',
      departmentId: '',
      custodianEmployeeId: 'emp-42',
      purchaseDate: '2021-11-05',
      purchaseCost: 78000,
      warrantyUntil: '2026-11-05',
      amcVendor: 'Surya Thermal Services',
      status: 'UNDER_REPAIR',
      lastServiceDate: '2026-05-14',
    },
    {
      id: 'ast-5',
      assetTag: 'AST-CIV-006',
      name: 'AquaPure 100 LPH Commercial RO Cooler',
      category: 'Lab Equipment',
      location: 'Civil Block Ground Floor',
      departmentId: 'dept-civil',
      custodianEmployeeId: 'emp-29',
      purchaseDate: '2024-01-12',
      purchaseCost: 48000,
      warrantyUntil: '2027-01-12',
      amcVendor: 'AquaPure RO Care',
      status: 'WORKING',
      lastServiceDate: '2026-12-22',
    },
    {
      id: 'ast-6',
      assetTag: 'AST-TRN-005',
      name: 'Ashok Leyland 52-Seater Campus Bus (AP-03-TE-4438)',
      category: 'Vehicle',
      location: 'Transport Bay 05',
      departmentId: '',
      custodianEmployeeId: 'emp-50',
      purchaseDate: '2021-06-01',
      purchaseCost: 2450000,
      warrantyUntil: '2026-06-01',
      amcVendor: 'Sri Venkateswara Motors',
      status: 'WORKING',
      lastServiceDate: '2026-11-30',
    },
  ];

  const repairTickets: RepairTicket[] = [
    {
      id: 'rep-1',
      ticketNo: 'REP-2026-201',
      reportedByName: 'Dr. Ramesh Babu',
      reportedByRole: 'HOD',
      category: 'IT / Network',
      location: 'Lecture Hall LH-502',
      assetId: 'ast-1',
      issueSummary: 'Ceiling projector HDMI signal flickers and drops during DBMS lab demos.',
      urgency: 'URGENT',
      assignedToName: 'Sri R. Rajasekhar (IT & Network Engineer)',
      assignedType: 'INTERNAL',
      linkedIndentId: 'ind-5',
      repairNotes: 'Checked projector port; armored 10m HDMI cable indented from Stores.',
      repairCost: 1850,
      status: 'WAITING_PARTS',
      createdAt: '2026-12-22',
    },
    {
      id: 'rep-2',
      ticketNo: 'REP-2026-202',
      reportedByName: 'Sri Raghuveer Singh',
      reportedByRole: 'Warden',
      category: 'Plumbing',
      location: 'Godavari Boys Block — 3rd Floor',
      assetId: 'ast-4',
      issueSummary: 'Hot water solar heater pressure drops after 7:15 AM.',
      urgency: 'URGENT',
      assignedToName: 'Sri R. Narasimha (Plumber)',
      assignedType: 'INTERNAL',
      repairNotes: 'Air-release valve needs descaling and washer replacement.',
      repairCost: 650,
      status: 'ASSIGNED',
      createdAt: '2026-12-23',
    },
    {
      id: 'rep-3',
      ticketNo: 'REP-2026-203',
      reportedByName: 'Smt. Sujatha Reddy',
      reportedByRole: 'Warden',
      category: 'Electrical',
      location: 'Narmada Girls Block — Corridor B',
      issueSummary: 'Two corridor LED tube lights flickering at night.',
      urgency: 'NORMAL',
      assignedToName: 'Sri T. Shankarachari (Electrician)',
      assignedType: 'INTERNAL',
      repairNotes: 'Scheduled replacement with 20W LED fixtures from Stores stock.',
      repairCost: 440,
      status: 'OPEN',
      createdAt: '2026-12-24',
    },
    {
      id: 'rep-4',
      ticketNo: 'REP-2026-204',
      reportedByName: 'Sri P. Ramana Reddy',
      reportedByRole: 'Transport',
      category: 'Vehicle',
      location: 'Transport Bay 05 (AP-03-TE-4438)',
      assetId: 'ast-6',
      issueSummary: 'Rear brake pad wear check and wheel alignment before Jan route restart.',
      urgency: 'NORMAL',
      assignedToName: 'Sri A. Mastan Vali (Mechanic)',
      assignedType: 'INTERNAL',
      repairNotes: 'Brake pads cleaned and adjusted; road test passed.',
      repairCost: 1400,
      status: 'FIXED',
      createdAt: '2026-12-21',
    },
    {
      id: 'rep-5',
      ticketNo: 'REP-2026-205',
      reportedByName: 'Prof. Padmavathi Devi',
      reportedByRole: 'HOD',
      category: 'Plumbing',
      location: 'Civil Block Ground Floor Water Cooler',
      assetId: 'ast-5',
      issueSummary: 'RO water cooler TDS reading high; cartridge replacement required.',
      urgency: 'NORMAL',
      assignedToName: 'AquaPure RO Care (Vendor)',
      assignedType: 'VENDOR',
      repairNotes: 'Replaced sediment and carbon cartridges; TDS verified at 48 ppm.',
      repairCost: 2200,
      status: 'CLOSED',
      createdAt: '2026-12-17',
      closedAt: '2026-12-22',
    },
  ];

  const amcSchedules: AmcSchedule[] = [
    {
      id: 'amc-1',
      title: 'Campus RO Drinking Water Cartridges (6 Units)',
      category: 'Plumbing',
      vendorName: 'AquaPure RO Care',
      frequency: 'Quarterly',
      lastDoneDate: '2026-12-22',
      nextDueDate: '2027-03-22',
      estimatedCost: 8500,
      status: 'OK',
    },
    {
      id: 'amc-2',
      title: 'Server Room 10kVA UPS Battery Health Audit',
      category: 'Electrical',
      vendorName: 'APC Power Care AMC',
      frequency: 'Quarterly',
      lastDoneDate: '2026-12-22',
      nextDueDate: '2027-03-22',
      estimatedCost: 6000,
      status: 'OK',
    },
    {
      id: 'amc-3',
      title: 'Fire Extinguisher Refill Pressure Inspection (24 Units)',
      category: 'Safety',
      vendorName: 'SafeGuard Fire Systems',
      frequency: 'Yearly',
      lastDoneDate: '2026-01-10',
      nextDueDate: '2027-01-10',
      estimatedCost: 14400,
      status: 'DUE_SOON',
    },
    {
      id: 'amc-4',
      title: 'Campus Bus Fleet Fitness Insurance Check (8 Buses)',
      category: 'Transport',
      vendorName: 'Sri Venkateswara Motors',
      frequency: 'Half-Yearly',
      lastDoneDate: '2026-06-20',
      nextDueDate: '2026-12-20',
      estimatedCost: 32000,
      status: 'OVERDUE',
    },
    {
      id: 'amc-5',
      title: 'ECE EEE Lab Instrument Calibration Certificate',
      category: 'Lab Equipment',
      vendorName: 'Bharat Scientific Instruments',
      frequency: 'Yearly',
      lastDoneDate: '2026-02-01',
      nextDueDate: '2027-02-01',
      estimatedCost: 18500,
      status: 'DUE_SOON',
    },
  ];

  const gateVisitors: GateVisitor[] = [
    { id: 'gv-1', visitorName: 'Srinivas Reddy (Parent)', phone: '+91 98480 11223', idProofNo: 'DL-AP03-44219', vehicleNo: 'AP-03-BZ-4120', purpose: 'Meet CSE HOD regarding semester project', hostEmployeeId: 'emp-1', checkInAt: '2026-12-24T09:40:00Z' },
    { id: 'gv-2', visitorName: 'K. Mahesh (AICTE Observer)', phone: '+91 94401 33112', idProofNo: 'GOV-AICTE-881', vehicleNo: 'AP-03-CA-9012', purpose: 'NBA Pre-visit lab verification', hostEmployeeId: 'emp-4', checkInAt: '2026-12-24T10:15:00Z', checkOutAt: '2026-12-24T11:45:00Z' },
    { id: 'gv-3', visitorName: 'Anil Kumar (TCS Campus HR)', phone: '+91 98490 77812', idProofNo: 'CORP-TCS-1129', vehicleNo: 'TS-07-EW-2280', purpose: 'Finalize Jan 18 campus drive auditorium setup', hostEmployeeId: 'emp-38', checkInAt: '2026-12-24T10:30:00Z' },
    { id: 'gv-4', visitorName: 'Subrahmanya Sharma (Parent)', phone: '+91 98482 33410', idProofNo: 'PAN-ABFPS9012K', vehicleNo: 'AP-03-AK-5531', purpose: 'Fee installment clearance & accounts enquiry', hostEmployeeId: 'emp-35', checkInAt: '2026-12-24T10:55:00Z' },
    { id: 'gv-5', visitorName: 'P. Ramesh (Bharat Scientific)', phone: '+91 97015 44109', idProofNo: 'VND-BSI-204', vehicleNo: 'TS-09-UB-7741', purpose: 'Deliver calibrated digital storage oscilloscopes', hostEmployeeId: 'emp-18', checkInAt: '2026-12-24T09:10:00Z', checkOutAt: '2026-12-24T10:20:00Z' },
    { id: 'gv-6', visitorName: 'Dr. S. Vidyasagar (JNTUA)', phone: '+91 94405 19022', idProofNo: 'UNIV-JNTUA-41', vehicleNo: 'AP-02-BD-1008', purpose: 'Guest lecture on Sustainable Smart Grids', hostEmployeeId: 'emp-7', checkInAt: '2026-12-24T11:05:00Z' },
    { id: 'gv-7', visitorName: 'M. Lakshmi (Parent)', phone: '+91 98661 23874', idProofNo: 'ID-AAD-8834', vehicleNo: 'Walk-in', purpose: 'Girls hostel leave pass sign-off', hostEmployeeId: 'emp-41', checkInAt: '2026-12-24T08:50:00Z', checkOutAt: '2026-12-24T09:35:00Z' },
    { id: 'gv-8', visitorName: 'V. Kranthi (BSNL Engineer)', phone: '+91 94400 88210', idProofNo: 'EMP-BSNL-612', vehicleNo: 'AP-03-CH-3109', purpose: '1 Gbps leased line router optical test', hostEmployeeId: 'emp-66', checkInAt: '2026-12-24T11:20:00Z' },
    { id: 'gv-9', visitorName: 'R. Prasad (Alumni 2021)', phone: '+91 99492 61209', idProofNo: 'ALU-2021-094', vehicleNo: 'KA-01-MJ-6120', purpose: 'Collect provisional degree transcript', hostEmployeeId: 'emp-61', checkInAt: '2026-12-23T14:10:00Z', checkOutAt: '2026-12-23T15:00:00Z' },
    { id: 'gv-10', visitorName: 'S. Naresh (Tirumala Press)', phone: '+91 98485 51029', idProofNo: 'VND-TP-519', vehicleNo: 'AP-03-TG-1904', purpose: 'Deliver sealed exam answer booklet cartons', hostEmployeeId: 'emp-61', checkInAt: '2026-12-23T11:00:00Z', checkOutAt: '2026-12-23T11:40:00Z' },
    { id: 'gv-11', visitorName: 'D. Kavitha (Parent)', phone: '+91 98494 31900', idProofNo: 'ID-AAD-5521', vehicleNo: 'AP-03-DM-4402', purpose: 'Admission enquiry for lateral entry ECE', hostEmployeeId: 'emp-62', checkInAt: '2026-12-23T10:15:00Z', checkOutAt: '2026-12-23T11:10:00Z' },
    { id: 'gv-12', visitorName: 'G. Sekhar (APC UPS Tech)', phone: '+91 90008 44129', idProofNo: 'SVC-APC-902', vehicleNo: 'AP-03-EF-7712', purpose: 'Quarterly battery health audit in Server Room', hostEmployeeId: 'emp-66', checkInAt: '2026-12-22T15:00:00Z', checkOutAt: '2026-12-22T16:30:00Z' },
    { id: 'gv-13', visitorName: 'K. Venu (AquaPure RO)', phone: '+91 98489 20114', idProofNo: 'SVC-AQP-308', vehicleNo: 'AP-03-GH-2091', purpose: 'Replace RO membranes in Boys Hostel block', hostEmployeeId: 'emp-42', checkInAt: '2026-12-22T10:00:00Z', checkOutAt: '2026-12-22T12:15:00Z' },
    { id: 'gv-14', visitorName: 'T. Sravan (Qualcomm Recruiter)', phone: '+91 98480 65120', idProofNo: 'CORP-QCOM-77', vehicleNo: 'TS-08-JA-8890', purpose: 'Pre-placement talk coordination for ECE/EEE', hostEmployeeId: 'emp-38', checkInAt: '2026-12-21T11:30:00Z', checkOutAt: '2026-12-21T13:05:00Z' },
  ];

  const gateMaterials: GateMaterialLog[] = [
    { id: 'gm-1', direction: 'IN', itemName: 'Whiteboard Markers (25 Boxes)', quantity: '25 Boxes', partyName: 'Sri Balaji Stationers', vehicleOrBillNo: 'SBS-INV-4412', loggedAt: '2026-12-23T10:20:00Z' },
    { id: 'gm-2', direction: 'IN', itemName: 'Exam Answer Booklets (6 Cartons)', quantity: '6 Cartons', partyName: 'Tirumala Press', vehicleOrBillNo: 'AP-03-TG-1904', loggedAt: '2026-12-23T11:05:00Z' },
    { id: 'gm-3', direction: 'OUT', itemName: 'Faulty 10kVA UPS Battery Bank (Warranty)', quantity: '4 Units', partyName: 'APC Power Care', vehicleOrBillNo: 'DC-2026-019', loggedAt: '2026-12-24T14:15:00Z' },
  ];

  const lessonPlans: LessonPlan[] = [
    { id: 'lp-1', subjectId: 'sub-cs501', unitTitle: 'Unit 1: ER Diagrams and Keys', notes: 'Covered primary keys, foreign keys, and schema design examples.', linkUrl: 'https://labs.classturn.edu/notes/er-diagrams', plannedDate: '2026-09-12', status: 'DONE' },
    { id: 'lp-2', subjectId: 'sub-cs501', unitTitle: 'Unit 2: SQL Joins and Subqueries', notes: 'Inner, left, and nested SQL queries practiced in lab.', linkUrl: 'https://labs.classturn.edu/notes/sql-joins', plannedDate: '2026-10-08', status: 'DONE' },
    { id: 'lp-3', subjectId: 'sub-cs501', unitTitle: 'Unit 3: Normalization (1NF to BCNF)', notes: 'Step-by-step table split rules and practice sheet.', linkUrl: 'https://labs.classturn.edu/notes/bcnf-sheet', plannedDate: '2026-11-04', status: 'DONE' },
    { id: 'lp-4', subjectId: 'sub-cs501', unitTitle: 'Unit 4: Transactions and Locking', notes: 'ACID rules, 2PL, and deadlock prevention.', linkUrl: 'https://labs.classturn.edu/notes/acid-2pl', plannedDate: '2026-12-29', status: 'PLANNED' },
    { id: 'lp-5', subjectId: 'sub-cs502', unitTitle: 'Unit 1: Process Scheduling', notes: 'FCFS, SJF, and Round Robin examples.', linkUrl: 'https://labs.classturn.edu/notes/os-scheduling', plannedDate: '2026-09-20', status: 'DONE' },
    { id: 'lp-6', subjectId: 'sub-cs502', unitTitle: 'Unit 2: Virtual Memory and Paging', notes: 'Page faults, LRU, and FIFO replacement.', linkUrl: 'https://labs.classturn.edu/notes/os-paging', plannedDate: '2026-12-30', status: 'PLANNED' },
  ];

  const assignmentSubmissions: AssignmentSubmission[] = [
    { id: 'subm-1', assignmentId: 'asgn-1', studentId: 'stu-1', answerText: 'Completed BCNF decomposition and verified all 5 SQL queries.', linkUrl: 'https://labs.classturn.edu/work/24CSE001-dbms', submittedAt: '2026-12-22', marks: 19, remarks: 'Clean SQL queries and clear ER steps.', status: 'GRADED' },
    { id: 'subm-2', assignmentId: 'asgn-1', studentId: 'stu-2', answerText: 'Submitted ER diagram and join query outputs.', linkUrl: 'https://labs.classturn.edu/work/24CSE002-dbms', submittedAt: '2026-12-23', marks: 17, remarks: 'Good normalization steps; add index benchmark table.', status: 'SUBMITTED' },
    { id: 'subm-3', assignmentId: 'asgn-2', studentId: 'stu-1', answerText: 'Implemented Round Robin simulator with Gantt chart output.', linkUrl: 'https://labs.classturn.edu/work/24CSE001-os', submittedAt: '2026-12-23', marks: 24, remarks: 'Excellent turnaround time comparison.', status: 'GRADED' },
    { id: 'subm-4', assignmentId: 'asgn-4', studentId: 'stu-5', answerText: 'Completed 45nm CMOS inverter layout and SPICE delay sweep.', linkUrl: 'https://labs.classturn.edu/work/24ECE002-vlsi', submittedAt: '2026-12-24', marks: 24, remarks: 'Accurate rise/fall plots verified.', status: 'GRADED' },
    { id: 'subm-5', assignmentId: 'asgn-7', studentId: 'stu-6', answerText: 'Submitted Rankine cycle thermal efficiency spreadsheet and enthalpy chart.', linkUrl: 'https://labs.classturn.edu/work/24MECH001-thermal', submittedAt: '2026-12-24', marks: 18, remarks: 'Well-structured calculation steps.', status: 'GRADED' },
  ];

  const studentLeaves: StudentLeave[] = [
    { id: 'slv-1', studentId: 'stu-1', leaveType: 'ON_DUTY', startDate: '2026-12-26', endDate: '2026-12-27', reason: 'Inter-college coding contest at IIT Tirupati', status: 'PENDING', approvedBy: 'Pending HOD Review', createdAt: '2026-12-24' },
    { id: 'slv-2', studentId: 'stu-3', leaveType: 'MEDICAL', startDate: '2026-12-20', endDate: '2026-12-21', reason: 'Fever recovery with doctor note', status: 'APPROVED', approvedBy: 'Dr. Ramesh Babu', createdAt: '2026-12-19' },
    { id: 'slv-3', studentId: 'stu-4', leaveType: 'ON_DUTY', startDate: '2026-12-22', endDate: '2026-12-23', reason: 'IEEE Robotics Workshop at SV University', status: 'APPROVED', approvedBy: 'Prof. Lakshmi Narayana', createdAt: '2026-12-20' },
    { id: 'slv-4', studentId: 'stu-6', leaveType: 'LEAVE', startDate: '2026-12-27', endDate: '2026-12-28', reason: 'Family travel to hometown', status: 'PENDING', approvedBy: 'Pending HOD Review', createdAt: '2026-12-24' },
  ];

  const staffAttendance: StaffAttendanceRecord[] = employees.map((emp, idx) => ({
    id: `sa-${emp.id}`,
    employeeId: emp.id,
    date: '2026-12-25',
    status: idx === 2 || idx === 13 ? 'LEAVE' : idx === 11 || idx === 24 ? 'HALF_DAY' : 'PRESENT',
  }));

  const staffShifts: StaffShift[] = [
    { id: 'sh-1', employeeId: 'emp-53', shiftName: 'Morning', dutyPost: 'Main Gate Security', effectiveDate: '2026-12-25' },
    { id: 'sh-2', employeeId: 'emp-54', shiftName: 'Night', dutyPost: 'Hostel Gate Security', effectiveDate: '2026-12-25' },
    { id: 'sh-3', employeeId: 'emp-41', shiftName: 'Evening', dutyPost: 'Narmada Girls Hostel', effectiveDate: '2026-12-25' },
    { id: 'sh-4', employeeId: 'emp-42', shiftName: 'Night', dutyPost: 'Godavari Boys Hostel', effectiveDate: '2026-12-25' },
    { id: 'sh-5', employeeId: 'emp-55', shiftName: 'Morning', dutyPost: 'Electrical & UPS Block', effectiveDate: '2026-12-25' },
    { id: 'sh-6', employeeId: 'emp-56', shiftName: 'Morning', dutyPost: 'Plumbing & Water Lines', effectiveDate: '2026-12-25' },
    { id: 'sh-7', employeeId: 'emp-66', shiftName: 'Morning', dutyPost: 'Server Room & Campus Wi-Fi', effectiveDate: '2026-12-25' },
    { id: 'sh-8', employeeId: 'emp-50', shiftName: 'Morning', dutyPost: 'Transport Bay & Route Dispatch', effectiveDate: '2026-12-25' },
    { id: 'sh-9', employeeId: 'emp-38', shiftName: 'Morning', dutyPost: 'Central Library Reading Hall', effectiveDate: '2026-12-25' },
    { id: 'sh-10', employeeId: 'emp-49', shiftName: 'Morning', dutyPost: 'Campus Medical Dispensary', effectiveDate: '2026-12-25' },
  ];

  const backlogRegistrations: BacklogRegistration[] = [
    { id: 'bkl-1', studentId: 'stu-3', subjectId: 'sub-cs502', examName: 'Jan 2027 Supply Exam', feePaid: true, status: 'APPROVED', createdAt: '2026-12-22' },
    { id: 'bkl-2', studentId: 'stu-6', subjectId: 'sub-me501', examName: 'Jan 2027 Supply Exam', feePaid: false, status: 'APPLIED', createdAt: '2026-12-24' },
  ];

  const examRechecks: ExamRecheckRequest[] = [
    { id: 'erc-1', studentId: 'stu-2', subjectId: 'sub-cs501', kind: 'RECHECK', oldMarks: 74, newMarks: 78, notes: 'Question 4b totalling updated by evaluator.', status: 'DONE', createdAt: '2026-12-23' },
    { id: 'erc-2', studentId: 'stu-3', subjectId: 'sub-cs503', kind: 'RECHECK', oldMarks: 41, newMarks: 41, notes: 'Assigned to external examiner for answer book verification.', status: 'OPEN', createdAt: '2026-12-24' },
  ];

  const noDuesRecords: NoDuesClearance[] = [
    { studentId: 'stu-1', libraryOk: true, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-24' },
    { studentId: 'stu-2', libraryOk: true, hostelOk: true, accountsOk: false, labOk: true, sportsOk: true, updatedAt: '2026-12-24' },
    { studentId: 'stu-3', libraryOk: true, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-23' },
    { studentId: 'stu-4', libraryOk: true, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-23' },
    { studentId: 'stu-5', libraryOk: true, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-24' },
    { studentId: 'stu-6', libraryOk: true, hostelOk: true, accountsOk: false, labOk: true, sportsOk: true, updatedAt: '2026-12-24' },
    { studentId: 'stu-7', libraryOk: true, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-22' },
    { studentId: 'stu-8', libraryOk: false, hostelOk: true, accountsOk: true, labOk: true, sportsOk: true, updatedAt: '2026-12-22' },
  ];

  const holidays: CampusHoliday[] = [
    { id: 'hol-1', date: '2026-12-25', title: 'Christmas Holiday', kind: 'HOLIDAY' },
    { id: 'hol-2', date: '2026-12-28', title: 'Semester-V Exams Start', kind: 'EXAM' },
    { id: 'hol-3', date: '2027-01-01', title: 'New Year Holiday', kind: 'HOLIDAY' },
    { id: 'hol-4', date: '2027-01-13', title: 'Sankranti Break (Jan 13 to 17)', kind: 'HOLIDAY' },
    { id: 'hol-5', date: '2027-01-18', title: 'Even Semester Classes Reopen', kind: 'EVENT' },
    { id: 'hol-6', date: '2027-01-26', title: 'Republic Day Flag Hoisting', kind: 'HOLIDAY' },
  ];

  // 12. WING 7: 12 NOTICES, 6 PLACEMENT DRIVES, 65 APPLICATIONS, 24 ALUMNI, 10 GRIEVANCES
  const notices: NoticeCircular[] = [
    { id: 'not-1', title: 'Semester-V Hall Ticket Clearance Deadline — Dec 26', body: 'Students must maintain at least 75% attendance and clear pending student-share dues before Dec 26, 5:00 PM to download Exam Hall Tickets.', category: 'Exam Notice', targetRoles: ['Student', 'Parent', 'HOD', 'Faculty', 'Exam Cell'], channel: 'Portal + SMS', showOnWebsite: true, publishedAt: '2026-12-22T09:00:00Z' },
    { id: 'not-2', title: 'NBA SAR Criterion 3 CO-PO Attainment Submission', body: 'All Course Coordinators are requested to finalize Direct and Indirect CO-PO attainment sheets in Exams before Dec 29.', category: 'Circular', targetRoles: ['HOD', 'Faculty', 'Exam Cell'], channel: 'Portal + Email', showOnWebsite: false, publishedAt: '2026-12-23T11:30:00Z' },
    { id: 'not-3', title: 'Absence Alert: Divya Sree M (24CSE003)', body: 'Cumulative attendance is 60.0% — BELOW 75% HALL TICKET THRESHOLD. Guardian Murali Krishna (+91 99490 55821) notified via WhatsApp.', category: 'Attendance Alert', targetRoles: ['Student', 'Parent', 'HOD'], channel: 'WhatsApp + SMS', showOnWebsite: false, publishedAt: '2026-12-23T16:15:00Z' },
    { id: 'not-4', title: 'TCS Digital and Ninja Pre-Placement Talk — Jan 16', body: 'Eligible CSE and ECE students with CGPA >= 7.5 and 0 backlogs must confirm registration in Placements by Jan 10.', category: 'Event', targetRoles: ['Student', 'Parent', 'HOD', 'Placement'], channel: 'Portal + Email', showOnWebsite: true, publishedAt: '2026-12-21T14:00:00Z' },
    { id: 'not-5', title: 'Direct Online & UPI Fee Payment Enabled', body: 'Parents can pay tuition and lab fees online or via bank/UPI and receive instant verified digital receipts.', category: 'Circular', targetRoles: ['Student', 'Parent', 'Accounts'], channel: 'WhatsApp + SMS', showOnWebsite: true, publishedAt: '2026-12-20T10:20:00Z' },
    { id: 'not-6', title: 'External Lab Examinations Schedule (Dec 28 – Jan 08)', body: 'Batch-wise lab schedules for CSE, ECE, MECH, CIVIL, and EEE have been posted on department notice boards and Exams.', category: 'Exam Notice', targetRoles: ['Student', 'Parent', 'Faculty', 'HOD', 'Exam Cell'], channel: 'Portal + SMS', showOnWebsite: true, publishedAt: '2026-12-19T09:45:00Z' },
    { id: 'not-7', title: '5-Day Faculty Development Program on Applied AI', body: 'Department HODs may nominate up to 3 faculty members per branch for the Jan 2027 FDP workshop.', category: 'Circular', targetRoles: ['HOD', 'Faculty', 'Staff'], channel: 'Portal + Email', showOnWebsite: false, publishedAt: '2026-12-18T12:10:00Z' },
    { id: 'not-8', title: 'Scholarship & Govt Fee Grant Verification Drive', body: 'Students under state/federal tuition grants must confirm their application number at the Accounts desk before Dec 30.', category: 'Circular', targetRoles: ['Student', 'Parent', 'Accounts'], channel: 'Portal + SMS', showOnWebsite: true, publishedAt: '2026-12-17T15:30:00Z' },
    { id: 'not-9', title: 'Campus Bus Route 05 Timing Revision (Effective Jan 02)', body: 'Route 05 Srikalahasti Express will depart 10 minutes earlier at 07:20 AM to account for highway flyover works.', category: 'Circular', targetRoles: ['Student', 'Parent', 'Faculty', 'Transport', 'Staff'], channel: 'WhatsApp + SMS', showOnWebsite: false, publishedAt: '2026-12-16T08:30:00Z' },
    { id: 'not-10', title: 'L&T Core Engineering On-Campus Aptitude and Technical Test', body: 'Open for ECE, MECH, CIVIL and EEE final-year students with >= 7.0 CGPA. Carry 2 copies of updated resume and Student ID.', category: 'Event', targetRoles: ['Student', 'Parent', 'HOD', 'Placement'], channel: 'Portal + Email', showOnWebsite: true, publishedAt: '2026-12-15T11:00:00Z' },
    { id: 'not-11', title: 'Winter Hostel Mess Menu and Vacation Out Pass Circular', body: 'Hostellers departing after end exams must submit out pass requests through the Hostel Warden desk.', category: 'Circular', targetRoles: ['Student', 'Parent', 'Warden', 'Security'], channel: 'Portal + SMS', showOnWebsite: false, publishedAt: '2026-12-14T17:00:00Z' },
    { id: 'not-12', title: 'Institutional Winter Break & Next Term Reopening', body: 'Institute remains closed Jan 13 – Jan 17, 2027. Even Semester classes resume on Monday, Jan 18, 2027.', category: 'Event', targetRoles: ['Student', 'Parent', 'Faculty', 'HOD', 'Accounts', 'HR', 'Staff'], channel: 'Portal + SMS', showOnWebsite: true, publishedAt: '2026-12-12T10:00:00Z' },
  ];

  // Global Grants / Scholarships (protects sponsor share from blocking Hall Tickets)
  const scholarships: ScholarshipGrant[] = [
    {
      id: 'schl-1',
      studentId: 'stu-2',
      schemeName: 'State Tuition Grant (ePASS / Fee Reimbursement)',
      grantType: 'GOVT_AID',
      applicationNo: 'GRT-2026-88410',
      amount: 18000,
      status: 'APPROVED',
      academicYear: '2026-27',
      updatedAt: '2026-12-20',
    },
    {
      id: 'schl-2',
      studentId: 'stu-4',
      schemeName: 'National Merit Scholarship',
      grantType: 'MERIT',
      applicationNo: 'MRT-2026-10294',
      amount: 12000,
      status: 'DISBURSED',
      academicYear: '2026-27',
      updatedAt: '2026-12-18',
    },
    {
      id: 'schl-3',
      studentId: 'stu-6',
      schemeName: 'Need-Based Tuition Bursary',
      grantType: 'NEED_BURSARY',
      applicationNo: 'BRS-2026-44102',
      amount: 15000,
      status: 'APPLIED',
      academicYear: '2026-27',
      updatedAt: '2026-12-24',
    },
    {
      id: 'schl-4',
      studentId: 'stu-5',
      schemeName: 'Industry Partner Sponsor Aid',
      grantType: 'SPONSOR',
      applicationNo: 'SPN-2026-77319',
      amount: 10000,
      status: 'APPROVED',
      academicYear: '2026-27',
      updatedAt: '2026-12-22',
    },
  ];
  // Reflect approved sponsor share on stu-2's first due so split ledger is live on load
  const stu2Due = feeDues.find((d) => d.studentId === 'stu-2');
  if (stu2Due) {
    stu2Due.sponsorAmount = 18000;
  }

  const officeMail: OfficeMailRecord[] = [
    {
      id: 'mail-1',
      refNo: 'IN-2026-104',
      direction: 'INWARD',
      date: '2026-12-22',
      organization: 'National Accreditation Board',
      subject: 'Annual Quality Inspection Visit Schedule & Self-Study Data Check',
      assignedDesk: 'Principal Office',
      replyDueDate: '2027-01-05',
      status: 'IN_PROGRESS',
      notes: 'HODs compiling Criterion 3 OBE reports.',
    },
    {
      id: 'mail-2',
      refNo: 'IN-2026-105',
      direction: 'INWARD',
      date: '2026-12-23',
      organization: 'State Higher Education Council',
      subject: 'Student Fee Grant Verification List for AY 2026-27',
      assignedDesk: 'Accounts Office',
      replyDueDate: '2026-12-30',
      status: 'OPEN',
      notes: 'Match application numbers against student ledger.',
    },
    {
      id: 'mail-3',
      refNo: 'OUT-2026-089',
      direction: 'OUTWARD',
      date: '2026-12-20',
      organization: 'Affiliating University Exam Branch',
      subject: 'Semester-V External Exam Seating Capacity & Invigilator List',
      assignedDesk: 'Exam Cell (Prof. K. Srinivasulu)',
      replyDueDate: '2026-12-22',
      status: 'REPLIED',
      notes: 'Dispatched with signed room plans.',
    },
  ];

  const internships: StudentInternship[] = [
    {
      id: 'int-1',
      studentId: 'stu-1',
      organization: 'Zoho Corporation',
      roleTitle: 'Software Engineering Intern',
      startDate: '2026-12-01',
      endDate: '2027-02-28',
      industryMentor: 'Karthik Subramanian',
      facultyGuideId: 'emp-1',
      visitNotes: 'Mid-term check done; student building REST API module.',
      evaluationGrade: 'A+',
      status: 'ACTIVE',
    },
    {
      id: 'int-2',
      studentId: 'stu-5',
      organization: 'L&T Core Engineering',
      roleTitle: 'Embedded Systems Trainee',
      startDate: '2026-11-15',
      endDate: '2027-01-31',
      industryMentor: 'Prakash Deshmukh',
      facultyGuideId: 'emp-4',
      visitNotes: 'Lab safety & PCB testing phase completed on time.',
      evaluationGrade: 'A',
      status: 'EVALUATED',
    },
    {
      id: 'int-3',
      studentId: 'stu-6',
      organization: 'Ashok Leyland Technical Centre',
      roleTitle: 'CAD & Thermal Testing Trainee',
      startDate: '2026-12-05',
      endDate: '2027-02-20',
      industryMentor: 'Rajeshwari Natarajan',
      facultyGuideId: 'emp-5',
      visitNotes: 'Completed engine dynamometer safety orientation and CAD assembly.',
      evaluationGrade: 'A',
      status: 'ACTIVE',
    },
    {
      id: 'int-4',
      studentId: 'stu-7',
      organization: 'NCC Infrastructure Projects',
      roleTitle: 'Site Structural QA Intern',
      startDate: '2026-11-20',
      endDate: '2027-01-25',
      industryMentor: 'Sridhar Rao K',
      facultyGuideId: 'emp-6',
      visitNotes: 'Cube testing and reinforcement bar inspection logs verified.',
      evaluationGrade: 'A+',
      status: 'COMPLETED',
    },
    {
      id: 'int-5',
      studentId: 'stu-8',
      organization: 'ABB Power Grids India',
      roleTitle: 'Substation Protection Trainee',
      startDate: '2026-12-02',
      endDate: '2027-02-15',
      industryMentor: 'Vijaya Lakshmi N',
      facultyGuideId: 'emp-7',
      visitNotes: 'Relay coordination simulations approved by site engineer.',
      evaluationGrade: 'A',
      status: 'ACTIVE',
    },
  ];

  const studentProjects: StudentProject[] = [
    {
      id: 'prj-1',
      title: 'Solar-Powered Smart Irrigation & Soil Sensor Grid',
      departmentId: 'dept-ece',
      studentIds: ['stu-4', 'stu-5'],
      facultyGuideId: 'emp-4',
      milestone: 'MID_EVAL',
      abstract: 'Low-power IoT telemetry nodes controlling drip valves using real-time soil moisture readings.',
      score: 88,
    },
    {
      id: 'prj-2',
      title: 'Automated Campus Energy & Classroom Occupancy Dashboard',
      departmentId: 'dept-cse',
      studentIds: ['stu-1', 'stu-2'],
      facultyGuideId: 'emp-1',
      milestone: 'IN_REVIEW',
      abstract: 'Tracks classroom fan/AC runtime against timetable periods to cut wasted campus power.',
      score: 92,
    },
    {
      id: 'prj-3',
      title: 'Low-Cost Recycled Concrete Structural Block Testing',
      departmentId: 'dept-civil',
      studentIds: ['stu-7', 'stu-8'],
      facultyGuideId: 'emp-6',
      milestone: 'MID_EVAL',
      abstract: 'Compressive strength trials comparing fly-ash and recycled aggregate mixes.',
      score: 84,
    },
    {
      id: 'prj-4',
      title: 'Regenerative Braking Test Rig for Two-Wheeler EVs',
      departmentId: 'dept-mech',
      studentIds: ['stu-6', 'stu-9'],
      facultyGuideId: 'emp-5',
      milestone: 'IN_REVIEW',
      abstract: 'Bench-scale flywheel rig measuring battery recovery efficiency during urban braking.',
      score: 86,
    },
    {
      id: 'prj-5',
      title: 'Microgrid Harmonic Filter & Smart Load Balancer',
      departmentId: 'dept-eee',
      studentIds: ['stu-10', 'stu-11'],
      facultyGuideId: 'emp-7',
      milestone: 'FINAL_DONE',
      abstract: 'Active power filter prototype reducing harmonic distortion below 3% under nonlinear lab loads.',
      score: 91,
    },
  ];

  const committees: GovernanceCommittee[] = [
    {
      id: 'com-1',
      name: 'Campus Safety & Anti-Bullying Committee',
      category: 'SAFETY',
      chairName: 'Dr. Ramesh Babu',
      members: [
        'Dr. Ramesh Babu (CSE HOD, Chair)',
        'Prof. Lakshmi Narayana (ECE HOD)',
        'Smt. Sujatha Reddy (Girls Hostel Warden)',
        'Sri Raghuveer Singh (Boys Hostel Warden)',
        'Ananya Reddy (CSE Student Rep)',
      ],
      showOnWebsite: true,
      meetings: [
        {
          id: 'mtg-1',
          date: '2026-12-10',
          summary: 'Reviewed hostel night check logs, campus lighting, and helpline signage.',
          actionTaken: 'Added 24x7 emergency phone numbers on all notice boards and hostel blocks.',
        },
      ],
    },
    {
      id: 'com-2',
      name: 'Equal Opportunity & Ethics Cell',
      category: 'ETHICS',
      chairName: 'Prof. Padmavathi Devi',
      members: [
        'Prof. Padmavathi Devi (Civil HOD, Chair)',
        'Smt. P. Sujatha Kumari (HR Manager)',
        'Adv. K. Janaki Ram (External Legal Advisor)',
        'Prof. Swathi Krishnan (Senior Faculty)',
      ],
      showOnWebsite: true,
      meetings: [
        {
          id: 'mtg-2',
          date: '2026-11-28',
          summary: 'Conducted semester awareness workshop on respectful workplace and campus conduct.',
          actionTaken: 'Published confidential reporting desk link on ERP and Public Website.',
        },
      ],
    },
    {
      id: 'com-3',
      name: 'Internal Quality Assurance Cell (IQAC)',
      category: 'QUALITY',
      chairName: 'Dr. S. Venkateswara Rao',
      members: [
        'Dr. S. Venkateswara Rao (Principal, Chair)',
        'Prof. K. Srinivasulu (Controller of Examinations)',
        'Dr. Suresh Kumar (MECH HOD)',
        'Dr. Venkataramana Murthy (EEE HOD)',
        'Pranav Kulkarni (Alumni Representative, 2023)',
      ],
      showOnWebsite: true,
      meetings: [
        {
          id: 'mtg-3',
          date: '2026-12-18',
          summary: 'Audited syllabus completion rates, CO-PO attainment targets, and lab equipment uptime.',
          actionTaken: 'Approved 2 new oscilloscopes for VLSI Lab via Stores Purchase Order.',
        },
      ],
    },
  ];

  const campusEvents: CampusEvent[] = [
    {
      id: 'evt-1',
      title: 'Annual Tech & Innovation Hackathon 2027',
      category: 'WORKSHOP',
      date: '2027-01-24',
      coordinator: 'Dr. Ramesh Babu',
      budget: 25000,
      participantStudentIds: ['stu-1', 'stu-2', 'stu-4', 'stu-5'],
      showOnWebsite: true,
      notes: '24-hour hardware and software build sprint open to all branches.',
    },
    {
      id: 'evt-2',
      title: 'Community Blood Donation & Green Campus Drive',
      category: 'SERVICE',
      date: '2027-01-10',
      coordinator: 'Smt. R. Annapurna',
      budget: 8000,
      participantStudentIds: ['stu-1', 'stu-3', 'stu-6'],
      showOnWebsite: true,
      notes: '200 saplings planted along north walkway with local red cross camp.',
    },
    {
      id: 'evt-3',
      title: 'Inter-Department Athletics & Volleyball Cup',
      category: 'SPORTS',
      date: '2027-02-06',
      coordinator: 'Sri K. Pratap Varma',
      budget: 18000,
      participantStudentIds: ['stu-2', 'stu-6', 'stu-7'],
      showOnWebsite: true,
      notes: 'Annual campus sports meet on Main Ground.',
    },
  ];

  const facilityBookings: FacilityBooking[] = [
    {
      id: 'bk-1',
      facilityName: 'Main Auditorium',
      date: '2027-01-16',
      timeSlot: '10:00 - 12:30',
      bookedByName: 'Sri Vikramaditya Sen',
      bookedByRole: 'Placement',
      purpose: 'TCS Digital Pre-Placement Talk',
      equipmentNeeded: ['Projector', 'Mic / Sound', 'Stage Seating'],
      status: 'BOOKED',
    },
    {
      id: 'bk-2',
      facilityName: 'Seminar Hall A',
      date: '2027-01-18',
      timeSlot: '14:00 - 16:00',
      bookedByName: 'Dr. Ramesh Babu',
      bookedByRole: 'HOD',
      purpose: 'Final-Year Capstone Project Mid-Review',
      equipmentNeeded: ['Projector', 'Video Call'],
      status: 'BOOKED',
    },
    {
      id: 'bk-3',
      facilityName: 'Campus Guest Van',
      date: '2027-01-24',
      timeSlot: '08:00 - 17:00',
      bookedByName: 'Smt. M. Deepika Rani',
      bookedByRole: 'Admissions',
      purpose: 'Industry Judge & Guest Pickup for Hackathon',
      equipmentNeeded: ['Driver Assigned'],
      status: 'BOOKED',
    },
  ];

  const alertLogs: AlertDispatchLog[] = [
    {
      id: 'alrt-1',
      channel: 'WHATSAPP',
      audience: 'Low Attendance Students (<75%)',
      recipientCount: 14,
      message: 'Attendance warning sent to guardians ahead of Semester-V exams.',
      sentAt: '2026-12-23T16:20:00Z',
    },
    {
      id: 'alrt-2',
      channel: 'EMAIL',
      audience: 'Pending Fee Reminders',
      recipientCount: 28,
      message: 'Friendly reminder: Clear student-share fee dues online before Dec 26.',
      sentAt: '2026-12-22T10:15:00Z',
    },
  ];

  const websiteConfig: WebsiteConfig = {
    published: true,
    customDomain: 'www.svpei.edu.in',
    theme: 'CLASSIC_TEAL',
    tagline: 'Practical Engineering, Transparent Academics & Career-Ready Graduates',
    aboutText:
      'An accredited multi-disciplinary institute dedicated to hands-on engineering labs, industry mentorship, fair scholarships, and strong campus placements across global employers.',
    contactEmail: 'admissions@svpei.edu.in',
    contactPhone: '+91 877 224 8810',
    address: 'Campus Knowledge Park, Tirupati, Andhra Pradesh 517502',
    admissionsOpen: true,
    showPlacements: true,
    showFeeSummary: true,
    showPublicTenders: true,
    heroBannerStyle: 'CAMPUS',
  };

  const placementDrives: PlacementDrive[] = [
    { id: 'drv-1', companyName: 'TCS Digital & Ninja', roleTitle: 'Assistant Systems Engineer', driveDate: '2027-01-18', packageLpa: 7.0, minCgpa: 7.5, maxBacklogs: 0, eligibleDepartmentIds: ['dept-cse', 'dept-ece'] },
    { id: 'drv-2', companyName: 'L&T Core Engineering', roleTitle: 'Graduate / Diploma Engineer Trainee', driveDate: '2027-01-24', packageLpa: 5.8, minCgpa: 7.0, maxBacklogs: 0, eligibleDepartmentIds: ['dept-ece', 'dept-mech', 'dept-civil', 'dept-eee'] },
    { id: 'drv-3', companyName: 'Zoho Corporation, Chennai', roleTitle: 'Software Developer (Product)', driveDate: '2027-02-02', packageLpa: 8.4, minCgpa: 7.8, maxBacklogs: 0, eligibleDepartmentIds: ['dept-cse', 'dept-ece', 'dept-eee'] },
    { id: 'drv-4', companyName: 'Infosys Specialist Programmer', roleTitle: 'Systems & Cloud Engineer', driveDate: '2027-02-09', packageLpa: 6.5, minCgpa: 7.2, maxBacklogs: 0, eligibleDepartmentIds: ['dept-cse', 'dept-ece', 'dept-eee', 'dept-mech'] },
    { id: 'drv-5', companyName: 'Qualcomm India (Hyderabad)', roleTitle: 'Associate SoC Verification Engineer', driveDate: '2027-02-14', packageLpa: 12.5, minCgpa: 8.5, maxBacklogs: 0, eligibleDepartmentIds: ['dept-ece', 'dept-eee', 'dept-cse'] },
    { id: 'drv-6', companyName: 'Shapoorji Pallonji Infra', roleTitle: 'Site Planning & Structural Trainee', driveDate: '2027-02-20', packageLpa: 5.2, minCgpa: 6.8, maxBacklogs: 1, eligibleDepartmentIds: ['dept-civil', 'dept-mech'] },
  ];

  const placementApplications: PlacementApplication[] = [
    { id: 'pa-1', driveId: 'drv-1', studentId: 'stu-1', status: 'SHORTLISTED' },
    { id: 'pa-2', driveId: 'drv-1', studentId: 'stu-5', status: 'OFFERED' },
    { id: 'pa-3', driveId: 'drv-2', studentId: 'stu-6', status: 'APPLIED' },
  ];
  const appStatuses: PlacementApplication['status'][] = ['APPLIED', 'SHORTLISTED', 'OFFERED', 'REJECTED'];
  const seenPairs = new Set<string>(['drv-1:stu-1', 'drv-1:stu-5', 'drv-2:stu-6']);
  let paIdx = 4;
  for (let i = 6; i < students.length && placementApplications.length < 65; i += 4) {
    const stu = students[i];
    if (stu.semester < 5 || stu.status !== 'ACTIVE') continue;
    const drive = placementDrives.find(
      (d) =>
        d.eligibleDepartmentIds.includes(stu.departmentId) &&
        stu.cgpa >= d.minCgpa &&
        stu.backlogs <= d.maxBacklogs &&
        !seenPairs.has(`${d.id}:${stu.id}`)
    );
    if (!drive) continue;
    seenPairs.add(`${drive.id}:${stu.id}`);
    placementApplications.push({
      id: `pa-${paIdx++}`,
      driveId: drive.id,
      studentId: stu.id,
      status: appStatuses[paIdx % appStatuses.length],
    });
  }

  const alumni: AlumniRecord[] = [
    { id: 'al-1', fullName: 'Pranav Kulkarni', graduationYear: 2023, departmentId: 'dept-cse', company: 'Zoho Corp, Chennai', role: 'Member Technical Staff', mentorshipAvailable: true },
    { id: 'al-2', fullName: 'Sneha Vemuri', graduationYear: 2022, departmentId: 'dept-ece', company: 'Qualcomm India, Hyderabad', role: 'SoC Verification Engineer', mentorshipAvailable: true },
    { id: 'al-3', fullName: 'Sandeep Reddy K', graduationYear: 2021, departmentId: 'dept-cse', company: 'Microsoft IDC, Hyderabad', role: 'Software Engineer II', mentorshipAvailable: true },
    { id: 'al-4', fullName: 'Harika Chowdary', graduationYear: 2024, departmentId: 'dept-cse', company: 'TCS Digital, Bengaluru', role: 'Full-Stack Developer', mentorshipAvailable: true },
    { id: 'al-5', fullName: 'Vamsi Krishna P', graduationYear: 2020, departmentId: 'dept-mech', company: 'L&T Heavy Engineering, Hazira', role: 'Senior Design Engineer', mentorshipAvailable: true },
    { id: 'al-6', fullName: 'Deepika Naidu', graduationYear: 2023, departmentId: 'dept-ece', company: 'Texas Instruments, Bengaluru', role: 'Analog Validation Engineer', mentorshipAvailable: true },
    { id: 'al-7', fullName: 'Mahesh Babu G', graduationYear: 2022, departmentId: 'dept-civil', company: 'L&T Construction, Chennai', role: 'Structural Planning Lead', mentorshipAvailable: false },
    { id: 'al-8', fullName: 'Sowmya Sastry', graduationYear: 2024, departmentId: 'dept-eee', company: 'ABB Power Grids, Bengaluru', role: 'Protection & Relay Engineer', mentorshipAvailable: true },
    { id: 'al-9', fullName: 'Karthik Varma', graduationYear: 2021, departmentId: 'dept-cse', company: 'Amazon AWS, Hyderabad', role: 'Cloud Support Engineer', mentorshipAvailable: true },
    { id: 'al-10', fullName: 'Niharika Goud', graduationYear: 2023, departmentId: 'dept-ece', company: 'Intel India, Bengaluru', role: 'RTL Design Engineer', mentorshipAvailable: true },
    { id: 'al-11', fullName: 'Ravi Teja M', graduationYear: 2019, departmentId: 'dept-mech', company: 'Tata Motors, Pune', role: 'EV Powertrain Engineer', mentorshipAvailable: true },
    { id: 'al-12', fullName: 'Bhargavi Rao', graduationYear: 2022, departmentId: 'dept-civil', company: 'NCC Infrastructure, Hyderabad', role: 'Project Controls Engineer', mentorshipAvailable: false },
    { id: 'al-13', fullName: 'Akhil Deshmukh', graduationYear: 2024, departmentId: 'dept-cse', company: 'Infosys SP, Mysuru', role: 'Specialist Programmer', mentorshipAvailable: true },
    { id: 'al-14', fullName: 'Tejaswini Iyer', graduationYear: 2021, departmentId: 'dept-eee', company: 'Siemens Energy, Gurgaon', role: 'SCADA Systems Engineer', mentorshipAvailable: true },
    { id: 'al-15', fullName: 'Lokesh Sharma', graduationYear: 2020, departmentId: 'dept-cse', company: 'Oracle India, Bengaluru', role: 'Senior Database Engineer', mentorshipAvailable: true },
    { id: 'al-16', fullName: 'Pravalika Reddy', graduationYear: 2023, departmentId: 'dept-ece', company: 'Bosch Global Software', role: 'Automotive Embedded Dev', mentorshipAvailable: true },
    { id: 'al-17', fullName: 'Gopi Krishna V', graduationYear: 2022, departmentId: 'dept-mech', company: 'Ashok Leyland, Chennai', role: 'Quality Assurance Lead', mentorshipAvailable: false },
    { id: 'al-18', fullName: 'Chaitanya Nair', graduationYear: 2024, departmentId: 'dept-civil', company: 'Shapoorji Pallonji', role: 'Graduate Engineer Trainee', mentorshipAvailable: true },
    { id: 'al-19', fullName: 'Manasa Pillai', graduationYear: 2023, departmentId: 'dept-eee', company: 'Schneider Electric, Hyderabad', role: 'Automation Engineer', mentorshipAvailable: true },
    { id: 'al-20', fullName: 'Abhinav Joshi', graduationYear: 2021, departmentId: 'dept-cse', company: 'Deloitte USI, Hyderabad', role: 'Cyber Risk Consultant', mentorshipAvailable: true },
    { id: 'al-21', fullName: 'Spandana Babu', graduationYear: 2022, departmentId: 'dept-cse', company: 'ServiceNow, Hyderabad', role: 'Application Developer', mentorshipAvailable: true },
    { id: 'al-22', fullName: 'Dinesh Prasad', graduationYear: 2020, departmentId: 'dept-ece', company: 'ISRO SDSC SHAR, Sriharikota', role: 'Technical Assistant (Telemetry)', mentorshipAvailable: true },
    { id: 'al-23', fullName: 'Gayathri Verma', graduationYear: 2024, departmentId: 'dept-mech', company: 'Hyundai Motor India, Chennai', role: 'Production Engineer', mentorshipAvailable: false },
    { id: 'al-24', fullName: 'Tarun Kumar R', graduationYear: 2023, departmentId: 'dept-eee', company: 'APTRANSCO Tirupati', role: 'Assistant Engineer (Substation)', mentorshipAvailable: true },
  ];

  const grievances: Grievance[] = [
    { id: 'grv-1', reportedBy: '24CSE003 (Divya Sree M)', category: 'Infrastructure', description: 'Projector HDMI cable in Lecture Hall LH-502 intermittently disconnects during DBMS lab demos.', status: 'UNDER_REVIEW', actionTaken: 'Assigned to IT Maintenance cell; replacement cable requisitioned from Stores.', createdAt: '2026-12-22' },
    { id: 'grv-2', reportedBy: '24ECE019 (Student Council)', category: 'Hostel', description: 'Hot water solar heater pressure is low on 3rd floor of Godavari Boys Block after 7:15 AM.', status: 'UNDER_REVIEW', actionTaken: 'Warden inspected manifold valve; plumber scheduled for Dec 25 morning.', createdAt: '2026-12-21' },
    { id: 'grv-3', reportedBy: '25MECH042 (B-Section Rep)', category: 'Academic', description: 'Request extra CAD/CAM lab open hours on Saturday mornings prior to external practicals.', status: 'RESOLVED', actionTaken: 'MECH HOD approved Saturday 9:30 AM – 1:00 PM open lab supervised by Sri Gopal Krishna.', createdAt: '2026-12-19' },
    { id: 'grv-4', reportedBy: '24CSE068 (Parent Portal)', category: 'Fees', description: 'UTR 435190812992 paid via UPI took 10 minutes to appear on fee receipt history.', status: 'RESOLVED', actionTaken: 'Accounts Officer verified bank passbook entry and issued digital receipt RCT-2026-1142.', createdAt: '2026-12-18' },
    { id: 'grv-5', reportedBy: '25CIVIL014 (Class Rep)', category: 'Infrastructure', description: 'Drinking water cooler near Civil Block ground floor needs RO filter cartridge replacement.', status: 'RESOLVED', actionTaken: 'AquaPure RO technician replaced sediment & carbon cartridges on Dec 22.', createdAt: '2026-12-17' },
    { id: 'grv-6', reportedBy: '24EEE027 (Student)', category: 'Academic', description: 'Library needs 5 additional reference copies of Hadi Saadat Power System Analysis before exams.', status: 'OPEN', actionTaken: 'Assigned to Dr. Saraswathi Devi (Chief Librarian) for urgent book procurement.', createdAt: '2026-12-23' },
    { id: 'grv-7', reportedBy: '26CSE081 (First Year)', category: 'Hostel', description: 'Wi-Fi access point in Narmada Girls Block Wing-B drops signal during evening study hours.', status: 'UNDER_REVIEW', actionTaken: 'Sri R. Rajasekhar relocating dual-band ceiling AP to corridor center.', createdAt: '2026-12-23' },
    { id: 'grv-8', reportedBy: '24MECH033 (Student)', category: 'Infrastructure', description: 'Bus Route 05 seats are nearly full near Yerpedu stop during exam weeks.', status: 'OPEN', actionTaken: 'Logged with Transport Office (Sri P. Ramana Reddy) to add relief shuttle during exam week.', createdAt: '2026-12-24' },
    { id: 'grv-9', reportedBy: '23ECE088 (Final Year)', category: 'Academic', description: 'Request mock technical interview slot with Qualcomm alumni mentor prior to Feb drive.', status: 'RESOLVED', actionTaken: 'Sri Vikramaditya Sen scheduled alumni mentorship session with Sneha Vemuri on Jan 11.', createdAt: '2026-12-16' },
    { id: 'grv-10', reportedBy: '25EEE012 (Student)', category: 'Fees', description: 'Apply state merit scholarship ₹5,000 concession on Semester-V tuition ledger.', status: 'RESOLVED', actionTaken: 'Smt. Hemalatha Rao verified sanction memo and updated concession in Fees & Finance.', createdAt: '2026-12-15' },
  ];

  // 13. SETTINGS & BACKUP: IMMUTABLE AUDIT LOGS
  const auditLogs: AuditLog[] = [
    { id: 'aud-1', actorRole: 'Accounts', moduleWing: 'WING_4', action: 'FEE_PAYMENT_RECORDED', entityTable: 'fee_payments', entityId: 'pay-1', summary: 'Collected ₹42,000 from Ananya Reddy (24CSE001) via RAZORPAY · Receipt RCT-2026-1001', newValues: { amountPaid: 42000, receiptNo: 'RCT-2026-1001' }, createdAt: '2026-12-24T09:15:00Z' },
    { id: 'aud-2', actorRole: 'HOD', moduleWing: 'WING_3', action: 'EXAM_MARKS_MODERATED', entityTable: 'exam_marks', entityId: 'mk-1', summary: 'Moderated CS501 marks for 560 students — Batch pass rate 94.6%, avg score 76.2%', newValues: { batchSize: 560, scheduleId: 'sch-1' }, createdAt: '2026-12-24T08:40:00Z' },
    { id: 'aud-3', actorRole: 'Principal', moduleWing: 'WING_5', action: 'PAYROLL_RUN_EXECUTED', entityTable: 'payroll_runs', entityId: '2026-12', summary: 'Processed December 2026 payroll for 42 active faculty & non-teaching staff', newValues: { staffCount: 42, payMonth: '2026-12' }, createdAt: '2026-12-23T17:20:00Z' },
    { id: 'aud-4', actorRole: 'Super Admin', moduleWing: 'WING_1', action: 'STUDENTS_BULK_IMPORTED', entityTable: 'students', entityId: 'batch-560', summary: 'Synchronized 560 enrolled students across CSE, ECE, MECH, CIVIL & EEE with APAAR/ABC IDs', createdAt: '2026-12-23T15:10:00Z' },
    { id: 'aud-5', actorRole: 'Faculty', moduleWing: 'WING_2', action: 'ATTENDANCE_MARKED', entityTable: 'student_attendance', entityId: 'sub-cs501-2026-12-20-P1', summary: 'Saved daily attendance for CSE Sem 5 (140 students) and sent shortage alerts to Notices', createdAt: '2026-12-23T11:05:00Z' },
    { id: 'aud-6', actorRole: 'Accounts', moduleWing: 'WING_4', action: 'TALLY_XML_EXPORTED', entityTable: 'ledger_expenses', entityId: 'exp-batch-12', summary: 'Exported 7 approved expense vouchers + 495 fee receipts to TallyPrime XML format', createdAt: '2026-12-22T16:45:00Z' },
    { id: 'aud-7', actorRole: 'HOD', moduleWing: 'WING_2', action: 'TIMETABLE_GENERATED', entityTable: 'timetable_slots', entityId: 'all-depts', summary: 'Auto-generated clash-free weekly timetables (150 periods) across all 5 engineering departments', createdAt: '2026-12-22T14:15:00Z' },
    { id: 'aud-8', actorRole: 'Principal', moduleWing: 'WING_5', action: 'LEAVE_STATUS_UPDATED', entityTable: 'employee_leaves', entityId: 'lv-3', summary: 'Approved ML leave for Smt. Anitha Chowdary (FAC-ECE-03) and flagged Timetable substitution', createdAt: '2026-12-22T10:30:00Z' },
    { id: 'aud-9', actorRole: 'Accounts', moduleWing: 'WING_4', action: 'UPI_VPA_UPDATED', entityTable: 'workspace_config', entityId: 'tenant-svpei', summary: 'Configured zero-MDR direct UPI QR handle svpei.fees@sbi for student fee collection', createdAt: '2026-12-21T16:00:00Z' },
    { id: 'aud-10', actorRole: 'Super Admin', moduleWing: 'WING_7', action: 'PLACEMENT_DRIVE_PUBLISHED', entityTable: 'placement_drives', entityId: 'drv-5', summary: 'Published Qualcomm India campus placement drive (12.5 LPA) for ECE/EEE/CSE', createdAt: '2026-12-21T12:20:00Z' },
    { id: 'aud-11', actorRole: 'HOD', moduleWing: 'WING_3', action: 'OBE_ATTAINMENT_COMPUTED', entityTable: 'obe_outcomes', entityId: 'co-1', summary: 'Verified NBA SAR Criterion 3 CO-PO attainment (80% Direct + 20% Indirect) for CS501', createdAt: '2026-12-20T15:50:00Z' },
    { id: 'aud-12', actorRole: 'Super Admin', moduleWing: 'WING_6', action: 'EWASTE_DISPOSAL_LOGGED', entityTable: 'store_items', entityId: 'st-16', summary: 'Marked 16 spent 12V UPS batteries as EWASTE_DISPOSED via CPCB authorized recycler', createdAt: '2026-12-20T11:10:00Z' },
  ];

  return {
    tenants: [
      {
        id: 'tenant-svpei',
        name: 'Sri Venkateswara Polytechnic & Engineering Institute',
        shortCode: 'SVPEI',
        subdomain: 'svpei.classturn.edu',
        city: 'Tirupati, Andhra Pradesh',
        countryName: 'India',
        regionCode: 'IN',
        currencyCode: 'INR',
        locale: 'en-IN',
        callingCode: '91',
        gradingScale: 'GPA_10',
        accreditationFramework: 'NBA_NAAC',
        studentIdLabel: 'APAAR / National ID',
        affiliation: 'AICTE · SBTET · NBA Accredited',
        instituteType: 'POLYTECHNIC',
        accentHex: '#167c73',
        academicYear: '2026-27',
        isActive: true,
      },
      {
        id: 'tenant-deccan',
        name: 'Deccan Institute of Technology & Sciences',
        shortCode: 'DITS',
        subdomain: 'deccan.classturn.edu',
        city: 'Hyderabad, Telangana',
        countryName: 'India',
        regionCode: 'IN',
        currencyCode: 'INR',
        locale: 'en-IN',
        callingCode: '91',
        gradingScale: 'GPA_10',
        accreditationFramework: 'NBA_NAAC',
        studentIdLabel: 'APAAR / National ID',
        affiliation: 'JNTUH · NAAC A+ · NIRF Band 151-200',
        instituteType: 'ENGINEERING',
        accentHex: '#0F766E',
        academicYear: '2026-27',
        isActive: true,
      },
      {
        id: 'tenant-gits',
        name: 'Global Institute of Technology & Sciences',
        shortCode: 'GITS',
        subdomain: 'gits.classturn.edu',
        city: 'Boston, MA, USA',
        countryName: 'United States',
        regionCode: 'US',
        currencyCode: 'USD',
        locale: 'en-US',
        callingCode: '1',
        gradingScale: 'GPA_4',
        accreditationFramework: 'ABET',
        studentIdLabel: 'NCES / National ID',
        affiliation: 'ABET Accredited · Higher Learning Commission',
        instituteType: 'UNIVERSITY',
        accentHex: '#167c73',
        academicYear: '2026-27',
        isActive: true,
      },
      {
        id: 'tenant-ocet',
        name: 'Oxford College of Engineering & Technology',
        shortCode: 'OCET',
        subdomain: 'ocet.classturn.edu',
        city: 'London, United Kingdom',
        countryName: 'United Kingdom',
        regionCode: 'UK',
        currencyCode: 'GBP',
        locale: 'en-GB',
        callingCode: '44',
        gradingScale: 'UK_HONOURS',
        accreditationFramework: 'QAA',
        studentIdLabel: 'ULN / HESA ID',
        affiliation: 'QAA Quality Assured · OfS Registered',
        instituteType: 'ENGINEERING',
        accentHex: '#167c73',
        academicYear: '2026-27',
        isActive: true,
      },
    ],
    activeTenantId: 'tenant-svpei',
    activeRole: 'Super Admin',
    upiConfig: {
      vpa: 'svpei.fees@sbi',
      payeeName: 'Sri Venkateswara Polytechnic Institute',
    },
    bankConfig: {
      bankName: 'State Bank of India',
      accountName: 'Sri Venkateswara Polytechnic & Engineering Institute',
      accountOrIban: '39100024001829',
      routingOrSwift: 'SBIN0001024',
      paymentInstructions: 'Transfer directly to the institute account and cite Student Roll No as payment reference.',
    },
    subscriptions: {
      'tenant-svpei': DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({ ...w })),
      'tenant-deccan': DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({
        ...w,
        status: w.wingCode === 'WING_6' ? 'CANCELLED' : 'ACTIVE',
      })),
      'tenant-gits': DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({ ...w })),
      'tenant-ocet': DEFAULT_WING_SUBSCRIPTIONS.map((w) => ({ ...w })),
    },
    departments,
    enquiries,
    admissions,
    students,
    certificates,
    subjects,
    timetableSlots,
    timetableConfig: { ...DEFAULT_TIMETABLE_CONFIG },
    facultyUnavailableKeys: ['emp-1|5|6', 'emp-4|5|6'],
    timetableLocks: {},
    facultyWeeklyTargets: {},
    attendanceRecords,
    assignments,
    lessonPlans,
    assignmentSubmissions,
    studentLeaves,
    exams: [
      {
        id: 'exam-sem5',
        name: 'Semester-V End Examinations (Dec 2026)',
        examType: 'EXTERNAL',
        startDate: '2026-12-28',
        endDate: '2027-01-08',
        minAttendancePct: 75,
        requireFeeClearance: true,
      },
    ],
    examSchedules,
    examMarks,
    examRooms: DEFAULT_EXAM_ROOMS.map((r) => ({ ...r })),
    examBoardHeader: { ...DEFAULT_EXAM_BOARD_HEADER },
    invigilationRatio: 24,
    invigilationBuffer: 1,
    invigilationOverrides: {},
    savedSeatingSessions: {},
    obeOutcomes,
    onlineQuestions,
    backlogRegistrations,
    examRechecks,
    transcriptArchive: students.slice(0, 12).map((st, i) => ({
      id: `arch-2025-${st.id}`,
      studentId: st.id,
      pinOrRollNo: st.pinOrRollNo,
      studentName: st.fullName,
      departmentId: st.departmentId,
      academicYear: '2025-26',
      semester: Math.max(1, st.semester - 1),
      cgpa: Number(Math.max(6.4, st.cgpa - 0.15 + (i % 2) * 0.1).toFixed(2)),
      attendancePct: 86 + (i % 4) * 3,
      outcome: 'PROMOTED',
      subjectGrades: [
        { subjectCode: 'CORE401', subjectName: 'Core Theory Paper I', totalMarks: 84 - (i % 5) * 3, grade: 'A' },
        { subjectCode: 'CORE402', subjectName: 'Applied Systems & Lab', totalMarks: 89 - (i % 4) * 2, grade: 'A+' },
      ],
      archivedAt: '2026-05-18T10:30:00Z',
    })),
    feeStructures,
    feeDues,
    feePayments,
    feeRefunds: [
      {
        id: 'ref-1',
        voucherNo: 'RFV-2026-001',
        studentId: 'stu-4',
        dueId: 'due-4',
        categoryName: 'Merit Scholarship Excess Refund',
        amount: 5000,
        refundMode: 'BANK_TRANSFER',
        referenceNo: 'NEFT26122000841',
        reason: 'National Merit Grant credited after student paid full tuition.',
        refundedAt: '2026-12-20T11:30:00Z',
      },
      {
        id: 'ref-2',
        voucherNo: 'RFV-2026-002',
        studentId: 'stu-5',
        dueId: 'due-5',
        categoryName: 'Hostel Caution Deposit Adjustment',
        amount: 2500,
        refundMode: 'UPI',
        referenceNo: 'UPI435512900412',
        reason: 'Annual hostel room caution deposit adjustment for final-year resident.',
        refundedAt: '2026-12-22T15:10:00Z',
      },
      {
        id: 'ref-3',
        voucherNo: 'RFV-2026-003',
        studentId: 'stu-1',
        dueId: 'due-1',
        categoryName: 'Duplicate Lab Fee Reversal',
        amount: 1500,
        refundMode: 'BANK_TRANSFER',
        referenceNo: 'NEFT26122300918',
        reason: 'Verified duplicate UPI attempt refunded to guardian bank account.',
        refundedAt: '2026-12-23T10:05:00Z',
      },
    ] as FeeRefund[],
    ledgerExpenses,
    scholarships,
    employees,
    employeeLeaves,
    staffAttendance,
    staffShifts,
    payrollRuns,
    libraryBooks,
    hostelRooms,
    hostelRollCalls,
    hostelGatePasses,
    transportRoutes,
    busLogs,
    storeItems,
    vendors,
    materialIndents,
    purchaseOrders,
    campusAssets,
    repairTickets,
    amcSchedules,
    gateVisitors,
    gateMaterials,
    facilityBookings,
    noDuesRecords,
    holidays,
    websiteConfig,
    notices,
    officeMail,
    internships,
    studentProjects,
    committees,
    campusEvents,
    alertLogs,
    placementDrives,
    placementApplications,
    alumni,
    grievances,
    auditLogs,
  };
}
