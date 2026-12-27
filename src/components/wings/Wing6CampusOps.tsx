import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Printer, Search } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import { BusLog, ReceiptProof, StoreInventoryItem } from '../../types/erp';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { PaginationBar } from '../PaginationBar';
import { ReceiptProofPicker } from '../ReceiptProofPicker';
import { Wing6StoresMaintenancePanel } from './Wing6StoresMaintenancePanel';
import { Wing6BookingsPanel } from './Wing6BookingsPanel';

type Wing6Tab =
  | 'LIBRARY'
  | 'HOSTEL'
  | 'TRANSPORT'
  | 'STORES'
  | 'INDENTS'
  | 'PURCHASE'
  | 'ASSETS'
  | 'REPAIRS'
  | 'EWASTE'
  | 'GATE'
  | 'BOOKINGS';
const VALID_WING6_TABS: Wing6Tab[] = [
  'LIBRARY',
  'HOSTEL',
  'TRANSPORT',
  'STORES',
  'INDENTS',
  'PURCHASE',
  'ASSETS',
  'REPAIRS',
  'EWASTE',
  'GATE',
  'BOOKINGS',
];

function computeOverdueDays(dueDate?: string): number {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00`);
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function isExpiringSoon(dateStr?: string): 'EXPIRED' | 'SOON' | 'OK' {
  if (!dateStr) return 'OK';
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 'OK';
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00`);
  const days = Math.floor((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (days < 0) return 'EXPIRED';
  if (days <= 45) return 'SOON';
  return 'OK';
}

export const Wing6CampusOps: React.FC = () => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    formatMoney,
    setPrintableDoc,
    addLibraryBook,
    toggleLibraryBookIssue,
    addHostelRoom,
    assignStudentToHostelRoom,
    removeStudentFromHostelRoom,
    markHostelRollCall,
    requestHostelGatePass,
    updateHostelGatePassStatus,
    addTransportRoute,
    assignStudentToBusRoute,
    removeStudentFromBusRoute,
    addBusLog,
    addStoreItem,
    adjustStoreStock,
    markStoreItemStatus,
    checkInVisitor,
    checkOutVisitor,
    addGateMaterialLog,
    activeSubTab,
    setActiveSubTab,
  } = useErp();

  const allowedTabs = useMemo<Wing6Tab[]>(() => {
    const allowed = rolePermissions.allowedSubTabs.WING_6;
    if (!allowed || allowed.length === 0) return VALID_WING6_TABS;
    const filtered = VALID_WING6_TABS.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : VALID_WING6_TABS;
  }, [rolePermissions]);

  const preferredTab: Wing6Tab =
    rolePermissions.defaultCampusTab && allowedTabs.includes(rolePermissions.defaultCampusTab)
      ? rolePermissions.defaultCampusTab
      : allowedTabs[0];

  const [tab, setTabState] = useState<Wing6Tab>(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing6Tab)) {
      return activeSubTab as Wing6Tab;
    }
    return preferredTab;
  });

  useEffect(() => {
    if (activeSubTab && allowedTabs.includes(activeSubTab as Wing6Tab)) {
      if (activeSubTab !== tab) setTabState(activeSubTab as Wing6Tab);
    } else if (!allowedTabs.includes(tab)) {
      setTabState(preferredTab);
    }
  }, [activeSubTab, allowedTabs, preferredTab, tab]);

  const setTab = (next: Wing6Tab) => {
    if (!allowedTabs.includes(next)) return;
    setTabState(next);
    setActiveSubTab(next);
  };

  const canManageLibrary = !rolePermissions.isReadOnlyPortal && allowedTabs.includes('LIBRARY');
  const canManageHostel = !rolePermissions.isReadOnlyPortal && allowedTabs.includes('HOSTEL');
  const canManageTransport = !rolePermissions.isReadOnlyPortal && allowedTabs.includes('TRANSPORT');
  const canManageStock = rolePermissions.canManageStoresStock || rolePermissions.canManageAdmin;

  // Library state
  const [libSearch, setLibSearch] = useState('');
  const [borrowerType, setBorrowerType] = useState<'STUDENT' | 'STAFF'>('STUDENT');
  const [selectedBorrower, setSelectedBorrower] = useState(state.students[0]?.id ?? '');
  const [selectedStaffBorrower, setSelectedStaffBorrower] = useState(state.employees[0]?.id ?? '');
  const [libPage, setLibPage] = useState(1);

  // Add Book / Hostel / Bus / Store quick states
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIsbn, setBookIsbn] = useState('');

  // Hostel sub-view & forms
  const [hostelView, setHostelView] = useState<'ROOMS' | 'NIGHT_CHECK' | 'OUT_PASS'>('ROOMS');
  const [roomBlock, setRoomBlock] = useState('');
  const [roomNo, setRoomNo] = useState('');
  const [roomCap, setRoomCap] = useState('3');
  const [roomMess, setRoomMess] = useState('450');
  const [roomStudentPick, setRoomStudentPick] = useState<Record<string, string>>({});
  const [rollDate, setRollDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [passStudentId, setPassStudentId] = useState(state.students[0]?.id ?? '');
  const [passReason, setPassReason] = useState('');
  const [passOutDate, setPassOutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [passReturnDate, setPassReturnDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Transport sub-view & forms
  const [busView, setBusView] = useState<'ROUTES' | 'BUS_LOG'>('ROUTES');
  const [routeName, setRouteName] = useState('');
  const [routeVehicle, setRouteVehicle] = useState('');
  const [routeDriver, setRouteDriver] = useState('');
  const [routeStops, setRouteStops] = useState('');
  const [riderStudentPick, setRiderStudentPick] = useState<Record<string, string>>({});
  const [riderStopPick, setRiderStopPick] = useState<Record<string, string>>({});
  const [logRouteId, setLogRouteId] = useState(state.transportRoutes[0]?.id ?? '');
  const [logKind, setLogKind] = useState<BusLog['kind']>('FUEL');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logLiters, setLogLiters] = useState('45');
  const [logCost, setLogCost] = useState('4200');
  const [logOdometer, setLogOdometer] = useState('48500');
  const [logNotes, setLogNotes] = useState('');
  const [logProof, setLogProof] = useState<ReceiptProof | undefined>(undefined);

  // Stores quick add
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState<StoreInventoryItem['category']>('Lab Consumables');
  const [itemQty, setItemQty] = useState('25');
  const [itemPrice, setItemPrice] = useState('150');

  // Gate sub-view & forms
  const [gateView, setGateView] = useState<'VISITORS' | 'ITEMS' | 'OUT_PASS'>('VISITORS');
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorIdProof, setVisitorIdProof] = useState('');
  const [visitorVehicle, setVisitorVehicle] = useState('');
  const [visitorPurpose, setVisitorPurpose] = useState('');
  const [hostEmployeeId, setHostEmployeeId] = useState(state.employees[0]?.id ?? '');
  const [visitorError, setVisitorError] = useState<string | null>(null);
  const [matDir, setMatDir] = useState<'IN' | 'OUT'>('IN');
  const [matItem, setMatItem] = useState('');
  const [matQty, setMatQty] = useState('1 Box');
  const [matParty, setMatParty] = useState('');
  const [matVehicle, setMatVehicle] = useState('');

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);
  const routeMap = useMemo(
    () => new Map(state.transportRoutes.map((r) => [r.id, r])),
    [state.transportRoutes]
  );

  // Filtered library books
  const filteredBooks = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    if (!q) return state.libraryBooks;
    return state.libraryBooks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.barcode.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.rackLocation.toLowerCase().includes(q)
    );
  }, [libSearch, state.libraryBooks]);

  // All hostellers flattened for Night Check
  const hostellers = useMemo(() => {
    const list: Array<{ roomId: string; roomNo: string; blockName: string; studentId: string }> =
      [];
    for (const room of state.hostelRooms) {
      for (const sid of room.studentIds ?? []) {
        list.push({
          roomId: room.id,
          roomNo: room.roomNo,
          blockName: room.blockName,
          studentId: sid,
        });
      }
    }
    return list;
  }, [state.hostelRooms]);

  const rollCallByStudent = useMemo(() => {
    const map = new Map<string, 'IN_ROOM' | 'OUT' | 'HOME'>();
    for (const rc of state.hostelRollCalls) {
      if (rc.date === rollDate) {
        map.set(rc.studentId, rc.status);
      }
    }
    return map;
  }, [rollDate, state.hostelRollCalls]);

  const assignedHostelStudentIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of state.hostelRooms) {
      for (const sid of r.studentIds ?? []) set.add(sid);
    }
    return set;
  }, [state.hostelRooms]);

  const assignedBusStudentIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of state.transportRoutes) {
      for (const sid of r.riderStudentIds ?? []) set.add(sid);
    }
    return set;
  }, [state.transportRoutes]);

  const securityOutPasses = useMemo(
    () => state.hostelGatePasses.filter((p) => p.status !== 'PENDING' && p.status !== 'REJECTED'),
    [state.hostelGatePasses]
  );

  const handleVisitorCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitorPhone.trim()) {
      setVisitorError('Visitor name and phone number are required.');
      return;
    }
    setVisitorError(null);
    checkInVisitor({
      visitorName: visitorName.trim(),
      phone: visitorPhone.trim(),
      idProofNo: visitorIdProof.trim() || undefined,
      vehicleNo: visitorVehicle.trim() || undefined,
      purpose: visitorPurpose.trim() || 'Campus Visit',
      hostEmployeeId,
    });
    setVisitorName('');
    setVisitorPhone('');
    setVisitorIdProof('');
    setVisitorVehicle('');
    setVisitorPurpose('');
  };

  const openVisitorGatePass = (v: (typeof state.gateVisitors)[number]) => {
    const host = empMap.get(v.hostEmployeeId);
    setPrintableDoc({
      kind: 'GATE_PASS',
      title: 'VISITOR GATE PASS',
      subtitle: `${activeTenant.name} · Main Gate Security`,
      serialNo: `VP-${v.id.slice(-6).toUpperCase()}`,
      issuedDate: v.checkInAt.slice(0, 10),
      fields: [
        { label: 'Visitor Name', value: v.visitorName },
        { label: 'Phone', value: v.phone },
        { label: 'ID Proof', value: v.idProofNo || 'Verified at Gate' },
        { label: 'Vehicle No', value: v.vehicleNo || 'On Foot' },
        { label: 'Meeting With', value: host ? `${host.fullName} (${host.designation})` : 'Office' },
        { label: 'Purpose', value: v.purpose },
        { label: 'Entry Time', value: v.checkInAt.slice(11, 16) },
        { label: 'Exit Time', value: v.checkOutAt ? v.checkOutAt.slice(11, 16) : 'Inside Campus' },
      ],
      footerNote: 'Please show this pass at the main gate when leaving campus.',
      barcodeValue: `GATE-${v.id.slice(-6).toUpperCase()}`,
    });
  };

  const openStudentOutPassPrint = (p: (typeof state.hostelGatePasses)[number]) => {
    const stu = studentMap.get(p.studentId);
    setPrintableDoc({
      kind: 'GATE_PASS',
      title: 'HOSTEL OUT PASS',
      subtitle: `${activeTenant.name} · Hostel Office`,
      serialNo: p.passNo,
      issuedDate: p.outDate,
      photoUrl: stu?.photoUrl,
      photoName: stu?.fullName,
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? p.studentId },
        { label: 'Roll No', value: stu?.pinOrRollNo ?? '-' },
        { label: 'Hostel Room', value: p.roomNo },
        { label: 'Reason', value: p.reason },
        { label: 'Out Date', value: p.outDate },
        { label: 'Return Date', value: p.returnDate },
        { label: 'Approved By', value: p.approvedBy || 'Hostel Warden' },
        { label: 'Gate Status', value: p.status },
      ],
      footerNote: 'Show this pass to Gate Security while leaving and returning to campus.',
      barcodeValue: p.passNo,
    });
  };

  const openBusPassPrint = (
    route: (typeof state.transportRoutes)[number],
    studentId: string
  ) => {
    const stu = studentMap.get(studentId);
    const stop = route.riderStops?.[studentId] ?? route.stops[0] ?? 'Main Stop';
    setPrintableDoc({
      kind: 'BUS_PASS',
      title: 'STUDENT BUS PASS',
      subtitle: `${activeTenant.name} · Transport Desk`,
      serialNo: `BUS-${route.vehicleNo.replace(/\s+/g, '')}-${stu?.pinOrRollNo.slice(-4) ?? '001'}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      photoUrl: stu?.photoUrl,
      photoName: stu?.fullName,
      fields: [
        { label: 'Student Name', value: stu?.fullName ?? studentId },
        { label: 'Roll No', value: stu?.pinOrRollNo ?? '-' },
        { label: 'Bus Route', value: route.routeName },
        { label: 'Bus Number', value: route.vehicleNo },
        { label: 'Boarding Stop', value: stop },
        { label: 'Driver', value: `${route.driverName} (${route.driverPhone})` },
      ],
      footerNote: 'Carry this pass while boarding the campus bus.',
      barcodeValue: `BUS-${stu?.pinOrRollNo ?? studentId}`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            {(
              [
                ['LIBRARY', 'Library'],
                ['HOSTEL', 'Hostel'],
                ['TRANSPORT', 'Transport'],
                ['STORES', 'Inventory'],
                ['INDENTS', 'Requests'],
                ['PURCHASE', 'Purchase'],
                ['ASSETS', 'Assets'],
                ['REPAIRS', 'Repairs'],
                ['EWASTE', 'E-Waste'],
                ['GATE', 'Gate'],
                ['BOOKINGS', 'Hall Booking'],
              ] as const
            )
              .filter(([key]) => allowedTabs.includes(key))
              .map(([, label]) => label)
              .join(' · ')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {rolePermissions.serviceNavLabel ?? 'Services'}
          </h1>
        </div>
        {allowedTabs.length > 1 && (
          <div
            role="tablist"
            aria-label="Campus operations modules"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ['LIBRARY', 'Library'],
                ['HOSTEL', 'Hostel'],
                ['TRANSPORT', 'Transport'],
                ['STORES', 'Inventory'],
                ['INDENTS', 'Requests'],
                ['PURCHASE', 'Purchase'],
                ['ASSETS', 'Assets'],
                ['REPAIRS', 'Repairs'],
                ['EWASTE', 'E-Waste'],
                ['GATE', 'Gate'],
                ['BOOKINGS', `Hall Booking (${state.facilityBookings.length})`],
              ] as const
            )
              .filter(([key]) => allowedTabs.includes(key))
              .map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    tab === key
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* STORES, PURCHASE, ASSETS, REPAIRS */}
      {(tab === 'INDENTS' || tab === 'PURCHASE' || tab === 'ASSETS' || tab === 'REPAIRS') && (
        <Wing6StoresMaintenancePanel activeTab={tab} onNavigateTab={setTab} />
      )}

      {/* LIBRARY */}
      {tab === 'LIBRARY' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Library Books</h2>
              <p className="text-xs text-slate-500">
                {canManageLibrary
                  ? 'Search books, issue to students or staff, and track late fines.'
                  : 'Search available library books, rack locations, and status.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search library books"
                  value={libSearch}
                  onChange={(e) => {
                    setLibSearch(e.target.value);
                    setLibPage(1);
                  }}
                  placeholder="Search title, author, code..."
                  className="w-52 rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs"
                />
              </div>
              {canManageLibrary && (
                <>
                  <select
                    aria-label="Borrower type"
                    value={borrowerType}
                    onChange={(e) => setBorrowerType(e.target.value as 'STUDENT' | 'STAFF')}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="STAFF">Staff</option>
                  </select>
                  {borrowerType === 'STUDENT' ? (
                    <select
                      id="lib-borrower"
                      aria-label="Select student borrower"
                      value={selectedBorrower}
                      onChange={(e) => setSelectedBorrower(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs max-w-[200px]"
                    >
                      {state.students.slice(0, 60).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.pinOrRollNo} — {s.fullName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Select staff borrower"
                      value={selectedStaffBorrower}
                      onChange={(e) => setSelectedStaffBorrower(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs max-w-[200px]"
                    >
                      {state.employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.employeeCode} — {emp.fullName}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
              <BulkImportButton
                  buttonLabel="Import Books"
                  title="Bulk Import Library Book Catalogue"
                  description="Upload Excel (.xlsx) or CSV of library books with ISBN, author, barcode, and rack."
                  templateBaseName={`${activeTenant.shortCode}_Library_Books`}
                  sheetName="Library Books"
                  columns={[
                    { key: 'title', label: 'Title', aliases: ['BookTitle', 'Name'], required: true, example: 'Introduction to Algorithms' },
                    { key: 'author', label: 'Author', example: 'Thomas H. Cormen' },
                    { key: 'isbn', label: 'ISBN', example: '978-0262046305' },
                    { key: 'barcode', label: 'Barcode', aliases: ['AccNo'], example: 'LIB-501' },
                    { key: 'rackLocation', label: 'Rack Location', aliases: ['Rack', 'Shelf'], example: 'Rack A-2' },
                  ]}
                  validateRow={(r, rowNum) => {
                    if (!r.title) return { ok: false, error: 'Book Title is required.' };
                    return { ok: true, value: { title: r.title, author: r.author || 'Institute Reference', isbn: r.isbn || `978-0-${Date.now().toString().slice(-6)}-${rowNum}`, barcode: r.barcode || `LIB-${state.libraryBooks.length + 100 + rowNum}`, rackLocation: r.rackLocation || 'Rack A-1' } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addLibraryBook(row)); return rows.length; }}
                />
                <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Library_Books`,
                    ['Barcode', 'Rack', 'Title', 'Author', 'ISBN', 'Status', 'Borrower', 'Due Date'],
                    filteredBooks.map((bk) => {
                      const stu = bk.issuedToStudentId ? studentMap.get(bk.issuedToStudentId) : null;
                      const emp = bk.issuedToEmployeeId ? empMap.get(bk.issuedToEmployeeId) : null;
                      return [
                        bk.barcode,
                        bk.rackLocation,
                        bk.title,
                        bk.author,
                        bk.isbn,
                        bk.status,
                        stu ? `${stu.fullName} (${stu.pinOrRollNo})` : emp ? `${emp.fullName} (Staff)` : 'On Shelf',
                        bk.dueDate ?? '',
                      ];
                    })
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableExcel(
                    `${activeTenant.shortCode}_Library_Books`,
                    'Library Books',
                    ['Barcode', 'Rack', 'Title', 'Author', 'ISBN', 'Status', 'Borrower', 'Due Date'],
                    filteredBooks.map((bk) => {
                      const stu = bk.issuedToStudentId ? studentMap.get(bk.issuedToStudentId) : null;
                      const emp = bk.issuedToEmployeeId ? empMap.get(bk.issuedToEmployeeId) : null;
                      return [
                        bk.barcode,
                        bk.rackLocation,
                        bk.title,
                        bk.author,
                        bk.isbn,
                        bk.status,
                        stu ? `${stu.fullName} (${stu.pinOrRollNo})` : emp ? `${emp.fullName} (Staff)` : 'On Shelf',
                        bk.dueDate ?? '',
                      ];
                    })
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {canManageLibrary && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bookTitle.trim()) return;
                addLibraryBook({
                  title: bookTitle.trim(),
                  author: bookAuthor.trim() || 'Institute Reference',
                  isbn: bookIsbn.trim() || `978-0-${Date.now().toString().slice(-6)}`,
                  barcode: `LIB-${String(state.libraryBooks.length + 101)}`,
                  rackLocation: 'Rack A-1',
                });
                setBookTitle('');
                setBookAuthor('');
                setBookIsbn('');
              }}
              className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
            >
              <input
                type="text"
                aria-label="New book title"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="Add book title..."
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                aria-label="New book author"
                value={bookAuthor}
                onChange={(e) => setBookAuthor(e.target.value)}
                placeholder="Author"
                className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                aria-label="New book ISBN"
                value={bookIsbn}
                onChange={(e) => setBookIsbn(e.target.value)}
                placeholder="ISBN (optional)"
                className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Book
              </button>
            </form>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code / Rack</th>
                  <th className="px-4 py-3">Title / Author</th>
                  <th className="px-4 py-3">Borrower / Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  {canManageLibrary && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredBooks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No matching books found.
                    </td>
                  </tr>
                ) : (
                  filteredBooks.slice((libPage - 1) * 16, libPage * 16).map((bk) => {
                    const stuBorrower = bk.issuedToStudentId
                      ? studentMap.get(bk.issuedToStudentId)
                      : null;
                    const empBorrower = bk.issuedToEmployeeId
                      ? empMap.get(bk.issuedToEmployeeId)
                      : null;
                    const overdueDays =
                      bk.status === 'ISSUED' ? computeOverdueDays(bk.dueDate) : 0;
                    const lateFine = overdueDays * 5;
                    return (
                      <tr key={bk.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                          <div className="font-semibold text-slate-900">{bk.barcode}</div>
                          <div>{bk.rackLocation}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{bk.title}</div>
                          <div className="text-xs text-slate-500">
                            {bk.author} · ISBN {bk.isbn}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {stuBorrower ? (
                            <>
                              <div className="font-medium text-slate-900">
                                {stuBorrower.fullName}
                              </div>
                              <div className="font-mono text-slate-500 tabular-nums">
                                Due {bk.dueDate}
                                {lateFine > 0 && (
                                  <span className="ml-2 font-semibold text-red-700">
                                    Late Fine: {formatMoney(lateFine)} ({overdueDays}d)
                                  </span>
                                )}
                              </div>
                            </>
                          ) : empBorrower ? (
                            <>
                              <div className="font-medium text-slate-900">
                                {empBorrower.fullName} (Staff)
                              </div>
                              <div className="font-mono text-slate-500 tabular-nums">
                                Due {bk.dueDate}
                                {lateFine > 0 && (
                                  <span className="ml-2 font-semibold text-red-700">
                                    Late Fine: {formatMoney(lateFine)} ({overdueDays}d)
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            'On Shelf'
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              bk.status === 'AVAILABLE' ? 'text-emerald-700' : 'text-amber-700'
                            }
                          >
                            {bk.status === 'AVAILABLE' ? 'Available' : 'Issued'}
                          </span>
                        </td>
                        {canManageLibrary && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                toggleLibraryBookIssue(
                                  bk.id,
                                  borrowerType === 'STUDENT' ? selectedBorrower : undefined,
                                  borrowerType === 'STAFF' ? selectedStaffBorrower : undefined
                                )
                              }
                              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                            >
                              {bk.status === 'ISSUED' ? 'Mark Returned' : 'Issue Book'}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredBooks.length}
            pageSize={16}
            currentPage={libPage}
            onPageChange={setLibPage}
            itemLabel="books"
          />
        </section>
      )}

      {/* HOSTEL */}
      {tab === 'HOSTEL' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Hostel Desk</h2>
              <p className="text-xs text-slate-500">
                Assign students to rooms, take night check, and approve student out passes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['ROOMS', 'Rooms'],
                    ['NIGHT_CHECK', 'Night Check'],
                    ['OUT_PASS', 'Out Pass'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setHostelView(k)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      hostelView === k
                        ? 'bg-white text-[#167c73] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <BulkImportButton
                  buttonLabel="Import Rooms"
                  title="Bulk Import Hostel Rooms"
                  description="Upload Excel (.xlsx) or CSV of hostel blocks, room numbers, capacities, and mess fees."
                  templateBaseName={`${activeTenant.shortCode}_Hostel_Rooms`}
                  sheetName="Hostel Rooms"
                  columns={[
                    { key: 'blockName', label: 'Block Name', aliases: ['Block', 'Hostel'], required: true, example: 'North Block A' },
                    { key: 'roomNo', label: 'Room No', aliases: ['Room'], required: true, example: 'A-101' },
                    { key: 'capacity', label: 'Capacity', aliases: ['Beds'], example: '3' },
                    { key: 'wardenName', label: 'Warden', example: state.employees[0]?.fullName ?? 'Hostel Warden' },
                    { key: 'monthlyMessFee', label: 'Monthly Mess Fee', aliases: ['MessFee', 'Fee'], example: '3500' },
                  ]}
                  validateRow={(r) => {
                    if (!r.blockName || !r.roomNo) return { ok: false, error: 'Block Name and Room No are required.' };
                    return { ok: true, value: { blockName: r.blockName, roomNo: r.roomNo, capacity: Math.max(1, Number(r.capacity) || 3), wardenName: r.wardenName || state.employees[0]?.fullName || 'Hostel Warden', monthlyMessFee: Math.max(0, Number(r.monthlyMessFee) || 0) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addHostelRoom(row)); return rows.length; }}
                />
                <button
                type="button"
                onClick={() => {
                  if (hostelView === 'ROOMS') {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Hostel_Rooms`,
                      ['Block', 'Room No', 'Warden', 'Occupied', 'Capacity', 'Monthly Mess Fee', 'Residents'],
                      state.hostelRooms.map((r) => [
                        r.blockName,
                        r.roomNo,
                        r.wardenName,
                        r.occupiedCount,
                        r.capacity,
                        r.monthlyMessFee,
                        (r.studentIds ?? []).map((sid) => studentMap.get(sid)?.fullName ?? sid).join('; '),
                      ])
                    );
                  } else if (hostelView === 'NIGHT_CHECK') {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Hostel_NightCheck_${rollDate}`,
                      ['Date', 'Block', 'Room No', 'Roll No', 'Student', 'Status'],
                      hostellers.map((h) => {
                        const stu = studentMap.get(h.studentId);
                        return [
                          rollDate,
                          h.blockName,
                          h.roomNo,
                          stu?.pinOrRollNo ?? h.studentId,
                          stu?.fullName ?? '',
                          rollCallByStudent.get(h.studentId) ?? 'NOT_MARKED',
                        ];
                      })
                    );
                  } else {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Hostel_OutPasses`,
                      ['Pass No', 'Student', 'Room', 'Reason', 'Out Date', 'Return Date', 'Status', 'Out Time', 'In Time'],
                      state.hostelGatePasses.map((p) => [
                        p.passNo,
                        studentMap.get(p.studentId)?.fullName ?? p.studentId,
                        p.roomNo,
                        p.reason,
                        p.outDate,
                        p.returnDate,
                        p.status,
                        p.outTime ?? '',
                        p.inTime ?? '',
                      ])
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hostelView === 'ROOMS') {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Hostel_Rooms`,
                      'Hostel Rooms',
                      ['Block', 'Room No', 'Warden', 'Occupied', 'Capacity', 'Monthly Mess Fee', 'Residents'],
                      state.hostelRooms.map((r) => [
                        r.blockName,
                        r.roomNo,
                        r.wardenName,
                        r.occupiedCount,
                        r.capacity,
                        r.monthlyMessFee,
                        (r.studentIds ?? []).map((sid) => studentMap.get(sid)?.fullName ?? sid).join('; '),
                      ])
                    );
                  } else if (hostelView === 'NIGHT_CHECK') {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Hostel_NightCheck_${rollDate}`,
                      'Night Check',
                      ['Date', 'Block', 'Room No', 'Roll No', 'Student', 'Status'],
                      hostellers.map((h) => {
                        const stu = studentMap.get(h.studentId);
                        return [
                          rollDate,
                          h.blockName,
                          h.roomNo,
                          stu?.pinOrRollNo ?? h.studentId,
                          stu?.fullName ?? '',
                          rollCallByStudent.get(h.studentId) ?? 'NOT_MARKED',
                        ];
                      })
                    );
                  } else {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Hostel_OutPasses`,
                      'Out Passes',
                      ['Pass No', 'Student', 'Room', 'Reason', 'Out Date', 'Return Date', 'Status', 'Out Time', 'In Time'],
                      state.hostelGatePasses.map((p) => [
                        p.passNo,
                        studentMap.get(p.studentId)?.fullName ?? p.studentId,
                        p.roomNo,
                        p.reason,
                        p.outDate,
                        p.returnDate,
                        p.status,
                        p.outTime ?? '',
                        p.inTime ?? '',
                      ])
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {hostelView === 'ROOMS' && (
            <>
              {canManageHostel && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!roomNo.trim()) return;
                    addHostelRoom({
                      blockName: roomBlock.trim() || 'Main Hostel Block',
                      roomNo: roomNo.trim(),
                      capacity: Math.max(1, Number(roomCap) || 3),
                      wardenName: state.employees[0]?.fullName ?? 'Hostel Warden',
                      monthlyMessFee: Math.max(0, Number(roomMess) || 0),
                    });
                    setRoomBlock('');
                    setRoomNo('');
                  }}
                  className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
                >
                  <input
                    type="text"
                    aria-label="Hostel block name"
                    value={roomBlock}
                    onChange={(e) => setRoomBlock(e.target.value)}
                    placeholder="Block name (e.g., North Block)"
                    className="w-44 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    aria-label="Hostel room number"
                    value={roomNo}
                    onChange={(e) => setRoomNo(e.target.value)}
                    placeholder="Room No (e.g., N-101)"
                    className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    aria-label="Room bed capacity"
                    value={roomCap}
                    onChange={(e) => setRoomCap(e.target.value)}
                    placeholder="Beds"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Monthly mess fee"
                    value={roomMess}
                    onChange={(e) => setRoomMess(e.target.value)}
                    placeholder={`Mess (${regionProfile.currencySymbol.trim()})`}
                    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Room
                  </button>
                </form>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Block / Room</th>
                      <th className="px-4 py-3">Students in Room</th>
                      <th className="px-4 py-3 text-right">Mess Fee</th>
                      <th className="px-4 py-3 text-right">Beds</th>
                      {canManageHostel && <th className="px-4 py-3 text-right">Assign Student</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.hostelRooms.map((room) => {
                      const roomStudentIds = room.studentIds ?? [];
                      const unassignedStudents = state.students.filter(
                        (s) => !assignedHostelStudentIds.has(s.id)
                      );
                      const pickedId =
                        roomStudentPick[room.id] ?? unassignedStudents[0]?.id ?? '';
                      return (
                        <tr key={room.id}>
                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-slate-900">{room.roomNo}</div>
                            <div className="text-xs text-slate-500">
                              {room.blockName} · {room.wardenName}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            {roomStudentIds.length === 0 ? (
                              <span className="text-xs text-slate-400">No students assigned</span>
                            ) : (
                              <ul className="space-y-1">
                                {roomStudentIds.map((sid) => {
                                  const stu = studentMap.get(sid);
                                  return (
                                    <li
                                      key={sid}
                                      className="flex items-center justify-between gap-2 text-xs text-slate-800"
                                    >
                                      <span>
                                        {stu ? `${stu.fullName} (${stu.pinOrRollNo})` : sid}
                                      </span>
                                      {canManageHostel && (
                                        <button
                                          type="button"
                                          onClick={() => removeStudentFromHostelRoom(room.id, sid)}
                                          className="text-[11px] font-medium text-red-700 hover:underline"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono text-xs text-slate-900 tabular-nums">
                            {formatMoney(room.monthlyMessFee)}
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono text-xs font-semibold tabular-nums">
                            <span
                              className={
                                room.occupiedCount >= room.capacity
                                  ? 'text-red-700'
                                  : 'text-emerald-700'
                              }
                            >
                              {room.occupiedCount} / {room.capacity}
                            </span>
                          </td>
                          {canManageHostel && (
                            <td className="px-4 py-3 align-top text-right">
                              {room.occupiedCount < room.capacity &&
                              unassignedStudents.length > 0 ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <select
                                    aria-label={`Assign student to ${room.roomNo}`}
                                    value={pickedId}
                                    onChange={(e) =>
                                      setRoomStudentPick((prev) => ({
                                        ...prev,
                                        [room.id]: e.target.value,
                                      }))
                                    }
                                    className="w-36 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                                  >
                                    {unassignedStudents.slice(0, 40).map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.fullName}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (pickedId) assignStudentToHostelRoom(room.id, pickedId);
                                    }}
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                                  >
                                    Assign
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">Full</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {hostelView === 'NIGHT_CHECK' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                <div className="flex items-center gap-2">
                  <label htmlFor="hostel-roll-date" className="text-xs font-medium text-slate-700">
                    Check Date:
                  </label>
                  <input
                    id="hostel-roll-date"
                    type="date"
                    value={rollDate}
                    onChange={(e) => setRollDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                  />
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <span className="text-emerald-700 font-semibold">
                    In Room:{' '}
                    {hostellers.filter((h) => rollCallByStudent.get(h.studentId) === 'IN_ROOM').length}
                  </span>
                  <span className="text-amber-700 font-semibold">
                    Out:{' '}
                    {hostellers.filter((h) => rollCallByStudent.get(h.studentId) === 'OUT').length}
                  </span>
                  <span className="text-slate-700 font-semibold">
                    Home:{' '}
                    {hostellers.filter((h) => rollCallByStudent.get(h.studentId) === 'HOME').length}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Status</th>
                      {canManageHostel && <th className="px-4 py-3 text-right">Mark Status</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {hostellers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                          Assign students to hostel rooms first to take night check.
                        </td>
                      </tr>
                    ) : (
                      hostellers.map((h) => {
                        const stu = studentMap.get(h.studentId);
                        const cur = rollCallByStudent.get(h.studentId);
                        return (
                          <tr key={`${h.roomId}-${h.studentId}`}>
                            <td className="px-4 py-3 font-mono text-xs text-slate-900">
                              {h.roomNo}
                              <div className="font-sans text-slate-500">{h.blockName}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">
                                {stu?.fullName ?? h.studentId}
                              </div>
                              <div className="font-mono text-xs text-slate-500">
                                {stu?.pinOrRollNo}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold">
                              {cur === 'IN_ROOM' ? (
                                <span className="text-emerald-700">In Room</span>
                              ) : cur === 'OUT' ? (
                                <span className="text-amber-700">Out</span>
                              ) : cur === 'HOME' ? (
                                <span className="text-slate-700">Home</span>
                              ) : (
                                <span className="text-slate-400">Not Marked</span>
                              )}
                            </td>
                            {canManageHostel && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {(
                                    [
                                      ['IN_ROOM', 'In Room'],
                                      ['OUT', 'Out'],
                                      ['HOME', 'Home'],
                                    ] as const
                                  ).map(([st, lbl]) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() =>
                                        markHostelRollCall(rollDate, h.roomId, h.studentId, st)
                                      }
                                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                                        cur === st
                                          ? 'bg-[#167c73] text-white'
                                          : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {hostelView === 'OUT_PASS' && (
            <div>
              {canManageHostel && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!passStudentId || !passReason.trim()) return;
                    const room = state.hostelRooms.find((r) =>
                      (r.studentIds ?? []).includes(passStudentId)
                    );
                    requestHostelGatePass({
                      studentId: passStudentId,
                      roomNo: room?.roomNo ?? 'Hostel',
                      reason: passReason.trim(),
                      outDate: passOutDate,
                      returnDate: passReturnDate,
                    });
                    setPassReason('');
                  }}
                  className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
                >
                  <select
                    aria-label="Out pass student"
                    value={passStudentId}
                    onChange={(e) => setPassStudentId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {state.students.slice(0, 40).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.pinOrRollNo})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    aria-label="Out pass reason"
                    value={passReason}
                    onChange={(e) => setPassReason(e.target.value)}
                    placeholder="Reason (e.g., Going home for weekend)"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    aria-label="Out date"
                    value={passOutDate}
                    onChange={(e) => setPassOutDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="date"
                    aria-label="Return date"
                    value={passReturnDate}
                    onChange={(e) => setPassReturnDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New Out Pass
                  </button>
                </form>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Pass No</th>
                      <th className="px-4 py-3">Student / Room</th>
                      <th className="px-4 py-3">Dates / Reason</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.hostelGatePasses.map((p) => {
                      const stu = studentMap.get(p.studentId);
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                            {p.passNo}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">
                              {stu?.fullName ?? p.studentId}
                            </div>
                            <div className="text-xs text-slate-500">Room {p.roomNo}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            <div className="font-mono text-slate-600 tabular-nums">
                              {p.outDate} to {p.returnDate}
                            </div>
                            <div>{p.reason}</div>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                p.status === 'APPROVED' || p.status === 'RETURNED'
                                  ? 'text-emerald-700'
                                  : p.status === 'REJECTED'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }
                            >
                              {p.status}
                            </span>
                            {p.outTime && (
                              <div className="font-mono text-[11px] font-normal text-slate-500">
                                Out {p.outTime}
                                {p.inTime ? ` · Back ${p.inTime}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {p.status === 'PENDING' && canManageHostel && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateHostelGatePassStatus(p.id, 'APPROVED')}
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateHostelGatePassStatus(p.id, 'REJECTED')}
                                    className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {(p.status === 'APPROVED' ||
                                p.status === 'OUT' ||
                                p.status === 'RETURNED') && (
                                <button
                                  type="button"
                                  onClick={() => openStudentOutPassPrint(p)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                                >
                                  <Printer className="h-3 w-3" aria-hidden="true" />
                                  Print Pass
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TRANSPORT */}
      {tab === 'TRANSPORT' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Bus Routes</h2>
              <p className="text-xs text-slate-500">
                Assign students to bus stops, print bus passes, and track fuel or service logs.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['ROUTES', 'Bus Routes'],
                    ['BUS_LOG', 'Bus Log'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBusView(k)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      busView === k
                        ? 'bg-white text-[#167c73] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <BulkImportButton
                  buttonLabel="Import Routes"
                  title="Bulk Import Campus Transport Routes"
                  description="Upload Excel (.xlsx) or CSV of bus routes, vehicle numbers, drivers, and stops (comma-separated)."
                  templateBaseName={`${activeTenant.shortCode}_Bus_Routes`}
                  sheetName="Bus Routes"
                  columns={[
                    { key: 'routeName', label: 'Route Name', aliases: ['Route'], required: true, example: 'Route 1 - City Center' },
                    { key: 'vehicleNo', label: 'Vehicle No', aliases: ['BusNo', 'Vehicle'], example: 'AP-09-BUS-101' },
                    { key: 'driverName', label: 'Driver Name', aliases: ['Driver'], example: 'Sri Ravi Kumar' },
                    { key: 'driverPhone', label: 'Driver Phone', aliases: ['Phone'], example: '+91 98765 11111' },
                    { key: 'capacity', label: 'Capacity', aliases: ['Seats'], example: '48' },
                    { key: 'stops', label: 'Stops (comma separated)', aliases: ['Stops'], example: 'City Center, Railway Station, Main Gate' },
                  ]}
                  validateRow={(r) => {
                    if (!r.routeName) return { ok: false, error: 'Route Name is required.' };
                    const stops = r.stops ? r.stops.split(/[,;|]/).map((s) => s.trim()).filter(Boolean) : ['City Center', 'Main Campus'];
                    return { ok: true, value: { routeName: r.routeName, vehicleNo: r.vehicleNo || 'BUS-01', driverName: r.driverName || 'Assigned Driver', driverPhone: r.driverPhone || `+${regionProfile.callingCode} 555 0199`, capacity: Math.max(1, Number(r.capacity) || 48), stops } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addTransportRoute(row)); return rows.length; }}
                />
                <button
                type="button"
                onClick={() => {
                  if (busView === 'ROUTES') {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Bus_Routes`,
                      ['Route Name', 'Bus No', 'Driver', 'Driver Phone', 'Assigned Seats', 'Capacity', 'Stops', 'Insurance Expiry', 'Fitness Expiry', 'Permit Expiry'],
                      state.transportRoutes.map((r) => [
                        r.routeName,
                        r.vehicleNo,
                        r.driverName,
                        r.driverPhone,
                        r.assignedSeats,
                        r.capacity,
                        r.stops.join(' -> '),
                        r.insuranceExpiry ?? '',
                        r.fitnessExpiry ?? '',
                        r.permitExpiry ?? '',
                      ])
                    );
                  } else {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Bus_Logs`,
                      ['Date', 'Bus No', 'Route', 'Type', 'Liters', 'Odometer (km)', 'Cost', 'Notes'],
                      state.busLogs.map((lg) => {
                        const route = routeMap.get(lg.routeId);
                        return [
                          lg.date,
                          route?.vehicleNo ?? lg.routeId,
                          route?.routeName ?? '',
                          lg.kind,
                          lg.liters ?? '',
                          lg.odometerKm,
                          lg.cost,
                          lg.notes,
                        ];
                      })
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  if (busView === 'ROUTES') {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Bus_Routes`,
                      'Bus Routes',
                      ['Route Name', 'Bus No', 'Driver', 'Driver Phone', 'Assigned Seats', 'Capacity', 'Stops', 'Insurance Expiry', 'Fitness Expiry', 'Permit Expiry'],
                      state.transportRoutes.map((r) => [
                        r.routeName,
                        r.vehicleNo,
                        r.driverName,
                        r.driverPhone,
                        r.assignedSeats,
                        r.capacity,
                        r.stops.join(' -> '),
                        r.insuranceExpiry ?? '',
                        r.fitnessExpiry ?? '',
                        r.permitExpiry ?? '',
                      ])
                    );
                  } else {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Bus_Logs`,
                      'Bus Logs',
                      ['Date', 'Bus No', 'Route', 'Type', 'Liters', 'Odometer (km)', 'Cost', 'Notes'],
                      state.busLogs.map((lg) => {
                        const route = routeMap.get(lg.routeId);
                        return [
                          lg.date,
                          route?.vehicleNo ?? lg.routeId,
                          route?.routeName ?? '',
                          lg.kind,
                          lg.liters ?? '',
                          lg.odometerKm,
                          lg.cost,
                          lg.notes,
                        ];
                      })
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {busView === 'ROUTES' && (
            <>
              {canManageTransport && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!routeName.trim()) return;
                    addTransportRoute({
                      routeName: routeName.trim(),
                      vehicleNo: routeVehicle.trim() || 'BUS-01',
                      driverName: routeDriver.trim() || 'Assigned Driver',
                      driverPhone: `+${regionProfile.callingCode} 555 0199`,
                      capacity: 48,
                      stops: routeStops.trim()
                        ? routeStops
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                        : ['City Center', 'Main Campus'],
                    });
                    setRouteName('');
                    setRouteVehicle('');
                    setRouteDriver('');
                    setRouteStops('');
                  }}
                  className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
                >
                  <input
                    type="text"
                    aria-label="Route name"
                    value={routeName}
                    onChange={(e) => setRouteName(e.target.value)}
                    placeholder="Route name (e.g., Route 01 — Downtown)"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    aria-label="Vehicle number"
                    value={routeVehicle}
                    onChange={(e) => setRouteVehicle(e.target.value)}
                    placeholder="Bus No"
                    className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    aria-label="Driver name"
                    value={routeDriver}
                    onChange={(e) => setRouteDriver(e.target.value)}
                    placeholder="Driver"
                    className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    aria-label="Boarding stops"
                    value={routeStops}
                    onChange={(e) => setRouteStops(e.target.value)}
                    placeholder="Stops (comma-separated)"
                    className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Route
                  </button>
                </form>
              )}
              <div className="divide-y divide-slate-200">
                {state.transportRoutes.map((route) => {
                  const riders = route.riderStudentIds ?? [];
                  const availableStudents = state.students.filter(
                    (s) => !assignedBusStudentIds.has(s.id)
                  );
                  const pickedRider =
                    riderStudentPick[route.id] ?? availableStudents[0]?.id ?? '';
                  const pickedStop = riderStopPick[route.id] ?? route.stops[0] ?? 'Main Stop';
                  const insState = isExpiringSoon(route.insuranceExpiry);
                  const fitState = isExpiringSoon(route.fitnessExpiry);
                  const perState = isExpiringSoon(route.permitExpiry);
                  return (
                    <div key={route.id} className="p-5 space-y-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {route.routeName}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                            Bus {route.vehicleNo} · Driver: {route.driverName} ({route.driverPhone})
                          </p>
                          <p className="mt-1 text-xs text-slate-700">
                            Stops: {route.stops.join(' -> ')}
                          </p>
                          {(route.insuranceExpiry ||
                            route.fitnessExpiry ||
                            route.permitExpiry) && (
                            <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-600 flex flex-wrap gap-3">
                              {route.insuranceExpiry && (
                                <span
                                  className={
                                    insState === 'EXPIRED'
                                      ? 'text-red-700 font-semibold'
                                      : insState === 'SOON'
                                        ? 'text-amber-700 font-semibold'
                                        : ''
                                  }
                                >
                                  Insurance: {route.insuranceExpiry}
                                </span>
                              )}
                              {route.fitnessExpiry && (
                                <span
                                  className={
                                    fitState === 'EXPIRED'
                                      ? 'text-red-700 font-semibold'
                                      : fitState === 'SOON'
                                        ? 'text-amber-700 font-semibold'
                                        : ''
                                  }
                                >
                                  Fitness: {route.fitnessExpiry}
                                </span>
                              )}
                              {route.permitExpiry && (
                                <span
                                  className={
                                    perState === 'EXPIRED'
                                      ? 'text-red-700 font-semibold'
                                      : perState === 'SOON'
                                        ? 'text-amber-700 font-semibold'
                                        : ''
                                  }
                                >
                                  Permit: {route.permitExpiry}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="text-right font-mono text-xs tabular-nums shrink-0">
                          <div className="font-semibold text-slate-900">
                            {route.assignedSeats} / {route.capacity} seats
                          </div>
                          <div className="text-emerald-700">
                            {Math.max(0, route.capacity - route.assignedSeats)} open
                          </div>
                        </div>
                      </div>

                      {/* Riders list + Add Rider */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Assigned Students ({riders.length})
                          </span>
                          {canManageTransport &&
                            route.assignedSeats < route.capacity &&
                            availableStudents.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <select
                                  aria-label={`Select student for ${route.routeName}`}
                                  value={pickedRider}
                                  onChange={(e) =>
                                    setRiderStudentPick((prev) => ({
                                      ...prev,
                                      [route.id]: e.target.value,
                                    }))
                                  }
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs max-w-[160px]"
                                >
                                  {availableStudents.slice(0, 40).map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.fullName}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label={`Select stop for ${route.routeName}`}
                                  value={pickedStop}
                                  onChange={(e) =>
                                    setRiderStopPick((prev) => ({
                                      ...prev,
                                      [route.id]: e.target.value,
                                    }))
                                  }
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                                >
                                  {route.stops.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (pickedRider) {
                                      assignStudentToBusRoute(route.id, pickedRider, pickedStop);
                                    }
                                  }}
                                  className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                                >
                                  Add Rider
                                </button>
                              </div>
                            )}
                        </div>
                        {riders.length === 0 ? (
                          <p className="text-xs text-slate-400">No students mapped yet.</p>
                        ) : (
                          <div className="divide-y divide-slate-200/80">
                            {riders.map((sid) => {
                              const stu = studentMap.get(sid);
                              const stop = route.riderStops?.[sid] ?? route.stops[0] ?? 'Stop';
                              return (
                                <div
                                  key={sid}
                                  className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
                                >
                                  <div>
                                    <span className="font-medium text-slate-900">
                                      {stu ? `${stu.fullName} (${stu.pinOrRollNo})` : sid}
                                    </span>
                                    <span className="ml-2 text-slate-500">Stop: {stop}</span>
                                  </div>
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openBusPassPrint(route, sid)}
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                      <Printer className="h-3 w-3" aria-hidden="true" />
                                      Bus Pass
                                    </button>
                                    {canManageTransport && (
                                      <button
                                        type="button"
                                        onClick={() => removeStudentFromBusRoute(route.id, sid)}
                                        className="text-[11px] font-medium text-red-700 hover:underline"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {busView === 'BUS_LOG' && (
            <div>
              {canManageTransport && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!logRouteId || !logNotes.trim()) return;
                    addBusLog(
                      {
                        routeId: logRouteId,
                        date: logDate,
                        kind: logKind,
                        liters: logKind === 'FUEL' ? Math.max(0, Number(logLiters) || 0) : undefined,
                        cost: Math.max(0, Number(logCost) || 0),
                        odometerKm: Math.max(0, Number(logOdometer) || 0),
                        notes: logNotes.trim(),
                        proofAttachment: logProof,
                      },
                      { requireProof: true }
                    );
                    if (logProof) {
                      setLogNotes('');
                      setLogProof(undefined);
                    }
                  }}
                  className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:grid-cols-12"
                >
                  <select
                    aria-label="Select bus"
                    value={logRouteId}
                    onChange={(e) => setLogRouteId(e.target.value)}
                    className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {state.transportRoutes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.vehicleNo} — {r.routeName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Log type"
                    value={logKind}
                    onChange={(e) => setLogKind(e.target.value as BusLog['kind'])}
                    className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="FUEL">Fuel Fill</option>
                    <option value="SERVICE">Service / Repair</option>
                  </select>
                  <input
                    type="date"
                    aria-label="Log date"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  {logKind === 'FUEL' && (
                    <input
                      type="number"
                      min={0}
                      aria-label="Fuel liters"
                      value={logLiters}
                      onChange={(e) => setLogLiters(e.target.value)}
                      placeholder="Liters"
                      className="md:col-span-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                    />
                  )}
                  <input
                    type="number"
                    min={0}
                    aria-label="Cost"
                    value={logCost}
                    onChange={(e) => setLogCost(e.target.value)}
                    placeholder="Cost"
                    className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Odometer km"
                    value={logOdometer}
                    onChange={(e) => setLogOdometer(e.target.value)}
                    placeholder="Km"
                    className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    aria-label="Bus log notes"
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="Notes (e.g., Diesel fill at HP bunk / Oil change)"
                    className="md:col-span-6 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="md:col-span-4">
                    <ReceiptProofPicker
                      label="Fuel / Garage Bill Photo"
                      required
                      value={logProof}
                      onChange={setLogProof}
                      compact
                    />
                  </div>
                  <button
                    type="submit"
                    className="md:col-span-2 self-end inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Save Log
                  </button>
                </form>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Bus</th>
                      <th className="px-4 py-3">Type / Details</th>
                      <th className="px-4 py-3 text-right">Odometer</th>
                      <th className="px-4 py-3 text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.busLogs.map((lg) => {
                      const route = routeMap.get(lg.routeId);
                      return (
                        <tr key={lg.id}>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                            {lg.date}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-semibold text-slate-900">
                              {route?.vehicleNo ?? lg.routeId}
                            </div>
                            <div className="text-slate-500">{route?.routeName}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            <div>
                              <span className="font-semibold text-slate-900">
                                {lg.kind === 'FUEL' ? `Fuel (${lg.liters ?? 0} L)` : 'Service'}
                              </span>{' '}
                              — {lg.notes}
                            </div>
                            {lg.proofAttachment && (
                              <div className="mt-0.5 text-[11px] font-medium text-emerald-700">
                                Bill proof attached ({lg.proofAttachment.fileName})
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                            {lg.odometerKm.toLocaleString()} km
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatMoney(lg.cost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STORES INVENTORY (ACTIVE STOCK) */}
      {tab === 'STORES' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Stores Stock Register</h2>
            <div className="inline-flex items-center gap-1.5">
              <BulkImportButton
                  buttonLabel="Import Stock"
                  title="Bulk Import Store Inventory Items"
                  description="Upload Excel (.xlsx) or CSV of consumables, lab reagents, and spare parts."
                  templateBaseName={`${activeTenant.shortCode}_Stores_Stock`}
                  sheetName="Stores Stock"
                  columns={[
                    { key: 'itemCode', label: 'Item Code', aliases: ['Code'], example: 'STR-201' },
                    { key: 'name', label: 'Item Name', aliases: ['Name', 'Item'], required: true, example: 'A4 Copier Paper Ream' },
                    { key: 'category', label: 'Category', example: 'Stationery' },
                    { key: 'quantityInStock', label: 'Quantity', aliases: ['Stock', 'Qty'], example: '50' },
                    { key: 'reorderLevel', label: 'Reorder Level', aliases: ['Reorder'], example: '10' },
                    { key: 'unitPrice', label: 'Unit Price', aliases: ['Price', 'Rate'], example: '320' },
                  ]}
                  validateRow={(r, rowNum) => {
                    if (!r.name) return { ok: false, error: 'Item Name is required.' };
                    const cats = ['Stationery', 'Lab Chemical', 'Electronics', 'Furniture', 'Cleaning', 'Sports', 'General'] as const;
                    const cat = (cats.find((c) => c.toLowerCase() === (r.category || '').toLowerCase()) ?? 'General') as (typeof cats)[number];
                    return { ok: true, value: { itemCode: r.itemCode || `STR-${state.storeItems.length + 100 + rowNum}`, name: r.name, category: cat, quantityInStock: Math.max(0, Number(r.quantityInStock) || 0), reorderLevel: Math.max(0, Number(r.reorderLevel) || 5), unitPrice: Math.max(0, Number(r.unitPrice) || 0) } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addStoreItem(row)); return rows.length; }}
                />
                <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Stores_Stock`,
                    ['Item Code', 'Item Name', 'Category', 'In Stock', 'Reorder Level', 'Unit Price', 'Status'],
                    state.storeItems
                      .filter((i) => i.status === 'ACTIVE')
                      .map((i) => [
                        i.itemCode,
                        i.name,
                        i.category,
                        i.quantityInStock,
                        i.reorderLevel,
                        i.unitPrice,
                        i.status,
                      ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableExcel(
                    `${activeTenant.shortCode}_Stores_Stock`,
                    'Stores Stock',
                    ['Item Code', 'Item Name', 'Category', 'In Stock', 'Reorder Level', 'Unit Price', 'Status'],
                    state.storeItems
                      .filter((i) => i.status === 'ACTIVE')
                      .map((i) => [
                        i.itemCode,
                        i.name,
                        i.category,
                        i.quantityInStock,
                        i.reorderLevel,
                        i.unitPrice,
                        i.status,
                      ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>
          {canManageStock && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!itemName.trim()) return;
                addStoreItem({
                  itemCode: `STR-${String(state.storeItems.length + 101)}`,
                  name: itemName.trim(),
                  category: itemCat,
                  quantityInStock: Math.max(0, Number(itemQty) || 0),
                  reorderLevel: 5,
                  unitPrice: Math.max(0, Number(itemPrice) || 0),
                });
                setItemName('');
              }}
              className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
            >
              <input
                type="text"
                aria-label="Store item name"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Item name (e.g., A4 Paper, Lab Gloves)"
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Store item category"
                value={itemCat}
                onChange={(e) => setItemCat(e.target.value as StoreInventoryItem['category'])}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Lab Consumables">Lab Consumables</option>
                <option value="Electronics">Electronics</option>
                <option value="Furniture">Furniture</option>
                <option value="Stationery">Stationery</option>
                <option value="Cleaning">Cleaning</option>
                <option value="Medical">Medical</option>
                <option value="Sports">Sports</option>
                <option value="Maintenance Spares">Maintenance Spares</option>
              </select>
              <input
                type="number"
                min={0}
                aria-label="Initial stock quantity"
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
                placeholder="Qty"
                className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="number"
                min={0}
                aria-label="Unit price"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder={`Price (${regionProfile.currencySymbol.trim()})`}
                className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Item
              </button>
            </form>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item Code</th>
                  <th className="px-4 py-3">Item / Category</th>
                  <th className="px-4 py-3 text-right">In Stock</th>
                  <th className="px-4 py-3">Status</th>
                  {canManageStock && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.storeItems
                  .filter((item) => item.status === 'ACTIVE')
                  .map((item) => {
                    const lowStock = item.quantityInStock <= item.reorderLevel;
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {item.itemCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">
                            {item.category} · Unit {formatMoney(item.unitPrice)}
                          </div>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                            lowStock ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {item.quantityInStock}
                          {lowStock ? ' (Low)' : ''}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                          Active
                        </td>
                        {canManageStock && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => adjustStoreStock(item.id, -1)}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50"
                              >
                                Issue -1
                              </button>
                              <button
                                type="button"
                                onClick={() => adjustStoreStock(item.id, 5)}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50"
                              >
                                Add +5
                              </button>
                              <button
                                type="button"
                                onClick={() => markStoreItemStatus(item.id, 'CONDEMNED')}
                                className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                              >
                                Scrap
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* E-WASTE */}
      {tab === 'EWASTE' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Scrap / E-Waste Register</h2>
              <p className="text-xs text-slate-500">
                Track damaged items and mark safe e-waste disposal.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_EWaste_Register`,
                    ['Item Code', 'Item Name', 'Category', 'Units', 'Status'],
                    state.storeItems
                      .filter((i) => i.status !== 'ACTIVE')
                      .map((i) => [i.itemCode, i.name, i.category, i.quantityInStock, i.status])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableExcel(
                    `${activeTenant.shortCode}_EWaste_Register`,
                    'E-Waste',
                    ['Item Code', 'Item Name', 'Category', 'Units', 'Status'],
                    state.storeItems
                      .filter((i) => i.status !== 'ACTIVE')
                      .map((i) => [i.itemCode, i.name, i.category, i.quantityInStock, i.status])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item Code</th>
                  <th className="px-4 py-3">Item / Category</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.storeItems.filter((item) => item.status !== 'ACTIVE').length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No scrap items right now.
                    </td>
                  </tr>
                ) : (
                  state.storeItems
                    .filter((item) => item.status !== 'ACTIVE')
                    .map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {item.itemCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">{item.category}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {item.quantityInStock}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-amber-800">
                          {item.status === 'CONDEMNED' ? 'Scrap' : 'Disposed'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {item.status === 'CONDEMNED' ? (
                            <button
                              type="button"
                              onClick={() => markStoreItemStatus(item.id, 'EWASTE_DISPOSED')}
                              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                            >
                              Mark Disposed
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700">Disposed</span>
                          )}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* GATE: VISITORS, GATE ITEMS, STUDENT OUT PASS */}
      {tab === 'GATE' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['VISITORS', 'Visitors'],
                  ['ITEMS', 'Gate Items'],
                  ['OUT_PASS', 'Check Out Pass'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setGateView(k)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    gateView === k
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (gateView === 'VISITORS') {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Gate_Visitors`,
                      ['Visitor Name', 'Phone', 'ID Proof', 'Vehicle No', 'Meeting With', 'Purpose', 'Check In', 'Check Out'],
                      state.gateVisitors.map((v) => [
                        v.visitorName,
                        v.phone,
                        v.idProofNo ?? '',
                        v.vehicleNo ?? '',
                        empMap.get(v.hostEmployeeId)?.fullName ?? v.hostEmployeeId,
                        v.purpose,
                        v.checkInAt,
                        v.checkOutAt ?? 'Inside Campus',
                      ])
                    );
                  } else if (gateView === 'ITEMS') {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Gate_Materials`,
                      ['Logged At', 'Direction', 'Item Name', 'Quantity', 'Vendor / Person', 'Vehicle / Bill No'],
                      state.gateMaterials.map((m) => [
                        m.loggedAt,
                        m.direction,
                        m.itemName,
                        m.quantity,
                        m.partyName,
                        m.vehicleOrBillNo,
                      ])
                    );
                  } else {
                    exportTableCsv(
                      `${activeTenant.shortCode}_Gate_OutPasses`,
                      ['Pass No', 'Student', 'Room', 'Out Date', 'Return Date', 'Reason', 'Status', 'Out Time', 'In Time'],
                      securityOutPasses.map((p) => [
                        p.passNo,
                        studentMap.get(p.studentId)?.fullName ?? p.studentId,
                        p.roomNo,
                        p.outDate,
                        p.returnDate,
                        p.reason,
                        p.status,
                        p.outTime ?? '',
                        p.inTime ?? '',
                      ])
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  if (gateView === 'VISITORS') {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Gate_Visitors`,
                      'Gate Visitors',
                      ['Visitor Name', 'Phone', 'ID Proof', 'Vehicle No', 'Meeting With', 'Purpose', 'Check In', 'Check Out'],
                      state.gateVisitors.map((v) => [
                        v.visitorName,
                        v.phone,
                        v.idProofNo ?? '',
                        v.vehicleNo ?? '',
                        empMap.get(v.hostEmployeeId)?.fullName ?? v.hostEmployeeId,
                        v.purpose,
                        v.checkInAt,
                        v.checkOutAt ?? 'Inside Campus',
                      ])
                    );
                  } else if (gateView === 'ITEMS') {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Gate_Materials`,
                      'Gate Materials',
                      ['Logged At', 'Direction', 'Item Name', 'Quantity', 'Vendor / Person', 'Vehicle / Bill No'],
                      state.gateMaterials.map((m) => [
                        m.loggedAt,
                        m.direction,
                        m.itemName,
                        m.quantity,
                        m.partyName,
                        m.vehicleOrBillNo,
                      ])
                    );
                  } else {
                    exportTableExcel(
                      `${activeTenant.shortCode}_Gate_OutPasses`,
                      'Gate Out Passes',
                      ['Pass No', 'Student', 'Room', 'Out Date', 'Return Date', 'Reason', 'Status', 'Out Time', 'In Time'],
                      securityOutPasses.map((p) => [
                        p.passNo,
                        studentMap.get(p.studentId)?.fullName ?? p.studentId,
                        p.roomNo,
                        p.outDate,
                        p.returnDate,
                        p.reason,
                        p.status,
                        p.outTime ?? '',
                        p.inTime ?? '',
                      ])
                    );
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {gateView === 'VISITORS' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">Visitor Entry</h2>
                <form onSubmit={handleVisitorCheckIn} className="mt-4 space-y-3" noValidate>
                  <div>
                    <label htmlFor="gv-name" className="block text-xs font-medium text-slate-700">
                      Visitor Name *
                    </label>
                    <input
                      id="gv-name"
                      type="text"
                      value={visitorName}
                      onChange={(e) => setVisitorName(e.target.value)}
                      placeholder="e.g., R. Subba Rao"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="gv-phone" className="block text-xs font-medium text-slate-700">
                      Phone Number *
                    </label>
                    <input
                      id="gv-phone"
                      type="tel"
                      value={visitorPhone}
                      onChange={(e) => setVisitorPhone(e.target.value)}
                      placeholder={`+${regionProfile.callingCode} 555 010 2000`}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="gv-idproof"
                        className="block text-xs font-medium text-slate-700"
                      >
                        ID Proof No
                      </label>
                      <input
                        id="gv-idproof"
                        type="text"
                        value={visitorIdProof}
                        onChange={(e) => setVisitorIdProof(e.target.value)}
                        placeholder="DL / ID last 4"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gv-vehicle"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Vehicle No
                      </label>
                      <input
                        id="gv-vehicle"
                        type="text"
                        value={visitorVehicle}
                        onChange={(e) => setVisitorVehicle(e.target.value)}
                        placeholder="e.g., AP-07-1234"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="gv-host" className="block text-xs font-medium text-slate-700">
                      Meeting With
                    </label>
                    <select
                      id="gv-host"
                      value={hostEmployeeId}
                      onChange={(e) => setHostEmployeeId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    >
                      {state.employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="gv-purpose"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Purpose
                    </label>
                    <input
                      id="gv-purpose"
                      type="text"
                      value={visitorPurpose}
                      onChange={(e) => setVisitorPurpose(e.target.value)}
                      placeholder="Parent visit, delivery..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  {visitorError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {visitorError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
                  >
                    Check In Visitor
                  </button>
                </form>
              </section>

              <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Gate Visitor Log</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Visitor / ID</th>
                        <th className="px-4 py-3">Meeting / Purpose</th>
                        <th className="px-4 py-3">In</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {state.gateVisitors.map((v) => (
                        <tr key={v.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{v.visitorName}</div>
                            <div className="font-mono text-xs text-slate-500">
                              {v.phone}
                              {v.idProofNo ? ` · ID ${v.idProofNo}` : ''}
                              {v.vehicleNo ? ` · ${v.vehicleNo}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            <div className="font-medium text-slate-900">
                              {empMap.get(v.hostEmployeeId)?.fullName}
                            </div>
                            <div>{v.purpose}</div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                            {v.checkInAt.slice(11, 16)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openVisitorGatePass(v)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Printer className="h-3 w-3" aria-hidden="true" />
                                Print Pass
                              </button>
                              {v.checkOutAt ? (
                                <span className="font-mono text-xs text-slate-500">
                                  Out {v.checkOutAt.slice(11, 16)}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => checkOutVisitor(v.id)}
                                  className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                >
                                  Mark Out
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {gateView === 'ITEMS' && (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">Gate Items (In / Out)</h2>
                <p className="text-xs text-slate-500">
                  Record goods coming into campus or equipment going out for repair.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!matItem.trim() || !matParty.trim()) return;
                  addGateMaterialLog({
                    direction: matDir,
                    itemName: matItem.trim(),
                    quantity: matQty.trim() || '1',
                    partyName: matParty.trim(),
                    vehicleOrBillNo: matVehicle.trim() || '-',
                  });
                  setMatItem('');
                  setMatParty('');
                  setMatVehicle('');
                }}
                className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
              >
                <select
                  aria-label="Item direction"
                  value={matDir}
                  onChange={(e) => setMatDir(e.target.value as 'IN' | 'OUT')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="IN">Coming In</option>
                  <option value="OUT">Going Out</option>
                </select>
                <input
                  type="text"
                  aria-label="Item name"
                  value={matItem}
                  onChange={(e) => setMatItem(e.target.value)}
                  placeholder="Item (e.g., A4 Paper Boxes, Projector)"
                  className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  aria-label="Quantity"
                  value={matQty}
                  onChange={(e) => setMatQty(e.target.value)}
                  placeholder="Qty"
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  aria-label="Vendor or Person"
                  value={matParty}
                  onChange={(e) => setMatParty(e.target.value)}
                  placeholder="Vendor / Person"
                  className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  aria-label="Vehicle or Bill No"
                  value={matVehicle}
                  onChange={(e) => setMatVehicle(e.target.value)}
                  placeholder="Vehicle / Bill No"
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Log Item
                </button>
              </form>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">In / Out</th>
                      <th className="px-4 py-3">Item / Qty</th>
                      <th className="px-4 py-3">Vendor / Person</th>
                      <th className="px-4 py-3">Vehicle / Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.gateMaterials.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {m.loggedAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              m.direction === 'IN' ? 'text-emerald-700' : 'text-amber-700'
                            }
                          >
                            {m.direction === 'IN' ? 'IN' : 'OUT'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-900">
                          <span className="font-medium">{m.itemName}</span> · {m.quantity}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{m.partyName}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {m.vehicleOrBillNo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {gateView === 'OUT_PASS' && (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Student Out Pass Check
                </h2>
                <p className="text-xs text-slate-500">
                  Warden-approved passes appear here. Mark when the student leaves and returns.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Pass No</th>
                      <th className="px-4 py-3">Student / Room</th>
                      <th className="px-4 py-3">Dates / Reason</th>
                      <th className="px-4 py-3">Gate Time</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {securityOutPasses.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                          No approved student out passes right now.
                        </td>
                      </tr>
                    ) : (
                      securityOutPasses.map((p) => {
                        const stu = studentMap.get(p.studentId);
                        return (
                          <tr key={p.id}>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                              {p.passNo}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">
                                {stu?.fullName ?? p.studentId}
                              </div>
                              <div className="text-xs text-slate-500">Room {p.roomNo}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              <div className="font-mono text-slate-600">
                                {p.outDate} to {p.returnDate}
                              </div>
                              <div>{p.reason}</div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                              {p.outTime ? `Out ${p.outTime}` : 'Ready to Leave'}
                              {p.inTime ? ` · Back ${p.inTime}` : ''}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {p.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => updateHostelGatePassStatus(p.id, 'OUT')}
                                  className="rounded-md bg-[#167c73] px-3 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                >
                                  Mark Out
                                </button>
                              )}
                              {p.status === 'OUT' && (
                                <button
                                  type="button"
                                  onClick={() => updateHostelGatePassStatus(p.id, 'RETURNED')}
                                  className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                                >
                                  Mark Back
                                </button>
                              )}
                              {p.status === 'RETURNED' && (
                                <span className="text-xs font-semibold text-emerald-700">
                                  Returned
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'BOOKINGS' && <Wing6BookingsPanel />}
    </div>
  );
};
