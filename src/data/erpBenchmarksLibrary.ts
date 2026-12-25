export interface ErpResearchFile {
  id: string;
  filename: string;
  title: string;
  category: 'OBSERVATIONS' | 'MANUAL';
  platform: string;
  summary: string;
  officialManualUrl?: string;
  tutorialSearchUrl?: string;
  videoHighlights?: string[];
  content: string;
}

export const ERP_RESEARCH_PACK: ErpResearchFile[] = [
  {
    id: 'obs-master',
    filename: 'famous_erp_end_to_end_observations.txt',
    title: 'Famous Education ERPs — Complete End-to-End Workflow Observations',
    category: 'OBSERVATIONS',
    platform: 'All 7 Global ERP Platforms',
    summary:
      'Master comparison of Day-1 Setup through Year-End Rollover across ERPNext Education, Fedena, OpenEduCat/Odoo, PowerSchool SIS, Ellucian Banner, Infinite Campus, Blackbaud, and MasterSoft ERP.',
    content: `================================================================================
FAMOUS EDUCATION & INSTITUTE ERP SOFTWARES — END-TO-END WORKFLOW OBSERVATIONS
Compiled for: ClassTurn Institute ERP Benchmark & Architecture Study
================================================================================

EXECUTIVE SUMMARY
-----------------
This report documents end-to-end operational workflows, video walkthrough
patterns, and administrator manuals across 7 of the world's most widely adopted
School, College, and University ERP platforms:

  1. ERPNext Education (Frappe Technologies) — Global Open-Source ERP
  2. Fedena ERP (Foradian)                   — Global K-12 & College SaaS ERP
  3. OpenEduCat (Odoo Education ERP)         — Modular Open-Source Campus ERP
  4. PowerSchool SIS                         — North America #1 K-12 SIS/ERP
  5. Ellucian Banner                         — World #1 Higher-Ed University ERP
  6. Infinite Campus & Blackbaud Education   — K-12 & Private School ERP Leaders
  7. MasterSoft ERP                          — Indian & APAC University/OBE ERP

--------------------------------------------------------------------------------
PART 1: UNIVERSAL BEGINNING-TO-ENDING ERP LIFECYCLE (THE 8-STAGE GOLDEN FLOW)
--------------------------------------------------------------------------------
Across every top ERP tutorial video and official administrator manual, a brand-new
institution ALWAYS follows this exact chronological sequence from Day 1 to Year-End:

  STAGE 1 — TENANT & ACADEMIC CALENDAR SETUP (DAY 1)
    - Configure Institute Profile (name, affiliation, logo, region/currency, tax ID).
    - Create Academic Year (e.g., 2026-27) and Academic Terms / Semesters.
    - Configure Grading Scale (10-pt CGPA, 4.0 US GPA, UK Honours, ECTS, or K-12 CCE).
    - Define Working Days, Bell Timings, and Campus Rooms/Halls.

  STAGE 2 — ORGANIZATIONAL & MASTER DATA SETUP
    - Create Structural Units (Grades/Classes for Schools; Branches/Departments for
      Colleges; Schools/Faculties for Universities).
    - Add Subjects/Courses, Credits, Theory/Lab flags, and Elective Groups.
    - Onboard Staff/Teachers/Faculty with Employee Codes, Departments, and Roles.
    - Map Subject-to-Teacher allocations and Class Coordinators/HODs.
    - Configure Role-Based Access Control (Admin, Principal, HOD, Faculty, Accounts,
      Librarian, Student, Parent) so each user sees only authorized modules.

  STAGE 3 — ADMISSIONS CRM -> APPLICATION -> ENROLLMENT
    - Capture Walk-in / Website / Referral Enquiries in CRM Lead Pipeline.
    - Convert qualified leads into Admission Applications with document checklists
      (prior transcripts, transfer certificate, ID proof, photo).
    - Generate Merit Lists / Cut-off screening and issue Offer Letters.
    - On fee deposit / approval, convert Applicant -> Enrolled Student with a
      permanent unique Student ID / Roll No / PIDM (duplicate-check guarded).
    - Support bulk CSV/Excel onboarding with row-level validation for existing cohorts.

  STAGE 4 — FEE STRUCTURE, BILLING, INSTALLMENTS & ACCOUNTING
    - Define Fee Categories (Tuition, Lab, Exam, Hostel, Transport, Library).
    - Create Fee Structures mapped per Grade/Branch/Program with due dates and
      late-fine rules.
    - Bulk-generate Fee Invoices / Student Fee Ledgers ("Bill Students").
    - Collect full or partial installments via Cash, Cheque, UPI QR, Bank Wire/ACH,
      or online gateway; apply custom Scholarships/Concessions/Financial Aid.
    - Issue numbered printable receipts, maintain Cashbook/Expense vouchers, and
      post to General Ledger / Tally XML / QuickBooks / Xero CSV.

  STAGE 5 — TIMETABLE, DAILY ATTENDANCE & LMS DELIVERY
    - Auto-solve clash-free Master Timetables honoring teacher availability,
      max periods/day, locked slots, and room capacities.
    - Daily / Period-wise Attendance marking (Web/Mobile/Biometric) with automated
      Guardian Absence Alerts (SMS/WhatsApp/Email/Push).
    - Handle Teacher Leave -> Instant Free-Staff Finder & 1-click Substitution.
    - Publish Lesson Plans, Assignments, Study Materials, and Syllabus Pacing.

  STAGE 6 — EXAMINATIONS, ELIGIBILITY GATES, SEATING & GRADEBOOK
    - Create Exam Events (Mid-Term, Semester-End, Annual) and Subject Schedules.
    - Enforce Automated Hall Ticket / Admit Card Eligibility Gates (Minimum
      Attendance % + Zero Pending Fee Dues / No Registrar Holds).
    - Allocate Exam Rooms & Interleaved Bench Seating + Invigilation Duty Matrix.
    - Faculty Marks Entry -> HOD Moderation -> Permanent Grade Lock -> Report Cards,
      Transcripts, GPA/CGPA, and NBA/NAAC/ABET OBE (CO-PO) Attainment.

  STAGE 7 — HR, MULTI-LEVEL LEAVE, PAYROLL & CAMPUS OPERATIONS
    - Employee Service Book, Multi-level Leave Approvals (Staff -> HOD -> Principal).
    - Monthly Payroll Run (Basic + Allowances - Retirement/Tax Deductions) ->
      Printable Payslips & Bank Direct-Deposit Advice.
    - Auxiliary Operations: Library (Barcode/ISBN Issue-Return + Overdue Fines),
      Hostel Bed Allocation, Transport Bus Routes, Inventory/Stores, Gate Visitor Log.

  STAGE 8 — GOVERNANCE, AUDIT LOGS & END-OF-YEAR (EOY) ROLLOVER
    - Immutable Audit Logs recording every sensitive edit, fee receipt, grade change,
      and permission update.
    - Custom Report Builder & Statutory Exports (AISHE, NCES, HESA, State Reports).
    - Year-End Academic Promotion / EOY Rollover: advance eligible cohorts to the
      next Grade/Semester, hold detained students, graduate final-year students to
      Alumni Directory, and open the new Academic Year cleanly.

--------------------------------------------------------------------------------
PART 2: PLATFORM-BY-PLATFORM VIDEO WALKTHROUGH & WORKFLOW OBSERVATIONS
--------------------------------------------------------------------------------

1. ERPNEXT EDUCATION (FRAPPE TECHNOLOGIES)
   - Official Manual: https://docs.frappe.io/education
   - Key Walkthrough Videos:
     * "ERPNext for Education Institutions | Walnut School" (Frappe YouTube)
     * "ERPNext for Schools" (Frappe Technologies YouTube)
     * "Demo Day - ERPNext, Learning & Education" (Frappe Technologies YouTube)
     * "Getting Started with ERPNext - ERP Tutorial" (Frappe Academy)
   - End-to-End Flow: Setup (Academic Year/Term -> Programs -> Courses -> Rooms) ->
     Student Applicant -> Student & Program Enrollment -> Fee Structure -> Fees &
     Sales Invoice -> Course Schedule -> Student Attendance -> Assessment Plan/Result
     -> Grading Scale & Report Card.

2. FEDENA ERP (FORADIAN)
   - Official Manual: https://fedena.freshdesk.com/support/home
   - Sandbox Demo:    https://fedena.com/demo
   - Key Walkthrough Videos:
     * "Fedena Demo - Basic Settings & Admissions" (Foradian YouTube)
     * "Fedena Demo - Core Modules & Plugins" (Library, Hostel, Transport)
     * "Intro to Fedena / Student & Teacher Dashboard"
   - End-to-End Flow: Settings (Institute -> Courses & Batches -> Subjects -> HR) ->
     Admission Form (auto Admission No + Guardian login) -> Batch Fee Collection ->
     Weekday/Timing Sets -> Timetable & 1-Click Teacher Swap -> Gradebook & CCE.

3. OPENEDUCAT (ODOO EDUCATION ERP)
   - Official Manual: https://doc.openeducat.org/
   - Official Video Channel: https://www.youtube.com/@OpenEduCat
   - Key Walkthrough Videos:
     * "How To Setup University Using OpenEduCat (Full Tutorial)"
     * "How to Setup Small School Using OpenEduCat"
     * "Seamless School Admissions with OpenEduCat"
   - End-to-End Flow: Organization & Terms -> Courses/Batches/Subjects -> Admission
     Register -> Student Profiles -> Faculty & Sessions -> Attendance & LMS ->
     Exam Sessions, Hall Tickets & Marksheets -> Odoo Invoicing.

4. POWERSCHOOL SIS (NORTH AMERICA K-12 LEADER)
   - Official Manual: https://help.powerschool.com/
   - Key Walkthrough Videos:
     * "PowerSchool 101 / Administrator Portal Overview"
     * "PowerSchool PowerTeacher Pro Gradebook & Attendance Setup"
     * "PowerScheduler Master Scheduling Training"
   - End-to-End Flow: Pre-Year Calendar & Bell Schedules -> Security Groups ->
     Registration & Quick Import -> PowerScheduler -> Daily Attendance & Discipline
     -> PowerTeacher Pro Gradebook -> Permanently Store Grades -> EOY Rollover.

5. ELLUCIAN BANNER (GLOBAL HIGHER-ED / UNIVERSITY LEADER)
   - Official Resource: Ellucian Hub (Banner 9.x Student User Guides)
   - End-to-End Flow: Recruitment & Unique PIDM (SPAIDEN/SAAADMS) -> Financial Aid
     & Registration with Prereqs/Holds (SCAPREQ/SOAHOLD/SFARGFE) -> Bursar Billing &
     Batch Refunds (TSAAREV/TSAMRFD) -> Degree Audit -> Graduation & Alumni (SHRDGMR).

6. INFINITE CAMPUS & BLACKBAUD EDUCATION MANAGEMENT
   - End-to-End Flow: Calendar & RBAC -> Online Admissions CRM -> Tuition Contracts
     -> Daily Attendance + Instant Parent App Alerts -> Gradebook -> Advancement/Alumni.

7. MASTERSOFT ERP (INDIA & APAC COLLEGE / UNIVERSITY OBE LEADER)
   - End-to-End Flow: Academic Hierarchy & Bulk Excel Import -> Online Admission &
     Merit Lists -> Biometric Attendance -> Exam Registration & Eligibility Gate ->
     Marks Entry & HOD Moderation -> OBE (CO-PO) & NAAC/NBA Reports -> No-Dues Alumni.
================================================================================`,
  },
  {
    id: 'manual-erpnext',
    filename: '01_ERPNext_Education_Manual.txt',
    title: '01. ERPNext Education (Frappe) Reference Manual',
    category: 'MANUAL',
    platform: 'ERPNext Education',
    summary:
      'Step-by-step setup manual covering Academic Years, Programs/Courses, Admissions, Course Schedules, Accounting-linked Fees, and Grading Scales.',
    officialManualUrl: 'https://docs.frappe.io/education',
    tutorialSearchUrl: 'https://www.youtube.com/results?search_query=ERPNext+Education+module+full+tutorial',
    videoHighlights: [
      'ERPNext for Education Institutions | Walnut School (Frappe)',
      'ERPNext for Schools — Official Module Walkthrough',
      'Demo Day — ERPNext Learning & Education',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #01: ERPNEXT EDUCATION (FRAPPE EDUCATION)
Official Documentation Portal: https://docs.frappe.io/education
General ERPNext Manual:        https://docs.erpnext.com/ (User Manual > Education)
================================================================================

1. SYSTEM ARCHITECTURE & PREREQUISITES
   - Built on Frappe Framework + ERPNext Core Accounting/HR.
   - Prerequisite: Complete Company Setup, Fiscal Year, Chart of Accounts, and
     Default Receivable/Income Accounts before creating student fees.

2. END-TO-END ADMINISTRATOR SETUP SEQUENCE
   Step 1: Education Settings — Configure Academic Year, Academic Term, and
           Student creation naming series.
   Step 2: Structural Masters — Create Academic Years, Academic Terms, Rooms,
           Programs (e.g., B.Tech CSE / Grade 10), and Courses (Subjects).
   Step 3: People Masters — Create Employees -> link to Instructors; configure
           Student Categories and Guardian records.
   Step 4: Admissions — Enable Web Form for Student Applicant -> Review & Approve
           -> Click "Enroll" to generate Student + Program Enrollment + Course
           Enrollments.
   Step 5: Student Groups — Group students by Batch, Course, or Activity for
           attendance and scheduling.
   Step 6: Scheduling & Attendance — Create Course Schedules (Instructor + Room +
           Time Slot) -> Mark Student Attendance Tool daily or per course.
   Step 7: Fees & Accounting — Define Fee Categories -> Fee Structure (per Program
           & Term) -> Fee Schedule (bulk-generates Fee records & Sales Invoices)
           -> Record Payment Entry against Student Ledger.
   Step 8: Assessments & Grading — Configure Grading Scale -> Assessment Criteria
           -> Assessment Group -> Assessment Plan -> Enter Assessment Results ->
           Generate Assessment Report Cards.

3. OFFICIAL VIDEO WALKTHROUGHS
   - "ERPNext for Education Institutions | Walnut School" (Frappe YouTube)
   - "ERPNext for Schools" (Frappe Technologies YouTube)
   - "Demo Day - ERPNext, Learning & Education" (Frappe Technologies YouTube)
   - "Getting Started with ERPNext - ERP Tutorial" (Frappe Academy)
================================================================================`,
  },
  {
    id: 'manual-fedena',
    filename: '02_Fedena_ERP_Manual.txt',
    title: '02. Fedena ERP (Foradian) Reference Manual',
    category: 'MANUAL',
    platform: 'Fedena ERP',
    summary:
      'Complete operational handbook covering General Settings, Courses & Batches, HR/Staff Admission, Student Enrollment, Timetable Swap, Fees, and Gradebook.',
    officialManualUrl: 'https://fedena.freshdesk.com/support/home',
    tutorialSearchUrl: 'https://www.youtube.com/results?search_query=Fedena+ERP+full+demo+tutorial',
    videoHighlights: [
      'Fedena Demo — Basic Settings & Admissions (Foradian)',
      'Fedena Demo — Core Modules & Campus Plugins',
      'Intro to Fedena — Student & Teacher Portal Walkthrough',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #02: FEDENA ERP (FORADIAN)
Official Knowledge Base & Manuals: https://fedena.freshdesk.com/support/home
Live Sandbox Demo:                 https://fedena.com/demo
================================================================================

1. ROLE-BASED PORTALS
   - Admin: Full system setup, courses/batches, HR, finance, timetable, reports.
   - Employee / Teacher: Attendance marking, marks entry, timetable, lesson plans.
   - Student / Parent: Read-only dashboard for attendance, fees, timetable, exams.

2. END-TO-END ADMINISTRATOR SETUP SEQUENCE
   Step 1: General Settings — Institute name, address, currency, grading system
           (Normal, GPA, CWA, CCE), auto-increment Admission/Employee numbers.
   Step 2: Manage Courses & Batches — Settings > Manage Course/Batch > Add Classes
           or Branches (e.g., Grade 10) and Batches/Sections (e.g., 2026-A).
   Step 3: Manage Subjects — Add Normal Subjects and Elective Groups per Batch.
   Step 4: HR & Employee Admission — Configure Employee Categories, Departments,
           Positions, Grades, and Payroll Categories -> Admit Employees -> Assign
           Subjects to Teachers.
   Step 5: Student Admission — Admission Module > Capture personal info, previous
           education, guardian contacts, photo -> Auto-generates Admission No &
           Student/Parent portal credentials.
   Step 6: Timetable — Set Weekdays & Class Timing Sets -> Create Timetable Grid
           -> Use Work Allotment & 1-click Teacher Substitution when staff apply
           for leave.
   Step 7: Finance & Fees — Finance > Fees > Create Fee Category > Fee Particulars
           > Fee Discounts > Schedule Fee Collection Dates -> Collect Fees (Cash,
           Cheque, Online) -> Print Receipt -> Track Defaulters.
   Step 8: Examinations & Gradebook — Academics > Gradebook > Exam Planner >
           Schedule Exams -> Teachers enter marks -> Generate Report Cards &
           Batch Transfers (End-of-Year Promotion).
   Step 9: Campus Plugins — Library (Book catalog/barcodes), Hostel (Room/Mess),
           Transport (Routes/Vehicles), Inventory, Placement, Alumni.

3. OFFICIAL VIDEO WALKTHROUGHS
   - "Fedena Demo - Basic Settings & Admissions" (Foradian YouTube)
   - "Fedena Demo - Core Modules & Plugins" (Foradian YouTube)
   - "Intro to Fedena / Student & Teacher Dashboard"
================================================================================`,
  },
  {
    id: 'manual-openeducat',
    filename: '03_OpenEduCat_Odoo_Manual.txt',
    title: '03. OpenEduCat (Odoo Education) Reference Manual',
    category: 'MANUAL',
    platform: 'OpenEduCat / Odoo',
    summary:
      'Modular Odoo Education guide for both Small Schools and Full Universities: Admissions Register, Timetables, LMS Assignments, Exams, and Odoo Invoicing.',
    officialManualUrl: 'https://doc.openeducat.org/',
    tutorialSearchUrl: 'https://www.youtube.com/@OpenEduCat',
    videoHighlights: [
      'How To Setup University Using OpenEduCat (Full 1-Hour Tutorial)',
      'How to Setup Small School Using OpenEduCat',
      'Seamless School Admissions with OpenEduCat',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #03: OPENEDUCAT (ODOO EDUCATION ERP)
Official Documentation Portal: https://doc.openeducat.org/
Official YouTube Tutorials:    https://www.youtube.com/@OpenEduCat
================================================================================

1. ARCHITECTURE & MODULAR APPS
   - Built on Odoo ERP (Community & Enterprise editions).
   - Modular apps: Core SIS, Admissions, Fees, Timetable, Attendance, Exams,
     Assignments/LMS, Library, Hostel, Transportation, Facility, Alumni, HR.

2. END-TO-END ADMINISTRATOR SETUP SEQUENCE
   Step 1: Core Setup — Configure Organization details, Academic Years, Academic
           Terms, Departments, and User Access Rights (Admin, Faculty, Student,
           Parent).
   Step 2: Curriculum Masters — Create Courses, Batches, Subject Registrations,
           Classrooms, and Timing Slots.
   Step 3: Admissions Register — Create Admission Register (dates, max seats,
           minimum eligibility, application fee) -> Process Applications (Draft ->
           Submit -> Confirm -> Admission Confirm -> Enroll as Student).
   Step 4: Faculty & Timetables — Create Faculty profiles -> Map Subjects ->
           Generate Sessions (Timetable) with automatic clash validation.
   Step 5: Attendance & LMS — Create Attendance Register -> Mark Daily/Session
           Attendance Sheets -> Publish Course Materials & Assignments -> Grade
           student digital submissions.
   Step 6: Examinations — Create Exam Session -> Schedule Exams -> Print Hall
           Tickets -> Enter Marks per Exam Attendee -> Generate Marksheets & GPA
           Transcripts.
   Step 7: Fees & Accounting — Define Fees Terms (Fixed/Installments) -> Assign to
           Courses/Students -> Generate Odoo Customer Invoices -> Record Online or
           Counter Payments.

3. OFFICIAL VIDEO WALKTHROUGHS
   - "How To Setup University Using OpenEduCat (Full Tutorial)" (YouTube)
   - "How to Setup Small School Using OpenEduCat" (YouTube)
   - "Seamless School Admissions with OpenEduCat" (YouTube)
================================================================================`,
  },
  {
    id: 'manual-powerschool',
    filename: '04_PowerSchool_SIS_Manual.txt',
    title: '04. PowerSchool SIS Administrator Manual',
    category: 'MANUAL',
    platform: 'PowerSchool SIS',
    summary:
      'North America K-12 enterprise SIS guide covering Bell Schedules, Security Groups, Quick Import, PowerScheduler, PowerTeacher Pro, and End-of-Year Rollover.',
    officialManualUrl: 'https://help.powerschool.com/',
    tutorialSearchUrl: 'https://www.youtube.com/results?search_query=PowerSchool+SIS+admin+full+training+tutorial',
    videoHighlights: [
      'PowerSchool 101 — Administrator Portal Overview',
      'PowerTeacher Pro Gradebook & Attendance Setup',
      'PowerScheduler Master Scheduling Walkthrough',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #04: POWERSCHOOL SIS
Official Help & Admin Docs: https://help.powerschool.com/
================================================================================

1. SYSTEM OVERVIEW
   - Enterprise K-12 Student Information System & District ERP covering enrollment,
     scheduling, attendance, grading, state compliance reporting, and EOY rollover.

2. END-TO-END ADMINISTRATOR SETUP SEQUENCE
   Step 1: Pre-Year Setup — Configure School Years & Reporting Terms, Bell
           Schedules, Cycle Days, Attendance Codes, Grade Scales, and GPA Methods.
   Step 2: User & Security Provisioning — Create Staff records, assign Security
           Groups (Role-Based Access), and configure PowerTeacher Pro settings.
   Step 3: Enrollment & Data Migration — Enroll new students via Online
           Registration or bulk CSV/Quick Import templates; maintain Demographics,
           Contacts/Guardians, Medical, and Custom Fields.
   Step 4: Master Scheduling (PowerScheduler) — Build Course Catalog, Teacher
           Assignments, Student Course Requests -> Run Load/Build Scenarios ->
           Commit Master Schedule to Live Production.
   Step 5: Daily Operations — Record Daily & Period Meeting Attendance, Truancy/
           Notification Alerts, Discipline/Incident Logs, Schedule Drop/Adds, and
           Student Transfers.
   Step 6: Grading & Transcripts — Teachers enter scores in PowerTeacher Pro ->
           Admin runs Permanently Store Grades at Term End -> Generate Report
           Cards, Honor Rolls, Class Rank, and Official Transcripts.
   Step 7: End-of-Year (EOY) Rollover — Validate Next-Year School/Grade indicators
           -> Execute EOY Process -> Graduate Seniors, Promote Active Students,
           and Archive Historical Records.

3. RECOMMENDED TRAINING VIDEOS
   - PowerSchool Customer Central Official Video Library
   - YouTube: "PowerSchool 101 / Admin Portal Overview"
   - YouTube: "PowerSchool PowerTeacher Pro Gradebook & Attendance Setup"
   - YouTube: "PowerScheduler Master Scheduling Walkthrough"
================================================================================`,
  },
  {
    id: 'manual-banner',
    filename: '05_Ellucian_Banner_Manual.txt',
    title: '05. Ellucian Banner (University ERP) Lifecycle Manual',
    category: 'MANUAL',
    platform: 'Ellucian Banner',
    summary:
      '5-phase Higher-Ed ERP guide covering unique PIDM (SPAIDEN), Holds (SOAHOLD), Registration/Prereqs, Bursar Billing & Refunds, Degree Audit, and Alumni.',
    officialManualUrl: 'https://www.ellucian.com/solutions/ellucian-banner',
    tutorialSearchUrl: 'https://www.youtube.com/results?search_query=Ellucian+Banner+9+student+lifecycle+tutorial',
    videoHighlights: [
      'Ellucian Banner 9 Navigation & Student Lifecycle Overview',
      'Banner Registration, Holds (SOAHOLD) & Fee Assessment',
      'Banner Student Accounts Receivable & Bursar Workflows',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #05: ELLUCIAN BANNER (HIGHER-ED UNIVERSITY ERP)
Official Documentation Portal: Ellucian Hub (Banner 9.x Student User Guides)
================================================================================

1. CORE ARCHITECTURAL PRINCIPLES
   - Single Person Record (PIDM) via SPAIDEN prevents duplicates across Applicant,
     Student, Employee, and Alumni lifecycles.
   - Centralized Holds Engine (SOAHOLD) enforces automated blocks on registration,
     exams, and transcripts when Finance/Library/Academic conditions fail.
   - Batch Job Submission (GJAPCTL) handles high-volume fee assessment, billing,
     refunds, and end-of-term academic standing.

2. 5-PHASE END-TO-END STUDENT LIFECYCLE
   Phase 1: Recruitment & Admissions
     - STVTERM / SOQTERM: Maintain Academic Terms.
     - SPAIDEN / GOAMTCH: Create unique Person ID & duplicate matching.
     - SAAADMS: Capture Admissions Applications, checklists, transfer credit
       articulation (SHATCKN), and decision status updates.

   Phase 2: Financial Aid & Course Registration
     - Financial Aid Packaging: Grants, Scholarships, Loans, Disbursement Rules.
     - SCACRSE / SSASECT: Course Catalog, Sections, Instructors, Room Capacity.
     - SCAPREQ / SOAHOLD: Enforce Prerequisites and Registration Holds.
     - SFAREGS / Self-Service: Student registration & drop/add.
     - SFARGFE: Automated Fee Assessment based on credits, program, residency.

   Phase 3: Student Financials (Bursar & Accounts Receivable)
     - TSADETL: Configure Detail Codes (Tuition, Lab, Scholarships, Payments).
     - TSAAREV / TGIRECV: Student Account Ledger & Cashiering Sessions.
     - TSAMRFD: Batch Credit-Balance & Financial Aid Refund Disbursements.

   Phase 4: Academic Progress & Degree Audit
     - SHAGRDE / Self-Service Faculty: Mid-term & Final Grade submission.
     - SHATERM: Term GPA, Cumulative GPA, Academic Standing (Good / Probation).
     - Degree Works Integration: Real-time graduation pathway audit.

   Phase 5: Graduation & Alumni Transition
     - SHAGRTR / SHRDGMR: Graduation Application review & Degree Conferral.
     - AGIMALU: Transition Student PIDM to Alumni & Institutional Advancement.
================================================================================`,
  },
  {
    id: 'manual-campus-blackbaud-mastersoft',
    filename: '06_Infinite_Campus_Blackbaud_MasterSoft_Manual.txt',
    title: '06. Infinite Campus, Blackbaud & MasterSoft ERP Manual',
    category: 'MANUAL',
    platform: 'Infinite Campus · Blackbaud · MasterSoft',
    summary:
      'Combined reference manual for K-12 District SIS, Independent School Enrollment/Advancement, and Indian/APAC NBA/NAAC OBE University ERP.',
    officialManualUrl: 'https://www.iitms.co.in/',
    tutorialSearchUrl: 'https://www.youtube.com/results?search_query=Infinite+Campus+Blackbaud+MasterSoft+ERP+tutorial',
    videoHighlights: [
      'Infinite Campus — Admin & Teacher Instruction End-to-End Walkthrough',
      'Blackbaud Education Management — Enrollment to Tuition Demo',
      'MasterSoft Campus ERP — Admissions, Exams & OBE Workflow',
    ],
    content: `================================================================================
ERP REFERENCE MANUAL #06: INFINITE CAMPUS, BLACKBAUD & MASTERSOFT ERP
================================================================================

A. INFINITE CAMPUS (K-12 DISTRICT ERP)
   - Official Support: Infinite Campus Community / Campus University
   - End-to-End Flow:
     1. Calendar, Bell Schedule, Grading Tasks & State Reporting Setup.
     2. Online Registration & Census (Household/Guardian linking).
     3. Course Master, Walk-In Scheduler & Schedule Wizard.
     4. Daily/Period Attendance + Instant Campus Parent App Alerts.
     5. Campus Instruction Gradebook -> Standards & GPA Report Cards.
     6. Campus Payments (Fees/Food Service) & End-of-Year Rollover.

B. BLACKBAUD EDUCATION MANAGEMENT (INDEPENDENT & PRIVATE SCHOOLS)
   - Official Support: Blackbaud Help & Training Central
   - End-to-End Flow:
     1. Enrollment Management (Inquiry -> Candidate -> Contract -> Tuition Plan).
     2. Core SIS (Academic Groups, Rosters, Attendance, Conduct, Medical).
     3. LMS (Topics, Assignments, Gradebook, Official Transcripts).
     4. Blackbaud Tuition Management & Financial Edge NXT Accounting Sync.
     5. Raiser's Edge NXT Alumni & Institutional Fundraising Integration.

C. MASTERSOFT ERP (INDIA & APAC COLLEGE / UNIVERSITY OBE ERP)
   - Official Site: https://www.iitms.co.in/ / MasterSoft Help Portal
   - End-to-End Flow:
     1. Academic Hierarchy Setup (Campus, Faculty, Program, Branch, Semester)
        + Bulk Excel Master Import.
     2. Online Admission Portal -> Document Upload -> Merit List -> Online Fee
        Confirmation -> Auto PRN/Roll Number generation.
     3. Timetable & Biometric/RFID Attendance Sync -> Absence SMS/App Alerts.
     4. Exam Registration -> Eligibility Check (Attendance + Fee Dues) -> Admit
        Card / Hall Ticket Generation.
     5. Faculty Marks Entry -> HOD Moderation -> Result & Transcript Publishing.
     6. Outcome-Based Education (OBE): CO-PO-PSO Mapping & Direct + Indirect
        Attainment Reports for NBA / NAAC / NIRF Accreditation.
     7. Library/Hostel No-Dues Clearance -> Graduation & Alumni Portal.
================================================================================`,
  },
];
