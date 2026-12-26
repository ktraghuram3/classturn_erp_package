import React, { useMemo } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, Rocket, ShieldCheck } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import {
  buildAttendanceSummaryMap,
  calculateSubjectObeSummary,
  evaluateAllHallTickets,
  getTimetableSlotsNeedingSubstitution,
} from '../utils/erpEngine';
import { WingCode } from '../types/erp';
import { StudentParentPortalView } from './StudentParentPortalView';
import { StaffSelfServicePortalView } from './StaffSelfServicePortalView';

const ROLE_SUBTITLES: Record<string, string> = {
  'Super Admin': 'Campus administration, modules, security, backups.',
  Principal: 'Executive overview, approvals, fee collection, accreditation.',
  HOD: 'Department students, timetable, attendance, marks, leaves, and lab requests.',
  Faculty: 'Daily attendance, timetable, assignments, exam marks, leaves, and requests.',
  'Exam Cell': 'Exam schedules, hall tickets, seating plans, invigilation, marks, and OBE.',
  Admissions: 'Enquiries, applications, student enrollment, and certificates.',
  Accounts: 'Fee collection, receipts, refunds, expenses, payroll, and purchase approvals.',
  HR: 'Staff directory across all campus groups, leave approvals, and monthly payroll.',
  Placement: 'Campus placement drives, student eligibility, applications, and alumni.',
  Librarian: 'Library catalog, barcode issue and return tracking, and requests.',
  Warden: 'Hostel rooms, bed occupancy, mess fees, repairs, and student requests.',
  Transport: 'Bus routes, vehicles, drivers, seat capacity, and fleet maintenance.',
  Security: 'Campus gate visitor check-in, check-out log, and notices.',
  Stores: 'Material requests, stock issuing, purchase orders, GRN, assets, and scrap.',
  Maintenance: 'Repair tickets, technicians, spare part requests, assets, and AMC schedule.',
  Staff: 'Personal leaves, payslips, material requests, repair reports, and notices.',
  Student: 'Attendance, timetable, hall tickets, marks, fees, and placements.',
  Parent: 'Ward attendance, timetable, hall tickets, fee receipts, marks, and notices.',
};

interface KpiItem {
  label: string;
  value: string;
  sub: string;
  accent?: 'default' | 'teal' | 'red';
}

interface ActionItem {
  title: string;
  detail: string;
  cta: string;
  nav: WingCode;
  subTab?: string;
}

export const DashboardView: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    terminology,
    rolePermissions,
    formatMoney,
    activeSubscriptions,
    setActiveNav,
    navigateTo,
    isWingEnabled,
  } = useErp();

  const openWing8Tab = (targetTab: 'SETUP_MASTERS' | 'DATA_PORTABILITY') => {
    navigateTo('WING_8', targetTab);
  };

  const metrics = useMemo(() => {
    const activeExam = state.exams[0];
    const eligibilities = evaluateAllHallTickets(
      state.students,
      state.attendanceRecords,
      state.feeDues,
      {
        minAttendancePct: activeExam?.minAttendancePct ?? 75,
        requireFeeClearance: activeExam?.requireFeeClearance ?? true,
        formatAmount: formatMoney,
      }
    );

    const heldHallTickets = eligibilities.filter((e) => !e.eligibility.eligible);
    const eligibleHallTickets = eligibilities.length - heldHallTickets.length;
    const attMap = buildAttendanceSummaryMap(state.attendanceRecords, 75);
    const attendanceShortages = state.students.filter((s) => attMap.get(s.id)?.isShortage);
    const totalPendingFees = state.feeDues.reduce((sum, d) => {
      const net = Math.max(0, d.amountDue - d.concessionAmount + d.fineAmount);
      return sum + Math.max(0, net - d.amountPaid);
    }, 0);
    const totalCollectedFees = state.feeDues.reduce((sum, d) => sum + d.amountPaid, 0);
    const totalExpenses = state.ledgerExpenses.reduce((sum, e) => sum + e.amount, 0);
    const subsNeeded = getTimetableSlotsNeedingSubstitution(
      state.timetableSlots,
      state.employeeLeaves
    );
    const pendingLeaves = state.employeeLeaves.filter(
      (l) => l.status === 'PENDING' || l.status === 'HOD_APPROVED'
    );
    const rawObeSummary = calculateSubjectObeSummary(state.obeOutcomes);
    const obeSummary = {
      ...rawObeSummary,
      avgFinal: Number.isFinite(rawObeSummary.avgFinal) ? rawObeSummary.avgFinal : 0,
    };
    const enabledWingsCount = activeSubscriptions.filter(
      (w) => w.status === 'ACTIVE' || w.status === 'TRIAL'
    ).length;

    const pendingIndents = state.materialIndents.filter(
      (m) => m.status === 'PENDING' || m.status === 'HOD_APPROVED' || m.status === 'APPROVED'
    );
    const pendingPOs = state.purchaseOrders.filter(
      (po) => po.status === 'QUOTATION' || po.status === 'RECEIVED_GRN'
    );
    const openRepairs = state.repairTickets.filter((t) => t.status !== 'CLOSED');
    const urgentRepairs = openRepairs.filter((t) => t.urgency === 'URGENT');
    const activeVisitors = state.gateVisitors.filter((v) => !v.checkOutAt);
    const issuedBooks = state.libraryBooks.filter((b) => b.status === 'ISSUED');
    const totalHostelCap = state.hostelRooms.reduce((s, r) => s + r.capacity, 0);
    const totalHostelOcc = state.hostelRooms.reduce((s, r) => s + r.occupiedCount, 0);
    const totalBusSeats = state.transportRoutes.reduce((s, r) => s + r.capacity, 0);
    const openGrievances = state.grievances.filter(
      (g) => g.status === 'OPEN' || g.status === 'UNDER_REVIEW'
    );
    const pendingAdmissions = state.admissions.filter((a) => a.status !== 'ENROLLED');
    const lowStockItems = state.storeItems.filter(
      (s) => s.status === 'ACTIVE' && s.quantityInStock <= s.reorderLevel
    );
    const offersCount = state.placementApplications.filter(
      (a) => a.status === 'OFFERED' || a.status === 'SHORTLISTED'
    ).length;

    return {
      heldHallTickets,
      eligibleHallTickets,
      attendanceShortages,
      totalPendingFees,
      totalCollectedFees,
      totalExpenses,
      subsNeeded,
      pendingLeaves,
      obeSummary,
      enabledWingsCount,
      pendingIndents,
      pendingPOs,
      openRepairs,
      urgentRepairs,
      activeVisitors,
      issuedBooks,
      totalHostelCap,
      totalHostelOcc,
      totalBusSeats,
      openGrievances,
      pendingAdmissions,
      lowStockItems,
      offersCount,
    };
  }, [state, activeSubscriptions, formatMoney]);

  if (state.activeRole === 'Student' || state.activeRole === 'Parent') {
    return <StudentParentPortalView />;
  }

  if (state.activeRole === 'Staff') {
    return <StaffSelfServicePortalView />;
  }

  const isBlankCampus = state.students.length === 0;

  // Role-specific KPI cards so each user only sees metrics relevant to their job
  const kpiCards: KpiItem[] = (() => {
    switch (state.activeRole) {
      case 'Exam Cell':
        return [
          {
            label: 'Active Examinations',
            value: String(state.exams.length),
            sub: `${state.examSchedules.length} scheduled paper(s)`,
          },
          {
            label: 'Eligible Hall Tickets',
            value: `${metrics.eligibleHallTickets} / ${state.students.length}`,
            sub: 'Cleared attendance and fee rules',
            accent: 'teal',
          },
          {
            label: 'Hall Tickets Held',
            value: String(metrics.heldHallTickets.length),
            sub: 'Attendance or fee hold',
            accent: metrics.heldHallTickets.length > 0 ? 'red' : 'teal',
          },
          {
            label: `${regionProfile.accreditationShort} OBE Score`,
            value: `${metrics.obeSummary.avgFinal.toFixed(2)} / 3.00`,
            sub: `${state.examRooms.filter((r) => r.isActive).length} active exam halls`,
            accent: 'teal',
          },
        ];
      case 'Admissions':
        return [
          {
            label: 'Active Enquiries',
            value: String(state.enquiries.length),
            sub: 'Lead pipeline',
            accent: 'teal',
          },
          {
            label: 'Pending Enrollment',
            value: String(metrics.pendingAdmissions.length),
            sub: `${state.admissions.length} total application(s)`,
          },
          {
            label: 'Enrolled Students',
            value: String(state.students.length),
            sub: `${state.departments.length} ${terminology.unitPlural.toLowerCase()}`,
          },
          {
            label: 'Certificates Issued',
            value: String(state.certificates.length),
            sub: 'Bonafide, Study, TC records',
            accent: 'teal',
          },
        ];
      case 'Accounts':
        return [
          {
            label: 'Fee Collected',
            value: formatMoney(metrics.totalCollectedFees),
            sub: `${state.feePayments.length} receipt(s) recorded`,
            accent: 'teal',
          },
          {
            label: 'Pending Fees',
            value: formatMoney(metrics.totalPendingFees),
            sub: `${state.feeDues.filter((d) => d.status !== 'PAID' && d.status !== 'WAIVED').length} pending student due(s)`,
            accent: metrics.totalPendingFees > 0 ? 'red' : 'teal',
          },
          {
            label: 'Cashbook Expenses',
            value: formatMoney(metrics.totalExpenses),
            sub: `${state.ledgerExpenses.length} expense voucher(s)`,
          },
          {
            label: 'POs Pending Approval',
            value: String(metrics.pendingPOs.length),
            sub: `${state.payrollRuns.length} payroll slip(s) issued`,
            accent: 'teal',
          },
        ];
      case 'HR':
        return [
          {
            label: 'Total Campus Staff',
            value: String(state.employees.length),
            sub: 'Across all 9 campus staff groups',
          },
          {
            label: 'Pending Leave Requests',
            value: String(metrics.pendingLeaves.length),
            sub: `${state.employeeLeaves.length} total leave record(s)`,
            accent: metrics.pendingLeaves.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'Payroll Runs Issued',
            value: String(state.payrollRuns.length),
            sub: 'Monthly salary slips generated',
            accent: 'teal',
          },
          {
            label: 'Open Helpdesk Requests',
            value: String(metrics.openGrievances.length),
            sub: `${state.notices.length} active campus notice(s)`,
          },
        ];
      case 'Placement':
        return [
          {
            label: 'Campus Drives',
            value: String(state.placementDrives.length),
            sub: 'Active recruiting companies',
            accent: 'teal',
          },
          {
            label: 'Student Applications',
            value: String(state.placementApplications.length),
            sub: 'Registered across drives',
          },
          {
            label: 'Shortlisted / Offered',
            value: String(metrics.offersCount),
            sub: 'Placement outcomes tracked',
            accent: 'teal',
          },
          {
            label: 'Alumni Network',
            value: String(state.alumni.length),
            sub: `${state.students.length} enrolled students`,
          },
        ];
      case 'HOD':
      case 'Faculty':
        return [
          {
            label: 'Subjects Taught',
            value: String(state.subjects.length),
            sub: `${state.departments.length} ${terminology.unitPlural.toLowerCase()}`,
          },
          {
            label: 'Low Attendance Alerts',
            value: String(metrics.attendanceShortages.length),
            sub: 'Students below 75% threshold',
            accent: metrics.attendanceShortages.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'Classes Needing Cover',
            value: String(metrics.subsNeeded.length),
            sub: `${state.assignments.length} LMS assignment(s)`,
            accent: 'teal',
          },
          {
            label: state.activeRole === 'HOD' ? 'Pending Dept Indents' : 'Material / Repair Queue',
            value: String(metrics.pendingIndents.length),
            sub: `${metrics.openRepairs.length} open repair ticket(s)`,
          },
        ];
      case 'Librarian':
        return [
          {
            label: 'Total Catalog Titles',
            value: String(state.libraryBooks.length),
            sub: 'Barcode-indexed books',
          },
          {
            label: 'Books Issued',
            value: String(metrics.issuedBooks.length),
            sub: 'Currently borrowed by students',
            accent: 'teal',
          },
          {
            label: 'Available on Shelf',
            value: String(state.libraryBooks.length - metrics.issuedBooks.length),
            sub: 'Ready for issue',
            accent: 'teal',
          },
          {
            label: 'Campus Notices',
            value: String(state.notices.length),
            sub: `${metrics.pendingIndents.length} active material request(s)`,
          },
        ];
      case 'Warden':
        return [
          {
            label: 'Hostel Rooms',
            value: String(state.hostelRooms.length),
            sub: `${metrics.totalHostelCap} total bed capacity`,
          },
          {
            label: 'Beds Occupied',
            value: `${metrics.totalHostelOcc} / ${metrics.totalHostelCap}`,
            sub: `${Math.max(0, metrics.totalHostelCap - metrics.totalHostelOcc)} vacant bed(s)`,
            accent: 'teal',
          },
          {
            label: 'Open Hostel Repairs',
            value: String(metrics.openRepairs.length),
            sub: `${metrics.urgentRepairs.length} high/urgent priority`,
            accent: metrics.urgentRepairs.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'Student Requests',
            value: String(metrics.openGrievances.length),
            sub: 'Open helpdesk tickets',
          },
        ];
      case 'Transport':
        return [
          {
            label: 'Active Bus Routes',
            value: String(state.transportRoutes.length),
            sub: 'Scheduled campus fleet',
            accent: 'teal',
          },
          {
            label: 'Total Seat Capacity',
            value: String(metrics.totalBusSeats),
            sub: 'Across all campus buses',
          },
          {
            label: 'Open Repair Tickets',
            value: String(metrics.openRepairs.length),
            sub: 'Vehicle and campus maintenance',
          },
          {
            label: 'Transport Notices',
            value: String(state.notices.length),
            sub: 'Route updates and circulars',
            accent: 'teal',
          },
        ];
      case 'Security':
        return [
          {
            label: 'Visitors On Campus',
            value: String(metrics.activeVisitors.length),
            sub: 'Currently checked in at gate',
            accent: metrics.activeVisitors.length > 0 ? 'teal' : 'default',
          },
          {
            label: 'Total Gate Entries',
            value: String(state.gateVisitors.length),
            sub: `${state.gateVisitors.length - metrics.activeVisitors.length} checked out`,
          },
          {
            label: 'Gate / Campus Repairs',
            value: String(metrics.openRepairs.length),
            sub: 'CCTV, lights, and gate issues',
          },
          {
            label: 'Campus Circulars',
            value: String(state.notices.length),
            sub: 'Latest institutional notices',
          },
        ];
      case 'Stores':
        return [
          {
            label: 'Pending Material Requests',
            value: String(metrics.pendingIndents.length),
            sub: `${state.materialIndents.length} total indent(s)`,
            accent: metrics.pendingIndents.length > 0 ? 'teal' : 'default',
          },
          {
            label: 'Purchase Orders',
            value: String(state.purchaseOrders.length),
            sub: `${metrics.pendingPOs.length} pending approval`,
          },
          {
            label: 'Low Stock Items',
            value: String(metrics.lowStockItems.length),
            sub: `${state.storeItems.length} store items tracked`,
            accent: metrics.lowStockItems.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'Tracked Campus Assets',
            value: String(state.campusAssets.length),
            sub: 'Asset register and tags',
            accent: 'teal',
          },
        ];
      case 'Maintenance':
        return [
          {
            label: 'Open Repair Tickets',
            value: String(metrics.openRepairs.length),
            sub: `${state.repairTickets.length} total ticket(s)`,
            accent: metrics.openRepairs.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'High / Urgent Repairs',
            value: String(metrics.urgentRepairs.length),
            sub: 'Priority technician response',
            accent: metrics.urgentRepairs.length > 0 ? 'red' : 'teal',
          },
          {
            label: 'Tracked Campus Assets',
            value: String(state.campusAssets.length),
            sub: `${state.amcSchedules.length} AMC contract(s) tracked`,
          },
          {
            label: 'Spare Part Requests',
            value: String(metrics.pendingIndents.length),
            sub: 'Linked store indents',
            accent: 'teal',
          },
        ];
      default:
        // Super Admin and Principal
        return [
          {
            label: 'Enrolled Students',
            value: String(state.students.length),
            sub: `${state.departments.length} ${terminology.unitPlural.toLowerCase()} · ${terminology.rollNoLabel} / ${regionProfile.studentIdLabel}`,
          },
          {
            label: 'Fee Collection Progress',
            value: formatMoney(metrics.totalCollectedFees),
            sub: `Pending: ${formatMoney(metrics.totalPendingFees)}`,
            accent: 'teal',
          },
          {
            label: 'Hall Tickets Held',
            value: `${metrics.heldHallTickets.length} / ${state.students.length}`,
            sub: 'Attendance / Fee Rules',
            accent: metrics.heldHallTickets.length > 0 ? 'red' : 'teal',
          },
          {
            label: `${regionProfile.accreditationShort} OBE Score`,
            value: `${metrics.obeSummary.avgFinal.toFixed(2)} / 3.00`,
            sub: '80% Direct · 20% Survey',
            accent: 'teal',
          },
        ];
    }
  })();

  // Role-specific Action Required items — every link opens an allowed module for this role
  const actionItems: ActionItem[] = (() => {
    const items: ActionItem[] = [];
    const canOpen = (w: WingCode) => rolePermissions.allowedWings.includes(w);

    if (canOpen('WING_3') && (rolePermissions.canManageSeating || rolePermissions.canManageAdmin || state.activeRole === 'HOD')) {
      items.push({
        title: 'Hall Ticket Holds',
        detail: `${metrics.heldHallTickets.length} student(s) held · Unpaid fees or attendance below 75%.`,
        cta: 'View Hall Tickets',
        nav: 'WING_3',
        subTab: 'HALL_TICKETS',
      });
    }
    if (canOpen('WING_2') && (state.activeRole === 'Faculty' || state.activeRole === 'HOD' || rolePermissions.canManageAdmin)) {
      items.push({
        title: 'Staff Leave Substitutions',
        detail: `${metrics.pendingLeaves.length} pending leave(s) · ${metrics.subsNeeded.length} class(es) need cover.`,
        cta: metrics.subsNeeded.length > 0 ? 'Assign Substitutes' : 'Open Timetable',
        nav: 'WING_2',
        subTab: 'TIMETABLE',
      });
    }
    if (canOpen('WING_1') && rolePermissions.canManageAdmissions) {
      items.push({
        title: 'Admission Applications Pending',
        detail: `${metrics.pendingAdmissions.length} application(s) awaiting enrollment · ${state.enquiries.length} leads in pipeline.`,
        cta: 'Review Admissions',
        nav: 'WING_1',
        subTab: 'ADMISSIONS',
      });
    }
    if (canOpen('WING_4') && rolePermissions.canManageFinance) {
      items.push({
        title: 'Pending Fee Dues',
        detail: `${formatMoney(metrics.totalPendingFees)} pending collection across enrolled students.`,
        cta: 'Open Fee Counter',
        nav: 'WING_4',
        subTab: 'DUES',
      });
    }
    if (canOpen('WING_5') && rolePermissions.canManageHr && state.activeRole !== 'Accounts') {
      items.push({
        title: 'Pending Staff Leave Approvals',
        detail: `${metrics.pendingLeaves.length} staff leave request(s) awaiting action.`,
        cta: 'Review Leaves',
        nav: 'WING_5',
        subTab: 'LEAVES',
      });
    }
    if (canOpen('WING_6') && rolePermissions.canApprovePurchaseOrders) {
      items.push({
        title: 'Purchase Orders Awaiting Approval',
        detail: `${metrics.pendingPOs.length} purchase order(s) waiting for finance sign-off.`,
        cta: 'Review Purchase Orders',
        nav: 'WING_6',
        subTab: 'PURCHASE',
      });
    }
    if (canOpen('WING_6') && (state.activeRole === 'Stores' || state.activeRole === 'HOD')) {
      items.push({
        title: 'Material Indents Queue',
        detail: `${metrics.pendingIndents.length} material request(s) pending approval or stock issue.`,
        cta: 'Open Requests',
        nav: 'WING_6',
        subTab: 'INDENTS',
      });
    }
    if (canOpen('WING_6') && (state.activeRole === 'Maintenance' || state.activeRole === 'Warden' || state.activeRole === 'Transport')) {
      items.push({
        title: 'Open Repair Tickets',
        detail: `${metrics.openRepairs.length} open ticket(s) (${metrics.urgentRepairs.length} high/urgent priority).`,
        cta: 'Open Repairs',
        nav: 'WING_6',
        subTab: 'REPAIRS',
      });
    }
    if (canOpen('WING_6') && state.activeRole === 'Security') {
      items.push({
        title: 'Active Gate Visitors',
        detail: `${metrics.activeVisitors.length} visitor(s) currently inside campus awaiting check-out.`,
        cta: 'Open Gate Log',
        nav: 'WING_6',
        subTab: 'GATE',
      });
    }
    if (canOpen('WING_6') && state.activeRole === 'Librarian') {
      items.push({
        title: 'Issued Library Books',
        detail: `${metrics.issuedBooks.length} book(s) currently checked out to students.`,
        cta: 'Open Library',
        nav: 'WING_6',
        subTab: 'LIBRARY',
      });
    }
    if (canOpen('WING_7') && state.activeRole === 'Placement') {
      items.push({
        title: 'Active Campus Placement Drives',
        detail: `${state.placementDrives.length} drive(s) · ${state.placementApplications.length} student application(s).`,
        cta: 'Manage Drives',
        nav: 'WING_7',
        subTab: 'PLACEMENT',
      });
    }
    if (canOpen('WING_7') && items.length < 3) {
      items.push({
        title: 'Latest Campus Circular',
        detail: state.notices[0]?.title ?? 'No notices published yet.',
        cta: 'Open Notices',
        nav: 'WING_7',
        subTab: 'NOTICES',
      });
    }

    return items.slice(0, 4);
  })();

  // Only show modules that the active role is actually allowed to open!
  const accessibleModules: Array<{
    code: WingCode;
    subTab?: string;
    title: string;
    metric: string;
    detail: string;
  }> = [
    {
      code: 'WING_1' as WingCode,
      subTab: rolePermissions.allowedSubTabs.WING_1?.[0] ?? 'SIS',
      title: rolePermissions.canManageAdmissions ? 'Admissions / Students' : 'Students Directory',
      metric: rolePermissions.canManageAdmissions
        ? `${state.students.length} Students · ${state.enquiries.length} Leads`
        : `${state.students.length} Enrolled Students`,
      detail: rolePermissions.canManageAdmissions
        ? `${metrics.pendingAdmissions.length} pending enrollment`
        : `${state.departments.length} ${terminology.unitPlural.toLowerCase()}`,
    },
    {
      code: 'WING_2' as WingCode,
      subTab: 'ATTENDANCE',
      title: 'Attendance / Timetable',
      metric: `${state.subjects.length} Subjects · ${metrics.attendanceShortages.length} Low Att.`,
      detail:
        metrics.subsNeeded.length > 0
          ? `${metrics.subsNeeded.length} class(es) need substitute`
          : 'All classes staffed',
    },
    {
      code: 'WING_3' as WingCode,
      subTab: rolePermissions.allowedSubTabs.WING_3?.[0] ?? 'HALL_TICKETS',
      title: 'Exams',
      metric: rolePermissions.canManageSeating
        ? `${state.examSchedules.length} Papers · ${state.examRooms.filter((r) => r.isActive).length} Halls`
        : `OBE ${metrics.obeSummary.avgFinal.toFixed(2)} / 3.00`,
      detail: rolePermissions.canManageSeating
        ? `${metrics.heldHallTickets.length} hall ticket(s) on hold`
        : `${state.exams.length} active exam(s)`,
    },
    {
      code: 'WING_4' as WingCode,
      subTab: 'DUES',
      title: 'Fees / Accounts',
      metric: `${formatMoney(metrics.totalCollectedFees)} Collected`,
      detail: `${formatMoney(metrics.totalPendingFees)} pending`,
    },
    {
      code: 'WING_5' as WingCode,
      subTab: rolePermissions.allowedSubTabs.WING_5?.[0] ?? 'STAFF',
      title:
        rolePermissions.staffNavLabel ??
        (state.activeRole === 'Accounts' ? 'Payroll' : 'Staff / Leaves'),
      metric:
        state.activeRole === 'Accounts'
          ? `${state.payrollRuns.length} Payslips Issued`
          : !rolePermissions.canManageHr && rolePermissions.staffNavLabel === 'My Leave'
            ? 'Leaves · Own Payslips'
            : `${state.employees.length} ${terminology.staffLabel} · ${metrics.pendingLeaves.length} Leaves`,
      detail:
        !rolePermissions.canManageHr && rolePermissions.staffNavLabel === 'My Leave'
          ? 'Apply leave and check your shift or payslips'
          : `${state.payrollRuns.length} payslips issued`,
    },
    {
      code: 'WING_6' as WingCode,
      subTab: rolePermissions.defaultCampusTab ?? 'LIBRARY',
      title: rolePermissions.serviceNavLabel ?? 'Services',
      metric:
        state.activeRole === 'Librarian'
          ? `${state.libraryBooks.length} Books · ${metrics.issuedBooks.length} Issued`
          : state.activeRole === 'Warden'
            ? `${state.hostelRooms.length} Rooms · ${metrics.totalHostelOcc}/${metrics.totalHostelCap} Beds`
            : state.activeRole === 'Transport'
              ? `${state.transportRoutes.length} Bus Routes · ${metrics.totalBusSeats} Seats`
              : state.activeRole === 'Security'
                ? `${metrics.activeVisitors.length} Visitors On Campus`
                : state.activeRole === 'Accounts'
                  ? `${state.purchaseOrders.length} POs · ${metrics.pendingPOs.length} Pending`
                  : `${metrics.pendingIndents.length} Requests · ${metrics.openRepairs.length} Repairs`,
      detail:
        state.activeRole === 'Security'
          ? `${state.gateVisitors.length} total gate log entries`
          : `${state.campusAssets.length} assets tracked`,
    },
    {
      code: 'WING_7' as WingCode,
      subTab: state.activeRole === 'Placement' ? 'PLACEMENT' : 'NOTICES',
      title: state.activeRole === 'Placement' ? 'Placements / Notices' : 'Notices',
      metric: rolePermissions.allowedSubTabs.WING_7?.includes('PLACEMENT')
        ? `${state.placementDrives.length} Drives · ${state.notices.length} Notices`
        : `${state.notices.length} Campus Notices`,
      detail: rolePermissions.allowedSubTabs.WING_7?.includes('GRIEVANCE')
        ? `${metrics.openGrievances.length} open helpdesk request(s)`
        : 'Circulars and announcements',
    },
    {
      code: 'WING_8' as WingCode,
      subTab: 'SETUP_MASTERS',
      title: 'Settings / Reports',
      metric: `${metrics.enabledWingsCount}/8 Modules Active`,
      detail: `${state.auditLogs.length} audit entries`,
    },
  ].filter((mod) => rolePermissions.allowedWings.includes(mod.code));

  const onboardingSteps = [
    {
      step: 'Step 1',
      title: 'Launch Blank Campus',
      detail: `${activeTenant.shortCode} · ${terminology.instituteLabel}`,
      done: isBlankCampus || state.tenants.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 2',
      title: terminology.unitPlural,
      detail: `${state.departments.length} configured`,
      done: state.departments.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 3',
      title: terminology.staffLabel,
      detail: `${state.employees.length} added`,
      done: state.employees.length > 0,
      onClick: () => setActiveNav('WING_5'),
    },
    {
      step: 'Step 4',
      title: 'Subjects, Fees',
      detail: `${state.subjects.length} subj · ${state.feeStructures.length} fees`,
      done: state.subjects.length > 0 && state.feeStructures.length > 0,
      onClick: () => openWing8Tab('SETUP_MASTERS'),
    },
    {
      step: 'Step 5',
      title: 'Admit / Import Students',
      detail: `${state.students.length} enrolled`,
      done: state.students.length > 0,
      onClick: () => setActiveNav('WING_1'),
    },
    {
      step: 'Step 6',
      title: 'Data Backup',
      detail: state.lastPortableBackupAt
        ? `Backed up ${state.lastPortableBackupAt.slice(0, 10)}`
        : 'Excel + Drive Vault ready',
      done: Boolean(state.lastPortableBackupAt),
      onClick: () => openWing8Tab('DATA_PORTABILITY'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive / Role Welcome Header */}
      <div className="border-b border-[#dadde1] pb-5">
        <p className="text-xs font-semibold text-[#167c73]">
          {activeTenant.affiliation} · Academic Year {activeTenant.academicYear} · {activeTenant.city}
        </p>
        <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1c1e21]">
              {activeTenant.name}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {ROLE_SUBTITLES[state.activeRole]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {rolePermissions.canManageAdmin && (
              <button
                type="button"
                onClick={() => setActiveNav('WING_8')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3.5 py-2 text-sm font-medium text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap"
              >
                {isBlankCampus ? 'Complete Master Setup' : 'Launch Your Own Institute'}
              </button>
            )}
            {rolePermissions.canManageAdmissions && (
              <button
                type="button"
                onClick={() => navigateTo('WING_1', 'ENQUIRIES')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                New Admission Enquiry
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Visible 6-Step New Institute Setup Strip (Admin / Principal Only) */}
      {rolePermissions.canManageAdmin && (
        <section className="rounded-xl border border-[#b7dcd8] bg-white p-5 shadow-2xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <Rocket className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  New Institute Setup (6 Steps)
                </h2>
                <p className="text-xs text-slate-600">
                  Launch a blank campus or open your data backup vault.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openWing8Tab('SETUP_MASTERS')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                Start New Campus
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => openWing8Tab('DATA_PORTABILITY')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-[#edf7f6]/60 px-3 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#edf7f6] whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                Data Backup
              </button>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {onboardingSteps.map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={s.onClick}
                className="rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-3 text-left hover:border-[#167c73] hover:bg-[#edf7f6]/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-semibold text-[#167c73]">
                    {s.step}
                  </span>
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${s.done ? 'text-emerald-600' : 'text-slate-300'}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900 truncate">{s.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">{s.detail}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Role-Specific Primary KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p
              className={`mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums whitespace-nowrap ${
                card.accent === 'red'
                  ? 'text-red-700'
                  : card.accent === 'teal'
                    ? 'text-[#167c73]'
                    : 'text-[#1c1e21]'
              }`}
            >
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Role-Scoped Action Required Queue */}
      {actionItems.length > 0 && (
        <section className="rounded-xl border border-[#dadde1] bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-[#dadde1] px-5 py-4">
            <h2 className="text-base font-semibold text-[#167c73]">Action Required</h2>
            <p className="text-xs text-slate-500">
              Live tasks and alerts assigned to {state.activeRole}.
            </p>
          </div>
          <div className="divide-y divide-slate-200 text-sm">
            {actionItems.map((item) => (
              <div
                key={item.title}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-medium text-[#1c1e21]">{item.title}</span>
                  <p className="text-xs text-slate-600">{item.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo(item.nav, item.subTab ?? null)}
                  className="text-xs font-semibold text-[#167c73] hover:underline whitespace-nowrap self-start sm:self-auto"
                >
                  {item.cta} &rarr;
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Accessible Modules Grid (Zero Restricted Cards Shown) */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#167c73]">
            {rolePermissions.canManageAdmin ? 'Campus Modules' : 'Your Workspace'}
          </h2>
          {rolePermissions.canManageAdmin &&
            rolePermissions.allowedSubTabs.WING_8?.includes('SUBSCRIPTIONS') && (
              <button
                type="button"
                onClick={() => navigateTo('WING_8', 'SUBSCRIPTIONS')}
                className="text-xs font-semibold text-[#167c73] hover:underline"
              >
                Manage Modules
              </button>
            )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {accessibleModules.map((mod) => {
            const enabled = isWingEnabled(mod.code);
            return (
              <button
                key={mod.code}
                type="button"
                onClick={() => navigateTo(mod.code, mod.subTab ?? null)}
                className={`group text-left rounded-xl border p-4 shadow-2xs transition-colors ${
                  enabled
                    ? 'border-[#dadde1] bg-white hover:border-[#167c73]/50 hover:bg-[#edf7f6]/40'
                    : 'border-[#dadde1] bg-slate-100/70 opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#167c73] group-hover:text-[#11635b]">
                    {mod.title}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs font-semibold text-[#1c1e21] tabular-nums">
                  {enabled ? mod.metric : 'Module Inactive'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {enabled ? mod.detail : 'Enable in Settings'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Upcoming Campus Holidays Strip */}
      {state.holidays.length > 0 && (
        <section className="rounded-xl border border-[#dadde1] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">Upcoming Campus Dates</h2>
            </div>
            {rolePermissions.allowedSubTabs.WING_8?.includes('HOLIDAYS') && (
              <button
                type="button"
                onClick={() => navigateTo('WING_8', 'HOLIDAYS')}
                className="text-xs font-semibold text-[#167c73] hover:underline"
              >
                Manage Calendar
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[...state.holidays]
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 4)
              .map((h) => (
                <div
                  key={h.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                >
                  <p className="font-mono text-xs font-semibold text-[#167c73] tabular-nums">
                    {h.date}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-900 truncate">{h.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{h.kind}</p>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
};
