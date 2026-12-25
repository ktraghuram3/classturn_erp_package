import {
  AdmissionApplication,
  AlumniRecord,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  CertificateType,
  Department,
  Employee,
  EmployeeLeave,
  Enquiry,
  EnquiryStage,
  ErpState,
  ExamMark,
  ExamSchedule,
  FeePayment,
  FeeStructure,
  GateVisitor,
  Grievance,
  HostelRoom,
  IssuedCertificate,
  LedgerExpense,
  LibraryBook,
  NoticeCircular,
  ObeCourseOutcome,
  OnlineQuestion,
  PaymentMode,
  PayrollRun,
  PlacementApplication,
  PlacementDrive,
  StoreInventoryItem,
  Student,
  StudentFeeDue,
  Subject,
  TimetableSlot,
  TransportRoute,
  WingSubscription,
} from '../types/erp';
import {
  calculateGradeAndPoint,
  calculatePayrollNet,
  generateClashFreeTimetable,
} from '../utils/erpEngine';
import { DEFAULT_TIMETABLE_CONFIG } from '../utils/timetableSolver';
import { DEFAULT_EXAM_ROOMS } from '../utils/examCellSolver';

export const DEFAULT_WING_SUBSCRIPTIONS: WingSubscription[] = [
  {
    wingCode: 'WING_1',
    title: 'Admissions & Students',
    shortTitle: 'Admissions',
    monthlyPriceInr: 4500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_2',
    title: 'Academics & Classes',
    shortTitle: 'Academics',
    monthlyPriceInr: 5500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_3',
    title: 'Exams & Results',
    shortTitle: 'Exams',
    monthlyPriceInr: 6500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_4',
    title: 'Fees & Finance',
    shortTitle: 'Finance',
    monthlyPriceInr: 5000,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_5',
    title: 'Staff & Payroll',
    shortTitle: 'Staff',
    monthlyPriceInr: 4000,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_6',
    title: 'Campus Services',
    shortTitle: 'Campus',
    monthlyPriceInr: 4500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_7',
    title: 'Notices & Placements',
    shortTitle: 'Notices',
    monthlyPriceInr: 3500,
    status: 'ACTIVE',
    validUntil: '2027-06-30',
  },
  {
    wingCode: 'WING_8',
    title: 'Settings & Backup',
    shortTitle: 'Settings',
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

  // 2. EMPLOYEES (42 realistic faculty, HODs, lab instructors, and non-teaching campus staff)
  const employees: Employee[] = [
    // CSE Faculty (8)
    { id: 'emp-1', employeeCode: 'FAC-CSE-01', fullName: 'Dr. Ramesh Babu', departmentId: 'dept-cse', designation: 'Professor & HOD', joiningDate: '2016-06-15', qualification: 'Ph.D. (CSE), IIT Madras', email: 'ramesh.hod@svpei.edu.in', phone: '+91 98480 90011', basicSalary: 68000, da: 20400, hra: 13600, pf: 1800, pt: 200, tds: 6500, fdpCount: 14, isActive: true },
    { id: 'emp-2', employeeCode: 'FAC-CSE-02', fullName: 'Prof. Swathi Krishnan', departmentId: 'dept-cse', designation: 'Associate Professor', joiningDate: '2019-07-01', qualification: 'M.Tech (CSE), NIT Warangal', email: 'swathi.k@svpei.edu.in', phone: '+91 98480 90012', basicSalary: 52000, da: 15600, hra: 10400, pf: 1800, pt: 200, tds: 3200, fdpCount: 9, isActive: true },
    { id: 'emp-3', employeeCode: 'FAC-CSE-03', fullName: 'Sri Praveen Kumar', departmentId: 'dept-cse', designation: 'Assistant Professor', joiningDate: '2022-08-10', qualification: 'M.Tech (Networks)', email: 'praveen.k@svpei.edu.in', phone: '+91 98480 90013', basicSalary: 42000, da: 12600, hra: 8400, pf: 1800, pt: 200, tds: 1500, fdpCount: 5, isActive: true },
    // ECE HOD (emp-4) and MECH HOD (emp-5) preserved at original IDs
    { id: 'emp-4', employeeCode: 'FAC-ECE-01', fullName: 'Prof. Lakshmi Narayana', departmentId: 'dept-ece', designation: 'Professor & HOD', joiningDate: '2015-06-01', qualification: 'Ph.D. (VLSI), SVU', email: 'lakshmi.ece@svpei.edu.in', phone: '+91 98480 90014', basicSalary: 66000, da: 19800, hra: 13200, pf: 1800, pt: 200, tds: 6100, fdpCount: 16, isActive: true },
    { id: 'emp-5', employeeCode: 'FAC-MECH-01', fullName: 'Dr. Suresh Kumar', departmentId: 'dept-mech', designation: 'Professor & HOD', joiningDate: '2017-01-12', qualification: 'Ph.D. (Thermal Engg)', email: 'suresh.mech@svpei.edu.in', phone: '+91 98480 90015', basicSalary: 64000, da: 19200, hra: 12800, pf: 1800, pt: 200, tds: 5800, fdpCount: 11, isActive: true },
    { id: 'emp-6', employeeCode: 'FAC-CIV-01', fullName: 'Prof. Padmavathi Devi', departmentId: 'dept-civil', designation: 'Professor & HOD', joiningDate: '2016-07-04', qualification: 'Ph.D. (Structural Engg)', email: 'padmavathi.civil@svpei.edu.in', phone: '+91 98480 90016', basicSalary: 65000, da: 19500, hra: 13000, pf: 1800, pt: 200, tds: 5900, fdpCount: 13, isActive: true },
    { id: 'emp-7', employeeCode: 'FAC-EEE-01', fullName: 'Dr. Venkataramana Murthy', departmentId: 'dept-eee', designation: 'Professor & HOD', joiningDate: '2015-08-20', qualification: 'Ph.D. (Power Systems)', email: 'venkat.eee@svpei.edu.in', phone: '+91 98480 90017', basicSalary: 66000, da: 19800, hra: 13200, pf: 1800, pt: 200, tds: 6100, fdpCount: 15, isActive: true },
  ];

  const extraStaffSpecs: Array<{
    code: string;
    name: string;
    deptId: string;
    role: string;
    qual: string;
    basic: number;
    join: string;
  }> = [
    // CSE remaining (5)
    { code: 'FAC-CSE-04', name: 'Dr. Madhavi Latha', deptId: 'dept-cse', role: 'Associate Professor', qual: 'Ph.D. (AI & ML), JNTUA', basic: 54000, join: '2018-06-12' },
    { code: 'FAC-CSE-05', name: 'Sri Kiranmai Reddy', deptId: 'dept-cse', role: 'Assistant Professor', qual: 'M.Tech (Software Engg)', basic: 41000, join: '2021-07-19' },
    { code: 'FAC-CSE-06', name: 'Smt. Deepthi Sastry', deptId: 'dept-cse', role: 'Assistant Professor', qual: 'M.Tech (Data Science)', basic: 40000, join: '2023-06-05' },
    { code: 'FAC-CSE-07', name: 'Sri Naveen Varma', deptId: 'dept-cse', role: 'Assistant Professor', qual: 'M.Tech (Cyber Security)', basic: 39000, join: '2023-08-14' },
    { code: 'LAB-CSE-08', name: 'Sri Balaji Goud', deptId: 'dept-cse', role: 'Senior Lab Technician', qual: 'B.Tech (CSE)', basic: 26000, join: '2019-09-01' },
    // ECE remaining (6)
    { code: 'FAC-ECE-02', name: 'Dr. Srinivasa Rao K', deptId: 'dept-ece', role: 'Associate Professor', qual: 'Ph.D. (Embedded Systems)', basic: 53000, join: '2018-07-02' },
    { code: 'FAC-ECE-03', name: 'Smt. Anitha Chowdary', deptId: 'dept-ece', role: 'Assistant Professor', qual: 'M.Tech (Signal Processing)', basic: 42000, join: '2020-08-18' },
    { code: 'FAC-ECE-04', name: 'Sri Rajeshwar Naidu', deptId: 'dept-ece', role: 'Assistant Professor', qual: 'M.Tech (RF & Microwave)', basic: 41000, join: '2021-06-22' },
    { code: 'FAC-ECE-05', name: 'Smt. Keerthana Iyer', deptId: 'dept-ece', role: 'Assistant Professor', qual: 'M.Tech (VLSI)', basic: 39000, join: '2022-07-11' },
    { code: 'FAC-ECE-06', name: 'Sri Chandrasekhar P', deptId: 'dept-ece', role: 'Assistant Professor', qual: 'M.Tech (Digital Comm)', basic: 38000, join: '2023-06-15' },
    { code: 'LAB-ECE-07', name: 'Sri Mahesh Babu T', deptId: 'dept-ece', role: 'VLSI Lab Instructor', qual: 'Diploma (ECE)', basic: 24500, join: '2018-11-05' },
    // MECH remaining (6)
    { code: 'FAC-MECH-02', name: 'Prof. Venugopal Reddy', deptId: 'dept-mech', role: 'Associate Professor', qual: 'M.Tech (CAD/CAM), IIT-B', basic: 51000, join: '2018-06-18' },
    { code: 'FAC-MECH-03', name: 'Sri Subramanyam Chary', deptId: 'dept-mech', role: 'Assistant Professor', qual: 'M.Tech (Manufacturing)', basic: 41000, join: '2020-07-06' },
    { code: 'FAC-MECH-04', name: 'Sri Harinath Sharma', deptId: 'dept-mech', role: 'Assistant Professor', qual: 'M.Tech (Robotics)', basic: 40000, join: '2021-09-01' },
    { code: 'FAC-MECH-05', name: 'Smt. Lavanya Devi', deptId: 'dept-mech', role: 'Assistant Professor', qual: 'M.Tech (Machine Design)', basic: 39000, join: '2022-08-03' },
    { code: 'LAB-MECH-06', name: 'Sri Tirupathi Rao', deptId: 'dept-mech', role: 'Workshop Superintendent', qual: 'B.Tech (MECH)', basic: 29000, join: '2017-04-10' },
    { code: 'LAB-MECH-07', name: 'Sri Gopal Krishna M', deptId: 'dept-mech', role: 'CNC Machine Instructor', qual: 'Diploma (MECH)', basic: 24000, join: '2020-02-14' },
    // CIVIL remaining (5)
    { code: 'FAC-CIV-02', name: 'Dr. Bhaskar Reddy', deptId: 'dept-civil', role: 'Associate Professor', qual: 'Ph.D. (Geotechnical)', basic: 52000, join: '2019-06-10' },
    { code: 'FAC-CIV-03', name: 'Sri Sudhakar Varma', deptId: 'dept-civil', role: 'Assistant Professor', qual: 'M.Tech (Transportation)', basic: 41000, join: '2021-07-01' },
    { code: 'FAC-CIV-04', name: 'Smt. Vasundhara Nair', deptId: 'dept-civil', role: 'Assistant Professor', qual: 'M.Tech (Environmental)', basic: 39500, join: '2022-06-20' },
    { code: 'FAC-CIV-05', name: 'Sri Raghavendra Joshi', deptId: 'dept-civil', role: 'Assistant Professor', qual: 'M.Tech (Hydraulics)', basic: 38500, join: '2023-07-12' },
    { code: 'LAB-CIV-06', name: 'Sri Anjaneyulu K', deptId: 'dept-civil', role: 'Survey & Concrete Lab Tech', qual: 'Diploma (CIVIL)', basic: 24000, join: '2019-08-15' },
    // EEE remaining (5)
    { code: 'FAC-EEE-02', name: 'Prof. Nageswara Rao', deptId: 'dept-eee', role: 'Associate Professor', qual: 'M.Tech (Power Electronics)', basic: 51000, join: '2018-07-16' },
    { code: 'FAC-EEE-03', name: 'Smt. Sailaja Kulkarni', deptId: 'dept-eee', role: 'Assistant Professor', qual: 'M.Tech (Control Systems)', basic: 41500, join: '2020-06-25' },
    { code: 'FAC-EEE-04', name: 'Sri Kishore Kumar P', deptId: 'dept-eee', role: 'Assistant Professor', qual: 'M.Tech (Renewable Energy)', basic: 40000, join: '2022-07-04' },
    { code: 'FAC-EEE-05', name: 'Sri Manohar Sastry', deptId: 'dept-eee', role: 'Assistant Professor', qual: 'M.Tech (High Voltage)', basic: 38500, join: '2023-06-19' },
    { code: 'LAB-EEE-06', name: 'Sri Venkateswarlu N', deptId: 'dept-eee', role: 'Electrical Machines Lab Tech', qual: 'Diploma (EEE)', basic: 24500, join: '2019-10-08' },
    // Campus Administration, Placement, Library, Accounts, Hostels (8)
    { code: 'ADM-OFF-01', name: 'Sri K. Narayana Swamy', deptId: 'dept-cse', role: 'Administrative Officer', qual: 'MBA (Operations)', basic: 48000, join: '2016-05-01' },
    { code: 'ACC-FIN-01', name: 'Smt. Hemalatha Rao', deptId: 'dept-cse', role: 'Chief Accounts Officer', qual: 'M.Com, CA (Inter)', basic: 46000, join: '2017-04-01' },
    { code: 'ACC-FIN-02', name: 'Sri Prasad Babu V', deptId: 'dept-ece', role: 'Fee Cashier & Tally Clerk', qual: 'B.Com (Computers)', basic: 28000, join: '2019-06-15' },
    { code: 'LIB-CEN-01', name: 'Dr. Saraswathi Devi', deptId: 'dept-cse', role: 'Chief Librarian', qual: 'Ph.D. (Library Science)', basic: 44000, join: '2016-08-01' },
    { code: 'TPO-PLC-01', name: 'Sri Vikramaditya Sen', deptId: 'dept-cse', role: 'Training & Placement Officer', qual: 'MBA (HR & Corporate)', basic: 50000, join: '2018-09-10' },
    { code: 'ADM-COU-01', name: 'Smt. Kavitha Rao', deptId: 'dept-ece', role: 'Admissions Counselor', qual: 'MBA (Marketing)', basic: 32000, join: '2020-05-12' },
    { code: 'HST-WRD-01', name: 'Smt. Sujatha Reddy', deptId: 'dept-civil', role: 'Girls Hostel Warden', qual: 'M.A. (Sociology)', basic: 27000, join: '2018-07-01' },
    { code: 'HST-WRD-02', name: 'Sri Raghuveer Singh', deptId: 'dept-mech', role: 'Boys Hostel Warden', qual: 'B.Sc., Retd. Subedar', basic: 27500, join: '2017-10-01' },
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
      designation: spec.role,
      joiningDate: spec.join,
      qualification: spec.qual,
      email: `${spec.code.toLowerCase()}@svpei.edu.in`,
      phone: makePhone(rng, 40 + idx),
      basicSalary: spec.basic,
      da,
      hra,
      pf: 1800,
      pt: 200,
      tds,
      fdpCount: spec.code.startsWith('FAC') ? 3 + Math.floor(rng() * 10) : 1 + Math.floor(rng() * 3),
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
    { id: 'stu-1', pinOrRollNo: '24CSE001', apaarId: 'APAAR-8821-4012', abcId: 'ABC-901-223-411', fullName: 'Ananya Reddy', dob: '2006-04-12', gender: 'Female', bloodGroup: 'O+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Srinivas Reddy', guardianPhone: '+91 98480 11223', email: 'ananya.reddy@svpei.edu.in', cgpa: 8.94, backlogs: 0, status: 'ACTIVE' },
    { id: 'stu-2', pinOrRollNo: '24CSE002', apaarId: 'APAAR-8821-4019', abcId: 'ABC-901-223-419', fullName: 'Karthikeya Sharma', dob: '2006-07-09', gender: 'Male', bloodGroup: 'B+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Subrahmanya Sharma', guardianPhone: '+91 98482 33410', email: 'karthikeya.s@svpei.edu.in', cgpa: 8.12, backlogs: 0, status: 'ACTIVE' },
    { id: 'stu-3', pinOrRollNo: '24CSE003', apaarId: 'APAAR-8821-4027', abcId: 'ABC-901-223-427', fullName: 'Divya Sree M', dob: '2006-11-02', gender: 'Female', bloodGroup: 'A+', departmentId: 'dept-cse', semester: 5, section: 'A', guardianName: 'Murali Krishna', guardianPhone: '+91 99490 55821', email: 'divyasree.m@svpei.edu.in', cgpa: 7.45, backlogs: 1, status: 'ACTIVE' },
    { id: 'stu-4', pinOrRollNo: '24ECE001', apaarId: 'APAAR-8821-4104', abcId: 'ABC-901-223-504', fullName: 'Rohan Deshmukh', dob: '2006-02-18', gender: 'Male', bloodGroup: 'AB+', departmentId: 'dept-ece', semester: 5, section: 'A', guardianName: 'Pradeep Deshmukh', guardianPhone: '+91 94408 99123', email: 'rohan.d@svpei.edu.in', cgpa: 8.65, backlogs: 0, status: 'ACTIVE' },
    { id: 'stu-5', pinOrRollNo: '24ECE002', apaarId: 'APAAR-8821-4110', abcId: 'ABC-901-223-510', fullName: 'Meghana Goud', dob: '2006-09-25', gender: 'Female', bloodGroup: 'O-', departmentId: 'dept-ece', semester: 5, section: 'A', guardianName: 'Narasimha Goud', guardianPhone: '+91 98495 66201', email: 'meghana.g@svpei.edu.in', cgpa: 9.18, backlogs: 0, status: 'ACTIVE' },
    { id: 'stu-6', pinOrRollNo: '24MECH001', apaarId: 'APAAR-8821-4208', abcId: 'ABC-901-223-608', fullName: 'Arjun Nair', dob: '2006-01-30', gender: 'Male', bloodGroup: 'B-', departmentId: 'dept-mech', semester: 5, section: 'A', guardianName: 'Gopalakrishnan Nair', guardianPhone: '+91 98481 74209', email: 'arjun.nair@svpei.edu.in', cgpa: 7.82, backlogs: 0, status: 'ACTIVE' },
  ];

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
    for (let i = 0; i < remaining; i++) {
      const deptSeq = dq.existing + i + 1;
      const ratio = i / remaining;
      const semester = ratio < 0.30 ? 5 : ratio < 0.58 ? 3 : ratio < 0.88 ? 1 : 6;
      const yearPrefix = semester === 1 ? '26' : semester === 3 ? '25' : semester === 5 ? '24' : '23';
      const section = deptSeq % 2 === 1 ? 'A' : 'B';
      const isFemale = rng() < 0.44;
      const firstName = isFemale
        ? FEMALE_FIRST_NAMES[Math.floor(rng() * FEMALE_FIRST_NAMES.length)]
        : MALE_FIRST_NAMES[Math.floor(rng() * MALE_FIRST_NAMES.length)];
      const lastName = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
      const guardianFirst = GUARDIAN_FIRST_NAMES[Math.floor(rng() * GUARDIAN_FIRST_NAMES.length)];
      const rollNo = `${yearPrefix}${dq.code}${String(deptSeq).padStart(3, '0')}`;
      const birthYear = semester === 1 ? 2008 : semester === 3 ? 2007 : semester === 5 ? 2006 : 2005;
      const birthMonth = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
      const birthDay = String(1 + Math.floor(rng() * 28)).padStart(2, '0');
      const cgpaRaw = 6.1 + rng() * 3.55;
      const cgpa = Math.round(cgpaRaw * 100) / 100;
      const backlogs = cgpa < 6.7 ? (rng() < 0.5 ? 2 : 1) : cgpa < 7.3 && rng() < 0.25 ? 1 : 0;
      const status: Student['status'] = globalSeq % 70 === 0 ? 'DETAINED' : 'ACTIVE';

      students.push({
        id: `stu-${globalSeq}`,
        pinOrRollNo: rollNo,
        apaarId: `APAAR-88${yearPrefix}-${String(4100 + globalSeq)}`,
        abcId: `ABC-901-${yearPrefix}0-${String(100 + globalSeq)}`,
        fullName: `${firstName} ${lastName}`,
        dob: `${birthYear}-${birthMonth}-${birthDay}`,
        gender: isFemale ? 'Female' : 'Male',
        bloodGroup: BLOOD_GROUPS[globalSeq % BLOOD_GROUPS.length],
        departmentId: dq.deptId,
        semester,
        section,
        guardianName: `${guardianFirst} ${lastName}`,
        guardianPhone: makePhone(rng, globalSeq),
        email: `${rollNo.toLowerCase()}@svpei.edu.in`,
        cgpa,
        backlogs,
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
  const counselors = ['Smt. Kavitha Rao', 'Sri Venkat Prasad', 'Sri K. Narayana Swamy'];
  const enquiries: Enquiry[] = [
    { id: 'enq-1', applicantName: 'Nikhil Varma', phone: '+91 98491 44512', email: 'nikhil.varma@example.in', departmentId: 'dept-cse', source: 'Website', stage: 'QUALIFIED', counselorName: 'Smt. Kavitha Rao', nextFollowupDate: '2026-12-26', notes: 'POLYCET rank 1,840. Interested in CSE hostel seat.', createdAt: '2026-12-18' },
    { id: 'enq-2', applicantName: 'Harshitha Naidu', phone: '+91 97012 88321', email: 'harshitha.n@example.in', departmentId: 'dept-ece', source: 'Walk-in', stage: 'CAMPUS_VISIT', counselorName: 'Sri Venkat Prasad', nextFollowupDate: '2026-12-27', notes: 'Visited VLSI lab with parents; requested fee reimbursement details.', createdAt: '2026-12-20' },
    { id: 'enq-3', applicantName: 'Mohammed Faizan', phone: '+91 90004 22198', email: 'faizan.m@example.in', departmentId: 'dept-mech', source: 'Entrance Exam', stage: 'CONTACTED', counselorName: 'Smt. Kavitha Rao', nextFollowupDate: '2026-12-28', notes: 'Awaiting SSC marks memo verification.', createdAt: '2026-12-21' },
    { id: 'enq-4', applicantName: 'Sai Charan Teja', phone: '+91 94401 77611', email: 'saicharan@example.in', departmentId: 'dept-cse', source: 'Referral', stage: 'NEW', counselorName: 'Sri Venkat Prasad', nextFollowupDate: '2026-12-25', notes: 'Referred by 2024 alumni batch.', createdAt: '2026-12-23' },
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
    { id: 'asgn-5', subjectId: 'sub-ec502', title: 'FIR Low-Pass Filter Design in MATLAB / Octave', description: 'Compare Hamming vs Kaiser window frequency responses for 48 kHz audio sampling.', dueDate: '2027-01-05', maxMarks: 20, submissionsCount: 97, totalStudents: 130 },
    { id: 'asgn-6', subjectId: 'sub-ec503', title: 'ESP32 MQTT Smart Energy Meter Telemetry', description: 'Publish real-time voltage/current JSON frames from simulated ESP32 node.', virtualLabUrl: 'https://labs.classturn.edu/iot/mqtt', dueDate: '2027-01-08', maxMarks: 20, submissionsCount: 112, totalStudents: 130 },
    { id: 'asgn-7', subjectId: 'sub-me501', title: 'Rankine Cycle Thermal Efficiency Optimization', description: 'Evaluate reheat & regeneration stages for a 250 MW coal-fired steam plant.', dueDate: '2027-01-02', maxMarks: 20, submissionsCount: 89, totalStudents: 110 },
    { id: 'asgn-8', subjectId: 'sub-me502', title: 'Helical Gear Tooth Stress Analysis (Lewis Equation)', description: 'Calculate module and face width for a 15 kW industrial gearbox.', dueDate: '2027-01-07', maxMarks: 25, submissionsCount: 82, totalStudents: 110 },
    { id: 'asgn-9', subjectId: 'sub-ce501', title: 'Limit State Design of Two-Way RCC Slab (IS 456)', description: 'Compute reinforcement detailing and deflection check for a 5m x 6m classroom slab.', dueDate: '2027-01-03', maxMarks: 25, submissionsCount: 79, totalStudents: 95 },
    { id: 'asgn-10', subjectId: 'sub-ce502', title: 'Triaxial Shear Test & Bearing Capacity Report', description: 'Determine Terzaghi safe bearing capacity from lab shear-stress readings.', dueDate: '2027-01-09', maxMarks: 20, submissionsCount: 71, totalStudents: 95 },
    { id: 'asgn-11', subjectId: 'sub-ee501', title: 'Gauss-Seidel Load Flow Study for 5-Bus Grid', description: 'Compute bus voltages and slack bus active/reactive power losses.', dueDate: '2027-01-04', maxMarks: 25, submissionsCount: 74, totalStudents: 85 },
    { id: 'asgn-12', subjectId: 'sub-ee502', title: 'Three-Phase PWM Inverter Harmonic Spectrum', description: 'Evaluate THD reduction with sinusoidal PWM modulation index 0.85.', dueDate: '2027-01-10', maxMarks: 20, submissionsCount: 68, totalStudents: 85 },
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

  const examMarks: ExamMark[] = [
    { id: 'mk-1', examScheduleId: 'sch-1', studentId: 'stu-1', marksObtained: 91, grade: 'O', isAbsent: false, moderatedBy: 'Dr. Ramesh Babu' },
    { id: 'mk-2', examScheduleId: 'sch-1', studentId: 'stu-2', marksObtained: 78, grade: 'A', isAbsent: false, moderatedBy: 'Dr. Ramesh Babu' },
    { id: 'mk-3', examScheduleId: 'sch-1', studentId: 'stu-3', marksObtained: 64, grade: 'B+', isAbsent: false },
    { id: 'mk-4', examScheduleId: 'sch-1', studentId: 'stu-4', marksObtained: 85, grade: 'A+', isAbsent: false },
    { id: 'mk-5', examScheduleId: 'sch-1', studentId: 'stu-5', marksObtained: 94, grade: 'O', isAbsent: false },
    { id: 'mk-6', examScheduleId: 'sch-1', studentId: 'stu-6', marksObtained: 72, grade: 'A', isAbsent: false },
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
      moderatedBy: i < 40 ? 'Dr. Ramesh Babu' : undefined,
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

  // 10. WING 5: 14 EMPLOYEE LEAVES + 42 PAYROLL RUNS (DEC 2026)
  const employeeLeaves: EmployeeLeave[] = [
    { id: 'lv-1', employeeId: 'emp-2', leaveType: 'CL', startDate: '2026-12-25', endDate: '2026-12-26', reason: 'Family function in Vijayawada', status: 'HOD_APPROVED' },
    { id: 'lv-2', employeeId: 'emp-3', leaveType: 'ON_DUTY', startDate: '2026-12-28', endDate: '2026-12-29', reason: 'AICTE ATAL FDP Workshop Attendee', status: 'PENDING' },
    { id: 'lv-3', employeeId: 'emp-14', leaveType: 'MEDICAL', startDate: '2026-12-24', endDate: '2026-12-26', reason: 'Viral fever medical rest', status: 'APPROVED', approvedBy: 'Principal' },
    { id: 'lv-4', employeeId: 'emp-20', leaveType: 'ON_DUTY', startDate: '2026-12-27', endDate: '2026-12-28', reason: 'External Practical Examiner at JNTUA', status: 'HOD_APPROVED' },
    { id: 'lv-5', employeeId: 'emp-26', leaveType: 'CL', startDate: '2026-12-29', endDate: '2026-12-29', reason: 'Personal bank documentation', status: 'PENDING' },
    { id: 'lv-6', employeeId: 'emp-31', leaveType: 'EL', startDate: '2026-12-30', endDate: '2027-01-02', reason: 'Year-end family travel', status: 'HOD_APPROVED' },
    { id: 'lv-7', employeeId: 'emp-9', leaveType: 'CL', startDate: '2026-12-18', endDate: '2026-12-19', reason: 'Home shifting', status: 'APPROVED', approvedBy: 'Principal' },
    { id: 'lv-8', employeeId: 'emp-16', leaveType: 'ON_DUTY', startDate: '2026-12-15', endDate: '2026-12-17', reason: 'IEEE Conference Paper Presentation', status: 'APPROVED', approvedBy: 'Principal' },
    { id: 'lv-9', employeeId: 'emp-22', leaveType: 'CL', startDate: '2026-12-22', endDate: '2026-12-22', reason: 'Medical checkup for parent', status: 'APPROVED', approvedBy: 'Principal' },
    { id: 'lv-10', employeeId: 'emp-28', leaveType: 'MEDICAL', startDate: '2026-12-11', endDate: '2026-12-12', reason: 'Migraine recovery', status: 'APPROVED', approvedBy: 'Principal' },
    { id: 'lv-11', employeeId: 'emp-33', leaveType: 'CL', startDate: '2026-12-26', endDate: '2026-12-27', reason: 'Sister wedding preparation', status: 'PENDING' },
    { id: 'lv-12', employeeId: 'emp-36', leaveType: 'CL', startDate: '2026-12-20', endDate: '2026-12-20', reason: 'Urgent domestic work', status: 'REJECTED', approvedBy: 'Principal' },
    { id: 'lv-13', employeeId: 'emp-11', leaveType: 'ON_DUTY', startDate: '2026-12-28', endDate: '2026-12-30', reason: 'SBTET Question Paper Scrutiny', status: 'HOD_APPROVED' },
    { id: 'lv-14', employeeId: 'emp-18', leaveType: 'CL', startDate: '2026-12-29', endDate: '2026-12-30', reason: 'Personal travel', status: 'PENDING' },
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

  const hostelRooms: HostelRoom[] = [];
  for (let i = 1; i <= 10; i++) {
    const occ = i === 1 ? 2 : i % 4 === 0 ? 2 : 3;
    hostelRooms.push({
      id: `hr-g${i}`,
      blockName: 'Narmada Girls Block',
      roomNo: `G-${100 + i}`,
      capacity: 3,
      occupiedCount: occ,
      wardenName: 'Smt. Sujatha Reddy',
      monthlyMessFee: 3800,
    });
  }
  for (let i = 1; i <= 10; i++) {
    const occ = i === 1 ? 3 : i === 2 ? 1 : i % 3 === 0 ? 2 : 3;
    hostelRooms.push({
      id: `hr-b${i}`,
      blockName: 'Godavari Boys Block',
      roomNo: `B-${200 + i}`,
      capacity: 3,
      occupiedCount: occ,
      wardenName: 'Sri Raghuveer Singh',
      monthlyMessFee: 3800,
    });
  }

  const transportRoutes: TransportRoute[] = [
    { id: 'tr-1', routeName: 'Route 01 — Tirupati RTC Bus Stand', vehicleNo: 'AP-03-TE-4412', driverName: 'M. Subramanyam', driverPhone: '+91 98480 41101', capacity: 52, assignedSeats: 48, stops: ['RTC Bus Stand', 'Leela Mahal', 'Alipiri Gate', 'SVPEI Campus'] },
    { id: 'tr-2', routeName: 'Route 02 — Renigunta Junction', vehicleNo: 'AP-03-TE-4419', driverName: 'K. Venkatesh', driverPhone: '+91 98480 41102', capacity: 52, assignedSeats: 44, stops: ['Renigunta Rly Stn', 'Settipalli', 'Karakambadi', 'SVPEI Campus'] },
    { id: 'tr-3', routeName: 'Route 03 — Chandragiri & SVU', vehicleNo: 'AP-03-TE-4425', driverName: 'P. Ramesh Naidu', driverPhone: '+91 98480 41103', capacity: 52, assignedSeats: 41, stops: ['Chandragiri Fort', 'SVU Main Gate', 'MR Palli', 'SVPEI Campus'] },
    { id: 'tr-4', routeName: 'Route 04 — Tiruchanoor & Padmavathi Nagar', vehicleNo: 'AP-03-TE-4431', driverName: 'S. Govindaraj', driverPhone: '+91 98480 41104', capacity: 52, assignedSeats: 49, stops: ['Tiruchanoor Arch', 'Padmavathi Puram', 'AIR Bypass', 'SVPEI Campus'] },
    { id: 'tr-5', routeName: 'Route 05 — Srikalahasti Highway', vehicleNo: 'AP-03-TE-4438', driverName: 'B. Srinivasulu', driverPhone: '+91 98480 41105', capacity: 52, assignedSeats: 37, stops: ['Srikalahasti Bus Stn', 'Yerpedu', 'IIT Tirupati Jn', 'SVPEI Campus'] },
    { id: 'tr-6', routeName: 'Route 06 — Puttur Town Express', vehicleNo: 'AP-03-TE-4444', driverName: 'N. Chandrasekhar', driverPhone: '+91 98480 41106', capacity: 52, assignedSeats: 35, stops: ['Puttur Bypass', 'Vadamalapeta', 'Renigunta Toll', 'SVPEI Campus'] },
    { id: 'tr-7', routeName: 'Route 07 — Korlagunta & Kapila Theertham', vehicleNo: 'AP-03-TE-4452', driverName: 'V. Murali', driverPhone: '+91 98480 41107', capacity: 45, assignedSeats: 42, stops: ['Kapila Theertham', 'KT Road', 'Korlagunta', 'SVPEI Campus'] },
    { id: 'tr-8', routeName: 'Route 08 — Mangalam & Bairagipatteda', vehicleNo: 'AP-03-TE-4460', driverName: 'G. Narasimha', driverPhone: '+91 98480 41108', capacity: 45, assignedSeats: 39, stops: ['Mangalam Quarters', 'Bairagipatteda', 'Ramanuja Circle', 'SVPEI Campus'] },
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
  ];

  const gateVisitors: GateVisitor[] = [
    { id: 'gv-1', visitorName: 'Srinivas Reddy (Parent)', phone: '+91 98480 11223', purpose: 'Meet CSE HOD regarding semester project', hostEmployeeId: 'emp-1', checkInAt: '2026-12-24T09:40:00Z' },
    { id: 'gv-2', visitorName: 'K. Mahesh (AICTE Observer)', phone: '+91 94401 33112', purpose: 'NBA Pre-visit lab verification', hostEmployeeId: 'emp-4', checkInAt: '2026-12-24T10:15:00Z', checkOutAt: '2026-12-24T11:45:00Z' },
    { id: 'gv-3', visitorName: 'Anil Kumar (TCS Campus HR)', phone: '+91 98490 77812', purpose: 'Finalize Jan 18 campus drive auditorium setup', hostEmployeeId: 'emp-38', checkInAt: '2026-12-24T10:30:00Z' },
    { id: 'gv-4', visitorName: 'Subrahmanya Sharma (Parent)', phone: '+91 98482 33410', purpose: 'Fee installment clearance & accounts enquiry', hostEmployeeId: 'emp-35', checkInAt: '2026-12-24T10:55:00Z' },
    { id: 'gv-5', visitorName: 'P. Ramesh (Bharat Scientific)', phone: '+91 97015 44109', purpose: 'Deliver calibrated digital storage oscilloscopes', hostEmployeeId: 'emp-18', checkInAt: '2026-12-24T09:10:00Z', checkOutAt: '2026-12-24T10:20:00Z' },
    { id: 'gv-6', visitorName: 'Dr. S. Vidyasagar (JNTUA)', phone: '+91 94405 19022', purpose: 'Guest lecture on Sustainable Smart Grids', hostEmployeeId: 'emp-7', checkInAt: '2026-12-24T11:05:00Z' },
    { id: 'gv-7', visitorName: 'M. Lakshmi (Parent)', phone: '+91 98661 23874', purpose: 'Girls hostel leave pass sign-off', hostEmployeeId: 'emp-40', checkInAt: '2026-12-24T08:50:00Z', checkOutAt: '2026-12-24T09:35:00Z' },
    { id: 'gv-8', visitorName: 'V. Kranthi (BSNL Engineer)', phone: '+91 94400 88210', purpose: '1 Gbps leased line router optical test', hostEmployeeId: 'emp-12', checkInAt: '2026-12-24T11:20:00Z' },
    { id: 'gv-9', visitorName: 'R. Prasad (Alumni 2021)', phone: '+91 99492 61209', purpose: 'Collect provisional degree transcript', hostEmployeeId: 'emp-34', checkInAt: '2026-12-23T14:10:00Z', checkOutAt: '2026-12-23T15:00:00Z' },
    { id: 'gv-10', visitorName: 'S. Naresh (Tirumala Press)', phone: '+91 98485 51029', purpose: 'Deliver sealed exam answer booklet cartons', hostEmployeeId: 'emp-34', checkInAt: '2026-12-23T11:00:00Z', checkOutAt: '2026-12-23T11:40:00Z' },
    { id: 'gv-11', visitorName: 'D. Kavitha (Parent)', phone: '+91 98494 31900', purpose: 'Admission enquiry for lateral entry ECE', hostEmployeeId: 'emp-39', checkInAt: '2026-12-23T10:15:00Z', checkOutAt: '2026-12-23T11:10:00Z' },
    { id: 'gv-12', visitorName: 'G. Sekhar (APC UPS Tech)', phone: '+91 90008 44129', purpose: 'Quarterly battery health audit in Server Room', hostEmployeeId: 'emp-12', checkInAt: '2026-12-22T15:00:00Z', checkOutAt: '2026-12-22T16:30:00Z' },
    { id: 'gv-13', visitorName: 'K. Venu (AquaPure RO)', phone: '+91 98489 20114', purpose: 'Replace RO membranes in Boys Hostel block', hostEmployeeId: 'emp-41', checkInAt: '2026-12-22T10:00:00Z', checkOutAt: '2026-12-22T12:15:00Z' },
    { id: 'gv-14', visitorName: 'T. Sravan (Qualcomm Recruiter)', phone: '+91 98480 65120', purpose: 'Pre-placement talk coordination for ECE/EEE', hostEmployeeId: 'emp-38', checkInAt: '2026-12-21T11:30:00Z', checkOutAt: '2026-12-21T13:05:00Z' },
  ];

  // 12. WING 7: 12 NOTICES, 6 PLACEMENT DRIVES, 65 APPLICATIONS, 24 ALUMNI, 10 GRIEVANCES
  const notices: NoticeCircular[] = [
    { id: 'not-1', title: 'Semester-V Hall Ticket Clearance Deadline — Dec 26', body: 'Students must maintain at least 75% attendance and clear pending tuition dues before Dec 26, 5:00 PM to download Exam Hall Tickets.', category: 'Exam Notice', targetRoles: ['Student / Parent', 'HOD', 'Faculty'], channel: 'Portal + SMS', publishedAt: '2026-12-22T09:00:00Z' },
    { id: 'not-2', title: 'NBA SAR Criterion 3 CO-PO Attainment Submission', body: 'All Course Coordinators are requested to finalize Direct and Indirect CO-PO attainment sheets in Exams & Results before Dec 29.', category: 'Circular', targetRoles: ['HOD', 'Faculty'], channel: 'Portal + Email', publishedAt: '2026-12-23T11:30:00Z' },
    { id: 'not-3', title: 'Absence Alert: Divya Sree M (24CSE003)', body: 'Cumulative attendance is 60.0% — BELOW 75% HALL TICKET THRESHOLD. Guardian Murali Krishna (+91 99490 55821) notified via WhatsApp.', category: 'Attendance Alert', targetRoles: ['Student / Parent', 'HOD'], channel: 'WhatsApp + SMS', publishedAt: '2026-12-23T16:15:00Z' },
    { id: 'not-4', title: 'TCS Digital & Ninja Pre-Placement Talk — Jan 16', body: 'Eligible CSE & ECE students with CGPA >= 7.5 and 0 backlogs must confirm registration in Placements by Jan 10.', category: 'Event', targetRoles: ['Student / Parent', 'HOD'], channel: 'Portal + Email', publishedAt: '2026-12-21T14:00:00Z' },
    { id: 'not-5', title: 'Direct UPI QR Fee Payment Enabled (Zero Convenience Fee)', body: 'Parents can pay Semester Tuition & Lab fees via Institute UPI QR (svpei.fees@sbi) and submit the 12-digit UTR for instant receipt verification.', category: 'Circular', targetRoles: ['Student / Parent', 'Accounts'], channel: 'WhatsApp + SMS', publishedAt: '2026-12-20T10:20:00Z' },
    { id: 'not-6', title: 'External Lab Examinations Schedule (Dec 28 – Jan 08)', body: 'Batch-wise lab schedules for CSE, ECE, MECH, CIVIL, and EEE have been posted on department notice boards and Exams & Results.', category: 'Exam Notice', targetRoles: ['Student / Parent', 'Faculty', 'HOD'], channel: 'Portal + SMS', publishedAt: '2026-12-19T09:45:00Z' },
    { id: 'not-7', title: 'AICTE ATAL 5-Day Faculty Development Program on GenAI', body: 'Department HODs may nominate up to 3 faculty members per branch for the Jan 2027 ATAL FDP workshop.', category: 'Circular', targetRoles: ['HOD', 'Faculty'], channel: 'Portal + Email', publishedAt: '2026-12-18T12:10:00Z' },
    { id: 'not-8', title: 'AP Jagananna Vidya Deevena (JVD) Scholarship Biometric E-KYC', body: 'Scholarship beneficiaries must complete biometric verification at the Administrative Office before Dec 30.', category: 'Circular', targetRoles: ['Student / Parent', 'Accounts'], channel: 'Portal + SMS', publishedAt: '2026-12-17T15:30:00Z' },
    { id: 'not-9', title: 'Campus Bus Route 05 Timing Revision (Effective Jan 02)', body: 'Route 05 Srikalahasti Express will depart 10 minutes earlier at 07:20 AM to account for highway flyover works.', category: 'Circular', targetRoles: ['Student / Parent', 'Faculty'], channel: 'WhatsApp + SMS', publishedAt: '2026-12-16T08:30:00Z' },
    { id: 'not-10', title: 'L&T Core Engineering On-Campus Aptitude & Technical Test', body: 'Open for ECE, MECH, CIVIL & EEE final-year students with >= 7.0 CGPA. Carry 2 copies of updated resume and APAAR ID.', category: 'Event', targetRoles: ['Student / Parent', 'HOD'], channel: 'Portal + Email', publishedAt: '2026-12-15T11:00:00Z' },
    { id: 'not-11', title: 'Winter Hostel Mess Menu & Vacation Gate Pass Circular', body: 'Hostellers departing after end exams must submit parent-approved gate pass requests through the Hostel Warden desk.', category: 'Circular', targetRoles: ['Student / Parent'], channel: 'Portal + SMS', publishedAt: '2026-12-14T17:00:00Z' },
    { id: 'not-12', title: 'Sankranti Institutional Holidays (Jan 13 – Jan 17, 2027)', body: 'Institute remains closed for Sankranti festivities. Even Semester classes resume on Monday, Jan 18, 2027.', category: 'Event', targetRoles: ['Student / Parent', 'Faculty', 'HOD', 'Accounts'], channel: 'Portal + SMS', publishedAt: '2026-12-12T10:00:00Z' },
  ];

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
    { id: 'grv-6', reportedBy: '24EEE027 (Student)', category: 'Academic', description: 'Library needs 5 additional reference copies of Hadi Saadat Power System Analysis before exams.', status: 'OPEN', createdAt: '2026-12-23' },
    { id: 'grv-7', reportedBy: '26CSE081 (First Year)', category: 'Hostel', description: 'Wi-Fi access point in Narmada Girls Block Wing-B drops signal during evening study hours.', status: 'UNDER_REVIEW', actionTaken: 'Network engineer relocating dual-band ceiling AP to corridor center.', createdAt: '2026-12-23' },
    { id: 'grv-8', reportedBy: '24MECH033 (Student)', category: 'Infrastructure', description: 'Bus Route 05 seats are nearly full near Yerpedu stop during exam weeks.', status: 'OPEN', createdAt: '2026-12-24' },
    { id: 'grv-9', reportedBy: '23ECE088 (Final Year)', category: 'Academic', description: 'Request mock technical interview slot with Qualcomm alumni mentor prior to Feb drive.', status: 'RESOLVED', actionTaken: 'TPO scheduled alumni mentorship session with Sneha Vemuri on Jan 11.', createdAt: '2026-12-16' },
    { id: 'grv-10', reportedBy: '25EEE012 (Student)', category: 'Fees', description: 'Apply state merit scholarship ₹5,000 concession on Semester-V tuition ledger.', status: 'RESOLVED', actionTaken: 'Verified AP E-Pass sanction memo and updated concession in Fees & Finance.', createdAt: '2026-12-15' },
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
    invigilationRatio: 24,
    invigilationBuffer: 1,
    invigilationOverrides: {},
    savedSeatingSessions: {},
    obeOutcomes,
    onlineQuestions,
    transcriptArchive: students.slice(0, 4).map((st, i) => ({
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
        { subjectCode: 'CORE401', subjectName: 'Core Theory Paper I', totalMarks: 84 - i * 3, grade: 'A' },
        { subjectCode: 'CORE402', subjectName: 'Applied Systems & Lab', totalMarks: 89 - i * 2, grade: 'A+' },
      ],
      archivedAt: '2026-05-18T10:30:00Z',
    })),
    feeStructures,
    feeDues,
    feePayments,
    feeRefunds: [],
    ledgerExpenses,
    employees,
    employeeLeaves,
    payrollRuns,
    libraryBooks,
    hostelRooms,
    transportRoutes,
    storeItems,
    gateVisitors,
    notices,
    placementDrives,
    placementApplications,
    alumni,
    grievances,
    auditLogs,
  };
}
